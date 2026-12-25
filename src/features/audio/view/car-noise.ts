import { surfaceAt } from '@/features/surfaces';
import type { Vehicle } from '@/features/vehicle-dynamics';
import { clamp01, lerp } from '@/shared';
import { TYRE_SOUNDS } from '../mix';
import type { Desk } from './desk';
import { filter, gainTo, glide, loop } from './desk';

/** The noises a car makes apart from its motor: tyres, grit, dust and the scrape along an edge. */
export interface CarNoise {
  /** `wetness` is 0..1 the water on the track. */
  update(car: Vehicle, level: number, pan: number, dt: number, wetness: number): void;
  /** A hit against an edge: scraping goes on for a moment. */
  scrape(speed: number): void;
  dispose(): void;
}

/** Lifts the tyres to where they are heard under a nitro engine and beside an electric motor. */
const PRESENCE = 2.4;

export const createCarNoise = (desk: Desk): CarNoise => {
  const { ctx } = desk;
  const pan = ctx.createStereoPanner();
  pan.connect(desk.effects);
  const out = gainTo(ctx, 0, pan);
  const rollGain = gainTo(ctx, 0, out);
  const roll = filter(ctx, 'bandpass', 600, 0.8, rollGain);
  const scrubGain = gainTo(ctx, 0, out);
  const scrub = filter(ctx, 'bandpass', 1200, 1.5, scrubGain);
  const dustGain = gainTo(ctx, 0, out);
  const dust = filter(ctx, 'highpass', 4200, 0.5, dustGain);
  const scrapeGain = gainTo(ctx, 0, out);
  const scrape = filter(ctx, 'bandpass', 2700, 3, scrapeGain);
  const gritGain = gainTo(ctx, 0, out);
  const noise = loop(desk, desk.noise, roll);
  noise.connect(dust);
  const second = loop(desk, desk.noise, scrub, 0.93);
  second.connect(scrape);
  const grit = loop(desk, desk.grit, gritGain);
  let scraping = 0;

  return {
    update: (car, level, at, dt, wetness) => {
      scraping *= Math.exp(-7 * dt);
      glide(desk, out.gain, level * PRESENCE);
      glide(desk, pan.pan, at);
      if (level <= 0) return;
      let grounded = 0;
      let slide = 0;
      let surface = -1;
      let heaviest = 0;
      for (const w of car.wheels) {
        if (!w.grounded) continue;
        grounded++;
        slide += w.slideSpeed * Math.min(1, w.load / 5);
        if (w.load >= heaviest) {
          heaviest = w.load;
          surface = w.surface;
        }
      }
      const speed = car.speed;
      if (surface < 0) {
        // Airborne: the tyres go quiet, which is half of what a jump sounds like.
        glide(desk, rollGain.gain, 0, 0.02);
        glide(desk, scrubGain.gain, 0, 0.02);
        glide(desk, dustGain.gain, 0, 0.05);
        glide(desk, gritGain.gain, 0, 0.02);
      } else {
        const ground = surfaceAt(surface);
        const s = TYRE_SOUNDS[ground.id];
        const share = grounded / 4;
        const slip = clamp01((slide / grounded - 0.7) / 4.5) * share;
        const fast = clamp01(speed / 13);
        glide(desk, roll.frequency, s.roll * (0.7 + speed / 22));
        glide(desk, rollGain.gain, s.rollGain * fast * share * 0.55);
        glide(desk, scrub.frequency, s.scrub * (0.85 + speed / 60));
        glide(desk, scrub.Q, s.scrubQ);
        // On a film of water tyres hiss instead of squeal.
        glide(desk, scrubGain.gain, s.scrubGain * slip * lerp(1, 0.45, wetness));
        glide(desk, dustGain.gain, lerp(ground.loose * (clamp01((speed - 3) / 12) * 0.08 + slip * 0.14), clamp01((speed - 1) / 11) * 0.13 + slip * 0.08, wetness), 0.12);
        glide(desk, gritGain.gain, s.grain * clamp01(speed / 9 + slip) * share * lerp(0.7, 0.35, wetness));
        glide(desk, grit.playbackRate, 0.6 + speed / 16);
      }
      glide(desk, scrapeGain.gain, clamp01(scraping / 3) * 0.3, 0.02);
      glide(desk, scrape.frequency, 2200 + speed * 90);
    },
    scrape: (speed) => {
      scraping = Math.max(scraping, speed);
    },
    dispose: () => {
      out.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
      noise.stop(ctx.currentTime + 0.15);
      second.stop(ctx.currentTime + 0.15);
      grit.stop(ctx.currentTime + 0.15);
      noise.onended = () => pan.disconnect();
    },
  };
};
