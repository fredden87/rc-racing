import * as THREE from 'three';
import { clamp01, lerp } from '@/shared';
import type { Weather } from '@/features/surfaces';
import type { Stage } from '@/shared/render';
import type { TimeOfDay, VenueStyle } from '../types';
import { indoors } from '../venue';

/** Everything that makes a time of day: sky, key light, haze and lens settings. */
export interface Mood {
  readonly sunDirection: readonly [number, number, number];
  readonly sun: string;
  readonly sunIntensity: number;
  readonly zenith: string;
  /** The sky between the two, which is most of what a driver sees. Warm and blue mixed would only be grey. */
  readonly middle: string;
  readonly horizon: string;
  readonly soil: string;
  readonly cloud: string;
  readonly cover: number;
  readonly stars: number;
  readonly disc: number;
  readonly fog: string;
  readonly fogNear: number;
  readonly fogFar: number;
  readonly exposure: number;
  readonly bloom: number;
  readonly environment: number;
}

const DAY: Record<TimeOfDay, Mood> = {
  morning: {
    sunDirection: [0.68, 0.42, -0.45], sun: '#ffd4a6', sunIntensity: 3.1, zenith: '#3f79bd', middle: '#9cc3e2', horizon: '#f6d9b4', soil: '#6d5a46', cloud: '#fff0e0', cover: 0.5,
    stars: 0, disc: 1, fog: '#dccdbd', fogNear: 24, fogFar: 105, exposure: 1.02, bloom: 0.36, environment: 0.93,
  },
  noon: {
    sunDirection: [0.34, 0.84, -0.42], sun: '#fff0da', sunIntensity: 3.3, zenith: '#2f6db6', middle: '#86b6de', horizon: '#c9dbe6', soil: '#6f6250', cloud: '#ffffff', cover: 0.54,
    stars: 0, disc: 1, fog: '#c6d4dc', fogNear: 30, fogFar: 125, exposure: 0.96, bloom: 0.26, environment: 0.75,
  },
  dusk: {
    sunDirection: [-0.78, 0.28, -0.4], sun: '#ffb47c', sunIntensity: 3.7, zenith: '#3a5fae', middle: '#9fa9d4', horizon: '#e9b694', soil: '#46464f', cloud: '#ffc3a0', cover: 0.46,
    stars: 0, disc: 1.3, fog: '#b3a09f', fogNear: 22, fogFar: 98, exposure: 1.32, bloom: 0.42, environment: 1.02,
  },
  night: {
    sunDirection: [-0.34, 0.82, -0.46], sun: '#dce6ff', sunIntensity: 1.7, zenith: '#03060f', middle: '#0b1226', horizon: '#1b2442', soil: '#0a0b0f', cloud: '#232b45', cover: 0.62,
    stars: 1, disc: 0, fog: '#141c30', fogNear: 18, fogFar: 85, exposure: 1.42, bloom: 0.62, environment: 0.85,
  },
};

/** What a race that starts at dusk ends in: the sun on the hedges, the first stars out, still light enough to drive. */
const LAST_LIGHT: Mood = {
  sunDirection: [-0.86, 0.15, -0.3], sun: '#ff935c', sunIntensity: 2.4, zenith: '#101a48', middle: '#5a4f80', horizon: '#a8747e', soil: '#23232e', cloud: '#c4757a', cover: 0.46,
  stars: 0.5, disc: 1.1, fog: '#565272', fogNear: 20, fogFar: 92, exposure: 1.42, bloom: 0.55, environment: 0.62,
};
/** Seconds from dusk to last light. */
const EVENING = 540;

/** The mood a time of day turns into while people race, null when it stays as it is. */
const laterMood = (venue: VenueStyle, time: TimeOfDay): Mood | null => (time === 'dusk' && !indoors(venue) ? LAST_LIGHT : null);

/** How far the evening has fallen after this many seconds of racing, 0..1. */
const eveningAt = (seconds: number): number => clamp01(seconds / EVENING);

const HALL: Record<'day' | 'night', Mood> = {
  day: { ...DAY.noon, sunDirection: [0.26, 0.9, -0.34], sun: '#fff3e2', sunIntensity: 1.9, fog: '#8b8d92', fogNear: 30, fogFar: 140, exposure: 1.02, bloom: 0.42, environment: 1.05 },
  night: { ...DAY.night, sunDirection: [0.26, 0.9, -0.34], sun: '#e6ecff', sunIntensity: 1.8, fog: '#23262f', fogNear: 20, fogFar: 110, exposure: 1.4, bloom: 0.6, environment: 0.95 },
};

