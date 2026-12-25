import type { SliceContext } from '@/shared';
import { addStyles, clamp, el, UiSound } from '@/shared';
import { StageService } from '@/shared/render';
import { CameraRigService } from '@/features/camera';
import type { CarLook, CarModel, CarSetup, CarSpec, LiveryPattern } from '@/features/cars';
import { carById, CARS, createCarModel, defaultSetup, setupGrip, vehicleParams } from '@/features/cars';
import { createMenuInput } from '@/features/input';
import type { PowerType } from '@/features/powertrain';
import type { PartId } from '@/features/progression';
import { PARTS, ProgressionService } from '@/features/progression';
import { RaceControlService } from '@/features/race';
import type { SurfaceId } from '@/features/surfaces';
import { surfaceIndex, TIRES } from '@/features/surfaces';
import { trackById } from '@/features/tracks';
import { MASKS, maskSource, ownsMask } from '../masks';
import { carStats, STAT_ROWS } from '../stats';
import type { CarStats } from '../stats';
import type { GarageStore, Loadout } from '../store';
import { createWorkshop } from '../view/workshop';
import { GARAGE_STYLE } from './style';

const TEST_TRACK = 'foxhole';
const TABS = [
  ['car', 'Car'],
  ['paint', 'Paint'],
  ['setup', 'Setup'],
] as const;
type Tab = (typeof TABS)[number][0];

type Slider = Exclude<keyof CarSetup, 'tire'>;
const SLIDERS: readonly { readonly key: Slider; readonly label: string; readonly low: string; readonly high: string; readonly part: PartId | null; readonly only?: PowerType }[] = [
  { key: 'gearing', label: 'Gearing', low: 'Short', high: 'Tall', part: 'gear-set' },
  { key: 'stiffness', label: 'Suspension', low: 'Soft', high: 'Stiff', part: 'shock-kit' },
  { key: 'rideHeight', label: 'Ride height', low: 'Low', high: 'High', part: 'shock-kit' },
  { key: 'dragBrake', label: 'Drag brake', low: 'Off', high: 'Strong', part: null, only: 'electric' },
  { key: 'timing', label: 'Motor timing', low: 'Mild', high: 'Advanced', part: null, only: 'electric' },
  { key: 'needle', label: 'Main needle', low: 'Rich', high: 'Lean', part: null, only: 'nitro' },
];

const money = (n: number): string => n.toLocaleString('en-US');

/** What one chassis slider alone does to the grip, from smooth ground to rough. */
const gripNote = (key: 'stiffness' | 'rideHeight', value: number): string => {
  const table = setupGrip({ stiffness: 0, rideHeight: 0, [key]: value });
  const percent = (id: SurfaceId): string => {
    const change = Number((((table[surfaceIndex(id)] ?? 1) - 1) * 100).toFixed(1));
    return `${change > 0 ? '+' : ''}${change.toFixed(1)}%`;
  };
  return `Grip: carpet ${percent('carpet')}, clay ${percent('clay')}, loose ground ${percent('grass')}.`;
};

