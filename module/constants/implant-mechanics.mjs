// module/constants/implant-mechanics.mjs
// ════════════════════════════════════════════════════════════════════════
//  Роспись механик имплантов:
//  • resolveImplantEffects(item) — единый источник истины для числовых
//    авто-эффектов с учётом Качества (Poor/Common/Good/Best/Artisan)
//    и уважением ручных правок ГМа в item.system.effects.
//  • formatImplantAutoChips(item) — читаемые русские чипы для UI.
//  • IMPLANT_MECH / implantMech(name, category) — нечисловые метаданные
//    (traits, skills, q, note, energyMax, ironFocus, compensator, gen, toggle).
//  Применяется ТОЛЬКО для установленных имплантов (флаг).
//  Ключ — regex по имени (ru/en). Первое совпадение побеждает.
// ════════════════════════════════════════════════════════════════════════
import { IMPLANT_MECH_EXTRA } from "./implant-mech-extra.mjs";

// traits: [ ... ] — дарованные трейты (показ; влияние — вручную/через трейт-предмет).
// skills: [ ... ] — бонусы навыков (показ).
// q:   {poor,good,best} — градации Качества (памятка).
// note: строка — ситуативное/важное.
//
// ── Директивы автоматизации Техночудес (Кибернетика Механикум) ──────────────
// energyMax: N        — +N к максимуму Катушки Потенции (energy.maxTotal).
// ironFocus: true     — Технофокус: его Качество может служить «Железом» для
//                       Техночудес (Poor −10 / Good +5 / Best +10 к связанным тестам).
// compensator: {poor,common,good,best} — бонус к тесту Компенсатора по Качеству
//                       (берётся МАКСИМУМ среди установленных имплантов).
// gen: [{res, amount, action, label, fromCognition?}] — действия генерации ресурса
//      (кнопки на вкладке ТЕХ). res: "cognition" | "energy". fromCognition —
//      конверсия ⚙→⚡ (стоимость в ⚙ за 1⚡, может меняться Качеством в обработчике).
// toggle: {label, note} — вкл/выкл-состояние (флаг "techActive" на предмете).

// Качество «Железа» → модификатор к тесту активации Техночуда и к I в формулах.
export const IRON_TEST_MOD = { poor: -10, common: 0, good: 5, best: 10, artisan: 10 };
export const QUALITY_ORDER = { poor: 0, common: 1, good: 2, best: 3, artisan: 4 };
export const QUALITY_LADDER = Object.freeze(["poor", "common", "good", "best"]);

export function ironModForQuality(q) {
  const k = String(q || "common").trim().toLowerCase();
  return IRON_TEST_MOD[k] ?? 0;
}
/** Наихудшее (наименьшее) Качество из списка — по правилам «Железа». */
export function leastQuality(qualities = []) {
  if (!qualities.length) return null;
  const rank = (q) => QUALITY_ORDER[String(q || "common").trim().toLowerCase()] ?? 1;
  return qualities.reduce((a, b) => (rank(b) < rank(a) ? b : a));
}

/** Сдвинуть Качество импланта вверх/вниз по шкале poor → common → good → best (artisan сохраняется). */
export function bumpImplantQuality(quality, steps = 1) {
  const raw = String(quality || "common").trim().toLowerCase();
  if (raw === "artisan") return "artisan";
  const baseIdx = QUALITY_LADDER.indexOf(raw);
  const idx = baseIdx >= 0 ? baseIdx : 1;
  const next = Math.max(0, Math.min(QUALITY_LADDER.length - 1, idx + (Number(steps) || 0)));
  return QUALITY_LADDER[next];
}

// ════════════════════════════════════════════════════════════════════════
//  Фреймы Механикум (DoomBC Core, стр. 273–274)
// ════════════════════════════════════════════════════════════════════════
export const MECHANICUS_FRAME_DEFS = Object.freeze({
  hominis:     Object.freeze({ id: "hominis",     ru: "Хоминис",       en: "Hominis",     re: /^(?:hominis|хоминис)(?:\s*\/|\s*$)/i,           overlay: false, compatibleWithMaximus: false }),
  engineseer:  Object.freeze({ id: "engineseer",  ru: "Технопровидец", en: "Engineseer",  re: /^(?:engineseer|технопровидец)(?:\s*\/|\s*$)/i,  overlay: false, compatibleWithMaximus: true }),
  explorator:  Object.freeze({ id: "explorator",  ru: "Эксплоратор",   en: "Explorator",  re: /^(?:explorator|эксплоратор)(?:\s*\/|\s*$)/i,    overlay: false, compatibleWithMaximus: true }),
  factor:      Object.freeze({ id: "factor",      ru: "Фактор",        en: "Factor",      re: /^(?:factor|фактор)(?:\s*\/|\s*$)/i,             overlay: false, compatibleWithMaximus: false }),
  lexmechanic: Object.freeze({ id: "lexmechanic", ru: "Лексмеханик",   en: "Lexmechanic", re: /^(?:lexmechanic|лексмеханик)(?:\s*\/|\s*$)/i,   overlay: false, compatibleWithMaximus: true }),
  artisan:     Object.freeze({ id: "artisan",     ru: "Ремесленник",   en: "Artisan",     re: /^(?:artisan|ремесленник)(?:\s*\/|\s*$)/i,       overlay: false, compatibleWithMaximus: true }),
  dominus:     Object.freeze({ id: "dominus",     ru: "Доминус",       en: "Dominus",     re: /^(?:dominus|доминус)(?:\s*\/|\s*$)/i,           overlay: false, compatibleWithMaximus: true }),
  reductor:    Object.freeze({ id: "reductor",    ru: "Редуктор",      en: "Reductor",    re: /^(?:reductor|редуктор)(?:\s*\/|\s*$)/i,         overlay: false, compatibleWithMaximus: true }),
  xenarite:    Object.freeze({ id: "xenarite",    ru: "Ксенарит",      en: "Xenarite",    re: /^(?:xenarite|ксенарит)(?:\s*\/|\s*$)/i,         overlay: false, compatibleWithMaximus: true }),
  maximus:     Object.freeze({ id: "maximus",     ru: "Максимус",      en: "Maximus",     re: /^(?:maximus|максимус)(?:\s*\/|\s*$)/i,          overlay: true,  compatibleWithMaximus: false })
});

const _FRAME_LIST = Object.values(MECHANICUS_FRAME_DEFS);
const _DOMINUS_CHASSIS_LEGS_RE = /tracked|гусениц|arachnid|арахнид|serpentine|серпентин/i;
const _ABEYANT_NAME_RE = /\babeyant\b|абейянт/i;

function _readItemFlag(item, key) {
  if (!item) return undefined;
  if (typeof item.getFlag === "function") return item.getFlag("warhammer-dbc", key);
  return item.flags?.["warhammer-dbc"]?.[key];
}

function _isInstalledImplantItem(item) {
  if (!item || (item.type !== "implant" && item.type !== "cybernetic")) return false;
  return Boolean(_readItemFlag(item, "installed"));
}

function _extractItemsArray(actorOrItems) {
  if (!actorOrItems) return [];
  if (Array.isArray(actorOrItems)) return actorOrItems;
  const raw = actorOrItems.items ?? actorOrItems;
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  if (typeof raw.values === "function") return [...raw.values()];
  if (typeof raw[Symbol.iterator] === "function") return [...raw];
  return [];
}

/** Определить ID фрейма Механикум по предмету или названию (или null). */
export function identifyMechanicusFrame(itemOrName) {
  if (!itemOrName) return null;
  let rawName = "";
  if (typeof itemOrName === "string") {
    rawName = itemOrName;
  } else if (typeof itemOrName === "object") {
    if (itemOrName.type && itemOrName.type !== "implant" && itemOrName.type !== "cybernetic") return null;
    rawName = String(itemOrName.name || "");
  }
  const clean = rawName.trim().replace(/^(?:frame|фрейм)\s+/i, "");
  if (!clean) return null;
  for (const def of _FRAME_LIST) {
    if (def.re.test(clean)) return def.id;
  }
  return null;
}

/** Является ли предмет/имя фреймом Механикум. */
export function isMechanicusFrame(itemOrName) {
  return Boolean(identifyMechanicusFrame(itemOrName));
}

/** Получает ли предмет +1 Качество от фрейма Максимус (вся бионика и кибернетика, кроме фреймов и биоимплантов). */
export function isQualityBoostEligible(item) {
  if (!item || (item.type !== "implant" && item.type !== "cybernetic")) return false;
  if (isMechanicusFrame(item)) return false;
  const cat = String(item.system?.category || "").trim().toLowerCase();
  if (cat === "bioimplant") return false;
  return true;
}

/** Эффективное Качество импланта с учётом +1 Качества от фрейма Максимус. */
export function effectiveImplantQuality(item, qualityBoost = 0) {
  const raw = String(item?.system?.quality || "common").trim().toLowerCase();
  const norm = (raw === "poor" || raw === "common" || raw === "good" || raw === "best" || raw === "artisan")
    ? raw
    : "common";
  if ((Number(qualityBoost) || 0) > 0 && isQualityBoostEligible(item)) {
    return bumpImplantQuality(norm, Number(qualityBoost) || 0);
  }
  return norm;
}

/** Активен ли переключатель импланта (уважает mech.toggle.defaultActive). */
export function isImplantToggleActive(item, mech = null) {
  const resolved = mech || implantMech(item?.name, item?.system?.category);
  const flag = _readItemFlag(item, "techActive");
  if (resolved?.toggle?.defaultActive) return flag !== false;
  return Boolean(flag);
}

/**
 * Свести активное состояние фреймов Механикум для актора (или массива предметов).
 * Учитывает наложение «Максимус» поверх совместимого базового фрейма,
 * нивелирование штрафов, переключатель Эксплоратора, ноги Доминуса и бонусы ресурсов.
 */
export function resolveActorFrameState(actorOrItems) {
  const items = _extractItemsArray(actorOrItems);
  let baseFrame = null;
  let baseItem = null;
  let hasMaximus = false;
  let maximusItem = null;
  let hasDominusChassisLegs = false;
  let hasActiveAbeyant = false;

  for (const it of items) {
    if (!_isInstalledImplantItem(it)) continue;
    const nm = String(it.name || "");
    const fid = identifyMechanicusFrame(it);
    if (fid === "maximus") {
      hasMaximus = true;
      maximusItem = it;
    } else if (fid) {
      // Если вдруг стоят и Хоминис, и специализированный фрейм — приоритет специализированному.
      if (!baseFrame || baseFrame === "hominis") {
        baseFrame = fid;
        baseItem = it;
      }
    }
    if (String(it.system?.category || "").toLowerCase() === "bionic" && _DOMINUS_CHASSIS_LEGS_RE.test(nm)) {
      hasDominusChassisLegs = true;
    }
    if (_ABEYANT_NAME_RE.test(nm) && _readItemFlag(it, "techActive") !== false) {
      hasActiveAbeyant = true;
    }
  }

  const baseDef = baseFrame ? MECHANICUS_FRAME_DEFS[baseFrame] : null;
  const maximusCompatible = Boolean(hasMaximus && (!baseDef || baseDef.compatibleWithMaximus));
  const maximusIncompatibleBase = Boolean(hasMaximus && baseDef && !baseDef.compatibleWithMaximus);
  const penaltiesNegated = Boolean(hasMaximus && baseDef && baseDef.compatibleWithMaximus);

  const exploratorFlag = baseFrame === "explorator" ? _readItemFlag(baseItem, "techActive") : undefined;
  const exploratorActive = baseFrame === "explorator"
    ? (penaltiesNegated ? true : exploratorFlag !== false)
    : false;

  const cognitionMaxMod = hasMaximus ? 5 : 0;
  const cognitionRegenMod = (baseFrame === "lexmechanic" ? 1 : 0)
    + (baseFrame === "explorator" && exploratorActive && !penaltiesNegated ? -1 : 0);
  const energyMaxMod = (hasMaximus ? 5 : 0)
    + (baseFrame === "lexmechanic" && !penaltiesNegated ? -2 : 0);
  const compBonusMod = (baseFrame === "explorator" && exploratorActive && !penaltiesNegated) ? -20 : 0;
  const nimbleRating = hasMaximus ? 10 : 0;
  const qualityBoost = hasMaximus ? 1 : 0;
  const runEqualsCharge = Boolean(baseFrame === "artisan" && !penaltiesNegated);
  const noHalfInfoWarding = Boolean(baseFrame === "artisan");
  const freeXenoosphere = Boolean(baseFrame === "xenarite");
  const slavoslovieRatingMod = (baseFrame === "engineseer" && !penaltiesNegated) ? 1 : 0;
  const nooAnimaCogCostMod = (baseFrame === "engineseer" && !penaltiesNegated) ? 1 : 0;
  const sizeNonSpdMod = (baseFrame === "reductor" && !penaltiesNegated) ? 1 : 0;
  const dominusAgPenalty = (baseFrame === "dominus" && !penaltiesNegated && !hasDominusChassisLegs && !hasActiveAbeyant)
    ? -20
    : 0;
  const friendlyCyberneticExcellence = Boolean(baseFrame === "dominus");
  const friendlyXenosExoticWeapon = Boolean(baseFrame === "xenarite");

  const summaryTags = [];
  if (cognitionMaxMod) summaryTags.push(`+${cognitionMaxMod}⚙ макс.`);
  if (cognitionRegenMod) summaryTags.push(`${cognitionRegenMod > 0 ? "+" : ""}${cognitionRegenMod}⚙/Ход`);
  if (energyMaxMod) summaryTags.push(`${energyMaxMod > 0 ? "+" : ""}${energyMaxMod}⚡ макс.`);
  if (compBonusMod) summaryTags.push(`${compBonusMod} Компенсатор`);
  if (nimbleRating) summaryTags.push(`Nimble (${nimbleRating})`);
  if (qualityBoost) summaryTags.push(`+${qualityBoost} Качество аугметики`);
  if (penaltiesNegated) summaryTags.push("Штрафы базового фрейма сняты");
  if (dominusAgPenalty) summaryTags.push(`${dominusAgPenalty} A (пешком)`);
  if (runEqualsCharge) summaryTags.push("Бег = Натиск");
  if (noHalfInfoWarding) summaryTags.push("Инфограждение без ÷2");
  if (freeXenoosphere) summaryTags.push("Ксеноосфера 0⚙");
  if (slavoslovieRatingMod) summaryTags.push(`+${slavoslovieRatingMod} рейтинг Славословий`);
  if (nooAnimaCogCostMod) summaryTags.push(`+${nooAnimaCogCostMod}⚙ Ноо/Анима`);
  if (sizeNonSpdMod) summaryTags.push(`+${sizeNonSpdMod} Размер (не SPD)`);
  if (baseFrame === "explorator" && exploratorActive) summaryTags.push("+30 Awareness");
  if (baseFrame === "explorator" && !exploratorActive) summaryTags.push("Системы Эксплоратора выкл.");
  if (baseFrame === "artisan" && !penaltiesNegated) summaryTags.push("−10 Уклонение");

  return {
    baseFrame,
    baseDef,
    baseItem,
    hasMaximus,
    maximusItem,
    maximusCompatible,
    maximusIncompatibleBase,
    penaltiesNegated,
    exploratorActive,
    hasDominusChassisLegs,
    hasActiveAbeyant,
    cognitionMaxMod,
    cognitionRegenMod,
    energyMaxMod,
    compBonusMod,
    nimbleRating,
    qualityBoost,
    runEqualsCharge,
    noHalfInfoWarding,
    freeXenoosphere,
    slavoslovieRatingMod,
    nooAnimaCogCostMod,
    sizeNonSpdMod,
    dominusAgPenalty,
    friendlyCyberneticExcellence,
    friendlyXenosExoticWeapon,
    summaryTags
  };
}

/** Дополнительные чипы механик для конкретного предмета-фрейма (помимо числовых system.effects). */
export function formatFrameExtraChips(item, frameState = null) {
  const fid = identifyMechanicusFrame(item);
  if (!fid) return [];
  const negated = Boolean(frameState?.penaltiesNegated && fid !== "maximus");
  const chips = [];
  switch (fid) {
    case "engineseer":
      chips.push("−2ч Крафт/ремонт");
      if (!negated) {
        chips.push("+1 рейтинг Славословий");
        chips.push("+1⚙ Ноо/Анима");
      }
      break;
    case "explorator": {
      const active = frameState ? frameState.exploratorActive : (_readItemFlag(item, "techActive") !== false);
      if (active) {
        chips.push("+30 Awareness");
        chips.push("Обзор 360°");
        if (!negated) {
          chips.push("−1⚙/Ход");
          chips.push("−20 Компенсатор");
        }
      } else {
        chips.push("Обзор 360° (системы выкл.)");
      }
      break;
    }
    case "factor":
      chips.push("+10 соц. (не-Механикум)");
      chips.push("Маскировка бионики");
      break;
    case "lexmechanic":
      chips.push("+1⚙/Ход");
      chips.push("Infused Knowledge");
      if (!negated) chips.push("−2⚡ макс.");
      break;
    case "artisan":
      chips.push("Инфограждение без ÷2");
      chips.push("+10 Крафт (порты)");
      if (!negated) {
        chips.push("−10 Уклонение");
        chips.push("Бег = Натиск");
      }
      break;
    case "dominus":
      chips.push("+1 полуд. (Команд./Прицел.)");
      chips.push("+1⚙/Ход (Cognis)");
      chips.push("Cybernetic Excellence друж.");
      if (!negated && (!frameState || frameState.dominusAgPenalty < 0)) {
        chips.push("−20 A пешком");
      }
      break;
    case "reductor":
      chips.push("Arcing авто за 1⚙");
      chips.push("Усиление техники за 2⚙");
      if (!negated) chips.push("+1 Размер (не SPD)");
      break;
    case "xenarite":
      chips.push("Ксеноосфера 0⚙");
      chips.push("For.Lore (Xenos) +0");
      if (!negated) chips.push("−20 соц. / −40 Команд.");
      break;
    case "maximus":
      chips.push("+5⚙ макс.");
      chips.push("+5⚡ макс.");
      chips.push("Nimble (10)");
      chips.push("+1 Качество аугметики");
      chips.push("Снимает штрафы фрейма");
      break;
    default:
      break;
  }
  return chips;
}

