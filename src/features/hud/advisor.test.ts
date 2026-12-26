import { describe, expect, it } from 'vitest';
import type { Competitor, Session } from '@/features/race';
import { createAdvisor } from './advisor';
import { createEnergyBook } from './timing';

const setting = (power: 'nitro' | 'electric' = 'electric', knockout = false) => {
  const pit = { inLane: false, servicing: false, toBox: 3, progress: 0 };
  const state = { energy: 0.9, temperature: 30, warnTemperature: 90 };
  const wheels = [{ bend: 0 }, { bend: 0 }, { bend: 0 }, { bend: 0 }];
  const car = { speed: 6, upright: 1, held: false, powertrain: { state }, wheels };
  const me = { index: 0, s: 10, progress: 100, bestLap: 20, lap: 2, place: 2, out: null as number | null, finished: false, resetting: 0, penalty: 0, wrongWay: false, missedGate: false, fitting: null as string | null, entry: { name: 'You', driver: 'player', power }, car, pit };
  const rival = { index: 1, s: 80, place: 1, finished: false, resetting: 0, entry: { name: 'Juno Park', driver: 'ai' }, car: { speed: 6 }, pit: { inLane: false } };
  const race = { phase: 'racing', time: 60, left: 100, lapper: null as typeof rival | null, startsIn: 0 };
  const session = {
    config: { limit: { kind: 'time', seconds: 180 }, start: 'grid', knockout }, competitors: [me, rival], track: { center: { length: 100 } },
    get phase() { return race.phase; }, get time() { return race.time; },
    remaining: () => race.left, startsIn: () => race.startsIn, lappedBy: () => race.lapper,
  };
  const advisor = createAdvisor(session as unknown as Session, me as unknown as Competitor, createEnergyBook());
  const read = (throttle = 1, seconds = 0.05): string => {
    advisor.step(seconds, throttle, 'press R');
    return advisor.message;
  };
  return { me, wheels, car, pit, state, rival, race, advisor, read };
};

describe('what a driver is told', () => {
  it('is nothing while all goes well', () => {
    const { advisor, read } = setting();
    expect(read()).toBe('');
    expect(advisor).toMatchObject({ urgent: false, filled: null, pitCalled: false });
  });

  it('warns whoever is last in a knockout, but not on the safe first lap, nor once out', () => {
    const { me, rival, read } = setting('electric', true);
    expect(read()).toBe('Last on the road: pass somebody before the line');
    me.lap = 0;
    expect(read()).toBe('');
    me.lap = 2;
    [me.place, rival.place] = [1, 2];
    expect(read()).toBe('');
    [me.out, me.finished, me.resetting] = [3, true, 2];
    expect(read()).toBe('');
  });

  it('says what a knock has bent, and that the crew is on it', () => {
    const { wheels, pit, state, read } = setting();
    wheels[2] = { bend: 0.4 };
    expect(read()).toBe('Rear left arm bent: the crew can straighten it');
    expect(read(1, 6)).toBe('');
    wheels[0] = { bend: 0.2 };
    expect(read()).toBe('2 arms bent: the crew can straighten them');
    state.energy = 0.05;
    expect(read()).toBe('Low battery: pit now');
    [pit.inLane, pit.servicing] = [true, true];
    expect(read()).toBe('In your box, then the bent arms');
  });

  it('puts the more urgent matter first', () => {
    const { me, car, state, rival, race, advisor, read } = setting('nitro');
    race.lapper = rival;
    expect(read()).toBe('Park is lapping you: leave room');
    state.temperature = 95;
    expect(read()).toBe('Engine overheating: lift off');
    state.energy = 0.05;
    expect(read()).toBe('Low fuel: pit now');
    expect(advisor).toMatchObject({ urgent: true, pitCalled: true });
    [rival.s, rival.car.speed] = [15, 0];
    expect(read()).toBe('Car stopped ahead');
    me.missedGate = true;
    expect(read()).toBe('Missed a gate: go back to the track');
    me.wrongWay = true;
    expect(read()).toBe('Wrong way');
    [car.upright, car.speed] = [0, 0];
    expect(read()).toBe('Rolled over: press R for a marshal');
    me.resetting = 2.34;
    expect(read()).toBe('Marshal on the way: 2.3 s');
    expect(advisor.urgent).toBe(false);
  });

  it('offers a marshal only after two seconds of going nowhere', () => {
    const { car, read } = setting();
    car.speed = 0;
    expect(read(1, 1.5)).toBe('');
    expect(read(0.2, 1.5)).toBe('');
    expect(read(1, 1.5)).toBe('');
    expect(read(1, 1)).toBe('Stuck? press R for a marshal');
  });

  it('leads into the box and lets go once the crew is done', () => {
    const { pit, advisor, read } = setting();
    pit.inLane = true;
    expect(read()).toBe('Stop in your box: 3.0 m');
    pit.toBox = 0.2;
    expect(read()).toBe('Stop here');
    [pit.servicing, pit.progress] = [true, 0.4];
    expect(read()).toBe('In your box: new pack going in');
    expect(advisor.filled).toBe(0.4);
    pit.servicing = false;
    pit.toBox = -2;
    advisor.served();
    expect(read()).toBe('');
    expect(advisor).toMatchObject({ filled: null, pitCalled: false });
    // The next visit starts afresh.
    pit.inLane = false;
    read();
    pit.inLane = true;
    expect(read()).toBe('Box missed: go round again');
  });
});
