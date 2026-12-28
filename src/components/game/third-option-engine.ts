import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { CreatureKind } from "./third-option-entities";
import {
  createDemonCow,
  createNightCreature,
  createOrganicGeometry,
  createPortalVisual,
  createTaperedOrganicTube,
  createTerrain,
  createTree,
} from "./third-option-entities";
import {
  THIRD_OPTION_DIFFICULTIES,
  THIRD_OPTION_LEVELS,
  type ThirdOptionDifficulty,
  type ThirdOptionLevel,
} from "./third-option-worlds";

export type ThirdOptionPhase = "title" | "cinematic" | "briefing" | "playing" | "levelComplete" | "gameComplete" | "defeated";

export type ThirdOptionHud = {
  level: ThirdOptionLevel | null;
  health: number;
  maxHealth: number;
  relics: number;
  relicGoal: number;
  bossHealth: number;
  bossMaxHealth: number;
  enemyName: string;
  objective: string;
  hint: string;
  caption: string;
  effectsReduced: boolean;
};

export type ThirdOptionCallbacks = {
  onPhase: (phase: ThirdOptionPhase) => void;
  onHud: (hud: ThirdOptionHud) => void;
  onLevelComplete: (level: ThirdOptionLevel, health: number) => void;
  onGameComplete: () => void;
  onLocked: (locked: boolean) => void;
};

export type ThirdOptionEngine = {
  playIntro: () => void;
  startLevel: (levelId: string, difficulty: ThirdOptionDifficulty, reducedEffects: boolean) => void;
  setSound: (enabled: boolean) => void;
  dispose: () => void;
};

type Enemy = {
  group: THREE.Group;
  kind: CreatureKind;
  name: string;
  hp: number;
  maxHp: number;
  damage: number;
  speed: number;
  detect: number;
  cooldown: number;
  patrolAngle: number;
  phase: "patrol" | "hunt" | "attack" | "stagger" | "dead";
  stagger: number;
  boss: boolean;
  baseY: number;
  specialCooldown: number;
};

type Relic = {
  group: THREE.Group;
  collected: boolean;
};

type Spark = {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  life: number;
  maxLife: number;
};

const WORLD_TINT: Record<ThirdOptionLevel["world"], {
  sky: number;
  fog: number;
  floor: number;
  floorAlt: number;
  accent: number;
  light: number;
  label: string;
}> = {
  factory: { sky: 0x0b1018, fog: 0x151a25, floor: 0x34343b, floorAlt: 0x171921, accent: 0xa15d43, light: 0xffb16c, label: "ACERO / SANGRE" },
  pord: { sky: 0x0c1826, fog: 0x18334b, floor: 0x223b4f, floorAlt: 0x101f30, accent: 0x9b77d8, light: 0x7fdbff, label: "FRÍO / CALOR / PORD" },
  trian: { sky: 0x15132b, fog: 0x201b42, floor: 0x322d4b, floorAlt: 0x191629, accent: 0xd8ad7d, light: 0xa999ff, label: "DÍA / NOCHE / TRIAN" },
  verdant: { sky: 0x10251d, fog: 0x234936, floor: 0x284b39, floorAlt: 0x142b24, accent: 0xa5eb83, light: 0x9aff8d, label: "EL PORTAL VERDE" },
};

function makeMaterial(color: number, roughness = 0.72, metalness = 0.08, emissive = 0x000000, emissiveIntensity = 0) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, emissive, emissiveIntensity });
}

function addBox(parent: THREE.Object3D, position: [number, number, number], size: [number, number, number], mat: THREE.Material, rotation?: [number, number, number]) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), mat);
  mesh.position.set(...position);
  if (rotation) mesh.rotation.set(...rotation);
  mesh.castShadow = true; mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addOrganic(parent: THREE.Object3D, position: [number, number, number], size: [number, number, number], color: number, seed: number, deformation = 0.14) {
  const mesh = new THREE.Mesh(createOrganicGeometry(size[0], size[1], size[2], seed, 36, 28, deformation), makeMaterial(color, 0.76, 0.08));
  mesh.position.set(...position); mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh);
  return mesh;
}

function addTube(parent: THREE.Object3D, points: [number, number, number][], radius: number, color: number, seed: number) {
  const mesh = new THREE.Mesh(
    createTaperedOrganicTube(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)), radius, seed, 10, 24, true),
    makeMaterial(color, 0.68, 0.16),
  );
  mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh);
  return mesh;
}

function labelSprite(parent: THREE.Object3D, text: string, position: [number, number, number], color = "#f4ead8", width = 4) {
  const canvas = document.createElement("canvas"); canvas.width = 768; canvas.height = 180;
  const ctx = canvas.getContext("2d"); if (!ctx) return;
  ctx.fillStyle = "rgba(5,9,15,.84)"; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = "rgba(223,228,235,.38)"; ctx.lineWidth = 5; ctx.strokeRect(5, 5, 758, 170);
  ctx.fillStyle = color; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.font = "700 56px Arial, sans-serif"; ctx.fillText(text.toUpperCase(), 384, 90, 720);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
  sprite.position.set(...position); sprite.scale.set(width, width * 0.24, 1); parent.add(sprite);
  return sprite;
}

function makeCrystal(parent: THREE.Object3D, position: [number, number, number], scale: number, color: number, seed: number) {
  const geometry = new THREE.IcosahedronGeometry(scale, 2);
  const positionAttr = geometry.getAttribute("position");
  for (let i = 0; i < positionAttr.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(positionAttr, i);
    v.multiplyScalar(1 + 0.13 * Math.sin(v.x * 9 + seed) * Math.cos(v.y * 7 - seed));
    positionAttr.setXYZ(i, v.x, v.y * 1.35, v.z);
  }
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshPhysicalMaterial({
    color, roughness: 0.18, metalness: 0.34, transmission: 0.16,
    emissive: color, emissiveIntensity: 0.36, clearcoat: 0.85,
  }));
  mesh.position.set(...position); mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh);
  return mesh;
}

function makeParticles(parent: THREE.Object3D, color: number, count: number, spread: number, height: number) {
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * spread;
    positions[i * 3 + 1] = Math.random() * height;
    positions[i * 3 + 2] = (Math.random() - 0.5) * spread;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const points = new THREE.Points(geometry, new THREE.PointsMaterial({ color, size: 0.075, transparent: true, opacity: 0.6, sizeAttenuation: true }));
  parent.add(points);
  return points;
}

function makeGear(parent: THREE.Object3D, position: [number, number, number], radius: number, color: number, seed: number) {
  const group = new THREE.Group(); group.position.set(...position); parent.add(group);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.11, 14, 96), makeMaterial(color, 0.25, 0.84, color, 0.48));
  group.add(ring);
  for (let i = 0; i < 18; i++) {
    const a = i / 18 * Math.PI * 2;
    addTube(group, [
      [Math.cos(a) * radius * 0.83, Math.sin(a) * radius * 0.83, 0],
      [Math.cos(a) * (radius + 0.3), Math.sin(a) * (radius + 0.3), 0.03],
      [Math.cos(a + 0.1) * (radius + 0.48), Math.sin(a + 0.1) * (radius + 0.48), 0.03],
    ], 0.085, color, seed + i);
  }
  const core = addOrganic(group, [0, 0, 0.02], [radius * 0.2, radius * 0.2, 0.16], color, seed + 31, 0.18);
  core.material = new THREE.MeshBasicMaterial({ color, toneMapped: false });
  return group;
}

