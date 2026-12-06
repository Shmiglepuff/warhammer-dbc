// Арсенал «Книги Трона», глава VIII. Числовые профили берутся из книги.
// Предметы добавляются в штатные компендии и не перезаписывают правки ГМа.
import { applyCatalogOverlay } from "./catalog/apply-catalog.mjs";

const IMG = "icons/svg/item-bag.svg";
const prop = (key, rating = 0) => ({ key, rating, rating2: 0 });
const props = (...keys) => keys.map(k => Array.isArray(k) ? prop(k[0], k[1]) : prop(k));

function melee(folder, name, o) {
  return { folder, name, type: "weapon", img: IMG, system: {
    weaponClass: "melee", weaponType: o.type || "power", range: o.reach || 1,
    balance: o.balance || 0, rof_single: 0, rof_semi: 0, rof_full: 0,
    damage: o.damage, damageType: o.damageType || "energy", penetration: o.pen || 0,
    magazineCur: 0, magazineMax: 0, reload: "–", quality: "common",
    availability: o.r ?? 0, weight: o.weight || 0, special: o.special || "",
    weaponProps: o.props || [], ...(o.shieldAP != null ? {
      shieldAP: o.shieldAP, shieldZones: o.zones || "", shieldForm: o.form || "Ручной щит"
    } : {})
  } };
}
function ranged(folder, name, o) {
  return { folder, name, type: "weapon", img: IMG, system: {
    weaponClass: o.class || "pistol", weaponType: o.type || "bolt", range: o.range || 30,
    rof_single: o.rof?.[0] || 0, rof_semi: o.rof?.[1] || 0, rof_full: o.rof?.[2] || 0,
    damage: o.damage, damageType: o.damageType || "blast", penetration: o.pen || 0,
    magazineCur: o.clip || 0, magazineMax: o.clip || 0, reload: o.reload || "1",
    quality: "common", availability: o.r ?? 0, weight: o.weight || 0,
    special: o.special || "", weaponProps: o.props || [], rangeBands: []
  } };
}
function armor(folder, name, o) {
  return { folder, name, type: "armor", img: IMG, system: {
    armorType: "power", head: o.ap[0], body: o.ap[1], leftArm: o.ap[2], rightArm: o.ap[2],
    leftLeg: o.ap[3], rightLeg: o.ap[3], maxAgility: o.maxA ?? 100,
    strengthBonus: o.strength || 0, wpBonus: 0, quality: "common", availability: o.r ?? 0,
    weight: o.weight || 0, properties: o.properties || [], propRatings: o.propRatings || {},
    special: o.special || "", ...(o.auramite ? { auramite: true } : {}),
    ...(o.apSecond ? { apSecond: { head: o.apSecond[0], body: o.apSecond[1], arms: o.apSecond[2], legs: o.apSecond[3], kind: "super" } } : {}),
    ...(o.ablative ? { ablative: { value: o.ablative, max: o.ablative }, agPenalty: o.agPenalty || 0 } : {})
  } };
}
function gear(name, r, weight, effect, category = "misc") {
  return { name, type: "gear", img: IMG, system: {
    gearCategory: category, availability: r, weight, quantity: 1, quality: "common",
    description: effect, effect, reminder: "", worn: "", isRig: false,
    rig: { comfort: "normal", backSlot: false, slots: [], magLocks: [] }, itemSize: "",
    linkedWeapon: "", qualityEffects: { poor: "", good: "", best: "" }, bonuses: []
  } };
}

const CUS = ["Имперское", "Адептус Кустодес"];
const SIL = ["Имперское", "Сёстры Безмолвия"];
const OFF = ["Имперское", "Официо Ассасинорум"];
const AST = ["Астартес", "Броня", "Силовая"];
const boltcast = "Встроенный Болт-Каст: соответствующий отдельный боевой профиль выдаётся вместе с оружием.";

const _IMPERIAL_WEAPONS = [
  melee(CUS, "Копьё Стража", { reach: 5, damage: "2d10+8", pen: 9, balance: 1, weight: 9, r: 5,
    props: props("powerField", ["proven", 3], "defensive"), special: boltcast }),
  melee(CUS, "Клинок Часового", { reach: 4, damage: "2d10+5", pen: 8, balance: 2, weight: 4, r: 5,
    props: props("powerField", "defensive"), special: boltcast }),
  melee(CUS, "Топор Кастеляна", { reach: 5, damage: "2d10+10", pen: 10, weight: 11, r: 5,
    props: props("powerField", ["felling", 2], "crunch"), special: boltcast }),
  ranged(CUS, "Болт-Каст (Копьё Стража)", { class: "basic", range: 100, rof: [1,2,0], damage: "1d10+9", pen: 5, clip: 10,
    props: props("tearing"), special: "Встроенный ствол Копья Стража." }),
  ranged(CUS, "Болт-Каст (Клинок Часового)", { range: 50, rof: [1,2,0], damage: "1d10+8", pen: 4, clip: 8,
    props: props("tearing"), special: "Встроенный ствол Клинка Часового." }),
  ranged(CUS, "Болт-Каст (Топор Кастеляна)", { class: "basic", range: 100, rof: [1,2,0], damage: "1d10+9", pen: 5, clip: 10,
    props: props("tearing"), special: "Встроенный ствол Топора Кастеляна." }),
  melee(CUS, "Щит Претория", { reach: 1, damage: "1d10+5", pen: 5, weight: 8, r: 5,
    props: props("powerField", "defensive", "reinforced"), shieldAP: 10, zones: "Т+Р1+Н1+(Н1)" }),
  melee(SIL, "Клинок Палача", { reach: 6, damage: "2d10+6", pen: 7, balance: 1, weight: 6, r: 4,
    props: props("powerField", ["proven", 2]) }),
  ranged(SIL, "Вратинский Болтер", { class: "basic", range: 100, rof: [1,3,0], damage: "1d10+6", pen: 4, clip: 24,
    weight: 7, r: 3, props: props("tearing", "reliable") }),
  ranged(OFF, "Психо-Аут Граната", { class: "thrown", type: "exotic", range: 15, rof: [1,0,0], damage: "1d10+5", damageType: "energy", pen: 4, clip: 0, weight: 0.5, r: 5,
    props: props(["blast", 4]), special: "Псайкеры в радиусе теряют 1d5 тPR до конца следующего раунда и не могут поддерживать силы. Демоны получают двойной урон и проходят Warp Instability." }),
  ranged(OFF, "Дротикомёт", { type: "exotic", range: 30, rof: [1,0,0], damage: "1d5", damageType: "rending", pen: 0, clip: 6, reload: "2", r: 4,
    special: "Каждый дротик несёт выбранную дозу яда из набора владельца." }),
  melee(["Имперское", "Ручные щиты"], "Щит-Плита", { type: "lowtech", reach: 1, damage: "1d10+S.b", damageType: "impact", pen: 2, weight: 25, r: 3,
    props: props(["concussive", 1], "defensive", "reinforced"), shieldAP: 12, zones: "Т+Р1+Р2+Н1+(Н2)",
    special: "Пока владелец неподвижен, союзники за ним получают +10 AP от стрельбы спереди." })
];

