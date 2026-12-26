import { CARS } from '@/features/cars';
import type { Choices } from '../event';
import { carButtons } from './car-picker';
import type { Env } from './env';

export const GUEST_NOTE = 'The screen splits in two. Player 1 drives with W A S D, player 2 with the arrow keys and right Shift for the marshal, or with a gamepad. Two gamepads: one each.';

/** Whether a friend drives as well, on which power, and in which car. */
export const guestFields = ({ kit, choices, choose }: Env, ownCar: string, about: string, changed: () => void): Node[] => {
  const { guest, guestCar } = choices();
  const pick = (change: Partial<Choices>): void => {
    choose(change);
    changed();
  };
  const power = kit.field(
    'Second driver',
    kit.segmented('guest', [{ value: 'none' as const, label: 'Nobody' }, { value: 'electric' as const, label: 'Electric' }, { value: 'nitro' as const, label: 'Nitro' }], guest, (v) => pick({ guest: v })),
    guest === 'none' ? undefined : GUEST_NOTE,
  );
  if (guest === 'none') return [power];
  const cars = carButtons(kit, 'guest-car', CARS, guestCar ?? ownCar, (v) => pick({ guestCar: v }));
  return [power, kit.field("Player 2's car", cars, about)];
};
