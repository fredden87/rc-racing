import { cameraSlice } from '@/features/camera';
import { inputSlice } from '@/features/input';
import { menuSlice } from '@/features/menu';
import { raceSlice } from '@/features/race';
import type { Slice } from '@/shared';

/** Every slice of the game, in registration order: providers before users. */
export const SLICES: readonly Slice[] = [inputSlice, raceSlice, cameraSlice, menuSlice];
