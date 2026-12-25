import { createEventBus, FIXED_DT } from '@/shared';
import type { Difficulty } from '@/features/ai-drivers';
import type { EntryConfig, Roster, SessionConfig } from '@/features/race';
import { createField, createSession, GatePassed } from '@/features/race';
import type { Weather } from '@/features/surfaces';
import type { TimeOfDay, Track } from '@/features/tracks';
import { trackById } from '@/features/tracks';

export interface RallyStage {
  readonly name: string;
  readonly trackId: string;
  readonly time: TimeOfDay;
  readonly weather: Weather;
  readonly laps: number;
}
export interface RallyDef {
  readonly id: string;
  readonly name: string;
  readonly blurb: string;
  readonly difficulty: Difficulty;
  readonly roster: Roster;
  readonly stages: readonly RallyStage[];
  /** Credits for the first three. */
  readonly purse: readonly [number, number, number];
}

const stage = (name: string, trackId: string, time: TimeOfDay, weather: Weather = 'dry', laps = 2): RallyStage => ({ name, trackId, time, weather, laps });

export const RALLIES: readonly RallyDef[] = [
  {
    id: 'dew',
    name: 'Morning Dew Rally',
    blurb: 'Three stages before lunch, on clay, on a lawn and on sand. The place to learn what the notes mean.',
    difficulty: 'easy',
    roster: 'newcomers',
    stages: [stage('Foxhole Brook', 'foxhole', 'morning'), stage('Under the Apple Tree', 'backyard', 'morning'), stage('Salt Wind', 'saltpan', 'noon')],
    purse: [260, 160, 90],
  },
  {
    id: 'coast',
    name: 'Two Coasts Rally',
    blurb: 'From the dunes to the docks by way of a football ground, and the docks are wet. Four grounds, two sets of tyres.',
    difficulty: 'medium',
    roster: 'members',
    stages: [stage('Dune Road', 'saltpan', 'morning'), stage('Corner Flag', 'touchline', 'noon'), stage('Container Row', 'quayside', 'dusk', 'wet'), stage('Lantern Hill', 'lanternfield', 'dusk')],
    purse: [520, 320, 180],
  },
  {
    id: 'long-night',
    name: 'Long Night Rally',
    blurb: 'Starts in the snow at sunset and ends nine floors above the city. Five stages, hardly any daylight and nobody who drives slowly.',
    difficulty: 'hard',
    roster: 'regulars',
    stages: [
      stage('Frozen Bend', 'larchhollow', 'dusk'),
      stage('Lantern Hill in the Rain', 'lanternfield', 'night', 'wet'),
      stage('Under the Roof', 'kettledrum', 'night'),
      stage('Parquet', 'boxwood', 'night', 'dry', 3),
      stage('Level Nine', 'levelnine', 'night'),
    ],
    purse: [900, 550, 300],
  },
];
export const rallyById = (id: string): RallyDef => {
  const found = RALLIES.find((r) => r.id === id) ?? RALLIES[0];
  if (!found) throw new Error('there are no rallies');
  return found;
};

export const RIVALS = 5;

/** What everybody needed for one stage, the player among them. */
export interface StageTime {
  readonly name: string;
  readonly isPlayer: boolean;
  readonly time: number;
}
/** A rally under way. Never changed in place. */
export interface Rally {
  readonly def: RallyDef;
  readonly seed: number;
  readonly driven: readonly (readonly StageTime[])[];
}

export const openRally = (def: RallyDef, seed: number): Rally => ({ def, seed, driven: [] });
export const nextStage = ({ def, driven }: Rally): RallyStage | null => def.stages[driven.length] ?? null;

/** The next stage, for the player alone. */
export const stageConfig = (rally: Rally, player: EntryConfig, assists: SessionConfig['assists']): SessionConfig | null => {
  const s = nextStage(rally);
  if (!s) return null;
  return {
    mode: 'rally', title: s.name, trackId: s.trackId, time: s.time, weather: s.weather, limit: { kind: 'laps', laps: s.laps }, start: 'grid',
    difficulty: rally.def.difficulty, seed: rally.seed * 16 + rally.driven.length, assists, entries: [player],
  };
};

/** The others on the same stage: each alone against the clock, in the kind of car the player drives. */
export const othersOf = (rally: Rally, stageOf: SessionConfig): readonly SessionConfig[] => {
  const player = stageOf.entries[0];
  if (!player) return [];
  const field = createField(trackById(stageOf.trackId), player, RIVALS, rally.seed, { roster: rally.def.roster, weather: stageOf.weather ?? 'dry', lots: true });
  return field.filter((e) => e.driver === 'ai').map((e, i) => ({ ...stageOf, seed: stageOf.seed * 8 + i, entries: [e] }));
};

export interface Timekeeper {
  /** Goes on with the runs of the others, so many steps of the simulation. */
  work(steps: number): void;
  /** The quickest at a timing gate so far, counted from the start. Null while nobody has been there. */
  split(gate: number): { readonly name: string; readonly time: number } | null;
  /** Everybody's time for the stage. Works off what is left first. */
  times(): readonly StageTime[];
}

/** A stage nobody finishes in this many seconds is over for them as well. */
const LONGEST = 400;

/** Drives the stage for the others while the player does: one after the other, out of sight, a little in every picture. */
export const createTimekeeper = (configs: readonly SessionConfig[], track: Track): Timekeeper => {
  const done: StageTime[] = [];
  const splits: { name: string; time: number }[] = [];
  const drive = (config: SessionConfig) => {
    const bus = createEventBus();
    const session = createSession(config, bus, null, track);
    const name = config.entries[0]?.name ?? '';
    let gate = 0;
    bus.on(GatePassed, () => {
      const time = session.competitors[0]?.clock ?? 0;
      const best = splits[gate];
      if (!best || time < best.time) splits[gate] = { name, time };
      gate++;
    });
    return { session, name };
  };
  let run: ReturnType<typeof drive> | null = null;
  const work = (steps: number): void => {
    for (let i = 0; i < steps; i++) {
      const config = configs[done.length];
      if (!config) return;
      run ??= drive(config);
      const { session, name } = run;
      session.step(FIXED_DT);
      if (session.phase !== 'finished' && session.time < LONGEST) continue;
      done.push({ name, isPlayer: false, time: session.results()[0]?.time ?? LONGEST });
      run = null;
    }
  };
  return {
    work,
    split: (gate) => splits[gate] ?? null,
    times: () => {
      while (done.length < configs.length) work(240);
      return done;
    },
  };
};

export const bookStage = (rally: Rally, times: readonly StageTime[]): Rally => ({ ...rally, driven: [...rally.driven, [...times].sort((a, b) => a.time - b.time)] });

export interface Overall {
  readonly name: string;
  readonly isPlayer: boolean;
  readonly total: number;
  /** Stages won. */
  readonly wins: number;
}
/** Everybody's times added up, the quickest first. */
export const standings = ({ driven }: Pick<Rally, 'driven'>): readonly Overall[] =>
  (driven[0] ?? [])
    .map(({ name, isPlayer }) => ({
      name,
      isPlayer,
      total: driven.reduce((sum, s) => sum + (s.find((t) => t.name === name)?.time ?? 0), 0),
      wins: driven.filter((s) => s[0]?.name === name).length,
    }))
    .sort((a, b) => a.total - b.total);

/** 1 for the best. Null while there are stages to come. */
export const placeIn = (rally: Rally): number | null => (nextStage(rally) ? null : 1 + standings(rally).findIndex((o) => o.isPlayer));
