import { foxhole } from './data/foxhole';
import type { TrackDef } from './types';

export const TRACKS: readonly TrackDef[] = [foxhole];

export const trackById = (id: string): TrackDef => {
  const t = TRACKS.find((x) => x.id === id);
  if (!t) throw new Error(`unknown track ${id}`);
  return t;
};
