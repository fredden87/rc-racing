import type { Slice } from '@/shared';
import { defineEvent } from '@/shared';

/** Emit for interface sounds. */
export const UiSound = defineEvent<'move' | 'accept' | 'back' | 'buy' | 'deny'>('audio.ui');

export const audioSlice: Slice = { id: 'audio', register: () => undefined };
