// ════════════════════════════════════════════════════════════════════════
//  Чистый (Foundry-free) движок происхождения и разбора характеристик Аэльдари.
//  Объединяет все 5 ветвей Аэльдари: Азуриане, Иннари, Друкхари, Арлекины, Экзодиты.
// ════════════════════════════════════════════════════════════════════════

import { getWorld, getBand } from "./aeldari-origins.mjs";
import { getDrukhariDistrict, getDrukhariFaction } from "./drukhari-factions.mjs";
import { getMasque, getHarlequinRoleMask } from "./harlequin-masques.mjs";
import {
  AELDARI_BRANCHES,
  isAeldariBranch,
  effectiveAeldariBranch,
  AELDARI_PSY_DISCIPLINES_BY_BRANCH,
  getAllowedAeldariPsyDisciplines,
  EXODITE_MAIDEN_WORLDS,
  getExoditeWorld,
  buildExoditeWorldOptions
} from "./aeldari-branches.mjs";

export {
  AELDARI_BRANCHES,
  isAeldariBranch,
  effectiveAeldariBranch,
  AELDARI_PSY_DISCIPLINES_BY_BRANCH,
  getAllowedAeldariPsyDisciplines,
  EXODITE_MAIDEN_WORLDS,
  getExoditeWorld,
  buildExoditeWorldOptions
};

/** Девять основных характеристик (без Inf и Cor) — пул для «любых характеристик». */
export const AELDARI_MAIN_STATS = ["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel"];

const STAT_ABBR = {
  ws: "WS", bs: "BS", s: "S", t: "T", ag: "A", int: "I", per: "P", wp: "W", fel: "F", inf: "Inf"
};

const STAT_TOKEN_MAP = {
  ws: "ws", bs: "bs",
  s: "s", str: "s",
  t: "t", tou: "t",
  a: "ag", ag: "ag", agi: "ag",
  i: "int", int: "int",
  p: "per", per: "per",
  w: "wp", wp: "wp",
  f: "fel", fel: "fel",
  inf: "inf"
};

// ── Три брата Братства Солнечной Вспышки (корсарская банда) ──────────────────
export const SOLAR_FLARE_BROTHERS = [
  {
    id: "faendris",
    name: "Фаэндрис",
    label: "Фаэндрис (+3 WS, +3 S, –3 A)",
    chars: "+3 WS, +3 S, –3 A",
    short: "Против Людей: +10 (+20 с Hatred) на состязания против людских психосил и техночудес."
  },
  {
    id: "siriolas",
    name: "Сириолас",
    label: "Сириолас (+3 BS, +3 P, –3 W)",
    chars: "+3 BS, +3 P, –3 W",
    short: "Против Некронов: вдвое (▲) снижает трейт Machine (игнорирует при Избирательных атаках)."
  },
  {
    id: "erandael",
    name: "Эрандаэль",
    label: "Эрандаэль (+3 I, +3 W или F, –3 WS или BS)",
    chars: "+3 I, +3 W или F, –3 WS или BS",
    short: "Против Орков: +2 к Экстремальному Урону и +1 к критическим эффектам."
  }
];

export function getSolarFlareBrother(id) {
  return SOLAR_FLARE_BROTHERS.find(b => b.id === id) || null;
}

// ── Каноничные числовые бонусы происхождений из текста особенностей ──────────
const ORIGIN_FATE_MODS = {
  altansar: 1,
  crowSpirits: -2
};

const ORIGIN_GP_BONUSES = {
  thornsCoronus:          { gp: 2, scope: "" },
  wych_nasiliya:          { gp: 2, scope: "" },
  wych_trinadcatoy_nochi: { gp: 3, scope: "" }
};

/** Целевые пулы Очков Снаряжения от происхождений (тратятся ТОЛЬКО на указанную категорию). */
export const ORIGIN_SCOPED_GP_POOLS = {
  kaelor: {
    id: "kaelor", gp: 3, scope: "боевые стимуляторы Друкхари",
    filter: "drukhariStims", label: "Кэлор (+3 ОС: боевые стимуляторы Друкхари)"
  },
  ellarionRaiders: {
    id: "ellarionRaiders", gp: 3, scope: "имперское снаряжение",
    filter: "imperial", label: "Корсары Элларион (+3 ОС: имперское снаряжение)"
  },
  dist_pandaymon: {
    id: "dist_pandaymon", gp: 3, scope: "оружие и броня Друкхари",
    filter: "drukhariCombat", label: "Пандаймон (+3 ОС: оружие и броня Друкхари)"
  },
  kab_bushuyushchey_buri: {
    id: "kab_bushuyushchey_buri", gp: 3, scope: "имперское снаряжение",
    filter: "imperial", label: "Кабал Бушующей Бури (+3 ОС: имперское снаряжение)"
  }
};

