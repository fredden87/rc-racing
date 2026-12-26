import { describe, expect, it } from 'vitest';
import { createEventBus, createRegistry, createServices, createSettings } from '@/shared';
import type { FrameSystem, SaveSection, Screen, SliceContext } from '@/shared';
import { carById, defaultSetup } from '@/features/cars';
import type { EntryConfig, ResultRow, SessionConfig } from '@/features/race';
import { bestTire, DRIVERS, suits } from '@/features/race';
import { drawLayout, setOwnTracks, survey, trackById, TRACKS, weathersOf } from '@/features/tracks';
import type { Championships } from './index';
import { ChampionshipFinished, championshipSlice, ChampionshipService, mayEnter, OWN_SERIES, roundAt, roundWeather } from './index';

const player: EntryConfig = {
  name: 'You',
  driver: 'player',
  carId: 'quadrel',
  power: 'electric',
  setup: defaultSetup(carById('quadrel')),
  look: { livery: 'signal', custom: null, number: 7 },
  skill: 0,
};
const assists = { steering: 0.5, stability: 0.5 };

const game = (): { champ: Championships; save: SaveSection; bus: ReturnType<typeof createEventBus> } => {
  const bus = createEventBus();
  const saves = createRegistry<SaveSection>();
  const services = createServices();
  const ctx: SliceContext = {
    bus,
    services,
    saves,
    systems: createRegistry<FrameSystem>(),
    screens: createRegistry<Screen>(),
    settings: createSettings(),
    nav: { current: 'menu', go: () => undefined },
    requestSave: () => undefined,
  };
  championshipSlice.register(ctx);
  const save = saves.get('championship');
  if (!save) throw new Error('no save section');
  return { champ: services.get(ChampionshipService), save, bus };
};

/** A result for the session described, finishing in the order given by name. */
const finish = (config: SessionConfig, order: readonly string[], fastest = order[0]): ResultRow[] =>
  order.map((name, i) => {
    const index = config.entries.findIndex((e) => e.name === name);
    return {
      index,
      name,
      isPlayer: config.entries[index]?.driver === 'player',
      place: i + 1,
      time: 100 + i,
      laps: 5,
      bestLap: name === fastest ? 18 : 19 + i,
      stops: 0,
      penalty: 0,
      lapLog: [],
    };
  });

const names = ['You', ...DRIVERS.map((d) => d.name)];

/** Runs qualifying and every main of one round with the same finishing order. */
const round = (champ: Championships, order: readonly string[], fastest?: string): void => {
  const start = champ.active?.round;
  while (champ.active && champ.active.round === start) champ.record(finish(champ.nextRace(player, assists), order, fastest));
};

