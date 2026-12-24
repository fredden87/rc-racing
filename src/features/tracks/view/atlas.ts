import * as THREE from 'three';
import { canvasTexture } from '@/shared/render';
import type { Builder } from './kit';

const SIZE = 1024;

export type BannerId =
  | 'tenths'
  | 'kilowatt'
  | 'parrot'
  | 'mudlark'
  | 'hobbies'
  | 'orchard'
  | 'slidewell'
  | 'owl'
  | 'venue'
  | 'stand'
  | 'control'
  | 'pits';

/** Every brand here is made up for the game. */
const BANNERS: readonly { id: BannerId; text: string; back: string; ink: string; bar: string }[] = [
  { id: 'tenths', text: 'TENTHS', back: '#15181d', ink: '#f3eee2', bar: '#f26a1b' },
  { id: 'kilowatt', text: 'KILOWATT KIN', back: '#0e5f6b', ink: '#f4efdf', bar: '#f4c542' },
  { id: 'parrot', text: 'PISTON PARROT', back: '#d9481c', ink: '#fdf6e6', bar: '#173b2c' },
  { id: 'mudlark', text: 'MUDLARK TYRES', back: '#e9dcc0', ink: '#3a2a1c', bar: '#b3391d' },
  { id: 'hobbies', text: 'GRIP & SON HOBBIES', back: '#1f3a68', ink: '#eef2f7', bar: '#f26a1b' },
  { id: 'orchard', text: 'VOLTAGE ORCHARD', back: '#2f5b34', ink: '#f6f2da', bar: '#d6e25a' },
  { id: 'slidewell', text: 'SLIDEWELL DAMPERS', back: '#f2f0ea', ink: '#1a1d22', bar: '#c4202b' },
  { id: 'owl', text: 'NIGHT OWL CELLS', back: '#241a3f', ink: '#f2ecff', bar: '#f2a51b' },
  { id: 'venue', text: '', back: '#15181d', ink: '#f3eee2', bar: '#f26a1b' },
  { id: 'stand', text: "DRIVERS' STAND", back: '#15181d', ink: '#f3eee2', bar: '#f26a1b' },
  { id: 'control', text: 'RACE CONTROL', back: '#f26a1b', ink: '#15181d', bar: '#15181d' },
  { id: 'pits', text: 'PIT LANE', back: '#f4c542', ink: '#15181d', bar: '#15181d' },
];

type Rect = readonly [number, number, number, number];

/** Canvas pixels to texture coordinates, with the canvas drawn upright. */
const rect = (x: number, y: number, w: number, h: number): Rect => [(x + 1) / SIZE, 1 - (y + h - 1) / SIZE, (x + w - 1) / SIZE, 1 - (y + 1) / SIZE];

export const bannerRect = (id: BannerId): Rect => {
  const i = BANNERS.findIndex((b) => b.id === id);
  return rect((i % 2) * 512, Math.floor(i / 2) * 128, 512, 128);
};
/** A number on its own plate. */
export const plateRect = (n: number): Rect => rect(((n - 1) % 8) * 128, 768, 128, 128);
/** A bare white number, for paint on the ground. */
export const stencilRect = (n: number): Rect => rect(((n - 1) % 8) * 128, 896, 128, 128);

export const createAtlas = (venue: string): THREE.CanvasTexture =>
  canvasTexture(SIZE, SIZE, (g) => {
    g.clearRect(0, 0, SIZE, SIZE);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    BANNERS.forEach((b, i) => {
      const x = (i % 2) * 512;
      const y = Math.floor(i / 2) * 128;
      g.fillStyle = b.back;
      g.fillRect(x, y, 512, 128);
      g.fillStyle = b.bar;
      g.fillRect(x, y + 104, 512, 12);
      g.fillRect(x + 14, y + 16, 10, 76);
      g.fillStyle = b.ink;
      g.font = "bold 62px 'Arial Narrow', 'Roboto Condensed', sans-serif";
      g.fillText(b.id === 'venue' ? venue.toUpperCase() : b.text, x + 268, y + 58, 450);
    });
    g.font = "bold 96px 'Arial Narrow', 'Roboto Condensed', sans-serif";
    for (let n = 1; n <= 8; n++) {
      const x = (n - 1) * 128;
      g.fillStyle = '#f3eee2';
      g.fillRect(x, 768, 128, 128);
      g.fillStyle = '#f26a1b';
      g.fillRect(x, 768, 128, 14);
      g.fillStyle = '#15181d';
      g.fillText(String(n), x + 64, 842);
      g.fillStyle = '#f3eee2';
      g.fillText(String(n), x + 64, 964);
    }
  });

const up = new THREE.Vector3(0, 1, 0);

/** An upright sign centred on x, y, z that faces the horizontal direction nx, nz. */
export const sign = (builder: Builder, uv: Rect, x: number, y: number, z: number, nx: number, nz: number, width: number, height: number): void => {
  const n = new THREE.Vector3(nx, 0, nz).normalize();
  const r = up.clone().cross(n).multiplyScalar(width / 2);
  const h = height / 2;
  builder.frame().quad(
    '#ffffff',
    [x - r.x, y - h, z - r.z, x + r.x, y - h, z + r.z, x + r.x, y + h, z + r.z, x - r.x, y + h, z - r.z],
    uv,
  );
};

/** A flat mark on the ground whose top points along fx, fz, draped over the given height function. */
export const stencil = (
  builder: Builder,
  uv: Rect,
  x: number,
  z: number,
  fx: number,
  fz: number,
  width: number,
  length: number,
  height: (x: number, z: number) => number,
): void => {
  const rx = (-fz * width) / 2;
  const rz = (fx * width) / 2;
  const ux = (fx * length) / 2;
  const uz = (fz * length) / 2;
  const corner = (a: number, b: number): [number, number, number] => {
    const px = x + rx * a + ux * b;
    const pz = z + rz * a + uz * b;
    return [px, height(px, pz) + 0.008, pz];
  };
  builder.frame().quad('#ffffff', [...corner(-1, -1), ...corner(1, -1), ...corner(1, 1), ...corner(-1, 1)], uv);
};
