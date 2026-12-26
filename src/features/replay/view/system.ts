import { CameraRigService } from '@/features/camera';
import { ActionPressed, activePad, PlayerInputService } from '@/features/input';
import type { Session } from '@/features/race';
import { CarContact, CarModelsService, CarReset, KnockedOut, RaceControlService, SessionFinished, SessionLayers } from '@/features/race';
import { TIRES } from '@/features/surfaces';
import type { Vehicle } from '@/features/vehicle-dynamics';
import type { SliceContext } from '@/shared';
import { clamp, copy3, copyQuat, el, FIXED_DT, UiSound } from '@/shared';
import type { Stage } from '@/shared/render';
import type { Moment } from '../moments';
import { findMoments } from '../moments';
import type { PlaybackCar } from '../playback';
import { capture, createPlaybackCar } from '../playback';
import type { PhotoView } from '../photo';
import { reachOf, sizeOf } from '../photo';
import type { CarSample, ReplayEvent } from '../recorder';
import { createCarSample, createRecorder, REPLAY_HZ } from '../recorder';
import type { Cut, Shot } from '../shots';
import { momentAt, nextMoment, planShots, rateAt, shotAt } from '../shots';
import type { CameraChoice, Highlight, ReplayDeck } from '../types';
import { ReplayContact, ReplayService } from '../types';
import { createReplayPad } from '../pad';
import { createReplayBar } from '../ui/bar';
import type { PhotoPanel } from '../ui/photo';
import { createPhotoPanel } from '../ui/photo';
import { createReplayCamera } from './cameras';

const SPEEDS = [1, 2, 0.25, 0.5];
const CHOICES: readonly CameraChoice[] = ['auto', 'stand', 'trackside', 'post', 'flyby', 'orbit', 'onboard'];
const STEPS_PER_FRAME = Math.round(1 / (REPLAY_HZ * FIXED_DT));
/** Recording stops this long after the results: the replay is about the race, not the cool-down lap. */
const AFTER_FINISH = 5;
const MIN_LENGTH = 3;
/** A marshal is back at the post this long after a call, however far the car lay. */
const MARSHAL_TRIP = 15;
/** A camera stays at least this long before it gives up on a car that drives away. */
const MIN_HOLD = 1.5;
/** Winding back starts this much earlier and comes up at this speed, so that dust and smoke are in the picture. */
const RUN_IN = 0.8;
const WIND = 4;

interface Controller extends ReplayDeck {
  readonly available: boolean;
  readonly active: boolean;
  readonly dt: number;
  readonly revision: number;
  readonly rate: number;
  readonly ago: number;
  readonly cars: readonly Vehicle[];
  enter(): void;
  leave(): void;
}