describe('championship data', () => {
  it('gives a newcomer two series to learn on, and never a step down after that', () => {
    const { defs } = game().champ;
    const step = defs.map((d) => ['easy', 'medium', 'hard'].indexOf(d.difficulty));
    expect(step.slice(0, 3)).toEqual([0, 0, 1]);
    expect(step).toEqual([...step].sort((a, b) => a - b));
    const pay = defs.map((d) => d.prizes[0] ?? 0);
    expect(pay).toEqual([...pay].sort((a, b) => a - b));
  });

  it('has several series on tracks that exist, one of them in three-leg format', () => {
    const { champ } = game();
    expect(champ.defs.length).toBeGreaterThanOrEqual(3);
    expect(champ.defs.some((d) => d.scoring === 'legs')).toBe(true);
    for (const def of champ.defs) for (const r of def.rounds) expect(TRACKS.map((t) => t.id)).toContain(r.trackId);
  });

  it('keeps a series for some cars to those cars, all of them on one grid and each rival in the same one all season', () => {
    const { champ } = game();
    const closed = champ.defs.filter((d) => d.cars);
    expect(closed.length).toBeGreaterThan(1);
    for (const def of closed) {
      const mine = { ...player, carId: def.cars?.[0] ?? '' };
      expect(mayEnter(def, mine.carId)).toBe(true);
      expect(mayEnter(def, 'skitter')).toBe(false);
      champ.begin(def.id);
      const first = champ.nextRace(mine, assists).entries.map((e) => [e.name, e.carId]);
      expect(new Set(first.map(([, car]) => car))).toEqual(new Set(def.cars));
      round(champ, names);
      expect(champ.nextRace(mine, assists).entries.map((e) => [e.name, e.carId])).toEqual(first);
      for (const r of def.rounds) for (const car of def.cars ?? []) expect(suits(carById(car), trackById(r.trackId))).toBe(true);
    }
    expect(mayEnter({}, 'skitter')).toBe(true);
  });

  it('only forecasts weather a track can have, and sends the rivals out on the tyres for it', () => {
    const { champ } = game();
    const seen = new Set<string>();
    for (const def of champ.defs) {
      champ.begin(def.id);
      for (const r of def.rounds) {
        const track = trackById(r.trackId);
        const weather = r.weather ?? 'dry';
        expect(weathersOf(track)).toContain(weather);
        const config = champ.nextRace(player, assists);
        // The change comes with the main, and with it other tyres.
        const heat = roundWeather(r, 'qualifying');
        expect(config.weather).toBe(heat);
        for (const e of config.entries) if (e.driver !== 'player') expect(e.setup.tire).toBe(bestTire(track, heat));
        seen.add(weather);
        expect(roundWeather(r, 'main')).toBe(weather);
        round(champ, names);
      }
    }
    expect([...seen].sort()).toEqual(['dry', 'drying', 'shower', 'wet']);
  });
});

describe('a points season', () => {
  it('runs a staggered qualifying heat, then a main in qualifying order', () => {
    const { champ } = game();
    champ.begin('club-cup');
    const heat = champ.nextRace(player, assists);
    expect(heat.start).toBe('staggered');
    expect(heat.mode).toBe('championship');
    expect(heat.entries).toHaveLength(6);
    champ.record(finish(heat, names));
    expect(champ.active?.stage).toBe('main');
    expect(champ.active?.standings.every((s) => s.points === 0)).toBe(true);
    const main = champ.nextRace(player, assists);
    expect(main.start).toBe('grid');
    expect(main.entries.map((e) => e.name)).toEqual(names);
  });

  it('brings the same rivals in the same cars to every round', () => {
    const { champ } = game();
    champ.begin('club-cup');
    const field = (c: SessionConfig): string[] => c.entries.map((e) => `${e.name} ${e.carId} ${e.power} ${e.look.livery}`).sort();
    const first = field(champ.nextRace(player, assists));
    round(champ, names);
    expect(field(champ.nextRace(player, assists))).toEqual(first);
  });

  it('scores 10-8-6-5-4-3 and one for the fastest lap, then crowns a champion', () => {
    const { champ, bus } = game();
    let champion = 0;
    let prize = 0;
    bus.on(ChampionshipFinished, (e) => {
      champion = e.place;
      prize = e.prize;
    });
    champ.begin('club-cup');
    round(champ, names, names[1]);
    expect(champ.active?.standings.map((s) => s.points)).toEqual([10, 9, 6, 5, 4, 3]);
    round(champ, names);
    round(champ, names);
    expect(champ.active?.round).toBe(champ.active?.def.rounds.length);
    expect(champ.active?.standings[0]).toEqual({ name: 'You', isPlayer: true, points: 32, wins: 3 });
    expect(champion).toBe(1);
    expect(prize).toBe(champ.active?.def.prizes[0]);
    expect(() => champ.nextRace(player, assists)).toThrow();
  });

  it('breaks a points tie on wins', () => {
    const { champ } = game();
    champ.begin('mixed-season');
    const a = names[1] ?? '';
    const b = names[2] ?? '';
    const rest = names.filter((n) => n !== a && n !== b);
    // a: 10 + 5 + 3 = 18 with a win. b: 6 + 6 + 6 = 18 without one.
    round(champ, [a, rest[0] ?? '', b, ...rest.slice(1)], rest[0]);
    round(champ, [rest[0] ?? '', rest[1] ?? '', b, a, ...rest.slice(2)], rest[0]);
    round(champ, [rest[0] ?? '', rest[1] ?? '', b, rest[2] ?? '', rest[3] ?? '', a], rest[0]);
    const table = champ.active?.standings ?? [];
    const at = (n: string): number => table.findIndex((s) => s.name === n);
    expect(table[at(a)]?.points).toBe(18);
    expect(table[at(b)]?.points).toBe(18);
    expect(at(a)).toBeLessThan(at(b));
  });

  it('does not book a race into a season that was loaded while it ran', () => {
    const { champ, save } = game();
    champ.begin('club-cup');
    const heat = champ.nextRace(player, assists);
    save.load(JSON.parse(JSON.stringify(save.dump())));
    champ.record(finish(heat, names));
    expect(champ.active?.stage).toBe('qualifying');
    champ.record(finish(champ.nextRace(player, assists), names));
    expect(champ.active?.stage).toBe('main');
  });

  it('ignores results that are not from its field', () => {
    const { champ } = game();
    champ.begin('club-cup');
    champ.nextRace(player, assists);
    champ.record([]);
    expect(champ.active?.stage).toBe('qualifying');
  });
});

