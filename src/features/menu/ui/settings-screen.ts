import type { Setting } from '@/shared';
import { el, filePicker, saveFile, tidyText } from '@/shared';
import type { Control } from '@/features/input';
import { PlayerInputService } from '@/features/input';
import { keyLabel } from '@/features/hud';
import { SaveService } from '@/features/save-load';
import type { ScreenBuilder } from './env';
import { redraw } from './env';
import { canFill, fillScreen, isFull } from './fullscreen';

const GROUPS = ['Driving', 'Graphics', 'Audio', 'Controls', 'Interface'] as const;
type Tab = (typeof GROUPS)[number] | 'Save data';

const CONTROL_NAMES: readonly (readonly [Control, string])[] = [
  ['throttle', 'Throttle'],
  ['brake', 'Brake and reverse'],
  ['left', 'Steer left'],
  ['right', 'Steer right'],
  ['reset', 'Call a marshal'],
  ['camera', 'Change camera'],
  ['lookBack', 'Look back'],
  ['pause', 'Pause'],
];

export const settingsScreen: ScreenBuilder = (env, root, params) => {
  const { ctx, kit } = env;
  const input = ctx.services.get(PlayerInputService);
  const save = ctx.services.get(SaveService);
  const back = (): void => ctx.nav.go(params['from'] === 'race' ? 'race' : 'menu');
  const refresh = (): void => redraw(env, root, render);
  let tab: Tab = 'Driving';
  let listening: Control | null = null;
  let message = '';
  let wiping = false;
  let gamepad: HTMLElement | null = null;

  // Captured before anyone else, so the pressed key is bound and does nothing besides.
  const capture = (e: KeyboardEvent): void => {
    const control = listening;
    if (control === null) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    listening = null;
    // Escape cancels, except where it is a sensible key to bind.
    if (e.code !== 'Escape' || control === 'pause') {
      input.bind(control, e.code);
      kit.sound('accept');
    } else kit.sound('back');
    refresh();
  };
  window.addEventListener('keydown', capture, true);

  const settingField = (s: Setting): HTMLElement => {
    const set = (value: boolean | string): void => {
      ctx.settings.set(s.id, value);
      refresh();
    };
    if (s.kind === 'toggle')
      return kit.field(s.label, kit.segmented(s.id, [{ value: true, label: 'On' }, { value: false, label: 'Off' }], ctx.settings.toggle(s.id), set), s.hint);
    if (s.kind === 'choice') return kit.field(s.label, kit.segmented(s.id, s.options, ctx.settings.choice(s.id), set), s.hint);
    if (s.kind === 'text') {
      const input = el('input', { class: 'words', type: 'text', value: ctx.settings.text(s.id), attrs: { maxlength: String(s.most), placeholder: s.blank, 'aria-label': s.label, spellcheck: 'false', autocomplete: 'off' } });
      input.dataset['key'] = s.id;
      const keep = (): void => ctx.settings.set(s.id, tidyText(input.value, s.most));
      // Kept at every letter, as a click on Back takes the field away before it can say that it changed.
      input.oninput = keep;
      input.onchange = () => (input.value = ctx.settings.text(s.id));
      input.addEventListener('keydown', (e) => {
        if (e.code === 'Enter') input.blur();
      });
      return kit.field(s.label, input, s.hint);
    }
    const percent = s.min >= 0 && s.max <= 1;
    const digits = String(s.step).split('.')[1]?.length ?? 0;
    return kit.field(
      s.label,
      kit.slider(
        s.id,
        { min: s.min, max: s.max, step: s.step, value: ctx.settings.number(s.id), label: s.label },
        (v) => (percent ? `${Math.round(v * 100)}%` : v.toFixed(digits)),
        (v) => ctx.settings.set(s.id, Math.min(s.max, Math.max(s.min, v))),
      ),
      s.hint,
    );
  };

  const remap = (): Node[] => {
    const pad = el('p', { class: 'field-note', attrs: { 'aria-live': 'polite' } });
    gamepad = pad;
    return [
      el('h3', { text: 'Keys' }),
      el(
        'div',
        { class: 'keys' },
        ...CONTROL_NAMES.map(([control, name]) =>
          el(
            'div',
            { class: 'key-row' },
            el('span', { text: name }),
            el('span', { class: 'key-caps' }, ...input.bindings[control].map((code) => el('kbd', { text: keyLabel(code) }))),
            kit.button(
              listening === control ? 'Press a key' : 'Change',
              () => {
                listening = listening === control ? null : control;
                refresh();
              },
              { key: `bind:${control}`, label: `Change the key for ${name}`, pressed: listening === control },
            ),
          ),
        ),
      ),
      el(
        'div',
        { class: 'actions' },
        kit.button(
          'Reset keys',
          () => {
            listening = null;
            input.resetBindings();
            refresh();
          },
          { key: 'bind-reset' },
        ),
      ),
      el('h3', { text: 'Gamepad' }),
      pad,
      el('p', { class: 'field-note', text: 'Left stick or d-pad steers, right trigger is throttle, left trigger brakes. Y calls a marshal, X changes camera, Start pauses.' }),
    ];
  };

  const data = (): Node[] => {
    const json = save.exportJson();
    const box = el('textarea', { attrs: { readonly: '', rows: '6', 'aria-label': 'Your save data', spellcheck: 'false' } });
    box.value = json;
    const paste = el('textarea', { attrs: { rows: '4', placeholder: 'Paste a save here', 'aria-label': 'Save data to import', spellcheck: 'false' } });
    const apply = (text: string): void => {
      const error = save.importJson(text);
      message = error ?? 'Save imported.';
      kit.sound(error ? 'deny' : 'accept');
      refresh();
    };
    const file = filePicker(apply, () => {
      message = 'That file could not be read.';
      refresh();
    });
    const download = (): void => saveFile('tenths-save.json', json);
    const copy = (): void => {
      const byHand = (): void => {
        box.select();
        message = document.execCommand('copy') ? 'Copied.' : 'Selected: copy it with your keyboard.';
        note.textContent = message;
      };
      if (!navigator.clipboard) return byHand();
      void navigator.clipboard.writeText(json).then(() => {
        message = 'Copied.';
        note.textContent = message;
      }, byHand);
    };
    const note = el('p', { class: 'data-message', text: message, attrs: { role: 'status' } });
    return [
      !save.persistent &&
        el('p', { class: 'warning', text: 'This browser is not keeping data between visits. Export your save before you close the tab.' }),
      note,
      el('h3', { text: 'Export' }),
      box,
      el('div', { class: 'actions' }, kit.button('Download file', download, { key: 'export' }), kit.button('Copy text', copy, { key: 'copy' })),
      el('h3', { text: 'Import' }),
      paste,
      el(
        'div',
        { class: 'actions' },
        kit.button('Import text', () => apply(paste.value), { key: 'import-text' }),
        kit.button('Choose file', () => file.click(), { key: 'import-file' }),
        file,
      ),
      el('h3', { text: 'Start over' }),
      wiping
        ? el(
            'div',
            { class: 'confirm' },
            el('span', { text: 'Erase credits, cars, records and settings for good?' }),
            kit.button(
              'Yes, erase everything',
              () => {
                wiping = false;
                save.wipe();
                message = 'Everything is back to the start.';
                refresh();
              },
              { class: 'btn-danger', key: 'wipe-yes' },
            ),
            kit.button(
              'Keep my save',
              () => {
                wiping = false;
                refresh();
              },
              { key: 'wipe-no', sound: 'back' },
            ),
          )
        : el(
            'div',
            { class: 'actions' },
            kit.button(
              'Erase save data',
              () => {
                wiping = true;
                refresh();
              },
              { key: 'wipe' },
            ),
          ),
    ].filter((n) => n !== false);
  };

  const content = (): Node[] => {
    gamepad = null;
    if (tab === 'Save data') return data();
    const fields = ctx.settings.items.filter((s) => s.group === tab).map(settingField);
    if (tab === 'Graphics' && canFill())
      fields.unshift(
        kit.field(
          'Full screen',
          kit.segmented('fullscreen', [{ value: true, label: 'On' }, { value: false, label: 'Off' }], isFull(), (on) => void fillScreen(on)),
          'The F key does the same anywhere. The browser wants to be asked anew on every visit.',
        ),
      );
    if (tab === 'Driving')
      fields.push(
        el(
          'div',
          { class: 'actions' },
          kit.button(
            'Assists off',
            () => {
              ctx.settings.set('driving.steering', 0);
              ctx.settings.set('driving.stability', 0);
              refresh();
            },
            { key: 'assists-off' },
          ),
        ),
      );
    return tab === 'Controls' ? [...fields, ...remap()] : fields;
  };

  const render = (): Node[] => {
    const tabs: Tab[] = [...GROUPS.filter((g) => g === 'Controls' || ctx.settings.items.some((s) => s.group === g)), 'Save data'];
    return [
      el(
        'div',
        { class: 'page' },
        el(
          'header',
          { class: 'page-head' },
          kit.button('Back', back, { class: 'btn-quiet', key: 'back', sound: 'back' }),
          el('h2', { text: 'Settings' }),
        ),
        el(
          'div',
          { class: 'settings-body' },
          el(
            'nav',
            { class: 'tabs', attrs: { 'aria-label': 'Settings groups' } },
            ...tabs.map((t) => {
              const button = kit.button(
                t,
                () => {
                  tab = t;
                  listening = null;
                  wiping = false;
                  message = '';
                  refresh();
                },
                { class: 'tab', key: `tab:${t}`, pressed: t === tab },
              );
              if (t === tab) button.dataset['main'] = '';
              return button;
            }),
          ),
          el('div', { class: 'page-body settings-pane', attrs: { 'data-scroll': '' } }, ...content()),
        ),
      ),
    ];
  };

  document.addEventListener('fullscreenchange', refresh);
  refresh();
  return {
    back,
    tick: () => {
      if (!gamepad) return;
      const name = input.gamepadName;
      const status = name ? `Connected: ${name}` : 'No gamepad found. Plug one in and press a button.';
      if (gamepad.textContent !== status) gamepad.textContent = status;
    },
    dispose: () => {
      window.removeEventListener('keydown', capture, true);
      document.removeEventListener('fullscreenchange', refresh);
    },
  };
};
