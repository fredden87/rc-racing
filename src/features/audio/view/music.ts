/** Plays the menu groove a little ahead of time on the music bus. */
import type { GrooveNote } from '../groove';
import { grooveStep, SIXTEENTH } from '../groove';
import type { Desk } from './desk';
import { gainTo, glide } from './desk';
import { hiss, tone } from './sfx';

const AHEAD = 0.25;

export interface Music {
  update(on: boolean): void;
}

export const createMusic = (desk: Desk): Music => {
  const out = gainTo(desk.ctx, 0, desk.music);
  let step = 0;
  let next = 0;
  let playing = false;

  const play = (n: GrooveNote, at: number): void => {
    const length = n.length * SIXTEENTH;
    if (n.voice === 'kick') tone(desk, out, { pitch: 120, to: 45, at, length: 0.18, gain: n.gain * 0.8 });
    else if (n.voice === 'rim') hiss(desk, out, { type: 'bandpass', pitch: 1800, q: 3, at, length: 0.08, gain: n.gain * 0.6, attack: 0.001 });
    else if (n.voice === 'hat') hiss(desk, out, { type: 'highpass', pitch: 7500, at, length: 0.04, gain: n.gain * 0.35, attack: 0.001 });
    else if (n.voice === 'bass') tone(desk, out, { pitch: n.pitch, at, length, gain: n.gain * 0.5, wave: 'triangle', soft: 500, attack: 0.012, release: length * 0.4 });
    else if (n.voice === 'pad') tone(desk, out, { pitch: n.pitch, at, length, gain: n.gain * 0.5, wave: 'sawtooth', soft: 900, attack: 0.5, release: 0.6 });
    else tone(desk, out, { pitch: n.pitch, at, length, gain: n.gain * 0.45, wave: 'triangle', attack: 0.008, release: length * 0.8, pan: Math.random() * 0.8 - 0.4 });
  };

  return {
    update: (on) => {
      const now = desk.ctx.currentTime;
      if (on !== playing) {
        playing = on;
        glide(desk, out.gain, on ? 1 : 0, on ? 0.5 : 0.15);
        if (on) next = now + 0.1;
      }
      if (!playing) return;
      // After a suspended spell, start again from now rather than replaying what was missed.
      if (next < now) next = now + 0.05;
      while (next < now + AHEAD) {
        for (const n of grooveStep(step)) play(n, next - now);
        step++;
        next += SIXTEENTH;
      }
    },
  };
};
