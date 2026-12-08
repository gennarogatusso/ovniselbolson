import { useEffect, useRef } from "react";
// @ts-ignore -- Three.js is already used by the isolated alien cinematic renderer.
import * as THREE from "three";
// @ts-ignore -- GLTFLoader is available through the installed Three.js addons.
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

export type InjuredAlienSceneFrame = {
  visible: boolean;
  position: [number, number, number];
  yaw: number;
  projection: Float32Array | null;
  view: Float32Array | null;
  deltaSeconds: number;
  frameId: number;
};

type Props = {
  frameRef: { current: InjuredAlienSceneFrame };
};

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
 * original y, especialmente, el modelo procedural que sigue usando el bosque.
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

    const scene = new THREE.Scene();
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
          mixer = new THREE.AnimationMixer(content);
          const injuredClip =
            gltf.animations.find((clip: any) => clip.name === "Weak_Crawl") ??
            gltf.animations.find((clip: any) => clip.name === "Injured_Idle") ??
            gltf.animations[0];

          if (injuredClip) {
            const action = mixer.clipAction(injuredClip);
            action.reset();
            action.enabled = true;
            action.setLoop(THREE.LoopRepeat, Infinity);
            action.timeScale = 0.72;
            action.clampWhenFinished = false;
            action.play();
            mixer.update(0.05);
          }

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
          const fitScale = Number.isFinite(largestDimension) && largestDimension > 0.001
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
          const contactShadow = new THREE.Mesh(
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
        if (mixer && frame.deltaSeconds > 0) {
          mixer.update(Math.min(0.05, Math.max(0, frame.deltaSeconds)));
        }

        camera.projectionMatrix.fromArray(frame.projection);
        camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
        camera.matrixWorldInverse.fromArray(frame.view);
        camera.matrixWorld.copy(camera.matrixWorldInverse).invert();
        camera.matrixWorld.decompose(camera.position, camera.quaternion, camera.scale);
        camera.matrixWorldNeedsUpdate = false;

        alienRoot.position.set(frame.position[0], frame.position[1], frame.position[2]);
        alienRoot.rotation.y = frame.yaw;
        alienRoot.updateMatrixWorld(true);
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
      mixer?.stopAllAction?.();
      if (alienRoot) {
        scene.remove(alienRoot);
        disposeObject3D(alienRoot);
      }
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