export const IMPLANT_MECH = [
  // ── БИОНИКА ────────────────────────────────────────────────────────────
  { re: /bionic arm|бионическ[а-яё]* рука/i,
    note: "Бионическая конечность: +2 к эффективному Поглощению этой частью тела. Встроенное оружие нельзя выбить.",
    q: { poor: "−10 на тонкие манипуляции пальцами, −5 WS/BS этой рукой.",
         good: "+10 на тонкие манипуляции пальцами.",
         best: "как Good.Q, плюс +5 WS/BS/S/A этой рукой и один спец-эффект (полость/инструмент/маг-хват/сенсор/синтекожа/рука Легиона)." } },
  { re: /bionic leg|бионическ[а-яё]* нога/i,
    note: "Бионическая конечность: +2 к эффективному Поглощению этой частью тела.",
    q: { poor: "−1 SPD; при Беге/Натиске тест A+0 или падение на полпути.",
         good: "Талант Sprint, +20 на прыжки.",
         best: "как Good.Q, плюс +5 WS/S/A ногами и спец-эффект (полость/выдвижной нож/грав-подошвы/Preternatural Speed/синтекожа)." } },
  { re: /bionic hearing|бионическ[а-яё]* слух/i,
    q: { poor: "−20 на тесты слуха (статика).", good: "+10 слух + встроенная вокс-бусина.", best: "как Good.Q + функции Best.Q глушащих беруш." } },
  { re: /bionic heart|бионическ[а-яё]* сердц/i,
    note: "Заменяет сердце. Если единственное и отключено (Haywire 7+) — потеря сознания, 1d10+5 в Т, смерть через T.b раундов.",
    q: { poor: "работает 1d5+3 лет, потом ломается.", good: "+10 Т против Усталости, +1 к T.b поглощения торсом.", best: "как Good.Q + экранировано от ЭМИ (−4 к Haywire), без Усталости от долгого Sprint." } },
  { re: /bionic lungs|бионическ[а-яё]* лёгк/i,
    q: { poor: "−10 Stealth (шипение), −10 на длительную тяжёлую работу.", good: "как Best.Q респиратор.", best: "как Best.Q ребризер." } },
  { re: /bionic scent|бионическ[а-яё]* нюх/i,
    q: { poor: "чует только опасные яды.", good: "+10 нюх.", best: "как Good.Q + идти по следу (+20 Survival), блок неприятных запахов." } },
  { re: /bionic eye|бионическ[а-яё]* глаз/i,
    q: { poor: "нет цветов, зернистое изображение.", good: "как Best.Q фото-визор + ретинальный дисплей + пикт-кастер.", best: "как Good.Q + +10 зрение и спец-эффект (лаз-пистолет/визор/магнокуляр/подсветка/детали/270°/спектры/анти-Хаос/незаметность)." } },
  { re: /gastral|гастрал/i,
    q: { poor: "−1d5+10 Т, болезненная худоба.", good: "иммунитет к пищевым отравлениям, переваривает гниль.", best: "как Good.Q + иммунитет ко всем съеденным ядам, Awareness+0 — химсостав пищи." } },
  { re: /cortical implant|кортикальн[а-яё]* имплант/i,
    skills: ["+20 Logic/Знания (важная информация)"],
    note: "Восстанавливает мозг после травмы. При Haywire — Оглушение на период отключения.",
    q: { poor: "стирает личность → сервитор.", good: "Unnatural I (+2), +20 Logic/Знания.", best: "как Good.Q + спец (доп. глаза/бонус-полудействие/защита разума/ЭМИ-щит/ретинальный дисплей без глаз)." } },

  // ── КИБЕРНЕТИКА ────────────────────────────────────────────────────────
  { re: /cranial armour|черепн[а-яё]* брон/i,
    note: "Микропластины пластали в черепе. +1 AP в голову (склад. с бронёй).",
    q: { poor: "−1 I и −1 F (заклёпки мешают).", good: "также −1 к крит-эффекту в голову.", best: "+2 AP в голову, −1 раунд Оглушения от попаданий в голову." } },
  { re: /subdermal armour|подкожн[а-яё]* брон/i,
    note: "Сетка брони под кожей. +2 AP в торс/руки/ноги (склад. с бронёй).",
    q: { poor: "−10 A (сковывает).", good: "AP поглощает урон от Горения.", best: "как Good.Q + −1 крит в торс, −2 в руки/ноги." } },
  { re: /synthmusc|синтемускул|синтемышц/i,
    note: "Электрофибромышцы. Unnatural S (2) (если ещё не выше).",
    q: { poor: "1 Усталости за каждый час использования.", good: "Unnatural S (4), но −10 A.", best: "как Good.Q без штрафа A." } },
  { re: /skeletal petrifaction|скелетн[а-яё]* укреплен/i,
    traits: ["Bulging Biceps", "Iron Jaw", "Stonewall"],
    note: "Кости пропитаны адамантием. +2 Dmg безоружным, +50% вес, иммунитет к переломам/потере конечностей. Natural Weapons → Deadly Natural Weapons.",
    q: {} },
  { re: /autosangu|автосангв/i, traits: ["Regeneration"],
    note: "Наномашины в крови. Иммунитет к Обескровливанию, авто-затягивание Кровотечения, всегда «легко ранен» для лечения. Регенерация: Poor 24ч / Good 1ч / Best 10мин." },
  { re: /pain ward|болеогражд/i,
    note: "Игнорирует крит-эффекты от боли, иммунитет к пыткам болью, авто-успех против паники от Горения." },
  { re: /blade tine|когт.?-?лезв/i,
    note: "Выдвижные лезвия из пальцев. +5 Medicae (хирургия/ПП)/Interrogate. Оружие: Когти.Р 1d5+2 R, Pen 2, Razor Sharp.",
    q: { poor: "1d5 R, Pen 0.", good: "+ Tearing (вибро).", best: "как Good.Q + Toxic(0) (железа-токсины)." } },
  { re: /neural tine|нейральн[а-яё]* когт/i, skills: ["+20 соц./допрос/пытки (при контакте)"],
    note: "Мономолекулярные лезвия под ногтями + индукторы боли/внушаемости.",
    q: { poor: "не подавляет боль.", good: "+25.", best: "+30, безоружные атаки получают Shocking (накопит. −10)." } },
  { re: /embedded auspex|встроен[а-яё]* ауспекс/i, note: "Ауспекс встроен в тело, данные напрямую в мозг; не занимает рук. Действует как обычный ауспекс своего Качества." },
  { re: /internal battery|внутрен[а-яё]* батар/i, note: "Слот под батарею лаз-оружия/сверхконденсатор в грудной клетке. Зарядка: Poor 24ч / Good 4ч / Best 1ч на 1 Энергии. Пока заряжается: +10 против жара, −10 против холода." },
  { re: /memorance|меморанс/i, note: "Записывает все 5 чувств. Просмотр записи отключает обычные чувства. Объём: Poor 4ч / Good 3 суток / Best 9 суток." },
  { re: /\bmiu\b|мысле-импульс|миу/i, skills: ["+10 Operate/Tech-Use подключённой машины"],
    note: "Управление машиной мыслью, сенсоры машины как свои. Good.Q: +бонус на Awareness/Dodge/Logic/Inquiry/WS/BS через машину. Best.Q: +20." },
  { re: /interface port|интерфейсн[а-яё]* порт/i, skills: ["+20 тесты с подключённой техникой"], note: "Разъём под конкретную технику. Качество — только внешний вид." },
  { re: /voidskin|пустотн[а-яё]* кож/i, note: "Уменьшает урон от вакуума/декомпрессии на 3 (мин.1), нет Blinding в вакууме. Good.Q: −5. Best.Q: закрытый рот → как пустотная броня без O2." },
  { re: /sonic shrieker|звуков[а-яё]* крикун/i, note: "Еретический имплант в горле. Оружие: пистолет 3м, 2d10+5, Concussive(2), Extreme(8), Independent. Перезарядка Poor 4ч / Good 10мин / Best 3 Хода; 3 Хода немоты после выстрела." },
  { re: /neuroconnector crown|корона нейрон?(?:ко)?ннектор/i, note: "Подключение к силовой броне/экзо как MIU, −10 к штрафу брони на A, +10 Max.A, ощущение брони как кожи. Poor: −10 I/F. Good: доп. зрение/слух. Best: −15 штраф A, +15 Max.A." },

  // ── ПСИБЕРНЕТИКА ───────────────────────────────────────────────────────
  { re: /primaris circuits|примарис цеп/i, note: "При Феномене (не от усил. режима) тест W+10: за Успех −5 к Феномену, но 1d5+1 в W. Poor: 1d10+1 в W. Good: без урона при Провале. Best: тест с Преимуществом." },
  { re: /aether veins|эфирн[а-яё]* жил/i, note: "Поддержание 1 психосилы без штрафа тPR, −10 к Феномену в усил. режиме. Нельзя жёсткую броню на торсе без ранца-модуля." },
  { re: /sanction circuit|санкцион[а-яё]* цеп/i, note: "Пульт вкл/выкл; активны — псайкер не манифестирует. В усил. режиме −30: успех → перегрузка (1d5 в I), провал → нет Феномена, 1 Усталости + Ступор." },
  { re: /null-?inhibitor|нуль-?ингибитор/i, note: "«Сужает» поле Парии до 1м, отключает касание к не-псайкерам, касание к псайкеру/демону = как к человеку. Вкл/выкл свободным действием." },
  { re: /psybernetic amplifier|псайбернетическ[а-яё]* усилител/i, note: "Даёт Psyker (PR 1d5), фокус случайной дисциплины, 1d5+2 психосил, Несвязанный. Не-Хаосит: +3d10+10 Порчи. Тест W+10−5×бPR или безумие." },

  // ── МЕХАНИКУС / СКИТАРИИ (ключевое) ─────────────────────────────────────
  { re: /respirator unit|респиратор/i, skills: ["+30 против вдыхаемых газов"], note: "Кибер-замена дыхательной системы; работает как респиратор своего Качества." },
  { re: /cranial circuitry|черепн[а-яё]* цеп/i, note: "Понимание/общение на Бинарном Канте ×50 скорости." },
  { re: /electro-?graft|электро-?имплант|электро-?графт/i, skills: ["+5 (и более) на управление машинами"], note: "Интерфейс через нейро-порты (заменяет до 2 членов экипажа). Poor: 1 чл.; Good: +5 управление; Best: +10 управление." },
  { re: /electoo-?inductor|электу-?индуктор/i,
    note: "Порты в ладонях для поглощения/отдачи энергии. Полное действие Tech-Use+0: зарядка Катушки Потенции от батарей и электросетей (1⚡ за Успех до лимита источника).",
    q: { poor: "−10 на тесты зарядки.", good: "+10 на тесты зарядки.", best: "+20 на тесты зарядки." } },
  { re: /potentia coil|потенциа коил|катушк[а-яё]* потенц/i,
    note: "Энергетический банк (3⚡; Poor 1 / Good 5 / Best 7). Снятие Усталости 2⚡ за 1 Усталость (не убирает потребность во сне).",
    q: { poor: "1 заряд ⚡.", good: "5 зарядов ⚡.", best: "7 зарядов ⚡." } },
  { re: /noospheric uplink|ноосферн[а-яё]* (?:подключен|аплинк)/i, ironFocus: true,
    note: "Свободным действием подключение/отключение от Ноосферы; удалённый доступ к данным, кибернетике и силовой броне с воксом/ноосферой.",
    q: { poor: "−10 на тесты работы с Ноосферой.", good: "+5 на тесты работы с Ноосферой.", best: "+10 на тесты работы с Ноосферой." } },
  { re: /lex inviolate|лекс (?:неприкоснов|инвиолат)/i,
    note: "Защитные контуры Скитариев: −20 на вражеские Техночудеса, нацеленные на бионику и кибернетику носителя.",
    q: { poor: "−10 вместо −20.", good: "−30 вместо −20.", best: "−40 вместо −20." } },
  { re: /scrapcode fracture|излом скрапкод|скрапкодов[а-яё]* разлом/i,
    note: "Иммунитет к кодам командования Механикум; носитель может игнорировать Техночудеса, нацеленные на его собственную бионику и кибернетику." },
  { re: /prehensile dataspike|цепк[а-яё]* даташип/i,
    note: "При рукопашном попадании союзные техножрецы в Ноосфере получают приоритетный Ноосферный Контроль над бионикой, кибернетикой и силовой бронёй цели." },
  { re: /sicarian efm|сикарианск[а-яё]* эфм/i,
    note: "Электрофибромышцы в бионике. Unnatural S (+2).",
    q: { poor: "−10 A.", good: "+1 Успех на успешные тесты S.", best: "как Good.Q + +5 WS." } },
  { re: /crux mechanicus|крукс механикус/i, traits: ["Machine (+2)"], skills: ["+10 соц./Командование Скитариями"],
    note: "Органы/мозг → машинные аналоги. Unnatural S (+2), Unnatural T (+2), Machine (+2)." },
  { re: /iron fist|железн[а-яё]* кулак/i, traits: ["Multiple Arms (+1)"], note: "Освобождает ресурс на ещё одну конечность. В комплекте — бионич. рука с универс. портом." },
  { re: /pteraxii talons|когти птераксии/i, note: "Стопы → когти. Атака ногами: Когти.Р 1d10+2 R, Pen 4, Reinforced; хват ногами; −2 SPD пешком." },
  { re: /aggression module|модуль агрессии/i, traits: ["Frenzy"], note: "Избегания в Ярости без ограничений, авто-выход из Ярости. Good: + Cold Fury, Fire in Blood. Best: без штрафа BS в Ярости." },
  { re: /target focus module|модуль прицельн[а-яё]* фокус/i, note: "Unnatural BS (+2), 1×Ход переброс BS. −30 на пассивные Awareness." },
  { re: /protector servomatrix|сервоматрица протектор/i, traits: ["Fanatic"], note: "+10 Ран (Good 13/Best 16), Fanatic (обязан при атаке на командира), +1 Реакция на Fanatic." },
  { re: /marshal crown|корона маршала/i, traits: ["Binary Dominion"], note: "Как Импланты Механикум для Binary Dominion; +1 полудействие/Ход на Командование, но −20 на атаки при использовании." },
  { re: /blessed autosimulacra|благословенн[а-яё]* автосимулякр/i, traits: ["Regeneration (1)"], note: "Микро-дроны затягивают раны; подавляет лучевую болезнь." },

  // ── КИБЕРНЕТИКА МЕХАНИКУМ: ЭНЕРГОСИСТЕМЫ ─────────────────────────────────
  { re: /gordii collector|гордийск[а-яё]* коллектор/i,
    gen: [{ res: "energy", amount: 1, action: "extended", label: "Медитация под ярким светом: +1⚡" }],
    note: "R:0. Раскладной зонд солнечных батарей в шее. Медитация под ярким светом → +1⚡ (тусклый свет — дольше по решению ГМа).",
    q: { poor: "15 минут медитации на +1⚡.", good: "1 минута.", best: "2 Хода." } },

  { re: /flesh furnace|печь плоти/i,
    toggle: { label: "Печь Плоти активна", note: "Пока активна: +1⚡/час и бонус Компенсатора, но 1 приём пищи или 1 Усталость (несбрасываемая тратой ⚡) в час." },
    compensator: { poor: 0, common: 10, good: 10, best: 15 },
    compensatorRequiresToggle: true,
    note: "R:1. Химический реактор в ЖКТ. Активна → +1⚡/час и +10 на тесты Компенсатора. Бесполезна для полных киборгов.",
    q: { poor: "не даёт бонуса на Компенсатор.", good: "восстанавливает каждые 30 минут вместо часа.", best: "как Good.Q, но +15 вместо +10 на Компенсатор." } },

  { re: /manipulus motive|мотивн[а-яё]* банк/i,
    energyMax: 5,
    note: "R:2. Банк мотивирующей силы на груди. +5 к максимуму Катушки Потенции; 3 манипулятора (не атакуют); Электу-Индукторы +20 и зарядка за полудействие.",
    q: { poor: "нет бонуса на тест Электу-Индукторов.", good: "+30 вместо +20 на Электу-Индукторов.", best: "как Good.Q + 4 манипулятора; всеми 4-мя — зарядка за свободное действие." } },

  { re: /infernia coil|катушка инферни/i,
    compensator: { poor: 10, common: 10, good: 15, best: 20 },
    note: "R:3. Катушка Потенции с плененным демоном. Опционально при тесте Компенсатора: +10 к тесту, но −5 к Пределу Крит.Провала; на Крит.Провале — Феномен.",
    q: { poor: "−10 вместо −5 к Пределу Крит.Провала.", good: "+15 вместо +10 на Компенсатор.", best: "+20 вместо +10 на Компенсатор." } },

  { re: /solar converter|солнечн[а-яё]* конвертер/i,
    toggle: { label: "Солнечный Конвертер активен", note: "Пока активен: +1⚡ в начале Хода; но любой Крит.Эффект в торс +2 и Энергетический, 2d10 урона в Т от радиации." },
    gen: [{ res: "energy", amount: 1, action: "turn", label: "Начало Хода: +1⚡" }],
    compensator: { best: 5 },
    note: "R:3. Миниатюрный термоядерный реактор. Активен → +1⚡ в начале Хода.",
    q: { poor: "+1⚡ каждый второй Ход.", good: "не усиливает Крит.Эффекты и не наносит урон в Т.", best: "как Good.Q + +5 на тесты Компенсатора." } },

  { re: /cold fusion engine|двигател[а-яё]* холодного синтез/i,
    gen: [{ res: "energy", amount: 1, action: "half", fromCognition: 3, label: "Конверсия ⚙→⚡" }],
    note: "R:4. Реактор ТЭТ из неполного СШК. Потратить любое число ⚙ → 1⚡ за каждые 3⚙ (Качество меняет цену/действие).",
    q: { poor: "конверсия 1⚡ за 4⚙.", good: "за свободное действие, но 1⚡ за 4⚙.", best: "за свободное действие 1⚡ за 3⚙, или за полудействие 1⚡ за 2⚙." } },

  // ── КИБЕРНЕТИКА МЕХАНИКУМ: ТЕХНОФОКУСЫ (Железо для Техночудес) ────────────
  { re: /efm circuits|эфм цеп/i, ironFocus: true,
    note: "R:1. Технофокус. Свободным действием +3 SPD пешком до начала следующего Хода, затем тест Т+0 (как Компенсатор) или потратить 1⚡. Требует бионич. ноги / Синтемышцы / Трейт Machine.",
    q: { poor: "−10 к связанным тестам Техночудес.", good: "+5.", best: "+10." } },

  { re: /hasta numerica|гаста нумерик/i, ironFocus: true,
    note: "R:1. Технофокус. Агрессивные рутины контроля: при Ноосферном Контроле оператор устройства должен выиграть встречный Tech-Use(I)+0, чтобы не дать жрецу доступ (иначе доступ закрывается автоматически).",
    q: { poor: "−10 к связанным тестам Техночудес.", good: "+5.", best: "+10." } },

  { re: /noospheric emitters|ноосферн[а-яё]* эмиттер/i, ironFocus: true,
    note: "R:1. Технофокус. Лес антенн: цена генерации Ноосферы в Пустошах/Ксеноосфере −1⚙. Работает как Вокс-Кастер равного Качества. Свободным действием втянуть/выдвинуть (втянуты — не работает, но не виден).",
    q: { poor: "−10 к связанным тестам Техночудес.", good: "+5.", best: "+10." } },

  { re: /ferric lure|ферромагнитн[а-яё]* имплант/i, ironFocus: true,
    note: "R:2. Технофокус. При свободной руке — потратить 1⚡, Полудействие (Физ./Мент./Незримое): притянуть в руку металлический (хотя бы наполовину) предмет до 5 кг в пределах 20 м, если он не закреплён и никем не держится.",
    q: { poor: "−10 к связанным тестам Техночудес.", good: "+5.", best: "+10." } },

  { re: /logis engine|логис движител/i, ironFocus: true,
    gen: [{ res: "cognition", amount: 2, action: "reaction", label: "Реакция: +2⚙" },
          { res: "cognition", amount: 1, action: "half", label: "Полудействие: +1⚙" }],
    note: "R:2. Технофокус. Ментальным действием: 1 Реакция → +2⚙, или полудействие → +1⚙ (священная когитационная машина Лексмехаников берёт часть вычислений).",
    q: { poor: "−10 к связанным тестам Техночудес.", good: "+5.", best: "+10." } },

  { re: /luminen capacitors|люмин[а-яё]* конденсатор/i, ironFocus: true,
    note: "R:2. Технофокус. 10 минут медитации над батареей + тест на Т (как Компенсатор): батарея заряжается независимо от исхода, но за каждый Провал −1⚡ (или 1 Усталость), не более ⚡ от полной разрядки. Сложность: +10 мелкая/светосфера/вокс-бусина/инфопланшет; +0 лазган/визор/вокс-кастер; −10 сверхконденсатор/автодверь/сервочереп; −20 лазпушка/сервитор/батарея силовой брони; −30 когитатор/ксенотех.",
    q: { poor: "−10 к связанным тестам Техночудес.", good: "+5.", best: "+10." } },

  { re: /maglev coils|маглев спирал/i, ironFocus: true,
    note: "R:2. Технофокус. При падении: Реакция + 1⚡ → замедлить падение и приземлиться на ноги без урона от падения.",
    q: { poor: "−10 к связанным тестам Техночудес.", good: "+5.", best: "+10." } },

  { re: /sanctus canister|канистра санктус/i, ironFocus: true,
    note: "R:2. Технофокус. Тратой 1⚙ — переброс теста против ядов, пост-эффектов наркотиков, зависимости, болезней, Оглушения, получения Усталости (кроме как от траты ⚡). 6 инжекторов под инъекции (свободное действие/по условию). Замедляет старение ×10.",
    q: { poor: "−10 к связанным тестам Техночудес.", good: "+5.", best: "+10." } },

  { re: /repository of moravec|репозитор[а-яё]* моравек/i, ironFocus: true,
    note: "R:3. Технофокус. При активации АТАКУЮЩЕГО Техночуда — потратить 1⚙, чтобы оно игнорировало Трейты Daemonic, From Beyond, Stuff of Nightmares, но получило тип Анима. Техночудеса, использующие этот имплант как Железо, имеют этот эффект по умолчанию, без траты ⚙.",
    q: { poor: "−10 к связанным тестам Техночудес.", good: "+5.", best: "+10." } },

  { re: /runic circuits|руническ[а-яё]* цеп/i, ironFocus: true,
    note: "R:3. Технофокус. Техножрец использует I вместо W во всех тестах против психосил, Одержимости и прочих вызванных Варпом эффектов.",
    q: { poor: "−10 к связанным тестам Техночудес.", good: "+5.", best: "+10." } },

  // ── КИБЕРНЕТИКА МЕХАНИКУМ: ПРОЧЕЕ ───────────────────────────────────────
  { re: /cyberleash|киберпривяз/i,
    note: "R:1. Управление сервочерепами как мехадендритами (свои WS/BS/I/P/W/Навыки/Таланты); их движение может стоить 1⚙ вместо полудействия (до 2/Ход на череп), «бесплатно» при удержании позиции. Занимает слоты Кибер-Мантии.",
    q: { poor: "1 сервочереп.", good: "3.", best: "4, один не тратит слот Кибер-Мантии." } },

  { re: /dragon tongue|дракон[а-яё]* язык/i,
    note: "R:1. Пистолет (Compact) вместо челюсти, получает Independent. Выдвигается, чтобы есть/пить (теряя вкус).",
    q: { poor: "в Ход стрельбы нельзя говорить; Респ. Блок не активирует Техночудеса (отключая их Процессы).", good: "без Compact или неотличим от Респ. Блока; первый выстрел по не знающему — Врасплох (+30, без Избегания).", best: "оба эффекта Good.Q." } },

  { re: /unctor cognis|унктор когнис/i,
    note: "R:1. 2 коротких мехадендрита: раз/Ход свободным действием подключить/отключить своё высокотех. оружие. Оно получает Cognis, считается интегрированным и с модификацией Chains. 1 слот Кибер-Мантии.",
    q: { poor: "1 дендрит.", good: "выпавшее оружие висит на дендрите как на удобной разгрузке.", best: "как Good.Q + подключение к оружию врага в контролируемой Борьбе; зарядка Катушки от батарейного оружия свободным действием (раз/Ход)." } },

  { re: /all-?seeing eye|всевидящее око/i, traits: ["Dark Sight"],
    note: "R:2. Многоспектральное зрение (тепло/радиация/вокс — отдельные зрения), Трейт Dark Sight, иммунитет к Blinding, функционал ретинального дисплея/пикт-кастера/магнокуляра равного Качества.",
    q: { poor: "нет цветов, зернисто.", good: "+10 на все тесты зрения.", best: "+20 на тесты зрения и круговой обзор." } },

  { re: /cog occultaris|шестерня оккультарис/i,
    note: "R:2. Шифрует потоки данных: засечь его Техночудеса Ноосферным Сканированием — 3 Успеха вместо 1.",
    q: { poor: "2 Успеха.", good: "4 Успеха.", best: "5 Успехов." } },

  { re: /embedded refractor|встроен[а-яё]* рефрактор/i,
    note: "R:2. Технологический щит-купол 1-35/10, совместим с другим тех-щитом без взаимной перегрузки (высший рейтинг). Реактивация после перегрузки: 1⚡+3⚙ свободным действием. Расширение купола до 3м: 1⚙ (не от атак изнутри).",
    q: { poor: "не расширяется, 1-35/20.", good: "1-40/5 без расширения.", best: "1-45/1 без расширения, 1-35/1 расширен." } },

  { re: /energeia enhancer|энергейя усилител/i,
    note: "R:2. При выстреле из лаз/плазма/оружия Механикум в бионике: 1/2/3⚡ (по RoF) → +1 кубик урона и −1 Надёжность на выстрел. Quad/Maximal/Storm/Twin-Linked умножают расход.",
    q: { poor: "−2 Надёжность вместо −1 и +1⚙ на активацию.", good: "не уменьшает Надёжность.", best: "как Good.Q + свойство Extreme (9/−1)." } },

  { re: /excursion field|прогулочн[а-яё]* поле/i,
    toggle: { label: "Прогулочное Поле активно", note: "Аура до 5м: чистый воздух, очистка от ядов/дыма/болезней, стоп ветра/мусора, фон. радиация −3. Активация 2⚙, поддержка 1⚙/Ход (Процесс)." },
    note: "R:2. Защитная аура среды. Активация 2⚙, Процесс 1⚙/Ход.",
    q: { poor: "не создаёт воздух в вакууме/непригодной атмосфере, без защиты от радиации.", good: "Flyer (3) в невесомости, полный блок фон. радиации.", best: "как Good.Q, но не тратит ⚙." } },

  { re: /fabrication module|модуль фабрикаци/i,
    note: "R:2. Мини-кузница: не нужны материалы для ремонта/модификации/Крафта предметов/техники/Machine Размером до 1 (кроме особо редких — адамантий/психокристаллы).",
    q: { poor: "только металлы и пластики.", good: "+5 на тесты, где используются материалы.", best: "+10." } },

  { re: /gyroscopic anchors|гироскопическ[а-яё]* якор/i,
    note: "R:2. Потратить 2⚙: Встать свободным действием (даже вне Хода), проигнорировать Сбивание/смещение против воли (кроме телепортации), или на 1 Раунд игнорировать штрафы за нестабильную платформу.",
    q: { poor: "3⚙.", good: "1⚙.", best: "раз/Раунд бесплатно, далее 1⚙." } },

  { re: /manus poenae|манус поэна/i,
    note: "R:2. Турель с грав-суспензорами: длинная винтовка/винтовка/пистолет получает Cognis и Independent. Не-пистолет стреляет только при активации Cognis тратой 1⚙.",
    q: { poor: "активация Cognis 2⚙.", good: "стреляет из любого оружия без активации.", best: "как Good.Q, активация Cognis 0⚙." } },

  { re: /noise reductor|шумов[а-яё]* редуктор/i,
    note: "R:2. Свободным действием 1⚙ → Трейт Sonar Sense до начала следующего Хода.",
    q: { poor: "активация 2⚙.", good: "+10 слух, даже когда не включён.", best: "+20 слух, всегда активен без ⚙." } },

  { re: /omnion shield|омнион[а-яё]* щит/i,
    note: "R:2. Нейтрализует ионизирующую радиацию в куполе: иммунитет к фон. радиации и Rad, но свои сенсоры радиации ничего не засекают.",
    q: { poor: "только фон. радиация, не свойство Rad.", good: "не мешает сенсорам радиации.", best: "как Good.Q + защищает всех в 5м (радиус меняется свободным действием раз/Ход)." } },

  { re: /blade of elder samael|клинок старца саму/i,
    note: "R:3. При попадании рукопашной/безоружной атакой рукой (до Уклонений): 2⚡+3⚙ → всем попаданиям +10 Pen, Extreme (9/−1), Power Field, Lance и −15 к рейтингу тех-щитов цели (до порога перегрузки).",
    q: { poor: "3⚡/5⚙.", good: "2⚡/1⚙.", best: "1⚡/0⚙." } },

  { re: /cage of elder taxiarch|клеть старца такси/i,
    toggle: { label: "Гаол-поле усилено (1⚡: ×2 Haywire, аура 3 м)", defaultActive: false, note: "Раз/Ход Свободным действием 1⚡ (Good: без траты Реакций): удвоить снижение Haywire для себя (−4 / Best −6) и раздать базовое (−2/−3) союзникам в 3 м." },
    note: "R:3. Любой Haywire −2. Раз/Ход свободным действием 1⚡ → удвоить для себя (−4 Haywire) и расширить обычный эффект на всех в 3м до начала следующего Хода.",
    q: { poor: "только пассивный эффект.", good: "активируется вне Хода как реакция на попадание в Haywire, без траты Реакций.", best: "как Good.Q, −3/−6 Haywire." } },

  { re: /heart of elder stephanus|сердце старца стеф/i,
    note: "R:3. +2 AP на всех частях (авто через эффекты). При непоглощённом уроне — потратить любое число ⚙: +5 AP за каждую против ЭТОГО попадания (не всей атаки).",
    q: { poor: "3 AP за ⚙.", good: "7 AP за ⚙.", best: "10 AP за ⚙." } },

  { re: /strings of elder sophos|нити старца соф/i,
    note: "R:3. Попав рукопашной мехадендритом (можно без урона) по цели с Machine/Имплантами Механикум/Латами Скитарии/в силовой броне: +10 на все Техночудеса против неё до разрыва контакта. Контакт 3+ мехадендритами с генерирующей ⚙ целью — она генерирует на 1⚙ меньше, персонаж +1⚙ в начале её Хода.",
    q: { poor: "+5, без «воровства» ⚙.", good: "воровство при 2 мехадендритах (2⚙ при 5+).", best: "как Good.Q + +3 за контакт на прочие тесты против цели." } },

  { re: /\babeyant\b|абейянт/i,
    toggle: { label: "Подключён к Абейянту", defaultActive: true, note: "Свободным действием раз/Ход: подключение даёт Flyer, Размер мин. 1, +2⚙ и +1⚡/Ход (Poor: +1⚙/+0⚡), +20 Компенсаторы, перебросы Техночудес/Tech-Use." },
    compensator: { poor: 0, common: 20, good: 20, best: 20 },
    compensatorRequiresToggle: true,
    cognitionRegen: { poor: 1, common: 2, good: 2, best: 2 },
    cognitionRegenRequiresToggle: true,
    gen: [{ res: "cognition", amount: 2, action: "turn", label: "Абейянт: +2⚙/Ход" },
          { res: "energy", amount: 1, action: "turn", label: "Абейянт: +1⚡/Ход" }],
    traits: ["Flyer (5)"],
    note: "R:4. Парящий трон. Подключённый: +2⚙ и +1⚡/Ход, +20 Компенсаторы, переброс Техночудес и встречных Tech-Use; Flyer, +20 аблативных Ран, доп. полудействие на движение. AP до 10 и T.b до 8, если ниже.",
    q: { poor: "Раны 20/AP 8/T.b 6, +1⚙/+0⚡ в Ход, без бонусов Компенсаторов/перебросов.", good: "Раны 25/AP 12/T.b 9, Flyer (6).", best: "Раны 30/AP 14/T.b 10, Flyer (7)." } },

  { re: /cortex bank|кортикальн[а-яё]* банк/i,
    gen: [{ res: "cognition", amount: 1, action: "turn", label: "Кортикальный Банк: +1⚙/Ход (мозг)" }],
    note: "R:4. До 3 вторичных мозгов (по 4 Навыка Знаний): доп. броски на эти тесты, лучший результат. Каждый мозг вырабатывает 1⚙ в начале Хода (накопление до 4⚙); ментальным полудействием перенести всю ⚙ мозга себе.",
    q: { poor: "1 контейнер.", good: "⚙ одного мозга (фикс.) как своя, только на Процессы/Ноосферу.", best: "⚙ одного мозга (фикс.) как своя." } },

  { re: /thrall of stone|тралл камня/i, traits: ["Parasite (ИИ)"],
    note: "R:5. Изуверский ИИ ТЭТ: свободным действием дать команду и время активации — Тралл получает контроль над телом (Parasite). Тралл: WS/BS/I/P/F 95, Unnatural (8) на них, W 50, From Beyond; полная ⚙ в начале Хода, до 4 полудействий (половина — не физические). Крайне опасен для дачи свободы." },

  // ── АРСЕНАЛ МЕХАНИКУМ И СЕРВИТОРЫ (книга «Механикум и Сервиторы») ────────
  { re: /sicarian battle armour|боевые латы сикарийца/i,
    energyMax: 1,
    traits: ["Nimble (10)"],
    skills: ["+10 Stealth (+20 промпустошь/город)"],
    note: "R:1 (+1 не-Механикум). Броня 6/6/5/5 (Conductive, Sealed, Void; 6 модов). Аегиум: Nimble (+10), −20% веса тела. Мантия Искателя (смена био-конечностей 5 мин). Актуаторные Банки (1⚡, иммунитет к усталости от бега/марша). Черепные Цепи, Ноосферный Фид, Катехизисы Командования." },
  { re: /emotional vault|хранилище эмоций/i,
    note: "R:1 (+1 не-Механикум). Запись эмоций 720 ч + 2 порта на затылке. Выдать ложные эмоции: Deceive(I)+0 vs Tech-Use(I)+0 или Scrutiny.",
    q: { poor: "ресурс 24 ч.", good: "ресурс 1 год.", best: "100 лет; +10 на все Социальные тесты и +30 на Scrutiny." } },
  { re: /retribution code|код возмездия/i,
    note: "R:1 (+1 не-Механикум). При гибели закрепляется на убийце на I.b раундов (+60 к обнаружению по Воксу/Ноосфере), затем отпечаток I.b недель. Считается Техночудом.",
    q: { poor: "1 раунд, остаток I.b раундов.", good: "блокируется лишь техноассасином, дискордантом и другим измерением.", best: "блокируется лишь техноассасином." } },
  { re: /beta[\s–-]*wave generator|генератор бета[\s–-]*волн/i,
    skills: ["+20 провокация врага"],
    note: "R:2 (+1 не-Механикум). Полное действие: Blast (max(I.b, 10)) — смертные Люди, скитарии и сервиторы могут Своб. действием войти в Ярость. Пассивно: +20 на провокации.",
    q: { poor: "не могут выйти из Ярости 2d10 раундов.", good: "действует на Животных.", best: "действует на всех с человеческой генетикой (абхуманы) и когнитивными имплантами." } },
  { re: /mnemonic inload spike|мнемоническ[а-яё]* загрузочн[а-яё]* шип/i,
    note: "R:2 (+1 не-Механикум). Односторонняя передача знаний (= завершённое обучение с I.b успехами Учителя). В бою: примитивный нож + Mono, Rng 3–5; неверный порт (Сочленение −40) → Tech-Use+10 vs Tech-Use/T (урон I или Усталость).",
    q: { poor: "Rng 1, атака лишь по обездвиженным.", good: "бросок на Успехи в конце обучения.", best: "совместим с портами некронов, тау, вотаннов и друкхари." } },
  { re: /adamantine hand|адамантинов[а-яё]* рука/i,
    note: "R:3 (+1 не-Механикум). Best.Q бионическая рука: +6 Поглощения к руке, Mighty, Reinforced, Unnatural S (8) этой рукой. Полудействие перед ударом → ×2 S.b. Хват Р+П (перенастройка за 2 ч).",
    q: {} },
  { re: /aspergillum of tarentum|аспергилла тарента/i,
    toggle: { label: "Священные масла Аспергиллы активны", note: "Полудействие (Blast I.b): +1 Надёжность, +1 AP (вкл. Сочленения), +1 Dmg хай-тек оружию союзникам Механикум до конца боя/сцены (10 активаций/капсула)." },
    note: "R:3 (+1 не-Механикум). Распылитель священных масел (Blast I.b).",
    q: { poor: "только распыление без бонусов.", good: "+1 Качество всему снаряжению Механикум до конца боя/сцены.", best: "как Good.Q + 1 доп. Полудействие на Техночудеса или Командование через Ноосферу." } },
  { re: /binary cortex|бинарн[а-яё]* кора/i,
    note: "R:3 (+1 не-Механикум). Подсаженный мозг второго техножреца: +1 ОД, доступ к WS/BS/I/P/F и знаниям 2-го мозга, +I.b к макс. и +½ I.b к регену Когниции, до 2 Славословий одновременно. При враждебности 2-го мозга: −2 Реакции.",
    q: { poor: "без доп. ОД; 2 броска с худшим на Оглушение, Усталость, ментальные психосилы.", good: "штраф Init −1 + (лимит Атак/Конц. 2 ИЛИ +1 ОД ИЛИ +1 Реакция на Избегания).", best: "Init без штрафа, 2 эффекта Good.Q, +2 ОД и +1 Реакция." } },
  { re: /bionics of veneration|бионика почтения/i,
    skills: ["+10 Соц. тесты и +10 Inf (Механикум)", "+10 тесты Техночудес"],
    note: "R:3 (+1 не-Механикум). Комплект Good.Q бионики (кроме кортикального). Превращает Незримые не-мистические атаки в Зримые (акустический звон).",
    q: { poor: "не оповещает об атаках.", good: "снижает интенсивность Haywire по носителю на −2.", best: "как Good.Q + весь комплект становится Best.Q с 1 доп. свойством." } },
  { re: /cerebral techno[\s–-]*mitre|церебральн[а-яё]* техно[\s–-]*митра/i, ironFocus: true,
    note: "R:3 (+1 не-Механикум). Трата до 5⚙ перед тестом → +5 за 1⚙ (до +25), ×2 (+10 за 1⚙, до +50) на Командование машинами. Не на мистику (кроме Good/Best).",
    q: { poor: "бонус на Командование машинами не удваивается.", good: "бонус работает также на Техночудеса.", best: "как Good.Q + с Рунической цепью работает на Психосилы и Ритуалы." } },
  { re: /anzion['’]?s?\s+pseudogenetor|анзионск[а-яё]* псевдогенетор/i,
    note: "R:4 (+1 не-Механикум). 4 слота мехадендритов; установка наносит 1d10+1 T и 1d3 перм. T. Комплект: 2 Дендрита-Лезвия, 2 Мехатендрила, Мед., Опт., Фуцелиновый Факел, Серво-Рука. 12-раундовая Анзионская Операция по цели в Борьбе/Оглушении/Беспомощности.",
    q: {} },
  { re: /cantic thrallnet|хоральн[а-яё]* траллсеть/i,
    note: "R:4 (+1 не-Механикум). Требует активную Корону Маршала: +1 ОД Командования через Ноосферу, подчинённые скитарии +I.b к статам, Риск командования машинами всегда ≥ 4, прямой перехват контроля над скитариями.",
    q: {} },
  { re: /cybernetica cortex|кибернетическ[а-яё]* кора/i,
    note: "R:4 (+1 не-Механикум). Лимит командования ТОЛЬКО Машинами ×I.b; автономный тактический мозг (2 ОД Командования, +1 ОД за 5⚙ до +2 ОД). Штраф −10 A при Размере ≤ 0 без Фрейма Доминуса/Архимагоса.",
    q: { poor: "I коры = 40.", good: "I 60, Unnatural I (4), навыки +1 ступень (до +30), работает с талантами приравнивания к машинам.", best: "I 70, Unnatural I (6), применяет Доктрину Пастырь Императивов на до 15 скитариев." } },
  { re: /metalican lung|металиканск[а-яё]* л[её]гк/i,
    toggle: { label: "Активная Аура Металиканских Лёгких", note: "Пассивно: Blast (T.b) Corrosive(1), Rad(1), Toxic(1). Активная Аура: Blast (max(I.b,T.b)) Corrosive(2), Rad(1d10), Toxic(2). Активный Выдох: профиль пистолета-огнемёта C(Tx). ×3 против растений." },
    note: "R:4 (+1 не-Механикум). Best.Q бионические лёгкие, иммунитет к ядам типа Газ, 3 токсичных режима (или выкл.).",
    q: { poor: "работают постоянно только в Пассивном режиме.", good: "+1 Corrosive/Toxic; Rad 1→1d5→1d10→2d10.", best: "как Good.Q + шаблоны Blast и Выдоха получают Linger (2d10)." } },

  // ── ФРЕЙМЫ МЕХАНИКУМ (DoomBC Core, стр. 273–274) ─────────────────────────
  { re: /^(?:(?:frame|фрейм)\s+)?(?:hominis|хоминис)(?:\s*\/|\s*$)/i,
    frame: "hominis",
    note: "R:1. Фрейм «по умолчанию» (обычное человеческое тело). Замена внешности или отказ от специализированного фрейма; Ноосферный образ не меняется." },
  { re: /^(?:(?:frame|фрейм)\s+)?(?:engineseer|технопровидец)(?:\s*\/|\s*$)/i,
    frame: "engineseer",
    note: "R:2. +2 AP (тело/руки/ноги), −2ч смены Крафта/ремонта, Манипулятор/Серво-Рука/Серво-Коготь как ассистенты, переброс диагностики. Штраф: +1 рейтинг Славословий (кроме Кибертеургии), +1⚙ к активации Ноотеургии и Аниматеургии." },
  { re: /^(?:(?:frame|фрейм)\s+)?(?:explorator|эксплоратор)(?:\s*\/|\s*$)/i,
    frame: "explorator",
    toggle: { label: "Системы Эксплоратора", defaultActive: true, note: "Свободным действием вкл/выкл: отключение убирает штрафы (−1⚙/Ход, −20 Компенсатор) ценой бонусов (+30 Awareness, +2 SPD, +20 передвижение/температуры), оставляя круговой обзор." },
    skills: ["+30 Awareness", "+20 передвижение/экстрем. темп."],
    note: "R:2. +30 Awareness, круговой обзор, +2 SPD, Трудный Ландшафт как обычный, +20 против температур/на передвижение, Навыки +0 при разведке. Штраф: −1⚙/Ход, −20 Компенсаторы." },
  { re: /^(?:(?:frame|фрейм)\s+)?(?:factor|фактор)(?:\s*\/|\s*$)/i,
    frame: "factor",
    skills: ["+10 соц. (не-Механикум)"],
    note: "R:2. +10 соц. с не-Механикум; раз/сцену Logic vs Scrutiny (+5/Успех). Бионика выглядит как Best.Q или живая. Ограничения: без Энергосистем, ≤4 Технофокуса, ≤2 прочей кибернетики Механикум, ≤2 втяжных мехадендрита (Мехатендрил/Дендрит Лезвие/Оптический)." },
  { re: /^(?:(?:frame|фрейм)\s+)?(?:lexmechanic|лексмеханик)(?:\s*\/|\s*$)/i,
    frame: "lexmechanic",
    traits: ["Infused Knowledge"],
    skills: ["+10 Знания (вспоминание/Исследования)"],
    note: "R:2. +1⚙ генерации/Ход, +10 Знания/Исследования, Infused Knowledge, смена Исследований 4ч. Штраф: −2⚡ макс., −3 Раны, −2 T.b поглощения; +20 слуху на обнаружение." },
  { re: /^(?:(?:frame|фрейм)\s+)?(?:artisan|ремесленник)(?:\s*\/|\s*$)/i,
    frame: "artisan",
    skills: ["+10 Крафт (порты)", "−10 Уклонение"],
    note: "R:3. Интерфейсные порты (+10 Крафт), −2ч Крафт/ремонт, Качество крафта −1 для сложности/Банка, Инфограждение БЕЗ деления Успехов пополам. Штраф: −1 SPD, −10 Уклонение, +1 Размер (атаки/скрытность), Бег = Натиск." },
  { re: /^(?:(?:frame|фрейм)\s+)?(?:dominus|доминус)(?:\s*\/|\s*$)/i,
    frame: "dominus",
    skills: ["+30 опознание оружия/техники/тактики"],
    note: "R:3. +1/3/2/2 AP, +1 полудействие/Ход (командование/прицеливание), +1 бонусная ⚙/Ход (Cognis), +30 опознание (Знания как +0), Cybernetic Excellence всегда дружественный. Штраф: −20 A пешком (без ног Гусеницы/Арахнид/Серпентин), −20 BS естественными руками." },
  { re: /^(?:(?:frame|фрейм)\s+)?(?:reductor|редуктор)(?:\s*\/|\s*$)/i,
    frame: "reductor",
    note: "R:3. Авто-успех траектории Arcing за 1⚙; трата 2⚙ даёт технике +30/15/10 (Электро-Графты) или +20/10/5 (Ноосфера) на 1 Раунд. Штраф: +1 Размер (кроме SPD), штраф Избирательной атаки в голову снижен до −10." },
  { re: /^(?:(?:frame|фрейм)\s+)?(?:xenarite|ксенарит)(?:\s*\/|\s*$)/i,
    frame: "xenarite",
    note: "R:3. Ксеноосфера без траты ⚙; все For.Lore (Xenos) +0; Exotic Weapon Training (ксенооружие) дружественный (штраф без него −10). Фазовый Якорь (Некроны 3м), Бесконечный Ретранслятор (Эльдар 3м), Генератор Ван-Рихтена (Орки). Штраф: −20 соц. (−40 Командование) вне Механикум/Скитарии." },
  { re: /^(?:(?:frame|фрейм)\s+)?(?:maximus|максимус)(?:\s*\/|\s*$)/i,
    frame: "maximus",
    traits: ["Nimble (10)", "Unnatural T (+2)"],
    skills: ["+20 соц. через Ноосферу"],
    note: "R:4. Ставится поверх другого фрейма (кроме Фактор/Хоминис; треб. For.Lore(Mechanicum)+30): сохраняет бонусы и снимает штрафы базового фрейма. +10 Ран, Размер мин. 1, Nimble (10), Unnatural T (+2), +5⚙ макс., +5⚡ макс., +1 к Качеству всей бионики и кибернетики." },

  // ── БРОНЯ AP-ИМПЛАНТЫ (числовые) ────────────────────────────────────────
  { re: /skitarii war plate|боевые латы скитарии|латы скитарии/i,
    note: "R:1. Интегрированная броня 6/7/7/5/5 + технологический дефлектор (1–10). Актуаторные Банки работают как Потенциа-Коил на 1⚡ и дают иммунитет к Усталости от бега/марша; встроенный Ноосферный Фид и Черепные Цепи." },

  // ── ДОПОЛНЕНИЯ (Гемункульские, Друкхари, Бичеватель, Некрокузнец, Психокость, Мехадендриты, ядро) ──
  ...IMPLANT_MECH_EXTRA
];

const _implantMechCache = new Map();
const _qualityRuleCache = new Map();
const _IMPLANT_CACHE_MAX = 1024;

/** Находит запись механики по имени и категории импланта (или null) с мемоизацией. */
export function implantMech(name = "", category = "") {
  const nm = String(name || "");
  if (!nm) return null;
  const cat = String(category || "").trim().toLowerCase();
  const key = `${cat}\0${nm}`;
  if (_implantMechCache.has(key)) return _implantMechCache.get(key);
  const isWraithbone = /психокост|wraithbone/i.test(nm);
  let found = null;
  for (const m of IMPLANT_MECH) {
    if (cat === "bioimplant" && m.category !== "bioimplant") continue;
    if (m.category && m.category !== cat) continue;
    if (isWraithbone && !m.allowWraithbone) continue;
    if (m.re.test(nm)) { found = m; break; }
  }
  if (_implantMechCache.size >= _IMPLANT_CACHE_MAX) _implantMechCache.clear();
  _implantMechCache.set(key, found);
  return found;
}

// ════════════════════════════════════════════════════════════════════════
//  Масштабирование числовых эффектов имплантов по Качеству (канон DoomBC)
// ════════════════════════════════════════════════════════════════════════
// Каждое правило задаёт эталон common (совпадает с library system.effects) и
// градации poor/common/good/best. Применяется ТОЛЬКО если сырые эффекты
// предмета совпадают с common-эталоном (или полностью пусты / legacy),
// чтобы никогда не перезаписывать ручные правки ГМа.

export const IMPLANT_QUALITY_RULES = [
  // ── Имперские / Скитарии (не bioimplant) ─────────────────────────────────
  {
    re: /bionic heart|бионическ[а-яё]* сердц/i,
    excludeCategory: "bioimplant",
    poor:   { tbAbsorptionBody: 0 },
    common: { tbAbsorptionBody: 0 },
    good:   { tbAbsorptionBody: 1 },
    best:   { tbAbsorptionBody: 1 }
  },
  {
    re: /cortical implant|кортикальн[а-яё]* имплант/i,
    excludeCategory: "bioimplant",
    excludeNameRe: /flesh-?crafted|биологическ/i,
    poor:   { charBonuses: {} },
    common: { charBonuses: {} },
    good:   { charBonuses: { int: 2 } },
    best:   { charBonuses: { int: 2 } }
  },
  {
    re: /synthmusc|синтемускул|синтемышц/i,
    excludeCategory: "bioimplant",
    synthmuscle: true,
    poor:   { unnaturalFloor: { s: 2 } },
    common: { unnaturalFloor: { s: 2 } },
    good:   { unnaturalFloor: { s: 4 }, charValueBonuses: { ag: -10 } },
    best:   { unnaturalFloor: { s: 4 } }
  },
  {
    re: /joint reconfig|реконфигурац[а-яё]* сустав/i,
    excludeCategory: "bioimplant",
    poor:   { charValueBonuses: { ag: 10, s: -15, t: -10 } },
    common: { charValueBonuses: { ag: 10, s: -10, t: -5 } },
    good:   { charValueBonuses: { ag: 10, s: -5, t: -3 } },
    best:   { charValueBonuses: { ag: 10 } }
  },
  {
    re: /cranial armou?r|черепн[а-яё]* брон/i,
    excludeCategory: "bioimplant",
    poor:   { apHead: 1, charValueBonuses: { int: -1, fel: -1 }, critHeadMod: 0 },
    common: { apHead: 1, charValueBonuses: {}, critHeadMod: 0 },
    good:   { apHead: 1, charValueBonuses: {}, critHeadMod: -1 },
    best:   { apHead: 2, charValueBonuses: {}, critHeadMod: -1 }
  },
  {
    re: /subdermal armou?r|подкожн[а-яё]* брон/i,
    excludeCategory: "bioimplant",
    poor:   { apBody: 2, apArms: 2, apLegs: 2, charValueBonuses: { ag: -10 }, critBodyMod: 0, critLimbsMod: 0 },
    common: { apBody: 2, apArms: 2, apLegs: 2, charValueBonuses: {}, critBodyMod: 0, critLimbsMod: 0 },
    good:   { apBody: 2, apArms: 2, apLegs: 2, charValueBonuses: {}, critBodyMod: 0, critLimbsMod: 0 },
    best:   { apBody: 2, apArms: 2, apLegs: 2, charValueBonuses: {}, critBodyMod: -1, critLimbsMod: -2 }
  },
  {
    re: /protector servomatrix|сервоматриц[а-яё]* протектор/i,
    excludeCategory: "bioimplant",
    poor:   { woundsBonus: 6 },
    common: { woundsBonus: 10 },
    good:   { woundsBonus: 13 },
    best:   { woundsBonus: 16 }
  },
  {
    re: /sicarian efm|сикарианск[а-яё]* эфм/i,
    excludeCategory: "bioimplant",
    poor:   { charBonuses: { s: 2 }, charValueBonuses: { ag: -10 } },
    common: { charBonuses: { s: 2 }, charValueBonuses: {} },
    good:   { charBonuses: { s: 2 }, charValueBonuses: {} },
    best:   { charBonuses: { s: 2 }, charValueBonuses: { ws: 5 } }
  },
  {
    re: /target focus module|модул[а-яё]* прицельн[а-яё]* фокус/i,
    excludeCategory: "bioimplant",
    poor:   { charBonuses: { bs: 2 }, charValueBonuses: { per: -10 } },
    common: { charBonuses: { bs: 2 }, charValueBonuses: {} },
    good:   { charBonuses: { bs: 2 }, charValueBonuses: {} },
    best:   { charBonuses: { bs: 2 }, charValueBonuses: {} }
  },
  {
    re: /bionic leg|бионическ[а-яё]* нога/i,
    excludeCategory: "bioimplant",
    poor:   { speedMod: -1 },
    common: { speedMod: 0 },
    good:   { speedMod: 0 },
    best:   { speedMod: 0 }
  },
  {
    re: /ranger visor|визор[а-яё]* рейнджер/i,
    excludeCategory: "bioimplant",
    poor:   { charValueBonuses: { int: -10 } },
    common: { charValueBonuses: {} },
    good:   { charValueBonuses: {} },
    best:   { charValueBonuses: {} }
  },
  {
    re: /aggression module|модул[а-яё]* агресси/i,
    excludeCategory: "bioimplant",
    poor:   { charValueBonuses: { int: -10 } },
    common: { charValueBonuses: {} },
    good:   { charValueBonuses: {} },
    best:   { charValueBonuses: {} }
  },
  {
    re: /scapuli superior|скапули супериор/i,
    excludeCategory: "bioimplant",
    poor:   { flyer: 10, charValueBonuses: { per: -10, fel: -10 } },
    common: { flyer: 10, charValueBonuses: {} },
    good:   { flyer: 10, charValueBonuses: {} },
    best:   { flyer: 10, charValueBonuses: {} }
  },
  {
    re: /\babeyant\b|абейянт/i,
    excludeCategory: "bioimplant",
    poor:   { flyer: 5, sizeMin: 1 },
    common: { flyer: 5, sizeMin: 1 },
    good:   { flyer: 6, sizeMin: 1 },
    best:   { flyer: 7, sizeMin: 1 }
  },
  {
    re: /neuroconnector crown|корона нейрон?(?:ко)?ннектор/i,
    excludeCategory: "bioimplant",
    poor:   { charValueBonuses: { int: -10, fel: -10 }, armorAgReduce: 10, armorMaxAgBonus: 10 },
    common: { charValueBonuses: {}, armorAgReduce: 10, armorMaxAgBonus: 10 },
    good:   { charValueBonuses: {}, armorAgReduce: 10, armorMaxAgBonus: 10 },
    best:   { charValueBonuses: {}, armorAgReduce: 15, armorMaxAgBonus: 15 }
  },
  {
    re: /voidskin|пустотн[а-яё]* кож/i,
    excludeCategory: "bioimplant",
    poor:   { charValueBonuses: { ag: -5 } },
    common: { charValueBonuses: {} },
    good:   { charValueBonuses: {} },
    best:   { charValueBonuses: {} }
  },
  {
    re: /tertia interface|терция интерфейс/i,
    excludeCategory: "bioimplant",
    poor:   { charValueBonuses: { ag: -10 } },
    common: { charValueBonuses: {} },
    good:   { charValueBonuses: {} },
    best:   { charValueBonuses: {} }
  },
  {
    re: /mindwitch harness|обвязка мыслеведьм/i,
    excludeCategory: "bioimplant",
    poor:   { charValueBonuses: { ag: -10 } },
    common: { charValueBonuses: { ag: -10 } },
    good:   { charValueBonuses: { ag: -10 } },
    best:   { charValueBonuses: { ag: -10 } }
  },
  {
    re: /blessed autosimulacra|благословенн[а-яё]* автосимулякр/i,
    excludeCategory: "bioimplant",
    poor:   { regeneration: 1, regenTestMod: 0 },
    common: { regeneration: 1, regenTestMod: 0 },
    good:   { regeneration: 1, regenTestMod: 20 },
    best:   { regeneration: 2, regenTestMod: 20 }
  },
  {
    re: /cage of elder taxiarch|клеть старца такси/i,
    excludeCategory: "bioimplant",
    poor:   { haywireReduce: 2 },
    common: { haywireReduce: 2 },
    good:   { haywireReduce: 2 },
    best:   { haywireReduce: 3 }
  },
  {
    re: /bionics of veneration|бионика почтения/i,
    excludeCategory: "bioimplant",
    poor:   { haywireReduce: 0 },
    common: { haywireReduce: 0 },
    good:   { haywireReduce: 2 },
    best:   { haywireReduce: 2 }
  },
  {
    re: /autosangu|автосангв/i,
    excludeCategory: "bioimplant",
    poor:   { immuneBleeding: true },
    common: { immuneBleeding: true },
    good:   { immuneBleeding: true },
    best:   { immuneBleeding: true }
  },
  {
    re: /pain ward|болеогражд/i,
    excludeCategory: "bioimplant",
    poor:   { immuneBurnPanic: true },
    common: { immuneBurnPanic: true },
    good:   { immuneBurnPanic: true },
    best:   { immuneBurnPanic: true }
  },
  {
    re: /internal bio-?monitor|внутренний био-?монитор/i,
    excludeCategory: "bioimplant",
    poor:   { autoClearStun: true },
    common: { autoClearStun: true },
    good:   { autoClearStun: true },
    best:   { autoClearStun: true }
  },
  {
    re: /aether veins|эфирн[а-яё]* жил/i,
    excludeCategory: "bioimplant",
    poor:   { freeSustainCount: 1 },
    common: { freeSustainCount: 1 },
    good:   { freeSustainCount: 1 },
    best:   { freeSustainCount: 1 }
  },

  // ── Биоимпланты Друкхари (строго category === "bioimplant") ──────────────
  {
    re: /flesh-?crafted leg|биологическ[а-яё]* нога/i,
    category: "bioimplant",
    poor:   { speedMod: -1 },
    common: { speedMod: 0 },
    good:   { speedMod: 0 },
    best:   { speedMod: 0 }
  },
  {
    re: /mind companion|ментальн[а-яё]* спутник/i,
    category: "bioimplant",
    poor:   { charValueBonuses: { int: -5, wp: -5, per: -5 } },
    common: { charValueBonuses: {} },
    good:   { charValueBonuses: {} },
    best:   { charValueBonuses: {} }
  },
  {
    re: /flesh-?crafted heart|биологическ[а-яё]* сердц/i,
    category: "bioimplant",
    poor:   { tbAbsorptionBody: 0 },
    common: { tbAbsorptionBody: 0 },
    good:   { tbAbsorptionBody: 1 },
    best:   { tbAbsorptionBody: 2 }
  },
  {
    re: /flesh-?crafted cortex|биологическ[а-яё]* кортикальн[а-яё]* имплант/i,
    category: "bioimplant",
    poor:   { charBonuses: {} },
    common: { charBonuses: {} },
    good:   { charBonuses: { int: 2 } },
    best:   { charBonuses: { int: 2 } }
  },
  {
    re: /reinforced skeleton|усиленн[а-яё]* скелет/i,
    category: "bioimplant",
    poor:   { tbAbsorption: 1, speedMod: -2, critIxMod: 1 },
    common: { tbAbsorption: 1, speedMod: -1, critIxMod: 0 },
    good:   { tbAbsorption: 1, speedMod: 0, critIxMod: 0 },
    best:   { tbAbsorption: 1, speedMod: 0, critIxMod: 0 }
  },
  {
    re: /spined skeleton|шипаст[а-яё]* скелет/i,
    category: "bioimplant",
    poor:   { critRMod: 1 },
    common: { critRMod: 1 },
    good:   { critRMod: 1 },
    best:   { critRMod: 0 }
  },
  {
    re: /ribcage carapace|р[её]берн[а-яё]* панцир/i,
    category: "bioimplant",
    poor:   { naturalArmourLoc: { body: 1, arms: 1 }, charValueBonuses: { ag: -15 }, speedMod: -1 },
    common: { naturalArmourLoc: { body: 3, arms: 3 }, charValueBonuses: { ag: -10 }, speedMod: -1 },
    good:   { naturalArmourLoc: { body: 4, arms: 4 }, charValueBonuses: { ag: -5 }, speedMod: 0 },
    best:   { naturalArmourLoc: { body: 6, arms: 6 }, charValueBonuses: {}, speedMod: 0 }
  },
  {
    re: /flexible skeleton|гибк[а-яё]* скелет/i,
    category: "bioimplant",
    poor:   { charValueBonuses: { ag: 10, s: -15, t: -15 } },
    common: { charValueBonuses: { ag: 10, s: -10, t: -10 } },
    good:   { charValueBonuses: { ag: 10, s: -5, t: -5 } },
    best:   { charValueBonuses: { ag: 10 } }
  },
  {
    re: /shock-?absorbing muscles|мышц[а-яё]*-?амортизатор/i,
    category: "bioimplant",
    poor:   { speedMod: -3, initMod: -5 },
    common: { speedMod: -2, initMod: -3 },
    good:   { speedMod: -2, initMod: -3 },
    best:   { speedMod: 0, initMod: 0 }
  },
  {
    re: /enhanced muscles|усиленн[а-яё]* мышц/i,
    category: "bioimplant",
    poor:   { charValueBonuses: { s: 5, ag: -20 }, speedMod: -1 },
    common: { charValueBonuses: { s: 10, ag: -10 }, speedMod: -1 },
    good:   { charValueBonuses: { s: 10, ag: -5 }, speedMod: 0 },
    best:   { charValueBonuses: { s: 10 }, speedMod: 0 }
  },
  {
    re: /speeding muscles|скоростн[а-яё]* мышц/i,
    category: "bioimplant",
    poor:   { charValueBonuses: { ag: 5 }, speedMod: 1, initMod: 4 },
    common: { charValueBonuses: { ag: 10 }, speedMod: 2, initMod: 4 },
    good:   { charValueBonuses: { ag: 10 }, speedMod: 2, initMod: 4 },
    best:   { charValueBonuses: { ag: 10 }, speedMod: 2, initMod: 4 }
  },
  {
    re: /hydraulic muscles|гидравлическ[а-яё]* мышц/i,
    category: "bioimplant",
    poor:   { charBonuses: { s: 2 }, speedMod: -2, initMod: -5 },
    common: { charBonuses: { s: 4 }, speedMod: -2, initMod: -5 },
    good:   { charBonuses: { s: 4 }, speedMod: -1, initMod: -2 },
    best:   { charBonuses: { s: 4 }, speedMod: 0, initMod: 0 }
  },
  {
    re: /chitinous skin|хитинов[а-яё]* кож/i,
    category: "bioimplant",
    poor:   { naturalArmour: 3, charValueBonuses: { ag: -10 } },
    common: { naturalArmour: 4, charValueBonuses: { ag: -5 } },
    good:   { naturalArmour: 4, charValueBonuses: {} },
    best:   { naturalArmour: 4, charValueBonuses: {} }
  },
  {
    re: /enhanced reflexes|ускоренн[а-яё]* рефлекс/i,
    category: "bioimplant",
    poor:   { initMod: 2 },
    common: { initMod: 4 },
    good:   { initMod: 4 },
    best:   { initMod: 4 }
  },
  {
    re: /distributed brain|распредел[её]нн[а-яё]* мозг/i,
    category: "bioimplant",
    poor:   { initMod: -10, ignoreHeadCrit: false, ignoreHeadCritMax: 4 },
    common: { initMod: -6, ignoreHeadCrit: true, ignoreHeadCritMax: 0 },
    good:   { initMod: 0, ignoreHeadCrit: true, ignoreHeadCritMax: 0 },
    best:   { initMod: 0, ignoreHeadCrit: true, ignoreHeadCritMax: 0 }
  },
  {
    re: /toxic skin|ядовит[а-яё]* кож/i,
    category: "bioimplant",
    poor:   { charValueBonuses: { ag: -10 } },
    common: { charValueBonuses: { ag: -5 } },
    good:   { charValueBonuses: {} },
    best:   { charValueBonuses: {} }
  },
  {
    re: /sandhide|песчан[а-яё]* шкур/i,
    category: "bioimplant",
    poor:   { vsSub: { Ls: 4 } },
    common: { vsSub: { Ls: 4 } },
    good:   { vsSub: { Ls: 6 } },
    best:   { vsSub: { Ls: 6 } }
  },
  {
    re: /mind shield|ментальн[а-яё]* щит/i,
    category: "bioimplant",
    poor:   { psyResistBonus: 10 },
    common: { psyResistBonus: 20 },
    good:   { psyResistBonus: 20 },
    best:   { psyResistBonus: 20 }
  },
  {
    re: /heat-?resistant feathers|термостойк[а-яё]* перь/i,
    category: "bioimplant",
    poor:   { naturalArmour: 1, vsType: { energy: 2 }, vsSub: { Fl: 4 } },
    common: { naturalArmour: 1, vsType: { energy: 2 }, vsSub: { Fl: 4 } },
    good:   { naturalArmour: 1, vsType: { energy: 2 }, vsSub: { Fl: 4 } },
    best:   { naturalArmour: 1, vsType: { energy: 2 }, vsSub: { Fl: 4 } }
  },
  {
    re: /hollow bones|полые кост/i,
    category: "bioimplant",
    poor:   { charValueBonuses: { s: -10, t: -10 }, hollowBonesCritMod: 3 },
    common: { charValueBonuses: { s: -10, t: -10 }, hollowBonesCritMod: 3 },
    good:   { charValueBonuses: { s: -10, t: -10 }, hollowBonesCritMod: 3 },
    best:   { charValueBonuses: { s: -10, t: -10 }, hollowBonesCritMod: 3 }
  },
  {
    re: /modified muscles|модифицированн[а-яё]* мышц/i,
    category: "bioimplant",
    poor:   { charValueBonuses: { s: 10 }, hollowBonesCritReduce: 2 },
    common: { charValueBonuses: { s: 10 }, hollowBonesCritReduce: 2 },
    good:   { charValueBonuses: { s: 10 }, hollowBonesCritReduce: 2 },
    best:   { charValueBonuses: { s: 10 }, hollowBonesCritReduce: 2 }
  },
  {
    re: /dragon'?s wings|крылья дракон/i,
    category: "bioimplant",
    poor:   { rearApBonus: 4 },
    common: { rearApBonus: 4 },
    good:   { rearApBonus: 4 },
    best:   { rearApBonus: 4 }
  },
  {
    re: /\bwings\b|крыль[яь]/i,
    category: "bioimplant",
    excludeNameRe: /dragon'?s wings|крылья дракон/i,
    poor:   { rearApBonus: 1 },
    common: { rearApBonus: 1 },
    good:   { rearApBonus: 1 },
    best:   { rearApBonus: 1 }
  },
  // ── Гемункульские импланты (R4–R5) ──────────────────────────────────────
  {
    re: /cellular carapace|клеточн[а-яё]* брон/i,
    category: "bioimplant",
    poor:   { regeneration: 2, tbMult: 2 },
    common: { regeneration: 2, tbMult: 2 },
    good:   { regeneration: 2, tbMult: 2 },
    best:   { regeneration: 2, tbMult: 2 }
  },
  {
    re: /ossified engine|окостенел[а-яё]* двигател/i,
    category: "bioimplant",
    poor:   { tbAbsorption: 3, protectiveTb: true },
    common: { tbAbsorption: 3, protectiveTb: true },
    good:   { tbAbsorption: 3, protectiveTb: true },
    best:   { tbAbsorption: 3, protectiveTb: true }
  },
  {
    re: /living blood|живая кров/i,
    category: "bioimplant",
    poor:   { immuneBleeding: true },
    common: { immuneBleeding: true },
    good:   { immuneBleeding: true },
    best:   { immuneBleeding: true }
  },
  {
    re: /mental citadel|ментальн[а-яё]* цитадел/i,
    category: "bioimplant",
    poor:   { blocksPsy: true, psyResistBonus: 30, grantsPsychicHood: false },
    common: { blocksPsy: true, psyResistBonus: 30, grantsPsychicHood: false },
    good:   { blocksPsy: true, psyResistBonus: 30, grantsPsychicHood: false },
    best:   { blocksPsy: true, psyResistBonus: 30, grantsPsychicHood: true }
  },
  {
    re: /null parasite|нуль-?паразит/i,
    category: "bioimplant",
    poor:   { isPariah: true, blocksPsy: true },
    common: { isPariah: true, blocksPsy: true },
    good:   { isPariah: true, blocksPsy: true },
    best:   { isPariah: true, blocksPsy: true }
  },
  {
    re: /agony pump|насос[а-яё]* страдан/i,
    category: "bioimplant",
    poor:   { charValueBonuses: { per: -20 } },
    common: { charValueBonuses: { per: -10 } },
    good:   { charValueBonuses: { per: -5 } },
    best:   { charValueBonuses: {} }
  },
  {
    re: /warp eye|варп-?глаз/i,
    category: "bioimplant",
    poor:   { charValueBonuses: { wp: -10, bs: -5 } },
    common: { charValueBonuses: { wp: -10 } },
    good:   { charValueBonuses: { wp: -5 } },
    best:   { charValueBonuses: {} }
  },
  {
    re: /bone hump|костян[а-яё]* горб/i,
    category: "bioimplant",
    poor:   { charValueBonuses: { ag: -20 } },
    common: { charValueBonuses: { ag: -15 } },
    good:   { charValueBonuses: { ag: -10 } },
    best:   { charValueBonuses: {} }
  },
  {
    re: /maw-?bag|брюх[а-яё]*-?носильщик/i,
    category: "bioimplant",
    poor:   { charValueBonuses: { ws: -20, ag: -20 } },
    common: { charValueBonuses: { ws: -10, ag: -10 } },
    good:   { charValueBonuses: { ws: -5, ag: -5 } },
    best:   { charValueBonuses: {} }
  },
  {
    re: /chrono worm|хроно-?паразит/i,
    category: "bioimplant",
    poor:   { charValueBonuses: {} },
    common: { charValueBonuses: { ws: 5 } },
    good:   { charValueBonuses: { ws: 5 } },
    best:   { charValueBonuses: { ws: 5 } }
  },
  {
    re: /metabolic engine|метаболическ[а-яё]* двигател/i,
    category: "bioimplant",
    poor:   { charBonuses: { s: 2 } },
    common: { charBonuses: { s: 2 } },
    good:   { charBonuses: { s: 2 } },
    best:   { charBonuses: { s: 4 } }
  },
  {
    re: /myokinetic fibers|миокинетическ[а-яё]* волок/i,
    category: "bioimplant",
    poor:   { charBonuses: { s: 4 }, charValueBonuses: { ag: 20 }, speedMod: 3 },
    common: { charBonuses: { s: 4 }, charValueBonuses: { ag: 20 }, speedMod: 3 },
    good:   { charBonuses: { s: 4 }, charValueBonuses: { ag: 20 }, speedMod: 3 },
    best:   { charBonuses: { s: 6 }, charValueBonuses: { ag: 30 }, speedMod: 3 }
  },
  {
    re: /auramite enhancement|аурамитов[а-яё]* улучшен/i,
    category: "bioimplant",
    poor:   { charBonuses: { s: 6, t: 6, ag: 2 }, woundsBonus: 10, tbAbsorptionBody: 3 },
    common: { charBonuses: { s: 6, t: 6, ag: 2 }, woundsBonus: 10, tbAbsorptionBody: 3 },
    good:   { charBonuses: { s: 6, t: 6, ag: 2 }, woundsBonus: 10, tbAbsorptionBody: 3 },
    best:   { charBonuses: { s: 6, t: 7, ag: 3 }, woundsBonus: 10, tbAbsorptionBody: 3 }
  },
  // ── Книга «Механикум и Сервиторы»: масштабирование по Качеству ──
  {
    re: /binary cortex|бинарн[а-яё]* кора/i,
    poor:   { initMod: -2, reactionsMod: 0 },
    common: { initMod: -2, reactionsMod: 0 },
    good:   { initMod: -1, reactionsMod: 0 },
    best:   { initMod: 0,  reactionsMod: 1 }
  },
  {
    re: /adamantine hand|адамантинов[а-яё]* рука/i,
    poor:   { apArms: 6 },
    common: { apArms: 6 },
    good:   { apArms: 6 },
    best:   { apArms: 6 }
  },
  {
    re: /sicarian battle armour|боевые латы сикарийца/i,
    poor:   { apHead: 6, apBody: 6, apArms: 5, apLegs: 5 },
    common: { apHead: 6, apBody: 6, apArms: 5, apLegs: 5 },
    good:   { apHead: 6, apBody: 6, apArms: 5, apLegs: 5 },
    best:   { apHead: 6, apBody: 6, apArms: 5, apLegs: 5 }
  }
];

const _MAP_KEYS = new Set(["charBonuses", "unnaturalFloor", "charValueBonuses", "vsType", "vsSub"]);
const _SCHEMA_EFFECT_KEYS = new Set([
  "charBonuses", "unnaturalFloor", "charValueBonuses", "naturalArmourLoc",
  "armourAll", "apAll", "naturalArmour", "machine",
  "apHead", "apBody", "apArms", "apLegs",
  "tbAbsorption", "tbAbsorptionBody",
  "fearRating", "sizeMod", "sizeMin",
  "initMod", "speedMod", "woundsBonus",
  "flyer", "reactionsMod"
]);
const _BOOL_KEYS = new Set([
  "protectiveTb", "halfTbAp", "immuneFl", "halfFlPostSoak",
  "immuneBleeding", "immuneBurnPanic", "autoClearStun",
  "blocksPsy", "isPariah", "grantsPsychicHood",
  "painLimitTb", "ignoreHeadCrit", "ossifiedUnarmoredUnnatT"
]);
const _SCALAR_KEYS = [
  "armourAll", "apAll", "naturalArmour", "machine",
  "apHead", "apBody", "apArms", "apLegs",
  "tbAbsorption", "tbAbsorptionBody", "tbAbsorptionLimbsBody",
  "fearRating", "sizeMod", "sizeMin",
  "initMod", "speedMod", "woundsBonus",
  "flyer", "reactionsMod",
  "regeneration", "regenTestMod", "tbMult",
  "psyResistBonus", "freeSustainCount", "haywireReduce",
  "armorAgReduce", "armorMaxAgBonus",
  "rearApBonus", "rearTbBonus",
  "critHeadMod", "critBodyMod", "critLimbsMod", "critIxMod", "critRMod",
  "ignoreHeadCritMax", "hollowBonesCritMod", "hollowBonesCritReduce"
];
const _LOC_KEYS = ["head", "body", "arms", "legs"];

function _normMap(obj, { preserveCase = false } = {}) {
  const res = {};
  if (!obj || typeof obj !== "object") return res;
  for (const [k, v] of Object.entries(obj)) {
    const n = Number(v) || 0;
    if (n !== 0) res[preserveCase ? String(k).trim() : String(k).trim().toLowerCase()] = n;
  }
  return res;
}

function _mapsEqual(a, b) {
  const na = _normMap(a);
  const nb = _normMap(b);
  const ka = Object.keys(na);
  const kb = Object.keys(nb);
  if (ka.length !== kb.length) return false;
  for (const k of ka) if (na[k] !== nb[k]) return false;
  return true;
}

function _locEqual(a, b) {
  const la = a || {};
  const lb = b || {};
  for (const k of _LOC_KEYS) {
    if ((Number(la[k]) || 0) !== (Number(lb[k]) || 0)) return false;
  }
  return true;
}

function _fieldEquals(key, cur, expected) {
  if (_MAP_KEYS.has(key)) return _mapsEqual(cur, expected);
  if (key === "naturalArmourLoc" || key === "superAP") return _locEqual(cur, expected);
  if (_BOOL_KEYS.has(key)) return Boolean(cur) === Boolean(expected);
  return (Number(cur) || 0) === (Number(expected) || 0);
}

function _isResolvedEmpty(out) {
  if (Object.keys(out.charBonuses).length) return false;
  if (Object.keys(out.unnaturalFloor).length) return false;
  if (Object.keys(out.charValueBonuses).length) return false;
  for (const lk of _LOC_KEYS) if (out.naturalArmourLoc[lk]) return false;
  for (const sk of _SCALAR_KEYS) {
    if (!_SCHEMA_EFFECT_KEYS.has(sk)) continue;
    if (out[sk]) return false;
  }
  return true;
}

function _findQualityRule(name, category) {
  const nm = String(name || "");
  if (!nm) return null;
  const cat = String(category || "").trim().toLowerCase();
  const key = `${cat}\0${nm}`;
  if (_qualityRuleCache.has(key)) return _qualityRuleCache.get(key);
  const isWraithbone = /психокост|wraithbone/i.test(nm);
  let found = null;
  for (const rule of IMPLANT_QUALITY_RULES) {
    if (rule.category && rule.category !== cat) continue;
    if (rule.excludeCategory && rule.excludeCategory === cat) continue;
    if (rule.excludeNameRe && rule.excludeNameRe.test(nm)) continue;
    if (isWraithbone && !rule.allowWraithbone) continue;
    if (rule.re.test(nm)) { found = rule; break; }
  }
  if (_qualityRuleCache.size >= _IMPLANT_CACHE_MAX) _qualityRuleCache.clear();
  _qualityRuleCache.set(key, found);
  return found;
}

const _VARIANT_INLINE_Q_RE = Object.freeze({
  poor:    /^(?:Poor\.Q|Низкое)\s*(?:\([^)]*\))?\s*[:+—–-]?\s*(.+)$/i,
  good:    /^(?:Good\.Q|Хорошее)\s*(?:\([^)]*\))?\s*[:+—–-]?\s*(.+)$/i,
  best:    /^(?:Best\.Q|Высшее)\s*(?:\([^)]*\))?\s*[:+—–-]?\s*(.+)$/i,
  artisan: /^(?:Arts\.Q|Ремесленное)\s*(?:\([^)]*\))?\s*[:+—–-]?\s*(.+)$/i
});

