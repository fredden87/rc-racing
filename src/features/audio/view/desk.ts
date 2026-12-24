/** The mixing desk: buses, limiter, hall reverb and the noise every other sound is carved from. */

export interface Desk {
  readonly ctx: BaseAudioContext;
  /** Everything that belongs to the track. Silenced while paused. */
  readonly world: GainNode;
  readonly engine: GainNode;
  readonly effects: GainNode;
  readonly ambience: GainNode;
  readonly music: GainNode;
  readonly ui: GainNode;
  readonly master: GainNode;
  /** Wet level of the room. */
  readonly reverb: GainNode;
  /** Long white noise, looped by whoever needs a hiss. */
  readonly noise: AudioBuffer;
  /** Sparse clicks: grit hitting the wheel wells. */
  readonly grit: AudioBuffer;
}

const NOISE_SECONDS = 5;

export const createDesk = (ctx: BaseAudioContext): Desk => {
  const gain = (value: number, to: AudioNode): GainNode => {
    const g = ctx.createGain();
    g.gain.value = value;
    g.connect(to);
    return g;
  };
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -10;
  limiter.knee.value = 6;
  limiter.ratio.value = 14;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.2;
  limiter.connect(ctx.destination);
  // The compressor adds its own make-up gain, so leave room in front of the output.
  const trim = gain(0.8, limiter);
  const master = gain(0.64, trim);
  const world = gain(1, master);
  const engine = gain(0.64, world);
  const effects = gain(0.64, world);
  const ambience = gain(0.36, world);
  const music = gain(0.2, master);
  const ui = gain(0.49, master);

  const rate = ctx.sampleRate;
  const noise = ctx.createBuffer(1, rate * NOISE_SECONDS, rate);
  const white = noise.getChannelData(0);
  for (let i = 0; i < white.length; i++) white[i] = Math.random() * 2 - 1;
  const grit = ctx.createBuffer(1, rate * NOISE_SECONDS, rate);
  const clicks = grit.getChannelData(0);
  for (let n = 0; n < 420 * NOISE_SECONDS; n++) {
    const at = Math.floor(Math.random() * (clicks.length - 200));
    const size = Math.random() ** 3;
    const length = 20 + Math.floor(Math.random() * 90);
    for (let i = 0; i < length; i++) clicks[at + i] = (clicks[at + i] ?? 0) + (Math.random() * 2 - 1) * size * (1 - i / length) ** 2;
  }

  // A sports hall: a short, dense tail that dies away.
  const tail = ctx.createBuffer(2, Math.floor(rate * 1.3), rate);
  for (let channel = 0; channel < 2; channel++) {
    const d = tail.getChannelData(channel);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3 * Math.min(1, i / (rate * 0.012));
  }
  const room = ctx.createConvolver();
  room.buffer = tail;
  const reverb = gain(0, master);
  room.connect(reverb);
  engine.connect(room);
  effects.connect(room);

  return { ctx, world, engine, effects, ambience, music, ui, master, reverb, noise, grit };
};

/** A looping player of one of the desk's buffers, started at a random point. */
export const loop = (desk: Desk, buffer: AudioBuffer, to: AudioNode, rate = 1): AudioBufferSourceNode => {
  const source = desk.ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  source.playbackRate.value = rate;
  source.connect(to);
  source.start(0, Math.random() * buffer.duration);
  return source;
};

export const filter = (ctx: BaseAudioContext, type: BiquadFilterType, frequency: number, q: number, to: AudioNode): BiquadFilterNode => {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = frequency;
  f.Q.value = q;
  f.connect(to);
  return f;
};

export const gainTo = (ctx: BaseAudioContext, value: number, to: AudioNode): GainNode => {
  const g = ctx.createGain();
  g.gain.value = value;
  g.connect(to);
  return g;
};

/** Moves a parameter without a step. */
export const glide = (desk: Desk, param: AudioParam, value: number, seconds = 0.04): void => {
  param.setTargetAtTime(value, desk.ctx.currentTime, seconds);
};
