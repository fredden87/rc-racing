import type { SliceContext } from '@/shared';
import type { Bindings } from '../bindings';
import { CONTROLS, DEFAULT_BINDINGS, GUEST_KEYS, parseBindings, rebind, withoutGuest } from '../bindings';
import type { Positions, Pad } from '../mix';
import { createMixer } from '../mix';
import { createRamp } from '../ramp';
import type { Action, Control, Device, Hands, PlayerInput } from '../types';
import { ActionPressed, GuestReset } from '../types';
import { activePad, createShaker, seatPads, touched } from './pad';

const ACTIONS: readonly Action[] = ['reset', 'camera', 'pause'];
const GUEST_CODES: readonly string[] = Object.values(GUEST_KEYS);

const button = (pad: Gamepad, i: number): number => pad.buttons[i]?.value ?? 0;
const positions = (pad: Gamepad): Pad => ({
  stick: { steer: pad.axes[0] ?? 0, throttle: button(pad, 7), brake: button(pad, 6) },
  digital: { steer: button(pad, 15) - button(pad, 14), throttle: button(pad, 0), brake: button(pad, 4) },
});

/** Buttons that act once per press, on one pad. */
const createEdges = () => {
  const down = new Map<number, boolean>();
  return (pad: Gamepad | null, i: number, act: () => void): void => {
    const on = pad !== null && button(pad, i) > 0.5;
    if (on && !down.get(i)) act();
    down.set(i, on);
  };
};

export const createPlayerInput = (ctx: SliceContext): PlayerInput => {
  let bindings: Bindings = DEFAULT_BINDINGS;
  let shared = false;
  /** The bindings that count now: with two drivers without the guest's keys. */
  let keys: Bindings = bindings;
  const changed = (): void => {
    keys = shared ? withoutGuest(bindings) : bindings;
  };
  const down = new Set<string>();
  const held = (c: Control): boolean => keys[c].some((k) => down.has(k));
  let touch: Positions | null = null;
  let padName: string | null = null;

  ctx.settings.add({ id: 'input.steerSpeed', kind: 'slider', group: 'Controls', label: 'Key and D-pad steering speed', min: 0.4, max: 1.6, step: 0.1, initial: 1 });
  ctx.settings.add({ id: 'input.deadzone', kind: 'slider', group: 'Controls', label: 'Stick deadzone', min: 0, max: 0.3, step: 0.01, initial: 0.08 });

  ctx.settings.add({ id: 'input.rumble', kind: 'slider', group: 'Controls', label: 'Gamepad rumble', min: 0, max: 1, step: 0.05, initial: 0.7 });

  /** One driver's hands: what the devices ask for, read once per frame, and the ramps behind it. */
  const createHands = (device: Device, resetKey: () => string) => {
    const ramp = createRamp();
    const mixer = createMixer();
    const shake = createShaker();
    const edge = createEdges();
    const state = { device, pad: null as Gamepad | null, lookingBack: false };
    const hands: Hands = {
      get steer() {
        return ramp.steer;
      },
      get throttle() {
        return ramp.throttle;
      },
      get brake() {
        return ramp.brake;
      },
      get onOff() {
        return !mixer.target.directPedals;
      },
      step: (dt) => ramp.step(dt, mixer.target, ctx.settings.number('input.steerSpeed')),
      get lookingBack() {
        return state.lookingBack;
      },
      get device() {
        return state.device;
      },
      get resetKey() {
        return resetKey();
      },
      rumble: (strong, weak) => {
        const amount = state.device === 'pad' ? ctx.settings.number('input.rumble') : 0;
        shake(state.pad, strong * amount, weak * amount);
      },
    };
    const read = (typed: Positions, back: boolean, pad: Gamepad | null, glass: Positions | null, reset: () => void): void => {
      state.pad = pad;
      if (pad && touched(pad)) state.device = 'pad';
      // Unplugged, or in the other driver's hands now.
      else if (!pad && state.device === 'pad') state.device = 'keys';
      state.lookingBack = back || (pad !== null && button(pad, 1) > 0.5);
      edge(pad, 3, reset);
      edge(pad, 2, () => press('camera'));
      edge(pad, 9, () => press('pause'));
      mixer.read(typed, pad && positions(pad), glass, ctx.settings.number('input.deadzone'));
    };
    return { hands, state, read };
  };

  const press = (a: Action): void => ctx.bus.emit(ActionPressed, a);
  const own = createHands(window.matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys', () => keys.reset[0] ?? 'KeyR');
  const guest = createHands('keys', () => GUEST_KEYS.reset);
  const typing = (e: KeyboardEvent): boolean => e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;

  window.addEventListener('keydown', (e) => {
    if (typing(e) || e.metaKey || e.ctrlKey || e.altKey) return;
    const theirs = shared && GUEST_CODES.includes(e.code);
    if (!e.repeat) {
      if (theirs && e.code === GUEST_KEYS.reset) ctx.bus.emit(GuestReset, null);
      for (const a of ACTIONS) if (keys[a].includes(e.code)) press(a);
    }
    down.add(e.code);
    (theirs ? guest : own).state.device = 'keys';
    // Only while driving: menus keep the browser's own scrolling and focus keys.
    if (ctx.nav.current === 'race' && (theirs || CONTROLS.some((c) => keys[c].includes(e.code)))) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => down.delete(e.code));
  window.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch') own.state.device = 'touch';
  });
  window.addEventListener('blur', () => down.clear());

  const axes = (right: boolean, left: boolean, throttle: boolean, brake: boolean): Positions => ({
    steer: (right ? 1 : 0) - (left ? 1 : 0),
    throttle: throttle ? 1 : 0,
    brake: brake ? 1 : 0,
  });
  const IDLE = axes(false, false, false, false);

  ctx.systems.add({
    id: 'input',
    order: 0,
    update: () => {
      const any = activePad();
      padName = any?.id ?? null;
      const pads = shared ? seatPads() : { player: any, guest: null };
      own.read(axes(held('right'), held('left'), held('throttle'), held('brake')), held('lookBack'), pads.player, touch, () => press('reset'));
      const { right, left, throttle, brake, lookBack } = GUEST_KEYS;
      const typed = shared ? axes(down.has(right), down.has(left), down.has(throttle), down.has(brake)) : IDLE;
      guest.read(typed, shared && down.has(lookBack), pads.guest, null, () => ctx.bus.emit(GuestReset, null));
    },
  });

  const rebound = (next: Bindings): void => {
    bindings = next;
    changed();
  };
  ctx.saves.add({
    id: 'input',
    version: 1,
    dump: () => bindings,
    load: (data) => rebound(parseBindings(data)),
    reset: () => rebound(DEFAULT_BINDINGS),
  });

  return {
    own: own.hands,
    guest: guest.hands,
    share: (on) => {
      shared = on;
      changed();
    },
    get bindings() {
      return bindings;
    },
    get gamepadName() {
      return padName;
    },
    bind: (control, code) => {
      rebound(rebind(bindings, control, code));
      ctx.requestSave();
    },
    resetBindings: () => {
      rebound(DEFAULT_BINDINGS);
      ctx.requestSave();
    },
    setTouch: (v) => {
      touch = v;
    },
    press,
  };
};