/** What the slider does where it stands now. */
const effect = (key: Slider, value: number, now: CarStats, kitStats: () => CarStats): string => {
  if (key === 'gearing') {
    if (value === 0) return `Kit gearing: ${Math.round(now.topSpeed * 3.6)} km/h, 0-30 in ${now.sprint.toFixed(2)} s.`;
    const kit = kitStats();
    const lead = value > 0 ? 'Taller: built for the long straight.' : 'Shorter: punchier out of slow corners.';
    return `${lead} ${Math.round(now.topSpeed * 3.6)} km/h (kit ${Math.round(kit.topSpeed * 3.6)}), 0-30 in ${now.sprint.toFixed(2)} s (kit ${kit.sprint.toFixed(2)}).`;
  }
  if (key === 'stiffness') {
    if (value === 0) return 'Kit springs and oil: a fair answer to smooth and rough ground alike.';
    return `${value > 0 ? 'Stiff: rolls less, but skips over ruts.' : 'Soft: keeps the tyres down on ruts, but rolls more.'} ${gripNote(key, value)}`;
  }
  if (key === 'dragBrake') {
    if (value === 0) return 'Kit drag: the motor slows the car gently when you let go of the trigger.';
    return value > 0
      ? 'Strong: lifting tucks the nose into a corner without touching the brake, but upsets the rear on loose ground.'
      : 'Light: the car rolls on when you lift. Smooth and quick, but you have to brake yourself.';
  }
  if (key === 'timing') {
    if (value === 0) return 'Kit timing: the motor stays cool enough however long the race is.';
    const speed = `${Math.round(now.topSpeed * 3.6)} km/h (kit ${Math.round(kitStats().topSpeed * 3.6)})`;
    return value > 0
      ? `Advanced: ${speed}, but it runs hotter. Good for a sprint; in a race of more than five minutes the controller cuts the power.`
      : `Mild: ${speed}. Runs cool and stretches the pack, for heavy trucks and long mains.`;
  }
  if (key === 'needle') {
    if (value === 0) return 'Kit needle: the engine keeps its power to the last lap of a long main.';
    const thirst = Math.round(Math.abs(value) * 10);
    return value > 0
      ? `Lean: sharper, stronger and ${thirst}% less thirsty, but it runs hot. Good for a sprint; in a long main the engine fades.`
      : `Rich: cool and safe, but lazy, and it drinks ${thirst}% more.`;
  }
  if (value === 0) return 'Kit height: enough clearance for most tracks.';
  return `${value > 0 ? 'High: clears ruts, but tips more easily.' : 'Low: corners flatter, but drags over ruts.'} ${gripNote(key, value)}`;
};

