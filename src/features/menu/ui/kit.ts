import type { SliceContext } from '@/shared';
import { el } from '@/shared';
import { UiSound } from '@/features/audio';

type Child = Node | string | null | undefined | false;

export interface ButtonOptions {
  readonly class?: string;
  /** Names the button so focus survives a redraw. */
  readonly key?: string;
  readonly disabled?: boolean;
  readonly sound?: 'accept' | 'back' | 'move';
  readonly label?: string;
  readonly pressed?: boolean;
}

export interface Choice<T> {
  readonly value: T;
  readonly label: string;
  readonly disabled?: boolean;
}

export interface Kit {
  sound(kind: 'move' | 'accept' | 'back' | 'buy' | 'deny'): void;
  button(content: string | Node[], onClick: () => void, options?: ButtonOptions): HTMLButtonElement;
  /** One of a few, as a row of buttons. */
  segmented<T extends string | number | boolean>(
    key: string,
    choices: readonly Choice<T>[],
    current: T | null,
    onPick: (value: T) => void,
  ): HTMLElement;
  /** A labelled control. */
  field(label: string, control: Child, note?: Child): HTMLElement;
  slider(
    key: string,
    range: { readonly min: number; readonly max: number; readonly step: number; readonly value: number; readonly label: string },
    format: (v: number) => string,
    onInput: (v: number) => void,
  ): HTMLElement;
}

export const createKit = (ctx: SliceContext): Kit => {
  const sound: Kit['sound'] = (kind) => ctx.bus.emit(UiSound, kind);

  const button: Kit['button'] = (content, onClick, options = {}) => {
    const node = el('button', {
      class: `btn ${options.class ?? ''}`,
      type: 'button',
      disabled: options.disabled === true,
      onclick: () => {
        sound(options.sound ?? 'accept');
        onClick();
      },
    });
    node.append(...(typeof content === 'string' ? [content] : content));
    if (options.key) node.dataset['key'] = options.key;
    if (options.label) node.setAttribute('aria-label', options.label);
    if (options.pressed !== undefined) node.setAttribute('aria-pressed', String(options.pressed));
    return node;
  };

  const field: Kit['field'] = (label, control, note) =>
    el('div', { class: 'field' }, el('div', { class: 'field-label', text: label }), control, note ? el('div', { class: 'field-note' }, note) : null);

  return {
    sound,
    button,
    field,
    segmented: (key, choices, current, onPick) =>
      el(
        'div',
        { class: 'seg', attrs: { role: 'group' } },
        ...choices.map((c) =>
          button(c.label, () => onPick(c.value), {
            key: `${key}:${String(c.value)}`,
            disabled: c.disabled === true,
            pressed: c.value === current,
          }),
        ),
      ),
    slider: (key, range, format, onInput) => {
      const output = el('output', { text: format(range.value) });
      const input = el('input', {
        type: 'range',
        attrs: { min: String(range.min), max: String(range.max), step: String(range.step), 'aria-label': range.label },
      });
      input.value = String(range.value);
      input.dataset['key'] = key;
      input.addEventListener('input', () => {
        output.textContent = format(input.valueAsNumber);
        onInput(input.valueAsNumber);
      });
      input.addEventListener('change', () => sound('move'));
      return el('div', { class: 'slider' }, input, output);
    },
  };
};