/** Дополнительные каноничные механики происхождений Аэльдари/Друкхари/Арлекинов. */
export const ORIGIN_MECHANICS = {
  pautina:                { grantSkills: ["Forbidden Lore (SercamBelach)+10"], grantTalents: ["Enemy (Chaos)", "Hatred (Chaos)", "Peer (Арлекины)"] },
  alaitoc:                { grantTalents: ["Peer (Мир-Корабль Алайток)", "Peer (Рейнджеры Алайтока)", "Hatred (Некроны)", "Hatred (Империум)"] },
  arahquin:               { grantSkills: ["Navigation (Warp)+10"], extraOriginGear: ["Моносетевое оружие до R2 (Арах-Квин)"] },
  varantha:               { grantSkills: ["Commerce+10"] },
  ilaManesh:              { grantSkills: ["Forbidden Lore (Astartes)+10", "Forbidden Lore (Mon-Keigh)+10"], grantTalents: ["Hatred (Повелители Ночи)", "Peer (Мандрагоры)"] },
  ilKait:                 { grantSkills: ["Common Lore (Druchii)+20", "Forbidden Lore (Mon-Keigh)+10"] },
  ilramen:                { grantTalents: ["Hatred (Орки)", "Hatred (Друкхари)"], extraOriginGear: ["Друкхарийское оружие до R2 (Best.Q)", "Друкхарийское оружие до R2 (Best.Q)"] },
  kinshara:               { grantSkills: ["Forbidden Lore (Bonesinger)+20"] },
  kherIs:                 { grantTalents: ["Cold Hearted"] },
  niatho:                 { grantTalents: ["Polyglot"] },
  taialShara:             { grantTalents: ["Infernal Familiarity"] },
  uthuriel:               { grantSkills: ["Forbidden Lore (SercamBelach)+10"] },
  feinSineal:             { grantTalents: ["Paranoia"] },
  shenesshar:             { grantTalents: ["Wisdom of the Ancients"] },
  bielTan:                { grantTalents: ["Fearless", "Peer (Экзодиты)"], extraOriginGear: ["Любой элемент арсенала до R3 (Биель-Тан)"] },
  saimHann:               { grantSkills: ["Operate (Aeronautica)+20"] },
  blackLibrary:           { grantTalents: ["Good Reputation (Арлекины)"], extraOriginGear: ["Любое арлекинское снаряжение до R4 (Чёрная Библиотека)"] },
  spineBreakers:          { grantSkills: ["Interrogate+20"] },
  ellarionRaiders:        { grantTalents: ["Peer (Радикалы Ордо Ксенос)"] },
  thornsCoronus:          { grantTalents: ["Peer (Вольный Торговец ×2)"] },
  dist_nizhniy_kommorag:  { grantSkills: ["Forbidden Lore (Mutants)+10", "Forbidden Lore (Pirates)+10", "Forbidden Lore (Underworld)+10"] },
  dist_port_poteryannyh_dush: { grantSkills: ["Commerce+10"] },
  dist_serdcevina:        { grantTalents: ["Lost Nobility", "Hatred (Империум)"], upgradeStartGearQuality: { step: 1, cap: "best" } },
  dist_muraveynik:        { removesTraits: ["Through the Pain", "Through Pain"] },
  kab_bagryanogo_cveteniya: { grantSkills: ["Forbidden Lore (Pirates)+10"], grantTalents: ["Peer (Людские Корсары)"] },
  kab_bushuyushchey_buri: { grantTalents: ["Peer (Инквизиция)", "Good Reputation (Лорд-Инквизитор)"] },
  kab_zhivogo_nozha:      { grantSkills: ["Forbidden Lore (Mon-Keigh)+20", "Forbidden Lore (Archeotech)+20"], grantTalents: ["Peer (Ксенариты)", "Enemy (Адептус Кустодес)", "Enemy (Инквизиция)"] },
  kab_iskrivlennoy_mantii:{ grantSkills: ["Forbidden Lore (Mechanicum)+10", "Tech-Use+20"] },
  kab_klinkov_zhelaniya:  { grantSkills: ["Operate (Aeronautica)+10"] },
  kab_kogtya_siriksa:     { grantSkills: ["Scholastic Lore (Occult)+10", "Forbidden Lore (Daemons)+20", "Forbidden Lore (Warp)+20", "Linguistics (True Tongue)"], extraOriginGear: ["Нечистый том (Good.Q)", "Нечистый том (Good.Q)", "Нечистый том (Good.Q)"] },
  kab_krovavogo_cveteniya:{ grantSkills: ["Forbidden Lore (Astartes)+10"], grantTalents: ["Peer (Кабал Висящего Черепа)", "Peer (Ковен Тринадцати Шрамов)", "Peer (Дети Императора)"] },
  kab_obsidianovoy_rozy:  { grantSkills: ["Trade (Armourer)+10", "Trade (Engineer)+10", "Trade (Weaponsmith)+10"], upgradeStartWeaponsQuality: { target: "best", maxRarity: 3 } },
  kab_osvezhevannogo_cherepa: { grantSkills: ["Common Lore (War)+20", "Forbidden Lore (Mon-Keigh)+10"] },
  kab_otravlennogo_klyka: { grantSkills: ["Forbidden Lore (Tyranid)+10"] },
  kab_otsechennyh:        { grantTalents: ["Peer (Кабал Отсечённых)"], extraOriginGear: ["Имплант левой руки Best.Q (3 модификации; Кабал Отсечённых)"] },
  kab_rezhushchego_lotosa:{ grantTalents: ["Lost Nobility"] },
  kab_slomannogo_pozvonochnika: { grantTalents: ["Unusual Animals"] },
  kab_trinadcatogo_shepota: { bonusXpIf: ({ subKey }) => subKey === "mandrake" ? 750 : 0 },
  kab_umirayushchego_solnca: {
    waiveTruebornIf: ({ archKey }) => archKey === "drKabalite",
    bonusXpIf: ({ subKey, archKey }) => (archKey === "drKabalite" && subKey !== "truebornDrukhari") ? 750 : 0
  },
  kab_chernoy_slezy:      { grantSkills: ["Scholastic Lore (Chymistry)+10", "Trade (Chymist)+10"] },
  kab_chernyy_miriad:     { grantSkills: ["Deceive+20", "Scrutiny+20"], grantTalents: ["Paranoia"] },
  wych_nasiliya:          { grantTalents: ["Peer (Асдрубаэль Вект)"], upgradeStartGearQuality: { step: 1, cap: "best" } },
  wych_sedmogo_gorya:     { grantTalents: ["Peer (Арлекины)"], grantSkills: ["Forbidden Lore (Xenos (Tyranids))+10"] },
  wych_stalnogo_klyka:    { grantTalents: ["Everything a Weapon"] },
  wych_ubiystva:          { grantSkills: ["Tech-Use+10", "Operate (Aeronautica)+10"] },
  wych_yarosti:           { grantTalents: ["Unusual Animals"] },
  cov_vechnoy_spirali:    { grantSkills: ["Tech-Use+20"] },
  cov_izmenennyh:         { grantSkills: ["Scholastic Lore (Chymistry)+20", "Tech-Use+20", "Trade (Chymist)+20"] },
  cov_sglaz:              { grantSkills: ["Tech-Use+20"] },
  cov_trinadcati_shramov: { grantSkills: ["Forbidden Lore (Astartes)+10", "Forbidden Lore (Astartes Implants)+10", "Forbidden Lore (Heresy)+10"] },
  cov_chernogo_snishozhdeniya: { grantSkills: ["Survival+20"] },
  reaperMirth: {
    grantTalents: ["Enemy (Империум)", "Enemy (Культ Механикум)"],
    grantSkills: ["Forbidden Lore (Xenos (Tyranid))+20"],
    roleMaskCharMods: { light: { fel: 8 }, twilight: { fel: 8 } }
  },
  frozenStars: {
    grantTalents: ["Hatred (Все кроме Эльдар)"],
    grantSkills: ["Common Lore (Сегментум Ультима)+20", "Forbidden Lore (Mon-Keigh)+20"]
  },
  endlessSong: {
    grantTalents: ["Peer (Мир-Корабль Ультве)", "Peer (Саламандры)"],
    grantSkills: ["Common Lore (Nocturne)+10", "Linguistics (Nocturnal)", "Trade (Armourer)+10", "Trade (Weaponsmith)+10"]
  },
  midnightSorrow: {
    grantTalents: ["Hatred (Хаос)", "Hatred (Варп)"],
    grantSkills: ["Forbidden Lore (Daemons)+30", "Forbidden Lore (Warp)+30"]
  },
  sleepingShadow: {
    grantTalents: ["Hatred (Адептус Механикус)", "Hatred (Некроны)"],
    grantSkills: ["Common Lore (Tech)+20", "Forbidden Lore (Mechanicum)+20", "Forbidden Lore (Xenos (Necron))+20"]
  },
  endlessDance: {
    grantSkills: ["Common Lore (Orthos)+30", "Forbidden Lore (Daemons)+30", "Forbidden Lore (Warp)+30", "Navigation (Stellar)+20"]
  }
};

