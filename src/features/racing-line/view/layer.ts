import * as THREE from 'three';
import { clubPace } from '@/features/ai-drivers';
import type { SessionLayer } from '@/features/race';
import { SessionLayers } from '@/features/race';
import { ReplayService } from '@/features/replay';
import type { SliceContext } from '@/shared';
import { clamp01, damp } from '@/shared';
import { paintDashes, showsLine } from '../line';

const VERTEX = /* glsl */ `
attribute float at;
attribute float pace;
uniform float uAt;
uniform float uSpeed;
uniform float uLength;
varying float vShow;
varying float vFast;
void main() {
  float ahead = mod(at - uAt, uLength);
  float reach = 7.0 + uSpeed * 1.1;
  vShow = smoothstep(0.5, 1.4, ahead) * (1.0 - smoothstep(reach * 0.55, reach, ahead));
  vFast = smoothstep(1.06, 1.22, uSpeed / pace);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  // Dashes out of reach fold away and cost no pixels.
  if (vShow <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
const FRAGMENT = /* glsl */ `
uniform float uFade;
uniform vec3 uEasy;
uniform vec3 uBrake;
varying float vShow;
varying float vFast;
void main() {
  gl_FragColor = vec4(mix(uEasy, uBrake, vFast), vShow * uFade * mix(0.5, 0.85, vFast));
}`;

export const registerRacingLine = (ctx: SliceContext): void => {
  ctx.settings.add({ id: 'driving.line', kind: 'choice', group: 'Driving', label: 'Racing line', hint: 'Dashes on the ground show the way round. Orange means brake', initial: 'easy',
    options: [{ value: 'easy', label: 'Easy and practice' }, { value: 'on', label: 'Always' }, { value: 'off', label: 'Never' }] });

  ctx.services.get(SessionLayers).add({
    id: 'racing-line',
    order: 22,
    create: (session, stage): SessionLayer | null => {
      const { player, guest } = session;
      if (!player) return null;
      const { track, config } = session;
      const replay = ctx.services.get(ReplayService);
      const { positions, at, speed, indices } = paintDashes(track, clubPace(track, player.car));
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geometry.setAttribute('at', new THREE.BufferAttribute(at, 1));
      geometry.setAttribute('pace', new THREE.BufferAttribute(speed, 1));
      geometry.setIndex(indices);
      const uniforms = {
        uAt: { value: 0 },
        uSpeed: { value: 0 },
        uLength: { value: track.center.length },
        uFade: { value: 0 },
        // White on every ground but snow.
        uEasy: { value: new THREE.Color(track.def.surface === 'snow' ? '#1d3a63' : '#e9e4d6') },
        uBrake: { value: new THREE.Color('#ff5a14') },
      };
      const material = new THREE.ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.frustumCulled = false;
      mesh.visible = false;
      stage.scene.add(mesh);
      // One line on the ground, that each driver sees light up ahead of their own car.
      const seats = (guest ? [player, guest] : [player]).map((me) => ({ me, fade: 0, speed: 0 }));
      mesh.onBeforeRender = () => {
        const seat = seats[stage.drawing];
        if (!seat) return;
        uniforms.uFade.value = seat.fade;
        uniforms.uSpeed.value = seat.speed;
        uniforms.uAt.value = seat.me.s;
        material.uniformsNeedUpdate = true;
      };
      return {
        update: ({ dt }) => {
          const replaying = replay.active === true;
          const shown = showsLine(ctx.settings.choice('driving.line'), config) && !replaying;
          mesh.visible = false;
          for (const seat of seats) {
            const { me } = seat;
            const wanted = shown && !me.finished && !me.pit.inLane;
            seat.fade = replaying ? 0 : clamp01(seat.fade + ((wanted ? 1 : 0) - seat.fade) * damp(5, dt));
            seat.speed += (me.car.speed - seat.speed) * damp(12, dt);
            mesh.visible ||= seat.fade > 0.01;
          }
        },
        dispose: () => {
          mesh.removeFromParent();
          geometry.dispose();
          material.dispose();
        },
      };
    },
  });
};
