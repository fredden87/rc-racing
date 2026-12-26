import type { PowerType } from '@/features/powertrain';
import type { LapLog, ResultRow, SessionConfig } from '@/features/race';
import { teamsAfter } from '@/features/race';
import { TRACKS } from '@/features/tracks';
import type { LineItem } from './types';

export type BadgeId = 'pole' | 'electric' | 'nitro' | 'medium' | 'hard' | 'from-back' | 'photo' | 'fastest' | 'untouched' | 'metronome' | 'stop' | 'tour' | 'helping-hand' | 'hundred' | 'both-ways' | 'twice-round' | 'yard' | 'quick-thumb' | 'strip' | 'sure-footed' | 'all-rocks' | 'sideways' | 'showman' | 'door-to-door' | 'rally' | 'long-night' | 'team' | 'works' | 'marathon';

/** What the club hands out once for a piece of good racing. */
export interface Badge {
  readonly id: BadgeId;
  readonly name: string;
  readonly how: string;
  /** Up to three characters on the enamel. */
  readonly mark: string;
  readonly prize: number;
  /** Where it is won, if not in a race. */
  readonly at?: 'duty' | 'freestyle' | 'drag' | 'crawl' | 'drift' | 'rally' | 'sponsors';
}

/** A win counts against this many rivals or more. */
const FIELD = 3;
const PHOTO = 0.5;
const LONG_RACE = 300;
const STEADY_LAPS = 6;
const STEADY = 0.5;

export const BADGES: readonly Badge[] = [
  { id: 'pole', name: 'Pole position', how: 'Win a qualifying heat', mark: 'P1', prize: 100 },
  { id: 'electric', name: 'Quiet win', how: 'Win with an electric car', mark: 'E', prize: 100 },
  { id: 'nitro', name: 'Loud win', how: 'Win with a nitro car', mark: 'N', prize: 100 },
  { id: 'from-back', name: 'Through the field', how: 'Win from the last place on the grid', mark: '6>1', prize: 150 },
  { id: 'photo', name: 'Photo finish', how: 'Win by less than half a second', mark: '<.5', prize: 150 },
  { id: 'fastest', name: 'Nothing left', how: 'Win with the fastest lap of the race', mark: 'FL', prize: 150 },
  { id: 'metronome', name: 'Metronome', how: 'Six clean laps in a row within half a second', mark: '=6', prize: 200 },
  { id: 'untouched', name: 'Untouched', how: 'Finish a race of 5 minutes without marshal or penalty', mark: '0', prize: 200 },
  { id: 'stop', name: 'Splash and dash', how: 'Win a race with a pit stop', mark: 'PIT', prize: 250 },
  { id: 'medium', name: 'Club regular', how: 'Win against medium opponents', mark: 'M', prize: 250 },
  { id: 'hard', name: 'Finalist', how: 'Win against hard opponents', mark: 'H', prize: 500 },
  { id: 'team', name: 'Both of us', how: 'Win a team race', mark: '1+1', prize: 200 },
  { id: 'marathon', name: 'Marathon', how: 'Drive 42.2 km on the tracks, all cars together', mark: '42', prize: 400 },
  { id: 'works', name: 'Works driver', how: 'Meet a deal with a sponsor that wants a hard field', mark: 'PRO', prize: 500, at: 'sponsors' },
  { id: 'tour', name: 'Grand tour', how: `Finish a race on all ${TRACKS.length} tracks`, mark: String(TRACKS.length), prize: 300 },
  { id: 'helping-hand', name: 'Helping hand', how: 'As marshal, put ten cars back in one heat without a fault', mark: '10', prize: 150, at: 'duty' },
  { id: 'hundred', name: 'Friend of the beginners', how: 'As marshal, put a hundred cars back', mark: '100', prize: 300, at: 'duty' },
  { id: 'both-ways', name: 'Both ways up', how: 'In freestyle, land a backflip and a front flip in one run', mark: '360', prize: 100, at: 'freestyle' },
  { id: 'twice-round', name: 'Twice round', how: 'In freestyle, land a double flip', mark: '720', prize: 200, at: 'freestyle' },
  { id: 'quick-thumb', name: 'Quick thumb', how: 'On a drag night, leave within 0.03 s of the green light', mark: '.03', prize: 150, at: 'drag' },
  { id: 'strip', name: 'Last one standing', how: 'Win a drag night against the regulars', mark: '132', prize: 400, at: 'drag' },
  { id: 'sure-footed', name: 'Sure-footed', how: 'Crawl a boulder course without a single point', mark: '0.', prize: 200, at: 'crawl' },
  { id: 'all-rocks', name: 'Rock hopper', how: 'Reach the last gate of all three boulder courses', mark: '3/3', prize: 300, at: 'crawl' },
  { id: 'sideways', name: 'Sideways', how: 'Get 70 points for a lap of a drift night', mark: '70', prize: 150, at: 'drift' },
  { id: 'showman', name: 'Showman', how: 'Get 90 points for a lap of a drift night', mark: '90', prize: 350, at: 'drift' },
  { id: 'door-to-door', name: 'Door to door', how: 'Beat all five of the club in twin battles', mark: '2x', prize: 400, at: 'drift' },
  { id: 'rally', name: 'By the notes', how: 'Win a rally on the sum of its stages', mark: 'SS', prize: 250, at: 'rally' },
  { id: 'long-night', name: 'Long night', how: 'Win the Long Night Rally', mark: 'SS5', prize: 500, at: 'rally' },
  { id: 'yard', name: 'Talk of the yard', how: 'Win a freestyle evening against the regulars', mark: 'Y', prize: 400, at: 'freestyle' },
];

