import type { RaceLimit } from '@/features/race';
import { beforeTheChange } from '@/features/surfaces';
import type { Weather } from '@/features/surfaces';
import type { ChampionshipDef, ChampionshipRound, Stage } from './types';

const minutes = (m: number): RaceLimit => ({ kind: 'time', seconds: m * 60 });

/** In the order of a career: two easy ones to learn on, as a newcomer comes last in a medium field, then harder and better paid step by step. */
export const CHAMPIONSHIPS: readonly ChampionshipDef[] = [
  {
    id: 'club-cup',
    name: 'Harvest Club Cup',
    blurb: 'Three short club days on loose ground. Qualify, start where you earned it, and collect points.',
    difficulty: 'easy',
    scoring: 'points',
    rounds: [
      { trackId: 'foxhole', time: 'noon', qualifying: minutes(1), limit: minutes(2) },
      { trackId: 'saltpan', time: 'noon', qualifying: minutes(1), limit: minutes(2) },
      { trackId: 'backyard', time: 'dusk', qualifying: minutes(1), limit: minutes(2) },
    ],
    prizes: [900, 500, 250],
  },
  {
    id: 'grass-roots',
    name: 'Grass Roots League',
    blurb: 'A lawn, a football ground and a clay park on Sunday mornings. Longer mains, room to jump, and one of them in the wet.',
    difficulty: 'easy',
    scoring: 'points',
    rounds: [
      { trackId: 'touchline', time: 'morning', qualifying: minutes(1.25), limit: minutes(3) },
      { trackId: 'backyard', time: 'morning', qualifying: minutes(1.25), limit: minutes(3) },
      { trackId: 'touchline', time: 'noon', weather: 'wet', qualifying: minutes(1.25), limit: minutes(3) },
      { trackId: 'foxhole', time: 'morning', qualifying: minutes(1.25), limit: minutes(3) },
    ],
    prizes: [1200, 700, 350],
  },
  {
    id: 'tarmac-trophy',
    name: 'Tarmac Trophy',
    blurb: 'Asphalt, carpet and an evening at Lanternfield. Low cars and slick tyres come into their own.',
    difficulty: 'medium',
    scoring: 'points',
    rounds: [
      { trackId: 'quayside', time: 'noon', qualifying: minutes(1.25), limit: minutes(3) },
      { trackId: 'boxwood', time: 'night', qualifying: minutes(1.25), limit: minutes(3) },
      { trackId: 'lanternfield', time: 'dusk', qualifying: minutes(1.25), limit: minutes(5) },
    ],
    prizes: [1500, 900, 450],
  },
  {
    id: 'frost-cup',
    name: 'Frost Cup',
    blurb: 'Snow in the morning, carpet to thaw your fingers, and snow again as the light goes. Mind the frozen bend.',
    difficulty: 'medium',
    scoring: 'points',
    rounds: [
      { trackId: 'larchhollow', time: 'morning', qualifying: minutes(1.25), limit: minutes(3) },
      { trackId: 'boxwood', time: 'night', qualifying: minutes(1.25), limit: minutes(3) },
      { trackId: 'larchhollow', time: 'dusk', weather: 'shower', qualifying: minutes(1.25), limit: minutes(4) },
    ],
    prizes: [1600, 950, 480],
  },
  {
    id: 'big-wheels',
    name: 'Big Wheel Cup',
    blurb: 'Trucks only, three kinds of them on one grid. Gravel, a wet lawn, fresh snow, and a finale on the banked oval at the county fair, by night.',
    difficulty: 'medium',
    scoring: 'points',
    cars: ['haulaway', 'brackish', 'thunderbox'],
    rounds: [
      { trackId: 'saltpan', time: 'morning', qualifying: minutes(1.25), limit: minutes(3) },
      { trackId: 'backyard', time: 'noon', weather: 'wet', qualifying: minutes(1.25), limit: minutes(3) },
      { trackId: 'larchhollow', time: 'noon', weather: 'shower', qualifying: minutes(1.25), limit: minutes(3) },
      { trackId: 'ferrisbowl', time: 'night', qualifying: minutes(1.25), limit: minutes(4) },
    ],
    prizes: [1900, 1100, 580],
  },
  {
    id: 'mixed-season',
    name: 'Five Grounds Season',
    blurb: 'Clay, carpet, lawn, sand and a finale under floodlights with rain on the way. One car has to cope with all of it.',
    difficulty: 'medium',
    scoring: 'points',
    rounds: [
      { trackId: 'foxhole', time: 'morning', qualifying: minutes(1.25), limit: minutes(3) },
      { trackId: 'boxwood', time: 'noon', qualifying: minutes(1.25), limit: minutes(3) },
      { trackId: 'backyard', time: 'morning', qualifying: minutes(1.25), limit: minutes(3) },
      { trackId: 'saltpan', time: 'noon', qualifying: minutes(1.25), limit: minutes(3) },
      { trackId: 'lanternfield', time: 'night', weather: 'shower', qualifying: minutes(1.25), limit: minutes(3) },
    ],
    prizes: [2200, 1300, 700],
  },
  {
    id: 'low-flyers',
    name: 'Low Flyers Cup',
    blurb: 'Touring cars against formula cars, on asphalt and carpet only. Millimetres off the ground, tenths apart, rain at the harbour and a finale above the lights of the city.',
    difficulty: 'hard',
    scoring: 'points',
    cars: ['needle', 'whippet'],
    rounds: [
      { trackId: 'quayside', time: 'morning', qualifying: minutes(1.25), limit: minutes(3) },
      { trackId: 'boxwood', time: 'noon', qualifying: minutes(1.25), limit: minutes(3) },
      { trackId: 'quayside', time: 'dusk', weather: 'shower', qualifying: minutes(1.25), limit: minutes(4) },
      { trackId: 'levelnine', time: 'night', qualifying: minutes(1.25), limit: minutes(4) },
    ],
    prizes: [2700, 1600, 850],
  },
  {
    id: 'lantern-endurance',
    name: 'Lantern Endurance',
    blurb: 'Long mains into the night, one of them on a drying track. Few tanks or packs last: plan your stop.',
    difficulty: 'hard',
    scoring: 'points',
    rounds: [
      { trackId: 'saltpan', time: 'dusk', qualifying: minutes(1.5), limit: minutes(10) },
      { trackId: 'foxhole', time: 'dusk', weather: 'drying', qualifying: minutes(1.5), limit: minutes(9) },
      { trackId: 'lanternfield', time: 'night', qualifying: minutes(1.5), limit: minutes(9) },
    ],
    prizes: [3200, 1900, 1000],
  },
  {
    id: 'triple-a',
    name: 'Triple A Masters',
    blurb: 'Championship format: three A main legs a round, your best two count, lowest total wins. The last ones under the lights of a sold-out arena.',
    difficulty: 'hard',
    scoring: 'legs',
    rounds: [
      { trackId: 'boxwood', time: 'noon', qualifying: minutes(1.25), limit: minutes(2) },
      { trackId: 'saltpan', time: 'noon', qualifying: minutes(1.25), limit: minutes(2) },
      { trackId: 'kettledrum', time: 'night', qualifying: minutes(1.25), limit: minutes(2) },
    ],
    prizes: [3400, 2000, 1050],
  },
];

/** What the sky does in a round's heat or main. */
export const roundWeather = ({ weather = 'dry' }: ChampionshipRound, stage: Stage): Weather => (stage === 'main' ? weather : beforeTheChange(weather));
