import { useEffect, useRef } from "react";
// @ts-ignore -- Three.js is already used by the isolated alien cinematic renderer.
import * as THREE from "three";
// @ts-ignore -- GLTFLoader is available through the installed Three.js addons.
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

export type InjuredAlienObstacle = { x: number; z: number; radius: number };
export type InjuredAlienTree = { x: number; z: number; height: number };

export type InjuredAlienSceneFrame = {
  visible: boolean;
  position: [number, number, number];
  yaw: number;
  projection: Float32Array | null;
  view: Float32Array | null;
  deltaSeconds: number;
  frameId: number;
  origin: [number, number];
  shipPosition: [number, number];
  shipYaw?: number;
  treeOccluders?: readonly InjuredAlienTree[];
  obstacles: readonly InjuredAlienObstacle[];
  alienObstacles: readonly InjuredAlienObstacle[];
  groundHeightAt: ((localX: number, localZ: number) => number) | null;
};

type Props = {
  frameRef: { current: InjuredAlienSceneFrame };
};

type CrawlRoute = {
  directionX: number;
  directionZ: number;
  distance: number;
  yaw: number;
};

type CrawlState = "injuredIdle" | "weakCrawl" | "dying" | "dead";

const ALIEN_APPROACH_TRIGGER_DISTANCE = 4.5;
const ALIEN_DEATH_SEQUENCE_SECONDS = 10;
const CRAWL_BODY_RADIUS = 0.58;
const CRAWL_STEP = 0.12;
const ANIMATION_CROSS_FADE_SECONDS = 0.42;

function clamp01(value: number) {
  return Math.max(0, Math.min(1, value));
}

function smooth01(value: number) {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
}

function lerpAngle(from: number, to: number, amount: number) {
  const delta = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + delta * amount;
}

/**
 * Mide el desplazamiento horizontal neto del nodo raíz de un clip.
 * En el GLB actual Weak_Crawl cambia menos de 0,12 m en X/Z, por lo que
 * es una animación in-place y el avance se aplica a la instancia exterior.
 */
function getHorizontalRootMotion(clip: any) {
  let largestDelta = 0;
  for (const track of clip?.tracks ?? []) {
    const name = String(track.name ?? "").toLowerCase();
    if (!name.includes("root") || !name.endsWith(".position")) continue;
    const values = track.values;
    const stride = track.getValueSize?.() ?? 3;
    if (!values || stride < 3 || values.length < stride * 2) continue;
    const last = values.length - stride;
    const deltaX = values[last] - values[0];
    const deltaZ = values[last + 2] - values[2];
    largestDelta = Math.max(largestDelta, Math.hypot(deltaX, deltaZ));
  }
  return largestDelta;
}

