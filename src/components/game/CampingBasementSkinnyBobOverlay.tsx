import { useEffect, useRef } from "react";
// @ts-ignore -- el proyecto usa Three.js en runtime sin incluir sus declaraciones de tipos.
import * as THREE from "three";
// @ts-ignore -- GLTFLoader se resuelve desde el paquete runtime de Three.js.
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

type V3 = [number, number, number];

export type SkinnyBobFrameState = {
  active: boolean;
  paused: boolean;
  eye: V3;
  target: V3;
  up: V3;
  fov: number;
  aspect: number;
  bunkerOrigin: V3;
  playerPosition: V3;
};

type Props = {
  frameRef: { current: SkinnyBobFrameState };
  onWallImpact: () => void;
};

const MODEL_URL = "/imagens/SKINNY_BOB_optimizado.glb";
const CELL_X = 10.6;
const CELL_Z = -78.0;
const CELL_HALF_WIDTH = 3.2;
const CELL_HALF_DEPTH = 4.4;
const CELL_BOTTOM = -15.45;
const CELL_FLOOR_TOP = -15.39;
const CELL_TOP = -7.55;
const WATCH_ENTER_DISTANCE = 3.7;
const WATCH_EXIT_DISTANCE = 5.35;
const SEATED_CLIP = "SKINNYBOB_SEATED_THINKING";
const HEADBANG_CLIP = "SKINNYBOB_HEADBANG";
const STAND_CLIP = "SKINNYBOB_STAND_UP";

const randomBetween = (minimum: number, maximum: number) =>
  minimum + Math.random() * (maximum - minimum);

const clamp = (value: number, minimum: number, maximum: number) =>
  Math.max(minimum, Math.min(maximum, value));

const angleDifference = (from: number, to: number) =>
  Math.atan2(Math.sin(to - from), Math.cos(to - from));

