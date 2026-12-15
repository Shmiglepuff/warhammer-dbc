// module/sheets/helpers/skill-affinity.mjs
// Чистый расчёт категории цены навыка (Д / Н / В) с учётом склонностей, Добродетели, культуры,
// принадлежности лоялиста, расовых сдвигов и Путей Аэльдари (без циклических импортов).

import {
  applyRacialAffinity, aptitudeCat, charAptitudeSet, virtueCatForSkill
} from "../../constants/advancement.mjs";
import { friendlier, pathSkillStatus } from "../../constants/aeldari-path-rules-lite.mjs";
import { cultureCat } from "../../constants/legions.mjs";
import { isImperialLoyalist } from "../../constants/races.mjs";
import { cultFxOf } from "../../helpers/talent-utils.mjs";
import { affilEntry } from "../../loyalists/throne.mjs";

export function loyalAffilFriendly(actor, name) {
  const raw = String(actor?.system?.loyalAffil || "");
  if (!raw || !name) return false;
  const idx = raw.indexOf(":");
  if (idx < 0) return false;
  const entry = affilEntry(raw.slice(0, idx), raw.slice(idx + 1));
  if (!entry?.friendly) return false;
  const low = String(name).toLowerCase();
  return String(entry.friendly).split(",").map(s => s.trim().toLowerCase()).filter(Boolean)
    .some(tok => low.includes(tok) || tok.includes(low.split(" / ")[0].trim()));
}

export function skillCatFor(actor, def, entryChar, id = null) {
  const apts = charAptitudeSet(actor.system.aptitudes);
  const itemApts = [entryChar || def?.char, def?.apt2].filter(Boolean);
  const skillName = def?.label || def?.name || "";
  const _cc = cultureCat("skill", skillName, "", cultFxOf(actor))
    || (loyalAffilFriendly(actor, skillName) ? "ally" : null);
  // Пуританин (Книга Трона Revised, стр. 13): Forbidden Lore (Daemons, Warp, Heresy) всегда враждебны.
  const specTxt = typeof id === "object"
    ? `${id?.group || ""} ${id?.specialty || id?.spec || ""} ${id?.skill || ""}`
    : String(id || "");
  const puritanHostile = isImperialLoyalist(actor) && actor.system.loyalMindset === "puritan"
    && /Forbidden Lore|Запретн/i.test(`${skillName} ${specTxt}`)
    && /Daemons|Warp|Heresy|Демон|Варп|Ерес/i.test(`${specTxt} ${skillName}`);
  const virtCat = virtueCatForSkill(actor, itemApts, { alwaysFriendly: !!def?.alwaysFriendly });
  let cat = puritanHostile ? "enemy" : (_cc || virtCat || (def?.alwaysFriendly ? "ally" : aptitudeCat(apts, itemApts)));
  if (!puritanHostile && !_cc) {
    cat = applyRacialAffinity(cat, actor, "skill", id || skillName);
  }
  if (id && pathSkillStatus(actor.system, id).friendly) cat = friendlier(cat);
  return { cat, itemApts, apts };
}