function _splitTopLevelImpl(str, regex) {
  const text = String(str || "");
  const parts = [];
  let depth = 0;
  let start = 0;
  const re = new RegExp(regex.source, regex.flags.includes("g") ? regex.flags : `${regex.flags}g`);
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    else if (depth === 0) {
      re.lastIndex = i;
      const m = re.exec(text);
      if (m && m.index === i) {
        parts.push(text.slice(start, i));
        start = i + m[0].length;
        i = start - 1;
      }
    }
  }
  parts.push(text.slice(start));
  return parts.map(p => p.trim()).filter(Boolean);
}

function _stripOuterParensImpl(str) {
  let depth = 0, out = "";
  for (const ch of String(str || "")) {
    if (ch === "(") { depth++; continue; }
    if (ch === ")") { depth = Math.max(0, depth - 1); continue; }
    if (depth === 0) out += ch;
  }
  return out;
}

function _parseNumberedVariantsImpl(text) {
  const s = String(text || "");
  const firstIdx = s.search(/(?:^|[\s:;—–-])1\)\s+/);
  if (firstIdx < 0) return null;
  const startPos = s.indexOf("1)", firstIdx);
  if (startPos < 0) return null;
  const body = s.slice(startPos);
  let depth = 0;
  const starts = [];
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    else if (depth === 0) {
      const m = body.slice(i).match(/^(\d{1,2})\)\s+/);
      if (m && (i === 0 || /[\s;.]/.test(body[i - 1]))) {
        starts.push({ num: Number(m[1]), pos: i, len: m[0].length });
        i += m[0].length - 1;
      }
    }
  }
  if (starts.length < 2) return null;
  const items = [];
  for (let i = 0; i < starts.length; i++) {
    const from = starts[i].pos + starts[i].len;
    const to = i + 1 < starts.length ? starts[i + 1].pos : body.length;
    const chunk = body.slice(from, to).trim().replace(/[;.\s]+$/, "");
    if (chunk) items.push(chunk);
  }
  return items.length >= 2 ? items : null;
}

