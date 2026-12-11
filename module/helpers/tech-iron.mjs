// module/helpers/tech-iron.mjs
// ═════════════════════════════════════════════════════════════════════════════
//  Оценка требования «Железа» (Технофокусов, имплантов, мехадендритов и
//  священного снаряжения вроде Топора Омниссии) для Техночудес.
//  Чистый листовой модуль L1 (импортирует только constants/implant-mechanics.mjs).
// ═════════════════════════════════════════════════════════════════════════════

import {
  IRON_TEST_MOD,
  QUALITY_ORDER,
  effectiveImplantQuality,
  ironModForQuality,
  leastQuality,
  resolveActorFrameState
} from "../constants/implant-mechanics.mjs";
import { actorItemsArray } from "./utils.mjs";

const Q_LABELS = Object.freeze({
  poor:    "Poor.Q",
  common:  "Comm.Q",
  good:    "Good.Q",
  best:    "Best.Q",
  artisan: "Best.Q"
});

const GEAR_IRON_TYPES = new Set(["weapon", "gear", "tool", "armorMod"]);
const IMPLANT_IRON_TYPES = new Set(["implant", "cybernetic"]);

const MECHADENDRITE_NAME_RE = /mechadendrit|мехадендр|механодендр|mechatendril|мехатендр|dendrite\s+blade|дендрит[\s-]+лезв|servo-?(?:arm|talon|harness)|серво-?(?:рук|когот|когт|обвяз)|fyceline\s+torch|фуцелинов[а-яё]*\s+факел|plasma\s+cutter|плазменн[а-яё]*\s+резак|prehensile\s+dataspike|цепк[а-яё]*\s+даташип/i;
const OPTICAL_RE = /optical|оптическ/i;
const HARNESS_RE = /servo-?harness|серво-?обвяз/i;
const COUNT_MCD_RE = /^(\d+)\s*\+?\s*(?:мехадендрит|механодендрит|mechadendrit|mcd)[а-яёa-z]*(.*)$/i;

// Двуязычные и орфографические синонимы имён «Железа» из библиотеки Техночудес и Имплантов.
const IRON_ALIAS_GROUPS = Object.freeze([
  ["omnissiah axe", "топор омниссии", "ось омниссии"],
  ["fabricator module", "fabrication module", "модуль фабрикации"],
  ["noospheric emitter", "noospheric emitters", "ноосферный эмиттер", "ноосферные эмиттеры"],
  ["noospheric uplink", "ноосферный аплинк"],
  ["optical mechadendrite", "оптический мехадендрит"],
  ["medicae mechadendrite", "медицинский мехадендрит"],
  ["technical mechadendrite", "технический мехадендрит"],
  ["manipulator mechadendrite", "манипулятор мехадендрит"],
  ["ballistic mechadendrite", "баллистический мехадендрит"],
  ["mechatendril", "мехатендрил"],
  ["plasma cutter", "плазменный резак"],
  ["fyceline torch", "фуцелиновый факел"],
  ["ferric lure implants", "ferric lure", "ферромагнитные импланты", "ферромагнитный имплант"],
  ["luminen capacitors", "люминен конденсаторы", "люмин конденсаторы"],
  ["maglev coils", "маглев спирали"],
  ["efm circuits", "эфм цепи"],
  ["sanctus canister", "канистра санктус"],
  ["autosanguine", "автосангвина"],
  ["hasta numerica", "гаста нумерика"],
  ["logis engine", "логис движитель"],
  ["repository of moravec", "репозиторий моравека"],
  ["runic circuits", "рунические цепи"],
  ["respirator unit", "респиратор"],
  ["cranial circuitry", "черепные цепи"],
  ["cyber-mantle", "кибер-мантия", "кибермантия"],
  ["embedded auspex", "встроенный ауспекс"],
  ["embedded refractor", "встроенный рефрактор"],
  ["all-seeing eye", "всевидящее око"],
  ["noise reductor", "шумовой редуктор"],
  ["excursion field", "прогулочное поле", "экскурсионное поле"],
  ["omnion shield", "омнионный щит"],
  ["unctor cognis", "унктор когнис"],
  ["energeia enhancer", "энергейя усилитель"],
  ["manus poenae", "манус поэнаэ", "манус поэна"],
  ["solar converter", "солнечный конвертер"]
]);

/** Нормализация строки для сопоставления имён Железа. */
function normIronText(raw) {
  return String(raw ?? "")
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/\bmcd\b/gi, "mechadendrite")
    .replace(/(^|[^а-яёa-z0-9_])мкд(?=$|[^а-яёa-z0-9_])/gi, "$1мехадендрит")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Нормализация Качества «Железа» (artisan → best и локализованные/сокращённые формы).
 * @param {string} raw
 * @returns {"poor"|"common"|"good"|"best"}
 */
