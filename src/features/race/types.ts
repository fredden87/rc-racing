import type { CarLook, CarSetup, CarSpec } from '@/features/cars';
import type { Difficulty, Habit } from '@/features/ai-drivers';
import type { PitStatus } from '@/features/pit-stop';
import type { PowerType } from '@/features/powertrain';
import type { TireId, Weather } from '@/features/surfaces';
import type { LinePoint, TimeOfDay, Track } from '@/features/tracks';
import type { Assists, ContactKind, VehicleBody } from '@/features/vehicle-dynamics';
import type { Vec3 } from '@/shared';
import { defineEvent } from '@/shared';

/**
 * 'freestyle' is one car in the jump yard, or two with a friend: tricks count, and the time limit ends it on the spot.
 * 'drag' is one pass of two cars down the strip, see `drag.ts`. 'crawl' is one car on a boulder course, see `crawl.ts`.
 * 'drift' is one car before the judges of a drift night, see `drift.ts`.
 */
export type RaceMode = 'quick' | 'championship' | 'trial' | 'practice' | 'tutorial' | 'freestyle' | 'drag' | 'crawl' | 'drift' | 'rally';

/** Real RC races run on time: when it is up, everyone finishes the lap they are on. */
export type RaceLimit =
  | { readonly kind: 'time'; readonly seconds: number }
  | { readonly kind: 'laps'; readonly laps: number }
  /** No end: time trial, practice, tutorial. */
  | { readonly kind: 'open' };

/**
 * 'grid': all cars leave on the tone. 'staggered': cars are called off one by one and each races
 * its own clock, as in qualifying.
 */
export type StartKind = 'grid' | 'staggered';

/** The people at this machine: the owner of the save file, and a friend. */
export type Seat = 'player' | 'guest';

export interface EntryConfig {
  readonly name: string;
  /** 'guest' is a second person at the same machine, on their own half of the screen. */
  readonly driver: Seat | 'ai';
  readonly carId: string;
  readonly power: PowerType;
  readonly setup: CarSetup;
  readonly look: CarLook;
  /** 0..1 within the difficulty. Ignored for people. */
  readonly skill: number;
  /** 0..1 share of the field this driver is better than on the day. Worked out from the field unless it is given. */
  readonly standing?: number;
  /** What this driver is known for. Ignored for people. */
  readonly habit?: Habit;
}

/** Two cars that race for the same points. */
export interface Team {
  readonly name: string;
  /** Indices of their entries. */
  readonly cars: readonly number[];
}

export interface SessionConfig {
  readonly mode: RaceMode;
  /** What this race is called, when it has a name of its own. */
  readonly title?: string;
  readonly trackId: string;
  readonly time: TimeOfDay;
  /** Dry unless it says otherwise. */
  readonly weather?: Weather;
  readonly limit: RaceLimit;
  readonly start: StartKind;
  /** A handicap: how many seconds after the tone each entry is let go, in grid order. All race the clock that starts at the tone. */
  readonly headStarts?: readonly number[];
  /** Last one out: from the second lap on the last car over the line is out, until one is left. Goes with a lap race of as many laps as there are entries. */
  readonly knockout?: boolean;
  /** A team race: every place brings points for the team, and nobody holds up their own mate. */
  readonly teams?: readonly Team[];
  /** Hard knocks bend the arms of a car, until the crew has seen to them. */
  readonly breakages?: boolean;
  readonly difficulty: Difficulty;
  /** A beginners' heat with a person on duty as marshal: a car that needs help waits for them before the posts see to it. */
  readonly duty?: boolean;
  readonly seed: number;
  readonly assists: Readonly<Assists>;
  /** At most 6, in grid order. */
  readonly entries: readonly EntryConfig[];
}

/** A completed lap, and whether a pit stop or a marshal took part of it. */
export interface LapLog {
  readonly time: number;
  readonly note: 'clean' | 'stop' | 'marshal';
}

