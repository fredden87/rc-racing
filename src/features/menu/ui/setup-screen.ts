import { clamp, el, filePicker, formatTime, saveFile } from '@/shared';
import type { Difficulty } from '@/features/ai-drivers';
import { carById, CARS } from '@/features/cars';
import { GarageService } from '@/features/garage';
import { MarshalDutyService } from '@/features/marshal-duty';
import { bestChassis, bestTire, bestTune, expectedStops, localAt, runtime } from '@/features/race';
import { surfaceAt, surfaceIndex } from '@/features/surfaces';
import { marksOf, TimeTrialService, tryOut } from '@/features/time-trial';
import type { TimeOfDay } from '@/features/tracks';
import type { Weather } from '@/features/surfaces';
import { ownTracks, snows, TRACKS, weathersOf } from '@/features/tracks';
import type { EventMode, Length } from '../event';
import { formatFor, opponentRange, HEAT_SECONDS, planEvent, raceLimit, weatherFor, weatherOptions } from '../event';
import { MOVE_UP, RUNGS } from '../ladder';
import type { ScreenBuilder } from './env';
import { redraw } from './env';
import { drawPlan } from './plan';
import { swapTires, tireName } from './tyres';

const TITLES: Record<EventMode, string> = { quick: 'Quick race', trial: 'Time trial', practice: 'Free practice' };
const DUTY_RULES = [
  'Beginners race for two and a half minutes. Whoever is upside down, stuck or lost needs you.',
  'Run to the car: you pick it up by yourself. Take it to the ring where it left the track.',
  'Running cars have right of way. Look before you step in, and never stand on the track.',
  'After ten seconds the nearest post sees to the car, and you get nothing for it.',
];
const WEATHER_NOTES: Readonly<Record<Weather, string | undefined>> = {
  dry: undefined,
  wet: 'Slicks float and clay turns greasy, but wet sand packs down hard. Rivals change their tyres: check yours.',
  drying: 'It starts soaked and ends dry. The line you all drive dries first, beside it there is less grip. The tyres advised are the best over the whole race, and at a pit stop your crew fits better ones.',
  shower: 'Dry at the start, until the rain comes after a third of the race. The tyres advised are the best over the whole race, and at a pit stop your crew fits better ones.',
};
const SNOW_NOTE = 'It starts on rolled snow. After a third of the race it begins to snow, and fresh snow buries the polished line: less grip, longer braking.';

/** In the order of the day. A track lists the time it looks best at first. */
const TIMES: readonly TimeOfDay[] = ['morning', 'noon', 'dusk', 'night'];
const TIME_NAMES: Record<TimeOfDay, string> = { morning: 'Morning', noon: 'Noon', dusk: 'Dusk', night: 'Night' };
/** Two at one machine: where their hands go. */
const GUEST_NOTE = 'The screen splits in two. Player 1 drives with W A S D, player 2 with the arrow keys and right Shift for the marshal, or with a gamepad. Two gamepads: one each.';
const FIELD_NOTES: Record<Difficulty, string> = {
  easy: 'Club newcomers, from the quick one to the first-timer. They leave room.',
  medium: 'Club regulars. The slowest of them laps like the quickest newcomer.',
  hard: 'Finalists. Few mistakes, they defend, and their motors are set up for the length of the race.',
};
const ASSISTS = [
  { value: 0, label: 'Off' },
  { value: 0.5, label: 'Some' },
  { value: 1, label: 'Full' },
];

/** What to do with the engine for a race of this length. */
const TUNES = {
  electric: { 0: 'Kit, or pack and motor suffer', 0.5: 'Half advanced', 1: 'Fully advanced' },
  nitro: { 0: 'Kit, or it overheats', 0.5: 'Half lean', 1: 'Fully lean' },
} as const;

