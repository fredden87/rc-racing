import * as THREE from 'three';

export interface MapSet {
  readonly map: THREE.DataTexture;
  readonly normalMap: THREE.DataTexture;
  readonly roughnessMap: THREE.DataTexture;
}

/** One texel: linear colour 0..1, height in texel units (for the normal map) and roughness 0..1. */
export interface Texel {
  r: number;
  g: number;
  b: number;
  height: number;
  roughness: number;
}

const finish = (data: Uint8Array<ArrayBuffer>, size: number, srgb: boolean): THREE.DataTexture => {
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
};

const toSrgb = (v: number): number => {
  const c = v <= 0 ? 0 : v >= 1 ? 1 : v;
  return 255 * (c < 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
};

/**
 * Bakes a tiling material from one function. `paint` gets u and v in [0, 1) and must tile, for
 * example through fbm2 with a period.
 */
export const bakeMaps = (size: number, paint: (u: number, v: number, out: Texel) => void): MapSet => {
  const n = size * size;
  const color = new Uint8Array(n * 4);
  const normal = new Uint8Array(n * 4);
  const rough = new Uint8Array(n * 4);
  const height = new Float32Array(n);
  const t: Texel = { r: 0, g: 0, b: 0, height: 0, roughness: 1 };
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      paint(x / size, y / size, t);
      color[i * 4] = toSrgb(t.r);
      color[i * 4 + 1] = toSrgb(t.g);
      color[i * 4 + 2] = toSrgb(t.b);
      color[i * 4 + 3] = 255;
      height[i] = t.height;
      rough[i * 4 + 1] = Math.max(0, Math.min(255, t.roughness * 255));
      rough[i * 4 + 3] = 255;
    }
  const h = (x: number, y: number): number => height[((y + size) % size) * size + ((x + size) % size)] ?? 0;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const nx = h(x - 1, y) - h(x + 1, y);
      const ny = h(x, y - 1) - h(x, y + 1);
      const l = Math.hypot(nx, ny, 2);
      normal[i] = (nx / l) * 127 + 128;
      normal[i + 1] = (ny / l) * 127 + 128;
      normal[i + 2] = (2 / l) * 127 + 128;
      normal[i + 3] = 255;
    }
  return { map: finish(color, size, true), normalMap: finish(normal, size, false), roughnessMap: finish(rough, size, false) };
};

/** A texture drawn with the 2D canvas API, for decals, signs and labels. */
export const canvasTexture = (
  width: number,
  height: number,
  draw: (g: CanvasRenderingContext2D) => void,
): THREE.CanvasTexture => {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const g = c.getContext('2d');
  if (!g) throw new Error('2D canvas is not available');
  draw(g);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};
