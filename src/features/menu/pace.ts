/** What the handicapper knows about the player: the pace of their latest race on each track. No DOM here. */
import type { PowerType } from '@/features/powertrain';
import type { LapLog, SessionConfig } from '@/features/race';

/** Clean laps it takes to judge somebody, the first from a standing start not counted. */
const ENOUGH = 2;
const MAX_NOTES = 48;
/** A lap race pace this much slower than a best lap on an empty track. */
export const RACE_PACE = 1.05;

export interface PaceBook {
  /** Average clean lap of the latest race there, null if there was none. */
  of(trackId: string, power: PowerType, weather: SessionConfig['weather']): number | null;
  /** Notes a race. Too few clean laps change nothing. */
  note(config: Pick<SessionConfig, 'trackId' | 'weather'>, power: PowerType, laps: readonly LapLog[]): boolean;
  dump(): unknown;
  load(data: unknown): void;
  reset(): void;
}

const keyOf = (trackId: string, power: PowerType, weather: SessionConfig['weather']): string => `${trackId}|${power}|${weather ?? 'dry'}`;

export const createPaceBook = (): PaceBook => {
  let notes = new Map<string, number>();
  return {
    of: (trackId, power, weather) => notes.get(keyOf(trackId, power, weather)) ?? null,
    note: ({ trackId, weather }, power, laps) => {
      const clean = laps.slice(1).filter((l) => l.note === 'clean');
      if (clean.length < ENOUGH) return false;
      const key = keyOf(trackId, power, weather);
      notes.delete(key);
      notes.set(key, clean.reduce((sum, l) => sum + l.time, 0) / clean.length);
      for (const old of [...notes.keys()].slice(0, Math.max(0, notes.size - MAX_NOTES))) notes.delete(old);
      return true;
    },
    dump: () => ({ laps: Object.fromEntries(notes) }),
    load: (data) => {
      const laps = typeof data === 'object' && data !== null ? (data as Record<string, unknown>)['laps'] : null;
      if (typeof laps !== 'object' || laps === null) throw new Error('invalid pace book');
      const read = Object.entries(laps).map(([key, time]): [string, number] => {
        if (!/^[a-z0-9-]{1,40}\|(electric|nitro)\|(dry|wet)$/.test(key) || typeof time !== 'number' || !(time > 1 && time < 600)) throw new Error('invalid pace');
        return [key, time];
      });
      if (read.length > MAX_NOTES) throw new Error('too many paces');
      notes = new Map(read);
    },
    reset: () => notes.clear(),
  };
};
