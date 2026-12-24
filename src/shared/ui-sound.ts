import { defineEvent } from './events';

/** Emit for interface sounds. Any screen may ask for one; the audio slice plays it. */
export const UiSound = defineEvent<'move' | 'accept' | 'back' | 'buy' | 'deny'>('ui.sound');
