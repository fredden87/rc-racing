import type { EventBus } from './events';
import { defineEvent } from './events';

/** A typed key under which one slice offers an object to others. */
export interface ServiceKey<T> {
  readonly id: string;
  readonly __service?: T;
}
export const defineService = <T>(id: string): ServiceKey<T> => ({ id });

export interface Services {
  provide<T>(key: ServiceKey<T>, value: T): void;
  get<T>(key: ServiceKey<T>): T;
}

/** An ordered list slices add to. Items are unique by id. */
export interface Registry<T extends { readonly id: string }> {
  add(item: T): void;
  get(id: string): T | undefined;
  readonly items: readonly T[];
}

/** Runs once per rendered frame, in `order`, whether or not a race is running. */
export interface FrameSystem {
  readonly id: string;
  readonly order: number;
  update(frameDt: number): void;
}

/** A full-window DOM screen. `mount` fills `root` and returns its cleanup. */
export interface Screen {
  readonly id: string;
  mount(root: HTMLElement, params: Readonly<Record<string, string>>): () => void;
}

export type SettingValue = boolean | number | string;
interface SettingBase<V extends SettingValue> {
  /** For example 'camera.motionBlur'. */
  readonly id: string;
  readonly label: string;
  readonly group: 'Driving' | 'Graphics' | 'Audio' | 'Controls' | 'Interface';
  readonly hint?: string;
  readonly initial: V;
}
export interface ToggleSetting extends SettingBase<boolean> {
  readonly kind: 'toggle';
}
export interface SliderSetting extends SettingBase<number> {
  readonly kind: 'slider';
  readonly min: number;
  readonly max: number;
  readonly step: number;
}
export interface ChoiceSetting extends SettingBase<string> {
  readonly kind: 'choice';
  readonly options: readonly { readonly value: string; readonly label: string }[];
}
/** A few words of the player's own. */
export interface TextSetting extends SettingBase<string> {
  readonly kind: 'text';
  readonly most: number;
  /** Shown while it is empty. */
  readonly blank: string;
}
export type Setting = ToggleSetting | SliderSetting | ChoiceSetting | TextSetting;

export interface Settings {
  readonly items: readonly Setting[];
  add(setting: Setting): void;
  toggle(id: string): boolean;
  number(id: string): number;
  choice(id: string): string;
  text(id: string): string;
  set(id: string, value: SettingValue): void;
  onChange(handler: (id: string) => void): () => void;
  /** Every current value, for saving. */
  dump(): Record<string, SettingValue>;
  /** Applies saved values. Unknown ids and invalid values are ignored. */
  load(values: Readonly<Record<string, unknown>>): void;
}

/** One slice's part of the save file. */
export interface SaveSection {
  readonly id: string;
  readonly version: number;
  /** The JSON-safe state to store now. */
  dump(): unknown;
  /** Restores stored data. Must validate it: throw to reject, and the section keeps its defaults. */
  load(data: unknown): void;
  /** Turns data of an older version into the next version. */
  migrate?(data: unknown, fromVersion: number): unknown;
  reset(): void;
}

export interface Navigator {
  readonly current: string;
  go(screenId: string, params?: Readonly<Record<string, string>>): void;
}

export interface SliceContext {
  readonly bus: EventBus;
  readonly services: Services;
  readonly systems: Registry<FrameSystem>;
  readonly screens: Registry<Screen>;
  readonly settings: Settings;
  readonly saves: Registry<SaveSection>;
  readonly nav: Navigator;
  /** Ask the save slice to write soon. */
  requestSave(): void;
}

export interface Slice {
  readonly id: string;
  register(ctx: SliceContext): void;
}

export const createRegistry = <T extends { readonly id: string }>(): Registry<T> => {
  const items: T[] = [];
  return {
    items,
    add: (item) => {
      if (items.some((i) => i.id === item.id)) throw new Error(`duplicate registration: ${item.id}`);
      items.push(item);
    },
    get: (id) => items.find((i) => i.id === id),
  };
};

export const createServices = (): Services => {
  const map = new Map<string, unknown>();
  return {
    provide: (key, value) => {
      if (map.has(key.id)) throw new Error(`duplicate service: ${key.id}`);
      map.set(key.id, value);
    },
    get: <T>(key: ServiceKey<T>): T => {
      if (!map.has(key.id)) throw new Error(`service not provided: ${key.id}`);
      return map.get(key.id) as T;
    },
  };
};

/** One line without spaces to spare or signs that cannot be seen, cut to a length. */
export const tidyText = (text: string, most: number): string => [...text.replace(/[\s\p{C}]+/gu, ' ').trim()].slice(0, most).join('').trim();

const isValid = (s: Setting, v: unknown): v is SettingValue => {
  if (s.kind === 'toggle') return typeof v === 'boolean';
  if (s.kind === 'slider') return typeof v === 'number' && v >= s.min && v <= s.max;
  if (s.kind === 'text') return typeof v === 'string' && v === tidyText(v, s.most);
  return typeof v === 'string' && s.options.some((o) => o.value === v);
};

export const createSettings = (): Settings => {
  const items: Setting[] = [];
  const values = new Map<string, SettingValue>();
  const handlers = new Set<(id: string) => void>();
  const read = (id: string): SettingValue => {
    const v = values.get(id);
    if (v === undefined) throw new Error(`unknown setting: ${id}`);
    return v;
  };
  const set = (id: string, value: SettingValue): void => {
    const s = items.find((i) => i.id === id);
    if (!s || !isValid(s, value)) throw new Error(`invalid value for setting ${id}`);
    if (values.get(id) === value) return;
    values.set(id, value);
    for (const h of [...handlers]) h(id);
  };
  return {
    items,
    add: (s) => {
      if (values.has(s.id)) throw new Error(`duplicate setting: ${s.id}`);
      items.push(s);
      values.set(s.id, s.initial);
    },
    toggle: (id) => read(id) === true,
    number: (id) => Number(read(id)),
    choice: (id) => String(read(id)),
    text: (id) => String(read(id)),
    set,
    onChange: (h) => {
      handlers.add(h);
      return () => handlers.delete(h);
    },
    dump: () => Object.fromEntries(values),
    load: (saved) => {
      for (const s of items) {
        const v = saved[s.id];
        if (isValid(s, v)) set(s.id, v);
      }
    },
  };
};

/** Sent by `ctx.requestSave()`. The save slice listens and writes shortly after. */
export const SaveRequested = defineEvent<null>('save.requested');
