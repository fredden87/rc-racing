/** A series the player puts together: any track, their own layouts too, in any order. */
import type { Difficulty } from '@/features/ai-drivers';
import type { Weather } from '@/features/surfaces';
import { WEATHER_KINDS } from '@/features/surfaces';
import type { TimeOfDay, TrackDef } from '@/features/tracks';
import { findTrack, weathersOf } from '@/features/tracks';
import type { ChampionshipDef, Scoring } from './types';

export const OWN_SERIES = 'own-series';
export const OWN_ROUNDS = { least: 2, most: 8 } as const;
/** Lengths of a main, minutes. */
export const OWN_MINUTES = [2, 3, 5, 8] as const;

export interface OwnRound {
  readonly trackId: string;
  readonly time: TimeOfDay;
  readonly weather: Weather;
}

export interface OwnSeries {
  readonly rounds: readonly OwnRound[];
  /** Length of every main. */
  readonly minutes: number;
  readonly difficulty: Difficulty;
  readonly scoring: Scoring;
}

export const FIRST_PLAN: OwnSeries = {
  rounds: [
    { trackId: 'foxhole', time: 'morning', weather: 'dry' },
    { trackId: 'backyard', time: 'noon', weather: 'dry' },
  ],
  minutes: 3,
  difficulty: 'medium',
  scoring: 'points',
};

/** The rounds that can be held: a layout that has been thrown away since takes its rounds with it. */
export const heldRounds = (rounds: readonly OwnRound[]): readonly OwnRound[] => rounds.filter((r) => findTrack(r.trackId) !== null);

/** A round at a track, at the hour and in the weather asked for if it has them. */
export const roundAt = (track: TrackDef, time: TimeOfDay = 'noon', weather: Weather = 'dry'): OwnRound => ({
  trackId: track.id,
  time: track.times.includes(time) ? time : (track.times[0] ?? time),
  weather: weathersOf(track).includes(weather) ? weather : 'dry',
});

/** The series as it is raced. The club puts up no prize: every main pays what a race pays. `run` rounds have been held already. */
export const ownDef = (plan: OwnSeries, run = 0): ChampionshipDef => ({
  id: OWN_SERIES,
  name: 'Your own series',
  blurb: 'Your calendar: any track, your own layouts too, in the order you like.',
  difficulty: plan.difficulty,
  scoring: plan.scoring,
  rounds: [...plan.rounds.slice(0, run), ...heldRounds(plan.rounds.slice(run))].map((r) => ({
    trackId: r.trackId,
    time: r.time,
    weather: r.weather,
    qualifying: { kind: 'time', seconds: plan.minutes <= 2 ? 60 : 75 },
    limit: { kind: 'time', seconds: plan.minutes * 60 },
  })),
  prizes: [0, 0, 0],
});

const TIMES: readonly TimeOfDay[] = ['morning', 'noon', 'dusk', 'night'];

/** Reads a plan from a save, throwing on anything this game could not have written. */
export const parseOwnSeries = (data: unknown): OwnSeries => {
  const bad = (what: string): never => {
    throw new Error(`invalid championship save: own series, ${what}`);
  };
  const record = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : bad('shape'));
  const oneOf = <T>(v: unknown, all: readonly T[], what: string): T => all.find((a) => a === v) ?? bad(what);
  const o = record(data);
  const rounds = Array.isArray(o['rounds']) && o['rounds'].length <= OWN_ROUNDS.most ? (o['rounds'] as unknown[]) : bad('rounds');
  return {
    rounds: rounds.map((v) => {
      const r = record(v);
      const { trackId } = r;
      if (typeof trackId !== 'string' || !/^[a-z0-9-]{1,24}$/.test(trackId)) return bad('track');
      return { trackId, time: oneOf(r['time'], TIMES, 'time'), weather: oneOf<Weather>(r['weather'], WEATHER_KINDS, 'weather') };
    }),
    minutes: oneOf<number>(o['minutes'], OWN_MINUTES, 'length'),
    difficulty: oneOf<Difficulty>(o['difficulty'], ['easy', 'medium', 'hard'], 'field'),
    scoring: oneOf<Scoring>(o['scoring'], ['points', 'legs'], 'scoring'),
  };
};