/** One car in a session with everything the rules know about it. Updated in place. */
export interface Competitor {
  readonly index: number;
  readonly entry: EntryConfig;
  readonly spec: CarSpec;
  readonly car: VehicleBody;
  /** Position along and across the centre line. */
  s: number;
  offset: number;
  /** Completed laps. */
  lap: number;
  /** Time in the current lap, null before the start line is first crossed. */
  lapTime: number | null;
  lastLap: number | null;
  bestLap: number | null;
  readonly lapTimes: number[];
  readonly lapNotes: LapLog['note'][];
  /** Metres raced through valid gates. Orders the field. */
  progress: number;
  /** 1 = leading. */
  place: number;
  finished: boolean;
  /** Knocked out: the lap on which everybody else in the race went by. Such a car counts as finished. */
  out: number | null;
  /** Own race clock at the finish, penalties not included. */
  finishTime: number | null;
  /** Own race clock: from the tone, or from first crossing the line after a staggered start. */
  clock: number | null;
  /** Seconds added to the result. In a timed race they are also gone from the time left to race. */
  penalty: number;
  /** On the last lap of the race. */
  lastLapCalled: boolean;
  wrongWay: boolean;
  /** Drove past a gate without passing it: laps stop counting until it returns there. */
  missedGate: boolean;
  offTrack: boolean;
  /** Seconds until the marshal has put the car back, 0 when it needs no help, Infinity while it waits for the person on duty. */
  resetting: number;
  /** How long it has been waiting for the person on duty, and whether they have it in their hands. */
  waited: number;
  carried: boolean;
  resets: number;
  /** The tyres on the car now, and those the crew is putting on. */
  tire: TireId;
  fitting: TireId | null;
  readonly pit: PitStatus;
}

export type SessionPhase = 'grid' | 'countdown' | 'racing' | 'finished';

export interface ResultRow {
  readonly index: number;
  readonly name: string;
  readonly isPlayer: boolean;
  readonly place: number;
  /** Including penalties. Null for a car that had not taken the flag when the race closed: its laps count all the same. */
  readonly time: number | null;
  readonly laps: number;
  readonly bestLap: number | null;
  readonly stops: number;
  readonly penalty: number;
  /** The lap on which a knockout ended for this car. */
  readonly out?: number;
  readonly lapLog: readonly LapLog[];
}

export interface Gap {
  /** Whole laps behind the leader, 0 on the lead lap. */
  readonly laps: number;
  /** Seconds behind at the last gate this car passed, or more once the leader's time at its next gate is longer ago. */
  readonly seconds: number;
}

/** Two cars that follow each other in the order. */
export interface Chase extends Gap {
  /** Seconds the gap grew over the last lap, negative while it shrinks, null before both have a lap to compare. */
  readonly trend: number | null;
}

/** One lane of a drag strip. Times are in seconds, null until they are known. */
export interface Lane {
  /** Its green light on the race clock, which starts with the first of the two. */
  readonly green: number;
  /** What this car needs from line to line when everything is right. The slower of two gets the difference as a head start. */
  readonly ideal: number;
  /** From the green light to leaving the line. Below 0 the light turned red. */
  readonly reaction: number | null;
  /** From leaving the line to the end of the first 60 feet of a full-size strip, and to the finish. */
  readonly early: number | null;
  readonly elapsed: number | null;
  /** Speed at the finish, m/s. */
  readonly speed: number | null;
  /** Why this pass is lost whatever the clock says. */
  readonly foul: 'red' | 'lane' | null;
}

/** The pass on a drag strip. */
export interface DragPass {
  /** In the order of the entries. */
  readonly lanes: readonly [Lane, Lane];
  /** Race clock with the seconds before the first green light counted down from below 0. */
  readonly clock: number;
}

