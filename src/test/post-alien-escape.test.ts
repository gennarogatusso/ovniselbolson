import { describe, expect, it } from "vitest";
import {
  POST_ALIEN_AIR_DURATION_MS,
  POST_ALIEN_B2_COUNT,
  POST_ALIEN_BOARDING_DURATION_MS,
  POST_ALIEN_DRIVE_DURATION_MS,
  POST_ALIEN_FADE_DURATION_MS,
  POST_ALIEN_JET_COUNT,
  getPostAlienAerialFormation,
  getPostAlienPhaseProgress,
  getPostAlienRoadCenter,
} from "../components/game/post-alien-escape";

describe("Patagonia post-alien escape sequence", () => {
  it("keeps the requested cinematic durations exact", () => {
    expect(POST_ALIEN_AIR_DURATION_MS).toBe(5000);
    expect(POST_ALIEN_DRIVE_DURATION_MS).toBe(6000);
    expect(POST_ALIEN_BOARDING_DURATION_MS).toBe(1450);
    expect(POST_ALIEN_FADE_DURATION_MS).toBe(1450);
  });

  it("clamps cinematic progress to its valid interval", () => {
    expect(getPostAlienPhaseProgress(1000, 900, 5000)).toBe(0);
    expect(getPostAlienPhaseProgress(1000, 3500, 5000)).toBe(0.5);
    expect(getPostAlienPhaseProgress(1000, 8000, 5000)).toBe(1);
  });

  it("creates exactly one leading saucer, three jets and five B-2 bombers", () => {
    const formation = getPostAlienAerialFormation(10, -20, 2500);
    expect(formation.jets).toHaveLength(POST_ALIEN_JET_COUNT);
    expect(formation.b2).toHaveLength(POST_ALIEN_B2_COUNT);
    expect(formation.saucer.x).toBeGreaterThan(10 - 55);
    for (const aircraft of [...formation.jets, ...formation.b2]) {
      const distanceBehind = Math.hypot(
        formation.saucer.x - aircraft.x,
        formation.saucer.z - aircraft.z,
      );
      expect(distanceBehind).toBeGreaterThan(10);
    }
  });

  it("joins the original road at the parking exit and meets the existing bridge", () => {
    const start = getPostAlienRoadCenter(-68, 4.25);
    const join = getPostAlienRoadCenter(-68.01, 4.25);
    const bridge = getPostAlienRoadCenter(-134, 4.25);
    const far = getPostAlienRoadCenter(-240, 4.25);
    expect(start).toBeCloseTo(4.25, 6);
    expect(Math.abs(join - start)).toBeLessThan(0.02);
    expect(bridge).toBeCloseTo(32, 6);
    expect(far).toBeGreaterThan(bridge + 12);
  });
});
