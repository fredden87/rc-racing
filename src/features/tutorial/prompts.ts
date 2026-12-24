/** What the lesson says, worded for whatever the player is holding. No DOM here. */
import type { Control } from '@/features/input';
import type { StepId } from './lesson';

export type Device = 'keys' | 'pad' | 'touch';

const NAMED: Readonly<Record<string, string>> = {
  ArrowUp: 'Up arrow',
  ArrowDown: 'Down arrow',
  ArrowLeft: 'Left arrow',
  ArrowRight: 'Right arrow',
  Space: 'Space',
  ShiftLeft: 'Left Shift',
  ShiftRight: 'Right Shift',
  Enter: 'Enter',
  Escape: 'Esc',
};

/** A KeyboardEvent.code as it is printed on the key. */
export const keyName = (code: string): string => NAMED[code] ?? code.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Numpad ');

export interface Words {
  readonly throttle: string;
  readonly brake: string;
  readonly steer: string;
  readonly reset: string;
}

export const wordsFor = (device: Device, bindings: Readonly<Record<Control, readonly string[]>>): Words => {
  if (device === 'pad')
    return { throttle: 'the right trigger', brake: 'the left trigger', steer: 'the left stick', reset: 'the Y button' };
  if (device === 'touch')
    return { throttle: 'the throttle pad', brake: 'the brake pad', steer: 'the steering pad', reset: 'the Marshal button' };
  const key = (c: Control): string => keyName(bindings[c][0] ?? '');
  return { throttle: key('throttle'), brake: key('brake'), steer: `${key('left')} and ${key('right')}`, reset: key('reset') };
};

export interface Prompt {
  readonly title: string;
  readonly text: string;
}

export const promptFor = (step: StepId, w: Words): Prompt => {
  switch (step) {
    case 'steer':
      return { title: 'Trigger and wheel', text: `Pull the trigger with ${w.throttle}. Steer a left and a right with ${w.steer}.` };
    case 'brake':
      return { title: 'Braking', text: `Build up speed on a straight with ${w.throttle}, then brake with ${w.brake} until you have all but stopped.` };
    case 'air':
      return { title: 'In the air', text: `Drive on to the big tabletop. While airborne, ${w.throttle} lifts the nose and ${w.brake} drops it.` };
    case 'reset':
      return { title: 'Call a marshal', text: `Upside down or stuck? Press ${w.reset}. Try it now.` };
    case 'electric-launch':
      return { title: 'Electric: the launch', text: `Back on the start line, electric car. Stand still, then one full pull with ${w.throttle} and hold it.` };
    case 'electric-drag':
      return { title: 'Electric: lift off', text: `Get rolling, then let go of everything and feel the car slow down on its own.` };
    case 'nitro-launch':
      return { title: 'Nitro: the launch', text: `The same start line, nitro car. Stand still, then full ${w.throttle}. Listen: the engine revs, the clutch bites, then it goes.` };
    case 'nitro-shift':
      return { title: 'Nitro: second gear', text: `Hold the trigger open down the straight until the two-speed shifts.` };
    case 'summary':
      return { title: 'Race control: lesson complete', text: '' };
  }
};

export const SUMMARY = [
  'Electric: all its pull at once, lighter, quieter. In long races the pit crew swaps the pack.',
  'Nitro: a beat of lag, a clutch and two gears, more top speed. It carries fuel and must stop for more.',
  'Neither wins everywhere. Pick for the track and the length of the race.',
] as const;
