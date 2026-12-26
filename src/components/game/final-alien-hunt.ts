export type FinalAlienBehavior =
  | "tree-stalker"
  | "hunter"
  | "runner"
  | "charger"
  | "hover-laser"
  | "ambusher"
  | "pulse-hunter"
  | "final-boss";

export type FinalAlienState =
  | "peek"
  | "approach"
  | "chase"
  | "telegraph"
  | "attack"
  | "recover"
  | "hit"
  | "dying"
  | "dead";

export type FinalAlienSpec = {
  id: number;
  name: string;
  behavior: FinalAlienBehavior;
  scale: number;
  health: number;
  speed: number;
  damage: number;
  attackRange: number;
  cooldownMs: number;
  windupMs: number;
  pressureRadius: number;
  hoverHeight: number;
  ranged: boolean;
  spawnDelayMs: number;
};

export type FinalAlienEnemy = {
  id: number;
  x: number;
  z: number;
  spawnX: number;
  spawnZ: number;
  yaw: number;
  scale: number;
  hp: number;
  maxHp: number;
  behavior: FinalAlienBehavior;
  state: FinalAlienState;
  spawnedAt: number;
  stateStartedAt: number;
  nextAttackAt: number;
  lastAttackAt: number;
  attackTargetX: number;
  attackTargetZ: number;
  attackResolved: boolean;
  hitAt: number;
  hitPosition: readonly [number, number, number];
  hitDirection: readonly [number, number, number];
  dyingAt: number;
  counted: boolean;
  phase: number;
};

export type FinalAlienVec3 = readonly [number, number, number];

export const FINAL_ALIEN_COUNT = 8;
export const FINAL_ALIEN_DEATH_HOLD_MS = 1_650;
export const FINAL_ALIEN_PLAYER_MAX_HEALTH = 100;
/** Same visual scale used by the original sniper-cross encounter. */
export const FINAL_ALIEN_VISUAL_SCALE = 0.96;
export const FINAL_ALIEN_HITBOX_HEIGHT = FINAL_ALIEN_VISUAL_SCALE * 3.15;
export const FINAL_ALIEN_HOVER_RECOVERY_MS = 610;

/** Smooth levitation envelope shared by the renderer, hit testing and camera effects. */
export function getFinalAlienHoverProgress(enemy: FinalAlienEnemy, now: number): number {
  const spec = getFinalAlienSpec(enemy.id);
  if (!spec || enemy.behavior !== "hover-laser" || spec.hoverHeight <= 0) return 0;
  const age = Math.max(0, now - enemy.stateStartedAt);
  if (enemy.state === "telegraph") {
    return smoothstep(age, 0, Math.max(1, spec.windupMs * 0.86));
  }
  if (enemy.state === "attack") return 1;
  if (enemy.state === "recover") {
    return 1 - smoothstep(age, 0, FINAL_ALIEN_HOVER_RECOVERY_MS);
  }
  if (enemy.state === "hit" || enemy.state === "dying" || enemy.state === "dead") {
    const hitAge = Math.max(0, now - enemy.hitAt);
    const dropDuration = enemy.state === "hit" ? 270 : 520;
    return 1 - smoothstep(hitAge, 0, dropDuration);
  }
  return 0;
}

