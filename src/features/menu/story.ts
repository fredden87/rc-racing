/** The race in one sentence: by how much it was won or lost, and what decided it. No DOM here. */
import { ordinal } from '@/shared';
import type { LapLog, ResultRow } from '@/features/race';
import { readLaps } from './laps';

/** Closer than this and nobody at the track could have said who it was, s. */
const PHOTO = 0.3;

const BLAME: Readonly<Record<LapLog['note'], string>> = { clean: '', stop: ', with the pit stop,', marshal: ', waiting for a marshal,' };

const laps = (n: number): string => (n === 1 ? 'a lap' : `${n} laps`);

/** For the player of a main. Null when there is nothing to compare with: alone, or without a flag. */
export const raceStory = (rows: readonly ResultRow[]): string | null => {
  const me = rows.find((r) => r.isPlayer);
  if (!me || me.time === null) return null;
  const mine = me.time;
  if (rows.some((r) => r.out !== undefined)) {
    const next = rows.find((r) => r.place === (me.place === 1 ? 2 : me.place - 1));
    if (!next) return null;
    return me.place === 1 ? `${next.name} was the last to go.` : `Last over the line on lap ${me.out ?? me.laps}, behind ${next.name}.`;
  }
  if (me.place === 1) {
    const second = rows.find((r) => r.place === 2);
    if (!second) return null;
    if (second.laps < me.laps) return `${second.name} was ${laps(me.laps - second.laps)} down in second.`;
    if (second.time === null) return null;
    const margin = second.time - mine;
    return margin < PHOTO ? `A photo finish: ${margin.toFixed(3)} s ahead of ${second.name}.` : `${margin.toFixed(1)} s ahead of ${second.name}.`;
  }
  const ahead = rows.find((r) => r.place === me.place - 1);
  if (!ahead) return null;
  if (me.penalty > 0) {
    // What the clock alone would have made of it.
    const place = 1 + rows.filter((r) => r !== me && (r.laps > me.laps || (r.laps === me.laps && r.time !== null && r.time < mine - me.penalty))).length;
    if (place < me.place) return `Without the ${me.penalty} s penalty you were ${ordinal(place)}.`;
  }
  if (ahead.laps > me.laps) return `${ahead.name} was ${laps(ahead.laps - me.laps)} further.`;
  if (ahead.time === null) return null;
  const gap = mine - ahead.time;
  const { worst } = readLaps(me.lapLog);
  if (worst && worst.loss > gap) return `${gap < PHOTO ? gap.toFixed(3) : gap.toFixed(1)} s behind ${ahead.name}. Lap ${worst.lap}${BLAME[worst.note]} cost you ${worst.loss.toFixed(1)} s, and with it the place.`;
  return gap < PHOTO ? `A photo finish: ${gap.toFixed(3)} s behind ${ahead.name}.` : `${gap.toFixed(1)} s behind ${ahead.name}.`;
};