function createCellOcclusion(origin: V3) {
  const group = new THREE.Group();
  group.position.set(origin[0], origin[1], origin[2]);

  const depthOnlyMaterial = new THREE.MeshBasicMaterial({
    colorWrite: false,
    depthWrite: true,
    depthTest: true,
    side: THREE.DoubleSide,
  });

  const addBar = (start: V3, end: V3, diameter: number) => {
    const from = new THREE.Vector3(...start);
    const to = new THREE.Vector3(...end);
    const direction = new THREE.Vector3().subVectors(to, from);
    const length = direction.length();
    if (length < 0.001) return;

    const bar = new THREE.Mesh(
      new THREE.CylinderGeometry(diameter * 0.5, diameter * 0.5, length, 8, 1, false),
      depthOnlyMaterial,
    );
    bar.renderOrder = -1;
    bar.position.copy(from).add(to).multiplyScalar(0.5);
    bar.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
    group.add(bar);
  };

  const leftX = CELL_X - CELL_HALF_WIDTH;
  const rightX = CELL_X + CELL_HALF_WIDTH;
  const backZ = CELL_Z - CELL_HALF_DEPTH;
  const frontZ = CELL_Z + CELL_HALF_DEPTH;
  const lowerRailY = CELL_BOTTOM + 0.16;
  const upperRailY = CELL_TOP - 0.16;

  // Laterales: postes de esquina, barrotes verticales y cuatro travesaños.
  for (const side of [-1, 1]) {
    const x = CELL_X + side * CELL_HALF_WIDTH;
    for (const z of [backZ, frontZ]) {
      addBar([x, CELL_BOTTOM, z], [x, CELL_TOP, z], 0.14);
    }
    for (let index = 0; index <= 12; index++) {
      const z = backZ + index * ((CELL_HALF_DEPTH * 2) / 12);
      addBar([x, CELL_BOTTOM + 0.10, z], [x, CELL_TOP - 0.10, z], 0.052);
    }
    for (const y of [lowerRailY, -13.05, -10.55, upperRailY]) {
      addBar([x, y, backZ], [x, y, frontZ], 0.11);
    }
  }

  // Pared trasera de la celda.
  addBar([leftX, CELL_BOTTOM, backZ], [rightX, CELL_BOTTOM, backZ], 0.15);
  addBar([leftX, CELL_TOP, backZ], [rightX, CELL_TOP, backZ], 0.15);
  for (let index = 0; index <= 12; index++) {
    const x = leftX + index * ((CELL_HALF_WIDTH * 2) / 12);
    addBar([x, CELL_BOTTOM + 0.10, backZ], [x, CELL_TOP - 0.10, backZ], 0.052);
  }
  for (const y of [-13.05, -10.55]) {
    addBar([leftX, y, backZ], [rightX, y, backZ], 0.11);
  }

  // Frente: dos paños laterales y la puerta central, exactamente en sus planos.
  addBar([leftX, CELL_BOTTOM, frontZ], [rightX, CELL_BOTTOM, frontZ], 0.15);
  addBar([leftX, CELL_TOP, frontZ], [rightX, CELL_TOP, frontZ], 0.15);
  const doorHalfWidth = 1.16;
  const doorZ = frontZ + 0.10;
  for (let index = 0; index <= 7; index++) {
    const leftBarX = leftX + (index / 7) * (CELL_HALF_WIDTH - doorHalfWidth);
    const rightBarX = CELL_X + doorHalfWidth + (index / 7) * (CELL_HALF_WIDTH - doorHalfWidth);
    addBar([leftBarX, CELL_BOTTOM + 0.10, frontZ], [leftBarX, CELL_TOP - 0.10, frontZ], 0.052);
    addBar([rightBarX, CELL_BOTTOM + 0.10, frontZ], [rightBarX, CELL_TOP - 0.10, frontZ], 0.052);
  }
  for (const side of [-1, 1]) {
    const x = CELL_X + side * doorHalfWidth;
    addBar([x, CELL_BOTTOM + 0.08, doorZ], [x, CELL_TOP - 0.08, doorZ], 0.13);
  }
  addBar(
    [CELL_X - doorHalfWidth, CELL_TOP - 0.08, doorZ],
    [CELL_X + doorHalfWidth, CELL_TOP - 0.08, doorZ],
    0.13,
  );
  addBar(
    [CELL_X - doorHalfWidth, CELL_BOTTOM + 0.08, doorZ],
    [CELL_X + doorHalfWidth, CELL_BOTTOM + 0.08, doorZ],
    0.13,
  );
  for (let index = 0; index <= 7; index++) {
    const x = CELL_X - doorHalfWidth + 0.18 + index * ((doorHalfWidth * 2 - 0.36) / 7);
    addBar([x, CELL_BOTTOM + 0.18, doorZ], [x, CELL_TOP - 0.18, doorZ], 0.055);
  }
  for (const y of [-13.05, -10.55]) {
    addBar([CELL_X - doorHalfWidth, y, doorZ], [CELL_X + doorHalfWidth, y, doorZ], 0.09);
  }

  // Plano invisible de profundidad: evita que pies o cuerpo aparezcan por debajo del piso.
  const floorMask = new THREE.Mesh(
    new THREE.PlaneGeometry(CELL_HALF_WIDTH * 2, CELL_HALF_DEPTH * 2),
    depthOnlyMaterial,
  );
  floorMask.rotation.x = -Math.PI / 2;
  floorMask.renderOrder = -1;
  floorMask.position.set(CELL_X, CELL_FLOOR_TOP - 0.006, CELL_Z);
  group.add(floorMask);

  // Sombra de contacto discreta sobre el piso existente del búnker.
  const contactShadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.46, 28),
    new THREE.MeshBasicMaterial({
      color: 0x05090d,
      transparent: true,
      opacity: 0.30,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.scale.set(1.05, 0.52, 1);
  contactShadow.position.set(CELL_X, CELL_FLOOR_TOP + 0.012, CELL_Z - 0.04);
  contactShadow.renderOrder = 5;
  group.add(contactShadow);

  return group;
}

const CELL_BENCH_SEAT_HEIGHT = 0.82;

function createCellBench(origin: V3) {
  const group = new THREE.Group();
  group.position.set(origin[0], origin[1], origin[2]);

  const steel = new THREE.MeshStandardMaterial({ color: 0x303b40, metalness: 0.76, roughness: 0.58 });
  const wornMetal = new THREE.MeshStandardMaterial({ color: 0x596267, metalness: 0.58, roughness: 0.72 });
  const seatCenterZ = CELL_Z + 0.16;
  const seatTopY = CELL_FLOOR_TOP + CELL_BENCH_SEAT_HEIGHT;
  const seatWidth = 2.05;
  const seatDepth = 1.02;

  const addBox = (size: V3, position: V3, material: THREE.Material) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), material);
    mesh.position.set(position[0], position[1], position[2]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };

  // Asiento metálico formado por tres tablillas, con estructura visible por debajo.
  for (const offset of [-0.33, 0, 0.33]) {
    addBox(
      [seatWidth, 0.10, 0.30],
      [CELL_X, seatTopY - 0.05, seatCenterZ + offset],
      wornMetal,
    );
  }
  addBox([seatWidth - 0.18, 0.08, 0.08], [CELL_X, seatTopY - 0.17, seatCenterZ - 0.35], steel);
  addBox([seatWidth - 0.18, 0.08, 0.08], [CELL_X, seatTopY - 0.17, seatCenterZ + 0.35], steel);
  addBox([0.08, 0.08, seatDepth - 0.12], [CELL_X - 0.88, seatTopY - 0.17, seatCenterZ], steel);
  addBox([0.08, 0.08, seatDepth - 0.12], [CELL_X + 0.88, seatTopY - 0.17, seatCenterZ], steel);

  const legHeight = seatTopY - 0.25 - CELL_FLOOR_TOP;
  for (const xSide of [-1, 1]) {
    for (const zSide of [-1, 1]) {
      addBox(
        [0.085, legHeight, 0.085],
        [CELL_X + xSide * 0.82, CELL_FLOOR_TOP + legHeight / 2, seatCenterZ + zSide * 0.36],
        steel,
      );
    }
  }

  // Respaldo corto y soportes soldados: aspecto de banco de contención industrial.
  const backZ = seatCenterZ - seatDepth / 2 + 0.055;
  for (const side of [-1, 1]) {
    addBox(
      [0.075, 0.94, 0.075],
      [CELL_X + side * 0.82, seatTopY + 0.39, backZ],
      steel,
    );
  }
  addBox(
    [seatWidth - 0.12, 0.62, 0.10],
    [CELL_X, seatTopY + 0.57, backZ],
    wornMetal,
  );

  // Travesaño delantero bajo para apoyar los pies durante la animación sentada.
  addBox(
    [1.42, 0.085, 0.085],
    [CELL_X, CELL_FLOOR_TOP + 0.29, seatCenterZ + seatDepth * 0.48],
    steel,
  );

  return group;
}

