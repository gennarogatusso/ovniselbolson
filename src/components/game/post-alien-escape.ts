export const POST_ALIEN_AIR_DURATION_MS = 5_000;
export const POST_ALIEN_BOARDING_DURATION_MS = 1_450;
export const POST_ALIEN_DRIVE_DURATION_MS = 6_000;
export const POST_ALIEN_FADE_DURATION_MS = 1_450;
export const POST_ALIEN_FADE_DRIVE_DISTANCE = 12;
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

export type PostAlienEscapeRoutePoint = {
  x: number;
  z: number;
  surfaceY: number;
  vehicleY: number;
  halfWidth: number;
  asphaltBlend: number;
  yaw: number;
};

export type PostAlienEscapeRoute = {
  points: PostAlienEscapeRoutePoint[];
  distances: number[];
  totalDistance: number;
};

export type PostAlienEscapeRouteOptions = {
  startX: number;
  startZ: number;
  accessCenterAt: (z: number) => number;
  accessSurfaceYAt: (x: number, z: number) => number;
  accessVehicleYAt: (x: number, z: number) => number;
  highwayCenterAt: (z: number) => number;
  highwaySurfaceYAt: (x: number, z: number) => number;
  highwayVehicleYAt: (x: number, z: number) => number;
  endZ?: number;
};

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));

