// module/seed/libraries/mods-talents.mjs — сидеры модификаций брони/оружия и талантов.
import { registerSeeder, seedMode } from "../runner.mjs";
import { CATALOG_WATCH_FILES, seedLog, _unlockPack, _fillModLibrary, _batchUpdate } from "./common.mjs";

export function registerModAndTalentSeeders() {
  // ─── Автозаполнение библиотек модификаций брони и оружия ────────────────────
  registerSeeder("armor-mods+weapon-mods", ["armor-mods-library.mjs", "weapon-mods-library.mjs", "aeldari-gear-ext.mjs", "death-cult.mjs", "mechanicum-arsenal.mjs", ...CATALOG_WATCH_FILES], async () => {
    const { ARMOR_MODS_LIBRARY } = await import("../../constants/armor-mods-library.mjs");
    const { WEAPON_MODS_LIBRARY } = await import("../../constants/weapon-mods-library.mjs");
    if (!game.user.isGM) return;
    await _fillModLibrary("warhammer-dbc.armor-mods",  ARMOR_MODS_LIBRARY, { pruneDuplicates: true });
    await _fillModLibrary("warhammer-dbc.weapon-mods", WEAPON_MODS_LIBRARY, { pruneDuplicates: true });
  });

  // ─── Автозаполнение библиотеки Талантов (папки = функциональные группы) ─────
  registerSeeder("talents", ["nightlords-data.mjs", "nightlords-library.mjs", "elite-archetypes.mjs", "constants/elites/zagonshchik.mjs", "constants/elites/cold-trader.mjs", "constants/elites/death-cult-assassin.mjs", "elite-archetypes-aeldari.mjs", "possession.mjs", "talents-library.mjs", "aeldari-paths-ext.mjs", "aeldari-talents-ext.mjs", "toad-extra.mjs", "loyalists.mjs", "data/libraries/loyalists.json", "imperial-faith.mjs", ...CATALOG_WATCH_FILES], async () => {
    const { ELITE_TALENTS_LIBRARY } = await import("../../constants/elite-archetypes.mjs");
    const { POSSESSION_LIBRARY } = await import("../../constants/possession.mjs");
    const { TALENT_LIBRARY } = await import("../../constants/talents-library.mjs");
    const { LOYALIST_TALENTS_LIBRARY, LOYALIST_PRAYERS_LIBRARY } = await import("../../constants/loyalists.mjs");
    if (!game.user.isGM) return;
    await _fillModLibrary("warhammer-dbc.talents", TALENT_LIBRARY);
    await _fillModLibrary("warhammer-dbc.talents", [...LOYALIST_TALENTS_LIBRARY, ...LOYALIST_PRAYERS_LIBRARY]);
    // Таланты и Дары Одержимого (папка «Таланты одержимых»).
    await _fillModLibrary("warhammer-dbc.talents", POSSESSION_LIBRARY);
    // Дополнительные Таланты Элитных Архетипов (папка «Элитные архетипы»).
    await _fillModLibrary("warhammer-dbc.talents", ELITE_TALENTS_LIBRARY);

    // Миграция уже созданных талантов (только при sync)
    if (seedMode.sync) try {
      const pack = game.packs.get("warhammer-dbc.talents");
      if (pack) {
        await _unlockPack(pack);
        const docs = await pack.getDocuments();
        const updates = docs
          .filter(d => d.type === "talent" && !d.system.benefit && d.system.description)
          .map(d => ({ _id: d.id, "system.benefit": d.system.description, "system.description": "" }));
        if (updates.length) {
          await _batchUpdate(Item, updates, pack);
          seedMode.changed += updates.length;
          seedLog(`Warhammer DBC | Таланты: перенесено описаний в «ЧТО ДАЁТ»: ${updates.length}.`);
        }
      }
    } catch (e) { console.error("Warhammer DBC | Миграция талантов (benefit) не удалась:", e); }
  });
}
