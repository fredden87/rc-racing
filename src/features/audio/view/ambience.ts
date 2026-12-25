/** The sound of the venue: weather and wildlife, the hall or the pit area with its generator. */
import type { AmbiencePlan } from '../mix';
import type { Desk } from './desk';
import { filter, gainTo, glide, loop } from './desk';
import { hiss, tone } from './sfx';

export interface Ambience {
  /** `rain` is 0..1 how hard it comes down. */
  update(dt: number, rain: number): void;
  dispose(): void;
}

const between = (lo: number, hi: number): number => lo + Math.random() * (hi - lo);

export const createAmbience = (desk: Desk, plan: AmbiencePlan): Ambience => {
  const { ctx } = desk;
  const out = gainTo(ctx, 0, desk.ambience);
  out.gain.setTargetAtTime(1, ctx.currentTime, 0.6);
  glide(desk, desk.reverb.gain, plan.reverb, 0.3);
  const sources: AudioScheduledSourceNode[] = [];

  /** A steady bed of filtered noise whose level wanders. */
  const bed = (type: BiquadFilterType, pitch: number, q: number, level: number): { gain: GainNode; level: number; next: number } => {
    const gain = gainTo(ctx, level, out);
    sources.push(loop(desk, desk.noise, filter(ctx, type, pitch, q, gain), between(0.85, 1.1)));
    return { gain, level, next: 0 };
  };
  const drone = (pitch: number, wave: OscillatorType, cutoff: number, level: number): void => {
    const osc = ctx.createOscillator();
    osc.type = wave;
    osc.frequency.value = pitch;
    osc.connect(filter(ctx, 'lowpass', cutoff, 0.7, gainTo(ctx, level, out)));
    osc.start();
    sources.push(osc);
  };

  const beds: { bed: { gain: GainNode; level: number; next: number }; swing: number; lo: number; hi: number }[] = [];
  if (plan.wind > 0) beds.push({ bed: bed('lowpass', 380, 0.8, plan.wind * 0.14), swing: 0.8, lo: 1.5, hi: 4 });
  if (plan.sea > 0) {
    beds.push({ bed: bed('lowpass', 620, 0.4, plan.sea * 0.2), swing: 0.9, lo: 3, hi: 5.5 });
    beds.push({ bed: bed('highpass', 2500, 0.4, plan.sea * 0.025), swing: 1, lo: 2.5, hi: 6 });
  }
  if (plan.crowd > 0) {
    // Many people talking: the vowels of a hundred voices, and the hum under them.
    beds.push({ bed: bed('bandpass', 480, 1.1, plan.crowd * 0.1), swing: 0.6, lo: 0.7, hi: 2.2 });
    beds.push({ bed: bed('bandpass', 1150, 1.6, plan.crowd * 0.035), swing: 0.9, lo: 0.4, hi: 1.4 });
  }
  if (plan.fans > 0) {
    bed('lowpass', 210, 0.5, plan.fans * 0.16);
    drone(100, 'sine', 300, plan.fans * 0.025);
  }
  if (plan.generator > 0) {
    drone(50, 'sawtooth', 170, plan.generator * 0.035);
    drone(74.6, 'square', 130, plan.generator * 0.012);
  }

  /** Rain: the rush of it all round, and the patter on tents and boxes near by. */
  let rush: GainNode | null = null;
  let patter: GainNode | null = null;
  const drizzle = (rain: number): void => {
    if (rain > 0 && !rush) {
      rush = bed('highpass', 1900, 0.4, 0).gain;
      patter = bed('bandpass', 850, 0.7, 0).gain;
    }
    if (rush) glide(desk, rush.gain, 0.055 * rain, 1.5);
    if (patter) glide(desk, patter.gain, 0.05 * rain, 1.5);
  };

  let birds = between(0.5, 3);
  let crickets = between(0.5, 2);
  let compressor = between(8, 25);
  let engines = between(2, 6);

  const bird = (): void => {
    const pan = between(-0.9, 0.9);
    const base = between(2600, 4600);
    const notes = 2 + Math.floor(Math.random() * 4);
    const level = between(0.02, 0.06) * plan.birds;
    for (let i = 0; i < notes; i++)
      tone(desk, out, { pitch: base * between(0.85, 1.15), to: base * between(0.9, 1.5), at: i * between(0.09, 0.15), length: between(0.04, 0.11), gain: level, pan });
  };
  const cricket = (): void => {
    const pan = between(-0.9, 0.9);
    const pitch = between(4300, 4900);
    const level = 0.018 * plan.crickets;
    for (let chirp = 0; chirp < 3; chirp++)
      for (let pulse = 0; pulse < 4; pulse++)
        tone(desk, out, { pitch, at: chirp * 0.34 + pulse * 0.032, length: 0.022, gain: level, release: 0.008, pan });
  };
  const runCompressor = (): void => {
    const level = plan.compressor;
    tone(desk, out, { pitch: 46, length: 3.2, gain: 0.06 * level, wave: 'sawtooth', soft: 240, attack: 0.3, release: 0.25, pan: 0.6 });
    hiss(desk, out, { type: 'bandpass', pitch: 700, q: 1, length: 3.2, gain: 0.04 * level, attack: 0.3, release: 0.25, pan: 0.6 });
    hiss(desk, out, { type: 'highpass', pitch: 3200, at: 3.25, length: 0.45, gain: 0.07 * level, attack: 0.01, release: 0.35, pan: 0.6 });
  };
  /** Somebody blipping a carburettor in the pits: far off, so only the low part carries. */
  const warmUp = (): void => {
    const pan = between(-0.8, 0.8);
    const idle = between(120, 150);
    let at = 0;
    for (let i = 0, n = 1 + Math.floor(Math.random() * 4); i < n; i++) {
      const top = between(260, 470);
      const rise = between(0.12, 0.3);
      const fall = between(0.25, 0.5);
      const level = 0.022 * plan.pitEngines;
      tone(desk, out, { pitch: idle, to: top, at, length: rise, gain: level, wave: 'sawtooth', soft: 1100, release: 0.02, pan });
      tone(desk, out, { pitch: top, to: idle, at: at + rise, length: fall, gain: level, wave: 'sawtooth', soft: 900, attack: 0.02, pan });
      at += rise + fall + between(0.05, 0.4);
    }
  };

  return {
    update: (dt, rain) => {
      drizzle(rain);
      for (const b of beds) {
        b.bed.next -= dt;
        if (b.bed.next > 0) continue;
        b.bed.next = between(b.lo, b.hi);
        glide(desk, b.bed.gain.gain, b.bed.level * between(1 - b.swing * 0.7, 1 + b.swing * 0.5), b.bed.next * 0.4);
      }
      if (plan.birds > 0 && rain === 0 && (birds -= dt) <= 0) {
        birds = between(1.5, 7) / plan.birds;
        bird();
      }
      if (plan.crickets > 0 && rain === 0 && (crickets -= dt) <= 0) {
        crickets = between(0.5, 2.5) / plan.crickets;
        cricket();
      }
      if (plan.compressor > 0 && (compressor -= dt) <= 0) {
        compressor = between(25, 55);
        runCompressor();
      }
      if (plan.pitEngines > 0 && (engines -= dt) <= 0) {
        engines = between(4, 13) / plan.pitEngines;
        warmUp();
      }
    },
    dispose: () => {
      glide(desk, out.gain, 0, 0.1);
      glide(desk, desk.reverb.gain, 0, 0.2);
      for (const s of sources) s.stop(ctx.currentTime + 0.6);
      setTimeout(() => out.disconnect(), 4000);
    },
  };
};
