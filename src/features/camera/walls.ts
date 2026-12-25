import type { Barrier, Ground, Vec3 } from '@/shared';

/** Room the lens keeps from a wall, m. */
const CLEAR = 0.12;
/** How far the lens climbs for every metre it is pushed closer to the car, so it looks down on the roof instead of into it. */
const CLIMB = 0.75;
/** Anything this much taller than the car hides it, m. */
const TALL = 1;

/** The walls and fences around a track that nobody can see over. The boards along it are none of them. */
export const tallWalls = (barriers: readonly Barrier[], ground: Ground): Barrier[] =>
  barriers.filter((b) => b.top > ground.heightAt((b.ax + b.bx) / 2, (b.az + b.bz) / 2) + TALL);

/**
 * Moves the `eye` of a camera that follows a car at `car` back to the car's side of every wall, and higher the closer that brings it.
 * Returns the share of its distance to the car that it lost.
 */
export const stayInside = (walls: readonly Barrier[], car: Readonly<Vec3>, eye: Vec3): number => {
  const reach = Math.hypot(eye.x - car.x, eye.z - car.z);
  for (let i = 0; i < walls.length; i++) {
    const w = walls[i] as Barrier;
    const dx = w.bx - w.ax;
    const dz = w.bz - w.az;
    const long = Math.hypot(dx, dz);
    if (long < 1e-6) continue;
    const nx = -dz / long;
    const nz = dx / long;
    const side = (car.x - w.ax) * nx + (car.z - w.az) * nz < 0 ? -1 : 1;
    const short = CLEAR - ((eye.x - w.ax) * nx + (eye.z - w.az) * nz) * side;
    if (short <= 0) continue;
    eye.x += nx * side * short;
    eye.z += nz * side * short;
  }
  const lost = Math.max(0, reach - Math.hypot(eye.x - car.x, eye.z - car.z));
  eye.y += lost * CLIMB;
  return reach > 0 ? lost / reach : 0;
};
