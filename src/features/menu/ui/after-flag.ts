import type { SliceContext } from '@/shared';
import { CameraRigService } from '@/features/camera';
import { CarModelsService, SessionLayers } from '@/features/race';
import { afterFlag } from '../broadcast';
import { createBroadcaster, onAirOf } from './broadcaster';

/** Where the race goes on in the picture: on the track, and behind the result sheet. */
const SHOWN: readonly string[] = ['race', 'results'];

/** The driver should still see the line go by under their own car, s. */
const CROSSING = 0.9;

/** Past the flag the car drives itself home, so the cameras take over: the player's car first, then whoever still races. */
export const registerAfterFlag = (ctx: SliceContext): void => {
  ctx.services.get(SessionLayers).add({
    id: 'menu.after-flag',
    // After the camera slice, like every camera that takes over from it.
    order: 12,
    create: (session, stage) => {
      const { player, guest, config } = session;
      // On a split screen the other half may still be racing, and in the yard there is no flag.
      if (!player || guest || config.limit.kind === 'open' || config.mode === 'freestyle' || config.mode === 'drag' || config.mode === 'crawl' || config.mode === 'drift' || config.duty) return null;
      // Whoever wants less motion stays behind their car.
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
      const show = createBroadcaster(session, stage, ctx.services.get(CameraRigService), ctx.services.get(CarModelsService));
      let since = 0;
      return {
        update: ({ dt }) => {
          if (!player.finished) return;
          since += dt;
          if (since < CROSSING) return;
          if (SHOWN.includes(ctx.nav.current ?? '')) show.update(dt, () => afterFlag(since, player.index, onAirOf(session), (i) => session.competitors[i]?.finished === true, player.out !== null));
          else show.rest();
        },
        // A camera that never took over has nothing to hand back.
        dispose: () => {
          if (since >= CROSSING) show.dispose();
        },
      };
    },
  });
};