/** By day the house lights are on for practice; at night they are down and the spots are up. */
const ARENA: Record<'day' | 'night', Mood> = {
  day: { ...HALL.day, sunIntensity: 2, fog: '#6d6f76', exposure: 1.14, environment: 0.9 },
  night: { ...HALL.night, sun: '#e4ecff', sunIntensity: 2.3, fog: '#15171d', fogNear: 26, fogFar: 120, exposure: 1.3, environment: 0.95 },
};

/** The colour with this share of its saturation left. */
const washed = (hex: string, left: number): string => {
  const c = new THREE.Color(hex);
  const grey = 0.3 * c.r + 0.59 * c.g + 0.11 * c.b;
  return `#${c.lerpColors(new THREE.Color(grey, grey, grey), c, left).getHexString()}`;
};

/** The same hour after a shower: high cloud breaking up, a paler sun through it and moist air. */
const afterRain = (m: Mood): Mood => ({
  ...m,
  sun: washed(m.sun, 0.75),
  sunIntensity: m.sunIntensity * 0.6,
  zenith: washed(m.zenith, 0.4),
  middle: washed(m.middle, 0.4),
  horizon: washed(m.horizon, 0.5),
  cloud: washed(m.cloud, 0.5),
  cover: m.cover - 0.2,
  stars: m.stars * 0.3,
  disc: m.disc * 0.5,
  fog: washed(m.fog, 0.5),
  fogNear: m.fogNear * 0.7,
  fogFar: m.fogFar * 0.85,
});

/** Cold air over snow: a lower sun, paler sky, and white ground that throws the light back up. */
const winter = (m: Mood): Mood => ({
  ...m,
  sunDirection: [m.sunDirection[0], m.sunDirection[1] * 0.62, m.sunDirection[2]],
  sun: washed(m.sun, 0.8),
  zenith: washed(m.zenith, 0.75),
  middle: washed(m.middle, 0.8),
  horizon: washed(m.horizon, 0.6),
  cloud: washed(m.cloud, 0.6),
  fog: washed(m.fog, 0.5),
  soil: '#98a2ad',
  exposure: m.exposure * 0.72,
  fogNear: m.fogNear * 0.8,
  bloom: m.bloom * 0.8,
});

/** Over a city the night is never black: its own light hangs in the haze behind the towers. */
const CITY_NIGHT: Mood = { ...DAY.night, zenith: '#060a18', middle: '#1c1c36', horizon: '#4a3f58', cloud: '#3a3650', stars: 0.35, fog: '#2f2d42', fogNear: 26, fogFar: 115 };

const moodOf = (venue: VenueStyle, time: TimeOfDay): Mood =>
  venue === 'hall' ? HALL[time === 'night' ? 'night' : 'day'] : venue === 'arena' ? ARENA[time === 'night' ? 'night' : 'day'] : venue === 'rooftop' && time === 'night' ? CITY_NIGHT : venue === 'winter' ? winter(DAY[time]) : DAY[time];

/** How much the air over the ground shimmers in the noon sun. Watered clay and lawn stay cooler than gravel. */
export const heatOf = (venue: VenueStyle, time: TimeOfDay): number =>
  time === 'noon' ? { beach: 1, claypark: 0.45, backyard: 0.45, floodlit: 0.45, harbour: 0.8, rooftop: 0.8, pitch: 0.35, hall: 0, winter: 0, arena: 0, fair: 0.45 }[venue] : 0;

const VERTEX = /* glsl */ `
varying vec3 vDirection;
void main() {
  vDirection = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const FRAGMENT = /* glsl */ `
uniform vec3 uZenith;
uniform vec3 uMiddle;
uniform vec3 uHorizon;
uniform vec3 uSoil;
uniform vec3 uCloud;
uniform vec3 uSunColor;
uniform vec3 uSunDirection;
uniform float uCover;
uniform float uStars;
uniform float uDisc;
varying vec3 vDirection;

float hash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float value(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(vec3(i, 1.0)), hash(vec3(i + vec2(1.0, 0.0), 1.0)), f.x), mix(hash(vec3(i + vec2(0.0, 1.0), 1.0)), hash(vec3(i + 1.0, 1.0)), f.x), f.y);
}
float clouds(vec2 p) {
  float sum = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 5; i++) {
    sum += amp * value(p);
    p = p * 2.13 + 7.3;
    amp *= 0.5;
  }
  return sum;
}

