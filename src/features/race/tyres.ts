/** Water on the track and the tyres on the cars: a drying track gives grip back, a shower takes it, and the crew changes tyres at a stop. */
import type { AiDriver } from '@/features/ai-drivers';
import { gripTable } from '@/features/cars';
import type { PitStop } from '@/features/pit-stop';
import { TYRE_SECONDS } from '@/features/pit-stop';
import { rainAt, underTyres, wetnessAt } from '@/features/surfaces';
import type { Track } from '@/features/tracks';
import { smoothstep } from '@/shared';
import { freshTire } from './field';
import { raceSeconds } from './forecast';
import type { Competitor, SessionConfig } from './types';

/** A drying track or a shower without an end to the race takes this many seconds. */
const OPEN_DRYING = 240;
/** The grip follows the water, and where the car is on the track, once in this many seconds. */
const GRIP_EVERY = 0.05;
/** A driver takes stock of it this often. */
const READ_EVERY = 1;
/** Metres from the racing line that are driven dry, and where that ends. */
const LINE_CORE = 0.25;
const LINE_EDGE = 0.75;

type Shod = Competitor & { readonly ai: AiDriver; readonly stop: PitStop };

export interface TyreCare {
  /** 0..1 how much water lies on the track now, beside the line the cars take. */
  readonly wetness: number;
  /** 0..1 how hard it rains now. */
  readonly rain: number;
  at(time: number): { readonly wetness: number; readonly rain: number };
  /** One step at `time` on the race clock. */
  step(dt: number, time: number, cars: readonly Shod[]): void;
  /** The car stands in its box: the crew decides whether other tyres suit the rest of the race better. */
  look(car: Shod, time: number): void;
  /** The service is over: what the crew had in hand is on the car. */
  fit(car: Shod): void;
}

/** A car's grip on every surface, dry and soaked: with less water about it lies in between. */
interface Tables {
  readonly dry: Float32Array;
  readonly wet: Float32Array;
}

export const createTyreCare = ({ def, racing }: Track, { weather = 'dry', limit }: SessionConfig, solo: boolean): TyreCare => {
  const total = raceSeconds(def, limit);
  const span = total || OPEN_DRYING;
  const changing = weather === 'drying' || weather === 'shower';
  let wetness = wetnessAt(weather, 0);
  let rain = 0;
  let left = 0;
  let untilReading = READ_EVERY;
  let reader = 0;
  const tables: Tables[] = [];

  /** Works out both ends of the grip for the tyres that are on. */
  const measure = ({ index, spec, entry, tire }: Shod): Tables =>
    (tables[index] = { dry: gripTable(spec, entry.setup, 0, tables[index]?.dry, tire), wet: gripTable(spec, entry.setup, 1, tables[index]?.wet, tire) });

  const soak = (c: Shod, water: number): void => {
    const { dry, wet } = tables[c.index] ?? measure(c);
    const now = c.car.params.tires.table;
    for (let i = 0; i < now.length; i++) now[i] = (dry[i] ?? 1) + ((wet[i] ?? 1) - (dry[i] ?? 1)) * water;
  };
  const roll = (c: Shod): void => {
    soak(c, underTyres(wetness, 1 - smoothstep(LINE_CORE, LINE_EDGE, Math.abs(c.offset - racing.offsetAt(c.s)))));
  };
  /** The driver finds the limits of the line, wherever the car is at the moment. */
  const read = (c: Shod): void => {
    soak(c, underTyres(wetness, 1));
    c.ai.feelGrip();
    roll(c);
  };

  return {
    get wetness() {
      return wetness;
    },
    get rain() {
      return rain;
    },
    at: (time) => ({ wetness: wetnessAt(weather, time / span), rain: rainAt(weather, time / span) }),
    step: (dt, time, cars) => {
      if (!changing) return;
      left -= dt;
      if (left > 0) return;
      left = GRIP_EVERY;
      wetness = wetnessAt(weather, time / span);
      rain = rainAt(weather, time / span);
      for (let i = 0; i < cars.length; i++) roll(cars[i] as Shod);
      untilReading -= GRIP_EVERY;
      if (untilReading > 0) return;
      untilReading = READ_EVERY;
      // One driver after the other.
      const next = cars[reader++ % cars.length];
      if (next) read(next);
    },
    look: (c, time) => {
      // Whoever practises alone wants to try the tyres they chose.
      if (solo) return;
      const later = wetnessAt(weather, Math.max(1, time / span));
      c.fitting = freshTire(def, c.tire, (underTyres(wetness, 1) + underTyres(later, 1)) / 2, total - time);
      if (c.fitting) c.stop.alsoWork(TYRE_SECONDS);
    },
    fit: (c) => {
      if (!c.fitting) return;
      c.tire = c.fitting;
      c.fitting = null;
      measure(c);
      read(c);
    },
  };
};
