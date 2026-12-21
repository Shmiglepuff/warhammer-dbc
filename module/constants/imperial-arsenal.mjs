// Арсенал «Книги Трона», глава VIII. Числовые профили берутся из книги.
// Предметы добавляются в штатные компендии и не перезаписывают правки ГМа.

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
    description: o.description || o.special || name, book: "throne",
    weaponProps: o.props || [], rangeBands: [], ...(o.shieldAP != null ? {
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
    special: o.special || "", description: o.description || o.special || name, book: "throne",
    weaponProps: o.props || [], rangeBands: []
  } };
}
function armor(folder, name, o) {
  return { folder, name, type: "armor", img: IMG, system: {
    armorType: o.armorType || "power", head: o.ap[0], body: o.ap[1], leftArm: o.ap[2], rightArm: o.ap[2],
    leftLeg: o.ap[3], rightLeg: o.ap[3], maxAgility: o.maxA ?? 100,
    strengthBonus: o.strength || 0, wpBonus: 0, quality: "common", availability: o.r ?? 0,
    weight: o.weight || 0, properties: o.properties || [], propRatings: o.propRatings || {},
    special: o.special || "", description: o.description || o.special || name, book: "throne",
    ...(o.auramite ? { auramite: true } : {}),
    ...(o.apSecond ? { apSecond: { head: o.apSecond[0], body: o.apSecond[1], arms: o.apSecond[2], legs: o.apSecond[3], kind: "super" } } : {}),
    ...(o.ablative ? { ablative: { value: o.ablative, max: o.ablative }, agPenalty: o.agPenalty || 0 } : {})
  } };
}
function gear(name, r, weight, effect, category = "misc") {
  return { name, type: "gear", img: IMG, system: {
    gearCategory: category, availability: r, weight, quantity: 1, quality: "common",
    description: effect, effect, reminder: "", worn: "", isRig: false, book: "throne",
    rig: { comfort: "normal", backSlot: false, slots: [], magLocks: [] }, itemSize: "",
    linkedWeapon: "", qualityEffects: { poor: "", good: "", best: "" }, bonuses: []
  } };
}

const CUS = ["Имперское", "Адептус Кустодес"];
const SIL = ["Имперское", "Сёстры Безмолвия"];
const OFF = ["Имперское", "Официо Ассасинорум"];
const AST = ["Астартес", "Броня", "Силовая"];
const AST_W = ["Астартес", "Рукопашное"];
const AST_R = ["Астартес", "Стрелковое"];
const ECC = ["Имперское", "Экклезиархия"];
const AM  = ["Имперское", "Астра Милитарум"];
const boltcast = "Встроенный Болт-Каст: соответствующий отдельный боевой профиль выдаётся вместе с оружием.";

