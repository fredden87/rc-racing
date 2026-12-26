import { activePad } from './pad';

/** Arrow keys, Page Up and Down, Escape and the gamepad on menu screens. Tab and Enter are the browser's own. */
export interface MenuInput {
  /** The screen now in front, and what Escape or the B button does there. Null leaves the keys and the pad to the car. */
  attach(root: HTMLElement | null, back: (() => void) | null): void;
  /** Focus the element with this key, or the screen's main button. */
  focus(key?: string): void;
  /** Ignore buttons that are still held, e.g. the throttle button when a race ends. */
  rearm(): void;
  /** Reads the gamepad, once per frame. */
  poll(dt: number): void;
}

/** A file or colour dialog cannot be worked from a gamepad. Tab still reaches them. */
const FOCUSABLE = 'button:not([disabled]), input:not([disabled]):not([type="file"]):not([type="color"]), textarea';
/** Gamepad buttons: A, B, then d-pad up, down, left, right. */
const BUTTONS = [0, 1, 12, 13, 14, 15] as const;
const REPEAT_AFTER = 0.4;
const REPEAT_EVERY = 0.13;
/** Pixels a second with the right stick pushed all the way. */
const SCROLL_SPEED = 1100;

export const createMenuInput = (sound: (kind: 'move' | 'back') => void): MenuInput => {
  let root: HTMLElement | null = null;
  let back: (() => void) | null = null;
  let armed = false;
  let held = -1;
  let wait = 0;
  // Auto-repeat of a key held since before this screen, such as the throttle, is ignored.
  let pressedHere = false;

  const items = (): HTMLElement[] =>
    root ? [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((n) => n.getClientRects().length > 0) : [];

  const move = (step: number): boolean => {
    const list = items();
    if (list.length === 0) return false;
    const at = list.indexOf(document.activeElement as HTMLElement);
    const next = at < 0 ? (step > 0 ? 0 : list.length - 1) : (at + step + list.length) % list.length;
    list[next]?.focus();
    list[next]?.scrollIntoView({ block: 'nearest' });
    sound('move');
    return true;
  };

  /** Moves what there is to read but not to press: the part with the focus in it, or else the first that is too long. */
  const scroll = (pixels: number): boolean => {
    const long = (n: Element): boolean => n.scrollHeight > n.clientHeight + 1;
    const here = document.activeElement?.closest('[data-scroll]');
    const target = here && root?.contains(here) && long(here) ? here : [...(root?.querySelectorAll('[data-scroll]') ?? [])].find(long);
    target?.scrollBy({ top: pixels, behavior: 'instant' });
    return target !== undefined;
  };

  /** Left and right change a focused slider; anywhere else they move. */
  const sideways = (step: number): void => {
    const node = document.activeElement;
    if (node instanceof HTMLInputElement && node.type === 'range' && root?.contains(node)) {
      if (step > 0) node.stepUp();
      else node.stepDown();
      node.dispatchEvent(new Event('input'));
      node.dispatchEvent(new Event('change'));
    } else move(step);
  };

  const goBack = (): boolean => {
    if (!back || !root?.isConnected) return false;
    sound('back');
    back();
    return true;
  };

  window.addEventListener('keydown', (e) => {
    if (!root?.isConnected || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
    if (!e.repeat) pressedHere = true;
    else if (!pressedHere) return;
    const node = e.target;
    const typing = node instanceof HTMLTextAreaElement || (node instanceof HTMLInputElement && (node.type === 'text' || node.type === 'number'));
    if (e.code === 'Escape') {
      if (goBack()) e.preventDefault();
    } else if (typing) return;
    else if (e.code === 'ArrowUp' || e.code === 'ArrowDown') {
      if (move(e.code === 'ArrowDown' ? 1 : -1)) e.preventDefault();
    } else if (e.code === 'PageUp' || e.code === 'PageDown') {
      if (scroll((e.code === 'PageDown' ? 0.8 : -0.8) * root.clientHeight)) e.preventDefault();
    } else if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
      // A slider handles these itself.
      if (node instanceof HTMLInputElement && node.type === 'range') return;
      if (move(e.code === 'ArrowRight' ? 1 : -1)) e.preventDefault();
    }
  });

  const act = (button: number): void => {
    if (button === 0) {
      const node = document.activeElement;
      if (node instanceof HTMLElement && root?.contains(node)) node.click();
      else move(1);
    } else if (button === 1) goBack();
    else if (button === 12) move(-1);
    else if (button === 13) move(1);
    else sideways(button === 15 ? 1 : -1);
  };

  return {
    attach: (node, onBack) => {
      root = node;
      back = onBack;
      armed = false;
      pressedHere = false;
    },
    focus: (key) => {
      const list = items();
      const target =
        (key ? list.find((n) => n.dataset['key'] === key) : undefined) ??
        root?.querySelector<HTMLElement>('[data-main]:not([disabled])') ??
        list[0];
      target?.focus({ preventScroll: key === undefined });
    },
    rearm: () => {
      armed = false;
      pressedHere = false;
    },
    poll: (dt) => {
      if (!root?.isConnected || items().length === 0) {
        armed = false;
        return;
      }
      const pad = activePad();
      if (!pad) return;
      const read = pad.axes[3] ?? 0;
      if (Math.abs(read) > 0.2) scroll(read * SCROLL_SPEED * dt);
      const stick = pad.axes[1] ?? 0;
      const down = BUTTONS.find(
        (b) => (pad.buttons[b]?.value ?? 0) > 0.5 || (b === 12 && stick < -0.6) || (b === 13 && stick > 0.6),
      );
      if (down === undefined) {
        armed = true;
        held = -1;
        return;
      }
      if (!armed) return;
      if (down !== held) {
        held = down;
        wait = REPEAT_AFTER;
        act(down);
        return;
      }
      // Only directions repeat.
      wait -= dt;
      if (down >= 12 && wait <= 0) {
        wait = REPEAT_EVERY;
        act(down);
      }
    },
  };
};
