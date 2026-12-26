/** What a hard knock does to a car, for races in which cars can break: an arm bends, the wheel on it points outwards and holds less, until the crew has straightened it. */
import type { ContactKind, VehicleBody } from '@/features/vehicle-dynamics';
import type { Vec3 } from '@/shared';
import { clamp01, rotate } from '@/shared';

/** Closing speed that nylon arms shrug off, and how much more bends one as far as it goes, m/s. */
const SHRUGGED = 5;
const FULL = 4.5;
/** The bumper takes this much of a knock in the middle. */
const BUMPER = 0.7;
/** Less than this nobody would notice. */
const LEAST = 0.12;
/** What the crew needs for each bent corner, seconds. */
export const REPAIR_SECONDS = 2.2;

const back = { x: 0, y: 0, z: 0, w: 1 };
const local: Vec3 = { x: 0, y: 0, z: 0 };

/** A knock on the car, at a point in the world. Returns the wheel whose arm it bent, or null. */
export const bend = (car: VehicleBody, kind: ContactKind, speed: number, point: Readonly<Vec3>): number | null => {
  if (kind !== 'wall' && kind !== 'car') return null;
  const force = clamp01((speed - SHRUGGED) / FULL);
  if (force === 0) return null;
  const { x, y, z, w } = car.rotation;
  back.x = -x;
  back.y = -y;
  back.z = -z;
  back.w = w;
  local.x = point.x - car.position.x;
  local.y = 0;
  local.z = point.z - car.position.z;
  rotate(local, back, local);
  const amount = force * (1 - BUMPER * (1 - clamp01(Math.abs(local.x) / car.params.hull.halfWidth)));
  if (amount < LEAST) return null;
  const corner = (local.z > 0 ? 0 : 2) + (local.x > 0 ? 0 : 1);
  const wheel = car.wheels[corner];
  if (!wheel) return null;
  wheel.bend = clamp01(wheel.bend + amount);
  return corner;
};

/** All corners together, 0..4. */
export const bentAll = ({ wheels }: Pick<VehicleBody, 'wheels'>): number => wheels[0].bend + wheels[1].bend + wheels[2].bend + wheels[3].bend;

/** What it takes to put the car right, seconds. */
export const repairSeconds = ({ wheels }: Pick<VehicleBody, 'wheels'>): number => wheels.reduce((sum, w) => sum + (w.bend > 0 ? REPAIR_SECONDS : 0), 0);

export const straighten = ({ wheels }: Pick<VehicleBody, 'wheels'>): void => {
  for (const w of wheels) w.bend = 0;
};
