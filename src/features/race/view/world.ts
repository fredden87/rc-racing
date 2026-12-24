import type { Pose } from '@/features/vehicle-dynamics';
import type { CarModel } from '@/features/cars';
import { createCarModel } from '@/features/cars';
import type { TrackView } from '@/features/tracks';
import { createTrackView } from '@/features/tracks';
import type { EventBus } from '@/shared';
import { defineService, quat, vec3 } from '@/shared';
import { CarReset } from '../types';
import type { SessionLayerFactory } from './control';

/** What a replay takes over from the session besides the cars. */
export interface Scenery extends Pick<TrackView, 'callMarshal' | 'recallMarshals'> {
  /** Seconds the world moves on per frame while a replay poses and draws the cars itself. null gives both back to the session. */
  clock: number | null;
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

export const createWorldLayer = (shared: { models: CarModel[]; poses: Pose[]; scenery: Scenery | null }, bus: EventBus): SessionLayerFactory => ({
  id: 'world',
  order: 0,
  create: (session, stage) => {
    const trackView = createTrackView(session.track, session.config.time, stage);
    shared.models = session.competitors.map((c) => createCarModel(c.spec, c.entry.power, c.entry.look, c.entry.setup, stage.quality));
    shared.poses = session.competitors.map(() => ({ position: vec3(), rotation: quat() }));
    for (const m of shared.models) stage.scene.add(m.group);
    const scenery: Scenery = { callMarshal: trackView.callMarshal, recallMarshals: trackView.recallMarshals, clock: null };
    shared.scenery = scenery;
    const called = bus.on(CarReset, (e) => {
      const pose = shared.poses[e.index];
      if (e.session === session && pose) trackView.callMarshal(e.post, pose.position, e.seconds);
    });
    return {
      update: ({ dt, alpha }) => {
        if (scenery.clock === null)
          session.competitors.forEach((c, i) => {
            const pose = shared.poses[i];
            const model = shared.models[i];
            if (!pose || !model) return;
            c.car.readPose(alpha, pose);
            model.update(c.car, pose, dt);
          });
        trackView.update(scenery.clock ?? dt, stage.camera.position);
      },
      dispose: () => {
        called();
        for (const m of shared.models) m.dispose();
        shared.models = [];
        shared.poses = [];
        shared.scenery = null;
        trackView.dispose();
      },
    };
  },
});
