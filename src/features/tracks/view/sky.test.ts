import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { Weather } from '@/features/surfaces';
import type { Stage } from '@/shared/render';
import type { TimeOfDay, VenueStyle } from '../types';
import { createSky } from './sky';

const light = (venue: VenueStyle, time: TimeOfDay, seconds: number, weather: Weather = 'dry', wetness = weather === 'dry' ? 0 : 1) => {
  const scene = new THREE.Scene();
  const stage = {
    scene,
    sun: new THREE.DirectionalLight(),
    sunDirection: new THREE.Vector3(),
    setEnvironment: (_: THREE.Scene, k: number) => {
      scene.environmentIntensity = k;
    },
    setExposure: () => undefined,
    setBloom: () => undefined,
  } as unknown as Stage;
  createSky(new THREE.Group(), stage, venue, time, weather).advance(seconds, wetness, 0);
  return { height: stage.sunDirection.y, sun: stage.sun.intensity, sky: scene.environmentIntensity, haze: (scene.fog as THREE.Fog).color.getHex(), back: (scene.background as THREE.Color).getHex() };
};

describe('the light during a race', () => {
  it('goes at dusk: the sun sinks but never sets, and stops there', () => {
    const [start, middle, end] = [light('beach', 'dusk', 0), light('beach', 'dusk', 270), light('beach', 'dusk', 540)];
    for (const key of ['height', 'sun', 'sky'] as const) {
      expect(middle[key]).toBeLessThan(start[key]);
      expect(end[key]).toBeLessThan(middle[key]);
    }
    expect(end.height).toBeGreaterThan(0.1);
    expect(end.haze).not.toBe(start.haze);
    expect(end.back).toBe(end.haze);
    expect(light('beach', 'dusk', 5000)).toEqual(end);
  });

  it('is paler and hazier after rain, at any hour', () => {
    for (const time of ['morning', 'noon', 'dusk', 'night'] as const) {
      expect(light('claypark', time, 0, 'wet').sun).toBeLessThan(light('claypark', time, 0).sun * 0.8);
      expect(light('claypark', time, 0, 'wet').haze).not.toBe(light('claypark', time, 0).haze);
    }
  });

  it('clears up while the track dries', () => {
    const [soaked, half, dry] = [1, 0.5, 0].map((w) => light('claypark', 'noon', 60, 'drying', w));
    expect(soaked).toEqual(light('claypark', 'noon', 60, 'wet'));
    expect(half?.sun).toBeGreaterThan(soaked?.sun ?? 9);
    expect(dry).toEqual(light('claypark', 'noon', 60));
  });

  it('stays as it is at any other time and in the hall', () => {
    for (const [venue, time] of [['beach', 'noon'], ['claypark', 'morning'], ['floodlit', 'night'], ['hall', 'noon']] as const)
      expect(light(venue, time, 540)).toEqual(light(venue, time, 0));
  });
});
