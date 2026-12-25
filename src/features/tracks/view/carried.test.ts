import { describe, expect, it } from 'vitest';
import { surfaceAt } from '@/features/surfaces';
import { buildTrack } from '../build';
import { trackById } from '../catalog';
import { carriedOn } from './carried';
import type { Site } from './kit';
import { linePoint } from './kit';

const carriedAt = (id: string): { amount: (s: number) => number; soil: string; onto: number; back: number } | null => {
  const track = buildTrack(trackById(id));
  const g = track.ground;
  const frame = { x: g.originX, z: g.originZ, texel: 0.1, width: Math.ceil((g.cols * g.cell) / 0.1), height: Math.ceil((g.rows * g.cell) / 0.1) };
  const carried = carriedOn({ track } as Site, frame);
  if (!carried) return null;
  const p = linePoint();
  const { data } = carried.raster;
  /** The most that lies across the track at one place of the lap. */
  const amount = (s: number): number => {
    track.center.at(s, p);
    let most = 0;
    for (let o = -1.8; o <= 1.8; o += 0.05) most = Math.max(most, data[(Math.round((p.z - p.tx * o - frame.z) / 0.1) * frame.width + Math.round((p.x + p.tz * o - frame.x) / 0.1)) * 4] ?? 0);
    return most / 255;
  };
  const idAt = (s: number): string => {
    track.center.at(s, p);
    return surfaceAt(g.surfaces[Math.round((p.z - g.originZ) / g.cell) * g.cols + Math.round((p.x - g.originX) / g.cell)] ?? 0).id;
  };
  let onto = -1;
  let back = -1;
  for (let s = 0.1; s < track.center.length; s += 0.1) {
    if (idAt(s - 0.1) === carried.soil && idAt(s) !== carried.soil) onto = s;
    if (idAt(s) === carried.soil && idAt(s - 0.1) !== carried.soil) back = s;
  }
  return { amount, soil: carried.soil, onto, back };
};

describe('soil on the wheels', () => {
  it('is dragged onto hard ground in the direction of travel and wears off', () => {
    for (const [id, soil] of [['lanternfield', 'clay'], ['larchhollow', 'snow']] as const) {
      const found = carriedAt(id);
      expect(found?.soil).toBe(soil);
      if (!found) continue;
      expect(found.amount(found.onto + 0.5)).toBeGreaterThan(0.6);
      expect(found.amount(found.onto + 0.5)).toBeGreaterThan(found.amount(found.onto + 3.5));
      expect(found.amount(found.onto + 7)).toBe(0);
      // Where the cars drive onto the loose ground nothing comes back against the traffic.
      expect(found.amount(found.back - 3)).toBe(0);
    }
  });
  it('costs nothing where a lap stays on one kind of ground', () => {
    expect(carriedAt('foxhole')).toBeNull();
    expect(carriedAt('quayside')).toBeNull();
  });
});
