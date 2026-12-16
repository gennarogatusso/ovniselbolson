import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Route40Opening as CanvasFallback } from "./Route40Opening";
import { AlienJumpscareOverlay, type AlienShotSequenceState, type AlienShotCameraState } from "./AlienJumpscareOverlay";
import { CampingInjuredAlienOverlay, type InjuredAlienSceneFrame } from "./CampingInjuredAlienOverlay";
import { PatagoniaDebugPanel, DEBUG_SCENARIOS, type DebugScenarioId, type DebugStatus } from "./PatagoniaDebugPanel";

type MobileStick = { x: number; y: number };
type TouchPointerRef = { current: number | null };
type TouchStickRef = { current: MobileStick };
type MobileStickSetter = (value: MobileStick) => void;

function updateTouchStick(event: ReactPointerEvent<HTMLDivElement>, pointerRef: TouchPointerRef, valueRef: TouchStickRef, setVisual: MobileStickSetter, horizontalOnly = false) {
  if (pointerRef.current !== event.pointerId) return;
  const bounds = event.currentTarget.getBoundingClientRect();
  const radius = Math.max(1, Math.min(bounds.width, bounds.height) * 0.34);
  const rawX = (event.clientX - bounds.left - bounds.width / 2) / radius;
  const rawY = horizontalOnly ? 0 : (event.clientY - bounds.top - bounds.height / 2) / radius;
  const distance = Math.hypot(rawX, rawY);
  const clampedDistance = Math.min(1, distance);
  const strength = clampedDistance <= 0.08 ? 0 : (clampedDistance - 0.08) / 0.92;
  const directionX = distance > 0 ? rawX / distance : 0;
  const directionY = distance > 0 ? rawY / distance : 0;
  const next = { x: clamp(directionX * strength, -1, 1), y: horizontalOnly ? 0 : clamp(directionY * strength, -1, 1) };
  valueRef.current = next;
  setVisual(next);
}
function releaseTouchStick(event: ReactPointerEvent<HTMLDivElement>, pointerRef: TouchPointerRef, valueRef: TouchStickRef, setVisual: MobileStickSetter) {
  if (pointerRef.current !== event.pointerId) return;
  pointerRef.current = null;
  const neutral = { x: 0, y: 0 };
  valueRef.current = neutral;
  setVisual(neutral);
}

type V3 = [number, number, number];
type Mesh = { buffer: WebGLBuffer; count: number };
type MeshProgramLocations = {
  position:number; normal:number; color:number;
  viewProjection:WebGLUniformLocation|null; view:WebGLUniformLocation|null; model:WebGLUniformLocation|null;
  opacity:WebGLUniformLocation|null; vehicleFinish:WebGLUniformLocation|null; campingSkyPass:WebGLUniformLocation|null;
  alienWormMaterial:WebGLUniformLocation|null; cowMaterial:WebGLUniformLocation|null;
  greySkinMaterial:WebGLUniformLocation|null; greyHandCurl:WebGLUniformLocation|null;
};
const meshProgramLocationsCache = new WeakMap<WebGLProgram,MeshProgramLocations>();
type CampingObstacle = { x: number; z: number; radius: number };
type CampingBirdMode = "ground" | "perch" | "fly";
type CampingBirdSpot = { x:number; z:number; y:number; mode:"ground"|"perch"; treeX?:number; treeZ?:number; treeHeight?:number; perchYaw?:number };
type CampingBird = {
  id:number;
  x:number; z:number; y:number; yaw:number; mode:CampingBirdMode; targetMode:"ground"|"perch"|"fly";
  fromX:number; fromZ:number; fromY:number; targetX:number; targetZ:number; targetY:number;
  anchorX:number; anchorZ:number; startAt:number; duration:number; nextActionAt:number;
  phase:number; size:number; flightArc:number;
  flightVectorX?:number; flightVectorZ?:number; fledFromMeteor?:boolean; targetYaw?:number;
  alertStartedAt?:number; alertOriginX?:number; alertOriginZ?:number;
  perchTreeX?:number; perchTreeZ?:number; perchTreeHeight?:number; perchYaw?:number;
};
type CampingFishJump = { x:number; z:number; direction:number; startedAt:number; duration:number };

type CampingPrompt = "none" | "openTrunk" | "takeTent" | "assembleTent" | "takeToolbox" | "placeToolbox" | "collectWood" | "lightCampfire" | "openToolbox" | "takeFlashlight" | "takeMetalCase" | "sitRest" | "openRestCase" | "smoke" | "standUp" | "takeBinoculars" | "takeRadio";
type CampingObjective = "none" | "assembleTent" | "findToolbox" | "placeToolbox" | "collectWood" | "openToolbox" | "sitRest" | "exploreImpact" | "returnToCar" | "findCabin";

const DURATION = 14.4;
const CAMPING_METEOR_IMPACT_OFFSET_MS = 7600;
const SURGERY_JUMPSCARE_DURATION_MS = 3970;
const SURGERY_INTERFERENCE_DURATION_MS = 760;
const SURGERY_BLACKOUT_START_MS = 620;
const SURGERY_BLACKOUT_DURATION_MS = 180;
const SURGERY_TRANSITION_DELAY_MS = 1050;
// Pino preexistente del bosque de la margen opuesta, identificado en el generador seeded 93417.
const CAMPING_GREY_TREE_ANCHOR = { x: 100.6485794175, z: -202.4944472936, height: 13.5142130234 };
const CAMPING_GREY_TRIGGER_POINT = { x: 93.0188440391, z: -212.0015635470 };
const CAMPING_GREY_TRIGGER_RADIUS = 4.25;
const CAMPING_GREY_EVENT_DURATION_MS = 3200;
const SIGNAL_Z = -418;
const SIGNAL_STOP_Z = SIGNAL_Z + 70;
const THREAT_Z = SIGNAL_STOP_Z - 22;
const AIRPORT_Z_OFFSET = 36;
const STATION_Z_OFFSET = -85;
const FIELD_X_OFFSET = 77;
const FIELD_Z_OFFSET = -149;
const NPC_NERVOUS_MS = 3000;
const NPC_AIM_RAISE_MS = 720;
const NPC_AIM_HOLD_MS = 1000;
const NPC_FIRST_WARNING_TEXT = "¡BAJATE DEL AUTO!";
const NPC_SECOND_WARNING_TEXT = "¡¡ELLOS YA ESTAN ENTRE NOSOTROS, BAJATE!!";
const DESTINATION_SIGN_Z = -94;
const DESTINATION_SIGN_TRIGGER_DISTANCE = 7.5;
const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));
const smooth = (a: number, b: number, n: number) => {
  const t = clamp((n - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a: V3, n: number): V3 => [a[0] * n, a[1] * n, a[2] * n];
const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a: V3): V3 => {
  const length = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / length, a[1] / length, a[2] / length];
};
const bezierPoint3 = (a: V3, b: V3, c: V3, t: number): V3 => {
  const u = 1 - t;
  return [u*u*a[0] + 2*u*t*b[0] + t*t*c[0], u*u*a[1] + 2*u*t*b[1] + t*t*c[1], u*u*a[2] + 2*u*t*b[2] + t*t*c[2]];
};
function rotationAlignY(direction: V3) {
  const y = norm(direction);
  const reference: V3 = Math.abs(y[1]) > 0.92 ? [0, 0, 1] : [0, 1, 0];
  const x = norm(cross(y, reference));
  const z = norm(cross(x, y));
  return new Float32Array([x[0],x[1],x[2],0, y[0],y[1],y[2],0, z[0],z[1],z[2],0, 0,0,0,1]);
}
const hex = (value: string): V3 => {
  const raw = value.replace("#", "");
  return [
    parseInt(raw.slice(0, 2), 16) / 255,
    parseInt(raw.slice(2, 4), 16) / 255,
    parseInt(raw.slice(4, 6), 16) / 255,
  ];
};

class MeshBuilder {
  values: number[] = [];

  triangle(a: V3, b: V3, c: V3, color: V3) {
    const normal = norm(cross(sub(b, a), sub(c, a)));
    for (const point of [a, b, c]) {
      this.values.push(
        point[0], point[1], point[2],
        normal[0], normal[1], normal[2],
        color[0], color[1], color[2],
      );
    }
  }

  quad(a: V3, b: V3, c: V3, d: V3, color: V3) {
    this.triangle(a, b, c, color);
    this.triangle(a, c, d, color);
  }

  box(center: V3, size: V3, color: V3, alternate?: V3) {
    const [x, y, z] = center;
    const [sx, sy, sz] = size.map((v) => v / 2) as V3;
    const p: V3[] = [
      [x - sx, y - sy, z - sz], [x + sx, y - sy, z - sz],
      [x + sx, y + sy, z - sz], [x - sx, y + sy, z - sz],
      [x - sx, y - sy, z + sz], [x + sx, y - sy, z + sz],
      [x + sx, y + sy, z + sz], [x - sx, y + sy, z + sz],
    ];
    const c = color, d = alternate ?? color;
    this.quad(p[0]!, p[3]!, p[2]!, p[1]!, c);
    this.quad(p[4]!, p[5]!, p[6]!, p[7]!, d);
    this.quad(p[0]!, p[4]!, p[7]!, p[3]!, d);
    this.quad(p[1]!, p[2]!, p[6]!, p[5]!, c);
    this.quad(p[3]!, p[7]!, p[6]!, p[2]!, c);
    this.quad(p[0]!, p[1]!, p[5]!, p[4]!, d);
  }

  beam(a: V3, b: V3, width: number, color: V3) {
    const direction = norm(sub(b, a));
    const reference: V3 = Math.abs(direction[1]) > 0.88 ? [1, 0, 0] : [0, 1, 0];
    const side = scale(norm(cross(direction, reference)), width / 2);
    const up = scale(norm(cross(direction, side)), width / 2);
    const p0 = add(add(a, side), up);
    const p1 = add(sub(a, side), up);
    const p2 = sub(sub(a, side), up);
    const p3 = sub(add(a, side), up);
    const q0 = add(add(b, side), up);
    const q1 = add(sub(b, side), up);
    const q2 = sub(sub(b, side), up);
    const q3 = sub(add(b, side), up);
    this.quad(p0, p1, q1, q0, color);
    this.quad(p1, p2, q2, q1, color);
    this.quad(p2, p3, q3, q2, color);
    this.quad(p3, p0, q0, q3, color);
  }

  cone(x: number, y: number, z: number, radius: number, height: number, sides: number, color: V3, light?: V3) {
    const top: V3 = [x, y + height, z];
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      const b = ((i + 1) / sides) * Math.PI * 2;
      const p1: V3 = [x + Math.cos(a) * radius, y, z + Math.sin(a) * radius];
      const p2: V3 = [x + Math.cos(b) * radius, y, z + Math.sin(b) * radius];
      const shade = (i % 3 === 0 ? 1.1 : i % 3 === 1 ? 0.9 : 0.78);
      const tint = light ?? color;
      this.triangle(top, p1, p2, [tint[0] * shade, tint[1] * shade, tint[2] * shade]);
    }
  }

  disc(cx: number, cy: number, z: number, radius: number, color: V3, segments = 24) {
    const center: V3 = [cx, cy, z];
    for (let i = 0; i < segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      const b = ((i + 1) / segments) * Math.PI * 2;
      this.triangle(
        center,
        [cx + Math.cos(a) * radius, cy + Math.sin(a) * radius, z],
        [cx + Math.cos(b) * radius, cy + Math.sin(b) * radius, z],
        color,
      );
    }
  }

  torusXY(cx: number, cy: number, cz: number, radius: number, tube: number, color: V3) {
    const around = 36, ring = 8;
    for (let i = 0; i < around; i++) {
      const a0 = (i / around) * Math.PI * 2, a1 = ((i + 1) / around) * Math.PI * 2;
      for (let j = 0; j < ring; j++) {
        const b0 = (j / ring) * Math.PI * 2, b1 = ((j + 1) / ring) * Math.PI * 2;
        const point = (a: number, b: number): V3 => [
          cx + (radius + Math.cos(b) * tube) * Math.cos(a),
          cy + (radius + Math.cos(b) * tube) * Math.sin(a),
          cz + Math.sin(b) * tube,
        ];
        this.quad(point(a0, b0), point(a1, b0), point(a1, b1), point(a0, b1), color);
      }
    }
  }

  torusYZ(cx:number,cy:number,cz:number,radius:number,tube:number,color:V3){
    const around=28,ring=6;
    for(let i=0;i<around;i++)for(let j=0;j<ring;j++){
      const a0=i/around*Math.PI*2,a1=(i+1)/around*Math.PI*2,b0=j/ring*Math.PI*2,b1=(j+1)/ring*Math.PI*2;
      const p=(a:number,b:number):V3=>[cx+Math.sin(b)*tube,cy+(radius+Math.cos(b)*tube)*Math.cos(a),cz+(radius+Math.cos(b)*tube)*Math.sin(a)];
      this.quad(p(a0,b0),p(a1,b0),p(a1,b1),p(a0,b1),color);
    }
  }
  torusXZ(cx:number,cy:number,cz:number,radius:number,tube:number,color:V3){
    const around=32,ring=7;
    for(let i=0;i<around;i++)for(let j=0;j<ring;j++){
      const a0=i/around*Math.PI*2,a1=(i+1)/around*Math.PI*2,b0=j/ring*Math.PI*2,b1=(j+1)/ring*Math.PI*2;
      const p=(a:number,b:number):V3=>[cx+(radius+Math.cos(b)*tube)*Math.cos(a),cy+Math.sin(b)*tube,cz+(radius+Math.cos(b)*tube)*Math.sin(a)];
      this.quad(p(a0,b0),p(a1,b0),p(a1,b1),p(a0,b1),color);
    }
  }
  sphere(cx:number,cy:number,cz:number,radius:number,color:V3,segments=14,rings=9){
    const point=(lat:number,lon:number):V3=>[cx+radius*Math.cos(lat)*Math.cos(lon),cy+radius*Math.sin(lat),cz+radius*Math.cos(lat)*Math.sin(lon)];
    for(let r=0;r<rings;r++){
      const lat0=-Math.PI/2+(r/rings)*Math.PI,lat1=-Math.PI/2+((r+1)/rings)*Math.PI;
      for(let i=0;i<segments;i++){
        const lon0=i/segments*Math.PI*2,lon1=(i+1)/segments*Math.PI*2;
        this.quad(point(lat0,lon0),point(lat1,lon0),point(lat1,lon1),point(lat0,lon1),color);
      }
    }
  }
  ellipsoid(cx:number,cy:number,cz:number,rx:number,ry:number,rz:number,color:V3,segments=9,rings=6){
    const point=(lat:number,lon:number):V3=>[cx+rx*Math.cos(lat)*Math.cos(lon),cy+ry*Math.sin(lat),cz+rz*Math.cos(lat)*Math.sin(lon)];
    for(let r=0;r<rings;r++){
      const lat0=-Math.PI/2+(r/rings)*Math.PI,lat1=-Math.PI/2+((r+1)/rings)*Math.PI;
      for(let i=0;i<segments;i++){
        const lon0=i/segments*Math.PI*2,lon1=(i+1)/segments*Math.PI*2;
        this.quad(point(lat0,lon0),point(lat1,lon0),point(lat1,lon1),point(lat0,lon1),color);
      }
    }
  }
  append(other: MeshBuilder, offset: V3 = [0, 0, 0]) {
    for (let i = 0; i < other.values.length; i += 9) {
      this.values.push(
        other.values[i]! + offset[0], other.values[i + 1]! + offset[1], other.values[i + 2]! + offset[2],
        other.values[i + 3]!, other.values[i + 4]!, other.values[i + 5]!,
        other.values[i + 6]!, other.values[i + 7]!, other.values[i + 8]!,
      );
    }
  }

  data() {
    return new Float32Array(this.values);
  }
}

function randomSource(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function terrainY(x: number, z: number) {
  return 0.12 + Math.sin(x * 0.16 + z * 0.035) * 0.24 + Math.sin(z * 0.11 - x * 0.04) * 0.16;
}
function roadCenter(z: number) {
  const natural = Math.sin(z * 0.023) * 1.7 + Math.sin(z * 0.061) * 0.5;
  // Curva amplia inicial: la ruta cae hacia la derecha y luego recupera su eje.
  const turnIn = smooth(4, 46, -z);
  const turnOut = smooth(58, 112, -z);
  const initialPath = natural + 8.2 * (turnIn - turnOut);
  // Desde el tramo posterior al aeródromo, la ruta se alinea de forma suave y queda recta.
  const straightening = smooth(130, 170, -z);
  return initialPath * (1 - straightening);
}

function roadDipAt(z: number) {
  const descentIn = smooth(3, 43, -z);
  const descentOut = smooth(78, 128, -z);
  return -6.2 * descentIn * (1 - descentOut);
}

function roadHeightAt(z: number) {
  // Se conserva la bajada inicial; desde el valle la calzada queda a una altura constante.
  return 0.18 + roadDipAt(z);
}

function terrainSurfaceY(x: number, z: number) {
  const naturalGround = terrainY(x, z);
  const distanceFromRoad = Math.abs(x - roadCenter(z));
  // El paisaje acompaña la bajada a escala amplia; una holgura local evita que el terreno atraviese el asfalto.
  const downhillEnvelope = 1 - smooth(20, 68, distanceFromRoad);
  const roadClearance = 1 - smooth(6.2, 19, distanceFromRoad);
  const roadsideGround = naturalGround + roadDipAt(z) * downhillEnvelope - 0.78 * roadClearance;
  // Explanada suave del aeródromo al este de la ruta, separada del asfalto por el sendero de bicicletas.
  const airportFieldX = 1 - smooth(27, 43, Math.abs(x + 53.5));
  const airportFieldZ = 1 - smooth(86, 103, Math.abs(z + 131));
  const airportField = airportFieldX * airportFieldZ;
  const pitchArea=(1-smooth(23,34,Math.abs(x+30)))*(1-smooth(39,52,Math.abs(z+315)));
  const schoolArea=(1-smooth(15,25,Math.abs(x+64)))*(1-smooth(15,26,Math.abs(z+315)));
  return mix(mix(roadsideGround,-0.16,airportField),-0.13,Math.max(pitchArea,schoolArea));
}

const PIXEL_GLYPHS: Record<string, string[]> = {
  "A": ["01110","10001","10001","11111","10001","10001","10001"],
  "Y": ["10001","10001","01010","00100","00100","00100","00100"],
  "P": ["11110","10001","10001","11110","10000","10000","10000"],
  "C": ["01111","10000","10000","10000","10000","10000","01111"],
  "D": ["11110","10001","10001","10001","10001","10001","11110"],
  "F": ["11111","10000","10000","11110","10000","10000","10000"],
  "V": ["10001","10001","10001","10001","10001","01010","00100"],
  "E": ["11111","10000","10000","11110","10000","10000","11111"],
  "L": ["10000","10000","10000","10000","10000","10000","11111"],
  "B": ["11110","10001","10001","11110","10001","10001","11110"],
  "O": ["01110","10001","10001","10001","10001","10001","01110"],
  "Ó": ["01110","10001","10001","10001","10001","10001","01110"],
  "S": ["01111","10000","10000","01110","00001","00001","11110"],
  "N": ["10001","11001","11001","10101","10011","10011","10001"],
  "I": ["11111","00100","00100","00100","00100","00100","11111"],
  "T": ["11111","00100","00100","00100","00100","00100","00100"],
  "R": ["11110","10001","10001","11110","10100","10010","10001"],
  "2": ["01110","10001","00001","00010","00100","01000","11111"],
  "K": ["10001","10010","10100","11000","10100","10010","10001"],
  "M": ["10001","11011","10101","10101","10001","10001","10001"],
  "/": ["00001","00010","00010","00100","01000","01000","10000"],
  "H": ["10001","10001","10001","11111","10001","10001","10001"],
  "0": ["01110","10001","10011","10101","11001","10001","01110"],
  "4": ["00010","00110","01010","10010","11111","00010","00010"],
  "6": ["00110","01000","10000","11110","10001","10001","01110"],
  " ": ["00000","00000","00000","00000","00000","00000","00000"],
};

function addPixelText(mesh: MeshBuilder, text: string, centerX: number, centerY: number, z: number, cell: number, color: V3) {
  const chars = Array.from(text);
  const width = chars.length * 5 * cell + Math.max(0, chars.length - 1) * cell;
  let cursor = centerX - width / 2;
  for (const character of chars) {
    const glyph = PIXEL_GLYPHS[character] ?? PIXEL_GLYPHS[" "]!;
    for (let row = 0; row < 7; row++) {
      const pixels = glyph[row] ?? "00000";
      for (let column = 0; column < 5; column++) {
        if (pixels[column] !== "1") continue;
        mesh.box(
          [cursor + column * cell + cell / 2, centerY + (3 - row) * cell, z],
          [cell * 0.82, cell * 0.82, Math.max(0.018, cell * 0.24)],
          color,
        );
      }
    }
    if (character === "Ó") {
      mesh.beam(
        [cursor + cell * 2.6, centerY + cell * 4.1, z],
        [cursor + cell * 3.6, centerY + cell * 5.0, z],
        cell * 0.3,
        color,
      );
    }
    cursor += 6 * cell;
  }
}

function addPixelTextYZ(mesh:MeshBuilder,text:string,centerY:number,centerZ:number,x:number,cell:number,color:V3){
  const chars=Array.from(text),width=chars.length*6*cell-cell;let cursor=centerZ-width/2;
  for(const ch of chars){const glyph=PIXEL_GLYPHS[ch]??PIXEL_GLYPHS[" "]!;for(let row=0;row<7;row++){const pixels=glyph[row]??"00000";for(let col=0;col<5;col++)if(pixels[col]==="1")mesh.box([x,centerY+(3-row)*cell,cursor+col*cell+cell/2],[Math.max(.018,cell*.24),cell*.82,cell*.82],color);}cursor+=6*cell;}
}
function addPine(mesh: MeshBuilder, x: number, z: number, _base: number, height: number, seed: number) {
  let treeX = x;
  const pathX = roadCenter(z) - 12.1;
  if (z <= -76 && z >= -258 && Math.abs(treeX - pathX) < 8.0) {
    treeX = pathX - 10.0;
  }
  const insideMovedPitch = Math.abs(treeX + 30) < 27 && Math.abs(z + 315) < 42;
  const insideMovedSchool = Math.abs(treeX + 64) < 16 && Math.abs(z + 315) < 18;
  const insideYPF = treeX > 5.5 && treeX < 34.5 && z > -274 && z < -231;
  if (insideMovedPitch || insideMovedSchool || insideYPF) return;
  const base = terrainSurfaceY(treeX, z);
  const trunk = hex(seed % 2 < 1 ? "#332b25" : "#292922");
  mesh.box([treeX, base + height * 0.13, z], [height * 0.075, height * 0.27, height * 0.075], trunk);
  const greens = [hex("#172b29"), hex("#1d3430"), hex("#263a34"), hex("#304139")];
  const layers = 3 + (Math.floor(seed) % 2);
  for (let layer = 0; layer < layers; layer++) {
    const fraction = layer / layers;
    const baseY = base + height * (0.22 + fraction * 0.58);
    const layerHeight = height * (0.48 - fraction * 0.12);
    const radius = height * (0.33 - fraction * 0.08) * (0.9 + (seed % 7) * 0.018);
    mesh.cone(treeX, baseY, z, radius, layerHeight, 5 + (layer % 2), greens[(Math.floor(seed + layer) % greens.length)]!, greens[(Math.floor(seed + layer + 1) % greens.length)]!);
  }
}

function addRoadsideMountainRange(
  mesh: MeshBuilder,
  side: -1 | 1,
  seed: number,
  innerDistance: number,
  outerDistance: number,
  heightBase: number,
) {
  const random = randomSource(seed);
  const sections = 72;
  const startZ = 14;
  const endZ = -760;
  const section = (z: number) => {
    const fade = z < -492 ? Math.max(0.12, (z + 520) / 28) : 1;
    const sway = Math.sin(z * 0.043 + seed) * 3.8 + Math.sin(z * 0.091 + seed * 0.3) * 1.9;
    const peakX = side * (innerDistance + 7.5 + Math.sin(z * 0.067 + seed) * 2.2);
    // Las bases de la cordillera usan la misma altura que el terreno visible:
    // así no queda una rendija entre la pradera y las laderas.
    const footY = terrainSurfaceY(side * innerDistance, z);
    const peakY = footY + (heightBase + sway + random() * 2.4) * fade;
    const outerY = terrainSurfaceY(side * outerDistance, z);
    return {
      inner: [side * innerDistance, footY, z] as V3,
      peak: [peakX, peakY, z] as V3,
      outer: [side * outerDistance, outerY, z] as V3,
    };
  };
  let previous = section(startZ);
  for (let i = 1; i <= sections; i++) {
    const z = startZ + (endZ - startZ) * (i / sections);
    const next = section(z);
    const rock = hex(random() > 0.5 ? "#435058" : "#53616a");
    const shadow = hex(random() > 0.5 ? "#303d45" : "#394951");
    const lit = hex(random() > 0.5 ? "#69777c" : "#5e6d73");
    mesh.triangle(previous.inner, previous.peak, next.peak, shadow);
    mesh.triangle(previous.inner, next.peak, next.inner, rock);
    mesh.triangle(previous.peak, previous.outer, next.outer, lit);
    mesh.triangle(previous.peak, next.outer, next.peak, rock);
    if (i % 2 === 0 && heightBase > 15) {
      const snow = hex("#aeb9bc");
      mesh.triangle(previous.peak, next.peak, [next.peak[0], next.peak[1] - 0.9, next.peak[2]], snow);
    }
    previous = next;
  }
}


function buildAttendantPose(time: number, stage: string, warningElapsed: number, payingElapsed: number) {
  const npc = new MeshBuilder();
  const skin = hex("#b98768");
  const skinLight = hex("#d2a184");
  const navy = hex("#064f83");
  const uniform = hex("#0875b9");
  const uniformLight = hex("#268dcc");
  const pants = hex("#24333e");
  const boots = hex("#141d25");
  const white = hex("#e6edf0");
  const faceZ = 0.31;
  const bob = Math.sin(time * 1.7) * 0.025;
  const talking = stage === "onFoot" || stage === "fueling" || stage === "payment" || stage === "paying";
  const talkMotion = talking ? Math.sin(time * 3.2) * 0.08 : 0;
  const pointing = stage === "warning"
    ? smooth(0.18, 0.72, warningElapsed) * (1 - smooth(3.9, 4.55, warningElapsed))
    : 0;
  const receiving = stage === "paying" ? smooth(0, 0.9, payingElapsed) : 0;
  const blink = Math.sin(time * 2.3 + 0.6) > 0.992;

  // Piernas y botas firmes sobre la playa de la estación.
  npc.box([-0.2, 0.43, 0], [0.27, 0.91, 0.34], pants);
  npc.box([0.2, 0.43, 0], [0.27, 0.91, 0.34], pants);
  npc.box([-0.22, 0.08, 0.13], [0.42, 0.18, 0.58], boots);
  npc.box([0.22, 0.08, 0.13], [0.42, 0.18, 0.58], boots);

  // Torso joven con uniforme, bolsillo, insignia y movimiento sutil de respiración.
  npc.box([0, 1.23 + bob, 0], [0.92, 1.18, 0.53], uniform, navy);
  npc.box([0, 1.75 + bob, 0.03], [0.42, 0.18, 0.56], white);
  npc.beam([-0.12, 1.72 + bob, faceZ], [0, 1.49 + bob, faceZ + 0.015], 0.045, white);
  npc.beam([0.12, 1.72 + bob, faceZ], [0, 1.49 + bob, faceZ + 0.015], 0.045, white);
  npc.box([-0.27, 1.39 + bob, faceZ + 0.285], [0.23, 0.31, 0.035], uniformLight);
  npc.box([-0.27, 1.42 + bob, faceZ + 0.31], [0.16, 0.055, 0.025], white);

  // Brazo izquierdo: gesticula al conversar y después se extiende para recibir el efectivo.
  const leftShoulder: V3 = [-0.43, 1.62 + bob, 0];
  const leftElbow: V3 = [-0.76 - receiving * 0.18, 1.34 + talkMotion + receiving * 0.14, 0.08];
  const leftHand: V3 = [-1.18 - receiving * 0.18, 1.5 + talkMotion + receiving * 0.05, 0.16];
  npc.beam(leftShoulder, leftElbow, 0.25, navy);
  npc.beam(leftElbow, leftHand, 0.16, skin);
  npc.box(leftHand, [0.23, 0.14, 0.16], skin, skinLight);
  // Brazo derecho: reposo conversacional o gesto claro de señalar al cielo.
  const rightShoulder: V3 = [0.43, 1.62 + bob, 0];
  const rightElbow: V3 = [mix(0.72, 0.82, pointing), mix(1.02 + talkMotion, 2.08, pointing), 0.1];
  const rightWrist: V3 = [mix(0.74, 0.88, pointing), mix(0.91 + talkMotion, 2.73, pointing), 0.2];
  const rightPalm: V3 = [rightWrist[0], rightWrist[1] + 0.06, rightWrist[2] + 0.04];
  npc.beam(rightShoulder, rightElbow, 0.24, navy);
  npc.beam(rightElbow, rightWrist, 0.15, skin);
  npc.box(rightPalm, [0.2, 0.15, 0.16], skin, skinLight);
  if (pointing > 0.08) {
    // Índice extendido verticalmente; los demás dedos quedan recogidos.
    npc.beam([rightPalm[0], rightPalm[1] + 0.04, rightPalm[2] + 0.04],
      [rightPalm[0] + 0.02, rightPalm[1] + 0.58 * pointing, rightPalm[2] + 0.08], 0.055, skinLight);
    for (const finger of [-1, 0, 1]) {
      npc.beam([rightPalm[0] + finger * 0.055, rightPalm[1], rightPalm[2] + 0.04],
        [rightPalm[0] + finger * 0.06, rightPalm[1] - 0.12, rightPalm[2] + 0.11], 0.045, skin);
    }
  } else {
    for (const finger of [-1, 0, 1]) {
      npc.beam([rightPalm[0] + finger * 0.055, rightPalm[1], rightPalm[2] + 0.04],
        [rightPalm[0] + finger * 0.06, rightPalm[1] - 0.09, rightPalm[2] + 0.11], 0.045, skin);
    }
  }

  // Cuello, cabeza, facciones y gorra; el pequeño cambio de mirada enfatiza la advertencia.
  npc.box([0, 1.9 + bob + pointing * 0.04, 0], [0.31, 0.31, 0.3], skin);
  npc.box([0, 2.3 + bob + pointing * 0.11, 0], [0.68, 0.77, 0.57], skin, hex("#a9765b"));
  npc.box([-0.37, 2.3 + bob + pointing * 0.11, 0], [0.13, 0.24, 0.18], skinLight);
  npc.box([0.37, 2.3 + bob + pointing * 0.11, 0], [0.13, 0.24, 0.18], skin);
  npc.box([0, 2.61 + bob, -0.05], [0.64, 0.19, 0.52], hex("#42332e"));
  npc.box([0, 2.68 + bob, -0.06], [0.58, 0.13, 0.5], hex("#332a27"));
  const eyeTone = blink ? skin : hex("#242b30");
  npc.box([-0.15, 2.34 + bob + pointing * 0.11, faceZ + 0.025], [0.06, blink ? 0.018 : 0.07, 0.045], eyeTone);
  npc.box([0.15, 2.34 + bob + pointing * 0.11, faceZ + 0.025], [0.06, blink ? 0.018 : 0.07, 0.045], eyeTone);
  npc.box([-0.15, 2.41 + bob + pointing * 0.11, faceZ + 0.005], [0.12, 0.045, 0.045], hex("#64483d"));
  npc.box([0.15, 2.41 + bob + pointing * 0.11, faceZ + 0.005], [0.12, 0.045, 0.045], hex("#64483d"));
  npc.box([0, 2.24 + bob + pointing * 0.11, faceZ + 0.06], [0.1, 0.16, 0.12], skinLight);
  npc.box([0, 2.08 + bob + pointing * 0.11, faceZ + 0.055], [0.17, 0.035, 0.055], hex("#704b42"));
  npc.box([0, 2.77 + bob + pointing * 0.11, 0], [0.77, 0.2, 0.63], uniform);
  npc.box([0, 2.69 + bob + pointing * 0.11, faceZ + 0.18], [0.8, 0.07, 0.34], navy);
  npc.box([0, 2.78 + bob + pointing * 0.11, faceZ + 0.32], [0.36, 0.1, 0.035], white);
  return npc;
}

function addYPFStation(world: MeshBuilder) {
  const mesh = new MeshBuilder();
  const stationOffset = 6.5;
  const stationOffsetZ = STATION_Z_OFFSET;
  const stationX = 11.2;
  const stationZ = -166;
  const ground = terrainY(stationX + stationOffset, stationZ + stationOffsetZ);
  const blue = hex("#0875b9");
  const deepBlue = hex("#07548b");
  const white = hex("#e6edf0");
  const concrete = hex("#777b7a");

  // Playa de ingreso y pavimento de hormigón, separado de la Ruta 40.
  mesh.quad(
    [0.5, 0.19, -151], [25.5, 0.19, -151],
    [25.5, 0.19, -184], [0.5, 0.19, -184],
    hex("#55595a"),
  );
  mesh.quad(
    [2.8, 0.205, -152], [25.5, 0.205, -152],
    [25.5, 0.205, -154.5], [2.8, 0.205, -154.5],
    hex("#7a7b74"),
  );

  // Edificio de servicios al fondo de la playa.
  mesh.box([20.3, ground + 2.05, -174.8], [8.5, 4.1, 7.4], hex("#d5d8d4"), hex("#b6c0c2"));
  mesh.box([20.3, ground + 4.25, -174.8], [9.0, 0.48, 7.9], deepBlue);
  mesh.box([20.3, ground + 2.5, -170.98], [5.8, 1.8, 0.12], hex("#8eb2c4"), hex("#416477"));
  mesh.box([23.25, ground + 1.55, -170.88], [1.05, 2.65, 0.16], hex("#6b523b"));

  // Marquesina azul de YPF con iluminación blanca inferior.
  mesh.box([11.4, ground + 5.55, stationZ], [18.2, 0.62, 11.2], blue, deepBlue);
  mesh.box([11.4, ground + 5.19, stationZ + 0.02], [18.35, 0.1, 11.3], white);
  mesh.box([11.4, ground + 5.18, stationZ + 5.62], [18.1, 0.72, 0.42], deepBlue);
  addPixelText(mesh, "YPF", 11.4, ground + 5.08, stationZ + 5.86, 0.25, white);
  mesh.box([11.4, ground + 5.0, stationZ - 5.6], [18.1, 0.28, 0.38], hex("#064b7a"));

  // Columnas estructurales blancas con zócalos azules.
  for (const x of [3.5, 19.2]) {
    for (const z of [stationZ - 4.25, stationZ + 4.25]) {
      mesh.box([x, ground + 2.75, z], [0.42, 5.1, 0.42], white);
      mesh.box([x, ground + 0.42, z], [0.62, 0.82, 0.62], deepBlue);
    }
  }

  // Surtidores blancos y azules, pantallas, mangueras y pistolas.
  for (const x of [6.8, 13.7]) {
    mesh.box([x, ground + 0.2, stationZ + 0.6], [3.25, 0.4, 2.0], concrete);
    mesh.box([x, ground + 1.55, stationZ + 0.6], [1.52, 2.45, 1.05], white, hex("#c5d1d4"));
    mesh.box([x, ground + 1.85, stationZ + 1.16], [1.12, 0.66, 0.055], hex("#122b38"));
    mesh.box([x, ground + 1.18, stationZ + 1.17], [1.12, 0.36, 0.055], blue);
    mesh.box([x, ground + 0.35, stationZ + 1.17], [0.52, 0.2, 0.055], deepBlue);
    mesh.beam([x + 0.76, ground + 1.9, stationZ + 0.35], [x + 1.18, ground + 0.8, stationZ + 0.1], 0.075, hex("#202529"));
    mesh.beam([x + 1.18, ground + 0.8, stationZ + 0.1], [x + 0.98, ground + 0.58, stationZ + 0.26], 0.11, hex("#252c30"));
    mesh.box([x + 1.03, ground + 0.53, stationZ + 0.28], [0.16, 0.22, 0.28], hex("#111a20"));
  }

  // Cartel vertical de la estación, visible desde la ruta.
  mesh.box([24.7, ground + 4.35, -160.5], [0.32, 8.4, 0.32], hex("#f1f1e9"));
  mesh.box([24.7, ground + 8.35, -160.5], [3.4, 3.0, 0.34], deepBlue);
  mesh.box([24.7, ground + 8.35, -160.28], [3.18, 2.76, 0.08], blue);
  addPixelText(mesh, "YPF", 24.7, ground + 8.42, -160.19, 0.24, white);
  mesh.box([24.7, ground + 6.15, -160.28], [2.95, 0.1, 0.08], white);

  // Farol de playa y luminarias cálidas debajo de la marquesina.
  for (const x of [4.0, 18.8]) {
    mesh.box([x, ground + 5.1, stationZ], [0.08, 0.08, 0.9], hex("#f6dba8"));
  }
  world.append(mesh, [stationOffset, 0, stationOffsetZ]);
}



function addBikePathAndAerodrome(mesh: MeshBuilder) {
  const pathStart = -258;
  const pathEnd = -76;
  const pathCenter = (z: number) => roadCenter(z) - 12.1;
  const pathSurface = (z: number) => terrainSurfaceY(pathCenter(z), z) + 0.055;

  // Sendero/bicisenda paralelo a la Ruta 40, en el lado izquierdo del conductor.
  // Su pavimento es angosto y continuo: no es otra calzada ni una playa de servicio.
  for (let z = pathStart; z < pathEnd; z += 2.6) {
    const nextZ = Math.min(pathEnd, z + 2.6);
    const x0 = pathCenter(z), x1 = pathCenter(nextZ);
    const y0 = pathSurface(z), y1 = pathSurface(nextZ);
    mesh.quad(
      [x0 - 1.42, y0 - 0.055, z], [x1 - 1.42, y1 - 0.055, nextZ],
      [x1 + 1.42, y1 - 0.055, nextZ], [x0 + 1.42, y0 - 0.055, z],
      hex("#555e60"),
    );
    mesh.quad(
      [x0 - 1.02, y0, z], [x1 - 1.02, y1, nextZ],
      [x1 + 1.02, y1, nextZ], [x0 + 1.02, y0, z],
      hex("#737b79"),
    );
    for (const edge of [-0.91, 0.91]) {
      mesh.quad(
        [x0 + edge - 0.025, y0 + 0.025, z], [x1 + edge - 0.025, y1 + 0.025, nextZ],
        [x1 + edge + 0.025, y1 + 0.025, nextZ], [x0 + edge + 0.025, y0 + 0.025, z],
        hex("#c2c5bd"),
      );
    }
    if (Math.floor((z - pathStart) / 13) % 2 === 0) {
      mesh.box([(x0 + x1) * 0.5, (y0 + y1) * 0.5 + 0.035, (z + nextZ) * 0.5], [0.055, 0.025, 1.4], hex("#d0d1c9"));
    }
  }

  // Cartel bajo de BICISENDA, orientado hacia quienes llegan por la ruta.
  const signZ = -128;
  const signX = pathCenter(signZ);
  const signY = terrainSurfaceY(signX, signZ);
  mesh.box([signX, signY + 1.05, signZ], [0.13, 2.1, 0.13], hex("#403a30"));
  mesh.box([signX, signY + 2.12, signZ], [2.9, 0.88, 0.18], hex("#254d59"), hex("#183944"));
  addPixelText(mesh, "BICISENDA", signX, signY + 2.0, signZ + 0.105, 0.045, hex("#edf0e8"));
  // Símbolo simple de bicicleta debajo del nombre.
  mesh.torusXY(signX - 0.48, signY + 1.43, signZ + 0.11, 0.19, 0.027, hex("#e1e6dd"));
  mesh.torusXY(signX + 0.48, signY + 1.43, signZ + 0.11, 0.19, 0.027, hex("#e1e6dd"));
  mesh.beam([signX - 0.48, signY + 1.43, signZ + 0.12], [signX - 0.08, signY + 1.72, signZ + 0.12], 0.035, hex("#e1e6dd"));
  mesh.beam([signX - 0.08, signY + 1.72, signZ + 0.12], [signX + 0.48, signY + 1.43, signZ + 0.12], 0.035, hex("#e1e6dd"));
  mesh.beam([signX - 0.48, signY + 1.43, signZ + 0.12], [signX + 0.08, signY + 1.43, signZ + 0.12], 0.035, hex("#e1e6dd"));
  mesh.beam([signX + 0.08, signY + 1.43, signZ + 0.12], [signX + 0.32, signY + 1.74, signZ + 0.12], 0.035, hex("#e1e6dd"));

  // Aeródromo El Bolsón: pista asfaltada 18/36, alargada norte-sur y separada del sendero.
  // No se agrega surtidor, marquesina ni edificio comercial: es infraestructura aeronáutica.
  const runwayX = -53.5;
  const runwayStart = -76 + AIRPORT_Z_OFFSET;
  const runwayEnd = -258 + AIRPORT_Z_OFFSET;
  const halfWidth = 7.2;
  const runwayY = (z: number) => terrainSurfaceY(runwayX, z) + 0.055;

  // Banquinas de ripio compactado alrededor de la franja de asfalto.
  for (let z = runwayStart; z > runwayEnd; z -= 4) {
    const nextZ = Math.max(runwayEnd, z - 4);
    const y0 = runwayY(z) - 0.035, y1 = runwayY(nextZ) - 0.035;
    mesh.quad(
      [runwayX - 10.2, y0, z], [runwayX - 10.2, y1, nextZ],
      [runwayX + 10.2, y1, nextZ], [runwayX + 10.2, y0, z],
      hex("#53595b"),
    );
    mesh.quad(
      [runwayX - halfWidth, y0 + 0.035, z], [runwayX - halfWidth, y1 + 0.035, nextZ],
      [runwayX + halfWidth, y1 + 0.035, nextZ], [runwayX + halfWidth, y0 + 0.035, z],
      hex("#343d43"),
    );
  }

  // Líneas blancas laterales y eje discontinuo, marcas inequívocas de pista de aterrizaje.
  for (let z = runwayStart; z > runwayEnd; z -= 4) {
    const nextZ = Math.max(runwayEnd, z - 4);
    const mid = (z + nextZ) * 0.5;
    const y = runwayY(mid) + 0.055;
    for (const side of [-1, 1]) {
      mesh.box([runwayX + side * (halfWidth - 0.32), y, mid], [0.13, 0.035, z - nextZ + 0.04], hex("#d7d8d1"));
    }
    if (Math.floor((runwayStart - mid) / 10) % 2 === 0) {
      mesh.box([runwayX, y + 0.008, mid], [0.22, 0.035, 3.2], hex("#e2e2db"));
    }
  }

  // Franjas de umbral en ambos extremos de la pista.
  for (const thresholdZ of [runwayStart + 5, runwayEnd - 5]) {
    const y = runwayY(thresholdZ) + 0.075;
    for (let i = 0; i < 8; i++) {
      const x = runwayX - 6.1 + i * 1.74;
      mesh.box([x, y, thresholdZ], [0.82, 0.035, 2.6], hex("#e4e4dc"));
    }
  }

  // Luces bajas de borde: blancas y ámbar, nunca postes de estación de servicio.
  for (let z = runwayStart + 8, index = 0; z > runwayEnd - 8; z -= 10, index++) {
    for (const side of [-1, 1]) {
      const x = runwayX + side * (halfWidth + 0.55);
      const y = runwayY(z) + 0.045;
      mesh.box([x, y, z], [0.18, 0.12, 0.18], index % 4 === 0 ? hex("#d6b985") : hex("#c5d8dc"));
    }
  }

  // Calle de rodaje y plataforma de hormigón junto al hangar.
  const apronY = terrainSurfaceY(-68, -165 + AIRPORT_Z_OFFSET) + 0.04;
  mesh.quad(
    [-74, apronY, -181 + AIRPORT_Z_OFFSET], [-59, apronY, -181 + AIRPORT_Z_OFFSET],
    [-59, apronY, -148 + AIRPORT_Z_OFFSET], [-74, apronY, -148 + AIRPORT_Z_OFFSET],
    hex("#51595d"),
  );
  mesh.quad(
    [-69, apronY + 0.012, -181 + AIRPORT_Z_OFFSET], [-61, apronY + 0.012, -181 + AIRPORT_Z_OFFSET],
    [-61, apronY + 0.012, -148 + AIRPORT_Z_OFFSET], [-69, apronY + 0.012, -148 + AIRPORT_Z_OFFSET],
    hex("#424c52"),
  );

  // Hangar bajo de chapa gris, con portón ancho orientado hacia la pista.
  const hangarGround = terrainSurfaceY(-78, -165 + AIRPORT_Z_OFFSET);
  const hangarZ = -165 + AIRPORT_Z_OFFSET;
  mesh.box([-78, hangarGround + 2.0, hangarZ], [11.2, 4.0, 13.0], hex("#737b7c"), hex("#4b565c"));
  mesh.box([-78, hangarGround + 4.12, hangarZ], [11.8, 0.34, 13.6], hex("#343f48"), hex("#202a31"));
  mesh.box([-72.34, hangarGround + 1.72, hangarZ], [0.08, 3.2, 7.4], hex("#26343b"));
  mesh.box([-72.28, hangarGround + 3.25, hangarZ], [0.12, 0.12, 7.8], hex("#a94f42"));
  for (const z of [-170.4, -159.6]) {
    mesh.box([-72.18, hangarGround + 1.75, z + AIRPORT_Z_OFFSET], [0.15, 3.3, 0.16], hex("#a6ada9"));
  }

  // Avioneta liviana estacionada en la plataforma; fuselaje, alas, cola y tren de aterrizaje.
  const planeX = -65.4, planeZ = -164.5 + AIRPORT_Z_OFFSET;
  const planeY = terrainSurfaceY(planeX, planeZ) + 1.0;
  const fuselage = hex("#c5c8bd");
  const wing = hex("#d8d9cf");
  mesh.box([planeX, planeY, planeZ], [0.58, 0.5, 5.4], fuselage, hex("#8d999a"));
  mesh.beam([planeX - 4.25, planeY + 0.08, planeZ - 0.3], [planeX + 4.25, planeY + 0.08, planeZ - 0.3], 0.24, wing);
  mesh.beam([planeX - 1.55, planeY + 0.11, planeZ + 2.05], [planeX + 1.55, planeY + 0.11, planeZ + 2.05], 0.16, wing);
  mesh.box([planeX, planeY + 0.12, planeZ + 2.3], [0.2, 0.75, 0.32], hex("#a54c43"));
  mesh.box([planeX, planeY - 0.34, planeZ - 0.1], [0.08, 0.52, 0.09], hex("#1d2529"));
  mesh.box([planeX - 0.54, planeY - 0.32, planeZ + 0.65], [0.08, 0.5, 0.09], hex("#1d2529"));
  mesh.box([planeX + 0.54, planeY - 0.32, planeZ + 0.65], [0.08, 0.5, 0.09], hex("#1d2529"));
  mesh.beam([planeX - 0.72, planeY + 0.02, planeZ - 2.78], [planeX + 0.72, planeY + 0.02, planeZ - 2.78], 0.08, hex("#515b60"));

  // Cerco perimetral bajo de malla metálica, para separar la zona operativa del espacio público.
  const fenceX = runwayX + 11.6;
  for (let z = runwayStart - 1; z > runwayEnd + 1; z -= 10) {
    const y = terrainSurfaceY(fenceX, z);
    mesh.box([fenceX, y + 0.86, z], [0.09, 1.72, 0.09], hex("#454f53"));
    mesh.beam([fenceX, y + 0.48, z], [fenceX, y + 1.55, z], 0.025, hex("#7b8585"));
    mesh.beam([fenceX - 0.05, y + 0.55, z], [fenceX + 0.05, y + 1.45, z], 0.018, hex("#9aa3a0"));
  }
  for (const height of [0.45, 1.15, 1.58]) {
    mesh.beam(
      [fenceX, terrainSurfaceY(fenceX, runwayStart) + height, runwayStart],
      [fenceX, terrainSurfaceY(fenceX, runwayEnd) + height, runwayEnd],
      0.025,
      hex("#707a7d"),
    );
  }

  // Mangas de viento: mástil y cono rojo/blanco cerca del extremo norte.
  const sockX = runwayX + 9.4, sockZ = runwayStart + 17;
  const sockY = terrainSurfaceY(sockX, sockZ);
  mesh.box([sockX, sockY + 2.7, sockZ], [0.09, 5.4, 0.09], hex("#626d73"));
  mesh.beam([sockX, sockY + 5.25, sockZ], [sockX + 0.85, sockY + 4.9, sockZ - 1.9], 0.35, hex("#bf5d4d"));
  mesh.beam([sockX + 0.85, sockY + 4.9, sockZ - 1.9], [sockX + 1.55, sockY + 4.68, sockZ - 3.35], 0.27, hex("#e5e0d2"));

  // Línea baja de árboles nativos más allá del cerco, sin tapar el rectángulo de la pista.
  const treeLine = randomSource(7441);
  for (let i = 0; i < 20; i++) {
    const z = runwayStart - 4 - i * 9.0;
    const x = -171.0 + treeLine() * 3.5;
    const height = 7.0 + treeLine() * 5.0;
    addPine(mesh, x, z, terrainSurfaceY(x, z), height, Math.floor(treeLine() * 1000));
  }
}


function addSchoolAndFootballField(world:MeshBuilder){
  const m=new MeshBuilder();
  const cx=-107,cz=-166,hw=19,hl=33,y=-.075,ly=y+.055,l=cx-hw,r=cx+hw,n=cz+hl,f=cz-hl,white=hex("#eee9dc");
  // Cancha de tierra apisonada, no de césped.
  m.quad([l,y,n],[l,y,f],[r,y,f],[r,y,n],hex("#a17a4d"));
  const soil=["#aa8052","#967047","#b28a5c","#8f6948","#ad8050"];
  for(let i=0;i<24;i++){const x=l+1+(i*13%34),z=n-2-i*2.65;m.quad([x,y+.012,z],[x+5,y+.012,z-.6],[x+5,y+.012,z-1.5],[x,y+.012,z-.9],hex(soil[i%soil.length]!));}
  // Perímetro, mitad, círculo central y áreas.
  m.box([l,ly,cz],[.12,.045,hl*2],white);m.box([r,ly,cz],[.12,.045,hl*2],white);
  m.box([cx,ly,n],[hw*2,.045,.12],white);m.box([cx,ly,f],[hw*2,.045,.12],white);
  m.box([cx,ly+.006,cz],[hw*2,.045,.11],white);
  for(let i=0;i<32;i++){const a=i/32*Math.PI*2,b=(i+1)/32*Math.PI*2;m.beam([cx+Math.cos(a)*7.1,ly+.02,cz+Math.sin(a)*7.1],[cx+Math.cos(b)*7.1,ly+.02,cz+Math.sin(b)*7.1],.065,white);}
  for(const end of [n,f]){
    const dir=end===n?-1:1,pz=end+dir*9,sz=end+dir*3.8;
    m.box([cx,ly,pz],[25,.04,.09],white);m.box([cx,ly,sz],[10,.04,.08],white);
    for(const side of [-1,1]){m.box([cx+side*12.5,ly,(end+pz)/2],[.08,.04,Math.abs(end-pz)],white);m.box([cx+side*5,ly,(end+sz)/2],[.08,.04,Math.abs(end-sz)],white);}
    const gw=7.1,gh=2.3,back=end+dir*2;
    for(const side of [-1,1]){const x=cx+side*gw/2;m.beam([x,ly,end],[x,ly+gh,end],.15,hex("#f1eee5"));m.beam([x,ly+.02,end],[x,ly+.02,back],.06,hex("#d0d3cc"));}
    m.beam([cx-gw/2,ly+gh,end],[cx+gw/2,ly+gh,end],.15,hex("#f1eee5"));m.beam([cx-gw/2,ly,back],[cx+gw/2,ly,back],.045,hex("#c8ceca"));
    for(let i=0;i<=4;i++){const x=cx-gw/2+i*gw/4;m.beam([x,ly,end],[x,ly+gh,back],.02,hex("#cbd0ca"));}
  }
  // Alambrado completamente cerrado, con postes, diagonales y travesaños.
  const fl=l-2.2,fr=r+2.2,fn=n+2.2,ff=f-2.2,fh=2.15;
  for(const x of [fl,fr]){
    for(let z=ff;z<=fn;z+=6.5)m.box([x,terrainSurfaceY(x+FIELD_X_OFFSET,z+FIELD_Z_OFFSET)+fh/2,z],[.1,fh,.1],hex("#4c5555"));
    for(const h of [.42,1.18,fh])m.beam([x,h,ff],[x,h,fn],.03,hex("#7c8580"));
    for(let z=ff;z<fn;z+=3.3){m.beam([x,.4,z],[x,fh,z+1.65],.018,hex("#9aa09a"));m.beam([x,fh,z],[x,.4,z+1.65],.018,hex("#9aa09a"));}
  }
  for(const z of [ff,fn]){
    for(let x=fl;x<=fr;x+=6)m.box([x,terrainSurfaceY(x+FIELD_X_OFFSET,z+FIELD_Z_OFFSET)+fh/2,z],[.1,fh,.1],hex("#4c5555"));
    for(const h of [.42,1.18,fh])m.beam([fl,h,z],[fr,h,z],.03,hex("#7c8580"));
  }
  for(const x of [cx-3,cx+3])m.beam([x,0,ff],[x,2,ff],.06,hex("#d0d0c8"));
  for(const x of [l-4,r+4]){m.box([x,4,cz],[.16,8,.16],hex("#4a5053"));m.box([x,7.8,cz],[.42,.22,.32],hex("#f1d5a0"));}
  // Escuela barrial detrás de la cancha.
  const sx=-141,sz=-166,gy=terrainSurfaceY(sx+FIELD_X_OFFSET,sz+FIELD_Z_OFFSET);
  m.box([sx,gy+2.45,sz],[24,4.9,28],hex("#d5c5a1"),hex("#b7aa8c"));
  m.box([sx,gy+4.98,sz],[24.8,.38,28.8],hex("#a5503d"),hex("#713f36"));
  m.box([sx+12.08,gy+.72,sz],[.16,1.44,27.2],hex("#78796c"));
  for(const z of [-176,-169,-161,-154]){m.box([sx+12.18,gy+2.85,z],[.11,1.42,2.15],hex("#344f60"));m.box([sx+12.25,gy+2.85,z],[.035,1.14,1.8],hex("#9bb6b9"));}
  m.box([sx+12.22,gy+1.45,sz+1],[.28,2.9,3],hex("#72513c"));m.box([sx+12.95,gy+2.95,sz],[1.5,.18,4.8],hex("#36566a"));
  for(let i=0;i<3;i++)m.box([sx+13+i*.38,gy+.12+i*.13,sz],[.8,.24,3.4],hex("#afa58e"));
  m.box([sx+12.36,gy+4.35,sz],[.14,.72,7.6],hex("#244b60"));addPixelTextYZ(m,"ESCUELA",gy+4.25,sz,sx+12.44,.075,hex("#f2eddb"));
  m.quad([sx+12.1,gy+.025,sz-11],[sx+12.1,gy+.025,sz+11],[sx+14.2,gy+.025,sz+11],[sx+14.2,gy+.025,sz-11],hex("#777466"));
  m.box([sx+16,gy+3.5,sz-12],[.12,7,.12],hex("#6a6656"));m.beam([sx+16,gy+6.7,sz-12],[sx+18.8,gy+6,sz-12],.12,hex("#f1e6cf"));
  // Traslado conjunto: misma cancha, alambrado, arcos y escuela; queda después del aeropuerto y la YPF, junto a la ruta.
  world.append(m,[FIELD_X_OFFSET,0,FIELD_Z_OFFSET]);
}
function buildPathPedestrian(kind:"walk"|"run",jacket:string,skin:string,gait=Math.PI/2){
  const m=new MeshBuilder(),cloth=hex(jacket),flesh=hex(skin),dark=hex("#29343a"),stride=kind==="run"?.3:.15,swing=kind==="run"?.25:.12;
  const cycle=Math.sin(gait),lift=Math.max(0,Math.cos(gait))*.075;
  const leftStep=-stride*cycle,rightStep=stride*cycle,armSwing=swing*cycle;
  m.box([0,1.02,0],[.39,.64,.26],cloth,dark);m.box([0,1.72,0],[.27,.31,.27],flesh);m.box([0,1.9,-.035],[.29,.09,.27],hex("#49392e"));
  m.beam([-.12,.76,0],[leftStep,.15+lift,-.16],.12,dark);m.beam([.12,.76,0],[rightStep,.15+Math.max(0,-Math.cos(gait))*.075,.16],.12,dark);
  m.box([leftStep,.08+lift,-.2],[.22,.12,.34],hex("#d4d0c5"));m.box([rightStep,.08+Math.max(0,-Math.cos(gait))*.075,.12],[.22,.12,.34],hex("#d4d0c5"));
  m.beam([-.23,1.3,0],[-.36-armSwing,.93,-.11],.105,cloth);m.beam([-.36-armSwing,.93,-.11],[-.42-armSwing,.73,-.16],.07,flesh);
  m.beam([.23,1.3,0],[.36+armSwing,.94,.11],.105,cloth);m.beam([.36+armSwing,.94,.11],[.42+armSwing,.74,.16],.07,flesh);return m;
}
function buildPathCyclist(jacket:string){
  const m=new MeshBuilder(),frame=hex("#202b31"),rubber=hex("#171d21"),skin=hex("#c99473"),cloth=hex(jacket);
  m.torusYZ(0,.43,-.64,.37,.035,rubber);m.torusYZ(0,.43,.64,.37,.035,rubber);
  const rear:V3=[0,.43,-.64],crank:V3=[0,.48,-.04],front:V3=[0,.43,.64],seat:V3=[0,.91,-.31],handle:V3=[0,.91,.55];
  m.beam(rear,crank,.055,frame);m.beam(crank,front,.055,frame);m.beam(front,seat,.055,frame);m.beam(seat,rear,.055,frame);m.beam(seat,crank,.055,frame);m.beam(seat,handle,.055,frame);
  m.beam(handle,[0,1.02,.68],.055,hex("#aeb7b4"));m.beam([0,.99,-.31],[0,1.35,.11],.2,cloth);m.box([0,1.55,.19],[.25,.26,.25],skin);m.box([0,1.68,.2],[.29,.12,.28],hex("#d6a34f"));
  m.beam([0,1.32,.1],[0,.97,.62],.08,cloth);m.beam([0,.97,.62],[0,.92,.68],.055,skin);return m;
}
function buildOncomingCar(
  body:string,
  cabin:string,
  style:"sedan"|"hatchback"|"suv"="sedan",
){
  const m=new MeshBuilder();
  const paint=hex(body),paintLight=hex("#d4d2c7"),paintDark=hex("#313a40");
  const glass=hex(cabin),glassHighlight=hex("#91a5a8");
  const rubber=hex("#151a1e"),rubberEdge=hex("#30393d");
  const metal=hex("#8b9698"),metalDark=hex("#333b40");
  const frontLamp=hex("#fff0c8"),rearLamp=hex("#b94d43");
  const suv=style==="suv",hatch=style==="hatchback";
  const roofY=suv ? 1.69 : hatch ? 1.55 : 1.51;
  const roofWidth=suv ? 0.69 : 0.65;
  const wheelRadius=suv ? 0.37 : 0.33;
  const wheelZ=suv ? 1.29 : 1.34;

  // Plataforma baja y carrocería principal, con capó y baúl diferenciados.
  m.box([0,.43,0],[1.74,.27,4.02],paintDark);
  m.box([0,.64,0],[1.86,.46,4.18],paint,paintDark);
  m.box([0,.80,-1.34],[1.69,.20,1.22],paint,paintLight);
  m.box([0,.79,1.48],[1.68,.19,.88],paint,paintDark);
  m.box([0,.70,-1.98],[1.78,.28,.14],metalDark);
  m.box([0,.70,1.99],[1.78,.25,.14],metalDark);
  m.box([0,.55,-2.075],[1.72,.12,.16],paintDark);
  m.box([0,.55,2.075],[1.72,.12,.16],paintDark);

  // Cabina trapezoidal, parabrisas inclinado y techo más angosto.
  const cabinFront=-1.01;
  const cabinRear=hatch ? 1.18 : 0.94;
  const roofFront=suv ? -0.54 : -0.48;
  const roofRear=hatch ? 0.88 : 0.56;
  m.box([0,roofY+.035,(roofFront+roofRear)*.5],[roofWidth*2,.13,roofRear-roofFront],paintLight,paint);
  m.quad(
    [-.78,1.075,cabinFront],[.78,1.075,cabinFront],
    [.62,roofY-.055,roofFront],[-.62,roofY-.055,roofFront],
    glass,
  );
  m.quad(
    [.62,roofY-.055,roofRear],[-.62,roofY-.055,roofRear],
    [-.75,1.065,cabinRear],[.75,1.065,cabinRear],
    glass,
  );

  // Ventanillas laterales, montantes, espejos, juntas y manijas.
  for(const side of [-1,1]){
    const xBottom=side*.805,xTop=side*(roofWidth+.015);
    const lowerY=1.07,upperY=roofY-.065;
    m.quad(
      [xBottom,lowerY,cabinFront+.08],[xBottom,lowerY,-.13],
      [xTop,upperY,roofFront+.17],[xTop,upperY,roofFront-.08],
      glass,
    );
    m.quad(
      [xBottom,lowerY,.04],[xBottom,lowerY,cabinRear-.09],
      [xTop,upperY,roofRear-.12],[xTop,upperY,roofFront+.10],
      glass,
    );
    m.beam([side*.81,1.04,cabinFront+.03],[side*(roofWidth+.02),upperY,roofFront-.08],.045,paintDark);
    m.beam([side*.81,1.04,-.08],[side*(roofWidth+.02),upperY,roofFront+.12],.038,paintDark);
    m.beam([side*.81,1.04,cabinRear-.03],[side*(roofWidth+.02),upperY,roofRear-.10],.045,paintDark);
    m.beam([side*.925,1.04,-.77],[side*.925,1.18,-.70],.095,paintDark);
    m.box([side*.965,1.17,-.71],[.16,.12,.25],paint,metalDark);
    m.beam([side*.934,.55,-.48],[side*.934,.91,-.48],.018,paintDark);
    m.beam([side*.934,.55,.70],[side*.934,.91,.70],.018,paintDark);
    m.box([side*.944,.91,.18],[.035,.055,.22],metal);
    m.beam([side*.91,.68,-1.55],[side*.91,.68,1.72],.025,paintLight);
    m.beam([side*.91,.35,-1.48],[side*.91,.35,1.55],.045,metalDark);
  }

  // Nervaduras del capó, limpiaparabrisas y un reflejo tenue en los cristales.
  m.beam([-.55,.916,-1.83],[-.47,.925,-1.12],.025,paintLight);
  m.beam([.55,.916,-1.83],[.47,.925,-1.12],.025,paintLight);
  m.beam([-.48,1.105,cabinFront+.035],[.48,1.105,cabinFront+.035],.025,metalDark);
  m.beam([-.53,1.12,-.83],[-.11,1.12,-.91],.018,metal);
  m.beam([.53,1.12,-.83],[.11,1.12,-.91],.018,metal);

  // Parrilla, paragolpes, ópticas delanteras y traseras.
  m.box([0,.72,-2.055],[.76,.24,.055],metalDark);
  m.box([0,.72,-2.087],[.45,.12,.025],hex("#11191e"));
  for(const side of [-1,1]){
    m.box([side*.62,.78,-2.06],[.38,.18,.055],frontLamp,hex("#d4c8a6"));
    m.box([side*.77,.77,-2.04],[.11,.13,.045],hex("#dca05e"));
    m.box([side*.64,.49,-2.055],[.28,.075,.04],hex("#252d32"));
    m.box([side*.65,.72,2.055],[.34,.16,.055],rearLamp,hex("#713a36"));
    m.box([side*.65,.51,2.055],[.26,.07,.035],hex("#d9d3c4"));
  }
  m.box([0,.76,-2.09],[.14,.075,.035],metal);
  m.box([0,.63,2.065],[.65,.075,.045],metalDark);
  m.beam([-.54,.91,2.00],[.54,.91,2.00],.025,metal);

  // Neumáticos redondeados y llantas metálicas.
  for(const side of [-1,1]){
    for(const z of [-wheelZ,wheelZ]){
      m.torusYZ(side*.936,.405,z,wheelRadius,.085,rubber);
      m.torusYZ(side*.994,.405,z,wheelRadius*.55,.027,metal);
      m.torusYZ(side*1.006,.405,z,wheelRadius*.24,.018,rubberEdge);
      m.sphere(side*1.012,.405,z,.075,metalDark,9,6);
    }
  }

  m.quad(
    [-.57,roofY+.102,roofFront+.06],[.57,roofY+.102,roofFront+.06],
    [.57,roofY+.102,roofRear-.06],[-.57,roofY+.102,roofRear-.06],
    glassHighlight,
  );
  if(suv){
    for(const side of [-1,1]){
      m.beam([side*.54,roofY+.12,roofFront+.05],[side*.54,roofY+.12,roofRear-.08],.035,metalDark);
    }
  }
  m.box([0,.91,2.10],[.78,.075,.04],paintDark);
  return m;
}

function buildFootballPlayer(jersey:string,shorts:string,pose:number){
  const m=new MeshBuilder(),shirt=hex(jersey),pants=hex(shorts),skin=hex("#c99576"),boots=hex("#272b2c");
  const stride=pose%2===0?.22:-.22,arm=pose%2===0?.18:-.18;
  m.box([0,1.13,0],[.45,.68,.3],shirt,hex("#29333a"));
  m.box([0,.76,0],[.4,.22,.31],pants);
  m.box([0,1.66,0],[.27,.31,.27],skin);
  m.box([0,1.83,-.02],[.29,.08,.28],hex("#513b2f"));
  m.beam([-.13,1.31,0],[-.3-arm,1.02,-.08],.11,shirt);
  m.beam([-.3-arm,1.02,-.08],[-.34-arm,.88,-.1],.075,skin);
  m.beam([.13,1.31,0],[.3+arm,1.02,.08],.11,shirt);
  m.beam([.3+arm,1.02,.08],[.34+arm,.88,.1],.075,skin);
  m.beam([-.12,.67,0],[-stride,.22,-.12],.13,pants);
  m.beam([.12,.67,0],[stride,.22,.12],.13,pants);
  m.box([-stride,.12,-.2],[.24,.13,.36],boots);
  m.box([stride,.12,.18],[.24,.13,.36],boots);
  return m;
}
function buildFootballBall(){
  const m=new MeshBuilder();m.sphere(0,0,0,.24,hex("#eeeae0"),14,9);
  const black=hex("#20252a");
  m.triangle([.205,.09,0],[.205,-.045,.13],[.205,-.13,-.035],black);
  m.triangle([.17,.13,-.09],[.22,.02,-.14],[.18,-.08,-.12],black);
  m.triangle([.17,.12,.1],[.22,.02,.15],[.18,-.09,.1],black);
  return m;
}

function buildArmedThreatBody(){
  const m=new MeshBuilder();
  const coat=hex("#34343a"),coatLight=hex("#55515a"),pants=hex("#252b34"),skin=hex("#c99576");
  const hair=hex("#282329"),dark=hex("#171a20"),white=hex("#f1e8df");
  // Cuerpo, piernas y cabeza del hombre, orientado hacia el conductor (+Z).
  m.box([0,1.13,0],[.58,.78,.34],coat,coatLight);
  m.box([0,.73,0],[.43,.22,.32],pants);
  m.beam([-.13,.66,0],[-.2,.19,-.02],.17,pants);
  m.beam([.13,.66,0],[.2,.19,-.02],.17,pants);
  m.box([-.2,.1,.05],[.3,.14,.48],dark);
  m.box([.2,.1,.05],[.3,.14,.48],dark);
  m.box([0,1.63,0],[.22,.19,.22],skin);
  m.box([0,2.02,0],[.62,.69,.52],skin,hex("#ab785f"));
  m.box([0,2.36,-.015],[.64,.19,.55],hair);
  m.box([-.33,2.02,0],[.12,.22,.17],skin);
  m.box([.33,2.02,0],[.12,.22,.17],skin);
  // Ojos muy abiertos y boca abierta: miedo visible antes de que se enfurezca.
  m.box([-.145,2.08,.271],[.145,.16,.035],white);
  m.box([.145,2.08,.271],[.145,.16,.035],white);
  m.box([-.145,2.075,.296],[.052,.095,.025],dark);
  m.box([.145,2.075,.296],[.052,.095,.025],dark);
  m.beam([-.235,2.235,.275],[-.075,2.29,.29],.065,hair);
  m.beam([.075,2.29,.29],[.235,2.235,.275],.065,hair);
  m.box([0,1.82,.278],[.15,.19,.045],dark);
  m.box([0,1.82,.304],[.075,.11,.018],hex("#813f43"));
  return m;
}
function buildArmedThreatArms(){
  const m=new MeshBuilder();
  const coat=hex("#34343a"),skin=hex("#c99576"),skinLight=hex("#d9a786");
  const metal=hex("#3d444a"),metalLight=hex("#697178"),dark=hex("#171a20");
  const wood=hex("#754b30"),woodLight=hex("#9a6944"),woodDark=hex("#523522");

  // Brazo izquierdo adelantado para sujetar el guardamanos del AK.
  const leftShoulder:V3=[-.25,1.43,0];
  const leftElbow:V3=[-.46,1.34,.56];
  const leftWrist:V3=[-.115,1.79,1.29];
  m.beam(leftShoulder,leftElbow,.23,coat);
  m.ellipsoid(leftElbow[0],leftElbow[1],leftElbow[2],.125,.13,.14,coat,8,5);
  m.beam(leftElbow,leftWrist,.14,skin);
  m.ellipsoid(leftWrist[0],leftWrist[1],leftWrist[2],.13,.085,.17,skin,9,6);
  m.box([-.10,1.79,1.34],[.23,.12,.23],skin,skinLight);
  for(let finger=0;finger<4;finger++){
    const x=-.185+finger*.047;
    m.beam([x,1.755,1.36],[x+.018,1.725,1.49],.035,skinLight);
  }
  m.beam([-.205,1.82,1.28],[-.04,1.83,1.38],.045,skin);

  // Brazo derecho colocado sobre la empuñadura y el disparador.
  const rightShoulder:V3=[.25,1.43,0];
  const rightElbow:V3=[.39,1.55,.34];
  const rightWrist:V3=[.105,1.79,.69];
  m.beam(rightShoulder,rightElbow,.23,coat);
  m.ellipsoid(rightElbow[0],rightElbow[1],rightElbow[2],.13,.13,.14,coat,8,5);
  m.beam(rightElbow,rightWrist,.145,skin);
  m.ellipsoid(rightWrist[0],rightWrist[1],rightWrist[2],.13,.09,.16,skin,9,6);
  m.box([.09,1.79,.72],[.21,.13,.22],skin,skinLight);
  for(let finger=0;finger<4;finger++){
    const x=.005+finger*.048;
    m.beam([x,1.755,.73],[x+.012,1.715,.83],.034,skinLight);
  }
  m.beam([.17,1.82,.62],[.08,1.84,.72],.045,skin);

  // AK-47 low-poly: culata de madera, cajón metálico y cañón largo hacia delante (+Z).
  m.box([.035,1.86,.34],[.205,.19,.56],wood,woodDark);
  m.box([.035,1.86,.075],[.22,.205,.11],woodDark);
  m.box([.035,1.875,.82],[.235,.235,.78],metal,dark);
  m.box([.035,2.005,.82],[.225,.055,.72],metalLight,dark);
  m.box([.035,1.925,.43],[.245,.045,.24],metalLight);

  // Empuñadura de pistola separada del cargador y guardamonte.
  m.beam([.04,1.78,.63],[.07,1.49,.53],.16,wood);
  m.beam([.07,1.49,.53],[.08,1.45,.61],.14,woodDark);
  m.beam([.0,1.77,.76],[.13,1.61,.81],.035,metalLight);
  m.beam([-.025,1.76,.69],[.15,1.76,.69],.035,metalLight);

  // Cargador curvo característico del AK, construido por secciones que forman su arco.
  const magazinePath:V3[]=[
    [.035,1.77,.96],[.035,1.65,1.00],[.035,1.53,.98],
    [.035,1.42,.91],[.035,1.34,.81],[.035,1.31,.69],
    [.035,1.33,.57],
  ];
  for(let i=0;i<magazinePath.length-1;i++){
    m.beam(magazinePath[i]!,magazinePath[i+1]!,.205,metal);
  }
  m.box([.035,1.52,.975],[.225,.11,.19],metalLight,dark);
  m.box([.035,1.335,.65],[.19,.055,.11],dark);

  // Guardamanos delantero de madera, debajo de la mano de apoyo.
  m.box([.035,1.88,1.34],[.25,.20,.68],wood,woodDark);
  m.box([.035,1.988,1.33],[.19,.035,.58],woodLight);
  m.beam([-.105,1.81,1.08],[-.105,1.81,1.61],.035,woodDark);
  m.beam([.175,1.81,1.08],[.175,1.81,1.61],.035,woodDark);

  // Tubo de gases, cañón, punto de mira delantero y freno de boca.
  m.beam([.035,2.015,1.54],[.035,2.015,1.96],.075,metal);
  m.beam([.035,1.94,1.58],[.035,1.94,2.02],.052,metalLight);
  m.box([.035,2.09,1.73],[.15,.17,.12],metal,dark);
  m.beam([.035,2.16,1.73],[.035,2.30,1.73],.035,metalLight);
  m.box([.035,2.015,1.99],[.105,.10,.12],dark,metalLight);
  m.box([.035,2.005,2.085],[.13,.085,.075],metalLight,dark);

  // Alza trasera y remaches visibles del cajón.
  m.box([.035,2.075,.55],[.105,.11,.16],dark,metalLight);
  for(const x of [-.09,.16]){
    m.sphere(x,1.89,.60,.025,metalLight,7,5);
    m.sphere(x,1.89,1.05,.025,metalLight,7,5);
  }
  return m;
}
function buildThreatAngryBrows(){
  const m=new MeshBuilder(),hair=hex("#282329");
  m.beam([-.24,2.29,.282],[-.07,2.205,.305],.07,hair);
  m.beam([.07,2.205,.305],[.24,2.29,.282],.07,hair);
  return m;
}
function buildSignalLens(){const m=new MeshBuilder();m.sphere(0,0,0,.135,hex("#ff312b"),14,9);return m;}
function buildStylizedBlood(){
  const m=new MeshBuilder(),red=hex("#8e2426"),bright=hex("#b83b36");
  m.sphere(0,.055,0,.23,red,12,6);m.sphere(.32,.045,.12,.105,bright,10,6);
  m.sphere(-.28,.04,-.16,.09,red,10,6);m.sphere(.12,.035,-.28,.07,bright,9,5);
  m.sphere(-.13,.03,.27,.065,red,9,5);return m;
}
function buildCrashExplosion(){
  const m=new MeshBuilder();
  m.cone(0,0,0,1.15,2.3,9,hex("#c83e2d"),hex("#f45b32"));
  m.cone(0,.18,-.08,.78,1.9,8,hex("#f07b32"),hex("#ffb34f"));
  m.cone(0,.42,-.12,.42,1.2,7,hex("#ffd16c"),hex("#fff0ae"));
  m.cone(-.55,.1,.18,.48,1.35,7,hex("#6f625a"),hex("#97877a"));
  m.cone(.48,.06,-.16,.42,1.15,7,hex("#504d4c"),hex("#8b7766"));
  for(let i=0;i<12;i++){
    const a=i/12*Math.PI*2,dist=1+(i%3)*.24,x=Math.cos(a)*dist,z=Math.sin(a)*dist*.55,y=.45+(i%4)*.28;
    m.box([x,y,z],[.16,.18,.16],i%2?hex("#f5a34c"):hex("#a94d36"));
  }
  return m;
}

function buildCampingMeteorite() {
  const rock = new MeshBuilder();
  rock.ellipsoid(0,0,0,0.96,0.78,1.08,hex("#51453d"),8,5);
  rock.ellipsoid(-0.28,0.22,0.18,0.46,0.40,0.42,hex("#766052"),7,4);
  rock.ellipsoid(0.34,-0.16,-0.22,0.42,0.36,0.48,hex("#302e2b"),7,4);
  rock.ellipsoid(-0.08,-0.31,-0.58,0.26,0.21,0.23,hex("#a34b2b"),7,4);
  rock.ellipsoid(0.36,0.24,0.43,0.23,0.18,0.20,hex("#f28a39"),7,4);
  rock.beam([-0.52,0.10,0.53],[-0.18,0.37,0.58],0.075,hex("#ffad4b"));
  rock.beam([0.18,-0.43,-0.45],[0.52,-0.16,-0.48],0.06,hex("#e55c2e"));
  rock.ellipsoid(0.02,0.02,0.82,0.20,0.17,0.12,hex("#ffc36a"),7,4);
  return rock;
}
function buildCampingMeteorTrail() {
  const trail = new MeshBuilder();
  trail.cone(0,0,0,1.72,12.5,8,hex("#b63822"),hex("#ff6b2e"));
  trail.ellipsoid(0,1.2,0,1.18,3.0,1.16,hex("#f15c25"),8,5);
  trail.ellipsoid(0,0.58,0,0.78,2.0,0.78,hex("#ffb13f"),8,5);
  trail.ellipsoid(0.05,0.35,0.02,0.42,1.3,0.43,hex("#fff0a3"),7,5);
  return trail;
}
function buildCampingMeteorSmoke() {
  const smoke = new MeshBuilder();
  smoke.ellipsoid(0,0,0,0.88,1.0,0.82,hex("#37383a"),8,5);
  smoke.ellipsoid(-0.48,0.28,0.12,0.62,0.78,0.58,hex("#555253"),8,5);
  smoke.ellipsoid(0.42,0.42,-0.18,0.68,0.86,0.62,hex("#68605b"),8,5);
  smoke.ellipsoid(0.02,0.85,0.08,0.56,0.68,0.56,hex("#77706a"),8,5);
  return smoke;
}
function buildCampingMeteorShockwave() {
  const wave = new MeshBuilder();
  wave.torusXZ(0,0,0,1,0.07,hex("#ffc47b"));
  return wave;
}

function buildWorld() {
  const world = new MeshBuilder();
  const random = randomSource(4081);
  const destinationSignZ = DESTINATION_SIGN_Z;

  // Terreno patagónico nocturno: relieve poligonal y valores oscuros para que destaque la luz del auto.
  // El suelo debe llegar hasta la base exterior de todas las cordilleras,
  // no quedarse corto antes de las montañas del fondo.
  const xSteps = 92, zSteps = 220;
  const terrainMinX = -320, terrainWidth = 500;
  for (let zi = 0; zi < zSteps; zi++) {
    const z0 = -760 + (zi / zSteps) * 778;
    const z1 = -760 + ((zi + 1) / zSteps) * 778;
    for (let xi = 0; xi < xSteps; xi++) {
      const x0 = terrainMinX + (xi / xSteps) * terrainWidth;
      const x1 = terrainMinX + ((xi + 1) / xSteps) * terrainWidth;
      // Hunde el terreno solo bajo la bajada para que la malla verde no atraviese el asfalto.
      const a: V3 = [x0, terrainSurfaceY(x0, z0), z0];
      const b: V3 = [x0, terrainSurfaceY(x0, z1), z1];
      const c: V3 = [x1, terrainSurfaceY(x1, z1), z1];
      const d: V3 = [x1, terrainSurfaceY(x1, z0), z0];
      const palette = random() > 0.56 ? hex("#1a2830") : hex("#202b33");
      const shade = 0.88 + random() * 0.18;
      world.quad(a, b, c, d, [palette[0] * shade, palette[1] * shade, palette[2] * shade]);
    }
  }

  // Cordilleras lejanas a ambos lados, sin cruzarse visualmente con la estación YPF.
  // Del lado del aeródromo, las lomas quedan bastante más lejos para abrir el campo visual.
  addRoadsideMountainRange(world, -1, 31, 188, 236, 15);
  addRoadsideMountainRange(world, 1, 47, 62, 104, 15);
  addRoadsideMountainRange(world, -1, 71, 246, 302, 21);
  addRoadsideMountainRange(world, 1, 89, 112, 160, 21);

  // Banquinas, asfalto, marcas viales y pequeños parches de pavimento.
  for (let z = -760; z < 17; z += 2.5) {
    const next = z + 2.5;
    const c0 = roadCenter(z), c1 = roadCenter(next);
    const left0 = c0 - 4.15, right0 = c0 + 4.15;
    const left1 = c1 - 4.15, right1 = c1 + 4.15;
    const roadY0 = roadHeightAt(z);
    const roadY1 = roadHeightAt(next);
    world.quad([left0, roadY0, z], [left1, roadY1, next], [right1, roadY1, next], [right0, roadY0, z], hex("#202a33"));
    world.quad([c0 - 5.25, roadY0 - 0.05, z], [c1 - 5.25, roadY1 - 0.05, next], [left1, roadY1 - 0.05, next], [left0, roadY0 - 0.05, z], hex("#30363b"));
    world.quad([right0, roadY0 - 0.05, z], [right1, roadY1 - 0.05, next], [c1 + 5.25, roadY1 - 0.05, next], [c0 + 5.25, roadY0 - 0.05, z], hex("#30363b"));
    // Doble línea central amarilla, continua y gastada.
    for (const offset of [-0.105, 0.105]) {
      world.quad(
        [c0 + offset - 0.035, roadY0 + 0.018, z], [c1 + offset - 0.035, roadY1 + 0.018, next],
        [c1 + offset + 0.035, roadY1 + 0.018, next], [c0 + offset + 0.035, roadY0 + 0.018, z],
        hex("#b7a16e"),
      );
    }
    for (const offset of [-3.92, 3.92]) {
      world.quad(
        [c0 + offset - 0.045, roadY0 + 0.02, z], [c1 + offset - 0.045, roadY1 + 0.02, next],
        [c1 + offset + 0.045, roadY1 + 0.02, next], [c0 + offset + 0.045, roadY0 + 0.02, z],
        hex("#a9aaa0"),
      );
    }
    if (Math.floor((z + 148) / 2.5) % 3 === 0) {
      world.quad([c0 - 3.8, roadY0 + 0.025, z], [c1 - 3.8, roadY1 + 0.025, next], [c1 - 3.55, roadY1 + 0.025, next], [c0 - 3.55, roadY0 + 0.025, z], hex("#4a4b48"));
    }
  }

  // Guardarraíles metálicos con postes separados y sombras propias.
  for (const side of [-1, 1]) {
    for (let z = -757; z < 15; z += 4.2) {
      const x = roadCenter(z) + side * 4.72;
      world.box([x, roadHeightAt(z) + 0.49, z], [0.14, 0.98, 0.14], hex("#555d5e"));
    }
    for (let z = -757; z < 14; z += 4.2) {
      const mid = z + 2.1, x = roadCenter(mid) + side * 4.72;
      world.box([x, roadHeightAt(mid) + 0.92, mid], [0.19, 0.18, 4.3], hex("#727a79"), hex("#424c50"));
    }
  }

  // Pinos patagónicos con variaciones de altura, copa y separación.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 30; i++) {
      const z = 10 - i * 5.25 - random() * 2.7;
      if (side === 1 && Math.abs(z - destinationSignZ) < 22) continue;
      if (side < 0 && z < -74 && z > -258) continue;
      const x = roadCenter(z) + side * (8.5 + random() * 8.5);
      const height = 4.2 + random() * 6.4;
      addPine(world, x, z, terrainY(x, z), height, Math.floor(random() * 1000));
    }
    for (let i = 0; i < 21; i++) {
      const z = 7 - i * 6.9 - random() * 3;
      if (side === 1 && Math.abs(z - destinationSignZ) < 22) continue;
      if (side < 0 && z < -74 && z > -258) continue;
      const x = roadCenter(z) + side * (16 + random() * 23);
      const height = 5.5 + random() * 8;
      addPine(world, x, z, terrainY(x, z), height, Math.floor(random() * 1000));
    }
  }

  // Bosque profundo en varias capas: pinos de tamaños y distancias diferentes, sin invadir la calzada.
  const distantForest = randomSource(2284);
  for (let i = 0; i < 34; i++) {
    const z = -45 - i * 7.25 - distantForest() * 2.2;
    for (const side of [-1, 1]) {
      if (side === 1 && Math.abs(z + 166) < 24) continue;
      if (side < 0 && z < -74 && z > -258) continue;
      const x = roadCenter(z) + side * (13 + distantForest() * 37);
      const depthScale = 0.68 + (i / 34) * 0.32;
      const height = (5.1 + distantForest() * 6.8) * depthScale;
      addPine(world, x, z, terrainY(x, z), height, Math.floor(distantForest() * 1000));
    }
  }

  // Pequeñas luces cálidas del valle, muy alejadas y suavizadas por la niebla.
  for (let i = 0; i < 9; i++) {
    const z = -188 - i * 9.2;
    const x = roadCenter(z) + (35 + distantForest() * 30);
    const y = terrainY(x, z) + 2.6 + distantForest() * 1.8;
    world.box([x, y, z], [0.32, 0.24, 0.16], i % 3 === 0 ? hex("#e8b978") : hex("#d79d6d"));
  }

  // Taludes rocosos que acompañan la pendiente y árboles pegados al camino.
  for (const side of [-1, 1]) {
    for (let z = -178; z >= -752; z -= 5.2) {
      if (side < 0 && z < -74 && z > -258) continue;
      const next = z - 5.2;
      const c0 = roadCenter(z), c1 = roadCenter(next);
      const y0 = roadHeightAt(z), y1 = roadHeightAt(next);
      const inner0 = c0 + side * 4.25;
      const inner1 = c1 + side * 4.25;
      const outer0 = c0 + side * 25.5;
      const outer1 = c1 + side * 25.5;
      world.quad(
        [inner0, y0 - 0.03, z], [inner1, y1 - 0.03, next],
        [outer1, y1 - 7.2, next], [outer0, y0 - 7.2, z],
        hex(side < 0 ? "#3f494b" : "#485152"),
      );
    }
    for (let z = -180; z >= -748; z -= 8.4) {
      if (side < 0 && z < -74 && z > -258) continue;
      const x = roadCenter(z) + side * (8.2 + random() * 2.6);
      const y = roadHeightAt(z) - 1.4 - random() * 0.8;
      const height = 5.2 + random() * 5.5;
      addPine(world, x, z, y, height, Math.floor(random() * 1000));
    }
    for (let z = -184; z >= -748; z -= 13.5) {
      if (side < 0 && z < -74 && z > -258) continue;
      const x = roadCenter(z) + side * (18 + random() * 6.2);
      const y = roadHeightAt(z) - 6.2 - random() * 0.7;
      addPine(world, x, z, y, 6.5 + random() * 5.5, Math.floor(random() * 1000));
    }
  }

  // Bosque de la última subida: acompaña la ruta hasta después de la secuencia final.
  const uphillForest = randomSource(6182);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 70; i++) {
      const z = -164 - i * 8.4 - uphillForest() * 2.1;
      const x = roadCenter(z) + side * (9.2 + uphillForest() * 8.8);
      const base = terrainSurfaceY(x, z) - 0.1;
      const height = 5.4 + uphillForest() * 5.8;
      addPine(world, x, z, base, height, Math.floor(uphillForest() * 1000));
    }
  }

  // Matorrales y rocas facetadas junto a las banquinas.
  for (let i = 0; i < 85; i++) {
    const side = random() > 0.5 ? 1 : -1;
    const z = 12 - random() * 135;
    if (side === 1 && Math.abs(z - destinationSignZ) < 24) continue;
    if (side < 0 && z < -74 && z > -258) continue;
    const x = roadCenter(z) + side * (6.4 + random() * 8.4);
    const y = terrainY(x, z);
    if (i % 3 === 0) {
      world.cone(x, y, z, 0.5 + random() * 0.7, 0.55 + random() * 0.8, 5, hex("#28372d"));
    } else {
      const rock = hex(i % 2 ? "#545b57" : "#66675f");
      world.cone(x, y, z, 0.35 + random() * 0.65, 0.35 + random() * 0.65, 5, rock);
    }
  }

  // Postes de madera y cables en la margen de la ruta, sin atravesar la bicisenda ni la pista.
  for (const side of [-1, 1]) {
    const poleOffset = side < 0 ? -20.5 : 15.8;
    for (let i = 0; i < 38; i++) {
      const z = 7 - i * 14;
      if (side < 0 && z < -74 && z > -258) continue;
      // Deja libre el césped alrededor del cartel para que los postes y cables no lo tapen.
      if (side > 0 && (Math.abs(z - destinationSignZ) < 18 || Math.abs(z - 15 - destinationSignZ) < 18)) continue;
      const x = roadCenter(z) + poleOffset;
      const y = roadHeightAt(z) - 0.18;
      world.box([x, y + 4.3, z], [0.24, 8.6, 0.24], hex("#40372d"));
      world.box([x, y + 7.7, z], [2.7, 0.16, 0.16], hex("#4a4035"));
      world.box([x - 0.78, y + 7.45, z], [0.1, 0.7, 0.1], hex("#3d352d"));
      world.box([x + 0.78, y + 7.45, z], [0.1, 0.7, 0.1], hex("#3d352d"));
      if (i < 37) {
        const nextZ = z - 15, nextX = roadCenter(nextZ) + poleOffset;
        world.beam([x - 0.8, y + 7.75, z], [nextX - 0.8, roadHeightAt(nextZ) - 0.18 + 7.75, nextZ], 0.045, hex("#232c31"));
        world.beam([x + 0.8, y + 7.75, z], [nextX + 0.8, roadHeightAt(nextZ) - 0.18 + 7.75, nextZ], 0.045, hex("#30373a"));
      }
    }
  }

  // El predio abierto, la bicisenda y la pista quedan en el margen izquierdo; la YPF permanece a la derecha.
  addBikePathAndAerodrome(world);
  addSchoolAndFootballField(world);

  // Cartel de advertencia existente y un cartel verde de distancia a El Bolsón.
  const signX = roadCenter(-29) + 7.8, signZ = -29, signY = terrainY(signX, signZ);
  world.box([signX, signY + 1.18, signZ], [0.13, 2.36, 0.13], hex("#514435"));
  world.box([signX, signY + 2.38, signZ], [1.25, 0.98, 0.16], hex("#9b8a6e"), hex("#5d5448"));
  world.cone(signX, signY + 2.1, signZ - 0.11, 0.31, 0.55, 3, hex("#a94f3f"));

  addYPFStation(world);

  const signalZ=SIGNAL_Z,signalX=roadCenter(signalZ)+3.55,signalGround=roadHeightAt(signalZ)-.18;
  world.box([signalX,signalGround+3.1,signalZ],[.2,6.2,.2],hex("#42484a"));
  world.beam([signalX,signalGround+6.2,signalZ],[signalX-1.3,signalGround+6.2,signalZ],.18,hex("#42484a"));
  world.box([signalX,signalGround+5.45,signalZ],[.92,2.35,.66],hex("#20272b"),hex("#394044"));
  world.sphere(signalX,signalGround+6.12,signalZ+.36,.235,hex("#4b2020"),16,9);
  world.sphere(signalX,signalGround+5.45,signalZ+.36,.235,hex("#514425"),16,9);
  world.sphere(signalX,signalGround+4.78,signalZ+.36,.235,hex("#1d432c"),16,9);
  world.box([roadCenter(SIGNAL_STOP_Z-2),roadHeightAt(SIGNAL_STOP_Z-2)-.1,SIGNAL_STOP_Z-2],[8.6,.055,.18],hex("#e7dfce"));
  return world;
}

function buildDestinationSign() {
  const sign = new MeshBuilder();
  const signX = roadCenter(DESTINATION_SIGN_Z) + 13.6;
  // Se apoya sobre la superficie real del césped, no sobre la altura de la calzada.
  const groundY = terrainSurfaceY(signX, DESTINATION_SIGN_Z);
  const boardY = groundY + 3.65;

  for (const dx of [-4.5, 4.5]) {
    sign.box([signX + dx, groundY + 1.85, DESTINATION_SIGN_Z], [0.28, 3.7, 0.3], hex("#514638"));
    sign.box([signX + dx, groundY + 0.12, DESTINATION_SIGN_Z], [0.82, 0.2, 0.62], hex("#625642"), hex("#403a30"));
  }

  sign.box([signX, boardY, DESTINATION_SIGN_Z], [11.8, 2.9, 0.38], hex("#102f35"), hex("#1c5a4a"));
  sign.box([signX, boardY + 1.28, DESTINATION_SIGN_Z + 0.22], [11.25, 0.075, 0.055], hex("#d3c28f"));
  sign.box([signX, boardY - 1.28, DESTINATION_SIGN_Z + 0.22], [11.25, 0.075, 0.055], hex("#d3c28f"));
  sign.box([signX, boardY + 1.42, DESTINATION_SIGN_Z + 0.22], [1.15, 0.11, 0.07], hex("#f4d8a1"));
  addPixelText(sign, "EL BOLSÓN", signX, boardY + 0.52, DESTINATION_SIGN_Z + 0.24, 0.18, hex("#fff5dc"));
  addPixelText(sign, "2 KILÓMETROS", signX, boardY - 0.52, DESTINATION_SIGN_Z + 0.24, 0.145, hex("#fff5dc"));
  return sign;
}

function buildWindLeaf(baseColor: V3, highlightColor: V3, veinColor: V3) {
  const leaf = new MeshBuilder();
  leaf.triangle([-0.18,0,0],[0,0.09,0],[0.18,0,0],baseColor);
  leaf.triangle([-0.18,0,0],[0.18,0,0],[0,-0.075,0],highlightColor);
  leaf.beam([-0.145,0,0],[0.15,0,0],0.009,veinColor);
  return leaf;
}

function buildSkyDressing(includeDistantMountains = true) {
  const sky=new MeshBuilder(),random=randomSource(9041);
  // Atardecer naranja con sol bajo y halo cálido.
  sky.disc(-45,52,-420,9.0,hex("#b94f3b"),48);sky.disc(-45,52,-419.7,6.8,hex("#e36f49"),48);
  sky.disc(-45,52,-419.4,4.7,hex("#f5a15f"),48);sky.disc(-45,52,-419.1,2.9,hex("#ffe0a4"),48);
  const clouds=[[-59,31,-278,22,4,4.8],[-43,34,-279,18,4.4,4.8],[-26,32,-280,18,3.4,4.2],[-5,34,-282,23,4.2,5],[20,36,-282,19,4.3,5],[41,33,-280,20,3.4,4.6],[61,29,-278,18,3,4.4]];
  for(let i=0;i<clouds.length;i++){
    const [x,y,z,w,h,d]=clouds[i]!;
    // La capa de nubes de la carretera queda por encima de la línea de cumbres,
    // para que los volúmenes no parezcan manchas apoyadas sobre la montaña.
    const cloudY = y + 16;
    sky.ellipsoid(x,cloudY-.28,z,w*.49,h*.38,d*.44,hex("#514957"),12,7);
    sky.ellipsoid(x-w*.23,cloudY+h*.12,z+1.25,w*.31,h*.62,d*.54,hex("#97615f"),12,7);
    sky.ellipsoid(x-.02,cloudY+h*.22,z+1.5,w*.34,h*.68,d*.58,hex("#bd7561"),12,7);
    sky.ellipsoid(x+w*.25,cloudY+h*.10,z+1.25,w*.30,h*.52,d*.52,i%2?hex("#cf8064"):hex("#c17660"),12,7);
    sky.ellipsoid(x-w*.09,cloudY+h*.46,z+1.42,w*.23,h*.38,d*.35,hex("#e29a70"),10,6);
    sky.ellipsoid(x+w*.24,cloudY+h*.35,z+1.45,w*.19,h*.34,d*.31,hex("#edaa79"),10,6);
  }
  // Nubes altas y alargadas que aportan una segunda capa de profundidad al cielo.
  const wisps=[[-76,43,-332,18,1.25,2.2],[-28,47,-346,23,1.45,2.5],[29,44,-338,20,1.2,2.1],[76,40,-326,15,1.05,1.8]];
  for(const [x,y,z,w,h,d] of wisps){
    const wispY = y + 12;
    sky.ellipsoid(x,wispY,z,w*.5,h,d,hex("#655361"),12,6);
    sky.ellipsoid(x-w*.12,wispY+.35,z+.65,w*.31,h*.72,d*.72,hex("#a36b69"),12,6);
  }
  if (!includeDistantMountains) {
    // Luna fría y discreta para la escena contemplativa del camping.
    sky.disc(112, 66, -418.2, 8.2, hex("#7e8297"), 48);
    sky.disc(112, 66, -417.9, 5.9, hex("#d6d4c9"), 48);
    sky.disc(110.4, 67.1, -417.6, 1.05, hex("#eeeadc"), 24);
  }
  if (includeDistantMountains) {
    // Silueta de montañas al fondo, detrás del extremo de la carretera: nunca cruza la calzada ni la cámara.
    const peaks=[[-154,-8],[-128,5],[-106,-4],[-82,23],[-61,-6],[-39,13],[-17,42],[8,5],[32,31],[56,-5],[77,20],[101,-5],[126,14],[154,-8]];
    for(let i=0;i<peaks.length-1;i++){const [x0,y0]=peaks[i]!,[x1,y1]=peaks[i+1]!,px=(x0+x1)*.5,py=Math.max(y0,y1)+11+random()*8,shade=i%3===0?hex("#3b354b"):i%3===1?hex("#514052"):hex("#414057");sky.triangle([x0,-11,-560],[px,py,-566],[x1,-11,-560],shade);sky.triangle([x0,-11,-560.2],[px,Math.max(0,py*.5),-565.9],[x1,-11,-560.2],hex("#6d5360"));}
  
  }
  return sky;
}


function buildCampingSkyDome() {
  const sky = new MeshBuilder();
  const radius = 478;
  const columns = 72;
  const rows = 22;
  const minAltitude = -0.105;
  const maxAltitude = Math.PI / 2 - 0.018;
  const lower = hex("#d28a70");
  const middle = hex("#655970");
  const upper = hex("#1e2c48");
  const blendColor = (a: V3, b: V3, t: number): V3 => [
    mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t),
  ];
  const point = (altitude: number, azimuth: number): V3 => [
    Math.sin(azimuth) * Math.cos(altitude) * radius,
    Math.sin(altitude) * radius,
    -Math.cos(azimuth) * Math.cos(altitude) * radius,
  ];
  for (let row = 0; row < rows; row++) {
    const a0 = minAltitude + (maxAltitude - minAltitude) * row / rows;
    const a1 = minAltitude + (maxAltitude - minAltitude) * (row + 1) / rows;
    const altitude = (a0 + a1) * 0.5;
    const level = clamp((altitude - minAltitude) / (maxAltitude - minAltitude), 0, 1);
    const dusk = level < 0.39
      ? blendColor(lower, middle, smooth(0.02, 0.39, level))
      : blendColor(middle, upper, smooth(0.39, 1, level));
    for (let column = 0; column < columns; column++) {
      const az0 = column / columns * Math.PI * 2;
      const az1 = (column + 1) / columns * Math.PI * 2;
      sky.quad(
        point(a0, az0), point(a0, az1),
        point(a1, az1), point(a1, az0),
        dusk,
      );
    }
  }
  return sky;
}


function buildCampingSunsetClouds() {
  const clouds = new MeshBuilder();
  const cloudGroups = [
    [-59, 31, -278, 22, 4, 4.8], [-43, 34, -279, 18, 4.4, 4.8],
    [-26, 32, -280, 18, 3.4, 4.2], [-5, 34, -282, 23, 4.2, 5],
    [20, 36, -282, 19, 4.3, 5], [41, 33, -280, 20, 3.4, 4.6],
    [61, 29, -278, 18, 3, 4.4],
  ];
  for (let i = 0; i < cloudGroups.length; i++) {
    const [x, y, z, w, h, d] = cloudGroups[i]!;
    clouds.ellipsoid(x, y - 0.28, z, w * 0.49, h * 0.38, d * 0.44, hex("#514957"), 12, 7);
    clouds.ellipsoid(x - w * 0.23, y + h * 0.12, z + 1.25, w * 0.31, h * 0.62, d * 0.54, hex("#97615f"), 12, 7);
    clouds.ellipsoid(x - 0.02, y + h * 0.22, z + 1.5, w * 0.34, h * 0.68, d * 0.58,
      i % 2 ? hex("#cf8064") : hex("#c17660"), 12, 7);
    clouds.ellipsoid(x + w * 0.25, y + h * 0.10, z + 1.25, w * 0.30, h * 0.52, d * 0.52,
      i % 2 ? hex("#cf8064") : hex("#c17660"), 12, 7);
    clouds.ellipsoid(x - w * 0.09, y + h * 0.46, z + 1.42, w * 0.23, h * 0.38, d * 0.35, hex("#e29a70"), 10, 6);
    clouds.ellipsoid(x + w * 0.24, y + h * 0.35, z + 1.45, w * 0.19, h * 0.34, d * 0.31, hex("#edaa79"), 10, 6);
  }
  const wisps = [
    [-76, 43, -332, 18, 1.25, 2.2], [-28, 47, -346, 23, 1.45, 2.5],
    [29, 44, -338, 20, 1.2, 2.1], [76, 40, -326, 15, 1.05, 1.8],
  ];
  for (const [x, y, z, w, h, d] of wisps) {
    clouds.ellipsoid(x, y, z, w * 0.5, h, d, hex("#655361"), 12, 6);
    clouds.ellipsoid(x - w * 0.12, y + 0.35, z + 0.65, w * 0.31, h * 0.72, d * 0.72, hex("#a36b69"), 12, 6);
  }
  return clouds;
}

function buildCampingStarfield() {
  const mesh = new MeshBuilder();
  const random = randomSource(847213);
  const radius = 476;
  const addStar = (direction: V3, size: number, color: V3) => {
    const center = scale(direction, radius);
    const reference: V3 = Math.abs(direction[1]) > 0.91 ? [1, 0, 0] : [0, 1, 0];
    const tangent = norm(cross(direction, reference));
    const bitangent = norm(cross(direction, tangent));
    const a = scale(tangent, size);
    const b = scale(bitangent, size * 0.78);
    mesh.quad(
      sub(sub(center, a), b),
      add(sub(center, b), a),
      add(add(center, a), b),
      add(sub(center, a), b),
      color,
    );
  };
  const skyDirection = (altitude: number, azimuth: number): V3 =>
    norm([
      Math.sin(azimuth) * Math.cos(altitude),
      Math.sin(altitude),
      -Math.cos(azimuth) * Math.cos(altitude),
    ]);

  // Estrellas de fondo repartidas por toda la bóveda, con tamaños e intensidades desiguales.
  for (let i = 0; i < 2050; i++) {
    const altitude = Math.asin(-0.08 + random() * 1.075);
    const azimuth = random() * Math.PI * 2;
    const bright = random() > 0.91;
    const tint = random();
    const color = bright
      ? tint > 0.5 ? hex("#dce8ff") : hex("#fff0da")
      : tint > 0.82 ? hex("#9fb8e0") : hex("#bdc8df");
    const size = bright ? 0.34 + random() * 0.35 : 0.105 + random() * 0.19;
    addStar(skyDirection(altitude, azimuth), size, color);
  }

  // Banda oblicua de la Vía Láctea: una gran circunferencia celeste irregular,
  // con polvo azulado/violeta, zonas densas y pequeños carriles oscuros.
  const pole = norm([0.22, 0.62, 0.75]);
  const reference: V3 = [0, 1, 0];
  const axisA = norm(cross(pole, reference));
  const axisB = norm(cross(pole, axisA));
  const bandDirection = (angle: number, offset: number): V3 => norm(add(
    add(scale(axisA, Math.cos(angle)), scale(axisB, Math.sin(angle))),
    scale(pole, offset),
  ));

  for (let i = 0; i < 3200; i++) {
    const angle = random() * Math.PI * 2;
    const offset = (random() + random() - 1) * 0.265;
    const direction = bandDirection(angle, offset);
    if (direction[1] < -0.085) continue;
    const lane = Math.abs(offset) < 0.042 && Math.sin(angle * 3.2 + 0.8) > -0.12;
    if (lane && random() > 0.14) continue;
    const core = Math.pow(Math.max(0, Math.sin(angle * 0.5 + 0.8)), 2);
    const tint = random();
    const color = tint < 0.35
      ? hex(core > 0.45 ? "#777ba8" : "#414c76")
      : tint < 0.78
        ? hex(core > 0.45 ? "#a0a9c9" : "#68769a")
        : hex(core > 0.45 ? "#c5c9dc" : "#8c91b2");
    const size = 0.48 + random() * (core > 0.45 ? 1.65 : 1.05);
    addStar(direction, size, color);
  }

  // Estrellas puntuales más definidas dentro de la banda, especialmente en la zona central.
  for (let i = 0; i < 1900; i++) {
    const angle = random() * Math.PI * 2;
    const offset = (random() + random() - 1) * 0.18;
    const direction = bandDirection(angle, offset);
    if (direction[1] < -0.085) continue;
    const tint = random();
    const color = tint > 0.72 ? hex("#f3f1ed") : tint > 0.36 ? hex("#d5e0f5") : hex("#aebcde");
    const size = random() > 0.94 ? 0.42 + random() * 0.42 : 0.13 + random() * 0.23;
    addStar(direction, size, color);
  }
  return mesh;
}


function buildCampingMilkyWayNebulae() {
  const nebula = new MeshBuilder();
  const random = randomSource(49127);
  const pole = norm([0.22, 0.62, 0.75]);
  const reference: V3 = [0, 1, 0];
  const axisA = norm(cross(pole, reference));
  const axisB = norm(cross(pole, axisA));
  const makeDirection = (angle: number, offset: number): V3 => norm(add(
    add(scale(axisA, Math.cos(angle)), scale(axisB, Math.sin(angle))),
    scale(pole, offset),
  ));
  const colors = ["#4c5d8e", "#6978a9", "#858fbe", "#626f9e", "#a9afd1", "#70628f", "#c0c2da"];
  for (let i = 0; i < 58; i++) {
    const angle = random() * Math.PI * 2;
    const offset = (random() + random() - 1) * 0.15;
    const direction = makeDirection(angle, offset);
    if (direction[1] < -0.04) continue;
    const tangent = norm(add(scale(axisA, -Math.sin(angle)), scale(axisB, Math.cos(angle))));
    const across = norm(cross(direction, tangent));
    const center = scale(direction, 469 - random() * 1.7);
    const length = 12 + random() * 25;
    const width = 3.5 + random() * 7.2;
    const point = (along: number, side: number): V3 =>
      add(add(center, scale(tangent, along)), scale(across, side));
    const color = hex(colors[Math.floor(random() * colors.length)]!);
    nebula.quad(
      point(-length, -width * 0.72),
      point(length * 0.92, -width),
      point(length, width * 0.68),
      point(-length * 0.82, width),
      color,
    );
    if (i % 2 === 0) {
      const inner = hex("#b5b5d0");
      const shorter = length * 0.45;
      const thinner = width * 0.34;
      nebula.quad(
        point(-shorter, -thinner),
        point(shorter, -thinner * 0.78),
        point(shorter * 0.92, thinner),
        point(-shorter * 0.8, thinner * 0.92),
        inner,
      );
    }
  }
  return nebula;
}

function buildCampingMilkyWayDome() {
  const mesh = new MeshBuilder();
  const pole = norm([0.22, 0.62, 0.75]);
  const reference: V3 = [0, 1, 0];
  const axisA = norm(cross(pole, reference));
  const axisB = norm(cross(pole, axisA));
  const radius = 475.25;
  const halfWidth = 0.305;
  const columns = 192;
  const rows = 38;
  const white = hex("#ffffff");
  const point = (angle: number, offset: number): V3 => scale(norm(add(
    add(scale(axisA, Math.cos(angle)), scale(axisB, Math.sin(angle))),
    scale(pole, offset),
  )), radius);

  // Banda sobre una esfera: la superficie sigue la curvatura del cielo y cierra
  // exactamente en 2π. El shader aporta el ruido y desvanece los bordes.
  for (let row = 0; row < rows; row++) {
    const offset0 = -halfWidth + (row / rows) * halfWidth * 2;
    const offset1 = -halfWidth + ((row + 1) / rows) * halfWidth * 2;
    for (let column = 0; column < columns; column++) {
      const angle0 = (column / columns) * Math.PI * 2;
      const angle1 = ((column + 1) / columns) * Math.PI * 2;
      mesh.quad(
        point(angle0, offset0),
        point(angle1, offset0),
        point(angle1, offset1),
        point(angle0, offset1),
        white,
      );
    }
  }
  return mesh;
}

function buildCampingSaturn() {
  const mesh = new MeshBuilder();
  const radius = 1.13;
  const latitudeBands = 52;
  const longitudeSegments = 144;
  const point = (lat:number,lon:number,r=radius):V3 => [
    r*Math.cos(lat)*Math.cos(lon),r*Math.sin(lat),r*Math.cos(lat)*Math.sin(lon),
  ];
  const blendColor = (a:V3,b:V3,t:number):V3 => [
    a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t,
  ];
  const pale=hex("#d9cba9"),gold=hex("#c6b38c"),cream=hex("#e4d8bd");
  const dark=hex("#8b795c"),shadow=hex("#71654f"),polar=hex("#b5aa91");

  // Globo esférico de alta resolución: bandas atmosféricas sutiles con variación
  // longitudinal para evitar un patrón de círculos o franjas geométricas rígidas.
  for(let row=0;row<latitudeBands;row++){
    const lat0=-Math.PI/2+(row/latitudeBands)*Math.PI;
    const lat1=-Math.PI/2+((row+1)/latitudeBands)*Math.PI;
    for(let column=0;column<longitudeSegments;column++){
      const lon0=(column/longitudeSegments)*Math.PI*2;
      const lon1=((column+1)/longitudeSegments)*Math.PI*2;
      const lat=(lat0+lat1)*0.5,lon=(lon0+lon1)*0.5;
      const latitudeNoise=Math.sin(lat*37+Math.sin(lon*3.2)*0.48)*0.5+
        Math.sin(lat*73-lon*5.1)*0.18;
      const broadBand=Math.sin(lat*17+Math.sin(lon*2.1)*0.22);
      let color=blendColor(gold,pale,clamp(0.48+broadBand*0.22+latitudeNoise*0.12,0,1));
      if(Math.abs(lat)<0.15)color=blendColor(color,cream,0.36);
      if(Math.abs(lat)>1.08)color=blendColor(color,polar,0.66);
      if((lat>0.24&&lat<0.34)||(lat< -0.38&&lat> -0.49))color=blendColor(color,dark,0.42);
      if((lat>0.42&&lat<0.46)||(lat< -0.57&&lat> -0.61))color=blendColor(color,shadow,0.34);
      const shade=0.96+0.035*Math.sin(lon*2.7+lat*8.0);
      const faceColor:V3=[color[0]*shade,color[1]*shade,color[2]*shade];
      mesh.quad(point(lat0,lon0),point(lat1,lon0),point(lat1,lon1),point(lat0,lon1),faceColor);
    }
  }

  // Tormenta atmosférica ovalada integrada sobre la superficie del planeta.
  const stormLat=0.18,stormLon=1.43,stormSteps=32;
  const stormCenter=point(stormLat,stormLon,1.137);
  const stormOuter=hex("#a17f58"),stormInner=hex("#b39168");
  for(let step=0;step<stormSteps;step++){
    const a0=step/stormSteps*Math.PI*2,a1=(step+1)/stormSteps*Math.PI*2;
    const stormPoint=(a:number,scale:number):V3=>point(
      stormLat+Math.sin(a)*0.045*scale,
      stormLon+Math.cos(a)*0.095*scale,
      1.137,
    );
    const inner0=stormPoint(a0,0.78),inner1=stormPoint(a1,0.78);
    const outer0=stormPoint(a0,1),outer1=stormPoint(a1,1);
    mesh.triangle(stormCenter,inner0,inner1,stormInner);
    mesh.quad(inner0,outer0,outer1,inner1,stormOuter);
  }

  // Anillos con espesor físico, caras superior e inferior, cantos y divisiones
  // inspiradas en las bandas A/B/C y la separación de Cassini.
  const ringBands:Array<[number,number,string]>=[
    [1.17,1.30,"#8f8066"],[1.31,1.46,"#c1ae86"],[1.47,1.65,"#dfd0ad"],
    [1.66,1.72,"#726653"],[1.73,1.92,"#c8b58d"],[1.93,2.13,"#e1d2ad"],
    [2.14,2.22,"#99886b"],[2.23,2.42,"#c7b58f"],[2.43,2.58,"#8e8068"],
    [2.59,2.66,"#b8a783"],
  ];
  const ringSegments=288,halfThickness=0.018;
  for(let band=0;band<ringBands.length;band++){
    const [innerRadius,outerRadius,colorName]=ringBands[band]!;
    const baseColor=hex(colorName);
    for(let i=0;i<ringSegments;i++){
      const a0=i/ringSegments*Math.PI*2,a1=(i+1)/ringSegments*Math.PI*2;
      const variation=0.94+0.055*Math.sin(i*0.37+band*1.9)+0.025*Math.sin(i*1.73+band);
      const tint:V3=[baseColor[0]*variation,baseColor[1]*variation,baseColor[2]*variation];
      const p=(r:number,a:number,z:number):V3=>[Math.cos(a)*r,z,Math.sin(a)*r];
      const innerTop0=p(innerRadius,a0,halfThickness),innerTop1=p(innerRadius,a1,halfThickness);
      const outerTop0=p(outerRadius,a0,halfThickness),outerTop1=p(outerRadius,a1,halfThickness);
      const innerBottom0=p(innerRadius,a0,-halfThickness),innerBottom1=p(innerRadius,a1,-halfThickness);
      const outerBottom0=p(outerRadius,a0,-halfThickness),outerBottom1=p(outerRadius,a1,-halfThickness);
      mesh.quad(innerTop0,outerTop0,outerTop1,innerTop1,tint);
      const underside:V3=[tint[0]*0.66,tint[1]*0.65,tint[2]*0.62];
      mesh.quad(innerBottom1,outerBottom1,outerBottom0,innerBottom0,underside);
      const edge:V3=[tint[0]*0.72,tint[1]*0.70,tint[2]*0.66];
      mesh.quad(outerTop0,outerBottom0,outerBottom1,outerTop1,edge);
      mesh.quad(innerBottom0,innerTop0,innerTop1,innerBottom1,edge);
    }
  }
  return mesh;
}

function buildCampingSaturnOrbits() {
  const mesh=new MeshBuilder();
  const orbitSpecs=[
    {radius:3.02,inclination:-0.61,color:"#d1c3a6"},
    {radius:3.78,inclination:-0.12,color:"#aeb3bd"},
    {radius:4.62,inclination:0.19,color:"#c4b28d"},
    {radius:5.48,inclination:-0.24,color:"#a7b0bc"},
  ];
  const segments=192;
  for(const orbit of orbitSpecs){
    const tint=hex(orbit.color);
    const point=(angle:number):V3=>[
      Math.cos(angle)*orbit.radius,
      Math.sin(angle)*orbit.radius*Math.sin(orbit.inclination),
      Math.sin(angle)*orbit.radius*Math.cos(orbit.inclination),
    ];
    for(let i=0;i<segments;i++){
      const a0=i/segments*Math.PI*2,a1=(i+1)/segments*Math.PI*2;
      mesh.beam(point(a0),point(a1),0.014,tint);
    }
  }
  return mesh;
}

function buildCampingSaturnMoon(index:number) {
  const mesh=new MeshBuilder();
  const palettes=[
    {base:"#bbb7ad",light:"#e0dbd0",dark:"#69675f"},
    {base:"#c5c2b8",light:"#e5e1d7",dark:"#77776f"},
    {base:"#b8a78e",light:"#d8c8ab",dark:"#716653"},
    {base:"#9ca8ad",light:"#c8d0d1",dark:"#56646b"},
  ];
  const palette=palettes[index%palettes.length]!;
  const base=hex(palette.base),light=hex(palette.light),dark=hex(palette.dark);
  const point=(lat:number,lon:number,r=1):V3=>[
    r*Math.cos(lat)*Math.cos(lon),r*Math.sin(lat),r*Math.cos(lat)*Math.sin(lon),
  ];
  const latBands=28,longitudeSegments=64;
  for(let row=0;row<latBands;row++){
    const lat0=-Math.PI/2+row/latBands*Math.PI;
    const lat1=-Math.PI/2+(row+1)/latBands*Math.PI;
    for(let column=0;column<longitudeSegments;column++){
      const lon0=column/longitudeSegments*Math.PI*2;
      const lon1=(column+1)/longitudeSegments*Math.PI*2;
      const lat=(lat0+lat1)*0.5,lon=(lon0+lon1)*0.5;
      const terrain=0.86+0.08*Math.sin(lon*8.3+index*1.7)*Math.cos(lat*11.0)+
        0.045*Math.sin(lon*19.0-lat*13.0+index);
      const tint=0.76+0.24*(0.5+0.5*Math.sin(lat*5.8+lon*3.1));
      const surface:V3=[
        Math.min(1,base[0]*terrain*tint+light[0]*0.08),
        Math.min(1,base[1]*terrain*tint+light[1]*0.08),
        Math.min(1,base[2]*terrain*tint+light[2]*0.08),
      ];
      mesh.quad(point(lat0,lon0),point(lat1,lon0),point(lat1,lon1),point(lat0,lon1),surface);
    }
  }
  // Cráteres pequeños con bordes iluminados y fondos sombreados sobre la esfera.
  const craters=[
    {lat:0.36,lon:0.82,size:0.17},{lat:-0.22,lon:2.05,size:0.13},
    {lat:0.66,lon:3.72,size:0.10},{lat:-0.58,lon:4.85,size:0.15},
    {lat:0.08,lon:5.62,size:0.085},
  ];
  for(let crater=0;crater<craters.length;crater++){
    const c=craters[crater]!,center=point(c.lat,c.lon,1.003),steps=18;
    for(let i=0;i<steps;i++){
      const a0=i/steps*Math.PI*2,a1=(i+1)/steps*Math.PI*2;
      const rimPoint=(angle:number,r:number):V3=>point(
        c.lat+Math.sin(angle)*c.size*r,
        c.lon+Math.cos(angle)*c.size*r/Math.max(0.34,Math.cos(c.lat)),
        1.006,
      );
      const inner0=rimPoint(a0,0.56),inner1=rimPoint(a1,0.56);
      const outer0=rimPoint(a0,1),outer1=rimPoint(a1,1);
      mesh.quad(inner0,outer0,outer1,inner1,light);
      mesh.triangle(center,inner1,inner0,dark);
    }
  }
  return mesh;
}

function buildCampingSun() {
  const sun = new MeshBuilder();
  const segments = 64;
  const bands = 22;
  const radius = 23.8;
  const edge = hex("#e7c96e");
  const center = hex("#fffdf2");
  const blend = (t:number):V3 => [
    mix(center[0],edge[0],t),
    mix(center[1],edge[1],t),
    mix(center[2],edge[2],t),
  ];
  for(let band=0;band<bands;band++){
    const t0=band/bands,t1=(band+1)/bands;
    const r0=radius*t0,r1=radius*t1;
    const color=blend((t0+t1)*0.5);
    for(let i=0;i<segments;i++){
      const a0=i/segments*Math.PI*2;
      const a1=(i+1)/segments*Math.PI*2;
      const outerA:V3=[Math.cos(a0)*r1,Math.sin(a0)*r1,0];
      const outerB:V3=[Math.cos(a1)*r1,Math.sin(a1)*r1,0];
      if(band===0){
        sun.triangle([0,0,0],outerA,outerB,color);
      }else{
        const innerA:V3=[Math.cos(a0)*r0,Math.sin(a0)*r0,0];
        const innerB:V3=[Math.cos(a1)*r0,Math.sin(a1)*r0,0];
        sun.quad(innerA,outerA,outerB,innerB,color);
      }
    }
  }
  return sun;
}

function buildCampingSunGlow() {
  const glow = new MeshBuilder();
  const segments = 72;
  const innerRadius = 17.8;
  const outerRadius = 53;
  const bands = 20;
  for (let band=0;band<bands;band++) {
    const t=(band+0.5)/bands;
    const r0=mix(innerRadius,outerRadius,band/bands);
    const r1=mix(innerRadius,outerRadius,(band+1)/bands);
    // Mezcla aditiva: el resplandor cae suavemente, sin formar un disco blanco enorme.
    const color:V3=[
      mix(0.72,0.012,t),
      mix(0.62,0.010,t),
      mix(0.34,0.004,t),
    ];
    for(let i=0;i<segments;i++){
      const a0=i/segments*Math.PI*2;
      const a1=(i+1)/segments*Math.PI*2;
      glow.quad(
        [Math.cos(a0)*r0,Math.sin(a0)*r0,0],
        [Math.cos(a0)*r1,Math.sin(a0)*r1,0],
        [Math.cos(a1)*r1,Math.sin(a1)*r1,0],
        [Math.cos(a1)*r0,Math.sin(a1)*r0,0],
        color,
      );
    }
  }
  return glow;
}

function buildCampingMoonGlow() {
  const glow = new MeshBuilder();
  glow.disc(0, 0, 0, 29, hex("#34496f"), 64);
  glow.disc(0, 0, 0.018, 23.5, hex("#536e9c"), 64);
  glow.disc(0, 0, 0.036, 18, hex("#849fc4"), 64);
  return glow;
}

function buildCampingMoon() {
  const moon = new MeshBuilder();
  moon.disc(0, 0, 0, 15.2, hex("#8397b7"), 64);
  moon.disc(0, 0, 0.025, 13.8, hex("#bdcbe0"), 64);
  moon.disc(0, 0, 0.05, 12.5, hex("#e2e8ef"), 64);
  moon.disc(0, 0, 0.075, 11.45, hex("#f0f0e9"), 64);
  moon.disc(-3.9, 3.1, 0.09, 1.45, hex("#c3ccda"), 24);
  moon.disc(4.2, -2.6, 0.095, 1.05, hex("#c4ccd8"), 20);
  moon.disc(1.4, 5.1, 0.10, 0.78, hex("#d0d8e1"), 20);
  moon.disc(-5.2, -3.7, 0.105, 0.62, hex("#d2d9e2"), 18);
  moon.disc(-1.1, 0.7, 0.11, 0.34, hex("#faf8ed"), 20);
  return moon;
}


function campingPathCenter(z: number) {
  // Curva suave de aproximación: el camino se desplaza lateralmente y vuelve a alinearse antes de la tranquera.
  const entryT = clamp(-z / 18, 0, 1);
  const entryCurve = z <= 0 && z >= -18
    ? 3.4 * Math.pow(Math.sin(Math.PI * entryT), 2)
    : 0;
  return Math.sin(z * 0.045) * 1.15 + Math.sin(z * 0.11) * 0.22 + entryCurve;
}


const CAMPING_MOUNTAIN_PEAKS: Array<[number, number, number, number, number]> = [
  [-225, -385, 35, 82, 105],
  [-155, -430, 63, 85, 115],
  [-75, -385, 48, 78, 110],
  [10, -435, 72, 94, 110],
  [95, -395, 52, 82, 115],
  [175, -438, 68, 88, 105],
  [240, -385, 38, 72, 110],
  [-180, -480, 26, 80, 85],
  [70, -495, 35, 90, 95],
];

// Ubicación fijada usando la marca roja de la captura del camping y la cámara al salir del auto.
const CAMPING_CROSS_LOOKOUT_ANCHOR = { x: -43, z: -290 };
const CAMPING_CROSS_LOOKOUT_VIEW = { x: 0.95, z: -47.85 };

// Reserva un claro pequeño y el cono de visión entre el baúl y la cruz.
// Evita que los pinos generados después tapen la estructura sin alterar el resto del bosque.
function isCampingCrossLookoutTreeReserved(x:number,z:number,height:number) {
  const anchor=CAMPING_CROSS_LOOKOUT_ANCHOR;
  if(Math.hypot(x-anchor.x,z-anchor.z)<10.5) return true;

  const view=CAMPING_CROSS_LOOKOUT_VIEW;
  const dx=anchor.x-view.x,dz=anchor.z-view.z;
  const lengthSquared=dx*dx+dz*dz;
  const t=((x-view.x)*dx+(z-view.z)*dz)/lengthSquared;
  if(t<0.62||t>1.045) return false;
  const lineX=view.x+dx*t,lineZ=view.z+dz*t;
  const lateralDistance=Math.hypot(x-lineX,z-lineZ);
  const canopyRadius=Math.max(1.8,height*0.34);
  if(lateralDistance>canopyRadius+1.1) return false;

  const viewY=campingWalkingHeight(view.x,view.z)+1.58;
  const crossTop=campingGroundHeight(anchor.x,anchor.z)+6.35;
  const sightlineY=viewY+(crossTop-viewY)*t;
  const treeTop=campingGroundHeight(x,z)+height*1.02;
  return treeTop>sightlineY-0.35;
}

function campingRiverCenter(x: number) {
  return -142 + Math.sin(x * 0.018) * 11 + Math.sin(x * 0.047 + 1.1) * 3.8;
}

const CAMPING_BRIDGE_X = 32;
const CAMPING_BRIDGE_DECK_CENTER_Y = -0.14;
const CAMPING_BRIDGE_WALK_HEIGHT = CAMPING_BRIDGE_DECK_CENTER_Y + 0.08;
const CAMPING_BRIDGE_HALF_WIDTH = 1.32;
const CAMPING_BRIDGE_HALF_LENGTH = 18.30;
function isCampingOnBridge(x:number,z:number) {
  const centerZ=campingRiverCenter(CAMPING_BRIDGE_X);
  return Math.abs(x-CAMPING_BRIDGE_X)<CAMPING_BRIDGE_HALF_WIDTH &&
    Math.abs(z-centerZ)<CAMPING_BRIDGE_HALF_LENGTH;
}

// Sendero natural que conecta el estacionamiento con el claro de la carpa.
// Mantiene despejado un corredor de suelo, sin crear una barrera invisible.
function campingAccessTrailCenter(z: number) {
  const progress = smooth(55, 132, -z);
  return mix(2.4, campingTentSpot().x, progress) + Math.sin((-z - 55) * 0.035) * 1.15;
}
function isCampingAccessTrail(x: number, z: number, halfWidth = 3.35) {
  if (z > -53 || z < -136) return false;
  return Math.abs(x - campingAccessTrailCenter(z)) < halfWidth;
}

// El corredor de llegada al puente queda libre de piedras y matorrales.
function isCampingBridgeAccess(x: number, z: number, halfWidth = 5.2) {
  const bridgeCenter = campingRiverCenter(32);
  return Math.abs(x - 32) < halfWidth && Math.abs(z - bridgeCenter) < 28;
}

function campingTerrainHeight(x: number, z: number) {
  const rolling = Math.sin(x * 0.018 + z * 0.009) * 0.26 +
    Math.sin(z * 0.022 - x * 0.031) * 0.18 +
    Math.sin(x * 0.071 + z * 0.043) * 0.055;
  // Perfil original del lecho, anterior a la ampliación que dejó enterrados los accesos del puente.
  const riverDistance = Math.abs(z - campingRiverCenter(x));
  const riverHalfWidth = 9.6 + Math.sin(x * 0.023) * 1.25;
  const channel = 1 - smooth(11.5, 18.5, riverDistance);
  let height = -0.19 + rolling - channel * 1.24;
  const pathDistance = Math.abs(x - campingPathCenter(z));
  const pathWidthBlend = 1 - smooth(5.5, 10.5, pathDistance);
  // La salida del estacionamiento tenía un desnivel discontinuo de ~0.55 m al terminar
  // el camino en z=-68. Esta rampa forma parte del terreno real y enlaza el camino con el valle.
  const accessRampBlend = pathWidthBlend * smooth(-86, -68, z);
  height = mix(height, 0.018, accessRampBlend);
  // El sendero distante no debe levantar suelo dentro del cauce: esa franja era la que tapaba el agua.
  const pathRiverClearance = smooth(riverHalfWidth + 0.35, riverHalfWidth + 1.8, riverDistance);
  const distantPathBlend = (1 - smooth(7, 16, pathDistance))
    * (1 - smooth(-92, -72, z))
    * pathRiverClearance;
  height = mix(height, -0.19, distantPathBlend);
  return height;
}

function campingMountainHeight(x: number, z: number) {
  let height = 0;
  for (const [peakX, peakZ, peakHeight, width, depth] of CAMPING_MOUNTAIN_PEAKS) {
    const dx = (x - peakX) / width;
    const dz = (z - peakZ) / depth;
    // Una variación mínima rompe las laderas demasiado perfectas sin desplazar las cumbres.
    const ridgeVariation =
      1 + Math.sin(x * 0.12 + z * 0.081) * 0.035 +
      Math.sin(x * 0.23 - z * 0.17) * 0.018;
    const candidate = peakHeight * Math.exp(-0.5 * (dx * dx + dz * dz)) * ridgeVariation;
    height = Math.max(height, candidate);
  }
  return height;
}

// La cordillera comienza detrás del valle del arroyo.
// El desvanecimiento espacial evita que las colas matemáticas de las cumbres eleven el cauce.
function campingMountainElevation(x: number, z: number) {
  const mountainZone = 1 - smooth(-285, -264, z);
  return campingMountainHeight(x, z) * mountainZone;
}

// Una sola superficie continua para terreno y laderas, sin mallas superpuestas.
function campingGroundHeight(x: number, z: number) {
  return campingTerrainHeight(x, z) + campingMountainElevation(x, z);
}

// Altura de apoyo del personaje según la superficie visible: suelo, estacionamiento o pasarela.
function campingWalkingHeight(x: number, z: number) {
  if (isCampingOnBridge(x,z)) return CAMPING_BRIDGE_WALK_HEIGHT;
  if (Math.abs(z + 47) < 12 && Math.abs(x) < 9.5) return 0.025;
  const pathHalfWidth = 4.25 + smooth(27, 45, -z) * 1.8;
  if (z >= -68 && z <= 12 && Math.abs(x - campingPathCenter(z)) < pathHalfWidth) return 0.018;
  return campingGroundHeight(x, z);
}

function campingTentSpot(): { x: number; z: number } {
  const x = -18;
  return { x, z: campingRiverCenter(x) + 15.4 };
}

function isCampingTentClearing(x: number, z: number, radius = 10.5) {
  const spot = campingTentSpot();
  return Math.hypot(x - spot.x, z - spot.z) < radius;
}

// Colisionador ajustado al cuerpo y a las varillas laterales de la carpa.
function isInsideCampingTentCollider(x: number, z: number, tentX: number, tentZ: number) {
  const dx = x - tentX, dz = z - tentZ, angle = 0.06;
  const localX = Math.cos(angle) * dx - Math.sin(angle) * dz;
  const localZ = Math.sin(angle) * dx + Math.cos(angle) * dz;
  return Math.abs(localX) < 1.76 && Math.abs(localZ) < 1.84;
}

function campingTerrainSlope(x: number, z: number) {
  const step = 2.0;
  const slopeX = (campingGroundHeight(x + step, z) - campingGroundHeight(x - step, z)) / (step * 2);
  const slopeZ = (campingGroundHeight(x, z + step) - campingGroundHeight(x, z - step)) / (step * 2);
  return Math.hypot(slopeX, slopeZ);
}

function campingHasStableFooting(
  x: number,
  z: number,
  halfWidth: number,
  halfDepth: number,
  maxSlope: number,
  maxHeightDelta: number,
) {
  if (campingTerrainSlope(x, z) > maxSlope) return false;
  const base = campingGroundHeight(x, z);
  const samples: Array<[number, number]> = [
    [-halfWidth, -halfDepth], [-halfWidth, halfDepth],
    [halfWidth, -halfDepth], [halfWidth, halfDepth],
    [0, -halfDepth], [0, halfDepth], [-halfWidth, 0], [halfWidth, 0],
  ];
  return samples.every(([dx, dz]) =>
    Math.abs(campingGroundHeight(x + dx, z + dz) - base) <= maxHeightDelta,
  );
}

function addCampingCrossLookout(mesh: MeshBuilder, surfaceHeightAt: (x:number,z:number)=>number) {
  const site = CAMPING_CROSS_LOOKOUT_ANCHOR;
  const ground = surfaceHeightAt(site.x, site.z);

  // Entablonado refinado: conserva exactamente la huella del mirador y sigue el relieve real.
  const deckHalfWidth = 3.05;
  const deckHalfDepth = 1.78;
  const boardCount = 8;
  const boardDepth = 0.3925;
  const boardGap = 0.0625;
  const deckStartZ = site.z - (boardCount * boardDepth + (boardCount - 1) * boardGap) * 0.5;
  const deckEndZ = deckStartZ + boardCount * boardDepth + (boardCount - 1) * boardGap;
  const deckColors = [hex("#765f45"), hex("#81694c"), hex("#6b543d"), hex("#795e43")];
  const deckGrainColors = [hex("#604a35"), hex("#947653")];
  const deckUnderside = hex("#49382b");
  const deckPoint = (x:number,z:number,offset:number):V3 => [x,surfaceHeightAt(x,z)+offset,z];
  // Vigas inferiores de apoyo: quedan debajo de las tablas y no alteran la superficie transitable.
  for(const supportX of [site.x-deckHalfWidth+0.32,site.x,site.x+deckHalfWidth-0.32]){
    mesh.beam(
      [supportX,surfaceHeightAt(supportX,deckStartZ)-0.15,deckStartZ],
      [supportX,surfaceHeightAt(supportX,deckEndZ)-0.15,deckEndZ],
      0.17,deckUnderside,
    );
  }
  for (let board = 0; board < boardCount; board++) {
    const z0 = deckStartZ + board * (boardDepth + boardGap);
    const z1 = z0 + boardDepth;
    const x0 = site.x - deckHalfWidth;
    const x1 = site.x + deckHalfWidth;
    const a = deckPoint(x0,z0,0.075);
    const b = deckPoint(x1,z0,0.075);
    const c = deckPoint(x1,z1,0.075);
    const d = deckPoint(x0,z1,0.075);
    const ba = deckPoint(x0,z0,-0.055);
    const bb = deckPoint(x1,z0,-0.055);
    const bc = deckPoint(x1,z1,-0.055);
    const bd = deckPoint(x0,z1,-0.055);
    const plankColor = deckColors[board % deckColors.length]!;
    mesh.quad(a,d,c,b,plankColor);
    mesh.quad(ba,bb,bc,bd,deckUnderside);
    mesh.quad(ba,a,b,bb,deckUnderside);
    mesh.quad(bb,b,c,bc,deckUnderside);
    mesh.quad(bc,c,d,bd,deckUnderside);
    mesh.quad(bd,d,a,ba,deckUnderside);
    // Vetas cortas y discretas para romper la apariencia lisa sin usar texturas nuevas.
    for(const [grainIndex,fraction] of [0.30,0.70].entries()){
      const grainZ=mix(z0,z1,fraction);
      const grainStart=x0+0.52+(board%3)*0.11;
      const grainEnd=x1-0.58-(grainIndex%2)*0.12;
      mesh.beam(
        [grainStart,surfaceHeightAt(grainStart,grainZ)+0.088,grainZ],
        [grainEnd,surfaceHeightAt(grainEnd,grainZ)+0.088,grainZ],
        0.018,deckGrainColors[(board+grainIndex)%deckGrainColors.length]!,
      );
    }
    // Fijaciones pequeñas en los extremos de cada tabla.
    const nailColor=hex("#3f3429");
    for(const nailX of [x0+0.19,x1-0.19]){
      const nailZ=(z0+z1)*0.5;
      mesh.box([nailX,surfaceHeightAt(nailX,nailZ)+0.092,nailZ],[0.042,0.018,0.042],nailColor);
    }
  }

  // Basamento pequeño y envejecido; el poste queda ligeramente empotrado en él.
  mesh.box([site.x, ground + 0.075, site.z], [1.32, 0.17, 0.96], hex("#aaa99f"), hex("#898980"));
  const crossWhite = hex("#deddd3");
  const crossWeathered = hex("#c7c7bd");
  const crossBottom = ground + 0.13;
  const crossHeight = 6.2;
  mesh.box(
    [site.x, crossBottom + crossHeight * 0.5, site.z],
    [0.48, crossHeight, 0.44],
    crossWhite,
    crossWeathered,
  );
  mesh.box(
    [site.x, crossBottom + crossHeight * 0.68, site.z],
    [3.35, 0.52, 0.44],
    crossWhite,
    crossWeathered,
  );

  // Barandas perimetrales reforzadas: se conservan la altura, los tramos y la entrada original.
  const halfWidth = 3.65;
  const halfDepth = 2.55;
  const gateHalfWidth = 0.95;
  const pointsOnLine = (a: {x:number;z:number}, b: {x:number;z:number}, segments: number) =>
    Array.from({length:segments + 1}, (_, i) => ({
      x: mix(a.x, b.x, i / segments),
      z: mix(a.z, b.z, i / segments),
    }));
  const left = pointsOnLine({x:site.x-halfWidth,z:site.z-halfDepth},{x:site.x-halfWidth,z:site.z+halfDepth},4);
  const right = pointsOnLine({x:site.x+halfWidth,z:site.z-halfDepth},{x:site.x+halfWidth,z:site.z+halfDepth},4);
  const rear = pointsOnLine({x:site.x-halfWidth,z:site.z-halfDepth},{x:site.x+halfWidth,z:site.z-halfDepth},5);
  const frontLeft = pointsOnLine({x:site.x-halfWidth,z:site.z+halfDepth},{x:site.x-gateHalfWidth,z:site.z+halfDepth},2);
  const frontRight = pointsOnLine({x:site.x+gateHalfWidth,z:site.z+halfDepth},{x:site.x+halfWidth,z:site.z+halfDepth},2);
  const runs = [left, right, rear, frontLeft, frontRight];
  const postLocations = new Map<string, {x:number;z:number}>();
  for (const run of runs) {
    for (const point of run) postLocations.set(point.x.toFixed(3)+":"+point.z.toFixed(3), point);
  }

  const timber = hex("#5f4935");
  const timberLight = hex("#806246");
  const timberDark = hex("#49382b");
  for (const point of postLocations.values()) {
    const baseY = surfaceHeightAt(point.x, point.z);
    mesh.box(
      [point.x, baseY + 0.54, point.z],
      [0.22, 1.12, 0.22],
      timber,
      timberLight,
    );
    // Remate superior sencillo, alineado con cada poste existente.
    mesh.box([point.x,baseY+1.145,point.z],[0.26,0.07,0.26],timberLight,timber);
  }
  for (const run of runs) {
    for (let i = 0; i < run.length - 1; i++) {
      const a = run[i]!;
      const b = run[i + 1]!;
      const ay = surfaceHeightAt(a.x, a.z);
      const by = surfaceHeightAt(b.x, b.z);
      // Pasamanos superior, travesaño medio y zócalo bajo: todos siguen la pendiente local.
      mesh.beam([a.x, ay + 0.99, a.z], [b.x, by + 0.99, b.z], 0.17, timberLight);
      mesh.beam([a.x, ay + 0.52, a.z], [b.x, by + 0.52, b.z], 0.12, timberDark);
      mesh.beam([a.x, ay + 0.17, a.z], [b.x, by + 0.17, b.z], 0.09, timber);
    }
  }
}

// Busca un sitio contiguo y despejado para dejar la caja sin que toque la carpa.
function campingToolboxSpotNearTent(
  tentX: number,
  tentZ: number,
  obstacles: CampingObstacle[],
): { x: number; z: number } | null {
  const offsets: Array<[number, number]> = [
    [2.25, 0], [-2.25, 0], [0, 2.25], [0, -2.25],
    [2.05, 1.55], [-2.05, 1.55], [2.05, -1.55], [-2.05, -1.55],
  ];
  for (const [dx, dz] of offsets) {
    const x = tentX + dx, z = tentZ + dz;
    if (x < -260 || x > 260 || z < -520 || z > 24) continue;
    const riverGap = Math.abs(z - campingRiverCenter(x)) - (12.2 + Math.sin(x * 0.023) * 1.25);
    if (riverGap < 1.8) continue;
    if (!campingHasStableFooting(x, z, 0.29, 0.25, 0.22, 0.24)) continue;
    let blocked = false;
    for (const obstacle of obstacles) {
      const ox = x - obstacle.x, oz = z - obstacle.z;
      if (ox * ox + oz * oz < (obstacle.radius + 0.43) * (obstacle.radius + 0.43)) {
        blocked = true;
        break;
      }
    }
    if (!blocked) return { x, z };
  }
  return null;
}

// La silla aparece una sola vez al terminar de armar la carpa, en un claro cercano.
function campingChairSpotNearTent(tentX: number, tentZ: number, obstacles: CampingObstacle[]) {
  const candidates: Array<[number, number]> = [
    [-3.2, 0.9], [-3.45, 1.35], [-3.35, 0.25], [-3.8, -0.5],
  ];
  for (const [dx, dz] of candidates) {
    const x = tentX + dx, z = tentZ + dz;
    const riverGap = Math.abs(z - campingRiverCenter(x)) - (12.2 + Math.sin(x * 0.023) * 1.25);
    if (riverGap < 3.8 || isCampingBridgeAccess(x, z, 2.8)) continue;
    if (!campingHasStableFooting(x, z, 0.48, 0.48, 0.24, 0.34)) continue;
    if (obstacles.some((obstacle) => {
      const ox = x - obstacle.x, oz = z - obstacle.z;
      return ox * ox + oz * oz < (obstacle.radius + 0.65) * (obstacle.radius + 0.65);
    })) continue;
    return { x, z };
  }
  return { x: tentX - 3.2, z: tentZ + 0.9 };
}

// Busca automáticamente un espacio firme junto a la carpa, separado de la caja y del río.
function campingCampfireSpotNearTent(
  tentX: number, tentZ: number, toolboxX: number, toolboxZ: number, obstacles: CampingObstacle[],
): { x: number; z: number } | null {
  const riverSide = Math.sign(tentZ - campingRiverCenter(tentX)) || 1;
  // Primero se buscan puntos en el frente de la reposera, ligeramente hacia la izquierda:
  // quedan entre la carpa y la vista del río, sin ocupar el eje central del paisaje.
  const preferredOffsets: Array<[number, number]> = [
    [-5.15, -1.85], [-5.7, -2.25], [-4.7, -2.65], [-5.8, -0.8], [-4.8, -1.2],
  ];
  // Alternativas de respaldo mantienen la funcionalidad en claros donde el terreno o los árboles bloqueen el primer grupo.
  const fallbackOffsets: Array<[number, number]> = [
    [0, riverSide * 3.7], [-3.5, riverSide * 3.0], [3.5, riverSide * 3.0],
    [-4.1, riverSide * 0.7], [4.1, riverSide * 0.7],
    [0, riverSide * 5.1], [-3.2, riverSide * 4.2], [3.2, riverSide * 4.2],
  ];
  for (const [dx, dz] of [...preferredOffsets, ...fallbackOffsets]) {
    const x = tentX + dx, z = tentZ + dz;
    if (x < -260 || x > 260 || z < -520 || z > 24) continue;
    const riverGap = Math.abs(z - campingRiverCenter(x)) - (12.2 + Math.sin(x * 0.023) * 1.25);
    if (riverGap < 1.25 || Math.hypot(x - tentX, z - tentZ) < 2.7) continue;
    if (Math.hypot(x - toolboxX, z - toolboxZ) < 2.45 || isCampingBridgeAccess(x, z, 3.2)) continue;
    if (!campingHasStableFooting(x, z, 0.82, 0.78, 0.2, 0.3)) continue;
    let blocked = false;
    for (const obstacle of obstacles) {
      const ox = x - obstacle.x, oz = z - obstacle.z;
      if (ox * ox + oz * oz < (obstacle.radius + 1.05) * (obstacle.radius + 1.05)) { blocked = true; break; }
    }
    if (!blocked) return { x, z };
  }
  return null;
}

function campingTentLocationIsValid(x: number, z: number, obstacles: CampingObstacle[]) {
  if (x < -260 || x > 260 || z < -520 || z > 24) return false;
  const riverGap = Math.abs(z - campingRiverCenter(x)) - (12.2 + Math.sin(x * 0.023) * 1.25);
  if (riverGap < 3.2 || riverGap > 15.5) return false;
  if (isCampingBridgeAccess(x, z, 2.8)) return false;
  if (!campingHasStableFooting(x, z, 1.18, 1.25, 0.16, 0.40)) return false;
  for (const obstacle of obstacles) {
    const dx = x - obstacle.x, dz = z - obstacle.z;
    if (dx * dx + dz * dz < (obstacle.radius + 1.7) * (obstacle.radius + 1.7)) return false;
  }
  return campingToolboxSpotNearTent(x, z, obstacles) !== null;
}


function buildCampingBirdBody() {
  const bird=new MeshBuilder();
  const body=hex("#403e38"),bodyLight=hex("#756c59"),head=hex("#5a554b");
  bird.ellipsoid(0,0,0,0.16,0.085,0.235,body,8,5);
  bird.ellipsoid(0,0.045,0.19,0.088,0.079,0.09,head,8,5);
  bird.triangle([-0.034,0.035,0.255],[0.034,0.035,0.255],[0,0.012,0.385],hex("#c39a57"));
  bird.triangle([-0.11,0.015,-0.16],[0,0.065,-0.34],[0.025,-0.015,-0.2],bodyLight);
  bird.triangle([0.11,0.015,-0.16],[0,0.065,-0.34],[-0.025,-0.015,-0.2],body);
  bird.ellipsoid(0.046,0.067,0.235,0.014,0.014,0.012,hex("#e5d6b4"),6,4);
  bird.ellipsoid(-0.046,0.067,0.235,0.014,0.014,0.012,hex("#e5d6b4"),6,4);
  bird.ellipsoid(0.049,0.068,0.244,0.007,0.009,0.007,hex("#191a18"),6,4);
  bird.ellipsoid(-0.049,0.068,0.244,0.007,0.009,0.007,hex("#191a18"),6,4);
  return bird;
}

function buildCampingBirdLeg() {
  const leg=new MeshBuilder(),color=hex("#9a7950");
  leg.beam([0,0,0],[0,-0.105,0.025],0.014,color);
  leg.beam([0,-0.105,0.025],[-0.035,-0.112,0.084],0.012,color);
  leg.beam([0,-0.105,0.025],[0.035,-0.112,0.084],0.012,color);
  return leg;
}

function buildCampingBirdWing(side:number) {
  const wing=new MeshBuilder(),s=side<0?-1:1;
  const dark=hex("#353a35"),light=hex("#777060");
  wing.triangle([0,0.018,0],[s*0.34,0.045,-0.035],[s*0.245,-0.018,-0.14],dark);
  wing.triangle([s*0.035,0.008,-0.025],[s*0.285,0.012,-0.105],[s*0.15,-0.035,-0.19],light);
  wing.triangle([s*0.02,0.014,-0.02],[s*0.16,0.055,-0.015],[s*0.30,0.038,-0.065],dark);
  return wing;
}

function buildCampingBirdBranch(){
  const m=new MeshBuilder(),bark=hex("#5b4937"),light=hex("#80664a");
  m.beam([0,0,0],[0,0,.98],.065,bark);
  m.beam([0,.015,.43],[-.10,.035,.69],.035,light);
  m.beam([0,.012,.72],[.10,.035,.90],.026,bark);
  return m;
}


function buildCampingFish() {
  const fish=new MeshBuilder();
  fish.ellipsoid(0,0,0,0.34,0.092,0.145,hex("#8fa9a0"),9,5);
  fish.triangle([-0.285,0,0],[-0.51,0.17,0],[-0.48,-0.16,0],hex("#647f78"));
  fish.triangle([-0.12,0.065,0],[-0.015,0.19,0],[0.12,0.07,0],hex("#b5c1ad"));
  fish.triangle([-0.04,-0.06,0],[0.08,-0.16,0],[0.18,-0.06,0],hex("#718f86"));
  fish.triangle([0.01,0.015,0.13],[0.16,0.095,0.21],[0.13,-0.045,0.18],hex("#9bb8aa"));
  fish.ellipsoid(0.225,0.025,0.112,0.022,0.022,0.016,hex("#e7d9b0"),6,4);
  fish.ellipsoid(0.232,0.027,0.124,0.010,0.012,0.008,hex("#17221f"),6,4);
  return fish;
}

function buildCampingFishRipple() {
  const ripple=new MeshBuilder(),segments=18;
  for(let i=0;i<segments;i++){
    const a=i/segments*Math.PI*2,b=(i+1)/segments*Math.PI*2;
    const inner=0.19,outer=0.255;
    const p0:V3=[Math.cos(a)*inner,0,Math.sin(a)*inner];
    const p1:V3=[Math.cos(a)*outer,0,Math.sin(a)*outer];
    const p2:V3=[Math.cos(b)*outer,0,Math.sin(b)*outer];
    const p3:V3=[Math.cos(b)*inner,0,Math.sin(b)*inner];
    ripple.quad(p0,p1,p2,p3,hex("#b7d9d2"));
  }
  return ripple;
}

function buildCampingFishSplash() {
  const splash=new MeshBuilder();
  for(let i=0;i<7;i++){
    const angle=i/7*Math.PI*2,radius=0.12+(i%3)*0.045;
    const x=Math.cos(angle)*radius,z=Math.sin(angle)*radius;
    splash.ellipsoid(x,0.17+(i%3)*0.075,z,0.025,0.075+(i%2)*0.025,0.024,
      i%2===0?hex("#a9d2cb"):hex("#d1e2d9"),6,4);
  }
  return splash;
}

function buildCampingRiverWaves() {
  const waves=new MeshBuilder(),random=randomSource(58127);
  const palette=["#65a5a5","#80b6b0","#4c8995","#a0c9bd"];
  for(let i=0;i<92;i++){
    const x=-242+random()*484;
    const center=campingRiverCenter(x);
    const z=center+(random()-0.5)*15.4;
    const length=0.42+random()*1.55;
    const width=0.018+random()*0.035;
    const drift=(random()-0.5)*0.24;
    const y=-0.566+random()*0.012;
    const a:V3=[x-length*0.5,y,z];
    const b:V3=[x+length*0.5,y+0.002,z+drift];
    const c:V3=[x+length*0.5,y+0.002,z+drift+width];
    const d:V3=[x-length*0.5,y,z+width];
    waves.quad(a,d,c,b,hex(palette[i%palette.length]!));
  }
  // Espuma fina junto a las zonas de corriente que rozan las piedras de la ribera.
  for(let i=0;i<22;i++){
    const x=-220+random()*440,side=i%2===0?-1:1;
    const z=campingRiverCenter(x)+side*(7.4+random()*1.4);
    const y=-0.554+random()*0.008,length=0.28+random()*0.62;
    waves.triangle([x-length,y,z],[x+length,y+0.008,z+0.055],[x+length*0.25,y+0.01,z+0.14],
      hex(i%3===0?"#bfd8cf":"#8bbab2"));
  }
  return waves;
}

function findCampingBirdGroundSpot(
  obstacles:CampingObstacle[],
  avoid:Array<{x:number;z:number}> = [],
  occupied:CampingObstacle[] = [],
  occupiedCount=0,
):CampingBirdSpot|null {
  const tent=campingTentSpot();
  for(let attempt=0;attempt<170;attempt++){
    const nearCamp=Math.random()<0.68;
    const x=nearCamp?tent.x+(Math.random()-0.5)*58:-220+Math.random()*440;
    const z=nearCamp?tent.z+(Math.random()-0.5)*58:14-Math.random()*236;
    if(x < -232 || x > 232 || z > 16 || z < -238) continue;
    if(Math.abs(z-campingRiverCenter(x))<13.8) continue;
    if(isCampingAccessTrail(x,z,3.0)||isCampingBridgeAccess(x,z,4.4)) continue;
    if(isCampingTentClearing(x,z,3.8)||campingTerrainSlope(x,z)>0.48) continue;
    if(avoid.some(p=>Math.hypot(p.x-x,p.z-z)<8.5)) continue;
    let blocked=false;
    for(const obstacle of obstacles){
      const dx=x-obstacle.x,dz=z-obstacle.z,gap=obstacle.radius+1.0;
      if(dx*dx+dz*dz<gap*gap){blocked=true;break;}
    }
    for(let index=0;index<occupiedCount&&!blocked;index++){
      const obstacle=occupied[index]!;
      const dx=x-obstacle.x,dz=z-obstacle.z,gap=obstacle.radius+1.0;
      if(dx*dx+dz*dz<gap*gap) blocked=true;
    }
    if(blocked) continue;
    return {x,z,y:campingGroundHeight(x,z)+0.19,mode:"ground"};
  }
  return null;
}

function findCampingBirdPerch(
  trees:Array<{x:number;z:number;height:number}>,
  avoid:Array<{x:number;z:number}> = [],
  occupied:CampingObstacle[] = [],
  occupiedCount=0,
):CampingBirdSpot|null {
  if(trees.length===0) return null;
  for(let attempt=0;attempt<48;attempt++){
    const tree=trees[Math.floor(Math.random()*trees.length)]!;
    if(tree.height<6.2||tree.z>-20||tree.z<-270) continue;
    const side=Math.random()<0.5?-1:1;
    const x=tree.x+side*(tree.height*.42+0.72);
    const z=tree.z+(Math.random()-0.5)*0.7;
    if(avoid.some(p=>Math.hypot(p.x-x,p.z-z)<9.5)) continue;
    let blocked=false;
    for(let index=0;index<occupiedCount;index++){
      const item=occupied[index]!;
      if(Math.hypot(item.x-x,item.z-z)<item.radius+2.0){blocked=true;break;}
    }
    if(blocked) continue;
    return {x,z,y:campingGroundHeight(tree.x,tree.z)+tree.height*0.665,mode:"perch",treeX:tree.x,treeZ:tree.z,treeHeight:tree.height,perchYaw:Math.atan2(x-tree.x,z-tree.z)};
  }
  return null;
}

function findCampingBirdGroundSpotNear(
  center:{x:number;z:number},
  obstacles:CampingObstacle[],
  avoid:Array<{x:number;z:number}> = [],
  minRadius=6,
  maxRadius=18,
):CampingBirdSpot|null {
  for(let attempt=0;attempt<132;attempt++){
    const angle=attempt*2.399963229728653;
    const fraction=(attempt%12)/11;
    const radius=mix(minRadius,maxRadius,fraction);
    const x=center.x+Math.cos(angle)*radius+Math.sin(attempt*1.71)*.42;
    const z=center.z+Math.sin(angle)*radius+Math.cos(attempt*1.23)*.42;
    if(x < -232||x > 232||z > 14||z < -282)continue;
    if(Math.abs(z-campingRiverCenter(x))<14.2)continue;
    if(isCampingAccessTrail(x,z,2.2)||isCampingBridgeAccess(x,z,3.0)||isCampingTentClearing(x,z,2.7))continue;
    if(Math.abs(z+47)<12&&Math.abs(x)<9.5)continue;
    if(campingMountainElevation(x,z)>.08||campingTerrainSlope(x,z)>.56)continue;
    if(!campingHasStableFooting(x,z,.30,.26,.56,.34))continue;
    const ground=campingGroundHeight(x,z),walking=campingWalkingHeight(x,z);
    if(!Number.isFinite(ground)||!Number.isFinite(walking)||Math.abs(ground-walking)>.12)continue;
    if(obstacles.some(item=>Math.hypot(item.x-x,item.z-z)<item.radius+.68))continue;
    if(avoid.some(item=>Math.hypot(item.x-x,item.z-z)<4.4))continue;
    return {x,z,y:ground+.19,mode:"ground"};
  }
  return null;
}

function findCampingBirdPerchNear(
  center:{x:number;z:number},
  trees:Array<{x:number;z:number;height:number}>,
  obstacles:CampingObstacle[],
  avoid:Array<{x:number;z:number}> = [],
  minDistance=7,
  maxDistance=36,
  usedTrees:Array<{x:number;z:number}> = [],
):CampingBirdSpot|null {
  const candidates=trees
    .filter(tree=>tree.height>=5.8&&tree.z>=-286&&tree.z<=25&&
      campingMountainElevation(tree.x,tree.z)<=.08&&campingTerrainSlope(tree.x,tree.z)<.68)
    .filter(tree=>!usedTrees.some(used=>Math.hypot(tree.x-used.x,tree.z-used.z)<3.7))
    .map(tree=>({tree,distance:Math.hypot(tree.x-center.x,tree.z-center.z)}))
    .filter(item=>item.distance>=minDistance&&item.distance<=maxDistance)
    .sort((a,b)=>a.distance-b.distance);
  for(const item of candidates){
    const tree=item.tree;
    const toCenterX=center.x-tree.x,toCenterZ=center.z-tree.z;
    const length=Math.max(.001,Math.hypot(toCenterX,toCenterZ));
    const dirX=toCenterX/length,dirZ=toCenterZ/length;
    const branchLength=tree.height*.42+.72;
    const x=tree.x+dirX*branchLength,z=tree.z+dirZ*branchLength;
    if(avoid.some(other=>Math.hypot(other.x-x,other.z-z)<5.8))continue;
    const blocked=obstacles.some(obstacle=>{
      if(Math.hypot(obstacle.x-tree.x,obstacle.z-tree.z)<.08)return false;
      return Math.hypot(obstacle.x-x,obstacle.z-z)<obstacle.radius+.18;
    });
    if(blocked)continue;
    const y=campingGroundHeight(tree.x,tree.z)+tree.height*.665;
    return {x,z,y,mode:"perch",treeX:tree.x,treeZ:tree.z,treeHeight:tree.height,perchYaw:Math.atan2(dirX,dirZ)};
  }
  return null;
}

function startCampingBirdFlight(
  bird:CampingBird,
  obstacles:CampingObstacle[],
  trees:Array<{x:number;z:number;height:number}>,
  now:number,
  forceEscape=false,
  occupied:CampingObstacle[] = [],
  occupiedCount=0,
  escapeOrigin?:{x:number;z:number},
) {
  const avoid=[{x:bird.anchorX,z:bird.anchorZ}];
  if(forceEscape){
    // Al asustarse, nunca se envía un ave de la copa directamente al suelo bajo los pinos.
    // La dirección se calcula alejándose del jugador y la trayectoria sube por encima de las copas.
    let dirX=escapeOrigin?bird.x-escapeOrigin.x:Math.sin(bird.yaw+Math.PI);
    let dirZ=escapeOrigin?bird.z-escapeOrigin.z:Math.cos(bird.yaw+Math.PI);
    let length=Math.hypot(dirX,dirZ);
    if(length<0.001){dirX=Math.sin(bird.yaw);dirZ=Math.cos(bird.yaw);length=Math.hypot(dirX,dirZ);}
    dirX/=Math.max(0.001,length);dirZ/=Math.max(0.001,length);
    const spread=((bird.id%5)-2)*0.055;
    const cos=Math.cos(spread),sin=Math.sin(spread);
    const flightX=dirX*cos-dirZ*sin,flightZ=dirX*sin+dirZ*cos;
    const sideX=-flightZ,sideZ=flightX;
    const distance=29+(bird.id%4)*3.4,lane=((bird.id%3)-1)*2.4;
    let targetX=clamp(bird.x+flightX*distance+sideX*lane,-222,222);
    let targetZ=clamp(bird.z+flightZ*distance+sideZ*lane,-270,12);
    if(Math.hypot(targetX-bird.x,targetZ-bird.z)<12){
      const centerX=flightX>0?-1:1,centerZ=flightZ>0?-1:1;
      targetX=clamp(bird.x+centerX*26+sideX*lane,-222,222);
      targetZ=clamp(bird.z+centerZ*26+sideZ*lane,-270,12);
    }
    // Solo aterriza si encuentra un claro real; de lo contrario continúa volando alto.
    const landingSpot=findCampingBirdGroundSpotNear({x:targetX,z:targetZ},obstacles,avoid,2.5,12);
    if(landingSpot){targetX=landingSpot.x;targetZ=landingSpot.z;}
    const targetGround=campingGroundHeight(targetX,targetZ);
    const targetY=landingSpot?landingSpot.y:targetGround+18+(bird.id%3)*1.8;
    const dx=targetX-bird.x,dz=targetZ-bird.z,lengthSquared=Math.max(0.001,dx*dx+dz*dz);
    let highestCanopy=campingGroundHeight(bird.x,bird.z);
    for(const tree of trees){
      const along=clamp(((tree.x-bird.x)*dx+(tree.z-bird.z)*dz)/lengthSquared,0,1);
      if(along<0.015||along>0.985)continue;
      const nearestX=bird.x+dx*along,nearestZ=bird.z+dz*along;
      if(Math.hypot(tree.x-nearestX,tree.z-nearestZ)<7.5){
        highestCanopy=Math.max(highestCanopy,campingGroundHeight(tree.x,tree.z)+tree.height);
      }
    }
    bird.fromX=bird.x;bird.fromZ=bird.z;bird.fromY=bird.y;
    bird.targetX=targetX;bird.targetZ=targetZ;bird.targetY=targetY;
    bird.targetMode=landingSpot?"ground":"fly";bird.startAt=now;
    bird.duration=3.55+(bird.id%4)*0.32;
    bird.flightArc=Math.max(8.8,highestCanopy+4.2-(bird.fromY+targetY)*0.5);
    bird.mode="fly";
    bird.targetYaw=Math.atan2(flightX,flightZ);
    bird.nextActionAt=now+bird.duration*1000+11500+Math.random()*6500;
    bird.flightVectorX=flightX;bird.flightVectorZ=flightZ;
    delete bird.perchTreeX;delete bird.perchTreeZ;delete bird.perchTreeHeight;delete bird.perchYaw;
    return;
  }
  const seekPerch=Math.random()<0.36;
  let target=seekPerch?findCampingBirdPerch(trees,avoid,occupied,occupiedCount)
    :findCampingBirdGroundSpot(obstacles,avoid,occupied,occupiedCount);
  if(!target) target=findCampingBirdGroundSpot(obstacles,avoid,occupied,occupiedCount);
  if(!target) target=findCampingBirdPerch(trees,avoid,occupied,occupiedCount);
  if(!target) return;
  let blocked=false;
  for(let step=1;step<8&&!blocked;step++){
    const t=step/8,x=bird.x+(target.x-bird.x)*t,z=bird.z+(target.z-bird.z)*t;
    for(const obstacle of obstacles){
      const dx=x-obstacle.x,dz=z-obstacle.z,gap=obstacle.radius+0.95;
      if(dx*dx+dz*dz<gap*gap){blocked=true;break;}
    }
    for(let index=0;index<occupiedCount&&!blocked;index++){
      const obstacle=occupied[index]!;
      const dx=x-obstacle.x,dz=z-obstacle.z,gap=obstacle.radius+0.95;
      if(dx*dx+dz*dz<gap*gap) blocked=true;
    }
  }
  bird.fromX=bird.x;bird.fromZ=bird.z;bird.fromY=bird.y;
  bird.targetX=target.x;bird.targetZ=target.z;bird.targetY=target.y;
  bird.targetMode=target.mode;bird.startAt=now;
  if(target.mode==="perch"&&target.treeX!==undefined&&target.treeZ!==undefined&&
    target.treeHeight!==undefined&&target.perchYaw!==undefined){
    bird.perchTreeX=target.treeX;bird.perchTreeZ=target.treeZ;
    bird.perchTreeHeight=target.treeHeight;bird.perchYaw=target.perchYaw;
  }else{
    delete bird.perchTreeX;delete bird.perchTreeZ;
    delete bird.perchTreeHeight;delete bird.perchYaw;
  }
  bird.duration=2.8+Math.random()*2.6;
  const routeDx=target.x-bird.x,routeDz=target.z-bird.z;
  const routeLengthSquared=Math.max(0.001,routeDx*routeDx+routeDz*routeDz);
  let canopyClearanceArc=0;
  for(const tree of trees){
    const along=clamp(((tree.x-bird.x)*routeDx+(tree.z-bird.z)*routeDz)/routeLengthSquared,0,1);
    if(along<0.07||along>0.93)continue;
    const nearestX=bird.x+routeDx*along,nearestZ=bird.z+routeDz*along;
    if(Math.hypot(tree.x-nearestX,tree.z-nearestZ)>6.6)continue;
    const easedAlong=along*along*(3-2*along);
    const baseHeight=mix(bird.fromY,bird.targetY,easedAlong);
    const arcWeight=Math.max(0.2,Math.sin(along*Math.PI));
    const canopyTop=campingGroundHeight(tree.x,tree.z)+tree.height+2.2;
    canopyClearanceArc=Math.max(canopyClearanceArc,(canopyTop-baseHeight)/arcWeight);
  }
  bird.flightArc=Math.max(blocked?5.8:1.55+Math.random()*0.8,canopyClearanceArc);
  bird.mode="fly";
  bird.targetYaw=Math.atan2(routeDx,routeDz);
}
function createCampingBirds(
  obstacles:CampingObstacle[],
  trees:Array<{x:number;z:number;height:number}>,
  now:number,
  impact:{x:number;z:number},
):CampingBird[]{
  const birds:CampingBird[]=[];
  const usedTrees:Array<{x:number;z:number}>=[];
  let nextId=1;
  const avoid=()=>birds.map(bird=>({x:bird.x,z:bird.z}));
  const addSpot=(spot:CampingBirdSpot|null,size:number,nextActionAt:number)=>{
    if(!spot)return false;
    const bird:CampingBird={
      id:nextId++,x:spot.x,z:spot.z,y:spot.y,
      yaw:spot.mode==="perch"?(spot.perchYaw??0):Math.random()*Math.PI*2,
      mode:spot.mode,targetMode:spot.mode,
      fromX:spot.x,fromZ:spot.z,fromY:spot.y,targetX:spot.x,targetZ:spot.z,targetY:spot.y,
      anchorX:spot.x,anchorZ:spot.z,startAt:now,duration:0,nextActionAt,
      phase:Math.random()*Math.PI*2,size,flightArc:1.8,
      ...(spot.treeX!==undefined?{perchTreeX:spot.treeX,perchTreeZ:spot.treeZ,
        perchTreeHeight:spot.treeHeight,perchYaw:spot.perchYaw}:{}),
    };
    birds.push(bird);
    if(spot.treeX!==undefined&&spot.treeZ!==undefined)usedTrees.push({x:spot.treeX,z:spot.treeZ});
    return true;
  };

  // Las diez perchas se colocan sobre árboles reales alineados con la vista desde la silla
  // hacia la trayectoria de impacto. Así las copas están delante de la cámara durante la cinemática.
  const tent=campingTentSpot();
  const cameraSeat=campingChairSpotNearTent(tent.x,tent.z,obstacles);
  const sightDX=impact.x-cameraSeat.x,sightDZ=impact.z-cameraSeat.z;
  const sightLength=Math.max(0.001,Math.hypot(sightDX,sightDZ));
  const sightSideX=-sightDZ/sightLength,sightSideZ=sightDX/sightLength;
  const perchFractions=[0.10,0.19,0.28,0.37,0.46,0.55,0.64,0.73,0.82,0.92];
  const perchLanes=[-8.5,8.5,-12,12,-6.5,6.5,-10,10,-4,4];
  const perchTargets:Array<{x:number;z:number}>=perchFractions.map((fraction,index)=>({
    x:cameraSeat.x+sightDX*fraction+sightSideX*perchLanes[index]!,
    z:cameraSeat.z+sightDZ*fraction+sightSideZ*perchLanes[index]!,
  }));
  for(const center of perchTargets){
    const spot=findCampingBirdPerchNear(center,trees,obstacles,avoid(),5.5,54,usedTrees);
    if(spot)addSpot(spot,1.27+Math.random()*.12,now+25000+Math.random()*11000);
  }
  // Respaldo: se siguen buscando pinos reales y distintos si algún sector carece de una percha válida.
  let fallbackAttempt=0;
  while(birds.filter(bird=>bird.mode==="perch").length<10&&fallbackAttempt<perchTargets.length*4){
    const center=perchTargets[fallbackAttempt%perchTargets.length]!;
    const spot=findCampingBirdPerchNear(center,trees,obstacles,avoid(),0,460,usedTrees);
    if(spot)addSpot(spot,1.27+Math.random()*.12,now+25000+Math.random()*11000);
    fallbackAttempt++;
  }

  // Tres aves terrestres en claros separados, siempre sobre césped estable.
  const groundTargets:Array<{x:number;z:number}>=[{x:-12,z:-82},{x:29,z:-96},{x:-35,z:-119}];
  for(const center of groundTargets){
    const spot=findCampingBirdGroundSpotNear(center,obstacles,avoid(),6,21);
    if(spot)addSpot(spot,1.18+Math.random()*.10,now+15500+Math.random()*9000);
  }
  let groundFallback=0;
  while(birds.filter(bird=>bird.mode==="ground").length<3&&groundFallback<12){
    const center=groundTargets[groundFallback%groundTargets.length]!;
    const spot=findCampingBirdGroundSpotNear(center,obstacles,avoid(),5,28)??findCampingBirdGroundSpot(obstacles,avoid());
    if(spot)addSpot(spot,1.18+Math.random()*.10,now+15500+Math.random()*9000);
    groundFallback++;
  }

  // Dos entidades voladoras independientes que continúan recorriendo el camping.
  const addFlyer=(start:{x:number;z:number},end:{x:number;z:number},size:number,phase:number)=>{
    const startGround=campingGroundHeight(start.x,start.z),endGround=campingGroundHeight(end.x,end.z);
    const fromY=startGround+15.5+phase*.45,targetY=endGround+17.5+phase*.55;
    const dx=end.x-start.x,dz=end.z-start.z,length=Math.max(.001,Math.hypot(dx,dz));
    birds.push({
      id:nextId++,x:start.x,z:start.z,y:fromY,yaw:Math.atan2(dx,dz),
      mode:"fly",targetMode:"fly",
      fromX:start.x,fromZ:start.z,fromY,targetX:end.x,targetZ:end.z,targetY,
      anchorX:start.x,anchorZ:start.z,startAt:now,duration:7.8+phase*.35,
      nextActionAt:Number.MAX_SAFE_INTEGER,phase:phase*1.7,size,flightArc:2.8,
      flightVectorX:dx/length,flightVectorZ:dz/length,
    });
  };
  addFlyer({x:-12,z:-83},{x:17,z:-111},1.28,.8);
  addFlyer({x:42,z:-151},{x:72,z:-184},1.32,1.6);

  const perched=birds.filter(bird=>bird.mode==="perch").length;
  const grounded=birds.filter(bird=>bird.mode==="ground").length;
  const flying=birds.filter(bird=>bird.mode==="fly").length;
  const uniqueIds=new Set(birds.map(bird=>bird.id)).size;
  const uniquePerches=new Set(birds.filter(bird=>bird.perchTreeX!==undefined&&bird.perchTreeZ!==undefined)
    .map(bird=>String(bird.perchTreeX)+":"+String(bird.perchTreeZ))).size;
  console.info("Población de aves creada al cargar el camping",{
    total:birds.length,idsIndependientes:uniqueIds,ramas:perched,arbolesDistintos:uniquePerches,
    suelo:grounded,vuelo:flying,
  });
  if(birds.length!==15||uniqueIds!==15||perched!==10||grounded!==3||flying!==2||uniquePerches!==10){
    console.error("La población inicial de aves no cumple la composición 10/3/2",{
      total:birds.length,ids:uniqueIds,ramas:perched,arboles:uniquePerches,suelo:grounded,vuelo:flying,
    });
  }
  return birds;
}

function updateCampingBirds(
  birds:CampingBird[],
  obstacles:CampingObstacle[],
  trees:Array<{x:number;z:number;height:number}>,
  now:number,
  dt:number,
  playerPosition:{x:number;z:number}|null,
  occupied:CampingObstacle[] = [],
  occupiedCount=0,
) {
  const turnBlend=1-Math.exp(-7.5*clamp(dt,0,0.05));
  for(const bird of birds){
    if(bird.mode==="fly"){
      // performance.now() está en ms; las duraciones de vuelo se definen en segundos.
      const flightDurationMs=Math.max(100,bird.duration*1000);
      const t=clamp((now-bird.startAt)/flightDurationMs,0,1);
      const eased=t*t*(3-2*t);
      bird.x=mix(bird.fromX,bird.targetX,eased);
      bird.z=mix(bird.fromZ,bird.targetZ,eased);
      bird.y=mix(bird.fromY,bird.targetY,eased)+Math.sin(t*Math.PI)*bird.flightArc;
      const desiredYaw=bird.targetYaw??Math.atan2(bird.targetX-bird.fromX,bird.targetZ-bird.fromZ);
      const yawDelta=Math.atan2(Math.sin(desiredYaw-bird.yaw),Math.cos(desiredYaw-bird.yaw));
      bird.yaw+=yawDelta*turnBlend;
      if(t>=1){
        bird.x=bird.targetX;bird.z=bird.targetZ;bird.y=bird.targetY;
        if(bird.targetMode==="fly"){
          const length=Math.max(.001,Math.hypot(bird.flightVectorX??0,bird.flightVectorZ??-1));
          let dirX=(bird.flightVectorX??0)/length,dirZ=(bird.flightVectorZ??-1)/length;
          const sideX=-dirZ,sideZ=dirX,lane=(bird.id%5)-2;
          let nextX=bird.x+dirX*36+sideX*lane*1.15;
          let nextZ=bird.z+dirZ*36+sideZ*lane*1.15;
          if(nextX < -226||nextX > 226||nextZ < -274||nextZ > 17){
            dirX=-dirX;dirZ=-dirZ;
            nextX=clamp(bird.x+dirX*34,-224,224);
            nextZ=clamp(bird.z+dirZ*34,-272,15);
            bird.flightVectorX=dirX;bird.flightVectorZ=dirZ;
          }
          bird.fromX=bird.x;bird.fromZ=bird.z;bird.fromY=bird.y;
          bird.targetX=nextX;bird.targetZ=nextZ;
          bird.targetY=campingGroundHeight(nextX,nextZ)+17+(bird.id%4)*1.8;
          bird.anchorX=bird.x;bird.anchorZ=bird.z;
          bird.startAt=now;bird.duration=5.9+(bird.id%4)*.38;
          bird.flightArc=2.8+(bird.id%3)*.65;
          bird.targetYaw=Math.atan2(dirX,dirZ);
        }else{
          bird.mode=bird.targetMode;bird.anchorX=bird.x;bird.anchorZ=bird.z;
          delete bird.targetYaw;
          bird.nextActionAt=now+7500+Math.random()*17500;
        }
      }
      continue;
    }
    let overlapsPlacedObject=false;
    for(let index=0;index<occupiedCount;index++){
      const item=occupied[index]!;
      if(Math.hypot(bird.x-item.x,bird.z-item.z)<item.radius+0.8){overlapsPlacedObject=true;break;}
    }
    const playerDistance=playerPosition?Math.hypot(bird.x-playerPosition.x,bird.z-playerPosition.z):Infinity;
    const playerThreat=!!playerPosition&&playerDistance<7.8;
    if((playerThreat||overlapsPlacedObject)&&bird.alertStartedAt===undefined){
      const nearestObstacle=occupiedCount>0
        ? occupied.slice(0,occupiedCount).reduce((best,item)=>Math.hypot(item.x-bird.x,item.z-bird.z)<Math.hypot(best.x-bird.x,best.z-bird.z)?item:best)
        : null;
      const alertOrigin=playerThreat?playerPosition!:nearestObstacle??{x:bird.x-Math.sin(bird.yaw),z:bird.z-Math.cos(bird.yaw)};
      bird.alertStartedAt=now;bird.alertOriginX=alertOrigin.x;bird.alertOriginZ=alertOrigin.z;
    }
    if(bird.alertStartedAt!==undefined){
      if(now-bird.alertStartedAt<260){
        if(bird.alertOriginX!==undefined&&bird.alertOriginZ!==undefined){
          const alertYaw=Math.atan2(bird.alertOriginX-bird.x,bird.alertOriginZ-bird.z);
          const alertDelta=Math.atan2(Math.sin(alertYaw-bird.yaw),Math.cos(alertYaw-bird.yaw));
          bird.yaw+=alertDelta*turnBlend;
        }
        continue;
      }
      const fleeOrigin={x:bird.alertOriginX??bird.x-Math.sin(bird.yaw),z:bird.alertOriginZ??bird.z-Math.cos(bird.yaw)};
      delete bird.alertStartedAt;delete bird.alertOriginX;delete bird.alertOriginZ;
      startCampingBirdFlight(bird,obstacles,trees,now,true,occupied,occupiedCount,fleeOrigin);
      continue;
    }
    if(now>=bird.nextActionAt){
      startCampingBirdFlight(bird,obstacles,trees,now,false,occupied,occupiedCount);
      continue;
    }
    if(bird.mode==="ground"){
      const walk=now*0.00042+bird.phase;
      bird.x=bird.anchorX+Math.sin(walk)*0.48;
      bird.z=bird.anchorZ+Math.cos(walk*0.83)*0.32;
      bird.y=campingGroundHeight(bird.x,bird.z)+0.18+Math.abs(Math.sin(walk*3.4))*0.018;
      bird.yaw=bird.phase+Math.sin(walk*0.21)*0.14;
    }else{
      bird.x=bird.anchorX+Math.sin(now*0.00028+bird.phase)*0.035;
      bird.z=bird.anchorZ;
    }
  }
}

function startCampingBirdFlockEscape(
  birds:CampingBird[],
  trees:Array<{x:number;z:number;height:number}>,
  impactX:number,
  impactZ:number,
  awayX:number,
  awayZ:number,
  now:number,
):number{
  let dirX=awayX-impactX,dirZ=awayZ-impactZ;
  const directionLength=Math.max(.001,Math.hypot(dirX,dirZ));
  dirX/=directionLength;dirZ/=directionLength;
  let participants=0;
  for(let index=0;index<birds.length;index++){
    const bird=birds[index]!;
    const spread=((index-7)/7)*0.285+(bird.id%3-1)*0.018;
    const cos=Math.cos(spread),sin=Math.sin(spread);
    const flightX=dirX*cos-dirZ*sin,flightZ=dirX*sin+dirZ*cos;
    const sideX=-flightZ,sideZ=flightX;
    const distance=47+(index%5)*3.8,lane=((index%5)-2)*3.8;
    const targetX=clamp(bird.x+flightX*distance+sideX*lane,-222,222);
    const targetZ=clamp(bird.z+flightZ*distance+sideZ*lane,-270,12);
    const targetGround=campingGroundHeight(targetX,targetZ);
    const targetY=targetGround+22+(index%4)*2.6;
    const dx=targetX-bird.x,dz=targetZ-bird.z,lengthSquared=Math.max(.001,dx*dx+dz*dz);
    let highestCanopy=Math.max(campingGroundHeight(bird.x,bird.z),targetGround);
    for(const tree of trees){
      const along=clamp(((tree.x-bird.x)*dx+(tree.z-bird.z)*dz)/lengthSquared,0,1);
      if(along<0.015||along>0.985)continue;
      const nearestX=bird.x+dx*along,nearestZ=bird.z+dz*along;
      if(Math.hypot(tree.x-nearestX,tree.z-nearestZ)<8.5){
        highestCanopy=Math.max(highestCanopy,campingGroundHeight(tree.x,tree.z)+tree.height);
      }
    }
    bird.fromX=bird.x;bird.fromZ=bird.z;bird.fromY=bird.y;
    bird.targetX=targetX;bird.targetZ=targetZ;
    bird.targetY=Math.max(targetY,highestCanopy+7.5);
    bird.anchorX=bird.x;bird.anchorZ=bird.z;
    bird.startAt=now;bird.duration=4.15+(index%5)*0.22;
    bird.flightArc=7.6+(index%4)*1.15;
    bird.size=Math.max(bird.size,1.44+(index%3)*0.12);
    bird.mode="fly";bird.targetMode="fly";
    bird.flightVectorX=flightX;bird.flightVectorZ=flightZ;
    bird.targetYaw=Math.atan2(flightX,flightZ);
    bird.nextActionAt=Number.MAX_SAFE_INTEGER;
    bird.fledFromMeteor=true;
    delete bird.perchTreeX;delete bird.perchTreeZ;delete bird.perchTreeHeight;delete bird.perchYaw;
    participants++;
  }
  console.info("Bandada de impacto desplegada en el campo de visión",{
    entidades:birds.length,participantes:participants,ids:new Set(birds.map(bird=>bird.id)).size,
    alturas:birds.map(bird=>Number(bird.targetY.toFixed(1))),
  });
  return participants;
}
function buildCampingRiverGlints() {
  const glints = new MeshBuilder();
  for(let i=0;i<76;i++){
    const x=-236+i*6.28;
    const center=campingRiverCenter(x);
    const z=center+Math.sin(i*1.79)*4.1;
    const length=0.72+(i%4)*0.42;
    const width=0.035+(i%3)*0.012;
    const y=-0.575;
    const a:V3=[x,y,z];
    const b:V3=[x+length,y,z+0.035];
    const c:V3=[x+length,y,z+0.035+width];
    const d:V3=[x,y,z+width];
    glints.quad(a,d,c,b,i%4===0?hex("#a5d8d1"):hex("#4c939b"));
  }
  // Reflejos cortos adicionales con longitudes y posiciones irregulares.
  for(let i=0;i<34;i++){
    const x=-226+i*13.15,center=campingRiverCenter(x);
    const z=center+Math.sin(i*2.31)*6.1;
    const length=0.32+(i%5)*0.19,width=0.022+(i%3)*0.012,y=-0.566;
    const a:V3=[x,y,z],b:V3=[x+length,y+0.003,z+0.08];
    const c:V3=[x+length,y+0.003,z+0.08+width],d:V3=[x,y,z+width];
    glints.quad(a,d,c,b,i%4===0?hex("#b4d4c8"):hex("#4f929a"));
  }
  return glints;
}

function addCampingPine(mesh: MeshBuilder, canopyMesh: MeshBuilder, x: number, z: number, baseY: number, height: number, seed: number) {
  const bark = seed % 2 < 1 ? hex("#49382d") : hex("#594438");
  mesh.box([x, baseY + height * 0.12, z], [height * 0.065, height * 0.25, height * 0.065], bark);
  const palettes = [
    [hex("#19342f"), hex("#2b4939")],
    [hex("#203b34"), hex("#38543e")],
    [hex("#294337"), hex("#526344")],
    [hex("#1b302d"), hex("#344b39")],
  ];
  const palette = palettes[Math.floor(seed) % palettes.length]!;
  for (let layer = 0; layer < 3; layer++) {
    const fraction = layer / 3;
    const y = baseY + height * (0.2 + fraction * 0.22);
    const tierHeight = height * (0.52 - fraction * 0.07);
    const radius = height * (0.34 - fraction * 0.075);
    canopyMesh.cone(x, y, z, radius, tierHeight, 5 + (layer % 2),
      palette[0], palette[1]);
  }
}


/**
 * Variante más frondosa reservada al bosque de la margen opuesta de la pasarela.
 * Mantiene la geometría en las mismas mallas combinadas del escenario.
 */
function addCampingFarBankPine(mesh: MeshBuilder, canopyMesh: MeshBuilder, x: number, z: number, baseY: number, height: number, seed: number) {
  const variant = Math.abs(Math.floor(seed));
  const bark = [hex("#49382d"), hex("#594438"), hex("#514033")][variant % 3]!;
  const barkLight = [hex("#72543b"), hex("#806044"), hex("#6d503a")][variant % 3]!;
  const trunkWidth = height * 0.058;
  mesh.box([x, baseY + height * 0.18, z], [trunkWidth, height * 0.36, trunkWidth], bark, barkLight);

  // Estrías discretas de corteza y raíces bajas, con pocos polígonos.
  const barkPhase = variant * 0.037;
  for (let ridge = 0; ridge < 2; ridge++) {
    const angle = barkPhase + ridge * Math.PI;
    const offsetX = Math.cos(angle) * trunkWidth * 0.34;
    const offsetZ = Math.sin(angle) * trunkWidth * 0.34;
    mesh.beam(
      [x + offsetX, baseY + height * 0.045, z + offsetZ],
      [x + offsetX * 0.82, baseY + height * 0.325, z + offsetZ * 0.82],
      height * 0.012,
      ridge === 0 ? barkLight : bark,
    );
  }
  for (let root = 0; root < 3; root++) {
    const angle = barkPhase + root * Math.PI * 2 / 3;
    mesh.beam(
      [x, baseY + height * 0.055, z],
      [x + Math.cos(angle) * height * 0.105, baseY + height * 0.012, z + Math.sin(angle) * height * 0.105],
      height * 0.026,
      bark,
    );
  }

  const palettes = [
    {dark:hex("#18332d"), light:hex("#365541"), branchDark:hex("#244437"), branchLight:hex("#4b6546")},
    {dark:hex("#1b382f"), light:hex("#3d5b40"), branchDark:hex("#294b38"), branchLight:hex("#536b47")},
    {dark:hex("#203b31"), light:hex("#405d43"), branchDark:hex("#294635"), branchLight:hex("#5a7049")},
    {dark:hex("#172f2b"), light:hex("#344f3a"), branchDark:hex("#203d32"), branchLight:hex("#496242")},
  ];
  const palette = palettes[variant % palettes.length]!;
  // Cinco pisos superpuestos y ligeramente desplazados rompen la silueta de cono simple.
  for (let layer = 0; layer < 5; layer++) {
    const fraction = layer / 4;
    const level = 0.17 + fraction * 0.145;
    const tierHeight = height * (0.53 - fraction * 0.18);
    const radius = height * (0.345 - fraction * 0.18);
    const offsetX = Math.sin(variant * 0.13 + layer * 1.7) * height * 0.018;
    const offsetZ = Math.cos(variant * 0.11 + layer * 1.9) * height * 0.018;
    canopyMesh.cone(
      x + offsetX, baseY + height * level, z + offsetZ,
      radius, tierHeight, 6, palette.dark, palette.light,
    );

    // Dos ramificaciones laterales en los pisos inferiores, integradas a la misma copa.
    if (layer < 3) {
      for (let branch = 0; branch < 2; branch++) {
        const angle = variant * 0.019 + (layer * 2 + branch) * Math.PI * 0.91;
        const branchDistance = radius * 0.43;
        canopyMesh.cone(
          x + offsetX + Math.cos(angle) * branchDistance,
          baseY + height * (level + 0.065),
          z + offsetZ + Math.sin(angle) * branchDistance,
          radius * 0.29, tierHeight * 0.43, 4,
          palette.branchDark, palette.branchLight,
        );
      }
    }
  }
}


/** Árboles carbonizados visibles exclusivamente en el pequeño radio del impacto. */
function addCampingScorchedPine(mesh: MeshBuilder, x: number, z: number, baseY: number, height: number, seed: number) {
  const variant=Math.abs(Math.floor(seed));
  const bark=[hex("#211f1c"),hex("#30251f"),hex("#292a27")][variant%3]!;
  const barkEdge=[hex("#514137"),hex("#624334"),hex("#48433c")][variant%3]!;
  const trunkWidth=height*0.071;
  mesh.box([x,baseY+height*0.18,z],[trunkWidth,height*0.36,trunkWidth],bark,barkEdge);
  for(let root=0;root<3;root++){
    const angle=variant*0.13+root*Math.PI*2/3;
    mesh.beam([x,baseY+height*0.055,z],[x+Math.cos(angle)*height*0.12,baseY+height*0.012,z+Math.sin(angle)*height*0.12],height*0.032,bark);
  }
  // Ramas ennegrecidas con extremos rotos que sobresalen de la copa.
  for(let branch=0;branch<7;branch++){
    const angle=variant*0.17+branch*Math.PI*2/7;
    const level=0.31+(branch%3)*0.105;
    const length=height*(0.17+(branch%2)*0.045);
    const start:V3=[x,baseY+height*level,z];
    const end:V3=[x+Math.cos(angle)*length,baseY+height*(level+0.035),z+Math.sin(angle)*length];
    mesh.beam(start,end,height*0.026,branch%3===0?barkEdge:bark);
    if(branch%2===0){
      const split:V3=[end[0]+Math.cos(angle+0.62)*length*0.34,end[1]+height*0.045,end[2]+Math.sin(angle+0.62)*length*0.34];
      mesh.beam(end,split,height*0.014,barkEdge);
    }
  }
  const charPalettes=[
    [hex("#262724"),hex("#414039"),hex("#5a5145")],
    [hex("#302723"),hex("#4a3b30"),hex("#625347")],
    [hex("#252b29"),hex("#3b433a"),hex("#586052")],
  ];
  const palette=charPalettes[variant%charPalettes.length]!;
  // Capas ahumadas superpuestas cubren la copa verde original y dejan una silueta quemada.
  for(let layer=0;layer<4;layer++){
    const level=0.18+layer*0.105;
    const tierHeight=height*(0.55-layer*0.065);
    const radius=height*(0.375-layer*0.068);
    const offsetX=Math.sin(variant*0.12+layer*1.9)*height*0.016;
    const offsetZ=Math.cos(variant*0.15+layer*1.5)*height*0.016;
    mesh.cone(x+offsetX,baseY+height*level,z+offsetZ,radius,tierHeight,6,palette[layer%palette.length]!,palette[(layer+1)%palette.length]!);
    // Agujas y fragmentos de follaje chamuscado sobre los bordes de cada nivel.
    for(let fragment=0;fragment<4;fragment++){
      const angle=variant*0.11+fragment*Math.PI*0.5+layer*0.43;
      const distance=radius*(0.72+0.12*(fragment%2));
      const fy=baseY+height*(level+0.12+(fragment%2)*0.055);
      const root:V3=[x+offsetX+Math.cos(angle)*distance*0.78,fy,z+offsetZ+Math.sin(angle)*distance*0.78];
      const tip:V3=[x+offsetX+Math.cos(angle)*distance,fy+height*0.018,z+offsetZ+Math.sin(angle)*distance];
      const side=height*0.028;
      const left:V3=[root[0]-Math.sin(angle)*side,fy+height*0.008,root[2]+Math.cos(angle)*side];
      const right:V3=[root[0]+Math.sin(angle)*side,fy+height*0.008,root[2]-Math.cos(angle)*side];
      mesh.triangle(root,left,tip,fragment%2===0?hex("#171a18"):hex("#655747"));
      mesh.triangle(root,tip,right,hex("#34312b"));
    }
  }
}

/** Casco, cámara interior y compuerta física de la nave estrellada en el bosque. */
function buildCampingAlienCraft() {
  const mesh=new MeshBuilder();
  const graphite=hex("#263641"),darkTitanium=hex("#101a21"),steel=hex("#5c707a");
  const polished=hex("#a9bac1"),shadowSteel=hex("#202e37"),silverEdge=hex("#c0cbd0");
  const ceramic=hex("#3a4f59"),burnt=hex("#12191d"),copper=hex("#8b6247");
  const innerDark=hex("#070e14"),innerSteel=hex("#293b44"),ice=hex("#8fdce4");
  const paleBlue=hex("#4f8797"),amber=hex("#c58a50"),muted=hex("#405661");
  const signalCyan=hex("#69cbd6");
  const TAU=Math.PI*2,segments=72,doorCenter=Math.PI/2,doorHalfAngle=0.275;
  const angleDistance=(a:number,b:number)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
  const damageAt=(angle:number)=>Math.exp(-Math.pow(angleDistance(angle,0.64)/0.235,2));
  const upperProfile=[
    {r:0.62,y:3.82},{r:1.48,y:3.93},{r:2.72,y:3.42},
    {r:4.25,y:2.76},{r:5.72,y:1.99},{r:7.02,y:1.34},
  ];
  const topPoint=(radius:number,angle:number):V3=>{
    let profileY=upperProfile[upperProfile.length-1]!.y;
    for(let index=0;index<upperProfile.length-1;index++){
      const from=upperProfile[index]!,to=upperProfile[index+1]!;
      if(radius<=to.r){
        const t=Math.max(0,Math.min(1,(radius-from.r)/(to.r-from.r)));
        profileY=from.y+(to.y-from.y)*t;
        break;
      }
    }
    const damage=damageAt(angle)*Math.max(0,Math.min(1,(radius-3.8)/2.6));
    const warpedRadius=radius+damage*(0.24+0.14*Math.sin(angle*23));
    const y=profileY+0.035*Math.sin(angle*7+radius*.8)
      -damage*(0.40+0.28*Math.sin(angle*31));
    return [Math.cos(angle)*warpedRadius,y,Math.sin(angle)*warpedRadius];
  };
  const panelColors=[graphite,steel,shadowSteel,ceramic,muted,hex("#334751"),hex("#4b606b"),hex("#2d3b44")];

  // Cúpula superior: una superficie continua de perfiles modelados, no una esfera añadida.
  for(let ring=0;ring<upperProfile.length-1;ring++){
    const inner=upperProfile[ring]!,outer=upperProfile[ring+1]!;
    for(let step=0;step<segments;step++){
      const a0=step/segments*TAU+0.006,a1=(step+1)/segments*TAU-0.006;
      const mid=(a0+a1)*0.5;
      if(ring>=4&&Math.abs(angleDistance(mid,doorCenter))<doorHalfAngle)continue;
      const p0=topPoint(inner.r,a0),p1=topPoint(inner.r,a1);
      const p2=topPoint(outer.r,a1),p3=topPoint(outer.r,a0);
      const color=panelColors[(step+ring*3)%panelColors.length]!;
      mesh.quad(p0,p1,p2,p3,color);
      if(ring>=2&&step%3===0){
        const seamA=topPoint(outer.r-0.13,a0+0.025);
        const seamB=topPoint(outer.r-0.13,a1-0.025);
        const seamC:V3=[seamB[0],seamB[1]+0.018,seamB[2]];
        const seamD:V3=[seamA[0],seamA[1]+0.018,seamA[2]];
        mesh.quad(seamA,seamB,seamC,seamD,darkTitanium);
      }
    }
  }
  for(let step=0;step<segments;step++){
    const a0=step/segments*TAU,a1=(step+1)/segments*TAU;
    mesh.triangle([0,3.78,0],topPoint(0.62,a1),topPoint(0.62,a0),step%4===0?polished:graphite);
  }

  // Placas superiores superpuestas con bordes biselados y juntas profundas.
  for(let panel=0;panel<24;panel++){
    const center=panel/24*TAU+0.035;
    const half=TAU/24*0.40;
    const a0=center-half,a1=center+half;
    const inner=4.46,outer=6.78;
    const p0=topPoint(inner,a0),p1=topPoint(inner,a1);
    const p2=topPoint(outer,a1),p3=topPoint(outer,a0);
    const lift=panel%4===0?0.045:0.022;
    const raised=(p:V3):V3=>[p[0],p[1]+lift,p[2]];
    const tone=panel%5===0?polished:panel%3===0?ceramic:panelColors[panel%panelColors.length]!;
    mesh.quad(raised(p0),raised(p1),raised(p2),raised(p3),tone);
    const edgeA=topPoint(outer+0.035,a0),edgeB=topPoint(outer+0.035,a1);
    mesh.beam(raised(p2),edgeB,0.026,darkTitanium);
    mesh.beam(raised(p3),edgeA,0.026,silverEdge);
    const bolt=topPoint(outer-0.14,center);
    mesh.triangle(
      [bolt[0]-0.045,bolt[1]+0.045,bolt[2]],
      [bolt[0]+0.045,bolt[1]+0.045,bolt[2]],
      [bolt[0],bolt[1]+0.065,bolt[2]+0.065],
      silverEdge,
    );
  }

  // Trazas de circuito mecanizadas sobre el casco: anillos y canales radiales
  // siguen la curvatura existente y no alteran el diámetro ni la silueta.
  const circuitRadii=[2.12,3.68,5.18];
  for(let track=0;track<circuitRadii.length;track++){
    const radius=circuitRadii[track]!;
    for(let step=0;step<segments;step++){
      const a0=step/segments*TAU+0.004,a1=(step+1)/segments*TAU-0.004;
      const mid=(a0+a1)*0.5;
      if(Math.abs(angleDistance(mid,doorCenter))<doorHalfAngle+0.055||damageAt(mid)>0.42)continue;
      const p0=topPoint(radius,a0),p1=topPoint(radius,a1);
      const color=track===1?signalCyan:track===2?paleBlue:muted;
      mesh.beam([p0[0],p0[1]+0.052,p0[2]],[p1[0],p1[1]+0.052,p1[2]],0.022,color);
    }
  }
  for(let channel=0;channel<24;channel++){
    const angle=channel/24*TAU+0.018;
    if(Math.abs(angleDistance(angle,doorCenter))<doorHalfAngle+0.085||damageAt(angle)>0.48)continue;
    const innerRadius=2.20+(channel%3)*0.12,outerRadius=5.52-(channel%4)*0.075;
    const from=topPoint(innerRadius,angle),to=topPoint(outerRadius,angle);
    const lineColor=channel%6===0?amber:channel%3===0?ice:paleBlue;
    mesh.beam([from[0],from[1]+0.056,from[2]],[to[0],to[1]+0.056,to[2]],0.018,lineColor);
    mesh.ellipsoid(to[0],to[1]+0.072,to[2],0.064,0.033,0.064,
      channel%6===0?amber:signalCyan,8,5);
  }

  // Carcasa lateral de varias capas. Se deja vacía la sección de acceso.
  const skirt=[
    {r:7.02,y:1.34},{r:7.38,y:1.04},{r:7.58,y:0.61},
    {r:7.47,y:0.20},{r:6.91,y:-0.12},
  ];
  const skirtPoint=(level:number,angle:number):V3=>{
    const profile=skirt[level]!;
    const damage=damageAt(angle);
    const radialDamage=damage*(level===1?0.38:level===2?0.62:level===3?0.30:0.12);
    const jagged=damage*(level===1?0.16*Math.sin(angle*47):level===2?0.24*Math.sin(angle*53):0.10*Math.sin(angle*37));
    return [
      Math.cos(angle)*(profile.r+radialDamage+jagged),
      profile.y-damage*(level===1?0.23:level===2?0.44:level===3?0.14:0),
      Math.sin(angle)*(profile.r+radialDamage+jagged),
    ];
  };
  for(let level=0;level<skirt.length-1;level++){
    for(let step=0;step<segments;step++){
      const a0=step/segments*TAU,a1=(step+1)/segments*TAU,mid=(a0+a1)*0.5;
      if(Math.abs(angleDistance(mid,doorCenter))<doorHalfAngle)continue;
      const a=skirtPoint(level,a0),b=skirtPoint(level,a1);
      const c=skirtPoint(level+1,a1),d=skirtPoint(level+1,a0);
      const damaged=damageAt(mid);
      const tone=damaged>0.36?(level%2?burnt:darkTitanium):
        (step+level)%4===0?polished:(step+level)%3===0?steel:graphite;
      mesh.quad(a,b,c,d,tone);
      if(level===1&&step%3===0)mesh.beam(a,d,0.035,silverEdge);
    }
  }

  // Labios interiores de la abertura y revestimiento de la cámara transitable.
  const floorY=0.12,interiorRadius=5.82;
  for(let row=0;row<10;row++){
    const z0=-5.55+row*1.1,z1=z0+1.1;
    const half0=Math.sqrt(Math.max(0.25,interiorRadius*interiorRadius-z0*z0));
    const half1=Math.sqrt(Math.max(0.25,interiorRadius*interiorRadius-z1*z1));
    const inset=0.24;
    mesh.quad(
      [-half0+inset,floorY,z0],[-half1+inset,floorY,z1],
      [half1-inset,floorY,z1],[half0-inset,floorY,z0],
      row%2===0?innerSteel:innerDark,
    );
    if(row%2===0)mesh.beam([-half0+inset,floorY+0.012,z0],[half0-inset,floorY+0.012,z0],0.022,muted);
  }

  // Costillas internas, canalizaciones y mamparos angulares visibles desde la compuerta.
  for(const side of [-1,1]){
    for(let rib=0;rib<5;rib++){
      const z=-4.8+rib*2.25;
      const x=side*(4.45-Math.abs(z)*0.12);
      mesh.beam([x,0.18,z],[x*0.92,2.18,z-0.12],0.105,steel);
      mesh.beam([x*0.92,2.18,z-0.12],[side*2.8,2.62,z-0.18],0.075,polished);
      mesh.beam([side*2.8,2.62,z-0.18],[side*2.5,0.22,z-0.18],0.07,darkTitanium);
    }
    mesh.beam([side*4.75,0.22,-4.7],[side*4.22,1.62,3.85],0.12,graphite);
    mesh.beam([side*4.22,1.62,3.85],[side*2.65,2.20,4.55],0.095,steel);
  }
  for(let conduit=0;conduit<7;conduit++){
    const x=-2.55+conduit*0.85;
    mesh.beam([x,0.18,-4.8],[x*0.92,0.25,4.55],0.045,conduit%2?copper:paleBlue);
    mesh.beam([x,2.47,-3.4],[x*0.92,2.26,3.85],0.035,muted);
  }
  mesh.quad([-4.38,2.38,-5.18],[4.38,2.38,-5.18],[3.25,2.67,-4.2],[-3.25,2.67,-4.2],darkTitanium);
  mesh.quad([-3.25,2.67,-4.2],[3.25,2.67,-4.2],[2.55,2.8,-3.45],[-2.55,2.8,-3.45],innerSteel);
  for(let i=0;i<9;i++){
    const x=-3.15+i*0.79;
    mesh.beam([x,2.71,-4.0],[x*0.88,2.96,-2.65],0.055,i%3===0?ice:steel);
  }

  // Armazón de la compuerta: dintel reforzado y jambas inclinadas, totalmente abierta.
  const doorLeft=-1.86,doorRight=1.86,doorInnerZ=5.48,doorOuterZ=7.44,doorTop=2.56;
  for(const side of [-1,1]){
    const x=side*1.90;
    mesh.beam([x,0.12,doorInnerZ],[side*2.08,doorTop,6.15],0.19,polished);
    mesh.beam([side*2.08,doorTop,6.15],[side*2.02,2.24,doorOuterZ],0.16,steel);
    mesh.beam([side*1.62,0.15,doorInnerZ],[side*1.73,2.08,6.05],0.075,ice);
    // Panel abatido hacia afuera, apoyado al costado y sin invadir el paso.
    const flapA:V3=[side*2.12,0.32,6.92];
    const flapB:V3=[side*2.66,0.62,7.72];
    const flapC:V3=[side*2.60,2.12,7.48];
    const flapD:V3=[side*2.18,2.28,6.58];
    mesh.quad(flapA,flapB,flapC,flapD,graphite);
    mesh.beam(flapB,flapC,0.065,silverEdge);
    mesh.beam(flapD,flapC,0.045,copper);
  }
  mesh.beam([doorLeft,doorTop,6.12],[doorRight,doorTop,6.12],0.22,polished);
  mesh.beam([doorLeft,2.27,7.30],[doorRight,2.27,7.30],0.12,darkTitanium);
  mesh.quad([-1.50,2.40,6.02],[1.50,2.40,6.02],[1.27,2.68,5.64],[-1.27,2.68,5.64],steel);
  mesh.quad([-1.44,0.18,5.62],[-1.55,0.18,7.25],[1.55,0.18,7.25],[1.44,0.18,5.62],innerDark);

  // Rampa integrada: chapa estriada, largueros y bordes rotos que llegan al terreno.
  mesh.quad([-1.74,0.16,5.35],[-1.94,0.015,9.62],[1.94,0.015,9.62],[1.74,0.16,5.35],shadowSteel);
  for(let rib=0;rib<11;rib++){
    const z=5.58+rib*0.35;
    const y=0.16-(z-5.35)*0.034+0.018;
    mesh.beam([-1.62,y,z],[1.62,y,z],0.035,rib%2===0?silverEdge:muted);
  }
  for(const side of [-1,1]){
    mesh.beam([side*1.73,0.17,5.45],[side*2.00,0.025,9.58],0.12,steel);
    mesh.beam([side*1.73,0.29,5.45],[side*1.93,0.13,8.10],0.055,ice);
  }
  mesh.triangle([-2.03,0.02,9.2],[-1.67,0.035,9.7],[-1.18,0.015,9.34],burnt);
  mesh.triangle([1.32,0.018,9.5],[1.95,0.03,9.65],[2.10,0.014,9.0],steel);

  // En el flanco dañado: paneles hundidos, placas arrancadas y maquinaria expuesta.
  const breachCenter:V3=[5.12,1.42,2.72];
  mesh.triangle([4.42,1.34,2.28],[5.30,0.86,2.02],[6.30,1.08,2.80],burnt);
  mesh.triangle([4.62,1.76,2.72],[5.62,1.38,2.25],[6.15,1.62,3.16],darkTitanium);
  mesh.triangle([4.58,0.78,2.42],[5.45,0.52,2.17],[5.83,0.92,3.16],steel);
  mesh.triangle([5.12,1.42,2.72],[5.72,1.93,2.96],[6.58,1.52,3.28],polished);
  mesh.triangle([4.92,1.15,3.30],[5.42,1.78,3.65],[6.21,1.16,3.84],shadowSteel);
  mesh.triangle([4.62,1.64,1.96],[4.18,2.14,1.58],[5.14,1.88,1.66],graphite);
  mesh.beam([4.16,0.65,2.30],[5.02,1.85,2.18],0.12,steel);
  mesh.beam([5.02,1.85,2.18],[6.24,1.18,2.70],0.095,polished);
  mesh.beam([4.40,1.20,3.62],[5.44,0.72,3.24],0.085,copper);
  mesh.beam([5.44,0.72,3.24],[6.48,1.40,3.58],0.11,darkTitanium);
  mesh.beam([4.65,1.90,2.50],[5.32,2.45,2.92],0.045,ice);
  mesh.beam([5.32,2.45,2.92],[5.90,1.96,3.52],0.04,amber);
  mesh.beam([4.72,0.38,2.70],[5.28,0.82,3.06],0.055,paleBlue);
  mesh.triangle([3.76,0.45,2.85],[3.98,1.46,3.44],[4.64,0.72,3.78],burnt);
  mesh.triangle([5.78,0.33,2.35],[6.72,0.58,2.08],[6.40,1.18,2.95],copper);
  mesh.triangle([5.86,1.12,3.62],[6.82,1.65,3.10],[6.93,1.12,4.08],steel);
  for(let cable=0; cable<5; cable++){
    const x=4.48+cable*0.27;
    mesh.beam([x,0.86,2.36],[x+0.20,1.30+0.08*(cable%2),3.16],0.025,cable%2?amber:ice);
  }
  // Módulos inferiores, toberas planas y nervaduras estructurales segmentadas.
  for(let panel=0;panel<22;panel++){
    const angle=panel/22*TAU;
    if(Math.abs(angleDistance(angle,doorCenter))<doorHalfAngle+0.10)continue;
    const x=Math.cos(angle),z=Math.sin(angle);
    const inner:V3=[x*3.15,-0.24,z*3.15];
    const outer:V3=[x*6.65,-0.04,z*6.65];
    mesh.beam(inner,outer,0.115,panel%4===0?polished:darkTitanium);
    const moduleA:V3=[x*5.85,-0.18,z*5.85];
    const sideX=-z*0.25,sideZ=x*0.25;
    mesh.quad(
      [moduleA[0]-sideX,-0.06,moduleA[2]-sideZ],
      [moduleA[0]+sideX,-0.06,moduleA[2]+sideZ],
      [x*6.75,-0.16,z*6.75],
      [x*6.18,-0.35,z*6.18],
      panel%3===0?copper:steel,
    );
  }
  for(let segment=0;segment<30;segment++){
    const angle=segment/30*TAU;
    const x=Math.cos(angle),z=Math.sin(angle);
    if(Math.abs(angleDistance(angle,doorCenter))<doorHalfAngle+0.06)continue;
    const r=6.88;
    const a:V3=[x*r-0.08,0.82,z*r-0.08];
    const b:V3=[x*r+0.08,0.82,z*r+0.08];
    const c:V3=[x*(r+0.22),0.60,z*(r+0.22)];
    mesh.quad(a,b,c,[x*(r+0.18),0.46,z*(r+0.18)],segment%4===0?polished:graphite);
  }

  // Marcas de arrastre, hollín y costuras geométricas sobre los paneles.
  for(let scratch=0;scratch<54;scratch++){
    const angle=scratch*2.39996,r=4.2+(scratch%12)*0.22;
    const a=topPoint(r,angle),length=0.13+(scratch%5)*0.045;
    mesh.beam(a,[a[0]+Math.cos(angle+0.48)*length,a[1]-0.018,a[2]+Math.sin(angle+0.48)*length],0.012,scratch%4===0?silverEdge:burnt);
  }
  mesh.triangle([3.76,0.10,2.31],[4.22,0.18,1.72],[4.90,0.07,2.13],burnt);
  mesh.triangle([5.54,0.12,3.54],[6.32,0.14,4.10],[6.74,0.10,3.35],burnt);
  return mesh;
}
function buildCampingAlienCraftGlow() {
  const mesh=new MeshBuilder();
  const ice=hex("#b9edf0"),coldBlue=hex("#668f9b"),mutedCyan=hex("#3e6973"),amber=hex("#b27b45");
  const TAU=Math.PI*2,doorCenter=Math.PI/2;
  for(let i=0;i<24;i++){
    const angle=i/24*TAU;
    if(Math.abs(Math.atan2(Math.sin(angle-doorCenter),Math.cos(angle-doorCenter)))<0.36)continue;
    const x=Math.cos(angle),z=Math.sin(angle),r=6.94;
    const center:V3=[x*r,0.84,z*r];
    const width=0.075,length=0.24;
    const side:V3=[-z*width,0,x*width],forward:V3=[x*length,0,z*length];
    const a=add(center,side),b=sub(center,side),c=add(add(center,forward),side),d=sub(add(center,forward),side);
    mesh.quad(a,b,c,d,i%5===0?ice:mutedCyan);
  }
  for(let i=0;i<8;i++){
    const x=-1.45+i*0.415;
    const y=2.34+0.08*Math.sin(i*0.7);
    mesh.beam([x,y,5.62],[x*0.96,y+0.09,5.84],0.035,i%2?coldBlue:ice);
  }
  mesh.beam([4.84,1.54,2.55],[5.38,1.89,2.98],0.06,amber);
  mesh.beam([5.38,1.89,2.98],[5.92,1.45,3.38],0.045,ice);
  mesh.beam([5.92,1.45,3.38],[5.14,0.88,2.84],0.035,coldBlue);
  mesh.beam([4.65,1.12,2.44],[5.23,1.40,2.30],0.03,ice);
  return mesh;
}

function buildCrossAbductionUfo(){
  const mesh=new MeshBuilder(),hull=hex("#2b3945"),hullLight=hex("#829ba8"),hullDark=hex("#111b24");
  const steel=hex("#b3c8d1"),blue=hex("#438eb8"),cyan=hex("#a4f1ff"),warm=hex("#e6d6ad");
  const panelColors=[hex("#667d8b"),hex("#536a79"),hex("#91a7b0"),hex("#405663")];
  mesh.ellipsoid(0,0,0,3.62,.30,3.62,hull,42,11);
  mesh.ellipsoid(0,-.13,0,3.78,.15,3.78,hullDark,42,8);
  mesh.ellipsoid(0,.13,0,3.30,.17,3.30,hullLight,42,9);
  mesh.torusXZ(0,-.035,0,3.58,.095,steel);
  mesh.torusXZ(0,.075,0,3.43,.034,hullLight);
  mesh.torusXZ(0,.17,0,2.68,.055,hullDark);
  mesh.ellipsoid(0,.39,0,1.24,.56,1.24,hex("#405c6e"),26,12);
  mesh.ellipsoid(0,.43,0,1.06,.48,1.06,hex("#668596"),26,10);
  mesh.torusXZ(0,.23,0,1.24,.055,cyan);
  mesh.torusXZ(0,.29,0,1.55,.026,steel);
  mesh.ellipsoid(0,-.28,0,.86,.12,.86,blue,20,7);
  mesh.ellipsoid(0,-.39,0,.44,.08,.44,cyan,16,6);
  // Paneles radiales y remaches: detalles del casco metálico cepillado.
  for(let i=0;i<20;i++){
    const angle=i/20*Math.PI*2;
    const innerRadius=1.58,outerRadius=3.02;
    const yAt=(radius:number)=>.13+.17*Math.sqrt(Math.max(.035,1-(radius/3.30)*(radius/3.30)))+.012;
    mesh.beam(
      [Math.cos(angle)*innerRadius,yAt(innerRadius),Math.sin(angle)*innerRadius],
      [Math.cos(angle)*outerRadius,yAt(outerRadius),Math.sin(angle)*outerRadius],
      i%4===0?.032:.021,panelColors[i%panelColors.length]!,
    );
    const boltRadius=2.93,bx=Math.cos(angle)*boltRadius,bz=Math.sin(angle)*boltRadius;
    mesh.ellipsoid(bx,yAt(boltRadius)+.018,bz,.052,.027,.052,i%3===0?warm:steel,7,4);
  }
  // Luces de navegación y segmentos luminosos en el perímetro inferior.
  for(let i=0;i<32;i++){
    const angle=i/32*Math.PI*2,x=Math.cos(angle)*3.35,z=Math.sin(angle)*3.35;
    const light=i%4===0?warm:i%2===0?cyan:blue;
    mesh.ellipsoid(x,-.075,z,.112,.062,.112,light,9,5);
    if(i%2===0)mesh.beam([Math.cos(angle)*2.82,.13,Math.sin(angle)*2.82],[x,.06,z],.025,hullDark);
  }
  for(let i=0;i<10;i++){
    const angle=i/10*Math.PI*2,x=Math.cos(angle)*2.12,z=Math.sin(angle)*2.12;
    mesh.ellipsoid(x,.255,z,.145,.048,.09,i%2===0?cyan:steel,9,5);
  }
  for(let i=0;i<8;i++){
    const angle=i/8*Math.PI*2;
    mesh.ellipsoid(Math.cos(angle)*1.45,.27,Math.sin(angle)*1.45,.08,.045,.08,i%2===0?cyan:steel,8,5);
  }
  mesh.torusXZ(0,-.25,0,.72,.045,blue);
  mesh.torusXZ(0,-.30,0,3.34,.028,cyan);
  return mesh;
}
function buildCrossAbductionSpeedTrail(){
  const mesh=new MeshBuilder(),ice=hex("#e9fbff"),cyan=hex("#8beaff"),blue=hex("#4aa9e0");
  mesh.beam([-39,0,0],[-1.8,0,0],.072,ice);
  mesh.beam([-35,.18,.38],[-1.4,.055,.08],.028,cyan);
  mesh.beam([-33,-.16,-.48],[-1.2,-.04,-.10],.026,blue);
  mesh.beam([-29,.34,-.88],[-1.0,.07,-.16],.019,ice);
  mesh.beam([-31,-.29,.92],[-1.1,-.06,.15],.020,cyan);
  mesh.beam([-24,.48,.18],[-.9,.10,.04],.014,blue);
  mesh.beam([-27,-.48,-.20],[-.9,-.09,-.04],.016,ice);
  return mesh;
}
function buildCrossAbductionBeam(){
  const mesh=new MeshBuilder();
  mesh.cone(0,.12,0,2.42,11.02,24,hex("#397fca"),hex("#9dcbff"));
  mesh.cone(0,.14,0,1.48,10.88,24,hex("#8dc9ef"),hex("#e2f5ff"));
  return mesh;
}
function buildCrossAbductionGroundRing(){
  const mesh=new MeshBuilder();
  mesh.torusXZ(0,.13,0,2.22,.075,hex("#78c7f2"));
  mesh.torusXZ(0,.145,0,1.58,.035,hex("#d9f4ff"));
  return mesh;
}

function buildCampingAlienCrashDebris() {
  const mesh=new MeshBuilder(),random=randomSource(91742);
  const metal=[hex("#202830"),hex("#39434b"),hex("#59636b"),hex("#252e35"),hex("#6c7477")];
  const doorCenter=Math.PI/2;
  const angleDistance=(a:number,b:number)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
  for(let i=0;i<36;i++){
    const angle=i/36*Math.PI*2+0.035;
    // Se conserva libre el corredor de la rampa y la entrada.
    if(Math.abs(angleDistance(angle,doorCenter))<0.34)continue;
    const radius=8.35+random()*3.25;
    const x=Math.cos(angle)*radius,z=Math.sin(angle)*radius*0.88;
    const y=-0.025+random()*0.10;
    const length=0.28+random()*0.92,width=0.12+random()*0.42;
    const color=metal[Math.floor(random()*metal.length)]!;
    mesh.triangle(
      [x-length,y,z-width],
      [x+length*0.72,y+0.14,z+width],
      [x+Math.cos(angle+1.1)*0.52,y+0.045,z+Math.sin(angle+1.1)*0.52],
      color,
    );
    if(i%3===0)mesh.quad(
      [x-length*0.46,y+0.035,z-width*0.62],
      [x+length*0.42,y+0.12,z-width*0.18],
      [x+length*0.22,y+0.19,z+width*0.78],
      [x-length*0.35,y+0.08,z+width*0.44],
      color,
    );
  }
  // Placas mayores desprendidas: se agrupan en los flancos, nunca delante de la compuerta.
  for(let i=0;i<11;i++){
    const angle=0.24+i*0.53;
    if(Math.abs(angleDistance(angle,doorCenter))<0.42)continue;
    const radius=8.35+(i%3)*0.92;
    const x=Math.cos(angle)*radius,z=Math.sin(angle)*radius;
    const scale=0.58+(i%4)*0.18;
    const y=0.025+(i%2)*0.04;
    mesh.triangle(
      [x-scale,y,z-scale*0.28],
      [x+scale*0.78,y+0.22,z+scale*0.46],
      [x+scale*0.14,y+0.055,z-scale],
      metal[i%metal.length]!,
    );
    mesh.triangle(
      [x+scale*0.1,y+0.06,z-scale*0.92],
      [x+scale*0.84,y+0.19,z+scale*0.42],
      [x+scale*0.58,y+0.10,z+scale*0.82],
      i%2===0?hex("#171e24"):metal[(i+2)%metal.length]!,
    );
  }
  return mesh;
}
function buildCampingDeadCow() {
  const mesh=new MeshBuilder();
  const skinWhite=hex("#d1cbbd"),skinBlack=hex("#14191a"),skinWarm=hex("#b8ad9e");
  const hoof=hex("#252727"),muzzle=hex("#65534e"),eye=hex("#070909");
  type CowForm =
    | {center:V3;radii:V3;blend:number}
    | {a:V3;b:V3;radiusA:number;radiusB:number;blend:number};
  const forms:CowForm[]=[
    {center:[0.02,0.59,0],radii:[1.02,0.43,0.55],blend:0.16},
    {center:[-0.63,0.59,0.0],radii:[0.60,0.43,0.54],blend:0.20},
    {center:[0.70,0.58,0.0],radii:[0.61,0.43,0.54],blend:0.20},
    {a:[-0.83,0.66,0.0],b:[-1.39,0.37,0.045],radiusA:0.30,radiusB:0.235,blend:0.20},
    {center:[-1.56,0.30,0.075],radii:[0.39,0.265,0.305],blend:0.17},
    {a:[-1.72,0.175,0.12],b:[-2.035,0.135,0.145],radiusA:0.19,radiusB:0.15,blend:0.14},
    {a:[-1.48,0.47,0.255],b:[-1.82,0.415,0.525],radiusA:0.088,radiusB:0.052,blend:0.075},
    {a:[-1.49,0.46,-0.20],b:[-1.79,0.405,-0.49],radiusA:0.082,radiusB:0.048,blend:0.075},
    {a:[-0.65,0.46,0.37],b:[-0.98,0.235,0.67],radiusA:0.175,radiusB:0.125,blend:0.10},
    {a:[-0.98,0.235,0.67],b:[-0.67,0.105,0.83],radiusA:0.125,radiusB:0.092,blend:0.09},
    {a:[-0.64,0.44,-0.36],b:[-0.91,0.225,-0.65],radiusA:0.16,radiusB:0.115,blend:0.10},
    {a:[-0.91,0.225,-0.65],b:[-1.22,0.105,-0.78],radiusA:0.115,radiusB:0.085,blend:0.085},
    {a:[0.72,0.44,0.36],b:[1.04,0.225,0.64],radiusA:0.18,radiusB:0.13,blend:0.11},
    {a:[1.04,0.225,0.64],b:[0.76,0.105,0.82],radiusA:0.13,radiusB:0.092,blend:0.09},
    {a:[0.74,0.42,-0.35],b:[1.02,0.22,-0.62],radiusA:0.16,radiusB:0.115,blend:0.10},
    {a:[1.02,0.22,-0.62],b:[0.54,0.095,-0.78],radiusA:0.115,radiusB:0.085,blend:0.085},
    {center:[0.66,0.245,0.02],radii:[0.285,0.145,0.25],blend:0.13},
    {a:[1.13,0.60,0.0],b:[1.39,0.43,0.025],radiusA:0.072,radiusB:0.049,blend:0.09},
    {a:[1.39,0.43,0.025],b:[1.49,0.235,0.10],radiusA:0.05,radiusB:0.023,blend:0.07},
  ];
  const ellipsoidDistance=(p:V3,center:V3,radii:V3)=>{
    const x=(p[0]-center[0])/radii[0],y=(p[1]-center[1])/radii[1],z=(p[2]-center[2])/radii[2];
    const k0=Math.hypot(x,y,z);
    if(k0<0.00001)return -Math.min(radii[0],radii[1],radii[2]);
    const k1=Math.hypot((p[0]-center[0])/(radii[0]*radii[0]),
      (p[1]-center[1])/(radii[1]*radii[1]),(p[2]-center[2])/(radii[2]*radii[2]));
    return k0*(k0-1)/Math.max(k1,0.00001);
  };
  const capsuleDistance=(p:V3,a:V3,b:V3,radiusA:number,radiusB:number)=>{
    const axis=sub(b,a),lengthSquared=Math.max(dot(axis,axis),0.00001);
    const t=clamp(dot(sub(p,a),axis)/lengthSquared,0,1);
    const center=add(a,scale(axis,t));
    return Math.hypot(p[0]-center[0],p[1]-center[1],p[2]-center[2])-mix(radiusA,radiusB,t);
  };
  const smoothUnion=(a:number,b:number,k:number)=>{
    const h=Math.max(k-Math.abs(a-b),0)/k;
    return Math.min(a,b)-h*h*k*0.25;
  };
  const sampleForm=(p:V3,form:CowForm)=>{
    if("center" in form)return ellipsoidDistance(p,form.center,form.radii);
    return capsuleDistance(p,form.a,form.b,form.radiusA,form.radiusB);
  };
  const cowDistance=(p:V3)=>{
    let distance=sampleForm(p,forms[0]!);
    for(let i=1;i<forms.length;i++){
      const form=forms[i]!;
      distance=smoothUnion(distance,sampleForm(p,form),form.blend);
    }
    return distance;
  };
  const smoothRange=(low:number,high:number,value:number)=>{
    const t=clamp((value-low)/(high-low),0,1);
    return t*t*(3-2*t);
  };
  const metric=(p:V3,c:V3,r:V3)=>Math.hypot((p[0]-c[0])/r[0],(p[1]-c[1])/r[1],(p[2]-c[2])/r[2]);
  const cowColor=(p:V3):V3=>{
    const spots=[
      {c:[-0.70,0.70,0.445] as V3,r:[0.40,0.30,0.22] as V3},
      {c:[0.05,0.94,0.27] as V3,r:[0.39,0.19,0.28] as V3},
      {c:[0.91,0.70,0.43] as V3,r:[0.43,0.30,0.20] as V3},
      {c:[0.48,0.77,-0.445] as V3,r:[0.44,0.29,0.20] as V3},
      {c:[-1.24,0.51,0.225] as V3,r:[0.24,0.19,0.14] as V3},
    ];
    let blackMask=0;
    for(const spot of spots)blackMask=Math.max(blackMask,1-smoothRange(0.78,1.14,metric(p,spot.c,spot.r)));
    const grain=Math.sin(p[0]*17.3+p[1]*28.1+p[2]*19.7)*0.012+
      Math.sin(p[0]*7.1-p[1]*13.8+p[2]*11.2)*0.009;
    let color:V3=[
      skinWhite[0]*(1-blackMask)+skinBlack[0]*blackMask+grain,
      skinWhite[1]*(1-blackMask)+skinBlack[1]*blackMask+grain,
      skinWhite[2]*(1-blackMask)+skinBlack[2]*blackMask+grain,
    ];
    const noseMask=1-smoothRange(0.13,0.40,Math.hypot((p[0]+2.01)*1.15,(p[1]-0.145)*1.55,(p[2]-0.145)*1.3));
    const udderMask=1-smoothRange(0.62,1.16,metric(p,[0.66,0.245,0.02],[0.31,0.16,0.275]));
    const hoofCenters:V3[]=[[-0.67,0.105,0.83],[-1.22,0.105,-0.78],[0.76,0.105,0.82],[0.54,0.095,-0.78]];
    let hoofMask=0;
    for(const center of hoofCenters)hoofMask=Math.max(hoofMask,1-smoothRange(0.35,0.78,Math.hypot((p[0]-center[0])*5,(p[1]-center[1])*4,(p[2]-center[2])*5)));
    const warmMix=Math.max(noseMask,udderMask*0.72);
    const warmColor:V3=[muzzle[0]*0.78+skinWarm[0]*0.22,muzzle[1]*0.78+skinWarm[1]*0.22,muzzle[2]*0.78+skinWarm[2]*0.22];
    color=[color[0]*(1-warmMix)+warmColor[0]*warmMix,color[1]*(1-warmMix)+warmColor[1]*warmMix,color[2]*(1-warmMix)+warmColor[2]*warmMix];
    color=[color[0]*(1-hoofMask)+hoof[0]*hoofMask,color[1]*(1-hoofMask)+hoof[1]*hoofMask,color[2]*(1-hoofMask)+hoof[2]*hoofMask];
    const underside=1-smoothRange(0.08,0.35,p[1]);
    return [color[0]*(1-underside*0.10),color[1]*(1-underside*0.095),color[2]*(1-underside*0.085)] as V3;
  };
  const gradientAt=(p:V3):V3=>{
    const e=0.024;
    return norm([
      cowDistance([p[0]+e,p[1],p[2]])-cowDistance([p[0]-e,p[1],p[2]]),
      cowDistance([p[0],p[1]+e,p[2]])-cowDistance([p[0],p[1]-e,p[2]]),
      cowDistance([p[0],p[1],p[2]+e])-cowDistance([p[0],p[1],p[2]-e]),
    ]);
  };
  const smoothTriangle=(a:V3,b:V3,c:V3)=>{
    let points:[V3,V3,V3]=[a,b,c];
    let normals:[V3,V3,V3]=[gradientAt(a),gradientAt(b),gradientAt(c)];
    const face=cross(sub(b,a),sub(c,a));
    if(dot(face,add(add(normals[0],normals[1]),normals[2]))<0){
      points=[a,c,b];normals=[normals[0],normals[2],normals[1]];
    }
    for(let i=0;i<3;i++){
      const point=points[i]!,normal=normals[i]!,color=cowColor(point);
      mesh.values.push(point[0],point[1],point[2],normal[0],normal[1],normal[2],color[0],color[1],color[2]);
    }
  };
  // Marching tetrahedra genera una piel única y orgánica para el cuerpo y las extremidades.
  const min:V3=[-2.24,-0.075,-1.02],max:V3=[1.67,1.22,1.02],step=0.10;
  const nx=Math.ceil((max[0]-min[0])/step),ny=Math.ceil((max[1]-min[1])/step),nz=Math.ceil((max[2]-min[2])/step);
  const field=new Float32Array((nx+1)*(ny+1)*(nz+1));
  const gridIndex=(x:number,y:number,z:number)=>(x*(ny+1)+y)*(nz+1)+z;
  for(let x=0;x<=nx;x++)for(let y=0;y<=ny;y++)for(let z=0;z<=nz;z++){
    field[gridIndex(x,y,z)]=cowDistance([min[0]+x*step,min[1]+y*step,min[2]+z*step]);
  }
  const cornerOffsets:V3[]=[[0,0,0],[1,0,0],[1,1,0],[0,1,0],[0,0,1],[1,0,1],[1,1,1],[0,1,1]];
  const tetrahedra:number[][]=[[0,5,1,6],[0,1,2,6],[0,2,3,6],[0,3,7,6],[0,7,4,6],[0,4,5,6]];
  const interpolate=(a:V3,b:V3,da:number,db:number):V3=>{
    const t=clamp(da/(da-db||1),0,1);
    return [mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)];
  };
  for(let x=0;x<nx;x++)for(let y=0;y<ny;y++)for(let z=0;z<nz;z++){
    const corners=cornerOffsets.map(offset=>[
      min[0]+(x+offset[0])*step,min[1]+(y+offset[1])*step,min[2]+(z+offset[2])*step,
    ] as V3);
    const values=cornerOffsets.map(offset=>field[gridIndex(x+offset[0],y+offset[1],z+offset[2])]!);
    for(const tetra of tetrahedra){
      const inside:number[]=[],outside:number[]=[];
      for(const index of tetra)(values[index]!<0?inside:outside).push(index);
      if(inside.length===0||inside.length===4)continue;
      const edge=(a:number,b:number)=>interpolate(corners[a]!,corners[b]!,values[a]!,values[b]!);
      if(inside.length===1||inside.length===3){
        const pivot=inside.length===1?inside[0]!:outside[0]!;
        const others=inside.length===1?outside:inside;
        smoothTriangle(edge(pivot,others[0]!),edge(pivot,others[1]!),edge(pivot,others[2]!));
      }else{
        const p0=edge(inside[0]!,outside[0]!),p1=edge(inside[0]!,outside[1]!);
        const p2=edge(inside[1]!,outside[1]!),p3=edge(inside[1]!,outside[0]!);
        smoothTriangle(p0,p1,p2);smoothTriangle(p0,p2,p3);
      }
    }
  }
  const details=new MeshBuilder();
  details.ellipsoid(-1.665,0.385,0.352,0.047,0.032,0.018,eye,12,8);
  details.ellipsoid(-1.665,0.385,-0.205,0.043,0.030,0.016,eye,12,8);
  details.ellipsoid(-2.075,0.153,0.255,0.038,0.020,0.012,hex("#302525"),9,6);
  details.ellipsoid(-2.075,0.153,0.035,0.034,0.018,0.012,hex("#302525"),9,6);
  mesh.append(details);
  return mesh;
}

function buildCampingCowWorms(timeSeconds:number,centerX:number,centerZ:number,centerGround:number,cowYaw:number) {
  const mesh=new MeshBuilder();
  const black=hex("#05080a"),deep=hex("#10171b"),wet=hex("#1b2a30"),glint=hex("#31545e");
  const paths:Array<{a:V3;b:V3;phase:number;speed:number;wave:number;radius:number;span:number;ground?:boolean}>=[
    {a:[-0.42,1.025,0.22],b:[0.94,1.015,0.18],phase:0.13,speed:0.42,wave:0.025,radius:0.027,span:0.47},
    {a:[-0.82,0.72,0.505],b:[0.34,0.77,0.525],phase:1.21,speed:0.31,wave:0.030,radius:0.028,span:0.43},
    {a:[0.16,0.82,-0.49],b:[1.10,0.70,-0.47],phase:2.05,speed:0.36,wave:0.026,radius:0.025,span:0.44},
    {a:[0.86,0.97,0.05],b:[1.27,0.70,0.26],phase:2.73,speed:0.29,wave:0.023,radius:0.026,span:0.38},
    {a:[-0.98,0.76,0.27],b:[-1.49,0.49,0.285],phase:0.82,speed:0.39,wave:0.030,radius:0.026,span:0.43},
    {a:[-1.43,0.47,0.32],b:[-1.98,0.205,0.255],phase:1.86,speed:0.34,wave:0.025,radius:0.024,span:0.40},
    {a:[-1.56,0.555,-0.04],b:[-1.94,0.34,-0.12],phase:2.64,speed:0.46,wave:0.022,radius:0.023,span:0.39},
    {a:[-0.72,0.40,0.57],b:[-0.63,0.12,0.835],phase:0.49,speed:0.32,wave:0.021,radius:0.025,span:0.40},
    {a:[-0.75,0.40,-0.55],b:[-1.17,0.12,-0.77],phase:1.52,speed:0.41,wave:0.020,radius:0.024,span:0.40},
    {a:[0.73,0.40,0.57],b:[0.75,0.12,0.83],phase:2.36,speed:0.35,wave:0.022,radius:0.026,span:0.42},
    {a:[0.76,0.39,-0.54],b:[0.56,0.105,-0.76],phase:3.04,speed:0.30,wave:0.021,radius:0.024,span:0.39},
    {a:[-0.28,0.33,0.52],b:[0.56,0.25,0.48],phase:0.97,speed:0.27,wave:0.018,radius:0.023,span:0.45},
    {a:[0.28,1.015,-0.11],b:[1.12,0.89,-0.18],phase:2.19,speed:0.33,wave:0.020,radius:0.025,span:0.43},
    {a:[1.10,0.55,0.10],b:[1.43,0.29,0.12],phase:1.08,speed:0.47,wave:0.021,radius:0.022,span:0.37},
    {a:[-0.42,0.69,-0.50],b:[-1.02,0.59,-0.43],phase:2.87,speed:0.38,wave:0.024,radius:0.025,span:0.42},
    {a:[0.45,0.23,-0.39],b:[0.94,0.18,-0.34],phase:0.34,speed:0.29,wave:0.019,radius:0.022,span:0.42},
    // Dos recorridos bajo el vientre: parte del cuerpo queda oculta y vuelve a emerger por los flancos.
    {a:[-0.72,0.145,0.02],b:[0.58,0.145,0.035],phase:1.47,speed:0.26,wave:0.022,radius:0.026,span:0.42},
    {a:[0.88,0.15,-0.06],b:[-0.38,0.15,-0.13],phase:2.71,speed:0.34,wave:0.019,radius:0.024,span:0.39},
    {a:[-2.12,0.02,0.46],b:[-2.62,0.02,0.76],phase:0.64,speed:0.31,wave:0.018,radius:0.025,span:0.42,ground:true},
    {a:[-2.04,0.02,-0.43],b:[-2.47,0.02,-0.79],phase:1.73,speed:0.36,wave:0.016,radius:0.023,span:0.43,ground:true},
    {a:[-1.18,0.02,0.91],b:[-0.48,0.02,1.06],phase:2.41,speed:0.28,wave:0.017,radius:0.025,span:0.44,ground:true},
    {a:[0.52,0.02,1.04],b:[1.28,0.02,0.98],phase:0.91,speed:0.33,wave:0.016,radius:0.026,span:0.45,ground:true},
    {a:[1.40,0.02,0.48],b:[1.69,0.02,-0.22],phase:2.92,speed:0.30,wave:0.018,radius:0.023,span:0.43,ground:true},
    {a:[1.30,0.02,-0.94],b:[0.62,0.02,-1.08],phase:1.35,speed:0.37,wave:0.015,radius:0.024,span:0.42,ground:true},
    {a:[-0.48,0.02,-1.06],b:[-1.20,0.02,-0.94],phase:2.16,speed:0.32,wave:0.017,radius:0.024,span:0.44,ground:true},
    {a:[-1.18,0.02,0.54],b:[-1.63,0.02,0.94],phase:3.37,speed:0.41,wave:0.016,radius:0.025,span:0.40,ground:true},
  ];
  const sections=9,aroundCount=6;
  for(let wormIndex=0;wormIndex<paths.length;wormIndex++){
    const path=paths[wormIndex]!;
    const center=0.5+0.285*Math.sin(timeSeconds*path.speed+path.phase);
    const points:V3[]=[];
    for(let step=0;step<=sections;step++){
      const along=step/sections,u=clamp(center+(along-0.5)*path.span,0.015,0.985);
      const wavePhase=timeSeconds*path.speed*2.8+path.phase+along*Math.PI*3.4;
      const wave=Math.sin(wavePhase)*path.wave;
      const x=mix(path.a[0],path.b[0],u)+Math.sin(wavePhase*0.73)*wave*0.52;
      const z=mix(path.a[2],path.b[2],u)+Math.cos(wavePhase*0.81)*wave;
      let y=mix(path.a[1],path.b[1],u)+Math.sin(wavePhase*0.91)*wave*0.46;
      if(path.ground){
        const rotatedX=x*Math.cos(cowYaw)+z*Math.sin(cowYaw);
        const rotatedZ=-x*Math.sin(cowYaw)+z*Math.cos(cowYaw);
        const terrain=campingGroundHeight(centerX+rotatedX,centerZ+rotatedZ)-centerGround;
        y=terrain+0.024+Math.sin(wavePhase*1.2)*0.006;
      }
      points.push([x,y,z]);
    }
    for(let step=0;step<sections;step++){
      const previous=points[Math.max(0,step-1)]!,next=points[Math.min(sections,step+1)]!;
      const tangent=norm(sub(next,previous));
      const reference:V3=Math.abs(tangent[1])>0.88?[0,0,1]:[0,1,0];
      const side=norm(cross(tangent,reference)),up=norm(cross(side,tangent));
      const pulse=1+0.13*Math.sin(timeSeconds*path.speed*3.1+path.phase+step*0.72);
      const taper0=Math.pow(Math.max(0.10,Math.sin((step/sections*0.82+0.09)*Math.PI)),0.42);
      const taper1=Math.pow(Math.max(0.10,Math.sin(((step+1)/sections*0.82+0.09)*Math.PI)),0.42);
      const radius0=path.radius*pulse*taper0;
      const radius1=path.radius*(1+0.13*Math.sin(timeSeconds*path.speed*3.1+path.phase+(step+1)*0.72))*taper1;
      const ring=(centerPoint:V3,radius:number,index:number):V3=>{
        const angle=index/aroundCount*Math.PI*2;
        return add(centerPoint,add(scale(side,Math.cos(angle)*radius),scale(up,Math.sin(angle)*radius)));
      };
      for(let around=0;around<aroundCount;around++){
        const nextAround=(around+1)%aroundCount;
        const pulseGlint=0.78+0.22*Math.sin(timeSeconds*1.7+path.phase+step*0.8);
        const color=around===0?[
          glint[0]*pulseGlint,glint[1]*pulseGlint,glint[2]*pulseGlint,
        ] as V3:around===1?wet:step%3===0?deep:black;
        // Orden invertido hacia el exterior: la linterna recibe normales y reflejos correctos.
        mesh.quad(
          ring(points[step]!,radius0,around),ring(points[step+1]!,radius1,around),
          ring(points[step+1]!,radius1,nextAround),ring(points[step]!,radius0,nextAround),color,
        );
      }
    }
  }
  return mesh;
}

function buildCampingAlienVapor() {
  const mesh=new MeshBuilder();
  const smokeA=hex("#626d73"),smokeB=hex("#839096"),smokeC=hex("#465158");
  mesh.ellipsoid(0,0,0,0.48,0.52,0.40,smokeC,12,8);
  mesh.ellipsoid(0.26,0.42,-0.06,0.55,0.66,0.46,smokeA,12,8);
  mesh.ellipsoid(-0.29,0.76,0.12,0.52,0.72,0.43,smokeB,12,8);
  mesh.ellipsoid(0.12,1.12,-0.13,0.43,0.69,0.40,smokeA,11,8);
  mesh.ellipsoid(-0.12,1.50,0.05,0.31,0.59,0.32,smokeC,10,7);
  return mesh;
}
function buildCampingGreyAlien(includeRelaxedArms = true) {
  const mesh = new MeshBuilder();
  const skin = hex("#aeb9bb");
  const skinLight = hex("#c7d0d0");
  const skinMid = hex("#91a0a4");
  const skinShadow = hex("#718187");
  const skinCool = hex("#9eafb3");
  const eyeBlack = hex("#020609");
  const eyeEdge = hex("#45565d");
  const eyeGlint = hex("#d4e3e5");
  const mouthColor = hex("#4d4d50");

  const tone = (color: V3, factor: number): V3 => [
    clamp(color[0] * factor, 0, 1),
    clamp(color[1] * factor, 0, 1),
    clamp(color[2] * factor, 0, 1),
  ];
  const emitVertex = (point: V3, normal: V3, color: V3) => {
    mesh.values.push(
      point[0], point[1], point[2],
      normal[0], normal[1], normal[2],
      color[0], color[1], color[2],
    );
  };
  const smoothQuad = (
    a: V3, b: V3, c: V3, d: V3,
    na: V3, nb: V3, nc: V3, nd: V3,
    color: V3,
  ) => {
    emitVertex(a, na, color); emitVertex(b, nb, color); emitVertex(c, nc, color);
    emitVertex(a, na, color); emitVertex(c, nc, color); emitVertex(d, nd, color);
  };

  // Superficie orgánica con normales interpoladas por vértice. Evita las facetas
  // duras de los primitivos del generador anterior sin añadir una librería externa.
  const addSurface = (
    rows: number,
    around: number,
    pointAt: (row: number, angle: number) => V3,
    colorAt: (row: number, angle: number) => V3,
  ) => {
    const points: V3[][] = Array.from({ length: rows }, (_, row) =>
      Array.from({ length: around }, (_, column) =>
        pointAt(row, column / around * Math.PI * 2),
      ),
    );
    const normals: V3[][] = points.map((ring, row) =>
      ring.map((point, column) => {
        const beforeRow = points[Math.max(0, row - 1)]![column]!;
        const afterRow = points[Math.min(rows - 1, row + 1)]![column]!;
        const beforeAround = points[row]![(column - 1 + around) % around]!;
        const afterAround = points[row]![(column + 1) % around]!;
        return norm(cross(sub(afterRow, beforeRow), sub(afterAround, beforeAround)));
      }),
    );
    for (let row = 0; row < rows - 1; row++) {
      for (let column = 0; column < around; column++) {
        const next = (column + 1) % around;
        smoothQuad(
          points[row]![column]!,
          points[row + 1]![column]!,
          points[row + 1]![next]!,
          points[row]![next]!,
          normals[row]![column]!,
          normals[row + 1]![column]!,
          normals[row + 1]![next]!,
          normals[row]![next]!,
          colorAt(row, column / around * Math.PI * 2),
        );
      }
    }
  };

  // Tubo de sección variable sobre una curva Catmull-Rom. Se emplea para brazos,
  // piernas, dedos y pliegues: cada pieza nace de una superficie afinada, no de cilindros.
  const addOrganicTube = (
    controlPoints: V3[],
    radii: number[],
    depthRatio: number,
    color: V3,
    around = 12,
    samplesPerSpan = 5,
  ) => {
    if (controlPoints.length < 2 || radii.length !== controlPoints.length) return;
    const sampleCount = (controlPoints.length - 1) * samplesPerSpan + 1;
    const centers: V3[] = [];
    const ringSide: V3[] = [];
    const ringUp: V3[] = [];
    const ringRadius: number[] = [];
    for (let sample = 0; sample < sampleCount; sample++) {
      const t = sample / (sampleCount - 1) * (controlPoints.length - 1);
      const segment = Math.min(controlPoints.length - 2, Math.floor(t));
      const local = t - segment;
      const p0 = controlPoints[Math.max(0, segment - 1)]!;
      const p1 = controlPoints[segment]!;
      const p2 = controlPoints[segment + 1]!;
      const p3 = controlPoints[Math.min(controlPoints.length - 1, segment + 2)]!;
      const catmull = (a: number, b: number, c: number, d: number) =>
        0.5 * ((2 * b) + (-a + c) * local +
          (2 * a - 5 * b + 4 * c - d) * local * local +
          (-a + 3 * b - 3 * c + d) * local * local * local);
      centers.push([
        catmull(p0[0], p1[0], p2[0], p3[0]),
        catmull(p0[1], p1[1], p2[1], p3[1]),
        catmull(p0[2], p1[2], p2[2], p3[2]),
      ]);
      ringRadius.push(mix(radii[segment]!, radii[segment + 1]!, local));
    }
    for (let sample = 0; sample < sampleCount; sample++) {
      const tangent = norm(sub(
        centers[Math.min(sampleCount - 1, sample + 1)]!,
        centers[Math.max(0, sample - 1)]!,
      ));
      const reference: V3 = Math.abs(tangent[1]) > 0.91 ? [0, 0, 1] : [0, 1, 0];
      const side = norm(cross(tangent, reference));
      const up = norm(cross(tangent, side));
      ringSide.push(side);
      ringUp.push(up);
    }
    const points: V3[][] = Array.from({ length: sampleCount }, (_, row) =>
      Array.from({ length: around }, (_, column) => {
        const angle = column / around * Math.PI * 2;
        return add(centers[row]!, add(
          scale(ringSide[row]!, Math.cos(angle) * ringRadius[row]!),
          scale(ringUp[row]!, Math.sin(angle) * ringRadius[row]! * depthRatio),
        ));
      }),
    );
    for (let row = 0; row < sampleCount - 1; row++) {
      for (let column = 0; column < around; column++) {
        const next = (column + 1) % around;
        const a = column / around * Math.PI * 2;
        const radial = (sample: number, angle: number) => norm(add(
          scale(ringSide[sample]!, Math.cos(angle)),
          scale(ringUp[sample]!, Math.sin(angle) * depthRatio),
        ));
        const na = radial(row, a);
        const nb = radial(row + 1, a);
        const nc = radial(row + 1, (column + 1) / around * Math.PI * 2);
        const nd = radial(row, (column + 1) / around * Math.PI * 2);
        const shade = 0.975 + 0.025 * Math.sin(a * 2 + row * 0.11);
        smoothQuad(
          points[row]![column]!, points[row + 1]![column]!,
          points[row + 1]![next]!, points[row]![next]!,
          na, nb, nc, nd, tone(color, shade),
        );
      }
    }
  };

  // Torso y cuello forman una sola superficie continua, con caja torácica estrecha,
  // cintura definida, pelvis pequeña y transición progresiva hacia la nuca.
  const torsoProfile: Array<[number, number, number, number]> = [
    [-0.70, 0.105, 0.105, 0.000],
    [-0.62, 0.176, 0.145, 0.000],
    [-0.49, 0.205, 0.154, 0.000],
    [-0.34, 0.178, 0.132, 0.000],
    [-0.17, 0.164, 0.128, 0.000],
    [0.02, 0.190, 0.145, 0.000],
    [0.20, 0.235, 0.164, 0.000],
    [0.34, 0.276, 0.155, 0.000],
    [0.43, 0.238, 0.130, 0.000],
    [0.53, 0.145, 0.105, 0.000],
    [0.73, 0.102, 0.094, 0.000],
    [0.86, 0.116, 0.102, 0.000],
  ];
  const torsoRows = 34;
  addSurface(
    torsoRows,
    36,
    (row, angle) => {
      const t = row / (torsoRows - 1) * (torsoProfile.length - 1);
      const index = Math.min(torsoProfile.length - 2, Math.floor(t));
      const blend = t - index;
      const [y0, rx0, rz0, z0] = torsoProfile[index]!;
      const [y1, rx1, rz1, z1] = torsoProfile[index + 1]!;
      const y = mix(y0, y1, blend);
      const rx = mix(rx0, rx1, blend);
      const rz = mix(rz0, rz1, blend);
      const frontRib = Math.max(0, Math.sin(angle));
      const organic = 1 + 0.018 * Math.sin(angle * 3 + y * 4) +
        0.012 * Math.cos(angle * 5 - y * 3);
      return [
        Math.cos(angle) * rx * organic,
        y,
        z0 + Math.sin(angle) * rz * organic + frontRib * 0.008,
      ];
    },
    (row, angle) => tone(
      row > 21 && row < 29 && Math.sin(angle) > 0.25 ? skinLight : skin,
      0.985 + 0.035 * Math.sin(angle + row * 0.05),
    ),
  );

  // Cráneo alto y ancho en la coronilla; el mentón se estrecha de forma orgánica.
  // La superficie tiene más resolución que el modelo anterior y normales suavizadas.
  const headCenterY = 1.245;
  const headRadiusX = 0.465;
  const headRadiusY = 0.690;
  const headRadiusZ = 0.425;
  const headRows = 30;
  addSurface(
    headRows,
    44,
    (row, angle) => {
      const latitude = -1.505 + row / (headRows - 1) * 3.01;
      const vertical = Math.sin(latitude);
      const radial = Math.cos(latitude);
      const crown = 1 + 0.21 * Math.max(0, vertical) - 0.12 * Math.max(0, -vertical);
      const cheek = 1 + 0.025 * Math.cos(latitude * 2.0);
      const x = headRadiusX * radial * crown * cheek * Math.cos(angle);
      const zDepth = headRadiusZ * radial * (1 + 0.12 * Math.max(0, vertical));
      const facialFlattening = 1 - 0.055 * Math.max(0, Math.sin(angle)) * Math.max(0, vertical);
      const surfaceRipple = 0.004 * Math.sin(angle * 7 + latitude * 5) * Math.cos(latitude * 2);
      const z = zDepth * Math.sin(angle) * facialFlattening + surfaceRipple;
      return [x, headCenterY + headRadiusY * vertical, z];
    },
    (row, angle) => tone(
      Math.sin(angle) > 0.45 ? skinLight : skin,
      0.985 + 0.028 * Math.sin(row * 0.12 + angle * 2),
    ),
  );

  // Tapas faciales almendradas y hundidas en sus cuencas. No son ojos esféricos:
  // cada ojo es una superficie de contorno puntiagudo, con párpado y reflejo propio.
  const almondContour = (
    cx: number, cy: number, rx: number, ry: number,
    baseZ: number, slant: number, count: number,
  ): V3[] => Array.from({ length: count }, (_, index) => {
    const angle = index / count * Math.PI * 2;
    const cosine = Math.cos(angle);
    const sine = Math.sin(angle);
    const x = rx * cosine;
    const pointedY = Math.sign(sine) * Math.pow(Math.abs(sine), 0.72);
    return [
      cx + x,
      cy + ry * pointedY + slant * cosine,
      baseZ + 0.022 * (1 - cosine * cosine) + 0.006 * sine,
    ];
  });
  const addAlmond = (
    cx: number, cy: number, rx: number, ry: number,
    baseZ: number, slant: number, color: V3,
  ) => {
    const count = 32;
    const contour = almondContour(cx, cy, rx, ry, baseZ, slant, count);
    const center: V3 = [cx, cy, baseZ + 0.031];
    for (let i = 0; i < count; i++) {
      mesh.triangle(center, contour[i]!, contour[(i + 1) % count]!, color);
    }
  };
  const addAlmondFrame = (cx: number, cy: number, slant: number) => {
    const outer = almondContour(cx, cy, 0.190, 0.244, 0.382, slant, 32);
    const inner = almondContour(cx, cy, 0.164, 0.211, 0.397, slant, 32);
    for (let i = 0; i < 32; i++) {
      const next = (i + 1) % 32;
      mesh.quad(outer[i]!, outer[next]!, inner[next]!, inner[i]!, skinShadow);
    }
    addAlmond(cx, cy, 0.164, 0.211, 0.399, slant, eyeBlack);
    // Reflejo fino y desplazado: da profundidad húmeda sin iluminar demasiado el ojo.
    const glintX = cx - 0.045;
    const glintY = cy + 0.102 + slant * 0.22;
    mesh.triangle(
      [glintX - 0.008, glintY - 0.027, 0.432],
      [glintX + 0.003, glintY + 0.026, 0.436],
      [glintX + 0.012, glintY - 0.022, 0.432],
      eyeGlint,
    );
    // Pliegue superior del párpado, casi del mismo tono de la piel.
    addOrganicTube(
      [
        [cx - 0.155, cy + 0.036 + slant, 0.402],
        [cx - 0.070, cy + 0.168 + slant * 0.45, 0.418],
        [cx + 0.035, cy + 0.180 - slant * 0.20, 0.418],
        [cx + 0.155, cy + 0.035 - slant, 0.402],
      ],
      [0.010, 0.014, 0.014, 0.008],
      0.50,
      skinLight,
      8,
      3,
    );
  };
  addAlmondFrame(-0.190, 1.285, 0.026);
  addAlmondFrame(0.190, 1.285, -0.026);

  // Nariz casi plana, con puente apenas insinuado y dos marcas nasales diminutas.
  mesh.triangle([-0.034, 1.075, 0.414], [0.000, 1.116, 0.438], [0.034, 1.075, 0.414], skinCool);
  mesh.triangle([-0.028, 1.048, 0.414], [0.000, 1.020, 0.426], [0.028, 1.048, 0.414], skinMid);
  mesh.triangle([-0.018, 1.043, 0.419], [-0.006, 1.036, 0.421], [-0.012, 1.031, 0.420], skinShadow);
  mesh.triangle([0.018, 1.043, 0.419], [0.006, 1.036, 0.421], [0.012, 1.031, 0.420], skinShadow);

  // Boca discreta: una línea fina, levemente curvada, sin labios humanos prominentes.
  addOrganicTube(
    [
      [-0.060, 0.915, 0.394],
      [-0.030, 0.907, 0.404],
      [0.000, 0.905, 0.407],
      [0.030, 0.907, 0.404],
      [0.060, 0.915, 0.394],
    ],
    [0.0045, 0.006, 0.006, 0.006, 0.0045],
    0.40,
    mouthColor,
    7,
    3,
  );

  // Brazos largos y finos, unidos visualmente a hombros estrechos.
  if(includeRelaxedArms) for (const side of [-1, 1]) {
    addOrganicTube(
      [
        [side * 0.245, 0.350, 0.000],
        [side * 0.365, 0.175, 0.015],
        [side * 0.465, -0.110, 0.010],
        [side * 0.555, -0.405, 0.025],
        [side * 0.615, -0.590, 0.040],
      ],
      [0.105, 0.085, 0.068, 0.048, 0.034],
      0.82,
      skin,
      14,
      6,
    );
    // Palma estrecha; el dorso continúa hacia una muñeca larga.
    addOrganicTube(
      [
        [side * 0.615, -0.570, 0.040],
        [side * 0.650, -0.665, 0.065],
        [side * 0.660, -0.745, 0.072],
      ],
      [0.040, 0.064, 0.050],
      0.62,
      skinCool,
      12,
      5,
    );
    // Cuatro dedos finos y alargados, con ligera curvatura y puntas afiladas.
    for (let finger = 0; finger < 4; finger++) {
      const spread = (finger - 1.5) * 0.036;
      const startX = side * (0.642 + finger * 0.010) + spread;
      addOrganicTube(
        [
          [startX, -0.700, 0.100],
          [startX + side * 0.016, -0.825, 0.115],
          [startX + side * 0.022, -0.930 - (finger === 1 || finger === 2 ? 0.025 : 0), 0.095],
        ],
        [0.019, 0.013, 0.006],
        0.82,
        skinLight,
        8,
        4,
      );
    }
    // Pulgar independiente, separado del abanico de dedos.
    addOrganicTube(
      [
        [side * 0.680, -0.685, 0.092],
        [side * 0.775, -0.755, 0.108],
        [side * 0.805, -0.850, 0.085],
      ],
      [0.024, 0.017, 0.008],
      0.82,
      skin,
      8,
      4,
    );
  }

  // Piernas largas, delgadas y ligeramente desfasadas, con rodillas y tobillos definidos.
  for (const side of [-1, 1]) {
    const offset = side > 0 ? 0.018 : -0.010;
    addOrganicTube(
      [
        [side * 0.112, -0.575, 0.000],
        [side * 0.145, -0.790, -0.008],
        [side * 0.158 + offset, -1.005, 0.012],
        [side * 0.166 + offset, -1.230, 0.018],
        [side * 0.174 + offset, -1.430, 0.018],
      ],
      [0.120, 0.105, 0.074, 0.054, 0.039],
      0.90,
      skin,
      14,
      6,
    );
    // Pie alargado con empeine y talón integrados en una forma afinada.
    addOrganicTube(
      [
        [side * 0.174 + offset, -1.405, 0.012],
        [side * 0.174 + offset, -1.515, 0.075],
        [side * 0.174 + offset, -1.565, 0.205],
        [side * 0.174 + offset, -1.565, 0.285],
      ],
      [0.045, 0.067, 0.062, 0.024],
      0.72,
      skinCool,
      12,
      5,
    );
    for (let toe = 0; toe < 3; toe++) {
      const toeX = side * 0.174 + offset + (toe - 1) * 0.032;
      addOrganicTube(
        [
          [toeX, -1.560, 0.210],
          [toeX + (toe - 1) * 0.010, -1.590, 0.285],
          [toeX + (toe - 1) * 0.012, -1.585, 0.342],
        ],
        [0.020, 0.014, 0.006],
        0.82,
        skin,
        7,
        4,
      );
    }
  }

  // Microvariaciones cromáticas muy discretas sobre el torso: aspecto de piel,
  // sin patrones repetidos ni material plástico brillante.
  const skinMarks: Array<{x:number;y:number;z:number;size:number;color:V3}> = [
    {x:-0.115,y:0.485,z:0.092,size:0.014,color:skinCool},
    {x:0.126,y:0.375,z:0.116,size:0.012,color:skinLight},
    {x:-0.142,y:0.105,z:0.116,size:0.013,color:skinMid},
    {x:0.105,y:-0.150,z:0.116,size:0.012,color:skinCool},
    {x:-0.090,y:-0.385,z:0.114,size:0.010,color:skinShadow},
    {x:0.095,y:-0.465,z:0.105,size:0.010,color:skinLight},
    {x:-0.290,y:0.170,z:0.056,size:0.010,color:skinCool},
    {x:0.470,y:-0.045,z:0.020,size:0.008,color:skinMid},
  ];
  for (const mark of skinMarks) {
    const s = mark.size;
    mesh.triangle(
      [mark.x - s, mark.y - s * 0.5, mark.z],
      [mark.x + s * 0.7, mark.y - s * 0.25, mark.z + s * 0.25],
      [mark.x, mark.y + s, mark.z + s * 0.12],
      mark.color,
    );
  }

  return mesh;
}


function buildCampingAwakeningBloodTrail(
  startX:number,
  startZ:number,
  endX:number,
  endZ:number,
  obstacles:CampingObstacle[],
  supportTree:{x:number;z:number;height:number}|null,
){
  const mesh=new MeshBuilder();
  const dx=endX-startX,dz=endZ-startZ;
  const length=Math.hypot(dx,dz);
  if(length<.35)return mesh;
  const direction=Math.atan2(dz,dx);
  const dirX=dx/length,dirZ=dz/length;
  const sideX=-dirZ,sideZ=dirX;
  const dark=hex("#4b171d"),middle=hex("#682027"),fresh=hex("#842b30");
  const canPlace=(x:number,z:number)=>{
    return !obstacles.some(obstacle=>{
      if(supportTree&&Math.hypot(obstacle.x-supportTree.x,obstacle.z-supportTree.z)<.08)return false;
      return Math.hypot(obstacle.x-x,obstacle.z-z)<obstacle.radius+.14;
    });
  };
  const stain=(cx:number,cz:number,longRadius:number,shortRadius:number,angle:number,color:V3,seed:number)=>{
    if(!canPlace(cx,cz))return;
    const count=7+(seed%3);
    const center:V3=[cx,campingGroundHeight(cx,cz)+.052,cz];
    for(let point=0;point<count;point++){
      const a=point/count*Math.PI*2;
      const wobble=1+Math.sin(point*2.13+seed*1.7)*.17+Math.cos(point*1.31+seed)*.09;
      const along=Math.cos(a)*longRadius*wobble;
      const lateral=Math.sin(a)*shortRadius*(.86+Math.sin(point*1.9+seed)*.12);
      const px=cx+Math.cos(angle)*along-Math.sin(angle)*lateral;
      const pz=cz+Math.sin(angle)*along+Math.cos(angle)*lateral;
      const nextA=(point+1)/count*Math.PI*2;
      const nextWobble=1+Math.sin((point+1)*2.13+seed*1.7)*.17+Math.cos((point+1)*1.31+seed)*.09;
      const nextAlong=Math.cos(nextA)*longRadius*nextWobble;
      const nextLateral=Math.sin(nextA)*shortRadius*(.86+Math.sin((point+1)*1.9+seed)*.12);
      const nx=cx+Math.cos(angle)*nextAlong-Math.sin(angle)*nextLateral;
      const nz=cz+Math.sin(angle)*nextAlong+Math.cos(angle)*nextLateral;
      const aPoint:V3=[px,campingGroundHeight(px,pz)+.044,pz];
      const bPoint:V3=[nx,campingGroundHeight(nx,nz)+.044,nz];
      mesh.triangle(center,bPoint,aPoint,color);
    }
  };
  for(let index=0;index<21;index++){
    const t=.035+(index/21)*.84+Math.sin(index*1.83)*.012;
    const side=Math.sin(index*2.41)*(.045+(index%4)*.025);
    const x=startX+dx*t+sideX*side;
    const z=startZ+dz*t+sideZ*side;
    const longRadius=.075+(index%5)*.022;
    const shortRadius=.038+(index%3)*.017;
    stain(x,z,longRadius,shortRadius,direction, index%4===0?fresh:middle,index+1);
    if(index%3===1){
      const offset=(index%2===0?1:-1)*(.16+(index%4)*.035);
      stain(x+sideX*offset,z+sideZ*offset,.052+(index%3)*.014,.035,
        direction+(index%2?-.25:.25),dark,index+23);
    }
  }
  stain(endX-dirX*.24,endZ-dirZ*.24,.30,.19,direction,fresh,41);
  stain(endX-dirX*.48,endZ-dirZ*.48,.19,.13,direction,middle,42);
  stain(startX+dirX*.12,startZ+dirZ*.12,.12,.075,direction,dark,43);
  return mesh;
}

function buildCampingForestDeadExplorer(){
  const m=new MeshBuilder();
  const jacket=hex("#414a47"),jacketLight=hex("#66706a"),jacketShadow=hex("#292f2f");
  const trousers=hex("#292f32"),trousersLight=hex("#3b4142");
  const skin=hex("#a49a87"),skinShadow=hex("#746f67"),hair=hex("#282725");
  const boots=hex("#211f1c"),sole=hex("#5a5044");
  const blood=hex("#812c2a"),bloodDark=hex("#54191f");
  m.ellipsoid(0,.91,-.045,.34,.48,.245,jacket,14,9);
  m.ellipsoid(-.035,.63,.018,.31,.23,.235,jacketShadow,12,8);
  m.ellipsoid(-.035,1.12,-.055,.345,.20,.245,jacketLight,13,8);
  m.beam([-.015,1.15,-.065],[-.135,1.37,-.075],.13,skinShadow);
  m.ellipsoid(-.205,1.47,-.015,.225,.245,.215,skin,14,9);
  m.ellipsoid(-.255,1.635,-.045,.229,.105,.22,hair,12,7);
  m.ellipsoid(-.405,1.49,.025,.045,.073,.055,skinShadow,8,5);
  m.ellipsoid(-.19,1.49,.172,.115,.052,.018,skinShadow,9,5);
  m.beam([-.30,1.49,.162],[-.355,1.475,.195],.025,skinShadow);
  m.beam([-.285,1.12,.025],[-.465,.81,.11],.145,jacket);
  m.ellipsoid(-.465,.81,.11,.105,.13,.105,jacketLight,9,6);
  m.beam([-.465,.79,.12],[-.39,.44,.28],.105,jacketShadow);
  m.ellipsoid(-.39,.39,.29,.085,.11,.09,skin,9,6);
  m.beam([.29,1.12,.018],[.49,.79,.18],.145,jacket);
  m.beam([.49,.79,.18],[.39,.49,.47],.10,jacketLight);
  m.ellipsoid(.39,.45,.49,.082,.09,.105,skin,9,6);
  m.ellipsoid(-.17,.43,.13,.19,.19,.22,trousers,10,7);
  m.ellipsoid(.17,.43,.16,.19,.19,.22,trousersLight,10,7);
  m.beam([-.17,.43,.18],[-.31,.29,.53],.17,trousers);
  m.beam([-.31,.29,.53],[-.34,.105,.81],.125,trousersLight);
  m.beam([.17,.43,.18],[.29,.30,.48],.17,trousers);
  m.beam([.29,.30,.48],[.34,.105,.74],.125,trousersLight);
  m.box([-.34,.105,.91],[.23,.16,.38],boots,sole);
  m.box([.34,.105,.84],[.23,.16,.38],boots,sole);
  m.box([-.34,.025,.91],[.235,.035,.38],sole);
  m.box([.34,.025,.84],[.235,.035,.38],sole);
  m.ellipsoid(.125,1.015,.218,.105,.13,.027,blood,9,6);
  m.ellipsoid(.175,.925,.226,.055,.075,.018,bloodDark,8,5);
  m.ellipsoid(-.385,.72,.205,.052,.092,.018,blood,8,5);
  m.ellipsoid(-.075,.925,.242,.09,.15,.018,bloodDark,9,5);
  m.ellipsoid(.13,1.10,.238,.075,.10,.02,blood,8,5);
  m.ellipsoid(.13,.038,.79,.40,.014,.25,bloodDark,12,6);
  m.ellipsoid(-.24,.036,1.01,.12,.011,.085,blood,8,5);
  m.ellipsoid(.42,.035,.63,.13,.011,.095,blood,8,5);
  m.ellipsoid(-.08,.034,.51,.08,.01,.07,bloodDark,8,5);
  m.ellipsoid(.36,.036,1.06,.042,.01,.038,blood,7,4);
  m.ellipsoid(-.43,.035,.81,.052,.01,.042,bloodDark,7,4);
  return m;
}
function buildCampingForestBinoculars(){
  const m=new MeshBuilder();
  const rubber=hex("#20292b"),rubberLight=hex("#465457"),metal=hex("#69767a");
  const glass=hex("#52717a"),glassEdge=hex("#9aa9a5"),strap=hex("#282a27");
  for(const side of [-1,1]){
    const x=side*.16;
    m.beam([x*.72,.035,-.12],[x,.075,.15],.105,rubber);
    m.ellipsoid(x,.075,.17,.105,.105,.085,rubberLight,10,7);
    m.ellipsoid(x,.075,.244,.078,.078,.018,glassEdge,10,6);
    m.ellipsoid(x,.075,.261,.057,.057,.012,glass,10,6);
    m.ellipsoid(x,-.005,-.14,.095,.085,.065,metal,9,6);
  }
  m.beam([-.12,.08,.045],[.12,.08,.045],.065,metal);
  m.beam([-.24,.015,-.17],[-.34,-.025,-.34],.024,strap);
  m.beam([-.34,-.025,-.34],[.29,-.02,-.36],.024,strap);
  m.beam([.29,-.02,-.36],[.24,.015,-.16],.024,strap);
  return m;
}
function buildCampingForestRadio(){
   const m=new MeshBuilder();
   const housing=hex("#344039"),housingLight=hex("#59665b"),dark=hex("#101715");
   const metal=hex("#849087"),screen=hex("#172925"),red=hex("#9a382b");
   m.box([0,.078,0],[.235,.156,.355],housing,housingLight);
   m.box([0,.159,-.067],[.145,.012,.092],screen,dark);
   m.box([0,.159,.092],[.158,.012,.105],dark,housingLight);
   for(let index=-2;index<=2;index++){const x=index*.024;m.beam([x,.168,.052],[x,.168,.128],.0065,metal);}
   m.ellipsoid(-.078,.168,-.145,.027,.018,.026,red,8,5);
   m.ellipsoid(.073,.169,-.145,.032,.018,.03,metal,8,5);
   m.box([-.108,.115,-.015],[.027,.07,.13],housingLight,dark);
   m.beam([.083,.119,-.145],[.155,.315,-.222],.013,metal);
   m.ellipsoid(.155,.315,-.222,.018,.018,.018,dark,7,5);
   m.beam([-.095,.13,.145],[-.155,.20,.17],.015,dark);
   return m;
}
function buildCampingFirstPersonBinoculars(){
  const m=new MeshBuilder();
  const rubber=hex("#20272a"),rubberEdge=hex("#465257"),metal=hex("#778287");
  const darkMetal=hex("#303b40"),glass=hex("#648a91"),glassGlow=hex("#a6c4c6");
  for(const side of [-1,1]){
    const x=side*.18;
    // Objetivos hacia -Z; oculares y soporte hacia el rostro (+Z).
    m.ellipsoid(x,0,-.075,.145,.145,.30,rubber,16,10);
    m.ellipsoid(x,0,-.285,.153,.153,.055,metal,16,9);
    m.ellipsoid(x,0,-.327,.128,.128,.025,darkMetal,16,9);
    m.ellipsoid(x,0,-.347,.104,.104,.016,glass,16,9);
    m.ellipsoid(x,0,-.356,.071,.071,.008,glassGlow,14,8);
    m.ellipsoid(x,0,.155,.123,.123,.135,rubberEdge,14,9);
    m.ellipsoid(x,0,.263,.108,.108,.055,rubber,14,9);
    m.ellipsoid(x,0,.302,.082,.082,.018,darkMetal,14,8);
    m.ellipsoid(x,0,-.12,.151,.151,.025,metal,14,8);
    m.ellipsoid(x,0,.045,.151,.151,.022,darkMetal,14,8);
    m.beam([x*1.48,-.105,-.04],[x*1.48,.105,-.04],.018,metal);
  }
  m.box([0,0,-.015],[.22,.13,.24],darkMetal,rubber);
  m.ellipsoid(0,0,.02,.135,.105,.16,metal,14,8);
  m.ellipsoid(0,0,.02,.078,.12,.105,rubberEdge,12,8);
  m.beam([-.18,.02,.13],[.18,.02,.13],.085,metal);
  m.beam([-.31,-.08,-.16],[-.39,-.15,-.34],.026,rubber);
  m.beam([.31,-.08,-.16],[.39,-.15,-.34],.026,rubber);
  return m;
}
function buildCampingTriangularUfo(){
  const m=new MeshBuilder();
  const hull=hex("#10171b"),upper=hex("#263238"),edge=hex("#718187"),dark=hex("#080e12");
  const nose:V3=[0,-.075,-1.72],left:V3=[-1.34,-.075,1.16],right:V3=[1.34,-.075,1.16];
  m.triangle(nose,left,right,hull);
  m.triangle([0,.035,-1.64],[1.24,.035,1.08],[-1.24,.035,1.08],upper);
  m.beam(nose,left,.055,edge);m.beam(nose,right,.055,edge);m.beam(left,right,.055,dark);
  m.ellipsoid(0,.075,-.18,.23,.085,.62,dark,14,8);
  m.ellipsoid(0,.103,-.18,.12,.026,.43,edge,12,7);
  return m;
}
function buildCampingTriangularUfoLights(){
  const m=new MeshBuilder();
  const white=hex("#f4ffff"),cyan=hex("#8beaff"),warm=hex("#ffe4a3");
  // Las lámparas sobresalen por la cara inferior para que se lean desde el bosque.
  m.ellipsoid(0,-.165,-1.72,.14,.11,.14,white,14,9);
  m.ellipsoid(-1.34,-.165,1.16,.14,.11,.14,warm,14,9);
  m.ellipsoid(1.34,-.165,1.16,.14,.11,.14,cyan,14,9);
  return m;
}
function buildCampingPortalRing(){
  const m=new MeshBuilder();
  // Un único borde blanco fino, ovalado verticalmente al escalarlo en el render.
  m.torusXY(0,0,0,1,.038,hex("#f4ffff"));
  return m;
}
function buildCampingPortalAperture(){
  const m=new MeshBuilder();
  // Superficie dimensional opaca: desde afuera no deja ver ningún objeto del otro lado.
  m.disc(0,0,-.075,.985,hex("#ffffff"),64);
  return m;
}
function buildCampingPortalGlow(){
  const m=new MeshBuilder();
  // Un halo blanco fino acompaña al único contorno ovalado, sin armazón ni piezas laterales.
  m.torusXY(0,0,0,1,.070,hex("#ffffff"));
  m.torusXY(0,0,.012,1.014,.014,hex("#f7ffff"));
  return m;
}
function buildAlienDimensionFloor(){const m=new MeshBuilder(),w=hex("#ffffff"),s=hex("#f7f9f9"),l=hex("#e5ebed");m.quad([-132,0,-132],[-132,0,132],[132,0,132],[132,0,-132],w);m.quad([-8,.006,-31],[-8,.006,-10],[8,.006,-10],[8,.006,-31],s);m.quad([-3.8,.009,-27.8],[-3.8,.009,-12.2],[3.8,.009,-12.2],[3.8,.009,-27.8],l);return m;}
function buildAlienSurgeryTable(){const m=new MeshBuilder(),s=hex("#dfe6e7"),t=hex("#f1f4f3"),me=hex("#89999e"),d=hex("#4b5b62"),p=hex("#c4d0d2");m.box([0,.96,-19.5],[1.92,.18,4.62],s,me);m.box([0,1.065,-19.5],[1.72,.055,4.36],t,p);m.box([0,.47,-19.5],[.55,.88,.68],me,d);m.box([0,.12,-19.5],[1.52,.16,1.04],d,me);m.box([0,1.17,-21.45],[.78,.18,.68],p,t);m.box([0,1.16,-17.55],[.94,.12,.42],s,me);for(const x of [-1,1]){m.box([x*.8,.78,-19.5],[.08,.20,3.70],me);m.sphere(x*.72,1.19,-19.82,.065,hex("#a9f2f5"),10,7);}return m;}
function buildAlienSurgeryPatient(){const m=new MeshBuilder(),g=hex("#aebbc0"),gl=hex("#d3dcde"),sk=hex("#b99585"),h=hex("#494b50"),d=hex("#333b40"),sh=hex("#59656b");m.ellipsoid(0,.02,-.05,.355,.235,.67,g,14,9);m.ellipsoid(0,.015,.55,.33,.19,.37,gl,12,8);m.ellipsoid(0,.055,-.91,.225,.215,.245,sk,14,9);m.ellipsoid(0,.175,-1.02,.225,.105,.15,h,12,7);m.ellipsoid(0,.19,-1.115,.17,.052,.05,d,10,6);for(const x of [-1,1]){m.beam([x*.28,.05,-.42],[x*.49,-.045,-.08],.115,g);m.beam([x*.49,-.045,-.08],[x*.51,-.02,.36],.085,sk);m.ellipsoid(x*.51,-.02,.42,.105,.055,.14,sk,9,6);m.beam([x*.14,-.01,.77],[x*.15,-.045,1.34],.145,g);m.ellipsoid(x*.15,-.045,1.48,.15,.10,.22,sh,10,7);}m.quad([-.32,.245,.12],[.32,.245,.12],[.30,.245,.88],[-.30,.245,.88],gl);return m;}
function buildAlienSurgeryGrey(){
  const m=new MeshBuilder();
  const skin=hex("#a0aaab"),light=hex("#c3cccc"),mid=hex("#879396");
  const shadow=hex("#687679");

  // Cuerpo deliberadamente estrecho: caja torácica pequeña, cintura casi inexistente
  // y pelvis mínima para una silueta alta y desproporcionada.
  m.ellipsoid(0,3.66,0,.265,.79,.185,mid,18,12);
  m.ellipsoid(0,3.02,-.008,.185,.52,.145,skin,16,10);
  m.ellipsoid(0,2.43,0,.17,.27,.135,mid,14,9);
  m.ellipsoid(0,4.18,0,.285,.19,.17,light,16,10);
  m.beam([0,3.98,.16],[0,2.72,.13],.018,shadow);

  // Cuello muy largo, fino y ligeramente adelantado respecto del torso.
  m.beam([0,4.22,0],[0.012,6.30,-.012],.095,mid);
  m.ellipsoid(.008,5.23,-.005,.085,.93,.088,skin,14,10);
  m.ellipsoid(.005,4.43,.012,.105,.19,.105,light,12,8);

  // Una única superficie craneal ovalada y continua: no se construye anatomía facial.
  // Sin ojos, cuencas, nariz, boca, cejas, orejas ni cavidades visibles.
  m.ellipsoid(0,6.68,.018,.305,.435,.245,light,24,18);

  // Piernas largas, delgadas y rectas; articulaciones pequeñas y pies estrechos.
  for(const side of [-1,1]){
    const hip:[number,number,number]=[side*.135,2.34,0];
    const knee:[number,number,number]=[side*.17,1.18,.018];
    const ankle:[number,number,number]=[side*.195,.15,.038];
    m.ellipsoid(hip[0],hip[1],hip[2],.086,.17,.105,mid,10,7);
    m.beam(hip,knee,.088,skin);
    m.ellipsoid(knee[0],knee[1],knee[2],.052,.085,.064,light,9,6);
    m.beam(knee,ankle,.060,mid);
    m.ellipsoid(ankle[0],ankle[1],ankle[2],.040,.095,.048,light,9,6);
    m.ellipsoid(side*.195,.065,.18,.078,.060,.225,skin,11,7);
    m.beam([side*.195,.065,.18],[side*.195,.055,.34],.026,shadow);
  }

  // Hombros estrechos y caídos; los brazos largos se conectan en esta altura.
  for(const side of [-1,1]){
    m.ellipsoid(side*.285,4.20,.006,.092,.14,.112,light,10,7);
    m.ellipsoid(side*.305,4.08,.008,.058,.18,.074,mid,9,6);
  }
  // Pocas variaciones de piel mate: evita vetas metálicas o marcas decorativas excesivas.
  m.ellipsoid(-.145,3.83,.176,.025,.12,.008,light,8,5);
  m.ellipsoid(.13,3.34,.145,.018,.16,.008,shadow,8,5);
  m.ellipsoid(-.045,4.82,.072,.014,.24,.008,light,8,5);
  m.ellipsoid(.032,5.53,.068,.012,.25,.007,shadow,8,5);
  return m;
}


type GreyLoftProfile={axis:number;rx:number;rz:number;cx?:number;cz?:number};
type GreyVertex={p:V3;n:V3;c:V3};
function greyCatmull(a:number,b:number,c:number,d:number,t:number){const t2=t*t,t3=t2*t;return .5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t2+(-a+3*b-3*c+d)*t3);}
function greyProfileSample(profiles:GreyLoftProfile[],t:number){
 const pos=clamp(t,0,1)*(profiles.length-1),i=Math.min(profiles.length-2,Math.floor(pos)),f=pos-i;
 const p0=profiles[Math.max(0,i-1)]!,p1=profiles[i]!,p2=profiles[i+1]!,p3=profiles[Math.min(profiles.length-1,i+2)]!;
 const v=(k:"axis"|"rx"|"rz"|"cx"|"cz")=>greyCatmull(p0[k]??0,p1[k]??0,p2[k]??0,p3[k]??0,f);
 return{axis:v("axis"),rx:Math.max(.002,v("rx")),rz:Math.max(.002,v("rz")),cx:v("cx"),cz:v("cz")};
}
function greyProfileAtAxis(profiles:GreyLoftProfile[],axis:number){
 let i=0;while(i<profiles.length-2&&axis>profiles[i+1]!.axis)i++;
 const a=profiles[i]!,b=profiles[i+1]!,f=clamp((axis-a.axis)/Math.max(.0001,b.axis-a.axis),0,1);
 const p0=profiles[Math.max(0,i-1)]!,p3=profiles[Math.min(profiles.length-1,i+2)]!;
 const v=(k:"rx"|"rz"|"cx"|"cz")=>greyCatmull(p0[k]??0,a[k]??0,b[k]??0,p3[k]??0,f);
 return{rx:Math.max(.002,v("rx")),rz:Math.max(.002,v("rz")),cx:v("cx"),cz:v("cz")};
}
function greySkinVertex(base:V3,p:V3,seed:number):V3{
 const broad=Math.sin(p[0]*7.7+p[1]*3.1+p[2]*5.9+seed)*.5;
 const fine=Math.sin(p[0]*31.7-p[1]*24.1+p[2]*28.3+seed*2.3)*.5;
 const mottling=Math.sin(p[0]*17.3+p[1]*43.1-p[2]*19.7+seed*4.1)*.5;
 const f=1+broad*.035+fine*.018+mottling*.012;
 return[clamp(base[0]*f,0,1),clamp(base[1]*(f+.003),0,1),clamp(base[2]*(f+.009)+.003,0,1)];
}
function greyPushVertex(m:MeshBuilder,v:GreyVertex){m.values.push(v.p[0],v.p[1],v.p[2],v.n[0],v.n[1],v.n[2],v.c[0],v.c[1],v.c[2]);}
function greyPushTriangle(m:MeshBuilder,a:GreyVertex,b:GreyVertex,c:GreyVertex){greyPushVertex(m,a);greyPushVertex(m,b);greyPushVertex(m,c);}
function greyPushQuad(m:MeshBuilder,a:GreyVertex,b:GreyVertex,c:GreyVertex,d:GreyVertex){greyPushTriangle(m,a,b,c);greyPushTriangle(m,a,c,d);}
function addGreyLoftY(m:MeshBuilder,profiles:GreyLoftProfile[],base:V3,rows=64,around=56,deform?:(p:V3,t:number,a:number)=>V3,seed=1){
 const point=(t:number,a:number):V3=>{const q=greyProfileSample(profiles,t),p:V3=[(q.cx??0)+q.rx*Math.cos(a),q.axis,(q.cz??0)+q.rz*Math.sin(a)];return deform?deform(p,t,a):p;};
 const vertex=(t:number,a:number):GreyVertex=>{const p=point(t,a),e=.0015,dy=sub(point(Math.min(1,t+e),a),point(Math.max(0,t-e),a)),da=sub(point(t,a+e),point(t,a-e));return{p,n:norm(cross(dy,da)),c:greySkinVertex(base,p,seed+t*2.1+a*.31)};};
 for(let y=0;y<rows;y++)for(let x=0;x<around;x++){const t0=y/rows,t1=(y+1)/rows,a0=x/around*Math.PI*2,a1=(x+1)/around*Math.PI*2;greyPushQuad(m,vertex(t0,a0),vertex(t1,a0),vertex(t1,a1),vertex(t0,a1));}
}
function addGreyLoftZ(m:MeshBuilder,profiles:GreyLoftProfile[],base:V3,rows=32,around=30,seed=2){
 const point=(t:number,a:number):V3=>{const q=greyProfileSample(profiles,t);return[(q.cx??0)+q.rx*Math.cos(a),(q.cz??0)+q.rz*Math.sin(a),q.axis];};
 const vertex=(t:number,a:number):GreyVertex=>{const p=point(t,a),e=.0015,dz=sub(point(Math.min(1,t+e),a),point(Math.max(0,t-e),a)),da=sub(point(t,a+e),point(t,a-e));return{p,n:norm(cross(dz,da)),c:greySkinVertex(base,p,seed+t*2.7+a*.23)};};
 for(let y=0;y<rows;y++)for(let x=0;x<around;x++){const t0=y/rows,t1=(y+1)/rows,a0=x/around*Math.PI*2,a1=(x+1)/around*Math.PI*2;greyPushQuad(m,vertex(t0,a0),vertex(t1,a0),vertex(t1,a1),vertex(t0,a1));}
}
function addGreyTubePath(m:MeshBuilder,points:V3[],radii:number[],base:V3,sides=12,seed=3){
 const sample=(t:number)=>{const u=clamp(t,0,1)*(points.length-1),i=Math.min(points.length-2,Math.floor(u)),f=u-i,p0=points[Math.max(0,i-1)]!,p1=points[i]!,p2=points[i+1]!,p3=points[Math.min(points.length-1,i+2)]!,r0=radii[Math.max(0,i-1)]!,r1=radii[i]!,r2=radii[i+1]!,r3=radii[Math.min(radii.length-1,i+2)]!;return{p:[0,1,2].map(k=>greyCatmull(p0[k]!,p1[k]!,p2[k]!,p3[k]!,f)) as V3,r:Math.max(.003,greyCatmull(r0,r1,r2,r3,f))};};
 const point=(t:number,a:number)=>{const q=sample(t),tangent=norm(sub(sample(Math.min(1,t+.002)).p,sample(Math.max(0,t-.002)).p)),ref:V3=Math.abs(tangent[1])>.86?[0,0,1]:[0,1,0],side=norm(cross(tangent,ref)),up=norm(cross(side,tangent)),c=Math.cos(a),s=Math.sin(a);return{p:add(q.p,add(scale(side,q.r*c),scale(up,q.r*s))),n:norm(add(scale(side,c),scale(up,s)))};};
 const rows=Math.max(22,(points.length-1)*12);
 for(let y=0;y<rows;y++)for(let x=0;x<sides;x++){const t0=y/rows,t1=(y+1)/rows,a0=x/sides*Math.PI*2,a1=(x+1)/sides*Math.PI*2,make=(t:number,a:number):GreyVertex=>{const q=point(t,a);return{p:q.p,n:q.n,c:greySkinVertex(base,q.p,seed+t*3+a)};};greyPushQuad(m,make(t0,a0),make(t1,a0),make(t1,a1),make(t0,a1));}
}
function greyHeadFrontZ(profiles:GreyLoftProfile[],x:number,y:number){const q=greyProfileAtAxis(profiles,y);return(q.cz??0)-q.rz*Math.sqrt(clamp(1-(x/Math.max(.05,q.rx))**2,.035,1));}
function addGreyFacePatch(m:MeshBuilder,cx:number,cy:number,w:number,h:number,base:V3,depth:number,frontZ:(x:number,y:number)=>number,seed=4){
 const rings=7,sides=42;
 const point=(r:number,a:number):GreyVertex=>{const c=Math.cos(a),s=Math.sin(a),x=cx+w*r*c,y=cy+h*r*s*(.78+.22*Math.abs(c)),z=frontZ(x,y)+depth-.010*(1-r*r),e=.002,dx=(frontZ(x+e,y)-frontZ(x-e,y))/(2*e),dy=(frontZ(x,y+e)-frontZ(x,y-e))/(2*e),shade=1+Math.sin(a*3+seed)*.018+r*.012;return{p:[x,y,z],n:norm([dx,dy,-1]),c:[clamp(base[0]*shade,0,1),clamp(base[1]*shade,0,1),clamp(base[2]*shade,0,1)]};};
 for(let r=0;r<rings;r++)for(let i=0;i<sides;i++){const r0=r/rings,r1=(r+1)/rings,a0=i/sides*Math.PI*2,a1=(i+1)/sides*Math.PI*2;greyPushQuad(m,point(r0,a0),point(r1,a0),point(r1,a1),point(r0,a1));}
}
function addGreyNail(m:MeshBuilder,x:number,y:number,z:number,w:number,length:number){
 const vertex=(r:number,a:number):GreyVertex=>{const c=Math.cos(a),s=Math.sin(a);return{p:[x+w*r*c,y+.003+.007*(1-r*r),z-length*r*s],n:norm([c*.24,1,s*.20]),c:[.34,.39,.41]};};
 for(let r=0;r<4;r++)for(let i=0;i<20;i++){const r0=r/4,r1=(r+1)/4,a0=i/20*Math.PI*2,a1=(i+1)/20*Math.PI*2;greyPushQuad(m,vertex(r0,a0),vertex(r1,a0),vertex(r1,a1),vertex(r0,a1));}
}

function buildSurgeryAlienBody(){
 const m=new MeshBuilder(),profiles:GreyLoftProfile[]=[
  {axis:.43,rx:.055,rz:.062},{axis:.54,rx:.12,rz:.105},{axis:.70,rx:.165,rz:.13},{axis:.91,rx:.17,rz:.135},
  {axis:1.12,rx:.145,rz:.12},{axis:1.35,rx:.17,rz:.135},{axis:1.59,rx:.22,rz:.16},{axis:1.82,rx:.285,rz:.185},
  {axis:2.02,rx:.335,rz:.19},{axis:2.15,rx:.265,rz:.15},{axis:2.29,rx:.125,rz:.102},{axis:2.47,rx:.073,rz:.068},{axis:2.57,rx:.065,rz:.061},
 ];
 const deform=(p:V3)=>{const front=clamp(-p[2]/.20,0,1),rib=Math.exp(-Math.pow((p[1]-1.67)/.32,2))*front,sternum=Math.exp(-Math.pow(p[0]/.055,2))*rib;p[2]-=.012*rib+.009*sternum;p[2]+=.004*Math.sin(p[1]*37+p[0]*8)*rib;return p;};
 addGreyLoftY(m,profiles,[.48,.55,.57],72,64,p=>deform(p),11);return m;
}
function buildSurgeryAlienHead(){
 const m=new MeshBuilder(),profiles:GreyLoftProfile[]=[
  {axis:-.565,rx:.018,rz:.028,cz:-.018},{axis:-.525,rx:.085,rz:.105,cz:-.025},{axis:-.445,rx:.165,rz:.18,cz:-.032},
  {axis:-.335,rx:.235,rz:.235,cz:-.026},{axis:-.18,rx:.302,rz:.285,cz:-.005},{axis:.015,rx:.355,rz:.326,cz:.012},
  {axis:.205,rx:.385,rz:.345,cz:.026},{axis:.385,rx:.355,rz:.316,cz:.036},{axis:.505,rx:.245,rz:.223,cz:.043},
  {axis:.56,rx:.095,rz:.094,cz:.044},{axis:.572,rx:.012,rz:.016,cz:.044},
 ];
 const deform=(p:V3)=>{const front=clamp(-Math.sin(Math.atan2(p[2],Math.max(.001,Math.abs(p[0]))))*.95,0,1);
  for(const side of [-1,1]){const dx=p[0]-side*.188,dy=p[1]-.065,eye=Math.exp(-Math.pow(dx/.118,2)-Math.pow(dy/.158,2))*Math.pow(front,5),radius=Math.sqrt(Math.pow(dx/.143,2)+Math.pow(dy/.185,2)),orbit=Math.exp(-Math.pow((radius-1.08)/.19,2))*Math.pow(front,5);p[2]+=.054*eye-.012*orbit;}
  const bridge=Math.exp(-Math.pow(p[0]/.046,2)-Math.pow((p[1]+.025)/.18,2))*Math.pow(front,4),tip=Math.exp(-Math.pow(p[0]/.064,2)-Math.pow((p[1]+.14)/.058,2))*Math.pow(front,4),cheek=Math.exp(-Math.pow((Math.abs(p[0])-.235)/.085,2)-Math.pow((p[1]+.115)/.095,2))*Math.pow(front,4);
  p[2]-=.025*bridge+.018*tip+.009*cheek;return p;
 };
 addGreyLoftY(m,profiles,[.70,.77,.79],88,72,p=>deform(p),17);
 const faceZ=(x:number,y:number)=>greyHeadFrontZ(profiles,x,y);
 for(const side of [-1,1]){
  addGreyFacePatch(m,side*.188,.065,.145,.183,[.15,.18,.20],.046,faceZ,side+9);
  addGreyFacePatch(m,side*.188,.065,.116,.151,[.008,.011,.015],.057,faceZ,side+15);
  addGreyFacePatch(m,side*.213,.135,.035,.010,[.20,.24,.26],.060,faceZ,side+21);
 }
 for(const side of [-1,1])addGreyFacePatch(m,side*.022,-.153,.012,.007,[.19,.22,.23],.017,faceZ,side+31);
 addGreyFacePatch(m,0,-.315,.094,.021,[.025,.018,.021],.020,faceZ,42);
 addGreyFacePatch(m,0,-.351,.064,.008,[.46,.52,.53],.014,faceZ,47);
 return m;
}
function buildSurgeryAlienLimb(){
 const m=new MeshBuilder(),profiles:GreyLoftProfile[]=[
  {axis:0,rx:.054,rz:.048},{axis:.07,rx:.079,rz:.067},{axis:.20,rx:.102,rz:.085},{axis:.39,rx:.091,rz:.077},
  {axis:.51,rx:.080,rz:.069},{axis:.68,rx:.074,rz:.063},{axis:.84,rx:.063,rz:.056},{axis:.94,rx:.047,rz:.043},{axis:.985,rx:.018,rz:.022},
 ];
 addGreyLoftY(m,profiles,[.57,.64,.66],44,36,undefined,23);return m;
}
function buildSurgeryAlienHand(){
 const m=new MeshBuilder(),palm:GreyLoftProfile[]=[
  {axis:.16,rx:.052,rz:.038,cz:0},{axis:.10,rx:.083,rz:.052,cz:0},{axis:.015,rx:.112,rz:.064,cz:0},
  {axis:-.075,rx:.121,rz:.058,cz:0},{axis:-.16,rx:.091,rz:.047,cz:0},{axis:-.205,rx:.060,rz:.035,cz:0},
 ];
 addGreyLoftZ(m,palm,[.57,.65,.67],38,36,29);
 const fingers=[{x:-.078,length:.285,spread:-.018,r:.027},{x:-.027,length:.365,spread:-.006,r:.029},{x:.029,length:.335,spread:.010,r:.027},{x:.081,length:.270,spread:.026,r:.024}];
 for(let i=0;i<fingers.length;i++){const f=fingers[i]!,z=-.145,pts:V3[]=[[f.x,.010,z],[f.x+f.spread*.20,.018,z-f.length*.30],[f.x+f.spread*.56,.016,z-f.length*.58],[f.x+f.spread*.88,.010,z-f.length*.82],[f.x+f.spread,0,z-f.length]],r=f.r;
  addGreyTubePath(m,pts,[r*.92,r*.86,r*.82,r*.60,r*.38],[.62,.70,.72],12,36+i);addGreyNail(m,pts[4]![0],pts[4]![1],pts[4]![2]-.009,.010,.024);
 }
 const thumb:V3[]=[[-.095,-.004,-.045],[-.145,.004,-.105],[-.202,.012,-.166],[-.231,.008,-.236],[-.226,.003,-.278]];
 addGreyTubePath(m,thumb,[.040,.037,.031,.023,.015],[.58,.66,.68],14,44);addGreyNail(m,thumb[4]![0],thumb[4]![1],thumb[4]![2]-.006,.010,.020);
 return m;
}
function buildSurgeryAlienFoot(){
 const m=new MeshBuilder(),profiles:GreyLoftProfile[]=[
  {axis:.12,rx:.035,rz:.028,cz:0},{axis:.055,rx:.060,rz:.040,cz:0},{axis:-.055,rx:.083,rz:.048,cz:0},
  {axis:-.18,rx:.079,rz:.043,cz:0},{axis:-.285,rx:.060,rz:.032,cz:0},{axis:-.335,rx:.022,rz:.016,cz:0},
 ];
 addGreyLoftZ(m,profiles,[.53,.60,.62],32,32,51);return m;
}

function surgeryActorPoint(o:V3,y:number,p:V3):V3{const c=Math.cos(y),q=Math.sin(y);return[o[0]+c*p[0]+q*p[2],o[1]+p[1],o[2]-q*p[0]+c*p[2]];}
function surgerySegmentModel(a:V3,b:V3,w:number):Float32Array{const d=sub(b,a),l=Math.max(.001,Math.hypot(d[0],d[1],d[2]));return multiply(translation(a[0],a[1],a[2]),multiply(rotationAlignY(d),scaling(w,l,w)));}
function surgeryMixPoint(a:V3,b:V3,t:number):V3{return[mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)];}

function buildCampingGreySurgeryArms(){
  const m=new MeshBuilder();
  const skin=hex("#a0aaab"),light=hex("#c3cccc"),shadow=hex("#687679");
  // Brazos muy largos y finos; los antebrazos y dedos llegan hasta el campo quirúrgico.
  for(const side of [-1,1]){
    const shoulder:[number,number,number]=[side*.30,4.20,.015];
    const elbow:[number,number,number]=[side*.36,3.08,.43];
    const wrist:[number,number,number]=[side*.29,1.62,1.27];
    const palm:[number,number,number]=[side*.27,1.40,1.53];
    m.beam(shoulder,elbow,.082,skin);
    m.ellipsoid(elbow[0],elbow[1],elbow[2],.052,.082,.060,light,9,6);
    m.beam(elbow,wrist,.057,skin);
    m.ellipsoid(wrist[0],wrist[1],wrist[2],.038,.075,.046,shadow,9,6);
    m.beam(wrist,palm,.043,light);
    m.ellipsoid(palm[0],palm[1],palm[2],.064,.075,.13,skin,10,7);
    for(let finger=0;finger<4;finger++){
      const spread=(finger-1.5)*.036;
      const x=side*.27+spread;
      const root:[number,number,number]=[x,1.38,1.62];
      const tip:[number,number,number]=[x+side*.014,1.17-(finger===1||finger===2?.035:0),2.02+(finger===1||finger===2?.07:0)];
      m.beam(root,tip,.021,light);
      m.ellipsoid(tip[0],tip[1],tip[2],.015,.021,.032,skin,7,5);
    }
    m.beam([side*.31,1.42,1.48],[side*.43,1.28,1.68],.026,shadow);
    m.beam([side*.43,1.28,1.68],[side*.45,1.16,1.80],.019,light);
  }
  return m;
}

function buildAlienSurgeryTool(){const m=new MeshBuilder(),s=hex("#71858c"),l=hex("#d8f5f7"),c=hex("#8deaff");m.beam([0,0,-.52],[0,0,.42],.055,s);m.beam([0,0,.36],[.13,-.035,.55],.035,l);m.beam([0,0,.36],[-.13,-.035,.55],.035,l);m.sphere(0,.02,-.56,.075,c,10,7);m.box([0,-.005,-.10],[.15,.12,.25],s,l);return m;}
function buildAlienSurgeryField(){const m=new MeshBuilder();m.torusXY(0,0,0,.23,.025,hex("#a4f6ff"));m.sphere(0,0,0,.105,hex("#edffff"),10,7);return m;}

function findStrongestAudioSlice(buffer:AudioBuffer,targetSeconds=3){
  const duration=Math.min(targetSeconds,buffer.duration);
  const blockSize=Math.max(1,Math.floor(buffer.sampleRate*.02));
  const blockCount=Math.ceil(buffer.length/blockSize);
  const energy=new Float64Array(blockCount),peak=new Float32Array(blockCount);
  const channelScale=1/Math.max(1,buffer.numberOfChannels);
  for(let channel=0;channel<buffer.numberOfChannels;channel++){
    const samples=buffer.getChannelData(channel);
    for(let i=0;i<samples.length;i++){
      const block=Math.floor(i/blockSize),sample=samples[i]??0;
      energy[block]=(energy[block]??0)+sample*sample*channelScale;
      peak[block]=Math.max(peak[block]??0,Math.abs(sample));
    }
  }
  const windowBlocks=Math.min(blockCount,Math.max(1,Math.floor(duration*buffer.sampleRate/blockSize)));
  let bestStart=0,bestPeakBlock=0,bestScore=-Infinity;
  for(let start=0;start<=blockCount-windowBlocks;start++){
    let sum=0,maxPeak=0,maxPeakBlock=start;
    for(let offset=0;offset<windowBlocks;offset++){
      const index=start+offset;sum+=energy[index]??0;
      const blockPeak=peak[index]??0;
      if(blockPeak>maxPeak){maxPeak=blockPeak;maxPeakBlock=index;}
    }
    const score=sum/windowBlocks+maxPeak*maxPeak*.015;
    if(score>bestScore){bestScore=score;bestStart=start;bestPeakBlock=maxPeakBlock;}
  }
  const start=bestStart*blockSize/buffer.sampleRate;
  return {start,duration:Math.min(duration,Math.max(0,buffer.duration-start)),peakOffset:Math.max(0,(bestPeakBlock-bestStart)*blockSize/buffer.sampleRate)};
}
function buildCampingAlienShipSparks() {
  const mesh=new MeshBuilder();
  const ice=hex("#c3e7ef"),amber=hex("#c18a4e");
  mesh.beam([4.78,1.22,2.50],[5.16,1.78,2.88],0.035,ice);
  mesh.beam([5.16,1.78,2.88],[5.46,2.10,3.18],0.025,ice);
  mesh.beam([5.46,2.10,3.18],[5.88,1.65,3.50],0.022,ice);
  mesh.beam([4.30,0.82,2.46],[4.62,1.08,2.12],0.028,amber);
  mesh.beam([4.62,1.08,2.12],[4.98,1.54,2.28],0.018,ice);
  mesh.beam([5.92,1.10,3.55],[6.22,1.36,3.88],0.021,amber);
  return mesh;
}
function buildCampingImpactAshGround(impactX:number,impactZ:number) {
  const mesh=new MeshBuilder();
  const random=randomSource(48291);
  const ashPalette=[hex("#252522"),hex("#393630"),hex("#51483e"),hex("#6b6257"),hex("#343a36")];
  for(let i=0;i<150;i++){
    const angle=random()*Math.PI*2;
    const distance=Math.sqrt(random())*19.5;
    const x=impactX+Math.cos(angle)*distance;
    const z=impactZ+Math.sin(angle)*distance;
    const y=campingGroundHeight(x,z)+0.045+random()*0.018;
    const size=0.10+random()*0.34;
    const leafAngle=random()*Math.PI*2;
    const dx=Math.cos(leafAngle),dz=Math.sin(leafAngle);
    const sideX=-dz*size*0.28,sideZ=dx*size*0.28;
    const root:V3=[x-dx*size*0.38,y,z-dz*size*0.38];
    const tip:V3=[x+dx*size,y+0.012,z+dz*size];
    const left:V3=[x+sideX,y+0.025,z+sideZ];
    const right:V3=[x-sideX,y+0.025,z-sideZ];
    const color=ashPalette[Math.floor(random()*ashPalette.length)]!;
    mesh.triangle(root,left,tip,color);
    mesh.triangle(root,tip,right,i%4===0?hex("#79634b"):color);
    if(i%3===0){
      const mote=0.025+random()*0.045;
      mesh.ellipsoid(x+Math.cos(angle+1.1)*0.28,y+0.008,z+Math.sin(angle+1.1)*0.28,mote,0.012,mote*0.72,ashPalette[(i+2)%ashPalette.length]!,5,3);
    }
  }
  return mesh;
}

function buildCampingAshFlake() {
  const mesh=new MeshBuilder();
  mesh.triangle([-0.12,0,-0.035],[0.015,0.035,0.055],[0.15,0,-0.02],hex("#8b877d"));
  mesh.triangle([-0.065,0.012,0.035],[0.035,0.055,-0.035],[0.12,0.005,0.045],hex("#c0aa88"));
  mesh.triangle([-0.035,0,0],[0.02,0.025,0.045],[0.075,0,-0.012],hex("#4c514d"));
  return mesh;
}


function buildCampingTreeShadows(
  trees: Array<{x:number;z:number;height:number}>,
  nightProgress: number,
) {
  const shadows = new MeshBuilder();
  const direction = norm([0.82,0,0.57]);
  const side = norm([-direction[2],0,direction[0]]);
  const bands = [
    {inner:0, outer:0.48, color:hex("#17231f")},
    {inner:0.48, outer:0.92, color:hex("#27332b")},
    {inner:0.92, outer:1.42, color:hex("#3b4438")},
  ];
  for (const tree of trees) {
    const length = clamp(tree.height * (0.72 + nightProgress * 1.72), 3.8, 30);
    const baseWidth = clamp(tree.height * 0.052, 0.24, 0.72);
    const point = (t:number, lateral:number):V3 => {
      const spread = baseWidth * (0.42 + t * 1.48) * lateral;
      const x = tree.x + direction[0] * length * t + side[0] * spread;
      const z = tree.z + direction[2] * length * t + side[2] * spread;
      return [x,campingGroundHeight(x,z)+0.052,z];
    };
    for (let segment=0;segment<5;segment++) {
      const t0=segment/5,t1=(segment+1)/5;
      for (const band of bands) {
        for (const sign of [-1,1]) {
          const a=point(t0,sign*band.inner);
          const b=point(t1,sign*band.inner);
          const c=point(t1,sign*band.outer);
          const d=point(t0,sign*band.outer);
          shadows.quad(a,b,c,d,band.color);
        }
      }
    }
  }
  return shadows;
}

function buildCampingApproach(obstacles: CampingObstacle[], shadowData: Array<{x:number;z:number;height:number}>, canopyMesh: MeshBuilder) {
  const mesh = new MeshBuilder();
  const random = randomSource(4087);
  const earth = hex("#5a5146");
  const earthLight = hex("#756653");
  const earthDark = hex("#403b35");
  const timber = hex("#624b37");
  const timberLight = hex("#8a6948");
  const timberShadow = hex("#392e25");
  // Mantiene las normales del suelo hacia arriba para una iluminación correcta.
  // Etiqueta cromática imperceptible: permite aplicar textura procedural solo a estas superficies,
  // sin sumar vértices, mallas, texturas GPU ni modificar alturas o colisiones.
  const groundQuad = (a: V3, b: V3, c: V3, d: V3, color: V3, textured = false) => {
    const materialColor: V3 = textured ? [color[0] + 1.0, color[1] + 0.18, color[2] + 0.32] : color;
    mesh.quad(a, d, c, b, materialColor);
  };


  const landscapeRandom = randomSource(59381);

  // Terreno natural amplio: ondulaciones suaves y una depresión que recibe el cauce del río.
  const terrainXSteps = 48;
  const terrainZSteps = 46;
  for (let zi = 0; zi < terrainZSteps; zi++) {
    const z0 = 35 - zi * 12.5;
    const z1 = z0 - 12.5;
    for (let xi = 0; xi < terrainXSteps; xi++) {
      const x0 = -270 + xi * 11.25;
      const x1 = x0 + 11.25;
      const a: V3 = [x0, campingGroundHeight(x0, z0), z0];
      const b: V3 = [x0, campingGroundHeight(x0, z1), z1];
      const c: V3 = [x1, campingGroundHeight(x1, z1), z1];
      const d: V3 = [x1, campingGroundHeight(x1, z0), z0];
      const centerX = (x0 + x1) * 0.5;
      const centerZ = (z0 + z1) * 0.5;
      const mountainHeight = campingMountainElevation(centerX, centerZ);
      const mountainSlope = Math.hypot(
        campingMountainElevation(centerX + 5.6, centerZ) - campingMountainElevation(centerX - 5.6, centerZ),
        campingMountainElevation(centerX, centerZ + 6.25) - campingMountainElevation(centerX, centerZ - 6.25),
      );
      const meadowPalette = ["#304337", "#374a38", "#3c4b39", "#344638"];
      const lowerSlopePalette = ["#3b5d3e", "#4c7048", "#58784c", "#68794d"];
      const upperSlopePalette = ["#294b39", "#355a3d", "#416346", "#4b6849"];
      const rockyPalette = ["#46534a", "#536052", "#5b6253", "#3f5548"];
      const palette = mountainHeight < 3
        ? meadowPalette
        : mountainSlope > 7.2
          ? rockyPalette
          : mountainHeight > 43
            ? upperSlopePalette
            : lowerSlopePalette;
      const shade = 0.91 + landscapeRandom() * 0.16;
      const base = hex(palette[Math.floor(landscapeRandom() * palette.length)]!);
      const terrainColor:V3=[base[0]*shade,base[1]*shade,base[2]*shade];
      if(Math.abs(centerZ-campingRiverCenter(centerX))<20){
        // El terreno cercano al cauce usa celdas más pequeñas para seguir sus curvas.
        // Así no quedan caras de pasto grandes por encima de la lámina de agua.
        const riverSubdivisionsX=3,riverSubdivisionsZ=4;
        for(let subZ=0;subZ<riverSubdivisionsZ;subZ++){
          const sz0=mix(z0,z1,subZ/riverSubdivisionsZ);
          const sz1=mix(z0,z1,(subZ+1)/riverSubdivisionsZ);
          for(let subX=0;subX<riverSubdivisionsX;subX++){
            const sx0=mix(x0,x1,subX/riverSubdivisionsX);
            const sx1=mix(x0,x1,(subX+1)/riverSubdivisionsX);
            const subA:V3=[sx0,campingGroundHeight(sx0,sz0),sz0];
            const subB:V3=[sx0,campingGroundHeight(sx0,sz1),sz1];
            const subC:V3=[sx1,campingGroundHeight(sx1,sz1),sz1];
            const subD:V3=[sx1,campingGroundHeight(sx1,sz0),sz0];
            groundQuad(subA,subB,subC,subD,terrainColor,true);
          }
        }
      }else{
        groundQuad(a,b,c,d,terrainColor,true);
      }
    }
  }

  // Las montañas ya están integradas en el terreno principal como una única malla continua.
  // Se conserva el avance del generador pseudoaleatorio anterior para mantener la distribución del bosque.
  for (let mountainCell = 0; mountainCell < 48 * 25; mountainCell++) landscapeRandom();

  // Bosque frondoso en agrupaciones irregulares. Se reservan el estacionamiento,
  // el camino, el puente, la ribera y una pequeña explanada firme para la carpa.
  const plantedTrees: CampingObstacle[] = [];
  const pendingMountainPines: Array<{x:number;z:number;height:number;seed:number}> = [];
  let nearForestCount = 0;
  const tryNearForestTree = (x: number, z: number, height: number, seed: number) => {
    if (x < -238 || x > 238 || z > 25 || z < -286) return;
    if (isCampingCrossLookoutTreeReserved(x,z,height)) return;
    if (z > -74 && Math.abs(x) < 20.5) return;
    if (Math.abs(z - campingRiverCenter(x)) < 13.8) return;
    if (isCampingAccessTrail(x, z, 4.2) || isCampingBridgeAccess(x, z, 10.5)) return;
    if (isCampingTentClearing(x, z, 11.5)) return;
    if (campingTerrainSlope(x, z) > 0.62) return;
    for (const tree of plantedTrees) {
      const dx = x - tree.x, dz = z - tree.z;
      if (dx * dx + dz * dz < 14.2) return;
    }
    const baseY = campingGroundHeight(x, z);
    plantedTrees.push({ x, z, radius: 1.25 });
    obstacles.push({ x, z, radius: 1.25 });
    shadowData.push({x,z,height});
    addCampingPine(mesh, canopyMesh, x, z, baseY - 0.035, height, seed);
    nearForestCount++;
  };

  // Grupos de pinos de tamaño variable, con pequeños claros entre conjuntos.
  for (let cluster = 0; cluster < 34 && nearForestCount < 285; cluster++) {
    const centerX = (landscapeRandom() * 2 - 1) * 170;
    const centerZ = 22 - landscapeRandom() * 278;
    const members = 6 + Math.floor(landscapeRandom() * 4);
    for (let member = 0; member < members && nearForestCount < 285; member++) {
      const offsetX = (landscapeRandom() + landscapeRandom() - 1) * 18;
      const offsetZ = (landscapeRandom() + landscapeRandom() - 1) * 19;
      const height = 5.2 + landscapeRandom() * 9.2;
      tryNearForestTree(
        centerX + offsetX,
        centerZ + offsetZ,
        height,
        Math.floor(landscapeRandom() * 1000),
      );
    }
  }
  // Pinos dispersos más allá de los grupos para dar continuidad visual al bosque.
  for (let attempt = 0; attempt < 520 && nearForestCount < 300; attempt++) {
    const x = (landscapeRandom() * 2 - 1) * 190;
    const z = 28 - landscapeRandom() * 282;
    tryNearForestTree(x, z, 4.8 + landscapeRandom() * 10.8, Math.floor(landscapeRandom() * 1000));
  }

  // Árboles sobre las laderas: la base usa la altura real del relieve y se descartan
  // las pendientes demasiado fuertes para evitar troncos suspendidos o enterrados.
  let mountainTrees = 0;
  for (let attempt = 0; attempt < 1900 && mountainTrees < 205; attempt++) {
    const x = (landscapeRandom() * 2 - 1) * 255;
    const z = -292 - landscapeRandom() * 226;
    const hill = campingMountainHeight(x, z);
    if (hill < 7.5 || campingTerrainSlope(x, z) > 0.68) continue;
    let crowded = false;
    for (const tree of plantedTrees) {
      const dx = x - tree.x, dz = z - tree.z;
      if (dx * dx + dz * dz < 15.5) { crowded = true; break; }
    }
    if (crowded) continue;
    if (isCampingCrossLookoutTreeReserved(x,z,14.0)) continue;
    const height = 4.4 + landscapeRandom() * 9.6;
    const seed = Math.floor(landscapeRandom() * 1000);
    plantedTrees.push({ x, z, radius: 1.3 });
    obstacles.push({ x, z, radius: 1.3 });
    shadowData.push({x,z,height});
    pendingMountainPines.push({x,z,height,seed});
    mountainTrees++;
  }

  // Refuerzo del bosque alto: pinos adicionales en las laderas superiores detrás del camping.
  // Se usa la altura real del relieve, pendiente limitada y la misma malla combinada del bosque.
  const upperMountainRandom = randomSource(731942);
  let upperMountainTreeCount = 0;
  const UPPER_MOUNTAIN_TREE_TARGET = 125;
  for (let attempt = 0; attempt < 3600 && upperMountainTreeCount < UPPER_MOUNTAIN_TREE_TARGET; attempt++) {
    const x = (upperMountainRandom() * 2 - 1) * 250;
    const z = -322 - upperMountainRandom() * 188;
    const hill = campingMountainHeight(x, z);
    if (hill < 16.5 || campingTerrainSlope(x, z) > 0.60) continue;
    if (isCampingCrossLookoutTreeReserved(x,z,13.5)) continue;
    let crowded = false;
    for (const tree of plantedTrees) {
      const dx = x - tree.x, dz = z - tree.z;
      if (dx * dx + dz * dz < 11.2) { crowded = true; break; }
    }
    if (crowded) continue;
    const height = 5.1 + upperMountainRandom() * 8.4;
    const seed = Math.floor(upperMountainRandom() * 100000);
    plantedTrees.push({ x, z, radius: 1.3 });
    obstacles.push({ x, z, radius: 1.3 });
    shadowData.push({ x, z, height });
    pendingMountainPines.push({x,z,height,seed});
    upperMountainTreeCount++;
  }

  // Bosque adicional SOLO en la margen opuesta de la pasarela.
  // Se reutilizan las mallas combinadas, los obstáculos existentes y el sistema actual de sombras.
  const farBankRandom = randomSource(93417);
  let farBankForestCount = 0;
  const tryFarBankTree = (x: number, z: number, height: number, seed: number) => {
    if (x < -230 || x > 230 || z < -278) return;
    if (isCampingCrossLookoutTreeReserved(x,z,height)) return;
    if (z > campingRiverCenter(x) - 30) return;
    if (Math.abs(z - campingRiverCenter(x)) < 13.8) return;
    if (isCampingAccessTrail(x, z, 4.2) || isCampingBridgeAccess(x, z, 10.5)) return;
    if (isCampingTentClearing(x, z, 11.5)) return;
    if (campingTerrainSlope(x, z) > 0.68) return;
    for (const tree of plantedTrees) {
      const dx = x - tree.x, dz = z - tree.z;
      if (dx * dx + dz * dz < 14.2) return;
    }
    const baseY = campingGroundHeight(x, z);
    plantedTrees.push({ x, z, radius: 1.25 });
    obstacles.push({ x, z, radius: 1.25 });
    shadowData.push({x,z,height});
    addCampingFarBankPine(mesh, canopyMesh, x, z, baseY - 0.035, height, seed);
    farBankForestCount++;
  };

  const FAR_BANK_FOREST_TARGET = 180;
  // Grupos irregulares concentrados en la zona que se descubre al salir del puente.
  for (let cluster = 0; cluster < 48 && farBankForestCount < FAR_BANK_FOREST_TARGET; cluster++) {
    const centerX = -42 + farBankRandom() * 225;
    const centerZ = campingRiverCenter(centerX) - (48 + farBankRandom() * 82);
    const members = 4 + Math.floor(farBankRandom() * 4);
    for (let member = 0; member < members && farBankForestCount < FAR_BANK_FOREST_TARGET; member++) {
      const offsetX = (farBankRandom() + farBankRandom() - 1) * 17;
      const offsetZ = (farBankRandom() + farBankRandom() - 1) * 17;
      const height = 7.1 + farBankRandom() * 6.8;
      tryFarBankTree(
        centerX + offsetX,
        centerZ + offsetZ,
        height,
        Math.floor(farBankRandom() * 100000),
      );
    }
  }
  // Completa los huecos con árboles de tamaños y distancias variables, sin formar filas.
  for (let attempt = 0; attempt < 2400 && farBankForestCount < FAR_BANK_FOREST_TARGET; attempt++) {
    const x = -62 + farBankRandom() * 250;
    const z = campingRiverCenter(x) - (34 + farBankRandom() * 118);
    const height = 6.8 + farBankRandom() * 7.2;
    tryFarBankTree(x, z, height, Math.floor(farBankRandom() * 100000));
  }

  // El río patagónico cruza el valle y se ensancha con curvas suaves.
  // Las bandas de color imitan profundidad, transparencia y reflejos sin una textura plana.
  const riverHalfWidth = (x: number) => 9.6 + Math.sin(x * 0.023) * 1.25;
  const riverBands = [-1, -0.62, -0.14, 0.38, 0.78, 1];
  const waterPalette = ["#12485a", "#0b3e50", "#0d5362", "#0b4557", "#155b68"];
  for (let x0 = -260; x0 < 260; x0 += 4.5) {
    const x1 = x0 + 4.5;
    const center0 = campingRiverCenter(x0);
    const center1 = campingRiverCenter(x1);
    const width0 = riverHalfWidth(x0);
    const width1 = riverHalfWidth(x1);
    for (let band = 0; band < riverBands.length - 1; band++) {
      const t0 = riverBands[band]!;
      const t1 = riverBands[band + 1]!;
      const wave0 = Math.sin(x0 * 0.09 + band * 1.7) * 0.025;
      const wave1 = Math.sin(x1 * 0.09 + band * 1.7) * 0.025;
      const a: V3 = [x0, -0.62 + wave0, center0 + width0 * t0];
      const b: V3 = [x1, -0.62 + wave1, center1 + width1 * t0];
      const c: V3 = [x1, -0.62 + wave1, center1 + width1 * t1];
      const d: V3 = [x0, -0.62 + wave0, center0 + width0 * t1];
      groundQuad(a, b, c, d, hex(waterPalette[Math.min(band, waterPalette.length - 1)]!));
    }
  }

  // Pequeñas lenguas de agua clara sobre las piedras de las orillas.
  for (let i = 0; i < 36; i++) {
    const x = -220 + landscapeRandom() * 440;
    const side = i % 2 === 0 ? -1 : 1;
    const z = campingRiverCenter(x) + side * (8.7 + landscapeRandom() * 2.1);
    const y = -0.53 + Math.sin(x * 0.11 + i) * 0.018;
    const length = 0.6 + landscapeRandom() * 1.8;
    mesh.triangle(
      [x - length, y, z - 0.08],
      [x + length, y + 0.008, z + 0.05],
      [x + length * 0.25, y + 0.01, z + 0.24],
      hex("#216c79"),
    );
  }

  // Vegetación ribereña: matorrales, helechos y piedras en las dos orillas.
  for (let i = 0; i < 42; i++) {
    const x = -210 + landscapeRandom() * 420;
    const side = i % 2 === 0 ? -1 : 1;
    const z = campingRiverCenter(x) + side * (12.5 + landscapeRandom() * 6.5);
    if (isCampingTentClearing(x, z, 9.0) || isCampingAccessTrail(x, z, 4.0) || isCampingBridgeAccess(x, z)) continue;
    const y = campingTerrainHeight(x, z);
    const radius = 0.85 + landscapeRandom() * 1.0;
    obstacles.push({x,z,radius:radius+0.25});
    const shrubColor = i % 3 === 0 ? hex("#385941") : i % 3 === 1 ? hex("#496545") : hex("#2b493a");
    canopyMesh.ellipsoid(x, y + 0.48, z, radius, 0.62 + landscapeRandom() * 0.35, radius * 0.82, shrubColor, 7, 4);
    if (i % 2 === 0) {
      for (let frond = 0; frond < 5; frond++) {
        const angle = frond / 5 * Math.PI * 2;
        const tip: V3 = [x + Math.cos(angle) * 1.05, y + 0.62 + landscapeRandom() * 0.22, z + Math.sin(angle) * 1.05];
        canopyMesh.beam([x, y + 0.12, z], tip, 0.075, hex(frond % 2 ? "#56794c" : "#426b45"));
      }
    }
  }

  for (let i = 0; i < 68; i++) {
    const x = -225 + landscapeRandom() * 450;
    const side = i % 2 === 0 ? -1 : 1;
    const z = campingRiverCenter(x) + side * (9.2 + landscapeRandom() * 5.7);
    if (isCampingTentClearing(x, z, 8.5) || isCampingAccessTrail(x, z, 3.8) || isCampingBridgeAccess(x, z)) continue;
    const y = campingTerrainHeight(x, z);
    const radius = 0.28 + landscapeRandom() * 0.72;
    obstacles.push({x,z,radius:radius+0.42});
    mesh.ellipsoid(x, y + radius * 0.36, z, radius, radius * 0.58, radius * 0.7,
      i % 3 === 0 ? hex("#77776c") : i % 3 === 1 ? hex("#626a65") : hex("#4b5c59"), 7, 4);
  }

  // Pasarela colgante verde de estructura 3D, tablones, barandas, tensores y cables curvos.
  const bridgeX = CAMPING_BRIDGE_X;
  const bridgeCenterZ = campingRiverCenter(bridgeX);
  const bridgeNearZ = bridgeCenterZ + 18;
  const bridgeFarZ = bridgeCenterZ - 18;
  const bridgeDeckY = CAMPING_BRIDGE_DECK_CENTER_Y;
  const bridgeGreen = hex("#28664f");
  const bridgeHighlight = hex("#438365");
  const bridgeCable = hex("#1c463b");
  const bridgeWood = hex("#776248");
  for (let i = 0; i <= 43; i++) {
    const t = i / 43;
    const z = mix(bridgeNearZ, bridgeFarZ, t);
    mesh.box([bridgeX, bridgeDeckY, z], [2.8, 0.16, 0.78],
      i % 4 === 0 ? hex("#8a755a") : bridgeWood,
      hex("#4e5746"));
  }
  for (const side of [-1, 1]) {
    const x = bridgeX + side * 1.48;
    mesh.beam([x, bridgeDeckY - 0.12, bridgeNearZ], [x, bridgeDeckY - 0.12, bridgeFarZ], 0.2, bridgeCable);
    mesh.beam([x, 1.25, bridgeNearZ], [x, 1.25, bridgeFarZ], 0.16, bridgeGreen);
    mesh.beam([x, 0.56, bridgeNearZ], [x, 0.56, bridgeFarZ], 0.1, bridgeHighlight);
    for (let post = 0; post <= 12; post++) {
      const t = post / 12;
      const z = mix(bridgeNearZ, bridgeFarZ, t);
      mesh.beam([x, bridgeDeckY + 0.04, z], [x, 1.3, z], 0.095, bridgeGreen);
    }
    // Curva de los cables superiores segmentada para que no parezcan barras rectas.
    let previous: V3 = [x, 1.32, bridgeNearZ];
    for (let segment = 1; segment <= 12; segment++) {
      const t = segment / 12;
      const z = mix(bridgeNearZ, bridgeFarZ, t);
      const y = 1.32 + Math.sin(t * Math.PI) * 0.62;
      const next: V3 = [x, y, z];
      mesh.beam(previous, next, 0.07, bridgeCable);
      previous = next;
    }
  }
  // Accesos de tablones y anclajes sobre ambas márgenes.
  for (let i = 1; i <= 5; i++) {
    const nearZ = bridgeNearZ + i * 1.45;
    const farZ = bridgeFarZ - i * 1.45;
    mesh.box([bridgeX, bridgeDeckY - 0.03, nearZ], [2.8, 0.12, 1.3], bridgeWood);
    mesh.box([bridgeX, bridgeDeckY - 0.03, farZ], [2.8, 0.12, 1.3], bridgeWood);
  }
  for (const side of [-1, 1]) {
    mesh.box([bridgeX + side * 1.8, 0.48, bridgeNearZ], [0.28, 1.15, 0.42], bridgeGreen);
    mesh.box([bridgeX + side * 1.8, 0.48, bridgeFarZ], [0.28, 1.15, 0.42], bridgeGreen);
  }


  // Pinos de borde para que la tranquera ya se perciba dentro de un bosque; la densidad completa queda para la etapa 2.
  const campingTrees: Array<[number, number, number]> = [
    [-13, -6, 9.2], [13, -5, 8.4],
    [-14, -28, 10.1], [14, -30, 9.1],
    [-14, -47, 10.2], [14, -48, 10.6],
    [-23, -36, 8.7], [23, -39, 8.9],
    [-24, -65, 10.8], [24, -67, 10.1],
  ];
  for (let i = 0; i < campingTrees.length; i++) {
    const [x, z, height] = campingTrees[i]!;
    obstacles.push({x,z,radius:1.15});
    shadowData.push({x,z,height});
    const base = -0.17;
    const bark = i % 2 === 0 ? hex("#45392f") : hex("#514034");
    mesh.box([x, base + height * 0.13, z], [height * 0.075, height * 0.27, height * 0.075], bark);
    for (let layer = 0; layer < 3; layer++) {
      const fraction = layer / 3;
      const baseY = base + height * (0.22 + fraction * 0.58);
      const layerHeight = height * (0.48 - fraction * 0.12);
      const radius = height * (0.31 - fraction * 0.07);
      const palette = ["#1b302c", "#263a32", "#304239"];
      const color = hex(palette[(i + layer) % palette.length]!);
      const highlight = hex(layer === 0 ? "#405244" : "#435747");
      canopyMesh.cone(x, baseY, z, radius, layerHeight, 5 + (layer % 2), color, highlight);
    }
  }


  // La malla de terreno ampliada reemplaza las antiguas plataformas rectangulares de césped.

  // Camino de ripio con bordes irregulares, una curva muy suave y una zona de estacionamiento.
  for (let z = 12; z > -86; z -= 2.5) {
    const nextZ = z - 2.5;
    const center0 = campingPathCenter(z);
    const center1 = campingPathCenter(nextZ);
    const widening0 = smooth(27, 45, -z) * 1.8;
    const widening1 = smooth(27, 45, -nextZ) * 1.8;
    const half0 = 4.25 + widening0;
    const half1 = 4.25 + widening1;
    const surface = Math.floor((z + 68) / 2.5) % 4 === 0 ? earthLight : earth;
    const left0 = campingGroundHeight(center0 - half0, z) + 0.018;
    const left1 = campingGroundHeight(center1 - half1, nextZ) + 0.018;
    const right0 = campingGroundHeight(center0 + half0, z) + 0.018;
    const right1 = campingGroundHeight(center1 + half1, nextZ) + 0.018;
    groundQuad(
      [center0 - half0, left0, z],
      [center1 - half1, left1, nextZ],
      [center1 + half1, right1, nextZ],
      [center0 + half0, right0, z],
      surface,
      true,
    );
    groundQuad(
      [center0 - half0 - 0.38, left0 - 0.025, z],
      [center1 - half1 - 0.38, left1 - 0.025, nextZ],
      [center1 - half1, left1 - 0.025, nextZ],
      [center0 - half0, left0 - 0.025, z],
      earthDark,
      true,
    );
    groundQuad(
      [center0 + half0, right0 - 0.025, z],
      [center1 + half1, right1 - 0.025, nextZ],
      [center1 + half1 + 0.38, right1 - 0.025, nextZ],
      [center0 + half0 + 0.38, right0 - 0.025, z],
      earthDark,
      true,
    );
  }

  // Huellas suaves y piedras pequeñas, sin obstáculos en la huella de las ruedas.
  for (let i = 0; i < 42; i++) {
    const z = 9 - random() * 72;
    const side = i % 2 === 0 ? -1 : 1;
    const x = campingPathCenter(z) + side * (5.05 + random() * 5.4);
    const radius = 0.09 + random() * 0.17;
    obstacles.push({x,z,radius:radius+0.34});
    mesh.cone(x, -0.015, z, radius, 0.08 + random() * 0.09, 5,
      i % 3 === 0 ? hex("#777064") : hex("#49483f"));
  }
  for (let i = 0; i < 18; i++) {
    const z = -8 - random() * 57;
    const side = i % 2 === 0 ? -1 : 1;
    const x = campingPathCenter(z) + side * (7.2 + random() * 3.2);
    obstacles.push({x,z,radius:0.95});
    mesh.cone(x, -0.02, z, 0.24 + random() * 0.24, 0.28 + random() * 0.3, 5,
      i % 3 === 0 ? hex("#40513b") : hex("#354638"));
  }

  // Tranquera rústica abierta hacia los laterales para dejar un paso amplio y creíble.
  const gateZ = -18;
  const gateCenter = campingPathCenter(gateZ);
  for (const side of [-1, 1]) {
    const postX = gateCenter + side * 5.35;
    mesh.box([postX, 1.83, gateZ], [0.48, 3.66, 0.48], timber, timberShadow);
    mesh.box([postX, 3.72, gateZ], [0.68, 0.22, 0.68], timberLight);
    mesh.box([postX, 0.16, gateZ], [0.86, 0.32, 0.82], earthDark);
    const tipX = gateCenter + side * 9.15;
    const tipZ = gateZ + 4.05;
    const hinge: V3 = [postX, 0, gateZ];
    const tip: V3 = [tipX, 0, tipZ];
    mesh.beam([hinge[0], 0.56, hinge[2]], [tip[0], 0.56, tip[2]], 0.24, timber);
    mesh.beam([hinge[0], 1.42, hinge[2]], [tip[0], 1.42, tip[2]], 0.24, timberLight);
    mesh.beam([hinge[0], 0.56, hinge[2]], [hinge[0], 1.48, hinge[2]], 0.25, timberShadow);
    mesh.beam([tip[0], 0.56, tip[2]], [tip[0], 1.48, tip[2]], 0.25, timberShadow);
    mesh.beam([hinge[0], 1.42, hinge[2]], [tip[0], 0.56, tip[2]], 0.15, timberLight);
    mesh.beam([hinge[0], 0.56, hinge[2]], [tip[0], 1.42, tip[2]], 0.13, timber);
    for (let rail = 1; rail <= 2; rail++) {
      const t = rail / 3;
      const x = mix(postX, tipX, t);
      const z = mix(gateZ, tipZ, t);
      mesh.beam([x, 0.5, z], [x, 1.49, z], 0.18, timber);
    }
    // Bisagras y herrajes oscuros visibles sobre el poste.
    mesh.box([postX - side * 0.28, 1.18, gateZ], [0.11, 0.2, 0.62], hex("#292b28"));
    mesh.box([postX - side * 0.28, 0.63, gateZ], [0.11, 0.2, 0.62], hex("#292b28"));
  }

  // La explanada se ensancha después de la tranquera para que el auto pueda detenerse sin quedar sobre el camino.
  groundQuad([-9.5, 0.012, -35], [-9.5, 0.012, -59], [9.5, 0.012, -59], [9.5, 0.012, -35], hex("#625746"), true);
  groundQuad([-8.2, 0.025, -38], [-8.2, 0.025, -56], [8.2, 0.025, -56], [8.2, 0.025, -38], hex("#6d5d4a"), true);

  // Cerro Piltriquitrón: macizo low-poly distante, detrás del estacionamiento y del valle.
  // Se integra en la malla estática del camping: no crea colisiones ni agrega objetos por cuadro.
  const piltriProfile: Array<[number, number, number]> = [
    [-258, 48, -394], [-238, 72, -399], [-218, 66, -398],
    [-198, 91, -405], [-180, 80, -402], [-160, 110, -410],
    [-142, 102, -407], [-122, 142, -420], [-104, 132, -416],
    [-86, 108, -410], [-66, 117, -419], [-46, 104, -414],
    [-22, 136, -424], [0, 120, -419], [24, 108, -413],
    [48, 126, -422], [71, 114, -417], [94, 96, -409],
    [116, 105, -414], [138, 132, -424], [158, 113, -418],
    [180, 99, -410], [202, 86, -404], [224, 70, -398],
    [247, 50, -393],
  ];
  const piltriFront: V3[] = [];
  const piltriLower: V3[] = [];
  const piltriShoulder: V3[] = [];
  const piltriRidge: V3[] = [];
  const piltriRearShoulder: V3[] = [];
  const piltriRear: V3[] = [];
  const interpolatePiltri = (a: V3, b: V3, t: number): V3 => [
    mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t),
  ];
  for (const [x, summitY, summitZ] of piltriProfile) {
    const frontX = x * 1.12;
    piltriFront.push([frontX, campingGroundHeight(frontX, -292) + 0.55, -292]);

    const lowerX = x * 1.055;
    const lowerZ = mix(-292, summitZ, 0.46);
    piltriLower.push([
      lowerX,
      campingGroundHeight(lowerX, lowerZ) + 10 + summitY * 0.075,
      lowerZ,
    ]);

    const shoulderX = x * 0.97;
    const shoulderZ = mix(-292, summitZ, 0.79);
    piltriShoulder.push([
      shoulderX,
      Math.max(campingGroundHeight(shoulderX, shoulderZ) + 22 + summitY * 0.12, summitY * 0.69),
      shoulderZ,
    ]);

    piltriRidge.push([x, Math.max(summitY, campingGroundHeight(x, summitZ) + 18), summitZ]);

    const rearX = x * 0.99;
    const rearZ = mix(summitZ, -510, 0.56);
    piltriRearShoulder.push([
      rearX,
      campingGroundHeight(rearX, rearZ) + 12 + summitY * 0.075,
      rearZ,
    ]);

    const backX = x * 1.10;
    piltriRear.push([backX, campingGroundHeight(backX, -510) + 0.45, -510]);
  }

  const piltriGreen = [
    hex("#465c43"), hex("#596a49"), hex("#68764f"), hex("#3d5144"),
    hex("#77805a"), hex("#526348"),
  ];
  const piltriTransition = [
    hex("#48584e"), hex("#5c6758"), hex("#747565"), hex("#3e514d"),
    hex("#687466"), hex("#52615b"),
  ];
  const piltriRock = [
    hex("#3f4e60"), hex("#526273"), hex("#667786"), hex("#788893"),
    hex("#46586a"), hex("#87969d"), hex("#5b6b79"),
  ];
  const piltriShadow = [
    hex("#293744"), hex("#354554"), hex("#465564"), hex("#53616d"),
  ];

  const addPiltriFrontBand = (near: V3[], far: V3[], palette: V3[], phase: number) => {
    for (let i = 0; i < piltriProfile.length - 1; i++) {
      const colorA = palette[(i * 2 + phase) % palette.length]!;
      const colorB = palette[(i * 3 + phase + 2) % palette.length]!;
      mesh.triangle(near[i]!, near[i + 1]!, far[i + 1]!, colorA);
      mesh.triangle(near[i]!, far[i + 1]!, far[i]!, colorB);
    }
  };
  const addPiltriBackBand = (near: V3[], far: V3[], palette: V3[], phase: number) => {
    for (let i = 0; i < piltriProfile.length - 1; i++) {
      const colorA = palette[(i * 2 + phase) % palette.length]!;
      const colorB = palette[(i * 3 + phase + 1) % palette.length]!;
      mesh.triangle(near[i]!, far[i]!, far[i + 1]!, colorA);
      mesh.triangle(near[i]!, far[i + 1]!, near[i + 1]!, colorB);
    }
  };

  addPiltriFrontBand(piltriFront, piltriLower, piltriGreen, 1);
  addPiltriFrontBand(piltriLower, piltriShoulder, piltriTransition, 2);
  addPiltriFrontBand(piltriShoulder, piltriRidge, piltriRock, 0);
  addPiltriBackBand(piltriRidge, piltriRearShoulder, piltriShadow, 1);
  addPiltriBackBand(piltriRearShoulder, piltriRear, piltriShadow, 2);

  // Planos claros y oscuros sobre las caras altas para remarcar los filos quebrados de la cumbre.
  for (let i = 2; i < piltriProfile.length - 2; i += 3) {
    const leftFace = interpolatePiltri(piltriShoulder[i]!, piltriRidge[i]!, 0.58);
    const rightFace = interpolatePiltri(piltriShoulder[i + 1]!, piltriRidge[i + 1]!, 0.36);
    const crestFace = interpolatePiltri(piltriRidge[i]!, piltriRidge[i + 1]!, 0.42);
    mesh.triangle(leftFace, crestFace, rightFace, hex(i % 2 === 0 ? "#a0adb3" : "#8797a2"));
  }

  // Altura interpolada sobre los triángulos reales del frente de la montaña.
  // La altura analítica del terreno queda por debajo de esta malla y enterraba la cruz.
  const campingPiltriSurfaceHeight = (x:number,z:number):number => {
    const bands: Array<[V3[],V3[]]> = [
      [piltriFront,piltriLower],
      [piltriLower,piltriShoulder],
      [piltriShoulder,piltriRidge],
    ];
    for (const [near,far] of bands) {
      for (let i=0;i<near.length-1;i++) {
        const n0=near[i]!, n1=near[i+1]!, f0=far[i]!, f1=far[i+1]!;
        const minX=Math.min(n0[0],n1[0],f0[0],f1[0])-0.35;
        const maxX=Math.max(n0[0],n1[0],f0[0],f1[0])+0.35;
        const minZ=Math.min(n0[2],n1[2],f0[2],f1[2])-0.35;
        const maxZ=Math.max(n0[2],n1[2],f0[2],f1[2])+0.35;
        if(x<minX||x>maxX||z<minZ||z>maxZ) continue;

        let u=clamp((x-(n0[0]+f0[0])*0.5)/(((n1[0]+f1[0])-(n0[0]+f0[0]))*0.5),0,1);
        let v=0.5;
        for(let iteration=0;iteration<3;iteration++){
          const nearZ=mix(n0[2],n1[2],u);
          const farZ=mix(f0[2],f1[2],u);
          if(Math.abs(farZ-nearZ)<0.001) break;
          v=clamp((z-nearZ)/(farZ-nearZ),0,1);
          const nearX=mix(n0[0],f0[0],v);
          const farX=mix(n1[0],f1[0],v);
          if(Math.abs(farX-nearX)>0.001) u=clamp((x-nearX)/(farX-nearX),0,1);
        }
        const nearZ=mix(n0[2],n1[2],u);
        const farZ=mix(f0[2],f1[2],u);
        const actualZ=mix(nearZ,farZ,v);
        const nearX=mix(n0[0],f0[0],v);
        const farX=mix(n1[0],f1[0],v);
        const actualX=mix(nearX,farX,u);
        if(Math.abs(actualX-x)>0.7||Math.abs(actualZ-z)>0.7) continue;

        // La malla se triangula en (near0, near1, far1) y (near0, far1, far0).
        if(u>=v) return n0[1]*(1-u)+n1[1]*(u-v)+f1[1]*v;
        return n0[1]*(1-v)+f1[1]*u+f0[1]*(v-u);
      }
    }
    return campingGroundHeight(x,z);
  };

  // Cada pino de las laderas usa la altura interpolada de la misma malla visible que sostiene la cruz.
  // Fuera de sus triángulos, el cálculo conserva la altura analítica original del terreno.
  for (const tree of pendingMountainPines) {
    const surfaceY = campingPiltriSurfaceHeight(tree.x, tree.z);
    addCampingPine(mesh, canopyMesh, tree.x, tree.z, surfaceY - 0.035, tree.height, tree.seed);
  }

  // La cruz y el mirador se apoyan en la superficie visible real, sin añadir draw calls.
  addCampingCrossLookout(mesh, campingPiltriSurfaceHeight);
  return mesh;
}


// Nueva ubicación secundaria: refugio escondido en el bosque bajo, al oeste de la cruz.
// El terreno y los pinos se conservan; estas mallas se añaden por separado al camping.
const CAMPING_CABIN_ANCHOR = { x: -92, z: -226 };
const CAMPING_CABIN_HALF_WIDTH = 3.6;
const CAMPING_CABIN_HALF_DEPTH = 3.6;
const CAMPING_CABIN_DOOR_WIDTH = 1.36;
const CAMPING_CABIN_DOOR_HEIGHT = 2.16;
const CAMPING_CABIN_FRONT_Z = CAMPING_CABIN_ANCHOR.z + CAMPING_CABIN_HALF_DEPTH;
const CABIN_RESEARCH_WALL_PLANE_OFFSET = 0.195;
const CABIN_RESEARCH_PHOTOS = [
  { src: "/imagens/foto1.png", x: -0.72, y: 2.04, width: 1.08, height: 0.74 },
  { src: "/imagens/foto2.jpg", x: 0.72, y: 2.04, width: 1.08, height: 0.74 },
  { src: "/imagens/foto3.jpg", x: -0.72, y: 1.16, width: 1.08, height: 0.74 },
  { src: "/imagens/foto4.jpg", x: 0.72, y: 1.16, width: 1.08, height: 0.74 },
] as const;
const CABIN_FURNITURE_COLLIDERS = [
  { x: 1.28, z: -0.30, halfX: 0.82, halfZ: 1.20, minY: 0.12, maxY: 1.42 }, // cama
  { x: -1.10, z: -1.24, halfX: 0.34, halfZ: 0.34, minY: 0.08, maxY: 1.32 }, // mesa de luz
  { x: -2.55, z: -2.20, halfX: 0.43, halfZ: 0.52, minY: 0.08, maxY: 2.20 }, // armario
  { x: -2.15, z: 1.42, halfX: 0.48, halfZ: 0.48, minY: 0.08, maxY: 1.48 },  // butaca
  { x: 2.45, z: 1.32, halfX: 0.38, halfZ: 0.38, minY: 0.08, maxY: 0.94 },   // mesa auxiliar
  { x: -2.30, z: 2.55, halfX: 0.62, halfZ: 0.32, minY: 0.08, maxY: 0.66 },  // baul
] as const;
const CABIN_NOTE_LOCAL_POSITION = { x: 2.56, z: 1.27 };
const CABIN_NOTE_INTERACTION_RADIUS = 1.55;

type CabinProjectedQuad = [V3, V3, V3, V3];

function cabinPhotoRayHitsFurniture(start: V3, end: V3) {
  for (const furniture of CABIN_FURNITURE_COLLIDERS) {
    const minimum: V3 = [
      furniture.x - furniture.halfX,
      furniture.minY,
      furniture.z - furniture.halfZ,
    ];
    const maximum: V3 = [
      furniture.x + furniture.halfX,
      furniture.maxY,
      furniture.z + furniture.halfZ,
    ];
    let enter = 0, exit = 1;
    let blocked = true;
    for (let axis = 0; axis < 3; axis++) {
      const origin = start[axis]!;
      const direction = end[axis]! - origin;
      if (Math.abs(direction) < 0.00001) {
        if (origin < minimum[axis]! || origin > maximum[axis]!) {
          blocked = false;
          break;
        }
        continue;
      }
      let near = (minimum[axis]! - origin) / direction;
      let far = (maximum[axis]! - origin) / direction;
      if (near > far) [near, far] = [far, near];
      enter = Math.max(enter, near);
      exit = Math.min(exit, far);
      if (enter > exit) {
        blocked = false;
        break;
      }
    }
    if (blocked && exit > 0.015 && enter < 0.985) return true;
  }
  return false;
}

function projectCabinWallElement(
  element: HTMLElement | null,
  matrix: Float32Array,
  viewport: { width: number; height: number; left: number; top: number },
  rootBounds: { left: number; top: number },
  corners: CabinProjectedQuad,
  elementWidth: number,
  elementHeight: number,
) {
  if (!element) return false;
  const project = (point: V3) => {
    const clipX = matrix[0]! * point[0] + matrix[4]! * point[1] + matrix[8]! * point[2] + matrix[12]!;
    const clipY = matrix[1]! * point[0] + matrix[5]! * point[1] + matrix[9]! * point[2] + matrix[13]!;
    const clipW = matrix[3]! * point[0] + matrix[7]! * point[1] + matrix[11]! * point[2] + matrix[15]!;
    if (clipW <= 0.015) return null;
    const ndcX = clipX / clipW, ndcY = clipY / clipW;
    if (Math.abs(ndcX) > 3.2 || Math.abs(ndcY) > 3.2) return null;
    return {
      x: (ndcX * 0.5 + 0.5) * viewport.width + viewport.left - rootBounds.left,
      y: (0.5 - ndcY * 0.5) * viewport.height + viewport.top - rootBounds.top,
    };
  };
  const points = corners.map(project);
  if (points.some(point => point === null)) {
    element.style.visibility = "hidden";
    element.style.opacity = "0";
    return false;
  }
  const p0 = points[0] as { x: number; y: number };
  const p1 = points[1] as { x: number; y: number };
  const p2 = points[2] as { x: number; y: number };
  const p3 = points[3] as { x: number; y: number };
  const dx1 = p1.x - p2.x, dx2 = p3.x - p2.x, dx3 = p0.x - p1.x + p2.x - p3.x;
  const dy1 = p1.y - p2.y, dy2 = p3.y - p2.y, dy3 = p0.y - p1.y + p2.y - p3.y;
  const denominator = dx1 * dy2 - dx2 * dy1;
  let g = 0, h = 0;
  if (Math.abs(dx3) > 0.0001 || Math.abs(dy3) > 0.0001) {
    if (Math.abs(denominator) < 0.000001) {
      element.style.visibility = "hidden";
      element.style.opacity = "0";
      return false;
    }
    g = (dx3 * dy2 - dx2 * dy3) / denominator;
    h = (dx1 * dy3 - dx3 * dy1) / denominator;
  }
  const a = p1.x - p0.x + g * p1.x;
  const b = p3.x - p0.x + h * p3.x;
  const c = p0.x;
  const d = p1.y - p0.y + g * p1.y;
  const e = p3.y - p0.y + h * p3.y;
  const f = p0.y;
  element.style.width = `${elementWidth}px`;
  element.style.height = `${elementHeight}px`;
  element.style.transform = `matrix3d(${a / elementWidth},${d / elementWidth},0,${g / elementWidth},${b / elementHeight},${e / elementHeight},0,${h / elementHeight},0,0,1,0,${c},${f},0,1)`;
  element.style.visibility = "visible";
  element.style.opacity = "1";
  return true;
}

function buildCampingCabinTrail() {
  const mesh = new MeshBuilder();
  const earth = [hex("#443c32"),hex("#51483a"),hex("#5b5040"),hex("#635744")];
  const edgeEarth = [hex("#35382f"),hex("#3c3b31"),hex("#484236")];
  const stones = [hex("#77786e"),hex("#666b63"),hex("#858174"),hex("#555c56")];
  const leaves = [hex("#6b6348"),hex("#85704a"),hex("#524d3b"),hex("#8b7652")];
  // Waypoints verificados contra la distribución determinista del bosque y su relieve real.
  const points: Array<{x:number;z:number;width:number}> = [
    {x:-52.0,z:-260.0,width:0.90},
    {x:-52.0,z:-255.0,width:0.92},
    {x:-54.0,z:-250.0,width:0.94},
    {x:-54.0,z:-245.0,width:0.90},
    {x:-54.0,z:-240.0,width:0.92},
    {x:-59.0,z:-235.0,width:0.94},
    {x:-64.0,z:-230.0,width:0.91},
    {x:-69.0,z:-225.0,width:0.93},
    {x:-74.0,z:-220.0,width:0.90},
    {x:-79.0,z:-219.0,width:0.92},
    {x:-84.0,z:-219.0,width:0.91},
    {x:-89.0,z:-219.0,width:0.90},
    {x:-92.0,z:-219.0,width:0.86},
  ];
  const samples: Array<{x:number;z:number;width:number}> = [];
  for(let segment=0;segment<points.length-1;segment++){
    const a=points[segment]!,b=points[segment+1]!;
    const steps=Math.max(2,Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/0.8));
    for(let step=0;step<steps;step++){
      const t=step/steps;
      samples.push({
        x:mix(a.x,b.x,t)+Math.sin((segment+t)*1.31)*0.045,
        z:mix(a.z,b.z,t),
        width:mix(a.width,b.width,t),
      });
    }
  }
  samples.push(points[points.length-1]!);
  for(let i=0;i<samples.length-1;i++){
    const a=samples[i]!,b=samples[i+1]!;
    const dx=b.x-a.x,dz=b.z-a.z,length=Math.max(0.001,Math.hypot(dx,dz));
    const sideX=-dz/length,sideZ=dx/length;
    const widthA=a.width*(0.96+Math.sin(i*1.71)*0.035);
    const widthB=b.width*(0.96+Math.sin((i+1)*1.71)*0.035);
    const aLx=a.x+sideX*widthA,aLz=a.z+sideZ*widthA;
    const aRx=a.x-sideX*widthA,aRz=a.z-sideZ*widthA;
    const bLx=b.x+sideX*widthB,bLz=b.z+sideZ*widthB;
    const bRx=b.x-sideX*widthB,bRz=b.z-sideZ*widthB;
    const color=earth[Math.floor(i/3)%earth.length]!;
    const lift=0.032;
    mesh.quad(
      [aLx,campingGroundHeight(aLx,aLz)+lift,aLz],
      [bLx,campingGroundHeight(bLx,bLz)+lift,bLz],
      [bRx,campingGroundHeight(bRx,bRz)+lift,bRz],
      [aRx,campingGroundHeight(aRx,aRz)+lift,aRz],
      color,
    );
    // Bordes pisados irregulares, casi fundidos con el suelo del bosque.
    for(const side of [-1,1]){
      const outerA=widthA+0.18,outerB=widthB+0.18;
      const innerA=widthA-0.015,innerB=widthB-0.015;
      const sign=side;
      const iAx=a.x+sideX*innerA*sign,iAz=a.z+sideZ*innerA*sign;
      const oAx=a.x+sideX*outerA*sign,oAz=a.z+sideZ*outerA*sign;
      const iBx=b.x+sideX*innerB*sign,iBz=b.z+sideZ*innerB*sign;
      const oBx=b.x+sideX*outerB*sign,oBz=b.z+sideZ*outerB*sign;
      mesh.quad(
        [iAx,campingGroundHeight(iAx,iAz)+0.018,iAz],
        [iBx,campingGroundHeight(iBx,iBz)+0.018,iBz],
        [oBx,campingGroundHeight(oBx,oBz)+0.018,oBz],
        [oAx,campingGroundHeight(oAx,oAz)+0.018,oAz],
        edgeEarth[(i+side+1)%edgeEarth.length]!,
      );
    }
  }

  // Guijarros pequeños y hojas secas, siempre fuera de la franja central de paso.
  const random=randomSource(47821);
  for(let i=0;i<58;i++){
    const t=0.045+random()*0.91;
    const scaled=t*(samples.length-1),index=Math.min(samples.length-2,Math.floor(scaled));
    const fraction=scaled-index,a=samples[index]!,b=samples[index+1]!;
    const dx=b.x-a.x,dz=b.z-a.z,length=Math.max(0.001,Math.hypot(dx,dz));
    const sideX=-dz/length,sideZ=dx/length;
    const side=random()<0.5?-1:1;
    const offset=a.width+0.28+random()*0.82;
    const x=mix(a.x,b.x,fraction)+sideX*side*offset;
    const z=mix(a.z,b.z,fraction)+sideZ*side*offset;
    const y=campingGroundHeight(x,z);
    const radius=0.075+random()*0.12;
    mesh.ellipsoid(x,y+0.025,z,radius*1.3,0.035+random()*0.025,radius,
      stones[i%stones.length]!,7,4);
    if(i%3===0){
      const leafLength=0.10+random()*0.10;
      const angle=random()*Math.PI*2;
      const tip:V3=[x+Math.cos(angle)*leafLength,y+0.042,z+Math.sin(angle)*leafLength];
      const sideTip:V3=[x-Math.sin(angle)*leafLength*0.34,y+0.042,z+Math.cos(angle)*leafLength*0.34];
      mesh.triangle([x,y+0.035,z],tip,sideTip,leaves[i%leaves.length]!);
    }
  }

  // Raíces y matas bajas a los márgenes; dejan libre la pisada del sendero.
  for(let i=0;i<18;i++){
    const index=2+i*2;
    const p=samples[Math.min(samples.length-1,index)]!;
    const next=samples[Math.min(samples.length-1,index+2)]!;
    const dx=next.x-p.x,dz=next.z-p.z,length=Math.max(0.001,Math.hypot(dx,dz));
    const sideX=-dz/length,sideZ=dx/length;
    const side=i%2===0?1:-1;
    const offset=p.width+0.34+(i%3)*0.14;
    const x=p.x+sideX*side*offset,z=p.z+sideZ*side*offset;
    const y=campingGroundHeight(x,z)+0.045;
    if(i%3===0){
      mesh.beam([x-sideX*.28,y,z-sideZ*.28],[x+sideX*.36,y+0.015,z+sideZ*.36],0.075,hex("#544332"));
    }else{
      mesh.cone(x,y-0.07,z,0.11+(i%2)*0.035,0.16,5,
        i%2===0?hex("#34483b"):hex("#45553b"),hex("#66704a"));
    }
  }
  return mesh;
}

function buildCampingCabin() {
  const mesh=new MeshBuilder();
  const cx=CAMPING_CABIN_ANCHOR.x,cz=CAMPING_CABIN_ANCHOR.z;
  const base=campingGroundHeight(cx,cz);
  const backZ=cz-CAMPING_CABIN_HALF_DEPTH,frontZ=CAMPING_CABIN_FRONT_Z;
  const wallThickness=0.24;
  const woodDark=hex("#382c23"),wood=hex("#604633"),woodMid=hex("#78583e");
  const woodLight=hex("#95704e"),woodPale=hex("#a27b53"),woodShadow=hex("#493629");
  const stone=hex("#555b55"),stoneLight=hex("#73756a"),metal=hex("#353b3b");
  const warmGlass=hex("#ffd18a"),lampGold=hex("#f8c36e");
  const roofColors=[hex("#424d51"),hex("#4d585a"),hex("#39454a"),hex("#58615f")];

  // Basamento bajo de piedra, con apoyos separados para seguir la pequeña variación del terreno.
  for(const ox of [-3.25,0,3.25]){
    for(const oz of [-3.18,0,3.18]){
      const x=cx+ox,z=cz+oz,y=campingGroundHeight(x,z);
      mesh.box([x,y-0.055,z],[0.58,0.20,0.62],stone,stoneLight);
    }
  }
  for(let board=0;board<17;board++){
    const z=backZ+0.20+board*0.40;
    const y=campingGroundHeight(cx,z)+0.045;
    mesh.box([cx,y,z],[6.86,0.09,0.385],
      board%4===0?woodMid:board%3===0?woodLight:wood,woodShadow);
    mesh.beam([cx-3.25,y+0.052,z-0.10],[cx+3.25,y+0.052,z-0.10],0.016,woodPale);
  }
  // Vigas de piso visibles desde el porche y desde el interior.
  for(const x of [cx-3.22,cx,cx+3.22]){
    mesh.beam([x,base-0.08,backZ+0.12],[x,base-0.08,frontZ-0.12],0.20,woodShadow);
  }

  const windowZ=cz-0.82,windowHalf=0.75,windowLow=base+1.08,windowHigh=base+2.04;
  const addSideWall=(side:number)=>{
    const x=cx+side*3.48;
    const thickness=wallThickness;
    const fullDepth=7.06;
    const winFront=windowZ+windowHalf,winBack=windowZ-windowHalf;
    mesh.box([x,base+0.59,cz],[thickness,0.98,fullDepth],wood,woodDark);
    mesh.box([x,base+2.38,cz],[thickness,0.68,fullDepth],woodMid,woodDark);
    mesh.box([x,base+1.56,(winFront+frontZ-0.10)*0.5],
      [thickness,windowHigh-windowLow,Math.max(0.1,frontZ-0.10-winFront)],wood,woodDark);
    mesh.box([x,base+1.56,(backZ+0.10+winBack)*0.5],
      [thickness,windowHigh-windowLow,Math.max(0.1,winBack-backZ-0.10)],wood,woodDark);

    // Marco y cristal cálido; la abertura permite percibir la luz del refugio desde fuera.
    mesh.box([x,base+1.56,windowZ],[0.07,0.91,1.37],warmGlass,hex("#d89a55"));
    for(const z of [windowZ-windowHalf,windowZ+windowHalf]){
      mesh.box([x,base+1.56,z],[0.18,1.15,0.13],woodLight,woodDark);
    }
    for(const y of [windowLow-0.035,windowHigh+0.035]){
      mesh.box([x,y,windowZ],[0.19,0.13,1.72],woodPale,woodDark);
    }
    mesh.box([x+side*0.075,base+1.56,windowZ],[0.055,0.91,0.055],woodShadow);
    mesh.box([x+side*0.08,base+1.56,windowZ],[0.06,0.055,1.36],woodShadow);

    // Entablonado horizontal exterior con cortes limpios alrededor de la ventana.
    for(const level of [0.30,0.67,1.00,2.13,2.47]){
      const y=base+level;
      const color=level%0.7<0.1?woodLight:woodMid;
      mesh.beam([x+side*0.14,y,backZ+0.12],[x+side*0.14,y,frontZ-0.12],0.13,color);
    }
    // Detalles interiores más oscuros para que la habitación se sienta revestida en madera.
    for(const level of [0.40,0.86,2.30]){
      mesh.beam([x-side*0.14,base+level,backZ+0.16],[x-side*0.14,base+level,frontZ-0.16],0.075,woodShadow);
    }
  };
  addSideWall(-1);
  addSideWall(1);

  // Pared trasera y frente dividido para dejar un vano real donde abre la puerta.
  mesh.box([cx,base+1.40,backZ],[7.06,2.60,wallThickness],wood,woodDark);
  const doorHalf=CAMPING_CABIN_DOOR_WIDTH*0.5;
  const frontWidth=CAMPING_CABIN_HALF_WIDTH*2;
  const segmentWidth=(frontWidth-CAMPING_CABIN_DOOR_WIDTH)*0.5;
  mesh.box([cx-doorHalf-segmentWidth*0.5,base+1.40,frontZ],
    [segmentWidth,2.60,wallThickness],wood,woodDark);
  mesh.box([cx+doorHalf+segmentWidth*0.5,base+1.40,frontZ],
    [segmentWidth,2.60,wallThickness],wood,woodDark);
  mesh.box([cx,base+2.48,frontZ],
    [CAMPING_CABIN_DOOR_WIDTH+0.25,0.44,wallThickness],woodMid,woodDark);

  // Marcos de la puerta, travesaños, clavos y tapajuntas.
  for(const side of [-1,1]){
    const x=cx+side*(doorHalf+0.095);
    mesh.box([x,base+1.12,frontZ+0.015],[0.19,2.22,0.30],woodLight,woodDark);
    for(const y of [base+0.22,base+2.09]){
      mesh.box([x,y,frontZ+0.18],[0.23,0.055,0.045],metal);
    }
  }
  mesh.beam([cx-doorHalf-0.14,base+2.22,frontZ+0.04],
    [cx+doorHalf+0.14,base+2.22,frontZ+0.04],0.16,woodPale);

  // Hiladas de madera, vetas, uniones y remates envejecidos en las fachadas.
  for(const yOffset of [0.28,0.62,0.96,2.14,2.48]){
    const y=base+yOffset;
    const left= cx-CAMPING_CABIN_HALF_WIDTH+0.10;
    const right=cx+CAMPING_CABIN_HALF_WIDTH-0.10;
    mesh.beam([left,y,backZ-0.10],[right,y,backZ-0.10],0.12,woodMid);
    mesh.beam([left,y,frontZ+0.10],[cx-doorHalf-0.08,y,frontZ+0.10],0.12,woodLight);
    mesh.beam([cx+doorHalf+0.08,y,frontZ+0.10],[right,y,frontZ+0.10],0.12,woodMid);
  }
  for(let i=0;i<16;i++){
    const x=cx-3.18+i*0.425;
    const y=base+0.48+(i%3)*0.035;
    mesh.box([x,y,frontZ+0.13],[0.045,0.48,0.045],i%2===0?woodLight:woodShadow);
    mesh.box([x,y,backZ-0.13],[0.045,0.48,0.045],i%2===0?woodMid:woodShadow);
  }

  // Gable fronts: remate triangular de la estructura bajo el techo.
  const peakY=base+4.16,eaveY=base+2.72,eaveX=4.03;
  for(const z of [frontZ+0.02,backZ-0.02]){
    const left:V3=[cx-eaveX,eaveY,z],peak:V3=[cx,peakY,z],right:V3=[cx+eaveX,eaveY,z];
    mesh.triangle(left,peak,right,woodMid);
    mesh.triangle(right,peak,left,woodShadow);
    for(const offset of [0.35,0.72,1.08]){
      const half=eaveX*(1-offset/1.52);
      const y=eaveY+offset;
      mesh.beam([cx-half,y,z+ (z>cz?0.035:-0.035)],[cx+half,y,z+(z>cz?0.035:-0.035)],0.095,woodLight);
    }
  }

  // Techo a dos aguas de chapa envejecida, con paneles, solapes y estructura visible desde dentro.
  const roofBack=cz-4.12,roofFront=cz+4.12;
  for(const side of [-1,1]){
    const outerX=cx+side*eaveX;
    for(let sheet=0;sheet<9;sheet++){
      const z0=roofBack+sheet*(roofFront-roofBack)/9+0.012;
      const z1=roofBack+(sheet+1)*(roofFront-roofBack)/9-0.012;
      const outer:[V3,V3,V3,V3]=[
        [cx,peakY+0.035,z0],[outerX,eaveY+0.035,z0],
        [outerX,eaveY+0.035,z1],[cx,peakY+0.035,z1],
      ];
      mesh.quad(outer[0],outer[1],outer[2],outer[3],roofColors[sheet%roofColors.length]!);
      const inner:[V3,V3,V3,V3]=[
        [cx,peakY-0.075,z0],[outerX,eaveY-0.075,z0],
        [outerX,eaveY-0.075,z1],[cx,peakY-0.075,z1],
      ];
      mesh.quad(inner[3],inner[2],inner[1],inner[0],hex("#5b4835"));
    }
    // Nervaduras longitudinales de chapa y vigas inferiores.
    for(const fraction of [0.28,0.55,0.82]){
      const x=cx+side*eaveX*fraction;
      const y=mix(peakY,eaveY,fraction)+0.07;
      mesh.beam([x,y,roofBack-0.025],[x,y,roofFront+0.025],0.055,hex("#7b817c"));
    }
    for(let rafter=0;rafter<=8;rafter++){
      const z=roofBack+rafter*(roofFront-roofBack)/8;
      mesh.beam([cx,peakY-0.11,z],[outerX,eaveY-0.11,z],0.145,woodDark);
    }
    mesh.beam([outerX,eaveY-0.015,roofBack],[outerX,eaveY-0.015,roofFront],0.20,woodShadow);
  }
  mesh.beam([cx,peakY+0.08,roofBack-0.08],[cx,peakY+0.08,roofFront+0.08],0.20,metal);

  // Porche corto, escalón bajo y postes sencillos; el sendero termina frente a esta entrada.
  const porchZ=frontZ+1.12;
  for(let i=0;i<7;i++){
    const z=frontZ+0.20+i*0.30;
    const y=campingGroundHeight(cx,z)+0.065;
    mesh.box([cx,y,z],[3.05,0.10,0.27],i%3===0?woodLight:woodMid,woodShadow);
  }
  for(const side of [-1,1]){
    const x=cx+side*1.52;
    mesh.box([x,base+1.24,porchZ+0.35],[0.15,2.38,0.15],woodMid,woodDark);
    mesh.box([x,base+2.43,porchZ+0.35],[0.19,0.13,0.19],woodLight);
    mesh.beam([x,base+0.93,porchZ-0.02],[x,base+0.93,porchZ+1.05],0.10,wood);
  }
  mesh.beam([cx-1.52,base+2.38,porchZ+0.35],[cx+1.52,base+2.38,porchZ+0.35],0.14,woodPale);
  mesh.beam([cx-1.50,base+2.30,frontZ+0.02],[cx-1.50,base+2.30,porchZ+0.35],0.09,woodDark);
  mesh.beam([cx+1.50,base+2.30,frontZ+0.02],[cx+1.50,base+2.30,porchZ+0.35],0.09,woodDark);
  mesh.box([cx,base+0.045,frontZ+2.15],[2.28,0.14,0.64],woodShadow,wood);
  for(const x of [cx-1.02,cx+1.02]){
    mesh.box([x,base-0.02,frontZ+2.18],[0.13,0.22,0.42],stone,stoneLight);
  }

  // Interior: alfombra de lana gastada, cama compacta y muebles ajustados a una habitación pequeña.
  const floorY=base+0.115;
  mesh.box([cx,floorY,cz+0.55],[3.12,0.045,2.42],hex("#473a33"),hex("#76604d"));
  mesh.box([cx,floorY+0.028,cz+0.55],[3.02,0.018,2.32],hex("#665044"),hex("#4f4036"));
  for(let fringe=0;fringe<13;fringe++){
    const x=cx-1.48+fringe*0.247;
    mesh.box([x,floorY+0.045,cz+1.76],[0.035,0.018,0.16],hex("#8c7056"));
    mesh.box([x,floorY+0.045,cz-0.66],[0.035,0.018,0.16],hex("#8c7056"));
  }

  // Tablas interiores: juntas, vetas y pequeños golpes de uso.
  for(let plank=0;plank<14;plank++){
    const z=backZ+0.28+plank*0.48;
    const y=base+0.078;
    mesh.beam([cx-3.15,y,z],[cx+3.15,y,z],0.012,plank%3===0?woodLight:woodShadow);
    if(plank%2===0){
      const x=cx-2.55+(plank%5)*0.72;
      mesh.beam([x,y+0.012,z-0.11],[x+0.18,y+0.012,z+0.08],0.009,woodPale);
    }
  }

  const bedX=cx+1.28,bedZ=cz-0.30;
  const bedFrame=hex("#382b23"),bedWood=hex("#76543a"),bedEdge=hex("#9a7550");
  mesh.box([bedX,base+0.29,bedZ],[1.48,0.28,2.22],bedFrame,bedWood);
  for(const x of [bedX-0.61,bedX+0.61]){
    for(const z of [bedZ-0.91,bedZ+0.91]){
      mesh.box([x,base+0.17,z],[0.13,0.30,0.14],bedWood,bedFrame);
    }
  }
  mesh.box([bedX,base+0.78,bedZ-1.17],[1.59,1.03,0.14],bedWood,bedFrame);
  mesh.beam([bedX-0.66,base+1.26,bedZ-1.22],[bedX+0.66,base+1.26,bedZ-1.22],0.055,bedEdge);
  mesh.box([bedX,base+0.62,bedZ],[1.37,0.28,2.04],hex("#a99d8d"),hex("#83796d"));
  // Colchón cosido, sábana con caída, manta doblada y almohada de tela.
  mesh.box([bedX,base+0.79,bedZ],[1.40,0.085,2.02],hex("#ddd4c2"),hex("#b9b09f"));
  mesh.box([bedX,base+0.86,bedZ+0.38],[1.42,0.16,1.02],hex("#354a45"),hex("#253833"));
  mesh.box([bedX,base+0.95,bedZ+0.80],[1.43,0.12,0.42],hex("#75503c"),hex("#56392c"));
  for(let fold=0;fold<5;fold++){
    const x=bedX-0.56+fold*0.28;
    mesh.beam([x,base+0.96,bedZ+0.10],[x+0.035,base+0.99,bedZ+0.76],0.026,
      fold%2===0?hex("#829085"):hex("#273c36"));
  }
  mesh.box([bedX,base+0.97,bedZ-0.78],[1.08,0.17,0.34],hex("#e8dfcf"),hex("#c7bdae"));
  mesh.beam([bedX-0.48,base+1.065,bedZ-0.79],[bedX+0.47,base+1.065,bedZ-0.79],0.016,hex("#aaa091"));
  for(const side of [-1,1]){
    mesh.box([bedX+side*0.59,base+0.80,bedZ+0.10],[0.035,0.12,1.48],bedEdge);
  }

  // Mesa de luz reducida, con cajón fino, tirador metálico y lámpara de lectura.
  const nightX=cx-1.10,nightZ=cz-1.24;
  mesh.box([nightX,base+0.37,nightZ],[0.58,0.54,0.58],bedWood,bedFrame);
  mesh.box([nightX,base+0.66,nightZ+0.015],[0.65,0.075,0.64],bedEdge,bedFrame);
  mesh.box([nightX,base+0.36,nightZ+0.30],[0.44,0.16,0.035],woodMid,bedFrame);
  mesh.beam([nightX-0.10,base+0.37,nightZ+0.325],[nightX+0.10,base+0.37,nightZ+0.325],0.026,metal);
  for(const x of [nightX-0.19,nightX+0.19]){
    mesh.box([x,base+0.12,nightZ-0.20],[0.075,0.22,0.075],bedFrame);
  }
  mesh.box([nightX,base+0.73,nightZ],[0.095,0.075,0.095],metal);
  mesh.ellipsoid(nightX,base+0.92,nightZ,0.15,0.20,0.15,hex("#d5a25d"),10,6);
  mesh.cone(nightX,base+0.99,nightZ,0.24,0.27,8,hex("#b47a45"),hex("#e4b875"));
  mesh.ellipsoid(nightX,base+1.18,nightZ,0.065,0.04,0.065,hex("#fff0bd"),9,5);
  mesh.beam([nightX,base+1.20,nightZ],[nightX,base+1.28,nightZ],0.025,lampGold);

  // Armario más estrecho: puertas, bisagras gastadas y tiradores.
  const wardrobeX=cx-2.55,wardrobeZ=cz-2.20;
  mesh.box([wardrobeX,base+1.08,wardrobeZ],[0.86,2.00,1.08],wood,woodDark);
  mesh.box([wardrobeX,base+1.09,wardrobeZ+0.56],[0.79,1.91,0.055],woodMid,woodShadow);
  for(const side of [-1,1]){
    mesh.beam([wardrobeX+side*0.18,base+0.20,wardrobeZ+0.60],
      [wardrobeX+side*0.18,base+1.96,wardrobeZ+0.60],0.042,woodLight);
    mesh.sphere(wardrobeX+side*0.095,base+1.10,wardrobeZ+0.63,0.045,metal,8,5);
  }
  mesh.box([wardrobeX,base+2.13,wardrobeZ],[0.98,0.12,1.18],woodLight,woodDark);
  mesh.beam([wardrobeX-0.27,base+0.24,wardrobeZ-0.57],[wardrobeX+0.28,base+0.24,wardrobeZ-0.57],0.018,woodPale);

  // Butaca envejecida compacta, situada junto al lateral izquierdo.
  const chairX=cx-2.15,chairZ=cz+1.42;
  mesh.box([chairX,base+0.46,chairZ],[0.96,0.19,0.92],hex("#684b3a"),woodDark);
  mesh.box([chairX,base+0.91,chairZ-0.37],[0.96,0.91,0.16],woodMid,woodDark);
  mesh.box([chairX,base+0.61,chairZ],[0.82,0.16,0.78],hex("#795b45"));
  for(const x of [chairX-0.38,chairX+0.38]){
    for(const z of [chairZ-0.34,chairZ+0.34]){
      mesh.box([x,base+0.22,z],[0.10,0.42,0.10],woodDark);
    }
  }

  // Mesa auxiliar pequeña, separada de la cama para dejar un pasillo central libre.
  const sideTableX=cx+2.45,sideTableZ=cz+1.32;
  mesh.box([sideTableX,base+0.36,sideTableZ],[0.72,0.62,0.72],wood,woodDark);
  mesh.box([sideTableX,base+0.70,sideTableZ],[0.80,0.08,0.78],woodLight,woodDark);
  mesh.box([sideTableX+0.14,base+0.74,sideTableZ+0.16],[0.16,0.045,0.16],hex("#706454"));
  mesh.ellipsoid(sideTableX-0.15,base+0.81,sideTableZ-0.14,0.09,0.065,0.09,hex("#a18c6d"),8,5);
  // Una hoja envejecida sobre la superficie libre de la mesa auxiliar existente.
  const cabinNoteX=cx+CABIN_NOTE_LOCAL_POSITION.x,cabinNoteZ=cz+CABIN_NOTE_LOCAL_POSITION.z;
  const cabinNoteBorder=hex("#9e8e73"),cabinNotePaper=hex("#dfd2b8"),cabinNoteInk=hex("#685644");
  mesh.box([cabinNoteX,base+0.752,cabinNoteZ],[0.34,0.016,0.24],cabinNoteBorder,hex("#5e503e"));
  mesh.box([cabinNoteX,base+0.763,cabinNoteZ],[0.32,0.006,0.22],cabinNotePaper,hex("#b3a486"));
  for(let line=0;line<4;line++){
    const lineZ=cabinNoteZ-0.058+line*0.034;
    mesh.beam([cabinNoteX-0.105,base+0.768,lineZ],
      [cabinNoteX+(line===3?0.065:0.105),base+0.768,lineZ],0.006,cabinNoteInk);
  }
  for(const x of [sideTableX-0.27,sideTableX+0.27]){
    for(const z of [sideTableZ-0.27,sideTableZ+0.27]){
      mesh.box([x,base+0.12,z],[0.075,0.22,0.075],woodDark);
    }
  }

  // Baúl con cuaderno abierto, hojas y lápices: rastros discretos de uso cotidiano.
  const chestX=cx-2.30,chestZ=cz+2.55;
  mesh.box([chestX,base+0.24,chestZ],[1.15,0.42,0.58],woodDark,woodMid);
  mesh.box([chestX,base+0.49,chestZ],[1.22,0.09,0.62],woodLight,woodDark);
  mesh.box([chestX+0.09,base+0.55,chestZ-0.02],[0.46,0.018,0.34],hex("#d0c3a8"),hex("#a7967d"));
  mesh.beam([chestX-0.10,base+0.565,chestZ-0.12],[chestX+0.12,base+0.565,chestZ+0.13],0.012,hex("#57483a"));
  mesh.beam([chestX+0.15,base+0.565,chestZ-0.12],[chestX+0.34,base+0.565,chestZ+0.10],0.012,hex("#6a5140"));
  mesh.beam([chestX-0.42,base+0.57,chestZ+0.12],[chestX-0.12,base+0.57,chestZ+0.12],0.018,hex("#8b4438"));
  mesh.beam([chestX+0.44,base+0.12,chestZ-0.27],[chestX+0.44,base+0.12,chestZ+0.27],0.04,metal);

  // Carpintería, estante y pequeños objetos de investigación con siluetas sobrias.
  mesh.box([cx+1.9,base+1.76,backZ+0.20],[1.9,0.13,0.50],woodMid,woodDark);
  mesh.beam([cx+1.02,base+1.48,backZ+0.22],[cx+2.78,base+1.48,backZ+0.22],0.10,woodLight);
  mesh.box([cx-2.10,base+1.76,backZ+0.20],[1.35,0.12,0.46],woodMid,woodDark);
  for(let shelfItem=0;shelfItem<5;shelfItem++){
    const x=cx-2.62+shelfItem*0.25;
    const h=0.24+(shelfItem%3)*0.08;
    mesh.box([x,base+1.94+h*0.5,backZ+0.18],[0.16,h,0.25],
      shelfItem%2===0?hex("#65503e"):hex("#4d5d5a"));
  }

  // Panel de investigación: cuatro fotografías impresas, esquinas fijadas con cinta,
  // líneas de marcador rojo, flechas, círculos y notas alrededor de las pruebas.
  const researchWallZ=backZ+0.155;
  const paper=hex("#d5c9b4"),paperEdge=hex("#8c7b64"),markerRed=hex("#8f2e2c");
  for(let index=0;index<CABIN_RESEARCH_PHOTOS.length;index++){
    const photo=CABIN_RESEARCH_PHOTOS[index]!;
    const px=cx+photo.x,py=base+photo.y,pz=researchWallZ;
    mesh.box([px,py,pz],[1.15,0.81,0.035],paper,paperEdge);
    mesh.box([px,py,pz+0.022],[1.08,0.74,0.012],hex("#c4b8a3"),hex("#e1d7c4"));
    for(const side of [-1,1]){
      mesh.box([px+side*0.48,py+0.39,pz+0.032],[0.20,0.065,0.015],hex("#baae8f"));
    }
    mesh.box([px-0.48,py-0.38,pz+0.032],[0.16,0.05,0.015],hex("#ad9d7e"));
    mesh.beam([px-0.40,py-0.46,pz+0.043],[px-0.20,py-0.42,pz+0.043],0.012,paperEdge);
  }
  const stringZ=researchWallZ+0.045;
  mesh.beam([cx-2.12,base+2.33,stringZ],[cx-1.36,base+2.22,stringZ],0.018,markerRed);
  mesh.beam([cx-1.36,base+2.22,stringZ],[cx-0.18,base+2.50,stringZ],0.018,markerRed);
  mesh.beam([cx+0.18,base+2.50,stringZ],[cx+1.33,base+2.22,stringZ],0.018,markerRed);
  mesh.beam([cx+1.33,base+2.22,stringZ],[cx+2.10,base+2.34,stringZ],0.018,markerRed);
  mesh.beam([cx-1.76,base+1.64,stringZ],[cx-1.26,base+1.43,stringZ],0.017,markerRed);
  mesh.beam([cx+1.24,base+1.42,stringZ],[cx+1.83,base+1.63,stringZ],0.017,markerRed);
  mesh.beam([cx-1.98,base+1.00,stringZ],[cx-1.52,base+0.89,stringZ],0.018,markerRed);
  mesh.beam([cx+1.56,base+0.89,stringZ],[cx+2.04,base+1.02,stringZ],0.018,markerRed);
  for(const marker of [
    [-2.08,2.36],[-1.96,1.02],[2.05,2.37],[1.98,1.01],
  ] as const){
    mesh.ellipsoid(cx+marker[0],base+marker[1],stringZ+0.012,0.105,0.105,0.014,markerRed,10,6);
    mesh.ellipsoid(cx+marker[0],base+marker[1],stringZ+0.029,0.064,0.064,0.012,paper,10,6);
  }
  // Flechas dibujadas a mano y pequeñas anotaciones sin tapar las fotografías.
  mesh.beam([cx-2.05,base+2.20,stringZ],[cx-2.21,base+2.26,stringZ],0.022,markerRed);
  mesh.beam([cx-2.05,base+2.20,stringZ],[cx-2.10,base+2.36,stringZ],0.022,markerRed);
  mesh.beam([cx+2.01,base+1.23,stringZ],[cx+2.20,base+1.32,stringZ],0.022,markerRed);
  mesh.beam([cx+2.01,base+1.23,stringZ],[cx+2.17,base+1.12,stringZ],0.022,markerRed);
  mesh.box([cx-2.28,base+1.74,stringZ+0.01],[0.48,0.30,0.02],paper,paperEdge);
  mesh.beam([cx-2.46,base+1.76,stringZ+0.03],[cx-2.12,base+1.76,stringZ+0.03],0.014,markerRed);
  mesh.beam([cx-2.43,base+1.68,stringZ+0.03],[cx-2.18,base+1.68,stringZ+0.03],0.010,woodDark);
  mesh.box([cx+2.28,base+1.75,stringZ+0.01],[0.48,0.30,0.02],paper,paperEdge);
  mesh.beam([cx+2.45,base+1.81,stringZ+0.03],[cx+2.16,base+1.70,stringZ+0.03],0.014,markerRed);
  mesh.beam([cx+2.42,base+1.69,stringZ+0.03],[cx+2.18,base+1.69,stringZ+0.03],0.010,woodDark);

  // Desgaste sutil de la madera: rayas, clavos y marcas de humedad en el zócalo.
  for(let stain=0;stain<17;stain++){
    const x=cx-3.02+(stain%9)*0.73;
    const y=base+0.22+(stain%3)*0.035;
    mesh.beam([x,y,backZ+0.135],[x+0.10+(stain%4)*0.035,y+0.012,backZ+0.135],0.012,
      stain%3===0?woodPale:woodShadow);
  }

  // Remates de tejado, canaleta corta y marcas de desgaste de la madera.
  for(const z of [frontZ+0.20,backZ-0.20]){
    mesh.beam([cx-eaveX,base+2.72,z],[cx+eaveX,base+2.72,z],0.20,woodDark);
  }
  for(let i=0;i<11;i++){
    const x=cx-3.1+i*0.62;
    mesh.beam([x,base+0.37,frontZ+0.24],[x+0.13,base+0.40,frontZ+0.24],0.025,woodPale);
  }
  return mesh;
}

function buildCampingCabinDoor() {
  const mesh=new MeshBuilder();
  const width=CAMPING_CABIN_DOOR_WIDTH,height=CAMPING_CABIN_DOOR_HEIGHT;
  const dark=hex("#3b2b21"),wood=hex("#694832"),light=hex("#8b6444");
  const plank=hex("#79573c"),iron=hex("#323838");
  mesh.box([width*0.5,height*0.5,0],[width,height,0.16],wood,dark);
  for(let i=0;i<5;i++){
    const x=0.13+i*(width-0.26)/4;
    mesh.box([x,height*0.51,0.092],[0.20,height-0.18,0.035],i%2===0?plank:wood,wood);
    mesh.beam([x-0.08,0.18,0.115],[x+0.08,0.18,0.115],0.024,light);
  }
  mesh.box([width*0.5,0.17,0.105],[width-0.08,0.20,0.05],dark,light);
  mesh.box([width*0.5,height-0.16,0.105],[width-0.08,0.18,0.05],dark,light);
  mesh.beam([0.13,0.27,0.12],[width-0.13,height-0.27,0.12],0.11,light);
  mesh.beam([width-0.13,0.27,0.12],[0.13,height-0.27,0.12],0.11,dark);
  for(const y of [0.38,height-0.38]){
    mesh.box([0.11,y,0.145],[0.22,0.10,0.055],iron);
  }
  mesh.box([width-0.25,1.02,0.16],[0.10,0.19,0.08],iron);
  mesh.sphere(width-0.25,1.02,0.225,0.075,hex("#b18b53"),9,6);
  return mesh;
}


function buildCampingBasementEntrance() {
  const mesh=new MeshBuilder();
  const concrete=hex("#59636a"),concreteLight=hex("#89949a"),steel=hex("#26343d");
  const steelLight=hex("#71818a"),dark=hex("#101b22"),warning=hex("#c18a36");
  const white=hex("#d9e5e9"),blue=hex("#73c9df");
  // Plataforma discreta de hormigón y marco blindado a ras del terreno.
  mesh.box([0,-0.04,0.32],[5.45,0.26,3.35],concrete,hex("#2c3439"));
  mesh.box([0,-0.17,0.28],[5.72,0.12,3.62],hex("#303b42"));
  mesh.box([-1.76,1.48,0.10],[0.40,3.08,0.72],steel,steelLight);
  mesh.box([1.76,1.48,0.10],[0.40,3.08,0.72],steel,steelLight);
  mesh.box([0,3.03,0.10],[3.92,0.42,0.72],steel,steelLight);
  mesh.box([0,0.12,0.10],[3.70,0.22,0.75],steelLight,steel);
  // Tornillos y refuerzos visibles en el marco.
  for(const side of [-1,1]){
    for(const y of [0.32,0.72,1.12,1.52,1.92,2.32,2.72]){
      mesh.sphere(side*1.76,y,0.485,0.055,hex("#c2cbd0"),8,5);
    }
    mesh.box([side*1.43,1.50,0.50],[0.07,2.55,0.055],steelLight);
    mesh.box([side*2.22,0.015,0.36],[0.55,0.045,2.55],warning);
    for(let stripe=0;stripe<5;stripe++){
      mesh.box([side*(1.98+stripe*0.10),0.045,0.36],[0.035,0.035,2.42],dark);
    }
  }
  // Umbral de acero y pasamanos cortos que anuncian el descenso.
  mesh.box([0,0.20,-0.90],[4.45,0.32,1.0],hex("#3d484d"),steelLight);
  for(const side of [-1,1]){
    mesh.beam([side*2.08,0.38,-0.45],[side*2.08,0.10,-1.85],0.075,steelLight);
    mesh.beam([side*2.08,0.38,-0.45],[side*2.08,0.38,-1.85],0.055,steelLight);
  }
  mesh.box([0,3.34,0.48],[2.4,0.11,0.10],dark);
  for(let i=0;i<3;i++)mesh.box([-0.72+i*0.72,3.34,0.545],[0.48,0.035,0.025],i===0?blue:white);
  // Placa de identificación industrial sin texto externo dependiente de fuentes.
  mesh.box([0,2.63,0.49],[1.54,0.24,0.055],dark,steelLight);
  mesh.box([0,2.64,0.525],[0.88,0.035,0.018],blue);
  mesh.box([0,2.56,0.525],[0.46,0.025,0.018],white);
  return mesh;
}

function buildCampingBasementKeypad() {
  const mesh=new MeshBuilder();
  const housing=hex("#111c23"),edge=hex("#617680"),screen=hex("#153c43");
  const key=hex("#aebcc1"),keyDark=hex("#31424a"),green=hex("#70d8a4");
  // Consola sobresaliente, orientada hacia el jugador que llega desde el bosque.
  mesh.box([2.34,1.45,0.46],[0.76,1.66,0.28],housing,edge);
  mesh.box([2.34,2.02,0.615],[0.56,0.30,0.035],screen,green);
  mesh.box([2.34,2.02,0.64],[0.39,0.035,0.012],green);
  const digits=["1","2","3","4","5","6","7","8","9","0"];
  for(let i=0;i<digits.length;i++){
    const col=i%3,row=Math.floor(i/3);
    const x=2.13+col*0.205,y=1.68-row*0.205;
    mesh.box([x,y,0.632],[0.145,0.142,0.055],i===9?green:key,keyDark);
  }
  mesh.box([2.13,0.94,0.625],[0.22,0.12,0.05],keyDark,edge);
  mesh.box([2.55,0.94,0.625],[0.22,0.12,0.05],green,edge);
  mesh.sphere(2.34,0.70,0.635,0.045,green,8,5);
  return mesh;
}

function buildCampingBasementDoorLeaf() {
  const mesh=new MeshBuilder();
  const steel=hex("#4b5b64"),edge=hex("#a8b7bf"),dark=hex("#202d34"),highlight=hex("#71858e");
  mesh.box([0,1.38,0],[1.30,2.72,0.30],steel,dark);
  mesh.box([0,1.38,0.17],[1.12,2.48,0.055],highlight,dark);
  for(const x of [-0.48,-0.16,0.16,0.48]){
    mesh.beam([x,0.20,0.218],[x,2.56,0.218],0.035,edge);
  }
  for(const y of [0.35,2.38]){
    mesh.box([0,y,0.23],[1.12,0.075,0.045],dark,edge);
  }
  for(const x of [-0.49,0.49]){
    for(const y of [0.20,0.58,2.18,2.55])mesh.sphere(x,y,0.245,0.04,edge,7,5);
  }
  return mesh;
}

function buildCampingBasementInterior() {
  const mesh=new MeshBuilder();
  const wall=hex("#e0e7e9"),wallShade=hex("#aebdc3"),floor=hex("#9eabb1");
  const floorLight=hex("#d8e0e3"),ceiling=hex("#bfcbd0"),frame=hex("#52646d");
  const strip=hex("#fffef5"),stripBlue=hex("#b9efff"),metal=hex("#697b84");
  const console=hex("#293941"),screen=hex("#214653"),screenGlow=hex("#8be3f3");
  const glass=hex("#7daab2"),pod=hex("#d6e4e8"),dark=hex("#18272f");
  const groundAt=(depth:number)=>-Math.min(depth/18,1)*4.35;
  // Descenso cerrado: paredes, techo y piso siguen una pendiente continua.
  for(let i=0;i<12;i++){
    const d0=i*1.5,d1=(i+1)*1.5,z0=-d0,z1=-d1;
    const y0=groundAt(d0),y1=groundAt(d1);
    mesh.quad([-2.22,y0,z0],[2.22,y0,z0],[2.22,y1,z1],[-2.22,y1,z1],floor);
    mesh.quad([-2.22,y0,z0],[-2.22,y0+3.62,z0],[-2.22,y1+3.62,z1],[-2.22,y1,z1],wallShade);
    mesh.quad([2.22,y0,z0],[2.22,y1,z1],[2.22,y1+3.62,z1],[2.22,y0+3.62,z0],wall);
    mesh.quad([-2.22,y0+3.62,z0],[2.22,y0+3.62,z0],[2.22,y1+3.62,z1],[-2.22,y1+3.62,z1],ceiling);
    // Peldaños antideslizantes sobre el plano inclinado.
    const stepDepth=0.64;
    mesh.box([0,groundAt((d0+d1)*0.5)+0.075,-(d0+d1)*0.5],[4.30,0.13,stepDepth],i%2===0?floorLight:floor,frame);
    if(i%3===1){
      mesh.box([0,groundAt((d0+d1)*0.5)+3.35,-(d0+d1)*0.5],[0.98,0.08,0.20],strip,stripBlue);
    }
  }
  // Pulsador interior de liberación montado en la pared derecha, al alcance al regresar.
  mesh.box([2.08,1.42,-1.28],[0.16,0.88,0.64],console,frame);
  mesh.box([1.985,1.75,-1.28],[0.035,0.14,0.42],screen,screenGlow);
  mesh.box([1.985,1.22,-1.28],[0.035,0.13,0.30],metal);
  mesh.sphere(1.97,1.22,-1.28,0.075,hex("#7ce0ae"),8,5);
  // Pasillo nivelado bajo tierra, con zócalos, techo y luminarias empotradas.
  mesh.box([0,-4.42,-26],[4.44,0.20,16.2],floor,floorLight);
  mesh.box([-2.22,-2.58,-26],[0.22,3.72,16.2],wallShade,frame);
  mesh.box([2.22,-2.58,-26],[0.22,3.72,16.2],wall,frame);
  mesh.box([0,-0.68,-26],[4.44,0.20,16.2],ceiling,frame);
  for(const side of [-1,1]){
    mesh.box([side*2.075,-4.12,-26],[0.06,0.22,16],frame);
    for(let i=0;i<4;i++){
      const z=-20-i*4.2;
      mesh.box([side*1.98,-0.84,z],[0.12,0.07,1.22],strip,stripBlue);
      mesh.box([side*2.08,-1.28,z],[0.035,0.40,0.10],screenGlow);
    }
  }
  for(let i=0;i<4;i++){
    mesh.box([0,-0.82,-20-i*4.1],[2.0,0.08,0.58],strip,stripBlue);
  }
  // Sala final: piso blanco, paredes sanitarias, techo modular y acceso desde el corredor.
  mesh.box([0,-4.43,-44.5],[18.0,0.22,20.0],floorLight,wallShade);
  mesh.box([-9.0,-2.62,-44.5],[0.30,3.72,20.0],wall,wallShade);
  mesh.box([9.0,-2.62,-44.5],[0.30,3.72,20.0],wall,wallShade);
  mesh.box([0,-2.62,-54.5],[18.0,3.72,0.30],wall,wallShade);
  // Pared frontal segmentada para dejar el acceso de seguridad al laboratorio.
  mesh.box([-5.85,-2.62,-34.5],[6.30,3.72,0.30],wall,wallShade);
  mesh.box([5.85,-2.62,-34.5],[6.30,3.72,0.30],wall,wallShade);
  mesh.box([-3.0,-0.83,-34.5],[3.9,0.10,0.38],frame);
  mesh.box([3.0,-0.83,-34.5],[3.9,0.10,0.38],frame);
  mesh.box([-2.55,-2.58,-34.5],[0.18,3.72,0.34],frame,wallShade);
  mesh.box([2.55,-2.58,-34.5],[0.18,3.72,0.34],frame,wallShade);
  mesh.box([0,-0.70,-44.5],[18.0,0.20,20.0],ceiling,wall);
  // Paneles lumínicos de techo y líneas de luz perimetrales.
  for(let x=-6;x<=6;x+=4){
    for(const z of [-39,-44,-49]){
      mesh.box([x,-0.565,z],[2.25,0.045,1.55],strip,stripBlue);
    }
  }
  for(const side of [-1,1]){
    mesh.box([side*8.72,-1.08,-44.5],[0.055,0.16,17.5],strip,stripBlue);
  }
  // Bancadas de investigación laterales y equipos de análisis.
  for(const side of [-1,1]){
    mesh.box([side*6.75,-3.48,-45.0],[3.25,0.22,10.2],metal,dark);
    mesh.box([side*6.75,-3.22,-45.0],[3.38,0.20,10.3],wallShade,wall);
    for(let i=0;i<3;i++){
      const z=-41.7-i*3.0;
      mesh.box([side*6.78,-2.78,z],[1.35,0.92,0.14],console,dark);
      mesh.box([side*6.78,-2.72,z+0.085],[1.10,0.58,0.025],screen,screenGlow);
      for(let j=0;j<3;j++)mesh.box([side*(6.30+j*.34),-3.07,z+0.11],[0.12,0.045,0.025],j===0?screenGlow:metal);
    }
  }
  // Isla central de trabajo, instrumental y bandejas de muestras.
  mesh.box([0,-3.43,-45.1],[4.55,0.24,2.25],metal,dark);
  mesh.box([0,-3.25,-45.1],[4.42,0.15,2.10],wallShade,wall);
  for(let i=0;i<4;i++){
    const x=-1.48+i*.98;
    mesh.box([x,-3.03,-45.1],[0.52,0.22,0.58],screen,dark);
    mesh.box([x,-2.90,-45.1],[0.32,0.035,0.38],screenGlow);
  }
  // Contenedores de muestras y cápsulas de observación.
  for(const x of [-3.65,3.65]){
    mesh.box([x,-3.28,-50.2],[1.48,0.25,1.32],metal,dark);
    mesh.box([x,-1.95,-50.2],[1.12,2.45,0.10],glass,wall);
    mesh.box([x,-1.95,-50.2],[0.82,2.18,0.08],pod,glass);
    mesh.torusXY(x,-2.95,-50.12,0.53,0.055,screenGlow);
    mesh.torusXY(x,-0.98,-50.12,0.53,0.055,metal);
    mesh.sphere(x,-1.87,-50.17,0.31,hex("#a8bac0"),14,9);
  }
  // Armario de instrumental y paneles de control en la pared de fondo.
  for(let i=0;i<4;i++){
    const x=-5.4+i*3.6;
    mesh.box([x,-2.42,-54.28],[2.25,2.20,0.16],console,frame);
    mesh.box([x,-2.12,-54.17],[1.82,1.18,0.035],screen,screenGlow);
    mesh.box([x,-3.08,-54.16],[1.36,0.08,0.03],metal);
    for(let j=0;j<4;j++)mesh.sphere(x-0.54+j*.36,-3.30,-54.12,0.065,j===1?screenGlow:strip,7,5);
  }
  // Muebles auxiliares: fregadero, carro de instrumental y estantes.
  mesh.box([-5.9,-3.47,-38.7],[3.0,0.20,1.35],metal,dark);
  mesh.box([-5.9,-3.31,-38.7],[2.85,0.12,1.22],wall,wallShade);
  mesh.box([5.8,-3.44,-38.8],[1.45,0.18,1.18],metal,dark);
  mesh.box([5.8,-2.66,-38.8],[1.30,1.36,0.12],wallShade,frame);
  for(let i=0;i<3;i++)mesh.box([5.8,-3.10+i*.42,-38.71],[1.12,0.035,0.10],screenGlow);
  // Señalética luminosa y marcos que hacen reconocible el acceso de laboratorio.
  mesh.box([0,-0.88,-35.0],[2.25,0.12,0.20],strip,stripBlue);
  mesh.box([0,-1.22,-35.05],[1.38,0.065,0.12],screen,screenGlow);
  return mesh;
}

const CAMPING_BASEMENT_LAB_COLLIDERS=[
  {x:-6.75,z:-45.0,halfX:1.92,halfZ:5.35},
  {x:6.75,z:-45.0,halfX:1.92,halfZ:5.35},
  {x:0,z:-45.1,halfX:2.42,halfZ:1.32},
  {x:-3.65,z:-50.2,halfX:0.92,halfZ:0.92},
  {x:3.65,z:-50.2,halfX:0.92,halfZ:0.92},
  {x:-5.9,z:-38.7,halfX:1.72,halfZ:0.85},
  {x:5.8,z:-38.8,halfX:0.88,halfZ:0.82},
] as const;

function findCampingBasementAnchor(obstacles:CampingObstacle[]) {
  let best={x:CAMPING_CABIN_ANCHOR.x,z:CAMPING_CABIN_ANCHOR.z-CAMPING_CABIN_HALF_DEPTH-8};
  let bestScore=-Infinity;
  for(let z=CAMPING_CABIN_ANCHOR.z-CAMPING_CABIN_HALF_DEPTH-5;z>=-258;z-=1.25){
    for(let x=CAMPING_CABIN_ANCHOR.x-14;x<=CAMPING_CABIN_ANCHOR.x+14;x+=1.25){
      const backDistance=Math.hypot(x-CAMPING_CABIN_ANCHOR.x,z-(CAMPING_CABIN_ANCHOR.z-CAMPING_CABIN_HALF_DEPTH));
      if(backDistance<5.4||backDistance>30)continue;
      if(campingMountainElevation(x,z)>0.25||campingTerrainSlope(x,z)>0.54)continue;
      let clearance=18;
      for(const obstacle of obstacles){
        clearance=Math.min(clearance,Math.hypot(x-obstacle.x,z-obstacle.z)-obstacle.radius);
      }
      const score=clearance*2.1-backDistance*0.24;
      if(score>bestScore){bestScore=score;best={x,z};}
    }
  }
  return best;
}


// Vegetación decorativa estática, combinada en una sola malla de bajo costo.
function buildCampingWildflowers(
  obstacles: CampingObstacle[] = [],
  trees: Array<{x:number;z:number;height:number}> = [],
) {
  const mesh = new MeshBuilder();
  const random = randomSource(76123);
  const sites: Array<{x:number;z:number;radius:number}> = [];
  const lupinColors: V3[][] = [
    [hex("#6751a3"),hex("#8a72bb"),hex("#b2a2d5"),hex("#ded4eb")],
    [hex("#4d6f9e"),hex("#6e91bb"),hex("#a1b9d7"),hex("#d4e0e9")],
    [hex("#79548e"),hex("#a276b0"),hex("#c2a5d0"),hex("#e2d4e4")],
  ];
  const flowers = [
    {petal:hex("#a58bc5"),center:hex("#e2c477"),leaf:hex("#59734d")},
    {petal:hex("#e0bf69"),center:hex("#9b7545"),leaf:hex("#60764e")},
    {petal:hex("#e4dfd0"),center:hex("#c5a45d"),leaf:hex("#526e4a")},
    {petal:hex("#d18da0"),center:hex("#d3ae70"),leaf:hex("#61784e")},
    {petal:hex("#8e7ab0"),center:hex("#e0c47b"),leaf:hex("#4f6949")},
    {petal:hex("#9eb8ce"),center:hex("#d8bd78"),leaf:hex("#58734b")},
  ];

  const clearSite = (x:number,z:number,radius:number) => {
    if(x < -232 || x > 232 || z > 18 || z < -238) return false;
    if(campingMountainElevation(x,z)>4.2 || campingTerrainSlope(x,z)>0.48) return false;
    const riverWidth=12.2+Math.sin(x*0.023)*1.25;
    if(Math.abs(z-campingRiverCenter(x))-riverWidth<2.4) return false;
    if(z>-94 && z<14){
      const pathWidth=4.25+smooth(27,45,-z)*1.8;
      if(Math.abs(x-campingPathCenter(z))<pathWidth+1.8) return false;
      if(z>-62 && z<-33 && Math.abs(x)<12.2) return false;
    }
    if(isCampingAccessTrail(x,z,5.3) || isCampingBridgeAccess(x,z,8.2)) return false;
    if(isCampingTentClearing(x,z,18.5)) return false;
    for(const obstacle of obstacles){
      const dx=x-obstacle.x,dz=z-obstacle.z;
      const gap=obstacle.radius+radius+0.32;
      if(dx*dx+dz*dz<gap*gap) return false;
    }
    for(const site of sites){
      const dx=x-site.x,dz=z-site.z;
      const gap=site.radius+radius+0.62;
      if(dx*dx+dz*dz<gap*gap) return false;
    }
    return true;
  };

  const floret=(x:number,y:number,z:number,r:number,color:V3,phase:number)=>{
    const root:V3=[x,y-0.006,z];
    for(let p=0;p<4;p++){
      const a=phase+p*Math.PI*0.5,dx=Math.cos(a),dz=Math.sin(a);
      const sx=-dz*r*0.34,sz=dx*r*0.34;
      const tip:V3=[x+dx*r,y+0.008,z+dz*r];
      const left:V3=[x+dx*r*0.52+sx,y+0.022,z+dz*r*0.52+sz];
      const right:V3=[x+dx*r*0.52-sx,y+0.022,z+dz*r*0.52-sz];
      mesh.triangle(root,left,tip,color);
      mesh.triangle(root,tip,right,color);
    }
  };

  const addLupin=(x:number,z:number,height:number,palette:V3[],phase:number)=>{
    const y=campingGroundHeight(x,z)+0.018;
    mesh.cone(x,y,z,0.014,height*0.79,4,hex("#52704a"),hex("#6d8458"));
    // Hojas palmadas, con siete folíolos estrechos en cada uno de dos niveles.
    for(let tier=0;tier<2;tier++){
      const hy=y+height*(0.20+tier*0.18);
      const length=(0.20+random()*0.045)*(tier===0?1:0.86);
      const colors=[hex("#58764d"),hex("#668153"),hex("#476844")];
      const leafColor=colors[(tier+Math.floor(random()*3))%3]!;
      for(let j=0;j<7;j++){
        const a=phase+tier*0.38+j/7*Math.PI*2,dx=Math.cos(a),dz=Math.sin(a);
        const sx=-dz*0.027,sz=dx*0.027;
        const hub:V3=[x+dx*0.018,hy,z+dz*0.018];
        const shoulder:V3=[x+dx*length*0.54,hy+0.014,z+dz*length*0.54];
        const tip:V3=[x+dx*length,hy+0.026,z+dz*length];
        mesh.triangle(hub,[shoulder[0]+sx,shoulder[1],shoulder[2]+sz],tip,leafColor);
        mesh.triangle(hub,tip,[shoulder[0]-sx,shoulder[1],shoulder[2]-sz],leafColor);
      }
    }
    // Racimo floral vertical con flores lilas, violetas, azules y algunos ápices pálidos.
    for(let bloom=0;bloom<9;bloom++){
      const t=bloom/8;
      const bx=x+Math.sin(phase+bloom*0.82)*0.018;
      const bz=z+Math.cos(phase+bloom*0.82)*0.018;
      const by=y+height*(0.48+t*0.40);
      const color=bloom===8 && random()>0.38?palette[3]!:palette[bloom%3]!;
      floret(bx,by,bz,(0.088-t*0.022)*(0.9+random()*0.2),color,phase+bloom*0.31);
    }
  };

  const addFlower=(x:number,z:number,palette:{petal:V3;center:V3;leaf:V3})=>{
    const y=campingGroundHeight(x,z)+0.016;
    const stem=0.19+random()*0.13;
    mesh.cone(x,y,z,0.008,stem,4,hex("#55734a"),hex("#6b8455"));
    for(let leaf=0;leaf<2;leaf++){
      const a=random()*Math.PI*2,dx=Math.cos(a),dz=Math.sin(a);
      const base:V3=[x,y+stem*0.28,z];
      const shoulder:V3=[x+dx*0.095,y+stem*0.38,z+dz*0.095];
      const tip:V3=[x+dx*0.18,y+stem*0.32,z+dz*0.18];
      const sx=-dz*0.022,sz=dx*0.022;
      mesh.triangle(base,[shoulder[0]+sx,shoulder[1],shoulder[2]+sz],tip,palette.leaf);
      mesh.triangle(base,tip,[shoulder[0]-sx,shoulder[1],shoulder[2]-sz],palette.leaf);
    }
    const by=y+stem,r=0.068+random()*0.024,count=4+Math.floor(random()*3),phase=random()*Math.PI*2;
    const center:V3=[x,by+0.006,z];
    for(let p=0;p<count;p++){
      const a=phase+p/count*Math.PI*2,dx=Math.cos(a),dz=Math.sin(a);
      const sx=-dz*r*0.31,sz=dx*r*0.31;
      const tip:V3=[x+dx*r,by,z+dz*r];
      const left:V3=[x+dx*r*0.48+sx,by+0.014,z+dz*r*0.48+sz];
      const right:V3=[x+dx*r*0.48-sx,by+0.014,z+dz*r*0.48-sz];
      mesh.triangle(center,left,tip,palette.petal);
      mesh.triangle(center,tip,right,palette.petal);
    }
    mesh.triangle([x-0.009,by+0.012,z],[x,by+0.018,z+0.009],[x+0.009,by+0.012,z],palette.center);
  };

  const addGreenSprig=(x:number,z:number)=>{
    const y=campingGroundHeight(x,z)+0.014;
    const greens=[hex("#526f49"),hex("#668052"),hex("#71865a")];
    for(let leaf=0;leaf<5;leaf++){
      const a=leaf/5*Math.PI*2+random()*0.12,dx=Math.cos(a),dz=Math.sin(a);
      const length=0.12+random()*0.055;
      const root:V3=[x,y+0.012,z];
      const mid:V3=[x+dx*length*0.56,y+0.055,z+dz*length*0.56];
      const tip:V3=[x+dx*length,y+0.105+random()*0.035,z+dz*length];
      const sx=-dz*0.022,sz=dx*0.022;
      const color=greens[Math.floor(random()*greens.length)]!;
      mesh.triangle(root,[mid[0]+sx,mid[1],mid[2]+sz],tip,color);
      mesh.triangle(root,tip,[mid[0]-sx,mid[1],mid[2]-sz],color);
    }
  };

  let lupinGroups=0,lupinPlants=0;
  const MAX_LUPIN_GROUPS=34,MAX_LUPIN_PLANTS=84;
  const addLupinGroup=(x:number,z:number)=>{
    const radius=1.42;
    if(lupinGroups>=MAX_LUPIN_GROUPS || lupinPlants>=MAX_LUPIN_PLANTS || !clearSite(x,z,radius)) return false;
    sites.push({x,z,radius});
    const count=Math.min(MAX_LUPIN_PLANTS-lupinPlants,random()>0.18?(random()>0.64?3:2):1);
    const palette=lupinColors[Math.floor(random()*lupinColors.length)]!;
    const offsets: Array<[number,number]> = count===3
      ? [[-0.43,0.18],[0.43,0.14],[0,-0.46]]
      : count===2 ? [[-0.38,0.08],[0.40,-0.14]] : [[0,0]];
    for(let i=0;i<count;i++){
      const [ox,oz]=offsets[i]!;
      addLupin(x+ox,z+oz,0.96+random()*0.24,palette,random()*Math.PI*2);
      lupinPlants++;
    }
    lupinGroups++;
    return true;
  };

  // Después de cruzar la pasarela hay un claro propio de chochos: grupos visibles
  // en la margen opuesta, separados del acceso para no tapar el paso.
  let farBankLupinGroups=0;
  for(let attempt=0;attempt<1100 && farBankLupinGroups<20 && lupinGroups<MAX_LUPIN_GROUPS;attempt++){
    const x=-8+random()*100;
    const z=campingRiverCenter(x)-(34+random()*48);
    if(addLupinGroup(x,z)) farBankLupinGroups++;
  }

  // Otros grupos acompañan algunos pinos y claros del resto del camping.
  for(let i=0;i<trees.length && lupinGroups<28;i++){
    if(random()>0.36) continue;
    const tree=trees[i]!,angle=random()*Math.PI*2,distance=3.25+random()*0.75;
    addLupinGroup(tree.x+Math.cos(angle)*distance,tree.z+Math.sin(angle)*distance);
  }
  for(let attempt=0;attempt<360 && lupinGroups<MAX_LUPIN_GROUPS;attempt++){
    addLupinGroup(-216+random()*432,12-random()*222);
  }

  let flowerGroups=0,flowerCount=0;
  const MAX_FLOWER_COUNT=280;
  const riverHalfWidth=(x:number)=>12.2+Math.sin(x*0.023)*1.25;
  const bridgeCenter=campingRiverCenter(32);
  let riverFlowerGroups=0;

  // Flores silvestres en franjas a los dos costados de la orilla.
  // Se evita el corredor de la pasarela y se mantienen libres el río y sus accesos.
  for(let attempt=0;attempt<1800 && riverFlowerGroups<48 && flowerCount<248;attempt++){
    const x=-210+random()*420;
    const side=riverFlowerGroups%2===0?-1:1;
    const bankOffset=riverHalfWidth(x)+8.5+random()*4.5;
    const z=campingRiverCenter(x)+side*bankOffset;
    if(Math.abs(x-32)<13 && Math.abs(z-bridgeCenter)<36) continue;
    const radius=1.28;
    if(!clearSite(x,z,radius)) continue;
    sites.push({x,z,radius});
    const count=Math.min(248-flowerCount,4+Math.floor(random()*3));
    for(let i=0;i<count;i++){
      const a=random()*Math.PI*2,d=0.18+random()*0.82;
      addFlower(x+Math.cos(a)*d,z+Math.sin(a)*d,flowers[Math.floor(random()*flowers.length)]!);
      flowerCount++;
    }
    if(riverFlowerGroups%2===0){
      const a=random()*Math.PI*2;
      addGreenSprig(x+Math.cos(a)*0.56,z+Math.sin(a)*0.56);
    }
    riverFlowerGroups++;
    flowerGroups++;
  }

  // Unos pocos ramilletes aislados completan los claros sin quitar protagonismo a la ribera.
  const backgroundFlowerTarget=riverFlowerGroups+8;
  for(let attempt=0;attempt<520 && flowerGroups<backgroundFlowerTarget && flowerCount<MAX_FLOWER_COUNT;attempt++){
    const x=-218+random()*436,z=14-random()*218,radius=0.98;
    if(!clearSite(x,z,radius)) continue;
    sites.push({x,z,radius});
    const count=Math.min(MAX_FLOWER_COUNT-flowerCount,3+Math.floor(random()*3));
    for(let i=0;i<count;i++){
      const a=random()*Math.PI*2,d=0.16+random()*0.74;
      addFlower(x+Math.cos(a)*d,z+Math.sin(a)*d,flowers[Math.floor(random()*flowers.length)]!);
      flowerCount++;
    }
    if(flowerGroups%2===0){
      const a=random()*Math.PI*2;
      addGreenSprig(x+Math.cos(a)*0.48,z+Math.sin(a)*0.48);
    }
    flowerGroups++;
  }
  // Pastos cortos en claros abiertos: la malla comparte el viento de las flores y no cambia colisiones.
  let grassTufts=0;
  for(let attempt=0;attempt<1250&&grassTufts<112;attempt++){
    const x=-220+random()*440,z=12-random()*226;
    if(!clearSite(x,z,0.42)) continue;
    const y=campingGroundHeight(x,z)+0.012;
    const blades=3+(grassTufts%2);
    for(let blade=0;blade<blades;blade++){
      const angle=blade/blades*Math.PI*2+random()*0.24;
      const length=0.17+random()*0.16;
      const dx=Math.cos(angle),dz=Math.sin(angle),sideX=-dz*0.035,sideZ=dx*0.035;
      const root:V3=[x+dx*0.035,y,z+dz*0.035];
      const tip:V3=[x+dx*length,y+0.22+random()*0.17,z+dz*length];
      const mid:V3=[x+dx*length*0.52,y+0.11,z+dz*length*0.52];
      const color=hex(grassTufts%3===0?"#668057":grassTufts%3===1?"#788b5d":"#526f4e");
      mesh.triangle(root,[mid[0]+sideX,mid[1],mid[2]+sideZ],tip,color);
      mesh.triangle(root,tip,[mid[0]-sideX,mid[1],mid[2]-sideZ],color);
    }
    sites.push({x,z,radius:0.42});
    grassTufts++;
  }
  return mesh;
}

function buildCarTrunkWell() {
  const well = new MeshBuilder();
  well.box([0, 0.817, 1.68], [1.36, 0.045, 0.88], hex("#10171c"));
  well.box([-0.67, 0.92, 1.68], [0.09, 0.20, 0.9], hex("#303a40"));
  well.box([0.67, 0.92, 1.68], [0.09, 0.20, 0.9], hex("#303a40"));
  well.box([0, 0.92, 2.08], [1.34, 0.20, 0.08], hex("#39434a"));
  well.box([0, 0.91, 1.28], [1.30, 0.17, 0.07], hex("#303a40"));
  return well;
}

function buildCarTrunkLid() {
  const lid = new MeshBuilder();
  lid.box([0, 0.91, 1.88], [1.47, 0.105, 0.67], hex("#202c33"), hex("#4b5960"));
  lid.box([0, 0.964, 1.87], [1.18, 0.018, 0.47], hex("#303d43"));
  lid.beam([-0.63, 0.84, 1.58], [-0.63, 0.98, 1.58], 0.055, hex("#8a9698"));
  lid.beam([0.63, 0.84, 1.58], [0.63, 0.98, 1.58], 0.055, hex("#8a9698"));
  return lid;
}

function buildCampingWoodPile() {
  const wood = new MeshBuilder();
  wood.beam([-0.72,0.10,-0.22],[0.48,0.14,0.26],0.16,hex("#624631"));
  wood.beam([-0.58,0.17,0.25],[0.63,0.11,-0.24],0.145,hex("#79563a"));
  wood.beam([-0.34,0.24,-0.27],[0.36,0.22,0.28],0.125,hex("#503a2b"));
  wood.beam([-0.48,0.12,0.02],[0.08,0.31,0.08],0.085,hex("#8a6747"));
  wood.beam([0.08,0.13,-0.12],[0.65,0.24,0.18],0.075,hex("#9a7650"));
  wood.beam([-0.63,0.19,0.27],[-0.82,0.34,0.39],0.055,hex("#59402f"));
  wood.beam([0.41,0.18,-0.22],[0.72,0.34,-0.34],0.052,hex("#735238"));
  wood.ellipsoid(-0.72,0.10,-0.22,0.075,0.075,0.075,hex("#b08a60"),7,4);
  wood.ellipsoid(0.48,0.14,0.26,0.075,0.075,0.075,hex("#a98258"),7,4);
  return wood;
}
function buildCampingFirewood() {
  const wood = new MeshBuilder();
  wood.beam([-0.54,0.10,-0.28],[0.52,0.12,0.28],0.17,hex("#573e2e"));
  wood.beam([-0.52,0.11,0.28],[0.52,0.12,-0.28],0.17,hex("#78553a"));
  wood.beam([-0.36,0.23,0],[0.38,0.22,0],0.135,hex("#634630"));
  wood.beam([0,0.20,-0.34],[0,0.20,0.34],0.12,hex("#8a6341"));
  wood.ellipsoid(-0.54,0.10,-0.28,0.08,0.08,0.08,hex("#a07a52"),7,4);
  wood.ellipsoid(0.52,0.12,0.28,0.08,0.08,0.08,hex("#a07a52"),7,4);
  return wood;
}
function buildCampingFireFlames() {
  const flame = new MeshBuilder();
  flame.cone(0,0.13,0,0.34,1.08,8,hex("#d94b1f"));
  flame.cone(-0.045,0.16,0.015,0.255,0.91,8,hex("#f17a24"));
  flame.cone(0.035,0.17,-0.025,0.17,0.72,7,hex("#ffc34a"));
  flame.cone(-0.23,0.10,0.035,0.15,0.58,7,hex("#e85a22"));
  flame.cone(0.22,0.09,-0.025,0.14,0.62,7,hex("#ed7428"));
  flame.ellipsoid(0,0.36,0,0.19,0.31,0.16,hex("#ffb33f"),9,6);
  return flame;
}
function buildCampingFireEmber() {
  const ember = new MeshBuilder();
  ember.sphere(0,0,0,0.052,hex("#ffc36a"),8,5);
  return ember;
}
function buildCampingFireSmoke() {
  const smoke = new MeshBuilder();
  smoke.ellipsoid(0,0,0,0.16,0.21,0.15,hex("#89909a"),8,5);
  return smoke;
}
function buildCampingChair() {
  const chair = new MeshBuilder();
  const frame = hex("#353d40"), frameLight = hex("#687176");
  const fabric = hex("#687b76"), fabricLight = hex("#89968a"), seams = hex("#c1b397");
  // Asiento y respaldo de tela tensada, orientados hacia el frente local (-Z).
  chair.quad([-0.38,0.55,-0.34],[-0.38,0.55,0.34],[0.38,0.55,0.34],[0.38,0.55,-0.34],fabric);
  chair.quad([-0.38,0.59,0.30],[-0.38,1.18,0.50],[0.38,1.18,0.50],[0.38,0.59,0.30],fabricLight);
  chair.beam([-0.38,0.56,-0.32],[-0.38,1.15,0.50],0.045,frame);
  chair.beam([0.38,0.56,-0.32],[0.38,1.15,0.50],0.045,frame);
  // Patas cruzadas y travesaños plegables.
  for (const side of [-1,1]) {
    chair.beam([side*0.34,0.52,-0.30],[side*0.43,0.045,0.40],0.045,frame);
    chair.beam([side*0.34,0.52,0.30],[side*0.43,0.045,-0.40],0.045,frameLight);
    chair.beam([side*0.39,0.05,-0.39],[side*0.39,0.05,0.39],0.055,frame);
    chair.beam([side*0.34,0.72,-0.12],[side*0.34,0.72,0.40],0.055,frame);
    chair.beam([side*0.34,0.72,0.40],[side*0.34,0.79,0.49],0.055,frame);
    chair.beam([side*0.34,0.73,-0.28],[side*0.34,0.73,0.10],0.035,seams);
  }
  chair.beam([-0.38,1.15,0.50],[0.38,1.15,0.50],0.045,frame);
  chair.beam([-0.38,0.57,-0.34],[0.38,0.57,-0.34],0.035,seams);
  return chair;
}

function buildCampingRestHands() {
  const hands = new MeshBuilder();
  const sleeve = hex("#343d43"), sleeveLight = hex("#59666c");
  const skin = hex("#bd8e70"), skinLight = hex("#d4a487"), skinShadow = hex("#986d56");
  for (const side of [-1, 1]) {
    const palmX = side === 1 ? 0.17 : -0.33;
    const elbowX = side === 1 ? 0.43 : -0.52;
    hands.beam([side * 0.82, -0.79, 0.02], [elbowX, -0.54, 0.29], 0.225, sleeve);
    hands.beam([elbowX, -0.54, 0.29], [palmX, -0.45, 0.43], 0.145, skin);
    hands.beam([side * 0.75, -0.72, 0.10], [elbowX + side * 0.035, -0.51, 0.32], 0.018, sleeveLight);
    hands.ellipsoid(palmX, -0.425, 0.515, 0.122, 0.078, 0.112, skin, 11, 7);
    hands.ellipsoid(palmX, -0.427, 0.578, 0.082, 0.044, 0.045, skinLight, 9, 5);
    for (let finger = 0; finger < 4; finger++) {
      const spread = (finger - 1.5) * 0.046;
      const base: V3 = [palmX + spread, -0.414, 0.578];
      const middle: V3 = [palmX + spread * 1.08 - side * 0.009, -0.458, 0.638];
      const tip: V3 = [palmX + spread * 1.12 - side * 0.014, -0.505 + Math.abs(finger - 1.5) * 0.009, 0.665];
      hands.beam(base, middle, 0.031, skin);
      hands.ellipsoid(middle[0], middle[1], middle[2], 0.018, 0.019, 0.021, skinLight, 7, 5);
      hands.beam(middle, tip, 0.025, skinLight);
      hands.ellipsoid(tip[0], tip[1], tip[2], 0.014, 0.015, 0.017, skin, 7, 5);
    }
    const thumbBase: V3 = [palmX - side * 0.075, -0.405, 0.535];
    const thumbTip: V3 = [palmX - side * 0.13, -0.466, 0.604];
    hands.beam(thumbBase, thumbTip, 0.047, skin);
    hands.ellipsoid(thumbTip[0], thumbTip[1], thumbTip[2], 0.029, 0.027, 0.032, skinLight, 8, 5);
    hands.beam([palmX - 0.055, -0.49, 0.545], [palmX + 0.055, -0.49, 0.545], 0.012, skinShadow);
  }
  return hands;
}

function buildCampingPinchHand() {
  const hand = new MeshBuilder();
  const skin = hex("#bd8e70"), skinLight = hex("#d4a487"), sleeve = hex("#343d43");
  hand.beam([0,-0.19,-0.05],[0,-0.105,0.005],0.115,sleeve);
  hand.ellipsoid(0,-0.075,0.018,0.105,0.065,0.092,skin,11,7);
  // Índice: se curva hacia el punto de pinza desde arriba.
  hand.beam([-0.055,-0.055,0.052],[-0.038,-0.002,0.102],0.033,skin);
  hand.ellipsoid(-0.038,-0.002,0.102,0.019,0.018,0.021,skinLight,7,5);
  hand.beam([-0.038,-0.002,0.102],[-0.012,0.012,0.116],0.026,skinLight);
  // Pulgar: se opone al índice sin atravesar el material.
  hand.beam([0.063,-0.082,0.038],[0.044,-0.025,0.089],0.042,skin);
  hand.ellipsoid(0.044,-0.025,0.089,0.024,0.022,0.025,skinLight,8,5);
  hand.beam([0.044,-0.025,0.089],[0.012,0.006,0.112],0.030,skin);
  // Dos dedos restantes, plegados sobre la palma.
  hand.beam([-0.03,-0.10,0.075],[0.005,-0.075,0.112],0.025,skin);
  hand.beam([0.005,-0.075,0.112],[0.031,-0.09,0.103],0.022,skinLight);
  hand.beam([0.014,-0.12,0.069],[0.048,-0.11,0.095],0.023,skin);
  return hand;
}

function buildCampingCaseContents() {
  const contents = new MeshBuilder();
  const stem = hex("#766b3d");
  const stemLight = hex("#a09155");
  const leafDark = hex("#294d30");
  const leafMid = hex("#426b38");
  const leafLight = hex("#668b45");
  const budCore = [hex("#496c36"), hex("#587b3c"), hex("#3e6031"), hex("#688848")];
  const pistil = hex("#d1aa6d");

  const buds = [
    { x: -0.041, y: -0.010, z: -0.034, baseX: -0.004, baseZ: -0.006, size: 0.92 },
    { x: 0.040, y: -0.008, z: -0.030, baseX: 0.004, baseZ: -0.004, size: 0.88 },
    { x: -0.036, y: -0.009, z: 0.035, baseX: -0.002, baseZ: 0.006, size: 0.90 },
    { x: 0.038, y: -0.008, z: 0.034, baseX: 0.003, baseZ: 0.006, size: 0.86 },
  ];

  const addLeaf = (x: number, y: number, z: number, dx: number, dz: number, tone: V3) => {
    const length = Math.hypot(dx, dz) || 1;
    const tipX = x + dx;
    const tipZ = z + dz;
    contents.beam([x, y, z], [tipX, y + 0.004, tipZ], 0.0045, leafDark);
    contents.ellipsoid(
      x + dx * 0.52,
      y + 0.004,
      z + dz * 0.52,
      Math.max(0.006, Math.abs(dx) * 0.63),
      0.0055,
      Math.max(0.006, Math.abs(dz) * 0.72),
      tone,
      8,
      4,
    );
    contents.beam(
      [x + dx * 0.12, y + 0.008, z + dz * 0.12],
      [x + dx * 0.86, y + 0.009, z + dz * 0.86],
      0.0018,
      leafLight,
    );
    void length;
  };

  buds.forEach((bud, index) => {
    const branchStart: V3 = [bud.baseX, -0.040, bud.baseZ];
    const branchMiddle: V3 = [
      bud.baseX + (bud.x - bud.baseX) * 0.58,
      -0.021,
      bud.baseZ + (bud.z - bud.baseZ) * 0.58,
    ];
    const branchEnd: V3 = [bud.x - (bud.x - bud.baseX) * 0.17, -0.012, bud.z - (bud.z - bud.baseZ) * 0.17];

    // Ramita fina visible debajo de cada flor, con dos nudos laterales.
    contents.beam(branchStart, branchMiddle, 0.008, stem);
    contents.beam(branchMiddle, branchEnd, 0.006, stemLight);
    const leafSide = index % 2 === 0 ? 1 : -1;
    addLeaf(
      branchStart[0] + (branchMiddle[0] - branchStart[0]) * 0.34,
      -0.028,
      branchStart[2] + (branchMiddle[2] - branchStart[2]) * 0.34,
      leafSide * 0.017,
      -leafSide * 0.012,
      leafMid,
    );
    addLeaf(
      branchMiddle[0],
      -0.020,
      branchMiddle[2],
      -leafSide * 0.012,
      leafSide * 0.014,
      leafDark,
    );

    // Núcleo compacto y pequeñas brácteas superpuestas para evitar el aspecto de una esfera lisa.
    const radius = bud.size;
    contents.ellipsoid(bud.x, bud.y, bud.z, 0.018 * radius, 0.020 * radius, 0.016 * radius, budCore[index % budCore.length]!, 9, 6);
    for (let lobe = 0; lobe < 7; lobe++) {
      const angle = lobe * 2.399 + index * 0.47;
      const ring = lobe % 2 === 0 ? 0.0105 : 0.0085;
      const x = bud.x + Math.cos(angle) * ring * radius;
      const y = bud.y + Math.sin(angle * 1.3) * 0.009 * radius;
      const z = bud.z + Math.sin(angle) * ring * 0.82 * radius;
      const tone = budCore[(index + lobe + 1) % budCore.length]!;
      contents.ellipsoid(x, y, z, 0.010 * radius, 0.011 * radius, 0.009 * radius, tone, 7, 5);
    }
    for (let tip = 0; tip < 4; tip++) {
      const angle = tip * Math.PI * 0.5 + index * 0.36;
      contents.ellipsoid(
        bud.x + Math.cos(angle) * 0.010,
        bud.y + 0.012 + (tip % 2) * 0.002,
        bud.z + Math.sin(angle) * 0.009,
        0.0028,
        0.0065,
        0.0028,
        pistil,
        6,
        4,
      );
    }
    // Un pequeño brote claro en la unión de la rama y el cogollo.
    contents.ellipsoid(branchEnd[0], branchEnd[1], branchEnd[2], 0.006, 0.006, 0.006, leafLight, 7, 4);
  });
  return contents;
}

function buildCampingHerbPinch() {
  const herb = new MeshBuilder();
  const stem = hex("#857648");
  const green = hex("#54783a");
  const greenLight = hex("#78984a");
  const budCore = hex("#4d7037");
  const pistil = hex("#d4b174");

  // La pieza que se retira de la latita tiene una ramita reconocible y una flor compacta.
  herb.beam([-0.050, -0.039, -0.006], [0.026, 0.012, 0.004], 0.009, stem);
  herb.beam([-0.016, -0.016, -0.002], [-0.041, 0.008, 0.010], 0.0055, green);
  herb.ellipsoid(-0.030, 0.004, 0.010, 0.017, 0.006, 0.009, greenLight, 8, 4);
  herb.beam([0.004, -0.001, 0.002], [0.026, -0.019, -0.012], 0.0048, green);
  herb.ellipsoid(0.017, -0.012, -0.006, 0.014, 0.005, 0.007, green, 8, 4);

  herb.ellipsoid(0.040, 0.023, 0.005, 0.024, 0.027, 0.021, budCore, 9, 6);
  for (let lobe = 0; lobe < 8; lobe++) {
    const angle = lobe * 2.399;
    herb.ellipsoid(
      0.040 + Math.cos(angle) * 0.012,
      0.023 + Math.sin(angle * 1.2) * 0.010,
      0.005 + Math.sin(angle) * 0.011,
      0.011,
      0.012,
      0.010,
      lobe % 2 === 0 ? green : greenLight,
      7,
      5,
    );
  }
  for (let tip = 0; tip < 4; tip++) {
    const angle = tip * Math.PI * 0.5;
    herb.ellipsoid(
      0.040 + Math.cos(angle) * 0.014,
      0.038 + (tip % 2) * 0.003,
      0.005 + Math.sin(angle) * 0.013,
      0.0028,
      0.0065,
      0.0028,
      pistil,
      6,
      4,
    );
  }
  return herb;
}

function buildCampingBong() {
  const bong = new MeshBuilder();
  const glass = hex("#8fc4c2"), glassDark = hex("#5e989d"), water = hex("#74c4d0"), waterLight = hex("#b2e7df");
  const inner = hex("#263d3e");
  bong.ellipsoid(0,-0.12,0,0.15,0.145,0.125,glass,16,10);
  bong.beam([0,-0.11,0],[0,0.292,0],0.071,glass);
  bong.beam([0.015,-0.04,0.012],[-0.065,-0.205,0.012],0.024,glassDark);
  bong.ellipsoid(0,-0.178,0.018,0.125,0.035,0.098,water,12,7);
  bong.beam([-0.105,-0.155,0.085],[0.105,-0.155,0.085],0.012,waterLight);
  bong.beam([0.045,-0.025,0],[0.175,0.045,0],0.046,glassDark);
  bong.ellipsoid(0.205,0.075,0,0.064,0.063,0.061,glass,11,7);
  bong.ellipsoid(0.205,0.112,0,0.039,0.012,0.039,inner,9,5);
  bong.torusXZ(0.205,0.13,0,0.052,0.012,glassDark);
  bong.torusXZ(0,0.295,0,0.047,0.012,glassDark);
  bong.torusXZ(0,0.295,0.003,0.034,0.006,waterLight);
  return bong;
}

function buildCampingBongContents() {
  const contents = new MeshBuilder();
  contents.ellipsoid(0.205,0.151,0,0.028,0.010,0.028,hex("#72924b"),8,5);
  contents.ellipsoid(0.188,0.154,0.004,0.014,0.009,0.013,hex("#4a6b38"),7,5);
  contents.ellipsoid(0.221,0.156,-0.004,0.013,0.008,0.012,hex("#91a85a"),7,5);
  return contents;
}

function buildCampingBongHighlights() {
  const highlights = new MeshBuilder();
  const shine = hex("#e2f2e9"), cool = hex("#9cdee0");
  highlights.beam([-0.092,-0.205,0.083],[-0.092,-0.105,0.105],0.014,shine);
  highlights.beam([-0.055,-0.025,0.043],[-0.055,0.225,0.043],0.012,shine);
  highlights.beam([-0.038,0.238,0.04],[0.015,0.265,0.04],0.009,cool);
  highlights.ellipsoid(-0.093,-0.10,0.10,0.018,0.035,0.008,shine,7,5);
  highlights.beam([0.154,0.079,0.047],[0.181,0.111,0.05],0.011,shine);
  highlights.torusXZ(0,0.295,0.006,0.047,0.006,shine);
  highlights.torusXZ(0.205,0.13,0.015,0.052,0.005,shine);
  highlights.beam([-0.11,-0.19,0.018],[0.11,-0.19,0.018],0.008,cool);
  return highlights;
}

function buildCampingBongEmber() {
  const ember = new MeshBuilder();
  ember.ellipsoid(0.205,0.165,0,0.030,0.010,0.030,hex("#b83d25"),9,5);
  ember.ellipsoid(0.196,0.168,0.002,0.019,0.008,0.019,hex("#ed6a2d"),8,5);
  ember.ellipsoid(0.217,0.169,-0.003,0.013,0.007,0.014,hex("#ffb24d"),7,5);
  ember.ellipsoid(0.205,0.175,0,0.008,0.005,0.009,hex("#ffe09a"),7,4);
  return ember;
}

function buildCampingLighter() {
  const lighter = new MeshBuilder();
  lighter.box([0,0,0],[0.14,0.23,0.075],hex("#a5a9a7"),hex("#59636a"));
  lighter.box([0,0.13,0],[0.14,0.045,0.075],hex("#d0d3ca"));
  lighter.box([0.045,0.17,0],[0.035,0.07,0.05],hex("#737d7f"));
  lighter.beam([-0.055,-0.03,0.041],[0.055,-0.03,0.041],0.012,hex("#d5bd81"));
  return lighter;
}

function buildCampingToolboxOpen() {
  const box = new MeshBuilder(), steel = hex("#64727b"), bright = hex("#9aa6ad");
  // Mantiene prácticamente la misma huella que la caja cerrada original.
  box.box([0,0.035,0],[0.56,0.07,0.49],hex("#202a30"));
  box.box([-0.255,0.13,0],[0.05,0.10,0.49],steel);
  box.box([0.255,0.13,0],[0.05,0.10,0.49],bright);
  box.box([0,0.13,-0.22],[0.56,0.10,0.05],steel);
  box.box([0,0.13,0.22],[0.56,0.10,0.05],bright);
  box.box([0,0.075,0],[0.51,0.018,0.42],hex("#111a20"));
  // La tapa queda levantada en vertical, unida a la bisagra trasera.
  box.box([0,0.29,-0.25],[0.56,0.24,0.045],steel,hex("#84929a"));
  box.box([0,0.29,-0.277],[0.48,0.16,0.012],hex("#344149"));
  box.beam([-0.22,0.18,-0.22],[-0.22,0.39,-0.24],0.035,bright);
  box.beam([0.22,0.18,-0.22],[0.22,0.39,-0.24],0.035,bright);
  box.box([0,0.19,0.248],[0.13,0.045,0.025],hex("#b8a16f"));
  return box;
}
function buildCampingFlashlight() {
  const light = new MeshBuilder();
  light.beam([-0.18,0.155,0],[0.10,0.155,0],0.075,hex("#242d33"));
  light.ellipsoid(-0.06,0.155,0,0.14,0.045,0.045,hex("#46545c"),9,5);
  light.ellipsoid(0.115,0.155,0,0.075,0.075,0.075,hex("#a6b0b4"),9,5);
  light.ellipsoid(0.17,0.155,0,0.035,0.048,0.048,hex("#e8dba9"),8,5);
  light.box([-0.12,0.205,0],[0.085,0.02,0.09],hex("#68747a"));
  return light;
}
function buildFirstPersonFlashlight() {
  const hand = new MeshBuilder();
  const sleeve = hex("#303a40"), sleeveLight = hex("#59666c");
  const skin = hex("#bd8e70"), skinLight = hex("#d5a589");
  const metal = hex("#73818a"), darkMetal = hex("#263139");
  hand.beam([0.80,-0.76,-0.26],[0.42,-0.49,0.45],0.30,sleeve);
  hand.beam([0.70,-0.70,-0.10],[0.39,-0.48,0.48],0.035,sleeveLight);
  hand.beam([0.42,-0.49,0.44],[0.30,-0.40,0.65],0.17,skin);
  hand.ellipsoid(0.30,-0.34,0.72,0.14,0.095,0.17,skin,10,7);
  hand.beam([0.30,-0.33,0.54],[0.30,-0.33,1.08],0.105,darkMetal);
  hand.ellipsoid(0.30,-0.33,0.80,0.073,0.073,0.25,hex("#46545c"),10,7);
  hand.ellipsoid(0.30,-0.33,1.075,0.105,0.105,0.085,metal,10,7);
  hand.torusXY(0.30,-0.33,1.105,0.078,0.014,hex("#aab4b8"));
  hand.ellipsoid(0.30,-0.33,1.145,0.071,0.071,0.025,hex("#f4e7bd"),10,7);
  hand.box([0.30,-0.245,0.77],[0.065,0.025,0.10],hex("#9aa5aa"));
  hand.beam([0.18,-0.275,0.66],[0.19,-0.315,0.81],0.037,skin);
  hand.beam([0.20,-0.405,0.68],[0.21,-0.39,0.82],0.035,skinLight);
  hand.beam([0.39,-0.285,0.69],[0.39,-0.34,0.84],0.048,skin);
  hand.ellipsoid(0.39,-0.34,0.84,0.027,0.026,0.035,skinLight,7,5);
  return hand;
}
function buildFlashlightVolumetricBeam() {
  const beam = new MeshBuilder();
  beam.cone(0,-31,0,5.4,31,28,hex("#e9e3cf"),hex("#fff4d9"));
  beam.cone(0,-23,0,2.65,23,24,hex("#fff0cb"),hex("#fff9e7"));
  return beam;
}
function playFlashlightSwitchClick(context?: AudioContext, destination?: AudioNode) {
  if (!context || context.state === "closed") return;
  try {
    const output = destination ?? context.destination, now = context.currentTime, duration = 0.075;
    const buffer = context.createBuffer(1, Math.max(1, Math.floor(context.sampleRate * duration)), context.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i=0;i<samples.length;i++) samples[i]=(Math.random()*2-1)*(1-i/samples.length);
    const click=context.createBufferSource(), filter=context.createBiquadFilter(), gain=context.createGain();
    click.buffer=buffer; filter.type="highpass"; filter.frequency.setValueAtTime(1250,now);
    gain.gain.setValueAtTime(0.0001,now); gain.gain.exponentialRampToValueAtTime(0.105,now+0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001,now+duration);
    click.connect(filter);filter.connect(gain);gain.connect(output);
    click.onended=()=>{click.disconnect();filter.disconnect();gain.disconnect();};
    click.start(now);click.stop(now+duration);
  } catch { /* El sonido es opcional. */ }
}
function buildCampingMetalCase() {
  const metalCase = new MeshBuilder();
  metalCase.box([0,0.075,0],[0.19,0.035,0.20],hex("#4b5962"),hex("#73818a"));
  metalCase.box([-0.082,0.135,0],[0.026,0.12,0.20],hex("#4b5962"));
  metalCase.box([0.082,0.135,0],[0.026,0.12,0.20],hex("#73818a"));
  metalCase.box([0,0.135,-0.087],[0.14,0.12,0.026],hex("#58656d"));
  metalCase.box([0,0.135,0.087],[0.14,0.12,0.026],hex("#64727b"));
  return metalCase;
}
function buildCampingMetalCaseLid() {
  const lid = new MeshBuilder();
  lid.box([0,0.208,0],[0.195,0.018,0.205],hex("#a5afb3"));
  lid.box([0,0.22,0.105],[0.07,0.032,0.022],hex("#c0a56d"));
  lid.beam([-0.065,0.22,0.09],[0.065,0.22,0.09],0.018,hex("#414a50"));
  return lid;
}

function buildCampingFoldedTent() {
  const bag = new MeshBuilder();
  const canvas = hex("#77745c");
  const shadow = hex("#414b40");
  bag.ellipsoid(-0.34, 1.075, 1.68, 0.47, 0.19, 0.27, canvas, 10, 6);
  bag.ellipsoid(-0.34, 1.08, 1.67, 0.37, 0.145, 0.23, hex("#8d896d"), 10, 6);
  for (const z of [1.48, 1.82]) {
    bag.box([-0.34, 1.08, z], [0.82, 0.045, 0.075], shadow);
    bag.box([-0.34, 1.105, z], [0.045, 0.065, 0.09], hex("#b0a27a"));
  }
  bag.box([-0.34, 1.25, 1.68], [0.42, 0.055, 0.12], shadow);
  return bag;
}

function buildCampingToolbox() {
  const box = new MeshBuilder();
  box.box([0.36, 1.035, 1.68], [0.54, 0.34, 0.47], hex("#505d66"), hex("#75818a"));
  box.box([0.36, 1.213, 1.68], [0.56, 0.045, 0.49], hex("#87939a"));
  box.box([0.36, 1.24, 1.68], [0.25, 0.07, 0.12], hex("#303940"));
  box.box([0.36, 1.055, 1.441], [0.12, 0.08, 0.025], hex("#c0aa73"));
  box.beam([0.12, 1.27, 1.68], [0.60, 1.27, 1.68], 0.035, hex("#aab2b6"));
  return box;
}

function buildCampingTent() {
  const tent = new MeshBuilder();
  const olive = hex("#696b50");
  const lit = hex("#85846a");
  const dark = hex("#343c35");
  const seam = hex("#b1a783");
  const leftFront: V3 = [-1.34, 0.07, -1.43];
  const rightFront: V3 = [1.34, 0.07, -1.43];
  const leftBack: V3 = [-1.34, 0.07, 1.43];
  const rightBack: V3 = [1.34, 0.07, 1.43];
  const frontPeak: V3 = [0, 1.72, -1.43];
  const backPeak: V3 = [0, 1.72, 1.43];
  const frontFloor: V3 = [0, 0.075, -1.435];

  tent.quad(leftFront, frontPeak, backPeak, leftBack, olive);
  tent.quad(frontPeak, rightFront, rightBack, backPeak, lit);
  tent.triangle(leftBack, backPeak, rightBack, dark);
  tent.triangle(leftFront, frontPeak, frontFloor, lit);
  tent.triangle(frontFloor, frontPeak, rightFront, olive);
  tent.triangle([-0.48, 0.12, -1.448], [0, 1.31, -1.448], [0.48, 0.12, -1.448], dark);
  tent.beam([-0.49, 0.12, -1.455], [0, 1.34, -1.455], 0.035, seam);
  tent.beam([0.49, 0.12, -1.455], [0, 1.34, -1.455], 0.035, seam);
  tent.beam([0, 0.12, -1.46], [0, 1.31, -1.46], 0.018, hex("#c4b58e"));
  tent.beam(frontPeak, backPeak, 0.075, hex("#3d4541"));
  tent.beam(leftFront, leftBack, 0.045, seam);
  tent.beam(rightFront, rightBack, 0.045, seam);
  tent.beam(leftFront, frontPeak, 0.035, seam);
  tent.beam(frontPeak, rightFront, 0.035, seam);
  tent.quad([-1.18, 0.045, -1.25], [-1.18, 0.045, 1.25], [1.18, 0.045, 1.25], [1.18, 0.045, -1.25], dark);
  for (const side of [-1, 1]) {
    tent.beam([side * 0.92, 0.7, -0.8], [side * 1.72, 0.08, -1.75], 0.022, seam);
    tent.beam([side * 0.92, 0.7, 0.8], [side * 1.72, 0.08, 1.75], 0.022, seam);
    tent.box([side * 1.72, 0.075, -1.75], [0.11, 0.07, 0.18], hex("#51483a"));
    tent.box([side * 1.72, 0.075, 1.75], [0.11, 0.07, 0.18], hex("#51483a"));
  }
  return tent;
}

function playCampingTentPickupSound(existingContext?: AudioContext, destination?: AudioNode) {
  const context=existingContext;
  if(!context||!destination||context.state==="closed")return;
  try{
    if(context.state!=="running")void context.resume();
    const now=context.currentTime;
    const duration=0.66;
    const buffer=context.createBuffer(1,Math.floor(context.sampleRate*duration),context.sampleRate);
    const samples=buffer.getChannelData(0);
    for(let i=0;i<samples.length;i++){
      const fade=Math.pow(1-i/samples.length,0.7);
      samples[i]=(Math.random()*2-1)*fade;
    }
    const fabricSweep=(start:number,length:number,frequency:number,volume:number)=>{
      const source=context.createBufferSource();
      source.buffer=buffer;
      const filter=context.createBiquadFilter();
      filter.type="bandpass";
      filter.frequency.setValueAtTime(frequency,now+start);
      filter.Q.value=0.72;
      const gain=context.createGain();
      gain.gain.setValueAtTime(0.0001,now+start);
      gain.gain.exponentialRampToValueAtTime(volume,now+start+0.035);
      gain.gain.exponentialRampToValueAtTime(0.0001,now+start+length);
      source.connect(filter);
      filter.connect(gain);
      gain.connect(destination);
      source.onended=()=>{source.disconnect();filter.disconnect();gain.disconnect();};
      source.start(now+start);
      source.stop(now+start+length);
    };
    // Roce corto de lona plegada y tiras de tela al levantar la carpa del baúl.
    fabricSweep(0.00,0.28,680,0.040);
    fabricSweep(0.12,0.34,1380,0.032);
    fabricSweep(0.36,0.22,920,0.026);
  }catch(error){
    console.warn("No se pudo reproducir el sonido al agarrar la carpa",error);
  }
}

function playCampingAssemblySound() {
  try {
    const AudioConstructor = window.AudioContext;
    if (!AudioConstructor) return;
    const context = new AudioConstructor();
    void context.resume();
    const now = context.currentTime;
    const duration = 2.05;
    const buffer = context.createBuffer(1, Math.floor(context.sampleRate * duration), context.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) {
      const fade = 1 - i / samples.length;
      samples[i] = (Math.random() * 2 - 1) * fade;
    }

    const fabric = context.createBufferSource();
    fabric.buffer = buffer;
    const fabricFilter = context.createBiquadFilter();
    fabricFilter.type = "bandpass";
    fabricFilter.frequency.setValueAtTime(620, now);
    fabricFilter.Q.value = 0.55;
    const fabricGain = context.createGain();
    fabricGain.gain.setValueAtTime(0.0001, now);
    fabricGain.gain.exponentialRampToValueAtTime(0.075, now + 0.12);
    fabricGain.gain.setValueAtTime(0.052, now + 0.42);
    fabricGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.95);
    fabric.connect(fabricFilter);
    fabricFilter.connect(fabricGain);
    fabricGain.connect(context.destination);
    fabric.start(now);
    fabric.stop(now + duration);

    const rustle = (start: number, length: number, frequency: number, volume: number) => {
      const source = context.createBufferSource();
      source.buffer = buffer;
      const filter = context.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(frequency, now + start);
      filter.Q.value = 0.8;
      const gain = context.createGain();
      gain.gain.setValueAtTime(0.0001, now + start);
      gain.gain.exponentialRampToValueAtTime(volume, now + start + 0.045);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + start + length);
      source.connect(filter);
      filter.connect(gain);
      gain.connect(context.destination);
      source.start(now + start);
      source.stop(now + start + length);
    };
    rustle(0.18, 0.27, 1050, 0.045);
    rustle(0.58, 0.32, 1520, 0.035);
    rustle(1.02, 0.28, 780, 0.045);
    rustle(1.48, 0.38, 1280, 0.04);

    window.setTimeout(() => { void context.close(); }, 2700);
  } catch (error) {
    console.warn("No se pudo reproducir el sonido de armado de la carpa", error);
  }
}


function playCampingBongBubbles(existingContext?: AudioContext, destination?: AudioNode) {
  try {
    const ownsContext = !existingContext;
    const context = existingContext ?? new window.AudioContext();
    const output = destination ?? context.destination;
    if (context.state === "suspended") void context.resume();
    const now = context.currentTime;
    for (let i = 0; i < 5; i++) {
      const start = now + i * 0.105;
      const oscillator = context.createOscillator();
      const filter = context.createBiquadFilter();
      const gain = context.createGain();
      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(205 + (i % 3) * 31, start);
      oscillator.frequency.exponentialRampToValueAtTime(76 + (i % 2) * 13, start + 0.135);
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(720 - (i % 2) * 110, start);
      filter.Q.value = 1.6;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.052, start + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.17);
      oscillator.connect(filter);
      filter.connect(gain);
      gain.connect(output);
      oscillator.start(start);
      oscillator.stop(start + 0.18);
      oscillator.onended = () => { oscillator.disconnect(); filter.disconnect(); gain.disconnect(); };
    }
    if (ownsContext) window.setTimeout(() => { void context.close(); }, 1150);
  } catch (error) {
    console.warn("No se pudo reproducir el burbujeo del bong", error);
  }
}

function playCampingExhaleSound(existingContext?: AudioContext, destination?: AudioNode) {
  try {
    const ownsContext = !existingContext;
    const context = existingContext ?? new window.AudioContext();
    const output = destination ?? context.destination;
    if (context.state === "suspended") void context.resume();
    const now = context.currentTime;
    const duration = 0.92;
    const buffer = context.createBuffer(1, Math.floor(context.sampleRate * duration), context.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) {
      const fade = 1 - i / samples.length;
      samples[i] = (Math.random() * 2 - 1) * fade;
    }
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const gain = context.createGain();
    source.buffer = buffer;
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(760, now);
    filter.frequency.exponentialRampToValueAtTime(390, now + 0.78);
    filter.Q.value = 0.48;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.072, now + 0.10);
    gain.gain.setValueAtTime(0.052, now + 0.24);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(output);
    source.start(now);
    source.stop(now + duration);
    source.onended = () => { source.disconnect(); filter.disconnect(); gain.disconnect(); };
    if (ownsContext) window.setTimeout(() => { void context.close(); }, 1200);
  } catch (error) {
    console.warn("No se pudo reproducir la exhalación", error);
  }
}

function playCampingCoughSound(existingContext?: AudioContext, destination?: AudioNode) {
  try {
    const ownsContext = !existingContext;
    const context = existingContext ?? new window.AudioContext();
    const output = destination ?? context.destination;
    if (context.state === "suspended") void context.resume();
    const now = context.currentTime;
    const coughBurst = (start:number,length:number,frequency:number,volume:number) => {
      const buffer = context.createBuffer(1,Math.floor(context.sampleRate*length),context.sampleRate);
      const samples = buffer.getChannelData(0);
      for(let i=0;i<samples.length;i++){
        const fade=1-i/samples.length;
        samples[i]=(Math.random()*2-1)*Math.pow(fade,0.42);
      }
      const source=context.createBufferSource();
      const filter=context.createBiquadFilter();
      const gain=context.createGain();
      source.buffer=buffer;
      filter.type="bandpass";
      filter.frequency.setValueAtTime(frequency,now+start);
      filter.frequency.exponentialRampToValueAtTime(frequency*0.64,now+start+length);
      filter.Q.value=0.82;
      gain.gain.setValueAtTime(0.0001,now+start);
      gain.gain.exponentialRampToValueAtTime(volume,now+start+0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001,now+start+length);
      source.connect(filter);
      filter.connect(gain);
      gain.connect(output);
      source.onended=()=>{source.disconnect();filter.disconnect();gain.disconnect();};
      source.start(now+start);
      source.stop(now+start+length);
    };
    // Dos expulsiones cortas y ásperas, con una pequeña pausa entre ambas.
    coughBurst(0,0.22,920,0.105);
    coughBurst(0.25,0.34,690,0.095);
    if(ownsContext)window.setTimeout(()=>{void context.close();},1050);
  } catch(error) {
    console.warn("No se pudo reproducir la tos",error);
  }
}

function playCampingLighterSound(existingContext?: AudioContext, destination?: AudioNode) {
  try {
    let context: AudioContext;
    const ownsContext = !existingContext;
    if (existingContext) context = existingContext;
    else {
      const AudioConstructor = window.AudioContext;
      if (!AudioConstructor) return;
      context = new AudioConstructor();
    }
    const output = destination ?? context.destination;
    if (context.state === "suspended") void context.resume();
    const now = context.currentTime;
    const buffer = context.createBuffer(1, Math.floor(context.sampleRate * 0.48), context.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i=0;i<samples.length;i++) samples[i]=(Math.random()*2-1)*Math.pow(1-i/samples.length,2);
    const click=context.createBufferSource(), clickFilter=context.createBiquadFilter(), clickGain=context.createGain();
    click.buffer=buffer; clickFilter.type="highpass"; clickFilter.frequency.setValueAtTime(1450,now);
    clickGain.gain.setValueAtTime(0.0001,now); clickGain.gain.exponentialRampToValueAtTime(0.19,now+0.006);
    clickGain.gain.exponentialRampToValueAtTime(0.0001,now+0.075);
    click.connect(clickFilter); clickFilter.connect(clickGain); clickGain.connect(output); click.start(now); click.stop(now+0.08);
    const hiss=context.createBufferSource(), hissFilter=context.createBiquadFilter(), hissGain=context.createGain();
    hiss.buffer=buffer; hissFilter.type="bandpass"; hissFilter.frequency.setValueAtTime(2250,now+0.045);
    hissFilter.frequency.exponentialRampToValueAtTime(1250,now+0.34); hissFilter.Q.value=0.72;
    hissGain.gain.setValueAtTime(0.0001,now+0.045); hissGain.gain.exponentialRampToValueAtTime(0.042,now+0.085);
    hissGain.gain.exponentialRampToValueAtTime(0.0001,now+0.43);
    hiss.connect(hissFilter); hissFilter.connect(hissGain); hissGain.connect(output); hiss.start(now+0.045); hiss.stop(now+0.46);
    const tone=context.createOscillator(), toneGain=context.createGain();
    tone.type="sine"; tone.frequency.setValueAtTime(132,now+0.065); tone.frequency.exponentialRampToValueAtTime(74,now+0.22);
    toneGain.gain.setValueAtTime(0.0001,now+0.065); toneGain.gain.exponentialRampToValueAtTime(0.055,now+0.085);
    toneGain.gain.exponentialRampToValueAtTime(0.0001,now+0.26); tone.connect(toneGain); toneGain.connect(output);
    tone.start(now+0.065); tone.stop(now+0.28);
    if (ownsContext) window.setTimeout(() => { void context.close(); }, 1050);
  } catch (error) {
    console.warn("No se pudo reproducir el sonido del encendedor", error);
  }
}

// Modelo exterior independiente de la cabina de primera persona.
// La geometría interior sigue construyéndose exclusivamente en buildCockpit().
function buildCarExterior() {
  const car = new MeshBuilder();
  const paint = hex("#34434b");
  const paintLight = hex("#596a72");
  const paintShadow = hex("#202a30");
  const glass = hex("#263c48");
  const glassLight = hex("#71878e");
  const rubber = hex("#11171b");
  const rubberSide = hex("#242d32");
  const alloy = hex("#aeb9bb");
  const alloyShadow = hex("#536168");
  const black = hex("#12191e");
  const frontLed = hex("#e4f4f1");
  const rearLed = hex("#b9403b");
  const reflector = hex("#e6d9bd");

  // Plataforma baja y volumen principal: extremos redondeados y hombros suaves.
  car.box([0, .47, 0], [1.78, .48, 4.28], paintShadow, black);
  car.ellipsoid(0, .60, -.27, .91, .30, 1.78, paint, 22, 12);
  car.box([0, .53, 0], [1.82, .28, 3.92], paint, paintShadow);
  car.box([0, .43, 0], [1.72, .16, 4.06], black, paintShadow);

  // Capó bajo y ligeramente abombado, con nervaduras discretas.
  car.ellipsoid(0, .815, -1.47, .83, .105, .72, paintLight, 20, 10);
  car.quad(
    [-.83, .78, -2.04], [.83, .78, -2.04],
    [.75, .88, -1.04], [-.75, .88, -1.04], paint,
  );
  car.beam([-.61, .905, -1.90], [-.49, .916, -1.12], .022, paintLight);
  car.beam([.61, .905, -1.90], [.49, .916, -1.12], .022, paintLight);
  car.beam([-.76, .78, -1.12], [.76, .78, -1.12], .025, paintShadow);

  // Laterales esculpidos, umbrales y pasos de rueda integrados.
  for (const side of [-1, 1]) {
    car.quad(
      [side*.88, .43, -1.82], [side*.88, .43, 1.78],
      [side*.84, .78, 1.48], [side*.86, .84, -1.48], paint,
    );
    car.beam([side*.895, .39, -1.48], [side*.895, .39, 1.48], .055, black);
    car.beam([side*.902, .57, -1.04], [side*.902, .57, 1.04], .018, paintLight);
    car.beam([side*.91, .76, -1.02], [side*.91, .76, 1.12], .018, paintShadow);

    // Juntas de puerta y manijas discretas integradas en la chapa.
    car.beam([side*.914, .48, -.93], [side*.914, .91, -.86], .014, paintShadow);
    car.beam([side*.914, .48, .95], [side*.914, .85, 1.00], .014, paintShadow);
    car.box([side*.923, .91, .30], [.025, .045, .20], alloyShadow, paintLight);
    car.box([side*.938, .913, .30], [.012, .018, .13], alloy);

    // Moldura inferior en negro satinado.
    car.beam([side*.90, .34, -1.35], [side*.90, .34, 1.43], .045, black);

    // Espejos retrovisores con brazo corto y carcasa aerodinámica.
    car.beam([side*.75, 1.10, -.83], [side*.99, 1.15, -.77], .055, paintShadow);
    car.ellipsoid(side*1.035, 1.16, -.76, .125, .075, .17, paintLight, 12, 8);
    car.ellipsoid(side*1.071, 1.16, -.765, .035, .052, .125, glassLight, 10, 7);
    car.beam([side*1.06, 1.12, -.85], [side*1.06, 1.12, -.68], .018, reflector);
  }

  // Cabina trapezoidal: cristales inclinados, pilares estrechos y techo panorámico.
  const roofY = 1.43;
  const roofWidth = .64;
  const roofFront = -.48;
  const roofRear = .62;
  car.quad(
    [-.79, 1.03, -1.02], [.79, 1.03, -1.02],
    [.61, 1.36, roofFront], [-.61, 1.36, roofFront], glass,
  );
  car.quad(
    [.61, 1.36, roofRear], [-.61, 1.36, roofRear],
    [-.77, 1.01, 1.16], [.77, 1.01, 1.16], glass,
  );
  car.box([0, roofY, (roofFront+roofRear)*.5], [roofWidth*2, .12, roofRear-roofFront], paint, paintLight);
  car.quad(
    [-.54, 1.49, -.39], [.54, 1.49, -.39],
    [.54, 1.49, .53], [-.54, 1.49, .53], black,
  );
  car.beam([-.57, 1.50, -.34], [.57, 1.50, -.34], .018, paintLight);
  car.beam([-.57, 1.50, .48], [.57, 1.50, .48], .018, paintShadow);

  for (const side of [-1, 1]) {
    const xBottom = side*.835;
    const xTop = side*.655;
    // Vidrio delantero lateral y vidrio trasero lateral separados por montantes.
    car.quad(
      [xBottom, 1.02, - .91], [xBottom, 1.02, -.10],
      [xTop, 1.36, -.34], [xTop, 1.36, -.49], glass,
    );
    car.quad(
      [xBottom, 1.02, .02], [xBottom, .99, 1.04],
      [xTop, 1.36, .53], [xTop, 1.36, -.25], glass,
    );
    car.beam([xBottom, 1.0, -.08], [xTop, 1.37, -.08], .038, paintShadow);
    car.beam([xBottom, 1.0, .98], [xTop, 1.37, .57], .045, paintShadow);
    car.beam([side*.84, 1.02, -.98], [side*.65, 1.39, -.49], .048, paintLight);
    car.beam([side*.84, 1.00, 1.08], [side*.65, 1.39, .62], .048, paintLight);
    // Línea fina de cromado junto a la base de las ventanas.
    car.beam([side*.862, 1.00, -.83], [side*.862, 1.00, 1.02], .018, alloyShadow);
  }

  // Parabrisas, limpiaparabrisas y marcos.
  car.beam([-.77, 1.04, -1.00], [-.59, 1.38, -.47], .045, paintShadow);
  car.beam([.77, 1.04, -1.00], [.59, 1.38, -.47], .045, paintShadow);
  car.beam([-.44, 1.055, -1.015], [.44, 1.055, -1.015], .018, alloyShadow);
  car.beam([-.42, 1.10, -.99], [-.10, 1.12, -.91], .014, black);
  car.beam([.42, 1.10, -.99], [.10, 1.12, -.91], .014, black);

  // Portón y zaga: superficie de carga compatible con la apertura del baúl existente.
  car.box([0, .79, 1.05], [1.48, .075, .58], paint, paintLight);
  car.beam([-.70, .82, 1.34], [.70, .82, 1.34], .025, paintLight);
  car.box([0, .68, 2.00], [1.73, .28, .16], paintShadow, black);
  car.box([0, .53, 2.105], [1.76, .12, .10], black, paintShadow);
  car.beam([-.70, .93, 1.34], [.70, .93, 1.34], .022, alloyShadow);

  // Fascia delantera moderna: parrilla oscura, entrada inferior y faros LED finos.
  car.box([0, .65, -2.14], [1.72, .25, .12], paintShadow, black);
  car.box([0, .68, -2.205], [.82, .15, .035], black, alloyShadow);
  for (let i=0;i<5;i++) {
    const y=.625+i*.026;
    car.beam([-.36,y,-2.228],[.36,y,-2.228],.012,alloyShadow);
  }
  car.box([0, .43, -2.14], [1.58, .12, .13], black, paintShadow);
  for (const side of [-1, 1]) {
    car.ellipsoid(side*.64, .83, -2.13, .25, .095, .055, frontLed, 14, 8);
    car.beam([side*.43, .83, -2.19], [side*.82, .83, -2.19], .025, reflector);
    car.ellipsoid(side*.72, .49, -2.17, .075, .055, .035, reflector, 10, 6);
    car.box([side*.82, .57, -2.14], [.08, .12, .08], paintLight);
  }
  car.box([0, .54, -2.215], [.44, .075, .025], alloyShadow);
  car.box([0, .545, -2.232], [.32, .044, .012], reflector);

  // Ópticas traseras envolventes y reflectores del paragolpes.
  for (const side of [-1, 1]) {
    car.ellipsoid(side*.66, .82, 2.105, .28, .10, .065, rearLed, 14, 8);
    car.beam([side*.47, .84, 2.16], [side*.84, .84, 2.16], .024, hex("#f07a68"));
    car.box([side*.67, .48, 2.16], [.30, .06, .035], reflector);
  }
  car.box([0, .57, 2.16], [.48, .08, .04], alloyShadow);
  car.box([0, .575, 2.184], [.32, .045, .018], reflector);
  car.beam([-.73, .98, 2.02], [.73, .98, 2.02], .022, paintLight);

  // Ruedas de perfil realista, con neumático volumétrico y llantas de cinco radios dobles.
  for (const side of [-1, 1]) {
    for (const z of [-1.34, 1.34]) {
      const wheelY = .405;
      const wheelX = side*1.0;
      car.torusYZ(wheelX, wheelY, z, .345, .092, rubber);
      car.torusYZ(side*1.055, wheelY, z, .275, .018, rubberSide);
      car.torusYZ(side*1.083, wheelY, z, .226, .027, alloyShadow);
      car.torusYZ(side*1.092, wheelY, z, .188, .012, alloy);
      car.sphere(side*1.075, wheelY, z, .085, alloyShadow, 12, 8);
      for (let spoke=0;spoke<5;spoke++) {
        const angle=spoke*Math.PI*2/5+.15;
        const y1=wheelY+Math.sin(angle)*.065;
        const z1=z+Math.cos(angle)*.065;
        const y2=wheelY+Math.sin(angle+.24)*.205;
        const z2=z+Math.cos(angle+.24)*.205;
        const y3=wheelY+Math.sin(angle-.12)*.205;
        const z3=z+Math.cos(angle-.12)*.205;
        car.beam([side*1.105,y1,z1],[side*1.105,y2,z2],.052,alloy);
        car.beam([side*1.106,y1,z1],[side*1.106,y3,z3],.032,alloyShadow);
      }
      car.sphere(side*1.112, wheelY, z, .045, alloy, 10, 7);
      // Pequeño detalle de válvula y tuercas, sin sobrecargar la geometría.
      for(let lug=0;lug<5;lug++){
        const a=lug*Math.PI*2/5;
        car.sphere(side*1.115,wheelY+Math.sin(a)*.105,z+Math.cos(a)*.105,.012,black,6,4);
      }
    }
  }

  // Sensores de estacionamiento y detalles funcionales sutiles.
  for (const side of [-1, 1]) {
    for (const z of [-1.94, 1.96]) {
      car.sphere(side*.46, .58, z, .018, alloyShadow, 7, 5);
    }
  }
  return car;
}
function buildRefuelHose() {
  const hose = new MeshBuilder();
  const rubber = hex("#171b1e");
  hose.beam([8.0, 1.95, -2.2], [7.0, 1.35, -1.7], 0.075, rubber);
  hose.beam([7.0, 1.35, -1.7], [4.6, 0.95, -0.9], 0.065, rubber);
  hose.beam([4.6, 0.95, -0.9], [1.02, 0.88, 0.78], 0.055, rubber);
  hose.box([1.02, 0.86, 0.78], [0.15, 0.28, 0.34], hex("#232a2f"));
  hose.beam([1.02, 0.98, 0.78], [0.91, 1.16, 0.62], 0.045, hex("#8b969b"));
  return hose;
}

function buildMoneyHandover() {
  const money = new MeshBuilder();
  const sleeve = hex("#222f3a");
  const skin = hex("#bd896b");
  const bill = hex("#4e9971");
  const billLight = hex("#8cc69a");
  money.beam([-1.15, -0.03, 0], [-0.18, 0.03, 0], 0.24, sleeve);
  money.box([0.04, 0.05, 0], [0.48, 0.22, 0.2], skin, hex("#9e7058"));
  money.box([0.63, 0.23, -0.02], [0.88, 0.48, 0.035], bill, hex("#347755"));
  money.box([0.63, 0.23, 0.012], [0.72, 0.34, 0.018], billLight);
  money.box([0.63, 0.23, 0.026], [0.16, 0.18, 0.012], hex("#3f855d"));
  money.beam([0.21, 0.13, -0.02], [0.34, 0.27, -0.02], 0.085, skin);
  money.beam([0.22, 0.09, 0.04], [0.46, 0.1, 0.04], 0.07, skin);
  return money;
}

function buildSteeringAssembly() {
  const steering = new MeshBuilder();
  const rim = hex("#090e12");
  const rimSeam = hex("#51595a");
  const spoke = hex("#151d22");
  const hub = hex("#30383b");
  const hubMetal = hex("#77756a");
  const sleeve = hex("#202b35");
  const sleeveLight = hex("#394753");
  const cuff = hex("#626f78");
  const skin = hex("#b78364");
  const skinLight = hex("#c99575");
  const skinMid = hex("#a87960");

  // Aro y radios del volante, con un perfil menos voluminoso.
  steering.torusXY(0, 1.03, -0.88, 0.48, 0.064, rim);
  steering.torusXY(0, 1.03, -0.88, 0.48, 0.014, rimSeam);
  steering.beam([0, 1.03, -0.87], [0, 0.67, -0.87], 0.085, spoke);
  steering.beam([0, 1.03, -0.87], [-0.34, 1.21, -0.87], 0.075, spoke);
  steering.beam([0, 1.03, -0.87], [0.34, 1.21, -0.87], 0.075, spoke);
  steering.box([0, 1.03, -0.83], [0.27, 0.23, 0.11], hub, hex("#161e22"));
  steering.box([0, 1.03, -0.755], [0.16, 0.13, 0.03], hubMetal);
  steering.box([0, 1.03, -0.733], [0.105, 0.085, 0.018], hub);

  for (const side of [-1, 1]) {
    const shoulder: V3 = [side * 1.42, 0.66, -1.12];
    const elbow: V3 = [side * 1.02, 0.86, -0.99];
    const wrist: V3 = [side * 0.66, 1.01, -0.86];

    steering.beam(shoulder, elbow, 0.35, sleeve);
    steering.beam(elbow, wrist, 0.285, sleeve);
    steering.ellipsoid(elbow[0], elbow[1], elbow[2], 0.17, 0.16, 0.15, sleeve, 8, 5);
    steering.beam([side * 1.24, 0.75, -1.075], [side * 0.91, 0.91, -0.965], 0.025, sleeveLight);
    steering.ellipsoid(side * 0.625, 1.005, -0.845, 0.145, 0.13, 0.12, cuff, 8, 5);
    steering.beam([side * 0.62, 1.005, -0.84], [side * 0.505, 1.035, -0.79], 0.155, skinMid);
    steering.ellipsoid(side * 0.405, 1.045, -0.79, 0.15, 0.12, 0.105, skin, 9, 6);
    steering.ellipsoid(side * 0.415, 1.066, -0.815, 0.105, 0.075, 0.07, skinLight, 8, 5);

    // Índice, medio, anular y meñique: tres falanges cortas y curvadas alrededor del aro.
    for (let finger = 0; finger < 4; finger++) {
      const baseY = 1.145 - finger * 0.06;
      const tipY = baseY - (finger === 3 ? 0.05 : 0.038);
      const base: V3 = [side * 0.475, baseY, -0.735];
      const knuckle: V3 = [side * 0.525, baseY - 0.012, -0.795];
      const joint: V3 = [side * 0.545, baseY - 0.022, -0.865];
      const tip: V3 = [side * 0.49, tipY, -0.925];
      steering.beam(base, knuckle, 0.052, skin);
      steering.ellipsoid(knuckle[0], knuckle[1], knuckle[2], 0.032, 0.031, 0.032, skinLight, 7, 4);
      steering.beam(knuckle, joint, 0.047, skinLight);
      steering.ellipsoid(joint[0], joint[1], joint[2], 0.028, 0.027, 0.028, skin, 7, 4);
      steering.beam(joint, tip, finger === 3 ? 0.038 : 0.041, skin);
      steering.ellipsoid(tip[0], tip[1], tip[2], 0.025, 0.021, 0.025, skinLight, 7, 4);
    }

    // Pulgar enfrentado, apoyado en el borde interior del volante.
    const thumbBase: V3 = [side * 0.32, 1.045, -0.755];
    const thumbJoint: V3 = [side * 0.34, 1.105, -0.82];
    const thumbTip: V3 = [side * 0.415, 1.085, -0.905];
    steering.beam(thumbBase, thumbJoint, 0.072, skin);
    steering.ellipsoid(thumbJoint[0], thumbJoint[1], thumbJoint[2], 0.039, 0.035, 0.034, skinLight, 7, 4);
    steering.beam(thumbJoint, thumbTip, 0.061, skinLight);
    steering.ellipsoid(thumbTip[0], thumbTip[1], thumbTip[2], 0.032, 0.027, 0.027, skin, 7, 4);
  }
  return steering;
}

function buildCockpit() {
  const cockpit = new MeshBuilder();
  const dashTop = hex("#252b2e");
  const dashFace = hex("#34383a");
  const dashShadow = hex("#151b20");
  const trim = hex("#64635b");
  const silver = hex("#879195");
  const silverDark = hex("#485258");
  const leather = hex("#292b2a");
  const glassBlue = hex("#49616a");
  const amber = hex("#d6a45e");
  const warmWhite = hex("#dfd1b2");
  const screenGreen = hex("#9fb49a");

  // Tablero ancho de dos niveles, pensado para enmarcar la vista en horizontal.
  cockpit.box([0, 0.77, -1.78], [3.68, 0.56, 1.28], dashFace, dashShadow);
  cockpit.box([0, 1.035, -1.93], [3.72, 0.19, 1.03], dashTop, hex("#353b3c"));
  cockpit.beam([-1.79, 1.105, -2.08], [1.79, 1.105, -2.08], 0.035, hex("#555b59"));
  cockpit.beam([-1.7, 0.99, -1.31], [1.7, 0.99, -1.31], 0.025, trim);
  cockpit.beam([-1.55, 0.58, -1.2], [1.55, 0.58, -1.2], 0.035, dashShadow);

  // Costura superior y pequeñas líneas de textura del tablero.
  for (let i = 0; i < 28; i++) {
    const x = -1.55 + i * 0.115;
    cockpit.beam([x, 1.126, -1.83], [x + 0.035, 1.126, -1.83], 0.012, hex("#77736a"));
  }

  // Consola central escalonada con radio, pantalla, mandos y climatizador.
  cockpit.box([0, 0.69, -1.045], [1.08, 0.83, 0.19], dashShadow, hex("#30383c"));
  cockpit.box([0, 0.91, -0.932], [0.86, 0.31, 0.055], hex("#10171b"));
  cockpit.box([0, 0.91, -0.895], [0.72, 0.205, 0.025], glassBlue);
  cockpit.box([0, 0.91, -0.877], [0.58, 0.025, 0.012], screenGreen);
  cockpit.box([-0.22, 0.965, -0.874], [0.035, 0.025, 0.012], amber);
  cockpit.box([0.22, 0.965, -0.874], [0.035, 0.025, 0.012], amber);

  // Rejillas de ventilación con láminas metálicas.
  for (const x of [-0.52, 0.52]) {
    cockpit.box([x, 1.015, -1.075], [0.32, 0.13, 0.055], dashShadow);
    for (let slat = 0; slat < 4; slat++) {
      const y = 0.975 + slat * 0.026;
      cockpit.beam([x - 0.12, y, -1.04], [x + 0.12, y, -1.04], 0.012, silver);
    }
    cockpit.box([x, 0.77, -0.92], [0.14, 0.045, 0.035], silverDark);
  }

  // Botonera y controles físicos, cada uno separado para dar volumen.
  cockpit.box([0, 0.68, -0.925], [0.79, 0.12, 0.045], hex("#20282c"));
  for (let i = 0; i < 5; i++) {
    const x = -0.29 + i * 0.145;
    cockpit.box([x, 0.68, -0.895], [0.075, 0.055, 0.025], i === 2 ? amber : silverDark);
  }
  for (const x of [-0.24, 0, 0.24]) {
    cockpit.torusXY(x, 0.47, -0.905, 0.075, 0.018, silverDark);
    cockpit.disc(x, 0.47, -0.89, 0.054, hex("#20292d"), 20);
    cockpit.beam([x, 0.47, -0.87], [x + 0.025, 0.515, -0.87], 0.018, warmWhite);
  }
  cockpit.box([0, 0.32, -0.98], [0.88, 0.09, 0.34], hex("#171e22"));
  cockpit.box([-0.35, 0.32, -0.79], [0.12, 0.06, 0.16], silverDark);
  cockpit.box([0.35, 0.32, -0.79], [0.12, 0.06, 0.16], silverDark);

  // Guantera del acompañante con tapa, bisagra y tirador.
  cockpit.box([1.12, 0.69, -1.12], [0.91, 0.36, 0.13], hex("#292f32"));
  cockpit.beam([0.7, 0.49, -1.04], [1.55, 0.49, -1.04], 0.024, dashShadow);
  cockpit.box([1.16, 0.77, -1.025], [0.22, 0.045, 0.035], silverDark);
  cockpit.box([1.16, 0.77, -1.002], [0.12, 0.018, 0.018], silver);

  // Panel bajo el volante y zona de encendido.
  cockpit.box([-1.08, 0.62, -0.99], [0.72, 0.35, 0.2], dashShadow);
  cockpit.box([-1.23, 0.73, -0.875], [0.18, 0.12, 0.035], hex("#11171b"));
  cockpit.torusXY(-0.86, 0.62, -0.865, 0.055, 0.014, silverDark);
  cockpit.box([-0.87, 0.62, -0.842], [0.07, 0.035, 0.018], hex("#8d9a9b"));

  // Instrumental doble: aros, escalas, agujas y testigos iluminados.
  cockpit.box([0, 1.105, -1.37], [1.86, 0.32, 0.26], dashShadow, hex("#242c30"));
  for (const x of [-0.72, 0.72]) {
    cockpit.disc(x, 0.95, -1.105, 0.235, hex("#0a1013"), 32);
    cockpit.torusXY(x, 0.95, -1.085, 0.205, 0.018, silverDark);
    cockpit.disc(x, 0.95, -1.07, 0.174, hex("#6b604d"), 32);
    cockpit.disc(x, 0.95, -1.055, 0.148, hex("#182127"), 32);
    for (let tick = 0; tick <= 12; tick++) {
      const angle = 0.2 + (tick / 12) * (Math.PI - 0.4);
      const outerX = x + Math.cos(angle) * 0.132;
      const outerY = 0.95 + Math.sin(angle) * 0.132;
      const innerX = x + Math.cos(angle) * 0.108;
      const innerY = 0.95 + Math.sin(angle) * 0.108;
      cockpit.beam([innerX, innerY, -1.035], [outerX, outerY, -1.035], 0.012, warmWhite);
    }
    cockpit.beam([x, 0.95, -1.025], [x + (x < 0 ? 0.075 : -0.085), 1.045, -1.02], 0.022, hex("#cf7756"));
    cockpit.disc(x, 0.95, -1.005, 0.027, silver, 12);
  }
  cockpit.box([0, 0.79, -1.105], [0.38, 0.12, 0.035], hex("#0c1317"));
  cockpit.box([-0.12, 0.79, -1.08], [0.035, 0.035, 0.015], amber);
  cockpit.box([0, 0.79, -1.08], [0.035, 0.035, 0.015], hex("#a94f42"));
  cockpit.box([0.12, 0.79, -1.08], [0.035, 0.035, 0.015], hex("#7b9b72"));

  // Puertas interiores anchas, apoyabrazos, manijas y controles de ventanilla.
  for (const side of [-1, 1]) {
    cockpit.box([side * 1.69, 0.62, -1.32], [0.27, 0.72, 2.38], hex("#20282c"), hex("#30383b"));
    cockpit.box([side * 1.64, 0.99, -1.42], [0.25, 0.13, 2.44], hex("#343b3e"));
    cockpit.beam([side * 1.53, 0.78, -2.35], [side * 1.53, 0.78, -0.34], 0.035, hex("#596267"));
    cockpit.box([side * 1.48, 0.69, -0.91], [0.38, 0.16, 0.82], hex("#3a4245"));
    cockpit.beam([side * 1.42, 0.77, -1.1], [side * 1.25, 0.86, -1.1], 0.055, silver);
    cockpit.box([side * 1.43, 0.88, -0.64], [0.25, 0.055, 0.25], dashShadow);
    cockpit.box([side * 1.43, 0.92, -0.64], [0.11, 0.025, 0.09], silverDark);
    cockpit.box([side * 1.51, 0.55, -1.72], [0.13, 0.31, 0.13], dashShadow);
    cockpit.beam([side * 1.52, 0.96, -2.48], [side * 1.68, 1.7, -3.35], 0.09, hex("#1b2429"));
    cockpit.beam([side * 1.68, 1.7, -3.35], [side * 1.73, 1.78, -4.15], 0.09, hex("#293337"));
    cockpit.box([side * 1.92, 1.38, -2.53], [0.12, 0.3, 0.46], dashShadow);
    cockpit.box([side * 1.99, 1.38, -2.53], [0.035, 0.22, 0.36], glassBlue);
    cockpit.beam([side * 1.95, 1.19, -2.53], [side * 1.95, 1.57, -2.53], 0.025, silverDark);
  }

  // Techo interior continuo: cierra el claro entre los paneles delanteros y traseros sin bajar la altura.
  cockpit.box([0, 2.57, -0.95], [3.62, 0.13, 7.5], hex("#303a40"), hex("#202930"));
  // Asiento trasero, respaldo, apoyacabezas y bandeja posterior.
  cockpit.box([0, 0.56, 2.05], [2.95, 0.28, 1.45], leather, hex("#1d2428"));
  cockpit.box([0, 1.12, 2.63], [2.95, 1.0, 0.34], leather, hex("#343638"));
  for (const x of [-0.88, 0, 0.88]) {
    cockpit.box([x, 1.72, 2.55], [0.48, 0.48, 0.26], hex("#252c30"));
  }
  cockpit.box([0, 1.13, 3.18], [3.18, 0.12, 0.62], dashShadow);
  // Paneles de puertas traseras y pilares C.
  for (const side of [-1, 1]) {
    cockpit.box([side * 1.69, 0.62, 1.34], [0.27, 0.72, 2.52], hex("#20282c"), hex("#30383b"));
    cockpit.box([side * 1.64, 0.99, 1.34], [0.25, 0.13, 2.54], hex("#343b3e"));
    cockpit.beam([side * 1.73, 1.78, -0.15], [side * 1.73, 2.23, -0.2], 0.11, hex("#1b2429"));
    cockpit.beam([side * 1.52, 0.96, 2.05], [side * 1.74, 2.22, 2.75], 0.13, hex("#1b2429"));
  }
  cockpit.beam([-1.74, 2.48, 2.75], [1.74, 2.48, 2.75], 0.13, hex("#182128"));
  cockpit.beam([-1.68, 2.48, -4.56], [1.68, 2.48, -4.56], 0.11, hex("#182128"));
  for (const side of [-1, 1]) {
    cockpit.box([side * 0.94, 2.44, -2.75], [0.72, 0.11, 0.48], hex("#3b454b"));
    cockpit.box([side * 0.94, 2.37, -2.52], [0.08, 0.08, 0.08], silverDark);
  }
  cockpit.box([0, 2.43, -3.02], [0.3, 0.07, 0.42], hex("#8a8170"));
  cockpit.box([0, 2.38, -3.02], [0.16, 0.045, 0.28], warmWhite);
  cockpit.beam([0, 2.27, -4.12], [0, 2.14, -4.4], 0.055, silverDark);
  cockpit.box([0, 2.11, -4.42], [0.68, 0.18, 0.1], hex("#30383c"));
  cockpit.box([0, 2.11, -4.35], [0.55, 0.13, 0.035], glassBlue);

  // Marcos completos de las ventanillas laterales: ahora se distinguen al mirar a izquierda y derecha.
  for (const side of [-1, 1]) {
    const frameX = side * 1.76;
    cockpit.beam([frameX, 1.18, -2.12], [frameX, 1.18, 2.72], 0.09, hex("#151e25"));
    cockpit.beam([frameX, 2.19, -4.35], [frameX, 2.19, 2.72], 0.105, hex("#151e25"));
    cockpit.beam([frameX, 1.18, -0.08], [frameX, 2.47, -0.08], 0.13, hex("#151e25"));
    cockpit.beam([frameX, 1.18, 2.58], [frameX, 2.47, 2.58], 0.13, hex("#151e25"));
    // Espejo lateral con carcasa y superficie reflectante.
    cockpit.beam([side * 1.68, 1.48, -2.35], [side * 2.02, 1.54, -2.5], 0.085, hex("#1b252c"));
    cockpit.box([side * 2.08, 1.57, -2.52], [0.16, 0.25, 0.42], hex("#202b33"));
    cockpit.box([side * 2.17, 1.58, -2.52], [0.025, 0.17, 0.31], hex("#6e858c"));
  }

  // Capó corto y nervaduras delanteras, como referencia visual del propio vehículo.
  cockpit.box([0, 0.55, -5.08], [3.02, 0.13, 1.62], hex("#202a31"), hex("#111a21"));
  cockpit.beam([-1.18, 0.64, -4.58], [-1.1, 0.64, -5.75], 0.045, hex("#46525a"));
  cockpit.beam([1.18, 0.64, -4.58], [1.1, 0.64, -5.75], 0.045, hex("#46525a"));
  cockpit.beam([-1.12, 0.61, -5.78], [1.12, 0.61, -5.78], 0.06, hex("#38454d"));

  // Marco del parabrisas con sellos de goma y limpiaparabrisas en la base.
  cockpit.beam([-1.62, 0.92, -2.15], [-1.78, 2.25, -4.65], 0.18, hex("#11181d"));
  cockpit.beam([1.62, 0.92, -2.15], [1.78, 2.25, -4.65], 0.18, hex("#11181d"));
  cockpit.beam([-1.78, 2.25, -4.65], [1.78, 2.25, -4.65], 0.17, hex("#11181d"));
  cockpit.beam([-1.62, 0.94, -2.15], [1.62, 0.94, -2.15], 0.13, hex("#1a2126"));
  cockpit.beam([-1.58, 1.04, -2.25], [-1.74, 1.62, -3.34], 0.055, hex("#59636a"));
  cockpit.beam([1.58, 1.04, -2.25], [1.74, 1.62, -3.34], 0.055, hex("#59636a"));
  cockpit.beam([-1.38, 0.965, -2.19], [-0.27, 0.965, -2.19], 0.032, hex("#090e12"));
  cockpit.beam([0.27, 0.965, -2.19], [1.38, 0.965, -2.19], 0.032, hex("#090e12"));

  return cockpit;
}
function buildWindshield() {
  const glass = new MeshBuilder();
  glass.quad(
    [-1.62, 0.98, -2.18],
    [1.62, 0.98, -2.18],
    [1.75, 2.2, -4.58],
    [-1.75, 2.2, -4.58],
    hex("#8ca6aa"),
  );
  // Reflejos fríos muy tenues sobre el cristal.
  glass.quad(
    [-1.48, 1.72, -3.58],
    [-1.37, 1.76, -3.66],
    [-0.84, 2.04, -4.28],
    [-0.97, 2.02, -4.22],
    hex("#c0b9a0"),
  );
  glass.quad(
    [1.42, 1.78, -3.7],
    [1.49, 1.82, -3.8],
    [1.12, 2.04, -4.27],
    [1.04, 2.01, -4.19],
    hex("#879b9d"),
  );
  // Ventanillas delanteras, traseras y luneta: vidrio tenue para conservar el exterior visible.
  glass.quad([-1.76, 1.2, -2.18], [-1.76, 2.12, -2.18], [-1.76, 2.12, -0.08], [-1.76, 1.2, -0.08], hex("#81999e"));
  glass.quad([1.76, 1.2, -2.18], [1.76, 1.2, -0.08], [1.76, 2.12, -0.08], [1.76, 2.12, -2.18], hex("#81999e"));
  glass.quad([-1.76, 1.2, -0.08], [-1.76, 2.12, -0.08], [-1.76, 2.12, 2.55], [-1.76, 1.2, 2.55], hex("#81999e"));
  glass.quad([1.76, 1.2, -0.08], [1.76, 1.2, 2.55], [1.76, 2.12, 2.55], [1.76, 2.12, -0.08], hex("#81999e"));
  glass.quad([-1.62, 1.15, 2.78], [1.62, 1.15, 2.78], [1.58, 2.12, 2.78], [-1.58, 2.12, 2.78], hex("#81999e"));
  return glass;
}

function buildWindshieldCracks() {
  const cracks = new MeshBuilder();
  const bright = hex("#d8e0dc");
  const shadow = hex("#91a5aa");
  const centerX = 0.04;
  const centerY = 1.56;
  const glassPoint = (x: number, y: number): V3 => [
    x,
    y,
    -2.18 - ((y - 0.98) / 1.22) * 2.4 + 0.035,
  ];
  const origin = glassPoint(centerX, centerY);
  const rays = [
    [-0.16, 0.99, 0.48], [0.72, 0.69, 0.55], [0.99, 0.12, 0.44],
    [0.78, -0.63, 0.5], [0.16, -0.99, 0.4], [-0.7, -0.72, 0.49],
    [-0.99, -0.08, 0.46], [-0.78, 0.62, 0.52], [0.42, 0.91, 0.38],
    [-0.43, -0.9, 0.36],
  ];
  for (let i = 0; i < rays.length; i++) {
    const [dx, dy, length] = rays[i]!;
    const endX = centerX + dx * length;
    const endY = centerY + dy * length;
    const kinkX = centerX + dx * length * 0.54 + (i % 2 ? 0.035 : -0.028);
    const kinkY = centerY + dy * length * 0.54 + (i % 3 ? 0.025 : -0.02);
    const kink = glassPoint(kinkX, kinkY);
    const end = glassPoint(endX, endY);
    cracks.beam(origin, kink, 0.014, bright);
    cracks.beam(kink, end, 0.01, i % 2 ? bright : shadow);
    if (i % 2 === 0) {
      const branchStart = glassPoint(centerX + dx * length * 0.42, centerY + dy * length * 0.42);
      const branchEnd = glassPoint(
        centerX + dx * length * 0.35 - dy * 0.12,
        centerY + dy * length * 0.35 + dx * 0.12,
      );
      cracks.beam(branchStart, branchEnd, 0.008, shadow);
    }
  }
  // Dos microfisuras que salen del punto de impacto, sin cubrir la visión frontal.
  cracks.beam(origin, glassPoint(centerX + 0.19, centerY + 0.17), 0.018, bright);
  cracks.beam(origin, glassPoint(centerX - 0.2, centerY - 0.14), 0.016, shadow);
  return cracks;
}

function makeShader(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) throw new Error("No se pudo crear el shader");
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const message = gl.getShaderInfoLog(shader) || "Error de compilación gráfica";
    gl.deleteShader(shader);
    throw new Error(message);
  }
  return shader;
}


type MotionBlurPipeline = {
  framebuffer: WebGLFramebuffer;
  colorTexture: WebGLTexture;
  depthTexture: WebGLTexture | null;
  depthRenderbuffer: WebGLRenderbuffer | null;
  program: WebGLProgram;
  quadBuffer: WebGLBuffer;
  positionLocation: number;
  sceneLocation: WebGLUniformLocation | null;
  depthLocation: WebGLUniformLocation | null;
  inverseViewProjectionLocation: WebGLUniformLocation | null;
  lagViewProjectionLocation: WebGLUniformLocation | null;
  fallbackVelocityLocation: WebGLUniformLocation | null;
  useDepthTextureLocation: WebGLUniformLocation | null;
  exposureLocation: WebGLUniformLocation | null;
  width: number;
  height: number;
  useDepthTexture: boolean;
  ready: boolean;
};

const MOTION_BLUR_VERTEX_SHADER = `
attribute vec2 aPosition;
varying vec2 vUv;
void main() {
  vUv = aPosition * 0.5 + 0.5;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

function createMotionBlurFragmentShader(precision: string) {
  return `
precision ${precision} float;
uniform sampler2D uSceneTexture;
uniform sampler2D uDepthTexture;
uniform mat4 uInverseViewProjection;
uniform mat4 uLagViewProjection;
uniform vec2 uFallbackVelocity;
uniform float uUseDepthTexture;
uniform float uExposure;
varying vec2 vUv;

vec2 cameraVelocity() {
  if (uUseDepthTexture > 0.5) {
    float depth = texture2D(uDepthTexture, vUv).r;
    vec4 world = uInverseViewProjection * vec4(vUv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
    if (abs(world.w) > 0.00001) {
      world /= world.w;
      vec4 lagClip = uLagViewProjection * world;
      if (lagClip.w > 0.00001) {
        vec2 lagUv = lagClip.xy / lagClip.w * 0.5 + 0.5;
        vec2 velocity = vUv - lagUv;
        if (all(lessThan(abs(velocity), vec2(0.5)))) return velocity;
      }
    }
    return vec2(0.0);
  }
  return uFallbackVelocity;
}

void main() {
  vec2 velocity = cameraVelocity();
  float movement = length(velocity);
  float movementGate = smoothstep(0.00004, 0.00065, movement);
  // Reduce a la mitad el desenfoque en todos los niveles y modos de estimación de cámara.
  vec2 blurOffset = velocity * uExposure * movementGate * 0.3;
  float blurLength = length(blurOffset);
  if (blurLength > 0.0135) blurOffset *= 0.0135 / blurLength;

  vec2 uv0 = clamp(vUv - blurOffset * 0.50, vec2(0.0), vec2(1.0));
  vec2 uv1 = clamp(vUv - blurOffset * 0.25, vec2(0.0), vec2(1.0));
  vec2 uv2 = vUv;
  vec2 uv3 = clamp(vUv + blurOffset * 0.25, vec2(0.0), vec2(1.0));
  vec2 uv4 = clamp(vUv + blurOffset * 0.50, vec2(0.0), vec2(1.0));

  vec4 c0 = texture2D(uSceneTexture, uv0);
  vec4 c1 = texture2D(uSceneTexture, uv1);
  vec4 c2 = texture2D(uSceneTexture, uv2);
  vec4 c3 = texture2D(uSceneTexture, uv3);
  vec4 c4 = texture2D(uSceneTexture, uv4);

  float alpha = c0.a * 0.12 + c1.a * 0.20 + c2.a * 0.36 + c3.a * 0.20 + c4.a * 0.12;
  vec3 premultiplied = c0.rgb * c0.a * 0.12
    + c1.rgb * c1.a * 0.20
    + c2.rgb * c2.a * 0.36
    + c3.rgb * c3.a * 0.20
    + c4.rgb * c4.a * 0.12;
  vec3 color = alpha > 0.0001 ? premultiplied / alpha : vec3(0.0);
  gl_FragColor = vec4(color, alpha);
}
`;
}

function createMotionBlurPipeline(gl: WebGLRenderingContext): MotionBlurPipeline | null {
  let vertex: WebGLShader | null = null;
  let fragment: WebGLShader | null = null;
  let program: WebGLProgram | null = null;
  let framebuffer: WebGLFramebuffer | null = null;
  let colorTexture: WebGLTexture | null = null;
  let depthTexture: WebGLTexture | null = null;
  let depthRenderbuffer: WebGLRenderbuffer | null = null;
  let quadBuffer: WebGLBuffer | null = null;
  try {
    const precisionInfo = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
    const precision = precisionInfo && precisionInfo.precision > 0 ? "highp" : "mediump";
    vertex = makeShader(gl, gl.VERTEX_SHADER, MOTION_BLUR_VERTEX_SHADER);
    fragment = makeShader(gl, gl.FRAGMENT_SHADER, createMotionBlurFragmentShader(precision));
    program = gl.createProgram();
    if (!program) throw new Error("No se pudo crear el shader de motion blur");
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program) || "No se pudo enlazar el shader de motion blur");
    }
    gl.deleteShader(vertex); vertex = null;
    gl.deleteShader(fragment); fragment = null;

    framebuffer = gl.createFramebuffer();
    colorTexture = gl.createTexture();
    if (!framebuffer || !colorTexture) throw new Error("No se pudieron crear los recursos del motion blur");
    gl.bindTexture(gl.TEXTURE_2D, colorTexture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, colorTexture, 0);

    let useDepthTexture = false;
    if (gl.getExtension("WEBGL_depth_texture")) {
      const candidate = gl.createTexture();
      if (candidate) {
        gl.bindTexture(gl.TEXTURE_2D, candidate);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT, 1, 1, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, candidate, 0);
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) {
          depthTexture = candidate;
          useDepthTexture = true;
        } else {
          gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, null, 0);
          gl.deleteTexture(candidate);
        }
      }
    }
    if (!useDepthTexture) {
      depthRenderbuffer = gl.createRenderbuffer();
      if (!depthRenderbuffer) throw new Error("No se pudo crear el buffer de profundidad");
      gl.bindRenderbuffer(gl.RENDERBUFFER, depthRenderbuffer);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, 1, 1);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depthRenderbuffer);
    }
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      throw new Error("El framebuffer de motion blur no está completo");
    }

    quadBuffer = gl.createBuffer();
    if (!quadBuffer) throw new Error("No se pudo crear la geometría de postprocesamiento");
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
      -1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1,
    ]), gl.STATIC_DRAW);
    const positionLocation = gl.getAttribLocation(program, "aPosition");
    if (positionLocation < 0) throw new Error("No se encontró el atributo del postprocesamiento");

    const pipeline: MotionBlurPipeline = {
      framebuffer, colorTexture, depthTexture, depthRenderbuffer, program, quadBuffer, positionLocation,
      sceneLocation: gl.getUniformLocation(program, "uSceneTexture"),
      depthLocation: gl.getUniformLocation(program, "uDepthTexture"),
      inverseViewProjectionLocation: gl.getUniformLocation(program, "uInverseViewProjection"),
      lagViewProjectionLocation: gl.getUniformLocation(program, "uLagViewProjection"),
      fallbackVelocityLocation: gl.getUniformLocation(program, "uFallbackVelocity"),
      useDepthTextureLocation: gl.getUniformLocation(program, "uUseDepthTexture"),
      exposureLocation: gl.getUniformLocation(program, "uExposure"),
      width: 1, height: 1, useDepthTexture, ready: true,
    };
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindRenderbuffer(gl.RENDERBUFFER, null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    return pipeline;
  } catch (error) {
    if (vertex) gl.deleteShader(vertex);
    if (fragment) gl.deleteShader(fragment);
    if (program) gl.deleteProgram(program);
    if (quadBuffer) gl.deleteBuffer(quadBuffer);
    if (depthRenderbuffer) gl.deleteRenderbuffer(depthRenderbuffer);
    if (depthTexture) gl.deleteTexture(depthTexture);
    if (colorTexture) gl.deleteTexture(colorTexture);
    if (framebuffer) gl.deleteFramebuffer(framebuffer);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindRenderbuffer(gl.RENDERBUFFER, null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    console.warn("Motion Blur no disponible; se conserva el renderizado original", error);
    return null;
  }
}

function resizeMotionBlurPipeline(gl: WebGLRenderingContext, pipeline: MotionBlurPipeline, width: number, height: number) {
  const safeWidth = Math.max(1, Math.floor(width));
  const safeHeight = Math.max(1, Math.floor(height));
  if (pipeline.width === safeWidth && pipeline.height === safeHeight) return pipeline.ready;
  gl.bindFramebuffer(gl.FRAMEBUFFER, pipeline.framebuffer);
  gl.bindTexture(gl.TEXTURE_2D, pipeline.colorTexture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, safeWidth, safeHeight, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  if (pipeline.depthTexture) {
    gl.bindTexture(gl.TEXTURE_2D, pipeline.depthTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT, safeWidth, safeHeight, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
  } else if (pipeline.depthRenderbuffer) {
    gl.bindRenderbuffer(gl.RENDERBUFFER, pipeline.depthRenderbuffer);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, safeWidth, safeHeight);
  }
  const complete = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.bindTexture(gl.TEXTURE_2D, null);
  gl.bindRenderbuffer(gl.RENDERBUFFER, null);
  if (!complete) {
    pipeline.ready = false;
    console.warn("No se pudo redimensionar el framebuffer de motion blur; se desactiva el efecto para conservar la escena");
    return false;
  }
  pipeline.width = safeWidth;
  pipeline.height = safeHeight;
  return true;
}

function drawMotionBlurComposite(
  gl: WebGLRenderingContext, pipeline: MotionBlurPipeline, inverseViewProjection: Float32Array,
  lagViewProjection: Float32Array, fallbackVelocity: [number, number], intensity: number, width: number, height: number,
) {
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, width, height);
  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.BLEND);
  gl.depthMask(false);
  gl.useProgram(pipeline.program);
  gl.bindBuffer(gl.ARRAY_BUFFER, pipeline.quadBuffer);
  gl.enableVertexAttribArray(pipeline.positionLocation);
  gl.vertexAttribPointer(pipeline.positionLocation, 2, gl.FLOAT, false, 0, 0);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, pipeline.colorTexture);
  gl.uniform1i(pipeline.sceneLocation, 0);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, pipeline.depthTexture ?? pipeline.colorTexture);
  gl.uniform1i(pipeline.depthLocation, 1);
  gl.uniformMatrix4fv(pipeline.inverseViewProjectionLocation, false, inverseViewProjection);
  gl.uniformMatrix4fv(pipeline.lagViewProjectionLocation, false, lagViewProjection);
  gl.uniform2f(pipeline.fallbackVelocityLocation, fallbackVelocity[0], fallbackVelocity[1]);
  gl.uniform1f(pipeline.useDepthTextureLocation, pipeline.useDepthTexture ? 1 : 0);
  gl.uniform1f(pipeline.exposureLocation, 0.16 + clamp(intensity, 1, 5) * 0.10);
  gl.drawArrays(gl.TRIANGLES, 0, 6);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, null);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, null);
  gl.depthMask(true);
  gl.enable(gl.DEPTH_TEST);
}

function invertMatrix4(matrix: Float32Array): Float32Array | null {
  const rows = Array.from({ length: 4 }, (_, row) => {
    const values = new Float64Array(8);
    for (let column = 0; column < 4; column++) values[column] = matrix[column * 4 + row] ?? 0;
    values[row + 4] = 1;
    return values;
  });
  for (let column = 0; column < 4; column++) {
    let pivot = column;
    for (let row = column + 1; row < 4; row++) {
      if (Math.abs(rows[row]![column]!) > Math.abs(rows[pivot]![column]!)) pivot = row;
    }
    const pivotValue = rows[pivot]![column]!;
    if (Math.abs(pivotValue) < 1e-12) return null;
    if (pivot !== column) [rows[pivot], rows[column]] = [rows[column]!, rows[pivot]!];
    const pivotRow = rows[column]!;
    for (let index = 0; index < 8; index++) pivotRow[index] = pivotRow[index]! / pivotValue;
    for (let row = 0; row < 4; row++) {
      if (row === column) continue;
      const currentRow = rows[row]!;
      const factor = currentRow[column]!;
      for (let index = 0; index < 8; index++) currentRow[index] = currentRow[index]! - factor * pivotRow[index]!;
    }
  }
  const inverse = new Float32Array(16);
  for (let row = 0; row < 4; row++) {
    for (let column = 0; column < 4; column++) inverse[column * 4 + row] = rows[row]![column + 4]!;
  }
  return inverse;
}

function projectPointToUv(point: V3, matrix: Float32Array): [number, number] | null {
  const x = matrix[0]! * point[0] + matrix[4]! * point[1] + matrix[8]! * point[2] + matrix[12]!;
  const y = matrix[1]! * point[0] + matrix[5]! * point[1] + matrix[9]! * point[2] + matrix[13]!;
  const w = matrix[3]! * point[0] + matrix[7]! * point[1] + matrix[11]! * point[2] + matrix[15]!;
  if (w <= 0.00001) return null;
  return [x / w * 0.5 + 0.5, y / w * 0.5 + 0.5];
}

function destroyMotionBlurPipeline(gl: WebGLRenderingContext, pipeline: MotionBlurPipeline | null) {
  if (!pipeline) return;
  gl.deleteBuffer(pipeline.quadBuffer);
  gl.deleteProgram(pipeline.program);
  gl.deleteTexture(pipeline.colorTexture);
  if (pipeline.depthTexture) gl.deleteTexture(pipeline.depthTexture);
  if (pipeline.depthRenderbuffer) gl.deleteRenderbuffer(pipeline.depthRenderbuffer);
  gl.deleteFramebuffer(pipeline.framebuffer);
}

const MOTION_BLUR_PREFERENCES_KEY = "patagonia-unknown-graphics-preferences";
function readMotionBlurPreferences() {
  const defaults = { enabled: false, intensity: 4 };
  if (typeof window === "undefined") return defaults;
  try {
    const stored = window.localStorage.getItem(MOTION_BLUR_PREFERENCES_KEY);
    if (!stored) return defaults;
    const parsed = JSON.parse(stored) as { motionBlurEnabled?: unknown; motionBlurIntensity?: unknown };
    return {
      enabled: typeof parsed.motionBlurEnabled === "boolean" ? parsed.motionBlurEnabled : defaults.enabled,
      intensity: typeof parsed.motionBlurIntensity === "number" && Number.isFinite(parsed.motionBlurIntensity)
        ? clamp(Math.round(parsed.motionBlurIntensity), 1, 5)
        : defaults.intensity,
    };
  } catch {
    return defaults;
  }
}


const VERTEX_SHADER = `
attribute vec3 aPosition;
attribute vec3 aNormal;
attribute vec3 aColor;
uniform mat4 uViewProjection;
uniform mat4 uView;
uniform mat4 uModel;
uniform float uCampingWindTime;
uniform float uCampingWind;
uniform float uCampingWindDirection;
uniform float uAbductionGust;
uniform vec2 uAbductionWindOrigin;
uniform float uGreyHandCurl;
varying vec3 vColor;
varying vec3 vNormal;
varying float vDepth;
varying vec3 vWorldPosition;
varying vec3 vLocalPosition;
void main() {
  vec3 localPosition = aPosition;
  vec3 localNormal = aNormal;
  float fingerWeight = smoothstep(0.18, 0.49, -aPosition.z);
  float fingerCurl = clamp(uGreyHandCurl, 0.0, 1.0) * 0.96 * fingerWeight;
  float curlCos = cos(fingerCurl);
  float curlSin = sin(fingerCurl);
  float fingerY = aPosition.y;
  float fingerZ = aPosition.z + 0.145;
  localPosition.y = fingerY * curlCos - fingerZ * curlSin;
  localPosition.z = fingerY * curlSin + fingerZ * curlCos - 0.145;
  localNormal.y = aNormal.y * curlCos - aNormal.z * curlSin;
  localNormal.z = aNormal.y * curlSin + aNormal.z * curlCos;
  vec4 world = uModel * vec4(localPosition, 1.0);
  if (uCampingWind > 0.001) {
    float canopyWeight = smoothstep(0.25, 4.2, aPosition.y);
    float plantWeight = smoothstep(0.06, 0.58, aPosition.y) * (1.0 - smoothstep(0.92, 1.5, aPosition.y));
    float heightWeight = max(canopyWeight, plantWeight * 0.62);
    float treePhase = sin(aPosition.x * 0.173 + aPosition.z * 0.117);
    float breezeWave = sin(uCampingWindTime * 0.92 + treePhase * 2.1 + aPosition.y * 0.09);
    float gustWave = sin(uCampingWindTime * 0.46 - treePhase * 1.6 + aPosition.x * 0.035);
    float windStrength = clamp(uCampingWind, 0.0, 1.45) * heightWeight;
    vec2 windDirection = vec2(cos(uCampingWindDirection), sin(uCampingWindDirection));
    float sway = (breezeWave * 0.30 + gustWave * 0.19) * windStrength;
    world.xz += windDirection * sway;
    world.xz += vec2(-windDirection.y, windDirection.x) * gustWave * 0.052 * windStrength;

    // Durante la abducción, una ráfaga de presión empuja las copas desde el OVNI.
    // El desplazamiento depende de la altura para doblar visualmente las copas y ramas.
    float abductionGust = clamp(uAbductionGust, 0.0, 1.0);
    if (abductionGust > 0.001) {
      vec2 fromUfo = aPosition.xz - uAbductionWindOrigin;
      float radialDistance = max(length(fromUfo), 1.0);
      vec2 radialDirection = fromUfo / radialDistance;
      vec2 blastDirection = normalize(mix(windDirection, radialDirection, 0.72));
      float gustFront = 0.72 + 0.28 * sin(uCampingWindTime * 1.65 - radialDistance * 0.028 + treePhase * 1.8);
      float pressureWave = sin(uCampingWindTime * 2.65 + treePhase * 3.2 + aPosition.y * 0.19)
        + 0.36 * sin(uCampingWindTime * 4.35 - treePhase * 2.3 + aPosition.x * 0.08 + aPosition.z * 0.06);
      float crownLever = 0.58 + smoothstep(1.4, 10.0, aPosition.y) * 1.15;
      float bend = pressureWave * gustFront * abductionGust * heightWeight * crownLever * 0.92;
      world.xz += blastDirection * bend;
      vec2 crossWind = vec2(-blastDirection.y, blastDirection.x);
      world.xz += crossWind * sin(uCampingWindTime * 3.25 + treePhase * 2.6 + aPosition.y * 0.13)
        * 0.24 * abductionGust * heightWeight * crownLever;
    }
  }
  vec4 viewPosition = uView * world;
  vDepth = length(viewPosition.xyz);
  vNormal = mat3(uModel) * localNormal;
  vWorldPosition = world.xyz;
  vLocalPosition = localPosition;
  vColor = aColor;
  gl_Position = uViewProjection * world;
}
`;

const FRAGMENT_SHADER = `
precision mediump float;
uniform vec2 uResolution;
uniform float uTime;
uniform vec3 uFogColor;
uniform float uFogFar;
uniform vec3 uHeadlightPosition;
uniform vec3 uCameraPosition;
uniform vec3 uFlashlightPosition;
uniform vec3 uFlashlightDirection;
uniform float uFlashlightStrength;
uniform vec3 uCampfirePosition;
uniform float uCampfireStrength;
uniform vec3 uCabinLightPosition;
uniform float uCabinLightStrength;
uniform vec3 uCabinBlueLightPosition;
uniform float uCabinBlueLightStrength;
uniform vec3 uAbductionLightPosition;
uniform float uAbductionLightStrength;
uniform vec3 uMeteorLightPosition;
uniform float uMeteorLightStrength;
uniform float uVehicleFinish;
uniform float uAlienDiscMaterial;
uniform float uOpacity;
uniform float uAlienWormMaterial;
uniform float uCowMaterial;
uniform float uGreySkinMaterial;
uniform float uCampingNightProgress;
uniform float uCampingSkyPass;
varying vec3 vColor;
varying vec3 vNormal;
varying float vDepth;
varying vec3 vWorldPosition;
varying vec3 vLocalPosition;
float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float valueNoise(vec2 p) {
  vec2 cell = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash(cell);
  float b = hash(cell + vec2(1.0, 0.0));
  float c = hash(cell + vec2(0.0, 1.0));
  float d = hash(cell + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
void main() {
  vec3 n = normalize(vNormal);
  float night = clamp(uCampingNightProgress, 0.0, 1.0);
  vec3 sunsetSun = normalize(vec3(-0.82, mix(0.20, -0.20, night), -0.57));
  float diffuse = max(dot(n, sunsetSun), 0.0);
  float goldenHour = 1.0 - smoothstep(0.42, 0.92, night);
  float ambient = 0.49 + max(n.y, 0.0) * 0.13;
  vec3 moonDirection = normalize(vec3(0.42, 0.36, 0.83));
  float moonDiffuse = max(dot(n, moonDirection), 0.0);
  float dayLight = ambient + diffuse * (0.31 + goldenHour * 0.08) + floor(diffuse * 4.0) * 0.025;
  float nightLight = 0.245 + max(n.y, 0.0) * 0.065 + moonDiffuse * 0.25;
  float light = mix(dayLight, nightLight, night);

  // Las superficies marcadas recuperan su color original antes de aplicar el material.
  // Los tres canales llevan una etiqueta interna que se decodifica antes de iluminar.
  float groundMaterialMask =
    step(1.12, vColor.r) * (1.0 - step(1.55, vColor.r)) *
    step(0.40, vColor.g) * (1.0 - step(0.71, vColor.g)) *
    step(0.49, vColor.b) * (1.0 - step(0.69, vColor.b));
  vec3 surfaceColor = vColor;
  surfaceColor.r = max(0.0, surfaceColor.r - groundMaterialMask * 1.0);
  surfaceColor.g = max(0.0, surfaceColor.g - groundMaterialMask * 0.18);
  surfaceColor.b = max(0.0, surfaceColor.b - groundMaterialMask * 0.32);
  float soilMaterialMask = groundMaterialMask * step(-0.004, surfaceColor.r - surfaceColor.g);
  float grassMaterialMask = groundMaterialMask * (1.0 - soilMaterialMask);

  if (groundMaterialMask > 0.5) {
    vec2 groundUV = vWorldPosition.xz;
    float broadNoise = valueNoise(groundUV * 0.14);
    float patchNoise = valueNoise(groundUV * 0.58);
    float fineNoise = valueNoise(groundUV * 2.35);
    float grainNoise = hash(floor(groundUV * 7.2));

    if (grassMaterialMask > 0.5) {
      float naturalVariation =
        (broadNoise - 0.5) * 0.24 +
        (patchNoise - 0.5) * 0.17 +
        (fineNoise - 0.5) * 0.085 +
        (grainNoise - 0.5) * 0.035;
      surfaceColor.rgb *= 1.0 + naturalVariation;
      surfaceColor.g += (broadNoise - 0.5) * 0.025;
      surfaceColor.r += (patchNoise - 0.5) * 0.012;

      // Manchas cálidas muy discretas: hierba seca y zonas menos densas, sin añadir plantas.
      float dryGrass = smoothstep(0.63, 0.86, broadNoise * 0.58 + patchNoise * 0.42)
        * (0.62 + fineNoise * 0.38);
      surfaceColor.rgb = mix(
        surfaceColor.rgb,
        surfaceColor.rgb * vec3(1.16, 1.12, 0.79),
        dryGrass * 0.16
      );

      // Transición de color de la pradera hacia el ripio, basada en la posición del camino existente.
      float z = groundUV.y;
      float entryT = clamp(-z / 18.0, 0.0, 1.0);
      float entryCurve = step(-18.0, z) * (1.0 - step(0.0, z)) *
        3.4 * pow(sin(3.14159265 * entryT), 2.0);
      float pathCenter = sin(z * 0.045) * 1.15 + sin(z * 0.11) * 0.22 + entryCurve;
      float pathHalfWidth = 4.25 + smoothstep(27.0, 45.0, -z) * 1.8;
      float parkingArea = 1.0 - smoothstep(12.0, 17.0, abs(z + 47.0));
      pathHalfWidth = mix(pathHalfWidth, 9.5, parkingArea);
      float pathRange = smoothstep(-96.0, -82.0, z) * (1.0 - smoothstep(10.0, 16.0, z));
      float pathDistance = abs(groundUV.x - pathCenter);
      float pathFringe = (1.0 - smoothstep(pathHalfWidth - 0.25, pathHalfWidth + 3.6, pathDistance)) * pathRange;
      vec3 soilBlend = vec3(0.31, 0.265, 0.205) * (0.92 + patchNoise * 0.16);
      surfaceColor.rgb = mix(surfaceColor.rgb, soilBlend, pathFringe * 0.37);

      // La franja exterior de la ribera mezcla pasto, limo y grava sin tocar el agua.
      float riverCenter = -142.0 + sin(groundUV.x * 0.018) * 11.0 + sin(groundUV.x * 0.047 + 1.1) * 3.8;
      float riverWidth = 9.6 + sin(groundUV.x * 0.023) * 1.25;
      float riverDistance = abs(groundUV.y - riverCenter);
      float bankEdge = smoothstep(riverWidth - 0.35, riverWidth + 0.8, riverDistance)
        * (1.0 - smoothstep(riverWidth + 0.8, riverWidth + 9.0, riverDistance));
      vec3 bankColor = mix(vec3(0.29, 0.30, 0.25), vec3(0.39, 0.35, 0.27), patchNoise);
      surfaceColor.rgb = mix(surfaceColor.rgb, bankColor, bankEdge * (0.20 + fineNoise * 0.12));
    }

    if (soilMaterialMask > 0.5) {
      float soilBroad = valueNoise(groundUV * 0.24);
      float soilFine = valueNoise(groundUV * 2.8);
      float gravelGrain = hash(floor(groundUV * 6.4));
      float soilVariation = (soilBroad - 0.5) * 0.20 + (soilFine - 0.5) * 0.13;
      surfaceColor.rgb *= 0.89 + soilVariation;
      surfaceColor.rgb += vec3(0.018, 0.014, 0.009) * (soilBroad - 0.5);
      surfaceColor.rgb += vec3(0.05, 0.043, 0.031) * step(0.91, gravelGrain) * 0.20;
    }
  }

  // Haz cálido de los faros: ilumina el asfalto, la vegetación cercana y los bordes del camino.
  vec3 fromHeadlight = vWorldPosition - uHeadlightPosition;
  float ahead = max(0.0, -fromHeadlight.z);
  float beamWidth = 0.58 + ahead * 0.12;
  float beamSide = 1.0 - smoothstep(beamWidth * 0.64, beamWidth, abs(fromHeadlight.x));
  float beamDistance = 1.0 - smoothstep(4.0, 41.0, ahead);
  float beamHeight = 1.0 - smoothstep(0.65, 4.9, fromHeadlight.y);
  float headlight = beamSide * beamDistance * beamHeight * smoothstep(0.0, 3.0, ahead);
  light += headlight * 0.92;
  vec3 fromFlashlight = vWorldPosition - uFlashlightPosition;
  float flashlightDistance = length(fromFlashlight);
  vec3 flashlightRay = fromFlashlight / max(flashlightDistance, 0.001);
  float flashlightCone = dot(normalize(uFlashlightDirection), flashlightRay);
  float flashlightSpot = smoothstep(0.80, 0.94, flashlightCone);
  float flashlightRange = 1.0 - smoothstep(2.0, 42.0, flashlightDistance);
  float flashlightDiffuse = max(dot(n, -flashlightRay), 0.0);
  float flashlightLight = flashlightSpot * flashlightRange * uFlashlightStrength;
  light += flashlightLight * (0.22 + flashlightDiffuse * 1.75);

  vec3 daylightTone = mix(vec3(1.08, 0.95, 0.86), vec3(1.14, 0.84, 0.67), goldenHour * 0.72);
  vec3 moonlightTone = vec3(0.77, 0.86, 1.08);
  vec3 color = surfaceColor * light * mix(daylightTone, moonlightTone, night);
  color += surfaceColor * vec3(1.0, 0.38, 0.13) * diffuse * goldenHour * 0.045;
  color += vec3(1.0, 0.78, 0.52) * headlight * 0.30;
  color += vec3(1.0, 0.91, 0.73) * flashlightLight * 0.075;
  if (uCowMaterial > 0.5) {
    float coatGrain = valueNoise(vWorldPosition.xz * 12.0);
    float fineGrain = valueNoise(vWorldPosition.xy * 27.0);
    float furStrand = sin(dot(vWorldPosition, vec3(17.3, 31.7, 23.1))) * 0.5 + 0.5;
    color *= 1.0 + (coatGrain - 0.5) * 0.075 + (fineGrain - 0.5) * 0.045 + (furStrand - 0.5) * 0.018;
  }
  if (uAlienWormMaterial > 0.5) {
    vec3 eyeDirection = normalize(uCameraPosition - vWorldPosition);
    vec3 halfDirection = normalize(eyeDirection - flashlightRay);
    float wetSpecular = pow(max(dot(n, halfDirection), 0.0), 42.0);
    float subtleRim = pow(1.0 - max(dot(n, eyeDirection), 0.0), 3.2);
    color += vec3(0.27, 0.62, 0.72) * wetSpecular * flashlightLight * 2.15;
    color += vec3(0.025, 0.095, 0.12) * subtleRim * (0.025 + flashlightLight * 0.12);
  }
  if (uGreySkinMaterial > 0.5) {
    float broadPores = valueNoise(vWorldPosition.xy * 4.2 + vWorldPosition.zz * 1.3);
    float finePores = valueNoise(vWorldPosition.xz * 27.0 + vWorldPosition.yy * 11.0);
    float poreGrain = hash(floor(vWorldPosition.xy * 118.0) + floor(vWorldPosition.z * 113.0));
    float microRoughness = 0.62 + broadPores * 0.13;
    vec3 skinView = normalize(uCameraPosition - vWorldPosition);
    vec3 skinLightDirection = normalize(mix(sunsetSun, moonDirection, night));
    vec3 skinHalf = normalize(skinView + skinLightDirection);
    float softSpecular = pow(max(dot(n, skinHalf), 0.0), mix(30.0, 13.0, microRoughness));
    float skinRim = pow(1.0 - max(dot(n, skinView), 0.0), 3.1);
    float eyeMask = 1.0 - smoothstep(0.035, 0.13, dot(vColor, vec3(0.333)));
    color *= 0.982 + (broadPores - 0.5) * 0.075 + (finePores - 0.5) * 0.038 + (poreGrain - 0.5) * 0.018;
    color += vec3(0.095, 0.12, 0.14) * softSpecular * (0.28 + flashlightLight * 0.9);
    color += vec3(0.025, 0.055, 0.07) * skinRim * 0.085;
    color += vec3(0.20, 0.23, 0.26) * pow(max(dot(n, normalize(skinView + normalize(vec3(-0.22, 0.48, -0.85)))), 0.0), 46.0) * eyeMask * 0.24;
  }
  vec3 fromCampfire = uCampfirePosition - vWorldPosition;
  float campfireDistance = length(fromCampfire);
  vec3 campfireDirection = fromCampfire / max(campfireDistance, 0.001);
  float campfireFalloff = 1.0 - smoothstep(1.5, 13.5, campfireDistance);
  float campfireDiffuse = max(dot(n, campfireDirection), 0.0);
  float campfireLight = campfireFalloff * (0.20 + campfireDiffuse * 0.80) * uCampfireStrength;
  color += surfaceColor * vec3(1.0, 0.46, 0.19) * campfireLight * 0.92;
  color += vec3(1.0, 0.30, 0.075) * campfireFalloff * uCampfireStrength * 0.035;
  vec3 fromCabinLight = uCabinLightPosition - vWorldPosition;
  float cabinLightDistance = length(fromCabinLight);
  vec3 cabinLightDirection = fromCabinLight / max(cabinLightDistance, 0.001);
  float cabinLightFalloff = (1.0 - smoothstep(1.1, 10.5, cabinLightDistance)) * uCabinLightStrength;
  float cabinLightDiffuse = max(dot(n, cabinLightDirection), 0.0);
  float cabinLight = cabinLightFalloff * (0.24 + cabinLightDiffuse * 0.76);
  color += surfaceColor * vec3(1.0, 0.58, 0.31) * cabinLight * 0.94;
  color += vec3(1.0, 0.49, 0.24) * cabinLightFalloff * 0.055;
  vec3 fromCabinBlueLight = uCabinBlueLightPosition - vWorldPosition;
  float cabinBlueDistance = length(fromCabinBlueLight);
  vec3 cabinBlueDirection = fromCabinBlueLight / max(cabinBlueDistance, 0.001);
  float cabinBlueFalloff = (1.0 - smoothstep(0.45, 9.2, cabinBlueDistance)) * uCabinBlueLightStrength;
  float cabinBlueDiffuse = max(dot(n, cabinBlueDirection), 0.0);
  color += surfaceColor * vec3(0.13, 0.36, 1.0) * cabinBlueFalloff * (0.22 + cabinBlueDiffuse * 1.12) * 1.75;
  color += vec3(0.09, 0.28, 0.95) * cabinBlueFalloff * 0.12;
  vec3 fromAbductionLight = uAbductionLightPosition - vWorldPosition;
  float abductionLightDistance = length(fromAbductionLight);
  vec3 abductionLightDirection = fromAbductionLight / max(abductionLightDistance, 0.001);
  float abductionFalloff = (1.0 - smoothstep(1.0, 19.5, abductionLightDistance)) * uAbductionLightStrength;
  float abductionDiffuse = max(dot(n, abductionLightDirection), 0.0);
  color += surfaceColor * vec3(0.18, 0.43, 1.0) * abductionFalloff * (0.18 + abductionDiffuse * 0.98) * 1.55;
  color += vec3(0.18, 0.42, 1.0) * abductionFalloff * 0.105;
  vec3 fromMeteorLight = uMeteorLightPosition - vWorldPosition;
  float meteorDistance = length(fromMeteorLight);
  float meteorFalloff = (1.0 - smoothstep(3.5, 68.0, meteorDistance)) * uMeteorLightStrength;
  float meteorDiffuse = max(dot(n, fromMeteorLight / max(meteorDistance, 0.001)), 0.0);
  color += surfaceColor * vec3(1.0, 0.38, 0.14) * meteorFalloff * (0.28 + meteorDiffuse * 1.05);
  color += vec3(1.0, 0.26, 0.075) * meteorFalloff * 0.045;
  float emissive = smoothstep(0.70, 0.96, max(max(surfaceColor.r, surfaceColor.g), surfaceColor.b));
  color += surfaceColor * emissive * 0.28;

  // Acabado exterior opcional del auto: brillos metálicos y reflejos de cielo solo al explorar a pie.
  vec3 viewDirection = normalize(uCameraPosition - vWorldPosition);
  float viewFacing = max(dot(n, viewDirection), 0.0);
  float moonGlint = pow(max(dot(reflect(-moonDirection, n), viewDirection), 0.0), 18.0) * night;
  color += vec3(0.14, 0.2, 0.34) * moonGlint * 0.28 * (1.0 - groundMaterialMask);
  float paintRim = pow(1.0 - viewFacing, 3.2);
  float sunGlint = pow(max(dot(reflect(-sunsetSun, n), viewDirection), 0.0), 22.0) * (1.0 - night);
  if(uAlienDiscMaterial>0.5){
    float microRoughness=0.19+valueNoise(vLocalPosition.xz*8.5)*0.16+valueNoise(vLocalPosition.xy*31.0)*0.055;
    float flashlightSpecular=pow(max(dot(reflect(flashlightRay,n),viewDirection),0.0),mix(76.0,21.0,microRoughness))*flashlightLight;
    float moonSpecular=pow(max(dot(reflect(-moonDirection,n),viewDirection),0.0),mix(38.0,13.0,microRoughness))*night;
    float sunSpecular=pow(max(dot(reflect(-sunsetSun,n),viewDirection),0.0),mix(54.0,18.0,microRoughness))*(1.0-night);
    float fresnel=pow(1.0-max(dot(n,viewDirection),0.0),3.6);
    float brushed=valueNoise(vLocalPosition.xy*58.0)*0.048+valueNoise(vLocalPosition.xz*4.6)*0.042;
    float anisotropicGrain=0.5+0.5*sin(vLocalPosition.x*116.0+valueNoise(vLocalPosition.yz*6.0)*7.0);
    float scratch=step(0.991,hash(floor(vLocalPosition.xz*91.0)))*0.16;
    vec3 reflectedEnvironment=mix(vec3(0.035,0.052,0.066),vec3(0.25,0.34,0.39),0.20+max(n.y,0.0)*0.38);
    vec3 metalBase=surfaceColor*(0.47+light*0.48)+reflectedEnvironment*(0.30+fresnel*0.50);
    metalBase*=1.0-(brushed-0.045)*0.74-(anisotropicGrain-0.5)*0.045+scratch;
    metalBase+=vec3(0.012,0.027,0.034)*fresnel*0.55;
    vec3 metallicReflection=vec3(0.82,0.92,0.96)*flashlightSpecular*1.85
      +vec3(0.39,0.54,0.62)*moonSpecular*0.52
      +vec3(0.92,0.82,0.68)*sunSpecular*0.34
      +vec3(0.18,0.39,0.47)*fresnel*0.13;
    color=mix(color,metalBase+metallicReflection+reflectedEnvironment*fresnel*0.36,uAlienDiscMaterial);
  }
  float paintMask = uVehicleFinish
    * step(0.055, vColor.r) * (1.0 - step(0.39, vColor.r))
    * step(0.065, vColor.g) * (1.0 - step(0.44, vColor.g))
    * step(0.075, vColor.b) * (1.0 - step(0.47, vColor.b));
  float glassMask = uVehicleFinish
    * step(0.27, vColor.r) * step(0.34, vColor.g)
    * step(0.36, vColor.b) * (1.0 - step(0.48, vColor.b));
  vec3 paintReflection = color * 0.84
    + vec3(0.08, 0.13, 0.17) * paintRim * 0.34
    + vec3(1.0, 0.76, 0.52) * sunGlint * 0.42
    + vec3(0.12, 0.18, 0.23) * max(n.y, 0.0) * 0.12;
  color = mix(color, paintReflection, paintMask);
  vec3 glassReflection = color * 0.58
    + vec3(0.09, 0.17, 0.23) * 0.58
    + vec3(0.58, 0.68, 0.76) * paintRim * 0.38
    + vec3(1.0, 0.78, 0.55) * sunGlint * 0.16;
  color = mix(color, glassReflection, glassMask);

  // Agua del camping: corriente longitudinal, pequeñas ondas cruzadas y reflejos discretos.
  // Se reutilizan las caras y el reloj del shader; no se crea una segunda superficie.
  float waterMask = step(vColor.r, 0.10) * step(0.20, vColor.g) * step(0.30, vColor.b);
  if (waterMask > 0.5) {
    vec2 riverLocal = vLocalPosition.xz;
    float flowA = sin(riverLocal.x * 0.31 - uTime * 1.22 + riverLocal.y * 0.12);
    float flowB = sin(riverLocal.x * 0.67 - uTime * 1.78 + sin(riverLocal.y * 0.31) * 0.72);
    float crossRipple = sin(riverLocal.y * 0.82 + uTime * 0.63 + riverLocal.x * 0.08);
    float current = flowA * 0.48 + flowB * 0.34 + crossRipple * 0.18;
    float ripple = smoothstep(0.12, 0.82, current);
    float fineRipple = pow(0.5 + 0.5 * sin(riverLocal.x * 0.92 - uTime * 2.05 + riverLocal.y * 0.2), 9.0);
    float skyReflection = pow(0.5 + 0.5 * sin(riverLocal.x * 0.095 + uTime * 0.12), 8.0);
    float mountainReflection = pow(0.5 + 0.5 * sin(riverLocal.y * 0.105 + sin(riverLocal.x * 0.021) * 0.85), 7.0);
    float forestReflection = pow(0.5 + 0.5 * sin(riverLocal.x * 0.071 + sin(riverLocal.y * 0.046) * 1.7), 10.0);

    float riverCenter = -142.0 + sin(riverLocal.x * 0.018) * 11.0 + sin(riverLocal.x * 0.047 + 1.1) * 3.8;
    float riverHalfWidth = 9.6 + sin(riverLocal.x * 0.023) * 1.25;
    float shoreDistance = abs(riverLocal.y - riverCenter);
    float shallowEdge = smoothstep(riverHalfWidth - 2.55, riverHalfWidth - 0.3, shoreDistance);
    float foamBand = smoothstep(riverHalfWidth - 2.0, riverHalfWidth - 0.35, shoreDistance);
    float foamWave = sin(riverLocal.x * 0.29 - uTime * 1.38 + sin(riverLocal.y * 0.42) * 1.1)
      * cos(riverLocal.x * 0.61 + uTime * 0.74 + riverLocal.y * 0.12);
    float brokenFoam = foamBand * smoothstep(0.48, 0.9, 0.5 + 0.5 * foamWave);

    color += vec3(0.026, 0.105, 0.13) * ripple;
    color += vec3(0.055, 0.085, 0.095) * fineRipple * 0.48;
    color += vec3(0.14, 0.1, 0.052) * skyReflection * 0.25;
    color += vec3(0.045, 0.09, 0.13) * mountainReflection * 0.24;
    color -= vec3(0.012, 0.045, 0.038) * forestReflection * 0.72;
    // La franja somera aclara los bordes y simula el fondo visible bajo poca profundidad,
    // sin transparencia real ni problemas de ordenamiento de superficies.
    color += vec3(0.018, 0.052, 0.052) * shallowEdge;
    color += vec3(0.20, 0.29, 0.30) * brokenFoam * 0.22;

    float moonWaterReflection = smoothstep(0.5, 0.94, night);
    float moonWaterGlitter = pow(0.5 + 0.5 * sin(riverLocal.x * 0.18 + riverLocal.y * 0.055 - uTime * 0.24), 14.0);
    color += vec3(0.13, 0.22, 0.42) * moonWaterReflection * (0.14 + moonWaterGlitter * 0.72);
  }
  float campingSkyAlpha = 1.0;
  if (uCampingSkyPass > 0.5 && uCampingSkyPass < 1.5) {
    float horizon = smoothstep(0.12, 0.72, vColor.r);
    vec3 nightZenith = vec3(0.006, 0.012, 0.034);
    vec3 nightHorizon = vec3(0.022, 0.033, 0.073);
    vec3 nightSky = mix(nightZenith, nightHorizon, horizon);
    color = mix(vColor, nightSky, night);
    vec3 sunsetHaze = vec3(0.30, 0.085, 0.035) * pow(horizon, 1.7) * (1.0 - night) * 0.42;
    color += sunsetHaze;
  } else if (uCampingSkyPass > 1.5 && uCampingSkyPass < 2.5) {
    color = vColor;
  } else if (uCampingSkyPass > 2.5 && uCampingSkyPass < 3.5) {
    vec3 nightCloud = vColor * vec3(0.34, 0.42, 0.68);
    color = mix(vColor, nightCloud, night);
  } else if (uCampingSkyPass > 3.5 && uCampingSkyPass < 4.5) {
    vec3 nightNebula = vColor * vec3(0.68, 0.75, 1.08);
    color = mix(vColor, nightNebula, night);
  } else if (uCampingSkyPass > 4.5 && uCampingSkyPass < 5.5) {
    // Parpadeo determinista por estrella: cada celda conserva su fase, velocidad
    // e intensidad, evitando que el firmamento completo pulse al mismo tiempo.
    vec3 direction = normalize(vLocalPosition);
    vec2 starCell = floor(direction.xz * 230.0 + vec2(direction.y * 73.0, direction.y * 151.0));
    float seed = hash(starCell + vec2(7.1, 31.7));
    float variation = hash(starCell + vec2(41.3, 19.1));
    float twinkle = smoothstep(0.56, 0.91, variation);
    float frequency = mix(0.72, 2.55, hash(starCell + vec2(93.2, 57.7)));
    float amplitude = mix(0.035, 0.16, hash(starCell + vec2(13.7, 81.4)));
    float pulse = 0.5 + 0.5 * sin(uTime * frequency + seed * 6.2831853);
    color = vColor * (1.0 + twinkle * (pulse - 0.5) * 2.0 * amplitude);
  } else if (uCampingSkyPass > 5.5 && uCampingSkyPass < 6.5) {
    // Nube galáctica procedural sobre una cinta esférica. Todos los campos
    // dependen de la dirección 3D, no de UV rectangulares ni de tarjetas.
    vec3 direction = normalize(vLocalPosition);
    vec3 galacticPole = normalize(vec3(0.22, 0.62, 0.75));
    float broad = valueNoise(vec2(
      direction.x * 8.0 + direction.z * 3.7,
      direction.y * 9.0 - direction.z * 2.6
    ));
    float medium = valueNoise(vec2(
      direction.y * 24.0 + direction.x * 13.0,
      direction.z * 21.0 - direction.x * 11.0
    ));
    float fine = valueNoise(vec2(
      direction.z * 67.0 + direction.y * 29.0,
      direction.x * 61.0 - direction.y * 17.0
    ));
    float filaments = valueNoise(vec2(
      direction.x * 143.0 + direction.z * 57.0,
      direction.y * 131.0 - direction.z * 43.0
    ));
    float dustNoise = valueNoise(vec2(
      direction.y * 39.0 + direction.x * 19.0,
      direction.z * 35.0 - direction.x * 23.0
    ));
    float warp = (broad - 0.5) * 0.105 + (medium - 0.5) * 0.034;
    float distanceToBand = abs(dot(direction, galacticPole) + warp);
    float bandWidth = 0.052 + broad * 0.035;
    float bandMask = 1.0 - smoothstep(bandWidth, bandWidth + 0.145, distanceToBand);
    float cloudDensity = clamp(broad * 0.34 + medium * 0.40 + fine * 0.26, 0.0, 1.0);
    float cloudClumps = smoothstep(0.34, 0.73, cloudDensity);
    float brightCore = 1.0 - smoothstep(0.008, 0.062, distanceToBand);
    float darkDustLane = smoothstep(0.53, 0.78, dustNoise)
      * (1.0 - smoothstep(0.045, 0.18, distanceToBand));
    float fineWisps = smoothstep(0.40, 0.82, filaments);

    vec3 coolCloud = mix(vec3(0.19, 0.25, 0.42), vec3(0.62, 0.69, 0.84), cloudClumps);
    vec3 violetCloud = mix(vec3(0.19, 0.18, 0.31), vec3(0.43, 0.36, 0.55), broad);
    vec3 galaxyColor = mix(coolCloud, violetCloud, 0.18 + 0.24 * (1.0 - medium));
    galaxyColor = mix(galaxyColor, vec3(0.78, 0.81, 0.89), clamp(brightCore * 0.34 + fineWisps * 0.15, 0.0, 0.48));
    galaxyColor = mix(galaxyColor, vec3(0.012, 0.018, 0.038), darkDustLane * 0.78);
    color = galaxyColor * (0.84 + cloudClumps * 0.30 + brightCore * 0.12);
    campingSkyAlpha = clamp(
      bandMask * (0.045 + cloudClumps * 0.43 + fineWisps * 0.13 + brightCore * 0.12),
      0.0,
      0.66
    );
  }
  vec3 highlights = max(color - vec3(0.52, 0.56, 0.62), vec3(0.0));
  color += highlights * 0.18;
  float fog = smoothstep(58.0, uFogFar, vDepth);
  if (uCampingSkyPass > 0.5) fog = 0.0;
  color = mix(color, uFogColor, fog);
  float scan = 1.0 - 0.022 * (0.5 + 0.5 * sin(gl_FragCoord.y * 3.14159));
  float grain = (hash(floor(gl_FragCoord.xy * 0.72) + floor(uTime * 8.0)) - 0.5) * 0.022;
  float tearSeed = hash(vec2(floor(uTime * 0.82), 19.0));
  float tear = step(0.992, tearSeed) * step(0.0, 2.0 - abs(gl_FragCoord.y - mod(uTime * 53.0, max(uResolution.y, 1.0))));
  color = color * scan + grain + tear * 0.035;
  vec2 uv = gl_FragCoord.xy / max(uResolution, vec2(1.0));
  float vignette = 1.0 - smoothstep(0.2, 0.94, length((uv - 0.5) * vec2(1.0, 0.82)));
  color *= mix(0.72, 1.0, vignette);
  color += vec3(0.003, 0.006, 0.014);
  gl_FragColor = vec4(color, uOpacity * campingSkyAlpha);
}
`;

function perspective(fov: number, aspect: number, near: number, far: number) {
  const f = 1 / Math.tan(fov / 2);
  const nf = 1 / (near - far);
  return new Float32Array([
    f / aspect, 0, 0, 0,
    0, f, 0, 0,
    0, 0, (far + near) * nf, -1,
    0, 0, 2 * far * near * nf, 0,
  ]);
}

function lookAt(eye: V3, target: V3, up: V3) {
  const z = norm(sub(eye, target));
  const x = norm(cross(up, z));
  const y = cross(z, x);
  return new Float32Array([
    x[0], y[0], z[0], 0,
    x[1], y[1], z[1], 0,
    x[2], y[2], z[2], 0,
    -dot(x, eye), -dot(y, eye), -dot(z, eye), 1,
  ]);
}

function multiply(a: Float32Array, b: Float32Array) {
  const out = new Float32Array(16);
  for (let column = 0; column < 4; column++) {
    for (let row = 0; row < 4; row++) {
      out[column * 4 + row] =
        a[row]! * b[column * 4]! +
        a[4 + row]! * b[column * 4 + 1]! +
        a[8 + row]! * b[column * 4 + 2]! +
        a[12 + row]! * b[column * 4 + 3]!;
    }
  }
  return out;
}

function projectToViewport(point: V3, viewProjection: Float32Array, width: number, height: number) {
  const clipX = viewProjection[0]! * point[0] + viewProjection[4]! * point[1] + viewProjection[8]! * point[2] + viewProjection[12]!;
  const clipY = viewProjection[1]! * point[0] + viewProjection[5]! * point[1] + viewProjection[9]! * point[2] + viewProjection[13]!;
  const clipW = viewProjection[3]! * point[0] + viewProjection[7]! * point[1] + viewProjection[11]! * point[2] + viewProjection[15]!;
  if (clipW <= 0.001) return null;
  const ndcX = clipX / clipW;
  const ndcY = clipY / clipW;
  if (Math.abs(ndcX) > 1.5 || Math.abs(ndcY) > 1.5) return null;
  return {
    x: (ndcX * 0.5 + 0.5) * width,
    y: (1 - (ndcY * 0.5 + 0.5)) * height,
  };
}

function translation(x: number, y: number, z: number) {
  const matrix = new Float32Array(16);
  matrix[0] = 1; matrix[5] = 1; matrix[10] = 1; matrix[15] = 1;
  matrix[12] = x; matrix[13] = y; matrix[14] = z;
  return matrix;
}

function rotationY(angle: number) {
  const matrix = new Float32Array(16);
  const cosine = Math.cos(angle), sine = Math.sin(angle);
  matrix[0]=cosine;matrix[2]=-sine;matrix[5]=1;matrix[8]=sine;matrix[10]=cosine;matrix[15]=1;
  return matrix;
}
function rotationX(angle:number){const m=new Float32Array(16),c=Math.cos(angle),q=Math.sin(angle);m[0]=1;m[5]=c;m[6]=q;m[9]=-q;m[10]=c;m[15]=1;return m;}
function rotationZ(angle:number){const m=new Float32Array(16),c=Math.cos(angle),q=Math.sin(angle);m[0]=c;m[1]=q;m[4]=-q;m[5]=c;m[10]=1;m[15]=1;return m;}
function scaling(x:number,y:number,z:number){
  const matrix=new Float32Array(16);
  matrix[0]=x;matrix[5]=y;matrix[10]=z;matrix[15]=1;
  return matrix;
}

function createMesh(gl: WebGLRenderingContext, builder: MeshBuilder): Mesh {
  const data = builder.data();
  const buffer = gl.createBuffer();
  if (!buffer) throw new Error("No se pudo reservar la geometría 3D");
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  return { buffer, count: data.length / 9 };
}

function bindMesh(
  gl: WebGLRenderingContext,
  program: WebGLProgram,
  mesh: Mesh,
  viewProjection: Float32Array,
  view: Float32Array,
  model: Float32Array,
  opacity = 1,
  vehicleFinish = 0,
  skyPass = 0,
  alienWormMaterial = 0,
  cowMaterial = 0,
  greySkinMaterial = 0,
  greyHandCurl = 0,
) {
  gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffer);
  const stride = 9 * Float32Array.BYTES_PER_ELEMENT;
  let locations = meshProgramLocationsCache.get(program);
  if (!locations) {
    locations = {
      position:gl.getAttribLocation(program,"aPosition"),
      normal:gl.getAttribLocation(program,"aNormal"),
      color:gl.getAttribLocation(program,"aColor"),
      viewProjection:gl.getUniformLocation(program,"uViewProjection"),
      view:gl.getUniformLocation(program,"uView"),
      model:gl.getUniformLocation(program,"uModel"),
      opacity:gl.getUniformLocation(program,"uOpacity"),
      vehicleFinish:gl.getUniformLocation(program,"uVehicleFinish"),
      campingSkyPass:gl.getUniformLocation(program,"uCampingSkyPass"),
      alienWormMaterial:gl.getUniformLocation(program,"uAlienWormMaterial"),
      cowMaterial:gl.getUniformLocation(program,"uCowMaterial"),
      greySkinMaterial:gl.getUniformLocation(program,"uGreySkinMaterial"),
      greyHandCurl:gl.getUniformLocation(program,"uGreyHandCurl"),
    };
    meshProgramLocationsCache.set(program,locations);
  }
  gl.enableVertexAttribArray(locations.position);
  gl.vertexAttribPointer(locations.position, 3, gl.FLOAT, false, stride, 0);
  gl.enableVertexAttribArray(locations.normal);
  gl.vertexAttribPointer(locations.normal, 3, gl.FLOAT, false, stride, 3 * Float32Array.BYTES_PER_ELEMENT);
  gl.enableVertexAttribArray(locations.color);
  gl.vertexAttribPointer(locations.color, 3, gl.FLOAT, false, stride, 6 * Float32Array.BYTES_PER_ELEMENT);
  gl.uniformMatrix4fv(locations.viewProjection, false, viewProjection);
  gl.uniformMatrix4fv(locations.view, false, view);
  gl.uniformMatrix4fv(locations.model, false, model);
  gl.uniform1f(locations.opacity, opacity);
  gl.uniform1f(locations.vehicleFinish, vehicleFinish);
  gl.uniform1f(locations.campingSkyPass, skyPass);
  gl.uniform1f(locations.alienWormMaterial, alienWormMaterial);
  gl.uniform1f(locations.cowMaterial, cowMaterial);
  gl.uniform1f(locations.greySkinMaterial, greySkinMaterial);
  gl.uniform1f(locations.greyHandCurl, greyHandCurl);
  gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
}


function playAlienTechnologyPulse(context:AudioContext|undefined,destination:AudioNode|undefined){
  if(!context||!destination||context.state!=="running")return;
  const start=context.currentTime+0.025;
  const low=context.createOscillator(),high=context.createOscillator();
  const filter=context.createBiquadFilter(),gain=context.createGain();
  low.type="triangle";high.type="sine";filter.type="bandpass";
  filter.frequency.setValueAtTime(420,start);
  filter.frequency.exponentialRampToValueAtTime(960,start+0.34);
  filter.frequency.exponentialRampToValueAtTime(260,start+1.35);
  filter.Q.value=2.2;
  low.frequency.setValueAtTime(74,start);
  low.frequency.exponentialRampToValueAtTime(48,start+1.25);
  high.frequency.setValueAtTime(238,start);
  high.frequency.exponentialRampToValueAtTime(412,start+0.42);
  high.frequency.exponentialRampToValueAtTime(176,start+1.25);
  gain.gain.setValueAtTime(0.0001,start);
  gain.gain.exponentialRampToValueAtTime(0.012,start+0.12);
  gain.gain.setValueAtTime(0.008,start+0.38);
  gain.gain.exponentialRampToValueAtTime(0.0001,start+1.38);
  low.connect(filter);high.connect(filter);filter.connect(gain);gain.connect(destination);
  const cleanup=()=>{try{low.disconnect();high.disconnect();filter.disconnect();gain.disconnect();}catch{/* nodos ya liberados */}};
  low.onended=cleanup;high.onended=cleanup;
  low.start(start);high.start(start);low.stop(start+1.42);high.stop(start+1.42);
}



function playCabinBulbBurst(context:AudioContext|undefined,destination:AudioNode|undefined){
  if(!context||!destination||context.state==="closed")return;
  if(context.state!=="running")void context.resume().catch(()=>{});
  try{
    const start=context.currentTime+.012,frames=Math.max(1,Math.floor(context.sampleRate*.46));
    const buffer=context.createBuffer(1,frames,context.sampleRate),data=buffer.getChannelData(0);
    for(let i=0;i<frames;i++){
      const t=i/frames,crack=Math.pow(1-t,2.8);
      data[i]=(Math.random()*2-1+Math.sin(i*.092)*.22+Math.sin(i*.037)*.12)*crack;
    }
    const source=context.createBufferSource(),filter=context.createBiquadFilter(),gain=context.createGain();
    source.buffer=buffer;filter.type="highpass";filter.frequency.setValueAtTime(520,start);filter.Q.value=.72;
    gain.gain.setValueAtTime(.0001,start);gain.gain.exponentialRampToValueAtTime(.19,start+.008);gain.gain.exponentialRampToValueAtTime(.0001,start+.39);
    source.connect(filter);filter.connect(gain);gain.connect(destination);
    const thump=context.createOscillator(),thumpGain=context.createGain();
    thump.type="sine";thump.frequency.setValueAtTime(138,start);thump.frequency.exponentialRampToValueAtTime(42,start+.17);
    thumpGain.gain.setValueAtTime(.0001,start);thumpGain.gain.exponentialRampToValueAtTime(.075,start+.006);thumpGain.gain.exponentialRampToValueAtTime(.0001,start+.19);
    thump.connect(thumpGain);thumpGain.connect(destination);
    const cleanup=()=>{try{source.disconnect();filter.disconnect();gain.disconnect();thump.disconnect();thumpGain.disconnect();}catch{}};
    source.onended=cleanup;thump.onended=cleanup;source.start(start);source.stop(start+.47);thump.start(start);thump.stop(start+.20);
  }catch(error){console.warn("No se pudo reproducir el estallido del bombillo de la cabaña",error);}
}

function startCrossAbductionHum(context:AudioContext|undefined,destination:AudioNode|undefined){
  if(!context||!destination||context.state==="closed")return ()=>{};
  if(context.state!=="running")void context.resume().catch(()=>{});
  try{
    const start=context.currentTime+.025,output=context.createGain(),filter=context.createBiquadFilter();
    const low=context.createOscillator(),mid=context.createOscillator(),pulse=context.createOscillator(),pulseGain=context.createGain();
    low.type="sine";low.frequency.setValueAtTime(38,start);low.frequency.linearRampToValueAtTime(46,start+4.2);
    mid.type="triangle";mid.frequency.setValueAtTime(73,start);mid.frequency.linearRampToValueAtTime(92,start+3.8);
    filter.type="lowpass";filter.frequency.setValueAtTime(185,start);filter.frequency.linearRampToValueAtTime(255,start+2.4);
    output.gain.setValueAtTime(.0001,start);output.gain.linearRampToValueAtTime(.045,start+.82);
    output.gain.setValueAtTime(.035,start+7.65);output.gain.exponentialRampToValueAtTime(.0001,start+10.65);
    pulse.type="sine";pulse.frequency.setValueAtTime(.19,start);pulseGain.gain.setValueAtTime(.008,start);
    low.connect(filter);mid.connect(filter);filter.connect(output);output.connect(destination);pulse.connect(pulseGain);pulseGain.connect(output);
    low.start(start);mid.start(start);pulse.start(start);low.stop(start+10.75);mid.stop(start+10.75);pulse.stop(start+10.75);
    let stopped=false;
    const stop=()=>{
      if(stopped)return;stopped=true;
      const stopAt=context.currentTime+.34;
      try{output.gain.cancelScheduledValues(context.currentTime);output.gain.setTargetAtTime(.0001,context.currentTime,.10);low.stop(stopAt);mid.stop(stopAt);pulse.stop(stopAt);}catch{}
      window.setTimeout(()=>{try{low.disconnect();mid.disconnect();pulse.disconnect();pulseGain.disconnect();filter.disconnect();output.disconnect();}catch{}},430);
    };
    low.onended=()=>{if(!stopped)stop();};
    return stop;
  }catch(error){console.warn("No se pudo iniciar el zumbido de la nave sobre la cruz",error);return ()=>{};}
}

function playCrossAbductionBeam(context:AudioContext|undefined,destination:AudioNode|undefined){
  if(!context||!destination||context.state==="closed")return;
  if(context.state!=="running")void context.resume().catch(()=>{});
  try{
    const start=context.currentTime+.02,osc=context.createOscillator(),harmonic=context.createOscillator();
    const filter=context.createBiquadFilter(),gain=context.createGain(),air=context.createOscillator(),airGain=context.createGain();
    osc.type="sine";osc.frequency.setValueAtTime(82,start);osc.frequency.exponentialRampToValueAtTime(31,start+1.25);
    harmonic.type="triangle";harmonic.frequency.setValueAtTime(390,start);harmonic.frequency.exponentialRampToValueAtTime(156,start+1.18);
    filter.type="bandpass";filter.frequency.setValueAtTime(520,start);filter.frequency.exponentialRampToValueAtTime(180,start+1.2);filter.Q.value=1.2;
    gain.gain.setValueAtTime(.0001,start);gain.gain.linearRampToValueAtTime(.045,start+.12);gain.gain.setValueAtTime(.030,start+.62);gain.gain.exponentialRampToValueAtTime(.0001,start+1.32);
    air.type="sine";air.frequency.setValueAtTime(1040,start);air.frequency.exponentialRampToValueAtTime(280,start+1.22);
    airGain.gain.setValueAtTime(.0001,start);airGain.gain.linearRampToValueAtTime(.012,start+.16);airGain.gain.exponentialRampToValueAtTime(.0001,start+1.28);
    osc.connect(filter);harmonic.connect(filter);filter.connect(gain);gain.connect(destination);air.connect(airGain);airGain.connect(destination);
    const cleanup=()=>{try{osc.disconnect();harmonic.disconnect();filter.disconnect();gain.disconnect();air.disconnect();airGain.disconnect();}catch{}};
    osc.onended=cleanup;osc.start(start);harmonic.start(start);air.start(start);osc.stop(start+1.35);harmonic.stop(start+1.35);air.stop(start+1.31);
  }catch(error){console.warn("No se pudo reproducir la activación del haz",error);}
}

function playCrossAbductionDeparture(context:AudioContext|undefined,destination:AudioNode|undefined){
  if(!context||!destination||context.state==="closed")return;
  if(context.state!=="running")void context.resume().catch(()=>{});
  try{
    const start=context.currentTime+.015,frames=Math.max(1,Math.floor(context.sampleRate*.92));
    const buffer=context.createBuffer(1,frames,context.sampleRate),data=buffer.getChannelData(0);
    for(let i=0;i<frames;i++)data[i]=(Math.random()*2-1)*Math.pow(1-i/frames,1.65);
    const source=context.createBufferSource(),filter=context.createBiquadFilter(),noiseGain=context.createGain();
    source.buffer=buffer;filter.type="lowpass";filter.frequency.setValueAtTime(2100,start);filter.frequency.exponentialRampToValueAtTime(230,start+.86);filter.Q.value=.62;
    noiseGain.gain.setValueAtTime(.0001,start);noiseGain.gain.linearRampToValueAtTime(.075,start+.075);noiseGain.gain.exponentialRampToValueAtTime(.0001,start+.91);
    source.connect(filter);filter.connect(noiseGain);noiseGain.connect(destination);
    const tone=context.createOscillator(),toneGain=context.createGain();
    tone.type="sawtooth";tone.frequency.setValueAtTime(66,start);tone.frequency.exponentialRampToValueAtTime(420,start+.74);
    toneGain.gain.setValueAtTime(.0001,start);toneGain.gain.linearRampToValueAtTime(.028,start+.12);toneGain.gain.exponentialRampToValueAtTime(.0001,start+.77);
    tone.connect(toneGain);toneGain.connect(destination);
    const cleanup=()=>{try{source.disconnect();filter.disconnect();noiseGain.disconnect();tone.disconnect();toneGain.disconnect();}catch{}};
    source.onended=cleanup;source.start(start);source.stop(start+.94);tone.start(start);tone.stop(start+.80);
  }catch(error){console.warn("No se pudo reproducir la salida del OVNI",error);}
}

function startAlienDimensionAmbience(context:AudioContext|undefined,destination:AudioNode|undefined){if(!context||!destination||context.state==="closed")return ()=>{};const now=context.currentTime,out=context.createGain(),filter=context.createBiquadFilter(),lo=context.createOscillator(),hi=context.createOscillator(),lfo=context.createOscillator(),lfoGain=context.createGain();lo.type="sine";lo.frequency.setValueAtTime(46,now);hi.type="triangle";hi.frequency.setValueAtTime(92,now);filter.type="lowpass";filter.frequency.setValueAtTime(190,now);out.gain.setValueAtTime(.0001,now);out.gain.linearRampToValueAtTime(.010,now+1.8);lfo.type="sine";lfo.frequency.setValueAtTime(.13,now);lfoGain.gain.setValueAtTime(.0018,now);lo.connect(filter);hi.connect(filter);filter.connect(out);out.connect(destination);lfo.connect(lfoGain);lfoGain.connect(out);lo.start(now);hi.start(now);lfo.start(now);let stopped=false;return ()=>{if(stopped)return;stopped=true;const stopAt=context.currentTime+.32;try{out.gain.cancelScheduledValues(context.currentTime);out.gain.setTargetAtTime(.0001,context.currentTime,.085);lo.stop(stopAt);hi.stop(stopAt);lfo.stop(stopAt);}catch{}window.setTimeout(()=>{try{lo.disconnect();hi.disconnect();lfo.disconnect();lfoGain.disconnect();filter.disconnect();out.disconnect();}catch{}},420);};}
function playAlienMedicalBeep(context:AudioContext|undefined,destination:AudioNode|undefined){if(!context||!destination||context.state!=="running")return;const now=context.currentTime,osc=context.createOscillator(),gain=context.createGain();osc.type="sine";osc.frequency.setValueAtTime(740,now);osc.frequency.exponentialRampToValueAtTime(610,now+.22);gain.gain.setValueAtTime(.0001,now);gain.gain.linearRampToValueAtTime(.006,now+.018);gain.gain.exponentialRampToValueAtTime(.0001,now+.26);osc.connect(gain);gain.connect(destination);osc.onended=()=>{try{osc.disconnect();gain.disconnect();}catch{}};osc.start(now);osc.stop(now+.28);}
/** Golpe subgrave y grito sintético breve; sonido distinto del MP3 del repositorio. */
function playCampingForestGreyStinger(context:AudioContext|undefined,destination:AudioNode|undefined){
  if(!context||!destination||context.state==="closed")return;
  if(context.state!=="running")void context.resume().catch(()=>{});
  try{
    const start=context.currentTime+0.025;
    const noiseBuffer=context.createBuffer(1,Math.floor(context.sampleRate*0.62),context.sampleRate);
    const samples=noiseBuffer.getChannelData(0);
    for(let i=0;i<samples.length;i++){
      const t=i/samples.length;
      samples[i]=(Math.random()*2-1)*Math.pow(1-t,1.65);
    }
    const noise=context.createBufferSource(),lowpass=context.createBiquadFilter(),noiseGain=context.createGain();
    noise.buffer=noiseBuffer;lowpass.type="lowpass";
    lowpass.frequency.setValueAtTime(980,start);
    lowpass.frequency.exponentialRampToValueAtTime(145,start+0.58);
    lowpass.Q.value=0.82;
    noiseGain.gain.setValueAtTime(0.0001,start);
    noiseGain.gain.exponentialRampToValueAtTime(0.105,start+0.014);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001,start+0.62);
    noise.connect(lowpass);lowpass.connect(noiseGain);noiseGain.connect(destination);

    const sub=context.createOscillator(),subGain=context.createGain();
    sub.type="sine";sub.frequency.setValueAtTime(78,start);
    sub.frequency.exponentialRampToValueAtTime(29,start+0.58);
    subGain.gain.setValueAtTime(0.0001,start);
    subGain.gain.exponentialRampToValueAtTime(0.16,start+0.018);
    subGain.gain.exponentialRampToValueAtTime(0.0001,start+0.66);
    sub.connect(subGain);subGain.connect(destination);

    const voiceA=context.createOscillator(),voiceB=context.createOscillator();
    const bandpass=context.createBiquadFilter(),voiceGain=context.createGain();
    voiceA.type="sawtooth";voiceB.type="triangle";bandpass.type="bandpass";
    bandpass.frequency.setValueAtTime(480,start+0.045);
    bandpass.frequency.exponentialRampToValueAtTime(1450,start+0.31);
    bandpass.frequency.exponentialRampToValueAtTime(260,start+0.82);
    bandpass.Q.value=2.6;
    voiceA.frequency.setValueAtTime(265,start+0.045);
    voiceA.frequency.exponentialRampToValueAtTime(910,start+0.30);
    voiceA.frequency.exponentialRampToValueAtTime(138,start+0.82);
    voiceB.frequency.setValueAtTime(292,start+0.045);
    voiceB.frequency.exponentialRampToValueAtTime(690,start+0.28);
    voiceB.frequency.exponentialRampToValueAtTime(116,start+0.82);
    voiceGain.gain.setValueAtTime(0.0001,start);
    voiceGain.gain.exponentialRampToValueAtTime(0.036,start+0.09);
    voiceGain.gain.setValueAtTime(0.026,start+0.28);
    voiceGain.gain.exponentialRampToValueAtTime(0.0001,start+0.88);
    voiceA.connect(bandpass);voiceB.connect(bandpass);
    bandpass.connect(voiceGain);voiceGain.connect(destination);

    const cleanup=()=>{
      try{
        noise.disconnect();lowpass.disconnect();noiseGain.disconnect();
        sub.disconnect();subGain.disconnect();
        voiceA.disconnect();voiceB.disconnect();bandpass.disconnect();voiceGain.disconnect();
      }catch{/* Nodos finalizados. */}
    };
    noise.onended=cleanup;sub.onended=cleanup;voiceA.onended=cleanup;voiceB.onended=cleanup;
    noise.start(start);noise.stop(start+0.64);
    sub.start(start);sub.stop(start+0.68);
    voiceA.start(start+0.04);voiceA.stop(start+0.90);
    voiceB.start(start+0.04);voiceB.stop(start+0.90);
  }catch(error){console.warn("No se pudo sintetizar el segundo efecto del Grey",error);}
}

function playSurgeryCameraRevealStinger(context:AudioContext|undefined,destination:AudioNode|undefined){
  if(!context||!destination||context.state==="closed")return;
  if(context.state!=="running")void context.resume().catch(()=>{});
  try{
    const start=context.currentTime+0.025;
    const duration=0.92;
    const buffer=context.createBuffer(1,Math.floor(context.sampleRate*duration),context.sampleRate);
    const data=buffer.getChannelData(0);
    let lowNoise=0;
    for(let i=0;i<data.length;i++){
      const t=i/context.sampleRate;
      const white=Math.random()*2-1;
      lowNoise=lowNoise*.79+white*.21;
      data[i]=(white*.46+lowNoise*.54)*Math.pow(1-t/duration,1.55);
    }
    const noise=context.createBufferSource(),filter=context.createBiquadFilter(),noiseGain=context.createGain();
    noise.buffer=buffer;filter.type="lowpass";
    filter.frequency.setValueAtTime(1450,start);
    filter.frequency.exponentialRampToValueAtTime(145,start+0.78);
    filter.Q.value=.78;
    noiseGain.gain.setValueAtTime(.0001,start);
    noiseGain.gain.exponentialRampToValueAtTime(.19,start+.012);
    noiseGain.gain.exponentialRampToValueAtTime(.0001,start+duration);
    noise.connect(filter);filter.connect(noiseGain);noiseGain.connect(destination);

    const sub=context.createOscillator(),subGain=context.createGain();
    sub.type="sine";sub.frequency.setValueAtTime(88,start);
    sub.frequency.exponentialRampToValueAtTime(29,start+.72);
    subGain.gain.setValueAtTime(.0001,start);
    subGain.gain.exponentialRampToValueAtTime(.27,start+.014);
    subGain.gain.exponentialRampToValueAtTime(.0001,start+.84);
    sub.connect(subGain);subGain.connect(destination);

    const scrape=context.createOscillator(),scrapeFilter=context.createBiquadFilter(),scrapeGain=context.createGain();
    scrape.type="triangle";scrape.frequency.setValueAtTime(238,start+.035);
    scrape.frequency.exponentialRampToValueAtTime(74,start+.69);
    scrapeFilter.type="bandpass";scrapeFilter.frequency.setValueAtTime(680,start+.035);
    scrapeFilter.frequency.exponentialRampToValueAtTime(185,start+.76);
    scrapeFilter.Q.value=1.35;
    scrapeGain.gain.setValueAtTime(.0001,start);
    scrapeGain.gain.exponentialRampToValueAtTime(.072,start+.055);
    scrapeGain.gain.exponentialRampToValueAtTime(.0001,start+.82);
    scrape.connect(scrapeFilter);scrapeFilter.connect(scrapeGain);scrapeGain.connect(destination);

    const cleanup=()=>{
      try{
        noise.disconnect();filter.disconnect();noiseGain.disconnect();
        sub.disconnect();subGain.disconnect();
        scrape.disconnect();scrapeFilter.disconnect();scrapeGain.disconnect();
      }catch{/* Nodos finalizados. */}
    };
    noise.onended=cleanup;sub.onended=cleanup;scrape.onended=cleanup;
    noise.start(start);noise.stop(start+duration);
    sub.start(start);sub.stop(start+.86);
    scrape.start(start+.03);scrape.stop(start+.84);
  }catch(error){
    console.warn("No se pudo reproducir el impacto del giro de cámara",error);
  }
}

function playCampingMeteorSequenceAudio(context: AudioContext, destination: AudioNode) {
  if (context.state === "closed") return;
  if (context.state !== "running") void context.resume();
  const start = context.currentTime + 0.06;
  const noiseBuffer = context.createBuffer(1, Math.floor(context.sampleRate * 9.2), context.sampleRate);
  const noiseData = noiseBuffer.getChannelData(0);
  for (let i=0;i<noiseData.length;i++) noiseData[i]=(Math.random()*2-1)*0.72;
  const scheduleNoise = (offset:number,duration:number,filterType:BiquadFilterType,from:number,to:number,peak:number,q=0.72) => {
    const at=start+offset, source=context.createBufferSource(); source.buffer=noiseBuffer;
    const filter=context.createBiquadFilter(); filter.type=filterType; filter.Q.value=q;
    filter.frequency.setValueAtTime(Math.max(25,from),at);
    filter.frequency.exponentialRampToValueAtTime(Math.max(25,to),at+duration*0.82);
    const gain=context.createGain(); gain.gain.setValueAtTime(0.0001,at);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002,peak),at+Math.min(0.065,duration*0.16));
    gain.gain.setValueAtTime(Math.max(0.0002,peak*0.62),at+duration*0.34);
    gain.gain.exponentialRampToValueAtTime(0.0001,at+duration);
    source.connect(filter); filter.connect(gain); gain.connect(destination);
    source.onended=()=>{source.disconnect();filter.disconnect();gain.disconnect();};
    source.start(at); source.stop(at+duration);
  };
  const scheduleTone = (offset:number,duration:number,from:number,to:number,peak:number,type:OscillatorType="sine") => {
    const at=start+offset, oscillator=context.createOscillator(); oscillator.type=type;
    oscillator.frequency.setValueAtTime(Math.max(18,from),at);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(18,to),at+duration*0.86);
    const filter=context.createBiquadFilter(); filter.type="lowpass"; filter.frequency.value=240;
    const gain=context.createGain(); gain.gain.setValueAtTime(0.0001,at);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002,peak),at+0.035);
    gain.gain.exponentialRampToValueAtTime(0.0001,at+duration);
    oscillator.connect(filter);filter.connect(gain);gain.connect(destination);
    oscillator.onended=()=>{oscillator.disconnect();filter.disconnect();gain.disconnect();};
    oscillator.start(at);oscillator.stop(at+duration);
  };
  // Estrépito sónico previo a la aparición.
  scheduleNoise(1.28,1.45,"lowpass",1900,78,0.52,0.62);
  scheduleTone(1.28,1.55,76,27,0.34);
  scheduleTone(1.42,1.02,132,42,0.15,"triangle");
  // Fuego y fricción atmosférica durante el cruce del cielo.
  scheduleNoise(2.35,5.35,"bandpass",260,1450,0.24,0.58);
  scheduleNoise(2.48,5.10,"lowpass",620,155,0.18,0.68);
  scheduleNoise(4.10,3.10,"highpass",2100,620,0.095,0.82);
  // Golpe grave, crujido de aire, ecos y fragmentos del impacto.
  scheduleNoise(7.55,2.45,"lowpass",2600,72,0.76,0.58);
  scheduleNoise(7.57,1.88,"bandpass",1900,230,0.48,0.84);
  scheduleTone(7.55,2.85,62,21,0.66);
  scheduleTone(7.72,1.65,112,34,0.24,"triangle");
  scheduleNoise(7.88,3.35,"highpass",2300,480,0.15,0.9);
  scheduleNoise(8.02,4.8,"lowpass",360,48,0.16,0.62);
  scheduleNoise(8.34,4.2,"bandpass",520,110,0.105,0.7);
  // El incendio permanece audible después del estruendo principal.
  scheduleNoise(9.08,8.9,"bandpass",1850,680,0.065,1.05);
  scheduleNoise(9.18,8.4,"lowpass",240,92,0.055,0.8);
}

type EngineAudio = {
  context: AudioContext; master: GainNode; oscillator: OscillatorNode; secondOscillator: OscillatorNode;
  filter: BiquadFilterNode; gain: GainNode;
  roadNoise: AudioBufferSourceNode; roadFilter: BiquadFilterNode; roadGain: GainNode;
  setVolume: (value: number) => void; setThrottle: (value: number) => void; setRoadSpeed: (value: number) => void;
  setRoadWind: (amount: number) => void; setCampingAmbience: (active: boolean) => void; setCampingAmbienceDucked: (ducked: boolean) => void;
  setGreySignalInterference: (intensity: number) => void;
  setCampingMusic: (active: boolean) => void; setAfterMeteorMusic: (active: boolean) => void;
  startRadio: (trackIndex: number) => void; nextRadio: () => void; stopRadio: () => void;
  pauseRadio: () => void; resumeRadio: () => void; getRadioBands: () => number[];
  playTrunkSound: () => void; playGrassStep: (runAmount?: number) => void; stop: () => void; destroy: () => void;
};
function createEngineAudio(onRadioState: (trackIndex: number | null, playing: boolean) => void = () => {}): EngineAudio {
  const context = new window.AudioContext();
  const master = context.createGain();
  master.gain.value = 1;
  master.connect(context.destination);
  const filter = context.createBiquadFilter();
  filter.type = "lowpass"; filter.frequency.value = 185; filter.Q.value = 0.7;
  const gain = context.createGain(); gain.gain.value = 0;
  filter.connect(gain); gain.connect(master);
  const oscillator = context.createOscillator();
  oscillator.type = "sawtooth"; oscillator.frequency.value = 52;
  oscillator.connect(filter); oscillator.start();
  const secondOscillator = context.createOscillator();
  secondOscillator.type = "triangle"; secondOscillator.frequency.value = 34;
  const secondGain = context.createGain(); secondGain.gain.value = 0.24;
  secondOscillator.connect(secondGain); secondGain.connect(filter); secondOscillator.start();

  const roadFilter = context.createBiquadFilter();
  roadFilter.type = "lowpass"; roadFilter.frequency.value = 280;
  const roadGain = context.createGain(); roadGain.gain.value = 0;
  roadFilter.connect(roadGain); roadGain.connect(master);
  const noiseBuffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
  const noiseData = noiseBuffer.getChannelData(0);
  for (let i = 0; i < noiseData.length; i++) noiseData[i] = (Math.random() * 2 - 1) * 0.22;
  const roadNoise = context.createBufferSource();
  roadNoise.buffer = noiseBuffer; roadNoise.loop = true; roadNoise.connect(roadFilter); roadNoise.start();

  // Capa única y reutilizable de estática del Grey: reutiliza el buffer de ruido existente.
  const greySignalNoiseSource = context.createBufferSource();
  greySignalNoiseSource.buffer = noiseBuffer;
  greySignalNoiseSource.loop = true;
  const greySignalNoiseFilter = context.createBiquadFilter();
  greySignalNoiseFilter.type = "bandpass";
  greySignalNoiseFilter.frequency.value = 1450;
  greySignalNoiseFilter.Q.value = 0.8;
  const greySignalNoiseGain = context.createGain();
  greySignalNoiseGain.gain.value = 0;
  greySignalNoiseSource.connect(greySignalNoiseFilter);
  greySignalNoiseFilter.connect(greySignalNoiseGain);
  greySignalNoiseGain.connect(master);
  greySignalNoiseSource.start();
  let greySignalCurrentLevel = 0;

  const roadWindSource = context.createBufferSource();
  roadWindSource.buffer = noiseBuffer; roadWindSource.loop = true;
  const roadWindFilter = context.createBiquadFilter();
  roadWindFilter.type = "bandpass"; roadWindFilter.frequency.value = 720; roadWindFilter.Q.value = 0.38;
  const roadWindGain = context.createGain(); roadWindGain.gain.value = 0;
  roadWindSource.connect(roadWindFilter); roadWindFilter.connect(roadWindGain); roadWindGain.connect(master); roadWindSource.start();

  const campingWindSource = context.createBufferSource();
  campingWindSource.buffer = noiseBuffer; campingWindSource.loop = true;
  const campingWindFilter = context.createBiquadFilter();
  campingWindFilter.type = "lowpass"; campingWindFilter.frequency.value = 680; campingWindFilter.Q.value = 0.42;
  const campingWindGain = context.createGain(); campingWindGain.gain.value = 0;
  campingWindSource.connect(campingWindFilter); campingWindFilter.connect(campingWindGain); campingWindGain.connect(master); campingWindSource.start();
  const windPulse = context.createOscillator();
  windPulse.type = "sine"; windPulse.frequency.value = 0.095;
  const windPulseGain = context.createGain(); windPulseGain.gain.value = 0;
  windPulse.connect(windPulseGain); windPulseGain.connect(campingWindGain.gain); windPulse.start();

  const riverSource = context.createBufferSource();
  riverSource.buffer = noiseBuffer; riverSource.loop = true;
  const riverFilter = context.createBiquadFilter();
  riverFilter.type = "lowpass"; riverFilter.frequency.value = 1480; riverFilter.Q.value = 0.48;
  const riverGain = context.createGain(); riverGain.gain.value = 0;
  riverSource.connect(riverFilter); riverFilter.connect(riverGain); riverGain.connect(master); riverSource.start();

  // Música ambiental del camping: entra al llegar desde la curva y sale antes de la cinemática.
  const campingMusicAudio = new Audio("/imagens/No%20Friends.mp3");
  campingMusicAudio.preload = "auto";
  campingMusicAudio.loop = true;
  const campingMusicSource = context.createMediaElementSource(campingMusicAudio);
  const campingMusicGain = context.createGain();
  campingMusicGain.gain.value = 0;
  campingMusicSource.connect(campingMusicGain);
  campingMusicGain.connect(master);
  const createMusicReverbSend = (source: MediaElementAudioSourceNode, wetLevel: number) => {
    const convolver = context.createConvolver();
    const impulseLength = Math.floor(context.sampleRate * 2.15);
    const impulse = context.createBuffer(2, impulseLength, context.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const data = impulse.getChannelData(channel);
      for (let i = 0; i < impulseLength; i++) {
        const progress = i / impulseLength;
        const stereoSpread = channel === 0 ? 0.92 : 1.0;
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - progress, 3.15) * stereoSpread * 0.42;
      }
    }
    convolver.buffer = impulse;
    const wet = context.createGain();
    wet.gain.value = 0;
    source.connect(convolver);
    convolver.connect(wet);
    wet.connect(master);
    return { wet, wetLevel };
  };
  const campingMusicReverb = createMusicReverbSend(campingMusicSource, 0.036);
  const shadowedAudio = new Audio("/imagens/Shadowed.mp3");
  shadowedAudio.preload = "auto";
  shadowedAudio.loop = true;
  const shadowedSource = context.createMediaElementSource(shadowedAudio);
  const shadowedGain = context.createGain();
  shadowedGain.gain.value = 0;
  shadowedSource.connect(shadowedGain);
  shadowedGain.connect(master);
  const shadowedReverb = createMusicReverbSend(shadowedSource, 0.052);
  let afterMeteorMusicEnabled = false;
  let afterMeteorMusicRequestId = 0;
  let afterMeteorMusicStopTimer: number | null = null;
  let campingMusicEnabled = false;
  let campingMusicRequestId = 0;
  let campingMusicStopTimer: number | null = null;
  const setCampingMusic = (active: boolean) => {
    if (campingMusicEnabled === active) return;
    campingMusicEnabled = active;
    const requestId = ++campingMusicRequestId;
    if (campingMusicStopTimer !== null) {
      window.clearTimeout(campingMusicStopTimer);
      campingMusicStopTimer = null;
    }
    const now = context.currentTime;
    campingMusicGain.gain.cancelScheduledValues(now);
    if (active) {
      if (campingMusicAudio.ended) {
        try { campingMusicAudio.currentTime = 0; } catch { /* Se reinicia cuando el recurso esté listo. */ }
      }
      campingMusicGain.gain.setValueAtTime(0, now);
      void context.resume();
      void campingMusicAudio.play().then(() => {
        if (!campingMusicEnabled || requestId !== campingMusicRequestId) return;
        const start = context.currentTime;
        campingMusicGain.gain.cancelScheduledValues(start);
        campingMusicGain.gain.setValueAtTime(0, start);
        campingMusicGain.gain.linearRampToValueAtTime(0.128, start + 1.8);
        campingMusicReverb.wet.gain.cancelScheduledValues(start);
        campingMusicReverb.wet.gain.setValueAtTime(0, start);
        campingMusicReverb.wet.gain.linearRampToValueAtTime(campingMusicReverb.wetLevel, start + 2.0);
      }).catch((error) => {
        if (requestId === campingMusicRequestId) {
          campingMusicGain.gain.setValueAtTime(0, context.currentTime);
          console.warn("No se pudo reproducir No Friends.mp3 en el camping", error);
        }
      });
    } else {
      campingMusicGain.gain.setTargetAtTime(0, now, 0.22);
      campingMusicReverb.wet.gain.setTargetAtTime(0, now, 0.24);
      campingMusicStopTimer = window.setTimeout(() => {
        campingMusicStopTimer = null;
        if (campingMusicEnabled || requestId !== campingMusicRequestId) return;
        campingMusicAudio.pause();
        try { campingMusicAudio.currentTime = 0; } catch { /* Se reinicia en la próxima llegada. */ }
      }, 900);
    }
  };

  const setAfterMeteorMusic = (active: boolean) => {
    if (afterMeteorMusicEnabled === active) return;
    afterMeteorMusicEnabled = active;
    const requestId = ++afterMeteorMusicRequestId;
    if (afterMeteorMusicStopTimer !== null) {
      window.clearTimeout(afterMeteorMusicStopTimer);
      afterMeteorMusicStopTimer = null;
    }
    const now = context.currentTime;
    shadowedGain.gain.cancelScheduledValues(now);
    shadowedReverb.wet.gain.cancelScheduledValues(now);
    if (active) {
      if (shadowedAudio.ended) {
        try { shadowedAudio.currentTime = 0; } catch { /* Se reinicia cuando el recurso esté listo. */ }
      }
      shadowedGain.gain.setValueAtTime(0, now);
      shadowedReverb.wet.gain.setValueAtTime(0, now);
      void context.resume();
      void shadowedAudio.play().then(() => {
        if (!afterMeteorMusicEnabled || requestId !== afterMeteorMusicRequestId) return;
        const start = context.currentTime;
        shadowedGain.gain.cancelScheduledValues(start);
        shadowedGain.gain.setValueAtTime(0, start);
        shadowedGain.gain.linearRampToValueAtTime(0.156, start + 2.1);
        shadowedReverb.wet.gain.cancelScheduledValues(start);
        shadowedReverb.wet.gain.setValueAtTime(0, start);
        shadowedReverb.wet.gain.linearRampToValueAtTime(shadowedReverb.wetLevel, start + 2.4);
      }).catch((error) => {
        if (requestId === afterMeteorMusicRequestId) {
          shadowedGain.gain.setValueAtTime(0, context.currentTime);
          shadowedReverb.wet.gain.setValueAtTime(0, context.currentTime);
          console.warn("No se pudo reproducir Shadowed.mp3 después del impacto", error);
        }
      });
    } else {
      shadowedGain.gain.setTargetAtTime(0, now, 0.22);
      shadowedReverb.wet.gain.setTargetAtTime(0, now, 0.25);
      afterMeteorMusicStopTimer = window.setTimeout(() => {
        afterMeteorMusicStopTimer = null;
        if (afterMeteorMusicEnabled || requestId !== afterMeteorMusicRequestId) return;
        shadowedAudio.pause();
        try { shadowedAudio.currentTime = 0; } catch { /* Se reinicia en la siguiente activación. */ }
      }, 1000);
    }
  };

  const radioTracks = [
    { src: "/imagens/Franky%20Style%2C%20C.R.O%20-%20Claro%20Que%20Si.mp3" },
    { src: "/imagens/Canserbero%20-%20Llov%C3%ADa%20%5BMuerte%5D.mp3" },
  ];
  const radioAudio = new Audio();
  radioAudio.preload = "auto"; radioAudio.loop = false;
  radioAudio.setAttribute("playsinline","true");
  const radioSource = context.createMediaElementSource(radioAudio);
  const radioAnalyser = context.createAnalyser();
  radioAnalyser.fftSize = 128; radioAnalyser.smoothingTimeConstant = 0.78;
  const radioGain = context.createGain(); radioGain.gain.value = 0;
  radioSource.connect(radioAnalyser); radioAnalyser.connect(radioGain); radioGain.connect(master);
  const radioFrequencyData = new Uint8Array(radioAnalyser.frequencyBinCount);
  let currentRadioTrack: number | null = null;
  let radioRequestId = 0, radioWasPlayingBeforePause = false;
  let campingAmbienceEnabled = false, campingAmbienceDucked = false, roadWindTarget = -1;

  const startRadio = (trackIndex: number) => {
    const selected = ((trackIndex % radioTracks.length) + radioTracks.length) % radioTracks.length;
    const requestId = ++radioRequestId;
    currentRadioTrack = selected;
    radioWasPlayingBeforePause = false;
    radioAudio.pause();
    try { radioAudio.currentTime = 0; } catch { /* El recurso todavía puede estar cargando. */ }
    radioAudio.src = radioTracks[selected]!.src;
    radioAudio.load();
    const now = context.currentTime;
    radioGain.gain.cancelScheduledValues(now);
    radioGain.gain.setValueAtTime(0, now);
    onRadioState(selected, false);

    // Ambas llamadas nacen en el mismo gesto del jugador para respetar las políticas del navegador.
    const resumeRequest = context.state === "suspended" ? context.resume() : Promise.resolve();
    const playRequest = radioAudio.play();
    void Promise.all([resumeRequest, playRequest]).then(() => {
      if (requestId !== radioRequestId) return;
      const start = context.currentTime;
      radioGain.gain.cancelScheduledValues(start);
      radioGain.gain.setValueAtTime(0, start);
      radioGain.gain.linearRampToValueAtTime(0.038, start + 0.34);
      onRadioState(selected, true);
    }).catch((error) => {
      if (requestId !== radioRequestId) return;
      radioGain.gain.cancelScheduledValues(context.currentTime);
      radioGain.gain.setValueAtTime(0, context.currentTime);
      onRadioState(selected, false);
      console.warn("No se pudo iniciar la radio del auto; se conserva la pista para reintentar", error);
    });
  };
  const nextRadio = () => startRadio(currentRadioTrack === null ? 0 : (currentRadioTrack + 1) % radioTracks.length);
  const stopRadio = () => {
    radioRequestId++; radioWasPlayingBeforePause = false;
    radioAudio.pause();
    try { radioAudio.currentTime = 0; } catch { /* Se limpia aunque el audio aún no haya iniciado. */ }
    currentRadioTrack = null;
    const now = context.currentTime;
    radioGain.gain.cancelScheduledValues(now); radioGain.gain.setValueAtTime(0, now);
    onRadioState(null, false);
  };
  const pauseRadio = () => {
    radioWasPlayingBeforePause = !radioAudio.paused && currentRadioTrack !== null;
    if (!radioWasPlayingBeforePause) return;
    radioAudio.pause(); onRadioState(currentRadioTrack, false);
  };
  const resumeRadio = () => {
    if (!radioWasPlayingBeforePause || currentRadioTrack === null) return;
    radioWasPlayingBeforePause = false;
    const requestId = radioRequestId;
    const resumeRequest = context.state === "suspended" ? context.resume() : Promise.resolve();
    const playRequest = radioAudio.play();
    void Promise.all([resumeRequest, playRequest]).then(() => {
      if (requestId !== radioRequestId) return;
      const now = context.currentTime;
      radioGain.gain.cancelScheduledValues(now);
      radioGain.gain.setTargetAtTime(0.038, now, 0.12);
      onRadioState(currentRadioTrack, true);
    }).catch((error) => console.warn("No se pudo reanudar la radio del auto", error));
  };
  const onRadioEnded = () => {
    if (currentRadioTrack === null) return;
    // La canción se deja terminar; el siguiente tema empieza sin un corte artificial.
    startRadio((currentRadioTrack + 1) % radioTracks.length);
  };
  radioAudio.addEventListener("ended", onRadioEnded);
  const getRadioBands = () => {
    if (radioAudio.paused || currentRadioTrack === null) return [0, 0, 0, 0, 0];
    radioAnalyser.getByteFrequencyData(radioFrequencyData);
    const ranges: Array<[number, number]> = [[1, 2], [3, 4], [5, 7], [8, 11], [12, 16]];
    return ranges.map(([first, last]) => {
      let total = 0;
      for (let index = first; index <= last; index++) total += radioFrequencyData[index] ?? 0;
      return total / ((last - first + 1) * 255);
    });
  };

  const setRoadWind = (amount: number) => {
    const level = clamp(amount, 0, 1);
    const target = level < 0.025 ? 0.0001 : 0.002 + level * 0.008;
    if (Math.abs(target - roadWindTarget) < 0.008) return;
    roadWindTarget = target; roadWindGain.gain.setTargetAtTime(target, context.currentTime, 0.28);
  };
  // Sonidos ambientales compartidos: el contexto se crea una sola vez y se reutiliza en cada escena.
  const setCampingAmbience = (active: boolean) => {
    if (campingAmbienceEnabled === active) return;
    campingAmbienceEnabled = active;
    const now = context.currentTime;
    const ambienceScale = campingAmbienceDucked ? 0.64 : 1;
    riverGain.gain.setTargetAtTime(active ? 0.021 * ambienceScale : 0.0001, now, active ? 1.2 : 0.65);
    campingWindGain.gain.setTargetAtTime(active ? 0.011 * ambienceScale : 0.0001, now, active ? 1.35 : 0.7);
    windPulseGain.gain.setTargetAtTime(active ? 0.0045 * ambienceScale : 0, now, active ? 1.3 : 0.45);
  };
  const setCampingAmbienceDucked = (ducked: boolean) => {
    if (campingAmbienceDucked === ducked) return;
    campingAmbienceDucked = ducked;
    if (!campingAmbienceEnabled) return;
    const now = context.currentTime;
    const ambienceScale = ducked ? 0.64 : 1;
    riverGain.gain.setTargetAtTime(0.021 * ambienceScale, now, 0.38);
    campingWindGain.gain.setTargetAtTime(0.011 * ambienceScale, now, 0.38);
    windPulseGain.gain.setTargetAtTime(0.0045 * ambienceScale, now, 0.38);
  };
  const setGreySignalInterference = (intensity: number) => {
    const level = clamp(intensity, 0, 1);
    if (level === greySignalCurrentLevel || (level > 0 && Math.abs(level - greySignalCurrentLevel) < 0.025)) return;
    greySignalCurrentLevel = level;
    const now = context.currentTime;
    greySignalNoiseGain.gain.setTargetAtTime(level * 0.034, now, level > 0 ? 0.065 : 0.22);
    greySignalNoiseFilter.frequency.setTargetAtTime(1050 + level * 2050, now, 0.085);
    greySignalNoiseFilter.Q.setTargetAtTime(0.72 + level * 0.92, now, 0.095);
  };

  const playNoiseBurst = (duration: number, frequency: number, volume: number, q = 0.8) => {
    const now = context.currentTime;
    const source = context.createBufferSource(); source.buffer = noiseBuffer; source.loop = true;
    const band = context.createBiquadFilter(); band.type = "bandpass"; band.frequency.setValueAtTime(frequency, now); band.Q.value = q;
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(0.0001, now);
    envelope.gain.exponentialRampToValueAtTime(volume, now + 0.018);
    envelope.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    source.connect(band); band.connect(envelope); envelope.connect(master);
    source.onended = () => { source.disconnect(); band.disconnect(); envelope.disconnect(); };
    source.start(now); source.stop(now + duration + 0.025);
  };
  const playGrassStep = (runAmount = 0) => {
    const run=clamp(runAmount,0,1);
    // Pisada cercana: roce de grava/hierba y golpe corto, algo más pesado al correr.
    playNoiseBurst(0.13, 1120 + Math.random() * 320, 0.030 + run * 0.010, 0.76);
    const now = context.currentTime;
    const thump = context.createOscillator(); const thumpGain = context.createGain();
    thump.type = "sine";
    thump.frequency.setValueAtTime(116 + run * 10, now);
    thump.frequency.exponentialRampToValueAtTime(62 + run * 8, now + 0.105);
    thumpGain.gain.setValueAtTime(0.0001, now);
    thumpGain.gain.exponentialRampToValueAtTime(0.018 + run * 0.009, now + 0.012);
    thumpGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.125);
    thump.connect(thumpGain); thumpGain.connect(master);
    thump.onended = () => { thump.disconnect(); thumpGain.disconnect(); };
    thump.start(now); thump.stop(now + 0.135);
  };
  const playTrunkSound = () => {
    playNoiseBurst(0.32, 430, 0.048, 0.62); playNoiseBurst(0.18, 1580, 0.024, 0.9);
    const now = context.currentTime;
    const hinge = context.createOscillator(); const hingeGain = context.createGain();
    hinge.type = "triangle"; hinge.frequency.setValueAtTime(138, now); hinge.frequency.exponentialRampToValueAtTime(78, now + 0.24);
    hingeGain.gain.setValueAtTime(0.0001, now); hingeGain.gain.exponentialRampToValueAtTime(0.018, now + 0.045);
    hingeGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.29);
    hinge.connect(hingeGain); hingeGain.connect(master);
    hinge.onended = () => { hinge.disconnect(); hingeGain.disconnect(); };
    hinge.start(now); hinge.stop(now + 0.31);
  };

  return {
    context, master, oscillator, secondOscillator, filter, gain, roadNoise, roadFilter, roadGain,
    setVolume(value: number) { master.gain.setTargetAtTime(clamp(value, 0, 1), context.currentTime, 0.035); },
    setThrottle(value: number) {
      const amount = clamp(value, 0, 1.22), now = context.currentTime;
      oscillator.frequency.setTargetAtTime(48 + amount * 74, now, 0.09);
      secondOscillator.frequency.setTargetAtTime(31 + amount * 25, now, 0.12);
      filter.frequency.setTargetAtTime(150 + amount * 620, now, 0.14);
      gain.gain.setTargetAtTime(amount > 0 ? 0.035 + amount * 0.055 : 0, now, 0.18);
    },
    setRoadSpeed(value: number) {
      const amount = clamp(value, 0, 2), now = context.currentTime;
      const normalSpeed = Math.min(amount, 1), overdrive = Math.max(0, amount - 1);
      roadFilter.frequency.setTargetAtTime(220 + normalSpeed * 680 + overdrive * 300, now, 0.2);
      roadGain.gain.setTargetAtTime(amount > 0.025 ? 0.003 + normalSpeed * 0.014 + overdrive * 0.004 : 0, now, 0.24);
    },
    setRoadWind, setCampingAmbience, setCampingAmbienceDucked, setGreySignalInterference, setCampingMusic, setAfterMeteorMusic, startRadio, nextRadio, stopRadio, pauseRadio, resumeRadio, getRadioBands, playTrunkSound, playGrassStep,
    stop() {
      const now = context.currentTime;
      gain.gain.setTargetAtTime(0, now, 0.24); roadGain.gain.setTargetAtTime(0, now, 0.24); setRoadWind(0);
    },
    destroy() {
      radioRequestId++; radioAudio.pause();
      campingMusicRequestId++; campingMusicEnabled = false; campingMusicAudio.pause();
      if (campingMusicStopTimer !== null) window.clearTimeout(campingMusicStopTimer);
      campingMusicStopTimer = null;
      afterMeteorMusicRequestId++; afterMeteorMusicEnabled = false; shadowedAudio.pause();
      if (afterMeteorMusicStopTimer !== null) window.clearTimeout(afterMeteorMusicStopTimer);
      afterMeteorMusicStopTimer = null;
      radioAudio.removeEventListener("ended", onRadioEnded);
      try { oscillator.stop(); } catch { /* Ya detenido */ }
      try { secondOscillator.stop(); } catch { /* Ya detenido */ }
      try { roadNoise.stop(); } catch { /* Ya detenido */ }
      try { greySignalNoiseSource.stop(); } catch { /* Ya detenido */ }
      try { roadWindSource.stop(); } catch { /* Ya detenido */ }
      try { campingWindSource.stop(); } catch { /* Ya detenido */ }
      try { riverSource.stop(); } catch { /* Ya detenido */ }
      try { windPulse.stop(); } catch { /* Ya detenido */ }
      void context.close();
    },
  };
}

function playNpcImpactSequence(context: AudioContext, destination: AudioNode = context.destination) {
  if (context.state === "suspended") void context.resume();
  const now = context.currentTime;

  // Golpe seco con un pequeño crujido de vidrio.
  const noiseBuffer = context.createBuffer(1, Math.floor(context.sampleRate * 0.24), context.sampleRate);
  const noiseData = noiseBuffer.getChannelData(0);
  for (let i = 0; i < noiseData.length; i++) {
    const fade = 1 - i / noiseData.length;
    noiseData[i] = (Math.random() * 2 - 1) * fade;
  }
  const impactNoise = context.createBufferSource();
  impactNoise.buffer = noiseBuffer;
  const impactFilter = context.createBiquadFilter();
  impactFilter.type = "bandpass";
  impactFilter.frequency.setValueAtTime(760, now);
  impactFilter.Q.value = 0.72;
  const impactGain = context.createGain();
  impactGain.gain.setValueAtTime(0.0001, now);
  impactGain.gain.exponentialRampToValueAtTime(0.2, now + 0.012);
  impactGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.23);
  impactNoise.connect(impactFilter);
  impactFilter.connect(impactGain);
  impactGain.connect(destination);
  impactNoise.onended = () => {
    impactNoise.disconnect();
    impactFilter.disconnect();
    impactGain.disconnect();
  };
  impactNoise.start(now);

  const thump = context.createOscillator();
  const thumpGain = context.createGain();
  thump.type = "sine";
  thump.frequency.setValueAtTime(112, now);
  thump.frequency.exponentialRampToValueAtTime(43, now + 0.2);
  thumpGain.gain.setValueAtTime(0.0001, now);
  thumpGain.gain.exponentialRampToValueAtTime(0.22, now + 0.008);
  thumpGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
  thump.connect(thumpGain);
  thumpGain.connect(destination);
  thump.onended = () => {
    thump.disconnect();
    thumpGain.disconnect();
  };
  thump.start(now);
  thump.stop(now + 0.25);

  // Quejido breve sintetizado con armónicos y formantes para sugerir una exclamación de dolor.
  const cry = context.createOscillator();
  const cryFormant = context.createBiquadFilter();
  const cryGain = context.createGain();
  cry.type = "sawtooth";
  cry.frequency.setValueAtTime(196, now + 0.035);
  cry.frequency.exponentialRampToValueAtTime(142, now + 0.25);
  cry.frequency.exponentialRampToValueAtTime(118, now + 0.48);
  cryFormant.type = "bandpass";
  cryFormant.frequency.setValueAtTime(690, now + 0.035);
  cryFormant.frequency.exponentialRampToValueAtTime(505, now + 0.45);
  cryFormant.Q.value = 1.15;
  cryGain.gain.setValueAtTime(0.0001, now + 0.035);
  cryGain.gain.exponentialRampToValueAtTime(0.075, now + 0.085);
  cryGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.56);
  cry.connect(cryFormant);
  cryFormant.connect(cryGain);
  cryGain.connect(destination);
  cry.onended = () => {
    cry.disconnect();
    cryFormant.disconnect();
    cryGain.disconnect();
  };
  cry.start(now + 0.035);
  cry.stop(now + 0.58);

  const cryHarmonic = context.createOscillator();
  const harmonicFilter = context.createBiquadFilter();
  const harmonicGain = context.createGain();
  cryHarmonic.type = "triangle";
  cryHarmonic.frequency.setValueAtTime(392, now + 0.035);
  cryHarmonic.frequency.exponentialRampToValueAtTime(236, now + 0.49);
  harmonicFilter.type = "bandpass";
  harmonicFilter.frequency.value = 1180;
  harmonicFilter.Q.value = 1.35;
  harmonicGain.gain.setValueAtTime(0.0001, now + 0.035);
  harmonicGain.gain.exponentialRampToValueAtTime(0.018, now + 0.09);
  harmonicGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);
  cryHarmonic.connect(harmonicFilter);
  harmonicFilter.connect(harmonicGain);
  harmonicGain.connect(destination);
  cryHarmonic.onended = () => {
    cryHarmonic.disconnect();
    harmonicFilter.disconnect();
    harmonicGain.disconnect();
  };
  cryHarmonic.start(now + 0.035);
  cryHarmonic.stop(now + 0.5);
}

export function Route40LowPolyOpening() {
  const [initialMotionBlurPreferences] = useState(readMotionBlurPreferences);
  const [debugPanelOpen, setDebugPanelOpen] = useState(false);
  const [debugSelectedScenarioId, setDebugSelectedScenarioId] = useState<DebugScenarioId>("road-start");
  const [debugCurrentScenarioLabel, setDebugCurrentScenarioLabel] = useState("MENÚ PRINCIPAL");
  const [debugStatus, setDebugStatus] = useState<DebugStatus>({ kind: "idle", message: "Seleccioná un escenario y presioná TELETRANSPORTAR." });
  const debugPanelOpenRef = useRef(false);
  const debugCommandRef = useRef<((command:
    | { type: "pause" | "resume" | "restart-run" }
    | { type: "teleport" | "restart-scene"; scenarioId?: DebugScenarioId }) => void) | null>(null);
  const debugModeEnabled = import.meta.env.DEV || (typeof window !== "undefined" &&
    (window.location.hostname === "ovniselbolson.lovable.app" ||
      window.location.hostname.endsWith(".lovable.app") ||
      window.location.hostname.endsWith(".lovableproject.com")) &&
    new URLSearchParams(window.location.search).get("patagonia_debug") === "1");
  useEffect(() => {
    if (!debugModeEnabled) return;
    const onDebugKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey && event.shiftKey && event.code === "F10") {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        const nextOpen = !debugPanelOpenRef.current;
        debugPanelOpenRef.current = nextOpen;
        setDebugPanelOpen(nextOpen);
        debugCommandRef.current?.({ type: nextOpen ? "pause" : "resume" });
        return;
      }
      if (!debugPanelOpenRef.current) return;
      const target = event.target as HTMLElement | null;
      const nativeSelectNavigation = target?.tagName === "SELECT" &&
        ["ArrowUp", "ArrowDown", "Home", "End", "Enter", " ", "Tab"].includes(event.key);
      if (nativeSelectNavigation) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        debugPanelOpenRef.current = false;
        setDebugPanelOpen(false);
        debugCommandRef.current?.({ type: "resume" });
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
    };
    window.addEventListener("keydown", onDebugKeyDown, true);
    return () => window.removeEventListener("keydown", onDebugKeyDown, true);
  }, [debugModeEnabled]);
  const closeDebugPanel = () => {
    debugPanelOpenRef.current = false;
    setDebugPanelOpen(false);
    debugCommandRef.current?.({ type: "resume" });
  };
  const gameRootRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const injuredAlienFrameRef = useRef<InjuredAlienSceneFrame>({
    visible: false,
    position: [0, 0, 0],
    yaw: 0,
    projection: null,
    view: null,
    deltaSeconds: 0,
    frameId: 0,
    origin: [0, 0],
    shipPosition: [0, 0],
    shipYaw: 0,
    treeOccluders: [],
    obstacles: [],
    alienObstacles: [],
    groundHeightAt: null,
  });
  const titleRef = useRef<HTMLDivElement | null>(null);
  const npcDialogueRef = useRef<HTMLDivElement | null>(null);
  const npcDialogueTextRef = useRef<HTMLSpanElement | null>(null);
  const locationRef = useRef<HTMLDivElement | null>(null);
  const openingThoughtRef = useRef<HTMLDivElement | null>(null);
  const driverDialogueRef = useRef<HTMLDivElement | null>(null);
  const campingArrivalThoughtRef = useRef<HTMLDivElement | null>(null);
  const campingAfterSmokeRef = useRef<HTMLDivElement | null>(null);
  const campingMeteorDialogueRef = useRef<HTMLDivElement | null>(null);
  const campingAfterMeteorDialogueRef = useRef<HTMLDivElement | null>(null);
  const campingPortalTransitionRef = useRef<HTMLDivElement | null>(null);
  const campingAwakeningFadeRef = useRef<HTMLDivElement | null>(null);
  const campingAwakeningDialogueRef = useRef<HTMLDivElement | null>(null);
  const cabinCrossDialogueRef = useRef<HTMLDivElement | null>(null);
  const campingAwakeningDiscoveryDialogueRef = useRef<HTMLDivElement | null>(null);
  const campingAwakeningContinueRef = useRef<HTMLDivElement | null>(null);
  const campingBinocularsOverlayRef = useRef<HTMLDivElement | null>(null);
  const sniperRadioIncomingPromptRef = useRef<HTMLDivElement | null>(null);
  const sniperRadioDialogueRef = useRef<HTMLDivElement | null>(null);
  const sniperRadioSpeakerRef = useRef<HTMLSpanElement | null>(null);
  const sniperRadioDialogueTextRef = useRef<HTMLParagraphElement | null>(null);
  const crossRifleFlashRef = useRef<HTMLDivElement | null>(null);
  const campingBinocularsPickupHintRef = useRef<HTMLDivElement | null>(null);
  const campingCabinDoorHintRef = useRef<HTMLDivElement | null>(null);
  const campingCabinDoorHintTextRef = useRef<HTMLSpanElement | null>(null);
  const cabinResearchPhotoHintRef = useRef<HTMLDivElement | null>(null);
  const cabinNoteHintRef = useRef<HTMLDivElement | null>(null);
  const mobileInteractButtonRef = useRef<HTMLButtonElement | null>(null);
  const mobileRadioActionButtonRef = useRef<HTMLButtonElement | null>(null);
  const mobileBinocularToggleButtonRef = useRef<HTMLButtonElement | null>(null);
  const mobileBinocularZoomControlsRef = useRef<HTMLDivElement | null>(null);
  const mobilePhotoCloseButtonRef = useRef<HTMLButtonElement | null>(null);
  const cabinResearchPhotoElementsRef = useRef<Array<HTMLDivElement | null>>([]);
  const cabinResearchPhraseElementsRef = useRef<Array<HTMLDivElement | null>>([]);
  const [cabinPhotoInspectIndex, setCabinPhotoInspectIndex] = useState<number | null>(null);
  const cabinPhotoInspectRef = useRef<number | null>(null);
  const cabinPhotoPointerLockWasActiveRef = useRef(false);
  const [cabinPhotoPan, setCabinPhotoPan] = useState({ x: 0, y: 0 });
  const [cabinNoteOpen, setCabinNoteOpen] = useState(false);
  const cabinNoteInspectRef = useRef(false);
  const cabinNotePointerLockWasActiveRef = useRef(false);
  const [basementPanelOpen, setBasementPanelOpen] = useState(false);
  const [basementPanelCode, setBasementPanelCode] = useState("");
  const [basementPanelMessage, setBasementPanelMessage] = useState("INTRODUZCA EL CÓDIGO DE SEGURIDAD");
  const [basementIsUnlocked, setBasementIsUnlocked] = useState(false);
  const [basementDoorIsOpen, setBasementDoorIsOpen] = useState(false);
  const basementDigitActionRef = useRef<((digit:string)=>void)|null>(null);
  const basementClearActionRef = useRef<(()=>void)|null>(null);
  const basementConfirmActionRef = useRef<(()=>void)|null>(null);
  const basementToggleDoorActionRef = useRef<(()=>void)|null>(null);
  const basementPanelCloseActionRef = useRef<(()=>void)|null>(null);
  const [cabinAbductionActive, setCabinAbductionActive] = useState(false);
  const campingMeteorFlashRef = useRef<HTMLDivElement | null>(null);
  const campingMeteorFadeRef = useRef<HTMLDivElement | null>(null);
  const campingMeteorEndingRef = useRef(false);
  const driverReactionRef = useRef<HTMLDivElement | null>(null);
  const timeJumpRef = useRef<HTMLDivElement | null>(null);
  const campingFadeRef = useRef<HTMLDivElement | null>(null);
  const gameHudRef = useRef<HTMLDivElement | null>(null);
  const progressRef = useRef<HTMLDivElement | null>(null);
  const radioPanelRef = useRef<HTMLDivElement | null>(null);
  const vehicleSpeedValueRef = useRef<HTMLSpanElement | null>(null);
  const vehicleSpeedArcRef = useRef<SVGPathElement | null>(null);
  const nitroGaugeRef = useRef<HTMLDivElement | null>(null);
  const nitroHudStatusRef = useRef<HTMLSpanElement | null>(null);
  const nitroHudProgressRef = useRef<HTMLDivElement | null>(null);
  const nitroLightningRef = useRef<HTMLDivElement | null>(null);
  const speedFxRef = useRef<HTMLDivElement | null>(null);
  const nitroRedBoostFxRef = useRef<HTMLDivElement | null>(null);
  const nitroRedFlashRef = useRef<HTMLDivElement | null>(null);
  const magneticInterferenceRef = useRef<HTMLDivElement | null>(null);
  const magneticInterferenceBandRef = useRef<HTMLDivElement | null>(null);
  const greySignalVignetteRef = useRef<HTMLDivElement | null>(null);
  const greySignalNoiseRef = useRef<HTMLDivElement | null>(null);
  const nitroEdgeFxRef = useRef<HTMLDivElement | null>(null);
  const nitroButtonRef = useRef<HTMLButtonElement | null>(null);
  const nitroMobileStatusRef = useRef<HTMLSpanElement | null>(null);
  const nitroActivateRef = useRef<(() => void) | null>(null);
  const exitVehicleActionRef = useRef<(() => void) | null>(null);
  const openTrunkActionRef = useRef<(() => void) | null>(null);
  const takeTentActionRef = useRef<(() => void) | null>(null);
  const assembleTentActionRef = useRef<(() => void) | null>(null);
  const takeToolboxActionRef = useRef<(() => void) | null>(null);
  const placeToolboxActionRef = useRef<(() => void) | null>(null);
  const collectWoodActionRef = useRef<(() => void) | null>(null);
  const lightCampfireActionRef = useRef<(() => void) | null>(null);
  const openToolboxActionRef = useRef<(() => void) | null>(null);
  const takeFlashlightActionRef = useRef<(() => void) | null>(null);
  const takeBinocularsActionRef = useRef<(() => void) | null>(null);
  const takeRadioActionRef = useRef<(() => void) | null>(null);
  const mobileInteractActionRef = useRef<(() => void) | null>(null);
  const mobileRadioActionRef = useRef<(() => void) | null>(null);
  const mobileBinocularToggleActionRef = useRef<(() => void) | null>(null);
  const mobileBinocularZoomActionRef = useRef<((direction: number) => void) | null>(null);
  const mobilePhotoCloseActionRef = useRef<(() => void) | null>(null);
  const cabinNoteCloseActionRef = useRef<(() => void) | null>(null);
  const campingAwakeningRadioTakenRef = useRef(false);
  const takeMetalCaseActionRef = useRef<(() => void) | null>(null);
  const sitRestActionRef = useRef<(() => void) | null>(null);
  const openRestCaseActionRef = useRef<(() => void) | null>(null);
  const smokeActionRef = useRef<(() => void) | null>(null);
  const standUpActionRef = useRef<(() => void) | null>(null);
  const skipPrologueActionRef = useRef<(() => void) | null>(null);
  const chapterThreeTestActionRef = useRef<(() => void) | null>(null);
  const flashlightToggleActionRef = useRef<(() => void) | null>(null);
  const flashlightEnabledRef = useRef(false);
  const flashlightObjectiveRevealedRef = useRef(false);
  const [flashlightEnabled, setFlashlightEnabled] = useState(false);
  const [flashlightHintVisible, setFlashlightHintVisible] = useState(false);
  const [campingPrompt, setCampingPrompt] = useState<CampingPrompt>("none");
  const [campingObjective, setCampingObjective] = useState<CampingObjective>("none");
  const [campingObjectiveVisible, setCampingObjectiveVisible] = useState(false);
  const [campingObjectiveCompleted, setCampingObjectiveCompleted] = useState(false);
  const campingObjectiveRef = useRef<CampingObjective>("none");
  const objectiveTransitionTimeoutRef = useRef<number | null>(null);
  const [wantedStarsVisible, setWantedStarsVisible] = useState(false);
  const revealCampingObjective = (next: CampingObjective) => {
    if (objectiveTransitionTimeoutRef.current !== null) {
      window.clearTimeout(objectiveTransitionTimeoutRef.current);
      objectiveTransitionTimeoutRef.current = null;
    }
    campingObjectiveRef.current = next;
    setCampingObjective(next);
    setCampingObjectiveCompleted(false);
    setCampingObjectiveVisible(next !== "none");
  };
  const completeCampingObjective = (next: CampingObjective) => {
    if (campingObjectiveRef.current === "none") {
      revealCampingObjective(next);
      return;
    }
    if (objectiveTransitionTimeoutRef.current !== null) window.clearTimeout(objectiveTransitionTimeoutRef.current);
    setCampingObjectiveCompleted(true);
    objectiveTransitionTimeoutRef.current = window.setTimeout(() => {
      setCampingObjectiveVisible(false);
      objectiveTransitionTimeoutRef.current = window.setTimeout(() => {
        campingObjectiveRef.current = next;
        setCampingObjective(next);
        setCampingObjectiveCompleted(false);
        setCampingObjectiveVisible(next !== "none");
        objectiveTransitionTimeoutRef.current = null;
      }, 420);
    }, 900);
  };
  const mouseSensitivityRef = useRef(0.00235);
  const [menuVisible, setMenuVisible] = useState(true);
  const [menuPanel, setMenuPanel] = useState<"main" | "controls" | "options">("main");
  const [pauseVisible, setPauseVisible] = useState(false);
  const [pausePanel, setPausePanel] = useState<"main" | "controls" | "options">("main");
  const pausedRef = useRef(false);
  const pauseResumeActionRef = useRef<(() => void) | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fullscreenNotice, setFullscreenNotice] = useState("");
  const [isStandaloneApp, setIsStandaloneApp] = useState(false);
  const [graphicsContextLost, setGraphicsContextLost] = useState(false);
  const [gameVolume, setGameVolume] = useState(1);
  const [motionBlurEnabled, setMotionBlurEnabled] = useState(initialMotionBlurPreferences.enabled);
  const [motionBlurIntensity, setMotionBlurIntensity] = useState(initialMotionBlurPreferences.intensity);
  const [motionBlurAvailable, setMotionBlurAvailable] = useState(false);
  const motionBlurEnabledRef = useRef(initialMotionBlurPreferences.enabled);
  const motionBlurIntensityRef = useRef(initialMotionBlurPreferences.intensity);
  const updateMotionBlurEnabled = (enabled: boolean) => {
    motionBlurEnabledRef.current = enabled;
    setMotionBlurEnabled(enabled);
  };
  const updateMotionBlurIntensity = (intensity: number) => {
    const safeIntensity = clamp(Math.round(intensity), 1, 5);
    motionBlurIntensityRef.current = safeIntensity;
    setMotionBlurIntensity(safeIntensity);
  };
  useEffect(() => {
    try {
      window.localStorage.setItem(MOTION_BLUR_PREFERENCES_KEY, JSON.stringify({
        motionBlurEnabled,
        motionBlurIntensity,
      }));
    } catch (error) {
      console.warn("No se pudieron guardar las preferencias de Motion Blur", error);
    }
  }, [motionBlurEnabled, motionBlurIntensity]);
  const [radioTrackIndex, setRadioTrackIndex] = useState<number | null>(null);
  const [radioPlaying, setRadioPlaying] = useState(false);
  const [nitroHintDismissed, setNitroHintDismissed] = useState(false);
  const [radioHintDismissed, setRadioHintDismissed] = useState(false);
  const radioBarsRef = useRef<HTMLDivElement | null>(null);
  const gameStartedRef = useRef(false);
  const gameVolumeRef = useRef(1);
  const keysRef = useRef<Set<string>>(new Set());
  const mobileWalkStickRef = useRef<MobileStick>({ x: 0, y: 0 });
  const mobileDriveStickRef = useRef<MobileStick>({ x: 0, y: 0 });
  const mobileWalkPointerRef = useRef<number | null>(null);
  const mobileDrivePointerRef = useRef<number | null>(null);
  const mobileRunPointerRef = useRef<number | null>(null);
  const mobileCrouchPointerRef = useRef<number | null>(null);
  const mobileThrottlePointerRef = useRef<number | null>(null);
  const mobileBrakePointerRef = useRef<number | null>(null);
  const mobileRunRef = useRef(false);
  const mobileCrouchRef = useRef(false);
  const mobileDriveThrottleRef = useRef(false);
  const mobileDriveBrakeRef = useRef(false);
  const [walkStickVisual, setWalkStickVisual] = useState<MobileStick>({ x: 0, y: 0 });
  const [driveStickVisual, setDriveStickVisual] = useState<MobileStick>({ x: 0, y: 0 });
  const [mobileRunActive, setMobileRunActive] = useState(false);
  const [mobileCrouchActive, setMobileCrouchActive] = useState(false);
  const [mobileThrottleActive, setMobileThrottleActive] = useState(false);
  const [mobileBrakeActive, setMobileBrakeActive] = useState(false);
  const [supportsTouchControls, setSupportsTouchControls] = useState(false);
  useEffect(() => {
    setSupportsTouchControls(
      navigator.maxTouchPoints > 0 && window.matchMedia("(pointer: coarse)").matches,
    );
  }, []);
  const resetMobileTouchControls = () => {
    mobileWalkPointerRef.current = null; mobileDrivePointerRef.current = null;
    mobileRunPointerRef.current = null; mobileCrouchPointerRef.current = null;
    mobileThrottlePointerRef.current = null; mobileBrakePointerRef.current = null;
    mobileWalkStickRef.current = { x: 0, y: 0 }; mobileDriveStickRef.current = { x: 0, y: 0 };
    mobileRunRef.current = false; mobileCrouchRef.current = false;
    mobileDriveThrottleRef.current = false; mobileDriveBrakeRef.current = false;
    setWalkStickVisual({ x: 0, y: 0 }); setDriveStickVisual({ x: 0, y: 0 });
    setMobileRunActive(false); setMobileCrouchActive(false);
    setMobileThrottleActive(false); setMobileBrakeActive(false);
  };
  const stageRef = useRef<"driving" | "climbing" | "signalEncounter" | "signalAim" | "escape" | "campingFade" | "campingArrival" | "campingParked" | "campingExit" | "campingOnFoot" | "campingAssembly" | "campingResting" | "campingCinematic" | "campingAfterMeteor" | "finished" | "crashed">("driving");
  const engineAudioRef = useRef<EngineAudio | null>(null);
  const cowVoiceAudioRef = useRef<HTMLAudioElement | null>(null);
  const cowVoicePannerRef = useRef<PannerNode | null>(null);
  const cowVoiceGraphRef = useRef<{source:MediaElementAudioSourceNode|null;gain:GainNode|null}|null>(null);
  const forestFootstepsAudioRef = useRef<HTMLAudioElement | null>(null);
  const forestFootstepsPannerRef = useRef<PannerNode | null>(null);
  const forestFootstepsGraphRef = useRef<{source:MediaElementAudioSourceNode|null;gain:GainNode|null}|null>(null);
  const forestGreyAppearanceAudioRef = useRef<HTMLAudioElement | null>(null);
  const surgeryAlienVoiceAudioRef = useRef<HTMLAudioElement | null>(null);
  const surgeryAlienVoicePannerRef = useRef<PannerNode | null>(null);
  const surgeryAlienVoiceGraphRef = useRef<{source:MediaElementAudioSourceNode|null;gain:GainNode|null}|null>(null);
  const alienShotHorrorAmbienceRef=useRef<{sources:AudioScheduledSourceNode[];nodes:AudioNode[];gain:GainNode;maxGain:number}|null>(null);
  const surgeryJumpscareLayerRef=useRef<HTMLDivElement|null>(null);
  const surgeryJumpscareVignetteRef=useRef<HTMLDivElement|null>(null);
  const alienShotDangerVignetteRef=useRef<HTMLDivElement|null>(null);
  const surgeryJumpscareFlashRef=useRef<HTMLDivElement|null>(null);
  const surgeryJumpscareCutRef=useRef<HTMLDivElement|null>(null);
  const surgeryJumpscareInterferenceRef=useRef<HTMLCanvasElement|null>(null);
  const surgeryJumpscareInterferenceAudioRef=useRef<AudioBufferSourceNode|null>(null);
  const surgeryJumpscareAudioBufferRef=useRef<AudioBuffer|null>(null);
  const surgeryJumpscareAudioSliceRef=useRef<{start:number;duration:number;peakOffset:number}|null>(null);
  const surgeryJumpscareAudioLoadingRef=useRef(false);
  const surgeryJumpscareAudioSourceRef=useRef<AudioBufferSourceNode|null>(null);
  const crossRifleShotAudioBufferRef=useRef<AudioBuffer|null>(null);
  const crossRifleShotAudioLoadingRef=useRef(false);
  const surgeryJumpscareModelReadyRef=useRef(false);
  const alienShotSequenceRef=useRef<AlienShotSequenceState>({active:false,id:0,phase:"walk",position:[0,0,0],yaw:0,scale:1,shotAt:0,bulletFrom:[0,0,0],bulletTo:[0,0,0],riflemanVisible:false,riflemanPosition:[0,0,0],riflemanYaw:0,riflemanRunBlend:0,riflemanAimBlend:0,riflemanRunPhase:0,riflemanOpacity:0});
  const alienShotCameraStateRef=useRef<AlienShotCameraState|null>(null);
  const [interactionStage, setInteractionStage] = useState<"driving" | "climbing" | "signalEncounter" | "signalAim" | "escape" | "campingFade" | "campingArrival" | "campingParked" | "campingExit" | "campingOnFoot" | "campingAssembly" | "campingResting" | "campingCinematic" | "campingAfterMeteor" | "finished" | "crashed">("driving");
  const [fallback, setFallback] = useState(false);
  const [awakeningSequenceActive, setAwakeningSequenceActive] = useState(false);
  const [alienJumpscareStartAt, setAlienJumpscareStartAt] = useState(0);
  const setStage = (next: "driving" | "climbing" | "signalEncounter" | "signalAim" | "escape" | "campingFade" | "campingArrival" | "campingParked" | "campingExit" | "campingOnFoot" | "campingAssembly" | "campingResting" | "campingCinematic" | "campingAfterMeteor" | "finished" | "crashed") => {
    resetMobileTouchControls();
    stageRef.current = next;
    setInteractionStage(next);
    const audio = engineAudioRef.current;
    if (audio) {
      const inCarSequence = ["driving", "climbing", "signalEncounter", "signalAim", "escape"].includes(next);
      const inCampingScene = ["campingArrival", "campingParked", "campingExit", "campingOnFoot", "campingAssembly", "campingResting", "campingCinematic", "campingAfterMeteor"].includes(next);
      const inCampingMusic = ["campingArrival", "campingParked", "campingExit", "campingOnFoot", "campingAssembly", "campingResting"].includes(next);
      const inAfterMeteorMusic = next === "campingAfterMeteor";
      if (!inCarSequence) audio.stopRadio();
      audio.setCampingAmbience(inCampingScene);
      audio.setCampingMusic(inCampingMusic);
      audio.setAfterMeteorMusic(inAfterMeteorMusic);
      if (!inCarSequence) audio.setRoadWind(0);
    }
  };
  const initializeCampingEncounterAudio = (audioEngine:EngineAudio) => {
    const createSpatialMedia=(src:string,volume:number)=>{
      const element=new Audio(src);
      element.preload="auto";
      element.loop=false;
      let panner:PannerNode|null=null,source:MediaElementAudioSourceNode|null=null,gain:GainNode|null=null;
      try{
        source=audioEngine.context.createMediaElementSource(element);
        panner=audioEngine.context.createPanner();
        panner.panningModel="HRTF";panner.distanceModel="inverse";
        panner.refDistance=5;panner.maxDistance=42;panner.rolloffFactor=0.82;
        gain=audioEngine.context.createGain();gain.gain.value=volume;
        source.connect(panner);panner.connect(gain);gain.connect(audioEngine.master);
      }catch(error){
        console.warn("El audio espacial del encuentro no está disponible; se usará volumen normal",error);
        try{source?.disconnect();panner?.disconnect();gain?.disconnect();}catch{}
        source=null;panner=null;gain=null;element.volume=volume;
      }
      return {element,panner,source,gain};
    };
    if(!cowVoiceAudioRef.current){
      const graph=createSpatialMedia("/imagens/alien%20sonido.mp3",0.34);
      cowVoiceAudioRef.current=graph.element;cowVoicePannerRef.current=graph.panner;
      cowVoiceGraphRef.current={source:graph.source,gain:graph.gain};
    }
    if(!forestFootstepsAudioRef.current){
      const graph=createSpatialMedia("/imagens/pisadas.mp3",0.23);
      forestFootstepsAudioRef.current=graph.element;forestFootstepsPannerRef.current=graph.panner;
      forestFootstepsGraphRef.current={source:graph.source,gain:graph.gain};
    }
    if(!forestGreyAppearanceAudioRef.current){
      const appearanceAudio=new Audio("/imagens/sonido%20aparicion%20del%20alien%20en%20el%20bosque%20corriendo.mp3");
      appearanceAudio.preload="auto";
      appearanceAudio.volume=0.96;
      forestGreyAppearanceAudioRef.current=appearanceAudio;
      appearanceAudio.load();
    }
    if(!surgeryAlienVoiceAudioRef.current){
      const graph=createSpatialMedia("/imagens/alien%20sonido.mp3",0.40);
      surgeryAlienVoiceAudioRef.current=graph.element;
      surgeryAlienVoicePannerRef.current=graph.panner;
      surgeryAlienVoiceGraphRef.current={source:graph.source,gain:graph.gain};
    }
    // El MP3 original se analiza durante el inicio del juego. Como dura varios minutos,
    // se localizará su fragmento más intenso de 3 segundos sin editar el archivo fuente.
    if(!surgeryJumpscareAudioBufferRef.current&&!surgeryJumpscareAudioLoadingRef.current){
      surgeryJumpscareAudioLoadingRef.current=true;
      void fetch("/imagens/jumspacreaudio.mp3",{cache:"force-cache"})
        .then(response=>{if(!response.ok)throw new Error("No se pudo cargar el audio original del jumpscare");return response.arrayBuffer();})
        .then(data=>audioEngine.context.decodeAudioData(data))
        .then(buffer=>{surgeryJumpscareAudioBufferRef.current=buffer;surgeryJumpscareAudioSliceRef.current=findStrongestAudioSlice(buffer,3);surgeryJumpscareAudioLoadingRef.current=false;})
        .catch(error=>{surgeryJumpscareAudioLoadingRef.current=false;console.warn("No se pudo preparar el audio del jumpscare",error);});
    }
    // Únicamente se precarga el disparo de la secuencia de la cruz; nunca se reproduce en otros momentos.
    if(!crossRifleShotAudioBufferRef.current&&!crossRifleShotAudioLoadingRef.current){
      crossRifleShotAudioLoadingRef.current=true;
      void fetch("/imagens/disparo.mp3",{cache:"force-cache"})
        .then(response=>{if(!response.ok)throw new Error("No se pudo cargar el sonido del rifle de la cruz");return response.arrayBuffer();})
        .then(data=>audioEngine.context.decodeAudioData(data))
        .then(buffer=>{crossRifleShotAudioBufferRef.current=buffer;crossRifleShotAudioLoadingRef.current=false;})
        .catch(error=>{crossRifleShotAudioLoadingRef.current=false;console.warn("No se pudo preparar el sonido del rifle; se usará el disparo de respaldo",error);});
    }
  };
  const startSurgeryJumpscareAudio=()=>{
    const engine=engineAudioRef.current,buffer=surgeryJumpscareAudioBufferRef.current,slice=surgeryJumpscareAudioSliceRef.current;
    if(!engine||!buffer||!slice||slice.duration<=0){console.warn("El audio del jumpscare todavía no está listo");return;}
    try{
      const source=engine.context.createBufferSource(),gain=engine.context.createGain();
      source.buffer=buffer;source.playbackRate.value=1;
      gain.gain.setValueAtTime(clamp(gameVolumeRef.current*1.22,0,0.96),engine.context.currentTime);
      source.connect(gain);gain.connect(engine.master);
      source.onended=()=>{try{source.disconnect();gain.disconnect();}catch{}if(surgeryJumpscareAudioSourceRef.current===source)surgeryJumpscareAudioSourceRef.current=null;};
      surgeryJumpscareAudioSourceRef.current=source;
      if(engine.context.state!=="running")void engine.context.resume();
      source.start(engine.context.currentTime,slice.start,Math.min(3,slice.duration));
    }catch(error){console.warn("No se pudo reproducir el audio del jumpscare",error);}
  };
  const startSurgeryAlienVocalization=()=>{
    const voice=surgeryAlienVoiceAudioRef.current;
    const engine=engineAudioRef.current;
    if(!voice||!engine)return;
    try{
      voice.pause();
      voice.currentTime=0;
      if(engine.context.state!=="running")void engine.context.resume().catch(()=>{});
      void voice.play().catch(error=>console.warn("No se pudo reproducir la vocalización del alien",error));
    }catch(error){
      console.warn("No se pudo preparar la vocalización del alien",error);
    }
  };
  const startAlienShotHorrorAmbience=()=>{
    const engine=engineAudioRef.current;
    if(!engine||alienShotHorrorAmbienceRef.current||engine.context.state==="closed")return;
    const context=engine.context,now=context.currentTime;
    const gain=context.createGain();
    const maxGain=clamp(gameVolumeRef.current*.22,0,.22);
    const sources:AudioScheduledSourceNode[]=[];
    const nodes:AudioNode[]=[gain];
    try{
      gain.gain.setValueAtTime(.0001,now);
      gain.gain.linearRampToValueAtTime(Math.max(.0001,maxGain),now+1.25);
      gain.connect(engine.master);
      const addDrone=(frequency:number,wave:OscillatorType,level:number,cutoff:number,detune=0)=>{
        const oscillator=context.createOscillator(),filter=context.createBiquadFilter(),layerGain=context.createGain();
        oscillator.type=wave;
        oscillator.frequency.setValueAtTime(frequency,now);
        oscillator.detune.setValueAtTime(detune,now);
        filter.type="lowpass";filter.frequency.setValueAtTime(cutoff,now);filter.Q.value=.72;
        layerGain.gain.setValueAtTime(level,now);
        oscillator.connect(filter);filter.connect(layerGain);layerGain.connect(gain);
        sources.push(oscillator);nodes.push(oscillator,filter,layerGain);
        oscillator.start(now);
      };
      addDrone(31.5,"sine",.52,92);
      addDrone(39.5,"triangle",.19,145,8);
      addDrone(146,"sine",.045,390,-5);
      const noiseBuffer=context.createBuffer(1,Math.max(1,Math.floor(context.sampleRate*2.5)),context.sampleRate);
      const noiseData=noiseBuffer.getChannelData(0);
      let brownNoise=0;
      for(let index=0;index<noiseData.length;index++){
        brownNoise=brownNoise*.985+(Math.random()*2-1)*.015;
        noiseData[index]=clamp(brownNoise*7,-1,1);
      }
      const noiseSource=context.createBufferSource(),noiseFilter=context.createBiquadFilter(),noiseGain=context.createGain();
      noiseSource.buffer=noiseBuffer;noiseSource.loop=true;
      noiseFilter.type="lowpass";noiseFilter.frequency.setValueAtTime(510,now);noiseFilter.Q.value=.66;
      noiseGain.gain.setValueAtTime(.13,now);
      noiseSource.connect(noiseFilter);noiseFilter.connect(noiseGain);noiseGain.connect(gain);
      sources.push(noiseSource);nodes.push(noiseSource,noiseFilter,noiseGain);
      noiseSource.start(now);
      alienShotHorrorAmbienceRef.current={sources,nodes,gain,maxGain};
      if(context.state!=="running")void context.resume().catch(()=>{});
    }catch(error){
      for(const source of sources){try{source.stop();}catch{}}
      for(const node of nodes){try{node.disconnect();}catch{}}
      console.warn("No se pudo iniciar el ambiente de terror de la secuencia del alien",error);
    }
  };
  const stopAlienShotHorrorAmbience=(fadeSeconds=1.4)=>{
    const active=alienShotHorrorAmbienceRef.current;
    if(!active)return;
    alienShotHorrorAmbienceRef.current=null;
    const context=engineAudioRef.current?.context;
    const release=()=>{
      for(const source of active.sources){try{source.stop();}catch{}}
      for(const node of active.nodes){try{node.disconnect();}catch{}}
    };
    if(!context||context.state==="closed"||fadeSeconds<=0){release();return;}
    const now=context.currentTime;
    active.gain.gain.cancelScheduledValues(now);
    active.gain.gain.setValueAtTime(active.maxGain,now);
    active.gain.gain.linearRampToValueAtTime(.0001,now+fadeSeconds);
    window.setTimeout(release,Math.ceil(fadeSeconds*1000)+100);
  };
  const startSurgeryJumpscareInterferenceAudio=()=>{
    const engine=engineAudioRef.current;
    if(!engine)return;
    try{
      const duration=.84,sampleRate=engine.context.sampleRate;
      const buffer=engine.context.createBuffer(1,Math.ceil(sampleRate*duration),sampleRate);
      const samples=buffer.getChannelData(0);
      let lowNoise=0;
      for(let i=0;i<samples.length;i++){
        const time=i/sampleRate,white=Math.random()*2-1;
        lowNoise=lowNoise*.82+white*.18;
        const crackle=Math.random()>.985?(Math.random()*2-1)*1.35:0;
        const attack=Math.min(1,time/.018),release=clamp((duration-time)/.18,0,1);
        const pulse=.78+.22*Math.sin(time*2*Math.PI*17);
        samples[i]=(white*.66+lowNoise*.30+crackle*.38)*attack*release*pulse*.78;
      }
      const source=engine.context.createBufferSource();
      const highpass=engine.context.createBiquadFilter();
      const lowpass=engine.context.createBiquadFilter();
      const gain=engine.context.createGain();
      source.buffer=buffer;
      highpass.type="highpass";highpass.frequency.value=210;highpass.Q.value=.72;
      lowpass.type="lowpass";lowpass.frequency.value=8200;lowpass.Q.value=.55;
      gain.gain.setValueAtTime(0,engine.context.currentTime);
      const volume=clamp(gameVolumeRef.current*.86,0,.82),start=engine.context.currentTime;
      gain.gain.linearRampToValueAtTime(volume,start+.025);
      gain.gain.setValueAtTime(volume*.82,start+.52);
      gain.gain.linearRampToValueAtTime(0,start+duration);
      source.connect(highpass);highpass.connect(lowpass);lowpass.connect(gain);gain.connect(engine.master);
      source.onended=()=>{
        try{source.disconnect();highpass.disconnect();lowpass.disconnect();gain.disconnect();}catch{}
        if(surgeryJumpscareInterferenceAudioRef.current===source)surgeryJumpscareInterferenceAudioRef.current=null;
      };
      surgeryJumpscareInterferenceAudioRef.current=source;
      if(engine.context.state!=="running")void engine.context.resume();
      source.start(start);
      source.stop(start+duration);
    }catch(error){console.warn("No se pudo reproducir la interferencia del jumpscare",error);}
  };
  const setSpatialAudioPosition=(panner:PannerNode|null,position:V3,context:AudioContext)=>{
    if(!panner)return;
    const now=context.currentTime;
    panner.positionX.setTargetAtTime(position[0],now,0.075);
    panner.positionY.setTargetAtTime(position[1],now,0.075);
    panner.positionZ.setTargetAtTime(position[2],now,0.075);
  };

  const playCampingNightBirdCall=(context:AudioContext,destination:AudioNode,position:V3,variation:number)=>{
    if(context.state!=="running")return;
    const now=context.currentTime;
    let panner:PannerNode|null=null;
    try{
      panner=context.createPanner();
      panner.panningModel="HRTF";panner.distanceModel="inverse";
      panner.refDistance=7;panner.maxDistance=74;panner.rolloffFactor=.9;
      panner.positionX.setValueAtTime(position[0],now);
      panner.positionY.setValueAtTime(position[1],now);
      panner.positionZ.setValueAtTime(position[2],now);
      panner.connect(destination);
      const base=390+(Math.abs(Math.sin(variation))*145);
      const addNote=(offset:number,duration:number,startHz:number,endHz:number,volume:number)=>{
        const oscillator=context.createOscillator(),envelope=context.createGain(),filter=context.createBiquadFilter();
        const start=now+offset;
        oscillator.type="sine";
        oscillator.frequency.setValueAtTime(startHz,start);
        oscillator.frequency.exponentialRampToValueAtTime(endHz,start+duration);
        filter.type="lowpass";filter.frequency.setValueAtTime(1900,start);filter.Q.value=.7;
        envelope.gain.setValueAtTime(.0001,start);
        envelope.gain.exponentialRampToValueAtTime(volume,start+.07);
        envelope.gain.exponentialRampToValueAtTime(.0001,start+duration);
        oscillator.connect(filter);filter.connect(envelope);envelope.connect(panner!);
        oscillator.onended=()=>{try{oscillator.disconnect();filter.disconnect();envelope.disconnect();}catch{}};
        oscillator.start(start);oscillator.stop(start+duration+.025);
      };
      addNote(0,.46,base,base*.83,.032);
      addNote(.34,.62,base*.91,base*.72,.026);
      window.setTimeout(()=>{try{panner?.disconnect();}catch{}},1450);
    }catch(error){
      try{panner?.disconnect();}catch{}
      console.warn("No se pudo reproducir el canto nocturno de las aves",error);
    }
  };


  const ensureEngineAudio = () => {
    if (!engineAudioRef.current) {
      engineAudioRef.current = createEngineAudio((track, playing) => {
        setRadioTrackIndex(track);
        setRadioPlaying(playing);
      });
    }
    initializeCampingEncounterAudio(engineAudioRef.current);
    engineAudioRef.current.setVolume(gameVolumeRef.current);
    void engineAudioRef.current.context.resume();
    return engineAudioRef.current;
  };
  const startCarRadio = (trackIndex = 0) => {
    try {
      const audio = ensureEngineAudio();
      audio.setRoadWind(0.72);
      audio.startRadio(trackIndex);
    } catch (error) {
      console.warn("La radio del auto no está disponible en este navegador", error);
    }
  };
  const startEngineAudio = () => {
    try {
      ensureEngineAudio().setThrottle(0.32);
    } catch (error) {
      console.warn("El sonido del motor no está disponible en este navegador", error);
    }
  };
  const unlockOnFootAudio = () => {
    try {
      const audio=ensureEngineAudio();
      if(audio.context.state!=="running")void audio.context.resume().catch(()=>{});
    } catch(error) {
      console.warn("El audio de movimiento no está disponible en este navegador",error);
    }
  };

  const toggleGameFullscreen = async () => {
    const root = gameRootRef.current;
    if (!root) return;
    const fullscreenDocument = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    const fullscreenRoot = root as HTMLDivElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };
    const currentFullscreenElement = fullscreenDocument.fullscreenElement ?? fullscreenDocument.webkitFullscreenElement ?? null;
    const nav = navigator as Navigator & { standalone?: boolean };
    const runningStandalone = Boolean(nav.standalone || window.matchMedia("(display-mode: standalone)").matches);

    if (!currentFullscreenElement && runningStandalone) {
      setFullscreenNotice("PATAGONIA UNKNOWN ya está abierto como aplicación independiente. En iPhone, Safari no permite solicitar pantalla completa adicional para el canvas.");
      return;
    }

    try {
      if (currentFullscreenElement) {
        if (fullscreenDocument.exitFullscreen) await fullscreenDocument.exitFullscreen();
        else if (fullscreenDocument.webkitExitFullscreen) await fullscreenDocument.webkitExitFullscreen();
        else setFullscreenNotice("Este navegador no permite salir del modo de pantalla completa desde el juego.");
        return;
      }

      if (root.requestFullscreen) await root.requestFullscreen();
      else if (fullscreenRoot.webkitRequestFullscreen) await fullscreenRoot.webkitRequestFullscreen();
      else {
        const touchDevice = navigator.maxTouchPoints > 0 && window.matchMedia("(pointer: coarse)").matches;
        setFullscreenNotice(touchDevice
          ? "Safari en iPhone no permite pantalla completa real para este canvas. Para jugar sin las barras del navegador: tocá Compartir, elegí “Añadir a pantalla de inicio” y abrí PATAGONIA UNKNOWN desde el nuevo icono."
          : "Este navegador no ofrece pantalla completa para juegos web. Podés agregar PATAGONIA UNKNOWN a la pantalla de inicio si tu dispositivo lo permite.");
        return;
      }
      setFullscreenNotice("");
    } catch {
      const touchDevice = navigator.maxTouchPoints > 0 && window.matchMedia("(pointer: coarse)").matches;
      setFullscreenNotice(touchDevice
        ? "Safari en iPhone no permite pantalla completa real para este canvas. Tocá Compartir > Añadir a pantalla de inicio y abrí el juego desde su icono para usarlo como app."
        : "No se pudo activar la pantalla completa. Revisá los permisos del navegador e intentá nuevamente.");
    }
  };

  useEffect(() => {
    const syncStandaloneState = () => {
      const nav = navigator as Navigator & { standalone?: boolean };
      setIsStandaloneApp(Boolean(nav.standalone || window.matchMedia("(display-mode: standalone)").matches));
    };
    syncStandaloneState();
    const displayMode = window.matchMedia("(display-mode: standalone)");
    displayMode.addEventListener?.("change", syncStandaloneState);
    return () => displayMode.removeEventListener?.("change", syncStandaloneState);
  }, []);

  useEffect(() => {
    const syncFullscreenState = () => {
      const fullscreenDocument = document as Document & { webkitFullscreenElement?: Element | null };
      setIsFullscreen(Boolean(fullscreenDocument.fullscreenElement ?? fullscreenDocument.webkitFullscreenElement));
    };
    document.addEventListener("fullscreenchange", syncFullscreenState);
    document.addEventListener("webkitfullscreenchange", syncFullscreenState);
    syncFullscreenState();
    return () => {
      document.removeEventListener("fullscreenchange", syncFullscreenState);
      document.removeEventListener("webkitfullscreenchange", syncFullscreenState);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const gl = canvas?.getContext("webgl", {
      alpha: true,
      antialias: false,
      depth: true,
      powerPreference: "low-power",
      preserveDrawingBuffer: false,
    });
    if (!canvas || !gl) {
      setFallback(true);
      return;
    }

    let active = true;
    let frame = 0;
    const mobileRenderTarget = navigator.maxTouchPoints > 0 && window.matchMedia("(pointer: coarse)").matches;
    let mobileResolutionScale = 1;
    let mobileFrameSampleTotal = 0;
    let mobileFrameSampleCount = 0;
    let nextMobileQualityCheckAt = 0;
    let lastMobileQualityChangeAt = 0;
    let measuredCanvasWidth = 0;
    let measuredCanvasHeight = 0;
    let measuredCanvasLeft = 0;
    let measuredCanvasTop = 0;
    const measureCanvasSize = () => {
      const bounds = canvas.getBoundingClientRect();
      const nextWidth = Math.max(1,bounds.width);
      const nextHeight = Math.max(1,bounds.height);
      if (Math.abs(nextWidth-measuredCanvasWidth)>.25 || Math.abs(nextHeight-measuredCanvasHeight)>.25 ||
          Math.abs(bounds.left-measuredCanvasLeft)>.25 || Math.abs(bounds.top-measuredCanvasTop)>.25) {
        measuredCanvasWidth = nextWidth;
        measuredCanvasHeight = nextHeight;
        measuredCanvasLeft = bounds.left;
        measuredCanvasTop = bounds.top;
      }
    };
    const canvasResizeObserver = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measureCanvasSize) : null;
    canvasResizeObserver?.observe(canvas);
    window.addEventListener("resize",measureCanvasSize,{passive:true});
    document.addEventListener("fullscreenchange",measureCanvasSize);
    document.addEventListener("webkitfullscreenchange",measureCanvasSize);
    measureCanvasSize();
    let startedAt = 0;
    let pauseStartedAt = 0;
    let started = false;
    let previousFrame = 0;
    // El reloj de las aves avanza con deltaTime limitado y se congela durante pausas.
    let campingBirdClock = 0;
    let driveElapsed = 0;
    let chapterThreeTestRequested=false;
    let climbElapsed = 0;
    let travelled = 0;
    let signalEncounterStartedAt=0,signalAimStartedAt=0,escapeStartedAt=0,npcImpactAt=0;
    let campingFadeStartedAt=0,campingSceneStartedAt=0,campingOriginX=0,campingOriginZ=0,campingGroundY=0,campingProgress=0;
    let campingExitStartedAt=0,campingExitFromX=0,campingExitToX=0;
    let campingPlayerX=0,campingPlayerZ=0,onFootYaw=0,onFootPitch=0;
    let campingCabinDoorOpen=false,campingCabinDoorBlend=0;
    let campingBasementAnchor:{x:number;z:number}={x:CAMPING_CABIN_ANCHOR.x,z:CAMPING_CABIN_ANCHOR.z-CAMPING_CABIN_HALF_DEPTH-8};
    let campingBasementBaseGround=0,campingBasementUnlocked=false,campingBasementDoorOpen=false,campingBasementDoorBlend=0;
    let campingBasementEntered=false,campingBasementPanelActive=false,campingBasementPanelCodeBuffer="";
    let campingBasementPanelPointerLockWasActive=false;
    let activeCabinResearchPhoto=-1,activeCabinNote=false;
    let cabinPhotoEverInspected=false,cabinPowerCutStartedAt=0,cabinBulbSoundPlayed=false;
    let cabinExitedAfterPowerCutAt=0,cabinAbductionCinematicStartedAt=0,cabinAbductionCinematicFinished=false;
    let cabinCrossLookStartX=0,cabinCrossLookStartZ=0,cabinCrossLookStartYaw=0,cabinCrossLookStartPitch=0;
    let cabinCrossDialogueVoicePlayed=false;
    let cabinAbductionCameraReady=false,cabinAbductionCameraStartEye:V3=[0,0,0];
    let cabinAbductionCameraStartYaw=0,cabinAbductionCameraStartPitch=0,cabinAbductionSniperYaw=0;
    let cabinAbductionPointerLockWasActive=false;
    let cabinAbductionBeamSoundPlayed=false,cabinAbductionDepartureSoundPlayed=false;
    let cabinAbductionHumStop:(()=>void)|null=null;
    let onFootRunBlend=0,onFootStepPhase=0,onFootMoving=false,onFootCrouchBlend=0,onFootCameraLean=0;
    let lastGrassStepIndex=0;
    let campingPlayerStartX=0,campingPlayerStartZ=0,campingMaxExploreDistance=0,campingNightProgress=0;
    let campingTrunkOpenedAt=0,campingTentAssemblyStartedAt=0;
    let campingTentTaken=false,campingTentCarried=false,campingTentPlaced=false;
    let campingTentX=0,campingTentZ=0;
    let campingToolboxTaken=false,campingToolboxPlaced=false,campingToolboxX=0,campingToolboxZ=0;
    let campingWoodTaken=false;
    let campingCampfireLit=false,campingCampfireX=0,campingCampfireZ=0;
    let campingCampfireIgnitionStartedAt=0,campingCampfireSoundPlayed=false;
    let campingToolboxOpened=false,campingFlashlightTaken=false,campingMetalCaseTaken=false;
    let flashlightActivationStartedAt=0;
    let campingChairPlaced=false,campingChairX=0,campingChairZ=0,campingChairYaw=0;
    let campingRestStartedAt=0,campingSunsetStartedAt=0,campingRestFinishedAt=0,campingRestStartEye:V3=[0,0,0],campingRestSeatEye:V3=[0,0,0];
    let campingMeteorSequenceStartedAt=0,campingMeteorImpactLocalX=66,campingMeteorImpactLocalZ=-198;
    let campingAfterMeteorStartedAt=0;
    let campingAfterMeteorCameraStartEye:V3=[0,0,0],campingAfterMeteorCameraStartTarget:V3=[0,0,0];
    let campingMeteorBurnTrees:Array<{x:number;z:number;height:number}> = [];
    let campingAlienShipX=0,campingAlienShipZ=0,campingAlienShipYaw=0.34;
    let campingAlienX=0,campingAlienZ=0,campingAlienYaw=-Math.PI/2;
    let campingCowX=0,campingCowZ=0,campingCowYaw=0.48;
    let campingCowWormsLastUpdatedAt=0;
    let campingCowVoiceTriggered=false,campingCowVoicePlaysRemaining=0;
    let campingCowVoiceStopAt=0,campingCowVoiceNextAt=0;
    let campingFootstepsNextAt=0,campingFootstepsStopAt=0,campingFootstepsSampleStart=0;
    let campingFootstepsPlaying=false,campingFootstepsPanSide=0,campingFootstepsPanBack=5.2;
    let campingPortalX=0,campingPortalZ=0,campingPortalYaw=0,campingPortalGroundY=0,campingPortalPositionReady=false;
    let campingPortalTransitionStartedAt=0,campingPortalDimensionActive=false;
    let surgeryDimensionEnteredAt=0,surgeryJumpscareTurnStartedAt=0,surgeryJumpscareAttackStartedAt=0,surgeryJumpscareRecoveryStartedAt=0;
    let surgeryJumpscareAudioStartedAt=0;
    let surgeryJumpscarePlayerStartX=0,surgeryJumpscarePlayerStartZ=0,surgeryJumpscarePlayerStartYaw=0;
    let surgeryJumpscareSoundStarted=false,surgeryJumpscareActive=false,surgeryJumpscareFinished=false;
    let surgeryJumpscareAppearancePlayed=false,surgeryJumpscareRevealSoundPlayed=false,surgeryAlienVoicePlayed=false;
    let campingForestAwakeningStartedAt=0,campingForestAwakeningSceneReady=false;
    let campingBirdFlockFledAt=0;
    let campingForestAwakeningControlsLocked=false,campingAwakeningDiscoveryObservedAt=0;
    let campingAwakeningTree:{x:number;z:number;height:number}|null=null;
    let campingAwakeningBodyX=0,campingAwakeningBodyZ=0,campingAwakeningBodyYaw=0;
    let campingAwakeningPlayerX=0,campingAwakeningPlayerZ=0,campingAwakeningLookYaw=0;
    let campingAwakeningBinocularX=0,campingAwakeningBinocularZ=0;
    let campingAwakeningRadioX=0,campingAwakeningRadioZ=0;
    let campingAwakeningBinocularsTaken=false,campingAwakeningBinocularsTakenAt=0;
    let campingAwakeningRadioTaken=false;
    let campingAwakeningBinocularsEquipped=false,campingAwakeningBinocularsEquipBlend=0;
    let campingAwakeningBinocularsZoom=2,campingAwakeningBinocularsZoomTarget=2;
    let campingAwakeningSkyObservationMs=0;
    let campingAwakeningUfoStartedAt=0,campingAwakeningUfoDiscovered=false,campingAwakeningUfoFinished=false;
    let campingAwakeningUfoStart:V3=[0,0,0],campingAwakeningUfoTravel:V3=[0,0,0];
    let campingAfterUfoDialogueStartedAt=0,campingAfterUfoPlayerX=0,campingAfterUfoPlayerZ=0;
    let alienShotSequenceStartedAt=0,alienShotSequenceShotAt=0,alienShotSequenceFinishedAt=0,alienShotSequenceFinaleAt=0,alienShotSequenceId=0;
    let alienShotBinocularsStartedAt=0,alienShotRiflemanGoneAt=0,alienShotStandUpStartedAt=0;
    let alienShotSequenceCompleted=false;
    let alienShotStandUpFromYaw=0,alienShotStandUpFromPitch=0;
    let sniperRadioIncomingPromptStartedAt=0,sniperRadioConversationStartedAt=0,sniperRadioConversationFinishedAt=0,sniperRadioDialogueLineIndex=-1;
    let alienShotRiflemanSideX=0,alienShotRiflemanSideZ=0;
    let alienShotApproachVoiceStarted=false,alienShotApproachAudioStopped=false,alienShotHorrorAmbienceStopStarted=false;
    let alienShotPlayerStartX=0,alienShotPlayerStartZ=0,alienShotPlayerStartYaw=0;
    let alienShotForwardX=0,alienShotForwardZ=0,alienShotAlienStartX=0,alienShotAlienStartZ=0,alienShotAlienEndX=0,alienShotAlienEndZ=0;
    let campingBinocularZoomOscillator:OscillatorNode|null=null;
    const campingBasementDepthAt=(z:number)=>campingBasementAnchor.z-z;
    const isCampingBasementInterior=(x:number,z:number)=>{
      const depth=campingBasementDepthAt(z),offset=Math.abs(x-campingBasementAnchor.x);
      if(depth<0||depth>55)return false;
      return depth<34?offset<=2.16:offset<=9.05;
    };
    const campingBasementFloorAt=(z:number)=>{
      const depth=clamp(campingBasementDepthAt(z),0,18);
      return campingBasementBaseGround-(depth/18)*4.35;
    };
    const campingPlayerWalkingHeight=(x:number,z:number)=>
      isCampingBasementInterior(x,z)?campingBasementFloorAt(z):campingWalkingHeight(x,z);
    const isNearCampingBasementPanel=()=>{
      const outside=Math.hypot(campingPlayerX-(campingBasementAnchor.x+2.48),campingPlayerZ-(campingBasementAnchor.z+0.62));
      const inside=Math.hypot(campingPlayerX-(campingBasementAnchor.x+1.55),campingPlayerZ-(campingBasementAnchor.z-1.28));
      return Math.min(outside,inside)<=3.25;
    };
    const campingAwakeningUfoPositionAt=(at:number):V3=>{
      const progress=clamp((at-campingAwakeningUfoStartedAt)/1600,0,1);
      return [
        campingAwakeningUfoStart[0]+campingAwakeningUfoTravel[0]*progress,
        campingAwakeningUfoStart[1]+campingAwakeningUfoTravel[1]*progress,
        campingAwakeningUfoStart[2]+campingAwakeningUfoTravel[2]*progress,
      ];
    };
    let campingPortalFloorY=0,campingMedicalBeepNextAt=0;
    let alienDimensionAmbienceStop:(()=>void)|null=null;
    let campingAlienSoundNextAt=0;
    let campingForestGreyCinematicStartedAt=0,campingForestGreyCinematicFinished=false,campingForestGreyStingerPlayed=false;
    let campingForestGreyStartYaw=0,campingForestGreyStartPitch=0;
    let campingForestGreyTree:{x:number;z:number;height:number}|null=null;
    let campingRestStartYaw=0,campingRestStartPitch=0,campingRestCameraYaw=0,campingRestTargetYaw=0,campingRestCaseOpened=false,campingRestPrepStartedAt=0;
    let campingPipePrepared=false,campingSmokingCount=0,campingSmokeStartedAt=0,campingSmokeVariation=0,campingRestFinished=false;
    let campingBubbleSoundPlayed=false,campingExhaleSoundPlayed=false,campingCoughSoundPlayed=false;
    let activeCampingPrompt: CampingPrompt = "none";
    const campingObstacles:CampingObstacle[]=[];
    const campingBirdDynamicObstacles:CampingObstacle[]=Array.from({length:4},()=>({x:0,z:0,radius:0}));
    const campingAlienObstacles:CampingObstacle[]=[];
    let npcImpactX=0,npcImpactZ=THREAT_Z;
    let impactEffectsPlayed=false;
    let nitroStartedAt = 0;
    let nitroCooldownUntil = 0;
    let nitroVisualFadeStartedAt = 0;
    let nitroBurstStartedAt = 0;
    let hudSmoothedSpeed = 0;
    const NITRO_DURATION_MS = 12000;
    const NITRO_VISUAL_FADE_MS = 420;
    const NITRO_COOLDOWN_MS = 5000;
    // El nitro pasa de x2 a x2.6: un 30% más de velocidad que el impulso anterior.
    const getNitroPulse = (now: number) => {
      const age = now - nitroStartedAt;
      if (nitroStartedAt <= 0 || age < 0 || age >= NITRO_DURATION_MS) return 0;
      return age < 260 ? smooth(0, 260, age) : 1;
    };
    const getNitroVisualPulse = (now: number) => {
      if (nitroStartedAt > 0) {
        const age = now - nitroStartedAt;
        if (age < 0 || age >= NITRO_DURATION_MS) return 0;
        return age < 260 ? smooth(0, 260, age) : 1;
      }
      if (nitroVisualFadeStartedAt > 0) {
        return 1 - smooth(0, NITRO_VISUAL_FADE_MS, now - nitroVisualFadeStartedAt);
      }
      return 0;
    };
    const canUseNitro = () =>
      (stageRef.current === "driving" && performance.now() - startedAt >= DURATION * 1000) ||
      stageRef.current === "climbing";
    const activateNitro = () => {
      const at = performance.now();
      if (!canUseNitro() || nitroStartedAt > 0 || at < nitroCooldownUntil) return;
      nitroStartedAt = at;
      setNitroHintDismissed(true);
      nitroCooldownUntil = 0;
      nitroVisualFadeStartedAt = 0;
      nitroBurstStartedAt = at;
    };
    nitroActivateRef.current = activateNitro;
    const requestVehicleExit = () => {
      if (stageRef.current !== "campingParked") return;
      const localCarX = campingPathCenter(-campingProgress);
      campingExitFromX = localCarX + 0.95;
      campingExitToX = localCarX + 2.35;
      campingPlayerX = campingExitFromX;
      campingPlayerZ = -campingProgress + 0.15;
      onFootYaw = 0;
      onFootPitch = 0;
      onFootRunBlend = 0;
      onFootStepPhase = 0;
      lastGrassStepIndex = 0;
      onFootMoving = false;
      onFootCameraLean = 0;
      campingExitStartedAt = performance.now();
      keys.clear();
      if (document.pointerLockElement) document.exitPointerLock();
      setStage("campingExit");
    };
    exitVehicleActionRef.current = requestVehicleExit;
    const skipPrologue = () => {
      const prologueStages = ["driving","climbing","signalEncounter","signalAim","escape"];
      if (!prologueStages.includes(stageRef.current)) return;

      // Ubicación equivalente al final del escape normal: conserva la misma carretera y la llegada al camping.
      const arrivalZ = THREAT_Z - 2.35 - 138;
      campingOriginX = roadCenter(arrivalZ);
      campingOriginZ = arrivalZ;
      campingGroundY = roadHeightAt(arrivalZ) - 0.18;
      campingProgress = 0;
      campingFadeStartedAt = performance.now();

      driveSpeed = 0;
      laneOffset = 0;
      steeringAngle = 0;
      steeringTarget = 0;
      keys.clear();
      resetMobileTouchControls();
      lookYawTarget = 0; lookYaw = 0; lookPitchTarget = 0; lookPitch = 0;
      npcImpactAt = 0;
      nitroStartedAt = 0; nitroVisualFadeStartedAt = 0; nitroCooldownUntil = 0; nitroBurstStartedAt = 0;
      setWantedStarsVisible(false);
      setRadioHintDismissed(true);
      setNitroHintDismissed(true);
      if (document.pointerLockElement) document.exitPointerLock();
      engineAudioRef.current?.stop();
      setStage("campingFade");
    };
    skipPrologueActionRef.current = skipPrologue;
    chapterThreeTestActionRef.current = () => {
      if(gameStartedRef.current || stageRef.current!=="driving")return;
      chapterThreeTestRequested=true;
      gameStartedRef.current=true;
      setNitroHintDismissed(false);
      setRadioHintDismissed(true);
      const audio=engineAudioRef.current;
      if(audio&&audio.context.state!=="running")void audio.context.resume();
      skipPrologue();
      setMenuVisible(false);
    };
    const trunkLocalPoint = () => ({
      x: campingPathCenter(-campingProgress),
      z: -campingProgress + 2.35,
    });
    const isPlayerNearTrunk = () => {
      const trunk = trunkLocalPoint();
      return Math.hypot(campingPlayerX - trunk.x, campingPlayerZ - trunk.z) <= 3.55;
    };
    const campingWoodLocalPoint = () => ({ x: 36.4, z: campingRiverCenter(32) + 22.8 });
    const campingFlashlightLocalPoint = () => ({ x: campingToolboxX - 0.12, z: campingToolboxZ });
    const campingMetalCaseLocalPoint = () => ({ x: campingToolboxX + 0.13, z: campingToolboxZ + 0.015 });
    const isPlayerNearTent = () => Math.hypot(campingPlayerX - campingTentX, campingPlayerZ - campingTentZ) <= 4.7;
    const isPlayerNearPlacedToolbox = () => Math.hypot(campingPlayerX - campingToolboxX, campingPlayerZ - campingToolboxZ) <= 3.35;
    const isPlayerNearChair = () => campingChairPlaced && Math.hypot(campingPlayerX-campingChairX,campingPlayerZ-campingChairZ)<=2.35;
    const isPlayerNearWood = () => {
      const wood = campingWoodLocalPoint();
      return Math.hypot(campingPlayerX - wood.x, campingPlayerZ - wood.z) <= 3.25;
    };
    openTrunkActionRef.current = () => {
      if (stageRef.current !== "campingOnFoot" || campingTrunkOpenedAt > 0 || !isPlayerNearTrunk()) return;
      campingTrunkOpenedAt = performance.now();
      engineAudioRef.current?.playTrunkSound();
      activeCampingPrompt = "none";
      setCampingPrompt("none");
    };
    takeTentActionRef.current = () => {
      if (stageRef.current !== "campingOnFoot" || campingTrunkOpenedAt <= 0 ||
        performance.now() - campingTrunkOpenedAt < 680 || campingTentTaken || !isPlayerNearTrunk()) return;
      campingTentTaken = true;
      campingTentCarried = true;
      playCampingTentPickupSound(engineAudioRef.current?.context,engineAudioRef.current?.master);
      revealCampingObjective("assembleTent");
      activeCampingPrompt = "none";
      setCampingPrompt("none");
    };
    assembleTentActionRef.current = () => {
      if (stageRef.current !== "campingOnFoot" || !campingTentCarried || campingTentPlaced) return;
      const spot = {
        x: campingPlayerX + Math.sin(onFootYaw) * 2.35,
        z: campingPlayerZ - Math.cos(onFootYaw) * 2.35,
      };
      if (!campingTentLocationIsValid(spot.x, spot.z, campingObstacles)) return;
      const toolboxSpot = campingToolboxSpotNearTent(spot.x, spot.z, campingObstacles);
      if (!toolboxSpot) return;
      campingTentX = spot.x;
      campingTentZ = spot.z;
      campingToolboxX = toolboxSpot.x;
      campingToolboxZ = toolboxSpot.z;
      campingTentAssemblyStartedAt = performance.now();
      campingSunsetStartedAt = campingTentAssemblyStartedAt;
      keys.clear();
      if (document.pointerLockElement) document.exitPointerLock();
      activeCampingPrompt = "none";
      setCampingPrompt("none");
      playCampingAssemblySound();
      setStage("campingAssembly");
    };
    takeToolboxActionRef.current = () => {
      if (stageRef.current !== "campingOnFoot" || !campingTentPlaced ||
        campingToolboxTaken || campingToolboxPlaced || campingTrunkOpenedAt <= 0 ||
        performance.now() - campingTrunkOpenedAt < 680 || !isPlayerNearTrunk()) return;
      campingToolboxTaken = true;
      completeCampingObjective("placeToolbox");
      activeCampingPrompt = "none";
      setCampingPrompt("none");
    };
    placeToolboxActionRef.current = () => {
      if (stageRef.current !== "campingOnFoot" || !campingToolboxTaken ||
        campingToolboxPlaced || !campingTentPlaced) return;
      if (Math.hypot(campingPlayerX - campingTentX, campingPlayerZ - campingTentZ) > 4.4) return;
      const toolboxSpot = campingToolboxSpotNearTent(campingTentX, campingTentZ, campingObstacles);
      if (!toolboxSpot) return;
      campingToolboxX = toolboxSpot.x;
      campingToolboxZ = toolboxSpot.z;
      campingToolboxPlaced = true;
      completeCampingObjective("collectWood");
      activeCampingPrompt = "none";
      setCampingPrompt("none");
    };
    collectWoodActionRef.current = () => {
      if (stageRef.current !== "campingOnFoot" || !campingToolboxPlaced || campingWoodTaken || !isPlayerNearWood()) return;
      campingWoodTaken=true; completeCampingObjective("none"); activeCampingPrompt="none"; setCampingPrompt("none");
    };
    lightCampfireActionRef.current = () => {
      if (stageRef.current !== "campingOnFoot" || !campingWoodTaken || campingCampfireLit ||
        campingCampfireIgnitionStartedAt>0 || !isPlayerNearTent()) return;
      const spot=campingCampfireSpotNearTent(campingTentX,campingTentZ,campingToolboxX,campingToolboxZ,campingObstacles);
      if(!spot)return;
      campingCampfireX=spot.x; campingCampfireZ=spot.z;
      campingCampfireIgnitionStartedAt=performance.now(); campingCampfireSoundPlayed=false;
      activeCampingPrompt="none"; setCampingPrompt("none");
      keys.clear(); if(document.pointerLockElement)document.exitPointerLock();
    };
    openToolboxActionRef.current = () => {
      if(stageRef.current!=="campingOnFoot"||!campingCampfireLit||!campingToolboxPlaced||
        campingToolboxOpened||!isPlayerNearPlacedToolbox())return;
      campingToolboxOpened=true; completeCampingObjective("none"); activeCampingPrompt="none"; setCampingPrompt("none");
    };
    takeFlashlightActionRef.current = () => {
      const flashlight=campingFlashlightLocalPoint(), metalCase=campingMetalCaseLocalPoint();
      const fd=Math.hypot(campingPlayerX-flashlight.x,campingPlayerZ-flashlight.z);
      const md=Math.hypot(campingPlayerX-metalCase.x,campingPlayerZ-metalCase.z);
      if(stageRef.current!=="campingOnFoot"||!campingToolboxOpened||campingFlashlightTaken||
        activeCampingPrompt!=="takeFlashlight"||fd>2.2||(!campingMetalCaseTaken&&fd>md+0.015))return;
      campingFlashlightTaken=true; activeCampingPrompt="none"; setCampingPrompt("none");
      if(campingMetalCaseTaken&&campingCampfireLit&&campingChairPlaced)revealCampingObjective("sitRest");
    };
    takeMetalCaseActionRef.current = () => {
      const flashlight=campingFlashlightLocalPoint(), metalCase=campingMetalCaseLocalPoint();
      const fd=Math.hypot(campingPlayerX-flashlight.x,campingPlayerZ-flashlight.z);
      const md=Math.hypot(campingPlayerX-metalCase.x,campingPlayerZ-metalCase.z);
      if(stageRef.current!=="campingOnFoot"||!campingToolboxOpened||campingMetalCaseTaken||
        activeCampingPrompt!=="takeMetalCase"||md>2.2||(!campingFlashlightTaken&&md>=fd))return;
      campingMetalCaseTaken=true; activeCampingPrompt="none"; setCampingPrompt("none");
      if(campingFlashlightTaken&&campingCampfireLit&&campingChairPlaced)revealCampingObjective("sitRest");
    };
    sitRestActionRef.current = () => {
      if(stageRef.current!=="campingOnFoot"||!campingCampfireLit||!campingChairPlaced||
        !campingToolboxOpened||!campingFlashlightTaken||!campingMetalCaseTaken||
        campingRestStartedAt>0||!isPlayerNearChair())return;
      const ground=campingWalkingHeight(campingPlayerX,campingPlayerZ);
      const startGroundY=campingGroundY+ground;
      campingRestStartEye=[
        campingOriginX+campingPlayerX,
        startGroundY+1.58-onFootCrouchBlend*0.46,
        campingOriginZ+campingPlayerZ,
      ];
      campingRestStartYaw=onFootYaw; campingRestStartPitch=onFootPitch;
      campingRestSeatEye=[
        campingOriginX+campingChairX,
        campingGroundY+campingGroundHeight(campingChairX,campingChairZ)+1.02,
        campingOriginZ+campingChairZ,
      ];
      campingRestCameraYaw=-campingChairYaw; campingRestTargetYaw=-campingChairYaw;
      campingRestStartedAt=performance.now();
      campingRestCaseOpened=false; campingRestPrepStartedAt=0; campingPipePrepared=false;
      campingSmokingCount=0; campingSmokeStartedAt=0; campingRestFinishedAt=0; campingRestFinished=false;
      campingBubbleSoundPlayed=false; campingExhaleSoundPlayed=false; campingCoughSoundPlayed=false;
      activeCampingPrompt="none"; setCampingPrompt("none"); completeCampingObjective("none");
      keys.clear(); onFootMoving=false; onFootCrouchBlend=0;
      if(document.pointerLockElement)document.exitPointerLock();
      setStage("campingResting");
    };
    openRestCaseActionRef.current = () => {
      if(stageRef.current!=="campingResting"||activeCampingPrompt!=="openRestCase"||
        !campingMetalCaseTaken||campingRestCaseOpened||campingRestStartedAt<=0)return;
      campingRestCaseOpened=true;
      campingRestPrepStartedAt=performance.now();
      activeCampingPrompt="none"; setCampingPrompt("none");
    };
    smokeActionRef.current = () => {
      if(stageRef.current!=="campingResting"||!campingPipePrepared||campingRestFinished||
        campingSmokeStartedAt>0||campingSmokingCount>=4||activeCampingPrompt!=="smoke")return;
      campingSmokeVariation=campingSmokingCount;
      campingSmokingCount++;
      campingSmokeStartedAt=performance.now();
      campingBubbleSoundPlayed=false; campingExhaleSoundPlayed=false; campingCoughSoundPlayed=false;
      activeCampingPrompt="none"; setCampingPrompt("none");
    };
    standUpActionRef.current = () => {
      if(stageRef.current!=="campingResting"||!campingRestFinished||campingSmokingCount!==4||campingMeteorSequenceStartedAt>0||activeCampingPrompt!=="standUp")return;
      campingMeteorSequenceStartedAt=performance.now(); campingMeteorEndingRef.current=false;
      activeCampingPrompt="none"; setCampingPrompt("none"); revealCampingObjective("none");
      keys.clear(); onFootMoving=false; onFootRunBlend=0; onFootCrouchBlend=0;
      if(document.pointerLockElement)document.exitPointerLock();
      if(!engineAudioRef.current)startEngineAudio(); engineAudioRef.current?.stop();
      const audio=engineAudioRef.current;
      if(audio){try{playCampingMeteorSequenceAudio(audio.context,audio.master);}catch(error){console.warn("No se pudo iniciar el audio de la cinemática",error);}}
      setStage("campingCinematic");
    };
    const toggleFlashlight = () => {
      if (stageRef.current !== "campingAfterMeteor" || campingForestAwakeningControlsLocked) return;
      const next = !flashlightEnabledRef.current;
      flashlightEnabledRef.current = next;
      flashlightActivationStartedAt=next?performance.now():0;
      setFlashlightEnabled(next);
      setFlashlightHintVisible(false);
      if (next && !flashlightObjectiveRevealedRef.current) {
        flashlightObjectiveRevealedRef.current = true;
        revealCampingObjective("exploreImpact");
      }
      const audio = engineAudioRef.current;
      playFlashlightSwitchClick(audio?.context, audio?.master);
    };
    flashlightToggleActionRef.current = toggleFlashlight;
    const playCampingBinocularZoomSound=(direction:number)=>{
      const audio=engineAudioRef.current;
      const context=audio?.context,destination=audio?.master;
      if(!context||!destination||context.state==="closed")return;
      if(context.state!=="running")void context.resume().catch(()=>{});
      const now=context.currentTime;
      if(campingBinocularZoomOscillator){
        try{campingBinocularZoomOscillator.stop(now+.004);}catch{}
        campingBinocularZoomOscillator=null;
      }
      try{
        const oscillator=context.createOscillator(),filter=context.createBiquadFilter(),gain=context.createGain();
        oscillator.type="triangle";
        oscillator.frequency.setValueAtTime(direction>0?920:690,now);
        oscillator.frequency.exponentialRampToValueAtTime(direction>0?540:420,now+.072);
        filter.type="bandpass";filter.frequency.setValueAtTime(direction>0?1350:980,now);filter.Q.value=1.15;
        gain.gain.setValueAtTime(.0001,now);
        gain.gain.linearRampToValueAtTime(.022,now+.009);
        gain.gain.exponentialRampToValueAtTime(.0001,now+.085);
        oscillator.connect(filter);filter.connect(gain);gain.connect(destination);
        campingBinocularZoomOscillator=oscillator;
        oscillator.onended=()=>{
          try{oscillator.disconnect();filter.disconnect();gain.disconnect();}catch{}
          if(campingBinocularZoomOscillator===oscillator)campingBinocularZoomOscillator=null;
        };
        oscillator.start(now);oscillator.stop(now+.09);
      }catch(error){console.warn("No se pudo reproducir el ajuste mecánico de los binoculares",error);}
    };
    const sniperRadioDialogueLines=[
      {start:520,end:2650,speaker:"FRANCOTIRADOR",text:"¿Estás bien?",kind:"sniper" as const},
      {start:3150,end:5650,speaker:"PROTAGONISTA",text:"Sí, gracias... ¿Quién eres?",kind:"player" as const},
      {start:6150,end:8500,speaker:"FRANCOTIRADOR",text:"Eso no importa, escuchame...",kind:"sniper" as const},
      {start:9000,end:13650,speaker:"FRANCOTIRADOR",text:"Al fondo del bosque, del lado izquierdo, está mi cabaña...",kind:"sniper" as const},
      {start:14150,end:18500,speaker:"FRANCOTIRADOR",text:"Escondete y refugiate ahí. No es seguro acá afuera.",kind:"sniper" as const},
    ];
    const playWalkieStatic=(duration=.16,level=.075,delay=0)=>{
      const audio=engineAudioRef.current,context=audio?.context,master=audio?.master;
      if(!context||!master)return;
      try{
        if(context.state!=="running")void context.resume().catch(()=>{});
        const at=context.currentTime+delay,frames=Math.max(1,Math.floor(context.sampleRate*duration));
        const buffer=context.createBuffer(1,frames,context.sampleRate),data=buffer.getChannelData(0);
        for(let index=0;index<frames;index++){
          const edge=Math.min(1,index/Math.max(1,frames*.12),(frames-index)/Math.max(1,frames*.16));
          data[index]=(Math.random()*2-1)*Math.max(0,edge)*(.72+Math.random()*.28);
        }
        const source=context.createBufferSource(),band=context.createBiquadFilter(),low=context.createBiquadFilter(),gain=context.createGain();
        source.buffer=buffer;band.type="bandpass";band.frequency.value=1850;band.Q.value=.72;
        low.type="lowpass";low.frequency.value=4100;low.Q.value=.45;
        gain.gain.setValueAtTime(.0001,at);gain.gain.linearRampToValueAtTime(level,at+Math.min(.025,duration*.2));
        gain.gain.exponentialRampToValueAtTime(.0001,at+duration);
        source.connect(band);band.connect(low);low.connect(gain);gain.connect(master);
        source.onended=()=>{try{source.disconnect();band.disconnect();low.disconnect();gain.disconnect();}catch{}};
        source.start(at);source.stop(at+duration);
      }catch(error){console.warn("No se pudo reproducir la estática de la radio",error);}
    };
    const playWalkieTone=(frequency:number,duration:number,level:number,delay=0,endFrequency=frequency)=>{
      const audio=engineAudioRef.current,context=audio?.context,master=audio?.master;
      if(!context||!master)return;
      try{
        if(context.state!=="running")void context.resume().catch(()=>{});
        const at=context.currentTime+delay,oscillator=context.createOscillator(),band=context.createBiquadFilter(),gain=context.createGain();
        oscillator.type="square";oscillator.frequency.setValueAtTime(frequency,at);
        oscillator.frequency.exponentialRampToValueAtTime(Math.max(35,endFrequency),at+duration);
        band.type="bandpass";band.frequency.value=frequency*1.18;band.Q.value=1.35;
        gain.gain.setValueAtTime(.0001,at);gain.gain.linearRampToValueAtTime(level,at+.009);
        gain.gain.exponentialRampToValueAtTime(.0001,at+duration);
        oscillator.connect(band);band.connect(gain);gain.connect(master);
        oscillator.onended=()=>{try{oscillator.disconnect();band.disconnect();gain.disconnect();}catch{}};
        oscillator.start(at);oscillator.stop(at+duration);
      }catch(error){console.warn("No se pudo reproducir el tono de la radio",error);}
    };
    const playWalkieIncomingCall=()=>{
      playWalkieTone(880,.105,.052,0);
      playWalkieTone(660,.13,.052,.16);
      playWalkieStatic(.15,.045,.29);
    };
    const playWalkieActivation=()=>{
      playWalkieTone(520,.075,.04,0,430);
      playWalkieStatic(.37,.095,.08);
    };
    const playWalkieDisconnect=()=>{
      playWalkieTone(610,.19,.045,0,270);
      playWalkieStatic(.17,.06,.08);
    };
    const speakSniperRadioLine=(lineIndex:number)=>{
      if(typeof window==="undefined"||typeof SpeechSynthesisUtterance==="undefined"||!("speechSynthesis" in window))return;
      const line=sniperRadioDialogueLines[lineIndex];if(!line)return;
      try{
        const synth=window.speechSynthesis;
        synth.cancel();
        const utterance=new SpeechSynthesisUtterance(line.text);
        utterance.lang="es-AR";utterance.rate=line.kind==="sniper"?1.08:1.02;
        utterance.pitch=line.kind==="sniper"?.82:1.08;utterance.volume=.82;
        const voices=synth.getVoices();
        const spanishVoice=voices.find(voice=>voice.lang.toLowerCase().startsWith("es-ar"))??voices.find(voice=>voice.lang.toLowerCase().startsWith("es"));
        if(spanishVoice)utterance.voice=spanishVoice;
        synth.speak(utterance);
      }catch(error){console.warn("La voz del navegador no está disponible; se conservan los subtítulos de radio",error);}
    };
    takeBinocularsActionRef.current = () => {
      if(stageRef.current!=="campingAfterMeteor"||!campingForestAwakeningSceneReady||
        campingForestAwakeningControlsLocked||campingAwakeningDiscoveryObservedAt<=0||
        campingAwakeningBinocularsTaken||activeCampingPrompt!=="takeBinoculars")return;
      campingAwakeningBinocularsTaken=true;
      campingAwakeningBinocularsTakenAt=performance.now();
      campingAwakeningBinocularsEquipped=false;campingAwakeningBinocularsEquipBlend=0;
      campingAwakeningBinocularsZoom=2;campingAwakeningBinocularsZoomTarget=2;
      campingAwakeningSkyObservationMs=0;
      activeCampingPrompt="none";setCampingPrompt("none");
    };
    takeRadioActionRef.current=()=>{
      if(stageRef.current!=="campingAfterMeteor"||!campingForestAwakeningSceneReady||campingForestAwakeningControlsLocked||campingAwakeningDiscoveryObservedAt<=0||campingAwakeningRadioTaken||activeCampingPrompt!=="takeRadio")return;
      campingAwakeningRadioTaken=true;campingAwakeningRadioTakenRef.current=true;
      activeCampingPrompt="none";setCampingPrompt("none");
    };
    // La cinemática entrega el vehículo ya rodando; no necesita que el jugador lo arranque desde cero.
    let driveSpeed = 4.15;
    let laneOffset = 2.15;
    let steeringAngle = 0;
    let steeringTarget = 0;
    let lookYaw = 0;
    let lookPitch = 0;
    let crashStartedAt = 0;
    let crashExplosionMesh: Mesh | null = null;
    const keys = keysRef.current;
  const startCampingForestGreyEncounter=(now:number)=>{
    if(campingForestGreyCinematicStartedAt>0||campingForestGreyCinematicFinished||!campingForestGreyTree)return;
    campingForestGreyCinematicStartedAt=now;
    campingForestGreyCinematicFinished=false;
    campingForestGreyStingerPlayed=false;
    campingForestGreyStartYaw=onFootYaw;
    campingForestGreyStartPitch=onFootPitch;
    keys.clear();
    resetMobileTouchControls();
    onFootMoving=false;onFootRunBlend=0;onFootCrouchBlend=0;onFootCameraLean=0;
    activeCampingPrompt="none";setCampingPrompt("none");
    revealCampingObjective("none");
    setFlashlightHintVisible(false);
    setInteractionStage("campingCinematic");
    canvas.style.cursor="none";
    engineAudioRef.current?.setCampingAmbienceDucked(true);
    const footsteps=forestFootstepsAudioRef.current;
    if(footsteps){footsteps.pause();try{footsteps.currentTime=0;}catch{}}
    campingFootstepsPlaying=false;campingFootstepsStopAt=0;campingFootstepsNextAt=0;
    const appearanceAudio=forestGreyAppearanceAudioRef.current;
    if(appearanceAudio){
      appearanceAudio.loop=false;
      appearanceAudio.pause();
      try{appearanceAudio.currentTime=0;}catch{}
      void appearanceAudio.play().catch(error=>{
        console.warn("No se pudo reproducir el MP3 original de aparición del Grey",error);
      });
    }else{
      console.warn("No está disponible el MP3 original de aparición del Grey");
    }
  };
    keys.clear();
    stageRef.current = "driving";
    setInteractionStage("driving");
    const resumeGame = () => {
      if (!pausedRef.current) return;
      const pauseDuration = Math.max(0, performance.now() - pauseStartedAt);
      const shiftTimer = (value: number) => value > 0 ? value + pauseDuration : value;
      startedAt = shiftTimer(startedAt);
      signalEncounterStartedAt = shiftTimer(signalEncounterStartedAt);
      signalAimStartedAt = shiftTimer(signalAimStartedAt);
      escapeStartedAt = shiftTimer(escapeStartedAt);
      npcImpactAt = shiftTimer(npcImpactAt);
      campingFadeStartedAt = shiftTimer(campingFadeStartedAt);
      campingSceneStartedAt = shiftTimer(campingSceneStartedAt);
      campingExitStartedAt = shiftTimer(campingExitStartedAt);
      campingTrunkOpenedAt = shiftTimer(campingTrunkOpenedAt);
      campingTentAssemblyStartedAt = shiftTimer(campingTentAssemblyStartedAt);
      campingCampfireIgnitionStartedAt = shiftTimer(campingCampfireIgnitionStartedAt);
      campingRestStartedAt = shiftTimer(campingRestStartedAt);
      campingRestPrepStartedAt = shiftTimer(campingRestPrepStartedAt);
      campingMeteorSequenceStartedAt = shiftTimer(campingMeteorSequenceStartedAt);
      campingAfterMeteorStartedAt = shiftTimer(campingAfterMeteorStartedAt);
      campingPortalTransitionStartedAt = shiftTimer(campingPortalTransitionStartedAt);
      campingForestGreyCinematicStartedAt = shiftTimer(campingForestGreyCinematicStartedAt);
      campingMedicalBeepNextAt = shiftTimer(campingMedicalBeepNextAt);
      campingAlienSoundNextAt = shiftTimer(campingAlienSoundNextAt);
      surgeryDimensionEnteredAt=shiftTimer(surgeryDimensionEnteredAt);
      surgeryJumpscareTurnStartedAt=shiftTimer(surgeryJumpscareTurnStartedAt);
      surgeryJumpscareAttackStartedAt=shiftTimer(surgeryJumpscareAttackStartedAt);
      surgeryJumpscareRecoveryStartedAt=shiftTimer(surgeryJumpscareRecoveryStartedAt);
      campingSmokeStartedAt = shiftTimer(campingSmokeStartedAt);
      campingSunsetStartedAt = shiftTimer(campingSunsetStartedAt);
      campingRestFinishedAt = shiftTimer(campingRestFinishedAt);
      nitroStartedAt = shiftTimer(nitroStartedAt);
      nitroCooldownUntil = shiftTimer(nitroCooldownUntil);
      nitroVisualFadeStartedAt = shiftTimer(nitroVisualFadeStartedAt);
      nitroBurstStartedAt = shiftTimer(nitroBurstStartedAt);
      crashStartedAt = shiftTimer(crashStartedAt);
      previousFrame = performance.now();
      pauseStartedAt = 0;
      pausedRef.current = false;
      keys.clear();
      resetMobileTouchControls();
      setPauseVisible(false);
      const audioContext = engineAudioRef.current?.context;
      if (audioContext && audioContext.state !== "running" && audioContext.state !== "closed") void audioContext.resume();
      engineAudioRef.current?.resumeRadio();
    };
    pauseResumeActionRef.current = resumeGame;
    const pauseGame = () => {
      if (pausedRef.current || stageRef.current === "crashed" || stageRef.current === "finished" || stageRef.current === "campingCinematic" || campingForestAwakeningControlsLocked || (campingForestGreyCinematicStartedAt>0&&!campingForestGreyCinematicFinished)) return;
      pausedRef.current = true;
      pauseStartedAt = performance.now();
      keys.clear();
      resetMobileTouchControls();
      setPausePanel("main");
      setPauseVisible(true);
      for(const element of cabinResearchPhotoElementsRef.current){
        if(element){element.style.visibility="hidden";element.style.opacity="0";}
      }
      for(const element of cabinResearchPhraseElementsRef.current){
        if(element){element.style.visibility="hidden";element.style.opacity="0";}
      }
      if(cabinResearchPhotoHintRef.current){
        cabinResearchPhotoHintRef.current.style.visibility="hidden";
        cabinResearchPhotoHintRef.current.style.opacity="0";
      }
      if(cabinNoteHintRef.current){
        cabinNoteHintRef.current.style.visibility="hidden";
        cabinNoteHintRef.current.style.opacity="0";
      }
      if(campingCabinDoorHintRef.current){
        campingCabinDoorHintRef.current.style.visibility="hidden";
        campingCabinDoorHintRef.current.style.opacity="0";
      }
      if (document.pointerLockElement) document.exitPointerLock();
      engineAudioRef.current?.pauseRadio();
      const audioContext = engineAudioRef.current?.context;
      if (audioContext?.state === "running") void audioContext.suspend();
    };
    const closeCampingBasementPanel=()=>{
      if(!campingBasementPanelActive)return;
      campingBasementPanelActive=false;setBasementPanelOpen(false);keys.clear();resetMobileTouchControls();
      const restorePointerLock=campingBasementPanelPointerLockWasActive;
      campingBasementPanelPointerLockWasActive=false;
      if(restorePointerLock){
        const requestLock=(canvas as HTMLCanvasElement&{requestPointerLock?:()=>void|Promise<void>}).requestPointerLock;
        if(requestLock){
          try{
            const result=requestLock.call(canvas);
            if(result&&typeof(result as Promise<void>).catch==="function")void(result as Promise<void>).catch(()=>{pointerLockFallback=true;});
          }catch{pointerLockFallback=true;}
        }else pointerLockFallback=true;
      }
    };
    const openCampingBasementPanel=()=>{
      if(stageRef.current!=="campingAfterMeteor"||sniperRadioConversationFinishedAt<=0||
        campingPortalDimensionActive||pausedRef.current||!isNearCampingBasementPanel()||campingBasementPanelActive)return;
      campingBasementPanelPointerLockWasActive=document.pointerLockElement===canvas;
      if(campingBasementPanelPointerLockWasActive)document.exitPointerLock();
      campingBasementPanelActive=true;campingBasementPanelCodeBuffer="";
      setBasementPanelCode("");setBasementPanelMessage(campingBasementUnlocked
        ?"ACCESO AUTORIZADO · COMPUERTA LISTA":"INTRODUZCA EL CÓDIGO DE SEGURIDAD");
      setBasementPanelOpen(true);keys.clear();resetMobileTouchControls();
    };
    const addCampingBasementDigit=(digit:string)=>{
      if(!campingBasementPanelActive||!/^[0-9]$/.test(digit)||campingBasementPanelCodeBuffer.length>=4)return;
      campingBasementPanelCodeBuffer+=digit;setBasementPanelCode(campingBasementPanelCodeBuffer);
      setBasementPanelMessage("CÓDIGO ENTRANTE");
    };
    const clearCampingBasementCode=()=>{
      if(!campingBasementPanelActive)return;
      campingBasementPanelCodeBuffer="";setBasementPanelCode("");setBasementPanelMessage("INTRODUZCA EL CÓDIGO DE SEGURIDAD");
    };
    const toggleCampingBasementDoor=()=>{
      if(!campingBasementUnlocked)return;
      campingBasementDoorOpen=!campingBasementDoorOpen;setBasementDoorIsOpen(campingBasementDoorOpen);
      setBasementPanelMessage(campingBasementDoorOpen?"COMPUERTA ABRIENDO":"COMPUERTA CERRANDO");
    };
    const confirmCampingBasementCode=()=>{
      if(!campingBasementPanelActive)return;
      if(campingBasementUnlocked){toggleCampingBasementDoor();return;}
      if(campingBasementPanelCodeBuffer==="33"){
        campingBasementUnlocked=true;campingBasementDoorOpen=true;
        setBasementIsUnlocked(true);setBasementDoorIsOpen(true);
        setBasementPanelMessage("ACCESO CONCEDIDO · PUERTA DESBLOQUEADA");
      }else{
        campingBasementPanelCodeBuffer="";setBasementPanelCode("");
        setBasementPanelMessage("ACCESO DENEGADO · CÓDIGO INCORRECTO");
      }
    };
    basementDigitActionRef.current=addCampingBasementDigit;
    basementClearActionRef.current=clearCampingBasementCode;
    basementConfirmActionRef.current=confirmCampingBasementCode;
    basementToggleDoorActionRef.current=toggleCampingBasementDoor;
    basementPanelCloseActionRef.current=closeCampingBasementPanel;
    const closeCabinNote = () => {
      if(!cabinNoteInspectRef.current)return;
      cabinNoteInspectRef.current=false;
      setCabinNoteOpen(false);
      const restorePointerLock=cabinNotePointerLockWasActiveRef.current;
      cabinNotePointerLockWasActiveRef.current=false;
      if(restorePointerLock){
        const requestLock=(canvas as HTMLCanvasElement&{requestPointerLock?:()=>void|Promise<void>}).requestPointerLock;
        if(requestLock){
          try{
            const result=requestLock.call(canvas);
            if(result&&typeof(result as Promise<void>).catch==="function"){
              void(result as Promise<void>).catch(()=>{pointerLockFallback=true;});
            }
          }catch{pointerLockFallback=true;}
        }else pointerLockFallback=true;
      }
    };
    const openCabinNote = () => {
      if(stageRef.current!=="campingAfterMeteor"||!activeCabinNote||cabinNoteInspectRef.current)return;
      cabinNotePointerLockWasActiveRef.current=document.pointerLockElement===canvas;
      if(cabinNotePointerLockWasActiveRef.current)document.exitPointerLock();
      cabinNoteInspectRef.current=true;
      setCabinNoteOpen(true);
      keys.clear();
      resetMobileTouchControls();
      if(cabinNoteHintRef.current){
        cabinNoteHintRef.current.style.visibility="hidden";
        cabinNoteHintRef.current.style.opacity="0";
      }
    };
    cabinNoteCloseActionRef.current=closeCabinNote;
    const onKeyDown = (event: KeyboardEvent) => {
      if (!gameStartedRef.current) return;
      const key = event.key.toLowerCase();
      if(campingBasementPanelActive){
        event.preventDefault();event.stopPropagation();
        if(/^[0-9]$/.test(key)&&!event.repeat)addCampingBasementDigit(key);
        else if(key==="backspace")clearCampingBasementCode();
        else if(key==="enter"&&!event.repeat)confirmCampingBasementCode();
        else if((key==="escape"||key==="e")&&!event.repeat)closeCampingBasementPanel();
        return;
      }
      if(cabinNoteInspectRef.current){
        event.preventDefault();event.stopPropagation();
        if((key==="e"||key==="escape")&&!event.repeat)closeCabinNote();
        return;
      }
      if(cabinPhotoInspectRef.current!==null){
        event.preventDefault();event.stopPropagation();
        if((key==="e"||key==="escape")&&!event.repeat){
          const photoWasOpened=cabinPhotoInspectRef.current!==null;
          const playerInsideCabin=stageRef.current==="campingAfterMeteor"&&
            Math.abs(campingPlayerX-CAMPING_CABIN_ANCHOR.x)<3.28&&
            Math.abs(campingPlayerZ-CAMPING_CABIN_ANCHOR.z)<3.28;
          if(photoWasOpened&&playerInsideCabin&&!cabinPhotoEverInspected&&cabinPowerCutStartedAt<=0&&
            !cabinAbductionCinematicFinished){
            cabinPhotoEverInspected=true;cabinPowerCutStartedAt=performance.now();cabinBulbSoundPlayed=false;
          }
          cabinPhotoInspectRef.current=null;
          setCabinPhotoInspectIndex(null);
          setCabinPhotoPan({x:0,y:0});
          activeCabinResearchPhoto=-1;
          if(cabinResearchPhotoHintRef.current){
            cabinResearchPhotoHintRef.current.style.visibility="hidden";
            cabinResearchPhotoHintRef.current.style.opacity="0";
          }
          const restorePointerLock=cabinPhotoPointerLockWasActiveRef.current;
          cabinPhotoPointerLockWasActiveRef.current=false;
          if(restorePointerLock){
            const requestLock=(canvas as HTMLCanvasElement&{requestPointerLock?:()=>void|Promise<void>}).requestPointerLock;
            if(requestLock){
              try{
                const result=requestLock.call(canvas);
                if(result&&typeof(result as Promise<void>).catch==="function"){
                  void(result as Promise<void>).catch(()=>{pointerLockFallback=true;});
                }
              }catch{pointerLockFallback=true;}
            }else pointerLockFallback=true;
          }
        }
        return;
      }
      if(cabinAbductionCinematicStartedAt>0&&!cabinAbductionCinematicFinished){
        event.preventDefault();event.stopPropagation();return;
      }
      if(cabinExitedAfterPowerCutAt>0&&!cabinAbductionCinematicFinished){
        event.preventDefault();event.stopPropagation();return;
      }
      if(campingAwakeningUfoStartedAt>0&&!campingAwakeningUfoFinished){event.preventDefault();return;}
      if(!pausedRef.current&&stageRef.current==="campingAfterMeteor"&&campingAwakeningBinocularsTaken&&alienShotSequenceStartedAt<=0&&key==="t"&&!event.repeat){
        event.preventDefault();
        toggleMobileBinoculars();
        return;
      }
      if (key === "escape" && !event.repeat) {
        event.preventDefault();
        if(stageRef.current==="campingCinematic" || (campingForestGreyCinematicStartedAt>0&&!campingForestGreyCinematicFinished))return;
        if (pausedRef.current) resumeGame();
        else pauseGame();
        return;
      }
      if (pausedRef.current) return;
      if(stageRef.current==="campingAfterMeteor"&&key==="q"&&!event.repeat&&
        sniperRadioIncomingPromptStartedAt>0&&sniperRadioConversationStartedAt<=0&&sniperRadioConversationFinishedAt<=0&&
        campingAwakeningRadioTakenRef.current){
        event.preventDefault();event.stopPropagation();
        startMobileRadioConversation();
        return;
      }
      if(sniperRadioConversationStartedAt>0&&sniperRadioConversationFinishedAt<=0){event.preventDefault();return;}
      if(alienShotStandUpStartedAt>0){event.preventDefault();return;}
      if(campingForestAwakeningControlsLocked){event.preventDefault();return;}
      if(stageRef.current==="campingCinematic" || (campingForestGreyCinematicStartedAt>0&&!campingForestGreyCinematicFinished)){event.preventDefault();return;}
      if(surgeryJumpscareActive){event.preventDefault();return;}
      if(stageRef.current==="campingAfterMeteor"&&campingPortalTransitionStartedAt>0){event.preventDefault();return;}
      if (key === "f" && !event.repeat && stageRef.current === "campingAfterMeteor" && !campingPortalDimensionActive) {
        event.preventDefault(); flashlightToggleActionRef.current?.(); return;
      }
      if (key === "t" && !event.repeat && ["driving", "climbing", "signalEncounter", "signalAim", "escape"].includes(stageRef.current)) {
        event.preventDefault();
        setRadioHintDismissed(true);
        engineAudioRef.current?.nextRadio();
        return;
      }
      if(keys.has("control")&&["w","a","s","d","r","e"].includes(key))event.preventDefault();
      if (key === "e" && !event.repeat) {
        if(stageRef.current==="campingAfterMeteor"&&activeCabinNote){
          event.preventDefault();event.stopPropagation();
          openCabinNote();
          return;
        }
        if(stageRef.current==="campingAfterMeteor"&&sniperRadioConversationFinishedAt>0&&
          !campingPortalDimensionActive&&isNearCampingBasementPanel()){
          event.preventDefault();event.stopPropagation();openCampingBasementPanel();return;
        }
        if(stageRef.current==="campingAfterMeteor"&&sniperRadioConversationFinishedAt>0&&
          !campingPortalDimensionActive&&activeCabinResearchPhoto>=0){
          event.preventDefault();event.stopPropagation();
          cabinPhotoPointerLockWasActiveRef.current=document.pointerLockElement===canvas;
          if(cabinPhotoPointerLockWasActiveRef.current)document.exitPointerLock();
          cabinPhotoInspectRef.current=activeCabinResearchPhoto;
          setCabinPhotoInspectIndex(activeCabinResearchPhoto);
          setCabinPhotoPan({x:0,y:0});
          keys.clear();
          resetMobileTouchControls();
          if(cabinResearchPhotoHintRef.current){
            cabinResearchPhotoHintRef.current.style.visibility="hidden";
            cabinResearchPhotoHintRef.current.style.opacity="0";
          }
          return;
        }
        if(stageRef.current==="campingAfterMeteor"&&sniperRadioConversationFinishedAt>0&&!campingPortalDimensionActive){
          const insideCabin=Math.abs(campingPlayerX-CAMPING_CABIN_ANCHOR.x)<3.28&&
            Math.abs(campingPlayerZ-CAMPING_CABIN_ANCHOR.z)<3.28;
          const doorTargetZ=CAMPING_CABIN_FRONT_Z+(insideCabin?-0.72:0.82);
          const doorDistance=Math.hypot(campingPlayerX-CAMPING_CABIN_ANCHOR.x,campingPlayerZ-doorTargetZ);
          if(doorDistance<=2.35&&Math.abs(campingPlayerX-CAMPING_CABIN_ANCHOR.x)<=1.65){
            event.preventDefault();event.stopPropagation();
            // Desde afuera E abre la puerta para entrar; desde adentro alterna abrir/cerrar.
            campingCabinDoorOpen=insideCabin?!campingCabinDoorOpen:true;
            return;
          }
        }
        if (stageRef.current === "campingParked") {
          event.preventDefault();
          requestVehicleExit();
          return;
        }
        if (stageRef.current === "campingOnFoot" && activeCampingPrompt !== "none") {
          event.preventDefault();
          switch (activeCampingPrompt) {
            case "openTrunk": openTrunkActionRef.current?.(); break;
            case "takeTent": takeTentActionRef.current?.(); break;
            case "assembleTent": assembleTentActionRef.current?.(); break;
            case "takeToolbox": takeToolboxActionRef.current?.(); break;
            case "placeToolbox": placeToolboxActionRef.current?.(); break;
            case "collectWood": collectWoodActionRef.current?.(); break;
            case "lightCampfire": lightCampfireActionRef.current?.(); break;
            case "openToolbox": openToolboxActionRef.current?.(); break;
            case "takeFlashlight": takeFlashlightActionRef.current?.(); break;
            case "takeMetalCase": takeMetalCaseActionRef.current?.(); break;
            case "sitRest": sitRestActionRef.current?.(); break;
          }
          return;
        }
        if(stageRef.current==="campingAfterMeteor"&&(activeCampingPrompt==="takeBinoculars"||activeCampingPrompt==="takeRadio")){
          event.preventDefault();
          if(activeCampingPrompt==="takeBinoculars")takeBinocularsActionRef.current?.();
          else takeRadioActionRef.current?.();
          return;
        }
        if(stageRef.current==="campingResting"&&activeCampingPrompt!=="none"){
          event.preventDefault();
          if(activeCampingPrompt==="openRestCase")openRestCaseActionRef.current?.();
          else if(activeCampingPrompt==="smoke")smokeActionRef.current?.();
          else if(activeCampingPrompt==="standUp")standUpActionRef.current?.();
          return;
        }
      }
      if(key==="control"&&(stageRef.current==="campingOnFoot"||stageRef.current==="campingAfterMeteor")){event.preventDefault();keys.add("control");return;}
      if (key === "r" && !event.repeat) {
        if (stageRef.current === "campingOnFoot" || stageRef.current === "campingAfterMeteor") {
          keys.add("r"); return;
        }
        activateNitro();
        return;
      }
      if (["w", "a", "s", "d", "arrowleft", "arrowright", "arrowup", "arrowdown", "q"].includes(key)) {
        if (stageRef.current === "campingOnFoot" && campingCampfireIgnitionStartedAt > 0) return;
        if (stageRef.current === "campingResting") return;
        if (key.startsWith("arrow")) event.preventDefault();
        if(!event.repeat&&["w","a","s","d"].includes(key)&&(stageRef.current==="campingOnFoot"||stageRef.current==="campingAfterMeteor"))unlockOnFootAudio();
        keys.add(key);
      }
      if (key === "w" && (stageRef.current === "driving" || stageRef.current === "climbing") &&
        (stageRef.current === "climbing" || performance.now() - startedAt >= DURATION * 1000)) startEngineAudio();
    };
    const onKeyUp = (event: KeyboardEvent) => { if (!pausedRef.current) keys.delete(event.key.toLowerCase()); };
    const onBlur = () => {
      keys.clear();
      resetMobileTouchControls();
      engineAudioRef.current?.pauseRadio();
    };
    let pausedForVisibility = false;
    const onVisibilityChange = () => {
      if (document.hidden) {
        onBlur();
        if (gameStartedRef.current && !pausedRef.current && !["finished","crashed"].includes(stageRef.current)) {
          pausedRef.current = true;
          pauseStartedAt = performance.now();
          pausedForVisibility = true;
        }
        window.cancelAnimationFrame(frame);
        return;
      }
      if (pausedForVisibility) {
        pausedForVisibility = false;
        resumeGame();
      }
      previousFrame = performance.now();
      if (active) frame = window.requestAnimationFrame(animate);
    };
    const onFocus = () => {
      if (!pausedRef.current && !["campingFade", "campingArrival", "campingParked", "campingExit", "campingOnFoot", "campingAssembly", "campingResting", "campingCinematic", "campingAfterMeteor", "finished", "crashed"].includes(stageRef.current)) {
        engineAudioRef.current?.resumeRadio();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    window.addEventListener("pagehide", onBlur);
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("focus", onFocus);

    let dragging = false;
    let pointerX = 0;
    let pointerY = 0;
    let pointerLocked = false;
    let pointerLockFallback = false;
    let lookYawTarget = 0;
    let lookPitchTarget = 0;
    const onPointerLockChange = () => {
      pointerLocked = document.pointerLockElement === canvas;
      if (pointerLocked) dragging = false;
      canvas.style.cursor = pointerLocked ? "none" : "crosshair";
    };
    const onPointerLockError = () => { pointerLockFallback = true; };
    const onPointerDown = (event: PointerEvent) => {
      if((cabinExitedAfterPowerCutAt>0&&!cabinAbductionCinematicFinished)||
        (cabinAbductionCinematicStartedAt>0&&!cabinAbductionCinematicFinished)){event.preventDefault();return;}
      if(campingForestAwakeningControlsLocked){event.preventDefault();return;}
      if(stageRef.current==="campingAfterMeteor"&&campingPortalTransitionStartedAt>0){event.preventDefault();return;}
      if(campingForestGreyCinematicStartedAt>0&&!campingForestGreyCinematicFinished){event.preventDefault();return;}
      dragging = true;
      pointerX = event.clientX;
      pointerY = event.clientY;
      if (event.pointerType === "mouse") {
        if ((stageRef.current === "driving" && performance.now() - startedAt >= DURATION * 1000) || stageRef.current === "climbing" || stageRef.current === "escape" || stageRef.current === "campingArrival" || stageRef.current === "campingParked" || stageRef.current === "campingExit" || stageRef.current === "campingOnFoot" || stageRef.current === "campingAfterMeteor") {
          if(stageRef.current==="driving" || stageRef.current==="climbing" || stageRef.current==="escape" || stageRef.current==="campingArrival") startEngineAudio();
          const requestLock = (canvas as HTMLCanvasElement & { requestPointerLock?: () => void | Promise<void> }).requestPointerLock;
          if (requestLock) {
            try {
              const result = requestLock.call(canvas);
              if (result && typeof (result as Promise<void>).catch === "function") {
                void (result as Promise<void>).catch(() => { pointerLockFallback = true; });
              }
            } catch {
              pointerLockFallback = true;
            }
          } else {
            pointerLockFallback = true;
          }
        }
      } else {
        try { canvas.setPointerCapture(event.pointerId); } catch { /* Captura táctil opcional */ }
      }
    };
    const onPointerMove = (event: PointerEvent) => {
      if((cabinExitedAfterPowerCutAt>0&&!cabinAbductionCinematicFinished)||
        (cabinAbductionCinematicStartedAt>0&&!cabinAbductionCinematicFinished))return;
      if(cabinPhotoInspectRef.current!==null||cabinNoteInspectRef.current)return;
      if(campingAwakeningUfoStartedAt>0&&!campingAwakeningUfoFinished)return;
      if(campingForestAwakeningControlsLocked)return;
      if(stageRef.current==="campingAfterMeteor"&&campingPortalTransitionStartedAt>0)return;
      if(surgeryJumpscareActive)return;
      let dx = 0, dy = 0;
      if (document.pointerLockElement === canvas && event.pointerType === "mouse") {
        dx = event.movementX;
        dy = event.movementY;
      } else if (dragging && (event.pointerType !== "mouse" || pointerLockFallback)) {
        dx = event.clientX - pointerX;
        dy = event.clientY - pointerY;
        pointerX = event.clientX;
        pointerY = event.clientY;
      } else {
        return;
      }
      if(campingForestGreyCinematicStartedAt>0&&!campingForestGreyCinematicFinished)return;
      if(stageRef.current==="campingExit" || stageRef.current==="campingOnFoot" || stageRef.current==="campingAssembly" || stageRef.current==="campingAfterMeteor"){
        onFootYaw += dx * mouseSensitivityRef.current;
        onFootPitch = clamp(onFootPitch - dy * 0.0021, -0.38, 1.08);
      }else{
        lookYawTarget += dx * mouseSensitivityRef.current;
        lookPitchTarget = clamp(lookPitchTarget - dy * 0.0021, -0.48, 0.48);
      }
    };
    const closeMobileCabinPhoto = () => {
      if (cabinPhotoInspectRef.current === null) return;
      const playerInsideCabin = stageRef.current === "campingAfterMeteor" &&
        Math.abs(campingPlayerX - CAMPING_CABIN_ANCHOR.x) < 3.28 &&
        Math.abs(campingPlayerZ - CAMPING_CABIN_ANCHOR.z) < 3.28;
      if (!cabinPhotoEverInspected && playerInsideCabin && cabinPowerCutStartedAt <= 0 &&
        !cabinAbductionCinematicFinished) {
        cabinPhotoEverInspected = true;
        cabinPowerCutStartedAt = performance.now();
        cabinBulbSoundPlayed = false;
      }
      cabinPhotoInspectRef.current = null;
      setCabinPhotoInspectIndex(null);
      setCabinPhotoPan({ x: 0, y: 0 });
      activeCabinResearchPhoto = -1;
      if (cabinResearchPhotoHintRef.current) {
        cabinResearchPhotoHintRef.current.style.visibility = "hidden";
        cabinResearchPhotoHintRef.current.style.opacity = "0";
      }
      const restorePointerLock = cabinPhotoPointerLockWasActiveRef.current;
      cabinPhotoPointerLockWasActiveRef.current = false;
      if (restorePointerLock) {
        const requestLock = (canvas as HTMLCanvasElement & { requestPointerLock?: () => void | Promise<void> }).requestPointerLock;
        if (requestLock) {
          try {
            const result = requestLock.call(canvas);
            if (result && typeof (result as Promise<void>).catch === "function") {
              void (result as Promise<void>).catch(() => { pointerLockFallback = true; });
            }
          } catch { pointerLockFallback = true; }
        } else pointerLockFallback = true;
      }
    };
    const openMobileCabinPhoto = () => {
      if (stageRef.current !== "campingAfterMeteor" || activeCabinResearchPhoto < 0 ||
        sniperRadioConversationFinishedAt <= 0 || campingPortalDimensionActive ||
        cabinPhotoInspectRef.current !== null) return;
      cabinPhotoPointerLockWasActiveRef.current = document.pointerLockElement === canvas;
      if (cabinPhotoPointerLockWasActiveRef.current) document.exitPointerLock();
      cabinPhotoInspectRef.current = activeCabinResearchPhoto;
      setCabinPhotoInspectIndex(activeCabinResearchPhoto);
      setCabinPhotoPan({ x: 0, y: 0 });
      keys.clear();
      resetMobileTouchControls();
      if (cabinResearchPhotoHintRef.current) {
        cabinResearchPhotoHintRef.current.style.visibility = "hidden";
        cabinResearchPhotoHintRef.current.style.opacity = "0";
      }
    };
    const performMobileInteraction = () => {
      if (!gameStartedRef.current || pausedRef.current) return;
      if(cabinNoteInspectRef.current){closeCabinNote();return;}
      if(activeCabinNote){openCabinNote();return;}
      if (cabinPhotoInspectRef.current !== null) {
        closeMobileCabinPhoto();
        return;
      }
      if (stageRef.current === "campingAfterMeteor" && sniperRadioConversationFinishedAt > 0 &&
        !campingPortalDimensionActive) {
        if(isNearCampingBasementPanel()){openCampingBasementPanel();return;}
        if (activeCabinResearchPhoto >= 0) {
          openMobileCabinPhoto();
          return;
        }
        const insideCabin = Math.abs(campingPlayerX - CAMPING_CABIN_ANCHOR.x) < 3.28 &&
          Math.abs(campingPlayerZ - CAMPING_CABIN_ANCHOR.z) < 3.28;
        const doorTargetZ = CAMPING_CABIN_FRONT_Z + (insideCabin ? -0.72 : 0.82);
        const doorDistance = Math.hypot(campingPlayerX - CAMPING_CABIN_ANCHOR.x, campingPlayerZ - doorTargetZ);
        if (doorDistance <= 2.35 && Math.abs(campingPlayerX - CAMPING_CABIN_ANCHOR.x) <= 1.65) {
          campingCabinDoorOpen = insideCabin ? !campingCabinDoorOpen : true;
          return;
        }
      }
      if (stageRef.current === "campingOnFoot" && activeCampingPrompt !== "none") {
        switch (activeCampingPrompt) {
          case "openTrunk": openTrunkActionRef.current?.(); break;
          case "takeTent": takeTentActionRef.current?.(); break;
          case "assembleTent": assembleTentActionRef.current?.(); break;
          case "takeToolbox": takeToolboxActionRef.current?.(); break;
          case "placeToolbox": placeToolboxActionRef.current?.(); break;
          case "collectWood": collectWoodActionRef.current?.(); break;
          case "lightCampfire": lightCampfireActionRef.current?.(); break;
          case "openToolbox": openToolboxActionRef.current?.(); break;
          case "takeFlashlight": takeFlashlightActionRef.current?.(); break;
          case "takeMetalCase": takeMetalCaseActionRef.current?.(); break;
          case "sitRest": sitRestActionRef.current?.(); break;
        }
        return;
      }
      if (stageRef.current === "campingAfterMeteor" &&
        (activeCampingPrompt === "takeBinoculars" || activeCampingPrompt === "takeRadio")) {
        if (activeCampingPrompt === "takeBinoculars") takeBinocularsActionRef.current?.();
        else takeRadioActionRef.current?.();
      } else if (stageRef.current === "campingResting" && activeCampingPrompt !== "none") {
        if (activeCampingPrompt === "openRestCase") openRestCaseActionRef.current?.();
        else if (activeCampingPrompt === "smoke") smokeActionRef.current?.();
        else if (activeCampingPrompt === "standUp") standUpActionRef.current?.();
      }
    };
    const toggleMobileBinoculars = () => {
      if (pausedRef.current || stageRef.current !== "campingAfterMeteor" ||
        !campingAwakeningBinocularsTaken || alienShotSequenceStartedAt > 0 ||
        campingForestAwakeningControlsLocked ||
        (campingAwakeningUfoStartedAt > 0 && !campingAwakeningUfoFinished)) return;
      campingAwakeningBinocularsEquipped = !campingAwakeningBinocularsEquipped;
      campingAwakeningSkyObservationMs = 0;
    };
    const changeMobileBinocularZoom = (direction: number) => {
      if (pausedRef.current || stageRef.current !== "campingAfterMeteor" ||
        alienShotSequenceStartedAt > 0 || !campingAwakeningBinocularsTaken ||
        !campingAwakeningBinocularsEquipped ||
        (campingAwakeningUfoStartedAt > 0 && !campingAwakeningUfoFinished)) return;
      const step = direction > 0 ? 1 : -1;
      const nextZoom = clamp(campingAwakeningBinocularsZoomTarget + step, 2, 10);
      if (nextZoom === campingAwakeningBinocularsZoomTarget) return;
      campingAwakeningBinocularsZoomTarget = nextZoom;
      playCampingBinocularZoomSound(step);
    };
    const startMobileRadioConversation = () => {
      if (pausedRef.current || stageRef.current !== "campingAfterMeteor" ||
        sniperRadioIncomingPromptStartedAt <= 0 || sniperRadioConversationStartedAt > 0 ||
        sniperRadioConversationFinishedAt > 0 || !campingAwakeningRadioTakenRef.current) return;
      sniperRadioConversationStartedAt = performance.now();
      sniperRadioDialogueLineIndex = -1;
      keys.clear();
      playWalkieActivation();
    };
    mobileInteractActionRef.current = performMobileInteraction;
    mobilePhotoCloseActionRef.current = closeMobileCabinPhoto;
    cabinNoteCloseActionRef.current = closeCabinNote;
    mobileBinocularToggleActionRef.current = toggleMobileBinoculars;
    mobileBinocularZoomActionRef.current = changeMobileBinocularZoom;
    mobileRadioActionRef.current = startMobileRadioConversation;

    const onPointerUp = () => { dragging = false; };
    const onWheel = (event:WheelEvent) => {
      if(pausedRef.current||stageRef.current!=="campingAfterMeteor"||alienShotSequenceStartedAt>0||!campingAwakeningBinocularsTaken||
        !campingAwakeningBinocularsEquipped||
        (campingAwakeningUfoStartedAt>0&&!campingAwakeningUfoFinished))return;
      event.preventDefault();
      changeMobileBinocularZoom(event.deltaY<0?1:-1);
    };
    const onWebGLContextLost = (event:Event) => {
      event.preventDefault();
      active = false;
      window.cancelAnimationFrame(frame);
      engineAudioRef.current?.pauseRadio();
      setGraphicsContextLost(true);
    };
    canvas.addEventListener("webglcontextlost",onWebGLContextLost,false);
    canvas.style.touchAction = "none";
    canvas.style.cursor = "crosshair";
    document.addEventListener("pointerlockchange", onPointerLockChange);
    document.addEventListener("pointerlockerror", onPointerLockError);
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerUp);
    window.addEventListener("wheel",onWheel,{passive:false});
    let worldMesh: Mesh | null = null;
    let destinationSignMesh: Mesh | null = null;
    let skyMesh: Mesh | null = null;
    let carMesh: Mesh | null = null;
    let cockpitMesh: Mesh | null = null;
    let steeringAssemblyMesh: Mesh | null = null;
    let windshieldMesh: Mesh | null = null;
    let windshieldCracksMesh: Mesh | null = null;
    let windLeafMeshes: Mesh[] = [];
    let campingApproachMesh: Mesh | null = null;
    let campingCabinTrailMesh: Mesh | null = null;
    let campingCabinMesh: Mesh | null = null;
    let campingCabinDoorMesh: Mesh | null = null;
    let campingBasementEntranceMesh:Mesh|null=null,campingBasementKeypadMesh:Mesh|null=null;
    let campingBasementDoorLeftMesh:Mesh|null=null,campingBasementDoorRightMesh:Mesh|null=null;
    let campingBasementInteriorMesh:Mesh|null=null;
    let campingTreeCanopyMesh: Mesh | null = null;
    let campingWildflowersMesh: Mesh | null = null;
    let campingTreeShadowMesh: Mesh | null = null;
    let campingRiverGlintsMesh: Mesh | null = null;
    let campingRiverWavesMesh: Mesh | null = null;
    let campingBirdBodyMesh: Mesh | null = null;
    let campingBirdBranchMesh: Mesh | null = null;
    let campingBirdLeftWingMesh: Mesh | null = null;
    let campingBirdRightWingMesh: Mesh | null = null;
    let campingBirdLegMesh: Mesh | null = null;
    let campingFishMesh: Mesh | null = null;
    let campingFishRippleMesh: Mesh | null = null;
    let campingFishSplashMesh: Mesh | null = null;
    let campingBirds: CampingBird[] = [];
    let campingFishJump: CampingFishJump | null = null;
    let campingFishNextAt = 0;
    let campingFishSplashAt = 0;
    let campingFishSplashX = 0;
    let campingFishSplashZ = 0;
    let campingNightBirdNextAt=0;
    let campingSkyMesh: Mesh | null = null;
    let campingStarsMesh: Mesh | null = null;
    let campingCloudsMesh: Mesh | null = null;
    let campingNebulaMesh: Mesh | null = null;
    let campingMilkyWayDomeMesh: Mesh | null = null;
    let campingSaturnMesh: Mesh | null = null;
    let campingSaturnOrbitsMesh: Mesh | null = null;
    let campingSaturnMoonMeshes: Mesh[] = [];
    const campingTreeShadowData: Array<{x:number;z:number;height:number}> = [];
    let lastCampingShadowProgress = -1;
    let campingSunMesh: Mesh | null = null;
    let campingSunGlowMesh: Mesh | null = null;
    let campingMoonMesh: Mesh | null = null;
    let campingMoonGlowMesh: Mesh | null = null;
    let campingTrunkWellMesh: Mesh | null = null;
    let campingTrunkLidMesh: Mesh | null = null;
    let campingFoldedTentMesh: Mesh | null = null;
    let campingToolboxMesh: Mesh | null = null;
    let campingToolboxOpenMesh: Mesh | null = null;
    let campingFlashlightMesh: Mesh | null = null;
    let flashlightHandMesh: Mesh | null = null;
    let flashlightBeamMesh: Mesh | null = null;
    let campingMetalCaseMesh: Mesh | null = null;
    let campingMetalCaseLidMesh: Mesh | null = null;
    let campingChairMesh: Mesh | null = null;
    let campingRestHandsMesh: Mesh | null = null;
    let campingRestCaseContentsMesh: Mesh | null = null;
    let campingRestPinchHandMesh: Mesh | null = null;
    let campingRestHerbMesh: Mesh | null = null;
    let campingRestBongMesh: Mesh | null = null;
    let campingRestBongContentsMesh: Mesh | null = null;
    let campingRestBongHighlightsMesh: Mesh | null = null;
    let campingRestBongEmberMesh: Mesh | null = null;
    let campingRestLighterMesh: Mesh | null = null;
    let campingWoodPileMesh: Mesh | null = null;
    let campingFirewoodMesh: Mesh | null = null;
    let campingFireFlameMesh: Mesh | null = null;
    let campingFireEmberMesh: Mesh | null = null;
    let campingFireSmokeMesh: Mesh | null = null;
    let campingMeteoriteMesh: Mesh | null = null;
    let campingMeteorTrailMesh: Mesh | null = null;
    let campingMeteorSmokeMesh: Mesh | null = null;
    let campingMeteorScorchedTreesMesh: Mesh | null = null;
    let campingMeteorAshGroundMesh: Mesh | null = null;
    let campingAlienShipMesh: Mesh | null = null;
    let campingCowMesh: Mesh | null = null;
    let campingCowWormMesh: Mesh | null = null;
    let campingAlienShipGlowMesh: Mesh | null = null;
    let campingAlienShipSparksMesh: Mesh | null = null;
    let campingAlienShipDebrisMesh: Mesh | null = null;
    let campingAlienVaporMesh: Mesh | null = null;
    let campingAbductionUfoMesh:Mesh|null=null,campingAbductionBeamMesh:Mesh|null=null,campingAbductionGroundRingMesh:Mesh|null=null;
    let campingAbductionSpeedTrailMesh:Mesh|null=null;
    let campingGreyAlienMesh: Mesh | null = null;
    let campingPortalRingMesh:Mesh|null=null;
    let campingPortalApertureMesh:Mesh|null=null,campingPortalGlowMesh:Mesh|null=null;
    let campingForestDeadExplorerMesh:Mesh|null=null,campingForestBinocularsMesh:Mesh|null=null,campingForestRadioMesh:Mesh|null=null;
    let campingFirstPersonBinocularsMesh:Mesh|null=null,campingTriangularUfoMesh:Mesh|null=null,campingTriangularUfoLightsMesh:Mesh|null=null;
    let campingAwakeningBloodTrailMesh:Mesh|null=null;
    let alienDimensionFloorMesh:Mesh|null=null,alienSurgeryTableMesh:Mesh|null=null,alienSurgeryPatientMesh:Mesh|null=null;
    let alienSurgeryGreyMesh:Mesh|null=null,alienSurgeryArmsMesh:Mesh|null=null,alienSurgeryToolMesh:Mesh|null=null,alienSurgeryFieldMesh:Mesh|null=null;
    let surgeryJumpscareRig:{alienBody:Mesh;alienHead:Mesh;alienLimb:Mesh;alienHand:Mesh;alienFoot:Mesh}|null=null;
    let campingAshFlakeMesh: Mesh | null = null;
    let campingMeteorShockwaveMesh: Mesh | null = null;
    let campingPlacedTentMesh: Mesh | null = null;
    let windLeaves: Array<{meshIndex:number;phase:number;side:number;speed:number;size:number;lift:number;flutter:number}> = [];
    let campingWindLeaves: Array<{meshIndex:number;phase:number;speed:number;size:number;lift:number;flutter:number}> = [];
    let pathActors: Array<{mesh:Mesh;baseZ:number;speed:number;lateral:number;reverse:boolean}> = [];
    let trafficActors: Array<{mesh:Mesh;baseZ:number;speed:number}> = [];
    let footballActors: Array<{mesh:Mesh;baseX:number;baseZ:number;phase:number;speed:number;radiusX:number;radiusZ:number}> = [];
    let footballBallMesh: Mesh | null = null;
    let armedThreatBodyMesh: Mesh | null = null;
    let armedThreatArmsMesh: Mesh | null = null;
    let threatAngryBrowsMesh: Mesh | null = null;
    let signalRedMesh: Mesh | null = null;
    let bloodMesh: Mesh | null = null;
    let program: WebGLProgram | null = null;
    let motionBlurPipeline: MotionBlurPipeline | null = null;
    let motionBlurLagEye: V3 | null = null;
    let motionBlurLagTarget: V3 | null = null;
    let motionBlurLagUp: V3 | null = null;
    let motionBlurLagFov = 0;

    try {
      const vertex = makeShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
      const fragment = makeShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
      program = gl.createProgram();
      if (!program) throw new Error("No se pudo iniciar el renderizador 3D");
      gl.attachShader(program, vertex);
      gl.attachShader(program, fragment);
      gl.linkProgram(program);
      gl.deleteShader(vertex);
      gl.deleteShader(fragment);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(program) || "No se pudo enlazar el renderizador 3D");
      }
      motionBlurPipeline = mobileRenderTarget ? null : createMotionBlurPipeline(gl);
      setMotionBlurAvailable(!mobileRenderTarget && motionBlurPipeline !== null);

      worldMesh = createMesh(gl, buildWorld());
      destinationSignMesh = createMesh(gl, buildDestinationSign());
      skyMesh = createMesh(gl, buildSkyDressing());
      carMesh = createMesh(gl, buildCarExterior());
      campingTrunkWellMesh = createMesh(gl, buildCarTrunkWell());
      campingTrunkLidMesh = createMesh(gl, buildCarTrunkLid());
      campingFoldedTentMesh = createMesh(gl, buildCampingFoldedTent());
      campingToolboxMesh = createMesh(gl, buildCampingToolbox());
      campingToolboxOpenMesh = createMesh(gl, buildCampingToolboxOpen());
      campingFlashlightMesh = createMesh(gl, buildCampingFlashlight());
      campingMetalCaseMesh = createMesh(gl, buildCampingMetalCase());
      campingMetalCaseLidMesh = createMesh(gl, buildCampingMetalCaseLid());
      campingChairMesh = createMesh(gl, buildCampingChair());
      campingRestHandsMesh = createMesh(gl, buildCampingRestHands());
       flashlightHandMesh = createMesh(gl, buildFirstPersonFlashlight());
       flashlightBeamMesh = createMesh(gl, buildFlashlightVolumetricBeam());
      campingRestCaseContentsMesh = createMesh(gl, buildCampingCaseContents());
      campingRestPinchHandMesh = createMesh(gl, buildCampingPinchHand());
      campingRestHerbMesh = createMesh(gl, buildCampingHerbPinch());
      campingRestBongMesh = createMesh(gl, buildCampingBong());
      campingRestBongContentsMesh = createMesh(gl, buildCampingBongContents());
      campingRestBongHighlightsMesh = createMesh(gl, buildCampingBongHighlights());
      campingRestBongEmberMesh = createMesh(gl, buildCampingBongEmber());
      campingRestLighterMesh = createMesh(gl, buildCampingLighter());
      campingWoodPileMesh = createMesh(gl, buildCampingWoodPile());
      campingFirewoodMesh = createMesh(gl, buildCampingFirewood());
      campingFireFlameMesh = createMesh(gl, buildCampingFireFlames());
      campingFireEmberMesh = createMesh(gl, buildCampingFireEmber());
      campingFireSmokeMesh = createMesh(gl, buildCampingFireSmoke());
      campingMeteoriteMesh = createMesh(gl, buildCampingMeteorite());
      campingMeteorTrailMesh = createMesh(gl, buildCampingMeteorTrail());
      campingMeteorSmokeMesh = createMesh(gl, buildCampingMeteorSmoke());
      campingAshFlakeMesh = createMesh(gl, buildCampingAshFlake());
      campingMeteorShockwaveMesh = createMesh(gl, buildCampingMeteorShockwave());
      campingPlacedTentMesh = createMesh(gl, buildCampingTent());
      cockpitMesh = createMesh(gl, buildCockpit());
      steeringAssemblyMesh = createMesh(gl, buildSteeringAssembly());
      windshieldMesh = createMesh(gl, buildWindshield());
      windshieldCracksMesh = createMesh(gl, buildWindshieldCracks());
      const leafPalettes: Array<[string,string,string]> = [
        ["#c16f49","#e4a15c","#79503d"],
        ["#d39a50","#f0bd70","#82603d"],
        ["#a85e48","#d88a5d","#68483b"],
      ];
      windLeafMeshes = leafPalettes.map(([base,highlight,vein]) =>
        createMesh(gl,buildWindLeaf(hex(base),hex(highlight),hex(vein))),
      );
      const leafRandom = randomSource(7319);
      windLeaves = Array.from({length:12},(_,index)=>({
        meshIndex:index%windLeafMeshes.length,
        phase:leafRandom()*42,
        side:index%2===0?1:-1,
        speed:.72+leafRandom()*.58,
        size:.58+leafRandom()*.62,
        lift:.55+leafRandom()*1.1,
        flutter:leafRandom()*Math.PI*2,
      }));
      // Siete hojas reutilizan los mismos modelos de la carretera; no se crean objetos durante el juego.
      const campingLeafRandom = randomSource(19407);
      campingWindLeaves = Array.from({length:10},(_,index)=>({
        meshIndex:index%windLeafMeshes.length,
        phase:campingLeafRandom()*18,
        speed:0.58+campingLeafRandom()*0.48,
        size:1.08+campingLeafRandom()*0.52,
        lift:0.85+campingLeafRandom()*1.2,
        flutter:campingLeafRandom()*Math.PI*2,
      }));
      try{
        campingBirdBodyMesh=createMesh(gl,buildCampingBirdBody());
        campingBirdBranchMesh=createMesh(gl,buildCampingBirdBranch());
        campingBirdLeftWingMesh=createMesh(gl,buildCampingBirdWing(1));
        campingBirdRightWingMesh=createMesh(gl,buildCampingBirdWing(-1));
        campingBirdLegMesh=createMesh(gl,buildCampingBirdLeg());
        campingFishMesh=createMesh(gl,buildCampingFish());
        campingFishRippleMesh=createMesh(gl,buildCampingFishRipple());
        campingFishSplashMesh=createMesh(gl,buildCampingFishSplash());
      }catch(wildlifeMeshError){
        console.warn("No se pudieron preparar las mallas de fauna; se conserva el camping",wildlifeMeshError);
        campingBirdBodyMesh=null;campingBirdBranchMesh=null;campingBirdLeftWingMesh=null;campingBirdRightWingMesh=null;campingBirdLegMesh=null;
        campingFishMesh=null;campingFishRippleMesh=null;campingFishSplashMesh=null;
      }
      const people=[
        // Bicicletas: circulación pausada, más lenta que la gente a pie.
        {kind:"bike" as const,baseZ:-112,speed:.28,lateral:-.34,reverse:false,color:"#bb653f"},
        {kind:"bike" as const,baseZ:-181,speed:-.32,lateral:.34,reverse:true,color:"#6d8297"},
        {kind:"bike" as const,baseZ:-237,speed:.24,lateral:-.18,reverse:false,color:"#668a70"},
        // Caminantes y corredores en más tramos de la bicisenda.
        {kind:"walk" as const,baseZ:-91,speed:.62,lateral:.2,reverse:false,color:"#9271a4"},
        {kind:"walk" as const,baseZ:-136,speed:-.58,lateral:-.3,reverse:true,color:"#4e8491"},
        {kind:"walk" as const,baseZ:-169,speed:.55,lateral:.28,reverse:false,color:"#c17e55"},
        {kind:"walk" as const,baseZ:-214,speed:-.64,lateral:-.22,reverse:true,color:"#788f9d"},
        {kind:"walk" as const,baseZ:-247,speed:.57,lateral:.22,reverse:false,color:"#b8a16b"},
        {kind:"run" as const,baseZ:-155,speed:.88,lateral:-.18,reverse:false,color:"#d1a34f"},
        {kind:"run" as const,baseZ:-224,speed:-.82,lateral:.16,reverse:true,color:"#a85e54"},
      ];
      pathActors=people.map(p=>({mesh:createMesh(gl,p.kind==="bike"?buildPathCyclist(p.color):buildPathPedestrian(p.kind,p.color,"#c99576")),baseZ:p.baseZ,speed:p.speed,lateral:p.lateral,reverse:p.reverse}));
      const traffic=[
        {baseZ:-165,speed:6,body:"#b85d45",cabin:"#596e75",style:"sedan" as const},
        {baseZ:-232,speed:5.6,body:"#d5d1bf",cabin:"#526b78",style:"hatchback" as const},
        {baseZ:-292,speed:6.5,body:"#4d7181",cabin:"#374c5a",style:"suv" as const},
        {baseZ:-122,speed:5.4,body:"#b8a36f",cabin:"#42565e",style:"sedan" as const},
        {baseZ:-74,speed:6.2,body:"#d7d2c3",cabin:"#586d78",style:"suv" as const},
        {baseZ:-196,speed:5.9,body:"#647f68",cabin:"#354d58",style:"hatchback" as const},
        {baseZ:-264,speed:6.4,body:"#b68c58",cabin:"#425b68",style:"sedan" as const},
        {baseZ:-318,speed:5.8,body:"#a8afb0",cabin:"#394f5a",style:"hatchback" as const},
      ];
      trafficActors=traffic.map(c=>({mesh:createMesh(gl,buildOncomingCar(c.body,c.cabin,c.style)),baseZ:c.baseZ,speed:c.speed}));
      const players=[
        {x:-121,z:-179,phase:.2,speed:.72,rx:2.4,rz:3.2,team:0},
        {x:-112,z:-174,phase:1.3,speed:.83,rx:2.8,rz:3.7,team:1},
        {x:-96,z:-178,phase:2.1,speed:.68,rx:2.3,rz:3.4,team:0},
        {x:-119,z:-153,phase:3.0,speed:.77,rx:2.8,rz:3.1,team:1},
        {x:-105,z:-157,phase:4.1,speed:.91,rx:3.0,rz:3.6,team:0},
        {x:-91,z:-164,phase:5.0,speed:.73,rx:2.6,rz:3.4,team:1},
      ];
      footballActors=players.map((p,i)=>({
        mesh:createMesh(gl,buildFootballPlayer(p.team===0?"#b94e3f":"#e4dfce",p.team===0?"#263a58":"#4b3431",i)),
        baseX:p.x+FIELD_X_OFFSET,baseZ:p.z+FIELD_Z_OFFSET,phase:p.phase,speed:p.speed,radiusX:p.rx,radiusZ:p.rz,
      }));
      footballBallMesh=createMesh(gl,buildFootballBall());
      armedThreatBodyMesh=createMesh(gl,buildArmedThreatBody());
      armedThreatArmsMesh=createMesh(gl,buildArmedThreatArms());
      threatAngryBrowsMesh=createMesh(gl,buildThreatAngryBrows());
      signalRedMesh=createMesh(gl,buildSignalLens());
      bloodMesh=createMesh(gl,buildStylizedBlood());
      crashExplosionMesh=createMesh(gl,buildCrashExplosion());
    } catch (error) {
      console.error("No se pudo iniciar la escena low poly de PATAGONIA UNKNOWN", error);
      if (program) gl.deleteProgram(program);
      setFallback(true);
      return;
    }

    gl.useProgram(program);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.CULL_FACE);
    gl.clearColor(0, 0, 0, 0);

    const fogLocation = gl.getUniformLocation(program, "uFogColor");
    const fogFarLocation = gl.getUniformLocation(program, "uFogFar");
    gl.uniform3fv(fogLocation, new Float32Array([0.57, 0.36, 0.32]));
    gl.uniform1f(fogFarLocation, 238.0);
    const resolutionLocation = gl.getUniformLocation(program, "uResolution");
    const timeLocation = gl.getUniformLocation(program, "uTime");
    const headlightLocation = gl.getUniformLocation(program, "uHeadlightPosition");
    const cameraPositionLocation = gl.getUniformLocation(program, "uCameraPosition");
    const campfirePositionLocation = gl.getUniformLocation(program, "uCampfirePosition");
    const campfireStrengthLocation = gl.getUniformLocation(program, "uCampfireStrength");
    const cabinLightPositionLocation = gl.getUniformLocation(program, "uCabinLightPosition");
    const cabinLightStrengthLocation = gl.getUniformLocation(program, "uCabinLightStrength");
    const cabinBlueLightPositionLocation=gl.getUniformLocation(program,"uCabinBlueLightPosition");
    const cabinBlueLightStrengthLocation=gl.getUniformLocation(program,"uCabinBlueLightStrength");
    const abductionLightPositionLocation=gl.getUniformLocation(program,"uAbductionLightPosition");
    const abductionLightStrengthLocation=gl.getUniformLocation(program,"uAbductionLightStrength");
    const meteorLightPositionLocation = gl.getUniformLocation(program, "uMeteorLightPosition");
    const meteorLightStrengthLocation = gl.getUniformLocation(program, "uMeteorLightStrength");
    const flashlightPositionLocation = gl.getUniformLocation(program, "uFlashlightPosition");
    const flashlightDirectionLocation = gl.getUniformLocation(program, "uFlashlightDirection");
    const flashlightStrengthLocation = gl.getUniformLocation(program, "uFlashlightStrength");
    const campingWindLocation = gl.getUniformLocation(program, "uCampingWind");
    const campingWindTimeLocation = gl.getUniformLocation(program, "uCampingWindTime");
    const campingWindDirectionLocation = gl.getUniformLocation(program, "uCampingWindDirection");
    const abductionGustLocation = gl.getUniformLocation(program, "uAbductionGust");
    const abductionWindOriginLocation = gl.getUniformLocation(program, "uAbductionWindOrigin");
    const alienDiscMaterialLocation=gl.getUniformLocation(program,"uAlienDiscMaterial");
    gl.useProgram(program);
    gl.uniform1f(alienDiscMaterialLocation,0);

    setFallback(false);

    const animate = (now: number) => {
      if (!active || !program || !worldMesh || !carMesh || !cockpitMesh || !steeringAssemblyMesh || !windshieldMesh) return;
      if (pausedRef.current) {
        previousFrame = now;
        frame = window.requestAnimationFrame(animate);
        return;
      }
      if (!started) {
        if (!gameStartedRef.current) {
          frame = window.requestAnimationFrame(animate);
          return;
        }
        startedAt = now;
        previousFrame = now;
        started = true;
      }
      const elapsed = Math.max(0, (now - startedAt) / 1000);
      const frameDurationMs = previousFrame > 0 ? Math.max(0,now-previousFrame) : 16.67;
      const dt = clamp(frameDurationMs / 1000, 0, 0.05);
      previousFrame = now;
      campingAwakeningBinocularsZoom=mix(
        campingAwakeningBinocularsZoom,campingAwakeningBinocularsZoomTarget,1-Math.exp(-dt*8.5),
      );
      const binocularEquipTarget=campingAwakeningBinocularsEquipped?1:0;
      campingAwakeningBinocularsEquipBlend=mix(
        campingAwakeningBinocularsEquipBlend,binocularEquipTarget,1-Math.exp(-dt*10.5),
      );
      campingBirdClock = campingBirdClock > 0 ? campingBirdClock + dt * 1000 : now;
      if (mobileRenderTarget && gameStartedRef.current) {
        mobileFrameSampleTotal += Math.min(frameDurationMs,100);
        mobileFrameSampleCount += 1;
        if (now >= nextMobileQualityCheckAt && mobileFrameSampleCount >= 24) {
          const averageFrameMs = mobileFrameSampleTotal / mobileFrameSampleCount;
          if (averageFrameMs > 23.5 && mobileResolutionScale > 0.70) {
            mobileResolutionScale = Math.max(0.70,mobileResolutionScale-0.08);
            lastMobileQualityChangeAt = now;
          } else if (averageFrameMs < 17.2 && mobileResolutionScale < 1 && now-lastMobileQualityChangeAt > 6500) {
            mobileResolutionScale = Math.min(1,mobileResolutionScale+0.04);
            lastMobileQualityChangeAt = now;
          }
          mobileFrameSampleTotal = 0;
          mobileFrameSampleCount = 0;
          nextMobileQualityCheckAt = now + 2600;
        }
      }
      if (nitroStartedAt > 0 && now - nitroStartedAt >= NITRO_DURATION_MS) {
        nitroVisualFadeStartedAt = nitroStartedAt + NITRO_DURATION_MS;
        nitroCooldownUntil = nitroVisualFadeStartedAt + NITRO_COOLDOWN_MS;
        nitroStartedAt = 0;
      }
      const nitroStage = (stageRef.current === "driving" && elapsed >= DURATION) || stageRef.current === "climbing";
      let nitroPulse = nitroStage ? getNitroPulse(now) : 0;
      let nitroVisualPulse = nitroStage ? getNitroVisualPulse(now) : 0;
      // La curva de activación original (260 ms) se conserva; solo aumenta el pico de velocidad x2.6.
      let nitroMultiplier = 1 + nitroPulse * 1.6;
      const roadZForPhysics = elapsed < DURATION ? -elapsed * 4.1 : -DURATION * 4.1 - travelled;
      const vehicleControlsEnabled = ["driving", "climbing", "escape"].includes(stageRef.current);
      if (vehicleControlsEnabled) {
        const steeringInput = clamp((keys.has("d") ? 1 : 0) - (keys.has("a") ? 1 : 0) + mobileDriveStickRef.current.x,-1,1);
        steeringTarget = steeringInput * 0.13;
        steeringAngle = mix(steeringAngle, steeringTarget, 1 - Math.exp(-dt * 7.5));
      } else {
        // A/D pertenecen exclusivamente al personaje cuando ya no está conduciendo.
        steeringTarget = 0;
        steeringAngle = 0;
      }

      if (elapsed >= DURATION && stageRef.current === "driving") {
        const braking = keys.has("s") || mobileDriveBrakeRef.current;
        const throttle = (keys.has("w") || mobileDriveThrottleRef.current) && !braking;
        const downhillAssist = clamp((roadHeightAt(roadZForPhysics + 3) - roadHeightAt(roadZForPhysics - 3)) * 0.12, 0, 0.5);
        if (throttle) {
          driveSpeed = Math.min(5.4, driveSpeed + dt * ((2.55 + downhillAssist) * 1.69));
        } else if (braking) {
          driveSpeed = Math.max(0, driveSpeed - dt * 8.2);
        } else {
          // Crucero automático: mantiene marcha y recupera suavemente velocidad al soltar el freno.
          driveSpeed = Math.min(5.1, driveSpeed + dt * 1.25);
        }
        const actualDriveSpeed = driveSpeed * nitroMultiplier;
        driveElapsed += dt * clamp(actualDriveSpeed / 5.1, 0, 1);
        const steeringInput = clamp((keys.has("d") ? 1 : 0) - (keys.has("a") ? 1 : 0) + mobileDriveStickRef.current.x,-1,1);
        laneOffset = clamp(laneOffset + steeringInput * dt * 2.15, -2.35, 2.35);
        if (keys.has("arrowleft") || keys.has("q")) lookYawTarget -= dt * 1.15;
        if (keys.has("arrowright")) lookYawTarget += dt * 1.15;
        if (keys.has("arrowup")) lookPitchTarget = clamp(lookPitchTarget + dt * 0.7, -0.48, 0.48);
        if (keys.has("arrowdown")) lookPitchTarget = clamp(lookPitchTarget - dt * 0.7, -0.48, 0.48);
        lookYaw = mix(lookYaw, lookYawTarget, 1 - Math.exp(-dt * 18));
        lookPitch = mix(lookPitch, lookPitchTarget, 1 - Math.exp(-dt * 18));
        travelled += actualDriveSpeed * dt;
        if (driveElapsed >= 20) {
          // La YPF queda como paisaje: el auto pasa de largo y sigue hacia la subida.
          climbElapsed = 0;
          setStage("climbing");
        }
      }
      if(stageRef.current==="climbing"){
        const braking=keys.has("s")||mobileDriveBrakeRef.current;
        const throttle=(keys.has("w")||mobileDriveThrottleRef.current)&&!braking;
        const uphillPenalty=clamp((roadHeightAt(roadZForPhysics-3)-roadHeightAt(roadZForPhysics+3))*.09,0,.6);
        const distanceToStop=(-DURATION*4.1-travelled)-SIGNAL_STOP_Z;
        const approachSpeed = driveSpeed * nitroMultiplier;
        const brakingDistance=(approachSpeed*approachSpeed)/(2*2.7)+1.0;
        const automaticBrake=distanceToStop<=brakingDistance;
        if(automaticBrake)driveSpeed=Math.max(0,driveSpeed-dt*2.7);
        else if(throttle)driveSpeed=Math.min(5.4,driveSpeed+dt*((2.25-uphillPenalty)*1.69));
        else if(braking)driveSpeed=Math.max(0,driveSpeed-dt*8.2);
        else driveSpeed=Math.min(5.1,driveSpeed+dt*Math.max(.45,1.2-uphillPenalty));
        const actualClimbSpeed=driveSpeed*nitroMultiplier;
        climbElapsed+=dt*clamp(actualClimbSpeed/5.1,0,1);
        const steeringInput=clamp((keys.has("d")?1:0)-(keys.has("a")?1:0)+mobileDriveStickRef.current.x,-1,1);
        laneOffset=clamp(laneOffset+steeringInput*dt*1.85,-2.35,2.35);
        if(keys.has("arrowleft")||keys.has("q"))lookYawTarget-=dt*1.1;
        if(keys.has("arrowright"))lookYawTarget+=dt*1.1;
        lookYaw=mix(lookYaw,lookYawTarget,1-Math.exp(-dt*18));
        lookPitch=mix(lookPitch,lookPitchTarget,1-Math.exp(-dt*18));
        travelled+=actualClimbSpeed*dt;
        const approachingCarZ=-DURATION*4.1-travelled;
        if((automaticBrake&&driveSpeed<=.05)||approachingCarZ<=SIGNAL_STOP_Z){
          driveSpeed=0;signalEncounterStartedAt=now;keys.clear();
          lookYawTarget=0;lookYaw=0;lookPitchTarget=0;lookPitch=0;
          engineAudioRef.current?.stop();setStage("signalEncounter");
        }
      }
      if(stageRef.current==="signalEncounter"){
        driveSpeed=0;
        if(now-signalEncounterStartedAt>=NPC_NERVOUS_MS){
          signalAimStartedAt=now;
          setStage("signalAim");
        }
      }
      if(stageRef.current==="signalAim"){
        driveSpeed=0;
        if(now-signalAimStartedAt>=NPC_AIM_HOLD_MS){
          escapeStartedAt=now;
          npcImpactZ=THREAT_Z;
          npcImpactX=roadCenter(THREAT_Z)+laneOffset;
          driveSpeed=0;keys.clear();
          startEngineAudio();engineAudioRef.current?.setThrottle(.98);setStage("escape");
        }
      }
      if(stageRef.current==="escape"){
        const braking=keys.has("s")||mobileDriveBrakeRef.current;
        const accelerating=(keys.has("w")||mobileDriveThrottleRef.current)&&!braking;
        if(braking)driveSpeed=Math.max(0,driveSpeed-dt*8.2);
        else if(accelerating)driveSpeed=Math.min(9.4,driveSpeed+dt*8.619);
        else driveSpeed=Math.min(9.4,driveSpeed+dt*4.2);
        const steeringInput=clamp((keys.has("d")?1:0)-(keys.has("a")?1:0)+mobileDriveStickRef.current.x,-1,1);
        laneOffset=clamp(laneOffset+steeringInput*dt*1.85,-2.35,2.35);
        if(keys.has("arrowleft")||keys.has("q"))lookYawTarget-=dt*1.1;
        if(keys.has("arrowright"))lookYawTarget+=dt*1.1;
        if(keys.has("arrowup"))lookPitchTarget=clamp(lookPitchTarget+dt*.7,-.48,.48);
        if(keys.has("arrowdown"))lookPitchTarget=clamp(lookPitchTarget-dt*.7,-.48,.48);
        lookYaw=mix(lookYaw,lookYawTarget,1-Math.exp(-dt*18));
        lookPitch=mix(lookPitch,lookPitchTarget,1-Math.exp(-dt*18));
        travelled+=driveSpeed*dt;
        const movingCarZ=-DURATION*4.1-travelled;
        if(npcImpactAt===0&&movingCarZ<=npcImpactZ+2.35){
          npcImpactAt=now;
          setWantedStarsVisible(true);
          if(!impactEffectsPlayed){
            impactEffectsPlayed=true;
            const audioContext=engineAudioRef.current?.context;
            if(audioContext)playNpcImpactSequence(audioContext, engineAudioRef.current?.master ?? audioContext.destination);
          }
        }
        // Se conserva la salida narrativa, pero recién después de mostrar el salto temporal completo.
        if(npcImpactAt>0&&now-npcImpactAt>=15500){
          const arrivalZ = -DURATION * 4.1 - travelled;
          campingOriginX = roadCenter(arrivalZ) + laneOffset;
          campingOriginZ = arrivalZ;
          campingGroundY = roadHeightAt(arrivalZ) - 0.18;
          campingProgress = 0;
          campingFadeStartedAt = now;
          driveSpeed=0;laneOffset=0;steeringAngle=0;steeringTarget=0;keys.clear();
          lookYawTarget=0;lookYaw=0;lookPitchTarget=0;lookPitch=0;
          if(document.pointerLockElement)document.exitPointerLock();
          engineAudioRef.current?.stop();setStage("campingFade");
        }
      }
      if(stageRef.current==="campingFade"){
        driveSpeed=0;
        if(now-campingFadeStartedAt>=820){
          try{
            campingObstacles.length=0;campingTreeShadowData.length=0;
            const treeCanopyBuilder = new MeshBuilder();
            campingApproachMesh=createMesh(gl,buildCampingApproach(campingObstacles,campingTreeShadowData,treeCanopyBuilder));
            campingBasementAnchor=findCampingBasementAnchor(campingObstacles);
            campingBasementBaseGround=campingGroundHeight(campingBasementAnchor.x,campingBasementAnchor.z);
            try{
              campingBasementEntranceMesh=createMesh(gl,buildCampingBasementEntrance());
              campingBasementKeypadMesh=createMesh(gl,buildCampingBasementKeypad());
              campingBasementDoorLeftMesh=createMesh(gl,buildCampingBasementDoorLeaf());
              campingBasementDoorRightMesh=createMesh(gl,buildCampingBasementDoorLeaf());
              campingBasementInteriorMesh=createMesh(gl,buildCampingBasementInterior());
              campingBasementUnlocked=false;campingBasementDoorOpen=false;campingBasementDoorBlend=0;campingBasementEntered=false;
              setBasementIsUnlocked(false);setBasementDoorIsOpen(false);
            }catch(basementMeshError){
              console.warn("No se pudo preparar la instalación subterránea; se conserva el resto de la escena",basementMeshError);
              campingBasementEntranceMesh=null;campingBasementKeypadMesh=null;
              campingBasementDoorLeftMesh=null;campingBasementDoorRightMesh=null;campingBasementInteriorMesh=null;
            }
            try{
              campingCabinTrailMesh=createMesh(gl,buildCampingCabinTrail());
              campingCabinMesh=createMesh(gl,buildCampingCabin());
              campingCabinDoorMesh=createMesh(gl,buildCampingCabinDoor());
            }catch(cabinMeshError){
              console.warn("No se pudo preparar la cabaña del bosque; el resto del camping se conserva",cabinMeshError);
              campingCabinTrailMesh=null;campingCabinMesh=null;campingCabinDoorMesh=null;
            }
            // El despertar y el cadáver quedan en el bosque bajo, no en la ladera del mirador.
            // En este mapa la zona montañosa se apaga por completo a partir de z=-264.
            const forestAwakeningAnchor={x:-43,z:-218};
            const isSafeLowerForestTree=(tree:{x:number;z:number;height:number},extended:boolean)=>{
              if(tree.x<-190||tree.x>190||tree.z<-252||tree.z>-172)return false;
              if(tree.height<6.2||campingMountainElevation(tree.x,tree.z)>.08)return false;
              const dx=tree.x-forestAwakeningAnchor.x,dz=tree.z-forestAwakeningAnchor.z;
              const distance=Math.hypot(dx,dz);
              if(distance<(extended?9.5:12)||distance>(extended?62:46))return false;
              const forwardX=dx/Math.max(.001,distance),forwardZ=dz/Math.max(.001,distance);
              const playerX=tree.x+forwardX*7.2,playerZ=tree.z+forwardZ*7.2;
              if(playerX<-260||playerX>260||playerZ<-252||playerZ>-164)return false;
              if(campingMountainElevation(playerX,playerZ)>.08)return false;
              if(campingTerrainSlope(tree.x,tree.z)>.50||campingTerrainSlope(playerX,playerZ)>.25)return false;
              if(!campingHasStableFooting(playerX,playerZ,.62,.52,.25,.20))return false;
              const groundHeight=campingGroundHeight(playerX,playerZ);
              const walkingHeight=campingWalkingHeight(playerX,playerZ);
              if(!Number.isFinite(groundHeight)||!Number.isFinite(walkingHeight)||Math.abs(groundHeight-walkingHeight)>.10)return false;
              const riverDistance=Math.abs(playerZ-campingRiverCenter(playerX));
              const riverWidth=9.6+Math.sin(playerX*.023)*1.25;
              if(riverDistance<riverWidth+2.2)return false;
              const blocked=campingObstacles.some(obstacle=>{
                // El árbol del cadáver es deliberado; se comprueban todos los demás objetos.
                if(Math.hypot(obstacle.x-tree.x,obstacle.z-tree.z)<.08)return false;
                return Math.hypot(playerX-obstacle.x,playerZ-obstacle.z)<obstacle.radius+1.05;
              });
              if(blocked)return false;
              const bodyX=tree.x+forwardX*.48,bodyZ=tree.z+forwardZ*.48;
              const sightDX=bodyX-playerX,sightDZ=bodyZ-playerZ;
              const sightLengthSquared=Math.max(.001,sightDX*sightDX+sightDZ*sightDZ);
              const blockedView=campingObstacles.some(obstacle=>{
                if(Math.hypot(obstacle.x-tree.x,obstacle.z-tree.z)<.08)return false;
                const along=clamp(((obstacle.x-playerX)*sightDX+(obstacle.z-playerZ)*sightDZ)/sightLengthSquared,0,1);
                if(along>.94)return false;
                const nearestX=playerX+sightDX*along,nearestZ=playerZ+sightDZ*along;
                return Math.hypot(obstacle.x-nearestX,obstacle.z-nearestZ)<obstacle.radius+.22;
              });
              return !blockedView;
            };
            const lowerForestSort=(a:{x:number;z:number;height:number},b:{x:number;z:number;height:number})=>
              Math.hypot(a.x-(forestAwakeningAnchor.x+16),a.z-(forestAwakeningAnchor.z+9))-
              Math.hypot(b.x-(forestAwakeningAnchor.x+16),b.z-(forestAwakeningAnchor.z+9));
            const preferredLowerForestTrees=campingTreeShadowData
              .filter(tree=>isSafeLowerForestTree(tree,false))
              .sort(lowerForestSort);
            const extendedLowerForestTrees=preferredLowerForestTrees.length>0?[]:campingTreeShadowData
              .filter(tree=>isSafeLowerForestTree(tree,true))
              .sort(lowerForestSort);
            campingAwakeningTree=preferredLowerForestTrees[0]??extendedLowerForestTrees[0]??null;
            if(campingAwakeningTree){
              const dx=campingAwakeningTree.x-forestAwakeningAnchor.x,dz=campingAwakeningTree.z-forestAwakeningAnchor.z;
              const length=Math.max(.001,Math.hypot(dx,dz)),forwardX=dx/length,forwardZ=dz/length;
              // Se preservan exactamente las coordenadas de aparición ya validadas en el bosque inferior.
              campingAwakeningPlayerX=campingAwakeningTree.x+forwardX*7.2;
              campingAwakeningPlayerZ=campingAwakeningTree.z+forwardZ*7.2;
              let bodyTree=campingAwakeningTree;
              const nearbyCorpseTrees=campingTreeShadowData
                .filter(tree=>Math.hypot(tree.x-campingAwakeningPlayerX,tree.z-campingAwakeningPlayerZ)>=2.2&&
                  Math.hypot(tree.x-campingAwakeningPlayerX,tree.z-campingAwakeningPlayerZ)<=6.2&&
                  tree.height>=6.2&&tree.z>=-252&&tree.z<=-172&&campingMountainElevation(tree.x,tree.z)<=.08&&
                  campingTerrainSlope(tree.x,tree.z)<.48)
                .map(tree=>{
                  const distance=Math.hypot(tree.x-campingAwakeningPlayerX,tree.z-campingAwakeningPlayerZ);
                  const toPlayerX=(campingAwakeningPlayerX-tree.x)/Math.max(.001,distance);
                  const toPlayerZ=(campingAwakeningPlayerZ-tree.z)/Math.max(.001,distance);
                  const bodyX=tree.x+toPlayerX*.58,bodyZ=tree.z+toPlayerZ*.58;
                  const bodyDX=bodyX-campingAwakeningPlayerX,bodyDZ=bodyZ-campingAwakeningPlayerZ;
                  const lengthSquared=Math.max(.001,bodyDX*bodyDX+bodyDZ*bodyDZ);
                  const blocked=campingObstacles.some(obstacle=>{
                    if(Math.hypot(obstacle.x-tree.x,obstacle.z-tree.z)<.08)return false;
                    const along=clamp(((obstacle.x-campingAwakeningPlayerX)*bodyDX+
                      (obstacle.z-campingAwakeningPlayerZ)*bodyDZ)/lengthSquared,0,1);
                    if(along>.88)return false;
                    const nearestX=campingAwakeningPlayerX+bodyDX*along,nearestZ=campingAwakeningPlayerZ+bodyDZ*along;
                    return Math.hypot(obstacle.x-nearestX,obstacle.z-nearestZ)<obstacle.radius+.16;
                  });
                  const bodyGround=campingGroundHeight(bodyX,bodyZ);
                  const bodyWalking=campingWalkingHeight(bodyX,bodyZ);
                  const bodyStable=campingHasStableFooting(bodyX,bodyZ,.48,.44,.20,.22)&&
                    Number.isFinite(bodyGround)&&Number.isFinite(bodyWalking)&&Math.abs(bodyGround-bodyWalking)<.12&&
                    campingTerrainSlope(bodyX,bodyZ)<.52;
                  const bodyOverlapped=campingObstacles.some(obstacle=>
                    Math.hypot(obstacle.x-tree.x,obstacle.z-tree.z)>=.08&&
                    Math.hypot(obstacle.x-bodyX,obstacle.z-bodyZ)<obstacle.radius+.20);
                  const sideX=-(tree.z-campingAwakeningPlayerZ)/Math.max(.001,distance);
                  const sideZ=(tree.x-campingAwakeningPlayerX)/Math.max(.001,distance);
                  const axisLength=Math.max(.001,Math.hypot(bodyDX,bodyDZ));
                  const binocularX=bodyX+(bodyDX/axisLength)*1.15+sideX*.24;
                  const binocularZ=bodyZ+(bodyDZ/axisLength)*1.15+sideZ*.24;
                  const binocularGround=campingGroundHeight(binocularX,binocularZ);
                  const binocularWalking=campingWalkingHeight(binocularX,binocularZ);
                  const binocularStable=campingHasStableFooting(binocularX,binocularZ,.24,.24,.18,.20)&&
                    Number.isFinite(binocularGround)&&Number.isFinite(binocularWalking)&&Math.abs(binocularGround-binocularWalking)<.12;
                  const binocularBlocked=campingObstacles.some(obstacle=>{
                    if(Math.hypot(obstacle.x-tree.x,obstacle.z-tree.z)<.08)return false;
                    return Math.hypot(obstacle.x-binocularX,obstacle.z-binocularZ)<obstacle.radius+.12;
                  });
                  return {tree,distance,blocked,bodyStable,bodyOverlapped,binocularStable,binocularBlocked};
                })
                .filter(item=>!item.blocked&&item.bodyStable&&!item.bodyOverlapped&&item.binocularStable&&!item.binocularBlocked)
                .sort((a,b)=>a.distance-b.distance);
              if(nearbyCorpseTrees.length>0)bodyTree=nearbyCorpseTrees[0]!.tree;
              const bodyDX=campingAwakeningPlayerX-bodyTree.x,bodyDZ=campingAwakeningPlayerZ-bodyTree.z;
              const bodyLength=Math.max(.001,Math.hypot(bodyDX,bodyDZ));
              const towardPlayerX=bodyDX/bodyLength,towardPlayerZ=bodyDZ/bodyLength;
              campingAwakeningTree=bodyTree;
              campingAwakeningBodyX=bodyTree.x+towardPlayerX*.52;
              campingAwakeningBodyZ=bodyTree.z+towardPlayerZ*.52;
              campingAwakeningBodyYaw=Math.atan2(towardPlayerX,towardPlayerZ);
              campingAwakeningLookYaw=-campingAwakeningBodyYaw;
              const sideX=-towardPlayerZ,sideZ=towardPlayerX;
              campingAwakeningBinocularX=campingAwakeningBodyX+towardPlayerX*1.15+sideX*.24;
              campingAwakeningBinocularZ=campingAwakeningBodyZ+towardPlayerZ*1.15+sideZ*.24;
              console.info("Despertar validado: jugador y descubrimiento en el bosque bajo",{
                player:{x:campingAwakeningPlayerX,z:campingAwakeningPlayerZ},
                corpse:{x:campingAwakeningBodyX,z:campingAwakeningBodyZ},
                binoculars:{x:campingAwakeningBinocularX,z:campingAwakeningBinocularZ},
                playerToCorpse:Math.hypot(campingAwakeningPlayerX-campingAwakeningBodyX,campingAwakeningPlayerZ-campingAwakeningBodyZ),
                playerToBinoculars:Math.hypot(campingAwakeningPlayerX-campingAwakeningBinocularX,campingAwakeningPlayerZ-campingAwakeningBinocularZ),
              });
            }else{
              console.warn("No se encontró un árbol seguro en el bosque bajo; se conserva la aparición del bosque y el descubrimiento se ubicará junto a ella");
              campingAwakeningPlayerX=forestAwakeningAnchor.x;
              campingAwakeningPlayerZ=forestAwakeningAnchor.z;
              campingAwakeningBodyX=campingAwakeningPlayerX+1.65;
              campingAwakeningBodyZ=campingAwakeningPlayerZ+1.10;
              campingAwakeningBodyYaw=Math.atan2(-1.65,-1.10);
              campingAwakeningLookYaw=-campingAwakeningBodyYaw;
              const fallbackToPlayerX=campingAwakeningPlayerX-campingAwakeningBodyX;
              const fallbackToPlayerZ=campingAwakeningPlayerZ-campingAwakeningBodyZ;
              const fallbackLength=Math.max(.001,Math.hypot(fallbackToPlayerX,fallbackToPlayerZ));
              const fallbackForwardX=fallbackToPlayerX/fallbackLength;
              const fallbackForwardZ=fallbackToPlayerZ/fallbackLength;
              campingAwakeningBinocularX=campingAwakeningBodyX+fallbackForwardX*1.15-fallbackForwardZ*.24;
              campingAwakeningBinocularZ=campingAwakeningBodyZ+fallbackForwardZ*1.15+fallbackForwardX*.24;
              campingAwakeningTree={x:campingAwakeningPlayerX,z:campingAwakeningPlayerZ,height:0};
            }
            const bodyToPlayerX=campingAwakeningPlayerX-campingAwakeningBodyX;
            const bodyToPlayerZ=campingAwakeningPlayerZ-campingAwakeningBodyZ;
            const bodyToPlayerLength=Math.max(.001,Math.hypot(bodyToPlayerX,bodyToPlayerZ));
            const bodyForwardX=bodyToPlayerX/bodyToPlayerLength,bodyForwardZ=bodyToPlayerZ/bodyToPlayerLength;
            const bodySideX=-bodyForwardZ,bodySideZ=bodyForwardX;
            const radioCandidates=[
              {x:campingAwakeningBodyX+bodyForwardX*.16-bodySideX*.64,z:campingAwakeningBodyZ+bodyForwardZ*.16-bodySideZ*.64},
              {x:campingAwakeningBodyX-bodyForwardX*.22-bodySideX*.72,z:campingAwakeningBodyZ-bodyForwardZ*.22-bodySideZ*.72},
            ];
            const safeRadioSpot=radioCandidates.find(candidate=>{
              const ground=campingGroundHeight(candidate.x,candidate.z),walking=campingWalkingHeight(candidate.x,candidate.z);
              const stable=campingHasStableFooting(candidate.x,candidate.z,.22,.28,.18,.18)&&Number.isFinite(ground)&&Number.isFinite(walking)&&Math.abs(ground-walking)<.12&&campingTerrainSlope(candidate.x,candidate.z)<.50;
              const blocked=campingObstacles.some(obstacle=>{
                if(campingAwakeningTree&&Math.hypot(obstacle.x-campingAwakeningTree.x,obstacle.z-campingAwakeningTree.z)<.08)return false;
                return Math.hypot(obstacle.x-candidate.x,obstacle.z-candidate.z)<obstacle.radius+.16;
              });
              return stable&&!blocked&&Math.hypot(candidate.x-campingAwakeningBodyX,candidate.z-campingAwakeningBodyZ)>.48;
            })??radioCandidates[0]!;
            campingAwakeningRadioX=safeRadioSpot.x;campingAwakeningRadioZ=safeRadioSpot.z;
            try{
              campingForestDeadExplorerMesh=createMesh(gl,buildCampingForestDeadExplorer());
              campingForestBinocularsMesh=createMesh(gl,buildCampingForestBinoculars());
              campingForestRadioMesh=createMesh(gl,buildCampingForestRadio());
            }catch(discoveryModelError){
              console.warn("No se pudieron preparar los modelos 3D del descubrimiento",discoveryModelError);
              campingForestDeadExplorerMesh=null;campingForestBinocularsMesh=null;campingForestRadioMesh=null;
            }
            try{
              campingFirstPersonBinocularsMesh=createMesh(gl,buildCampingFirstPersonBinoculars());
              campingTriangularUfoMesh=createMesh(gl,buildCampingTriangularUfo());
              campingTriangularUfoLightsMesh=createMesh(gl,buildCampingTriangularUfoLights());
            }catch(binocularOrUfoMeshError){
              console.warn("No se pudieron preparar los modelos 3D de binoculares/OVNI",binocularOrUfoMeshError);
              campingFirstPersonBinocularsMesh=null;campingTriangularUfoMesh=null;campingTriangularUfoLightsMesh=null;
            }
            try{
              const trailStartX=campingAwakeningPlayerX+(campingAwakeningBodyX-campingAwakeningPlayerX)*.08;
              const trailStartZ=campingAwakeningPlayerZ+(campingAwakeningBodyZ-campingAwakeningPlayerZ)*.08;
              campingAwakeningBloodTrailMesh=createMesh(gl,buildCampingAwakeningBloodTrail(
                trailStartX,trailStartZ,campingAwakeningBodyX,campingAwakeningBodyZ,campingObstacles,campingAwakeningTree,
              ));
              console.info("Rastro de sangre preparado entre el punto de despertar y el cadáver",{
                distancia:Math.hypot(campingAwakeningPlayerX-campingAwakeningBodyX,campingAwakeningPlayerZ-campingAwakeningBodyZ),
                gotas:campingAwakeningBloodTrailMesh.count/3,
              });
            }catch(bloodTrailError){
              console.warn("No se pudo preparar el rastro de sangre del descubrimiento",bloodTrailError);
              campingAwakeningBloodTrailMesh=null;
            }
            campingFishJump=null;campingFishSplashAt=0;
            campingFishNextAt=now+8500+Math.random()*7500;
            campingForestGreyTree = campingTreeShadowData.find(tree =>
              Math.hypot(tree.x - CAMPING_GREY_TREE_ANCHOR.x, tree.z - CAMPING_GREY_TREE_ANCHOR.z) < 0.025 &&
              Math.abs(tree.height - CAMPING_GREY_TREE_ANCHOR.height) < 0.025
            ) ?? null;
            if (!campingForestGreyTree) {
              console.warn("No se encontró el pino fijo del encuentro Grey en la geometría real del bosque");
            }
            try {
              campingTreeCanopyMesh = treeCanopyBuilder.values.length > 0
                ? createMesh(gl, treeCanopyBuilder)
                : null;
            } catch (canopyError) {
              console.warn("No se pudo preparar la animación de las copas; se conserva el camping",canopyError);
              campingTreeCanopyMesh = null;
            }
            try {
              campingWildflowersMesh=createMesh(gl,buildCampingWildflowers(campingObstacles,campingTreeShadowData));
            } catch (vegetationError) {
              console.warn("No se pudo preparar la vegetación decorativa del camping",vegetationError);
              campingWildflowersMesh=null;
            }
            campingTreeShadowMesh=createMesh(gl,buildCampingTreeShadows(campingTreeShadowData,0));
            lastCampingShadowProgress=0;
            const bridgeFarEdge = campingRiverCenter(CAMPING_BRIDGE_X) - CAMPING_BRIDGE_HALF_LENGTH;
            const impactCandidates = campingTreeShadowData
              .filter(tree => tree.x > 82 && tree.x < 195 && tree.z < bridgeFarEdge - 5 && tree.z > -278 && tree.z < -210)
              .sort((a,b) => Math.hypot(a.x - 128, a.z + 242) - Math.hypot(b.x - 128, b.z + 242));
            const rightForestFallbacks = campingTreeShadowData
              .filter(tree => tree.x > CAMPING_BRIDGE_X + 8 && tree.z < bridgeFarEdge - 5 && tree.z > -280 && tree.z < -190)
              .sort((a,b) => Math.hypot(a.x - 128, a.z + 242) - Math.hypot(b.x - 128, b.z + 242));
            const impactAnchor = impactCandidates[0] ?? rightForestFallbacks[0] ?? {x:128,z:-242,height:9};
            campingMeteorImpactLocalX = clamp(impactAnchor.x + 4.2, CAMPING_BRIDGE_X + 48, 192);
            campingMeteorImpactLocalZ = clamp(impactAnchor.z - 3.6, -282, bridgeFarEdge - 6);
            campingBirds=createCampingBirds(
              campingObstacles,campingTreeShadowData,campingBirdClock,
              {x:campingMeteorImpactLocalX,z:campingMeteorImpactLocalZ},
            );
            campingBirdFlockFledAt=0;
            console.info("Aves del camping distribuidas desde la llegada",{
              total:campingBirds.length,
              suelo:campingBirds.filter(bird=>bird.mode==="ground").length,
              ramas:campingBirds.filter(bird=>bird.mode==="perch").length,
              vuelo:campingBirds.filter(bird=>bird.mode==="fly").length,
            });
            campingMeteorBurnTrees = campingTreeShadowData
              .filter(tree => tree.x > CAMPING_BRIDGE_X + 3 && tree.z < bridgeFarEdge - 3 && Math.hypot(tree.x - campingMeteorImpactLocalX, tree.z - campingMeteorImpactLocalZ) < 26)
              .sort((a,b) => Math.hypot(a.x - campingMeteorImpactLocalX, a.z - campingMeteorImpactLocalZ) - Math.hypot(b.x - campingMeteorImpactLocalX, b.z - campingMeteorImpactLocalZ))
              .slice(0,8);
            const scorchedTreeBuilder=new MeshBuilder();
            for(const tree of campingMeteorBurnTrees){
              addCampingScorchedPine(scorchedTreeBuilder,tree.x,tree.z,campingGroundHeight(tree.x,tree.z)-0.035,tree.height,Math.floor(tree.x*31+tree.z*17));
            }
            campingMeteorScorchedTreesMesh=scorchedTreeBuilder.values.length>0?createMesh(gl,scorchedTreeBuilder):null;
            campingMeteorAshGroundMesh=createMesh(gl,buildCampingImpactAshGround(campingMeteorImpactLocalX,campingMeteorImpactLocalZ));
            try {
              const shipOffsets=[[0,0],[6,0],[-6,0],[0,6],[0,-6],[6,5],[-6,5],[6,-5],[-6,-5],[10,0],[-10,0]] as const;
              let bestShip={x:campingMeteorImpactLocalX+1.2,z:campingMeteorImpactLocalZ+0.8};
              let bestClearance=-Infinity;
              for(const offset of shipOffsets){
                const x=campingMeteorImpactLocalX+offset[0]+1.2,z=campingMeteorImpactLocalZ+offset[1]+0.8;
                let clearance=100;
                for(const tree of campingTreeShadowData)clearance=Math.min(clearance,Math.hypot(x-tree.x,z-tree.z)-4.8);
                if(clearance>bestClearance){bestClearance=clearance;bestShip={x,z};}
              }
              campingAlienShipX=bestShip.x;campingAlienShipZ=bestShip.z;campingAlienShipYaw=0.34;
              const alienCandidates=[
                {x:campingAlienShipX-8.8,z:campingAlienShipZ+2.8},
                {x:campingAlienShipX-8.4,z:campingAlienShipZ-3.2},
                {x:campingAlienShipX+8.7,z:campingAlienShipZ+2.6},
                {x:campingAlienShipX+8.5,z:campingAlienShipZ-3.0},
                {x:campingAlienShipX-6.6,z:campingAlienShipZ+5.2},
                {x:campingAlienShipX+6.8,z:campingAlienShipZ+5.0},
              ];
              let bestAlien=alienCandidates[0]!,bestAlienClearance=-Infinity;
              for(const candidate of alienCandidates){
                let clearance=100;
                for(const obstacle of campingObstacles)clearance=Math.min(clearance,Math.hypot(candidate.x-obstacle.x,candidate.z-obstacle.z)-obstacle.radius);
                if(clearance>bestAlienClearance){bestAlienClearance=clearance;bestAlien=candidate;}
              }
              campingAlienX=bestAlien.x;campingAlienZ=bestAlien.z;campingAlienYaw=-Math.PI/2;
              campingAlienObstacles.length=0;
              // El casco se colisiona por su perímetro dentro de canWalkTo; el hueco frontal
              // permanece libre. Aquí solo quedan el alien herido y los restos biológicos.
              campingAlienObstacles.push({x:campingAlienX,z:campingAlienZ,radius:0.48});
              const bridgeFarBankZ=campingRiverCenter(CAMPING_BRIDGE_X)-CAMPING_BRIDGE_HALF_LENGTH;
              // El claro se busca entre 15 y 25 m después del extremo de salida de la pasarela.
              const cowBaseX=CAMPING_BRIDGE_X+11,cowBaseZ=bridgeFarBankZ-19.5;
              let bestCow={x:cowBaseX,z:cowBaseZ},bestCowClearance=-Infinity;
              for(const dx of [-4,-2,0,2,4])for(const dz of [-4,-2,0,2,4]){
                const x=cowBaseX+dx,z=cowBaseZ+dz;
                const depthAfterBridge=bridgeFarBankZ-z;
                const bridgeDistance=Math.hypot(x-CAMPING_BRIDGE_X,z-bridgeFarBankZ);
                const craftDistance=Math.hypot(x-campingAlienShipX,z-campingAlienShipZ);
                const alienDistance=Math.hypot(x-campingAlienX,z-campingAlienZ);
                const riverClearance=Math.abs(z-campingRiverCenter(x))-(9.6+Math.sin(x*.023)*1.25);
                if(depthAfterBridge<15||depthAfterBridge>25||bridgeDistance<15||craftDistance<18||alienDistance<5.5||
                  riverClearance<3.2||campingTerrainSlope(x,z)>0.92)continue;
                let treeClearance=100;
                for(const tree of campingTreeShadowData)
                  treeClearance=Math.min(treeClearance,Math.hypot(x-tree.x,z-tree.z)-(tree.height>8?4.5:3.0));
                const score=treeClearance-Math.hypot(dx,dz)*0.10;
                if(score>bestCowClearance){bestCowClearance=score;bestCow={x,z};}
              }
              campingCowX=bestCow.x;campingCowZ=bestCow.z;
              campingAlienObstacles.push({x:campingCowX-0.94,z:campingCowZ,radius:0.58});
              campingAlienObstacles.push({x:campingCowX,z:campingCowZ,radius:0.72});
              campingAlienObstacles.push({x:campingCowX+0.94,z:campingCowZ,radius:0.58});
              // El portal está fijado al interior del platillo, sobre el piso de la cámara,
              // frente al mamparo posterior. Las coordenadas se transforman con la orientación
              // real de la nave para que permanezca dentro aunque cambie su ubicación en el impacto.
              const portalInteriorX=0;
              const portalInteriorZ=-4.18;
              const shipCos=Math.cos(campingAlienShipYaw),shipSin=Math.sin(campingAlienShipYaw);
              campingPortalX=campingAlienShipX+shipCos*portalInteriorX+shipSin*portalInteriorZ;
              campingPortalZ=campingAlienShipZ-shipSin*portalInteriorX+shipCos*portalInteriorZ;
              campingPortalYaw=campingAlienShipYaw;
              campingPortalGroundY=campingGroundHeight(campingAlienShipX,campingAlienShipZ)+0.01;
              campingPortalPositionReady=true;
              campingCowWormsLastUpdatedAt=0;
              try{
                campingCowMesh=createMesh(gl,buildCampingDeadCow());
                const wormData=buildCampingCowWorms(0,campingCowX,campingCowZ,campingGroundHeight(campingCowX,campingCowZ),campingCowYaw).data();
                const wormBuffer=gl.createBuffer();
                if(wormBuffer){
                  gl.bindBuffer(gl.ARRAY_BUFFER,wormBuffer);
                  gl.bufferData(gl.ARRAY_BUFFER,wormData,gl.DYNAMIC_DRAW);
                  campingCowWormMesh={buffer:wormBuffer,count:wormData.length/9};
                }
              }catch(cowError){
                console.warn("No se pudo preparar el cadáver de la vaca; el resto de la escena extraterrestre sigue disponible",cowError);
                campingCowMesh=null;
                if(campingCowWormMesh)gl.deleteBuffer(campingCowWormMesh.buffer);
                campingCowWormMesh=null;
              }
              campingAlienShipMesh=createMesh(gl,buildCampingAlienCraft());
              campingAlienShipGlowMesh=createMesh(gl,buildCampingAlienCraftGlow());
              campingAlienShipDebrisMesh=createMesh(gl,buildCampingAlienCrashDebris());
              campingAlienShipSparksMesh=createMesh(gl,buildCampingAlienShipSparks());
              campingAlienVaporMesh=createMesh(gl,buildCampingAlienVapor());
               const greyAlienBase=buildCampingGreyAlien();
               campingGreyAlienMesh=createMesh(gl,greyAlienBase);
               campingPortalRingMesh=createMesh(gl,buildCampingPortalRing());
               campingPortalApertureMesh=createMesh(gl,buildCampingPortalAperture());
               campingPortalGlowMesh=createMesh(gl,buildCampingPortalGlow());
               alienDimensionFloorMesh=createMesh(gl,buildAlienDimensionFloor());
               alienSurgeryTableMesh=createMesh(gl,buildAlienSurgeryTable());
               alienSurgeryPatientMesh=createMesh(gl,buildAlienSurgeryPatient());
               alienSurgeryGreyMesh=createMesh(gl,buildAlienSurgeryGrey());
               alienSurgeryArmsMesh=createMesh(gl,buildCampingGreySurgeryArms());
               alienSurgeryToolMesh=createMesh(gl,buildAlienSurgeryTool());
               alienSurgeryFieldMesh=createMesh(gl,buildAlienSurgeryField());
                surgeryJumpscareRig={
                  alienBody:createMesh(gl,buildSurgeryAlienBody()),alienHead:createMesh(gl,buildSurgeryAlienHead()),
                  alienLimb:createMesh(gl,buildSurgeryAlienLimb()),alienHand:createMesh(gl,buildSurgeryAlienHand()),alienFoot:createMesh(gl,buildSurgeryAlienFoot()),
                };
            }catch(alienSceneError){
              console.warn("No se pudo preparar la escena extraterrestre; se conserva el escenario del impacto",alienSceneError);
              campingAlienShipMesh=null;campingAlienShipGlowMesh=null;campingAlienShipDebrisMesh=null;
              campingAlienShipSparksMesh=null;
              campingAlienVaporMesh=null;campingGreyAlienMesh=null;surgeryJumpscareRig=null;
            }
            try{
              campingAbductionUfoMesh=createMesh(gl,buildCrossAbductionUfo());
              campingAbductionBeamMesh=createMesh(gl,buildCrossAbductionBeam());
              campingAbductionGroundRingMesh=createMesh(gl,buildCrossAbductionGroundRing());
              campingAbductionSpeedTrailMesh=createMesh(gl,buildCrossAbductionSpeedTrail());
            }catch(abductionMeshError){
              console.warn("No se pudo preparar la geometría de la abducción; la escena principal se conserva",abductionMeshError);
              campingAbductionUfoMesh=null;campingAbductionBeamMesh=null;campingAbductionGroundRingMesh=null;campingAbductionSpeedTrailMesh=null;
            }
            campingRiverGlintsMesh=createMesh(gl,buildCampingRiverGlints());
            campingRiverWavesMesh=createMesh(gl,buildCampingRiverWaves());
            campingSkyMesh=createMesh(gl,buildCampingSkyDome());
            campingStarsMesh=createMesh(gl,buildCampingStarfield());
            campingCloudsMesh=createMesh(gl,buildCampingSunsetClouds());
            campingNebulaMesh=createMesh(gl,buildCampingMilkyWayNebulae());
            campingMilkyWayDomeMesh=createMesh(gl,buildCampingMilkyWayDome());
            campingSaturnMesh=createMesh(gl,buildCampingSaturn());
            campingSaturnOrbitsMesh=createMesh(gl,buildCampingSaturnOrbits());
            campingSaturnMoonMeshes=[0,1,2,3].map(index=>createMesh(gl,buildCampingSaturnMoon(index)));
            campingSunMesh=createMesh(gl,buildCampingSun());
            campingSunGlowMesh=createMesh(gl,buildCampingSunGlow());
            campingMoonGlowMesh=createMesh(gl,buildCampingMoonGlow());
            campingMoonMesh=createMesh(gl,buildCampingMoon());
            campingProgress=0;
            campingTrunkOpenedAt=0;
            campingTentAssemblyStartedAt=0;
            campingTentTaken=false;
            campingTentCarried=false;
            campingTentPlaced=false;
            campingTentX=0;campingTentZ=0;
            campingToolboxTaken=false;campingToolboxPlaced=false;campingToolboxX=0;campingToolboxZ=0;
            campingWoodTaken=false;
            campingCampfireLit=false;campingCampfireX=0;campingCampfireZ=0;
            campingCampfireIgnitionStartedAt=0;campingCampfireSoundPlayed=false;
            campingToolboxOpened=false;campingFlashlightTaken=false;campingMetalCaseTaken=false;
            campingChairPlaced=false;campingChairX=0;campingChairZ=0;campingChairYaw=0;
            campingRestStartedAt=0;campingSunsetStartedAt=0;campingRestFinishedAt=0;campingRestStartEye=[0,0,0];campingRestSeatEye=[0,0,0];
            campingMeteorSequenceStartedAt=0;campingMeteorEndingRef.current=false;
             campingAfterMeteorStartedAt=0; // La posición del portal ya fue calculada junto a la nave; no reiniciarla a (0,0).
             alienDimensionAmbienceStop?.();alienDimensionAmbienceStop=null;
             campingPortalTransitionStartedAt=0;campingPortalDimensionActive=false;campingPortalFloorY=0;campingMedicalBeepNextAt=0;campingAlienSoundNextAt=0;
              surgeryDimensionEnteredAt=0;surgeryJumpscareTurnStartedAt=0;surgeryJumpscareAttackStartedAt=0;surgeryJumpscareRecoveryStartedAt=0;
              surgeryJumpscareActive=false;surgeryJumpscareFinished=false;
              campingForestAwakeningStartedAt=0;campingForestAwakeningSceneReady=false;campingForestAwakeningControlsLocked=false;campingAwakeningDiscoveryObservedAt=0;campingAwakeningTree=null;
              campingBirdFlockFledAt=0;
              campingAwakeningBinocularsTaken=false;campingAwakeningBinocularsTakenAt=0;campingAwakeningRadioTaken=false;campingAwakeningRadioTakenRef.current=false;
        campingAwakeningBinocularsEquipped=false;campingAwakeningBinocularsEquipBlend=0;
        campingAwakeningBinocularsZoom=2;campingAwakeningBinocularsZoomTarget=2;campingAwakeningSkyObservationMs=0;
        campingAwakeningUfoStartedAt=0;campingAwakeningUfoDiscovered=false;campingAwakeningUfoFinished=false;
              setAwakeningSequenceActive(false);
              try{surgeryJumpscareAudioSourceRef.current?.stop();}catch{}surgeryJumpscareAudioSourceRef.current=null;
             campingForestGreyCinematicStartedAt=0;campingForestGreyCinematicFinished=false;campingForestGreyStingerPlayed=false;
             flashlightEnabledRef.current=false; flashlightObjectiveRevealedRef.current=false;
             setFlashlightEnabled(false); setFlashlightHintVisible(false);
            campingRestStartYaw=0;campingRestStartPitch=0;campingRestCameraYaw=0;campingRestTargetYaw=0;campingRestCaseOpened=false;campingRestPrepStartedAt=0;
            campingPipePrepared=false;campingSmokingCount=0;campingSmokeStartedAt=0;campingSmokeVariation=0;campingRestFinished=false;
            onFootCrouchBlend=0;
            setCampingPrompt("none");
            revealCampingObjective("none");
            campingPlayerStartX=0;
            campingPlayerStartZ=-48;
            campingMaxExploreDistance=0;
            campingNightProgress=0;
            campingSceneStartedAt=now;
            driveSpeed=0;
            if(chapterThreeTestRequested){
              // Usa el mismo escenario generado y la misma transición de despertar de la historia normal.
              chapterThreeTestRequested=false;
              campingProgress=48;
              campingPlayerX=0;campingPlayerZ=0;
              campingPlayerStartX=0;campingPlayerStartZ=0;campingMaxExploreDistance=0;
              onFootYaw=0;onFootPitch=0;onFootMoving=false;onFootRunBlend=0;onFootCrouchBlend=0;onFootCameraLean=0;
              campingSunsetStartedAt=now-180000;campingRestFinished=true;campingRestFinishedAt=now;campingSmokingCount=4;
              campingAfterMeteorStartedAt=now-1600;
              campingPortalFloorY=campingWalkingHeight(0,0);
              campingAfterMeteorCameraStartEye=[campingOriginX,campingGroundY+campingPortalFloorY+1.58,campingOriginZ];
              campingAfterMeteorCameraStartTarget=[campingOriginX,campingGroundY+campingPortalFloorY+1.58,campingOriginZ-28];
              campingPortalTransitionStartedAt=0;campingPortalDimensionActive=true;campingPortalPositionReady=true;
              surgeryDimensionEnteredAt=0;surgeryJumpscareTurnStartedAt=0;surgeryJumpscareAttackStartedAt=0;
              surgeryJumpscareRecoveryStartedAt=now-SURGERY_TRANSITION_DELAY_MS-1;
              surgeryJumpscareActive=false;surgeryJumpscareFinished=true;surgeryJumpscareAudioStartedAt=0;surgeryJumpscareSoundStarted=false;
              campingForestAwakeningStartedAt=0;campingForestAwakeningSceneReady=false;campingForestAwakeningControlsLocked=false;
              campingAwakeningDiscoveryObservedAt=0;campingAwakeningBinocularsTaken=false;campingAwakeningBinocularsTakenAt=0;
              campingAwakeningRadioTaken=false;campingAwakeningRadioTakenRef.current=false;
              campingAwakeningBinocularsEquipped=false;campingAwakeningBinocularsEquipBlend=0;
              campingAwakeningBinocularsZoom=2;campingAwakeningBinocularsZoomTarget=2;campingAwakeningSkyObservationMs=0;
              campingAwakeningUfoStartedAt=0;campingAwakeningUfoDiscovered=false;campingAwakeningUfoFinished=false;
              campingBirdFlockFledAt=now;
              startCampingBirdFlockEscape(campingBirds,campingTreeShadowData,campingMeteorImpactLocalX,campingMeteorImpactLocalZ,campingChairX,campingChairZ,campingBirdClock);
              campingPlayerX=0;campingPlayerZ=0;
              activeCampingPrompt="none";setCampingPrompt("none");revealCampingObjective("none");
              setStage("campingAfterMeteor");
              const testAudio=engineAudioRef.current;
              testAudio?.setCampingAmbience(false);testAudio?.setCampingMusic(false);testAudio?.setAfterMeteorMusic(false);
            }else{
              setStage("campingArrival");
            }
          }catch(error){
            console.error("No se pudo preparar la llegada al camping",error);
            setStage("finished");
          }
        }
      }
      if(stageRef.current==="campingArrival"){
        const remaining=Math.max(0,48-campingProgress);
        const desiredSpeed=Math.min(4.1,Math.sqrt(2*1.15*remaining));
        const response=desiredSpeed<driveSpeed?2.15:1.15;
        driveSpeed=mix(driveSpeed,desiredSpeed,1-Math.exp(-dt*response));
        campingProgress+=Math.min(remaining,driveSpeed*dt);
        if(campingProgress>=47.96&&driveSpeed<=0.22){
          campingProgress=48;driveSpeed=0;keys.clear();
          setWantedStarsVisible(false);
          engineAudioRef.current?.stop();setStage("campingParked");
        }
      }
      if(stageRef.current==="campingParked"){driveSpeed=0;}
      if(stageRef.current==="campingExit"){
        const exitProgress=smooth(0,1120,now-campingExitStartedAt);
        campingPlayerX=mix(campingExitFromX,campingExitToX,exitProgress);
        if(exitProgress>=.999){
          campingPlayerStartX=campingExitToX;
          campingPlayerStartZ=-campingProgress+0.15;
          setStage("campingOnFoot");
        }
      }
      if(stageRef.current==="campingAssembly"){
        if(now-campingTentAssemblyStartedAt>=2000){
          campingTentPlaced=true;
          campingTentCarried=false;
          if(!campingChairPlaced){
            const chairSpot=campingChairSpotNearTent(campingTentX,campingTentZ,campingObstacles);
            campingChairX=chairSpot.x; campingChairZ=chairSpot.z; campingChairPlaced=true;
          }
          completeCampingObjective("findToolbox");
          setStage("campingOnFoot");
        }
      }
      if(campingCampfireIgnitionStartedAt>0){
        const ignitionAge=now-campingCampfireIgnitionStartedAt;
        if(ignitionAge>=680&&!campingCampfireSoundPlayed){
          campingCampfireSoundPlayed=true;
          playCampingLighterSound(engineAudioRef.current?.context,engineAudioRef.current?.master);
        }
        if(ignitionAge>=2760){
          campingCampfireLit=true;
          campingCampfireIgnitionStartedAt=0;
          const riverViewTargetZ=campingRiverCenter(campingChairX)-4.5;
          campingChairYaw=Math.atan2(0,-(riverViewTargetZ-campingChairZ));
          revealCampingObjective("openToolbox");
        }
      }
      if((stageRef.current==="campingOnFoot"||stageRef.current==="campingAfterMeteor")&&campingCampfireIgnitionStartedAt<=0){
        campingCabinDoorBlend=mix(campingCabinDoorBlend,campingCabinDoorOpen?1:0,1-Math.exp(-Math.min(dt,0.05)*7.5));
        const basementDepth=campingBasementDepthAt(campingPlayerZ);
        if(campingBasementUnlocked&&basementDepth>3.8&&!campingBasementEntered){
          campingBasementEntered=true;campingBasementDoorOpen=false;setBasementDoorIsOpen(false);
        }
        if(basementDepth< -1.5)campingBasementEntered=false;
        campingBasementDoorBlend=mix(campingBasementDoorBlend,campingBasementDoorOpen?1:0,1-Math.exp(-Math.min(dt,0.05)*2.05));
        const portalTransitionLock=campingPortalTransitionStartedAt>0;
        const forestGreyMovementLock=campingForestGreyCinematicStartedAt>0&&!campingForestGreyCinematicFinished;
        const radioSequenceLock=alienShotSequenceStartedAt>0&&campingAwakeningRadioTaken&&sniperRadioConversationFinishedAt<=0;
        const cabinCrossLookAge=cabinExitedAfterPowerCutAt>0?now-cabinExitedAfterPowerCutAt:-1;
        const cabinCrossLookActive=cabinCrossLookAge>=0&&cabinCrossLookAge<5700&&
          cabinAbductionCinematicStartedAt<=0&&!cabinAbductionCinematicFinished;
        const cabinAutoWalkActive=cabinCrossLookActive&&cabinCrossLookAge<3700;
        const cabinAutoWalkBlend=cabinAutoWalkActive?1-smooth(3170,3700,cabinCrossLookAge):0;
        if(cabinCrossLookActive){
          const crossDx=CAMPING_CROSS_LOOKOUT_ANCHOR.x-cabinCrossLookStartX;
          const crossDz=CAMPING_CROSS_LOOKOUT_ANCHOR.z-cabinCrossLookStartZ;
          const crossDistance=Math.max(.001,Math.hypot(crossDx,crossDz));
          const desiredYaw=Math.atan2(crossDx,-crossDz);
          const yawDelta=Math.atan2(Math.sin(desiredYaw-cabinCrossLookStartYaw),Math.cos(desiredYaw-cabinCrossLookStartYaw));
          const lookBlend=smooth(3700,5550,cabinCrossLookAge);
          const currentGround=campingGroundY+campingWalkingHeight(campingPlayerX,campingPlayerZ);
          const crossFocusY=campingGroundY+campingGroundHeight(CAMPING_CROSS_LOOKOUT_ANCHOR.x,CAMPING_CROSS_LOOKOUT_ANCHOR.z)+4.25;
          const desiredPitch=Math.atan2(crossFocusY-(currentGround+1.58),crossDistance);
          onFootYaw=cabinCrossLookStartYaw+yawDelta*lookBlend;
          onFootPitch=mix(cabinCrossLookStartPitch,desiredPitch,lookBlend);
        }
        const alienMovementLock=portalTransitionLock||forestGreyMovementLock||surgeryJumpscareActive||campingForestAwakeningControlsLocked||
          cabinPhotoInspectRef.current!==null||cabinNoteInspectRef.current||(cabinAbductionCinematicStartedAt>0&&!cabinAbductionCinematicFinished)||alienShotStandUpStartedAt>0||
          (alienShotSequenceStartedAt>0&&(alienShotSequenceFinaleAt<=0||radioSequenceLock))||
          (cabinExitedAfterPowerCutAt>0&&cabinAbductionCinematicStartedAt<=0&&!cabinAbductionCinematicFinished&&!cabinAutoWalkActive);
        const forward=cabinAutoWalkActive?cabinAutoWalkBlend:alienMovementLock?0:clamp((keys.has("w")?1:0)-(keys.has("s")?1:0)-mobileWalkStickRef.current.y,-1,1);
        const strafe=cabinAutoWalkActive?0:alienMovementLock?0:clamp((keys.has("d")?1:0)-(keys.has("a")?1:0)+mobileWalkStickRef.current.x,-1,1);
        const magnitude=Math.hypot(forward,strafe);
        const wantsRun=!cabinAutoWalkActive&&!alienMovementLock&&(keys.has("r")||mobileRunRef.current);
        onFootRunBlend=mix(onFootRunBlend,wantsRun?1:0,1-Math.exp(-dt*8.5));
        onFootCrouchBlend=mix(onFootCrouchBlend,(!cabinAutoWalkActive&&!alienMovementLock&&(keys.has("control")||mobileCrouchRef.current))?1:0,1-Math.exp(-dt*11));
        onFootMoving=magnitude>.001;
        const lateralLeanTarget=cabinAutoWalkActive?0:clamp((keys.has("a")?-1:0)+(keys.has("d")?1:0)+mobileWalkStickRef.current.x,-1,1);
        onFootCameraLean=mix(onFootCameraLean,-lateralLeanTarget*(0.009+onFootRunBlend*0.016),1-Math.exp(-dt*7.2));
        if(onFootMoving){
          const movementYaw=cabinAutoWalkActive?cabinCrossLookStartYaw:onFootYaw;
          const fx=Math.sin(movementYaw),fz=-Math.cos(movementYaw);
          const rx=Math.cos(movementYaw),rz=Math.sin(movementYaw);
          const dirX=(fx*forward+rx*strafe)/magnitude;
          const dirZ=(fz*forward+rz*strafe)/magnitude;
          const footSpeed=mix(2.35,6.375,onFootRunBlend);
          const distance=footSpeed*dt*clamp(magnitude,0,1);
          const currentGround=campingPortalDimensionActive?campingPortalFloorY:campingPlayerWalkingHeight(campingPlayerX,campingPlayerZ);
          const canWalkTo=(nextX:number,nextZ:number)=>{
            if(campingPortalDimensionActive){
              if(nextX < -112 || nextX > 112 || nextZ < -112 || nextZ > 112)return false;
              if(Math.abs(nextX)<1.42&&Math.abs(nextZ+19.5)<2.78)return false;
              if(Math.hypot(nextX+2.45,nextZ+19.5)<0.82||Math.hypot(nextX-2.45,nextZ+19.5)<0.82)return false;
              return true;
            }
            // Límites coincidentes con el terreno generado: el jugador no sale de la malla.
            if(nextX < -266 || nextX > 266 || nextZ > 28 || nextZ < -532)return false;
            const carLocalX=campingPathCenter(-campingProgress);
            if(Math.abs(nextX-carLocalX)<1.45 && Math.abs(nextZ+campingProgress)<2.65)return false;
            const nextOnBridge=isCampingOnBridge(nextX,nextZ);
            const nextBasementDepth=campingBasementDepthAt(nextZ);
            const nextInBasement=isCampingBasementInterior(nextX,nextZ);
            const currentInBasement=isCampingBasementInterior(campingPlayerX,campingPlayerZ);
            const nextGround=nextInBasement?campingBasementFloorAt(nextZ):campingWalkingHeight(nextX,nextZ);
            // La rampa tiene su propio piso; el terreno exterior conserva sus límites originales.
            if(!nextInBasement&&!currentInBasement&&!nextOnBridge&&campingTerrainSlope(nextX,nextZ)>0.96)return false;
            if(Math.abs(nextGround-currentGround)>.42)return false;
            const currentBasementDepth=campingBasementDepthAt(campingPlayerZ);
            const crossedBasementDoor=(currentBasementDepth<0&&nextBasementDepth>=0)||(currentBasementDepth>=0&&nextBasementDepth<0);
            if(crossedBasementDoor&&
              (Math.abs(nextX-campingBasementAnchor.x)>1.48||!campingBasementUnlocked||campingBasementDoorBlend<0.88))return false;
            if(nextBasementDepth>=0&&nextBasementDepth<=55){
              if(nextBasementDepth<34&&Math.abs(nextX-campingBasementAnchor.x)>2.03)return false;
              if(nextBasementDepth>=34&&Math.abs(nextX-campingBasementAnchor.x)>8.82)return false;
              if(nextBasementDepth>=34){
                const labX=nextX-campingBasementAnchor.x,labZ=nextZ-campingBasementAnchor.z;
                for(const fixture of CAMPING_BASEMENT_LAB_COLLIDERS){
                  if(Math.abs(labX-fixture.x)<fixture.halfX+0.40&&
                    Math.abs(labZ-fixture.z)<fixture.halfZ+0.40)return false;
                }
              }
            }
            if(currentInBasement&&nextBasementDepth>55)return false;
            if(nextBasementDepth>-1.25&&nextBasementDepth<0&&
              Math.abs(nextX-campingBasementAnchor.x)>1.53&&Math.abs(nextX-campingBasementAnchor.x)<3.35)return false;
            if(campingTentPlaced&&isInsideCampingTentCollider(nextX,nextZ,campingTentX,campingTentZ))return false;
            const riverCenter=campingRiverCenter(nextX);
            const riverWidth=9.6+Math.sin(nextX*.023)*1.25;
            if(Math.abs(nextZ-riverCenter)<riverWidth+.62&&!nextOnBridge)return false;
            // La entrada y la pasarela se reservan libres de objetos pequeños; fuera de ellas
            // todas las colisiones originales contra pinos, rocas y arbustos siguen activas.
            if(!isCampingBridgeAccess(nextX,nextZ)&&
              !isCampingBasementInterior(nextX,nextZ)&&!isCampingBasementInterior(campingPlayerX,campingPlayerZ)){
              for(const obstacle of campingObstacles){
                const dx=nextX-obstacle.x,dz=nextZ-obstacle.z;
                if(dx*dx+dz*dz < (obstacle.radius+.48)*(obstacle.radius+.48))return false;
              }
            }
            // Colisiones exclusivas de la cabaña: paredes y puerta; el interior sigue siendo transitable.
            const cabinDx=nextX-CAMPING_CABIN_ANCHOR.x;
            const cabinDz=nextZ-CAMPING_CABIN_ANCHOR.z;
            const cabinInsideNext=Math.abs(cabinDx)<3.28&&Math.abs(cabinDz)<3.28;
            const cabinInsideCurrent=Math.abs(campingPlayerX-CAMPING_CABIN_ANCHOR.x)<3.28&&
              Math.abs(campingPlayerZ-CAMPING_CABIN_ANCHOR.z)<3.28;
            const cabinInFootprint=Math.abs(cabinDx)<3.78&&Math.abs(cabinDz)<3.78;
            const cabinDoorwayOpen=campingCabinDoorOpen&&Math.abs(cabinDx)<0.57&&
              nextZ>CAMPING_CABIN_FRONT_Z-1.05&&nextZ<CAMPING_CABIN_FRONT_Z+1.05;
            if(cabinInFootprint&&!cabinInsideNext&&!cabinDoorwayOpen)return false;
            if(cabinInsideCurrent&&!cabinInsideNext&&!cabinDoorwayOpen)return false;
            if(!cabinInsideCurrent&&cabinInsideNext&&!cabinDoorwayOpen)return false;
            if(cabinInsideNext){
              const cabinClearance=0.48;
              for(const furniture of CABIN_FURNITURE_COLLIDERS){
                const dx=Math.max(Math.abs(cabinDx-furniture.x)-furniture.halfX,0);
                const dz=Math.max(Math.abs(cabinDz-furniture.z)-furniture.halfZ,0);
                if(dx*dx+dz*dz<cabinClearance*cabinClearance)return false;
              }
            }
            if(stageRef.current==="campingAfterMeteor"){
              for(const obstacle of campingAlienObstacles){
                const dx=nextX-obstacle.x,dz=nextZ-obstacle.z;
                if(dx*dx+dz*dz < (obstacle.radius+.48)*(obstacle.radius+.48))return false;
              }
              // Volumen interior explorable y única vía de entrada: compuerta frontal en +Z local.
              const shipDx=nextX-campingAlienShipX,shipDz=nextZ-campingAlienShipZ;
              const yawCos=Math.cos(campingAlienShipYaw),yawSin=Math.sin(campingAlienShipYaw);
              const localShipX=yawCos*shipDx-yawSin*shipDz;
              const localShipZ=yawSin*shipDx+yawCos*shipDz;
              const hullDistance=Math.hypot(localShipX,localShipZ);
              const insideCabin=hullDistance<5.82;
              const inOpenRamp=Math.abs(localShipX)<1.88&&localShipZ>4.75&&localShipZ<10.1;
              if(hullDistance<7.58&&!insideCabin&&!inOpenRamp)return false;
            }
            return true;
          };
          const previousFootX=campingPlayerX,previousFootZ=campingPlayerZ;
          const nextX=campingPlayerX+dirX*distance;
          const nextZ=campingPlayerZ+dirZ*distance;
          if(canWalkTo(nextX,nextZ)){
            campingPlayerX=nextX;campingPlayerZ=nextZ;
          }else{
            if(canWalkTo(nextX,campingPlayerZ))campingPlayerX=nextX;
            if(canWalkTo(campingPlayerX,nextZ))campingPlayerZ=nextZ;
          }
          const wasInsideCabin=Math.abs(previousFootX-CAMPING_CABIN_ANCHOR.x)<3.28&&
            Math.abs(previousFootZ-CAMPING_CABIN_ANCHOR.z)<3.28;
          const isInsideCabin=Math.abs(campingPlayerX-CAMPING_CABIN_ANCHOR.x)<3.28&&
            Math.abs(campingPlayerZ-CAMPING_CABIN_ANCHOR.z)<3.28;
          if(stageRef.current==="campingAfterMeteor"&&cabinPhotoEverInspected&&cabinPowerCutStartedAt>0&&
            cabinExitedAfterPowerCutAt<=0&&wasInsideCabin&&!isInsideCabin){
            cabinExitedAfterPowerCutAt=now;
            cabinCrossLookStartX=campingPlayerX;cabinCrossLookStartZ=campingPlayerZ;
            cabinCrossLookStartYaw=onFootYaw;cabinCrossLookStartPitch=onFootPitch;
            cabinCrossDialogueVoicePlayed=false;
            cabinAbductionPointerLockWasActive=document.pointerLockElement===canvas;
            if(cabinAbductionPointerLockWasActive)document.exitPointerLock();
            keys.clear();resetMobileTouchControls();
          }
          // El paso depende del desplazamiento real sobre el suelo, no solo de mantener una tecla.
          const actualFootTravel=Math.hypot(campingPlayerX-previousFootX,campingPlayerZ-previousFootZ);
          if(actualFootTravel>0.012&&!alienMovementLock){
            const stepDistance=mix(1.24,1.92,onFootRunBlend);
            onFootStepPhase+=actualFootTravel*Math.PI/stepDistance;
            const grassStepIndex=Math.floor(onFootStepPhase/Math.PI);
            if(grassStepIndex>lastGrassStepIndex){
              const newSteps=Math.min(2,grassStepIndex-lastGrassStepIndex);
              for(let step=0;step<newSteps;step++)engineAudioRef.current?.playGrassStep(onFootRunBlend);
              lastGrassStepIndex=grassStepIndex;
            }
          }
          // La cámara permanece anclada al protagonista; la orientación se controla con el ratón.
        }
        const distanceFromStart = Math.hypot(
          campingPlayerX - campingPlayerStartX,
          campingPlayerZ - campingPlayerStartZ,
        );
        if(stageRef.current==="campingAfterMeteor"&&campingAwakeningUfoFinished&&campingAfterUfoDialogueStartedAt>0&&!alienShotSequenceCompleted&&onFootMoving){
          const walkedAfterObservation=Math.hypot(campingPlayerX-campingAfterUfoPlayerX,campingPlayerZ-campingAfterUfoPlayerZ);
          if(now-campingAfterUfoDialogueStartedAt>=1200&&walkedAfterObservation>=4.2){
            alienShotSequenceStartedAt=now;alienShotSequenceId++;alienShotSequenceCompleted=false;
            alienShotRiflemanSideX=0;alienShotRiflemanSideZ=0;
            alienShotApproachVoiceStarted=false;alienShotApproachAudioStopped=false;alienShotHorrorAmbienceStopStarted=false;
            startAlienShotHorrorAmbience();
            const appearanceAudio=forestGreyAppearanceAudioRef.current;
            if(appearanceAudio){
              appearanceAudio.loop=false;appearanceAudio.pause();
              try{appearanceAudio.currentTime=0;}catch{}
              appearanceAudio.volume=clamp(gameVolumeRef.current*.68,0,.72);
              void appearanceAudio.play().catch(error=>console.warn("No se pudo reproducir el sonido de aparición del alien durante la secuencia de la cruz",error));
            }
            alienShotPlayerStartX=campingPlayerX;alienShotPlayerStartZ=campingPlayerZ;alienShotPlayerStartYaw=onFootYaw;
            const dx=campingPlayerX-campingAfterUfoPlayerX,dz=campingPlayerZ-campingAfterUfoPlayerZ,length=Math.max(.001,Math.hypot(dx,dz));
            alienShotForwardX=dx/length;alienShotForwardZ=dz/length;
            alienShotAlienStartX=campingPlayerX-alienShotForwardX*9.0;alienShotAlienStartZ=campingPlayerZ-alienShotForwardZ*9.0;
            alienShotAlienEndX=campingPlayerX-alienShotForwardX*2.1;alienShotAlienEndZ=campingPlayerZ-alienShotForwardZ*2.1;
            alienShotSequenceShotAt=0;alienShotSequenceFinishedAt=0;alienShotSequenceFinaleAt=0;
            alienShotBinocularsStartedAt=0;alienShotRiflemanGoneAt=0;alienShotStandUpStartedAt=0;
            alienShotStandUpFromYaw=0;alienShotStandUpFromPitch=0;
            campingAwakeningBinocularsEquipped=false;campingAwakeningBinocularsZoomTarget=2;
            keys.clear();resetMobileTouchControls();onFootMoving=false;onFootRunBlend=0;onFootCrouchBlend=0;onFootCameraLean=0;
            activeCampingPrompt="none";setCampingPrompt("none");revealCampingObjective("none");
          }
        }
        if(stageRef.current==="campingAfterMeteor"&&campingPortalPositionReady&&!campingPortalDimensionActive&&
          campingPortalTransitionStartedAt<=0&&onFootMoving){
          const shipDeltaX=campingPlayerX-campingAlienShipX,shipDeltaZ=campingPlayerZ-campingAlienShipZ;
          const shipCos=Math.cos(campingAlienShipYaw),shipSin=Math.sin(campingAlienShipYaw);
          const localShipX=shipCos*shipDeltaX-shipSin*shipDeltaZ;
          const localShipZ=shipSin*shipDeltaX+shipCos*shipDeltaZ;
          const playerInsideCraft=Math.hypot(localShipX,localShipZ)<5.78;
          const relX=campingPlayerX-campingPortalX,relZ=campingPlayerZ-campingPortalZ;
          const normalX=Math.sin(campingPortalYaw),normalZ=Math.cos(campingPortalYaw);
          const signedDistance=relX*normalX+relZ*normalZ;
          const lateralDistance=relX*Math.cos(campingPortalYaw)-relZ*Math.sin(campingPortalYaw);
          if(playerInsideCraft&&Math.abs(signedDistance)<0.58&&Math.abs(lateralDistance)<0.80){
            campingPortalTransitionStartedAt=now;
            keys.clear();resetMobileTouchControls();
            onFootMoving=false;onFootRunBlend=0;onFootCrouchBlend=0;onFootCameraLean=0;
            activeCampingPrompt="none";setCampingPrompt("none");revealCampingObjective("none");
            flashlightEnabledRef.current=false;setFlashlightEnabled(false);setFlashlightHintVisible(false);
          }
        }        campingMaxExploreDistance = Math.max(campingMaxExploreDistance, distanceFromStart);
        // El día permanece estable mientras se explora; el atardecer comienza al fumar.

        if(stageRef.current==="campingOnFoot"){
        let nextPrompt: CampingPrompt = "none";
        const nearTrunk = isPlayerNearTrunk();
        if (!campingTentTaken) {
          if (campingTrunkOpenedAt <= 0 && nearTrunk) {
            nextPrompt = "openTrunk";
          } else if (campingTrunkOpenedAt > 0 &&
            now - campingTrunkOpenedAt >= 680 && nearTrunk) {
            nextPrompt = "takeTent";
          }
        } else if (campingTentPlaced && !campingToolboxTaken && !campingToolboxPlaced && nearTrunk) {
          if (campingTrunkOpenedAt <= 0) nextPrompt = "openTrunk";
          else if (now - campingTrunkOpenedAt >= 680) nextPrompt = "takeToolbox";
        }
        if (campingTentCarried && !campingTentPlaced) {
          const candidate = {
            x: campingPlayerX + Math.sin(onFootYaw) * 2.35,
            z: campingPlayerZ - Math.cos(onFootYaw) * 2.35,
          };
          if (campingTentLocationIsValid(candidate.x, candidate.z, campingObstacles)) {
            nextPrompt = "assembleTent";
          }
        }
        if (campingToolboxTaken && !campingToolboxPlaced && campingTentPlaced &&
          Math.hypot(campingPlayerX - campingTentX, campingPlayerZ - campingTentZ) <= 4.4) {
          nextPrompt = "placeToolbox";
        }
        if (campingToolboxPlaced && !campingWoodTaken && isPlayerNearWood()) nextPrompt = "collectWood";
        else if (campingToolboxPlaced && campingWoodTaken && !campingCampfireLit && isPlayerNearTent()) nextPrompt = "lightCampfire";
        else if (campingToolboxPlaced && campingCampfireLit && !campingToolboxOpened && isPlayerNearPlacedToolbox()) nextPrompt = "openToolbox";
        else if (campingToolboxOpened && (!campingFlashlightTaken || !campingMetalCaseTaken)) {
          const flashlight=campingFlashlightLocalPoint(), metalCase=campingMetalCaseLocalPoint();
          const fd=Math.hypot(campingPlayerX-flashlight.x,campingPlayerZ-flashlight.z);
          const md=Math.hypot(campingPlayerX-metalCase.x,campingPlayerZ-metalCase.z);
          if(!campingFlashlightTaken&&fd<=2.2&&(campingMetalCaseTaken||fd<=md+0.015)) nextPrompt="takeFlashlight";
          else if(!campingMetalCaseTaken&&md<=2.2) nextPrompt="takeMetalCase";
        }
        if(campingCampfireLit&&campingChairPlaced&&campingToolboxOpened&&campingFlashlightTaken&&campingMetalCaseTaken&&
          campingRestStartedAt<=0&&isPlayerNearChair())nextPrompt="sitRest";
        if (nextPrompt !== activeCampingPrompt) {
          activeCampingPrompt = nextPrompt;
          setCampingPrompt(nextPrompt);
        }
        } else if(stageRef.current==="campingAfterMeteor"){
          let nextPrompt:CampingPrompt="none";
          if(campingForestAwakeningSceneReady&&!campingForestAwakeningControlsLocked&&
            campingAwakeningDiscoveryObservedAt>0&&now-campingAwakeningDiscoveryObservedAt>=4800){
            const binocularDistance=campingAwakeningBinocularsTaken?Infinity:Math.hypot(campingPlayerX-campingAwakeningBinocularX,campingPlayerZ-campingAwakeningBinocularZ);
            const radioDistance=campingAwakeningRadioTaken?Infinity:Math.hypot(campingPlayerX-campingAwakeningRadioX,campingPlayerZ-campingAwakeningRadioZ);
            if(Math.min(binocularDistance,radioDistance)<=3.8)nextPrompt=binocularDistance<=radioDistance?"takeBinoculars":"takeRadio";
          }
          if(nextPrompt!==activeCampingPrompt){activeCampingPrompt=nextPrompt;setCampingPrompt(nextPrompt);}
        }
      } else if(stageRef.current!=="campingResting") {
        onFootRunBlend=mix(onFootRunBlend,0,1-Math.exp(-dt*8.5));
        onFootCrouchBlend=mix(onFootCrouchBlend,0,1-Math.exp(-dt*8.5));
        onFootCameraLean=mix(onFootCameraLean,0,1-Math.exp(-dt*7.2));
        onFootMoving=false;
        if(activeCampingPrompt!=="none"){
          activeCampingPrompt="none";
          setCampingPrompt("none");
        }
      }
      if(stageRef.current==="campingAfterMeteor"&&!campingPortalDimensionActive&&!campingForestAwakeningSceneReady&&campingAlienShipMesh){
        const distanceToCraft=Math.hypot(campingPlayerX-campingAlienShipX,campingPlayerZ-campingAlienShipZ);
        if(distanceToCraft<46&&now>=campingAlienSoundNextAt){
          const audio=engineAudioRef.current;
          playAlienTechnologyPulse(audio?.context,audio?.master);
          campingAlienSoundNextAt=now+5600+Math.random()*1900;
        }
      }
      if(stageRef.current==="campingResting"){
        const seatedAge=now-campingRestStartedAt;
        if(seatedAge>=2200&&campingRestPrepStartedAt<=0&&!campingPipePrepared&&campingSmokingCount===0&&
          !campingRestCaseOpened&&activeCampingPrompt==="none"){
          activeCampingPrompt="openRestCase"; setCampingPrompt("openRestCase");
        }
        if(campingRestPrepStartedAt>0&&now-campingRestPrepStartedAt>=5900){
          campingPipePrepared=true; campingRestPrepStartedAt=0;
          activeCampingPrompt="smoke"; setCampingPrompt("smoke");
        }
        if(campingSmokeStartedAt>0){
          const smokeAudioAge=now-campingSmokeStartedAt;
          if(smokeAudioAge>=610&&!campingBubbleSoundPlayed){
            campingBubbleSoundPlayed=true;
            playCampingBongBubbles(engineAudioRef.current?.context,engineAudioRef.current?.master);
          }
          if(smokeAudioAge>=1640&&!campingExhaleSoundPlayed){
            campingExhaleSoundPlayed=true;
            playCampingExhaleSound(engineAudioRef.current?.context,engineAudioRef.current?.master);
          }
          if(smokeAudioAge>=1900&&!campingCoughSoundPlayed){
            campingCoughSoundPlayed=true;
            playCampingCoughSound(engineAudioRef.current?.context,engineAudioRef.current?.master);
          }
        }
        if(campingSmokeStartedAt>0&&now-campingSmokeStartedAt>=2500){
          campingSmokeStartedAt=0;
          if(campingSmokingCount<4){activeCampingPrompt="smoke";setCampingPrompt("smoke");}
          else{campingRestFinished=true;campingRestFinishedAt=now;activeCampingPrompt="standUp";setCampingPrompt("standUp");}
        }
      }
      const width = Math.max(1,measuredCanvasWidth);
      const height = Math.max(1,measuredCanvasHeight);
      const rect = { left:measuredCanvasLeft, top:measuredCanvasTop, width, height };
      const deviceScale = window.devicePixelRatio || 1;
      const dpr = mobileRenderTarget
        ? Math.min(1,deviceScale) * mobileResolutionScale
        : Math.min(1.25,deviceScale);
      const pixelWidth = Math.max(1,Math.round(width*dpr));
      const pixelHeight = Math.max(1,Math.round(height*dpr));
      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
      }
      const motionBlurSceneTargetActive = !mobileRenderTarget && motionBlurEnabledRef.current &&
        !!motionBlurPipeline && motionBlurPipeline.ready &&
        resizeMotionBlurPipeline(gl, motionBlurPipeline, pixelWidth, pixelHeight);
      if (motionBlurSceneTargetActive && motionBlurPipeline) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, motionBlurPipeline.framebuffer);
      } else {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        if (motionBlurPipeline && motionBlurEnabledRef.current && !motionBlurPipeline.ready) {
          setMotionBlurAvailable(false);
        }
      }
      gl.depthMask(true);
      gl.viewport(0, 0, pixelWidth, pixelHeight);
      gl.clearColor(campingPortalDimensionActive?1:0,campingPortalDimensionActive?1:0,campingPortalDimensionActive?1:0,campingPortalDimensionActive?1:0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform2f(resolutionLocation, pixelWidth, pixelHeight);
      gl.uniform1f(timeLocation, elapsed);
      gl.useProgram(program);

      if(campingPortalTransitionStartedAt>0){
        const portalAge=now-campingPortalTransitionStartedAt;
        if(portalAge>=980&&!campingPortalDimensionActive){
          campingPortalDimensionActive=true;
          surgeryDimensionEnteredAt=0;surgeryJumpscareTurnStartedAt=0;surgeryJumpscareAttackStartedAt=0;surgeryJumpscareRecoveryStartedAt=0;
          surgeryJumpscareActive=false;surgeryJumpscareFinished=false;surgeryJumpscareAudioStartedAt=0;surgeryJumpscareSoundStarted=false;surgeryJumpscareAudioSourceRef.current=null;
          campingPortalFloorY=campingWalkingHeight(0,0);
          campingPlayerX=0;campingPlayerZ=0;
          campingPlayerStartX=0;campingPlayerStartZ=0;campingMaxExploreDistance=0;
          onFootYaw=0;onFootPitch=0;onFootMoving=false;onFootRunBlend=0;onFootCrouchBlend=0;onFootCameraLean=0;
          campingAfterMeteorStartedAt=now-1600;
          const floorWorldY=campingGroundY+campingPortalFloorY;
          campingAfterMeteorCameraStartEye=[campingOriginX,floorWorldY+1.58,campingOriginZ];
          campingAfterMeteorCameraStartTarget=[campingOriginX,floorWorldY+1.58,campingOriginZ-28];
          campingMedicalBeepNextAt=now+4200;
          activeCampingPrompt="none";setCampingPrompt("none");revealCampingObjective("none");
          flashlightEnabledRef.current=false;setFlashlightEnabled(false);setFlashlightHintVisible(false);
          campingAlienSoundNextAt=0;
          for(const media of [cowVoiceAudioRef.current,forestFootstepsAudioRef.current]){
            if(media){media.pause();try{media.currentTime=0;}catch{}}
          }
          campingCowVoiceStopAt=0;campingCowVoiceNextAt=0;campingCowVoicePlaysRemaining=0;
          campingFootstepsPlaying=false;campingFootstepsStopAt=0;campingFootstepsNextAt=0;
          const audio=engineAudioRef.current;
          if(audio){
            audio.stop();audio.stopRadio();audio.setRoadWind(0);audio.setCampingAmbience(false);audio.setCampingAmbienceDucked(false);
            audio.setCampingMusic(false);audio.setAfterMeteorMusic(false);
            if(audio.context.state!=="running")void audio.context.resume();
            alienDimensionAmbienceStop=startAlienDimensionAmbience(audio.context,audio.master);
          }
        }
        if(portalAge>=2500){
          campingPortalTransitionStartedAt=0;
          // El conteo empieza cuando termina el fundido y el jugador ya puede caminar libremente.
          surgeryDimensionEnteredAt=now;
        }
      }
      const portalFadeAge=campingPortalTransitionStartedAt>0?now-campingPortalTransitionStartedAt:-1;
      if(campingPortalTransitionRef.current){
        const opacity=portalFadeAge>=0?smooth(0,760,portalFadeAge)*(1-smooth(1540,2450,portalFadeAge)):0;
        campingPortalTransitionRef.current.style.opacity=String(clamp(opacity,0,1));
      }
      // Tres segundos de exploración libre después de atravesar el portal; luego el ataque se ejecuta una sola vez.
      if(campingPortalDimensionActive&&surgeryDimensionEnteredAt>0&&!surgeryJumpscareTurnStartedAt&&!surgeryJumpscareFinished&&now-surgeryDimensionEnteredAt>=3000&&surgeryJumpscareModelReadyRef.current){
        surgeryJumpscareTurnStartedAt=now;surgeryJumpscareAttackStartedAt=now;surgeryJumpscareActive=true;
        setAlienJumpscareStartAt(now);
        surgeryJumpscarePlayerStartX=campingPlayerX;surgeryJumpscarePlayerStartZ=campingPlayerZ;surgeryJumpscarePlayerStartYaw=onFootYaw;
        surgeryJumpscareSoundStarted=false;surgeryJumpscareAudioStartedAt=0;
        surgeryJumpscareAppearancePlayed=false;surgeryJumpscareRevealSoundPlayed=false;surgeryAlienVoicePlayed=false;
        keys.clear();resetMobileTouchControls();onFootMoving=false;onFootRunBlend=0;onFootCrouchBlend=0;onFootCameraLean=0;
      }
      const surgeryAge=surgeryJumpscareTurnStartedAt>0?now-surgeryJumpscareTurnStartedAt:-1;
      if(surgeryAge>=40&&!surgeryJumpscareAppearancePlayed){
        surgeryJumpscareAppearancePlayed=true;
        const appearanceAudio=forestGreyAppearanceAudioRef.current;
        if(appearanceAudio){
          appearanceAudio.loop=false;
          appearanceAudio.pause();
          try{appearanceAudio.currentTime=0;}catch{}
          appearanceAudio.volume=clamp(gameVolumeRef.current*.76,0,.78);
          void appearanceAudio.play().catch(error=>console.warn("No se pudo reproducir el sonido de aparición del alien",error));
        }
      }
      if(surgeryAge>=270&&!surgeryJumpscareRevealSoundPlayed){
        surgeryJumpscareRevealSoundPlayed=true;
        const audio=engineAudioRef.current;
        if(audio)playSurgeryCameraRevealStinger(audio.context,audio.master);
      }
      if(surgeryAge>=1600&&!surgeryAlienVoicePlayed){
        surgeryAlienVoicePlayed=true;
        const audio=engineAudioRef.current;
        const distance=mix(4.8,.92,smooth(240,1200,surgeryAge));
        const forwardX=Math.sin(surgeryJumpscarePlayerStartYaw),forwardZ=-Math.cos(surgeryJumpscarePlayerStartYaw);
        if(audio)setSpatialAudioPosition(surgeryAlienVoicePannerRef.current,[
          campingOriginX+surgeryJumpscarePlayerStartX-forwardX*distance,
          campingGroundY+campingPortalFloorY+1.24,
          campingOriginZ+surgeryJumpscarePlayerStartZ-forwardZ*distance,
        ],audio.context);
        startSurgeryAlienVocalization();
      }
      if(surgeryAge>=420&&!surgeryJumpscareSoundStarted){
        surgeryJumpscareSoundStarted=true;surgeryJumpscareAudioStartedAt=now;startSurgeryJumpscareAudio();
      }
      if(surgeryAge>=SURGERY_JUMPSCARE_DURATION_MS&&!surgeryJumpscareFinished){
        surgeryJumpscareFinished=true;surgeryJumpscareRecoveryStartedAt=now;
        try{surgeryJumpscareAudioSourceRef.current?.stop();}catch{}surgeryJumpscareAudioSourceRef.current=null;
        for(const media of [forestGreyAppearanceAudioRef.current,surgeryAlienVoiceAudioRef.current]){
          if(media){media.pause();try{media.currentTime=0;}catch{}}
        }
        startSurgeryJumpscareInterferenceAudio();
      }
      if(surgeryJumpscareFinished&&surgeryJumpscareActive&&now-surgeryJumpscareRecoveryStartedAt>=SURGERY_TRANSITION_DELAY_MS)surgeryJumpscareActive=false;
      if(stageRef.current==="campingAfterMeteor"&&campingPortalDimensionActive&&surgeryJumpscareFinished&&
        !surgeryJumpscareActive&&campingForestAwakeningStartedAt<=0&&now-surgeryJumpscareRecoveryStartedAt>=SURGERY_TRANSITION_DELAY_MS){
        campingForestAwakeningStartedAt=now;
        campingForestAwakeningControlsLocked=true;campingAwakeningDiscoveryObservedAt=0;
        campingAwakeningBinocularsTaken=false;campingAwakeningBinocularsTakenAt=0;campingAwakeningRadioTaken=false;campingAwakeningRadioTakenRef.current=false;
        campingAwakeningBinocularsEquipped=false;campingAwakeningBinocularsEquipBlend=0;
        campingAwakeningBinocularsZoom=2;campingAwakeningBinocularsZoomTarget=2;campingAwakeningSkyObservationMs=0;
        campingAwakeningUfoStartedAt=0;campingAwakeningUfoDiscovered=false;campingAwakeningUfoFinished=false;
        keys.clear();resetMobileTouchControls();onFootMoving=false;onFootRunBlend=0;onFootCrouchBlend=0;onFootCameraLean=0;
        activeCampingPrompt="none";setCampingPrompt("none");setAwakeningSequenceActive(true);
        if(gameHudRef.current)gameHudRef.current.style.display="none";
        if(progressRef.current)progressRef.current.style.opacity="0";
        if(radioPanelRef.current)radioPanelRef.current.style.display="none";
        if(nitroButtonRef.current)nitroButtonRef.current.style.display="none";
        alienDimensionAmbienceStop?.();alienDimensionAmbienceStop=null;
        for(const media of [forestGreyAppearanceAudioRef.current,surgeryAlienVoiceAudioRef.current]){
          if(media){media.pause();try{media.currentTime=0;}catch{}}
        }
        engineAudioRef.current?.setCampingAmbience(false);
        engineAudioRef.current?.setGreySignalInterference(0);
        for(const media of [cowVoiceAudioRef.current,forestFootstepsAudioRef.current]){
          if(media){media.pause();try{media.currentTime=0;}catch{}}
        }
        campingCowVoiceStopAt=0;campingCowVoiceNextAt=0;campingCowVoicePlaysRemaining=0;
        campingFootstepsPlaying=false;campingFootstepsStopAt=0;campingFootstepsNextAt=0;
      }
      const campingAwakeningAge=campingForestAwakeningStartedAt>0?now-campingForestAwakeningStartedAt:-1;
      if(campingAwakeningAge>=1180&&!campingForestAwakeningSceneReady){
        campingPortalDimensionActive=false;campingPortalPositionReady=false;campingPortalTransitionStartedAt=0;
        if(campingAwakeningTree){
          campingPlayerX=campingAwakeningPlayerX;campingPlayerZ=campingAwakeningPlayerZ;
          campingPlayerStartX=campingPlayerX;campingPlayerStartZ=campingPlayerZ;
          campingPortalFloorY=campingWalkingHeight(campingPlayerX,campingPlayerZ);
          campingAwakeningLookYaw=-campingAwakeningBodyYaw;
          onFootYaw=campingAwakeningLookYaw-.62;onFootPitch=-.34;
        }else{
          campingPlayerX=-43;
          campingPlayerZ=-218;
          campingPortalFloorY=campingWalkingHeight(campingPlayerX,campingPlayerZ);
          onFootYaw=0;onFootPitch=-.075;
        }
        campingMaxExploreDistance=0;onFootMoving=false;onFootRunBlend=0;onFootCrouchBlend=0;onFootCameraLean=0;onFootStepPhase=0;
        campingForestGreyCinematicStartedAt=0;campingForestGreyCinematicFinished=true;
        campingForestGreyStingerPlayed=true;campingMedicalBeepNextAt=0;campingAlienSoundNextAt=0;
        surgeryJumpscareTurnStartedAt=0;surgeryJumpscareAttackStartedAt=0;surgeryJumpscareRecoveryStartedAt=0;
        surgeryJumpscareActive=false;surgeryJumpscareFinished=false;surgeryJumpscareSoundStarted=false;
        setAlienJumpscareStartAt(0);
        flashlightEnabledRef.current=false;flashlightActivationStartedAt=0;setFlashlightEnabled(false);setFlashlightHintVisible(false);
        flashlightObjectiveRevealedRef.current=false;campingForestAwakeningSceneReady=true;
        campingNightBirdNextAt=now+5200+Math.random()*2600;
        console.info("Se conserva la fauna que ya estaba presente en el camping para la escena posterior al impacto");
        const audio=engineAudioRef.current;
        if(audio){audio.setCampingAmbience(true);audio.setAfterMeteorMusic(false);audio.setCampingMusic(false);}
      }
      if(campingAwakeningAge>=15400&&campingForestAwakeningSceneReady&&campingForestAwakeningControlsLocked){
        campingForestAwakeningControlsLocked=false;
        setAwakeningSequenceActive(false);
        onFootYaw=campingAwakeningLookYaw;
        onFootPitch=-.075;
        onFootMoving=false;onFootRunBlend=0;onFootCrouchBlend=0;onFootCameraLean=0;
        keys.clear();resetMobileTouchControls();
        revealCampingObjective("exploreImpact");
        flashlightObjectiveRevealedRef.current=true;
        // La linterna conserva su malla original, pero no se enciende ni aparece sola al recuperar el control.
        // El jugador la activa con F o con el botón habitual cuando termina la secuencia.
        flashlightEnabledRef.current=false;flashlightActivationStartedAt=0;
        setFlashlightEnabled(false);setFlashlightHintVisible(true);
      }
      if(campingForestAwakeningSceneReady&&!campingForestAwakeningControlsLocked&&campingAwakeningDiscoveryObservedAt<=0){
        const bodyDistance=Math.hypot(campingPlayerX-campingAwakeningBodyX,campingPlayerZ-campingAwakeningBodyZ);
        const desiredYaw=Math.atan2(campingAwakeningBodyX-campingPlayerX,-(campingAwakeningBodyZ-campingPlayerZ));
        const yawDifference=Math.atan2(Math.sin(onFootYaw-desiredYaw),Math.cos(onFootYaw-desiredYaw));
        if(bodyDistance<=5.2&&Math.abs(yawDifference)<1.0){
          campingAwakeningDiscoveryObservedAt=now;
          if(campingObjectiveRef.current==="exploreImpact")completeCampingObjective("none");
        }
      }
      if(campingForestAwakeningSceneReady&&!campingForestAwakeningControlsLocked&&
        campingAwakeningBinocularsTaken&&campingAwakeningBinocularsEquipped&&!campingAwakeningUfoDiscovered){
        if(onFootPitch>=.28){
          campingAwakeningSkyObservationMs+=dt*1000;
          if(campingAwakeningSkyObservationMs>=4000){
            campingAwakeningUfoDiscovered=true;
            campingAwakeningUfoStartedAt=now;
            const yaw=onFootYaw,pitch=onFootPitch;
            const forwardX=Math.sin(yaw)*Math.cos(pitch),forwardY=Math.sin(pitch),forwardZ=-Math.cos(yaw)*Math.cos(pitch);
            const rightX=Math.cos(yaw),rightZ=Math.sin(yaw);
            const eyeX=campingOriginX+campingPlayerX;
            const eyeY=campingGroundY+campingWalkingHeight(campingPlayerX,campingPlayerZ)+1.58;
            const eyeZ=campingOriginZ+campingPlayerZ;
            campingAwakeningUfoStart=[
              eyeX+forwardX*112-rightX*42,
              eyeY+forwardY*112+13,
              eyeZ+forwardZ*112-rightZ*42,
            ];
            campingAwakeningUfoTravel=[
              rightX*245+forwardX*30,
              5,
              rightZ*245+forwardZ*30,
            ];
          }
        }else{
          campingAwakeningSkyObservationMs=0;
        }
      }else if(!campingAwakeningUfoDiscovered){
        campingAwakeningSkyObservationMs=0;
      }
      if(campingPortalDimensionActive&&!surgeryJumpscareActive&&now>=campingMedicalBeepNextAt){
        playAlienMedicalBeep(engineAudioRef.current?.context,engineAudioRef.current?.master);
        campingMedicalBeepNextAt=now+7200+Math.random()*4800;
      }
      const campingStage = !campingPortalDimensionActive && (stageRef.current === "campingArrival" || stageRef.current === "campingParked" || stageRef.current === "campingExit" || stageRef.current === "campingOnFoot" || stageRef.current === "campingAssembly" || stageRef.current === "campingResting" || stageRef.current === "campingCinematic" || stageRef.current === "campingAfterMeteor");
      if(campingStage){
        if(campingSunsetStartedAt>0){
          // Desde que se arma la carpa, el sol baja lentamente durante el resto de la preparación.
          // Las cuatro pitadas completan el recorrido; la última lo oculta totalmente tras la montaña.
          const setupProgress=smooth(0,180000,now-campingSunsetStartedAt)*0.48;
          const smokingProgress=campingSmokeStartedAt>0
            ? (campingSmokingCount-1+clamp((now-campingSmokeStartedAt)/2500,0,1))/4
            : campingSmokingCount/4;
          campingNightProgress=campingRestFinished
            ? 1
            : clamp(setupProgress+smokingProgress*(1-setupProgress),0,1);
        }else{
          campingNightProgress=0;
        }
      }
      const meteorSequenceAge=campingMeteorSequenceStartedAt>0?now-campingMeteorSequenceStartedAt:-1;
      const meteorImpactAge=meteorSequenceAge-CAMPING_METEOR_IMPACT_OFFSET_MS;
      const meteorImpactWorld:V3=[campingOriginX+campingMeteorImpactLocalX,campingGroundY+campingGroundHeight(campingMeteorImpactLocalX,campingMeteorImpactLocalZ),campingOriginZ+campingMeteorImpactLocalZ];
      let meteorLightWorldPosition:V3=[meteorImpactWorld[0],meteorImpactWorld[1]+2.5,meteorImpactWorld[2]];
      let meteorLightStrength=0;
      if(stageRef.current==="campingCinematic"&&meteorSequenceAge>=2200&&meteorSequenceAge<CAMPING_METEOR_IMPACT_OFFSET_MS){
        const lightStart:V3=[meteorImpactWorld[0]-145,meteorImpactWorld[1]+164,meteorImpactWorld[2]+124];
        const lightControl:V3=[meteorImpactWorld[0]-70,meteorImpactWorld[1]+112,meteorImpactWorld[2]+56];
        meteorLightWorldPosition=bezierPoint3(lightStart,lightControl,[meteorImpactWorld[0],meteorImpactWorld[1]+2.4,meteorImpactWorld[2]],smooth(0,5400,meteorSequenceAge-2200));
        meteorLightStrength=0.86+Math.sin(meteorSequenceAge*0.018)*0.10;
      }else if(stageRef.current==="campingCinematic"&&meteorImpactAge>=0){
        meteorLightStrength=(0.7+1.5*(1-smooth(250,1900,meteorImpactAge)))*(1-smooth(14500,19000,meteorImpactAge));
      }
      gl.uniform3f(meteorLightPositionLocation,meteorLightWorldPosition[0],meteorLightWorldPosition[1],meteorLightWorldPosition[2]);
      gl.uniform1f(meteorLightStrengthLocation,meteorLightStrength);
      const campingWindStrength = campingStage
        ? clamp(
            0.92
              + Math.sin(elapsed * 0.23 + 0.7) * 0.17
              + Math.sin(elapsed * 0.61 + 1.9) * 0.15
              + Math.pow(Math.max(0, Math.sin(elapsed * 0.17 - 1.1)), 5) * 0.42,
            0.48,
            1.45,
          )
        : 0;
      const campingWindDirection = Math.sin(elapsed * 0.043 + 0.5) * 0.62
        + Math.sin(elapsed * 0.014 + 1.7) * 0.24;
      if(campingStage&&campingTreeShadowMesh&&Math.abs(campingNightProgress-lastCampingShadowProgress)>=0.055){
        const updatedShadows=buildCampingTreeShadows(campingTreeShadowData,campingNightProgress);
        gl.bindBuffer(gl.ARRAY_BUFFER,campingTreeShadowMesh.buffer);
        gl.bufferData(gl.ARRAY_BUFFER,updatedShadows.data(),gl.DYNAMIC_DRAW);
        campingTreeShadowMesh.count=updatedShadows.values.length/9;
        lastCampingShadowProgress=campingNightProgress;
      }
      gl.uniform1f(fogFarLocation,campingPortalDimensionActive?220.0:campingStage?470.0:238.0);
      gl.uniform3f(
        fogLocation,
        campingPortalDimensionActive?1:campingStage?mix(0.34,0.035,campingNightProgress):0.57,
        campingPortalDimensionActive?1:campingStage?mix(0.30,0.055,campingNightProgress):0.36,
        campingPortalDimensionActive?1:campingStage?mix(0.38,0.105,campingNightProgress):0.32,
      );
      gl.uniform1f(gl.getUniformLocation(program,"uCampingNightProgress"),campingStage?campingNightProgress:0);
      const carZ = campingStage ? campingOriginZ - campingProgress : elapsed < DURATION ? -elapsed * 4.1 : -DURATION * 4.1 - travelled;
      const carX = campingStage ? campingOriginX + campingPathCenter(-campingProgress) : roadCenter(carZ) + laneOffset;
      const carY = campingStage ? campingGroundY : roadHeightAt(carZ) - 0.18;
      const activeRoadHeight = carY + 0.18;
      gl.uniform3f(headlightLocation, carX, carY + 0.48, carZ - 2.08);
      const campfireEnabled=campingStage&&campingCampfireLit;
      const campfireGroundForLight=campfireEnabled?campingGroundHeight(campingCampfireX,campingCampfireZ):0;
      const campfireFlicker=campfireEnabled?1.28+Math.sin(now*0.014)*0.17+Math.sin(now*0.027+0.8)*0.085:0;
      gl.uniform3f(campfirePositionLocation,campingOriginX+campingCampfireX,campingGroundY+campfireGroundForLight+0.68,campingOriginZ+campingCampfireZ);
      gl.uniform1f(campfireStrengthLocation,campfireFlicker);
      const cabinLightingEnabled=campingStage&&stageRef.current==="campingAfterMeteor"&&sniperRadioConversationFinishedAt>0;
      const cabinPowerAge=cabinPowerCutStartedAt>0?now-cabinPowerCutStartedAt:-1;
      gl.uniform3f(cabinLightPositionLocation,
        campingOriginX+CAMPING_CABIN_ANCHOR.x-0.02,
        campingGroundY+campingGroundHeight(CAMPING_CABIN_ANCHOR.x,CAMPING_CABIN_ANCHOR.z)+1.50,
        campingOriginZ+CAMPING_CABIN_ANCHOR.z-1.15);
      let cabinLampStrength=cabinLightingEnabled?1.0:0.0;
      if(cabinPowerAge>=0){
        cabinLampStrength*=cabinPowerAge<82?1.0:cabinPowerAge<148?.16:cabinPowerAge<220?1.0:
          cabinPowerAge<292?.045:cabinPowerAge<356?.84:cabinPowerAge<424?.11:
          cabinPowerAge<488?.52:cabinPowerAge<545?.018:0.0;
        if(cabinPowerAge>=545&&!cabinBulbSoundPlayed){
          cabinBulbSoundPlayed=true;
          playCabinBulbBurst(engineAudioRef.current?.context,engineAudioRef.current?.master);
        }
      }
      gl.uniform1f(cabinLightStrengthLocation,cabinLampStrength);
      const cabinBlueRamp=cabinPowerAge>=700?smooth(700,1320,cabinPowerAge):0;
      const cabinBluePulse=.94+.06*Math.sin(now*.0061);
      const cabinBlueFade=cabinAbductionCinematicStartedAt>0?1-smooth(0,1450,now-cabinAbductionCinematicStartedAt):1;
      gl.uniform3f(cabinBlueLightPositionLocation,
        campingOriginX+CAMPING_CABIN_ANCHOR.x+4.38,
        campingGroundY+campingGroundHeight(CAMPING_CABIN_ANCHOR.x,CAMPING_CABIN_ANCHOR.z)+2.15,
        campingOriginZ+CAMPING_CABIN_ANCHOR.z-.82);
      gl.uniform1f(cabinBlueLightStrengthLocation,
        cabinLightingEnabled&&cabinPowerAge>=0?cabinBlueRamp*cabinBluePulse*cabinBlueFade*2.05:0);
      const abductionAge=cabinAbductionCinematicStartedAt>0?now-cabinAbductionCinematicStartedAt:-1;
      const abductionLightStrength=abductionAge>=0?smooth(2050,2550,abductionAge)*(1-smooth(8420,9000,abductionAge))*1.65:0;
      const crossLightX=campingOriginX+CAMPING_CROSS_LOOKOUT_ANCHOR.x+1.55;
      const crossLightZ=campingOriginZ+CAMPING_CROSS_LOOKOUT_ANCHOR.z+.10;
      const crossLightGround=campingGroundY+campingGroundHeight(CAMPING_CROSS_LOOKOUT_ANCHOR.x,CAMPING_CROSS_LOOKOUT_ANCHOR.z);
      gl.uniform3f(abductionLightPositionLocation,crossLightX,crossLightGround+6.45,crossLightZ);
      gl.uniform1f(abductionLightStrengthLocation,abductionLightStrength*1.18);

      // Choque por volumen de ambos autos: invadir el carril contrario puede terminar en accidente.
      if (crashStartedAt === 0 && elapsed >= DURATION &&
        (stageRef.current === "driving" || stageRef.current === "climbing")) {
        const collision = trafficActors.some((traffic) => {
          const span = 534;
          const raw = traffic.baseZ + elapsed * traffic.speed;
          const trafficZ = -520 + (((raw + 520) % span) + span) % span;
          // La separación lateral se mide contra el eje local de la ruta para no generar falsos choques en curvas.
          const laneOverlap = Math.abs(laneOffset + 2.15) < 1.88;
          return Math.abs(trafficZ - carZ) < 4.15 && laneOverlap;
        });
        if (collision) {
          crashStartedAt = now;
          driveSpeed = 0;
          keys.clear();
          if (document.pointerLockElement) document.exitPointerLock();
          if (engineAudioRef.current) engineAudioRef.current.stop();
          setStage("crashed");
        }
      }
      const transition = smooth(4.48, 5.95, elapsed);
      const aerialEye: V3 = [0, 38 + roadHeightAt(carZ), carZ + 13];
      const aerialTarget: V3 = [0, roadHeightAt(carZ), carZ - 1.5];
      const outsideStage = false;
      const crashAge = stageRef.current === "crashed" ? (now - crashStartedAt) / 1000 : 0;
      const crashShake = stageRef.current === "crashed" ? (1 - smooth(0, 0.72, crashAge)) * 0.055 : 0;
      const hitShake=npcImpactAt>0?(1-smooth(0,.72,(now-npcImpactAt)/1000))*.085:0;
      const shake = transition * (0.005 + driveSpeed * 0.0021) * (outsideStage ? 0 : 1) + crashShake + hitShake;
      const shakeX = Math.sin(now * 0.024) * shake;
      const shakeY = Math.sin(now * 0.039) * shake * 0.62;
      const suspensionBounce = (Math.sin(elapsed * 13.5) + Math.sin(elapsed * 22.0) * 0.32) * (driveSpeed / 5.4) * 0.018;
      const uphillGrade=campingStage?0:clamp((roadHeightAt(carZ-18)-roadHeightAt(carZ+2))/20,0,.48);
      const uphillPitch=Math.atan(uphillGrade)*.96;
      const driverEye: V3 = [carX+shakeX,activeRoadHeight+1.43+shakeY+suspensionBounce+uphillPitch*.52,carZ+.56];
      const driverTarget: V3 = elapsed < DURATION
        ? [roadCenter(carZ - 39) + laneOffset + shakeX * 0.7, roadHeightAt(carZ - 39) + 2.6 + shakeY + uphillPitch*16, carZ - 39]
        : campingStage
          ? [campingOriginX + campingPathCenter(-campingProgress - 39) + shakeX, campingGroundY + 2.78 + lookPitch * 18 + shakeY, carZ - 39]
          : [
              carX + Math.sin(lookYaw + steeringAngle) * 39 + shakeX,
              roadHeightAt(carZ - 39) + 2.6 + lookPitch * 18 + shakeY + uphillPitch*16,
              carZ + 0.56 - Math.cos(lookYaw + steeringAngle) * 39,
            ];
      const cockpitEye: V3 = [
        mix(aerialEye[0], driverEye[0], transition),
        mix(aerialEye[1], driverEye[1], transition),
        mix(aerialEye[2], driverEye[2], transition),
      ];
      const cockpitTarget: V3 = [
        mix(aerialTarget[0], driverTarget[0], transition),
        mix(aerialTarget[1], driverTarget[1], transition),
        mix(aerialTarget[2], driverTarget[2], transition),
      ];
      let eye:V3=cockpitEye;
      let target:V3=cockpitTarget;
      let fov = mix(49, 66, transition) * Math.PI / 180;
      if(stageRef.current==="campingExit" || stageRef.current==="campingOnFoot" || stageRef.current==="campingAssembly" || stageRef.current==="campingAfterMeteor"){
        const playerGround=campingPortalDimensionActive?campingPortalFloorY:campingPlayerWalkingHeight(campingPlayerX,campingPlayerZ);
        const playerWorldX=campingOriginX+campingPlayerX;
        const playerWorldY=campingGroundY+playerGround;
        const playerWorldZ=campingOriginZ+campingPlayerZ;
        const runWeight=onFootMoving?onFootRunBlend:0;
        const stepBob=(Math.abs(Math.sin(onFootStepPhase*2))*0.058+Math.sin(onFootStepPhase)*0.008)*runWeight;
        const sideSway=Math.sin(onFootStepPhase)*0.021*runWeight;
        const rightX=Math.cos(onFootYaw),rightZ=Math.sin(onFootYaw);
        const desiredEye:V3=[
          playerWorldX+rightX*sideSway,
          playerWorldY+1.58-onFootCrouchBlend*0.48+stepBob,
          playerWorldZ+rightZ*sideSway,
        ];
        const horizontalLook=Math.cos(onFootPitch);
        const desiredTarget:V3=[
          desiredEye[0]+Math.sin(onFootYaw)*horizontalLook*28,
          desiredEye[1]+Math.sin(onFootPitch)*28,
          desiredEye[2]-Math.cos(onFootYaw)*horizontalLook*28,
        ];
        if(stageRef.current==="campingExit"){
          const blend=smooth(0,1120,now-campingExitStartedAt);
          eye=[
            mix(cockpitEye[0],desiredEye[0],blend),
            mix(cockpitEye[1],desiredEye[1],blend),
            mix(cockpitEye[2],desiredEye[2],blend),
          ];
          target=[
            mix(cockpitTarget[0],desiredTarget[0],blend),
            mix(cockpitTarget[1],desiredTarget[1],blend),
            mix(cockpitTarget[2],desiredTarget[2],blend),
          ];
          fov=mix(fov,66*Math.PI/180,blend);
        }else if(stageRef.current==="campingAfterMeteor"){
          const riseProgress=smooth(0,1550,now-campingAfterMeteorStartedAt);
          eye=[
            mix(campingAfterMeteorCameraStartEye[0],desiredEye[0],riseProgress),
            mix(campingAfterMeteorCameraStartEye[1],desiredEye[1],riseProgress),
            mix(campingAfterMeteorCameraStartEye[2],desiredEye[2],riseProgress),
          ];
          target=[
            mix(campingAfterMeteorCameraStartTarget[0],desiredTarget[0],riseProgress),
            mix(campingAfterMeteorCameraStartTarget[1],desiredTarget[1],riseProgress),
            mix(campingAfterMeteorCameraStartTarget[2],desiredTarget[2],riseProgress),
          ];
          const standingFov=mix(66,70,onFootMoving?onFootRunBlend:0);
          fov=mix(62,standingFov,riseProgress)*Math.PI/180;
        }else{
          eye=desiredEye;
          target=desiredTarget;
          fov=mix(66,70,onFootMoving?onFootRunBlend:0)*Math.PI/180;
        }
        if(campingForestGreyCinematicStartedAt>0&&!campingForestGreyCinematicFinished&&campingForestGreyTree){
          const forestAge=now-campingForestGreyCinematicStartedAt;
          const treeWorldX=campingOriginX+campingForestGreyTree.x;
          const treeWorldY=campingGroundY+campingGroundHeight(campingForestGreyTree.x,campingForestGreyTree.z);
          const treeWorldZ=campingOriginZ+campingForestGreyTree.z;
          const dx=treeWorldX-eye[0],dz=treeWorldZ-eye[2];
          const horizontalDistance=Math.max(0.001,Math.hypot(dx,dz));
          const targetYaw=Math.atan2(dx,-dz);
          const yawDelta=Math.atan2(Math.sin(targetYaw-campingForestGreyStartYaw),Math.cos(targetYaw-campingForestGreyStartYaw));
          const targetPitch=Math.atan2(treeWorldY+2.08-eye[1],horizontalDistance);
          const turnProgress=clamp(forestAge/690,0,1);
          const panIn=1-Math.pow(1-turnProgress,4);
          const panOut=1-smooth(2050,2650,forestAge);
          const panBlend=clamp(panIn*panOut,0,1);
          const turnShake=1-smooth(120,920,forestAge);
          const eyeShock=smooth(700,820,forestAge)*(1-smooth(930,1050,forestAge));
          const shakeYaw=(Math.sin(forestAge*0.056)*0.026+Math.sin(forestAge*0.103+1.1)*0.008)*turnShake;
          const shakePitch=Math.sin(forestAge*0.071+0.6)*0.012*turnShake+
            Math.sin(forestAge*0.112)*0.006*eyeShock;
          const cinematicYaw=campingForestGreyStartYaw+yawDelta*panBlend+shakeYaw*panBlend;
          const cinematicPitch=mix(campingForestGreyStartPitch,targetPitch,panBlend)+shakePitch*panBlend;
          const horizontal=Math.cos(cinematicPitch);
          target=[
            eye[0]+Math.sin(cinematicYaw)*horizontal*28,
            eye[1]+Math.sin(cinematicPitch)*28,
            eye[2]-Math.cos(cinematicYaw)*horizontal*28,
          ];
          fov=mix(fov,60*Math.PI/180,panBlend*0.78);
        }
      }else if(stageRef.current==="campingResting"){
        const seatedProgress=smooth(0,2200,now-campingRestStartedAt);
        const yawDelta=Math.atan2(Math.sin(campingRestTargetYaw-campingRestStartYaw),Math.cos(campingRestTargetYaw-campingRestStartYaw));
        const seatedYaw=campingRestStartYaw+yawDelta*seatedProgress;
        const startTarget:V3=[
          campingRestStartEye[0]+Math.sin(campingRestStartYaw)*Math.cos(campingRestStartPitch)*28,
          campingRestStartEye[1]+Math.sin(campingRestStartPitch)*28,
          campingRestStartEye[2]-Math.cos(campingRestStartYaw)*Math.cos(campingRestStartPitch)*28,
        ];
        const seatedPitch=0.025;
        const seatedTarget:V3=[
          campingRestSeatEye[0]+Math.sin(seatedYaw)*Math.cos(seatedPitch)*28,
          campingRestSeatEye[1]+Math.sin(seatedPitch)*28,
          campingRestSeatEye[2]-Math.cos(seatedYaw)*Math.cos(seatedPitch)*28,
        ];
        eye=[
          mix(campingRestStartEye[0],campingRestSeatEye[0],seatedProgress),
          mix(campingRestStartEye[1],campingRestSeatEye[1],seatedProgress),
          mix(campingRestStartEye[2],campingRestSeatEye[2],seatedProgress),
        ];
        target=[mix(startTarget[0],seatedTarget[0],seatedProgress),mix(startTarget[1],seatedTarget[1],seatedProgress),mix(startTarget[2],seatedTarget[2],seatedProgress)];
        campingRestCameraYaw=seatedYaw;
        fov=66*Math.PI/180;
      }else if(stageRef.current==="campingCinematic"){
        const cinematicAge=now-campingMeteorSequenceStartedAt;
        const lift=0;
        const standEye:V3=[campingRestSeatEye[0],campingRestSeatEye[1]+0.58,campingRestSeatEye[2]];
        const impactWorld:V3=[campingOriginX+campingMeteorImpactLocalX,campingGroundY+campingGroundHeight(campingMeteorImpactLocalX,campingMeteorImpactLocalZ),campingOriginZ+campingMeteorImpactLocalZ];
        const meteorStart:V3=[impactWorld[0]-145,impactWorld[1]+164,impactWorld[2]+124];
        const meteorControl:V3=[impactWorld[0]-70,impactWorld[1]+112,impactWorld[2]+56];
        const flightProgress=smooth(0,5400,cinematicAge-2200);
        const meteorFocus=bezierPoint3(meteorStart,meteorControl,[impactWorld[0],impactWorld[1]+2.4,impactWorld[2]],flightProgress);
        const forward:V3=[Math.sin(campingRestCameraYaw),0,-Math.cos(campingRestCameraYaw)];
        const lookUp=smooth(760,2500,cinematicAge);
        const initialTarget:V3=[standEye[0]+forward[0]*27,standEye[1]+8.5+lookUp*7.5,standEye[2]+forward[2]*27];
        const trackingBlend=smooth(2150,2920,cinematicAge);
        let cinematicTarget:V3=[mix(initialTarget[0],meteorFocus[0],trackingBlend),mix(initialTarget[1],meteorFocus[1],trackingBlend),mix(initialTarget[2],meteorFocus[2],trackingBlend)];
        if(cinematicAge>=CAMPING_METEOR_IMPACT_OFFSET_MS){
          const afterImpact=smooth(CAMPING_METEOR_IMPACT_OFFSET_MS,CAMPING_METEOR_IMPACT_OFFSET_MS+1700,cinematicAge);
          const smokeFocus:V3=[impactWorld[0]+2,impactWorld[1]+25,impactWorld[2]];
          cinematicTarget=[mix(meteorFocus[0],smokeFocus[0],afterImpact),mix(meteorFocus[1],smokeFocus[1],afterImpact),mix(meteorFocus[2],smokeFocus[2],afterImpact)];
        }
        const impactAge=cinematicAge-CAMPING_METEOR_IMPACT_OFFSET_MS;
        const shakeEnvelope=impactAge>=0?(1-smooth(0,1750,impactAge))*(1-smooth(1500,2600,impactAge)):0;
        const shakeX=(Math.sin(now*0.047)*0.62+Math.sin(now*0.083)*0.18)*shakeEnvelope;
        const shakeY=Math.sin(now*0.061)*0.48*shakeEnvelope;
        eye=[mix(campingRestSeatEye[0],standEye[0],lift)+shakeX,mix(campingRestSeatEye[1],standEye[1],lift)+shakeY,standEye[2]];
        target=[cinematicTarget[0]+shakeX*0.42,cinematicTarget[1]+shakeY*0.55,cinematicTarget[2]];
        fov=mix(66,62,smooth(1200,3000,cinematicAge))*Math.PI/180;
      }
      let surgeryCameraRoll=0;
      if(surgeryJumpscareTurnStartedAt>0&&(surgeryJumpscareActive||(surgeryJumpscareFinished&&now-surgeryJumpscareRecoveryStartedAt<320))){
        const age=Math.max(0,now-surgeryJumpscareTurnStartedAt),baseYaw=surgeryJumpscarePlayerStartYaw;
        const fx=Math.sin(baseYaw),fz=-Math.cos(baseYaw),rightX=Math.cos(baseYaw),rightZ=Math.sin(baseYaw);
        const px=campingOriginX+surgeryJumpscarePlayerStartX,pz=campingOriginZ+surgeryJumpscarePlayerStartZ,gy=campingGroundY+campingPortalFloorY;
        const turn=smooth(0,245,age),violentTurn=1-Math.pow(1-turn,4),scareYaw=baseYaw+Math.PI*violentTurn;
        const lift=smooth(1450,2630,age)*.94,approach=smooth(240,1200,age),alienDistance=mix(4.8,.92,approach);
        const alienX=px-fx*alienDistance,alienZ=pz-fz*alienDistance,headLunge=smooth(2710,4180,age)*.24;
        const headTarget:V3=[alienX+fx*(.24+headLunge),gy+2.58+Math.sin(age*.004)*.018,alienZ+fz*(.24+headLunge)];
        const cameraNudge=smooth(3000,4240,age)*.16,shakeEnvelope=smooth(80,220,age)*(1-smooth(4140,4550,age));
        const shakeSide=(Math.sin(age*.061)*.075+Math.sin(age*.119+1.1)*.028)*shakeEnvelope;
        const shakeUp=(Math.sin(age*.073)*.052+Math.sin(age*.151)*.022)*shakeEnvelope;
        const eyeBase:V3=[px-fx*cameraNudge+rightX*shakeSide,gy+1.58+lift+shakeUp,pz-fz*cameraNudge+rightZ*shakeSide];
        const lookHorizontal=Math.cos(onFootPitch*.45),turnTarget:V3=[eyeBase[0]+Math.sin(scareYaw)*lookHorizontal*28,eyeBase[1]+Math.sin(onFootPitch*.45)*28,eyeBase[2]-Math.cos(scareYaw)*lookHorizontal*28];
        const faceBlend=smooth(2920,4300,age);
        eye=eyeBase;target=[mix(turnTarget[0],headTarget[0],faceBlend),mix(turnTarget[1],headTarget[1],faceBlend),mix(turnTarget[2],headTarget[2],faceBlend)];
        const kick=(1-smooth(0,190,age))*.20;eye=[eye[0]+rightX*kick,eye[1]+kick*.35,eye[2]+rightZ*kick];
        surgeryCameraRoll=(Math.sin(age*.028)*.13+Math.sin(age*.047+1.4)*.055)*shakeEnvelope+(1-smooth(0,420,age))*.12;
        fov=mix(fov,74*Math.PI/180,smooth(220,660,age)*.56);fov=mix(fov,49*Math.PI/180,faceBlend*.76);
      }
      let awakeningCameraUp:V3|null=null;
      if(campingForestAwakeningStartedAt>0&&campingForestAwakeningSceneReady&&campingAwakeningTree&&campingForestAwakeningControlsLocked){
        const age=now-campingForestAwakeningStartedAt;
        // Esta es la cámara WebGL real del jugador. Se mantiene tumbada durante los dos parpadeos.
        // La transición final reutiliza en sentido inverso la misma interpolación de 2,2 s
        // que el sistema de sentarse usa entre la cámara de pie y la cámara a la altura de la silla.
        const floorY=campingGroundY+campingWalkingHeight(campingPlayerX,campingPlayerZ);
        const playerWorldX=campingOriginX+campingPlayerX;
        const playerWorldZ=campingOriginZ+campingPlayerZ;
        const bodyYaw=campingAwakeningLookYaw;
        const bodyRightX=Math.cos(bodyYaw),bodyRightZ=Math.sin(bodyYaw);
        const bodyForwardX=Math.sin(bodyYaw),bodyForwardZ=-Math.cos(bodyYaw);

        // Fase 1: costado, a centímetros del suelo. No hay movimiento corporal durante los parpadeos.
        const lyingEye:V3=[
          playerWorldX-bodyRightX*.30+bodyForwardX*.16,
          floorY+.15,
          playerWorldZ-bodyRightZ*.30+bodyForwardZ*.16,
        ];
        // Fase 2: el jugador empuja el torso y alcanza una postura sentada.
        const seatedEye:V3=[
          playerWorldX+bodyRightX*.06-bodyForwardX*.09,
          floorY+1.02,
          playerWorldZ+bodyRightZ*.06-bodyForwardZ*.09,
        ];
        const lyingToSeated=smooth(4620,8200,age);
        const seatedPose:V3=[
          mix(lyingEye[0],seatedEye[0],lyingToSeated),
          mix(lyingEye[1],seatedEye[1],lyingToSeated),
          mix(lyingEye[2],seatedEye[2],lyingToSeated),
        ];

        // Fase 3: invertir el recorrido de sentarse ya existente (1,58 m -> 1,02 m).
        // Se conserva exactamente su interpolación lineal con smooth de 2.200 ms, pero
        // desde la altura sentada hasta la altura normal de primera persona.
        const standingEye:V3=[
          playerWorldX,
          floorY+1.58,
          playerWorldZ,
        ];
        const reverseSitProgress=smooth(0,2200,age-8200);
        eye=[
          mix(seatedPose[0],standingEye[0],reverseSitProgress),
          mix(seatedPose[1],standingEye[1],reverseSitProgress),
          mix(seatedPose[2],standingEye[2],reverseSitProgress),
        ];

        // El impulso desde el suelo también desplaza la cámara hacia delante y la estabiliza;
        // así la secuencia no se reduce a subir verticalmente.
        const pushProgress=smooth(5050,6500,age)*(1-smooth(7350,8350,age));
        const standLean=Math.sin(reverseSitProgress*Math.PI);
        eye[0]+=bodyForwardX*(pushProgress*.12+standLean*.075);
        eye[2]+=bodyForwardZ*(pushProgress*.12+standLean*.075);
        const balance=smooth(10800,15100,age);
        const breathing=(Math.sin(age*.0045)*.010+Math.sin(age*.0091+1.2)*.004)*(1-balance);
        const recoveryWobble=(Math.sin(Math.max(0,age-10400)*.0085)*.026+
          Math.sin(Math.max(0,age-11600)*.016)*.011)*(1-balance);
        eye[1]+=breathing+recoveryWobble;

        // La cabeza gira después del segundo parpadeo; el horizonte recupera su nivel poco a poco.
        const headTurn=smooth(4620,8500,age);
        const lookYaw=mix(bodyYaw-.94,bodyYaw,headTurn);
        const lyingPitch=-.24,seatedPitch=.035,standingPitch=-.075;
        const seatedPitchBlend=mix(lyingPitch,seatedPitch,lyingToSeated);
        let pitch=mix(seatedPitchBlend,standingPitch,reverseSitProgress);
        pitch+=standLean*.075+Math.sin(Math.max(0,age-10300)*.007)*.012*(1-balance);
        const horizontal=Math.cos(pitch);
        target=[
          eye[0]+Math.sin(lookYaw)*horizontal*28,
          eye[1]+Math.sin(pitch)*28,
          eye[2]-Math.cos(lookYaw)*horizontal*28,
        ];
        const rollProgress=smooth(4480,7700,age);
        const roll=1.48*(1-rollProgress)+
          Math.sin(Math.max(0,age-9800)*.0085)*.018*(1-balance);
        const cameraRightX=Math.cos(lookYaw),cameraRightZ=Math.sin(lookYaw);
        awakeningCameraUp=[
          cameraRightX*Math.sin(roll),
          Math.cos(roll),
          cameraRightZ*Math.sin(roll),
        ];
        fov=mix(68,66,lyingToSeated*.25+reverseSitProgress*.75)*Math.PI/180;
      }
      if(stageRef.current==="campingAfterMeteor"&&campingAwakeningUfoStartedAt>0&&!campingAwakeningUfoFinished){
        const ufoAge=now-campingAwakeningUfoStartedAt;
        const ufoPosition=campingAwakeningUfoPositionAt(now);
        const dx=ufoPosition[0]-eye[0],dy=ufoPosition[1]-eye[1],dz=ufoPosition[2]-eye[2];
        const desiredYaw=Math.atan2(dx,-dz);
        const desiredPitch=Math.atan2(dy,Math.max(.001,Math.hypot(dx,dz)));
        const trackingBlend=1-Math.exp(-dt*9.2);
        const yawDifference=Math.atan2(Math.sin(desiredYaw-onFootYaw),Math.cos(desiredYaw-onFootYaw));
        onFootYaw+=yawDifference*trackingBlend;
        onFootPitch=mix(onFootPitch,clamp(desiredPitch,-.38,.44),trackingBlend);
        const horizontalLook=Math.cos(onFootPitch);
        target=[
          eye[0]+Math.sin(onFootYaw)*horizontalLook*28,
          eye[1]+Math.sin(onFootPitch)*28,
          eye[2]-Math.cos(onFootYaw)*horizontalLook*28,
        ];
        if(ufoAge>=1700){
          campingAwakeningUfoFinished=true;
          if(campingAfterUfoDialogueStartedAt<=0){campingAfterUfoDialogueStartedAt=now;campingAfterUfoPlayerX=campingPlayerX;campingAfterUfoPlayerZ=campingPlayerZ;}
        }
      }
      const unzoomedFov=fov;
      if(stageRef.current==="campingAfterMeteor"&&campingAwakeningBinocularsTaken&&campingAwakeningBinocularsEquipBlend>.001){
        const zoomFov=2*Math.atan(Math.tan(unzoomedFov/2)/Math.max(2,campingAwakeningBinocularsZoom));
        fov=mix(unzoomedFov,zoomFov,campingAwakeningBinocularsEquipBlend);
      }
      if(alienShotSequenceStartedAt>0){
        const sequenceAge=now-alienShotSequenceStartedAt;
        const walkProgress=smooth(0,3970,sequenceAge);
        const alienX=mix(alienShotAlienStartX,alienShotAlienEndX,walkProgress);
        const alienZ=mix(alienShotAlienStartZ,alienShotAlienEndZ,walkProgress);
        const crawlProgress=smooth(2250,3900,sequenceAge)*1.55;
        campingPlayerX=alienShotPlayerStartX+alienShotForwardX*crawlProgress;
        campingPlayerZ=alienShotPlayerStartZ+alienShotForwardZ*crawlProgress;
        const groundY=campingGroundY+campingWalkingHeight(campingPlayerX,campingPlayerZ);
        const desiredYaw=Math.atan2(alienX-campingPlayerX,-(alienZ-campingPlayerZ));
        const yawDifference=Math.atan2(Math.sin(desiredYaw-alienShotPlayerStartYaw),Math.cos(desiredYaw-alienShotPlayerStartYaw));
        let viewYaw=alienShotPlayerStartYaw+yawDifference*smooth(0,1150,sequenceAge);
        let viewPitch=onFootPitch;
        const fall=smooth(1120,2050,sequenceAge);
        eye=[campingOriginX+campingPlayerX,groundY+mix(1.58,.49,fall),campingOriginZ+campingPlayerZ];
        const alienGroundY=campingGroundY+campingWalkingHeight(alienX,alienZ);
        const alienWorldX=campingOriginX+alienX,alienWorldY=alienGroundY,alienWorldZ=campingOriginZ+alienZ;
        const focus:V3=[alienWorldX,alienWorldY+1.06,alienWorldZ];
        const approachAudioEngine=engineAudioRef.current;
        if(approachAudioEngine)setSpatialAudioPosition(surgeryAlienVoicePannerRef.current,[alienWorldX,alienWorldY+1.12,alienWorldZ],approachAudioEngine.context);
        if(sequenceAge>=620&&!alienShotApproachVoiceStarted){
          alienShotApproachVoiceStarted=true;
          if(surgeryAlienVoiceAudioRef.current)surgeryAlienVoiceAudioRef.current.loop=true;
          startSurgeryAlienVocalization();
        }
        if(sequenceAge>=3970&&!alienShotApproachAudioStopped){
          alienShotApproachAudioStopped=true;
          for(const media of [forestGreyAppearanceAudioRef.current,surgeryAlienVoiceAudioRef.current]){
            if(media){media.pause();try{media.currentTime=0;}catch{}}
          }
          if(surgeryAlienVoiceAudioRef.current)surgeryAlienVoiceAudioRef.current.loop=false;
        }
        const focusBlend=smooth(500,1500,sequenceAge);
        const lookAhead:V3=[eye[0]+Math.sin(viewYaw)*28,eye[1]+Math.sin(onFootPitch*.35)*28,eye[2]-Math.cos(viewYaw)*28];
        target=[mix(lookAhead[0],focus[0],focusBlend),mix(lookAhead[1],focus[1],focusBlend),mix(lookAhead[2],focus[2],focusBlend)];
        const riflemanStartX=CAMPING_CROSS_LOOKOUT_ANCHOR.x+1.92;
        const riflemanStartZ=CAMPING_CROSS_LOOKOUT_ANCHOR.z+0.12;
        const riflemanWorldX=campingOriginX+riflemanStartX;
        const riflemanWorldZ=campingOriginZ+riflemanStartZ;
        const binocularAge=alienShotBinocularsStartedAt>0?now-alienShotBinocularsStartedAt:-1;
        if(binocularAge>=0&&sniperRadioConversationFinishedAt<=0){
          const desiredYaw=Math.atan2(riflemanWorldX-eye[0],-(riflemanWorldZ-eye[2]));
          const yawDelta=Math.atan2(Math.sin(desiredYaw-viewYaw),Math.cos(desiredYaw-viewYaw));
          const desiredPitch=Math.atan2((campingGroundY+campingGroundHeight(riflemanStartX,riflemanStartZ)+2.105)-eye[1],Math.max(.001,Math.hypot(riflemanWorldX-eye[0],riflemanWorldZ-eye[2])));
          const aim=smooth(0,2250,binocularAge);
          viewYaw+=yawDelta*aim;
          viewPitch=mix(viewPitch,desiredPitch,aim);
          const pitchCos=Math.cos(viewPitch);
          target=[eye[0]+Math.sin(viewYaw)*pitchCos*34,eye[1]+Math.sin(viewPitch)*34,eye[2]-Math.cos(viewYaw)*pitchCos*34];
        }
        const standUpAge=alienShotStandUpStartedAt>0?now-alienShotStandUpStartedAt:-1;
        const standUpProgress=standUpAge>=0?smooth(0,1480,standUpAge):0;
        if(standUpAge>=0){
          const yawDelta=Math.atan2(
            Math.sin(alienShotPlayerStartYaw-alienShotStandUpFromYaw),
            Math.cos(alienShotPlayerStartYaw-alienShotStandUpFromYaw),
          );
          viewYaw=alienShotStandUpFromYaw+yawDelta*standUpProgress;
          viewPitch=mix(alienShotStandUpFromPitch,-0.025,standUpProgress);
          const pitchCos=Math.cos(viewPitch);
          const riseBob=Math.sin(standUpProgress*Math.PI)*0.026;
          const settleSway=Math.sin(standUpAge*0.014)*0.010*(1-standUpProgress);
          eye=[
            campingOriginX+campingPlayerX,
            groundY+mix(0.49,1.58,standUpProgress)+riseBob+settleSway,
            campingOriginZ+campingPlayerZ,
          ];
          target=[
            eye[0]+Math.sin(viewYaw)*pitchCos*28,
            eye[1]+Math.sin(viewPitch)*28,
            eye[2]-Math.cos(viewYaw)*pitchCos*28,
          ];
        }
        const roll=binocularAge>=0?0:smooth(1100,1880,sequenceAge)*.58*(1-smooth(2500,3200,sequenceAge));
        awakeningCameraUp=[Math.cos(viewYaw)*Math.sin(roll),Math.cos(roll),Math.sin(viewYaw)*Math.sin(roll)];
        fov=72*Math.PI/180;
        if(binocularAge>=0&&campingAwakeningBinocularsEquipBlend>.001){
          const aimedFov=2*Math.atan(Math.tan(fov/2)/Math.max(2,campingAwakeningBinocularsZoom));
          fov=mix(fov,aimedFov,campingAwakeningBinocularsEquipBlend);
        }
        if(standUpAge>=0)fov=mix(fov,66*Math.PI/180,standUpProgress);
        if(alienShotSequenceFinishedAt>0&&alienShotBinocularsStartedAt<=0&&now-alienShotSequenceFinishedAt>=620){
          alienShotBinocularsStartedAt=now;
          const focusDx=CAMPING_CROSS_LOOKOUT_ANCHOR.x+1.92-campingPlayerX;
          const focusDz=CAMPING_CROSS_LOOKOUT_ANCHOR.z+.12-campingPlayerZ;
          const focusDistance=Math.max(.001,Math.hypot(focusDx,focusDz));
          alienShotRiflemanSideX=-focusDz/focusDistance;
          alienShotRiflemanSideZ=focusDx/focusDistance;
          campingAwakeningBinocularsEquipped=true;
          campingAwakeningBinocularsZoom=2;
          campingAwakeningBinocularsZoomTarget=8;
          campingAwakeningSkyObservationMs=0;
          playCampingBinocularZoomSound(1);
        }
        const riflemanAimBlend=smooth(2050,3600,sequenceAge);
        const riflemanRunBlend=0;
        const riflemanX=riflemanStartX;
        const riflemanZ=riflemanStartZ;
        const riflemanY=campingGroundY+campingGroundHeight(riflemanStartX,riflemanStartZ)+0.625;
        const riflemanOpacity=smooth(420,1220,sequenceAge);
        if(alienShotSequenceFinishedAt>0&&alienShotSequenceFinaleAt<=0&&now-alienShotSequenceFinishedAt>=3150)alienShotSequenceFinaleAt=now;
        if(alienShotSequenceFinaleAt>0&&!alienShotHorrorAmbienceStopStarted){
          alienShotHorrorAmbienceStopStarted=true;
          stopAlienShotHorrorAmbience(1.8);
        }
        if(alienShotSequenceFinaleAt>0&&campingAwakeningRadioTaken&&sniperRadioIncomingPromptStartedAt<=0){
          sniperRadioIncomingPromptStartedAt=now;
          playWalkieIncomingCall();
        }
        let phase:"walk"|"hit"|"done"="walk";
        if(sequenceAge>=3970&&alienShotSequenceShotAt<=0){
          alienShotSequenceShotAt=now;
          const shooterX=CAMPING_CROSS_LOOKOUT_ANCHOR.x+1.92;
          const shooterZ=CAMPING_CROSS_LOOKOUT_ANCHOR.z+0.12;
          const shooterY=campingGroundY+campingGroundHeight(shooterX,shooterZ)+0.625;
          const shooterWorldX=campingOriginX+shooterX;
          const shooterWorldZ=campingOriginZ+shooterZ;
          const towardPlayerX=campingPlayerX-shooterX,towardPlayerZ=campingPlayerZ-shooterZ;
          const shooterYaw=Math.atan2(towardPlayerX,towardPlayerZ);
          const muzzleX=shooterWorldX+Math.sin(shooterYaw)*1.12;
          const muzzleY=shooterY+1.32;
          const muzzleZ=shooterWorldZ+Math.cos(shooterYaw)*1.12;
          const audio=engineAudioRef.current;
          if(audio){
            const context=audio.context,at=context.currentTime;
            if(context.state!=="running")void context.resume().catch(()=>{});
            try{
              const panner=context.createPanner();
              panner.panningModel="HRTF";panner.distanceModel="inverse";
              panner.refDistance=8;panner.maxDistance=650;panner.rolloffFactor=.16;
              panner.positionX.setValueAtTime(muzzleX,at);
              panner.positionY.setValueAtTime(muzzleY,at);
              panner.positionZ.setValueAtTime(muzzleZ,at);

              const bus=context.createGain();bus.gain.value=1;
              const compressor=context.createDynamicsCompressor();
              compressor.threshold.value=-17;compressor.knee.value=8;compressor.ratio.value=5;
              compressor.attack.value=.003;compressor.release.value=.28;
              bus.connect(compressor);compressor.connect(audio.master);

              const dry=context.createGain();
              dry.gain.value=5.6;
              panner.connect(dry);dry.connect(bus);

              const echoBands=[
                {delayTime:.24,level:.58,lowpassHz:3200},
                {delayTime:.54,level:.42,lowpassHz:2300},
                {delayTime:.92,level:.29,lowpassHz:1580},
                {delayTime:1.28,level:.18,lowpassHz:980}
              ] as const;
              const reverb=context.createConvolver();
              const impulseDuration=2.65,impulseFrames=Math.max(1,Math.floor(context.sampleRate*impulseDuration));
              const impulse=context.createBuffer(2,impulseFrames,context.sampleRate);
              for(let channel=0;channel<2;channel++){
                const impulseData=impulse.getChannelData(channel);
                for(let index=0;index<impulseData.length;index++){
                  const decay=Math.pow(1-index/impulseData.length,2.45);
                  impulseData[index]=(Math.random()*2-1)*decay*.16;
                }
                const reflections=[.18,.39,.69,1.08,1.53,2.02,2.38];
                reflections.forEach((seconds,index)=>{
                  const atIndex=Math.min(impulseData.length-1,Math.floor(seconds*context.sampleRate));
                  impulseData[atIndex]=(impulseData[atIndex]??0)+(channel===index%2?1:-1)*(.16-index*.014);
                });
              }
              reverb.buffer=impulse;
              const reverbFilter=context.createBiquadFilter();
              reverbFilter.type="lowpass";reverbFilter.frequency.value=2850;reverbFilter.Q.value=.42;
              const reverbGain=context.createGain();reverbGain.gain.value=.23;
              panner.connect(reverb);reverb.connect(reverbFilter);reverbFilter.connect(reverbGain);reverbGain.connect(bus);
              const echoFilters:any[]=[];
              const echoDelays:any[]=[];
              const echoGains:any[]=[];
              echoBands.forEach(({delayTime,level,lowpassHz})=>{
                const delay=context.createDelay(1.6);
                const filter=context.createBiquadFilter();
                const gain=context.createGain();
                delay.delayTime.value=delayTime;
                filter.type="lowpass";filter.frequency.value=lowpassHz;filter.Q.value=.55;
                gain.gain.value=level;
                panner.connect(delay);delay.connect(filter);filter.connect(gain);gain.connect(bus);
                echoDelays.push(delay);echoFilters.push(filter);echoGains.push(gain);
              });

              const cleanup=()=>{
                window.setTimeout(()=>{
                  try{
                    panner.disconnect();dry.disconnect();bus.disconnect();compressor.disconnect();
                    echoDelays.forEach(node=>node.disconnect());
                    echoFilters.forEach(node=>node.disconnect());
                    echoGains.forEach(node=>node.disconnect());
                    reverb.disconnect();reverbFilter.disconnect();reverbGain.disconnect();
                  }catch{}
                },3500);
              };

              const shotBuffer=crossRifleShotAudioBufferRef.current;
              if(shotBuffer){
                const source=context.createBufferSource();
                source.buffer=shotBuffer;
                source.connect(panner);
                source.onended=()=>{try{source.disconnect();}catch{}cleanup();};
                source.start(at);
              }else{
                // No se reproduce un sonido alternativo: evita que vuelva el disparo anterior.
                cleanup();
                console.warn("disparo.mp3 todavía no está disponible; se conserva el momento del disparo sin duplicar audio");
              }
            }catch(error){console.warn("No se pudo reproducir el disparo del rifle desde la cruz",error);}
          }
        }
        if(alienShotSequenceShotAt>0&&now-alienShotSequenceShotAt>=3618&&alienShotSequenceFinishedAt<=0)alienShotSequenceFinishedAt=now;
        if(alienShotSequenceShotAt>0){const impactAge=now-alienShotSequenceShotAt;phase=impactAge>=230?(impactAge>=3618?"done":"hit"):"walk";}
        const shooterYaw=Math.atan2(campingPlayerX-riflemanStartX,campingPlayerZ-riflemanStartZ);
        const muzzleFrom:V3=[riflemanWorldX+Math.sin(shooterYaw)*1.12,campingGroundY+campingGroundHeight(riflemanStartX,riflemanStartZ)+1.945,riflemanWorldZ+Math.cos(shooterYaw)*1.12];
        alienShotSequenceRef.current={
          active:true,id:alienShotSequenceId,phase,
          position:[alienWorldX,alienWorldY,alienWorldZ],
          yaw:Math.atan2(campingPlayerX-alienX,campingPlayerZ-alienZ),scale:.96,
          shotAt:alienShotSequenceShotAt,bulletFrom:muzzleFrom,bulletTo:[alienWorldX,alienWorldY+1.38,alienWorldZ],
          riflemanVisible:true,
          riflemanPosition:[campingOriginX+riflemanX,riflemanY,campingOriginZ+riflemanZ],
          riflemanYaw:shooterYaw,
          riflemanRunBlend,riflemanAimBlend,riflemanRunPhase:0,
          riflemanOpacity,
        };
        if(standUpAge>=1480){
          onFootYaw=alienShotPlayerStartYaw;
          onFootPitch=-0.025;
          onFootMoving=false;onFootRunBlend=0;onFootCrouchBlend=0;onFootCameraLean=0;
          alienShotSequenceStartedAt=0;
          alienShotSequenceCompleted=true;
          alienShotBinocularsStartedAt=0;
          alienShotStandUpStartedAt=0;
          alienShotSequenceRef.current.active=false;
          alienShotCameraStateRef.current=null;
        }
      }

      if(stageRef.current==="campingAfterMeteor"&&cabinExitedAfterPowerCutAt>0&&
        cabinAbductionCinematicStartedAt<=0&&!cabinAbductionCinematicFinished&&
        now-cabinExitedAfterPowerCutAt>=6000&&
        !(Math.abs(campingPlayerX-CAMPING_CABIN_ANCHOR.x)<3.28&&Math.abs(campingPlayerZ-CAMPING_CABIN_ANCHOR.z)<3.28)){
        cabinAbductionCinematicStartedAt=now;
        cabinAbductionCameraReady=false;cabinAbductionBeamSoundPlayed=false;cabinAbductionDepartureSoundPlayed=false;
        cabinAbductionSniperYaw=alienShotSequenceRef.current.riflemanYaw||
          Math.atan2(campingPlayerX-(CAMPING_CROSS_LOOKOUT_ANCHOR.x+1.92),
            campingPlayerZ-(CAMPING_CROSS_LOOKOUT_ANCHOR.z+.12));
        cabinAbductionHumStop=startCrossAbductionHum(engineAudioRef.current?.context,engineAudioRef.current?.master);
        if(document.pointerLockElement===canvas)document.exitPointerLock();
        keys.clear();resetMobileTouchControls();
        onFootMoving=false;onFootRunBlend=0;onFootCrouchBlend=0;onFootCameraLean=0;
        activeCampingPrompt="none";setCampingPrompt("none");setFlashlightHintVisible(false);
        setCabinAbductionActive(true);
        for(const element of [campingCabinDoorHintRef.current,cabinResearchPhotoHintRef.current,cabinNoteHintRef.current,
          campingBinocularsPickupHintRef.current,sniperRadioIncomingPromptRef.current,sniperRadioDialogueRef.current,
          campingAwakeningDialogueRef.current,campingAwakeningDiscoveryDialogueRef.current,
          campingAwakeningContinueRef.current,campingBinocularsOverlayRef.current]){
          if(element){element.style.visibility="hidden";element.style.opacity="0";}
        }
        if(gameHudRef.current)gameHudRef.current.style.visibility="hidden";
        if(radioPanelRef.current)radioPanelRef.current.style.visibility="hidden";
      }
      if(cabinAbductionCinematicStartedAt>0&&!cabinAbductionCinematicFinished){
        const age=now-cabinAbductionCinematicStartedAt;
        const sniperX=CAMPING_CROSS_LOOKOUT_ANCHOR.x+1.92;
        const sniperZ=CAMPING_CROSS_LOOKOUT_ANCHOR.z+.12;
        const sniperGround=campingGroundY+campingGroundHeight(sniperX,sniperZ);
        const sniperWorldPosition:V3=[campingOriginX+sniperX,sniperGround+.625,campingOriginZ+sniperZ];
        if(!cabinAbductionCameraReady){
          cabinAbductionCameraStartEye=[eye[0],eye[1],eye[2]];
          cabinAbductionCameraStartYaw=onFootYaw;cabinAbductionCameraStartPitch=onFootPitch;
          cabinAbductionCameraReady=true;
        }
        const crossWorldX=campingOriginX+CAMPING_CROSS_LOOKOUT_ANCHOR.x;
        const crossWorldZ=campingOriginZ+CAMPING_CROSS_LOOKOUT_ANCHOR.z;
        const focusY=sniperGround+7.55;
        const deltaX=crossWorldX-cabinAbductionCameraStartEye[0],deltaZ=crossWorldZ-cabinAbductionCameraStartEye[2];
        const horizontalDistance=Math.max(.001,Math.hypot(deltaX,deltaZ));
        const desiredYaw=Math.atan2(deltaX,-deltaZ);
        const desiredPitch=Math.atan2(focusY-cabinAbductionCameraStartEye[1],horizontalDistance);
        const pan=smooth(0,2200,age);
        const yawDelta=Math.atan2(Math.sin(desiredYaw-cabinAbductionCameraStartYaw),Math.cos(desiredYaw-cabinAbductionCameraStartYaw));
        onFootYaw=cabinAbductionCameraStartYaw+yawDelta*pan;
        onFootPitch=mix(cabinAbductionCameraStartPitch,desiredPitch,pan);
        eye=[cabinAbductionCameraStartEye[0],cabinAbductionCameraStartEye[1],cabinAbductionCameraStartEye[2]];
        const pitchCos=Math.cos(onFootPitch);
        target=[
          eye[0]+Math.sin(onFootYaw)*pitchCos*36,
          eye[1]+Math.sin(onFootPitch)*36,
          eye[2]-Math.cos(onFootYaw)*pitchCos*36,
        ];
        fov=mix(fov,34*Math.PI/180,smooth(280,2100,age));

        const liftProgress=smooth(3750,8200,age);
        const lift=liftProgress*8.55+Math.sin(age*.0062)*.055*liftProgress;
        const sniperFade=1-smooth(8120,8830,age);
        const sniperSideRoll=smooth(3020,7850,age)*.92;
        alienShotSequenceRef.current={
          active:true,id:alienShotSequenceId+777,phase:"done",
          position:[0,0,0],yaw:0,scale:1,shotAt:0,
          bulletFrom:[0,0,0],bulletTo:[0,0,0],
          riflemanVisible:true,riflemanPosition:sniperWorldPosition,
          riflemanYaw:cabinAbductionSniperYaw,riflemanRunBlend:0,riflemanAimBlend:1,
          riflemanRunPhase:0,riflemanOpacity:sniperFade,riflemanOnly:true,riflemanLiftY:lift,
          riflemanRoll:sniperSideRoll,
        };
        if(age>=2050&&!cabinAbductionBeamSoundPlayed){
          cabinAbductionBeamSoundPlayed=true;playCrossAbductionBeam(engineAudioRef.current?.context,engineAudioRef.current?.master);
        }
        if(age>=9140&&!cabinAbductionDepartureSoundPlayed){
          cabinAbductionDepartureSoundPlayed=true;playCrossAbductionDeparture(engineAudioRef.current?.context,engineAudioRef.current?.master);
        }
        if(age>=10350){
          cabinAbductionCinematicFinished=true;
          cabinAbductionHumStop?.();cabinAbductionHumStop=null;
          alienShotSequenceRef.current.active=false;alienShotCameraStateRef.current=null;
          setCabinAbductionActive(false);
          if(gameHudRef.current)gameHudRef.current.style.visibility="";
          if(radioPanelRef.current)radioPanelRef.current.style.visibility="";
          if(cabinAbductionPointerLockWasActive){
            const requestLock=(canvas as HTMLCanvasElement&{requestPointerLock?:()=>void|Promise<void>}).requestPointerLock;
            if(requestLock){
              try{
                const lockResult=requestLock.call(canvas);
                if(lockResult&&typeof(lockResult as Promise<void>).catch==="function")void(lockResult as Promise<void>).catch(()=>{pointerLockFallback=true;});
              }catch{pointerLockFallback=true;}
            }else pointerLockFallback=true;
          }
          cabinAbductionPointerLockWasActive=false;
        }
      }

      const cabinCrossDialogueAge=cabinAbductionCinematicStartedAt>0?now-cabinAbductionCinematicStartedAt:-1;
      const cabinCrossDialogueOpacity=cabinCrossDialogueAge>=0
        ?smooth(820,1080,cabinCrossDialogueAge)*(1-smooth(2850,3250,cabinCrossDialogueAge)):0;
      if(cabinCrossDialogueRef.current){
        cabinCrossDialogueRef.current.style.visibility=cabinCrossDialogueOpacity>.005?"visible":"hidden";
        cabinCrossDialogueRef.current.style.opacity=String(cabinCrossDialogueOpacity);
      }
      if(cabinCrossDialogueAge>=1000&&!cabinCrossDialogueVoicePlayed){
        cabinCrossDialogueVoicePlayed=true;
        if(typeof window!=="undefined"&&typeof SpeechSynthesisUtterance!=="undefined"&&"speechSynthesis" in window){
          try{
            const synth=window.speechSynthesis;
            synth.cancel();
            const utterance=new SpeechSynthesisUtterance("Dios mío...");
            utterance.lang="es-AR";utterance.rate=.94;utterance.pitch=1.0;utterance.volume=.82;
            const voices=synth.getVoices();
            const spanishVoice=voices.find(voice=>voice.lang.toLowerCase().startsWith("es-ar"))??
              voices.find(voice=>voice.lang.toLowerCase().startsWith("es"));
            if(spanishVoice)utterance.voice=spanishVoice;
            synth.speak(utterance);
          }catch(error){console.warn("No se pudo reproducir la frase del protagonista",error);}
        }
      }

      const projection = perspective(fov, width / height, 0.1, 520);
      const runRoll=onFootMoving?Math.sin(onFootStepPhase)*0.015*onFootRunBlend:0;
      const cameraLean=onFootMoving?onFootCameraLean:0;
      const scareViewYaw=surgeryJumpscareTurnStartedAt>0?surgeryJumpscarePlayerStartYaw+Math.PI:onFootYaw;
      const cameraUp: V3 = awakeningCameraUp??[
        Math.sin(now * 0.021) * shake * 0.16 + runRoll + cameraLean + Math.cos(scareViewYaw)*surgeryCameraRoll,
        1,
        Math.sin(now * 0.017) * shake * 0.12 - runRoll + Math.sin(scareViewYaw)*surgeryCameraRoll,
      ];
      if(alienShotSequenceStartedAt>0||(cabinAbductionCinematicStartedAt>0&&!cabinAbductionCinematicFinished)){
        alienShotCameraStateRef.current={eye:[eye[0],eye[1],eye[2]],target:[target[0],target[1],target[2]],up:[cameraUp[0],cameraUp[1],cameraUp[2]],fov:fov*180/Math.PI,aspect:width/height};
      }else{
        alienShotCameraStateRef.current=null;
        alienShotSequenceRef.current.active=false;
      }
      const view = lookAt(eye, target, cameraUp);
      const viewProjection = multiply(projection, view);

      const cabinResearchActive=stageRef.current==="campingAfterMeteor"&&
        sniperRadioConversationFinishedAt>0&&!campingPortalDimensionActive&&!pausedRef.current&&
        cabinPhotoInspectRef.current===null&&cabinNoteInspectRef.current===false&&
        Math.abs(campingPlayerX-CAMPING_CABIN_ANCHOR.x)<3.28&&
        Math.abs(campingPlayerZ-CAMPING_CABIN_ANCHOR.z)<3.28;
      if(cabinResearchActive){
        const cabinBase=campingGroundHeight(CAMPING_CABIN_ANCHOR.x,CAMPING_CABIN_ANCHOR.z);
        const backZ=CAMPING_CABIN_ANCHOR.z-CAMPING_CABIN_HALF_DEPTH;
        const wallZ=campingOriginZ+backZ+CABIN_RESEARCH_WALL_PLANE_OFFSET;
        const viewport={width:measuredCanvasWidth,height:measuredCanvasHeight,left:measuredCanvasLeft,top:measuredCanvasTop};
        const rootBounds=gameRootRef.current?.getBoundingClientRect()??{left:0,top:0};
        for(let index=0;index<CABIN_RESEARCH_PHOTOS.length;index++){
          const photo=CABIN_RESEARCH_PHOTOS[index]!;
          const centerX=campingOriginX+CAMPING_CABIN_ANCHOR.x+photo.x;
          const centerY=campingGroundY+cabinBase+photo.y;
          const corners:CabinProjectedQuad=[
            [centerX-photo.width*.5,centerY+photo.height*.5,wallZ],
            [centerX+photo.width*.5,centerY+photo.height*.5,wallZ],
            [centerX+photo.width*.5,centerY-photo.height*.5,wallZ],
            [centerX-photo.width*.5,centerY-photo.height*.5,wallZ],
          ];
          const photoCenter:V3=[photo.x,photo.y,-CAMPING_CABIN_HALF_DEPTH+CABIN_RESEARCH_WALL_PLANE_OFFSET];
          const eyeInCabin:V3=[
            eye[0]-(campingOriginX+CAMPING_CABIN_ANCHOR.x),
            eye[1]-(campingGroundY+cabinBase),
            eye[2]-(campingOriginZ+CAMPING_CABIN_ANCHOR.z),
          ];
          const photoBlocked=cabinPhotoRayHitsFurniture(eyeInCabin,photoCenter);
          const photoElement=cabinResearchPhotoElementsRef.current[index]??null;
          if(photoBlocked&&photoElement){
            photoElement.style.visibility="hidden";
            photoElement.style.opacity="0";
          }else{
            projectCabinWallElement(photoElement,viewProjection,viewport,rootBounds,corners,176,132);
          }
        }
        const phrasePlaneZ=wallZ+0.003;
        const phraseLayouts=[
          {x:0,y:2.56,width:3.75,height:0.28,cssWidth:520,cssHeight:40},
          {x:0,y:0.48,width:5.55,height:0.27,cssWidth:760,cssHeight:40},
        ] as const;
        for(let index=0;index<phraseLayouts.length;index++){
          const phrase=phraseLayouts[index]!;
          const centerX=campingOriginX+CAMPING_CABIN_ANCHOR.x+phrase.x;
          const centerY=campingGroundY+cabinBase+phrase.y;
          const corners:CabinProjectedQuad=[
            [centerX-phrase.width*.5,centerY+phrase.height*.5,phrasePlaneZ],
            [centerX+phrase.width*.5,centerY+phrase.height*.5,phrasePlaneZ],
            [centerX+phrase.width*.5,centerY-phrase.height*.5,phrasePlaneZ],
            [centerX-phrase.width*.5,centerY-phrase.height*.5,phrasePlaneZ],
          ];
          projectCabinWallElement(
            cabinResearchPhraseElementsRef.current[index]??null,
            viewProjection,viewport,rootBounds,corners,phrase.cssWidth,phrase.cssHeight,
          );
        }

        activeCabinNote=Math.hypot(
          campingPlayerX-(CAMPING_CABIN_ANCHOR.x+CABIN_NOTE_LOCAL_POSITION.x),
          campingPlayerZ-(CAMPING_CABIN_ANCHOR.z+CABIN_NOTE_LOCAL_POSITION.z),
        )<=CABIN_NOTE_INTERACTION_RADIUS;
        activeCabinResearchPhoto=-1;
        if(cabinPhotoInspectRef.current===null&&!activeCabinNote){
          const rayDirection=norm(sub(target,eye));
          if(Math.abs(rayDirection[2])>0.0001){
            const distanceToWall=(wallZ-eye[2])/rayDirection[2];
            if(distanceToWall>0){
              const hitX=eye[0]+rayDirection[0]*distanceToWall-
                (campingOriginX+CAMPING_CABIN_ANCHOR.x);
              const hitY=eye[1]+rayDirection[1]*distanceToWall-
                (campingGroundY+cabinBase);
              for(let index=0;index<CABIN_RESEARCH_PHOTOS.length;index++){
                const photo=CABIN_RESEARCH_PHOTOS[index]!;
                if(Math.abs(hitX-photo.x)<=photo.width*.5&&Math.abs(hitY-photo.y)<=photo.height*.5){
                  activeCabinResearchPhoto=index;
                  break;
                }
              }
            }
          }
        }
      }else{
        activeCabinNote=false;
        activeCabinResearchPhoto=-1;
        for(const element of cabinResearchPhotoElementsRef.current){
          if(element){element.style.visibility="hidden";element.style.opacity="0";}
        }
        for(const element of cabinResearchPhraseElementsRef.current){
          if(element){element.style.visibility="hidden";element.style.opacity="0";}
        }
      }
      if(cabinResearchPhotoHintRef.current){
        const hintVisible=cabinResearchActive&&activeCabinResearchPhoto>=0&&cabinPhotoInspectRef.current===null&&!activeCabinNote;
        cabinResearchPhotoHintRef.current.style.visibility=hintVisible?"visible":"hidden";
        cabinResearchPhotoHintRef.current.style.opacity=hintVisible?"1":"0";
      }
      if(cabinNoteHintRef.current){
        const hintVisible=cabinResearchActive&&activeCabinNote&&cabinNoteInspectRef.current===false;
        cabinNoteHintRef.current.style.visibility=hintVisible?"visible":"hidden";
        cabinNoteHintRef.current.style.opacity=hintVisible?"1":"0";
      }
      const injuredAlienFrame = injuredAlienFrameRef.current;
      injuredAlienFrame.visible = stageRef.current === "campingAfterMeteor" &&
        !campingPortalDimensionActive && !campingForestAwakeningSceneReady;
      if (injuredAlienFrame.visible) {
        injuredAlienFrame.position = [
          campingOriginX + campingAlienX,
          campingGroundY + campingGroundHeight(campingAlienX, campingAlienZ) + 0.012,
          campingOriginZ + campingAlienZ,
        ];
        injuredAlienFrame.yaw = campingAlienYaw;
        // Referencias locales exclusivas para validar el arrastre del alien herido.
        injuredAlienFrame.origin[0] = campingOriginX;
        injuredAlienFrame.origin[1] = campingOriginZ;
        injuredAlienFrame.shipPosition[0] = campingAlienShipX;
        injuredAlienFrame.shipPosition[1] = campingAlienShipZ;
        injuredAlienFrame.shipYaw = campingAlienShipYaw;
        injuredAlienFrame.treeOccluders = campingTreeShadowData;
        injuredAlienFrame.obstacles = campingObstacles;
        injuredAlienFrame.alienObstacles = campingAlienObstacles;
        injuredAlienFrame.groundHeightAt = (localX, localZ) =>
          campingGroundY + campingGroundHeight(localX, localZ) + 0.012;
      }
      injuredAlienFrame.projection = projection;
      injuredAlienFrame.view = view;
      injuredAlienFrame.deltaSeconds = dt;
      injuredAlienFrame.frameId += 1;
      let motionBlurInverseForFrame: Float32Array | null = null;
      let motionBlurLagViewProjection: Float32Array | null = null;
      let motionBlurFallbackVelocity: [number, number] = [0, 0];
      let postMotionBlurFlashlightHandModel: Float32Array | null = null;
      let postMotionBlurFlashlightBeamModel: Float32Array | null = null;
      let postMotionBlurFlashlightBeamOpacity = 0;
      if (motionBlurSceneTargetActive && motionBlurPipeline) {
        let resetLagCamera = !motionBlurLagEye || !motionBlurLagTarget || !motionBlurLagUp;
        if (!resetLagCamera && motionBlurLagEye && motionBlurLagTarget) {
          const eyeGap = Math.hypot(eye[0]-motionBlurLagEye[0],eye[1]-motionBlurLagEye[1],eye[2]-motionBlurLagEye[2]);
          const currentForward = norm(sub(target, eye));
          const lagForward = norm(sub(motionBlurLagTarget, motionBlurLagEye));
          const angleGap = Math.acos(clamp(dot(currentForward, lagForward), -1, 1));
          if (eyeGap > 18 || angleGap > 1.15) resetLagCamera = true;
        }
        if (resetLagCamera) {
          motionBlurLagEye = [...eye];
          motionBlurLagTarget = [...target];
          motionBlurLagUp = [...cameraUp];
          motionBlurLagFov = fov;
        }
        const lagProjection = perspective(motionBlurLagFov, width / height, 0.1, 520);
        const lagView = lookAt(motionBlurLagEye!, motionBlurLagTarget!, motionBlurLagUp!);
        motionBlurLagViewProjection = multiply(lagProjection, lagView);
        motionBlurInverseForFrame = invertMatrix4(viewProjection);
        const referencePoint = add(eye, scale(norm(sub(target, eye)), 22));
        const currentReferenceUv = projectPointToUv(referencePoint, viewProjection);
        const lagReferenceUv = projectPointToUv(referencePoint, motionBlurLagViewProjection);
        if (currentReferenceUv && lagReferenceUv) {
          motionBlurFallbackVelocity = [
            currentReferenceUv[0] - lagReferenceUv[0],
            currentReferenceUv[1] - lagReferenceUv[1],
          ];
        }
      } else {
        motionBlurLagEye = null;
        motionBlurLagTarget = null;
        motionBlurLagUp = null;
        motionBlurLagFov = 0;
      }
      const flashlightForward = norm(sub(target, eye));
      const flashlightRight = norm(cross(flashlightForward, [0,1,0]));
      const flashlightUp = norm(cross(flashlightRight, flashlightForward));
      const spatialAudioEngine=engineAudioRef.current;
      if(spatialAudioEngine&&spatialAudioEngine.context.state==="running"){
        const listener=spatialAudioEngine.context.listener,audioNow=spatialAudioEngine.context.currentTime;
        listener.positionX.setTargetAtTime(eye[0],audioNow,0.08);
        listener.positionY.setTargetAtTime(eye[1],audioNow,0.08);
        listener.positionZ.setTargetAtTime(eye[2],audioNow,0.08);
        listener.forwardX.setTargetAtTime(flashlightForward[0],audioNow,0.08);
        listener.forwardY.setTargetAtTime(flashlightForward[1],audioNow,0.08);
        listener.forwardZ.setTargetAtTime(flashlightForward[2],audioNow,0.08);
        listener.upX.setTargetAtTime(0,audioNow,0.08);
        listener.upY.setTargetAtTime(1,audioNow,0.08);
        listener.upZ.setTargetAtTime(0,audioNow,0.08);
      }
      const flashlightBasis = new Float32Array([
        flashlightRight[0],flashlightRight[1],flashlightRight[2],0,
        flashlightUp[0],flashlightUp[1],flashlightUp[2],0,
        flashlightForward[0],flashlightForward[1],flashlightForward[2],0,
        0,0,0,1,
      ]);
      const flashlightHandSway = stageRef.current==="campingAfterMeteor"
        ? (onFootMoving ? Math.sin(onFootStepPhase)*0.025*(0.7+onFootRunBlend*0.9) : Math.sin(now*0.0017)*0.006) : 0;
      const flashlightHandLift = stageRef.current==="campingAfterMeteor"
        ? (onFootMoving ? Math.abs(Math.sin(onFootStepPhase*2))*0.014*(0.6+onFootRunBlend) : Math.sin(now*0.00135)*0.006) : 0;
      const flashlightHandOrigin = add(eye,add(scale(flashlightRight,0.025+flashlightHandSway),add(scale(flashlightUp,-0.055+flashlightHandLift),scale(flashlightForward,0.34))));
      const flashlightLensPosition = add(flashlightHandOrigin,add(scale(flashlightRight,0.30),add(scale(flashlightUp,-0.33),scale(flashlightForward,1.145))));
      const flashlightActive = stageRef.current==="campingAfterMeteor" && flashlightEnabledRef.current;
      const flashlightActivationBlend=flashlightActive
        ? (flashlightActivationStartedAt>0?smooth(0,460,now-flashlightActivationStartedAt):1)
        : 0;
      gl.uniform3f(flashlightPositionLocation,flashlightLensPosition[0],flashlightLensPosition[1],flashlightLensPosition[2]);
      gl.uniform3f(flashlightDirectionLocation,flashlightForward[0],flashlightForward[1],flashlightForward[2]);
      gl.uniform1f(flashlightStrengthLocation,flashlightActivationBlend);
      gl.uniform3f(cameraPositionLocation, eye[0], eye[1], eye[2]);
      const identity = translation(0, 0, 0);
      if(campingStage){
        if(campingApproachMesh){
          const campingModel=translation(campingOriginX,campingGroundY,campingOriginZ);
          // La malla del paisaje se dibuja como superficie opaca y con escritura de profundidad activa.
          gl.disable(gl.BLEND);
          gl.depthMask(true);
          bindMesh(gl,program,campingApproachMesh,viewProjection,view,campingModel);
        }
        if(campingTreeCanopyMesh){
          const canopyModel=translation(campingOriginX,campingGroundY,campingOriginZ);
          const abductionWindAge=cabinAbductionCinematicStartedAt>0
            ?now-cabinAbductionCinematicStartedAt:-1;
          const abductionWindStrength=abductionWindAge>=0
            ?smooth(1050,2250,abductionWindAge)*(1-smooth(10000,10350,abductionWindAge)):0;
          gl.uniform1f(campingWindTimeLocation,elapsed);
          gl.uniform1f(campingWindDirectionLocation,campingWindDirection);
          gl.uniform1f(campingWindLocation,campingWindStrength);
          gl.uniform2f(abductionWindOriginLocation,
            CAMPING_CROSS_LOOKOUT_ANCHOR.x+1.55,CAMPING_CROSS_LOOKOUT_ANCHOR.z+.10);
          gl.uniform1f(abductionGustLocation,abductionWindStrength);
          bindMesh(gl,program,campingTreeCanopyMesh,viewProjection,view,canopyModel);
          gl.uniform1f(abductionGustLocation,0);
          gl.uniform1f(campingWindLocation,0);
        }
        if(campingTreeShadowMesh){
          const shadowOpacity=0.29*(1-smooth(0.72,0.98,campingNightProgress));
          if(shadowOpacity>0.002){
            const shadowModel=translation(campingOriginX,campingGroundY,campingOriginZ);
            gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
            bindMesh(gl,program,campingTreeShadowMesh,viewProjection,view,shadowModel,shadowOpacity);
            gl.depthMask(true); gl.disable(gl.BLEND);
          }
        }
        if(campingWildflowersMesh){
          const vegetationModel=translation(campingOriginX,campingGroundY,campingOriginZ);
          gl.uniform1f(campingWindTimeLocation,elapsed);
          gl.uniform1f(campingWindDirectionLocation,campingWindDirection);
          gl.uniform1f(campingWindLocation,campingWindStrength*0.42);
          bindMesh(gl,program,campingWildflowersMesh,viewProjection,view,vegetationModel);
          gl.uniform1f(campingWindLocation,0);
        }
        const cabinSceneVisible=stageRef.current==="campingAfterMeteor"&&sniperRadioConversationFinishedAt>0&&!campingPortalDimensionActive;
        if(cabinSceneVisible){
          const cabinModel=translation(campingOriginX,campingGroundY,campingOriginZ);
          if(campingCabinTrailMesh)bindMesh(gl,program,campingCabinTrailMesh,viewProjection,view,cabinModel);
          if(campingCabinMesh)bindMesh(gl,program,campingCabinMesh,viewProjection,view,cabinModel);
          if(campingCabinDoorMesh){
            const doorHinge=translation(
              campingOriginX+CAMPING_CABIN_ANCHOR.x-CAMPING_CABIN_DOOR_WIDTH*0.5,
              campingGroundY+campingGroundHeight(CAMPING_CABIN_ANCHOR.x,CAMPING_CABIN_ANCHOR.z)+0.10,
              campingOriginZ+CAMPING_CABIN_FRONT_Z+0.04,
            );
            const doorModel=multiply(doorHinge,rotationY(campingCabinDoorBlend*1.20));
            bindMesh(gl,program,campingCabinDoorMesh,viewProjection,view,doorModel);
          }
          const basementOrigin=translation(
            campingOriginX+campingBasementAnchor.x,
            campingGroundY+campingBasementBaseGround,
            campingOriginZ+campingBasementAnchor.z,
          );
          if(campingBasementEntranceMesh)bindMesh(gl,program,campingBasementEntranceMesh,viewProjection,view,basementOrigin);
          if(campingBasementKeypadMesh)bindMesh(gl,program,campingBasementKeypadMesh,viewProjection,view,basementOrigin);
          if(campingBasementInteriorMesh)bindMesh(gl,program,campingBasementInteriorMesh,viewProjection,view,basementOrigin);
          if(campingBasementDoorLeftMesh){
            const leftDoor=multiply(
              translation(campingOriginX+campingBasementAnchor.x-0.66-campingBasementDoorBlend*1.56,
                campingGroundY+campingBasementBaseGround,
                campingOriginZ+campingBasementAnchor.z),
              translation(0,0,0),
            );
            const rightDoor=multiply(
              translation(campingOriginX+campingBasementAnchor.x+0.66+campingBasementDoorBlend*1.56,
                campingGroundY+campingBasementBaseGround,
                campingOriginZ+campingBasementAnchor.z),
              translation(0,0,0),
            );
            bindMesh(gl,program,campingBasementDoorLeftMesh,viewProjection,view,leftDoor);
            if(campingBasementDoorRightMesh)bindMesh(gl,program,campingBasementDoorRightMesh,viewProjection,view,rightDoor);
          }
        }
        if(campingForestAwakeningSceneReady&&campingAwakeningBloodTrailMesh){
          const bloodTrailModel=translation(campingOriginX,campingGroundY,campingOriginZ);
          gl.disable(gl.BLEND);gl.depthMask(true);
          bindMesh(gl,program,campingAwakeningBloodTrailMesh,viewProjection,view,bloodTrailModel,1);
        }
        if(campingForestAwakeningSceneReady&&campingForestDeadExplorerMesh){
          const bodyGround=campingGroundHeight(campingAwakeningBodyX,campingAwakeningBodyZ);
          const bodyModel=multiply(translation(campingOriginX+campingAwakeningBodyX,campingGroundY+bodyGround,campingOriginZ+campingAwakeningBodyZ),rotationY(campingAwakeningBodyYaw));
          gl.disable(gl.BLEND);gl.depthMask(true);
          bindMesh(gl,program,campingForestDeadExplorerMesh,viewProjection,view,bodyModel);
          if(!campingAwakeningBinocularsTaken&&campingForestBinocularsMesh){
            const binocularGround=campingGroundHeight(campingAwakeningBinocularX,campingAwakeningBinocularZ);
            const binocularModel=multiply(
              translation(campingOriginX+campingAwakeningBinocularX,campingGroundY+binocularGround+.055,campingOriginZ+campingAwakeningBinocularZ),
              multiply(rotationY(campingAwakeningBodyYaw+.72),multiply(rotationX(.20),scaling(.92,.92,.92))),
            );
            bindMesh(gl,program,campingForestBinocularsMesh,viewProjection,view,binocularModel);
          }
        }
        if(!campingAwakeningRadioTaken&&campingForestAwakeningSceneReady&&campingForestRadioMesh){
          const radioGround=campingGroundHeight(campingAwakeningRadioX,campingAwakeningRadioZ);
          const radioModel=multiply(translation(campingOriginX+campingAwakeningRadioX,campingGroundY+radioGround+.008,campingOriginZ+campingAwakeningRadioZ),multiply(rotationY(campingAwakeningBodyYaw-.38),scaling(.94,.94,.94)));
          bindMesh(gl,program,campingForestRadioMesh,viewProjection,view,radioModel);
        }
        if(stageRef.current==="campingAfterMeteor"&&campingForestAwakeningSceneReady&&
          campingAwakeningUfoStartedAt>0&&now-campingAwakeningUfoStartedAt<1700&&campingTriangularUfoMesh){
          const ufoAge=now-campingAwakeningUfoStartedAt;
          const ufoPosition=campingAwakeningUfoPositionAt(now);
          const ufoYaw=Math.atan2(-campingAwakeningUfoTravel[0],-campingAwakeningUfoTravel[2]);
          const ufoModel=multiply(
            translation(ufoPosition[0],ufoPosition[1],ufoPosition[2]),
            multiply(rotationY(ufoYaw),scaling(3.0,1.0,3.0)),
          );
          const ufoFade=1-smooth(1320,1700,ufoAge);
          gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
          bindMesh(gl,program,campingTriangularUfoMesh,viewProjection,view,ufoModel,ufoFade);
          if(campingTriangularUfoLightsMesh){
            gl.blendFunc(gl.SRC_ALPHA,gl.ONE);
            const lightPulse=.82+.18*Math.sin(now*.026);
            bindMesh(gl,program,campingTriangularUfoLightsMesh,viewProjection,view,ufoModel,ufoFade*lightPulse);
          }
          gl.depthMask(true);gl.disable(gl.BLEND);
        }
        if(campingRiverGlintsMesh){
          const riverDriftX=Math.sin(now*0.00042)*0.62;
          const riverDriftZ=Math.cos(now*0.00068)*0.11;
          const shimmerModel=translation(campingOriginX+riverDriftX,campingGroundY,campingOriginZ+riverDriftZ);
          gl.enable(gl.BLEND);
          gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
          gl.depthMask(false);
          bindMesh(gl,program,campingRiverGlintsMesh,viewProjection,view,shimmerModel,0.24+Math.sin(now*0.003)*0.035);
          if(campingRiverWavesMesh){
            const flowX=Math.sin(elapsed*0.31)*0.78;
            const flowZ=Math.cos(elapsed*0.24)*0.13;
            const waveModel=translation(campingOriginX+flowX,campingGroundY+0.004,campingOriginZ+flowZ);
            bindMesh(gl,program,campingRiverWavesMesh,viewProjection,view,waveModel,0.18+Math.sin(elapsed*1.4)*0.025);
          }
          gl.depthMask(true);
          gl.disable(gl.BLEND);
        }

        const wildlifeStage=stageRef.current==="campingArrival"||stageRef.current==="campingParked"
          ||stageRef.current==="campingExit"||stageRef.current==="campingOnFoot"
          ||stageRef.current==="campingAssembly"||stageRef.current==="campingResting"
          ||stageRef.current==="campingCinematic"||stageRef.current==="campingAfterMeteor";
        if(wildlifeStage){
          let playerPosition:{x:number;z:number}|null=null;
          if(stageRef.current==="campingAfterMeteor"&&campingForestAwakeningControlsLocked){
            playerPosition=null;
          }else if(stageRef.current==="campingOnFoot"||stageRef.current==="campingAssembly"||stageRef.current==="campingExit"||stageRef.current==="campingCinematic"||stageRef.current==="campingAfterMeteor"){
            playerPosition={x:campingPlayerX,z:campingPlayerZ};
          }else if(stageRef.current==="campingResting"){
            playerPosition={x:campingChairPlaced?campingChairX:campingPlayerX,z:campingChairPlaced?campingChairZ:campingPlayerZ};
          }else{
            playerPosition={x:campingPathCenter(-campingProgress),z:-campingProgress+0.15};
          }
          let occupiedCount=0;
          const addBirdObstacle=(x:number,z:number,radius:number)=>{
            const slot=campingBirdDynamicObstacles[occupiedCount];
            if(slot){slot.x=x;slot.z=z;slot.radius=radius;occupiedCount++;}
          };
          if(campingTentPlaced) addBirdObstacle(campingTentX,campingTentZ,4.6);
          if(campingToolboxPlaced) addBirdObstacle(campingToolboxX,campingToolboxZ,1.5);
          if(campingChairPlaced) addBirdObstacle(campingChairX,campingChairZ,1.55);
          if(campingCampfireLit) addBirdObstacle(campingCampfireX,campingCampfireZ,2.2);
          updateCampingBirds(campingBirds,campingObstacles,campingTreeShadowData,campingBirdClock,dt,playerPosition,campingBirdDynamicObstacles,occupiedCount);
          if(stageRef.current==="campingCinematic"&&campingMeteorSequenceStartedAt>0&&
            meteorImpactAge>=0&&campingBirdFlockFledAt<=0){
            campingBirdFlockFledAt=campingMeteorSequenceStartedAt+CAMPING_METEOR_IMPACT_OFFSET_MS;
            const fleeingCount=startCampingBirdFlockEscape(
              campingBirds,campingTreeShadowData,campingMeteorImpactLocalX,campingMeteorImpactLocalZ,campingChairX,campingChairZ,campingBirdClock,
            );
            const uniqueFleeingIds=new Set(campingBirds.filter(bird=>bird.fledFromMeteor).map(bird=>bird.id)).size;
            console.info("Bandada del impacto: mismas aves del camping, sin crear entidades nuevas",{
              entidadesAntes:campingBirds.length,participantes:fleeingCount,idsParticipantes:uniqueFleeingIds,
              todasVolando:campingBirds.every(bird=>bird.mode==="fly"&&bird.fledFromMeteor===true),
            });
            if(fleeingCount!==15||uniqueFleeingIds!==15){
              console.error("La reacción del meteorito no incluyó las quince aves",{fleeingCount,uniqueFleeingIds,total:campingBirds.length});
            }
          }
          if(campingNightProgress>.78&&campingBirds.length>0&&now>=campingNightBirdNextAt){
            const nearbyBirds=campingBirds
              .map(bird=>({bird,distance:Math.hypot(bird.x-campingPlayerX,bird.z-campingPlayerZ)}))
              .filter(item=>item.distance<68)
              .sort((a,b)=>a.distance-b.distance);
            const caller=nearbyBirds[0]?.bird;
            const audio=engineAudioRef.current;
            if(caller&&audio&&audio.context.state==="running"){
              playCampingNightBirdCall(audio.context,audio.master,
                [campingOriginX+caller.x,campingGroundY+caller.y,campingOriginZ+caller.z],caller.phase);
            }
            campingNightBirdNextAt=now+11200+Math.random()*15500;
          }
          if(campingBirdBodyMesh&&campingBirdLeftWingMesh&&campingBirdRightWingMesh&&campingBirdLegMesh){
            for(const bird of campingBirds){
              const worldX=campingOriginX+bird.x,worldZ=campingOriginZ+bird.z;
              const birdRenderRange=stageRef.current==="campingCinematic"?470:310;
              if(Math.hypot(eye[0]-worldX,eye[2]-worldZ)>birdRenderRange) continue;
              const birdNow=campingBirdClock;
              const walkPhase=birdNow*0.0034+bird.phase;
              const alertAge=bird.alertStartedAt!==undefined?birdNow-bird.alertStartedAt:-1;
              const alertProgress=alertAge>=0?smooth(0,260,alertAge):0;
              const alertCrouch=alertAge>=0?Math.sin(alertProgress*Math.PI)*.15:0;
              const peck=bird.mode==="fly"?-0.08:Math.max(0,Math.sin(walkPhase*0.64))*0.24;
              const bob=bird.mode==="fly"?Math.sin(walkPhase*1.8)*0.025:Math.abs(Math.sin(walkPhase*2.2))*0.012;
              const root=multiply(
                translation(worldX,campingGroundY+bird.y+bob,worldZ),
                multiply(rotationY(bird.yaw),scaling(bird.size,bird.size,bird.size)),
              );
              const headTurn=bird.mode==="fly"?0:alertAge>=0
                ?Math.sin(alertProgress*Math.PI)*.30
                :Math.sin(walkPhase*.38)*.10;
              const bodyModel=multiply(root,multiply(rotationY(headTurn),rotationX(peck+alertCrouch)));
              const alpha=1;
              if(bird.mode==="perch"&&campingBirdBranchMesh&&bird.perchTreeX!==undefined&&
                bird.perchTreeZ!==undefined&&bird.perchTreeHeight!==undefined&&bird.perchYaw!==undefined){
                const branchGround=campingGroundHeight(bird.perchTreeX,bird.perchTreeZ);
                const branchLength=Math.hypot(bird.x-bird.perchTreeX,bird.z-bird.perchTreeZ);
                const branchModel=multiply(
                  translation(campingOriginX+bird.perchTreeX,campingGroundY+branchGround+bird.perchTreeHeight*.64,campingOriginZ+bird.perchTreeZ),
                  multiply(rotationY(bird.perchYaw),scaling(1,1,branchLength)),
                );
                bindMesh(gl,program,campingBirdBranchMesh,viewProjection,view,branchModel,.96);
              }
              bindMesh(gl,program,campingBirdBodyMesh,viewProjection,view,bodyModel,alpha);
              const flap=bird.mode==="fly"?Math.sin(birdNow*0.024+bird.phase)*0.94:-0.08;
              const leftWing=multiply(root,multiply(translation(-0.095,0.028,-0.045),rotationZ(-flap)));
              const rightWing=multiply(root,multiply(translation(0.095,0.028,-0.045),rotationZ(flap)));
              bindMesh(gl,program,campingBirdLeftWingMesh,viewProjection,view,leftWing,alpha);
              bindMesh(gl,program,campingBirdRightWingMesh,viewProjection,view,rightWing,alpha);
              const legSwing=bird.mode==="ground"?Math.sin(walkPhase*2.8)*0.34:bird.mode==="perch"?0.035:0.78;
              for(const side of [-1,1]){
                const legAngle=bird.mode==="fly"?0.92:bird.mode==="perch"?0.035:legSwing*side;
                const legModel=multiply(
                  root,
                  multiply(translation(side*0.055,-0.052,0.025),rotationX(legAngle)),
                );
                bindMesh(gl,program,campingBirdLegMesh,viewProjection,view,legModel,alpha);
              }
            }
          }

          if(!campingFishNextAt) campingFishNextAt=now+8500+Math.random()*7500;
          if(!campingFishJump&&now>=campingFishNextAt){
            let x=-205+Math.random()*410;
            if(Math.abs(x-CAMPING_BRIDGE_X)<12) x+=x<32?-15:15;
            campingFishJump={x,z:campingRiverCenter(x)+(Math.random()-0.5)*4.2,
              direction:Math.random()<0.5?-1:1,startedAt:now,duration:880+Math.random()*170};
          }
          if(campingFishJump){
            const jump=campingFishJump,age=now-jump.startedAt,t=clamp(age/jump.duration,0,1);
            if(age>=jump.duration){
              campingFishSplashAt=now;campingFishSplashX=jump.x+jump.direction*0.72;campingFishSplashZ=jump.z;
              campingFishJump=null;campingFishNextAt=now+11500+Math.random()*15500;
            }else if(campingFishMesh&&Math.hypot(eye[0]-(campingOriginX+jump.x),eye[2]-(campingOriginZ+jump.z))<86){
              const fishX=jump.x+jump.direction*(t-0.28)*0.78;
              const fishZ=jump.z+Math.sin(t*Math.PI)*0.10;
              const fishY=-0.575+Math.sin(t*Math.PI)*1.22;
              const pitch=jump.direction*(-0.55+1.1*t);
              const fishModel=multiply(
                translation(campingOriginX+fishX,campingGroundY+fishY,campingOriginZ+fishZ),
                multiply(rotationY(jump.direction<0?Math.PI:0),rotationZ(pitch)),
              );
              bindMesh(gl,program,campingFishMesh,viewProjection,view,fishModel,1);
            }
          }
          if(campingFishSplashAt>0){
            const splashAge=now-campingFishSplashAt;
            if(splashAge<1250&&campingFishRippleMesh){
              const progress=clamp(splashAge/1250,0,1);
              const ringModel=multiply(
                translation(campingOriginX+campingFishSplashX,campingGroundY-0.558,campingOriginZ+campingFishSplashZ),
                scaling(0.7+progress*3.1,1,0.7+progress*2.3),
              );
              gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
              bindMesh(gl,program,campingFishRippleMesh,viewProjection,view,ringModel,1-progress);
              gl.depthMask(true);gl.disable(gl.BLEND);
            }
            if(splashAge<360&&campingFishSplashMesh){
              const fade=1-clamp(splashAge/360,0,1);
              const splashModel=multiply(
                translation(campingOriginX+campingFishSplashX,campingGroundY-0.56,campingOriginZ+campingFishSplashZ),
                scaling(0.75+0.42*(1-fade),0.8+0.25*(1-fade),0.75+0.42*(1-fade)),
              );
              gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
              bindMesh(gl,program,campingFishSplashMesh,viewProjection,view,splashModel,fade*0.82);
              gl.depthMask(true);gl.disable(gl.BLEND);
            }
          }
        }
        if(campingWindLeaves.length>0&&windLeafMeshes.length>0){
          const viewForward=norm(sub(target,eye));
          const viewRight=norm(cross(viewForward,[0,1,0]));
          for(let i=0;i<campingWindLeaves.length;i++){
            const leaf=campingWindLeaves[i]!;
            const leafPhase=elapsed*leaf.speed+leaf.phase;
            const cycle=((leafPhase%18)+18)%18/18;
            const flutter=elapsed*(1.55+campingWindStrength*0.75)*leaf.speed+leaf.flutter;
            const forwardDistance=-8+cycle*34;
            const lateral=Math.sin(flutter*0.48)* (5.2+(i%3)*1.35)
              +Math.cos(flutter*0.31+leaf.phase)*1.35;
            const leafX=eye[0]+viewForward[0]*forwardDistance+viewRight[0]*lateral
              +Math.cos(campingWindDirection)*campingWindStrength*0.48;
            const leafZ=eye[2]+viewForward[2]*forwardDistance+viewRight[2]*lateral
              +Math.sin(campingWindDirection)*campingWindStrength*0.48;
            const localX=clamp(leafX-campingOriginX,-258,258);
            const localZ=clamp(leafZ-campingOriginZ,-520,24);
            const groundY=campingGroundY+campingGroundHeight(localX,localZ);
            const nearGround=i%3===0;
            const lift=nearGround?0.25+leaf.lift*0.12:leaf.lift;
            const gustLift=Math.max(0,campingWindStrength-0.7)*(nearGround?0.22:0.56);
            const leafY=groundY+lift
              +Math.sin(flutter*1.18)*(nearGround?0.12:0.34)+gustLift;
            const rotation=multiply(
              rotationY(flutter*0.62),
              multiply(rotationX(Math.sin(flutter*0.72)*0.52),rotationZ(flutter*0.86)),
            );
            const leafModel=multiply(
              translation(leafX,leafY,leafZ),
              multiply(rotation,scaling(leaf.size,leaf.size,leaf.size)),
            );
            const leafMesh=windLeafMeshes[leaf.meshIndex];
            if(leafMesh)bindMesh(gl,program,leafMesh,viewProjection,view,leafModel,0.96);
          }
        }
      }else if(!campingPortalDimensionActive){
      bindMesh(gl, program, worldMesh, viewProjection, view, identity);
      const signReveal = smooth(
        DESTINATION_SIGN_TRIGGER_DISTANCE,
        DESTINATION_SIGN_TRIGGER_DISTANCE + 1.8,
        travelled,
      );
      if (destinationSignMesh && signReveal > 0.001) {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.depthMask(false);
        bindMesh(gl, program, destinationSignMesh, viewProjection, view, identity, signReveal);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      }
      // Ciclistas, peatones y corredores recorren la bicisenda en ambos sentidos.
      for(const actor of pathActors){
        const span=168,raw=actor.baseZ+elapsed*actor.speed,z=-252+(((raw+252)%span)+span)%span;
        const x=roadCenter(z)-12.1+actor.lateral,y=terrainSurfaceY(x,z)+.035;
        const model=multiply(translation(x,y,z),rotationY(actor.reverse?Math.PI:0));
        bindMesh(gl,program,actor.mesh,viewProjection,view,model);
      }
      // Autos que vienen de frente por el carril opuesto.
      for(const traffic of trafficActors){
        const span=534,raw=traffic.baseZ+elapsed*traffic.speed,z=-520+(((raw+520)%span)+span)%span;
        const x=roadCenter(z)-2.15,y=roadHeightAt(z)-.16;
        const model=multiply(translation(x,y,z),rotationY(Math.PI));
        bindMesh(gl,program,traffic.mesh,viewProjection,view,model);
      }
      // Hojas otoñales que el viento arrastra desde las banquinas hacia el camino.
      const windSceneActive = elapsed >= DURATION &&
        ["driving","climbing","escape"].includes(stageRef.current);
      if(windSceneActive){
        for(const leaf of windLeaves){
          const flow=(leaf.phase+elapsed*(1.15+driveSpeed*.18)*leaf.speed)%42;
          const sweep=flow/42;
          const z=carZ-44+flow;
          const x=roadCenter(z)+leaf.side*(8.6-sweep*12.2)+Math.sin(elapsed*2.5*leaf.speed+leaf.flutter)*.8;
          const y=terrainSurfaceY(x,z)+leaf.lift+Math.sin(elapsed*3.1*leaf.speed+leaf.flutter)*.44;
          const flutter=elapsed*3.4*leaf.speed+leaf.flutter;
          const rotation=multiply(
            rotationY(flutter*.55),
            multiply(rotationX(Math.sin(flutter*.7)*.62),rotationZ(flutter)),
          );
          const model=multiply(
            translation(x,y,z),
            multiply(rotation,scaling(leaf.size,leaf.size,leaf.size)),
          );
          const leafMesh=windLeafMeshes[leaf.meshIndex];
          if(leafMesh)bindMesh(gl,program,leafMesh,viewProjection,view,model,.88);
        }
      }
      // Partido informal de dos equipos, con jugadores que se mueven por el campo.
      for(const player of footballActors){
        const phase=elapsed*player.speed+player.phase;
        const x=player.baseX+Math.sin(phase)*player.radiusX;
        const z=player.baseZ+Math.cos(phase*.82)*player.radiusZ;
        const y=terrainSurfaceY(x,z)-.05;
        const facing=Math.atan2(Math.cos(phase)*player.radiusX,-Math.sin(phase*.82)*player.radiusZ*.82);
        const model=multiply(translation(x,y,z),rotationY(facing));
        bindMesh(gl,program,player.mesh,viewProjection,view,model);
      }
      // Pelota que rueda y da pequeños saltos durante el partido.
      if(footballBallMesh){
        const ballX=-30+Math.sin(elapsed*1.08)*5.5;
        const ballZ=-315+Math.cos(elapsed*1.42)*8.5;
        const ballY=terrainSurfaceY(ballX,ballZ)+.24+Math.abs(Math.sin(elapsed*4.8))*.12;
        const ballModel=multiply(translation(ballX,ballY,ballZ),rotationY(elapsed*3.1));
        bindMesh(gl,program,footballBallMesh,viewProjection,view,ballModel);
      }
      }
      if (campingStage) {
        const skyAnchor = translation(eye[0], eye[1], eye[2]);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.depthMask(false);
        if (campingSkyMesh) {
          bindMesh(gl, program, campingSkyMesh, viewProjection, view, skyAnchor, 1, 0, 1);
        }
        const cloudOpacity = 1 - smooth(0.38, 0.94, campingNightProgress);
        if (campingCloudsMesh && cloudOpacity > 0.002) {
          bindMesh(gl, program, campingCloudsMesh, viewProjection, view, skyAnchor, cloudOpacity, 0, 3);
        }
        const keepOriginalMeteorSky = stageRef.current === "campingCinematic";
        if (keepOriginalMeteorSky) {
          // La secuencia del meteorito conserva exactamente sus dos capas originales.
          const nebulaOpacity = smooth(0.34, 0.84, campingNightProgress) * 0.36;
          if (campingNebulaMesh && nebulaOpacity > 0.002) {
            bindMesh(gl, program, campingNebulaMesh, viewProjection, view, skyAnchor, nebulaOpacity, 0, 4);
          }
        } else {
          const milkyWayOpacity = smooth(0.66, 0.91, campingNightProgress) * 0.90;
          if (campingMilkyWayDomeMesh && milkyWayOpacity > 0.002) {
            bindMesh(gl, program, campingMilkyWayDomeMesh, viewProjection, view, skyAnchor, milkyWayOpacity, 0, 6);
          }
        }
        const starOpacity = smooth(0.26, 0.92, campingNightProgress);
        if (campingStarsMesh && starOpacity > 0.002) {
          bindMesh(gl, program, campingStarsMesh, viewProjection, view, skyAnchor, starOpacity, 0, keepOriginalMeteorSky ? 2 : 5);
        }
        if (!keepOriginalMeteorSky && campingSaturnMesh) {
          const saturnOpacity = smooth(0.82, 0.98, campingNightProgress);
          if (saturnOpacity > 0.002) {
            const saturnDirection = norm([0.42, 0.63, -0.65]);
            const saturnPosition = add(eye, scale(saturnDirection, 466));
            const saturnModel = multiply(
              translation(saturnPosition[0], saturnPosition[1], saturnPosition[2]),
              multiply(rotationAlignY(saturnDirection), rotationX(0.96)),
            );
            // El planeta y sus anillos escriben profundidad para ocultar lunas y órbitas
            // cuando pasan por detrás; las trayectorias permanecen visibles alrededor.
            gl.depthMask(true);
            bindMesh(gl, program, campingSaturnMesh, viewProjection, view, saturnModel, saturnOpacity, 0, 2);
            gl.depthMask(false);
            if(campingSaturnOrbitsMesh){
              bindMesh(gl,program,campingSaturnOrbitsMesh,viewProjection,view,saturnModel,saturnOpacity*0.48,0,2);
            }
            const moonOrbits=[
              {radius:3.02,inclination:-0.61,speed:0.000052,phase:0.45,size:0.125,spin:0.00021},
              {radius:3.78,inclination:-0.12,speed:-0.000039,phase:2.18,size:0.16,spin:0.00016},
              {radius:4.62,inclination:0.19,speed:0.000028,phase:4.26,size:0.19,spin:0.00012},
              {radius:5.48,inclination:-0.24,speed:-0.000021,phase:5.35,size:0.145,spin:0.00009},
            ];
            gl.depthMask(true);
            for(let moonIndex=0;moonIndex<moonOrbits.length;moonIndex++){
              const orbit=moonOrbits[moonIndex]!;
              const angle=now*orbit.speed+orbit.phase;
              const moonLocal:V3=[
                Math.cos(angle)*orbit.radius,
                Math.sin(angle)*orbit.radius*Math.sin(orbit.inclination),
                Math.sin(angle)*orbit.radius*Math.cos(orbit.inclination),
              ];
              const moonMesh=campingSaturnMoonMeshes[moonIndex];
              if(!moonMesh)continue;
              const moonModel=multiply(
                saturnModel,
                multiply(
                  translation(moonLocal[0],moonLocal[1],moonLocal[2]),
                  multiply(rotationY(now*orbit.spin),scaling(orbit.size,orbit.size,orbit.size)),
                ),
              );
              bindMesh(gl,program,moonMesh,viewProjection,view,moonModel,saturnOpacity,0,2);
            }
            gl.depthMask(false);
          }
        }
        // Desde la silla, el sol sigue la línea visual hacia la cumbre central del Piltriquitrón.
        // El desplazamiento vertical pasa de estar sobre la cresta a quedar detrás de ella.
        const piltriPeakTarget:V3=[
          campingOriginX - 122,
          campingGroundY + 142,
          campingOriginZ - 420,
        ];
        const peakVector=sub(piltriPeakTarget,eye);
        const sunAbovePeak=mix(55,-115,campingNightProgress);
        const sunDirection=norm([
          peakVector[0],
          peakVector[1]+sunAbovePeak,
          peakVector[2],
        ]);
        const sunPosition = add(eye, scale(sunDirection, 466));
        const sunModel = multiply(
          translation(sunPosition[0], sunPosition[1], sunPosition[2]),
          multiply(
            rotationY(Math.atan2(-sunDirection[0], -sunDirection[2])),
            rotationX(Math.asin(clamp(sunDirection[1], -1, 1))),
          ),
        );
        const sunGlowOpacity = 0.24 * (1 - smooth(0.93, 1.0, campingNightProgress));
        if(campingSunGlowMesh&&sunGlowOpacity>0.002){
          gl.blendFunc(gl.SRC_ALPHA,gl.ONE);
          bindMesh(gl,program,campingSunGlowMesh,viewProjection,view,sunModel,sunGlowOpacity,0,2);
          gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
        }
        // El disco no se desvanece: desciende por debajo del horizonte y el relieve lo oculta.
        if (campingSunMesh) {
          bindMesh(gl, program, campingSunMesh, viewProjection, view, sunModel, 1, 0, 2);
        }
        const moonDirection = norm([0.42, 0.36, 0.83]);
        const moonPosition = add(eye, scale(moonDirection, 466));
        const moonModel = multiply(
          translation(moonPosition[0], moonPosition[1], moonPosition[2]),
          multiply(
            rotationY(Math.atan2(-moonDirection[0], -moonDirection[2])),
            rotationX(Math.asin(moonDirection[1])),
          ),
        );
        const moonOpacity = smooth(0.65, 0.98, campingNightProgress);
        if (campingMoonGlowMesh && moonOpacity > 0.002) {
          bindMesh(gl, program, campingMoonGlowMesh, viewProjection, view, moonModel, moonOpacity * 0.34, 0, 2);
        }
        if (campingMoonMesh && moonOpacity > 0.002) {
          bindMesh(gl, program, campingMoonMesh, viewProjection, view, moonModel, moonOpacity, 0, 2);
        }
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      } else if (skyMesh) {
        bindMesh(gl, program, skyMesh, viewProjection, view, identity);
      }

      if(stageRef.current==="campingCinematic"&&campingMeteorSequenceStartedAt>0){
        const cinematicAge=now-campingMeteorSequenceStartedAt;
        const impactWorld:V3=[campingOriginX+campingMeteorImpactLocalX,campingGroundY+campingGroundHeight(campingMeteorImpactLocalX,campingMeteorImpactLocalZ),campingOriginZ+campingMeteorImpactLocalZ];
        const meteorStart:V3=[impactWorld[0]-145,impactWorld[1]+164,impactWorld[2]+124];
        const meteorControl:V3=[impactWorld[0]-70,impactWorld[1]+112,impactWorld[2]+56];
        const meteorEnd:V3=[impactWorld[0],impactWorld[1]+2.4,impactWorld[2]];
        if(cinematicAge>=2200&&cinematicAge<CAMPING_METEOR_IMPACT_OFFSET_MS&&campingMeteoriteMesh&&campingMeteorTrailMesh){
          const flightProgress=smooth(0,5400,cinematicAge-2200);
          const meteorPosition=bezierPoint3(meteorStart,meteorControl,meteorEnd,flightProgress);
          const previousPosition=bezierPoint3(meteorStart,meteorControl,meteorEnd,Math.max(0,flightProgress-0.055));
          const trailDirection=norm(sub(previousPosition,meteorPosition));
          const pulse=0.94+Math.sin(cinematicAge*0.021)*0.06;
          const trailModel=multiply(translation(meteorPosition[0],meteorPosition[1],meteorPosition[2]),multiply(rotationAlignY(trailDirection),scaling(1.3*pulse,1.55,1.3*pulse)));
          gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE);gl.depthMask(false);
          bindMesh(gl,program,campingMeteorTrailMesh,viewProjection,view,trailModel,0.88);
          const heatAuraModel=multiply(translation(meteorPosition[0],meteorPosition[1],meteorPosition[2]),multiply(rotationAlignY(trailDirection),scaling(0.48*pulse,0.42,0.48*pulse)));
          bindMesh(gl,program,campingMeteorTrailMesh,viewProjection,view,heatAuraModel,0.38);
          gl.depthMask(true);gl.disable(gl.BLEND);
          const rockModel=multiply(translation(meteorPosition[0],meteorPosition[1],meteorPosition[2]),multiply(rotationY(cinematicAge*0.0014),multiply(rotationZ(0.18),scaling(1.9,1.65,2.1))));
          bindMesh(gl,program,campingMeteoriteMesh,viewProjection,view,rockModel,1);
          if(campingFireEmberMesh){
            gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE);gl.depthMask(false);
            for(let i=0;i<5;i++){
              const sparkPhase=cinematicAge*0.0024+i*1.71;
              const sparkPosition:V3=[meteorPosition[0]+Math.sin(sparkPhase)*(3+i*0.42),meteorPosition[1]+Math.cos(sparkPhase*0.82)*(1.8+i*0.24),meteorPosition[2]+Math.cos(sparkPhase*1.13)*(2.8+i*0.3)];
              const sparkModel=multiply(translation(sparkPosition[0],sparkPosition[1],sparkPosition[2]),scaling(0.62,0.9,0.62));
              bindMesh(gl,program,campingFireEmberMesh,viewProjection,view,sparkModel,0.86);
            }
            gl.depthMask(true);gl.disable(gl.BLEND);
          }
          if(campingMeteorSmokeMesh&&flightProgress>0.045){
            gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
            for(let i=0;i<4;i++){
              const trailProgress=clamp(flightProgress-0.055-i*0.072,0,1);
              if(trailProgress<=0)continue;
              const smokePoint=bezierPoint3(meteorStart,meteorControl,meteorEnd,trailProgress);
              const drift=cinematicAge*0.0012+i*1.47;
              const smokePosition:V3=[smokePoint[0]+Math.sin(drift)*1.25,smokePoint[1]+1.5+i*0.72,smokePoint[2]+Math.cos(drift*0.8)*1.1];
              const smokeScale=1.8+i*0.48;
              const smokeModel=multiply(translation(smokePosition[0],smokePosition[1],smokePosition[2]),scaling(smokeScale,smokeScale*1.22,smokeScale*0.9));
              bindMesh(gl,program,campingMeteorSmokeMesh,viewProjection,view,smokeModel,0.22-i*0.025);
            }
            gl.depthMask(true);gl.disable(gl.BLEND);
          }
        }
        const impactAge=cinematicAge-CAMPING_METEOR_IMPACT_OFFSET_MS;
        if(impactAge>=0){
          const blastFade=1-smooth(1550,3850,impactAge), blastSize=4.4+smooth(0,420,impactAge)*12.8;
          gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE);gl.depthMask(false);
          if(campingMeteorShockwaveMesh){
            const waveRadius=1.8+smooth(120,1650,impactAge)*33;
            const waveModel=multiply(translation(impactWorld[0],impactWorld[1]+0.28,impactWorld[2]),scaling(waveRadius,1,waveRadius));
            bindMesh(gl,program,campingMeteorShockwaveMesh,viewProjection,view,waveModel,0.72*(1-smooth(900,2350,impactAge)));
          }
          const blastModel=multiply(translation(impactWorld[0],impactWorld[1]+2.2,impactWorld[2]),scaling(blastSize,blastSize*1.12,blastSize));
          if(crashExplosionMesh&&blastFade>0.001)bindMesh(gl,program,crashExplosionMesh,viewProjection,view,blastModel,blastFade*0.94);
          if(campingFireFlameMesh&&blastFade>0.001){
            const flameModel=multiply(translation(impactWorld[0],impactWorld[1]+1.1,impactWorld[2]),scaling(blastSize*0.78,blastSize*1.1,blastSize*0.78));
            bindMesh(gl,program,campingFireFlameMesh,viewProjection,view,flameModel,blastFade*0.88);
          }
          if(campingMeteorSmokeMesh){
            gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
            const columnGrowth=smooth(0,6800,impactAge), columnHeight=12+columnGrowth*30;
            for(let i=0;i<6;i++){
              const layer=i/5, drift=impactAge*0.00034+i*1.18;
              const smokeX=impactWorld[0]+Math.sin(drift)*(1.4+layer*4.6), smokeZ=impactWorld[2]+Math.cos(drift*0.82)*(1.3+layer*3.2);
              const smokeY=impactWorld[1]+4+layer*columnHeight, smokeSize=4.6+layer*5.8+columnGrowth*1.8;
              const smokeModel=multiply(translation(smokeX,smokeY,smokeZ),scaling(smokeSize,smokeSize*(1.1+layer*0.1),smokeSize*0.88));
              const smokeOpacity=(0.42-layer*0.045)*(1-smooth(14500,19000,cinematicAge));
              bindMesh(gl,program,campingMeteorSmokeMesh,viewProjection,view,smokeModel,smokeOpacity);
            }
          }
          const burnScarOpacity=smooth(240,1500,impactAge);
          const burnScarModel=translation(campingOriginX,campingGroundY,campingOriginZ);
          if(campingMeteorScorchedTreesMesh&&burnScarOpacity>0.001){
            bindMesh(gl,program,campingMeteorScorchedTreesMesh,viewProjection,view,burnScarModel,burnScarOpacity);
          }
          if(campingMeteorAshGroundMesh&&burnScarOpacity>0.001){
            bindMesh(gl,program,campingMeteorAshGroundMesh,viewProjection,view,burnScarModel,burnScarOpacity*0.96);
          }
          gl.blendFunc(gl.SRC_ALPHA,gl.ONE);
          if(campingFireFlameMesh){
            const treeIgnition=smooth(120,1250,impactAge);
            for(let i=0;i<campingMeteorBurnTrees.length;i++){
              const tree=campingMeteorBurnTrees[i]!, baseY=campingGroundY+campingGroundHeight(tree.x,tree.z), flicker=0.88+Math.sin(now*0.017+i*1.9)*0.12;
              const flameX=campingOriginX+tree.x, flameZ=campingOriginZ+tree.z;
              const lowerFlame=multiply(translation(flameX,baseY+0.18,flameZ),multiply(rotationY(i*1.7+now*0.00035),scaling(1.5*flicker,2.0*flicker,1.5*flicker)));
              bindMesh(gl,program,campingFireFlameMesh,viewProjection,view,lowerFlame,treeIgnition*0.96);
              const upperFlame=multiply(translation(flameX+0.34,baseY+tree.height*0.15,flameZ-0.28),scaling(0.92*flicker,1.32*flicker,0.92*flicker));
              bindMesh(gl,program,campingFireFlameMesh,viewProjection,view,upperFlame,treeIgnition*0.62);
              if(campingMeteorSmokeMesh&&i<4){
                gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
                const treeSmoke=multiply(translation(flameX+Math.sin(now*0.0004+i)*1.5,baseY+tree.height*0.48,flameZ+Math.cos(now*0.00035+i)*1.2),scaling(2.8,4.5,2.8));
                bindMesh(gl,program,campingMeteorSmokeMesh,viewProjection,view,treeSmoke,treeIgnition*0.42);
                gl.blendFunc(gl.SRC_ALPHA,gl.ONE);
              }
            }
          }
          if(campingMeteoriteMesh){
            for(let i=0;i<8;i++){
              const angle=i*2.399, travel=2+Math.min(13,impactAge*0.006)*(0.55+(i%3)*0.22), fall=impactAge/1000;
              const debrisX=impactWorld[0]+Math.cos(angle)*travel, debrisZ=impactWorld[2]+Math.sin(angle)*travel*0.72;
              const debrisY=impactWorld[1]+2+Math.sin(angle*1.7)*travel*0.28-fall*fall*2.2;
              if(debrisY>impactWorld[1]+0.12&&impactAge<3000){
                const debrisModel=multiply(translation(debrisX,debrisY,debrisZ),multiply(rotationY(now*0.002+i),scaling(0.34,0.3,0.38)));
                bindMesh(gl,program,campingMeteoriteMesh,viewProjection,view,debrisModel,1-smooth(1900,3000,impactAge));
              }
            }
          }
          gl.depthMask(true);gl.disable(gl.BLEND);
        }
      }
      if(stageRef.current==="campingAfterMeteor"&&!campingPortalDimensionActive&&!campingForestAwakeningSceneReady){
        const ix=campingOriginX+campingMeteorImpactLocalX, iz=campingOriginZ+campingMeteorImpactLocalZ;
        const iy=campingGroundY+campingGroundHeight(campingMeteorImpactLocalX,campingMeteorImpactLocalZ);
        if(campingMeteoriteMesh) bindMesh(gl,program,campingMeteoriteMesh,viewProjection,view,multiply(translation(ix,iy+0.55,iz),multiply(rotationY(0.38),scaling(1.45,1.18,1.42))));
        if(campingMeteorSmokeMesh){
          // La columna conserva la misma forma y evolución del impacto y permanece visible durante la exploración.
          gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
          // Continuar el crecimiento del humo desde el instante real del choque, sin reiniciarlo al cambiar de etapa.
          const afterImpactAge=Math.max(0,now-(campingMeteorSequenceStartedAt+CAMPING_METEOR_IMPACT_OFFSET_MS));
          const columnGrowth=smooth(0,6800,afterImpactAge), columnHeight=12+columnGrowth*30;
          for(let i=0;i<6;i++){
            const layer=i/5, drift=afterImpactAge*0.00034+i*1.18;
            const smokeX=ix+Math.sin(drift)*(1.4+layer*4.6), smokeZ=iz+Math.cos(drift*0.82)*(1.3+layer*3.2);
            const smokeY=iy+4+layer*columnHeight, smokeSize=4.6+layer*5.8+columnGrowth*1.8;
            const smokeModel=multiply(translation(smokeX,smokeY,smokeZ),scaling(smokeSize,smokeSize*(1.1+layer*0.1),smokeSize*0.88));
            bindMesh(gl,program,campingMeteorSmokeMesh,viewProjection,view,smokeModel,0.42-layer*0.045);
          }
          gl.depthMask(true);gl.disable(gl.BLEND);
        }
        const afterImpactAge=Math.max(0,now-campingAfterMeteorStartedAt);
        const burnPulse=0.82+Math.sin(now*0.012)*0.10+Math.sin(now*0.021+1.4)*0.06;
        const localBurnModel=translation(campingOriginX,campingGroundY,campingOriginZ);
        if(campingMeteorScorchedTreesMesh){
          bindMesh(gl,program,campingMeteorScorchedTreesMesh,viewProjection,view,localBurnModel,1);
        }
        if(campingMeteorAshGroundMesh){
          bindMesh(gl,program,campingMeteorAshGroundMesh,viewProjection,view,localBurnModel,0.96);
        }
        // Pinos próximos continuam ardiendo con fuego localizado; no hay propagación al resto del bosque.
        if(campingFireFlameMesh&&campingMeteorBurnTrees.length){
          gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE);gl.depthMask(false);
          for(let i=0;i<campingMeteorBurnTrees.length;i++){
            const tree=campingMeteorBurnTrees[i]!;
            const baseY=campingGroundY+campingGroundHeight(tree.x,tree.z);
            const flameX=campingOriginX+tree.x,flameZ=campingOriginZ+tree.z;
            const flicker=burnPulse+Math.sin(now*0.017+i*2.2)*0.07;
            const trunkFire=multiply(translation(flameX,baseY+0.42,flameZ),multiply(rotationY(now*0.00045+i*1.6),scaling(1.05*flicker,1.8*flicker,1.05*flicker)));
            bindMesh(gl,program,campingFireFlameMesh,viewProjection,view,trunkFire,0.76);
            const crownFire=multiply(translation(flameX+Math.sin(now*0.001+i)*0.34,baseY+tree.height*0.20,flameZ-0.24),scaling(0.72*flicker,1.18*flicker,0.72*flicker));
            bindMesh(gl,program,campingFireFlameMesh,viewProjection,view,crownFire,0.47);
            if(campingMeteorSmokeMesh&&i<4){
              gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
              const drift=now*0.00036+i*1.53;
              const treeSmoke=multiply(translation(flameX+Math.sin(drift)*0.8,baseY+tree.height*0.42,flameZ+Math.cos(drift)*0.7),scaling(1.55,2.65,1.45));
              bindMesh(gl,program,campingMeteorSmokeMesh,viewProjection,view,treeSmoke,0.20);
              gl.blendFunc(gl.SRC_ALPHA,gl.ONE);
            }
          }
          gl.depthMask(true);gl.disable(gl.BLEND);
        }
        // Cenizas que ascienden y derivan con el viento, solo dentro del área del impacto.
        if(campingAshFlakeMesh){
          gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
          const ashWind=afterImpactAge*0.00042;
          for(let i=0;i<18;i++){
            const phase=i*2.399+ashWind*(0.72+(i%4)*0.12);
            const rise=((afterImpactAge*0.00135+i*1.71)%11.5);
            const radius=2.5+(i%6)*1.65;
            const ashX=ix+Math.sin(phase)*radius+Math.sin(ashWind*0.48+i)*1.6;
            const ashZ=iz+Math.cos(phase*0.83)*radius*0.78;
            const ashY=iy+0.65+rise;
            const size=0.34+(i%4)*0.13;
            const ashModel=multiply(translation(ashX,ashY,ashZ),multiply(rotationY(phase*1.7),multiply(rotationX(Math.sin(phase)*0.7),scaling(size,size,size))));
            bindMesh(gl,program,campingAshFlakeMesh,viewProjection,view,ashModel,0.36+(i%3)*0.06);
          }
          gl.depthMask(true);gl.disable(gl.BLEND);
        }
      }
      const campingLocalZ = -campingProgress;
      const campingPathSlope = (campingPathCenter(campingLocalZ + 0.35) - campingPathCenter(campingLocalZ - 0.35)) / 0.7;
      const campingHeading = campingStage ? Math.atan2(campingPathSlope, 1) : 0;
      const carRotation=multiply(rotationY(steeringAngle + campingHeading),rotationX(uphillPitch));
      const carModel=multiply(translation(carX,carY,carZ),carRotation);
      const aerialVisibility = 1 - smooth(5.1, 5.95, elapsed);
      const carVisibility = campingPortalDimensionActive?0:stageRef.current === "campingExit" || stageRef.current === "campingOnFoot" || stageRef.current === "campingAssembly" || stageRef.current === "campingResting" || stageRef.current === "campingCinematic" || stageRef.current === "campingAfterMeteor" ? 1 : aerialVisibility;
      const signalZ=SIGNAL_Z,signalX=roadCenter(signalZ)+3.55,signalGround=roadHeightAt(signalZ)-.18;
      const signalActive=["climbing","signalEncounter","signalAim","escape"].includes(stageRef.current);
      if(signalActive&&signalRedMesh){
        const redModel=multiply(translation(signalX,signalGround+6.12,signalZ+.39),scaling(2.55,2.55,2.55));
        bindMesh(gl,program,signalRedMesh,viewProjection,view,redModel);
      }
      if((stageRef.current==="signalEncounter"||stageRef.current==="signalAim"||stageRef.current==="escape")&&armedThreatBodyMesh){
        let npcX=roadCenter(THREAT_Z)+laneOffset,npcZ=THREAT_Z;
        let npcY=roadHeightAt(npcZ)-.02,impactFall=0;
        if(stageRef.current==="escape"&&npcImpactAt>0){
          const hitAge=(now-npcImpactAt)/1000;
          impactFall=smooth(0,.48,hitAge);
          npcX=npcImpactX+2.0*impactFall;
          npcZ=npcImpactZ+.8*impactFall;
          const airborne=1-smooth(.28,.9,hitAge);
          npcY=roadHeightAt(npcZ)-.02+Math.sin(Math.min(hitAge,.62)/.62*Math.PI)*1.2*airborne;
        }
        const threatAge=stageRef.current==="signalEncounter"
          ? clamp((now-signalEncounterStartedAt)/1000,0,3)
          : 3;
        const aimStartSeconds=(NPC_NERVOUS_MS-NPC_AIM_RAISE_MS)/1000;
        const aimProgress=stageRef.current==="signalEncounter"
          ? smooth(aimStartSeconds,NPC_NERVOUS_MS/1000,threatAge)
          : 1;
        const nervousness=stageRef.current==="signalEncounter"?1-aimProgress:0;
        const anger=stageRef.current==="signalEncounter"?smooth(1.1,2.8,threatAge):1;
        const bodySway=stageRef.current==="escape"&&npcImpactAt>0
          ? 0
          : Math.sin(now*.021)*.018*nervousness + Math.sin(now*.037)*.009*nervousness + anger*.025;
        const bodyBob=stageRef.current==="escape"&&npcImpactAt>0
          ? 0
          : Math.sin(now*.028)*.035*nervousness;
        const fallRotation=rotationZ(1.48*impactFall);
        const npcRoot=multiply(translation(npcX,npcY+bodyBob,npcZ),fallRotation);
        const bodyModel=multiply(npcRoot,rotationZ(bodySway));
        if(npcDialogueRef.current&&npcDialogueTextRef.current){
          const warningAge=stageRef.current==="signalEncounter"
            ? clamp((now-signalEncounterStartedAt)/1000,0,3)
            : stageRef.current==="signalAim"
              ? 3+clamp((now-signalAimStartedAt)/1000,0,1)
              : -1;
          if(warningAge>=0){
            const firstLineEnd=1.34;
            const firstLine=warningAge<firstLineEnd;
            const activeText=firstLine?NPC_FIRST_WARNING_TEXT:NPC_SECOND_WARNING_TEXT;
            const lineAge=firstLine?warningAge:warningAge-firstLineEnd;
            const lineDuration=firstLine?firstLineEnd:4-firstLineEnd;
            const typeDuration=firstLine?0.72:1.28;
            const reveal=smooth(0.035,typeDuration,lineAge);
            const visibleCharacters=Math.min(activeText.length,Math.ceil(activeText.length*reveal));
            npcDialogueTextRef.current.textContent=activeText.slice(0,visibleCharacters);
            const opacity=smooth(0.035,0.19,lineAge)*(1-smooth(lineDuration-0.18,lineDuration,lineAge));
            const headX=npcX-Math.sin(bodySway)*2.82;
            const headY=npcY+bodyBob+Math.cos(bodySway)*2.82;
            const anchor=projectToViewport([headX,headY,npcZ],viewProjection,rect.width,rect.height);
            if(anchor){
              const panelWidth=Math.min(320,Math.max(220,rect.width-24));
              const halfPanel=panelWidth*.5;
              const screenX=clamp(anchor.x,halfPanel+8,rect.width-halfPanel-8);
              const screenY=clamp(anchor.y,92,rect.height-28);
              npcDialogueRef.current.style.transform=
                `translate3d(${rect.left+screenX}px,${rect.top+screenY}px,0) translate(-50%,calc(-100% - 14px))`;
              npcDialogueRef.current.style.opacity=String(opacity);
              npcDialogueRef.current.style.visibility=opacity>.005?"visible":"hidden";
            }else{
              npcDialogueRef.current.style.opacity="0";
              npcDialogueRef.current.style.visibility="hidden";
            }
          }else{
            npcDialogueRef.current.style.opacity="0";
            npcDialogueRef.current.style.visibility="hidden";
            npcDialogueTextRef.current.textContent="";
          }
        }
        bindMesh(gl,program,armedThreatBodyMesh,viewProjection,view,bodyModel);
        if(armedThreatArmsMesh){
          const jitterGain=stageRef.current==="escape"?0:(.035+.105*smooth(0,2.7,threatAge))*nervousness;
          const weaponPitch=.72*(1-aimProgress)
            +(Math.sin(now*.031)+Math.sin(now*.047+.8)*.42)*jitterGain;
          const weaponYaw=(Math.sin(now*.019+.6)+Math.sin(now*.041)*.32)*jitterGain*.85;
          const shoulderPivot=multiply(bodyModel,translation(0,1.43,0));
          const armsModel=multiply(
            multiply(
              multiply(shoulderPivot,rotationY(weaponYaw)),
              rotationX(weaponPitch),
            ),
            translation(0,-1.43,0),
          );
          bindMesh(gl,program,armedThreatArmsMesh,viewProjection,view,armsModel);
        }
        if(threatAngryBrowsMesh&&anger>.01){
          gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
          bindMesh(gl,program,threatAngryBrowsMesh,viewProjection,view,bodyModel,anger);
          gl.depthMask(true);gl.disable(gl.BLEND);
        }
      }
      if(npcImpactAt>0&&bloodMesh){
        const bloodAge=(now-npcImpactAt)/1000,opacity=1-smooth(.7,2.1,bloodAge);
        if(opacity>.01){
          const bloodX=npcImpactX+1.0,bloodZ=npcImpactZ+.5;
          const bloodModel=multiply(translation(bloodX,roadHeightAt(bloodZ)+.13,bloodZ),scaling(1.45,.7,1.45));
          bindMesh(gl,program,bloodMesh,viewProjection,view,bloodModel,opacity*.72);
        }
      }
      if (stageRef.current === "crashed" && crashExplosionMesh) {
        const age = Math.max(0, (now - crashStartedAt) / 1000);
        const flare = smooth(0, 0.12, age) * (1 - smooth(1.25, 2.0, age));
        const size = 0.8 + smooth(0, 0.25, age) * 1.55;
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.depthMask(false);
        const explosionModel = multiply(
          translation(carX, carY + 0.08, carZ - 1.9),
          scaling(size, size * 1.28, size),
        );
        bindMesh(gl, program, crashExplosionMesh, viewProjection, view, explosionModel, flare);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      }
      if (stageRef.current !== "crashed" && carVisibility > 0.01) {
        const exteriorFinish = stageRef.current === "campingOnFoot" || stageRef.current === "campingAfterMeteor" ? 1 : 0;
        bindMesh(gl, program, carMesh, viewProjection, view, carModel, 1, exteriorFinish);
      }
      if (campingStage && campingTrunkOpenedAt > 0 && campingTrunkLidMesh) {
        const trunkProgress = smooth(0, 900, now - campingTrunkOpenedAt);
        if (trunkProgress > 0.16 && campingTrunkWellMesh) {
          bindMesh(gl, program, campingTrunkWellMesh, viewProjection, view, carModel);
        }
        if (trunkProgress > 0.28 && !campingTentTaken && campingFoldedTentMesh) {
          bindMesh(gl, program, campingFoldedTentMesh, viewProjection, view, carModel);
        }
        if (trunkProgress > 0.28 && !campingToolboxTaken && campingToolboxMesh) {
          bindMesh(gl, program, campingToolboxMesh, viewProjection, view, carModel);
        }
        const hingeY = 0.91, hingeZ = 1.55;
        const lidModel = multiply(
          carModel,
          multiply(
            translation(0, hingeY, hingeZ),
            multiply(rotationX(-1.16 * trunkProgress), translation(0, -hingeY, -hingeZ)),
          ),
        );
        bindMesh(gl, program, campingTrunkLidMesh, viewProjection, view, lidModel);
      }
      if (campingStage && campingTentPlaced && campingPlacedTentMesh) {
        const tentGround = campingGroundHeight(campingTentX, campingTentZ);
        const tentModel = multiply(
          translation(campingOriginX + campingTentX, campingGroundY + tentGround - 0.035, campingOriginZ + campingTentZ),
          rotationY(0.06),
        );
        gl.uniform1f(campingWindTimeLocation,elapsed);
        gl.uniform1f(campingWindDirectionLocation,campingWindDirection);
        gl.uniform1f(campingWindLocation,0.16+campingWindStrength*0.055);
        bindMesh(gl, program, campingPlacedTentMesh, viewProjection, view, tentModel);
        gl.uniform1f(campingWindLocation,0);
      }
      if(campingStage&&campingChairPlaced&&campingChairMesh){
        const chairGround=campingGroundHeight(campingChairX,campingChairZ);
        const chairModel=multiply(
          translation(campingOriginX+campingChairX,campingGroundY+chairGround,campingOriginZ+campingChairZ),
          rotationY(campingChairYaw),
        );
        bindMesh(gl,program,campingChairMesh,viewProjection,view,chairModel);
      }
      if (campingStage && campingToolboxPlaced && campingToolboxMesh) {
        const toolboxGround=campingGroundHeight(campingToolboxX,campingToolboxZ);
        if(campingToolboxOpened&&campingToolboxOpenMesh){
          const openBoxModel=translation(campingOriginX+campingToolboxX,campingGroundY+toolboxGround,campingOriginZ+campingToolboxZ);
          bindMesh(gl,program,campingToolboxOpenMesh,viewProjection,view,openBoxModel);
          if(!campingFlashlightTaken&&campingFlashlightMesh){
            const p=campingFlashlightLocalPoint();
            const flashlightModel=multiply(translation(campingOriginX+p.x,campingGroundY+toolboxGround,campingOriginZ+p.z),rotationY(Math.PI/2));
            bindMesh(gl,program,campingFlashlightMesh,viewProjection,view,flashlightModel);
          }
          if(!campingMetalCaseTaken&&campingMetalCaseMesh){
            const p=campingMetalCaseLocalPoint();
            const caseModel=translation(campingOriginX+p.x,campingGroundY+toolboxGround,campingOriginZ+p.z);
            bindMesh(gl,program,campingMetalCaseMesh,viewProjection,view,caseModel);
            if(campingMetalCaseLidMesh)bindMesh(gl,program,campingMetalCaseLidMesh,viewProjection,view,caseModel);
          }
        }else{
          const toolboxModel=translation(campingOriginX+campingToolboxX-0.36,campingGroundY+toolboxGround-0.855,campingOriginZ+campingToolboxZ-1.68);
          bindMesh(gl,program,campingToolboxMesh,viewProjection,view,toolboxModel);
        }
      }
      if(campingStage&&campingToolboxPlaced&&!campingWoodTaken&&campingWoodPileMesh){
        const p=campingWoodLocalPoint();
        const model=translation(campingOriginX+p.x,campingGroundY+campingGroundHeight(p.x,p.z),campingOriginZ+p.z);
        bindMesh(gl,program,campingWoodPileMesh,viewProjection,view,model);
      }
      if(campingStage&&campingCampfireLit&&campingFirewoodMesh&&campingFireFlameMesh){
        const ground=campingGroundHeight(campingCampfireX,campingCampfireZ);
        const fx=campingOriginX+campingCampfireX, fy=campingGroundY+ground, fz=campingOriginZ+campingCampfireZ;
        bindMesh(gl,program,campingFirewoodMesh,viewProjection,view,translation(fx,fy,fz));
        const sway=Math.sin(now*0.012)*0.045+Math.sin(now*0.023)*0.022;
        const flameModel=multiply(translation(fx,fy,fz),multiply(rotationY(sway),scaling(0.94+Math.sin(now*0.017)*0.075,0.96+Math.sin(now*0.021+0.7)*0.11,0.94+Math.cos(now*0.016)*0.055)));
        gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
        bindMesh(gl,program,campingFireFlameMesh,viewProjection,view,flameModel,0.97);
        if(campingFireEmberMesh)for(let i=0;i<7;i++){
          const life=((now*0.00115+i*0.37)%1.55)/1.55, angle=i*2.399+now*0.0014;
          const x=fx+Math.sin(angle)*(0.10+life*0.25),y=fy+0.52+life*1.42,z=fz+Math.cos(angle)*(0.10+life*0.22);
          const size=0.72+(1-life)*0.34;
          bindMesh(gl,program,campingFireEmberMesh,viewProjection,view,multiply(translation(x,y,z),scaling(size,size,size)),1-smooth(0.72,1,life));
        }
        if(campingFireSmokeMesh)for(let i=0;i<4;i++){
          const life=((now*0.00062+i*0.29)%1.8)/1.8, drift=now*0.0008+i*1.7;
          const x=fx+Math.sin(drift)*(0.12+life*0.24),y=fy+1.02+life*1.52,z=fz+Math.cos(drift*0.83)*(0.10+life*0.18);
          const size=0.74+life*1.38;
          bindMesh(gl,program,campingFireSmokeMesh,viewProjection,view,multiply(translation(x,y,z),scaling(size,0.86+life*0.58,size)),(1-life)*0.19);
        }
        gl.depthMask(true); gl.disable(gl.BLEND);
      }
      if(stageRef.current==="campingResting"&&campingRestStartedAt>0&&!campingRestFinished){
        const restAge=now-campingRestStartedAt;
        const prepAge=campingRestPrepStartedAt>0?now-campingRestPrepStartedAt:0;
        const smokeAge=campingSmokeStartedAt>0?now-campingSmokeStartedAt:0;
        const cameraForward:V3=[Math.sin(campingRestCameraYaw),0,-Math.cos(campingRestCameraYaw)];
        const cameraRight:V3=[Math.cos(campingRestCameraYaw),0,Math.sin(campingRestCameraYaw)];
        const cameraProp=(x:number,y:number,depth:number,angle=0):Float32Array=>{
          const position:V3=[
            eye[0]+cameraRight[0]*x+cameraForward[0]*depth,
            eye[1]+y,
            eye[2]+cameraRight[2]*x+cameraForward[2]*depth,
          ];
          return multiply(translation(position[0],position[1],position[2]),rotationY(angle-campingRestCameraYaw));
        };
        const seatedFade=smooth(900,1850,restAge);
        if(campingRestHandsMesh&&seatedFade>0.001){
          const prepHandMotion=prepAge>0?smooth(120,850,prepAge)*(1-smooth(3900,5200,prepAge))*0.075:0;
          const smokeHandMotion=smokeAge>0?Math.sin(smokeAge*0.0055+campingSmokeVariation*0.9)*0.026:0;
          const handReach=smokeAge>0?smooth(120,520,smokeAge)*(1-smooth(980,1480,smokeAge)):0;
          const handsModel=multiply(cameraProp(-handReach*0.035,-0.10+prepHandMotion+handReach*0.025+Math.max(0,smokeHandMotion),1.12),rotationZ(smokeHandMotion*0.35-prepHandMotion*0.2-handReach*0.025));
          const activePinchBlend=prepAge>0?smooth(1450,2550,prepAge)*(1-smooth(4450,5100,prepAge)):0;
          gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
          bindMesh(gl,program,campingRestHandsMesh,viewProjection,view,handsModel,seatedFade*(1-activePinchBlend*0.92));
        }
        if(prepAge>0&&prepAge<5550){
          const caseOpacity=seatedFade*(1-smooth(4850,5550,prepAge));
          const caseModel=multiply(cameraProp(-0.25,-0.49,0.88),scaling(2.05,2.05,2.05));
          if(campingMetalCaseMesh){
            bindMesh(gl,program,campingMetalCaseMesh,viewProjection,view,caseModel,caseOpacity);
          }
          const lidProgress=smooth(180,980,prepAge);
          if(campingMetalCaseLidMesh){
            const lidPivot=multiply(
              translation(0,0.208,-0.085),
              multiply(rotationX(-1.18*lidProgress),translation(0,-0.208,0.085)),
            );
            const lidModel=multiply(caseModel,lidPivot);
            bindMesh(gl,program,campingMetalCaseLidMesh,viewProjection,view,lidModel,caseOpacity);
          }
          const transfer=smooth(2550,4550,prepAge);
          const release=smooth(4250,4750,prepAge);
          if(campingRestHerbMesh&&prepAge<4900){
            const herbX=mix(-0.25,0.575,transfer);
            const herbY=mix(-0.22,-0.205,transfer)-release*0.025;
            const herbDepth=mix(0.87,0.82,transfer);
            const herbModel=multiply(cameraProp(herbX,herbY,herbDepth),scaling(0.78,0.78,0.78));
            bindMesh(gl,program,campingRestHerbMesh,viewProjection,view,herbModel,caseOpacity*(1-smooth(4480,4900,prepAge)));
          }
          if(campingRestPinchHandMesh&&prepAge>1450&&prepAge<5100){
            const pinchReach=smooth(1450,2550,prepAge)*(1-smooth(4450,5100,prepAge));
            const pinchX=mix(-0.31,0.49,transfer);
            const pinchY=mix(-0.22,-0.205,transfer);
            const pinchDepth=mix(0.91,0.78,transfer);
            const pinchModel=multiply(
              cameraProp(pinchX,pinchY,pinchDepth),
              multiply(rotationZ(-0.18+release*0.14),scaling(1.08,1.08,1.08)),
            );
            gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
            bindMesh(gl,program,campingRestPinchHandMesh,viewProjection,view,pinchModel,caseOpacity*pinchReach);
            gl.depthMask(true); gl.disable(gl.BLEND);
          }
        }
        if((campingPipePrepared||prepAge>3300)&&campingRestBongMesh){
          const prepBongProgress=campingPipePrepared?1:smooth(3300,5050,prepAge);
          const variation=campingSmokeVariation;
          const reach=smokeAge>0?smooth(100+variation*22,580+variation*28,smokeAge)*(1-smooth(1180+variation*22,1580+variation*30,smokeAge)):0;
          const bongX=mix(0.35+variation*0.012,0.012-variation*0.006,reach);
          const bongY=mix(-0.36,-0.47,reach);
          const bongDepth=mix(0.84,0.62,reach);
          const bongTilt=-0.13*reach+Math.sin(smokeAge*0.004+variation)*0.006*reach;
          const bongOpacity=seatedFade*prepBongProgress;
          const bongRotation=multiply(rotationX(-0.12*reach),rotationZ(bongTilt));
          const bongModel=multiply(cameraProp(bongX,bongY,bongDepth),multiply(bongRotation,scaling(1.12,1.12,1.12)));
          bindMesh(gl,program,campingRestBongMesh,viewProjection,view,bongModel,bongOpacity*0.42);
          const bowlLoadOpacity=campingPipePrepared?1:smooth(4380,5100,prepAge);
          if(campingRestBongContentsMesh&&bowlLoadOpacity>0.001){
            bindMesh(gl,program,campingRestBongContentsMesh,viewProjection,view,bongModel,bongOpacity*bowlLoadOpacity);
          }
          if(campingRestBongHighlightsMesh){
            bindMesh(gl,program,campingRestBongHighlightsMesh,viewProjection,view,bongModel,bongOpacity*0.80);
          }
          const emberStrength=smooth(520+variation*18,780+variation*24,smokeAge)*(1-smooth(1220+variation*24,1500+variation*20,smokeAge));
          if(campingRestBongEmberMesh&&emberStrength>0.001){
            const heatPulse=0.82+Math.sin(now*0.041+variation*1.8)*0.18;
            const emberModel=multiply(bongModel,scaling(1+heatPulse*0.08,1+heatPulse*0.12,1+heatPulse*0.08));
            bindMesh(gl,program,campingRestBongEmberMesh,viewProjection,view,emberModel,emberStrength*heatPulse*0.94);
          }
        }
        if(smokeAge>0&&campingRestLighterMesh&&smokeAge<1050){
          const lighterModel=multiply(cameraProp(0.39,-0.34,0.73),scaling(1.12,1.12,1.12));
          bindMesh(gl,program,campingRestLighterMesh,viewProjection,view,lighterModel,seatedFade);
        }
        const exhaleAge=smokeAge-(1640+campingSmokeVariation*8);
        if(exhaleAge>0&&exhaleAge<1120&&campingFireSmokeMesh){
          const variation=campingSmokeVariation;
          const puffCount=6;
          gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
          for(let i=0;i<puffCount;i++){
            const start=i*(54+variation*3);
            const life=clamp((exhaleAge-start)/(760+variation*22),0,1);
            if(life<=0||life>=1)continue;
            const drift=exhaleAge*0.0017+i*1.37+variation*0.63;
            const x=Math.sin(drift)*0.095+Math.sin(drift*0.57+i)*0.035+life*(i%2?0.065:-0.035);
            const y=-0.15+life*(0.62+variation*0.018);
            const depth=0.61+life*0.13;
            const size=0.22+life*(0.48+variation*0.018);
            const smokeModel=multiply(cameraProp(x,y,depth),scaling(size,size*1.22,size*0.92));
            bindMesh(gl,program,campingFireSmokeMesh,viewProjection,view,smokeModel,(1-life)*0.17);
            const innerModel=multiply(cameraProp(x-0.012,y+0.018,depth+0.012),scaling(size*0.70,size*0.82,size*0.70));
            bindMesh(gl,program,campingFireSmokeMesh,viewProjection,view,innerModel,(1-life)*0.11);
          }
          gl.depthMask(true); gl.disable(gl.BLEND);
        }
        gl.depthMask(true); gl.disable(gl.BLEND);
      }
      const portalShipDX=campingPlayerX-campingAlienShipX,portalShipDZ=campingPlayerZ-campingAlienShipZ;
      const portalShipCos=Math.cos(campingAlienShipYaw),portalShipSin=Math.sin(campingAlienShipYaw);
      const portalPlayerLocalX=portalShipCos*portalShipDX-portalShipSin*portalShipDZ;
      const portalPlayerLocalZ=portalShipSin*portalShipDX+portalShipCos*portalShipDZ;
      const playerInsideAlienCraft=Math.hypot(portalPlayerLocalX,portalPlayerLocalZ)<5.78;
      if(stageRef.current==="campingAfterMeteor"&&campingPortalPositionReady&&!campingPortalDimensionActive&&
        playerInsideAlienCraft&&campingPortalRingMesh&&campingPortalApertureMesh){
        const portalWorldX=campingOriginX+campingPortalX,portalWorldY=campingGroundY+campingPortalGroundY,portalWorldZ=campingOriginZ+campingPortalZ;
        const portalBase=multiply(translation(portalWorldX,portalWorldY,portalWorldZ),rotationY(campingPortalYaw));
        const portalCenterY=1.42;
        // La elipse blanca llena el umbral y escribe profundidad: no se renderiza nada de la cirugía
        // ni de la dimensión interior hasta que campingPortalDimensionActive pasa a true.
        const apertureModel=multiply(portalBase,multiply(translation(0,portalCenterY,0.065),scaling(0.76,1.22,1)));
        gl.disable(gl.BLEND);
        gl.depthMask(true);
        bindMesh(gl,program,campingPortalApertureMesh,viewProjection,view,apertureModel,1);

        // Contorno blanco fino, dibujado por delante de la superficie opaca.
        const ringModel=multiply(portalBase,multiply(translation(0,portalCenterY,0.12),scaling(0.79,1.25,1)));
        bindMesh(gl,program,campingPortalRingMesh,viewProjection,view,ringModel);
        if(campingPortalGlowMesh){
          gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE);gl.depthMask(false);
          const shimmer=multiply(ringModel,scaling(1+Math.sin(now*0.0032)*0.006,1+Math.sin(now*0.0027+0.8)*0.008,1));
          bindMesh(gl,program,campingPortalGlowMesh,viewProjection,view,shimmer,0.28+Math.sin(now*0.004)*0.035);
          gl.depthMask(true);gl.disable(gl.BLEND);
        }
      }
      if(campingPortalDimensionActive&&alienDimensionFloorMesh&&alienSurgeryTableMesh&&alienSurgeryPatientMesh&&alienSurgeryGreyMesh&&alienSurgeryArmsMesh){
        const floorOrigin=translation(campingOriginX,campingGroundY+campingPortalFloorY,campingOriginZ);
        gl.disable(gl.BLEND);gl.depthMask(true);
        bindMesh(gl,program,alienDimensionFloorMesh,viewProjection,view,floorOrigin);
        bindMesh(gl,program,alienSurgeryTableMesh,viewProjection,view,floorOrigin);
        const patientModel=translation(campingOriginX,campingGroundY+campingPortalFloorY+1.30,campingOriginZ-19.5);
        bindMesh(gl,program,alienSurgeryPatientMesh,viewProjection,view,patientModel);

        const procedureMotion=Math.sin(now*0.0017),surgeonScale=1.0;
        const surgeonLeft=multiply(
          translation(campingOriginX-2.42,campingGroundY+campingPortalFloorY+0.08,campingOriginZ-19.5),
          multiply(rotationY(Math.PI/2+0.035*procedureMotion),multiply(rotationZ(0.008*procedureMotion),scaling(surgeonScale,surgeonScale,surgeonScale))),
        );
        const surgeonRight=multiply(
          translation(campingOriginX+2.42,campingGroundY+campingPortalFloorY+0.08,campingOriginZ-19.5),
          multiply(rotationY(-Math.PI/2-0.025*procedureMotion),multiply(rotationZ(-0.006*procedureMotion),scaling(surgeonScale,surgeonScale,surgeonScale))),
        );
        bindMesh(gl,program,alienSurgeryGreyMesh,viewProjection,view,surgeonLeft);
        bindMesh(gl,program,alienSurgeryGreyMesh,viewProjection,view,surgeonRight);
        bindMesh(gl,program,alienSurgeryArmsMesh,viewProjection,view,multiply(surgeonLeft,rotationX(0.035*Math.sin(now*0.0022)+0.028*Math.sin(now*0.0014))));
        bindMesh(gl,program,alienSurgeryArmsMesh,viewProjection,view,multiply(surgeonRight,rotationX(-0.025+0.024*Math.sin(now*0.0018+1.2))));
        if(alienSurgeryToolMesh){
          const toolModel=multiply(
            translation(campingOriginX-0.82+Math.sin(now*0.0018)*0.045,campingGroundY+campingPortalFloorY+1.52,campingOriginZ-19.35),
            multiply(rotationX(Math.PI/2),multiply(rotationZ(0.18*Math.sin(now*0.0018)),scaling(0.78,0.78,0.78))),
          );
          bindMesh(gl,program,alienSurgeryToolMesh,viewProjection,view,toolModel);
        }
        if(alienSurgeryFieldMesh){
          gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE);gl.depthMask(false);
          const fieldModel=multiply(translation(campingOriginX,campingGroundY+campingPortalFloorY+1.48,campingOriginZ-19.84),scaling(1.18,0.72,1));
          bindMesh(gl,program,alienSurgeryFieldMesh,viewProjection,view,fieldModel,0.46+0.16*Math.sin(now*0.0031));
          gl.depthMask(true);gl.disable(gl.BLEND);
        }
      }
      if(stageRef.current==="campingAfterMeteor"&&!campingPortalDimensionActive&&!campingForestAwakeningSceneReady&&campingAlienShipMesh){
        const shipWorldX=campingOriginX+campingAlienShipX;
        const shipWorldY=campingGroundY+campingGroundHeight(campingAlienShipX,campingAlienShipZ)+0.01;
        const shipWorldZ=campingOriginZ+campingAlienShipZ;
        const shipModel=multiply(translation(shipWorldX,shipWorldY,shipWorldZ),multiply(rotationY(campingAlienShipYaw),rotationZ(0.075)));
        const shipDistanceToPlayer=Math.hypot(campingPlayerX-campingAlienShipX,campingPlayerZ-campingAlienShipZ);
        gl.uniform1f(alienDiscMaterialLocation,1);
        if(campingAlienShipDebrisMesh)bindMesh(gl,program,campingAlienShipDebrisMesh,viewProjection,view,shipModel,0.96);
        bindMesh(gl,program,campingAlienShipMesh,viewProjection,view,shipModel,1);
        gl.uniform1f(alienDiscMaterialLocation,0);
        if(campingAlienShipGlowMesh){
          const energyPulse=0.66+Math.sin(now*0.0031)*0.12+Math.sin(now*0.0067+1.2)*0.08;
          gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE);gl.depthMask(false);
          const glowModel=multiply(shipModel,scaling(1,1+Math.sin(now*0.004)*0.012,1));
          bindMesh(gl,program,campingAlienShipGlowMesh,viewProjection,view,glowModel,energyPulse);
          gl.depthMask(true);gl.disable(gl.BLEND);
        }
        if(campingAlienVaporMesh){
          // Plumas de humo oscuro salen de dos roturas del casco y se elevan con deriva lenta.
          gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
          for(let i=0;i<5;i++){
            const plume=i<3?0:1,layer=i%3;
            const drift=now*0.00024+i*1.83;
            const sourceX=plume===0?5.12:4.58;
            const sourceZ=plume===0?2.72:3.42;
            const yawCos=Math.cos(campingAlienShipYaw),yawSin=Math.sin(campingAlienShipYaw);
            const riseCycle=(now*0.00016+i*0.19)%1;
            const vaporX=shipWorldX+yawCos*sourceX+yawSin*sourceZ+Math.sin(drift)*(0.32+layer*0.20);
            const vaporY=shipWorldY+0.83+layer*0.62+riseCycle*0.42+Math.sin(drift*1.25)*0.12;
            const vaporZ=shipWorldZ-yawSin*sourceX+yawCos*sourceZ+Math.cos(drift*0.76)*(0.25+layer*0.14);
            const vaporSize=0.52+layer*0.23+(i===4?0.12:0);
            const opacity=(0.105-layer*0.014)*(0.82+0.18*Math.sin(drift*0.6))*(1.0-riseCycle*0.38);
            const vaporModel=multiply(translation(vaporX,vaporY,vaporZ),scaling(vaporSize,vaporSize*1.52,vaporSize*0.88));
            bindMesh(gl,program,campingAlienVaporMesh,viewProjection,view,vaporModel,opacity);
          }
          gl.depthMask(true);gl.disable(gl.BLEND);
        }
        // Cortocircuitos muy breves en la abertura, sin convertir la nave en un foco RGB.
        if(campingAlienShipSparksMesh){
          const sparkPulse=Math.pow(Math.max(0,Math.sin(now*0.0038+0.7)),17);
          if(sparkPulse>0.012){
            gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE);gl.depthMask(false);
            bindMesh(gl,program,campingAlienShipSparksMesh,viewProjection,view,shipModel,Math.min(0.82,sparkPulse*0.9));
            gl.depthMask(true);gl.disable(gl.BLEND);
          }
        }
      }
      if(stageRef.current==="campingAfterMeteor"&&!campingPortalDimensionActive&&!campingForestAwakeningSceneReady&&campingCowMesh){
        const cowGround=campingGroundHeight(campingCowX,campingCowZ);
        const cowWorldX=campingOriginX+campingCowX;
        const cowWorldY=campingGroundY+cowGround;
        const cowWorldZ=campingOriginZ+campingCowZ;
        const cowModel=multiply(translation(cowWorldX,cowWorldY,cowWorldZ),
          multiply(rotationY(campingCowYaw),rotationX(0.035)));
        bindMesh(gl,program,campingCowMesh,viewProjection,view,cowModel,1,0,0,0,1);
        const cowDistance=Math.hypot(campingPlayerX-campingCowX,campingPlayerZ-campingCowZ);
        if(campingCowWormMesh&&cowDistance<22){
          if(now-campingCowWormsLastUpdatedAt>=75){
            const wormData=buildCampingCowWorms(now*0.001,campingCowX,campingCowZ,cowGround,campingCowYaw).data();
            if(wormData.length/9===campingCowWormMesh.count){
              gl.bindBuffer(gl.ARRAY_BUFFER,campingCowWormMesh.buffer);
              gl.bufferSubData(gl.ARRAY_BUFFER,0,wormData);
              campingCowWormsLastUpdatedAt=now;
            }
          }
          bindMesh(gl,program,campingCowWormMesh,viewProjection,view,cowModel,1,0,0,1,0);
        }
      }
      if(stageRef.current==="campingAfterMeteor"&&!campingPortalDimensionActive&&campingForestGreyCinematicStartedAt>0&&
        !campingForestGreyCinematicFinished&&campingForestGreyTree&&campingGreyAlienMesh){
        const forestAge=now-campingForestGreyCinematicStartedAt;
        if(forestAge<5750){
          const revealProgress=0.74+0.26*smooth(0,180,forestAge);
          const retreatProgress=smooth(560,1220,forestAge);
          const towardX=campingForestGreyTree.x-campingPlayerX;
          const towardZ=campingForestGreyTree.z-campingPlayerZ;
          const directionLength=Math.max(0.001,Math.hypot(towardX,towardZ));
          const forwardX=towardX/directionLength;
          const forwardZ=towardZ/directionLength;
          const sideX=-forwardZ,sideZ=forwardX;
          const behindDistance=1.10+retreatProgress*0.92;
          const lateralOffset=0.98*revealProgress*(1-retreatProgress);
          const greyX=campingForestGreyTree.x+forwardX*behindDistance+sideX*lateralOffset;
          const greyZ=campingForestGreyTree.z+forwardZ*behindDistance+sideZ*lateralOffset;
          const greyGround=campingGroundY+campingGroundHeight(greyX,greyZ);
          const greyScale=0.81;
          const footAnchor=1.59*greyScale;
          const faceYaw=Math.atan2(campingPlayerX-greyX,campingPlayerZ-greyZ);
          const profileTurn=smooth(720,1280,forestAge);
          const alienYaw=faceYaw+profileTurn*0.64;
          const quietLean=(1-retreatProgress)*0.036*smooth(150,360,forestAge);
          const breath=1+Math.sin(now*0.0017)*0.006;
          const forestGreyModel=multiply(
            translation(campingOriginX+greyX,greyGround+footAnchor,campingOriginZ+greyZ),
            multiply(rotationY(alienYaw),multiply(rotationZ(quietLean),scaling(greyScale,greyScale*breath,greyScale))),
          );
          gl.enable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.depthMask(true);
          bindMesh(gl,program,campingGreyAlienMesh,viewProjection,view,forestGreyModel,1);
        }
      }

      if(stageRef.current==="campingAfterMeteor"&&cabinAbductionCinematicStartedAt>0&&
        !cabinAbductionCinematicFinished&&campingAbductionUfoMesh){
        const age=now-cabinAbductionCinematicStartedAt;
        const crossX=campingOriginX+CAMPING_CROSS_LOOKOUT_ANCHOR.x;
        const crossZ=campingOriginZ+CAMPING_CROSS_LOOKOUT_ANCHOR.z;
        const groundY=campingGroundY+campingGroundHeight(CAMPING_CROSS_LOOKOUT_ANCHOR.x,CAMPING_CROSS_LOOKOUT_ANCHOR.z);
        const beamStrength=smooth(2050,2520,age)*(1-smooth(8420,8940,age));
        const abductionX=crossX+1.55,abductionZ=crossZ+.10;
        if(beamStrength>.001&&(campingAbductionBeamMesh||campingAbductionGroundRingMesh)){
          gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE);gl.depthMask(false);
          const beamModel=translation(abductionX,groundY,abductionZ);
          if(campingAbductionBeamMesh)bindMesh(gl,program,campingAbductionBeamMesh,viewProjection,view,beamModel,.27*beamStrength);
          if(campingAbductionGroundRingMesh){
            const ringPulse=.76+.24*Math.sin(now*.008);
            bindMesh(gl,program,campingAbductionGroundRingMesh,viewProjection,view,
              multiply(translation(abductionX,groundY,abductionZ),scaling(1+ringPulse*.045,1,1+ringPulse*.045)),
              .64*beamStrength*ringPulse);
          }
          gl.depthMask(true);gl.disable(gl.BLEND);
        }
        const departureProgress=clamp((age-9180)/1120,0,1);
        // Aceleración sostenida: la nave gana velocidad y profundidad en vez de deslizarse en paralelo a cámara.
        const departure=Math.pow(departureProgress,2.05),spawn=smooth(180,920,age);
        const cameraRightX=Math.cos(onFootYaw),cameraRightZ=Math.sin(onFootYaw);
        const cameraForwardX=Math.sin(onFootYaw),cameraForwardZ=-Math.cos(onFootYaw);
        const rightTravel=96*departure+28*departure*departure;
        const depthTravel=80*departure+100*departure*departure;
        const flightVectorX=cameraRightX*rightTravel+cameraForwardX*depthTravel;
        const flightVectorZ=cameraRightZ*rightTravel+cameraForwardZ*depthTravel;
        const flightYaw=Math.atan2(-flightVectorZ,flightVectorX);
        const ufoX=abductionX+flightVectorX;
        const ufoY=groundY+11.45+10.8*departure+5.8*departure*departure;
        const ufoZ=abductionZ+flightVectorZ;
        const ufoScale=(.92*Math.pow(1-departure,1.34)+.006)*spawn;
        const ufoOpacity=(1-smooth(10080,10350,age))*spawn;
        if(ufoOpacity>.002){
          const ufoModel=multiply(translation(ufoX,ufoY,ufoZ),
            multiply(rotationY(flightYaw+age*.0055),multiply(rotationZ(Math.sin(age*.0019)*.055),scaling(ufoScale,ufoScale,ufoScale))));
          gl.uniform1f(alienDiscMaterialLocation,1);
          if(age<9600){
            gl.disable(gl.BLEND);gl.depthMask(true);
            bindMesh(gl,program,campingAbductionUfoMesh,viewProjection,view,ufoModel,ufoOpacity);
          }else{
            gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
            bindMesh(gl,program,campingAbductionUfoMesh,viewProjection,view,ufoModel,ufoOpacity);
            gl.depthMask(true);gl.disable(gl.BLEND);
          }
          gl.uniform1f(alienDiscMaterialLocation,0);
        }
        const trailOpacity=smooth(9240,9460,age)*(1-smooth(10110,10350,age))*clamp(departure*1.35,0,1);
        if(campingAbductionSpeedTrailMesh&&trailOpacity>.002){
          const trailModel=multiply(translation(ufoX,ufoY,ufoZ),
            multiply(rotationY(flightYaw),scaling(Math.max(.001,departure*1.48),1,1)));
          gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE);gl.depthMask(false);
          gl.uniform1f(alienDiscMaterialLocation,1);
          bindMesh(gl,program,campingAbductionSpeedTrailMesh,viewProjection,view,trailModel,.92*trailOpacity);
          gl.uniform1f(alienDiscMaterialLocation,0);
          gl.depthMask(true);gl.disable(gl.BLEND);
        }
      }

      if(stageRef.current==="campingAfterMeteor"&&!campingPortalDimensionActive&&!campingForestAwakeningSceneReady){
        const cowDistanceToPlayer=Math.hypot(campingPlayerX-campingCowX,campingPlayerZ-campingCowZ);
        const voiceAudio=cowVoiceAudioRef.current,audioContext=engineAudioRef.current?.context;
        if(!campingCowVoiceTriggered&&voiceAudio&&cowDistanceToPlayer<8.2){
          campingCowVoiceTriggered=true;campingCowVoicePlaysRemaining=2;campingCowVoiceNextAt=now;
          const voicePosition:V3=[
            campingOriginX+campingCowX+6.2,
            campingGroundY+campingGroundHeight(campingCowX,campingCowZ)+1.5,
            campingOriginZ+campingCowZ+3.8,
          ];
          if(audioContext)setSpatialAudioPosition(cowVoicePannerRef.current,voicePosition,audioContext);
        }
        if(voiceAudio){
          if(campingCowVoiceStopAt>0&&
            (voiceAudio.currentTime>=5||voiceAudio.ended||now>=campingCowVoiceStopAt)){
            voiceAudio.pause();voiceAudio.currentTime=0;campingCowVoiceStopAt=0;
            if(campingCowVoicePlaysRemaining>0)campingCowVoiceNextAt=now+720;
          }
          if(campingCowVoiceNextAt>0&&now>=campingCowVoiceNextAt&&campingCowVoicePlaysRemaining>0){
            voiceAudio.pause();try{voiceAudio.currentTime=0;}catch{}
            campingCowVoicePlaysRemaining--;campingCowVoiceNextAt=0;campingCowVoiceStopAt=now+7200;
            void voiceAudio.play().catch(error=>{
              console.warn("No se pudo reproducir la vocalización del cow",error);
              campingCowVoiceStopAt=0;campingCowVoicePlaysRemaining=0;
            });
          }
        }

        const forestGreyTriggerDistance=Math.hypot(
          campingPlayerX-CAMPING_GREY_TRIGGER_POINT.x,
          campingPlayerZ-CAMPING_GREY_TRIGGER_POINT.z,
        );
        if(campingForestGreyCinematicStartedAt<=0&&!campingForestGreyCinematicFinished&&
          campingForestGreyTree&&forestGreyTriggerDistance<=CAMPING_GREY_TRIGGER_RADIUS){
          startCampingForestGreyEncounter(now);
        }
        if(campingForestGreyCinematicStartedAt>0&&!campingForestGreyCinematicFinished){
          const forestAge=now-campingForestGreyCinematicStartedAt;
          if(forestAge>=1300&&!campingForestGreyStingerPlayed){
            campingForestGreyStingerPlayed=true;
            playCampingForestGreyStinger(audioContext,engineAudioRef.current?.master);
          }
          if(forestAge>=CAMPING_GREY_EVENT_DURATION_MS){
            campingForestGreyCinematicFinished=true;
            engineAudioRef.current?.setGreySignalInterference(0);
            engineAudioRef.current?.setCampingAmbienceDucked(false);
            keys.clear();resetMobileTouchControls();
            onFootMoving=false;onFootRunBlend=0;onFootCrouchBlend=0;onFootCameraLean=0;
            activeCampingPrompt="none";setCampingPrompt("none");
            setInteractionStage("campingAfterMeteor");
            canvas.style.cursor=pointerLocked?"none":"crosshair";
          }
        }

        const footstepsAudio=forestFootstepsAudioRef.current;
        if(footstepsAudio&&audioContext){
          if(campingFootstepsPlaying&&
            (footstepsAudio.currentTime-campingFootstepsSampleStart>=5||footstepsAudio.ended||now>=campingFootstepsStopAt)){
            footstepsAudio.pause();footstepsAudio.currentTime=0;campingFootstepsPlaying=false;
            campingFootstepsStopAt=0;campingFootstepsNextAt=now+9500+Math.random()*11500;
          }
          if(onFootMoving&&!campingFootstepsPlaying&&campingFootstepsNextAt<=0){
            campingFootstepsNextAt=now+6500+Math.random()*10500;
          }
          if(onFootMoving&&!campingFootstepsPlaying&&campingFootstepsNextAt>0&&now>=campingFootstepsNextAt&&
            Number.isFinite(footstepsAudio.duration)&&footstepsAudio.duration>0){
            const maxStart=Math.max(0,footstepsAudio.duration-5);
            campingFootstepsSampleStart=Math.random()*maxStart;
            campingFootstepsPanSide=(Math.random()-0.5)*5.4;campingFootstepsPanBack=4.2+Math.random()*3;
            try{footstepsAudio.pause();footstepsAudio.currentTime=campingFootstepsSampleStart;}
            catch{campingFootstepsNextAt=now+1800;}
            const behindX=-Math.sin(onFootYaw),behindZ=Math.cos(onFootYaw);
            const rightX=Math.cos(onFootYaw),rightZ=Math.sin(onFootYaw);
            setSpatialAudioPosition(forestFootstepsPannerRef.current,[
              campingOriginX+campingPlayerX+behindX*campingFootstepsPanBack+rightX*campingFootstepsPanSide,
              campingGroundY+campingWalkingHeight(campingPlayerX,campingPlayerZ)+0.65,
              campingOriginZ+campingPlayerZ+behindZ*campingFootstepsPanBack+rightZ*campingFootstepsPanSide,
            ],audioContext);
            campingFootstepsNextAt=0;campingFootstepsStopAt=now+7000;campingFootstepsPlaying=true;
            void footstepsAudio.play().catch(error=>{
              console.warn("No se pudieron reproducir las pisadas lejanas",error);
              campingFootstepsPlaying=false;campingFootstepsStopAt=0;
              campingFootstepsNextAt=now+9000+Math.random()*10000;
            });
          }
          if(campingFootstepsPlaying){
            const behindX=-Math.sin(onFootYaw),behindZ=Math.cos(onFootYaw);
            const rightX=Math.cos(onFootYaw),rightZ=Math.sin(onFootYaw);
            setSpatialAudioPosition(forestFootstepsPannerRef.current,[
              campingOriginX+campingPlayerX+behindX*campingFootstepsPanBack+rightX*campingFootstepsPanSide,
              campingGroundY+campingWalkingHeight(campingPlayerX,campingPlayerZ)+0.65,
              campingOriginZ+campingPlayerZ+behindZ*campingFootstepsPanBack+rightZ*campingFootstepsPanSide,
            ],audioContext);
          }
        }
      }else{
        if(cowVoiceAudioRef.current&&campingCowVoiceStopAt>0){
          cowVoiceAudioRef.current.pause();cowVoiceAudioRef.current.currentTime=0;
          campingCowVoiceStopAt=0;campingCowVoiceNextAt=0;
        }
        if(forestFootstepsAudioRef.current&&campingFootstepsPlaying){
          forestFootstepsAudioRef.current.pause();forestFootstepsAudioRef.current.currentTime=0;
          campingFootstepsPlaying=false;campingFootstepsStopAt=0;
        }
      }
      if(stageRef.current==="campingAfterMeteor"&&!campingPortalDimensionActive&&(!campingForestAwakeningSceneReady||!campingForestAwakeningControlsLocked)&&!campingAwakeningBinocularsEquipped&&flashlightHandMesh&&!(campingForestGreyCinematicStartedAt>0&&!campingForestGreyCinematicFinished)){
        postMotionBlurFlashlightHandModel=multiply(translation(flashlightHandOrigin[0],flashlightHandOrigin[1],flashlightHandOrigin[2]),multiply(flashlightBasis,rotationZ(flashlightHandSway*0.42)));
        // La mano y la linterna se dibujan después del postprocesamiento para conservar su nitidez.
        if(flashlightActive&&flashlightBeamMesh){
          postMotionBlurFlashlightBeamModel=multiply(translation(flashlightLensPosition[0],flashlightLensPosition[1],flashlightLensPosition[2]),multiply(flashlightBasis,rotationX(-Math.PI/2)));
          postMotionBlurFlashlightBeamOpacity=0.045*flashlightActivationBlend;
        }
      }
      const lightVisibility = smooth(4.8, 5.65, elapsed);
      if (stageRef.current !== "crashed" && lightVisibility > 0.01) {
        const showCockpit = stageRef.current !== "campingOnFoot" && stageRef.current !== "campingAssembly" && stageRef.current !== "campingResting" && stageRef.current !== "campingCinematic" && stageRef.current !== "campingAfterMeteor" &&
          (stageRef.current !== "campingExit" || now-campingExitStartedAt < 430);
        if(showCockpit){
          bindMesh(gl, program, cockpitMesh, viewProjection, view, carModel);
        const steeringModel = multiply(
          multiply(
            multiply(carModel, translation(0, 1.03, -0.88)),
            rotationZ(steeringAngle * 2.25),
          ),
          translation(0, -1.03, 0.88),
        );
        bindMesh(gl, program, steeringAssemblyMesh, viewProjection, view, steeringModel);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.depthMask(false);
        bindMesh(gl, program, windshieldMesh, viewProjection, view, carModel, 0.19);
        if(npcImpactAt>0&&windshieldCracksMesh){
          bindMesh(gl,program,windshieldCracksMesh,viewProjection,view,carModel,.88);
        }
        gl.depthMask(true);
        gl.disable(gl.BLEND);
        }
      }

      if (motionBlurSceneTargetActive && motionBlurPipeline && motionBlurInverseForFrame && motionBlurLagViewProjection) {
        drawMotionBlurComposite(
          gl,
          motionBlurPipeline,
          motionBlurInverseForFrame,
          motionBlurLagViewProjection,
          motionBlurFallbackVelocity,
          motionBlurIntensityRef.current,
          pixelWidth,
          pixelHeight,
        );
        gl.useProgram(program);
      }
      if (postMotionBlurFlashlightBeamModel && flashlightBeamMesh) {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
        gl.depthMask(false);
        bindMesh(gl,program,flashlightBeamMesh,viewProjection,view,postMotionBlurFlashlightBeamModel,postMotionBlurFlashlightBeamOpacity);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      }
      if (postMotionBlurFlashlightHandModel && flashlightHandMesh) {
        gl.disable(gl.DEPTH_TEST);
        bindMesh(gl,program,flashlightHandMesh,viewProjection,view,postMotionBlurFlashlightHandModel,1);
        gl.enable(gl.DEPTH_TEST);
      }
      if (motionBlurSceneTargetActive && motionBlurLagEye && motionBlurLagTarget && motionBlurLagUp) {
        const lagBlend = 1 - Math.exp(-dt * 11);
        motionBlurLagEye = [
          mix(motionBlurLagEye[0],eye[0],lagBlend),
          mix(motionBlurLagEye[1],eye[1],lagBlend),
          mix(motionBlurLagEye[2],eye[2],lagBlend),
        ];
        motionBlurLagTarget = [
          mix(motionBlurLagTarget[0],target[0],lagBlend),
          mix(motionBlurLagTarget[1],target[1],lagBlend),
          mix(motionBlurLagTarget[2],target[2],lagBlend),
        ];
        motionBlurLagUp = norm([
          mix(motionBlurLagUp[0],cameraUp[0],lagBlend),
          mix(motionBlurLagUp[1],cameraUp[1],lagBlend),
          mix(motionBlurLagUp[2],cameraUp[2],lagBlend),
        ]);
        motionBlurLagFov = mix(motionBlurLagFov,fov,lagBlend);
      }

      if (engineAudioRef.current) {
        const vehicleAudioStage = ["driving", "climbing", "signalEncounter", "signalAim", "escape"].includes(stageRef.current);
        engineAudioRef.current.setRoadWind(vehicleAudioStage ? driveSpeed / 5.4 : 0);
        if ((stageRef.current === "driving" || stageRef.current === "climbing" || stageRef.current === "escape" || stageRef.current === "campingArrival") &&
          (stageRef.current === "climbing" || stageRef.current === "escape" || stageRef.current === "campingArrival" || elapsed >= DURATION)) {
          const brakingInput = keys.has("s") || mobileDriveBrakeRef.current;
          const accelerating = (keys.has("w") || mobileDriveThrottleRef.current) && !brakingInput;
          const throttle = stageRef.current === "escape" ? 0.98 : stageRef.current === "campingArrival"
            ? 0.22 + (driveSpeed / 4.1) * 0.34
            : accelerating
              ? 0.24 + (driveSpeed / 5.4) * 0.76
              : brakingInput ? 0.1 : 0.14 + (driveSpeed / 5.4) * 0.24;
          const soundBoost = (stageRef.current === "driving" || stageRef.current === "climbing") ? nitroPulse : 0;
          const soundSpeed = driveSpeed * (1 + soundBoost);
          engineAudioRef.current.setThrottle(Math.min(1.22, throttle + soundBoost * 0.22));
          const roadNoiseSpeed = soundBoost > 0
            ? Math.min(2, soundSpeed / 5.4)
            : Math.min(1, driveSpeed / 5.4);
          engineAudioRef.current.setRoadSpeed(roadNoiseSpeed);
        } else {
          engineAudioRef.current.stop();
        }
      }

      if (titleRef.current) {
        titleRef.current.style.opacity = String(smooth(0.28, 0.9, elapsed) * (1 - smooth(4.1, 4.7, elapsed)));
      }
      if (locationRef.current) {
        const locationOpacity = smooth(DURATION + 0.02, DURATION + 0.42, elapsed) *
          (1 - smooth(DURATION + 4.6, DURATION + 5.2, elapsed));
        locationRef.current.style.opacity = String(locationOpacity);
      }
      const impactElapsed = npcImpactAt > 0 ? (now - npcImpactAt) / 1000 : -1;
      if(openingThoughtRef.current){
        const opacity=smooth(6.1,6.6,elapsed)*(1-smooth(10.4,11.0,elapsed));
        openingThoughtRef.current.style.opacity=String(opacity);
      }
      if(driverDialogueRef.current){
        const escapeAge=escapeStartedAt>0?now-escapeStartedAt:-1;
        let opacity=stageRef.current==="escape"&&escapeAge>=0
          ? smooth(70,240,escapeAge)*(1-smooth(1450,1820,escapeAge))
          : 0;
        if(impactElapsed>=0)opacity*=1-smooth(0,0.24,impactElapsed);
        driverDialogueRef.current.style.opacity=String(opacity);
      }
      if(campingArrivalThoughtRef.current){
        const arrivalAge=campingSceneStartedAt>0?now-campingSceneStartedAt:-1;
        const opacity=stageRef.current==="campingArrival"&&arrivalAge>=0
          ? smooth(360,850,arrivalAge)*(1-smooth(4700,5350,arrivalAge))
          : 0;
        campingArrivalThoughtRef.current.style.opacity=String(opacity);
      }
      if(campingAfterSmokeRef.current){
        const finishedAge=campingRestFinishedAt>0?now-campingRestFinishedAt:-1;
        const opacity=stageRef.current==="campingResting"&&finishedAge>=0
          ? smooth(120,500,finishedAge)*(1-smooth(3900,4550,finishedAge))
          : 0;
        campingAfterSmokeRef.current.style.opacity=String(opacity);
      }
      const cinematicAge=campingMeteorSequenceStartedAt>0?now-campingMeteorSequenceStartedAt:-1;
      if(campingMeteorDialogueRef.current){
        const opacity=stageRef.current==="campingCinematic"&&cinematicAge>=0?smooth(2350,2750,cinematicAge)*(1-smooth(4920,5550,cinematicAge)):0;
        campingMeteorDialogueRef.current.style.opacity=String(opacity);
      }
      if(campingAfterMeteorDialogueRef.current){
        const afterMeteorAge=campingAfterMeteorStartedAt>0?now-campingAfterMeteorStartedAt:-1;
        const opacity=stageRef.current==="campingAfterMeteor"&&afterMeteorAge>=0
          ? smooth(1500,1850,afterMeteorAge)*(1-smooth(4300,4900,afterMeteorAge))
          : 0;
        campingAfterMeteorDialogueRef.current.style.opacity=String(opacity);
      }
      if(campingMeteorFlashRef.current){
        const impactAge=cinematicAge-CAMPING_METEOR_IMPACT_OFFSET_MS;
        const opacity=stageRef.current==="campingCinematic"&&impactAge>=0?0.92*(1-smooth(80,720,impactAge))+0.18*(1-smooth(820,1900,impactAge)):0;
        campingMeteorFlashRef.current.style.opacity=String(clamp(opacity,0,0.96));
      }
      if(campingMeteorFadeRef.current){
        // La transición continúa en el mismo camping: no se coloca una capa negra al terminar.
        campingMeteorFadeRef.current.style.opacity="0";
      }
      // Mantener la cinemática hasta que terminen el seguimiento de cámara, la onda expansiva,
      // el destello, los fragmentos y el primer estallido de llamas (12 s desde el inicio).
      if(stageRef.current==="campingCinematic"&&cinematicAge>=12000&&!campingMeteorEndingRef.current){
        campingMeteorEndingRef.current=true; campingAfterMeteorStartedAt=now;
        // La cámara cinematográfica termina en la posición sentada; se usa como inicio del levantamiento.
        campingAfterMeteorCameraStartEye=[eye[0],eye[1],eye[2]];
        campingAfterMeteorCameraStartTarget=[target[0],target[1],target[2]];
        // El personaje se incorpora desde el mismo punto en el que estaba sentado.
        campingPlayerX=campingChairX; campingPlayerZ=campingChairZ;
        campingAlienYaw=Math.atan2(campingPlayerX-campingAlienX,campingPlayerZ-campingAlienZ);
        onFootYaw=Math.atan2(campingMeteorImpactLocalX-campingPlayerX,-(campingMeteorImpactLocalZ-campingPlayerZ));
        onFootPitch=-0.025; onFootMoving=false;onFootRunBlend=0;onFootCrouchBlend=0;onFootCameraLean=0;
        flashlightEnabledRef.current=false;flashlightObjectiveRevealedRef.current=false;
        setFlashlightEnabled(false);setFlashlightHintVisible(true);
        campingMeteorEndingRef.current=false;setStage("campingAfterMeteor");
      }
      if (driverReactionRef.current) {
        const reactionOpacity = impactElapsed >= 0
          ? smooth(0.08, 0.28, impactElapsed) * (1 - smooth(2.7, 3.25, impactElapsed))
          : 0;
        driverReactionRef.current.style.opacity = String(reactionOpacity);
      }
      if (timeJumpRef.current) {
        const timeJumpOpacity = impactElapsed >= 0
          ? smooth(10, 10.65, impactElapsed) * (1 - smooth(13.75, 14.45, impactElapsed))
          : 0;
        timeJumpRef.current.style.opacity = String(timeJumpOpacity);
      }
      if(campingFadeRef.current){
        const fadeIn=stageRef.current==="campingFade"?smooth(0,820,now-campingFadeStartedAt):0;
        const fadeOut=(stageRef.current==="campingArrival"||stageRef.current==="campingParked")
          ? 1-smooth(0,1150,now-campingSceneStartedAt)
          : 0;
        const assemblyAge=now-campingTentAssemblyStartedAt;
        const assemblyFade=stageRef.current==="campingAssembly"
          ? smooth(0,360,assemblyAge)*(1-smooth(1380,1980,assemblyAge))
          : 0;
        const ignitionAge=campingCampfireIgnitionStartedAt>0?now-campingCampfireIgnitionStartedAt:0;
        const ignitionFade=campingCampfireIgnitionStartedAt>0?(ignitionAge<650?smooth(0,650,ignitionAge):1-smooth(1650,2760,ignitionAge)):0;
        campingFadeRef.current.style.opacity=String(Math.max(fadeIn,fadeOut,assemblyFade,ignitionFade));
      }
      if (gameHudRef.current) {
        const vehicleHudOpacity = smooth(DURATION + 0.1, DURATION + 0.9, elapsed) *
          (stageRef.current === "driving" || stageRef.current === "climbing" || stageRef.current === "escape" ? 1 : 0);
        gameHudRef.current.style.opacity = String(vehicleHudOpacity);
        gameHudRef.current.style.visibility = vehicleHudOpacity > 0.001 ? "visible" : "hidden";
      }
      // La radio se revela al acabar la toma aérea inicial y solo durante las fases dentro del auto.
      if (radioPanelRef.current) {
        const radioCarStage = ["driving", "climbing", "signalEncounter", "signalAim", "escape"].includes(stageRef.current);
        const radioReveal = radioCarStage && elapsed >= DURATION + 0.1;
        const radioOpacity = radioReveal ? smooth(DURATION + 0.1, DURATION + 0.85, elapsed) : 0;
        radioPanelRef.current.style.opacity = String(radioOpacity);
        radioPanelRef.current.style.visibility = radioOpacity > 0.001 ? "visible" : "hidden";
        radioPanelRef.current.style.transform = radioOpacity > 0.001 ? "translate3d(0,0,0)" : "translate3d(12px,0,0)";
      }
      const nitroVisible = (stageRef.current === "driving" && elapsed >= DURATION) || stageRef.current === "climbing";
      const nitroCooling = now < nitroCooldownUntil;
      const nitroActive = nitroStartedAt > 0;
      const nitroLabel = nitroActive
        ? "NITRO ACTIVO"
        : nitroCooling
          ? `RECARGA ${Math.max(1, Math.ceil((nitroCooldownUntil - now) / 1000))}s`
          : "NITRO · R";
      if (nitroButtonRef.current) {
        nitroButtonRef.current.style.display = nitroVisible ? "inline-flex" : "none";
        nitroButtonRef.current.disabled = !nitroVisible || nitroCooling || nitroActive;
        nitroButtonRef.current.style.opacity = !nitroVisible || nitroCooling || nitroActive ? "0.58" : "1";
      }
      if (nitroMobileStatusRef.current) nitroMobileStatusRef.current.textContent = nitroLabel;
      if (progressRef.current) {
        const progress = stageRef.current === "escape"
          ? (npcImpactAt>0?(now-npcImpactAt)/15500:(now-escapeStartedAt)/18500)
          : stageRef.current === "climbing" ? climbElapsed/8.6 : driveElapsed/20;
        progressRef.current.style.width = String(clamp(progress, 0, 1) * 100) + "%";
      }
      if (radioBarsRef.current) {
        const bands = engineAudioRef.current?.getRadioBands() ?? [0,0,0,0,0];
        for (let index = 0; index < radioBarsRef.current.children.length; index++) {
          const bar = radioBarsRef.current.children[index] as HTMLElement;
          bar.style.transform = "scaleY(" + String(0.16 + (bands[index] ?? 0) * 0.84) + ")";
        }
      }
      // Solo se calibra la lectura visual: el vehículo conserva intactos driveSpeed y nitroMultiplier.
      // La cifra del tablero ahora marca exactamente la mitad de la escala numérica anterior.
      const speedStage = ["driving", "climbing", "escape"].includes(stageRef.current);
      const measuredWorldSpeed = speedStage
        ? driveSpeed * (stageRef.current === "driving" || stageRef.current === "climbing" ? nitroMultiplier : 1)
        : 0;
      const targetSpeedKmh = clamp(measuredWorldSpeed * 10, 0, 110);
      hudSmoothedSpeed = targetSpeedKmh < 0.5
        ? 0
        : mix(hudSmoothedSpeed, targetSpeedKmh, 1 - Math.exp(-dt * 9.5));
      const speedKmh = Math.round(hudSmoothedSpeed);
      if (vehicleSpeedValueRef.current) {
        vehicleSpeedValueRef.current.textContent = String(speedKmh).padStart(3, "0");
      }
      if (vehicleSpeedArcRef.current) {
        vehicleSpeedArcRef.current.style.strokeDashoffset = String(252 * (1 - clamp(hudSmoothedSpeed / 110, 0, 1)));
      }
      const nitroMeterText = !nitroVisible
        ? "STANDBY"
        : nitroActive
          ? "BOOST " + Math.max(0, (NITRO_DURATION_MS - (now - nitroStartedAt)) / 1000).toFixed(1) + "s"
          : nitroCooling
            ? "RECHARGE " + Math.max(0, (nitroCooldownUntil - now) / 1000).toFixed(1) + "s"
            : "READY";
      const nitroMeterProgress = !nitroVisible
        ? 0
        : nitroActive
          ? clamp((NITRO_DURATION_MS - (now - nitroStartedAt)) / NITRO_DURATION_MS, 0, 1)
          : nitroCooling
            ? clamp((now - nitroVisualFadeStartedAt) / NITRO_COOLDOWN_MS, 0, 1)
            : 1;
      if (nitroHudStatusRef.current) nitroHudStatusRef.current.textContent = nitroMeterText;
      if (nitroHudProgressRef.current) {
        nitroHudProgressRef.current.style.width = String(nitroMeterProgress * 100) + "%";
        nitroHudProgressRef.current.style.background = nitroActive
          ? "linear-gradient(90deg,#38bdf8,#a5f3fc)"
          : nitroCooling
            ? "linear-gradient(90deg,#6756c8,#a78bfa)"
            : "linear-gradient(90deg,#0891b2,#67e8f9)";
      }
      if (nitroGaugeRef.current) {
        nitroGaugeRef.current.style.borderColor = nitroActive
          ? "rgba(125,232,255,.78)"
          : nitroCooling
            ? "rgba(167,139,250,.38)"
            : "rgba(103,232,249,.28)";
        const burstAge = nitroBurstStartedAt > 0 ? now - nitroBurstStartedAt : Infinity;
        const burstGlow = burstAge >= 0 && burstAge < 760 ? 1 - smooth(310, 760, burstAge) : 0;
        nitroGaugeRef.current.style.boxShadow = burstGlow > 0
          ? "0 0 42px rgba(56,189,248," + String(0.78 * burstGlow) + "), 0 0 74px rgba(34,211,238," + String(0.34 * burstGlow) + "), inset 0 0 30px rgba(103,232,249," + String(0.23 * burstGlow) + "), 0 14px 44px rgba(0,0,0,.44)"
          : nitroActive
            ? "0 0 18px rgba(34,211,238,.14), inset 0 1px 0 rgba(255,255,255,.08), 0 14px 44px rgba(0,0,0,.44)"
            : "inset 0 1px 0 rgba(255,255,255,.08), 0 14px 44px rgba(0,0,0,.44)";
      }
      if (nitroLightningRef.current) {
        const burstAge = nitroBurstStartedAt > 0 ? now - nitroBurstStartedAt : Infinity;
        const dischargeLife = burstAge >= 0 && burstAge < 760 ? 1 - smooth(560, 760, burstAge) : 0;
        const electricFlicker = burstAge < 0 || burstAge >= 760
          ? 0
          : (burstAge < 90 ? 1 : 0.72 + 0.28 * Math.abs(Math.sin(burstAge * 0.052)));
        const flash = dischargeLife * electricFlicker;
        nitroLightningRef.current.style.opacity = String(flash);
        nitroLightningRef.current.style.transform =
          "translate3d(0," + String(-Math.min(8, Math.max(0, burstAge) * 0.014)) + "px,0) scale(" +
          String(1 + Math.max(0, 1 - burstAge / 260) * 0.035) + ")";
      }
      if(speedFxRef.current){
        const movingStage=elapsed>=DURATION&&
          ["driving","climbing","escape"].includes(stageRef.current);
        const speedIntensity=movingStage
          ? clamp((driveSpeed-3)/5.8,0,.68)*((keys.has("w")||mobileDriveThrottleRef.current)&&!(keys.has("s")||mobileDriveBrakeRef.current)?1:.78)
          : 0;
        speedFxRef.current.style.opacity=String(speedIntensity);
      }
      if(nitroEdgeFxRef.current){
        nitroEdgeFxRef.current.style.opacity=String(nitroVisualPulse*0.78);
      }
      // Impulso rojo separado del destello amarillo: energía sostenida, líneas rápidas y un flash inicial.
      if(nitroRedBoostFxRef.current){
        const redPulse=0.24+0.08*(0.5+0.5*Math.sin(now*0.012));
        const redBoostOpacity=clamp(nitroVisualPulse*redPulse,0,0.34);
        nitroRedBoostFxRef.current.style.opacity=String(redBoostOpacity);
        nitroRedBoostFxRef.current.style.transform=
          "scale("+String(1.018+nitroVisualPulse*0.018)+")";
      }
      if(nitroRedFlashRef.current){
        const redBurstAge=nitroBurstStartedAt>0?now-nitroBurstStartedAt:Infinity;
        const redFlash=redBurstAge>=0&&redBurstAge<760
          ? (1-smooth(140,760,redBurstAge))*(redBurstAge<85?1:0.82+0.18*Math.abs(Math.sin(redBurstAge*0.047)))
          : 0;
        nitroRedFlashRef.current.style.opacity=String(redFlash*0.46);
        nitroRedFlashRef.current.style.transform=
          "scale("+String(1+Math.max(0,1-redBurstAge/300)*0.025)+")";
      }

      // La señal del platillo conserva su efecto; el encuentro Grey añade una curva audiovisual propia.
      const magneticDistance=stageRef.current==="campingAfterMeteor"
        ? Math.hypot(campingPlayerX-campingAlienShipX,campingPlayerZ-campingAlienShipZ)
        : Infinity;
      const magneticStrength=stageRef.current==="campingAfterMeteor"?smooth(34,3,magneticDistance):0;
      const magneticWave=Math.max(0,Math.sin(now*0.0061+Math.sin(now*0.0017)*2.1));
      const magneticBurst=Math.pow(magneticWave,13);
      let greySignalStrength=0;
      if(stageRef.current==="campingAfterMeteor"&&!campingPortalDimensionActive&&campingForestGreyCinematicStartedAt>0&&
        !campingForestGreyCinematicFinished){
        const greyAge=now-campingForestGreyCinematicStartedAt;
        if(greyAge<CAMPING_GREY_EVENT_DURATION_MS){
          const turnShock=0.19*smooth(0,120,greyAge)*(1-smooth(520,1120,greyAge));
          const reveal=smooth(0,180,greyAge);
          const eyePulse=Math.exp(-Math.pow((greyAge-680)/160,2))*0.31;
          const hidePulse=Math.exp(-Math.pow((greyAge-1120)/190,2))*0.43;
          const visiblePresence=0.39*reveal*(1-smooth(620,1240,greyAge));
          const recovery=1-smooth(2050,2900,greyAge);
          greySignalStrength=clamp(Math.max(turnShock,visiblePresence+eyePulse,hidePulse)*recovery,0,0.94);
        }
      }
      const signalStrength=Math.max(magneticStrength,greySignalStrength);
      const interferenceFlicker=Math.pow(Math.max(0,Math.sin(now*0.037+Math.sin(now*0.009)*1.8)),11);
      if(magneticInterferenceRef.current){
        const magneticOpacity=magneticStrength*(0.038+magneticBurst*0.125);
        const greyOpacity=greySignalStrength*(0.075+interferenceFlicker*0.25);
        magneticInterferenceRef.current.style.opacity=String(clamp(Math.max(magneticOpacity,greyOpacity),0,0.52));
      }
      if(magneticInterferenceBandRef.current){
        const magneticBand=magneticStrength*magneticBurst*0.68;
        const greyBand=greySignalStrength*(0.12+interferenceFlicker*0.48);
        magneticInterferenceBandRef.current.style.opacity=String(clamp(Math.max(magneticBand,greyBand),0,0.78));
        magneticInterferenceBandRef.current.style.top=String((now*0.018+29)%100)+"%";
        magneticInterferenceBandRef.current.style.transform=
          "translate3d("+String(Math.sin(now*0.047)*signalStrength*2.4)+"px,0,0)";
      }
      if(greySignalVignetteRef.current){
        greySignalVignetteRef.current.style.opacity=String(greySignalStrength*0.86);
      }
      if(greySignalNoiseRef.current){
        greySignalNoiseRef.current.style.opacity=String(greySignalStrength*(0.12+interferenceFlicker*0.27));
        greySignalNoiseRef.current.style.backgroundPosition=
          String((now*0.031)%17)+"px "+String((now*0.023)%13)+"px";
        greySignalNoiseRef.current.style.transform=
          "translate3d("+String(Math.sin(now*0.061)*greySignalStrength*1.3)+"px,0,0)";
      }
      // Breves cortes horizontales y mínima separación cromática; se apagan al terminar.
      if(canvas){
        const magneticShift=magneticStrength>0.08&&magneticBurst>0.76
          ? Math.sign(Math.sin(now*0.038))*magneticStrength*1.15
          : 0;
        const greyShift=greySignalStrength>0.16
          ? Math.sign(Math.sin(now*0.043+1.1))*greySignalStrength*(0.7+interferenceFlicker*2.0)
          : 0;
        const verticalShift=greySignalStrength>0.5&&interferenceFlicker>0.78
          ? Math.sin(now*0.029)*greySignalStrength*0.7
          : 0;
        canvas.style.transform="translate3d("+String(magneticShift+greyShift)+"px,"+String(verticalShift)+"px,0)";
        canvas.style.filter=greySignalStrength>0.025
          ? "contrast("+String(1+greySignalStrength*0.24)+") saturate("+String(1-greySignalStrength*0.22)+") hue-rotate("+String(greySignalStrength*3.5)+"deg)"
          : "";
      }
      engineAudioRef.current?.setGreySignalInterference(greySignalStrength);

      const attackAge=surgeryJumpscareTurnStartedAt>0?now-surgeryJumpscareTurnStartedAt:-1,recoveryAge=surgeryJumpscareFinished?now-surgeryJumpscareRecoveryStartedAt:0;
      const visible=alienShotSequenceRef.current.active||(attackAge>=0&&(!surgeryJumpscareFinished||recoveryAge<SURGERY_TRANSITION_DELAY_MS+1180)),progress=attackAge>=0?clamp(attackAge/SURGERY_JUMPSCARE_DURATION_MS,0,1):0;
      const peak=(surgeryJumpscareAudioSliceRef.current?.peakOffset??.9)*1000,peakAge=surgeryJumpscareSoundStarted?(surgeryJumpscareAudioStartedAt-surgeryJumpscareTurnStartedAt)+peak:1100;
      const pulse=attackAge>=0?Math.exp(-Math.pow((attackAge-peakAge)/115,2)):0;
      if(surgeryJumpscareLayerRef.current){surgeryJumpscareLayerRef.current.style.visibility=visible?"visible":"hidden";surgeryJumpscareLayerRef.current.style.opacity=visible?"1":"0";}
      const crossShotAge=alienShotSequenceRef.current.shotAt>0?now-alienShotSequenceRef.current.shotAt:-1;
      const crossShotFlash=crossShotAge>=0&&crossShotAge<185?(1-smooth(48,185,crossShotAge))*.22:0;
      if(crossRifleFlashRef.current){crossRifleFlashRef.current.style.visibility=crossShotFlash>.002?"visible":"hidden";crossRifleFlashRef.current.style.opacity=String(crossShotFlash);}
      if(alienShotSequenceStartedAt>0){if(surgeryJumpscareVignetteRef.current)surgeryJumpscareVignetteRef.current.style.opacity="0";if(surgeryJumpscareFlashRef.current)surgeryJumpscareFlashRef.current.style.opacity="0";}
      if(alienShotDangerVignetteRef.current){
        const dangerAge=alienShotSequenceStartedAt>0?now-alienShotSequenceStartedAt:-1;
        const dangerBuild=dangerAge>=0?smooth(120,820,dangerAge):0;
        const dangerFade=dangerAge>=0?1-smooth(3860,4320,dangerAge):0;
        const dangerPulse=.045*Math.sin(now*.024)+.035*Math.sin(now*.039+1.1);
        alienShotDangerVignetteRef.current.style.opacity=String(clamp(dangerBuild*dangerFade*(.62+dangerPulse),0,.76));
      }
      if(surgeryJumpscareVignetteRef.current&&attackAge>=0&&alienShotSequenceStartedAt<=0){
        const dangerPulse=.035*Math.sin(now*.026)+.028*Math.sin(now*.041+1.2)+.018*Math.sin(now*.057+.6);
        const build=smooth(110,720,attackAge)*(.22+smooth(760,1780,attackAge)*.38+pulse*.10+dangerPulse);
        const recoveryFade=surgeryJumpscareFinished?1-smooth(120,Math.max(1180,SURGERY_TRANSITION_DELAY_MS+260),recoveryAge):1;
        surgeryJumpscareVignetteRef.current.style.opacity=String(clamp(build*recoveryFade,0,.74));
      }
      if(surgeryJumpscareFlashRef.current&&attackAge>=0){const grab=(1-smooth(710,900,attackAge))*.62;surgeryJumpscareFlashRef.current.style.opacity=String(Math.min(.76,grab+pulse*.60));}
      if(surgeryJumpscareInterferenceRef.current){
        const staticCanvas=surgeryJumpscareInterferenceRef.current;
        const interferenceActive=surgeryJumpscareFinished&&recoveryAge<SURGERY_INTERFERENCE_DURATION_MS;
        staticCanvas.style.visibility=interferenceActive?"visible":"hidden";
        staticCanvas.style.opacity=interferenceActive
          ?String(1-smooth(SURGERY_INTERFERENCE_DURATION_MS-170,SURGERY_INTERFERENCE_DURATION_MS,recoveryAge))
          :"0";
        if(interferenceActive&&now-(Number(staticCanvas.dataset["frameAt"])||0)>=38){
          const context=staticCanvas.getContext("2d");
          if(context){
            const width=staticCanvas.width,height=staticCanvas.height;
            const frame=context.createImageData(width,height),pixels=frame.data;
            for(let i=0;i<pixels.length;i+=4){
              const noise=Math.floor(Math.random()*256),chroma=Math.random();
              if(chroma<.018){pixels[i]=255;pixels[i+1]=Math.floor(noise*.24);pixels[i+2]=Math.floor(noise*.30);}
              else if(chroma<.034){pixels[i]=Math.floor(noise*.22);pixels[i+1]=Math.floor(noise*.74);pixels[i+2]=255;}
              else{pixels[i]=noise;pixels[i+1]=noise;pixels[i+2]=noise;}
              pixels[i+3]=255;
            }
            context.putImageData(frame,0,0);
            context.globalAlpha=.36;
            for(let y=1;y<height;y+=3){
              context.fillStyle="rgba(0,0,0,.9)";
              context.fillRect(0,y,width,1);
            }
            context.globalAlpha=.72;
            for(let band=0;band<10;band++){
              const y=Math.floor(Math.random()*height);
              const bandHeight=1+Math.floor(Math.random()*5);
              const tone=Math.random()>.52?"rgba(255,255,255,.82)":"rgba(0,0,0,.9)";
              context.fillStyle=tone;
              context.fillRect(0,y,width,bandHeight);
            }
            context.globalAlpha=1;
          }
          staticCanvas.dataset["frameAt"]=String(now);
        }
      }
      if(surgeryJumpscareCutRef.current){
        const blackout=surgeryJumpscareFinished?smooth(SURGERY_BLACKOUT_START_MS,SURGERY_BLACKOUT_START_MS+SURGERY_BLACKOUT_DURATION_MS,recoveryAge):0;
        surgeryJumpscareCutRef.current.style.opacity=String(blackout);
      }
      if(campingForestAwakeningStartedAt>0){
        const age=now-campingForestAwakeningStartedAt;
        const cinematicUiHidden=cabinAbductionCinematicStartedAt>0&&!cabinAbductionCinematicFinished;
        let fadeOpacity=(age<900?smooth(0,900,age):age<1320?1:age<2650?1-smooth(1320,2650,age):0)*(cinematicUiHidden?0:1);
        const blink=(start:number)=>{
          if(age<start||age>start+225)return 0;
          if(age<start+48)return smooth(start,start+48,age);
          if(age<start+92)return 1;
          return 1-smooth(start+92,start+225,age);
        };
        fadeOpacity=Math.max(fadeOpacity,blink(3220),blink(4080));
        if(campingAwakeningFadeRef.current){const fadeVisible=fadeOpacity>.005;campingAwakeningFadeRef.current.style.visibility=fadeVisible?"visible":"hidden";campingAwakeningFadeRef.current.style.opacity=String(clamp(fadeOpacity,0,1));campingAwakeningFadeRef.current.style.pointerEvents=fadeVisible?"auto":"none";}
        const dialogueOpacity=smooth(7900,8250,age)*(1-smooth(10050,10600,age))*(cinematicUiHidden?0:1);
        if(campingAwakeningDialogueRef.current){campingAwakeningDialogueRef.current.style.visibility=dialogueOpacity>.005?"visible":"hidden";campingAwakeningDialogueRef.current.style.opacity=String(dialogueOpacity);}
        const discoveryAge=campingAfterUfoDialogueStartedAt>0?now-campingAfterUfoDialogueStartedAt:-1;
        const discoveryDialogueOpacity=(discoveryAge>=0?smooth(180,520,discoveryAge)*(1-smooth(4100,4700,discoveryAge)):0)*(cinematicUiHidden?0:1);
        if(campingAwakeningDiscoveryDialogueRef.current){
          campingAwakeningDiscoveryDialogueRef.current.style.visibility=discoveryDialogueOpacity>.005?"visible":"hidden";
          campingAwakeningDiscoveryDialogueRef.current.style.opacity=String(discoveryDialogueOpacity);
        }
        const pickedAge=campingAwakeningBinocularsTakenAt>0?now-campingAwakeningBinocularsTakenAt:-1;
        // Esta continuación no debe aparecer al jugador: la progresión real sigue con la radio y la cabaña.
        const titleOpacity=0;
        if(campingAwakeningContinueRef.current){campingAwakeningContinueRef.current.style.visibility=titleOpacity>.005?"visible":"hidden";campingAwakeningContinueRef.current.style.opacity=String(titleOpacity);}
        const pickupHintOpacity=(pickedAge>=0?smooth(120,360,pickedAge)*(1-smooth(3900,4550,pickedAge))*(campingAwakeningBinocularsEquipped?0:1):0)*(cinematicUiHidden?0:1);
        if(campingBinocularsPickupHintRef.current){
          campingBinocularsPickupHintRef.current.style.visibility=pickupHintOpacity>.005?"visible":"hidden";
          campingBinocularsPickupHintRef.current.style.opacity=String(pickupHintOpacity);
        }
        const opticBlend=stageRef.current==="campingAfterMeteor"&&!cinematicUiHidden?campingAwakeningBinocularsEquipBlend:0;
        if(campingBinocularsOverlayRef.current){
          campingBinocularsOverlayRef.current.style.visibility=opticBlend>.008?"visible":"hidden";
          campingBinocularsOverlayRef.current.style.opacity=String(opticBlend);
        }
      }
      const mobileBinocularsAvailable = stageRef.current==="campingAfterMeteor" &&
        campingForestAwakeningSceneReady && campingAwakeningBinocularsTaken && alienShotSequenceStartedAt<=0 &&
        !campingForestAwakeningControlsLocked &&
        !(campingAwakeningUfoStartedAt>0&&!campingAwakeningUfoFinished) &&
        cabinPhotoInspectRef.current===null && !pausedRef.current;
      if(mobileBinocularToggleButtonRef.current){
        mobileBinocularToggleButtonRef.current.style.display=mobileBinocularsAvailable?"flex":"none";
        mobileBinocularToggleButtonRef.current.textContent=campingAwakeningBinocularsEquipped?"GUARDAR BINOCULARES":"USAR BINOCULARES";
      }
      if(mobileBinocularZoomControlsRef.current){
        mobileBinocularZoomControlsRef.current.style.display=mobileBinocularsAvailable&&campingAwakeningBinocularsEquipped?"flex":"none";
      }

      const cabinInsideForHint=Math.abs(campingPlayerX-CAMPING_CABIN_ANCHOR.x)<3.28&&
        Math.abs(campingPlayerZ-CAMPING_CABIN_ANCHOR.z)<3.28;
      const cabinDoorTargetZ=CAMPING_CABIN_FRONT_Z+(cabinInsideForHint?-0.72:0.82);
      const cabinDoorDistance=Math.hypot(campingPlayerX-CAMPING_CABIN_ANCHOR.x,campingPlayerZ-cabinDoorTargetZ);
      const basementPanelNearby=stageRef.current==="campingAfterMeteor"&&sniperRadioConversationFinishedAt>0&&
        !campingPortalDimensionActive&&!pausedRef.current&&cabinAbductionCinematicStartedAt<=0&&
        cabinPhotoInspectRef.current===null&&!activeCabinNote&&isNearCampingBasementPanel();
      const cabinDoorPromptVisible=(stageRef.current==="campingAfterMeteor"&&sniperRadioConversationFinishedAt>0&&
        !campingPortalDimensionActive&&!pausedRef.current&&cabinAbductionCinematicStartedAt<=0&&activeCabinResearchPhoto<0&&!activeCabinNote&&
        cabinPhotoInspectRef.current===null&&cabinDoorDistance<=2.45&&
        Math.abs(campingPlayerX-CAMPING_CABIN_ANCHOR.x)<=1.75)||basementPanelNearby;
      if(campingCabinDoorHintRef.current){
        campingCabinDoorHintRef.current.style.visibility=cabinDoorPromptVisible?"visible":"hidden";
        campingCabinDoorHintRef.current.style.opacity=cabinDoorPromptVisible?"1":"0";
      }
      if(campingCabinDoorHintTextRef.current){
        campingCabinDoorHintTextRef.current.textContent=basementPanelNearby
          ?(campingBasementUnlocked?"Presiona E para usar el panel de la compuerta.":"Presiona E para introducir el código 33.")
          :cabinInsideForHint
            ? campingCabinDoorOpen?"Presiona E para cerrar la puerta.":"Presiona E para abrir la puerta."
            : "Presiona E para entrar.";
      }
      const mobileCanInteract = stageRef.current==="campingAfterMeteor" && !pausedRef.current &&
        (!cabinAbductionCinematicFinished||basementPanelNearby) && cabinAbductionCinematicStartedAt<=0 &&
        cabinPhotoInspectRef.current===null && cabinNoteInspectRef.current===false &&
        (activeCabinNote || activeCabinResearchPhoto>=0 || cabinDoorPromptVisible ||
          activeCampingPrompt==="takeBinoculars" || activeCampingPrompt==="takeRadio");
      if(mobileInteractButtonRef.current){
        let mobileLabel="INTERACTUAR";
        if(activeCabinNote)mobileLabel="LEER NOTA";
        else if(activeCampingPrompt==="takeBinoculars")mobileLabel="RECOGER BINOCULARES";
        else if(activeCampingPrompt==="takeRadio")mobileLabel="RECOGER RADIO";
        else if(activeCabinResearchPhoto>=0)mobileLabel="VER FOTOGRAFÍA";
        else if(basementPanelNearby)mobileLabel="ABRIR PANEL DEL SÓTANO";
        else if(cabinDoorPromptVisible)mobileLabel=cabinInsideForHint
          ?(campingCabinDoorOpen?"CERRAR PUERTA":"ABRIR PUERTA"):"ENTRAR A LA CABAÑA";
        mobileInteractButtonRef.current.textContent=mobileLabel;
        mobileInteractButtonRef.current.style.display=mobileCanInteract?"flex":"none";
      }
      const radioPromptVisible=sniperRadioIncomingPromptStartedAt>0&&sniperRadioConversationStartedAt<=0&&sniperRadioConversationFinishedAt<=0;
      if(sniperRadioIncomingPromptRef.current){
        sniperRadioIncomingPromptRef.current.style.visibility=radioPromptVisible?"visible":"hidden";
        sniperRadioIncomingPromptRef.current.style.opacity=radioPromptVisible?String(.88+.12*Math.sin(now*.006)):"0";
      }
      if(mobileRadioActionButtonRef.current){
        mobileRadioActionButtonRef.current.style.display=radioPromptVisible&&!pausedRef.current?"flex":"none";
      }
      if(sniperRadioConversationStartedAt>0&&sniperRadioConversationFinishedAt<=0){
        const conversationAge=now-sniperRadioConversationStartedAt;
        const nextLineIndex=sniperRadioDialogueLines.findIndex(line=>conversationAge>=line.start&&conversationAge<line.end);
        if(nextLineIndex!==sniperRadioDialogueLineIndex){
          sniperRadioDialogueLineIndex=nextLineIndex;
          if(nextLineIndex>=0){
            const line=sniperRadioDialogueLines[nextLineIndex]!;
            if(sniperRadioSpeakerRef.current){
              sniperRadioSpeakerRef.current.textContent=line.speaker;
              sniperRadioSpeakerRef.current.style.color=line.kind==="sniper"?"#f5f7f8":"#8bdcff";
            }
            if(sniperRadioDialogueTextRef.current){
              sniperRadioDialogueTextRef.current.textContent=line.text;
              sniperRadioDialogueTextRef.current.style.color=line.kind==="sniper"?"#ffffff":"#a5e6ff";
            }
            if(nextLineIndex>0)playWalkieStatic(.14,.055);
            speakSniperRadioLine(nextLineIndex);
          }
          if(sniperRadioDialogueRef.current){
            const lineVisible=nextLineIndex>=0;
            sniperRadioDialogueRef.current.style.visibility=lineVisible?"visible":"hidden";
            sniperRadioDialogueRef.current.style.opacity=lineVisible?"1":"0";
          }
        }
        if(conversationAge>=19000){
          sniperRadioConversationFinishedAt=now;sniperRadioDialogueLineIndex=-1;
          if(alienShotSequenceStartedAt>0){
            alienShotStandUpStartedAt=now;
            alienShotStandUpFromYaw=Math.atan2(target[0]-eye[0],-(target[2]-eye[2]));
            alienShotStandUpFromPitch=Math.atan2(target[1]-eye[1],Math.max(.001,Math.hypot(target[0]-eye[0],target[2]-eye[2])));
          }
          campingAwakeningBinocularsEquipped=false;campingAwakeningBinocularsZoomTarget=2;campingAwakeningSkyObservationMs=0;
          if(sniperRadioDialogueRef.current){sniperRadioDialogueRef.current.style.visibility="hidden";sniperRadioDialogueRef.current.style.opacity="0";}
          if(typeof window!=="undefined"&&"speechSynthesis" in window)window.speechSynthesis.cancel();
          playWalkieDisconnect();keys.clear();
          revealCampingObjective("findCabin");
        }
      }

      frame = window.requestAnimationFrame(animate);
    };

    frame = window.requestAnimationFrame(animate);
    return () => {
      active = false;
      if(typeof window!=="undefined"&&"speechSynthesis" in window)window.speechSynthesis.cancel();
      if (objectiveTransitionTimeoutRef.current !== null) {
        window.clearTimeout(objectiveTransitionTimeoutRef.current);
        objectiveTransitionTimeoutRef.current = null;
      }
      keys.clear();
      if(campingBinocularZoomOscillator){try{campingBinocularZoomOscillator.stop();}catch{}campingBinocularZoomOscillator=null;}
      try{surgeryJumpscareAudioSourceRef.current?.stop();}catch{}surgeryJumpscareAudioSourceRef.current=null;
      stopAlienShotHorrorAmbience(0);
      try{surgeryJumpscareInterferenceAudioRef.current?.stop();}catch{}surgeryJumpscareInterferenceAudioRef.current=null;
      surgeryJumpscareAudioBufferRef.current=null;surgeryJumpscareAudioSliceRef.current=null;surgeryJumpscareAudioLoadingRef.current=false;
      for(const media of [cowVoiceAudioRef.current,forestFootstepsAudioRef.current,forestGreyAppearanceAudioRef.current,surgeryAlienVoiceAudioRef.current]){
        if(media){media.pause();media.removeAttribute("src");media.load();}
      }
      for(const graph of [cowVoiceGraphRef.current,forestFootstepsGraphRef.current,surgeryAlienVoiceGraphRef.current]){
        try{graph?.source?.disconnect();graph?.gain?.disconnect();}catch{}
      }
      try{cowVoicePannerRef.current?.disconnect();forestFootstepsPannerRef.current?.disconnect();surgeryAlienVoicePannerRef.current?.disconnect();}catch{}
      cowVoiceAudioRef.current=null;forestFootstepsAudioRef.current=null;forestGreyAppearanceAudioRef.current=null;surgeryAlienVoiceAudioRef.current=null;
      cowVoicePannerRef.current=null;forestFootstepsPannerRef.current=null;surgeryAlienVoicePannerRef.current=null;
      cowVoiceGraphRef.current=null;forestFootstepsGraphRef.current=null;surgeryAlienVoiceGraphRef.current=null;
      engineAudioRef.current?.setGreySignalInterference(0);
      engineAudioRef.current?.setCampingAmbienceDucked(false);
      alienDimensionAmbienceStop?.();alienDimensionAmbienceStop=null;
      engineAudioRef.current?.destroy();
      engineAudioRef.current = null;
      pausedRef.current = false;
      pauseResumeActionRef.current = null;
      nitroActivateRef.current = null;
      exitVehicleActionRef.current = null;
      openTrunkActionRef.current = null;
      takeTentActionRef.current = null;
      assembleTentActionRef.current = null;
      takeToolboxActionRef.current = null;
      placeToolboxActionRef.current = null;
      collectWoodActionRef.current = null;
      lightCampfireActionRef.current = null;
      openToolboxActionRef.current = null;
      takeFlashlightActionRef.current = null;
      takeBinocularsActionRef.current = null;
      takeRadioActionRef.current = null;
      takeMetalCaseActionRef.current = null;
      sitRestActionRef.current = null;
      openRestCaseActionRef.current = null;
      smokeActionRef.current = null;
      standUpActionRef.current = null;
      skipPrologueActionRef.current = null;
      mobileInteractActionRef.current = null;
      mobileRadioActionRef.current = null;
      mobileBinocularToggleActionRef.current = null;
      mobileBinocularZoomActionRef.current = null;
      mobilePhotoCloseActionRef.current = null;
      cabinNoteCloseActionRef.current = null;
      basementDigitActionRef.current=null;basementClearActionRef.current=null;basementConfirmActionRef.current=null;
      basementToggleDoorActionRef.current=null;basementPanelCloseActionRef.current=null;
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("pagehide", onBlur);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("resize",measureCanvasSize);
      document.removeEventListener("fullscreenchange",measureCanvasSize);
      document.removeEventListener("webkitfullscreenchange",measureCanvasSize);
      canvasResizeObserver?.disconnect();
      canvas.removeEventListener("webglcontextlost",onWebGLContextLost,false);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerUp);
      window.removeEventListener("wheel",onWheel);
      document.removeEventListener("pointerlockchange", onPointerLockChange);
      document.removeEventListener("pointerlockerror", onPointerLockError);
      if (document.pointerLockElement === canvas) document.exitPointerLock();
      cabinAbductionHumStop?.();cabinAbductionHumStop=null;
      window.cancelAnimationFrame(frame);
      if(campingBinocularsOverlayRef.current){campingBinocularsOverlayRef.current.style.opacity="0";campingBinocularsOverlayRef.current.style.visibility="hidden";}
      if(campingBinocularsPickupHintRef.current){campingBinocularsPickupHintRef.current.style.opacity="0";campingBinocularsPickupHintRef.current.style.visibility="hidden";}
      if (worldMesh) gl.deleteBuffer(worldMesh.buffer);
      if (campingApproachMesh) gl.deleteBuffer(campingApproachMesh.buffer);
      if (campingCabinTrailMesh) gl.deleteBuffer(campingCabinTrailMesh.buffer);
      if (campingCabinMesh) gl.deleteBuffer(campingCabinMesh.buffer);
      if (campingCabinDoorMesh) gl.deleteBuffer(campingCabinDoorMesh.buffer);
      if(campingBasementEntranceMesh)gl.deleteBuffer(campingBasementEntranceMesh.buffer);
      if(campingBasementKeypadMesh)gl.deleteBuffer(campingBasementKeypadMesh.buffer);
      if(campingBasementDoorLeftMesh)gl.deleteBuffer(campingBasementDoorLeftMesh.buffer);
      if(campingBasementDoorRightMesh)gl.deleteBuffer(campingBasementDoorRightMesh.buffer);
      if(campingBasementInteriorMesh)gl.deleteBuffer(campingBasementInteriorMesh.buffer);
      if (campingTreeCanopyMesh) gl.deleteBuffer(campingTreeCanopyMesh.buffer);
      if (campingWildflowersMesh) gl.deleteBuffer(campingWildflowersMesh.buffer);
      if (campingTreeShadowMesh) gl.deleteBuffer(campingTreeShadowMesh.buffer);
      if (campingRiverGlintsMesh) gl.deleteBuffer(campingRiverGlintsMesh.buffer);
      if (campingRiverWavesMesh) gl.deleteBuffer(campingRiverWavesMesh.buffer);
      if (campingBirdBodyMesh) gl.deleteBuffer(campingBirdBodyMesh.buffer);
      if (campingBirdBranchMesh) gl.deleteBuffer(campingBirdBranchMesh.buffer);
      if (campingBirdLeftWingMesh) gl.deleteBuffer(campingBirdLeftWingMesh.buffer);
      if (campingBirdRightWingMesh) gl.deleteBuffer(campingBirdRightWingMesh.buffer);
      if (campingBirdLegMesh) gl.deleteBuffer(campingBirdLegMesh.buffer);
      if (campingFishMesh) gl.deleteBuffer(campingFishMesh.buffer);
      if (campingFishRippleMesh) gl.deleteBuffer(campingFishRippleMesh.buffer);
      if (campingFishSplashMesh) gl.deleteBuffer(campingFishSplashMesh.buffer);
      if (campingSkyMesh) gl.deleteBuffer(campingSkyMesh.buffer);
      if (campingStarsMesh) gl.deleteBuffer(campingStarsMesh.buffer);
      if (campingCloudsMesh) gl.deleteBuffer(campingCloudsMesh.buffer);
      if (campingNebulaMesh) gl.deleteBuffer(campingNebulaMesh.buffer);
      if (campingMilkyWayDomeMesh) gl.deleteBuffer(campingMilkyWayDomeMesh.buffer);
      if (campingSaturnMesh) gl.deleteBuffer(campingSaturnMesh.buffer);
      if (campingSaturnOrbitsMesh) gl.deleteBuffer(campingSaturnOrbitsMesh.buffer);
      for(const moonMesh of campingSaturnMoonMeshes)gl.deleteBuffer(moonMesh.buffer);
      campingSaturnMoonMeshes=[];
      if (campingSunMesh) gl.deleteBuffer(campingSunMesh.buffer);
      if (campingSunGlowMesh) gl.deleteBuffer(campingSunGlowMesh.buffer);
      if (campingMoonMesh) gl.deleteBuffer(campingMoonMesh.buffer);
      if (campingMoonGlowMesh) gl.deleteBuffer(campingMoonGlowMesh.buffer);
      if (campingTrunkWellMesh) gl.deleteBuffer(campingTrunkWellMesh.buffer);
      if (campingTrunkLidMesh) gl.deleteBuffer(campingTrunkLidMesh.buffer);
      if (campingFoldedTentMesh) gl.deleteBuffer(campingFoldedTentMesh.buffer);
      if (campingToolboxMesh) gl.deleteBuffer(campingToolboxMesh.buffer);
      if (campingToolboxOpenMesh) gl.deleteBuffer(campingToolboxOpenMesh.buffer);
      if (campingFlashlightMesh) gl.deleteBuffer(campingFlashlightMesh.buffer);
       if (flashlightHandMesh) gl.deleteBuffer(flashlightHandMesh.buffer);
       if (flashlightBeamMesh) gl.deleteBuffer(flashlightBeamMesh.buffer);
      if (campingMetalCaseMesh) gl.deleteBuffer(campingMetalCaseMesh.buffer);
      if (campingMetalCaseLidMesh) gl.deleteBuffer(campingMetalCaseLidMesh.buffer);
      if (campingChairMesh) gl.deleteBuffer(campingChairMesh.buffer);
      if (campingRestHandsMesh) gl.deleteBuffer(campingRestHandsMesh.buffer);
      if (campingRestCaseContentsMesh) gl.deleteBuffer(campingRestCaseContentsMesh.buffer);
      if (campingRestPinchHandMesh) gl.deleteBuffer(campingRestPinchHandMesh.buffer);
      if (campingRestHerbMesh) gl.deleteBuffer(campingRestHerbMesh.buffer);
      if (campingRestBongMesh) gl.deleteBuffer(campingRestBongMesh.buffer);
      if (campingRestBongContentsMesh) gl.deleteBuffer(campingRestBongContentsMesh.buffer);
      if (campingRestBongHighlightsMesh) gl.deleteBuffer(campingRestBongHighlightsMesh.buffer);
      if (campingRestBongEmberMesh) gl.deleteBuffer(campingRestBongEmberMesh.buffer);
      if (campingRestLighterMesh) gl.deleteBuffer(campingRestLighterMesh.buffer);
      if (campingWoodPileMesh) gl.deleteBuffer(campingWoodPileMesh.buffer);
      if (campingFirewoodMesh) gl.deleteBuffer(campingFirewoodMesh.buffer);
      if (campingFireFlameMesh) gl.deleteBuffer(campingFireFlameMesh.buffer);
      if (campingFireEmberMesh) gl.deleteBuffer(campingFireEmberMesh.buffer);
      if (campingFireSmokeMesh) gl.deleteBuffer(campingFireSmokeMesh.buffer);
      if (campingMeteoriteMesh) gl.deleteBuffer(campingMeteoriteMesh.buffer);
      if (campingMeteorTrailMesh) gl.deleteBuffer(campingMeteorTrailMesh.buffer);
      if (campingMeteorSmokeMesh) gl.deleteBuffer(campingMeteorSmokeMesh.buffer);
      if (campingMeteorScorchedTreesMesh) gl.deleteBuffer(campingMeteorScorchedTreesMesh.buffer);
      if (campingMeteorAshGroundMesh) gl.deleteBuffer(campingMeteorAshGroundMesh.buffer);
      if (campingAlienShipMesh) gl.deleteBuffer(campingAlienShipMesh.buffer);
      if (campingCowMesh) gl.deleteBuffer(campingCowMesh.buffer);
      if (campingCowWormMesh) gl.deleteBuffer(campingCowWormMesh.buffer);
      if (campingAlienShipGlowMesh) gl.deleteBuffer(campingAlienShipGlowMesh.buffer);
      if (campingAlienShipSparksMesh) gl.deleteBuffer(campingAlienShipSparksMesh.buffer);
      if (campingAlienShipDebrisMesh) gl.deleteBuffer(campingAlienShipDebrisMesh.buffer);
      if (campingAlienVaporMesh) gl.deleteBuffer(campingAlienVaporMesh.buffer);
      if(campingAbductionUfoMesh)gl.deleteBuffer(campingAbductionUfoMesh.buffer);
      if(campingAbductionBeamMesh)gl.deleteBuffer(campingAbductionBeamMesh.buffer);
      if(campingAbductionGroundRingMesh)gl.deleteBuffer(campingAbductionGroundRingMesh.buffer);
      if(campingAbductionSpeedTrailMesh)gl.deleteBuffer(campingAbductionSpeedTrailMesh.buffer);
      if(campingPortalRingMesh)gl.deleteBuffer(campingPortalRingMesh.buffer);
      if(campingPortalApertureMesh)gl.deleteBuffer(campingPortalApertureMesh.buffer);
      if(campingForestDeadExplorerMesh)gl.deleteBuffer(campingForestDeadExplorerMesh.buffer);
      if(campingForestBinocularsMesh)gl.deleteBuffer(campingForestBinocularsMesh.buffer);
      if(campingForestRadioMesh)gl.deleteBuffer(campingForestRadioMesh.buffer);
      if(campingFirstPersonBinocularsMesh)gl.deleteBuffer(campingFirstPersonBinocularsMesh.buffer);
      if(campingTriangularUfoMesh)gl.deleteBuffer(campingTriangularUfoMesh.buffer);
      if(campingTriangularUfoLightsMesh)gl.deleteBuffer(campingTriangularUfoLightsMesh.buffer);
      if(campingPortalGlowMesh)gl.deleteBuffer(campingPortalGlowMesh.buffer);
      if(alienDimensionFloorMesh)gl.deleteBuffer(alienDimensionFloorMesh.buffer);
      if(alienSurgeryTableMesh)gl.deleteBuffer(alienSurgeryTableMesh.buffer);
      if(alienSurgeryPatientMesh)gl.deleteBuffer(alienSurgeryPatientMesh.buffer);
      if(alienSurgeryGreyMesh)gl.deleteBuffer(alienSurgeryGreyMesh.buffer);
      if(alienSurgeryArmsMesh)gl.deleteBuffer(alienSurgeryArmsMesh.buffer);
      if(alienSurgeryToolMesh)gl.deleteBuffer(alienSurgeryToolMesh.buffer);
      if(alienSurgeryFieldMesh)gl.deleteBuffer(alienSurgeryFieldMesh.buffer);
        if(surgeryJumpscareRig)for(const mesh of Object.values(surgeryJumpscareRig))gl.deleteBuffer(mesh.buffer);
      if (campingGreyAlienMesh) gl.deleteBuffer(campingGreyAlienMesh.buffer);
      if (campingAshFlakeMesh) gl.deleteBuffer(campingAshFlakeMesh.buffer);
      if (campingMeteorShockwaveMesh) gl.deleteBuffer(campingMeteorShockwaveMesh.buffer);
      if (campingPlacedTentMesh) gl.deleteBuffer(campingPlacedTentMesh.buffer);
      if (destinationSignMesh) gl.deleteBuffer(destinationSignMesh.buffer);
      if (skyMesh) gl.deleteBuffer(skyMesh.buffer);
      if (carMesh) gl.deleteBuffer(carMesh.buffer);
      if (cockpitMesh) gl.deleteBuffer(cockpitMesh.buffer);
      if (steeringAssemblyMesh) gl.deleteBuffer(steeringAssemblyMesh.buffer);
      if (windshieldMesh) gl.deleteBuffer(windshieldMesh.buffer);
      if (windshieldCracksMesh) gl.deleteBuffer(windshieldCracksMesh.buffer);
      for(const leafMesh of windLeafMeshes) gl.deleteBuffer(leafMesh.buffer);
      if (crashExplosionMesh) gl.deleteBuffer(crashExplosionMesh.buffer);
      if(armedThreatBodyMesh)gl.deleteBuffer(armedThreatBodyMesh.buffer);
      if(armedThreatArmsMesh)gl.deleteBuffer(armedThreatArmsMesh.buffer);
      if(threatAngryBrowsMesh)gl.deleteBuffer(threatAngryBrowsMesh.buffer);
      if(signalRedMesh)gl.deleteBuffer(signalRedMesh.buffer);
      if(bloodMesh)gl.deleteBuffer(bloodMesh.buffer);
      for(const player of footballActors) gl.deleteBuffer(player.mesh.buffer);
      if(footballBallMesh) gl.deleteBuffer(footballBallMesh.buffer);
      for(const actor of pathActors) gl.deleteBuffer(actor.mesh.buffer);
      for(const car of trafficActors) gl.deleteBuffer(car.mesh.buffer);
      destroyMotionBlurPipeline(gl,motionBlurPipeline);
      motionBlurPipeline=null;
      if (program) gl.deleteProgram(program);
    };
  }, []);

  if (fallback) return <CanvasFallback />;

  return (
    <div ref={gameRootRef} data-touch-controls={supportsTouchControls ? "true" : "false"} className="route40-game-root fixed inset-0 z-[2000] h-[100dvh] w-screen select-none overscroll-none overflow-hidden bg-[#17212a] text-white">
      {graphicsContextLost && (
        <div className="absolute inset-0 z-[300] flex items-center justify-center bg-[#03070d]/95 px-6 text-center" role="alert">
          <div className="max-w-md border border-amber-100/35 bg-[#0a111a] p-6 shadow-[0_20px_80px_rgba(0,0,0,.75)]">
            <h2 className="font-serif text-2xl tracking-[.12em] text-amber-50">SE INTERRUMPIÓ EL RENDERIZADO 3D</h2>
            <p className="mt-4 text-sm leading-relaxed text-slate-200/80">El navegador perdió el contexto gráfico del dispositivo. Para reconstruir todos los recursos 3D, recargá el juego.</p>
            <button type="button" onClick={() => window.location.reload()} className="mt-6 min-h-11 w-full border border-amber-100/45 bg-[#9d6945]/75 px-5 py-3 font-mono text-xs font-bold tracking-[.18em] text-amber-50">RECARGAR JUEGO</button>
          </div>
        </div>
      )}
      {menuVisible && (
        <div className="absolute inset-0 z-[100] overflow-hidden bg-[#05080d]" role="dialog" aria-modal="true" aria-label="Menú principal de PATAGONIA UNKNOWN">
          <img
            src="/imagens/fondo%20menu.png"
            alt="Fondo del menú principal de PATAGONIA UNKNOWN"
            draggable={false}
            className="absolute inset-0 h-full w-full select-none object-cover"
            style={{ objectPosition: "50% 50%" }}
          />
          <div className="pointer-events-none absolute inset-x-0 top-[5.5%] z-20 flex flex-col items-center px-3 text-center">
            <h1
              className="w-full font-black uppercase leading-[0.92] text-[#df323a]"
              style={{
                fontFamily: "Impact, 'Arial Black', sans-serif",
                fontSize: "clamp(2rem, 5.25vw, 5.35rem)",
                letterSpacing: "0.065em",
                textShadow: "0 3px 8px rgba(0,0,0,.95), 0 0 22px rgba(203,22,36,.48)",
              }}
            >
              PATAGONIA <span className="block sm:inline">UNKNOWN</span>
            </h1>
            <div className="mt-3 flex items-center gap-4 font-mono text-[11px] font-black tracking-[.55em] text-red-300 drop-shadow-[0_2px_10px_rgba(0,0,0,.9)] sm:text-sm">
              <span className="h-px w-9 bg-red-500/75 shadow-[0_0_10px_rgba(239,68,68,.7)]" />
              DEMO
              <span className="h-px w-9 bg-red-500/75 shadow-[0_0_10px_rgba(239,68,68,.7)]" />
            </div>
          </div>
          <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(4,8,14,.78)_0%,rgba(4,8,14,.52)_30%,rgba(4,8,14,.16)_70%,rgba(4,8,14,.05)_100%),linear-gradient(0deg,rgba(3,7,12,.44),transparent_48%)]" />
          <div className="relative flex h-full w-full items-center px-4 py-5 sm:px-12 sm:py-8 md:px-20">
            <div className="flex max-h-full w-full max-w-[360px] min-h-0 flex-col gap-3 overflow-y-auto overscroll-contain pr-1">
              <div
                role="note"
                className="relative flex items-center gap-3 overflow-hidden border border-amber-300/45 bg-[linear-gradient(110deg,rgba(57,36,19,.92),rgba(15,18,25,.9))] px-4 py-3 shadow-[0_8px_30px_rgba(0,0,0,.38),0_0_24px_rgba(255,173,74,.10)] backdrop-blur-md"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center border border-amber-200/35 bg-amber-300/10 text-xl" aria-hidden="true">⚠️</span>
                <p className="font-sans text-[11px] font-medium leading-relaxed tracking-[.015em] text-amber-50 sm:text-xs">
                  Este juego es una demo en desarrollo. Además contiene <strong className="font-bold text-amber-200">Jumpscares</strong>
                </p>
              </div>
              <div className="w-full max-w-[340px] border-l border-amber-100/35 bg-[#080f18]/55 px-6 py-7 shadow-[0_18px_60px_rgba(0,0,0,.36)] backdrop-blur-[3px] sm:px-8">
              <p className="mb-2 font-mono text-[10px] tracking-[.38em] text-amber-100/75">DEMO · PATAGONIA ARGENTINA</p>
              {menuPanel === "main" ? (
                <>
                  <h2 className="mb-7 font-serif text-xl tracking-[.2em] text-[#f2e5d1] drop-shadow-[0_2px_12px_rgba(0,0,0,.8)]">MENÚ PRINCIPAL</h2>
                  <div className="flex flex-col gap-2.5">
                    <button type="button" onClick={() => {
                      gameStartedRef.current = true;
                      setNitroHintDismissed(false);
                      setRadioHintDismissed(false);
                      startCarRadio(0);
                      setMenuVisible(false);
                    }} className="w-full border border-amber-100/55 bg-[#9d6945]/75 px-5 py-4 text-left font-mono text-xs font-bold tracking-[.3em] text-[#fff3df] shadow-[0_6px_24px_rgba(0,0,0,.25)] transition hover:border-amber-100 hover:bg-[#b17b51]/90">
                      JUGAR
                    </button>
                    <button type="button" onClick={() => setMenuPanel("controls")} className="w-full border border-white/20 bg-[#101820]/55 px-5 py-3.5 text-left font-mono text-xs tracking-[.26em] text-white/90 transition hover:border-amber-100/60 hover:bg-[#1b2832]/85">
                      CONTROLES
                    </button>
                    <button type="button" onClick={() => setMenuPanel("options")} className="w-full border border-white/20 bg-[#101820]/55 px-5 py-3.5 text-left font-mono text-xs tracking-[.26em] text-white/90 transition hover:border-amber-100/60 hover:bg-[#1b2832]/85">
                      OPCIONES
                    </button>
                    <button type="button" onClick={toggleGameFullscreen} className="w-full border border-amber-100/40 bg-[#101820]/65 px-5 py-3.5 text-left font-mono text-xs tracking-[.22em] text-amber-50 transition hover:border-amber-100/75 hover:bg-[#1b2832]/90" aria-pressed={isFullscreen || isStandaloneApp}>
                      {isStandaloneApp ? "MODO APP ACTIVADO" : isFullscreen ? "SALIR DE PANTALLA COMPLETA" : "PANTALLA COMPLETA"}
                    </button>
                    {fullscreenNotice && (
                      <p role="status" className="border-l border-amber-100/35 pl-3 pt-1 font-sans text-[11px] leading-relaxed tracking-normal text-amber-50/80">
                        {fullscreenNotice}
                      </p>
                    )}
                  </div>
                </>
              ) : menuPanel === "controls" ? (
                <>
                  <h2 className="mb-6 font-serif text-xl tracking-[.18em] text-[#f2e5d1]">CONTROLES</h2>
                  <div className="space-y-3 font-mono text-[11px] leading-relaxed tracking-[.08em] text-white/85">
                    <p><strong className="text-amber-100">W</strong> · Acelerar / avanzar</p>
                    <p><strong className="text-amber-100">S</strong> · Frenar</p>
                    <p><strong className="text-amber-100">A / D</strong> · Girar a los lados</p>
                    <p><strong className="text-amber-100">R</strong> · Activar nitro / correr en el camping</p>
                    <p><strong className="text-amber-100">CTRL</strong> · Agacharse durante la exploración</p>
                    <p><strong className="text-amber-100">RATÓN</strong> · Mirar alrededor</p>
                    <p><strong className="text-amber-100">CLIC</strong> · Capturar / liberar cámara</p>
                    <p><strong className="text-amber-100">E</strong> · Interactuar en el camping</p>
                    <p><strong className="text-amber-100">F</strong> · Encender / apagar la linterna</p>
                  </div>
                  <button type="button" onClick={() => setMenuPanel("main")} className="mt-7 w-full border border-amber-100/40 bg-[#101820]/75 px-5 py-3 font-mono text-xs tracking-[.26em] text-amber-50 transition hover:bg-[#1b2832]">
                    VOLVER
                  </button>
                </>
              ) : (
                <>
                  <h2 className="mb-2 font-serif text-xl tracking-[.18em] text-[#f2e5d1]">OPCIONES</h2>
                  <div className="mb-6 flex items-center justify-between font-mono text-[11px] tracking-[.12em] text-white/80">
                    <label htmlFor="route40-game-volume">SONIDO DEL JUEGO</label>
                    <span>{Math.round(gameVolume * 100)}%</span>
                  </div>
                  <input
                    id="route40-game-volume"
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={gameVolume}
                    onChange={(event) => {
                      const value = Number(event.currentTarget.value);
                      gameVolumeRef.current = value;
                      setGameVolume(value);
                      engineAudioRef.current?.setVolume(value);
                    }}
                    className="w-full accent-amber-200"
                    aria-label="Volumen del juego"
                  />
                  <button type="button" onClick={() => setMenuPanel("main")} className="mt-7 w-full border border-amber-100/40 bg-[#101820]/75 px-5 py-3 font-mono text-xs tracking-[.26em] text-amber-50 transition hover:bg-[#1b2832]">
                    VOLVER
                  </button>
                  {!supportsTouchControls && motionBlurAvailable && (
                    <div className="mt-7 border-t border-white/15 pt-5">
                      <div className="mb-3 flex items-center justify-between gap-3">
                        <span className="font-mono text-[11px] tracking-[.16em] text-white/85">MOTION BLUR</span>
                        <button
                          type="button"
                          onClick={() => updateMotionBlurEnabled(!motionBlurEnabled)}
                          aria-pressed={motionBlurEnabled}
                          className={`min-w-16 border px-3 py-2 font-mono text-[10px] font-bold tracking-[.2em] transition ${motionBlurEnabled ? "border-amber-100/60 bg-[#9d6945]/55 text-amber-50" : "border-white/20 bg-[#101820]/55 text-white/65"}`}
                        >
                          {motionBlurEnabled ? "ON" : "OFF"}
                        </button>
                      </div>
                      <div className={motionBlurEnabled ? "opacity-100" : "pointer-events-none opacity-40"}>
                        <div className="mb-2 flex items-center justify-between font-mono text-[10px] tracking-[.12em] text-white/75">
                          <label htmlFor="route40-game-motion-blur-intensity">MOTION BLUR INTENSITY</label>
                          <span>{motionBlurIntensity}/5</span>
                        </div>
                        <input
                          id="route40-game-motion-blur-intensity"
                          type="range"
                          min="1"
                          max="5"
                          step="1"
                          value={motionBlurIntensity}
                          disabled={!motionBlurEnabled}
                          onChange={(event) => updateMotionBlurIntensity(Number(event.currentTarget.value))}
                          className="w-full accent-amber-200 disabled:cursor-not-allowed"
                          aria-label="Motion Blur Intensity"
                        />
                      </div>
                    </div>
                  )}
                </>
              )}
              </div>
            </div>
          </div>
          <div className="pointer-events-none absolute bottom-4 right-5 font-mono text-[9px] tracking-[.2em] text-white/45">
            PATAGONIA UNKNOWN · DEMO
          </div>
        </div>
      )}
      {pauseVisible && (
        <div
          className="absolute inset-0 z-[120] flex items-center justify-center overflow-y-auto bg-[#03070d]/85 px-4 py-6 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-label="Juego en pausa"
        >
          <div className="w-full max-w-md border border-amber-100/30 bg-[#0a111a]/95 p-6 shadow-[0_20px_80px_rgba(0,0,0,.7)] sm:p-8">
            <p className="mb-3 text-center font-mono text-[10px] tracking-[.34em] text-amber-100/65">PATAGONIA UNKNOWN</p>
            {pausePanel === "main" ? (
              <>
                <h2 className="mb-7 text-center font-serif text-3xl tracking-[.16em] text-[#f2e5d1]">JUEGO EN PAUSA</h2>
                <div className="flex flex-col gap-3">
                  <button
                    type="button"
                    autoFocus
                    onClick={() => pauseResumeActionRef.current?.()}
                    className="w-full border border-amber-100/55 bg-[#9d6945]/75 px-5 py-4 text-left font-mono text-xs font-bold tracking-[.3em] text-[#fff3df] transition hover:border-amber-100 hover:bg-[#b17b51]/90"
                  >
                    REANUDAR
                  </button>
                  <button
                    type="button"
                    onClick={() => setPausePanel("controls")}
                    className="w-full border border-white/20 bg-[#101820]/65 px-5 py-3.5 text-left font-mono text-xs tracking-[.26em] text-white/90 transition hover:border-amber-100/60 hover:bg-[#1b2832]/85"
                  >
                    VER LOS CONTROLES
                  </button>
                  <button
                    type="button"
                    onClick={() => setPausePanel("options")}
                    className="w-full border border-white/20 bg-[#101820]/65 px-5 py-3.5 text-left font-mono text-xs tracking-[.26em] text-white/90 transition hover:border-amber-100/60 hover:bg-[#1b2832]/85"
                  >
                    OPCIONES
                  </button>
                  <button
                    type="button"
                    onClick={toggleGameFullscreen}
                    className="w-full border border-amber-100/35 bg-[#101820]/65 px-5 py-3.5 text-left font-mono text-xs tracking-[.22em] text-amber-50 transition hover:border-amber-100/65 hover:bg-[#1b2832]/90"
                    aria-pressed={isFullscreen || isStandaloneApp}
                  >
                    {isStandaloneApp ? "MODO APP ACTIVADO" : isFullscreen ? "SALIR DE PANTALLA COMPLETA" : "PANTALLA COMPLETA"}
                  </button>
                  {fullscreenNotice && (
                    <p role="status" className="border-l border-amber-100/35 pl-3 pt-1 font-sans text-[11px] leading-relaxed tracking-normal text-amber-50/80">
                      {fullscreenNotice}
                    </p>
                  )}
                </div>
                <p className="mt-6 text-center font-mono text-[9px] tracking-[.16em] text-white/40">PRESIONÁ ESC PARA REANUDAR</p>
              </>
            ) : pausePanel === "controls" ? (
              <>
                <h2 className="mb-6 text-center font-serif text-2xl tracking-[.16em] text-[#f2e5d1]">CONTROLES</h2>
                <div className="space-y-3 font-mono text-[11px] leading-relaxed tracking-[.08em] text-white/85">
                  <p><strong className="text-amber-100">W / S</strong> · Acelerar / frenar</p>
                  <p><strong className="text-amber-100">A / D</strong> · Girar a los lados</p>
                  <p><strong className="text-amber-100">R</strong> · Nitro / correr en el camping</p>
                  <p><strong className="text-amber-100">CTRL</strong> · Agacharse durante la exploración</p>
                  <p><strong className="text-amber-100">RATÓN</strong> · Mirar alrededor</p>
                  <p><strong className="text-amber-100">CLIC</strong> · Capturar / liberar cámara</p>
                  <p><strong className="text-amber-100">E</strong> · Interactuar en el camping</p>
                  <p><strong className="text-amber-100">ESC</strong> · Pausar / reanudar</p>
                </div>
                <button
                  type="button"
                  onClick={() => setPausePanel("main")}
                  className="mt-7 w-full border border-amber-100/40 bg-[#101820]/75 px-5 py-3 font-mono text-xs tracking-[.26em] text-amber-50 transition hover:bg-[#1b2832]"
                >
                  VOLVER
                </button>
              </>
            ) : (
              <>
                <h2 className="mb-2 text-center font-serif text-2xl tracking-[.16em] text-[#f2e5d1]">OPCIONES</h2>
                <div className="mb-6 flex items-center justify-between font-mono text-[11px] tracking-[.12em] text-white/80">
                  <label htmlFor="route40-pause-volume">SONIDO DEL JUEGO</label>
                  <span>{Math.round(gameVolume * 100)}%</span>
                </div>
                <input
                  id="route40-pause-volume"
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={gameVolume}
                  onChange={(event) => {
                    const value = Number(event.currentTarget.value);
                    gameVolumeRef.current = value;
                    setGameVolume(value);
                    engineAudioRef.current?.setVolume(value);
                  }}
                  className="w-full accent-amber-200"
                  aria-label="Volumen del juego"
                />
                <button
                  type="button"
                  onClick={() => setPausePanel("main")}
                  className="mt-7 w-full border border-amber-100/40 bg-[#101820]/75 px-5 py-3 font-mono text-xs tracking-[.26em] text-amber-50 transition hover:bg-[#1b2832]"
                >
                  VOLVER
                </button>
                {!supportsTouchControls && motionBlurAvailable && (
                  <div className="mt-7 border-t border-white/15 pt-5">
                    <div className="mb-3 flex items-center justify-between gap-3">
                      <span className="font-mono text-[11px] tracking-[.16em] text-white/85">MOTION BLUR</span>
                      <button
                        type="button"
                        onClick={() => updateMotionBlurEnabled(!motionBlurEnabled)}
                        aria-pressed={motionBlurEnabled}
                        className={`min-w-16 border px-3 py-2 font-mono text-[10px] font-bold tracking-[.2em] transition ${motionBlurEnabled ? "border-amber-100/60 bg-[#9d6945]/55 text-amber-50" : "border-white/20 bg-[#101820]/55 text-white/65"}`}
                      >
                        {motionBlurEnabled ? "ON" : "OFF"}
                      </button>
                    </div>
                    <div className={motionBlurEnabled ? "opacity-100" : "pointer-events-none opacity-40"}>
                      <div className="mb-2 flex items-center justify-between font-mono text-[10px] tracking-[.12em] text-white/75">
                        <label htmlFor="route40-pause-motion-blur-intensity">MOTION BLUR INTENSITY</label>
                        <span>{motionBlurIntensity}/5</span>
                      </div>
                      <input
                        id="route40-pause-motion-blur-intensity"
                        type="range"
                        min="1"
                        max="5"
                        step="1"
                        value={motionBlurIntensity}
                        disabled={!motionBlurEnabled}
                        onChange={(event) => updateMotionBlurIntensity(Number(event.currentTarget.value))}
                        className="w-full accent-amber-200 disabled:cursor-not-allowed"
                        aria-label="Motion Blur Intensity"
                      />
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse at 52% 58%, rgba(247,147,91,.32), transparent 43%), linear-gradient(180deg, #202b42 0%, #555164 38%, #b86d59 72%, #e5a36d 100%)",
        }}
      />
      <canvas
        ref={canvasRef}
        className="absolute inset-0 h-full w-full touch-none"
        role="img"
        aria-label="Cinemática 3D low poly de PATAGONIA UNKNOWN: un auto atraviesa una carretera patagónica entre pinos geométricos y montañas."
      />
      <CampingInjuredAlienOverlay frameRef={injuredAlienFrameRef} />
      <div
        ref={magneticInterferenceRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[22] overflow-hidden"
        style={{
          opacity:0,
          transition:"opacity 70ms linear",
          mixBlendMode:"screen",
          backgroundImage:"repeating-linear-gradient(0deg,rgba(185,220,232,.13) 0px,rgba(185,220,232,.13) 1px,transparent 1px,transparent 6px)",
        }}
      >
        <div
          ref={magneticInterferenceBandRef}
          className="absolute left-0 h-[2px] w-full"
          style={{
            top:"38%",
            opacity:0,
            background:"linear-gradient(90deg,transparent 0%,rgba(198,230,239,.08) 12%,rgba(198,230,239,.62) 47%,rgba(198,230,239,.18) 79%,transparent 100%)",
            boxShadow:"0 0 12px rgba(160,210,225,.22)",
          }}
        />
        <div className="absolute inset-x-0 top-[17%] h-px bg-slate-100/10" />
        <div className="absolute inset-x-0 top-[73%] h-px bg-slate-100/10" />
      </div>
      <div
        ref={greySignalVignetteRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[23]"
        style={{
          opacity:0,
          mixBlendMode:"multiply",
          backgroundImage:"radial-gradient(ellipse at 50% 48%,transparent 34%,rgba(0,0,0,.78) 100%),linear-gradient(90deg,rgba(255,45,72,.055),transparent 24%,transparent 76%,rgba(36,174,255,.055))",
          transition:"opacity 55ms linear",
          willChange:"opacity",
        }}
      />
      <div
        ref={greySignalNoiseRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[24] overflow-hidden"
        style={{
          opacity:0,
          mixBlendMode:"screen",
          backgroundImage:"repeating-conic-gradient(from 0deg at 43% 52%,rgba(232,242,255,.17) 0deg .38deg,transparent .52deg 1.8deg),repeating-linear-gradient(0deg,rgba(255,74,96,.10) 0px,rgba(255,74,96,.10) 1px,transparent 1px,transparent 4px),repeating-linear-gradient(0deg,transparent 0px,transparent 2px,rgba(65,195,255,.11) 2px,rgba(65,195,255,.11) 3px,transparent 3px,transparent 5px)",
          backgroundSize:"130% 130%,100% 100%,100% 100%",
          transition:"opacity 45ms linear",
          willChange:"opacity,transform",
        }}
      />
      <style>{`
        @keyframes route40-speed-rays {
          from { transform: scale(1.02) rotate(-0.15deg); }
          to { transform: scale(1.17) rotate(0.55deg); }
        }
        @keyframes route40-speed-sides {
          from { transform: translateX(-0.6%) scaleX(0.98); }
          to { transform: translateX(0.6%) scaleX(1.04); }
        }
        @keyframes route40-nitro-red-streaks {
          0% { transform: scale(1.24); opacity: .92; filter: blur(.7px); }
          100% { transform: scale(.9); opacity: .48; filter: blur(1.8px); }
        }
        @keyframes route40-nitro-red-sides {
          0% { transform: translate3d(-1.1%,0,0) scaleX(.98); }
          100% { transform: translate3d(1.1%,0,0) scaleX(1.04); }
        }
        @keyframes route40-star-appear {
          0% { opacity: 0; transform: translateY(-9px) scale(.62); }
          72% { opacity: 1; transform: translateY(1px) scale(1.12); }
          100% { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes route40-objective-check {
          0% { opacity: 0; transform: scale(.28) rotate(-22deg); }
          68% { opacity: 1; transform: scale(1.18) rotate(5deg); }
          100% { opacity: 1; transform: scale(1) rotate(0); }
        }
        @keyframes route40-after-meteor-message {
          0% { opacity: 0; transform: translateY(8px); }
          22% { opacity: 1; transform: translateY(0); }
          72% { opacity: 1; }
          100% { opacity: 0; }
        }
        @keyframes route40-objective-complete {
          0% { opacity: .55; transform: translateY(4px) scale(.94); text-shadow: 0 0 0 rgba(215,239,184,0); }
          58% { opacity: 1; transform: translateY(-1px) scale(1.06); text-shadow: 0 0 18px rgba(215,239,184,.62); }
          100% { opacity: 1; transform: translateY(0) scale(1); text-shadow: 0 2px 12px rgba(0,0,0,.82); }
        }
      `}</style>
      <div
        ref={speedFxRef}
        className="pointer-events-none absolute inset-0 z-20 overflow-hidden"
        style={{opacity:0,transition:"opacity 140ms linear",mixBlendMode:"screen"}}
      >
        <div
          className="absolute inset-[-13%]"
          style={{
            backgroundImage:"repeating-conic-gradient(from -8deg at 50% 49%, transparent 0deg 8.8deg, rgba(255,226,189,.25) 9deg 9.24deg, transparent 9.5deg 15deg)",
            maskImage:"radial-gradient(ellipse at center, transparent 0%, transparent 34%, rgba(0,0,0,.35) 57%, black 100%)",
            WebkitMaskImage:"radial-gradient(ellipse at center, transparent 0%, transparent 34%, rgba(0,0,0,.35) 57%, black 100%)",
            animation:"route40-speed-rays .62s ease-in-out infinite alternate",
          }}
        />
        <div
          className="absolute inset-y-[-8%] inset-x-0"
          style={{
            background:"linear-gradient(90deg, rgba(255,215,174,.22), transparent 16%, transparent 84%, rgba(255,215,174,.22))",
            filter:"blur(14px)",
            animation:"route40-speed-sides .48s ease-in-out infinite alternate",
          }}
        />
      </div>
      <div
        ref={nitroEdgeFxRef}
        className="pointer-events-none absolute inset-0 z-[21]"
        style={{
          opacity:0,
          transition:"opacity 100ms linear",
          background:"radial-gradient(ellipse at center, transparent 42%, rgba(255,220,182,.07) 58%, rgba(255,205,158,.18) 78%, rgba(8,16,26,.38) 100%)",
          boxShadow:"inset 0 0 76px rgba(255,194,134,.2)",
        }}
      />
      <div
        ref={nitroRedBoostFxRef}
        className="pointer-events-none absolute inset-0 z-[22] overflow-hidden"
        style={{
          opacity:0,
          transform:"scale(1.02)",
          transition:"opacity 120ms linear",
          mixBlendMode:"screen",
        }}
      >
        <div
          className="absolute inset-[-8%]"
          style={{
            background:"radial-gradient(ellipse at center, transparent 27%, rgba(255,28,42,.035) 43%, rgba(255,22,38,.14) 70%, rgba(116,0,12,.3) 100%)",
            boxShadow:"inset 0 0 100px rgba(255,24,42,.22)",
          }}
        />
        <div
          className="absolute inset-[-18%]"
          style={{
            backgroundImage:"repeating-conic-gradient(from 2deg at 50% 50%, transparent 0deg 5.1deg, rgba(255,32,48,.0) 5.8deg 6deg, rgba(255,45,58,.62) 6.12deg 6.28deg, transparent 6.6deg 11deg)",
            maskImage:"radial-gradient(ellipse at center, transparent 0%, transparent 25%, rgba(0,0,0,.18) 43%, black 100%)",
            WebkitMaskImage:"radial-gradient(ellipse at center, transparent 0%, transparent 25%, rgba(0,0,0,.18) 43%, black 100%)",
            filter:"blur(1.2px)",
            animation:"route40-nitro-red-streaks 260ms ease-out infinite alternate",
          }}
        />
        <div
          className="absolute inset-y-[-9%] inset-x-0"
          style={{
            backgroundImage:"repeating-linear-gradient(0deg, transparent 0px 17px, rgba(255,34,48,.4) 18px 19px, transparent 21px 37px)",
            maskImage:"linear-gradient(90deg,black 0%,rgba(0,0,0,.55) 18%,transparent 42%,transparent 58%,rgba(0,0,0,.55) 82%,black 100%)",
            WebkitMaskImage:"linear-gradient(90deg,black 0%,rgba(0,0,0,.55) 18%,transparent 42%,transparent 58%,rgba(0,0,0,.55) 82%,black 100%)",
            filter:"blur(1.5px)",
            animation:"route40-nitro-red-sides 220ms linear infinite alternate",
          }}
        />
      </div>
      <div
        ref={nitroRedFlashRef}
        className="pointer-events-none absolute inset-0 z-[23]"
        style={{
          opacity:0,
          transform:"scale(1)",
          transition:"opacity 90ms linear",
          background:"radial-gradient(ellipse at center, rgba(255,45,55,.05) 20%, rgba(255,18,35,.12) 52%, rgba(255,18,35,.32) 100%)",
          boxShadow:"inset 0 0 115px rgba(255,15,32,.42)",
          mixBlendMode:"screen",
        }}
      />
      <div
        ref={titleRef}
        className="pointer-events-none absolute inset-x-4 top-[11%] z-10 text-center"
        style={{ opacity: 0 }}
      >
        <p className="font-serif text-xl tracking-[0.12em] text-[#eee0cc] drop-shadow-[0_3px_12px_rgba(0,0,0,0.85)] sm:text-3xl">
          Gennaro Montecino Presenta
        </p>
        <div className="mx-auto mt-4 h-px w-40 bg-[#d8b68f]/65 shadow-[0_0_12px_rgba(218,171,126,0.3)]" />
      </div>
      <div
        ref={openingThoughtRef}
        className="pointer-events-none absolute inset-x-5 bottom-[13%] z-30 flex justify-center px-3 text-center"
        style={{opacity:0}}
        aria-live="polite"
      >
        <p className="max-w-3xl font-serif text-xl italic tracking-[.025em] text-white drop-shadow-[0_3px_18px_rgba(0,0,0,.95)] sm:text-3xl">
          Aghh, tengo que llegar al camping antes que oscurezca.
        </p>
      </div>
      <div className="pointer-events-none absolute inset-0 z-10 opacity-[0.14] mix-blend-screen" style={{ background: "repeating-linear-gradient(0deg, rgba(0,0,0,0.45) 0px, rgba(0,0,0,0.45) 1px, transparent 1px, transparent 4px)" }} />
      <div className="pointer-events-none absolute inset-0 z-10 opacity-[0.12]" style={{ background: "linear-gradient(90deg, rgba(193,78,68,0.14), transparent 14%, transparent 86%, rgba(75,155,174,0.13)), radial-gradient(ellipse at center, transparent 48%, rgba(0,0,0,0.55) 100%)" }} />
      <div
        ref={locationRef}
        className="pointer-events-none absolute inset-x-0 top-[7%] z-30 text-center"
        style={{ opacity: 0 }}
      >
        <p className="inline-block border-y border-amber-100/25 px-5 py-2 font-serif text-lg tracking-[0.2em] text-[#f0dfc8] drop-shadow-[0_2px_14px_rgba(0,0,0,0.82)] sm:text-2xl">
          El Bolsón, Argentina
        </p>
      </div>
      <div
        ref={campingArrivalThoughtRef}
        className="pointer-events-none absolute inset-x-5 top-[17%] z-30 flex justify-center px-3 text-center"
        style={{opacity:0}}
        aria-live="polite"
      >
        <p className="max-w-3xl font-serif text-xl italic tracking-[.025em] text-white drop-shadow-[0_3px_18px_rgba(0,0,0,.95)] sm:text-3xl">
          Qué lindo lugar, esta es la paz que buscaba.
        </p>
      </div>
      {wantedStarsVisible && (
        <div
          className="pointer-events-none absolute left-5 top-5 z-[60] flex items-center gap-1.5 rounded-sm border border-white/15 bg-[#07101b]/80 px-3 py-1.5 shadow-[0_5px_22px_rgba(0,0,0,.48)] backdrop-blur-sm sm:left-7 sm:top-7"
          aria-label="Indicador visual: una estrella de cinco"
        >
          {Array.from({ length: 5 }, (_, index) => (
            <span
              key={index}
              className="font-sans text-[21px] leading-none sm:text-2xl"
              style={{
                color: index === 0 ? "#ffd36a" : "#46505a",
                textShadow: index === 0 ? "0 0 9px rgba(255,204,91,.75)" : "none",
                animation: "route40-star-appear 340ms cubic-bezier(.2,.85,.25,1.25) both",
                animationDelay: `${index * 55}ms`,
              }}
            >
              ★
            </span>
          ))}
        </div>
      )}
      {interactionStage==="campingAfterMeteor" && flashlightHintVisible && !cabinAbductionActive && (
        <div className="pointer-events-none absolute inset-x-4 bottom-[21%] z-[75] flex justify-center px-4">
          <span className="border border-amber-100/25 bg-[#07101a]/75 px-4 py-2 font-mono text-[10px] font-bold tracking-[.15em] text-amber-50 shadow-[0_5px_24px_rgba(0,0,0,.48)] backdrop-blur-sm">
            {supportsTouchControls ? "TOCÁ EL BOTÓN PARA ENCENDER LA LINTERNA" : "PRESIONÁ F PARA ENCENDER LA LINTERNA"}
          </span>
        </div>
      )}
      <div ref={campingFadeRef} className="pointer-events-none absolute inset-0 z-[45] bg-black" style={{ opacity: 0 }} />
      <div
        ref={driverDialogueRef}
        className="pointer-events-none absolute inset-x-4 bottom-[10%] z-40 flex justify-center text-center"
        style={{opacity:0}}
        aria-live="polite"
      >
        <p className="max-w-3xl font-serif text-xl italic tracking-[.035em] text-white drop-shadow-[0_3px_18px_rgba(0,0,0,.95)] sm:text-3xl">
          ¡CORRETE O TE ATROPELLO ENFERMO!
        </p>
      </div>
      <div
        ref={driverReactionRef}
        className="pointer-events-none absolute inset-x-4 bottom-[10%] z-40 flex justify-center text-center"
        style={{ opacity: 0 }}
      >
        <p className="max-w-2xl border-y border-amber-100/30 bg-[#101820]/72 px-6 py-4 font-serif text-xl tracking-[0.09em] text-[#fff0d8] shadow-[0_0_35px_rgba(0,0,0,0.45)] backdrop-blur-sm sm:text-3xl">
          ¡MIERDA, MIERDA, MIERDA!
        </p>
      </div>
      <div
        ref={campingAfterSmokeRef}
        className="pointer-events-none absolute inset-x-5 bottom-[14%] z-40 flex justify-center px-3 text-center"
        style={{opacity:0}}
        aria-live="polite"
      >
        <p className="max-w-3xl font-serif text-xl italic tracking-[.025em] text-white drop-shadow-[0_3px_18px_rgba(0,0,0,.95)] sm:text-3xl">
          Agghh, creo que fumé demasiado.
        </p>
      </div>
      <div ref={campingMeteorDialogueRef} className="pointer-events-none absolute inset-x-4 bottom-[19%] z-50 flex justify-center px-3 text-center" style={{opacity:0}} aria-live="polite">
        <p className="max-w-3xl font-serif text-2xl tracking-[.015em] text-white drop-shadow-[0_3px_18px_rgba(0,0,0,.9)] sm:text-4xl">¡¿Qué carajos es eso?!</p>
      </div>
      <div ref={campingAfterMeteorDialogueRef} className="pointer-events-none absolute inset-x-4 bottom-[32%] z-[76] flex justify-center px-3 text-center" style={{opacity:0}} aria-live="polite">
        <p className="max-w-3xl font-serif text-2xl tracking-[.015em] text-white drop-shadow-[0_3px_22px_rgba(0,0,0,.98)] sm:text-4xl">¿Qué mierda es eso?</p>
      </div>
      <div ref={campingPortalTransitionRef} className="pointer-events-none absolute inset-0 z-[120] bg-white" style={{opacity:0}} />
      <div ref={campingMeteorFlashRef} className="pointer-events-none absolute inset-0 z-40" style={{opacity:0,background:"radial-gradient(circle at 63% 55%, rgba(255,250,224,.98), rgba(255,151,72,.62) 28%, rgba(255,102,38,.14) 58%, transparent 78%)"}} />
      <div ref={campingMeteorFadeRef} className="pointer-events-none absolute inset-0 z-40 bg-[#020407]" style={{opacity:0}} />
      <div
        ref={timeJumpRef}
        className="pointer-events-none absolute inset-x-0 top-[12%] sm:top-[13%] z-40 flex justify-center px-5 text-center"
        style={{ opacity: 0 }}
      >
        <p className="font-serif text-3xl tracking-[0.12em] text-[#f4e4d1] drop-shadow-[0_3px_24px_rgba(0,0,0,0.9)] sm:text-5xl">
          30 minutos más tarde...
        </p>
      </div>
      {!menuVisible && !pauseVisible && ["driving","climbing","signalEncounter","signalAim","escape"].includes(interactionStage) && (
        <div className="game-skip-prologue pointer-events-none absolute left-4 top-[max(12px,env(safe-area-inset-top))] z-[70]">
          <button
            type="button"
            onClick={() => skipPrologueActionRef.current?.()}
            className="pointer-events-auto min-h-10 touch-manipulation border border-amber-100/45 bg-[#07111b]/78 px-4 py-2 font-mono text-[10px] font-bold tracking-[.12em] text-amber-50 shadow-[0_5px_22px_rgba(0,0,0,.38)] backdrop-blur-md transition hover:border-amber-100/80 hover:bg-[#172531]/95 active:translate-y-px sm:text-[11px]"
            aria-label="Saltar prólogo de conducción y pasar a la llegada al camping"
            title="Ir directamente a la llegada al camping"
          >
            Saltar Prólogo
          </button>
        </div>
      )}
      {radioTrackIndex !== null && ["driving","climbing","signalEncounter","signalAim","escape"].includes(interactionStage) && (
      <div
        ref={radioPanelRef}
        className="game-radio-panel pointer-events-none absolute right-3 top-3 z-40 w-[min(258px,calc(100vw-24px))] sm:right-6 sm:top-5 sm:w-[270px]"
        style={{
          opacity:0,
          visibility:"hidden",
          transform:"translate3d(12px,0,0)",
          top:"max(12px, env(safe-area-inset-top))",
          right:"max(12px, env(safe-area-inset-right))",
          transition:"opacity 520ms ease, transform 520ms cubic-bezier(.2,.75,.25,1)",
        }}
      >
        <div className="relative rounded-[5px] border border-slate-400/35 bg-[linear-gradient(145deg,rgba(38,48,57,.94),rgba(8,15,23,.97)_48%,rgba(21,28,43,.96))] p-2 shadow-[0_12px_34px_rgba(0,0,0,.52),inset_0_1px_0_rgba(255,255,255,.13)]">
          <div className="flex items-center justify-between px-0.5 font-mono text-[7px] font-bold tracking-[.2em] text-slate-300/65">
            <span>PATAGONIA · STEREO</span>
            <span className="flex items-center gap-1.5 text-cyan-100/65"><i className="h-1 w-1 rounded-full bg-cyan-300 shadow-[0_0_6px_rgba(103,232,249,.9)]" /> PWR</span>
          </div>
          <div className="mt-1.5 flex items-center gap-2 border border-cyan-100/15 bg-[linear-gradient(110deg,rgba(2,10,17,.98),rgba(7,20,30,.96))] px-2 py-2 shadow-[inset_0_0_16px_rgba(56,189,248,.07)]">
            <div className="relative grid h-8 w-8 shrink-0 place-items-center rounded-full border border-cyan-100/30 bg-[#101c26]">
              <div className="absolute inset-[4px] rounded-full border border-cyan-100/55" style={{animation:"spin 5s linear infinite",animationPlayState:radioPlaying?"running":"paused"}} />
              <span className="h-1.5 w-1.5 rounded-full bg-cyan-100 shadow-[0_0_8px_rgba(160,235,255,.8)]" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="mb-0.5 flex items-center gap-1.5 font-mono text-[7px] tracking-[.18em] text-cyan-100/75">
                <span>{radioPlaying ? "PLAYING" : "PAUSED"}</span>
                <span className="text-white/35">·</span>
                <span className="text-white/45">{radioPlaying ? "▶" : "Ⅱ"}</span>
              </div>
              <p className="truncate font-sans text-[10px] font-semibold leading-tight text-white">
                {radioTrackIndex === 0 ? "Claro Que Sí" : "Llovía [Muerte]"}
              </p>
              <p className="truncate font-sans text-[8px] leading-tight text-slate-300/75">
                {radioTrackIndex === 0 ? "Franky Style, C.R.O" : "Canserbero"}
              </p>
            </div>
            <div ref={radioBarsRef} className="flex h-6 w-4 shrink-0 items-center justify-center gap-[2px]">
              {Array.from({length:5},(_,index)=>(
                <span key={index} className="h-5 w-[2px] origin-bottom rounded-full bg-cyan-200 shadow-[0_0_6px_rgba(125,220,255,.38)]" style={{transform:"scaleY(.16)",transition:"transform 90ms linear"}} />
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                setRadioHintDismissed(true);
                engineAudioRef.current?.nextRadio();
              }}
              onPointerDown={(event) => event.stopPropagation()}
              aria-label="Cambiar a la siguiente canción"
              title="Siguiente canción"
              className="pointer-events-auto grid h-10 w-10 shrink-0 touch-manipulation place-items-center rounded-full border border-cyan-100/35 bg-cyan-300/10 text-cyan-50 shadow-[0_0_14px_rgba(34,211,238,.12)] transition hover:border-cyan-100/70 hover:bg-cyan-200/20 active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-100/80"
            >
              <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" aria-hidden="true">
                <path d="M5 6.5 15 12 5 17.5v-11Z" fill="currentColor" />
                <path d="M18 6v12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </button>
          </div>
          <div className="mt-1.5 flex items-center justify-between px-0.5 font-mono text-[7px] tracking-[.12em] text-slate-400/65">
            <span>CH 0{(radioTrackIndex ?? 0) + 1} / 02</span>
            <span>FM · STEREO</span>
          </div>
          <div
            className="game-nitro-key-hint flex items-center justify-center gap-1.5 overflow-hidden font-mono text-[8px] font-bold tracking-[.12em] text-cyan-50/85"
            style={{
              maxHeight:radioHintDismissed?0:22,
              marginTop:radioHintDismissed?0:6,
              opacity:radioHintDismissed?0:1,
              transform:radioHintDismissed?"translateY(-4px)":"translateY(0)",
              transition:"max-height 300ms ease, margin 300ms ease, opacity 260ms ease, transform 300ms ease",
            }}
            aria-hidden={radioHintDismissed}
          >
            <kbd className="rounded border border-cyan-100/40 bg-cyan-100/10 px-1.5 py-0.5 text-[9px] text-white">T</kbd>
            <span>PULSA T PARA CAMBIAR LA CANCIÓN</span>
          </div>
        </div>
      </div>
      )}
      <div ref={gameHudRef} className="pointer-events-none absolute inset-0 z-30 transition-opacity duration-300" style={{ opacity: 0 }}>
        <div
          className="game-nitro-hud pointer-events-none absolute bottom-6 right-[clamp(12px,5vw,74px)] z-30 w-[min(224px,43vw)]"
          style={{bottom:supportsTouchControls?"clamp(116px,15vh,168px)":"24px"}}
        >
          <div
            ref={nitroGaugeRef}
            className="game-nitro-panel relative overflow-hidden rounded-[13px] border border-cyan-200/30 bg-[linear-gradient(145deg,rgba(5,16,29,.91),rgba(8,13,28,.83)_56%,rgba(17,15,43,.88))] px-3 pb-3 pt-2.5 backdrop-blur-xl"
            style={{ boxShadow:"inset 0 1px 0 rgba(255,255,255,.08), 0 14px 44px rgba(0,0,0,.44)", transition:"border-color 180ms ease, box-shadow 180ms ease" }}
          >
            <div className="flex items-center justify-between gap-2 font-mono text-[7px] font-bold tracking-[.22em] text-cyan-100/65">
              <span>VEHICLE TELEMETRY</span>
              <span className="flex items-center gap-1.5 text-[7px] tracking-[.14em] text-slate-300/55"><i className="h-1 w-1 rounded-full bg-cyan-300 shadow-[0_0_7px_rgba(103,232,249,.95)]" /> LIVE</span>
            </div>
            <div className="game-nitro-dial relative mt-1 h-[94px]">
              <svg viewBox="0 0 200 100" className="absolute inset-x-0 top-0 h-[94px] w-full overflow-visible" aria-hidden="true">
                <defs>
                  <linearGradient id="route40-vehicle-speed-gradient" x1="0" y1="1" x2="1" y2="0">
                    <stop offset="0%" stopColor="#1675a5" />
                    <stop offset="55%" stopColor="#38bdf8" />
                    <stop offset="100%" stopColor="#a5f3fc" />
                  </linearGradient>
                </defs>
                <path d="M 20 86 A 80 80 0 0 1 180 86" fill="none" stroke="rgba(148,163,184,.16)" strokeWidth="6" strokeLinecap="round" />
                <path ref={vehicleSpeedArcRef} d="M 20 86 A 80 80 0 0 1 180 86" fill="none" stroke="url(#route40-vehicle-speed-gradient)" strokeWidth="6" strokeLinecap="round" strokeDasharray="252" strokeDashoffset="252" style={{filter:"drop-shadow(0 0 5px rgba(56,189,248,.78))",transition:"stroke-dashoffset 90ms linear"}} />
                <path d="M 28 66 L 34 69 M 43 38 L 49 42 M 72 17 L 75 24 M 128 17 L 125 24 M 157 38 L 151 42 M 172 66 L 166 69" stroke="rgba(148,211,231,.34)" strokeWidth="1.4" strokeLinecap="round" fill="none" />
              </svg>
              <div className="absolute inset-x-0 top-[37px] flex flex-col items-center">
                <span ref={vehicleSpeedValueRef} className="game-nitro-speed font-mono text-[31px] font-semibold leading-none tracking-[-.075em] text-white drop-shadow-[0_0_13px_rgba(103,232,249,.35)]">000</span>
                <span className="mt-1 font-mono text-[7px] font-bold tracking-[.34em] text-cyan-100/65">KM/H</span>
              </div>
              <div
                ref={nitroLightningRef}
                className="pointer-events-none absolute inset-0 overflow-visible"
                style={{
                  opacity:0,
                  transition:"opacity 35ms linear",
                  filter:"drop-shadow(0 0 5px rgba(224,251,255,1)) drop-shadow(0 0 13px rgba(56,189,248,1)) drop-shadow(0 0 28px rgba(34,211,238,.95))",
                  mixBlendMode:"screen",
                }}
              >
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_37%,rgba(56,189,248,.28),rgba(34,211,238,.10)_33%,transparent_68%)]" />
                <svg viewBox="0 0 224 180" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
                  <path d="M 18 78 L 39 61 L 35 48 L 61 43 L 55 27 L 82 39 L 99 12 L 107 37 L 135 17 L 128 42 L 157 34 L 150 54 L 179 47 L 194 64" fill="none" stroke="#168bdc" strokeWidth="13" strokeLinecap="round" strokeLinejoin="round" opacity=".48" />
                  <path d="M 18 78 L 39 61 L 35 48 L 61 43 L 55 27 L 82 39 L 99 12 L 107 37 L 135 17 L 128 42 L 157 34 L 150 54 L 179 47 L 194 64" fill="none" stroke="#38bdf8" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M 18 78 L 39 61 L 35 48 L 61 43 L 55 27 L 82 39 L 99 12 L 107 37 L 135 17 L 128 42 L 157 34 L 150 54 L 179 47 L 194 64" fill="none" stroke="#f0fdff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M 61 43 L 48 31 L 50 19 M 99 12 L 89 29 L 95 38 M 128 42 L 145 58 L 142 72 M 157 34 L 170 22 L 183 25 M 39 61 L 26 58 L 21 47" fill="none" stroke="#a5f3fc" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M 61 43 L 48 31 L 50 19 M 99 12 L 89 29 L 95 38 M 128 42 L 145 58 L 142 72 M 157 34 L 170 22 L 183 25 M 39 61 L 26 58 L 21 47" fill="none" stroke="#e0fbff" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M 76 49 L 69 62 L 76 68 M 151 54 L 164 68 L 162 79" fill="none" stroke="#67e8f9" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                  <circle cx="18" cy="78" r="4" fill="#f0fdff" />
                  <circle cx="99" cy="12" r="4" fill="#ffffff" />
                  <circle cx="194" cy="64" r="4" fill="#f0fdff" />
                  <circle cx="50" cy="19" r="2.6" fill="#a5f3fc" />
                  <circle cx="183" cy="25" r="2.8" fill="#a5f3fc" />
                  <circle cx="142" cy="72" r="2.6" fill="#e0fbff" />
                </svg>
              </div>
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-white/10 pt-2">
              <div className="flex min-w-0 items-center gap-2">
                <span className="font-mono text-[8px] font-bold tracking-[.2em] text-cyan-100/75">N₂O</span>
                <span ref={nitroHudStatusRef} className="truncate font-mono text-[8px] font-bold tracking-[.12em] text-cyan-50">STANDBY</span>
              </div>
              <span className="shrink-0 font-mono text-[7px] tracking-[.12em] text-slate-400/65">R / BOOST</span>
            </div>
            <div className="mt-1.5 h-[3px] overflow-hidden rounded-full bg-white/10">
              <div ref={nitroHudProgressRef} className="h-full w-0 rounded-full" style={{width:"0%",background:"linear-gradient(90deg,#0891b2,#67e8f9)",boxShadow:"0 0 8px rgba(56,189,248,.65)",transition:"width 90ms linear, background 180ms ease"}} />
            </div>
            <div
              className="flex items-center justify-center gap-1.5 overflow-hidden font-mono text-[8px] font-bold tracking-[.12em] text-cyan-50/85"
              style={{
                maxHeight:nitroHintDismissed?0:22,
                marginTop:nitroHintDismissed?0:7,
                opacity:nitroHintDismissed?0:1,
                transform:nitroHintDismissed?"translateY(-4px)":"translateY(0)",
                transition:"max-height 300ms ease, margin 300ms ease, opacity 260ms ease, transform 300ms ease",
              }}
              aria-hidden={nitroHintDismissed}
            >
              <kbd className="rounded border border-cyan-100/40 bg-cyan-100/10 px-1.5 py-0.5 text-[9px] text-white">R</kbd>
              <span>PULSA R PARA ACTIVAR NITRO</span>
            </div>
          </div>
        </div>
        <div className="pointer-events-none absolute bottom-5 left-1/2 w-44 -translate-x-1/2">
          <div className="h-1 overflow-hidden rounded-full bg-white/15">
            <div ref={progressRef} className="h-full w-0 bg-amber-200 shadow-[0_0_12px_rgba(255,206,137,.9)] transition-[width] duration-100" />
          </div>
        </div>
        <div className="game-driving-touch-controls pointer-events-none absolute inset-0" style={{ display: supportsTouchControls ? "block" : "none" }}>
          <div className="pointer-events-auto absolute left-3" style={{ bottom:"max(12px, env(safe-area-inset-bottom))" }}>
            <div role="group" aria-label="Joystick para dirigir el vehículo" onContextMenu={(event) => event.preventDefault()}
              onPointerDown={(event) => { event.preventDefault(); event.stopPropagation(); if (mobileDrivePointerRef.current !== null) return; mobileDrivePointerRef.current = event.pointerId; event.currentTarget.setPointerCapture(event.pointerId); updateTouchStick(event, mobileDrivePointerRef, mobileDriveStickRef, setDriveStickVisual, true); }}
              onPointerMove={(event) => updateTouchStick(event, mobileDrivePointerRef, mobileDriveStickRef, setDriveStickVisual, true)}
              onPointerUp={(event) => releaseTouchStick(event, mobileDrivePointerRef, mobileDriveStickRef, setDriveStickVisual)}
              onLostPointerCapture={(event) => releaseTouchStick(event, mobileDrivePointerRef, mobileDriveStickRef, setDriveStickVisual)}
              onPointerCancel={(event) => releaseTouchStick(event, mobileDrivePointerRef, mobileDriveStickRef, setDriveStickVisual)}
              className="game-drive-stick relative grid h-[clamp(96px,28vw,116px)] w-[clamp(96px,28vw,116px)] touch-none select-none place-items-center rounded-full border border-amber-100/50 bg-[#09131c]/60 shadow-[0_6px_24px_rgba(0,0,0,.42)] backdrop-blur-sm" style={{ touchAction: "none" }}>
              <span className="pointer-events-none absolute inset-[9px] rounded-full border border-white/15" />
              <span className="pointer-events-none select-none font-mono text-[9px] font-bold tracking-[.2em] text-white/45">DIRECCIÓN</span>
              <span className="pointer-events-none absolute left-1/2 top-1/2 h-11 w-11 rounded-full border border-amber-50/70 bg-[radial-gradient(circle_at_35%_28%,rgba(255,255,255,.34),rgba(190,145,94,.48)_45%,rgba(16,24,32,.9))] shadow-[0_2px_10px_rgba(0,0,0,.55)]"
                style={{ transform: `translate(calc(-50% + ${driveStickVisual.x * 24}px), calc(-50% + ${driveStickVisual.y * 24}px))` }} />
            </div>
          </div>
          <div className="game-drive-pedals pointer-events-auto absolute right-3 flex items-end gap-3" style={{ bottom:"max(12px, env(safe-area-inset-bottom))" }}>
            <button type="button" onContextMenu={(event) => event.preventDefault()}
              onPointerDown={(event) => { event.preventDefault(); event.stopPropagation(); if (mobileBrakePointerRef.current !== null) return; mobileBrakePointerRef.current = event.pointerId; event.currentTarget.setPointerCapture(event.pointerId); mobileDriveBrakeRef.current = true; setMobileBrakeActive(true); }}
              onPointerUp={(event) => { if (mobileBrakePointerRef.current !== event.pointerId) return; mobileBrakePointerRef.current = null; mobileDriveBrakeRef.current = false; setMobileBrakeActive(false); }}
              onLostPointerCapture={(event) => { if (mobileBrakePointerRef.current !== event.pointerId) return; mobileBrakePointerRef.current = null; mobileDriveBrakeRef.current = false; setMobileBrakeActive(false); }}
              onPointerCancel={(event) => { if (mobileBrakePointerRef.current !== event.pointerId) return; mobileBrakePointerRef.current = null; mobileDriveBrakeRef.current = false; setMobileBrakeActive(false); }}
              className={`grid h-[clamp(60px,18vw,68px)] w-[clamp(60px,18vw,68px)] touch-none select-none place-items-center rounded-full border font-mono text-[10px] font-black tracking-[.12em] text-white shadow-[0_5px_20px_rgba(0,0,0,.42)] backdrop-blur-sm transition ${mobileBrakeActive ? "scale-95 border-white/75 bg-white/25" : "border-white/35 bg-[#101820]/75"}`}
              style={{ touchAction: "none" }} aria-label="Mantener para frenar o poner reversa" aria-pressed={mobileBrakeActive}>
              <span className="text-xl leading-none">▼</span><span>FRENO</span>
            </button>
            <button type="button" onContextMenu={(event) => event.preventDefault()}
              onPointerDown={(event) => { event.preventDefault(); event.stopPropagation(); if (mobileThrottlePointerRef.current !== null) return; mobileThrottlePointerRef.current = event.pointerId; event.currentTarget.setPointerCapture(event.pointerId); mobileDriveThrottleRef.current = true; setMobileThrottleActive(true); startEngineAudio(); }}
              onPointerUp={(event) => { if (mobileThrottlePointerRef.current !== event.pointerId) return; mobileThrottlePointerRef.current = null; mobileDriveThrottleRef.current = false; setMobileThrottleActive(false); }}
              onLostPointerCapture={(event) => { if (mobileThrottlePointerRef.current !== event.pointerId) return; mobileThrottlePointerRef.current = null; mobileDriveThrottleRef.current = false; setMobileThrottleActive(false); }}
              onPointerCancel={(event) => { if (mobileThrottlePointerRef.current !== event.pointerId) return; mobileThrottlePointerRef.current = null; mobileDriveThrottleRef.current = false; setMobileThrottleActive(false); }}
              className={`grid h-[clamp(68px,20vw,78px)] w-[clamp(68px,20vw,78px)] touch-none select-none place-items-center rounded-full border font-mono text-[10px] font-black tracking-[.12em] text-white shadow-[0_5px_24px_rgba(0,0,0,.48)] backdrop-blur-sm transition ${mobileThrottleActive ? "scale-95 border-amber-100 bg-amber-200/30" : "border-amber-100/55 bg-[#8c5b36]/85"}`}
              style={{ touchAction: "none" }} aria-label="Mantener para acelerar" aria-pressed={mobileThrottleActive}>
              <span className="text-2xl leading-none">▲</span><span>ACELERAR</span>
            </button>
          </div>
        </div>
      </div>
      {supportsTouchControls && (
      <button
        ref={nitroButtonRef}
        type="button"
        onClick={() => nitroActivateRef.current?.()}
        className="pointer-events-auto absolute bottom-[7.3rem] right-4 z-40 min-h-11 min-w-[142px] touch-none items-center justify-center border border-cyan-200/55 bg-[#12343d]/90 px-5 py-2.5 font-mono text-[10px] font-black tracking-[.16em] text-cyan-50 shadow-[0_5px_22px_rgba(0,0,0,.48)] backdrop-blur-md transition hover:bg-[#1b4a55] active:translate-y-0.5 disabled:cursor-not-allowed md:bottom-9 md:right-9"
        aria-label="Activar nitro; se muestra el tiempo de recarga"
        style={{display:"none"}}
      >
        <span ref={nitroMobileStatusRef}>NITRO · R</span>
      </button>
      )}
      {campingPrompt !== "none" && !awakeningSequenceActive && !cabinAbductionActive && (
        <div className="pointer-events-none absolute inset-x-0 bottom-[18%] z-50 flex justify-center px-5">
          <button
            type="button"
            onClick={() => {
              if (campingPrompt === "openTrunk") openTrunkActionRef.current?.();
              else if (campingPrompt === "takeTent") takeTentActionRef.current?.();
              else if (campingPrompt === "assembleTent") assembleTentActionRef.current?.();
              else if (campingPrompt === "takeToolbox") takeToolboxActionRef.current?.();
              else if (campingPrompt === "placeToolbox") placeToolboxActionRef.current?.();
              else if (campingPrompt === "collectWood") collectWoodActionRef.current?.();
              else if (campingPrompt === "lightCampfire") lightCampfireActionRef.current?.();
              else if (campingPrompt === "openToolbox") openToolboxActionRef.current?.();
              else if (campingPrompt === "takeFlashlight") takeFlashlightActionRef.current?.();
              else if (campingPrompt === "takeMetalCase") takeMetalCaseActionRef.current?.();
              else if (campingPrompt === "takeBinoculars") takeBinocularsActionRef.current?.();
              else if (campingPrompt === "takeRadio") takeRadioActionRef.current?.();
              else if (campingPrompt === "sitRest") sitRestActionRef.current?.();
              else if (campingPrompt === "openRestCase") openRestCaseActionRef.current?.();
              else if (campingPrompt === "smoke") smokeActionRef.current?.();
              else if (campingPrompt === "standUp") standUpActionRef.current?.();
            }}
            className="pointer-events-auto min-h-12 touch-none select-none border border-amber-100/45 bg-[#101820]/90 px-7 py-3 font-mono text-xs font-black tracking-[.2em] text-amber-50 shadow-[0_8px_32px_rgba(0,0,0,.48)] backdrop-blur-md transition hover:border-amber-100/75 hover:bg-[#25333a]/95 active:translate-y-0.5 sm:text-sm"
          >
            {campingPrompt === "openTrunk"
              ? "E — Abrir baúl"
              : campingPrompt === "takeTent"
                ? "E — Agarrar carpa"
                : campingPrompt === "assembleTent"
                  ? "E — Armar Carpa"
                  : campingPrompt === "takeToolbox"
                    ? "E — Agarrar caja de herramientas"
                    : campingPrompt === "placeToolbox"
                      ? "E — Colocar caja de herramientas"
                      : campingPrompt === "collectWood"
                        ? "E — Recoger madera"
                        : campingPrompt === "lightCampfire"
                          ? "E — Encender fogata"
                          : campingPrompt === "openToolbox"
                            ? "E — Abrir caja de herramientas"
                            : campingPrompt === "takeFlashlight"
                              ? "E — Agarrar linterna"
                              : campingPrompt === "takeMetalCase"
                                ? "E — Agarrar caja metálica"
                                : campingPrompt === "takeBinoculars"
                                  ? "E — AGARRAR BINOCULARES"
                                    : campingPrompt === "takeRadio"
                                      ? "E — RECOGER RADIO"
                                  : campingPrompt === "sitRest"
                                  ? "E — Sentarse y descansar"
                                  : campingPrompt === "openRestCase"
                                    ? "E — Abrir cajita metálica"
                                    : campingPrompt === "standUp" ? "Levantarse"
                                      : "E — Fumar"}
          </button>
        </div>
      )}
      <div
        className="pointer-events-none absolute inset-x-0 top-[4.5%] z-40 flex justify-center px-4 transition-[opacity,transform] duration-500 ease-out"
        style={{
          opacity: cabinAbductionActive?0:campingObjectiveVisible ? 1 : 0,
          transform: campingObjectiveVisible ? "translateY(0)" : "translateY(-13px)",
          visibility: cabinAbductionActive?"hidden":campingObjectiveVisible ? "visible" : "hidden",
        }}
        aria-live="polite"
      >
        <div className="inline-flex max-w-[min(540px,calc(100vw-32px))] items-center justify-center gap-3 text-center">
          {(campingObjective==="exploreImpact"||campingObjective==="findCabin") && (<span className="shrink-0 font-mono text-[10.35px] font-bold tracking-[.25em] text-amber-100/65">{campingObjective==="findCabin"?"NUEVO OBJETIVO":"Objetivo:"}</span>)}
          <span
            className={`game-objective-label min-w-0 max-w-full font-serif text-[20.7px] font-medium leading-snug tracking-[.105em] drop-shadow-[0_2px_12px_rgba(0,0,0,.82)] transition-colors duration-500 sm:text-[23px] ${campingObjectiveCompleted ? "text-[#d7efb8]" : "text-[#f4e4c9]"}`}
            style={{
              animation: campingObjectiveCompleted
                ? "route40-objective-complete 620ms cubic-bezier(.2,.85,.25,1.1) both"
                : "none",
            }}
          >
            {campingObjective === "returnToCar"
              ? "OBJETIVO: VUELVE AL AUTO"
              : campingObjective === "exploreImpact"
                ? "Explora la Zona."
                : campingObjective === "findCabin"
                  ? "Encuentra la cabaña."
              : campingObjective === "assembleTent"
              ? "Objetivo: Armar la carpa"
              : campingObjective === "findToolbox"
                ? "Objetivo: Buscar la caja de herramientas"
                : campingObjective === "placeToolbox"
                  ? "Objetivo: Colocar la caja de herramientas"
                  : campingObjective === "collectWood"
                    ? "Objetivo: Juntar madera para la fogata"
                    : campingObjective === "openToolbox"
                      ? "Objetivo: Abrir la caja de herramientas"
                      : "Objetivo: Sentarse y descansar"}
          </span>
          {campingObjectiveCompleted && (
            <span
              className="shrink-0 font-serif text-2xl font-semibold leading-none text-[#d7efb8] drop-shadow-[0_0_12px_rgba(190,236,164,.72)]"
              style={{ animation: "route40-objective-check 420ms cubic-bezier(.2,.85,.25,1.25) both" }}
              aria-label="Objetivo completado"
            >
              ✓
            </span>
          )}
        </div>
      </div>
      {interactionStage === "campingParked" && (
        <div className="pointer-events-none absolute inset-x-0 bottom-[18%] z-50 flex justify-center px-5">
          <button
            type="button"
            onClick={() => exitVehicleActionRef.current?.()}
            className="pointer-events-auto min-h-12 touch-none select-none border border-amber-100/45 bg-[#101820]/88 px-7 py-3 font-mono text-xs font-black tracking-[.2em] text-amber-50 shadow-[0_8px_32px_rgba(0,0,0,.48)] backdrop-blur-md transition hover:border-amber-100/75 hover:bg-[#25333a]/95 active:translate-y-0.5 sm:text-sm"
          >
            E — Bajarse del auto
          </button>
        </div>
      )}
      {supportsTouchControls && !awakeningSequenceActive && !menuVisible && !pauseVisible && !cabinAbductionActive && (interactionStage==="campingOnFoot" || interactionStage==="campingAfterMeteor") && (
        <div className="game-onfoot-touch-controls pointer-events-none absolute inset-0 z-[80]">
          <div className="pointer-events-auto absolute left-3" style={{ bottom:"max(12px, env(safe-area-inset-bottom))" }}>
            <div role="group" aria-label="Joystick virtual para caminar por el camping" onContextMenu={(event) => event.preventDefault()}
              onPointerDown={(event) => { event.preventDefault(); event.stopPropagation(); if (mobileWalkPointerRef.current !== null) return; unlockOnFootAudio(); mobileWalkPointerRef.current = event.pointerId; event.currentTarget.setPointerCapture(event.pointerId); updateTouchStick(event, mobileWalkPointerRef, mobileWalkStickRef, setWalkStickVisual); }}
              onPointerMove={(event) => updateTouchStick(event, mobileWalkPointerRef, mobileWalkStickRef, setWalkStickVisual)}
              onPointerUp={(event) => releaseTouchStick(event, mobileWalkPointerRef, mobileWalkStickRef, setWalkStickVisual)}
              onLostPointerCapture={(event) => releaseTouchStick(event, mobileWalkPointerRef, mobileWalkStickRef, setWalkStickVisual)}
              onPointerCancel={(event) => releaseTouchStick(event, mobileWalkPointerRef, mobileWalkStickRef, setWalkStickVisual)}
              className="game-walk-stick relative grid h-[clamp(96px,28vw,116px)] w-[clamp(96px,28vw,116px)] touch-none select-none place-items-center rounded-full border-2 border-amber-100/65 bg-[#09131c]/75 shadow-[0_8px_30px_rgba(0,0,0,.58),0_0_20px_rgba(245,190,125,.13)] backdrop-blur-md" style={{ touchAction: "none" }}>
              <span className="pointer-events-none absolute inset-[10px] rounded-full border border-white/25" />
              <span className="pointer-events-none select-none font-mono text-[10px] font-black tracking-[.2em] text-amber-50/80">MOVER</span>
              <span className="pointer-events-none absolute left-1/2 top-1/2 h-12 w-12 rounded-full border-2 border-amber-50/85 bg-[radial-gradient(circle_at_35%_28%,rgba(255,255,255,.52),rgba(190,145,94,.72)_45%,rgba(16,24,32,.96))] shadow-[0_3px_14px_rgba(0,0,0,.7)]"
                style={{ transform: `translate(calc(-50% + ${walkStickVisual.x * 23}px), calc(-50% + ${walkStickVisual.y * 23}px))` }} />
            </div>
          </div>
          <button ref={mobileInteractButtonRef} type="button"
            onClick={() => mobileInteractActionRef.current?.()}
            onPointerDown={(event) => event.stopPropagation()}
            className="pointer-events-auto absolute bottom-[max(12px,env(safe-area-inset-bottom))] left-1/2 min-h-11 -translate-x-1/2 touch-none select-none items-center justify-center rounded-xl border border-amber-100/55 bg-[#101820]/92 px-5 py-2.5 font-mono text-[10px] font-black tracking-[.12em] text-amber-50 shadow-[0_6px_24px_rgba(0,0,0,.55)] backdrop-blur-md active:scale-95"
            style={{display:"none"}} aria-label="Interactuar con el objeto cercano">
            INTERACTUAR
          </button>
          <button ref={mobileRadioActionButtonRef} type="button"
            onClick={() => mobileRadioActionRef.current?.()}
            onPointerDown={(event) => event.stopPropagation()}
            className="pointer-events-auto absolute bottom-[max(78px,calc(env(safe-area-inset-bottom)+72px))] left-1/2 min-h-11 -translate-x-1/2 touch-none select-none items-center justify-center rounded-xl border border-cyan-100/55 bg-[#071b27]/94 px-5 py-2.5 font-mono text-[10px] font-black tracking-[.12em] text-cyan-50 shadow-[0_6px_24px_rgba(0,0,0,.55)] backdrop-blur-md active:scale-95"
            style={{display:"none"}} aria-label="Usar la radio del francotirador">
            USAR RADIO
          </button>
          <button ref={mobileBinocularToggleButtonRef} type="button"
            onClick={() => mobileBinocularToggleActionRef.current?.()}
            onPointerDown={(event) => event.stopPropagation()}
            className="pointer-events-auto absolute bottom-[max(78px,calc(env(safe-area-inset-bottom)+72px))] right-3 min-h-11 touch-none select-none items-center justify-center rounded-xl border border-slate-100/45 bg-[#101820]/92 px-3 py-2.5 font-mono text-[9px] font-black tracking-[.08em] text-white shadow-[0_6px_24px_rgba(0,0,0,.55)] backdrop-blur-md active:scale-95"
            style={{display:"none"}} aria-label="Activar o guardar los binoculares">
            USAR BINOCULARES
          </button>
          <div ref={mobileBinocularZoomControlsRef}
            className="pointer-events-auto absolute bottom-[max(132px,calc(env(safe-area-inset-bottom)+126px))] right-3 flex items-center gap-2"
            style={{display:"none"}}>
            <button type="button" onClick={() => mobileBinocularZoomActionRef.current?.(-1)}
              onPointerDown={(event) => event.stopPropagation()}
              className="grid h-11 w-11 touch-none select-none place-items-center rounded-full border border-white/55 bg-[#071018]/88 text-xl font-bold text-white shadow-[0_5px_18px_rgba(0,0,0,.6)] active:scale-95"
              aria-label="Alejar binoculares">−</button>
            <button type="button" onClick={() => mobileBinocularZoomActionRef.current?.(1)}
              onPointerDown={(event) => event.stopPropagation()}
              className="grid h-11 w-11 touch-none select-none place-items-center rounded-full border border-white/55 bg-[#071018]/88 text-xl font-bold text-white shadow-[0_5px_18px_rgba(0,0,0,.6)] active:scale-95"
              aria-label="Acercar binoculares">+</button>
          </div>
          <div className="game-foot-buttons pointer-events-auto absolute right-3 grid grid-cols-2 gap-2" style={{ bottom:"max(12px, env(safe-area-inset-bottom))" }}>
            {interactionStage==="campingAfterMeteor" && !awakeningSequenceActive && (
              <button type="button" onClick={() => flashlightToggleActionRef.current?.()} onContextMenu={(event) => event.preventDefault()}
                className={flashlightEnabled ? "grid h-[60px] w-[60px] touch-none select-none place-items-center rounded-full border border-amber-100 bg-amber-100/30 font-mono text-[9px] font-black text-amber-50 shadow-[0_5px_22px_rgba(0,0,0,.55)] transition active:scale-95" : "grid h-[60px] w-[60px] touch-none select-none place-items-center rounded-full border border-amber-100/65 bg-[#101820]/90 font-mono text-[9px] font-black text-white shadow-[0_5px_22px_rgba(0,0,0,.55)] transition active:scale-95"}
                style={{ touchAction: "none" }} aria-label={flashlightEnabled ? "Apagar linterna" : "Encender linterna"} aria-pressed={flashlightEnabled}>
                <span className="text-2xl leading-none">🔦</span><span>LINTERNA</span>
              </button>
            )}
            <button type="button" onContextMenu={(event) => event.preventDefault()}
              onPointerDown={(event) => { event.preventDefault(); event.stopPropagation(); if (mobileRunPointerRef.current !== null) return; mobileRunPointerRef.current = event.pointerId; event.currentTarget.setPointerCapture(event.pointerId); mobileRunRef.current = true; setMobileRunActive(true); }}
              onPointerUp={(event) => { if (mobileRunPointerRef.current !== event.pointerId) return; mobileRunPointerRef.current = null; mobileRunRef.current = false; setMobileRunActive(false); }}
              onLostPointerCapture={(event) => { if (mobileRunPointerRef.current !== event.pointerId) return; mobileRunPointerRef.current = null; mobileRunRef.current = false; setMobileRunActive(false); }}
              onPointerCancel={(event) => { if (mobileRunPointerRef.current !== event.pointerId) return; mobileRunPointerRef.current = null; mobileRunRef.current = false; setMobileRunActive(false); }}
              className={`grid h-[60px] w-[60px] touch-none select-none place-items-center rounded-full border font-mono text-[10px] font-black tracking-[.12em] text-white shadow-[0_5px_22px_rgba(0,0,0,.45)] backdrop-blur-sm transition ${mobileRunActive ? "scale-95 border-amber-100 bg-amber-200/35" : "border-amber-100/75 bg-[#8c5b36]/95"}`}
              style={{ touchAction: "none" }} aria-label="Mantener presionado para correr" aria-pressed={mobileRunActive}>
              <span className="text-2xl leading-none">↟</span><span>CORRER</span>
            </button>
            <button type="button" onContextMenu={(event) => event.preventDefault()}
              onPointerDown={(event) => { event.preventDefault(); event.stopPropagation(); if (mobileCrouchPointerRef.current !== null) return; mobileCrouchPointerRef.current = event.pointerId; event.currentTarget.setPointerCapture(event.pointerId); mobileCrouchRef.current = !mobileCrouchRef.current; setMobileCrouchActive(mobileCrouchRef.current); }}
              onPointerUp={(event) => { if (mobileCrouchPointerRef.current === event.pointerId) mobileCrouchPointerRef.current = null; }}
              onLostPointerCapture={(event) => { if (mobileCrouchPointerRef.current === event.pointerId) mobileCrouchPointerRef.current = null; }}
              onPointerCancel={(event) => { if (mobileCrouchPointerRef.current === event.pointerId) mobileCrouchPointerRef.current = null; }}
              className={`grid h-[60px] w-[60px] touch-none select-none place-items-center rounded-full border font-mono text-[9px] font-black tracking-[.08em] text-white shadow-[0_5px_20px_rgba(0,0,0,.42)] backdrop-blur-sm transition ${mobileCrouchActive ? "scale-95 border-slate-100/80 bg-slate-200/30" : "border-slate-200/40 bg-[#101820]/80"}`}
              style={{ touchAction: "none" }} aria-label={mobileCrouchActive ? "Dejar de agacharse" : "Agacharse"} aria-pressed={mobileCrouchActive}>
              <span className="text-xl leading-none">⌄</span><span>AGACHAR</span>
            </button>
          </div>
        </div>
      )}
      <div
        ref={npcDialogueRef}
        className="pointer-events-none absolute left-0 top-0 z-50 w-[min(320px,calc(100vw-24px))]"
        style={{ opacity: 0, visibility: "hidden", transform: "translate3d(-1000px,-1000px,0) translate(-50%,-100%)" }}
        aria-live="polite"
      >
        <div className="relative rounded-md border border-amber-100/25 bg-[#101820]/88 px-4 py-3 text-center shadow-[0_10px_34px_rgba(0,0,0,.48)] backdrop-blur-md">
          <div className="mb-1.5 flex items-center justify-center gap-2">
            <span className="h-px w-5 bg-amber-200/45" />
            <span className="font-mono text-[9px] tracking-[.28em] text-amber-100/75">ADVERTENCIA</span>
            <span className="h-px w-5 bg-amber-200/45" />
          </div>
          <p className="font-serif text-[15px] leading-snug tracking-[.015em] text-[#fff0dc] sm:text-base">
            <span ref={npcDialogueTextRef} />
          </p>
          <div className="pointer-events-none absolute left-1/2 top-full flex -translate-x-1/2 flex-col items-center">
            <span className="h-2.5 w-px bg-gradient-to-b from-amber-100/45 to-amber-100/10" />
            <span className="h-1 w-1 rounded-full bg-amber-100/55 shadow-[0_0_8px_rgba(238,205,160,.55)]" />
          </div>
        </div>
      </div>
      {interactionStage === "crashed" && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-[#160b0b]/75 px-5 text-center backdrop-blur-sm">
          <div className="w-full max-w-lg border border-orange-200/30 bg-[#170f10]/95 px-8 py-10 shadow-[0_0_80px_rgba(244,89,43,.32)]">
            <p className="font-mono text-xs tracking-[.38em] text-orange-300">SINIESTRO VIAL</p>
            <h2 className="mt-4 font-serif text-5xl tracking-[.12em] text-white sm:text-6xl">MORISTE</h2>
            <p className="mt-4 text-sm leading-relaxed text-slate-300">Invadiste el carril contrario y chocaste de frente con otro vehículo.</p>
            <button type="button" onClick={() => window.location.reload()} className="mt-8 min-h-12 w-full border border-orange-200/40 bg-[#a9432f] px-5 py-3 font-mono text-xs tracking-[.18em] text-white hover:bg-[#c45136]">
              VOLVER A INTENTAR
            </button>
          </div>
        </div>
      )}
      <div ref={campingAwakeningFadeRef} aria-hidden="true" className="absolute inset-0 z-[210] bg-black" style={{opacity:0,visibility:"hidden",pointerEvents:"auto",willChange:"opacity"}} />
      <div ref={cabinCrossDialogueRef} aria-live="polite" className="pointer-events-none absolute inset-x-4 bottom-[12%] z-[214] flex justify-center px-3 text-center" style={{opacity:0,visibility:"hidden",transition:"opacity 220ms ease"}}>
         <p className="font-serif text-2xl italic tracking-[.025em] text-white drop-shadow-[0_3px_22px_rgba(0,0,0,.98)] sm:text-4xl">Dios mío...</p>
       </div>
       <div ref={campingAwakeningDialogueRef} className="pointer-events-none absolute inset-x-4 bottom-[12%] z-[211] flex justify-center px-3 text-center" style={{opacity:0,visibility:"hidden"}}>
        <p className="font-serif text-2xl italic tracking-[.025em] text-white drop-shadow-[0_3px_22px_rgba(0,0,0,.98)] sm:text-4xl">¿Dónde mierda estoy?</p>
      </div>
      <div ref={campingAwakeningDiscoveryDialogueRef} className="pointer-events-none absolute inset-x-4 bottom-[12%] z-[212] flex justify-center px-3 text-center" style={{opacity:0,visibility:"hidden"}}>
        <p className="max-w-3xl font-serif text-2xl italic tracking-[.025em] text-white drop-shadow-[0_3px_22px_rgba(0,0,0,.98)] sm:text-4xl">Debo irme lo antes posible de este lugar...</p>
      </div>
      <div ref={campingAwakeningContinueRef} className="pointer-events-none absolute inset-0 z-[213] flex items-center justify-center" style={{opacity:0,visibility:"hidden"}}>
        <div className="px-6 text-center">
          <p className="font-serif text-4xl tracking-[.24em] text-[#f0e4d3] drop-shadow-[0_3px_24px_rgba(0,0,0,.95)] sm:text-6xl">CONTINUARÁ</p>
          <div className="mx-auto mt-5 h-px w-28 bg-[#d4b89b]/65 shadow-[0_0_14px_rgba(212,184,155,.32)]" />
        </div>
      </div>
      <div ref={campingBinocularsPickupHintRef} className="pointer-events-none absolute inset-x-4 bottom-[16%] z-[214] flex justify-center px-4 text-center"
        style={{opacity:0,visibility:"hidden",transition:"opacity 300ms ease"}}>
        <p className="border border-white/15 bg-[#071018]/75 px-5 py-3 font-mono text-[10px] font-bold tracking-[.13em] text-[#e8f0e8] shadow-[0_8px_28px_rgba(0,0,0,.48)] backdrop-blur-md sm:text-xs">
          Presiona T para usar los binoculares.
        </p>
      </div>
      <div ref={campingCabinDoorHintRef} className="pointer-events-none absolute inset-x-4 bottom-[16%] z-[216] flex justify-center px-4 text-center"
        style={{opacity:0,visibility:"hidden",transition:"opacity 180ms ease"}}>
        <p className="flex items-center gap-2 border border-amber-100/25 bg-[#100e0b]/85 px-5 py-3 font-mono text-[10px] font-bold tracking-[.12em] text-[#f4e8d2] shadow-[0_8px_28px_rgba(0,0,0,.58)] backdrop-blur-md sm:text-xs">
          <kbd className="rounded border border-amber-100/40 bg-amber-100/10 px-2 py-1 text-white">E</kbd>
          <span ref={campingCabinDoorHintTextRef}>Presiona E para entrar.</span>
        </p>
      </div>
      <div ref={cabinResearchPhotoHintRef} className="pointer-events-none absolute inset-x-4 bottom-[16%] z-[217] flex justify-center px-4 text-center"
        style={{opacity:0,visibility:"hidden",transition:"opacity 160ms ease"}}>
        <p className="flex items-center gap-2 border border-red-200/25 bg-[#100908]/90 px-5 py-3 font-mono text-[10px] font-bold tracking-[.12em] text-[#f2e6d7] shadow-[0_8px_28px_rgba(0,0,0,.62)] backdrop-blur-md sm:text-xs">
          <kbd className="rounded border border-red-100/40 bg-red-100/10 px-2 py-1 text-white">E</kbd>
          <span>Presiona E para ver la fotografía</span>
        </p>
      </div>
      <div ref={cabinNoteHintRef} className="pointer-events-none absolute inset-x-4 bottom-[16%] z-[218] flex justify-center px-4 text-center"
        style={{opacity:0,visibility:"hidden",transition:"opacity 160ms ease"}}>
        <p className="flex items-center gap-2 border border-amber-100/30 bg-[#100d08]/90 px-5 py-3 font-mono text-[10px] font-bold tracking-[.13em] text-[#f1e5ce] shadow-[0_8px_28px_rgba(0,0,0,.65)] backdrop-blur-md sm:text-xs">
          <kbd className="rounded border border-amber-100/45 bg-amber-100/10 px-2 py-1 text-white">E</kbd>
          <span>— Leer Nota</span>
        </p>
      </div>
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-[28] overflow-hidden">
        {CABIN_RESEARCH_PHOTOS.map((photo,index)=>(
          <div key={photo.src} ref={element=>{cabinResearchPhotoElementsRef.current[index]=element;}}
            className="absolute left-0 top-0 overflow-hidden"
            style={{width:176,height:132,transformOrigin:"0 0",visibility:"hidden",opacity:0}}>
            <div className="relative flex h-full w-full items-center justify-center border-[6px] border-[#cbbda4] bg-[#d7cbb4] p-[5px] shadow-[0_5px_18px_rgba(0,0,0,.62)]">
              <img src={photo.src} alt="" draggable={false} className="h-full w-full bg-[#bdb09a] object-contain" />
              <span className="absolute -top-[2px] left-[13%] h-[12px] w-[35px] -rotate-[9deg] border border-[#887a64]/60 bg-[#d7c9a7]/80 shadow-sm" />
              <span className="absolute -top-[1px] right-[12%] h-[11px] w-[31px] rotate-[7deg] border border-[#887a64]/60 bg-[#d7c9a7]/80 shadow-sm" />
            </div>
          </div>
        ))}
        <div ref={element=>{cabinResearchPhraseElementsRef.current[0]=element;}}
          className="absolute left-0 top-0 flex items-center justify-center whitespace-nowrap font-black uppercase tracking-[.09em] text-[#8f2927] drop-shadow-[0_1px_1px_rgba(0,0,0,.85)]"
          style={{width:520,height:40,transformOrigin:"0 0",visibility:"hidden",opacity:0,
            fontFamily:'"Comic Sans MS","Segoe Print","Bradley Hand",cursive',fontSize:17,letterSpacing:"1.5px",
            textShadow:"1px 1px 0 #241513,-1px 0 0 rgba(30,10,8,.45)"}}>
          ESTÁN ABAJO DEL PILTRI
        </div>
        <div ref={element=>{cabinResearchPhraseElementsRef.current[1]=element;}}
          className="absolute left-0 top-0 flex items-center justify-center whitespace-nowrap font-black uppercase tracking-[.07em] text-[#251c19] drop-shadow-[0_1px_1px_rgba(0,0,0,.9)]"
          style={{width:760,height:40,transformOrigin:"0 0",visibility:"hidden",opacity:0,
            fontFamily:'"Comic Sans MS","Segoe Print","Bradley Hand",cursive',fontSize:15,letterSpacing:"1px",
            textShadow:"1px 1px 0 rgba(0,0,0,.7),-1px 0 0 rgba(70,25,18,.45)"}}>
          ESTÁN ANTES QUE NOSOTROS EN EL BOLSÓN
        </div>
      </div>
      {cabinPhotoInspectIndex!==null&&(
        <div className="absolute inset-0 z-[500] flex cursor-default items-center justify-center overflow-hidden bg-[#020303]/92 px-5 py-8 backdrop-blur-[3px]"
          onMouseMove={event=>{
            const bounds=event.currentTarget.getBoundingClientRect();
            const x=event.clientX-(bounds.left+bounds.width*.5);
            const y=event.clientY-(bounds.top+bounds.height*.5);
            setCabinPhotoPan({x:clamp(x*.055,-20,20),y:clamp(y*.055,-16,16)});
          }}
          onMouseLeave={()=>setCabinPhotoPan({x:0,y:0})}>
          <div className="pointer-events-none absolute inset-0 opacity-25"
            style={{backgroundImage:"radial-gradient(ellipse at center,rgba(171,140,104,.20),transparent 68%),repeating-linear-gradient(0deg,rgba(255,255,255,.018) 0px,rgba(255,255,255,.018) 1px,transparent 1px,transparent 5px)"}} />
          <div className="relative max-h-[84vh] max-w-[88vw] border-[9px] border-[#b9a88d] bg-[#d7c8ad] p-2 shadow-[0_22px_90px_rgba(0,0,0,.9)]"
            style={{transform:`perspective(1100px) translate3d(${cabinPhotoPan.x}px,${cabinPhotoPan.y}px,0) rotateY(${cabinPhotoPan.x*.018}deg) rotateX(${-cabinPhotoPan.y*.018}deg)`,transition:"transform 90ms ease-out"}}>
            <img src={CABIN_RESEARCH_PHOTOS[cabinPhotoInspectIndex]?.src??"/imagens/foto1.png"}
              alt={`Fotografía de investigación ${cabinPhotoInspectIndex+1}`} draggable={false}
              className="block max-h-[76vh] max-w-[82vw] object-contain" />
          </div>
          <div className="absolute inset-x-4 bottom-[6%] z-[502] flex justify-center">
            {supportsTouchControls ? (
              <button ref={mobilePhotoCloseButtonRef} type="button"
                onClick={() => mobilePhotoCloseActionRef.current?.()}
                onPointerDown={(event) => event.stopPropagation()}
                className="pointer-events-auto min-h-12 touch-none select-none border border-[#d7c8ad]/45 bg-[#080706]/90 px-7 py-3 font-mono text-[10px] font-black tracking-[.19em] text-[#f1e7d7] shadow-[0_6px_28px_rgba(0,0,0,.7)] backdrop-blur-md active:scale-95">
                CERRAR FOTOGRAFÍA
              </button>
            ) : (
              <p className="border border-[#d7c8ad]/25 bg-[#080706]/85 px-5 py-3 font-mono text-[10px] font-bold tracking-[.19em] text-[#e8ddca] shadow-[0_6px_28px_rgba(0,0,0,.7)]">
                PRESIONA E PARA SALIR
              </p>
            )}
          </div>
        </div>
      )}
      {basementPanelOpen&&(
        <div className="absolute inset-0 z-[540] flex items-center justify-center bg-[#03080c]/88 px-3 py-5 backdrop-blur-[5px]"
          role="dialog" aria-modal="true" aria-label="Panel de seguridad del laboratorio subterráneo">
          <div className="relative flex max-h-[90vh] w-[min(430px,96vw)] flex-col overflow-hidden border border-[#78919a]/70 bg-[#111d24] p-4 shadow-[0_24px_100px_rgba(0,0,0,.92)] sm:p-6">
            <div className="pointer-events-none absolute inset-2 border border-[#78919a]/25" />
            <div className="relative mb-4 border-b border-[#78919a]/45 pb-3 text-center">
              <p className="font-mono text-[9px] font-black tracking-[.25em] text-[#91b9c3]">INSTALACIÓN RESTRINGIDA</p>
              <h2 className="mt-2 font-mono text-[17px] font-black tracking-[.16em] text-[#e8f2f4]">ACCESO SUBTERRÁNEO</h2>
              <p className="mt-1 font-mono text-[9px] tracking-[.13em] text-[#78939c]">TECLADO DE SEGURIDAD · NIVEL 03</p>
            </div>
            <div className="relative mb-3 border border-[#54747c] bg-[#071419] px-4 py-3 text-center shadow-[inset_0_0_24px_rgba(60,180,200,.08)]">
              <p className="font-mono text-[8px] font-bold tracking-[.23em] text-[#79a8b2]">CÓDIGO DE ACCESO</p>
              <p className="mt-2 min-h-8 font-mono text-[24px] font-black tracking-[.52em] text-[#b9f3db]">{basementPanelCode.padEnd(4,"·")}</p>
              <p className="mt-2 min-h-4 font-mono text-[9px] font-bold tracking-[.10em] text-[#9ac2c9]">{basementPanelMessage}</p>
              {basementIsUnlocked&&<p className="mt-1 font-mono text-[8px] font-black tracking-[.16em] text-[#8ce7b8]">AUTORIZACIÓN REGISTRADA</p>}
            </div>
            <div className="relative grid grid-cols-3 gap-2">
              {["1","2","3","4","5","6","7","8","9"].map(digit=>(
                <button key={digit} type="button" onClick={()=>basementDigitActionRef.current?.(digit)}
                  className="min-h-12 touch-manipulation border border-[#7d969e]/55 bg-[#263840] font-mono text-lg font-black text-[#e8f2f4] shadow-[0_3px_8px_rgba(0,0,0,.35)] active:scale-95 active:bg-[#3b5962]">
                  {digit}
                </button>
              ))}
              <button type="button" onClick={()=>basementClearActionRef.current?.()}
                className="min-h-12 touch-manipulation border border-[#9a754d]/55 bg-[#3c3024] font-mono text-[10px] font-black tracking-wider text-[#e9d5b5] active:scale-95">BORRAR</button>
              <button type="button" onClick={()=>basementDigitActionRef.current?.("0")}
                className="min-h-12 touch-manipulation border border-[#7d969e]/55 bg-[#263840] font-mono text-lg font-black text-[#e8f2f4] active:scale-95">0</button>
              <button type="button" onClick={()=>basementConfirmActionRef.current?.()}
                className="min-h-12 touch-manipulation border border-[#6dbb9b]/65 bg-[#1c493e] font-mono text-[10px] font-black tracking-wider text-[#c7f6df] active:scale-95">
                {basementIsUnlocked?(basementDoorIsOpen?"CERRAR":"ABRIR"):"CONFIRMAR"}
              </button>
            </div>
            <div className="relative mt-4 flex justify-center">
              <button type="button" onClick={()=>basementPanelCloseActionRef.current?.()}
                className="min-h-11 w-full touch-manipulation border border-[#7d969e]/45 bg-[#0b141a] px-5 py-2.5 font-mono text-[10px] font-black tracking-[.18em] text-[#c4d4d9] active:scale-95">
                CERRAR PANEL
              </button>
            </div>
            <p className="relative mt-3 text-center font-mono text-[8px] tracking-[.12em] text-[#657e87]">TECLADO FÍSICO: 0–9 · ENTER · RETROCESO · ESC</p>
          </div>
        </div>
      )}
      {cabinNoteOpen&&(
        <div className="absolute inset-0 z-[510] flex items-center justify-center bg-[#030303]/90 px-4 py-6 backdrop-blur-[4px]"
          role="dialog" aria-modal="true" aria-label="Nota encontrada en la cabaña">
          <div className="relative flex max-h-[84vh] w-[min(620px,94vw)] flex-col overflow-hidden border border-[#79674e] bg-[#d8c9aa] p-5 shadow-[0_22px_90px_rgba(0,0,0,.92)] sm:p-8">
            <div className="pointer-events-none absolute inset-2 border border-[#927c5c]/45" />
            <div className="relative mb-5 flex items-center justify-between border-b border-[#8e795d]/55 pb-3">
              <span className="font-mono text-[10px] font-black tracking-[.24em] text-[#69563e]">NOTA</span>
              <span className="h-px w-10 bg-[#8e795d]/65" />
            </div>
            <div className="relative min-h-0 flex-1 overflow-y-auto px-1 py-2 sm:px-3">
              <p className="whitespace-pre-line break-words font-serif text-[clamp(15px,2.2vw,20px)] leading-[1.8] text-[#33271d]">
                {"No puedo mantener oculto más el sótano.\n\nCada vez hay más actividad en el bosque. Parece que están buscando algo o a alguien.\n\nEl código del sótano detrás de la cabaña es: 33"}
              </p>
            </div>
            <div className="relative mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#8e795d]/55 pt-4">
              <span className="font-mono text-[9px] font-bold tracking-[.12em] text-[#69563e]">E / ESC PARA CERRAR</span>
              <button type="button" onClick={()=>cabinNoteCloseActionRef.current?.()}
                className="min-h-11 border border-[#79674e]/65 bg-[#30261c] px-5 py-2.5 font-mono text-[10px] font-black tracking-[.16em] text-[#f1e7d6] shadow-[0_5px_16px_rgba(0,0,0,.32)] transition active:scale-95">
                CERRAR NOTA
              </button>
            </div>
          </div>
        </div>
      )}
      <div ref={campingBinocularsOverlayRef} aria-hidden="true" className="pointer-events-none absolute inset-0 z-[215] overflow-hidden"
        style={{opacity:0,visibility:"hidden",transition:"opacity 160ms ease",willChange:"opacity"}}>
        <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
          <defs>
            <filter id="route40-binocular-soft-edge" x="-12%" y="-12%" width="124%" height="124%">
              <feGaussianBlur stdDeviation=".20" />
            </filter>
            <mask id="route40-binocular-optic-mask">
              <rect width="100" height="100" fill="white" />
              <ellipse cx="28" cy="50" rx="26" ry="46.2" fill="black" filter="url(#route40-binocular-soft-edge)" />
              <ellipse cx="72" cy="50" rx="26" ry="46.2" fill="black" filter="url(#route40-binocular-soft-edge)" />
              
            </mask>
            <radialGradient id="route40-binocular-glass-vignette">
              <stop offset="70%" stopColor="#071016" stopOpacity="0" />
              <stop offset="88%" stopColor="#071016" stopOpacity=".025" />
              <stop offset="96%" stopColor="#03090e" stopOpacity=".15" />
              <stop offset="100%" stopColor="#020508" stopOpacity=".32" />
            </radialGradient>
          </defs>

          <rect width="100" height="100" fill="#010305" mask="url(#route40-binocular-optic-mask)" />

          <ellipse cx="28" cy="50" rx="26" ry="46.2" fill="url(#route40-binocular-glass-vignette)" />
          <ellipse cx="72" cy="50" rx="26" ry="46.2" fill="url(#route40-binocular-glass-vignette)" />

          <ellipse cx="28" cy="50" rx="25.82" ry="46.02" fill="none" stroke="rgba(192,207,204,.20)" strokeWidth=".12" />
          <ellipse cx="72" cy="50" rx="25.82" ry="46.02" fill="none" stroke="rgba(192,207,204,.20)" strokeWidth=".12" />

          <path d="M5 35 C8 19 17 8 31 5 M69 5 C83 8 92 19 95 35"
            fill="none" stroke="rgba(206,222,224,.075)" strokeWidth=".30" strokeLinecap="round" />
          <path d="M7 67 C9 78 15 87 23 91 M77 91 C85 87 91 78 93 67"
            fill="none" stroke="rgba(201,215,214,.045)" strokeWidth=".22" strokeLinecap="round" />

          <g fill="none" stroke="rgba(226,233,228,.62)" strokeWidth=".10" strokeLinecap="square">
            <path d="M12 50.8 H88" stroke="rgba(226,233,228,.56)" strokeWidth=".13" />
            <path d="
              M17 50.1 V51.5 M19.5 50.35 V51.25 M22 50.35 V51.25 M24.5 50.35 V51.25
              M27 50.1 V51.5 M29.5 50.35 V51.25 M32 50.35 V51.25 M34.5 50.35 V51.25
              M37 49.9 V51.7 M39.5 50.35 V51.25 M42 50.35 V51.25 M44.5 50.1 V51.5
              M55.5 50.1 V51.5 M58 50.35 V51.25 M60.5 50.35 V51.25 M63 49.9 V51.7
              M65.5 50.35 V51.25 M68 50.35 V51.25 M70.5 50.35 V51.25 M73 50.1 V51.5
              M75.5 50.35 V51.25 M78 50.35 V51.25 M80.5 50.35 V51.25 M83 50.1 V51.5" />
            <path d="M12 50.35 V51.25 M88 50.35 V51.25 M27 49.45 V52.15 M38 49.25 V52.35
              M62 49.25 V52.35 M73 49.45 V52.15" stroke="rgba(226,233,228,.72)" />
            <path d="M50 44.4 V48.55 M48.75 48.8 L50 50.25 L51.25 48.8
              M50 51.45 V56.4 M48.8 54.1 H51.2 M49.15 56.4 H50.85"
              stroke="rgba(238,241,234,.78)" strokeWidth=".13" />
          </g>
        </svg>

      </div>
      <div ref={sniperRadioIncomingPromptRef} aria-live="polite" className="pointer-events-none absolute inset-x-4 bottom-[17%] z-[230] flex justify-center px-4 text-center"
        style={{visibility:"hidden",opacity:0,transition:"opacity 240ms ease"}}>
        <div className="border border-cyan-100/35 bg-[#06121b]/88 px-6 py-3 shadow-[0_0_28px_rgba(71,190,220,.18)] backdrop-blur-md">
          <p className="font-mono text-[8px] font-bold tracking-[.25em] text-cyan-100/60">RADIO · LLAMADA ENTRANTE</p>
          <p className="mt-1 font-mono text-[11px] font-black tracking-[.16em] text-white sm:text-sm">{supportsTouchControls ? "Toca USAR RADIO" : "Presiona Q para usar radio"}</p>
        </div>
      </div>
      <div ref={sniperRadioDialogueRef} aria-live="polite" className="pointer-events-none absolute inset-x-4 bottom-[7%] z-[231] flex justify-center px-3 text-center"
        style={{visibility:"hidden",opacity:0,transition:"opacity 180ms ease"}}>
        <div className="w-full max-w-3xl border border-white/20 bg-[#050b11]/90 px-5 py-4 shadow-[0_10px_38px_rgba(0,0,0,.72)] backdrop-blur-md sm:px-8 sm:py-5">
          <div className="mb-2 flex items-center justify-center gap-2 font-mono text-[8px] font-bold tracking-[.28em] text-cyan-100/55">
            <span className="h-1.5 w-1.5 rounded-full bg-cyan-200 shadow-[0_0_8px_rgba(125,220,255,.8)]" />
            <span>COMUNICACIÓN · CH 03</span>
          </div>
          <span ref={sniperRadioSpeakerRef} className="font-mono text-[9px] font-bold tracking-[.24em] text-white/70">FRANCOTIRADOR</span>
          <p ref={sniperRadioDialogueTextRef} className="mt-2 font-serif text-xl italic leading-snug text-white drop-shadow-[0_2px_12px_rgba(0,0,0,.95)] sm:text-3xl">¿Estás bien?</p>
        </div>
      </div>
      <div ref={crossRifleFlashRef} aria-hidden="true" className="pointer-events-none absolute inset-0 z-[175]"
         style={{visibility:"hidden",opacity:0,background:"radial-gradient(ellipse at 56% 48%,rgba(255,220,160,.30) 0%,rgba(255,176,91,.13) 36%,rgba(255,141,68,.045) 70%,transparent 100%)",mixBlendMode:"screen",willChange:"opacity"}} />
      <div ref={surgeryJumpscareLayerRef} aria-hidden="true" className="pointer-events-none absolute inset-0 z-[180] overflow-hidden"
        style={{visibility:"hidden",opacity:0,background:"transparent",willChange:"opacity"}}>
        <AlienJumpscareOverlay preload={interactionStage.startsWith("camping")} startAt={alienJumpscareStartAt} modelReadyRef={surgeryJumpscareModelReadyRef} shotSequenceRef={alienShotSequenceRef} cameraStateRef={alienShotCameraStateRef} />
      <div ref={surgeryJumpscareVignetteRef} className="absolute inset-0" style={{opacity:0,background:"radial-gradient(ellipse 76% 70% at 50% 47%,rgba(7,0,0,0) 34%,rgba(28,0,2,.10) 54%,rgba(92,0,8,.42) 78%,rgba(142,0,13,.70) 100%),radial-gradient(ellipse 112% 112% at 50% 50%,rgba(0,0,0,0) 58%,rgba(3,0,0,.34) 100%),radial-gradient(ellipse at 7% 52%,rgba(255,20,35,.11),transparent 44%),radial-gradient(ellipse at 93% 48%,rgba(255,20,35,.10),transparent 44%)",mixBlendMode:"normal",boxShadow:"inset 0 0 70px rgba(0,0,0,.50)",willChange:"opacity"}} />
      <div ref={alienShotDangerVignetteRef} aria-hidden="true" className="absolute inset-0" style={{opacity:0,background:"radial-gradient(ellipse 82% 76% at 50% 50%,rgba(8,0,0,0) 32%,rgba(74,0,4,.12) 52%,rgba(168,0,13,.48) 77%,rgba(255,0,24,.78) 100%),radial-gradient(ellipse 115% 115% at 50% 50%,rgba(0,0,0,0) 56%,rgba(8,0,0,.40) 100%)",boxShadow:"inset 0 0 115px rgba(255,0,18,.48)",mixBlendMode:"screen",willChange:"opacity"}} />
        <div ref={surgeryJumpscareFlashRef} className="absolute inset-0" style={{opacity:0,background:"radial-gradient(ellipse at 50% 43%,rgba(255,255,255,.58) 0%,rgba(255,225,225,.28) 30%,rgba(205,0,12,.24) 68%,rgba(0,0,0,.08) 100%)",mixBlendMode:"screen",willChange:"opacity"}} />
        <canvas ref={surgeryJumpscareInterferenceRef} width={256} height={144} aria-hidden="true" className="absolute inset-0 h-full w-full" style={{visibility:"hidden",opacity:0,objectFit:"fill",imageRendering:"pixelated",filter:"contrast(1.4) brightness(1.12)",mixBlendMode:"normal",willChange:"opacity"}} />
        <div ref={surgeryJumpscareCutRef} className="absolute inset-0 bg-black" style={{opacity:0,willChange:"opacity"}} />
      </div>
      {interactionStage !== "campingCinematic" && !(interactionStage === "finished" && campingMeteorEndingRef.current) && (
        <div className="pointer-events-none absolute bottom-3 right-4 z-40 font-mono text-[9px] tracking-[.2em] text-white/30">
          PATAGONIA UNKNOWN · PLAY / SP
        </div>
      )}
      {debugModeEnabled && (
        <PatagoniaDebugPanel
          open={debugPanelOpen}
          selectedScenarioId={debugSelectedScenarioId}
          currentScenarioLabel={debugCurrentScenarioLabel}
          status={debugStatus}
          onSelect={setDebugSelectedScenarioId}
          onTeleport={() => debugCommandRef.current?.({ type: "teleport", scenarioId: debugSelectedScenarioId })}
          onRestartScene={() => debugCommandRef.current?.({ type: "restart-scene" })}
          onRestartRun={() => debugCommandRef.current?.({ type: "restart-run" })}
          onClose={closeDebugPanel}
        />
      )}
    </div>
  );
}
