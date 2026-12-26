import type { Slice } from '@/shared';
import { ChampionshipFinished } from '@/features/championship';
import { SessionFinished } from '@/features/race';
import { baseOf, TRACKS } from '@/features/tracks';
import { marksOf, newlyBeaten, TrialRecordSet } from '@/features/time-trial';
import { markAwards, prizeAward, raceAwards, trialAward } from './awards';
import { badgeLine, badgesFor } from './badges';
import { CreditsEarned, ProgressionService, RankingService } from './types';
import { createRanking } from './ranking';
import { createWallet } from './wallet';

export type { ClubRanking, LineItem, PartId, Progression, Ranked, RankingMove } from './types';
export { CreditsEarned, ProgressionService, RankingService } from './types';
export type { Badge, BadgeId } from './badges';
export { BADGES } from './badges';
export { nextGoal } from './goal';
export { PARTS } from './parts';

export const progressionSlice: Slice = {
  id: 'progression',
  register: (ctx) => {
    const wallet = createWallet({
      paid: (items, balance) => ctx.bus.emit(CreditsEarned, { items, total: items.reduce((sum, i) => sum + i.amount, 0), balance }),
      changed: () => ctx.requestSave(),
    });
    ctx.services.provide(ProgressionService, wallet.service);
    ctx.saves.add(wallet.section);
    const ranking = createRanking(() => ctx.requestSave());
    ctx.services.provide(RankingService, ranking.service);
    ctx.saves.add(ranking.section);

    ctx.bus.on(SessionFinished, ({ session, results }) => {
      const { mode } = session.config;
      const me = session.player;
      if (!me || (mode !== 'quick' && mode !== 'championship')) return;
      ranking.race(session.config, results);
      const finishedMain = session.config.start === 'grid' && results.some((r) => r.isPlayer && r.time !== null);
      // In the mirror it is the same place.
      const track = baseOf(session.track.def.id);
      const newTrack = finishedMain && results.length > 1 && TRACKS.some((t) => t.id === track) && wallet.visit(track);
      const badges = wallet.honour(badgesFor({ config: session.config, results, power: me.entry.power, resets: me.resets, tracks: wallet.visited }));
      wallet.pay([...raceAwards({ config: session.config, results, resets: me.resets, newTrack, trackName: session.track.def.name }), ...badges.map(badgeLine)]);
    });
    ctx.bus.on(ChampionshipFinished, ({ def, place, prize }) => {
      const line = prizeAward(def.name, place, prize);
      if (line) wallet.pay([line]);
    });
    ctx.bus.on(TrialRecordSet, ({ trackId, power, time, previous }) => {
      // The club pays for its own tracks only: a layout can be made as short and easy as one likes.
      if (!TRACKS.some((t) => t.id === trackId)) return;
      const line = trialAward(time, previous);
      wallet.pay([...(line ? [line] : []), ...markAwards(newlyBeaten(marksOf(trackId, power), time, previous))]);
    });
  },
};
