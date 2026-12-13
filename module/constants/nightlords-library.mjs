// module/constants/nightlords-library.mjs
// ════════════════════════════════════════════════════════════════════════
//  Liber Noctis → предметы компендиумов: таланты, черты, оружие, снаряжение,
//  модификации брони, узлы кораблей, Элитные Архетипы, архетипы, герои.
//  Чистый слой constants (без импортов из module/nightlords/*).
//  Модуль тяжёлый — импортируется лениво сидерами и каталогами.
// ════════════════════════════════════════════════════════════════════════
import { NL } from "./nightlords-data.mjs";
import { NL_CHARGEN } from "./nightlords-chargen.mjs";
import { NL_ELITES_RAW } from "./nightlords-elites.mjs";
import { parseShipProps } from "./ship-components.mjs";
import { applyCatalogOverlay } from "./catalog/apply-catalog.mjs";
import { compileTechPowerMechanics } from "./tech-effects-compiler.mjs";

const SRC = "Liber Noctis";
const ROOT = "Повелители Ночи";
const ICON = "systems/warhammer-dbc/assets/item-icons";
const FX0 = { charBonusStat: "", charBonusValue: 0, charBonuses: [], charValueBonuses: [], armourAll: 0, fearRating: 0, sizeMod: 0, initMod: 0, speedMod: 0 };
const num = (s) => Number(String(s ?? "").replace(/−/g, "-").replace(",", ".").replace(/[^\d.\-]/g, "")) || 0;

// ── Архетипы, Происхождения и Элитки (чистая сборка из constants) ──────────
const ORIGIN_EXTRAS = {
  "Терранец":            { skills: ["Scholastic Lore (Tactica Imperialis)"] },
  "Нострамец Улья":      { skills: ["Stealth", "Intimidate"] },
  "Шахтёрская Глубь":    { talents: ["Die Hard"], skills: ["Common Lore (Industrial Worlds — шахты Нострамо)"] },
  "Похищенный":          { skills: ["Survival+10"] },
  "Рождённый в Пустоте": { skills: ["Operate (Voidship)+10"] },
  "Пробуждённый":        { skills: ["Forbidden Lore (Horus Heresy and Long War)+10"] },
  "Сын Тсагуальсы":      {},
  "Ренегат Ордена":             { skills: ["Scholastic Lore (Tactica Imperialis)"] },
  "Беглец Чёрного Легиона":     { skills: ["Command"] },
  "Красный Корсар":             { skills: ["Operate (Voidship)"] },
  "Сломанный Пленник":          {},
  "Наёмник по Контракту":       { skills: ["Charm", "Deceive"] },
  "Последний из Павшей Банды":  { skills: ["Survival"] },
  "Падший":                     { skills: ["Forbidden Lore (Astartes)+10"] },
  "Призванный Видением":        {}
};

const buildOrigins = (list, prefix, cloaked) => (list || []).map((o, i) => ({
  key: `${prefix}${i + 1}`, cloaked, ...o, skills: [], talents: [], ...(ORIGIN_EXTRAS[o.name] || {})
}));

export const NL_ORIGINS = buildOrigins(NL_CHARGEN.origins, "nlo", false);
export const NL_CLOAKED_ORIGINS = buildOrigins(NL_CHARGEN.cloaked?.origins || [], "nlc", true);

export const NL_ARCHETYPES = Object.fromEntries(Object.entries(NL_CHARGEN.archetypes).map(([k, a]) => [k, {
  ...a,
  ...(a.race === "human" ? { skills: [a.skills, NL_CHARGEN.servant.skills].filter(Boolean).join(", "), extraTraits: NL_CHARGEN.servant.traits } : {}),
  trait: a.trait?.name ? { name: a.trait.name, benefit: a.trait.benefit } : null
}]));

export const NL_ELITES = NL_ELITES_RAW.map(e => ({
  name: e.name, god: e.god, race: e.race, group: e.group, req: e.req, become: e.become, lore: e.lore,
  note: e.note, charBonus: e.charBonus, freeTalents: e.freeTalents, freeTraits: e.freeTraits, gear: e.gear,
  traits: e.traits, talents: e.talents, source: e.source
}));

function cloakedTraitData() {
  const c = NL_CHARGEN.cloaked || {};
  return {
    name: "Приёмный Сын", type: "trait", img: "icons/svg/terror.svg",
    system: {
      description: "", notes: "", benefit: `${c.trait || ""}\n\nКровавое Крещение: ${c.baptism || ""}`, source: "Liber Noctis, гл. III",
      hasRating: false, rating: 0, hasRating2: false, rating2: 0, effects: { ...FX0 }
    },
    flags: { "warhammer-dbc": { nlCloaked: true } }
  };
}

// ── Таланты: Таланты Ужаса и Рока (гл. IV) ─────────────────────────────────
export const NL_TALENTS_LIBRARY = NL.talents.map(t => ({
  name: t.name, type: "talent", img: "icons/svg/terror.svg",
  folderParent: ROOT, folder: t.group,
  system: {
    description: "", notes: `${SRC}, гл. IV`, benefit: t.benefit, tier: t.tier,
    requirement: t.requirement, aptitudes: t.aptitudes, god: t.god, specialization: "",
    effects: { charBonusStat: "", charBonusValue: 0, initMod: 0, fearRating: 0 }
  }
}));

// ── Черты ────────────────────────────────────────────────────────────────
const trait = (name, benefit, folder, extra = {}) => ({
  name, type: "trait", img: extra.img || "icons/svg/upgrade.svg", folderParent: ROOT, folder,
  system: {
    description: "", notes: extra.notes || "", benefit, source: extra.source || SRC,
    hasRating: false, rating: 0, hasRating2: false, rating2: 0, effects: { ...FX0, ...(extra.effects || {}) }
  }
});

