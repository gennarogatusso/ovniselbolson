import * as THREE from "three";

export type CreatureKind =
  | "demon-cow" | "factory-stalker" | "frost-crawler" | "pord-core"
  | "time-eater" | "blind-astronomer" | "root-stalker" | "root-warden";

function seededNoise(x: number, y: number, seed: number) {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

export function createOrganicGeometry(rx: number, ry: number, rz: number, seed = 1, widthSegments = 64, heightSegments = 48, deformation = 0.12) {
  const positions: number[] = [], colors: number[] = [], uvs: number[] = [], indices: number[] = [];
  const base = new THREE.Color();
  const paletteA = new THREE.Color().setHSL((seed * 0.137) % 1, 0.42, 0.38);
  const paletteB = new THREE.Color().setHSL((seed * 0.137 + 0.12) % 1, 0.3, 0.62);
  const columns = widthSegments + 1;
  for (let y = 0; y <= heightSegments; y++) {
    const v = y / heightSegments, phi = v * Math.PI;
    for (let x = 0; x <= widthSegments; x++) {
      const u = x / widthSegments, theta = u * Math.PI * 2;
      const waveA = Math.sin(theta * 3 + seed) * Math.sin(phi * 4 + seed * 0.4);
      const waveB = Math.cos(theta * 7 - phi * 3 + seed * 0.8);
      const waveC = Math.sin(phi * 11 + theta * 2.3 + seed) * 0.35;
      const ridge = 1 + deformation * (waveA * 0.45 + waveB * 0.25 + waveC);
      const radial = Math.sin(phi);
      const xPos = rx * radial * Math.cos(theta) * ridge * (0.83 + 0.17 * Math.sin(phi));
      const yPos = ry * Math.cos(phi) * (1 + deformation * 0.28 * Math.sin(theta * 2 + seed));
      const zPos = rz * radial * Math.sin(theta) * ridge * (0.92 + 0.08 * Math.cos(theta * 4 + seed));
      positions.push(xPos, yPos, zPos);
      const fleck = seededNoise(x * 0.37, y * 0.29, seed);
      const vein = Math.max(0, Math.sin(theta * 13 + phi * 8 + seed) - 0.82) * 0.16;
      base.copy(paletteA).lerp(paletteB, THREE.MathUtils.clamp(0.2 + fleck * 0.48 + vein, 0, 1));
      colors.push(base.r, base.g, base.b);
      uvs.push(u, v);
    }
  }
  for (let y = 0; y < heightSegments; y++) {
    for (let x = 0; x < widthSegments; x++) {
      const a = y * columns + x, b = a + columns;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

export function createTaperedOrganicTube(points: THREE.Vector3[], radius: number, seed = 1, radialSegments = 12, tubularSegments = 28, taper = true) {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions: number[] = [], colors: number[] = [], uvs: number[] = [], indices: number[] = [];
  const tintA = new THREE.Color().setHSL((seed * 0.137) % 1, 0.45, 0.32);
  const tintB = new THREE.Color().setHSL((seed * 0.137 + 0.09) % 1, 0.32, 0.58);
  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments, center = curve.getPointAt(t);
    const modulation = 1 + 0.085 * Math.sin(t * 18 + seed) + 0.035 * Math.sin(t * 51);
    const endTaper = taper ? Math.max(0.06, Math.pow(1 - t, 0.7)) : 1;
    const localRadius = radius * endTaper * modulation;
    const normal = frames.normals[i], binormal = frames.binormals[i];
    if (!normal || !binormal) continue;
    for (let j = 0; j <= radialSegments; j++) {
      const v = j / radialSegments, angle = v * Math.PI * 2;
      const wobble = 1 + 0.035 * Math.sin(angle * 5 + seed + t * 13);
      const offset = normal.clone().multiplyScalar(Math.cos(angle) * localRadius * wobble)
        .addScaledVector(binormal, Math.sin(angle) * localRadius * wobble);
      const p = center.clone().add(offset);
      positions.push(p.x, p.y, p.z);
      const color = tintA.clone().lerp(tintB, 0.18 + seededNoise(i, j, seed) * 0.3);
      colors.push(color.r, color.g, color.b);
      uvs.push(t, v);
    }
  }
  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * (radialSegments + 1) + j, b = a + radialSegments + 1;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

function skinMaterial(color: number, roughness = 0.72) {
  return new THREE.MeshStandardMaterial({ color, vertexColors: true, roughness, metalness: 0.08 });
}

function addOrganicPart(parent: THREE.Object3D, position: [number, number, number], dimensions: [number, number, number], color: number, seed: number, deformation = 0.14, roughness = 0.72) {
  const mesh = new THREE.Mesh(createOrganicGeometry(dimensions[0], dimensions[1], dimensions[2], seed, 56, 40, deformation), skinMaterial(color, roughness));
  mesh.position.set(position[0], position[1], position[2]);
  mesh.castShadow = true; mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addTendril(parent: THREE.Object3D, points: [number, number, number][], radius: number, color: number, seed: number, roughness = 0.7) {
  const mesh = new THREE.Mesh(
    createTaperedOrganicTube(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)), radius, seed, 14, 32, true),
    skinMaterial(color, roughness),
  );
  mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh);
  return mesh;
}

function addEye(parent: THREE.Object3D, position: [number, number, number], color: number, seed: number) {
  addOrganicPart(parent, position, [0.11, 0.17, 0.075], 0xf0dcca, seed, 0.04, 0.23);
  const pupil = addOrganicPart(parent, [position[0], position[1] - 0.01, position[2] - 0.069], [0.047, 0.095, 0.025], color, seed + 11, 0.025, 0.12);
  pupil.material = new THREE.MeshBasicMaterial({ color, toneMapped: false });
  const glint = new THREE.Mesh(createOrganicGeometry(0.018, 0.028, 0.012, seed + 23, 16, 12, 0.02), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  glint.position.set(position[0] - 0.02, position[1] + 0.045, position[2] - 0.09);
  parent.add(glint);
}

export function createDemonCow(): THREE.Group {
  const root = new THREE.Group(); root.name = "LA VACA PROFANA · JEFE";
  const rig = new THREE.Group(); root.add(rig);
  const hide = skinMaterial(0x69514c, 0.88);
  const hornMat = new THREE.MeshStandardMaterial({ color: 0x282226, roughness: 0.31, metalness: 0.12 });
  addOrganicPart(rig, [0, 2.48, 0], [0.9, 1.18, 0.52], 0x69514c, 17, 0.2, 0.88).material = hide;
  addOrganicPart(rig, [0, 1.3, 0.04], [0.72, 0.62, 0.5], 0x4b3838, 21, 0.2, 0.92);
  addOrganicPart(rig, [0, 3.23, -0.03], [0.47, 0.66, 0.43], 0x78605a, 31, 0.15, 0.8);
  addTendril(rig, [[0, 2.72, -0.02], [0.04, 3.02, -0.12], [0, 3.36, -0.15]], 0.33, 0x77605a, 37, 0.85).material = hide;

  const headRig = new THREE.Group(); headRig.position.set(0, 3.5, -0.08); rig.add(headRig);
  addOrganicPart(headRig, [0, 0.2, -0.08], [0.51, 0.56, 0.47], 0x8a7169, 41, 0.19, 0.78);
  addOrganicPart(headRig, [0, -0.16, -0.43], [0.4, 0.31, 0.43], 0x95766b, 44, 0.13, 0.77);
  addOrganicPart(headRig, [0, -0.43, -0.56], [0.34, 0.18, 0.31], 0x493538, 48, 0.16, 0.9);
  addOrganicPart(headRig, [0, -0.24, -0.78], [0.24, 0.14, 0.13], 0x2c1d22, 52, 0.08, 0.9);
  const nostrilMat = new THREE.MeshBasicMaterial({ color: 0x170f15 });
  for (const side of [-1, 1]) {
    const nostril = new THREE.Mesh(createOrganicGeometry(0.045, 0.075, 0.025, 59 + side, 24, 18, 0.02), nostrilMat);
    nostril.position.set(side * 0.16, -0.17, -0.79); headRig.add(nostril);
    addEye(headRig, [side * 0.28, 0.34, -0.45], 0xff1b16, 65 + side);
  }
  const hornLeft = addTendril(headRig, [[-0.32, 0.52, -0.05], [-0.58, 0.72, -0.1], [-0.76, 1.06, -0.12], [-0.68, 1.33, -0.08]], 0.19, 0x403138, 71);
  hornLeft.material = hornMat;
  const hornRight = addTendril(headRig, [[0.32, 0.52, -0.05], [0.58, 0.72, -0.1], [0.76, 1.06, -0.12], [0.68, 1.33, -0.08]], 0.19, 0x403138, 73);
  hornRight.material = hornMat;
  for (const side of [-1, 1]) {
    addTendril(headRig, [[side * 0.38, 0.22, 0], [side * 0.7, 0.32, 0.02], [side * 0.9, 0.15, -0.07]], 0.14, 0x755850, 81 + side);
    addOrganicPart(headRig, [side * 0.2, -0.6, -0.12], [0.085, 0.1, 0.045], 0xc8aaa0, 86 + side, 0.06);
  }

  const arms: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const shoulder = new THREE.Group(); shoulder.position.set(side * 0.82, 2.98, -0.02); rig.add(shoulder);
    addTendril(shoulder, [[0, 0, 0], [side * 0.18, -0.34, -0.05], [side * 0.22, -0.76, -0.2], [side * 0.31, -1.22, -0.28]], 0.22, 0x6a514d, 93 + side);
    addTendril(shoulder, [[side * 0.31, -1.12, -0.28], [side * 0.42, -1.38, -0.38]], 0.14, 0x80605a, 97 + side);
    for (let finger = -1; finger <= 1; finger++) {
      addTendril(shoulder, [[side * 0.4, -1.38, -0.38], [side * (0.43 + finger * 0.08), -1.63, -0.42], [side * (0.48 + finger * 0.13), -1.78, -0.48]], 0.052, 0x38272d, 101 + side * 4 + finger);
    }
    arms.push(shoulder);
  }

  const legs: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const leg = new THREE.Group(); leg.position.set(side * 0.42, 1.0, 0.08); rig.add(leg);
    addTendril(leg, [[0, 0, 0], [side * 0.04, -0.34, -0.05], [side * 0.06, -0.8, -0.18], [side * 0.12, -1.15, -0.29]], 0.28, 0x514041, 111 + side);
    addOrganicPart(leg, [side * 0.14, -1.24, -0.42], [0.26, 0.19, 0.38], 0x211a21, 117 + side, 0.08, 0.35);
    addTendril(leg, [[-side * 0.08, -1.25, -0.44], [-side * 0.12, -1.47, -0.52]], 0.055, 0x211a21, 121 + side);
    legs.push(leg);
  }
  addTendril(rig, [[0, 1.72, 0.42], [0.03, 1.3, 0.95], [0.2, 1.12, 1.38], [0.34, 1.46, 1.65]], 0.095, 0x5b4146, 131);
  for (let i = 0; i < 9; i++) {
    const z = -0.38 + i * 0.17;
    addTendril(rig, [[0, 3.18 - i * 0.15, z], [0, 3.45 - i * 0.15, z + 0.05], [0.03, 3.68 - i * 0.15, z + 0.12]], 0.075, 0x32252d, 141 + i).material = hornMat;
  }
  root.userData.rig = rig; root.userData.head = headRig; root.userData.arms = arms; root.userData.legs = legs;
  root.userData.kind = "demon-cow"; root.userData.baseHeight = 5.1;
  return root;
}

export function createNightCreature(kind: CreatureKind, seed: number): THREE.Group {
  if (kind === "demon-cow") return createDemonCow();
  const root = new THREE.Group(); root.name = kind;
  const rig = new THREE.Group(); root.add(rig);
  const palette: Record<CreatureKind, { skin: number; accent: number; eyes: number; scale: number }> = {
    "demon-cow": { skin: 0x614a46, accent: 0x33242c, eyes: 0xff2118, scale: 1.9 },
    "factory-stalker": { skin: 0x77716d, accent: 0x272b30, eyes: 0xd5c28a, scale: 1.5 },
    "frost-crawler": { skin: 0x8db5c7, accent: 0x42677d, eyes: 0x8cf4ff, scale: 1.28 },
    "pord-core": { skin: 0x7753a2, accent: 0x34234e, eyes: 0xffe1a4, scale: 2.15 },
    "time-eater": { skin: 0x66637d, accent: 0x22233e, eyes: 0xaec3ff, scale: 1.85 },
    "blind-astronomer": { skin: 0x4a426f, accent: 0x241c46, eyes: 0xe8d2b7, scale: 2.1 },
    "root-stalker": { skin: 0x557957, accent: 0x273d2a, eyes: 0xb4ff82, scale: 1.55 },
    "root-warden": { skin: 0x446a48, accent: 0x1e3724, eyes: 0xffc57a, scale: 2.25 },
  };
  const spec = palette[kind], boss = kind === "pord-core" || kind === "blind-astronomer" || kind === "root-warden";
  const torsoHeight = boss ? 1.65 : 1.28;
  const torso = addOrganicPart(rig, [0, torsoHeight + 0.72, 0], [boss ? 0.72 : 0.46, torsoHeight, boss ? 0.43 : 0.3], spec.skin, seed, 0.24, 0.86);
  torso.material = skinMaterial(spec.skin, 0.83);
  addOrganicPart(rig, [0, torsoHeight * 2 + 0.9, -0.02], [boss ? 0.5 : 0.34, boss ? 0.62 : 0.46, boss ? 0.4 : 0.31], spec.accent, seed + 2, 0.2, 0.72);
  addOrganicPart(rig, [0, torsoHeight + 0.08, 0.05], [boss ? 0.56 : 0.38, 0.48, boss ? 0.4 : 0.26], spec.accent, seed + 4, 0.21, 0.88);
  const headY = torsoHeight * 2 + 0.93;
  for (const side of [-1, 1]) addEye(rig, [side * (boss ? 0.31 : 0.22), headY + 0.07, -0.3], spec.eyes, seed + 10 + side);

  const limbGroups: THREE.Group[] = [];
  const armCount = kind === "time-eater" || kind === "root-warden" ? 4 : 2;
  for (let i = 0; i < armCount; i++) {
    const side = i % 2 === 0 ? -1 : 1, layer = Math.floor(i / 2);
    const arm = new THREE.Group();
    arm.position.set(side * (boss ? 0.62 : 0.39), torsoHeight * 2 + 0.52 - layer * 0.23, layer * 0.09); rig.add(arm);
    const reach = boss ? 1.65 : 1.28;
    addTendril(arm, [[0, 0, 0], [side * 0.16, -0.32, -0.04], [side * 0.25, -0.8, -0.18], [side * 0.43, -reach, -0.3]], boss ? 0.19 : 0.13, spec.skin, seed + 20 + i);
    for (let finger = 0; finger < 4; finger++) {
      const fan = (finger - 1.5) * 0.1;
      addTendril(arm, [[side * 0.43, -reach, -0.3], [side * (0.48 + fan), -reach - 0.25, -0.37], [side * (0.55 + fan * 2), -reach - 0.43, -0.48]], 0.035, spec.accent, seed + 40 + i * 5 + finger);
    }
    limbGroups.push(arm);
  }

  const legs: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const leg = new THREE.Group(); leg.position.set(side * 0.23, 0.9, 0.02); rig.add(leg);
    addTendril(leg, [[0, 0, 0], [side * 0.04, -0.3, 0.02], [side * 0.08, -0.72, -0.12], [side * 0.1, -1.05, -0.24]], 0.16, spec.skin, seed + 70 + side);
    addOrganicPart(leg, [side * 0.1, -1.13, -0.3], [0.16, 0.12, 0.22], spec.accent, seed + 78 + side, 0.12, 0.6);
    legs.push(leg);
  }

  if (kind === "frost-crawler") {
    for (const side of [-1, 1]) addTendril(rig, [[side * 0.24, 2.1, -0.1], [side * 0.62, 2.4, -0.5], [side * 0.9, 2.08, -0.9]], 0.11, 0xa7edff, seed + 83 + side);
    addOrganicPart(rig, [0, 2.9, -0.27], [0.28, 0.4, 0.19], 0xc8f8ff, seed + 86, 0.18, 0.28);
  } else if (kind === "time-eater") {
    for (let i = 0; i < 4; i++) {
      const angle = i / 4 * Math.PI * 2;
      addTendril(rig, [[0, 2.1, 0], [Math.cos(angle) * 0.72, 2.75, Math.sin(angle) * 0.72], [Math.cos(angle) * 1.2, 3.2, Math.sin(angle) * 1.25]], 0.1, spec.accent, seed + 90 + i);
    }
    addOrganicPart(rig, [0, 3.25, -0.06], [0.38, 0.19, 0.33], spec.skin, seed + 96, 0.27, 0.7);
  } else if (kind === "root-stalker" || kind === "root-warden") {
    for (let i = 0; i < 7; i++) {
      const angle = i / 7 * Math.PI * 2;
      addTendril(rig, [[Math.cos(angle) * 0.18, 1.6, Math.sin(angle) * 0.18], [Math.cos(angle) * 0.62, 1.1 + (i % 2) * 0.3, Math.sin(angle) * 0.62], [Math.cos(angle) * (boss ? 1.9 : 1.3), 0.35, Math.sin(angle) * (boss ? 1.9 : 1.3)]], boss ? 0.16 : 0.1, spec.accent, seed + 100 + i);
    }
    for (let i = 0; i < 5; i++) addTendril(rig, [[0, 2.3 + i * 0.15, 0.22], [0, 2.6 + i * 0.15, 0.42], [0.06, 2.92 + i * 0.15, 0.56]], 0.07, spec.accent, seed + 120 + i);
  } else if (kind === "blind-astronomer") {
    for (const side of [-1, 1]) addTendril(rig, [[side * 0.22, headY + 0.34, 0], [side * 0.55, headY + 0.7, 0.02], [side * 0.82, headY + 1.05, -0.04]], 0.13, spec.accent, seed + 140 + side);
    addTendril(rig, [[-0.45, headY + 0.13, -0.2], [0, headY - 0.05, -0.45], [0.45, headY + 0.13, -0.2]], 0.06, 0xdbc89f, seed + 145);
  }

  root.userData.rig = rig; root.userData.arms = limbGroups; root.userData.legs = legs;
  root.userData.kind = kind; root.userData.baseHeight = boss ? 5 : 3.6;
  root.scale.setScalar(spec.scale);
  return root;
}

