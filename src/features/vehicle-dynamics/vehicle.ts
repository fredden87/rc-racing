import type { BarrierField, Ground, GroundHit, Quat, Vec3 } from '@/shared';
import {
  addScaled,
  clamp,
  clamp01,
  copy3,
  copyQuat,
  cross,
  damp,
  dot,
  integrateQuat,
  quat,
  quatFromYawUp,
  rotate,
  set3,
  unrotate,
  vec3,
  yawOf,
} from '@/shared';
import type { Powertrain, PowertrainOutput } from '@/features/powertrain';
import { surfaceAt } from '@/features/surfaces';
import type { Assists, DriveInput, Vehicle, VehicleParams, WheelState } from './types';

const GRAVITY = 9.81;
/** Below this speed slip is measured against a constant, which keeps standing cars calm. */
const SLIP_FLOOR = 1;
const PEAK_LONG = 0.13;
/** How fast a freestyle car turns over with the trigger held, rad/s. */
const FLIP_RATE = 9;
/** Slip angle the steering help allows the front tyres, over the one at which they peak: more lock than that only scrubs speed. */
const FRONT_REACH = 1.2;
/** Part of that lock taken away flat out, where a thumb is always late. It costs next to no grip, but the car weaves less. */
const FAST_EASE = 0.3;
/** How firmly stability control holds the car to the turn the wheel asks for, 1/s. Soft, a car with this much grip sways across the track. */
const YAW_HOLD = 60;
/** At speed the help lets that much of it in at once and the rest while the wheel is held, over so many seconds: a tap corrects, a hold turns. */
const TAP = 0.25;
const TAP_TIME = 0.45;
/** Share of the tyre's hold the anti-lock brakes use. The rest keeps the wheels turning over bumps. */
const ANTI_LOCK = 0.92;
/** Part of it that is there for braking however hard the car corners. */
const TRAIL_BRAKE = 0.35;
/** How firmly the stability help lines a flying car up with its course, 1/s2, and how it settles there, 1/s. */
const NOSE_HOME = 140;
const NOSE_CALM = 20;
/** A car on its front wheels alone: from this far nose down (sine) the stability help catches it, 1/s2, and stops the turn, 1/s. */
const TIPPING = 0.15;
const CATCH_NOSE = 200;
const CATCH_CALM = 60;
/** Bouncing along on two wheels or fewer: from this much tilt (sine) it levels the car like one in the air. No berm is this steep. */
const TILTED = 0.3;
const LEVEL_ROLL = 170;
const LEVEL_CALM = 20;

interface Body {
  readonly position: Vec3;
  readonly rotation: Quat;
  readonly velocity: Vec3;
  readonly angularVelocity: Vec3;
}

export interface VehicleBody extends Vehicle {
  /** Applies an impulse at an offset from the CG, world axes. */
  applyImpulse(offset: Readonly<Vec3>, impulse: Readonly<Vec3>): void;
  /** Inverse effective mass at an offset along a unit direction. */
  inverseMassAt(offset: Readonly<Vec3>, dir: Readonly<Vec3>): number;
  velocityAt(offset: Readonly<Vec3>, out: Vec3): Vec3;
}

/** A tyre rolls over an edge up to this share of its radius; anything taller stops it, however high the belly rides. */
const CLIMB = 0.55;
/** Nylon and polycarbonate slide easily over dirt and carpet. */
const HULL_FRICTION = 0.25;

