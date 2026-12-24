import type { Recorder } from './recorder';
import { REPLAY_HZ } from './recorder';

export type MomentKind = 'jump' | 'overtake' | 'contact';

/** Something worth a camera. */
export interface Moment {
  readonly kind: MomentKind;
  /** Seconds from the oldest held frame: take-off, pass or hit. */
  readonly time: number;
  /** Landing for a jump, the same as `time` otherwise. */
  readonly end: number;
  readonly car: number;
  /** Air time in seconds, places gained or closing speed in m/s. */
  readonly strength: number;
}

const BIG_AIR = 0.3;
/** A pass only counts if it sticks this long. */
const HOLD = 0.6;
/** The first seconds of a grid start shuffle the order without anyone passing anyone. */
const SETTLE = 6;
const HARD_HIT = 1.2;

export const findMoments = (recorder: Recorder): Moment[] => {
  const moments: Moment[] = [];
  const { frames, cars } = recorder;
  const hold = Math.round(HOLD * REPLAY_HZ);
  for (let car = 0; car < cars; car++) {
    let peak = 0;
    let landed = 0;
    for (let i = 0; i <= frames; i++) {
      const air = i < frames ? recorder.airTimeAt(i, car) : 0;
      // Air time only rises while flying, so a drop ends the jump.
      if (air > 0 && air >= peak) {
        peak = air;
        landed = i;
        continue;
      }
      if (peak >= BIG_AIR) {
        const end = landed / REPLAY_HZ;
        moments.push({ kind: 'jump', time: Math.max(0, end - peak), end, car, strength: peak });
      }
      peak = air;
      landed = i;
    }
    for (let i = Math.round(SETTLE * REPLAY_HZ); i + hold < frames; i++) {
      const now = recorder.placeAt(i, car);
      if (now >= recorder.placeAt(i - 1, car)) continue;
      let stuck = true;
      for (let k = 1; k <= hold && stuck; k++) stuck = recorder.placeAt(i + k, car) <= now;
      if (!stuck) continue;
      const time = i / REPLAY_HZ;
      moments.push({ kind: 'overtake', time, end: time, car, strength: recorder.placeAt(i - 1, car) - now });
      i += hold;
    }
  }
  for (const e of recorder.events())
    if ((e.kind === 'wall' || e.kind === 'car') && e.speed >= HARD_HIT)
      moments.push({ kind: 'contact', time: e.time, end: e.time, car: e.car, strength: e.speed });
  return moments.sort((a, b) => a.time - b.time);
};
