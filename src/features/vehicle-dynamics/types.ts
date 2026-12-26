import type { Quat, Vec3 } from '@/shared';
import type { Powertrain } from '@/features/powertrain';

export interface VehicleParams {
  /** Ready to run without fuel, kg. */
  readonly mass: number;
  /** Radii of gyration about the left, up and forward axes, m. */
  readonly gyration: Readonly<Vec3>;
  readonly cgHeight: number;
  readonly wheelbase: number;
  readonly trackFront: number;
  readonly trackRear: number;
  /** Static share of the weight on the front wheels. */
  readonly weightFront: number;
  readonly wheelRadiusFront: number;
  readonly wheelRadiusRear: number;
  readonly wheelInertia: number;
  readonly suspension: {
    /** Full travel at the wheel, m. */
    readonly travel: number;
    /** Wheel rate, N/m. */
    readonly stiffness: number;
    /** Ns/m. */
    readonly bump: number;
    readonly rebound: number;
    readonly antiRollFront: number;
    readonly antiRollRear: number;
    /** 0 = lateral force acts at the ground, 1 = at the centre of gravity (no body roll). */
    readonly rollCenter: number;
  };
  readonly tires: {
    /** Multiplier per surface index. */
    readonly table: Float32Array;
    readonly front: number;
    readonly rear: number;
  };
  /** Speed below which slip is measured against a constant, m/s. A car made for creeping needs a lower one, or it slides off every slope. */
  readonly slipFloor?: number;
  readonly steering: {
    readonly maxAngle: number;
    readonly rate: number;
    /**
     * A drift car's gyro: the angle in radians it hangs its tail out at with the wheel held right over. The front wheels then look where the car
     * is going by themselves, and the driver steers how far it stands across.
     */
    readonly gyro?: number;
  };
  readonly drive: {
    /** Share of torque to the front axle. 0 = rear-wheel drive. */
    readonly front: number;
    /** 0 = open differentials, 1 = locked. */
    readonly lock: number;
  };
  /** Total brake torque, Nm, and the share on the front axle. */
  readonly brakes: { readonly torque: number; readonly front: number };
  readonly aero: { readonly drag: number; readonly downforce: number };
  /** Collision hull: half width, half length, and heights of floor and roof above the CG. */
  readonly hull: {
    readonly halfWidth: number;
    readonly halfLength: number;
    readonly floor: number;
    readonly roof: number;
  };
  /** How strongly throttle and brake pitch the car in the air. */
  readonly airControl: number;
  /** Position of the fuel tank relative to the CG. */
  readonly tank: Readonly<Vec3>;
}

export interface DriveInput {
  /** -1 left .. +1 right. */
  steer: number;
  /** 0..1. */
  throttle: number;
  /** 0..1. Held at a standstill, it becomes reverse. */
  brake: number;
}

export interface Assists {
  /** 0..1. Gives the front tyres no more lock than they can use and countersteers for you. */
  steering: number;
  /** 0..1. Anti-lock brakes, traction control, yaw damping, and in the air levelling and a nose that follows the course. */
  stability: number;
  /** Freestyle: in the air the trigger turns the car right over, and letting go of it brings the wheels down again. */
  tricks?: boolean;
  /** Keeps a nitro engine on its toes while the car rolls, so that it pulls as soon as the trigger does. */
  revs?: boolean;
}

export interface WheelState {
  /** Axle position relative to the CG at full droop, body axes. */
  readonly mount: Vec3;
  readonly radius: number;
  readonly front: boolean;
  /** Metres from full droop. */
  compression: number;
  /** Steering angle in radians, positive to the left (about +y). */
  steer: number;
  /** Rotation speed, rad/s, and accumulated rotation for rendering. */
  omega: number;
  angle: number;
  grounded: boolean;
  /** 0..1 how far its arm is bent: the wheel points outwards and holds less. */
  bend: number;
  load: number;
  /** Combined slip relative to the tyre's peak. Above 1 the tyre slides. */
  slip: number;
  /** Speed of the tread over the ground, m/s. */
  slideSpeed: number;
  surface: number;
  readonly contact: Vec3;
}

export type ContactKind = 'ground' | 'landing' | 'wall' | 'car';

export interface Pose {
  readonly position: Vec3;
  readonly rotation: Quat;
}

export interface Vehicle {
  readonly params: VehicleParams;
  readonly powertrain: Powertrain;
  readonly input: DriveInput;
  readonly assists: Assists;
  /** Centre of gravity. */
  readonly position: Vec3;
  readonly rotation: Quat;
  readonly velocity: Vec3;
  readonly angularVelocity: Vec3;
  /** Front left, front right, rear left, rear right. */
  readonly wheels: readonly [WheelState, WheelState, WheelState, WheelState];
  /** Speed along the nose, m/s. Negative in reverse. */
  readonly forwardSpeed: number;
  readonly speed: number;
  readonly yaw: number;
  /** Seconds since the last wheel touched the ground. 0 when driving. */
  readonly airTime: number;
  /** y of the body's up axis: 1 upright, -1 on its roof. */
  readonly upright: number;
  /** Frozen cars (grid, pit service) keep still but the powertrain and springs still run. */
  held: boolean;
  /** Called for hits worth hearing or seeing. `speed` is the closing speed in m/s. */
  onContact: ((kind: ContactKind, speed: number, point: Readonly<Vec3>) => void) | null;
  step(dt: number): void;
  /** Sets it down at rest on the ground, facing `yaw`. */
  place(x: number, z: number, yaw: number): void;
  /** Pose between the last two steps, for rendering. */
  readPose(alpha: number, out: Pose): void;
}