export const FINAL_ALIEN_SPECS: readonly FinalAlienSpec[] = [
  { id: 1, name: "Grey", behavior: "tree-stalker", scale: 0.78, health: 1, speed: 1.45, damage: 19, attackRange: 1.85, cooldownMs: 2_100, windupMs: 520, pressureRadius: 22, hoverHeight: 0, ranged: false, spawnDelayMs: 0 },
  { id: 2, name: "Hunter", behavior: "hunter", scale: 1.00, health: 1, speed: 2.15, damage: 24, attackRange: 1.95, cooldownMs: 1_850, windupMs: 460, pressureRadius: 25, hoverHeight: 0, ranged: false, spawnDelayMs: 1_350 },
  { id: 3, name: "Runner", behavior: "runner", scale: 1.08, health: 1, speed: 7.25, damage: 31, attackRange: 1.95, cooldownMs: 1_700, windupMs: 300, pressureRadius: 29, hoverHeight: 0, ranged: false, spawnDelayMs: 1_500 },
  { id: 4, name: "Charger", behavior: "charger", scale: 1.20, health: 2, speed: 2.55, damage: 32, attackRange: 2.05, cooldownMs: 2_500, windupMs: 540, pressureRadius: 31, hoverHeight: 0, ranged: false, spawnDelayMs: 1_650 },
  { id: 5, name: "The Tall One", behavior: "hover-laser", scale: 1.72, health: 2, speed: 1.15, damage: 34, attackRange: 36, cooldownMs: 3_450, windupMs: 1_050, pressureRadius: 38, hoverHeight: 4.5, ranged: true, spawnDelayMs: 1_900 },
  { id: 6, name: "Ambusher", behavior: "ambusher", scale: 1.34, health: 2, speed: 3.85, damage: 35, attackRange: 2.05, cooldownMs: 2_050, windupMs: 330, pressureRadius: 32, hoverHeight: 0, ranged: false, spawnDelayMs: 1_550 },
  { id: 7, name: "Pulse Hunter", behavior: "pulse-hunter", scale: 1.52, health: 3, speed: 3.05, damage: 32, attackRange: 17, cooldownMs: 2_850, windupMs: 780, pressureRadius: 36, hoverHeight: 0, ranged: true, spawnDelayMs: 1_750 },
  { id: 8, name: "The Eight", behavior: "final-boss", scale: 1.96, health: 5, speed: 2.65, damage: 43, attackRange: 2.35, cooldownMs: 2_050, windupMs: 520, pressureRadius: 43, hoverHeight: 0, ranged: false, spawnDelayMs: 2_000 },
] as const;

export function getFinalAlienSpec(id: number): FinalAlienSpec | null {
  return Number.isInteger(id) && id >= 1 && id <= FINAL_ALIEN_COUNT
    ? FINAL_ALIEN_SPECS[id - 1] ?? null
    : null;
}

export function createFinalAlienEnemy(
  id: number,
  x: number,
  z: number,
  now: number,
  phase = id * 1.73,
): FinalAlienEnemy | null {
  const spec = getFinalAlienSpec(id);
  if (!spec || !Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(now)) return null;
  return {
    id,
    x,
    z,
    spawnX: x,
    spawnZ: z,
    yaw: 0,
    scale: spec.scale,
    hp: spec.health,
    maxHp: spec.health,
    behavior: spec.behavior,
    state: id === 1 ? "peek" : "approach",
    spawnedAt: now,
    stateStartedAt: now,
    nextAttackAt: now + spec.windupMs + 550,
    lastAttackAt: 0,
    attackTargetX: 0,
    attackTargetZ: 0,
    attackResolved: false,
    hitAt: 0,
    hitPosition: [x, 0, z],
    hitDirection: [0, 0, 1],
    dyingAt: 0,
    counted: false,
    phase,
  };
}

export function isFinalAlienAlive(enemy: FinalAlienEnemy): boolean {
  return enemy.hp > 0 && enemy.state !== "dying" && enemy.state !== "dead";
}

export function moveFinalAlienTowardPlayer(
  x: number,
  z: number,
  playerX: number,
  playerZ: number,
  speed: number,
  deltaSeconds: number,
) {
  const dx = playerX - x;
  const dz = playerZ - z;
  const distance = Math.hypot(dx, dz);
  if (distance < 0.0001 || !Number.isFinite(distance)) {
    return { x, z, yaw: Math.atan2(dx, dz), distance };
  }
  const step = Math.min(distance, Math.max(0, speed) * Math.min(0.05, Math.max(0, deltaSeconds)));
  return {
    x: x + (dx / distance) * step,
    z: z + (dz / distance) * step,
    yaw: Math.atan2(dx, dz),
    distance,
  };
}

