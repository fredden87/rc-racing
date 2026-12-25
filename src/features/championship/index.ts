import type { Slice, SliceContext } from '@/shared';
import { createField } from '@/features/race';
import type { SessionConfig } from '@/features/race';
import { trackById } from '@/features/tracks';
import { defOf, isOver, parseHonours, parseSeason, ranking, recordSession, startSeason, stateOf, PLAYER, type Season } from './season';
import { CHAMPIONSHIPS } from './series';
import type { ChampionshipState, Championships } from './types';
import { ChampionshipFinished, ChampionshipService } from './types';

export type { ChampionshipDef, ChampionshipRound, ChampionshipState, Championships, LegScore, Scoring, Stage, Standing } from './types';
export { ChampionshipFinished, ChampionshipService } from './types';

const createChampionships = (ctx: SliceContext): Championships => {
  let season: Season | null = null;
  let started = 0;
  let honours = new Map<string, number>();
  let view: ChampionshipState | null = null;
  /** The season whose session is out on the track. A loaded save is another season, even when it looks the same. */
  let racing: Season | null = null;
  const changed = (): void => {
    view = null;
    ctx.requestSave();
  };

  ctx.saves.add({
    id: 'championship',
    version: 1,
    dump: () => ({ started, season, honours: Object.fromEntries(honours) }),
    load: (data) => {
      if (typeof data !== 'object' || data === null) throw new Error('invalid championship save');
      const o = data as Record<string, unknown>;
      const n = o['started'];
      if (typeof n !== 'number' || !Number.isInteger(n) || n < 0 || n > 1e6) throw new Error('invalid championship save: started');
      const loaded = o['season'] === null ? null : parseSeason(o['season']);
      honours = parseHonours(o['honours']);
      started = n;
      season = loaded;
      view = null;
    },
    reset: () => {
      started = 0;
      honours = new Map();
      season = null;
      view = null;
    },
  });

  return {
    defs: CHAMPIONSHIPS,
    get active() {
      if (season && !view) view = stateOf(season);
      return season ? view : null;
    },
    best: (id) => honours.get(id) ?? null,
    begin: (id) => {
      const index = CHAMPIONSHIPS.findIndex((d) => d.id === id);
      const def = CHAMPIONSHIPS[index];
      if (!def) throw new Error(`unknown championship ${id}`);
      started++;
      season = startSeason(def, 1009 + started * 97 + index * 13);
      changed();
    },
    nextRace: (player, assists): SessionConfig => {
      if (!season || isOver(season)) throw new Error('no championship is running');
      const def = defOf(season);
      const round = def.rounds[season.round];
      if (!round) throw new Error('no championship round left');
      const track = trackById(round.trackId);
      const weather = round.weather ?? 'dry';
      const me = { ...player, driver: 'player' as const };
      // The same seed all season: the same rivals in the same colours, round after round.
      const field = createField(track, me, PLAYER, season.seed, { weather, tuned: { limit: season.stage === 'main' ? round.limit : round.qualifying, difficulty: def.difficulty } });
      if (season.playerName !== me.name) {
        season.playerName = me.name.slice(0, 40);
        changed();
      }
      racing = season;
      const main = season.stage === 'main';
      const grid = main ? season.grid.map((d) => field[d]).filter((e) => e !== undefined) : field;
      return {
        mode: 'championship',
        trackId: round.trackId,
        time: track.times.includes(round.time) ? round.time : (track.times[0] ?? round.time),
        weather,
        limit: main ? round.limit : round.qualifying,
        start: main ? 'grid' : 'staggered',
        difficulty: def.difficulty,
        seed: season.seed + season.round * 10 + (main ? 1 + season.legs.length : 0),
        assists: { ...assists },
        entries: grid,
      };
    },
    record: (results) => {
      if (!season || racing !== season || !recordSession(season, results)) return;
      racing = null;
      const place = isOver(season) ? ranking(season).indexOf(PLAYER) + 1 : 0;
      const def = defOf(season);
      if (place > 0) honours.set(def.id, Math.min(place, honours.get(def.id) ?? place));
      changed();
      if (place > 0) {
        ctx.bus.emit(ChampionshipFinished, { def, place, prize: def.prizes[place - 1] ?? 0 });
      }
    },
    abandon: () => {
      season = null;
      changed();
    },
  };
};

export const championshipSlice: Slice = {
  id: 'championship',
  register: (ctx) => ctx.services.provide(ChampionshipService, createChampionships(ctx)),
};
