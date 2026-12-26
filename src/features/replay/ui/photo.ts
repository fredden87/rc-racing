import { addStyles, el, formatTime } from '@/shared';
import type { PhotoDial, PhotoView } from '../photo';
import { FORMATS, frameIn, lensAt, LIMITS, nextFormat, shareOf, START, within } from '../photo';
import type { PadReading } from '../pad';
import { createPhotoPad } from '../photo-pad';
import type { ReplayDeck } from '../types';
import { FRAME } from '../types';

const CSS = `
.photo-frame { position: absolute; pointer-events: none; outline: 1px solid var(--paper); box-shadow: 0 0 0 200cqw rgb(7 9 10 / 0.72); overflow: hidden; }
.photo-thirds { position: absolute; inset: 0; opacity: 0.22; background:
  linear-gradient(var(--paper), var(--paper)) 33.33% 0 / 1px 100% no-repeat, linear-gradient(var(--paper), var(--paper)) 66.67% 0 / 1px 100% no-repeat,
  linear-gradient(var(--paper), var(--paper)) 0 33.33% / 100% 1px no-repeat, linear-gradient(var(--paper), var(--paper)) 0 66.67% / 100% 1px no-repeat; }
.photo-panel { position: absolute; right: 0; top: 0; bottom: 0; width: 272px; display: flex; flex-direction: column; justify-content: center; gap: 12px; padding: 16px; background: var(--ink-2); border-left: 2px solid var(--signal); overflow-y: auto; }
.photo-title { display: flex; justify-content: space-between; align-items: baseline; text-transform: uppercase; letter-spacing: 0.12em; font-weight: 700; }
.photo-title span { font-weight: 600; color: var(--muted); font-size: 0.85em; }
.photo-row { display: grid; grid-template-columns: 1fr auto; column-gap: 8px; text-transform: uppercase; letter-spacing: 0.08em; font-size: 13px; }
.photo-row output { font-variant-numeric: tabular-nums; }
.photo-row input { grid-column: 1 / -1; width: 100%; height: 22px; margin: 0; accent-color: var(--signal); cursor: pointer; }
.photo-moment { display: grid; grid-template-columns: 44px 1fr 44px; align-items: center; text-align: center; font-variant-numeric: tabular-nums; }
.photo-panel .btn { padding: 7px 10px; font-size: 15px; }
.photo-hint { color: var(--muted); font-size: 13px; line-height: 1.35; }
@container ui (max-width: 760px) and (min-height: 481px) {
  .photo-panel { left: 0; top: auto; width: auto; display: grid; grid-template-columns: 1fr 1fr; gap: 8px 16px; border-left: 0; border-top: 2px solid var(--signal); }
  .photo-hint { display: none; }
}
@container ui (max-height: 640px) and (min-width: 761px), ui (max-height: 480px) {
  .photo-panel { gap: 5px; padding: 8px 12px; justify-content: flex-start; }
  .photo-panel .btn { padding: 4px 8px; font-size: 14px; }
  .photo-row input { height: 18px; }
  .photo-hint { display: none; }
}
@container ui (max-height: 480px) {
  .photo-panel { display: grid; grid-template-columns: 1fr 1fr; align-content: center; gap: 6px 12px; width: 312px; }
  .photo-panel .btn { min-height: 0; padding: 7px 4px; font-size: 13px; letter-spacing: 0.03em; }
  .photo-title span { display: none; }
}
`;

const DIALS: Readonly<Record<PhotoDial, { readonly name: string; readonly say: (v: number) => string }>> = {
  lens: { name: 'Lens', say: (v) => `${Math.round(v)} mm` },
  blur: { name: 'Blur', say: (v) => (v === 0 ? 'Off' : `${Math.round(v * 100)}%`) },
  tilt: { name: 'Tilt', say: (v) => `${Math.round(v)}°` },
  across: { name: 'Left, right', say: (v) => `${Math.round(v * 100)}` },
  up: { name: 'Down, up', say: (v) => `${Math.round(v * 100)}` },
};
/** Room between the frame and whatever is next to it. */
const MARGIN = 18;

export interface PhotoPanel {
  refresh(): void;
  pad(reading: PadReading | null, dt: number): void;
  /** Changes the format, for a button that comes from elsewhere. */
  format(): void;
  close(): void;
}

