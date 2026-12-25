import { describe, expect, it } from 'vitest';
import type { VehicleBody } from '@/features/vehicle-dynamics';
import { buildCar, carById, CARS, CRAWLER, defaultSetup } from '@/features/cars';
import { surfaceIndex } from '@/features/surfaces';
import type { Track } from '@/features/tracks';
import { BOULDERS, buildTrack, TRACKS } from '@/features/tracks';
import { createBarrierField, createHeightGrid, FIXED_DT } from '@/shared';
import { crawl } from './crawling.testkit';

const REPORT = process.env['DRIVE_REPORT'] === '1';

const onCourse = (track: Track): VehicleBody => {
  const car = buildCar(CRAWLER, 'electric', defaultSetup(CRAWLER), track.ground, track.barriers);
  Object.assign(car.assists, { stability: 0, steering: 0 });
  const [a, b] = [track.course?.route[0], track.course?.route[4]];
  if (a && b) car.place(a.x, a.z, Math.atan2(b.x - a.x, b.z - a.z));
  car.powertrain.startWarm();
  return car;
};

describe.each(BOULDERS.map((def) => ({ name: def.name, def })))('$name', ({ def }) => {
  const track = buildTrack(def);
  const { course } = track;

  it('sets its gates in order on a way through', () => {
    expect(course?.gates).toHaveLength(def.crawl?.gates ?? 0);
    if (!course) return;
    let from = 0;
    for (const g of course.gates) {
      const i = course.route.findIndex((p, k) => k >= from && Math.hypot(p.x - g.x, p.z - g.z) < 0.02);
      expect(i).toBeGreaterThanOrEqual(from);
      from = i;
    }
    // Never two on top of each other.
    course.gates.forEach((g, i) => course.gates.slice(i + 1).forEach((o) => expect(Math.hypot(g.x - o.x, g.z - o.z)).toBeGreaterThan(1.2)));
  });

  it('can be driven from start to finish without a hand on the car', () => {
    if (!course) return;
    const runs = [0.3, 0.45, 0.6, 0.75].map((throttle) => crawl(onCourse(track), course.route, 300, throttle));
    if (REPORT) console.log(def.name.padEnd(12), runs.map((r) => `${(r.share * 100).toFixed(0)}% ${r.seconds.toFixed(0)} s ${r.reverses} back${r.rolled ? ' ROLLED' : ''}`).join(' | '));
    expect(runs.filter((r) => r.share === 1).length).toBeGreaterThanOrEqual(3);
  });
});

describe('the crawler', () => {
  const slope = (rise: number): VehicleBody => {
    const g = createHeightGrid(-6, -6, 0.1, 121, 401);
    g.surfaces.fill(surfaceIndex('rock'));
    for (let r = 0; r < g.rows; r++) for (let c = 0; c < g.cols; c++) g.heights[r * g.cols + c] = Math.max(0, r * 0.1 - 6) * rise;
    const car = buildCar(CRAWLER, 'electric', defaultSetup(CRAWLER), g, createBarrierField([]));
    Object.assign(car.assists, { stability: 0, steering: 0 });
    return car;
  };
  const run = (car: VehicleBody, seconds: number): void => {
    for (let t = 0; t < seconds; t += FIXED_DT) car.step(FIXED_DT);
  };

  it('climbs what stops everything else, at a walk', () => {
    const car = slope(0.8);
    car.place(0, 2, 0);
    car.input.throttle = 1;
    run(car, 4);
    expect(car.position.z).toBeGreaterThan(3.5);
    expect(car.speed).toBeLessThan(2);
  });

  it('stands on a slope with the trigger let go, up and across', () => {
    for (const yaw of [0, Math.PI / 2]) {
      const car = slope(0.5);
      car.place(0, 3, yaw);
      run(car, 1);
      const { x, z } = car.position;
      run(car, 3);
      if (REPORT) console.log('creeps', Math.hypot(car.position.x - x, car.position.z - z).toFixed(3), 'm in 3 s');
      expect(Math.hypot(car.position.x - x, car.position.z - z)).toBeLessThan(0.12);
    }
  });

  it('is lent and not raced, on courses that are not raced on', () => {
    expect(CARS).not.toContain(CRAWLER);
    expect(carById(CRAWLER.id)).toBe(CRAWLER);
    for (const def of BOULDERS) expect(TRACKS).not.toContain(def);
  });
});