export function getFinalAlienHuntPressure(
  enemies: readonly FinalAlienEnemy[],
  playerX: number,
  playerZ: number,
): number {
  let remaining = 1;
  for (const enemy of enemies) {
    if (!isFinalAlienAlive(enemy)) continue;
    const spec = getFinalAlienSpec(enemy.id);
    if (!spec) continue;
    const distance = Math.hypot(enemy.x - playerX, enemy.z - playerZ);
    const threat = 1 - smoothstep(distance, 2.2, spec.pressureRadius);
    const weight = enemy.behavior === "hover-laser" || enemy.behavior === "pulse-hunter" ? 0.92 : 1;
    // Leave headroom so simultaneous nearby aliens compound instead of saturating at one enemy.
    const contribution = Math.max(0, Math.min(0.78, threat * weight * 0.74));
    remaining *= 1 - contribution;
  }
  return Math.max(0, Math.min(1, 1 - remaining));
}

function smoothstep(value: number, edge0: number, edge1: number) {
  const t = Math.max(0, Math.min(1, (value - edge0) / Math.max(0.0001, edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** A ray-versus-vertical-capsule test used by the SG 553 hitscan before terrain collision. */
export function intersectFinalAlienShot(
  origin: FinalAlienVec3,
  direction: FinalAlienVec3,
  maxDistance: number,
  enemy: FinalAlienEnemy,
  groundY: number,
): { distance: number; point: FinalAlienVec3 } | null {
  if (!isFinalAlienAlive(enemy) || !Number.isFinite(maxDistance) || maxDistance <= 0) return null;
  // Final enemies now share the original sniper-cross GLB at one consistent scale.
  // Keep the hitscan capsule aligned to that visible body instead of the old procedural
  // per-enemy scale, which made the former final boss hittable far above its silhouette.
  const radius = Math.max(0.34, FINAL_ALIEN_VISUAL_SCALE * 0.49);
  const bottom = groundY + 0.08;
  const top = groundY + FINAL_ALIEN_HITBOX_HEIGHT;
  const step = 0.12;
  const length = Math.sqrt(direction[0] ** 2 + direction[1] ** 2 + direction[2] ** 2);
  if (length < 0.0001) return null;
  const dx = direction[0] / length, dy = direction[1] / length, dz = direction[2] / length;
  for (let distance = 0.08; distance <= maxDistance; distance += step) {
    const px = origin[0] + dx * distance;
    const py = origin[1] + dy * distance;
    const pz = origin[2] + dz * distance;
    const closestY = Math.max(bottom, Math.min(top, py));
    if (Math.hypot(px - enemy.x, py - closestY, pz - enemy.z) <= radius) {
      return { distance, point: [px, py, pz] };
    }
  }
  return null;
}

/** Returns true only for the first lethal transition; corpses can never count twice. */
export function applyFinalAlienBullet(
  enemy: FinalAlienEnemy,
  now: number,
  hitPoint: FinalAlienVec3,
  shotDirection: FinalAlienVec3,
): boolean {
  if (!isFinalAlienAlive(enemy) || enemy.counted) return false;
  enemy.hp = Math.max(0, enemy.hp - 1);
  enemy.hitAt = now;
  enemy.hitPosition = [hitPoint[0], hitPoint[1], hitPoint[2]];
  enemy.hitDirection = [shotDirection[0], shotDirection[1], shotDirection[2]];
  if (enemy.hp <= 0) {
    enemy.state = "dying";
    enemy.dyingAt = now;
    enemy.stateStartedAt = now;
    enemy.counted = true;
    return true;
  }
  enemy.state = "hit";
  enemy.stateStartedAt = now;
  return false;
}

export function getFinalAlienSpawnRingPoint(
  id: number,
  playerX: number,
  playerZ: number,
  attempt = 0,
): readonly [number, number] {
  const angle = ((id * 137.5 + attempt * 43) * Math.PI) / 180;
  const radius = 19 + ((id * 7 + attempt * 3) % 13);
  return [playerX + Math.cos(angle) * radius, playerZ + Math.sin(angle) * radius];
}
