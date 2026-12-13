// module/apps/sector/map-render.mjs
// Тонкий фасад рендера SVG-карты, хрома, подложки и камеры картографа сектора.

export { svgScale, svgPoint } from "./map-backdrop.mjs";

export {
  cancelViewAnim,
  setView,
  centerOn,
  animateView,
  scheduleMap,
  enterSystem,
  exitSystem,
  svFit,
  applyCam,
  renderSystemLayer,
  svZoom
} from "./map-camera.mjs";

export {
  renderOverlays,
  renderRulerBanner,
  renderHead,
  renderTools,
  toolHint,
  renderCartouche,
  renderFleetHelm,
  renderLegend
} from "./map-chrome.mjs";

export {
  renderMap,
  drawDraft
} from "./map-svg.mjs";
