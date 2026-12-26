import { describe, expect, it } from 'vitest';
import { createEventBus, FIXED_DT, quat, vec3 } from '@/shared';
import { carById, defaultSetup } from '@/features/cars';
import { createSession } from '@/features/race';
import type { SessionConfig } from '@/features/race';
import { buildTrack, drawLayout, setOwnTracks, survey, trackById, TRACKS } from '@/features/tracks';
import type { Pose } from '@/features/vehicle-dynamics';
import { beaten, marksOf, newlyBeaten, nextMark } from './board';
import { openLap, packLap } from './challenge';
import { decodeGhost, encodeGhost, SAMPLE_HZ, STRIDE, writeSample } from './codec';
import { createGhost } from './ghost';
import { createPacer } from './pacer';
import { createSplits, PARTS } from './splits';
import { tryOut } from './own-marks';
import { createLapRecorder } from './recorder';
import { createRecordStore, migrateRecords, RECORDS_VERSION } from './records';

const at = (x: number, y: number, z: number, yaw: number, roll = 0): Pose => {
  const q = [Math.sin(roll / 2) * Math.sin(yaw / 2), Math.sin(yaw / 2) * Math.cos(roll / 2), Math.sin(roll / 2) * Math.cos(yaw / 2), Math.cos(yaw / 2) * Math.cos(roll / 2)];
  return { position: vec3(x, y, z), rotation: { x: q[0] ?? 0, y: q[1] ?? 0, z: q[2] ?? 0, w: q[3] ?? 1 } };
};

const lap = (samples: number): Float32Array => {
  const poses = new Float32Array(samples * STRIDE);
  for (let i = 0; i < samples; i++) writeSample(poses, i, at(i * 0.1 - 20, 0.05 + i * 0.001, 30 - i * 0.07, i * 0.09, i * 0.031));
  return poses;
};

describe('ghost encoding', () => {
  it('comes back within a few millimetres and a fraction of a degree', () => {
    const poses = lap(300);
    const back = decodeGhost(encodeGhost(poses, 300));
    expect(back.count).toBe(300);
    for (let i = 0; i < 300; i++) {
      const o = i * STRIDE;
      for (let k = 0; k < 3; k++) expect(Math.abs((back.poses[o + k] ?? 0) - (poses[o + k] ?? 0))).toBeLessThan(0.0012);
      let dot = 0;
      for (let k = 3; k < 7; k++) dot += (back.poses[o + k] ?? 0) * (poses[o + k] ?? 0);
      expect(Math.abs(dot)).toBeGreaterThan(0.99999);
    }
  });

  it('is compact', () => {
    expect(encodeGhost(lap(600), 600).length).toBeLessThan(600 * 14);
  });

  it('rejects what it did not write', () => {
    expect(() => decodeGhost('not base64 at all!')).toThrow();
    expect(() => decodeGhost(btoa('hello'))).toThrow();
    expect(() => decodeGhost('A'.repeat(100000))).toThrow();
  });
});

