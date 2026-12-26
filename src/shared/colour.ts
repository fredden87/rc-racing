/** Whether a #rrggbb colour is light, as the eye weighs it: it takes dark lettering then. */
export const isLight = (hex: string): boolean => {
  const n = Number.parseInt(hex.slice(1), 16);
  return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 128;
};

/** How different two #rrggbb colours look, from 0 for the same to about 760 for black and white. */
export const colourGap = (a: string, b: string): number => {
  const [x, y] = [Number.parseInt(a.slice(1), 16), Number.parseInt(b.slice(1), 16)];
  const red = ((x >> 16) + (y >> 16)) / 2;
  const dr = (x >> 16) - (y >> 16);
  const dg = ((x >> 8) & 255) - ((y >> 8) & 255);
  const db = (x & 255) - (y & 255);
  return Math.sqrt((2 + red / 256) * dr * dr + 4 * dg * dg + (2 + (255 - red) / 256) * db * db);
};
