export const CAMPING_DAWN_DURATION_MS = 5 * 60 * 1000;
export const CAMPING_DAWN_FINAL_NIGHT_PROGRESS = 0.36;

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));
const smooth01 = (value: number) => {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
};

/** Returns a smooth 0..1 transition, or zero until the exterior exit is triggered. */
export function getCampingDawnProgress(startedAt: number, now: number) {
  if (!Number.isFinite(startedAt) || startedAt <= 0 || !Number.isFinite(now)) return 0;
  return smooth01((now - startedAt) / CAMPING_DAWN_DURATION_MS);
}

/** Keeps the scene in golden-hour lighting instead of ever reaching full daylight. */
export function getCampingDawnNightProgress(dawnProgress: number) {
  const progress = clamp01(Number.isFinite(dawnProgress) ? dawnProgress : 0);
  return 1 - (1 - CAMPING_DAWN_FINAL_NIGHT_PROGRESS) * progress;
}

/** Strong early auroras that recede slowly, leaving a faint trace at the end. */
export function getCampingAuroraOpacity(dawnProgress: number) {
  const progress = clamp01(Number.isFinite(dawnProgress) ? dawnProgress : 0);
  const fade = smooth01((progress - 0.58) / 0.42);
  return 0.035 + 0.83 * (1 - fade);
}

/** Existing Piltriquitrón-aligned sun path, constrained below the summit silhouette. */
export function getCampingSunAbovePeakOffset(nightProgress: number) {
  const night = clamp01(Number.isFinite(nightProgress) ? nightProgress : 1);
  return 55 - 170 * night;
}
