import { el, formatTime, ordinal } from '@/shared';
import type { ClubRanking, RankingMove } from '@/features/progression';
import { nextGoal, ProgressionService, RankingService } from '@/features/progression';
import type { LapLog, ResultRow } from '@/features/race';
import { driverName, teamsAfter } from '@/features/race';
import { ReplayService } from '@/features/replay';
import type { Outcome } from '@/features/sponsors';
import { SponsorService } from '@/features/sponsors';
import { trackById } from '@/features/tracks';
import { betterField, gapText, outpaced } from '../event';
import { RUNGS } from '../ladder';
import { isSlow, readLaps } from '../laps';
import { raceStory } from '../story';
import { lapChartOf } from './lap-chart';
import { legsTable, standingsTable } from './championship-screen';
import { teamSheet } from './team-sheet';
import type { ScreenBuilder } from './env';
import { nameplate } from './nameplate';
import type { ResultSheet } from './flow';

const title = ({ config, championship, club }: ResultSheet): string => {
  if (club) return config.start === 'staggered' ? `${club.name}: qualifying heat` : club.name;
  if (!championship) return config.start === 'staggered' ? 'Qualifying heat' : (config.title ?? 'Race result');
  const { before } = championship;
  const round = `${before.def.name}, round ${before.round + 1}`;
  if (before.stage === 'qualifying') return `${round}: qualifying`;
  return before.def.scoring === 'legs' ? `${round}: A main leg ${before.leg + 1}` : `${round}: main`;
};

const table = (sheet: ResultSheet, rows: readonly ResultRow[]): HTMLElement => {
  const heat = sheet.config.start === 'staggered';
  const starts = sheet.config.headStarts;
  const fastest = Math.min(...rows.map((r) => r.bestLap ?? Infinity));
  const head: [string, string][] = [
    [heat ? 'Grid' : 'Pos', ''],
    ['No', 'optional'],
    ['Driver', 'grow'],
    ['Laps', ''],
    ['Time / gap', ''],
    ['Best lap', ''],
    ['Average', 'optional'],
    ['Consistency', 'optional'],
    ...(starts ? [['Started', 'optional'] as [string, string]] : []),
    ['Stops', 'optional'],
    ['Penalty', 'optional'],
  ];
  return el(
    'table',
    { class: 'sheet' },
    el('thead', {}, el('tr', {}, ...head.map(([label, cls]) => el('th', { class: cls, text: label })))),
    el(
      'tbody',
      {},
      ...rows.map((row) => {
        const entry = sheet.config.entries[row.index];
        const { average, consistency } = readLaps(row.lapLog);
        return el(
          'tr',
          { class: row.isPlayer ? 'is-me' : entry?.driver === 'guest' ? 'is-guest' : '' },
          el('td', { text: String(row.place) }),
          el('td', { class: 'optional', text: String(entry?.look.number ?? '') }),
          el('td', { class: 'grow' }, row.name, el('small', { text: entry?.power === 'nitro' ? 'N' : 'E', title: entry?.power === 'nitro' ? 'Nitro' : 'Electric' })),
          el('td', { text: String(row.laps) }),
          el('td', { text: gapText(row, rows) }),
          el('td', { class: row.bestLap === fastest ? 'is-fastest' : '', text: formatTime(row.bestLap) }),
          el('td', { class: 'optional', text: average === null ? '-' : formatTime(average) }),
          el('td', { class: 'optional', text: consistency === null ? '-' : `${consistency.toFixed(1)}%` }),
          starts && el('td', { class: 'optional', text: `+${(starts[row.index] ?? 0).toFixed(1)}` }),
          el('td', { class: 'optional', text: String(row.stops) }),
          el('td', { class: 'optional', text: row.penalty > 0 ? `+${row.penalty} s` : '-' }),
        );
      }),
    ),
  );
};

