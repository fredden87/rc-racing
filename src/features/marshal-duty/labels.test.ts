import { describe, expect, it } from 'vitest';
import type { Label } from './labels';
import { freePlace } from './labels';

const room = { x0: 56, x1: 744, y0: 122, y1: 544 };
const hang = (wanted: readonly Label[]): Label[] => {
  const taken: Label[] = [];
  for (const l of wanted) taken.push(freePlace(l, taken, room));
  return taken;
};
const covered = (all: readonly Label[]): boolean =>
  all.some((a, i) => all.some((b, k) => k > i && Math.abs(a.x - b.x) < (a.wide + b.wide) / 2 && Math.abs(a.y - b.y) < 33));

describe('tags over waiting cars', () => {
  it('stay where they are when there is room', () => {
    const wanted = [{ x: 200, y: 300, wide: 46 }, { x: 260, y: 300, wide: 46 }, { x: 200, y: 345, wide: 46 }];
    expect(hang(wanted)).toEqual(wanted);
  });

  it.each([
    ['in the middle', 400, 300],
    ['at the top', 400, 122],
    ['in the top corner', 56, 122],
    ['in the bottom corner', 744, 544],
  ])('never cover each other %s, with the ring to set a car down among them', (_, x, y) => {
    const all = hang([{ x, y, wide: 92 }, { x, y, wide: 46 }, { x: x - 6, y: y + 4, wide: 46 }, { x: x + 9, y, wide: 46 }].map((l) => ({ ...l, x: Math.min(744, Math.max(56, l.x)), y: Math.min(544, y) })));
    expect(all[0]).toMatchObject({ x, y });
    expect(covered(all)).toBe(false);
    for (const l of all) {
      expect(l.x).toBeGreaterThanOrEqual(room.x0);
      expect(l.y).toBeGreaterThanOrEqual(room.y0);
      expect(Math.hypot(l.x - x, l.y - y)).toBeLessThan(200);
    }
  });
});
