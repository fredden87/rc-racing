import { describe, expect, it } from 'vitest';
import { createLesson, STEPS, type Facts, type Lesson } from './lesson';
import { keyName, promptFor, wordsFor } from './prompts';

const still: Facts = { dt: 0.1, speed: 0, yawRate: 0, throttle: 0, brake: 0, airTime: 0, upright: 1, gear: 1, resetting: false, toJump: 20 };
const feed = (lesson: Lesson, facts: Partial<Facts>, seconds = 0.1): void => {
  for (let t = 0; t < seconds - 1e-9; t += 0.1) lesson.update({ ...still, ...facts });
};
const to = (id: string): Lesson => {
  const lesson = createLesson();
  while (lesson.step.id !== id) lesson.skip();
  return lesson;
};

describe('lesson', () => {
  it('drives the electric car first, then the nitro car', () => {
    const powers = STEPS.map((s) => s.power);
    expect(powers.indexOf('nitro')).toBe(powers.lastIndexOf('electric') + 1);
    // Both launches get a fresh start on the grid.
    expect(new Set(STEPS.map((s) => s.section)).size).toBe(3);
  });

  it('completes a step only from what the car does', () => {
    const lesson = createLesson();
    feed(lesson, {}, 30);
    expect(lesson.step.id).toBe('steer');
    feed(lesson, { speed: 3, yawRate: 1.5 });
    feed(lesson, { speed: 3, yawRate: -1.5 });
    expect(lesson.done).toBe(true);
    feed(lesson, {}, 2);
    expect(lesson.step.id).toBe('brake');
    feed(lesson, { speed: 6.5, throttle: 1 });
    feed(lesson, { speed: 0.5, brake: 1 });
    expect(lesson.done).toBe(true);
  });

  it('asks for pitch control in the air', () => {
    const lesson = to('air');
    feed(lesson, { airTime: 0.4, toJump: -1, speed: 7 });
    feed(lesson, { toJump: -4, speed: 7 });
    expect(lesson.done).toBe(false);
    expect(lesson.note).not.toBe('');
    feed(lesson, { airTime: 0.4, toJump: -1, throttle: 0.8, speed: 7 });
    feed(lesson, { toJump: -4, speed: 7 });
    expect(lesson.done).toBe(true);
  });

  it('does not scold for a dab that never moved the car', () => {
    const lesson = to('nitro-launch');
    feed(lesson, {});
    feed(lesson, { throttle: 1 });
    feed(lesson, { throttle: 0 });
    expect(lesson.note).toBe('');
    // A launch given up halfway is another matter.
    feed(lesson, { throttle: 1, speed: 3 });
    feed(lesson, { throttle: 0, speed: 3 });
    expect(lesson.note).toContain('Stop again');
  });

  it('times both launches', () => {
    const lesson = to('electric-launch');
    feed(lesson, {});
    feed(lesson, { throttle: 1, speed: 3 }, 0.8);
    feed(lesson, { throttle: 1, speed: 7.2 });
    expect(lesson.launch.electric).toBeCloseTo(0.9, 5);
    feed(lesson, {}, 4);
    expect(lesson.step.id).toBe('electric-drag');
  });

  it('ends on the summary and stays there', () => {
    const lesson = to('summary');
    feed(lesson, { speed: 9 }, 5);
    lesson.skip();
    expect(lesson.step.id).toBe('summary');
  });
});

describe('prompts', () => {
  const bindings = {
    throttle: ['KeyI'], brake: ['ArrowDown'], left: ['KeyJ'], right: ['KeyL'], reset: ['Space'], camera: ['KeyC'], lookBack: ['KeyB'], pause: ['Escape'],
  };

  it('name the keys the player has bound', () => {
    expect(keyName('Digit4')).toBe('4');
    const text = promptFor('steer', wordsFor('keys', bindings)).text;
    expect(text).toContain('I');
    expect(text).toContain('J and L');
  });

  it('speak of triggers on a gamepad and of pads on touch', () => {
    expect(wordsFor('pad', bindings).throttle).toContain('trigger');
    // As the buttons on the screen are labelled.
    expect(wordsFor('touch', bindings)).toMatchObject({ throttle: 'the Gas pad', brake: 'the Brake pad', reset: 'the Marshal button' });
  });
});
