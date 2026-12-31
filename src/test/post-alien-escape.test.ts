import { describe, expect, it } from "vitest";
import {
  POST_ALIEN_AIR_DURATION_MS,
  POST_ALIEN_B2_COUNT,
  POST_ALIEN_BOARDING_DURATION_MS,
  POST_ALIEN_DRIVE_DURATION_MS,
  POST_ALIEN_FADE_DURATION_MS,
  POST_ALIEN_FADE_DRIVE_DISTANCE,
  POST_ALIEN_JET_COUNT,
  createPostAlienEscapeRoute,
  getPostAlienAerialFormation,
  getPostAlienPhaseProgress,
  samplePostAlienEscapeRoute,
} from "../components/game/post-alien-escape";

describe("Patagonia post-alien escape sequence", () => {
  it("keeps the requested cinematic durations exact", () => {
    expect(POST_ALIEN_AIR_DURATION_MS).toBe(5000);
    expect(POST_ALIEN_DRIVE_DURATION_MS).toBe(6000);
    expect(POST_ALIEN_BOARDING_DURATION_MS).toBe(1450);
    expect(POST_ALIEN_FADE_DURATION_MS).toBe(1450);
    expect(POST_ALIEN_FADE_DRIVE_DISTANCE).toBe(12);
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

  const accessCenter = (z: number) =>
    Math.sin(z * 0.045) * 1.15 + Math.sin(z * 0.11) * 0.22
    + (z <= 0 && z >= -18 ? 3.4 * Math.sin(Math.PI * Math.max(0, Math.min(1, -z / 18))) ** 2 : 0);

  const createRoute = () =>
    createPostAlienEscapeRoute({
      startX: accessCenter(-48),
      startZ: -48,
      accessCenterAt: accessCenter,
      accessSurfaceYAt: () => 0.025,
      accessVehicleYAt: () => 0.025,
      highwayCenterAt: (z) => Math.sin((z - 260) * 0.023) * 1.7,
      highwaySurfaceYAt: (x, z) => 0.1 + Math.sin(z * 0.012) * 0.01 + x * 0.0002,
      highwayVehicleYAt: (_x, z) => -0.08 + Math.sin(z * 0.012) * 0.01,
      endZ: 128,
    });

  it("starts at the parked car, performs a continuous U-turn in the parking apron, and returns to the access road", () => {
    const route = createRoute();
    const start = samplePostAlienEscapeRoute(route, 0);
    const afterTurn = samplePostAlienEscapeRoute(route, 20);
    const accessExit = route.points.find((point) => Math.abs(point.z - 12) < 0.001);
    expect(start.x).toBeCloseTo(accessCenter(-48), 4);
    expect(start.z).toBeCloseTo(-48, 4);
    expect(Math.abs(afterTurn.x - start.x)).toBeGreaterThan(3.5);
    expect(accessExit).toBeDefined();
    expect(accessExit!.x).toBeCloseTo(accessCenter(12), 2);
    expect(route.points.every((point) => point.z > -60 && point.z < 130)).toBe(true);
    expect(route.totalDistance).toBeGreaterThan(160);
    expect(route.totalDistance).toBeLessThan(260);
  });

  it("never approaches the campground footbridge and continues along the original highway", () => {
    const route = createRoute();
    const minimumZ = Math.min(...route.points.map((point) => point.z));
    const maximumZ = Math.max(...route.points.map((point) => point.z));
    const bridgeLocalZ = -142;
    expect(minimumZ).toBeGreaterThan(bridgeLocalZ + 70);
    expect(maximumZ).toBeGreaterThan(120);
    const finalPoint = samplePostAlienEscapeRoute(route, route.totalDistance);
    expect(finalPoint.z).toBeCloseTo(128, 5);
    expect(finalPoint.asphaltBlend).toBe(1);
  });

  it("keeps vehicle heading aligned with the sampled route and the fade inside the road", () => {
    const route = createRoute();
    const start = samplePostAlienEscapeRoute(route, 0);
    const end = samplePostAlienEscapeRoute(route, route.totalDistance);
    const fadeStart = samplePostAlienEscapeRoute(route, route.totalDistance - POST_ALIEN_FADE_DRIVE_DISTANCE);
    expect(Math.abs(start.yaw)).toBeLessThan(0.2);
    expect(Math.abs(end.yaw - Math.PI)).toBeLessThan(0.2);
    expect(fadeStart.halfWidth).toBeGreaterThan(3);
    expect(fadeStart.asphaltBlend).toBe(1);
  });
});
