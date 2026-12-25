// module/helpers/physiology.mjs
// Физиология персонажа: органы Геносемени Астартес (корбук стр. 7, 485-488),
// мутации Геносемени легиона (стр. 489-506) и расовые особенности тела
// других рас («лечится как Космодесантник», d20 на Кровотечение и т.п.).
// Одна точка правды для листа, окна теста, автоматизации ходов, урона и лечения.

import { GENE_SEED_ORGANS, PRIMARIS_GENE_ORGANS, resolveGeneMuts } from "../constants/gene-seed.mjs";
import { getLegionMin, getChapterGeneSeedMin } from "../constants/legion-geneseed-index.mjs";
import { resolveActorFrameState } from "../constants/implant-mechanics.mjs";
import { hasSicarianBattleArmour } from "./mechanicum.mjs";
import { fieldModeEffects } from "../constants/drukhari-armor-fields.mjs";

// Расы, которые по книге «лечатся как Космодесантник».
const MARINE_HEAL = new Set(["squat", "naga", "replicant", "yigori", "sslyth"]);
// Кровотечение: d20 вместо d10 (Йигори — New Men).
const BLEED_D20   = new Set(["yigori"]);
// Затягивает Кровотечение тестом T+0 в начале Хода.
const BLEED_STOP  = new Set(["yigori", "naga", "sslyth"]);

// Числовой вклад органов (стр. 485-486): что теряет десантник без органа.
const ORGAN_LOSS = {
  heart2:      { s: 1, t: 1 },
  ossmodula:   { t: 2, size: 1, nimble: 5 },
  biscopea:    { s: 2, nimble: 5 },
  haemastamen: { s: 1, t: 1 }
};

// Потери при утрате имплантов Примарис (Витые Жилы, Магнификат).
const PRIMARIS_ORGAN_LOSS = {
  sinewCoils: { s: 1, t: 1, wounds: 1 },
  magnificat: { s: 1, t: 1, wounds: 1 }
};

const ARMOR_POWER = new Set(["power", "terminator", "exosuit"]);
const AELDARI_BOOKS = new Set(["aeldari", "aeldari-branches", "aeldari-tech"]);
const AELDARI_ARMOR_NAME_RE = /Эльдарск|Аспектн|Рунная Броня|Броня (Стража|Провидца|Эльданеша|Фортуны|Азуриана|Воющей Баньши|Варп-Паука|Жалящего Скорпиона|Зловещего Мстителя|Огненного Дракона|Пикирующего Ястреба|Сияющего Копья|Тёмного Жнеца|Теневого Фантома|Экзарха|Горху|Идранель)|Фениксийские Латы|Голокостюм|Dathedi|Ложное Лицо|Agaith|Шута Смерти|Death Jester|Звёздное Одеяние|Кабалитская Броня|Призрачная Броня|Латы Инкуба|Психокостяной Тканый|Ведьмин Костюм|Ксеноячеист|Рейнджерская Плетёная|Туника из Ксеношкуры|Aeldari|Eldar|Aspect Armou?r|Holo-?suit|Ghostplate|Incubus|Kabalite|Wychsuit|Rune Armou?r/i;

/**
 * Ячеистая и Аспектная броня Аэльдари/Друкхари/Арлекинов/Экзодитов (включая старые
 * мировые предметы с устаревшим armorType: "power") НИКОГДА не подавляет Nimble.
 */
export function isAeldariNimblePreservingArmor(armor) {
  const s = armor?.system || {};
  const at = String(s.armorType || "").toLowerCase();
  if (at === "mesh" || at === "aspect" || at === "drukhari") return true;
  if (at === "terminator" || at === "exosuit") return false;
  if (s.drukhari) return true;
  if (AELDARI_BOOKS.has(String(s.book || "").toLowerCase())) return true;
  const props = Array.isArray(s.properties) ? s.properties : [];
  if (props.includes("wraithboneRegen") || props.includes("runesOfProtection") || props.includes("aspect")) return true;
  if (AELDARI_ARMOR_NAME_RE.test(String(armor?.name || ""))) return true;
  return false;
}

