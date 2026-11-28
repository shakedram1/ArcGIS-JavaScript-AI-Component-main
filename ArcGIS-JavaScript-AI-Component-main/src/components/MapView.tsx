import React, { useEffect } from "react";
import * as reactiveUtils from "@arcgis/core/core/reactiveUtils.js";
import type { ViewMouseWheelEvent } from "@arcgis/core/views/input/types.js";
import { makeMapPopupDraggable } from "../utils/mapPopup";
import {
  DEFAULT_LIVE_MAP_SCALE,
  formatMapScale,
  liveMapScaleAfterZoom,
  nearestLiveMapScale,
  nextLiveMapScale,
} from "../utils/mapScale";

interface MapViewProps {
  webMapId: string;
  mapElementRef: React.RefObject<HTMLElement & Record<string, unknown>>;
  homeElementRef: React.RefObject<HTMLElement & Record<string, unknown>>;
  onTogglePdf: () => void; // nb_changed 2026-11-16: opens/closes the TA5500 PDF viewer window
  onResetLayerVisibility: () => void;
  canResetLayerVisibility: boolean;
  children?: React.ReactNode;
}

/**
 * Renders the arcgis-map element with its default widget slots.
 * Also manages mutual-exclusion between the expand widgets so that
 * opening one automatically collapses the others.
 */
