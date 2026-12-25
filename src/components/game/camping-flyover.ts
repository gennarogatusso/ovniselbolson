export type FlyoverVec3 = readonly [number, number, number];

export type MilitaryFlyoverPath = {
  start: FlyoverVec3;
  end: FlyoverVec3;
  direction: FlyoverVec3;
  right: FlyoverVec3;
  horizontalDistance: number;
  totalDistance: number;
  durationMs: number;
  passAtMs: number;
};

export const CAMPING_FLYOVER_START_DELAY_MS = 7_200;
export const CAMPING_FLYOVER_APPROACH_DISTANCE = 460;
export const CAMPING_FLYOVER_OVERSHOOT_DISTANCE = 135;
export const CAMPING_FLYOVER_ALTITUDE = 92;
export const CAMPING_FLYOVER_FORMATION_SPACING = 40;

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const smooth01 = (value: number) => {
  const t = clamp(value, 0, 1);
  return t * t * (3 - 2 * t);
};

/**
 * Builds a single straight flight corridor that crosses the player and continues
 * through the real impact location. Inputs are local scene coordinates in metres.
 */
export function createMilitaryFlyoverPath(
  playerGround: FlyoverVec3,
  impactGround: FlyoverVec3,
): MilitaryFlyoverPath {
  const dx = impactGround[0] - playerGround[0];
  const dz = impactGround[2] - playerGround[2];
  const horizontalDistance = Math.hypot(dx, dz);
  const safeDistance = Math.max(0.001, horizontalDistance);
  const directionX = horizontalDistance > 0.001 ? dx / safeDistance : 0;
  const directionZ = horizontalDistance > 0.001 ? dz / safeDistance : -1;
  const rightX = -directionZ;
  const rightZ = directionX;

  const approach = CAMPING_FLYOVER_APPROACH_DISTANCE;
  const overshoot = CAMPING_FLYOVER_OVERSHOOT_DISTANCE;
  const start: FlyoverVec3 = [
    playerGround[0] - directionX * approach,
    playerGround[1] + CAMPING_FLYOVER_ALTITUDE,
    playerGround[2] - directionZ * approach,
  ];
  const end: FlyoverVec3 = [
    impactGround[0] + directionX * overshoot,
    impactGround[1] + CAMPING_FLYOVER_ALTITUDE,
    impactGround[2] + directionZ * overshoot,
  ];

  const totalDistance = approach + horizontalDistance + overshoot;
  const durationMs = clamp((totalDistance / 350) * 1_000, 2_050, 3_250);
  const passAtMs = (approach / totalDistance) * durationMs;

  return {
    start,
    end,
    direction: [directionX, 0, directionZ],
    right: [rightX, 0, rightZ],
    horizontalDistance,
    totalDistance,
    durationMs,
    passAtMs,
  };
}

export function getMilitaryFlyoverProgress(startedAt: number, now: number, durationMs: number) {
  if (!Number.isFinite(startedAt) || startedAt <= 0 || !Number.isFinite(now) ||
    !Number.isFinite(durationMs) || durationMs <= 0) return 0;
  return clamp((now - startedAt) / durationMs, 0, 1);
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export function sampleMilitaryFlyoverCenter(path: MilitaryFlyoverPath, progress: number): FlyoverVec3 {
  const t = clamp(Number.isFinite(progress) ? progress : 0, 0, 1);
  return [
    lerp(path.start[0], path.end[0], t),
    lerp(path.start[1], path.end[1], t),
    lerp(path.start[2], path.end[2], t),
  ];
}

export function sampleMilitaryFlyoverFormation(path: MilitaryFlyoverPath, progress: number) {
  const center = sampleMilitaryFlyoverCenter(path, progress);
  const offset = CAMPING_FLYOVER_FORMATION_SPACING;
  const left: FlyoverVec3 = [
    center[0] - path.right[0] * offset,
    center[1],
    center[2] - path.right[2] * offset,
  ];
  const right: FlyoverVec3 = [
    center[0] + path.right[0] * offset,
    center[1],
    center[2] + path.right[2] * offset,
  ];
  return { left, center, right };
}

/** Brief, low-amplitude camera/vegetation response centered on the aircraft pass. */
export function getMilitaryFlyoverShockEnvelope(ageMs: number, passAtMs: number) {
  if (!Number.isFinite(ageMs) || !Number.isFinite(passAtMs)) return 0;
  const distance = Math.abs(ageMs - passAtMs);
  const pulse = Math.exp(-Math.pow(distance / 330, 2));
  return pulse * (1 - smooth01((ageMs - passAtMs - 620) / 420));
}
