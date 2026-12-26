import type { ResultRow, TeamStanding } from '@/features/race';
import { el, ordinal } from '@/shared';

/** The teams in order, with who drove for them and what each place was worth. */
export const teamSheet = (table: readonly TeamStanding[], rows: readonly ResultRow[], mine: number): HTMLElement =>
  el(
    'table',
    { class: 'sheet team-sheet' },
    el('thead', {}, el('tr', {}, ...(['Pos', 'Team', 'Drivers', 'Points'] as const).map((text) => el('th', { class: text === 'Drivers' ? 'grow' : text === 'Team' ? 'team' : '', text })))),
    el(
      'tbody',
      {},
      ...table.map(({ team, rank, points }) => {
        const drivers = rows.filter((r) => team.cars.includes(r.index)).map((r) => `${r.name} ${r.laps > 0 ? ordinal(r.place) : 'did not finish'}`);
        return el(
          'tr',
          { class: team.cars.includes(mine) ? 'is-me' : '' },
          el('td', { text: String(rank) }),
          el('td', { class: 'team', text: team.name }),
          el('td', { class: 'grow', text: drivers.join(', ') }),
          el('td', { text: String(points) }),
        );
      }),
    ),
  );
