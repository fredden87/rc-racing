import type { TrackDef } from './types';

const MARK = '-mirrored';

/**
 * The same track as seen in a mirror: every left-hander turns right. Jumps, widths and distances stay as they were, so what
 * holds for the one holds for the other, but the lap runs the other way round and the infield changes sides.
 */
export const mirror = (def: TrackDef): TrackDef => ({
  ...def,
  id: def.id + MARK,
  name: `${def.name}, mirrored`,
  mirrored: true,
  anticlockwise: !def.anticlockwise,
  nodes: def.nodes.map((n) => ({ ...n, x: -n.x })),
  pit: { ...def.pit, side: def.pit.side === 1 ? -1 : 1 },
  stand: { ...def.stand, x: -def.stand.x },
});

/** The track a mirrored one was made from, or the track itself. */
export const baseOf = (id: string): string => (id.endsWith(MARK) ? id.slice(0, -MARK.length) : id);

/** Whether an offset from the centre line lies on the inside of the lap. */
export const isInfield = (def: Pick<TrackDef, 'anticlockwise'>, offset: number): boolean => (def.anticlockwise ? offset > 0 : offset < 0);