const smoothstep = (value: number) => {
  const t = clamp(value, 0, 1);
  return t * t * (3 - 2 * t);
};

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export function getPostAlienPhaseProgress(startedAt: number, now: number, duration: number) {
  if (!Number.isFinite(startedAt) || !Number.isFinite(now) || duration <= 0) return 0;
  return clamp((now - startedAt) / duration, 0, 1);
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

function cubicBezier(
  p0: { x: number; z: number },
  p1: { x: number; z: number },
  p2: { x: number; z: number },
  p3: { x: number; z: number },
  t: number,
) {
  const u = 1 - t;
  return {
    x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
    z: u * u * u * p0.z + 3 * u * u * t * p1.z + 3 * u * t * t * p2.z + t * t * t * p3.z,
  };
}

function derivativeAt(fn: (z: number) => number, z: number) {
  const h = 0.25;
  return (fn(z + h) - fn(z - h)) / (2 * h);
}

function hermite(a: number, b: number, slopeA: number, slopeB: number, t: number, span: number) {
  const t2 = t * t;
  const t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * a
    + (t3 - 2 * t2 + t) * slopeA * span
    + (-2 * t3 + 3 * t2) * b
    + (t3 - t2) * slopeB * span;
}

/**
 * Rebuilds the complete return route: a broad U-turn in the parking area,
 * the original campground access road in reverse, and a smooth merge into
 * the original highway centerline. The route stays on the campground side
 * of the river and never uses the footbridge.
 */
export function createPostAlienEscapeRoute(
  options: PostAlienEscapeRouteOptions,
): PostAlienEscapeRoute {
  const {
    startX,
    startZ,
    accessCenterAt,
    accessSurfaceYAt,
    accessVehicleYAt,
    highwayCenterAt,
    highwaySurfaceYAt,
    highwayVehicleYAt,
    endZ = 128,
  } = options;

  const points: PostAlienEscapeRoutePoint[] = [];
  const addPoint = (
    x: number,
    z: number,
    surfaceY: number,
    vehicleY: number,
    halfWidth: number,
    asphaltBlend: number,
  ) => {
    const previous = points[points.length - 1];
    if (previous && Math.hypot(x - previous.x, z - previous.z) < 0.025) return;
    points.push({
      x,
      z,
      surfaceY,
      vehicleY,
      halfWidth,
      asphaltBlend: clamp(asphaltBlend, 0, 1),
      yaw: 0,
    });
  };

  const accessSample = (x: number, z: number, halfWidth = 3.8) => {
    addPoint(
      x,
      z,
      accessSurfaceYAt(x, z),
      accessVehicleYAt(x, z),
      halfWidth,
      0,
    );
  };

  const turnOffset = 6.8;
  const turnDepth = 3.75;
  const turnEndX = startX + turnOffset;

  // First Bezier: leave the parked heading, arc through the open parking apron,
  // and finish facing back toward the gate.
  const turnStart = { x: startX, z: startZ };
  const turnControlA = { x: startX, z: startZ - turnDepth };
  const turnControlB = { x: turnEndX, z: startZ - turnDepth };
  const turnEnd = { x: turnEndX, z: startZ };
  for (let index = 0; index <= 44; index += 1) {
    const t = index / 44;
    const p = cubicBezier(turnStart, turnControlA, turnControlB, turnEnd, t);
    addPoint(p.x, p.z, accessSurfaceYAt(p.x, p.z), accessVehicleYAt(p.x, p.z), 2.65, 0);
  }

  // Second Bezier: fold back toward the center of the existing gravel access.
  const accessJoinZ = -27;
  const accessJoinX = accessCenterAt(accessJoinZ);
  const accessJoin = { x: accessJoinX, z: accessJoinZ };
  const returnControlA = { x: turnEndX, z: startZ + 7 };
  const accessSlope = derivativeAt(accessCenterAt, accessJoinZ);
  const returnControlB = { x: accessJoinX - accessSlope * 6, z: accessJoinZ - 6 };
  for (let index = 1; index <= 36; index += 1) {
    const t = index / 36;
    const p = cubicBezier(turnEnd, returnControlA, returnControlB, accessJoin, t);
    addPoint(p.x, p.z, accessSurfaceYAt(p.x, p.z), accessVehicleYAt(p.x, p.z), 3.2, 0);
  }

  // Follow the actual campsite access centerline in reverse, through the gate.
  const accessEndZ = 12;
  for (let z = accessJoinZ + 0.8; z < accessEndZ; z += 0.8) {
    accessSample(accessCenterAt(z), z);
  }
  accessSample(accessCenterAt(accessEndZ), accessEndZ);

  // Blend centerline, height and tangent from the campground track to the
  // exact road used by the opening drive. This prevents a visible kink at the join.
  const highwayJoinZ = 44;
  const span = highwayJoinZ - accessEndZ;
  const accessX0 = accessCenterAt(accessEndZ);
  const highwayX1 = highwayCenterAt(highwayJoinZ);
  const accessY0 = accessSurfaceYAt(accessX0, accessEndZ);
  const highwayY1 = highwaySurfaceYAt(highwayX1, highwayJoinZ);
  const accessVehicleY0 = accessVehicleYAt(accessX0, accessEndZ);
  const highwayVehicleY1 = highwayVehicleYAt(highwayX1, highwayJoinZ);
  const accessSurfaceAt = (z: number) => accessSurfaceYAt(accessCenterAt(z), z);
  const highwaySurfaceAt = (z: number) => highwaySurfaceYAt(highwayCenterAt(z), z);
  const accessVehicleAt = (z: number) => accessVehicleYAt(accessCenterAt(z), z);
  const highwayVehicleAt = (z: number) => highwayVehicleYAt(highwayCenterAt(z), z);
  for (let z = accessEndZ + 0.8; z < highwayJoinZ; z += 0.8) {
    const t = (z - accessEndZ) / span;
    const x = hermite(
      accessX0,
      highwayX1,
      derivativeAt(accessCenterAt, accessEndZ),
      derivativeAt(highwayCenterAt, highwayJoinZ),
      t,
      span,
    );
    const surfaceY = hermite(
      accessY0,
      highwayY1,
      derivativeAt(accessSurfaceAt, accessEndZ),
      derivativeAt(highwaySurfaceAt, highwayJoinZ),
      t,
      span,
    );
    const vehicleY = hermite(
      accessVehicleY0,
      highwayVehicleY1,
      derivativeAt(accessVehicleAt, accessEndZ),
      derivativeAt(highwayVehicleAt, highwayJoinZ),
      t,
      span,
    );
    addPoint(x, z, surfaceY, vehicleY, 3.8, smoothstep(t));
  }
  addPoint(highwayX1, highwayJoinZ, highwayY1, highwayVehicleY1, 3.8, 1);

  // Continue exactly along the original road geometry, away from the campground.
  for (let z = highwayJoinZ + 1; z < endZ; z += 1) {
    const x = highwayCenterAt(z);
    addPoint(x, z, highwaySurfaceYAt(x, z), highwayVehicleYAt(x, z), 3.8, 1);
  }
  const finalX = highwayCenterAt(endZ);
  addPoint(finalX, endZ, highwaySurfaceYAt(finalX, endZ), highwayVehicleYAt(finalX, endZ), 3.8, 1);

  const distances = [0];
  for (let index = 1; index < points.length; index += 1) {
    const previous = points[index - 1]!;
    const current = points[index]!;
    const distance = Math.hypot(current.x - previous.x, current.z - previous.z);
    distances.push(distances[index - 1]! + distance);
  }

  for (let index = 0; index < points.length; index += 1) {
    const before = points[Math.max(0, index - 1)]!;
    const after = points[Math.min(points.length - 1, index + 1)]!;
    const dx = after.x - before.x;
    const dz = after.z - before.z;
    points[index]!.yaw = Math.atan2(-dx, -dz);
  }

  return {
    points,
    distances,
    totalDistance: distances[distances.length - 1] ?? 0,
  };
}

export function samplePostAlienEscapeRoute(
  route: PostAlienEscapeRoute,
  distance: number,
): PostAlienEscapeRoutePoint {
  const count = route.points.length;
  if (count === 0) {
    return { x: 0, z: 0, surfaceY: 0, vehicleY: 0, halfWidth: 0, asphaltBlend: 0, yaw: 0 };
  }
  if (count === 1) return { ...route.points[0]! };

  const target = clamp(distance, 0, route.totalDistance);
  let low = 0;
  let high = count - 1;
  while (low < high - 1) {
    const middle = (low + high) >> 1;
    if ((route.distances[middle] ?? 0) <= target) low = middle;
    else high = middle;
  }

  const start = route.points[low]!;
  const end = route.points[high]!;
  const startDistance = route.distances[low] ?? 0;
  const segmentDistance = Math.max(0.0001, (route.distances[high] ?? startDistance) - startDistance);
  const t = clamp((target - startDistance) / segmentDistance, 0, 1);
  const yawDelta = Math.atan2(Math.sin(end.yaw - start.yaw), Math.cos(end.yaw - start.yaw));

  return {
    x: mix(start.x, end.x, t),
    z: mix(start.z, end.z, t),
    surfaceY: mix(start.surfaceY, end.surfaceY, t),
    vehicleY: mix(start.vehicleY, end.vehicleY, t),
    halfWidth: mix(start.halfWidth, end.halfWidth, t),
    asphaltBlend: mix(start.asphaltBlend, end.asphaltBlend, t),
    yaw: start.yaw + yawDelta * t,
  };
}
