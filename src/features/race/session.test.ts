import { describe, expect, it } from 'vitest';
import type { EventBus } from '@/shared';
import { createEventBus, FIXED_DT, wrap } from '@/shared';
import { carById, defaultSetup } from '@/features/cars';
import type { LinePoint } from '@/features/tracks';
import type { EntryConfig, PlayerControl, Session, SessionConfig } from './index';
import { createSession, gridFromResults, JUMP_START_PENALTY, LapCompleted, PenaltyGiven, PitService, SessionFinished } from './index';

const entry = (driver: EntryConfig['driver'], i = 0, power: 'electric' | 'nitro' = 'electric'): EntryConfig => ({
  name: `Driver ${i}`,
  driver,
  carId: 'quadrel',
  power,
  setup: defaultSetup(carById('quadrel')),
  look: { livery: 'signal', custom: null, number: i },
  skill: i / 6,
});
const config = (entries: EntryConfig[], laps: number): SessionConfig => ({
  mode: 'quick',
  trackId: 'foxhole',
  time: 'noon',
  limit: { kind: 'laps', laps },
  start: 'grid',
  difficulty: 'medium',
  seed: 5,
  assists: { steering: 0.5, stability: 0.5 },
  entries,
});
const run = (s: Session, seconds: number, until?: () => boolean): void => {
  for (let i = 0; i < seconds / FIXED_DT; i++) {
    s.step(FIXED_DT);
    if (until?.()) return;
  }
};
/** Carries the player's car along the centre line (or any path) at a set speed, without driving physics. */
const carry = (s: Session, bus: EventBus, metres: number, speed: number, offset: (s: number) => number = () => 0): void => {
  void bus;
  const me = s.player;
  if (!me) throw new Error('no player');
  const p: LinePoint = { x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 };
  let at = me.s;
  const dir = Math.sign(metres);
  for (let d = 0; d < Math.abs(metres); d += speed * FIXED_DT) {
    at = wrap(at + dir * speed * FIXED_DT, s.track.center.length);
    s.track.center.at(at, p);
    const off = offset(at);
    me.car.position.x = p.x + p.tz * off;
    me.car.position.z = p.z - p.tx * off;
    me.car.velocity.x = p.tx * speed * dir;
    me.car.velocity.z = p.tz * speed * dir;
    me.car.position.y = s.track.ground.heightAt(me.car.position.x, me.car.position.z) + me.car.params.cgHeight;
    s.step(FIXED_DT);
  }
};
/** Metres from `at` ahead to the start line. */
const signedToLine = (at: number, s: Session): number => wrap(s.track.startS - at, s.track.center.length);
const started = (laps = 3): { s: Session; bus: EventBus } => {
  const bus = createEventBus();
  const s = createSession(config([entry('player')], laps), bus, () => undefined);
  run(s, 6, () => s.phase === 'racing');
  return { s, bus };
};

describe('the timing loop', () => {
  it('agrees with the order on the track, and compares laps once there are any', () => {
    const s = createSession(config([1, 2, 3, 4].map((i) => entry('ai', i)), 5), createEventBus(), null);
    run(s, 30, () => s.time > 12);
    const inOrder = (): number[] => [...s.competitors].sort((a, b) => a.place - b.place).map((c) => c.index);
    const [first = 0, second = 0] = inOrder();
    expect(s.gap(first, first)).toEqual({ laps: 0, seconds: 0 });
    expect(s.chase(second, first)?.trend).toBeNull();
    run(s, 50, () => s.competitors.every((c) => c.lap >= 2));
    const order = inOrder();
    for (const [i, rear] of order.slice(1).entries()) {
      const chase = s.chase(rear, order[i] ?? 0);
      if (!chase) continue;
      expect(chase.seconds).toBeGreaterThanOrEqual(0);
      expect(chase.seconds).toBeLessThan(25);
      if (chase.laps === 0) expect(Math.abs(chase.trend ?? NaN)).toBeLessThan(25);
    }
    expect(s.chase(order[3] ?? 0, order[0] ?? 0)?.seconds).toBeGreaterThan(0);
  });
});

