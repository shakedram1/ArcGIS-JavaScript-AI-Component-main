import assert from "node:assert/strict";
import test from "node:test";
import {
  formatMapScale,
  liveMapScaleAfterZoom,
  nearestLiveMapScale,
  nextLiveMapScale,
  standardScaleAtLeast,
} from "./mapScale";

test("chooses the next standard scale that contains the polygon", () => {
  assert.equal(standardScaleAtLeast(4_800), 5_000);
  assert.equal(standardScaleAtLeast(9_000), 10_000);
  assert.equal(standardScaleAtLeast(10_500), 12_500);
  assert.equal(standardScaleAtLeast(15_001), 20_000);
});

test("snaps live zooms to the configured stops in the user's zoom direction", () => {
  const stops = [75_000, 50_000, 20_000, 10_000, 5_000, 2_000, 1_000, 500];
  assert.equal(nearestLiveMapScale(72_200), 75_000);
  assert.equal(nearestLiveMapScale(2_256), 2_000);
  assert.deepEqual(
    stops.slice(0, -1).map((scale) => nextLiveMapScale(scale, "in")),
    stops.slice(1),
  );
  assert.deepEqual(
    stops.slice(1).map((scale) => nextLiveMapScale(scale, "out")),
    stops.slice(0, -1),
  );
  assert.equal(nextLiveMapScale(75_000, "out"), 75_000);
  assert.equal(nextLiveMapScale(500, "in"), 500);
  assert.deepEqual(
    stops.slice(0, -1).map((scale) => liveMapScaleAfterZoom(scale - 1, scale)),
    stops.slice(1),
  );
  assert.equal(liveMapScaleAfterZoom(70_000, 75_000), 50_000);
  assert.equal(liveMapScaleAfterZoom(18_100, 20_000), 10_000);
  assert.equal(liveMapScaleAfterZoom(600, 1_000), 500);
  assert.equal(liveMapScaleAfterZoom(80_000, 75_000), 75_000);
});

test("steps from intermediate scales without skipping stops or reacting to roundoff", () => {
  const cases = [
    { scale: 70_000, zoomIn: 50_000, zoomOut: 75_000 },
    { scale: 40_000, zoomIn: 20_000, zoomOut: 50_000 },
    { scale: 700, zoomIn: 500, zoomOut: 1_000 },
    { scale: 50_000 + 1e-8, zoomIn: 20_000, zoomOut: 75_000 },
    { scale: 50_000 - 1e-8, zoomIn: 20_000, zoomOut: 75_000 },
  ];
  for (const { scale, zoomIn, zoomOut } of cases) {
    assert.equal(nextLiveMapScale(scale, "in"), zoomIn);
    assert.equal(nextLiveMapScale(scale, "out"), zoomOut);
  }
});

test("formats scale denominators with thousands separators", () => {
  assert.equal(formatMapScale(5_000), "1:5,000");
  assert.equal(formatMapScale(12_500), "1:12,500");
});
