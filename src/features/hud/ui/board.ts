import type { SliceContext } from '@/shared';
import { clamp01, el, formatTime, ordinal } from '@/shared';
import { PlayerInputService } from '@/features/input';
import type { View } from '@/shared/render';
import type { Competitor, Session, SessionLayer } from '@/features/race';
import { paintOf } from '@/features/cars';
import { CarFinished, CarReleased, CarReset, CountdownTick, GatePassed, LapCompleted, PauseChanged, PenaltyGiven, PitService, RaceControlService, ResumeTick, StartTone } from '@/features/race';
import { marksOf, newlyBeaten, nextMark, TimeTrialService, TrialRecordSet } from '@/features/time-trial';
import type { Obstacle } from '../hazard';
import { hazardAhead } from '../hazard';
import { keyLabel } from '../keys';
import { startNote } from '../start';
import { byBestLap, createEnergyBook, createGapBook, formatClock, fillState, needsStop } from '../timing';
import { createMiniMap } from './map';
import { createTouchControls } from './touch';

/** Text that only touches the DOM when it changes. */
const live = (node: Element): ((value: string) => void) => {
  let last = '';
  return (value) => {
    if (value === last) return;
    last = value;
    node.textContent = value;
  };
};

const text = (cls: string, tag: 'div' | 'span' | 'b' = 'span') => {
  const node = el(tag, { class: cls });
  return { node, set: live(node) };
};

const shortName = ({ entry: { name, driver } }: Competitor): string => (driver === 'ai' ? name.slice(name.lastIndexOf(' ') + 1) : name);