describe('three A main legs', () => {
  it('counts the best two, lowest total first', () => {
    const { champ } = game();
    champ.begin('triple-a');
    champ.record(finish(champ.nextRace(player, assists), names));
    const last = [...names.slice(1), 'You'];
    // The player wins two legs and is last in one: that one is dropped.
    champ.record(finish(champ.nextRace(player, assists), names));
    expect(champ.active?.leg).toBe(1);
    expect(champ.active?.legs[0]).toEqual({ name: 'You', isPlayer: true, places: [1], total: 1 });
    champ.record(finish(champ.nextRace(player, assists), last));
    // Between the legs the round is ranked by what counts so far.
    expect(champ.active?.legs[0]).toMatchObject({ places: [2, 1], total: 3 });
    expect(champ.active?.legs.find((l) => l.isPlayer)).toMatchObject({ places: [1, 6], total: 7 });
    champ.record(finish(champ.nextRace(player, assists), names));
    expect(champ.active?.round).toBe(1);
    expect(champ.active?.stage).toBe('qualifying');
    expect(champ.active?.legs).toEqual([]);
    expect(champ.active?.standings[0]).toEqual({ name: 'You', isPlayer: true, points: 2, wins: 1 });
    // Second in one leg and third in the dropped one.
    expect(champ.active?.standings[1]?.points).toBe(3);
  });
});

describe('saving', () => {
  it('remembers the best place in every series, also after closing it', () => {
    const a = game();
    const play = (order: readonly string[]): void => {
      a.champ.begin('club-cup');
      while (a.champ.active && a.champ.active.round < a.champ.active.def.rounds.length) round(a.champ, order);
    };
    expect(a.champ.best('club-cup')).toBeNull();
    const [me = '', b = '', c = '', ...rest] = names;
    play([b, me, c, ...rest]);
    expect(a.champ.best('club-cup')).toBe(2);
    play([b, c, me, ...rest]);
    a.champ.abandon();
    const later = game();
    later.save.load(JSON.parse(JSON.stringify(a.save.dump())));
    expect(later.champ.best('club-cup')).toBe(2);
    expect(later.champ.best('triple-a')).toBeNull();
    // A save from before places were kept.
    later.save.load({ started: 1, season: null });
    expect(later.champ.best('club-cup')).toBeNull();
    expect(() => later.save.load({ started: 1, season: null, honours: { 'club-cup': 'first' } })).toThrow();
  });

  it('restores a season in the middle of a round', () => {
    const a = game();
    a.champ.begin('triple-a');
    a.champ.record(finish(a.champ.nextRace(player, assists), names));
    a.champ.record(finish(a.champ.nextRace(player, assists), names));
    const b = game();
    b.save.load(JSON.parse(JSON.stringify(a.save.dump())));
    expect(b.champ.active).toEqual(a.champ.active);
    expect(b.champ.nextRace(player, assists)).toEqual(a.champ.nextRace(player, assists));
  });

  it('rejects data it could not have written', () => {
    const a = game();
    a.champ.begin('club-cup');
    const good = JSON.stringify(a.save.dump());
    for (const [from, to] of [
      ['"club-cup"', '"nope"'],
      ['"round":0', '"round":99'],
      ['"stage":"qualifying"', '"stage":"main"'],
      ['"points":0', '"points":-4'],
    ] as const) {
      const b = game();
      expect(() => b.save.load(JSON.parse(good.replace(from, to)))).toThrow();
      expect(b.champ.active).toBeNull();
    }
  });
});