function _readQualityRawTextForImplant(item, q) {
  const sys = item?.system || {};
  let raw = String(sys.qualityEffects?.[q] || "").trim();
  if (!raw) {
    const mech = implantMech(item?.name, sys.category);
    raw = String(mech?.q?.[q] || (q === "artisan" ? mech?.q?.best : "") || "").trim();
  }
  if (!raw && q !== "common" && sys.effect) {
    const re = _VARIANT_INLINE_Q_RE[q];
    if (re) {
      for (const line of String(sys.effect).split(/\r?\n/)) {
        const trimmed = line.trim();
        const m = trimmed.match(re);
        if (m && m[1]) { raw = m[1].trim(); break; }
      }
    }
  }
  return raw;
}

function _parseImplantationChoiceText(effectText) {
  const eff = String(effectText || "");
  if (!eff) return [];
  // Ink Parasite: «При имплантации выбор подвида: A / B / C.»
  const mSub = eff.match(/При имплантации выбор подвида\s*:\s*([^\n]+?)(?:\.\s+Дефект|\n|$)/i);
  if (mSub && mSub[1]) {
    const rawOpts = _splitTopLevelImpl(mSub[1].replace(/[.\s]+$/, ""), /\s+\/\s+/);
    if (rawOpts.length >= 2) return rawOpts;
  }
  // Pheromone Gland: «при имплантации выбор типа — A или B.»
  const mType = eff.match(/при имплантации выбор типа\s*[—–-]\s*([^\n.]+)/i);
  if (mType && mType[1]) {
    const rawOpts = _splitTopLevelImpl(mType[1], /\s+или\s+/i);
    if (rawOpts.length >= 2) return rawOpts;
  }
  // Poison Glands: «При имплантации выбор доставки: A или B.»
  const mDel = eff.match(/При имплантации выбор доставки\s*:\s*([^\n]+?)(?:\.\s+Дефект|\n|$)/i);
  if (mDel && mDel[1]) {
    const rawOpts = _splitTopLevelImpl(mDel[1].replace(/[.\s]+$/, ""), /\s+или\s+/i);
    if (rawOpts.length >= 2) return rawOpts;
  }
  return [];
}

