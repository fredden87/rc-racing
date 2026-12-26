import { distanceText } from '@/shared';
import type { CarLog } from './types';

const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** The page of a car in a line. */
export const logText = ({ laps, metres, mains, wins, podiums }: CarLog): string => {
  const driven = `${count(laps, 'lap', 'laps')}, ${distanceText(metres)}.`;
  if (mains === 0) return driven;
  const podium = podiums - wins;
  const how = [wins > 0 ? `${wins} won` : '', podium > 0 ? `${podium}${wins > 0 ? ' more' : ''} on the podium` : ''].filter((t) => t !== '');
  return `${driven} ${count(mains, 'main', 'mains')}${how.length > 0 ? `, ${how.join(', ')}` : ''}.`;
};
