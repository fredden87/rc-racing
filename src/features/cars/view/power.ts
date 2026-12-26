import * as THREE from 'three';
import { clamp } from '@/shared';
import type { Parts } from './chassis';
import type { Dims } from './dims';
import type { V3 } from './geometry';
import { at, box, Mesher, rod, tube } from './geometry';
import type { Hole, Profile } from './shell';

const BLACK = '#17191c';
const BLOCK = '#b6bbc1';
const BRIGHT = '#d5d9dd';
const DARK_METAL = '#565c64';

export interface Spinner {
  readonly geometry: THREE.BufferGeometry;
  readonly position: V3;
  readonly axis: 'x' | 'y';
}

export interface PowerUnit {
  /** Stinger tip of a nitro car in car space, null on electric cars. */
  readonly exhaust: THREE.Vector3 | null;
  /** Flywheel or cooling fan. */
  readonly spinner: Spinner;
  /** Openings the shell needs, so the parts show. */
  readonly holes: readonly Hole[];
  /** Fuel tank walls, or null. */
  readonly tank: THREE.BufferGeometry | null;
}

export interface PowerLook {
  readonly anodised: string;
  readonly accent: string;
  readonly trim: string;
  /** Battery cells, which set the height of the pack. */
  readonly cells: number;
}

/** A cylinder lying across the car. */
const drum = (m: Mesher, color: string, radius: number, length: number, pos: V3, sides = 14): void => {
  const g = new THREE.CylinderGeometry(radius, radius, length, sides);
  g.rotateZ(Math.PI / 2);
  m.add(g, color, at(pos[0], pos[1], pos[2]));
};

const post = (m: Mesher, color: string, radius: number, height: number, pos: V3, sides = 12): void => {
  m.add(new THREE.CylinderGeometry(radius, radius, height, sides), color, at(pos[0], pos[1], pos[2]));
};

const gear = (m: Mesher, color: string, radius: number, width: number, pos: V3, teeth: number): void => {
  drum(m, color, radius * 0.92, width, pos, 20);
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * Math.PI * 2;
    m.add(new THREE.BoxGeometry(width, radius * 0.11, radius * 0.11), color, at(pos[0], pos[1] + Math.cos(a) * radius * 0.95, pos[2] + Math.sin(a) * radius * 0.95, a));
  }
  drum(m, DARK_METAL, radius * 0.22, width * 1.5, pos, 8);
};

const opening = (profile: Profile, x: number, z: number, halfX: number, halfZ: number, maxZ: number): Hole[] => {
  const z1 = Math.min(z + halfZ, maxZ);
  const z0 = z - halfZ;
  // Parts the shell does not reach, like a buggy's rear motor, are in the open already.
  if (z1 - z0 < 0.006 || profile.topAt((z0 + z1) / 2, x) === -Infinity) return [];
  return [{ x0: x - halfX, x1: x + halfX, z0, z1 }];
};

/** Leaves out a hole that runs into an earlier one: their edges would cross. */
const apart = (holes: readonly Hole[]): Hole[] =>
  holes.filter((h, i) => !holes.slice(0, i).some((o) => h.x0 < o.x1 && o.x0 < h.x1 && h.z0 < o.z1 && o.z0 < h.z1));