describe('records', () => {
  const record = (time: number) => ({ time, carId: 'quadrel', livery: 'signal', number: 7, ghost: encodeGhost(lap(Math.floor(time * SAMPLE_HZ) + 2), Math.floor(time * SAMPLE_HZ) + 2) });

  it('keeps laps on the mirrored track apart', () => {
    const store = createRecordStore();
    store.offer('foxhole-mirrored', 'electric', record(20));
    expect(store.get('foxhole', 'electric')).toBeNull();
    expect(openLap(packLap({ trackId: 'foxhole-mirrored', power: 'electric', lap: record(20) })).trackId).toBe('foxhole-mirrored');
  });

  it('forgets laps of a track that was laid anew and keeps the others', () => {
    const store = createRecordStore();
    store.offer('quayside', 'nitro', record(18.5));
    store.offer('foxhole', 'nitro', record(20));
    store.load(migrateRecords(JSON.parse(JSON.stringify(store.dump())), 1));
    expect(store.get('quayside', 'nitro')).toBeNull();
    expect(store.get('foxhole', 'nitro')?.time).toBe(20);
  });

  it('travel to a friend and back unchanged', () => {
    const sent = { trackId: 'boxwood', power: 'nitro' as const, lap: record(15.25) };
    expect(openLap(packLap(sent))).toEqual(sent);
    // With a name on it, if there is one; from a file it could be anything.
    const named = (driver: unknown): string => JSON.stringify({ ...(JSON.parse(packLap(sent)) as object), lap: { ...sent.lap, driver } });
    expect(openLap(named('Alex Rowe')).lap.driver).toBe('Alex Rowe');
    expect(openLap(named('  Alex\n the Unbeatable of Foxhole ')).lap.driver).toBe('Alex the Unbeata');
    expect(openLap(named('   ')).lap).toEqual(sent.lap);
    expect(() => openLap(named(7))).toThrow('damaged');
  });

  it('say in plain words what is wrong with a lap that cannot be raced', () => {
    const file = (change: object): string => JSON.stringify({ ...(JSON.parse(packLap({ trackId: 'foxhole', power: 'electric', lap: record(20) })) as object), ...change });
    expect(() => openLap(file({}))).not.toThrow();
    expect(() => openLap('hello')).toThrow('holds no lap');
    expect(() => openLap('{"kind":"tenths-save"}')).toThrow('holds no lap');
    expect(() => openLap(file({ version: RECORDS_VERSION + 1 }))).toThrow('newer version');
    expect(() => openLap(file({ trackId: 'moon' }))).toThrow('newer version');
    expect(() => openLap(file({ trackId: 'lanternfield', version: 6 }))).toThrow('laid out anew');
    expect(() => openLap(file({ power: 'steam' }))).toThrow('damaged');
    expect(() => openLap(file({ lap: { ...record(20), time: 12 } }))).toThrow('damaged');
  });

  it('count on a layout of your own only as long as it keeps its shape', () => {
    const drawn = drawLayout('own-3', 'Home', 'foxhole', 5);
    const bent = { ...drawn, obstacles: [] };
    const put = (d: typeof drawn): void => setOwnTracks([survey(d).def]);
    put(drawn);
    const store = createRecordStore();
    store.offer('own-3', 'electric', record(16));
    expect(store.get('own-3', 'electric')?.time).toBe(16);
    const sent = packLap({ trackId: 'own-3', power: 'electric', lap: store.get('own-3', 'electric') ?? record(1) });
    put(bent);
    expect(store.get('own-3', 'electric')).toBeNull();
    expect(() => openLap(sent)).toThrow('a layout you do not have');
    // A slower lap of the new shape takes its place.
    expect(store.offer('own-3', 'electric', record(20))).toBe(true);
    expect(store.get('own-3', 'electric')?.time).toBe(20);
    // A friend has the same layout under another number.
    setOwnTracks([survey({ ...drawn, id: 'own-9', name: 'Theirs' }).def]);
    expect(openLap(sent).trackId).toBe('own-9');
    // Layouts come and go: old ones do not fill up the save.
    for (let i = 0; i < 40; i++) store.offer(`own-${100 + i}`, 'nitro', record(20));
    expect(Object.keys((store.dump() as { records: object }).records)).toHaveLength(24);
    const back = createRecordStore();
    back.load(JSON.parse(JSON.stringify(store.dump())));
    expect(back.dump()).toEqual(store.dump());
    setOwnTracks([]);
  });

  it('takes a save through every version in between', () => {
    const store = createRecordStore();
    for (const id of ['saltpan', 'backyard', 'boxwood']) store.offer(id, 'electric', record(20));
    let data: unknown = store.dump();
    for (let version = 4; version < RECORDS_VERSION; version++) data = migrateRecords(data, version);
    store.load(data);
    expect(['saltpan', 'backyard', 'boxwood'].map((id) => store.get(id, 'electric')?.time)).toEqual([undefined, undefined, 20]);
  });

  it('keeps only the best lap per track and power type', () => {
    const store = createRecordStore();
    expect(store.offer('foxhole', 'electric', record(20))).toBe(true);
    expect(store.offer('foxhole', 'electric', record(21))).toBe(false);
    expect(store.offer('foxhole', 'electric', record(19))).toBe(true);
    expect(store.offer('foxhole', 'nitro', record(22))).toBe(true);
    expect(store.get('foxhole', 'electric')?.time).toBe(19);
    expect(store.get('boxwood', 'electric')).toBeNull();
  });

  it('round trips through the save file and refuses tampering', () => {
    const store = createRecordStore();
    store.offer('foxhole', 'nitro', record(18.5));
    const text = JSON.stringify(store.dump());
    const back = createRecordStore();
    back.load(JSON.parse(text));
    expect(back.get('foxhole', 'nitro')).toEqual(store.get('foxhole', 'nitro'));
    for (const [from, to] of [
      ['18.5', '-1'],
      ['18.5', '9'],
      ['quadrel', 'tank'],
      ['foxhole|nitro', 'foxhole|steam'],
    ] as const) expect(() => back.load(JSON.parse(text.replace(from, to)))).toThrow();
    expect(back.get('foxhole', 'nitro')?.time).toBe(18.5);
  });
});

