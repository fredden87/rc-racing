/** What a running session sounds like: every car from where the camera is, and the venue around them. */
import type { Session } from '@/features/race';
import type { Replay } from '@/features/replay';
import type { Vehicle } from '@/features/vehicle-dynamics';
import { clamp, clamp01, damp } from '@/shared';
import type { Vec3 } from '@/shared';
import type { Stage } from '@/shared/render';
import type { EngineParams } from '../engine-core';
import { createEngineParams, engineFromState, startSequence } from '../engine-params';
import { ambiencePlan, attenuation, chooseVoices, dopplerRatio, MAX_OPPONENT_VOICES, panOf } from '../mix';
import type { Ambience } from './ambience';
import { createAmbience } from './ambience';
import type { CarNoise } from './car-noise';
import { createCarNoise } from './car-noise';
import type { Desk } from './desk';
import { gainTo, glide } from './desk';
import type { EngineFactory, EngineVoice } from './engines';
import { bodyHit, crowd, thump, wallHit } from './sfx';

interface Car {
  readonly voice: EngineVoice;
  readonly gain: GainNode;
  readonly pan: StereoPannerNode;
  readonly noise: CarNoise;
  readonly params: EngineParams;
  distance: number;
  doppler: number;
  compression: number;
  air: number;
  /** Seconds before this car may make another impact sound. */
  quiet: number;
}

export interface TracksideFrame {
  /** Real time since the last frame. */
  readonly realDt: number;
  /** Time the cars moved: 0 while paused. */
  readonly carDt: number;
  readonly replay: Replay;
  /** Loudness of the engines, lowered behind the results. */
  readonly duck: number;
}

export interface Trackside {
  update(frame: TracksideFrame): void;
  /** Where car `index` is heard from, and how loud. */
  place(index: number): { pan: number; level: number };
  hit(index: number, kind: 'ground' | 'landing' | 'wall' | 'car', speed: number): void;
  dispose(): void;
}

