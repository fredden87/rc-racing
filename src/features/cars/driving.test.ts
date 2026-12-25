import { describe, expect, it } from 'vitest';
import { createBarrierField, createHeightGrid, FIXED_DT, wrapAngle } from '@/shared';
import type { PowerType } from '@/features/powertrain';
import { surfaceIndex } from '@/features/surfaces';
import type { VehicleBody } from '@/features/vehicle-dynamics';
import { buildCar, CARS, defaultSetup, isRoadCar } from './index';

const flat = (shape: (x: number, z: number) => number = () => 0, surface: 'clay' | 'asphalt' = 'clay') => {
  const g = createHeightGrid(-30, -30, 0.1, 601, 1501);
  g.surfaces.fill(surfaceIndex(surface));
  for (let r = 0; r < g.rows; r++)
    for (let c = 0; c < g.cols; c++) g.heights[r * g.cols + c] = shape(g.originX + c * g.cell, g.originZ + r * g.cell);
  return g;
};
const noWalls = createBarrierField([]);
const clay = flat();
const asphalt = flat(undefined, 'asphalt');
// A ramp to 0.35 m over 1.6 m at z = 8, then a drop to a flat landing.
const jump = flat((_x, z) => (z > 8 && z < 9.6 ? 0.35 * ((z - 8) / 1.6) ** 1.4 : z >= 9.6 && z < 9.8 ? 0.35 : 0));

const run = (car: VehicleBody, seconds: number, each?: (time: number) => boolean | void): number => {
  const steps = Math.round(seconds / FIXED_DT);
  for (let i = 0; i < steps; i++) {
    car.step(FIXED_DT);
    if (each?.(i * FIXED_DT)) return i * FIXED_DT;
  }
  return seconds;
};

const POWERS: readonly PowerType[] = ['electric', 'nitro'];
const cases = CARS.flatMap((spec) => POWERS.map((power) => ({ name: `${spec.name} ${power}`, spec, power })));
const REPORT = process.env['DRIVE_REPORT'] === '1';