function buildFactoryArchitecture(root: THREE.Group, stage: number, accent: number) {
  const iron = makeMaterial(0x59616c, 0.3, 0.88);
  const dark = makeMaterial(0x191d26, 0.45, 0.7);
  const rust = makeMaterial(0x704136, 0.66, 0.44);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(48, 60, 40, 40), makeMaterial(0x262930, 0.92, 0.18));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, -0.07, -8); floor.receiveShadow = true; root.add(floor);

  if (stage === 1) {
    addBox(root, [0, 0.38, -9], [4.4, 0.56, 22], dark);
    addBox(root, [0, 0.72, -9], [3.7, 0.12, 21.4], makeMaterial(0x11151c, 0.9));
    for (const x of [-2.2, 2.2]) addBox(root, [x, 0.98, -9], [0.16, 0.45, 22], iron);
    for (let i = 0; i < 11; i++) {
      addBox(root, [0, 0.8, -19 + i * 2], [3.55, 0.022, 0.045], makeMaterial(0x77818b, 0.34, 0.9));
    }
    for (const x of [-10, 10]) {
      for (const z of [-18, -10, -2, 6]) {
        addBox(root, [x, 6.4, z], [0.42, 12.8, 0.42], iron);
        addBox(root, [x * 0.56, 11.8, z], [5.5, 0.32, 0.32], dark);
      }
    }
    for (let i = 0; i < 5; i++) {
      const x = -8 + i * 4;
      addTube(root, [[x, 11.4, 4], [x + 0.2, 10.6, -1], [x, 11.4, -8], [x, 10.6, -15]], 0.12, 0x9ba8b1, i + 1);
      const lamp = new THREE.PointLight(0xffbd8a, 3.2, 8); lamp.position.set(x, 10.2, -6); root.add(lamp);
    }
    for (const side of [-1, 1]) {
      const x = side * 7;
      addBox(root, [x, 2.4, -17], [0.45, 4.8, 0.45], iron);
      addBox(root, [x, 4.8, -17], [4.6, 0.35, 0.55], iron);
      labelSprite(root, side < 0 ? "SALIDA / LECHE" : "SALIDA / CARNE", [x, 5.55, -16.8], side < 0 ? "#b6e3ff" : "#ffb19d", 4.6);
    }
    labelSprite(root, "DOS OPCIONES. NINGUNA PREGUNTA.", [0, 7.4, 6], "#f2ddbf", 8);
  } else if (stage === 2) {
    addBox(root, [0, 0.2, -10], [28, 0.35, 36], dark);
    for (let i = 0; i < 6; i++) {
      const x = -12 + i * 4.8;
      addTube(root, [[x, 0.2, -22], [x - 1.1, 2.5, -15], [x + 1.1, 5.4, -7], [x, 7.5, 0]], 0.22, 0x665144, i + 40);
      addOrganic(root, [x, 7.5, 0], [0.9, 0.9, 0.85], 0x352b29, i + 50, 0.3);
    }
    for (let i = 0; i < 9; i++) {
      const x = -11 + i * 2.75;
      addTube(root, [[x, 0.15, -18], [x + Math.sin(i) * 1.2, 1.9, -12], [x - Math.cos(i) * 1.3, 3.4, -4]], 0.1, 0x9d7358, i + 60);
    }
    const sigil = makeMaterial(0x7d251f, 0.45, 0.52, 0x991f18, 0.8);
    addBox(root, [0, 0.04, -10], [8, 0.06, 8], sigil);
    labelSprite(root, "EL CORRAL QUE RESPIRA", [0, 8.8, -18], "#e1ba9c", 6.8);
  } else {
    addBox(root, [0, -0.12, -11], [34, 0.35, 42], dark);
    const altar = new THREE.Group(); altar.position.set(0, 0, -16); root.add(altar);
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * Math.PI * 2;
      addTube(altar, [[Math.cos(a) * 8, 0, Math.sin(a) * 8], [Math.cos(a) * 6, 2.5, Math.sin(a) * 6], [Math.cos(a) * 4, 6.2, Math.sin(a) * 4]], 0.28, 0x5f3c35, i + 70);
      addOrganic(altar, [Math.cos(a) * 4, 6.3, Math.sin(a) * 4], [0.55, 0.9, 0.5], 0x4c2628, i + 80, 0.28);
    }
    const pentacle = new THREE.Mesh(new THREE.TorusGeometry(5.1, 0.045, 8, 5), makeMaterial(accent, 0.28, 0.5, accent, 0.9));
    pentacle.rotation.x = Math.PI / 2; pentacle.position.set(0, 0.12, -16); root.add(pentacle);
    labelSprite(root, "LA CATEDRAL DEL HAMBRE", [0, 10.1, -18], "#ffbcae", 7.8);
  }
  for (let z = -22; z <= 8; z += 10) {
    addBox(root, [-14, 4.4, z], [0.5, 8.8, 0.5], rust);
    addBox(root, [14, 4.4, z], [0.5, 8.8, 0.5], rust);
  }
}

function buildPordArchitecture(root: THREE.Group, stage: number, accent: number) {
  const metal = makeMaterial(0x6f8293, 0.25, 0.9);
  const dark = makeMaterial(0x17293a, 0.48, 0.62);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(48, 58, 24, 24), makeMaterial(0x172838, 0.72, 0.28));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, -0.05, -8); floor.receiveShadow = true; root.add(floor);
  if (stage === 1) {
    for (const side of [-1, 1]) {
      const x = side * 7.8;
      for (let i = 0; i < 5; i++) {
        makeCrystal(root, [x + (Math.random() - 0.5) * 2, 0.2 + i * 0.65, -18 + i * 2.4], 1.1 + Math.random() * 0.7, side < 0 ? 0x8ee2ff : 0xff824f, i + side * 10);
      }
      addTube(root, [[x, 0, 6], [x + side * 0.8, 3, -2], [x, 5, -12], [x + side, 8, -22]], 0.28, side < 0 ? 0x8bcde8 : 0xb16d54, 93 + side);
      const columnLight = new THREE.PointLight(side < 0 ? 0x64d3ff : 0xff6b39, 28, 20, 1.4);
      columnLight.position.set(x, 4.6, -7); root.add(columnLight);
    }
    labelSprite(root, "CÁMARA CERO · FRÍO / CALOR", [0, 9.3, -17], "#d4eaff", 8);
  } else if (stage === 2) {
    for (let i = 0; i < 7; i++) {
      const x = -12 + i * 4;
      const curve = new THREE.Mesh(new THREE.TorusGeometry(2 + (i % 3) * 0.7, 0.12, 12, 80), makeMaterial(i % 2 ? 0xff7542 : 0x85d9ff, 0.22, 0.72, i % 2 ? 0xff531d : 0x47caff, 1.3));
      curve.position.set(x, 3 + Math.sin(i * 1.8) * 1.3, -7 - (i % 2) * 7); curve.rotation.y = 0.7; root.add(curve);
      for (let j = 0; j < 4; j++) makeCrystal(root, [x + Math.sin(j * 2) * 1.7, 0.4 + j * 0.4, -7 - j * 2], 0.6, j % 2 ? 0x8edaff : 0xff7949, i * 7 + j);
    }
    labelSprite(root, "EL HORNO BLANCO", [0, 10.2, -18], "#ffc8a4", 6.4);
  } else {
    addBox(root, [0, 0.5, -13], [8, 1.4, 8], dark);
    const core = new THREE.Group(); core.position.set(0, 5, -13); root.add(core);
    for (let i = 0; i < 5; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(2.1 + i * 0.55, 0.065, 14, 100), makeMaterial(i % 2 ? 0x93dfff : accent, 0.2, 0.8, i % 2 ? 0x4bbdff : accent, 1.4));
      ring.rotation.set(i * 0.35, i * 0.52, i * 0.22); core.add(ring);
    }
    addOrganic(core, [0, 0, 0], [1.05, 1.55, 0.85], 0xb28ee7, 121, 0.27).material = makeMaterial(0xb28ee7, 0.14, 0.2, 0x8b47db, 2.2);
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2;
      addTube(root, [[Math.cos(a) * 7, 0, -13 + Math.sin(a) * 7], [Math.cos(a) * 5, 2.5, -13 + Math.sin(a) * 5], [Math.cos(a) * 3.5, 6.5, -13 + Math.sin(a) * 3.5]], 0.21, 0x5c627f, 130 + i);
    }
    labelSprite(root, "EL NÚCLEO PORD", [0, 10.4, -17], "#e8d5ff", 6.8);
  }
  for (const x of [-14, 14]) addBox(root, [x, 4.5, -8], [0.4, 9, 34], metal);
}

function buildTrianArchitecture(root: THREE.Group, stage: number, accent: number) {
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(50, 62, 20, 20), makeMaterial(0x24213e, 0.62, 0.5));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, -0.04, -8); floor.receiveShadow = true; root.add(floor);
  if (stage === 1) {
    for (let i = 0; i < 7; i++) {
      const x = -12 + i * 4;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(2.6 + (i % 3) * 0.7, 0.12, 14, 96), makeMaterial(i % 2 ? 0xf0c083 : 0x9c9eff, 0.22, 0.84, i % 2 ? 0xa9673d : 0x5455be, 1.2));
      ring.position.set(x, 4 + Math.sin(i) * 1.7, -12 - (i % 2) * 5); ring.rotation.set(Math.PI / 2.8, i * 0.44, 0.2); root.add(ring);
    }
    labelSprite(root, "EL CALENDARIO ROTO", [0, 10.5, -20], "#ead4b0", 7);
  } else if (stage === 2) {
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * Math.PI * 2;
      const x = Math.cos(a) * (5 + i * 0.6), z = -12 + Math.sin(a) * (5 + i * 0.6);
      addBox(root, [x, 1.1 + i * 0.55, z], [3.4, 0.22, 2.8], makeMaterial(i % 2 ? 0x555276 : 0x8d7998, 0.42, 0.55), [0, i * 0.13, i % 2 ? 0.08 : -0.08]);
      makeGear(root, [x * 0.5, 3 + i * 0.45, z - 2], 1 + (i % 3) * 0.2, 0x9b99cd, 170 + i);
    }
    labelSprite(root, "LA HORA VACÍA", [0, 11.4, -21], "#d7d4ff", 6.3);
  } else {
    const orrery = new THREE.Group(); orrery.position.set(0, 6.1, -16); root.add(orrery);
    for (let i = 0; i < 7; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(2.2 + i * 0.86, i === 0 ? 0.14 : 0.055, 16, 144), makeMaterial(i % 2 ? 0xbeb4ff : 0xf0c28c, 0.19, 0.86, i % 2 ? 0x6e5ce0 : 0xa45c2d, 1.5));
      ring.rotation.set(i * 0.31, i * 0.4, i * 0.21); orrery.add(ring);
    }
    const eclipse = addOrganic(orrery, [0, 0, 0], [1.3, 1.3, 1.3], 0x08091b, 208, 0.02);
    eclipse.material = new THREE.MeshBasicMaterial({ color: 0x08091b });
    const corona = new THREE.Mesh(new THREE.TorusGeometry(1.65, 0.14, 20, 120), makeMaterial(accent, 0.2, 0.8, accent, 1.8)); orrery.add(corona);
    labelSprite(root, "EL ECLIPSE DE TRIAN", [0, 12.3, -18], "#e3d5ff", 7.6);
  }
  makeParticles(root, accent, 260, 48, 16);
}

