// module/helpers/talent-utils.mjs
// Чистые хелперы талантов/культуры (общие для sheets/ и seed/ без инверсии слоёв).
import { TALENT_LIBRARY } from "../constants/talents-library.mjs";
import { resolveCultureFx } from "../constants/legions.mjs";

let _talGroup = null;

/** Группа таланта (папка библиотеки корбука) — для правил культуры «группа:Имя». */
export function talentGroupOf(name) {
  if (!_talGroup) _talGroup = new Map(TALENT_LIBRARY.map(t => [String(t.name).toLowerCase(), t.folder || ""]));
  return _talGroup.get(String(name || "").toLowerCase()) || "";
}

/** Эффекты культуры геносемени актёра (если заданы). */
export function cultFxOf(actor) {
  const gs = actor?.system?.geneSeed;
  if (!gs) return null;
  return resolveCultureFx(gs.cultureLegion || gs.legion, gs.cultureChapter || gs.chapter);
}
