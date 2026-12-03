import { useEffect, useRef } from "react";

type ModelReadyRef = { current: boolean };

type AlienJumpscareOverlayProps = {
  preload: boolean;
  startAt: number;
  modelReadyRef: ModelReadyRef;
};

const SEQUENCE_NAMES = [
  "Alien_Approach",
  "Alien_Attack",
  "Alien_Grab",
  "Alien_Retreat",
  "Alien_Idle",
];

const smoothStep = (from: number, to: number, value: number) => {
  const amount = Math.max(0, Math.min(1, (value - from) / (to - from)));
  return amount * amount * (3 - 2 * amount);
};

export function AlienJumpscareOverlay({
  preload,
  startAt,
  modelReadyRef,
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
    let lastFrameAt = performance.now();
    let timeline: Array<{ name: string; start: number; duration: number; end: number }> = [];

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
            activeAction.clampWhenFinished = currentEntry.name !== "Alien_Idle";
            activeAction.setLoop(
              currentEntry.name === "Alien_Idle" ? 2201 : 2200,
              currentEntry.name === "Alien_Idle" ? Infinity : 1,
            );
            activeAction.play();
            activeActionName = currentEntry.name;
          }

          if (activeAction) {
            const localTime = Math.max(0, elapsed - currentEntry.start);
            activeAction.time = currentEntry.name === "Alien_Idle"
              ? localTime % currentEntry.duration
              : Math.min(Math.max(0, currentEntry.duration - 0.001), localTime);
            mixer.update(0);
          }
        }

        const shakeEnvelope =
          smoothStep(4.55, 5.2, elapsed) * (1 - smoothStep(7.1, 7.65, elapsed));
        camera.position.set(
          Math.sin(now * 0.047) * 0.026 * shakeEnvelope,
          1.62 + Math.sin(now * 0.059) * 0.018 * shakeEnvelope,
          3.77,
        );
        camera.lookAt(0, 1.6, 2.35);
      } else {
        mixer.update(delta);
        camera.position.set(0, 1.62, 3.77);
        camera.lookAt(0, 1.6, 2.35);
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
        const gltf = await loader.loadAsync("/imagens/alien_jumpscare.glb");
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
        const missing = SEQUENCE_NAMES.filter((name) => !clipsByName.has(name));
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

        let cursor = 0;
        timeline = SEQUENCE_NAMES.map((name) => {
          const duration = clipsByName.get(name).duration;
          const entry = { name, start: cursor, duration, end: cursor + duration };
          cursor += duration;
          return entry;
        });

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