const engineOf = (parts: Parts, d: Dims, profile: Profile, look: PowerLook, backLimit: number): PowerUnit => {
  const { plastic, metal } = parts;
  const { rear, deck } = d;
  const q = clamp(rear.radius / 0.045, 0.75, 1.18);
  const x = -0.031 * q;
  const z = rear.z + 0.056 * q;
  const roof = profile.topAt(z, x);
  const headTop = roof === -Infinity ? deck + 0.064 : clamp(roof + 0.011, deck + 0.054, deck + 0.086);
  const headBase = Math.max(deck + 0.031, headTop - 0.028);

  // Mounts, crankcase, cylinder and the finned cooling head.
  for (const dz of [-0.013, 0.013]) box(metal, DARK_METAL, [0.034 * q, 0.007, 0.007], [x, deck + 0.0035, z + dz * q]);
  box(metal, BLOCK, [0.028 * q, 0.02, 0.03 * q], [x, deck + 0.017, z]);
  drum(metal, BLOCK, 0.012 * q, 0.031 * q, [x, deck + 0.018, z]);
  post(metal, BLOCK, 0.0108 * q, headBase - deck - 0.02, [x, (headBase + deck + 0.026) / 2 - 0.003, z]);
  const fins = 8;
  const gap = (headTop - headBase) / fins;
  post(metal, look.anodised, 0.0095 * q, headTop - headBase, [x, (headTop + headBase) / 2, z]);
  for (let i = 0; i < fins; i++) post(metal, look.anodised, (0.02 - 0.0045 * (i / fins)) * q, gap * 0.45, [x, headBase + gap * (i + 0.5), z], 18);
  post(metal, BRIGHT, 0.0035, 0.007, [x, headTop + 0.003, z], 6);
  post(plastic, '#d8231f', 0.0028, 0.006, [x, headTop + 0.008, z], 8);

  // Carburettor with its throttle arm and foam air filter.
  box(metal, BLOCK, [0.014, 0.012, 0.012], [x, deck + 0.031, z + 0.019 * q]);
  rod(plastic, BLACK, [x, deck + 0.034, z + 0.022 * q], [x - 0.004, deck + 0.052, z + 0.03 * q], 0.0055, 10);
  post(plastic, '#2f79c9', 0.0118 * q, 0.02, [x - 0.005, deck + 0.058, z + 0.031 * q], 16);
  post(plastic, BLACK, 0.0122 * q, 0.004, [x - 0.005, deck + 0.07, z + 0.031 * q], 16);
  rod(metal, DARK_METAL, [x + 0.006, deck + 0.037, z + 0.019 * q], [x + 0.018, deck + 0.04, z + 0.03 * q], 0.0009, 4);

  // Clutch bell and spur gear on the inner side, pull starter on the outer.
  drum(metal, DARK_METAL, 0.0125 * q, 0.011, [x + 0.03 * q, deck + 0.018, z]);
  gear(plastic, '#e7e3d6', 0.02 * q, 0.004, [x + 0.04 * q, deck + 0.018, z], 26);
  drum(plastic, BLACK, 0.016 * q, 0.012, [x - 0.022 * q, deck + 0.022, z], 18);
  drum(plastic, look.accent, 0.009 * q, 0.002, [x - 0.022 * q - 0.0065, deck + 0.022, z], 14);
  tube(plastic, '#e9e5da', [[x - 0.028 * q, deck + 0.028, z - 0.006], [x - 0.036 * q, deck + 0.047, z - 0.008], [x - 0.03 * q, deck + 0.054, z - 0.008]], 0.001, 10, 4);
  rod(plastic, '#d8231f', [x - 0.03 * q, deck + 0.054, z - 0.016], [x - 0.03 * q, deck + 0.054, z], 0.0032, 8);

  // Header, tuned pipe and stinger down the outer side of the car.
  const px = -Math.min(Math.abs(x) + 0.028 * q, rear.half - rear.width / 2 - 0.013);
  const py = deck + 0.026;
  const pipeFrom = z - 0.028;
  const length = 0.092 * q;
  tube(
    metal,
    BRIGHT,
    [
      [x - 0.006, deck + 0.035, z - 0.012],
      [x - 0.019 * q, deck + 0.037, z - 0.024],
      [px, deck + 0.033, z - 0.014],
      [px, py, pipeFrom],
    ],
    0.0042 * q,
    18,
    8,
  );
  const pipe = new THREE.LatheGeometry(
    (
      [
        [0.0001, 0],
        [0.0044, 0],
        [0.006, 0.014],
        [0.0128, 0.044],
        [0.013, 0.062],
        [0.0046, 0.088],
        [0.0038, 0.092],
      ] as const
    ).map(([r, along]) => new THREE.Vector2(r * q, along * q)),
    16,
  );
  // Lathed up the y axis: lay it pointing backwards.
  pipe.rotateX(-Math.PI / 2);
  metal.add(pipe, '#e3e0d8', at(px, py, pipeFrom));
  box(plastic, BLACK, [Math.abs(px - x) * 0.6, 0.004, 0.006], [px + Math.abs(px - x) * 0.3, py - 0.009, pipeFrom - length * 0.55]);
  const tipZ = Math.min(pipeFrom - length - 0.02, profile.zMin - 0.007);
  const tip = new THREE.Vector3(px - 0.004, deck + 0.043, tipZ);
  tube(metal, BRIGHT, [[px, py, pipeFrom - length + 0.002], [px, deck + 0.032, pipeFrom - length - 0.012], [tip.x, tip.y, tip.z]], 0.0034 * q, 12, 8);

  // Fuel tank on the other side, with fuel to be seen, a flip cap and two lines.
  const tx = 0.037 * q;
  const tz = rear.z + 0.064 * q;
  const size: V3 = [0.044 * q, 0.036, 0.046 * q];
  const tank = new THREE.BoxGeometry(...size);
  tank.translate(tx, deck + 0.022, tz);
  box(plastic, '#e2752f', [size[0] * 0.9, size[1] * 0.6, size[2] * 0.9], [tx, deck + 0.0165, tz]);
  box(plastic, BLACK, [size[0] * 1.06, 0.004, size[2] * 1.06], [tx, deck + 0.002, tz]);
  const above = profile.topAt(tz + 0.012, tx);
  const capY = above === -Infinity ? deck + 0.05 : clamp(above + 0.005, deck + 0.046, deck + 0.092);
  post(plastic, BLACK, 0.0068, capY - deck - 0.038, [tx, (capY + deck + 0.038) / 2, tz + 0.012], 12);
  post(metal, look.anodised, 0.0095, 0.004, [tx, capY + 0.002, tz + 0.012], 14);
  box(metal, BRIGHT, [0.004, 0.0015, 0.014], [tx, capY + 0.0046, tz + 0.02]);
  tube(plastic, '#e6c229', [[tx - size[0] / 2, deck + 0.008, tz + 0.012], [(tx + x) / 2, deck + 0.012, z + 0.035], [x + 0.008, deck + 0.03, z + 0.022 * q]], 0.0016, 14, 5);
  tube(plastic, '#9fd0d8', [[px, py + 0.011 * q, pipeFrom - length * 0.55], [(px + tx) / 2, deck + 0.052, pipeFrom - 0.012], [tx - size[0] / 3, deck + 0.04, tz - 0.012]], 0.0013, 18, 4);

  // Receiver pack: nitro cars carry their own small battery.
  box(plastic, '#20242b', [0.022, 0.018, 0.044], [0.034 * q, deck + 0.009, rear.z + 0.14]);
  box(plastic, look.accent, [0.0222, 0.002, 0.026], [0.034 * q, deck + 0.0185, rear.z + 0.14]);
  tube(plastic, '#d8231f', [[0.03 * q, deck + 0.018, rear.z + 0.162], [0.02, deck + 0.022, rear.z + 0.19], [0.006, deck + 0.018, d.front.z - 0.05]], 0.0009, 10, 4);

  const flywheel = new Mesher();
  drum(flywheel, BRIGHT, 0.0155 * q, 0.006, [0, 0, 0], 22);
  drum(flywheel, DARK_METAL, 0.006 * q, 0.009, [0, 0, 0], 8);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    flywheel.add(new THREE.BoxGeometry(0.008, 0.0018, 0.008 * q), DARK_METAL, at(0, Math.cos(a) * 0.011 * q, Math.sin(a) * 0.011 * q, a));
  }

  return {
    exhaust: tip,
    spinner: { geometry: flywheel.build(), position: [x + 0.019 * q, deck + 0.018, z], axis: 'x' },
    holes: [...opening(profile, x, z, 0.022 * q, 0.023 * q, backLimit + 0.02), ...opening(profile, tx, tz + 0.012, 0.012, 0.012, backLimit + 0.02)],
    tank,
  };
};

