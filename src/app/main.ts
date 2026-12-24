import { createEventBus, createRegistry, createServices, createSettings } from '@/shared';
import type { FrameSystem, SaveSection, Screen, SliceContext } from '@/shared';
import { createStage, StageService } from '@/shared/render';
import { createNavigator } from './navigator';
import { SLICES } from './slices';
import './app.css';

const byId = (id: string): HTMLElement => {
  const n = document.getElementById(id);
  if (!n) throw new Error(`missing #${id}`);
  return n;
};

const boot = (): void => {
  const canvas = byId('view');
  if (!(canvas instanceof HTMLCanvasElement)) throw new Error('#view is not a canvas');
  const stage = createStage(canvas);
  const systems = createRegistry<FrameSystem>();
  const screens = createRegistry<Screen>();
  const services = createServices();
  services.provide(StageService, stage);
  const nav = createNavigator(byId('ui'), screens);
  const ctx: SliceContext = {
    bus: createEventBus(),
    services,
    systems,
    screens,
    settings: createSettings(),
    saves: createRegistry<SaveSection>(),
    nav,
    requestSave: () => undefined,
  };
  for (const s of SLICES) s.register(ctx);
  const ordered = [...systems.items].sort((a, b) => a.order - b.order);

  let last = performance.now();
  const frame = (now: number): void => {
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    for (const s of ordered) s.update(dt);
    stage.render(dt);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  nav.go('menu');
  // Lets scripts/shots.mjs set up scenes on the dev server. Not part of the built game.
  if (import.meta.env.DEV) Object.assign(window, { tenths: { ctx, stage } });
};

boot();
