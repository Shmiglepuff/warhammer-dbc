// module/helpers/physiology.mjs
// Физиология персонажа: органы Геносемени Астартес (корбук стр. 7, 485-488),
// мутации Геносемени легиона (стр. 489-506) и расовые особенности тела
// других рас («лечится как Космодесантник», d20 на Кровотечение и т.п.).
// Одна точка правды для листа, окна теста, автоматизации ходов, урона и лечения.

import { GENE_SEED_ORGANS, resolveGeneMuts } from "../constants/gene-seed.mjs";
import { getLegion, getChapter } from "../constants/legions.mjs";

// Расы, которые по книге «лечатся как Космодесантник».
const MARINE_HEAL = new Set(["squat", "naga", "replicant", "yigori", "sslyth", "harlequin"]);
// Кровотечение: d20 вместо d10 (Йигори — New Men; Арлекин — Искажённое Тело).
const BLEED_D20   = new Set(["yigori", "harlequin"]);
// Затягивает Кровотечение тестом T+0 в начале Хода.
const BLEED_STOP  = new Set(["yigori", "naga", "sslyth"]);

// Числовой вклад органов (стр. 485-486): что теряет десантник без органа.
const ORGAN_LOSS = {
  heart2:      { s: 1, t: 1 },
  ossmodula:   { t: 2, size: 1, nimble: 5 },
  biscopea:    { s: 2, nimble: 5 },
  haemastamen: { s: 1, t: 1 }
};

const ARMOR_POWER = new Set(["power", "terminator", "exosuit"]);

/** Сводка физиологии актора. Дёшево: только чтение system и items. */
export function physiology(actor) {
  const s = actor?.system || {};
  const race = s.race || "";
  const astartes = race === "astartes";
  const gs = s.geneSeed || {};
  const legion  = astartes ? getLegion(gs.legion || "") : null;
  const chapter = legion ? getChapter(gs.legion || "", gs.chapter || "") : null;
  const muts = astartes ? resolveGeneMuts(legion, chapter) : null;
  const lost = new Set(Array.isArray(gs.lost) ? gs.lost : []);
  const off  = new Set(muts?.off || []);
  const has  = (id) => astartes && !lost.has(id) && !off.has(id);

  // Потери от отсутствующих органов (только утраченных/выключенных).
  const delta = { s: 0, t: 0, size: 0, nimble: 0 };
  if (astartes) for (const [id, l] of Object.entries(ORGAN_LOSS)) {
    if (has(id)) continue;
    delta.s -= l.s || 0; delta.t -= l.t || 0; delta.size -= l.size || 0; delta.nimble -= l.nimble || 0;
  }

  return {
    race, astartes, legion, chapter, muts, lost, off, has, delta,
    bleedD20:     has("larraman") || BLEED_D20.has(race),
    bleedStop:    has("larraman") || BLEED_STOP.has(race),
    healAsMarine: has("heart2") || MARINE_HEAL.has(race),
    blindCap:     (has("occulobe") && !muts?.noBlindCap) ? 1 : 0,
    fireSoak:     has("mucranoid") ? (muts?.fireSoak || 0) : 0,
    hollowBones:  race === "harpy",
    carapace:     has("carapace"),
    carapaceNimble: has("carapace") && !muts?.noCarapaceNimble,
    susan:        has("susan"),
    betcher:      has("betcher")
  };
}

/** Состояние органов для панели листа. */
export function organRows(actor) {
  const p = physiology(actor);
  return GENE_SEED_ORGANS.map(o => ({
    ...o,
    lost: p.lost.has(o.id),
    off:  p.off.has(o.id),
    works: p.has(o.id)
  }));
}

/**
 * Nimble с учётом брони (стр. 233-236): силовая броня снимает Nimble, если
 * его не сохраняет Чёрный Панцирь; в Терминаторской броне и Экзо-Костюмах
 * Панцирь не помогает. Утраченные Оссмодула/Бископея — по −5.
 */
