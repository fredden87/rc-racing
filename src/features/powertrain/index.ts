import { createElectric } from './electric';
import { createNitro } from './nitro';
import type { Powertrain, PowertrainSpec } from './types';

export type {
  ElectricSpec,
  NitroSpec,
  PowerType,
  Powertrain,
  PowertrainOutput,
  PowertrainSpec,
  PowertrainState,
} from './types';

export const createPowertrain = (spec: PowertrainSpec): Powertrain =>
  spec.type === 'electric' ? createElectric(spec) : createNitro(spec);
