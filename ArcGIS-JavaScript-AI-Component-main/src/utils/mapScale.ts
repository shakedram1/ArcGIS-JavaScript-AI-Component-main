export const DEFAULT_LIVE_MAP_SCALE = 75_000;
export const MIN_LIVE_MAP_SCALE = 500;
export const MAX_LIVE_MAP_SCALE = 75_000;

const EXPORT_STANDARD_SCALES = [
  5_000,
  10_000,
  12_500,
  15_000,
  20_000,
  25_000,
  50_000,
  100_000,
  250_000,
  500_000,
  1_000_000,
  2_500_000,
  5_000_000,
  10_000_000,
  25_000_000,
  50_000_000,
  100_000_000,
];

const LIVE_MAP_SCALE_STOPS = [
  MIN_LIVE_MAP_SCALE,
  1_000,
  2_000,
  5_000,
  10_000,
  20_000,
  50_000,
  MAX_LIVE_MAP_SCALE,
];

export function standardScaleAtLeast(scale: number): number {
  if (!Number.isFinite(scale) || scale <= 0) {
    throw new RangeError("Map scale must be a positive finite number.");
  }

  const requiredScale = Math.max(5_000, Math.ceil(scale));
  return EXPORT_STANDARD_SCALES.find((standardScale) => standardScale >= requiredScale)
    ?? Math.ceil(requiredScale / 1_000_000) * 1_000_000;
}

export function nearestLiveMapScale(scale: number): number {
  if (!Number.isFinite(scale) || scale <= 0) {
    throw new RangeError("Map scale must be a positive finite number.");
  }

  return LIVE_MAP_SCALE_STOPS.reduce((nearest, candidate) =>
    Math.abs(candidate - scale) < Math.abs(nearest - scale) ? candidate : nearest,
  );
}

export function nextLiveMapScale(scale: number, direction: "in" | "out"): number {
  const currentScale = nearestLiveMapScale(scale);
  const currentIndex = LIVE_MAP_SCALE_STOPS.indexOf(currentScale);
  const nextIndex = direction === "in"
    ? Math.max(0, currentIndex - 1)
    : Math.min(LIVE_MAP_SCALE_STOPS.length - 1, currentIndex + 1);
  return LIVE_MAP_SCALE_STOPS[nextIndex];
}

export function liveMapScaleAfterZoom(scale: number, previousScale: number | null): number {
  if (!Number.isFinite(scale) || scale <= 0) {
    throw new RangeError("Map scale must be a positive finite number.");
  }
  if (previousScale === null) return nearestLiveMapScale(scale);
  if (scale === previousScale) return previousScale;

  const nextLevels = LIVE_MAP_SCALE_STOPS.filter((candidate) =>
    scale < previousScale ? candidate < previousScale : candidate > previousScale,
  );
  if (nextLevels.length === 0) return previousScale;

  return nextLevels.reduce((nearest, candidate) =>
    Math.abs(candidate - scale) < Math.abs(nearest - scale) ? candidate : nearest,
  );
}

export function formatMapScale(scale: number): string {
  const denominator = Math.round(scale / 100) * 100 || Math.round(scale);
  return `1:${denominator.toLocaleString("en-US")}`;
}
