import { describe, expect, it } from 'vitest';
import { vec3 } from '@/shared';
import { findMoments } from './moments';
import type { CarSample } from './recorder';
import { createCarSample, createRecorder, REPLAY_HZ } from './recorder';
import { momentAt, nextMoment, planShots, rateAt, shotAt } from './shots';

/** A car driving along +x at 3 m/s, one frame at a time. */
const drive = (frame: number) => (car: number, out: CarSample) => {
  out.position.x = (frame / REPLAY_HZ) * 3;
  out.position.z = car;
  out.rpm = 1000 + frame;
  out.place = car + 1;
  out.airTime = 0;
};

describe('replay recorder', () => {
  it('interpolates between frames', () => {
    const recorder = createRecorder(2);
    for (let i = 0; i < 4; i++) recorder.push(drive(i));
    const out = recorder.sample(1.5 / REPLAY_HZ, 1, createCarSample());
    expect(recorder.duration).toBeCloseTo(3 / REPLAY_HZ);
    expect(out.position.x).toBeCloseTo((1.5 / REPLAY_HZ) * 3, 4);
    expect(out.position.z).toBeCloseTo(1, 4);
    expect(out.rpm).toBeCloseTo(1001.5, 2);
    expect(out.rotation.w).toBeCloseTo(1);
  });

  it('keeps only the newest seconds', () => {
    const recorder = createRecorder(1, 2);
    for (let i = 0; i < 5 * REPLAY_HZ; i++) recorder.push(drive(i));
    expect(recorder.duration).toBeCloseTo(2);
    const oldest = recorder.sample(0, 0, createCarSample());
    const newest = recorder.sample(recorder.duration, 0, createCarSample());
    expect(oldest.rpm).toBeCloseTo(1000 + 3 * REPLAY_HZ - 1, 0);
    expect(newest.rpm).toBeCloseTo(1000 + 5 * REPLAY_HZ - 1, 0);
  });

  it('remembers when other tyres went on', () => {
    const recorder = createRecorder(1);
    for (let i = 0; i < 10; i++) recorder.push((_car, out) => (out.tire = i < 6 ? 2 : 0));
    const on = (frame: number): number => recorder.sample(frame / REPLAY_HZ, 0, createCarSample()).tire;
    expect([on(0), on(5), on(5.4), on(5.6), on(9)]).toEqual([2, 2, 2, 0, 0]);
  });

  it('keeps an arm bent until the crew has straightened it', () => {
    const recorder = createRecorder(1);
    for (let i = 0; i < 10; i++) recorder.push((_car, out) => (out.wheels[2].bend = i < 6 ? 0.5 : 0));
    const bent = (frame: number): number[] => recorder.sample(frame / REPLAY_HZ, 0, createCarSample()).wheels.map((w) => w.bend);
    expect([bent(5), bent(6)]).toEqual([[0, 0, 0.5, 0], [0, 0, 0, 0]]);
  });

  it('does not glide a car that a marshal carried', () => {
    const recorder = createRecorder(1);
    recorder.push((_car, out) => (out.position.x = 0));
    recorder.push((_car, out) => (out.position.x = 10));
    expect(recorder.sample(0.4 / REPLAY_HZ, 0, createCarSample()).position.x).toBe(0);
    expect(recorder.sample(0.6 / REPLAY_HZ, 0, createCarSample()).position.x).toBe(10);
  });

  it('remembers when a marshal was called, as long as the window reaches', () => {
    const recorder = createRecorder(2, 2);
    for (let i = 0; i < REPLAY_HZ; i++) recorder.push(drive(i));
    recorder.call(1, 4, 1.6);
    expect(recorder.callsBetween(-1, 0.5)).toEqual([]);
    expect(recorder.callsBetween(0.5, 1)).toEqual([{ time: (REPLAY_HZ - 1) / REPLAY_HZ, car: 1, post: 4, seconds: 1.6 }]);
    for (let i = 0; i < 1.5 * REPLAY_HZ; i++) recorder.push(drive(i));
    expect(recorder.callsBetween(-1, 2)[0]?.time).toBeCloseTo(15 / REPLAY_HZ);
    for (let i = 0; i < 2 * REPLAY_HZ; i++) recorder.push(drive(i));
    expect(recorder.callsBetween(-1, 2)).toEqual([]);
  });

  it('moves hits with the window and drops old ones', () => {
    const recorder = createRecorder(1, 2);
    for (let i = 0; i < REPLAY_HZ; i++) recorder.push(drive(i));
    recorder.mark(0, 'wall', 2, vec3(1, 0, 0));
    recorder.mark(0, 'wall', 3, vec3(1, 0, 0));
    expect(recorder.events()).toHaveLength(1);
    expect(recorder.events()[0]?.speed).toBe(3);
    for (let i = 0; i < 1.5 * REPLAY_HZ; i++) recorder.push(drive(i));
    // 75 frames pushed into a window of 61: the hit at frame 29 is now 15 frames after the oldest.
    expect(recorder.events()[0]?.time).toBeCloseTo(15 / REPLAY_HZ);
    let seen = 0;
    recorder.eventsBetween(0, recorder.duration, () => seen++);
    expect(seen).toBe(1);
    for (let i = 0; i < 3 * REPLAY_HZ; i++) recorder.push(drive(i));
    expect(recorder.events()).toHaveLength(0);
  });
});

