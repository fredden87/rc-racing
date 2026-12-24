import * as THREE from 'three';
import { createRng } from '@/shared';
import type { Stage } from '@/shared/render';
import { canvasTexture, castInstanced, disposeTree } from '@/shared/render';

/** A pit table at a club meeting, lit for a product shot. Owns the stage's look while it lives. */
export interface Workshop {
  /** Put the car in here: y = 0 is the top of the turntable. */
  readonly turntable: THREE.Group;
  dispose(): void;
}

const FONT = "'Avenir Next Condensed', 'Arial Narrow', 'Roboto Condensed', Arial, sans-serif";
const TABLE = -0.022;

const standard = (color: string, roughness = 0.7, metalness = 0): THREE.MeshStandardMaterial =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness });

const mesh = (geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh => {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
};

/** A thin rod from one point to another. */
const rod = (material: THREE.Material, from: readonly [number, number, number], to: readonly [number, number, number], radius: number): THREE.Mesh => {
  const a = new THREE.Vector3(...from);
  const d = new THREE.Vector3(...to).sub(a);
  const length = d.length();
  const m = mesh(new THREE.CylinderGeometry(radius, radius, length, 8), material);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return m;
};

const cable = (material: THREE.Material, points: readonly (readonly [number, number, number])[], radius: number): THREE.Mesh =>
  mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), 40, radius, 6), material);

const woodTexture = (): THREE.Texture => {
  const rng = createRng(31);
  return canvasTexture(1024, 640, (g) => {
    g.fillStyle = '#5a4230';
    g.fillRect(0, 0, 1024, 640);
    for (let i = 0; i < 900; i++) {
      g.strokeStyle = rng.next() > 0.5 ? 'rgba(30,18,10,0.18)' : 'rgba(150,112,76,0.14)';
      g.lineWidth = rng.range(0.6, 3);
      const y = rng.range(0, 640);
      const x = rng.range(-200, 1024);
      g.beginPath();
      g.moveTo(x, y);
      g.bezierCurveTo(x + 90, y + rng.range(-6, 6), x + 180, y + rng.range(-6, 6), x + rng.range(200, 420), y + rng.range(-4, 4));
      g.stroke();
    }
    // Years of knife marks.
    g.strokeStyle = 'rgba(235,220,200,0.14)';
    g.lineWidth = 1;
    for (let i = 0; i < 90; i++) {
      const x = rng.range(0, 1024);
      const y = rng.range(0, 640);
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + rng.range(-30, 30), y + rng.range(-30, 30));
      g.stroke();
    }
  });
};

