/** How the displays read: the unit of speed and the colour of a gain. */
import type { SliceContext, SpeedUnit } from '@/shared';
import { setSpeedUnit, SPEED_UNITS } from '@/shared';

export const registerDisplay = (ctx: SliceContext): void => {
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
  };
  ctx.settings.onChange((id) => {
    if (id === 'ui.speed' || id === 'ui.gain') apply();
  });
  apply();
};