const ORIGIN_INF_BONUSES = {
  dist_vysokiy_kommorag: 6
};

const ORIGIN_WOUNDS_MODS = {
  idrahae: 4,
  cov_dvenadcati: -3
};

const ORIGIN_PR_BONUSES = {
  furtaRith: 1,
  eysikTann: 1
};

// ════════════════════════════════════════════════════════════════════════
//  Универсальный парсер модификаторов характеристик (parseCharModifierSpec)
// ════════════════════════════════════════════════════════════════════════

function mapStatToken(raw) {
  let t = String(raw || "").trim();
  // Защита от случайных кириллических омоглифов в однобуквенных аббревиатурах
  const homoglyphs = { "А": "A", "а": "a", "Р": "P", "р": "p", "Т": "T", "т": "t", "С": "C", "с": "c", "І": "I", "і": "i" };
  if (t.length === 1 && homoglyphs[t]) t = homoglyphs[t];
  return STAT_TOKEN_MAP[t.toLowerCase()] || null;
}

function fmtSigned(n) {
  return n >= 0 ? `+${n}` : `–${Math.abs(n)}`;
}

function fmtPoolLabel(delta, count, pool, isDistinct = false) {
  const s = fmtSigned(delta);
  if (pool.length === AELDARI_MAIN_STATS.length) {
    if (count === 1) return isDistinct ? `${s} к другой характеристике` : `${s} к любой характеристике`;
    if (count === 2) return `${s} к двум характеристикам`;
    if (count === 3) return `${s} к трём характеристикам`;
    return `${s} к ${count} характеристикам`;
  }
  const abbrs = pool.map(k => STAT_ABBR[k] || k.toUpperCase()).join(" / ");
  return count > 1 ? `${s} к ${count} из (${abbrs})` : `${s} к ${abbrs}`;
}

