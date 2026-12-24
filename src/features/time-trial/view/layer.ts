import type { SliceContext } from '@/shared';
import { clamp, FIXED_DT, quat, smoothstep, vec3 } from '@/shared';
import { SessionLayers } from '@/features/race';
import type { Pose } from '@/features/vehicle-dynamics';
import { decodeGhost, encodeGhost } from '../codec';
import { createGhost, type Ghost } from '../ghost';
import { createLapRecorder } from '../recorder';
import { createRecordStore } from '../records';
import { TimeTrialService, TrialRecordSet } from '../types';
import { createGhostCar, type GhostCar } from './model';

export const registerTimeTrial = (ctx: SliceContext): void => {
  const store = createRecordStore();
  let delta: number | null = null;

  ctx.services.provide(TimeTrialService, {
    record: (trackId, power) => store.get(trackId, power),
    get delta() {
      return delta;
    },
  });
  ctx.saves.add({ id: 'time-trial', version: 1, dump: store.dump, load: store.load, reset: store.reset });

  ctx.services.get(SessionLayers).add({
    id: 'time-trial',
    order: 25,
    create: (session, stage) => {
      const me = session.player;
      if (session.config.mode !== 'trial' || !me) return null;
      const { track } = session;
      const trackId = session.config.trackId;
      const power = me.entry.power;
      let ghost: Ghost | null = null;
      let shell: GhostCar | null = null;
      // The model is rebuilt between frames, not inside a physics step.
      let stale = true;
      const pose: Pose = { position: vec3(), rotation: quat() };

      const rebuild = (): void => {
        stale = false;
        shell?.dispose();
        shell = null;
        ghost = null;
        const record = store.get(trackId, power);
        if (!record) return;
        const { poses, count } = decodeGhost(record.ghost);
        ghost = createGhost(poses, count, record.time, track);
        shell = createGhostCar(ghost, record, power, track, stage.quality);
        stage.scene.add(shell.group);
      };

      const recorder = createLapRecorder(session, (time, poses, count) => {
        const previous = store.get(trackId, power)?.time ?? null;
        const { carId, look } = me.entry;
        const better = store.offer(trackId, power, { time, carId, livery: look.livery, number: look.number, ghost: encodeGhost(poses, count) });
        if (!better) return;
        stale = true;
        ctx.requestSave();
        ctx.bus.emit(TrialRecordSet, { trackId, power, time, previous });
      });
      delta = null;

      return {
        afterStep: recorder.afterStep,
        update: ({ dt, alpha }) => {
          if (stale) rebuild();
          const t = me.lapTime === null ? null : Math.max(0, me.lapTime - (1 - alpha) * FIXED_DT);
          if (!ghost || !shell || t === null) {
            delta = null;
            shell?.hide();
            return;
          }
          const into = clamp(me.progress - me.lap * track.center.length, 0, track.center.length);
          delta = me.missedGate || into < 0.5 ? null : t - ghost.timeAt(into);
          if (t > ghost.time + 1) {
            shell.hide();
            return;
          }
          const at = Math.min(t, ghost.time);
          const p = ghost.pose(at, pose).position;
          // Fade it out of the lens, and thin it where it covers the player's own car.
          const camera = stage.camera.position;
          const near = smoothstep(0.4, 1.5, Math.hypot(p.x - camera.x, p.y - camera.y, p.z - camera.z));
          const over = 0.3 + 0.7 * smoothstep(0.1, 0.8, Math.hypot(p.x - me.car.position.x, p.z - me.car.position.z));
          shell.show(at, dt, near * over * (1 - smoothstep(ghost.time, ghost.time + 1, t)));
        },
        dispose: () => {
          shell?.dispose();
          shell = null;
          delta = null;
        },
      };
    },
  });
};
