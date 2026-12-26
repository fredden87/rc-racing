import * as THREE from 'three';
import type { Dims } from './dims';
import { at, box, crossPlate, deckPlate, type Mesher, rod, tube } from './geometry';
import type { BodyShape } from './shapes';
import type { Profile } from './shell';
import type { AxleAnchors } from './suspension';

const BLACK = '#181a1d';
const CARBON = '#25282c';
const ALLOY = '#4a5058';
const BRIGHT = '#c3c8cd';

export interface Parts {
  readonly plastic: Mesher;
  readonly metal: Mesher;
}

const mirrored = (half: readonly (readonly [number, number])[]): [number, number][] => [
  ...half.map(([x, y]) => [x, y] as [number, number]),
  ...[...half].reverse().map(([x, y]) => [-x, y] as [number, number]),
];

/** Everything bolted to the car that does not move: plate, towers, bumpers, drive train, radio gear. */
export const buildChassis = (
  { plastic, metal }: Parts,
  d: Dims,
  shape: BodyShape,
  profile: Profile,
  anchors: readonly [AxleAnchors, AxleAnchors],
  anodised: string,
): void => {
  const { front, rear, deck } = d;
  const k = front.radius / 0.045;
  const buggy = d.style === 'buggy2' || d.style === 'buggy4';
  const formula = d.style === 'formula';
  const inboard = Math.min(front.half - front.width / 2, rear.half - rear.width / 2);
  const mid = Math.min(d.halfWidth * 0.46, inboard - 0.008);
  // Road cars have their bumpers inside the shell, everything else in front of it.
  const road = d.style === 'touring' || d.style === 'drift' || d.style === 'rally';
  const nose = road ? profile.zMax - 0.01 : Math.max(front.z + front.radius * 0.9, profile.zMax + 0.004);
  const tail = road ? profile.zMin + 0.01 : Math.min(rear.z - rear.radius * 0.95, profile.zMin - 0.003);

  // Main plate, anodised alloy, or carbon on the road car.
  const plate = mirrored([
    [0.02 * k, nose - 0.012],
    [0.028 * k, front.z - 0.016],
    [mid * 0.62, front.z - 0.036],
    [mid, front.z - 0.07],
    [mid, rear.z + 0.06],
    [0.036 * k, rear.z + 0.022],
    [0.026 * k, rear.z - rear.radius * 0.7],
  ]);
  if (formula || road) deckPlate(plastic, CARBON, plate, deck - 0.004, 0.004);
  else deckPlate(metal, ALLOY, plate, deck - 0.004, 0.004);
  // Screws along the plate.
  for (const x of [-1, 1])
    for (const z of [front.z - 0.082, (front.z + rear.z) / 2, rear.z + 0.072])
      metal.add(new THREE.CylinderGeometry(0.0024, 0.0024, 0.0012, 6), BRIGHT, at(x * (mid - 0.006), deck + 0.0004, z));
  // Side guards.
  for (const x of [-1, 1]) {
    box(plastic, BLACK, [0.006, 0.006, Math.max(0.03, front.z - rear.z - 0.14)], [x * (mid + 0.003), deck - 0.001, (front.z + rear.z) / 2]);
    for (const z of [front.z - 0.075, rear.z + 0.065]) rod(plastic, BLACK, [x * mid * 0.5, deck - 0.001, z], [x * (mid + 0.003), deck - 0.001, z], 0.0025, 6);
  }

  // Bumpers. A formula car has its front wing to break instead.
  if (!formula) {
    const wide = Math.min(front.half * 0.62, d.halfWidth * 0.8);
    tube(
      plastic,
      BLACK,
      [
        [-wide, deck - 0.001, nose - 0.012],
        [-wide * 0.62, deck + 0.003, nose - 0.001],
        [0, deck + 0.004, nose + 0.002],
        [wide * 0.62, deck + 0.003, nose - 0.001],
        [wide, deck - 0.001, nose - 0.012],
      ],
      0.0044 * k,
      18,
      6,
    );
    deckPlate(plastic, BLACK, mirrored([[wide * 0.8, nose - 0.004], [0.022 * k, front.z + front.radius * 0.3]]), deck - 0.006, 0.0025);
    for (const x of [-1, 1]) rod(plastic, BLACK, [x * 0.014 * k, deck, front.z], [x * wide * 0.55, deck + 0.002, nose - 0.003], 0.003 * k, 6);
    if (!buggy) {
      const w = rear.half * 0.66;
      tube(plastic, BLACK, [[-w, deck + 0.002, tail + 0.014], [-w * 0.6, deck + 0.004, tail + 0.001], [w * 0.6, deck + 0.004, tail + 0.001], [w, deck + 0.002, tail + 0.014]], 0.0042 * k, 14, 6);
      for (const x of [-1, 1]) rod(plastic, BLACK, [x * 0.02 * k, deck, rear.z - 0.012], [x * w * 0.55, deck + 0.004, tail + 0.003], 0.0032 * k, 6);
    }
  }

  // Gearbox and differential cases, shock towers and hinge pins at both ends.
  for (const a of anchors) {
    const axle = a.axle;
    const r = axle.radius;
    const driven = !axle.front || d.frontDriven;
    const caseWidth = a.inner * 1.5;
    plastic.add(new THREE.BoxGeometry(caseWidth, r * 0.62, r * 0.6), BLACK, at(0, axle.rest - r * 0.04, axle.z));
    const drum = new THREE.CylinderGeometry(r * 0.36, r * 0.36, caseWidth * 1.1, 12);
    drum.rotateZ(Math.PI / 2);
    plastic.add(drum, driven ? CARBON : BLACK, at(0, axle.rest, axle.z));
    for (const x of [-1, 1]) {
      const cup = new THREE.CylinderGeometry(r * 0.13, r * 0.13, 0.006, 8);
      cup.rotateZ(Math.PI / 2);
      if (driven) metal.add(cup, BRIGHT, at(x * a.inner * 0.76, axle.rest, axle.z));
    }
    box(plastic, BLACK, [caseWidth * 0.8, Math.max(0.004, axle.rest - deck), r * 0.4], [0, (axle.rest + deck) / 2, axle.z]);

    const top = a.towerY;
    const x = a.towerX;
    crossPlate(
      plastic,
      CARBON,
      [
        [-a.inner * 1.25, deck],
        [a.inner * 1.25, deck],
        [a.inner * 1.4, axle.rest + r * 0.4],
        [x + 0.006, top - 0.004],
        [x + 0.004, top + 0.005],
        [x * 0.5, top + 0.006],
        [x * 0.3, top - 0.008],
        [-x * 0.3, top - 0.008],
        [-x * 0.5, top + 0.006],
        [-x - 0.004, top + 0.005],
        [-x - 0.006, top - 0.004],
        [-a.inner * 1.4, axle.rest + r * 0.4],
      ],
      a.towerZ,
      0.0038,
    );
    for (const s of [-1, 1]) {
      rod(metal, BRIGHT, [s * x, top, a.towerZ], [s * x, top, a.shockZ + 0.002], 0.0022, 6);
      // Lower hinge pin with its mount.
      rod(metal, BRIGHT, [s * a.inner, deck + 0.001, axle.z - a.spread - 0.004], [s * a.inner, deck + 0.001, axle.z + a.spread + 0.004], 0.0017, 6);
      for (const end of [-1, 1]) box(metal, anodised, [0.006, 0.006, 0.004], [s * a.inner, deck + 0.0006, axle.z + end * (a.spread + 0.002)]);
    }
  }

  // Centre shaft of a four wheel drive car, slipper and spur.
  if (d.frontDriven) rod(plastic, '#3b4046', [0, deck + 0.006, front.z - 0.012], [0, deck + 0.006, rear.z + 0.012], 0.0028 * k, 8);

  // Steering servo behind the front end, with its horn.
  const servoZ = front.z - 0.046;
  box(plastic, '#22252a', [0.022, 0.019, 0.034], [0.004, deck + 0.0095, servoZ]);
  box(plastic, anodised, [0.0225, 0.005, 0.02], [0.004, deck + 0.012, servoZ]);
  metal.add(new THREE.CylinderGeometry(0.0045, 0.0045, 0.004, 10), BRIGHT, at(0, deck + 0.021, servoZ + 0.009));
  box(plastic, BLACK, [0.026, 0.0025, 0.005], [0, deck + 0.0235, servoZ + 0.009]);

  // Receiver box with the aerial mount, and the personal transponder every entry carries.
  box(plastic, BLACK, [0.022, 0.014, 0.026], [mid * 0.45, deck + 0.007, servoZ - 0.036]);
  const transponderY = rear.rest + rear.radius * 0.36;
  box(plastic, '#f2f0e6', [0.016, 0.008, 0.012], [0.008, transponderY, rear.z + 0.004]);
  box(plastic, '#c4221c', [0.0165, 0.0035, 0.006], [0.008, transponderY + 0.0028, rear.z + 0.004]);
  tube(plastic, '#d8231f', [[0.014, transponderY, rear.z + 0.008], [0.024, deck + 0.018, rear.z + 0.04], [mid * 0.45, deck + 0.012, servoZ - 0.05]], 0.0008, 10, 4);

  // Body posts with their clips.
  for (const z of shape.posts)
    for (const s of [-1, 1]) {
      const x = s * 0.012 * k;
      const top = profile.topAt(z, x);
      if (top === -Infinity) continue;
      rod(plastic, BLACK, [x, deck, z], [x, top + 0.012, z], 0.0026, 8);
      plastic.add(new THREE.CylinderGeometry(0.0055, 0.0055, 0.002, 10), BLACK, at(x, top + 0.0012, z));
      // The R-clip through the post.
      const clip = new THREE.TorusGeometry(0.0042, 0.0007, 4, 10, Math.PI * 1.7);
      metal.add(clip, BRIGHT, at(x + s * 0.0036, top + 0.0085, z, Math.PI / 2));
      rod(metal, BRIGHT, [x - s * 0.004, top + 0.0085, z], [x + s * 0.006, top + 0.0085, z], 0.0007, 4);
    }

  // The front wing hangs under the nose on two pylons.
  if (shape.frontWing)
    for (const s of [-1, 1]) box(plastic, BLACK, [0.0024, 0.012, 0.018], [s * 0.007, shape.frontWing.y + 0.004, shape.frontWing.z - 0.002]);

  // Wing mounts.
  const wing = shape.wing;
  if (wing) {
    for (const s of [-1, 1]) {
      const x = s * 0.016 * k;
      if (buggy || formula || d.style === 'truggy') {
        rod(plastic, BLACK, [x, rear.rest + rear.radius * 0.2, rear.z - 0.008], [x, wing.y - 0.003, wing.z + 0.004], 0.003 * k, 6);
        rod(plastic, BLACK, [x, deck, rear.z - rear.radius * 0.55], [x, wing.y - 0.012, wing.z + 0.006], 0.0022 * k, 6);
        box(plastic, BLACK, [0.008, 0.004, wing.chord * 0.6], [x, wing.y - 0.004, wing.z], 0.14);
      } else {
        const base = profile.topAt(wing.z + 0.012, x);
        rod(plastic, BLACK, [x * 2, base === -Infinity ? deck : base - 0.002, wing.z + 0.012], [x * 2, wing.y - 0.001, wing.z], 0.0022, 6);
      }
    }
  }
};