/** Something the judge of a boulder course has seen. `at` is on the race clock. */
export interface CrawlFault {
  readonly kind: 'reverse' | 'marker' | 'rollover' | 'hand' | 'boundary' | 'unreached';
  readonly points: number;
  readonly at: number;
}

/** One of the two markers of a gate. `away` is the way it fell. */
export interface Marker {
  readonly gate: number;
  readonly x: number;
  readonly z: number;
  readonly hitAt: number | null;
  readonly away: number;
}

/** A go on a boulder course. The fewest points win. */
export interface CrawlRun {
  readonly gates: number;
  /** When each gate was driven through. The next one is as many further on. */
  readonly cleared: readonly number[];
  readonly faults: readonly CrawlFault[];
  readonly markers: readonly Marker[];
  readonly points: number;
  /** Seconds. */
  readonly left: number;
}

/** What the judges make of one lap of a drift course. All shares are 0..1. */
export interface DriftLap {
  /** One for each clipping point and zone, in the order of `track.marks`. */
  readonly marks: readonly number[];
  readonly line: number;
  readonly angle: number;
  readonly style: number;
  /** How close a chaser stayed to the leader, 0..1, in place of the line. Null for anybody else. */
  readonly near: number | null;
  /** 0..100, and 0 for a spoiled lap. */
  readonly points: number;
  /** Why it is worth nothing. */
  readonly spoiled: 'spin' | 'hand' | null;
}

/** What the other car has to do with a run in a twin battle. */
export interface DriftTwin {
  readonly leads: boolean;
  readonly other: DriftRun;
  /** How close the chaser is at the moment, 0..1. */
  readonly near: number;
}

/** A drift run: a few laps in a row. Alone the best one counts, in a battle all of them. */
export interface DriftRun {
  readonly laps: readonly DriftLap[];
  /** How many there are in a run. */
  readonly of: number;
  /** The lap being driven, null on the way to the line. Marks still ahead are null. */
  readonly now: { readonly marks: readonly (number | null)[]; readonly spoiled: DriftLap['spoiled'] } | null;
  /** How far the car stands across its course, rad, positive with the nose to the right of it. */
  readonly across: number;
  /** The best lap so far, or in a battle the mean of all there are. */
  readonly points: number;
  readonly twin: DriftTwin | null;
}

export interface Session {
  /** Only on a drift course. */
  readonly drift?: DriftRun;
  /** Only on a boulder course. */
  readonly crawl?: CrawlRun;
  /** Only on a drag strip. */
  readonly drag?: DragPass;
  readonly config: SessionConfig;
  readonly track: Track;
  readonly competitors: readonly Competitor[];
  /** Null when only AI cars race. */
  readonly player: Competitor | null;
  /** The second person, when two share the screen. */
  readonly guest: Competitor | null;
  readonly phase: SessionPhase;
  /** Seconds to the start signal, 0 once racing. */
  readonly countdown: number;
  /** Seconds until race control lets this car go in a handicap, 0 for one that may race. */
  startsIn(index: number): number;
  /** Race clock in seconds since the start signal. */
  readonly time: number;
  /** 0..1 how much water lies on the track now. */
  readonly wetness: number;
  /** 0..1 how hard it rains now. */
  readonly rain: number;
  /** The same at any moment of the race clock, for a replay. */
  weatherAt(time: number): { readonly wetness: number; readonly rain: number };
  /** Seconds left in a timed race for this car, null without a time limit. */
  remaining(index: number): number | null;
  /** How far a car is behind another at the timing gates, each on its own clock in a heat. Null before its first gate, or while it is ahead. */
  gap(index: number, leader: number): Gap | null;
  /** The same with what the last lap did to it. */
  chase(rear: number, front: number): Chase | null;
  /** The car right behind this one that is about to lap it and should be let by, null for none. */
  lappedBy(index: number): Competitor | null;
  /** Seconds until race control closes a timed race, null as long as the time runs or nobody is home. */
  readonly closesIn: number | null;
  step(dt: number): void;
  /** Calls a marshal, who puts the car back where it left the track. */
  requestReset(index: number): void;
  /** For the person on duty. Picks up a car that waits for them; false if it does not. */
  lift(index: number): boolean;
  /** Where the car in their hands is. */
  carry(index: number, x: number, z: number, yaw: number): void;
  /** Where a car has to go back on the track. */
  spotOf(index: number, out: LinePoint): void;
  /** Puts the car in their hands back there. */
  setDown(index: number): void;
  /** A running car has hit their boots, and loses most of its speed. */
  trip(index: number): void;
  /** Current order, or the final one once finished. */
  results(): ResultRow[];
}