export const createTrackside = (desk: Desk, engines: EngineFactory, session: Session, stage: Stage): Trackside => {
  const { ctx } = desk;
  const cars: Car[] = session.competitors.map((c) => {
    const voice = engines.create(session.config.seed + c.index * 31 + 1);
    const pan = ctx.createStereoPanner();
    pan.connect(desk.engine);
    const gain = gainTo(ctx, 0, pan);
    voice.node.connect(gain);
    return { voice, gain, pan, noise: createCarNoise(desk, session.config.weather === 'wet'), params: createEngineParams(), distance: 0, doppler: 1, compression: 0, air: 0, quiet: 0 };
  });
  const ambience: Ambience = createAmbience(desk, ambiencePlan(session.track.def.venue, session.config.time));
  const distances = new Float32Array(cars.length);
  const audible: boolean[] = cars.map(() => false);
  const pans = new Float32Array(cars.length);
  const levels = new Float32Array(cars.length);
  const player = session.player?.index ?? null;
  const guest = session.guest?.index ?? null;
  /** Where the world is heard from: behind the picture, or both pictures when two drivers share the window. */
  const ears = [
    { camera: stage.camera, rightX: 1, rightZ: 0 },
    { camera: stage.guest.camera, rightX: 1, rightZ: 0 },
  ] satisfies [unknown, unknown];
  const gapTo = (ear: (typeof ears)[number], p: Readonly<Vec3>): number => {
    const eye = ear.camera.position;
    return Math.hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z);
  };
  const nearest = new Uint8Array(cars.length);
  let age = 0;
  let revision = -1;
  let place = session.player?.place ?? 0;
  let cheer = 4;

  return {
    update: ({ realDt, carDt, replay, duck }) => {
      const replaying = replay.active === true;
      const vehicles = replaying ? replay.cars : undefined;
      const jumped = (replay.revision ?? 0) !== revision;
      revision = replay.revision ?? 0;
      age += carDt;
      cheer = Math.max(0, cheer - realDt);
      ambience.update(realDt);

      for (const ear of ears) {
        const m = ear.camera.matrixWorld.elements;
        ear.rightX = m[0] ?? 1;
        ear.rightZ = m[2] ?? 0;
      }
      const two = session.guest !== null && !replaying;
      const carAt = (i: number): Vehicle | undefined => vehicles?.[i] ?? session.competitors[i]?.car;
      for (let i = 0; i < cars.length; i++) {
        const p = carAt(i)?.position;
        const first = p ? gapTo(ears[0], p) : Infinity;
        const second = p && two ? gapTo(ears[1], p) : Infinity;
        distances[i] = Math.min(first, second);
        nearest[i] = second < first ? 1 : 0;
      }
      chooseVoices(distances, player, MAX_OPPONENT_VOICES, audible);

      // A frozen replay is silent; a slow one sounds lower and longer.
      const frozen = replaying && carDt <= 0;
      const slowPitch = replaying ? clamp(0.45 + 0.55 * (replay.rate ?? 1), 0.55, 1) : 1;

      for (let i = 0; i < cars.length; i++) {
        const out = cars[i];
        const car = carAt(i);
        const c = session.competitors[i];
        if (!out || !car || !c) continue;
        const p = car.position;
        const distance = distances[i] ?? 0;
        const own = i === player || (two && i === guest);
        const ear = nearest[i] === 1 ? ears[1] : ears[0];
        const eye = ear.camera.position;
        const level = !audible[i] || frozen ? 0 : own ? Math.max(0.35, attenuation(distance)) : attenuation(distance) * 0.75;
        const heard = panOf(p.x - eye.x, p.z - eye.z, ear.rightX, ear.rightZ);
        // Two pictures side by side sound from their own side of the room.
        const pan = two ? heard * 0.4 + (ear === ears[0] ? -0.4 : 0.4) : heard;
        pans[i] = pan;
        levels[i] = level;

        // Doppler from how fast the gap changes. A camera cut is not a speed.
        const radial = carDt > 0 && !jumped ? (distance - out.distance) / Math.max(realDt, 1e-3) : 0;
        out.distance = distance;
        if (Math.abs(radial) < 30) out.doppler += (dopplerRatio(radial) - out.doppler) * damp(12, realDt);

        const nitro = c.spec.nitro.spec;
        engineFromState(car.powertrain.state, nitro.idleRpm, nitro.peakRpm, out.params);
        // Each crew gets its engine going a moment after the one before.
        if (!replaying) startSequence(age - i * 0.14, out.params);
        out.params.pitch = out.doppler * slowPitch;
        out.params.level = level > 0 ? 1 : 0;
        out.voice.set(out.params);
        glide(desk, out.gain.gain, level * 0.75 * duck, 0.05);
        glide(desk, out.pan.pan, pan, 0.05);
        out.noise.update(car, level * duck * (own ? 0.8 : 0.6), pan, carDt);

        let compression = 0;
        for (const w of car.wheels) compression += w.compression;
        out.quiet = Math.max(0, out.quiet - realDt);
        if (carDt > 0 && !jumped) {
          // The springs being driven up fast is a bump worth hearing.
          const rate = (compression - out.compression) / carDt;
          if (rate > 1.1 && out.quiet === 0 && level > 0) {
            thump(desk, rate / 4, pan, level * (own ? 0.7 : 0.5));
            out.quiet = 0.11;
          }
          if (car.airTime === 0 && out.air > 0.75 && cheer === 0) {
            crowd(desk, clamp01((out.air - 0.5) * 0.8));
            cheer = 7;
          }
        }
        out.compression = compression;
        out.air = car.airTime;
      }

      const me = session.player;
      if (me && !replaying) {
        if (session.phase === 'racing' && session.time > 8 && me.place < place && cheer === 0) {
          crowd(desk, me.place === 1 ? 0.6 : 0.3);
          cheer = 9;
        }
        place = me.place;
      }
    },
    place: (index) => ({ pan: pans[index] ?? 0, level: levels[index] ?? 0 }),
    hit: (index, kind, speed) => {
      const out = cars[index];
      const level = levels[index] ?? 0;
      if (!out || level <= 0) return;
      if (kind === 'wall') out.noise.scrape(speed);
      if (out.quiet > 0) return;
      const pan = pans[index] ?? 0;
      if (kind === 'wall') wallHit(desk, speed, pan, level);
      else if (kind === 'car') bodyHit(desk, speed, pan, level);
      else thump(desk, speed / 3, pan, level * (kind === 'landing' ? 1 : 0.6));
      out.quiet = 0.12;
    },
    dispose: () => {
      for (const c of cars) {
        c.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
        c.noise.dispose();
        // Let the fade finish before the node goes.
        setTimeout(() => {
          c.voice.dispose();
          c.pan.disconnect();
        }, 120);
      }
      ambience.dispose();
    },
  };
};
