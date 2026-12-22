import { wychBlocked } from "../../elite/wych.mjs";
import { eliteFormulas } from "../../elite/formulas.mjs";
import { eliteItemTools, runEliteTool } from "../../elite/registry.mjs";
import { usageStamp } from "./elite-panel-controls.mjs";
import { CHARACTERISTICS } from "../../constants/characteristics.mjs";
import { SKILLS_DEF } from "../../constants/skills.mjs";
import { inferMechanicalTraitEffects } from "../../constants/trait-effects.mjs";
import { eliteRule } from "../../constants/elite-mechanics.mjs";
import { NS, esc } from "../../helpers/html.mjs";
import { applyChatMode } from "../../helpers/utils.mjs";

const chars = { A: "ag", I: "int", W: "wp", P: "per", F: "fel" };
for (const [k, def] of Object.entries(CHARACTERISTICS)) chars[def.abbr] = k;
const skills = new Map(Object.entries(SKILLS_DEF).flatMap(([k, def]) => [[def.en, k], [def.label, k]]));
const signed = n => (n >= 0 ? "+" : "−") + Math.abs(n);
const stat = key => CHARACTERISTICS[key]?.label;
const nameOf = key => key[0] === "@" ? stat(key.slice(1)) : SKILLS_DEF[key]?.label;
const pending = new WeakSet();

export function eliteSummary(type, name, item) {
  const rule = eliteRule(type, name);
  const out = [];
  if (type === "trait") {
    const effects = item ? item.system?.effects : inferMechanicalTraitEffects(name)?.effects;
    const bonuses = [...(Array.isArray(effects?.charBonuses) ? effects.charBonuses : [])];
    if (effects?.charBonusStat) bonuses.push({ stat: effects.charBonusStat, value: effects.charBonusValue });
    for (const b of bonuses) {
      if (!stat(b.stat) || !Number(b.value)) continue;
      out.push({ tag: "Авто", text: stat(b.stat) + " · " + signed(Number(b.value)) + " к бонусу характеристики. Базовое значение остаётся прежним." });
    }
  }
  if (!rule) return out;
  if (rule.summary) out.push({ tag: "Авто", text: rule.summary });
  for (const t of rule.tests || []) {
    const labels = t.keys.map(k => k === "*" ? "Любой тест" : nameOf(k)).filter(Boolean);
    const text = [...new Set(labels)].join(", ") || "Проверка";
    out.push({ tag: t.when ? "При выборе" : "Авто", text: text + " " +
      (t.deg ? signed(t.deg) + " успех" : signed(t.mod)) + (t.when ? " · " + t.when : "") +
      (t.cap ? " · вместе до +20" : "") });
  }
  if (rule.hit) out.push({ tag: "При атаке", text: signed(rule.hit.mod) + " · " + rule.hit.when });
  return out;
}

// Подпись текущих значений на листе. Бонусы цели, миньонов и противника
// не подставляются в формулы персонажа.
export function eliteValues(text, system) {
  const values = new Map();
  for (const m of text.matchAll(/(?<![\p{L}.])(Inf|WS|BS|[ASTIWPF])\.b(?!\p{L})/gu)) {
    const key = chars[m[1]];
    const n = system?.characteristics?.[key]?.bonus;
    if (Number.isFinite(n)) values.set(key, { name: stat(key), value: m[0] + " = " + n });
  }
  return [...values.values()];
}

export function eliteSegments(text) {
  // Делим длинные блоки по границам пунктов. Исходная запись остаётся в документе.
  const readable = text.replace(/[ \t]+(?=• )/g, "\n")
    .replace(/(?<=[.!?]) +(?=\d{1,2}\. [А-ЯЁ]|[–−-]?\d{1,3}(?:[–−-]\d{1,3})? (?:Клинок|Катапульта|Броня) )/g, "\n\n")
    .split("\n").map(line => line.length < 380 ? line :
      line.replace(/([.!?]) +(?=(?:Персонаж|Если |При |Кроме того|Вместо |До конца|Когда |Пока |Раз (?:в|за) |В (?:начале|конце)|За (?:Свободное|Полное)|Он |Она |В случае |После ))/g, "$1\n\n")).join("\n");
  return readable.split(/(\*\*[^*\n]+\*\*|\*[^*\n]+\*|(?:^|\n)• [^:\n]{2,52}:|(?<!\p{L})(?:Действие|Реакция|Цена|Тип|Триггер|Эффект|Длительность|Ограничение):)/gu)
    .filter(Boolean).map(part => {
      const n = /^\*\*[^*\n]+\*\*$/.test(part) ? 2 : /^\*[^*\n]+\*$/.test(part) ? 1 : 0;
      return { value: n ? part.slice(n, -n) : part, bold: n === 2 || (!n && /:$/.test(part)), emphasis: n === 1 };
    });
}

