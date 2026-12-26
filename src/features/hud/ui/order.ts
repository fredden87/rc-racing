import type { Competitor, Session } from '@/features/race';
import { teamOf, teamTable } from '@/features/race';
import { paintOf } from '@/features/cars';
import { el, formatTime, ordinal } from '@/shared';
import { byBestLap, lastIn, shortName } from '../timing';
import { text } from './text';

export interface OrderBoard {
  readonly node: HTMLElement;
  /** How the driver's team stands. Null when it is everybody for themselves. */
  readonly team: HTMLElement | null;
  update(): void;
  /** Where the driver stands on it, from 1. */
  place(): number;
}

/** The order of the field with the gaps to its leader. `practice` goes by the quickest laps instead. */
export const createOrderBoard = (session: Session, me: Competitor, heat: boolean, practice: boolean): OrderBoard => {
  const { competitors } = session;
  const solo = competitors.length === 1;
  const sorted = [...competitors];
  const rows = (solo ? [] : competitors).map(() => {
    const place = text('');
    const name = text('');
    const paint = el('i', { class: 'hud-paint' });
    const stops = text('hud-stops');
    const gap = text('');
    return { node: el('li', {}, place.node, paint, name.node, stops.node, gap.node), paint, place, name, stops, gap };
  });
  const node = el('ol', { class: 'hud-order hud-box' }, ...rows.map((r) => r.node));
  node.hidden = solo;

  const { teams } = session.config;
  const mine = teams && teamOf(teams, me.index);
  const rank = text('');
  const points = text('');
  const team = mine ? el('div', { class: 'hud-team hud-box' }, el('span', { class: 'hud-label', text: 'Team' }), rank.node, points.node) : null;
  const updateTeam = (): void => {
    if (!teams || !mine) return;
    const table = teamTable(teams, (i) => competitors[i]?.place ?? 0);
    const at = table.findIndex((s) => s.team === mine);
    const own = table[at];
    if (!own) return;
    rank.set(ordinal(own.rank));
    const other = table[at === 0 ? 1 : 0];
    const gap = Math.abs((other?.points ?? 0) - own.points);
    points.set(`${own.points} pts, ${gap === 0 ? 'level' : at === 0 ? `+${gap}` : `-${gap}`}`);
  };

  /** The gap shown on the row above: whoever got past since the last gate is not further back than the car behind. */
  let above = 0;
  const gapTo = (car: Competitor, leader: Competitor): string => {
    if (car.out !== null) return 'Out';
    if (car === leader) return car.finished ? formatTime((car.finishTime ?? 0) + car.penalty, 1) : 'Lead';
    if (car.finished && leader.finished) {
      if (car.lap < leader.lap) return `+${leader.lap - car.lap}L`;
      return `+${((car.finishTime ?? 0) + car.penalty - (leader.finishTime ?? 0) - leader.penalty).toFixed(1)}`;
    }
    const gap = session.gap(car.index, leader.index);
    if (!gap) return '';
    if (gap.laps > 0) return `+${gap.laps}L`;
    // Cars in a heat run against their own clocks, so their order is not one on the road.
    if (!heat) above = Math.max(above, gap.seconds);
    return `+${(heat ? gap.seconds : above).toFixed(1)}`;
  };

  const update = (): void => {
    updateTeam();
    sorted.sort(practice ? byBestLap : (a, b) => a.place - b.place);
    const leader = sorted[0] as Competitor;
    above = 0;
    const last = session.config.knockout ? lastIn(competitors) : null;
    rows.forEach((row, i) => {
      const car = sorted[i] as Competitor;
      row.node.classList.toggle('is-me', car === me);
      row.node.classList.toggle('is-mate', car !== me && mine?.cars.includes(car.index) === true);
      row.node.classList.toggle('is-out', car.out !== null);
      row.node.classList.toggle('is-last', car === last);
      row.place.set(String(practice ? i + 1 : car.place));
      row.paint.style.background = paintOf(car.spec, car.entry.look).base;
      row.name.set(shortName(car));
      // Who has stopped and who has yet to: without it the order of a long race says little.
      const { stops, inLane } = car.pit;
      row.stops.node.hidden = stops === 0;
      row.stops.set(`${stops} ${stops === 1 ? 'stop' : 'stops'}`);
      const gap = practice ? (car.bestLap === null ? 'No lap' : formatTime(car.bestLap)) : gapTo(car, leader);
      // In a handicap whoever still stands on the grid has a time to wait, not a gap.
      const wait = session.startsIn(car.index);
      row.gap.set(car.finished ? gap : wait > 0 ? `in ${Math.ceil(wait)} s` : inLane ? 'Pit' : car.resetting > 0 ? 'Off' : gap);
    });
  };

  return { node, team, update, place: () => sorted.indexOf(me) + 1 };
};
