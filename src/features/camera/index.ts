import type { Slice } from '@/shared';
import { registerCamera } from './view/rig';

export type { CameraMode, CameraRig } from './view/rig';
export { CameraRigService } from './view/rig';

export const cameraSlice: Slice = { id: 'camera', register: registerCamera };
