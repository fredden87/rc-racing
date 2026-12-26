/** Wires the audio into the game: volumes, the autoplay gesture, race events, music and pauses. */
import { serviceSeconds, TYRE_SECONDS } from '@/features/pit-stop';
import type { Session } from '@/features/race';
import {
  CarContact,
  CarFinished,
  KnockedOut,
  CarReleased,
  CarReset,
  CountdownTick,
  CrawlJudged,
  DriftMarked,
  CrowdRoused,
  GatePassed,
  HelpWanted,
  JumpJudged,
  LapCompleted,
  ArmBent,
  PenaltyGiven,
  PitService,
  RaceControlService,
  REPAIR_SECONDS,
  ResumeTick,
  RunJudged,
  SessionFinished,
  SessionLayers,
  StartTone,
  TreeLight,
} from '@/features/race';
import { PodiumOpened } from '@/features/podium';
import { ReplayContact, ReplayService } from '@/features/replay';
import type { SliceContext } from '@/shared';
import { UiSound } from '@/shared';
import { createCaller } from '../caller';
import { sliderGain } from '../mix';
import { Spoken } from '../spoken';
import type { Desk } from './desk';
import { createDesk, glide } from './desk';
import type { EngineFactory } from './engines';
import { loadEngines } from './engines';
import type { Music } from './music';
import { createMusic } from './music';
import * as sfx from './sfx';
import type { Trackside } from './trackside';
import { createTrackside } from './trackside';
import { createVoice } from './voice';

const VOLUMES = [
  { id: 'audio.master', label: 'Master volume', initial: 0.8, bus: 'master' },
  { id: 'audio.engine', label: 'Motors', initial: 0.8, bus: 'engine' },
  { id: 'audio.effects', label: 'Tyres and effects', initial: 0.8, bus: 'effects' },
  { id: 'audio.ambience', label: 'Venue and crowd', initial: 0.6, bus: 'ambience' },
  { id: 'audio.music', label: 'Menu music', initial: 0.45, bus: 'music' },
  { id: 'audio.ui', label: 'Interface', initial: 0.7, bus: 'ui' },
] as const;

/** A page that is left while the sound device still wakes up breaks that promise. Any later click or key asks again. */
const ignore = (): void => undefined;

/** How long a pause fades before the audio hardware sleeps, and how long an interface sound keeps it up. */
const FADE = 0.3;
const UI_AWAKE = 0.7;

