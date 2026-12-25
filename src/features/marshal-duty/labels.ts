/** A tag on the screen, by the point it hangs over, px. */
export interface Label {
  readonly x: number;
  readonly y: number;
  readonly wide: number;
}

export interface Room {
  readonly x0: number;
  readonly x1: number;
  readonly y0: number;
  readonly y1: number;
}

/** What a tag needs from top to bottom, with a little air. */
const HIGH = 38;
const AIR = 5;
/** Where a tag goes when its place is taken, in steps of a tag: up first, as one stack over two cars reads best. */
const STEPS = [[0, 0], [0, -1], [1, 0], [-1, 0], [0, 1], [0, -2], [1, -1], [-1, -1], [2, 0], [-2, 0], [0, 2]] as const;

/** The nearest place for a tag that covers none of those that hang already. */
export const freePlace = (label: Label, taken: readonly Label[], room: Room): Label => {
  const beside = Math.max(label.wide, ...taken.map((t) => (t.wide + label.wide) / 2)) + AIR;
  for (const [across, down] of STEPS) {
    const x = label.x + across * beside;
    const y = label.y + down * HIGH;
    if (x < room.x0 || x > room.x1 || y < room.y0 || y > room.y1) continue;
    if (taken.every((t) => Math.abs(t.x - x) >= (t.wide + label.wide) / 2 || Math.abs(t.y - y) >= HIGH - 1)) return { ...label, x, y };
  }
  return label;
};