const towelTexture = (): THREE.Texture => {
  const rng = createRng(7);
  return canvasTexture(1024, 768, (g) => {
    g.fillStyle = '#22272c';
    g.fillRect(0, 0, 1024, 768);
    // Terry weave.
    for (let i = 0; i < 22000; i++) {
      g.fillStyle = rng.next() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.18)';
      g.fillRect(rng.range(0, 1024), rng.range(0, 768), 3, 3);
    }
    g.fillStyle = '#ff6a1f';
    g.fillRect(0, 34, 1024, 30);
    g.fillRect(0, 704, 1024, 30);
    g.fillStyle = '#f3eee3';
    g.fillRect(0, 76, 1024, 8);
    g.fillRect(0, 684, 1024, 8);
    g.font = `italic 900 92px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('TENTHS', 512, 610);
    g.font = `700 34px ${FONT}`;
    g.fillStyle = '#a3aba9';
    g.fillText('CLUB PIT TOWEL', 512, 660);
  });
};

/** The wall behind the table: pegboard, a banner and the heat sheet. */
const wallTexture = (): THREE.Texture =>
  canvasTexture(2048, 1024, (g) => {
    g.fillStyle = '#343b40';
    g.fillRect(0, 0, 2048, 1024);
    g.fillStyle = '#15191c';
    for (let y = 24; y < 1024; y += 40)
      for (let x = 24; x < 2048; x += 40) {
        g.beginPath();
        g.arc(x, y, 5, 0, Math.PI * 2);
        g.fill();
      }
    g.fillStyle = '#14181b';
    g.fillRect(470, 90, 1108, 190);
    g.fillStyle = '#ff6a1f';
    g.fillRect(470, 264, 1108, 16);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `italic 900 112px ${FONT}`;
    g.fillStyle = '#f3eee3';
    g.fillText('TENTHS CLUB MEETING', 1024, 180, 1060);

    // Heat sheet, pinned up.
    g.fillStyle = '#ece7da';
    g.fillRect(150, 350, 420, 540);
    g.fillStyle = '#14181b';
    g.font = `900 46px ${FONT}`;
    g.fillText('HEAT SHEET', 360, 400);
    g.textAlign = 'left';
    g.font = `700 30px ${FONT}`;
    const names = ['J. Park', 'T. Marsh', 'I. Calder', 'B. Lindqvist', 'P. Dass', 'You'];
    names.forEach((name, i) => {
      g.fillRect(180, 446 + i * 66, 360, 2);
      g.fillText(`${i + 1}`, 190, 480 + i * 66);
      g.fillText(name, 250, 480 + i * 66);
    });
    g.fillStyle = '#d8231f';
    g.beginPath();
    g.arc(360, 362, 12, 0, Math.PI * 2);
    g.fill();

    // Tools on their hooks.
    g.strokeStyle = '#b8bfc4';
    g.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const x = 1500 + i * 72;
      g.lineWidth = 12;
      g.beginPath();
      g.moveTo(x, 470);
      g.lineTo(x, 700 - i * 14);
      g.stroke();
      g.fillStyle = i % 2 ? '#ff6a1f' : '#2f79c9';
      g.fillRect(x - 17, 360, 34, 120);
    }
    g.lineWidth = 22;
    g.beginPath();
    g.moveTo(1540, 790);
    g.lineTo(1820, 850);
    g.stroke();
    g.lineWidth = 18;
    g.beginPath();
    g.arc(1860, 858, 34, 0.5, Math.PI * 1.8);
    g.stroke();
  });

const screenTexture = (lines: readonly string[], back: string, ink: string): THREE.Texture =>
  canvasTexture(256, 128, (g) => {
    g.fillStyle = back;
    g.fillRect(0, 0, 256, 128);
    g.fillStyle = ink;
    g.textBaseline = 'middle';
    lines.forEach((line, i) => {
      g.font = `${i === 0 ? '700 24px' : '900 38px'} ${FONT}`;
      g.fillText(line, 14, 22 + i * 40);
    });
  });

/** A spare tyre on its wheel, lying or standing. */
const spareTyre = (rubber: THREE.Material, rim: THREE.Material): THREE.Group => {
  const g = new THREE.Group();
  g.add(mesh(new THREE.TorusGeometry(0.031, 0.0125, 12, 32), rubber));
  const dish = new THREE.CylinderGeometry(0.022, 0.022, 0.022, 24);
  dish.rotateX(Math.PI / 2);
  g.add(mesh(dish, rim));
  const hex = new THREE.CylinderGeometry(0.006, 0.006, 0.028, 6);
  hex.rotateX(Math.PI / 2);
  g.add(mesh(hex, rubber));
  const pin = new THREE.BoxGeometry(0.004, 0.004, 0.0035);
  const pins = new THREE.InstancedMesh(pin, rubber.clone(), 96);
  const m = new THREE.Matrix4();
  for (let i = 0; i < 96; i++) {
    const a = ((i % 32) / 32) * Math.PI * 2 + (i >= 32 && i < 64 ? 0.1 : 0);
    const row = Math.floor(i / 32) - 1;
    const lift = row === 0 ? 0.0445 : 0.0428;
    pins.setMatrixAt(i, m.makeRotationZ(a).setPosition(Math.cos(a) * lift, Math.sin(a) * lift, row * 0.0065));
  }
  castInstanced(pins);
  g.add(pins);
  return g;
};

const transmitter = (): THREE.Group => {
  const g = new THREE.Group();
  const body = standard('#1b1e22', 0.5);
  const soft = standard('#0f1012', 0.95);
  const orange = standard('#ff6a1f', 0.4);
  const metal = standard('#c3c8cd', 0.3, 0.9);
  g.add(mesh(new THREE.BoxGeometry(0.085, 0.035, 0.07), body, 0, 0.0175, 0));
  const grip = mesh(new THREE.CylinderGeometry(0.016, 0.019, 0.095, 14), soft, 0, 0.06, -0.01);
  grip.rotation.x = -0.3;
  g.add(grip);
  g.add(mesh(new THREE.BoxGeometry(0.045, 0.05, 0.085), body, 0, 0.125, 0.005));
  const panel = mesh(new THREE.PlaneGeometry(0.038, 0.022), new THREE.MeshBasicMaterial({ map: screenTexture(['MODEL 3', '8.1 V'], '#9fc7a2', '#10221a') }), 0.023, 0.128, 0.008);
  panel.rotation.y = Math.PI / 2;
  g.add(panel);
  // Steering wheel on the right side, throttle trigger underneath.
  const wheel = mesh(new THREE.TorusGeometry(0.022, 0.0085, 10, 28), soft, 0.038, 0.135, 0.02);
  wheel.rotation.y = Math.PI / 2;
  g.add(wheel);
  g.add(rod(orange, [0.022, 0.135, 0.02], [0.043, 0.135, 0.02], 0.009));
  g.add(rod(metal, [0, 0.103, 0.022], [0, 0.072, 0.032], 0.004));
  g.add(rod(body, [-0.012, 0.15, -0.03], [-0.012, 0.215, -0.055], 0.0045));
  g.add(mesh(new THREE.BoxGeometry(0.046, 0.006, 0.03), orange, 0, 0.151, 0.01));
  return g;
};

const charger = (): THREE.Group => {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(0.15, 0.052, 0.11), standard('#2a3036', 0.45, 0.4), 0, 0.026, 0));
  g.add(mesh(new THREE.BoxGeometry(0.154, 0.012, 0.114), standard('#ff6a1f', 0.45), 0, 0.012, 0));
  const panel = mesh(new THREE.PlaneGeometry(0.084, 0.042), new THREE.MeshBasicMaterial({ map: screenTexture(['BALANCE 2S', '8.40 V 4.6 A'], '#15324e', '#d6ecff') }), -0.022, 0.0535, -0.012);
  panel.rotation.x = -Math.PI / 2;
  g.add(panel);
  const button = standard('#d5d9dd', 0.35, 0.8);
  for (let i = 0; i < 4; i++) g.add(mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.006, 14), button, -0.05 + i * 0.026, 0.054, 0.032));
  for (let i = 0; i < 6; i++) g.add(mesh(new THREE.BoxGeometry(0.036, 0.004, 0.006), standard('#15171a'), 0.05, 0.053, -0.04 + i * 0.013));
  return g;
};

const spareBattery = (): THREE.Group => {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(0.047, 0.025, 0.138), standard('#1f2733', 0.45), 0, 0.0125, 0));
  const label = mesh(new THREE.PlaneGeometry(0.042, 0.1), new THREE.MeshStandardMaterial({ map: screenTexture(['VOLTA CELLS', '7.4V 2S'], '#ff6a1f', '#14181b'), roughness: 0.4 }), 0, 0.0253, 0);
  label.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
  g.add(label);
  g.add(mesh(new THREE.BoxGeometry(0.016, 0.01, 0.01), standard('#e8b81e', 0.4), 0, 0.012, 0.073));
  return g;
};

const fuelBottle = (): THREE.Group => {
  const g = new THREE.Group();
  const profile = [
    [0.0001, 0],
    [0.032, 0],
    [0.034, 0.006],
    [0.034, 0.105],
    [0.028, 0.125],
    [0.011, 0.14],
    [0.01, 0.152],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  g.add(mesh(new THREE.LatheGeometry(profile, 24), new THREE.MeshPhysicalMaterial({ color: '#d9e6c8', roughness: 0.25, transparent: true, opacity: 0.72, clearcoat: 1 })));
  g.add(mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.078, 24), standard('#e2752f', 0.6), 0, 0.042, 0));
  const label = canvasTexture(512, 128, (c) => {
    c.fillStyle = '#14181b';
    c.fillRect(0, 0, 512, 128);
    c.fillStyle = '#ff6a1f';
    c.fillRect(0, 100, 512, 28);
    c.fillStyle = '#f3eee3';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `italic 900 54px ${FONT}`;
    for (const x of [128, 384]) c.fillText('KETTLE 25%', x, 55, 230);
  });
  g.add(mesh(new THREE.CylinderGeometry(0.0345, 0.0345, 0.052, 32, 1, true), new THREE.MeshStandardMaterial({ map: label, roughness: 0.5 }), 0, 0.066, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.018, 16), standard('#d8231f', 0.4), 0, 0.16, 0));
  return g;
};

const tools = (): THREE.Group => {
  const g = new THREE.Group();
  const steel = standard('#c3c8cd', 0.28, 0.95);
  const grips = ['#d8231f', '#2f79c9', '#efc22a', '#3d8f57'];
  grips.forEach((color, i) => {
    const x = i * 0.03;
    g.add(rod(standard(color, 0.35, 0.5), [x, 0.008, 0.03], [x, 0.008, 0.1], 0.0075));
    g.add(rod(steel, [x, 0.008, -0.06], [x, 0.008, 0.03], 0.0022));
  });
  // Four-way wheel wrench, side cutters and a box of clips.
  g.add(rod(steel, [0.14, 0.006, -0.05], [0.14, 0.006, 0.07], 0.0045));
  g.add(rod(steel, [0.11, 0.006, 0.01], [0.17, 0.006, 0.01], 0.0045));
  g.add(rod(steel, [0.19, 0.005, -0.05], [0.215, 0.005, 0.03], 0.0035));
  g.add(rod(steel, [0.215, 0.005, -0.05], [0.19, 0.005, 0.03], 0.0035));
  g.add(rod(standard('#d8231f', 0.5), [0.19, 0.005, 0.03], [0.185, 0.005, 0.09], 0.006));
  g.add(rod(standard('#d8231f', 0.5), [0.215, 0.005, 0.03], [0.222, 0.005, 0.09], 0.006));
  g.add(mesh(new THREE.BoxGeometry(0.06, 0.018, 0.045), standard('#394349', 0.4, 0.3), 0.04, 0.009, -0.11));
  const clip = new THREE.TorusGeometry(0.006, 0.001, 5, 12, Math.PI * 1.7);
  const rng = createRng(12);
  for (let i = 0; i < 9; i++) {
    const c = mesh(clip, steel, 0.02 + rng.range(0, 0.04), 0.019, -0.125 + rng.range(0, 0.03));
    c.rotation.set(-Math.PI / 2, 0, rng.range(0, 6));
    g.add(c);
  }
  return g;
};

const environmentScene = (): THREE.Scene => {
  const sky = new THREE.Scene();
  sky.add(new THREE.Mesh(new THREE.BoxGeometry(10, 8, 10), new THREE.MeshBasicMaterial({ color: '#2c3236', side: THREE.BackSide })));
  const panel = (width: number, height: number, color: string, power: number, x: number, y: number, z: number): void => {
    const material = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide });
    const p = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
    p.position.set(x, y, z);
    p.lookAt(0, 0, 0);
    sky.add(p);
  };
  // Softboxes: they draw the long highlights along the paint.
  panel(5, 1.2, '#fff4e6', 6, 0, 3.6, 1);
  panel(1.4, 3, '#ffe3c4', 4, -4.4, 1.2, 1.5);
  panel(1, 3.4, '#cfe0ff', 3, 4.4, 1.4, -1);
  panel(6, 0.5, '#ffffff', 2, 0, 1.6, 4.6);
  panel(8, 8, '#4a3a2c', 1, 0, -3.8, 0);
  return sky;
};

export const createWorkshop = (stage: Stage): Workshop => {
  const { scene, renderer, sun } = stage;
  const before = {
    environment: scene.environment,
    intensity: scene.environmentIntensity,
    background: scene.background,
    fog: scene.fog,
    exposure: renderer.toneMappingExposure,
    sun: sun.visible,
  };

  const pmrem = new THREE.PMREMGenerator(renderer);
  const sky = environmentScene();
  const environment = pmrem.fromScene(sky, 0.02);
  disposeTree(sky);
  pmrem.dispose();
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.85;
  scene.background = new THREE.Color('#14181b');
  scene.fog = null;
  renderer.toneMappingExposure = 1;
  // The garage lights itself: the outdoor sun would shade the car from the wrong side.
  sun.visible = false;

  const root = new THREE.Group();
  root.name = 'workshop';

  const hemisphere = new THREE.HemisphereLight('#dbe6ff', '#3a2c20', 0.55);
  const key = new THREE.SpotLight('#fff0dc', 7.5, 0, 0.62, 0.6, 2);
  key.position.set(0.7, 1.2, 0.75);
  key.target.position.set(0, 0, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.near = 0.3;
  key.shadow.camera.far = 4;
  key.shadow.bias = -0.0001;
  key.shadow.normalBias = 0.002;
  key.shadow.radius = 3;
  const rim = new THREE.DirectionalLight('#bcd2ff', 1.5);
  rim.position.set(-0.8, 0.7, -0.6);
  const warm = new THREE.PointLight('#ffa35c', 0.35, 3, 2);
  warm.position.set(-0.7, 0.35, 0.35);
  root.add(hemisphere, key, key.target, rim, warm);

  const wood = new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: 0.55 });
  const table = mesh(new THREE.BoxGeometry(1.9, 0.04, 1.15), wood, 0, TABLE - 0.02, -0.08);
  root.add(table);
  const frame = standard('#22272b', 0.5, 0.7);
  for (const x of [-0.9, 0.9])
    for (const z of [-0.6, 0.45]) root.add(rod(frame, [x, TABLE - 0.04, z], [x, TABLE - 0.75, z], 0.02));
  const floor = mesh(new THREE.PlaneGeometry(9, 9), standard('#202427', 0.95), 0, TABLE - 0.75, 0);
  floor.rotation.x = -Math.PI / 2;
  root.add(floor);

  const wall = mesh(new THREE.PlaneGeometry(3.2, 1.6), new THREE.MeshStandardMaterial({ map: wallTexture(), roughness: 0.9 }), 0, 0.42, -0.78);
  wall.castShadow = false;
  root.add(wall);

  const towel = mesh(new THREE.PlaneGeometry(0.78, 0.585), new THREE.MeshStandardMaterial({ map: towelTexture(), roughness: 1 }), 0, TABLE + 0.0015, 0.02);
  towel.rotation.x = -Math.PI / 2;
  towel.castShadow = false;
  root.add(towel);

  const turntable = new THREE.Group();
  const top = mesh(new THREE.CylinderGeometry(0.265, 0.27, 0.018, 64), standard('#24292e', 0.62, 0.25), 0, -0.009, 0);
  const edge = mesh(new THREE.TorusGeometry(0.266, 0.003, 8, 96), standard('#ff6a1f', 0.35, 0.3), 0, -0.002, 0);
  edge.rotation.x = Math.PI / 2;
  const ring = mesh(new THREE.RingGeometry(0.205, 0.209, 72), standard('#8d969c', 0.4, 0.8), 0, 0.0003, 0);
  ring.rotation.x = -Math.PI / 2;
  ring.castShadow = false;
  turntable.add(top, edge, ring);
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const mark = mesh(new THREE.BoxGeometry(i % 4 === 0 ? 0.022 : 0.012, 0.0006, 0.0016), standard('#c3c8cd', 0.4, 0.6), Math.cos(a) * 0.24, 0.0004, -Math.sin(a) * 0.24);
    mark.rotation.y = a;
    mark.castShadow = false;
    turntable.add(mark);
  }
  root.add(turntable);

  // Around the turntable: the things a racer lays out between heats.
  const rubber = standard('#17181a', 0.9);
  const rimWhite = standard('#e8e4da', 0.45);
  const rimYellow = standard('#efc22a', 0.45);
  const stack = spareTyre(rubber, rimWhite);
  stack.position.set(-0.43, TABLE + 0.0135, -0.19);
  stack.rotation.x = -Math.PI / 2;
  const second = spareTyre(rubber, rimWhite);
  second.position.set(-0.43, TABLE + 0.04, -0.19);
  second.rotation.set(-Math.PI / 2, 0, 0.35);
  const standing = spareTyre(rubber, rimYellow);
  standing.position.set(-0.33, TABLE + 0.045, -0.3);
  standing.rotation.y = 0.5;
  root.add(stack, second, standing);

  const tray = tools();
  tray.position.set(-0.52, TABLE + 0.002, 0.1);
  tray.rotation.y = 0.25;
  root.add(tray);

  const box = charger();
  box.position.set(0.47, TABLE, -0.2);
  box.rotation.y = -0.45;
  const pack = spareBattery();
  pack.position.set(0.4, TABLE + 0.002, -0.03);
  pack.rotation.y = 0.5;
  const red = standard('#c4221c', 0.5);
  const black = standard('#101113', 0.6);
  root.add(box, pack);
  root.add(cable(red, [[0.42, TABLE + 0.02, -0.15], [0.39, TABLE + 0.006, -0.1], [0.425, TABLE + 0.012, 0.035]], 0.0028));
  root.add(cable(black, [[0.44, TABLE + 0.02, -0.15], [0.42, TABLE + 0.004, -0.09], [0.445, TABLE + 0.012, 0.03]], 0.0028));
  root.add(cable(black, [[0.53, TABLE + 0.02, -0.24], [0.66, TABLE + 0.004, -0.3], [0.72, TABLE + 0.004, -0.5], [0.8, TABLE, -0.66]], 0.0035));

  const radio = transmitter();
  radio.position.set(0.48, TABLE, 0.2);
  radio.rotation.y = -0.7;
  root.add(radio);
  const bottle = fuelBottle();
  bottle.position.set(0.3, TABLE, -0.42);
  root.add(bottle);

  scene.add(root);

  return {
    turntable,
    dispose: () => {
      disposeTree(root);
      key.dispose();
      rim.dispose();
      warm.dispose();
      hemisphere.dispose();
      environment.dispose();
      scene.environment = before.environment;
      scene.environmentIntensity = before.intensity;
      scene.background = before.background;
      scene.fog = before.fog;
      renderer.toneMappingExposure = before.exposure;
      sun.visible = before.sun;
    },
  };
};
