import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

type Phase = "title" | "cinematic" | "ready" | "playing" | "moment" | "ending";
type Act = 1 | 2 | 3;

type EngineCallbacks = {
  onPhase: (phase: Phase) => void;
  onAct: (act: Act) => void;
  onCaption: (caption: string) => void;
  onHint: (hint: string) => void;
  onLocked: (locked: boolean) => void;
};

type GameEngine = {
  playIntro: () => void;
  startGame: () => void;
  toggleSound: (enabled: boolean) => void;
  dispose: () => void;
};

const ACT_NAMES: Record<Act, string> = {
  1: "LA FÁBRICA DE LAS VACAS",
  2: "PORD — LA TEMPERATURA IMPOSIBLE",
  3: "TRIAN — LA TERCERA ETAPA",
};

function material(color: number, options: Partial<THREE.MeshStandardMaterialParameters> = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.62,
    metalness: 0.12,
    ...options,
  });
}

function addMesh(
  parent: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  mat: THREE.Material,
  position: THREE.Vector3 | [number, number, number],
  rotation?: [number, number, number],
  scale?: [number, number, number],
) {
  const mesh = new THREE.Mesh(geometry, mat);
  if (Array.isArray(position)) mesh.position.set(position[0], position[1], position[2]);
  else mesh.position.copy(position);
  if (rotation) mesh.rotation.set(rotation[0], rotation[1], rotation[2]);
  if (scale) mesh.scale.set(scale[0], scale[1], scale[2]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addBox(
  parent: THREE.Object3D,
  position: [number, number, number],
  size: [number, number, number],
  mat: THREE.Material,
  rotation?: [number, number, number],
) {
  return addMesh(parent, new THREE.BoxGeometry(size[0], size[1], size[2]), mat, position, rotation);
}

function addLabel(
  parent: THREE.Object3D,
  text: string,
  position: [number, number, number],
  width = 3.2,
  color = "#f0e8d8",
  background = "rgba(8,13,23,0.88)",
) {
  const canvas = document.createElement("canvas");
  canvas.width = 768;
  canvas.height = 192;
  const context = canvas.getContext("2d");
  if (!context) return null;
  context.fillStyle = background;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.strokeStyle = "rgba(220,230,245,0.38)";
  context.lineWidth = 5;
  context.strokeRect(7, 7, canvas.width - 14, canvas.height - 14);
  context.fillStyle = color;
  context.font = "700 62px Arial, sans-serif";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(text, canvas.width / 2, canvas.height / 2 + 2, 700);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
  sprite.position.set(position[0], position[1], position[2]);
  sprite.scale.set(width, width * 0.25, 1);
  parent.add(sprite);
  return sprite;
}

function addPortal(parent: THREE.Object3D, position: [number, number, number], color: number, radius = 2.6) {
  const group = new THREE.Group();
  group.position.set(position[0], position[1], position[2]);
  parent.add(group);

  const glow = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.12, side: THREE.DoubleSide });
  addMesh(group, new THREE.CircleGeometry(radius * 0.82, 64), glow, [0, 0, 0.06]);
  const ringMaterial = new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: 2.3,
    metalness: 0.58,
    roughness: 0.2,
  });
  const ring = addMesh(group, new THREE.TorusGeometry(radius, 0.13, 20, 128), ringMaterial, [0, 0, 0]);
  const innerRing = addMesh(
    group,
    new THREE.TorusGeometry(radius * 0.82, 0.035, 10, 128),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.65 }),
    [0, 0, 0.02],
  );
  const pillarMaterial = material(0x252b38, { metalness: 0.8, roughness: 0.3 });
  addBox(group, [-radius - 0.28, 0, 0], [0.38, radius * 2.2, 0.54], pillarMaterial);
  addBox(group, [radius + 0.28, 0, 0], [0.38, radius * 2.2, 0.54], pillarMaterial);
  addBox(group, [0, radius + 1.08, 0], [radius * 2.55, 0.4, 0.54], pillarMaterial);
  const light = new THREE.PointLight(color, 23, radius * 7, 2);
  light.position.set(0, 0, 1.5);
  group.add(light);
  group.userData.ring = ring;
  group.userData.innerRing = innerRing;
  group.userData.light = light;
  group.userData.baseColor = color;
  return group;
}

function addCow(parent: THREE.Object3D, position: [number, number, number]) {
  const cow = new THREE.Group();
  cow.position.set(position[0], position[1], position[2]);
  parent.add(cow);

  const hide = material(0xe8e5d8, { roughness: 0.88 });
  const darkPatch = material(0x1a2028, { roughness: 0.96 });
  const muzzle = material(0xb9a5a0, { roughness: 0.9 });
  const horn = material(0xd5c5a0, { roughness: 0.68 });
  const eye = new THREE.MeshStandardMaterial({ color: 0x090c12, roughness: 0.12 });
  const body = addMesh(cow, new THREE.SphereGeometry(1, 40, 28), hide, [0, 1.48, 0], undefined, [1.35, 0.8, 0.72]);
  addMesh(cow, new THREE.SphereGeometry(1, 24, 16), darkPatch, [-0.72, 1.78, -0.16], undefined, [0.43, 0.25, 0.6]);
  addMesh(cow, new THREE.SphereGeometry(1, 24, 16), darkPatch, [0.76, 1.35, 0.23], undefined, [0.28, 0.42, 0.42]);

  const head = new THREE.Group();
  head.position.set(0, 1.76, -0.72);
  cow.add(head);
  addMesh(head, new THREE.SphereGeometry(0.58, 32, 24), hide, [0, 0.08, -0.45], undefined, [0.72, 0.76, 0.78]);
  addMesh(head, new THREE.SphereGeometry(0.3, 24, 16), muzzle, [0, -0.16, -0.96], undefined, [1.08, 0.72, 0.76]);
  addMesh(head, new THREE.SphereGeometry(0.06, 16, 12), eye, [-0.31, 0.2, -0.98]);
  addMesh(head, new THREE.SphereGeometry(0.06, 16, 12), eye, [0.31, 0.2, -0.98]);
  addMesh(head, new THREE.ConeGeometry(0.13, 0.42, 18), horn, [-0.4, 0.58, -0.36], [0, 0, 0.38]);
  addMesh(head, new THREE.ConeGeometry(0.13, 0.42, 18), horn, [0.4, 0.58, -0.36], [0, 0, -0.38]);
  addMesh(head, new THREE.SphereGeometry(0.24, 18, 12), darkPatch, [0, 0.54, -0.34], undefined, [1.2, 0.7, 0.85]);

  const legs: THREE.Group[] = [];
  for (const x of [-0.78, 0.78]) {
    for (const z of [-0.38, 0.4]) {
      const leg = new THREE.Group();
      leg.position.set(x, 1, z);
      cow.add(leg);
      addMesh(leg, new THREE.CylinderGeometry(0.105, 0.14, 0.85, 16), hide, [0, -0.38, 0]);
      addMesh(leg, new THREE.CylinderGeometry(0.14, 0.15, 0.2, 16), darkPatch, [0, -0.82, 0]);
      legs.push(leg);
    }
  }
  const tail = new THREE.Group();
  tail.position.set(0, 1.7, 0.62);
  cow.add(tail);
  addMesh(tail, new THREE.CylinderGeometry(0.035, 0.06, 0.72, 12), hide, [0, -0.34, 0.08], [0.48, 0, 0]);
  addMesh(tail, new THREE.SphereGeometry(0.1, 12, 8), darkPatch, [0, -0.71, 0.2], undefined, [0.85, 1.3, 0.85]);

  cow.userData.head = head;
  cow.userData.legs = legs;
  cow.userData.tail = tail;
  cow.userData.body = body;
  cow.userData.isCow = true;
  return cow;
}