function buildVerdantArchitecture(root: THREE.Group, stage: number, accent: number) {
  const terrain = new THREE.Mesh(createTerrain(58, 0x142e22, 0x436e43, 17 + stage), makeMaterial(0x4f7850, 0.96, 0.02));
  terrain.position.set(0, -0.6, -8); terrain.receiveShadow = true; root.add(terrain);
  if (stage === 1) {
    for (let i = 0; i < 22; i++) {
      const x = (Math.sin(i * 13.17) * 0.5 + Math.cos(i * 3.2) * 0.28) * 19;
      const z = -23 + (i % 8) * 4 + Math.sin(i * 4.8) * 2;
      createTree(root, x, z, 10 + (i % 5) * 2.4, i + 11, i % 2 ? 0x3c6843 : 0x294d35);
    }
    for (let i = 0; i < 10; i++) {
      const x = -12 + i * 2.6;
      addTube(root, [[x, 0.2, 5], [x + Math.sin(i) * 2.8, 4, -5], [x * 0.7, 8 + (i % 2) * 3, -16]], 0.16, 0x6b9560, 220 + i);
    }
    labelSprite(root, "EL BOSQUE INVERTIDO", [0, 12.5, -22], "#dcffc4", 7.2);
  } else if (stage === 2) {
    for (let i = 0; i < 14; i++) {
      const x = Math.sin(i * 4.2) * 12, z = -26 + i * 1.55;
      createTree(root, x, z, 11 + (i % 4) * 2.1, 260 + i, 0x385b3b);
    }
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2;
      addTube(root, [[Math.cos(a) * 12, 0, -14 + Math.sin(a) * 12], [Math.cos(a) * 7, 4, -14 + Math.sin(a) * 7], [Math.cos(a) * 3, 11, -14 + Math.sin(a) * 3]], 0.38, 0x638c5a, 290 + i);
    }
    labelSprite(root, "LA CATEDRAL DE RAÍCES", [0, 14, -21], "#e0ffd1", 7.8);
  } else {
    for (let i = 0; i < 24; i++) {
      const a = i / 24 * Math.PI * 2, r = 12 + (i % 3) * 1.8;
      createTree(root, Math.cos(a) * r, -16 + Math.sin(a) * r, 12 + (i % 4) * 1.8, 330 + i, i % 2 ? 0x2b5337 : 0x497348);
    }
    const rootCage = new THREE.Group(); rootCage.position.set(0, 1.2, -17); root.add(rootCage);
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2;
      addTube(rootCage, [[Math.cos(a) * 10, 0, Math.sin(a) * 9], [Math.cos(a + 0.35) * 7, 5 + (i % 3), Math.sin(a + 0.35) * 7], [Math.cos(a + 0.7) * 3, 10, Math.sin(a + 0.7) * 3]], 0.36, 0x476b3b, 360 + i);
    }
    labelSprite(root, "LA BOCA DEL JARDÍN", [0, 14.8, -21], "#d6ffb4", 7.2);
  }
  for (let i = 0; i < 26; i++) {
    const x = Math.sin(i * 7.7) * 16, z = -24 + (i % 13) * 2.2;
    const mushroom = addOrganic(root, [x, 0.55, z], [0.38, 0.48, 0.38], i % 2 ? 0x9adf8d : 0x93d9c5, 390 + i, 0.28);
    mushroom.material = makeMaterial(i % 2 ? 0x8ad776 : 0x75c9a5, 0.28, 0.04, i % 2 ? 0x4fbd55 : 0x35b98c, 0.95);
  }
  makeParticles(root, 0xbaff99, 520, 55, 20);
}

function makeObjectiveShard(parent: THREE.Object3D, position: THREE.Vector3, color: number, seed: number) {
  const group = new THREE.Group(); group.position.copy(position); parent.add(group);
  const mesh = new THREE.Mesh(
    createOrganicGeometry(0.3, 0.62, 0.26, seed, 36, 32, 0.32),
    new THREE.MeshPhysicalMaterial({ color, roughness: 0.14, metalness: 0.42, transmission: 0.18, emissive: color, emissiveIntensity: 0.72, clearcoat: 1 }),
  );
  mesh.rotation.z = Math.sin(seed) * 0.2; group.add(mesh);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.025, 8, 56), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.76 }));
  ring.rotation.x = Math.PI / 2; group.add(ring);
  const light = new THREE.PointLight(color, 3.8, 7, 1.7); group.add(light);
  group.userData.mesh = mesh; group.userData.ring = ring;
  return group;
}

function enemyKindFor(level: ThirdOptionLevel): CreatureKind {
  if (level.boss) {
    if (level.world === "factory") return "demon-cow";
    if (level.world === "pord") return "pord-core";
    if (level.world === "trian") return "blind-astronomer";
    return "root-warden";
  }
  if (level.world === "factory") return level.index === 1 ? "factory-stalker" : "root-stalker";
  if (level.world === "pord") return level.index === 1 ? "frost-crawler" : "factory-stalker";
  if (level.world === "trian") return level.index === 1 ? "time-eater" : "blind-astronomer";
  return level.index === 1 ? "root-stalker" : "root-warden";
}

function enemyLabel(kind: CreatureKind) {
  const names: Record<CreatureKind, string> = {
    "demon-cow": "LA VACA PROFANA",
    "factory-stalker": "EL CAPATAZ HUECO",
    "frost-crawler": "EL ARRASTRADO DE ESCARCHA",
    "pord-core": "EL CORAZÓN ISOTÉRMICO",
    "time-eater": "EL DEVORADOR DE MINUTOS",
    "blind-astronomer": "EL ASTRÓNOMO CIEGO",
    "root-stalker": "EL QUE CAMINA BAJO LAS RAÍCES",
    "root-warden": "EL JARDINERO INMEMORIAL",
  };
  return names[kind];
}

function disposeTree(root: THREE.Object3D) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const mat = mesh.material;
    if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
    else if (mat) mat.dispose();
  });
}

