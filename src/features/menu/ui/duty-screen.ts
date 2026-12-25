import { el } from '@/shared';
import type { DutyNote } from '@/features/marshal-duty';
import { FAULT, MarshalDutyService } from '@/features/marshal-duty';
import { ProgressionService } from '@/features/progression';
import type { ScreenBuilder } from './env';

const HAPPENED: Readonly<Record<Exclude<DutyNote['kind'], 'back'>, string>> = {
  late: 'Left to the posts',
  boots: 'Hit your boots',
  hasty: 'Set down in the way of another',
};

/** What the club says to a marshal after the shift. */
const verdict = (back: number, late: number, faults: number, mean: number | null): string => {
  if (back === 0) return late > 0 ? 'The posts did your work' : 'A quiet shift';
  if (faults > back / 3) return 'Quick feet, but look before you step in';
  if (mean !== null && mean <= 5 && late === 0) return 'The beginners want you every time';
  return late > back / 2 ? 'Too many cars had to wait' : 'A good shift';
};

/** After marshal duty: what became of every car that needed help. */
export const dutyScreen: ScreenBuilder = (env, root) => {
  const { ctx, kit, flow } = env;
  const duty = ctx.services.get(MarshalDutyService);
  const { last } = duty;
  if (!last) {
    queueMicrotask(() => {
      if (ctx.nav.current === 'duty') flow.leaveTo('menu');
    });
    return { back: null };
  }
  const { session, tally, notes, record, earned } = last;
  const { config, track } = session;
  const button = (label: string, key: string, act: () => void): HTMLElement => kit.button(label, act, { key });
  const again = button('Another heat', 'again', () => flow.startDuty(track.def, config.time, config.weather ?? 'dry'));
  again.classList.add('btn-primary');
  again.dataset['main'] = '';
  const row = (note: DutyNote): HTMLElement => {
    const entry = config.entries[note.index];
    const points = note.kind === 'back' ? `+${note.points}` : note.kind === 'late' ? '0' : `-${FAULT}`;
    return el(
      'tr',
      {},
      el('td', { text: String(entry?.look.number ?? '') }),
      el('td', { class: 'grow', text: entry?.name ?? '' }),
      el('td', { text: note.kind === 'back' ? `${note.word}, ${note.seconds.toFixed(1)} s` : HAPPENED[note.kind] }),
      el('td', { text: points }),
    );
  };
  const fact = (label: string, value: string): Node[] => [el('dt', { text: label }), el('dd', { text: value })];
  root.append(
    el(
      'div',
      { class: 'page page-results' },
      el('header', { class: 'page-head' }, el('h2', { text: 'Marshal duty' }), el('span', { class: 'foot-note', text: track.def.name })),
      el(
        'div',
        { class: 'page-body', attrs: { 'data-scroll': '' } },
        el('p', { class: 'headline', text: verdict(tally.back, tally.late, tally.faults, tally.mean) }),
        el(
          'div',
          { class: 'columns' },
          el(
            'section',
            { class: 'pay' },
            el('h3', { text: 'Your shift' }),
            el(
              'dl',
              { class: 'facts' },
              ...fact('Points', `${tally.points}${record ? ', your best shift' : `, best ${duty.best}`}`),
              ...fact('Cars back', String(tally.back)),
              ...fact('Left to the posts', String(tally.late)),
              ...(tally.mean === null ? [] : fact('A car stood for', `${tally.mean.toFixed(1)} s on average`)),
              ...(tally.quickest === null ? [] : fact('Quickest', `${tally.quickest.toFixed(1)} s`)),
            ),
            el('h3', { text: 'Credits' }),
            el(
              'ul',
              {},
              ...earned.map((i) => el('li', {}, el('span', { text: i.label }), el('b', { text: `+${i.amount}` }))),
              el('li', { class: 'pay-total' }, el('span', { text: `Earned. Balance ${ctx.services.get(ProgressionService).credits}` }), el('b', { text: `+${earned.reduce((sum, i) => sum + i.amount, 0)}` })),
            ),
          ),
          notes.length > 0 &&
            el('section', {}, el('h3', { text: 'Every call' }), el('table', { class: 'sheet' }, el('thead', {}, el('tr', {}, ...['Car', 'Driver', 'What happened', 'Points'].map((text, i) => el('th', { class: i === 1 ? 'grow' : '', text })))), el('tbody', {}, ...notes.map(row)))),
        ),
      ),
      el('footer', { class: 'page-foot' }, button('Menu', 'menu', () => flow.leaveTo('menu')), button('Race yourself', 'race', () => flow.leaveTo('setup', { mode: 'quick' })), again),
    ),
  );
  env.input.focus();
  return { back: null };
};
