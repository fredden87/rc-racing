/** Water on the track and the tyres on the cars: a drying track gives grip back, a shower takes it, and the crew changes tyres at a stop. */
import type { AiDriver } from '@/features/ai-drivers';
import { gripTable } from '@/features/cars';
import type { PitStop } from '@/features/pit-stop';
import { rainAt, wetnessAt } from '@/features/surfaces';
import type { TrackDef } from '@/features/tracks';
import { freshTire } from './field';
import { raceSeconds } from './forecast';
import type { Competitor, SessionConfig } from './types';

/** A drying track or a shower without an end to the race takes this many seconds. */
const OPEN_DRYING = 240;
/** The grip follows the water once in this many seconds. */
const GRIP_EVERY = 1;

type Shod = Competitor & { readonly ai: AiDriver; readonly stop: PitStop };

export interface TyreCare {
  /** 0..1 how much water lies on the track now. */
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

export const createTyreCare = (def: TrackDef, { weather = 'dry', limit }: SessionConfig, solo: boolean): TyreCare => {
  const total = raceSeconds(def, limit);
  const span = total || OPEN_DRYING;
  let wetness = wetnessAt(weather, 0);
  let rain = 0;
  let left = GRIP_EVERY;
  let reader = 0;

  const mount = ({ spec, entry, car, tire }: Shod): void => {
    gripTable(spec, entry.setup, wetness, car.params.tires.table, tire);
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
      if (weather !== 'drying' && weather !== 'shower') return;
      left -= dt;
      if (left > 0) return;
      left = GRIP_EVERY;
      wetness = wetnessAt(weather, time / span);
      rain = rainAt(weather, time / span);
      for (const c of cars) mount(c);
      // The drivers find their new limits one after the other.
      cars[reader++ % cars.length]?.ai.feelGrip();
    },
    look: (c, time) => {
      // Whoever practises alone wants to try the tyres they chose.
      if (solo) return;
      c.fitting = freshTire(def, c.tire, (wetness + wetnessAt(weather, Math.max(1, time / span))) / 2, total - time);
      if (c.fitting) c.stop.changeTyres();
    },
    fit: (c) => {
      if (!c.fitting) return;
      c.tire = c.fitting;
      c.fitting = null;
      mount(c);
      c.ai.feelGrip();
    },
  };
};
