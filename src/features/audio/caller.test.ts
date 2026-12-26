import { describe, expect, it } from 'vitest';
import type { Competitor, Session } from '@/features/race';
import { createCaller, spokenTime } from './caller';

type Car = { -readonly [K in 'index' | 'place' | 'lap' | 'bestLap' | 'finished' | 'lastLapCalled']: Competitor[K] } & { entry: { name: string; look: { number: number } } };

const race = (changes: { mode?: Session['config']['mode']; start?: 'grid' | 'staggered'; limit?: Session['config']['limit']; two?: boolean; field?: number } = {}) => {
  const cars: Car[] = Array.from({ length: changes.field ?? 4 }, (_, index) => ({
    index, place: index + 1, lap: 0, bestLap: null, finished: false, lastLapCalled: false, entry: { name: ['You', 'Juno Park', 'Priya Dass', 'Teo Marsh'][index] ?? '', look: { number: index + 5 } },
  }));
  const [me, friend] = cars;
  if (!me) throw new Error('no car');
  const clock = { left: 120 };
  const behind: { car: Car | null } = { car: null };
  /** Seconds between two cars by "rear front", and what the last lap did to them. */
  const gaps = new Map<string, { laps: number; seconds: number; trend: number | null }>();
  const session = {
    config: { mode: changes.mode ?? 'quick', start: changes.start ?? 'grid', limit: changes.limit ?? { kind: 'time', seconds: 120 } },
    get time() { return 120 - clock.left; }, competitors: cars, player: me, guest: changes.two ? friend : null, remaining: () => clock.left, chase: (rear: number, front: number) => gaps.get(`${rear} ${front}`) ?? null, lappedBy: () => behind.car,
  } as unknown as Session;
  return { me, cars, clock, gaps, behind, caller: createCaller(session) };
};