export const setupScreen: ScreenBuilder = (env, root, params) => {
  const { ctx, kit, flow } = env;
  /** Marshal duty only needs a place and its weather: on foot nobody asks for the car. */
  const duty = params['mode'] === 'duty';
  const mode: EventMode = duty ? 'practice' : params['mode'] === 'trial' || params['mode'] === 'practice' ? params['mode'] : 'quick';
  const back = (): void => ctx.nav.go(params['from'] === 'records' ? 'records' : 'menu');

  /** What came of the last file opened here. */
  let news = '';

  const render = (): Node[] => {
    const choices = env.choices();
    const own = ownTracks();
    const track = [...TRACKS, ...own].find((t) => t.id === choices.trackId) ?? TRACKS[0];
    if (!track) return [];
    const time = track.times.includes(choices.time) ? choices.time : (track.times[0] ?? 'noon');
    const weather = weatherFor(mode, track, choices.weather);
    const ride = flow.ride();
    const car = carById(ride.carId);
    const limit = raceLimit(track, choices.length);
    const format = formatFor(choices);
    const ladder = mode === 'quick' && format === 'ladder';
    /** The field raced first. */
    const difficulty = ladder ? RUNGS[0].difficulty : choices.difficulty;
    const plan = drawPlan(track);
    const pick = <K extends keyof typeof choices>(key: K) => (value: (typeof choices)[K]): void => {
      news = '';
      env.choose({ [key]: value });
      redraw(env, root, render);
    };

    const trackList = el(
      'div',
      { class: 'track-list', attrs: { role: 'group', 'aria-label': 'Track', 'data-scroll': '' } },
      ...[...TRACKS, ...own].map((t) =>
        kit.button(
          [el('b', { text: t.name }), el('small', { text: t.place })],
          () => pick('trackId')(t.id),
          { class: 'track-item', key: `track:${t.id}`, pressed: t.id === track.id },
        ),
      ),
      kit.button(
        [el('b', { text: own.includes(track) ? 'Change this layout' : 'Draw your own' }), el('small', { text: 'At the drawing board' })],
        () => flow.leaveTo('track-builder', own.includes(track) ? { layout: track.id } : {}),
        { class: 'track-item btn-quiet', key: 'draw' },
      ),
    );

    const trials = ctx.services.get(TimeTrialService);
    const best = (power: 'electric' | 'nitro', label: string): Node[] => {
      const record = trials.record(track.id, power);
      return [
        el('dt', { text: label }),
        el('dd', { text: record ? `${formatTime(record.time)}  ${carById(record.carId).name}` : 'No time yet' }),
      ];
    };
    const shifts = ctx.services.get(MarshalDutyService);
    const ghost = ctx.settings.choice('trial.ghost');
    if (mode === 'trial') tryOut(plan.track, ride.power);
    const marks = marksOf(track.id, ride.power);
    const friend = mode === 'trial' ? trials.friend(track.id, ride.power) : null;
    /** The club's lap board for the power chosen, with the player's best among the marks. */
    const board = (): Node => {
      const record = trials.record(track.id, ride.power);
      const lines = marks.map((m) => ({ name: m.name, car: carById(m.carId).name, time: m.time, me: false, note: record && record.time < m.time ? 'Beaten' : m.prize > 0 ? `${m.prize} credits` : '' }));
      if (friend) lines.push({ name: 'A friend', car: carById(friend.carId).name, time: friend.time, me: false, note: record && record.time < friend.time ? 'Beaten' : '' });
      if (record) lines.push({ name: 'You', car: carById(record.carId).name, time: record.time, me: true, note: '' });
      lines.sort((a, b) => a.time - b.time);
      if (lines.length === 0) return kit.field('Lap board', el('p', { class: 'field-note', text: 'Nobody has a time on this layout yet. Yours will be the first, and the ghost to beat.' }));
      return el(
        'table',
        { class: 'sheet lap-board' },
        el('caption', { text: `Lap board, ${ride.power}` }),
        el('tbody', {}, ...lines.map((l) => el('tr', { class: l.me ? 'is-me' : '' }, el('td', { class: 'grow' }, l.name, el('small', { text: l.car })), el('td', { text: l.note }), el('td', { text: formatTime(l.time) })))),
      );
    };
    /** Laps travel between players as small files: this one's best goes out, a friend's comes in as a ghost. */
    const challenge = (): Node => {
      const open = filePicker(
        (text) => {
          try {
            const lap = trials.openLap(text);
            ctx.services.get(GarageService).setPower(ride.carId, lap.power);
            ctx.settings.set('trial.ghost', 'friend');
            env.choose({ trackId: lap.trackId });
            news = 'Your friend is on the board and drives the ghost.';
            kit.sound('accept');
          } catch (error) {
            news = error instanceof Error ? error.message : 'That file holds no lap.';
            kit.sound('deny');
          }
          redraw(env, root, render);
        },
        () => {
          news = 'That file could not be read.';
          redraw(env, root, render);
        },
      );
      const mine = trials.record(track.id, ride.power);
      const send = (): void => {
        const lap = trials.packLap(track.id, ride.power);
        if (lap && mine) saveFile(`tenths-${track.id}-${ride.power}-${mine.time.toFixed(3)}.json`, lap);
      };
      return kit.field(
        'Challenge a friend',
        el('div', { class: 'actions' }, mine && kit.button('Save my lap', send, { key: 'lap-save' }), kit.button("Open a friend's lap", () => open.click(), { key: 'lap-open' }), open),
        news || (mine ? (own.includes(track) ? 'Your best lap as a small file. To open it a friend needs the layout too: save that at the drawing board.' : 'Your best lap as a small file to send. Theirs becomes a ghost here.') : 'Drive a lap to have one to send. Theirs becomes a ghost here.'),
      );
    };
    const tune = bestTune(ride, track, mode === 'quick' ? limit : { kind: 'open' }, difficulty, weather);
    const mine = ride.power === 'nitro' ? ride.setup.needle : ride.setup.timing;
    const suited = bestTire(track, weather);
    const fitted = flow.ride().setup.tire;
    const local = mode === 'quick' && !ladder ? localAt(track.id) : null;
    const preview = el(
      'section',
      { class: 'setup-preview' },
      plan.node,
      el('p', { class: 'blurb', text: track.blurb }),
      el(
        'dl',
        { class: 'facts' },
        el('dt', { text: 'Surface' }),
        el('dd', { text: surfaceAt(surfaceIndex(track.surface)).name }),
        el('dt', { text: 'Lap' }),
        el('dd', { text: `${Math.round(plan.length)} m` }),
        ...(duty
          ? [el('dt', { text: 'Best shift' }), el('dd', { text: shifts.best > 0 ? `${shifts.best} points` : 'None yet' }), el('dt', { text: 'Cars put back' }), el('dd', { text: String(shifts.cars) })]
          : [
              el('dt', { text: 'Quickest tyre' }),
              el('dd', { text: fitted === suited ? `${tireName(suited)}, fitted` : `${tireName(suited)}. You run ${tireName(fitted)}.` }),
              el('dt', { text: 'Chassis' }),
              el('dd', { text: bestChassis(track) }),
              el('dt', { text: ride.power === 'nitro' ? 'Needle' : 'Motor timing' }),
              el('dd', { text: `${TUNES[ride.power][tune]}${mine === tune ? ', set' : ''}` }),
            ]),
        ...(local ? [el('dt', { text: 'Home track of' }), el('dd', { text: local })] : []),
        ...(mode === 'trial' || duty ? [] : [...best('electric', 'Best electric'), ...best('nitro', 'Best nitro')]),
      ),
      !duty && swapTires(env, suited, () => redraw(env, root, render)),
    );

    const lengths: { value: Length; label: string }[] = [
      { value: '2m', label: '2 min' },
      { value: '5m', label: '5 min' },
      { value: '10m', label: '10 min' },
    ];
    const laps: { value: Length; label: string }[] = (['short', 'normal', 'long'] as const).map((size) => ({
      value: size,
      label: `${track.laps[size]} laps`,
    }));
    const stops = expectedStops(ride, track, limit, difficulty, weather);
    const lasts = `${ride.power === 'nitro' ? 'A tank' : 'A pack'} lasts about ${Math.round(runtime(ride, track, difficulty, weather) / 60)} min`;
    const pitHint = stops === 0 ? `No pit stop expected.` : `${lasts}: expect ${stops === 1 ? 'a pit stop' : `${stops} pit stops`}.`;
    const steering = ctx.settings.number('driving.steering');
    const assistLevel = steering === ctx.settings.number('driving.stability') ? steering : null;

    const options = el(
      'section',
      { class: 'setup-options' },
      duty && kit.field('What a marshal does', el('ul', { class: 'rules' }, ...DUTY_RULES.map((text) => el('li', { text })))),
      mode === 'trial' && board(),
      mode === 'trial' &&
        kit.field(
          'Ghost',
          kit.segmented('ghost', [...(marks.length > 0 ? [{ value: 'mark', label: 'Next mark' }] : []), { value: 'best', label: 'Your best' }, ...(friend ? [{ value: 'friend', label: 'A friend' }] : []), { value: 'off', label: 'None' }], (ghost === 'friend' && !friend) || ghost === 'mark' ? (marks.length > 0 ? 'mark' : 'best') : ghost, (v) => {
            ctx.settings.set('trial.ghost', v);
            redraw(env, root, render);
          }),
          `${marks.length > 0 ? 'The next mark is driven by a club member in the car named on the board. ' : ''}On the map the lap turns green where you gain on the ghost and red where you lose.`,
        ),
      mode === 'trial' && challenge(),
      kit.field('Time of day', kit.segmented('time', TIMES.filter((t) => track.times.includes(t)).map((t) => ({ value: t, label: TIME_NAMES[t] })), time, pick('time')), time === 'dusk' ? 'The light goes while you race: after nine minutes the first stars are out.' : undefined),
      mode !== 'trial' &&
        weathersOf(track).length > 1 &&
        kit.field(
          'Track',
          kit.segmented('weather', weatherOptions(track), weather, pick('weather')),
          duty ? undefined : weather === 'shower' && snows(track) ? SNOW_NOTE : WEATHER_NOTES[weather],
        ),
      mode === 'quick' &&
        kit.field(
          'Race length',
          el(
            'div',
            { class: 'stack' },
            kit.segmented('length', lengths, choices.length, pick('length')),
            kit.segmented('laps', laps, choices.length, pick('length')),
          ),
          `${limit.kind === 'time' ? 'Time, then the lap you are on.' : 'A lap race, as at a club fun night.'} ${pitHint}`,
        ),
      mode === 'quick' &&
        kit.field(
          'Format',
          kit.segmented(
            'format',
            [{ value: 'main' as const, label: 'One main' }, { value: 'heat' as const, label: 'Heat first' }, { value: 'handicap' as const, label: 'Handicap' }, ...(choices.guest === 'none' ? [{ value: 'ladder' as const, label: 'C, B, A main' }] : [])],
            format,
            pick('format'),
          ),
          ladder
            ? `Start in the C main. The first ${MOVE_UP === 2 ? 'two' : MOVE_UP} of each main move up to the back of the next: newcomers, club members, then the finalists in the A main.`
            : format === 'heat'
              ? `${HEAT_SECONDS / 60} minute staggered heat sets the grid for the main.`
              : format === 'handicap'
                ? 'The slowest car leaves first, the quickest last, so that all should reach the flag together. The club goes by your latest race here.'
                : 'Straight to the grid, you start at the back.',
        ),
      mode === 'quick' &&
        !ladder &&
        kit.field(
          'Opponents',
          kit.segmented(
            'opponents',
            opponentRange(choices.guest).map((n) => ({ value: n, label: n === 0 ? 'None' : String(n) })),
            clamp(choices.opponents, opponentRange(choices.guest)[0] ?? 1, opponentRange(choices.guest).at(-1) ?? 5),
            pick('opponents'),
          ),
        ),
      mode === 'quick' &&
        !ladder &&
        kit.field(
          'Difficulty',
          kit.segmented<Difficulty>(
            'difficulty',
            [{ value: 'easy', label: 'Easy' }, { value: 'medium', label: 'Medium' }, { value: 'hard', label: 'Hard' }],
            choices.difficulty,
            pick('difficulty'),
          ),
          FIELD_NOTES[choices.difficulty],
        ),
      mode === 'quick' &&
        kit.field(
          'Class',
          kit.segmented('class', [{ value: false, label: 'Class race' }, { value: true, label: 'Open class' }], choices.openClass, pick('openClass')),
          choices.openClass ? 'Any car that suits the track.' : `Everyone drives a ${car.className.toLowerCase()}.`,
        ),
      !duty && kit.field(
        `${car.name} power`,
        kit.segmented(
          'power',
          [{ value: 'electric' as const, label: 'Electric' }, { value: 'nitro' as const, label: 'Nitro' }],
          ride.power,
          (to) => {
            ctx.services.get(GarageService).setPower(ride.carId, to);
            redraw(env, root, render);
          },
        ),
        ride.power === 'nitro' ? 'Higher top speed, heavier, lag off the corner, refuels.' : 'Instant punch, lighter, lower top speed, swaps packs.',
      ),
      mode !== 'trial' &&
        !duty &&
        kit.field(
          'Second driver',
          kit.segmented('guest', [{ value: 'none' as const, label: 'Nobody' }, { value: 'electric' as const, label: 'Electric' }, { value: 'nitro' as const, label: 'Nitro' }], choices.guest, pick('guest')),
          choices.guest === 'none' ? undefined : GUEST_NOTE,
        ),
      mode !== 'trial' &&
        !duty &&
        choices.guest !== 'none' &&
        kit.field(
          "Player 2's car",
          el(
            'div',
            { class: 'stack' },
            ...[CARS.slice(0, 3), CARS.slice(3)].map((row, i) =>
              kit.segmented(i === 0 ? 'guest-car' : 'guest-car-more', row.map((c) => ({ value: c.id, label: c.name })), choices.guestCar ?? car.id, pick('guestCar')),
            ),
          ),
          `Lent by the club, on the quickest tyres for the day.${mode === 'quick' ? ' Any of them, also in a class race.' : ''}`,
        ),
      !duty && kit.field(
        'Driving assists',
        kit.segmented('assists', ASSISTS, assistLevel, (v) => {
          ctx.settings.set('driving.steering', v);
          ctx.settings.set('driving.stability', v);
          redraw(env, root, render);
        }),
        assistLevel === null ? 'Custom mix, see Settings.' : 'Steering help and stability control.',
      ),
    );

    const start = kit.button(
      duty ? 'Take your post' : mode === 'quick' ? (ladder ? 'Start the C main' : format === 'heat' ? 'Start the heat' : 'Start race') : mode === 'trial' ? 'Start time trial' : 'Go practise',
      // The track shown, even when the saved pick no longer exists.
      () => duty ? flow.startDuty(track, time, weather) : flow.startEvent(planEvent(mode, { ...env.choices(), trackId: track.id }, flow.ride(), flow.assists(), Math.floor(Math.random() * 1e9) + 1)),
      { class: 'btn-primary', key: 'start' },
    );
    start.dataset['main'] = '';

    return [
      el(
        'div',
        { class: 'page' },
        el(
          'header',
          { class: 'page-head' },
          kit.button('Back', back, { class: 'btn-quiet', key: 'back', sound: 'back' }),
          el('h2', { text: duty ? 'Marshal duty' : TITLES[mode] }),
          !duty && el('span', { class: `tag tag-${ride.power}`, text: `${car.name} / ${ride.power === 'nitro' ? 'Nitro' : 'Electric'}` }),
        ),
        el('div', { class: 'page-body setup-body', attrs: { 'data-scroll': '' } }, trackList, preview, options),
        el(
          'footer',
          { class: 'page-foot' },
          el('span', { class: 'foot-note', text: mode === 'quick' ? `${track.name}. ${pitHint}` : track.name }),
          !duty && kit.button('Garage', () => flow.leaveTo('garage'), { class: 'btn-quiet', key: 'garage' }),
          start,
        ),
      ),
    ];
  };

  redraw(env, root, render);
  return { back };
};
