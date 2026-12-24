import { describe, expect, it } from 'vitest';
import type { SaveSection } from '@/shared';
import { createSettings } from '@/shared';
import type { StorageLike } from './store';
import { BACKUP_KEY, createSaveStore, SAVE_FORMAT, SAVE_KEY } from './store';

const memory = (initial: Record<string, string> = {}): StorageLike & { readonly data: Map<string, string> } => {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
};

/** A section holding one number. */
const counter = (id: string, version = 1, migrate?: SaveSection['migrate']) => {
  const state = { n: 0 };
  const section: SaveSection = {
    id,
    version,
    ...(migrate ? { migrate } : {}),
    dump: () => ({ n: state.n }),
    load: (data) => {
      const n = (data as { n?: unknown }).n;
      if (typeof n !== 'number') throw new Error('no number');
      state.n = n;
    },
    reset: () => {
      state.n = 0;
    },
  };
  return { state, section };
};

const settings = () => {
  const s = createSettings();
  s.add({ id: 'a.on', kind: 'toggle', group: 'Interface', label: 'On', initial: false });
  s.add({ id: 'a.level', kind: 'slider', group: 'Audio', label: 'Level', min: 0, max: 1, step: 0.1, initial: 0.5 });
  return s;
};

const envelope = (sections: Record<string, unknown>, values: Record<string, unknown> = {}, version = 1): string =>
  JSON.stringify({ format: SAVE_FORMAT, version, settings: values, sections });