describe('a series of your own', () => {
  const home = survey(drawLayout('own-1', 'Home', 'backyard', 9)).def;
  const calendar = { rounds: [roundAt(home, 'dusk', 'wet'), roundAt(trackById('boxwood-mirrored'), 'noon', 'wet'), roundAt(home)], minutes: 5, difficulty: 'hard', scoring: 'points' } as const;

  it('races the calendar as it was planned, on your own layouts too, and pays nothing extra', () => {
    setOwnTracks([home]);
    const { champ, bus } = game();
    const ends: { place: number; prize: number }[] = [];
    bus.on(ChampionshipFinished, (e) => ends.push(e));
    champ.setPlan(calendar);
    champ.begin(OWN_SERIES);
    const heat = champ.nextRace(player, assists);
    expect([heat.trackId, heat.weather, heat.difficulty, heat.start]).toEqual(['own-1', 'wet', 'hard', 'staggered']);
    champ.record(finish(heat, names));
    expect(champ.nextRace(player, assists).limit).toEqual({ kind: 'time', seconds: 300 });
    champ.record(finish(champ.nextRace(player, assists), names));
    // No rain gets into the hall.
    expect(champ.nextRace(player, assists).weather).toBe('dry');
    // A new plan is for the next season.
    champ.setPlan({ ...calendar, rounds: [] });
    round(champ, names);
    round(champ, names);
    expect(ends).toMatchObject([{ place: 1, prize: 0 }]);
    expect(champ.best(OWN_SERIES)).toBeNull();
    expect(() => champ.begin(OWN_SERIES)).toThrow('rounds');
    setOwnTracks([]);
  });

  it('cancels the rounds on a layout that has been thrown away', () => {
    setOwnTracks([home]);
    const { champ } = game();
    champ.setPlan(calendar);
    champ.begin(OWN_SERIES);
    round(champ, names);
    setOwnTracks([]);
    expect(champ.active?.def.rounds.map((r) => r.trackId)).toEqual(['own-1', 'boxwood-mirrored']);
    round(champ, names);
    expect(champ.active?.round).toBe(2);
    expect(() => champ.nextRace(player, assists)).toThrow('no championship');
  });

  it('comes back from a save, also before the layouts have been read, and refuses nonsense', () => {
    setOwnTracks([home]);
    const { champ, save } = game();
    champ.setPlan(calendar);
    champ.begin(OWN_SERIES);
    round(champ, names);
    const stored: unknown = JSON.parse(JSON.stringify(save.dump()));
    const later = game();
    setOwnTracks([]);
    later.save.load(stored);
    setOwnTracks([home]);
    expect(later.champ.plan).toEqual(calendar);
    expect(later.champ.active).toEqual(champ.active);
    for (const wrong of [{ minutes: 90 }, { difficulty: 'mad' }, { rounds: [{ trackId: '<b>', time: 'noon', weather: 'dry' }] }, { rounds: [{ trackId: 'foxhole', time: 'never', weather: 'dry' }] }])
      expect(() => later.save.load({ ...(stored as object), plan: { ...calendar, ...wrong } })).toThrow('own series');
    expect(later.champ.plan).toEqual(calendar);
    later.save.load({ started: 1, season: null });
    expect(later.champ.plan.rounds.length).toBeGreaterThanOrEqual(2);
    setOwnTracks([]);
  });
});
