/** The quality setting: a fixed one, or what suits the computer. */
import type { SliceContext } from '@/shared';
import type { Quality } from '@/shared/render';
import { StageService } from '@/shared/render';
import { SessionLayers } from '@/features/race';
import { createTierJudge } from '../tier';

const ID = 'camera.quality';

export const registerQuality = (ctx: SliceContext): void => {
  const stage = ctx.services.get(StageService);
  const judge = createTierJudge();
  ctx.settings.add({
    id: ID, kind: 'choice', group: 'Graphics', label: 'Quality', hint: 'Auto measures how smoothly the game runs, and changes only between races', initial: 'auto',
    options: [{ value: 'auto', label: 'Auto' }, { value: 'low', label: 'Low' }, { value: 'medium', label: 'Medium' }, { value: 'high', label: 'High' }],
  });
  const auto = (): boolean => ctx.settings.choice(ID) === 'auto';
  const use = (q: Quality): void => {
    if (stage.quality !== q) stage.setQuality(q);
  };
  ctx.settings.onChange((id) => {
    if (id !== ID) return;
    // Whoever chooses it anew wants it to look again.
    if (auto()) judge.reset();
    use(auto() ? judge.tier : (ctx.settings.choice(ID) as Quality));
  });
  ctx.saves.add({
    id: 'quality',
    version: 1,
    dump: judge.dump,
    load: (data) => {
      judge.load(data);
      if (auto()) use(judge.tier);
    },
    reset: () => {
      judge.reset();
      if (auto()) use(judge.tier);
    },
  });

  ctx.services.get(SessionLayers).add({
    id: 'quality',
    // Before the world is built, so that it is built once.
    order: -100,
    create: (session) => {
      if (!auto()) return null;
      const before = judge.tier;
      if (judge.settle() !== before) {
        use(judge.tier);
        ctx.requestSave();
      }
      // Two pictures at once say little about one.
      if (session.guest) return null;
      let last = 0;
      return {
        update: ({ dt }) => {
          const now = performance.now();
          // Nor does a pause.
          if (dt > 0 && last > 0) judge.frame((now - last) / 1000);
          last = dt > 0 ? now : 0;
        },
        dispose: () => undefined,
      };
    },
  });
};
