import type { SliceContext } from '@/shared';
import { addStyles, clamp, el, filePicker, saveFile, UiSound, wrap } from '@/shared';
import { GarageService } from '@/features/garage';
import { createMenuInput } from '@/features/input';
import { RaceControlService } from '@/features/race';
import type { DesignPoint, TrackDesign } from '@/features/tracks';
import { DESIGN_LIMITS, TRACKS } from '@/features/tracks';
import { addObstacle, insertPoint, moveObstacle, movePoint, removeObstacle, removePoint, SHEET } from '../edit';
import { openLayout, packLayout } from '../share';
import type { LayoutStore } from '../store';
import { NAME_LENGTH, OBSTACLES, tidyName } from '../store';
import type { Selection } from './board';
import { boardFrame, drawBoard, onGround } from './board';
import { BUILDER_CSS } from './style';

const HISTORY = 100;
/** Seconds in which a second press on Delete means it. */
const SURE = 3;

export const registerBuilderScreen = (ctx: SliceContext, store: LayoutStore): void => {
  const keys = createMenuInput((kind) => ctx.bus.emit(UiSound, kind));
  let frame: ((dt: number) => void) | null = null;
  ctx.systems.add({ id: 'track-builder', order: 50, update: (dt) => frame?.(dt) });
  /** The layout last on the board. */
  let last = '';

  const mount = (root: HTMLElement, params: Readonly<Record<string, string>>): (() => void) => {
    addStyles('track-builder', BUILDER_CSS);
    const race = ctx.services.get(RaceControlService);
    race.stop();

    const seed = (): number => Math.floor(Math.random() * 1e6);
    const wanted = params['layout'] ?? last;
    let design = store.designs.find((d) => d.id === wanted) ?? store.designs[0] ?? store.draft('foxhole', seed());
    let selected: Selection = null;
    let past: TrackDesign[] = [];
    let future: TrackDesign[] = [];
    let sure = 0;

    const button = (label: string, act: () => void, options: { readonly class?: string; readonly name?: string; readonly sound?: 'accept' | 'back' } = {}): HTMLButtonElement => {
      const node = el('button', {
        class: `btn ${options.class ?? ''}`,
        type: 'button',
        text: label,
        onclick: () => {
          ctx.bus.emit(UiSound, options.sound ?? 'accept');
          act();
        },
      });
      if (options.name) node.setAttribute('aria-label', options.name);
      return node;
    };

    /** A finished change: kept, and it can be undone. */
    const commit = (next: TrackDesign | null, before = design): void => {
      if (!next || next === before) return update();
      past = [...past.slice(1 - HISTORY), before];
      future = [];
      design = next;
      store.put(design);
      update();
    };
    /** Sliders and dragging change a design many times over: one step back undoes them all. */
    let steady: { readonly what: string; readonly before: TrackDesign } | null = null;
    const nudge = (what: string, next: TrackDesign): void => {
      if (steady?.what !== what) steady = { what, before: design };
      design = next;
      update();
    };
    const settle = (): void => {
      if (!steady) return;
      const { before } = steady;
      steady = null;
      if (design !== before) commit(design, before);
    };
    const travel = (from: TrackDesign[], to: TrackDesign[]): void => {
      settle();
      const there = from.pop();
      if (!there) return;
      to.push(design);
      design = there;
      selected = null;
      store.put(design);
      update();
    };
    const open = (next: TrackDesign): void => {
      settle();
      design = next;
      past = [];
      future = [];
      selected = null;
      sure = 0;
      news = '';
      update();
    };
    const turnTo = (by: number): void => {
      settle();
      const all = store.designs;
      const i = all.findIndex((d) => d.id === design.id);
      const next = all[wrap(i < 0 ? (by > 0 ? 0 : -1) : i + by, Math.max(1, all.length))];
      if (next) open(next);
    };

    // The board.
    const board = el('div', { class: 'tb-board' });
    board.innerHTML = boardFrame;
    const svg = board.querySelector('svg') as SVGSVGElement;
    const drawing = svg.querySelector('g') as SVGGElement;
    board.append(
      el('header', { class: 'tb-head' }, button('Back', () => leave('menu'), { sound: 'back' }), el('h1', { text: 'Drawing board' })),
      el('p', { class: 'tb-key', text: 'Drag a point to move it, drag the track to bend it. One large square is 5 m.' }),
    );

    type Grip = { readonly kind: 'point' | 'obstacle' | 'track'; readonly index: number };
    /** What the pointer would take hold of. */
    const under = (p: DesignPoint & { readonly pixel: number }): Grip | null => {
      const reach = Math.max(0.9, p.pixel * 20);
      const { sketch, def } = store.survey(design);
      const closest = (all: readonly DesignPoint[]): { index: number; away: number } =>
        all.reduce((best, q, index) => {
          const away = Math.hypot(q.x - p.x, q.z - p.z);
          return away < best.away ? { index, away } : best;
        }, { index: -1, away: Infinity });
      const point = closest(design.points);
      const middle = closest(sketch.obstacles.map((o) => o[o.length >> 1] ?? { x: 1e3, z: 1e3 }));
      if (point.away < reach && point.away <= middle.away) return { kind: 'point', index: point.index };
      if (middle.away < Math.max(reach, 1.4)) return { kind: 'obstacle', index: middle.index };
      return sketch.nearest(p).away < def.width / 2 + 0.3 ? { kind: 'track', index: -1 } : null;
    };
    let held: { grip: Grip; readonly from: DesignPoint; moved: boolean } | null = null;
    svg.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || held) return;
      settle();
      const p = onGround(svg, e);
      const grip = under(p);
      if (grip) {
        held = { grip, from: p, moved: false };
        svg.setPointerCapture(e.pointerId);
      }
      selected = grip && grip.kind !== 'track' ? { kind: grip.kind, index: grip.index } : null;
      update();
    });
    svg.addEventListener('pointermove', (e) => {
      const p = onGround(svg, e);
      if (!held) {
        const over = under(p);
        board.dataset['over'] = over ? (over.kind === 'track' ? 'track' : 'point') : '';
        return;
      }
      board.dataset['over'] = 'drag';
      if (!held.moved && Math.hypot(p.x - held.from.x, p.z - held.from.z) < p.pixel * 4) return;
      held.moved = true;
      if (held.grip.kind === 'track') {
        const { at } = store.survey(design).sketch.nearest(held.from);
        const bent = insertPoint(design, at, p);
        if (!bent) return;
        held.grip = { kind: 'point', index: Math.floor(at) + 1 };
        selected = { kind: 'point', index: held.grip.index };
        nudge('drag', bent);
        return;
      }
      if (held.grip.kind === 'point') nudge('drag', movePoint(design, held.grip.index, p));
      else nudge('drag', moveObstacle(design, held.grip.index, store.survey(design).sketch.nearest(p).at));
    });
    const drop = (): void => {
      held = null;
      board.dataset['over'] = '';
      settle();
    };
    svg.addEventListener('pointerup', drop);
    svg.addEventListener('pointercancel', drop);

    // The panel.
    const name = el('input', { type: 'text', attrs: { maxlength: String(NAME_LENGTH), 'aria-label': 'Name of the layout', spellcheck: 'false', autocomplete: 'off' } });
    name.onchange = () => {
      const tidy = tidyName(name.value);
      commit(tidy && tidy !== design.name ? { ...design, name: tidy } : null);
    };
    name.addEventListener('keydown', (e) => {
      if (e.code === 'Enter') name.blur();
    });
    const count = el('p');
    const fresh = button('New layout', () => {
      open(store.draft(design.ground, seed()));
      store.put(design);
      update();
    });
    const discard = button('Delete', () => {
      if (sure <= 0) {
        sure = SURE;
        return update();
      }
      store.remove(design.id);
      open(store.designs.at(-1) ?? store.draft(design.ground, seed()));
    });
    /** What came of the last file opened here. */
    let news = '';
    const picker = filePicker(
      (text) => {
        try {
          const theirs = openLayout(text, store.nextId);
          // The same one again is not kept twice.
          const { shape } = store.survey(theirs).def;
          const known = store.designs.find((d) => store.survey(d).def.shape === shape);
          if (!known && store.full) throw new Error('The drawer is full: delete a layout first.');
          if (!known) store.put(theirs);
          open(known ?? theirs);
          news = known ? 'You have this layout already.' : `${theirs.name} is in your drawer now.`;
          ctx.bus.emit(UiSound, 'accept');
        } catch (error) {
          news = error instanceof Error ? error.message : 'That file holds no layout.';
          ctx.bus.emit(UiSound, 'deny');
        }
        update();
      },
      () => {
        news = 'That file could not be read.';
        update();
      },
    );
    const send = button('Save as a file', () => saveFile(`tenths-layout-${design.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`, packLayout(design)));
    const take = button('Open a file', () => {
      picker.value = '';
      picker.click();
    });
    const message = el('p', { attrs: { 'aria-live': 'polite' } });
    const grounds = TRACKS.map((t) => ({ id: t.id, node: button(t.name, () => commit(design.ground === t.id ? null : { ...design, ground: t.id })) }));
    const kinds = OBSTACLES.map(({ kind, name: label }) =>
      button(label, () => {
        const next = addObstacle(design, kind);
        if (next) selected = { kind: 'obstacle', index: next.obstacles.length - 1 };
        commit(next);
      }),
    );

    const slider = (label: string, low: number, high: number, step: number, text: (v: number) => string, move: (v: number) => TrackDesign | null) => {
      const input = el('input', { type: 'range', attrs: { min: String(low), max: String(high), step: String(step), 'aria-label': label } });
      const output = el('output');
      input.addEventListener('input', () => {
        const next = move(input.valueAsNumber);
        if (next) nudge(label, next);
      });
      input.addEventListener('change', settle);
      return {
        node: el('label', { class: 'tb-slide' }, el('span', { text: label }), input, output),
        show: (v: number, most = high): void => {
          input.max = String(most);
          input.value = String(v);
          output.textContent = text(v);
        },
      };
    };
    const metres = (v: number): string => `${v.toFixed(1)} m`;
    const chosen = (): number => (selected?.kind === 'point' ? selected.index : 0);
    const pointPick = slider('Point', 1, 48, 1, (v) => `${v} of ${design.points.length}`, (v) => {
      selected = { kind: 'point', index: clamp(Math.round(v) - 1, 0, design.points.length - 1) };
      update();
      return null;
    });
    // The board is seen from the stand: what is to the right there has a smaller x.
    const across = slider('Sideways', -SHEET.x[1], -SHEET.x[0], 0.25, metres, (v) => {
      const p = design.points[chosen()];
      selected = { kind: 'point', index: chosen() };
      return p ? movePoint(design, chosen(), { x: -v, z: p.z }) : null;
    });
    const deep = slider('Up', SHEET.z[0], SHEET.z[1], 0.25, metres, (v) => {
      const p = design.points[chosen()];
      selected = { kind: 'point', index: chosen() };
      return p ? movePoint(design, chosen(), { x: p.x, z: v }) : null;
    });
    const morePoints = button('Add a point', () => {
      const i = chosen();
      const a = design.points[i];
      const b = design.points[(i + 1) % design.points.length];
      if (!a || !b) return;
      const next = insertPoint(design, i + 0.5, { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 });
      if (next) selected = { kind: 'point', index: i + 1 };
      commit(next);
    });
    const takeAway = (): void => {
      if (!selected) return;
      const next = selected.kind === 'point' ? removePoint(design, selected.index) : removeObstacle(design, selected.index);
      if (next) selected = null;
      commit(next);
    };
    const lessPoints = button('Take it away', takeAway);
    const pointTools = el('div', {}, pointPick.node, across.node, deep.node, el('div', { class: 'tb-row' }, morePoints, lessPoints));

    const jumpPick = slider('Obstacle', 1, DESIGN_LIMITS.obstacles, 1, (v) => `${v} of ${design.obstacles.length}`, (v) => {
      selected = { kind: 'obstacle', index: clamp(Math.round(v) - 1, 0, design.obstacles.length - 1) };
      update();
      return null;
    });
    const jumpIndex = (): number => (selected?.kind === 'obstacle' ? selected.index : 0);
    const jumpAt = slider('Place', 0, 48, 0.05, (v) => v.toFixed(1), (v) => {
      selected = { kind: 'obstacle', index: jumpIndex() };
      return moveObstacle(design, jumpIndex(), v);
    });
    const lessJumps = button('Take it away', () => {
      selected = { kind: 'obstacle', index: jumpIndex() };
      takeAway();
    });
    const jumpTools = el('div', {}, jumpPick.node, jumpAt.node, el('div', { class: 'tb-row' }, lessJumps));

    const length = el('b');
    const verdict = el('span');
    const faultList = el('ol');
    const state = el('div', { class: 'tb-state', attrs: { 'aria-live': 'polite' } }, length, verdict, faultList);
    const undo = button('Undo', () => travel(past, future));
    const redo = button('Redo', () => travel(future, past));

    const testDrive = (): void => {
      settle();
      if (store.survey(design).faults.length > 0) return;
      // A layout nobody has touched is not kept yet, but it has to be to be driven.
      store.put(design);
      const { carId, power, setup, look } = ctx.services.get(GarageService).selected;
      const { def } = store.survey(design);
      close();
      race.start({
        mode: 'practice',
        trackId: design.id,
        time: def.times[0] ?? 'noon',
        limit: { kind: 'open' },
        start: 'grid',
        difficulty: 'medium',
        seed: 1,
        assists: { steering: ctx.settings.number('driving.steering'), stability: ctx.settings.number('driving.stability') },
        entries: [{ name: 'You', driver: 'player', carId, power, setup, look, skill: 0 }],
      });
      ctx.nav.go('race');
    };
    const drive = button('Test drive', testDrive, { class: 'btn-primary' });

    const panel = el(
      'aside',
      { class: 'tb-panel' },
      el(
        'div',
        { class: 'tb-body' },
        el('h2', { text: 'Layout' }),
        el('div', { class: 'tb-name' }, button('‹', () => turnTo(-1), { name: 'Previous layout' }), name, button('›', () => turnTo(1), { name: 'Next layout' })),
        el('div', { class: 'tb-row' }, fresh, discard),
        count,
        el('h2', { text: 'Ground' }),
        el('div', { class: 'tb-two' }, ...grounds.map((g) => g.node)),
        el('h2', { text: 'Add an obstacle' }),
        el('div', { class: 'tb-two' }, ...kinds),
        jumpTools,
        el('h2', { text: 'The line' }),
        pointTools,
        el('h2', { text: 'Share' }),
        el('div', { class: 'tb-two' }, send, take),
        message,
        picker,
      ),
      state,
      el('div', { class: 'tb-actions' }, undo, redo, drive),
    );
    root.append(el('div', { class: 'builder' }, board, panel));

    const update = (): void => {
      const s = store.survey(design);
      drawing.innerHTML = drawBoard(design, s, selected);
      if (document.activeElement !== name) name.value = design.name;
      const all = store.designs;
      const at = all.findIndex((d) => d.id === design.id);
      count.textContent = at < 0 ? 'A new layout. It is kept as soon as you change it.' : `Layout ${at + 1} of ${all.length}. Changes are kept as you make them.`;
      message.textContent = news || 'A file to send to a friend, with everything on the drawing.';
      fresh.disabled = store.full;
      discard.disabled = at < 0;
      discard.textContent = sure > 0 ? 'Press again to delete' : 'Delete';
      discard.classList.toggle('btn-danger', sure > 0);
      for (const g of grounds) g.node.setAttribute('aria-pressed', String(g.id === design.ground));
      for (const k of kinds) k.disabled = design.obstacles.length >= DESIGN_LIMITS.obstacles;
      const p = design.points[chosen()] ?? { x: 0, z: 0 };
      pointPick.show(chosen() + 1, design.points.length);
      across.show(-p.x);
      deep.show(p.z);
      morePoints.disabled = design.points.length >= DESIGN_LIMITS.points[1];
      lessPoints.disabled = selected?.kind !== 'point' || design.points.length <= DESIGN_LIMITS.points[0];
      jumpTools.hidden = design.obstacles.length === 0;
      jumpPick.show(jumpIndex() + 1, Math.max(1, design.obstacles.length));
      jumpAt.show(design.obstacles[jumpIndex()]?.at ?? 0, design.points.length);
      length.textContent = `${Math.round(s.length)} m`;
      const wrong = s.faults.length;
      verdict.textContent = wrong === 0 ? 'Ready to race' : wrong === 1 ? 'One thing to put right' : `${wrong} things to put right`;
      state.dataset['faults'] = String(wrong > 0);
      faultList.replaceChildren(...s.faults.map((f, i) => el('li', {}, el('i', { text: String(i + 1) }), el('span', { text: f.text }))));
      undo.disabled = past.length === 0;
      redo.disabled = future.length === 0;
      drive.disabled = wrong > 0;
      last = design.id;
    };

    const onKey = (e: KeyboardEvent): void => {
      if (document.activeElement === name) return;
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') {
        if (e.shiftKey) travel(future, past);
        else travel(past, future);
        e.preventDefault();
      } else if ((e.code === 'Delete' || e.code === 'Backspace') && selected) {
        settle();
        takeAway();
        e.preventDefault();
      }
    };
    window.addEventListener('keydown', onKey);

    let closed = false;
    function close(): void {
      if (closed) return;
      settle();
      closed = true;
      frame = null;
      keys.attach(null, null);
      window.removeEventListener('keydown', onKey);
    }
    function leave(to: string): void {
      close();
      ctx.nav.go(to);
    }

    frame = (dt) => {
      keys.poll(dt);
      if (sure > 0 && (sure -= dt) <= 0) update();
    };
    update();
    keys.attach(root, () => leave('menu'));
    keys.focus();
    return close;
  };
  ctx.screens.add({ id: 'track-builder', mount });
};
