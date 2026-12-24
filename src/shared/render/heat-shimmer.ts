import { Effect, EffectAttribute } from 'postprocessing';
import * as THREE from 'three';

const FRAGMENT = /* glsl */ `
uniform mat4 toWorld;
uniform vec3 eye;
uniform float heat;
void mainUv(inout vec2 uv) {
  // Always the far plane: where a ray looks, not what it hits.
  vec4 far = toWorld * vec4(uv * 2.0 - 1.0, 1.0, 1.0);
  vec3 ray = normalize(far.xyz / far.w - eye);
  float away = -getViewZ(readDepth(uv));
  // Only what lies behind a good stretch of low, hot air wavers. The car in front stays still.
  float height = max(0.0, eye.y + ray.y * min(away, 12.0));
  float amount = heat * smoothstep(5.0, 22.0, away) * exp(-height * 1.6);
  if (amount < 0.02) return;
  // Waves fixed to the world, so that they rise and do not swim along when the camera turns.
  float side = atan(ray.x, ray.z) * 70.0;
  float up = ray.y * 260.0 - time * 5.0;
  float wave = sin(up + sin(side + time * 1.3) * 1.7) + 0.6 * sin(up * 1.9 + side * 1.7 + time * 2.1);
  float drift = sin(up * 0.7 + side * 0.9 - time * 1.7);
  uv += vec2(drift * 0.5 / aspect, wave) * 0.002 * amount;
}`;

/** Hot air over the ground: distant things wobble just above it. */
export class HeatShimmerEffect extends Effect {
  private readonly toWorld: THREE.Uniform<THREE.Matrix4>;
  private readonly eye: THREE.Uniform<THREE.Vector3>;
  private readonly heat: THREE.Uniform<number>;

  constructor(private readonly view: THREE.PerspectiveCamera) {
    const toWorld = new THREE.Uniform(new THREE.Matrix4());
    const eye = new THREE.Uniform(new THREE.Vector3());
    const heat = new THREE.Uniform(0);
    super('HeatShimmer', FRAGMENT, {
      attributes: EffectAttribute.DEPTH,
      uniforms: new Map<string, THREE.Uniform>([
        ['toWorld', toWorld],
        ['eye', eye],
        ['heat', heat],
      ]),
    });
    this.toWorld = toWorld;
    this.eye = eye;
    this.heat = heat;
  }

  /** 0 = none, 1 = a gravel pit at noon. */
  set strength(value: number) {
    this.heat.value = value;
  }

  /** Call once per frame after the camera moved. */
  track(): void {
    this.toWorld.value.multiplyMatrices(this.view.matrixWorld, this.view.projectionMatrixInverse);
    this.eye.value.setFromMatrixPosition(this.view.matrixWorld);
  }
}
