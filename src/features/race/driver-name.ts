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

type Names = Pick<Settings, 'text'>;

/** The name the player has given, or "You". */
export const driverName = (settings: Names): string => settings.text(NAME_SETTING.id) || NAME_SETTING.blank;

/** Whether somebody at the controls goes by a name that can be called out. */
export const isNamed = ({ name }: Pick<EntryConfig, 'name'>): boolean => name !== NAME_SETTING.blank && !/^Player \d$/.test(name);

/** The entries with the player's own name on theirs. Without one they stay as they were entered: "You", or "Player 1" beside a friend. */
export const signedBy = (entries: readonly EntryConfig[], settings: Names): readonly EntryConfig[] => {
  const name = settings.text(NAME_SETTING.id);
  return name ? entries.map((e) => (e.driver === 'player' ? { ...e, name } : e)) : entries;
};