export function normalizeIronQuality(raw) {
  const q = String(raw ?? "common").trim().toLowerCase();
  if (q === "poor" || q === "poor.q" || q.startsWith("низк")) return "poor";
  if (q === "good" || q === "good.q" || q.startsWith("хорош")) return "good";
  if (q === "best" || q === "best.q" || q.startsWith("высш")) return "best";
  if (q === "artisan" || q === "arts.q" || q.startsWith("мастер") || q.startsWith("искусн")) return "best";
  return "common";
}

function getActorItems(actor) {
  return actorItemsArray(actor);
}

function isImplantInstalled(item) {
  if (!item) return false;
  if (typeof item.getFlag === "function") {
    return Boolean(item.getFlag("warhammer-dbc", "installed"));
  }
  return Boolean(item.flags?.["warhammer-dbc"]?.installed);
}

function isMechadendriteImplant(item) {
  if (!item || !IMPLANT_IRON_TYPES.has(item.type)) return false;
  if (!isImplantInstalled(item)) return false;
  const cat = String(item.system?.category || "").trim().toLowerCase();
  if (cat === "mechadendrite") return true;
  return MECHADENDRITE_NAME_RE.test(String(item.name || ""));
}

/** Список установленных мехадендритов актора (с учётом Servo-Harness = 4 слота и +1Q Максимуса). */
function collectInstalledMechadendrites(actor, { excludeOptical = false } = {}) {
  const list = [];
  const qBoost = resolveActorFrameState(actor).qualityBoost;
  for (const item of getActorItems(actor)) {
    if (!isMechadendriteImplant(item)) continue;
    const nm = String(item.name || "");
    if (excludeOptical && OPTICAL_RE.test(nm)) continue;
    const quality = normalizeIronQuality(effectiveImplantQuality(item, qBoost));
    const weight = HARNESS_RE.test(nm) ? 4 : Math.max(1, Number(item.system?.quantity) || 1);
    list.push({
      itemName: nm,
      itemType: item.type,
      quality,
      weight
    });
  }
  return list;
}

/**
 * Подсчитать количество установленных мехадендритов у актора.
 * @param {object} actor
 * @param {{ excludeOptical?: boolean }} [opts]
 * @returns {number}
 */
export function countInstalledMechadendrites(actor, { excludeOptical = false } = {}) {
  return collectInstalledMechadendrites(actor, { excludeOptical })
    .reduce((sum, entry) => sum + entry.weight, 0);
}

/** Построить набор всех нормализованных алиасов для требуемого токена Железа. */
function expandReqAliases(reqToken) {
  const base = normIronText(reqToken);
  const set = new Set([base]);
  for (const group of IRON_ALIAS_GROUPS) {
    if (group.some(a => base === a || base.includes(a) || (base.length >= 5 && a.includes(base)))) {
      for (const a of group) set.add(a);
    }
  }
  return [...set].filter(Boolean);
}

/** Совпадает ли имя кандидата с набором алиасов требования Железа. */
function candidateMatchesAliases(candidateName, aliases) {
  const full = normIronText(candidateName);
  if (!full) return false;
  const halves = full
    .split("/")
    .map(p => p.replace(/\([^)]*\)/g, "").trim())
    .filter(Boolean);

  for (const alias of aliases) {
    if (full.includes(alias)) return true;
    for (const h of halves) {
      if (h === alias || h.includes(alias)) return true;
    }
  }
  return false;
}

/** Собрать пул кандидатов «Железа» с актора (установленные импланты, снаряжение/оружие, techFocus). */
function collectIronCandidates(actor) {
  const pool = [];
  const qBoost = resolveActorFrameState(actor).qualityBoost;
  for (const item of getActorItems(actor)) {
    const t = item?.type || "";
    if (IMPLANT_IRON_TYPES.has(t)) {
      if (!isImplantInstalled(item)) continue;
      pool.push({
        itemName: String(item.name || ""),
        itemType: t,
        quality: normalizeIronQuality(effectiveImplantQuality(item, qBoost)),
        priority: 2
      });
    } else if (GEAR_IRON_TYPES.has(t)) {
      pool.push({
        itemName: String(item.name || ""),
        itemType: t,
        quality: normalizeIronQuality(item.system?.quality),
        priority: 1
      });
    }
  }
  const techFocus = actor?.system?.techFocus;
  if (Array.isArray(techFocus)) {
    for (const tf of techFocus) {
      if (!tf?.name) continue;
      pool.push({
        itemName: String(tf.name),
        itemType: "techFocus",
        quality: normalizeIronQuality(tf.quality),
        priority: 2
      });
    }
  }
  return pool;
}

function qualityRank(q) {
  return QUALITY_ORDER[normalizeIronQuality(q)] ?? 1;
}

