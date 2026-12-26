import type { Difficulty } from '@/features/ai-drivers';
import type { SessionConfig } from '@/features/race';
import type { LinePoint, Track } from '@/features/tracks';

/** Who gets to see the line. `choice` is the setting: newcomers by default, always or never. */
export const showsLine = (choice: string, { mode, difficulty }: { readonly mode: SessionConfig['mode']; readonly difficulty: Difficulty }): boolean => {
  // Among the boulders the way is what the player is there to find, and before the judges the marks show it.
  if (choice === 'off' || mode === 'crawl' || mode === 'drift') return false;
  if (choice === 'on') return true;
  // In a time trial the line is part of what there is to find, and the lesson has enough to say already.
  return mode === 'practice' || ((mode === 'quick' || mode === 'championship') && difficulty === 'easy');
};

/** Dashes painted along the way round, as triangles that hug the ground. */
export interface Dashes {
  readonly positions: Float32Array;
  /** Per vertex: distance along the lap of its dash. */
  readonly at: Float32Array;
  /** Per vertex: speed to have there, m/s. */
  readonly speed: Float32Array;
  readonly indices: number[];
  readonly count: number;
}

const PITCH = 0.55;
const LENGTH = 0.3;
const HALF_WIDTH = 0.035;
const RISE = 0.012;
/** Cross rows per dash, so that it bends over crests. */
const ROWS = 4;

export const paintDashes = (track: Track, pace: { at(s: number): number }): Dashes => {
  const { center, racing, ground } = track;
  const count = Math.round(center.length / PITCH);
  const pitch = center.length / count;
  const vertices = count * ROWS * 2;
  const positions = new Float32Array(vertices * 3);
  const at = new Float32Array(vertices);
  const speed = new Float32Array(vertices);
  const indices: number[] = [];
  const p: LinePoint = { x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 };
  const spot = (s: number): [number, number] => {
    center.at(s, p);
    const off = racing.offsetAt(s);
    return [p.x + p.tz * off, p.z - p.tx * off];
  };
  let v = 0;
  for (let i = 0; i < count; i++) {
    const s = i * pitch;
    const wanted = pace.at(s + LENGTH / 2);
    for (let r = 0; r < ROWS; r++) {
      const here = s + (LENGTH * r) / (ROWS - 1);
      const [x, z] = spot(here);
      const [bx, bz] = spot(here + 0.05);
      const l = Math.hypot(bx - x, bz - z) || 1;
      for (const side of [1, -1]) {
        const px = x + ((bz - z) / l) * HALF_WIDTH * side;
        const pz = z - ((bx - x) / l) * HALF_WIDTH * side;
        positions.set([px, ground.heightAt(px, pz) + RISE, pz], v * 3);
        at[v] = s;
        speed[v] = wanted;
        v++;
      }
      if (r > 0) indices.push(v - 4, v - 3, v - 2, v - 3, v - 1, v - 2);
    }
  }
  return { positions, at, speed, indices, count };
};