const _IMPERIAL_WEAPONS = [
  melee(CUS, "Копьё Стража", { type: "exotic", reach: 5, damage: "2d10+8", pen: 9, balance: 1, weight: 9, r: 5,
    props: props("powerField", ["proven", 3], "defensive"), special: boltcast, description: "Оружие (оружие ближнего боя, тип power) из книги «Книга Трона» [Имперское / Адептус Кустодес]. Характеристики: Урон: 2d10+8 (Энергетический (E)), Пробитие: 9, Перезарядка: –, Баланс: +1. Свойства: powerField, proven(3), defensive. Особые правила: Встроенный Болт-Каст: соответствующий отдельный боевой профиль выдаётся вместе с оружием.." }),
  melee(CUS, "Клинок Часового", { type: "exotic", reach: 4, damage: "2d10+5", pen: 8, balance: 2, weight: 4, r: 5,
    props: props("powerField", "defensive"), special: boltcast, description: "Оружие (оружие ближнего боя, тип power) из книги «Книга Трона» [Имперское / Адептус Кустодес]. Характеристики: Урон: 2d10+5 (Энергетический (E)), Пробитие: 8, Перезарядка: –, Баланс: +2. Свойства: powerField, defensive. Особые правила: Встроенный Болт-Каст: соответствующий отдельный боевой профиль выдаётся вместе с оружием.." }),
  melee(CUS, "Топор Кастеляна", { type: "exotic", reach: 5, damage: "2d10+10", pen: 10, weight: 11, r: 5,
    props: props("powerField", ["felling", 2], ["concussive", 1], "reinforced"), special: boltcast, description: "Оружие (оружие ближнего боя, тип power) из книги «Книга Трона» [Имперское / Адептус Кустодес]. Характеристики: Урон: 2d10+10 (Энергетический (E)), Пробитие: 10, Перезарядка: –. Свойства: powerField, felling(2), crunch. Особые правила: Встроенный Болт-Каст: соответствующий отдельный боевой профиль выдаётся вместе с оружием.." }),
  melee(CUS, "Мизерикордия / Misericordia", { type: "exotic", reach: 1, damage: "1d10+5", pen: 5, balance: 1, weight: 1, r: 6,
    props: props("powerField", "precise"), special: "Оружие Кустодиев (1р [Об] · Нож, Rng 0–1): может бить в дистанции 0 внутри силовых куполов; обратный хват как у силового ножа.", description: "Оружие Кустодиев (1р [Об] · Нож, Rng 0–1): может бить в дистанции 0 внутри силовых куполов; обратный хват как у силового ножа." }),
  ranged(CUS, "Болт-Каст (Копьё Стража)", { class: "basic", type: "exotic", range: 100, rof: [1,2,0], damage: "1d10+9", pen: 5, clip: 10, r: 5,
    props: props("tearing"), special: "Встроенный ствол Копья Стража (Оружие Кустодиев).", description: "Встроенный болтерный ствол оружия «Копьё Стража»." }),
  ranged(CUS, "Болт-Каст (Клинок Часового)", { type: "exotic", range: 50, rof: [1,2,0], damage: "1d10+8", pen: 4, clip: 8, r: 5,
    props: props("tearing"), special: "Встроенный ствол Клинка Часового (Оружие Кустодиев).", description: "Встроенный болтерный ствол оружия «Клинок Часового»." }),
  ranged(CUS, "Болт-Каст (Топор Кастеляна)", { class: "basic", type: "exotic", range: 100, rof: [1,2,0], damage: "1d10+9", pen: 5, clip: 10, r: 5,
    props: props("tearing"), special: "Встроенный ствол Топора Кастеляна (Оружие Кустодиев).", description: "Встроенный болтерный ствол оружия «Топор Кастеляна»." }),
  ranged(CUS, "Наручный Гранатомёт «Баллистус»", { class: "pistol", type: "exotic", range: 30, rof: [1,0,0], damage: "1d10+6", damageType: "blast", pen: 2, clip: 6, reload: "2", r: 6,
    props: props(["blast", 3], ["concussive", 0], "imprecise", "independent", "reliable"),
    special: "Встроен в Доспех Аллари (Оружие Кустодиев / Гранатомёт, Встр. · Пист.); принимает L. Frag, Stun, Photon и Krak гранаты.", description: "Встроен в Доспех Аллари (Оружие Кустодиев / Гранатомёт, Встр. · Пист.); принимает L. Frag, Stun, Photon и Krak гранаты." }),
  melee(CUS, "Щит Претория", { type: "exotic", reach: 3, damage: "1d10+5", pen: 5, weight: 8, r: 5,
    props: props("powerField", "defensive", "reinforced"), shieldAP: 6, zones: "Р1+Т+(Г)",
    special: "Оружие Кустодиев (Rng 0–3): AP 6, Защита Р1+Т+(Г); встроенный неперегружаемый тех-дефлектор 1–50 на атаки в закрытые щитом зоны.", description: "Ручной щит Кустодиев из аурамита (Оружие Кустодиев): AP 6, Защита Р1+Т+(Г), Defensive, Reinforced; встроенный неперегружаемый тех-дефлектор 1–50 на атаки в закрытые зоны. Удар щитом: 1р, 0–3 м, 1d10+5 E, Pen 5, Power Field. Wt 8, R 5." }),
  melee(SIL, "Клинок Палача", { type: "exotic", reach: 6, damage: "2d10+6", pen: 7, balance: 1, weight: 6, r: 4,
    props: props("powerField", ["proven", 2]), description: "Оружие (оружие ближнего боя, тип power) из книги «Книга Трона» [Имперское / Сёстры Безмолвия]. Характеристики: Урон: 2d10+6 (Энергетический (E)), Пробитие: 7, Перезарядка: –, Баланс: +1. Свойства: powerField, proven(2)." }),
  ranged(SIL, "Вратинский Болтер", { class: "basic", type: "exotic", range: 100, rof: [1,3,0], damage: "1d10+6", pen: 4, clip: 24,
    weight: 7, r: 3, props: props("tearing", "reliable"), description: "Оружие (основное/винтовка, тип bolt) из книги «Книга Трона» [Имперское / Сёстры Безмолвия]. Характеристики: Дальность: 100 м, Режим огня: 1/3/–, Урон: 1d10+6 (Взрывной (X)), Пробитие: 4, Магазин: 24, Перезарядка: 1. Свойства: tearing, reliable." }),
  ranged(OFF, "Психо-Аут Граната", { class: "thrown", type: "exotic", range: 0, rof: [1,0,0], damage: "1d10+5", damageType: "energy", pen: 4, clip: 0, weight: 0.5, r: 5,
    props: props(["blast", 4]), special: "Дальность броска: S.b × 3 м. Псайкеры в радиусе теряют 1d5 тPR до конца следующего раунда и не могут поддерживать силы. Демоны получают двойной базовый урон (до Поглощения) и проходят Warp Instability.", description: "Метательная граната с прахом пария. 1d10+5 E, Pen 4, Blast (4). Псайкеры в радиусе теряют 1d5 тPR до конца следующего Раунда и не могут поддерживать силы. Демоны получают урон вдвое и проходят тест Warp Instability." }),
  ranged(OFF, "Дротикомёт Вененум / Venenum Dartcaster", { type: "exotic", range: 30, rof: [1,0,0], damage: "1d10+2", damageType: "rending", pen: 2, clip: 6, reload: "2", weight: 1.5, r: 4,
    props: props("precise", "reliable", "revolver"),
    special: "Бесшумный. Бросок урона проверяет пробитие брони (игнорирует T.b, сверяется с AP − Pen) и не наносит урона в Раны; при пробитии вводит выбранную дозу яда из набора владельца.", description: "Бесшумный. Бросок урона проверяет пробитие брони (игнорирует T.b, сверяется с AP − Pen) и не наносит урона в Раны; при пробитии вводит выбранную дозу яда из набора владельца." }),
  ranged(OFF, "Executioner Pistol / Пистолет Палача (проф. 1: Болт)", { class: "pistol", type: "exotic", range: 30, rof: [1,2,0], damage: "1d10+6", damageType: "blast", pen: 4, clip: 8, reload: "1", weight: 2, r: 5,
    props: props("combi", "reliable", "tearing"), special: "Экзотическое (Executioner / Болт, 1р · Пист.). Комбинирован с игольным стволом (проф. 2: Игла).", description: "Экзотическое (Executioner / Болт, 1р · Пист.). Комбинирован с игольным стволом (проф. 2: Игла)." }),
  ranged(OFF, "Пистолет Палача (проф. 2: Игла)", { class: "pistol", type: "exotic", range: 45, rof: [1,0,0], damage: "1d10+1", damageType: "rending", pen: 2, clip: 8, reload: "1", weight: 0, r: 5,
    props: props("accurate", "precise", ["toxic", 4]), special: "Бесшумный игольный ствол Пистолета Палача (Ex: Needler, 1р · Пист., связан с проф. 1).", description: "Бесшумный игольный ствол Пистолета Палача (Ex: Needler, 1р · Пист., связан с проф. 1)." }),
  ranged(AST_R, "L. Deathwatch Shotgun / Дробовик Караула Смерти", { class: "basic", type: "solid", range: 30, rof: [1,2,0], damage: "1d10+9", damageType: "impact", pen: 2, clip: 12, reload: "1", weight: 9, r: 3,
    props: props("legion", "reliable", "scatter"), special: "Primary (Bolt / SP, 2р · Винт.), встроенный селектор боеприпасов (совместим с Kraken, Hellfire, Dragonfire Blast(2), Vengeance).", description: "Primary (Bolt / SP, 2р · Винт.), встроенный селектор боеприпасов (совместим с Kraken, Hellfire, Dragonfire Blast(2), Vengeance)." }),
  melee(AST_W, "Black Sword / Чёрный Меч", { type: "power", reach: 6, damage: "2d10+5", damageType: "energy", pen: 7, balance: 1, weight: 7, r: 6,
    props: props("legion", "powerField", ["proven", 3]), special: "Power (2р [1р] · Меч, Rng 3–6, R † — реликвия Чемпиона Императора).", description: "Power (2р [1р] · Меч, Rng 3–6, R † — реликвия Чемпиона Императора)." }),
  melee(ECC, "Simulacrum Imperialis / Симулякрум Империалис", { type: "primitive", reach: 4, damage: "1d10+2", damageType: "impact", pen: 0, balance: -1, weight: 5, r: 3,
    props: props("reinforced", "sanctified"), special: "Primary (2р · Посох, Rng 2–4). Аура штандарта: пока поднят и цел, союзники-лоялисты в 10 м получают +10 к Морали и Страху (Имагифер может стрелять из болтера с упором о древко со штрафом −10 BS).", description: "Primary (2р · Посох, Rng 2–4). Аура штандарта: пока поднят и цел, союзники-лоялисты в 10 м получают +10 к Морали и Страху (Имагифер может стрелять из болтера с упором о древко со штрафом −10 BS)." }),
  melee(AM, "Brute Shield / Щит Громилы", { type: "primitive", reach: 3, damage: "1d5", damageType: "impact", pen: 0, weight: 16, r: 2,
    props: props("defensive", "reinforced", "ogryned"), shieldAP: 6, zones: "Р1+Т+(Г)", form: "Щит (Экю)",
    special: "Primary (1р+П · Щит Экю, Rng 0–3, Ogrynized): AP 6, Защита Р1+Т+(Г); встроенный неперегружаемый тех-дефлектор 1–25 против атак в закрытые щитом зоны.", description: "Primary (1р+П · Щит Экю, Rng 0–3, Ogrynized): AP 6, Защита Р1+Т+(Г); встроенный неперегружаемый тех-дефлектор 1–25 против атак в закрытые щитом зоны." })
];