function parseRussianCountWord(str) {
  const s = str.toLowerCase().replace(/ё/g, "е");
  if (/(?:^|[\s(])(?:четырем|четыре|4)(?=$|[\s.,)])/.test(s)) return 4;
  if (/(?:^|[\s(])(?:трем|три|3)(?=$|[\s.,)])/.test(s)) return 3;
  if (/(?:^|[\s(])(?:двум|две|два|2)(?=$|[\s.,)])/.test(s)) return 2;
  return 1;
}

function addMod(target, key, delta) {
  if (!key || !delta) return;
  target[key] = (target[key] || 0) + delta;
  if (target[key] === 0) delete target[key];
}

/**
 * Разбирает строку модификаторов характеристик из книг DoomBC Аэльдари / архетипов / субрас.
 * Возвращает:
 *   { fixed: Record<string, number>, choices: Array<ChoiceSpec>, corExprs: string[], brotherMode: boolean, brothers?: Array }
 */
export function parseCharModifierSpec(text, prefix = "orig") {
  const result = { fixed: {}, choices: [], corExprs: [], brotherMode: false };
  if (!text || typeof text !== "string") return result;

  let clean = text
    .replace(/\r?\n/g, " ")
    .replace(/[–—−]/g, "-")
    .replace(/\s+/g, " ")
    .replace(/,{2,}/g, ",")
    .replace(/\(\s*по\s+книге[^)]*\)/gi, "")
    .replace(/\(\s*(?:на\s+выбор|по\s+выбору|на\s+усмотрение)\s*\)/gi, "")
    .replace(/\(\s*S\s+\d+\s*,\s*T\s+\d+[^)]*\)/gi, "")
    .replace(/(?:^|\s)База(?=$|\s)/gi, " ")
    .replace(/([+-])\s+(\d)/g, "$1$2")
    .trim();

  if (!clean) return result;

  // Спец-режим Братства Солнечной Вспышки (3 ветви-пресета через «или +...»)
  const branchParts = clean.split(/(?:\s*;\s*|\s+)или\s+(?=[+-]\d)/i).map(s => s.trim()).filter(Boolean);
  if (branchParts.length >= 2 && branchParts.every(p => p.includes(","))) {
    result.brotherMode = true;
    const isSolarFlare = branchParts.length === 3 && /WS/i.test(branchParts[0]) && /BS/i.test(branchParts[1]) && /I/i.test(branchParts[2]);
    const brothers = branchParts.map((part, idx) => {
      const def = isSolarFlare ? SOLAR_FLARE_BROTHERS[idx] : null;
      const id = def?.id || `branch_${idx}`;
      const label = def?.label || `Вариант ${idx + 1} (${part})`;
      return {
        id,
        name: def?.name || `Вариант ${idx + 1}`,
        label,
        chars: part,
        short: def?.short || "",
        parsed: parseCharModifierSpec(part, `${prefix}_${id}`)
      };
    });
    result.brothers = brothers;
    result.choices.push({
      id: `${prefix}_brother`,
      kind: "preset",
      label: isSolarFlare ? "Брат-командир (Братство Солнечной Вспышки)" : "Вариант характеристик",
      delta: 0,
      count: 1,
      pool: [],
      options: brothers.map(b => ({ id: b.id, label: b.label, short: b.short }))
    });
    return result;
  }

  // Разделяем на клаузы только перед следующим знаком ±число (сохраняя списки «WS, BS или I»)
  const rawClauses = [];
  // Сначала проверяем слитный общий пул «+5 и +2 к WS/BS/S/T/I»
  const sharedPoolRe = /^([+-]\d+)\s+и\s+([+-]\d+)\s+к\s+(.+)$/i;
  const roughParts = clean.split(/(?:[,;]\s*)(?=[+-]\d)/).map(s => s.trim()).filter(Boolean);
  for (const part of roughParts) {
    const sp = part.match(sharedPoolRe);
    if (sp) {
      rawClauses.push({ kind: "sharedPool", d1: Number(sp[1]), d2: Number(sp[2]), body: sp[3].trim() });
    } else {
      // Разделяем «+6 к одной Характеристике и +3 к другой» по « и (?=[+-]\d)»
      const subParts = part.split(/\s+и\s+(?=[+-]\d)/i).map(s => s.trim()).filter(Boolean);
      for (const s of subParts) rawClauses.push({ kind: "clause", text: s });
    }
  }

  let choiceIdx = 0;
  let lastAnyChoiceId = null;
  let lastAnyChoiceSign = 0;
  let lastChoiceId = null;

  const pushChoice = (delta, count, pool, isDistinct = false, explicitDistinctId = null) => {
    const id = `${prefix}_c${choiceIdx++}`;
    const distinctFrom = explicitDistinctId || (isDistinct ? lastChoiceId : null);
    const spec = {
      id,
      delta,
      count,
      pool: [...pool],
      label: fmtPoolLabel(delta, count, pool, Boolean(distinctFrom))
    };
    if (distinctFrom) spec.distinctFrom = distinctFrom;
    result.choices.push(spec);
    lastChoiceId = id;
    if (pool.length === AELDARI_MAIN_STATS.length) {
      lastAnyChoiceId = id;
      lastAnyChoiceSign = Math.sign(delta);
    }
    return id;
  };

  for (const item of rawClauses) {
    if (item.kind === "sharedPool") {
      const tokens = item.body.split(/\s*(?:или|[\/|,])\s*/i).map(mapStatToken).filter(Boolean);
      const pool = tokens.length ? [...new Set(tokens)] : AELDARI_MAIN_STATS;
      const firstId = pushChoice(item.d1, 1, pool, false);
      pushChoice(item.d2, 1, pool, true, firstId);
      continue;
    }

    const c = item.text.replace(/[.;]+$/, "").trim();
    if (!c) continue;

    // 1. Порча: +10 Cor, +2d10 Cor, +6d5 Cor, +70 Cor
    const corMatch = c.match(/^([+-])(\d+(?:d\d+)?)\s*Cor\b/i);
    if (corMatch) {
      const expr = corMatch[1] === "-" ? `-${corMatch[2]}` : corMatch[2];
      result.corExprs.push(expr);
      continue;
    }

    // 2. Ко всем характеристикам: +3 ко всем характеристикам
    const allMatch = c.match(/^([+-]\d+)\s+ко\s+всем\s+(?:характеристик|х-?к)/i);
    if (allMatch) {
      const d = Number(allMatch[1]);
      for (const st of AELDARI_MAIN_STATS) addMod(result.fixed, st, d);
      continue;
    }

    // 3. Извлекаем ведущий ±delta и тело клаузы
    const headMatch = c.match(/^([+-]\d+)\s*(.+)$/);
    if (!headMatch) continue;
    const delta = Number(headMatch[1]);
    const bodyRaw = headMatch[2].trim();
    const bodyNorm = bodyRaw.toLowerCase().replace(/ё/g, "е");

    // 4. Выбор из N любых характеристик (к трем / к двум / к одной / к характеристике / любая / другой)
    const isAnyStat =
      /^(?:к\s+)?(?:одной|двум|трем|четырем|\d+)(?=$|[\s.,)])/.test(bodyNorm) ||
      /^(?:к\s+)?(?:характеристик|х-?к|люб(?:ой|ая|ую|ым)|друг(?:ой|ая|ую|им))/.test(bodyNorm) ||
      /^\(\s*(?:люб(?:ой|ая|ую)|друг(?:ой|ая|ую))\s*\)$/.test(bodyNorm);

    if (isAnyStat) {
      const count = parseRussianCountWord(bodyNorm);
      const isExplicitOther = /друг(?:ой|ая|ую|им)/.test(bodyNorm);
      // Если на одном происхождении идёт «+X к N, –Y к M» — не позволяем класть + и – на один и тот же стат
      const isOppositePair = !isExplicitOther && lastAnyChoiceId && lastAnyChoiceSign !== 0 && Math.sign(delta) !== lastAnyChoiceSign;
      const distinctId = isExplicitOther ? lastChoiceId : (isOppositePair ? lastAnyChoiceId : null);
      pushChoice(delta, count, AELDARI_MAIN_STATS, Boolean(distinctId), distinctId);
      continue;
    }

    // 5. Явный список статов: фиксированные («+5 WS», «-5 к WS, BS») или выбор («+5 WS или BS», «-3 S/T», «-5 WS|BS|I», «-5 к WS, BS или I»)
    let statBody = bodyRaw
      .replace(/^к\s+/i, "")
      .replace(/\s+(?:на\s+выбор|по\s+выбору|на\s+усмотрение)$/i, "")
      .trim();
    if (statBody.startsWith("(") && statBody.endsWith(")")) {
      statBody = statBody.slice(1, -1).trim();
    }

    const isChoiceSep = /(?:^|\s)или(?:\s|$)|[\/|]/i.test(statBody);
    const statParts = statBody.split(/(?:\s+или\s+|\s*[\/|,]\s*)/i).map(s => s.trim()).filter(Boolean);
    const mapped = statParts.map(mapStatToken).filter(Boolean);

    if (mapped.length > 0) {
      const unique = [...new Set(mapped)];
      if (isChoiceSep && unique.length > 1) {
        pushChoice(delta, 1, unique, false);
      } else {
        for (const st of unique) addMod(result.fixed, st, delta);
      }
    }
  }

  return result;
}

