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
