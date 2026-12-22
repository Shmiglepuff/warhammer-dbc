// module/sheets/helpers/skill-affinity.mjs
// Чистый расчёт категории цены навыка (Д / Н / В) с учётом склонностей, Добродетели, культуры,
// принадлежности лоялиста, расовых сдвигов и Путей Аэльдари (без циклических импортов).

import {
  applyRacialAffinity, aptitudeCat, charAptitudeSet, virtueCatForSkill
} from "../../constants/advancement.mjs";
import { friendlier, pathSkillStatus } from "../../constants/aeldari-path-rules-lite.mjs";
import { cultureCat } from "../../constants/legions.mjs";
import { isImperialLoyalist } from "../../constants/races.mjs";
import { specialtyMatches } from "../../constants/skills.mjs";
import { cultFxOf } from "../../helpers/talent-utils.mjs";
import { affilEntry } from "../../loyalists/throne.mjs";
import { shadowSkillCategory } from "../../elite/chaos-rules.mjs";

function _splitTopComma(str) {
  const out = [];
  let depth = 0, cur = "";
  for (const ch of String(str || "")) {
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    if (ch === "," && depth === 0) {
      if (cur.trim()) out.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

function _skillNameMatchesRule(probeNames, haveSpec, ruleRaw) {
  const rule = String(ruleRaw || "").trim();
  if (!rule) return false;
  const rm = rule.match(/^(.*?)\s*\((.*)\)\s*$/);
  const ruleBase = (rm ? rm[1] : rule).trim().toLowerCase();
  const ruleSpec = rm ? rm[2].trim() : "";
  const baseHit = probeNames.some(pn => pn && (pn === ruleBase || pn.includes(ruleBase) || ruleBase.includes(pn)));
  if (!baseHit) return false;
  if (!ruleSpec) return true;
  if (!haveSpec) return false;
  return _splitTopComma(ruleSpec).some(part => specialtyMatches(haveSpec, part));
}

export function loyalAffilFriendly(actor, name, specialty = "") {
  const raw = String(actor?.system?.loyalAffil || "");
  if (!raw || !name) return false;
  const idx = raw.indexOf(":");
  if (idx < 0) return false;
  const entry = affilEntry(raw.slice(0, idx), raw.slice(idx + 1));
  if (!entry?.friendly) return false;
  const probes = (Array.isArray(name) ? name : String(name).split("/"))
    .map(s => String(s || "").trim().toLowerCase()).filter(Boolean);
  return _splitTopComma(entry.friendly).some(tok => _skillNameMatchesRule(probes, specialty, tok));
}

export function skillCatFor(actor, def, entryChar, id = null) {
  const apts = charAptitudeSet(actor.system.aptitudes);
  const itemApts = [entryChar || def?.char, def?.apt2].filter(Boolean);
  const skillLabel = def?.label || def?.name || "";
  const skillEn = def?.en || "";
  const specVal = (id && typeof id === "object") ? String(id?.specialty || id?.spec || "") : "";
  const probeStr = [skillEn, skillLabel].filter(Boolean).join(" / ");
  const _cc = cultureCat("skill", probeStr, specVal, cultFxOf(actor))
    || (loyalAffilFriendly(actor, [skillEn, skillLabel], specVal) ? "ally" : null);
  // Пуританин (Книга Трона Revised, стр. 13): Forbidden Lore (Daemons, Warp, Heresy) всегда враждебны.
  const specTxt = typeof id === "object"
    ? `${id?.group || ""} ${id?.specialty || id?.spec || ""} ${id?.skill || ""}`
    : String(id || "");
  const puritanHostile = isImperialLoyalist(actor) && actor.system.loyalMindset === "puritan"
    && /Forbidden Lore|Запретн/i.test(`${probeStr} ${specTxt}`)
    && /Daemons|Warp|Heresy|Демон|Варп|Ерес/i.test(`${specTxt} ${probeStr}`);
  const virtCat = virtueCatForSkill(actor, itemApts, { alwaysFriendly: !!def?.alwaysFriendly });
  let cat = puritanHostile ? "enemy" : (_cc || virtCat || (def?.alwaysFriendly ? "ally" : aptitudeCat(apts, itemApts)));
  if (!puritanHostile && !_cc) {
    cat = applyRacialAffinity(cat, actor, "skill", id || probeStr);
  }
  if (id && pathSkillStatus(actor.system, id).friendly) cat = friendlier(cat);
  return { cat: shadowSkillCategory(actor, id || probeStr) || cat, itemApts, apts };
}