/** Черта Происхождения (гл. III): прибавки к значениям характеристик — эффектами. */
export function originTrait(o) {
  const vb = Object.entries(o.charValue || {}).map(([stat, value]) => ({ stat, value }));
  return o.cloaked
    ? trait(`Путь во тьму: ${o.name}`, o.text, "Приёмные Сыны", { effects: { charValueBonuses: vb }, source: `${SRC}, гл. III` })
    : trait(`Происхождение: ${o.name}`, o.text, "Происхождения", { effects: { charValueBonuses: vb }, source: `${SRC}, гл. III` });
}

// ── Некрокузнец: Стадии (Liber Noctis, гл. VI) ──────────────────────────────
const NECRO = "Некрокузнец";
const necroSrc = { source: `${SRC}, Элитный Архетип «Некрокузнец»` };
const unnat = (stat, n) => ({ charBonuses: [{ stat, value: n }] });
const machine = (n) => trait(
  `Machine (${n}) / Машина (${n})`,
  `Machine (${n}): +${n} AP во всех зонах (не складывается с Natural Armour); остальное — по трейту Machine корбука. Значение растёт со Стадиями Некрокузнеца.`,
  NECRO,
  { ...necroSrc, effects: { armourAll: n } }
);
const stageTrait = (n, extra = {}) => {
  const st = NL.necroStages.find(x => x.stage === n);
  return trait(`Стадия ${n}: ${st.name}`, st.text, NECRO, { ...necroSrc, ...extra });
};

export const NL_NECRO_GRANTS = {
  1: [
    stageTrait(1), machine(1),
    trait("Regeneration (1) / Регенерация (1)", "Regeneration (1) по трейту корбука — действует поверх Machine.", NECRO, necroSrc),
    trait("Deadly Natural Weapons (3) / Смертоносное Естественное Оружие (3)", "Deadly Natural Weapons (3) (Кулаки или Когти, корбук стр. 108: 1d10+3, Pen 3, Reinforced).", NECRO, necroSrc)
  ],
  2: [stageTrait(2, { effects: unnat("int", 1) }), machine(2)],
  3: [
    stageTrait(3, { effects: unnat("t", 1) }), machine(3),
    trait("From Beyond / Из-за Грани", "From Beyond по трейту корбука.", NECRO, necroSrc),
    trait("Regeneration (2) / Регенерация (2)", "Regeneration (2) по трейту корбука — действует поверх Machine.", NECRO, necroSrc),
    trait("Deadly Natural Weapons (4) / Смертоносное Естественное Оружие (4)", "Deadly Natural Weapons (4) по трейту корбука.", NECRO, necroSrc)
  ],
  4: [stageTrait(4, { effects: unnat("ag", 1) }), machine(4)],
  5: [
    stageTrait(5, { effects: unnat("s", 1) }), machine(6),
    trait("Regeneration (3) / Регенерация (3)", "Regeneration (3) по трейту корбука — действует поверх Machine.", NECRO, necroSrc),
    trait("Deadly Natural Weapons (5) / Смертоносное Естественное Оружие (5)", "Deadly Natural Weapons (5) по трейту корбука.", NECRO, necroSrc),
    trait("Undying / Неумирающий", "Undying по трейту корбука.", NECRO, necroSrc)
  ]
};

/** Плоский список черт Стадий — для компендиума черт. */
export const NL_NECRO_TRAITS = Object.values(NL_NECRO_GRANTS).flat().filter((t, i, arr) => arr.findIndex(x => x.name === t.name) === i);
/** Фрейм Расхитителя Гробниц (новая редакция: без отдельного +2 AP, броня идёт от Machine Стадий). */
export const NL_NECRO_FRAME = { ...trait("Фрейм Расхитителя Гробниц", NL.necroFrame, NECRO), folderParent: "Элитные архетипы" };

/** Устаревшие записи прежних версий — сидер убирает их из компендиумов. */
export const NL_NECRO_OBSOLETE = {
  traits: [
    "Фрейм Хранителя Гробниц", "Идеал Паттерна", "Идеал Энергии", "Идеал Сети",
    "Идеал Энграммы", "Идеал Династии", "Пять Идеалов", "Протоколы Вмешательства",
    "Симбиоз с Некродермисом", "Запечатанное Ядро",
    "Machine (5) / Машина (5)", "Machine (10) / Машина (10)",
    "Regeneration / Регенерация", "Deadly Natural Weapons / Смертоносное Естественное Оружие"
  ],
  talents: [
    "Command Hijack / Перехват Команд",
    "Standing Protocol / Постоянный Протокол",
    "Tomb Salvage / Гробничная Разборка",
    "Diagnostic Incision / Диагностический Разрез",
    "Dormant Reactor / Спящий Реактор",
    "Override Command / Протокол Подчинения",
    "Choir of the Tomb / Хор Гробницы",
    "Living Lattice / Живая Решётка",
    "Forge of the Dead Kings / Кузница Мёртвых Королей",
    "Overclock Core / Форсаж Ядра",
    "Stolen Rites of the Cryptek / Похищенные Таинства Криптека",
    "Dynastic Ghost / Призрак Династии",
    "Tomb Relay / Гробничный Ретранслятор"
  ]
};