function _extractImplantQualityChoiceOptions(item, effQ, _depth = 0) {
  if (_depth > 2) return [];
  const sys = item?.system || {};
  const q = effQ === "artisan" ? "artisan" : (effQ || "common");
  const raw = _readQualityRawTextForImplant(item, q);
  if (raw) {
    // 1) Нумерованный список «1) ...; 2) ...; 3) ...» (Гемункульские и Друкхари Best.Q)
    const numbered = _parseNumberedVariantsImpl(raw);
    if (numbered) {
      return numbered.map((label, idx) => ({ key: `v${idx}`, label }));
    }
    // 2) Ссылка «N эффекта Good.Q» (Бинарная Кора Best.Q)
    const mRef = raw.match(/(\d+)\s+эффект(?:а|ов)?\s+Good\.Q/i);
    if (mRef && q !== "good") {
      const goodOpts = _extractImplantQualityChoiceOptions(item, "good", _depth + 1);
      if (goodOpts.length >= 2) return goodOpts;
    }
    // 3) «один из: A / B / C»
    const mOneOf = raw.match(/^(.*?)один\s+из\s*:\s*(.+)$/i);
    if (mOneOf) {
      const parts = _splitTopLevelImpl(mOneOf[2], /\s+\/\s+/);
      if (parts.length >= 2) return parts.map((label, idx) => ({ key: `v${idx}`, label }));
    }
    // 4) «выбор: A ИЛИ B»
    const mChoice = raw.match(/^(.*?)выбор\s*:\s*(.+)$/i);
    if (mChoice) {
      const parts = _splitTopLevelImpl(mChoice[2], /\s+ИЛИ\s+/);
      if (parts.length >= 2) return parts.map((label, idx) => ({ key: `v${idx}`, label }));
    }
    // 5) Скобки с « ИЛИ »: «штраф Init −1 + (A ИЛИ B ИЛИ C)»
    const mParenOr = raw.match(/^(.*?)\(([^()]*\s+ИЛИ\s+[^()]*)\)(.*)$/);
    if (mParenOr) {
      const parts = _splitTopLevelImpl(mParenOr[2], /\s+ИЛИ\s+/);
      if (parts.length >= 2) return parts.map((label, idx) => ({ key: `v${idx}`, label }));
    }
    // 6) Внешнее « ИЛИ » (в т.ч. «убирается штраф SPD ИЛИ инициативы»)
    if (/\s+ИЛИ\s+/.test(_stripOuterParensImpl(raw))) {
      const clauses = _splitTopLevelImpl(raw, /(?:(?<=[.;])\s+)/);
      const orIdx = clauses.findIndex(c => /\s+ИЛИ\s+/.test(_stripOuterParensImpl(c)));
      if (orIdx >= 0) {
        const target = clauses[orIdx];
        const mShort = target.match(/^(убирается\s+штраф)\s+(.+?)\s+ИЛИ\s+(.+?)(?:\s*\(на выбор\))?\.?$/i);
        const parts = mShort
          ? [`Убрать штраф ${mShort[2].trim()}`, `Убрать штраф ${mShort[3].trim()}`]
          : _splitTopLevelImpl(target.replace(/\s*\(на выбор\)\.?$/i, ""), /\s+ИЛИ\s+/);
        if (parts.length >= 2) return parts.map((label, idx) => ({ key: `v${idx}`, label }));
      }
    }
  }
  // 7) Выбор при имплантации (Живая Татуировка, Феромонная Железа, Ядовитые Железы)
  const implOpts = _parseImplantationChoiceText(sys.effect);
  if (implOpts.length >= 2) {
    return implOpts.map((label, idx) => ({ key: `v${idx}`, label }));
  }
  return [];
}

