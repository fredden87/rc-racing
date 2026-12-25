import * as THREE from 'three';
import { CameraRigService } from '@/features/camera';
import { paintOf } from '@/features/cars';
import { createMenuInput } from '@/features/input';
import type { ResultRow, Session } from '@/features/race';
import { CarModelsService, CrowdRoused, RaceControlService, SessionFinished, SessionLayers } from '@/features/race';
import { podiumOf } from '@/features/tracks';
import type { SliceContext } from '@/shared';
import { clamp01, lerp, quat, smoothstep, UiSound, vec3 } from '@/shared';
import type { Stage } from '@/shared/render';
import { earnsCeremony, faceOf, podiumRows } from '../places';
import { PodiumOpened, PodiumService } from '../types';
import { showCaption } from '../ui/caption';

/** Seconds until the result sheet comes by itself. */
const LENGTH = 8;
/** Half the height of the picture at one metre, in a wide window. */
const LENS = Math.tan((20 * Math.PI) / 180);
/** The cars lie across their step in front of the drivers' feet, nose a little to the viewer. */
const CAR_AHEAD = 0.17;
const CAR_TURN = 1.25;

interface Ceremony {
  readonly due: boolean;
  readonly rows: readonly ResultRow[];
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
  });

  const createCeremony = (session: Session, stage: Stage): Ceremony & { dispose(): void } => {
    const race = ctx.services.get(RaceControlService);
    const rig = ctx.services.get(CameraRigService);
    const cars = ctx.services.get(CarModelsService);
    const place = podiumOf(session.track);
    const drivers = [session.player, session.guest].flatMap((c) => (c ? [c.index] : []));
    let rows: readonly ResultRow[] = [];
    let due = false;
    let active = false;
    let clock = 0;
    const aim = new THREE.Vector3();
    const turn = quat();
    const spot = { position: vec3(), rotation: turn };
    const off = ctx.bus.on(SessionFinished, (e) => {
      if (e.session !== session) return;
      rows = podiumRows(session.config, e.results);
      due = place !== null && earnsCeremony(session.config, e.results, drivers);
    });

    const film = (): void => {
      if (!place || !active) return;
      // From low beside the runner-up round to the front, and in on the winner.
      const t = smoothstep(0, 1, clamp01(clock / LENGTH));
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
        );
        // The rest of the field has gone back to the pits.
        for (const m of cars.models) m.group.visible = false;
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
        ctx.bus.emit(PodiumOpened, { session, order: rows.map((r) => r.index) });
      },
      update: (dt) => {
        clock += dt;
        // The session stands still, but flags and people move on.
        if (cars.scenery) cars.scenery.clock = dt;
        return clock < LENGTH;
      },
      close: () => {
        if (!active) return;
        active = false;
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
      showCaption(root, ceremony.rows, () => {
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
