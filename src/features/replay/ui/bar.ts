import { addStyles, clamp, el, formatTime } from '@/shared';
import type { MomentKind } from '../moments';
import type { BarButton } from '../pad';
import type { CameraChoice, ReplayDeck } from '../types';
import { SEEK } from '../types';

const NAMES: Readonly<Record<CameraChoice, string>> = {
  auto: 'Auto',
  stand: "Drivers' stand",
  trackside: 'Trackside',
  post: 'Marshal post',
  flyby: 'Jump',
  orbit: 'Orbit',
  onboard: 'On board',
  free: 'Free',
};

const MOMENTS: Readonly<Record<MomentKind, string>> = { jump: 'Big air', overtake: 'Pass', contact: 'Contact' };

/** Radians per pixel dragged, and how much a wheel click moves in or out. */
const TURN = 0.006;
const WHEEL = 0.0012;

const CSS = `
.replay-view { position: absolute; inset: 0; cursor: grab; touch-action: none; }
.replay-view:active { cursor: grabbing; }
.replay-hint { color: var(--muted); }
.replay-letter[hidden] { display: none; }
.replay-letter { position: absolute; left: 0; right: 0; background: #07090a; }
.replay-top { top: 0; height: max(7cqh, 44px); display: flex; align-items: center; gap: 18px; padding: 0 24px; text-transform: uppercase; letter-spacing: 0.12em; }
.replay-tag { display: flex; align-items: center; gap: 8px; font-weight: 700; }
.replay-tag::before { content: ''; width: 10px; height: 10px; background: var(--signal); }
.replay-driver { font-weight: 600; }
.replay-cam { margin-left: auto; }
.replay-slow { color: var(--signal); visibility: hidden; }
.replay-slow.on { visibility: visible; }
.replay-bottom { bottom: 0; min-height: max(9cqh, 68px); display: flex; align-items: center; justify-content: center; padding: 8px 24px; }
.replay-bar { display: flex; align-items: center; gap: 10px; width: min(1240px, 100%); padding: 8px 12px; background: var(--ink-2); border-top: 2px solid var(--signal); }
.replay-bar button { font: inherit; font-weight: 600; text-transform: uppercase; letter-spacing: 0.08em; white-space: nowrap; color: var(--paper); background: transparent; border: 1px solid var(--line); border-radius: 2px; padding: 6px 12px; cursor: pointer; }
.replay-bar button:hover, .replay-bar button:focus-visible { border-color: var(--signal); outline: none; }
.replay-play { min-width: 82px; }
.replay-speed { min-width: 62px; }
.replay-camera { min-width: 176px; }
.replay-clock { font-variant-numeric: tabular-nums; min-width: 58px; text-align: center; }
.replay-track { position: relative; flex: 1; min-width: 80px; height: 30px; }
.replay-scrub { position: absolute; left: 0; bottom: 0; width: 100%; height: 16px; margin: 0; accent-color: var(--signal); cursor: pointer; }
.replay-bar .replay-mark { position: absolute; top: 0; width: 12px; height: 14px; margin-left: -6px; padding: 0; border: 0; }
.replay-mark::before { content: ''; position: absolute; left: 4px; top: 2px; width: 4px; height: 10px; background: var(--paper); }
.replay-mark.jump::before { background: var(--muted); }
.replay-mark.overtake::before { background: var(--signal); }
.replay-mark:hover::before, .replay-mark:focus-visible::before { outline: 2px solid var(--paper); }
.replay-car { min-width: 150px; }
.replay-moment { color: var(--signal); }
@container ui (max-width: 1300px) {
  .replay-bar { flex-wrap: wrap; justify-content: space-between; }
  .replay-track { flex: 1 1 100%; order: -1; }
}
@container ui (max-width: 1100px) {
  .replay-bar { gap: 8px; }
  .replay-bar button { padding: 6px 9px; letter-spacing: 0.05em; }
  .replay-bar .replay-car { min-width: 124px; }
  .replay-bar .replay-camera { min-width: 150px; }
}
@container ui (max-width: 720px) {
  .replay-top { gap: 10px; padding: 0 12px; letter-spacing: 0.06em; }
  .replay-bottom { padding: 8px 12px; }
  .replay-bar .replay-car { min-width: 0; }
  .replay-bar .replay-camera { min-width: 0; }
  .replay-hint, .replay-slow:not(.on) { display: none; }
}
@container ui (max-height: 480px) {
  .replay-top { height: 30px; font-size: 12px; }
  .replay-bottom { min-height: 0; padding: 2px 8px; }
  .replay-bar { gap: 4px 5px; padding: 3px 8px; font-size: 12px; }
  .replay-bar button { padding: 4px 6px; letter-spacing: 0.02em; }
  .replay-track { height: 24px; }
  .replay-play, .replay-speed, .replay-clock, .replay-bar .replay-car, .replay-bar .replay-camera { min-width: 0; }
}
`;