const _STAT_LETTER_MAP = Object.freeze({
  ws: "ws", bs: "bs", s: "s", t: "t", a: "ag", ag: "ag",
  i: "int", int: "int", p: "per", per: "per", w: "wp", wp: "wp", f: "fel", fel: "fel"
});

function _applyQualityVariantTextToEffects(out, label, { item = null, effQ = "common" } = {}) {
  if (!label) return;
  const s = String(label);

  // Убрать штраф SPD / инициативы (Мышцы-Амортизаторы Good.Q)
  if (/убрать\s+штраф\s+spd/i.test(s)) {
    if (out.speedMod < 0) out.speedMod = 0;
    return;
  }
  if (/убрать\s+штраф\s+инициатив/i.test(s)) {
    if (out.initMod < 0) out.initMod = 0;
    return;
  }

  // Аурамитовое Улучшение Best #1: «Живой оплот (+4 AP всем частям, сверхброня 2/3/2/2)»
  const supM = /сверхброня\s+(\d+)\s*\/\s*(\d+)\s*\/\s*(\d+)\s*\/\s*(\d+)/i.exec(s);
  if (supM) {
    out.superAP = {
      head: Math.max(out.superAP.head, Number(supM[1]) || 0),
      body: Math.max(out.superAP.body, Number(supM[2]) || 0),
      arms: Math.max(out.superAP.arms, Number(supM[3]) || 0),
      legs: Math.max(out.superAP.legs, Number(supM[4]) || 0)
    };
  }

  // Живая Кровь Best #1: «Кровавый доспех (+½ (окр.▼) T.b AP)»
  if (/кровавый\s+доспех|[+＋]\s*(?:½|1\/2)[^;]*T\.b\s*AP/i.test(s)) {
    out.halfTbAp = true;
  }

  // Живая Кровь Best #3: «Алхимическая лава (E(Fl) урон после поглощения ÷2)»
  if (/E\(Fl\)\s+урон\s+после\s+поглощения\s*÷\s*2/i.test(s)) {
    out.halfFlPostSoak = true;
  }

  // Био-Плавильня Best #2: «Термальная броня (иммунитет к E(Fl) атакам, +4 AP)»
  if (/иммунитет\s+к\s+E\(Fl\)/i.test(s)) {
    out.immuneFl = true;
  }

  // Окостенелый Двигатель Best #2: «Несокрушимый скелет (Unnatural T(+2), до (+4) без брони с AP>3)»
  if (/несокрушимый\s+скелет/i.test(s)) {
    out.ossifiedUnarmoredUnnatT = true;
  }

  // Усиленная гидравлика (Unnatural S до 6)
  const unnatToM = /Unnatural\s+(WS|BS|S|T|A|Ag|I|Int|P|Per|W|WP|F|Fel)\s+до\s+(\d+)/i.exec(s);
  if (unnatToM) {
    const sk = _STAT_LETTER_MAP[unnatToM[1].toLowerCase()];
    const target = Number(unnatToM[2]) || 0;
    if (sk && target > 0) out.charBonuses[sk] = Math.max(out.charBonuses[sk] || 0, target);
  } else {
    // Unnatural S(+2), Unnatural T(+2), etc.
    const unnatM = /Unnatural\s+(WS|BS|S|T|A|Ag|I|Int|P|Per|W|WP|F|Fel)\s*\(\s*[+＋]?(\d+)\s*\)/i.exec(s);
    if (unnatM) {
      const sk = _STAT_LETTER_MAP[unnatM[1].toLowerCase()];
      const val = Number(unnatM[2]) || 0;
      if (sk && val > 0) out.charBonuses[sk] = (out.charBonuses[sk] || 0) + val;
    }
  }

  // Natural Armour (+N)
  const naM = /Natural\s+Armour\s*\(\s*[+＋]?(\d+)\s*\)/i.exec(s);
  if (naM) {
    out.naturalArmour = Math.max(out.naturalArmour, Number(naM[1]) || 0);
  }

  // Regeneration (+N) / Regeneration (N)
  const regM = /Regeneration\s*\(\s*[+＋]?(\d+)\s*\)/i.exec(s);
  if (regM) {
    out.regeneration = Math.max(out.regeneration, Number(regM[1]) || 0);
  }

  // Fear (+N) / Fear (N) (кроме «как Fear(2)» для активного крика Voice Resonator и «Усиленная паника (Fear(3))» — только пассивная аура или активный тоггл)
  if (/аура\s+страха/i.test(s)) {
    const fM = /Fear\s*\(\s*[+＋]?(\d+)\s*\)/i.exec(s);
    if (fM) out.fearRating = Math.max(out.fearRating, Number(fM[1]) || 0);
  }

  // Реакции
  const rxRe = /[+＋]\s*(\d+)\s*Реакц/i.exec(s);
  if (rxRe) out.reactionsMod += Number(rxRe[1]) || 0;

  // Узкоспециализированные AP против подтипов (напр. Огнеупорная плёнка +6 AP против E(Fl))
  const apFlM = /[+＋]\s*(\d+)\s*AP\s+против\s+E\(Fl\)/i.exec(s);
  if (apFlM) {
    out.vsSub.Fl = (out.vsSub.Fl || 0) + (Number(apFlM[1]) || 0);
  } else if (!/против\s+выбранного/i.test(s) && !/1\/день\s+Реакцией/i.test(s) && !/в\s+тусклом/i.test(s)) {
    // Общее +N AP (не условное 1/день Реакцией и не теневой тоггл)
    const apRe = /[+＋]\s*(\d+)\s*AP\b/i.exec(s);
    if (apRe) out.apAll += Number(apRe[1]) || 0;
  }

  // T.b поглощения (задняя арка / торс и конечности / все части)
  const rearTbM = /[+＋]\s*(\d+)\s*T\.b\s+поглощения\s+с\s+задней\s+арки/i.exec(s);
  if (rearTbM) {
    out.rearTbBonus = Math.max(out.rearTbBonus, Number(rearTbM[1]) || 0);
  } else if (/[+＋]\s*(\d+)\s*к\s*эфф\.\s*T\.b\s+торса\s+и\s+конечностей/i.test(s)) {
    const m = /[+＋]\s*(\d+)\s*к\s*эфф\.\s*T\.b\s+торса\s+и\s+конечностей/i.exec(s);
    out.tbAbsorptionLimbsBody += Number(m[1]) || 0;
  } else if (/усиленный\s+каркас/i.test(s)) {
    // Усиленный Скелет Best #2: +2 к T.b всех частей (вместо базового +1)
    out.tbAbsorption = Math.max(out.tbAbsorption, 2);
  }

  // Насос Страданий Best #1: «Накопление боли (+T.b к лимиту Очков Боли)»
  if (/[+＋]\s*T\.b\s+к\s+лимиту\s+Очков\s+Боли/i.test(s)) {
    out.painLimitTb = true;
  }

  // Кровососущий Плащ Best #2: «Жертвенный щит (чародейский щит-купол 1–25/5)»
  if (/жертвенный\s+щит|чародейский\s+щит-?купол\s+1[–-]25\/5/i.test(s)) {
    out.shieldGrant = {
      enabled: true,
      shieldNature: "warp",
      shieldType: "dome",
      ratingMin: 1,
      ratingMax: 25,
      overloadThreshold: 5,
      isSpecialRating: false
    };
  }

  // Ментальный Щит Best #3: «Усиленная изоляция (+30 W, Таланты Jaded и Nerves of Steel)»
  if (/усиленная\s+изоляция/i.test(s)) {
    out.psyResistBonus = Math.max(out.psyResistBonus, 30);
  }

  // Иммунитет к кровотечению / авто-стоп кровотечения (Кровяной Брат Best #3, Пустотная Кожа Best #2)
  if (/иммунитет\s+к\s+кровотечению|авто-?стоп\s+кровотечения/i.test(s)) {
    out.immuneBleeding = true;
  }

  // Раны
  const wndRe = /[+＋]\s*(\d+)\s*(?:к\s*)?Ран/i.exec(s);
  if (wndRe) out.woundsBonus += Number(wndRe[1]) || 0;

  // Инициатива («Мгновенная реакция (+8 инициатива)» заменяет базовые +4 у Скоростных Мышц!)
  const initRe = /[+＋]\s*(\d+)\s*(?:к\s*)?Инициатив/i.exec(s);
  if (initRe) {
    const iv = Number(initRe[1]) || 0;
    if (/мгновенная\s+реакция/i.test(s)) out.initMod = Math.max(out.initMod, iv);
    else out.initMod += iv;
  }

  // SPD (не условное 1/день при получении урона)
  if (!/в\s+след\.\s*раунде|на\s+2\s+раунда/i.test(s)) {
    const spdRe = /[+＋]\s*(\d+)\s*(?:SPD|к\s*скорост)/i.exec(s);
    if (spdRe) out.speedMod += Number(spdRe[1]) || 0;
  }

  // Живая Татуировка: Усиливающая (+3 S и A)
  const inkBoostM = /усиливающ[а-яё]*\s*\(\s*[+＋](\d+)\s*S\s*и\s*A\s*\)/i.exec(s);
  if (inkBoostM) {
    const bv = Number(inkBoostM[1]) || 0;
    if (bv > 0) {
      out.charValueBonuses.s = (out.charValueBonuses.s || 0) + bv;
      out.charValueBonuses.ag = (out.charValueBonuses.ag || 0) + bv;
    }
  }
}

