import type { SliceContext } from '@/shared';
import { addStyles, el } from '@/shared';
import { carById, defaultSetup } from '@/features/cars';
import { ActionPressed, PlayerInputService } from '@/features/input';
import type { PowerType } from '@/features/powertrain';
import { RaceControlService } from '@/features/race';
import type { Session, SessionConfig } from '@/features/race';
import { createLesson, STEPS, type Facts, type Lesson } from '../lesson';
import { promptFor, SUMMARY, wordsFor, type Device } from '../prompts';

const TRACK = 'foxhole';
const CAR = 'skitter';

const CSS = `
/* A low strip: the car above it stays in sight. */
.tutorial { position: absolute; z-index: 3; left: 50%; bottom: 10px; transform: translateX(-50%); display: grid; grid-template-columns: 1fr auto; column-gap: 24px;
  width: clamp(280px, calc(100vw - 430px), 820px); padding: 8px 16px 10px; background: var(--panel); border-top: 2px solid var(--signal);
  color: var(--paper); font-family: var(--font); text-transform: uppercase; letter-spacing: 0.04em; }
.tutorial-head { grid-column: 1 / -1; display: flex; justify-content: space-between; color: var(--muted); font-size: 12px; font-variant-numeric: tabular-nums; }
.tutorial h2 { margin: 0 0 2px; font-size: clamp(18px, 3vh, 26px); font-weight: 800; line-height: 1.1; }
.tutorial p { margin: 0 0 4px; font-size: clamp(13px, 2vh, 17px); line-height: 1.25; }
.tutorial-note { min-height: 1.3em; color: var(--signal); font-weight: 700; font-variant-numeric: tabular-nums; }
.tutorial-note.is-done { color: var(--good); }
.tutorial-row { grid-column: 2; display: flex; flex-direction: column; justify-content: flex-end; gap: 6px; }
.tutorial button { font: 700 13px var(--font); text-transform: uppercase; letter-spacing: 0.08em; padding: 7px 14px; cursor: pointer;
  background: transparent; color: var(--paper); border: 1px solid var(--line); border-radius: 2px; }
.tutorial button:hover, .tutorial button:focus-visible { border-color: var(--signal); }
.tutorial button.is-primary { background: var(--signal); border-color: var(--signal); color: var(--ink); }
@media (max-width: 760px) { .tutorial { grid-template-columns: 1fr; top: 96px; bottom: auto; width: min(440px, 62vw); }
  .tutorial-row { grid-column: 1; flex-direction: row; margin-top: 6px; } }
/* Phones on their side: up under the lap count, clear of the car and the thumb pads. */
@media (max-height: 480px) { .tutorial { left: 10px; top: 62px; bottom: auto; transform: none; width: min(calc(100vw - 200px), 640px); padding: 6px 12px 8px; background: rgb(from var(--panel) r g b / 0.8); }
  .tutorial-note { min-height: 0; } .tutorial p { font-size: 13px; } }
`;

interface Running {
  update(dt: number): void;
}

const session = (power: PowerType): SessionConfig => {
  const spec = carById(CAR);
  return {
    mode: 'tutorial',
    trackId: TRACK,
    time: 'noon',
    limit: { kind: 'open' },
    start: 'grid',
    difficulty: 'easy',
    seed: 1,
    // A learner gets generous help, the same in both cars so they can be compared.
    assists: { steering: 0.7, stability: 0.7 },
    entries: [
      { name: 'You', driver: 'player', carId: spec.id, power, setup: defaultSetup(spec), look: { livery: spec.liveries[0]?.id ?? '', custom: null, number: 7 }, skill: 0 },
    ],
  };
};

