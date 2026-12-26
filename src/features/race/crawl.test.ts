import { describe, expect, it } from 'vitest';
import { createEventBus, FIXED_DT } from '@/shared';
import { CRAWLER, defaultSetup } from '@/features/cars';
import type { CrawlFault, PlayerControl, Session, SessionConfig } from '@/features/race';
import { covers, CrawlJudged, createCrawlSession } from '@/features/race';
import type { Track } from '@/features/tracks';
import { BOULDERS, buildTrack, trackById } from '@/features/tracks';
import type { Pilot, Spot } from './crawling.testkit';
import { createPilot, createTypist } from './crawling.testkit';
import { createWalk } from './walk';

const SECONDS = 300;
const configOf = (trackId: string): SessionConfig => ({
  mode: 'crawl', trackId, time: 'noon', limit: { kind: 'time', seconds: SECONDS }, start: 'grid', difficulty: 'easy', seed: 1, assists: { steering: 0, stability: 0 },
  entries: [{ name: 'You', driver: 'player', carId: CRAWLER.id, power: 'electric', setup: defaultSetup(CRAWLER), skill: 0, look: { livery: CRAWLER.liveries[0]?.id ?? '', custom: null, number: 7 } }],
});
const REPORT = process.env['DRIVE_REPORT'] === '1';
const tracks = new Map<string, Track>();
const trackOf = (id: string): Track => {
  const t = tracks.get(id) ?? buildTrack(trackById(id));
  tracks.set(id, t);
  return t;
};
const go = (id: string, control: (s: () => Session) => PlayerControl, watch?: (s: Session) => void): { session: Session; heard: CrawlFault[] } => {
  const bus = createEventBus();
  const heard: CrawlFault[] = [];
  bus.on(CrawlJudged, (e) => heard.push(e.fault));
  const session: Session = createCrawlSession(configOf(id), bus, control(() => session), trackOf(id));
  for (let t = 0; t < SECONDS + 20 && session.phase !== 'finished'; t += FIXED_DT) {
    session.step(FIXED_DT);
    watch?.(session);
  }
  return { session, heard };
};
/** The way of somebody who does not look at the rocks: straight from post to post. */
const straight = (track: Track): Spot[] => {
  const { route = [], gates = [] } = track.course ?? {};
  const last = gates.at(-1);
  const stops: Spot[] = [...route.slice(0, 1), ...gates, ...(last ? [{ x: last.x + Math.sin(last.yaw) * 0.2, z: last.z + Math.cos(last.yaw) * 0.2 }] : [])];
  return stops.flatMap((a, i) => {
    const b = stops[i + 1];
    if (!b) return [a];
    const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.12);
    return Array.from({ length: n }, (_, k) => ({ x: a.x + ((b.x - a.x) * k) / n, z: a.z + ((b.z - a.z) * k) / n }));
  });
};
const piloted = (id: string, throttle: number, way: readonly Spot[] = trackOf(id).course?.route ?? []): PlayerControl => {
  const pilot: Pilot = createPilot(way, throttle);
  return (car) => pilot.drive(car);
};

