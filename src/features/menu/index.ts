import type { Slice } from '@/shared';
import { registerMenu } from './ui/screens';

export const menuSlice: Slice = { id: 'menu', register: registerMenu };
