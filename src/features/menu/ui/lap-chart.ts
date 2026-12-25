/** The race as a chart: a line for every car, from its place on the grid to its place at the end of each lap. */
import { el } from '@/shared';
import { carById, paintOf } from '@/features/cars';
import type { ResultRow, SessionConfig } from '@/features/race';
import { lapChart, turningPoint } from '../laps';

/** Height of a place in the chart, the line height of the names beside it. */
const ROW = 24;
const COUNT = ['no', 'one', 'two', 'three', 'four', 'five'];

const svg = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Readonly<Record<string, string | number>>, ...children: Node[]): SVGElementTagNameMap[K] => {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, String(value));
  node.append(...children);
  return node;
};

/** Null for a heat, where everybody races their own clock, and for a race without a second car or a second lap. */
export const lapChartOf = (config: SessionConfig, rows: readonly ResultRow[]): HTMLElement | null => {
  const lines = lapChart(rows);
  const laps = Math.max(...lines.map((l) => l.places.length - 1));
  if (config.start === 'staggered' || lines.length < 2 || laps < 2) return null;
  const y = (place: number): number => (place - 0.5) * ROW;
  // Widths follow the page, so x counts laps and only the strokes keep their size.
  const steady = { 'vector-effect': 'non-scaling-stroke' };
  const chart = svg('svg', { viewBox: `0 0 ${laps} ${lines.length * ROW}`, height: lines.length * ROW, preserveAspectRatio: 'none', role: 'img', 'aria-label': 'Place of every car at the end of each lap' });
  for (let lap = 1; lap < laps; lap++) chart.append(svg('line', { class: 'grid', x1: lap, x2: lap, y1: 0, y2: lines.length * ROW, ...steady }));
  const colourOf = (index: number): string => {
    const entry = config.entries[index];
    return entry ? paintOf(carById(entry.carId), entry.look).base : 'currentColor';
  };
  const mine = (index: number): boolean => config.entries[index]?.driver === 'player';
  // The player's line lies on top.
  for (const { index, places } of [...lines].sort((a, b) => Number(mine(a.index)) - Number(mine(b.index)))) {
    const points = places.map((place, lap) => `${lap},${y(place)}`).join(' ');
    chart.append(svg('polyline', { points, class: mine(index) ? 'is-me' : '', stroke: mine(index) ? 'var(--signal)' : colourOf(index), ...steady }));
    rows
      .find((r) => r.index === index)
      ?.lapLog.forEach((l, i) => {
        const at = y(places[i + 1] ?? 1);
        if (l.note === 'stop') chart.append(svg('line', { class: 'stop', x1: i + 1, x2: i + 1, y1: at, y2: at, ...steady }));
      });
  }
  const me = lines.find((l) => mine(l.index));
  const turn = me ? turningPoint(me.places) : null;
  const stops = rows.some((r) => r.stops > 0);
  const places = turn ? `${COUNT[Math.abs(turn.gained)] ?? Math.abs(turn.gained)} places` : '';
  const story = turn && `Lap ${turn.lap} ${turn.gained > 0 ? 'won' : 'cost'} you ${places}.`;
  return el(
    'section',
    {},
    el('h3', { text: 'Lap chart' }),
    el(
      'div',
      { class: 'lap-chart' },
      el(
        'ol',
        {},
        ...lines.map(({ index }) =>
          el('li', { class: mine(index) ? 'is-me' : '' }, el('i', { style: `background: ${mine(index) ? 'var(--signal)' : colourOf(index)}` }), config.entries[index]?.name.split(' ').at(-1) ?? ''),
        ),
      ),
      chart,
      el('div', { class: 'laps-axis' }, el('span', { text: 'Grid' }), el('span', { text: `Lap ${laps}` })),
    ),
    (story || stops) && el('p', { class: 'field-note', text: [story, stops && 'A dot is a pit stop.'].filter(Boolean).join(' ') }),
  );
};
