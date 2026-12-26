/** How the displays read: their size, the unit of speed and the colour of a gain. */
import type { SliceContext, SpeedUnit } from '@/shared';
import { setSpeedUnit, SPEED_UNITS } from '@/shared';
import { scaleFor, SIZES } from '../scale';
import type { Size } from '../scale';

export const registerDisplay = (ctx: SliceContext): void => {
  ctx.settings.add({
    id: 'ui.size',
    kind: 'choice',
    group: 'Interface',
    label: 'Text and displays',
    hint: 'They grow with a large window by themselves. On a small one there may be no room for more',
    initial: 'normal',
    options: (Object.keys(SIZES) as Size[]).map((value) => ({ value, label: SIZES[value].name })),
  });
  ctx.settings.add({
    id: 'ui.speed',
    kind: 'choice',
    group: 'Interface',
    label: 'Speed in',
    initial: 'kmh',
    options: (Object.keys(SPEED_UNITS) as SpeedUnit[]).map((value) => ({ value, label: SPEED_UNITS[value].name })),
  });
  ctx.settings.add({
    id: 'ui.gain',
    kind: 'choice',
    group: 'Interface',
    label: 'Time gained is',
    hint: 'Time lost is always red. Blue is easier to tell from it for many eyes',
    initial: 'green',
    options: [
      { value: 'green', label: 'Green' },
      { value: 'blue', label: 'Blue' },
    ],
  });
  const apply = (): void => {
    setSpeedUnit(ctx.settings.choice('ui.speed') === 'mph' ? 'mph' : 'kmh');
    document.documentElement.dataset['gain'] = ctx.settings.choice('ui.gain');
    const scale = scaleFor(window.innerWidth, window.innerHeight, ctx.settings.choice('ui.size') as Size);
    document.documentElement.style.setProperty('--scale', scale.toFixed(3));
    document.documentElement.toggleAttribute('data-scaled', scale > 1);
  };
  window.addEventListener('resize', apply);
  ctx.settings.onChange((id) => {
    if (id.startsWith('ui.')) apply();
  });
  apply();
};
