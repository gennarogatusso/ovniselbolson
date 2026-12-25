import { useEffect, useRef } from "react";
// @ts-ignore -- Three.js está disponible en runtime y se usa con la API de módulos del paquete.
import * as THREE from "three";
import type { SkinnyBobFrameState } from "./CampingBasementSkinnyBobOverlay";

type V3 = [number, number, number];
export type JeffWeaponImpactMaterial = "soil" | "concrete" | "metal" | "wood";

export type JeffSG553FrameState = {
  active: boolean;
  droppedVisible: boolean;
  equipped: boolean;
  aiming: boolean;
  pickupStartedAt: number;
  pickupComplete: boolean;
  pickupStartPosition: V3;
  pickupStartYaw: number;
  shotAt: number;
  shotFrom: V3;
  shotTo: V3;
  shotHit: boolean;
  impactNormal: V3;
  impactMaterial: JeffWeaponImpactMaterial;
  bullets: number;
  reserve: number;
  reloading: boolean;
  reloadStartedAt: number;
  walkBlend: number;
  dropLocalPosition: V3;
  dropYaw: number;
};

type Props = {
  frameRef: { current: SkinnyBobFrameState };
  weaponRef: { current: JeffSG553FrameState };
};

const clamp = (value: number, minimum: number, maximum: number) =>
  Math.max(minimum, Math.min(maximum, value));

const smooth01 = (value: number) => {
  const t = clamp(value, 0, 1);
  return t * t * (3 - 2 * t);
};

function makeFabricTexture(kind: "polymer" | "metal" | "rubber" | "cloth") {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const context = canvas.getContext("2d");
  if (!context) return null;

  const base = kind === "metal" ? [70, 79, 84] :
    kind === "rubber" ? [22, 27, 28] :
    kind === "cloth" ? [48, 55, 47] : [29, 35, 36];
  context.fillStyle = "rgb(" + base.join(",") + ")";
  context.fillRect(0, 0, 256, 256);

  let seed = kind === "metal" ? 55311 : kind === "rubber" ? 55312 : kind === "cloth" ? 55313 : 55314;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let index = 0; index < 5200; index++) {
    const x = random() * 256;
    const y = random() * 256;
    const alpha = kind === "metal" ? 0.04 + random() * 0.13 : 0.035 + random() * 0.09;
    const shade = Math.floor(90 + random() * 130);
    context.fillStyle = "rgba(" + shade + "," + shade + "," + shade + "," + alpha + ")";
    if (kind === "metal") {
      context.fillRect(x, y, 1 + random() * 8, 0.35 + random() * 0.7);
    } else {
      context.fillRect(x, y, 0.7 + random() * 1.4, 0.7 + random() * 1.4);
    }
  }
  if (kind === "metal") {
    for (let line = 0; line < 85; line++) {
      const y = random() * 256;
      context.strokeStyle = "rgba(220,230,233," + (0.025 + random() * 0.045) + ")";
      context.lineWidth = 0.3 + random() * 0.8;
      context.beginPath();
      context.moveTo(random() * 256, y);
      context.lineTo(random() * 256, y + (random() - 0.5) * 1.8);
      context.stroke();
    }
  } else if (kind === "cloth") {
    for (let line = 0; line < 42; line++) {
      const y = line * 6.2;
      context.strokeStyle = "rgba(190,184,145,0.035)";
      context.lineWidth = 1;
      context.beginPath();
      context.moveTo(0, y);
      context.lineTo(256, y + 7);
      context.stroke();
    }
  } else if (kind === "rubber") {
    for (let line = 0; line < 22; line++) {
      const y = line * 12;
      context.strokeStyle = "rgba(0,0,0,0.17)";
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(0, y);
      context.lineTo(256, y + 12);
      context.stroke();
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2.2, 1.4);
  texture.anisotropy = 4;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function buildSg553Materials() {
  const polymerTexture = makeFabricTexture("polymer");
  const metalTexture = makeFabricTexture("metal");
  const rubberTexture = makeFabricTexture("rubber");
  const clothTexture = makeFabricTexture("cloth");

  const polymer = new THREE.MeshStandardMaterial({
    color: 0x899092,
    map: polymerTexture ?? undefined,
    roughness: 0.73,
    metalness: 0.10,
  });
  const darkPolymer = new THREE.MeshStandardMaterial({
    color: 0x535b5e,
    map: polymerTexture ?? undefined,
    roughness: 0.82,
    metalness: 0.06,
  });
  const steel = new THREE.MeshStandardMaterial({
    color: 0x9aa4a8,
    map: metalTexture ?? undefined,
    roughness: 0.31,
    metalness: 0.84,
  });
  const darkSteel = new THREE.MeshStandardMaterial({
    color: 0x49545a,
    map: metalTexture ?? undefined,
    roughness: 0.39,
    metalness: 0.78,
  });
  const blackSteel = new THREE.MeshStandardMaterial({
    color: 0x292f32,
    map: metalTexture ?? undefined,
    roughness: 0.42,
    metalness: 0.73,
  });
  const rubber = new THREE.MeshStandardMaterial({
    color: 0x41484a,
    map: rubberTexture ?? undefined,
    roughness: 0.94,
    metalness: 0.02,
  });
  const glove = new THREE.MeshStandardMaterial({
    color: 0x73786e,
    map: clothTexture ?? undefined,
    roughness: 0.91,
    metalness: 0.01,
  });
  const sleeve = new THREE.MeshStandardMaterial({
    color: 0x9a987e,
    map: clothTexture ?? undefined,
    roughness: 0.96,
    metalness: 0.0,
  });
  const lens = new THREE.MeshPhysicalMaterial({
    color: 0x54716e,
    roughness: 0.12,
    metalness: 0.34,
    transparent: true,
    opacity: 0.78,
    clearcoat: 0.9,
    clearcoatRoughness: 0.08,
  });
  const markingCanvas = document.createElement("canvas");
  markingCanvas.width = 512;
  markingCanvas.height = 128;
  const markingContext = markingCanvas.getContext("2d");
  if (markingContext) {
    markingContext.clearRect(0, 0, 512, 128);
    markingContext.fillStyle = "rgba(220,225,222,0.92)";
    markingContext.font = "bold 37px Arial";
    markingContext.fillText("SIG 553", 12, 49);
    markingContext.fillStyle = "rgba(170,180,180,0.76)";
    markingContext.font = "18px Arial";
    markingContext.fillText("5.56 x 45 mm  /  SWISS", 14, 80);
    markingContext.strokeStyle = "rgba(190,200,196,0.45)";
    markingContext.lineWidth = 2;
    markingContext.strokeRect(5, 7, 492, 104);
  }
  const markingTexture = new THREE.CanvasTexture(markingCanvas);
  markingTexture.colorSpace = THREE.SRGBColorSpace;
  const marking = new THREE.MeshBasicMaterial({
    map: markingTexture,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  return {
    polymer, darkPolymer, steel, darkSteel, blackSteel, rubber, glove, sleeve,
    lens, marking,
    textures: [polymerTexture, metalTexture, rubberTexture, clothTexture, markingTexture].filter(Boolean) as THREE.Texture[],
    materials: [polymer, darkPolymer, steel, darkSteel, blackSteel, rubber, glove, sleeve, lens, marking],
  };
}

function addProfile(
  group: THREE.Group,
  points: Array<[number, number]>,
  zStart: number,
  zEnd: number,
  material: THREE.Material,
  bevel = 0.004,
) {
  const shape = new THREE.Shape();
  shape.moveTo(points[0]![0], points[0]![1]);
  for (let index = 1; index < points.length; index++) shape.lineTo(points[index]![0], points[index]![1]);
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: zEnd - zStart,
    steps: 1,
    bevelEnabled: bevel > 0,
    bevelSegments: 2,
    bevelSize: bevel,
    bevelThickness: bevel,
    curveSegments: 4,
  });
  geometry.translate(0, 0, zStart);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function addLathedBarrel(
  group: THREE.Group,
  profile: Array<[number, number]>,
  center: V3,
  material: THREE.Material,
  radialSegments = 16,
) {
  const geometry = new THREE.LatheGeometry(
    profile.map(([radius, height]) => new THREE.Vector2(radius, height)),
    radialSegments,
  );
  geometry.rotateX(Math.PI / 2);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(center[0], center[1], center[2]);
  group.add(mesh);
  return mesh;
}

function addTubeLine(
  group: THREE.Group,
  points: V3[],
  radius: number,
  material: THREE.Material,
  tubularSegments = 22,
  radialSegments = 8,
) {
  const curve = new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(...point)));
  const geometry = new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, false);
  const mesh = new THREE.Mesh(geometry, material);
  group.add(mesh);
  return mesh;
}