// Из текста извлекаются только известные ключи и целые числа. Никаких
// вычислений произвольного текста и операций с документами чужих целей.
export function eliteActions(text, system) {
  const out = new Map();
  const dice = /(?<![\p{L}\d.])([1-9]?\d?)d(100|20|10|8|6|5|4|3|2)(?:\s*([+−–-])\s*(\d{1,3}))?(?![\p{L}\d]|\s*[+−–×*/-]\s*[\p{L}\d])/gu;
  for (const m of text.matchAll(dice)) {
    const count = Number(m[1] || 1);
    if (!count || count > 20 || /(?:\.b|\d|PR)\s*[+×−-]\s*$/u.test(text.slice(0, m.index))) continue;
    const formula = count + "d" + m[2] + (m[3] ? (m[3] === "+" ? "+" : "-") + Number(m[4]) : "");
    out.set(formula, { key: formula, dice: true, label: formula, hint: "Бросить кубики в чат без изменения персонажа" });
  }
  const tests = /(?<!\p{L})(?:[Тт]ест(?:ом|а|е|у|ы)?|[Пп]роверк(?:у|и|ой|е|а))\s+(?:на\s+)?([A-Za-zА-ЯЁа-яё-]+(?: of Hand)?)(?:\s*\(([A-Za-z]{1,3})\))?\s*([+−–-])\s*(\d{1,2})(?![\p{L}\d]|\s*[+−–×*/-]\s*[\p{L}\d])/gu;
  for (const m of text.matchAll(tests)) {
    const before = text.slice(0, m.index).split(/[.!?;\n]/).at(-1);
    if (/(?:цел[ьи]|жертв|противник|враг|союзник|застав|пораж[её]н|попавш|прошедш|выживш|проходят|каждое существо|должны|подчин[её]н)[^,]{0,65}$/i.test(before)) continue;
    const skill = skills.get(m[1]);
    const char = skill ? (m[2] ? chars[m[2]] : SKILLS_DEF[skill].char) : chars[m[1]];
    const mod = Number(m[4]) * (m[3] === "+" ? 1 : -1);
    if (!char || (!skill && m[2]) || Math.abs(mod) > 60) continue;
    const key = [skill || "", char, mod].join("-");
    const label = (skill ? SKILLS_DEF[skill].label + (m[2] ? " (" + m[2] + ")" : "") : stat(char)) + " " + signed(mod);
    out.set(key, { key, label, char, skill, mod, hint: "Открыть проверку за своего персонажа" });
  }
  for (const act of eliteFormulas(text, system).actions) out.set(act.key, act);
  return [...out.values()];
}

const periods = { "раунд": "Раунд", "бой": "Бой", "ход": "Ход", "сцену": "Сцена", "сессию": "Сессия", "миссию": "Миссия" };
export function elitePeriod(text) {
  const found = [...text.matchAll(/(?<![\p{L}\d])раз(?:а)?\s+(?:в|за)\s+(?:игровую\s+)?([а-яё]+)/giu)];
  if (found.length !== 1) return null;
  const [m] = found;
  if (/^раза/i.test(m[0])) return null;
  const prefix = text.slice(0, m.index).trimEnd();
  if (/(?:\.b|PR|[2-9]|\d\d|число|сколько|несколько|много|более|ограниченное|два|три|четыре|пять|каждый|второй|первый|[×+])$/i.test(prefix)) return null;
  return periods[m[1].toLowerCase()] || null;
}

export function eliteTools(type, name, item, fallback, system, edit, actor) {
  const tools = eliteItemTools(actor, item, edit);
  const text = item?.system?.benefit || fallback || item?.system?.description || "";
  const period = !tools.blocked && item?.id && edit ? elitePeriod(text) : null;
  return {
    source: fallback, summary: tools.blocked ? tools.summary : eliteSummary(type, item?.name || name, item).concat(tools.summary), values: eliteValues(text, system).concat(eliteFormulas(text, system).values),
    actions: !tools.blocked && item?.id && edit ? tools.actions.concat(eliteActions(text, system)) : [],
    period, stamp: period && item.flags?.[NS]?.eliteUsage || "",
    canonical: fallback && item?.system?.benefit && fallback.trim() !== text.trim() ? fallback : ""
  };
}

export async function executeEliteAction(sheet, row, actionKey, previousStamp) {
  const actor = sheet.actor;
  const item = actor.items.get(row?.itemId);
  if (!item || wychBlocked(actor, item) || pending.has(item) || !sheet.isEditable || actor.isOwner === false) return;
  const text = item.system?.benefit || row.source || item.system?.description || "";
  const period = elitePeriod(text);
  pending.add(item);
  try {
    if (actionKey === "mark" && period) {
      const current = usageStamp(period);
      if (current !== previousStamp) return;
      const used = item.flags?.[NS]?.eliteUsage === current;
      if (used) await item.unsetFlag(NS, "eliteUsage");
      else await item.setFlag(NS, "eliteUsage", current);
      return;
    }
    if (actionKey?.includes(":")) return await runEliteTool(sheet, item, actionKey);
    const act = eliteActions(text, actor.system).find(a => a.key === actionKey);
    if (!act) return;
    if (act.dice) {
      const roll = await new Roll(act.key).evaluate();
      return await roll.toMessage(applyChatMode({ speaker: ChatMessage.getSpeaker({ actor }),
        flavor: esc(item.name) + " · " + esc(act.label) }));
    }
    const chars = actor.system.characteristics;
    const def = CHARACTERISTICS[act.char];
    const total = chars?.[act.char]?.total;
    if (!Number.isFinite(total)) return ui.notifications.warn("У персонажа нет нужной характеристики.");
    if (!act.skill) {
      return await sheet._rollCharacteristic(def.label, def.abbr, total, act.char, false, { preset: act.mod });
    }
    const skill = SKILLS_DEF[act.skill];
    const value = actor.system.skills?.[act.skill]?.total;
    const usual = chars[skill.char]?.total;
    if (!Number.isFinite(value) || !Number.isFinite(usual)) return ui.notifications.warn("Навык недоступен на этом листе.");
    return await sheet._rollSkill(skill.label, value - usual + total, act.char, { preset: act.mod });
  } finally {
    pending.delete(item);
  }
}
