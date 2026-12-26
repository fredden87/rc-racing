import { clamp, el } from '@/shared';
import type { Action, PlayerInput } from '@/features/input';

export interface TouchControls {
  readonly node: HTMLElement;
  /** Lifts every finger: for pauses and screen changes. */
  release(): void;
}

type Zone = 'brake' | 'throttle';
/** How far the thumb has to go for full lock, as a share of the pad's width. */
const REACH = 0.34;

/** Left thumb steers on a pad, right thumb works throttle and brake, as on a pistol transmitter laid flat. */
export const createTouchControls = (input: PlayerInput): TouchControls => {
  const knob = el('span', { class: 'hud-knob' });
  const pad = el('div', { class: 'hud-steer', attrs: { 'aria-label': 'Steering' } }, knob);
  const brakeZone = el('div', { text: 'Brake' });
  const throttleZone = el('div', { text: 'Gas' });
  const drive = el('div', { class: 'hud-drive' }, brakeZone, throttleZone);

  let steerId: number | null = null;
  let steer = 0;
  let padMiddle = 0;
  let padReach = 1;
  let split = 0;
  const fingers = new Map<number, Zone>();

  const push = (): void => {
    let throttle = 0;
    let brake = 0;
    for (const zone of fingers.values()) {
      if (zone === 'throttle') throttle = 1;
      else brake = 1;
    }
    brakeZone.classList.toggle('is-on', brake > 0);
    throttleZone.classList.toggle('is-on', throttle > 0);
    knob.style.transform = `translateX(${steer * REACH * pad.offsetWidth}px)`;
    // With no finger down the keys and the gamepad take over again.
    input.setTouch(steerId === null && fingers.size === 0 ? null : { steer, throttle, brake });
  };

  const turn = (e: PointerEvent): void => {
    steer = clamp((e.clientX - padMiddle) / padReach, -1, 1);
    push();
  };
  const liftSteer = (e: PointerEvent): void => {
    if (e.pointerId !== steerId) return;
    steerId = null;
    steer = 0;
    push();
  };
  pad.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const box = pad.getBoundingClientRect();
    padMiddle = box.left + box.width / 2;
    padReach = box.width * REACH;
    steerId = e.pointerId;
    pad.setPointerCapture(e.pointerId);
    turn(e);
  });
  pad.addEventListener('pointermove', (e) => {
    if (e.pointerId === steerId) turn(e);
  });

  // The thumb may roll from brake to gas without lifting.
  const press = (e: PointerEvent): void => {
    const zone: Zone = e.clientX < split ? 'brake' : 'throttle';
    if (fingers.get(e.pointerId) === zone) return;
    fingers.set(e.pointerId, zone);
    push();
  };
  const liftDrive = (e: PointerEvent): void => {
    if (fingers.delete(e.pointerId)) push();
  };
  drive.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const box = drive.getBoundingClientRect();
    split = box.left + box.width / 2;
    drive.setPointerCapture(e.pointerId);
    press(e);
  });
  drive.addEventListener('pointermove', (e) => {
    if (fingers.has(e.pointerId)) press(e);
  });

  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    pad.addEventListener(type, liftSteer);
    drive.addEventListener(type, liftDrive);
  }

  const key = (cls: string, label: string, action: Action): HTMLButtonElement => {
    const button = el('button', { class: `hud-key ${cls}`, text: label, type: 'button' });
    // Fingers: act on touch down, which also works while other fingers are down. Keyboards: click.
    button.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      input.press(action);
    });
    button.addEventListener('click', (e) => {
      if (e.detail === 0) input.press(action);
    });
    return button;
  };

  const node = el(
    'div',
    { class: 'hud-touch-ui' },
    pad,
    drive,
    key('hud-marshal', 'Marshal', 'reset'),
    key('hud-cam', 'Cam', 'camera'),
    key('hud-pause', 'Pause', 'pause'),
  );
  node.addEventListener('contextmenu', (e) => e.preventDefault());

  return {
    node,
    release: () => {
      if (steerId === null && fingers.size === 0) return;
      steerId = null;
      steer = 0;
      fingers.clear();
      push();
    },
  };
};
