import { createEventBus, createRegistry, createServices, createSettings, FONT, SaveRequested } from '@/shared';
import type { FrameSystem, SaveSection, Screen, SliceContext } from '@/shared';
import { createStage, StageService } from '@/shared/render';
import { createNavigator } from './navigator';
import { SLICES } from './slices';
import { canDraw, tellNoGraphics, watchGraphics } from './trouble';
import './app.css';

const byId = (id: string): HTMLElement => {
  const n = document.getElementById(id);
  if (!n) throw new Error(`missing #${id}`);
  return n;
};

const boot = (): void => {
  const canvas = byId('view');
  if (!(canvas instanceof HTMLCanvasElement)) throw new Error('#view is not a canvas');
  watchGraphics(canvas);
  const stage = createStage(canvas);
  const systems = createRegistry<FrameSystem>();
  const screens = createRegistry<Screen>();
  const services = createServices();
  services.provide(StageService, stage);
  const nav = createNavigator(byId('ui'), screens);
  const bus = createEventBus();
  const ctx: SliceContext = {
    bus,
    services,
    systems,
    screens,
    settings: createSettings(),
    saves: createRegistry<SaveSection>(),
    nav,
    requestSave: () => bus.emit(SaveRequested, null),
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

document.documentElement.style.setProperty('--font', FONT);
if (canDraw()) boot();
else tellNoGraphics();
