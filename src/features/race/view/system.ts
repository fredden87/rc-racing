import type { SliceContext } from '@/shared';
import { createRegistry, createStepper, FIXED_DT } from '@/shared';
import { StageService } from '@/shared/render';
import { PlayerInputService } from '@/features/input';
import type { CarModel } from '@/features/cars';
import type { Pose } from '@/features/vehicle-dynamics';
import { createResumeCount, needsCount } from '../resume';
import { createCrawlSession } from '../crawl';
import { createDriftSession } from '../drift';
import { createDragSession } from '../drag';
import { createSession } from '../session';
import { FRIEND_SETTING, NAME_SETTING, signedBy } from '../driver-name';
import type { RaceMode, Session, SessionConfig } from '../types';
import { createWalk } from '../walk';
import type { RaceControl, SessionLayer, SessionLayerFactory } from './control';
import { PauseChanged, RaceControlService, ResumeTick, SessionLayers, SessionStarted } from './control';
import type { Scenery } from './world';
import { CarModelsService, createWorldLayer } from './world';

const BREAKABLE: readonly RaceMode[] = ['quick', 'championship', 'rally'];

export const registerRace = (ctx: SliceContext): void => {
  ctx.settings.add(NAME_SETTING);
  ctx.settings.add(FRIEND_SETTING);
  ctx.settings.add({ id: 'race.breakages', kind: 'toggle', group: 'Driving', label: 'Breakages', hint: 'In races and rallies a hard knock bends an arm, for you and your rivals. The crew straightens it at a stop', initial: false });
  const factories = createRegistry<SessionLayerFactory>();
  const shared: { models: CarModel[]; poses: Pose[]; scenery: Scenery | null } = { models: [], poses: [], scenery: null };
  factories.add(createWorldLayer(shared, ctx.bus));
  ctx.services.provide(SessionLayers, factories);
  ctx.services.provide(CarModelsService, shared);

  let session: Session | null = null;
  let layers: SessionLayer[] = [];
  let paused = false;
  let scale = 1;
  const count = createResumeCount((seconds) => ctx.bus.emit(ResumeTick, { seconds }));
  const advance = createStepper((dt) => {
    if (!session) return;
    session.step(dt);
    for (const l of layers) l.afterStep?.(dt);
  });

  const stop = (): void => {
    if (!session) return;
    for (const l of [...layers].reverse()) l.dispose();
    layers = [];
    session = null;
    ctx.services.get(PlayerInputService).share(false);
    control.setPaused(false);
    scale = 1;
  };
  const start = (wanted: SessionConfig): Session => {
    stop();
    // The race that plays behind the menu is nobody's.
    const mine = wanted.entries.some((e) => e.driver === 'player') && !wanted.duty && BREAKABLE.includes(wanted.mode);
    const config: SessionConfig = {
      ...wanted,
      entries: signedBy(wanted.entries, ctx.settings),
      ...(mine && ctx.settings.toggle('race.breakages') && { breakages: true }),
    };
    const input = ctx.services.get(PlayerInputService);
    const walk = config.mode === 'crawl' ? createWalk() : null;
    const next = (config.mode === 'drag' ? createDragSession : config.mode === 'crawl' ? createCrawlSession : config.mode === 'drift' ? createDriftSession : createSession)(config, ctx.bus, (car, seat) => {
      const hands = seat === 'guest' ? input.guest : input.own;
      hands.step(FIXED_DT);
      car.input.steer = hands.steer;
      car.input.throttle = hands.throttle;
      car.input.brake = hands.brake;
      if (hands.onOff) walk?.(car, FIXED_DT);
    });
    input.share(next.guest !== null);
    session = next;
    const stage = ctx.services.get(StageService);
    layers = [...factories.items]
      .sort((a, b) => a.order - b.order)
      .map((f) => f.create(next, stage))
      .filter((l) => l !== null);
    stage.cut();
    stage.warmUp();
    ctx.bus.emit(SessionStarted, { session: next });
    return next;
  };
  const control: RaceControl = {
    get session() {
      return session;
    },
    get paused() {
      return paused;
    },
    start,
    restart: () => {
      if (session) start(session.config);
    },
    stop,
    setPaused: (v) => {
      if (paused === v && !count.running) return;
      count.cancel();
      paused = v;
      ctx.bus.emit(PauseChanged, { paused });
    },
    resume: () => {
      if (!paused || count.running) return;
      if (!session || !needsCount(session)) {
        control.setPaused(false);
        return;
      }
      count.start();
      ctx.bus.emit(PauseChanged, { paused });
    },
    get resuming() {
      return count.running;
    },
    togglePause: () => {
      if (paused && !count.running) control.resume();
      else control.setPaused(true);
    },
    setTimeScale: (v) => {
      scale = v;
    },
  };
  ctx.services.provide(RaceControlService, control);

  ctx.systems.add({
    id: 'race',
    order: 10,
    update: (frameDt) => {
      if (!session) return;
      if (count.step(frameDt)) control.setPaused(false);
      const dt = paused ? 0 : frameDt * scale;
      const alpha = advance(dt);
      const frame = { dt, alpha };
      for (const l of layers) l.update(frame);
    },
  });
};