export const createVehicle = (
  params: VehicleParams,
  powertrain: Powertrain,
  ground: Ground,
  barriers: BarrierField,
): VehicleBody => {
  const p = params;
  const sus = p.suspension;
  const body: Body = { position: vec3(), rotation: quat(), velocity: vec3(), angularVelocity: vec3() };
  const { position, rotation, velocity, angularVelocity } = body;
  const prevPosition = vec3();
  const prevRotation = quat();
  const input: DriveInput = { steer: 0, throttle: 0, brake: 0 };
  const assists: Assists = { steering: 0.5, stability: 0.5 };

  const ix = p.mass * p.gyration.x ** 2;
  const iy = p.mass * p.gyration.y ** 2;
  const iz = p.mass * p.gyration.z ** 2;

  const makeWheel = (front: boolean, left: boolean): WheelState => {
    const share = front ? p.weightFront : 1 - p.weightFront;
    const radius = front ? p.wheelRadiusFront : p.wheelRadiusRear;
    const sag = (p.mass * GRAVITY * share * 0.5) / sus.stiffness;
    const half = (front ? p.trackFront : p.trackRear) / 2;
    return {
      mount: vec3(left ? half : -half, radius - p.cgHeight - sag, front ? p.wheelbase * (1 - p.weightFront) : -p.wheelbase * p.weightFront),
      radius,
      front,
      compression: sag,
      steer: 0,
      omega: 0,
      angle: 0,
      grounded: false,
      load: 0,
      slip: 0,
      slideSpeed: 0,
      surface: 0,
      contact: vec3(),
    };
  };
  const wheels = [makeWheel(true, true), makeWheel(true, false), makeWheel(false, true), makeWheel(false, false)] as const;

  const hullPoints: Vec3[] = [];
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      hullPoints.push(vec3(sx * p.hull.halfWidth * 0.75, p.hull.floor, sz * p.hull.halfLength));
      hullPoints.push(vec3(sx * p.hull.halfWidth * 0.95, p.hull.floor * 0.3, sz * p.hull.halfLength * 0.95));
      hullPoints.push(vec3(sx * p.hull.halfWidth * 0.6, p.hull.roof, sz * p.hull.halfLength * 0.45));
    }

  /** The lowest part of the car that an edge stops, from the CG. */
  const underside = Math.min(p.hull.floor, Math.min(p.wheelRadiusFront, p.wheelRadiusRear) * CLIMB - p.cgHeight);

  let airTime = 0;
  let steerAngle = 0;
  /** How long the wheel has been held to one side, -1..1. */
  let leaning = 0;
  let reversing = false;

  // Scratch, reused every step.
  const force = vec3();
  const torque = vec3();
  const up = vec3();
  const fwd = vec3();
  const left = vec3();
  const r = vec3();
  const v = vec3();
  const f = vec3();
  const t = vec3();
  const wf = vec3();
  const wl = vec3();
  const tmp = vec3();
  const tmp2 = vec3();
  const hit: GroundHit = { height: 0, normal: vec3(0, 1, 0), surface: 0 };
  const drive: PowertrainOutput = { torque: 0, inertia: 0 };
  const springs = [0, 0, 0, 0];

  const velocityAt = (offset: Readonly<Vec3>, out: Vec3): Vec3 => {
    cross(out, angularVelocity, offset);
    return addScaled(out, velocity, 1);
  };
  const applyInverseInertia = (o: Vec3): Vec3 => {
    unrotate(o, rotation, o);
    set3(o, o.x / ix, o.y / iy, o.z / iz);
    return rotate(o, rotation, o);
  };
  const applyImpulse = (offset: Readonly<Vec3>, impulse: Readonly<Vec3>): void => {
    addScaled(velocity, impulse, 1 / p.mass);
    cross(tmp2, offset, impulse);
    addScaled(angularVelocity, applyInverseInertia(tmp2), 1);
  };
  const inverseMassAt = (offset: Readonly<Vec3>, dir: Readonly<Vec3>): number => {
    cross(tmp2, offset, dir);
    applyInverseInertia(tmp2);
    cross(tmp2, tmp2, offset);
    return 1 / p.mass + dot(tmp2, dir);
  };
  const addForce = (offset: Readonly<Vec3>, fo: Readonly<Vec3>): void => {
    addScaled(force, fo, 1);
    cross(t, offset, fo);
    addScaled(torque, t, 1);
  };

  /** Finds how far the wheel is pushed up, reading the ground under the front, middle and back of the tyre. */
  const probe = (w: WheelState): number => {
    rotate(r, rotation, w.mount);
    const hx = position.x + r.x;
    const hz = position.z + r.z;
    const hy = position.y + r.y;
    const q = w.radius * 0.6;
    const drop = w.radius * 0.8;
    const lift = Math.max(
      ground.heightAt(hx, hz) + w.radius,
      ground.heightAt(hx + fwd.x * q, hz + fwd.z * q) + drop,
      ground.heightAt(hx - fwd.x * q, hz - fwd.z * q) + drop,
    );
    return (lift - hy) / Math.max(0.35, up.y);
  };

  const steerWheels = (dt: number, forwardSpeed: number): void => {
    const speed = Math.abs(forwardSpeed);
    const a = assists.steering;
    const wheel = clamp(input.steer, -1, 1);
    if (leaning * wheel < 0) leaning = 0;
    leaning += clamp(wheel - leaning, -dt / TAP_TIME, dt / TAP_TIME);
    let limit = p.steering.maxAngle / (1 + (0.35 + 0.65 * a) * Math.max(0, speed - 3) * 0.085);
    let target = -wheel * limit;
    if (a > 0 && forwardSpeed > 2.5 && airTime === 0) {
      // Countersteer into a slide, the way a good driver would.
      const drift = Math.atan2(dot(velocity, left), Math.max(1, forwardSpeed));
      target += clamp(drift, -0.5, 0.5) * 0.75 * a;
      limit = p.steering.maxAngle;
      target = clamp(target, -limit, limit);
      // No more lock than the front tyres can use, seen from where the front axle is really going.
      const flow = Math.atan2(dot(velocity, left) + dot(angularVelocity, up) * wheels[0].mount.z, forwardSpeed);
      // Out of a bend, or into the other one, all of it is there at once: only winding on more turn is gradual.
      const winding = wheel === 0 ? 0 : clamp01(1 - (Math.sign(wheel) * dot(angularVelocity, up)) / 0.6);
      const tap = (1 - TAP) * (1 - Math.abs(leaning)) * clamp01((speed - 4) / 4) * winding;
      const reach = FRONT_REACH * (1 - FAST_EASE * clamp01((speed - 6) / 3)) * (1 - tap) * surfaceAt(wheels[0].surface).peakSlip;
      target += (clamp(target, flow - reach, flow + reach) - target) * Math.min(1, a * 2);
      target = clamp(target, -limit, limit);
    }
    const max = p.steering.rate * dt;
    steerAngle += clamp(target - steerAngle, -max, max);
    // Mild Ackermann: the inner wheel turns further.
    const k = steerAngle * Math.abs(steerAngle) * 0.22;
    wheels[0].steer = steerAngle + k;
    wheels[1].steer = steerAngle - k;
  };

  /** Pushes one hull point out of the ground. `share` is its part when its mirror image touches too. */
  const pushHull = (hp: Vec3, depth: number, vn: number, share: number): void => {
    rotate(r, rotation, hp);
    const x = position.x + r.x;
    const z = position.z + r.z;
    ground.sample(x, z, hit);
    const n = hit.normal;
    if (vn < 0) {
      const jn = (-(vn < -0.6 ? 1.22 : 1) * share * vn) / inverseMassAt(r, n);
      set3(f, n.x * jn, n.y * jn, n.z * jn);
      applyImpulse(r, f);
      velocityAt(r, v);
      addScaled(v, n, -dot(v, n));
      const vt = Math.hypot(v.x, v.y, v.z);
      if (vt > 1e-4) {
        set3(tmp, v.x / vt, v.y / vt, v.z / vt);
        const jt = Math.min((share * vt) / inverseMassAt(r, tmp), HULL_FRICTION * jn);
        set3(f, -tmp.x * jt, -tmp.y * jt, -tmp.z * jt);
        applyImpulse(r, f);
      }
      if (vn < -0.8 && self.onContact) {
        set3(tmp, x, hit.height, z);
        self.onContact('ground', -vn, tmp);
      }
    }
    addScaled(position, n, Math.min(depth * n.y, 0.05) * 0.3 * share);
  };

  const depthAt = (hp: Vec3): number => {
    rotate(r, rotation, hp);
    return ground.heightAt(position.x + r.x, position.z + r.z) - (position.y + r.y);
  };
  const closingAt = (hp: Vec3): number => {
    rotate(r, rotation, hp);
    ground.sample(position.x + r.x, position.z + r.z, hit);
    velocityAt(r, v);
    return dot(v, hit.normal);
  };

  // Left and right corners are judged on the same velocity: one after the other, a straight nose
  // landing would load the first corner alone and spin the car.
  const collideHull = (): void => {
    const pairs = hullPoints.length / 2;
    for (let i = 0; i < pairs; i++) {
      const a = hullPoints[i] as Vec3;
      const b = hullPoints[i + pairs] as Vec3;
      const da = depthAt(a);
      const db = depthAt(b);
      if (da <= 0 && db <= 0) continue;
      const share = da > 0 && db > 0 ? 0.6 : 1;
      const va = da > 0 ? closingAt(a) : 0;
      const vb = db > 0 ? closingAt(b) : 0;
      if (da > 0) pushHull(a, da, va, share);
      if (db > 0) pushHull(b, db, vb, share);
    }
  };

  const collideBarriers = (): void => {
    const near = barriers.near(position.x, position.z);
    if (near.length === 0) return;
    const rad = p.hull.halfWidth;
    const reach = p.hull.halfLength - rad;
    for (let k = -1; k <= 1; k++) {
      const cx = position.x + fwd.x * reach * k;
      const cz = position.z + fwd.z * reach * k;
      const bottom = position.y + fwd.y * reach * k + underside;
      for (const b of near) {
        if (bottom > b.top) continue;
        const ex = b.bx - b.ax;
        const ez = b.bz - b.az;
        const s = clamp01(((cx - b.ax) * ex + (cz - b.az) * ez) / (ex * ex + ez * ez));
        const dx = cx - (b.ax + ex * s);
        const dz = cz - (b.az + ez * s);
        const d = Math.hypot(dx, dz);
        if (d >= rad || d < 1e-6) continue;
        const nx = dx / d;
        const nz = dz / d;
        position.x += nx * (rad - d);
        position.z += nz * (rad - d);
        // Contact at CG height, so walls push and turn the car but never trip it over.
        set3(r, fwd.x * reach * k - nx * rad, 0, fwd.z * reach * k - nz * rad);
        velocityAt(r, v);
        const vn = v.x * nx + v.z * nz;
        if (vn >= 0) continue;
        set3(tmp, nx, 0, nz);
        const j = (-1.25 * vn) / inverseMassAt(r, tmp);
        const vt = v.x * -nz + v.z * nx;
        const jt = clamp(-vt * p.mass * 0.3, -0.12 * j, 0.12 * j);
        set3(f, nx * j - nz * jt, 0, nz * j + nx * jt);
        applyImpulse(r, f);
        if (vn < -0.5 && self.onContact) {
          set3(tmp, position.x + r.x, position.y, position.z + r.z);
          self.onContact('wall', -vn, tmp);
        }
      }
    }
  };

  const step = (dt: number): void => {
    copy3(prevPosition, position);
    copyQuat(prevRotation, rotation);
    rotate(up, rotation, set3(tmp, 0, 1, 0));
    rotate(fwd, rotation, set3(tmp, 0, 0, 1));
    rotate(left, rotation, set3(tmp, 1, 0, 0));
    const forwardSpeed = dot(velocity, fwd);
    const fuel = powertrain.fuelMass();

    // Trigger logic: brake to a stop, then hold for reverse.
    let throttle = clamp01(input.throttle);
    let brake = clamp01(input.brake);
    if (brake > 0.05 && throttle < 0.05) {
      if (Math.abs(forwardSpeed) < 0.35 && airTime === 0) reversing = true;
    } else reversing = false;
    if (reversing && forwardSpeed < 0.6 && airTime === 0) {
      throttle = -brake * clamp01(1.4 + forwardSpeed * 0.35);
      brake = 0;
    }

    // Nor does a car on its front wheels alone keep its brakes on: that would throw it over its nose.
    if (assists.stability > 0 && fwd.y < -TIPPING && wheels[0].grounded && !wheels[2].grounded && !wheels[3].grounded) brake *= 1 - Math.min(1, assists.stability * 2);

    steerWheels(dt, forwardSpeed);
    set3(force, 0, -(p.mass + fuel) * GRAVITY, 0);
    set3(torque, 0, 0, 0);
    if (fuel > 0) {
      rotate(r, rotation, p.tank);
      cross(t, r, set3(tmp, 0, -fuel * GRAVITY, 0));
      addScaled(torque, t, 1);
    }

    // Aerodynamics: drag against the velocity, downforce along the body.
    const speed = Math.hypot(velocity.x, velocity.y, velocity.z);
    addScaled(force, velocity, -p.aero.drag * speed);
    addScaled(force, up, -p.aero.downforce * forwardSpeed * forwardSpeed);

    // Springs first: anti-roll bars need both sides of an axle.
    let touching = 0;
    for (let i = 0; i < 4; i++) {
      const w = wheels[i] as WheelState;
      const x = up.y > 0.25 ? probe(w) : 0;
      const before = w.compression;
      const next = clamp(x, 0, sus.travel);
      w.grounded = x > 0;
      if (!w.grounded) {
        // Hanging wheels drop to full travel at the speed the damper allows.
        w.compression = Math.max(0, before - 1.2 * dt);
        springs[i] = 0;
        continue;
      }
      touching++;
      w.compression = next;
      const rate = clamp((next - before) / dt, -4, 4);
      const over = Math.max(0, x - sus.travel);
      springs[i] = Math.max(0, sus.stiffness * next + (rate > 0 ? sus.bump : sus.rebound) * rate + over * sus.stiffness * 9);
    }
    for (let axle = 0; axle < 2; axle++) {
      const a = wheels[axle * 2] as WheelState;
      const b = wheels[axle * 2 + 1] as WheelState;
      if (!a.grounded && !b.grounded) continue;
      const bar = (a.compression - b.compression) * (axle === 0 ? sus.antiRollFront : sus.antiRollRear);
      if (a.grounded) springs[axle * 2] = Math.max(0, (springs[axle * 2] ?? 0) + bar);
      if (b.grounded) springs[axle * 2 + 1] = Math.max(0, (springs[axle * 2 + 1] ?? 0) - bar);
    }

    // Traction control eases the trigger when driven tyres spin up.
    if (assists.stability > 0 && throttle > 0) {
      let worst = 0;
      // Only wheelspin counts: a car sliding sideways through a corner keeps its power.
      const pace = Math.max(SLIP_FLOOR, Math.abs(forwardSpeed));
      for (const w of wheels)
        if (w.grounded && (!w.front || p.drive.front > 0)) worst = Math.max(worst, (w.omega * w.radius - forwardSpeed) / pace / PEAK_LONG);
      throttle *= 1 - Math.min(0.92, assists.stability * 1.3) * clamp01((worst - 0.9) * 0.9);
    }

    const awd = p.drive.front > 0;
    const drivenSpeed = awd
      ? (wheels[0].omega + wheels[1].omega + wheels[2].omega + wheels[3].omega) / 4
      : (wheels[2].omega + wheels[3].omega) / 2;
    powertrain.step(dt, throttle, brake, drivenSpeed, drive);
    const motorInertia = drive.inertia / (awd ? 4 : 2);

    for (let i = 0; i < 4; i++) {
      const w = wheels[i] as WheelState;
      const axleShare = w.front ? p.drive.front : 1 - p.drive.front;
      const inertia = p.wheelInertia + (axleShare > 0 ? motorInertia : 0);
      const driveTorque = drive.torque * axleShare * 0.5;
      let brakeTorque = brake * p.brakes.torque * (w.front ? p.brakes.front : 1 - p.brakes.front) * 0.5;
      let stiffness = 0;
      let vLong = 0;
      if (w.grounded) {
        rotate(r, rotation, w.mount);
        addScaled(r, up, w.compression - w.radius);
        ground.sample(position.x + r.x, position.z + r.z, hit);
        const n = hit.normal;
        set3(w.contact, position.x + r.x, hit.height, position.z + r.z);
        w.surface = hit.surface;
        const surf = surfaceAt(hit.surface);
        const load = Math.min(springs[i] ?? 0, p.mass * GRAVITY * 5);
        w.load = load;

        // Wheel heading projected onto the ground.
        const cs = Math.cos(w.steer);
        const sn = Math.sin(w.steer);
        set3(wf, fwd.x * cs + left.x * sn, fwd.y * cs + left.y * sn, fwd.z * cs + left.z * sn);
        addScaled(wf, n, -dot(wf, n));
        const wfl = Math.hypot(wf.x, wf.y, wf.z) || 1;
        set3(wf, wf.x / wfl, wf.y / wfl, wf.z / wfl);
        cross(wl, n, wf);

        velocityAt(r, v);
        vLong = dot(v, wf);
        const vLat = dot(v, wl);
        const ref = Math.max(SLIP_FLOOR, Math.abs(vLong));
        const sx = (w.omega * w.radius - vLong) / ref / PEAK_LONG;
        const sy = Math.atan(vLat / ref) / surf.peakSlip;
        const s = Math.hypot(sx, sy);
        const shape = s < 1 ? s * (2 - s) : surf.slide + (1 - surf.slide) / (1 + 0.6 * (s - 1) * (s - 1));
        const perSlip = s > 1e-4 ? shape / s : 2;
        // Tyres gain grip slower than load, which is why weight transfer matters.
        const nominal = p.mass * GRAVITY * 0.25;
        const mu =
          surf.grip *
          (p.tires.table[hit.surface] ?? 1) *
          (w.front ? p.tires.front : p.tires.rear) *
          clamp(1.06 - 0.06 * (load / nominal), 0.72, 1.06);
        w.slip = s;
        w.slideSpeed = Math.hypot(w.omega * w.radius - vLong, vLat);
        stiffness = (mu * load * perSlip) / (PEAK_LONG * ref);
        if (brake > 0 && assists.stability > 0) {
          // Anti-lock: cornering has first call on the grip, so a car on the brakes still steers and keeps its tail behind it.
          const spare = Math.max(TRAIL_BRAKE, Math.sqrt(Math.max(0, 1 - sy * sy)));
          const hold = ANTI_LOCK * mu * load * w.radius * spare * clamp01(2 - Math.abs(sx));
          // The motor's own drag brakes the wheel too.
          const most = Math.max(0, hold + Math.min(0, driveTorque));
          if (brakeTorque > most) brakeTorque += (most - brakeTorque) * Math.min(1, assists.stability * 2);
        }
        brakeTorque += surf.rolling * load * w.radius;

        // Normal force at the contact, side force raised to the roll centre.
        set3(f, n.x * load, n.y * load, n.z * load);
        addForce(r, f);
        const fy = -mu * load * perSlip * sy;
        set3(f, wl.x * fy, wl.y * fy, wl.z * fy);
        copy3(tmp, r);
        addScaled(tmp, up, p.cgHeight * sus.rollCenter);
        addForce(tmp, f);
      } else {
        w.load = 0;
        w.slip = 0;
        w.slideSpeed = 0;
        brakeTorque += 0.0015;
      }
      // Implicit in wheel speed, so light wheels on grippy ground stay stable.
      const inertiaEff = inertia + dt * w.radius * w.radius * stiffness;
      let omega = (inertia * w.omega + dt * (driveTorque + w.radius * stiffness * vLong)) / inertiaEff;
      const slow = (brakeTorque * dt) / inertiaEff;
      omega = Math.abs(omega) <= slow ? 0 : omega - Math.sign(omega) * slow;
      w.omega = clamp(omega, -900, 900);
      w.angle = (w.angle + w.omega * dt) % (Math.PI * 2);
      if (w.grounded) {
        const fx = clamp(stiffness * (w.omega * w.radius - vLong), -w.load * 2.2, w.load * 2.2);
        set3(f, wf.x * fx, wf.y * fx, wf.z * fx);
        copy3(tmp, r);
        // Anti-squat geometry carries part of the pitch moment.
        addScaled(tmp, up, p.cgHeight * 0.3);
        addForce(tmp, f);
      }
    }

    // Differentials pull wheel speeds together.
    const couple = (a: WheelState, b: WheelState, rate: number): void => {
      const k = damp(rate, dt) * 0.5 * (b.omega - a.omega);
      a.omega += k;
      b.omega -= k;
    };
    const lock = 90 * p.drive.lock;
    couple(wheels[2], wheels[3], lock);
    if (awd) {
      couple(wheels[0], wheels[1], lock);
      couple(wheels[0], wheels[2], 60);
      couple(wheels[1], wheels[3], 60);
    }

    if (touching === 0) {
      airTime += dt;
      reversing = false;
      if (assists.tricks) trickControl(throttle, brake);
      else if (up.y > -0.2) flyControl(throttle, brake);
    } else {
      if (airTime > 0.18 && self.onContact) self.onContact('landing', Math.max(0, -velocity.y), wheels[2].contact);
      airTime = 0;
      if (assists.stability > 0 && fwd.y < -TIPPING && up.y > 0 && !wheels[2].grounded && !wheels[3].grounded) {
        // A roller has kicked the tail up. Left alone, and with the brake on, the car goes over its nose.
        const over = dot(angularVelocity, left);
        addScaled(torque, left, -((-TIPPING - fwd.y) * CATCH_NOSE + Math.max(0, over) * CATCH_CALM) * ix * assists.stability);
      }
      const tilt = Math.abs(left.y) - TILTED;
      if (assists.stability > 0 && touching <= 2 && tilt > 0 && up.y > 0)
        addScaled(torque, fwd, (-Math.sign(left.y) * tilt * LEVEL_ROLL * 2 - dot(angularVelocity, fwd) * LEVEL_CALM) * iz * assists.stability);
      if (assists.stability > 0 && touching >= 3 && speed > 1.5) {
        // Yaw damping towards the rate the steering asks for.
        const grip = surfaceAt(wheels[2].surface).grip * GRAVITY;
        const want = clamp((forwardSpeed * Math.tan(steerAngle)) / p.wheelbase, -grip / speed, grip / speed);
        const yawRate = dot(angularVelocity, up);
        addScaled(torque, up, clamp((want - yawRate) * YAW_HOLD, -200, 200) * iy * assists.stability);
      }
    }

    if (self.held) {
      // Keep the spot but let the springs settle.
      force.x = 0;
      force.z = 0;
      velocity.x = 0;
      velocity.z = 0;
      angularVelocity.y = 0;
      const u = 1 - damp(12, dt);
      set3(angularVelocity, angularVelocity.x * u, 0, angularVelocity.z * u);
    }
    addScaled(velocity, force, dt / (p.mass + fuel));
    // Torque to body axes, gyroscopic term left out: it only destabilises at this size.
    addScaled(angularVelocity, applyInverseInertia(torque), dt);
    const spin = 1 - 0.25 * dt;
    set3(angularVelocity, angularVelocity.x * spin, angularVelocity.y * spin, angularVelocity.z * spin);
    const w2 = Math.hypot(angularVelocity.x, angularVelocity.y, angularVelocity.z);
    if (w2 > 28) set3(angularVelocity, (angularVelocity.x * 28) / w2, (angularVelocity.y * 28) / w2, (angularVelocity.z * 28) / w2);
    collideHull();
    collideBarriers();
    addScaled(position, velocity, dt);
    integrateQuat(rotation, angularVelocity, dt);
  };

  /** Wheels spinning up or stopping twist the light chassis the other way: throttle lifts the nose. */
  const flyControl = (throttle: number, brake: number): void => {
    const pitchRate = dot(angularVelocity, left);
    // Positive pitch about +x (left) is nose down.
    let want = (brake - Math.max(0, throttle)) * 5.5;
    const a = assists.stability;
    const path = velocity.y / Math.max(2, Math.hypot(velocity.x, velocity.z));
    const nose = fwd.y - clamp(path, -0.35, 0.35);
    // Help from half way up: the trigger still tips the car, but a finger that stays on it does not flip it over.
    if (a > 0) want *= 1 - Math.min(1, a * 2) * clamp01((Math.abs(nose) - 0.12) / 0.33) * (nose * want < 0 ? 1 : 0);
    const command = Math.abs(want) > 0.2;
    addScaled(torque, left, clamp((want - pitchRate) * (command ? 7 : 0.8), -38, 38) * ix * p.airControl);
    if (a > 0) {
      // Level the roll, and with no trigger input follow the flight path.
      const rollRate = dot(angularVelocity, fwd);
      addScaled(torque, fwd, (-left.y * LEVEL_ROLL - rollRate * LEVEL_CALM) * iz * a);
      if (!command) addScaled(torque, left, (nose * 30 - pitchRate * 6) * ix * a);
      // Taken with lock on, a jump leaves the car turning: bring the nose back over its course, or it lands crooked and darts off.
      const along = dot(velocity, fwd);
      const astray = along > 2 ? clamp(Math.atan2(dot(velocity, left), along), -0.8, 0.8) : 0;
      addScaled(torque, up, (astray * NOSE_HOME - dot(angularVelocity, up) * NOSE_CALM) * iy * Math.min(1, a * 2));
    }
  };

  /** The same twist, by a car made for it: a full turn takes three quarters of a second. */
  const trickControl = (throttle: number, brake: number): void => {
    const pitchRate = dot(angularVelocity, left);
    const command = brake - Math.max(0, throttle);
    // A hop over a bump on the throttle is no trick yet.
    if (Math.abs(command) > 0.2 && airTime > 0.08) addScaled(torque, left, clamp((command * FLIP_RATE - pitchRate) * 8, -70, 70) * ix * p.airControl);
    else {
      // The short way round to wheels down, nose along the flight path.
      const path = Math.atan2(velocity.y, Math.max(2, Math.hypot(velocity.x, velocity.z)));
      const nose = Math.atan2(fwd.y, up.y) - clamp(path, -0.5, 0.35);
      addScaled(torque, left, (Math.atan2(Math.sin(nose), Math.cos(nose)) * 55 - pitchRate * 12) * ix);
    }
    addScaled(torque, fwd, (-left.y * LEVEL_ROLL - dot(angularVelocity, fwd) * LEVEL_CALM) * iz);
    addScaled(torque, up, -dot(angularVelocity, up) * 2.5 * iy);
  };

  const self: VehicleBody = {
    params,
    powertrain,
    input,
    assists,
    position,
    rotation,
    velocity,
    angularVelocity,
    wheels,
    held: false,
    onContact: null,
    get forwardSpeed() {
      rotate(tmp, rotation, set3(tmp, 0, 0, 1));
      return dot(velocity, tmp);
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
    step,
    place: (x, z, yaw) => {
      ground.sample(x, z, hit);
      quatFromYawUp(rotation, yaw, hit.normal);
      set3(position, x + hit.normal.x * p.cgHeight, hit.height + hit.normal.y * p.cgHeight + 0.004, z + hit.normal.z * p.cgHeight);
      set3(velocity, 0, 0, 0);
      set3(angularVelocity, 0, 0, 0);
      steerAngle = 0;
      leaning = 0;
      reversing = false;
      airTime = 0;
      for (const w of wheels) {
        w.omega = 0;
        w.steer = 0;
        w.compression = (p.mass * GRAVITY * (w.front ? p.weightFront : 1 - p.weightFront) * 0.5) / sus.stiffness;
      }
      copy3(prevPosition, position);
      copyQuat(prevRotation, rotation);
    },
    readPose: (alpha, out) => {
      const o = out.position;
      set3(
        o,
        prevPosition.x + (position.x - prevPosition.x) * alpha,
        prevPosition.y + (position.y - prevPosition.y) * alpha,
        prevPosition.z + (position.z - prevPosition.z) * alpha,
      );
      const q = out.rotation;
      const same = prevRotation.x * rotation.x + prevRotation.y * rotation.y + prevRotation.z * rotation.z + prevRotation.w * rotation.w;
      const b = same < 0 ? -alpha : alpha;
      const a = 1 - alpha;
      q.x = prevRotation.x * a + rotation.x * b;
      q.y = prevRotation.y * a + rotation.y * b;
      q.z = prevRotation.z * a + rotation.z * b;
      q.w = prevRotation.w * a + rotation.w * b;
      const l = Math.hypot(q.x, q.y, q.z, q.w);
      q.x /= l;
      q.y /= l;
      q.z /= l;
      q.w /= l;
    },
    applyImpulse,
    inverseMassAt,
    velocityAt,
  };
  return self;
};
