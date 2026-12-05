import { useEffect, useRef } from "react";

type ModelReadyRef = { current: boolean };

export type AlienShotSequenceState = {
  active: boolean;
  id: number;
  phase: "walk" | "hit" | "done";
  position: [number, number, number];
  yaw: number;
  scale: number;
  shotAt: number;
  bulletFrom: [number, number, number];
  bulletTo: [number, number, number];
};

export type AlienShotCameraState = {
  eye: [number, number, number];
  target: [number, number, number];
  up: [number, number, number];
  fov: number;
  aspect: number;
};

type AlienJumpscareOverlayProps = {
  preload: boolean;
  startAt: number;
  modelReadyRef: ModelReadyRef;
  shotSequenceRef: { current: AlienShotSequenceState };
  cameraStateRef: { current: AlienShotCameraState | null };
};

const SEQUENCE_NAMES = ["Alien_Attack", "Alien_Grab", "Alien_Idle"];

const smoothStep = (from: number, to: number, value: number) => {
  const amount = Math.max(0, Math.min(1, (value - from) / (to - from)));
  return amount * amount * (3 - 2 * amount);
};

export function AlienJumpscareOverlay({
  preload,
  startAt,
  modelReadyRef,
  shotSequenceRef,
  cameraStateRef,
}: AlienJumpscareOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const startAtRef = useRef(startAt);
  startAtRef.current = startAt;

  useEffect(() => {
    if (!preload) return;

    const canvas = canvasRef.current;
    if (!canvas) return;

    let disposed = false;
    let frameId = 0;
    let renderer: any = null;
    let scene: any = null;
    let camera: any = null;
    let mixer: any = null;
    let environmentTarget: any = null;
    let environmentTexture: any = null;
    let gltfScene: any = null;
    let resizeObserver: ResizeObserver | null = null;
    let activeAction: any = null;
    let activeActionName = "";
    let lastStartAt = 0;
    let lastShotSequenceId = -1;
    let lastShotSequencePhase = "";
    let shotTrail: any = null;
    let shotTrailMaterial: any = null;
    let shotProjectile: any = null;
    let shotProjectileMaterial: any = null;
    let shotProjectileLight: any = null;
    let lastFrameAt = performance.now();
    let timeline: Array<{ name: string; start: number; playDuration: number; clipDuration: number; end: number }> = [];

    modelReadyRef.current = false;

    const disposeScene = () => {
      if (mixer) mixer.stopAllAction();
      if (gltfScene) {
        gltfScene.traverse((object: any) => {
          if (object.geometry?.dispose) object.geometry.dispose();
          const materials = Array.isArray(object.material)
            ? object.material
            : object.material
              ? [object.material]
              : [];
          for (const material of materials) {
            for (const key of ["map", "normalMap", "roughnessMap", "metalnessMap", "aoMap", "emissiveMap"]) {
              material[key]?.dispose?.();
            }
            material.dispose?.();
          }
        });
      }
      environmentTarget?.dispose?.();
      environmentTexture?.dispose?.();
      shotTrail?.geometry?.dispose?.();
      shotTrailMaterial?.dispose?.();
      shotProjectile?.geometry?.dispose?.();
      shotProjectileMaterial?.dispose?.();
      renderer?.dispose?.();
      renderer = null;
    };

    const resize = () => {
      if (!renderer || !camera) return;
      const bounds = canvas.getBoundingClientRect();
      const width = Math.max(1, Math.round(bounds.width));
      const height = Math.max(1, Math.round(bounds.height));
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    };

    const renderFrame = () => {
      if (disposed || !renderer || !scene || !camera || !mixer) return;

      const now = performance.now();
      const delta = Math.min(0.05, Math.max(0, (now - lastFrameAt) / 1000));
      lastFrameAt = now;
      const currentStartAt = startAtRef.current;
      const shotState = shotSequenceRef.current;

      if (shotState.active) {
        if (shotState.id !== lastShotSequenceId) {
          mixer.stopAllAction();
          activeAction = null;
          activeActionName = "";
          lastShotSequenceId = shotState.id;
          lastShotSequencePhase = "";
          if (gltfScene) {
            gltfScene.position.set(0, 0, 0);
            gltfScene.rotation.set(0, 0, 0);
            gltfScene.scale.setScalar(1);
          }
        }

        if (lastShotSequencePhase !== shotState.phase && shotState.phase !== "done") {
          mixer.stopAllAction();
          const clipName = shotState.phase === "walk" ? "Alien_Walk" : "Alien_HitByBullet";
          activeAction = mixer.clipAction(gltfScene.animationsByName.get(clipName));
          activeAction.reset();
          activeAction.enabled = true;
          activeAction.clampWhenFinished = true;
          activeAction.setLoop(shotState.phase === "walk" ? 2201 : 2200, shotState.phase === "walk" ? Infinity : 1);
          activeAction.play();
          activeActionName = clipName;
          lastShotSequencePhase = shotState.phase;
        }

        if (gltfScene) {
          gltfScene.visible = true;
          gltfScene.position.set(shotState.position[0], shotState.position[1], shotState.position[2]);
          gltfScene.rotation.set(0, shotState.yaw, 0);
          gltfScene.scale.setScalar(shotState.scale);
        }

        const cameraState = cameraStateRef.current;
        if (cameraState) {
          camera.position.set(cameraState.eye[0], cameraState.eye[1], cameraState.eye[2]);
          camera.up.set(cameraState.up[0], cameraState.up[1], cameraState.up[2]);
          camera.fov = cameraState.fov;
          camera.aspect = cameraState.aspect;
          camera.near = 0.1;
          camera.far = 520;
          camera.updateProjectionMatrix();
          camera.lookAt(cameraState.target[0], cameraState.target[1], cameraState.target[2]);
        }

        mixer.update(delta);

        const shotAge = shotState.shotAt > 0 ? now - shotState.shotAt : -1;
        if (shotAge >= 0 && shotAge < 270 && shotTrail && shotTrailMaterial && shotProjectile && shotProjectileMaterial && shotProjectileLight) {
          const progress = Math.max(0, Math.min(1, shotAge / 185));
          const from = shotState.bulletFrom;
          const to = shotState.bulletTo;
          const px = from[0] + (to[0] - from[0]) * progress;
          const py = from[1] + (to[1] - from[1]) * progress;
          const pz = from[2] + (to[2] - from[2]) * progress;
          const position = shotTrail.geometry.getAttribute("position");
          position.setXYZ(0, from[0], from[1], from[2]);
          position.setXYZ(1, px, py, pz);
          position.needsUpdate = true;
          shotTrail.geometry.computeBoundingSphere();
          shotTrail.visible = true;
          shotTrailMaterial.opacity = 1 - smoothStep(120, 270, shotAge);
          shotProjectile.position.set(px, py, pz);
          shotProjectile.visible = shotAge < 205;
          shotProjectileMaterial.opacity = 1 - smoothStep(130, 205, shotAge);
          shotProjectileLight.position.set(px, py, pz);
          shotProjectileLight.intensity = 7 * (1 - progress);
        } else {
          if (shotTrail) shotTrail.visible = false;
          if (shotProjectile) shotProjectile.visible = false;
          if (shotProjectileLight) shotProjectileLight.intensity = 0;
        }
      } else {
        if (lastShotSequenceId !== -1) {
          lastShotSequenceId = -1;
          lastShotSequencePhase = "";
          if (gltfScene) {
            gltfScene.position.set(0, 0, 0);
            gltfScene.rotation.set(0, 0, 0);
            gltfScene.scale.setScalar(1);
          }
        }

      if (currentStartAt > 0) {
        if (currentStartAt !== lastStartAt) {
          mixer.stopAllAction();
          activeAction = null;
          activeActionName = "";
          lastStartAt = currentStartAt;
        }

        const elapsed = Math.max(0, (now - currentStartAt) / 1000);
        const currentEntry =
          timeline.find((entry) => elapsed < entry.end) ?? timeline[timeline.length - 1];

        if (currentEntry) {
          if (activeActionName !== currentEntry.name) {
            mixer.stopAllAction();
            activeAction = mixer.clipAction(gltfScene.animationsByName.get(currentEntry.name));
            activeAction.reset();
            activeAction.enabled = true;
            activeAction.clampWhenFinished = true;
            activeAction.setLoop(2200, 1);
            activeAction.play();
            activeActionName = currentEntry.name;
          }

          if (activeAction) {
            const localTime = Math.max(0, elapsed - currentEntry.start);
            const clipProgress = Math.min(1, localTime / currentEntry.playDuration);
            activeAction.time = Math.min(currentEntry.clipDuration - 0.001, clipProgress * currentEntry.clipDuration);
            mixer.update(0);
          }
        }

        const shakeEnvelope =
          smoothStep(1.55, 1.92, elapsed) * (1 - smoothStep(3.75, 3.97, elapsed));
        camera.position.set(
          Math.sin(now * 0.047) * 0.038 * shakeEnvelope,
          1.62 + Math.sin(now * 0.059) * 0.026 * shakeEnvelope,
          3.77,
        );
        camera.lookAt(0, 1.6, 2.35);
      } else {
        mixer.update(delta);
        camera.position.set(0, 1.62, 3.77);
        camera.lookAt(0, 1.6, 2.35);
      }

      }

      renderer.render(scene, camera);
      frameId = window.requestAnimationFrame(renderFrame);
    };

    const initialize = async () => {
      try {
        const threeSpecifier: string = "three";
        const loaderSpecifier: string = "three/addons/loaders/GLTFLoader.js";
        const [THREE, loaderModule] = await Promise.all([
          import(/* @vite-ignore */ threeSpecifier),
          import(/* @vite-ignore */ loaderSpecifier),
        ]);

        if (disposed) return;

        renderer = new THREE.WebGLRenderer({
          canvas,
          alpha: true,
          antialias: false,
          powerPreference: "high-performance",
          premultipliedAlpha: false,
        });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
        renderer.setClearColor(0x000000, 0);
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 0.98;

        scene = new THREE.Scene();
        camera = new THREE.PerspectiveCamera(42, 1, 0.04, 60);
        camera.position.set(0, 1.62, 3.77);
        camera.lookAt(0, 1.6, 2.35);

        const hemisphere = new THREE.HemisphereLight(0xbcd9f0, 0x0a0d10, 0.7);
        scene.add(hemisphere);

        const keyLight = new THREE.DirectionalLight(0xfff4ea, 2.1);
        keyLight.position.set(2.8, 4.4, 4.2);
        scene.add(keyLight);

        const fillLight = new THREE.DirectionalLight(0x9cc6ff, 0.7);
        fillLight.position.set(-3.5, 2, 2.2);
        scene.add(fillLight);

        const rimLight = new THREE.DirectionalLight(0x7fd4ff, 1.45);
        rimLight.position.set(-0.6, 3, -4);
        scene.add(rimLight);

        const faceLight = new THREE.PointLight(0xffffff, 1.0, 8, 2);
        faceLight.position.set(0, 1.75, 2.9);
        scene.add(faceLight);

        const environmentCanvas = document.createElement("canvas");
        environmentCanvas.width = 256;
        environmentCanvas.height = 128;
        const context = environmentCanvas.getContext("2d");
        if (context) {
          const gradient = context.createLinearGradient(0, 0, 0, 128);
          gradient.addColorStop(0, "#4f7895");
          gradient.addColorStop(0.36, "#1c2b36");
          gradient.addColorStop(0.7, "#0c141a");
          gradient.addColorStop(1, "#05080b");
          context.fillStyle = gradient;
          context.fillRect(0, 0, 256, 128);
          const glow = context.createRadialGradient(76, 35, 2, 76, 35, 66);
          glow.addColorStop(0, "rgba(220,240,255,0.92)");
          glow.addColorStop(1, "rgba(220,240,255,0)");
          context.fillStyle = glow;
          context.fillRect(0, 0, 256, 128);
        }

        environmentTexture = new THREE.CanvasTexture(environmentCanvas);
        environmentTexture.mapping = THREE.EquirectangularReflectionMapping;
        environmentTexture.colorSpace = THREE.SRGBColorSpace;
        const pmrem = new THREE.PMREMGenerator(renderer);
        environmentTarget = pmrem.fromEquirectangular(environmentTexture);
        scene.environment = environmentTarget.texture;
        scene.environmentIntensity = 0.42;
        pmrem.dispose();

        const loader = new loaderModule.GLTFLoader();
        const gltf = await loader.loadAsync("/imagens/alien_jumpscare3.glb");
        if (disposed) {
          gltf.scene.traverse((object: any) => {
            object.geometry?.dispose?.();
            const materials = Array.isArray(object.material)
              ? object.material
              : object.material
                ? [object.material]
                : [];
            for (const material of materials) material.dispose?.();
          });
          return;
        }

        const clipsByName = new Map<string, any>(
          gltf.animations.map((clip: any) => [clip.name, clip]),
        );
        const missing = [...SEQUENCE_NAMES, "Alien_Walk", "Alien_HitByBullet"].filter((name) => !clipsByName.has(name));
        if (missing.length > 0) {
          throw new Error("Faltan animaciones del GLB: " + missing.join(", "));
        }

        gltfScene = gltf.scene;
        (gltfScene as any).animationsByName = clipsByName;
        gltfScene.traverse((object: any) => {
          if (object.isMesh) {
            object.frustumCulled = false;
            object.castShadow = false;
            object.receiveShadow = false;
          }
        });
        scene.add(gltfScene);
        mixer = new THREE.AnimationMixer(gltfScene);

        const tracerGeometry = new THREE.BufferGeometry();
        tracerGeometry.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(6), 3));
        shotTrailMaterial = new THREE.LineBasicMaterial({
          color: 0xffedc9,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        });
        shotTrail = new THREE.Line(tracerGeometry, shotTrailMaterial);
        shotTrail.visible = false;
        scene.add(shotTrail);

        shotProjectileMaterial = new THREE.MeshBasicMaterial({
          color: 0xfff0d1,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        });
        shotProjectile = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), shotProjectileMaterial);
        shotProjectile.visible = false;
        scene.add(shotProjectile);
        shotProjectileLight = new THREE.PointLight(0xffe4b3, 0, 5.5, 2);
        scene.add(shotProjectileLight);

        const attackClipDuration = clipsByName.get("Alien_Attack").duration;
        const grabClipDuration = clipsByName.get("Alien_Grab").duration;
        timeline = [
          { name: "Alien_Attack", start: 0, playDuration: 0.97, clipDuration: attackClipDuration, end: 0.97 },
          { name: "Alien_Grab", start: 0.97, playDuration: grabClipDuration, clipDuration: grabClipDuration, end: 0.97 + grabClipDuration },
        ];

        activeAction = mixer.clipAction(clipsByName.get("Alien_Idle"));
        activeAction.setLoop(2201, Infinity);
        activeAction.play();
        activeActionName = "Alien_Idle";

        resize();
        if (typeof ResizeObserver !== "undefined") {
          resizeObserver = new ResizeObserver(resize);
          resizeObserver.observe(canvas);
        }
        window.addEventListener("resize", resize);

        modelReadyRef.current = true;
        lastFrameAt = performance.now();
        frameId = window.requestAnimationFrame(renderFrame);
      } catch (error) {
        if (!disposed) {
          console.error(
            "[PATAGONIA UNKNOWN] No se pudo cargar el GLB; se conserva el jumpscare 3D de respaldo.",
            error,
          );
          modelReadyRef.current = false;
          disposeScene();
        }
      }
    };

    void initialize();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      resizeObserver?.disconnect();
      window.removeEventListener("resize", resize);
      disposeScene();
      modelReadyRef.current = false;
    };
  }, [preload, modelReadyRef]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
      style={{ display: "block", width: "100%", height: "100%" }}
    />
  );
}