describe('what race control says', () => {
  it('reads times out loud in tenths', () => {
    expect(spokenTime(21.46)).toBe('21.5');
    expect(spokenTime(62.31)).toBe('1 minute 2.3');
    expect(spokenTime(59.98)).toBe('1 minute 0.0');
  });

  it('calls the place and the time of a lap once the field has settled, and nothing for a rival', () => {
    const { me, caller } = race();
    expect(caller.next()).toBeNull();
    me.lap = 1;
    caller.lap(0, 23.92, true);
    caller.lap(1, 22, true);
    me.place = 2;
    expect(caller.next()).toEqual({ text: 'Second. 23.9.', urgent: false });
    expect(caller.next()).toBeNull();
  });

  it('says who is out of a knockout, and leaves the last word to the winner', () => {
    const { caller } = race();
    caller.out(2, 4, 3);
    expect(caller.next()).toEqual({ text: 'Car 7 is out.', urgent: false });
    caller.out(3, 3, 2);
    expect(caller.next()?.text).toBe('Car 8 is out. Two left.');
    caller.finished(0, 1);
    caller.out(1, 2, 1);
    expect(caller.next()?.text).toBe('Finished. Car 5 takes the win.');
    caller.out(0, 2, 1);
    expect(caller.next()).toEqual({ text: 'Car 5, you are out. Second place.', urgent: true });
  });

  it('praises a best lap, and the fastest of the race', () => {
    const { me, cars, caller } = race();
    me.lap = 2;
    caller.lap(0, 20.9, true);
    expect(caller.next()?.text).toBe('First. Fastest lap, 20.9.');
    if (cars[1]) cars[1].bestLap = 20;
    caller.lap(0, 20.8, true);
    expect(caller.next()?.text).toBe('First. Best lap, 20.8.');
  });

  it('calls the nearest fight at the end of a lap, and nobody who is far away', () => {
    const { me, cars, gaps, caller } = race();
    const [, front, rear] = cars;
    if (!front || !rear) throw new Error('no rivals');
    [front.place, me.place, rear.place] = [1, 2, 3];
    const lap = (): string | undefined => {
      caller.lap(0, 23, false);
      return caller.next()?.text;
    };
    gaps.set('0 1', { laps: 0, seconds: 1.52, trend: -0.3 });
    gaps.set('2 0', { laps: 0, seconds: 1.8, trend: -0.4 });
    me.lap = 1;
    expect(lap()).toBe('Second. 23.0.');
    me.lap = 2;
    expect(lap()).toBe('Second. 23.0. Park 1.5 ahead, and the gap is closing.');
    gaps.set('0 1', { laps: 0, seconds: 1.5, trend: 0.02 });
    expect(lap()).toBe('Second. 23.0. Park 1.5 ahead.');
    gaps.set('2 0', { laps: 0, seconds: 0.4, trend: -0.4 });
    expect(lap()).toBe('Second. 23.0. Dass 0.4 behind, and closing.');
    gaps.set('0 1', { laps: 1, seconds: 0.2, trend: null });
    gaps.set('2 0', { laps: 0, seconds: 6, trend: -2 });
    expect(lap()).toBe('Second. 23.0.');
  });

  it('warns once of the cars that lap the driver, however many follow each other', () => {
    const { cars, clock, behind, caller } = race();
    const [, leader, other] = cars;
    if (!leader || !other) throw new Error('no rivals');
    [leader.place, other.place] = [1, 2];
    behind.car = leader;
    expect(caller.next()?.text).toBe('Car 5, the leader is behind you.');
    clock.left -= 3;
    behind.car = other;
    expect(caller.next()).toBeNull();
    clock.left -= 20;
    expect(caller.next()?.text).toBe('Car 5, faster car behind you.');
  });

  it('counts the time down, each mark once', () => {
    const { clock, caller } = race();
    const said: string[] = [];
    for (clock.left = 120; clock.left > 0; clock.left -= 0.25) {
      const call = caller.next();
      if (call) said.push(call.text);
    }
    expect(said).toEqual(['One minute to go.', 'Thirty seconds.', 'Ten seconds.']);
  });

  it('puts the last lap first and cuts in for it', () => {
    const { me, caller } = race({ limit: { kind: 'laps', laps: 5 } });
    me.lap = 4;
    me.lastLapCalled = true;
    caller.lap(0, 21, false);
    expect(caller.next()).toEqual({ text: 'Last lap. First. 21.0.', urgent: true });
    expect(caller.next()).toBeNull();
  });

  it('calls a driver with a name by it once there is something to celebrate', () => {
    const { me, caller } = race();
    me.entry.name = 'Alex Rowe';
    me.finished = true;
    caller.finished(0, 1);
    expect(caller.next()?.text).toBe('Finished. Alex Rowe takes the win.');
    caller.podium([0, 1, 2], null);
    expect(caller.next()?.text).toBe('In third place, Priya Dass. Second, Juno Park. And the winner: Alex Rowe.');
  });

  it('names the winner once and places the driver', () => {
    const { me, caller } = race();
    caller.finished(1, 1);
    expect(caller.next()?.text).toBe('Juno Park takes the win.');
    me.lap = 5;
    caller.lap(0, 21, false);
    me.finished = true;
    caller.finished(0, 2);
    expect(caller.next()?.text).toBe('Finished, second place.');
    caller.closed([{ index: 1, place: 1 }]);
    expect(caller.next()).toBeNull();
    caller.podium([1, 0, 2], null);
    expect(caller.next()?.text).toBe('In third place, Priya Dass. Second, car 5. And the winner: Juno Park.');
    caller.podium([0, 1, 2], 'Tarmac Trophy');
    expect(caller.next()?.text).toBe('The final standings of the Tarmac Trophy. In third place, Priya Dass. Second, Juno Park. And your champion: car 5.');
  });

  it('says who is meant when two share the screen', () => {
    const { cars, caller } = race({ two: true });
    for (const c of cars) c.lap = 1;
    caller.lap(1, 22, true);
    expect(caller.next()?.text).toBe('Car 6. Second. 22.0.');
    caller.jumpStart(1, 10);
    expect(caller.next()?.text).toBe('Jump start, car 6. 10 seconds.');
  });

  it('keeps places out of heats and practice', () => {
    const heat = race({ start: 'staggered' });
    heat.me.lap = 1;
    heat.caller.lap(0, 22, true);
    expect(heat.caller.next()?.text).toBe('22.0.');
    const alone = race({ limit: { kind: 'open' }, field: 1 });
    alone.me.lap = 2;
    alone.caller.lap(0, 21.5, true);
    expect(alone.caller.next()?.text).toBe('Best lap, 21.5.');
  });

  it('reads out what the judges give in freestyle, and the clock, but no laps', () => {
    const { me, clock, caller } = race({ mode: 'freestyle', field: 1, limit: { kind: 'time', seconds: 90 } });
    clock.left = 31;
    expect(caller.next()).toBeNull();
    clock.left = 29.9;
    me.lap = 2;
    caller.lap(0, 12, true);
    caller.jump(0, 'Backflip', 205);
    expect(caller.next()?.text).toBe('Backflip, 205. Thirty seconds.');
    caller.jump(0, 'Big air', 0);
    expect(caller.next()?.text).toBe('No points.');
    caller.run(1420, 2, null);
    expect(caller.next()).toEqual({ text: 'Time. 1420 points, second place.', urgent: true });
    caller.run(900, 1, 900);
    expect(caller.next()?.text).toBe('Time. 900 points each.');
  });
});
