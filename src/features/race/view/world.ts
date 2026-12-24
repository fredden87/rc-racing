import type { Pose } from '@/features/vehicle-dynamics';
import type { CarModel } from '@/features/cars';
import { createCarModel } from '@/features/cars';
import { createTrackView } from '@/features/tracks';
import { defineService, quat, vec3 } from '@/shared';
import type { SessionLayerFactory } from './control';

/** The rendered cars of the running session, for slices that attach things to them. */
export interface CarModels {
  readonly models: readonly CarModel[];
  /** Interpolated poses of this frame, one per competitor. */
  readonly poses: readonly Pose[];
}
export const CarModelsService = defineService<CarModels>('race.models');

export const createWorldLayer = (shared: { models: CarModel[]; poses: Pose[] }): SessionLayerFactory => ({
  id: 'world',
  order: 0,
  create: (session, stage) => {
    const trackView = createTrackView(session.track, session.config.time, stage);
    shared.models = session.competitors.map((c) => createCarModel(c.spec, c.entry.power, c.entry.look, c.entry.setup, stage.quality));
    shared.poses = session.competitors.map(() => ({ position: vec3(), rotation: quat() }));
    for (const m of shared.models) stage.scene.add(m.group);
    return {
      update: ({ dt, alpha }) => {
        session.competitors.forEach((c, i) => {
          const pose = shared.poses[i];
          const model = shared.models[i];
          if (!pose || !model) return;
          c.car.readPose(alpha, pose);
          model.update(c.car, pose, dt);
        });
        trackView.update(dt, stage.camera.position);
      },
      dispose: () => {
        for (const m of shared.models) m.dispose();
        shared.models = [];
        shared.poses = [];
        trackView.dispose();
      },
    };
  },
});