function createSg553Model(materials: ReturnType<typeof buildSg553Materials>) {
  const rifle = new THREE.Group();
  const arms = new THREE.Group();
  const m = materials;

  // Receptor superior: perfil con rebajes, biseles y la silueta escalonada propia del SG 553.
  addProfile(rifle, [
    [-0.069, 0.045], [-0.061, 0.093], [-0.039, 0.119], [0.044, 0.116],
    [0.069, 0.090], [0.067, 0.025], [0.046, -0.004], [-0.046, -0.004],
    [-0.068, 0.015],
  ], -0.245, 0.205, m.darkSteel, 0.008);
  addProfile(rifle, [
    [-0.054, 0.088], [-0.047, 0.122], [0.044, 0.122], [0.056, 0.088],
    [0.049, 0.064], [-0.049, 0.064],
  ], -0.212, 0.194, m.steel, 0.004);
  addProfile(rifle, [
    [-0.054, 0.020], [-0.048, -0.046], [-0.019, -0.076],
    [0.031, -0.068], [0.050, -0.025], [0.045, 0.023],
  ], -0.190, 0.144, m.blackSteel, 0.006);

  // Guardamanos facetado con ranuras laterales y carriles de accesorios.
  addProfile(rifle, [
    [-0.070, -0.008], [-0.075, 0.047], [-0.059, 0.083],
    [-0.044, 0.094], [0.044, 0.094], [0.059, 0.083],
    [0.075, 0.047], [0.070, -0.008], [0.048, -0.031],
    [-0.048, -0.031],
  ], -0.612, -0.235, m.polymer, 0.007);
  addProfile(rifle, [
    [-0.075, 0.076], [-0.061, 0.100], [0.061, 0.100],
    [0.075, 0.076], [0.057, 0.061], [-0.057, 0.061],
  ], -0.605, -0.225, m.darkSteel, 0.004);

  // Ranuras de refrigeración con interior metálico oscuro, a ambos lados del guardamanos.
  for (const side of [-1, 1]) {
    for (let index = 0; index < 9; index++) {
      const z = -0.56 + index * 0.036;
      addProfile(rifle, [
        [-0.006, -0.010], [0.006, -0.010], [0.009, 0.008],
        [-0.009, 0.008],
      ], z, z + 0.017, m.blackSteel, 0.002).position.x = side * 0.073;
    }
    addProfile(rifle, [
      [-0.012, -0.018], [0.012, -0.018], [0.018, 0.018],
      [-0.018, 0.018],
    ], -0.584, -0.272, m.darkSteel, 0.003).position.x = side * 0.076;

    // Carril lateral Picatinny con dientes separados y geometría biselada.
    addProfile(rifle, [
      [-0.009, -0.015], [0.009, -0.015], [0.013, 0.015], [-0.013, 0.015],
    ], -0.58, -0.25, m.blackSteel, 0.002).position.x = side * 0.083;
    for (let tooth = 0; tooth < 17; tooth++) {
      const z = -0.565 + tooth * 0.018;
      addProfile(rifle, [
        [-0.011, -0.012], [0.011, -0.012], [0.008, 0.018], [-0.008, 0.018],
      ], z, z + 0.008, m.steel, 0.0015).position.x = side * 0.088;
    }
  }

  // Cañón y bloque de gases, con secciones escalonadas y boca perforada.
  addLathedBarrel(rifle, [
    [0.0, -0.178], [0.010, -0.178], [0.013, -0.150],
    [0.012, 0.150], [0.009, 0.178], [0.0, 0.178],
  ], [0, 0.039, -0.760], m.blackSteel, 18);
  addLathedBarrel(rifle, [
    [0.0, -0.060], [0.020, -0.060], [0.022, -0.038],
    [0.018, 0.038], [0.020, 0.060], [0.0, 0.060],
  ], [0, 0.040, -0.615], m.darkSteel, 16);
  addLathedBarrel(rifle, [
    [0.0, -0.053], [0.019, -0.053], [0.022, -0.040],
    [0.022, 0.042], [0.018, 0.053], [0.0, 0.053],
  ], [0, 0.040, -0.946], m.steel, 16);
  addLathedBarrel(rifle, [
    [0.0, -0.047], [0.013, -0.047], [0.014, -0.026],
    [0.014, 0.026], [0.0, 0.047],
  ], [0, 0.040, -0.947], m.blackSteel, 16);
  for (let port = 0; port < 6; port++) {
    const angle = port * Math.PI / 3;
    const slot = addProfile(rifle, [
      [-0.004, -0.012], [0.004, -0.012], [0.004, 0.012], [-0.004, 0.012],
    ], -0.966, -0.951, m.blackSteel, 0.001);
    slot.position.set(Math.cos(angle) * 0.0175, 0.04 + Math.sin(angle) * 0.0175, 0);
  }

  // Mira delantera, bloque de toma de gases y pequeñas fijaciones.
  addProfile(rifle, [
    [-0.031, 0.081], [-0.026, 0.128], [-0.012, 0.155],
    [0.012, 0.155], [0.026, 0.128], [0.031, 0.081],
    [0.020, 0.064], [-0.020, 0.064],
  ], -0.702, -0.657, m.blackSteel, 0.003);
  addProfile(rifle, [
    [-0.018, 0.151], [-0.010, 0.183], [0.010, 0.183],
    [0.018, 0.151], [0.010, 0.143], [-0.010, 0.143],
  ], -0.686, -0.673, m.steel, 0.0015);
  for (const side of [-1, 1]) {
    for (let index = 0; index < 5; index++) {
      const z = -0.18 + index * 0.069;
      const screw = new THREE.Mesh(
        new THREE.CylinderGeometry(0.006, 0.006, 0.004, 10),
        m.steel,
      );
      screw.rotation.x = Math.PI / 2;
      screw.position.set(side * 0.071, 0.045, z);
      rifle.add(screw);
    }
  }

  // Riel superior con dientes independientes, no una barra lisa.
  addProfile(rifle, [
    [-0.034, 0.111], [-0.027, 0.135], [0.027, 0.135], [0.034, 0.111],
  ], -0.565, 0.215, m.blackSteel, 0.003);
  for (let tooth = 0; tooth < 39; tooth++) {
    const z = -0.548 + tooth * 0.019;
    addProfile(rifle, [
      [-0.033, 0.132], [-0.028, 0.148], [0.028, 0.148], [0.033, 0.132],
    ], z, z + 0.009, m.steel, 0.0018);
  }

  // Montura baja del accesorio. La mira óptica compacta anterior se retira:
  // el visor telescópico completo ahora se representa como una óptica 3D en el POV.
  addProfile(rifle, [
    [-0.044, 0.128], [-0.038, 0.153], [0.038, 0.153],
    [0.044, 0.128], [0.032, 0.118], [-0.032, 0.118],
  ], -0.16, -0.045, m.darkSteel, 0.003);

  // Culata plegable, carriles de apoyo y cantonera de goma con estrías.
  addProfile(rifle, [
    [-0.047, 0.070], [-0.058, 0.038], [-0.053, -0.018],
    [-0.031, -0.042], [-0.020, -0.022], [-0.027, 0.052],
  ], 0.160, 0.580, m.darkSteel, 0.005);
  addProfile(rifle, [
    [0.047, 0.070], [0.058, 0.038], [0.053, -0.018],
    [0.031, -0.042], [0.020, -0.022], [0.027, 0.052],
  ], 0.160, 0.580, m.darkSteel, 0.005);
  addProfile(rifle, [
    [-0.048, 0.055], [-0.042, 0.098], [0.042, 0.098],
    [0.048, 0.055], [0.027, 0.036], [-0.027, 0.036],
  ], 0.200, 0.495, m.polymer, 0.005);
  addProfile(rifle, [
    [-0.062, -0.040], [-0.055, 0.085], [-0.045, 0.112],
    [0.045, 0.112], [0.055, 0.085], [0.062, -0.040],
    [0.040, -0.065], [-0.040, -0.065],
  ], 0.555, 0.625, m.rubber, 0.009);
  for (let rib = 0; rib < 7; rib++) {
    addProfile(rifle, [
      [-0.050, -0.035], [0.050, -0.035], [0.050, -0.027], [-0.050, -0.027],
    ], 0.557 + rib * 0.009, 0.563 + rib * 0.009, m.blackSteel, 0.001);
  }
  addProfile(rifle, [
    [-0.034, 0.083], [-0.027, 0.110], [0.027, 0.110],
    [0.034, 0.083], [0.021, 0.071], [-0.021, 0.071],
  ], 0.205, 0.470, m.rubber, 0.004);

  // Empuñadura de polímero inclinada, con textura y estrías antideslizantes.
  addProfile(rifle, [
    [-0.044, -0.050], [-0.022, -0.083], [-0.006, -0.192],
    [0.012, -0.242], [0.051, -0.236], [0.060, -0.194],
    [0.042, -0.080], [0.047, -0.048],
  ], 0.064, 0.218, m.darkPolymer, 0.008);
  for (let groove = 0; groove < 8; groove++) {
    const y = -0.098 - groove * 0.016;
    addProfile(rifle, [
      [-0.002, -0.003], [0.042, -0.003], [0.044, 0.003], [-0.002, 0.003],
    ], 0.070, 0.213, m.blackSteel, 0.001).position.y = y;
  }

  // Cargador curvo de 5.56 mm, con nervaduras y talón reforzado.
  addProfile(rifle, [
    [-0.044, -0.058], [-0.037, -0.105], [-0.029, -0.176],
    [-0.017, -0.261], [0.003, -0.316], [0.036, -0.329],
    [0.055, -0.308], [0.051, -0.270], [0.039, -0.180],
    [0.028, -0.098], [0.027, -0.058],
  ], -0.095, 0.035, m.darkSteel, 0.008);
  addProfile(rifle, [
    [-0.031, -0.096], [-0.025, -0.175], [-0.013, -0.263],
    [0.005, -0.312], [0.029, -0.312], [0.039, -0.281],
    [0.029, -0.180], [0.019, -0.100],
  ], -0.102, -0.094, m.blackSteel, 0.002);
  for (let rib = 0; rib < 6; rib++) {
    const y = -0.137 - rib * 0.026;
    addProfile(rifle, [
      [-0.037, -0.004], [0.034, -0.004], [0.034, 0.004], [-0.037, 0.004],
    ], -0.098, 0.038, m.steel, 0.001).position.y = y;
  }
  addProfile(rifle, [
    [-0.055, -0.305], [0.055, -0.305], [0.058, -0.335],
    [0.044, -0.348], [-0.043, -0.348], [-0.058, -0.334],
  ], -0.101, 0.041, m.rubber, 0.003);

  // Gatillo, guardamonte, palanca de seguro, manija de carga y deflector de vainas.
  addTubeLine(rifle, [
    [-0.014, -0.046, 0.075], [-0.021, -0.112, 0.068],
    [-0.010, -0.137, -0.005], [0.012, -0.127, -0.050],
    [0.018, -0.075, -0.062],
  ], 0.006, m.steel, 20, 7);
  addProfile(rifle, [
    [-0.024, -0.045], [-0.011, -0.058], [0.014, -0.058],
    [0.026, -0.045], [0.018, -0.025], [-0.018, -0.025],
  ], -0.065, 0.025, m.blackSteel, 0.003);
  addProfile(rifle, [
    [-0.040, 0.009], [-0.030, -0.005], [0.021, -0.005],
    [0.035, 0.008], [0.030, 0.027], [-0.035, 0.027],
  ], 0.025, 0.105, m.steel, 0.003);
  addTubeLine(rifle, [
    [0.078, 0.050, 0.045], [0.088, 0.055, 0.012],
    [0.084, 0.055, -0.035],
  ], 0.008, m.darkSteel, 14, 7);
  addProfile(rifle, [
    [0.067, 0.040], [0.087, 0.040], [0.090, 0.060], [0.067, 0.060],
  ], -0.120, -0.040, m.steel, 0.002);
  const markingPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(0.18, 0.045),
    m.marking,
  );
  markingPlane.position.set(0.070, 0.079, 0.020);
  markingPlane.rotation.y = Math.PI / 2;
  rifle.add(markingPlane);

  // Manos enguantadas y antebrazos: se ocultan cuando el arma está tirada.
  const handMaterial = m.glove;
  const sleeveMaterial = m.sleeve;
  addTubeLine(arms, [
    [0.35, -0.47, 0.50], [0.30, -0.38, 0.32],
    [0.22, -0.25, 0.18], [0.14, -0.13, 0.10],
  ], 0.063, sleeveMaterial, 22, 10);
  addProfile(arms, [
    [-0.078, -0.036], [-0.069, 0.028], [-0.035, 0.069],
    [0.040, 0.061], [0.073, 0.018], [0.059, -0.055],
    [0.014, -0.080], [-0.050, -0.068],
  ], 0.065, 0.185, handMaterial, 0.014).position.set(0.105, -0.095, 0.06);
  for (let finger = 0; finger < 4; finger++) {
    const z = 0.025 + finger * 0.030;
    addTubeLine(arms, [
      [0.155, -0.085, z], [0.179, -0.104, z + 0.010],
      [0.183, -0.151, z + 0.008], [0.157, -0.167, z + 0.012],
    ], 0.014, handMaterial, 12, 7);
  }
  addTubeLine(arms, [
    [0.092, -0.095, 0.033], [0.063, -0.109, 0.065],
    [0.058, -0.155, 0.076], [0.086, -0.166, 0.084],
  ], 0.016, handMaterial, 12, 7);
  // Mano de apoyo sobre el guardamanos.
  addTubeLine(arms, [
    [-0.42, -0.48, 0.03], [-0.31, -0.37, -0.08],
    [-0.18, -0.22, -0.24], [-0.10, -0.10, -0.37],
  ], 0.060, sleeveMaterial, 22, 10);
  addProfile(arms, [
    [-0.075, -0.052], [-0.064, 0.027], [-0.028, 0.068],
    [0.045, 0.057], [0.073, 0.012], [0.054, -0.060],
    [0.008, -0.083], [-0.050, -0.073],
  ], -0.433, -0.300, handMaterial, 0.014).position.set(-0.085, -0.093, -0.355);
  for (let finger = 0; finger < 4; finger++) {
    const x = -0.12 + finger * 0.029;
    addTubeLine(arms, [
      [x, -0.088, -0.340], [x - 0.012, -0.115, -0.298],
      [x - 0.010, -0.151, -0.288],
    ], 0.013, handMaterial, 10, 7);
  }
  addTubeLine(arms, [
    [-0.052, -0.100, -0.345], [-0.022, -0.119, -0.315],
    [-0.018, -0.157, -0.306],
  ], 0.015, handMaterial, 10, 7);

  // Costuras, refuerzos y tornillos de la culata y la montura.
  for (const side of [-1, 1]) {
    for (let screwIndex = 0; screwIndex < 6; screwIndex++) {
      const screw = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0045, 0.0045, 0.004, 10),
        m.steel,
      );
      screw.rotation.x = Math.PI / 2;
      screw.position.set(side * 0.070, 0.055, -0.16 + screwIndex * 0.055);
      rifle.add(screw);
    }
  }

  return { rifle, arms, muzzle: new THREE.Vector3(0, 0.040, -0.978) };
}

