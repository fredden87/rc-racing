import { describe, expect, it } from 'vitest';
import type { Rng } from '@/shared';
import { createRng, FIXED_DT } from '@/shared';
import type { PowerType } from '@/features/powertrain';
import { buildCar, carById, defaultSetup } from '@/features/cars';
import { buildTrack, trackById } from '@/features/tracks';
import { createAiDriver } from './driver';
import { flightSpeed, planJumps } from './jumps';
import { createPitPlanner } from './pit';
import { createSpeedProfile } from './profile';
import { STYLES } from './tuning';
import type { AiSituation, Difficulty } from './types';

const track = buildTrack(trackById('foxhole'));
const car = (power: PowerType = 'electric') => {
  const spec = carById('quadrel');
  const built = buildCar(spec, power, defaultSetup(spec), track.ground, track.barriers);
  built.powertrain.startWarm();
  return built;
};
const situation = (s: number): AiSituation => ({ s, offset: 0, remaining: Infinity, held: false, pitServed: false });

describe('jump plans', () => {
  it('needs more speed to fly further', () => {
    expect(flightSpeed(4, 0.4, 0.3)).toBeGreaterThan(flightSpeed(2, 0.4, 0.3));
    expect(flightSpeed(2, 0, 0)).toBe(Infinity);
  });

  it('gives a take-off window for every jump, with a minimum only for gaps', () => {
    const plans = planJumps(track, STYLES.hard.overshoot);
    expect(plans).toHaveLength(track.jumps.length);
    for (const j of plans) {
      expect(j.max).toBeGreaterThan(3);
      expect(j.max).toBeGreaterThan(j.min);
    }
    expect(plans.filter((j) => j.min > 0)).toHaveLength(track.def.features.filter((f) => f.kind === 'double').length);
  });
});

describe('lining up', () => {
  it('happens for doubles and for flights along a straight, not where the track bends below them', () => {
    expect(planJumps(track, STYLES.hard.overshoot).map((j) => j.square)).toEqual([true, true, false]);
    // The same ramp in the garden: over the long lawn, and moved to where it lands in a corner and the line has to carry on over it.
    const garden = trackById('backyard');
    const rampAt = (at: number) => planJumps(buildTrack({ ...garden, features: [{ kind: 'tabletop', at, up: 1.2, flat: 1.6, down: 1.5, height: 0.24 }] }), STYLES.hard.overshoot).map((j) => j.square);
    expect(rampAt(11.9)).toEqual([true]);
    expect(rampAt(9)).toEqual([false]);
  });
});

describe('speed profile', () => {
  const profile = (difficulty: Difficulty) => createSpeedProfile(track, car(), STYLES[difficulty], 0.5, planJumps(track, STYLES[difficulty].overshoot));

  it('leaves no room to push at a jump', () => {
    const jumps = planJumps(track, STYLES.hard.overshoot);
    const p = profile('hard');
    for (const j of jumps) expect(p.safe(j.lip - 1)).toBe(false);
    let safe = 0;
    for (let s = 0; s < track.center.length; s++) if (p.safe(s)) safe++;
    expect(safe).toBeGreaterThan(track.center.length * 0.5);
  });

  it.each(['easy', 'medium', 'hard'] as const)('reaches every gap fast enough to clear it, and never asks for more than it can land (%s)', (difficulty) => {
    const jumps = planJumps(track, STYLES[difficulty].overshoot);
    const p = profile(difficulty);
    for (const j of jumps) {
      expect(p.at(j.lip)).toBeGreaterThanOrEqual(j.min * 0.98);
      expect(p.at(j.lip + j.flight / 2)).toBeLessThanOrEqual(j.max + 0.01);
    }
  });

  it('brakes earlier, not harder, where the car broke away on the brakes', () => {
    const p = profile('hard');
    let hardest = 0;
    const slowing = (s: number) => p.at(s) - p.at(s + 0.5);
    for (let s = 0; s < track.center.length; s += 0.25) if (slowing(s) > slowing(hardest)) hardest = s;
    const [before, effort] = [p.at(hardest), slowing(hardest)];
    p.brakeEarlier(hardest + 0.5);
    expect(p.at(hardest)).toBeLessThan(before);
    expect(slowing(hardest)).toBeLessThan(effort);
  });

  it('brakes ahead of corners instead of stepping down', () => {
    const p = profile('hard');
    for (let s = 0; s < track.center.length; s += 0.5) {
      const now = p.at(s);
      const next = p.at(s + 0.5);
      expect(now).toBeGreaterThan(1.5);
      // No harder than the brakes: 14 m/s2 at the very most.
      expect(now * now - next * next).toBeLessThan(2 * 14 * 0.5 + 1);
    }
  });

  it('asks more of a hard driver than an easy one', () => {
    const lap = (difficulty: Difficulty): number => {
      const p = profile(difficulty);
      let seconds = 0;
      for (let s = 0; s < track.center.length; s += 0.25) seconds += 0.25 / p.at(s);
      return seconds;
    };
    expect(lap('hard')).toBeLessThan(lap('medium') * 0.95);
    expect(lap('medium')).toBeLessThan(lap('easy') * 0.95);
  });

  it('slows down where something went wrong', () => {
    const p = profile('medium');
    // The slowest point of the lap is held by the corner itself, not by braking for something later.
    let apex = 0;
    for (let s = 0; s < track.center.length; s += 0.25) if (p.at(s) < p.at(apex)) apex = s;
    const before = p.at(apex);
    p.ease(apex, 0.8);
    expect(p.at(apex)).toBeLessThan(before);
  });
});

