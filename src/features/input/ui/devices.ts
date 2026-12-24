import type { SliceContext } from '@/shared';
import { clamp01 } from '@/shared';
import type { Bindings } from '../bindings';
import { CONTROLS, DEFAULT_BINDINGS, parseBindings, rebind } from '../bindings';
import { createRamp } from '../ramp';
import type { Action, Control, PlayerInput } from '../types';
import { ActionPressed } from '../types';

const ACTIONS: readonly Action[] = ['reset', 'camera', 'pause'];

export const createPlayerInput = (ctx: SliceContext): PlayerInput => {
  let bindings: Bindings = DEFAULT_BINDINGS;
  const down = new Set<string>();
  const held = (c: Control): boolean => bindings[c].some((k) => down.has(k));
  let touch: { steer: number; throttle: number; brake: number } | null = null;
  const ramp = createRamp();
  /** What the devices ask for, read once per frame. */
  const target = { steer: 0, throttle: 0, brake: 0, analog: false };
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
    update: () => {
      lookingBack = held('lookBack');
      const pad = readPad();
      const keySteer = (held('right') ? 1 : 0) - (held('left') ? 1 : 0);
      const keyThrottle = held('throttle') ? 1 : 0;
      const keyBrake = held('brake') ? 1 : 0;
      const keysUsed = keySteer !== 0 || keyThrottle !== 0 || keyBrake !== 0;
      const analog = touch ?? pad;
      if (analog && !keysUsed) {
        target.steer = analog.steer;
        target.throttle = analog.throttle;
        target.brake = analog.brake;
        target.analog = true;
        return;
      }
      target.steer = keySteer;
      target.throttle = keyThrottle;
      target.brake = keyBrake;
      target.analog = false;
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
      bindings = DEFAULT_BINDINGS;
    },
  });

  return {
    get steer() {
      return ramp.steer;
    },
    get throttle() {
      return ramp.throttle;
    },
    get brake() {
      return ramp.brake;
    },
    step: (dt) => ramp.step(dt, target, ctx.settings.number('input.steerSpeed')),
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
      bindings = rebind(bindings, control, code);
      ctx.requestSave();
    },
    resetBindings: () => {
      bindings = DEFAULT_BINDINGS;
      ctx.requestSave();
    },
    setTouch: (v) => {
      touch = v;
    },
    press,
  };
};
