import type { SliceContext } from '@/shared';
import type { Bindings } from '../bindings';
import { CONTROLS, DEFAULT_BINDINGS, parseBindings, rebind } from '../bindings';
import type { Hands, Pad } from '../mix';
import { createMixer } from '../mix';
import { createRamp } from '../ramp';
import type { Action, Control, Device, PlayerInput } from '../types';
import { ActionPressed } from '../types';
import { activePad, shake, touched } from './pad';

const ACTIONS: readonly Action[] = ['reset', 'camera', 'pause'];

export const createPlayerInput = (ctx: SliceContext): PlayerInput => {
  let bindings: Bindings = DEFAULT_BINDINGS;
  const down = new Set<string>();
  const held = (c: Control): boolean => bindings[c].some((k) => down.has(k));
  let touch: Hands | null = null;
  const ramp = createRamp();
  /** What the devices ask for, read once per frame. */
  const mixer = createMixer();
  let lookingBack = false;
  let padName: string | null = null;
  let device: Device = window.matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
  const padDown = new Map<Action, boolean>();

  ctx.settings.add({ id: 'input.steerSpeed', kind: 'slider', group: 'Controls', label: 'Key and D-pad steering speed', min: 0.4, max: 1.6, step: 0.1, initial: 1 });
  ctx.settings.add({ id: 'input.deadzone', kind: 'slider', group: 'Controls', label: 'Stick deadzone', min: 0, max: 0.3, step: 0.01, initial: 0.08 });

  ctx.settings.add({ id: 'input.rumble', kind: 'slider', group: 'Controls', label: 'Gamepad rumble', min: 0, max: 1, step: 0.05, initial: 0.7 });

  const press = (a: Action): void => ctx.bus.emit(ActionPressed, a);
  const typing = (e: KeyboardEvent): boolean => e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;

  window.addEventListener('keydown', (e) => {
    if (typing(e) || e.metaKey || e.ctrlKey || e.altKey) return;
    if (!e.repeat) for (const a of ACTIONS) if (bindings[a].includes(e.code)) press(a);
    down.add(e.code);
    device = 'keys';
    // Only while driving: menus keep the browser's own scrolling and focus keys.
    if (ctx.nav.current === 'race' && CONTROLS.some((c) => bindings[c].includes(e.code))) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => down.delete(e.code));
  window.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch') device = 'touch';
  });
  window.addEventListener('blur', () => down.clear());

  const readPad = (): Pad | null => {
    const pad = activePad();
    padName = pad ? pad.id : null;
    if (!pad) return null;
    if (touched(pad)) device = 'pad';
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
    return {
      stick: { steer: pad.axes[0] ?? 0, throttle: button(7), brake: button(6) },
      digital: { steer: button(15) - button(14), throttle: button(0), brake: button(4) },
    };
  };

  ctx.systems.add({
    id: 'input',
    order: 0,
    update: () => {
      lookingBack = held('lookBack');
      const keys = {
        steer: (held('right') ? 1 : 0) - (held('left') ? 1 : 0),
        throttle: held('throttle') ? 1 : 0,
        brake: held('brake') ? 1 : 0,
      };
      mixer.read(keys, readPad(), touch, ctx.settings.number('input.deadzone'));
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
    step: (dt) => ramp.step(dt, mixer.target, ctx.settings.number('input.steerSpeed')),
    get lookingBack() {
      return lookingBack;
    },
    get bindings() {
      return bindings;
    },
    get device() {
      return device;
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
    rumble: (strong, weak) => {
      if (device === 'pad') shake(strong * ctx.settings.number('input.rumble'), weak * ctx.settings.number('input.rumble'));
      else shake(0, 0);
    },
  };
};