function createImpactEffect(
  scene: THREE.Scene,
  position: V3,
  normalValue: V3,
  materialKind: JeffWeaponImpactMaterial,
  createdAt: number,
) {
  const root = new THREE.Group();
  root.position.set(position[0], position[1], position[2]);
  const normal = new THREE.Vector3(...normalValue).normalize();
  root.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);

  const isMetal = materialKind === "metal";
  const tint = isMetal ? 0xffb66d : materialKind === "wood" ? 0xb58a57 : 0xa9a59a;
  const decalMaterial = new THREE.MeshBasicMaterial({
    color: isMetal ? 0x292b2b : materialKind === "wood" ? 0x47382d : 0x41413d,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const decal = new THREE.Mesh(new THREE.CircleGeometry(0.032, 10), decalMaterial);
  decal.position.z = 0.002;
  root.add(decal);

  const sparkMaterial = new THREE.LineBasicMaterial({
    color: tint,
    transparent: true,
    opacity: isMetal ? 0.92 : 0.42,
  });
  const particleLines: THREE.Line[] = [];
  const particleVelocities: THREE.Vector3[] = [];
  const count = isMetal ? 11 : materialKind === "wood" ? 8 : 12;
  for (let index = 0; index < count; index++) {
    const angle = (index / count) * Math.PI * 2 + Math.random() * 0.24;
    const speed = (isMetal ? 2.1 : 0.9) + Math.random() * (isMetal ? 2.7 : 1.35);
    const vector = new THREE.Vector3(
      Math.cos(angle) * speed,
      (0.5 + Math.random() * 1.5) * (isMetal ? 1.25 : 0.65),
      Math.sin(angle) * speed,
    );
    const points = [
      new THREE.Vector3(0, 0, 0.006),
      vector.clone().multiplyScalar(0.045).add(new THREE.Vector3(0, 0, 0.006)),
    ];
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), sparkMaterial.clone());
    root.add(line);
    particleLines.push(line);
    particleVelocities.push(vector);
  }

  scene.add(root);
  return { root, particleLines, particleVelocities, createdAt, decalMaterial };
}

