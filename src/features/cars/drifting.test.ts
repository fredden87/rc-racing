import { describe, expect, it } from 'vitest';
import { createBarrierField, createHeightGrid, FIXED_DT, wrapAngle } from '@/shared';
import { surfaceIndex } from '@/features/surfaces';
import type { VehicleBody } from '@/features/vehicle-dynamics';
import { buildCar, CARS, defaultSetup, DRIFTER } from './index';

const REPORT = process.env['DRIVE_REPORT'] === '1';
const DEGREES = 180 / Math.PI;

const lot = createHeightGrid(-100, -100, 1, 201, 201);
lot.surfaces.fill(surfaceIndex('asphalt'));
const noWalls = createBarrierField([]);

/** A second straight ahead, so that there is some speed to drift with. */
const rolling = (gas: number): VehicleBody => {
  const car = buildCar(DRIFTER, 'electric', defaultSetup(DRIFTER), lot, noWalls);
  Object.assign(car.assists, { stability: 0, steering: 0 });
  car.powertrain.startWarm();
  car.place(0, 0, 0);
  car.input.throttle = gas;
  for (let t = 0; t < 1; t += FIXED_DT) car.step(FIXED_DT);
  return car;
};
/** Degrees the car stands across its course, positive with the nose to the right of it. */
const across = (car: VehicleBody): number => wrapAngle(Math.atan2(car.velocity.x, car.velocity.z) - car.yaw) * DEGREES;

interface Drift {
  /** The angle at the end, and the most and least of it over the last half second. */
  readonly angle: number;
  readonly wavers: number;
  readonly worst: number;
  readonly speed: number;
  /** How far the front wheels move about in that time, degrees. */
  readonly twitches: number;
}
/** Winds the wheel over as fast as a thumb on a key does, and holds it. */
const hold = (car: VehicleBody, seconds: number, steer: number): Drift => {
  let [worst, least, most, left, right] = [0, Infinity, -Infinity, Infinity, -Infinity];
  for (let t = 0; t < seconds; t += FIXED_DT) {
    car.input.steer += Math.max(-FIXED_DT * 6, Math.min(FIXED_DT * 6, steer - car.input.steer));
    car.step(FIXED_DT);
    const a = across(car);
    worst = Math.max(worst, Math.abs(a));
    if (t < seconds - 0.5) continue;
    [least, most] = [Math.min(least, a), Math.max(most, a)];
    const lock = car.wheels[0].steer * DEGREES;
    [left, right] = [Math.min(left, lock), Math.max(right, lock)];
  }
  return { angle: across(car), wavers: most - least, worst, speed: car.speed, twitches: right - left };
};

describe.each([0.55, 1])('the drift car at %s of the gas', (gas) => {
  it('goes straight until the wheel turns', () => {
    const car = rolling(gas);
    expect(Math.abs(car.position.x)).toBeLessThan(0.05);
    expect(car.speed).toBeGreaterThan(2);
  });

  it('hangs its tail out as far as the wheel asks, and keeps it there', () => {
    for (const side of [1, -1]) {
      const full = hold(rolling(gas), 2.5, side);
      const half = hold(rolling(gas), 2.5, side * 0.6);
      if (REPORT) console.log('gas', gas, 'side', side, 'full', JSON.stringify(full), 'half', JSON.stringify(half));
      expect(full.angle * side).toBeGreaterThan(34);
      expect(full.angle * side).toBeLessThan(48);
      expect(half.angle * side).toBeGreaterThan(14);
      expect(half.angle * side).toBeLessThan(full.angle * side - 8);
      expect(full.wavers).toBeLessThan(5);
      expect(full.twitches).toBeLessThan(12);
    }
  });

  it('changes sides again and again without a spin', () => {
    for (const each of [0.7, 1.1, 2])
      for (const first of [1, -1]) {
        const car = rolling(gas);
        const swings = [first, -first, first, -first, first].map((side) => ({ side, ...hold(car, each, side) }));
        if (REPORT) console.log('gas', gas, 'each', each, swings.map((s) => `${s.angle.toFixed(0)} (${s.worst.toFixed(0)})`).join('  '));
        for (const s of swings) {
          expect(s.angle * s.side).toBeGreaterThan(20);
          expect(s.worst).toBeLessThan(60);
        }
      }
  });

  it('gets into its drift from a standstill, and after a knock that turns it round, with the wheel held over all the time', () => {
    for (const side of [1, -1])
      for (const knock of [0, 6, -6, 12, -12]) {
        const car = rolling(0);
        if (knock !== 0) car.velocity.z = 1;
        car.angularVelocity.y = knock;
        car.input.throttle = gas;
        const late = hold(car, 2.5, side);
        expect(late.angle * side).toBeGreaterThan(34);
        expect(late.angle * side).toBeLessThan(48);
        expect(late.speed).toBeGreaterThan(2);
      }
  });

  it('comes straight again when the wheel is let go', () => {
    const car = rolling(gas);
    hold(car, 1.5, 1);
    expect(Math.abs(hold(car, 1.2, 0).angle)).toBeLessThan(8);
  });
});

describe('the drift car', () => {
  it('goes as fast round its circle as the gas says', () => {
    expect(hold(rolling(0.55), 2.5, 1).speed).toBeLessThan(hold(rolling(1), 2.5, 1).speed - 1);
  });

  it('is lent and not raced, and nothing else has a gyro', () => {
    expect(CARS).not.toContain(DRIFTER);
    expect(CARS.filter((c) => c.chassis.steering.gyro !== undefined)).toHaveLength(0);
  });
});
