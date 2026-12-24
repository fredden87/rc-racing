import type { Navigator, Registry, Screen } from '@/shared';
import { el } from '@/shared';

/** Shows one screen at a time inside `host`. */
export const createNavigator = (host: HTMLElement, screens: Registry<Screen>): Navigator => {
  let current = '';
  let leave: (() => void) | null = null;
  return {
    get current() {
      return current;
    },
    go: (id, params = {}) => {
      const screen = screens.get(id);
      if (!screen) throw new Error(`unknown screen ${id}`);
      leave?.();
      host.replaceChildren();
      current = id;
      const root = el('div', { class: `screen screen-${id}` });
      host.append(root);
      leave = screen.mount(root, params);
    },
  };
};
