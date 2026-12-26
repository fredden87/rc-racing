/** Every short sound, built from tones and filtered noise at the moment it is needed. */
import type { Desk } from './desk';
import { filter, gainTo } from './desk';

interface Envelope {
  /** Seconds from now. */
  readonly at?: number;
  readonly length: number;
  readonly gain: number;
  readonly attack?: number;
  /** Seconds of fade at the end. */
  readonly release?: number;
  readonly pan?: number;
}

interface Tone extends Envelope {
  readonly pitch: number;
  /** Glides here over the length. */
  readonly to?: number;
  readonly wave?: OscillatorType;
  /** Low-pass, Hz. */
  readonly soft?: number;
}

interface Hiss extends Envelope {
  readonly type: BiquadFilterType;
  readonly pitch: number;
  readonly to?: number;
  readonly q?: number;
}

/** A gain with attack and release, routed to `bus`. Returns its input and the start and stop times. */
const envelope = (desk: Desk, bus: AudioNode, e: Envelope): { input: GainNode; start: number; stop: number } => {
  const { ctx } = desk;
  const start = ctx.currentTime + (e.at ?? 0);
  const stop = start + e.length;
  let out = bus;
  if (e.pan !== undefined) {
    const panner = ctx.createStereoPanner();
    panner.pan.value = e.pan;
    panner.connect(bus);
    out = panner;
  }
  const input = gainTo(ctx, 0, out);
  const attack = Math.min(e.attack ?? 0.005, e.length / 2);
  const release = Math.min(e.release ?? e.length * 0.6, e.length - attack);
  input.gain.setValueAtTime(0, start);
  input.gain.linearRampToValueAtTime(e.gain, start + attack);
  input.gain.setValueAtTime(e.gain, stop - release);
  input.gain.linearRampToValueAtTime(0, stop);
  return { input, start, stop };
};

export const tone = (desk: Desk, bus: AudioNode, t: Tone): void => {
  const { input, start, stop } = envelope(desk, bus, t);
  const osc = desk.ctx.createOscillator();
  osc.type = t.wave ?? 'sine';
  osc.frequency.setValueAtTime(t.pitch, start);
  if (t.to !== undefined) osc.frequency.exponentialRampToValueAtTime(t.to, stop);
  osc.connect(t.soft === undefined ? input : filter(desk.ctx, 'lowpass', t.soft, 0.5, input));
  osc.start(start);
  osc.stop(stop + 0.02);
  osc.onended = () => input.disconnect();
};

export const hiss = (desk: Desk, bus: AudioNode, h: Hiss): void => {
  const { input, start, stop } = envelope(desk, bus, h);
  const f = filter(desk.ctx, h.type, h.pitch, h.q ?? 1, input);
  if (h.to !== undefined) {
    f.frequency.setValueAtTime(h.pitch, start);
    f.frequency.exponentialRampToValueAtTime(h.to, stop);
  }
  const source = desk.ctx.createBufferSource();
  source.buffer = desk.noise;
  source.connect(f);
  source.start(start, Math.random() * (desk.noise.duration - h.length - 0.1), h.length + 0.02);
  source.onended = () => input.disconnect();
};

// Race control: electronic tones from the club's loudspeaker.
export const countdownBeep = (desk: Desk): void => {
  tone(desk, desk.effects, { pitch: 880, length: 0.16, gain: 0.3, release: 0.05 });
  tone(desk, desk.effects, { pitch: 1760, length: 0.16, gain: 0.06, release: 0.05 });
};
/** The one clear tone that starts a main. */
export const startTone = (desk: Desk): void => {
  tone(desk, desk.effects, { pitch: 1320, length: 0.85, gain: 0.4, release: 0.12 });
  tone(desk, desk.effects, { pitch: 2640, length: 0.85, gain: 0.08, release: 0.12 });
  tone(desk, desk.effects, { pitch: 660, length: 0.85, gain: 0.12, release: 0.12 });
};
/** A short call for one car in a staggered start. */
export const callTone = (desk: Desk, own: boolean): void =>
  tone(desk, desk.effects, { pitch: own ? 1320 : 1100, length: 0.14, gain: own ? 0.3 : 0.14, release: 0.05 });
