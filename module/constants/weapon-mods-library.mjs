// ════════════════════════════════════════════════════════════════════════
//  Модификации оружия (Warhammer DBC) — компендиум "weapon-mods".
//  Предметы weaponMod (category="ranged"). Установка не с оружием — Tech-Use+0
//  или Trade (Weaponsmith)+20. Числовые/свойственные эффекты применяются авто;
//  бесписочные — текстом.
// ════════════════════════════════════════════════════════════════════════

import { AEL_WMODS_EXT } from "./aeldari-gear-ext.mjs";
import { DEATH_CULT_WEAPON_MODS } from "./death-cult.mjs";

const IMG = "icons/svg/upgrade.svg";

function _normCondMod(c) {
  return {
    label: c.label || "",
    atk: c.atk || 0,
    dmg: c.dmg || 0,
    pen: c.pen || 0,
    dmgDice: c.dmgDice || 0,
    ...(c.painCost ? { painCost: Number(c.painCost) || 0 } : {}),
    ...(c.critBonus ? { critBonus: Number(c.critBonus) || 0 } : {}),
    ...(c.targetEvadeMod ? { targetEvadeMod: Number(c.targetEvadeMod) || 0 } : {}),
    ...(c.evadeCost ? { evadeCost: Number(c.evadeCost) || 0 } : {}),
    ...(c.penMult ? { penMult: Number(c.penMult) || 0 } : {}),
    ...(c.extraSwiftHit ? { extraSwiftHit: Number(c.extraSwiftHit) || 0 } : {}),
    ...(c.reliabilityMod ? { reliabilityMod: Number(c.reliabilityMod) || 0 } : {}),
    wp: (c.wp || []).map(p => (typeof p === "string"
      ? p
      : { key: p.key, rating: p.rating ?? 0, rating2: p.rating2 ?? 0 })),
    rm: [...(c.rm || [])],
    note: c.note || ""
  };
}

function WM(name, o) {
  const rawEff = o.effects || {};
  return {
    name, type: "weaponMod", img: IMG, folder: o.folder,
    // Родительский слой папок: «Стрелковое» по умолчанию, «Рукопашное» для melee.
    // parent: null → папка верхнего уровня (используется для «Щиты»).
    folderParent: o.parent === null ? undefined : (o.parent ?? "Стрелковое"),
    system: {
      description: o.desc || "", notes: "",
      book: o.book ?? "core",
      category: o.cat || "ranged", modGroup: o.group || "other",
      requirement: o.req ? `${o.req}. Установка: Tech-Use+0 или Trade (Weaponsmith)+20 (если не с оружием).`
                         : "Установка: Tech-Use+0 или Trade (Weaponsmith)+20 (если не с оружием).",
      installedOn: "", weight: o.w ?? 0, availability: o.r ?? 0, quality: "common",
      effects: {
        attackMod: 0, damageMod: 0, dmgDiceMod: 0, penMod: 0,
        rangeMod: 0, rangeMult: 1,
        clipMod: 0, clipMult: 1, clipSet: 0,
        rofSemiMod: 0, rofFullMod: 0, rofSemiSet: -1, rofFullSet: -1,
        reliabilityMod: 0, balanceMod: 0, balanceSet: "", penSet: 0,
        parryMod: 0, shieldApMod: 0, shieldBlastDouble: false,
        singleShotMod: 0, semiMod: 0, fullMod: 0, aimMod: 0, calledShotMod: 0,
        singleDmgMod: 0, semiDmgMod: 0, fullDmgMod: 0,
        reloadMod: 0, reloadMult: 1, pointBlankRange: 0,
        critFailMod: 0, critBonus: 0, targetEvadeMod: 0, shieldRatingPenalty: 0,
        damageTypeOverride: "", damageSubtype: "",
        weightPct: 0, addProps: [], removeProps: [], propDeltas: [],
        ...rawEff,
        condMods: (rawEff.condMods || []).map(_normCondMod)
      }
    }
  };
}

const F_MELEE = "Рукопашные"; const F_SIGHT = "Прицелы"; const F_FLEX = "Гибкость";
const F_OTHER = "Прочие"; const F_MAG = "Альтернативные магазины"; const F_AUTO = "Авто и Стаб";
const F_SHOT = "Дробовики"; const F_LAS = "Лаз Оружие"; const F_BOLT = "Болт оружие";
const F_PLASMA = "Плазменное оружие"; const F_MELTA = "Мельта оружие"; const F_FLAME = "Огнемёты";
const F_PAT = "Паттерны лазганов";
const REQ_PAT = "Лазпистолет, лазкарабин, лазган или лонглаз; паттерны между собой несовместимы";
const F_LAUNCH = "Ракетные установки"; const F_GREN = "Гранатомёты";

// ── Рукопашное оружие (родитель «Рукопашное») ──
const PAR_M = "Рукопашное";
const M_MAT = "Материалы"; const M_BLADE = "Клинки"; const M_BLUNT = "Дробящее";
const M_POLE = "Древковое"; const M_CHAIN = "Цепное"; const M_POWER = "Силовое";
const M_PSY = "Психосиловое"; const M_MISC = "Разное";
// ── Щиты (папка верхнего уровня «Щиты») ──
const F_SHIELD = "Щиты";