export interface Feat {
  readonly config: Pick<SessionConfig, 'difficulty' | 'start' | 'teams'>;
  readonly results: readonly ResultRow[];
  readonly power: PowerType;
  /** Marshal calls of the player's car. */
  readonly resets: number;
  /** How many different tracks the player has finished a race on, this one included. */
  readonly tracks: number;
}

/** Whether some laps in a row, the first of the race aside, are clean and all within `STEADY` of each other. */
const steady = (laps: readonly LapLog[]): boolean => {
  for (let i = 1; i + STEADY_LAPS <= laps.length; i++) {
    const run = laps.slice(i, i + STEADY_LAPS);
    const times = run.map((l) => l.time);
    if (run.every((l) => l.note === 'clean') && Math.max(...times) - Math.min(...times) <= STEADY) return true;
  }
  return false;
};

/** The badges a finished session is good for, whether or not the player has them already. */
export const badgesFor = ({ config, results, power, resets, tracks }: Feat): BadgeId[] => {
  const me = results.find((r) => r.isPlayer);
  if (!me || me.time === null || me.laps === 0) return [];
  const field = results.length > FIELD;
  if (config.start === 'staggered') return field && me.place === 1 ? ['pole'] : [];
  const out: BadgeId[] = [];
  const add = (id: BadgeId, earned: boolean): void => {
    if (earned) out.push(id);
  };
  const won = field && me.place === 1;
  const second = results.find((r) => r.place === 2);
  add(power, won);
  // Entries stand on the grid in the order of their index.
  add('from-back', won && me.index === results.length - 1);
  add('photo', won && second !== undefined && second.time !== null && second.laps === me.laps && second.time - me.time < PHOTO);
  add('fastest', won && me.bestLap !== null && results.every((r) => r.bestLap === null || (me.bestLap ?? Infinity) <= r.bestLap));
  add('metronome', steady(me.lapLog));
  add('untouched', field && me.time >= LONG_RACE && resets === 0 && me.penalty === 0);
  add('stop', won && me.stops > 0);
  add('medium', won && config.difficulty !== 'easy');
  add('hard', won && config.difficulty === 'hard');
  add('team', config.teams !== undefined && teamsAfter(config.teams, results)[0]?.team.cars.includes(me.index) === true);
  add('tour', tracks >= TRACKS.length);
  return out;
};

export const badgeLine = (id: BadgeId): LineItem => {
  const badge = BADGES.find((b) => b.id === id);
  return { label: `Club badge: ${badge?.name ?? id}`, amount: badge?.prize ?? 0 };
};