function chooseCrawlRoute(
  frame: InjuredAlienSceneFrame,
  startX: number,
  startZ: number,
  startYaw: number,
): CrawlRoute | null {
  const shipX = frame.shipPosition[0];
  const shipZ = frame.shipPosition[1];
  let awayX = startX - shipX;
  let awayZ = startZ - shipZ;
  const awayLength = Math.hypot(awayX, awayZ);

  const bodyForwardX = Math.sin(startYaw);
  const bodyForwardZ = -Math.cos(startYaw);
  if (awayLength > 0.001) {
    awayX /= awayLength;
    awayZ /= awayLength;
  } else {
    awayX = bodyForwardX;
    awayZ = bodyForwardZ;
  }

  const obstacles = [...frame.obstacles, ...frame.alienObstacles].filter((obstacle) => {
    // Excluye únicamente el pequeño colisionador que ya ocupa el propio alien.
    return !(Math.hypot(obstacle.x - startX, obstacle.z - startZ) < 0.18 && obstacle.radius <= 0.55);
  });
  const groundAt = (x: number, z: number) => {
    const height = frame.groundHeightAt?.(x, z) ?? frame.position[1];
    return Number.isFinite(height) ? height : Number.NaN;
  };
  const startHeight = groundAt(startX, startZ);
  if (!Number.isFinite(startHeight)) return null;

  const angles = [0, 20, -20, 38, -38, 58, -58, 78, -78, 90, -90];
  const distances = [2.1, 1.9, 1.7, 1.5, 1.3, 1.1, 0.9];
  let best: (CrawlRoute & { score: number }) | null = null;

  for (const angleDegrees of angles) {
    const angle = angleDegrees * Math.PI / 180;
    const cosine = Math.cos(angle);
    const sine = Math.sin(angle);
    const directionX = awayX * cosine - awayZ * sine;
    const directionZ = awayX * sine + awayZ * cosine;
    const awayDot = directionX * awayX + directionZ * awayZ;

    // Un avance lateral o de alejamiento es válido; acercarse al OVNI no lo es.
    if (awayDot < -0.0001) continue;

    const bodyAlignment = directionX * bodyForwardX + directionZ * bodyForwardZ;
    for (const distance of distances) {
      let blocked = false;
      let minimumClearance = Infinity;
      let previousHeight = startHeight;
      let previousShipDistance = awayLength;
      const sampleCount = Math.max(1, Math.ceil(distance / CRAWL_STEP));

      for (let sample = 1; sample <= sampleCount; sample++) {
        const travelled = distance * sample / sampleCount;
        const x = startX + directionX * travelled;
        const z = startZ + directionZ * travelled;
        const height = groundAt(x, z);

        if (!Number.isFinite(height) ||
          Math.abs(height - previousHeight) > CRAWL_STEP * 0.58 + 0.025 ||
          Math.abs(height - startHeight) > 0.42) {
          blocked = true;
          break;
        }
        previousHeight = height;

        const shipDistance = Math.hypot(x - shipX, z - shipZ);
        if (shipDistance + 0.005 < previousShipDistance) {
          blocked = true;
          break;
        }
        previousShipDistance = shipDistance;

        for (const obstacle of obstacles) {
          const clearance = Math.hypot(x - obstacle.x, z - obstacle.z) -
            (Math.max(0, obstacle.radius) + CRAWL_BODY_RADIUS);
          minimumClearance = Math.min(minimumClearance, clearance);
          if (clearance < 0) {
            blocked = true;
            break;
          }
        }
        if (blocked) break;
      }

      if (blocked) continue;
      const safeClearance = Number.isFinite(minimumClearance) ? Math.min(4, minimumClearance) : 4;
      const score = awayDot * 4 + bodyAlignment * 0.7 + safeClearance * 0.12 + distance * 0.2;
      if (!best || score > best.score) {
        best = {
          directionX,
          directionZ,
          distance,
          yaw: Math.atan2(directionX, -directionZ),
          score,
        };
      }
    }
  }

  return best;
}


type OcclusionPoint = [number, number, number];

