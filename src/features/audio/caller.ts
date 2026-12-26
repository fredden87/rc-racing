/** What race control says over the speakers: the timing computer that calls lap times, places and the clock. */
import type { Competitor, ResultRow, Session } from '@/features/race';
import { isNamed } from '@/features/race';

export interface Call {
  readonly text: string;
  /** Cuts off what is being said. */
  readonly urgent: boolean;
}

export interface Caller {
  lap(index: number, time: number, best: boolean): void;
  finished(index: number, place: number): void;
  /** A knockout is over for this car, with so many still in it. */
  out(index: number, place: number, left: number): void;
  jumpStart(index: number, seconds: number): void;
  marshal(index: number): void;
  /** Calls the person on marshal duty to a car. */
  help(index: number): void;
  /** Freestyle: what the judges give for a jump, and for the whole run. */
  jump(index: number, name: string, points: number): void;
  run(score: number, place: number, friend: number | null): void;
  /** The race is closed. */
  closed(rows: readonly Pick<ResultRow, 'index' | 'place'>[]): void;
  /** The first three on the podium, winner first, with the name of the series if they are honoured for one. */
  podium(order: readonly number[], series: string | null): void;
  /** What there is to say now, null for nothing. Once per frame, so that what happens together is said together. */
  next(): Call | null;
}

const PLACES = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth'];
const placeName = (place: number): string => PLACES[place - 1] ?? `Place ${place}`;

/** Marks on the clock that are called, seconds to go. */
const MARKS = [
  { at: 60, text: 'One minute to go' },
  { at: 30, text: 'Thirty seconds' },
  { at: 10, text: 'Ten seconds' },
] as const;

/** A rival this close is a fight worth a word, s: ahead there is something to catch, behind it has to be near. */
const REACH = { ahead: 3, behind: 1.5 };
/** Cars that lap a driver within so many seconds of each other are one train, s. */
const TRAIN = 8;
/** What a lap has to do to the gap before it is called closing or getting away, s. */
const PACE = 0.1;

/** A lap time as somebody would read it out: tenths, and minutes only when there are any. */
export const spokenTime = (seconds: number): string => {
  const tenths = Math.round(seconds * 10);
  const minutes = Math.floor(tenths / 600);
  const rest = ((tenths - minutes * 600) / 10).toFixed(1);
  return minutes === 0 ? rest : `${minutes} minute${minutes > 1 ? 's' : ''} ${rest}`;
};