/**
 * Применяет пользовательские выборы к массиву ChoiceSpec:
 * фильтрует по pool, убирает дубликаты внутри слота, соблюдает distinctFrom и лимит count.
 * Возвращает { mods: Record<string, number>, picks: Record<string, string[]> }.
 */
export function resolveChoicePicks(specs = [], picksMap = {}) {
  const mods = {};
  const picks = {};
  const chosenById = new Map();

  for (const spec of specs) {
    if (!spec || spec.kind === "preset") continue;
    const raw = picksMap?.[spec.id];
    const arr = Array.isArray(raw) ? raw : (raw ? [raw] : []);
    const allowed = new Set(spec.pool || []);
    const forbidden = spec.distinctFrom ? (chosenById.get(spec.distinctFrom) || new Set()) : new Set();

    const clean = [];
    for (const val of arr) {
      const st = mapStatToken(val) || val;
      if (!allowed.has(st) || forbidden.has(st) || clean.includes(st)) continue;
      clean.push(st);
      if (clean.length >= (spec.count || 1)) break;
    }

    picks[spec.id] = clean;
    chosenById.set(spec.id, new Set(clean));
    for (const st of clean) addMod(mods, st, spec.delta || 0);
  }

  return { mods, picks };
}

// ════════════════════════════════════════════════════════════════════════
//  Вспомогательные выжимки особенностей и единый расчёт происхождения
// ════════════════════════════════════════════════════════════════════════