const clock = (seconds: number): string => formatTime(seconds, 1);

export interface ReplayBar {
  refresh(): void;
  /** Presses a button of the bar, for the gamepad. */
  press(button: BarButton): void;
  /** Makes way for the photographer, and comes back. */
  hide(on: boolean): void;
  dispose(): void;
}

export const createReplayBar = (root: HTMLElement, deck: ReplayDeck, exit: () => void, photograph: () => void, sound: (kind: 'accept' | 'back') => void, onPad: () => boolean): ReplayBar => {
  addStyles('replay', CSS);
  let dragging = false;
  let hidden = false;
  const driver = el('span', { class: 'replay-driver' });
  const happening = el('span', { class: 'replay-moment' });
  const slow = el('span', { class: 'replay-slow', text: 'Slow motion' });
  const cam = el('span', { class: 'replay-cam' });
  // Buttons give up focus after a click, so the space bar keeps meaning play and pause.
  const button = (cls: string, text: string, press: () => void): HTMLButtonElement => {
    const b = el('button', { class: cls, text, type: 'button' });
    b.addEventListener('click', () => {
      sound(cls === 'replay-exit' ? 'back' : 'accept');
      press();
      b.blur();
      refresh();
    });
    return b;
  };
  const play = button('replay-play', 'Pause', () => deck.toggle());
  const speed = button('replay-speed', '1x', () => deck.cycleSpeed());
  const camera = button('replay-camera', 'Camera: Auto', () => deck.nextCamera());
  const car = button('replay-car', 'Car: Auto', () => deck.nextCar(1));
  const moment = button('replay-next', 'Next moment', () => deck.nextMoment());
  const back = button('replay-exit', 'Exit', exit);
  const now = el('span', { class: 'replay-clock' });
  const total = el('span', { class: 'replay-clock', text: clock(deck.duration) });
  const scrub = el('input', { class: 'replay-scrub', type: 'range', attrs: { min: '0', max: String(deck.duration), step: '0.05', 'aria-label': 'Replay position' } });
  scrub.value = '0';
  scrub.addEventListener('input', () => deck.seek(Number(scrub.value)));
  scrub.addEventListener('pointerdown', () => (dragging = true));
  /** Marks over the time bar; the thumb of the bar keeps half its width away from both ends. */
  const track = el('div', { class: 'replay-track' }, scrub);
  let marked: unknown = null;
  const mark = (): void => {
    if (marked === deck.highlights) return;
    marked = deck.highlights;
    moment.disabled = deck.highlights.length === 0;
    for (const old of [...track.querySelectorAll('.replay-mark')]) old.remove();
    for (const h of deck.highlights) {
      const said = `${MOMENTS[h.kind]}: ${h.driver}, ${clock(h.time)}`;
      const b = button(`replay-mark ${h.kind}`, '', () => deck.seek(Math.max(0, h.time - 1.5)));
      b.title = said;
      b.setAttribute('aria-label', said);
      b.style.left = `calc(8px + (100% - 16px) * ${(h.time / Math.max(0.1, deck.duration)).toFixed(4)})`;
      track.append(b);
    }
  };
  const release = (): void => {
    dragging = false;
  };
  window.addEventListener('pointerup', release);

  const photo = button('replay-photo', 'Photo', photograph);
  const hint = el('span', { class: 'replay-hint' });
  const buttons: Readonly<Record<BarButton, HTMLButtonElement>> = { play, speed, photo, exit: back, moment, car };

  // The picture itself: drag to turn the camera, wheel or two fingers to go in and out.
  const view = el('div', { class: 'replay-view' });
  const fingers = new Map<number, { x: number; y: number }>();
  const span = (): number => {
    const [a, b] = [...fingers.values()];
    return a && b ? Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)) : 0;
  };
  view.addEventListener('pointerdown', (e) => {
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    view.setPointerCapture(e.pointerId);
  });
  view.addEventListener('pointermove', (e) => {
    const was = fingers.get(e.pointerId);
    if (!was) return;
    const before = span();
    const dx = e.clientX - was.x;
    const dy = e.clientY - was.y;
    was.x = e.clientX;
    was.y = e.clientY;
    if (before > 0) deck.look(0, 0, before / span());
    else if (dx !== 0 || dy !== 0) deck.look(-dx * TURN, dy * TURN, 1);
  });
  const lift = (e: PointerEvent): void => void fingers.delete(e.pointerId);
  view.addEventListener('pointerup', lift);
  view.addEventListener('pointercancel', lift);
  view.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      deck.look(0, 0, Math.exp(clamp(e.deltaY, -200, 200) * WHEEL));
    },
    { passive: false },
  );

  const bars = [
    el('div', { class: 'replay-letter replay-top' }, el('span', { class: 'replay-tag', text: 'Replay' }), driver, happening, slow, cam, hint),
    el('div', { class: 'replay-letter replay-bottom' }, el('div', { class: 'replay-bar' }, play, now, track, total, moment, speed, car, camera, photo, back)),
  ];
  root.append(view, ...bars);

  const set = (node: HTMLElement, text: string): void => {
    if (node.textContent !== text) node.textContent = text;
  };
  const refresh = (): void => {
    set(driver, deck.driver);
    set(cam, deck.cameraLabel);
    mark();
    set(happening, deck.happening ? MOMENTS[deck.happening.kind] : '');
    set(car, `Car: ${deck.watched ?? 'Auto'}`);
    set(play, deck.playing ? 'Pause' : 'Play');
    set(speed, `${deck.speed}x`);
    set(camera, `Camera: ${NAMES[deck.camera]}`);
    set(now, clock(deck.time));
    set(hint, onPad() ? 'Right stick: look. LB: next moment. Up, down: car. RB: speed. Y: photo' : deck.camera === 'free' ? '' : 'Drag to look round');
    slow.classList.toggle('on', deck.slow && deck.playing);
    if (!dragging) scrub.value = String(deck.time);
  };

  const keys = (e: KeyboardEvent): void => {
    if (hidden || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.code === 'Escape' || e.code === 'KeyP') exit();
    else if (e.code === 'Space') deck.toggle();
    else if (e.code === 'KeyC' || e.code === 'KeyN') deck.nextCamera();
    else if (e.code === 'KeyM') deck.nextMoment();
    else if (e.code === 'ArrowUp') deck.nextCar(-1);
    else if (e.code === 'ArrowDown') deck.nextCar(1);
    else if (e.code === 'ArrowLeft') deck.seek(deck.time - SEEK);
    else if (e.code === 'ArrowRight') deck.seek(deck.time + SEEK);
    else return;
    // Capture phase: the driving controls must not see these while the replay is up.
    e.preventDefault();
    e.stopPropagation();
  };
  window.addEventListener('keydown', keys, true);
  refresh();

  return {
    refresh,
    press: (which) => buttons[which].click(),
    hide: (on) => {
      hidden = on;
      bars.forEach((b) => (b.hidden = on));
    },
    dispose: () => {
      window.removeEventListener('keydown', keys, true);
      window.removeEventListener('pointerup', release);
    },
  };
};
