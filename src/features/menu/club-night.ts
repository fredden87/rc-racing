/** One event per date, the same for everybody: the club lends the car, picks the track and pays a purse once. No DOM and no clock here. */
import { createRng } from '@/shared';
import type { Difficulty } from '@/features/ai-drivers';
import { carById, CARS, defaultSetup } from '@/features/cars';
import type { PowerType } from '@/features/powertrain';
import { bestTire, suits } from '@/features/race';
import type { Weather } from '@/features/surfaces';
import type { TimeOfDay } from '@/features/tracks';
import { layoutOf, trackById, TRACKS, weathersOf } from '@/features/tracks';
import type { Format, Length, Ride } from './event';

interface Kind {
  readonly name: string;
  readonly note: string;
  readonly length: Length;
  readonly format: Format;
}

const KINDS: readonly Kind[] = [
  { name: 'Sprint night', note: 'Two minutes and the lap you are on, from the back of a drawn grid.', length: '2m', format: 'main' },
  { name: 'Qualifying night', note: 'A two minute heat sets the grid, then the main over the same time.', length: '2m', format: 'heat' },
  { name: 'Lap race night', note: 'A set number of laps: first one home wins.', length: 'normal', format: 'main' },
  { name: 'Long night', note: 'Five minutes and the lap you are on. Look after the car.', length: '5m', format: 'main' },
  { name: 'Handicap night', note: 'Cars of every class. The slowest leaves first and the quickest last, so that all of them should meet on the last lap.', length: 'normal', format: 'handicap' },
  { name: 'Knockout night', note: 'Lap 1 is safe. After that the last car over the line is out, every lap, until one is left.', length: 'short', format: 'knockout' },
  { name: 'Team night', note: 'Three teams of two, in the same colours. The places of both cars count, and the purse goes by the place of your team.', length: '2m', format: 'teams' },
];

export interface ClubNight extends Kind {
  /** Days since 1970 on the player's own calendar. */
  readonly day: number;
  readonly trackId: string;
  readonly time: TimeOfDay;
  readonly weather: Weather;
  readonly carId: string;
  readonly power: PowerType;
  readonly seed: number;
}

export const dayOf = (date: Date): number => Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000);

/** The items in an order that changes with every round of days, so that each comes by once a round. */
const turnOf = <T>(items: readonly T[], day: number, salt: number): T => {
  const round = Math.floor(day / items.length);
  const rng = createRng(round * 7919 + salt);
  const order = [...items];
  for (let i = order.length - 1; i > 0; i--) {
    const k = rng.int(0, i);
    [order[i], order[k]] = [order[k] as T, order[i] as T];
  }
  return order[day - round * items.length] as T;
};

export const clubNight = (day: number): ClubNight => {
  const rng = createRng(day * 104_729 + 13);
  const track = turnOf(TRACKS, day, 1);
  const kinds = weathersOf(track);
  const sky = kinds.length > 1 ? rng.next() : 1;
  const weather = sky < 0.16 ? 'wet' : sky < 0.29 ? 'drying' : sky < 0.4 ? 'shower' : 'dry';
  const night: Omit<ClubNight, 'trackId'> = {
    ...turnOf(KINDS, day, 2),
    day,
    time: rng.pick(track.times),
    // In the cold every kind of shower is snow.
    weather: weather === 'dry' || kinds.includes(weather) ? weather : 'shower',
    carId: rng.pick(CARS.filter((c) => suits(c, track))).id,
    power: rng.next() < 0.5 ? 'electric' : 'nitro',
    seed: rng.int(1, 1e9),
  };
  // Now and then the club turns the layout round.
  return { ...night, trackId: layoutOf(track, rng.next() < 0.3).id };
};

/** The lent car: club colours, the player's number, the tyres for the night. */
export const lentRide = ({ carId, power, trackId, weather }: ClubNight, number: number): Ride => {
  const spec = carById(carId);
  return { carId, power, setup: { ...defaultSetup(spec), tire: bestTire(trackById(trackId), weather) }, look: { livery: spec.liveries[0]?.id ?? '', custom: null, number } };
};

const PURSE = [240, 160, 100] as const;
const TAKING_PART = 40;
const FACTOR: Readonly<Record<Difficulty, number>> = { easy: 1, medium: 1.5, hard: 2.2 };

export const purse = (place: number, field: Difficulty): number => Math.round((PURSE[place - 1] ?? TAKING_PART) * FACTOR[field]);

/** What the player has made of the nights so far. */
export interface ClubBook {
  /** Best result of a day against a field, null when it was not raced. */
  best(day: number): { readonly place: number; readonly field: Difficulty } | null;
  /** Nights raced and nights won, each counted once. */
  readonly nights: number;
  readonly wins: number;
  /** Books a finish and returns what it pays: a better result on the same night pays the difference. */
  finish(day: number, place: number, field: Difficulty): number;
  dump(): unknown;
  load(data: unknown): void;
  reset(): void;
}

interface State {
  readonly day: number;
  readonly place: number;
  readonly field: Difficulty;
  readonly paid: number;
  readonly won: boolean;
  readonly nights: number;
  readonly wins: number;
}
const NEW: State = { day: -1, place: 0, field: 'easy', paid: 0, won: false, nights: 0, wins: 0 };

const count = (value: unknown): number => {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < -1 || value > 1e7) throw new Error('bad club night');
  return value;
};

export const createClubBook = (): ClubBook => {
  let state = NEW;
  return {
    best: (day) => (state.day === day ? { place: state.place, field: state.field } : null),
    get nights() {
      return state.nights;
    },
    get wins() {
      return state.wins;
    },
    finish: (day, place, field) => {
      const old = state.day === day ? state : null;
      const worth = purse(place, field);
      const better = !old || worth > old.paid;
      const won = place === 1;
      state = {
        day,
        place: better ? place : old.place,
        field: better ? field : old.field,
        paid: better ? worth : old.paid,
        won: won || (old?.won ?? false),
        nights: state.nights + (old ? 0 : 1),
        wins: state.wins + (won && !old?.won ? 1 : 0),
      };
      return better ? worth - (old?.paid ?? 0) : 0;
    },
    dump: () => state,
    load: (data) => {
      if (typeof data !== 'object' || data === null) throw new Error('club night must be an object');
      const d = data as Record<string, unknown>;
      const field = (['easy', 'medium', 'hard'] as const).find((f) => f === d['field']);
      if (!field) throw new Error('bad club night');
      state = { day: count(d['day']), place: count(d['place']), field, paid: count(d['paid']), won: d['won'] === true, nights: count(d['nights']), wins: count(d['wins']) };
    },
    reset: () => {
      state = NEW;
    },
  };
};
