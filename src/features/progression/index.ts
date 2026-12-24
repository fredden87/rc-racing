import type { Slice } from '@/shared';
import { ChampionshipFinished } from '@/features/championship';
import { SessionFinished } from '@/features/race';
import { marksOf, newlyBeaten, TrialRecordSet } from '@/features/time-trial';
import { markAwards, prizeAward, raceAwards, trialAward } from './awards';
import { CreditsEarned, ProgressionService } from './types';
import { createWallet } from './wallet';

export type { LineItem, PartId, Progression } from './types';
export { CreditsEarned, ProgressionService } from './types';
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

    ctx.bus.on(SessionFinished, ({ session, results }) => {
      const { mode } = session.config;
      const me = session.player;
      if (!me || (mode !== 'quick' && mode !== 'championship')) return;
      const finishedMain = session.config.start === 'grid' && results.some((r) => r.isPlayer && r.time !== null);
      wallet.pay(
        raceAwards({
          config: session.config,
          results,
          resets: me.resets,
          newTrack: finishedMain && results.length > 1 && wallet.visit(session.track.def.id),
          trackName: session.track.def.name,
        }),
      );
    });
    ctx.bus.on(ChampionshipFinished, ({ def, place, prize }) => {
      const line = prizeAward(def.name, place, prize);
      if (line) wallet.pay([line]);
    });
    ctx.bus.on(TrialRecordSet, ({ trackId, power, time, previous }) => {
      const line = trialAward(time, previous);
      wallet.pay([...(line ? [line] : []), ...markAwards(newlyBeaten(marksOf(trackId, power), time, previous))]);
    });
  },
};
