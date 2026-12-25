/** Whether a #rrggbb colour is light, as the eye weighs it: it takes dark lettering then. */
export const isLight = (hex: string): boolean => {
  const n = Number.parseInt(hex.slice(1), 16);
  return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 128;
};
