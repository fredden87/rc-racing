/** Which session is running for the menu, what follows it, and what its result sheet shows. */
import type { SliceContext } from '@/shared';
import { ordinal } from '@/shared';
import type { Difficulty } from '@/features/ai-drivers';
import { carById, defaultSetup } from '@/features/cars';
import type { ChampionshipState } from '@/features/championship';
import { ChampionshipService, mayEnter } from '@/features/championship';
import { GarageService } from '@/features/garage';
import type { LineItem } from '@/features/progression';
import { PodiumService } from '@/features/podium';
import { CreditsEarned, ProgressionService } from '@/features/progression';
import type { ResultRow, Session, SessionConfig } from '@/features/race';
import { RaceControlService, SessionFinished, SessionStarted, teamsAfter, withHandicap } from '@/features/race';
import { marksOf, TimeTrialService } from '@/features/time-trial';
import { DragNightService } from '@/features/drag-night';
import type { RallyDef } from '@/features/rally';
import { RallyService } from '@/features/rally';
import type { Battle } from '@/features/drift-night';
import { DriftNightService, driftRun } from '@/features/drift-night';
import { crawlRun } from '@/features/rock-crawl';
import { freestyleRun } from '@/features/freestyle';
import { beginnersHeat } from '@/features/marshal-duty';
import type { Weather } from '@/features/surfaces';
import type { TimeOfDay, TrackDef } from '@/features/tracks';
import type { ClubBook, ClubNight } from '../club-night';
import type { Choices, EventPlan, Ride } from '../event';
import { mainAfter, playerEntry, stripEntries, yardEntries } from '../event';
import { moveUp, RUNGS } from '../ladder';
import type { PaceBook } from '../pace';
import { RACE_PACE } from '../pace';
import type { Demo } from './demo';

export interface ResultSheet {
  readonly config: SessionConfig;
  readonly rows: readonly ResultRow[];
  readonly trackName: string;
  /** The main still to run: after a quick race heat, or after a lower main the player moves up from. */
  readonly main: SessionConfig | null;
  /** This was one of the lower mains or the A main of a meeting. */
  readonly ladder: boolean;
  /** Credits paid for this session, filled as they come in. */
  readonly earned: readonly LineItem[];
  /** The club night it belongs to. */
  readonly club: ClubNight | null;
  readonly championship: {
    /** The championship as it stood when this session was run, and after booking it. */
    readonly before: ChampionshipState;
    readonly after: ChampionshipState;
  } | null;
}

export interface Flow {
  readonly results: ResultSheet | null;
  /** The player's car as it would go on the grid now. */
  ride(): Ride;
  assists(): SessionConfig['assists'];
  startEvent(plan: EventPlan): void;
  startMain(): void;
  /** A beginners' heat with the player as marshal. */
  startDuty(track: TrackDef, time: TimeOfDay, weather: Weather): void;
  /** Into the jump yard, with whoever goes along. */
  startFreestyle(time: TimeOfDay, choices: Choices): void;
  /** A new drag night in this company, or one pass against a friend. */
  startDrag(time: TimeOfDay, choices: Choices, company: number): void;
  /** The next round of the drag night under way. */
  nextDrag(): void;
  /** A run before the judges in the club's drift car. */
  startDrift(time: TimeOfDay): void;
  /** A twin battle against one of the club or a friend, and each run after the first. */
  startTwin(rival: Battle['rival'], time: TimeOfDay): void;
  nextTwin(): void;
  /** A go on a boulder course in the club's crawler. */
  startCrawl(course: TrackDef, time: TimeOfDay): void;
  /** The first stage of a rally, and each one after that. */
  startRally(def: RallyDef): void;
  nextStage(): void;
  startChampionship(): void;
  /** The same event again, from the heat if it had one, or against another field. */
  again(difficulty?: Difficulty): void;
  restart(): void;
  /** Ends whatever is running and shows a screen. */
  leaveTo(screen: string, params?: Readonly<Record<string, string>>): void;
  tick(dt: number): void;
}

/** Seconds between the flag and what follows: the podium or the result sheet. */
const RESULT_DELAY = 2.5;
/** Screens on which the session stays alive. */
const KEEPS_SESSION: readonly string[] = ['race', 'podium', 'results', 'duty', 'judges', 'slip', 'crawl-card', 'drift-card', 'battle-card', 'stage', 'replay', 'settings'];

