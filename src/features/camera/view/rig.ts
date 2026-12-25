import * as THREE from 'three';
import type { SliceContext, Vec3 } from '@/shared';
import { clamp, damp, defineService, lerp, wrapAngle } from '@/shared';
import type { View } from '@/shared/render';
import { StageService } from '@/shared/render';
import { ActionPressed, PlayerInputService } from '@/features/input';
import type { Hands } from '@/features/input';
import type { Competitor } from '@/features/race';
import { CarContact, CarModelsService, SessionLayers } from '@/features/race';
import { standEyes } from '@/features/tracks';
import { courseOf, inTrick } from '@/features/vehicle-dynamics';
import { gazeInto, lensFor } from '../gaze';
import { stayInside, tallWalls } from '../walls';
import { createOnBoard, ONBOARD_FOV } from './onboard';
import { registerQuality } from './quality';

export type CameraMode = 'chase' | 'low' | 'onboard' | 'stand';
const MODES: readonly CameraMode[] = ['chase', 'low', 'onboard', 'stand'];

export interface CameraRig {
  /** While set, the rig leaves the camera alone (replay, garage). */
  override: boolean;
  /** Where the picture is sharp while overridden. Null for the car itself. */
  sharp: Readonly<Vec3> | null;
  /** Competitor to follow. Null follows the player, or the leader when nobody plays. */
  target: number | null;
}
export const CameraRigService = defineService<CameraRig>('camera.rig');

/** Arm length, height, look-ahead and lens of the two chase cameras. */
const CHASE = {
  chase: { back: 1.02, up: 0.46, ahead: 0.75, aim: 0.1, fov: 58 },
  low: { back: 0.66, up: 0.2, ahead: 0.7, aim: 0.09, fov: 66 },
} as const;

