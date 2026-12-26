/** The paint tab: liveries, colours, masks and the number. */
import { clamp, el } from '@/shared';
import type { CarLook, CarSpec, LiveryPattern } from '@/features/cars';
import { carById, RIMS } from '@/features/cars';
import type { Progression } from '@/features/progression';
import { PARTS } from '@/features/progression';
import { MASKS, maskSource, ownsMask } from '../masks';
import type { GarageStore, Loadout } from '../store';
import { money } from './money';

export interface PaintTab {
  readonly node: HTMLElement;
  /** The car with what is held up to it, owned or not. */
  dress(l: Loadout): Loadout;
  /** Puts down whatever was only being looked at. */
  drop(): void;
  /** `l` is the car as it is shown. */
  refresh(l: Loadout, owned: boolean): void;
}

export const createPaintTab = (store: GarageStore, progression: Progression, car: () => string, changed: () => void): PaintTab => {
  /** A livery the player does not own yet. */
  let preview: string | null = null;
  /** The same for a mask. */
  let held: LiveryPattern | null = null;
  /** The light kit, clipped on to look at. */
  let tried = false;
  const kit = PARTS.find((p) => p.id === 'light-kit');
  const drop = (): void => {
    preview = held = null;
    tried = false;
  };
  const dress = (bare: Loadout): Loadout => {
    const l = tried ? { ...bare, look: { ...bare.look, lights: true } } : bare;
    if (preview) return { ...l, look: { ...l.look, livery: preview, custom: null, mask: null } };
    return held ? { ...l, look: { ...l.look, mask: held } } : l;
  };
  const shownLook = (): CarLook => dress(store.forCar(car())).look;

  const liveries = el('div', { class: 'g-list' });
  const buyLivery = el('button', { class: 'g-btn g-primary g-buy', type: 'button', attrs: { 'data-k': 'buy-livery' } });
  buyLivery.onclick = () => {
    if (preview && progression.buyLivery(car(), preview)) {
      store.setLook(car(), { ...store.forCar(car()).look, livery: preview, custom: null, mask: null });
      preview = null;
    }
    changed();
  };
  const setLook = (change: Partial<CarLook>): void => {
    drop();
    store.setLook(car(), { ...store.forCar(car()).look, ...change });
    changed();
  };
  const colourInput = (key: 'base' | 'accent' | 'trim', label: string) => {
    const input = el('input', { type: 'color', attrs: { 'data-k': key } });
    input.onchange = () => {
      const l = shownLook();
      const spec = carById(car());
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
        changed();
      },
    }),
  }));
  const rims = [{ id: null, name: 'Kit' }, ...RIMS].map(({ id, name }) => ({
    id,
    button: el('button', { class: 'g-btn', text: name, type: 'button', attrs: { 'data-k': `rims-${id ?? 'kit'}` }, onclick: () => setLook({ rims: id }) }),
  }));
  const lightsOn = el('button', { class: 'g-btn', text: 'Light kit', type: 'button', attrs: { 'data-k': 'lights-on' } });
  const lightsOff = el('button', { class: 'g-btn', text: 'None', type: 'button', attrs: { 'data-k': 'lights-off' }, onclick: () => setLook({ lights: false }) });
  lightsOn.onclick = () => {
    if (progression.ownsPart('light-kit')) return setLook({ lights: true });
    drop();
    tried = true;
    changed();
  };
  const buyLights = el('button', { class: 'g-btn g-primary g-buy', type: 'button', attrs: { 'data-k': 'buy-lights' } });
  buyLights.onclick = () => {
    if (progression.buyPart('light-kit')) setLook({ lights: true });
  };
  const maskNote = el('p', { class: 'g-note' });
  const plain = el('button', { class: 'g-btn', text: 'Back to the livery', type: 'button', attrs: { 'data-k': 'plain' }, onclick: () => setLook({ custom: null, mask: null }) });
  const number = el('input', { type: 'number', attrs: { min: '0', max: '99', 'aria-label': 'Racing number', 'data-k': 'number' } });
  number.onchange = () => setLook({ number: clamp(Math.round(Number(number.value)) || 0, 0, 99) });
  const nudge = (by: number): void => setLook({ number: (store.forCar(car()).look.number + by + 100) % 100 });
  const node = el(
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
    el('h2', { text: 'Wheels' }),
    el('div', { class: 'g-masks' }, ...rims.map((r) => r.button)),
    el('h2', { text: 'Lights' }),
    el('div', { class: 'g-masks' }, lightsOff, lightsOn),
    el('p', { class: 'g-note', text: kit?.note ?? '' }),
    buyLights,
    el('h2', { text: 'Racing number' }),
    el(
      'div',
      { class: 'g-number' },
      el('button', { class: 'g-btn', text: '-', type: 'button', attrs: { 'aria-label': 'Number down', 'data-k': 'down' }, onclick: () => nudge(-1) }),
      number,
      el('button', { class: 'g-btn', text: '+', type: 'button', attrs: { 'aria-label': 'Number up', 'data-k': 'up' }, onclick: () => nudge(1) }),
    ),
  );

  const refresh = ({ look }: Loadout, owned: boolean): void => {
    const spec = carById(car());
    const chosen = store.forCar(car()).look;
    liveries.replaceChildren(
      ...spec.liveries.map((livery) => {
        const has = progression.ownsLivery(car(), livery.id);
        const button = el(
          'button',
          {
            class: 'g-btn g-livery',
            type: 'button',
            attrs: { 'aria-pressed': String(look.livery === livery.id), 'data-k': `livery-${livery.id}` },
            onclick: () => {
              if (has) setLook({ livery: livery.id, custom: null, mask: null });
              else {
                held = null;
                preview = livery.id;
                changed();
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
    const painted = spec.liveries.find((x) => x.id === look.livery) ?? (spec.liveries[0] as CarSpec['liveries'][number]);
    const shown = look.custom ?? painted;
    for (const c of colours) c.input.value = shown[c.key];
    plain.disabled = chosen.custom === null && !chosen.mask && !held;
    for (const m of masks) {
      m.button.setAttribute('aria-pressed', String((look.mask ?? painted.pattern) === m.mask.id));
      m.button.classList.toggle('g-locked', !ownsMask(progression, m.mask.id));
    }
    const source = held && maskSource(held, car());
    maskNote.textContent = source
      ? `Held up to look at. It comes with ${source.livery.name}, a livery of the ${source.car.name}, and then fits every car.`
      : 'The mask of every livery you own fits all your cars.';
    for (const r of rims) r.button.setAttribute('aria-pressed', String((look.rims ?? null) === r.id));
    const has = progression.ownsPart('light-kit');
    lightsOn.setAttribute('aria-pressed', String(look.lights === true));
    lightsOff.setAttribute('aria-pressed', String(look.lights !== true));
    lightsOn.classList.toggle('g-locked', !has);
    buyLights.hidden = has || !tried || !kit;
    if (kit) {
      buyLights.textContent = `Buy the ${kit.name} for ${money(kit.price)}`;
      buyLights.disabled = progression.credits < kit.price;
    }
    number.value = String(chosen.number);
  };
  return { node, dress, drop, refresh };
};