/** The photographer's panel over a replay that stands still. */
export const createPhotoPanel = (root: HTMLElement, deck: ReplayDeck, exit: () => void, sound: (kind: 'accept' | 'back' | 'move') => void, onPad: () => boolean): PhotoPanel => {
  addStyles('photo', CSS);
  let view: PhotoView = START;
  let taking = false;
  let told: ReturnType<typeof setTimeout> | undefined;

  const button = (cls: string, text: string, press: () => void, kind: 'accept' | 'back' | 'move' = 'accept'): HTMLButtonElement => {
    const b = el('button', { class: `btn ${cls}`, text, type: 'button' });
    b.addEventListener('click', () => {
      sound(kind);
      press();
      // The space bar and the arrows keep their meaning after a click.
      b.blur();
    });
    return b;
  };
  const dials = (Object.keys(DIALS) as PhotoDial[]).map((dial) => {
    const { name, say } = DIALS[dial];
    const { min, max } = LIMITS[dial];
    const isLens = dial === 'lens';
    const input = el('input', {
      type: 'range',
      attrs: { min: String(isLens ? 0 : min), max: String(isLens ? 1 : max), step: dial === 'tilt' ? '1' : '0.01', 'aria-label': name },
    });
    const output = el('output');
    input.addEventListener('input', () => set(dial, isLens ? lensAt(input.valueAsNumber) : input.valueAsNumber));
    input.addEventListener('change', () => input.blur());
    const show = (): void => {
      input.value = String(isLens ? shareOf(view.lens) : view[dial]);
      output.textContent = say(view[dial]);
    };
    return { show, row: el('label', { class: 'photo-row' }, el('span', { text: name }), output, input) };
  });

  const frame = el('div', { class: 'photo-frame' }, el('div', { class: 'photo-thirds' }));
  const driver = el('span');
  const now = el('span');
  const format = (): void => {
    view = { ...view, format: nextFormat(view.format) };
    apply();
  };
  const shape = button('photo-format', '', format);
  const take = button('btn-primary photo-take', 'Take photo', () => {
    if (taking) return;
    taking = true;
    clearTimeout(told);
    void deck
      .take()
      .catch(() => false)
      .then((done) => {
        taking = false;
        take.textContent = done ? 'Saved' : 'Could not save';
        told = setTimeout(() => (take.textContent = 'Take photo'), 1500);
      });
  });
  const hint = el('div', { class: 'photo-hint' });
  const panel = el(
    'div',
    { class: 'photo-panel' },
    el('div', { class: 'photo-title', text: 'Photo' }, driver),
    el('div', { class: 'photo-moment' }, button('photo-back', '-', () => deck.wind(-FRAME), 'move'), now, button('photo-on', '+', () => deck.wind(FRAME), 'move')),
    ...dials.map((d) => d.row),
    shape,
    button('photo-reset', 'Reset', () => {
      view = { ...START, format: view.format };
      apply();
    }),
    take,
    button('photo-exit', 'Back to replay', exit, 'back'),
    hint,
  );
  panel.querySelector('.photo-back')?.setAttribute('aria-label', 'A moment earlier');
  panel.querySelector('.photo-on')?.setAttribute('aria-label', 'A moment later');
  root.append(frame, panel);

  /** Puts the frame in the middle of the room the panel leaves, and tells the camera where it is. */
  const apply = (): void => {
    const width = root.clientWidth;
    const height = root.clientHeight;
    const beside = panel.offsetWidth < width;
    const room = { width: beside ? width - panel.offsetWidth : width, height: beside ? height : height - panel.offsetHeight };
    const size = frameIn(view.format, Math.max(40, room.width - 2 * MARGIN), Math.max(40, room.height - 2 * MARGIN));
    frame.style.width = `${size.width}px`;
    frame.style.height = `${size.height}px`;
    frame.style.left = `${(room.width - size.width) / 2}px`;
    frame.style.top = `${(room.height - size.height) / 2}px`;
    shape.textContent = `Format: ${FORMATS[view.format].name}`;
    dials.forEach((d) => d.show());
    deck.photograph(view, { height: size.height / height, shape: size.width / size.height, x: room.width / 2 / width, y: room.height / 2 / height });
  };
  const set = (dial: PhotoDial, value: number): void => {
    view = { ...view, [dial]: within(dial, value) };
    apply();
  };
  const press = { take, exit: panel.querySelector<HTMLButtonElement>('.photo-exit'), car: null } as const;
  const pad = createPhotoPad(deck, {
    turn: (dial, by) => set(dial, dial === 'lens' ? view.lens * Math.exp(by) : view[dial] + by),
    press: (which) => (which === 'car' ? deck.nextCar(1) : press[which]?.click()),
  });

  const keys = (e: KeyboardEvent): void => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const onDial = e.target instanceof HTMLInputElement;
    if (e.code === 'Escape' || e.code === 'KeyP') {
      sound('back');
      exit();
    } else if (e.code === 'Tab' || ((e.code === 'Space' || e.code === 'Enter') && e.target instanceof HTMLButtonElement)) return;
    else if (e.code === 'Space') take.click();
    else if (onDial) return;
    else if (e.code === 'ArrowLeft') deck.wind(-FRAME);
    else if (e.code === 'ArrowRight') deck.wind(FRAME);
    else if (e.code === 'ArrowUp') deck.nextCar(-1);
    else if (e.code === 'ArrowDown') deck.nextCar(1);
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
  window.addEventListener('keydown', keys, true);
  window.addEventListener('resize', apply);
  apply();

  const refresh = (): void => {
    driver.textContent = deck.driver;
    now.textContent = formatTime(deck.time, 2);
    hint.textContent = onPad()
      ? 'Sticks: turn and frame. Triggers: distance. LB, RB: lens. Up, down: blur. Left, right: moment. Stick clicks: tilt. X: format. Y: car. A: take'
      : 'Drag to go round the car, wheel for the distance. Arrows: moment and car. Space: take';
  };
  refresh();

  return {
    refresh,
    pad,
    format: () => {
      sound('accept');
      format();
    },
    close: () => {
      clearTimeout(told);
      window.removeEventListener('keydown', keys, true);
      window.removeEventListener('resize', apply);
      frame.remove();
      panel.remove();
      deck.photograph(null);
    },
  };
};