const motorOf = (parts: Parts, d: Dims, profile: Profile, look: PowerLook, backLimit: number): PowerUnit => {
  const { plastic, metal } = parts;
  const { rear, front, deck } = d;
  const q = clamp(rear.radius / 0.045, 0.75, 1.15);
  const buggy = d.style === 'buggy2' || d.style === 'buggy4';
  const touring = d.style === 'touring' || d.style === 'drift' || d.style === 'rally' || d.style === 'formula';

  // Motor: a finned can lying across the car. Buggies hang it behind the rear axle.
  const r = 0.0178 * q;
  const long = 0.046 * q;
  const mx = -0.008 * q;
  const my = deck + r + 0.002;
  const mz = buggy ? rear.z - 0.03 * q : rear.z + 0.036 * q;
  drum(metal, DARK_METAL, r, long, [mx, my, mz], 20);
  for (let i = 0; i < 7; i++) drum(metal, BRIGHT, r * 1.09, long * 0.055, [mx - long * 0.33 + i * long * 0.11, my, mz], 20);
  drum(metal, look.anodised, r * 1.03, long * 0.14, [mx - long / 2 - long * 0.05, my, mz], 20);
  drum(metal, look.anodised, r * 1.03, long * 0.1, [mx + long / 2 + long * 0.02, my, mz], 20);
  drum(metal, BRIGHT, r * 0.22, long * 0.28, [mx + long / 2 + long * 0.16, my, mz], 8);
  box(plastic, BLACK, [0.006, r * 1.6, r * 2], [mx + long / 2 + 0.006, deck + r * 0.8, mz]);
  gear(plastic, '#e7e3d6', 0.021 * q, 0.0042, [mx + long / 2 + 0.012, my - 0.002, mz + (buggy ? 0.022 * q : -0.01)], 28);

  // Speed controller with heatsink, fan, capacitor and switch.
  const ex = -0.038 * q;
  const ez = buggy ? rear.z + 0.012 : rear.z + 0.046 * q + (touring ? 0 : 0.018);
  const base = buggy ? rear.rest + rear.radius * 0.36 : deck;
  if (buggy) box(plastic, BLACK, [0.05 * q, 0.003, 0.03], [ex + 0.008, base - 0.001, ez]);
  box(plastic, '#1d2127', [0.03 * q, 0.015, 0.032 * q], [ex, base + 0.0075, ez]);
  box(plastic, look.accent, [0.0305 * q, 0.003, 0.012], [ex, base + 0.008, ez]);
  for (let i = 0; i < 6; i++) box(metal, look.anodised, [0.0022 * q, 0.005, 0.028 * q], [ex - 0.011 * q + i * 0.0044 * q, base + 0.0175, ez]);
  const fanY = base + 0.024;
  for (const s of [-1, 1]) {
    box(plastic, BLACK, [0.022 * q, 0.005, 0.0018], [ex, fanY, ez + s * 0.011 * q]);
    box(plastic, BLACK, [0.0018, 0.005, 0.022 * q], [ex + s * 0.011 * q, fanY, ez]);
  }
  post(metal, DARK_METAL, 0.0046 * q, 0.012, [ex + 0.022 * q, base + 0.007, ez - 0.008], 10);
  box(plastic, '#d8231f', [0.005, 0.006, 0.009], [ex - 0.019 * q, base + 0.01, ez + 0.012]);
  const blades = new Mesher();
  post(blades, DARK_METAL, 0.003 * q, 0.004, [0, 0, 0], 10);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    blades.add(new THREE.BoxGeometry(0.0075 * q, 0.0008, 0.0032 * q), '#8b9198', at(Math.cos(a) * 0.0062 * q, 0, -Math.sin(a) * 0.0062 * q, 0.5, a));
  }

  // Battery pack: a hard case LiPo under a strap, lying along the car.
  const span = front.z - rear.z;
  const length = Math.min(0.118, Math.max(0.08, span * 0.42));
  const width = 0.042 * q;
  const height = look.cells > 2 ? 0.034 : 0.024;
  const bx = buggy ? Math.min(0.058, front.half - front.width / 2 - 0.02) : 0.04 * q;
  const z0 = rear.z + 0.062 * q;
  const bz = z0 + length / 2;
  box(plastic, BLACK, [width * 1.15, 0.003, length * 1.04], [bx, deck + 0.0015, bz]);
  box(plastic, '#1f2733', [width, height, length], [bx, deck + 0.003 + height / 2, bz]);
  const top = deck + 0.003 + height;
  box(plastic, look.accent, [width * 0.86, 0.0012, length * 0.78], [bx, top + 0.0004, bz]);
  box(plastic, '#f4f1e8', [width * 0.86, 0.0006, length * 0.1], [bx, top + 0.0012, bz + length * 0.2]);
  box(plastic, look.trim, [width * 0.86, 0.0006, length * 0.05], [bx, top + 0.0012, bz + length * 0.09]);
  for (const sz of [-1, 1]) {
    const strapZ = bz + sz * length * 0.29;
    box(plastic, '#101113', [width + 0.006, 0.0022, 0.015], [bx, top + 0.0024, strapZ]);
    for (const sx of [-1, 1]) box(plastic, '#101113', [0.0022, height + 0.004, 0.015], [bx + sx * (width / 2 + 0.002), deck + 0.003 + height / 2, strapZ]);
  }
  box(plastic, '#e8b81e', [0.014, 0.008, 0.008], [bx - 0.008, top - 0.006, z0 - 0.004]);

  // Wiring: two heavy battery leads, three motor phases, the signal lead to the receiver.
  for (const [dx, color] of [[-0.004, '#d0231d'], [0.004, '#111214']] as const)
    tube(plastic, color, [[bx - 0.008 + dx, top - 0.006, z0 - 0.006], [(bx + ex) / 2 + dx, Math.max(top, base + 0.02) + 0.012, (z0 + ez) / 2 + 0.008], [ex + 0.008 + dx, base + 0.012, ez + 0.017 * q]], 0.0021, 18, 5);
  for (const [i, color] of (['#e6c229', '#2763c4', '#111214'] as const).entries()) {
    const off = (i - 1) * 0.0058;
    tube(plastic, color, [[ex + off, base + 0.009, ez - 0.016 * q], [mx - long / 2 - 0.02 + off * 0.3, my + r * 0.7 + Math.abs(off), (ez + mz) / 2 + off], [mx - long / 2 - 0.006, my + off, mz]], 0.0017, 16, 5);
  }
  tube(plastic, '#e2782f', [[ex, base + 0.012, ez + 0.017 * q], [-0.018, deck + 0.03, front.z - 0.1], [0.004, deck + 0.018, front.z - 0.06]], 0.0008, 14, 4);

  const open = (x: number, z: number, hx: number, hz: number): Hole[] => opening(profile, x, z, hx, hz, backLimit);
  // The road car keeps its roof line: cooling slots over the motor and controller instead of windows.
  const holes: Hole[] = d.style === 'formula'
    ? []
    : touring
    ? [0, 1, 2].flatMap((i) => open(-0.012, rear.z + 0.016 + i * 0.017, 0.038, 0.0032))
    : apart([...open(mx, mz, long / 2 + 0.008, r + 0.008), ...open(ex, ez, 0.019 * q, 0.02 * q), ...(buggy ? [] : open(bx, bz, width / 2 + 0.004, length / 2))]);

  return {
    exhaust: null,
    spinner: { geometry: blades.build(), position: [ex, fanY + 0.001, ez], axis: 'y' },
    holes,
    tank: null,
  };
};

/** The engine with its pipe and tank, or the motor with its controller and pack. */
export const buildPower = (parts: Parts, d: Dims, profile: Profile, look: PowerLook, backLimit: number): PowerUnit =>
  d.power === 'nitro' ? engineOf(parts, d, profile, look, backLimit) : motorOf(parts, d, profile, look, backLimit);
