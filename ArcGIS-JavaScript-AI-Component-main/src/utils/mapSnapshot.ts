import GroupLayer from "@arcgis/core/layers/GroupLayer";
import Layer from "@arcgis/core/layers/Layer";
import MapImageLayer from "@arcgis/core/layers/MapImageLayer";

interface ExportTarget {
  visible: boolean;
  minScale?: number;
  maxScale?: number;
  sublayers?: Iterable<ExportTarget> | null;
}

function enableForExport(target: ExportTarget): void {
  target.visible = true;
  if ("minScale" in target) target.minScale = 0;
  if ("maxScale" in target) target.maxScale = 0;
  for (const sublayer of target.sublayers ?? []) enableForExport(sublayer);
}

/** Copy the group tree for export without sharing visibility or scale settings with the live map. */
export function cloneGroupForExport(group: GroupLayer): GroupLayer {
  const layers = group.layers.toArray().map((layer) => {
    if (layer instanceof GroupLayer) return cloneGroupForExport(layer);
    if (layer instanceof MapImageLayer) {
      const copy = new MapImageLayer({
        id: layer.id,
        title: layer.title,
        url: layer.url,
        portalItem: layer.portalItem,
        opacity: layer.opacity,
        blendMode: layer.blendMode,
        effect: layer.effect,
        apiKey: layer.apiKey,
        customParameters: layer.customParameters ? { ...layer.customParameters } : null,
        gdbVersion: layer.gdbVersion,
        dpi: layer.dpi,
        imageFormat: layer.imageFormat,
        imageTransparency: layer.imageTransparency,
        imageMaxHeight: layer.imageMaxHeight,
        imageMaxWidth: layer.imageMaxWidth,
        timeExtent: layer.timeExtent?.clone() ?? null,
        timeOffset: layer.timeOffset ? { ...layer.timeOffset } : null,
        useViewTime: layer.useViewTime,
        refreshInterval: layer.refreshInterval,
        sublayers: layer.sublayers?.map((sublayer) => sublayer.clone()) ?? null,
      });
      enableForExport(copy);
      return copy;
    }
    if ("clone" in layer && typeof layer.clone === "function") {
      const copy = layer.clone();
      if (copy instanceof Layer) {
        enableForExport(copy);
        return copy;
      }
    }
    throw new Error(`לא ניתן להעתיק את השכבה לצילום: ${layer.title ?? layer.id}`);
  });
  return new GroupLayer({
    id: group.id,
    title: group.title,
    opacity: group.opacity,
    blendMode: group.blendMode,
    effect: group.effect,
    visibilityMode: "independent",
    visible: true,
    minScale: 0,
    maxScale: 0,
    layers,
  });
}
