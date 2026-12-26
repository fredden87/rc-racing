import { describe, expect, it } from 'vitest';
import type { PadReading } from './pad';
import type { PhotoFormat } from './photo';
import { FORMATS, frameIn, lensAt, nextFormat, reachOf, shareOf, sizeOf, within } from './photo';
import { createPhotoPad } from './photo-pad';

const ALL = Object.keys(FORMATS) as PhotoFormat[];

describe('photo mode', () => {
  it('fits the frame of every format into the window without changing its shape', () => {
    for (const format of ALL)
      for (const [w, h] of [[1000, 684], [400, 700], [700, 300]] as const) {
        const frame = frameIn(format, w, h);
        expect(frame.width / frame.height).toBeCloseTo(FORMATS[format].width / FORMATS[format].height, 6);
        expect(frame.width).toBeLessThanOrEqual(w + 1e-9);
        expect(frame.height).toBeLessThanOrEqual(h + 1e-9);
        expect(Math.max(frame.width / w, frame.height / h)).toBeCloseTo(1, 6);
      }
  });

  it('goes round all formats', () => {
    let format: PhotoFormat = 'wide';
    const seen = ALL.map(() => (format = nextFormat(format)));
    expect(new Set(seen).size).toBe(ALL.length);
    expect(format).toBe('wide');
  });

  it('draws in 4K, or less on a card that cannot', () => {
    expect(sizeOf('wide', 16384)).toEqual({ width: 3840, height: 2160 });
    expect(sizeOf('phone', 2048)).toEqual({ width: 1152, height: 2048 });
  });

  it('has lenses from wide to long on an even slider', () => {
    expect(lensAt(0)).toBeCloseTo(18);
    expect(lensAt(1)).toBeCloseTo(200);
    expect(shareOf(lensAt(0.37))).toBeCloseTo(0.37);
    expect(reachOf(100)).toBeCloseTo(reachOf(50) / 2);
    expect(within('lens', 900)).toBe(200);
    expect(within('tilt', -90)).toBe(-45);
  });
});

describe('photo gamepad', () => {
  const DT = 1 / 60;
  const reading = (down: readonly number[] = [], axes = [0, 0, 0, 0]): PadReading => ({ axes, buttons: Array.from({ length: 17 }, (_, i) => ({ value: down.includes(i) ? 1 : 0 })) });
  const setUp = () => {
    const log: string[] = [];
    const turned: Record<string, number> = {};
    const read = createPhotoPad(
      { look: () => log.push('look'), wind: (by) => log.push(by > 0 ? 'on' : 'back') },
      { turn: (dial, by) => (turned[dial] = (turned[dial] ?? 0) + by), press: (b) => log.push(b) },
    );
    return { log, turned, hold: (p: PadReading, seconds = DT) => { for (let t = 0; t < seconds - 1e-9; t += DT) read(p, DT); } };
  };

  it('waits for the button that opened it, then takes one photo for each press', () => {
    const { log, hold } = setUp();
    hold(reading([3]), 0.5);
    hold(reading());
    hold(reading([0]), 1);
    hold(reading());
    hold(reading([1]), 1);
    expect(log).toEqual(['take', 'exit']);
  });

  it('winds on while the button is held', () => {
    const { log, hold } = setUp();
    hold(reading());
    hold(reading([14]));
    hold(reading());
    hold(reading([15]), 0.7);
    expect(log).toEqual(['back', 'on', 'on', 'on', 'on']);
  });

  it('frames with the left stick, up being up, and has a button for every dial', () => {
    const { turned, hold } = setUp();
    hold(reading([], [1, -1, 0, 0]), 1);
    hold(reading([5, 12, 11]), 1);
    expect(turned['across']).toBeGreaterThan(0.5);
    expect(turned['up']).toBeGreaterThan(0.5);
    expect(turned['lens']).toBeGreaterThan(0.5);
    expect(turned['blur']).toBeGreaterThan(0.3);
    expect(turned['tilt']).toBeGreaterThan(20);
  });
});
