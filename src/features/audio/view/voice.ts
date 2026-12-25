/** The voice of race control: whatever voice the computer has for itself. None is downloaded, and voices that speak over the network stay out. */
import type { Call } from '../caller';

export interface Voice {
  /**
   * Has the browser look up its voices, which takes some of them a moment. Not before a race: Firefox on a Linux
   * without speech puts a bar over the page as soon as it is asked.
   */
  prepare(): void;
  say(call: Call, volume: number): void;
  hush(): void;
}

/** Clear announcers first, by the names systems give them. The rest of a Mac's list has bells and whispers in it. */
const KNOWN = ['Daniel', 'Samantha', 'Karen', 'Moira', 'Tessa', 'Rishi', 'Alex', 'David', 'Mark', 'Zira', 'Hazel', 'George', 'English'];
/** A call that has waited longer than this is no news any more, s. */
const STALE = 2.5;

const choose = (voices: readonly SpeechSynthesisVoice[]): SpeechSynthesisVoice | null => {
  const english = voices.filter((v) => v.localService && /^en\b/i.test(v.lang));
  for (const name of KNOWN) {
    const known = english.find((v) => v.name.includes(name));
    if (known) return known;
  }
  return english.find((v) => v.default) ?? null;
};

export const createVoice = (): Voice => {
  let synth: SpeechSynthesis | null = null;
  let speaking: SpeechSynthesisUtterance | null = null;
  let waiting: { readonly call: Call; readonly volume: number; readonly since: number } | null = null;

  const speak = (call: Call, volume: number): void => {
    const voice = synth && choose(synth.getVoices());
    if (!synth || !voice) return;
    const words = new SpeechSynthesisUtterance(call.text);
    words.voice = voice;
    words.lang = voice.lang;
    words.volume = volume;
    words.rate = 1.12;
    const done = (): void => {
      if (speaking !== words) return;
      speaking = null;
      const next = waiting;
      waiting = null;
      if (next && performance.now() - next.since < STALE * 1000) speak(next.call, next.volume);
    };
    words.onend = done;
    words.onerror = done;
    speaking = words;
    synth.speak(words);
  };
  const hush = (): void => {
    waiting = null;
    if (!speaking) return;
    speaking = null;
    synth?.cancel();
  };

  const prepare = (): void => {
    if (synth || typeof speechSynthesis === 'undefined') return;
    synth = speechSynthesis;
    synth.getVoices();
  };

  return {
    prepare,
    say: (call, volume) => {
      if (volume <= 0) return;
      prepare();
      if (speaking && !call.urgent) {
        // Only the latest news waits.
        waiting = { call, volume, since: performance.now() };
        return;
      }
      hush();
      speak(call, volume);
    },
    hush,
  };
};