const _IMPERIAL_ARMOR = [
  armor(CUS, "Броня Аурамита", { ap: [12,13,12,12], strength: 20, weight: 140, r: 5,
    properties: ["hard", "heavy", "sealed"], auramite: true,
    special: "Аурамит: Pen атаки −2 (минимум 0); против Power Field, Melta и Lance — только −1. Сохраняет Nimble (10) Кустодия без штрафа на тонкие манипуляции и без Чёрного Панциря.", description: "Броня/защитное снаряжение из книги «Книга Трона» [Имперское / Адептус Кустодес]. Показатели AP: Г:12 / Т:13 / Р:12 / Н:12. Бонус Силы: +20. Свойства: Sealed. Вес: 60 кг, R: 5. Особое: Аурамит: Pen атаки −2 (минимум 0); против Power Field, Melta и Lance — только −1." }),
  armor(CUS, "Доспех Аллари", { ap: [16,17,16,16], apSecond: [4,6,5,5], strength: 30, maxA: 45, weight: 900, r: 6,
    properties: ["hard", "heavy", "sealed"], auramite: true, ablative: 10, agPenalty: 15,
    special: "Аурамит: Pen атаки −2; против Power Field, Melta и Lance — только −1. Сверхброня (4/6/5/5), +10 аблативных Ран, Auto-Stabilized, Sturdy, −15 A; встроенный Наручный Гранатомёт «Баллистус».", description: "Броня/защитное снаряжение из книги «Книга Трона» [Имперское / Адептус Кустодес]. Показатели AP: Г:16 / Т:17 / Р:16 / Н:16. Макс. Ловкость: 45. Бонус Силы: +30. Свойства: Sealed, Hard. Вес: 900 кг, R: 6. Особое: Аурамит: Pen атаки −2; против Power Field, Melta и Lance — только −1. +10 аблативных Ран, −15 A." }),
  armor(OFF, "Синскин", { armorType: "mesh", ap: [4,4,4,4], weight: 1, r: 4,
    properties: ["soft", "sealed"],
    special: "+10 Stealth и Acrobatics. Не мешает захватам, борьбе и плаванию; подстраивается под Полиморфин Каллидус. Не является силовой бронёй и несовместим с другой бронёй.", description: "Живой мимикрирующий комбинезон. AP 4 во всех зонах, свойство Sealed. +10 к Stealth и Acrobatics. Не мешает Захватам, Борьбе и плаванию. Не совместим с другой бронёй." }),
  armor(AST, "Armour of Faith / Доспех Веры (Астартес)", { ap: [9,10,9,9], strength: 25, maxA: 100, weight: 210, r: 6,
    properties: ["gorget", "hard", "heavy", "sealed"], propRatings: { gorget: 6 },
    special: "Gorget (6), Hard, Heavy, Sealed, Sanctified (R † — реликвия Чемпиона Императора). Без веса и обременения с Чёрным Панцирем; встроенное силовое поле 1–35 / 1–05 при Cor ≤ 20.", description: "Gorget (6), Hard, Heavy, Sealed, Sanctified (R † — реликвия Чемпиона Императора). Без веса и обременения с Чёрным Панцирем; встроенное силовое поле 1–35 / 1–05 при Cor ≤ 20." }),
  armor(AM, "Ogryn Carapace / Карапакс Огрина", { armorType: "carapace", ap: [7,8,7,7], maxA: 40, weight: 40, r: 2,
    properties: ["hard", "heavy"],
    special: "Карапакс для Огринов (Hard, Heavy, Ogrynized): AP 7/8/7/7, Max. A 40.", description: "Карапакс для Огринов (Hard, Heavy, Ogrynized): AP 7/8/7/7, Max. A 40." })
];