/** Повелитель Когтя: устаревшие переименованные/убранные записи (строго по папкам элиток). */
export const NL_CLAWLORD_OBSOLETE = {
  folder: "Повелитель Когтя",
  traits: ["Коготь", "Власть до первой слабости (изъян)", "Трон на Лезвии (изъян)"],
  talents: ["No Fallen Left / Никого не оставить", "Night Tactics / Ночная Тактика", "Blooded Pack / Стая Крови", "Sentence the Rival / Приговор Сопернику", "Vox of the Hunt / Вокс Охоты", "Jaw of the Claw / Хватка Когтя"]
};

export const NL_ELITES_OBSOLETE = [
  NL_CLAWLORD_OBSOLETE,
  { folder: "Атраментар", traits: ["Клятва Тени", "Ужас в Латах", "Список Обидчиков"], talents: ["Shadow Step / Шаг Тени"] },
  { folder: "Крылатый Ужас", traits: ["Визг Крылатого", "Охота Сверху"], talents: ["Bleeding Eyes / Кровоточащие Глаза"] },
  { folder: "Свежеватель", traits: ["Сборщик Геносемени", "Анатомия Боли", "Нож Апотекария", "Атлас Плоти"], talents: ["Skin Cloak / Плащ из Кожи", "Keep Them Breathing / Не дать умереть"] },
  { folder: "Колдун Нострамо", traits: ["Чужой среди Братьев"], talents: ["Shadow Walk / Теневой Шаг", "Eye of the Storm / Око Бури"] },
  { folder: "Контекар", traits: ["Выжженная Земля", "Летопись Пепла", "Кровь выше Крови"], talents: ["Scorched Earth / Выжженная Земля"] },
  { folder: "Отряд Ужаса", traits: ["Отсроченная Казнь", "Кровавая Ладонь", "Испытательный Срок"], talents: ["Red Harvest / Кровавая Жатва"] }
];

// ── Таинства Криптеков → Техночудеса (⚙ = Данные, ⚡ = Энергия) ─────────────
const ACT = { "Полное": "full", "Полудействие": "half", "Реакция": "reaction" };
export const NL_CRYPTEK_RITES = (NL.necroRites || []).map(r => {
  const enSustain = Number((r.sustain.match(/(\d+)\s*⚡/) || [])[1]) || 0;
  const isSust = enSustain > 0 || (Boolean(r.sustain) && !/^нет$/i.test(r.sustain.trim()));
  const cog = r.cognition + 1;
  const hdr = `[Железо: — · Цена: ${cog}К${r.energy ? `+${r.energy}Э` : ""} · Процесс: ${r.sustain} · Тип: ${r.types}]`;
  const arrow = /Antimaterial Arrow/.test(r.name);
  return compileTechPowerMechanics({
    name: r.name, type: "techPower", img: "icons/svg/sun.svg", folder: ["ТАИНСТВА КРИПТЕКОВ (Некрокузнец)"],
    system: {
      book: "noctis", source: `${SRC}, гл. VI`,
      description: "", notes: `${SRC}, гл. VI · Общие Таинства Криптеков (Стадия 4, 1000 xp)`, discipline: "", subtype: "Таинства Криптеков", cost: 1000,
      miracleType: "standard", extraTypes: [], iron: "",
      rating: 1, cognitionCost: cog, energyCost: r.energy,
      sustainable: isSust, sustainCost: 0, sustainHalf: false, sustainEnergyCost: enSustain, sustainAction: "free",
      requiresTest: true, testSkill: "techUse", testMod: r.testMod, action: ACT[r.action] || "half", sustained: false, compiled: false,
      range: r.range, damage: arrow ? "2d10+I.b" : "", damageType: "energy", penetration: 0,
      effect: `${hdr} ${r.text} Цена уже включает +1⚙ Похищенных Таинств; Провал теста активации — 1 Безумие. ⚙ здесь — Данные Криптека (1 к 1).`,
      effects: { charBonusStat: "", charBonusValue: 0, charBonuses: [] }
    }
  });
});

export const NL_TRAITS_LIBRARY = [
  ...NL_ORIGINS.map(originTrait),
  ...NL_CLOAKED_ORIGINS.map(originTrait),
  (() => { const t = cloakedTraitData(); return { ...trait(t.name, t.system.benefit, "Приёмные Сыны"), img: t.img }; })(),
  ...NL.servant.traits.map(t => trait(t.name, t.benefit, "Слуги Легиона")),
  ...NL.heritage.map(([n, b]) => trait(`Наследие Легиона: ${n}`, b, "Наследие Легиона")),
  NL_NECRO_FRAME,
  ...NL_NECRO_TRAITS
];

// ── Оружие (гл. VII) ─────────────────────────────────────────────────────
const WTYPE = { Chain: "chain", Power: "power", Primary: "lowtech", Shock: "shock", Bolt: "bolt", Las: "laser" };
const DTYPE = { R: "rending", E: "energy", I: "impact", X: "blast" };
const PROP_KEY = {
  "Tearing": "tearing", "Felling": "felling", "Power Field": "powerField", "Precise": "precise", "Imprecise": "imprecise",
  "Crippling": "crippling", "Flexible": "flexible", "Snare": "snare", "Concussive": "concussive", "Proven": "proven",
  "Razor Sharp": "razorSharp", "[Legion]": "legion", "Legion": "legion", "Accurate": "accurate", "Reliable": "reliable",
  "Extreme": "extreme", "Warp Weapon": "warpWeapon", "Primitive": "primitive", "Storm": "storm"
};

