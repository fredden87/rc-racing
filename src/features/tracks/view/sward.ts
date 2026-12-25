import { createRng, noise2 } from '@/shared';

/** A tile of trodden lawn seen from above, blade by blade. */
export interface Sward {
  /** How high the topmost blade lies at a texel, 0 to 1. 0 where the ground shows. */
  readonly height: Float32Array;
  /** That blade's own shade, 0 to 1. */
  readonly shade: Float32Array;
}

/** Side of the tile in millimetres, as the ground lays it, and the size of its blades. */
const TILE = 1250;
const LENGTH = [22, 48] as const;
const WIDTH = 4.4;
/** How many blades lie over every spot on average. */
const COVER = 2.6;

/** Lays short blades over each other, the lowest first. They lean the same way in patches, as feet and wheels left them. The tile repeats without a seam. */
export const laySward = (size: number): Sward => {
  const height = new Float32Array(size * size);
  const shade = new Float32Array(size * size);
  const rng = createRng(9241);
  const texel = size / TILE;
  const count = Math.round((COVER * TILE * TILE) / (WIDTH * 0.7 * ((LENGTH[0] + LENGTH[1]) / 2)));
  for (let n = 0; n < count; n++) {
    const level = (n + 1) / count;
    const u = rng.next();
    const v = rng.next();
    let heading = noise2(u * 9, v * 9, 91, 9) * 5 + rng.range(-1, 1);
    const bend = rng.range(-0.9, 0.9);
    const long = rng.range(...LENGTH) * texel;
    const own = rng.next();
    let x = u * size;
    let y = v * size;
    const steps = Math.ceil(long / 0.7);
    for (let s = 0; s < steps; s++) {
      const along = s / steps;
      heading += bend / steps;
      const dx = Math.cos(heading);
      const dy = Math.sin(heading);
      x += dx * 0.7;
      y += dy * 0.7;
      // Full width at the root, a point at the tip.
      const half = Math.max(0.4, (WIDTH / 2) * texel * (1 - along ** 2));
      for (let a = -half; a <= half; a += 0.7) {
        const px = ((Math.round(x - dy * a) % size) + size) % size;
        const py = ((Math.round(y + dx * a) % size) + size) % size;
        const i = py * size + px;
        // The mid rib stands a little proud of the edges.
        height[i] = Math.max(0.02, level * (0.75 + 0.25 * along) + 0.12 * (1 - Math.abs(a) / half));
        shade[i] = own;
      }
    }
  }
  return { height, shade };
};
