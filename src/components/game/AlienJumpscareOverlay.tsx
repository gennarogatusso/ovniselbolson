import { useEffect, useRef } from "react";
// @ts-ignore -- Three.js is resolved by Vite from the declared runtime dependency.
import * as THREE from "three";
// @ts-ignore -- GLTFLoader is included in the Three.js addons package.
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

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
  riflemanVisible: boolean;
  riflemanPosition: [number, number, number];
  riflemanYaw: number;
  riflemanRunBlend: number;
  riflemanAimBlend: number;
  riflemanRunPhase: number;
  riflemanOpacity: number;
  riflemanOnly?: boolean;
  riflemanLiftY?: number;
  riflemanRoll?: number;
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
    let threeNamespace: any = null;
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
    let shotTrailOuter: any = null;
    let shotTrailOuterMaterial: any = null;
    let shotTrailTubeOuter: any = null;
    let shotTrailTubeOuterMaterial: any = null;
    let shotTrailTubeCore: any = null;
    let shotTrailTubeCoreMaterial: any = null;
    let shotProjectile: any = null;
    let shotProjectileMaterial: any = null;
    let shotProjectileOuter: any = null;
    let shotProjectileOuterMaterial: any = null;
    let shotProjectileLight: any = null;
    let riflemanGroup: any = null;
    let riflemanWeaponGroup: any = null;
    let riflemanTorso: any = null;
    let riflemanLegPivots: any[] = [];
    let riflemanMaterials: any[] = [];
    let riflemanBeamMaterial: any = null;
    let riflemanMuzzleFlash: any = null;
    let riflemanMuzzleFlashMaterial: any = null;
    let riflemanMuzzleFlashOuterMaterial: any = null;
    let riflemanMuzzleFlashCoreMaterial: any = null;
    let riflemanMuzzleLight: any = null;
    let riflemanFlashlightLight: any = null;
    let impactCore: any = null;
    let impactCoreMaterial: any = null;
    let impactGlow: any = null;
    let impactGlowMaterial: any = null;
    let impactLight: any = null;
    let impactSparks: any = null;
    let impactSparksMaterial: any = null;
    let muzzleSmoke: any = null;
    let muzzleSmokeMaterial: any = null;
    let impactBlood: any = null;
    let impactBloodMaterial: any = null;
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
      const dynamicObjects = [riflemanGroup, shotTrail, shotTrailOuter, shotTrailTubeOuter, shotTrailTubeCore, shotProjectile, shotProjectileOuter, impactCore, impactGlow, impactSparks, muzzleSmoke, impactBlood];
      for (const root of dynamicObjects) {
        root?.traverse?.((object: any) => {
          object.geometry?.dispose?.();
          const materials = Array.isArray(object.material) ? object.material : object.material ? [object.material] : [];
          for (const material of materials) material.dispose?.();
        });
      }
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
      const shotAge = shotState.shotAt > 0 ? now - shotState.shotAt : -1;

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

        if (lastShotSequencePhase !== shotState.phase && shotState.phase !== "done" && !shotState.riflemanOnly) {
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

        // El clip de impacto puede ser más largo que la ventana narrativa del disparo.
        // Congelarlo al entrar en "done" evita que sus claves posteriores vuelvan a animar un ataque.
        if (shotState.phase === "done" && lastShotSequencePhase === "hit" && activeAction) {
          activeAction.paused = true;
          lastShotSequencePhase = "done";
        }

        if (gltfScene) {
          gltfScene.visible = !shotState.riflemanOnly;
          if(!shotState.riflemanOnly){
            gltfScene.position.set(shotState.position[0], shotState.position[1], shotState.position[2]);
            gltfScene.rotation.set(0, shotState.yaw, 0);
            gltfScene.scale.setScalar(shotState.scale);
          }
        }

        if (riflemanGroup) {
          riflemanGroup.visible = shotState.riflemanVisible && shotState.riflemanOpacity > 0.002;
          if (riflemanGroup.visible) {
            riflemanGroup.position.set(
              shotState.riflemanPosition[0],
              shotState.riflemanPosition[1] + (shotState.riflemanLiftY ?? 0),
              shotState.riflemanPosition[2],
            );
            riflemanGroup.rotation.set(0, shotState.riflemanYaw, shotState.riflemanRoll ?? 0);
            const run = Math.max(0, Math.min(1, shotState.riflemanRunBlend));
            const aim = Math.max(0, Math.min(1, shotState.riflemanAimBlend));
            const phase = shotState.riflemanRunPhase;
            if (riflemanWeaponGroup) riflemanWeaponGroup.rotation.x = 0.46 * (1 - aim) + 0.12 * run;
            if (riflemanTorso) riflemanTorso.position.y = 1.00 + Math.abs(Math.sin(phase * 2)) * 0.035 * run;
            riflemanLegPivots.forEach((leg, index) => { leg.rotation.x = Math.sin(phase + index * Math.PI) * 0.48 * run; });
            for (const material of riflemanMaterials) {
              if(material.color?.setHex){
                material.color.setHex(shotState.riflemanOnly?0x030911:(material.userData.baseColor??0x171d20));
              }
              material.opacity = shotState.riflemanOpacity * (material.userData.baseOpacity ?? 1);
            }
            if (riflemanBeamMaterial) riflemanBeamMaterial.opacity = shotState.riflemanOnly?0:0.105 * shotState.riflemanOpacity;
            if (riflemanFlashlightLight) riflemanFlashlightLight.intensity = shotState.riflemanOnly?0:1.35 * shotState.riflemanOpacity;
            if (riflemanMuzzleFlash && riflemanMuzzleFlashMaterial && riflemanMuzzleLight) {
              if(shotState.riflemanOnly){
                riflemanMuzzleFlash.visible=false;
                riflemanMuzzleLight.intensity=0;
              }else{
              const flash = shotAge >= 0 && shotAge < 210 ? 1 - smoothStep(58, 210, shotAge) : 0;
              riflemanMuzzleFlash.visible = flash > 0.01;
              riflemanMuzzleFlash.scale.setScalar(0.95 + flash * 2.02);
              riflemanMuzzleFlashMaterial.opacity = flash * shotState.riflemanOpacity;
              if (riflemanMuzzleFlashOuterMaterial) riflemanMuzzleFlashOuterMaterial.opacity = flash * 1.2 * shotState.riflemanOpacity;
              if (riflemanMuzzleFlashCoreMaterial) riflemanMuzzleFlashCoreMaterial.opacity = flash * 1.18 * shotState.riflemanOpacity;
              riflemanMuzzleLight.intensity = flash * 148;
              }
            }
          }
        }
        if(muzzleSmoke&&muzzleSmokeMaterial&&shotAge>=35&&shotAge<850){
          const smokeAge=shotAge-35,smokeProgress=Math.min(1,smokeAge/815);
          const from=shotState.bulletFrom,to=shotState.bulletTo;
          const pathX=to[0]-from[0],pathZ=to[2]-from[2],pathLength=Math.max(.001,Math.hypot(pathX,pathZ));
          const sideX=-pathZ/pathLength,sideZ=pathX/pathLength;
          const positions=muzzleSmoke.geometry.getAttribute("position");
          for(let index=0;index<28;index++){
            const angle=index*2.399963229728653;
            const spread=.045+smokeProgress*(.12+(index%5)*.047);
            const drift=(index%7)*.018+smokeProgress*.10;
            positions.setXYZ(index,
              from[0]+sideX*Math.cos(angle)*spread+pathX/pathLength*drift,
              from[1]+.025+smokeProgress*(.12+(index%4)*.085)+Math.sin(angle)*spread*.36,
              from[2]+sideZ*Math.cos(angle)*spread+pathZ/pathLength*drift,
            );
          }
          positions.needsUpdate=true;muzzleSmoke.geometry.computeBoundingSphere();
          muzzleSmoke.visible=true;muzzleSmokeMaterial.opacity=.34*(1-smoothStep(130,850,shotAge));
        }else if(muzzleSmoke){muzzleSmoke.visible=false;if(muzzleSmokeMaterial)muzzleSmokeMaterial.opacity=0;}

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

        if (shotAge >= 0 && shotAge < 300 && shotTrail && shotTrailMaterial && shotTrailOuter && shotTrailOuterMaterial && shotTrailTubeOuter && shotTrailTubeOuterMaterial && shotTrailTubeCore && shotTrailTubeCoreMaterial && shotProjectile && shotProjectileMaterial && shotProjectileOuter && shotProjectileOuterMaterial && shotProjectileLight && threeNamespace) {
          const progress = Math.max(0, Math.min(1, shotAge / 185));
          const from = shotState.bulletFrom;
          const to = shotState.bulletTo;
          const px = from[0] + (to[0] - from[0]) * progress;
          const py = from[1] + (to[1] - from[1]) * progress;
          const pz = from[2] + (to[2] - from[2]) * progress;
          for (const line of [shotTrailOuter, shotTrail]) {
            const position = line.geometry.getAttribute("position");
            position.setXYZ(0, from[0], from[1], from[2]);
            position.setXYZ(1, px, py, pz);
            position.needsUpdate = true;
            line.geometry.computeBoundingSphere();
            line.visible = true;
          }
          const trailStart = new threeNamespace.Vector3(from[0], from[1], from[2]);
          const trailEnd = new threeNamespace.Vector3(px, py, pz);
          const trailVector = trailEnd.clone().sub(trailStart);
          const trailLength = Math.max(0.001, trailVector.length());
          const trailMidpoint = trailStart.clone().add(trailEnd).multiplyScalar(0.5);
          const trailDirection = trailVector.normalize();
          for (const tube of [shotTrailTubeOuter, shotTrailTubeCore]) {
            tube.position.copy(trailMidpoint);
            tube.quaternion.setFromUnitVectors(new threeNamespace.Vector3(0, 1, 0), trailDirection);
            tube.scale.set(1, trailLength, 1);
            tube.visible = true;
          }
          shotTrailOuterMaterial.opacity = 1 * (1 - smoothStep(190, 300, shotAge));
          shotTrailMaterial.opacity = 1 * (1 - smoothStep(195, 300, shotAge));
          shotTrailTubeOuterMaterial.opacity = 1 * (1 - smoothStep(190, 300, shotAge));
          shotTrailTubeCoreMaterial.opacity = 1 * (1 - smoothStep(198, 300, shotAge));
          shotProjectileOuter.position.set(px, py, pz);
          shotProjectileOuter.visible = shotAge < 205;
          shotProjectileOuterMaterial.opacity = 1 * (1 - smoothStep(150, 225, shotAge));
          shotProjectile.position.set(px, py, pz);
          shotProjectile.visible = shotAge < 225;
          shotProjectileMaterial.opacity = 1 - smoothStep(155, 225, shotAge);
          shotProjectileLight.position.set(px, py, pz);
          shotProjectileLight.intensity = 18 * (1 - progress);
        } else {
          if (shotTrail) shotTrail.visible = false;
          if (shotTrailOuter) shotTrailOuter.visible = false;
          if (shotTrailTubeOuter) shotTrailTubeOuter.visible = false;
          if (shotTrailTubeCore) shotTrailTubeCore.visible = false;
          if (shotProjectile) shotProjectile.visible = false;
          if (shotProjectileOuter) shotProjectileOuter.visible = false;
          if (shotProjectileLight) shotProjectileLight.intensity = 0;
        }
        const impactAge = shotAge - 185;
        const impactActive = impactAge >= 0 && impactAge < 245;
        if (impactCore && impactCoreMaterial && impactGlow && impactGlowMaterial && impactLight && impactSparks && impactSparksMaterial) {
          const impactStrength = impactActive ? 1 - smoothStep(35, 245, impactAge) : 0;
          const hit = shotState.bulletTo;
          impactCore.visible = impactActive;
          impactGlow.visible = impactActive;
          impactSparks.visible = impactActive;
          impactCore.position.set(hit[0], hit[1], hit[2]);
          impactGlow.position.copy(impactCore.position);
          impactCore.scale.setScalar(0.55 + impactStrength * 1.05);
          impactGlow.scale.setScalar(0.65 + impactStrength * 1.55);
          impactCoreMaterial.opacity = impactStrength;
          impactGlowMaterial.opacity = impactStrength * 0.52;
          impactLight.position.copy(impactCore.position);
          impactLight.intensity = impactStrength * 14.5;
          const positions = impactSparks.geometry.getAttribute("position");
          for (let index = 0; index < 10; index++) {
            const angle = index * 2.399963229728653;
            const vertical = Math.sin(index * 1.71) * 0.72;
            const horizontal = Math.sqrt(1 - vertical * vertical);
            const distance = (0.22 + (index % 4) * 0.105) * Math.min(1, Math.max(0, impactAge / 92));
            const x = Math.cos(angle) * horizontal * distance;
            const y = vertical * distance;
            const z = Math.sin(angle) * horizontal * distance;
            positions.setXYZ(index * 2, hit[0], hit[1], hit[2]);
            positions.setXYZ(index * 2 + 1, hit[0] + x, hit[1] + y, hit[2] + z);
          }
          positions.needsUpdate = true;
          impactSparks.geometry.computeBoundingSphere();
          impactSparksMaterial.opacity = impactStrength;
        }
        if(impactBlood&&impactBloodMaterial){
          const bloodActive=impactAge>=0&&impactAge<370;
          const bloodStrength=bloodActive?1-smoothStep(65,370,impactAge):0;
          impactBlood.visible=bloodActive;
          const hit=shotState.bulletTo,positions=impactBlood.geometry.getAttribute("position");
          const travel=Math.min(1,Math.max(0,impactAge/105));
          for(let index=0;index<22;index++){
            const angle=index*2.399963229728653;
            const elevation=.18+((index*7)%9)/11;
            const distance=(.10+(index%6)*.055)*travel;
            const x=Math.cos(angle)*distance*Math.sqrt(1-elevation*elevation);
            const z=Math.sin(angle)*distance*Math.sqrt(1-elevation*elevation);
            const y=elevation*distance-.10*travel*travel;
            positions.setXYZ(index,hit[0]+x,hit[1]+y,hit[2]+z);
          }
          positions.needsUpdate=true;impactBlood.geometry.computeBoundingSphere();
          impactBloodMaterial.opacity=bloodStrength*.92;
        }
      } else {
        if(gltfScene)gltfScene.visible=true;
        if(riflemanGroup)riflemanGroup.visible=false;
        for(const material of riflemanMaterials){
          if(material.color?.setHex&&material.userData.baseColor!==undefined)material.color.setHex(material.userData.baseColor);
          if(material.userData.baseOpacity!==undefined)material.opacity=material.userData.baseOpacity;
        }
        if(riflemanBeamMaterial)riflemanBeamMaterial.opacity=.105;
        if(riflemanFlashlightLight)riflemanFlashlightLight.intensity=1.35;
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
        if (disposed) return;
        threeNamespace = THREE;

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

        const loader = new GLTFLoader();
        const gltf = await loader.loadAsync("/imagens/alien_jumpscare3.glb?v=edbfd57058b199fd887acfbb815773348ae3be0e");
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

        const makeRiflemanMaterial = (color: number, opacity = 0.96) => {
          const material = new THREE.MeshStandardMaterial({ color, roughness: 0.88, metalness: 0.08, transparent: true, opacity });
          material.userData.baseOpacity = opacity;
          material.userData.baseColor = color;
          riflemanMaterials.push(material);
          return material;
        };
        const coatMaterial = makeRiflemanMaterial(0x171d20);
        const coatEdgeMaterial = makeRiflemanMaterial(0x30393b, 0.92);
        const trouserMaterial = makeRiflemanMaterial(0x101619);
        const bootMaterial = makeRiflemanMaterial(0x080b0d);
        const skinMaterial = makeRiflemanMaterial(0x6d6259, 0.9);
        const hairMaterial = makeRiflemanMaterial(0x090b0c);
        const rifleMaterial = makeRiflemanMaterial(0x090d10);
        const rifleMetalMaterial = makeRiflemanMaterial(0x394348, 0.94);
        riflemanGroup = new THREE.Group();
        riflemanGroup.visible = false;
        riflemanWeaponGroup = new THREE.Group();
        riflemanWeaponGroup.position.set(0, 1.30, 0);
        riflemanGroup.add(riflemanWeaponGroup);
        const addRiflemanMesh = (geometry: any, material: any, position: [number, number, number], parent = riflemanGroup) => {
          const mesh = new THREE.Mesh(geometry, material);
          mesh.position.set(position[0], position[1], position[2]);
          mesh.frustumCulled = false;
          parent.add(mesh);
          return mesh;
        };
        const addRiflemanWeaponMesh = (geometry: any, material: any, position: [number, number, number]) =>
          addRiflemanMesh(geometry, material, [position[0], position[1] - 1.30, position[2]], riflemanWeaponGroup);
        riflemanTorso = new THREE.Group();
        riflemanTorso.position.set(0, 1, 0);
        riflemanGroup.add(riflemanTorso);
        // Torso de abrigo con volumen anatómico: hombros anchos, cintura más estrecha
        // y pecho ligeramente adelantado, en lugar de una caja rectangular.
        const torsoProfile = [
          new THREE.Vector2(0.145, -0.39),
          new THREE.Vector2(0.188, -0.32),
          new THREE.Vector2(0.176, -0.17),
          new THREE.Vector2(0.192, -0.035),
          new THREE.Vector2(0.235, 0.12),
          new THREE.Vector2(0.275, 0.235),
          new THREE.Vector2(0.246, 0.315),
          new THREE.Vector2(0.145, 0.375),
          new THREE.Vector2(0.09, 0.39),
        ];
        addRiflemanMesh(new THREE.LatheGeometry(torsoProfile, 14), coatMaterial, [0, 0, 0], riflemanTorso);
        const chestPanel = addRiflemanMesh(
          new THREE.SphereGeometry(1, 14, 10), coatEdgeMaterial, [0, 0.105, 0.018], riflemanTorso,
        );
        chestPanel.scale.set(0.226, 0.16, 0.157);
        for (const side of [-1, 1]) {
          const shoulder = addRiflemanMesh(
            new THREE.SphereGeometry(1, 12, 9), coatMaterial, [side * 0.235, 0.235, 0.002], riflemanTorso,
          );
          shoulder.scale.set(0.132, 0.126, 0.145);
        }
        // Cuello visible y cabeza ovalada, con cabello que sigue la forma del cráneo.
        addRiflemanMesh(new THREE.CylinderGeometry(0.073, 0.088, 0.16, 10), coatEdgeMaterial, [0, 0.405, 0], riflemanTorso);
        const head = addRiflemanMesh(new THREE.SphereGeometry(0.17, 14, 10), skinMaterial, [0, 0.515, 0.005], riflemanTorso);
        head.scale.set(0.91, 1.15, 0.94);
        const hair = addRiflemanMesh(
          new THREE.SphereGeometry(0.18, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
          hairMaterial, [0, 0.585, 0.005], riflemanTorso,
        );
        hair.scale.set(0.93, 1.08, 0.96);
        for (const side of [-1, 1]) {
          const leg = new THREE.Group();
          leg.position.set(side * 0.145, 0.85, 0);
          riflemanGroup.add(leg);
          const thigh = addRiflemanMesh(
            new THREE.SphereGeometry(1, 12, 9), trouserMaterial, [0, -0.235, 0], leg,
          );
          thigh.scale.set(0.126, 0.255, 0.132);
          addRiflemanMesh(new THREE.CylinderGeometry(0.082, 0.112, 0.48, 10), trouserMaterial, [0, -0.23, 0], leg);
          const knee = addRiflemanMesh(
            new THREE.SphereGeometry(1, 10, 8), trouserMaterial, [0, -0.475, 0.012], leg,
          );
          knee.scale.set(0.086, 0.105, 0.092);
          addRiflemanMesh(new THREE.CylinderGeometry(0.066, 0.091, 0.34, 10), trouserMaterial, [0, -0.58, 0.035], leg);
          const boot = addRiflemanMesh(
            new THREE.SphereGeometry(1, 12, 9), bootMaterial, [0, -0.79, 0.13], leg,
          );
          boot.scale.set(0.104, 0.069, 0.205);
          riflemanLegPivots.push(leg);
        }
        const addArmSegment = (a: [number, number, number], b: [number, number, number], radius: number, material: any) => {
          const start = new THREE.Vector3(a[0], a[1] - 1.30, a[2]), end = new THREE.Vector3(b[0], b[1] - 1.30, b[2]);
          const direction = new THREE.Vector3().subVectors(end, start);
          const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.84, radius, direction.length(), 10), material);
          mesh.position.copy(start).add(end).multiplyScalar(0.5);
          mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
          mesh.frustumCulled = false;
          riflemanWeaponGroup.add(mesh);
        };
        for (const side of [-1, 1]) {
          const shoulder = addRiflemanWeaponMesh(
            new THREE.SphereGeometry(1, 12, 9), coatMaterial, [side * 0.24, 1.31, 0.01],
          );
          shoulder.scale.set(0.122, 0.132, 0.142);
          addArmSegment([side * 0.24, 1.31, 0.01], [side * 0.15, 1.27, 0.43], 0.098, coatMaterial);
          const elbow = addRiflemanWeaponMesh(
            new THREE.SphereGeometry(1, 10, 8), coatEdgeMaterial, [side * 0.15, 1.27, 0.43],
          );
          elbow.scale.set(0.078, 0.078, 0.082);
          addArmSegment([side * 0.15, 1.27, 0.43], [side * 0.09, 1.30, 0.78], 0.078, coatEdgeMaterial);
          const hand = addRiflemanWeaponMesh(
            new THREE.SphereGeometry(1, 10, 8), skinMaterial, [side * 0.09, 1.30, 0.79],
          );
          hand.scale.set(0.067, 0.055, 0.092);
        }
        addRiflemanWeaponMesh(new THREE.BoxGeometry(0.13, 0.10, 0.88), rifleMaterial, [0, 1.32, 0.59]);
        addRiflemanWeaponMesh(new THREE.BoxGeometry(0.075, 0.075, 0.25), rifleMetalMaterial, [0, 1.39, 0.50]);
        addRiflemanWeaponMesh(new THREE.CylinderGeometry(0.026, 0.035, 0.20, 7), rifleMetalMaterial, [0, 1.32, 1.10]).rotation.x = Math.PI / 2;
        addRiflemanWeaponMesh(new THREE.CylinderGeometry(0.055, 0.055, 0.25, 8), rifleMetalMaterial, [0, 1.22, 0.81]).rotation.x = Math.PI / 2;
        const flashlightLensMaterial = new THREE.MeshBasicMaterial({ color: 0xe7f3ff, transparent: true, opacity: 0.96, toneMapped: false });
        flashlightLensMaterial.userData.baseOpacity = 0.96;
        flashlightLensMaterial.userData.baseColor = 0xe7f3ff;
        riflemanMaterials.push(flashlightLensMaterial);
        addRiflemanWeaponMesh(new THREE.SphereGeometry(0.052, 8, 6), flashlightLensMaterial, [0, 1.22, 0.94]);
        riflemanBeamMaterial = new THREE.MeshBasicMaterial({ color: 0xb9d9ee, transparent: true, opacity: 0.105, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
        riflemanBeamMaterial.userData.baseOpacity = 0.105;
        riflemanBeamMaterial.userData.baseColor = 0xb9d9ee;
        riflemanMaterials.push(riflemanBeamMaterial);
        const flashlightBeam = new THREE.Mesh(new THREE.ConeGeometry(2.15, 14, 12, 1, true), riflemanBeamMaterial);
        flashlightBeam.position.set(0, 1.22 - 1.30, 7.94);
        flashlightBeam.rotation.x = -Math.PI / 2;
        flashlightBeam.frustumCulled = false;
        riflemanWeaponGroup.add(flashlightBeam);
        riflemanFlashlightLight = new THREE.PointLight(0xc8e6ff, 1.35, 18, 1.8);
        riflemanFlashlightLight.position.set(0, 1.22 - 1.30, 0.96);
        riflemanWeaponGroup.add(riflemanFlashlightLight);
        riflemanMuzzleFlash = new THREE.Group();
        riflemanMuzzleFlash.position.set(0, 1.32 - 1.30, 1.12);
        riflemanMuzzleFlash.visible = false;
        riflemanMuzzleFlashMaterial = new THREE.MeshBasicMaterial({ color: 0xffa02a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, toneMapped: false });
        riflemanMuzzleFlash.add(new THREE.Mesh(new THREE.SphereGeometry(0.205, 12, 8), riflemanMuzzleFlashMaterial));
        const muzzleSpike = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.88, 10), riflemanMuzzleFlashMaterial);
        muzzleSpike.rotation.x = Math.PI / 2;
        muzzleSpike.position.z = 0.34;
        riflemanMuzzleFlash.add(muzzleSpike);
        riflemanMuzzleFlashOuterMaterial = new THREE.MeshBasicMaterial({ color: 0xff4f0b, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, toneMapped: false });
        const muzzleOuterCone = new THREE.Mesh(new THREE.ConeGeometry(0.30, 1.18, 12), riflemanMuzzleFlashOuterMaterial);
        muzzleOuterCone.rotation.x = Math.PI / 2;
        muzzleOuterCone.position.z = 0.48;
        riflemanMuzzleFlash.add(muzzleOuterCone);
        riflemanMuzzleFlashCoreMaterial = new THREE.MeshBasicMaterial({ color: 0xffffdf, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, toneMapped: false });
        const muzzleCore = new THREE.Mesh(new THREE.SphereGeometry(0.105, 10, 8), riflemanMuzzleFlashCoreMaterial);
        riflemanMuzzleFlash.add(muzzleCore);
        const muzzleCoreSpike = new THREE.Mesh(new THREE.ConeGeometry(0.10, 0.66, 9), riflemanMuzzleFlashCoreMaterial);
        muzzleCoreSpike.rotation.x = Math.PI / 2;
        muzzleCoreSpike.position.z = 0.18;
        riflemanMuzzleFlash.add(muzzleCoreSpike);
        riflemanMuzzleLight = new THREE.PointLight(0xffa02e, 0, 36, 1.55);
        riflemanMuzzleFlash.add(riflemanMuzzleLight);
        riflemanWeaponGroup.add(riflemanMuzzleFlash);
        scene.add(riflemanGroup);
        const smokeGeometry=new THREE.BufferGeometry();
        smokeGeometry.setAttribute("position",new THREE.Float32BufferAttribute(new Float32Array(28*3),3));
        muzzleSmokeMaterial=new THREE.PointsMaterial({color:0x8c908a,size:.15,transparent:true,opacity:0,depthTest:true,depthWrite:false,sizeAttenuation:true,toneMapped:false});
        muzzleSmoke=new THREE.Points(smokeGeometry,muzzleSmokeMaterial);muzzleSmoke.visible=false;muzzleSmoke.frustumCulled=false;
        scene.add(muzzleSmoke);

        const tracerGeometry = new THREE.BufferGeometry();
        tracerGeometry.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(6), 3));
        shotTrailMaterial = new THREE.LineBasicMaterial({
          color: 0xffa72a,
          transparent: true,
          depthTest: false,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        });
        shotTrail = new THREE.Line(tracerGeometry, shotTrailMaterial);
        shotTrail.visible = false;
        scene.add(shotTrail);
        const outerTracerGeometry = new THREE.BufferGeometry();
        outerTracerGeometry.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(6), 3));
        shotTrailOuterMaterial = new THREE.LineBasicMaterial({ color: 0xff6418, transparent: true, depthTest: false, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
        shotTrailOuter = new THREE.Line(outerTracerGeometry, shotTrailOuterMaterial);
        shotTrailOuter.visible = false;
        scene.add(shotTrailOuter);
        shotTrailTubeOuterMaterial = new THREE.MeshBasicMaterial({ color: 0xff5b12, transparent: true, depthTest: false, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
        shotTrailTubeOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 1, 12, 1, false), shotTrailTubeOuterMaterial);
        shotTrailTubeOuter.visible = false;
        shotTrailTubeOuter.frustumCulled = false;
        shotTrailTubeOuter.renderOrder = 1000;
        scene.add(shotTrailTubeOuter);
        shotTrailTubeCoreMaterial = new THREE.MeshBasicMaterial({ color: 0xffffbd, transparent: true, depthTest: false, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
        shotTrailTubeCore = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 1, 10, 1, false), shotTrailTubeCoreMaterial);
        shotTrailTubeCore.visible = false;
        shotTrailTubeCore.frustumCulled = false;
        shotTrailTubeCore.renderOrder = 1001;
        scene.add(shotTrailTubeCore);
        shotProjectileMaterial = new THREE.MeshBasicMaterial({ color: 0xffffd0, transparent: true, depthTest: false, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
        shotProjectile = new THREE.Mesh(new THREE.SphereGeometry(0.12, 11, 8), shotProjectileMaterial);
        shotProjectile.visible = false;
        shotProjectile.renderOrder = 1002;
        scene.add(shotProjectile);
        shotProjectileOuterMaterial = new THREE.MeshBasicMaterial({ color: 0xff6418, transparent: true, depthTest: false, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
        shotProjectileOuter = new THREE.Mesh(new THREE.SphereGeometry(0.25, 11, 8), shotProjectileOuterMaterial);
        shotProjectileOuter.visible = false;
        shotProjectileOuter.renderOrder = 1003;
        shotProjectileOuter.frustumCulled = false;
        scene.add(shotProjectileOuter);
        shotProjectileLight = new THREE.PointLight(0xff7c28, 0, 8.5, 1.8);
        scene.add(shotProjectileLight);
        impactCoreMaterial = new THREE.MeshBasicMaterial({ color: 0xffffd0, transparent: true, depthTest: false, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
        impactCore = new THREE.Mesh(new THREE.SphereGeometry(0.15, 11, 8), impactCoreMaterial);
        impactCore.visible = false;
        scene.add(impactCore);
        impactGlowMaterial = new THREE.MeshBasicMaterial({ color: 0xff791c, transparent: true, depthTest: false, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
        impactGlow = new THREE.Mesh(new THREE.SphereGeometry(0.31, 11, 8), impactGlowMaterial);
        impactGlow.visible = false;
        scene.add(impactGlow);
        impactLight = new THREE.PointLight(0xff842c, 0, 5.2, 1.7);
        scene.add(impactLight);
        const sparkGeometry = new THREE.BufferGeometry();
        sparkGeometry.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(20 * 3), 3));
        impactSparksMaterial = new THREE.LineBasicMaterial({ color: 0xffa13a, transparent: true, depthTest: false, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
        impactSparks = new THREE.LineSegments(sparkGeometry, impactSparksMaterial);
        impactSparks.visible = false;
        scene.add(impactSparks);
        const bloodGeometry=new THREE.BufferGeometry();
        bloodGeometry.setAttribute("position",new THREE.Float32BufferAttribute(new Float32Array(22*3),3));
        impactBloodMaterial=new THREE.PointsMaterial({color:0x8f1720,size:.072,transparent:true,opacity:0,depthTest:false,depthWrite:false,sizeAttenuation:true,toneMapped:false});
        impactBlood=new THREE.Points(bloodGeometry,impactBloodMaterial);impactBlood.visible=false;impactBlood.frustumCulled=false;
        scene.add(impactBlood);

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
