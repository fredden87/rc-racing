/** What the player is called on timing boards and result sheets. */
import type { Settings, TextSetting } from '@/shared';
import type { EntryConfig } from './types';

/** Room for a name on the narrowest timing board. */
export const LONGEST_NAME = 16;

export const NAME_SETTING: TextSetting = {
  id: 'race.driver',
  kind: 'text',
  group: 'Driving',
  label: 'Your name',
  hint: 'Goes on timing boards, result sheets and the podium',
  most: LONGEST_NAME,
  blank: 'You',
  initial: '',
};

export const FRIEND_SETTING: TextSetting = {
  id: 'race.friend',
  kind: 'text',
  group: 'Driving',
  label: 'Name of player 2',
  hint: 'When two of you share the screen',
  most: LONGEST_NAME,
  blank: 'Player 2',
  initial: '',
};

type Names = Pick<Settings, 'text'>;

/** The name the player has given, or nothing. */
export const ownName = (settings: Names): string => settings.text(NAME_SETTING.id);

/** The name the player has given, or "You". */
export const driverName = (settings: Names): string => ownName(settings) || NAME_SETTING.blank;

/** What the person on the other half of the screen is called. */
export const friendName = (settings: Names): string => settings.text(FRIEND_SETTING.id) || FRIEND_SETTING.blank;

/** Whether somebody at the controls goes by a name that can be called out. */
export const isNamed = ({ name }: Pick<EntryConfig, 'name'>): boolean => name !== NAME_SETTING.blank && !/^Player \d$/.test(name);

/** The entries with the names of those at the controls on theirs. Without one they stay as they were entered: "You", or "Player 1" and "Player 2". */
export const signedBy = (entries: readonly EntryConfig[], settings: Names): readonly EntryConfig[] => {
  const names = { player: ownName(settings), guest: settings.text(FRIEND_SETTING.id), ai: '' };
  return names.player || names.guest ? entries.map((e) => (names[e.driver] ? { ...e, name: names[e.driver] } : e)) : entries;
};