export const createFlow = (ctx: SliceContext, demo: Demo, club: ClubBook, paces: PaceBook): Flow => {
  const race = ctx.services.get(RaceControlService);
  let results: ResultSheet | null = null;
  let pending: number | null = null;
  let earned: LineItem[] = [];
  let main: SessionConfig | null = null;
  /** How many mains of the ladder the player has moved up. */
  let rung = 0;
  let plan: EventPlan | null = null;
  /** The session last seen on the race screen, ours to stop when the player wanders off. */
  let driven: Session | null = null;
  const booked = new WeakSet<Session>();

  const assists = (): SessionConfig['assists'] => ({
    steering: ctx.settings.number('driving.steering'),
    stability: ctx.settings.number('driving.stability'),
  });
  const ride = (): Ride => {
    const { selected } = ctx.services.get(GarageService);
    const { carId, power, setup, look } = selected;
    const allowed = ctx.services.get(ProgressionService).allows(carId, setup);
    return { carId, power, look, setup: allowed ? setup : defaultSetup(carById(carId)) };
  };
  /** Changed assists take hold at once, not only in the next race. */
  const applyAssists = (): void => {
    const session = race.session;
    if (!session || session.config.mode === 'tutorial' || session.crawl || session.drift) return;
    for (const who of [session.player, session.guest]) if (who) Object.assign(who.car.assists, assists());
  };
  ctx.settings.onChange((id) => {
    if (id.startsWith('driving.')) applyAssists();
  });

  /** What the player laps in a race here: their last one, else a best lap, else what newcomers do. */
  const paceOf = ({ trackId, weather, entries }: SessionConfig): number | null => {
    const power = entries.find((e) => e.driver === 'player')?.power ?? 'electric';
    const lap = ctx.services.get(TimeTrialService).record(trackId, power)?.time ?? marksOf(trackId, power)[0]?.time;
    return paces.of(trackId, power, weather) ?? (lap === undefined || weather === 'wet' ? null : lap * RACE_PACE);
  };

  const start = (config: SessionConfig): void => {
    demo.stop();
    results = null;
    race.start(config);
    ctx.nav.go('race');
  };

  ctx.bus.on(SessionStarted, () => {
    earned = [];
    pending = null;
  });
  ctx.bus.on(CreditsEarned, ({ items }) => earned.push(...items));
  ctx.bus.on(SessionFinished, ({ session, results: rows }) => {
    const { mode } = session.config;
    if (session.config.duty || mode === 'freestyle' || mode === 'drag' || mode === 'crawl' || mode === 'drift' || mode === 'rally') {
      pending = RESULT_DELAY;
      return;
    }
    if (demo.owns(session) || (mode !== 'quick' && mode !== 'championship')) return;
    const driver = session.player;
    if (driver && paces.note(session.config, driver.entry.power, rows.find((r) => r.isPlayer)?.lapLog ?? [])) ctx.requestSave();
    let championship: ResultSheet['championship'] = null;
    if (mode === 'championship' && !booked.has(session)) {
      booked.add(session);
      const series = ctx.services.get(ChampionshipService);
      const before = series.active;
      series.record(rows);
      const after = series.active;
      // Unchanged means a save was loaded in mid-race: that season has not run this session.
      if (before && after && after !== before) {
        championship = { before, after };
        if (after.round >= after.def.rounds.length) ctx.services.get(PodiumService).celebrate(after.def.name, after.standings);
      }
    }
    const ladder = mode === 'quick' ? plan?.ladder : undefined;
    const above = ladder?.[rung];
    const next = above ? moveUp(session.config, rows, above) : session.config.start === 'staggered' && mode === 'quick' && main ? mainAfter(session.config, rows, main) : null;
    results = {
      config: session.config,
      rows,
      trackName: session.track.def.name,
      main: next,
      ladder: ladder !== undefined,
      earned,
      club: plan?.club ?? null,
      championship,
    };
    if (above && next) ctx.services.get(ProgressionService).award(RUNGS[rung]?.prize ?? 0, `Up into the ${above.title}`);
    const me = rows.find((r) => r.isPlayer);
    if (plan?.club && mode === 'quick' && session.config.start === 'grid' && me && me.laps > 0) {
      const { day, name } = plan.club;
      const { teams } = session.config;
      const place = teams ? (teamsAfter(teams, rows).find((t) => t.team.cars.includes(me.index))?.rank ?? me.place) : me.place;
      const prize = club.finish(day, place, session.config.difficulty);
      ctx.requestSave();
      if (prize > 0) ctx.services.get(ProgressionService).award(prize, `${name}: ${ordinal(place)} of ${teams?.length ?? rows.length}`);
    }
    pending = RESULT_DELAY;
  });

  const startEvent = (next: EventPlan): void => {
    plan = next;
    main = next.main;
    rung = 0;
    start(next.handicap ? withHandicap(next.first, paceOf(next.first)) : next.first);
  };

  const startChampionship = (): void => {
    const series = ctx.services.get(ChampionshipService);
    const state = series.active;
    if (!state || state.round >= state.def.rounds.length || !mayEnter(state.def, ride().carId)) {
      api.leaveTo('championship');
      return;
    }
    plan = null;
    main = null;
    start(series.nextRace(playerEntry(ride()), assists()));
  };

  const api: Flow = {
    get results() {
      return results;
    },
    ride,
    assists,
    startEvent,
    startMain: () => {
      if (!results?.main) return;
      if (results.ladder) rung++;
      main = null;
      start(results.main);
    },
    startDuty: (track, time, weather) => {
      plan = null;
      main = null;
      start(beginnersHeat(track, time, weather, Math.floor(Math.random() * 1e9) + 1));
    },
    startFreestyle: (time, choices) => {
      plan = null;
      main = null;
      start(freestyleRun(yardEntries(choices, ride()), time, assists(), Math.floor(Math.random() * 1e9) + 1));
    },
    startDrag: (time, choices, company) => {
      plan = null;
      main = null;
      const night = ctx.services.get(DragNightService);
      const seed = Math.floor(Math.random() * 1e6) + 1;
      if (choices.guest !== 'none') {
        start(night.duel(stripEntries(choices, ride()), time, assists(), seed));
        return;
      }
      night.open(playerEntry(ride()), company, time, seed);
      api.nextDrag();
    },
    nextDrag: () => {
      const pass = ctx.services.get(DragNightService).next(playerEntry(ride()), assists());
      if (pass) start(pass);
      else api.leaveTo('drag');
    },
    startTwin: (rival, time) => {
      ctx.services.get(DriftNightService).open(rival, time, Math.floor(Math.random() * 1e6) + 1);
      api.nextTwin();
    },
    nextTwin: () => {
      plan = null;
      main = null;
      const run = ctx.services.get(DriftNightService).next(ride().look.number);
      if (run) start(run);
      else api.leaveTo('drift');
    },
    startDrift: (time) => {
      plan = null;
      main = null;
      start(driftRun(time, ride().look.number, Math.floor(Math.random() * 1e9) + 1));
    },
    startCrawl: (course, time) => {
      plan = null;
      main = null;
      start(crawlRun(course, time, ride().look.number, Math.floor(Math.random() * 1e9) + 1));
    },
    startRally: (def) => {
      plan = null;
      main = null;
      ctx.services.get(RallyService).open(def, Math.floor(Math.random() * 1e6) + 1);
      api.nextStage();
    },
    nextStage: () => {
      const stage = ctx.services.get(RallyService).next(playerEntry(ride()), assists());
      if (stage) start(stage);
      else api.leaveTo('rally');
    },
    startChampionship,
    again: (difficulty = plan?.first.difficulty) => {
      if (!plan || !difficulty) return;
      // Same event and field, a fresh roll of the drivers' luck.
      const seed = plan.first.seed + 1;
      startEvent({ ...plan, first: { ...plan.first, seed, difficulty }, main: plan.main && { ...plan.main, seed, difficulty }, ...(plan.ladder && { ladder: plan.ladder.map((m) => ({ ...m, seed })) }) });
    },
    restart: () => {
      results = null;
      race.restart();
      applyAssists();
    },
    leaveTo: (screen, params) => {
      pending = null;
      driven = null;
      demo.stop();
      race.stop();
      ctx.nav.go(screen, params);
    },
    tick: (dt) => {
      const screen = ctx.nav.current;
      if (screen === 'race') {
        driven = race.session;
        if (pending !== null && !race.paused) {
          pending -= dt;
          if (pending <= 0) {
            pending = null;
            const config = race.session?.config;
            ctx.nav.go(config?.duty ? 'duty' : config?.mode === 'freestyle' ? 'judges' : config?.mode === 'drag' ? 'slip' : config?.mode === 'crawl' ? 'crawl-card' : config?.mode === 'drift' ? (config.entries.length > 1 ? 'battle-card' : 'drift-card') : config?.mode === 'rally' ? 'stage' : ctx.services.get(PodiumService).due ? 'podium' : 'results');
          }
        }
      } else if (driven && !KEEPS_SESSION.includes(screen)) {
        // Another slice navigated away from a race without stopping it.
        if (race.session === driven) race.stop();
        driven = null;
      }
    },
  };
  return api;
};
