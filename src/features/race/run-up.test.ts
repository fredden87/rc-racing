import { describe, expect, it } from 'vitest';
import { FIXED_DT } from '@/shared';
import { buildCar, carById, defaultSetup } from '@/features/cars';
import type { LinePoint, Projection, Track } from '@/features/tracks';
import { buildTrack, TRACKS } from '@/features/tracks';
import { createRunUp } from './run-up';

/** Metres before the lip or the first crest where the car is let go. */
const RUN = 4;
/** Well off the way the track goes, as after a bend taken wide. */
const CROOKED = 0.2;

/** Lets a car go askew in front of a jump, foot down and hands off, and tells how far off the middle it gets, as a share of the half width. */
const fly = (track: Track, takeoff: number, past: number, side: number, steering: number): number => {
  const { center } = track;
  const spec = carById('skitter');
  const p: LinePoint = { x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 };
  const at: Projection = { s: 0, offset: 0, distance: 0 };
  const car = buildCar(spec, 'electric', defaultSetup(spec), track.ground, track.barriers);
  car.assists.steering = steering;
  center.at(takeoff - RUN, p);
  const yaw = Math.atan2(p.tx, p.tz) + side * CROOKED;
  car.place(p.x, p.z, yaw);
  car.held = false;
  car.velocity.x = Math.sin(yaw) * 8;
  car.velocity.z = Math.cos(yaw) * 8;
  car.input.throttle = 0.4;
  const runUp = createRunUp(track);
  let widest = 0;
  for (let i = 0; i < 1.5 / FIXED_DT; i++) {
    center.project(car.position.x, car.position.z, at, takeoff);
    center.at(at.s, p);
    widest = Math.max(widest, Math.abs(at.offset) / p.half);
    if (at.s > takeoff && at.s > past) break;
    car.input.steer = runUp.steer(car, at.s, at.offset, 0);
    car.step(FIXED_DT);
  }
  return widest;
};

describe('help on the run-up', () => {
  // Elsewhere the run-up is still part of a bend, which nobody takes hands off.
  const straightOnes = ['foxhole', 'touchline', 'kettledrum'];
  it.each(TRACKS.filter((t) => straightOnes.includes(t.id)).map((t) => [t.id, t] as const))('brings a crooked car down on the track at %s', (_, def) => {
    const track = buildTrack(def);
    // One side alone proves nothing: where the track bends, crooked may just be the way it goes.
    const worst = (steering: number): number => Math.max(...track.jumps.flatMap((j) => [-1, 1].map((side) => fly(track, j.takeoff, j.landing + 1, side, steering))));
    const helped = worst(0.5);
    expect(helped).toBeLessThan(1);
    expect(helped).toBeLessThan(worst(0) - 0.1);
  });

  const foxhole = buildTrack(TRACKS.find((t) => t.id === 'foxhole') as (typeof TRACKS)[number]);
  const lip = foxhole.jumps[0]?.takeoff ?? 0;

  const asked = (s: number, crooked: number, steering: number, wheel: number): number => {
    const p: LinePoint = { x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 };
    const spec = carById('skitter');
    const car = buildCar(spec, 'electric', defaultSetup(spec), foxhole.ground, foxhole.barriers);
    car.assists.steering = steering;
    foxhole.center.at(s, p);
    const yaw = Math.atan2(p.tx, p.tz) + crooked;
    car.place(p.x, p.z, yaw);
    car.velocity.x = Math.sin(yaw) * 8;
    car.velocity.z = Math.cos(yaw) * 8;
    return createRunUp(foxhole).steer(car, s, 0, wheel);
  };

  it('steers back towards the landing, more the closer the lip is', () => {
    // A positive yaw is to the left, so the way back is to the right.
    expect(asked(lip - 1.7, CROOKED, 0.5, 0)).toBeGreaterThan(0.5);
    expect(asked(lip - 1.7, -CROOKED, 0.5, 0)).toBeLessThan(-0.2);
    expect(asked(lip - 5, CROOKED, 0.5, 0)).toBeLessThan(asked(lip - 1.7, CROOKED, 0.5, 0));
  });

  it('leaves the wheel alone without the steering help and away from jumps', () => {
    expect(asked(lip - 1.7, CROOKED, 0, -0.4)).toBe(-0.4);
    expect(asked(lip - 12, CROOKED, 0.5, -0.4)).toBe(-0.4);
  });
});
