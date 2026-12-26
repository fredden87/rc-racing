import type { BrandId } from '@/shared';
import type { ElectricSpec, NitroSpec } from '@/features/powertrain';
import type { TireId } from '@/features/surfaces';
import type { VehicleParams } from '@/features/vehicle-dynamics';

export type BodyStyle = 'buggy2' | 'buggy4' | 'truggy' | 'monster' | 'shortcourse' | 'touring' | 'formula' | 'crawler' | 'drift' | 'rally';
export type LiveryPattern = 'sweep' | 'split' | 'bolt' | 'stripes' | 'checker' | 'scallop' | 'blocks' | 'plain';

/** Colours are CSS hex strings in sRGB. */
export interface Livery {
  readonly id: string;
  readonly name: string;
  readonly base: string;
  readonly accent: string;
  readonly trim: string;
  readonly pattern: LiveryPattern;
  /** Credits. 0 = comes with the car. */
  readonly price: number;
}

/** How one particular car is painted. Custom colours replace the livery's own. */
/** The dyes for the nylon of a wheel. */
export type RimDye = 'white' | 'yellow' | 'black' | 'grey' | 'orange' | 'blue' | 'green';

export interface CarLook {
  readonly livery: string;
  readonly custom: { readonly base: string; readonly accent: string; readonly trim: string } | null;
  /** The pattern it is masked with. None is that of the livery. */
  readonly mask?: LiveryPattern | null;
  /** 0..99 */
  readonly number: number;
  /** The colour of its wheels. None is that of the kit. */
  readonly rims?: RimDye | null;
  /** Wears the light kit. */
  readonly lights?: boolean;
  /** Whose stickers are on the bonnet and the wing. Without one they are those of the game itself. */
  readonly sponsor?: BrandId | null;
}

/** Workshop choices. Sliders run from -1 to 1, 0 is the kit setup. */
export interface CarSetup {
  readonly tire: TireId;
  /** -1 short (acceleration) .. 1 tall (top speed). */
  readonly gearing: number;
  /** -1 soft .. 1 stiff. */
  readonly stiffness: number;
  /** -1 low .. 1 high. */
  readonly rideHeight: number;
  /** Electric only: how hard the motor slows the car off the throttle. -1 off .. 1 double. */
  readonly dragBrake: number;
  /** Electric only: motor timing. -1 mild and cool .. 1 advanced: more revs, more current, more heat. */
  readonly timing: number;
  /** Nitro only: the main needle. -1 rich: cool, thirsty and lazy .. 1 lean: sharp, frugal and hot. */
  readonly needle: number;
}

export interface CarSpec {
  readonly id: string;
  readonly name: string;
  readonly className: string;
  readonly personality: string;
  /** Credits. 0 = owned from the start. */
  readonly price: number;
  readonly style: BodyStyle;
  readonly defaultTire: TireId;
  readonly chassis: Omit<VehicleParams, 'tires' | 'mass'> & {
    /** Mass without powertrain, kg. */
    readonly rollerMass: number;
    readonly gripFront: number;
    readonly gripRear: number;
  };
  readonly electric: { readonly spec: ElectricSpec; readonly mass: number };
  readonly nitro: { readonly spec: NitroSpec; readonly mass: number };
  readonly liveries: readonly Livery[];
}