export const registerTutorial = (ctx: SliceContext): void => {
  let active: Running | null = null;
  ctx.systems.add({ id: 'tutorial', order: 60, update: (dt) => active?.update(dt) });

  ctx.screens.add({
    id: 'tutorial',
    mount: (root) => {
      addStyles('tutorial', CSS);
      const race = ctx.services.get(RaceControlService);
      const input = ctx.services.get(PlayerInputService);
      let lesson: Lesson = createLesson();
      let current: Session | null = null;
      let section = '';
      let device: Device = window.matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
      let shown = '';

      const count = el('span');
      const car = el('span');
      const title = el('h2');
      const text = el('div');
      const note = el('p', { class: 'tutorial-note', attrs: { 'aria-live': 'polite' } });
      const row = el('div', { class: 'tutorial-row' });
      const copy = el('div', {}, title, text, note);
      const panel = el('div', { class: 'tutorial' }, el('div', { class: 'tutorial-head' }, count, car), copy, row);
      root.append(panel);

      const button = (label: string, act: () => void, primary = false): HTMLButtonElement => {
        const b = el('button', { text: label, type: 'button', class: primary ? 'is-primary' : '' });
        b.onclick = () => {
          // Keys drive the car: a focused button must not take them.
          b.blur();
          act();
        };
        return b;
      };
      const leave = (): void => ctx.nav.go('menu');

      const restart = (): void => {
        lesson = createLesson();
        section = '';
        shown = '';
      };

      const render = (): void => {
        const { step, index, done } = lesson;
        const paused = race.paused;
        const words = wordsFor(device, input.bindings);
        const prompt = promptFor(step.id, words);
        const state = [step.id, paused, device, words.throttle, words.brake, words.steer, words.reset].join('|');
        note.classList.toggle('is-done', done);
        if (state === shown) return;
        shown = state;
        const summary = step.id === 'summary';
        count.textContent = summary ? 'How to drive' : `Step ${index + 1} of ${STEPS.length - 1}`;
        car.textContent = step.power === 'electric' ? 'Electric buggy' : 'Nitro buggy';
        title.textContent = paused ? 'Paused' : prompt.title;
        const lines = summary ? [...SUMMARY] : [paused ? 'The car waits for you.' : prompt.text];
        const { electric, nitro } = lesson.launch;
        if (summary && electric !== null && nitro !== null)
          lines.unshift(`Your launches: electric ${electric.toFixed(2)} s, nitro ${nitro.toFixed(2)} s.`);
        text.replaceChildren(...lines.map((line) => el('p', { text: line })));
        row.replaceChildren(
          ...(summary
            ? [button('Drive it again', restart), button('Back to the pits', leave), button('On to a race', () => ctx.nav.go('setup', { mode: 'quick' }), true)]
            : paused
              ? [button('Leave the lesson', leave), button('Resume', () => race.setPaused(false), true)]
              : [button('Leave the lesson', leave), button('Skip step', () => lesson.skip())]),
        );
      };

      const facts = (s: Session, dt: number): Facts | null => {
        const me = s.player;
        if (!me) return null;
        const { car: body } = me;
        // The tallest jump of the lap is the one the lesson is about.
        let lip = 0;
        let tallest = 0;
        for (const j of s.track.jumps)
          if (j.height > tallest) {
            tallest = j.height;
            lip = j.takeoff;
          }
        const length = s.track.center.length;
        let toJump = (((lip - me.s) % length) + length) % length;
        if (toJump > length - 8) toJump -= length;
        return {
          dt,
          speed: body.speed,
          yawRate: body.angularVelocity.y,
          throttle: body.input.throttle,
          brake: body.input.brake,
          airTime: body.airTime,
          upright: body.upright,
          gear: body.powertrain.state.gear,
          resetting: me.resetting > 0,
          toJump,
        };
      };

      active = {
        update: (dt) => {
          // Skipping straight to the summary needs no new session.
          if (lesson.step.section !== section && lesson.step.id !== 'summary') {
            section = lesson.step.section;
            current = race.start(session(lesson.step.power));
          }
          if (!current || race.session !== current) return;
          if (padInUse()) device = 'pad';
          const f = race.paused ? null : facts(current, dt);
          if (f) lesson.update(f);
          render();
          let message = race.paused ? '' : lesson.note;
          if (!message && lesson.step.id === 'air' && f && f.toJump > 0) message = `Tabletop in ${Math.round(f.toJump)} m`;
          if (note.textContent !== message) note.textContent = message;
        },
      };

      const padInUse = (): boolean => {
        for (const pad of navigator.getGamepads?.() ?? [])
          if (pad && (Math.abs(pad.axes[0] ?? 0) > 0.5 || pad.buttons.some((b) => b.value > 0.5))) return true;
        return false;
      };

      const key = (): void => {
        device = 'keys';
      };
      const touch = (e: PointerEvent): void => {
        if (e.pointerType === 'touch') device = 'touch';
      };
      window.addEventListener('keydown', key);
      window.addEventListener('pointerdown', touch);
      const off = ctx.bus.on(ActionPressed, (action) => {
        if (action === 'pause') race.setPaused(!race.paused);
        else if (action === 'reset' && !race.paused && current?.player) current.requestReset(current.player.index);
      });

      return () => {
        active = null;
        off();
        window.removeEventListener('keydown', key);
        window.removeEventListener('pointerdown', touch);
        if (current && race.session === current) race.stop();
      };
    },
  });
};
