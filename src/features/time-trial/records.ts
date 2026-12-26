import { CARS } from '@/features/cars';
import type { PowerType } from '@/features/powertrain';
import { LONGEST_NAME } from '@/features/race';
import { tidyText } from '@/shared';
import { baseOf, findTrack } from '@/features/tracks';
import { decodeGhost, MAX_LAP_SECONDS, SAMPLE_HZ } from './codec';
import type { TrialRecord } from './types';

/** A best lap as it is kept: who drove what, and the recorded line. */
export interface StoredRecord extends TrialRecord {
  readonly livery: string;
  readonly number: number;
  /** The shape the track had, on a layout of the player's own: a lap of another shape is no lap of this one. */
  readonly shape?: string;
  /** Encoded poses, see codec.ts. */
  readonly ghost: string;
}

const MAX_RECORDS = 80;
/** Of layouts of the player's own: the oldest go first, as layouts come and go. */
const MAX_OWN = 24;
const isOwn = (name: string): boolean => name.startsWith('own-');

export interface RecordStore {
  get(trackId: string, power: PowerType): StoredRecord | null;
  /** Keeps the lap if it beats the one held. */
  offer(trackId: string, power: PowerType, lap: StoredRecord): boolean;
  /** Holds this lap whatever was there. */
  put(trackId: string, power: PowerType, lap: StoredRecord): void;
  dump(): unknown;
  /** Replaces everything with stored data. Throws, changing nothing, if any of it is not valid. */
  load(data: unknown): void;
  reset(): void;
}

const fail = (what: string): never => {
  throw new Error(`invalid time trial save: ${what}`);
};
const object = (v: unknown, what: string): Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : fail(what);

/** Checks a stored lap. Throws if any of it is not valid. */
export const parseRecord = (value: unknown): StoredRecord => {
  const o = object(value, 'record');
  const { time, carId, livery, number, ghost, shape, driver } = o;
  if (typeof time !== 'number' || !(time > 1 && time <= MAX_LAP_SECONDS)) return fail('time');
  if (typeof carId !== 'string' || !CARS.some((c) => c.id === carId)) return fail('car');
  if (typeof livery !== 'string' || livery.length > 40) return fail('livery');
  if (typeof number !== 'number' || !Number.isInteger(number) || number < 0 || number > 99) return fail('number');
  if (typeof ghost !== 'string') return fail('ghost');
  // The samples have to cover the lap they claim to be.
  if (Math.abs(decodeGhost(ghost).count - time * SAMPLE_HZ) > 4) return fail('ghost length');
  if (shape !== undefined && (typeof shape !== 'string' || !/^[a-z0-9-]{3,20}$/.test(shape))) return fail('shape');
  if (driver !== undefined && typeof driver !== 'string') return fail('driver');
  const name = tidyText(driver ?? '', LONGEST_NAME);
  return { time, carId, livery, number, ghost, ...(shape !== undefined && { shape }), ...(name && { driver: name }) };
};

/** Grows when a track is laid out anew: a lap of the old layout is no lap of the new one. */
export const RECORDS_VERSION = 7;
/** The tracks laid anew with each version. */
const RELAID: Readonly<Record<number, string>> = { 2: 'quayside', 3: 'lanternfield', 4: 'backyard', 5: 'saltpan', 6: 'backyard', 7: 'lanternfield' };

/** Whether a track was laid anew after this version. */
export const relaidSince = (trackId: string, version: number): boolean => Object.entries(RELAID).some(([v, id]) => id === baseOf(trackId) && Number(v) > version);

/** Takes the laps off a track that changed with the version after `from`. */
export const migrateRecords = (data: unknown, from: number): unknown => {
  const records = Object.entries(object(object(data, 'data')['records'], 'records'));
  return { records: Object.fromEntries(records.filter(([name]) => baseOf(name.split('|')[0] ?? '') !== RELAID[from + 1])) };
};

export const createRecordStore = (): RecordStore => {
  let records = new Map<string, StoredRecord>();
  const key = (trackId: string, power: PowerType): string => `${trackId}|${power}`;
  const get = (trackId: string, power: PowerType): StoredRecord | null => {
    const lap = records.get(key(trackId, power));
    return lap && lap.shape === findTrack(trackId)?.shape ? lap : null;
  };
  const put = (trackId: string, power: PowerType, lap: StoredRecord): void => {
    const shape = findTrack(trackId)?.shape;
    const name = key(trackId, power);
    records.delete(name);
    records.set(name, shape === undefined ? lap : { ...lap, shape });
    const own = [...records.keys()].filter(isOwn);
    for (const old of own.slice(0, Math.max(0, own.length - MAX_OWN))) records.delete(old);
  };
  return {
    get,
    offer: (trackId, power, lap) => {
      const held = get(trackId, power);
      if (held && held.time <= lap.time) return false;
      put(trackId, power, lap);
      return true;
    },
    put,
    dump: () => ({ records: Object.fromEntries(records) }),
    load: (data) => {
      const entries = Object.entries(object(object(data, 'data')['records'], 'records'));
      if (entries.length > MAX_RECORDS) fail('too many records');
      records = new Map(
        entries.map(([name, value]) => {
          if (!/^[a-z0-9-]{1,40}\|(electric|nitro)$/.test(name)) fail('key');
          return [name, parseRecord(value)];
        }),
      );
    },
    reset: () => records.clear(),
  };
};
