import { describe, expect, it } from 'vitest';
import type { CrawlFault } from '@/features/race';
import { CRAWL_POINTS } from '@/features/race';
import { crawlVerdict } from './crawl-screen';

const go = (...kinds: CrawlFault['kind'][]): { points: number; faults: CrawlFault[] } => {
  const faults = kinds.map((kind, at) => ({ kind, points: CRAWL_POINTS[kind], at }));
  return { faults, points: faults.reduce((sum, f) => sum + f.points, 0) };
};

describe('what is said after a go on the rocks', () => {
  it('speaks of what cost the most, not of what came last', () => {
    expect(crawlVerdict(go('marker', 'reverse', 'reverse'), true, 4)).toContain('posts');
    expect(crawlVerdict(go('reverse', 'rollover'), true, 4)).toContain('Over it went');
    expect(crawlVerdict(go('boundary', 'reverse'), true, 5)).toContain('way round');
    expect(crawlVerdict(go('hand', 'hand', 'marker'), true, 5)).toContain('helping hand');
    expect(crawlVerdict(go('reverse'), true, 3)).toContain('reversing');
  });

  it('praises a clean go and the best of the club, and only somebody who got home', () => {
    expect(crawlVerdict(go(), true, 1)).toContain('Not a single point');
    expect(crawlVerdict(go('reverse'), true, 1)).toContain('Nobody in the club');
    expect(crawlVerdict(go('unreached'), false, 1)).toContain('clock');
  });
});
