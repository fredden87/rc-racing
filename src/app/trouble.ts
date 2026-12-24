import { el } from '@/shared';

/** Whether this browser can draw the game at all. three reports it by throwing, which would leave an empty page. */
export const canDraw = (): boolean => {
  const gl = document.createElement('canvas').getContext('webgl2');
  // Browsers allow only so many contexts at a time: hand this one back.
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return gl !== null;
};

/** Covers everything with what went wrong and a way on. */
const notice = (title: string, text: string): void => {
  if (document.querySelector('.trouble')) return;
  const again = el('button', { class: 'btn btn-primary', type: 'button', text: 'Reload', onclick: () => location.reload() });
  document.body.append(
    el(
      'div',
      { class: 'trouble', attrs: { role: 'alertdialog', 'aria-labelledby': 'trouble-title', 'aria-describedby': 'trouble-text' } },
      el('div', { class: 'trouble-sheet' }, el('h1', { text: title, attrs: { id: 'trouble-title' } }), el('p', { text, attrs: { id: 'trouble-text' } }), again),
    ),
  );
  again.focus();
};

export const tellNoGraphics = (): void =>
  notice(
    'No 3D graphics',
    'Tenths needs WebGL 2, and this browser does not offer it. Turn on hardware acceleration in the browser settings, or try a current Chrome, Safari or Firefox.',
  );

/** The driver may take the graphics card away, after sleep for instance. What was on it is gone, so the page starts over. */
export const watchGraphics = (canvas: HTMLCanvasElement): void =>
  canvas.addEventListener('webglcontextlost', () =>
    notice('The picture was lost', 'The graphics card stopped answering. Your credits, cars and records are saved; a race under way has to be started again.'),
  );
