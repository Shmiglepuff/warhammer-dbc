// «Арсенал Механикум», сервиторизация, «Профильный Боец» и «Профильный Рабочий».
// Квалификация оператора и загружаемые знания проверяются независимо.
import { SKILL_RANKS } from "../constants/characteristics.mjs";
import { SKILLS_DEF, GROUP_SKILLS_DEF, specialtyMatches } from "../constants/skills.mjs";
import { getServitorVariant } from "../constants/mechanicum-servitors.mjs";

const NS = "warhammer-dbc";
const fail = error => ({ ok: false, error });
const array = v => Array.isArray(v) ? v : [];
const bonus = rank => SKILL_RANKS[rank]?.bonus ?? -20;
const known = rank => bonus(rank) >= 0;
const rankText = rank => "+" + bonus(rank);
const escape = s => String(s).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const normalized = s => String(s ?? "").toLowerCase().trim().replaceAll("ё", "е")
  .replace(/[–—−]/g, "-").replace(/\s+/g, " ");

export function sameTalent(have, want) {
  const aliases = String(have).split(" / ").map(normalized);
  return String(want).split(" / ").some(n => n && aliases.includes(normalized(n)));
}

export function readServitorPlate(item) {
  const data = item?.flags?.[NS]?.servitorPlate;
  if (item?.type !== "gear" || Number(item.system?.quantity ?? 1) <= 0 ||
      data?.version !== 1 || !Array.isArray(data.ids) || !data.ids.length ||
      !data.ids.every(id => typeof id === "string" && getServitorVariant(id)) ||
      !data.choices || typeof data.choices !== "object" || Array.isArray(data.choices) ||
      ![data.skills, data.groups, data.talents].every(Array.isArray) ||
      !data.skills.every(s => s?.skill && known(s.rank)) ||
      !data.groups.every(g => g?.group && g.specialty && known(g.rank)) ||
      !data.talents.every(n => typeof n === "string" && n)) return null;
  return data;
}

export const isServitorPlate = item => readServitorPlate(item) !== null;

function knowsGroup(operator, group, specialty, rank) {
  return array(operator?.system?.groupSkills?.[group]).some(e =>
    bonus(e?.rank) >= bonus(rank) && specialtyMatches(e?.specialty, specialty));
}

function requiredKnowledge({ ids = [], variants, extras = {} }) {
  const skills = [], groups = [], talents = [];
  for (const src of [...(variants ?? ids.map(getServitorVariant)), extras]) {
    if (!src) continue;
    for (const [skill, rank] of Object.entries(src.addSkills ?? {})) {
      if (known(rank)) skills.push({ skill, rank });
    }
    for (const g of src.addGroupSkills ?? []) {
      if (!known(g.rank) || src.baseGroupSkills?.some(b =>
        b.group === g.group && b.specialty === g.specialty && b.rank === g.rank)) continue;
      groups.push({ group: g.group, specialty: g.specialty, rank: g.rank });
    }
    for (const t of src.addTalents ?? []) {
      const name = typeof t === "string" ? t : t.name;
      if (name && !talents.some(existing => sameTalent(existing, name))) talents.push(name);
    }
  }
  return { skills, groups, talents };
}

function knowledgeLabels({ skills, groups, talents }) {
  return [
    ...skills.map(s => `${SKILLS_DEF[s.skill]?.label || s.skill} ${rankText(s.rank)}`),
    ...groups.map(g => `${GROUP_SKILLS_DEF[g.group]?.label || g.group} (${g.specialty}) ${rankText(g.rank)}`),
    ...talents
  ];
}

function missingKnowledge(operator, required, data) {
  const owned = Array.from(operator.items ?? []).filter(i => i.type === "talent");
  function hasTalent(name) {
    const match = name.match(/^(.+?) \((.+)\)$/);
    return owned.some(t => sameTalent(t.name, name) || (match && sameTalent(t.name, match[1]) &&
      normalized(t.system?.specialization) === normalized(match[2])));
  }
  return knowledgeLabels({
    skills: required.skills.filter(({ skill, rank }) =>
      bonus(operator.system?.skills?.[skill]?.rank) < bonus(rank) &&
      !data?.skills.some(s => s.skill === skill && bonus(s.rank) >= bonus(rank))),
    groups: required.groups.filter(({ group, specialty, rank }) =>
      !knowsGroup(operator, group, specialty, rank) &&
      !data?.groups.some(g => g.group === group && specialtyMatches(g.specialty, specialty) && bonus(g.rank) >= bonus(rank))),
    talents: required.talents.filter(name => !hasTalent(name) && !data?.talents.some(t => sameTalent(t, name)))
  });
}

