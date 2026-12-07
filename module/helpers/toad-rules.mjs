// module/helpers/toad-rules.mjs — опциональные правила «Жабьей Книги Псайкеров» (автор — Жаба).
// Все выключены по умолчанию: ГМ включает их в «Настройках системы».
//  • toadPhenTables — таблицы Феноменов/Прорывов с тремя ступенями по эPR и Аномалиями;
//  • toadPrCost     — цена Таланта Psy Rating: 200×PR или с порогами 750/1000/1500;
//  • toadFailPhen   — Опц. правило 1: Феномен при провале (1d100 ≥ 100 − k×эPR);
//  • toadBprPhen    — Опц. правило 2 (Арченвальд): +2×бPR к броскам Феноменов;
//  • toadSplitEpr   — Опц. правило 3 (Арченвальд): эPR делится на тест (+10/PR) и эффект.

import { TOAD_MIRACLES } from "../constants/toad-extra.mjs";
import { LOYALIST_PRAYERS_LIBRARY } from "../constants/loyalists.mjs";

const NS = "warhammer-dbc";
const MIRACLE_BY_NAME = new Map(TOAD_MIRACLES.map(m => [m.name.toLowerCase(), m]));
const PRAYER_NAMES = new Set(LOYALIST_PRAYERS_LIBRARY.map(p => p.name));
const SRC = "«Жабья Книга Псайкеров», автор — Жаба";

/** Найти метаданные Чуда Веры (круги I/II/III, цена, флаги) по полному или частичному имени. */
export function miracleMetaByName(name) {
  const s = String(name || "").trim().toLowerCase();
  if (!s) return null;
  if (MIRACLE_BY_NAME.has(s)) return MIRACLE_BY_NAME.get(s);
  const en = s.split(" / ")[0].trim();
  for (const m of TOAD_MIRACLES) {
    if (m.name.toLowerCase().split(" / ")[0].trim() === en) return m;
  }
  return null;
}

export function registerToadSettings() {
  game.settings.register(NS, "toadPhenTables", {
    name: "Жаба: Феномены и Прорывы по эPR",
    hint: `Таблицы Феноменов и Прорывов из ${SRC} (по хоумрулу Короля-Чародея): у каждого результата три ступени силы (эPR 1–7, 8–14, 15+) и Аномалия места. Феномен при эPR 15+ всегда оставляет Аномалию; бросок 0 и ниже — «Мастерство». Модификаторы Феноменов действуют и на бросок Прорыва.`,
    scope: "world", config: true, type: Boolean, default: false
  });
  game.settings.register(NS, "toadPrCost", {
    name: "Жаба: цена Таланта Psy Rating",
    hint: `Корбук — цена Таланта 3-го уровня по склонностям. ${SRC}: 200 xp × PR, на который продвигается псайкер (PR 3 → 600 xp), либо то же с порогами: до PR 5 — 750, PR 6–10 — 1000, PR 11+ — 1500 xp.`,
    scope: "world", config: true, type: String, default: "core",
    choices: { core: "Корбук (по склонностям)", linear: "Жаба: 200 × PR", threshold: "Жаба: 200 × PR с порогами 750/1000/1500" }
  });
  game.settings.register(NS, "toadFailPhen", {
    name: "Жаба: Феномен при провале психотеста",
    hint: `Опциональное правило 1 (${SRC}): при провале психотеста отдельный бросок 1d100; Феномен вызывается на 100 − k×эPR и выше. Безопасный режим и Аэльдари не затронуты.`,
    scope: "world", config: true, type: Number, default: 0,
    choices: { 0: "Выключено", 2: "k = 2", 3: "k = 3", 5: "k = 5" }
  });
  game.settings.register(NS, "toadBprPhen", {
    name: "Жаба: +2×бPR к Феноменам",
    hint: `Опциональное правило 2 (хоумрул Арченвальда, по ${SRC}): псайкер добавляет +2 × базовый PR ко всем броскам Феноменов от психотестов.`,
    scope: "world", config: true, type: Boolean, default: false
  });
  game.settings.register(NS, "toadSplitEpr", {
    name: "Жаба: деление эPR между тестом и эффектом",
    hint: `Опциональное правило 3 (хоумрул Арченвальда, по ${SRC}): эPR больше не даёт +5 к психотесту. Псайкер сам решает, сколько эPR отдать тесту (+10 за каждый), остальное идёт в эффект. PR от Усиленного режима, как обычно, дают +5 к тесту и идут в эффект. Внимание: рассчитано на слабых псайкеров.`,
    scope: "world", config: true, type: Boolean, default: false
  });
}

const get = (key, dflt) => { try { return game.settings.get(NS, key); } catch (e) { return dflt; } };
export const toadPhenOn  = () => !!get("toadPhenTables", false);
export const toadPrMode  = () => get("toadPrCost", "core") || "core";
export const toadFailK   = () => Number(get("toadFailPhen", 0)) || 0;
export const toadBprOn   = () => !!get("toadBprPhen", false);
export const toadSplitOn = () => !!get("toadSplitEpr", false);

/** Ступень силы Феномена/Прорыва по эPR: 1 (1–7), 2 (8–14), 3 (15+). */
export const eprTier = (ePR) => (ePR >= 15 ? 3 : ePR >= 8 ? 2 : 1);

/** Цена Таланта Psy Rating за продвижение до PR = target; null — считать по корбуку. */
export function toadPrCostXP(target, mode = toadPrMode()) {
  const pr = Math.max(1, parseInt(target) || 1);
  if (mode === "linear") return 200 * pr;
  if (mode === "threshold") return Math.min(200 * pr, pr <= 5 ? 750 : pr <= 10 ? 1000 : 1500);
  return null;
}

export const isPsyRatingTalent = (name) => /^Psy Rating\b/i.test(String(name || ""));

/**
 * Цена Таланта Psy Rating для персонажа по настройке Жабы (null — корбук).
 * owned = талант уже на листе (снятие ★): цена за текущий PR, иначе — за PR+1.
 */
export function psyRatingTalentCost(actor, name, owned = false) {
  // Чудеса Веры (Книга Трона Revised, гл. VI, стр. 187): I Круг 300 / II 500 / III 750 xp (−100 xp с Добродетелью Вера).
  const m = miracleMetaByName(name);
  if (m) {
    const base = Number(m.xp) || (m.circle === 1 ? 300 : m.circle === 3 ? 750 : 500);
    const hasFaithDiscount = actor?.system?.virtue === "faith" && !actor?.getFlag?.(NS, "faithLocked");
    return Math.max(0, base - (hasFaithDiscount ? 100 : 0));
  }
  if (PRAYER_NAMES.has(String(name || ""))) return 100;
  if (!isPsyRatingTalent(name) || toadPrMode() === "core") return null;
  const pr = parseInt(actor?.system?.psyker?.rating) || 0;
  return toadPrCostXP(owned ? Math.max(1, pr) : pr + 1);
}