const download = (blob: Blob, name: string): void => {
  const url = URL.createObjectURL(blob);
  el('a', { attrs: { href: url, download: name } }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
};

const NO_CARS: readonly Vehicle[] = [];

export const registerReplay = (ctx: SliceContext): void => {
  const race = ctx.services.get(RaceControlService);
  const rig = ctx.services.get(CameraRigService);
  let current: Controller | null = null;
  let frameDt = 0;
  let onFrame: (() => void) | null = null;
  let exit: (() => void) | null = null;
  let panel: PhotoPanel | null = null;
  let revision = 0;

  ctx.services.provide(ReplayService, {
    get available() {
      return current?.available ?? false;
    },
    get active() {
      return current?.active ?? false;
    },
    get dt() {
      return current?.dt ?? 0;
    },
    get revision() {
      return revision;
    },
    get rate() {
      return current?.rate ?? 0;
    },
    get ago() {
      return current?.ago ?? 0;
    },
    get cars() {
      return current?.cars ?? NO_CARS;
    },
  });

  ctx.systems.add({
    id: 'replay',
    // Before the race system, so the layer sees this frame's time while the session clock stands still.
    order: 9,
    update: (dt) => {
      frameDt = dt;
      onFrame?.();
    },
  });

  const createController = (session: Session, stage: Stage): Controller & { record(): void; update(): void; dispose(): void } => {
    const count = session.competitors.length;
    const recorder = createRecorder(count);
    const sample: CarSample = createCarSample();
    const anchor: CarSample = createCarSample();
    const takeOff: CarSample = createCarSample();
    const director = createReplayCamera(session.track, stage.camera);
    let playbacks: PlaybackCar[] = [];
    let vehicles: readonly Vehicle[] = NO_CARS;
    let cut: Cut = { shots: [], slow: [], highlights: [] };
    let moments: readonly Moment[] = [];
    let highlights: readonly Highlight[] = [];
    /** The car the viewer wants to see, null for whatever the edit shows. */
    let watched: number | null = null;
    let active = false;
    let playing = false;
    let time = 0;
    let speed = 1;
    let step = 0;
    let rate = 0;
    let choice: CameraChoice = 'auto';
    let shown = -1;
    let followed = 0;
    let cutAt = 0;
    let wasPaused = false;
    let target: number | null = null;
    let steps = 0;
    let stopAt = Infinity;
    let photo: PhotoView | null = null;
    /** The moment the tape is being wound to, null while it is not. */
    let windTo: number | null = null;

    const read = (car: number, out: CarSample): void => {
      const c = session.competitors[car];
      if (!c) return;
      capture(c.car, c.place, out);
      out.tire = TIRES.findIndex((t) => t.id === c.tire);
    };
    const offContact = ctx.bus.on(CarContact, (e) => {
      if (e.session === session && !active && steps <= stopAt && e.speed > 0.5) recorder.mark(e.index, e.kind, e.speed, e.point);
    });
    const sent = (e: { session: Session; index: number; post: number; seconds: number }): void => {
      if (e.session === session && !active && steps <= stopAt) recorder.call(e.index, e.post, e.seconds);
    };
    const offReset = ctx.bus.on(CarReset, sent);
    const offOut = ctx.bus.on(KnockedOut, sent);
    const offFinish = ctx.bus.on(SessionFinished, (e) => {
      if (e.session === session) stopAt = steps + AFTER_FINISH / FIXED_DT;
    });
    const replayHit = (e: ReplayEvent): void => {
      ctx.bus.emit(ReplayContact, { index: e.car, kind: e.kind, speed: e.speed, point: e.point });
    };
    const sendMarshals = (from: number, to: number): void => {
      const { poses, scenery } = ctx.services.get(CarModelsService);
      for (const c of recorder.callsBetween(from, to)) {
        const pose = poses[c.car];
        if (pose) scenery?.callMarshal(c.post, pose.position, c.seconds, { seconds: to - c.time, from: recorder.sample(c.time, c.car, anchor).position });
      }
    };
    /** Playback jumps: everything that remembers the past starts afresh from here. */
    const jump = (to: number): void => {
      time = to;
      windTo = null;
      shown = -1;
      revision++;
      ctx.services.get(CarModelsService).scenery?.recallMarshals();
      sendMarshals(to - MARSHAL_TRIP, to);
    };
    const winner = (): number => session.competitors.find((c) => c.place === 1)?.index ?? 0;

    const duration = (): number => recorder.duration;
    /** The race clock at the end of the recording. The cars may have rolled on after it. */
    let recordedTo = 0;
    const ago = (): number => session.time - recordedTo + duration() - time;

    const nameOf = (car: number): string => session.competitors[car]?.entry.name ?? '';
    const tell = (m: Moment): Highlight => ({ kind: m.kind, time: m.time, driver: nameOf(m.car) });
    const edit = (): void => {
      cut = planShots(duration(), moments, { cars: count, hero: session.player?.index ?? winner(), seed: session.config.seed, only: watched ?? undefined });
      highlights = cut.highlights.map(tell);
    };

    const direct = (dt: number): void => {
      const index = shotAt(cut.shots, time);
      const shot: Shot = cut.shots[index] ?? { start: 0, end: duration(), car: winner(), kind: 'stand', anchor: 0 };
      const kind = choice === 'auto' ? shot.kind : choice;
      // With a chosen camera the car stays put too, only the automatic edit switches between cars.
      const car = choice === 'auto' ? shot.car : (watched ?? (choice === 'free' ? followed : (session.player?.index ?? winner())));
      const cars = ctx.services.get(CarModelsService);
      const pose = cars.poses[car];
      const vehicle = vehicles[car];
      if (!pose || !vehicle) return;
      const stale = choice === 'auto' ? index !== shown : shown === -1;
      if (stale || car !== followed || (director.lost() && time - cutAt > MIN_HOLD)) {
        // The free camera takes over from the one before, so it has to know where the car is now.
        const when = choice === 'free' ? time : choice === 'auto' && stale ? shot.anchor : time + 0.9;
        recorder.sample(Math.min(duration(), when), car, anchor);
        const { from } = shot;
        director.cut(kind, anchor, index + car, choice === 'auto' && stale && from !== undefined ? recorder.sample(from, car, takeOff) : undefined);
        cutAt = time;
        shown = index;
        followed = car;
        stage.cut();
      }
      rig.target = car;
      if (kind === 'onboard') director.ride(dt, pose, vehicle);
      else director.frame(dt, pose.position, vehicle.velocity, choice === 'auto' ? time - shot.start : time);
      rig.sharp = director.sharp;
      // An aerial would stand right in front of a camera on the roof.
      cars.models.forEach((m, i) => m.showAerial(kind !== 'onboard' || i !== car));
    };

    const self: Controller & { record(): void; update(): void; dispose(): void } = {
      get available() {
        return duration() >= MIN_LENGTH && (session.phase === 'finished' || session.config.limit.kind === 'open');
      },
      get active() {
        return active;
      },
      get dt() {
        return active ? step : 0;
      },
      get revision() {
        return revision;
      },
      get rate() {
        return rate;
      },
      get ago() {
        return active ? ago() : 0;
      },
      get cars() {
        return active ? vehicles : NO_CARS;
      },
      get time() {
        return time;
      },
      get duration() {
        return duration();
      },
      get playing() {
        return playing;
      },
      get speed() {
        return speed;
      },
      get camera() {
        return choice;
      },
      get cameraLabel() {
        return director.label;
      },
      get driver() {
        return nameOf(followed);
      },
      get watched() {
        return watched === null ? null : nameOf(watched);
      },
      get highlights() {
        return highlights;
      },
      get happening() {
        const m = momentAt(cut.highlights, time);
        return m ? (highlights[cut.highlights.indexOf(m)] ?? null) : null;
      },
      get slow() {
        return rateAt(cut.slow, time) < 0.9;
      },
      enter: () => {
        if (active) return;
        playbacks = session.competitors.map((c) => createPlaybackCar(c.car, session.track.ground));
        vehicles = playbacks.map((p) => p.vehicle);
        moments = findMoments(recorder);
        watched = null;
        edit();
        active = true;
        playing = true;
        const { scenery } = ctx.services.get(CarModelsService);
        if (scenery) scenery.clock = 0;
        speed = 1;
        step = 0;
        rate = 0;
        choice = 'auto';
        jump(0);
        target = rig.target;
        rig.override = true;
        // The session stands still on its time scale; a pause on top would only mute the replay.
        wasPaused = race.paused;
        race.setPaused(false);
        race.setTimeScale(0);
      },
      leave: () => {
        if (!active) return;
        self.photograph(null);
        active = false;
        step = 0;
        rate = 0;
        revision++;
        const { scenery } = ctx.services.get(CarModelsService);
        if (scenery) {
          scenery.clock = null;
          scenery.ago = 0;
        }
        scenery?.recallMarshals();
        rig.override = false;
        rig.sharp = null;
        for (const m of ctx.services.get(CarModelsService).models) m.showAerial(true);
        rig.target = target;
        race.setTimeScale(1);
        race.setPaused(wasPaused);
        stage.cut();
      },
      toggle: () => {
        windTo = null;
        if (!playing && time >= duration() - 0.05) jump(0);
        playing = !playing;
      },
      seek: (to) => {
        jump(clamp(to, 0, duration()));
      },
      cycleSpeed: () => {
        speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length] ?? 1;
      },
      nextCamera: () => {
        choice = CHOICES[(CHOICES.indexOf(choice) + 1) % CHOICES.length] ?? 'auto';
        shown = -1;
      },
      nextCar: (by) => {
        const order = [null, ...[...session.competitors].sort((a, b) => a.place - b.place).map((c) => c.index)];
        watched = order[(order.indexOf(watched) + by + order.length) % order.length] ?? null;
        edit();
        shown = -1;
      },
      nextMoment: () => {
        const to = nextMoment(cut.highlights, time);
        if (to === null) return;
        jump(to);
        playing = true;
      },
      look: (turn, tilt, zoom) => {
        if (choice !== 'free') {
          choice = 'free';
          shown = -1;
        }
        director.look(turn, tilt, zoom);
      },
      photograph: (view, frame) => {
        const began = photo === null && view !== null;
        if (photo === null && view === null) return;
        photo = view;
        const { camera } = stage;
        if (!view || !frame) {
          director.photograph(null);
          stage.setLens(null);
          camera.clearViewOffset();
          shown = -1;
          return;
        }
        const half = reachOf(view.lens);
        const angle = (reach: number): number => (Math.atan(reach) * 360) / Math.PI;
        director.photograph({ ...view, fov: angle(half / frame.height), high: angle(half), wide: angle(half * frame.shape) });
        stage.setLens(view.blur, frame.height);
        // The middle of the lens is the middle of the frame, wherever the panel leaves room for that.
        const { aspect } = camera;
        camera.setViewOffset(aspect, 1, (0.5 - frame.x) * aspect, 0.5 - frame.y, aspect, 1);
        if (!began) return;
        playing = false;
        choice = 'free';
        shown = -1;
      },
      wind: (by) => {
        const to = clamp((windTo ?? time) + by, 0, duration());
        playing = false;
        if (to < time) jump(Math.max(0, to - RUN_IN));
        windTo = to;
      },
      take: async () => {
        if (!photo) return false;
        const { width, height } = sizeOf(photo.format, stage.renderer.capabilities.maxTextureSize);
        const blob = await stage.picture(width, height, (Math.atan(reachOf(photo.lens)) * 360) / Math.PI);
        if (blob) download(blob, `tenths-${session.config.trackId}-${time.toFixed(2)}s.png`);
        return blob !== null;
      },
      record: () => {
        if (active) return;
        steps++;
        if (steps > stopAt || steps % STEPS_PER_FRAME !== 0) return;
        recorder.push(read);
        recordedTo = session.time;
      },
      update: () => {
        if (!active) return;
        rate = windTo !== null ? (windTo - time > 0.2 ? WIND : 1) : playing ? speed * rateAt(cut.slow, time) : 0;
        const before = time;
        time = Math.min(windTo ?? duration(), time + frameDt * rate);
        if (windTo !== null && time >= windTo) windTo = null;
        step = time - before;
        if (playing && time >= duration()) playing = false;
        const cars = ctx.services.get(CarModelsService);
        for (let i = 0; i < count; i++) {
          const playback = playbacks[i];
          const pose = cars.poses[i];
          if (!playback || !pose) continue;
          recorder.sample(time, i, sample);
          playback.apply(sample);
          copy3(pose.position, sample.position);
          copyQuat(pose.rotation, sample.rotation);
          // A set changed during the race goes on when it did.
          const tire = TIRES[sample.tire];
          if (tire) cars.models[i]?.fit(tire.id);
          cars.models[i]?.update(playback.vehicle, pose, step);
        }
        if (cars.scenery) {
          cars.scenery.clock = step;
          cars.scenery.ago = ago();
        }
        if (step > 0) {
          recorder.eventsBetween(before, time, replayHit);
          sendMarshals(before, time);
        }
        direct(step);
      },
      dispose: () => {
        self.leave();
        offContact();
        offReset();
        offOut();
        offFinish();
        if (current === self) current = null;
      },
    };
    return self;
  };

  ctx.services.get(SessionLayers).add({
    id: 'replay',
    order: 5,
    create: (session, stage) => {
      const controller = createController(session, stage);
      current = controller;
      return {
        update: controller.update,
        afterStep: controller.record,
        dispose: controller.dispose,
      };
    },
  });

  ctx.screens.add({
    id: 'replay',
    mount: (root, params) => {
      const wanted = params['from'] ?? (race.session?.phase === 'finished' ? 'results' : 'race');
      const back = ctx.screens.get(wanted) ? wanted : 'menu';
      const deck = current;
      if (!deck?.available) {
        // The navigator is still mounting this screen, so leave after it has finished.
        queueMicrotask(() => {
          if (ctx.nav.current === 'replay') ctx.nav.go(back);
        });
        return () => undefined;
      }
      deck.enter();
      const leave = (): void => ctx.nav.go(back);
      const sound = (kind: 'move' | 'accept' | 'back'): void => ctx.bus.emit(UiSound, kind);
      const onPad = (): boolean => ctx.services.get(PlayerInputService).own.device === 'pad';
      let pad: ReturnType<typeof createReplayPad>;
      const closePhoto = (): void => {
        panel?.close();
        panel = null;
        bar.hide(false);
        exit = leave;
        // Afresh, as the button that closed it is still down.
        pad = createReplayPad(deck, bar.press);
      };
      const openPhoto = (): void => {
        if (panel) return;
        bar.hide(true);
        panel = createPhotoPanel(root, deck, closePhoto, sound, onPad);
        exit = closePhoto;
      };
      const bar = createReplayBar(root, deck, leave, openPhoto, sound, onPad);
      pad = createReplayPad(deck, bar.press);
      onFrame = () => {
        if (panel) panel.pad(activePad(), frameDt);
        else pad(activePad(), frameDt);
        panel?.refresh();
        bar.refresh();
      };
      exit = leave;
      return () => {
        onFrame = null;
        exit = null;
        panel?.close();
        panel = null;
        bar.dispose();
        deck.leave();
      };
    },
  });

  // Gamepad buttons arrive as actions; the keyboard is handled by the replay bar itself.
  ctx.bus.on(ActionPressed, (action) => {
    if (ctx.nav.current !== 'replay') return;
    if (action === 'pause') exit?.();
    if (action !== 'camera') return;
    if (panel) panel.format();
    else current?.nextCamera();
  });
};
