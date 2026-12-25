import type { Slice } from '@/shared';
import { registerCamera } from './view/rig';

export type { CameraMode, CameraRig } from './view/rig';
export { CameraRigService } from './view/rig';
export type { OnBoard } from './view/onboard';
export { createOnBoard, ONBOARD_FOV } from './view/onboard';

export const cameraSlice: Slice = { id: 'camera', register: registerCamera };