export function createPortalVisual(color: THREE.ColorRepresentation, radius = 3.4) {
  const root = new THREE.Group(), baseColor = new THREE.Color(color);
  const vertexShader = [
    "varying vec2 vUv;",
    "void main() {",
    "  vUv = uv;",
    "  vec4 world = modelMatrix * vec4(position, 1.0);",
    "  gl_Position = projectionMatrix * viewMatrix * world;",
    "}",
  ].join("\n");
  const fragmentShader = [
    "uniform float uTime;",
    "uniform vec3 uColor;",
    "uniform float uStrength;",
    "varying vec2 vUv;",
    "void main() {",
    "  vec2 p = vUv - 0.5;",
    "  float r = length(p);",
    "  float a = atan(p.y, p.x);",
    "  float swirl = sin(a * 9.0 + r * 36.0 - uTime * 1.7) * 0.5 + 0.5;",
    "  float wave = sin(r * 74.0 - uTime * 2.2 + a * 4.0) * 0.5 + 0.5;",
    "  float veins = smoothstep(0.58, 0.96, swirl * 0.62 + wave * 0.38);",
    "  float edge = smoothstep(0.49, 0.34, r);",
    "  float rim = smoothstep(0.48, 0.43, r) * smoothstep(0.33, 0.43, r);",
    "  float alpha = edge * (0.13 + veins * 0.58) * uStrength;",
    "  vec3 col = mix(uColor * 0.18, uColor * (0.72 + veins * 1.4), edge);",
    "  col += uColor * rim * 2.3;",
    "  gl_FragColor = vec4(col, alpha + rim * 0.5);",
    "  #include <tonemapping_fragment>",
    "  #include <colorspace_fragment>",
    "}",
  ].join("\n");
  const portalMaterial = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uColor: { value: baseColor }, uStrength: { value: 1 } },
    vertexShader, fragmentShader, transparent: true, depthWrite: false,
    side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  });
  const membrane = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2.5, 2, 2), portalMaterial);
  membrane.position.z = -0.05; root.add(membrane);
  const halo = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.79, 0.12, 24, 128),
    new THREE.MeshStandardMaterial({ color: baseColor, emissive: baseColor, emissiveIntensity: 2.4, metalness: 0.75, roughness: 0.2 }));
  root.add(halo);
  const outer = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.94, 0.035, 12, 128),
    new THREE.MeshBasicMaterial({ color: baseColor, transparent: true, opacity: 0.72 }));
  root.add(outer);
  const crown = new THREE.Mesh(
    createTaperedOrganicTube([
      new THREE.Vector3(-radius * 0.88, -radius * 0.96, 0),
      new THREE.Vector3(-radius * 1.2, -radius * 0.25, 0),
      new THREE.Vector3(-radius * 0.78, radius * 0.6, 0),
      new THREE.Vector3(0, radius * 1.22, 0),
      new THREE.Vector3(radius * 0.78, radius * 0.6, 0),
      new THREE.Vector3(radius * 1.2, -radius * 0.25, 0),
      new THREE.Vector3(radius * 0.88, -radius * 0.96, 0),
    ], 0.09, 241, 10, 72, false),
    new THREE.MeshStandardMaterial({ color: baseColor, emissive: baseColor, emissiveIntensity: 0.8, metalness: 0.7, roughness: 0.25 }),
  );
  crown.position.z = 0.12; root.add(crown);
  const light = new THREE.PointLight(baseColor, 22, radius * 9, 1.65);
  light.position.set(0, 0, 1.4); root.add(light);
  root.userData.shader = portalMaterial; root.userData.ring = halo; root.userData.outer = outer; root.userData.light = light;
  return root;
}

