import * as THREE from 'three';
import { CameraRigService } from '@/features/camera';
import { paintOf } from '@/features/cars';
import { createMenuInput } from '@/features/input';
import type { Session } from '@/features/race';
import { CarModelsService, CrowdRoused, RaceControlService, SessionFinished, SessionLayers } from '@/features/race';
import { podiumOf } from '@/features/tracks';
import type { SliceContext } from '@/shared';
import { clamp01, lerp, quat, smoothstep, UiSound, vec3 } from '@/shared';
import type { Stage } from '@/shared/render';
import type { Honoured } from '../places';
import { earnsCeremony, faceOf, podiumRows, raceHonours, seriesHonours } from '../places';
import type { Placing } from '../types';
import { PodiumOpened, PodiumService } from '../types';
import { showCaption } from '../ui/caption';
import { createConfetti } from './confetti';

/** Seconds until the result sheet comes by itself. */
const LENGTH = 8;
/** A series is not won every evening. */
const SERIES_LENGTH = 13;
/** When the paper cannons go off after a series, s. */
const SALVOS = [0.9, 4.6, 8.3] as const;
/** Half the height of the picture at one metre, in a wide window. */
const LENS = Math.tan((20 * Math.PI) / 180);
/** The cars lie across their step in front of the drivers' feet, nose a little to the viewer. */
const CAR_AHEAD = 0.17;
const CAR_TURN = 1.25;

/** At night and in the hall a lamp is turned on them: where it hangs, seen from the podium (aside, up, in front), and how bright it is. */
const FLOODLIGHT = { aside: -0.5, up: 0.75, front: 0.8, intensity: 3.4 } as const;

interface Ceremony {
  readonly due: boolean;
  readonly rows: readonly Honoured[];
  /** The series they are honoured for, null for a race. */
  readonly series: string | null;
  celebrate(series: string, standings: readonly Placing[]): void;
  open(): void;
  /** False when it is over. */
  update(dt: number): boolean;
  close(): void;
  film(): void;
}

