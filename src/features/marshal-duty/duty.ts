import type { Barrier, EventBus } from '@/shared';
import { clamp } from '@/shared';
import type { Session } from '@/features/race';
import { CarContact, CarReset } from '@/features/race';
import type { LinePoint } from '@/features/tracks';

/** Metres per second, empty-handed and with a car. */
const RUN = 6.2;
const CARRY = 5;
/** How quickly the runner gets to speed and stops again, m/s2. */
const PUSH = 26;
/** From this close a car can be picked up, and set down where it belongs. */
const REACH = 0.8;
/** Seconds bent down to a car. */
const BEND = 0.28;
/** A running car this close to the feet has hit them. */
const FEET = 0.3;
/** Seconds of stumbling after that, and before the same car can do it again. */
const STUMBLE = 0.5;
const AGAIN = 2;
/** A car that is hit this soon after it was set down was put in somebody's way. */
const HASTY = 1.2;
/** What is lower than this above the ground is stepped over. */
const STEP = 0.35;
const BODY = 0.28;
/** Two people who pass each other. */
const ELBOWS = 0.5;
/** Metres from the regular marshal of the post where the player starts. */
const BESIDE = -1.1;
/** Metres covered by one full cycle of both legs. */
const STRIDE = 2.1;

/** Points for a car by how long it stood, longest first to miss: seconds and points. */
export const MARKS = [
  { within: 5, points: 10, word: 'Quick' },
  { within: 8, points: 7, word: 'Good' },
  { within: Infinity, points: 4, word: 'Slow' },
] as const;
export const FAULT = 5;

export type DutyNote =
  /** Back on the track after so many seconds. */
  | { readonly kind: 'back'; readonly index: number; readonly seconds: number; readonly points: number; readonly word: string }
  /** The nearest post had to do it. */
  | { readonly kind: 'late'; readonly index: number }
  /** Stood in the way of a running car, or set one down in front of another. */
  | { readonly kind: 'boots' | 'hasty'; readonly index: number };

export interface Duty {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  readonly pose: 'stand' | 'run' | 'kneel' | 'hold' | 'haul';
  /** Position in the running cycle, 0 to 1. */
  readonly phase: number;
  /** The car in the hands. */
  readonly holding: number | null;
  /** Everything that happened, in order. */
  readonly notes: readonly DutyNote[];
  /** `goX` and `goZ` are where to run, at most 1 long together. */
  step(dt: number, goX: number, goZ: number): void;
  dispose(): void;
}

export interface Tally {
  /** Cars put back on the track, and cars left to the posts. */
  readonly back: number;
  readonly late: number;
  readonly faults: number;
  /** Mean seconds a car stood, null without any. */
  readonly mean: number | null;
  readonly quickest: number | null;
  /** Never below nothing. */
  readonly points: number;
}

export const tallyOf = (notes: readonly DutyNote[]): Tally => {
  const times = notes.flatMap((n) => (n.kind === 'back' ? [n.seconds] : []));
  const faults = notes.filter((n) => n.kind === 'boots' || n.kind === 'hasty').length;
  const earned = notes.reduce((sum, n) => sum + (n.kind === 'back' ? n.points : 0), 0);
  return {
    back: times.length,
    late: notes.filter((n) => n.kind === 'late').length,
    faults,
    mean: times.length > 0 ? times.reduce((a, b) => a + b, 0) / times.length : null,
    quickest: times.length > 0 ? Math.min(...times) : null,
    points: Math.max(0, earned - faults * FAULT),
  };
};

/** Pushes a point out of a wall. */
const keepOff = (b: Barrier, at: { x: number; z: number }, body = BODY): void => {
  const dx = b.bx - b.ax;
  const dz = b.bz - b.az;
  const along = clamp(((at.x - b.ax) * dx + (at.z - b.az) * dz) / (dx * dx + dz * dz || 1), 0, 1);
  const ox = at.x - b.ax - dx * along;
  const oz = at.z - b.az - dz * along;
  const d = Math.hypot(ox, oz);
  if (d >= body || d < 1e-6) return;
  at.x += (ox / d) * (body - d);
  at.z += (oz / d) * (body - d);
};