describe('recording a session', () => {
  const config: SessionConfig = {
    mode: 'trial',
    trackId: 'foxhole',
    time: 'noon',
    limit: { kind: 'open' },
    start: 'grid',
    difficulty: 'medium',
    seed: 1,
    assists: { steering: 0.5, stability: 0.5 },
    entries: [{ name: 'You', driver: 'player', carId: 'quadrel', power: 'electric', setup: defaultSetup(carById('quadrel')), look: { livery: 'signal', custom: null, number: 7 }, skill: 0 }],
  };

  it('delivers a complete lap that plays back where the car was', () => {
    // The car is carried along the centre line at 8 m/s, which needs no driving.
    const session = createSession(config, createEventBus(), () => undefined);
    const me = session.player;
    if (!me) throw new Error('no player');
    const { center, ground } = session.track;
    const p = { x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 };
    const laps: { time: number; poses: Float32Array; count: number }[] = [];
    const recorder = createLapRecorder(session, (time, poses, count) => laps.push({ time, poses: poses.slice(0, count * STRIDE), count }));
    // Wait out the countdown on the grid, so that the line is seen being crossed.
    while (session.phase !== 'racing') session.step(FIXED_DT);
    let s = me.s;
    for (let i = 0; i < 60 / FIXED_DT && laps.length === 0; i++) {
      s += 8 * FIXED_DT;
      center.at(s, p);
      me.car.position.x = p.x;
      me.car.position.z = p.z;
      me.car.position.y = ground.heightAt(p.x, p.z) + me.car.params.cgHeight;
      me.car.velocity.x = p.tx * 8;
      me.car.velocity.z = p.tz * 8;
      session.step(FIXED_DT);
      recorder.afterStep();
    }
    const done = laps[0];
    if (!done) throw new Error('no lap');
    expect(done.time).toBeCloseTo(center.length / 8, 0);
    expect(Math.abs(done.count - done.time * SAMPLE_HZ)).toBeLessThan(4);

    const ghost = createGhost(done.poses, done.count, done.time, session.track);
    const pose: Pose = { position: vec3(), rotation: quat() };
    for (const share of [0.1, 0.4, 0.8]) {
      const metres = center.length * share;
      expect(ghost.timeAt(metres)).toBeCloseTo(metres / 8, 0);
      center.at(session.track.startS + metres, p);
      ghost.pose(ghost.timeAt(metres), pose);
      expect(Math.hypot(pose.position.x - p.x, pose.position.z - p.z)).toBeLessThan(0.5);
    }
  });
});

