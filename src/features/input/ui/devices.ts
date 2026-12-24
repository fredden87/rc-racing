import type { SliceContext } from '@/shared';
import { clamp, clamp01, lerp } from '@/shared';
import type { Action, Control, PlayerInput } from '../types';
import { ActionPressed } from '../types';

type Bindings = Record<Control, readonly string[]>;

const DEFAULTS: Bindings = {
  throttle: ['KeyW', 'ArrowUp'],
  brake: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  reset: ['KeyR'],
  camera: ['KeyC'],
  lookBack: ['KeyB'],
  pause: ['Escape', 'KeyP'],
};
const CONTROLS = Object.keys(DEFAULTS) as Control[];
const ACTIONS: readonly Action[] = ['reset', 'camera', 'pause'];

const parseBindings = (data: unknown): Bindings => {
  if (typeof data !== 'object' || data === null) throw new Error('bindings must be an object');
  const source = data as Record<string, unknown>;
  const out = { ...DEFAULTS };
  for (const c of CONTROLS) {
    const v = source[c];
    if (Array.isArray(v) && v.length > 0 && v.every((k) => typeof k === 'string' && k.length < 32)) out[c] = v as string[];
  }
  return out;
};

export const createPlayerInput = (ctx: SliceContext): PlayerInput => {
  let bindings: Bindings = { ...DEFAULTS };
  const down = new Set<string>();
  const held = (c: Control): boolean => bindings[c].some((k) => down.has(k));
  let touch: { steer: number; throttle: number; brake: number } | null = null;
  let steer = 0;
  let throttle = 0;
  let brake = 0;
  let lookingBack = false;
  let padName: string | null = null;
  const padDown = new Map<Action, boolean>();

  ctx.settings.add({ id: 'input.steerSpeed', kind: 'slider', group: 'Controls', label: 'Key steering speed', min: 0.4, max: 1.6, step: 0.1, initial: 1 });
  ctx.settings.add({ id: 'input.deadzone', kind: 'slider', group: 'Controls', label: 'Stick deadzone', min: 0, max: 0.3, step: 0.01, initial: 0.08 });

  const press = (a: Action): void => ctx.bus.emit(ActionPressed, a);
  const typing = (e: KeyboardEvent): boolean => e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;

  window.addEventListener('keydown', (e) => {
    if (typing(e) || e.metaKey || e.ctrlKey || e.altKey) return;
    if (!e.repeat) for (const a of ACTIONS) if (bindings[a].includes(e.code)) press(a);
    down.add(e.code);
    // Only while driving: menus keep the browser's own scrolling and focus keys.
    if (ctx.nav.current === 'race' && CONTROLS.some((c) => bindings[c].includes(e.code))) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => down.delete(e.code));
  window.addEventListener('blur', () => down.clear());

  const readPad = (): { steer: number; throttle: number; brake: number } | null => {
    const pad = navigator.getGamepads?.().find((p) => p?.connected) ?? null;
    padName = pad ? pad.id : null;
    if (!pad) return null;
    const dead = ctx.settings.number('input.deadzone');
    const raw = pad.axes[0] ?? 0;
    const mag = clamp01((Math.abs(raw) - dead) / (1 - dead));
    const button = (i: number): number => pad.buttons[i]?.value ?? 0;
    const edge = (a: Action, i: number): void => {
      const on = button(i) > 0.5;
      if (on && !padDown.get(a)) press(a);
      padDown.set(a, on);
    };
    edge('reset', 3);
    edge('camera', 2);
    edge('pause', 9);
    lookingBack = lookingBack || button(1) > 0.5;
    const dpad = button(15) - button(14);
    return { steer: dpad !== 0 ? dpad : Math.sign(raw) * mag ** 1.4, throttle: Math.max(button(7), button(0)), brake: Math.max(button(6), button(4)) };
  };

  ctx.systems.add({
    id: 'input',
    order: 0,
    update: (dt) => {
      lookingBack = held('lookBack');
      const pad = readPad();
      const keySteer = (held('right') ? 1 : 0) - (held('left') ? 1 : 0);
      const keyThrottle = held('throttle') ? 1 : 0;
      const keyBrake = held('brake') ? 1 : 0;
      const keysUsed = keySteer !== 0 || keyThrottle !== 0 || keyBrake !== 0;
      const analog = touch ?? pad;
      if (analog && !keysUsed) {
        steer = clamp(analog.steer, -1, 1);
        throttle = clamp01(analog.throttle);
        brake = clamp01(analog.brake);
        return;
      }
      // Keys ramp like a thumb on a wheel: quick to add lock, quicker to let go.
      const rate = (keySteer === 0 ? 11 : Math.sign(keySteer) !== Math.sign(steer) && steer !== 0 ? 13 : 6.5) * ctx.settings.number('input.steerSpeed');
      steer += clamp(keySteer - steer, -rate * dt, rate * dt);
      throttle = lerp(throttle, keyThrottle, 1 - Math.exp(-(keyThrottle > throttle ? 16 : 30) * dt));
      brake = lerp(brake, keyBrake, 1 - Math.exp(-22 * dt));
    },
  });

  ctx.saves.add({
    id: 'input',
    version: 1,
    dump: () => bindings,
    load: (data) => {
      bindings = parseBindings(data);
    },
    reset: () => {
      bindings = { ...DEFAULTS };
    },
  });

  return {
    get steer() {
      return steer;
    },
    get throttle() {
      return throttle;
    },
    get brake() {
      return brake;
    },
    get lookingBack() {
      return lookingBack;
    },
    get bindings() {
      return bindings;
    },
    get gamepadName() {
      return padName;
    },
    bind: (control, code) => {
      const next = { ...bindings };
      for (const c of CONTROLS) next[c] = next[c].filter((k) => k !== code);
      next[control] = [code, ...next[control].slice(1)];
      // A control that lost its only key gets its default back unless that is the key just taken.
      for (const c of CONTROLS) if (next[c].length === 0) next[c] = DEFAULTS[c].filter((k) => k !== code);
      bindings = next;
      ctx.requestSave();
    },
    resetBindings: () => {
      bindings = { ...DEFAULTS };
      ctx.requestSave();
    },
    setTouch: (v) => {
      touch = v;
    },
    press,
  };
};
