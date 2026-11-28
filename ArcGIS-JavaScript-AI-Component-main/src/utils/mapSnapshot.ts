import GroupLayer from "@arcgis/core/layers/GroupLayer";
import Layer from "@arcgis/core/layers/Layer";

/** Copy the group tree for export without sharing visibility or scale settings with the live map. */
export function cloneGroupForExport(group: GroupLayer): GroupLayer {
  const layers = group.layers.toArray().map((layer) => {
    if (layer instanceof GroupLayer) return cloneGroupForExport(layer);
    if ("clone" in layer && typeof layer.clone === "function") {
      const copy = layer.clone();
      if (copy instanceof Layer) {
        copy.visible = true;
        if ("minScale" in copy) copy.minScale = 0;
        if ("maxScale" in copy) copy.maxScale = 0;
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
