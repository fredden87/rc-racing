let last = -1;

/** Any button, trigger or the steering stick is being used. */
export const touched = (p: Gamepad): boolean => p.buttons.some((b) => b.value > 0.3) || p.axes.some((a, i) => i < 2 && Math.abs(a) > 0.4);

/** The gamepad in the player's hands: of several connected, the one touched last. Some systems list devices nobody holds. */
export const activePad = (): Gamepad | null => {
  const pads = (navigator.getGamepads?.() ?? []).filter((p) => p?.connected === true);
  const pad = pads.find((p) => p?.index === last);
  const used = pad && touched(pad) ? pad : (pads.find((p) => p && touched(p)) ?? pad ?? pads[0] ?? null);
  last = used?.index ?? -1;
  return used;
};

/** Two drivers: with one gamepad the guest takes it, as the owner knows the keys. With more, the first is the owner's. */
export const seatPads = (): { readonly player: Gamepad | null; readonly guest: Gamepad | null } => {
  const pads = (navigator.getGamepads?.() ?? []).filter((p) => p?.connected === true);
  const [first = null, second = null] = pads;
  return second ? { player: first, guest: second } : { player: null, guest: first };
};

/** Longer than the gap between two calls, so the motors do not stutter; short enough to stop by itself. */
const PULSE = 120;
const EVERY = 50;

/** Runs a pad's motors at given strengths for a moment. Browsers and pads without motors ignore it. */
export const createShaker = () => {
  let since = 0;
  let shaking = false;
  return (pad: Gamepad | null, strong: number, weak: number): void => {
    const on = strong > 0.02 || weak > 0.02;
    if (!on && !shaking) return;
    const now = performance.now();
    if (on && now - since < EVERY) return;
    since = now;
    shaking = on;
    const motors = (pad as { vibrationActuator?: GamepadHapticActuator | null } | null)?.vibrationActuator;
    // Refused while the page is in the background: nothing to do about it.
    motors?.playEffect('dual-rumble', { duration: on ? PULSE : 1, strongMagnitude: Math.min(1, strong), weakMagnitude: Math.min(1, weak) }).catch(() => undefined);
  };
};
