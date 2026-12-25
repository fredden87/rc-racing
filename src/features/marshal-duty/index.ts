import type { Slice } from '@/shared';
import { defineService, UiSound } from '@/shared';
import { activePad, PlayerInputService } from '@/features/input';
import { keyLabel } from '@/features/hud';
import type { LineItem } from '@/features/progression';
import { CreditsEarned, ProgressionService } from '@/features/progression';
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
  /** Credits for the shift and for badges won with it. */
  readonly earned: readonly LineItem[];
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
        const { duty } = scene;
        let told = 0;
        let held: number | null = null;
        /** What the hands do and what comes of it can be heard, so the eyes may stay on the track. */
        const sound = (): void => {
          const news = duty.notes.length > told ? duty.notes[duty.notes.length - 1] : undefined;
          told = duty.notes.length;
          if (news) ctx.bus.emit(UiSound, news.kind === 'back' ? 'accept' : 'deny');
          else if (duty.holding !== held && duty.holding !== null) ctx.bus.emit(UiSound, 'move');
          held = duty.holding;
        };
        return {
          update: ({ dt }) => {
            sound();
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
      const record = book.book(tally);
      const earned: LineItem[] = [];
      const off = ctx.bus.on(CreditsEarned, ({ items }) => earned.push(...items));
      const club = ctx.services.get(ProgressionService);
      if (tally.points > 0) club.award(tally.points, 'Marshal duty');
      if (tally.back >= 10 && tally.faults === 0) club.honour('helping-hand');
      if (book.cars >= 100) club.honour('hundred');
      off();
      last = { session, tally, notes: [...scene.duty.notes], record, earned };
      ctx.requestSave();
    });
  },
};
