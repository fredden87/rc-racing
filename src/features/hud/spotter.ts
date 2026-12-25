/** Who drives beside a car, where the driver of an on-board picture cannot see them. */

export interface Seen {
  readonly position: { readonly x: number; readonly z: number };
  readonly yaw: number;
}

/** Metres along the car, from its rear bumper back and to its front axle, in which another one is out of the picture. */
const BEHIND = 1.1;
const AHEAD = 0.25;
/** Metres to the side, from centre to centre, at which it starts to matter, and at which the two all but touch. */
const REACH = 1.2;
const TOUCH = 0.35;
/** Straight behind is not beside. */
const TAIL = 0.14;

/** How close the nearest car on each side is, 0 for nobody to 1 for side against side. Writes into `out`. */
export const beside = (me: Seen, others: Iterable<Seen>, out: { left: number; right: number }): void => {
  out.left = out.right = 0;
  const sin = Math.sin(me.yaw);
  const cos = Math.cos(me.yaw);
  for (const o of others) {
    const dx = o.position.x - me.position.x;
    const dz = o.position.z - me.position.z;
    const along = dx * sin + dz * cos;
    if (along < -BEHIND || along > AHEAD) continue;
    const left = dx * cos - dz * sin;
    const off = Math.abs(left);
    if (off < TAIL || off > REACH) continue;
    const near = Math.min(1, (REACH - off) / (REACH - TOUCH)) * (along < -0.5 ? 1 - (-0.5 - along) / (BEHIND - 0.5) : 1);
    if (left > 0) out.left = Math.max(out.left, near);
    else out.right = Math.max(out.right, near);
  }
};