/**
 * Проверить наличие и Качество требуемого «Железа» у актора.
 * Поддерживает:
 *  • Топор Омниссии («Omnissiah Axe» / «Топор Омниссии» среди оружия/снаряжения)
 *  • Счётные мехадендриты («2+ мехадендрита», «4+ мехадендрита (кроме Оптических)»)
 *  • Сокращения MCD («Optical MCD», «Medicae MCD или Technical MCD»)
 *  • Альтернативы «A или B» / «A or B» (берётся наилучшее Качество среди имеющихся)
 *  • Алиасы («Fabricator Module» ↔ «Fabrication Module», «Noospheric Emitter(s)»)
 *  • Качество «artisan» → приравнено к Best.Q (+10 к тесту, +1 к I.b).
 */
export function evaluateTechIron(actor, ironStr) {
  const raw = String(ironStr ?? "").trim();
  if (!raw || /^[—–-]+$/.test(raw)) {
    return {
      ok: true,
      required: [],
      missing: [],
      matched: [],
      worstQuality: null,
      ironMod: 0,
      ironIbDelta: 0,
      summary: ""
    };
  }

  const required = raw.split(/[,;\n]+/).map(s => s.trim()).filter(Boolean);
  const candidates = collectIronCandidates(actor);
  const intTot = Number(actor?.system?.characteristics?.int?.total) || 0;
  const calcIbDelta = (mod) => (mod ? Math.floor(Math.max(0, intTot + mod) / 10) - Math.floor(Math.max(0, intTot) / 10) : 0);

  const matched = [];
  const missing = [];

  for (const req of required) {
    // 1. Требование по количеству мехадендритов («2+ мехадендрита», «4+ мехадендрита (кроме Оптических)»)
    const countM = req.match(COUNT_MCD_RE);
    if (countM) {
      const need = Math.max(1, Number(countM[1]) || 1);
      const excludeOptical = /кроме\s+оптич|except\s+optical|non-?optical/i.test(countM[2] || req);
      const mcds = collectInstalledMechadendrites(actor, { excludeOptical });
      const total = mcds.reduce((s, x) => s + x.weight, 0);
      if (total >= need) {
        // Берём `need` наилучших по Качеству установленных мехадендритов и определяем худшее Качество среди них
        const expanded = [];
        for (const m of mcds) {
          for (let i = 0; i < m.weight; i++) expanded.push(m.quality);
        }
        expanded.sort((a, b) => qualityRank(b) - qualityRank(a));
        const usedQualities = expanded.slice(0, need);
        const worstQ = normalizeIronQuality(leastQuality(usedQualities) || "common");
        const mod = ironModForQuality(worstQ);
        matched.push({
          req,
          itemName: `${total}× Мехадендрит${excludeOptical ? " (не опт.)" : ""}`,
          itemType: "implant",
          quality: worstQ,
          mod,
          ibDelta: calcIbDelta(mod)
        });
      } else {
        missing.push(req);
      }
      continue;
    }

    // 2. Альтернативы «A или B» / «A or B» (выбирается кандидат с максимальным Качеством)
    const alternatives = req.split(/\s+или\s+|\s+or\s+/i).map(s => s.trim()).filter(Boolean);
    let bestHit = null;
    for (const alt of alternatives) {
      const aliases = expandReqAliases(alt);
      for (const cand of candidates) {
        if (!candidateMatchesAliases(cand.itemName, aliases)) continue;
        if (
          !bestHit
          || qualityRank(cand.quality) > qualityRank(bestHit.quality)
          || (qualityRank(cand.quality) === qualityRank(bestHit.quality) && cand.priority > bestHit.priority)
        ) {
          bestHit = cand;
        }
      }
    }

    if (bestHit) {
      const q = normalizeIronQuality(bestHit.quality);
      const mod = ironModForQuality(q);
      matched.push({
        req,
        itemName: bestHit.itemName,
        itemType: bestHit.itemType,
        quality: q,
        mod,
        ibDelta: calcIbDelta(mod)
      });
    } else {
      missing.push(req);
    }
  }

  const ok = missing.length === 0;
  const worstQuality = matched.length
    ? normalizeIronQuality(leastQuality(matched.map(m => m.quality)) || "common")
    : null;
  const ironMod = ok && worstQuality ? (IRON_TEST_MOD[worstQuality] ?? ironModForQuality(worstQuality)) : 0;
  const ironIbDelta = ok ? calcIbDelta(ironMod) : 0;

  let summary = "";
  if (!ok) {
    summary = `Нет Железа: ${missing.join(", ")}`;
  } else if (matched.length) {
    const itemsTxt = matched
      .map(m => `${m.itemName.split("/")[0].trim()} ${Q_LABELS[m.quality] || m.quality}`)
      .join(", ");
    const modTxt = ironMod >= 0 ? `+${ironMod}` : `−${Math.abs(ironMod)}`;
    const ibTxt = ironIbDelta ? `, I.b ${ironIbDelta > 0 ? `+${ironIbDelta}` : `−${Math.abs(ironIbDelta)}`}` : "";
    summary = `Железо (${itemsTxt}) → тест ${modTxt}${ibTxt}`;
  }

  return {
    ok,
    required,
    missing,
    matched,
    worstQuality,
    ironMod,
    ironIbDelta,
    summary
  };
}
