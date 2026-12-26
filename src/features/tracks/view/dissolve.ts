import type * as THREE from 'three';

/** Anybody nearer to the lens than this is gone, and whole again from there on, metres. The chase camera flies a good metre behind its car. */
const GONE = 0.72;
const WHOLE = 1.05;

/**
 * Lets whatever is drawn in this material thin out, dot by dot, where the camera comes too close: it follows the car between people's legs.
 * Shadows stay as they are.
 */
export const dissolveNearLens = <M extends THREE.MeshStandardMaterial>(material: M): M => {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <clipping_planes_fragment>',
      `#include <clipping_planes_fragment>
float lensGap = length(vViewPosition);
if (lensGap < ${WHOLE.toFixed(2)} && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) >= smoothstep(${GONE.toFixed(2)}, ${WHOLE.toFixed(2)}, lensGap)) discard;`,
    );
  };
  material.customProgramCacheKey = () => 'dissolve-near-lens';
  return material;
};
