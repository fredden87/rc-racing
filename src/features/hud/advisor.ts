import type { Competitor, Session } from '@/features/race';
import { tireById } from '@/features/surfaces';
import type { Obstacle } from './hazard';
import { hazardAhead } from './hazard';
import { startNote } from './start';
import type { EnergyBook } from './timing';
import { bentState, fillState, lastIn, needsStop, repairState, shortName, tyreState } from './timing';

export interface Advisor {
  /** What to show, empty for nothing. */
  readonly message: string;
  readonly urgent: boolean;
  /** 0..1 while the car is being serviced. */
  readonly filled: number | null;
  /** Whether the car should come in, or is on its way to its box. */
  readonly pitCalled: boolean;
  /** `marshal` says how to call one: "press R". */
  step(dt: number, throttle: number, marshal: string): void;
  /** The crew is done with the car. */
  served(): void;
}

/** Seconds a fresh knock is talked about. After that it is on the gauge. */
const KNOCK_NOTE = 5;

/** Picks the one thing a driver should know right now, most urgent first. */
export const createAdvisor = (session: Session, me: Competitor, energy: EnergyBook): Advisor => {
  const { config, competitors, track } = session;
  const { limit } = config;
  const { length } = track.center;
  const solo = competitors.length === 1;
  const nitro = me.entry.power === 'nitro';
  let served = false;
  /** Seconds of full throttle without getting anywhere. */
  let stuck = 0;
  /** How much was bent a step ago, and seconds left to say what a knock has done. */
  let bent = 0;
  let knocked = 0;

  const others = competitors.filter((c) => c !== me).map(
    (c): Obstacle => ({
      get s() {
        return c.s;
      },
      get speed() {
        return c.car.speed;
      },
      get resetting() {
        return c.resetting;
      },
      get finished() {
        return c.finished;
      },
      get inLane() {
        return c.pit.inLane;
      },
    }),
  );

  /** How much of the race is left in laps, null when it has no end. */
  const lapsToGo = (): number | null => {
    if (limit.kind === 'laps') return Math.max(0, limit.laps - me.progress / length);
    const left = session.remaining(me.index);
    return left === null ? null : left / (me.bestLap ?? length / 6.5) + 0.5;
  };

  /** What a knock has done, and to whom one can turn. */
  const bentNote = (): string => {
    const state = bentState(me.car.wheels);
    return `${state.endsWith(' bent') ? state.replace(' bent', ' arms bent') : `${state} arm bent`}: the crew can straighten ${state.endsWith(' bent') ? 'them' : 'it'}`;
  };

  const now = { message: '', urgent: false, filled: null as number | null, pitCalled: false };
  const say = (message: string, urgent = false): void => {
    now.message = message;
    now.urgent = urgent;
  };

  const step = (dt: number, throttle: number, marshal: string): void => {
    const power = me.car.powertrain.state;
    say('');
    now.filled = null;
    if (!me.pit.inLane) served = false;
    stuck = session.phase === 'racing' && !me.car.held && throttle > 0.5 && me.car.speed < 0.3 ? stuck + dt : 0;
    let bends = 0;
    for (const w of me.car.wheels) bends += w.bend;
    knocked = bends > bent ? KNOCK_NOTE : Math.max(0, knocked - dt);
    bent = bends;
    const empty = needsStop(power.energy, energy.lapsLeft(power.energy), lapsToGo());
    now.pitCalled = !me.finished && !me.pit.servicing && (me.pit.inLane ? !served : empty);
    if (session.phase === 'countdown') return say(solo ? '' : startNote(config, throttle, me.penalty));
    if (session.startsIn(me.index) > 0) return say(`You leave in ${Math.ceil(session.startsIn(me.index))} s`);
    if (me.out !== null) return;
    if (me.resetting > 0) return say(`Marshal on the way: ${me.resetting.toFixed(1)} s`);
    if (me.pit.servicing) {
      const fill = nitro ? fillState(energy.lapsLeft(power.energy), lapsToGo()) : { text: 'In your box: new pack going in', enough: false };
      now.filled = me.pit.progress;
      if (bent > 0 && !me.fitting) return say(repairState(fill.text));
      return say(me.fitting ? tyreState(fill.text, tireById(me.fitting).name, power.energy) : fill.text, fill.enough);
    }
    if (me.finished) return;
    if (me.pit.inLane && !served) {
      const d = me.pit.toBox;
      return say(d > 0.55 ? `Stop in your box: ${d.toFixed(1)} m` : d < -0.55 ? 'Box missed: go round again' : 'Stop here', Math.abs(d) <= 0.55);
    }
    if (me.car.upright < 0.2 && me.car.speed < 0.8) return say(`Rolled over: ${marshal} for a marshal`, true);
    if (me.wrongWay) return say('Wrong way', true);
    if (me.missedGate) return say('Missed a gate: go back to the track', true);
    if (stuck > 2) return say(`Stuck? ${marshal} for a marshal`);
    // Not on the first metres, where everybody is still getting away.
    if (session.time > 6 && hazardAhead(me.s, me.car.speed, length, others) !== null) return say('Car stopped ahead');
    if (empty) return say(nitro ? 'Low fuel: pit now' : 'Low battery: pit now', true);
    if (power.temperature >= power.warnTemperature) return say(nitro ? 'Engine overheating: lift off' : 'Motor overheating: ease off');
    if (knocked > 0 && bent > 0) return say(bentNote());
    const lapper = session.lappedBy(me.index);
    if (lapper) return say(`${shortName(lapper)} is lapping you: leave room`);
    if (config.knockout && lastIn(competitors) === me) say('Last on the road: pass somebody before the line');
  };

  return {
    get message() {
      return now.message;
    },
    get urgent() {
      return now.urgent;
    },
    get filled() {
      return now.filled;
    },
    get pitCalled() {
      return now.pitCalled;
    },
    step,
    served: () => {
      served = true;
    },
  };
};
