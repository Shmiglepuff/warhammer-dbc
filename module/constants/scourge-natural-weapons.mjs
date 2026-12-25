// module/constants/scourge-natural-weapons.mjs
// ════════════════════════════════════════════════════════════════════════
//  5 естественных боевых биоимплантов Бичевателя (Drukhari Scourge):
//  «Книга Аэльдари: Ответвления» (drukhari-bio.mjs).
//
//  Покрывает 5 боевых биоимплантов Бичевателя, дающих естественное оружие
//  ближнего боя (Natural Weapons / Deadly Natural Weapons) без linkedWeapon:
//   1. Dragon's Wings / Крылья Дракона — Deadly Natural Weapons (3, Когти)
//   2. Beak / Клюв                     — Natural Weapons (3, Укус)
//   3. Crow's Beak / Вороний Клюв      — Natural Weapons (3, Укус), Precise
//   4. Hawk's Beak / Ястребиный Клюв   — Natural Weapons (3, Укус), ×2 Pen (6)
//   5. Beak Clamp / Клюв-Зажим         — Natural Weapons (4, Укус) + захват
//
//  Чистый листовой L1-модуль (без импортов выше constants/).
// ════════════════════════════════════════════════════════════════════════

const NS = "warhammer-dbc";
const IMG_WEAPON = "icons/svg/sword.svg";

const RE_BEAK_SPRAYER = /(?<![а-яёa-z])beak\s+sprayer(?![а-яёa-z])|клюв[\s-–]+разбрызгивател[а-яё]*/i;

const prop = (key, rating = 0, rating2 = 0) => Object.freeze({ key, rating, rating2 });

