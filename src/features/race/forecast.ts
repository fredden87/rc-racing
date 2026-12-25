/** How long a tank or a pack lasts, how many stops that makes, and how to set a motor up for it: what an experienced driver knows before a race. */
import { carById, powertrainSpec, ruggedGrip } from '@/features/cars';
import type { Difficulty } from '@/features/ai-drivers';
import type { TireId, Weather } from '@/features/surfaces';
import { surfaceIndex, tireGrip, TIRES } from '@/features/surfaces';
import type { TrackDef } from '@/features/tracks';
import type { EntryConfig, RaceLimit } from './types';

/** A rough race pace, the same the AI plans with. */
const PACE = 6.5;
type Ride = Pick<EntryConfig, 'carId' | 'power' | 'setup'>;

/** How hard each field drives, as a share of what the medium one takes out of a tank or pack. */
const EFFORT: Readonly<Record<Difficulty, { readonly nitro: number; readonly electric: number }>> = {
  easy: { nitro: 0.82, electric: 0.68 },
  medium: { nitro: 1, electric: 1 },
  hard: { nitro: 1.17, electric: 1.29 },
};

/** Grip of the tyres that are on over the lap, next to the car's own set in the dry: a quicker car takes more out of its pack. */
const traction = ({ setup, carId }: Ride, track: TrackDef, weather: Weather): number => {
  const over = (id: TireId, w: Weather): number => {
    const tire = TIRES.find((t) => t.id === id);
    return tire ? track.nodes.reduce((sum, n) => sum + tireGrip(tire, n.surface ?? track.surface, w), 0) : 1;
  };
  return over(setup.tire, weather) / over(carById(carId).defaultTire, 'dry');
};

/** What full advance draws on top of the kit's timing. Measured, see `championship/tuned-field.test.ts`. */
const TIMING_DRAW = 0.07;

/** Seconds a full tank or pack lasts here at the pace of the best of a field. Measured with the AI, see the test. */
export const runtime = (ride: Ride, track: TrackDef, pace: Difficulty, weather: Weather = 'dry'): number => {
  const spec = powertrainSpec(carById(ride.carId), ride.power, ride.setup);
  const effort = EFFORT[pace][ride.power];
  // A car that keeps its grip in the ruts is quicker there, and pays for it.
  const rugged = ruggedGrip(carById(ride.carId));
  const pull = track.nodes.reduce((sum, n) => sum + (rugged[surfaceIndex(n.surface ?? track.surface)] ?? 1), 0) / track.nodes.length;
  const hold = traction(ride, track, weather);
  // An engine drinks for turning over too, so the ground matters less to it.
  if (spec.type === 'nitro') return 4.48 / (spec.burn * effort * pull * track.draw ** 0.35 * hold ** 0.25);
  // A third cell stretches less than its share: the trucks that carry it are heavy.
  return (5.2 * spec.capacity * spec.cells ** 0.6) / (spec.maxCurrent * (1 + ride.setup.timing * TIMING_DRAW) * effort * pull ** 1.5 * track.draw * hold ** 0.9);
};

/** Seconds a race takes at the pace of a field. A session without an end is driven lap by lap. */
export const raceSeconds = (track: TrackDef, limit: RaceLimit): number => {
  if (limit.kind === 'open') return 0;
  const lap =
    track.nodes.reduce((sum, a, i) => {
      const b = track.nodes[(i + 1) % track.nodes.length] ?? a;
      return sum + Math.hypot(b.x - a.x, b.z - a.z);
    }, 0) / PACE;
  return limit.kind === 'time' ? limit.seconds + lap / 2 : limit.laps * lap;
};

/** Stops to plan for in a race at the pace of a field. */
export const expectedStops = (ride: Ride, track: TrackDef, limit: RaceLimit, pace: Difficulty, weather: Weather = 'dry'): number => {
  if (limit.kind === 'open') return 0;
  return Math.max(0, Math.ceil(raceSeconds(track, limit) / (runtime(ride, track, pace, weather) * 0.95)) - 1);
};

type Tune = 0 | 0.5 | 1;
/** A forecast is no promise: a tuned pack has to last with this much to spare. */
const SPARE = 1.12;

/**
 * How far to go with timing or needle: heat takes a few minutes to catch up with a greedy motor. Advanced timing
 * empties the pack sooner as well, and no lap time makes up for another stop.
 */
export const bestTune = (ride: Ride, track: TrackDef, limit: RaceLimit, pace: Difficulty, weather: Weather = 'dry'): Tune => {
  const seconds = raceSeconds(track, limit);
  const cool: Tune = seconds < 200 ? 1 : seconds < 400 ? 0.5 : 0;
  if (ride.power === 'nitro' || limit.kind === 'open') return cool;
  const packs = (timing: number): number => seconds / (runtime({ ...ride, setup: { ...ride.setup, timing } }, track, pace, weather) * 0.95);
  const kit = Math.ceil(packs(0));
  return ([1, 0.5] as const).find((t) => t <= cool && packs(t) * SPARE <= kit) ?? 0;
};

/** How much of that each field does: newcomers race the kit as it came, regulars play safe. */
const DARE: Readonly<Record<Difficulty, number>> = { easy: 0, medium: 0.5, hard: 1 };

/** The setup with which a rival of this field starts a race. */
export const tunedFor = (ride: Ride, track: TrackDef, limit: RaceLimit, field: Difficulty, weather: Weather): EntryConfig['setup'] => {
  const tune = bestTune(ride, track, limit, field, weather) * DARE[field];
  return { ...ride.setup, [ride.power === 'nitro' ? 'needle' : 'timing']: tune };
};
