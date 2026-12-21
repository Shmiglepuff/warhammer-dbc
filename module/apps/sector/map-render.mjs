// module/apps/sector/map-render.mjs
// Тонкий фасад рендера карты сектора, 3D-гололита, оррерия системы, хрома и камеры.

export { svgScale, svgPoint } from "./map-backdrop.mjs";
export { COMPASS_TICKS_PATH } from "./map-cam3d.mjs";

export {
  cancelViewAnim, setView, centerOn, animateView, scheduleMap,
  enterSystem, exitSystem, isLayerTransitioning, svFit, applyCam, renderSystemLayer, svZoom, wakeSystem2DPings,
  renderActiveMap as renderMap, drawActiveDraft as drawDraft,
  stopSystem3D, system3DFit, system3DZoom, system3DToggleTilt, system3DFocusBody
} from "./map-camera.mjs";

export {
  isHololithMode, pauseHololith, holoFit, holoZoomBy, holoToggleTilt, holoSetCameraPreset, holoAlignNorth, holoResetPose,
  holoTogglePause, holoExportPng, holoSetVisualPreview, holoInvalidateVisual, holoSetZoneDensityPreview, holoSetDragPreview, holoWake
} from "./map-hololith.mjs";

export { hydrateDossierPlanets3D, disposeDossierPlanets3D } from "./planet-3d.mjs";
export { renderArchiveIndex } from "./archive-index.mjs";

export {
  renderOverlays, renderPlayerViewBanner, renderEraBar, renderRulerBanner, renderHead,
  renderTools, toolHint, renderCartouche, renderFleetHelm, renderLegend
} from "./map-chrome.mjs";
