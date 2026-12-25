import { el } from '@/shared';

/** Lets the browser save a text as a file. */
export const saveFile = (name: string, text: string): void => {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  el('a', { attrs: { href: url, download: name } }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

/** A hidden file input: put it in the page and click it to let the player choose a file. */
export const filePicker = (read: (text: string) => void, failed: () => void): HTMLInputElement => {
  const input = el('input', { type: 'file', attrs: { accept: '.json,application/json', hidden: '' } });
  input.addEventListener('change', () => {
    void input.files?.[0]?.text().then(read, failed);
  });
  return input;
};