function createShipOcclusionGeometry() {
  const positions: number[] = [];
  const addTriangle = (a: OcclusionPoint, b: OcclusionPoint, c: OcclusionPoint) => {
    positions.push(...a, ...b, ...c);
  };
  const addQuad = (a: OcclusionPoint, b: OcclusionPoint, c: OcclusionPoint, d: OcclusionPoint) => {
    addTriangle(a, b, c);
    addTriangle(a, c, d);
  };
  const TAU = Math.PI * 2;
  const segments = 72;
  const doorCenter = Math.PI / 2;
  const doorHalfAngle = 0.275;
  const angleDistance = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
  const damageAt = (angle: number) => Math.exp(-Math.pow(angleDistance(angle, 0.64) / 0.235, 2));
  const upperProfile = [
    { r: 0.62, y: 3.82 }, { r: 1.48, y: 3.93 }, { r: 2.72, y: 3.42 },
    { r: 4.25, y: 2.76 }, { r: 5.72, y: 1.99 }, { r: 7.02, y: 1.34 },
  ];
  const topPoint = (radius: number, angle: number): OcclusionPoint => {
    let profileY = upperProfile[upperProfile.length - 1]!.y;
    for (let index = 0; index < upperProfile.length - 1; index++) {
      const from = upperProfile[index]!;
      const to = upperProfile[index + 1]!;
      if (radius <= to.r) {
        const t = Math.max(0, Math.min(1, (radius - from.r) / (to.r - from.r)));
        profileY = from.y + (to.y - from.y) * t;
        break;
      }
    }
    const damage = damageAt(angle) * Math.max(0, Math.min(1, (radius - 3.8) / 2.6));
    const warpedRadius = radius + damage * (0.24 + 0.14 * Math.sin(angle * 23));
    const y = profileY + 0.035 * Math.sin(angle * 7 + radius * 0.8)
      - damage * (0.40 + 0.28 * Math.sin(angle * 31));
    return [Math.cos(angle) * warpedRadius, y, Math.sin(angle) * warpedRadius];
  };

  for (let ring = 0; ring < upperProfile.length - 1; ring++) {
    const inner = upperProfile[ring]!;
    const outer = upperProfile[ring + 1]!;
    for (let step = 0; step < segments; step++) {
      const a0 = step / segments * TAU + 0.006;
      const a1 = (step + 1) / segments * TAU - 0.006;
      const mid = (a0 + a1) * 0.5;
      if (ring >= 4 && Math.abs(angleDistance(mid, doorCenter)) < doorHalfAngle) continue;
      addQuad(topPoint(inner.r, a0), topPoint(inner.r, a1), topPoint(outer.r, a1), topPoint(outer.r, a0));
    }
  }
  for (let step = 0; step < segments; step++) {
    const a0 = step / segments * TAU;
    const a1 = (step + 1) / segments * TAU;
    addTriangle([0, 3.78, 0], topPoint(0.62, a1), topPoint(0.62, a0));
  }

  const skirt = [
    { r: 7.02, y: 1.34 }, { r: 7.38, y: 1.04 }, { r: 7.58, y: 0.61 },
    { r: 7.47, y: 0.20 }, { r: 6.91, y: -0.12 },
  ];
  const skirtPoint = (level: number, angle: number): OcclusionPoint => {
    const profile = skirt[level]!;
    const damage = damageAt(angle);
    const radialDamage = damage * (level === 1 ? 0.38 : level === 2 ? 0.62 : level === 3 ? 0.30 : 0.12);
    const jagged = damage * (level === 1 ? 0.16 * Math.sin(angle * 47)
      : level === 2 ? 0.24 * Math.sin(angle * 53) : 0.10 * Math.sin(angle * 37));
    return [
      Math.cos(angle) * (profile.r + radialDamage + jagged),
      profile.y - damage * (level === 1 ? 0.23 : level === 2 ? 0.44 : level === 3 ? 0.14 : 0),
      Math.sin(angle) * (profile.r + radialDamage + jagged),
    ];
  };
  for (let level = 0; level < skirt.length - 1; level++) {
    for (let step = 0; step < segments; step++) {
      const a0 = step / segments * TAU;
      const a1 = (step + 1) / segments * TAU;
      const mid = (a0 + a1) * 0.5;
      if (Math.abs(angleDistance(mid, doorCenter)) < doorHalfAngle) continue;
      addQuad(skirtPoint(level, a0), skirtPoint(level, a1),
        skirtPoint(level + 1, a1), skirtPoint(level + 1, a0));
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

function createTreeOcclusionGeometry(
  trees: readonly InjuredAlienTree[],
  frame: InjuredAlienSceneFrame,
) {
  const positions: number[] = [];
  const addTriangle = (a: OcclusionPoint, b: OcclusionPoint, c: OcclusionPoint) => {
    positions.push(...a, ...b, ...c);
  };
  const addQuad = (a: OcclusionPoint, b: OcclusionPoint, c: OcclusionPoint, d: OcclusionPoint) => {
    addTriangle(a, b, c);
    addTriangle(a, c, d);
  };

  for (const tree of trees) {
    const height = Math.max(1, tree.height);
    const x = frame.origin[0] + tree.x;
    const z = frame.origin[1] + tree.z;
    const terrainY = frame.groundHeightAt?.(tree.x, tree.z) ?? frame.position[1];
    const baseY = terrainY - 0.182;
    const trunkRadius = height * 0.0375;
    const trunkHeight = height * 0.27;

    // El tronco replica la caja de corteza del bosque, con una sección prismática.
    for (let side = 0; side < 6; side++) {
      const a0 = side / 6 * Math.PI * 2;
      const a1 = (side + 1) / 6 * Math.PI * 2;
      const bottomA: OcclusionPoint = [x + Math.cos(a0) * trunkRadius, baseY, z + Math.sin(a0) * trunkRadius];
      const bottomB: OcclusionPoint = [x + Math.cos(a1) * trunkRadius, baseY, z + Math.sin(a1) * trunkRadius];
      const topA: OcclusionPoint = [bottomA[0], baseY + trunkHeight, bottomA[2]];
      const topB: OcclusionPoint = [bottomB[0], baseY + trunkHeight, bottomB[2]];
      addQuad(bottomA, bottomB, topB, topA);
    }

    // Las tres copas triangulares coinciden con las capas del pino que dibuja el escenario.
    for (let layer = 0; layer < 3; layer++) {
      const fraction = layer / 3;
      const coneBaseY = baseY + height * (0.22 + fraction * 0.58);
      const coneHeight = height * (0.48 - fraction * 0.12);
      const radius = height * (0.31 - fraction * 0.07);
      const sides = 5 + (layer % 2);
      const apex: OcclusionPoint = [x, coneBaseY + coneHeight, z];
      for (let side = 0; side < sides; side++) {
        const a0 = side / sides * Math.PI * 2;
        const a1 = (side + 1) / sides * Math.PI * 2;
        const p0: OcclusionPoint = [x + Math.cos(a0) * radius, coneBaseY, z + Math.sin(a0) * radius];
        const p1: OcclusionPoint = [x + Math.cos(a1) * radius, coneBaseY, z + Math.sin(a1) * radius];
        addTriangle(apex, p0, p1);
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

function disposeObject3D(root: any) {
  root?.traverse?.((object: any) => {
    object.geometry?.dispose?.();
    const materials = Array.isArray(object.material)
      ? object.material
      : object.material
        ? [object.material]
        : [];
    for (const material of materials) {
      for (const value of Object.values(material)) {
        if ((value as any)?.isTexture) (value as any).dispose?.();
      }
      material.dispose?.();
    }
  });
}

/**
 * Renderiza únicamente al Grey herido de la zona del impacto.
 * Usa una segunda capa transparente para conservar intacto el renderer WebGL
 * original y el modelo procedural que sigue usando el bosque.
 */
export function CampingInjuredAlienOverlay({ frameRef }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let renderer: any = null;
    try {
      const mobile = navigator.maxTouchPoints > 0 && window.matchMedia("(pointer: coarse)").matches;
      const pixelRatio = Math.min(mobile ? 1 : 1.25, window.devicePixelRatio || 1);
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: true,
        powerPreference: "low-power",
        preserveDrawingBuffer: false,
      });
      renderer.setPixelRatio(pixelRatio);
      renderer.setClearColor(0x000000, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.NoToneMapping;
      renderer.shadowMap.enabled = false;
      renderer.autoClear = false;
    } catch (error) {
      console.warn("No se pudo iniciar el render localizado del alienígena herido", error);
      return;
    }

    let active = true;
    let animationFrame = 0;
    let renderedVisibleFrame = false;
    let lastRenderedFrameId = -1;
    let renderWidth = 0;
    let renderHeight = 0;
    let alienRoot: any = null;
    let mixer: any = null;
    let activeAction: any = null;
    let animationState: CrawlState = "injuredIdle";
    let stateElapsed = 0;
    let sequenceStarted = false;
    let sequencePlaybackRate = 1;
    let weakCrawlDuration = 5.0333333333;
    let rootMotionDistance = 0;
    let externalCrawlDistance = 0;
    let crawlRoute: CrawlRoute | null = null;
    let crawlStartLocalX = 0;
    let crawlStartLocalZ = 0;
    let crawlStartYaw = 0;
    let crawlProgress = 0;
    let rootBone: any = null;
    let rootBoneRest: any = null;
    let contactShadow: any = null;
    let fitScale = 1;
    const actions = new Map<string, any>();

    const scene = new THREE.Scene();
    const occlusionScene = new THREE.Scene();
    const occlusionMaterial = new THREE.MeshBasicMaterial({
      color: 0x000000,
      colorWrite: false,
      depthWrite: true,
      depthTest: true,
      side: THREE.DoubleSide,
    });
    const shipOccluder = new THREE.Mesh(createShipOcclusionGeometry(), occlusionMaterial);
    shipOccluder.matrixAutoUpdate = false;
    occlusionScene.add(shipOccluder);
    let treeOccluder: any = null;
    let treeOccluderCount = -1;
    const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 520);
    camera.matrixAutoUpdate = false;
    camera.matrixWorldAutoUpdate = false;

    const ambientLight = new THREE.HemisphereLight(0xb7c8d4, 0x26201c, 1.55);
    const warmKeyLight = new THREE.DirectionalLight(0xffd0a0, 2.15);
    warmKeyLight.position.set(-5, 8, 4);
    const coolFillLight = new THREE.DirectionalLight(0x8eb8d5, 0.92);
    coolFillLight.position.set(4, 3, -5);
    scene.add(ambientLight, warmKeyLight, coolFillLight);

    const resize = () => {
      if (!renderer || !active) return;
      const bounds = canvas.getBoundingClientRect();
      const width = Math.max(1, Math.round(bounds.width));
      const height = Math.max(1, Math.round(bounds.height));
      if (width === renderWidth && height === renderHeight) return;
      renderWidth = width;
      renderHeight = height;
      renderer.setSize(width, height, false);
    };

    const resizeObserver = typeof ResizeObserver !== "undefined"
      ? new ResizeObserver(resize)
      : null;
    resizeObserver?.observe(canvas);
    window.addEventListener("resize", resize, { passive: true });
    resize();

    const startClip = (
      name: string,
      loop: number,
      repetitions: number,
      fadeSeconds: number,
      playbackRate = 1,
    ) => {
      const clip = gltfClipMap.get(name);
      if (!clip || !mixer) return null;
      const nextAction = mixer.clipAction(clip);
      nextAction.reset();
      nextAction.enabled = true;
      nextAction.paused = false;
      nextAction.setLoop(loop, repetitions);
      nextAction.timeScale = playbackRate;
      nextAction.clampWhenFinished = loop === THREE.LoopOnce;
      nextAction.setEffectiveTimeScale(playbackRate);
      nextAction.setEffectiveWeight(1);
      nextAction.play();
      if (activeAction && activeAction !== nextAction) {
        activeAction.crossFadeTo(nextAction, fadeSeconds, false);
      } else if (fadeSeconds > 0) {
        nextAction.fadeIn(fadeSeconds);
      }
      activeAction = nextAction;
      actions.set(name, nextAction);
      return nextAction;
    };

    const onAnimationFinished = (event: any) => {
      if (event.action === actions.get("Injured_Idle") && animationState === "injuredIdle") {
        animationState = "weakCrawl";
        stateElapsed = 0;
        startClip("Weak_Crawl", THREE.LoopOnce, 1, ANIMATION_CROSS_FADE_SECONDS, sequencePlaybackRate);
      } else if (event.action === actions.get("Weak_Crawl") && animationState === "weakCrawl") {
        // El desplazamiento ya alcanza el punto final antes de iniciar la agonía.
        crawlProgress = 1;
        animationState = "dying";
        stateElapsed = 0;
        startClip("Dying", THREE.LoopOnce, 1, ANIMATION_CROSS_FADE_SECONDS, sequencePlaybackRate);
      } else if (event.action === actions.get("Dying") && animationState === "dying") {
        animationState = "dead";
        stateElapsed = 0;
        startClip("Dead", THREE.LoopOnce, 1, ANIMATION_CROSS_FADE_SECONDS, sequencePlaybackRate);
      }
      // Dead es LoopOnce + clampWhenFinished: queda congelado en su última pose.
    };

    let gltfClipMap = new Map<string, any>();
    const loader = new GLTFLoader();
    loader.load(
      "/imagens/alien_injured_crawl.glb",
      (gltf: any) => {
        if (!active) {
          disposeObject3D(gltf.scene);
          return;
        }

        try {
          const content = gltf.scene;
          const requiredNames = ["Injured_Idle", "Weak_Crawl", "Dying", "Dead"];
          gltfClipMap = new Map<string, any>((gltf.animations ?? []).map((clip: any) => [clip.name, clip]));
          const missingClips = requiredNames.filter((name) => !gltfClipMap.has(name));
          if (missingClips.length > 0) {
            throw new Error(`Faltan clips requeridos en alien_injured_crawl.glb: ${missingClips.join(", ")}`);
          }

          const totalClipDuration = requiredNames.reduce((total, name) => {
            const duration = Number(gltfClipMap.get(name)?.duration);
            if (!Number.isFinite(duration) || duration <= 0) {
              throw new Error(`El clip ${name} no tiene una duración válida.`);
            }
            return total + duration;
          }, 0);
          sequencePlaybackRate = totalClipDuration / ALIEN_DEATH_SEQUENCE_SECONDS;

          mixer = new THREE.AnimationMixer(content);
          const idleClip = gltfClipMap.get("Injured_Idle");
          const crawlClip = gltfClipMap.get("Weak_Crawl");
          weakCrawlDuration = Number(crawlClip.duration) / sequencePlaybackRate;
          rootMotionDistance = getHorizontalRootMotion(crawlClip);
          externalCrawlDistance = rootMotionDistance > 0.12 ? 0 : 2.1;

          const idleAction = mixer.clipAction(idleClip);
          idleAction.reset();
          idleAction.enabled = true;
          idleAction.setLoop(THREE.LoopRepeat, Infinity);
          idleAction.timeScale = 1;
          idleAction.clampWhenFinished = false;
          idleAction.play();
          activeAction = idleAction;
          actions.set("Injured_Idle", idleAction);
          mixer.update(0.05);

          rootBone = content.getObjectByName("root") ?? null;
          rootBoneRest = rootBone?.position?.clone?.() ?? null;

          content.updateMatrixWorld(true);
          content.traverse((object: any) => {
            if (object.isSkinnedMesh) object.computeBoundingBox?.();
            if (object.isMesh) {
              object.frustumCulled = false;
              object.renderOrder = 1;
            }
          });

          const bounds = new THREE.Box3().setFromObject(content, true);
          if (bounds.isEmpty()) throw new Error("El GLB no contiene geometría visible.");

          const dimensions = bounds.getSize(new THREE.Vector3());
          const center = bounds.getCenter(new THREE.Vector3());
          const largestDimension = Math.max(dimensions.x, dimensions.y, dimensions.z);
          fitScale = Number.isFinite(largestDimension) && largestDimension > 0.001
            ? Math.min(1.25, Math.max(0.72, 1.92 / largestDimension))
            : 1;

          // El pivote queda centrado en la huella del cuerpo y apoyado en el suelo.
          content.position.x -= center.x;
          content.position.y -= bounds.min.y;
          content.position.z -= center.z;

          const fittedContent = new THREE.Group();
          fittedContent.scale.setScalar(fitScale);
          fittedContent.add(content);

          alienRoot = new THREE.Group();
          alienRoot.add(fittedContent);

          // Sombra de contacto independiente: la escena original conserva su iluminación.
          const shadowGeometry = new THREE.CircleGeometry(1, 48);
          shadowGeometry.rotateX(-Math.PI / 2);
          contactShadow = new THREE.Mesh(
            shadowGeometry,
            new THREE.MeshBasicMaterial({
              color: 0x030609,
              transparent: true,
              opacity: 0.34,
              depthWrite: false,
              side: THREE.DoubleSide,
            }),
          );
          contactShadow.scale.set(
            Math.max(0.52, Math.min(1.28, dimensions.x * fitScale * 0.62)),
            Math.max(0.42, Math.min(1.18, dimensions.z * fitScale * 0.62)),
            1,
          );
          contactShadow.position.y = 0.008;
          contactShadow.renderOrder = 0;
          alienRoot.add(contactShadow);
          scene.add(alienRoot);

          console.info(
            "Alien herido: clips verificados",
            requiredNames.map((name) => ({
              name,
              duration: Number(gltfClipMap.get(name).duration.toFixed(3)),
            })),
            {
              sequenceSeconds: ALIEN_DEATH_SEQUENCE_SECONDS,
              sequencePlaybackRate: Number(sequencePlaybackRate.toFixed(3)),
              weakCrawlRootMotionMeters: Number(rootMotionDistance.toFixed(3)),
              externalCrawlMeters: Number(externalCrawlDistance.toFixed(2)),
            },
          );

          mixer.addEventListener("finished", onAnimationFinished);
        } catch (error) {
          mixer?.stopAllAction?.();
          mixer = null;
          disposeObject3D(gltf.scene);
          console.warn("No se pudo preparar el modelo animado del alienígena herido", error);
        }
      },
      undefined,
      (error: unknown) => {
        if (active) console.warn("No se pudo cargar alien_injured_crawl.glb", error);
      },
    );

    const renderFrame = () => {
      if (!active) return;
      const frame = frameRef.current;

      if (!frame.visible || !alienRoot || !frame.projection || !frame.view) {
        if (renderedVisibleFrame) {
          renderer.clear(true, true, true);
          renderedVisibleFrame = false;
        }
        lastRenderedFrameId = frame.frameId;
      } else if (frame.frameId !== lastRenderedFrameId) {
        resize();
        const delta = frame.deltaSeconds > 0
          ? Math.min(0.05, Math.max(0, frame.deltaSeconds))
          : 0;

        camera.projectionMatrix.fromArray(frame.projection);
        camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
        camera.matrixWorldInverse.fromArray(frame.view);
        camera.matrixWorld.copy(camera.matrixWorldInverse).invert();
        camera.matrixWorld.decompose(camera.position, camera.quaternion, camera.scale);
        camera.matrixWorldNeedsUpdate = false;

        // Los bloqueadores invisibles comparten cámara y profundidad con el alien.
        // Así la nave y los pinos pueden tapar físicamente el modelo del overlay.
        const trees = frame.treeOccluders ?? [];
        if (trees.length > 0 && trees.length !== treeOccluderCount) {
          if (treeOccluder) {
            occlusionScene.remove(treeOccluder);
            treeOccluder.geometry?.dispose?.();
          }
          treeOccluder = new THREE.Mesh(createTreeOcclusionGeometry(trees, frame), occlusionMaterial);
          treeOccluderCount = trees.length;
          occlusionScene.add(treeOccluder);
        }
        const shipX = frame.shipPosition[0];
        const shipZ = frame.shipPosition[1];
        const shipY = (frame.groundHeightAt?.(shipX, shipZ) ?? frame.position[1]) - 0.002;
        const shipTransform = new THREE.Matrix4()
          .makeTranslation(frame.origin[0] + shipX, shipY, frame.origin[1] + shipZ)
          .multiply(new THREE.Matrix4().makeRotationY(frame.shipYaw ?? 0))
          .multiply(new THREE.Matrix4().makeRotationZ(0.075));
        shipOccluder.matrix.copy(shipTransform);
        shipOccluder.matrixWorldNeedsUpdate = true;
        shipOccluder.updateMatrixWorld(true);

        // La secuencia comienza cuando el jugador se acerca al alien, no al entrar en la escena.
        const approachDistance = Math.hypot(
          camera.position.x - frame.position[0],
          camera.position.z - frame.position[2],
        );

        if (!sequenceStarted && approachDistance <= ALIEN_APPROACH_TRIGGER_DISTANCE) {
          sequenceStarted = true;
          const localX = frame.position[0] - frame.origin[0];
          const localZ = frame.position[2] - frame.origin[1];
          crawlStartLocalX = localX;
          crawlStartLocalZ = localZ;
          crawlStartYaw = frame.yaw;
          crawlRoute = chooseCrawlRoute(frame, localX, localZ, frame.yaw);
          if (crawlRoute) {
            if (externalCrawlDistance <= 0) {
              crawlRoute = { ...crawlRoute, distance: 0 };
            } else {
              crawlRoute = { ...crawlRoute, distance: Math.min(crawlRoute.distance, externalCrawlDistance) };
            }
          } else {
            console.warn("El alien herido no encontró una ruta libre y segura para arrastrarse.");
            crawlRoute = {
              directionX: Math.sin(frame.yaw),
              directionZ: -Math.cos(frame.yaw),
              distance: 0,
              yaw: frame.yaw,
            };
          }

          animationState = "injuredIdle";
          stateElapsed = 0;
          crawlProgress = 0;
          startClip("Injured_Idle", THREE.LoopOnce, 1, ANIMATION_CROSS_FADE_SECONDS, sequencePlaybackRate);
        } else if (sequenceStarted && delta > 0 && animationState === "weakCrawl") {
          stateElapsed += delta;
          crawlProgress = clamp01(stateElapsed / weakCrawlDuration);
        }

        if (mixer && delta > 0) mixer.update(delta);

        const localProgress = smooth01(crawlProgress);
        const directionX = crawlRoute?.directionX ?? 0;
        const directionZ = crawlRoute?.directionZ ?? 0;
        const localX = crawlStartLocalX + directionX * (crawlRoute?.distance ?? 0) * localProgress;
        const localZ = crawlStartLocalZ + directionZ * (crawlRoute?.distance ?? 0) * localProgress;
        const originX = frame.origin[0];
        const originZ = frame.origin[1];
        const worldX = sequenceStarted ? originX + localX : frame.position[0];
        const worldZ = sequenceStarted ? originZ + localZ : frame.position[2];
        const groundY = frame.groundHeightAt?.(localX, localZ) ?? frame.position[1];
        const modelYaw = animationState === "injuredIdle"
          ? frame.yaw
          : crawlRoute?.yaw ?? frame.yaw;
        const yawBlend = animationState === "weakCrawl"
          ? smooth01(stateElapsed / 0.75)
          : 1;
        const finalYaw = animationState === "injuredIdle"
          ? frame.yaw
          : lerpAngle(crawlStartYaw, modelYaw, yawBlend);

        // El root del GLB cambia de altura y posición durante los clips. Se compensa
        // ese desplazamiento local en el grupo exterior para conservar el apoyo del cuerpo.
        let rootOffsetX = 0;
        let rootOffsetY = 0;
        let rootOffsetZ = 0;
        let rootLocalOffsetX = 0;
        let rootLocalOffsetZ = 0;
        if (rootBone?.position && rootBoneRest) {
          const dx = (rootBone.position.x - rootBoneRest.x) * fitScale;
          const dy = (rootBone.position.y - rootBoneRest.y) * fitScale;
          const dz = (rootBone.position.z - rootBoneRest.z) * fitScale;
          const cosine = Math.cos(finalYaw);
          const sine = Math.sin(finalYaw);
          rootLocalOffsetX = dx;
          rootLocalOffsetZ = dz;
          rootOffsetX = dx * cosine + dz * sine;
          rootOffsetZ = -dx * sine + dz * cosine;
          rootOffsetY = dy;
        }

        alienRoot.position.set(worldX - rootOffsetX, groundY - rootOffsetY, worldZ - rootOffsetZ);
        // La sombra compensa el mismo root local para seguir pegada al terreno.
        if (contactShadow) {
          contactShadow.position.set(rootLocalOffsetX, rootOffsetY + 0.008, rootLocalOffsetZ);
        }
        alienRoot.rotation.y = finalYaw;
        alienRoot.updateMatrixWorld(true);
        renderer.clear(true, true, true);
        renderer.render(occlusionScene, camera);
        renderer.render(scene, camera);
        renderedVisibleFrame = true;
        lastRenderedFrameId = frame.frameId;
      }

      animationFrame = window.requestAnimationFrame(renderFrame);
    };

    animationFrame = window.requestAnimationFrame(renderFrame);

    return () => {
      active = false;
      window.cancelAnimationFrame(animationFrame);
      resizeObserver?.disconnect();
      window.removeEventListener("resize", resize);
      window.cancelAnimationFrame(animationFrame);
      mixer?.removeEventListener?.("finished", onAnimationFinished);
      mixer?.stopAllAction?.();
      if (alienRoot) {
        scene.remove(alienRoot);
        disposeObject3D(alienRoot);
      }
      occlusionScene.remove(shipOccluder);
      shipOccluder.geometry?.dispose?.();
      if (treeOccluder) {
        occlusionScene.remove(treeOccluder);
        treeOccluder.geometry?.dispose?.();
      }
      occlusionMaterial.dispose();
      renderer?.dispose?.();
    };
  }, [frameRef]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
      style={{ zIndex: 1 }}
    />
  );
}