const names = (list: readonly string[]): string => (list.length < 2 ? (list[0] ?? '') : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`);

/** What the race did to the player's place on the club ranking. */
const rankingLine = ({ from, to, points, passed, lostTo }: RankingMove, table: ClubRanking['table']): HTMLElement => {
  const next = table[to - 2];
  const mine = table[to - 1];
  const goal = next && mine ? `${next.points - mine.points} behind ${next.name}.` : 'Everybody is behind you.';
  const news = to < from ? `You pass ${names(passed)}.` : to > from ? `${names(lostTo)} ${lostTo.length > 1 ? 'pass' : 'passes'} you.` : goal;
  return el(
    'p',
    { class: `ranking-move ${to < from ? 'is-up' : to > from ? 'is-down' : ''}` },
    el('span', { text: 'Club ranking' }),
    el('b', { text: ordinal(to) }),
    el('span', { text: `${points >= 0 ? '+' : ''}${points} points. ${news}` }),
  );
};

const SPONSOR_MOOD: Readonly<Record<Outcome['kind'], string>> = { met: 'is-up', good: 'is-up', missed: '', over: 'is-down', uncounted: '' };

/** What the race did for the deal with a sponsor. */
const sponsorLine = ({ brand, kind, text }: Outcome): HTMLElement =>
  el('p', { class: `sponsor-move ${SPONSOR_MOOD[kind]}` }, nameplate(brand), el('span', { text }));

const REASON: Readonly<Record<LapLog['note'], string>> = { clean: '', stop: ', with the pit stop', marshal: ', waiting for a marshal' };
const NOTE: Readonly<Record<LapLog['note'], string>> = { clean: '', stop: 'Pit', marshal: 'Marshal' };

/** Every lap of a driver, as on the sheet a club prints after a race. */
const lapSheet = (row: ResultRow, heading: string): HTMLElement | null => {
  if (row.lapLog.length === 0) return null;
  const { average, consistency, worst } = readLaps(row.lapLog);
  return el(
    'section',
    {},
    el('h3', { text: heading }),
    el(
      'ol',
      { class: 'laps' },
      ...row.lapLog.map((l, i) =>
        el(
          'li',
          { class: l.time === row.bestLap ? 'is-best' : i > 0 && isSlow(l.time, average) ? 'is-slow' : '' },
          el('small', { text: `${i + 1} ${NOTE[l.note]}` }),
          el('b', { text: formatTime(l.time, 2) }),
        ),
      ),
    ),
    average !== null &&
      el('p', { class: 'field-note', text: `Average ${formatTime(average)}${consistency === null ? '' : `, consistency ${consistency.toFixed(1)}%`}. ${worst ? `Lap ${worst.lap} cost ${worst.loss.toFixed(1)} s${REASON[worst.note]}.` : 'No lap thrown away.'}` }),
  );
};

export const resultsScreen: ScreenBuilder = (env, root) => {
  const { ctx, kit, flow } = env;
  const sheet = flow.results;
  if (!sheet) {
    queueMicrotask(() => {
      if (ctx.nav.current === 'results') flow.leaveTo('menu');
    });
    return { back: null };
  }
  const rows = [...sheet.rows].sort((a, b) => a.place - b.place);
  const me = rows.find((r) => r.isPlayer);
  const heat = sheet.config.start === 'staggered';
  const series = sheet.championship;
  const over = series !== null && series.after.round >= series.after.def.rounds.length;
  const button = (label: string, key: string, act: () => void): HTMLElement => kit.button(label, act, { key });

  const guest = rows.find((r) => sheet.config.entries[r.index]?.driver === 'guest');
  /** With a friend at the wheel next to you, who beat whom is the news. */
  const duel = me && guest ? (me.place < guest.place ? `${me.name} beats ${guest.name}` : `${guest.name} beats ${me.name}`) : null;
  const teams = sheet.config.teams ? teamsAfter(sheet.config.teams, rows) : null;
  const ours = teams?.find((t) => me && t.team.cars.includes(me.index));
  const headline = (ours && (ours.rank === 1 ? 'Your team wins' : `Your team is ${ordinal(ours.rank)}`)) ?? duel ?? (!me ? 'Result' : heat ? `You qualified P${me.place}` : me.laps === 0 ? 'You did not finish' : `You finished ${ordinal(me.place)}`);
  const story = heat || guest ? null : raceStory(rows);
  const earned = sheet.earned;
  const total = earned.reduce((sum, i) => sum + i.amount, 0);
  const wallet = ctx.services.get(ProgressionService);
  const goal = nextGoal(wallet);
  const move = ctx.services.get(RankingService).last;
  const sponsor = ctx.services.get(SponsorService).last;
  const pay = el(
    'section',
    { class: 'pay' },
    el('h3', { text: 'Credits' }),
    el(
      'ul',
      {},
      ...earned.map((i) => el('li', {}, el('span', { text: i.label }), el('b', { text: `+${i.amount}` }))),
      earned.length === 0 && el('li', {}, el('span', { text: 'Nothing this time' }), el('b', { text: '+0' })),
      el('li', { class: 'pay-total' }, el('span', { text: `Earned. Balance ${wallet.credits}` }), el('b', { text: `+${total}` })),
    ),
    goal &&
      el(
        'div',
        { class: 'goal' },
        el('span', { text: goal.missing > 0 ? `${goal.missing} more for the ${goal.car.name}` : `Enough for the ${goal.car.name}: it waits in the garage` }),
        el('i', { style: `width: ${Math.round((100 * Math.min(wallet.credits, goal.car.price)) / goal.car.price)}%` }),
      ),
  );

  const lower = sheet.ladder && sheet.config.title !== RUNGS.at(-1)?.name;
  const field = sheet.config.mode === 'quick' && !heat && !guest && !sheet.ladder ? betterField(sheet.config.difficulty, rows) : null;
  const advice =
    field &&
    el(
      'p',
      { class: 'advice' },
      me?.place === 1 ? `You beat the ${sheet.config.difficulty} field. ` : `The ${sheet.config.difficulty} field is a good deal quicker for now. `,
      button(`Race the ${field} field`, 'field', () => {
        env.choose({ difficulty: field });
        flow.again(field);
      }),
    );

  const coaching =
    !field &&
    !guest &&
    sheet.config.mode === 'quick' &&
    !heat &&
    sheet.config.difficulty === 'easy' &&
    outpaced(rows) &&
    el(
      'p',
      { class: 'advice' },
      ctx.settings.choice('driving.line') === 'off'
        ? 'Were the others too quick? The racing line in the settings shows where to brake. '
        : 'Were the others too quick? Lift where the line ahead turns orange, and let the car roll through the bend. ',
      button('Practise here alone', 'practice', () => flow.leaveTo('setup', { mode: 'practice' })),
      button('How to drive', 'lesson', () => flow.leaveTo('tutorial')),
    );

  let primary: HTMLElement;
  if (series) {
    if (over) primary = button('Final standings', 'standings', () => flow.leaveTo('championship'));
    else {
      const label = series.before.stage === 'qualifying' ? 'Go to the main' : series.after.stage === 'main' ? 'Next leg' : 'Next round';
      primary = button(label, 'next', () => flow.startChampionship());
    }
  } else if (sheet.main) primary = button(`Go to the ${sheet.main.title ?? 'main'}`, 'main', () => flow.startMain());
  else if (sheet.config.mode === 'championship') primary = button('Standings', 'standings', () => flow.leaveTo('championship'));
  else primary = button(sheet.ladder ? 'Start again' : 'Race again', 'again', () => flow.again());
  primary.classList.add('btn-primary');
  primary.dataset['main'] = '';

  root.append(
    el(
      'div',
      { class: 'page page-results' },
      el('header', { class: 'page-head' }, el('h2', { text: title(sheet) }), el('span', { class: 'foot-note', text: sheet.trackName })),
      el(
        'div',
        { class: 'page-body', attrs: { 'data-scroll': '' } },
        el('p', { class: 'headline', text: headline }),
        story && el('p', { class: 'story', text: teams && me ? `You finished ${ordinal(me.place)}. ${story}` : story }),
        heat && el('p', { class: 'field-note', text: 'This order is the grid for the main.' }),
        lower && el('p', { class: 'field-note', text: sheet.main ? `The first two move up. You start the ${sheet.main.title} from the back.` : 'The first two move up, so your meeting ends here.' }),
        !heat && !guest && me && me.time === null && me.laps > 0 && el('p', { class: 'field-note', text: 'The race closed before you were round again. Every lap you completed counts.' }),
        move && rankingLine(move, ctx.services.get(RankingService).table),
        sponsor && !heat && sponsorLine(sponsor),
        advice,
        coaching,
        teams && me && teamSheet(teams, rows, me.index),
        table(sheet, rows),
        el(
          'div',
          { class: 'columns' },
          pay,
          lapChartOf(sheet.config, rows),
          me && lapSheet(me, guest ? `Laps of ${me.name}` : 'Your laps'),
          guest && lapSheet(guest, `Laps of ${guest.name}`),
          series &&
            series.before.stage === 'main' &&
            (series.after.legs.length > 0
              ? el('section', {}, el('h3', { text: 'This round, lowest leads' }), legsTable(series.after, driverName(ctx.settings)))
              : el('section', {}, el('h3', { text: over ? 'Final standings' : 'Championship points' }), standingsTable(series.after, driverName(ctx.settings)))),
        ),
      ),
      el(
        'footer',
        { class: 'page-foot' },
        ctx.services.get(ReplayService).available && button('Replay', 'replay', () => ctx.nav.go('replay')),
        series && !over && button('Standings', 'standings', () => flow.leaveTo('championship')),
        sheet.config.mode === 'quick' && !sheet.main && button('Marshal the next heat', 'duty', () => flow.startDuty(trackById(sheet.config.trackId), sheet.config.time, sheet.config.weather ?? 'dry')),
        button('Garage', 'garage', () => flow.leaveTo('garage')),
        button('Menu', 'menu', () => flow.leaveTo('menu')),
        primary,
      ),
    ),
  );
  env.input.focus();
  return { back: null };
};