void main() {
  vec3 d = normalize(vDirection);
  float h = d.y;
  float up = clamp(h, 0.0, 1.0);
  float s = max(dot(d, uSunDirection), 0.0);
  vec3 col = mix(uMiddle, uZenith, pow(up, 0.75));
  // The warm band hugs the horizon, and climbs higher on the side of the sun.
  col = mix(col, uHorizon, exp(-up * mix(11.0, 5.0, s * s)));
  col += uSunColor * uDisc * (pow(s, 1400.0) * 14.0 + pow(s, 40.0) * 0.22 + pow(s, 5.0) * 0.12 * (1.0 - clamp(h, 0.0, 1.0)));
  if (h > 0.01) {
    vec2 p = d.xz / (h + 0.16) * 1.5;
    float thick = clouds(p);
    float c = smoothstep(uCover, uCover + 0.2, thick) * smoothstep(0.015, 0.11, h);
    // Thinner towards the sun means light from there: bright edges on that side, a soft grey belly on the other.
    float shade = clamp(0.5 + (thick - clouds(p + uSunDirection.xz * 0.22)) * 3.2, 0.0, 1.0);
    vec3 lit = uCloud * mix(0.72, 1.12, shade) + uSunColor * pow(s, 8.0) * 0.25 * uDisc;
    col = mix(col, lit, c * 0.88);
    if (uStars > 0.0) {
      vec3 cell = floor(d * 300.0);
      float glow = 1.0 - smoothstep(0.04, 0.3, length(fract(d * 300.0) - 0.5));
      float star = step(0.994, hash(cell)) * glow * smoothstep(0.06, 0.3, h) * (1.0 - c);
      col += vec3(0.75, 0.82, 1.0) * star * uStars * (0.4 + 1.4 * hash(cell + 3.0));
    }
  }
  col = mix(col, uSoil, smoothstep(0.0, -0.14, h));
  gl_FragColor = vec4(col, 1.0);
}`;

const domeUniforms = (mood: Mood) => {
  const color = (v: string): THREE.Uniform<THREE.Color> => new THREE.Uniform(new THREE.Color(v));
  return {
    uZenith: color(mood.zenith),
    uMiddle: color(mood.middle),
    uHorizon: color(mood.horizon),
    uSoil: color(mood.soil),
    uCloud: color(mood.cloud),
    uSunColor: color(mood.sun),
    uSunDirection: new THREE.Uniform(new THREE.Vector3(...mood.sunDirection).normalize()),
    uCover: new THREE.Uniform(mood.cover),
    uStars: new THREE.Uniform(mood.stars),
    uDisc: new THREE.Uniform(mood.disc),
  };
};
type DomeUniforms = ReturnType<typeof domeUniforms>;

const createDome = (uniforms: DomeUniforms, radius: number): THREE.Mesh => {
  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    side: THREE.BackSide,
    depthWrite: false,
    uniforms,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 20), material);
  dome.frustumCulled = false;
  dome.renderOrder = -1;
  return dome;
};

/** A glowing panel in the environment, so glossy shells have something to reflect. */
const softbox = (scene: THREE.Scene, color: string, power: number, x: number, y: number, z: number, w: number, h: number): void => {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }));
  mesh.position.set(x, y, z);
  mesh.lookAt(0, 0, 0);
  scene.add(mesh);
};

/** What a track under floodlights throws back up at the cars. The ground is lit on its own, so the sky knows nothing of it. */
const LIT_GROUND = '#6b5648';

const environmentScene = (mood: Mood, venue: VenueStyle, night: boolean): THREE.Scene => {
  const scene = new THREE.Scene();
  if (indoors(venue)) {
    const room = new THREE.Mesh(new THREE.BoxGeometry(60, 24, 44), new THREE.MeshBasicMaterial({ color: night ? '#14161f' : '#7d7a74', side: THREE.BackSide }));
    room.position.y = 9;
    scene.add(room);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 44), new THREE.MeshBasicMaterial({ color: venue === 'arena' ? (night ? '#4a3026' : '#6b4837') : night ? '#34384a' : '#3f4148' }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -2.5;
    scene.add(floor);
    for (let i = -2; i <= 2; i++) for (const z of [-9, 3, 15]) softbox(scene, '#f4f6ff', night ? 3 : 4.5, i * 10, 14, z, 6, 0.9);
    softbox(scene, '#f26a1b', night ? 1.5 : 0.5, -28, 4, 0, 30, 2);
    softbox(scene, '#3f7fc4', night ? 1.5 : 0.5, 28, 4, 0, 30, 2);
    return scene;
  }
  scene.add(createDome(domeUniforms(night && venue === 'floodlit' ? { ...mood, soil: LIT_GROUND } : mood), 80));
  if (night) for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const) softbox(scene, '#eef3ff', 9, x * 24, 17, z * 18, 3.4, 2);
  return scene;
};

export interface Sky {
  /** Keeps the dome around the camera. */
  follow(x: number, y: number, z: number): void;
  /** Moves the light on to where it is after this many seconds of racing. */
  advance(seconds: number, wetness: number, rain: number): void;
  /** The colour of the air now. */
  readonly haze: THREE.Color;
}

/** Slides every colour and number of the sky and the light from one mood to another. */
const createChange = (stage: Stage, uniforms: DomeUniforms, from: Mood, to: Mood, fog: THREE.Fog, background: THREE.Color): ((progress: number) => void) => {
  const a = domeUniforms(from);
  const b = domeUniforms(to);
  const haze = [new THREE.Color(from.fog), new THREE.Color(to.fog)] as const;
  let shown = 0;
  return (k) => {
    if (k === shown) return;
    shown = k;
    for (const key of ['uZenith', 'uMiddle', 'uHorizon', 'uSoil', 'uCloud', 'uSunColor'] as const) uniforms[key].value.lerpColors(a[key].value, b[key].value, k);
    for (const key of ['uCover', 'uStars', 'uDisc'] as const) uniforms[key].value = lerp(a[key].value, b[key].value, k);
    uniforms.uSunDirection.value.lerpVectors(a.uSunDirection.value, b.uSunDirection.value, k).normalize();
    stage.sunDirection.copy(uniforms.uSunDirection.value);
    stage.sun.color.copy(uniforms.uSunColor.value);
    stage.sun.intensity = lerp(from.sunIntensity, to.sunIntensity, k);
    stage.scene.environmentIntensity = lerp(from.environment, to.environment, k);
    stage.setExposure(lerp(from.exposure, to.exposure, k));
    stage.setBloom(lerp(from.bloom, to.bloom, k));
    fog.color.lerpColors(haze[0], haze[1], k);
    background.copy(fog.color);
    fog.near = lerp(from.fogNear, to.fogNear, k);
    fog.far = lerp(from.fogFar, to.fogFar, k);
  };
};

export const createSky = (root: THREE.Object3D, stage: Stage, venue: VenueStyle, time: TimeOfDay, weather: Weather): Sky => {
  const under = (m: Mood): Mood => (weather === 'dry' ? m : afterRain(m));
  const clear = moodOf(venue, time);
  const mood = weather === 'shower' ? clear : under(clear);
  const uniforms = domeUniforms(mood);
  const dome = createDome(uniforms, 130);
  root.add(dome);
  const env = environmentScene(mood, venue, time === 'night');
  stage.setEnvironment(env, mood.environment);
  env.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const mesh = o as THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
    mesh.geometry.dispose();
    mesh.material.dispose();
  });
  stage.sunDirection.set(...mood.sunDirection).normalize();
  stage.sun.color.set(mood.sun);
  stage.sun.intensity = mood.sunIntensity;
  stage.setExposure(mood.exposure);
  stage.setBloom(mood.bloom);
  const background = new THREE.Color(mood.fog);
  const fog = new THREE.Fog(mood.fog, mood.fogNear, mood.fogFar);
  stage.scene.background = background;
  stage.scene.fog = fog;
  const evening = laterMood(venue, time);
  // While a track dries the clouds break up, and before a shower they close in. At dusk the light still goes by the clock.
  const later = weather === 'drying' ? (evening ?? clear) : weather === 'shower' ? under(evening ?? clear) : evening && under(evening);
  const progress = (raced: number, wetness: number, rain: number): number => {
    if (evening) return Math.max(eveningAt(raced), rain * 0.7);
    return weather === 'shower' ? rain : 1 - wetness;
  };
  const change = later ? createChange(stage, uniforms, mood, later, fog, background) : null;
  let shown = 0;
  return {
    follow: (x, y, z) => dome.position.set(x, y, z),
    advance: (raced, wetness, rain) => {
      // The race looks at the sky once a second; the light has to glide.
      const goal = progress(raced, wetness, rain);
      shown += (goal - shown) * (shown === 0 && weather !== 'shower' ? 1 : 0.03);
      change?.(Math.abs(goal - shown) < 0.002 ? (shown = goal) : shown);
    },
    haze: fog.color,
  };
};