export function parseWeaponProps(str) {
  const out = [];
  for (const tok of String(str || "").split(",").map(s => s.trim()).filter(Boolean)) {
    const m = tok.match(/^(.*?)\s*\((\d+)\)$/);
    const name = (m ? m[1] : tok).trim(), key = PROP_KEY[name];
    if (key) out.push(m ? { key, rating: Number(m[2]) } : { key });
  }
  return out;
}

const dmg = (s) => { const m = String(s).match(/^(\S+)\s+([A-Z])/); return { damage: m ? m[1] : s, damageType: DTYPE[m?.[2]] || "impact" }; };
const nice = (n) => n.replace(/^L\.\s*/, "").replace(/\s*\(пара\)/, "").replace(/\s*\[Легион\]/, "").trim();
const weaponName = (w) => /\[Легион\]|^L\./.test(w.name) && w.group === "Bolt" ? `${nice(w.name)} (Астартес)` : nice(w.name);

function meleeWeapon(w, over = {}) {
  const d = dmg(w.dmg), reach = String(w.rng).split(/[–-]/).map(Number);
  const props = [...parseWeaponProps(w.props), ...(over.props || [])];
  const merged = new Map(props.map(p => [p.key, p]));
  return {
    name: over.name || weaponName(w), type: "weapon", img: `${ICON}/${over.icon || (w.type === "Глефа" ? "weapon-spear" : w.type === "Кнут" ? "weapon-whip" : w.type === "Топор" ? "weapon-axe" : "weapon-melee")}.svg`,
    folder: ["Повелители Ночи", over.relic ? "Реликвии" : "Оружие"],
    system: {
      weaponClass: "melee", weaponType: WTYPE[w.group] || "lowtech", range: reach[reach.length - 1] || 0, balance: num(w.bl),
      grips: String(w.grip).replace(/\[([^\]]+)\]/, "($1)"), profileLabel: w.type,
      rof_single: 0, rof_semi: 0, rof_full: 0, magazineCur: 0, magazineMax: 0, reload: "–",
      ...d, penetration: num(w.pen), quality: over.quality || "common", availability: over.r ?? num(w.r), weight: num(w.wt),
      special: `${w.type}; Хват ${w.grip}; Досягаемость ${w.rng}.${over.special ? " " + over.special : ""}`,
      description: over.desc || w.desc, weaponProps: [...merged.values()],
      ...(over.relic ? { legacyWeapon: true } : {})
    }
  };
}

function rangedWeapon(w) {
  const d = dmg(w.dmg), rof = String(w.rof).split("/").map(x => x === "S" ? 1 : num(x));
  return {
    name: weaponName(w), type: "weapon", img: `${ICON}/${w.cls === "пистолет" ? "weapon-pistol" : "weapon-basic"}.svg`,
    folder: ["Повелители Ночи", "Оружие"],
    system: {
      weaponClass: w.cls === "пистолет" ? "pistol" : "basic", weaponType: WTYPE[w.group] || "bolt", range: num(w.rng), balance: 0,
      rof_single: rof[0] || 0, rof_semi: rof[1] || 0, rof_full: rof[2] || 0, magazineCur: num(w.clip), magazineMax: num(w.clip), reload: String(num(w.rld) || 1),
      ...d, penetration: num(w.pen), quality: "common", availability: num(w.r), weight: num(w.wt),
      special: "", description: w.desc, weaponProps: parseWeaponProps(w.props)
    }
  };
}

const byKey = (k) => NL.arsenal.melee.find(w => w.key === k);
const relic = (n) => NL.arsenal.relics.find(r => r.name === n);
const LIGHTNING_CLAWS_BASE = {
  name: "L. Молниевые Когти (пара)", group: "Power", grip: "Л+П", type: "Когти.Р",
  rng: "1–2", dmg: "1d10+5 E", pen: "7", props: "Power Field, [Legion]", bl: "0", wt: "0.3кг", r: "9"
};
export const NL_WEAPONS_OBSOLETE = ["Коготь Последней Ночи"];
const _NL_WEAPONS = [
  ...NL.arsenal.melee.map(w => meleeWeapon(w)),
  ...NL.arsenal.ranged.map(rangedWeapon),
  meleeWeapon(LIGHTNING_CLAWS_BASE, {
    name: "«Милосердие» и «Прощение»", relic: true, quality: "best",
    r: relic("«Милосердие» и «Прощение»").r,
    props: [{ key: "proven", rating: 4 }, { key: "razorSharp" }],
    desc: relic("«Милосердие» и «Прощение»").text
  }),
  meleeWeapon(byKey("Нострамская Пилоглефа"), {
    name: "Эхо «Шёпота Ночи»", relic: true, r: relic("Эхо «Шёпота Ночи»").r,
    props: [{ key: "proven", rating: 3 }, { key: "felling", rating: 2 }], desc: relic("Эхо «Шёпота Ночи»").text
  })
];
export const NL_WEAPONS = applyCatalogOverlay(_NL_WEAPONS, { pack: "weapons", extra: [] });

// ── Броня, снаряжение, реликвии ──────────────────────────────────────────
const ARMOR_MODS = {
  "Силовая Броня Нострамо": {
    group: "general",
    effects: { skillBonuses: [{ skill: "stealth", value: 10, cond: "В тусклом свете и темноте" }] }
  },
  "Шлем Ужаса": {
    group: "helmet",
    effects: { skillBonuses: [{ skill: "intimidate", value: 10, cond: "" }] }
  },
  "Рогатый Шлем Атраментара": { group: "helmet", effects: { apHead: 1 } },
  "Шлем Тсагуальсы": {
    group: "helmet",
    effects: { skillBonuses: [{ skill: "intimidate", value: 10, cond: "" }] },
    relic: true
  }
};

