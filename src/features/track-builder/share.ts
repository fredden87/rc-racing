/** Layouts travel between players as small files. */
import type { TrackDesign } from '@/features/tracks';
import { parseDesign } from './store';

const KIND = 'tenths-layout';
const VERSION = 1;

export const packLayout = ({ name, ground, points, obstacles, start }: TrackDesign): string =>
  JSON.stringify({ kind: KIND, version: VERSION, layout: { name, ground, points, obstacles, start } });

/** Reads a friend's layout and gives it a number of ours. Throws an error whose message is meant for the player. */
export const openLayout = (text: string, id: string): TrackDesign => {
  let data: Record<string, unknown> | null = null;
  try {
    const parsed: unknown = JSON.parse(text);
    if (typeof parsed === 'object' && parsed !== null) data = parsed as Record<string, unknown>;
  } catch {
    // Not even JSON: no layout either.
  }
  if (data?.['kind'] === 'tenths-lap') throw new Error('That file holds a lap. Open it at the time trial.');
  if (data?.['kind'] !== KIND) throw new Error('That file holds no layout.');
  if (typeof data['version'] === 'number' && data['version'] > VERSION) throw new Error('That layout was drawn in a newer version of the game.');
  try {
    return parseDesign(data['layout'], id);
  } catch {
    throw new Error('That layout is damaged.');
  }
};
