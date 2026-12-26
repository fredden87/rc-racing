import { describe, expect, it } from 'vitest';
import type { PowerType } from '@/features/powertrain';
import { defaultSetup } from '../build';
import { CARS, CRAWLER, DRIFTER } from '../catalog';
import { carDims } from './dims';
import { bodyShape } from './shapes';
import { profileOf } from './shell';
import { anchorsOf } from './suspension';

const POWERS: readonly PowerType[] = ['electric', 'nitro'];
const cases = [...CARS, CRAWLER, DRIFTER].flatMap((spec) => POWERS.map((power) => ({ name: `${spec.name} ${power}`, spec, power })));

describe.each(cases)('$name shocks', ({ spec, power }) => {
  const d = carDims(spec, power, defaultSetup(spec));
  const profile = profileOf(bodyShape(d), d);

  it('keeps its towers under the bodywork', () => {
    // A buggy and a formula car wear them in the open.
    if (['buggy2', 'buggy4', 'formula'].includes(d.style)) return;
    for (const a of anchorsOf(d, profile))
      for (const x of [a.towerX, a.towerX + 0.005]) {
        const roof = profile.topAt(a.towerZ, x);
        expect(roof === -Infinity || roof > a.towerY + 0.004).toBe(true);
      }
  });

  it('leaves the spring a good part of the shock', () => {
    for (const a of anchorsOf(d, profile)) {
      expect(a.covered).toBeGreaterThanOrEqual(0);
      expect(a.covered).toBeLessThanOrEqual(0.75);
      expect(a.towerX).toBeGreaterThan(a.inner);
    }
  });
});