describe('a car a lap down', () => {
  it('is told of whoever laps it, only while they are right behind', () => {
    const s = createSession(config([entry('player'), entry('ai', 5)], 9), createEventBus(), () => undefined);
    const [me, rival] = s.competitors;
    let from = NaN;
    let last = NaN;
    // The player never leaves the grid: the rival comes round once and goes by.
    run(s, 45, () => {
      if (s.lappedBy(0) === rival) {
        if (Number.isNaN(from)) from = s.time;
        last = s.time;
      }
      return (rival?.progress ?? 0) > s.track.center.length * 1.3;
    });
    expect(me?.progress).toBeLessThan(5);
    expect(from).toBeGreaterThan(15);
    expect(last - from).toBeLessThan(3);
    expect(s.lappedBy(0)).toBeNull();
    expect(s.lappedBy(1)).toBeNull();
  });
});

describe('two drivers at one machine', () => {
  const pair = (over: Partial<SessionConfig> = {}, control: PlayerControl = () => undefined): { s: Session; bus: EventBus } => {
    const bus = createEventBus();
    return { s: createSession({ ...config([entry('ai', 1), entry('guest', 2), entry('player', 3)], 1), ...over }, bus, control), bus };
  };

  it('hands each their own car', () => {
    const { s } = pair({}, (car, seat) => {
      if (s.phase === 'racing') car.input.throttle = seat === 'guest' ? 1 : 0;
    });
    run(s, 6, () => s.time > 1);
    expect(s.guest?.index).toBe(1);
    expect(s.player?.index).toBe(2);
    expect(s.guest?.car.speed).toBeGreaterThan(5);
    expect(s.player?.car.speed).toBeLessThan(0.5);
  });

  it('holds both to the start: an early guest pays, the player does not', () => {
    const { s } = pair({}, (car, seat) => {
      car.input.throttle = seat === 'guest' ? 1 : 0;
    });
    run(s, 6, () => s.phase === 'racing');
    expect([s.guest?.penalty, s.player?.penalty]).toEqual([JUMP_START_PENALTY, 0]);
  });

  it('gives the guest a marshal of their own', () => {
    const { s } = pair();
    run(s, 6, () => s.phase === 'racing');
    s.requestReset(1);
    expect(s.guest?.resets).toBe(1);
    expect(s.player?.resets).toBe(0);
  });
});