/**
 * Разрешить эффективные параметры встроенного щита импланта с учётом Качества и выбранных вариантов.
 * Возвращает null, если у импланта нет встроенного/дарованного щита.
 */
export function resolveImplantShieldStats(item, qualityBoost = 0) {
  if (!item || (item.type !== "implant" && item.type !== "cybernetic")) return null;
  const nm = String(item.name || "");
  const sys = item.system || {};
  const baseSh = sys.shield || {};
  const effQ = effectiveImplantQuality(item, qualityBoost);
  const q = effQ === "artisan" ? "best" : effQ;

  // Встроенный Рефрактор: Poor 1–35/20, Common 1–35/10, Good 1–40/5, Best 1–45/1
  if (/embedded refractor|встроен[а-яё]* рефрактор/i.test(nm)) {
    const byQ = {
      poor:   { ratingMax: 35, overloadThreshold: 20 },
      common: { ratingMax: 35, overloadThreshold: 10 },
      good:   { ratingMax: 40, overloadThreshold: 5 },
      best:   { ratingMax: 45, overloadThreshold: 1 }
    }[q] || { ratingMax: 35, overloadThreshold: 10 };
    return {
      enabled: true,
      shieldNature: "technological",
      shieldType: "dome",
      ratingMin: 1,
      ratingMax: byQ.ratingMax,
      overloadThreshold: byQ.overloadThreshold,
      isSpecialRating: false,
      allowTechCoexist: true,
      rearRatingMax: 0
    };
  }

  // Крылья Элиндраха: 1–40 со всех направлений, 1–75 с тыла (не перегружается)
  if (/aelindrach wings|крылья элиндрах/i.test(nm)) {
    return {
      enabled: true,
      shieldNature: "warp",
      shieldType: "deflector",
      ratingMin: 1,
      ratingMax: 40,
      rearRatingMax: 75,
      overloadThreshold: 0,
      isSpecialRating: false,
      allowTechCoexist: false
    };
  }

  // Кровососущий Плащ Best.Q с вариантом #2 (Жертвенный щит 1–25/5)
  if (sys.category === "bioimplant" && /sanguine mantle|кровососущ[а-яё]* плащ/i.test(nm)) {
    const fx = resolveImplantEffects(item, { qualityBoost });
    if (fx.shieldGrant?.enabled) {
      return {
        ...fx.shieldGrant,
        rearRatingMax: 0,
        allowTechCoexist: false
      };
    }
  }

  if (!baseSh.enabled) return null;
  return {
    enabled: true,
    shieldNature: baseSh.shieldNature || "technological",
    shieldType: baseSh.shieldType || "dome",
    ratingMin: Number(baseSh.ratingMin ?? 1) || 1,
    ratingMax: Number(baseSh.ratingMax) || 0,
    rearRatingMax: 0,
    overloadThreshold: Number(baseSh.overloadThreshold) || 0,
    isSpecialRating: Boolean(baseSh.isSpecialRating),
    allowTechCoexist: false
  };
}

/**
 * Разрешить все числовые эффекты импланта с учётом его Качества, фрейма Максимус (+1 Качество / снятие штрафов) и ручных правок.
 * Принимает Foundry Item или plain-объект `{ name, type, system: { category, quality, effects } }`.
 */