describe('save store', () => {
  it('round-trips sections and settings through storage', () => {
    const storage = memory();
    const a = counter('a');
    const s1 = settings();
    const first = createSaveStore({ storage, sections: [a.section], settings: s1 });
    a.state.n = 7;
    s1.set('a.on', true);
    s1.set('a.level', 0.8);
    expect(first.write()).toBe(true);

    const b = counter('a');
    const s2 = settings();
    createSaveStore({ storage, sections: [b.section], settings: s2 }).load();
    expect(b.state.n).toBe(7);
    expect(s2.toggle('a.on')).toBe(true);
    expect(s2.number('a.level')).toBe(0.8);
  });

  it('does not undo what another tab saved in the meantime', () => {
    const storage = memory();
    const tab = () => {
      const credits = counter('credits');
      const ghosts = counter('ghosts');
      const values = settings();
      const store = createSaveStore({ storage, sections: [credits.section, ghosts.section], settings: values });
      store.load();
      return { credits, ghosts, values, store };
    };
    const a = tab();
    const b = tab();
    a.credits.state.n = 500;
    a.values.set('a.on', true);
    a.store.write();
    // The other tab only turns the volume down and sets a ghost.
    b.values.set('a.level', 0.2);
    b.ghosts.state.n = 3;
    b.store.write();
    const c = tab();
    expect([c.credits.state.n, c.ghosts.state.n, c.values.toggle('a.on'), c.values.number('a.level')]).toEqual([500, 3, true, 0.2]);
    expect(b.credits.state.n).toBe(500);
    // Told by the browser, the first tab follows, and earning more adds to the shared total.
    a.store.sync();
    expect([a.ghosts.state.n, a.values.number('a.level')]).toEqual([3, 0.2]);
    a.credits.state.n += 100;
    a.store.write();
    b.store.sync();
    expect(b.credits.state.n).toBe(600);
  });

  it('lets an import or a wipe replace everything, in every tab', () => {
    const storage = memory();
    const a = counter('a');
    const b = counter('a');
    const first = createSaveStore({ storage, sections: [a.section], settings: settings() });
    const second = createSaveStore({ storage, sections: [b.section], settings: settings() });
    first.load();
    second.load();
    a.state.n = 9;
    first.write();
    second.sync();
    expect(second.importJson(envelope({ a: { v: 1, data: { n: 2 } } }))).toBeNull();
    first.sync();
    expect(a.state.n).toBe(2);
    first.wipe();
    second.write();
    expect(b.state.n).toBe(0);
  });

  it('runs the migration chain one version at a time', () => {
    const seen: number[] = [];
    const c = counter('a', 3, (data, from) => {
      seen.push(from);
      return { n: (data as { n: number }).n * 10 };
    });
    const storage = memory({ [SAVE_KEY]: envelope({ a: { v: 1, data: { n: 4 } } }) });
    createSaveStore({ storage, sections: [c.section], settings: settings() }).load();
    expect(seen).toEqual([1, 2]);
    expect(c.state.n).toBe(400);
  });

  it('keeps unreadable text in the backup and starts fresh', () => {
    const storage = memory({ [SAVE_KEY]: '{not json' });
    const a = counter('a');
    const store = createSaveStore({ storage, sections: [a.section], settings: settings() });
    expect(() => store.load()).not.toThrow();
    expect(a.state.n).toBe(0);
    store.write();
    expect(storage.data.get(BACKUP_KEY)).toBe('{not json');
  });

  it('rejects one damaged section without losing the others', () => {
    const text = envelope({ a: { v: 1, data: { n: 'x' } }, b: { v: 1, data: { n: 5 } }, ghost: { v: 9, data: 1 } });
    const storage = memory({ [SAVE_KEY]: text });
    const a = counter('a');
    const b = counter('b');
    const store = createSaveStore({ storage, sections: [a.section, b.section], settings: settings() });
    store.load();
    expect(a.state.n).toBe(0);
    expect(b.state.n).toBe(5);
    expect(storage.data.get(BACKUP_KEY)).toBe(text);
    store.write();
    // A section nobody here knows survives the rewrite.
    expect(JSON.parse(storage.data.get(SAVE_KEY) ?? '{}').sections.ghost).toEqual({ v: 9, data: 1 });
  });

  it('never destroys a save from a newer version', () => {
    const newer = envelope({ a: { v: 1, data: { n: 3 } } }, {}, 2);
    const storage = memory({ [SAVE_KEY]: newer });
    const a = counter('a');
    const store = createSaveStore({ storage, sections: [a.section], settings: settings() });
    store.load();
    store.write();
    expect(a.state.n).toBe(0);
    expect(storage.data.get(BACKUP_KEY)).toBe(newer);
    expect(store.importJson(newer)).toMatch(/newer/);
  });

  it('does not overwrite text it could not back up', () => {
    const storage = memory({ [SAVE_KEY]: 'precious' });
    const full: StorageLike = {
      getItem: storage.getItem,
      removeItem: storage.removeItem,
      setItem: (k, v) => {
        if (k !== `${SAVE_KEY}.probe`) throw new Error('quota');
        storage.setItem(k, v);
      },
    };
    const store = createSaveStore({ storage: full, sections: [counter('a').section], settings: settings() });
    store.load();
    expect(store.write()).toBe(false);
    expect(store.persistent).toBe(false);
    expect(storage.data.get(SAVE_KEY)).toBe('precious');
  });

  it('works with no storage and with storage that throws', () => {
    const throws = (): never => {
      throw new Error('denied');
    };
    for (const storage of [null, { getItem: throws, setItem: throws, removeItem: throws }]) {
      const a = counter('a');
      const store = createSaveStore({ storage, sections: [a.section], settings: settings() });
      expect(() => {
        store.load();
        a.state.n = 2;
        store.write();
        store.wipe();
      }).not.toThrow();
      expect(store.persistent).toBe(false);
      expect(store.exportJson()).toContain(SAVE_FORMAT);
    }
  });

  it('imports an exported file, or changes nothing at all', () => {
    const a = counter('a');
    const b = counter('b');
    const s = settings();
    const store = createSaveStore({ storage: memory(), sections: [a.section, b.section], settings: s });
    a.state.n = 1;
    b.state.n = 2;
    s.set('a.on', true);
    const file = store.exportJson();
    a.state.n = 9;
    s.set('a.on', false);
    expect(store.importJson(file)).toBeNull();
    expect(a.state.n).toBe(1);
    expect(s.toggle('a.on')).toBe(true);

    expect(store.importJson('hello')).toMatch(/not a Tenths save/);
    expect(store.importJson(envelope({ a: { v: 1, data: { n: 50 } }, b: { v: 1, data: {} } }))).toMatch(/damaged/);
    expect([a.state.n, b.state.n]).toEqual([1, 2]);
    expect(s.toggle('a.on')).toBe(true);
  });

  it('wipes back to a fresh game', () => {
    const storage = memory({ [BACKUP_KEY]: 'old' });
    const a = counter('a');
    const s = settings();
    const store = createSaveStore({ storage, sections: [a.section], settings: s });
    a.state.n = 4;
    s.set('a.level', 1);
    store.write();
    store.wipe();
    expect(a.state.n).toBe(0);
    expect(s.number('a.level')).toBe(0.5);
    expect(storage.data.has(BACKUP_KEY)).toBe(false);
    expect(JSON.parse(storage.data.get(SAVE_KEY) ?? '{}').sections.a.data.n).toBe(0);
  });
});
