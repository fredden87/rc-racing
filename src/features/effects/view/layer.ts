/** Dust, grit, smoke, sparks, tyre marks and dirt on the bodies of one session. */
import * as THREE from 'three';
import { PlayerInputService } from '@/features/input';
import type { Session, SessionLayer } from '@/features/race';
import { CarContact, CarModelsService } from '@/features/race';
import { ReplayContact, ReplayService } from '@/features/replay';
import { surfaceAt, SURFACES } from '@/features/surfaces';
import { snows } from '@/features/tracks';
import type { ContactKind, Vehicle, WheelState } from '@/features/vehicle-dynamics';
import type { Rng, SliceContext, Vec3 } from '@/shared';
import { clamp, createRng, rotate, set3, unrotate, vec3 } from '@/shared';
import type { Quality, Stage } from '@/shared/render';
import {
  CLIP_RATE,
  CLIPPING,
  DEBRIS,
  dirtAfter,
  due,
  DUST,
  DUST_RATE,
  GRAIN,
  GRAIN_RATE,
  markStrength,
  MIST,
  MIST_SHARE,
  SMOKE,
  smokeRate,
  TYRE_SMOKE,
  TYRE_SMOKE_RATE,
  tyreSmoke,
  SPARK,
  splashing,
  throwing,
  throwOf,
  wearOf,
} from '../emission';
import { createMarks } from '../marks';
import { createEmission, createParticles } from '../particles';
import { createRumble } from '../rumble';
import type { Light } from './meshes';
import { createMarkMesh, createParticleMesh } from './meshes';

const BUDGET: Readonly<Record<Quality, { rate: number; puffs: number; chips: number; sparks: number; marks: number }>> = {
  low: { rate: 0.4, puffs: 450, chips: 350, sparks: 80, marks: 6000 },
  medium: { rate: 0.75, puffs: 1200, chips: 900, sparks: 180, marks: 14000 },
  high: { rate: 1, puffs: 2200, chips: 1600, sparks: 320, marks: 28000 },
};
/** Seconds into a session during which a nitro engine smokes from being started. */
const START_FROM = 1.1;
const START_UNTIL = 3;
/** Below this much water, 0..1, tyres raise dust instead of spray. */
const DAMP = 0.2;
/** Accumulators per car: dust, grain and clippings per wheel, and one for the exhaust. */
const SLOTS = 13;

