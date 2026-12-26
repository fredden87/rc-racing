import { describe, expect, it } from 'vitest';
import { entry, race, REPORT, run, trackFor } from './race.testkit';

// What drivers get wrong when others are around.

describe('drivers in company', () => {
  /** Six races, as three are a matter of luck: one set of them lost 4% of the laps, 24 races 11%. Laps that lost over a second on the driver's usual one, as a share, and calls for a marshal, over a few races. */
  const troubles = () => {
    const track = trackFor('foxhole');
    let laps = 0;
    let lost = 0;
    let marshals = 0;
    for (const seed of [31, 62, 93, 131, 162, 193]) {
      const s = race(track, Array.from({ length: 6 }, (_, i) => entry(track, 'skitter', i % 2 ? 'nitro' : 'electric', i)), { kind: 'time', seconds: 180 }, 'easy', seed);
      run(s, 260);
      for (const c of s.competitors) {
        const flying = c.lapTimes.slice(1);
        const usual = [...flying].sort((a, b) => a - b)[flying.length >> 1] ?? 0;
        laps += flying.length;
        lost += flying.filter((t) => t > usual + 1).length;
        marshals += c.resets;
      }
    }
    if (REPORT) console.log('lost laps', lost, 'of', laps, 'marshals', marshals);
    return { share: lost / laps, marshals };
  };

  it('throw a lap away now and then, and keep the marshals busy without being hopeless', () => {
    const easy = troubles();
    // Before drivers had lapses not one lap in fifty was lost, and marshals stood idle.
    expect(easy.share).toBeGreaterThan(0.05);
    expect(easy.share).toBeLessThan(0.3);
    expect(easy.marshals).toBeGreaterThan(0);
    expect(easy.marshals).toBeLessThan(36);
  }, 60_000);
});