describe.each(cases)('$name', ({ name, spec, power }) => {
  const ground = isRoadCar(spec) ? asphalt : clay;
  const make = (g = ground): VehicleBody => {
    const car = buildCar(spec, power, defaultSetup(spec), g, noWalls);
    car.place(0, -28, 0);
    car.powertrain.startWarm();
    run(car, 0.5);
    return car;
  };

  it('launches hard and reaches a sensible top speed', () => {
    const car = make();
    car.input.throttle = 1;
    let to8 = 0;
    run(car, 7, (t) => {
      if (to8 === 0 && car.forwardSpeed > 8) to8 = t;
    });
    const top = car.forwardSpeed;
    if (REPORT) console.log(name.padEnd(22), 'to 8 m/s', to8.toFixed(2), 'top', top.toFixed(1), 'x drift', car.position.x.toFixed(2));
    expect(to8).toBeGreaterThan(0.35);
    expect(to8).toBeLessThan(1.5);
    expect(top).toBeGreaterThan(power === 'electric' ? 12 : 14);
    expect(top).toBeLessThan(power === 'electric' ? 20 : 24);
    expect(Math.abs(car.position.x)).toBeLessThan(1.5);
    expect(car.upright).toBeGreaterThan(0.95);
  });

  it('turns to the right just as it does to the left', () => {
    const [right, left] = [1, -1].map((steer) => {
      const car = make();
      Object.assign(car.assists, { steering: 0, stability: 0 });
      car.input.throttle = 0.35;
      run(car, 1.2);
      car.input.steer = steer;
      run(car, 0.6);
      return car;
    });
    // Mirror images: which wheel is the inner one changes sides with the bend. Only a fuel tank sits a little off the middle.
    const slack = power === 'nitro' ? 0.012 : 1e-6;
    expect(Math.abs((right?.position.x ?? 1) + (left?.position.x ?? 0))).toBeLessThan(slack);
    expect(Math.abs((right?.yaw ?? 1) + (left?.yaw ?? 0))).toBeLessThan(slack);
    expect(right?.wheels[1].steer).toBeLessThan(right?.wheels[0].steer ?? 0);
    expect(Math.abs(right?.position.x ?? 0)).toBeGreaterThan(0.1);
  });

  it('stops from 10 m/s within a few metres', () => {
    const car = make();
    car.input.throttle = 1;
    run(car, 6, () => car.forwardSpeed > 10);
    car.input.throttle = 0;
    car.input.brake = 1;
    const from = car.position.z;
    run(car, 4, () => car.forwardSpeed < 0.3);
    const distance = car.position.z - from;
    if (REPORT) console.log(name.padEnd(22), 'brake', distance.toFixed(2));
    // Hard brakes on good tyres: it used to take up to 6.7 m.
    expect(distance).toBeGreaterThan(2.5);
    expect(distance).toBeLessThan(6);
    expect(car.upright).toBeGreaterThan(0.95);
  });

  if (power === 'nitro') {
    it('pulls at once after a lift when the revs are kept up, and never while the trigger is off', () => {
      const lift = (revs: boolean): readonly [coasting: number, gained: number] => {
        const car = make();
        car.assists.revs = revs;
        car.input.throttle = 1;
        run(car, 4, () => car.forwardSpeed > 5);
        car.input.throttle = 0;
        run(car, 0.8);
        const coasting = car.forwardSpeed;
        car.input.throttle = 1;
        run(car, 0.12);
        return [coasting, car.forwardSpeed - coasting];
      };
      const [idling, late] = lift(false);
      const [ready, prompt] = lift(true);
      if (REPORT) console.log(name.padEnd(22), 'coasting', idling.toFixed(2), ready.toFixed(2), 'gained', late.toFixed(2), prompt.toFixed(2));
      expect(ready).toBeLessThan(idling + 0.05);
      expect(prompt).toBeGreaterThan(late + 0.25);
    });
  }

  it('corners hard without rolling over', () => {
    const car = make();
    car.input.throttle = 0.35;
    car.input.steer = 0;
    run(car, 3, () => car.forwardSpeed > 5.5);
    car.input.steer = 1;
    let peak = 0;
    let lowest = 1;
    run(car, 2.5, (t) => {
      car.input.throttle = car.speed < 5 ? 0.45 : 0.1;
      lowest = Math.min(lowest, car.upright);
      if (t > 0.8) peak = Math.max(peak, (Math.abs(car.angularVelocity.y) * car.speed) / 9.81);
    });
    if (REPORT) console.log(name.padEnd(22), 'lateral g', peak.toFixed(2), 'speed', car.speed.toFixed(1), 'upright', lowest.toFixed(2));
    expect(peak).toBeGreaterThan(0.8);
    expect(peak).toBeLessThan(2.4);
    expect(lowest).toBeGreaterThan(0.75);
  });

  /** Angle between where the nose points and where the car goes. */
  const sideways = (car: VehicleBody): number => Math.abs(wrapAngle(Math.atan2(car.velocity.x, car.velocity.z) - car.yaw));

  it('turns in on full brakes without coming round', () => {
    const car = make();
    car.input.throttle = 1;
    run(car, 6, () => car.forwardSpeed > 10);
    car.input.throttle = 0;
    car.input.brake = 1;
    car.input.steer = 1;
    const from = car.yaw;
    let worst = 0;
    run(car, 2, () => {
      worst = Math.max(worst, sideways(car));
      return car.speed < 3;
    });
    const turned = Math.abs(wrapAngle(car.yaw - from));
    if (REPORT) console.log(name.padEnd(22), 'brake and turn', worst.toFixed(2), 'turned', turned.toFixed(2));
    // Locked wheels used to swing the cars with four-wheel drive 70 to 90 degrees round.
    expect(worst).toBeLessThan(0.3);
    expect(turned).toBeGreaterThan(1);
  });

  it('comes down straight from a jump taken with lock on', () => {
    const car = make();
    car.input.throttle = 1;
    run(car, 6, () => car.forwardSpeed > 8);
    car.input.throttle = 0.3;
    car.input.steer = 1;
    run(car, 0.25);
    car.position.y += 0.6;
    run(car, 0.3);
    if (REPORT) console.log(name.padEnd(22), 'sideways in the air', sideways(car).toFixed(2));
    expect(car.airTime).toBeGreaterThan(0.2);
    expect(sideways(car)).toBeLessThan(0.1);
  });

  it('flies off a ramp and lands on its wheels', () => {
    const car = make(jump);
    car.input.throttle = 1;
    let air = 0;
    let height = 0;
    run(car, 7, () => {
      if (car.position.z < 8) car.input.throttle = car.forwardSpeed < 9 ? 1 : 0.2;
      else car.input.throttle = car.airTime > 0 ? 0.25 : 0;
      air = Math.max(air, car.airTime);
      height = Math.max(height, car.position.y);
    });
    if (REPORT) console.log(name.padEnd(22), 'air', air.toFixed(2), 'height', height.toFixed(2), 'upright', car.upright.toFixed(2));
    expect(air).toBeGreaterThan(0.35);
    expect(air).toBeLessThan(1.4);
    expect(car.upright).toBeGreaterThan(0.9);
  });

  it('does not go over its nose when a bump kicks the tail up under braking', () => {
    const lowest = (stability: number): number => {
      const car = make();
      car.assists.stability = stability;
      car.input.throttle = 1;
      run(car, 6, () => car.forwardSpeed > 8);
      car.input.throttle = 0;
      car.input.brake = 1;
      // Nose down is a turn about the axis to the left, which is +x for a car that drives along z.
      car.position.y += 0.06;
      car.angularVelocity.x = 20;
      let low = 1;
      run(car, 0.6, () => {
        low = Math.min(low, car.upright);
        return false;
      });
      return low;
    };
    const helped = lowest(0.5);
    if (REPORT) console.log(name.padEnd(22), 'tail kicked up', helped.toFixed(2), 'without help', lowest(0).toFixed(2));
    expect(helped).toBeGreaterThan(0.75);
  });

  it('is caught in the air when the face of a roller sends it over its nose', () => {
    const lowest = (stability: number): number => {
      const car = make();
      car.assists.stability = stability;
      car.position.y += 1;
      car.velocity.z = 7.5;
      // As measured at Foxhole: hands off the trigger, nose going down at 9 rad/s with all wheels off the ground.
      car.angularVelocity.x = 9;
      let low = 1;
      run(car, 0.35, () => {
        low = Math.min(low, car.upright);
        return false;
      });
      return low;
    };
    const helped = lowest(0.5);
    if (REPORT) console.log(name.padEnd(22), 'tripped', helped.toFixed(2), 'without help', lowest(0).toFixed(2));
    expect(helped).toBeGreaterThan(0.85);
    expect(lowest(0)).toBeLessThan(0.3);
  });

  it('pitches up on throttle and down on brake in the air', () => {
    const pitchAfter = (throttle: number, brake: number): number => {
      const car = make();
      car.assists.stability = 0;
      car.position.y += 3;
      car.input.throttle = throttle;
      car.input.brake = brake;
      run(car, 0.35);
      return 2 * (car.rotation.w * car.rotation.x - car.rotation.y * car.rotation.z);
    };
    expect(pitchAfter(1, 0)).toBeLessThan(-0.3);
    expect(pitchAfter(0, 1)).toBeGreaterThan(0.3);
  });

  it('comes back onto its wheels when it lands on two', () => {
    const tilted = (stability: number): number => {
      const car = make();
      car.assists.stability = stability;
      car.input.throttle = 1;
      run(car, 6, () => car.forwardSpeed > 6);
      car.input.throttle = 0.2;
      // Along z a roll is a turn about the axis ahead.
      car.angularVelocity.z = 25;
      car.position.y += 0.03;
      let low = 1;
      run(car, 1, () => {
        low = Math.min(low, car.upright);
      });
      return low;
    };
    const helped = tilted(0.5);
    if (REPORT) console.log(name.padEnd(22), 'rolled', helped.toFixed(2), 'without help', tilted(0).toFixed(2));
    expect(helped).toBeGreaterThan(0.72);
  });

  it('is turned away by a garden hose, however high it rides', () => {
    // 4.5 cm, the lowest edging of all, met at a slant and at speed as when running wide.
    const hose = createBarrierField([{ ax: 1, az: -30, bx: 1, bz: 60, top: 0.045 }]);
    const car = buildCar(spec, power, defaultSetup(spec), ground, hose);
    car.place(0, -28, 0.25);
    car.powertrain.startWarm();
    car.velocity.x = Math.sin(0.25) * 9;
    car.velocity.z = Math.cos(0.25) * 9;
    let widest = 0;
    run(car, 1.2, () => {
      widest = Math.max(widest, car.position.x);
    });
    expect(widest).toBeGreaterThan(0.7);
    expect(widest).toBeLessThan(1);
  });

  it('stands still and settles', () => {
    const car = make();
    const { x, y, z } = car.position;
    run(car, 3);
    expect(Math.hypot(car.position.x - x, car.position.z - z)).toBeLessThan(0.02);
    expect(Math.abs(car.position.y - y)).toBeLessThan(0.004);
    expect(car.wheels.every((w) => w.grounded)).toBe(true);
  });
});