describe('pit planner', () => {
  const after = (past: number) => {
    const { pit, center } = track;
    const s = (pit.entry + past) % center.length;
    const offset = Math.abs(pit.laneOffset(s)) > 0 ? pit.side * (center.at(s, { x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 }).half + 0.2) : 0;
    const planner = createPitPlanner(track, car('nitro'), 0, []);
    planner.update(FIXED_DT, { ...situation(s), offset }, 30, { offset: 0, cap: 20, push: 1 });
    return planner.busy;
  };

  it('steers back onto the track when a full car runs wide at the mouth of the lane, and drives on through behind the divider', () => {
    expect(after(2.5)).toBe(false);
    expect(after(6)).toBe(true);
  });
});

describe('driver', () => {
  const driver = (rival = car()) => {
    const own = car();
    const slot = track.grid[0];
    if (slot) own.place(slot.x, slot.z, slot.yaw);
    const s = track.center.project(own.position.x, own.position.z, { s: 0, offset: 0, distance: 0 }).s;
    const ai = createAiDriver({ track, car: own, difficulty: 'hard', skill: 0.5, standing: 1, rng: createRng(3), box: 0, rivals: [{ car: rival, s: -100, offset: 0 }] });
    return { own, ai, s };
  };

  it('keeps its hands off while held', () => {
    const { own, ai, s } = driver();
    own.input.throttle = 1;
    ai.update(FIXED_DT, { ...situation(s), held: true });
    expect(own.input).toEqual({ steer: 0, throttle: 0, brake: 0 });
  });

  it('opens the throttle when released', () => {
    const { own, ai, s } = driver();
    ai.update(FIXED_DT, situation(s));
    expect(own.input.throttle).toBeGreaterThan(0.2);
    expect(own.input.brake).toBe(0);
  });

  it('asks for a marshal when it lies on its roof', () => {
    const { own, ai, s } = driver();
    own.rotation.x = 1;
    own.rotation.w = 0;
    for (let t = 0; t < 2; t += FIXED_DT) ai.update(FIXED_DT, situation(s));
    expect(ai.wantsReset).toBe(true);
    ai.update(FIXED_DT, { ...situation(s), held: true });
    expect(ai.wantsReset).toBe(false);
  });
});

describe('a slip of the finger', () => {
  it('is over once the car has stopped, or it would never get going again', () => {
    const body = car();
    // Every chance of a slip is taken, and it is always the one that lifts off the throttle.
    const unlucky: Rng = { ...createRng(1), next: () => 0, range: (low) => low, int: (_, high) => high };
    const driver = createAiDriver({ track, car: body, difficulty: 'easy', skill: 0.5, standing: 1, rng: unlucky, box: 0, rivals: [] });
    const p = { x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 };
    const drive = (s: number, speed: number): number => {
      track.center.at(s, p);
      body.place(p.x, p.z, Math.atan2(p.tx, p.tz));
      body.held = false;
      body.velocity.x = p.tx * speed;
      body.velocity.z = p.tz * speed;
      driver.update(1 / 240, { ...situation(s), offset: 0 });
      return body.input.throttle;
    };
    let s = track.startS;
    for (let i = 0; i < 510; i++) drive((s += 0.02), 1.5);
    const lifted = drive(s, 1.5);
    expect(lifted).toBeLessThan(0.36);
    // In the middle of it the car comes to rest.
    let most = 0;
    for (let i = 0; i < 100; i++) most = Math.max(most, drive(s, 0));
    expect(most).toBeGreaterThan(0.6);
  });
});
