import { Effect, EffectAttribute } from 'postprocessing';
import * as THREE from 'three';

const FRAGMENT = /* glsl */ `
uniform mat4 toPrevious;
uniform float strength;
uniform float sharpWithin;
void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
  vec4 ndc = vec4(vec3(uv, depth) * 2.0 - 1.0, 1.0);
  vec4 before = toPrevious * ndc;
  vec2 v = (uv - (before.xy / before.w * 0.5 + 0.5)) * strength;
  // Keep the car and the ground around it sharp: only the world beyond streaks.
  v *= smoothstep(sharpWithin, sharpWithin * 2.5, -getViewZ(depth));
  float l = length(v);
  v *= min(1.0, 0.014 / max(l, 1e-5));
  if (l < 0.0008) { outputColor = inputColor; return; }
  vec3 sum = inputColor.rgb;
  for (int i = 1; i < 8; i++) sum += texture2D(inputBuffer, uv - v * (float(i) / 7.0 - 0.5)).rgb;
  outputColor = vec4(sum / 8.0, inputColor.a);
}`;

/** Motion blur from camera movement, reconstructed from depth. */
export class CameraBlurEffect extends Effect {
  /** What each of two pictures showed the frame before. */
  private readonly previous = [new THREE.Matrix4(), new THREE.Matrix4()] as const;
  private readonly current = new THREE.Matrix4();
  private readonly inverse = new THREE.Matrix4();
  private readonly toPrevious: THREE.Uniform<THREE.Matrix4>;
  private readonly strength: THREE.Uniform<number>;
  private readonly sharpWithin: THREE.Uniform<number>;
  private readonly fresh = [true, true];

  constructor(private readonly view: THREE.PerspectiveCamera) {
    const toPrevious = new THREE.Uniform(new THREE.Matrix4());
    const strength = new THREE.Uniform(0);
    const sharpWithin = new THREE.Uniform(1.3);
    super('CameraBlur', FRAGMENT, {
      attributes: EffectAttribute.DEPTH | EffectAttribute.CONVOLUTION,
      uniforms: new Map<string, THREE.Uniform>([
        ['toPrevious', toPrevious],
        ['strength', strength],
        ['sharpWithin', sharpWithin],
      ]),
    });
    this.toPrevious = toPrevious;
    this.strength = strength;
    this.sharpWithin = sharpWithin;
  }

  cut(picture: 0 | 1): void {
    this.fresh[picture] = true;
  }

  /** Call once per frame and picture after the camera moved. */
  track(picture: 0 | 1, dt: number, focusDistance: number): void {
    this.sharpWithin.value = focusDistance * 1.25;
    this.current.multiplyMatrices(this.view.projectionMatrix, this.view.matrixWorldInverse);
    const previous = this.previous[picture];
    if (this.fresh[picture]) previous.copy(this.current);
    this.fresh[picture] = false;
    this.inverse.copy(this.current).invert();
    this.toPrevious.value.multiplyMatrices(previous, this.inverse);
    // A shutter of 1/120 s whatever the frame rate.
    this.strength.value = Math.min(1, 1 / 120 / Math.max(dt, 1 / 240));
    previous.copy(this.current);
  }
}
