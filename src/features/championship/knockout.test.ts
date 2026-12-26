import { describe, expect, it } from 'vitest';
import { createEventBus, FIXED_DT } from '@/shared';
import type { SessionConfig } from '@/features/race';
import { createSession, KnockedOut } from '@/features/race';
import { entry, REPORT, trackFor } from './race.testkit';

const drive = (trackId: string, cars: number, seed: number) => {
  const track = trackFor(trackId);
  const config: SessionConfig = {
    mode: 'quick',
    trackId,
    time: 'noon',
    limit: { kind: 'laps', laps: cars },
    start: 'grid',
    knockout: true,
    difficulty: 'medium',
    seed,
    assists: { steering: 0.5, stability: 0.5 },
    entries: Array.from({ length: cars }, (_, i) => entry(track, 'quadrel', i % 2 ? 'nitro' : 'electric', i)),
  };
  const bus = createEventBus();
  const s = createSession(config, bus, null, track);
  const gone: { index: number; place: number; left: number; laps: number; ahead: number }[] = [];
  bus.on(KnockedOut, ({ index, place, left }) => {
    const running = s.competitors.filter((c) => c.out === null);
    gone.push({ index, place, left, laps: s.competitors[index]?.lap ?? -1, ahead: Math.min(...running.map((c) => c.lap)) });
  });
  for (let i = 0; i < 400 / FIXED_DT && s.phase !== 'finished'; i++) s.step(FIXED_DT);
  return { s, gone };
};

describe('last one out', () => {
  it.each(['foxhole', 'quayside'])('sends off one car a lap at %s, from the second lap on, until one is left', (trackId) => {
    const { s, gone } = drive(trackId, 6, 8);
    const rows = s.results();
    if (REPORT) console.log('knockout', trackId, s.time.toFixed(0), rows.map((r) => `${r.index}:${r.laps}/${r.out ?? '-'}`).join(' '));
    expect(s.phase).toBe('finished');
    expect(gone.map((g) => g.place)).toEqual([6, 5, 4, 3, 2]);
    expect(gone.map((g) => g.left)).toEqual([5, 4, 3, 2, 1]);
    // Everybody still in the race had done the lap on which it went.
    gone.forEach((g, i) => expect([g.laps < i + 2, g.ahead]).toEqual([true, i + 2]));
    expect(rows.map((r) => r.index)).toEqual([rows[0]?.index, ...gone.map((g) => g.index).reverse()]);
    expect(rows.map((r) => r.out)).toEqual([undefined, 6, 5, 4, 3, 2]);
    expect(rows[0]?.laps).toBe(6);
  });

  it('takes the cars off the track', () => {
    const { s, gone } = drive('foxhole', 4, 3);
    const { boxes } = s.track.pit;
    for (const { index } of gone.slice(0, -1)) {
      const { x, z } = s.competitors[index]?.car.position ?? { x: 0, z: 0 };
      const box = boxes[index];
      expect(Math.hypot(x - (box?.x ?? 0), z - (box?.z ?? 0))).toBeLessThan(0.1);
      expect(s.competitors[index]?.car.speed).toBeLessThan(0.05);
    }
  });

  it('is over after two laps when two race', () => {
    const { s } = drive('foxhole', 2, 5);
    expect(s.results().map((r) => [r.place, r.out])).toEqual([[1, undefined], [2, 2]]);
  });
});
