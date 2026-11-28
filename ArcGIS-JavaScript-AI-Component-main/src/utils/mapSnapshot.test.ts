import assert from "node:assert/strict";
import test from "node:test";
import FeatureLayer from "@arcgis/core/layers/FeatureLayer";
import GroupLayer from "@arcgis/core/layers/GroupLayer";
import MapImageLayer from "@arcgis/core/layers/MapImageLayer";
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

test("export copies enable nested map-service sublayers without changing authored source settings", () => {
  const service = new MapImageLayer({
    url: "https://example.com/arcgis/rest/services/Planning/MapServer",
    visible: false,
    opacity: 0.7,
    blendMode: "multiply",
    customParameters: { mode: "planning" },
    minScale: 12000,
    maxScale: 4000,
    sublayers: [{
      id: 0,
      visible: false,
      minScale: 2000,
      maxScale: 1000,
      sublayers: [{
        id: 1,
        visible: false,
        minScale: 1500,
        maxScale: 500,
        definitionExpression: "TYPE = 1",
        popupTemplate: { title: "{NAME}", content: "Saved service popup" },
      }],
    }],
  });
  const group = new GroupLayer({ layers: [service] });
  const source = [service, ...service.allSublayers.toArray()];
  const savedSettings = source.map((layer) => [layer.visible, layer.minScale, layer.maxScale]);
  const copy = cloneGroupForExport(group);
  const copiedService = copy.layers.getItemAt(0);
  assert.ok(copiedService instanceof MapImageLayer);
  assert.equal(copiedService.opacity, service.opacity);
  assert.equal(copiedService.blendMode, service.blendMode);
  assert.deepEqual(copiedService.customParameters, service.customParameters);
  const copiedSublayers = copiedService.allSublayers.toArray();
  assert.equal(copiedSublayers.length, 2);
  for (const layer of [copiedService, ...copiedSublayers]) {
    assert.equal(layer.visible, true);
    assert.equal(layer.minScale, 0);
    assert.equal(layer.maxScale, 0);
    assert.ok(!source.includes(layer));
  }
  const copiedLeaf = copiedSublayers.find((layer) => layer.id === 1)!;
  const sourceLeaf = service.allSublayers.find((layer) => layer.id === 1)!;
  assert.equal(copiedLeaf.definitionExpression, sourceLeaf.definitionExpression);
  assert.deepEqual(copiedLeaf.popupTemplate?.toJSON(), sourceLeaf.popupTemplate?.toJSON());
  assert.deepEqual(source.map((layer) => [layer.visible, layer.minScale, layer.maxScale]), savedSettings);
  copy.destroy();
  group.destroy();
});