const armorMod = (name, text, r, wt, o) => {
  const e = o.effects || {};
  return {
    name, type: "armorMod", img: "icons/svg/upgrade.svg", folderParent: ROOT, folder: o.relic ? "Реликвии" : "Броня и шлемы",
    system: {
      description: text, notes: SRC, category: "armor", modGroup: o.group, requirement: "", installedOn: "", weight: wt, availability: r,
      quality: "common", activatable: false, active: false,
      effects: {
        apAll: 0, apHead: 0, apBody: 0, apArms: 0, apLegs: 0,
        apVsEnergy: 0, apVsImpact: 0, apVsRending: 0, apVsBlast: 0,
        apVsEl: 0, apVsLs: 0, apVsFl: 0, apVsCr: 0, apVsFr: 0, apVsWarp: 0,
        apVsWarpWeapon: false, visorAP: 0,
        maxAgilityMod: 0, maxAgilityCap: 0, apMult: 1, superAP: 0,
        weightPct: 0, carrySBonus: 0, flyer: 0, critLegMod: 0, haywireReduce: 0,
        immuneMelta: false, immuneDeflagrate: false, immuneBlinding: false,
        noRun: false, noMove: false, noDodge: false,
        stripUnnaturalAg: false, removeConductive: false,
        addProps: [], propRatings: {},
        forceField: { rating: 0, rearRating: 0, kind: "", zones: "" },
        skillBonuses: [], special: "",
        charBonusStat: "", charBonusValue: 0, charBonuses: [], charValueBonuses: [],
        armourAll: 0, naturalArmour: 0, fearRating: 0, sizeMod: 0, initMod: 0, speedMod: 0, woundsBonus: 0,
        ...e,
        propRatings: { ...(e.propRatings || {}) },
        forceField: { rating: 0, rearRating: 0, kind: "", zones: "", ...(e.forceField || {}) }
      }
    }
  };
};

const gearItem = (name, text, r, wt, folder, extra = {}) => ({
  name, type: "gear", img: extra.img || "icons/svg/item-bag.svg", folderParent: ROOT, folder,
  system: {
    gearCategory: extra.cat || "misc", availability: r, weight: wt, quantity: 1, quality: "common", description: text, effect: text,
    reminder: extra.reminder || "", worn: extra.worn || "", isRig: false, itemSize: "", linkedWeapon: "", qualityEffects: { poor: "", good: "", best: "" }, bonuses: []
  }
});

const _NL_ARMOR_MODS = [
  ...NL.arsenal.armour.filter(a => ARMOR_MODS[a.name]).map(a => armorMod(a.name, `${a.kind}. ${a.effect}`, num(a.r), num(a.wt), ARMOR_MODS[a.name])),
  armorMod("Шлем Тсагуальсы", relic("Шлем Тсагуальсы").text, relic("Шлем Тсагуальсы").r, 2, ARMOR_MODS["Шлем Тсагуальсы"])
];
export const NL_ARMOR_MODS = applyCatalogOverlay(_NL_ARMOR_MODS, { pack: "armor-mods", extra: [] });

const _NL_GEAR = [
  ...NL.arsenal.armour.filter(a => !ARMOR_MODS[a.name]).map(a => gearItem(a.name, `${a.kind}. ${a.effect}`, num(a.r), num(a.wt), "Броня и шлемы", { worn: a.kind })),
  ...NL.arsenal.gear.map(g => gearItem(g.name, g.effect, num(g.r), 1, "Снаряжение", {
    cat: /Ранец/.test(g.name) ? "mobility" : "misc",
    reminder: /Визгун/.test(g.name) ? "Использование — кнопкой на вкладке НОЧЬ (считает заряды за сцену)."
      : /Глушитель/.test(g.name) ? "Граната: бросок с вкладки НОЧЬ гасит источники света в 10 м на 1d5 Раундов (расходует 1 шт.)." : ""
  })),
  ...["Знамя Нострамо", "Обломок Короны Нокс"].map(n => gearItem(n, relic(n).text, relic(n).r, n === "Знамя Нострамо" ? 6 : 0.5, "Реликвии", { cat: "mystic" }))
];
export const NL_GEAR = applyCatalogOverlay(_NL_GEAR, { pack: "gear", extra: [] });

