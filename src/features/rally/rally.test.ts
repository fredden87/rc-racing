import { describe, expect, it } from 'vitest';
import { createEventBus, FIXED_DT } from '@/shared';
import { carById, defaultSetup } from '@/features/cars';
import type { EntryConfig } from '@/features/race';
import { bestTire, createSession } from '@/features/race';
import { buildTrack, trackById, TRACKS, weathersOf } from '@/features/tracks';
import { createRallyBook } from './book';
import type { Note } from './notes';
import { createReader, paceNotes } from './notes';
import { bookStage, createTimekeeper, nextStage, openRally, othersOf, placeIn, RALLIES, stageConfig, standings } from './rally';

const REPORT = process.env['DRIVE_REPORT'] === '1';
const player = (tire: EntryConfig['setup']['tire']): EntryConfig => ({
  name: 'You', driver: 'player', carId: 'skitter', power: 'electric', setup: { ...defaultSetup(carById('skitter')), tire }, skill: 0.6, look: { livery: carById('skitter').liveries[0]?.id ?? '', custom: null, number: 7 },
});

describe('pace notes', () => {
  it('call every bend of every track once, on the side it goes', () => {
    for (const def of TRACKS) {
      const track = buildTrack(def);
      const notes = paceNotes(track);
      if (REPORT) console.log(def.id, notes.map((n) => `${n.at.toFixed(0)} ${n.linked ? '+' : ''}${n.text}`).join(' | '));
      const bends = notes.filter((n) => n.kind === 'bend');
      const right = bends.filter((n) => n.side < 0).length;
      if (def.anticlockwise) {
        // The oval has its two ends and nothing else, and both go left.
        expect(bends).toHaveLength(2);
        expect(right).toBe(0);
      } else {
        expect(bends.length).toBeGreaterThan(4);
        expect(bends.length).toBeLessThan(16);
        // The others run clockwise.
        expect(right).toBeGreaterThan(bends.length - right);
      }
      expect(notes.filter((n) => n.kind === 'jump')).toHaveLength(track.jumps.length);
      for (const n of notes) {
        expect(n.text).not.toBe('');
        expect(n.at).toBeGreaterThanOrEqual(0);
        expect(n.at).toBeLessThan(track.center.length);
        if (n.kind === 'bend') expect(n.text).toContain(n.side > 0 ? 'left' : 'right');
      }
    }
  });

  it('are read in time, each once, and never past the end of the stage', () => {
    const note = (at: number, text: string, linked = false): Note => ({ kind: 'bend', at, length: 4, side: 1, grade: 3, long: false, tightens: false, linked, text });
    const reader = createReader([note(20, 'left three'), note(26, 'left five', true), note(60, 'left one')], 100, 2);
    const heard: [number, string][] = [];
    for (let run = 0; run < 200; run += 0.05) {
      const text = reader.read(run, 6);
      if (text) heard.push([run, text]);
    }
    expect(heard.map(([, t]) => t)).toEqual(['left three, into left five', 'left one', 'left three, into left five', 'left one']);
    expect(heard[0]?.[0]).toBeLessThan(20 - 6);
    expect(heard[1]?.[0]).toBeGreaterThan(26);
    expect(reader.ahead(0, 2).map((n) => n.at)).toEqual([20, 26]);
    // Through most of the first bend, the next one moves up.
    expect(reader.ahead(23.5, 2).map((n) => n.at)).toEqual([26, 60]);
    expect(reader.ahead(170, 2)).toHaveLength(0);
  });
});

describe('a rally', () => {
  it('only goes where the weather and the light it wants can be had', () => {
    for (const { stages, purse } of RALLIES) {
      expect(new Set(stages.map((s) => s.name)).size).toBe(stages.length);
      expect(purse[0]).toBeGreaterThan(purse[1]);
      for (const s of stages) {
        expect(trackById(s.trackId).times).toContain(s.time);
        expect(weathersOf(trackById(s.trackId))).toContain(s.weather);
      }
    }
  });

  it.each(RALLIES.map((r) => [r.name, r] as const))('%s is driven by everybody, stage by stage, and won on the sum of the times', (_, def) => {
    let rally = openRally(def, 11);
    while (nextStage(rally)) {
      const s = nextStage(rally);
      const track = trackById(s?.trackId ?? '');
      const config = stageConfig(rally, { ...player(bestTire(track, s?.weather)), driver: 'ai' }, { steering: 0.5, stability: 0.5 });
      if (!config) throw new Error('no stage');
      const built = buildTrack(track);
      const own = createSession(config, createEventBus(), null, built);
      while (own.phase !== 'finished') own.step(FIXED_DT);
      const others = othersOf(rally, { ...config, entries: [{ ...player('pin') }] });
      const keeper = createTimekeeper(others, built);
      keeper.work(240 * 20);
      // The first of them is on the way, and has left times behind.
      expect(keeper.split(1)?.time).toBeGreaterThan(0);
      const times = keeper.times();
      expect(times).toHaveLength(others.length);
      const time = own.results()[0]?.time ?? 0;
      if (REPORT) console.log(def.name, s?.name, time.toFixed(1), '|', times.map((t) => `${t.name} ${t.time.toFixed(1)}`).join(', '));
      for (const t of times) {
        expect(t.time).toBeGreaterThan(20);
        expect(t.time).toBeLessThan(140);
      }
      rally = bookStage(rally, [...times, { name: 'You', isPlayer: true, time }]);
    }
    const order = standings(rally);
    expect(order).toHaveLength(6);
    order.slice(1).forEach((o, i) => expect(o.total).toBeGreaterThanOrEqual(order[i]?.total ?? 0));
    expect(order.reduce((sum, o) => sum + o.wins, 0)).toBe(def.stages.length);
    expect(placeIn(rally)).toBeGreaterThan(0);
    if (REPORT) console.log(order.map((o) => `${o.name} ${o.total.toFixed(1)}`).join(', '));
  });
});

describe('the book', () => {
  it('keeps the best place and the best time, and survives being saved', () => {
    const book = createRallyBook();
    expect(book.note('dew', { place: 2, total: 150 })).toBe(true);
    expect(book.note('dew', { place: 1, total: 152 })).toBe(false);
    const copy = createRallyBook();
    copy.load(JSON.parse(JSON.stringify(book.dump())));
    expect(copy.best('dew')).toEqual({ place: 1, total: 150 });
    expect(copy.best('coast')).toBeNull();
    expect(() => copy.load({ dew: { place: 0, total: 3 } })).toThrow();
    expect(copy.best('dew')).toEqual({ place: 1, total: 150 });
  });
});
