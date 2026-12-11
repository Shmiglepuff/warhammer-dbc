// module/helpers/talent-utils.mjs
// Чистые хелперы талантов/культуры (общие для sheets/ и seed/ без инверсии слоёв).
import { getTalentFolderMap } from "../constants/talent-trait-index.mjs";
import { resolveCultureFx } from "../constants/legions.mjs";

/** Группа таланта (папка библиотеки корбука) — для правил культуры «группа:Имя». */
export function talentGroupOf(name) {
  return getTalentFolderMap().get(String(name || "").toLowerCase()) || "";
}

/** Эффекты культуры геносемени актёра (если заданы). */
export function cultFxOf(actor) {
  const gs = actor?.system?.geneSeed;
  if (!gs) return null;
  return resolveCultureFx(gs.cultureLegion || gs.legion, gs.cultureChapter || gs.chapter);
}
