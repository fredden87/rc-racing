import { set3, vec3 } from '@/shared';
import type { Stage } from '@/shared/render';
import type { CameraRig } from '@/features/camera';
import type { CarModels, Session } from '@/features/race';
import { createReplayCamera } from '@/features/replay';
import type { LinePoint } from '@/features/tracks';
import type { LiveShot, OnAir } from '../broadcast';
import { nextShot } from '../broadcast';

/** Shows a running race like a broadcast. */
export interface Broadcaster {
  /** Once per frame. `onAir` names the cars worth showing, asked at every cut; the picture is turned so that they sit clear of a panel. */
  update(dt: number, onAir: () => readonly OnAir[], covered?: { readonly left: number; readonly bottom: number }): void;
  /** Forgets the shot, so that the next picture starts with a cut. */
  rest(): void;
  dispose(): void;
}

export const onAirOf = ({ competitors, player }: Session): OnAir[] => competitors.filter((c) => c.out === null || c === player).map((c) => ({ index: c.index, s: c.s, progress: c.progress, speed: c.car.speed }));

export const createBroadcaster = (session: Session, stage: Stage, rig: CameraRig, cars: CarModels): Broadcaster => {
  const { track } = session;
  const director = createReplayCamera(track, stage.camera);
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const anchor = { position: vec3() };
  const point: LinePoint = { x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 };
  let shot: LiveShot | null = null;
  let shots = 0;
  let elapsed = 0;
  /** Moves the camera to where the next thing is about to happen. */
  const cut = (onAir: readonly OnAir[]): void => {
    // Whoever wants less motion gets the view from the drivers' stand and no cuts.
    shot = calm ? { kind: 'stand', car: onAir[0]?.index ?? 0, hold: Infinity, ahead: 0 } : nextShot(shots, shot?.kind ?? null, onAir, track);
    track.center.at((session.competitors[shot.car]?.s ?? 0) + shot.ahead, point);
    set3(anchor.position, point.x, point.y, point.z);
    director.cut(shot.kind, anchor, shots);
    shots++;
    elapsed = 0;
  };
  const aerials = (without: number | null): void => cars.models.forEach((m, i) => m.showAerial(i !== without));

  return {
    update: (dt, onAir, covered) => {
      rig.override = true;
      elapsed += dt;
      // Nobody wants to ride along in the hands of a marshal.
      const beached = shot?.kind === 'onboard' && (session.competitors[shot.car]?.resetting ?? 0) > 0;
      const fresh = !shot || beached || elapsed > shot.hold || (elapsed > 1.5 && director.lost());
      if (fresh) cut(onAir());
      if (!shot) return;
      const { kind, car } = shot;
      const pose = cars.poses[car];
      const vehicle = session.competitors[car]?.car;
      if (!pose || !vehicle) return;
      rig.target = car;
      if (kind === 'onboard') director.ride(dt, pose, vehicle);
      else director.frame(dt, pose.position, vehicle.velocity, elapsed);
      rig.sharp = director.sharp;
      aerials(kind === 'onboard' ? car : null);
      if (covered) {
        // Turn off target so that the cars sit in the middle of the part the panel leaves free.
        const { camera } = stage;
        const half = Math.tan((camera.fov * Math.PI) / 360);
        camera.rotateY(Math.atan(half * camera.aspect * covered.left));
        camera.rotateX(-Math.atan(half * covered.bottom));
      }
      if (fresh) stage.cut();
    },
    rest: () => {
      if (!shot) return;
      shot = null;
      rig.sharp = null;
      rig.target = null;
      aerials(null);
    },
    dispose: () => {
      rig.override = false;
      rig.sharp = null;
      rig.target = null;
    },
  };
};