export function resolveImplantEffects(item, opts = {}) {
  const out = {
    charBonuses: {},
    unnaturalFloor: {},
    charValueBonuses: {},
    armourAll: 0,
    apAll: 0,
    naturalArmour: 0,
    naturalArmourLoc: { head: 0, body: 0, arms: 0, legs: 0 },
    machine: 0,
    apHead: 0, apBody: 0, apArms: 0, apLegs: 0,
    tbAbsorption: 0,
    tbAbsorptionBody: 0,
    tbAbsorptionLimbsBody: 0,
    fearRating: 0,
    sizeMod: 0,
    sizeMin: 0,
    initMod: 0,
    speedMod: 0,
    woundsBonus: 0,
    flyer: 0,
    reactionsMod: 0,
    regeneration: 0,
    regenTestMod: 0,
    tbMult: 1,
    protectiveTb: false,
    halfTbAp: false,
    superAP: { head: 0, body: 0, arms: 0, legs: 0 },
    vsType: {},
    vsSub: {},
    immuneFl: false,
    halfFlPostSoak: false,
    immuneBleeding: false,
    immuneBurnPanic: false,
    autoClearStun: false,
    blocksPsy: false,
    isPariah: false,
    psyResistBonus: 0,
    grantsPsychicHood: false,
    freeSustainCount: 0,
    haywireReduce: 0,
    armorAgReduce: 0,
    armorMaxAgBonus: 0,
    painLimitTb: false,
    rearApBonus: 0,
    rearTbBonus: 0,
    critHeadMod: 0,
    critBodyMod: 0,
    critLimbsMod: 0,
    critIxMod: 0,
    critRMod: 0,
    ignoreHeadCrit: false,
    ignoreHeadCritMax: 0,
    hollowBonesCritMod: 0,
    hollowBonesCritReduce: 0,
    ossifiedUnarmoredUnnatT: false,
    shieldGrant: null,
    selectedVariants: []
  };
  if (!item) return out;

  const sys = item.system || {};
  const e = sys.effects || {};
  const frameState = opts?.frameState || null;
  const qualityBoost = Number(opts?.qualityBoost ?? frameState?.qualityBoost ?? 0) || 0;

  // 1) Читаем явные значения из item.system.effects (ручные правки ГМа работают всегда)
  const addMap = (target, stat, val) => {
    const sk = String(stat || "").trim().toLowerCase();
    const n = Number(val) || 0;
    if (!sk || !n) return;
    target[sk] = (target[sk] || 0) + n;
    if (target[sk] === 0) delete target[sk];
  };

  if (e.charBonusStat && (Number(e.charBonusValue) || 0) !== 0) {
    addMap(out.charBonuses, e.charBonusStat, e.charBonusValue);
  }
  if (Array.isArray(e.charBonuses)) {
    for (const cb of e.charBonuses) {
      if (cb?.stat && (Number(cb.value) || 0) !== 0) addMap(out.charBonuses, cb.stat, cb.value);
    }
  }
  if (Array.isArray(e.charValueBonuses)) {
    for (const cb of e.charValueBonuses) {
      if (cb?.stat && (Number(cb.value) || 0) !== 0) addMap(out.charValueBonuses, cb.stat, cb.value);
    }
  }

  out.armourAll        = Number(e.armourAll) || 0;
  out.apAll            = Number(e.apAll) || 0;
  out.naturalArmour    = Number(e.naturalArmour) || 0;
  out.naturalArmourLoc = {
    head: Number(e.naturalArmourHead) || 0,
    body: Number(e.naturalArmourBody) || 0,
    arms: Number(e.naturalArmourArms) || 0,
    legs: Number(e.naturalArmourLegs) || 0
  };
  out.machine          = Number(e.machine) || 0;
  out.apHead           = Number(e.apHead) || 0;
  out.apBody           = Number(e.apBody) || 0;
  out.apArms           = Number(e.apArms) || 0;
  out.apLegs           = Number(e.apLegs) || 0;
  out.tbAbsorption     = Number(e.tbAbsorption) || 0;
  out.tbAbsorptionBody = Number(e.tbAbsorptionBody) || 0;
  out.fearRating       = Number(e.fearRating) || 0;
  out.sizeMod          = Number(e.sizeMod) || 0;
  out.sizeMin          = Number(e.sizeMin) || 0;
  out.initMod          = Number(e.initMod) || 0;
  out.speedMod         = Number(e.speedMod) || 0;
  out.woundsBonus      = Number(e.woundsBonus) || 0;
  out.flyer            = Number(e.flyer) || 0;
  out.reactionsMod     = Number(e.reactionsMod) || 0;

  // 2) Нормализация качества с учётом +1 Качества от фрейма Максимус (artisan → best)
  const effQ = effectiveImplantQuality(item, qualityBoost);
  const q = effQ === "artisan" ? "best" : effQ;

  // 3) Особая логика фреймов Механикум и Абейянта (переключатель и снятие штрафов Максимусом)
  const frameId = identifyMechanicusFrame(item);
  if (frameId === "explorator") {
    const active = frameState ? frameState.exploratorActive : (_readItemFlag(item, "techActive") !== false);
    if (!active && out.speedMod === 2) out.speedMod = 0;
  }
  if (frameId && frameId !== "maximus" && frameState?.penaltiesNegated) {
    if (out.tbAbsorption < 0) out.tbAbsorption = 0;
    if (out.tbAbsorptionBody < 0) out.tbAbsorptionBody = 0;
    if (out.woundsBonus < 0) out.woundsBonus = 0;
    if (out.speedMod < 0) out.speedMod = 0;
    if (out.initMod < 0) out.initMod = 0;
    for (const [k, v] of Object.entries(out.charValueBonuses)) {
      if (v < 0) delete out.charValueBonuses[k];
    }
  }

  // 4) Правило масштабирования по Качеству (с сохранением ручных правок ГМа по полям схемы)
  const rule = _findQualityRule(item.name, sys.category);
  if (rule) {
    if (rule.synthmuscle) {
      if (!out.charBonuses.s) {
        const floorS = (q === "good" || q === "best") ? 4 : 2;
        out.unnaturalFloor.s = Math.max(out.unnaturalFloor.s || 0, floorS);
        if (q === "good" && out.charValueBonuses.ag === undefined) {
          out.charValueBonuses.ag = -10;
        }
      }
      return out;
    }

    let managedKeys = rule._managedKeys;
    if (!managedKeys) {
      const ks = new Set();
      for (const tier of ["poor", "common", "good", "best"]) {
        if (rule[tier] && typeof rule[tier] === "object") {
          for (const k of Object.keys(rule[tier])) ks.add(k);
        }
      }
      managedKeys = [...ks];
      rule._managedKeys = managedKeys;
    }

    const schemaKeys = managedKeys.filter(k => _SCHEMA_EFFECT_KEYS.has(k));
    const ruleOnlyKeys = managedKeys.filter(k => !_SCHEMA_EFFECT_KEYS.has(k));
    const matchesCommon = schemaKeys.every(k => _fieldEquals(k, out[k], rule.common?.[k]));
    const isEmpty = _isResolvedEmpty(out);
    const ov = rule[q] ?? rule.common ?? {};

    const applyKey = (k) => {
      if (_MAP_KEYS.has(k)) {
        out[k] = _normMap(ov[k], { preserveCase: k === "vsSub" });
      } else if (k === "naturalArmourLoc" || k === "superAP") {
        const loc = ov[k] || {};
        out[k] = {
          head: Number(loc.head) || 0,
          body: Number(loc.body) || 0,
          arms: Number(loc.arms) || 0,
          legs: Number(loc.legs) || 0
        };
      } else if (_BOOL_KEYS.has(k)) {
        out[k] = Boolean(ov[k]);
      } else {
        out[k] = Number(ov[k]) || (k === "tbMult" ? 1 : 0);
      }
    };

    if (matchesCommon || isEmpty) {
      for (const k of schemaKeys) applyKey(k);
    }
    for (const k of ruleOnlyKeys) applyKey(k);
  }

  // Абейянт: если отключён от техножреца — не даёт Flyer и не повышает Размер.
  const nm = String(item.name || "");
  if (_ABEYANT_NAME_RE.test(nm) && _readItemFlag(item, "techActive") === false) {
    out.flyer = 0;
    out.sizeMin = 0;
  }

  // 5) Применение выбранных пользователем вариантов качества (system.qualityVariant)
  const rawVariant = String(sys.qualityVariant || "").trim();
  if (rawVariant) {
    const pickedKeys = new Set(rawVariant.split(",").map(x => x.trim()).filter(Boolean));
    const optsList = _extractImplantQualityChoiceOptions(item, effQ);
    for (const opt of optsList) {
      if (!pickedKeys.has(opt.key)) continue;
      out.selectedVariants.push(opt.label);
      _applyQualityVariantTextToEffects(out, opt.label, { item, effQ });
    }
  } else if (q === "good" && sys.category === "bioimplant" && /shock-?absorbing muscles|мышц[а-яё]*-?амортизатор/i.test(nm)) {
    // Совместимость: если на Good.Q Мышц-Амортизаторов вариант ещё не выбран — снимаем штраф инициативы по умолчанию.
    if (out.initMod < 0) out.initMod = 0;
  }

  // 6) Активные переключатели (flag "techActive") для боевых/временных режимов имплантов
  const mech = implantMech(nm, sys.category);
  const toggleOn = mech?.toggle ? isImplantToggleActive(item, mech) : Boolean(_readItemFlag(item, "techActive"));
  if (toggleOn) {
    if (sys.category === "bioimplant") {
      // Метаболический Двигатель: Выброс Биомассы (+4 SPD, +30 S на 1 час)
      if (/metabolic engine|метаболическ[а-яё]* двигател/i.test(nm)) {
        out.speedMod += 4;
        out.charValueBonuses.s = (out.charValueBonuses.s || 0) + 30;
      }
      // Клеточная Броня Best #1: Активная оборона (+8 AP всем частям на 1 раунд)
      if (/cellular carapace|клеточн[а-яё]* брон/i.test(nm) && q === "best"
          && out.selectedVariants.some(v => /активная\s+оборона/i.test(v))) {
        out.apAll += 8;
      }
      // Железа Страха: 1/день Fear (2) (Poor 1, Best #2 → Fear 3)
      if (/terror gland|желез[а-яё]* страх/i.test(nm)) {
        const hasBest3 = q === "best" && out.selectedVariants.some(v => /усиленная\s+паника/i.test(v));
        const activeFear = hasBest3 ? 3 : (q === "poor" ? 1 : 2);
        out.fearRating = Math.max(out.fearRating, activeFear);
      }
      // Паразит Зависимости: прилив (+10 S/T/A; Poor +5 S/T; Best #1 +15 S/T/A)
      if (/addiction worm|паразит зависимост/i.test(nm)) {
        const hasBest1 = q === "best" && out.selectedVariants.some(v => /усиленный\s+прилив/i.test(v));
        const val = hasBest1 ? 15 : (q === "poor" ? 5 : 10);
        out.charValueBonuses.s = (out.charValueBonuses.s || 0) + val;
        out.charValueBonuses.t = (out.charValueBonuses.t || 0) + val;
        if (q !== "poor") out.charValueBonuses.ag = (out.charValueBonuses.ag || 0) + val;
      }
      // Теневой Симбиот Best #3: Живой покров (+2 AP в тусклом / +4 в тьме)
      if (/shadow symbiote|тенев[а-яё]* симбиот/i.test(nm) && q === "best"
          && out.selectedVariants.some(v => /живой\s+покров/i.test(v))) {
        out.apAll += 2;
      }
    } else {
      // Клеть Старца Таксиарха: активное Гаол-поле (1⚡) удваивает снижение Haywire (−4 / Best −6)
      if (/cage of elder taxiarch|клеть старца такси/i.test(nm) && q !== "poor" && out.haywireReduce > 0) {
        out.haywireReduce *= 2;
      }
    }
  }

  return out;
}

const CHAR_CHIP_ABBR = Object.freeze({
  ws: "WS", bs: "BS", s: "S", t: "T", ag: "A",
  int: "I", per: "P", wp: "W", fel: "F", inf: "Inf"
});
const NAT_LOC_LABELS = Object.freeze([
  ["head", "голова"], ["body", "торс"], ["arms", "руки"], ["legs", "ноги"]
]);

/**
 * Построить список читаемых русских чипов авто-эффектов импланта из resolveImplantEffects(item) + фрейм-механик.
 */
export function formatImplantAutoChips(item, opts = {}) {
  const fx = resolveImplantEffects(item, opts);
  const chips = [];
  const sgn = (n) => `${n > 0 ? "+" : ""}${n}`;
  const abbr = (k) => CHAR_CHIP_ABBR[k] || String(k).toUpperCase();

  for (const [k, v] of Object.entries(fx.charBonuses)) {
    if (v) chips.push(`Unnatural ${abbr(k)} (${sgn(v)})`);
  }
  for (const [k, v] of Object.entries(fx.unnaturalFloor)) {
    if (v > 0) chips.push(`Unnatural ${abbr(k)} (мин. ${v})`);
  }
  for (const [k, v] of Object.entries(fx.charValueBonuses)) {
    if (v) chips.push(`${sgn(v)} к ${abbr(k)}`);
  }
  if (fx.tbMult > 1)       chips.push(`×${fx.tbMult} T.b поглощения физ. урона`);
  if (fx.tbAbsorption)     chips.push(`${sgn(fx.tbAbsorption)} T.b поглощения`);
  if (fx.tbAbsorptionBody) chips.push(`${sgn(fx.tbAbsorptionBody)} T.b поглощения (торс)`);
  if (fx.tbAbsorptionLimbsBody) chips.push(`${sgn(fx.tbAbsorptionLimbsBody)} T.b поглощения (торс/конечности)`);
  if (fx.protectiveTb)     chips.push("Protective (T.b) все зоны");
  if (fx.halfTbAp)         chips.push("+½ T.b (▼) AP все зоны");
  if (fx.machine > 0)      chips.push(`Machine (+${fx.machine})`);
  if (fx.naturalArmour > 0) chips.push(`Natural Armour (${fx.naturalArmour})`);
  const natParts = [];
  for (const [lk, label] of NAT_LOC_LABELS) {
    const val = fx.naturalArmourLoc?.[lk] || 0;
    if (val > 0) natParts.push(`${label} ${val}`);
  }
  if (natParts.length)     chips.push(`Natural Armour (${natParts.join(", ")})`);
  if (fx.armourAll)        chips.push(`${sgn(fx.armourAll)} AP все зоны`);
  if (fx.apAll)            chips.push(`${sgn(fx.apAll)} AP все зоны`);
  if (fx.apHead)           chips.push(`${sgn(fx.apHead)} AP голова`);
  if (fx.apBody)           chips.push(`${sgn(fx.apBody)} AP тело`);
  if (fx.apArms)           chips.push(`${sgn(fx.apArms)} AP руки`);
  if (fx.apLegs)           chips.push(`${sgn(fx.apLegs)} AP ноги`);
  if (fx.superAP && (fx.superAP.head || fx.superAP.body || fx.superAP.arms || fx.superAP.legs)) {
    chips.push(`Сверхброня ${fx.superAP.head}/${fx.superAP.body}/${fx.superAP.arms}/${fx.superAP.legs}`);
  }
  for (const [tk, tv] of Object.entries(fx.vsType || {})) {
    if (tv) chips.push(`${sgn(tv)} AP vs ${tk === "energy" ? "E" : tk}`);
  }
  for (const [sk, sv] of Object.entries(fx.vsSub || {})) {
    if (sv) chips.push(`${sgn(sv)} AP vs (${sk})`);
  }
  if (fx.rearApBonus > 0)  chips.push(`+${fx.rearApBonus} погл. с задней арки`);
  if (fx.rearTbBonus > 0)  chips.push(`+${fx.rearTbBonus} T.b с задней арки`);
  if (fx.regeneration > 0) chips.push(`Regeneration (${fx.regeneration})${fx.regenTestMod ? ` (+${fx.regenTestMod} T)` : ""}`);
  if (fx.immuneFl)         chips.push("Иммунитет к E(Fl)");
  if (fx.halfFlPostSoak)   chips.push("E(Fl) после погл. ÷2 ▲");
  if (fx.immuneBleeding)   chips.push("Иммунитет к кровотечению");
  if (fx.immuneBurnPanic)  chips.push("Авто-успех vs паника Горения");
  if (fx.autoClearStun)    chips.push("Авто-снятие Оглушения (конец хода)");
  if (fx.isPariah)         chips.push("Пария (Нуль-поле)");
  if (fx.psyResistBonus)   chips.push(`+${fx.psyResistBonus} W против пси/варпа`);
  if (fx.grantsPsychicHood) chips.push("Пси-Капюшон (+30 W)");
  if (fx.blocksPsy && !fx.isPariah) chips.push("Блокирует свои психосилы");
  if (fx.freeSustainCount) chips.push(`−${fx.freeSustainCount} штраф тPR поддержания`);
  if (fx.haywireReduce)    chips.push(`−${fx.haywireReduce} Haywire`);
  if (fx.armorAgReduce || fx.armorMaxAgBonus) chips.push(`Силовая броня: −${fx.armorAgReduce} штр. A / +${fx.armorMaxAgBonus} Max.A`);
  if (fx.painLimitTb)      chips.push("+T.b к лимиту Очков Боли");
  if (fx.ossifiedUnarmoredUnnatT) chips.push("Unnatural T (+2 / +4 без брони >3 AP)");
  if (fx.woundsBonus)      chips.push(`${sgn(fx.woundsBonus)} Ран`);
  if (fx.initMod)          chips.push(`Инициатива ${sgn(fx.initMod)}`);
  if (fx.speedMod)         chips.push(`SPD ${sgn(fx.speedMod)}`);
  if (fx.flyer > 0)        chips.push(`Flyer (${fx.flyer})`);
  if (fx.sizeMod)          chips.push(`Размер ${sgn(fx.sizeMod)}`);
  if (fx.sizeMin > 0)      chips.push(`Мин. Размер ${fx.sizeMin}`);
  if (fx.fearRating > 0)   chips.push(`Fear (${fx.fearRating})`);
  if (fx.reactionsMod)     chips.push(`Реакции ${sgn(fx.reactionsMod)}`);
  if (fx.shieldGrant?.enabled) chips.push(`Щит ${fx.shieldGrant.ratingMin}–${fx.shieldGrant.ratingMax}/${fx.shieldGrant.overloadThreshold}`);
  for (const sv of (fx.selectedVariants || [])) {
    const label = `Выбор: ${sv}`;
    if (!chips.includes(label)) chips.push(label);
  }

  for (const fc of formatFrameExtraChips(item, opts?.frameState || null)) {
    if (!chips.includes(fc)) chips.push(fc);
  }

  return chips;
}
