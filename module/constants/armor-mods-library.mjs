// ════════════════════════════════════════════════════════════════════════
//  Модификации брони (Warhammer DBC) — компендиум "armor-mods".
//  Предметы armorMod (category="armor"). Установка не с бронёй — Tech-Use+0
//  или Trade (Armourer)+20. Числовые эффекты применяются авто (AP/свойства),
//  бесписочные — текстом. Включаемые (act:true) дают бонус только во вкл.
// ════════════════════════════════════════════════════════════════════════

import { AEL_AMODS_EXT } from "./aeldari-gear-ext.mjs";
import { MECHANICUM_ARMOR_MODS } from "./mechanicum-arsenal.mjs";

const IMG = "icons/svg/upgrade.svg";

function AM(name, o) {
  const e = o.effects || {};
  return {
    name, type: "armorMod", img: IMG, folder: o.folder,
    system: {
      description: o.desc || "", notes: "",
      book: o.book ?? "core",
      category: "armor", modGroup: o.group || "general",
      requirement: o.req ? `${o.req}. Установка: Tech-Use+0 или Trade (Armourer)+20 (если не с бронёй).`
                         : "Установка: Tech-Use+0 или Trade (Armourer)+20 (если не с бронёй).",
      installedOn: "", weight: o.w ?? 0, availability: o.r ?? 0, quality: "common",
      activatable: !!o.act, active: false,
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
        addProps: [],
        skillBonuses: [], special: "",
        charBonusStat: "", charBonusValue: 0, charBonuses: [], charValueBonuses: [],
        armourAll: 0, naturalArmour: 0, fearRating: 0, sizeMod: 0, initMod: 0, speedMod: 0, woundsBonus: 0,
        ...e,
        propRatings: { ...(e.propRatings || {}) },
        forceField: { rating: 0, rearRating: 0, kind: "", zones: "", ...(e.forceField || {}) }
      }
    }
  };
}

const F_GEN = "Общие"; const F_REINF = "Укрепление"; const F_HELM = "Шлем";
const F_TORSO = "Торс"; const F_BACK = "Ранец"; const F_LIMB = "Конечности"; const F_MYST = "Мистические";