function extractOriginTrait(obj, sourceLabel, extraNote = "") {
  if (!obj || !obj.special) return null;
  const full = String(obj.special).trim();
  const colonIdx = full.indexOf(":");
  const hasTitle = colonIdx > 1 && colonIdx <= 65;
  const title = hasTitle ? full.slice(0, colonIdx).trim() : (obj.label || sourceLabel);
  const body = hasTitle ? full.slice(colonIdx + 1).trim() : full;

  // Короткое резюме: предпочитаем предложения с механикой, ограничиваем длину
  const sentences = body.split(/(?<=[.!?])\s+/).filter(Boolean);
  const mech = sentences.filter(s =>
    /(?:Персонаж|получает|начинает|игнорирует|Очк|Hatred|Peer|Enemy|Fear|Unnatural|PR|Cor|Inf|R\d|трейт|талант|навык|[+–−-]\d)/i.test(s)
  );
  let summary = (mech.length ? mech.slice(0, 2).join(" ") : sentences[0] || body).trim();
  if (summary.length > 220) summary = `${summary.slice(0, 217).trim()}…`;
  if (extraNote) summary = `${extraNote} · ${summary}`;

  return {
    name: `${title} (${obj.label || sourceLabel})`,
    source: obj.label || sourceLabel,
    benefit: extraNote ? `${extraNote}\n${full}` : full,
    summary
  };
}

/**
 * Единый расчёт всех происхождений, модификаторов характеристик, выборов, Порчи, Судьбы,
 * Очков Снаряжения, Влияния и черт происхождения для Аэльдари (мастер создания и лист актора).
 */