/** Calls for whoever is at the controls. Rivals are only named when they win or fight with the driver, or every lap would be a list. */
export const createCaller = (session: Pick<Session, 'config' | 'competitors' | 'player' | 'guest' | 'remaining' | 'chase' | 'lappedBy' | 'time'>): Caller => {
  const { config, competitors, player, guest } = session;
  const racing = config.limit.kind !== 'open' && competitors.length > 1;
  const freestyle = config.mode === 'freestyle';
  const heat = config.start === 'staggered';
  /** On a stage the air belongs to the notes. */
  const rally = config.mode === 'rally';
  const drivers = [player, guest].filter((c): c is Competitor => c !== null);
  const name = (c: Competitor): string => `car ${c.entry.look.number}`;
  /** At the finish and on the podium people have names, also those at the controls if they gave one. */
  const honoured = (c: Competitor): string => (driver(c.index) && !isNamed(c.entry) ? name(c) : c.entry.name);
  const driver = (index: number): Competitor | undefined => drivers.find((c) => c.index === index);
  /** With two at the controls everybody has to hear who is meant. */
  const lead = (c: Competitor, text: string): string => (guest ? `${name(c)}. ${text}` : text);
  /** The nearest fight on the road, as the timing computer reads it out. Null when the driver is on their own. */
  const fight = (c: Competitor): string | null => {
    const at = (place: number): Competitor | undefined => competitors.find((o) => o.place === place && !o.finished);
    const called = (o: Competitor): string => (driver(o.index) ? name(o) : o.entry.name.slice(o.entry.name.lastIndexOf(' ') + 1));
    const front = at(c.place - 1);
    const rear = at(c.place + 1);
    const ahead = front ? session.chase(c.index, front.index) : null;
    const behind = rear ? session.chase(rear.index, c.index) : null;
    const near = ahead && ahead.laps === 0 && ahead.seconds < REACH.ahead ? ahead.seconds : Infinity;
    const pressed = behind && behind.laps === 0 && behind.seconds < REACH.behind ? behind.seconds : Infinity;
    if (front && ahead && near <= pressed && near < Infinity) {
      const how = ahead.trend === null || Math.abs(ahead.trend) < PACE ? '' : ahead.trend < 0 ? ', and the gap is closing' : ', and pulling away';
      return `${upper(called(front))} ${ahead.seconds.toFixed(1)} ahead${how}`;
    }
    if (rear && behind && pressed < Infinity) {
      const how = behind.trend !== null && behind.trend < -PACE ? ', and closing' : '';
      return `${upper(called(rear))} ${behind.seconds.toFixed(1)} behind${how}`;
    }
    return null;
  };
  const upper = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

  let lines: string[] = [];
  /** Laps to call. Their places are only settled when the whole field has moved. */
  const laps = new Map<number, string>();
  let urgent = false;
  let won = false;
  const lastLap = new Set<number>();
  const clock = new Map<number, number>();
  /** When a car was last about to lap a driver. */
  const lapped = new Map<number, number>();

  const watch = (c: Competitor): void => {
    if (!(racing || freestyle) || c.finished) return;
    if (c.lastLapCalled && !lastLap.has(c.index)) {
      lastLap.add(c.index);
      lines.unshift(lead(c, 'Last lap'));
      urgent = true;
    }
    // Once for a whole train of cars that comes by.
    const lapper = racing ? session.lappedBy(c.index) : null;
    if (lapper) {
      if (session.time - (lapped.get(c.index) ?? -Infinity) > TRAIN) lines.push(`${upper(name(c))}, ${lapper.place === 1 ? 'the leader is' : 'faster car'} behind you`);
      lapped.set(c.index, session.time);
    }
    const left = session.remaining(c.index);
    if (left === null) return;
    const before = clock.get(c.index) ?? left;
    clock.set(c.index, left);
    // One clock for all of a main; two in a heat, where each has its own.
    if (c !== drivers[0] && !heat) return;
    const mark = MARKS.find(({ at }) => before > at && left <= at);
    if (mark) lines.push(heat ? lead(c, mark.text) : mark.text);
  };

  return {
    lap: (index, time, best) => {
      const c = driver(index);
      if (!c || c.finished || freestyle || rally) return;
      const fastest = racing && best && competitors.every((o) => o === c || o.bestLap === null || o.bestLap > time);
      const praise = c.lap > 1 && best ? (fastest ? 'Fastest lap, ' : 'Best lap, ') : '';
      laps.set(index, `${praise}${spokenTime(time)}`);
    },
    finished: (index, place) => {
      const c = competitors[index];
      if (!c || !racing) return;
      laps.delete(index);
      if (driver(index)) {
        lines.push(heat ? lead(c, 'Heat complete') : place === 1 ? `Finished. ${upper(honoured(c))} takes the win` : lead(c, `Finished, ${placeName(place).toLowerCase()} place`));
        urgent = true;
      } else if (place === 1 && !heat) lines.push(`${c.entry.name} takes the win`);
      if (place === 1) won = true;
    },
    out: (index, place, left) => {
      const c = competitors[index];
      if (!c || (left < 2 && !driver(index))) return;
      laps.delete(index);
      lines.push(driver(index) ? `${upper(name(c))}, you are out. ${placeName(place)} place` : `${upper(name(c))} is out${left === 2 ? '. Two left' : ''}`);
      if (driver(index)) urgent = true;
    },
    jumpStart: (index, seconds) => {
      const c = driver(index);
      if (!c) return;
      lines.push(`Jump start, ${name(c)}. ${seconds} seconds`);
      urgent = true;
    },
    marshal: (index) => {
      const c = driver(index);
      if (c) lines.push(`Marshal, ${name(c)}`);
    },
    help: (index) => {
      const c = competitors[index];
      if (c) lines.push(`Marshal, ${name(c)}`);
    },
    jump: (index, what, points) => {
      const c = driver(index);
      if (c) lines.push(lead(c, points > 0 ? `${what}, ${points}` : 'No points'));
    },
    run: (score, place, friend) => {
      const winner = place === 1 ? player : guest;
      lines = [
        friend === null || !winner
          ? `Time. ${score} points, ${placeName(place).toLowerCase()} place`
          : friend === score
            ? `Time. ${score} points each`
            : `Time. ${upper(name(winner))} wins, ${Math.max(score, friend)} to ${Math.min(score, friend)}`,
      ];
      urgent = true;
    },
    closed: (rows) => {
      if (!racing || won || heat) return;
      const first = rows.find((r) => r.place === 1);
      const c = first && competitors[first.index];
      if (c) lines.push(`${honoured(c)} takes the win`);
    },
    podium: (order, series) => {
      const called = order.flatMap((i) => competitors[i] ?? []).map(honoured);
      const [first, second, third] = called;
      if (series !== null) lines.push(`The final standings of the ${series}`);
      if (third) lines.push(`In third place, ${third}`);
      if (second) lines.push(`Second, ${second}`);
      if (first) lines.push(series === null ? `And the winner: ${first}` : `And your champion: ${first}`);
      urgent = true;
    },
    next: () => {
      for (const c of drivers) {
        const time = laps.get(c.index);
        // On the way round the order of a heat is only a forecast.
        if (time !== undefined) {
          lines.push(lead(c, racing && !heat ? `${placeName(c.place)}. ${time}` : time));
          // With two at the controls the laps alone fill the air.
          const rival = racing && !heat && !guest && c.lap > 1 ? fight(c) : null;
          if (rival) lines.push(rival);
        }
        watch(c);
      }
      laps.clear();
      if (lines.length === 0) return null;
      const call = { text: lines.map((l) => `${upper(l)}.`).join(' '), urgent };
      lines = [];
      urgent = false;
      return call;
    },
  };
};