const _WEAPON_MODS_LIBRARY = [
  // ── Рукопашные ──
  WM("Штык", { folder: F_MELEE, group: "melee", r: -3, effects: { weightPct: 10 }, req: "Винтовка или длинная винтовка",
    desc: "Рукопашный профиль штыка (см. рукопашное оружие). Штык можно улучшать. Обычный штык с Mono — один предмет R−1." }),
  WM("Пилоштык", { folder: F_MELEE, group: "melee", r: 0, effects: { weightPct: 10 }, req: "Винтовка или длинная винтовка",
    desc: "Рукопашный профиль пилоштыка." }),
  WM("Силовой Штык", { folder: F_MELEE, group: "melee", r: 2, effects: { weightPct: 10 }, req: "Винтовка или длинная винтовка",
    desc: "Рукопашный профиль силового штыка." }),
  WM("Лезвия", { folder: F_MELEE, group: "melee", r: -3, effects: { weightPct: 10, addProps: [{ key: "hefty" }] }, req: "Любое, кроме метательного",
    desc: "Шипы и лезвия на корпусе: свойство Hefty (R)." }),
  WM("Шоковый Приклад", { folder: F_MELEE, group: "melee", r: 1, effects: { weightPct: 5, addProps: [{ key: "hefty" }], condMods: [{ label: "Удар прикладом (Шоковый)", wp: ["shocking"], note: "E(El)" }] }, req: "Винтовка или длинная винтовка",
    desc: "Шоковый приклад: свойство Hefty (E(El)); удары прикладом получают Shocking." }),

  // ── Прицелы ──
  WM("Оптический Прицел", { folder: F_SIGHT, group: "sights", r: -1, effects: { ignoreLongRangeAim: true, condMods: [{ label: "Прицеливание: игнор штрафов Дальней/Экстремальной" }] }, desc: "(Прицеливание) Нет штрафов на попадание с дальней и экстремальной дистанции." }),
  WM("Лазерный Прицел", { folder: F_SIGHT, group: "sights", r: 0, effects: { singleShotMod: 10 }, desc: "+10 на одиночные выстрелы. Точку лазера видно (Awareness−10), выдаёт стрелка." }),
  WM("Коллиматорный Прицел", { folder: F_SIGHT, group: "sights", r: 0, effects: { aimMod: 5 }, desc: "(Прицеливание) +5 на попадание." }),
  WM("Широкоугловой Прицел", { folder: F_SIGHT, group: "sights", r: 1, desc: "Сектор обстрела в Карауле до 180°." }),
  WM("Термальный Прицел", { folder: F_SIGHT, group: "sights", r: 1, effects: { ignoreDarknessAim: true, condMods: [{ label: "Прицеливание: игнор штрафов темноты/освещения" }] }, desc: "(Прицеливание) Игнор штрафов за плохое освещение; тепловое зрение." }),
  WM("Целеуказатель", { folder: F_SIGHT, group: "sights", r: 1, effects: { semiMod: 5, fullMod: 10 }, desc: "+5 на короткие очереди, +10 на длинные. Требует ретинальный дисплей/бионический глаз/MIU." }),
  WM("Джинн-Прицел", { folder: F_SIGHT, group: "sights", r: 2, effects: { ignoreLongRangeAim: true, ignoreSmokeAim: true, condMods: [{ label: "Прицеливание: игнор Дальней/Экстр. и дыма/тумана" }] }, desc: "(Прицеливание) Нет штрафов на дальней/экстремальной; подсвечивает силуэты в дыму/тумане (кроме Завесовой Бомбы)." }),
  WM("Предсказатель Движения", { folder: F_SIGHT, group: "sights", r: 2, effects: { ignoreSpeedAim: true, condMods: [{ label: "Прицеливание: игнор штрафов за скорость и высоту цели" }] }, desc: "(Прицеливание) Игнор штрафов за скорость и высоту цели." }),
  WM("Прицел Окулюс", { folder: F_SIGHT, group: "sights", r: 2, effects: { calledShotMod: 10, condMods: [{ label: "Избирательный по цели в укрытии (ещё +10)", atk: 10 }] }, desc: "Штрафы на Избирательные выстрелы −10 (−20, если цель в укрытии)." }),
  WM("Омни-Прицел", { folder: F_SIGHT, group: "sights", r: 4, effects: { removeProps: ["inaccurate"], singleShotMod: 10, aimMod: 5, semiMod: 5, fullMod: 10, calledShotMod: 10, ignoreLongRangeAim: true, ignoreDarknessAim: true, ignoreSmokeAim: true, ignoreSpeedAim: true, condMods: [{ label: "Избирательный в укрытии (+10) / игнор дальн., света, дыма, скорости", atk: 10 }] }, desc: "Комбинирует все прицелы. Теряет Inaccurate (в т.ч. от наручной/наплечной установки). Требует ретинальный дисплей/бионический глаз; позволяет стрелять из укрытия не высовываясь." }),

  // ── Гибкость ──
  WM("Маг Зажимы", { folder: F_FLEX, group: "flexibility", r: -1, effects: { weightPct: 10 }, req: "Любое",
    desc: "Феромагнитные полосы: −20 на отрывание от магнитного замка; делает оружие совместимым с магнитными замками." }),
  WM("Компактное", { folder: F_FLEX, group: "flexibility", r: -1, effects: { rangeMult: 0.5, clipMult: 0.5, damageMod: -1, weightPct: -50, addProps: [{ key: "compact" }] }, req: "Пистолет/винтовка, не экзотическое, без Ammo Selector/Combi",
    desc: "Rng и Clip −50%, Dmg −1, меньше на 1 клетку разгрузки, легче спрятать." }),
  WM("Пистолетная Рукоятка", { folder: F_FLEX, group: "flexibility", r: -1, effects: { condMods: [{ label: "Стрельба с одной руки (Rng ×½)", note: "Дальность вдвое" }] }, req: "Винтовка",
    desc: "Стрельба одной рукой, но Rng ×½ при стрельбе с одной руки." }),
  WM("Вторичная Рукоятка", { folder: F_FLEX, group: "flexibility", r: -1, effects: { condMods: [{ label: "От бедра без Прицеливания: корот. очередь (+5)", atk: 5 }, { label: "От бедра без Прицеливания: длин. очередь (+10)", atk: 10 }, { label: "Подавление от бедра (+15)", atk: 15 }] }, req: "Винтовка или длинная винтовка",
    desc: "Стрельба от бедра без Прицеливания: +5 короткие очереди, +10 длинные, +15 на подавление. Не работает одной рукой." }),
  WM("Буллпап", { folder: F_FLEX, group: "flexibility", r: 0, effects: { weightPct: -10, addProps: [{ key: "carbine" }] }, req: "Винтовка",
    desc: "Свойство Carbine, но Chamber In, Field Assembly и Rapid Reload не работают." }),
  WM("Комби", { folder: F_FLEX, group: "flexibility", r: 0, req: "Винтовка или длинная винтовка",
    desc: "Крепление под комби-подствольник (другое оружие со свойством Combi): стрельба профилем любого (не обоих сразу). Подствольник добывается отдельно." }),
  WM("Селектор Патронов", { folder: F_FLEX, group: "flexibility", r: 1, effects: { weightPct: 5 }, req: "SP/Bolt/Огнемёт, не револьвер",
    desc: "До 3 магазинов одновременно, переключение свободным действием. Зеркальные барабаны — только в крайние слоты, ленты/спиральные — только в центральный." }),
  WM("Наручное", { folder: F_FLEX, group: "flexibility", r: 2, effects: { removeProps: ["accurate", "precise"], addProps: [{ key: "inaccurate" }, { key: "wrist" }] }, req: "Пистолет/винтовка + Compact или комби-подствольник",
    desc: "Установка на предплечье (жест/MIU/системы брони): свойства Inaccurate и Wrist, теряет Accurate и Precise." }),
  WM("Наплечное", { folder: F_FLEX, group: "flexibility", r: 3, effects: { removeProps: ["accurate", "precise"], addProps: [{ key: "inaccurate" }, { key: "independent" }], reloadMult: 2 }, req: "Пистолет/винтовка + Compact или комби-подствольник",
    desc: "Заплечная турель, следит за глазами (ретинальный дисплей/бионический глаз/MIU): Inaccurate и Independent, теряет Accurate/Precise, ×2 Rld (до 10)." }),
  WM("Суспензоры", { folder: F_FLEX, group: "flexibility", r: 4, effects: { weightPct: -50, removeProps: ["recoil"], addProps: [{ key: "gyroStabilized" }] }, req: "Любое",
    desc: "Археотех-антигравобвеска: вес −50%, свойство Gyro-Stabilized, теряет Recoil. Legion/Ogrynized — нет штрафов за недостаток S.b." }),

  // ── Прочие ──
  WM("Глушитель", { folder: F_OTHER, group: "other", r: -3, req: "SP/Bolt, не тяжёлое, не дробовик",
    desc: "Громкость выстрела с оглушительной до просто громкой." }),
  WM("Тактический Фонарь", { folder: F_OTHER, group: "other", r: -3, effects: { condMods: [{ label: "В упор/короткую без Прицеливания (+10)", atk: 10 }] }, req: "Пистолет/винтовка/длинная винтовка",
    desc: "Подсвечивает цель (лишает преимуществ темноты, но выдаёт стрелка): +10 на выстрелы в упор/короткую без Прицеливания." }),
  WM("Рельсы", { folder: F_OTHER, group: "other", w: 0.5, r: -2, req: "Тяжёлое оружие",
    desc: "Рельсы со скользящим креплением: брать оружие с разгрузки/спины как с просто неудобной (а не очень неудобной)." }),
  WM("Бипод", { folder: F_OTHER, group: "other", w: 2, r: -1, effects: { condMods: [{ label: "Лёжа с закреплением (+10)", atk: 10 }] }, req: "Не пистолет",
    desc: "Закрепить оружие без укрытия. Лёжа с закреплением: +10 на выстрелы, но сектор обстрела ±15°." }),
  WM("Трипод", { folder: F_OTHER, group: "other", w: 4, r: -1, req: "Не пистолет",
    desc: "Закрепить без укрытия с поворотом 360° (по 90°/Ход)." }),
  WM("Лафет", { folder: F_OTHER, group: "other", w: 6, r: -1, req: "Тяжёлое оружие",
    desc: "Перемещение весом Толкания (нельзя Бежать). Перманентно Закреплён; поворот 45°/Ход." }),
  WM("Цепь", { folder: F_OTHER, group: "other", r: 0, req: "Не тяжёлое",
    desc: "Оружие на цепи к броне: уронённое повисает, а не падает; висит на Неудобной разгрузке." }),
  WM("Персональный Хват", { folder: F_OTHER, group: "other", r: 0, effects: { attackMod: 5, condMods: [{ label: "Чужой владелец (−10 к +5 = −5)", atk: -10 }] }, req: "Любое, не наручное/наплечное",
    desc: "+5 на BS/WS с этим оружием для владельца (под кого подстроено), −5 для других." }),
  WM("Укреплённое", { folder: F_OTHER, group: "other", r: 1, effects: { addProps: [{ key: "reinforced" }] }, req: "Любое",
    desc: "Адамантиевые кожухи: свойство Reinforced." }),
  WM("Огонь с Плеча", { folder: F_OTHER, group: "other", r: 1, req: "Тяжёлое оружие",
    desc: "Можно Закрепить «с плеча», но нельзя на укрытие/бипод/трипод/лафет." }),
  WM("Порты Авточувств", { folder: F_OTHER, group: "other", r: 2, effects: { sightsWithoutAim: true }, req: "Любое",
    desc: "Подключение к наручу силовой брони (полное действие): фид прицелов на ретинальный дисплей авточувств — бонусы прицелов без Прицеливания и стрельба из укрытия не высовываясь." }),
  WM("Когнис Пробуждение", { folder: F_OTHER, group: "other", r: 2, effects: { addProps: [{ key: "cognis" }] }, req: "Любое",
    desc: "Сенсоры, контрольные цепи, разъёмы Электро-Графтов: свойство Cognis; оградить от непосвящённых." }),
  WM("Гено-Кодированное", { folder: F_OTHER, group: "other", r: 5, req: "Любое",
    desc: "Считывает генетику владельца: работает только в его руках." }),

  // ── Альтернативные магазины ──
  WM("Дуплюс", { folder: F_MAG, group: "altMag", r: -3, effects: { reloadMult: 0.5 }, req: "Любое с выкидным магазином",
    desc: "Два связанных магазина: первая перезарядка Rld ×½ (переворот связки)." }),
  WM("Лента", { folder: F_MAG, group: "altMag", r: -1, effects: { clipSet: 100, rofFullMod: 2, reliabilityMod: -1 }, req: "SP/Bolt с выкидным магазином",
    desc: "Патронная лента: Clip до 100, Надёжность −1; способное на длинную очередь — +0/0/2 RoF; способное только на короткую — получает длинную = короткая +2. С ящиком (+5% веса) или без (−10 если лента длинная)." }),
  WM("Увеличенный Магазин", { folder: F_MAG, group: "altMag", r: 0, effects: { clipMult: 1.25 }, req: "Любое",
    desc: "Слегка увеличенный рожок или батарея, раздутый бак, и т.п. Увеличивает Clip на 25% (окр.▼). Требование: Любое." }),
  WM("Барабанный Магазин", { folder: F_MAG, group: "altMag", r: 0, effects: { clipMult: 2, reloadMod: 1 }, req: "SP/Bolt с выкидным магазином",
    desc: "Крупный барабанный магазин, более вместительный, но и более сложный в замене и перезарядке. Увеличивает Clip вдвое и Rld на 1. Требование: SP или Bolt оружие с выкидным магазином." }),
  WM("Зеркальный Барабан", { folder: F_MAG, group: "altMag", r: 1, effects: { clipMult: 2, reloadMod: 1 }, req: "SP/Bolt с выкидным магазином",
    desc: "Пара барабанов (крайние слоты Селектора): Clip ×2, Rld +1." }),
  WM("Ранцевое Питание", { folder: F_MAG, group: "altMag", r: 1, w: 15, effects: { reliabilityMod: -1, rofFullMod: 2 }, req: "Любое с выкидным магазином",
    desc: "Тяжёлый ранец с подачей по ленте (как обычная лента для SP/Bolt). Нет Quick Draw. До 2 оружий с одним боеприпасом. Несовместим с другими ранцами. Вместимость см. справочник." }),
  WM("Спиральный Магазин", { folder: F_MAG, group: "altMag", r: 2, effects: { clipMult: 2, reliabilityMod: 1 }, req: "SP/Bolt с выкидным магазином",
    desc: "Трубчатый магазин вдоль ствола: Clip ×2, Надёжность +1. Не ставится в оружие с комби-подствольником (но на сам магазин можно)." }),
  WM("Лёгкое Ранцевое Питание", { folder: F_MAG, group: "altMag", r: 2, w: 10, req: "Любое с выкидным магазином",
    desc: "Облегчённый ранец на пояснице с суспензорами (не конфликтует с другими ранцами). Вмещает вдвое меньше обычного. Нет Quick Draw." }),

  // ── Авто и Стаб ──
  WM("Гильзоловка", { folder: F_AUTO, group: "autoStab", r: -1, req: "Авто и Стаб оружие",
    desc: "Контейнер на ствол ловит гильзы (~1 магазин); переполнен — лишние наружу. Меняется как магазин (Rld)." }),
  WM("Дымовой Скруббер", { folder: F_AUTO, group: "autoStab", r: 0, req: "Авто и Стаб оружие",
    desc: "Нет порохового дыма, выдающего по запаху." }),
  WM("Угловой Ствол", { folder: F_AUTO, group: "autoStab", r: 1, effects: { reliabilityMod: -1 }, req: "Авто и Стаб оружие, винтовка, не карабин",
    desc: "Изгибающийся ствол: стрельба из-за угла, высунув лишь ствол (−1 Надёжность), с прицелом-перископом при Прицеливании. Сгибание/выпрямление — полудействие." }),
  WM("Кольцевой Ускоритель", { folder: F_AUTO, group: "autoStab", r: 2, effects: { singleDmgMod: 3, semiDmgMod: 2, fullDmgMod: 1 }, req: "Авто и Стаб оружие, не пистолет",
    desc: "Магнитные кольца вдоль ствола: +3/+2/+1 Dmg для одиночных/коротких/длинных очередей." }),

  // ── Дробовики ──
  WM("Парадокс", { folder: F_SHOT, group: "shotgun", r: -2, effects: { reliabilityMod: -1, pointBlankRange: 5 }, req: "Дробовик",
    desc: "Дистанция в Упор до 5 м, но −1 Надёжность. Снять/надеть за полное действие." }),
  WM("Болтерный Патронник", { folder: F_SHOT, group: "shotgun", r: 0, effects: { condMods: [{ label: "Заряжены болты (+2 Dmg, +4 Pen, Tearing, −Scatter)", dmg: 2, pen: 4, wp: ["tearing"], rm: ["scatter"] }] }, req: "Дробовик",
    desc: "Можно заряжать болты (за действие/полудействие с Rapid Reload/своб. с Chamber In): +2 Dmg, +4 Pen, Tearing, но теряет Scatter." }),
  WM("Векторная Отдача", { folder: F_SHOT, group: "shotgun", r: 2, effects: { condMods: [{ label: "Короткая/в Упор: Уклонение цели стоит 2 СУ за попадание", evadeCost: 2, note: "2 СУ на уклонение" }] }, req: "Дробовик",
    desc: "На Короткой/в Упор цель тратит по 2 СУ (вместо 1) на Уклонение от этого оружия (или по 3 вместо 2 с остаточных)." }),
  WM("Вольтаический Зарядник", { folder: F_SHOT, group: "shotgun", r: 2, effects: { addProps: [{ key: "shocking" }], condMods: [{ label: "Против Machine/техники (+1d10 Dmg)", dmgDice: 1 }] }, req: "Дробовик",
    desc: "Свойство Shocking и +1d10 Dmg против Machine/техники. Не работает с боеприпасами, убирающими Scatter." }),

  // ── Лаз Оружие ──
  WM("Инфракрасное", { folder: F_LAS, group: "las", r: -2, effects: { condMods: [{ label: "Вкл.: скрытый луч (½ урона на Дальней/Экстр.)" }] }, req: "Las оружие, не тяжёлое",
    desc: "Лазеры невидимы в видимом спектре (видны на тепловизорах), нет трассеров, но на дальней/экстремальной урон ×½. Вкл/выкл своб. действием." }),
  WM("Ионный Предзарядник", { folder: F_LAS, group: "las", r: -1, effects: { damageMod: -2 }, req: "Las оружие, не тяжёлое",
    desc: "Бесшумный выстрел, но −2 Dmg. Вкл/выкл своб. действием." }),
  WM("Коллиматоры", { folder: F_LAS, group: "las", r: 0, effects: { condMods: [{ label: "Без движения + Одиночный (Twin-Linked)", wp: ["twinLinked"] }] }, req: "Las оружие, кроме тяжёлого",
    desc: "В Ход без движений — свойство Twin-Linked, но только на одиночные выстрелы." }),
  WM("Настройка Мощности", { folder: F_LAS, group: "las", r: 0, effects: { condMods: [{ label: "Режим Усиления (+1 Dmg, +1 Pen, −1 Над., Surge 2)", dmg: 1, pen: 1, wp: [{ key: "surge", rating: 2 }] }, { label: "Режим Перегрузки (+2 Dmg, +2 Pen, −2 Над., Surge 4)", dmg: 2, pen: 2, wp: [{ key: "surge", rating: 4 }] }] }, req: "Las оружие, кроме тяжёлого",
    desc: "Режимы (своб. действием): Усиление — Dmg+1, Pen+1, Надёжность−1, Surge (2); Перегрузка — Dmg+2, Pen+2, Надёжность−2, Surge (4)." }),
  WM("Бласт Модуль", { folder: F_LAS, group: "las", r: 1, effects: { condMods: [{ label: "Бласт-режим (+1d10+1 Dmg, +2 Pen, −50% Rng, Overheats, Surge 2)", dmg: 1, dmgDice: 1, pen: 2, wp: ["overheats", { key: "surge", rating: 2 }] }] }, req: "Las оружие, кроме тяжёлого и бласт-пистолета",
    desc: "Режим: −50% Rng, +1d10+1 Dmg, +2 Pen, Overheats, Surge (2), Twin-Linked (без +попадания). Каждая атака −1 Надёжность до починки; при −1 режим недоступен (Заклинивает)." }),
  WM("Откалиброванные Эмиттеры", { folder: F_LAS, group: "las", r: 1, effects: { condMods: [{ label: "Экстремальный урон → Flame", wp: ["flame"] }] }, req: "Las оружие",
    desc: "При Экстремальном Уроне — свойство Flame (поджог одежды/раскал брони, тушится как Горение)." }),
  WM("Триангуляционная Матрица", { folder: F_LAS, group: "las", r: 2, effects: { condMods: [{ label: "Без движения с начала Хода (+10)", atk: 10 }, { label: "Без движения с начала прошлого Хода (+20)", atk: 20 }] }, req: "Las оружие",
    desc: "+10 на попадание, если не было Движений (вкл. Уклонений) с начала Хода (+20 — с начала прошлого Хода)." }),

  // ── Болт оружие ──
  WM("Вторичные Триггеры", { folder: F_BOLT, group: "bolt", r: 0, effects: { condMods: [{ label: "Низкотехнологичный режим (одиночные, −1 Над.)" }] }, req: "Bolt оружие с режимом одиночных",
    desc: "Можно использовать как Низкотехнологичное (только одиночные), −1 Надёжность при этом." }),
  WM("Ближний Предподжигатель", { folder: F_BOLT, group: "bolt", r: 1, effects: { pointBlankRange: 5 }, req: "Bolt оружие",
    desc: "Дистанция в Упор до 5 м. Предмет категории «weaponMod» из книги «DoomBC Core» [Болт оружие](Редкость R: 1)." }),
  WM("Скорострельный Модуль", { folder: F_BOLT, group: "bolt", r: 2, effects: { rofFullSet: 6 }, req: "Bolt оружие, винтовка",
    desc: "Режим длинной очереди RoF 6, но требует Закрепления на укрытии/биподе/триподе (даже с Bulging Biceps)." }),
  WM("Инжектор Зарядов", { folder: F_BOLT, group: "bolt", r: 2, effects: { condMods: [{ label: "Болт с X уроном: Короткая (+2 Dmg)", dmg: 2 }, { label: "Болт с X уроном: в Упор/рукоп. (+3 Dmg)", dmg: 3 }] }, req: "Bolt оружие",
    desc: "На Короткой +2 Dmg, в Упор/рукопашной +3 Dmg — только для болтов с X Dmg." }),

  // ── Плазменное ──
  WM("Выгорающий Тепловой Банк", { folder: F_PLASMA, group: "plasma", r: 1, req: "Plasma оружие",
    desc: "При перегреве не наносит урон персонажу, а центрирует на нём Smoke (4); модификация уничтожается, Надёжность −1 до ремонта." }),
  WM("Откладывающий Тепловой Банк", { folder: F_PLASMA, group: "plasma", r: 2, req: "Plasma оружие",
    desc: "При перегреве можно Реакцией выпустить оружие (без урона), но оно 1d5+1 Раундов не стреляет и наносит 2d10 E(Fl) при касании. Комби-подствольник — Клинит основное оружие." }),
  WM("Критический Накопитель", { folder: F_PLASMA, group: "plasma", r: 3, effects: { condMods: [{ label: "Отложенный Перегрев (+1d10 Dmg, авто-перегрев)", dmgDice: 1 }] }, req: "Plasma оружие",
    desc: "Реакцией отложить Перегрев до следующего выстрела: тот +1d10 Dmg, авто-перегрев и поломка до ремонта. Не выстрелить за 2 Раунда — взрыв Blast (3/+2), +1d10 Dmg." }),
  WM("Реактор Модели Риза", { folder: F_PLASMA, group: "plasma", r: 4, effects: { removeProps: ["overheats"] }, req: "Plasma оружие, не тяжёлое",
    desc: "Теряет Overheats и не получает Recharge в режиме Maximal." }),

  // ── Мельта оружие ──
  WM("Снятый Противовспышковый Щит", { folder: F_MELTA, group: "melta", r: 0, effects: { targetEvadeMod: -20 }, req: "Melta оружие",
    desc: "−20 на все Избегания против этого оружия, но сразу после выстрела стрелок — попадание Blinding (2) (авточувства/фотовизоры снижают до Blinding (−1))." }),
  WM("Модуль Возгорания", { folder: F_MELTA, group: "melta", r: 2, effects: { condMods: [{ label: "Режим Возгорания (−50% Rng, Flame, Maximal, Overheats)", wp: ["flame", "maximal", "overheats"] }] }, req: "Melta оружие",
    desc: "Режим: −50% Rng, свойства Flame, Maximal, Overheats." }),
  WM("Модуль Распыления", { folder: F_MELTA, group: "melta", r: 2, effects: { condMods: [{ label: "Режим Распыления (Rng 10 м, −1d10, ½ Pen, Spray)", dmgDice: -1, penMult: 0.5, wp: ["spray"] }] }, req: "Melta оружие, не тяжёлое",
    desc: "Режим: Rng 10 м, −1 кубик урона, ½ Pen, свойство Spray." }),

  // ── Огнемёты ──
  WM("Термальный Модуль", { folder: F_FLAME, group: "flamer", r: 0, req: "Flame оружие",
    desc: "Режим: 1 Dmg, Pen 0, теряет Flame и Linger, не тратит топливо. Только для топлива E(Fl). Для безопасного извлечения опутанных паутиной." }),
  WM("Алхим-Укрепление", { folder: F_FLAME, group: "flamer", r: 1, req: "Flame оружие",
    desc: "Игнор уменьшения Надёжности от Токс Спрэя." }),
  WM("Вспышковый Модуль", { folder: F_FLAME, group: "flamer", r: 2, effects: { condMods: [{ label: "Воздушный взрыв (+1d10 Dmg, −Flame/−Linger)", dmgDice: 1, rm: ["flame", "linger"] }, { label: "Против Swarm (ещё +1d10 Dmg)", dmgDice: 1 }] }, req: "Flame оружие",
    desc: "Режим воздушного взрыва: теряет Flame и Linger, +1d10 Dmg (+1d10 по Swarm). После — сменить бак (Rld 2, R0). Только для топлива E(Fl)." }),

  // ── Ракетные установки ──
  WM("Выхлопной Тормоз", { folder: F_LAUNCH, group: "launcher", r: 1, effects: { condMods: [{ label: "Выхлоп вокруг себя (−1 Над., Smoke 1 на стрелке)" }] }, req: "Ракетная Установка",
    desc: "При пуске можно направить выхлоп вокруг себя: −1 Надёжность, на стрелке Smoke (1)." }),
  WM("Лаз-Трекер", { folder: F_LAUNCH, group: "launcher", w: 1, r: 1, req: "Ракетная Установка",
    desc: "Лазерное наведение: ракеты с лаз-наведением (+1 R) после Прицеливания — Переброс успешных Избеганий (или Помеха для Размера 2+), игнор контрмер техники." }),
  WM("Ракетный Барабан", { folder: F_LAUNCH, group: "launcher", w: 5, r: 1, effects: { clipSet: 3, addProps: [{ key: "revolver" }] }, req: "Ракетная Установка с Clip 1",
    desc: "Барабан на 3 ракеты: Clip 3, свойство Revolver, но Перезарядка — 1 ракета; Rapid Reload — только на первую Перезарядку в Раунд." }),
  WM("Инжектор Запала Безопасности", { folder: F_LAUNCH, group: "launcher", w: 1, r: 2, req: "Ракетная Установка",
    desc: "После Прицеливания задать мин/макс дальность: ближе мин — не детонирует (1d10+3 I(Cr), Primitive); дальше макс — авто-детонация через 1d5 м." }),

  // ── Гранатомёты ──
  WM("Инжектор Запала Безопасности (гранатомёт)", { folder: F_GREN, group: "grenade", w: 1, r: 2, req: "Гранатомёт",
    desc: "После Прицеливания задать мин/макс дальность: ближе мин — не детонирует (1d10−1 I(Cr), Primitive); дальше макс — авто-детонация через 1d5 м." }),
  WM("Рикошетный Модуль", { folder: F_GREN, group: "grenade", w: 1, r: 2, req: "Гранатомёт",
    desc: "Детонация после 1–2 рикошетов; Таланты Grenade Cooking и Grenadier работают как при метании гранаты." }),

  // ════════════ РУКОПАШНОЕ ОРУЖИЕ ════════════
  // ── Материалы (бонусы от материалов НЕ складываются — берётся наибольший) ──
  WM("Усиленное", { folder: M_MAT, parent: PAR_M, cat: "melee", group: "materials", r: -1, req: "Примитивное/силовое оружие или примитивный щит", effects: { damageMod: 1, shieldApMod: 1, removeProps: ["primitive"] },
    desc: "Ударные поверхности укреплены пласталью/керамитом: +1 Dmg и теряет Primitive на всех профилях I(Cr) с Primitive, кроме Посоха. Щиты также +1 AP. Бонусы материалов не складываются." }),
  WM("Твёрдое Дерево", { folder: M_MAT, parent: PAR_M, cat: "melee", group: "materials", r: -1, req: "Древковое оружие", effects: { damageMod: 1, removeProps: ["primitive"] },
    desc: "Древко из редких прочных сортов дерева: +1 Dmg и теряет Primitive на профиле Посоха. Бонусы материалов не складываются." }),
  WM("Mono / Монозаточка", { folder: M_MAT, parent: PAR_M, cat: "melee", group: "materials", r: 0, req: "Примитивное или силовое оружие", effects: { penMod: 2, removeProps: ["primitive"] },
    desc: "Мономолекулярно заточенное пластальное лезвие: +2 Pen и теряет Primitive на всех профилях R с Primitive. Бонусы материалов не складываются." }),
  WM("Адамантиевая Оболочка", { folder: M_MAT, parent: PAR_M, cat: "melee", group: "materials", r: 1, req: "Любое", effects: { addProps: [{ key: "reinforced" }] },
    desc: "Напыление чистого адамантия: свойство Reinforced. Можно нанести на естественное оружие (Natural Weapons), но слой сходит через 1d10+1 месяцев (бросок при применении). Бонусы материалов не складываются." }),
  WM("Странствующее Дерево", { folder: M_MAT, parent: PAR_M, cat: "melee", group: "materials", r: 1, req: "Древковое оружие", effects: { damageMod: 2, addProps: [{ key: "reinforced" }], removeProps: ["primitive"] },
    desc: "Сверхпрочная древесина почти вымершего Странствующего Дерева: +2 Dmg, теряет Primitive и получает Reinforced на профиле Посоха. Бонусы материалов не складываются." }),
  WM("Латейская Сталь", { folder: M_MAT, parent: PAR_M, cat: "melee", group: "materials", r: 2, req: "Примитивное или силовое оружие", effects: { damageMod: 2, penMod: 3, addProps: [{ key: "reinforced" }], removeProps: ["primitive"] },
    desc: "Сплав стали и адамантия, отлитый в сверхгравитации: +2 Dmg, +3 Pen, теряет Primitive и получает Reinforced на всех профилях лезвий. Несовместимо с Укреплённой Трансталью. Бонусы материалов не складываются." }),
  WM("Латейские Зубья", { folder: M_MAT, parent: PAR_M, cat: "melee", group: "materials", r: 2, req: "Цепное оружие", effects: { damageMod: 2, penMod: 1, addProps: [{ key: "reinforced" }] },
    desc: "Зубья из латейской стали: +2 Dmg, +1 Pen и Reinforced на всех профилях лезвий. Бонусы материалов не складываются." }),
  WM("Телдритовый Сердечник", { folder: M_MAT, parent: PAR_M, cat: "melee", group: "materials", r: 2, req: "Примитивное/силовое оружие или щит", effects: { damageMod: 4, propDeltas: [{ key: "concussive", delta: 1 }] },
    desc: "Адамантиевая трубка с жидким телдритом (аномальный рост инерции со скоростью): +4 Dmg и +1 к рейтингу Concussive (если есть) на профилях бойков и посоха. Щит — +30 на все тесты S с щитом (напр. против Overpower). Бонусы материалов не складываются." }),
  WM("Укреплённая Трансталь", { folder: M_MAT, parent: PAR_M, cat: "melee", group: "materials", r: 3, req: "Любое, кроме цепного. Несовместимо с Латейской Сталью", effects: { addProps: [{ key: "reinforced" }], targetEvadeMod: -20 },
    desc: "Прозрачная трансталь + эмиттер экзотических полей (металл невидим в видимом спектре): Reinforced. Уклонения от лезвий и бойков (но не древков/рукоятей) получают −20, если цель не засекает оружие иными чувствами (тепловидение и пр.); для психосилового −10, для включённого силового — 0. Невидимые клинки дают нарративное преимущество (топор и молот неразличимы)." }),
  WM("Зубья Кракена", { folder: M_MAT, parent: PAR_M, cat: "melee", group: "materials", r: 4, req: "Цепное оружие", effects: { damageMod: 4, penMod: 3, addProps: [{ key: "reinforced" }] },
    desc: "Зубы легендарного подводного хищника Фенриса: +4 Dmg, +3 Pen и Reinforced на всех профилях со свойством Tearing. Бонусы материалов не складываются." }),

  // ── Клинки ──
  WM("Гарда-Молот", { folder: M_BLADE, parent: PAR_M, cat: "melee", group: "blades", r: -1, req: "Меч",
    desc: "Одна гарда — клюв, вторая — боёк молота. В Хвате Мордхау меч используется как Боевой Молот вместо Булавы." }),
  WM("Дуэльная Рукоятка", { folder: M_BLADE, parent: PAR_M, cat: "melee", group: "blades", r: 0, req: "Меч или нож", effects: { parryMod: 5 },
    desc: "Рукоятка под руку владельца: +5 на Парирование этим оружием только для персонажа, под которого настроена." }),
  WM("Ядовитый Желоб", { folder: M_BLADE, parent: PAR_M, cat: "melee", group: "blades", r: 0, req: "Не силовое и не цепное оружие", effects: { addProps: [{ key: "toxic", rating: 0 }] },
    desc: "Желоб вдоль клинка с ядом из рукояти: профили R получают Toxic (0). Яд заменяем (контейнер на 10 зарядов, перезарядка как оружие с Rld 1)." }),
  WM("Клинколомы", { folder: M_BLADE, parent: PAR_M, cat: "melee", group: "blades", r: 1, req: "Меч или нож",
    desc: "Углубления ловят вражеский клинок: после успешного Парирования клинковой атаки можно потратить 2 оставшихся Успеха, чтобы свободным действием провести Обезоруживание (требует одноимённого Таланта)." }),
  WM("Ядовитый Клинок", { folder: M_BLADE, parent: PAR_M, cat: "melee", group: "blades", r: 1, req: "Клинковое оружие", effects: { addProps: [{ key: "toxic", rating: 0 }] },
    desc: "Сам материал клинка ядовит: профили лезвий и острий получают Toxic (0), даже если наносят не R урон." }),
  WM("Ствол-рукоятка", { folder: M_BLADE, parent: PAR_M, cat: "melee", group: "blades", r: 2, req: "Нож или меч",
    desc: "В рукоятке спрятан однозарядный пистолет (любой с модификацией Компактное): теряет Accurate, получает Inaccurate, Rld ×2 (макс 10), Clip 1. Стрелять только в Обратном Хвате. Легион-оружие принимает не-Легион пистолет, но не наоборот. Пистолет добывается отдельно." }),

  // ── Дробящее ──
  WM("Пернатое/Шипованное", { folder: M_BLUNT, parent: PAR_M, cat: "melee", group: "bludgeon", r: -2, req: "Булава, молот или кистень", effects: { condMods: [{ label: "По цели в жёсткой броне (+5)", atk: 5 }] },
    desc: "Рёбра и шипы на бойке цепляют жёсткую броню: +5 на попадание профилями булавы/молота/кистеня по противникам в жёсткой броне." }),
  WM("Кадило", { folder: M_BLUNT, parent: PAR_M, cat: "melee", group: "bludgeon", r: -1, req: "Булава, молот или кистень",
    desc: "Встроенное кадило: при каждой атаке (даже промахе) цель и атакующий получают попадание газом/дымом из бака (20 зарядов)." }),

  // ── Древковое ──
  WM("Шоковый Набалдашник", { folder: M_POLE, parent: PAR_M, cat: "melee", group: "polearm", r: 1, req: "Древковое оружие", effects: { addProps: [{ key: "shocking" }], removeProps: ["primitive"] },
    desc: "Шоковый конденсатор на тупом конце: свойство Shocking и теряет Primitive на профиле Посоха." }),
  WM("Древкопушка", { folder: M_POLE, parent: PAR_M, cat: "melee", group: "polearm", r: 2, req: "Древковое оружие", effects: { condMods: [{ label: "Винтовка без Combi (−1 Баланс)", note: "Баланс −1" }] },
    desc: "Интегрированное стрелковое оружие (любая винтовка/пистолет): теряет Accurate, получает Inaccurate, Rld ×2 (макс 10). Винтовка без Combi снижает Баланс на 1. Считается штыком для Bayonet Charge. Легион-оружие принимает не-Легион без штрафа, но не наоборот. Стрелковое добывается отдельно." }),

  // ── Цепное оружие ──
  WM("Открытый Механизм", { folder: M_CHAIN, parent: PAR_M, cat: "melee", group: "chain", r: 0, req: "Цепное оружие", effects: { critFailMod: -5, extraSwiftHit: 1 },
    desc: "Кожухи сняты со всей цепи: +1 попадание на успешных Быстрых и Молниеносных атаках, но Предел Критических Провалов −5 (обычно 91+). Power Field уничтожает оружие без броска, если у него нет Reinforced." }),
  WM("Коготь Корвус", { folder: M_CHAIN, parent: PAR_M, cat: "melee", group: "chain", r: 1, req: "Цепной меч, нож, глефа или копьё", effects: { condMods: [{ label: "Выпад (−10 WS, −Tearing)", atk: -10, rm: ["tearing"] }] },
    desc: "Заострённый крюк-коготь на острие: профили меча/ножа/глефы/копья могут использоваться для Захвата и Повалить, но −10 на Выпад этими профилями и теряют Tearing для этого приёма." }),
  WM("Двойная Цепь", { folder: M_CHAIN, parent: PAR_M, cat: "melee", group: "chain", r: 1, req: "Цепное оружие", effects: { weightPct: 20, balanceMod: -1, addProps: [{ key: "extreme", rating: 9, rating2: -1 }] },
    desc: "Две встречно направленные цепи: вес +20%, Баланс −1, но свойство Extreme (9/−1) на всех профилях с Tearing и не уменьшает S.b в расчёте урона от приёма Пила." }),
  WM("Трещотка", { folder: M_CHAIN, parent: PAR_M, cat: "melee", group: "chain", r: 1, req: "Цепное оружие",
    desc: "При Парировании (не щитом) зубья отстреливаются в цель: 5 зарядов; трата 1 заряда наносит цели стрелковое попадание 2d10 R Dmg, Pen 2, Tearing. Замена зарядов — 5 минут; сменные зубья = боеприпас (магазин 5, R0)." }),
  WM("Аккатранская Шепчущая Цепь", { folder: M_CHAIN, parent: PAR_M, cat: "melee", group: "chain", r: 2, req: "Цепное оружие без Цепи Железных Клыков",
    desc: "Откалиброванные двигатель и цепь: лишь слабое урчание и свист вместо рёва. Не глушит скрежет зубьев по броне и крики жертвы, но делает оружие заметно тише." }),
  WM("Цепь Железных Клыков", { folder: M_CHAIN, parent: PAR_M, cat: "melee", group: "chain", w: 8, r: 2, req: "Цепное оружие без Аккатранской Шепчущей Цепи", effects: { damageMod: 2, penMod: 2 },
    desc: "Огромный двигатель в заплечном рюкзаке (8 кг, разгрузка 3×3 на спине), передающий момент по кабелю; ревёт как огнестрел. Оружие: +2 Dmg, +2 Pen и модификацию Цепь (отображает кабель)." }),

  // ── Силовое оружие (несколько излучателей, активен один; переключение раз в Ход своб. действием) ──
  WM("Стабилизатор Силового Поля", { folder: M_POWER, parent: PAR_M, cat: "melee", group: "power", r: 1, req: "Силовое оружие", effects: { damageMod: -2, damageTypeOverride: "rending" },
    desc: "Истончённое поле, ослабляющее лишь молекулярные связи на кромках: оружие наносит R или I(Cr) Dmg вместо E своими лезвиями/бойками, но −2 Dmg. Не светится и не искрит, кроме как при контакте с целью." }),
  WM("Депульсор Поле", { folder: M_POWER, parent: PAR_M, cat: "melee", group: "power", r: 2, req: "Силовое оружие", effects: { condMods: [{ label: "Парирование против металла/психокости/хитина (−10)", atk: -10 }, { label: "Парирование против силового оружия (−20)", atk: -20 }] },
    desc: "Магнитная аномалия отталкивает проводники и силовые поля: Парирования этим/этого оружия −10, если другое оружие из металла/психокости/хитина (−20 если оно силовое). Создаёт линзовидное искажение, засекается Инфозрением Механикум." }),
  WM("Прометеево Поле", { folder: M_POWER, parent: PAR_M, cat: "melee", group: "power", r: 2, req: "Силовое оружие", effects: { damageMod: -5, dmgDiceMod: 1, addProps: [{ key: "flame" }] },
    desc: "Бак сжатого прометия окутывает клинки пламенем под полем: −5 Dmg и +1 кубик урона, свойство Flame. Бак как магазин (Clip 12, Rld ½); за каждое успешное попадание −1 заряд. Без зарядов теряет +1 кубик и Flame. Источает жар, слегка дымит." }),
  WM("Эфиропроводящее Поле", { folder: M_POWER, parent: PAR_M, cat: "melee", group: "power", r: 3, req: "Силовое оружие", effects: { condMods: [{ label: "На цели ≥3 психосил (+1d10)", dmgDice: 1 }, { label: "На цели ≥7 психосил (+2d10)", dmgDice: 2 }] },
    desc: "Упрощённая версия Эфиропроводящих Клинков: если на цели ≥3 психосил — +1 кубик урона по ней, при ≥7 — ещё +1. Тёмно-красное сияние с чёрным ободком, засекается Пси-чутьём псайкеров." }),
  WM("Фантазм Поле", { folder: M_POWER, parent: PAR_M, cat: "melee", group: "power", r: 3, req: "Силовое оружие",
    desc: "Мерцание внушает уверенность и боевое рвение: все люди (не Астартес/Ксеносы) в поле зрения и в ½P м от включённого поля (включая врагов) получают +5 на тесты Морали и +1 Успех к эффектам Команд (до ограничений Риска). Сине-фиолетовое сияние." }),
  WM("Штормовое Поле", { folder: M_POWER, parent: PAR_M, cat: "melee", group: "power", r: 3, req: "Силовое оружие", effects: { damageMod: 2, penMod: 2, powerFieldChance: 100 },
    desc: "Мощный нимб энергии: +2 Dmg, +2 Pen и шанс Power Field до 100% (с 75%), но при Критическом Провале на попадание — попадание в держащую руку (случайную из двух) без бонуса S.b к урону. Ярко светится, гремит при попадании/Парировании." }),
  WM("Морозное Поле", { folder: M_POWER, parent: PAR_M, cat: "melee", group: "power", r: 4, req: "Силовое оружие с лезвиями", effects: { damageTypeOverride: "rending", addProps: [{ key: "corrosive", rating: 3 }, { key: "reinforced" }], condMods: [{ label: "Выключенное поле (алмазное лезвие +2 Dmg, +2 Pen)", dmg: 2, pen: 2 }] },
    desc: "Резонанс с алмазным лезвием (входит в мод) охлаждает клинок до почти абсолютного нуля: наносит R вместо E своими лезвиями и получает Corrosive (3) (обычные контрмеры против кислоты не помогают). Выключенное — алмаз даёт +2 Dmg, +2 Pen и Reinforced (как Материал). Истекает туманом." }),

  // ── Психосиловое оружие (до 2 матриц; посохи — до 4, их матрицы на 1 ниже Редкость; установка/снятие — For.Lore (Warp)+0) ──
  WM("Матрица Аспера", { folder: M_PSY, parent: PAR_M, cat: "melee", group: "psychic", r: 1, req: "Психосиловое оружие",
    desc: "При броске урона Выжигания Души псайкер может получить 2–6 непоглощаемого E Dmg в держащую конечность, чтобы дать броску Proven (2–6) соответственно." }),
  WM("Матрица Панкратион", { folder: M_PSY, parent: PAR_M, cat: "melee", group: "psychic", r: 1, req: "Психосиловое оружие",
    desc: "Держа это оружие, псайкер может раз в Раунд проводить Выжигание Души безоружной атакой или естественным оружием." }),
  WM("Матрица Артемида", { folder: M_PSY, parent: PAR_M, cat: "melee", group: "psychic", r: 2, req: "Психосиловое оружие, являющееся Психофокусом",
    desc: "Используя оружие как Психофокус, можно уменьшить эPR психосилы (до мин. эPR 1) для всех эффектов, кроме дальности — её эPR настолько же увеличивается. Только одна психосила, модифицированная этой матрицей." }),
  WM("Матрица Близнецы", { folder: M_PSY, parent: PAR_M, cat: "melee", group: "psychic", r: 2, req: "Психосиловое оружие",
    desc: "Двойное отражение оружия в Варпе: можно манифестировать до 2 разных Психических Клинков (вместо 1), поддержание второго не тратит тPR. Бонусы Dmg/Pen двух Клинков не складываются (наибольший)." }),
  WM("Матрица Орфей", { folder: M_PSY, parent: PAR_M, cat: "melee", group: "psychic", r: 2, req: "Психосиловое оружие",
    desc: "Резонанс с голосом псайкера: используя Путь Силы «Инкантации», его психотесты получают Преимущество, а встречные тесты — Помеху." }),
  WM("Матрица Тантал", { folder: M_PSY, parent: PAR_M, cat: "melee", group: "psychic", r: 2, req: "Психосиловое оружие",
    desc: "Используя Путь Силы «Телесная Конверсия», псайкер получает 1d5 урона в Т вместо 1d10. Также позволяет Астартес, Одержимым и Демонхостам (но не демонам в иных формах) использовать Конверсию, но они получают полные 1d10 в Т и лишь ½ бонусных Успехов (окр. ▲)." }),
  WM("Матрица Нова", { folder: M_PSY, parent: PAR_M, cat: "melee", group: "psychic", r: 3, req: "Психосиловое оружие",
    desc: "Позволяет совершать Выжигание Души через психотест W+0 вместо W+тPR — даёт доступ к бонусам/штрафам режимов манифестации, Путям Силы и Талантам Псайкана, но с риском Феномена." }),
  WM("Матрица Фармакои", { folder: M_PSY, parent: PAR_M, cat: "melee", group: "psychic", r: 3, req: "Психосиловое оружие",
    desc: "Убийство разумного существа с душой даёт T.b цели зарядов (накопление до 9). Используя «Телесную Конверсию», псайкер может потратить любое число зарядов, уменьшая урон в Т на 1 за каждый (до мин. 1)." }),
  WM("Матрица Семерхет", { folder: M_PSY, parent: PAR_M, cat: "melee", group: "psychic", r: 3, req: "Психосиловое оружие",
    desc: "Когда Выжигание Души уничтожает душу цели, можно пленить осколок (до 3). Держа оружие, псайкер может потратить осколок, манифестируя психосилу с Путём Силы «Жертва», считая осколок Жертвой на её W.b+1 Успехов." }),
  WM("Матрица Расковыватель", { folder: M_PSY, parent: PAR_M, cat: "melee", group: "psychic", r: 3, req: "Психосиловое оружие",
    desc: "При Парировании другого психосилового/Демонического оружия или Оружия Наследия псайкер тестом Пси-чутья узнаёт его Качество и сверхъестественные свойства; на 5+ Успехов — тест W+0 vs W+0 (демона/владельца), при успехе −3×Успехи на все тесты с тем оружием на 1 Раунд." }),
  WM("Матрица Галатея", { folder: M_PSY, parent: PAR_M, cat: "melee", group: "psychic", r: 4, req: "Психосиловое оружие", effects: { galateaForce: true },
    desc: "Проводники из психокости и ноктилита: оружие с этой матрицей может использовать Чернокнижник, как если бы был псайкером." }),
  WM("Матрица Преследователь", { folder: M_PSY, parent: PAR_M, cat: "melee", group: "psychic", r: 4, req: "Психосиловое оружие",
    desc: "При Выжигании Души можно уменьшить число кубиков урона; если цель выжила, столько часов псайкер ощущает направление, расстояние и свободные пространства в 3 м от неё. Полным действием — психотест W+0; при успехе исчезает во вспышке и возникает в контакте с целью (может считаться Натиском)." }),
  WM("Матрица Эхо", { folder: M_PSY, parent: PAR_M, cat: "melee", group: "psychic", r: 5, req: "Психосиловое оружие",
    desc: "Психокристалл с места эпохальных событий: при Выжигании Души все члены отряда жертвы получают 1 урона как от Выжигания Души за каждый нечётный кубик броска, и тест W+30−<5×кубики> (против психосилы) или −1 полудействие в след. Ход. Орды под одним Командованием — 1d5 урона в Магнитуду за каждый нечётный кубик." }),

  // ── Разное (рукопашное) ──
  WM("Маг Зажимы (рукопашное)", { folder: M_MISC, parent: PAR_M, cat: "melee", group: "misc", r: -1, req: "Любое", effects: { weightPct: 10 },
    desc: "Феромагнитные полосы на рукоятке/древке: −20 на отрывание от магнитного замка; делает оружие совместимым с магнитными замками." }),
  WM("Утяжелённое", { folder: M_MISC, parent: PAR_M, cat: "melee", group: "misc", r: -1, req: "Любое с Балансом −1 или выше", effects: { damageMod: 3, balanceMod: -1, attackMod: -10, weightPct: 20 },
    desc: "Утолщённые лезвия/бойки смещают баланс от рукояти: +3 Dmg, но Баланс −1 и −10 на все тесты использования." }),
  WM("Цепь (рукопашное)", { folder: M_MISC, parent: PAR_M, cat: "melee", group: "misc", r: 0, req: "Любое",
    desc: "Оружие приковано цепью к броне: уронённое повисает на цепи (можно Взять как обычно; считается на Неудобной разгрузке). Метание ограничено длиной цепи." }),
  WM("Дополнительная Голова", { folder: M_MISC, parent: PAR_M, cat: "melee", group: "misc", r: 0, req: "Кнут или кистень", effects: { addProps: [{ key: "multiStrike", rating: 2 }], critFailMod: -2 },
    desc: "Доп. кончик хлыста/цепь с грузом: свойство Multi-strike (2/+1), но Предел Критических Провалов −2. Можно ставить несколько раз." }),
  WM("Безопасная Гарда", { folder: M_MISC, parent: PAR_M, cat: "melee", group: "misc", r: 0, req: "Одноручная булава, нож, меч, молот или топор", effects: { safeGuardArmAp: 2 },
    desc: "Гарда прикрывает ладонь: +2 AP против рукопашных атак в руку с оружием (если оружие примитивное — и броня тоже). Позволяет атаковать профилем латной перчатки." }),
  WM("Складное", { folder: M_MISC, parent: PAR_M, cat: "melee", group: "misc", r: 1, req: "Древковое оружие, не психосиловое",
    desc: "Складывающиеся цилиндры древка: держится на разгрузке как одноручное, складывание/раскладывание — свободное действие. В сложенном виде ГМ может разрешить использование как одноручного со штрафом −20." }),
  WM("Персональный Хват (рукопашное)", { folder: M_MISC, parent: PAR_M, cat: "melee", group: "misc", r: 1, req: "Любое с рукояткой/древком (не щит, кулак, когти)", effects: { attackMod: 5, parryMod: 5, condMods: [{ label: "Чужой владелец (−10 к +5 = −5)", atk: -10 }] },
    desc: "Подгонка под руку: +5 на BS/WS для владельца (под кого подстроено), −5 для других. Заменяет Дуэльную Рукоятку, если была установлена ранее." }),
  WM("Отстреливаемый Шип", { folder: M_MISC, parent: PAR_M, cat: "melee", group: "misc", r: 2, req: "Любое с профилем крюка, но не коса",
    desc: "Застрявший крюк можно отстрелить, оставив в ране и освободив оружие. Магазин запасных шипов (Clip 5, Rld 1) авто-устанавливает следующий. Сменные «магазины» — по Редкости оружия/материала −2." }),
  WM("Депульсорные Предохранители", { folder: M_MISC, parent: PAR_M, cat: "melee", group: "misc", r: 3, req: "Кнут или кистень", effects: { condMods: [{ label: "По цели в депульсорных ремнях (−10)", atk: -10 }] },
    desc: "Отталкивающие поля + ремни с депульсорами: попадание по себе только на «100» (а не на любом Критическом Провале), но −10 на атаки по персонажам, тоже носящим депульсорные ремни." }),
  WM("Пентаграмматические Печати", { folder: M_MISC, parent: PAR_M, cat: "melee", group: "misc", r: 3, req: "Любое, не силовое или психосиловое", effects: { condMods: [{ label: "Против демона с вписанным Истинным Именем (+1d10, Sanctified, Преимущество)", dmgDice: 1, wp: ["sanctified"] }] },
    desc: "Колдовские печати (символика Бога или Истинное Имя демона, 1 час работы): оружие игнорирует Daemonic и Stuff of Nightmares у последователей вписанного Бога; с Истинным Именем — то же на демоне и его подчинённых, плюс Sanctified, Преимущество на атаки и +1 кубик урона против этого конкретного демона." }),
  WM("Суспензоры (рукопашное)", { folder: M_MISC, parent: PAR_M, cat: "melee", group: "misc", r: 3, req: "Любое", effects: { weightPct: -100 },
    desc: "Сеть грав-пластин: оружие невесомо в расчёте веса ношения, но не теряет массу. Легион-оружие с этой модификацией накладывает на не-Астартес лишь −10 (как если бы S.b был 7+)." }),
  WM("Эфирный Накопитель", { folder: M_MISC, parent: PAR_M, cat: "melee", group: "misc", r: 4, req: "Любое не психосиловое",
    effects: { condMods: [
      { label: "Разряд Эфирного Накопителя (обычная цель: +1d10+5 непогл. E, игнор Daemonic/SoN 12 р.)", note: "Разряд: +1d10+5 непогл. E; не-Хаосит получает 1d5 Порчи" },
      { label: "Разряд против псайкера/демона (+2d10+5 непогл. E, игнор Daemonic/SoN 12 р.)", wp: ["sanctified"], note: "Разряд: +2d10+5 непогл. E; не-Хаосит получает 1d5 Порчи" }
    ] },
    desc: "Еретехнический накопитель психоэнергий: при попадании (после Избеганий/щитов) можно разрядить — 1d10+5 непоглощаемого E Dmg (2d10+5 против псайкеров/демонов), и 1 минуту (12 Раундов) оружие игнорирует Daemonic и Stuff of Nightmares. Перезарядка 1 час в руках/на разгрузке существа с душой. Не-Хаоситы получают 1d5 Порчи при разрядке." }),
  WM("Подавитель Инерции", { folder: M_MISC, parent: PAR_M, cat: "melee", group: "misc", r: 4, req: "Любое",
    desc: "Грав-репульсор смещает баланс к рукояти, кроме как перед ударом. Батарея от лазпушки (Clip 5, Rld 2): своб. действием 1 заряд — Баланс до 0, или 3 заряда — Баланс до 1 до начала след. Хода. Можно запитать от силовой брони (Тяжёлый Силовой Кабель)." }),
  WM("Гено-Кодированное (рукопашное)", { folder: M_MISC, parent: PAR_M, cat: "melee", group: "misc", r: 5, req: "Любое",
    desc: "Считывает генетику пользователя: работает только в руках владельца." }),
  WM("Модуль Ярнсрума", { folder: M_MISC, parent: PAR_M, cat: "melee", group: "misc", r: 5, req: "Глефа, копьё, молот или топор",
    desc: "Археотех-модуль стабилизирует бросок и телепортирует оружие обратно. Одноручное оружие можно метнуть как метательное (Rng S.b×2, по выбору WS или BS). Раз в Ход своб. действием — телепорт в руку со специальной перчаткой-маяком." }),

  // ════════════ ЩИТЫ ════════════
  // Щиты можно улучшать модификациями брони группы «Укрепление», но их эффекты на
  // щите и броне не складываются (аблативная броня тратится по очереди, приоритет щиту).
  WM("Феромагнит", { folder: F_SHIELD, parent: null, cat: "shield", group: "shield", r: -1, req: "Любой щит",
    desc: "Магнетитовые полоски усиливают магнитное поле: щит на магнитный замок спины, не занимая его (поверх предметов или под ними). Снятие «нижнего» предмета роняет «верхние»." }),
  WM("Зеркало", { folder: F_SHIELD, parent: null, cat: "shield", group: "shield", r: -1, req: "Любой щит",
    desc: "Зеркало над рукояткой/креплением: при Таланте Blind Fighting — Избегать атак со спины без обычных штрафов. Также работает как обычное зеркало." }),
  WM("Фонарь", { folder: F_SHIELD, parent: null, cat: "shield", group: "shield", r: 0, req: "Баклер или Тарг",
    desc: "Направленный фонарь как светосфера. Если выключен и персонаж парирует щитом рукопашную атаку — потратить 2 Успеха, чтобы включить и ослепить оппонента: попадание Blinding (−2)." }),
  WM("Павеза", { folder: F_SHIELD, parent: null, cat: "shield", group: "shield", r: 0, req: "Л. Башенный или Башенный щит",
    desc: "Раздвижная подставка: полудействием установить щит как не деградирующее укрытие с АР щита (и сложить обратно). Со свободной рукой при движении ≤SPD м/Ход можно подбирать павезу и ставить перед собой в конце движения." }),
  WM("Якоря", { folder: F_SHIELD, parent: null, cat: "shield", group: "shield", r: 1, req: "Каплевидный, Л. Башенный или Башенный щит",
    desc: "Выстреливающие якоря: полудействием закрепиться — пока не двинется/не сместят/не использует щит для Парирования, персонаж получает Трейт Sturdy. При попытке смещения можно Реакцией выпустить якоря для точки опоры." }),
  WM("Автосенсор", { folder: F_SHIELD, parent: null, cat: "shield", group: "shield", r: 1, req: "Любой щит",
    desc: "Пикт-фидер передаёт сигнал на авточувства силовой брони или бионический глаз: смотреть сквозь щит, даже прикрывая им голову." }),
  WM("Взрывное Экранирование", { folder: F_SHIELD, parent: null, cat: "shield", group: "shield", r: 1, req: "Любой щит, кроме Баклера", effects: { shieldBlastDouble: true },
    desc: "Форма оптимизирована отражать ударные волны: щит удваивает АР против шаблонов взрывов." }),
  WM("Реактивные Пластины", { folder: F_SHIELD, parent: null, cat: "shield", group: "shield", r: 1, req: "Круглый, Каплевидный, Л. Башенный или Башенный щит",
    desc: "Пластины реактивной защиты (до 3): при ≥10 непоглощённого X урона в прикрытую часть тела одна детонирует и уничтожается, уменьшая урон на 3d10. При уничтожении щита свойством Power Field вместо щита гибнет одна пластина, нанося атакующему 2d10 X, Pen 0, Tearing (Избегание как от стрелковой; на 5+ Успехов — авто-Избегание без Реакции). На Reinforced/Power Field щитах настраиваются на детонацию/без неё от чужого силового оружия." }),
  WM("Брутальное Экранирование", { folder: F_SHIELD, parent: null, cat: "shield", group: "shield", r: 2, req: "Любой щит", effects: { shieldApMod: 2, shieldDeflector: 25, weightPct: 100, addProps: [{ key: "reinforced" }] },
    desc: "Атомантические ленты пластали + якорное гаол-поле: Reinforced, +2 AP и не перегружающийся щит-дефлектор 1–25 от попаданий, к которым применяется АР. Вес ×2; нельзя Парировать/атаковать при S.b ниже 8 [10 для Каплевидных/Л. Башенных/Башенных]. При S.b ниже 5 [7] — ещё −10 на атаки другими руками. Для Легиона и Огринов требования +4." }),
  WM("Складной", { folder: F_SHIELD, parent: null, cat: "shield", group: "shield", r: 2, req: "Баклер, Тарг, Экю или Круглый щит", effects: { shieldApMod: -1 },
    desc: "Щит складывается в компактный блок на предплечье: АР −1. В сложенном виде защищает только руку, но не мешает другому оружию в ней и парирует как обычно. Складывание/раскладывание — свободное действие." }),
  WM("Комбищит", { folder: F_SHIELD, parent: null, cat: "shield", group: "shield", r: 2, req: "Любой щит",
    desc: "Крепление для комби-подствольника (стрелковое со свойством Combi): стрельба со штрафом как для рукопашных атак щитом (обычно −10). Подствольник считается винтовкой при стрельбе в рукопашной; при его Парировании силовым оружием удар приходится в сам щит. Подствольник добывается отдельно." }),

  // ── Паттерны лазганов (стр. 175) ──
  // Вариации применимы ко всем четырём базовым лаз-оружиям и не совместимы
  // друг с другом. Числовое — в effects, ситуативное — в описании.
  WM("Паттерн: Аккатран", { folder: F_PAT, group: "las", r: 0, req: REQ_PAT,
    effects: { rangeMult: 0.75, weightPct: -20 },
    desc: "Уменьшает размер оружия на ступень (дл. винтовка → винтовка → карабин → пистолет → компактный пистолет), −25% Rng, −20% вес." }),
  WM("Паттерн: Галактика", { folder: F_PAT, group: "las", r: 0, req: REQ_PAT,
    desc: "Игнорирует штрафы к Надёжности от заряженных в огне батарей. На ярком свету восстанавливает 1 заряд в 20 минут." }),
  WM("Паттерн: Калибракс", { folder: F_PAT, group: "las", r: 0, req: REQ_PAT + ", кроме лонглаза",
    effects: { reliabilityMod: 1, rangeMult: 1.2, weightPct: 30, rofSemiSet: 0, rofFullSet: 0 },
    desc: "+1 Надёжность, +20% Rng, +30% вес. RoF уменьшается до S/–/– (выставьте вручную в листе оружия)." }),
  WM("Паттерн: Кантраэль", { folder: F_PAT, group: "las", r: 0, req: REQ_PAT,
    effects: { condMods: [{ label: "Встроенный так-фонарь: в упор/короткую без Прицеливания (+10)", atk: 10 }] },
    desc: "Имеет встроенный так-фонарь. При попадании в оружие (в т.ч. свойством Power Field) удар приходится на защитный кожух, который разрушается отдельно (чинится сменой работы)." }),
  WM("Паттерн: Люций", { folder: F_PAT, group: "las", r: 0, req: REQ_PAT,
    effects: { damageMod: 2, penMod: 2, addProps: [{ key: "surge", rating: 4 }], rofSemiSet: 0, rofFullSet: 0 },
    desc: "Настройка мощности перманентно в режиме Перегрузки (+2 Dmg, +2 Pen, Surge (4)), но без обычного штрафа −2 к Надёжности. RoF уменьшается до S/–/– (выставьте вручную)." }),
  WM("Паттерн: Марс", { folder: F_PAT, group: "las", r: 0, req: REQ_PAT,
    effects: {
      reliabilityMod: 1,
      condMods: [{ label: "Паттерн Марс: +20 на ремонт/модификацию, ½ AP дыма/пыли/тумана", note: "Ремонт/обслуживание ×4 быстрее" }]
    },
    desc: "+1 Надёжность, +20 на все тесты модификации и ремонта. Ремонт и обслуживание вчетверо быстрее обычного. Вдвое уменьшает АР «укрытий» из дыма, пыли, тумана и т.п." }),
  WM("Паттерн: Меровех", { folder: F_PAT, group: "las", r: 0, req: REQ_PAT,
    desc: "Имеет 2 батареи, между которыми можно переключаться свободным действием. Автоматически переключается на вторую, когда первая истощила заряд." }),
  WM("Паттерн: Минерва", { folder: F_PAT, group: "las", r: 0, req: REQ_PAT + ", кроме лонглаза",
    effects: { reliabilityMod: -1, damageMod: -1, rofSemiSet: 4, rofFullSet: 6 },
    desc: "−1 Надёжность, −1 Dmg. Увеличивает RoF лазпистолета или лазкарабина до S/4/6, лазгана — до S/5/7 (выставьте вручную)." }),
  WM("Паттерн: Некромунда", { folder: F_PAT, group: "las", r: 0, req: REQ_PAT,
    desc: "Встроенный в приклад батзарядник, заряжающий 1 заряд в час (в батарею в заряднике, а не в самом оружии), даже когда отключён от сети." }),
  WM("Паттерн: Нигилис", { folder: F_PAT, group: "las", r: 0, req: REQ_PAT,
    effects: { reliabilityMod: -1, addProps: [{ key: "tearing" }, { key: "maximal" }] },
    desc: "Свойства Tearing и Maximal, −1 Надёжность. Когда оружие Заклинивает, наносит пользователю 2d10 урона в Т от радиации." }),
  WM("Паттерн: Риза", { folder: F_PAT, group: "las", r: 0, req: REQ_PAT,
    effects: { condMods: [
      { label: "Риза: Усиление (+1 Dmg, +1 Pen, 0 Над., Surge 2)", dmg: 1, pen: 1, wp: [{ key: "surge", rating: 2 }] },
      { label: "Риза: Перегрузка (+2 Dmg, +2 Pen, −1 Над., Surge 3)", dmg: 2, pen: 2, reliabilityMod: -1, wp: [{ key: "surge", rating: 3 }] }
    ] },
    desc: "Усиление через настройку мощности не даёт −1 к Надёжности, а Перегрузка даёт только −1 к Надёжности и Surge (3) вместо Surge (4)." }),
  WM("Паттерн: Триплекс", { folder: F_PAT, group: "las", r: 0, req: REQ_PAT + ", кроме лонглаза",
    effects: { rofSemiSet: 3, rofFullSet: 0, condMods: [{ label: "На лазгане: +5 на короткие очереди", atk: 5 }] },
    desc: "RoF увеличивается до S/3/–. Лазган вместо этого получает +5 на короткие очереди." }),
  WM("Паттерн: Восс", { folder: F_PAT, group: "las", r: 0, req: REQ_PAT,
    effects: { damageMod: -1, reliabilityMod: -1, weightPct: -20 },
    desc: "Уменьшает размер оружия на ступень (дл. винтовка → винтовка → карабин → пистолет → компактный пистолет), −1 Dmg, −1 Надёжность, −20% вес." }),
  WM("Паттерн: Востроя", { folder: F_PAT, group: "las", r: 0, req: REQ_PAT,
    effects: { singleDmgMod: 2 },
    desc: "+2 Dmg для одиночных выстрелов. Не встречается в качестве ниже Best.Q." }),
  WM("Паттерн: Ксана", { folder: F_PAT, group: "las", r: 0, req: REQ_PAT,
    effects: { damageMod: 2, reliabilityMod: -2, addProps: [{ key: "tearing" }, { key: "surge", rating: 2 }] },
    desc: "+2 Dmg, свойства Tearing и Surge (2), −2 Надёжность." }),

  // ── Книга Трона Revised, гл. V: Анти-Варп, Пси-арканное и Серые Рыцари ──
  WM("Noctic Shield / Ноктиковый Щит", { folder: F_SHIELD, parent: null, cat: "shield", group: "shield", w: 1, r: 4, book: "throne",
    req: "Стандартные щиты (корбук, стр. 215)",
    effects: { shieldApMod: 1, addProps: [{ key: "reinforced" }, { key: "sanctified" }], removeProps: ["primitive"] },
    desc: "Книга Трона Revised (стр. 176–177). Снимает Primitive, даёт +1 AP, Reinforced и Sanctified; AP работает против Warp Weapon. С Blade Shield позволяет парировать Психострельбу (Снаряд/Обстрел/Шторм — не Взрывы, Дыхания, ментальные) 1 попад./Успех; при попадании Снаряда в прикрытую зону удваивает AP щита. Инверсия (1 смена, FL Warp+20/Necrons+10): подавляет анти-варп, +5 психотест / +10 Феномены. Good: конус 3×2 м (+20/+10 от Аур). Best: 1/Раунд на 3+ Успехах + BS−20 отражает Снаряд (−2 эPR)." }),
  WM("Пси-арканное оружие / Psi-Arcane Weapon", { folder: M_POWER, parent: PAR_M, cat: "melee", group: "power", r: 4, book: "throne",
    req: "Силовое оружие (+1 R к базовому, макс. R: 5); несовместимо с альтернативными излучателями и матрицами",
    effects: { addProps: [{ key: "reinforced" }] },
    desc: "Книга Трона Revised (стр. 178). Работает как Силовое оружие, получает Reinforced и не отключается от Haywire. Внутри нуль-поля Парии превращается в примитивное оружие. Генератор можно уничтожить Избирательной атакой (−30, AP 6, 8 Ран) или на 99–00 повреждённым оружием → гаснет и центрирует Варп-Феномен (+20)." }),
  WM("Old Nemesis Pattern / Старый Паттерн Немезис-Оружия", { folder: M_PSY, parent: PAR_M, cat: "melee", group: "psychic", r: 4, book: "throne",
    req: "Немезис-оружие (к профилю Посоха штраф Dmg/Pen не применяется)",
    effects: { damageMod: -2, penMod: -1, condMods: [{ label: "Алебарда без Combi (−1 Баланс)", note: "Баланс −1" }] },
    desc: "Книга Трона Revised (стр. 180). Снижает показатели Немезис-оружия на −2 Dmg и −1 Pen (не ниже 0). Встроенное оружие по правилам Handlegun / Shaftgun (БЕЗ Independent): в одноручное/Меч — пистолет Compact или Combi; в Алебарду/Глефу — винтовка (Болт/Плазма/Мельта/Огнемёт/Волкит/Грав). Встроенное теряет Accurate, получает Inaccurate, Rld ×2 (макс. 10) и −1 Баланс алебарды (без Combi)." })
];