export function effectiveNimble(actor, phys = physiology(actor)) {
  let base = 0;
  for (const i of actor.items ?? []) {
    if (i.type !== "trait" || !/Nimble|Проворн/i.test(i.name)) continue;
    base = Math.max(base, Number(i.system?.rating) || Number(String(i.name).match(/\((\d+)\)/)?.[1]) || 0);
  }
  if (!base) return { value: 0, note: "" };
  let value = Math.max(0, base + (phys.astartes ? phys.delta.nimble : 0));
  let note = "";
  const worn = (actor.items ?? []).filter(i => i.type === "armor" && i.system?.equipped);
  const power = worn.find(i => i.system.armorType === "terminator" || i.system.armorType === "exosuit")
    || worn.find(i => ARMOR_POWER.has(i.system.armorType));
  if (power) {
    const s = power.system;
    const isTermOrExo = s.armorType === "terminator" || s.armorType === "exosuit";
    const isDragonScale = /Dragon\s*Scale|Драконья Чешуя/i.test(power.name);
    // Книга Трона Revised (стр. 201, 214): Броня Аурамита сохраняет Nimble (10) Кустодия без Чёрного Панциря (терминатор Аллари — нет).
    const isAuramiteStd = (!!s.auramite || /Броня Аурамита|Auramite/i.test(power.name)) && !isTermOrExo && s.apSecond?.kind !== "super";
    const heavy = !isDragonScale && !isAuramiteStd && (isTermOrExo || s.apSecond?.kind === "super" || (Number(s.unS) || 0) > 0 || (Number(s.sizeMin) || 0) > 1);
    if (isDragonScale) {
      note = "Драконья Чешуя сохраняет Nimble (стр. 233)";
    } else if (isAuramiteStd) {
      note = "Броня Аурамита сохраняет Nimble (10) без Чёрного Панциря (Книга Трона, гл. VIII)";
    } else if (heavy || !phys.carapaceNimble) {
      value = 0;
      note = heavy ? "Терминаторская броня / Экзо-Костюм: Nimble теряется"
           : phys.astartes && phys.has("carapace") ? "Чёрный Панцирь не удерживает Nimble (мутация ордена)"
           : "Силовая броня: Nimble теряется (нет Чёрного Панциря)";
    } else note = "Чёрный Панцирь сохраняет Nimble в силовой броне";
  }
  return { value, base, note };
}

/** Модификаторы окна теста от физиологии: формат talentTestMods. */
export function physioTestMods(actor, { skillKey = "", charKey = "" } = {}) {
  const p = physiology(actor);
  const res = [];
  const add = (key, talent, label, mod = 0, extra = {}) => res.push({ key: `phys#${key}`, talent, label: `${talent}: ${label}`, mod, adv: false, deg: 0, degX2: false, auto: false, note: "", ...extra });
  const tTest = !skillKey && charKey === "t";
  if (tTest) {
    if (p.has("preomnor")) add("preomnor", "Преомнор", "против съеденного/выпитого яда", 20);
    if (p.has("multilung")) add("multilung", "Мульти-лёгкое", "против вдыхаемых газов", 30);
    if (p.race === "squat") add("squat", "Крепкий как Камень", "против ядов, болезней, вакуума", 0, { adv: true });
  }
  for (const [i, t] of (p.muts?.tests || []).entries()) {
    if ((t.char && !skillKey && t.char === charKey) || (t.skill && t.skill === skillKey))
      add(`mut${i}`, t.label.split(":")[0].trim(), t.label.split(":").slice(1).join(":").trim(), t.mod);
  }
  return res;
}

/** Памятки о перебросах от физиологии. */
export function physioRerolls(actor) {
  const p = physiology(actor);
  const out = [];
  if (p.has("oolitic"))   out.push("Оолитическая Почка: переброс тестов T против ядов");
  if (p.has("multilung")) out.push("Мульти-лёгкое: переброс тестов T против удушья");
  if (p.has("mucranoid")) out.push("Мукраноид: переброс тестов T против холода, жары и вакуума");
  return out;
}

/** Предмет-оружие «Кислотный Плевок» (Железа Бетчера, стр. 487). */
export function betcherSpitData() {
  return {
    name: "Acid Spit / Кислотный Плевок", type: "weapon", img: "icons/svg/poison.svg",
    flags: { "warhammer-dbc": { geneOrgan: "betcher" } },
    system: {
      weaponClass: "ranged", weaponType: "Естественное", range: 3, damage: "1d5", damageType: "chemical",
      penetration: 4, rof_single: 1, rof_semi: 0, rof_full: 0, magazineCur: 0, magazineMax: 0,
      weaponProps: [{ key: "corrosive", rating: 3 }, { key: "independent" }, { key: "precise" }],
      special: "Железа Бетчера: только если рот не закрыт шлемом/респиратором/ребризером. При попадании в глаза — Blinding (3). Медленно перегрызает решётки и кандалы (10 мин – 1 ч), кроме пластека и адамантия.",
      equipped: true, quality: "common"
    }
  };
}
