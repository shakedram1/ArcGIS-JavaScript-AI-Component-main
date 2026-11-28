interface VisibilityTarget {
  visible: boolean;
  layers?: Iterable<VisibilityTarget> | null;
  sublayers?: Iterable<VisibilityTarget> | null;
}

export function captureLayerVisibility(layers: Iterable<VisibilityTarget>): Map<VisibilityTarget, boolean> {
  const visibility = new Map<VisibilityTarget, boolean>();
  const visit = (targets: Iterable<VisibilityTarget>) => {
    for (const target of targets) {
      visibility.set(target, target.visible);
      if (target.layers) visit(target.layers);
      if (target.sublayers) visit(target.sublayers);
    }
  };
  visit(layers);
  return visibility;
}

export function restoreLayerVisibility(visibility: ReadonlyMap<VisibilityTarget, boolean>): void {
  // Disable first so exclusive groups end with their originally selected child.
  for (const [target, visible] of visibility) {
    if (!visible) target.visible = false;
  }
  for (const [target, visible] of visibility) {
    if (visible) target.visible = true;
  }
}
