import type { Dims } from './dims';

/**
 * One cross-section of a body shell, right half: sill (w0, y0), belt line (w1, y1), top edge (w2, y2)
 * and the centre line (yc). `rail` marks an open pickup bed: the deck sits below the side rails.
 */
export interface Station {
  readonly z: number;
  readonly y0: number;
  readonly w0: number;
  readonly y1: number;
  readonly w1: number;
  readonly y2: number;
  readonly w2: number;
  readonly yc: number;
  readonly rail?: boolean;
}

/** Where the cab's windows are: the z of the windscreen base, roof front, roof back and rear window base. */
export interface Greenhouse {
  readonly cowl: number;
  readonly roofFront: number;
  readonly roofRear: number;
  readonly back: number;
}

export interface WingShape {
  readonly z: number;
  readonly y: number;
  readonly span: number;
  readonly chord: number;
  /** Height of the end plates. */
  readonly plate: number;
}

export interface BodyShape {
  /** From tail to nose, z ascending. */
  readonly stations: readonly Station[];
  readonly greenhouse: Greenhouse;
  /** Wheel arches cut out of the sides, or null when the wheels stand clear of the shell. */
  readonly arches: { readonly radius: number; readonly frontY: number; readonly rearY: number } | null;
  readonly wing: WingShape | null;
  /** Ahead of the front wheels, on a car with open ones. */
  readonly frontWing?: WingShape;
  /** Where the driver's helmet looks out of an open cockpit. */
  readonly driver?: { readonly y: number; readonly z: number; readonly radius: number };
  /** Buggies carry separate pods beside the cab. */
  readonly pods: { readonly from: number; readonly to: number; readonly inner: number; readonly outer: number; readonly top: number } | null;
  /** A dorsal fin from the roof to the tail. */
  readonly fin: boolean;
  /** Where along the car the side number goes. */
  readonly door: number;
  /** Body posts, along the centre line. */
  readonly posts: readonly number[];
}

type Row = readonly [number, number, number, number, number, number, number, number, boolean?];

const stationsOf = (rows: readonly Row[]): Station[] =>
  rows
    .map(([z, y0, w0, y1, w1, y2, w2, yc, rail]) => ({ z, y0, w0, y1, w1, y2, w2, yc, rail: rail === true }))
    .sort((a, b) => a.z - b.z);

