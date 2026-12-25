import { defineEvent } from '@/shared';

/** Something another slice has the voice say. Cut off by the next one that is urgent, like all calls. */
export const Spoken = defineEvent<{ readonly text: string; readonly urgent: boolean }>('audio.spoken');