export function computeAeldariOriginBundle(S = {}, { arch = null, sub = null } = {}) {
  const branch = S?.raceKey || S?.race || "";
  const pastKey = branch === "ynnari"
    ? (S?.ynnariPast || "")
    : branch === "harlequin"
      ? (S?.harlequinPast || "")
      : "";
  const effBranch = effectiveAeldariBranch(branch, pastKey);

  const worldId        = S?.world || S?.aelWorld || "";
  const bandId         = S?.band || S?.aelBand || "";
  const districtId     = S?.drukhariDistrict || "";
  const factionId      = S?.drukhariFaction || "";
  const masqueId       = S?.harlequinMasque || "";
  const roleMaskId     = S?.harlequinRoleMask || "";
  const exoditeWorldId = S?.exoditeWorld || (effBranch === "exodite" ? "standard" : "");

  const worldObj        = effBranch === "azuriane"  ? getWorld(worldId) : null;
  const bandObj         = isAeldariBranch(branch)   ? getBand(bandId) : null;
  const districtObj     = effBranch === "drukhari"  ? getDrukhariDistrict(districtId) : null;
  const factionObj      = effBranch === "drukhari"  ? getDrukhariFaction(factionId) : null;
  const masqueObj       = effBranch === "harlequin" ? getMasque(masqueId) : null;
  const roleMaskObj     = effBranch === "harlequin" ? getHarlequinRoleMask(roleMaskId) : null;
  const exoditeWorldObj = effBranch === "exodite"   ? (getExoditeWorld(exoditeWorldId) || getExoditeWorld("standard")) : null;

  const fixedMods = {};
  const choiceSpecs = [];
  const corExprs = [];
  const originTraits = [];
  const summaryLines = [];

  let fateMod = 0;
  let gpBonus = 0;
  let infBonus = 0;
  let woundsMod = 0;
  let prBonus = 0;
  let bonusXp = 0;
  let waiveTruebornXp = false;
  const scopedGpPools = [];
  const grantSkills = [];
  const grantTalents = [];
  const extraOriginGear = [];
  const removesTraits = [];
  let upgradeStartGearQuality = null;
  let upgradeStartWeaponsQuality = null;

  const originPicks = S?.aelOriginPicks || {};
  const ctxInfo = { subKey: S?.subKey || "", archKey: S?.archKey || "", raceKey: S?.raceKey || "" };

  const applyOriginBonuses = (obj) => {
    if (!obj) return;
    if (ORIGIN_FATE_MODS[obj.id])   fateMod += ORIGIN_FATE_MODS[obj.id];
    if (ORIGIN_GP_BONUSES[obj.id])  gpBonus += ORIGIN_GP_BONUSES[obj.id].gp;
    if (ORIGIN_SCOPED_GP_POOLS[obj.id]) scopedGpPools.push({ ...ORIGIN_SCOPED_GP_POOLS[obj.id] });
    if (ORIGIN_INF_BONUSES[obj.id]) infBonus += ORIGIN_INF_BONUSES[obj.id];
    if (ORIGIN_WOUNDS_MODS[obj.id]) woundsMod += ORIGIN_WOUNDS_MODS[obj.id];
    if (ORIGIN_PR_BONUSES[obj.id])  prBonus += ORIGIN_PR_BONUSES[obj.id];
    const mech = ORIGIN_MECHANICS[obj.id];
    if (mech) {
      if (mech.grantSkills?.length) grantSkills.push(...mech.grantSkills);
      if (mech.grantTalents?.length) grantTalents.push(...mech.grantTalents);
      if (mech.extraOriginGear?.length) extraOriginGear.push(...mech.extraOriginGear);
      if (mech.removesTraits?.length) removesTraits.push(...mech.removesTraits);
      if (typeof mech.bonusXpIf === "function") bonusXp += Number(mech.bonusXpIf(ctxInfo)) || 0;
      if (typeof mech.waiveTruebornIf === "function" && mech.waiveTruebornIf(ctxInfo)) waiveTruebornXp = true;
      if (mech.upgradeStartGearQuality) upgradeStartGearQuality = mech.upgradeStartGearQuality;
      if (mech.upgradeStartWeaponsQuality) upgradeStartWeaponsQuality = mech.upgradeStartWeaponsQuality;
      if (mech.roleMaskCharMods && roleMaskObj?.id && mech.roleMaskCharMods[roleMaskObj.id]) {
        for (const [k, v] of Object.entries(mech.roleMaskCharMods[roleMaskObj.id])) {
          addMod(fixedMods, k, v);
          summaryLines.push(`${obj.label} + ${roleMaskObj.name}: ${fmtSigned(v)} ${STAT_ABBR[k] || k.toUpperCase()}`);
        }
      }
    }
  };

  const applyParsedOrigin = (obj, prefix, sourceKind, skipStats = false) => {
    if (!obj) return;
    applyOriginBonuses(obj);

    if (!skipStats && obj.chars) {
      const parsed = parseCharModifierSpec(obj.chars, prefix);
      for (const [k, v] of Object.entries(parsed.fixed)) {
        if (k === "inf") infBonus += v;
        else addMod(fixedMods, k, v);
      }
      corExprs.push(...parsed.corExprs);

      if (parsed.brotherMode && Array.isArray(parsed.brothers)) {
        const presetChoice = { ...parsed.choices[0], source: obj.label };
        choiceSpecs.push(presetChoice);
        const rawPick = originPicks[presetChoice.id] ?? S?.solarFlareBrother ?? "";
        const selectedId = Array.isArray(rawPick) ? (rawPick[0] || "") : String(rawPick || "");
        const brother = parsed.brothers.find(b => b.id === selectedId) || null;
        if (brother) {
          for (const [k, v] of Object.entries(brother.parsed.fixed)) addMod(fixedMods, k, v);
          for (const ch of brother.parsed.choices) {
            choiceSpecs.push({ ...ch, source: `${obj.label} (${brother.name})` });
          }
          corExprs.push(...brother.parsed.corExprs);
        }
        const tr = extractOriginTrait(obj, sourceKind, brother ? `Командир: ${brother.name} — ${brother.short}` : "");
        if (tr) originTraits.push(tr);
        summaryLines.push(`${sourceKind}: ${obj.label}${brother ? ` (${brother.name}: ${brother.chars})` : " (выберите брата)"}`);
        return;
      }

      for (const ch of parsed.choices) {
        choiceSpecs.push({ ...ch, source: obj.label });
      }
    }

    const tr = extractOriginTrait(obj, sourceKind);
    if (tr) originTraits.push(tr);
    summaryLines.push(
      skipStats
        ? `${sourceKind}: ${obj.label} (только особенность, без модификаторов характеристик)`
        : `${sourceKind}: ${obj.label}${obj.chars ? ` (${obj.chars})` : ""}`
    );
  };

  if (worldObj)    applyParsedOrigin(worldObj, "world", "Мир-Корабль", false);
  if (bandObj)     applyParsedOrigin(bandObj, "band", "Корсарская Банда", Boolean(S?.aelBandNoStats));
  if (districtObj) applyParsedOrigin(districtObj, "district", "Район Комморага", false);
  if (factionObj)  applyParsedOrigin(factionObj, "faction", "Фракция Друкхари", Boolean(S?.drukhariFactionNoStats));
  if (masqueObj)   applyParsedOrigin(masqueObj, "masque", "Маска Арлекинов", false);

  if (roleMaskObj) {
    originTraits.push({
      name: `${roleMaskObj.name} (${roleMaskObj.rune})`,
      source: "Мириада Масок",
      benefit: roleMaskObj.benefit,
      summary: roleMaskObj.short
    });
    summaryLines.push(`Маска роли: ${roleMaskObj.name} (${roleMaskObj.rune}) — ${roleMaskObj.short}`);
  }

  if (exoditeWorldObj) {
    for (const [k, v] of Object.entries(exoditeWorldObj.mods || {})) addMod(fixedMods, k, v);
    summaryLines.push(`Девичий Мир: ${exoditeWorldObj.label} (${exoditeWorldObj.chars})`);
  }

  // Резолвим пользовательские выборы по происхождениям
  const resolvedOrigin = resolveChoicePicks(choiceSpecs, originPicks);
  const resolvedMods = { ...fixedMods };
  for (const [k, v] of Object.entries(resolvedOrigin.mods)) addMod(resolvedMods, k, v);

  // Выборы характеристик архетипа (arch.charChoice)
  const archParsed = arch?.charChoice ? parseCharModifierSpec(arch.charChoice, "arch") : null;
  const archChoiceSpecs = (archParsed?.choices || []).map(ch => ({ ...ch, source: arch?.name || "Архетип" }));
  const resolvedArchPicks = resolveChoicePicks(archChoiceSpecs, S?.archCharPicks || {});
  const resolvedArchMods = { ...(archParsed?.fixed || {}) };
  for (const [k, v] of Object.entries(resolvedArchPicks.mods)) addMod(resolvedArchMods, k, v);

  // Выборы характеристик субрасы (sub.charChoice, напр. Эльданар «+2 к трём на выбор»)
  const subParsed = sub?.charChoice ? parseCharModifierSpec(sub.charChoice, "sub") : null;
  const subChoiceSpecs = (subParsed?.choices || []).map(ch => ({ ...ch, source: sub?.label || "Субраса" }));
  const resolvedSubPicks = resolveChoicePicks(subChoiceSpecs, S?.subCharPicks || {});
  const resolvedSubMods = { ...(subParsed?.fixed || {}) };
  for (const [k, v] of Object.entries(resolvedSubPicks.mods)) addMod(resolvedSubMods, k, v);

  // Итоговые сводные теги для досье и боковой панели
  if (fateMod)   summaryLines.push(`Очки Судьбы от происхождения: ${fmtSigned(fateMod)}`);
  if (gpBonus)   summaryLines.push(`Очки Снаряжения от происхождения: +${gpBonus}`);
  for (const sp of scopedGpPools) summaryLines.push(`Целевой бюджет ОС (${sp.scope}): +${sp.gp}`);
  if (infBonus)  summaryLines.push(`Влияние от происхождения: +${infBonus} Inf`);
  if (woundsMod) summaryLines.push(`Раны от происхождения: ${fmtSigned(woundsMod)}`);
  if (prBonus)   summaryLines.push(`Пси-рейтинг от происхождения: +${prBonus} PR`);
  if (bonusXp)   summaryLines.push(`Бонусный XP от происхождения: +${bonusXp} XP`);
  if (waiveTruebornXp) summaryLines.push(`Истиннорождённый Кабалит: бесплатно (Кабал Умирающего Солнца)`);
  if (corExprs.length) summaryLines.push(`Порча от происхождения: +${corExprs.join(" + ")} Cor`);

  return {
    branch,
    effBranch,
    worldObj,
    bandObj,
    districtObj,
    factionObj,
    masqueObj,
    roleMaskObj,
    exoditeWorldObj,
    fixedMods,
    choiceSpecs,
    resolvedMods,
    archChoiceSpecs,
    resolvedArchMods,
    subChoiceSpecs,
    resolvedSubMods,
    corExprs,
    fateMod,
    gpBonus,
    scopedGpPools,
    infBonus,
    woundsMod,
    prBonus,
    bonusXp,
    waiveTruebornXp,
    grantSkills,
    grantTalents,
    extraOriginGear,
    removesTraits,
    upgradeStartGearQuality,
    upgradeStartWeaponsQuality,
    originTraits,
    summaryLines
  };
}