export const bodyShape = (d: Dims): BodyShape => {
  const f = d.front.z;
  const r = d.rear.z;
  const bump = d.travel - d.front.sag;
  switch (d.style) {
    case 'buggy2':
      return {
        stations: stationsOf([
          [f + 0.03, -0.02, 0.012, -0.014, 0.015, -0.01, 0.008, -0.009],
          [f, -0.021, 0.026, -0.005, 0.029, 0.007, 0.017, 0.01],
          [f - 0.03, -0.022, 0.038, 0, 0.042, 0.015, 0.025, 0.019],
          [f - 0.07, -0.022, 0.05, 0.012, 0.053, 0.022, 0.033, 0.027],
          [f - 0.115, -0.022, 0.055, 0.018, 0.057, 0.056, 0.032, 0.062],
          [f - 0.165, -0.022, 0.055, 0.018, 0.057, 0.059, 0.03, 0.065],
          [f - 0.222, -0.022, 0.048, 0.011, 0.047, 0.031, 0.023, 0.035],
          [f - 0.258, -0.02, 0.036, 0, 0.035, 0.013, 0.019, 0.016],
        ]),
        greenhouse: { cowl: f - 0.07, roofFront: f - 0.115, roofRear: f - 0.165, back: f - 0.222 },
        arches: null,
        wing: { z: r - 0.048, y: d.rear.rest + d.rear.radius + 0.032, span: d.rear.half * 1.55, chord: 0.056, plate: 0.028 },
        pods: { from: r + 0.052, to: f - 0.062, inner: 0.046, outer: d.front.half - d.front.width / 2 - 0.008, top: d.deck + 0.024 },
        fin: false,
        door: f - 0.15,
        posts: [f - 0.045, f - 0.232],
      };
    case 'buggy4':
      return {
        stations: stationsOf([
          [f + 0.036, -0.019, 0.016, -0.013, 0.019, -0.008, 0.01, -0.007],
          [f, -0.02, 0.031, -0.003, 0.034, 0.009, 0.021, 0.012],
          [f - 0.03, -0.021, 0.043, 0.002, 0.046, 0.017, 0.029, 0.021],
          [f - 0.065, -0.021, 0.052, 0.012, 0.056, 0.022, 0.035, 0.026],
          [f - 0.118, -0.021, 0.056, 0.018, 0.058, 0.051, 0.032, 0.058],
          [f - 0.165, -0.021, 0.056, 0.018, 0.058, 0.052, 0.028, 0.059],
          [f - 0.232, -0.021, 0.05, 0.012, 0.049, 0.029, 0.023, 0.033],
          [r - 0.008, -0.019, 0.03, 0, 0.029, 0.011, 0.016, 0.014],
        ]),
        greenhouse: { cowl: f - 0.065, roofFront: f - 0.118, roofRear: f - 0.165, back: f - 0.232 },
        arches: null,
        wing: { z: r - 0.045, y: d.rear.rest + d.rear.radius + 0.03, span: d.rear.half * 1.6, chord: 0.058, plate: 0.03 },
        pods: { from: r + 0.048, to: f - 0.055, inner: 0.048, outer: d.front.half - d.front.width / 2 - 0.006, top: d.deck + 0.022 },
        fin: true,
        door: f - 0.145,
        posts: [f - 0.042, f - 0.238],
      };
    case 'truggy':
      return {
        stations: stationsOf([
          [f + 0.045, -0.012, 0.03, -0.004, 0.035, 0.01, 0.024, 0.012],
          [f + 0.01, -0.019, 0.05, 0.018, 0.058, 0.034, 0.04, 0.038],
          [f - 0.05, -0.022, 0.066, 0.034, 0.074, 0.048, 0.05, 0.053],
          [f - 0.085, -0.022, 0.072, 0.04, 0.079, 0.055, 0.056, 0.059],
          [f - 0.128, -0.022, 0.074, 0.044, 0.081, 0.088, 0.052, 0.093],
          [f - 0.205, -0.022, 0.074, 0.044, 0.081, 0.089, 0.052, 0.094],
          [f - 0.228, -0.022, 0.074, 0.044, 0.081, 0.058, 0.06, 0.059],
          [f - 0.244, -0.022, 0.072, 0.044, 0.079, 0.034, 0.062, 0.034, true],
          [r, -0.022, 0.068, 0.044, 0.074, 0.036, 0.056, 0.036, true],
          [r - 0.055, -0.012, 0.05, 0.032, 0.057, 0.028, 0.042, 0.028, true],
        ]),
        greenhouse: { cowl: f - 0.085, roofFront: f - 0.128, roofRear: f - 0.205, back: f - 0.228 },
        arches: null,
        wing: { z: r - 0.066, y: d.rear.rest + d.rear.radius + 0.042, span: d.rear.half * 1.45, chord: 0.072, plate: 0.036 },
        pods: null,
        fin: false,
        door: f - 0.165,
        posts: [f - 0.03, r - 0.02],
      };
    case 'monster':
      return {
        stations: stationsOf([
          [f + 0.072, 0.05, 0.088, 0.066, 0.1, 0.083, 0.085, 0.085],
          [f + 0.055, 0.042, 0.108, 0.082, 0.124, 0.094, 0.1, 0.098],
          [f, 0.04, 0.116, 0.095, 0.152, 0.105, 0.112, 0.109],
          [f - 0.075, 0.036, 0.113, 0.099, 0.128, 0.109, 0.102, 0.113],
          [f - 0.122, 0.036, 0.113, 0.099, 0.126, 0.156, 0.092, 0.163],
          [f - 0.21, 0.036, 0.113, 0.099, 0.126, 0.157, 0.092, 0.164],
          [f - 0.232, 0.036, 0.113, 0.099, 0.126, 0.11, 0.102, 0.113],
          [f - 0.248, 0.036, 0.113, 0.097, 0.131, 0.074, 0.104, 0.074, true],
          [r, 0.04, 0.116, 0.096, 0.15, 0.075, 0.108, 0.075, true],
          [r - 0.072, 0.05, 0.104, 0.09, 0.122, 0.076, 0.092, 0.076, true],
        ]),
        greenhouse: { cowl: f - 0.075, roofFront: f - 0.122, roofRear: f - 0.21, back: f - 0.232 },
        arches: {
          radius: d.front.radius + 0.008,
          frontY: d.front.rest + bump * 0.45,
          rearY: d.rear.rest + (d.travel - d.rear.sag) * 0.45,
        },
        wing: null,
        pods: null,
        fin: false,
        door: f - 0.165,
        posts: [f + 0.015, r - 0.035],
      };
    case 'shortcourse':
      return {
        stations: stationsOf([
          [r - 0.082, -0.01, 0.105, 0.048, 0.122, 0.048, 0.098, 0.048, true],
          [r - 0.064, -0.023, 0.123, 0.064, 0.143, 0.056, 0.11, 0.056, true],
          [r, -0.03, 0.131, 0.073, 0.153, 0.06, 0.11, 0.06, true],
          [f - 0.265, -0.03, 0.128, 0.07, 0.141, 0.059, 0.11, 0.059, true],
          [f - 0.25, -0.03, 0.128, 0.068, 0.138, 0.083, 0.09, 0.085],
          [f - 0.215, -0.03, 0.128, 0.066, 0.136, 0.112, 0.082, 0.119],
          [f - 0.13, -0.03, 0.128, 0.066, 0.136, 0.111, 0.082, 0.118],
          [f - 0.075, -0.03, 0.128, 0.067, 0.139, 0.074, 0.096, 0.08],
          [f, -0.03, 0.131, 0.074, 0.153, 0.081, 0.11, 0.081],
          [f + 0.06, -0.027, 0.125, 0.041, 0.141, 0.052, 0.11, 0.056],
          [f + 0.09, -0.013, 0.1, 0.012, 0.112, 0.03, 0.092, 0.033],
        ]),
        greenhouse: { cowl: f - 0.075, roofFront: f - 0.13, roofRear: f - 0.215, back: f - 0.25 },
        arches: { radius: d.front.radius + 0.007, frontY: d.front.rest + bump * 0.4, rearY: d.rear.rest + (d.travel - d.rear.sag) * 0.4 },
        wing: null,
        pods: null,
        fin: false,
        door: f - 0.17,
        posts: [f - 0.02, r - 0.025],
      };
    case 'touring':
      return {
        stations: stationsOf([
          [r - 0.066, -0.021, 0.074, 0.018, 0.079, 0.023, 0.06, 0.023],
          [r - 0.055, -0.027, 0.087, 0.029, 0.091, 0.036, 0.07, 0.036],
          [r, -0.028, 0.093, 0.041, 0.099, 0.044, 0.064, 0.04],
          [f - 0.215, -0.028, 0.092, 0.036, 0.096, 0.044, 0.064, 0.044],
          [f - 0.16, -0.028, 0.09, 0.03, 0.093, 0.063, 0.048, 0.068],
          [f - 0.115, -0.028, 0.09, 0.03, 0.093, 0.062, 0.05, 0.067],
          [f - 0.055, -0.028, 0.09, 0.03, 0.094, 0.037, 0.068, 0.04],
          [f, -0.028, 0.092, 0.04, 0.099, 0.044, 0.062, 0.031],
          [f + 0.045, -0.029, 0.089, -0.001, 0.097, 0.008, 0.072, 0.011],
          [f + 0.072, -0.027, 0.062, -0.018, 0.07, -0.012, 0.05, -0.01],
        ]),
        greenhouse: { cowl: f - 0.055, roofFront: f - 0.115, roofRear: f - 0.16, back: f - 0.215 },
        arches: { radius: d.front.radius + 0.004, frontY: d.front.rest + 0.006, rearY: d.rear.rest + 0.006 },
        wing: { z: r - 0.05, y: 0.058, span: d.halfWidth * 1.75, chord: 0.032, plate: 0.022 },
        pods: null,
        fin: false,
        door: f - 0.135,
        posts: [f - 0.02, r - 0.012],
      };
    case 'rally':
      // A hatchback: short bonnet, tall cab, and a roof that runs on to the tail and ends in a wing.
      return {
        stations: stationsOf([
          [r - 0.068, -0.01, 0.084, 0.022, 0.09, 0.044, 0.076, 0.046],
          [r - 0.058, -0.021, 0.094, 0.032, 0.098, 0.053, 0.076, 0.056],
          [r - 0.026, -0.024, 0.098, 0.046, 0.103, 0.088, 0.06, 0.093],
          [r, -0.024, 0.101, 0.049, 0.107, 0.093, 0.06, 0.099],
          [f - 0.15, -0.024, 0.092, 0.044, 0.098, 0.095, 0.061, 0.101],
          [f - 0.106, -0.024, 0.092, 0.044, 0.098, 0.093, 0.062, 0.099],
          [f - 0.056, -0.024, 0.094, 0.045, 0.1, 0.055, 0.079, 0.059],
          [f, -0.024, 0.101, 0.049, 0.107, 0.051, 0.08, 0.051],
          [f + 0.044, -0.023, 0.097, 0.026, 0.102, 0.039, 0.084, 0.04],
          [f + 0.06, -0.02, 0.09, 0.014, 0.095, 0.03, 0.078, 0.032],
          [f + 0.068, -0.016, 0.083, 0.006, 0.087, 0.022, 0.073, 0.024],
        ]),
        greenhouse: { cowl: f - 0.056, roofFront: f - 0.106, roofRear: r - 0.022, back: r - 0.058 },
        arches: { radius: d.front.radius + 0.005, frontY: d.front.rest + 0.007, rearY: d.rear.rest + 0.007 },
        wing: { z: r - 0.056, y: 0.106, span: d.halfWidth * 1.45, chord: 0.036, plate: 0.02 },
        pods: null,
        fin: false,
        door: f - 0.148,
        posts: [f + 0.032, r + 0.012],
      };
    case 'drift':
      // A two-door saloon with three clear boxes: long flat bonnet, upright cab, a boot with a wing on tall struts, and wide arches.
      return {
        stations: stationsOf([
          [r - 0.07, -0.018, 0.082, 0.02, 0.088, 0.033, 0.074, 0.034],
          [r - 0.06, -0.027, 0.093, 0.03, 0.097, 0.042, 0.078, 0.043],
          [r, -0.029, 0.101, 0.043, 0.107, 0.046, 0.072, 0.046],
          [f - 0.224, -0.029, 0.093, 0.035, 0.097, 0.046, 0.072, 0.047],
          [f - 0.184, -0.029, 0.09, 0.031, 0.094, 0.073, 0.054, 0.078],
          [f - 0.13, -0.029, 0.09, 0.031, 0.094, 0.073, 0.055, 0.078],
          [f - 0.082, -0.029, 0.092, 0.032, 0.095, 0.041, 0.074, 0.044],
          [f, -0.029, 0.101, 0.043, 0.107, 0.041, 0.074, 0.037],
          [f + 0.05, -0.031, 0.097, 0.018, 0.101, 0.03, 0.084, 0.031],
          [f + 0.068, -0.031, 0.092, 0.013, 0.096, 0.025, 0.08, 0.027],
          [f + 0.076, -0.029, 0.086, 0.007, 0.09, 0.018, 0.075, 0.02],
        ]),
        greenhouse: { cowl: f - 0.082, roofFront: f - 0.13, roofRear: f - 0.184, back: f - 0.224 },
        arches: { radius: d.front.radius + 0.005, frontY: d.front.rest + 0.004, rearY: d.rear.rest + 0.004 },
        wing: { z: r - 0.052, y: 0.084, span: d.halfWidth * 1.9, chord: 0.042, plate: 0.03 },
        pods: null,
        fin: false,
        door: f - 0.155,
        posts: [f + 0.03, r - 0.012],
      };
    case 'crawler':
      // An old pickup, cut down to what fits between the wheels: short nose, upright cab, an open bed that tapers off.
      return {
        stations: stationsOf([
          [f + 0.052, 0.014, 0.036, 0.034, 0.044, 0.05, 0.036, 0.052],
          [f + 0.036, 0.006, 0.046, 0.044, 0.053, 0.058, 0.043, 0.061],
          [f - 0.02, 0.0, 0.05, 0.048, 0.058, 0.063, 0.046, 0.067],
          [f - 0.062, -0.006, 0.068, 0.05, 0.075, 0.066, 0.058, 0.07],
          [f - 0.085, -0.008, 0.076, 0.052, 0.082, 0.114, 0.06, 0.12],
          [f - 0.16, -0.008, 0.076, 0.052, 0.082, 0.116, 0.061, 0.122],
          [f - 0.176, -0.008, 0.074, 0.052, 0.08, 0.066, 0.064, 0.068],
          [f - 0.19, -0.006, 0.07, 0.052, 0.076, 0.044, 0.062, 0.044, true],
          [r + 0.02, 0.004, 0.056, 0.052, 0.062, 0.044, 0.05, 0.044, true],
          [r - 0.045, 0.02, 0.046, 0.052, 0.052, 0.046, 0.042, 0.046, true],
        ]),
        greenhouse: { cowl: f - 0.062, roofFront: f - 0.085, roofRear: f - 0.16, back: f - 0.176 },
        arches: null,
        wing: null,
        pods: null,
        fin: false,
        door: f - 0.122,
        posts: [f + 0.012, r - 0.01],
      };
    case 'formula':
      return {
        stations: stationsOf([
          [f + 0.064, -0.015, 0.008, -0.011, 0.01, -0.007, 0.006, -0.006],
          [f + 0.03, -0.015, 0.013, -0.006, 0.015, 0.001, 0.009, 0.003],
          [f, -0.016, 0.018, 0, 0.021, 0.01, 0.013, 0.012],
          [f - 0.045, -0.017, 0.026, 0.006, 0.029, 0.019, 0.019, 0.022],
          [f - 0.082, -0.018, 0.034, 0.01, 0.036, 0.024, 0.024, 0.026],
          [f - 0.122, -0.018, 0.039, 0.011, 0.041, 0.026, 0.024, 0.026],
          [f - 0.134, -0.018, 0.04, 0.012, 0.042, 0.042, 0.011, 0.048],
          [f - 0.165, -0.018, 0.041, 0.012, 0.042, 0.039, 0.011, 0.045],
          [f - 0.215, -0.018, 0.039, 0.009, 0.039, 0.024, 0.013, 0.029],
          [r - 0.004, -0.016, 0.026, 0.004, 0.026, 0.012, 0.011, 0.015],
          [r - 0.03, -0.012, 0.014, 0, 0.014, 0.006, 0.007, 0.008],
        ]),
        greenhouse: { cowl: f - 0.082, roofFront: f - 0.134, roofRear: f - 0.165, back: f - 0.215 },
        arches: null,
        wing: { z: r - 0.05, y: 0.043, span: d.rear.half * 1.86, chord: 0.038, plate: 0.05 },
        frontWing: { z: f + 0.057, y: -0.018, span: d.front.half * 2.1, chord: 0.036, plate: 0.02 },
        driver: { y: 0.031, z: f - 0.112, radius: 0.0125 },
        pods: { from: r + 0.058, to: f - 0.084, inner: 0.037, outer: 0.07, top: d.deck + 0.031 },
        fin: true,
        door: f - 0.152,
        posts: [f + 0.014, r + 0.012],
      };
  }
};
