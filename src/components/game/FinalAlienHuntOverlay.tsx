import { useEffect, useRef } from "react";
// @ts-ignore -- Three.js is already used by the isolated alien cinematic renderer.
import * as THREE from "three";
// @ts-ignore -- GLTFLoader is available through the installed Three.js addons.
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
// @ts-ignore -- SkeletonUtils is required to give each skinned clone its own skeleton.
import { clone as cloneSkeleton } from "three/addons/utils/SkeletonUtils.js";
import { FINAL_ALIEN_VISUAL_SCALE, type FinalAlienBehavior, type FinalAlienState, type FinalAlienVec3 } from "./final-alien-hunt";

export type FinalAlienHuntActorFrame = {
  id: number;
  x: number;
  z: number;
  yaw: number;
  behavior: FinalAlienBehavior;
  state: FinalAlienState;
  stateStartedAt: number;
  walkPlaybackRate: number;
  hitAt: number;
  hitDirection: FinalAlienVec3;
  dyingAt: number;
  hoverY: number;
};

export type FinalAlienHuntTree = { x: number; z: number; height: number };

export type FinalAlienHuntSceneFrame = {
  visible: boolean;
  enemies: readonly FinalAlienHuntActorFrame[];
  projection: Float32Array | null;
  view: Float32Array | null;
  deltaSeconds: number;
  frameId: number;
  origin: [number, number];
  treeOccluders: readonly FinalAlienHuntTree[];
  groundHeightAt: ((localX: number, localZ: number) => number) | null;
};

type Props = {
  preload: boolean;
  frameRef: { current: FinalAlienHuntSceneFrame };
};

type ActorRuntime = {
  root: any;
  model: any;
  mixer: any;
  activeAction: any;
  currentClip: string;
  contactShadow: any;
  powerLight: any;
};

type Point3 = [number, number, number];

const ALIEN_MODEL_URL = "/imagens/alien_jumpscare3.glb?v=edbfd57058b199fd887acfbb815773348ae3be0e";
const ALIEN_REFERENCE_SCALE = FINAL_ALIEN_VISUAL_SCALE;
const ANIMATION_FADE_SECONDS = 0.16;
const REQUIRED_CLIPS = ["Alien_Idle", "Alien_Walk", "Alien_Attack", "Alien_Grab", "Alien_HitByBullet"];