describe('race session', () => {
  it('counts a lap only after a full tour of the track', () => {
    const { s, bus } = started();
    const laps: number[] = [];
    bus.on(LapCompleted, (e) => laps.push(e.time));
    carry(s, bus, 5, 8);
    expect(s.player?.lap).toBe(0);
    carry(s, bus, s.track.center.length - 8, 8);
    expect(s.player?.lap).toBe(0);
    carry(s, bus, 8, 8);
    expect(s.player?.lap).toBe(1);
    expect(laps[0]).toBeGreaterThan(17);
    expect(laps[0]).toBeLessThan(21);
  });

  it('notes which laps a marshal or a pit stop had a part in', () => {
    const { s, bus } = started(20);
    const me = s.player;
    if (!me) throw new Error('no player');
    const length = s.track.center.length;
    const half = (): void => carry(s, bus, length / 2, 9);
    // Just past the line, then four laps: clean, with a marshal, with a stop, clean.
    carry(s, bus, signedToLine(me.s, s) + 1, 6);
    half();
    half();
    half();
    s.requestReset(me.index);
    run(s, 12, () => me.resetting === 0);
    half();
    half();
    me.pit.stops++;
    half();
    half();
    half();
    carry(s, bus, 4, 6);
    expect(s.results()[0]?.lapLog.map((l) => l.note)).toEqual(['clean', 'marshal', 'stop', 'clean']);
    expect(s.results()[0]?.lapLog.map((l) => l.time)).toEqual(me.lapTimes);
  });

  it('gives nothing for driving back and forth over the line', () => {
    const { s, bus } = started();
    for (let i = 0; i < 4; i++) {
      carry(s, bus, 4, 5);
      carry(s, bus, -4, 5);
    }
    expect(s.player?.lap).toBe(0);
  });

  it('flags wrong-way driving', () => {
    const { s, bus } = started();
    carry(s, bus, 12, 6);
    expect(s.player?.wrongWay).toBe(false);
    carry(s, bus, -8, 5);
    expect(s.player?.wrongWay).toBe(true);
  });

  it('detects a shortcut and puts the car back where it left', () => {
    const { s, bus } = started();
    const me = s.player;
    if (!me) throw new Error('no player');
    carry(s, bus, 20, 8);
    const before = me.progress;
    // Jump across the infield to a point 60 m further on.
    const p: LinePoint = { x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 };
    s.track.center.at(me.s + 60, p);
    me.car.place(p.x, p.z, Math.atan2(p.tx, p.tz));
    run(s, 1);
    expect(me.missedGate).toBe(true);
    expect(me.progress).toBeLessThan(before + 10);
    run(s, 7);
    expect(me.resets).toBe(1);
    expect(me.missedGate).toBe(false);
    expect(Math.abs(me.s - wrap(s.track.startS + before, s.track.center.length))).toBeLessThan(12);
  });

  it('services a car that stops in its own pit box, and only there', () => {
    const { s, bus } = started(20);
    const me = s.player;
    const box = s.track.pit.boxes[0];
    const other = s.track.pit.boxes[3];
    if (!me || !box || !other) throw new Error('no pit box');
    const states: string[] = [];
    bus.on(PitService, (e) => states.push(e.state));
    me.car.place(other.x, other.z, other.yaw);
    run(s, 2);
    expect(states).toEqual([]);
    me.car.powertrain.state.energy = 0.2;
    me.car.place(box.x, box.z, box.yaw);
    run(s, 8);
    expect(states).toEqual(['start', 'done']);
    expect(me.pit.stops).toBe(1);
    expect(me.car.powertrain.state.energy).toBeGreaterThan(0.98);
  });

  it('ends a fuel stop on a fresh pull of the throttle, with what is in the tank by then', () => {
    const stop = (power: 'nitro' | 'electric', throttle: (t: number) => number): { energy: number; seconds: number } => {
      const s = createSession(config([entry('player', 0, power)], 20), createEventBus(), () => undefined);
      run(s, 6, () => s.phase === 'racing');
      const me = s.player;
      const box = s.track.pit.boxes[0];
      if (!me || !box) throw new Error('no pit box');
      me.car.powertrain.state.energy = 0.2;
      me.car.place(box.x, box.z, box.yaw);
      let seconds = 0;
      for (; seconds < 12 && me.pit.stops === 0; seconds += FIXED_DT) {
        me.car.input.throttle = throttle(seconds);
        s.step(FIXED_DT);
      }
      return { energy: me.car.powertrain.state.energy, seconds };
    };
    const full = stop('nitro', () => 0);
    const splash = stop('nitro', (t) => (t > 2 ? 1 : 0));
    expect(full.energy).toBeGreaterThan(0.98);
    expect(splash.energy).toBeGreaterThan(0.35);
    expect(splash.energy).toBeLessThan(0.6);
    expect(splash.seconds).toBeLessThan(full.seconds - 1.5);
    // A pack goes in whole.
    expect(stop('electric', (t) => (t > 2 ? 1 : 0)).energy).toBeGreaterThan(0.98);
  });

  it('runs a full field of AI cars to the finish, the same way every time', () => {
    const play = (): string => {
      const bus = createEventBus();
      const field = [0, 1, 2, 3, 4, 5].map((i) => entry('ai', i, i % 2 ? 'nitro' : 'electric'));
      const s = createSession(config(field, 2), bus, null);
      let out = '';
      bus.on(SessionFinished, (e) => {
        out = JSON.stringify(e.results.map((r) => [r.name, r.time, r.bestLap]));
      });
      run(s, 180, () => s.phase === 'finished');
      expect(s.phase).toBe('finished');
      expect(s.competitors.every((c) => c.finished)).toBe(true);
      if (process.env['DRIVE_REPORT'] === '1') console.log(out, s.competitors.map((c) => c.resets));
      return out;
    };
    expect(play()).toBe(play());
  });

  it('ends a timed race with the lap in progress, laps before time', () => {
    const field = [0, 1, 2].map((i) => entry('ai', i));
    const s = createSession({ ...config(field, 0), limit: { kind: 'time', seconds: 45 } }, createEventBus(), null);
    run(s, 140, () => s.phase === 'finished');
    const rows = s.results();
    expect(s.phase).toBe('finished');
    for (const r of rows) expect(r.time ?? 0).toBeGreaterThanOrEqual(45);
    for (let i = 1; i < rows.length; i++) expect(rows[i - 1]?.laps).toBeGreaterThanOrEqual(rows[i]?.laps ?? 0);
  });

  it('closes a timed race 40 seconds after the winner, also for a player still out there', () => {
    const s = createSession({ ...config([entry('player'), entry('ai', 3)], 0), limit: { kind: 'time', seconds: 30 } }, createEventBus(), null);
    run(s, 20);
    expect(s.closesIn).toBeNull();
    run(s, 80, () => s.competitors[1]?.finished === true);
    run(s, 10);
    expect(s.closesIn).toBeCloseTo(30, 0);
    run(s, 60, () => s.phase === 'finished');
    expect(s.phase).toBe('finished');
    expect(s.closesIn).toBeNull();
    expect(s.player?.finished).toBe(false);
    expect(s.player?.place).toBe(2);
  });

  it('closes a timed race that nobody finishes', () => {
    const s = createSession({ ...config([entry('player')], 0), limit: { kind: 'time', seconds: 10 } }, createEventBus(), () => undefined);
    run(s, 4 + 10 + 40, () => s.phase === 'finished');
    expect(s.phase).toBe('racing');
    run(s, 45, () => s.phase === 'finished');
    expect(s.phase).toBe('finished');
    expect(s.results()[0]?.time).toBeNull();
  });

  it('puts a car that never took the flag behind a finisher on the same laps', () => {
    const bus = createEventBus();
    // The player gets half way round the third lap and parks. The rival takes the flag after two.
    const s = createSession({ ...config([entry('player'), entry('ai', 3)], 0), limit: { kind: 'time', seconds: 30 } }, bus, () => undefined);
    run(s, 6, () => s.phase === 'racing');
    carry(s, bus, s.track.center.length * 2.4, 14);
    const rival = s.competitors[1];
    run(s, 60, () => rival?.finished === true);
    expect([s.player?.lap, rival?.lap]).toEqual([2, 2]);
    // Still out there with a lap to gain, the player is ahead on the road.
    expect(s.player?.place).toBe(1);
    run(s, 60, () => s.phase === 'finished');
    expect(s.results().map((r) => [r.isPlayer, r.place, r.time === null])).toEqual([
      [false, 1, false],
      [true, 2, true],
    ]);
  });

  it('sets a car down with a run-up to the gate it missed, never on its line', () => {
    const { track } = started().s;
    const length = track.center.length;
    const spacing = length / track.checkpoints.length;
    // A jump behind the gate would move the spot back anyway, so take the gates on plain ground.
    const plain = track.checkpoints.flatMap((gate, i) =>
      i > 0 && track.jumps.every((j) => wrap(gate - j.takeoff + 4, length) > wrap(j.landing - j.takeoff, length) + 8) ? [i] : [],
    );
    expect(plain.length).toBeGreaterThan(3);
    let trapped = 0;
    for (const index of plain) {
      const { s, bus } = started();
      const me = s.player;
      if (!me) throw new Error('no player');
      const travelled = (): number => wrap(me.s - track.startS + 5, length) - 5 - index * spacing;
      // Wide past that gate for good, then backwards on the track until just past its line.
      carry(s, bus, 6.5 - travelled(), 8, (at) => {
        const past = wrap(at - track.startS, length) - index * spacing + 1.4;
        return past > 0 && past < 9 ? -track.pit.side * 3 : 0;
      });
      carry(s, bus, 0.15 - travelled(), 1);
      // On the line to the millimetre: the furthest a car gets without passing the gate.
      if (Math.abs(me.progress - index * spacing) > 1e-6) continue;
      trapped++;
      s.requestReset(me.index);
      run(s, 5, () => me.resetting === 0);
      expect(travelled()).toBeLessThan(-0.5);
      const before = me.progress;
      carry(s, bus, 4, 5);
      expect(me.missedGate).toBe(false);
      expect(me.progress).toBeGreaterThan(before + 3);
    }
    expect(trapped).toBeGreaterThan(1);
  });

  it('counts a gate passed beside the track only once the car has rejoined', () => {
    const wide = (back: boolean): Session => {
      const { s, bus } = started();
      const gate = s.track.center.length / s.track.checkpoints.length;
      const from = s.player?.s ?? 0;
      // Off the edge away from the pit lane, from just before the second gate, for a few metres or for good.
      carry(s, bus, gate + 8, 6, (at) => {
        const past = wrap(at - from, s.track.center.length) - gate + 1.4;
        return past > 0 && (past < 4 || !back) ? -2.5 : 0;
      });
      return s;
    };
    const rejoined = wide(true).player;
    const lost = wide(false);
    const gone = lost.player;
    expect(rejoined?.missedGate).toBe(false);
    expect(gone?.offTrack).toBe(true);
    expect(gone?.missedGate).toBe(true);
    expect(rejoined?.progress ?? 0).toBeGreaterThan((gone?.progress ?? 0) + 5);
    // The marshal sets it down where it left the track, not back at the gate before.
    const left = lost.track.center.length / lost.track.checkpoints.length - 1.4;
    run(lost, 9, () => (gone?.resets ?? 0) > 0 && gone?.resetting === 0);
    expect(gone?.resets).toBe(1);
    expect(Math.abs((gone?.progress ?? 0) - left)).toBeLessThan(2.5);
  });

  it('sends a marshal unasked to a car that landed over the edging, not to one leaning on it', () => {
    const parked = (side: number): Session => {
      const { s, bus } = started();
      carry(s, bus, 8, 6);
      const p: LinePoint = { x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 };
      s.track.center.at(s.player?.s ?? 0, p);
      // Away from the pit lane; the edging stands 0.1 m outside the track.
      const off = -(p.half + side);
      s.player?.car.place(p.x + p.tz * off, p.z - p.tx * off, Math.atan2(p.tx, p.tz));
      run(s, 2.5);
      return s;
    };
    const inside = parked(-0.1);
    expect(inside.player?.offTrack).toBe(false);
    expect(inside.player?.resets).toBe(0);
    const over = parked(0.3);
    const me = over.player;
    expect(me?.resets).toBe(1);
    run(over, 4, () => me?.resetting === 0);
    expect(me?.offTrack).toBe(false);
    expect(Math.abs(me?.offset ?? 9)).toBeLessThan(0.2);
  });

  it('leaves a car alone while the pit crew works on it', () => {
    const { s, bus } = started();
    const me = s.player;
    const box = s.track.pit.boxes[me?.index ?? 0];
    if (!me || !box) throw new Error('no box');
    // Two gates on, then back in the box: that is a missed gate, but the car is in good hands until the service is over.
    carry(s, bus, (s.track.center.length / s.track.checkpoints.length) * 1.3 + 2, 6);
    me.car.place(box.x, box.z, box.yaw);
    run(s, 1);
    expect(me.missedGate).toBe(true);
    expect(me.pit.servicing).toBe(true);
    let served = false;
    run(s, 12, () => (served = me.pit.stops > 0));
    expect(served).toBe(true);
    expect(me.resets).toBe(0);
  });

  it('sends a marshal unasked to turn over a car on its roof', () => {
    const { s, bus } = started();
    carry(s, bus, 8, 6);
    const me = s.player;
    if (!me) throw new Error('no player');
    // Half a turn about the long axis, on top of the heading.
    const { x, y, z, w } = me.car.rotation;
    Object.assign(me.car.rotation, { x: y, y: -x, z: w, w: -z });
    me.car.position.y += 0.15;
    me.car.velocity.x = me.car.velocity.z = 0;
    run(s, 0.3);
    expect(me.car.upright).toBeLessThan(0);
    expect(me.resets).toBe(0);
    run(s, 6, () => me.resets > 0 && me.resetting === 0);
    expect(me.resets).toBe(1);
    expect(me.car.upright).toBeGreaterThan(0.9);
  });

  it('cranks a nitro engine on the grid and has it idling before the tone', () => {
    const s = createSession(config([entry('player', 0, 'nitro')], 3), createEventBus(), () => undefined);
    const engine = s.player?.car.powertrain.state;
    run(s, 0.5);
    expect(engine?.running).toBe(false);
    expect(engine?.rpm).toBeGreaterThan(1000);
    run(s, 6, () => s.phase === 'racing');
    expect(engine?.running).toBe(true);
  });

  it('gives every car its own clock in a staggered start and builds the grid from the result', () => {
    const field = [0, 1, 2].map((i) => entry('ai', i));
    const c: SessionConfig = { ...config(field, 0), limit: { kind: 'time', seconds: 30 }, start: 'staggered' };
    const s = createSession(c, createEventBus(), null);
    run(s, 9, () => s.time > 2);
    expect(s.competitors.map((x) => x.car.held)).toEqual([false, false, true]);
    run(s, 120, () => s.phase === 'finished');
    expect(s.time).toBeGreaterThan(s.competitors[2]?.finishTime ?? Infinity);
    const grid = gridFromResults(field, s.results());
    expect(grid[0]?.name).toBe(s.results()[0]?.name);
    expect(grid).toHaveLength(3);
  });

  it('counts the first lap of a car that crossed the line before the tone', () => {
    const bus = createEventBus();
    const s = createSession(config([entry('player')], 3), bus, () => undefined);
    run(s, 2);
    carry(s, bus, 5, 5);
    expect(s.phase).toBe('countdown');
    run(s, 6, () => s.phase === 'racing');
    expect(s.player?.penalty).toBe(10);
    expect(s.player?.missedGate).toBe(false);
    carry(s, bus, s.track.center.length, 9);
    expect(s.player?.lap).toBe(1);
  });

  it('adds ten seconds for moving before the tone', () => {
    const jump = (early: boolean): number => {
      const bus = createEventBus();
      let given = 0;
      bus.on(PenaltyGiven, (e) => (given += e.seconds));
      const s: Session = createSession(config([entry('player')], 3), bus, (car) => {
        car.input.throttle = early || s.phase === 'racing' ? 1 : 0;
      });
      run(s, 5);
      expect(s.player?.penalty).toBe(given);
      return given;
    };
    expect(jump(true)).toBe(10);
    expect(jump(false)).toBe(0);
  });

  it('holds a newcomer on the grid until the tone, trigger down or not', () => {
    const s: Session = createSession({ ...config([entry('player')], 3), difficulty: 'easy' }, createEventBus(), (car) => {
      car.input.throttle = 1;
    });
    const me = s.player;
    if (!me) throw new Error('no player');
    const { x, z } = me.car.position;
    run(s, 9, () => s.phase === 'racing');
    expect(Math.hypot(me.car.position.x - x, me.car.position.z - z)).toBeLessThan(0.02);
    run(s, 1.5);
    // Away at once, and without a penalty.
    expect(me.car.speed).toBeGreaterThan(5);
    expect(me.penalty).toBe(0);
  });

  it('takes a jump start out of the time left, and never calls the early lap a fastest lap', () => {
    const drive = (early: boolean): Session => {
      const bus = createEventBus();
      const base = config([entry('player')], 1);
      const s = createSession({ ...base, limit: { kind: 'time', seconds: 60 } }, bus, () => undefined);
      run(s, 2);
      if (early) carry(s, bus, 5, 5);
      run(s, 6, () => s.phase === 'racing');
      expect(s.remaining(0)).toBeCloseTo(early ? 50 : 60, 1);
      carry(s, bus, s.track.center.length + (early ? 0 : 5), 9);
      return s;
    };
    const jumped = drive(true).player;
    expect(jumped?.lap).toBe(1);
    expect(jumped?.lastLap).not.toBeNull();
    expect(jumped?.bestLap).toBeNull();
    const clean = drive(false).player;
    expect(clean?.lap).toBe(1);
    expect(clean?.bestLap).not.toBeNull();
  });
});

describe('help on the throttle', () => {
  it('keeps the revs up for people who want help, not for rivals and not in the raw car', () => {
    const revs = (stability: number): readonly (boolean | undefined)[] => {
      const setting = { ...config([entry('player'), entry('ai', 1)], 3), assists: { steering: stability, stability } };
      return createSession(setting, createEventBus(), () => undefined).competitors.map((c) => c.car.assists.revs);
    };
    expect(revs(0.5)).toEqual([true, false]);
    expect(revs(0)).toEqual([false, false]);
  });
});
