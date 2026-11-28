import assert from "node:assert/strict";
import test from "node:test";
import FeatureLayer from "@arcgis/core/layers/FeatureLayer";
import GroupLayer from "@arcgis/core/layers/GroupLayer";
import { cloneGroupForExport } from "./mapSnapshot";

test("export copies enable every nested layer without changing the source or its popup and record definition", () => {
  const feature = new FeatureLayer({
    id: "zones",
    url: "https://example.com/arcgis/rest/services/Planning/FeatureServer/0",
    visible: false,
    minScale: 2000,
    maxScale: 1000,
    definitionExpression: "TYPE = 1",
    popupTemplate: { title: "{NAME}", content: "Saved map popup" },
  });
  const nested = new GroupLayer({ visible: false, layers: [feature] });
  const group = new GroupLayer({
    id: "planning",
    visible: false,
    opacity: 0.7,
    minScale: 3000,
    visibilityMode: "exclusive",
    layers: [nested],
  });
  const sourceVisibility = [group, nested, feature].map((layer) => layer.visible);
  const copy = cloneGroupForExport(group);
  const copiedNested = copy.layers.getItemAt(0);
  assert.ok(copiedNested instanceof GroupLayer);
  const copiedFeature = copiedNested.layers.getItemAt(0);
  assert.ok(copiedFeature instanceof FeatureLayer);

  assert.notEqual(copy, group);
  assert.notEqual(copiedNested, nested);
  assert.notEqual(copiedFeature, feature);
  assert.equal(copy.opacity, group.opacity);
  assert.equal(copy.visibilityMode, "independent");
  for (const layer of [copy, copiedNested, copiedFeature]) {
    assert.equal(layer.visible, true);
    assert.equal(layer.minScale, 0);
    assert.equal(layer.maxScale, 0);
  }
  assert.equal(copiedFeature.definitionExpression, feature.definitionExpression);
  assert.deepEqual(copiedFeature.popupTemplate?.toJSON(), feature.popupTemplate?.toJSON());
  copy.visible = false;
  copiedFeature.visible = false;
  assert.deepEqual([group, nested, feature].map((layer) => layer.visible), sourceVisibility);
  assert.equal(group.minScale, 3000);
  assert.equal(feature.minScale, 2000);
  assert.equal(feature.maxScale, 1000);
  assert.equal(group.visibilityMode, "exclusive");
  copy.destroy();
  group.destroy();
});
