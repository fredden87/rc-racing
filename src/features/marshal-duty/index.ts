import type { Slice } from '@/shared';
import { defineService } from '@/shared';
import { activePad, PlayerInputService } from '@/features/input';
import { keyLabel } from '@/features/hud';
import { ProgressionService } from '@/features/progression';
import type { Session } from '@/features/race';
import { DUTY_PATIENCE, RaceControlService, SessionFinished, SessionLayers } from '@/features/race';
import type { DutyNote, Tally } from './duty';
import { tallyOf } from './duty';
import { createDutyBook } from './report';
import { createDisplay } from './ui/display';
import type { Wish } from './view/layer';
import { registerDutyLayer } from './view/layer';

export { beginnersHeat } from './heat';
export type { DutyNote, Tally } from './duty';
export { FAULT } from './duty';

/** How the last shift went. */
export interface DutyReport {
  readonly session: Session;
  readonly tally: Tally;
  readonly notes: readonly DutyNote[];
  readonly record: boolean;
}
export interface MarshalDuty {
  readonly last: DutyReport | null;
  /** Points of the best shift so far, 0 without any. */
  readonly best: number;
  /** Cars put back on the track in all shifts. */
  readonly cars: number;
}
export const MarshalDutyService = defineService<MarshalDuty>('marshal-duty');

/** Who has raced marshals the next heat: the player runs to beginners' cars and puts them back. */
export const marshalDutySlice: Slice = {
  id: 'marshal-duty',
  register: (ctx) => {
    const wish: Wish = { right: 0, up: 0, point: null };
    const input = ctx.services.get(PlayerInputService);
    const race = ctx.services.get(RaceControlService);
    const view = registerDutyLayer(ctx, wish);
    const book = createDutyBook();
    let last: DutyReport | null = null;
    ctx.saves.add({ id: 'marshal-duty', version: 1, dump: book.dump, load: book.load, reset: book.reset });
    ctx.services.provide(MarshalDutyService, {
      get last() {
        return last;
      },
      get best() {
        return book.best;
      },
      get cars() {
        return book.cars;
      },
    });

    const controls = (): string => {
      const { device } = input.own;
      if (device === 'touch') return 'hold a finger where you want to go';
      if (device === 'pad') return 'left stick to run';
      const [up, left, down, right] = (['throttle', 'left', 'brake', 'right'] as const).map((c) => keyLabel(input.bindings[c][0] ?? ''));
      return `run with ${up}, ${left}, ${down} and ${right}, or hold the mouse where you want to go`;
    };
    ctx.services.get(SessionLayers).add({
      id: 'marshal-duty.display',
      order: 40,
      create: (session) => {
        const { scene } = view;
        if (!scene || scene.session !== session) return null;
        const display = createDisplay(session, scene, wish, DUTY_PATIENCE, controls, () => input.press('pause'));
        return {
          update: ({ dt }) => {
            input.own.step(dt);
            const stick = activePad()?.axes[1] ?? 0;
            wish.right = input.own.steer;
            wish.up = input.own.throttle - input.own.brake + (Math.abs(stick) > 0.2 ? -stick : 0);
            display.update(dt, ctx.nav.current === 'race' && !race.paused);
          },
          dispose: display.dispose,
        };
      },
    });

    ctx.bus.on(SessionFinished, ({ session }) => {
      const { scene } = view;
      if (!scene || scene.session !== session) return;
      const tally = tallyOf(scene.duty.notes);
      last = { session, tally, notes: [...scene.duty.notes], record: book.book(tally) };
      if (tally.points > 0) ctx.services.get(ProgressionService).award(tally.points, 'Marshal duty');
      ctx.requestSave();
    });
  },
};