describe('a go among the boulders', () => {
  it('ends at the last gate, without a point for somebody who has read the rocks', () => {
    for (const { id, name } of BOULDERS) {
      const scores = [0.4, 0.5, 0.6].map((throttle) => {
        const { session, heard } = go(id, () => piloted(id, throttle));
        const run = session.crawl;
        if (REPORT) console.log(name.padEnd(12), run?.points, 'points', session.time.toFixed(0), 's', run?.faults.map((f) => f.kind).join(' '));
        expect(session.player?.finished).toBe(true);
        expect(run?.cleared).toHaveLength(run?.gates ?? 0);
        expect(heard).toEqual(run?.faults);
        expect(run?.points).toBe(heard.reduce((sum, f) => sum + f.points, 0));
        return run?.points ?? 99;
      });
      expect(Math.min(...scores)).toBe(0);
    }
  });

  it('costs whoever drives straight at the next gate more on every harder course', () => {
    const costs = BOULDERS.map(({ id, name }) => {
      const runs = [0.4, 0.5, 0.6].map((throttle) => go(id, () => piloted(id, throttle, straight(trackOf(id)))).session.crawl?.points ?? 0);
      if (REPORT) console.log(name.padEnd(12), 'straight on:', runs.join(' '));
      return runs.reduce((a, b) => a + b, 0) / runs.length;
    });
    expect(costs[0]).toBeGreaterThanOrEqual(10);
    costs.slice(1).forEach((c, i) => expect(c).toBeGreaterThan(costs[i] ?? 0));
  });

  it('lets somebody on a keyboard walk, who would run into the posts at full speed', () => {
    const beats = [26, 30, 34, 38];
    const mean = (id: string, walking: boolean): number =>
      beats.reduce((sum, beat) => sum + (go(id, () => createTypist(trackOf(id).course?.route ?? [], beat, walking ? createWalk() : null)).session.crawl?.points ?? 0), 0) / beats.length;
    for (const { id, name } of BOULDERS) {
      const [walk, run] = [mean(id, true), mean(id, false)];
      if (REPORT) console.log(name.padEnd(12), 'on keys, walking', walk, 'at full speed', run);
      expect(walk).toBeLessThan(run * 0.8);
      expect(walk).toBeLessThan(90);
    }
  });

  it('counts each time the car backs up once, however far it goes', () => {
    const { session } = go('goatpath', (s) => (car) => {
      const t = s().time;
      const backwards = (t > 2 && t < 3) || (t > 4 && t < 4.4) || (t > 4.6 && t < 5);
      Object.assign(car.input, { steer: 0, throttle: !backwards && t < 6 ? 0.4 : 0, brake: backwards ? 0.7 : 0 });
    });
    expect(session.crawl?.faults.filter((f) => f.kind === 'reverse')).toHaveLength(3);
  });

  it('charges for every gate not reached, and nothing else for standing still', () => {
    const { session } = go('goatpath', () => (car) => Object.assign(car.input, { steer: 0, throttle: 0, brake: 0 }));
    expect(session.player?.finishTime).toBeNull();
    expect(session.crawl?.faults.map((f) => f.kind)).toEqual(Array.from({ length: session.crawl?.gates ?? 0 }, () => 'unreached'));
  });

  it('puts the car back at the last gate when a hand is called for', () => {
    let called = false;
    let where = Infinity;
    const id = 'goatpath';
    const { session } = go(id, () => piloted(id, 0.6), (s) => {
      const me = s.player;
      if (!me || !s.crawl) return;
      if (!called && s.crawl.cleared.length === 2 && s.time > (s.crawl.cleared[1] ?? 0) + 3) {
        s.requestReset(0);
        s.requestReset(0);
        called = true;
      } else if (called && where === Infinity && me.resetting === 0) {
        const g = s.track.course?.gates[1];
        if (g) where = Math.hypot(me.car.position.x - g.x, me.car.position.z - g.z);
      }
    });
    expect(where).toBeLessThan(0.2);
    expect(session.crawl?.faults.filter((f) => f.kind === 'hand')).toHaveLength(1);
    // The gate behind it does not count twice, and the way goes on from there.
    expect(session.player?.finished).toBe(true);
  });

  it('takes a car that climbs over the edging back to where it left off, and lets nobody round the outside', () => {
    const { session } = go('goatpath', () => (car) => Object.assign(car.input, { throttle: 0.6, brake: 0, steer: 0 }));
    const kinds = session.crawl?.faults.map((f) => f.kind) ?? [];
    expect(kinds).toContain('boundary');
    expect(kinds).not.toContain('hand');
    expect(Math.abs(session.player?.offset ?? 9)).toBeLessThan(session.track.def.width / 2 + 0.2);
  });

  it('knows what lies under the car', () => {
    const { session } = go('goatpath', () => (car) => Object.assign(car.input, { throttle: 0, brake: 0, steer: 0 }));
    const car = session.player?.car;
    if (!car) throw new Error('no car');
    const at = (along: number, across: number): boolean =>
      covers(car, car.position.x + Math.sin(car.yaw) * along + Math.cos(car.yaw) * across, car.position.z + Math.cos(car.yaw) * along - Math.sin(car.yaw) * across);
    expect(at(0, 0)).toBe(true);
    // Between the wheels, beside the body, a post stands free.
    expect(at(0, 0.13)).toBe(false);
    expect(at(0.13, 0.13)).toBe(true);
    expect(at(0.13, 0.2)).toBe(false);
    expect(at(0.3, 0)).toBe(false);
  });
});