/** Сводка физиологии актора. Дёшево: только чтение system и items. */
export function physiology(actor, opts = null) {
  const s = actor?.system || {};
  const race = s.race || "";
  const astartes = race === "astartes";
  const primaris = astartes && s.subrace === "primaris";
  let hasFleshOfPrimarch = false;
  if (astartes && s.subrace !== "pureSeeded") {
    const traits = opts?.traits || (Array.isArray(actor?.items) ? actor.items : [...(actor?.items || [])]);
    for (const i of traits) {
      if (i?.type === "trait" && /Flesh of the Primarch|Плоть от плоти примарха/i.test(String(i.name || ""))) {
        hasFleshOfPrimarch = true;
        break;
      }
    }
  }
  const pureSeeded = astartes && (s.subrace === "pureSeeded" || hasFleshOfPrimarch);
  const gs = s.geneSeed || {};
  const legion  = astartes ? getLegionMin(gs.legion || "") : null;
  const chapter = legion ? getChapterGeneSeedMin(gs.legion || "", gs.chapter || "") : null;
  const muts = astartes ? resolveGeneMuts(legion, chapter, { pureSeeded }) : null;
  const lost = new Set(Array.isArray(gs.lost) ? gs.lost : []);
  const off  = new Set(muts?.off || []);
  const has  = (id) => astartes && !lost.has(id) && !off.has(id);

  // Потери от отсутствующих органов (только утраченных/выключенных).
  const delta = { s: 0, t: 0, size: 0, nimble: 0, wounds: 0 };
  if (astartes) {
    for (const [id, l] of Object.entries(ORGAN_LOSS)) {
      if (has(id)) continue;
      delta.s -= l.s || 0; delta.t -= l.t || 0; delta.size -= l.size || 0; delta.nimble -= l.nimble || 0;
    }
    if (primaris) {
      for (const [id, l] of Object.entries(PRIMARIS_ORGAN_LOSS)) {
        if (has(id)) continue;
        delta.s -= l.s || 0; delta.t -= l.t || 0; delta.wounds -= l.wounds || 0;
      }
    }
  }

  return {
    race, astartes, primaris, pureSeeded, legion, chapter, muts, lost, off, has, delta,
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

/** Состояние органов для панели листа (для Примарис 3 органа вставляются между Бископеей и Гемастаменом). */
export function organRows(actor) {
  const p = physiology(actor);
  const baseList = p.primaris
    ? [
        ...GENE_SEED_ORGANS.slice(0, 3),
        ...PRIMARIS_GENE_ORGANS,
        ...GENE_SEED_ORGANS.slice(3)
      ]
    : GENE_SEED_ORGANS;
  return baseList.map(o => ({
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
export function effectiveNimble(actor, phys = physiology(actor), opts = null) {
  const p = phys || physiology(actor, opts);
  let base = 0;
  const traitSrc = opts?.traits || actor.items || [];
  for (const i of traitSrc) {
    if (i.type !== "trait") continue;
    const nm = String(i.name || "");
    if (/Nimble|Проворн/i.test(nm)) {
      // Каноничный базовый рейтинг Nimble (корбук, стр. 109) — 10, если на старом
      // предмете из компендиума не было явно проставлено числовое поле rating.
      const rated = Number(i.system?.rating) || Number(nm.match(/\(\+?(\d+)\)/)?.[1]) || 10;
      base = Math.max(base, rated);
      continue;
    }
    // Совместимость со старыми листами Арлекина: Nimble (+10) внутри «Дары Цегораха / Базовые Черты Арлекина».
    if (/Дары Цегораха|Базовые Черты Арлекина/i.test(nm)) {
      const txt = `${nm} ${String(i.system?.benefit || i.system?.description || "")}`;
      const m = txt.match(/Nimble\s*\(\+?(\d+)\)/i);
      base = Math.max(base, Number(m?.[1]) || 10);
    }
  }
  // Фрейм Максимус (DoomBC Core, стр. 274): даёт Трейт Nimble (10).
  const frameNimble = (opts?.frameState || resolveActorFrameState(actor)).nimbleRating;
  if (frameNimble > 0) base = Math.max(base, frameNimble);
  const worn = opts?.equippedArmor || (actor.items ?? []).filter(i => i.type === "armor" && i.system?.equipped);
  // Боевые Латы Сикарийца (Аегиум) и Драконья Чешуя (Механикум): дают Nimble (+10).
  if (hasSicarianBattleArmour(actor) || worn.some(i => /Dragon\s*Scale|Драконья\s+Чешуя/i.test(String(i.name || "")))) {
    base = Math.max(base, 10);
  }
  if (!base) return { value: 0, note: "" };
  let value = Math.max(0, base + (p.astartes ? p.delta.nimble : 0));
  let note = "";
  const nonAeldariWorn = worn.filter(i => !isAeldariNimblePreservingArmor(i));
  const power = nonAeldariWorn.find(i => i.system.armorType === "terminator" || i.system.armorType === "exosuit")
    || nonAeldariWorn.find(i => ARMOR_POWER.has(i.system.armorType));
  if (power) {
    const s = power.system;
    const isTermOrExo = s.armorType === "terminator" || s.armorType === "exosuit";
    const isDragonScale = /Dragon\s*Scale|Драконья Чешуя/i.test(power.name);
    const fldSuppressNimble = Boolean(fieldModeEffects(power).suppressNimble);
    // Книга Трона Revised (стр. 201, 214): Броня Аурамита сохраняет Nimble (10) Кустодия без Чёрного Панциря (терминатор Аллари — нет).
    const isAuramiteStd = (!!s.auramite || /Броня Аурамита|Auramite/i.test(power.name)) && !isTermOrExo && s.apSecond?.kind !== "super";
    const heavy = !isDragonScale && !isAuramiteStd && (fldSuppressNimble || isTermOrExo || s.apSecond?.kind === "super" || (Number(s.unS) || 0) > 0 || (Number(s.sizeMin) || 0) > 1);
    if (isDragonScale) {
      note = "Драконья Чешуя сохраняет Nimble (стр. 233)";
    } else if (isAuramiteStd) {
      note = "Броня Аурамита сохраняет Nimble (10) без Чёрного Панциря (Книга Трона, гл. VIII)";
    } else if (heavy || !p.carapaceNimble) {
      value = 0;
      note = fldSuppressNimble ? "Мк X Гравис: Чёрный Панцирь не сохраняет Nimble"
           : heavy ? "Терминаторская броня / Экзо-Костюм: Nimble теряется"
           : p.astartes && p.has("carapace") ? "Чёрный Панцирь не удерживает Nimble (мутация ордена)"
           : "Силовая броня: Nimble теряется (нет Чёрного Панциря)";
    } else note = "Чёрный Панцирь сохраняет Nimble в силовой броне";
  } else if (worn.some(i => ARMOR_POWER.has(i.system?.armorType) && isAeldariNimblePreservingArmor(i))) {
    note = "Броня Аэльдари (ячеистая/аспектная) сохраняет Nimble";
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

/** Предмет-оружие «Кислотный Плевок» (Железа Бетчера, стр. 487; гиперактивная у Красных Скорпионов). */
export function betcherSpitData(actor = null) {
  const p = actor ? physiology(actor) : null;
  const up = p?.muts?.betcherUpgrade || null;
  const isRS = Boolean(up) || (p?.astartes && p?.legion?.id === "RS");
  const damage = up?.damage || (isRS ? "1d10" : "1d5");
  const corrosiveRating = Number(up?.corrosive) || (isRS ? 4 : 3);
  const rerollNote = (up?.rerollBest || isRS)
    ? " Гиперактивная Железа Бетчера (Красные Скорпионы): урон 1d10, Corrosive (4), дополнительный переброс с выбором лучшего поверх прочих бонусов."
    : "";
  return {
    name: "Acid Spit / Кислотный Плевок", type: "weapon", img: "icons/svg/poison.svg",
    flags: { "warhammer-dbc": { geneOrgan: "betcher" } },
    system: {
      weaponClass: "ranged", weaponType: "Естественное", range: 3, damage, damageType: "chemical",
      penetration: 4, rof_single: 1, rof_semi: 0, rof_full: 0, magazineCur: 0, magazineMax: 0,
      weaponProps: [{ key: "corrosive", rating: corrosiveRating }, { key: "independent" }, { key: "precise" }],
      special: `Железа Бетчера: только если рот не закрыт шлемом/респиратором/ребризером. При попадании в глаза — Blinding (3). Медленно перегрызает решётки и кандалы (10 мин – 1 ч), кроме пластека и адамантия.${rerollNote}`,
      equipped: true, quality: "common"
    }
  };
}
