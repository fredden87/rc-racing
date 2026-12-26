import type { PowertrainState } from '@/features/powertrain';
import type { Pose, Vehicle, WheelState } from '@/features/vehicle-dynamics';
import type { Ground, Vec3 } from '@/shared';
import { copy3, copyQuat, rotate, set3, vec3, yawOf } from '@/shared';
import type { CarSample } from './recorder';

/** Writes what the recorder keeps of a live car into `out`. */
export const capture = (car: Vehicle, place: number, out: CarSample): void => {
  copy3(out.position, car.position);
  copyQuat(out.rotation, car.rotation);
  copy3(out.velocity, car.velocity);
  copy3(out.angularVelocity, car.angularVelocity);
  for (let i = 0; i < 4; i++) {
    const w = car.wheels[i];
    const o = out.wheels[i];
    if (!w || !o) continue;
    o.compression = w.compression;
    o.steer = w.steer;
    o.bend = w.bend;
    o.angle = w.angle;
    o.omega = w.omega;
    o.load = w.load;
    o.slip = w.slip;
    o.slideSpeed = w.slideSpeed;
    o.surface = w.surface;
    o.grounded = w.grounded;
  }
  const s = car.powertrain.state;
  out.rpm = s.rpm;
  out.throttle = s.throttle;
  out.load = s.load;
  out.clutch = s.clutch;
  out.gear = s.gear;
  out.temperature = s.temperature;
  out.energy = s.energy;
  out.running = s.running;
  out.steerInput = car.input.steer;
  out.throttleInput = car.input.throttle;
  out.brakeInput = car.input.brake;
  out.airTime = car.airTime;
  out.place = place;
};

/** A car that only does what the recording says, with everything a car model or a sound reads. */
export interface PlaybackCar {
  readonly vehicle: Vehicle;
  /** Shows the sample. Wheel contact points are put back on the ground. */
  apply(sample: CarSample): void;
}

export const createPlaybackCar = (live: Vehicle, ground: Ground): PlaybackCar => {
  const state: PowertrainState = { ...live.powertrain.state };
  const position = vec3();
  const rotation = { x: 0, y: 0, z: 0, w: 1 };
  const velocity = vec3();
  const angularVelocity = vec3();
  const input = { steer: 0, throttle: 0, brake: 0 };
  const makeWheel = (w: WheelState): WheelState => ({
    mount: vec3(w.mount.x, w.mount.y, w.mount.z),
    radius: w.radius,
    front: w.front,
    compression: w.compression,
    steer: 0,
    omega: 0,
    angle: 0,
    grounded: false,
    bend: 0,
    load: 0,
    slip: 0,
    slideSpeed: 0,
    surface: w.surface,
    contact: vec3(),
  });
  const [a, b, c, d] = live.wheels;
  const wheels = [makeWheel(a), makeWheel(b), makeWheel(c), makeWheel(d)] as const;
  const r: Vec3 = vec3();
  const axis: Vec3 = vec3();
  let airTime = 0;

  const vehicle: Vehicle = {
    params: live.params,
    powertrain: {
      state,
      fuelMass: () => 0,
      step: () => undefined,
      addEnergy: () => undefined,
      cool: () => undefined,
      start: () => undefined,
      startWarm: () => undefined,
    },
    input,
    assists: { ...live.assists },
    position,
    rotation,
    velocity,
    angularVelocity,
    wheels,
    get forwardSpeed() {
      rotate(axis, rotation, set3(axis, 0, 0, 1));
      return velocity.x * axis.x + velocity.y * axis.y + velocity.z * axis.z;
    },
    get speed() {
      return Math.hypot(velocity.x, velocity.y, velocity.z);
    },
    get yaw() {
      return yawOf(rotation);
    },
    get airTime() {
      return airTime;
    },
    get upright() {
      return 1 - 2 * (rotation.x * rotation.x + rotation.z * rotation.z);
    },
    held: false,
    onContact: null,
    step: () => undefined,
    place: () => undefined,
    readPose: (_alpha: number, out: Pose) => {
      copy3(out.position, position);
      copyQuat(out.rotation, rotation);
    },
  };

  return {
    vehicle,
    apply: (s) => {
      copy3(position, s.position);
      copyQuat(rotation, s.rotation);
      copy3(velocity, s.velocity);
      copy3(angularVelocity, s.angularVelocity);
      airTime = s.airTime;
      input.steer = s.steerInput;
      input.throttle = s.throttleInput;
      input.brake = s.brakeInput;
      state.rpm = s.rpm;
      state.throttle = s.throttle;
      state.load = s.load;
      state.clutch = s.clutch;
      state.gear = s.gear;
      state.temperature = s.temperature;
      state.energy = s.energy;
      state.running = s.running;
      for (let i = 0; i < 4; i++) {
        const w = wheels[i] as WheelState;
        const o = s.wheels[i];
        if (!o) continue;
        w.compression = o.compression;
        w.steer = o.steer;
        w.bend = o.bend;
        w.angle = o.angle;
        w.omega = o.omega;
        w.load = o.load;
        w.slip = o.slip;
        w.slideSpeed = o.slideSpeed;
        w.surface = o.surface;
        w.grounded = o.grounded;
        // The same point the physics uses: the axle, moved down by the radius along the body's up axis.
        rotate(r, rotation, set3(r, w.mount.x, w.mount.y + w.compression - w.radius, w.mount.z));
        const x = position.x + r.x;
        const z = position.z + r.z;
        set3(w.contact, x, ground.heightAt(x, z), z);
      }
    },
  };
};
