import { describe, expect, it } from 'vitest';
import { buildTrack, DRIFT_COURSE } from '@/features/tracks';
import type { Nerve } from './drifting.testkit';
import type { TwinRun } from './twin.testkit';
import { twinRun } from './twin.testkit';
import type { DriftRun } from './types';

const REPORT = process.env['DRIVE_REPORT'] === '1';
const track = buildTrack(DRIFT_COURSE);

/** What the leader and the chaser of a battle were given, or the person on keys and the other. */
const both = ({ session }: TwinRun): readonly [DriftRun, DriftRun] => {
  const lead = session.drift;
  if (!lead?.twin) throw new Error('no battle');
  return [lead, lead.twin.other];
};
const mean = (values: readonly number[]): number => values.reduce((sum, v) => sum + v, 0) / values.length;

describe('a twin battle', () => {
  /** The same skill in front and behind, over a few evenings. */
  const evenings = [0, 0.5, 0.96].map((skill) => {
    const runs = [1, 2, 3, 4].map((seed) => twinRun(track, [skill, skill], seed));
    const lead = mean(runs.map((r) => both(r)[0].points));
    const chase = mean(runs.map((r) => both(r)[1].points));
    const near = mean(runs.flatMap((r) => both(r)[1].laps.map((l) => l.near ?? 0)));
    if (REPORT) console.log('twin', skill, `lead ${lead} chase ${chase} near ${near.toFixed(2)} knocks ${runs.map((r) => `${r.knocks}/${r.worst.toFixed(1)}`).join(' ')}`);
    return { runs, lead, chase, near };
  });

  it('gives a better driver more, in front and behind', () => {
    const [novice, regular, best] = evenings;
    if (!novice || !regular || !best) throw new Error('no evenings');
    for (const role of ['lead', 'chase'] as const) {
      expect(best[role]).toBeGreaterThan(regular[role] + 8);
      expect(regular[role]).toBeGreaterThan(novice[role] + 3);
    }
    expect(best.lead).toBeGreaterThan(78);
    expect(novice.lead).toBeLessThan(55);
  });

  it('is a chase: the second car stays close and hardly touches the first', () => {
    for (const { runs, near } of evenings) {
      expect(near).toBeGreaterThan(0.45);
      expect(mean(runs.map((r) => r.knocks))).toBeLessThan(3);
      for (const r of runs) {
        expect(r.worst).toBeLessThan(4);
        expect(r.session.phase).toBe('finished');
      }
    }
  });

  it('judges the chaser on staying close and the leader on the line', () => {
    const [lead, chase] = both(twinRun(track, [1, 1]));
    expect(lead.twin?.leads).toBe(true);
    expect(chase.twin?.leads).toBe(false);
    expect(lead.laps.map((l) => l.near)).toEqual([null, null]);
    for (const l of chase.laps) expect(l.points).toBe(Math.round((l.near ?? 0) * 50 + l.angle * 30 + l.style * 20));
  });

  it('can be won on keys, against a beginner of the club nearly always and against its best seldom', () => {
    const keys: Nerve = { beat: 24, eyes: 0.5, hands: 4, pace: 5, lazy: 0.08, early: 0.1 };
    const [easy, hard] = [0.05, 0.96].map((skill) => {
      let won = 0;
      const near: number[] = [];
      for (const seed of [1, 2, 3, 4, 5, 6]) {
        const [mine, theirs] = both(twinRun(track, [keys, skill], seed));
        // The session shows the run of whoever sits at the keyboard first.
        const [chasing, first] = both(twinRun(track, [skill, keys], seed + 50));
        if (mine.points + chasing.points > theirs.points + first.points) won++;
        near.push(...chasing.laps.map((l) => l.near ?? 0));
      }
      if (REPORT) console.log('twin on keys against', skill, `won ${won} of 6, near ${mean(near).toFixed(2)}`);
      // A leader who runs away would leave nothing to be judged on.
      expect(mean(near)).toBeGreaterThan(0.35);
      return won;
    });
    expect(easy).toBeGreaterThanOrEqual(5);
    expect(hard).toBeLessThanOrEqual(3);
  });

  it('is the same battle with the same seed', () => {
    const [a, b] = [twinRun(track, [0.4, 0.8], 5), twinRun(track, [0.4, 0.8], 5)].map((r) => both(r).map((d) => d.points));
    expect(a).toEqual(b);
  });

  it('puts whoever got more first', () => {
    const { session } = twinRun(track, [0, 1], 2);
    const [first, second] = session.results();
    const runs = both(twinRun(track, [0, 1], 2));
    expect(runs[first?.index === 0 ? 0 : 1].points).toBeGreaterThanOrEqual(runs[second?.index === 0 ? 0 : 1].points);
  });
});
