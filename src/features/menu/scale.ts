/** How much menus and displays are enlarged. They are laid out for a window of up to 1920 x 1080: on a larger one they would be tiny. */

export const SIZES = { normal: { name: 'Normal', by: 1 }, large: { name: 'Large', by: 1.2 }, largest: { name: 'Largest', by: 1.45 } } as const;
export type Size = keyof typeof SIZES;

/** The least window, in the pixels of the layout, that text may be enlarged to. */
const ROOM = { width: 1100, height: 640 } as const;

export const scaleFor = (width: number, height: number, size: Size): number => {
  const natural = Math.max(1, Math.min(width / 1920, height / 1080));
  const room = Math.max(1, Math.min(width / ROOM.width, height / ROOM.height));
  return Math.min(natural * SIZES[size].by, room);
};
