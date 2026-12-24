import type { Control } from './types';

export type Bindings = Readonly<Record<Control, readonly string[]>>;

export const DEFAULT_BINDINGS: Bindings = {
  throttle: ['KeyW', 'ArrowUp'],
  brake: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  reset: ['KeyR'],
  camera: ['KeyC'],
  lookBack: ['KeyB'],
  pause: ['Escape', 'KeyP'],
};
export const CONTROLS = Object.keys(DEFAULT_BINDINGS) as Control[];

/**
 * Puts a key first on a control and takes it from any other. A control that would be left without a
 * key gets the one that was replaced, so every control always works and no key does two things.
 */
export const rebind = (bindings: Bindings, control: Control, code: string): Bindings => {
  const replaced = bindings[control][0];
  if (replaced === undefined || replaced === code) return bindings;
  const next: Record<Control, readonly string[]> = { ...bindings };
  for (const c of CONTROLS) {
    const left = bindings[c].filter((k) => k !== code);
    next[c] = left.length > 0 ? left : [replaced];
  }
  next[control] = [code, ...bindings[control].slice(1).filter((k) => k !== code)];
  return next;
};

/** Reads saved bindings. Damaged, empty or doubly used entries are repaired with keys nobody else has. */
export const parseBindings = (data: unknown): Bindings => {
  if (typeof data !== 'object' || data === null) throw new Error('bindings must be an object');
  const source = data as Record<string, unknown>;
  const used = new Set<string>();
  const next: Record<Control, readonly string[]> = { ...DEFAULT_BINDINGS };
  const bare: Control[] = [];
  for (const c of CONTROLS) {
    const v = source[c];
    const keys = Array.isArray(v) ? v.filter((k): k is string => typeof k === 'string' && k.length < 32 && !used.has(k)) : [];
    if (keys.length === 0) bare.push(c);
    for (const k of keys) used.add(k);
    next[c] = keys;
  }
  const spare = [...bare, ...CONTROLS].flatMap((c) => DEFAULT_BINDINGS[c]);
  for (const c of bare) {
    const key = [...DEFAULT_BINDINGS[c], ...spare].find((k) => !used.has(k));
    // More controls than free keys cannot happen with one key each, but never leave one dead.
    if (key === undefined) return DEFAULT_BINDINGS;
    used.add(key);
    next[c] = [key];
  }
  return next;
};