function addRoom(parent: THREE.Object3D, wallColor: number, floorColor: number, ceilingColor: number) {
  const floorMat = material(floorColor, { roughness: 0.82, metalness: 0.18 });
  const wallMat = material(wallColor, { roughness: 0.76, metalness: 0.25 });
  const ceilingMat = material(ceilingColor, { roughness: 0.82, metalness: 0.25 });
  addMesh(parent, new THREE.PlaneGeometry(34, 34, 1, 1), floorMat, [0, 0, 0], [-Math.PI / 2, 0, 0]);
  addBox(parent, [0, 6.5, -13], [28, 13, 0.8], wallMat);
  addBox(parent, [-14, 6.5, 0], [0.8, 13, 27], wallMat);
  addBox(parent, [14, 6.5, 0], [0.8, 13, 27], wallMat);
  addBox(parent, [0, 13, 0], [28, 0.55, 27], ceilingMat);
  const trim = material(0x69717e, { metalness: 0.78, roughness: 0.34 });
  for (const x of [-12, -8, -4, 0, 4, 8, 12]) addBox(parent, [x, 12.2, -0.1], [0.13, 0.3, 26], trim);
  for (const z of [-11, -7, -3, 1, 5, 9]) addBox(parent, [0, 12.1, z], [27, 0.24, 0.13], trim);
}