const _ARMOR_MODS_LIBRARY = [
  // ── Общие ──
  AM("Шипы", { folder: F_GEN, group: "general", w: 1.5, r: -1, req: "Жёсткая броня",
    effects: { spikedArmor: true },
    desc: "Длинные шипы. Промахнувшийся рукопашной (Rng 0–3) или проведший безоружную/Захват/Борьбу получает попадание (Уклонение можно, Парирование нет): 1d5+S.b атакующего R, Pen 2. Персонаж вооружён запястными клинками (Rng 0, Mono). Но +10 на атаки клинками по нему; может мешать в тесноте. Примитивная броня: Pen 0 и Primitive." }),
  AM("Косметическая Модификация", { folder: F_GEN, group: "general", w: 0, r: 0, req: "Полный комплект (шлем не обязателен)",
    effects: { skillBonuses: [{ skill: "charm", value: 5, cond: "Выбранный соц. навык (Charm/Commerce/Command/Intimidate)" }] },
    desc: "Украшения/геральдика/трофеи: +5 на тесты Charm, Commerce, Command или Intimidate (выбирается при покупке)." }),
  AM("Закрытая", { folder: F_GEN, group: "general", w: 0, r: 0, req: "Полный комплект брони", effects: { addProps: ["sealed"] },
    desc: "Гермоткань и пластекл полностью закрывают тело. Свойство Sealed." }),
  AM("Термальная", { folder: F_GEN, group: "general", w: 1.5, r: 0, req: "Полный комплект брони",
    desc: "Теплоизоляция и нагреватели: защита от экстремально низких температур." }),
  AM("Пустотная", { folder: F_GEN, group: "general", w: 3, r: 0, req: "Полный комплект со свойством Sealed", effects: { addProps: ["void"] },
    desc: "Герметизация, охлаждение, запас воздуха, слабая радиозащита. Свойство Void." }),
  AM("Экзоскелет", { folder: F_GEN, group: "general", w: 5, r: 1, req: "Полный комплект жёсткой брони (шлем не обязателен)",
    effects: { carrySBonus: 2 },
    desc: "Пассивный экзоскелет: +2 к S.b исключительно для расчёта веса ношения (не подъёма/толкания)." }),
  AM("Герметизирующая Пена", { folder: F_GEN, group: "general", w: 1, r: 1, req: "Любая",
    effects: { sealRetainOnPierce: true },
    desc: "Капсулы быстротвердеющей пены: броня не теряет Sealed и Void при пробитии." }),
  AM("Охладитель", { folder: F_GEN, group: "general", w: 3, r: 2, req: "Полный комплект со свойством Sealed",
    desc: "Контуры охлаждения: игнор негативных эффектов Горения 1d5 Ходов, если пламя наносит не больше 1d10 урона." }),
  AM("Гексаграмматические Печати", { folder: F_GEN, group: "general", w: 0, r: 4, req: "Любая без Второй Кожи",
    effects: { apVsWarpWeapon: true, skillBonuses: [
      { skill: "wp", value: 10, cond: "Встречные тесты против психосил и одержимости" },
      { skill: "psy", value: -20, cond: "Собственные психотесты (псайкер)" }
    ] },
    desc: "Освящённое серебро: AP против Варп-Оружия, +10 на встречные тесты против психосил и демонической одержимости. Псайкер: −20 на все психотесты." }),
  AM("Вторая Кожа", { folder: F_GEN, group: "general", w: 0, r: 4, req: "Любая без Гексаграмматических Печатей",
    desc: "Психоактивные жилы: броня функционально часть тела для психосил (Касание Плоти не снимая перчаток, Огненная Форма без уничтожения снаряжения, телесные мутации меняют и броню)." }),

  // ── Укрепление ──
  AM("Гидрофобное Покрытие", { folder: F_REINF, group: "reinforcement", w: 0, r: 0, req: "Любая",
    effects: { skillBonuses: [{ skill: "ag", value: 20, cond: "Счистить топливо / потушиться (своб. действие)" }] },
    desc: "Отталкивает жидкости/грязь: иммунитет к залепляющим визор брызгам. Раз/Ход своб. действием A+20, чтобы счистить топливо (потушив себя, если Горение от топлива)." }),
  AM("Изолированная", { folder: F_REINF, group: "reinforcement", w: 2, r: 0, req: "Любая", effects: { apVsEnergy: 0, apVsEl: 3 },
    desc: "Прорезиненный поддоспешник: +3 AP против E(El) и иммунитет к удару током через воду/металл." }),
  AM("Отражающая", { folder: F_REINF, group: "reinforcement", w: 0, r: 0, req: "Любая",
    effects: { apVsEnergy: 0, apVsLs: 3, skillBonuses: [{ skill: "stealth", value: -15, cond: "" }] },
    desc: "Зеркальная поверхность: +3 AP против E(Ls) и −15 на Stealth. Не работает, если броня в грязи/крови." }),
  AM("Аблативная", { folder: F_REINF, group: "reinforcement", w: 2, r: 1, req: "Жёсткая броня", effects: { apAll: 5, ablativeAp: true },
    desc: "Отламывающийся слой: +5 AP, −1 за каждое попадание; на +0 AP модификация теряется." }),
  AM("Керамит", { folder: F_REINF, group: "reinforcement", w: 2, r: 1, req: "Жёсткая броня",
    effects: { apVsEnergy: 0, apVsFl: 3, immuneMelta: true, immuneDeflagrate: true },
    desc: "+3 AP против E(Fl) и иммунитет к свойствам Deflagrate и Melta." }),
  AM("Дефлективная", { folder: F_REINF, group: "reinforcement", w: 2, r: 2, req: "Жёсткая броня",
    effects: { apVsRending: 2, apVsBlast: 0, apVsFr: 2 },
    desc: "Адамантиевые пластины: +2 AP против R Dmg и X(Fr) Dmg." }),
  AM("Ообтековые Ячейки", { folder: F_REINF, group: "reinforcement", w: 2, r: 2, req: "Любая",
    effects: { apVsImpact: 2, apVsCr: 2 },
    desc: "Бронепакеты с неньютоновой жидкостью: +2 AP против I Dmg (+4 против I(Cr) Dmg)." }),

  // ── Шлем ──
  AM("Прикованный", { folder: F_HELM, group: "helmet", w: 0.5, r: -2, req: "Жёсткий шлем",
    desc: "Шлем на цепи: снятый не требует места на разгрузке; сорванный повисает на цепи, надеть обратно за полудействие." }),
  AM("Люмен", { folder: F_HELM, group: "helmet", w: 0.5, r: -1, req: "Жёсткий шлем",
    desc: "Прожектор на шлеме: освещает цели, на которые смотрит персонаж, лучом 30° (как Spray)." }),
  AM("Рога/Бивни", { folder: F_HELM, group: "helmet", w: 0, r: 0, req: "Жёсткий шлем",
    effects: { skillBonuses: [{ skill: "intimidate", value: 10, cond: "Ситуативно (Запугивание / Зверолюды и Орки)" }] },
    desc: "Декоративные рога/бивни: ситуативно +Запугивание (ГМ) и всегда + на соц. взаимодействия со Зверолюдами и Орками." }),
  AM("Забрало", { folder: F_HELM, group: "helmet", w: 0, r: 1, act: true, req: "Закрытый шлем",
    desc: "Лицевая пластина поднимается/закрывается свободным действием (открыть лицо)." }),
  AM("Трансталь", { folder: F_HELM, group: "helmet", w: 0, r: 1, req: "Закрытый шлем",
    effects: { visorAP: 4 },
    desc: "Прозрачный металл-визор: 4 AP против Избирательных атак по глазам." }),
  AM("Гребень", { folder: F_HELM, group: "helmet", w: 1, r: 2, req: "Жёсткий шлем",
    effects: { apHead: 1, headAimMod: 5, skillBonuses: [{ skill: "charm", value: 10, cond: "Соц. тесты с последователями посвящённого Бога" }] },
    desc: "Металлический гребень: +1 AP шлема, но штраф на попадание в голову −5 (обычно до −15). Можно посвятить Богу: +10 на соц. с его последователями." }),

  // ── Торс ──
  AM("Плот", { folder: F_TORSO, group: "torso", w: 1.5, r: -1, act: true, req: "Жёсткий нагрудник",
    desc: "Надувные буи (полудействие активировать): плавучесть, игнор штрафов к Плаванию от тяжёлой брони." }),
  AM("Сопла", { folder: F_TORSO, group: "torso", w: 0.5, r: 0, req: "Жёсткий нагрудник",
    effects: { flyer: 2 },
    desc: "Микро-двигатели: Трейт Flyer (2) в невесомости/микрогравитации." }),
  AM("Кольчужная Юбка", { folder: F_TORSO, group: "torso", w: 2, r: 1, req: "Любая",
    effects: { critLegMod: -2, skillBonuses: [{ skill: "stealth", value: -5, cond: "" }] },
    desc: "Адамантиевая кольчуга на бёдрах: Критические Эффекты от не-Избирательных попаданий в ноги −2, но −5 на Stealth." }),
  AM("Руническая Кольчуга", { folder: F_TORSO, group: "torso", w: 2, r: 3, req: "Жёсткий нагрудник",
    effects: { apVsWarp: 8, skillBonuses: [
      { skill: "wp", value: 20, cond: "Против Одержимости" },
      { skill: "wp", value: 10, cond: "Снижение штрафа Демонического Присутствия" }
    ] },
    desc: "Кольчуга из обломков Демон-Оружия: +8 AP против Варп-оружия в торс, +20 против Одержимости, штраф W от демон-присутствия −10." }),

  // ── Ранец ──
  AM("Ранец", { folder: F_BACK, group: "backpack", w: 3, r: 0, req: "Жёсткий нагрудник",
    desc: "Ранец с батареями и магнитным замком 5×3 сзади (очень неудобный). Нужен для прочих модификаций раздела и интеграции Когитатора Good.Q+." }),
  AM("Перископный Прожектор", { folder: F_BACK, group: "backpack", w: 1, r: 0, req: "Ранец",
    desc: "Прожектор на серво-перископе следит за головой/глазами: освещает направление взгляда лучом 30° (как Spray)." }),
  AM("Моноприцел", { folder: F_BACK, group: "backpack", w: 2, r: 1, req: "Интегрированный когитатор",
    desc: "Пикт-фид: записывает и передаёт по шифр-вокс-каналу всё, что видит персонаж. Командные коды позволяют получать/управлять чужими моноприцелами." }),
  AM("Монитор Сердцебиения", { folder: F_BACK, group: "backpack", w: 0.5, r: 2, req: "Ранец",
    desc: "Измеряет пульс; при потере пульса шлёт сигнал по независимому вокс-передатчику. Обходится нелетальным снятием/глушением/взломом." }),
  AM("Голо-Вуаль", { folder: F_BACK, group: "backpack", w: 1, r: 4, req: "Интегрированный когитатор",
    desc: "Проецирует поверх брони образ другого существа (±1 Размер). Только визуально (не на ощупь/эхолокацию). Смена образа своб. действием; новый образ — смена работы. Альфа-Легион берёт как R2." }),

  // ── Конечности ──
  AM("Открытые Сочленения", { folder: F_LIMB, group: "limbs", w: 0, r: -1, req: "Жёсткая броня", effects: { maxAgilityMod: 10, jointAimMod: 10 },
    desc: "+10 к Max.A, но штраф на попадание в сочленения −10 (обычно до −30)." }),
  AM("Планшет Монитрон", { folder: F_LIMB, group: "limbs", w: 0, r: 0, req: "Интегрированный когитатор",
    desc: "Экран и руны контроля в наруче: вывод информации и управление бронёй как с ретинального дисплея." }),
  AM("Адамантиновые Скобы", { folder: F_LIMB, group: "limbs", w: 0, r: 2, req: "Жёсткая броня",
    desc: "Скобы на ладони/предплечье: рука не получает урона от безоружного парирования и от безоружных атак по шипастой броне. Отдельно на каждую руку." }),
  AM("Руническое Клеймо", { folder: F_LIMB, group: "limbs", w: 0, r: 4, req: "Жёсткая броня",
    effects: { skillBonuses: [{ skill: "wp", value: 20, cond: "Против Демон-Оружия в этой руке" }] },
    desc: "Руна подчинения в ладони (обломки Демон-Оружия): атаки этой рукой игнорируют щит 1–10 демонов в Истинной Форме. Раз/Ход своб. действием — Владычество над демоном в Захвате (провал — W.b непоглощаемого E). +20 против Демон-Оружия в этой руке. Отдельно на каждую руку." }),

  // ── Мистические ──
  AM("Робы Мучения", { folder: F_MYST, group: "mystic", w: 0, r: 5,
    effects: { chaosMod: "torment", patron: "slaanesh" },
    desc: "Серебряная кольчуга-власяница (Слаанеш). Носитель с Покровительством Слаанеш: +1 урон от любого попадания в торс/руки/ноги, но за каждое получение урона +5 к WS/BS/S/A до конца боя (макс +30). Полудействием — 1 непоглощаемый R себе, чтобы активировать." }),
  AM("Латы Ржавчины", { folder: F_MYST, group: "mystic", w: 0, r: 5,
    effects: { chaosMod: "rust", patron: "nurgle" },
    desc: "Железо, закалённое в гное Нургла. Носитель с Покровительством Нургла: при попадании рукопашным оружием оно может быть уничтожено (как Power Field); иначе — попадание Corrosive (3) по атакующему (Уклонение как от Blast (1))." }),
  AM("Сбруя Ярости", { folder: F_MYST, group: "mystic", w: 0, r: 5,
    effects: { chaosMod: "fury", patron: "khorne" },
    desc: "Бронзовые шипы в крови (Кхорн). Носитель с Покровительством Кхорна в Ярости: Трейт Regeneration (4) и Критические Эффекты −20 (мин 0); при выходе из Ярости — Крит. Эффект R в торс, равный текущим Отрицательным Ранам." }),
  AM("Плащ Мерцающих Перьев", { folder: F_MYST, group: "mystic", w: 0, r: 5,
    effects: { chaosMod: "feathers", patron: "tzeentch", apVsWarpWeapon: true, forceField: { rating: 50, rearRating: 90, kind: "warp-dome", zones: "all" } },
    desc: "Плащ из перьев Тзаангоров (Тзинч). Носитель с Покровительством Тзинча: не перегружающийся чародейский щит-купол 1–50 (1–90 с задней арки 90°), ×2 AP против атак союзников (×3 с задней арки), AP против Варп-Оружия." }),

  // ── Книга Трона Revised, гл. V: Анти-Варп и Серые Рыцари ──
  AM("Hexagrammic Wards / Гексаграммические Обереги", { folder: F_MYST, group: "mystic", w: 4, r: 4, act: true, book: "throne",
    req: "Высокотехнологичная броня; несовместимы с Hexagrammatic Seals и Second Skin",
    effects: { skillBonuses: [{ skill: "psy", value: -10, cond: "Псайкеры в радиусе 6 м (кроме Серых Рыцарей в Эгиде)" }] },
    desc: "Книга Трона Revised (стр. 177–178). Обслуживание: FL (Archeotech)+10 и FL (Warp)+20. Активация Полным действием + кодовое слово (модуль смыкания R: 3 → Полудействие). В радиусе 6 м: положительное Истончение Завесы −1 (мин. 0); все псайкеры (кроме Серых Рыцарей в своей Эгиде) получают −10 к психотестам и +10 к Феноменам. Два оберега в 6 м взаимно гасятся (>1 мин → перегорание, ремонт 1 смена)." }),
  AM("Pentagrammic Wards / Пентаграммические Обереги", { folder: F_MYST, group: "mystic", w: 1.5, r: 4, act: true, book: "throne",
    req: "Гравировка на броне или переносной оберег; несовместимы с Second Skin",
    effects: {
      forceField: { rating: 20, rearRating: 0, kind: "warp-deflector", zones: "all" },
      skillBonuses: [{ skill: "wp", value: 15, cond: "Встречные W против Одержимости, психосил и Демон. Присутствия" }]
    },
    desc: "Книга Трона Revised (стр. 178). Активация Полным действием + кодовое слово: Чародейский щит-дефлектор 1–20/– против естественного оружия и психосил Демонов + +15 на встречные W против Одержимости, психосил и Демонического Присутствия (не складывается с Эгидой/Hexagrammatic Seals). Круг Изоляции (3 м, W.b ч макс. 6 ч): −20 на ритуал, Inf 35 (стационарные R: 5 → −20 с Warp Instability). Повреждённый (SL Occult+10) даёт +30 к психотестам против носителя." }),
  AM("Aegis Modification / Модификация Эгида", { folder: F_MYST, group: "mystic", w: 5, r: 5, book: "throne",
    req: "Имперская Силовая или Терминаторская броня; заменяет и несовместима с Hexagrammatic Seals, Аллари и Врантин",
    effects: {
      apVsWarpWeapon: true,
      skillBonuses: [
        { skill: "wp", value: 20, cond: "Встречные тесты против психосил и демонической Одержимости" },
        { skill: "psy", value: -10, cond: "Психотесты (для не-Серых Рыцарей)" }
      ]
    },
    desc: "Книга Трона Revised (стр. 180). AP работает против Warp Weapon; +20 на встречные тесты против психосил и демонической Одержимости (не-СР псайкерам −10 на психотесты). НЕ даёт иммунитет к Демоническому Присутствию и Fear (1). После пробития AP демоном/психосилой/Force/Sanctified/Warp/Руническим оружием требует 1 ч освящения и ремонта (Trade Armourer+0 или SL Occult+0); каждый пропуск снижает бонус +20 на −5." })
];

// Модификации и системы брони из docx «Книги Аэльдари» (aeldari-gear-ext.mjs).
for (const x of AEL_AMODS_EXT) {
  const eff = { ...(x.effects || {}) };
  eff.addProps = eff.addProps || x.wp || [];
  if (x.effects?.propRatings) eff.propRatings = { ...x.effects.propRatings };
  _ARMOR_MODS_LIBRARY.push(AM(x.name, {
    folder: x.folder, group: x.group || "general", r: x.r, req: x.req, act: !!x.act,
    book: x.book || "aeldari", desc: x.desc, effects: eff
  }));
}

_ARMOR_MODS_LIBRARY.push(...MECHANICUM_ARMOR_MODS);

export const ARMOR_MODS_LIBRARY = _ARMOR_MODS_LIBRARY;
