import { describe, expect, it } from 'vitest';
import type { LapLog, ResultRow } from '@/features/race';
import { raceStory } from './story';

const NAMES = ['You', 'Juno Park', 'Priya Dass', 'Teo Marsh'];
const row = (place: number, index: number, time: number | null, over: Partial<ResultRow> = {}): ResultRow => ({
  index, name: NAMES[index] ?? '', isPlayer: index === 0, place, time, laps: 5, bestLap: 20, stops: 0, penalty: 0, lapLog: [], ...over,
});
const laps = (note: LapLog['note'], time: number): LapLog[] => [23, 20, 20, time, 20].map((t, i) => ({ time: t, note: i === 3 ? note : 'clean' }));

describe('the race in one sentence', () => {
  it('tells by how much a race was won', () => {
    expect(raceStory([row(1, 0, 101.2), row(2, 1, 103)])).toBe('1.8 s ahead of Juno Park.');
    expect(raceStory([row(1, 0, 101.2), row(2, 1, 101.24)])).toBe('A photo finish: 0.040 s ahead of Juno Park.');
    expect(raceStory([row(1, 0, 101.2), row(2, 1, 99, { laps: 4 })])).toBe('Juno Park was a lap down in second.');
  });

  it('names the one thing that cost the place, and only if it did', () => {
    const lost = (time: number, over: Partial<ResultRow>): string | null => raceStory([row(1, 1, 100), row(2, 2, 104), row(3, 0, time, over)]);
    expect(lost(106, { lapLog: laps('marshal', 26) })).toBe('2.0 s behind Priya Dass. Lap 4, waiting for a marshal, cost you 6.0 s, and with it the place.');
    expect(lost(106, { lapLog: laps('clean', 21) })).toBe('2.0 s behind Priya Dass.');
    expect(lost(104.1, { lapLog: laps('clean', 20) })).toBe('A photo finish: 0.100 s behind Priya Dass.');
    expect(lost(109, { penalty: 10 })).toBe('Without the 10 s penalty you were 1st.');
    expect(lost(119, { penalty: 10 })).toBe('15.0 s behind Priya Dass.');
    expect(lost(90, { laps: 3 })).toBe('Priya Dass was 2 laps further.');
  });

  it('is silent when there is nobody to compare with, or no flag', () => {
    expect(raceStory([row(1, 0, 100)])).toBeNull();
    expect(raceStory([row(1, 1, 100), row(2, 0, null)])).toBeNull();
    expect(raceStory([row(1, 1, 100)])).toBeNull();
  });
});
