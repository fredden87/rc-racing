import * as THREE from 'three';
import type { SliceContext, Vec3 } from '@/shared';
import { clamp, damp, lerp } from '@/shared';
import { CameraRigService } from '@/features/camera';
import type { Session, SessionLayer } from '@/features/race';
import { CarModelsService, SessionLayers } from '@/features/race';
import type { LinePoint } from '@/features/tracks';
import { createMarshalFigure, standEyes } from '@/features/tracks';
import type { Duty } from '../duty';
import { createDuty } from '../duty';

/** Where the player wants to go: up and to the right on the screen, or a point of the picture to run to. */
export interface Wish {
  right: number;
  up: number;
  /** -1..1 across and up the picture, null without a finger or mouse button down. */
  point: { x: number; y: number } | null;
}

/** What the display over the picture needs from the scene. */
export interface DutyScene {
  readonly session: Session;
  readonly duty: Duty;
  /** Where a place in the world is in the picture, -1..1 across and up; `ahead` is false behind the camera. */
  project(at: Readonly<Vec3>, above: number): { readonly x: number; readonly y: number; readonly ahead: boolean };
}

/** Metres behind and above the marshal, and ahead of them where the camera looks. */
const BACK = 6.2;
const UP = 5.6;
const AHEAD = 1.4;
const FOV = 50;
const RING = 0.62;
/** Nothing closer than this share of the way to the marshal is drawn: girders and canopies would hide them. */
const CLEAR = 0.62;

/** Shows the player as a marshal, seen over the shoulder from the side of the drivers' stand. */
export const registerDutyLayer = (ctx: SliceContext, wish: Wish): { readonly scene: DutyScene | null } => {
  const out: { scene: DutyScene | null } = { scene: null };
  ctx.services.get(SessionLayers).add({
    id: 'marshal-duty',
    // After the world has posed the cars and the camera slice has looked at its leader.
    order: 12,
    create: (session, stage): SessionLayer | null => {
      if (!session.config.duty) return null;
      const { track } = session;
      const { ground } = track;
      const rig = ctx.services.get(CameraRigService);
      const cars = ctx.services.get(CarModelsService);
      const duty = createDuty(session, ctx.bus);
      const figure = createMarshalFigure(track, stage);
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(RING * 0.82, RING, 40).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: '#ff6a1f', transparent: true, opacity: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
      );
      ring.visible = false;
      stage.scene.add(ring);

      // The picture never turns: left stays left, wherever the marshal runs.
      const stand = standEyes(track);
      const { venue } = track;
      const fx = (venue.x0 + venue.x1) / 2 - stand.x;
      const fz = (venue.z0 + venue.z1) / 2 - stand.z;
      const long = Math.hypot(fx, fz) || 1;
      const ahead = { x: fx / long, z: fz / long };
      const eye = new THREE.Vector3(duty.x, 0, duty.z);
      const at = new THREE.Vector3();
      const ray = new THREE.Raycaster();
      const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
      const mark = new THREE.Vector2();
      const go = { x: 0, z: 0 };
      const spot: LinePoint = { x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 };
      const point = { x: 0, y: 0, z: 0 };
      let yaw = duty.yaw;
      let lifted = 0;
      let clock = 0;
      const { camera } = stage;
      const usual = camera.near;

      const aim = (): void => {
        go.x = ahead.x * wish.up - ahead.z * wish.right;
        go.z = ahead.z * wish.up + ahead.x * wish.right;
        if (!wish.point) return;
        floor.constant = -ground.heightAt(duty.x, duty.z);
        ray.setFromCamera(mark.set(wish.point.x, wish.point.y), camera);
        if (!ray.ray.intersectPlane(floor, at)) return;
        const dx = at.x - duty.x;
        const dz = at.z - duty.z;
        const d = Math.hypot(dx, dz);
        // Slower for the last step, or it would dance around the finger.
        const pace = d < 0.15 ? 0 : Math.min(1, d / 0.6) / d;
        go.x = dx * pace;
        go.z = dz * pace;
      };
      const look = (dt: number): void => {
        const ease = damp(6, dt);
        eye.x = lerp(eye.x, duty.x, ease);
        eye.z = lerp(eye.z, duty.z, ease);
        eye.y = lerp(eye.y, ground.heightAt(duty.x, duty.z), ease);
        // A tall picture shows little to the sides: stand further off.
        const far = 1 + clamp((1.4 - camera.aspect) * 0.5, 0, 0.5);
        camera.position.set(eye.x - ahead.x * BACK * far, eye.y + UP * far, eye.z - ahead.z * BACK * far);
        camera.lookAt(eye.x + ahead.x * AHEAD, eye.y + 0.4, eye.z + ahead.z * AHEAD);
        const near = Math.hypot(BACK, UP) * far * CLEAR;
        if (camera.fov !== FOV || camera.near !== near) {
          camera.fov = FOV;
          camera.near = near;
          camera.updateProjectionMatrix();
        }
      };

      out.scene = {
        session,
        duty,
        project: (p, above) => {
          at.set(p.x, p.y + above, p.z).applyMatrix4(camera.matrixWorldInverse);
          const front = at.z < 0;
          at.applyMatrix4(camera.projectionMatrix);
          return { x: front ? at.x : -at.x, y: front ? at.y : -1, ahead: front };
        },
      };
      rig.override = true;
      return {
        // The marshal is part of the race: moves with it, step by step.
        afterStep: (dt) => duty.step(dt, session.phase === 'racing' || session.phase === 'finished' ? go.x : 0, session.phase === 'racing' || session.phase === 'finished' ? go.z : 0),
        update: ({ dt }) => {
          rig.override = true;
          clock += dt;
          aim();
          const turn = Math.atan2(Math.sin(duty.yaw - yaw), Math.cos(duty.yaw - yaw));
          yaw += turn * damp(14, dt);
          figure.pose(duty.pose, duty.phase);
          figure.group.position.set(duty.x, ground.heightAt(duty.x, duty.z), duty.z);
          figure.group.rotation.y = yaw;
          const { holding } = duty;
          lifted = holding === null ? 0 : lerp(lifted, 1, damp(11, dt));
          ring.visible = holding !== null;
          if (holding !== null) {
            const c = session.competitors[holding];
            const pose = cars.poses[holding];
            const model = cars.models[holding];
            if (c && pose && model) {
              const { x, y, z } = figure.group.position;
              const up = lerp(0.1, figure.hands.up, lifted) - c.car.params.hull.floor;
              pose.position.x = x + Math.sin(yaw) * figure.hands.ahead;
              pose.position.y = y + up;
              pose.position.z = z + Math.cos(yaw) * figure.hands.ahead;
              model.update(c.car, pose, 0);
            }
            session.spotOf(holding, spot);
            ring.position.set(spot.x, spot.y + 0.03, spot.z);
            ring.scale.setScalar(1 + 0.07 * Math.sin(clock * 7));
          }
          look(dt);
          point.x = duty.x;
          point.y = figure.group.position.y;
          point.z = duty.z;
          stage.focus(point);
          camera.updateMatrixWorld();
        },
        dispose: () => {
          rig.override = false;
          camera.near = usual;
          camera.updateProjectionMatrix();
          duty.dispose();
          figure.dispose();
          ring.removeFromParent();
          ring.geometry.dispose();
          ring.material.dispose();
          out.scene = null;
        },
      };
    },
  });
  return out;
};
