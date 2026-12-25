import { describe, expect, it } from "vitest";
import {
  CAMPING_FLYOVER_APPROACH_DISTANCE,
  CAMPING_FLYOVER_FORMATION_SPACING,
  CAMPING_FLYOVER_OVERSHOOT_DISTANCE,
  createMilitaryFlyoverPath,
  getMilitaryFlyoverProgress,
  getMilitaryFlyoverShockEnvelope,
  sampleMilitaryFlyoverCenter,
  sampleMilitaryFlyoverFormation,
} from "../components/game/camping-flyover";

describe("Patagonia military flyover", () => {
  const player = [12, 4, -35] as const;
  const impact = [66, 9, -198] as const;

  it("aims through the player toward the exact meteor impact coordinates", () => {
    const path = createMilitaryFlyoverPath(player, impact);
    const dx = impact[0] - player[0];
    const dz = impact[2] - player[2];
    const dot = path.direction[0] * dx + path.direction[2] * dz;
    expect(dot).toBeCloseTo(path.horizontalDistance, 6);
    expect(path.direction[1]).toBe(0);
    expect(path.start[0]).toBeCloseTo(player[0] - path.direction[0] * CAMPING_FLYOVER_APPROACH_DISTANCE, 6);
    expect(path.start[2]).toBeCloseTo(player[2] - path.direction[2] * CAMPING_FLYOVER_APPROACH_DISTANCE, 6);
    expect(path.end[0]).toBeCloseTo(impact[0] + path.direction[0] * CAMPING_FLYOVER_OVERSHOOT_DISTANCE, 6);
    expect(path.end[2]).toBeCloseTo(impact[2] + path.direction[2] * CAMPING_FLYOVER_OVERSHOOT_DISTANCE, 6);
  });

  it("keeps exactly one large center aircraft between two escort positions", () => {
    const path = createMilitaryFlyoverPath(player, impact);
    const formation = sampleMilitaryFlyoverFormation(path, 0.5);
    expect(Math.hypot(
      formation.left[0] - formation.center[0],
      formation.left[2] - formation.center[2],
    )).toBeCloseTo(CAMPING_FLYOVER_FORMATION_SPACING, 6);
    expect(Math.hypot(
      formation.right[0] - formation.center[0],
      formation.right[2] - formation.center[2],
    )).toBeCloseTo(CAMPING_FLYOVER_FORMATION_SPACING, 6);
    expect(
      (formation.left[0] - formation.center[0]) * (formation.right[0] - formation.center[0]) +
      (formation.left[2] - formation.center[2]) * (formation.right[2] - formation.center[2]),
    ).toBeCloseTo(-(CAMPING_FLYOVER_FORMATION_SPACING ** 2), 4);
  });

  it("crosses overhead quickly and continues beyond the impact point", () => {
    const path = createMilitaryFlyoverPath(player, impact);
    expect(path.durationMs).toBeGreaterThanOrEqual(2_050);
    expect(path.durationMs).toBeLessThanOrEqual(3_250);
    expect(path.passAtMs).toBeGreaterThan(0);
    expect(path.passAtMs).toBeLessThan(path.durationMs);
    expect(getMilitaryFlyoverProgress(10_000, 10_000, path.durationMs)).toBe(0);
    expect(getMilitaryFlyoverProgress(10_000, 10_000 + path.durationMs, path.durationMs)).toBeCloseTo(1, 12);
    expect(sampleMilitaryFlyoverCenter(path, 1)[2]).toBeLessThan(impact[2]);
  });

  it("limits the pressure response to a short, centered pulse", () => {
    const path = createMilitaryFlyoverPath(player, impact);
    expect(getMilitaryFlyoverShockEnvelope(path.passAtMs, path.passAtMs)).toBeCloseTo(1, 4);
    expect(getMilitaryFlyoverShockEnvelope(path.passAtMs - 1_200, path.passAtMs)).toBeLessThan(0.01);
    expect(getMilitaryFlyoverShockEnvelope(path.passAtMs + 2_000, path.passAtMs)).toBe(0);
  });
});
