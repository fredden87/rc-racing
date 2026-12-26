import type { SliceContext } from '@/shared';
import { clamp, FIXED_DT, quat, smoothstep, vec3 } from '@/shared';
import { carById } from '@/features/cars';
import { ownName, SessionLayers } from '@/features/race';
import type { Pose } from '@/features/vehicle-dynamics';
import { type Mark, marksOf, nextMark } from '../board';
import { decodeGhost, encodeGhost } from '../codec';
import { createGhost, type Ghost } from '../ghost';
import type { Pacer } from '../pacer';
import { AT_ONCE, createPacer } from '../pacer';
import { tryOut } from '../own-marks';
import { openLap, packLap } from '../challenge';
import { createLapRecorder } from '../recorder';
import { createRecordStore, migrateRecords, RECORDS_VERSION } from '../records';
import { createSplits } from '../splits';
import { TimeTrialService, TrialRecordSet } from '../types';
import { createGhostCar, type GhostCar, type GhostLook } from './model';

/** Physics steps of the pacer's car per frame while the player drives. */
const DRIVING = 160;

export const registerTimeTrial = (ctx: SliceContext): void => {
  const store = createRecordStore();
  const friends = createRecordStore();
  let delta: number | null = null;
  let chasing: number | null = null;
  const splits = createSplits();
  ctx.settings.add({ id: 'trial.ghost', kind: 'choice', group: 'Driving', label: 'Time trial ghost', hint: 'Without a mark left to beat, or a best lap yet, the other one drives', initial: 'mark',
    options: [{ value: 'mark', label: 'Next mark' }, { value: 'best', label: 'Your best' }, { value: 'friend', label: 'A friend' }, { value: 'off', label: 'None' }] });

  ctx.services.provide(TimeTrialService, {
    record: (trackId, power) => store.get(trackId, power),
    friend: (trackId, power) => friends.get(trackId, power),
    packLap: (trackId, power) => {
      const lap = store.get(trackId, power);
      const driver = ownName(ctx.settings);
      return lap && packLap({ trackId, power, lap: driver ? { ...lap, driver } : lap });
    },
    openLap: (text) => {
      const { trackId, power, lap } = openLap(text);
      friends.put(trackId, power, lap);
      ctx.requestSave();
      return { trackId, power, driver: lap.driver ?? null };
    },
    get chasing() {
      return chasing;
    },
    get delta() {
      return delta;
    },
    get splits() {
      return chasing === null ? null : splits.parts;
    },
  });
  ctx.saves.add({ id: 'time-trial', version: RECORDS_VERSION, migrate: migrateRecords, dump: store.dump, load: store.load, reset: store.reset });
  ctx.saves.add({ id: 'friend-laps', version: RECORDS_VERSION, migrate: migrateRecords, dump: friends.dump, load: friends.load, reset: friends.reset });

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
      // Ghosts change between frames, not inside a physics step.
      let stale = true;
      tryOut(track, power);
      const marks = marksOf(trackId, power);
      /** Drives the lap of the next mark. */
      let pacer: Pacer | null = null;
      let paced = '';
      /** Every ghost car of this session: building one takes several frames, so that happens while loading. */
      const garage = new Map<string, GhostCar>();
      const shellOf = (look: GhostLook): GhostCar => {
        const key = `${look.carId} ${look.livery} ${look.number}`;
        let car = garage.get(key);
        if (!car) {
          car = createGhostCar(look, power, track, stage.quality);
          stage.scene.add(car.group);
          garage.set(key, car);
        }
        return car;
      };
      const lookOf = (mark: Mark): GhostLook => ({ carId: mark.carId, livery: carById(mark.carId).liveries[0]?.id ?? '', number: mark.number });
      const own: GhostLook = { carId: me.entry.carId, livery: me.entry.look.livery, number: me.entry.look.number };
      const pose: Pose = { position: vec3(), rotation: quat() };

      const rebuild = (): void => {
        stale = false;
        shell?.hide();
        shell = null;
        ghost = null;
        chasing = null;
        const wish = ctx.settings.choice('trial.ghost');
        if (wish === 'off') return;
        const record = store.get(trackId, power);
        const mark = nextMark(marks, record?.time ?? null);
        const friend = wish === 'friend' ? friends.get(trackId, power) : null;
        const lap = friend ?? record;
        if (!friend && mark && (wish !== 'best' || !record)) {
          if (paced !== mark.id) {
            pacer = createPacer(track, power, mark);
            paced = mark.id;
          }
          if (!pacer?.done) return;
          ghost = pacer.ghost;
          if (ghost) shell = shellOf(lookOf(mark));
        } else if (lap) {
          const { poses, count } = decodeGhost(lap.ghost);
          ghost = createGhost(poses, count, lap.time, track);
          shell = shellOf(lap);
        }
        chasing = ghost?.time ?? null;
      };
      const offSettings = ctx.settings.onChange((id) => {
        if (id === 'trial.ghost') stale = true;
      });

      const recorder = createLapRecorder(session, (time, poses, count) => {
        if (ghost) splits.finish(time - ghost.time);
        const previous = store.get(trackId, power)?.time ?? null;
        const { carId, look } = me.entry;
        const better = store.offer(trackId, power, { time, carId, livery: look.livery, number: look.number, ghost: encodeGhost(poses, count) });
        if (!better) return;
        stale = true;
        ctx.requestSave();
        ctx.bus.emit(TrialRecordSet, { trackId, power, time, previous });
      });
      delta = null;
      splits.clear();
      let lap = -1;
      // While everything else loads there is time to drive the first one at once.
      rebuild();
      while (pacer && !(pacer as Pacer).done) (pacer as Pacer).work(AT_ONCE);
      rebuild();
      // One good lap can beat several marks at once, or make the player's own car the next ghost.
      if (ctx.settings.choice('trial.ghost') !== 'off') {
        const best = store.get(trackId, power)?.time ?? null;
        if (ctx.settings.choice('trial.ghost') !== 'best') for (const m of marks) if (best === null || best >= m.time) shellOf(lookOf(m));
        shellOf(own);
      }

      return {
        afterStep: recorder.afterStep,
        update: ({ dt, alpha }) => {
          if (stale) rebuild();
          if (pacer && !pacer.done) {
            pacer.work(DRIVING);
            if (pacer.done) rebuild();
          }
          const t = me.lapTime === null ? null : Math.max(0, me.lapTime - (1 - alpha) * FIXED_DT);
          if (!ghost || !shell || t === null) {
            delta = null;
            shell?.hide();
            return;
          }
          const into = clamp(me.progress - me.lap * track.center.length, 0, track.center.length);
          delta = me.missedGate || into < 0.5 ? null : t - ghost.timeAt(into);
          if (me.lap !== lap) {
            lap = me.lap;
            splits.start();
          }
          splits.follow(into / track.center.length, delta);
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
          shell.show(ghost, at, dt, near * over * (1 - smoothstep(ghost.time, ghost.time + 1, t)));
        },
        dispose: () => {
          offSettings();
          for (const car of garage.values()) car.dispose();
          garage.clear();
          shell = null;
          delta = null;
          chasing = null;
        },
      };
    },
  });
};
