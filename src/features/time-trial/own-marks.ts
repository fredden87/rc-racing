/** The lap board of a layout of the player's own: a newcomer, a regular and a finalist of the club go round it in a kit Skitter. */
import type { PowerType } from '@/features/powertrain';
import type { Track } from '@/features/tracks';
import type { Mark } from './board';
import { isUntried, keepMarks } from './board';
import { AT_ONCE, createPacer } from './pacer';

const CREW = [
  { id: 'newcomer', name: 'A newcomer', carId: 'skitter', number: 52 },
  { id: 'regular', name: 'A club regular', carId: 'skitter', number: 36 },
  { id: 'record', name: 'A finalist', carId: 'skitter', number: 1 },
] as const;

/** Has them driven if they have not been yet. That takes a moment, about as long as building the track. */
export const tryOut = (track: Track, power: PowerType): void => {
  if (!isUntried(track.def.id, power)) return;
  const marks: Mark[] = [];
  for (const member of CREW) {
    const pacer = createPacer(track, power, { ...member, time: 1 });
    while (!pacer.done) pacer.work(AT_ONCE);
    if (pacer.best === null) continue;
    // Times on a board are round ones, and each is quicker than the one before.
    const time = Math.ceil(pacer.best * 10) / 10;
    if (time < (marks.at(-1)?.time ?? Infinity)) marks.push({ ...member, time, prize: 0 });
  }
  keepMarks(track.def.id, power, marks);
};
