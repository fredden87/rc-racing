import type { EngineParams } from '../engine-core';
import { createEngineCore } from '../engine-core';

/** One car's motor in the audio graph. */
export interface EngineVoice {
  readonly node: AudioNode;
  set(params: EngineParams): void;
  dispose(): void;
}

export interface EngineFactory {
  create(seed: number): EngineVoice;
}

const NAME = 'tenths-engine';

const processorSource = (): string => `
const createCore = (${createEngineCore.toString()});
class TenthsEngine extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.done = false;
    this.core = createCore(sampleRate, options.processorOptions.seed);
    this.port.onmessage = (e) => {
      if (e.data === null) this.done = true;
      else this.core.set(e.data);
    };
  }
  process(inputs, outputs) {
    const channel = outputs[0] && outputs[0][0];
    if (channel) this.core.render(channel, channel.length);
    return !this.done;
  }
}
registerProcessor('${NAME}', TenthsEngine);
`;

const workletFactory = (ctx: BaseAudioContext): EngineFactory => ({
  create: (seed) => {
    const node = new AudioWorkletNode(ctx, NAME, { numberOfInputs: 0, outputChannelCount: [1], processorOptions: { seed } });
    return {
      node,
      set: (params) => node.port.postMessage(params),
      dispose: () => {
        node.port.postMessage(null);
        node.disconnect();
      },
    };
  },
});

/** The same synthesiser on the main thread, for browsers that will not load a worklet. */
const scriptFactory = (ctx: BaseAudioContext): EngineFactory => ({
  create: (seed) => {
    const core = createEngineCore(ctx.sampleRate, seed);
    // A generous buffer: rendering shares this thread, and a late block would be heard as a click.
    const node = ctx.createScriptProcessor(4096, 0, 1);
    node.onaudioprocess = (e) => {
      const out = e.outputBuffer.getChannelData(0);
      core.render(out, out.length);
    };
    return {
      node,
      set: (params) => core.set(params),
      dispose: () => {
        node.onaudioprocess = null;
        node.disconnect();
      },
    };
  },
});

/**
 * Loads the worklet from a Blob URL, then from a data URL (some browsers refuse blobs on file://),
 * and falls back to the main thread.
 */
export const loadEngines = async (ctx: BaseAudioContext): Promise<EngineFactory> => {
  if (!ctx.audioWorklet) return scriptFactory(ctx);
  const source = processorSource();
  const blob = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
  try {
    for (const url of [blob, `data:text/javascript;charset=utf-8,${encodeURIComponent(source)}`]) {
      try {
        await ctx.audioWorklet.addModule(url);
        return workletFactory(ctx);
      } catch {
        // Try the next way in.
      }
    }
    return scriptFactory(ctx);
  } finally {
    URL.revokeObjectURL(blob);
  }
};