// Каноническая группа модификаций Аэльдари и Друкхари по папке.
const AEL_FOLDER_GROUP = {
  "Аэльдари · Рукопашные": "melee",
  "Аэльдари · Гибкость": "flexibility",
  "Аэльдари · Альтернативные Магазины": "altMag",
  "Аэльдари · Сюрикен Оружие": "other",
  "Аэльдари · Лаз Оружие": "las",
  "Аэльдари · Моносетевое Оружие": "other",
  "Аэльдари · Плазменное Оружие": "plasma",
  "Аэльдари · Фузионное Оружие": "melta",
  "Аэльдари · Огнеметы": "flamer",
  "Аэльдари · Вибро Оружие": "other",
  "Аэльдари · Клинки": "blades",
  "Аэльдари · Дробящее": "bludgeon",
  "Аэльдари · Древковое": "polearm",
  "Аэльдари · Цепное Оружие": "chain",
  "Аэльдари · Силовое Оружие": "power",
  "Аэльдари · Психокостяное Оружие": "psychic",
  "Друкхари · Осколочное Оружие": "other"
};

// Точечные сверки эффектов с книгой «Книга Аэльдари» (условные и строгие правила).
const AEL_WMOD_EFFECT_OVERRIDES = {
  // «Дает RoF –/2/–» — длинная очередь обнуляется, а не остаётся неизменной (-1).
  "Мерцающий Эмиттер": {
    rofSemiSet: 2,
    rofFullSet: 0,
    condMods: [{ label: "Режим термоядерных вспышек (RoF –/2/–: одиночный режим недоступен)", note: "RoF –/2/–" }]
  },
  // Бонусы работают ТОЛЬКО на Ярком естественном свету звезды в течение 1+ раунда (условные, не постоянные).
  "Лилеатенская Кристаллическая Матрица": {
    dmgDiceMod: 0,
    rofSemiMod: 0,
    rofFullMod: 0,
    propDeltas: [],
    condMods: [{
      label: "Яркий естественный свет звезды (1+ раунд): +1d10 Dmg, Proven (3/+1), +1 Коротк./Длинн. очереди",
      dmgDice: 1,
      wp: [{ key: "proven", rating: 3 }],
      note: "+1 к Короткой и Длинной очередям (если есть); Винтовка Рейнджера → S/2/4, Дл. Винтовка Рейнджера → S/2/–"
    }]
  },
  // Eldar Accurate / Eldar Precise считаются Accurate / Precise в расчёте механик.
  "Гравитационный Трос": {
    removeProps: ["accurate", "precise", "eldarAccurate", "eldarPrecise"]
  },
  // Болевые моды Друкхари (Книга Аэльдари: Ответвления)
  "Болевой Двигатель": {
    condMods: [{ label: "Трата 5 Очков Боли (+20, +1d10 Dmg, +2 Pen, Recharge)", atk: 20, pen: 2, dmgDice: 1, painCost: 5, wp: ["recharge"] }]
  },
  "Болевой Проводник": {
    painBonusOnPain: 1
  },
  "Болевые Каналы": {
    reliabilityMod: -1,
    painOnPierced: 1
  },
  "Похититель Боли": {
    painOnPiercedLiving: 1
  },
  // Особые аэльдарские моды оружия
  "Болевой Резонатор": {
    shockingPenPerMono: -5
  },
  "Камера Гармонического Резонанса": {
    resonanceDouble: true
  },
  "Перераспределитель Кинетики": {
    avgDamage: true
  },
  "Двухниточная": {
    condMods: [
      { label: "Сдвоенный режим (+1 поп. на Быстрой/Молниеносной)", extraSwiftHit: 1 },
      { label: "Разделённый режим (переброс одиночной атаки)", note: "Переброс одиночного теста WS" }
    ]
  },
  "Решетка Щита": {
    defensiveDomeShield: 35
  },
  "Досягаемость Певца": {
    stealthPenalty: -20
  },
  "Ведьмина Матрица": {
    penSet: 7,
    noForcePen: true
  }
};