const _IMPERIAL_GEAR = [
  gear("Чётки", 0, 0, "Раз за сцену владелец может перебросить проваленный тест против Страха (без плоского бонуса +10).", "mystic"),
  gear("Священный Текст", 1, 0, "+10 к Common Lore (Imperial Creed) и тестам Молитв Воодушевления (глава VI; не суммируется с Charm при Миссионерском Пути).", "mystic"),
  gear("Священное Писание", 1, 0, "+10 к Common Lore (Imperial Creed) и тестам Молитв Воодушевления (глава VI; не суммируется с Charm при Миссионерском Пути).", "mystic"),
  gear("Шлем-Череп", 3, 1, "Fear (1) против не-Астартес, +10 Intimidate. Союзники-Астартес в Командном Присутствии получают +5 против Страха.", "head"),
  gear("Значок Арбитра", 2, 0.1, "+10 к Давлению и Реквизиции в вертикали Адептус Арбитрес. Сопротивление арбитру с таким значком — бунт."),
  gear("Нейроповодок", 3, 0.5, "Связь с двумя Кибермастифами в радиусе 1 км. Без Элитного Архетипа Проводник Кибермастифов команды отдаются полудействием."),
  gear("Шоковые Наручники", 1, 1, "Скованный, пытающийся освободиться, получает 1d5 E (El) (игнорирует неметаллическую одежду на запястьях) и тест T+0 против Оглушения на 1 Раунд. Снять без ключа — Tech-Use−20."),
  gear("Инквизиторская Розетта", 6, 0, "Знак полномочий Инквизитора; эффекты определяются трейтом Инквизиторская Розетта.", "mystic"),
  gear("Инсигния Ордоса", 3, 0, "+10 к Реквизиции и Давлению внутри вертикали Ордоса; −10 Charm с гражданскими вне её."),
  gear("Servo-skull / Сервочереп", 2, 1, "Сервочереп-сопровождающий: передаёт изображение и звук, выполняет простые команды оператора."),
  gear("Robes / Роба", 0, 1, "Одежда имперского адепта, священнослужителя или псайкера."),
  gear("Ошейник Санкционирования", 2, 0, "Знак Схоластики Псайкана санкционированного псайкера.", "mystic"),
  gear("Униформа и Фуражка Комиссариата", 0, 0, "Полевое обмундирование и знаки различия комиссариата."),
  gear("Netspectre / Визор Нетспектр", 5, 0.5, "Храм Ванус (гл. VIII, стр. 203): тактический/ретинальный дисплей + фотовизор + интерфейс Инфоцитов; +10 Tech-Use, Security и Awareness против электронных угроз, камер и скрытых каналов; перехватывает вокс- и когитаторный трафик в 30 м.", "head"),
  gear("Infocytes / Колония Инфоцитов", 5, 0.5, "Храм Ванус (гл. VIII, стр. 203): 3 биомеханических дрона (Size −4, 1 Рана, AP 0, Hoverer (6), бесшумны, не занимают слоты Миньонов, не атакуют напрямую); вне архетипа Ванус с Нетспектром дают +10 к Tech-Use на взлом.", "misc"),
  gear("Lingua-Vox / Лингво-Вокс", 2, 0.3, "Экклезиархия (гл. VIII, стр. 204): +10 (+20 при Best.Q) к Linguistics для перевода известных языков; за 10 минут и тест Linguistics+0 анализирует незнакомую речь.", "misc"),
  gear("Data-Tiara / Дата-тиара", 3, 0.5, "Сороритас (гл. VIII, стр. 204): носимый без рук Cogitator (Good.Q); +10 к Scholastic Lore и Inquiry при работе в архивах.", "head"),
  gear("Cortex Controller / Контроллер Автоматонов", 4, 2, "Механикус (гл. VIII, стр. 204): управление автоматонами Легио Кибернетика в 100 м за Полудействие вместо Полного действия (требует Импланты Механикум или МИБ).", "misc")
];

export const IMPERIAL_WEAPONS = _IMPERIAL_WEAPONS;
export const IMPERIAL_ARMOR = _IMPERIAL_ARMOR;
export const IMPERIAL_GEAR = _IMPERIAL_GEAR;