export function createThirdOptionEngine(host: HTMLDivElement, callbacks: ThirdOptionCallbacks): ThirdOptionEngine {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(66, 1, 0.08, 650);
  camera.rotation.order = "YXZ";
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(host.clientWidth, host.clientHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.className = "absolute inset-0 h-full w-full outline-none";
  renderer.domElement.tabIndex = 0;
  renderer.domElement.setAttribute("aria-label", "Mundo tridimensional de The Third Option");
  host.appendChild(renderer.domElement);

  const root = new THREE.Group(); scene.add(root);
  const skyLight = new THREE.HemisphereLight(0xc3d8ff, 0x211d27, 1.35); scene.add(skyLight);
  const sun = new THREE.DirectionalLight(0xffe4c8, 3.2);
  sun.position.set(-13, 20, 9); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -35; sun.shadow.camera.right = 35; sun.shadow.camera.top = 35; sun.shadow.camera.bottom = -35;
  scene.add(sun);
  const cameraLight = new THREE.PointLight(0xbad8ff, 3.5, 18, 1.6);
  cameraLight.position.set(0, -0.15, -0.5); camera.add(cameraLight); scene.add(camera);

  const keys = new Set<string>();
  const clock = new THREE.Clock();
  let phase: ThirdOptionPhase = "title";
  let currentLevel: ThirdOptionLevel | null = null;
  let currentDifficulty: ThirdOptionDifficulty = "normal";
  let reducedEffects = false, soundEnabled = true, disposed = false;
  let animationFrame = 0, elapsed = 0, introStarted = 0;
  let yaw = 0, pitch = 0, pointerLocked = false;
  let playerHealth = 100, maxHealth = 100, relicCount = 0, bossHealth = 0, bossMaxHealth = 0;
  let hint = "", caption = "", pulseCooldown = 0, invulnerable = 0, enemyAttackDelay = 0;
  let lastFootstep = 0, flashlightOn = true, cameraShake = 0, phaseTime = 0;
  let objectivePosition = new THREE.Vector3(0, 1.5, -27);
  let portal: THREE.Group | null = null;
  let titleCurve: THREE.CatmullRomCurve3 | null = null;
  let enemies: Enemy[] = [];
  let relics: Relic[] = [];
  let sparks: Spark[] = [];
  let gltfWatcher: THREE.Group | null = null;
  let gltfMixer: THREE.AnimationMixer | null = null;
  let audioContext: AudioContext | null = null, masterGain: GainNode | null = null;
  let ambientOscillators: OscillatorNode[] = [];
  let lastCaption = "";
  let activePulse: THREE.Mesh | null = null;
  let pulseMaterial: THREE.MeshBasicMaterial | null = null;
  let healthHudTimer = 0;
  let bossSpeechPlayed = false;
  let secretObject: THREE.Group | null = null;
  let secretDiscovered = false;
  let playerSlowUntil = 0;
  let nextWorldEventAt = 0;
  let worldEventTriggered = false;
  const loader = new GLTFLoader();

  function emitHud() {
    callbacks.onHud({
      level: currentLevel,
      health: playerHealth,
      maxHealth,
      relics: relicCount,
      relicGoal: currentLevel?.relics ?? 3,
      bossHealth,
      bossMaxHealth,
      enemyName: enemies.find((enemy) => enemy.boss && enemy.phase !== "dead")?.name ?? "",
      objective: currentLevel?.objective ?? "",
      hint,
      caption,
      effectsReduced: reducedEffects,
    });
  }

  function setPhase(next: ThirdOptionPhase) {
    phase = next; callbacks.onPhase(next); emitHud();
  }

  function setHint(value: string) { hint = value; emitHud(); }
  function setCaption(value: string) {
    caption = value;
    if (value !== lastCaption) { lastCaption = value; speak(value); }
    emitHud();
  }

  function startAudio() {
    if (!soundEnabled || audioContext) return;
    try {
      const AudioConstructor = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioConstructor) return;
      audioContext = new AudioConstructor();
      masterGain = audioContext.createGain(); masterGain.gain.value = 0.11; masterGain.connect(audioContext.destination);
      const frequencies = currentLevel?.world === "verdant" ? [41.2, 61.7, 92.5] : [48.99, 73.4, 110];
      frequencies.forEach((frequency, i) => {
        const oscillator = audioContext!.createOscillator(), gain = audioContext!.createGain();
        oscillator.type = i === 1 ? "triangle" : "sine"; oscillator.frequency.value = frequency;
        gain.gain.value = i === 0 ? 0.18 : 0.06;
        oscillator.connect(gain); gain.connect(masterGain!); oscillator.start();
        ambientOscillators.push(oscillator);
      });
      audioContext.resume().catch(() => undefined);
    } catch { audioContext = null; }
  }

  function soundTone(frequency: number, duration = 0.6, volume = 0.12, type: OscillatorType = "sine") {
    if (!soundEnabled || !audioContext || !masterGain) return;
    try {
      const oscillator = audioContext.createOscillator(), gain = audioContext.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(frequency, audioContext.currentTime);
      oscillator.frequency.exponentialRampToValueAtTime(Math.max(30, frequency * 0.42), audioContext.currentTime + duration);
      gain.gain.setValueAtTime(volume, audioContext.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + duration);
      oscillator.connect(gain); gain.connect(masterGain);
      oscillator.start(); oscillator.stop(audioContext.currentTime + duration + 0.02);
    } catch { /* El sonido nunca bloquea el juego. */ }
  }

  function speak(line: string) {
    if (!soundEnabled || !("speechSynthesis" in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(line);
      utterance.lang = "es-AR"; utterance.rate = 0.9; utterance.pitch = 0.76; utterance.volume = 0.92;
      const voices = window.speechSynthesis.getVoices();
      const voice = voices.find((v) => v.lang.toLowerCase() === "es-ar") ?? voices.find((v) => v.lang.toLowerCase().startsWith("es-"));
      if (voice) utterance.voice = voice;
      window.speechSynthesis.speak(utterance);
    } catch { /* Las voces dependen del sistema del jugador. */ }
  }

  function clearRoot() {
    while (root.children.length) {
      const child = root.children[0];
      if (!child) break;
      root.remove(child); disposeTree(child);
    }
    enemies = []; relics = []; sparks = []; portal = null; activePulse = null; pulseMaterial = null;
    secretObject = null; secretDiscovered = false;
    if (gltfMixer) { gltfMixer.stopAllAction(); gltfMixer = null; }
    gltfWatcher = null;
  }

  function addStars(count: number, spread: number, color: number) {
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const radius = spread * (0.35 + Math.random() * 0.65);
      const theta = Math.random() * Math.PI * 2, phi = Math.acos(2 * Math.random() - 1);
      positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = radius * Math.cos(phi);
      positions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
    }
    const geometry = new THREE.BufferGeometry(); geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const points = new THREE.Points(geometry, new THREE.PointsMaterial({ color, size: 0.095, transparent: true, opacity: 0.8 }));
    root.add(points); return points;
  }

  function buildTitleWorld() {
    clearRoot();
    scene.background = new THREE.Color(0x050710);
    scene.fog = new THREE.FogExp2(0x080b1b, 0.0064);
    skyLight.color.set(0xaebdff); skyLight.groundColor.set(0x21172d); skyLight.intensity = 1.2;
    sun.color.set(0xc8d8ff); sun.intensity = 2.5;
    addStars(reducedEffects ? 700 : 2300, 150, 0xd3d8ff);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(42, 128), makeMaterial(0x141824, 0.34, 0.62));
    floor.rotation.x = -Math.PI / 2; floor.position.set(0, -1, -8); root.add(floor);
    const platform = new THREE.Mesh(new THREE.CylinderGeometry(18, 20, 0.8, 96), makeMaterial(0x272d3d, 0.24, 0.85));
    platform.position.set(0, -0.72, -8); platform.castShadow = true; root.add(platform);
    const gold = makeMaterial(0xc6a77a, 0.2, 0.88, 0x553114, 0.8);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(16.8, 0.065, 12, 160), gold);
    ring.position.set(0, -0.22, -8); ring.rotation.x = Math.PI / 2; root.add(ring);
    const colors = [0x72bfff, 0xff9c55, 0xb68cff, 0x78ea91];
    const positions: [number, number, number][] = [[-8, 3.1, -5], [7, 3.3, -12], [-4, 3.8, -21], [7, 4.2, -30]];
    const names = ["PRIMERA OPCIÓN", "SEGUNDA OPCIÓN", "TRIAN", "EL PORTAL VERDE"];
    positions.forEach((position, index) => {
      const p = createPortalVisual(colors[index], index === 3 ? 3.4 : 2.5);
      p.position.set(...position); root.add(p);
      labelSprite(root, names[index] ?? "OTRA OPCIÓN", [position[0], position[1] + 4.2, position[2]], "#f1ecff", 4.2);
    });
    const monolith = addOrganic(root, [0, 4.3, -34], [3.4, 5.3, 1.5], 0x151b2a, 733, 0.22);
    monolith.material = new THREE.MeshStandardMaterial({ color: 0x161d2e, roughness: 0.23, metalness: 0.84, emissive: 0x3c285f, emissiveIntensity: 0.7 });
    const core = addOrganic(root, [0, 4.3, -34], [1.15, 1.65, 0.8], 0xceb1ff, 739, 0.25);
    core.material = new THREE.MeshBasicMaterial({ color: 0xc8aaff, wireframe: true, transparent: true, opacity: 0.62 });
    const beam = new THREE.PointLight(0xa98cff, 65, 50, 1.5); beam.position.set(0, 8, -34); root.add(beam);
    const left = new THREE.SpotLight(0x68bbff, 65, 60, Math.PI / 5, 0.7, 1.5);
    left.position.set(-14, 16, 2); left.target.position.set(-8, 3, -5); root.add(left, left.target);
    const right = new THREE.SpotLight(0xffa768, 65, 60, Math.PI / 5, 0.7, 1.5);
    right.position.set(14, 16, -8); right.target.position.set(7, 3, -12); root.add(right, right.target);
    camera.position.set(0, 4.9, 23); camera.lookAt(0, 3.4, -12);
    titleCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 4.7, 24), new THREE.Vector3(-3, 3.7, 7), new THREE.Vector3(-8, 3.1, -4),
      new THREE.Vector3(-0.8, 3.8, -10), new THREE.Vector3(7, 3.5, -14),
      new THREE.Vector3(-3, 4.1, -23), new THREE.Vector3(7, 4.2, -30), new THREE.Vector3(0, 5.2, -39),
    ]);
  }

  function setTheme(level: ThirdOptionLevel) {
    const theme = WORLD_TINT[level.world];
    scene.background = new THREE.Color(theme.sky);
    scene.fog = new THREE.FogExp2(theme.fog, level.world === "verdant" ? 0.012 : 0.018);
    skyLight.color.set(level.world === "verdant" ? 0xc5f7cb : level.world === "pord" ? 0xb6dfff : level.world === "trian" ? 0xc4b7ff : 0xd0d7e6);
    skyLight.groundColor.set(theme.floorAlt); skyLight.intensity = 1.08;
    sun.color.set(theme.light); sun.intensity = level.world === "verdant" ? 2.7 : 3.1;
    sun.position.set(level.world === "verdant" ? -7 : -13, level.world === "verdant" ? 13 : 20, 9);
  }

  function addEnemy(kind: CreatureKind, position: [number, number, number], boss: boolean, difficulty: ThirdOptionDifficulty, seed: number) {
    const d = THIRD_OPTION_DIFFICULTIES[difficulty];
    const group = kind === "demon-cow" ? createDemonCow() : createNightCreature(kind, seed);
    group.position.set(...position);
    group.userData.homeX = position[0];
    group.userData.homeZ = position[2];
    if (boss && kind !== "demon-cow") group.scale.multiplyScalar(1.18);
    root.add(group);
    const base = boss ? 8 : 3.1;
    const max = Math.round(base * d.enemyHealth * (boss ? 1.2 : 1));
    const enemy: Enemy = {
      group, kind, name: enemyLabel(kind), hp: max, maxHp: max,
      damage: d.enemyDamage * (boss ? 1.42 : 1),
      speed: d.enemySpeed * (boss ? 1.55 : 1),
      detect: (boss ? 32 : 20) * d.detection,
      cooldown: 1.5 + Math.random(),
      patrolAngle: Math.random() * Math.PI * 2,
      phase: "patrol", stagger: 0, boss, baseY: 0, specialCooldown: 7 + Math.random() * 6,
    };
    enemies.push(enemy);
    if (boss) { bossHealth = max; bossMaxHealth = max; }
    return enemy;
  }

  function addRelic(position: [number, number, number], color: number, seed: number) {
    const group = makeObjectiveShard(root, new THREE.Vector3(...position), color, seed);
    relics.push({ group, collected: false });
    return group;
  }

  function addExitPortal(position: [number, number, number], color: number) {
    portal = createPortalVisual(color, 3.1);
    portal.position.set(...position);
    root.add(portal);
    portal.visible = false;
    objectivePosition.set(position[0], position[1], position[2]);
  }

  function addGreenSky() {
    if (currentLevel?.world !== "verdant") return;
    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(250, 64, 48),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        uniforms: { uTime: { value: 0 } },
        vertexShader: "varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
        fragmentShader: "varying vec3 vP; uniform float uTime; void main(){ float h=normalize(vP).y; float bands=smoothstep(-0.6,0.95,h); vec3 a=vec3(0.035,0.12,0.09); vec3 b=vec3(0.18,0.37,0.23); float glow=pow(max(0.0,1.0-abs(h-0.18)),4.0); vec3 col=mix(a,b,bands)+vec3(0.12,0.32,0.15)*glow; gl_FragColor=vec4(col,1.0); }",
      }),
    );
    skyDome.position.set(0, 0, -10); root.add(skyDome);
  }

  function buildLevel(level: ThirdOptionLevel, difficulty: ThirdOptionDifficulty, reduce: boolean) {
    clearRoot();
    currentLevel = level; currentDifficulty = difficulty; reducedEffects = reduce;
    setTheme(level);
    const tint = WORLD_TINT[level.world];
    if (level.world === "factory") buildFactoryArchitecture(root, level.index, tint.accent);
    else if (level.world === "pord") buildPordArchitecture(root, level.index, tint.accent);
    else if (level.world === "trian") buildTrianArchitecture(root, level.index, tint.accent);
    else buildVerdantArchitecture(root, level.index, tint.accent);

    if (level.world !== "verdant") {
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(70, 80), makeMaterial(tint.floor, 0.92, 0.16));
      floor.rotation.x = -Math.PI / 2; floor.position.set(0, -0.09, -8); floor.receiveShadow = true; root.add(floor);
    } else {
      addGreenSky();
    }

    const lightA = new THREE.PointLight(tint.light, level.world === "verdant" ? 24 : 19, 32, 1.45);
    lightA.position.set(-7, 6.5, -9); root.add(lightA);
    const lightB = new THREE.PointLight(tint.accent, 18, 25, 1.65);
    lightB.position.set(8, 5.5, -18); root.add(lightB);

    const secretPositions: Record<ThirdOptionLevel["world"], [number, number, number]> = {
      factory: [-14.2, 1.0, -23.4],
      pord: [13.6, 1.2, -24.8],
      trian: [-14.5, 1.2, -14.8],
      verdant: [16.2, 1.0, -26.4],
    };
    secretObject = makeObjectiveShard(root, new THREE.Vector3(...secretPositions[level.world]), 0xb9a2ff, 1600 + level.index);
    secretObject.scale.setScalar(0.68);

    const relicPositions: [number, number, number][] = [
      [-7.5, 1.3, -7.5],
      [7.4, 1.5, -15.5],
      [level.index === 2 ? -1.8 : 0.5, 2.1, -23.5],
    ];
    relicPositions.forEach((p, i) => addRelic(p, tint.accent, 900 + level.index * 17 + i + (level.world === "verdant" ? 80 : 0)));

    bossHealth = 0; bossMaxHealth = 0;
    const enemyKind = enemyKindFor(level);
    const bossPos: [number, number, number] = [0, 0, -18.5];
    if (level.boss) addEnemy(enemyKind, bossPos, true, difficulty, level.index + 800);
    else {
      addEnemy(enemyKind, [-6.5, 0, -12.5], false, difficulty, level.index + 800);
      if (level.index === 2 || level.world === "verdant") {
        const extraKind: CreatureKind = level.world === "verdant" ? "root-stalker" : level.world === "trian" ? "time-eater" : "factory-stalker";
        addEnemy(extraKind, [7, 0, -21], false, difficulty, level.index + 820);
      }
    }
    if (level.world === "factory" && level.index === 3) {
      const summoningLight = new THREE.PointLight(0xff392b, 38, 23, 1.5);
      summoningLight.position.set(0, 4.2, -18); root.add(summoningLight);
    }

    const portalColor = level.world === "verdant" ? 0x83f17d : level.world === "pord" ? 0xa88cff : level.world === "trian" ? 0xc3a8ff : 0xb18aff;
    addExitPortal([0, 3.4, -29], portalColor);
    if (level.world === "factory" && level.index === 1) {
      labelSprite(root, "LA TERCERA OPCIÓN", [0, 8.2, -12], "#d4c0ff", 6.4);
      addBox(root, [-5.1, 2.3, -11], [0.2, 4.6, 0.2], makeMaterial(0x5b6470, 0.34, 0.82));
      addBox(root, [5.1, 2.3, -11], [0.2, 4.6, 0.2], makeMaterial(0x5b6470, 0.34, 0.82));
    }
    if (level.world === "verdant") {
      for (let i = 0; i < (reduce ? 80 : 280); i++) {
        const x = (Math.random() - 0.5) * 44, z = -25 + Math.random() * 34;
        const particle = new THREE.Mesh(
          createOrganicGeometry(0.045, 0.045, 0.045, i + 44, 10, 8, 0.3),
          new THREE.MeshBasicMaterial({ color: 0xb4ff94, toneMapped: false }),
        );
        particle.position.set(x, 1 + Math.random() * 11, z); root.add(particle);
      }
    }
    if (level.world === "trian" && level.index >= 2) {
      loader.load("/imagens/SKINNY_BOB_optimizado.glb", (gltf) => {
        if (disposed || phase !== "playing" || currentLevel?.id !== level.id) return;
        gltfWatcher = gltf.scene;
        const box = new THREE.Box3().setFromObject(gltfWatcher);
        const size = box.getSize(new THREE.Vector3());
        const scale = size.y > 0 ? 4.8 / size.y : 1;
        gltfWatcher.scale.setScalar(scale);
        gltfWatcher.position.set(12, 0.2, -24);
        gltfWatcher.rotation.y = -0.5;
        root.add(gltfWatcher);
        if (gltf.animations.length) {
          gltfMixer = new THREE.AnimationMixer(gltfWatcher);
          gltf.animations.forEach((clip) => gltfMixer?.clipAction(clip).play());
        }
      }, undefined, () => undefined);
    }

    camera.position.set(0, 1.72, 12);
    yaw = 0; pitch = 0; camera.rotation.set(0, 0, 0);
    playerHealth = THIRD_OPTION_DIFFICULTIES[difficulty].playerHealth;
    maxHealth = playerHealth; relicCount = 0;
    pulseCooldown = 0; invulnerable = 0; bossSpeechPlayed = false;
    playerSlowUntil = 0;
    nextWorldEventAt = elapsed + 22 + Math.random() * 14;
    worldEventTriggered = false;
    enemyAttackDelay = 0; caption = level.title; hint = "WASD · MOUSE · E PARA INTERACTUAR · Q PARA IMPULSO";
    flashlightOn = true; cameraLight.intensity = 3.5;
    if (level.boss) {
      setCaption(level.world === "factory" ? "LA VACA PROFANA: «Che... por fin llegaste.»" :
        level.world === "pord" ? "PORD: «No soy una temperatura. Soy el error que quedó vivo.»" :
        level.world === "trian" ? "EL ASTRÓNOMO: «No mires el reloj que no proyecta sombra.»" :
        "EL JARDINERO: «Bienvenido, semilla que camina.»");
    } else setCaption(level.briefing);
    emitHud();
  }

  function spawnSpark(position: THREE.Vector3, color: number, count: number) {
    if (reducedEffects) count = Math.max(4, Math.floor(count * 0.35));
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(
        createOrganicGeometry(0.035, 0.035, 0.035, i * 3 + elapsed, 8, 6, 0.24),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, toneMapped: false }),
      );
      mesh.position.copy(position);
      const velocity = new THREE.Vector3((Math.random() - 0.5) * 4, Math.random() * 3.2, (Math.random() - 0.5) * 4);
      root.add(mesh);
      sparks.push({ mesh, velocity, life: 0.7 + Math.random() * 0.7, maxLife: 1.4 });
    }
  }

  function interact() {
    if (phase !== "playing" || !currentLevel) return;
    const p = camera.position;
    if (secretObject && !secretDiscovered && p.distanceTo(secretObject.position) < 2.8) {
      secretDiscovered = true;
      const secretPosition = secretObject.position.clone();
      spawnSpark(secretPosition, 0xc8adff, 28);
      root.remove(secretObject); disposeTree(secretObject); secretObject = null;
      setCaption("SECRETO DESCUBIERTO: " + currentLevel.secret);
      setHint("REGISTRO OCULTO RECUPERADO.");
      soundTone(660, 1.2, 0.16, "triangle");
      return;
    }
    let nearest: Relic | null = null, nearestDistance = Infinity;
    for (const relic of relics) {
      if (relic.collected) continue;
      const d = p.distanceTo(relic.group.position);
      if (d < nearestDistance) { nearest = relic; nearestDistance = d; }
    }
    const portalDistance = portal ? p.distanceTo(portal.position) : Infinity;
    if (nearest && nearestDistance < 3.2 && nearestDistance < portalDistance) {
      nearest.collected = true; relicCount++;
      const position = nearest.group.position.clone();
      spawnSpark(position, WORLD_TINT[currentLevel.world].accent, 22);
      root.remove(nearest.group); disposeTree(nearest.group);
      soundTone(430 + relicCount * 115, 0.45, 0.12, "triangle");
      const relicName = currentLevel.world === "pord" ? "núcleo térmico" : currentLevel.world === "trian" ? "engranaje celeste" : currentLevel.world === "verdant" ? "semilla lumínica" : "sello de producción";
      const relicPlural = currentLevel.world === "pord" ? "núcleos" : currentLevel.world === "trian" ? "engranajes" : currentLevel.world === "verdant" ? "semillas" : "sellos";
      setCaption("RECUPERASTE " + relicName.toUpperCase() + " · " + relicCount + "/3");
      setHint(relicCount >= currentLevel.relics ? "LOS " + relicPlural.toUpperCase() + " RESPONDEN. ALCANZÁ EL PORTAL." : "BUSCÁ LOS " + relicPlural.toUpperCase() + " RESTANTES.");
      emitHud(); return;
    }
    if (portal && portalDistance < 4.2) {
      const living = enemies.filter((enemy) => enemy.phase !== "dead").length;
      if (relicCount < currentLevel.relics) {
        setHint("EL PORTAL RECHAZA TU PRESENCIA. FALTAN SELLOS.");
        soundTone(90, 0.25, 0.08, "square"); return;
      }
      if (living > 0) {
        setHint("LA ANOMALÍA NO SE ABRIRÁ MIENTRAS HAYA CRIATURAS.");
        soundTone(74, 0.3, 0.08, "sawtooth"); return;
      }
      completeLevel(); return;
    }
    setHint("BUSCÁ LOS SELLOS LUMINOSOS. EL PORTAL ESTÁ AL FONDO.");
  }

  function pulseAttack() {
    if (phase !== "playing" || pulseCooldown > 0) return;
    pulseCooldown = currentDifficulty === "nightmare" ? 2.2 : currentDifficulty === "hard" ? 1.75 : 1.35;
    soundTone(175, 0.85, 0.14, "sawtooth");
    const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    const position = camera.position.clone().addScaledVector(forward, 1.6);
    const material = new THREE.MeshBasicMaterial({ color: currentLevel ? WORLD_TINT[currentLevel.world].accent : 0xb899ff, transparent: true, opacity: 0.68, side: THREE.DoubleSide });
    activePulse = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.08, 8, 72), material);
    activePulse.position.copy(position); activePulse.rotation.x = Math.PI / 2; root.add(activePulse);
    pulseMaterial = material;
    const d = THIRD_OPTION_DIFFICULTIES[currentDifficulty];
    let hit = false;
    enemies.forEach((enemy) => {
      if (enemy.phase === "dead") return;
      const delta = enemy.group.position.clone().sub(camera.position); delta.y = 0;
      const distance = delta.length();
      if (distance > 11 || distance < 0.001) return;
      const direction = delta.normalize();
      if (forward.dot(direction) < 0.65) return;
      enemy.hp = Math.max(0, enemy.hp - d.pulseDamage);
      enemy.phase = "stagger"; enemy.stagger = 0.62;
      cameraShake = reducedEffects ? 0 : 0.06;
      hit = true;
      spawnSpark(enemy.group.position.clone().add(new THREE.Vector3(0, 2.1, 0)), currentLevel ? WORLD_TINT[currentLevel.world].accent : 0xc3a4ff, 10);
      if (enemy.boss) { bossHealth = enemy.hp; bossMaxHealth = enemy.maxHp; }
      if (enemy.hp <= 0) {
        enemy.phase = "dead";
        spawnSpark(enemy.group.position.clone().add(new THREE.Vector3(0, 1.8, 0)), 0xffdbad, 42);
        if (enemy.boss) {
          bossHealth = 0;
          if (!bossSpeechPlayed) { bossSpeechPlayed = true; setCaption("La criatura cae. El portal acaba de reconocer tu existencia."); }
        }
        soundTone(62, 0.85, 0.16, "square");
      }
    });
    if (!hit) setHint("EL IMPULSO SE PIERDE EN LA DISTANCIA. ACERCATE.");
    emitHud();
  }

  function completeLevel() {
    if (!currentLevel || phase !== "playing") return;
    const level = currentLevel;
    if (document.pointerLockElement === renderer.domElement) document.exitPointerLock();
    setCaption("LA TERCERA OPCIÓN HA SIDO REGISTRADA.");
    spawnSpark(portal?.position.clone() ?? camera.position.clone(), WORLD_TINT[level.world].accent, 60);
    soundTone(520, 2.4, 0.2, "triangle");
    const lastLevel = THIRD_OPTION_LEVELS[THIRD_OPTION_LEVELS.length - 1];
    if (lastLevel?.id === level.id) {
      setPhase("gameComplete");
      callbacks.onGameComplete();
    } else {
      setPhase("levelComplete");
    }
    callbacks.onLevelComplete(level, playerHealth);
  }

  function defeatPlayer() {
    if (phase !== "playing") return;
    if (document.pointerLockElement === renderer.domElement) document.exitPointerLock();
    setCaption("TE ENCONTRARON. EL MUNDO SIGUE SIN VOS.");
    soundTone(43, 2.4, 0.2, "sawtooth");
    setPhase("defeated");
  }

  function startLevel(levelId: string, difficulty: ThirdOptionDifficulty, reduce: boolean) {
    const level = THIRD_OPTION_LEVELS.find((item) => item.id === levelId);
    if (!level) return;
    startAudio();
    if (audioContext?.state === "suspended") audioContext.resume().catch(() => undefined);
    currentDifficulty = difficulty;
    buildLevel(level, difficulty, reduce);
    phaseTime = elapsed; setPhase("playing");
    soundTone(110, 1.2, 0.15, "triangle");
    if (level.boss) {
      window.setTimeout(() => {
        if (phase === "playing" && currentLevel?.id === level.id) setCaption(enemyLabel(enemyKindFor(level)) + ": «Che... ¿pensaste que ibas a salir de acá?»");
      }, 900);
    }
    renderer.domElement.requestPointerLock?.();
    renderer.domElement.focus();
  }

  function playIntro() {
    startAudio(); if (audioContext?.state === "suspended") audioContext.resume().catch(() => undefined);
    buildTitleWorld(); introStarted = elapsed; setPhase("cinematic");
    setCaption("TODA ELECCIÓN PARECE TENER DOS CAMINOS.");
    soundTone(48, 4.2, 0.18);
  }

  const onKeyDown = (event: KeyboardEvent) => {
    const code = event.code.toLowerCase();
    if (["keyw", "keya", "keys", "keyd", "space", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(code)) event.preventDefault();
    keys.add(code);
    if (code === "keye") interact();
    if (code === "keyq") pulseAttack();
    if (code === "keyf" && phase === "playing") {
      flashlightOn = !flashlightOn; cameraLight.intensity = flashlightOn ? 3.5 : 0;
      soundTone(flashlightOn ? 340 : 180, 0.22, 0.07);
    }
  };
  const onKeyUp = (event: KeyboardEvent) => keys.delete(event.code.toLowerCase());
  const onMouseMove = (event: MouseEvent) => {
    if (document.pointerLockElement !== renderer.domElement || phase !== "playing") return;
    yaw -= event.movementX * 0.0021;
    pitch = THREE.MathUtils.clamp(pitch - event.movementY * 0.0017, -1.16, 1.16);
  };
  const onPointerDown = (event: PointerEvent) => {
    if (phase !== "playing") return;
    if (event.pointerType !== "touch") renderer.domElement.requestPointerLock?.();
  };
  const onLocked = () => {
    pointerLocked = document.pointerLockElement === renderer.domElement;
    callbacks.onLocked(pointerLocked);
  };
  const onResize = () => {
    const width = Math.max(1, host.clientWidth), height = Math.max(1, host.clientHeight);
    camera.aspect = width / height; camera.updateProjectionMatrix();
    renderer.setSize(width, height); renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  };

  renderer.domElement.addEventListener("pointerdown", onPointerDown);
  document.addEventListener("keydown", onKeyDown);
  document.addEventListener("keyup", onKeyUp);
  document.addEventListener("mousemove", onMouseMove);
  document.addEventListener("pointerlockchange", onLocked);
  window.addEventListener("resize", onResize);

  buildTitleWorld();

  function updateEnemies(delta: number) {
    const player = camera.position;
    for (const enemy of enemies) {
      if (enemy.phase === "dead") {
        enemy.group.rotation.z = THREE.MathUtils.lerp(enemy.group.rotation.z, Math.PI / 2.8, delta * 1.4);
        enemy.group.position.y = THREE.MathUtils.lerp(enemy.group.position.y, -0.7, delta * 0.8);
        continue;
      }
      enemy.specialCooldown -= delta;
      const dx = player.x - enemy.group.position.x;
      const dz = player.z - enemy.group.position.z;
      let distance = Math.hypot(dx, dz);

      if (enemy.kind === "root-stalker" && enemy.specialCooldown <= 0 && distance < 12 && distance > 4.2) {
        const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
        const ambush = player.clone().addScaledVector(forward, -3.6);
        enemy.group.position.set(ambush.x, 0, ambush.z);
        enemy.specialCooldown = 10.5;
        enemy.cooldown = 0.72;
        spawnSpark(enemy.group.position.clone().add(new THREE.Vector3(0, 2, 0)), 0x9eea89, 24);
        setCaption("Algo salió de las raíces detrás de vos.");
        soundTone(58, 0.7, 0.14, "sawtooth");
        distance = player.distanceTo(enemy.group.position);
      }

      enemy.cooldown -= delta;
      let attackRange = 2.3;
      if (enemy.kind === "pord-core") attackRange = 13.5;
      else if (enemy.kind === "blind-astronomer") attackRange = 9.5;
      else if (enemy.kind === "time-eater") attackRange = 3.4;
      else if (enemy.kind === "demon-cow") attackRange = 3.7;
      else if (enemy.kind === "root-warden") attackRange = 3.2;
      else if (enemy.kind === "frost-crawler") attackRange = 2.8;

      if (enemy.stagger > 0) {
        enemy.stagger -= delta;
        enemy.phase = "stagger";
      } else if (distance < enemy.detect) {
        enemy.phase = distance < attackRange ? "attack" : "hunt";
      } else {
        enemy.phase = "patrol";
      }

      if (enemy.phase === "patrol") {
        enemy.patrolAngle += delta * 0.22;
        const targetX = enemy.group.userData.homeX + Math.cos(enemy.patrolAngle) * 2.1;
        const targetZ = enemy.group.userData.homeZ + Math.sin(enemy.patrolAngle) * 2.4;
        enemy.group.position.x = THREE.MathUtils.damp(enemy.group.position.x, targetX, 0.6, delta);
        enemy.group.position.z = THREE.MathUtils.damp(enemy.group.position.z, targetZ, 0.6, delta);
      } else if (enemy.phase === "hunt") {
        const speedFactor = enemy.kind === "frost-crawler" && distance < 8 ? 1.7 : enemy.kind === "demon-cow" ? 1.16 : 1;
        const speed = enemy.speed * speedFactor * (enemy.boss ? 1.06 : 1);
        enemy.group.position.x += dx / Math.max(distance, 0.01) * speed * delta;
        enemy.group.position.z += dz / Math.max(distance, 0.01) * speed * delta;
      } else if (enemy.phase === "attack" && enemy.cooldown <= 0 && invulnerable <= 0) {
        enemy.cooldown = enemy.boss ? 1.1 : 1.65;
        let damage = enemy.damage;
        let lineColor = WORLD_TINT[currentLevel?.world ?? "factory"].accent;
        let frequency = 72;
        let dialogue = "ALGO TE ALCANZÓ. RETROCEDÉ.";

        if (enemy.kind === "demon-cow") {
          const direction = new THREE.Vector3(dx, 0, dz).normalize();
          enemy.group.position.addScaledVector(direction, 2.2);
          damage *= 1.34;
          lineColor = 0xff5539;
          frequency = 43;
          dialogue = "LA VACA PROFANA: «¡No te vas a ir sin elegir, che!»";
        } else if (enemy.kind === "frost-crawler") {
          const direction = new THREE.Vector3(dx, 0, dz).normalize();
          enemy.group.position.addScaledVector(direction, 1.4);
          damage *= 1.1;
          lineColor = 0x8fe8ff;
          frequency = 118;
          dialogue = "Una descarga helada te corta el movimiento.";
        } else if (enemy.kind === "pord-core") {
          const origin = enemy.group.position.clone().add(new THREE.Vector3(0, 2.6, 0));
          const target = player.clone().add(new THREE.Vector3(0, -0.25, 0));
          const beam = new THREE.Line(
            new THREE.BufferGeometry().setFromPoints([origin, target]),
            new THREE.LineBasicMaterial({ color: 0xb98cff, transparent: true, opacity: 0.86 }),
          );
          root.add(beam);
          window.setTimeout(() => { root.remove(beam); disposeTree(beam); }, 260);
          damage *= 0.82;
          lineColor = 0xb98cff;
          frequency = 154;
          dialogue = "PORD te atraviesa con una descarga que no tiene temperatura.";
        } else if (enemy.kind === "blind-astronomer" || enemy.kind === "time-eater") {
          playerSlowUntil = elapsed + (enemy.kind === "time-eater" ? 3.6 : 2.7);
          damage *= 0.72;
          lineColor = 0xb9a4ff;
          frequency = 52;
          dialogue = enemy.kind === "time-eater"
            ? "El tiempo se espesa. Cada paso cuesta el doble."
            : "EL ASTRÓNOMO CIEGO: «Te robé tres segundos, che.»";
          cameraShake = reducedEffects ? 0 : 0.08;
        } else if (enemy.kind === "root-warden") {
          for (let i = 0; i < 5; i++) {
            const a = i / 5 * Math.PI * 2;
            const start = new THREE.Vector3(player.x + Math.cos(a) * 0.6, -0.2, player.z + Math.sin(a) * 0.6);
            const top = new THREE.Vector3(player.x + Math.cos(a) * 1.25, 1.8, player.z + Math.sin(a) * 1.25);
            const tip = new THREE.Vector3(player.x + Math.cos(a + 0.4) * 1.65, 0.4, player.z + Math.sin(a + 0.4) * 1.65);
            const rootMesh = new THREE.Mesh(
              createTaperedOrganicTube([start, top, tip], 0.12, i + Math.floor(elapsed), 10, 20, true),
              makeMaterial(0x477a42, 0.83, 0.02, 0x3f9a44, 0.6),
            );
            root.add(rootMesh);
            window.setTimeout(() => { root.remove(rootMesh); disposeTree(rootMesh); }, 2400);
          }
          damage *= 1.15;
          lineColor = 0x9be97c;
          frequency = 62;
          dialogue = "Las raíces se cierran alrededor de tus piernas.";
        } else if (enemy.kind === "root-stalker") {
          damage *= 1.18;
          lineColor = 0x8fea8a;
          frequency = 58;
          dialogue = "El acechador te corta el camino.";
        } else {
          dialogue = "EL CAPATAZ HUECO: «Volvé a la fila, boludo.»";
        }

        playerHealth = Math.max(0, playerHealth - damage);
        invulnerable = 0.88;
        cameraShake = reducedEffects ? 0 : Math.max(cameraShake, 0.13);
        spawnSpark(player.clone().add(new THREE.Vector3(0, -0.45, 0)), lineColor, 14);
        soundTone(frequency, 0.48, 0.15, "sawtooth");
        setCaption(dialogue);
        emitHud();
        if (playerHealth <= 0) defeatPlayer();
      }

      enemy.group.rotation.y = Math.atan2(-dx, -dz);
      const rig = enemy.group.userData.rig as THREE.Group | undefined;
      const legs = enemy.group.userData.legs as THREE.Group[] | undefined;
      const arms = enemy.group.userData.arms as THREE.Group[] | undefined;
      const motion = Math.sin(elapsed * (enemy.phase === "hunt" ? 8 : 3.4) + enemy.patrolAngle);
      legs?.forEach((leg, i) => { leg.rotation.x = motion * (enemy.kind === "frost-crawler" ? 0.36 : 0.24) * (i % 2 === 0 ? 1 : -1); });
      arms?.forEach((arm, i) => {
        arm.rotation.x = (enemy.kind === "demon-cow" ? -0.48 : -0.22) + Math.sin(elapsed * 2.5 + i) * 0.12;
      });
      if (rig) {
        const head = enemy.group.userData.head as THREE.Group | undefined;
        if (head) head.rotation.x = Math.sin(elapsed * 1.45 + enemy.patrolAngle) * 0.09;
        rig.position.y = Math.sin(elapsed * 2.4 + enemy.patrolAngle) * (enemy.boss ? 0.08 : 0.035);
      }
      enemy.group.position.x = THREE.MathUtils.clamp(enemy.group.position.x, -19, 19);
      enemy.group.position.z = THREE.MathUtils.clamp(enemy.group.position.z, -32, 5);
    }
  }

  function animate() {
    if (disposed) return;
    animationFrame = window.requestAnimationFrame(animate);
    const delta = Math.min(clock.getDelta(), 0.035);
    elapsed += delta;
    pulseCooldown = Math.max(0, pulseCooldown - delta);
    invulnerable = Math.max(0, invulnerable - delta);
    if (gltfMixer) gltfMixer.update(delta);

    if (phase === "title") {
      const idle = elapsed * 0.12;
      camera.position.set(Math.sin(idle) * 1.5, 4.8 + Math.sin(elapsed * 0.3) * 0.18, 23.2 + Math.cos(idle) * 0.8);
      camera.lookAt(0, 3.5, -12);
    } else if (phase === "cinematic" && titleCurve) {
      const duration = reducedEffects ? 24 : 33;
      const t = THREE.MathUtils.clamp((elapsed - introStarted) / duration, 0, 1);
      const point = titleCurve.getPointAt(t);
      const tangent = titleCurve.getTangentAt(Math.min(0.999, t + 0.003)).normalize();
      camera.position.copy(point); camera.lookAt(point.clone().add(tangent.multiplyScalar(8.2)));
      camera.rotation.z = reducedEffects ? 0 : Math.sin(t * Math.PI * 7) * 0.004;
      camera.fov = 66 + (reducedEffects ? 0 : Math.sin(t * Math.PI) * 1.2); camera.updateProjectionMatrix();
      const captions: [number, string][] = [
        [0, "TODA ELECCIÓN PARECE TENER DOS CAMINOS."],
        [5, "IZQUIERDA. DERECHA."],
        [10, "FRÍO. CALOR."],
        [15, "DÍA. NOCHE."],
        [20, "PERO EL UNIVERSO NUNCA PROMETIÓ LIMITARSE A DOS."],
        [26, "EXISTE UNA TERCERA POSIBILIDAD."],
      ];
      const current = captions.filter(([time]) => elapsed - introStarted >= time).at(-1);
      if (current && caption !== current[1]) setCaption(current[1]);
      if (t >= 1) {
        setPhase("briefing"); setCaption("ELEGÍ TU DIFICULTAD Y EL PRIMER NIVEL.");
        setHint("EL PROGRESO SE GUARDA AUTOMÁTICAMENTE EN ESTE NAVEGADOR.");
      }
      root.children.forEach((child, i) => {
        const shader = child.userData.shader as THREE.ShaderMaterial | undefined;
        if (shader) shader.uniforms.uTime.value = elapsed;
        const ring = child.userData.ring as THREE.Object3D | undefined;
        if (ring) ring.rotation.z += delta * (0.15 + i * 0.018);
      });
    } else if (phase === "playing" && currentLevel) {
      camera.rotation.order = "YXZ"; camera.rotation.y = yaw; camera.rotation.x = pitch;
      const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
      const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
      const move = new THREE.Vector3();
      if (keys.has("keyw") || keys.has("arrowup")) move.add(forward);
      if (keys.has("keys") || keys.has("arrowdown")) move.sub(forward);
      if (keys.has("keyd") || keys.has("arrowright")) move.add(right);
      if (keys.has("keya") || keys.has("arrowleft")) move.sub(right);
      const sprinting = keys.has("shiftleft") || keys.has("shiftright");
      if (move.lengthSq() > 0) {
        move.normalize();
        const slowFactor = elapsed < playerSlowUntil ? 0.48 : 1;
        camera.position.addScaledVector(move, (sprinting ? 7.4 : 4.7) * slowFactor * delta);
        if (elapsed - lastFootstep > (sprinting ? 0.28 : 0.48)) {
          lastFootstep = elapsed; soundTone(sprinting ? 64 : 45, 0.08, 0.025, "triangle");
        }
      }
      camera.position.x = THREE.MathUtils.clamp(camera.position.x, -21, 21);
      camera.position.z = THREE.MathUtils.clamp(camera.position.z, -33, 13);
      camera.position.y = 1.72 + (reducedEffects ? 0 : Math.sin(elapsed * (sprinting ? 13 : 9)) * (move.lengthSq() ? 0.025 : 0));
      if (cameraShake > 0) {
        camera.position.x += (Math.random() - 0.5) * cameraShake;
        camera.position.y += (Math.random() - 0.5) * cameraShake;
        cameraShake = Math.max(0, cameraShake - delta * 0.48);
      }
      updateEnemies(delta);
      if (!worldEventTriggered && elapsed >= nextWorldEventAt && currentLevel) {
        worldEventTriggered = true;
        const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
        if (currentLevel.world === "factory") {
          setCaption("EVENTO: LA LÍNEA SE DETUVO. ALGO CAMINA ENTRE LAS MÁQUINAS.");
          spawnSpark(camera.position.clone().addScaledVector(forward, 4), 0xff6a45, 34);
          soundTone(39, 1.8, 0.16, "sawtooth");
        } else if (currentLevel.world === "pord") {
          playerSlowUntil = elapsed + 3.1;
          setCaption("EVENTO: INVERSIÓN TÉRMICA. EL FRÍO Y EL CALOR SE INTERCAMBIAN.");
          spawnSpark(camera.position.clone().addScaledVector(forward, 3), 0x9fdfff, 30);
          soundTone(88, 1.8, 0.15, "triangle");
        } else if (currentLevel.world === "trian") {
          cameraShake = reducedEffects ? 0 : 0.18;
          enemies.forEach((enemy) => { if (enemy.phase !== "dead") { enemy.stagger = 1.15; enemy.phase = "stagger"; } });
          setCaption("EVENTO: EL RELOJ RETROCEDIÓ. LAS SOMBRAS CAMBIARON DE DUEÑO.");
          soundTone(42, 2.4, 0.17, "sawtooth");
        } else {
          spawnSpark(camera.position.clone().addScaledVector(forward, 3), 0x9dff80, 48);
          playerSlowUntil = elapsed + 1.6;
          setCaption("EVENTO: EL BOSQUE EXHALA. LAS RAÍCES SE MUEVEN BAJO TUS PIES.");
          soundTone(56, 2.2, 0.16, "triangle");
        }
      }
      for (const relic of relics) {
        if (relic.collected) continue;
        relic.group.rotation.y += delta * 0.65;
        relic.group.position.y += Math.sin(elapsed * 1.9 + relic.group.position.x) * delta * 0.15;
        const mesh = relic.group.userData.mesh as THREE.Mesh | undefined;
        if (mesh) mesh.rotation.z = Math.sin(elapsed * 1.2) * 0.13;
      }
      if (portal) {
        portal.visible = true;
        portal.rotation.y = Math.sin(elapsed * 0.35) * 0.06;
        const portalReady = relicCount >= (currentLevel?.relics ?? 3) && enemies.every((enemy) => enemy.phase === "dead");
        const shader = portal.userData.shader as THREE.ShaderMaterial | undefined;
        if (shader) {
          shader.uniforms.uTime.value = elapsed;
          shader.uniforms.uStrength.value = portalReady ? 1 : 0.24;
        }
        const ring = portal.userData.ring as THREE.Object3D | undefined;
        if (ring) ring.rotation.z += delta * 0.14;
        const outer = portal.userData.outer as THREE.Object3D | undefined;
        if (outer) outer.rotation.z -= delta * 0.1;
      }
      if (activePulse) {
        activePulse.scale.addScalar(delta * 5.6);
        if (pulseMaterial) pulseMaterial.opacity = Math.max(0, 0.68 - activePulse.scale.x * 0.06);
        if (activePulse.scale.x > 9) {
          root.remove(activePulse); disposeTree(activePulse); activePulse = null; pulseMaterial = null;
        }
      }
      for (let i = sparks.length - 1; i >= 0; i--) {
        const spark = sparks[i]; if (!spark) continue;
        spark.life -= delta; spark.mesh.position.addScaledVector(spark.velocity, delta);
        spark.velocity.y -= 2.6 * delta;
        const mat = spark.mesh.material as THREE.MeshBasicMaterial;
        mat.opacity = Math.max(0, spark.life / spark.maxLife);
        if (spark.life <= 0) {
          root.remove(spark.mesh); disposeTree(spark.mesh); sparks.splice(i, 1);
        }
      }
      if (elapsed - healthHudTimer > 0.25) { healthHudTimer = elapsed; emitHud(); }
      const closestEnemy = enemies.filter((enemy) => enemy.phase !== "dead")
        .map((enemy) => camera.position.distanceTo(enemy.group.position))
        .reduce((min, d) => Math.min(min, d), Infinity);
      if (closestEnemy < 5) hint = "Q · IMPULSO DEFENSIVO  |  E · INTERACTUAR";
      else if (relicCount < 3) hint = "BUSCÁ LOS 3 SELLOS · WASD MOVER · SHIFT CORRER · F LINTERNA";
      else if (enemies.some((enemy) => enemy.phase !== "dead")) hint = "ELIMINÁ LAS CRIATURAS PARA ABRIR LA TERCERA OPCIÓN.";
      else hint = "EL PORTAL ESTÁ ACTIVO. ACERCATE Y PULSÁ E.";
      emitHud();
    } else {
      root.traverse((obj) => {
        const shader = obj.userData.shader as THREE.ShaderMaterial | undefined;
        if (shader) shader.uniforms.uTime.value = elapsed;
        const ring = obj.userData.ring as THREE.Object3D | undefined;
        if (ring) ring.rotation.z += delta * 0.1;
      });
    }
    renderer.render(scene, camera);
  }

  animate();

  return {
    playIntro,
    startLevel,
    setSound: (enabled) => {
      soundEnabled = enabled;
      if (masterGain && audioContext) masterGain.gain.setTargetAtTime(enabled ? 0.11 : 0, audioContext.currentTime, 0.12);
      if (enabled) startAudio();
    },
    dispose: () => {
      disposed = true; window.cancelAnimationFrame(animationFrame);
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("keyup", onKeyUp);
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("pointerlockchange", onLocked);
      window.removeEventListener("resize", onResize);
      if (document.pointerLockElement === renderer.domElement) document.exitPointerLock();
      ambientOscillators.forEach((oscillator) => { try { oscillator.stop(); } catch { /* stopped */ } });
      audioContext?.close().catch(() => undefined);
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
      clearRoot(); renderer.dispose(); renderer.domElement.remove();
    },
  };
}
