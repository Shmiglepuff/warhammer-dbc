console.log("Warhammer DBC | Загрузка системы...");

// Точка входа: модули регистрируют свои хуки в этом порядке.
// Заливка компендиумов (module/seed) грузит библиотеки лениво и только у ГМа.
import { installStaleChunkGuard } from "./module/helpers/chunk-guard.mjs";
installStaleChunkGuard();
import "./module/ui/themes.mjs";
import "./module/loyalists/corruption.mjs";
import "./module/loyalists/throne.mjs";
import "./module/boot/init.mjs";
import "./module/boot/notes.mjs";
import "./module/boot/vehicle-seats.mjs";
import "./module/boot/ui.mjs";
import "./module/boot/dice-tray.mjs";
import "./module/boot/tokens.mjs";
import "./module/seed/runner.mjs";
import "./module/boot/weapon-twins.mjs";
import "./module/boot/talent-hooks.mjs";
import "./module/nightlords/boot.mjs";
import "./module/necrons/boot.mjs";
import "./module/automation/init.mjs";
