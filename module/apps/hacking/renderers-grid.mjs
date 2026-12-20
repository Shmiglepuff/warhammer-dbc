// module/apps/hacking/renderers-grid.mjs
// Тонкий реэкспорт-фасад 4 пространственных, матричных и тайминг-рендереров из ./games/*.mjs.

export { mountMatrixGame } from "./games/matrix.mjs";
export { mountMazeGame } from "./games/maze.mjs";
export { mountSignalGame } from "./games/signal.mjs";
export { mountLockpickGame } from "./games/lockpick.mjs";
