import { describe, expect, it } from 'vitest';
import { clamp, createEventBus, FIXED_DT, wrap } from '@/shared';
import { CARS, carById, defaultSetup } from '@/features/cars';
import type { PowerType } from '@/features/powertrain';
import type { PlayerControl, Session } from '@/features/race';
import { createSession, SessionFinished } from '@/features/race';
import type { LinePoint } from '@/features/tracks';
import { buildTrack, JUMP_YARD, TRACKS } from '@/features/tracks';
import { createTrickBook } from './book';
import { freestyleRun, LEVELS, levelFor, rivalsOf, RUN_SECONDS } from './contest';
import type { Judge } from './tricks';
import { createJudge } from './tricks';

const track = buildTrack(JUMP_YARD);

interface Plan {
  /** Turns wanted from the nth jump on, backwards positive. */
  readonly turns: (jump: number) => number;
  /** Never lets go of the trigger. */
  readonly holds?: boolean;
  readonly cruise?: number;
}

/** Somebody who follows the middle of the track, and holds the trigger for the turns wanted. */
const run = (carId: string, power: PowerType, plan: Plan): { judge: Judge; session: Session; ends: number } => {
  const spec = carById(carId);
  const p: LinePoint = { x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 };
  const made: { session?: Session; judge?: Judge } = {};
  let jump = 0;
  let flew = false;
  const { length } = track.center;
  const drive: PlayerControl = (car) => {
    const me = made.session?.player;
    if (!me) return;
    const { input, rotation: q, position } = car;
    input.throttle = input.brake = 0;
    if (car.airTime > 0.05) {
      if (!flew) jump++;
      flew = true;
      const want = plan.turns(jump);
      if (plan.holds || Math.abs(made.judge?.flight?.turns ?? 0) < Math.abs(want) - 0.33) input[want > 0 ? 'throttle' : 'brake'] = want === 0 ? 0 : 1;
      return;
    }
    flew = false;
    track.center.at(me.s + 1.2 + car.speed * 0.3, p);
    const off = Math.atan2(p.x - position.x, p.z - position.z) - Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y));
    input.steer = clamp(-Math.atan2(Math.sin(off), Math.cos(off)) * 2.2, -1, 1);
    const ahead = Math.min(...track.jumps.map((j) => wrap(j.takeoff - me.s, length)));
    const past = Math.min(...track.jumps.map((j) => wrap(me.s - j.landing, length)));
    const speed = ahead < 15 ? (plan.cruise ?? 10) : past < 3 ? 7 : 5.8;
    if (car.speed < speed) input.throttle = 1;
    else if (car.speed > speed + 1.2) input.brake = 0.8;
  };
  const bus = createEventBus();
  let ends = 0;
  bus.on(SessionFinished, () => ends++);
  const player = { name: 'You', driver: 'player', carId, power, setup: defaultSetup(spec), look: { livery: '', custom: null, number: 7 }, skill: 0 } as const;
  const session = createSession(freestyleRun(player, 'noon', { steering: 0.5, stability: 0.5 }, 4), bus, drive, track);
  made.session = session;
  const me = session.player;
  if (!me) throw new Error('nobody drives');
  const judge = createJudge(me, track);
  made.judge = judge;
  const over = (): boolean => session.phase === 'finished';
  while (!over() && session.time < RUN_SECONDS + 10) {
    session.step(FIXED_DT);
    if (!over()) judge.step(FIXED_DT);
  }
  return { judge, session, ends };
};

describe('the jump yard', () => {
  it('is no race track, and has two ramps with room to land', () => {
    expect(TRACKS).not.toContain(JUMP_YARD);
    expect(track.jumps).toHaveLength(2);
    for (const j of track.jumps) {
      const p: LinePoint = { x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 };
      for (let d = 0; d < 20; d++) expect(Math.abs(track.center.at(j.takeoff + d, p).curvature)).toBeLessThan(0.12);
    }
  });

  it.each(CARS.flatMap((c) => (['electric', 'nitro'] as const).map((p) => [c.id, p] as const)))('lets a %s on %s turn over both ways and land', (id, power) => {
    const { judge } = run(id, power, { turns: (n) => (n % 4 < 2 ? 1 : -1) });
    const landed = judge.notes.filter((n) => n.kind === 'landed');
    expect(landed.length).toBeGreaterThanOrEqual(10);
    expect(judge.notes.length - landed.length).toBeLessThanOrEqual(1);
    expect(new Set(landed.map((n) => n.name))).toEqual(new Set(['Backflip', 'Front flip']));
  });
});

