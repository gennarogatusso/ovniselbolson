import { describe, expect, it } from "vitest";
import {
  FINAL_ALIEN_COUNT,
  FINAL_ALIEN_PLAYER_MAX_HEALTH,
  FINAL_ALIEN_SPECS,
  getFinalAlienHoverProgress,
  applyFinalAlienBullet,
  createFinalAlienEnemy,
  getFinalAlienHuntPressure,
  getFinalAlienSpawnRingPoint,
  intersectFinalAlienShot,
  isFinalAlienAlive,
  moveFinalAlienTowardPlayer,
} from "../components/game/final-alien-hunt";

describe("Patagonia final alien hunt", () => {
  it("defines eight distinct, progressively threatening encounters", () => {
    expect(FINAL_ALIEN_COUNT).toBe(8);
    expect(FINAL_ALIEN_SPECS.map((spec) => spec.id)).toEqual([1,2,3,4,5,6,7,8]);
    expect(FINAL_ALIEN_SPECS[2]?.speed).toBeGreaterThan(6.375);
    expect(FINAL_ALIEN_SPECS[2]?.speed).toBeGreaterThan(FINAL_ALIEN_SPECS[1]?.speed ?? 0);
    expect(FINAL_ALIEN_SPECS[4]?.hoverHeight).toBeGreaterThan(0);
    expect(FINAL_ALIEN_SPECS[7]?.health).toBeGreaterThan(FINAL_ALIEN_SPECS[0]?.health ?? 0);
    expect(FINAL_ALIEN_PLAYER_MAX_HEALTH).toBe(100);
  });

  it("moves pursuers toward the player without stepping farther than their speed", () => {
    const moved = moveFinalAlienTowardPlayer(0, 0, 10, 0, 5, 0.05);
    expect(moved.x).toBeCloseTo(0.25, 6);
    expect(moved.z).toBeCloseTo(0, 6);
    expect(moved.yaw).toBeCloseTo(Math.PI / 2, 6);
  });

  it("raises interference with proximity and combines pressure from multiple aliens", () => {
    const far = createFinalAlienEnemy(2, 0, 20, 1000)!;
    const near = createFinalAlienEnemy(3, 0, 5, 1000)!;
    const pressureFar = getFinalAlienHuntPressure([far], 0, 0);
    const pressureNear = getFinalAlienHuntPressure([near], 0, 0);
    const pressureCombined = getFinalAlienHuntPressure([far, near], 0, 0);
    expect(pressureNear).toBeGreaterThan(pressureFar);
    expect(pressureCombined).toBeGreaterThan(pressureNear);
  });

  it("registers accurate SG 553 capsule hits and ignores off-axis or dead aliens", () => {
    const enemy = createFinalAlienEnemy(1, 0, -12, 1000)!;
    const hit = intersectFinalAlienShot([0, 1.6, 0], [0, 0, -1], 30, enemy, 0);
    expect(hit).not.toBeNull();
    expect(hit?.distance).toBeGreaterThan(0);
    const miss = intersectFinalAlienShot([5, 1.6, 0], [0, 0, -1], 30, enemy, 0);
    expect(miss).toBeNull();
    enemy.state = "dead";
    enemy.hp = 0;
    expect(intersectFinalAlienShot([0, 1.6, 0], [0, 0, -1], 30, enemy, 0)).toBeNull();
  });

  it("raises, suspends and lowers the fifth alien through one shared hover envelope", () => {
    const enemy = createFinalAlienEnemy(5, 0, -12, 1000)!;
    enemy.state = "chase";
    expect(getFinalAlienHoverProgress(enemy, 1000)).toBe(0);

    enemy.state = "telegraph";
    enemy.stateStartedAt = 2000;
    const rising = getFinalAlienHoverProgress(enemy, 2500);
    expect(rising).toBeGreaterThan(0);
    expect(rising).toBeLessThan(1);

    enemy.state = "attack";
    enemy.stateStartedAt = 3000;
    expect(getFinalAlienHoverProgress(enemy, 3000)).toBe(1);

    enemy.state = "recover";
    enemy.stateStartedAt = 4000;
    expect(getFinalAlienHoverProgress(enemy, 4305)).toBeCloseTo(0.5, 6);
    expect(getFinalAlienHoverProgress(enemy, 4610)).toBe(0);

    enemy.state = "hit";
    enemy.stateStartedAt = 5000;
    enemy.hitAt = 5000;
    expect(getFinalAlienHoverProgress(enemy, 5135)).toBeCloseTo(0.5, 6);
    expect(getFinalAlienHoverProgress(enemy, 5270)).toBe(0);
    enemy.state = "dying";
    enemy.hitAt = 6000;
    expect(getFinalAlienHoverProgress(enemy, 6260)).toBeCloseTo(0.5, 6);
    expect(getFinalAlienHoverProgress(enemy, 6520)).toBe(0);
  });

  it("keeps the fifth alien hittable at its hovering height", () => {
    const enemy = createFinalAlienEnemy(5, 0, -12, 1000)!;
    const groundedRay = intersectFinalAlienShot([0, 8.1, 0], [0, 0, -1], 30, enemy, 0);
    const hoverRay = intersectFinalAlienShot([0, 6.3, 0], [0, 0, -1], 30, enemy, 4.5);
    expect(groundedRay).toBeNull();
    expect(hoverRay).not.toBeNull();
  });

  it("uses one model-aligned hitscan size for small and boss encounter IDs", () => {
    const first = createFinalAlienEnemy(1, 0, -12, 1000)!;
    const boss = createFinalAlienEnemy(8, 0, -12, 1000)!;
    const firstHit = intersectFinalAlienShot([0, 2.45, 0], [0, 0, -1], 30, first, 0);
    const bossHit = intersectFinalAlienShot([0, 2.45, 0], [0, 0, -1], 30, boss, 0);
    expect(firstHit).not.toBeNull();
    expect(bossHit).not.toBeNull();
    const aboveModel = intersectFinalAlienShot([0, 3.7, 0], [0, 0, -1], 30, boss, 0);
    expect(aboveModel).toBeNull();
  });

  it("counts each kill once and prevents corpses from taking more damage", () => {
    const enemy = createFinalAlienEnemy(4, 3, -4, 1000)!;
    expect(applyFinalAlienBullet(enemy, 1200, [3, 2, -4], [0, 0, -1])).toBe(false);
    expect(enemy.hp).toBe(1);
    expect(applyFinalAlienBullet(enemy, 1400, [3, 2, -4], [0, 0, -1])).toBe(true);
    expect(enemy.state).toBe("dying");
    expect(isFinalAlienAlive(enemy)).toBe(false);
    expect(applyFinalAlienBullet(enemy, 1600, [3, 2, -4], [0, 0, -1])).toBe(false);
    expect(enemy.hp).toBe(0);
  });

  it("produces deterministic, separated spawn points around the player", () => {
    const one = getFinalAlienSpawnRingPoint(2, 10, -20, 0);
    const two = getFinalAlienSpawnRingPoint(2, 10, -20, 1);
    expect(Math.hypot(one[0] - 10, one[1] + 20)).toBeGreaterThan(18);
    expect(Math.hypot(two[0] - one[0], two[1] - one[1])).toBeGreaterThan(3);
  });
});
