/** Speeds as people read them. The simulation knows metres per second only. */
export const SPEED_UNITS = { kmh: { name: 'km/h', factor: 3.6, far: 'km', metres: 1000 }, mph: { name: 'mph', factor: 2.236936, far: 'miles', metres: 1609.344 } } as const;
export type SpeedUnit = keyof typeof SPEED_UNITS;

let unit: SpeedUnit = 'kmh';
/** What the player wants to read, for every display at once. */
export const setSpeedUnit = (to: SpeedUnit): void => {
  unit = to;
};
export const speedUnit = (): string => SPEED_UNITS[unit].name;
/** Metres per second as a whole number in the unit chosen. */
export const speedNumber = (metres: number): number => Math.round(metres * SPEED_UNITS[unit].factor);
export const speedText = (metres: number): string => `${speedNumber(metres)} ${speedUnit()}`;
/** A long way, in what goes with the unit of speed: kilometres or miles. */
export const distanceText = (metres: number): string => `${(metres / SPEED_UNITS[unit].metres).toFixed(1)} ${SPEED_UNITS[unit].far}`;