export const registerPodium = (ctx: SliceContext): void => {
  let current: Ceremony | null = null;
  let onFrame: ((dt: number) => void) | null = null;
  const input = createMenuInput((kind) => ctx.bus.emit(UiSound, kind));

  ctx.services.provide(PodiumService, {
    get due() {
      return current?.due ?? false;
    },
    celebrate: (series, standings) => current?.celebrate(series, standings),
  });

  const createCeremony = (session: Session, stage: Stage): Ceremony & { dispose(): void } => {
    const race = ctx.services.get(RaceControlService);
    const rig = ctx.services.get(CameraRigService);
    const cars = ctx.services.get(CarModelsService);
    const place = podiumOf(session.track);
    const drivers = [session.player, session.guest].flatMap((c) => (c ? [c.index] : []));
    /** Only the main of a championship can end a series. */
    const confetti = place && session.config.mode === 'championship' && session.config.start === 'grid' ? createConfetti(place, session.track.ground, stage.scene) : null;
    let rows: readonly Honoured[] = [];
    let series: string | null = null;
    let due = false;
    let active = false;
    let clock = 0;
    const aim = new THREE.Vector3();
    /** The light of the race, to go back to. */
    let light: { readonly direction: THREE.Vector3; readonly intensity: number } | null = null;
    const turn = quat();
    const spot = { position: vec3(), rotation: turn };
    const off = ctx.bus.on(SessionFinished, (e) => {
      if (e.session !== session) return;
      // Whoever books the race for a series may have heard of it first.
      if (series !== null) return;
      rows = raceHonours(podiumRows(session.config, e.results));
      due = place !== null && earnsCeremony(session.config, e.results, drivers);
    });

    const length = (): number => (series === null ? LENGTH : SERIES_LENGTH);

    const film = (): void => {
      if (!place || !active) return;
      // From low beside the runner-up round to the front, and in on the winner.
      const t = smoothstep(0, 1, clamp01(clock / length()));
      // A tall window steps back and takes a wider lens.
      const narrow = Math.sqrt(Math.max(1, 1.25 / stage.camera.aspect));
      const angle = place.yaw + lerp(-0.62, 0.22, t);
      const away = lerp(4.8, 4.3, t) * narrow;
      const cam = stage.camera;
      cam.position.set(place.x + Math.sin(angle) * away, place.y + lerp(0.75, 1.35, t), place.z + Math.cos(angle) * away);
      const floor = session.track.ground.heightAt(cam.position.x, cam.position.z) + 0.35;
      cam.position.y = Math.max(cam.position.y, floor);
      aim.set(place.x, place.y + 1.07, place.z);
      cam.lookAt(aim);
      const fov = (Math.atan(LENS * narrow) * 360) / Math.PI;
      if (Math.abs(cam.fov - fov) > 0.01) {
        cam.fov = fov;
        cam.updateProjectionMatrix();
      }
      stage.focus(aim);
    };

    const self: Ceremony & { dispose(): void } = {
      get due() {
        return due;
      },
      get rows() {
        return rows;
      },
      get series() {
        return series;
      },
      celebrate: (name, standings) => {
        const honoured = place ? seriesHonours(standings, session.config.entries) : [];
        if (honoured.length === 0) return;
        rows = honoured;
        series = name;
        due = true;
      },
      open: () => {
        if (active || !place) return;
        active = true;
        due = false;
        clock = 0;
        race.setPaused(false);
        race.setTimeScale(0);
        rig.override = true;
        cars.scenery?.recallMarshals();
        cars.scenery?.crown(
          rows.flatMap((r) => {
            const c = session.competitors[r.index];
            return c ? [{ face: faceOf(r.name), shirt: paintOf(c.spec, c.entry.look).base }] : [];
          }),
          series !== null,
        );
        // The rest of the field has gone back to the pits.
        for (const m of cars.models) m.group.visible = false;
        if (session.config.time === 'night' || session.track.def.venue === 'hall') {
          light = { direction: stage.sunDirection.clone(), intensity: stage.sun.intensity };
          const { aside, up, front, intensity } = FLOODLIGHT;
          const s = Math.sin(place.yaw);
          const c = Math.cos(place.yaw);
          stage.sunDirection.set(s * front + c * aside, up, c * front - s * aside).normalize();
          stage.sun.intensity = intensity;
        }
        rows.forEach((r, i) => {
          const step = place.steps[i];
          const model = cars.models[r.index];
          const c = session.competitors[r.index];
          if (!step || !model || !c) return;
          const yaw = place.yaw + CAR_TURN;
          turn.x = turn.z = 0;
          turn.y = Math.sin(yaw / 2);
          turn.w = Math.cos(yaw / 2);
          spot.position.x = step.x + Math.sin(place.yaw) * CAR_AHEAD;
          spot.position.y = step.y + c.car.params.cgHeight;
          spot.position.z = step.z + Math.cos(place.yaw) * CAR_AHEAD;
          model.update(c.car, spot, 0);
          model.idle(0, 0.5);
          model.group.visible = true;
        });
        film();
        stage.cut();
        ctx.bus.emit(CrowdRoused, { session, strength: 1 });
        ctx.bus.emit(PodiumOpened, { session, order: rows.map((r) => r.index), series });
      },
      update: (dt) => {
        if (series !== null) {
          for (const at of SALVOS)
            if (clock < at && clock + dt >= at) {
              confetti?.fire();
              ctx.bus.emit(CrowdRoused, { session, strength: 1 });
            }
          confetti?.update(dt);
        }
        clock += dt;
        // The session stands still, but flags and people move on.
        if (cars.scenery) cars.scenery.clock = dt;
        return clock < length();
      },
      close: () => {
        if (!active) return;
        active = false;
        confetti?.clear();
        if (light) {
          stage.sunDirection.copy(light.direction);
          stage.sun.intensity = light.intensity;
          light = null;
        }
        for (const m of cars.models) m.group.visible = true;
        if (cars.scenery) cars.scenery.clock = null;
        cars.scenery?.crown([]);
        rig.override = false;
        race.setTimeScale(1);
        stage.cut();
      },
      film,
      dispose: () => {
        self.close();
        confetti?.dispose();
        off();
        if (current === self) current = null;
      },
    };
    return self;
  };

  ctx.services.get(SessionLayers).add({
    id: 'podium',
    // After the camera rig, which keeps the focus and the shadows on the player's car.
    order: 12,
    create: (session, stage) => {
      const ceremony = createCeremony(session, stage);
      current = ceremony;
      return { update: ceremony.film, dispose: ceremony.dispose };
    },
  });

  // Before the session draws itself, so that the scenery gets its clock in the same frame.
  ctx.systems.add({ id: 'podium', order: 9, update: (dt) => onFrame?.(dt) });

  ctx.screens.add({
    id: 'podium',
    mount: (root) => {
      const ceremony = current;
      const leave = (): void => {
        if (ctx.nav.current === 'podium') ctx.nav.go('results');
      };
      if (!ceremony?.due) {
        // The navigator is still mounting this screen, so leave after it has finished.
        queueMicrotask(leave);
        return () => undefined;
      }
      ceremony.open();
      showCaption(root, ceremony.rows, ceremony.series, () => {
        ctx.bus.emit(UiSound, 'accept');
        leave();
      });
      input.attach(root, leave);
      input.focus();
      onFrame = (dt) => {
        input.poll(dt);
        if (onFrame && !ceremony.update(dt)) leave();
      };
      return () => {
        onFrame = null;
        input.attach(null, null);
        ceremony.close();
      };
    },
  });
};