// Модификации оружия из docx книг Аэльдари (aeldari-gear-ext.mjs): эльдарские и друкхарийские.
for (const x of AEL_WMODS_EXT) {
  const ov = AEL_WMOD_EFFECT_OVERRIDES[x.name] || {};
  const baseEffects = {
    attackMod:           x.atk ?? x.attackMod ?? 0,
    damageMod:           x.dmg ?? x.damageMod ?? 0,
    dmgDiceMod:          x.dmgDice ?? x.dmgDiceMod ?? 0,
    penMod:              x.pen ?? x.penMod ?? 0,
    rangeMod:            x.rng ?? x.rangeMod ?? 0,
    rangeMult:           x.rngx ?? x.rangeMult ?? 1,
    clipMod:             x.clipMod ?? 0,
    clipMult:            x.clipMult ?? 1,
    clipSet:             x.clipSet ?? 0,
    rofSemiMod:          x.rofSemiMod ?? 0,
    rofFullMod:          x.rofFullMod ?? 0,
    rofSemiSet:          x.rofSemiSet ?? -1,
    rofFullSet:          x.rofFullSet ?? -1,
    reliabilityMod:      x.reliabilityMod ?? 0,
    balanceMod:          x.balanceMod ?? 0,
    balanceSet:          x.balanceSet ?? "",
    penSet:              x.penSet ?? 0,
    parryMod:            x.parryMod ?? 0,
    shieldApMod:         x.shieldApMod ?? 0,
    shieldBlastDouble:   Boolean(x.shieldBlastDouble),
    singleShotMod:       x.singleShotMod ?? 0,
    semiMod:             x.semiMod ?? 0,
    fullMod:             x.fullMod ?? 0,
    aimMod:              x.aimMod ?? 0,
    calledShotMod:       x.calledShotMod ?? 0,
    singleDmgMod:        x.singleDmgMod ?? 0,
    semiDmgMod:          x.semiDmgMod ?? 0,
    fullDmgMod:          x.fullDmgMod ?? 0,
    reloadMod:           x.reloadMod ?? 0,
    reloadMult:          x.reloadMult ?? 1,
    pointBlankRange:     x.pointBlankRange ?? 0,
    critFailMod:         x.critFailMod ?? 0,
    critBonus:           x.critBonus ?? 0,
    targetEvadeMod:      x.targetEvadeMod ?? 0,
    shieldRatingPenalty: x.shieldRatingPenalty ?? 0,
    damageTypeOverride:  x.damageTypeOverride ?? "",
    damageSubtype:       x.damageSubtype ?? "",
    weightPct:           x.weightPct ?? 0,
    addProps:            x.wp ?? x.addProps ?? [],
    removeProps:         [...(x.rm ?? x.removeProps ?? [])],
    propDeltas:          x.propDeltas ?? [],
    condMods:            x.condMods ?? x.cond ?? []
  };
  _WEAPON_MODS_LIBRARY.push(WM(x.name, {
    folder: x.folder, parent: x.parent, cat: x.cat,
    group: x.group || AEL_FOLDER_GROUP[x.folder] || (x.cat === "melee" ? "materials" : "other"),
    r: x.r,
    w: x.w ?? 0,
    req: x.req, book: x.book || ((String(x.folder || "").startsWith("Друкхари") || ["Пси-Курок","Лилеатенская Кристаллическая Матрица","Матрица Погибели Эльдар"].includes(x.name)) ? "aeldari-branches" : "aeldari"),
    desc: x.desc,
    effects: { ...baseEffects, ...ov }
  }));
}

_WEAPON_MODS_LIBRARY.push(
  WM("Поцелуй Мимика", {
    folder: "Арлекины", parent: "Аэльдари", cat: "melee", group: "other", r: 3, w: 0,
    req: "Поцелуй Арлекина (талант Доброволец Актёр / Volunteer Actor)", book: "aeldari-branches",
    desc: "Сложная модификация Поцелуя Арлекина (Атхистаур / Мимик): если рукопашная атака по правилам Silent Elimination должна убить цель, можно оставить её с 1 Раной и ввести 10 м мононити в жизненно важные органы — полный паралич тела, речи, имплантов и механодендритов (+10 сек и 1 м мононити в мозг блокируют психосилы и техночудеса). Через оставленный конец нити Мимик может управлять телом цели (до полудвижения). Извлечение без летального исхода требует 16-часовой операции Medicae(I)−40."
  }),
  ...DEATH_CULT_WEAPON_MODS
);

export const WEAPON_MODS_LIBRARY = _WEAPON_MODS_LIBRARY;
