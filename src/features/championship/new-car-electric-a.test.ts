import { TRACKS } from '@/features/tracks';
import { newCarTests } from './beginner.testkit';

newCarTests('electric', TRACKS.slice(0, 3).map((t) => t.id));