describe('lap board', () => {
  const marks = marksOf('foxhole', 'electric');
  const [newcomer, regular, record] = marks.map((m) => m.time) as [number, number, number];

  it('names the next mark until the track record has fallen', () => {
    expect(nextMark(marks, null)?.id).toBe('newcomer');
    // Level is not under it.
    expect(nextMark(marks, newcomer)?.id).toBe('newcomer');
    expect(nextMark(marks, newcomer - 0.1)?.id).toBe('regular');
    expect(nextMark(marks, record - 0.1)).toBeNull();
    expect(marks[2]?.name).toContain('Juno Park');
  });

  it('has the same times in the mirror, for nothing', () => {
    const twin = marksOf('foxhole-mirrored', 'electric');
    expect(twin.map(({ name, time, carId, number }) => ({ name, time, carId, number }))).toEqual(marks.map(({ name, time, carId, number }) => ({ name, time, carId, number })));
    expect(twin.every((m) => m.prize === 0)).toBe(true);
  });

  it('counts every mark once, however many fall in one lap', () => {
    const laps = [newcomer + 2, regular - 0.1, regular - 0.2, record - 0.1, record - 0.5];
    const fallen = laps.map((t, i) => newlyBeaten(marks, t, laps[i - 1] ?? null).map((m) => m.id));
    expect(fallen).toEqual([[], ['newcomer', 'regular'], [], ['record'], []]);
  });

  it('counts the marks a best lap is under', () => {
    expect([null, newcomer, newcomer - 0.1, regular - 0.1, record - 0.1].map((t) => beaten(marks, t))).toEqual([0, 0, 1, 2, 3]);
  });

  it('has a board for every track, slowest mark first', () => {
    for (const t of TRACKS)
      for (const power of ['electric', 'nitro'] as const) {
        const times = marksOf(t.id, power).map((m) => m.time);
        expect(times).toHaveLength(3);
        expect(times).toEqual([...times].sort((a, b) => b - a));
      }
  });

  it('drives a ghost for every mark, exactly as quick as the board says', () => {
    const track = buildTrack(trackById('foxhole'));
    for (const mark of marks) {
      const pacer = createPacer(track, 'electric', mark);
      pacer.work(240);
      expect(pacer.done).toBe(false);
      expect(pacer.ghost).toBeNull();
      while (!pacer.done) pacer.work(4800);
      const { ghost } = pacer;
      expect(ghost?.time).toBe(mark.time);
      // It gets round: half way at about half time, home at the end.
      const half = ghost?.timeAt(track.center.length / 2) ?? 0;
      expect(half / mark.time).toBeGreaterThan(0.35);
      expect(half / mark.time).toBeLessThan(0.65);
      expect(ghost?.timeAt(track.center.length)).toBeCloseTo(mark.time, 3);
    }
  });

  it('goes round a layout of your own to put times on its board, once for each shape', () => {
    const drawn = drawLayout('own-4', 'Home', 'boxwood', 9);
    const { def } = survey(drawn);
    expect(marksOf('own-4', 'nitro')).toEqual([]);
    setOwnTracks([def]);
    const track = buildTrack(def);
    tryOut(track, 'nitro');
    const marks = marksOf('own-4', 'nitro');
    expect(marks.length).toBeGreaterThanOrEqual(2);
    marks.forEach((m, i) => {
      expect(m.time).toBeLessThan(marks[i - 1]?.time ?? 60);
      expect(track.center.length / m.time).toBeGreaterThan(3);
      expect(m.prize).toBe(0);
    });
    // Another shape is another track, and nobody has been round it.
    setOwnTracks([survey({ ...drawn, obstacles: [] }).def]);
    expect(marksOf('own-4', 'nitro')).toEqual([]);
    // The club's own boards are not driven anew.
    const board = marksOf('foxhole', 'nitro');
    tryOut(buildTrack(trackById('foxhole')), 'nitro');
    expect(marksOf('foxhole', 'nitro')).toEqual(board);
    setOwnTracks([]);
  });

  it('tells in which part of the lap time is won or lost, and keeps that until the part is driven again', () => {
    const splits = createSplits();
    const drive = (gap: (at: number) => number | null, from = 0, to = 1): void => {
      for (let at = from; at < to; at += 0.004) splits.follow(at, gap(at));
    };
    // Before the first start there is nothing to tell.
    drive(() => 3);
    expect(splits.parts.every((p) => p === null)).toBe(true);
    splits.start();
    // Even to a quarter of the lap, then a second lost on the way to the half, and half of it won back at the end.
    const gap = (at: number): number => (at < 0.25 ? 0 : at < 0.5 ? (at - 0.25) * 4 : at < 0.75 ? 1 : 1 - (at - 0.75) * 2);
    drive(gap);
    splits.finish(0.5);
    const sum = (a: number, b: number): number => splits.parts.slice(a * PARTS, b * PARTS).reduce<number>((t, p) => t + (p ?? NaN), 0);
    expect(sum(0, 0.25)).toBeCloseTo(0, 1);
    expect(sum(0.25, 0.5)).toBeCloseTo(1, 1);
    expect(sum(0.5, 0.75)).toBeCloseTo(0, 1);
    expect(sum(0, 1)).toBeCloseTo(0.5);
    // The next lap is told part by part. Put back by a marshal, a car loses the time where it was.
    splits.start();
    drive((at) => at, 0, 0.3);
    drive((at) => at + 5, 0.27, 0.5);
    expect(splits.parts.filter((p) => p !== null && p > 4)).toHaveLength(1);
    expect(sum(0.75, 1)).toBeCloseTo(-0.5, 1);
    // A missed gate leaves a hole, not a wrong number.
    splits.start();
    drive((at) => (at > 0.1 && at < 0.2 ? null : 0), 0, 0.4);
    expect(splits.parts.slice(0, 9).filter((p) => p === null).length).toBeGreaterThan(0);
    expect(splits.parts[7]).toBe(0);
    splits.clear();
    expect(splits.parts.every((p) => p === null)).toBe(true);
  });
});
