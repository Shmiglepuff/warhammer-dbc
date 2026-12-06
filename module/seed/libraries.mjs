// module/seed/libraries.mjs — ленивый агрегатор сидеров (загружается ТОЛЬКО динамически из runner.mjs у ГМа).
// Сохраняет точный канонический порядок регистрации всех 15 сидеров.
import { registerCoreItemSeeders } from "./libraries/items-core.mjs";
import { registerModAndTalentSeeders } from "./libraries/mods-talents.mjs";
import { registerNightlordsAndImplantSeeders } from "./libraries/nightlords-implants.mjs";
import { registerArsenalSeeder } from "./libraries/arsenal-equipment.mjs";
import { seedArsenalPowers, registerNavigatorPowersSeeder } from "./libraries/arsenal-powers.mjs";
import { registerActorSeeders } from "./libraries/actors.mjs";

registerCoreItemSeeders();
registerModAndTalentSeeders();
registerNightlordsAndImplantSeeders();
registerArsenalSeeder(seedArsenalPowers);
registerActorSeeders();
registerNavigatorPowersSeeder();
