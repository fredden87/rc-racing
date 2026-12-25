import type { SliceContext } from '@/shared';
import { createRng } from '@/shared';
import { CameraRigService } from '@/features/camera';
import type { Session } from '@/features/race';
import { CarModelsService, createField, RaceControlService, SessionFinished, SessionLayers } from '@/features/race';
import { TRACKS } from '@/features/tracks';
import { createBroadcaster, onAirOf } from './broadcaster';

/** The AI-only race that plays behind the menu, shown like a broadcast. */
export interface Demo {
  /** Starts one unless it is already running. */
  start(): void;
  stop(): void;
  /** Whether this session is the background race. */
  owns(session: Session): boolean;
  /** Once per frame: a finished demo makes way for the next one. */
  tick(): void;
}

export const createDemo = (ctx: SliceContext): Demo => {
  const race = ctx.services.get(RaceControlService);
  let current: Session | null = null;
  let starting = false;
  let over = false;
  let lastTrack = '';
  const mine = new WeakSet<Session>();
  const rng = createRng(Math.floor(Math.random() * 1e9));

  ctx.services.get(SessionLayers).add({
    id: 'menu.demo',
    // After the camera slice, which only keeps the shadows on the leader while overridden.
    order: 12,
    create: (session, stage) => {
      if (!starting) return null;
      mine.add(session);
      const show = createBroadcaster(session, stage, ctx.services.get(CameraRigService), ctx.services.get(CarModelsService));
      // Share of the screen the menu panel hides, from the left or from the bottom.
      let left = 0;
      let bottom = 0;
      let age = 0;
      const measure = (): void => {
        const panel = document.querySelector('.menu-side')?.getBoundingClientRect();
        const side = panel !== undefined && panel.width < window.innerWidth * 0.8;
        left = panel && side ? panel.width / window.innerWidth : 0;
        bottom = panel && !side ? Math.min(0.75, panel.height / window.innerHeight) : 0;
      };
      return {
        update: ({ dt }) => {
          if (age-- <= 0) {
            age = 30;
            measure();
          }
          show.update(dt, () => onAirOf(session), { left, bottom });
        },
        dispose: show.dispose,
      };
    },
  });

  const owns = (session: Session): boolean => mine.has(session);

  const start = (): void => {
    if (current && race.session === current) return;
    const choices = TRACKS.filter((t) => t.id !== lastTrack);
    const track = rng.pick(choices.length > 0 ? choices : TRACKS);
    const seed = rng.int(1, 1e9);
    lastTrack = track.id;
    over = false;
    starting = true;
    try {
      current = race.start({
        mode: 'quick',
        trackId: track.id,
        time: rng.pick(track.times),
        limit: { kind: 'time', seconds: 180 },
        start: 'grid',
        difficulty: 'medium',
        seed,
        assists: { steering: 0.5, stability: 0.5 },
        entries: createField(track, null, 5, seed, { openClass: true, lots: true }),
      });
    } finally {
      starting = false;
    }
  };

  // Restarting from inside the step that finished the race would pull the session from under it.
  ctx.bus.on(SessionFinished, ({ session }) => {
    if (session === current) over = true;
  });

  return {
    start,
    stop: () => {
      if (current && race.session === current) race.stop();
      current = null;
    },
    owns,
    tick: () => {
      if (!over || !current || race.session !== current) return;
      current = null;
      start();
    },
  };
};
