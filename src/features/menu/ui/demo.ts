import type { SliceContext } from '@/shared';
import { createRng, set3, vec3 } from '@/shared';
import { CameraRigService } from '@/features/camera';
import type { Session } from '@/features/race';
import { CarModelsService, createField, RaceControlService, SessionFinished, SessionLayers } from '@/features/race';
import { createReplayCamera } from '@/features/replay';
import type { LinePoint } from '@/features/tracks';
import { TRACKS } from '@/features/tracks';
import type { LiveShot } from '../broadcast';
import { nextShot } from '../broadcast';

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
      const rig = ctx.services.get(CameraRigService);
      const cars = ctx.services.get(CarModelsService);
      const { track } = session;
      const director = createReplayCamera(track, stage.camera);
      const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const anchor = { position: vec3() };
      const point: LinePoint = { x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 };
      let shot: LiveShot | null = null;
      let shots = 0;
      let elapsed = 0;
      /** Moves the camera to where the next thing is about to happen. */
      const cut = (): void => {
        const cars = session.competitors.map((c) => ({ index: c.index, s: c.s, progress: c.progress, speed: c.car.speed }));
        // Whoever wants less motion gets the view from the drivers' stand and no cuts.
        shot = calm ? { kind: 'stand', car: cars[0]?.index ?? 0, hold: Infinity, ahead: 0 } : nextShot(shots, shot?.kind ?? null, cars, track);
        track.center.at((session.competitors[shot.car]?.s ?? 0) + shot.ahead, point);
        set3(anchor.position, point.x, point.y, point.z);
        director.cut(shot.kind, anchor, shots);
        shots++;
        elapsed = 0;
      };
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
      rig.override = true;
      return {
        update: ({ dt }) => {
          rig.override = true;
          if (age-- <= 0) {
            age = 30;
            measure();
          }
          elapsed += dt;
          const fresh = !shot || elapsed > shot.hold || (elapsed > 1.5 && director.lost());
          if (fresh) cut();
          if (!shot) return;
          const pose = cars.poses[shot.car];
          const vehicle = session.competitors[shot.car]?.car;
          if (!pose || !vehicle) return;
          rig.target = shot.car;
          const { kind, car } = shot;
          if (kind === 'onboard') director.ride(dt, pose, vehicle);
          else director.frame(dt, pose.position, vehicle.velocity, elapsed);
          rig.sharp = director.sharp;
          cars.models.forEach((m, i) => m.showAerial(kind !== 'onboard' || i !== car));
          // Turn off target so that the cars sit in the middle of the part the panel leaves free.
          const { camera } = stage;
          const half = Math.tan((camera.fov * Math.PI) / 360);
          camera.rotateY(Math.atan(half * camera.aspect * left));
          camera.rotateX(-Math.atan(half * bottom));
          if (fresh) stage.cut();
        },
        dispose: () => {
          rig.override = false;
          rig.sharp = null;
          rig.target = null;
        },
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
