/**
 * The motor synthesiser, one instance per car. It is pure arithmetic on samples, so the same code
 * runs in the AudioWorklet, in the main-thread fallback and in an offline test.
 *
 * `createEngineCore` is also sent to the worklet as source text: it must not reference anything
 * outside its own body.
 */

/** What the synthesiser follows. Values are smoothed sample by sample, so they may jump. */
export interface EngineParams {
  /** 0 = nitro, 1 = electric. */
  kind: number;
  rpm: number;
  /** 0..1 as the motor sees it. */
  throttle: number;
  load: number;
  /** 0..1 clutch engagement. */
  clutch: number;
  gear: number;
  /** Playback pitch: Doppler and slow motion. */
  pitch: number;
  /** 0..1 starter motor turning. */
  crank: number;
  /** 1 while the engine fires, 0 when it is off. */
  firing: number;
  /** 0..1 share of cycles that fail to fire, for a cold engine coughing into life. */
  misfire: number;
  /** 0..1 output. At 0 the voice costs next to nothing. */
  level: number;
  idleRpm: number;
  peakRpm: number;
}

export interface EngineCore {
  set(params: Readonly<EngineParams>): void;
  render(out: Float32Array, count: number): void;
}

export function createEngineCore(sampleRate: number, seed: number): EngineCore {
  const TAU = Math.PI * 2;
  const step = 1 / sampleRate;
  let noiseState = (Math.imul(seed + 1, 0x9e3779b1) >>> 0) | 1;
  const random = (): number => {
    noiseState ^= noiseState << 13;
    noiseState ^= noiseState >>> 17;
    noiseState ^= noiseState << 5;
    return (noiseState >>> 0) / 4294967296;
  };
  const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
  const smooth = (a: number, b: number, v: number): number => {
    const t = clamp01((v - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
  /** A resonance: trapezoidal state-variable filter, band output with unity peak gain. */
  const resonator = (frequency: number, q: number): ((x: number) => number) => {
    const g = Math.tan((Math.PI * Math.min(frequency, sampleRate * 0.45)) / sampleRate);
    const k = 1 / q;
    const a1 = 1 / (1 + g * (g + k));
    const a2 = g * a1;
    const a3 = g * a2;
    let s1 = 0;
    let s2 = 0;
    return (x) => {
      const v3 = x - s2;
      const v1 = a1 * s1 + a2 * v3;
      const v2 = s2 + a2 * s1 + a3 * v3;
      s1 = 2 * v1 - s1;
      s2 = 2 * v2 - s2;
      return v1 * k;
    };
  };
  const follow = (seconds: number): number => 1 - Math.exp(-step / seconds);

  const target = {
    kind: 0, rpm: 0, throttle: 0, load: 0, clutch: 0, gear: 1, pitch: 1,
    crank: 0, firing: 0, misfire: 0, level: 0, idleRpm: 7000, peakRpm: 27000,
  };
  const kRpm = follow(0.012);
  const kFast = follow(0.025);
  const kLevel = follow(0.03);
  const dipDecay = Math.exp(-step / 0.06);
  let rpm = 0;
  let throttle = 0;
  let load = 0;
  let clutch = 0;
  let pitch = 1;
  let crank = 0;
  let firing = 0;
  let level = 0;
  let gear = 1;
  let dip = 0;

  // The tuned pipe is a fixed length of tube: its resonances do not move with the revs.
  let tunedFor = 0;
  let pipe1 = resonator(450, 4);
  let pipe2 = resonator(905, 6);
  let pipe3 = resonator(1760, 5);
  const rasp = resonator(3300, 1.6);
  const mesh = resonator(2600, 3);

  let phase = 0;
  let amplitude = 1;
  let jitter = 1;
  let whine = 0;
  let starter = 0;
  let wobble = 0;
  let pwm = 0;
  let lastNoise = 0;
  let dcIn = 0;
  let dcOut = 0;

  /** One revolution of a two-stroke has begun: decide how well this charge burns. */
  const newCycle = (): void => {
    const off = 1 - clamp01(throttle * 1.5);
    const idling = 1 - smooth(target.idleRpm * 1.1, target.idleRpm * 2.2, rpm);
    const overrun = off * smooth(target.idleRpm * 1.5, target.idleRpm * 2.8, rpm);
    jitter = 1 + (random() - 0.5) * (0.015 + 0.09 * idling + 0.06 * overrun);
    if (random() < target.misfire) amplitude = 0.05;
    else if (random() < overrun * 0.42) amplitude = 0.12 + random() * 0.25;
    else if (overrun > 0.6 && random() < 0.03) amplitude = 1.7;
    else amplitude = 1 - random() * (0.1 + 0.32 * idling + 0.22 * overrun);
  };

  const nitro = (noise: number): number => {
    phase += (rpm / 60) * pitch * jitter * step;
    if (phase >= 1) {
      phase -= Math.floor(phase);
      newCycle();
    }
    // The exhaust port opens for part of each turn: a soft-edged pressure pulse with gas noise in it.
    const width = 0.3 + 0.12 * (1 - throttle);
    let pulse = 0;
    if (phase < width) {
      const s = Math.sin((Math.PI * phase) / width);
      pulse = s * s;
    }
    const exhaust = amplitude * pulse * (1 + noise * (0.2 + 0.45 * throttle));
    const onPipe = smooth(target.peakRpm * 0.55, target.peakRpm * 0.93, rpm) * clamp01(throttle * 1.3);
    const resonance =
      pipe1(exhaust) * 1.2 + pipe2(exhaust) * (0.8 + 0.9 * onPipe) + pipe3(exhaust) * (0.35 + 1.3 * onPipe);
    const scream =
      onPipe * amplitude *
      (Math.sin(TAU * 2 * phase) * 0.2 + Math.sin(TAU * 3 * phase) * 0.14 + Math.sin(TAU * 5 * phase) * 0.07);
    const edge = rasp(exhaust + noise * 0.05) * (0.25 + onPipe * 0.9);
    const rattle = (noise - lastNoise) * 0.02 * clamp01(rpm / target.peakRpm);
    const drive = 1.3 + 1.6 * throttle;
    const raw = (exhaust * 0.5 + resonance + edge * 0.6 + scream) * drive;
    const shaped = raw / (1 + Math.abs(raw));
    const volume =
      (0.45 + 0.15 * smooth(target.idleRpm, target.peakRpm, rpm) + 0.25 * load + 0.15 * throttle) *
      (1 - 0.6 * dip) * firing;

    whine += (rpm / 60) * pitch * 6.5 * step;
    whine -= Math.floor(whine);
    const bell = Math.sin(TAU * whine) * 0.028 * clutch * smooth(target.idleRpm * 1.4, target.peakRpm, rpm);

    let start = 0;
    if (crank > 0.001) {
      wobble += 11 * step;
      wobble -= Math.floor(wobble);
      starter += (235 + 45 * Math.sin(TAU * wobble)) * pitch * step;
      starter -= Math.floor(starter);
      start =
        (Math.sin(TAU * starter) + 0.5 * Math.sin(TAU * 3 * starter) + 0.25 * Math.sin(TAU * 7 * starter) + noise * 0.35) *
        crank * 0.16;
    }
    return shaped * volume + (bell + rattle) * firing + start;
  };

  const electric = (noise: number): number => {
    // Shaft speed. A two-pole brushless motor commutates six times a turn.
    phase += (rpm / 60) * pitch * step;
    phase -= Math.floor(phase);
    const rel = clamp01(rpm / 30000);
    const turning = smooth(300, 5000, rpm);
    const motor =
      Math.sin(TAU * phase) * 0.12 + Math.sin(TAU * 2 * phase) * 0.16 + Math.sin(TAU * 6 * phase) * 0.5 +
      Math.sin(TAU * 12 * phase) * 0.2 * load;
    // A rotor is never quite in balance: every turn of the shaft is felt in the whine and roughens it.
    const uneven = 1 + 0.3 * Math.sin(TAU * phase + 0.7);
    const whining = motor * uneven * turning * (0.16 + 0.34 * load + 0.16 * rel);
    // The controller's switching tone: loud while it pushes hard at low revs.
    pwm += (5600 + 2600 * rel + 900 * load) * pitch * step;
    pwm -= Math.floor(pwm);
    const controller = Math.sin(TAU * pwm) * load * (1 - 0.7 * rel) * 0.07 * (0.75 + 0.25 * Math.sin(TAU * 6 * phase));
    const gears = (Math.sin(TAU * 15 * phase) * 0.09 + mesh(noise) * 0.45) * rel * (0.35 + 0.65 * load);
    // Off the throttle the drag brake pushes current back: the same whine, thinner, on its way down.
    const dragging = (1 - clamp01(throttle * 10)) * smooth(2500, 9000, rpm);
    const whistle = (Math.sin(TAU * 6 * phase) * 0.1 + Math.sin(TAU * 18 * phase) * 0.035) * dragging;
    // Well below a nitro engine, so that tyres and gravel carry.
    return (whining + controller + gears + whistle) * 0.45;
  };

  return {
    set: (p) => {
      Object.assign(target, p);
      if (p.kind === 0 && p.peakRpm !== tunedFor) {
        tunedFor = p.peakRpm;
        const f = p.peakRpm / 60;
        pipe1 = resonator(f, 4);
        pipe2 = resonator(f * 2.01, 6);
        pipe3 = resonator(f * 3.9, 5);
      }
      if (p.gear !== gear) {
        // A two-speed change: the drive lets go for a moment.
        gear = p.gear;
        dip = 1;
      }
    },
    render: (out, count) => {
      if (level < 1e-4 && target.level <= 0) {
        level = 0;
        out.fill(0, 0, count);
        return;
      }
      for (let i = 0; i < count; i++) {
        rpm += (target.rpm - rpm) * kRpm;
        throttle += (target.throttle - throttle) * kFast;
        load += (target.load - load) * kFast;
        clutch += (target.clutch - clutch) * kFast;
        pitch += (target.pitch - pitch) * kFast;
        crank += (target.crank - crank) * kLevel;
        firing += (target.firing - firing) * kLevel;
        level += (target.level - level) * kLevel;
        dip *= dipDecay;
        const noise = random() * 2 - 1;
        const x = target.kind === 0 ? nitro(noise) : electric(noise);
        lastNoise = noise;
        dcOut = x - dcIn + 0.996 * dcOut;
        dcIn = x;
        out[i] = Math.tanh(dcOut * 1.1) * 0.9 * level;
      }
    },
  };
}
