import type { PowerType } from '@/features/powertrain';
import { MIRRORED, ownTracks, TRACKS } from '@/features/tracks';
import type { StoredRecord } from './records';
import { parseRecord, RECORDS_VERSION, relaidSince } from './records';

/** A lap as it travels from one player to another. */
export interface Challenge {
  readonly trackId: string;
  readonly power: PowerType;
  readonly lap: StoredRecord;
}

const KIND = 'tenths-lap';

export const packLap = ({ trackId, power, lap }: Challenge): string => JSON.stringify({ kind: KIND, version: RECORDS_VERSION, trackId, power, lap });

/** Reads a friend's lap. Throws an error whose message is meant for the player. */
export const openLap = (text: string): Challenge => {
  let data: Record<string, unknown> | null = null;
  try {
    const parsed: unknown = JSON.parse(text);
    if (typeof parsed === 'object' && parsed !== null) data = parsed as Record<string, unknown>;
  } catch {
    // Not even JSON: no lap either.
  }
  if (data?.['kind'] !== KIND) throw new Error('That file holds no lap.');
  const { version, trackId, power } = data;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) throw new Error('That file holds no lap.');
  const { shape } = (data['lap'] ?? {}) as { shape?: unknown };
  // A layout of their own goes by its shape: here it has another number.
  const track = typeof shape === 'string' ? ownTracks().find((t) => t.shape === shape) : [...TRACKS, ...MIRRORED].find((t) => t.id === trackId);
  if (typeof shape === 'string' && !track) throw new Error('That lap was driven on a layout you do not have. Ask for the layout too.');
  if (version > RECORDS_VERSION || !track) throw new Error('That lap was driven in a newer version of the game.');
  if (relaidSince(track.id, version)) throw new Error(`${track.name} has been laid out anew since that lap.`);
  if (power !== 'electric' && power !== 'nitro') throw new Error('That lap is damaged.');
  try {
    return { trackId: track.id, power, lap: parseRecord(data['lap']) };
  } catch {
    throw new Error('That lap is damaged.');
  }
};