export const buzzer = (desk: Desk): void => {
  for (const pitch of [146, 154])
    tone(desk, desk.effects, { pitch, length: 0.7, gain: 0.22, wave: 'square', soft: 1500, release: 0.08 });
};
/** The timing loop reading a transponder. */
export const loopBeep = (desk: Desk, own: boolean, pan: number): void =>
  tone(desk, desk.effects, { pitch: own ? 2350 : 2000, length: 0.07, gain: own ? 0.16 : 0.05, release: 0.02, pan });
export const bestLapChime = (desk: Desk): void => {
  [1568, 1976, 2637].forEach((pitch, i) =>
    tone(desk, desk.effects, { pitch, at: 0.09 + i * 0.09, length: i === 2 ? 0.45 : 0.14, gain: 0.14, wave: 'triangle' }),
  );
};
/** Race control's finish signal: a long two-note tone, not a car horn. */
export const finishSignal = (desk: Desk): void => {
  for (const [at, pitch] of [[0, 988], [0.28, 988], [0.56, 1319]] as const) {
    const length = at === 0.56 ? 1.1 : 0.2;
    tone(desk, desk.effects, { pitch, at, length, gain: 0.3, release: 0.1 });
    tone(desk, desk.effects, { pitch: pitch * 1.5, at, length, gain: 0.06, release: 0.1 });
  }
};

/** The onlookers: claps and a swell of voices. `size` 0 is a few dozen people by the fence, 1 a full stand. */
export const crowd = (desk: Desk, strength: number, size: number): void => {
  const bus = desk.ambience;
  const claps = Math.round((10 + strength * 45) * (1 + size));
  for (let i = 0; i < claps; i++)
    hiss(desk, bus, {
      type: 'bandpass', pitch: 900 + Math.random() * 1700, q: 1.4, at: 0.1 + Math.random() ** 1.6 * (0.8 + strength * 1.8),
      length: 0.035, gain: 0.1 + Math.random() * 0.16, attack: 0.001, release: 0.028, pan: Math.random() * 1.6 - 0.8,
    });
  for (const [pitch, pan] of [[420, -0.5], [640, 0.4], [880, 0]] as const)
    hiss(desk, bus, { type: 'bandpass', pitch, to: pitch * 1.25, q: 4, length: 0.7 + strength, gain: 0.22 * strength * (0.8 + size * 0.9), attack: 0.25, pan });
};

export const uiSound = (desk: Desk, id: 'move' | 'accept' | 'back' | 'buy' | 'deny'): void => {
  const bus = desk.ui;
  if (id === 'move') tone(desk, bus, { pitch: 1900, to: 1600, length: 0.035, gain: 0.12 });
  else if (id === 'accept') {
    tone(desk, bus, { pitch: 760, length: 0.07, gain: 0.2, wave: 'triangle' });
    tone(desk, bus, { pitch: 1140, at: 0.055, length: 0.11, gain: 0.2, wave: 'triangle' });
  } else if (id === 'back') {
    tone(desk, bus, { pitch: 820, length: 0.06, gain: 0.18, wave: 'triangle' });
    tone(desk, bus, { pitch: 540, at: 0.05, length: 0.1, gain: 0.18, wave: 'triangle' });
  } else if (id === 'buy') {
    [990, 1320, 1980].forEach((pitch, i) => tone(desk, bus, { pitch, at: i * 0.07, length: 0.18, gain: 0.16, wave: 'triangle' }));
    hiss(desk, bus, { type: 'highpass', pitch: 5000, length: 0.12, gain: 0.08 });
  } else {
    tone(desk, bus, { pitch: 190, length: 0.09, gain: 0.2, wave: 'square', soft: 1200 });
    tone(desk, bus, { pitch: 150, at: 0.11, length: 0.14, gain: 0.2, wave: 'square', soft: 1000 });
  }
};