export function MapView({ webMapId, mapElementRef, homeElementRef, onTogglePdf, onResetLayerVisibility, canResetLayerVisibility, children }: MapViewProps) { // nb_changed 2026-11-16: + onTogglePdf
  const [scale, setScale] = React.useState<number | null>(null);
  const layersExpandRef = React.useRef<HTMLElement & { expanded?: boolean }>(null);
  const basemapExpandRef = React.useRef<HTMLElement & { expanded?: boolean }>(null);
  const legendExpandRef = React.useRef<HTMLElement & { expanded?: boolean }>(null);
  const distanceExpandRef = React.useRef<HTMLElement & { expanded?: boolean }>(null);
  const areaExpandRef = React.useRef<HTMLElement & { expanded?: boolean }>(null);

  const zoomToAdjacentScale = (
    direction: "in" | "out",
    anchorScreenPoint?: { x: number; y: number },
  ) => {
    const view = (mapElementRef.current as any)?.view;
    const currentScale = Number(view?.scale);
    if (!view || !Number.isFinite(currentScale) || currentScale <= 0) return;

    const targetScale = nextLiveMapScale(currentScale, direction);
    if (Math.abs(currentScale - targetScale) < 1) return;

    let targetCenter = view.center;
    if (anchorScreenPoint && targetCenter) {
      const anchorPoint = view.toMap(anchorScreenPoint);
      if (anchorPoint) {
        const scaleRatio = targetScale / currentScale;
        targetCenter = targetCenter.clone();
        targetCenter.x = anchorPoint.x - (anchorPoint.x - view.center.x) * scaleRatio;
        targetCenter.y = anchorPoint.y - (anchorPoint.y - view.center.y) * scaleRatio;
      }
    }

    void view.goTo(
      { center: targetCenter, scale: targetScale },
      { animate: true, duration: 300 },
    ).catch((error: unknown) => {
      if (error instanceof Error && error.name === "AbortError") return;
      console.error("Failed to zoom the map to a standard scale:", error);
    });
  };

  // Collapse sibling expands when one opens
  useEffect(() => {
    const expandEls = [
      layersExpandRef.current,
      basemapExpandRef.current,
      legendExpandRef.current,
      distanceExpandRef.current,
      areaExpandRef.current,
    ];
    const cleanups: (() => void)[] = [];

    expandEls.forEach((el, i) => {
      if (!el) return;
      const others = expandEls.filter((_, j) => j !== i);
      const handler = (event: Event) => {
        const e = event as CustomEvent<{ name: string }>;
        if (e.detail?.name === "expanded" && el.expanded) {
          others.forEach((other) => {
            if (other) other.expanded = false;
          });
        }
      };
      el.addEventListener("arcgisPropertyChange", handler);
      cleanups.push(() => el.removeEventListener("arcgisPropertyChange", handler));
    });

    return () => cleanups.forEach((fn) => fn());
  }, [webMapId]);

  useEffect(() => {
    setScale(null);
    const mapElement = mapElementRef.current;
    if (!mapElement) return;

    let connectedView: any = null;
    let scaleHandle: { remove: () => void } | null = null;
    let stationaryHandle: { remove: () => void } | null = null;
    let interactingHandle: { remove: () => void } | null = null;
    let wheelHandle: { remove: () => void } | null = null;
    let popupCleanup: (() => void) | null = null;
    const clearWatches = () => {
      scaleHandle?.remove();
      stationaryHandle?.remove();
      interactingHandle?.remove();
      wheelHandle?.remove();
      popupCleanup?.();
      scaleHandle = null;
      stationaryHandle = null;
      interactingHandle = null;
      wheelHandle = null;
      popupCleanup = null;
      connectedView = null;
    };

    const updateScaleWatch = () => {
      const view = (mapElement as any).view;
      if (!view?.constraints || typeof view.goTo !== "function") {
        clearWatches();
        setScale(null);
        return;
      }
      if (view === connectedView) return;
      clearWatches();
      connectedView = view;
      view.constraints.snapToZoom = false;
      popupCleanup = makeMapPopupDraggable(view, mapElement);

      let lastStandardScale = DEFAULT_LIVE_MAP_SCALE;
      let userInteracted = false;
      let snapInFlight = false;
      wheelHandle = view.on("mouse-wheel", (event: ViewMouseWheelEvent) => {
        event.stopPropagation();
        if (event.deltaY === 0) return;
        zoomToAdjacentScale(event.deltaY < 0 ? "in" : "out", { x: event.x, y: event.y });
      });
      const updateScale = () => {
        const nextScale = Number(view.scale);
        setScale(Number.isFinite(nextScale) && nextScale > 0 ? nextScale : null);
      };
      const snapWhenStationary = () => {
        if (!view.stationary || snapInFlight) return;
        const currentScale = Number(view.scale);
        if (!Number.isFinite(currentScale) || currentScale <= 0) return;

        if (!userInteracted) {
          lastStandardScale = nearestLiveMapScale(currentScale);
          return;
        }

        const targetScale = liveMapScaleAfterZoom(currentScale, lastStandardScale);
        userInteracted = false;
        if (Math.abs(currentScale - targetScale) < 1) {
          lastStandardScale = targetScale;
          return;
        }

        snapInFlight = true;
        void view.goTo(
          { center: view.center, scale: targetScale },
          { animate: true, duration: 300 },
        ).then(
          () => {
            lastStandardScale = targetScale;
            snapInFlight = false;
          },
          (error: unknown) => {
            snapInFlight = false;
            if (error instanceof Error && error.name === "AbortError") return;
            console.error("Failed to snap the map to a standard scale:", error);
          },
        );
      };

      scaleHandle = reactiveUtils.watch(() => view.scale, () => {
        updateScale();
        snapWhenStationary();
      });
      stationaryHandle = reactiveUtils.watch(
        () => view.stationary,
        (stationary) => {
          if (stationary) snapWhenStationary();
        },
      );
      interactingHandle = reactiveUtils.watch(
        () => view.interacting,
        (interacting) => {
          if (interacting) userInteracted = true;
        },
      );
      updateScale();
      snapWhenStationary();
    };

    mapElement.addEventListener("arcgisViewReadyChange", updateScaleWatch);
    updateScaleWatch();
    return () => {
      mapElement.removeEventListener("arcgisViewReadyChange", updateScaleWatch);
      clearWatches();
    };
  }, [webMapId, mapElementRef]);

  return (
    <arcgis-map
      key={webMapId || "empty-webmap"}
      ref={mapElementRef as React.Ref<any>}
      id="main-map"
      className="ds-map"
    >
      <div className="map-zoom-controls" slot="top-left" role="group" aria-label="בקרת זום במפה">
        <button
          type="button"
          className="map-zoom-button"
          aria-label="זום פנימה"
          title="זום פנימה"
          disabled={scale === null || nextLiveMapScale(scale, "in") === nearestLiveMapScale(scale)}
          onClick={() => zoomToAdjacentScale("in")}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true">
            <path d="M5 12h14M12 5v14" />
          </svg>
        </button>
        <button
          type="button"
          className="map-zoom-button"
          aria-label="זום החוצה"
          title="זום החוצה"
          disabled={scale === null || nextLiveMapScale(scale, "out") === nearestLiveMapScale(scale)}
          onClick={() => zoomToAdjacentScale("out")}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true">
            <path d="M5 12h14" />
          </svg>
        </button>
      </div>
      <arcgis-home ref={homeElementRef as React.Ref<any>} slot="top-left" />
      <arcgis-expand
        ref={layersExpandRef as React.Ref<any>}
        slot="top-left"
        expand-icon="layers"
        collapse-icon="x"
        expand-tooltip="שכבות"
        collapse-tooltip="שכבות"
      >
        <arcgis-layer-list />
      </arcgis-expand>
      <div slot="top-left" className="pdf-toggle">
        <calcite-action
          icon="reset"
          text="החזרת נראות השכבות למצב ההתחלתי"
          title="החזרת נראות השכבות למצב ההתחלתי"
          disabled={!canResetLayerVisibility ? true : undefined}
          onClick={onResetLayerVisibility}
        />
      </div>
      <arcgis-expand
        ref={legendExpandRef as React.Ref<any>}
        slot="top-left"
        expand-icon="legend"
        collapse-icon="x"
        expand-tooltip="מקרא"
        collapse-tooltip="מקרא"
      >
        <arcgis-legend />
      </arcgis-expand>
      <arcgis-expand
        ref={basemapExpandRef as React.Ref<any>}
        slot="top-left"
        expand-icon="basemap"
        collapse-icon="x"
        expand-tooltip="מפת בסיס"
        collapse-tooltip="מפת בסיס"
      >
        <arcgis-basemap-gallery />
      </arcgis-expand>
      {/* nb_changed 2026-11-16: map button (top-left widget column) that opens/closes the TA5500 PDF viewer window.
          arcgis-placement is not available in this SDK version, so a plain slotted element carries the button. */}
      <div slot="top-left" className="pdf-toggle">
        <calcite-action
          text="הוראות תכנית המתאר"
          title="הוראות תכנית המתאר"
          onClick={onTogglePdf}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true">
            <path d="M4.5 2.5h11l4 4v15h-15zM15.5 2.5v4h4" />
            <path d="M7.5 10h9M7.5 13.5h9M7.5 17h9" />
          </svg>
        </calcite-action>
      </div>
      {scale !== null && <div slot="bottom-left" className="map-scale-label">{formatMapScale(scale)}</div>}
      {children}
      <arcgis-expand
        ref={distanceExpandRef as React.Ref<any>}
        slot="top-left"
        expand-icon="measure-line"
        collapse-icon="x"
        expand-tooltip="מדידת מרחק"
        collapse-tooltip="מדידת מרחק"
      >
        <arcgis-distance-measurement-2d unit="metric" />
      </arcgis-expand>
      <arcgis-expand
        ref={areaExpandRef as React.Ref<any>}
        slot="top-left"
        expand-icon="measure-area"
        collapse-icon="x"
        expand-tooltip="מדידת שטח"
        collapse-tooltip="מדידת שטח"
      >
        <arcgis-area-measurement-2d unit="metric" />
      </arcgis-expand>
    </arcgis-map>
  );
}