// ── Корабли (гл. VIII) ───────────────────────────────────────────────────
const shipProps = (s) => parseShipProps(String(s || "").replace(/−/g, "-").replace(/\(\+(\d)/g, "($1"));
const HULLS = { "Все": "Все" };
const NL_COMP_EXTRA_PROPS = {
  "Вокс-Хор Мучеников": "Low Spirit (2)",
  "Келья Провидца": "Control Features (+10/Navigation (Warp))"
};
const NL_HISTORY_EXTRA_PROPS = {
  "Помнит отца": "High Spirit (5)",
  "Безмолвный": "Void Shadow (10/0), Control Features (−10/Срочный ремонт)"
};
const _NL_SHIP_COMPONENTS = [
  ...NL.fleet.components.map(c => {
    const baseAspects = c.aspects.replace(/,?\s*Особое/, "").trim();
    const extraAspects = NL_COMP_EXTRA_PROPS[c.name] || "";
    const mergedAspects = [baseAspects, extraAspects].filter(Boolean).join(", ");
    const { shipProps: sp, notes } = shipProps(mergedAspects);
    return {
      name: c.name, type: "component", img: "icons/svg/item-bag.svg", folder: ["Повелители Ночи", "Узлы Легиона"],
      system: {
        kind: "supplemental", power: c.power, space: c.space, sp: c.sp, rarity: c.r, quality: "common", hulls: HULLS[c.hulls] || c.hulls,
        aspects: c.aspects, description: c.text, notes: [SRC, ...notes].join(". "), essential: false, external: /External/.test(c.aspects),
        damaged: false, lcBonus: 0, pcBonus: 0, modChar: "", modValue: 0, shipProps: sp
      }
    };
  }),
  ...[["Предыстория", NL.fleet.backgrounds], ["Странность духа машины", NL.fleet.quirks]].flatMap(([kind, rows]) => rows.map(r => {
    const matched = (r.text.match(/(?:[A-Z][a-z]+ ){0,2}[A-Z][a-z]+ \((?:[^()]*|\([^()]*\))*\)/g) || []);
    const extra = NL_HISTORY_EXTRA_PROPS[r.name] || "";
    const props = [...matched, ...(extra ? [extra] : [])].join(", ");
    const { shipProps: sp, notes } = shipProps(props);
    return {
      name: `${kind}: ${r.name}`, type: "component", img: "icons/svg/book.svg", folder: ["Повелители Ночи", kind === "Предыстория" ? "Предыстории кораблей" : "Странности духа машины"],
      system: {
        kind: "history", power: 0, space: 0, sp: 0, rarity: 0, quality: "common", hulls: "Все", aspects: props,
        description: r.text, notes: `${SRC}, гл. VIII · d10: ${r.roll}${notes.length ? ". " + notes.join("; ") : ""}`,
        essential: false, external: false, damaged: false, lcBonus: 0, pcBonus: 0, modChar: "", modValue: 0, shipProps: sp
      }
    };
  }))
];
export const NL_SHIP_COMPONENTS = applyCatalogOverlay(_NL_SHIP_COMPONENTS, { pack: "ship-components", extra: [] });

// ── Герои (гл. XI) → Бестиарий ───────────────────────────────────────────
const RANK = (v) => v >= 30 ? "expert" : v >= 20 ? "veteran" : v >= 10 ? "trained" : "knows";
const SKILL_KEY = {
  Awareness: "awareness", Acrobatics: "acrobatics", Athletics: "athletics", Intimidate: "intimidate", Interrogate: "interrogate",
  Stealth: "stealth", Command: "command", Scrutiny: "scrutiny", Parry: "parry", Dodge: "dodge", Deceive: "deceive", Charm: "charm",
  Medicae: "medicae", Psyniscience: "psyniscience", Survival: "survival", Security: "security", "Tech-Use": "techUse", Logic: "logic"
};
const GROUP_SKILL_KEY = {
  "Common Lore":     { key: "commonLore",     char: "int" },
  "Scholastic Lore": { key: "scholasticLore", char: "int" },
  "Forbidden Lore":  { key: "forbiddenLore",  char: "int" },
  "Linguistics":     { key: "linguistics",    char: "int" },
  "Navigation":      { key: "navigation",     char: "int" },
  "Operate":         { key: "operate",        char: "ag"  },
  "Trade":           { key: "trade",          char: "int" }
};
const RATED_TRAIT_RU = {
  "Daemonic": "Демонический",
  "Flyer": "Летун",
  "Deadly Natural Weapons": "Смертоносное Естественное Оружие",
  "Regeneration": "Регенерация",
  "Natural Armour": "Естественная Броня"
};
const UN = { S: "s", T: "t", A: "ag", P: "per", WS: "ws", BS: "bs", I: "int", W: "wp", F: "fel" };
const UN_RU = {
  s: "Сверхъестественная Сила", t: "Сверхъестественная Стойкость", ag: "Сверхъестественная Ловкость",
  per: "Сверхъестественное Восприятие", ws: "Сверхъестественный Ближний Бой", bs: "Сверхъестественная Стрельба",
  int: "Сверхъестественный Интеллект", wp: "Сверхъестественная Сила Воли", fel: "Сверхъестественное Товарищество"
};

function heroTraits(line) {
  const out = [];
  for (const raw of String(line || "").split(/,\s*(?![^(]*\))/)) {
    const tok = raw.trim(); if (!tok) continue;
    let m;
    if ((m = tok.match(/^Unnatural (WS|BS|S|T|A|I|P|W|F) \(\+?(\d+)\)/))) {
      const k = UN[m[1]];
      out.push({
        inline: {
          name: `Unnatural ${m[1]} (${m[2]}) / ${UN_RU[k]} (${m[2]})`, type: "trait", img: "icons/svg/item-bag.svg",
          system: { benefit: `+${m[2]} к Бонусу характеристики.`, source: SRC, hasRating: true, rating: Number(m[2]), effects: { ...FX0, charBonusStat: k, charBonusValue: Number(m[2]) } }
        }
      });
    } else if ((m = tok.match(/^Fear \(\+?(\d+)\)/))) {
      out.push({ inline: { name: `Fear (${m[1]}) / Страх (${m[1]})`, type: "trait", img: "icons/svg/item-bag.svg", system: { benefit: "Внушает Страх.", source: SRC, hasRating: true, rating: Number(m[1]), effects: { ...FX0, fearRating: Number(m[1]) } } } });
    } else if ((m = tok.match(/^Size \(\+?(\d+)\)/))) {
      out.push({ inline: { name: `Size (${m[1]}) / Размер (${m[1]})`, type: "trait", img: "icons/svg/item-bag.svg", system: { benefit: `Размер +${m[1]}.`, source: SRC, hasRating: true, rating: Number(m[1]), effects: { ...FX0, sizeMod: Number(m[1]) } } } });
    } else if (/^Dark Sight$/i.test(tok)) {
      out.push({ inline: { name: "Dark Sight / Ночное Зрение", type: "trait", img: "icons/svg/item-bag.svg", system: { benefit: "Видит во тьме так же хорошо, как на свету: нет штрафов за слабый свет и тьму (корбук, стр. 108).", source: SRC, hasRating: false, rating: 0, effects: { ...FX0 } } } });
    } else if ((m = tok.match(/^([^()]+?)\s*\(\+?(\d+)\)$/))) {
      const baseName = m[1].trim(), rating = Number(m[2]);
      const ru = RATED_TRAIT_RU[baseName];
      const fullName = ru ? `${baseName} (${rating}) / ${ru} (${rating})` : `${baseName} (${rating})`;
      const fx = baseName === "Natural Armour" ? { ...FX0, armourAll: rating } : { ...FX0 };
      out.push({
        inline: {
          name: fullName, type: "trait", img: "icons/svg/item-bag.svg",
          system: { benefit: tok, source: SRC, hasRating: true, rating, effects: fx }
        }
      });
    } else {
      out.push({ inline: { name: tok, type: "trait", img: "icons/svg/item-bag.svg", system: { benefit: tok, source: SRC, hasRating: false, rating: 0, effects: { ...FX0 } } } });
    }
  }
  return out;
}

function heroWeapons(line) {
  const kit = [];
  const RU = { "Bolt Pistol": "Болт Пистолет (Астартес)", "Lightning Claws": "Молниевые Когти", "Astartes Combat Knife": "Боевой Нож Астартес", "Bolter": "Болтер (Астартес)" };
  const parseRofPart = (v) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : 0; };
  for (const part of String(line || "").split(/(?<!\bL)\.\s+(?=[«A-ZА-Я])/)) {
    const m = part.match(/^(.*?):\s*(\d+d\d+(?:[+−-]\d+)?)\s*([REIX])\b(?:\s*\(с S\.b[^)]*\))?(?:,\s*Pen\s*(\d+))?(?:,\s*(S\/[\d–-]+\/[\d–-]+))?(?:,\s*(.*))?$/);
    if (!m) {
      const bare = part.replace(/^L\.\s*/, "").replace(/\.$/, "").trim();
      if (/^(Bolter|Bolt Pistol)$/.test(bare)) kit.push({ pack: "weapons", q: [RU[bare]], equipped: true });
      else if (/^Narthecium$/i.test(bare)) kit.push({ pack: "gear", q: ["Нартециум", "Narthecium"] });
      else if (/^(Auspex|Ауспекс)$/i.test(bare)) kit.push({ pack: "gear", q: ["Ауспекс", "Auspex"] });
      continue;
    }
    let name = m[1].split(" — ")[0].replace(/\s*\([^)]*\)\s*$/, "").replace(/^L\.\s*/, "").trim();
    name = RU[name] ? RU[name].replace(" (Астартес)", "") : name;
    const props = parseWeaponProps((m[6] || "").replace(/\.$/, ""));
    const ranged = !!m[5] || /Bolt|Болт|Bolter|Laspistol|Лазпистолет/i.test(name);
    const isLas = /Las|Лаз/i.test(name);
    const rofParts = ranged ? (m[5] ? m[5].split("/") : ["S", "2", "–"]) : ["0", "0", "0"];
    const rofSingle = ranged ? (rofParts[0] === "S" ? 1 : parseRofPart(rofParts[0])) : 0;
    const rofSemi = ranged ? parseRofPart(rofParts[1]) : 0;
    const rofFull = ranged ? parseRofPart(rofParts[2]) : 0;
    const meleeType = /Когт|Claw|Клинок|Blade|Аурум|Power Field/i.test(part) ? "power"
      : /ключ|Club|Нож|Knife|Primitive/i.test(part) ? "lowtech" : "chain";
    kit.push({
      inline: {
        name: name.replace(/^L\.\s*/, ""), type: "weapon", img: `${ICON}/${ranged ? (/Pistol|Пистолет/i.test(name) ? "weapon-pistol" : "weapon-basic") : "weapon-melee"}.svg`,
        system: {
          weaponClass: ranged ? (/Pistol|Пистолет/i.test(name) ? "pistol" : "basic") : "melee",
          weaponType: ranged ? (isLas ? "laser" : "bolt") : meleeType,
          range: ranged ? (/Pistol|Пистолет/i.test(name) ? 30 : 100) : 2, damage: m[2].replace("−", "-"), damageType: DTYPE[m[3]] || "impact", penetration: Number(m[4]) || 0,
          rof_single: rofSingle, rof_semi: rofSemi, rof_full: rofFull, magazineMax: ranged ? (isLas ? 30 : 24) : 0, magazineCur: ranged ? (isLas ? 30 : 24) : 0,
          reload: ranged ? "1" : "–", equipped: true, weaponProps: props, special: part.trim(), legacyWeapon: /реликт/i.test(part)
        }
      }
    });
  }
  return kit;
}