function createScopeOverlay() {
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1.78, 1.78, 1, -1, 0.01, 20);
  camera.position.set(0, 0, 10);
  camera.lookAt(0, 0, 0);
  scene.add(new THREE.AmbientLight(0xcbd5dc, 1.35));
  const key = new THREE.DirectionalLight(0xe4ebef, 1.75);
  key.position.set(-2.2, 3.2, 4.0);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x8b9ca4, 1.2);
  rim.position.set(2.8, -1.4, 2.0);
  scene.add(rim);

  const maskMaterial = new THREE.ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uAspect: { value: 16 / 9 },
      uFade: { value: 0 },
      uRadius: { value: 0.855 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform float uAspect;
      uniform float uFade;
      uniform float uRadius;
      void main() {
        // UV a unidades de pantalla: el diámetro del hueco coincide con el lente
        // de 0.842 unidades y permanece circular en cualquier relación de aspecto.
        vec2 p = (vUv - vec2(0.5)) * vec2(uAspect * 2.0, 2.0);
        float d = length(p);
        float edge = smoothstep(uRadius - 0.012, uRadius + 0.012, d);
        gl_FragColor = vec4(vec3(0.002, 0.003, 0.005), edge * uFade);
      }
    `,
  });
  const mask = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), maskMaterial);
  mask.scale.x = 16 / 9;
  mask.position.z = -0.25;
  mask.renderOrder = 0;
  scene.add(mask);

  const housing = new THREE.Group();
  // El aro óptico conserva proporciones circulares; las alas laterales ya aportan
  // el ancho extra de la carcasa sin deformar el lente.
  scene.add(housing);
  const black = new THREE.MeshStandardMaterial({
    color: 0x121719, roughness: 0.38, metalness: 0.82,
    transparent: true, opacity: 0, depthWrite: false,
  });
  const dark = new THREE.MeshStandardMaterial({
    color: 0x2a3338, roughness: 0.30, metalness: 0.88,
    transparent: true, opacity: 0, depthWrite: false,
  });
  const edge = new THREE.MeshStandardMaterial({
    color: 0x65737a, roughness: 0.24, metalness: 0.92,
    transparent: true, opacity: 0, depthWrite: false,
  });
  const lens = new THREE.MeshBasicMaterial({
    color: 0x9bb4c3, transparent: true, opacity: 0,
    depthWrite: false, side: THREE.DoubleSide,
  });
  const lamp = new THREE.MeshStandardMaterial({
    color: 0xffbd43, emissive: 0xff9a22, emissiveIntensity: 1.75,
    roughness: 0.22, metalness: 0.12,
    transparent: true, opacity: 0, depthWrite: false,
  });
  const lampGlow = new THREE.MeshBasicMaterial({
    color: 0xffa62c, transparent: true, opacity: 0, depthWrite: false,
  });

  const addRing = (radius:number,tube:number,z:number,material:THREE.Material,radial=18,segments=120) => {
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(radius,tube,radial,segments),material);
    mesh.position.z=z;
    housing.add(mesh);
    return mesh;
  };
  addRing(0.925,0.078,-0.005,black,22,144);
  addRing(0.925,0.056,0.045,dark,18,144);
  addRing(0.866,0.026,0.092,black,16,128);
  addRing(0.842,0.012,0.112,edge,12,128);
  const lensDisc = new THREE.Mesh(new THREE.CircleGeometry(0.842,128),lens);
  lensDisc.position.z=0.098;
  housing.add(lensDisc);

  const addRoundedPanel = (x:number,y:number,width:number,height:number,z:number,depth:number,material:THREE.Material) => {
    const r=Math.min(0.12,height*0.24,width*0.22);
    const shape=new THREE.Shape();
    shape.moveTo(-width/2+r,-height/2);
    shape.lineTo(width/2-r,-height/2);
    shape.quadraticCurveTo(width/2,-height/2,width/2,-height/2+r);
    shape.lineTo(width/2,height/2-r);
    shape.quadraticCurveTo(width/2,height/2,width/2-r,height/2);
    shape.lineTo(-width/2+r,height/2);
    shape.quadraticCurveTo(-width/2,height/2,-width/2,height/2-r);
    shape.lineTo(-width/2,-height/2+r);
    shape.quadraticCurveTo(-width/2,-height/2,-width/2+r,-height/2);
    const geometry=new THREE.ExtrudeGeometry(shape,{
      depth,steps:1,bevelEnabled:true,bevelSegments:3,bevelSize:0.025,bevelThickness:0.025,curveSegments:8,
    });
    const mesh=new THREE.Mesh(geometry,material);
    mesh.position.set(x,y,z);
    housing.add(mesh);
    return mesh;
  };
  for(const side of [-1,1]){
    addRoundedPanel(side*1.20,0,0.88,0.72,-0.035,0.18,black);
    addRoundedPanel(side*1.20,0,0.73,0.53,0.155,0.045,dark);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.115,0.13,0.105,32,1,false),black);
    cap.rotation.x=Math.PI/2;
    cap.position.set(side*1.56,0,0.075);
    housing.add(cap);
    const lampHousing = new THREE.Mesh(new THREE.BoxGeometry(0.115,0.285,0.085),black);
    lampHousing.position.set(side*1.015,0.015,0.245);
    housing.add(lampHousing);
    const glow = new THREE.Mesh(new THREE.BoxGeometry(0.070,0.225,0.028),lampGlow);
    glow.position.set(side*1.015,0.015,0.296);
    housing.add(glow);
    const lightPanel = new THREE.Mesh(new THREE.BoxGeometry(0.045,0.185,0.018),lamp);
    lightPanel.position.set(side*1.015,0.015,0.315);
    housing.add(lightPanel);
  }
  addRoundedPanel(0,0.965,0.52,0.18,-0.02,0.24,black);
  addRoundedPanel(0,-0.965,0.52,0.18,-0.02,0.24,black);
  const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.145,0.17,0.23,36),black);
  turret.rotation.x=Math.PI/2;
  turret.position.set(0,0.92,0.06);
  housing.add(turret);
  const turretCap = new THREE.Mesh(new THREE.CylinderGeometry(0.105,0.12,0.04,32),dark);
  turretCap.rotation.x=Math.PI/2;
  turretCap.position.set(0,1.055,0.06);
  housing.add(turretCap);
  for(let screw=0;screw<10;screw++){
    const angle=screw*Math.PI*2/10;
    const bolt=new THREE.Mesh(new THREE.SphereGeometry(0.018,10,8),edge);
    bolt.position.set(Math.cos(angle)*0.925,Math.sin(angle)*0.925,0.145);
    housing.add(bolt);
  }

  const reticlePositions:number[]=[];
  const addLine=(x1:number,y1:number,x2:number,y2:number)=>{
    reticlePositions.push(x1,y1,0.175,x2,y2,0.175);
  };
  addLine(-0.72,0,-0.035,0);addLine(0.035,0,0.72,0);
  addLine(0,-0.69,0,-0.035);addLine(0,0.035,0,0.69);
  for(let tick=1;tick<=7;tick++){
    const p=tick*0.085;
    const h= tick%2===0 ? 0.035 : 0.022;
    addLine(-p,-h,-p,h);addLine(p,-h,p,h);
    addLine(-h,-p,h,-p);addLine(-h,p,h,p);
  }
  addLine(-0.028,-0.028,0.028,0.028);
  addLine(-0.028,0.028,0.028,-0.028);
  const reticleGeometry=new THREE.BufferGeometry();
  reticleGeometry.setAttribute("position",new THREE.Float32BufferAttribute(reticlePositions,3));
  const reticleMaterial=new THREE.LineBasicMaterial({color:0x080b0d,transparent:true,opacity:0,depthTest:false,depthWrite:false});
  const reticle=new THREE.LineSegments(reticleGeometry,reticleMaterial);
  scene.add(reticle);
  const centerMaterial=new THREE.MeshBasicMaterial({color:0x06090b,transparent:true,opacity:0,depthTest:false,depthWrite:false});
  const centerDot=new THREE.Mesh(new THREE.CircleGeometry(0.014,20),centerMaterial);
  centerDot.position.set(0,0,0.18);
  scene.add(centerDot);

  const reticleMaterials:THREE.Material[]=[reticleMaterial,centerMaterial];
  const housingMaterials:THREE.Material[]=[black,dark,edge,lens,lamp,lampGlow];
  const setOpacity=(opacity:number)=>{
    maskMaterial.uniforms.uFade.value=opacity;
    housingMaterials.forEach(material=>{material.opacity=opacity;});
    // El lente es vidrio con un reflejo frío tenue: mantiene visible el mundo real
    // y nunca se convierte en una placa opaca sobre la imagen ampliada.
    lens.opacity=opacity*0.055;
    reticleMaterials.forEach(material=>{material.opacity=opacity;});
    housing.visible=opacity>0.01;
    reticle.visible=opacity>0.01;
    centerDot.visible=opacity>0.01;
  };
  return {scene,camera,mask,maskMaterial,setOpacity,dispose:()=>{
    scene.traverse((object:any)=>{
      if(object.geometry)object.geometry.dispose();
    });
    [...housingMaterials,...reticleMaterials].forEach(material=>material.dispose());
    maskMaterial.dispose();
  }};
}

export function JeffSG553Overlay({ frameRef, weaponRef }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let disposed = false;
    let frame = 0;
    let lastFrameAt = 0;
    let lastShotAt = 0;
    let pickupStartedAt = 0;
    let pickupStartWorld = new THREE.Vector3();
    let pickupStartQuaternion = new THREE.Quaternion();
    let viewReady = false;
    let aimBlend = 0;
    const impactEffects: ReturnType<typeof createImpactEffect>[] = [];
    let trail: THREE.Line | null = null;
    let trailStartedAt = 0;
    let muzzleStartedAt = 0;

    const renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: "low-power",
      stencil: false,
      depth: true,
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.autoClear = false;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(66, 16 / 9, 0.045, 520);
    scene.add(camera);
    const scopeOverlay=createScopeOverlay();

    const hemi = new THREE.HemisphereLight(0xd6e1e7, 0x20282c, 1.42);
    scene.add(hemi);
    const keyLight = new THREE.DirectionalLight(0xd8e2e4, 2.05);
    keyLight.position.set(-2.6, 4.2, -3.0);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x718b8e, 0.85);
    rimLight.position.set(3.4, 0.7, 2.1);
    scene.add(rimLight);

    const materials = buildSg553Materials();
    const model = createSg553Model(materials);
    const dropRoot = model.rifle.clone(true);
    const viewRoot = new THREE.Group();
    viewRoot.add(model.rifle);
    viewRoot.add(model.arms);
    const muzzleFlash = new THREE.Group();
    const flashCore = new THREE.Mesh(
      new THREE.SphereGeometry(0.035, 10, 7),
      new THREE.MeshBasicMaterial({ color: 0xffe2a4, transparent: true, opacity: 0.95 }),
    );
    const flashOuter = new THREE.Mesh(
      new THREE.ConeGeometry(0.055, 0.17, 9, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xff8c39,
        transparent: true,
        opacity: 0.7,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    flashOuter.rotation.x = -Math.PI / 2;
    muzzleFlash.add(flashCore, flashOuter);
    muzzleFlash.position.copy(model.muzzle);
    muzzleFlash.visible = false;
    viewRoot.add(muzzleFlash);
    dropRoot.visible = false;
    viewRoot.visible = false;
    scene.add(dropRoot);
    scene.add(viewRoot);

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(1, Math.round(rect.width));
      const height = Math.max(1, Math.round(rect.height));
      renderer.setSize(width, height, false);
    };
    resize();

    const createTrail = (start: V3, end: V3, timestamp: number) => {
      if (trail) {
        scene.remove(trail);
        trail.geometry.dispose();
        (trail.material as THREE.Material).dispose();
      }
      const points = [
        new THREE.Vector3(start[0], start[1], start[2]),
        new THREE.Vector3(end[0], end[1], end[2]),
      ];
      const material = new THREE.LineBasicMaterial({
        color: 0xf3dfb4,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      });
      trail = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), material);
      scene.add(trail);
      trailStartedAt = timestamp;
    };

    const render = (timestamp: number) => {
      if (disposed) return;
      frame = window.requestAnimationFrame(render);
      const state = weaponRef.current;
      if (!state.active) {
        canvas.style.visibility = "hidden";
        viewRoot.visible = false;
        dropRoot.visible = false;
        renderer.clear(true, true, true);
        return;
      }
      canvas.style.visibility = "visible";
      // La referencia equipada es la fuente de verdad: el viewmodel no depende del estado
      // del objeto tirado ni de efectos temporales de disparo/impacto.
      viewRoot.visible = state.equipped;
      if (state.equipped) dropRoot.visible = false;

      if (timestamp - lastFrameAt < 1000 / 60) return;
      const dt = lastFrameAt > 0 ? Math.min((timestamp - lastFrameAt) / 1000, 0.05) : 1 / 60;
      lastFrameAt = timestamp;

      const cameraState = frameRef.current;
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(1, Math.round(rect.width));
      const height = Math.max(1, Math.round(rect.height));
      if (renderer.getSize(new THREE.Vector2()).x !== width || renderer.getSize(new THREE.Vector2()).y !== height) resize();

      camera.fov = cameraState.fov || 66;
      camera.aspect = cameraState.aspect || width / height;
      camera.near = 0.045;
      camera.far = 520;
      camera.position.fromArray(cameraState.eye);
      camera.up.fromArray(cameraState.up);
      camera.lookAt(new THREE.Vector3(...cameraState.target));
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld(true);
      const scopeAspect=width/height;
      scopeOverlay.camera.left=-scopeAspect;
      scopeOverlay.camera.right=scopeAspect;
      scopeOverlay.camera.top=1;
      scopeOverlay.camera.bottom=-1;
      scopeOverlay.camera.updateProjectionMatrix();
      scopeOverlay.mask.scale.x=scopeAspect;
      scopeOverlay.maskMaterial.uniforms.uAspect.value=scopeAspect;

      const bunkerOrigin = cameraState.bunkerOrigin;
      const drop = new THREE.Vector3(
        bunkerOrigin[0] + state.dropLocalPosition[0],
        bunkerOrigin[1] + state.dropLocalPosition[1],
        bunkerOrigin[2] + state.dropLocalPosition[2],
      );
      const toDrop = new THREE.Vector3().subVectors(drop, camera.position);
      const closeEnough = toDrop.length() < 36.0;
      // La cámara WebGL aplica su propio frustum; no ocultar el arma por un filtro de
      // orientación adicional que podía dejarla invisible al salir mirando hacia otro lado.
      dropRoot.visible = state.droppedVisible && !state.equipped && closeEnough;
      if (state.equipped) viewRoot.visible = true;
      if (dropRoot.visible) {
        dropRoot.position.copy(drop);
        dropRoot.rotation.set(0.035, state.dropYaw, 0.10);
        dropRoot.scale.setScalar(0.92);
      }

      if (state.pickupStartedAt > 0 && pickupStartedAt !== state.pickupStartedAt) {
        pickupStartedAt = state.pickupStartedAt;
        pickupStartWorld.copy(drop);
        pickupStartWorld.y += 0.12;
        pickupStartQuaternion.setFromEuler(new THREE.Euler(0.035, state.dropYaw, 0.10));
        viewRoot.position.copy(pickupStartWorld);
        viewRoot.quaternion.copy(pickupStartQuaternion);
        viewRoot.scale.setScalar(0.78);
        viewRoot.visible = true;
        if (viewRoot.parent !== scene) scene.add(viewRoot);
      }

      if (state.equipped && state.pickupStartedAt > 0 && !state.pickupComplete) {
        const pickupProgress = smooth01((timestamp - state.pickupStartedAt) / 880);
        const localPickupTarget = new THREE.Vector3(0.35, -0.30, -0.83);
        const targetWorld = camera.localToWorld(localPickupTarget.clone());
        const targetQuaternion = camera.quaternion.clone().multiply(
          new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.015, -0.07, -0.035)),
        );
        viewRoot.position.lerpVectors(pickupStartWorld, targetWorld, pickupProgress);
        viewRoot.quaternion.slerpQuaternions(pickupStartQuaternion, targetQuaternion, pickupProgress);
        const scale = 0.78 + (0.52 - 0.78) * pickupProgress;
        viewRoot.scale.setScalar(scale);
        viewRoot.visible = true;
        dropRoot.visible = false;
        if (pickupProgress >= 0.999) {
          camera.add(viewRoot);
          viewRoot.position.set(0.35, -0.30, -0.83);
          viewRoot.rotation.set(-0.015, -0.07, -0.035);
          viewRoot.scale.setScalar(0.52);
          state.pickupComplete = true;
          viewReady = true;
        }
      } else if (state.equipped && state.pickupComplete) {
        if (viewRoot.parent !== camera) {
          camera.add(viewRoot);
          viewRoot.position.set(0.35, -0.30, -0.83);
          viewRoot.rotation.set(-0.015, -0.07, -0.035);
          viewRoot.scale.setScalar(0.52);
        }
        viewReady = true;
      } else {
        viewReady = false;
      }

      if (viewReady) {
        aimBlend += ((state.aiming ? 1 : 0) - aimBlend) * (1 - Math.exp(-Math.max(dt, 1 / 60) * 10.5));
        const baseX = 0.35 + Math.sin(timestamp * 0.0017) * state.walkBlend * 0.012;
        const baseY = -0.30 + Math.sin(timestamp * 0.0034) * state.walkBlend * 0.010;
        const baseZ = -0.83;
        const aimX = 0.0;
        const aimY = -0.11;
        const aimZ = -0.75;
        const reloadAge=state.reloading?timestamp-state.reloadStartedAt:0;
        const reloadBlend=state.reloading?Math.sin(smooth01(reloadAge/1350)*Math.PI):0;
        const recoilAge = state.shotAt > 0 ? timestamp - state.shotAt : 9999;
        const recoil = recoilAge < 280 ? Math.exp(-recoilAge / 88) : 0;
        viewRoot.position.set(
          THREE.MathUtils.lerp(baseX, aimX, aimBlend) + recoil * 0.012,
          THREE.MathUtils.lerp(baseY, aimY, aimBlend) - recoil * 0.035 - reloadBlend*0.19,
          THREE.MathUtils.lerp(baseZ, aimZ, aimBlend) + recoil * 0.045 + reloadBlend*0.10,
        );
        viewRoot.rotation.set(
          -0.015 - recoil * 0.082 + reloadBlend*0.20,
          THREE.MathUtils.lerp(-0.07,0,aimBlend) + Math.sin(timestamp * 0.0011) * state.walkBlend * 0.014,
          THREE.MathUtils.lerp(-0.035,0,aimBlend) + Math.cos(timestamp * 0.0018) * state.walkBlend * 0.012,
        );
        muzzleFlash.visible = state.equipped && state.shotAt > 0 && timestamp - state.shotAt < 78;
        if (muzzleFlash.visible) {
          const flashAge = timestamp - state.shotAt;
          muzzleFlash.scale.setScalar(0.78 + Math.sin(flashAge * 0.11) * 0.12);
          muzzleFlash.rotation.z = Math.sin(timestamp * 0.17) * 0.3;
        }
      } else {
        aimBlend = 0;
        muzzleFlash.visible = false;
      }

      if (state.shotAt > 0 && state.shotAt !== lastShotAt) {
        lastShotAt = state.shotAt;
        createTrail(state.shotFrom, state.shotTo, timestamp);
        if (state.shotHit) {
          impactEffects.push(createImpactEffect(
            scene,
            state.shotTo,
            state.impactNormal,
            state.impactMaterial,
            timestamp,
          ));
          while (impactEffects.length > 10) {
            const oldest = impactEffects.shift();
            if (oldest) {
              scene.remove(oldest.root);
              oldest.root.traverse((object: any) => {
                if (object.geometry) object.geometry.dispose();
                if (object.material) {
                  if (Array.isArray(object.material)) object.material.forEach((item: THREE.Material) => item.dispose());
                  else object.material.dispose();
                }
              });
            }
          }
        }
      }

      if (trail) {
        const age = timestamp - trailStartedAt;
        const opacity = 1 - smooth01(age / 95);
        (trail.material as THREE.LineBasicMaterial).opacity = opacity * 0.72;
        trail.visible = age < 105;
        if (age >= 105) {
          scene.remove(trail);
          trail.geometry.dispose();
          (trail.material as THREE.Material).dispose();
          trail = null;
        }
      }

      for (let effectIndex = impactEffects.length - 1; effectIndex >= 0; effectIndex--) {
        const effect = impactEffects[effectIndex]!;
        const age = (timestamp - effect.createdAt) / 1000;
        if (age >= 1.0) {
          impactEffects.splice(effectIndex, 1);
          scene.remove(effect.root);
          effect.root.traverse((object: any) => {
            if (object.geometry) object.geometry.dispose();
            if (object.material) {
              if (Array.isArray(object.material)) object.material.forEach((item: THREE.Material) => item.dispose());
              else object.material.dispose();
            }
          });
          continue;
        }
        for (let particleIndex = 0; particleIndex < effect.particleLines.length; particleIndex++) {
          const line = effect.particleLines[particleIndex]!;
          const velocity = effect.particleVelocities[particleIndex]!;
          const progress = age / 1.0;
          const point = velocity.clone().multiplyScalar(age * 0.055);
          point.y -= 0.5 * age * age;
          const positions = new Float32Array([
            0, 0, 0.006,
            point.x, point.y, point.z + 0.006,
          ]);
          line.geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
          (line.material as THREE.LineBasicMaterial).opacity = (1 - progress) * 0.84;
        }
        effect.decalMaterial.opacity = 0.62 * (1 - smooth01(age / 1.0));
      }

      scopeOverlay.setOpacity(aimBlend);
      renderer.clear(true,true,true);
      renderer.render(scene, camera);
      if(aimBlend>0.015){
        renderer.clearDepth();
        renderer.render(scopeOverlay.scene,scopeOverlay.camera);
      }
    };

    frame = window.requestAnimationFrame(render);
    return () => {
      disposed = true;
      window.cancelAnimationFrame(frame);
      scene.traverse((object: any) => {
        if (object.geometry) object.geometry.dispose();
        if (object.material) {
          const list = Array.isArray(object.material) ? object.material : [object.material];
          list.forEach((material: any) => {
            if (material.map && !materials.textures.includes(material.map)) material.map.dispose();
            material.dispose();
          });
        }
      });
      materials.textures.forEach((texture) => texture.dispose());
      materials.materials.forEach((material) => material.dispose());
      scopeOverlay.dispose();
      renderer.dispose();
    };
  }, [frameRef, weaponRef]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
      style={{ visibility: "hidden", zIndex: 30 }}
    />
  );
}