export const registerGarageScreen = (ctx: SliceContext, store: GarageStore): void => {
  let frame: ((dt: number) => void) | null = null;
  const keys = createMenuInput((kind) => ctx.bus.emit(UiSound, kind));
  ctx.systems.add({ id: 'garage', order: 50, update: (dt) => frame?.(dt) });

  ctx.screens.add({
    id: 'garage',
    mount: (root) => {
      addStyles('garage', GARAGE_STYLE);
      const stage = ctx.services.get(StageService);
      const race = ctx.services.get(RaceControlService);
      const rig = ctx.services.get(CameraRigService);
      const progression = ctx.services.get(ProgressionService);

      // The garage needs the stage to itself.
      race.stop();
      rig.override = true;
      const workshop = createWorkshop(stage);
      const camera = stage.camera;
      const lens = camera.fov;

      let viewing = store.selected.carId;
      let preview: string | null = null;
      /** A mask the player does not own yet, held up to the car. */
      let held: LiveryPattern | null = null;
      let tab: Tab = 'car';
      let model: CarModel | null = null;
      let modelKey = '';
      let yaw = 0.75;
      let resting = 0;
      let clock = 0;
      let dragging: number | null = null;
      let closed = false;

      const loadout = (): Loadout => {
        const l = store.forCar(viewing);
        if (preview) return { ...l, look: { ...l.look, livery: preview, custom: null, mask: null } };
        return held ? { ...l, look: { ...l.look, mask: held } } : l;
      };

      const refreshModel = (): void => {
        const l = loadout();
        const quality = stage.quality === 'low' ? 'medium' : 'high';
        // Gearing is inside the box: it changes nothing you can see.
        const key = JSON.stringify([l.carId, l.power, l.setup.tire, l.setup.stiffness, l.setup.rideHeight, l.look, quality]);
        if (key === modelKey) return;
        modelKey = key;
        model?.dispose();
        const spec = carById(l.carId);
        model = createCarModel(spec, l.power, l.look, l.setup, quality);
        model.group.position.y = vehicleParams(spec, l.power, l.setup).cgHeight;
        model.group.traverse((o) => {
          o.receiveShadow = true;
        });
        workshop.turntable.add(model.group);
      };

      // Header.
      const credits = el('b');
      const head = el(
        'header',
        { class: 'g-head' },
        el('button', { class: 'g-btn', text: 'Back', type: 'button', onclick: () => ctx.nav.go('menu') }),
        el('h1', { text: 'Pit table' }),
        el('span', { class: 'g-credits' }, credits, 'credits'),
      );

      // Car picker and power switch over the turntable.
      const className = el('div', { class: 'g-class' });
      const carName = el('div', { class: 'g-name' });
      const status = el('div', { class: 'g-status' });
      const step = (by: number): void => {
        const i = CARS.findIndex((c) => c.id === viewing);
        viewing = (CARS[(i + by + CARS.length) % CARS.length] as CarSpec).id;
        preview = held = null;
        update();
      };
      const picker = el(
        'div',
        { class: 'g-picker' },
        el('button', { class: 'g-btn', text: '‹', type: 'button', attrs: { 'aria-label': 'Previous car', 'data-k': 'prev' }, onclick: () => step(-1) }),
        el('div', { class: 'g-title', attrs: { 'aria-live': 'polite' } }, className, carName, status),
        el('button', { class: 'g-btn', text: '›', type: 'button', attrs: { 'aria-label': 'Next car', 'data-k': 'next' }, onclick: () => step(1) }),
      );
      const powerButton = (power: PowerType, label: string): HTMLButtonElement =>
        el('button', {
          class: 'g-btn',
          text: label,
          type: 'button',
          onclick: () => {
            store.setPower(viewing, power);
            update();
          },
        });
      const electric = powerButton('electric', 'Electric');
      const nitro = powerButton('nitro', 'Nitro');
      const open = el('div', { class: 'g-stage' });
      const view = el(
        'main',
        { class: 'g-view', attrs: { tabindex: '0', 'aria-label': 'Car on the turntable. Left and right arrows turn it.' } },
        picker,
        open,
        el('div', { class: 'g-power', attrs: { role: 'group', 'aria-label': 'Power' } }, electric, nitro),
      );
      view.addEventListener('pointerdown', (e) => {
        if (e.target instanceof HTMLButtonElement) return;
        dragging = e.clientX;
        view.setPointerCapture(e.pointerId);
      });
      view.addEventListener('pointermove', (e) => {
        if (dragging === null) return;
        yaw += (e.clientX - dragging) * 0.011;
        dragging = e.clientX;
        resting = 4;
      });
      const drop = (): void => {
        dragging = null;
      };
      view.addEventListener('pointerup', drop);
      view.addEventListener('pointercancel', drop);
      view.addEventListener('keydown', (e) => {
        if (e.code !== 'ArrowLeft' && e.code !== 'ArrowRight') return;
        yaw += e.code === 'ArrowRight' ? 0.3 : -0.3;
        resting = 4;
        e.preventDefault();
      });

      // Car tab: what it is and how it goes.
      const personality = el('p');
      const drivetrain = el('p', { class: 'g-note' });
      const rows = STAT_ROWS.map((row) => {
        const value = el('b');
        const delta = el('em', { class: 'g-delta' });
        const fill = el('div', { class: 'g-fill' });
        const mark = el('div', { class: 'g-mark' });
        const node = el('div', { class: 'g-stat' }, el('span', { text: row.label }), value, delta, el('div', { class: 'g-bar' }, fill, mark));
        return { row, node, value, delta, fill, mark };
      });
      const compared = el('p', { class: 'g-note' });
      const carTab = el('section', {}, personality, drivetrain, ...rows.map((r) => r.node), compared);

      // Paint tab.
      const liveries = el('div', { class: 'g-list' });
      const buyLivery = el('button', { class: 'g-btn g-primary g-buy', type: 'button', attrs: { 'data-k': 'buy-livery' } });
      buyLivery.onclick = () => {
        if (preview && progression.buyLivery(viewing, preview)) {
          store.setLook(viewing, { ...store.forCar(viewing).look, livery: preview, custom: null, mask: null });
          preview = null;
        }
        update();
      };
      const setLook = (change: Partial<CarLook>): void => {
        preview = held = null;
        store.setLook(viewing, { ...store.forCar(viewing).look, ...change });
        update();
      };
      const colourInput = (key: 'base' | 'accent' | 'trim', label: string) => {
        const input = el('input', { type: 'color', attrs: { 'data-k': key } });
        input.onchange = () => {
          const l = loadout().look;
          const spec = carById(viewing);
          const livery = spec.liveries.find((x) => x.id === l.livery) ?? (spec.liveries[0] as CarSpec['liveries'][number]);
          const from = l.custom ?? livery;
          setLook({ custom: { base: from.base, accent: from.accent, trim: from.trim, [key]: input.value } });
        };
        return { key, input, node: el('label', {}, label, input) };
      };
      const colours = [colourInput('base', 'Body'), colourInput('accent', 'Accent'), colourInput('trim', 'Trim')];
      const masks = MASKS.map((mask) => ({
        mask,
        button: el('button', {
          class: 'g-btn',
          text: mask.name,
          type: 'button',
          attrs: { 'data-k': `mask-${mask.id}` },
          onclick: () => {
            if (ownsMask(progression, mask.id)) return setLook({ mask: mask.id });
            preview = null;
            held = mask.id;
            update();
          },
        }),
      }));
      const maskNote = el('p', { class: 'g-note' });
      const plain = el('button', { class: 'g-btn', text: 'Back to the livery', type: 'button', attrs: { 'data-k': 'plain' }, onclick: () => setLook({ custom: null, mask: null }) });
      const number = el('input', { type: 'number', attrs: { min: '0', max: '99', 'aria-label': 'Racing number', 'data-k': 'number' } });
      number.onchange = () => setLook({ number: clamp(Math.round(Number(number.value)) || 0, 0, 99) });
      const nudge = (by: number): void => setLook({ number: (store.forCar(viewing).look.number + by + 100) % 100 });
      const paintTab = el(
        'section',
        {},
        el('h2', { text: 'Livery' }),
        buyLivery,
        liveries,
        el('h2', { text: 'Your own colours' }),
        el('div', { class: 'g-colours' }, ...colours.map((c) => c.node)),
        el('h2', { text: 'Mask' }),
        el('div', { class: 'g-masks' }, ...masks.map((m) => m.button)),
        maskNote,
        plain,
        el('h2', { text: 'Racing number' }),
        el(
          'div',
          { class: 'g-number' },
          el('button', { class: 'g-btn', text: '-', type: 'button', attrs: { 'aria-label': 'Number down', 'data-k': 'down' }, onclick: () => nudge(-1) }),
          number,
          el('button', { class: 'g-btn', text: '+', type: 'button', attrs: { 'aria-label': 'Number up', 'data-k': 'up' }, onclick: () => nudge(1) }),
        ),
      );

      // Setup tab.
      const setSetup = (change: Partial<CarSetup>): void => {
        store.setSetup(viewing, { ...store.forCar(viewing).setup, ...change });
        update();
      };
      const partButton = (key: string): { button: HTMLButtonElement; offer: (part: PartId | null) => void } => {
        const button = el('button', { class: 'g-btn g-buy', type: 'button', attrs: { 'data-k': key } });
        return {
          button,
          offer: (id) => {
            const part = PARTS.find((p) => p.id === id);
            button.hidden = !part;
            if (!part) return;
            button.textContent = `Locked: buy ${part.name} for ${money(part.price)}`;
            button.disabled = progression.credits < part.price;
            button.onclick = () => {
              progression.buyPart(part.id);
              update();
            };
          },
        };
      };
      let wanted: PartId | null = null;
      const tyreBuy = partButton('buy-tyre');
      const tyreNote = el('p', { class: 'g-note' });
      const tyres = TIRES.map((tire) => ({
        tire,
        button: el('button', {
          class: 'g-btn',
          text: tire.name,
          type: 'button',
          attrs: { 'data-k': `tyre-${tire.id}` },
          onclick: () => {
            const setup = { ...store.forCar(viewing).setup, tire: tire.id };
            if (progression.allows(viewing, { ...defaultSetup(carById(viewing)), tire: tire.id })) {
              wanted = null;
              store.setSetup(viewing, setup);
            } else wanted = `tires-${tire.id}`;
            update();
          },
        }),
      }));
      const sliders = SLIDERS.map((s) => {
        const input = el('input', { type: 'range', attrs: { min: '-1', max: '1', step: '0.25', 'aria-label': s.label, 'data-k': s.key } });
        const note = el('p', { class: 'g-note' });
        const buy = partButton(`buy-${s.key}`);
        input.onchange = () => setSetup({ [s.key]: Number(input.value) });
        const node = el(
          'div',
          {},
          el('h2', { text: s.label }),
          input,
          el('div', { class: 'g-scale' }, el('span', { text: s.low }), el('span', { text: 'Kit' }), el('span', { text: s.high })),
          note,
          buy.button,
        );
        return { ...s, input, note, buy, node };
      });
      const setupTab = el(
        'section',
        {},
        el('h2', { text: 'Tyres' }),
        el('div', { class: 'g-tyres' }, ...tyres.map((t) => t.button)),
        tyreNote,
        tyreBuy.button,
        ...sliders.map((s) => s.node),
      );

      // Tabs and actions.
      const panels: Record<Tab, HTMLElement> = { car: carTab, paint: paintTab, setup: setupTab };
      const tabs = TABS.map(([id, label]) => ({
        id,
        button: el('button', {
          class: 'g-btn',
          text: label,
          type: 'button',
          attrs: { role: 'tab' },
          onclick: () => {
            tab = id;
            preview = null;
            wanted = null;
            update();
          },
        }),
      }));
      const use = el('button', { class: 'g-btn g-primary', type: 'button', attrs: { 'data-k': 'use' } });
      use.onclick = () => {
        const spec = carById(viewing);
        if (!progression.ownsCar(viewing) && !progression.buyCar(spec.id)) return;
        store.select(viewing);
        update();
      };
      const testDrive = (): void => {
        const l = store.forCar(viewing);
        const assist = (id: string): number => (ctx.settings.items.some((s) => s.id === id) ? ctx.settings.number(id) : 0.5);
        const assists = { steering: assist('driving.steering'), stability: assist('driving.stability') };
        // Leave the workshop first, so the track dresses the stage from a clean state.
        close();
        race.start({
          mode: 'practice',
          trackId: TEST_TRACK,
          time: trackById(TEST_TRACK).times[0] ?? 'noon',
          limit: { kind: 'open' },
          start: 'grid',
          difficulty: 'medium',
          seed: 1,
          assists,
          entries: [{ name: 'You', driver: 'player', carId: l.carId, power: l.power, setup: l.setup, look: l.look, skill: 0 }],
        });
        ctx.nav.go('race');
      };
      const panel = el(
        'aside',
        { class: 'g-panel' },
        el('div', { class: 'g-tabs', attrs: { role: 'tablist' } }, ...tabs.map((t) => t.button)),
        el('div', { class: 'g-body' }, carTab, paintTab, setupTab),
        el('div', { class: 'g-actions' }, use, el('button', { class: 'g-btn', text: 'Test drive', type: 'button', onclick: testDrive })),
      );
      root.append(el('div', { class: 'garage' }, head, view, panel));

      const update = (): void => {
        if (closed) return;
        const focused = document.activeElement instanceof HTMLElement ? document.activeElement.dataset['k'] : undefined;
        const spec = carById(viewing);
        const l = loadout();
        const mine = store.selected;
        const owned = progression.ownsCar(viewing);
        credits.textContent = money(progression.credits);
        className.textContent = spec.className;
        carName.textContent = spec.name;
        status.textContent = !owned ? `Locked: ${money(spec.price)} credits` : mine.carId === viewing ? 'Your race car' : 'In your box';
        electric.setAttribute('aria-pressed', String(l.power === 'electric'));
        nitro.setAttribute('aria-pressed', String(l.power === 'nitro'));
        for (const t of tabs) {
          t.button.setAttribute('aria-selected', String(t.id === tab));
          panels[t.id].hidden = t.id !== tab;
        }

        personality.textContent = spec.personality;
        drivetrain.textContent =
          l.power === 'nitro'
            ? `${spec.nitro.spec.name} glow engine, two-speed gearbox. Fuel stops in the pit lane on long runs.`
            : `${spec.electric.spec.name} brushless motor, ${spec.electric.spec.cells}S LiPo. Instant torque, pack swaps on long runs.`;
        const now = carStats(spec, l.power, l.setup);
        const against = mine.carId === viewing ? null : carStats(carById(mine.carId), mine.power, mine.setup);
        for (const r of rows) {
          r.value.textContent = r.row.value(now);
          r.fill.style.width = `${(r.row.bar(now) * 100).toFixed(1)}%`;
          r.mark.hidden = !against;
          const delta = against ? r.row.delta(now, against) : null;
          r.delta.textContent = delta?.text ?? '';
          r.delta.dataset['better'] = String(delta?.better ?? '');
          if (against) r.mark.style.left = `${(r.row.bar(against) * 100).toFixed(1)}%`;
        }
        compared.textContent = against
          ? `Orange marks and differences compare with your ${carById(mine.carId).name} (${mine.power}).`
          : 'Pick another car to compare it with this one.';

        const chosen = store.forCar(viewing).look;
        liveries.replaceChildren(
          ...spec.liveries.map((livery) => {
            const has = progression.ownsLivery(viewing, livery.id);
            const button = el(
              'button',
              {
                class: 'g-btn g-livery',
                type: 'button',
                attrs: { 'aria-pressed': String(l.look.livery === livery.id), 'data-k': `livery-${livery.id}` },
                onclick: () => {
                  if (has) setLook({ livery: livery.id, custom: null, mask: null });
                  else {
                    held = null;
                    preview = livery.id;
                    update();
                  }
                },
              },
              el('span', { class: 'g-swatch' }, ...[livery.base, livery.accent, livery.trim].map((c) => el('i', { style: `background:${c}` }))),
              el('span', { text: livery.name }),
              el('span', { class: 'g-price', text: has ? 'Owned' : money(livery.price) }),
            );
            return button;
          }),
        );
        const offered = spec.liveries.find((x) => x.id === preview);
        buyLivery.hidden = !offered;
        if (offered) {
          buyLivery.textContent = owned ? `Buy ${offered.name} for ${money(offered.price)}` : `${offered.name}: unlock the car first`;
          buyLivery.disabled = !owned || progression.credits < offered.price;
        }
        const painted = spec.liveries.find((x) => x.id === l.look.livery) ?? (spec.liveries[0] as CarSpec['liveries'][number]);
        const shown = l.look.custom ?? painted;
        for (const c of colours) c.input.value = shown[c.key];
        plain.disabled = chosen.custom === null && !chosen.mask && !held;
        for (const m of masks) {
          m.button.setAttribute('aria-pressed', String((l.look.mask ?? painted.pattern) === m.mask.id));
          m.button.classList.toggle('g-locked', !ownsMask(progression, m.mask.id));
        }
        const source = held && maskSource(held, viewing);
        maskNote.textContent = source
          ? `Held up to look at. It comes with ${source.livery.name}, a livery of the ${source.car.name}, and then fits every car.`
          : 'The mask of every livery you own fits all your cars.';
        number.value = String(chosen.number);

        const setup = l.setup;
        const kit = defaultSetup(spec);
        for (const t of tyres) {
          const allowed = progression.allows(viewing, { ...kit, tire: t.tire.id });
          t.button.setAttribute('aria-pressed', String(setup.tire === t.tire.id));
          t.button.textContent = allowed ? t.tire.name : `${t.tire.name} (locked)`;
        }
        if (wanted && progression.allows(viewing, { ...kit, tire: wanted.slice('tires-'.length) as CarSetup['tire'] })) wanted = null;
        tyreNote.textContent = TIRES.find((t) => t.id === setup.tire)?.note ?? '';
        tyreBuy.offer(wanted);
        for (const s of sliders) {
          s.node.hidden = s.only !== undefined && s.only !== l.power;
          const allowed = progression.allows(viewing, { ...kit, [s.key]: 0.5 });
          s.input.value = String(setup[s.key]);
          s.input.disabled = !allowed;
          s.note.textContent = effect(s.key, setup[s.key], now, () => carStats(spec, l.power, { ...setup, [s.key]: 0 }));
          // One kit unlocks both shock sliders: offer it once.
          s.buy.offer(allowed || s.key === 'rideHeight' ? null : s.part);
        }

        use.textContent = !owned ? `Buy for ${money(spec.price)}` : mine.carId === viewing ? 'Your car' : 'Use this car';
        use.disabled = owned ? mine.carId === viewing : progression.credits < spec.price;

        refreshModel();
        if (focused) root.querySelector<HTMLElement>(`[data-k="${focused}"]`)?.focus({ preventScroll: true });
      };

      const offs = [store.onChange(() => update()), progression.onChange(() => update()), stage.onQuality(() => refreshModel())];

      const tanHalf = Math.tan((15 * Math.PI) / 180);
      frame = (dt) => {
        keys.poll(dt);
        if (closed) return;
        clock += dt;
        resting = Math.max(0, resting - dt);
        if (dragging === null && resting === 0) yaw += dt * 0.32;
        workshop.turntable.rotation.y = yaw;
        // A slow look at the steering now and then.
        model?.idle(dt, Math.sin(clock * 0.7) * 0.7);

        // Frame the car in the part of the window the panels leave free.
        const width = window.innerWidth;
        const height = window.innerHeight;
        const box = open.getBoundingClientRect();
        const spec = carById(viewing);
        const span = spec.chassis.hull.halfLength * 2 + 0.16;
        const scale = Math.max(1, Math.min((box.width * 0.96) / span, (box.height * 0.92) / (span * 0.56)));
        const distance = clamp(height / (2 * tanHalf * scale), 0.75, 3.4);
        camera.fov = 30;
        camera.position.set(0, 0.06 + distance * 0.36, distance * 0.933);
        camera.lookAt(0, 0.06, 0);
        camera.setViewOffset(width, height, width / 2 - (box.left + box.width / 2), height / 2 - (box.top + box.height / 2), width, height);
        stage.focus({ x: 0, y: 0.06, z: 0 });
      };

      const close = (): void => {
        if (closed) return;
        closed = true;
        frame = null;
        keys.attach(null, null);
        for (const off of offs) off();
        model?.dispose();
        model = null;
        workshop.dispose();
        camera.clearViewOffset();
        camera.fov = lens;
        camera.updateProjectionMatrix();
        rig.override = false;
        stage.cut();
      };

      update();
      keys.attach(root, () => ctx.nav.go('menu'));
      frame(0);
      stage.cut();
      root.querySelector<HTMLElement>('[data-k="next"]')?.focus({ preventScroll: true });
      return close;
    },
  });
};
