/** The menu music: a slow, sparse club-night groove, written note by note so it never repeats exactly. */

export type GrooveVoice = 'kick' | 'rim' | 'hat' | 'bass' | 'pad' | 'pluck';

export interface GrooveNote {
  readonly voice: GrooveVoice;
  /** Hz. Unused by the drums. */
  readonly pitch: number;
  /** Length in sixteenths. */
  readonly length: number;
  readonly gain: number;
}

export const BPM = 88;
export const SIXTEENTH = 60 / BPM / 4;
const BAR = 16;

const midi = (n: number): number => 440 * 2 ** ((n - 69) / 12);

/** Root and chord tones per bar: D minor 9, B flat major 7, F major 7, C add 9. */
const CHORDS = [
  { root: 38, tones: [53, 57, 60, 64] },
  { root: 34, tones: [53, 57, 58, 62] },
  { root: 41, tones: [52, 57, 60, 64] },
  { root: 36, tones: [52, 55, 62, 64] },
] as const;

const chance = (a: number, b: number): number => {
  let h = Math.imul(a + 1, 374761393) ^ Math.imul(b + 7, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/** Every note that starts on sixteenth number `step`. */
export const grooveStep = (step: number): GrooveNote[] => {
  const notes: GrooveNote[] = [];
  const bar = Math.floor(step / BAR);
  const at = step % BAR;
  const chord = CHORDS[bar % CHORDS.length] ?? CHORDS[0];
  // Every eighth bar the drums drop away for a breath.
  const breath = bar % 8 === 7;
  if (!breath && (at === 0 || at === 8 || (at === 11 && chance(bar, at) < 0.3))) notes.push({ voice: 'kick', pitch: 0, length: 2, gain: at === 11 ? 0.45 : 0.8 });
  if (!breath && (at === 4 || at === 12)) notes.push({ voice: 'rim', pitch: 0, length: 1, gain: 0.4 });
  if (at % 2 === 0 && chance(bar, at + 20) < 0.85) notes.push({ voice: 'hat', pitch: 0, length: 1, gain: at % 4 === 2 ? 0.3 : 0.16 });
  if (at === 0) {
    notes.push({ voice: 'bass', pitch: midi(chord.root), length: 5, gain: 0.7 });
    for (const t of chord.tones) notes.push({ voice: 'pad', pitch: midi(t), length: BAR, gain: 0.14 });
  }
  if (at === 10) notes.push({ voice: 'bass', pitch: midi(chord.root + (chance(bar, 3) < 0.5 ? 7 : 12)), length: 3, gain: 0.45 });
  if (bar >= 2 && at % 2 === 0 && chance(bar, at + 40) < 0.16) {
    const tone = chord.tones[Math.floor(chance(bar, at + 60) * chord.tones.length)] ?? chord.tones[0];
    notes.push({ voice: 'pluck', pitch: midi(tone + 12), length: 3, gain: 0.3 });
  }
  return notes;
};
