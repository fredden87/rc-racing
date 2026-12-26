import * as THREE from 'three';
import type { Stage } from '@/shared/render';
import { canvasTexture } from '@/shared/render';
import type { Track } from '../types';

/** A post that has been hit: the way it fell, and how long ago. */
export interface Fallen {
  readonly away: number;
  readonly since: number;
}

export interface CrawlGates {
  /** `cleared` gates are behind the car. `posts` has two for every gate, left one first. */
  update(cleared: number, posts: readonly (Fallen | null)[], now: number): void;
  dispose(): void;
}

const POST = 0.3;
const PLATE = 0.085;
const NEXT = new THREE.Color('#ff6a1f');
const AHEAD = new THREE.Color('#f2ede0');
const DONE = new THREE.Color('#4e5a52');

/** The gates of a boulder course: two numbered posts each, and an arrow over the one that comes next. */
export const createCrawlGates = (track: Track, stage: Stage): CrawlGates => {
  const gates = track.course?.gates ?? [];
  const group = new THREE.Group();
  const pole = new THREE.CylinderGeometry(0.0075, 0.0075, POST, 8).translate(0, POST / 2, 0);
  const foot = new THREE.CylinderGeometry(0.026, 0.034, 0.016, 12).translate(0, 0.006, 0);
  const plate = new THREE.PlaneGeometry(PLATE, PLATE).translate(0, POST - PLATE / 2, 0.009);
  const back = new THREE.PlaneGeometry(PLATE, PLATE).rotateY(Math.PI).translate(0, POST - PLATE / 2, -0.009);
  const dark = new THREE.MeshStandardMaterial({ color: '#1c1f23', roughness: 0.6 });
  const textures: THREE.Texture[] = [];
  const looks = gates.map((_, i) => {
    const map = canvasTexture(96, 96, (g) => {
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, 96, 96);
      g.fillStyle = '#14171b';
      g.font = '800 72px "Arial Narrow", Arial, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(String(i + 1), 48, 52, 86);
    });
    textures.push(map);
    return { paint: new THREE.MeshStandardMaterial({ roughness: 0.5 }), sign: new THREE.MeshStandardMaterial({ map, roughness: 0.6 }) };
  });
  const posts = gates.flatMap((g, i) => {
    const look = looks[i];
    if (!look) return [];
    return [1, -1].map((side) => {
      const x = g.x + Math.cos(g.yaw) * g.half * side;
      const z = g.z - Math.sin(g.yaw) * g.half * side;
      const node = new THREE.Group();
      node.position.set(x, track.ground.heightAt(x, z), z);
      const turn = new THREE.Group();
      turn.rotation.y = g.yaw + Math.PI;
      const stick = new THREE.Mesh(pole, look.paint);
      stick.castShadow = true;
      turn.add(stick, new THREE.Mesh(foot, dark), new THREE.Mesh(plate, look.sign), new THREE.Mesh(back, look.sign));
      node.add(turn);
      group.add(node);
      return node;
    });
  });
  // It has to be found among the rocks from any side, so it turns.
  const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.12, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff6a1f').multiplyScalar(1.6) }));
  group.add(arrow);
  stage.scene.add(group);
  const axis = new THREE.Vector3();
  let painted = -1;
  return {
    update: (cleared, fallen, now) => {
      if (cleared !== painted) {
        painted = cleared;
        looks.forEach(({ paint, sign }, i) => {
          const tone = i < cleared ? DONE : i === cleared ? NEXT : AHEAD;
          paint.color.copy(tone);
          sign.color.copy(tone);
        });
      }
      posts.forEach((node, i) => {
        const hit = fallen[i];
        // Over in a third of a second, with a little bounce.
        const t = hit ? Math.min(1, hit.since / 0.34) : 0;
        const tilt = 1.42 * t * t * (1 + 0.25 * Math.sin(t * Math.PI));
        if (hit) node.quaternion.setFromAxisAngle(axis.set(Math.cos(hit.away), 0, -Math.sin(hit.away)), Math.min(tilt, 1.5));
        else node.quaternion.identity();
      });
      const next = gates[cleared];
      arrow.visible = next !== undefined;
      if (!next) return;
      arrow.position.set(next.x, track.ground.heightAt(next.x, next.z) + 0.5 + 0.035 * Math.sin(now * 4), next.z);
      arrow.rotation.y = now * 1.8;
    },
    dispose: () => {
      group.removeFromParent();
      for (const g of [pole, foot, plate, back, arrow.geometry]) g.dispose();
      for (const m of [dark, arrow.material, ...looks.flatMap((l) => [l.paint, l.sign])]) m.dispose();
      for (const t of textures) t.dispose();
    },
  };
};