/** Everything that happens in a session. `index` is the competitor's. */
export const CountdownTick = defineEvent<{ session: Session; seconds: number }>('race.countdown');
export const LapCompleted = defineEvent<{ session: Session; index: number; lap: number; time: number; best: boolean }>('race.lap');
export const GatePassed = defineEvent<{ session: Session; index: number; gate: number }>('race.gate');
export const CarContact = defineEvent<{ session: Session; index: number; kind: ContactKind; speed: number; point: Readonly<Vec3> }>('race.contact');
/** A knock has bent the arm of this wheel: 0 front left, 1 front right, 2 rear left, 3 rear right. */
export const ArmBent = defineEvent<{ session: Session; index: number; wheel: number }>('race.bent');
export const StartTone = defineEvent<{ session: Session }>('race.tone');
/** A lamp of the start tree comes on for this lane. */
export const TreeLight = defineEvent<{ session: Session; index: number; light: 'amber' | 'green' | 'red' }>('race.treeLight');
/** A staggered start calls this car. */
export const CarReleased = defineEvent<{ session: Session; index: number }>('race.released');
export const PenaltyGiven = defineEvent<{ session: Session; index: number; seconds: number; reason: 'jump-start' }>('race.penalty');
/** This car waits for the person on duty. */
export const HelpWanted = defineEvent<{ session: Session; index: number }>('race.helpWanted');
/** A marshal is on the way to this car. `post` indexes track.marshals. */
export const CarReset = defineEvent<{ session: Session; index: number; post: number; seconds: number }>('race.reset');
export const PitService = defineEvent<{ session: Session; index: number; state: 'start' | 'done' }>('race.pit');
/** A knockout is over for this car: `place` is where it ends up, `left` how many race on. The nearest marshal takes `seconds` to carry it off. */
export const KnockedOut = defineEvent<{ session: Session; index: number; place: number; left: number; post: number; seconds: number }>('race.knockedOut');
export const CarFinished = defineEvent<{ session: Session; index: number; place: number }>('race.carFinished');
/** The judges of a freestyle run have marked a jump: whose, its name, and its points, 0 for a crash. */
export const JumpJudged = defineEvent<{ session: Session; index: number; name: string; points: number }>('race.jumpJudged');
/** The run is over: the player's score, and the place it takes among everybody's. With a friend in the yard also the friend's score. */
export const RunJudged = defineEvent<{ session: Session; score: number; place: number; friend: number | null }>('race.runJudged');
/** The judge of a boulder course has written something down. */
export const CrawlJudged = defineEvent<{ session: Session; index: number; fault: CrawlFault }>('race.crawlJudged');
/** The judges have marked a clipping point or a zone, 0..1. `mark` indexes track.marks. */
export const DriftMarked = defineEvent<{ session: Session; index: number; mark: number; score: number }>('race.driftMarked');
/** A lap of a drift run is over, `lap` counts from 1. */
export const DriftLapJudged = defineEvent<{ session: Session; index: number; lap: number; result: DriftLap }>('race.driftLap');
/** Something the crowd gets up for. 0..1. */
export const CrowdRoused = defineEvent<{ session: Session; strength: number }>('race.crowd');
export const SessionFinished = defineEvent<{ session: Session; results: readonly ResultRow[] }>('race.finished');