describe('the judges', () => {
  it('call a jump without a turn big air, and pay little for it', () => {
    const air = run('skitter', 'electric', { turns: () => 0 }).judge;
    const flips = run('skitter', 'electric', { turns: () => 1 }).judge;
    expect(new Set(air.notes.map((n) => n.name))).toEqual(new Set(['Big air']));
    expect(flips.score).toBeGreaterThan(air.score * 1.7);
  });

  it('pay less for what they have seen on a ramp, and more for a row', () => {
    const { notes } = run('skitter', 'electric', { turns: () => 1 }).judge;
    const first = notes.filter((n) => n.ramp === notes[0]?.ramp);
    expect(first.slice(0, 3).map((n) => (n.kind === 'landed' ? n.shown : -1))).toEqual([0, 1, 2]);
    expect(first[1]?.points).toBeLessThan((first[0]?.points ?? 0) * 0.85);
    expect(notes.map((n) => (n.kind === 'landed' ? n.run : -1)).slice(0, 4)).toEqual([0, 1, 2, 3]);
  });

  it('reward variety over one trick', () => {
    const one = run('skitter', 'electric', { turns: () => 1 }).judge;
    const mixed = run('skitter', 'electric', { turns: (n) => [1, -1, -1, 1, 0, 0][n % 6] ?? 1 }).judge;
    expect(mixed.score).toBeGreaterThan(one.score * 1.05);
  });

  it('give two turns only to a quick run-up', () => {
    const quick = run('skitter', 'nitro', { turns: (n) => (n > 3 ? 2 : 1), cruise: 30 }).judge;
    expect(quick.notes.filter((n) => n.kind === 'landed' && n.name === 'Double backflip').length).toBeGreaterThan(4);
    const slow = run('skitter', 'nitro', { turns: () => 2, cruise: 9 }).judge;
    expect(slow.notes.filter((n) => n.kind === 'landed' && n.clean && n.name === 'Double backflip')).toHaveLength(0);
    expect(slow.score).toBeLessThan(quick.score / 3);
  });

  it('give nothing to whoever never lets go, and start the row again', () => {
    const { judge } = run('skitter', 'electric', { turns: () => 1, holds: true });
    const crashed = judge.notes.filter((n) => n.kind === 'crashed');
    expect(crashed.length).toBeGreaterThan(judge.notes.length / 2);
    expect(crashed.every((n) => n.points === 0)).toBe(true);
    judge.notes.forEach((n, i) => {
      if (n.kind === 'landed' && judge.notes[i - 1]?.kind === 'crashed') expect(n.run).toBe(0);
    });
  });
});

describe('a run', () => {
  it('ends once when the time is up, but not in mid-air', () => {
    for (const cruise of [9, 9.5, 10, 11]) {
      const { session, ends } = run('quadrel', 'electric', { turns: () => 1, cruise });
      expect(ends).toBe(1);
      expect(session.time).toBeGreaterThanOrEqual(RUN_SECONDS);
      expect(session.time).toBeLessThan(RUN_SECONDS + 4.1);
      expect(session.player?.car.airTime).toBe(0);
    }
  });

  it('is judged in company that grows with the player', () => {
    expect(levelFor(0)).toBe(LEVELS[0]);
    expect(levelFor(1e5)).toBe(LEVELS.at(-1));
    for (const level of LEVELS)
      for (let seed = 1; seed < 20; seed++) {
        const rivals = rivalsOf(level, seed);
        expect(rivals).toHaveLength(5);
        expect(rivals.map((r) => r.score)).toEqual(rivals.map((r) => r.score).sort((a, b) => b - a));
        expect(rivals[0]?.score).toBeLessThanOrEqual(level.scores[1]);
        expect(rivals[4]?.score).toBeGreaterThanOrEqual(level.scores[0]);
        expect(rivalsOf(level, seed)).toEqual(rivals);
      }
  });

  it('is written down and survives a save', () => {
    const { judge } = run('skitter', 'electric', { turns: () => 1 });
    const book = createTrickBook();
    expect(book.book(judge.score, judge.notes)).toBe(true);
    expect(book.book(judge.score, [])).toBe(false);
    const other = createTrickBook();
    other.load(JSON.parse(JSON.stringify(book.dump())));
    expect(other.best).toBe(judge.score);
    expect(other.landed).toEqual(book.landed);
    expect(() => other.load({ best: 'high' })).toThrow();
    expect(other.best).toBe(judge.score);
  });
});
