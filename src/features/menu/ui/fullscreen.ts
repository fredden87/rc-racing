/** Full screen: a switch in the settings and the F key. Browsers only grant it on a press, so it cannot be kept between visits. */
import type { SliceContext } from '@/shared';
import { PlayerInputService } from '@/features/input';
import { RaceControlService } from '@/features/race';

/** Only some browsers can keep Escape for the game while the window is full. */
interface KeyboardLock {
  readonly keyboard?: { lock?(codes: readonly string[]): Promise<void> };
}

export const canFill = (): boolean => document.fullscreenEnabled;
export const isFull = (): boolean => !!document.fullscreenElement;

/** Whoever leaves with the key or the switch wants to drive on. */
let asked = false;

export const fillScreen = async (on: boolean): Promise<void> => {
  if (on === isFull() || !canFill()) return;
  try {
    if (on) {
      await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      // Out and in again so quickly that the browser told of it only once.
      asked = false;
      await (navigator as KeyboardLock).keyboard?.lock?.(['Escape']);
    } else {
      asked = true;
      await document.exitFullscreen();
    }
  } catch {
    // Refused by the browser: the game goes on as it was.
    asked = false;
  }
};

const typing = (target: EventTarget | null): boolean => target instanceof HTMLTextAreaElement || (target instanceof HTMLInputElement && target.type !== 'range');

export const watchFullscreen = (ctx: SliceContext): void => {
  const race = ctx.services.get(RaceControlService);
  const input = ctx.services.get(PlayerInputService);
  window.addEventListener('keydown', (e) => {
    if (e.code !== 'KeyF' || e.repeat || e.metaKey || e.ctrlKey || e.altKey || typing(e.target)) return;
    // The player may have given the key another job.
    if (Object.values(input.bindings).some((codes: readonly string[]) => codes.includes('KeyF'))) return;
    void fillScreen(!isFull());
  });
  document.addEventListener('fullscreenchange', () => {
    // Where the browser takes Escape for itself, the driver meant to pause.
    if (!isFull() && !asked && ctx.nav.current === 'race' && race.session) race.setPaused(true);
    asked = false;
  });
};