/** Suspension bottoming or a chassis slapping down. */
export const thump = (desk: Desk, strength: number, pan: number, level: number): void => {
  const g = Math.min(1, strength) * level;
  tone(desk, desk.effects, { pitch: 150, to: 55, length: 0.11, gain: 0.55 * g, pan });
  hiss(desk, desk.effects, { type: 'lowpass', pitch: 700, length: 0.09, gain: 0.5 * g, attack: 0.002, pan });
};
/** Polycarbonate against polycarbonate. */
export const bodyHit = (desk: Desk, strength: number, pan: number, level: number): void => {
  const g = Math.min(1, strength / 3) * level;
  hiss(desk, desk.effects, { type: 'bandpass', pitch: 950, q: 1.6, length: 0.08, gain: 0.8 * g, attack: 0.001, pan });
  tone(desk, desk.effects, { pitch: 2300 + Math.random() * 900, length: 0.03, gain: 0.12 * g, pan, wave: 'triangle' });
};
/** A car into the pipe or boards. */
export const wallHit = (desk: Desk, strength: number, pan: number, level: number): void => {
  const g = Math.min(1, strength / 4) * level;
  hiss(desk, desk.effects, { type: 'bandpass', pitch: 1500, to: 600, q: 0.9, length: 0.13, gain: 0.7 * g, attack: 0.001, pan });
  tone(desk, desk.effects, { pitch: 210, to: 90, length: 0.14, gain: 0.4 * g, pan });
};

// The pit wall.
export const fuelGun = (desk: Desk, seconds: number, level: number): void => {
  const bus = desk.effects;
  hiss(desk, bus, { type: 'bandpass', pitch: 4200, q: 8, length: 0.04, gain: 0.3 * level });
  hiss(desk, bus, { type: 'bandpass', pitch: 1500, to: 3400, q: 1.2, at: 0.05, length: seconds, gain: 0.14 * level, attack: 0.08, release: 0.15 });
  // The tank filling: bubbles that rise in pitch.
  for (let at = 0.12; at < seconds - 0.1; at += 0.08 + Math.random() * 0.06)
    tone(desk, bus, { pitch: 260 + 500 * (at / seconds) + Math.random() * 90, to: 700 + 600 * (at / seconds), at, length: 0.05, gain: 0.07 * level });
};
export const bodyClips = (desk: Desk, at: number, level: number): void => {
  for (const [delay, pitch] of [[0, 3900], [0.14, 4600]] as const) {
    tone(desk, desk.effects, { pitch, at: at + delay, length: 0.07, gain: 0.09 * level, wave: 'triangle' });
    hiss(desk, desk.effects, { type: 'highpass', pitch: 3500, at: at + delay, length: 0.025, gain: 0.2 * level, attack: 0.001 });
  }
};
/** Nylon giving way: a dry crack and the arm that rattles after it. */
export const armCrack = (desk: Desk, level: number): void => {
  hiss(desk, desk.effects, { type: 'highpass', pitch: 1500, q: 0.7, at: 0, length: 0.035, gain: 0.9 * level, attack: 0.0005 });
  hiss(desk, desk.effects, { type: 'bandpass', pitch: 620, q: 3, at: 0.012, length: 0.11, gain: 0.7 * level, attack: 0.001 });
  tone(desk, desk.effects, { pitch: 310, to: 130, at: 0.004, length: 0.09, gain: 0.35 * level });
  for (const [at, gain] of [[0.1, 0.3], [0.17, 0.18]] as const) hiss(desk, desk.effects, { type: 'bandpass', pitch: 1900, q: 4, at, length: 0.03, gain: gain * level, attack: 0.001 });
};

export const batteryConnector = (desk: Desk, at: number, level: number): void => {
  hiss(desk, desk.effects, { type: 'bandpass', pitch: 1200, q: 2, at, length: 0.05, gain: 0.55 * level, attack: 0.001 });
  tone(desk, desk.effects, { pitch: 420, to: 240, at: at + 0.02, length: 0.05, gain: 0.2 * level });
  // The speed controller arming.
  tone(desk, desk.effects, { pitch: 1900, at: at + 0.22, length: 0.07, gain: 0.07 * level });
  tone(desk, desk.effects, { pitch: 2550, at: at + 0.32, length: 0.09, gain: 0.07 * level });
};
