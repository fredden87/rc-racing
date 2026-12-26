import { describe, expect, it } from 'vitest';
import { createEventBus, FIXED_DT } from '@/shared';
import { defaultSetup, DRIFTER } from '@/features/cars';
import type { LinePoint } from '@/features/tracks';
import { buildTrack, DRIFT_COURSE, TRACKS } from '@/features/tracks';
import { createDriftSession } from './drift';
import { DRIFT_POINTS } from './drift-judge';
import type { Nerve } from './drifting.testkit';
import { driftRun } from './drifting.testkit';
import type { PlayerControl } from './session';
import type { DriftLap, Session } from './types';
import { DriftLapJudged, DriftMarked, SessionFinished } from './types';

const REPORT = process.env['DRIVE_REPORT'] === '1';
const track = buildTrack(DRIFT_COURSE);
const marks = track.marks ?? [];

const run = (control: PlayerControl, bus = createEventBus()): Session =>
  createDriftSession(
    {
      mode: 'drift', trackId: DRIFT_COURSE.id, time: 'night', limit: { kind: 'laps', laps: 3 }, start: 'grid', difficulty: 'easy', seed: 1, assists: { steering: 0, stability: 0 },
      entries: [{ name: 'You', driver: 'player', carId: DRIFTER.id, power: 'electric', setup: defaultSetup(DRIFTER), look: { livery: '', custom: null, number: 7 }, skill: 0 }],
    },
    bus,
    control,
    track,
  );
const steps = (session: Session, seconds: number): void => {
  for (let t = 0; t < seconds; t += FIXED_DT) session.step(FIXED_DT);
};

describe('the drift course', () => {
  it('is in no list of tracks, and has its marks in order on the asphalt', () => {
    expect(TRACKS).not.toContain(DRIFT_COURSE);
    expect(marks.filter((m) => m.kind === 'clip')).toHaveLength(4);
    expect(marks.filter((m) => m.kind === 'zone')).toHaveLength(3);
    const p: LinePoint = { x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 };
    let last = track.startS;
    for (const m of marks) {
      expect(m.from).toBeGreaterThan(last + 1.5);
      expect(m.to).toBeGreaterThanOrEqual(m.from);
      expect(m.out).toBeLessThanOrEqual(track.center.at(m.from, p).half);
      last = m.to;
    }
  });
});

describe('the judges', () => {
  // On keys, with one look in between: quick, usual and slow hands.
  const drivers: readonly (Nerve & { readonly name: string })[] = [
    { name: 'quick', beat: 12, eyes: 0.5, hands: 4, pace: 5, lazy: 0.08, early: 0.1 },
    { name: 'usual', beat: 12, eyes: 0.35, hands: 4, pace: 5, lazy: 0.08, early: 0.1 },
    { name: 'eager', beat: 12, eyes: 0.5, hands: 8, pace: 5, lazy: 0.08, early: 0.3 },
    { name: 'slow', beat: 24, eyes: 0.5, hands: 8, pace: 5, lazy: 0.08, early: 0.3 },
  ];
  const told = (l: DriftLap): string => `${l.points} (line ${l.line.toFixed(2)} angle ${l.angle.toFixed(2)} style ${l.style.toFixed(2)}${l.spoiled ? ` ${l.spoiled}` : ''})`;

  it('give a driver who drifts on keys most of the points, without a hand on the car', () => {
    for (const d of drivers) {
      const s = driftRun(track, d);
      if (REPORT) console.log('drift', d.name.padEnd(8), `${s.time.toFixed(0)} s`, s.drift?.laps.map(told).join('  '));
      expect(s.drift?.laps).toHaveLength(3);
      expect(s.player?.resets).toBe(0);
      expect(s.drift?.points).toBeGreaterThan(70);
      expect(s.drift?.points).toBeLessThan(97);
    }
  });

  it('give next to nothing for driving round without a drift', () => {
    const s = driftRun(track, { beat: 0, eyes: 0.5, hands: 4, pace: 3, lazy: 1, early: 0.1 });
    if (REPORT) console.log('drift tidy', s.drift?.laps.map(told).join('  '));
    expect(s.drift?.laps).toHaveLength(3);
    expect(s.drift?.points).toBeLessThan(20);
  });

  it('see the same run the same way twice, and add up what they gave', () => {
    const [first] = drivers;
    if (!first) return;
    const [a, b] = [driftRun(track, first), driftRun(track, first)];
    expect(a.drift?.laps).toEqual(b.drift?.laps);
    for (const l of a.drift?.laps ?? []) {
      expect(l.marks).toHaveLength(marks.length);
      expect(l.line).toBeCloseTo(l.marks.reduce((sum, x) => sum + x, 0) / marks.length, 6);
      expect(l.points).toBe(l.spoiled ? 0 : Math.round(l.line * DRIFT_POINTS.line + l.angle * DRIFT_POINTS.angle + l.style * DRIFT_POINTS.style));
    }
    expect(DRIFT_POINTS.line + DRIFT_POINTS.angle + DRIFT_POINTS.style).toBe(100);
  });
});

describe('a drift run', () => {
  it('waits for the tone, and counts nothing on the way to the line', () => {
    const s = run((car) => Object.assign(car.input, { throttle: 1, steer: 0, brake: 0 }));
    steps(s, 3.5);
    expect(s.phase).toBe('countdown');
    expect(s.player?.car.speed).toBeLessThan(0.05);
    steps(s, 0.7);
    expect(s.phase).toBe('racing');
    expect(s.drift?.now).toBeNull();
    steps(s, 1);
    expect(s.drift?.now).not.toBeNull();
  });

  it('gives nothing for a lap with a spin or a hand on the car, and a new chance on the next', () => {
    let [stray, helped] = [false, false];
    const spun = run((car) => {
      // Straight on to the first bend, and round.
      Object.assign(car.input, { throttle: 1, steer: 0, brake: 0 });
      if (!stray && car.speed > 4) {
        car.angularVelocity.y = 25;
        stray = true;
      }
    });
    steps(spun, 6.5);
    expect(spun.drift?.now?.spoiled).toBe('spin');
    const s = driftRun(track, { beat: 12, eyes: 0.5, hands: 4, pace: 5, lazy: 0.08, early: 0.1 }, 2, (now) => {
      if (helped || (now.player?.lapTime ?? 0) < 6) return;
      now.requestReset(0);
      helped = true;
    });
    expect(s.drift?.laps.map((l) => l.spoiled)).toEqual(['hand', null]);
    expect(s.drift?.laps[0]?.points).toBe(0);
    expect(s.drift?.points).toBe(s.drift?.laps[1]?.points);
    expect(s.drift?.points).toBeGreaterThan(50);
  });

  it('tells about every mark once a lap, about every lap, and about the end', () => {
    const bus = createEventBus();
    const heard: string[] = [];
    bus.on(DriftMarked, (e) => heard.push(`m${e.mark}`));
    bus.on(DriftLapJudged, (e) => heard.push(`lap${e.lap}`));
    bus.on(SessionFinished, () => heard.push('end'));
    const s = driftRun(track, { beat: 12, eyes: 0.5, hands: 4, pace: 5, lazy: 0.08, early: 0.1 }, 2, undefined, bus);
    expect(heard).toEqual([1, 2].flatMap((lap) => [...marks.map((_, i) => `m${i}`), `lap${lap}`]).concat('end'));
    expect(s.results()[0]?.laps).toBe(2);
  });
});