const ASTARTES_BASE = [
  { inline: { name: "Nimble / Проворный", type: "trait", img: "icons/svg/item-bag.svg", system: { benefit: "Атакующим по нему −Ag.b к попаданию.", source: "раса", hasRating: true, rating: 10, effects: { ...FX0 } } } },
  { inline: { name: "Size (1) / Размер (1)", type: "trait", img: "icons/svg/item-bag.svg", system: { benefit: "Размер +1.", source: "раса", hasRating: true, rating: 1, effects: { ...FX0, sizeMod: 1 } } } },
  { inline: { name: "Gene-Seed / Геносемя", type: "trait", img: "icons/svg/item-bag.svg", system: { benefit: "Органы Астартес (корбук, стр. 485). Повелители Ночи: Оккулоб и Меланохром.", source: "раса", hasRating: false, rating: 0, effects: { ...FX0 } } } }
];

export const NL_BESTIARY = NL.heroes.map(h => {
  const armorStr = String(h.line["Броня"] || "");
  const ap = num(armorStr.split(/[\s(]/)[0]);
  const natArmorMatch = armorStr.match(/Natural Armour\s*\((\d+)\)/i);
  const psyMatch = String(h.line["Трейты"] || "").match(/Psyker\s*\([^)]*PR\s*(\d+)\)/i);
  const psyPr = psyMatch ? Number(psyMatch[1]) || 0 : 0;
  const skills = {};
  const groupSkills = {};
  for (const s of String(h.line["Навыки"] || "").split(/,\s*(?![^(]*\))/)) {
    const m = s.trim().match(/^([A-Za-z][A-Za-z -]*?)(?:\s*\(([^)]*)\))?\s*(?:\+(\d+))?$/);
    if (!m) continue;
    const skName = m[1].trim(), specsRaw = m[2]?.trim() || "", bonus = Number(m[3]) || 0;
    if (GROUP_SKILL_KEY[skName]) {
      const g = GROUP_SKILL_KEY[skName];
      const list = (groupSkills[g.key] ??= []);
      const specs = specsRaw ? specsRaw.split(/,\s*/).map(x => x.trim()).filter(Boolean) : [""];
      for (const sp of specs) list.push({ specialty: sp, rank: RANK(bonus), char: g.char, cost: 0, total: 0 });
    } else if (SKILL_KEY[skName]) {
      skills[SKILL_KEY[skName]] = { rank: RANK(bonus), cost: 0, total: 0 };
    }
  }
  const chars = Object.fromEntries(Object.entries(h.chars).map(([k, v]) => [k, { base: v, advance: 0, supernatural: 0, improvement: "none", total: v, bonus: Math.floor(v / 10), cost: 0 }]));
  const talents = String(h.line["Таланты"] || "").split(/,\s*(?![^(]*\))/).map(t => t.trim()).filter(Boolean)
    .map(t => ({ pack: "talents", q: [t.replace(/\s*\(.*\)$/, "")] }));
  const notes = [`<p><b>${h.sub}</b></p>`, ...h.traits.map(([n, b]) => `<p><b>${n}.</b> ${b}</p>`),
    `<p><i>Статблок — Liber Noctis, гл. XI. Оружие: ${h.line["Оружие"] || "—"}</i></p>`].join("");
  const isOctavia = /Октавия/.test(h.name);
  const isSeptimus = /Септимус/.test(h.name);
  const astartes = !isOctavia && !isSeptimus;
  return {
    name: h.name, folderParent: "Повелители Ночи", folder: "Герои Легиона",
    img: `systems/warhammer-dbc/assets/nightlords/${h.img}`,
    system: {
      race: astartes ? "astartes" : "human", subrace: isOctavia ? "navigator" : "", alignment: /Октавия|Септимус|Вариэль/.test(h.name) ? "renegade" : "heretic", size: 0,
      geneSeed: { origin: "", legion: astartes && !/Вариэль/.test(h.name) ? "VIII" : "", chapter: "" },
      ...(psyPr ? { isPsyker: true, psyker: { class: "unbound", rating: psyPr, currentRating: psyPr, sustain: 0 } } : {}),
      characteristics: chars, wounds: { value: num(h.wounds), max: num(h.wounds), critical: 0, firstAidUsed: false },
      fate: { value: 3, max: 3 }, skills, groupSkills, notes, eliteArchetype: ""
    },
    kit: [
      ...(astartes ? ASTARTES_BASE.filter(t => !(/Size/.test(t.inline.name) && /Size \(/.test(h.line["Трейты"] || ""))) : []),
      ...heroTraits(h.line["Трейты"]),
      ...(natArmorMatch ? [{
        inline: {
          name: `Natural Armour (${natArmorMatch[1]}) / Естественная Броня (${natArmorMatch[1]})`, type: "trait", img: "icons/svg/item-bag.svg",
          system: { benefit: `Естественная броня ${natArmorMatch[1]} AP во всех зонах.`, source: SRC, hasRating: true, rating: Number(natArmorMatch[1]), effects: { ...FX0, armourAll: Number(natArmorMatch[1]) } }
        }
      }] : []),
      ...h.traits.map(([n, b]) => ({ inline: { name: n, type: "trait", img: "icons/svg/upgrade.svg", system: { benefit: b, source: `${SRC}, ${h.name}`, hasRating: false, rating: 0, effects: { ...FX0 } } } })),
      ...heroWeapons(h.line["Оружие"]),
      ...(isOctavia ? [
        { pack: "weapons", q: ["Лазпистолет", "Laspistol"], equipped: true },
        { pack: "weapons", q: ["Нож", "Knife"], equipped: false },
        { pack: "navigator-powers", q: ["The Lidless Stare"] },
        { pack: "navigator-powers", q: ["Held in my Gaze"] }
      ] : []),
      ...(ap ? [{
        inline: {
          name: `Доспех: ${h.name}`, type: "armor", img: `${ICON}/armor.svg`,
          system: { armorType: astartes ? "power" : "flak", head: ap, body: ap, leftArm: ap, rightArm: ap, leftLeg: ap, rightLeg: ap, maxAgility: 100, equipped: true, special: h.line["Броня"] }
        }
      }] : []),
      ...talents
    ]
  };
});