export const registerAudio = (ctx: SliceContext): void => {
  for (const v of VOLUMES)
    ctx.settings.add({ id: v.id, kind: 'slider', group: 'Audio', label: v.label, min: 0, max: 1, step: 0.05, initial: v.initial });

  ctx.settings.add({ id: 'audio.voice', kind: 'slider', group: 'Audio', label: 'Race control voice', hint: "Calls laps, places, gaps and the clock in your computer's own English voice", min: 0, max: 1, step: 0.05, initial: 0.7 });

  const race = ctx.services.get(RaceControlService);
  const voice = createVoice();
  let context: AudioContext | null = null;
  let desk: Desk | null = null;
  let music: Music | null = null;
  let engines: EngineFactory | null = null;
  let session: Session | null = null;
  let trackside: Trackside | null = null;
  let pausedFor = 0;
  let awake = 0;
  let realDt = 0;

  const volume = (): void => {
    if (!desk) return;
    for (const v of VOLUMES) glide(desk, desk[v.bus].gain, sliderGain(ctx.settings.number(v.id)), 0.03);
  };
  ctx.settings.onChange((id) => {
    if (id.startsWith('audio.')) volume();
  });

  const wake = (): void => {
    if (context && context.state !== 'running' && !document.hidden) context.resume().catch(ignore);
  };
  /** Browsers only allow sound after the player has touched the page. */
  const unlock = (): void => {
    if (context) {
      if (!race.paused) wake();
      return;
    }
    if (typeof AudioContext === 'undefined') return;
    context = new AudioContext({ latencyHint: 'interactive' });
    desk = createDesk(context);
    music = createMusic(desk);
    volume();
    void loadEngines(context).then((factory) => {
      engines = factory;
    });
    wake();
  };
  for (const type of ['pointerdown', 'keydown', 'touchend', 'click'] as const) window.addEventListener(type, unlock, true);
  document.addEventListener('visibilitychange', () => {
    // Frames stop in a hidden tab, so this cannot wait for the next one.
    if (document.hidden && context) context.suspend().catch(ignore);
    else if (!race.paused) wake();
  });

  const play = (sound: (d: Desk) => void): void => {
    if (desk && context?.state === 'running') sound(desk);
  };
  const mine = (e: { session: Session; index: number }): boolean => e.session.player?.index === e.index || e.session.guest?.index === e.index;

  ctx.bus.on(UiSound, (id) => {
    awake = UI_AWAKE;
    wake();
    if (desk) sfx.uiSound(desk, id);
  });
  // The track is silent until the race goes on, so the count sounds like the menus.
  ctx.bus.on(ResumeTick, () => ctx.bus.emit(UiSound, 'move'));
  ctx.bus.on(CountdownTick, () => play(sfx.countdownBeep));
  ctx.bus.on(StartTone, () => play(sfx.startTone));
  ctx.bus.on(CarReleased, (e) => play((d) => sfx.callTone(d, mine(e))));
  ctx.bus.on(TreeLight, (e) => {
    // Each driver goes by the lamps of their own lane; the other lane's would only lure them away.
    if (mine(e)) play(e.light === 'green' ? sfx.startTone : e.light === 'red' ? sfx.buzzer : sfx.countdownBeep);
  });
  ctx.bus.on(CrawlJudged, (e) => play(e.fault.points > 1 ? sfx.buzzer : sfx.countdownBeep));
  // A mark that was worth having is worth a beep.
  ctx.bus.on(DriftMarked, (e) => {
    if (e.score > 0.35 && mine(e) && (e.index === 0 || !e.session.drift?.twin)) play((d) => sfx.loopBeep(d, true, 0));
  });
  ctx.bus.on(PenaltyGiven, () => play(sfx.buzzer));
  ctx.bus.on(KnockedOut, () => play(sfx.buzzer));
  ctx.bus.on(GatePassed, (e) => {
    // Each gate among the boulders is worth a beep.
    if (e.gate === 0 || e.session.crawl) play((d) => sfx.loopBeep(d, mine(e), trackside?.place(e.index).pan ?? 0));
  });
  ctx.bus.on(LapCompleted, (e) => {
    if (e.best && e.lap > 1 && mine(e)) play(sfx.bestLapChime);
  });
  ctx.bus.on(CarFinished, (e) => {
    if (e.place === 1) play(sfx.finishSignal);
  });
  ctx.bus.on(CrowdRoused, (e) => {
    if (e.session === session && context?.state === 'running') trackside?.cheer(e.strength);
  });
  ctx.bus.on(PitService, (e) => {
    const c = e.session.competitors[e.index];
    const level = trackside?.place(e.index).level ?? 0;
    if (!c || level <= 0) return;
    const nitro = c.car.powertrain.state.type === 'nitro';
    if (e.state === 'done') {
      play((d) => sfx.bodyClips(d, 0, level));
      return;
    }
    const seconds = serviceSeconds(c.car.powertrain);
    play((d) => {
      if (nitro) sfx.fuelGun(d, Math.max(0.6, seconds - 0.8), level);
      else {
        sfx.bodyClips(d, 0.2, level);
        sfx.batteryConnector(d, 1, level);
        sfx.batteryConnector(d, Math.max(2, seconds - 1.8), level);
      }
      // An arm off and a straight one on, for each that is bent.
      c.car.wheels.filter((w) => w.bend > 0).forEach((_, i) => sfx.bodyClips(d, seconds + (c.fitting ? TYRE_SECONDS : 0) + i * REPAIR_SECONDS + 0.4, level));
      // The clicks of the wheel nuts.
      if (c.fitting) for (let i = 0; i < 4; i++) sfx.batteryConnector(d, seconds + (i * TYRE_SECONDS) / 4, level * 0.8);
    });
  });
  ctx.bus.on(ArmBent, (e) => {
    const level = trackside?.place(e.index).level ?? 0;
    if (e.session === session && level > 0) play((d) => sfx.armCrack(d, level));
  });
  ctx.bus.on(CarContact, (e) => {
    if (e.session === session && context?.state === 'running') trackside?.hit(e.index, e.kind, e.speed);
  });
  ctx.bus.on(ReplayContact, (e) => {
    if (context?.state === 'running') trackside?.hit(e.index, e.kind, e.speed);
  });

  const loudness = (): number => sliderGain(ctx.settings.number('audio.master')) * ctx.settings.number('audio.voice');
  ctx.bus.on(Spoken, (call) => voice.say(call, loudness()));

  ctx.systems.add({
    id: 'audio',
    order: 35,
    update: (dt) => {
      realDt = dt;
      if (!desk || !context || !music) return;
      const paused = race.paused;
      pausedFor = paused ? pausedFor + dt : 0;
      awake = Math.max(0, awake - dt);
      glide(desk, desk.world.gain, paused ? 0 : 1, 0.05);
      // A paused game lets the audio hardware sleep, but still answers its own buttons.
      const sleep = document.hidden || (paused && pausedFor > FADE && awake === 0);
      if (sleep && context.state === 'running') context.suspend().catch(ignore);
      else if (!sleep && !paused) wake();
      const screen = ctx.nav.current;
      const racing = screen === 'race' || screen === 'replay' || screen === 'tutorial';
      const current = race.session;
      music.update(!racing && (current === null || current.phase === 'finished') && context.state === 'running');
    },
  });

  ctx.services.get(SessionLayers).add({
    id: 'audio',
    order: 30,
    create: (next, stage) => {
      session = next;
      const replay = ctx.services.get(ReplayService);
      let built: Trackside | null = null;
      const caller = next.config.mode !== 'tutorial' && (next.player || next.config.duty) ? createCaller(next) : null;
      if (caller && ctx.settings.number('audio.voice') > 0) voice.prepare();
      const here = (e: { session: Session }): boolean => e.session === next;
      const offs = caller && [
        ctx.bus.on(LapCompleted, (e) => here(e) && caller.lap(e.index, e.time, e.best)),
        ctx.bus.on(CarFinished, (e) => here(e) && caller.finished(e.index, e.place)),
        ctx.bus.on(KnockedOut, (e) => here(e) && caller.out(e.index, e.place, e.left)),
        ctx.bus.on(PenaltyGiven, (e) => here(e) && caller.jumpStart(e.index, e.seconds)),
        ctx.bus.on(CarReset, (e) => here(e) && caller.marshal(e.index)),
        ctx.bus.on(HelpWanted, (e) => here(e) && caller.help(e.index)),
        ctx.bus.on(JumpJudged, (e) => here(e) && caller.jump(e.index, e.name, e.points)),
        ctx.bus.on(RunJudged, (e) => here(e) && caller.run(e.score, e.place, e.friend)),
        ctx.bus.on(SessionFinished, (e) => here(e) && caller.closed(e.results)),
        ctx.bus.on(PodiumOpened, (e) => here(e) && caller.podium(e.order, e.series)),
      ];
      return {
        update: ({ dt }) => {
          const screen = ctx.nav.current;
          const call = caller?.next() ?? null;
          if (race.paused || (screen !== 'race' && screen !== 'podium')) voice.hush();
          else if (call) voice.say(call, loudness());
          // The first frames of a session may come before the gesture or the worklet.
          if (!built) {
            if (!desk || !engines) return;
            built = createTrackside(desk, engines, next, stage);
            trackside = built;
          }
          const behind = next.phase === 'finished' && screen !== 'race' && screen !== 'replay';
          // Nothing is scheduled while paused, or it would all sound at once on resume.
          const carDt = replay.active === true ? (replay.dt ?? 0) : dt;
          built.update({ realDt: race.paused ? 0 : realDt, carDt, replay, duck: screen === 'podium' ? 0 : behind ? 0.35 : 1 });
        },
        dispose: () => {
          for (const off of offs ?? []) off();
          voice.hush();
          built?.dispose();
          if (trackside === built) trackside = null;
          if (session === next) session = null;
        },
      };
    },
  });
};