export const createEffectsLayer = (ctx: SliceContext, session: Session, stage: Stage): SessionLayer => {
  const count = session.competitors.length;
  const ground = session.track.ground;
  const dusty = SURFACES.map((surface) => throwOf(surface, false));
  const soaked = SURFACES.map((surface) => throwOf(surface, true));
  let wet = false;
  let thrown = dusty;
  /** How much flies of either: a track that is only damp still throws no dust and hardly any water. */
  let plenty = 1;
  const cold = snows(session.track.def);
  const feelWater = (wetness: number): void => {
    if (cold) {
      // Fresh snow is loose, and flies all the more.
      plenty = 1 + 0.8 * wetness;
      return;
    }
    wet = wetness > DAMP;
    thrown = wet ? soaked : dusty;
    plenty = wet ? (wetness - DAMP) / (1 - DAMP) : 1 - wetness / DAMP;
  };
  feelWater(session.wetness);
  const rng: Rng = createRng(session.config.seed ^ 0x5eed);
  const budget = BUDGET[stage.quality];
  const puffs = createParticles(BUDGET.high.puffs);
  const chips = createParticles(BUDGET.high.chips);
  const sparks = createParticles(BUDGET.high.sparks);
  const marks = createMarks(budget.marks, count * 4, (x, z) => ground.heightAt(x, z));
  const light: Light = {
    sun: { value: new THREE.Color() },
    ambient: { value: new THREE.Color() },
    sunDirection: { value: stage.sunDirection },
  };
  const meshes = [createParticleMesh(puffs, 'puff', light), createParticleMesh(chips, 'chip', light), createParticleMesh(sparks, 'spark', light)];
  const markMesh = createMarkMesh(marks);
  stage.scene.add(markMesh.mesh, ...meshes.map((m) => m.mesh));

  const carry = new Float32Array(count * SLOTS);
  const air = new Float32Array(count);
  const fall = new Float32Array(count);
  const quiet = new Float32Array(count);
  const dirt = new Float32Array(count);
  const applied = new Float32Array(count);
  const soil = session.competitors.map((): [number, number, number] => [0.3, 0.2, 0.1]);
  const emit = createEmission();
  const fwd = vec3();
  const left = vec3();
  const port = vec3();
  const knock = vec3();
  const replay = ctx.services.get(ReplayService);
  let revision = replay.revision ?? 0;
  let age = 0;
  let rate = budget.rate;

  const carAt = (i: number): Vehicle | undefined => (replay.active === true ? replay.cars?.[i] : session.competitors[i]?.car);

  const place = (x: number, y: number, z: number, floor: number): void => {
    emit.x = x;
    emit.y = y;
    emit.z = z;
    emit.ground = floor;
    emit.alpha = 1;
    emit.size = 1;
  };
  const paint = (rgb: readonly [number, number, number], shade: number): void => {
    emit.r = rgb[0] * shade;
    emit.g = rgb[1] * shade;
    emit.b = rgb[2] * shade;
  };
  const aim = (x: number, y: number, z: number): void => {
    emit.vx = x;
    emit.vy = y;
    emit.vz = z;
  };
  const jitter = (spread: number): number => rng.range(-spread, spread);

  const wheelEffects = (i: number, k: number, car: Vehicle, w: WheelState, speed: number, dt: number): void => {
    const trail = i * 4 + k;
    if (!w.grounded) {
      marks.lift(trail);
      return;
    }
    const surface = surfaceAt(w.surface);
    const spray = thrown[w.surface];
    if (!spray) return;
    const c = w.contact;
    const cos = Math.cos(w.steer);
    const sin = Math.sin(w.steer);
    const wx = fwd.x * cos + left.x * sin;
    const wz = fwd.z * cos + left.z * sin;
    const v = car.velocity;
    // How much faster the tread runs than the ground passes: what it flings backwards.
    const spin = clamp(w.omega * w.radius - (v.x * wx + v.z * wz), -5, 8);
    const force = (wet ? splashing : throwing)(speed, w.slideSpeed, w.load) * plenty;
    const slot = i * SLOTS + k * 3;

    if (wet)
      for (let n = due(carry, slot, DUST_RATE * MIST_SHARE * spray.dust * force * rate * dt); n > 0; n--) {
        place(c.x + jitter(0.02), c.y + rng.range(0.01, 0.05), c.z + jitter(0.02), c.y);
        aim(v.x * 0.5 - wx * (0.5 + spin * 0.2) + jitter(0.3), rng.range(0.35, 1.05) * (0.5 + force), v.z * 0.5 - wz * (0.5 + spin * 0.2) + jitter(0.3));
        paint(spray.colour, rng.range(0.95, 1.15));
        emit.size = 0.7 + 0.6 * force;
        puffs.spawn(MIST, emit, rng);
      }
    else for (let n = due(carry, slot, DUST_RATE * spray.dust * force * rate * dt); n > 0; n--) {
      place(c.x + jitter(0.03), c.y + 0.02, c.z + jitter(0.03), c.y);
      aim(v.x * 0.22 - wx * spin * 0.14 + jitter(0.28), rng.range(0.15, 0.55) + force * 0.15, v.z * 0.22 - wz * spin * 0.14 + jitter(0.28));
      // Dust in the air catches more light than the ground it came from.
      paint(spray.colour, rng.range(1.05, 1.3));
      emit.alpha = 0.55 + 0.45 * force;
      emit.size = 0.75 + 0.55 * force;
      puffs.spawn(DUST, emit, rng);
    }
    for (let n = due(carry, slot + 1, GRAIN_RATE * spray.grain * force * rate * dt); n > 0; n--) {
      const back = spin * rng.range(0.12, 0.45);
      place(c.x + jitter(0.015), c.y + 0.012, c.z + jitter(0.015), c.y);
      aim(v.x * 0.55 - wx * back + jitter(0.35), rng.range(0.25, 1.2) * (0.45 + force), v.z * 0.55 - wz * back + jitter(0.35));
      paint(spray.colour, rng.range(0.55, 1.05));
      emit.size = rng.range(0.5, 1.5);
      chips.spawn(GRAIN, emit, rng);
    }
    if (spray.clip > 0)
      for (let n = due(carry, slot + 2, CLIP_RATE * spray.clip * force * rate * dt); n > 0; n--) {
        place(c.x + jitter(0.03), c.y + 0.015, c.z + jitter(0.03), c.y);
        aim(v.x * 0.4 - wx * spin * 0.15 + jitter(0.4), rng.range(0.3, 1.1), v.z * 0.4 - wz * spin * 0.15 + jitter(0.4));
        emit.r = rng.range(0.09, 0.22);
        emit.g = rng.range(0.22, 0.36);
        emit.b = 0.04;
        chips.spawn(CLIPPING, emit, rng);
      }

    if (!w.front && !wet && car.params.steering.gyro)
      for (let n = due(carry, slot + 2, TYRE_SMOKE_RATE * tyreSmoke(spray, w.slideSpeed, w.load) * rate * dt); n > 0; n--) {
        place(c.x + jitter(0.025), c.y + 0.025, c.z + jitter(0.025), c.y);
        aim(v.x * 0.3 - wx * spin * 0.12 + jitter(0.22), rng.range(0.08, 0.35), v.z * 0.3 - wz * spin * 0.12 + jitter(0.22));
        emit.r = emit.g = emit.b = rng.range(0.6, 0.75);
        emit.size = rng.range(0.8, 1.2);
        puffs.spawn(TYRE_SMOKE, emit, rng);
      }

    // The front wheels run in the tracks of the rear ones, so they only add to them when sliding.
    const strength = markStrength(spray, w.front ? 0 : speed, w.slip, w.slideSpeed);
    if (strength > 0.04 && speed > 0.15) marks.add(trail, c.x, c.z, w.radius * 0.38, spray.tint, strength);
    else marks.lift(trail);

    if (replay.active !== true && spray.dirt > 0) {
      const metres = (speed * dt) / 4;
      dirt[i] = dirtAfter(dirt[i] ?? 0, spray, metres);
      const tint = soil[i];
      if (tint) {
        // The newest ground covers the old.
        const mix = Math.min(1, metres * 0.05);
        tint[0] += (surface.dust[0] - tint[0]) * mix;
        tint[1] += (surface.dust[1] - tint[1]) * mix;
        tint[2] += (surface.dust[2] - tint[2]) * mix;
      }
    }
  };

  const exhaust = (i: number, car: Vehicle, dt: number): void => {
    const state = car.powertrain.state;
    if (state.type !== 'nitro') return;
    const model = ctx.services.get(CarModelsService).models[i];
    const hull = car.params.hull;
    const outlet = model?.exhaust;
    if (outlet) set3(port, outlet.x, outlet.y, outlet.z);
    else set3(port, -hull.halfWidth * 0.6, hull.floor + 0.045, -hull.halfLength);
    const side = port.x >= 0 ? 1 : -1;
    const starting = replay.active !== true && age > START_FROM && age < START_UNTIL;
    // A rich engine throws half of its oil out unburnt.
    const mixture = 1 - 0.6 * (session.competitors[i]?.entry.setup.needle ?? 0);
    const puffsNow = smokeRate(state.running, starting, state.rpm, state.rpmMax, state.throttle) * mixture;
    let n = due(carry, i * SLOTS + 12, puffsNow * rate * dt);
    if (n === 0) return;
    rotate(port, car.rotation, port);
    const x = car.position.x + port.x;
    const y = car.position.y + port.y;
    const z = car.position.z + port.z;
    const floor = ground.heightAt(x, z);
    const v = car.velocity;
    for (; n > 0; n--) {
      place(x + jitter(0.006), y + jitter(0.006), z + jitter(0.006), floor);
      aim(
        v.x * 0.45 - fwd.x * 0.6 + left.x * side * 0.25 + jitter(0.12),
        v.y * 0.3 + rng.range(0.02, 0.16),
        v.z * 0.45 - fwd.z * 0.6 + left.z * side * 0.25 + jitter(0.12),
      );
      // Castor oil burns bluish.
      emit.r = 0.34;
      emit.g = 0.42;
      emit.b = 0.62;
      emit.alpha = starting ? 1.5 : 1;
      emit.size = starting ? 1.4 : 1;
      puffs.spawn(SMOKE, emit, rng);
    }
  };

  const landing = (car: Vehicle, strength: number): void => {
    for (let k = 0; k < 4; k++) {
      const w = car.wheels[k];
      if (!w?.grounded) continue;
      const spray = thrown[w.surface];
      if (!spray) continue;
      const c = w.contact;
      for (let n = Math.round(9 * spray.dust * strength * rate); n > 0; n--) {
        const a = rng.range(0, Math.PI * 2);
        const out = rng.range(0.4, 1.3) * strength;
        place(c.x + Math.cos(a) * 0.04, c.y + 0.02, c.z + Math.sin(a) * 0.04, c.y);
        aim(car.velocity.x * 0.2 + Math.cos(a) * out, rng.range(0.1, 0.5), car.velocity.z * 0.2 + Math.sin(a) * out);
        paint(spray.colour, rng.range(1.05, 1.3));
        emit.size = 1.25;
        puffs.spawn(wet ? MIST : DUST, emit, rng);
      }
      for (let n = Math.round(7 * spray.grain * strength * rate); n > 0; n--) {
        place(c.x, c.y + 0.012, c.z, c.y);
        aim(car.velocity.x * 0.4 + jitter(0.9), rng.range(0.4, 1.4) * strength, car.velocity.z * 0.4 + jitter(0.9));
        paint(spray.colour, rng.range(0.55, 1));
        chips.spawn(GRAIN, emit, rng);
      }
    }
  };

  const impact = (i: number, kind: ContactKind, speed: number, point: Readonly<Vec3>): void => {
    const car = carAt(i);
    if (!car || (quiet[i] ?? 0) > 0 || speed < 0.6) return;
    quiet[i] = 0.07;
    const floor = ground.heightAt(point.x, point.z);
    const under = car.wheels[2];
    const hit = surfaceAt(under.surface);
    const v = car.velocity;
    if (hit.id === 'asphalt' && kind !== 'wall') {
      const y = kind === 'car' ? point.y : floor + 0.008;
      for (let n = Math.round(Math.min(16, speed * 6) * rate); n > 0; n--) {
        place(point.x + jitter(0.03), y, point.z + jitter(0.03), floor);
        aim(v.x * 0.5 + jitter(1.4), rng.range(0.2, 1.5), v.z * 0.5 + jitter(1.4));
        // Brighter than white, so the bloom picks them up.
        emit.r = 7;
        emit.g = rng.range(2.4, 4);
        emit.b = 0.7;
        sparks.spawn(SPARK, emit, rng);
      }
    }
    if (kind !== 'wall') return;
    for (let n = Math.round(Math.min(12, speed * 4) * rate); n > 0; n--) {
      place(point.x + jitter(0.04), point.y + jitter(0.02), point.z + jitter(0.04), floor);
      aim(v.x * 0.3 + jitter(1), rng.range(0.3, 1.4), v.z * 0.3 + jitter(1));
      // Splinters of the edging mixed with whatever lies against it.
      paint(n % 2 === 0 ? [0.03, 0.03, 0.035] : hit.dust, rng.range(0.7, 1.1));
      chips.spawn(DEBRIS, emit, rng);
    }
    const spray = thrown[under.surface];
    if (!spray) return;
    const loose = spray.dust;
    for (let n = Math.round(Math.min(7, speed * 2) * loose * rate); n > 0; n--) {
      place(point.x + jitter(0.05), floor + 0.03, point.z + jitter(0.05), floor);
      aim(jitter(0.5), rng.range(0.1, 0.4), jitter(0.5));
      paint(spray.colour, 1.2);
      puffs.spawn(DUST, emit, rng);
    }
  };

  /** A hard knock scrapes the shell where it was hit. */
  const scrape = (index: number, kind: ContactKind, speed: number, at: Readonly<Vec3>): void => {
    const car = session.competitors[index]?.car;
    const amount = wearOf(kind, speed);
    if (!car || amount <= 0) return;
    set3(knock, at.x - car.position.x, at.y - car.position.y, at.z - car.position.z);
    unrotate(knock, car.rotation, knock);
    // A car that bottoms out scrapes its chassis plate, which nobody sees.
    if (kind === 'ground' && knock.y < 0) return;
    ctx.services.get(CarModelsService).models[index]?.scrape(knock.x, knock.y, knock.z, amount);
  };

  const offContact = ctx.bus.on(CarContact, (e) => {
    if (e.session !== session || replay.active === true) return;
    scrape(e.index, e.kind, e.speed, e.point);
    impact(e.index, e.kind, e.speed, e.point);
    for (const f of fists) if (e.index === f.me.index) f.rumble.knock(e.kind, e.speed);
  });
  const offReplay = ctx.bus.on(ReplayContact, (e) => impact(e.index, e.kind, e.speed, e.point));

  const input = ctx.services.get(PlayerInputService);
  /** The people driving, each with what their gamepad does. */
  const fists = [
    { me: session.player, hands: input.own },
    { me: session.guest, hands: input.guest },
  ].flatMap(({ me, hands }) => (me ? [{ me, hands, rumble: createRumble() }] : []));
  const feel = { speed: 0, bumps: 0, slide: 0 };
  /** What a driver's car does, felt through the gamepad. */
  const shakeHands = ({ me, hands, rumble }: (typeof fists)[number], dt: number): void => {
    if (dt <= 0 || me.finished || me.car.held || replay.active === true) {
      rumble.clear();
      hands.rumble(0, 0);
      return;
    }
    feel.speed = me.car.speed;
    feel.bumps = 0;
    feel.slide = 0;
    for (const w of me.car.wheels) {
      if (!w.grounded) continue;
      feel.bumps += surfaceAt(w.surface).bumps / 4;
      feel.slide = Math.max(feel.slide, w.slideSpeed);
    }
    rumble.step(dt, feel);
    hands.rumble(rumble.strong, rumble.weak);
  };

  const forget = (): void => {
    puffs.clear();
    chips.clear();
    sparks.clear();
    marks.liftAll();
    carry.fill(0);
    air.fill(0);
    quiet.fill(0);
  };

  const relight = (): void => {
    const { sun, scene } = stage;
    light.sun.value.copy(sun.color).multiplyScalar(sun.intensity * 0.25);
    if (scene.fog) light.ambient.value.copy(scene.fog.color);
    else light.ambient.value.setRGB(0.55, 0.62, 0.72);
    light.ambient.value.multiplyScalar(0.2 + 0.3 * scene.environmentIntensity).addScalar(0.04);
  };

  return {
    update: ({ dt }) => {
      feelWater(session.weatherAt(session.time - (replay.ago ?? 0)).wetness);
      const replaying = replay.active === true;
      const step = replaying ? (replay.dt ?? 0) : dt;
      if ((replay.revision ?? 0) !== revision) {
        revision = replay.revision ?? 0;
        forget();
      }
      const now = BUDGET[stage.quality];
      rate = now.rate;
      puffs.limit = now.puffs;
      chips.limit = now.chips;
      sparks.limit = now.sparks;

      if (step > 0) {
        if (!replaying) age += step;
        const models = ctx.services.get(CarModelsService).models;
        for (let i = 0; i < count; i++) {
          const car = carAt(i);
          if (!car) continue;
          quiet[i] = Math.max(0, (quiet[i] ?? 0) - step);
          rotate(fwd, car.rotation, set3(fwd, 0, 0, 1));
          rotate(left, car.rotation, set3(left, 1, 0, 0));
          const speed = car.speed;
          for (let k = 0; k < 4; k++) {
            const w = car.wheels[k];
            if (w) wheelEffects(i, k, car, w, speed, step);
          }
          exhaust(i, car, step);
          if (car.airTime > 0) fall[i] = Math.max(0, -car.velocity.y);
          else if ((air[i] ?? 0) > 0.18) landing(car, clamp((fall[i] ?? 0) / 2.6, 0.3, 1));
          air[i] = car.airTime;
          // Bodies pick dirt up slowly: repaint only when it shows.
          if ((dirt[i] ?? 0) - (applied[i] ?? 0) > 0.015) {
            applied[i] = dirt[i] ?? 0;
            const tint = soil[i];
            if (tint) models[i]?.setDirt(dirt[i] ?? 0, tint);
          }
        }
        puffs.update(step);
        chips.update(step);
        sparks.update(step);
      }
      for (const f of fists) shakeHands(f, replaying ? 0 : dt);
      relight();
      for (const m of meshes) m.sync();
      markMesh.sync();
    },
    dispose: () => {
      for (const f of fists) f.hands.rumble(0, 0);
      offContact();
      offReplay();
      for (const m of meshes) m.dispose();
      markMesh.dispose();
    },
  };
};
