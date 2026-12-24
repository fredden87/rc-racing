import type { RaceLimit } from '@/features/race';
import type { ChampionshipDef } from './types';

const minutes = (m: number): RaceLimit => ({ kind: 'time', seconds: m * 60 });

export const CHAMPIONSHIPS: readonly ChampionshipDef[] = [
  {
    id: 'club-cup',
    name: 'Harvest Club Cup',
    blurb: 'Three short club nights. Qualify, start where you earned it, and collect points.',
    difficulty: 'easy',
    scoring: 'points',
    rounds: [
      { trackId: 'foxhole', time: 'noon', qualifying: minutes(1), limit: minutes(2) },
      { trackId: 'boxwood', time: 'noon', qualifying: minutes(1), limit: minutes(2) },
      { trackId: 'backyard', time: 'dusk', qualifying: minutes(1), limit: minutes(2) },
    ],
    prizes: [900, 500, 250],
  },
  {
    id: 'mixed-season',
    name: 'Five Grounds Season',
    blurb: 'Clay, carpet, lawn, sand and floodlights. One car has to cope with all of it.',
    difficulty: 'medium',
    scoring: 'points',
    rounds: [
      { trackId: 'foxhole', time: 'morning', qualifying: minutes(1.25), limit: minutes(3) },
      { trackId: 'boxwood', time: 'noon', qualifying: minutes(1.25), limit: minutes(3) },
      { trackId: 'backyard', time: 'morning', qualifying: minutes(1.25), limit: minutes(3) },
      { trackId: 'saltpan', time: 'noon', qualifying: minutes(1.25), limit: minutes(3) },
      { trackId: 'lanternfield', time: 'night', qualifying: minutes(1.25), limit: minutes(3) },
    ],
    prizes: [2200, 1300, 700],
  },
  {
    id: 'lantern-endurance',
    name: 'Lantern Endurance',
    blurb: 'Long mains into the night. No tank or pack lasts: the stop is part of the race.',
    difficulty: 'hard',
    scoring: 'points',
    rounds: [
      { trackId: 'saltpan', time: 'dusk', qualifying: minutes(1.5), limit: minutes(6) },
      { trackId: 'foxhole', time: 'dusk', qualifying: minutes(1.5), limit: minutes(7) },
      { trackId: 'lanternfield', time: 'night', qualifying: minutes(1.5), limit: minutes(8) },
    ],
    prizes: [3200, 1900, 1000],
  },
  {
    id: 'triple-a',
    name: 'Triple A Masters',
    blurb: 'Championship format: three A main legs a round, your best two count, lowest total wins.',
    difficulty: 'hard',
    scoring: 'legs',
    rounds: [
      { trackId: 'boxwood', time: 'noon', qualifying: minutes(1.25), limit: minutes(2) },
      { trackId: 'saltpan', time: 'noon', qualifying: minutes(1.25), limit: minutes(2) },
    ],
    prizes: [2800, 1600, 850],
  },
];