const _IMPERIAL_ARMOR = [
  armor(CUS, "Броня Аурамита", { ap: [12,13,12,12], strength: 20, weight: 60, r: 5,
    properties: ["sealed"], auramite: true, special: "Аурамит: Pen атаки −2 (минимум 0); против Power Field, Melta и Lance — только −1." }),
  armor(CUS, "Доспех Аллари", { ap: [16,17,16,16], apSecond: [4,6,5,5], strength: 30, maxA: 45, weight: 900, r: 6,
    properties: ["sealed", "hard"], auramite: true, ablative: 10, agPenalty: 15,
    special: "Аурамит: Pen атаки −2; против Power Field, Melta и Lance — только −1. +10 аблативных Ран, −15 A." }),
  armor(SIL, "Вратинская Броня", { ap: [7,8,7,7], strength: 10, weight: 30, r: 4,
    properties: ["sealed"], special: "Не мешает трейту Untouchable." }),
  armor(OFF, "Синскин", { ap: [4,4,4,4], weight: 1, r: 4,
    properties: ["sealed"], special: "+10 Stealth и Acrobatics. Не мешает захватам, борьбе и плаванию. Несовместим с другой бронёй." }),
  armor(AST, "Мк X Гравис", { ap: [10,12,10,10], strength: 25, maxA: 60, weight: 45, r: 5,
    properties: ["sealed"], special: "+1 Размер. Позволяет стрелять из тяжёлого оружия без Закрепления." })
];

const _IMPERIAL_GEAR = [
  gear("Чётки", 0, 0, "Раз за сцену владелец может перебросить проваленный тест против Страха.", "mystic"),
  gear("Священный Текст", 1, 0, "+10 к Common Lore (Imperial Creed) и тестам Литании.", "mystic"),
  gear("Священное Писание", 1, 0, "+10 к Common Lore (Imperial Creed) и тестам Литании.", "mystic"),
  gear("Шлем-Череп", 3, 1, "Fear (1) против не-Астартес, +10 Intimidate. Союзники-Астартес в Командном Присутствии получают +5 против Страха.", "head"),
  gear("Значок Арбитра", 2, 0, "+10 к Давлению и Реквизиции в вертикали Адептус Арбитрес. Сопротивление арбитру с таким значком — бунт."),
  gear("Нейроповодок", 3, 0, "Связь с двумя Кибермастифами в радиусе 1 км. Без Элитного Архетипа Проводник Кибермастифов команды отдаются полудействием."),
  gear("Шоковые Наручники", 1, 0, "Скованный, пытающийся освободиться, получает 1d5 E (El) и тест T+0 против Оглушения. Снять без ключа — Tech-Use−20."),
  gear("Инквизиторская Розетта", 6, 0, "Знак полномочий Инквизитора; эффекты определяются трейтом Инквизиторская Розетта.", "mystic"),
  gear("Инсигния Ордоса", 3, 0, "+10 к Реквизиции и Давлению внутри вертикали Ордоса; −10 Charm с гражданскими вне её."),
  gear("Servo-skull / Сервочереп", 2, 1, "Сервочереп-сопровождающий: передаёт изображение и звук, выполняет простые команды оператора."),
  gear("Robes / Роба", 0, 1, "Одежда имперского адепта, священнослужителя или псайкера."),
  gear("Ошейник Санкционирования", 2, 0, "Знак Схоластики Псайкана санкционированного псайкера.", "mystic"),
  gear("Униформа и Фуражка Комиссариата", 0, 0, "Полевое обмундирование и знаки различия комиссариата.")
];

export const IMPERIAL_WEAPONS = applyCatalogOverlay(_IMPERIAL_WEAPONS, { pack: "weapons", extra: [] });
export const IMPERIAL_ARMOR = applyCatalogOverlay(_IMPERIAL_ARMOR, { pack: "armor", extra: [] });
export const IMPERIAL_GEAR = applyCatalogOverlay(_IMPERIAL_GEAR, { pack: "gear", extra: [] });
