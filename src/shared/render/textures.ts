import * as THREE from 'three';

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
