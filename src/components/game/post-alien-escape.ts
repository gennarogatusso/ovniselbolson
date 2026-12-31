export const POST_ALIEN_AIR_DURATION_MS = 5_000;
export const POST_ALIEN_BOARDING_DURATION_MS = 1_450;
export const POST_ALIEN_DRIVE_DURATION_MS = 6_000;
export const POST_ALIEN_FADE_DURATION_MS = 1_450;
export const POST_ALIEN_JET_COUNT = 3;
export const POST_ALIEN_B2_COUNT = 5;

export type PostAlienAircraftPosition = {
  x: number;
  y: number;
  z: number;
};

export type PostAlienAerialFormation = {
  progress: number;
  yaw: number;
  saucer: PostAlienAircraftPosition;
  jets: PostAlienAircraftPosition[];
  b2: PostAlienAircraftPosition[];
};

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));

const smoothstep = (value: number) => {
  const t = clamp(value, 0, 1);
  return t * t * (3 - 2 * t);
};

export function getPostAlienPhaseProgress(startedAt: number, now: number, duration: number) {
  if (!Number.isFinite(startedAt) || !Number.isFinite(now) || duration <= 0) return 0;
  return clamp((now - startedAt) / duration, 0, 1);
}

/**
 * Extends the existing campground road smoothly from its last generated section.
 * The caller supplies the old road's center at the join point to guarantee continuity.
 */
export function getPostAlienRoadCenter(z: number, startCenter: number, startZ = -68, endZ = -258) {
  const distance = Math.max(0, startZ - z);
  const length = Math.max(1, startZ - endZ);
  const progress = smoothstep(distance / length);
  const bend = Math.sin(progress * Math.PI * 0.92) * 9.5;
  const drift = progress * 19;
  return startCenter + bend + drift;
}

/** One saucer leading exactly three fighter jets and five B-2 bombers. */
export function getPostAlienAerialFormation(
  originX: number,
  originZ: number,
  elapsedMs: number,
): PostAlienAerialFormation {
  const progress = getPostAlienPhaseProgress(0, elapsedMs, POST_ALIEN_AIR_DURATION_MS);
  const directionX = 0.887;
  const directionZ = -0.462;
  const perpendicularX = -directionZ;
  const perpendicularZ = directionX;
  const saucer: PostAlienAircraftPosition = {
    x: originX - 55 + progress * 118,
    y: 47 + Math.sin(progress * Math.PI) * 5.5,
    z: originZ - 64 - progress * 66,
  };
  const behind = (distance: number, lateral: number, height: number): PostAlienAircraftPosition => ({
    x: saucer.x - directionX * distance + perpendicularX * lateral,
    y: saucer.y + height,
    z: saucer.z - directionZ * distance + perpendicularZ * lateral,
  });
  const jets = [
    behind(18, -7.5, -2.8),
    behind(30, 0, -4.3),
    behind(42, 7.5, -1.8),
  ];
  const b2 = [
    behind(26, -22, -8.5),
    behind(40, -11, -5.2),
    behind(54, 0, -9.2),
    behind(68, 11, -5.8),
    behind(82, 22, -8.0),
  ];
  return {
    progress,
    yaw: Math.atan2(-directionX, -directionZ),
    saucer,
    jets,
    b2,
  };
}