export function createTerrain(size: number, colorA: number, colorB: number, seed = 3) {
  const segments = 80, positions: number[] = [], colors: number[] = [], indices: number[] = [];
  const a = new THREE.Color(colorA), b = new THREE.Color(colorB);
  for (let z = 0; z <= segments; z++) {
    for (let x = 0; x <= segments; x++) {
      const u = x / segments, v = z / segments;
      const px = (u - 0.5) * size, pz = (v - 0.5) * size;
      const wave = Math.sin(px * 0.22 + seed) * Math.cos(pz * 0.17 - seed * 0.4);
      const ridge = Math.sin(px * 0.055 + pz * 0.08 + seed) * 1.35;
      const detail = (seededNoise(x * 0.65, z * 0.65, seed) - 0.5) * 0.35;
      positions.push(px, wave * 0.75 + ridge + detail, pz);
      const c = a.clone().lerp(b, THREE.MathUtils.clamp(0.28 + wave * 0.17 + detail * 0.5, 0, 1));
      colors.push(c.r, c.g, c.b);
    }
  }
  const row = segments + 1;
  for (let z = 0; z < segments; z++) for (let x = 0; x < segments; x++) {
    const i = z * row + x; indices.push(i, i + row, i + 1, i + row, i + row + 1, i + 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices); geometry.computeVertexNormals(); return geometry;
}

export function createTree(parent: THREE.Object3D, x: number, z: number, height: number, seed: number, color: number) {
  const bark = new THREE.MeshStandardMaterial({ color, vertexColors: true, roughness: 0.94, metalness: 0.02 });
  const leaves = new THREE.MeshStandardMaterial({ color, roughness: 0.9, vertexColors: true });
  const trunk = new THREE.Mesh(
    createTaperedOrganicTube([
      new THREE.Vector3(x, 0, z),
      new THREE.Vector3(x + Math.sin(seed) * 0.6, height * 0.32, z + Math.cos(seed) * 0.45),
      new THREE.Vector3(x + Math.sin(seed + 1) * 1.0, height * 0.72, z + Math.cos(seed + 1) * 0.75),
      new THREE.Vector3(x + Math.sin(seed + 2) * 1.1, height, z + Math.cos(seed + 2) * 0.8),
    ], height * 0.075, seed, 14, 48, true), bark);
  trunk.castShadow = true; trunk.receiveShadow = true; parent.add(trunk);
  for (let branch = 0; branch < 6; branch++) {
    const angle = branch / 6 * Math.PI * 2 + seed;
    const startY = height * (0.42 + (branch % 3) * 0.12), reach = height * (0.24 + (branch % 2) * 0.07);
    const endX = x + Math.cos(angle) * reach, endZ = z + Math.sin(angle) * reach;
    const branchMesh = new THREE.Mesh(
      createTaperedOrganicTube([
        new THREE.Vector3(x, startY, z),
        new THREE.Vector3(x + Math.cos(angle) * reach * 0.45, startY + reach * 0.28, z + Math.sin(angle) * reach * 0.45),
        new THREE.Vector3(endX, startY + reach * 0.7, endZ),
      ], height * 0.028, seed + branch, 9, 20, true), bark);
    branchMesh.castShadow = true; parent.add(branchMesh);
    const crown = new THREE.Mesh(createOrganicGeometry(height * 0.24, height * 0.26, height * 0.23, seed + branch * 7, 34, 24, 0.22), leaves);
    crown.position.set(endX, startY + reach * 0.65, endZ);
    crown.castShadow = true; crown.receiveShadow = true; parent.add(crown);
  }
  return trunk;
}
