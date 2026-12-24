import { existsSync } from 'node:fs';
import { platform } from 'node:os';

// How to get a real graphics card in an automated Chrome. Without this it falls back to software and a few frames a second.
const wsl = platform() === 'linux' && existsSync('/dev/dxg');
const angle = platform() === 'darwin' ? 'metal' : platform() === 'win32' ? 'd3d11' : 'gl-egl';

export const gpuArgs = [`--use-angle=${angle}`, '--enable-gpu', '--ignore-gpu-blocklist'];
/** Under WSL, Mesa has to be told to use the card of the Windows host. */
export const gpuEnv = wsl ? { GALLIUM_DRIVER: 'd3d12', LD_LIBRARY_PATH: '/usr/lib/wsl/lib' } : {};
