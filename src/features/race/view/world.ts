import type { Pose } from '@/features/vehicle-dynamics';
import type { CarModel } from '@/features/cars';
import { createCarModel } from '@/features/cars';
import type { TrackView } from '@/features/tracks';
import { createTrackView } from '@/features/tracks';
import type { EventBus } from '@/shared';
import { copy3, defineService, quat, vec3 } from '@/shared';
import { createApplause } from '../applause';
import { CarFinished, CarReset, CrowdRoused, KnockedOut, SessionFinished, StartTone } from '../types';
import type { SessionLayerFactory } from './control';

/** What a replay takes over from the session besides the cars. */
export interface Scenery extends Pick<TrackView, 'callMarshal' | 'recallMarshals' | 'crown'> {
  /** Seconds the world moves on per frame while a replay poses and draws the cars itself. null gives both back to the session. */
  clock: number | null;
  /** How many seconds ago what is on the screen happened: light and weather go back with it. */
  ago: number;
}

/** The rendered cars of the running session, for slices that attach things to them. */
export interface CarModels {
  readonly models: readonly CarModel[];
  /** Interpolated poses of this frame, one per competitor. */
  readonly poses: readonly Pose[];
  /** The scenery around them, null when no session runs. */
  readonly scenery: Scenery | null;
}
export const CarModelsService = defineService<CarModels>('race.models');

/** How strong headlights are at each time of day. In the sun nobody would see them. */
const BEAM = { morning: 0, noon: 0, dusk: 7, night: 14 } as const;

export const createWorldLayer = (shared: { models: CarModel[]; poses: Pose[]; scenery: Scenery | null }, bus: EventBus): SessionLayerFactory => ({
  id: 'world',
  order: 0,
  create: (session, stage) => {
    const trackView = createTrackView(session.track, session.config.time, session.config.weather ?? 'dry', stage);
    shared.models = session.competitors.map((c) => createCarModel(c.spec, c.entry.power, c.entry.look, c.entry.setup, stage.quality));
    shared.poses = session.competitors.map(() => ({ position: vec3(), rotation: quat() }));
    for (const m of shared.models) stage.scene.add(m.group);
    // Real light for the people at this machine only. The lamps of the others just shine.
    for (const who of [session.player, session.guest]) if (who) shared.models[who.index]?.shine(BEAM[session.config.time]);
    const scenery: Scenery = { callMarshal: trackView.callMarshal, recallMarshals: trackView.recallMarshals, crown: trackView.crown, clock: null, ago: 0 };
    shared.scenery = scenery;
    const called = bus.on(CarReset, (e) => {
      const pose = shared.poses[e.index];
      if (e.session === session && pose) trackView.callMarshal(e.post, pose.position, e.seconds);
    });
    const carried = bus.on(KnockedOut, (e) => {
      const pose = shared.poses[e.index];
      if (e.session === session && pose) trackView.callMarshal(e.post, pose.position, e.seconds);
    });
    const rouse = (strength: number): void => bus.emit(CrowdRoused, { session, strength });
    const crowd = [
      bus.on(CrowdRoused, (e) => e.session === session && trackView.cheer(e.strength)),
      bus.on(StartTone, (e) => e.session === session && rouse(0.45)),
      bus.on(CarFinished, (e) => {
        if (e.session === session && (e.index === session.player?.index || e.index === session.guest?.index)) rouse(e.place === 1 ? 1 : 0.6);
      }),
      bus.on(SessionFinished, (e) => e.session === session && rouse(0.5)),
    ];
    const applause = createApplause(session.competitors.length);
    const heights = new Float32Array(session.competitors.length);
    const under = { height: 0, normal: vec3(0, 1, 0), surface: 0 };
    const { boxes } = session.track.pit;
    const before = session.competitors.map(() => vec3());
    /** A replay knows only where the cars are: one that stands in its own box is being worked on. */
    const standsInBox = (i: number, clock: number): boolean => {
      const box = boxes[i % boxes.length];
      const pose = shared.poses[i];
      const was = before[i];
      if (!box || !pose || !was) return false;
      const { x, z } = pose.position;
      const moved = Math.hypot(x - was.x, z - was.z);
      copy3(was, pose.position);
      return Math.hypot(x - box.x, z - box.z) < 0.6 && moved <= clock * 0.1;
    };
    return {
      update: ({ dt, alpha }) => {
        if (scenery.clock === null)
          session.competitors.forEach((c, i) => {
            const pose = shared.poses[i];
            const model = shared.models[i];
            if (!pose || !model) return;
            c.car.readPose(alpha, pose);
            model.fit(c.tire);
            model.update(c.car, pose, dt);
          });
        session.competitors.forEach((c, i) => {
          const working = scenery.clock === null ? c.pit.servicing : standsInBox(i, scenery.clock);
          trackView.serve(i % boxes.length, working ? (c.entry.power === 'nitro' ? 'fuel' : 'pack') : null);
        });
        shared.poses.forEach(({ position: p }, i) => {
          heights[i] = p.y - session.track.ground.sample(p.x, p.z, under).height;
        });
        const watched = scenery.clock === null && session.phase === 'racing' && session.time > 8 ? (session.player?.place ?? null) : null;
        const roused = applause.update(scenery.clock ?? dt, heights, watched);
        if (roused > 0) rouse(roused);
        const seen = Math.max(0, session.time - scenery.ago);
        const { wetness, rain } = session.weatherAt(seen);
        trackView.update(scenery.clock ?? dt, stage.camera.position, seen, wetness, rain);
      },
      dispose: () => {
        called();
        carried();
        for (const off of crowd) off();
        for (const m of shared.models) m.dispose();
        shared.models = [];
        shared.poses = [];
        shared.scenery = null;
        trackView.dispose();
      },
    };
  },
});
