import * as THREE from 'three';

export interface Wind {
  readonly uTime: { value: number };
}

type Point = readonly [number, number, number];

/** Pennants and bunting: one mesh whose free edges move in the wind. */
export class Cloth {
  private readonly positions: number[] = [];
  private readonly colors: number[] = [];
  private readonly waves: number[] = [];
  private readonly indices: number[] = [];
  private readonly color = new THREE.Color();

  private vertex(p: Point, wave: number): number {
    this.positions.push(...p);
    this.colors.push(this.color.r, this.color.g, this.color.b);
    this.waves.push(wave);
    return this.waves.length - 1;
  }

  /** A pennant with its hoist from `top` down to `bottom`, flying towards `tip`. */
  pennant(color: string, top: Point, bottom: Point, tip: Point): void {
    this.color.set(color);
    const parts = 6;
    let last: [number, number] | null = null;
    for (let i = 0; i <= parts; i++) {
      const t = i / parts;
      const mix = (a: Point): Point => [a[0] + (tip[0] - a[0]) * t, a[1] + (tip[1] - a[1]) * t, a[2] + (tip[2] - a[2]) * t];
      const pair: [number, number] = [this.vertex(mix(top), t), this.vertex(mix(bottom), t)];
      if (last) this.indices.push(last[0], last[1], pair[0], pair[0], last[1], pair[1]);
      last = pair;
    }
  }

  /** A sagging line of small triangular flags between two points. */
  bunting(colors: readonly string[], from: Point, to: Point, sag: number): void {
    const dx = to[0] - from[0];
    const dy = to[1] - from[1];
    const dz = to[2] - from[2];
    const n = Math.max(2, Math.round(Math.hypot(dx, dz) / 0.34));
    const at = (t: number): Point => [from[0] + dx * t, from[1] + dy * t - sag * 4 * t * (1 - t), from[2] + dz * t];
    for (let i = 0; i < n; i++) {
      this.color.set(colors[i % colors.length] ?? '#ffffff');
      const a = at((i + 0.1) / n);
      const b = at((i + 0.85) / n);
      const c = at((i + 0.47) / n);
      const i0 = this.vertex(a, 0);
      const i1 = this.vertex([c[0], c[1] - 0.24, c[2]], 0.5);
      this.indices.push(i0, i1, this.vertex(b, 0));
    }
  }

  mesh(wind: Wind): THREE.Mesh | null {
    if (this.indices.length === 0) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geo.setAttribute('aWave', new THREE.Float32BufferAttribute(this.waves, 1));
    geo.setIndex(this.indices);
    geo.computeVertexNormals();
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide });
    material.onBeforeCompile = (shader) => {
      shader.uniforms['uTime'] = wind.uTime;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;\nattribute float aWave;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          float ph = position.x * 3.1 + position.z * 2.3 - uTime * 7.0;
          transformed.x += sin(ph + position.y * 5.0) * 0.07 * aWave;
          transformed.z += cos(ph * 0.83) * 0.07 * aWave;
          transformed.y += sin(ph * 1.31) * 0.03 * aWave;`,
        );
    };
    material.customProgramCacheKey = () => 'tenths-cloth';
    return new THREE.Mesh(geo, material);
  }
}
