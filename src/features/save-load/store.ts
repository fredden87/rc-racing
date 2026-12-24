import type { SaveSection, SettingValue, Settings } from '@/shared';
import type { SaveFile } from './types';

/** The part of the browser's Storage the save file needs. Every call may throw. */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const SAVE_KEY = 'tenths.save';
/** Where unreadable or newer save text is kept before anything overwrites it. */
export const BACKUP_KEY = 'tenths.save.backup';
export const BACKUP_KEYS: readonly string[] = [BACKUP_KEY, `${BACKUP_KEY}-2`, `${BACKUP_KEY}-3`];
export const SAVE_FORMAT = 'tenths-save';
export const SAVE_VERSION = 1;

const NOT_A_SAVE = 'This is not a Tenths save file.';
const TOO_NEW = 'This save comes from a newer version of Tenths.';
const DAMAGED = 'Part of this save is damaged, so nothing was changed.';

interface StoredSection {
  readonly v: number;
  readonly data: unknown;
}

interface Envelope {
  readonly format: typeof SAVE_FORMAT;
  readonly version: number;
  readonly settings: Readonly<Record<string, unknown>>;
  readonly sections: Readonly<Record<string, unknown>>;
}

type Parsed = { readonly envelope: Envelope } | { readonly error: typeof NOT_A_SAVE | typeof TOO_NEW };

export interface SaveStoreOptions {
  /** Null when the browser offers no storage at all. */
  readonly storage: StorageLike | null;
  /** The live list of registered sections, in registration order. */
  readonly sections: readonly SaveSection[];
  readonly settings: Settings;
}

export interface SaveStore extends SaveFile {
  /** Reads storage into the sections and settings. Never throws. */
  load(): void;
  /** Writes the current state now. False when nothing was stored. */
  write(): boolean;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

const parse = (text: string): Parsed => {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { error: NOT_A_SAVE };
  }
  if (!isRecord(data) || data['format'] !== SAVE_FORMAT) return { error: NOT_A_SAVE };
  const version = data['version'];
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) return { error: NOT_A_SAVE };
  if (version > SAVE_VERSION) return { error: TOO_NEW };
  const sections = data['sections'];
  if (!isRecord(sections)) return { error: NOT_A_SAVE };
  const settings = data['settings'];
  return { envelope: { format: SAVE_FORMAT, version, sections, settings: isRecord(settings) ? settings : {} } };
};

/** Runs the stored data through the section's migrations and hands it over. Throws to reject. */
const applySection = (section: SaveSection, stored: unknown): void => {
  if (!isRecord(stored)) throw new Error(`${section.id}: not a section`);
  const { v } = stored as Partial<StoredSection>;
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 1) throw new Error(`${section.id}: no version`);
  if (v > section.version) throw new Error(`${section.id}: from a newer version`);
  let data: unknown = stored['data'];
  for (let from = v; from < section.version; from++) {
    if (!section.migrate) throw new Error(`${section.id}: no migration from version ${from}`);
    data = section.migrate(data, from);
  }
  section.load(data);
};

/** One versioned JSON envelope with every section and setting. Knows nothing about the browser. */
export const createSaveStore = ({ storage, sections, settings }: SaveStoreOptions): SaveStore => {
  /** Entries nobody here claims, such as a section from another build. They are written back untouched. */
  let carried: Record<string, unknown> = {};
  let carriedSettings: Record<string, unknown> = {};
  /** Set when unreadable text could not be backed up: it must not be overwritten. */
  let locked = false;
  let healthy = false;

  if (storage) {
    try {
      storage.setItem(`${SAVE_KEY}.probe`, '1');
      storage.removeItem(`${SAVE_KEY}.probe`);
      healthy = true;
    } catch {
      healthy = false;
    }
  }

  const read = (key: string): string | null => {
    try {
      return storage?.getItem(key) ?? null;
    } catch {
      return null;
    }
  };

  /** Keeps the oldest rejected texts: the first one is usually the one worth recovering. */
  const backup = (text: string): void => {
    const slot = BACKUP_KEYS.find((k) => {
      const held = read(k);
      return held === null || held === text;
    });
    try {
      storage?.setItem(slot ?? (BACKUP_KEYS[BACKUP_KEYS.length - 1] as string), text);
    } catch {
      locked = true;
    }
  };

  const envelope = (): Envelope => {
    const out: Record<string, unknown> = { ...carried };
    for (const s of sections) {
      try {
        out[s.id] = { v: s.version, data: s.dump() } satisfies StoredSection;
      } catch (error) {
        console.warn(`could not save ${s.id}`, error);
      }
    }
    const values: Record<string, SettingValue | unknown> = { ...carriedSettings, ...settings.dump() };
    return { format: SAVE_FORMAT, version: SAVE_VERSION, settings: values, sections: out };
  };

  const resetAll = (): void => {
    for (const s of sections) s.reset();
    for (const item of settings.items) settings.set(item.id, item.initial);
  };

  /** Loads an envelope over a fresh state. Returns the sections that rejected their data. */
  const apply = (from: Envelope): string[] => {
    const known = new Set(sections.map((s) => s.id));
    carried = Object.fromEntries(Object.entries(from.sections).filter(([id]) => !known.has(id)));
    const ids = new Set(settings.items.map((i) => i.id));
    carriedSettings = Object.fromEntries(Object.entries(from.settings).filter(([id]) => !ids.has(id)));
    settings.load(from.settings);
    const rejected: string[] = [];
    for (const s of sections) {
      const stored = from.sections[s.id];
      if (stored === undefined) continue;
      try {
        applySection(s, stored);
      } catch (error) {
        console.warn(`saved ${s.id} was rejected`, error);
        s.reset();
        rejected.push(s.id);
      }
    }
    return rejected;
  };

  const write = (): boolean => {
    if (!storage || locked) return false;
    try {
      storage.setItem(SAVE_KEY, JSON.stringify(envelope()));
      healthy = true;
    } catch {
      healthy = false;
    }
    return healthy;
  };

  return {
    get persistent() {
      return storage !== null && healthy && !locked;
    },
    load: () => {
      const text = read(SAVE_KEY);
      if (text === null) return;
      const parsed = parse(text);
      if ('error' in parsed) {
        backup(text);
        return;
      }
      if (apply(parsed.envelope).length > 0) backup(text);
    },
    write,
    exportJson: () => JSON.stringify(envelope(), null, 2),
    importJson: (text) => {
      const parsed = parse(text.trim());
      if ('error' in parsed) return parsed.error;
      // A copy, so that loading cannot change what we would restore.
      const before = JSON.parse(JSON.stringify(envelope())) as Envelope;
      resetAll();
      if (apply(parsed.envelope).length > 0) {
        resetAll();
        apply(before);
        return DAMAGED;
      }
      // The player chose this file over whatever storage could not be read.
      locked = false;
      write();
      return null;
    },
    wipe: () => {
      for (const key of [SAVE_KEY, ...BACKUP_KEYS]) {
        try {
          storage?.removeItem(key);
        } catch {
          healthy = false;
        }
      }
      locked = false;
      carried = {};
      carriedSettings = {};
      resetAll();
      write();
    },
  };
};
