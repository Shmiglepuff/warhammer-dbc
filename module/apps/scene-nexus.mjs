// module/apps/scene-nexus.mjs
// Тонкий фасад окна «Нексус Сцен». Декомпозирован в module/apps/nexus/*.mjs.

export { execSceneTeleport } from "./nexus/teleport.mjs";
export { SceneNexus, openSceneNexus, refreshSceneNexus } from "./nexus/app.mjs";