function createTreeOcclusionGeometry(
  trees: readonly FinalAlienHuntTree[],
  frame: FinalAlienHuntSceneFrame,
) {
  const positions: number[] = [];
  const addTriangle = (a: Point3, b: Point3, c: Point3) => positions.push(...a, ...b, ...c);
  const addQuad = (a: Point3, b: Point3, c: Point3, d: Point3) => {
    addTriangle(a, b, c);
    addTriangle(a, c, d);
  };

  for (const tree of trees) {
    const height = Math.max(1, tree.height);
    const x = frame.origin[0] + tree.x;
    const z = frame.origin[1] + tree.z;
    const baseY = (frame.groundHeightAt?.(tree.x, tree.z) ?? 0) - 0.182;
    const trunkRadius = height * 0.0375;
    const trunkHeight = height * 0.27;

    for (let side = 0; side < 6; side++) {
      const a0 = side / 6 * Math.PI * 2;
      const a1 = (side + 1) / 6 * Math.PI * 2;
      const bottomA: Point3 = [x + Math.cos(a0) * trunkRadius, baseY, z + Math.sin(a0) * trunkRadius];
      const bottomB: Point3 = [x + Math.cos(a1) * trunkRadius, baseY, z + Math.sin(a1) * trunkRadius];
      addQuad(bottomA, bottomB, [bottomB[0], baseY + trunkHeight, bottomB[2]], [bottomA[0], baseY + trunkHeight, bottomA[2]]);
    }

    for (let layer = 0; layer < 3; layer++) {
      const fraction = layer / 3;
      const coneBaseY = baseY + height * (0.22 + fraction * 0.58);
      const coneHeight = height * (0.48 - fraction * 0.12);
      const radius = height * (0.31 - fraction * 0.07);
      const sides = 5 + (layer % 2);
      const apex: Point3 = [x, coneBaseY + coneHeight, z];
      for (let side = 0; side < sides; side++) {
        const a0 = side / sides * Math.PI * 2;
        const a1 = (side + 1) / sides * Math.PI * 2;
        addTriangle(apex,
          [x + Math.cos(a0) * radius, coneBaseY, z + Math.sin(a0) * radius],
          [x + Math.cos(a1) * radius, coneBaseY, z + Math.sin(a1) * radius]);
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
    const materials = Array.isArray(object.material) ? object.material : object.material ? [object.material] : [];
    for (const material of materials) {
      for (const value of Object.values(material)) {
        if ((value as any)?.isTexture) (value as any).dispose?.();
      }
      material.dispose?.();
    }
  });
}

function getDesiredClip(enemy: FinalAlienHuntActorFrame) {
  if (enemy.state === "dying" || enemy.state === "dead" || enemy.state === "hit") return "Alien_HitByBullet";
  if (enemy.state === "attack") return enemy.behavior === "final-boss" ? "Alien_Grab" : "Alien_Attack";
  if (enemy.state === "telegraph") return "Alien_Attack";
  if (enemy.state === "approach" || enemy.state === "chase") return "Alien_Walk";
  return "Alien_Idle";
}

export function FinalAlienHuntOverlay({ preload, frameRef }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!preload) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    let renderer: any = null;
    try {
      const mobile = navigator.maxTouchPoints > 0 && window.matchMedia("(pointer: coarse)").matches;
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: true,
        powerPreference: "low-power",
        preserveDrawingBuffer: false,
      });
      renderer.setPixelRatio(Math.min(mobile ? 1 : 1.25, window.devicePixelRatio || 1));
      renderer.setClearColor(0x000000, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.NoToneMapping;
      renderer.shadowMap.enabled = false;
      renderer.autoClear = false;
    } catch (error) {
      console.warn("No se pudo iniciar el render de los alienígenas del objetivo final", error);
      return;
    }

    let active = true;
    let animationFrame = 0;
    let renderedVisibleFrame = false;
    let lastRenderedFrameId = -1;
    let renderWidth = 0;
    let renderHeight = 0;
    let template: any = null;
    let clipMap = new Map<string, any>();
    let treeOccluder: any = null;
    let treeOccluderCount = -1;
    const actors = new Map<number, ActorRuntime>();
    const scene = new THREE.Scene();
    const occlusionScene = new THREE.Scene();
    const occlusionMaterial = new THREE.MeshBasicMaterial({
      color: 0x000000,
      colorWrite: false,
      depthWrite: true,
      depthTest: true,
      side: THREE.DoubleSide,
    });
    const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 520);
    camera.matrixAutoUpdate = false;
    camera.matrixWorldAutoUpdate = false;

    const ambientLight = new THREE.HemisphereLight(0xc5d5df, 0x25201e, 1.7);
    const keyLight = new THREE.DirectionalLight(0xf0f4f5, 2.05);
    keyLight.position.set(-5, 8, 4);
    const fillLight = new THREE.DirectionalLight(0x91b4c8, 0.82);
    fillLight.position.set(4, 3, -5);
    scene.add(ambientLight, keyLight, fillLight);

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

    const createActor = (id: number): ActorRuntime | null => {
      if (!template) return null;
      const model = cloneSkeleton(template);
      model.traverse((object: any) => {
        if (object.isMesh) {
          object.frustumCulled = false;
          object.castShadow = false;
          object.receiveShadow = false;
        }
      });
      model.scale.setScalar(ALIEN_REFERENCE_SCALE);

      const root = new THREE.Group();
      root.add(model);

      const shadowMaterial = new THREE.MeshBasicMaterial({
        color: 0x020406,
        transparent: true,
        opacity: 0.32,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const contactShadow = new THREE.Mesh(new THREE.CircleGeometry(0.68, 36), shadowMaterial);
      contactShadow.rotation.x = -Math.PI / 2;
      contactShadow.position.y = 0.008;
      root.add(contactShadow);

      const powerLight = new THREE.PointLight(0x5cff91, 0, 8.5, 1.8);
      powerLight.position.set(0, 2.55, 0.28);
      root.add(powerLight);

      scene.add(root);
      return {
        root,
        model,
        mixer: new THREE.AnimationMixer(model),
        activeAction: null,
        currentClip: "",
        contactShadow,
        powerLight,
      };
    };

    const setActorClip = (actor: ActorRuntime, name: string) => {
      if (actor.currentClip === name) return;
      const clip = clipMap.get(name);
      if (!clip) return;
      const nextAction = actor.mixer.clipAction(clip);
      const once = name === "Alien_HitByBullet";
      nextAction.reset();
      nextAction.enabled = true;
      nextAction.paused = false;
      nextAction.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
      nextAction.clampWhenFinished = once;
      nextAction.setEffectiveTimeScale(1);
      nextAction.setEffectiveWeight(1);
      nextAction.play();
      if (actor.activeAction && actor.activeAction !== nextAction) {
        actor.activeAction.crossFadeTo(nextAction, ANIMATION_FADE_SECONDS, false);
      } else {
        nextAction.fadeIn(ANIMATION_FADE_SECONDS);
      }
      actor.activeAction = nextAction;
      actor.currentClip = name;
    };

    const loader = new GLTFLoader();
    loader.load(
      ALIEN_MODEL_URL,
      (gltf: any) => {
        if (!active) {
          disposeObject3D(gltf.scene);
          return;
        }
        try {
          const availableClips = new Map<string, any>((gltf.animations ?? []).map((clip: any) => [clip.name, clip]));
          const missing = REQUIRED_CLIPS.filter((name) => !availableClips.has(name));
          if (missing.length) throw new Error("Faltan clips del alienígena original: " + missing.join(", "));
          template = gltf.scene;
          clipMap = availableClips;
          for (const object of actors.values()) {
            object.mixer.stopAllAction();
            scene.remove(object.root);
          }
          actors.clear();
          console.info("Objetivo final: reutilizando alien_jumpscare3.glb y sus animaciones originales.", {
            model: ALIEN_MODEL_URL,
            clips: REQUIRED_CLIPS,
          });
        } catch (error) {
          disposeObject3D(gltf.scene);
          console.warn("El modelo original del encuentro de la cruz no pudo prepararse para el objetivo final.", error);
        }
      },
      undefined,
      (error: unknown) => {
        if (active) console.warn("No se pudo cargar alien_jumpscare3.glb para el objetivo final.", error);
      },
    );

    const renderFrame = () => {
      if (!active || !renderer) return;
      const frame = frameRef.current;

      if (!frame.visible || !template || !frame.projection || !frame.view) {
        if (renderedVisibleFrame) {
          renderer.clear(true, true, true);
          renderedVisibleFrame = false;
        }
        lastRenderedFrameId = frame.frameId;
      } else if (frame.frameId !== lastRenderedFrameId) {
        resize();
        const delta = Math.min(0.05, Math.max(0, frame.deltaSeconds || 0));
        camera.projectionMatrix.fromArray(frame.projection);
        camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
        camera.matrixWorldInverse.fromArray(frame.view);
        camera.matrixWorld.copy(camera.matrixWorldInverse).invert();
        camera.matrixWorld.decompose(camera.position, camera.quaternion, camera.scale);
        camera.matrixWorldNeedsUpdate = false;

        const trees = frame.treeOccluders ?? [];
        if (trees.length && trees.length !== treeOccluderCount) {
          if (treeOccluder) {
            occlusionScene.remove(treeOccluder);
            treeOccluder.geometry?.dispose?.();
          }
          treeOccluder = new THREE.Mesh(createTreeOcclusionGeometry(trees, frame), occlusionMaterial);
          treeOccluderCount = trees.length;
          occlusionScene.add(treeOccluder);
        } else if (!trees.length && treeOccluder) {
          occlusionScene.remove(treeOccluder);
          treeOccluder.geometry?.dispose?.();
          treeOccluder = null;
          treeOccluderCount = 0;
        }

        const presentIds = new Set<number>();
        const now = performance.now();
        for (const enemy of frame.enemies) {
          presentIds.add(enemy.id);
          let actor = actors.get(enemy.id);
          if (!actor) {
            actor = createActor(enemy.id) ?? undefined;
            if (!actor) continue;
            actors.set(enemy.id, actor);
            setActorClip(actor, "Alien_Idle");
          }

          const desiredClip = getDesiredClip(enemy);
          setActorClip(actor, desiredClip);
          if(actor.activeAction){
            actor.activeAction.setEffectiveTimeScale(desiredClip==="Alien_Walk"?
              Math.max(.82,Math.min(2.05,enemy.walkPlaybackRate)):1);
          }
          actor.mixer.update(delta);

          const localGroundY = frame.groundHeightAt?.(enemy.x, enemy.z) ?? 0;
          const worldX = frame.origin[0] + enemy.x;
          const worldZ = frame.origin[1] + enemy.z;
          const isDead = enemy.state === "dying" || enemy.state === "dead";
          const isReaction = enemy.state === "hit" || isDead;
          const hitDirection = enemy.hitDirection;
          const hitLength = Math.hypot(hitDirection[0], hitDirection[2]);
          const impactYaw = hitLength > 0.08
            ? Math.atan2(-hitDirection[0], -hitDirection[2])
            : enemy.yaw;
          const yaw = isReaction ? impactYaw : enemy.yaw;
          const impactAge = enemy.dyingAt > 0
            ? Math.max(0, now - enemy.dyingAt)
            : enemy.hitAt > 0 ? Math.max(0, now - enemy.hitAt) : 1000;
          const recoil = impactAge < 600 ? Math.exp(-impactAge / 115) * 0.17 : 0;
          const impulseX = hitLength > 0.08 ? hitDirection[0] / hitLength * recoil : 0;
          const impulseZ = hitLength > 0.08 ? hitDirection[2] / hitLength * recoil : 0;

          actor.root.position.set(worldX + impulseX, localGroundY + enemy.hoverY, worldZ + impulseZ);
          actor.contactShadow.position.y = 0.008 - enemy.hoverY;
          actor.root.rotation.set(0, yaw, 0);
          actor.root.scale.setScalar(1);
          actor.contactShadow.material.opacity = isDead ? 0.28 : 0.32 * (1 - Math.min(0.82, enemy.hoverY * 0.13));
          actor.contactShadow.scale.setScalar(1 + Math.min(0.45, enemy.hoverY * 0.08));
          const powerEnvelope = enemy.behavior === "hover-laser" && (enemy.state === "telegraph" || enemy.state === "attack")
            ? (enemy.state === "attack" ? 1 : Math.min(1, Math.max(0, (now - enemy.stateStartedAt) / 900)))
            : 0;
          actor.powerLight.intensity = powerEnvelope * 6.5;
          actor.root.updateMatrixWorld(true);
        }

        for (const [id, actor] of actors) {
          if (presentIds.has(id)) continue;
          actor.mixer.stopAllAction();
          scene.remove(actor.root);
          actors.delete(id);
        }

        renderer.clear(true, true, true);
        renderer.render(occlusionScene, camera);
        renderer.render(scene, camera);
        renderedVisibleFrame = true;
        lastRenderedFrameId = frame.frameId;
      }

      animationFrame = window.requestAnimationFrame(renderFrame);
    };

    const initialize = async () => {
      try {
        await new Promise<void>((resolve) => {
          const onFirstFrame = () => resolve();
          animationFrame = window.requestAnimationFrame(onFirstFrame);
        });
        if (active) animationFrame = window.requestAnimationFrame(renderFrame);
      } catch (error) {
        console.warn("No se pudo iniciar el render de los alienígenas del objetivo final.", error);
      }
    };

    void initialize();
    window.addEventListener("resize", resize);
    const resizeObserver = typeof ResizeObserver !== "undefined" ? new ResizeObserver(resize) : null;
    resizeObserver?.observe(canvas);

    return () => {
      active = false;
      window.cancelAnimationFrame(animationFrame);
      resizeObserver?.disconnect();
      window.removeEventListener("resize", resize);
      for (const actor of actors.values()) {
        actor.mixer.stopAllAction();
        scene.remove(actor.root);
      }
      actors.clear();
      if (treeOccluder) {
        occlusionScene.remove(treeOccluder);
        treeOccluder.geometry?.dispose?.();
      }
      occlusionMaterial.dispose();
      if (template) disposeObject3D(template);
      renderer?.dispose?.();
      renderer = null;
    };
  }, [preload, frameRef]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
      style={{ display: "block", width: "100%", height: "100%" }}
    />
  );
}