export function CampingBasementSkinnyBobOverlay({ frameRef, onWallImpact }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wallImpactCallbackRef = useRef(onWallImpact);
  wallImpactCallbackRef.current = onWallImpact;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let renderer: any;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: false,
        powerPreference: "low-power",
        preserveDrawingBuffer: false,
      });
    } catch (error) {
      console.warn("[Skinny Bob] No se pudo crear el render 3D transparente.", error);
      return;
    }

    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.9;
    renderer.autoClear = true;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(66, 1, 0.1, 520);
    const ambient = new THREE.HemisphereLight(0xc4d1d5, 0x20272b, 1.05);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xffe6c8, 1.25);
    keyLight.position.set(-2.8, 5.5, 3.5);
    scene.add(keyLight);

    const fillLight = new THREE.PointLight(0x87c9dc, 0.48, 11, 2);
    scene.add(fillLight);

    let active = true;
    let frame = 0;
    let lastFrameAt = 0;
    let lastWidth = 0;
    let lastHeight = 0;
    let loadStarted = false;
    let modelRoot: any = null;
    let mixer: any = null;
    let currentAction: any = null;
    let availableClips = new Map<string, any>();
    let currentBehavior: "seated" | "headbang" | "stand-up" | "standing" | "sit-down" | "walking" = "seated";
    let nextFarBehaviorAt = 0;
    let standHoldUntil = 0;
    let resumeAfter = 0;
    let nearNextActionAt = 0;
    let watchingPlayer = false;
    let pendingHeadbang = false;
    let idleYawTarget = 0;
    let nextIdleLookAt = 0;
    let headYaw = 0;
    let headPitch = 0;
    let previousHeadOffsets = new Map<any, any>();
    let walkBoneOffsets = new Map<any, any>();
    let modelBaseY = 0;
    let actorLocalX = CELL_X;
    let actorLocalZ = CELL_Z;
    let walkStartX = CELL_X;
    let walkStartZ = CELL_Z;
    let walkTargetX = CELL_X;
    let walkTargetZ = CELL_Z;
    let walkStartedAt = 0;
    let walkDuration = 0;
    let walkPhase = 0;
    let walkBob = 0;
    let headbangStartedAt = 0;
    let nextWallImpactAt = 0;
    const lookBones: Array<{ bone: any; weight: number }> = [];
    const walkBones: Array<{ bone: any; phase: number; amplitude: number }> = [];

    const startClip = (name: string, loop: boolean, direction = 1) => {
      if (!mixer) return null;
      const clip = availableClips.get(name);
      if (!clip) return null;

      const nextAction = mixer.clipAction(clip);
      nextAction.reset();
      nextAction.enabled = true;
      nextAction.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
      nextAction.clampWhenFinished = !loop;
      nextAction.timeScale = direction;
      if (direction < 0) nextAction.time = clip.duration;
      nextAction.play();

      if (currentAction && currentAction !== nextAction) {
        currentAction.crossFadeTo(nextAction, 0.72, false);
      } else {
        nextAction.fadeIn(0.72);
      }
      currentAction = nextAction;
      return nextAction;
    };

    const clearWalkOffsets = () => {
      for (const [bone, offset] of walkBoneOffsets) {
        bone.quaternion.multiply(offset.clone().invert());
      }
      walkBoneOffsets.clear();
    };

    const applyWalkOffsets = (dt: number) => {
      walkPhase += dt * 7.1;
      walkBob = Math.abs(Math.sin(walkPhase * 2)) * 0.052;
      for (const entry of walkBones) {
        const previous = walkBoneOffsets.get(entry.bone);
        if (previous) entry.bone.quaternion.multiply(previous.clone().invert());
        const angle = Math.sin(walkPhase + entry.phase) * entry.amplitude;
        const offset = new THREE.Quaternion().setFromEuler(new THREE.Euler(angle, 0, 0, "XYZ"));
        entry.bone.quaternion.multiply(offset);
        walkBoneOffsets.set(entry.bone, offset);
      }
    };

    const startWallHeadbang = (timestamp: number) => {
      actorLocalX = CELL_X;
      actorLocalZ = CELL_Z - CELL_HALF_DEPTH + 0.72;
      idleYawTarget = Math.PI;
      currentBehavior = "headbang";
      startClip(HEADBANG_CLIP, false, 1);
      headbangStartedAt = timestamp;
      nextWallImpactAt = timestamp + 560;
    };

    const beginHeadbang = (timestamp: number) => {
      if (!availableClips.has(HEADBANG_CLIP)) return false;
      const targetZ = CELL_Z - CELL_HALF_DEPTH + 0.72;
      const distance = Math.hypot(actorLocalX - CELL_X, actorLocalZ - targetZ);
      if (distance < 0.16) {
        startWallHeadbang(timestamp);
        return true;
      }
      walkStartX = actorLocalX;
      walkStartZ = actorLocalZ;
      walkTargetX = CELL_X;
      walkTargetZ = targetZ;
      walkStartedAt = timestamp;
      walkDuration = Math.max(900, distance / 0.92 * 1000);
      pendingHeadbang = true;
      currentBehavior = "walking";
      idleYawTarget = Math.PI;
      return true;
    };

    const beginWalking = (timestamp: number) => {
      const targets: V3[] = [
        [CELL_X - 0.86, CELL_FLOOR_TOP, CELL_Z + 1.00],
        [CELL_X + 0.88, CELL_FLOOR_TOP, CELL_Z + 0.85],
        [CELL_X - 0.72, CELL_FLOOR_TOP, CELL_Z - 0.15],
        [CELL_X + 0.68, CELL_FLOOR_TOP, CELL_Z - 0.55],
      ];
      const candidates = targets.filter(point => Math.hypot(point[0] - actorLocalX, point[2] - actorLocalZ) > 0.7);
      const target = candidates[Math.floor(Math.random() * Math.max(1, candidates.length))] ?? targets[0]!;
      walkStartX = actorLocalX;
      walkStartZ = actorLocalZ;
      walkTargetX = clamp(target[0], CELL_X - 1.55, CELL_X + 1.55);
      walkTargetZ = clamp(target[2], CELL_Z - 2.45, CELL_Z + 2.15);
      walkStartedAt = timestamp;
      walkDuration = randomBetween(2200, 3400);
      pendingHeadbang = false;
      currentBehavior = "walking";
      idleYawTarget = Math.atan2(walkTargetX - walkStartX, walkTargetZ - walkStartZ);
    };

    const triggerCellImpact = () => {
      // Conserva el impacto y su respuesta audiovisual, sin añadir grietas ni romper una pared.
      wallImpactCallbackRef.current();
    };

    const loadModelOnce = () => {
      if (loadStarted) return;
      loadStarted = true;
      const loader = new GLTFLoader();
      loader.load(
        MODEL_URL,
        (gltf: any) => {
          if (!active) {
            gltf.scene.traverse((object: any) => {
              const mesh = object as any;
              if (mesh.isMesh) {
                mesh.geometry.dispose();
                const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
                materials.forEach((material: any) => material.dispose());
              }
            });
            return;
          }

          modelRoot = gltf.scene;
          modelRoot.scale.setScalar(2.4);
          modelRoot.rotation.y = 0;
          modelRoot.traverse((object: any) => {
            const mesh = object as any;
            if (!mesh.isMesh) return;
            mesh.castShadow = true;
            mesh.receiveShadow = false;
            mesh.frustumCulled = true;
          });

          const bounds = new THREE.Box3().setFromObject(modelRoot);
          modelBaseY = bounds.min.y;
          const state = frameRef.current;
          modelRoot.position.set(
            state.bunkerOrigin[0] + CELL_X,
            state.bunkerOrigin[1] + CELL_FLOOR_TOP - modelBaseY,
            state.bunkerOrigin[2] + CELL_Z,
          );

          // La máscara debe escribir profundidad antes que la piel del modelo.
          // Así las barras y el piso existentes ocluyen al alien sin aparecer en pantalla.
          const occlusion = createCellOcclusion(state.bunkerOrigin);
          occlusion.renderOrder = -1;
          scene.add(occlusion);
          scene.add(createCellBench(state.bunkerOrigin));
          scene.add(modelRoot);
          fillLight.position.set(state.bunkerOrigin[0] + CELL_X - 0.8, state.bunkerOrigin[1] - 11.6, state.bunkerOrigin[2] + CELL_Z + 1.8);

          mixer = new THREE.AnimationMixer(modelRoot);
          availableClips = new Map<string, any>(gltf.animations.map((clip: any) => [clip.name, clip] as [string, any]));
          const seated = availableClips.get(SEATED_CLIP);
          const headbang = availableClips.get(HEADBANG_CLIP);
          const standUp = availableClips.get(STAND_CLIP);
          console.info("[Skinny Bob] Clips originales:", gltf.animations.map((clip: any) => ({
            name: clip.name,
            duration: Number(clip.duration.toFixed(2)),
          })));

          const head = modelRoot.getObjectByName("head");
          const neck1 = modelRoot.getObjectByName("neck_01");
          const neck2 = modelRoot.getObjectByName("neck_02");
          const leftEye = modelRoot.getObjectByName("eye.L");
          const rightEye = modelRoot.getObjectByName("eye.R");
          if (neck1) lookBones.push({ bone: neck1, weight: 0.21 });
          if (neck2) lookBones.push({ bone: neck2, weight: 0.28 });
          if (head) lookBones.push({ bone: head, weight: 0.36 });
          if (leftEye) lookBones.push({ bone: leftEye, weight: 0.075 });
          if (rightEye) lookBones.push({ bone: rightEye, weight: 0.075 });
          for (const entry of lookBones) previousHeadOffsets.set(entry.bone, new THREE.Quaternion());
          const legDefinitions = [
            ["thigh.L", 0, 0.34], ["thigh.R", Math.PI, 0.34],
            ["shin.L", Math.PI * 0.5, 0.20], ["shin.R", -Math.PI * 0.5, 0.20],
            ["upper_arm.L", Math.PI, 0.17], ["upper_arm.R", 0, 0.17],
          ] as const;
          for (const [name, phase, amplitude] of legDefinitions) {
            const bone = modelRoot.getObjectByName(name);
            if (bone) walkBones.push({ bone, phase, amplitude });
          }

          if (seated) {
            startClip(SEATED_CLIP, true);
          } else if (headbang) {
            startClip(HEADBANG_CLIP, true);
          } else if (standUp) {
            startClip(STAND_CLIP, true);
          }
          const loadedAt = performance.now();
          nextFarBehaviorAt = loadedAt + randomBetween(9000, 15000);
          nextIdleLookAt = loadedAt + randomBetween(5000, 9500);
        },
        undefined,
        (error: any) => {
          console.error("[Skinny Bob] No se pudo cargar el GLB original.", error);
        },
      );
    };

    const render = (timestamp: number) => {
      if (!active) return;
      frame = window.requestAnimationFrame(render);

      const state = frameRef.current;
      if (!state.active) {
        canvas.style.visibility = "hidden";
        renderer.clear(true, true, true);
        return;
      }
      canvas.style.visibility = "visible";
      loadModelOnce();
      if (!modelRoot || !mixer) return;

      if (timestamp - lastFrameAt < 1000 / 30) return;
      const delta = lastFrameAt > 0 ? Math.min((timestamp - lastFrameAt) / 1000, 0.05) : 1 / 30;
      lastFrameAt = timestamp;
      const dt = state.paused ? 0 : delta;

      const rect = canvas.getBoundingClientRect();
      const width = Math.max(1, Math.round(rect.width));
      const height = Math.max(1, Math.round(rect.height));
      if (width !== lastWidth || height !== lastHeight) {
        lastWidth = width;
        lastHeight = height;
        renderer.setSize(width, height, false);
      }

      camera.fov = state.fov;
      camera.aspect = state.aspect || width / height;
      camera.near = 0.1;
      camera.far = 520;
      camera.position.fromArray(state.eye);
      camera.up.fromArray(state.up);
      camera.lookAt(new THREE.Vector3(...state.target));
      camera.updateProjectionMatrix();

      const localPlayerX = state.playerPosition[0] - state.bunkerOrigin[0];
      const localPlayerZ = state.playerPosition[2] - state.bunkerOrigin[2];
      const outsideX = Math.max(Math.abs(localPlayerX - CELL_X) - CELL_HALF_WIDTH, 0);
      const outsideZ = Math.max(Math.abs(localPlayerZ - CELL_Z) - CELL_HALF_DEPTH, 0);
      const distanceToCell = Math.hypot(outsideX, outsideZ);

      if (!watchingPlayer && distanceToCell <= WATCH_ENTER_DISTANCE) {
        watchingPlayer = true;
        resumeAfter = 0;
        if (currentBehavior === "seated" || currentBehavior === "sit-down") {
          startClip(STAND_CLIP, false, 1);
          currentBehavior = "stand-up";
          pendingHeadbang = false;
        } else if (currentBehavior === "standing") {
          nearNextActionAt = timestamp + randomBetween(900, 1450);
        }
      } else if (watchingPlayer && distanceToCell >= WATCH_EXIT_DISTANCE) {
        watchingPlayer = false;
        resumeAfter = timestamp + randomBetween(1600, 2900);
        nextFarBehaviorAt = resumeAfter + randomBetween(9000, 15000);
        pendingHeadbang = false;
        if (currentBehavior === "standing") {
          standHoldUntil = resumeAfter + randomBetween(1800, 3200);
        }
        nextIdleLookAt = timestamp + randomBetween(4500, 8500);
      }

      // Levantarse primero: cerca del jugador ya no se queda sentado mirando desde el suelo.
      if (currentBehavior === "stand-up" && currentAction?.paused) {
        if (pendingHeadbang) {
          pendingHeadbang = false;
          beginHeadbang(timestamp);
        } else {
          currentBehavior = "standing";
          if (watchingPlayer) {
            nearNextActionAt = timestamp + randomBetween(700, 1300);
          } else {
            standHoldUntil = timestamp + randomBetween(3200, 5200);
          }
        }
      }

      // Caminar con pasos procedurales dentro de una ruta acotada de la celda.
      if (currentBehavior === "walking") {
        const progress = clamp((timestamp - walkStartedAt) / Math.max(1, walkDuration), 0, 1);
        const eased = progress * progress * (3 - 2 * progress);
        actorLocalX = walkStartX + (walkTargetX - walkStartX) * eased;
        actorLocalZ = walkStartZ + (walkTargetZ - walkStartZ) * eased;
        if (progress >= 1) {
          actorLocalX = walkTargetX;
          actorLocalZ = walkTargetZ;
          if (pendingHeadbang) {
            pendingHeadbang = false;
            startWallHeadbang(timestamp);
          } else {
            currentBehavior = "standing";
            idleYawTarget = watchingPlayer
              ? Math.atan2(state.playerPosition[0] - (state.bunkerOrigin[0] + actorLocalX), state.playerPosition[2] - (state.bunkerOrigin[2] + actorLocalZ))
              : idleYawTarget;
            nearNextActionAt = timestamp + randomBetween(900, 1700);
            standHoldUntil = timestamp + randomBetween(2500, 4200);
          }
        }
      }

      // Cada golpe deja una nueva grieta persistente en el panel de hormigón.
      if (currentBehavior === "headbang") {
        if (timestamp >= nextWallImpactAt && timestamp - headbangStartedAt <= 8200) {
          triggerCellImpact();
          nextWallImpactAt = timestamp + randomBetween(820, 1080);
        }
        if (currentAction?.paused) {
          if (watchingPlayer) {
            actorLocalX = CELL_X;
            actorLocalZ = CELL_Z + 0.12;
            startClip(STAND_CLIP, false, 1);
            currentBehavior = "stand-up";
            pendingHeadbang = false;
          } else {
            startClip(STAND_CLIP, false, -1);
            currentBehavior = "sit-down";
            nextFarBehaviorAt = timestamp + randomBetween(13000, 21000);
          }
        }
      }

      if (currentBehavior === "sit-down" && currentAction?.paused) {
        startClip(SEATED_CLIP, true);
        currentBehavior = "seated";
        nextFarBehaviorAt = timestamp + randomBetween(11000, 17000);
      }

      if (watchingPlayer) {
        if (currentBehavior === "standing" && timestamp >= nearNextActionAt) {
          if (Math.random() < 0.38) beginHeadbang(timestamp);
          else beginWalking(timestamp);
        }
      } else if (timestamp >= resumeAfter) {
        if (currentBehavior === "standing" && timestamp >= standHoldUntil) {
          startClip(STAND_CLIP, false, -1);
          currentBehavior = "sit-down";
        } else if (currentBehavior === "seated" && timestamp >= nextFarBehaviorAt) {
          if (Math.random() < 0.44 && availableClips.has(STAND_CLIP)) {
            pendingHeadbang = false;
            startClip(STAND_CLIP, false, 1);
            currentBehavior = "stand-up";
          } else if (availableClips.has(HEADBANG_CLIP)) {
            pendingHeadbang = true;
            startClip(STAND_CLIP, false, 1);
            currentBehavior = "stand-up";
          } else {
            nextFarBehaviorAt = timestamp + randomBetween(9000, 15000);
          }
        }
      }

      if (!watchingPlayer && timestamp >= nextIdleLookAt && currentBehavior === "seated") {
        idleYawTarget = randomBetween(-0.72, 0.72);
        nextIdleLookAt = timestamp + randomBetween(6500, 11000);
      }
      if (currentBehavior === "headbang" || (currentBehavior === "walking" && pendingHeadbang)) {
        idleYawTarget = Math.PI;
      } else if (watchingPlayer && currentBehavior !== "walking") {
        idleYawTarget = Math.atan2(
          state.playerPosition[0] - (state.bunkerOrigin[0] + actorLocalX),
          state.playerPosition[2] - (state.bunkerOrigin[2] + actorLocalZ),
        );
      }

      if (dt > 0) {
        clearWalkOffsets();
        modelRoot.rotation.y += angleDifference(modelRoot.rotation.y, idleYawTarget) * (1 - Math.exp(-dt * 2.5));
        mixer.update(dt);
        if (currentBehavior === "walking") applyWalkOffsets(dt);
        else walkBob = 0;
      }

      const standDuration = availableClips.get(STAND_CLIP)?.duration ?? 0;
      const standProgress = standDuration > 0 && currentAction
        ? clamp(currentAction.time / standDuration, 0, 1)
        : currentBehavior === "sit-down" ? 0 : 1;
      const seatedLift = currentBehavior === "seated"
        ? CELL_BENCH_SEAT_HEIGHT
        : currentBehavior === "stand-up" || currentBehavior === "sit-down"
          ? CELL_BENCH_SEAT_HEIGHT * (1 - standProgress)
          : 0;
      modelRoot.position.set(
        state.bunkerOrigin[0] + actorLocalX,
        state.bunkerOrigin[1] + CELL_FLOOR_TOP - modelBaseY + seatedLift + walkBob,
        state.bunkerOrigin[2] + actorLocalZ,
      );
      const playerDx = state.playerPosition[0] - modelRoot.position.x;
      const playerDz = state.playerPosition[2] - modelRoot.position.z;

      // El cuerpo gira hacia el jugador; cuello y cabeza completan la mirada sin forzar el rig.
      if (lookBones.length > 0) {
        const horizontalDistance = Math.max(0.25, Math.hypot(playerDx, playerDz));
        const targetLocalYaw = watchingPlayer && currentBehavior !== "headbang"
          ? clamp(angleDifference(modelRoot.rotation.y, Math.atan2(playerDx, playerDz)), -0.48, 0.48)
          : currentBehavior === "headbang" ? 0 : Math.sin(timestamp * 0.00055) * 0.10;
        const targetPitch = watchingPlayer && currentBehavior !== "headbang"
          ? clamp(Math.atan2(state.playerPosition[1] - (modelRoot.position.y + 2.05), horizontalDistance), -0.24, 0.16)
          : currentBehavior === "headbang" ? 0 : Math.sin(timestamp * 0.00034) * 0.035;
        headYaw += (targetLocalYaw - headYaw) * (1 - Math.exp(-Math.max(dt, 1 / 60) * 3.2));
        headPitch += (targetPitch - headPitch) * (1 - Math.exp(-Math.max(dt, 1 / 60) * 2.8));

        const animationFrozen = dt === 0 || !currentAction || currentAction.paused;
        for (const entry of lookBones) {
          const previous = previousHeadOffsets.get(entry.bone);
          if (animationFrozen && previous) {
            entry.bone.quaternion.multiply(previous.clone().invert());
          }
          const offset = new THREE.Quaternion().setFromEuler(
            new THREE.Euler(headPitch * entry.weight, headYaw * entry.weight, 0, "XYZ"),
          );
          entry.bone.quaternion.multiply(offset);
          previousHeadOffsets.set(entry.bone, offset);
        }
      }

      renderer.render(scene, camera);
    };

    frame = window.requestAnimationFrame(render);

    return () => {
      active = false;
      window.cancelAnimationFrame(frame);
      scene.traverse((object: any) => {
        const mesh = object as any;
        if (!mesh.isMesh) return;
        mesh.geometry.dispose();
        const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        materials.forEach((material: any) => {
          for (const value of Object.values(material) as any[]) {
            if (value instanceof THREE.Texture) value.dispose();
          }
          material.dispose();
        });
      });
      mixer?.stopAllAction();
      renderer.dispose();
    };
  }, [frameRef]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
      style={{ visibility: "hidden" }}
    />
  );
}