/**
 * Проверяет каноничные ограничения сочетания Района Комморага, Фракции Друкхари, субрасы и архетипа.
 * Возвращает массив предупреждений (строк на русском).
 */
export function checkDrukhariOriginRestrictions({ districtId = "", factionId = "", subKey = "", archKey = "" } = {}) {
  const warnings = [];
  const district = districtId ? getDrukhariDistrict(districtId) : null;
  const faction  = factionId ? getDrukhariFaction(factionId) : null;

  if (district?.truebornOnly && subKey !== "truebornDrukhari") {
    warnings.push("Высокий Коммораг — только для Истиннорождённого Кабалита.");
  }
  if (district?.noTrueborn && subKey === "truebornDrukhari") {
    warnings.push("Нижний Коммораг — недоступен Истиннорождённому Кабалиту.");
  }
  if (faction?.districtReq && districtId !== faction.districtReq) {
    warnings.push("Кабал Чёрного Сердца — доступен только персонажам из Высокого Комморага.");
  }
  if (faction?.femaleOnly) {
    warnings.push("Кабал Кастраторов — только для персонажей женского пола.");
  }
  if (faction?.wrackOnly && subKey !== "wrack" && archKey !== "drAlchemist") {
    warnings.push("Ковены Гемункулов — для Развалин (Wrack) и учеников Гемункулов (Алхимик).");
  }
  if (archKey === "drOutcast" && faction) {
    warnings.push("Неприкаянный обычно не состоит в Кабале, Культе Ведьм или Ковене Гемункулов.");
  }

  return warnings;
}
