/** What every menu screen is given. */
import type { SliceContext } from '@/shared';
import type { MenuInput } from '@/features/input';
import type { ClubBook } from '../club-night';
import type { Choices } from '../event';
import type { Flow } from './flow';
import type { Kit } from './kit';

export interface Env {
  readonly ctx: SliceContext;
  readonly kit: Kit;
  readonly input: MenuInput;
  readonly flow: Flow;
  readonly club: ClubBook;
  /** The setup screen's picks, kept in the save file. */
  choices(): Choices;
  choose(change: Partial<Choices>): void;
}

export interface ScreenView {
  /** Escape and the B button. */
  readonly back: (() => void) | null;
  tick?(dt: number): void;
  dispose?(): void;
}

export type ScreenBuilder = (env: Env, root: HTMLElement, params: Readonly<Record<string, string>>) => ScreenView;

const scrollers = (root: HTMLElement): Element[] => [...root.querySelectorAll('[data-scroll]')];

/** Fills the screen again, keeping the focus and scroll positions where they were. */
export const redraw = (env: Env, root: HTMLElement, render: () => Node[]): void => {
  const key = (document.activeElement as HTMLElement | null)?.dataset['key'];
  const scroll = scrollers(root).map((n) => [n.scrollLeft, n.scrollTop] as const);
  root.replaceChildren(...render());
  scrollers(root).forEach((n, i) => {
    const [left, top] = scroll[i] ?? [0, 0];
    n.scrollLeft = left;
    n.scrollTop = top;
  });
  env.input.focus(key);
};
