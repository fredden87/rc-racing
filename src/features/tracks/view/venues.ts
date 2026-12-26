import * as THREE from 'three';
import { fbm2, lerp, smoothstep } from '@/shared';
import { arena, arenaLamps } from './arena';
import { beach, shore } from './beach';
import { clayPark } from './clay-park';
import { fair, fairLamps } from './fair';
import { floodlit, mastSpots } from './floodlit';
import type { Canopy } from './foliage';
import { garden } from './garden';
import type { Horizon } from './ground';
import { hall, hallLamps } from './hall';
import { harbour, QUAY } from './harbour';
import type { Site } from './kit';
import type { Terrain, VenueLife } from './outskirts';
import { footballGround, PITCH_ROUND } from './pitch';
import type { Kit } from './props';
import { deckLamps, rooftop, STREET } from './rooftop';
import { winterWood, woodedHills } from './winter';

const hills: Horizon = (x, z, beyond) => {
  const rise = smoothstep(7, 22, beyond) * 0.8 + smoothstep(28, 80, beyond) * 5.5;
  return rise * (0.45 + fbm2(x / 19, z / 19, 301, 4));
};

export const venueTerrain = (site: Site): Terrain => {
  const { venue } = site.track.def;
  const night = site.time === 'night';
  if (venue === 'hall')
    return {
      pools: hallLamps(site).map((p) => ({ ...p, radius: 4.4, strength: night ? 0.75 : 0.4 })),
      lamp: new THREE.Color('#e9eeff').multiplyScalar(night ? 0.75 : 0.45),
      horizon: () => 0,
    };
  if (venue === 'arena')
    return {
      pools: arenaLamps(site).map((p) => ({ x: p.aimX, z: p.aimZ, radius: 5.2, strength: night ? 0.7 : 0.3 })),
      lamp: new THREE.Color('#e4ecff').multiplyScalar(night ? 0.8 : 0.4),
      horizon: () => 0,
    };
  if (venue === 'floodlit')
    return {
      pools: mastSpots(site).map((p) => ({ x: p.x, z: p.aimZ, radius: 11, strength: night ? 0.62 : 0.2 })),
      lamp: new THREE.Color('#dce8ff').multiplyScalar(night ? 1.15 : 0.6),
      horizon: hills,
    };
  if (venue === 'fair')
    return {
      pools: fairLamps(site).map((p) => ({ x: p.x, z: p.aimZ, radius: 11, strength: night ? 0.6 : 0.2 })),
      lamp: new THREE.Color('#ffe6c0').multiplyScalar(night ? 1.1 : 0.5),
      horizon: (x, z, beyond) => hills(x, z, beyond) * smoothstep(24, 40, beyond),
    };
  if (venue === 'beach') {
    const sea = shore(site);
    return {
      pools: [],
      lamp: new THREE.Color(0),
      horizon: (x, z, beyond) => {
        const dunes = smoothstep(3, 12, beyond) * (0.3 + Math.max(0, fbm2(x / 8, z / 8, 307, 3) + 0.25) * 2.2) + smoothstep(30, 80, beyond) * 2.5;
        return lerp(dunes, -1.6, smoothstep(sea - 5, sea + 2, z));
      },
    };
  }
  if (venue === 'harbour') return { pools: [], lamp: new THREE.Color(0), horizon: (_x, z) => (z > site.bounds.z1 + QUAY - 5 ? -4 : 0) };
  if (venue === 'rooftop')
    return {
      pools: deckLamps(site).map((p) => ({ x: p.aimX, z: p.aimZ, radius: 10, strength: night ? 0.6 : 0.2 })),
      lamp: new THREE.Color('#ffe3bd').multiplyScalar(night ? 1.1 : 0.5),
      horizon: () => -STREET,
    };
  if (venue === 'pitch') return { pools: [], lamp: new THREE.Color(0), horizon: (x, z, beyond) => hills(x, z, beyond) * smoothstep(PITCH_ROUND, PITCH_ROUND + 12, beyond) };
  if (venue === 'winter') return { pools: [], lamp: new THREE.Color(0), horizon: woodedHills };
  return { pools: [], lamp: new THREE.Color(0), horizon: hills };
};

export const dressVenue = (kit: Kit, canopy: Canopy, terrain: Terrain, root: THREE.Object3D): VenueLife => {
  const { venue } = kit.site.track.def;
  if (venue === 'hall') return hall(kit, kit.site.time === 'night');
  if (venue === 'arena') return arena(kit, kit.site.time === 'night', root);
  if (venue === 'backyard') return garden(kit, canopy, terrain);
  if (venue === 'beach') return beach(kit, canopy, terrain, root);
  if (venue === 'harbour') return harbour(kit, root);
  if (venue === 'rooftop') return rooftop(kit, root);
  if (venue === 'pitch') return footballGround(kit, canopy, terrain);
  if (venue === 'winter') return winterWood(kit, canopy, terrain, root);
  if (venue === 'fair') return fair(kit, canopy, terrain, root);
  if (venue === 'floodlit') return floodlit(kit, canopy, terrain, root);
  return clayPark(kit, canopy, terrain);
};