function createEngine(host: HTMLDivElement, callbacks: EngineCallbacks): GameEngine {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x05070c);
  scene.fog = new THREE.FogExp2(0x070a13, 0.013);
  const camera = new THREE.PerspectiveCamera(57, 1, 0.08, 700);
  camera.position.set(0, 4.5, 22);
  camera.rotation.order = "YXZ";

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(host.clientWidth, host.clientHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.14;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.className = "absolute inset-0 h-full w-full outline-none";
  renderer.domElement.setAttribute("aria-label", "Escenario 3D interactivo de The Third Option");
  renderer.domElement.tabIndex = 0;
  host.appendChild(renderer.domElement);

  const world = new THREE.Group();
  scene.add(world);
  const ambient = new THREE.HemisphereLight(0xcbd9ff, 0x20202c, 1.35);
  scene.add(ambient);
  const keyLight = new THREE.DirectionalLight(0xffe7ce, 3.1);
  keyLight.position.set(-8, 16, 12);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.left = -24;
  keyLight.shadow.camera.right = 24;
  keyLight.shadow.camera.top = 24;
  keyLight.shadow.camera.bottom = -24;
  scene.add(keyLight);

  const keys = new Set<string>();
  let phase: Phase = "title";
  let act: Act = 1;
  let elapsed = 0;
  let introStarted = 0;
  let momentStarted = 0;
  let hintVisible = false;
  let soundEnabled = true;
  let yaw = 0;
  let pitch = 0;
  let touchLooking = false;
  let disposed = false;
  let frame = 0;
  let audioContext: AudioContext | null = null;
  let masterGain: GainNode | null = null;
  const oscillators: OscillatorNode[] = [];
  const movingBelts: THREE.Object3D[] = [];
  const factoryCows: THREE.Group[] = [];
  const animatedRings: THREE.Object3D[] = [];
  const animatedObjects: THREE.Object3D[] = [];
  const portalObjects: THREE.Group[] = [];
  let cowObject: THREE.Group | null = null;
  let pordCore: THREE.Group | null = null;
  let trianRing: THREE.Object3D | null = null;
  let objective = new THREE.Vector3(0, 1.5, -4.2);
  let cinematicCurve: THREE.CatmullRomCurve3 | null = null;
  const clock = new THREE.Clock();

  function startAudio() {
    if (!soundEnabled || audioContext) return;
    try {
      const AudioConstructor = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioConstructor) return;
      audioContext = new AudioConstructor();
      masterGain = audioContext.createGain();
      masterGain.gain.value = 0.16;
      masterGain.connect(audioContext.destination);
      const frequencies = [55, 82.41, 110.0];
      frequencies.forEach((frequency, index) => {
        const oscillator = audioContext!.createOscillator();
        const gain = audioContext!.createGain();
        oscillator.type = index === 1 ? "triangle" : "sine";
        oscillator.frequency.value = frequency;
        gain.gain.value = index === 0 ? 0.24 : 0.08;
        oscillator.connect(gain);
        gain.connect(masterGain!);
        oscillator.start();
        oscillators.push(oscillator);
      });
      audioContext.resume().catch(() => undefined);
    } catch {
      audioContext = null;
    }
  }

  function tone(frequency: number, duration = 0.8, volume = 0.16, type: OscillatorType = "sine") {
    if (!soundEnabled || !audioContext || !masterGain) return;
    try {
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(frequency, audioContext.currentTime);
      oscillator.frequency.exponentialRampToValueAtTime(Math.max(28, frequency * 0.48), audioContext.currentTime + duration);
      gain.gain.setValueAtTime(volume, audioContext.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + duration);
      oscillator.connect(gain);
      gain.connect(masterGain);
      oscillator.start();
      oscillator.stop(audioContext.currentTime + duration + 0.03);
    } catch {
      // El sonido es decorativo: el juego continúa aunque el navegador bloquee el audio.
    }
  }

  function speak(line: string) {
    if (!soundEnabled || !("speechSynthesis" in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(line);
      utterance.lang = "es-AR";
      utterance.rate = 0.94;
      utterance.pitch = 0.88;
      utterance.volume = 0.92;
      const voices = window.speechSynthesis.getVoices();
      const argentine = voices.find((voice) => voice.lang.toLowerCase() === "es-ar")
        ?? voices.find((voice) => voice.lang.toLowerCase().startsWith("es-"));
      if (argentine) utterance.voice = argentine;
      window.speechSynthesis.speak(utterance);
    } catch {
      // Las voces dependen de las voces instaladas en el navegador o sistema operativo.
    }
  }

  function disposeWorld() {
    while (world.children.length) {
      const child = world.children[0];
      if (!child) break;
      world.remove(child);
      child.traverse((object) => {
        const mesh = object as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const meshMaterial = mesh.material;
        if (Array.isArray(meshMaterial)) {
          meshMaterial.forEach((item) => {
            const textureMaterial = item as THREE.MeshStandardMaterial;
            if (textureMaterial.map) textureMaterial.map.dispose();
            item.dispose();
          });
        } else if (meshMaterial) {
          const textureMaterial = meshMaterial as THREE.MeshStandardMaterial;
          if (textureMaterial.map) textureMaterial.map.dispose();
          meshMaterial.dispose();
        }
      });
    }
    movingBelts.length = 0;
    factoryCows.length = 0;
    animatedRings.length = 0;
    animatedObjects.length = 0;
    portalObjects.length = 0;
    cowObject = null;
    pordCore = null;
    trianRing = null;
  }

  function addStars(count: number, spread: number, color: number) {
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const base = new THREE.Color(color);
    for (let i = 0; i < count; i++) {
      const radius = spread * (0.35 + Math.random() * 0.65);
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = radius * Math.cos(phi);
      positions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
      const intensity = 0.55 + Math.random() * 0.45;
      colors[i * 3] = base.r * intensity;
      colors[i * 3 + 1] = base.g * intensity;
      colors[i * 3 + 2] = base.b * intensity;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    const points = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({ size: 0.095, vertexColors: true, transparent: true, opacity: 0.9, sizeAttenuation: true }),
    );
    world.add(points);
    return points;
  }

  function buildTitleWorld() {
    disposeWorld();
    scene.background = new THREE.Color(0x050710);
    scene.fog = new THREE.FogExp2(0x090d1b, 0.0065);
    ambient.color.set(0x9eb6ff);
    ambient.groundColor.set(0x20152e);
    ambient.intensity = 1.15;
    keyLight.color.set(0xb5d9ff);
    keyLight.intensity = 2.9;
    addStars(2300, 130, 0xc9d5ff);

    const floor = material(0x151824, { metalness: 0.52, roughness: 0.3 });
    addMesh(world, new THREE.CircleGeometry(42, 128), floor, [0, -1.1, -8], [-Math.PI / 2, 0, 0]);
    const platform = material(0x272c3d, { metalness: 0.78, roughness: 0.26 });
    addMesh(world, new THREE.CylinderGeometry(18, 20, 0.8, 96), platform, [0, -0.72, -8]);
    const gold = material(0xc6a77a, { metalness: 0.86, roughness: 0.23, emissive: 0x553114, emissiveIntensity: 0.55 });
    addMesh(world, new THREE.TorusGeometry(16.8, 0.065, 12, 160), gold, [0, -0.24, -8], [Math.PI / 2, 0, 0]);
    addMesh(world, new THREE.TorusGeometry(13.5, 0.035, 10, 160), gold, [0, -0.22, -8], [Math.PI / 2, 0, 0]);

    const portalColors = [0x72bfff, 0xff9c55, 0xb68cff];
    const positions: [number, number, number][] = [[-7, 3.2, -5], [7, 3.2, -13], [0, 3.8, -22]];
    const labels = ["PRIMERA OPCIÓN", "SEGUNDA OPCIÓN", "LA TERCERA"];
    positions.forEach((position, index) => {
      const portal = addPortal(world, position, portalColors[index], index === 2 ? 3.3 : 2.55);
      portalObjects.push(portal);
      addLabel(world, labels[index] || "OPCIÓN", [position[0], position[1] + 4.15, position[2]], 4.2, "#f5f0e8");
      for (let i = 0; i < 8; i++) {
        const angle = (i / 8) * Math.PI * 2;
        const star = addMesh(
          world,
          new THREE.IcosahedronGeometry(0.12 + Math.random() * 0.12, 1),
          new THREE.MeshBasicMaterial({ color: portalColors[index], transparent: true, opacity: 0.75 }),
          [position[0] + Math.cos(angle) * 3.45, position[1] + Math.sin(angle) * 3.45, position[2] + 0.1],
        );
        animatedObjects.push(star);
      }
    });

    const monolith = material(0x111722, { metalness: 0.78, roughness: 0.24, emissive: 0x251b46, emissiveIntensity: 0.6 });
    const monument = addMesh(world, new THREE.OctahedronGeometry(4.2, 2), monolith, [0, 4.3, -29], [0.2, 0.3, 0], [0.82, 1.35, 0.46]);
    const innerCore = addMesh(
      world,
      new THREE.IcosahedronGeometry(1.25, 3),
      new THREE.MeshBasicMaterial({ color: 0xcab0ff, wireframe: true, transparent: true, opacity: 0.7 }),
      [0, 4.3, -29],
    );
    animatedObjects.push(monument, innerCore);
    addMesh(world, new THREE.TorusGeometry(6.5, 0.06, 12, 128), gold, [0, 4.3, -29], [Math.PI / 2, 0, 0]);
    const beam = new THREE.PointLight(0xa98cff, 60, 45, 1.7);
    beam.position.set(0, 7, -28);
    world.add(beam);

    const leftLight = new THREE.SpotLight(0x68bbff, 80, 65, Math.PI / 5, 0.7, 1.5);
    leftLight.position.set(-12, 16, 2);
    leftLight.target.position.set(-7, 2.5, -5);
    world.add(leftLight, leftLight.target);
    const rightLight = new THREE.SpotLight(0xffa768, 75, 65, Math.PI / 5, 0.7, 1.5);
    rightLight.position.set(12, 16, -8);
    rightLight.target.position.set(7, 2.5, -13);
    world.add(rightLight, rightLight.target);

    camera.position.set(0, 4.8, 23);
    camera.lookAt(0, 3, -10);
    cinematicCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 4.5, 25),
      new THREE.Vector3(-2.4, 3.6, 5),
      new THREE.Vector3(-7.2, 3.2, -4),
      new THREE.Vector3(-1.8, 3.6, -10),
      new THREE.Vector3(7.1, 3.5, -13),
      new THREE.Vector3(1.5, 4.1, -22),
      new THREE.Vector3(0, 5.2, -35),
    ]);
  }

  function buildFactory() {
    scene.background = new THREE.Color(0x10131d);
    scene.fog = new THREE.FogExp2(0x171b25, 0.027);
    ambient.color.set(0xb8c5df);
    ambient.groundColor.set(0x29222a);
    ambient.intensity = 0.9;
    keyLight.color.set(0xffd2a5);
    keyLight.intensity = 3.9;
    addRoom(world, 0x343944, 0x272b33, 0x242832);

    const steel = material(0x6c7480, { metalness: 0.88, roughness: 0.34 });
    const darkSteel = material(0x202733, { metalness: 0.8, roughness: 0.38 });
    const belt = material(0x111720, { metalness: 0.18, roughness: 0.82 });
    const warning = material(0xb94f33, { emissive: 0x70210f, emissiveIntensity: 0.55, metalness: 0.32 });
    addBox(world, [0, 0.5, -3.3], [4.4, 0.58, 13], darkSteel);
    addBox(world, [0, 0.82, -3.3], [3.8, 0.12, 12.6], belt);
    addBox(world, [-2.12, 1.02, -3.3], [0.16, 0.42, 13], steel);
    addBox(world, [2.12, 1.02, -3.3], [0.16, 0.42, 13], steel);
    for (let i = 0; i < 17; i++) {
      const stripe = addBox(world, [-1.8 + (i % 2) * 3.6, 0.89, -9.1 + i * 0.7], [3.6, 0.025, 0.045], material(0x46505e, { metalness: 0.56, roughness: 0.42 }));
      movingBelts.push(stripe);
    }
    addBox(world, [-4.1, 0.48, -6.9], [3.6, 0.5, 7.4], darkSteel, [0, -0.45, 0]);
    addBox(world, [4.1, 0.48, -6.9], [3.6, 0.5, 7.4], darkSteel, [0, 0.45, 0]);
    addBox(world, [-4.1, 0.78, -6.9], [3.1, 0.1, 7.3], belt, [0, -0.45, 0]);
    addBox(world, [4.1, 0.78, -6.9], [3.1, 0.1, 7.3], belt, [0, 0.45, 0]);

    for (const x of [-10.5, 10.5]) {
      for (const z of [-9, -2, 5]) {
        addBox(world, [x, 6.4, z], [0.45, 12.8, 0.45], steel);
        addBox(world, [x * 0.58, 11.8, z], [0.35, 0.35, 7], darkSteel);
      }
    }
    for (let i = 0; i < 5; i++) {
      addBox(world, [-8.4 + i * 4.2, 10.9, -3.2], [2.3, 0.14, 0.2], material(0x9aa4b0, { metalness: 0.94, roughness: 0.2 }));
      const lamp = new THREE.PointLight(0xffc98d, 2.8, 8);
      lamp.position.set(-8.4 + i * 4.2, 10.2, -3.2);
      world.add(lamp);
      addMesh(world, new THREE.BoxGeometry(1.8, 0.13, 0.7), new THREE.MeshBasicMaterial({ color: 0xffd9a5 }), [-8.4 + i * 4.2, 10.35, -3.2]);
    }

    for (const side of [-1, 1]) {
      const gateX = side * 7.2;
      addBox(world, [gateX, 2.2, -8.8], [0.5, 4.4, 0.5], steel);
      addBox(world, [gateX, 4.35, -8.8], [4.1, 0.38, 0.6], steel);
      addLabel(world, side < 0 ? "LECHE" : "CARNE", [gateX, 5.15, -8.55], 3.1, side < 0 ? "#c5e4f7" : "#ffc0a9");
      for (let i = 0; i < 4; i++) {
        const light = addMesh(world, new THREE.SphereGeometry(0.11, 14, 10), new THREE.MeshBasicMaterial({ color: side < 0 ? 0x82caff : 0xff8267 }), [gateX + (i - 1.5) * 0.62, 1.55, -8.5]);
        animatedObjects.push(light);
      }
    }

    const pipes = material(0x87939d, { metalness: 0.94, roughness: 0.28 });
    for (let i = 0; i < 4; i++) {
      const pipe = addMesh(world, new THREE.CylinderGeometry(0.12, 0.12, 22, 18), pipes, [-9 + i * 6, 9.3, -3], [Math.PI / 2, 0, 0]);
      addMesh(world, new THREE.TorusGeometry(0.19, 0.045, 8, 20), steel, [-9 + i * 6, 9.3, -3], [Math.PI / 2, 0, 0]);
      animatedObjects.push(pipe);
    }

    for (const z of [-7.4, -3.5, 0.3, 4.0]) {
      const cow = addCow(world, [0, 0, z]);
      cow.scale.setScalar(z === -3.5 ? 0.9 : 0.72);
      cow.userData.conveyorOffset = z;
      cow.userData.rebel = z === -3.5;
      factoryCows.push(cow);
      if (z === -3.5) cowObject = cow;
    }
    addLabel(world, "LÍNEA DE PRODUCCIÓN", [0, 8.1, -12.1], 6.8, "#e8e0d5");
    addLabel(world, "DOS OPCIONES. NINGUNA PREGUNTA.", [0, 6.4, 2.5], 6.2, "#e2cda9", "rgba(23,27,36,0.92)");
    const siren = addMesh(world, new THREE.SphereGeometry(0.3, 20, 14), new THREE.MeshBasicMaterial({ color: 0xff563f }), [0, 9.7, -11.3]);
    animatedObjects.push(siren);
    const redLight = new THREE.PointLight(0xff4b36, 3.5, 12);
    redLight.position.copy(siren.position);
    world.add(redLight);
    objective.set(0, 1.55, -3.0);
  }

  function buildPord() {
    scene.background = new THREE.Color(0x101b2b);
    scene.fog = new THREE.FogExp2(0x192b41, 0.024);
    ambient.color.set(0x9dc9ed);
    ambient.groundColor.set(0x122033);
    ambient.intensity = 1.05;
    keyLight.color.set(0xc5e7ff);
    keyLight.intensity = 2.7;
    addRoom(world, 0x263849, 0x182838, 0x1d2b3d);

    const glass = new THREE.MeshPhysicalMaterial({ color: 0xa9d9ee, transparent: true, opacity: 0.22, roughness: 0.08, metalness: 0.05, transmission: 0.5, thickness: 0.3 });
    const metal = material(0x627c91, { metalness: 0.9, roughness: 0.25 });
    const frozen = material(0x8edaff, { roughness: 0.22, metalness: 0.22, emissive: 0x2a8dbd, emissiveIntensity: 0.48 });
    const flame = new THREE.MeshStandardMaterial({ color: 0xff8746, emissive: 0xff3d13, emissiveIntensity: 2.2, roughness: 0.28 });
    for (const x of [-7.4, 7.4]) {
      addMesh(world, new THREE.CylinderGeometry(1.25, 1.25, 5.4, 48, 1, true), glass, [x, 3.2, -4]);
      addMesh(world, new THREE.CylinderGeometry(1.35, 1.35, 0.3, 48), metal, [x, 0.45, -4]);
      addMesh(world, new THREE.CylinderGeometry(1.35, 1.35, 0.3, 48), metal, [x, 5.95, -4]);
      if (x < 0) {
        for (let i = 0; i < 18; i++) {
          const crystal = addMesh(
            world,
            new THREE.IcosahedronGeometry(0.45 + Math.random() * 0.65, 1),
            frozen,
            [x + (Math.random() - 0.5) * 1.8, 1.3 + Math.random() * 3.8, -4 + (Math.random() - 0.5) * 1.8],
            [Math.random(), Math.random(), Math.random()],
          );
          animatedObjects.push(crystal);
        }
        const iceLight = new THREE.PointLight(0x65cfff, 25, 13, 1.7);
        iceLight.position.set(x, 3.5, -3.5);
        world.add(iceLight);
      } else {
        for (let i = 0; i < 9; i++) {
          const fire = addMesh(world, new THREE.ConeGeometry(0.3 + Math.random() * 0.3, 1 + Math.random() * 1.8, 12), flame, [x + (Math.random() - 0.5) * 1.4, 1.2 + Math.random() * 2.1, -4 + (Math.random() - 0.5) * 1.4]);
          animatedObjects.push(fire);
        }
        const fireLight = new THREE.PointLight(0xff692d, 38, 15, 1.5);
        fireLight.position.set(x, 3.3, -3.5);
        world.add(fireLight);
      }
    }
    addLabel(world, "FRÍO", [-7.4, 6.8, -4], 2.8, "#a9e5ff");
    addLabel(world, "CALOR", [7.4, 6.8, -4], 2.8, "#ffc099");

    const plinth = material(0x283c50, { metalness: 0.86, roughness: 0.2 });
    addMesh(world, new THREE.CylinderGeometry(2.3, 2.8, 0.7, 64), plinth, [0, 0.38, -4]);
    pordCore = new THREE.Group();
    pordCore.position.set(0, 2.65, -4);
    world.add(pordCore);
    const coreMat = new THREE.MeshPhysicalMaterial({
      color: 0xd1b3ff,
      emissive: 0x7947e7,
      emissiveIntensity: 2,
      metalness: 0.12,
      roughness: 0.1,
      transmission: 0.22,
      thickness: 1.5,
      clearcoat: 1,
    });
    addMesh(pordCore, new THREE.IcosahedronGeometry(1.12, 4), coreMat, [0, 0, 0]);
    addMesh(pordCore, new THREE.TorusGeometry(1.65, 0.055, 12, 96), new THREE.MeshBasicMaterial({ color: 0xc7a1ff }), [0, 0, 0], [0.8, 0, 0]);
    addMesh(pordCore, new THREE.TorusGeometry(2.05, 0.035, 12, 96), new THREE.MeshBasicMaterial({ color: 0x6fd6ff }), [0, 0, 0], [0.4, 0.6, 0.2]);
    const coreLight = new THREE.PointLight(0xa879ff, 45, 18, 1.8);
    coreLight.position.set(0, 2.8, -3.2);
    world.add(coreLight);
    addLabel(world, "PORD", [0, 6.2, -4], 3.7, "#e8d8ff");
    addLabel(world, "NO ES FRÍO. NO ES CALOR.", [0, 8.4, -12.2], 6.8, "#d6dceb");
    objective.set(0, 2.5, -4);
  }

  function buildTrian() {
    scene.background = new THREE.Color(0x17142b);
    scene.fog = new THREE.FogExp2(0x19162d, 0.018);
    ambient.color.set(0xb9b6ff);
    ambient.groundColor.set(0x26213b);
    ambient.intensity = 1.0;
    keyLight.color.set(0xffd49c);
    keyLight.intensity = 4.7;
    addMesh(world, new THREE.CircleGeometry(21, 128), material(0x28263d, { metalness: 0.55, roughness: 0.37 }), [0, 0.02, -3], [-Math.PI / 2, 0, 0]);
    const rings = [9.5, 7.2, 4.8];
    rings.forEach((radius, index) => {
      const ring = addMesh(
        world,
        new THREE.TorusGeometry(radius, index === 0 ? 0.13 : 0.065, 16, 160),
        new THREE.MeshStandardMaterial({ color: index === 0 ? 0xf2bd7c : 0xb69cff, emissive: index === 0 ? 0x9c542a : 0x5834a0, emissiveIntensity: 1.35, metalness: 0.84, roughness: 0.2 }),
        [0, 5.1, -8],
      );
      animatedRings.push(ring);
      if (index === 0) trianRing = ring;
    });
    addMesh(world, new THREE.SphereGeometry(1.8, 48, 36), new THREE.MeshBasicMaterial({ color: 0xffd17e }), [-6.8, 5.2, -8], undefined, [1, 1, 0.35]);
    addMesh(world, new THREE.SphereGeometry(1.45, 48, 36), new THREE.MeshBasicMaterial({ color: 0xaec5ff }), [6.8, 5.2, -8], undefined, [1, 1, 0.35]);
    addMesh(world, new THREE.SphereGeometry(1.5, 32, 24), new THREE.MeshBasicMaterial({ color: 0xf5d8ad, transparent: true, opacity: 0.16 }), [0, 5.2, -8]);
    const sunLight = new THREE.PointLight(0xffbd6e, 34, 24, 1.7);
    sunLight.position.set(-6.8, 5.2, -7);
    world.add(sunLight);
    const moonLight = new THREE.PointLight(0x7c9cff, 26, 24, 1.7);
    moonLight.position.set(6.8, 5.2, -7);
    world.add(moonLight);

    const portals = [
      addPortal(world, [-7, 3, -8], 0xf8bd73, 2.1),
      addPortal(world, [7, 3, -8], 0x829cff, 2.1),
      addPortal(world, [0, 4.2, -11], 0xc39bff, 3.1),
    ];
    portalObjects.push(...portals);
    addLabel(world, "DÍA", [-7, 6.5, -8], 2.5, "#ffe2a8");
    addLabel(world, "NOCHE", [7, 6.5, -8], 2.9, "#cbd7ff");
    addLabel(world, "TRIAN", [0, 8.35, -11], 3.8, "#eadbff");
    addLabel(world, "EL TIEMPO TIENE TRES CARAS", [0, 10.1, -12.4], 6.9, "#eee8ff");
    const stars = addStars(850, 48, 0xded5ff);
    stars.position.set(0, 12, -10);
    objective.set(0, 4.1, -11);
  }

  function startAct(nextAct: Act) {
    act = nextAct;
    disposeWorld();
    if (act === 1) buildFactory();
    if (act === 2) buildPord();
    if (act === 3) buildTrian();
    camera.position.set(0, 1.72, 9.5);
    yaw = 0;
    pitch = 0;
    camera.rotation.set(0, 0, 0);
    callbacks.onAct(act);
    callbacks.onCaption(ACT_NAMES[act]);
    callbacks.onHint("WASD para moverte · Mouse para mirar");
    callbacks.onPhase("playing");
    phase = "playing";
    hintVisible = false;
    tone(act === 1 ? 95 : act === 2 ? 145 : 220, 1.2, 0.16, "triangle");
  }

  function beginMoment() {
    if (phase !== "playing") return;
    if (camera.position.distanceTo(objective) > 5.4) {
      callbacks.onCaption("Acercate al centro de la anomalía para interactuar.");
      tone(110, 0.2, 0.05, "square");
      return;
    }
    phase = "moment";
    momentStarted = elapsed;
    callbacks.onPhase("moment");
    callbacks.onHint("");
    if (act === 1) {
      callbacks.onCaption("VACA: «Che... ¿y si no quiero ser leche ni carne?»");
      speak("Che... ¿y si no quiero ser leche ni carne? ¿Quién decidió eso por mí, boludo?");
      if (cowObject?.userData.head) {
        const head = cowObject.userData.head as THREE.Group;
        head.rotation.y = 0.34;
      }
      const portal = addPortal(world, [0, 3.1, -9.2], 0xb58aff, 2.6);
      portalObjects.push(portal);
      addLabel(world, "TERCERA OPCIÓN", [0, 7.35, -9.2], 4.5, "#e2cfff");
      tone(62, 2.5, 0.24, "sawtooth");
    } else if (act === 2) {
      callbacks.onCaption("CIENTÍFICO: «Che... el termómetro dejó de medir.»");
      speak("Che... el termómetro dejó de medir. No es frío, no es calor. ¿Qué carajo es esto?");
      tone(72, 2.4, 0.2, "sawtooth");
    } else {
      callbacks.onCaption("RELOJERO: «El día y la noche no alcanzan, che.»");
      speak("El día y la noche no alcanzan, che. Nos falta una tercera parte del tiempo.");
      tone(48, 3, 0.23, "sawtooth");
    }
  }

  function playIntro() {
    startAudio();
    if (audioContext?.state === "suspended") audioContext.resume().catch(() => undefined);
    buildTitleWorld();
    phase = "cinematic";
    introStarted = elapsed;
    callbacks.onPhase("cinematic");
    callbacks.onCaption("TODA ELECCIÓN PARECE TENER DOS CAMINOS.");
    tone(48, 5, 0.2);
  }

  function startGame() {
    startAct(1);
    renderer.domElement.requestPointerLock?.();
  }

  function toggleSound(enabled: boolean) {
    soundEnabled = enabled;
    if (masterGain && audioContext) masterGain.gain.setTargetAtTime(enabled ? 0.16 : 0, audioContext.currentTime, 0.12);
    if (enabled) startAudio();
  }

  const onKeyDown = (event: KeyboardEvent) => {
    const code = event.code.toLowerCase();
    if (["keyw", "keya", "keys", "keyd", "space", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(code)) event.preventDefault();
    keys.add(code);
    if (code === "keye" && phase === "playing") beginMoment();
  };
  const onKeyUp = (event: KeyboardEvent) => keys.delete(event.code.toLowerCase());
  const onMouseMove = (event: MouseEvent) => {
    if (document.pointerLockElement !== renderer.domElement || phase !== "playing") return;
    yaw -= event.movementX * 0.0022;
    pitch = THREE.MathUtils.clamp(pitch - event.movementY * 0.0018, -1.25, 1.25);
  };
  const onPointerDown = (event: PointerEvent) => {
    if (phase !== "playing") return;
    if (event.pointerType === "touch") touchLooking = true;
    else renderer.domElement.requestPointerLock?.();
  };
  const onPointerMove = (event: PointerEvent) => {
    if (event.pointerType !== "touch" || !touchLooking || phase !== "playing") return;
    yaw -= event.movementX * 0.003;
    pitch = THREE.MathUtils.clamp(pitch - event.movementY * 0.0024, -1.1, 1.1);
  };
  const onPointerUp = () => { touchLooking = false; };
  const onPointerLockChange = () => callbacks.onLocked(document.pointerLockElement === renderer.domElement);
  const onResize = () => {
    const width = Math.max(1, host.clientWidth);
    const height = Math.max(1, host.clientHeight);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  };

  renderer.domElement.addEventListener("pointerdown", onPointerDown);
  renderer.domElement.addEventListener("pointermove", onPointerMove);
  renderer.domElement.addEventListener("pointerup", onPointerUp);
  renderer.domElement.addEventListener("pointerleave", onPointerUp);
  document.addEventListener("keydown", onKeyDown);
  document.addEventListener("keyup", onKeyUp);
  document.addEventListener("mousemove", onMouseMove);
  document.addEventListener("pointerlockchange", onPointerLockChange);
  window.addEventListener("resize", onResize);

  buildTitleWorld();

  function animate() {
    if (disposed) return;
    frame = window.requestAnimationFrame(animate);
    const delta = Math.min(clock.getDelta(), 0.04);
    elapsed += delta;

    if (phase === "title") {
      const idle = elapsed * 0.11;
      camera.position.set(Math.sin(idle) * 1.3, 4.7 + Math.sin(elapsed * 0.35) * 0.22, 22.5 + Math.cos(idle) * 0.8);
      camera.lookAt(0, 3.3, -9);
    }

    if (phase === "cinematic" && cinematicCurve) {
      const t = THREE.MathUtils.clamp((elapsed - introStarted) / 29, 0, 1);
      const point = cinematicCurve.getPointAt(t);
      const tangent = cinematicCurve.getTangentAt(Math.min(0.999, t + 0.004)).normalize();
      camera.position.copy(point);
      camera.lookAt(point.clone().add(tangent.multiplyScalar(8)));
      camera.rotation.z = Math.sin(t * Math.PI * 8) * 0.008;
      camera.fov = 57 + Math.sin(t * Math.PI) * 2.5;
      camera.updateProjectionMatrix();

      const captions = [
        [0, "TODA ELECCIÓN PARECE TENER DOS CAMINOS."],
        [4.7, "IZQUIERDA. DERECHA."],
        [9.4, "FRÍO. CALOR."],
        [14.3, "DÍA. NOCHE."],
        [19.1, "PERO EL UNIVERSO NUNCA PROMETIÓ LIMITARSE A DOS."],
        [24.2, "EXISTE UNA TERCERA POSIBILIDAD."],
      ] as [number, string][];
      const current = captions.filter(([time]) => elapsed - introStarted >= time).at(-1);
      if (current && (animate as unknown as { lastCaption?: string }).lastCaption !== current[1]) {
        (animate as unknown as { lastCaption?: string }).lastCaption = current[1];
        callbacks.onCaption(current[1]);
        speak(current[1]);
        if (current[0] === 9.4) tone(82, 2.2, 0.12, "triangle");
        if (current[0] === 19.1) tone(42, 4, 0.18, "sawtooth");
        if (current[0] === 24.2) tone(330, 2.2, 0.11);
      }
      if (t >= 1) {
        phase = "ready";
        callbacks.onPhase("ready");
        callbacks.onCaption("LA FÁBRICA TE ESTÁ ESPERANDO.");
        tone(196, 1.8, 0.15);
      }
    }

    if (phase === "playing") {
      camera.rotation.order = "YXZ";
      camera.rotation.y = yaw;
      camera.rotation.x = pitch;
      const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
      const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
      const movement = new THREE.Vector3();
      if (keys.has("keyw") || keys.has("arrowup")) movement.add(forward);
      if (keys.has("keys") || keys.has("arrowdown")) movement.sub(forward);
      if (keys.has("keyd") || keys.has("arrowright")) movement.add(right);
      if (keys.has("keya") || keys.has("arrowleft")) movement.sub(right);
      if (movement.lengthSq() > 0) {
        movement.normalize();
        const speed = keys.has("shiftleft") || keys.has("shiftright") ? 7.5 : 4.8;
        camera.position.addScaledVector(movement, speed * delta);
      }
      camera.position.x = THREE.MathUtils.clamp(camera.position.x, -11.8, 11.8);
      camera.position.z = THREE.MathUtils.clamp(camera.position.z, -10.8, 11.2);
      camera.position.y = 1.72;
      const near = camera.position.distanceTo(objective) < 5.4;
      if (near !== hintVisible) {
        hintVisible = near;
        callbacks.onHint(near ? "PULSÁ E PARA DESCUBRIR LA TERCERA OPCIÓN" : "WASD · MOUSE · E PARA INTERACTUAR");
      }
    }

    if (phase === "moment") {
      const moment = elapsed - momentStarted;
      if (act === 1 && cowObject?.userData.head) {
        const head = cowObject.userData.head as THREE.Group;
        head.rotation.y = THREE.MathUtils.lerp(head.rotation.y, Math.sin(moment * 2) * 0.72, 0.025);
        cowObject.position.z = -3.5 - Math.max(0, moment - 1.4) * 1.15;
        cowObject.position.y = Math.max(0, moment - 3.6) * 0.92;
      }
      if (act === 2 && pordCore) {
        const pulse = 1 + Math.sin(moment * 8) * 0.12 + Math.max(0, moment - 2.4) * 0.08;
        pordCore.scale.setScalar(pulse);
        pordCore.rotation.y += delta * 1.8;
        pordCore.rotation.x += delta * 0.8;
      }
      if (act === 3 && trianRing) {
        trianRing.rotation.z += delta * (1.5 + moment * 0.85);
        camera.position.y = 1.72 + Math.sin(moment * 3) * Math.min(0.24, moment * 0.035);
      }
      const momentCaptions: [number, string][] = act === 1
        ? [[2.1, "VACA: «No nací para terminar en una etiqueta, boludo.»"], [4.1, "VACA: «Yo elijo... LA TERCERA OPCIÓN.»"]]
        : act === 2
          ? [[2.1, "CIENTÍFICO: «No está caliente. Tampoco está helado.»"], [4.1, "CIENTÍFICO: «Es PORD. Y no pienso discutirlo, che.»"]]
          : [[2.1, "RELOJERO: «Doce horas de día. Doce de noche...»"], [4.1, "RELOJERO: «Y doce horas de TRIAN.»"]];
      const current = momentCaptions.filter(([time]) => moment >= time).at(-1);
      if (current && (animate as unknown as { lastMomentCaption?: string }).lastMomentCaption !== current[1]) {
        (animate as unknown as { lastMomentCaption?: string }).lastMomentCaption = current[1];
        callbacks.onCaption(current[1]);
        speak(current[1]);
        tone(act === 1 ? 280 : act === 2 ? 370 : 520, 1.5, 0.1);
      }
      if (moment > 6.4) {
        if (act === 1) startAct(2);
        else if (act === 2) startAct(3);
        else {
          phase = "ending";
          callbacks.onPhase("ending");
          callbacks.onCaption("EL UNIVERSO YA NO VOLVERÁ A SER BINARIO.");
        speak("Y bueno, che... parece que el universo nunca fue binario.");
          tone(660, 3.5, 0.18);
          if (document.pointerLockElement) document.exitPointerLock();
        }
      }
    }

    if (phase !== "playing" && phase !== "moment") {
      portalObjects.forEach((portal, index) => {
        const ring = portal.userData.ring as THREE.Object3D | undefined;
        const inner = portal.userData.innerRing as THREE.Object3D | undefined;
        if (ring) ring.rotation.z += delta * (0.12 + index * 0.035);
        if (inner) inner.rotation.z -= delta * (0.18 + index * 0.03);
      });
      animatedObjects.forEach((object, index) => {
        object.rotation.y += delta * (0.15 + (index % 4) * 0.05);
        if (object.userData.floatY === undefined) object.userData.floatY = object.position.y;
        object.position.y = (object.userData.floatY as number) + Math.sin(elapsed * 1.15 + index) * 0.05;
      });
    }
    if (phase === "playing" && act === 1) {
      movingBelts.forEach((belt, index) => {
        belt.position.z += delta * 1.15;
        if (belt.position.z > 3.5) belt.position.z = -9.5 + (index % 2) * 0.2;
      });
      factoryCows.forEach((cow, index) => {
        if (!cow.userData.rebel) {
          cow.position.z -= delta * 0.68;
          const routeSide = (cow.userData.routeSide as number | undefined) ?? (index % 2 === 0 ? -1 : 1);
          cow.userData.routeSide = routeSide;
          if (cow.position.z < -6.1) {
            cow.position.x = THREE.MathUtils.lerp(cow.position.x, routeSide * 6.15, delta * 1.35);
          }
          if (cow.position.z < -10.2 || Math.abs(cow.position.x) > 5.7) {
            cow.position.set(0, 0, 4.8);
            cow.userData.routeSide = index % 2 === 0 ? -1 : 1;
          }
          const turn = cow.position.z < -6.1 ? routeSide * 0.28 : 0;
          cow.rotation.y = THREE.MathUtils.lerp(cow.rotation.y, turn, delta * 2.2);
        }
        const legs = cow.userData.legs as THREE.Group[] | undefined;
        legs?.forEach((leg, legIndex) => {
          leg.rotation.x = Math.sin(elapsed * 5.2 + legIndex * Math.PI + index) * 0.19;
        });
      });
      if (cowObject?.userData.tail) {
        const tail = cowObject.userData.tail as THREE.Group;
        tail.rotation.x = Math.sin(elapsed * 2.4) * 0.16;
      }
    }
    if (phase === "playing" && act === 2 && pordCore) {
      pordCore.rotation.y += delta * 0.28;
      pordCore.rotation.z += delta * 0.08;
    }
    if (phase === "playing" && act === 3) {
      animatedRings.forEach((ring, index) => {
        ring.rotation.z += delta * (index % 2 === 0 ? 0.08 : -0.12);
      });
    }

    renderer.render(scene, camera);
  }

  animate();

  return {
    playIntro,
    startGame,
    toggleSound,
    dispose: () => {
      disposed = true;
      window.cancelAnimationFrame(frame);
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      renderer.domElement.removeEventListener("pointerleave", onPointerUp);
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("keyup", onKeyUp);
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("pointerlockchange", onPointerLockChange);
      window.removeEventListener("resize", onResize);
      if (document.pointerLockElement === renderer.domElement) document.exitPointerLock();
      oscillators.forEach((oscillator) => {
        try { oscillator.stop(); } catch { /* Ya estaba detenido. */ }
      });
      audioContext?.close().catch(() => undefined);
      disposeWorld();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}

export function ThirdOptionGame() {
  const hostRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const [phase, setPhase] = useState<Phase>("title");
  const [act, setAct] = useState<Act>(1);
  const [caption, setCaption] = useState("");
  const [hint, setHint] = useState("Una experiencia sobre la tercera posibilidad.");
  const [locked, setLocked] = useState(false);
  const [sound, setSound] = useState(true);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const engine = createEngine(host, {
      onPhase: setPhase,
      onAct: setAct,
      onCaption: setCaption,
      onHint: setHint,
      onLocked: setLocked,
    });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const play = () => engineRef.current?.playIntro();
  const enter = () => engineRef.current?.startGame();
  const toggleSoundButton = () => {
    const next = !sound;
    setSound(next);
    engineRef.current?.toggleSound(next);
  };
  const fullscreen = () => {
    const host = hostRef.current;
    if (!host) return;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
    else host.requestFullscreen?.().catch(() => undefined);
  };

  return (
    <main className="relative isolate min-h-[calc(100svh-5rem)] overflow-hidden bg-[#05070c] text-white">
      <div className="absolute inset-0" ref={hostRef} />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_50%,transparent_25%,rgba(3,5,12,.42)_100%)]" />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-36 bg-gradient-to-b from-black/55 to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-black/75 to-transparent" />

      <div className="pointer-events-none absolute left-5 top-5 z-10 flex items-center gap-3 sm:left-8 sm:top-7">
        <span className="h-8 w-px bg-violet-300/80" />
        <div>
          <p className="font-mono text-[9px] tracking-[0.28em] text-violet-100/70">LA TEORÍA DE UNA TERCERA POSIBILIDAD</p>
          <p className="mt-1 font-mono text-[10px] tracking-[0.2em] text-white/45">UNA EXPERIENCIA INTERACTIVA</p>
        </div>
      </div>

      <div className="absolute right-4 top-4 z-20 flex items-center gap-2 sm:right-8 sm:top-7">
        <button type="button" onClick={toggleSoundButton} className="grid h-10 w-10 place-items-center border border-white/20 bg-black/40 text-white/80 backdrop-blur transition hover:border-violet-200 hover:text-white" aria-label={sound ? "Silenciar sonido" : "Activar sonido"}>
          {sound ? "♫" : "×"}
        </button>
        <button type="button" onClick={fullscreen} className="grid h-10 w-10 place-items-center border border-white/20 bg-black/40 text-white/80 backdrop-blur transition hover:border-violet-200 hover:text-white" aria-label="Pantalla completa">⛶</button>
      </div>

      {phase === "title" && (
        <div className="absolute inset-0 z-10 flex flex-col items-start justify-center px-7 pb-8 pt-24 sm:px-14 md:px-20">
          <p className="mb-5 font-mono text-[10px] tracking-[0.36em] text-violet-200/80">NO TODO ES BLANCO O NEGRO</p>
          <h1 className="max-w-5xl font-serif text-6xl font-light leading-[0.86] tracking-[-0.055em] text-white drop-shadow-[0_8px_35px_rgba(0,0,0,.65)] sm:text-7xl md:text-8xl lg:text-[8.5rem]">
            THE THIRD<br /><span className="text-violet-200">OPTION.</span>
          </h1>
          <p className="mt-7 max-w-xl text-sm leading-7 text-white/70 sm:text-base">
            Dos caminos parecen suficientes. Hasta que una vaca se detiene, mira al universo y decide que las reglas estaban mal.
          </p>
          <button type="button" onClick={play} className="pointer-events-auto group mt-9 inline-flex min-h-14 items-center gap-5 border border-violet-100/70 bg-violet-100 px-7 py-4 font-mono text-xs font-bold tracking-[0.25em] text-[#15101f] shadow-[0_0_42px_rgba(166,130,255,.24)] transition hover:-translate-y-1 hover:bg-white hover:shadow-[0_0_60px_rgba(166,130,255,.4)]">
            <span className="grid h-7 w-7 place-items-center rounded-full bg-[#211934] text-violet-100">▶</span>
            JUGAR
            <span className="text-lg transition-transform group-hover:translate-x-1">→</span>
          </button>
          <p className="mt-5 font-mono text-[9px] tracking-[0.2em] text-white/40">CINEMÁTICA 3D · TRES ACTOS · UNA REVELACIÓN</p>
        </div>
      )}

      {phase === "cinematic" && (
        <div className="absolute inset-0 z-10 flex items-end justify-center px-5 pb-16 text-center sm:pb-20">
          <div className="max-w-4xl">
            <p className="font-mono text-[9px] tracking-[0.36em] text-violet-200/60">PRÓLOGO</p>
            <p className="mt-4 font-serif text-2xl font-light tracking-wide text-white drop-shadow-[0_4px_25px_rgba(0,0,0,.9)] sm:text-4xl md:text-5xl">{caption}</p>
            <button type="button" onClick={() => {
              setPhase("ready");
              setCaption("LA FÁBRICA TE ESTÁ ESPERANDO.");
            }} className="pointer-events-auto mt-8 border border-white/20 bg-black/25 px-5 py-2.5 font-mono text-[9px] tracking-[0.22em] text-white/65 backdrop-blur hover:border-white/55 hover:text-white">
              OMITIR CINEMÁTICA
            </button>
          </div>
        </div>
      )}

      {phase === "ready" && (
        <div className="absolute inset-0 z-10 flex items-end justify-center px-5 pb-16 text-center sm:pb-20">
          <div className="max-w-2xl">
            <p className="font-mono text-[9px] tracking-[0.38em] text-violet-200/70">CAPÍTULO 01 · EL COMIENZO</p>
            <h2 className="mt-3 font-serif text-4xl font-light tracking-wide text-white sm:text-6xl">La fábrica te espera.</h2>
            <p className="mx-auto mt-4 max-w-lg text-sm leading-6 text-white/65">Recorré el lugar. Observá las dos salidas. Y prestá atención a la vaca que dejó de obedecer.</p>
            <button type="button" onClick={enter} className="pointer-events-auto mt-7 border border-violet-100 bg-violet-100 px-7 py-4 font-mono text-xs font-bold tracking-[0.25em] text-[#171022] transition hover:-translate-y-1 hover:bg-white">ENTRAR AL MUNDO <span className="ml-3">→</span></button>
          </div>
        </div>
      )}

      {(phase === "playing" || phase === "moment") && (
        <>
          <div className="absolute left-5 top-24 z-10 max-w-[min(72vw,440px)] border-l border-violet-200/70 bg-black/35 py-2 pl-4 pr-5 backdrop-blur-sm sm:left-8 sm:top-28">
            <p className="font-mono text-[8px] tracking-[0.28em] text-violet-100/60">CAPÍTULO 0{act}</p>
            <p className="mt-1 font-mono text-[10px] tracking-[0.15em] text-white/90 sm:text-xs">{ACT_NAMES[act]}</p>
          </div>
          <div className="absolute inset-x-0 bottom-20 z-10 px-5 text-center sm:bottom-24">
            {phase === "moment" && <p className="mx-auto mb-3 max-w-3xl font-serif text-xl leading-relaxed text-white drop-shadow-[0_3px_18px_rgba(0,0,0,.95)] sm:text-3xl">{caption}</p>}
            <p className="font-mono text-[9px] tracking-[0.2em] text-white/75 sm:text-[10px]">{phase === "playing" ? hint : "OBSERVÁ LO QUE ESTÁ CAMBIANDO…"}</p>
          </div>
          <div className="absolute bottom-4 left-1/2 z-10 hidden -translate-x-1/2 items-center gap-3 font-mono text-[8px] tracking-[0.13em] text-white/45 sm:flex">
            <span className="border border-white/20 bg-black/35 px-2 py-1">W A S D</span><span>MOVER</span>
            <span className="border border-white/20 bg-black/35 px-2 py-1">MOUSE</span><span>MIRAR</span>
            <span className="border border-white/20 bg-black/35 px-2 py-1">E</span><span>INTERACTUAR</span>
          </div>
          {!locked && phase === "playing" && <div className="pointer-events-none absolute bottom-14 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap font-mono text-[8px] tracking-[0.14em] text-white/45">HACÉ CLIC EN LA ESCENA PARA ACTIVAR LA CÁMARA</div>}
        </>
      )}

      {phase === "ending" && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#080713]/45 px-6 text-center backdrop-blur-sm">
          <div className="max-w-3xl">
            <p className="font-mono text-[9px] tracking-[0.4em] text-violet-200/75">FIN DE LA PRIMERA REVELACIÓN</p>
            <h2 className="mt-5 font-serif text-5xl font-light leading-[0.95] tracking-[-0.035em] text-white sm:text-7xl">EL UNIVERSO<br /><span className="text-violet-200">NO ES BINARIO.</span></h2>
            <p className="mx-auto mt-6 max-w-xl text-sm leading-7 text-white/65">El día, la noche y Trian. El frío, el calor y Pord. La izquierda, la derecha y aquello que nadie se atrevió a nombrar.</p>
            <button type="button" onClick={() => {
              setPhase("title");
              setCaption("");
              setHint("Una experiencia sobre la tercera posibilidad.");
              setAct(1);
              engineRef.current?.playIntro();
            }} className="pointer-events-auto mt-8 border border-violet-100 bg-violet-100 px-7 py-4 font-mono text-xs font-bold tracking-[0.22em] text-[#171022] transition hover:bg-white">VOLVER A JUGAR</button>
          </div>
        </div>
      )}

      <div className="pointer-events-none absolute bottom-3 right-5 z-10 font-mono text-[8px] tracking-[0.18em] text-white/35 sm:bottom-5 sm:right-8">JUEGO HECHO POR LA GANZA</div>
    </main>
  );
}
