import { describe, expect, it } from 'vitest';
import type { PadReading } from './pad';
import { createReplayPad } from './pad';
import type { ReplayDeck } from './types';

const DT = 1 / 60;
const pad = (down: Record<number, number> = {}, x = 0, y = 0): PadReading => ({ axes: [0, 0, x, y], buttons: Array.from({ length: 17 }, (_, i) => ({ value: down[i] ?? 0 })) });

const setUp = () => {
  const log: string[] = [];
  const looks: number[][] = [];
  const deck = { time: 20, seek: (t: number) => log.push(`seek ${t}`), look: (...a: number[]) => looks.push(a), nextCar: (by: number) => log.push(`car ${by}`) } as unknown as ReplayDeck;
  const read = createReplayPad(deck, (b) => log.push(b));
  return { log, looks, hold: (p: PadReading | null, seconds = DT) => { for (let t = 0; t < seconds - 1e-9; t += DT) read(p, DT); } };
};

describe('replay gamepad', () => {
  it('waits until the button that opened the replay is let go', () => {
    const { log, hold } = setUp();
    hold(pad({ 0: 1 }), 0.5);
    expect(log).toEqual([]);
    hold(pad());
    hold(pad({ 0: 1 }), 1);
    expect(log).toEqual(['play']);
  });

  it('maps the buttons, and repeats only the jumps', () => {
    const { log, hold } = setUp();
    for (const b of [5, 3, 4, 13, 12, 1]) {
      hold(pad());
      hold(pad({ [b]: 1 }), 1);
    }
    expect(log).toEqual(['speed', 'photo', 'moment', 'car', 'car -1', 'exit']);
    hold(pad());
    hold(pad({ 15: 1 }), 0.65);
    expect(log.slice(6)).toEqual(['seek 25', 'seek 25', 'seek 25']);
  });

  it('turns the camera with the right stick only, and zooms with the triggers', () => {
    const { looks, hold } = setUp();
    hold(pad({}, 0.1, -0.1));
    expect(looks).toEqual([]);
    hold(pad({}, 1, 0), 1);
    expect(looks.reduce((sum, l) => sum + (l[0] ?? 0), 0)).toBeCloseTo(2.4, 1);
    hold(pad({ 7: 1 }));
    expect(looks.at(-1)?.[2]).toBeLessThan(1);
    hold(null);
  });
});
