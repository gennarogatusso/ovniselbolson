import { describe, expect, it } from "vitest";
import {
  CAMPING_DAWN_DURATION_MS,
  CAMPING_DAWN_FINAL_NIGHT_PROGRESS,
  getCampingAuroraOpacity,
  getCampingDawnNightProgress,
  getCampingDawnProgress,
  getCampingSunAbovePeakOffset,
} from "../components/game/camping-dawn";

describe("Patagonia dawn transition", () => {
  it("does not begin before the player exits the bunker", () => {
    expect(getCampingDawnProgress(0, 120_000)).toBe(0);
    expect(getCampingDawnProgress(50_000, 49_000)).toBe(0);
    expect(getCampingDawnNightProgress(0)).toBe(1);
  });

  it("evolves smoothly over five minutes and remains an advanced dawn", () => {
    const startedAt = 10_000;
    const samples = Array.from({ length: 11 }, (_, index) => {
      const progress = getCampingDawnProgress(
        startedAt,
        startedAt + (CAMPING_DAWN_DURATION_MS * index) / 10,
      );
      return getCampingDawnNightProgress(progress);
    });

    expect(samples[0]).toBe(1);
    expect(samples[5]).toBeCloseTo(0.68, 6);
    expect(samples[10]).toBeCloseTo(CAMPING_DAWN_FINAL_NIGHT_PROGRESS, 6);
    expect(samples.every((value, index) => index === 0 || value <= samples[index - 1]!)).toBe(true);
    expect(samples.every((value) => value >= CAMPING_DAWN_FINAL_NIGHT_PROGRESS)).toBe(true);
    expect(getCampingDawnNightProgress(4)).toBe(CAMPING_DAWN_FINAL_NIGHT_PROGRESS);
  });

  it("keeps the sun below the Piltriquitrón summit and fades auroras gradually", () => {
    const initialSunOffset = getCampingSunAbovePeakOffset(1);
    const finalSunOffset = getCampingSunAbovePeakOffset(CAMPING_DAWN_FINAL_NIGHT_PROGRESS);
    expect(initialSunOffset).toBe(-115);
    expect(finalSunOffset).toBeLessThan(0);

    const earlyAurora = getCampingAuroraOpacity(0);
    const lateAurora = getCampingAuroraOpacity(0.82);
    const finalAurora = getCampingAuroraOpacity(1);
    expect(earlyAurora).toBeGreaterThan(0.8);
    expect(lateAurora).toBeLessThan(earlyAurora);
    expect(finalAurora).toBeCloseTo(0.035, 6);
  });
});
