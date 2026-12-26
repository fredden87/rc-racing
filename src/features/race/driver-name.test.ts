import { expect, it } from 'vitest';
import { createSettings } from '@/shared';
import { defaultSetup, carById } from '@/features/cars';
import { driverName, FRIEND_SETTING, friendName, LONGEST_NAME, NAME_SETTING, signedBy } from './driver-name';
import type { EntryConfig } from './types';

const entry = (name: string, driver: EntryConfig['driver']): EntryConfig => ({ name, driver, carId: 'skitter', power: 'electric', setup: defaultSetup(carById('skitter')), look: { livery: '', custom: null, number: 7 }, skill: 0 });

it('puts the name of the player on their entry only, and leaves it alone without one', () => {
  const settings = createSettings();
  settings.add(NAME_SETTING);
  settings.add(FRIEND_SETTING);
  const entries = [entry('Juno Park', 'ai'), entry('Player 1', 'player'), entry('Player 2', 'guest')];
  expect(driverName(settings)).toBe('You');
  expect(signedBy(entries, settings)).toBe(entries);
  settings.set(NAME_SETTING.id, 'Alex Rowe');
  expect(driverName(settings)).toBe('Alex Rowe');
  expect(signedBy(entries, settings).map((e) => e.name)).toEqual(['Juno Park', 'Alex Rowe', 'Player 2']);
  settings.set(FRIEND_SETTING.id, 'Kim');
  expect(friendName(settings)).toBe('Kim');
  expect(signedBy(entries, settings).map((e) => e.name)).toEqual(['Juno Park', 'Alex Rowe', 'Kim']);
});

it('takes no name from a save that would not fit on a board', () => {
  const settings = createSettings();
  settings.add(NAME_SETTING);
  for (const bad of ['x'.repeat(LONGEST_NAME + 1), ' Alex', 'Al\nex', 'A  B', 7, null]) {
    settings.load({ [NAME_SETTING.id]: bad });
    expect(driverName(settings)).toBe('You');
  }
  settings.load({ [NAME_SETTING.id]: 'Åsa Öberg' });
  expect(driverName(settings)).toBe('Åsa Öberg');
});
