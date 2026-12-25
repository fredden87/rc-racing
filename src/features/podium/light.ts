/** The light the winners are seen in: `x`, `y` and `z` point from them to where it comes from, 1 long. */
interface From {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** At night and in the hall a lamp is turned on them: where it hangs, seen from the podium (aside, up, in front), and how bright it is. */
const LAMP = { aside: -0.5, up: 0.75, front: 0.8, intensity: 3.4 } as const;
/** How far from straight ahead the sun may stand before the wall or a neighbour's shadow falls on them, rad. */
const AWAY = 0.75;
/** A sun right overhead leaves faces dark: the sine of the steepest it may stand. */
const STEEP = 0.72;

/** The lamp for a podium that faces `yaw`. */
export const lampOn = (yaw: number): From & { readonly intensity: number } => {
  const s = Math.sin(yaw);
  const c = Math.cos(yaw);
  const { aside, up, front, intensity } = LAMP;
  const long = Math.hypot(aside, up, front);
  return { x: (s * front + c * aside) / long, y: up / long, z: (c * front - s * aside) / long, intensity };
};

/** By day nobody poses in the shadow of the wall: the sun comes round to their front, on the side it was on. */
export const sunOn = (sun: From, yaw: number): From => {
  const turn = Math.atan2(sun.x, sun.z) - yaw;
  const off = Math.atan2(Math.sin(turn), Math.cos(turn));
  const at = yaw + Math.max(-AWAY, Math.min(AWAY, off));
  const y = Math.min(sun.y, STEEP);
  const flat = Math.sqrt(1 - y * y);
  return { x: Math.sin(at) * flat, y, z: Math.cos(at) * flat };
};