export const registerCamera = (ctx: SliceContext): void => {
  const rig: CameraRig = { override: false, sharp: null, target: null };
  ctx.services.provide(CameraRigService, rig);
  ctx.settings.add({
    id: 'camera.mode', kind: 'choice', group: 'Driving', label: 'Camera', initial: 'chase',
    options: [{ value: 'chase', label: 'Chase' }, { value: 'low', label: 'Low chase' }, { value: 'onboard', label: 'On board' }, { value: 'stand', label: "Drivers' stand" }],
  });
  ctx.settings.add({ id: 'camera.gaze', kind: 'slider', group: 'Driving', label: 'Look into bends', hint: 'How far the chase cameras turn to where the track goes', min: 0, max: 1, step: 0.05, initial: 0.7 });
  ctx.settings.add({ id: 'camera.shake', kind: 'slider', group: 'Graphics', label: 'Camera shake', min: 0, max: 1, step: 0.05, initial: 0.6 });
  registerQuality(ctx);
  ctx.settings.add({ id: 'camera.dof', kind: 'toggle', group: 'Graphics', label: 'Depth of field', hint: 'Medium and high quality', initial: true });
  ctx.settings.add({ id: 'camera.blur', kind: 'toggle', group: 'Graphics', label: 'Motion blur', hint: 'Medium and high quality', initial: true });
  const stage = ctx.services.get(StageService);
  const apply = (id: string): void => {
    if (id === 'camera.dof') stage.setDepthOfField(ctx.settings.toggle(id));
    if (id === 'camera.blur') stage.setMotionBlur(ctx.settings.toggle(id));
    if (id === 'camera.mode') {
      stage.cut();
      stage.guest.cut();
    }
  };
  ctx.settings.onChange(apply);
  apply('camera.dof');
  apply('camera.blur');
  ctx.bus.on(ActionPressed, (a) => {
    if (a !== 'camera') return;
    const i = MODES.indexOf(ctx.settings.choice('camera.mode') as CameraMode);
    ctx.settings.set('camera.mode', MODES[(i + 1) % MODES.length] ?? 'chase');
  });

  ctx.services.get(SessionLayers).add({
    id: 'camera',
    order: 10,
    create: (session) => {
      const cars = ctx.services.get(CarModelsService);
      const input = ctx.services.get(PlayerInputService);
      const stand = standEyes(session.track);
      const { player, guest } = session;
      const walls = tallWalls(session.track.barriers.all, session.track.ground);

      /** The camera behind one car: whatever `who` names, seen by the driver whose hands these are. */
      const createFollower = (view: View, driver: Competitor | null, hands: Hands, who: () => number) => {
        const cam = view.camera;
        const eye = new THREE.Vector3();
        const aim = new THREE.Vector3();
        const want = new THREE.Vector3();
        const mast = createOnBoard();
        let heading = 0;
        let gaze = 0;
        let room = 0;
        let height = 0;
        let fov = 58;
        let shake = 0;
        let clock = 0;
        let fresh = true;
        let lastMode = '';
        /** The car without its aerial, which would stand right in front of a camera on the roof. */
        let bare: number | null = null;
        const strip = (index: number | null): void => {
          if (index === bare) return;
          if (bare !== null) cars.models[bare]?.showAerial(true);
          if (index !== null) cars.models[index]?.showAerial(false);
          bare = index;
        };
        const off = ctx.bus.on(CarContact, (e) => {
          if (e.index === who()) shake = Math.min(1, shake + e.speed * (e.kind === 'landing' ? 0.05 : 0.09));
        });
        return {
          update: (dt: number): void => {
            const pose = cars.poses[who()];
            const c = session.competitors[who()];
            if (!pose || !c) return;
            view.focus((rig.override && rig.sharp) || pose.position);
            strip(!rig.override && ctx.settings.choice('camera.mode') === 'onboard' ? who() : null);
            if (rig.override) {
              fresh = true;
              return;
            }
            clock += dt;
            const mode = ctx.settings.choice('camera.mode') as CameraMode;
            if (mode !== lastMode) fresh = true;
            lastMode = mode;
            const { car } = c;
            const p = pose.position;
            shake *= 1 - damp(6, dt);
            if (mode === 'onboard') {
              const back = hands.lookingBack && c === driver;
              mast.update(dt, pose, { course: courseOf(car), hull: c.spec.chassis.hull, trick: inTrick(car), back, fresh }, session.track.ground.heightAt);
              view.focus(mast.sharp);
              eye.copy(mast.eye);
              fov = lerp(fov, lensFor(ONBOARD_FOV, cam.aspect) + clamp(car.speed / 18, 0, 1) * 8, fresh ? 1 : damp(4, dt));
            } else if (mode === 'stand') {
              if (fresh) aim.set(p.x, p.y, p.z);
              // The operator's eyes lead the car a little and never quite keep up.
              aim.lerp(want.set(p.x + car.velocity.x * 0.12, p.y, p.z + car.velocity.z * 0.12), damp(9, dt));
              eye.set(stand.x, stand.y, stand.z);
              fov = clamp((2 * Math.atan(1.9 / eye.distanceTo(aim)) * 180) / Math.PI, 5, 42);
            } else {
              const k = CHASE[mode];
              const moving = Math.hypot(car.velocity.x, car.velocity.z);
              const travel = moving > 1 && car.forwardSpeed > 0 ? Math.atan2(car.velocity.x, car.velocity.z) : car.yaw;
              const show = inTrick(car);
              const course = courseOf(car);
              const mix = clamp((moving - 1) / 4, 0, 0.55);
              const face = course + (show ? 0 : wrapAngle(travel - course) * mix) + (hands.lookingBack && c === driver ? Math.PI : 0);
              if (fresh) {
                heading = face;
                height = p.y;
                gaze = 0;
                room = 0;
              }
              heading += wrapAngle(face - heading) * (hands.lookingBack ? 1 : damp(8.5, dt));
              // Slow on the way up so jumps read as jumps.
              height = lerp(height, p.y, damp(p.y > height && !show ? 5 : 9, dt));
              // A step back for a trick, so that all of it is in the picture.
              room += ((show ? 0.35 : 0) - room) * damp(show ? 5 : 2.5, dt);
              const speed = clamp(moving / 18, 0, 1);
              // A narrow picture shows little to the sides: stand further back as well.
              const narrow = clamp((1 - cam.aspect) * 0.8, 0, 0.4);
              // On a drag strip the other lane belongs in the picture: from further back, and from nearer the middle.
              const wide = session.drag ? 0.45 : 0;
              const aside = session.drag ? -c.offset * 0.7 : 0;
              const back = k.back * (1 + speed * 0.12 + narrow + room + wide);
              const sx = Math.sin(heading);
              const sz = Math.cos(heading);
              eye.set(p.x - sx * back + sz * aside, height + k.up * (1 + narrow), p.z - sz * back - sx * aside);
              const ground = session.track.ground.heightAt(eye.x, eye.z) + 0.1;
              eye.y = Math.max(eye.y, ground);
              const cornered = stayInside(walls, p, eye);
              const free = hands.lookingBack || c.wrongWay || c.pit.inLane || session.phase === 'countdown';
              const bend = free ? 0 : gazeInto(session.track, p, c.s, moving, heading) * ctx.settings.number('camera.gaze');
              gaze += (bend - gaze) * damp(3.2, dt);
              // Only the eyes turn, about the camera: the car keeps its place on the road.
              const reach = back + k.ahead;
              aim.set(eye.x + Math.sin(heading + gaze) * reach, lerp(height, p.y, 0.5) + k.aim, eye.z + Math.cos(heading + gaze) * reach);
              // Back against a fence it stands right over the car, and has to look down to see it.
              if (cornered > 0) aim.lerp(want.set(p.x, p.y + k.aim, p.z), Math.min(1, cornered * 1.1));
              fov = lerp(fov, lensFor(k.fov, cam.aspect) + speed * 12 * (1 - narrow * 2), fresh ? 1 : damp(4, dt));
            }
            const s = shake * ctx.settings.number('camera.shake') * (mode === 'onboard' ? 0.006 : 0.02);
            cam.position.copy(eye);
            cam.position.x += Math.sin(clock * 61) * s;
            cam.position.y += Math.sin(clock * 73 + 1) * s;
            if (mode === 'onboard') cam.quaternion.copy(mast.turn);
            else cam.lookAt(aim);
            if (Math.abs(cam.fov - fov) > 0.01) {
              cam.fov = fov;
              cam.updateProjectionMatrix();
            }
            if (fresh) view.cut();
            fresh = false;
          },
          dispose: off,
        };
      };

      const leader = (): number => session.competitors.find((c) => c.place === 1)?.index ?? 0;
      const main = createFollower(stage, player, input.own, () => rig.target ?? player?.index ?? leader());
      const second = guest && createFollower(stage.guest, guest, input.guest, () => guest.index);
      return {
        update: ({ dt }) => {
          // A replay has the window to itself.
          stage.setSplit(second !== null && !rig.override);
          main.update(dt);
          second?.update(dt);
        },
        dispose: () => {
          main.dispose();
          second?.dispose();
          stage.setSplit(false);
        },
      };
    },
  });
};
