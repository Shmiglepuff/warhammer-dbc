// module/apps/hacking/renderers-ritual.mjs
// Тонкий реэкспорт-фасад 4 механических, CLI и ритуальных рендереров из ./games/*.mjs.

export { mountDialsGame } from "./games/dials.mjs";
export { mountShellGame } from "./games/shell.mjs";
export { mountHardwareGame } from "./games/hardware.mjs";
export { mountLitanyGame } from "./games/litany.mjs";