/** Операция проверяет лишь допуск. Бросок Medicae −30 выполняет вызывающий код. */
export function checkServitorOperator(operator, context = {}) {
  const { mode, ids = [], choices = {}, plate } = context;
  const lethal = ids.includes("armed-tractoris") && choices.tractorisSafety === "lethal";
  if (mode === "create" && !lethal) return { ok: true };
  if (!operator) return fail("Выберите оператора.");
  if (!["surgery", "reflash", "create"].includes(mode)) return fail("Неизвестный режим работы.");
  const knows = (group, specialty, rank) => knowsGroup(operator, group, specialty, rank);
  if (lethal && (!knows("forbiddenLore", "Астартес", "trained") || !knows("forbiddenLore", "Механикум", "trained"))) {
    return fail("Для отключения ограничителя нужны Запретные знания (Астартес и Механикум) +10.");
  }
  if (mode === "create") return { ok: true };
  const surgery = mode === "surgery";
  const missing = [];
  if (surgery && !known(operator.system?.skills?.medicae?.rank)) missing.push("Медика +0");
  if (!surgery && bonus(operator.system?.skills?.techUse?.rank) < 10) missing.push("Техпользование +10");
  if (!knows("forbiddenLore", "Механикум", "knows") &&
      !knows("commonLore", "Технология", "trained") &&
      (surgery || !knows("commonLore", "Война", "trained"))) {
    missing.push(`Общие знания (${surgery ? "Технология" : "Технология или Война"}) +10 либо Запретные знания (Механикум) +0`);
  }
  if (missing.length) return fail("У оператора отсутствуют " + missing.join(", ") + ".");
  if (surgery) return { ok: true };
  // Правило переноса навыков с пластины относится именно к «Профильному Рабочему».
  if (ids.some(id => getServitorVariant(id)?.base === "labor")) {
    const data = plate && readServitorPlate(plate);
    if (plate && (!data || !Array.from(operator.items ?? []).some(i => i === plate))) {
      return fail("У оператора нет такой пластины данных.");
    }
    const ownPlate = data?.operatorUuid && data.operatorUuid === operator.uuid;
    const absent = missingKnowledge(operator, requiredKnowledge(context), ownPlate ? null : data);
    if (absent.length) return fail("Оператору или пластине нужны " + absent.join(", ") + ".");
  }
  return { ok: true };
}

/** Сохраняет только реально освоенные знания. Пластина не подменяет Tech-Use и базовое образование. */
export async function recordServitorPlate(operator, context = {}) {
  if (!operator?.isOwner || typeof operator.createEmbeddedDocuments !== "function") {
    throw new Error("Для записи выберите персонажа, чьим листом вы управляете.");
  }
  const { ids = [], choices = {}, extras } = context;
  const catalog = ids.map(getServitorVariant);
  if (!ids.length || catalog.some(v => !v) || !extras?.ok) throw new Error(extras?.error || "Сначала настройте профиль.");
  const knowledge = requiredKnowledge(context);
  const labels = knowledgeLabels(knowledge);
  if (!labels.length) throw new Error("В профиле нет навыков или талантов для записи.");
  const missing = missingKnowledge(operator, knowledge);
  if (missing.length) throw new Error("Для записи автор должен владеть " + missing.join(", ") + ".");
  // Записываем только активную программу. Начальные профессии и поля прошлых
  // выборов должны оставаться у исходного сервитора, а не попадать на пластину.
  const active = extras.selectedById
    ? Object.assign({}, ...ids.map(id => extras.selectedById[id]))
    : choices;
  const fields = Object.fromEntries(Object.entries(active).filter(([k, v]) =>
    k !== "mode" && !k.startsWith("base") && /^[A-Za-z][\w-]*$/.test(k) &&
    ["string", "boolean", "number"].includes(typeof v)));
  const author = String(operator.name);
  const plate = { version: 1, ids: [...ids], choices: fields, author, operatorUuid: operator.uuid, ...knowledge };
  const [created] = await operator.createEmbeddedDocuments("Item", [{
    type: "gear",
    name: "Пластина данных — " + catalog.map(v => v.name).join(" + "),
    img: "icons/svg/book.svg",
    system: {
      gearCategory: "misc", quantity: 1, book: "mechanicum", weight: 0,
      description: `<p>Запись для когитатора. Автор — ${escape(author)}.</p><p>${labels.map(escape).join(", ")}.</p>`,
      effect: "Передаёт записанные навыки и таланты при перепрошивке трудового сервитора."
    },
    flags: { [NS]: { servitorPlate: plate } }
  }]);
  if (!created) throw new Error("Пластина не была записана.");
  return created;
}
