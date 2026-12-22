// В старой схеме эти эффекты отбрасывались при записи. Переносим только
// новые поля стандартных модификаций, сохраняя редакторские правки ГМа.
import { COMBAT_ITEM_DEFAULTS } from "../data/defaults/items-combat.mjs";
import { ARMOR_MODS_LIBRARY } from "../constants/armor-mods-library.mjs";
import { WEAPON_MODS_LIBRARY } from "../constants/weapon-mods-library.mjs";
import { _matchesWantPath } from "./libraries/pack-ops.mjs";
import { withUnlockedPack } from "./runner.mjs";

const effects = {
  weaponMod: [
    "avgDamage", "defensiveDomeShield", "extraSwiftHit", "galateaForce",
    "ignoreDarknessAim", "ignoreLongRangeAim", "ignoreSmokeAim", "ignoreSpeedAim",
    "noForcePen", "painBonusOnPain", "painOnPierced", "painOnPiercedLiving",
    "powerFieldChance", "resonanceDouble", "safeGuardArmAp", "shieldDeflector",
    "shockingPenPerMono", "sightsWithoutAim", "stealthPenalty"
  ],
  armorMod: [
    "ablativeAp", "chaosMod", "extraRuneSlot", "grantsPhase", "headAimMod",
    "jointAimMod", "patron", "sealRetainOnPierce", "sleepInArmor", "spikedArmor"
  ]
};

export async function restoreModEffects() {
  let changed = 0;
  for (const [id, library] of [["weapon-mods", WEAPON_MODS_LIBRARY], ["armor-mods", ARMOR_MODS_LIBRARY]]) {
    const pack = game.packs.get("warhammer-dbc." + id);
    if (!pack) throw Error("Нет компендиума " + id);
    const docs = await pack.getDocuments();
    const updates = [];
    for (const entry of library) {
      const path = [entry.folderParent, entry.folder].flat().filter(Boolean);
      const matches = docs.filter(d => d.name === entry.name && d.type === entry.type && _matchesWantPath(pack, d, path));
      if (matches.length !== 1) continue;
      const [doc] = matches;
      const patch = { _id: doc.id };
      for (const key of effects[doc.type] || []) {
        const want = entry.system.effects?.[key];
        const current = doc.system.effects?.[key];
        if (want == null || current === want) continue;
        if (current != null && current !== COMBAT_ITEM_DEFAULTS[doc.type].effects[key]) continue;
        patch["system.effects." + key] = want;
      }
      if (Object.keys(patch).length > 1) updates.push(patch);
    }
    if (updates.length) {
      await withUnlockedPack(pack, async () => {
        for (let i = 0; i < updates.length; i += 40) {
          const batch = updates.slice(i, i + 40);
          const saved = await Item.updateDocuments(batch, { pack: pack.collection });
          if (saved.length !== batch.length) throw Error("Неполное обновление " + id);
          changed += saved.length;
        }
      });
    }
  }
  return changed;
}
