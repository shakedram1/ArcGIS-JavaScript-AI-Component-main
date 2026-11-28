import assert from "node:assert/strict";
import test from "node:test";
import GroupLayer from "@arcgis/core/layers/GroupLayer";
import FeatureLayer from "@arcgis/core/layers/FeatureLayer";
import { captureLayerVisibility, restoreLayerVisibility } from "./layerVisibility";

test("reset restores nested initial visibility without recapturing user changes", () => {
  const sublayer = { visible: false };
  const service = { visible: true, sublayers: [sublayer] };
  const group = { visible: false, layers: [service] };
  const initial = captureLayerVisibility([group]);
  group.visible = true;
  service.visible = false;
  sublayer.visible = true;
  restoreLayerVisibility(initial);
  assert.deepEqual([group.visible, service.visible, sublayer.visible], [false, true, false]);
  sublayer.visible = true;
  restoreLayerVisibility(initial);
  assert.equal(sublayer.visible, false);
});

test("reset restores the selected child of an exclusive group", () => {
  const first = new FeatureLayer({ visible: true });
  const second = new FeatureLayer({ visible: false });
  const group = new GroupLayer({ visibilityMode: "exclusive", layers: [first, second] });
  const initial = captureLayerVisibility([group]);
  second.visible = true;
  restoreLayerVisibility(initial);
  assert.equal(first.visible, true);
  assert.equal(second.visible, false);
  group.destroy();
});