describe('replay moments and shots', () => {
  it('finds jumps and passes that stick', () => {
    const recorder = createRecorder(2);
    for (let i = 0; i < 20 * REPLAY_HZ; i++)
      recorder.push((car, out) => {
        const t = i / REPLAY_HZ;
        out.airTime = car === 0 && t >= 8 && t < 8.6 ? t - 8 + 1 / REPLAY_HZ : 0;
        out.place = t < 12 ? car + 1 : 2 - car;
      });
    const moments = findMoments(recorder);
    const jump = moments.find((m) => m.kind === 'jump');
    const pass = moments.find((m) => m.kind === 'overtake');
    expect(jump?.car).toBe(0);
    expect(jump?.strength).toBeCloseTo(0.6, 1);
    expect(jump?.time).toBeCloseTo(8, 1);
    expect(pass?.car).toBe(1);
    expect(pass?.time).toBeCloseTo(12, 1);
  });

  it('follows one car alone when asked to, and marks only its moments', () => {
    const moments = Array.from({ length: 40 }, (_, i) => ({ kind: 'overtake' as const, time: 10 + i * 5, end: 10 + i * 5, car: i % 4, strength: 1 }));
    const all = planShots(220, moments, { cars: 4, hero: 0, seed: 3 });
    expect(new Set(all.shots.map((s) => s.car)).size).toBeGreaterThan(1);
    expect(all.highlights.length).toBeLessThan(15);
    const one = planShots(220, moments, { cars: 4, hero: 0, seed: 3, only: 2 });
    expect(new Set(one.shots.map((s) => s.car))).toEqual(new Set([2]));
    expect(one.highlights.every((m) => m.car === 2)).toBe(true);
    expect(one.shots.at(-1)?.end).toBe(220);
  });

  it('goes from one moment to the next and round again', () => {
    const at = (time: number) => ({ kind: 'jump' as const, time, end: time + 0.5, car: 0, strength: 0.5 });
    const list = [at(10), at(30)];
    const first = nextMoment(list, 0) ?? -1;
    expect(first).toBeGreaterThan(7);
    expect(first).toBeLessThan(10);
    expect(nextMoment(list, first)).toBeCloseTo(first + 20);
    expect(nextMoment(list, 45)).toBe(first);
    expect(nextMoment([], 5)).toBeNull();
    expect(momentAt(list, 30.2)).toBe(list[1]);
    expect(momentAt(list, 20)).toBeUndefined();
  });

  it('tells the camera where a long flight began, and shows the next ones from the stand and from on board', () => {
    const jump = (time: number, strength: number) => ({ kind: 'jump' as const, time, end: time + strength, car: 0, strength });
    const { shots } = planShots(60, [jump(10, 1.4), jump(25, 1.4), jump(40, 0.6), jump(52, 1.4)], { cars: 1, hero: 0, seed: 3 });
    const at = (t: number) => shots[shotAt(shots, t)];
    expect(at(10.5)).toMatchObject({ kind: 'flyby', from: 10 });
    expect(at(25.5)).toMatchObject({ kind: 'stand' });
    expect(at(40.3)).toMatchObject({ kind: 'flyby' });
    expect(at(40.3)?.from).toBeUndefined();
    expect(at(52.5)).toMatchObject({ kind: 'onboard' });
  });

  it('covers the whole recording with shots and slows the big jump', () => {
    const jump = { kind: 'jump' as const, time: 20, end: 20.7, car: 0, strength: 0.7 };
    const pass = { kind: 'overtake' as const, time: 41, end: 41, car: 1, strength: 1 };
    const cut = planShots(60, [jump, pass], { cars: 4, hero: 0, seed: 3 });
    expect(cut.shots[0]?.start).toBe(0);
    expect(cut.shots[cut.shots.length - 1]?.end).toBe(60);
    cut.shots.forEach((shot, i) => {
      expect(shot.end).toBeGreaterThan(shot.start);
      if (i > 0) expect(shot.start).toBeCloseTo(cut.shots[i - 1]?.end ?? -1);
    });
    expect(cut.shots[shotAt(cut.shots, 20.3)]?.car).toBe(0);
    expect(cut.shots[shotAt(cut.shots, 41)]?.car).toBe(1);
    expect(rateAt(cut.slow, 20.4)).toBeLessThan(0.5);
    expect(rateAt(cut.slow, 30)).toBe(1);
    expect(planShots(60, [jump, pass], { cars: 4, hero: 0, seed: 3 })).toEqual(cut);
  });
});
