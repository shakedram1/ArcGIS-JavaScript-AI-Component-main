import * as reactiveUtils from "@arcgis/core/core/reactiveUtils.js";
import type MapView from "@arcgis/core/views/MapView";

/** Keep the native popup content and actions, but detach its placement from the selected geometry. */
export function makeMapPopupDraggable(view: MapView, mapElement: HTMLElement): () => void {
  const style = document.createElement("style");
  const header = mapElement.ownerDocument.querySelector<HTMLElement>(".ds-header");
  const headerBottom = () => header?.getBoundingClientRect().bottom ?? 0;
  const updateClearance = () => {
    const inset = Math.max(0, headerBottom() - mapElement.getBoundingClientRect().top);
    style.textContent = `
      .map-popup-draggable .esri-popup__main-container { margin-block-start: ${inset}px; }
      .map-popup-draggable .esri-features__heading,
      .map-popup-draggable .esri-features__header {
        cursor: grab;
        touch-action: none;
        user-select: none;
      }
      .map-popup-dragging .esri-features__heading,
      .map-popup-dragging .esri-features__header { cursor: grabbing; }
    `;
  };
  updateClearance();
  (mapElement.shadowRoot ?? mapElement).appendChild(style);
  const resizeObserver = new ResizeObserver(updateClearance);
  resizeObserver.observe(mapElement);
  if (header) resizeObserver.observe(header);
  let disconnect = () => {};
  const handle = reactiveUtils.watch(
    () => view.popup?.container,
    (container) => {
      disconnect();
      disconnect = () => {};
      const popup = view.popup;
      if (!popup || !(container instanceof HTMLElement)) return;

      const savedDockOptions = popup.dockOptions;
      const savedDockEnabled = popup.dockEnabled;
      popup.dockOptions = { position: "top-right", buttonEnabled: false, breakpoint: false };
      popup.dockEnabled = true;
      container.classList.add("map-popup-draggable");
      let drag: {
        pointerId: number;
        x: number;
        y: number;
        rect: DOMRect;
        offset: { x: number; y: number };
        panel: HTMLElement;
      } | null = null;

      const endDrag = () => {
        if (drag && container.hasPointerCapture(drag.pointerId)) {
          container.releasePointerCapture(drag.pointerId);
        }
        drag = null;
        container.classList.remove("map-popup-dragging");
      };
      const onPointerDown = (event: PointerEvent) => {
        if (event.button !== 0 || !event.isPrimary) return;
        const path = event.composedPath().filter((node): node is HTMLElement => node instanceof HTMLElement);
        if (!path.some((node) => node.matches(".esri-features__heading, .esri-features__header"))) return;
        if (path.some((node) => node.matches("button, calcite-action, a, input, select, textarea"))) return;
        const panel = container.querySelector<HTMLElement>(".esri-popup__main-container");
        if (!panel) return;
        event.preventDefault();
        event.stopPropagation();
        const [offsetX = 0, offsetY = 0] = panel.style.translate
          ? panel.style.translate.split(" ").map(Number.parseFloat)
          : [];
        drag = {
          pointerId: event.pointerId,
          x: event.clientX,
          y: event.clientY,
          rect: panel.getBoundingClientRect(),
          offset: { x: offsetX, y: offsetY },
          panel,
        };
        container.setPointerCapture(event.pointerId);
        container.classList.add("map-popup-dragging");
      };
      const onPointerMove = (event: PointerEvent) => {
        if (!drag || event.pointerId !== drag.pointerId) return;
        event.preventDefault();
        event.stopPropagation();
        const { width, height } = drag.panel.getBoundingClientRect();
        const left = Math.max(0, Math.min(
          drag.rect.left + event.clientX - drag.x,
          Math.max(0, window.innerWidth - width),
        ));
        const top = Math.max(headerBottom() + 12, Math.min(
          drag.rect.top + event.clientY - drag.y,
          Math.max(0, window.innerHeight - height),
        ));
        const x = drag.offset.x + left - drag.rect.left;
        const y = drag.offset.y + top - drag.rect.top;
        drag.panel.style.translate = `${x}px ${y}px`;
      };
      container.addEventListener("pointerdown", onPointerDown, true);
      container.addEventListener("pointermove", onPointerMove, true);
      container.addEventListener("pointerup", endDrag, true);
      container.addEventListener("pointercancel", endDrag, true);
      container.addEventListener("lostpointercapture", endDrag, true);
      disconnect = () => {
        endDrag();
        container.removeEventListener("pointerdown", onPointerDown, true);
        container.removeEventListener("pointermove", onPointerMove, true);
        container.removeEventListener("pointerup", endDrag, true);
        container.removeEventListener("pointercancel", endDrag, true);
        container.removeEventListener("lostpointercapture", endDrag, true);
        container.classList.remove("map-popup-draggable");
        container.querySelector<HTMLElement>(".esri-popup__main-container")?.style.removeProperty("translate");
        popup.dockOptions = savedDockOptions;
        popup.dockEnabled = savedDockEnabled;
      };
    },
    { initial: true },
  );
  return () => {
    handle.remove();
    disconnect();
    resizeObserver.disconnect();
    style.remove();
  };
}
