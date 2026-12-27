// module/seed/libraries.mjs — ленивый агрегатор сидеров (загружается ТОЛЬКО динамически из runner.mjs у ГМа).
// Сохраняет точный канонический порядок регистрации сидеров.
import { registerCoreItemSeeders } from "./libraries/items-core.mjs";
import { registerModAndTalentSeeders } from "./libraries/mods-talents.mjs";
import { registerNightlordsAndImplantSeeders } from "./libraries/nightlords-implants.mjs";
import { registerNecronsSeeder } from "./libraries/necrons.mjs";
import { registerArsenalSeeder } from "./libraries/arsenal-equipment.mjs";
import { seedArsenalPowers, registerNavigatorPowersSeeder } from "./libraries/arsenal-powers.mjs";
import { registerActorSeeders } from "./libraries/actors.mjs";

registerCoreItemSeeders();
registerModAndTalentSeeders();
registerNightlordsAndImplantSeeders();
registerNecronsSeeder();
registerArsenalSeeder(seedArsenalPowers);
registerActorSeeders();
registerNavigatorPowersSeeder();

import { registerSeeder } from "./runner.mjs";
registerSeeder("void-edition", [
  "seed/libraries/void-adversaries.mjs", "constants/void-adversaries-data.mjs", "seed/void-squadron.mjs",
  "seed/libraries/void-rules-data.mjs", "seed/libraries/void-edition.mjs"
], async () => (await import("./libraries/void-edition.mjs")).seedVoidEdition());