/** The player as a turn marshal: runs, picks cars up and puts them back where they left the track. */
export const createDuty = (session: Session, bus: EventBus): Duty => {
  const { track } = session;
  const { venue, ground } = track;
  // Start at the post in the middle of things.
  const midX = (venue.x0 + venue.x1) / 2;
  const midZ = (venue.z0 + venue.z1) / 2;
  const post = track.marshals.reduce((a, b) => (Math.hypot(b.x - midX, b.z - midZ) < Math.hypot(a.x - midX, a.z - midZ) ? b : a), track.marshals[0] ?? { x: midX, z: midZ, s: 0 });
  const tall = track.barriers.all.filter((b) => b.top - ground.heightAt((b.ax + b.bx) / 2, (b.az + b.bz) / 2) > STEP);
  const posts = track.marshals.map((m): Barrier => ({ ax: m.x, az: m.z, bx: m.x, bz: m.z, top: Infinity }));
  const notes: DutyNote[] = [];
  const spot: LinePoint = { x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 };
  /** The books close with the flag, though cars still roll. */
  const note = (n: DutyNote): void => {
    if (session.phase !== 'finished') notes.push(n);
  };
  const spared = session.competitors.map(() => 0);
  let vx = 0;
  let vz = 0;
  let bent = 0;
  let stumbling = 0;
  /** The car set down last, and for how long it may not be hit. */
  let fresh = -1;
  let freshFor = 0;
  /** A step beside whoever stands there, along the track so as to stay off it. */
  track.center.at(post.s, spot);
  const me = {
    x: post.x + spot.tx * BESIDE,
    z: post.z + spot.tz * BESIDE,
    yaw: Math.atan2(midX - post.x, midZ - post.z),
    pose: 'stand' as Duty['pose'],
    phase: 0,
    holding: null as number | null,
    notes: notes as readonly DutyNote[],
    step: (dt: number, goX: number, goZ: number): void => step(dt, goX, goZ),
    dispose: (): void => {
      for (const off of offs) off();
    },
  };

  const offs = [
    bus.on(CarContact, (e) => {
      if (e.session !== session || e.kind !== 'car' || e.index !== fresh || freshFor <= 0 || e.speed < 0.8) return;
      freshFor = 0;
      note({ kind: 'hasty', index: e.index });
    }),
    bus.on(CarReset, (e) => {
      if (e.session === session) note({ kind: 'late', index: e.index });
    }),
  ];

  const handle = (): void => {
    if (me.holding !== null) {
      const c = session.competitors[me.holding];
      session.spotOf(me.holding, spot);
      if (!c || Math.hypot(spot.x - me.x, spot.z - me.z) > REACH) return;
      // Judged by what the display shows.
      const seconds = Math.round(c.waited * 10) / 10;
      session.setDown(me.holding);
      const mark = MARKS.find((m) => seconds <= m.within) ?? MARKS[2];
      note({ kind: 'back', index: me.holding, seconds, points: mark.points, word: mark.word });
      me.yaw = Math.atan2(spot.x - me.x, spot.z - me.z);
      fresh = me.holding;
      freshFor = HASTY;
      // It drives off between the marshal's hands: no fault of theirs.
      spared[me.holding] = AGAIN;
      me.holding = null;
      bent = BEND;
      return;
    }
    for (const c of session.competitors) {
      const { x, z } = c.car.position;
      if (Math.hypot(x - me.x, z - me.z) > REACH || !session.lift(c.index)) continue;
      me.yaw = Math.atan2(x - me.x, z - me.z);
      me.holding = c.index;
      bent = BEND;
      return;
    }
  };

  const feet = (dt: number): void => {
    for (const c of session.competitors) {
      const left = spared[c.index] ?? 0;
      if (left > 0) {
        spared[c.index] = left - dt;
        continue;
      }
      const { position: p } = c.car;
      if (c.resetting > 0 || c.car.speed < 1 || Math.hypot(p.x - me.x, p.z - me.z) > FEET || p.y - ground.heightAt(me.x, me.z) > 0.6) continue;
      session.trip(c.index);
      spared[c.index] = AGAIN;
      stumbling = STUMBLE;
      note({ kind: 'boots', index: c.index });
    }
  };

  const step = (dt: number, goX: number, goZ: number): void => {
    freshFor = Math.max(0, freshFor - dt);
    stumbling = Math.max(0, stumbling - dt);
    const holds = me.holding !== null;
    if (bent > 0) {
      bent -= dt;
      vx = 0;
      vz = 0;
      me.pose = 'kneel';
    } else {
      const long = Math.max(1, Math.hypot(goX, goZ));
      const top = (holds ? CARRY : RUN) * (stumbling > 0 ? 0.25 : 1);
      const wx = (goX / long) * top - vx;
      const wz = (goZ / long) * top - vz;
      const off = Math.hypot(wx, wz);
      const share = off > 0 ? Math.min(1, (PUSH * dt) / off) : 0;
      vx += wx * share;
      vz += wz * share;
      const speed = Math.hypot(vx, vz);
      me.x = clamp(me.x + vx * dt, venue.x0 + BODY, venue.x1 - BODY);
      me.z = clamp(me.z + vz * dt, venue.z0 + BODY, venue.z1 - BODY);
      for (const b of tall) keepOff(b, me);
      for (const p of posts) keepOff(p, me, ELBOWS);
      if (speed > 0.3) {
        me.yaw = Math.atan2(vx, vz);
        me.phase = (me.phase + (speed * dt) / STRIDE) % 1;
      }
      me.pose = speed > 0.3 ? (holds ? 'haul' : 'run') : holds ? 'hold' : 'stand';
      handle();
    }
    if (me.holding !== null) session.carry(me.holding, me.x + Math.sin(me.yaw) * 0.38, me.z + Math.cos(me.yaw) * 0.38, me.yaw + Math.PI / 2);
    feet(dt);
  };
  return me;
};