export const createBoard = (
  ctx: SliceContext,
  session: Session,
  me: Competitor,
  view: View,
  wantsTouch: () => boolean,
): SessionLayer => {
  const input = ctx.services.get(PlayerInputService);
  const hands = me.entry.driver === 'guest' ? input.guest : input.own;
  const control = ctx.services.get(RaceControlService);
  const trials = ctx.services.get(TimeTrialService);
  const { config, track, competitors } = session;
  const { limit, mode } = config;
  const field = competitors.length;
  const solo = field === 1;
  const heat = config.start === 'staggered';
  const trial = mode === 'trial';
  /** With company but without an end nobody is ahead on the road: the quickest lap leads. */
  const practice = limit.kind === 'open' && !solo;
  const nitro = me.entry.power === 'nitro';
  const length = track.center.length;
  const number = (c: Competitor): number => c.entry.look.number;

  // Position, lap and running order.
  const posPlace = text('');
  const posField = el('small', { text: solo ? '' : `/${field}` });
  const posNumber = el('div', { class: 'hud-pos-n' }, posPlace.node, posField);
  posNumber.hidden = solo || practice;
  const lapText = text('', 'div');
  const sessionName = el('span', { class: 'hud-label', text: session.guest ? me.entry.name : mode === 'trial' ? 'Time trial' : mode === 'practice' ? 'Practice' : mode === 'tutorial' ? 'How to drive' : heat ? 'Heat' : mode === 'championship' ? 'Championship' : 'Main' });
  const penalty = text('hud-penalty');
  const pos = el('div', { class: 'hud-pos hud-box' }, posNumber, el('div', { class: 'hud-lap' }, sessionName, lapText.node, penalty.node));
  const rows = (solo ? [] : competitors).map(() => {
    const place = text('');
    const name = text('');
    const paint = el('i', { class: 'hud-paint' });
    const stops = text('hud-stops');
    const gap = text('');
    return { node: el('li', {}, place.node, paint, name.node, stops.node, gap.node), paint, place, name, stops, gap };
  });
  const order = el('ol', { class: 'hud-order hud-box' }, ...rows.map((r) => r.node));
  order.hidden = solo;
  const tl = el('div', { class: 'hud-tl' }, pos, order);

  // Clock and race control.
  const clockLabel = text('hud-label');
  const clockValue = text('hud-clock-v');
  const clockSub = text('hud-label');
  const ticker = el('div', { class: 'hud-ticker hud-box' });
  const tickerText = text('');
  ticker.append(el('b', { text: 'Race control' }), tickerText.node);
  ticker.hidden = true;
  const top = el('div', { class: 'hud-top' }, el('div', { class: 'hud-clock hud-box' }, clockLabel.node, clockValue.node, clockSub.node), ticker);

  // Lap times.
  const timeRow = (label: string, cls = '') => {
    const value = text('', 'b');
    return { node: el('div', { class: `hud-time ${cls}` }, el('span', { class: 'hud-label', text: label }), value.node), value };
  };
  const nowTime = timeRow('Lap', 'is-now');
  const lastTime = timeRow('Last');
  const bestTime = timeRow('Best');
  const recordTime = timeRow('Ghost');
  const markTime = timeRow('Mark');
  const marks = trial ? marksOf(config.trackId, me.entry.power) : [];
  const delta = timeRow('Delta', 'is-now');
  recordTime.node.hidden = markTime.node.hidden = delta.node.hidden = !trial;
  const times = el('div', { class: 'hud-times hud-box' }, nowTime.node, lastTime.node, bestTime.node, recordTime.node, markTime.node, delta.node);
  const tr = el('div', { class: 'hud-tr' }, times);

  // Calls in the upper third, never over the car.
  const call = el('div', { class: 'hud-call' });
  const callText = live(call);
  call.hidden = true;
  const alertText = text('');
  const progressFill = el('i');
  const progress = el('span', { class: 'hud-progress' }, progressFill);
  const alert = el('div', { class: 'hud-alert hud-box' }, alertText.node, progress);
  alert.hidden = true;
  const calls = el('div', { class: 'hud-calls', attrs: { 'aria-live': 'polite' } }, call, alert);

  // Speed, revs, energy and heat.
  const dial = el('div', { class: 'hud-dial' });
  dial.innerHTML =
    '<svg viewBox="0 0 160 112" aria-hidden="true"><path class="rail" d="M28 100A60 60 0 1 1 132 100"/><path class="rev" d="M28 100A60 60 0 1 1 132 100" pathLength="100" stroke-dasharray="100 200" stroke-dashoffset="100"/></svg>';
  const rev = dial.querySelector('.rev') as SVGPathElement;
  const speed = text('');
  const gear = text('hud-gear');
  dial.append(el('div', { class: 'hud-speed' }, speed.node, el('span', { text: 'km/h' })), nitro ? gear.node : el('span', { class: 'hud-label hud-power', text: 'Electric' }));
  const energyValue = text('');
  const energyRow = el('div', { class: 'hud-row' }, el('span', { class: 'hud-label', text: nitro ? 'Fuel' : 'Battery' }), energyValue.node);
  const energyFill = el('i');
  const energyBar = el('div', { class: 'hud-bar' }, energyFill);
  const tempValue = text('');
  const tempRow = el('div', { class: 'hud-row' }, el('span', { class: 'hud-label', text: nitro ? 'Engine' : 'Motor' }), tempValue.node);
  const gauge = el('div', { class: 'hud-gauge hud-box' }, dial, energyRow, energyBar, tempRow);

  const map = createMiniMap(session, me);
  const touch = createTouchControls(input);
  // A lesson has its own panel: the race boards would only crowd it.
  const root = el('div', { class: mode === 'tutorial' ? 'hud is-lesson' : session.guest ? 'hud is-half' : 'hud' }, tl, top, tr, calls, map.node, gauge, touch.node);
  root.hidden = true;
  document.body.append(root);

  // Calls and race control messages. A weightier call is not replaced by a lighter one while it shows.
  let callLeft = 0;
  let callWeight = 0;
  const say = (message: string, tone: string, seconds: number, weight: number): void => {
    if (callLeft > 0 && weight < callWeight) return;
    callLeft = seconds;
    callWeight = weight;
    callText(message);
    call.className = `hud-call ${tone}`;
    call.hidden = false;
  };
  let tickerLeft = 0;
  const announce = (message: string, seconds: number): void => {
    tickerLeft = seconds;
    tickerText.set(message);
    ticker.hidden = false;
  };

  const gaps = createGapBook(track.checkpoints.length);
  /** In a staggered heat every car is timed on its own clock, which starts at its first gate. */
  const clockOf = (car: Competitor): number => (heat ? (car.clock ?? 0) : session.time);
  const energy = createEnergyBook();
  const mine = (e: { session: Session; index: number }): boolean => e.session === session && e.index === me.index;
  let served = false;

  const offs = [
    ctx.bus.on(CountdownTick, (e) => {
      if (e.session === session && !heat) say(String(e.seconds), 'is-count', 1.05, 4);
    }),
    ctx.bus.on(ResumeTick, (e) => say(String(e.seconds), 'is-count is-resume', 0.1, 9)),
    // The number goes when the race does, or when the player pauses again.
    ctx.bus.on(PauseChanged, () => {
      if (control.resuming || !call.classList.contains('is-resume')) return;
      callLeft = 0;
      call.hidden = true;
    }),
    ctx.bus.on(StartTone, (e) => {
      if (e.session !== session) return;
      if (heat) announce('Heat is running. Your clock starts at the line.', 4);
      else say('Go', 'is-count is-go', 1, 4);
    }),
    ctx.bus.on(CarReleased, (e) => {
      const car = e.session === session ? competitors[e.index] : undefined;
      if (!car) return;
      if (car === me) say(`Car ${number(car)}, go`, 'is-go', 1.8, 4);
      else announce(`Car ${number(car)}, go`, 1.4);
    }),
    ctx.bus.on(PenaltyGiven, (e) => {
      const car = e.session === session ? competitors[e.index] : undefined;
      if (!car) return;
      if (car === me) say(`Jump start +${e.seconds} s`, 'is-bad', 2.8, 5);
      announce(`Car ${number(car)}: jump start, ${e.seconds} seconds added`, 4);
    }),
    ctx.bus.on(CarReset, (e) => {
      const car = e.session === session ? competitors[e.index] : undefined;
      if (car === me) announce(`Marshal to car ${number(me)}: ${e.seconds.toFixed(1)} s`, 2.5);
      else if (car) announce(`Car ${number(car)} is off, marshal ${e.post + 1} on the way`, 2.5);
    }),
    ctx.bus.on(LapCompleted, (e) => {
      if (!mine(e) || me.finished) return;
      if (e.best && e.lap > 1) {
        const fastest = !solo && competitors.every((c) => c === me || c.bestLap === null || c.bestLap > e.time);
        say(`${fastest ? 'Fastest lap' : 'Best lap'} ${formatTime(e.time)}`, 'is-good', 2.4, 2);
      } else {
        const behind = me.bestLap !== null && e.time > me.bestLap ? `  +${(e.time - me.bestLap).toFixed(2)}` : '';
        say(`Lap ${formatTime(e.time)}${behind}`, '', 1.8, 1);
      }
    }),
    ctx.bus.on(GatePassed, (e) => {
      const car = e.session === session ? competitors[e.index] : undefined;
      if (!car) return;
      gaps.pass(car.index, clockOf(car));
      if (car === me && e.gate === 0) energy.lineCrossed(me.car.powertrain.state.energy);
    }),
    ctx.bus.on(CarFinished, (e) => {
      const car = e.session === session ? competitors[e.index] : undefined;
      if (!car) return;
      if (car === me) say(heat ? 'Heat complete' : `Finished ${ordinal(e.place)}`, 'is-good', 5, 5);
      else announce(`Car ${number(car)} finished${heat ? '' : `, ${ordinal(e.place)}`}`, 2.5);
    }),
    ctx.bus.on(PitService, (e) => {
      if (!mine(e)) return;
      energy.serviced();
      if (e.state === 'done') {
        served = true;
        say('Go', 'is-go', 1.2, 3);
      }
    }),
    ctx.bus.on(TrialRecordSet, (e) => {
      if (!trial || e.trackId !== config.trackId || e.power !== me.entry.power) return;
      const beaten = newlyBeaten(marks, e.time, e.previous).at(-1);
      if (beaten?.id === 'record') announce(`New track record for car ${number(me)}: ${formatTime(e.time)}!`, 5);
      const friend = trials.friend(e.trackId, e.power);
      const passed = friend !== null && e.time < friend.time && (e.previous === null || e.previous >= friend.time);
      const what = passed && beaten?.id !== 'record' ? 'Quicker than your friend:' : !beaten ? 'New best' : beaten.id === 'record' ? 'Track record' : `Quicker than the ${beaten.id}s`;
      say(`${what} ${formatTime(e.time)}`, 'is-good', 3, 3);
    }),
  ];

  if (!solo && !heat) say('On the grid', '', 0.8, 0);
  if (heat) announce(`Qualifying heat. Cars are called off one by one. You are car ${number(me)}.`, 4);

  const sorted = [...competitors];
  let lastLap = false;
  let nextCall = 120;
  let shownPlace = 0;
  let placeChanged = 0;
  let stuck = 0;
  let pitCalled = false;
  let touching: boolean | null = null;
  let shown = false;
  let since = 1;
  let orderSince = 1;

  let framed: View['frame'] | null = null;
  /** Keeps the board over its own picture: a window can be turned or widened in mid-race. */
  const place = (): void => {
    if (view.frame === framed) return;
    framed = view.frame;
    const { left, top: above, width, height } = framed;
    root.style.inset = `${above * 100}% ${(1 - left - width) * 100}% ${(1 - above - height) * 100}% ${left * 100}%`;
  };
  const layout = (on: boolean): void => {
    touching = on;
    root.classList.toggle('has-touch', on);
    // With thumbs in the lower corners, map and gauge stack under the boards.
    if (on) {
      tl.append(map.node);
      tr.append(gauge);
    } else {
      root.insertBefore(map.node, touch.node);
      root.insertBefore(gauge, touch.node);
    }
    if (!on) touch.release();
  };

  const clock = (): void => {
    let late = false;
    const left = session.remaining(me.index);
    clockSub.node.hidden = true;
    if (me.finished) {
      clockLabel.set('Finished');
      clockValue.set(formatTime(me.finishTime === null ? null : me.finishTime + me.penalty, 1));
    } else if (heat) {
      clockLabel.set(me.clock === null ? 'Your clock: wait' : 'Your clock');
      clockValue.set(formatClock(me.clock ?? 0));
      if (left !== null) {
        clockSub.node.hidden = false;
        clockSub.set(left > 0 ? `${formatClock(Math.ceil(left))} left` : 'Last lap');
        late = left <= 0;
      }
    } else if (left !== null) {
      const closing = left > 0 ? null : session.closesIn;
      clockLabel.set(closing === null ? 'Time left' : 'Last lap, race closes in');
      clockValue.set(closing !== null ? formatClock(Math.ceil(closing)) : left > 0 ? formatClock(Math.ceil(left)) : 'Last lap');
      late = left < 15;
    } else {
      clockLabel.set(limit.kind === 'laps' ? 'Race time' : 'Session');
      clockValue.set(formatClock(session.time));
    }
    clockValue.node.classList.toggle('is-late', late);
  };

  const boards = (): void => {
    if (!practice) posPlace.set(`P${me.place}`);
    if (me.finished) lapText.set(`${me.lap} laps`);
    else if (limit.kind === 'laps') lapText.set(`Lap ${Math.min(me.lap + 1, limit.laps)}/${limit.laps}`);
    else lapText.set(`Lap ${me.lap + 1}`);
    penalty.node.hidden = me.penalty === 0;
    penalty.set(`+${me.penalty} s penalty`);
    nowTime.value.set(me.lapTime === null ? '-:--.-' : formatTime(me.lapTime, 1));
    lastTime.value.set(formatTime(me.lastLap));
    bestTime.value.set(formatTime(me.bestLap));
    if (!trial) return;
    const held = trials.record(config.trackId, me.entry.power)?.time ?? null;
    bestTime.value.set(formatTime(held));
    recordTime.value.set(formatTime(trials.chasing));
    const goal = nextMark(marks, held);
    markTime.node.hidden = goal === null || goal.time === trials.chasing;
    if (goal) markTime.value.set(formatTime(goal.time));
    const gap = trials.delta;
    delta.value.set(gap === null ? '-' : `${gap > 0 ? '+' : ''}${gap.toFixed(2)}`);
    delta.value.node.classList.toggle('is-faster', gap !== null && gap < 0);
    delta.value.node.classList.toggle('is-slower', gap !== null && gap > 0);
  };

  /** The gap shown on the row above: whoever got past since the last gate is not further back than the car behind. */
  let above = 0;
  const gapTo = (car: Competitor, leader: Competitor): string => {
    if (car === leader) return car.finished ? formatTime((car.finishTime ?? 0) + car.penalty, 1) : 'Lead';
    if (car.finished && leader.finished) {
      if (car.lap < leader.lap) return `+${leader.lap - car.lap}L`;
      return `+${((car.finishTime ?? 0) + car.penalty - (leader.finishTime ?? 0) - leader.penalty).toFixed(1)}`;
    }
    const gap = gaps.gap(car.index, leader.index, clockOf(car));
    if (!gap) return '';
    if (gap.laps > 0) return `+${gap.laps}L`;
    // Cars in a heat run against their own clocks, so their order is not one on the road.
    if (!heat) above = Math.max(above, gap.seconds);
    return `+${(heat ? gap.seconds : above).toFixed(1)}`;
  };

  const runningOrder = (): void => {
    sorted.sort(practice ? byBestLap : (a, b) => a.place - b.place);
    if (practice) {
      posPlace.set(`P${sorted.indexOf(me) + 1}`);
      posNumber.hidden = me.bestLap === null;
    }
    const leader = sorted[0] as Competitor;
    above = 0;
    rows.forEach((row, i) => {
      const car = sorted[i] as Competitor;
      row.node.classList.toggle('is-me', car === me);
      row.place.set(String(practice ? i + 1 : car.place));
      row.paint.style.background = paintOf(car.spec, car.entry.look).base;
      row.name.set(shortName(car));
      // Who has stopped and who has yet to: without it the order of a long race says little.
      const { stops, inLane } = car.pit;
      row.stops.node.hidden = stops === 0;
      row.stops.set(`${stops} ${stops === 1 ? 'stop' : 'stops'}`);
      const gap = practice ? (car.bestLap === null ? 'No lap' : formatTime(car.bestLap)) : gapTo(car, leader);
      row.gap.set(car.finished ? gap : inLane ? 'Pit' : car.resetting > 0 ? 'Off' : gap);
    });
  };

  const gauges = (): void => {
    const power = me.car.powertrain.state;
    speed.set(String(Math.round(me.car.speed * 3.6)));
    const revs = clamp01(power.rpm / power.rpmMax);
    rev.setAttribute('stroke-dashoffset', (100 - revs * 100).toFixed(0));
    rev.classList.toggle('is-high', revs > 0.85);
    gear.set(nitro ? `Gear ${power.gear}` : '');
    const laps = energy.lapsLeft(power.energy);
    const estimate = laps === null ? '' : ` / ${laps < 3 ? laps.toFixed(1) : Math.floor(laps)} laps`;
    energyValue.set(`${Math.ceil(power.energy * 100)}%${estimate}`);
    energyFill.style.transform = `scaleX(${power.energy.toFixed(3)})`;
    energyBar.classList.toggle('is-low', power.energy < 0.2);
    tempValue.set(`${Math.round(power.temperature)} °C`);
    tempRow.classList.toggle('is-warn', power.temperature >= power.warnTemperature);
    tempRow.classList.toggle('is-hot', power.derate > 0.2);
  };

  /** How much of the race is left in laps, null when it has no end. */
  const lapsToGo = (): number | null => {
    if (limit.kind === 'laps') return Math.max(0, limit.laps - me.progress / length);
    const left = session.remaining(me.index);
    return left === null ? null : left / (me.bestLap ?? length / 6.5) + 0.5;
  };

  const others = competitors.filter((c) => c !== me).map(
    (c): Obstacle => ({
      get s() {
        return c.s;
      },
      get speed() {
        return c.car.speed;
      },
      get resetting() {
        return c.resetting;
      },
      get finished() {
        return c.finished;
      },
      get inLane() {
        return c.pit.inLane;
      },
    }),
  );

  /** The one thing the driver should know right now, most urgent first. */
  const warn = (dt: number): void => {
    const power = me.car.powertrain.state;
    const marshal = touching ? 'tap Marshal' : hands.device === 'pad' ? 'press Y' : `press ${keyLabel(hands.resetKey)}`;
    let message = '';
    let urgent = false;
    let filled: number | null = null;
    if (!me.pit.inLane) served = false;
    stuck = session.phase === 'racing' && !me.car.held && hands.throttle > 0.5 && me.car.speed < 0.3 ? stuck + dt : 0;
    const empty = needsStop(power.energy, energy.lapsLeft(power.energy), lapsToGo());
    pitCalled = !me.finished && !me.pit.servicing && (me.pit.inLane ? !served : empty);
    if (session.phase === 'countdown') message = solo ? '' : startNote(config, hands.throttle, me.penalty);
    else if (me.resetting > 0) message = `Marshal on the way: ${me.resetting.toFixed(1)} s`;
    else if (me.pit.servicing) {
      const fill = nitro ? fillState(energy.lapsLeft(power.energy), lapsToGo()) : { text: 'In your box: new pack going in', enough: false };
      message = fill.text;
      urgent = fill.enough;
      filled = me.pit.progress;
    } else if (me.finished) message = '';
    else if (me.pit.inLane && !served) {
      const d = me.pit.toBox;
      message = d > 0.55 ? `Stop in your box: ${d.toFixed(1)} m` : d < -0.55 ? 'Box missed: go round again' : 'Stop here';
      urgent = d <= 0.55 && d >= -0.55;
    } else if (me.car.upright < 0.2 && me.car.speed < 0.8) {
      message = `Rolled over: ${marshal} for a marshal`;
      urgent = true;
    } else if (me.wrongWay) {
      message = 'Wrong way';
      urgent = true;
    } else if (me.missedGate) {
      message = 'Missed a gate: go back to the track';
      urgent = true;
    } else if (stuck > 2) message = `Stuck? ${marshal} for a marshal`;
    // Not on the first metres, where everybody is still getting away.
    else if (session.time > 6 && hazardAhead(me.s, me.car.speed, length, others) !== null) message = 'Car stopped ahead';
    else if (empty) {
      message = nitro ? 'Low fuel: pit now' : 'Low battery: pit now';
      urgent = true;
    } else if (power.temperature >= power.warnTemperature) message = nitro ? 'Engine overheating: lift off' : 'Motor overheating: ease off';
    alert.hidden = message === '';
    alertText.set(message);
    alert.classList.toggle('is-urgent', urgent);
    progress.hidden = filled === null;
    if (filled !== null) progressFill.style.transform = `scaleX(${filled.toFixed(2)})`;
  };

  const events = (dt: number): void => {
    callLeft -= dt;
    if (callLeft <= 0) call.hidden = true;
    tickerLeft -= dt;
    if (tickerLeft <= 0) ticker.hidden = true;
    if (me.lastLapCalled && !lastLap && !solo && !me.finished) say('Last lap', 'is-go', 3, 3);
    lastLap = me.lastLapCalled;
    if (session.phase !== 'racing' || solo || practice) return;
    if (session.time >= nextCall) {
      const leaders = [...competitors].sort((a, b) => a.place - b.place).slice(0, 3);
      announce(`${Math.round(nextCall / 60)} minutes gone. ${leaders.map((c, i) => `${i + 1} ${shortName(c)}`).join(', ')}`, 6);
      nextCall += 120;
    }
    // Places shuffle in the first corner, and a staggered order is only a forecast.
    if (heat || me.finished || session.time < 5) shownPlace = me.place;
    else if (me.place === shownPlace) placeChanged = 0;
    else {
      placeChanged += dt;
      if (placeChanged > 0.6) {
        const up = me.place < shownPlace;
        shownPlace = me.place;
        say(`${up ? 'Up' : 'Down'} to P${me.place}`, up ? 'is-good' : 'is-bad', 1.4, 1);
      }
    }
  };

  return {
    update: ({ dt }) => {
      const visible = ctx.nav.current === 'race' || ctx.nav.current === 'tutorial';
      if (visible !== shown) {
        shown = visible;
        root.hidden = !visible;
        since = orderSince = 1;
        if (!visible) touch.release();
      }
      const wants = wantsTouch();
      if (wants !== touching) layout(wants);
      const hideTouch = !wants || (control.paused && !control.resuming);
      if (touch.node.hidden !== hideTouch) {
        touch.node.hidden = hideTouch;
        if (hideTouch) touch.release();
      }
      if (visible) {
        place();
        map.update(pitCalled);
      }
      since += dt;
      orderSince += dt;
      // Twenty updates a second is as fast as anyone reads.
      if (!visible || since < 0.05) return;
      const step = since >= 1 ? dt : since;
      since = 0;
      events(step);
      warn(step);
      clock();
      boards();
      gauges();
      if (orderSince >= 0.25 && !solo) {
        orderSince = 0;
        runningOrder();
      }
    },
    dispose: () => {
      for (const off of offs) off();
      touch.release();
      root.remove();
    },
  };
};