export const SCOURGE_NATURAL_WEAPONS = Object.freeze([
  Object.freeze({
    key: "dragons_wings",
    name: "Когти Крыльев Дракона (биоимплант)",
    ru: "Когти Крыльев Дракона",
    en: "Dragon's Wings Claws",
    implantName: "Dragon's Wings / Крылья Дракона",
    matchRe: /(?<![а-яёa-z])dragon['’`]?s\s+wings(?![а-яёa-z])|крыль[яь]\s+дракон[а-яё]*/i,
    weaponClass: "melee",
    weaponType: "natural",
    natural: true,
    deadly: true,
    naturalRating: 3,
    extraArms: 2,
    damage: "1d10+3",
    damageType: "rending",
    damageSubtype: "",
    penetration: 3,
    range: 1,
    reach: "0–1",
    balance: 0,
    grips: "Встр.",
    profileLabel: "Когти.Р",
    availability: 3,
    book: "aeldari-branches",
    img: IMG_WEAPON,
    weaponProps: Object.freeze([prop("reinforced")]),
    special: "Биоимплант Бичевателя «Крылья Дракона»: вне полёта используются как дополнительные конечности — Multiple Arms (+2) и Deadly Natural Weapons (3, Когти).",
    description: "Естественное рукопашное оружие биоимпланта Бичевателя «Крылья Дракона» (Deadly Natural Weapons 3, Когти; без свойства Primitive)."
  }),

  Object.freeze({
    key: "crows_beak",
    name: "Вороний Клюв (биоимплант)",
    ru: "Вороний Клюв",
    en: "Crow's Beak",
    implantName: "Crow's Beak / Вороний Клюв",
    matchRe: /(?<![а-яёa-z])crow['’`]?s\s+beak(?![а-яёa-z])|ворон[ьийяеё]+\s+клюв(?![а-яёa-z])/i,
    weaponClass: "melee",
    weaponType: "natural",
    natural: true,
    deadly: false,
    naturalRating: 3,
    damage: "1d10+3",
    damageType: "rending",
    damageSubtype: "",
    penetration: 3,
    range: 0,
    reach: "0",
    balance: -2,
    grips: "Встр.",
    profileLabel: "Укус",
    availability: 2,
    book: "aeldari-branches",
    img: IMG_WEAPON,
    weaponProps: Object.freeze([prop("primitive"), prop("precise")]),
    special: "Биоимплант Бичевателя «Вороний Клюв»: Natural Weapons (3, Укус) со свойством Precise.",
    description: "Естественное рукопашное оружие биоимпланта Бичевателя «Вороний Клюв» (Natural Weapons 3, Укус, Precise)."
  }),

  Object.freeze({
    key: "hawks_beak",
    name: "Ястребиный Клюв (биоимплант)",
    ru: "Ястребиный Клюв",
    en: "Hawk's Beak",
    implantName: "Hawk's Beak / Ястребиный Клюв",
    matchRe: /(?<![а-яёa-z])hawk['’`]?s\s+beak(?![а-яёa-z])|ястребин[а-яё]*\s+клюв(?![а-яёa-z])/i,
    weaponClass: "melee",
    weaponType: "natural",
    natural: true,
    deadly: false,
    naturalRating: 3,
    doubledPen: true,
    damage: "1d10+3",
    damageType: "rending",
    damageSubtype: "",
    penetration: 6,
    range: 0,
    reach: "0",
    balance: -2,
    grips: "Встр.",
    profileLabel: "Укус",
    availability: 2,
    book: "aeldari-branches",
    img: IMG_WEAPON,
    weaponProps: Object.freeze([prop("primitive")]),
    special: "Биоимплант Бичевателя «Ястребиный Клюв»: Natural Weapons (3, Укус) с удвоенным Pen (6).",
    description: "Естественное рукопашное оружие биоимпланта Бичевателя «Ястребиный Клюв» (Natural Weapons 3, Укус, Pen ×2 = 6)."
  }),

  Object.freeze({
    key: "beak_clamp",
    name: "Клюв-Зажим (биоимплант)",
    ru: "Клюв-Зажим",
    en: "Beak Clamp",
    implantName: "Beak Clamp / Клюв-Зажим",
    matchRe: /(?<![а-яёa-z])beak\s+clamp(?![а-яёa-z])|клюв[\s-–]+зажим(?![а-яёa-z])/i,
    weaponClass: "melee",
    weaponType: "natural",
    natural: true,
    deadly: false,
    naturalRating: 4,
    grappleSpec: Object.freeze({ armsCount: 2, strength: 50, athleticsMod: 10, unnaturalS: 4 }),
    damage: "1d10+4",
    damageType: "rending",
    damageSubtype: "",
    penetration: 4,
    range: 0,
    reach: "0",
    balance: -2,
    grips: "Встр.",
    profileLabel: "Укус",
    availability: 3,
    book: "aeldari-branches",
    img: IMG_WEAPON,
    weaponProps: Object.freeze([prop("primitive")]),
    special: "Биоимплант Бичевателя «Клюв-Зажим»: Natural Weapons (4, Укус); захват считается как две руки с S 50, Athletics (S)+10 и Unnatural S (4).",
    description: "Естественное рукопашное оружие биоимпланта Бичевателя «Клюв-Зажим» (Natural Weapons 4, Укус)."
  }),

  Object.freeze({
    key: "beak",
    name: "Клюв Бичевателя (биоимплант)",
    ru: "Клюв Бичевателя",
    en: "Scourge Beak",
    implantName: "Beak / Клюв",
    matchRe: /(?:^|\/\s*)(?:beak|клюв)(?:\s*(?:\/|$|\())/i,
    weaponClass: "melee",
    weaponType: "natural",
    natural: true,
    deadly: false,
    naturalRating: 3,
    damage: "1d10+3",
    damageType: "rending",
    damageSubtype: "",
    penetration: 3,
    range: 0,
    reach: "0",
    balance: -2,
    grips: "Встр.",
    profileLabel: "Укус",
    availability: 1,
    book: "aeldari-branches",
    img: IMG_WEAPON,
    weaponProps: Object.freeze([prop("primitive")]),
    special: "Биоимплант Бичевателя «Клюв»: Natural Weapons (3, Укус); считается мутацией (требует модификации шлема/брони).",
    description: "Естественное рукопашное оружие биоимпланта Бичевателя «Клюв» (Natural Weapons 3, Укус)."
  })
]);

export const SCOURGE_NATURAL_WEAPONS_BY_KEY = Object.freeze(
  Object.fromEntries(SCOURGE_NATURAL_WEAPONS.map(s => [s.key, s]))
);

/**
 * Подобрать спецификацию естественного оружия Бичевателя по предмету биоимпланта или его имени.
 * Возвращает спецификацию или null (Клюв-Разбрызгиватель и обычные предметы не совпадают).
 */
export function matchScourgeBioimplantWeapon(implantItem) {
  if (!implantItem) return null;
  let name = "";
  if (typeof implantItem === "string") {
    name = implantItem.trim();
  } else if (typeof implantItem === "object") {
    if (implantItem.type && implantItem.type !== "implant" && implantItem.type !== "cybernetic") {
      return null;
    }
    name = String(implantItem.name || "").trim();
  }
  if (!name) return null;
  if (RE_BEAK_SPRAYER.test(name)) return null;

  if (SCOURGE_NATURAL_WEAPONS_BY_KEY[name]) return SCOURGE_NATURAL_WEAPONS_BY_KEY[name];
  // Специфические клювы и Крылья Дракона проверяются ДО базового Клюва.
  for (const spec of SCOURGE_NATURAL_WEAPONS) {
    if (spec.matchRe.test(name)) return spec;
  }
  return null;
}

/**
 * Собрать готовый к созданию Foundry Item (type: "weapon") объект естественного оружия
 * для установленного боевого биоимпланта Бичевателя.
 */
export function buildScourgeNaturalWeaponData(implantItem) {
  const spec = matchScourgeBioimplantWeapon(implantItem);
  if (!spec) return null;

  const isObj = implantItem && typeof implantItem === "object";
  const implantId = isObj ? String(implantItem.id || implantItem._id || "") : "";
  const quality = isObj ? String(implantItem.system?.quality || "common") : "common";

  return {
    name: spec.name,
    type: "weapon",
    img: spec.img || IMG_WEAPON,
    system: {
      book: spec.book,
      source: "Книга Аэльдари: Ответвления (Бичеватель)",
      weaponClass: spec.weaponClass,
      weaponType: spec.weaponType,
      natural: true,
      equipped: true,
      range: spec.range,
      reach: spec.reach,
      balance: spec.balance,
      grips: spec.grips,
      profileLabel: spec.profileLabel,
      rof_single: 0,
      rof_semi: 0,
      rof_full: 0,
      damage: spec.damage,
      damageType: spec.damageType,
      damageSubtype: spec.damageSubtype || "",
      penetration: spec.penetration,
      magazineCur: 0,
      magazineMax: 0,
      reload: "–",
      quality,
      availability: spec.availability,
      weight: 0,
      drukhari: true,
      eldar: true,
      weaponProps: spec.weaponProps.map(p => ({ key: p.key, rating: p.rating ?? 0, rating2: p.rating2 ?? 0 })),
      rangeBands: [],
      special: spec.special,
      description: spec.description
    },
    flags: {
      [NS]: {
        grantedByImplantId: implantId,
        scourgeNaturalWeapon: spec.key
      }
    }
  };
}
