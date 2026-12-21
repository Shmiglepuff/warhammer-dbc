// module/constants/mechanicum-arsenal.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Книга «Арсенал Механикум, Сервиторы, Скитарии и тому подобное» (DoomBC)
//  Чистый листовой модуль L0 (без импортов из combat/automation/apps/sheets):
//   • Оружие Механикум: 21 стрелковое/метательное + 5 рукопашных + 1 щит + 2 имплантных
//   • Боеприпасы и расходники оружия (4)
//   • Броня Механикум и Катафронов (3)
//   • Импланты и Кибернетика Механикум (14, вкл. интегрированные Боевые Латы Сикарийца)
//   • Снаряжение, Реликвии и Расходники (9) + Инструмент (1) + Модификация брони (1)
//   • Черты Миньонов (Base of Servitor, Cherub) и уникальные черты Сервиторов/Машин
//   • Техника: Автомата Паттерна Санкционат (Sanctionner Pattern Automata) + уникальные орудия
//  Правило книги: Редкость ВСЕГО снаряжения Механикум поднимается на +1 для не-Механикум.
// ════════════════════════════════════════════════════════════════════════════

export const MECHANICUM_BOOK_KEY = "mechanicum";
export const MECHANICUM_SOURCE   = "Механикум и Сервиторы";

const ITEM_ART = (slug) => `systems/warhammer-dbc/assets/mechanicum/items/${slug}.webp`;
const ACTOR_ART = (slug) => `systems/warhammer-dbc/assets/mechanicum/actors/${slug}.webp`;
const IMG_WEAPON = "icons/svg/sword.svg";
const IMG_AMMO   = "icons/svg/target.svg";
const IMG_ARMOR  = "icons/svg/shield.svg";
const IMG_MOD    = "icons/svg/upgrade.svg";
const IMG_GEAR   = "icons/svg/item-bag.svg";
const IMG_TRAIT  = "icons/svg/item-bag.svg";
const IMG_VEH    = "systems/warhammer-dbc/assets/actor-icons/vehicle.svg";

const prop = (key, rating = 0, rating2 = 0) => ({ key, rating, rating2 });
const FX0 = {
  charBonusStat: "", charBonusValue: 0, charBonuses: [], charValueBonuses: [],
  armourAll: 0, naturalArmour: 0, machine: 0,
  naturalArmourBody: 0, naturalArmourArms: 0,
  apAll: 0, apHead: 0, apBody: 0, apArms: 0, apLegs: 0,
  tbAbsorption: 0, tbAbsorptionBody: 0,
  fearRating: 0, sizeMod: 0, sizeMin: 0, initMod: 0, speedMod: 0, woundsBonus: 0,
  flyer: 0, reactionsMod: 0
};
const fx = (e = {}) => ({
  ...FX0,
  ...e,
  charBonuses: e.charBonuses ? e.charBonuses.map(x => ({ ...x })) : [],
  charValueBonuses: e.charValueBonuses ? e.charValueBonuses.map(x => ({ ...x })) : []
});
const TRAIT_FX0 = { charBonusStat: "", charBonusValue: 0, armourAll: 0, fearRating: 0, sizeMod: 0 };

const F_RANGED = ["Механикум", "Стрелковое"];
const F_THROWN = ["Механикум", "Гранаты"];
const F_MELEE  = ["Механикум", "Рукопашное"];
const F_IMPL_W = ["Механикум", "Имплантное"];
const F_ARMOR  = ["Механикум", "Броня"];

function rangedW(name, o) {
  return {
    name,
    type: "weapon",
    img: o.img || IMG_WEAPON,
    folder: o.folder || F_RANGED,
    system: {
      book: MECHANICUM_BOOK_KEY,
      source: MECHANICUM_SOURCE,
      weaponClass: o.cls || "basic",
      weaponType: o.wtype || "exotic",
      range: o.range ?? 30,
      balance: o.balance ?? 0,
      rof_single: o.rof?.[0] ?? 1,
      rof_semi: o.rof?.[1] ?? 0,
      rof_full: o.rof?.[2] ?? 0,
      damage: o.damage ?? "0",
      damageType: o.dmgType || "energy",
      damageSubtype: o.dmgSub || "",
      penetration: o.pen ?? 0,
      magazineCur: o.clip ?? 0,
      magazineMax: o.clip ?? 0,
      reload: o.reload ?? "1",
      quality: "common",
      availability: o.r ?? 0,
      weight: o.weight ?? 0,
      weaponProps: o.props || [],
      rangeBands: o.rangeBands || [],
      special: o.special || "",
      description: o.description || o.special || ""
    }
  };
}

function meleeW(name, o) {
  return {
    name,
    type: "weapon",
    img: o.img || IMG_WEAPON,
    folder: o.folder || F_MELEE,
    system: {
      book: MECHANICUM_BOOK_KEY,
      source: MECHANICUM_SOURCE,
      weaponClass: "melee",
      weaponType: o.wtype || "power",
      range: o.reach ?? 1,
      balance: o.balance ?? 0,
      grips: o.grips || "1р",
      profileLabel: o.profileLabel || "",
      rof_single: 0, rof_semi: 0, rof_full: 0,
      damage: o.damage || "1d10",
      damageType: o.dmgType || "energy",
      damageSubtype: o.dmgSub || "",
      penetration: o.pen ?? 0,
      magazineCur: 0, magazineMax: 0, reload: "–",
      quality: "common",
      availability: o.r ?? 0,
      weight: o.weight ?? 0,
      weaponProps: o.props || [],
      rangeBands: o.rangeBands || [],
      ...(o.gripProps2h ? { gripProps2h: o.gripProps2h } : {}),
      ...(o.shieldAP != null ? {
        shieldAP: o.shieldAP,
        shieldZones: o.shieldZones || "",
        shieldForm: o.shieldForm || "Каплевидный"
      } : {}),
      special: o.special || "",
      description: o.description || o.special || ""
    }
  };
}

// ════════════════════════════════════════════════════════════════════════════
//  1. ОРУЖИЕ МЕХАНИКУМ (29 позиций: 21 стрелковое/гранаты + 6 рукоп./щит + 2 имплант.)
// ════════════════════════════════════════════════════════════════════════════
export const MECHANICUM_WEAPONS = [
  // ── Стрелковое ──
  rangedW("Voltlock Handgun / Ручной Вольтлок Пистолет", {
    img: ITEM_ART("voltlock-handgun"),
    cls: "pistol", wtype: "laser", range: 40, rof: [1, 3, 0],
    damage: "2d10+3", dmgType: "energy", dmgSub: "Ls", pen: 4, clip: 30, reload: "1",
    weight: 5, r: 3,
    props: [prop("cognis"), prop("deflagrate", 3), prop("reliable")],
    special: "Las · Пистолет · +Bayonet (штык). Крафт и Ремонт этого оружия получают бонус +30. Редкость +1 для не-Механикум.",
    description: "Пистолеты на основе волькитного оружия, адаптированные Механикум для когорт боевых пилигримов. Ныне в основном встречаются у Тёмных Механикум. Встроенное крепление под штык (+Bayonet). Крафт и Ремонт получают +30."
  }),
  rangedW("Voltlock Arquebus / Вольтлок Аркебуза", {
    img: ITEM_ART("voltlock-arquebus"),
    cls: "basic", wtype: "laser", range: 100, rof: [1, 3, 4],
    damage: "2d10+6", dmgType: "energy", dmgSub: "Ls", pen: 4, clip: 60, reload: "2",
    weight: 10, r: 4,
    props: [prop("cognis"), prop("deflagrate", 4), prop("reliable")],
    special: "Las · Дл. Винтовка · +Bayonet (штык). Крафт и Ремонт этого оружия получают бонус +30. Редкость +1 для не-Механикум.",
    description: "Винтовки боевых пилигримов для стрелковых дуэлей и подавления сериями выстрелов; ныне почти исключительно у Тёмных Механикум. Встроенный штык (+Bayonet). Крафт и Ремонт получают +30."
  }),
  rangedW("Vengeance Grenade Launcher / Гранатомёт «Возмездие»", {
    img: ITEM_ART("vengeance-grenade-launcher"),
    cls: "launcher", wtype: "launcher", range: 60, rof: [1, 0, 0],
    damage: "0", dmgType: "blast", pen: 0, clip: 5, reload: "2",
    weight: 7, r: 2,
    props: [prop("imprecise"), prop("revolver")],
    special: "Launcher · Винтовка · Урон: Выстрелы. Клейкие гранаты: после 10 м полёта прилипают к цели/укрытию (отрыв: Полудействие, Athletics(S)−10; при 3+ Провалах прилипает рука — освобождение Athletics(S)+20). Подрыв выстрелом либо Свободным действием (в т.ч. не в свой ход) при модификации гранаты микро-когитатором (R −1); в ЭМИ удалённый подрыв не работает. После 20 выстрелов нужен картридж клея (R −1).",
    description: "Уникальный паттерн мира-кузницы Грайя, прославленный Ультрамарином Титом. Заряды закрепляются на целях и укрытиях затвердевающей клейкой жидкостью и подрываются дистанционно руной у спускового крючка."
  }),
  rangedW("Vengeance Grenade Launcher (Legion) / Гранатомёт «Возмездие» (Легион)", {
    img: ITEM_ART("vengeance-grenade-launcher"),
    cls: "launcher", wtype: "launcher", range: 60, rof: [1, 0, 0],
    damage: "0", dmgType: "blast", pen: 0, clip: 5, reload: "2",
    weight: 15, r: 2,
    props: [prop("imprecise"), prop("revolver"), prop("legion")],
    special: "Launcher · Винтовка [Legion] · Урон: L.Выстрелы. Клейкие гранаты (после 10 м прилипают; отрыв Athletics(S)−10, 3+ провала — прилипает рука; удалённый подрыв Свободным действием при модификации R −1; не работает в ЭМИ). Картридж клея (R −1) на 20 выстрелов.",
    description: "Легион-версия гранатомёта «Возмездие» паттерна Грайя под легионные гранаты."
  }),
  rangedW("Vanaheim Shotgun / Дробовик Ванахейм", {
    cls: "basic", wtype: "solid", range: 30, rof: [1, 2, 4],
    damage: "1d10+5", dmgType: "impact", pen: 0, clip: 24, reload: "2",
    weight: 4.5, r: 0,
    props: [prop("recoil", 4), prop("reliable"), prop("scatter")],
    special: "SP · Винтовка · +Chain Bayonet (цепной штык), +Red-Dot (лазерный прицел). Редкость +1 для не-Механикум.",
    description: "Паттерн штурмового дробовика законников миров-кузниц и мануфакторумов для подавления мятежей и ближнего боя. Оснащён цепным штыком и целеуказателем Red-Dot."
  }),
  rangedW("Phosphex Pistol / Фосфексный Пистолет", {
    img: ITEM_ART("phosphex-pistol"),
    cls: "pistol", wtype: "exotic", range: 25, rof: [1, 3, 0],
    damage: "2d10+3", dmgType: "energy", dmgSub: "Fl", pen: 6, clip: 6, reload: "2",
    weight: 2, r: 5,
    props: [prop("corrosive", 4), prop("flame", 0), prop("linger", 0), prop("rad", 0), prop("revolver"), prop("toxic", 3)],
    special: "Ex(Phosphex) · Пистолет · Flame (2d10), Linger (2d10), Rad (2d10). Архимагос снижает редкость при реквизиции до 4; иначе редкость снизить НЕЛЬЗЯ. Боеприпасы: Капсула Фосфекса (R 3).",
    description: "Оружие чести с утраченным СШК фосфекса, отмечающее владельца правом даровать жестокую погибель. Капсулы фосфекса (R 3) — величайшая редкость."
  }),
  rangedW("Phosphex Incinerator Cannon / Фосфексное Сжигающее Орудие", {
    cls: "heavy", wtype: "exotic", range: 30, rof: [1, 2, 0],
    damage: "3d10+8", dmgType: "energy", dmgSub: "Fl", pen: 8, clip: 6, reload: "5",
    weight: 25, r: 5,
    props: [prop("corrosive", 5), prop("flame", 0), prop("legion"), prop("linger", 0), prop("rad", 0), prop("spray"), prop("toxic", 4)],
    special: "Ex(Phosphex) · Тяжёлое · Flame (2d10), Linger (2d10), Rad (2d10). Установка только на Терминаторский доспех или сопоставимого по габаритам персонажа. Тёмные Ангелы (Чемпион Терминатор / аналогичный статус Чистых) снижают редкость до 4; иначе снизить НЕЛЬЗЯ. Баки: R 3.",
    description: "Сверхтяжёлый фосфексный огнемёт эпохи ВКП и Ереси Хоруса, сохранившийся в глубинных арсеналах Тёмных Ангелов и Непрощённых."
  }),
  rangedW("Phosphex Grenade / Фосфексная Граната", {
    folder: F_THROWN, cls: "thrown", wtype: "exotic", range: 0, rof: [1, 0, 0],
    damage: "3d10", dmgType: "energy", dmgSub: "Fl", pen: 4, clip: 0, reload: "–",
    weight: 1, r: 3,
    props: [prop("blast", 2), prop("corrosive", 4), prop("flame", 0), prop("linger", 0), prop("rad", 0), prop("toxic", 3)],
    special: "Метательное (S.b×3 м) · Flame (2d10), Linger (1d10), Rad (2d10). Редкость реквизиции этого оружия НИКАК нельзя снизить.",
    description: "Редчайшие фосфексные гранаты из личных арсеналов Доминусов и вольных скитариев."
  }),
  rangedW("Phosphex Grenade (Legion) / Фосфексная Граната (Легион)", {
    folder: F_THROWN, cls: "thrown", wtype: "exotic", range: 0, rof: [1, 0, 0],
    damage: "3d10", dmgType: "energy", dmgSub: "Fl", pen: 4, clip: 0, reload: "–",
    weight: 2, r: 4,
    props: [prop("blast", 3), prop("corrosive", 4), prop("flame", 0), prop("legion"), prop("linger", 0), prop("rad", 0), prop("toxic", 3)],
    special: "Метательное [Legion] · Blast (3), Flame (2d10), Linger (2d10), Rad (2d10). Редкость реквизиции НИКАК нельзя снизить.",
    description: "Легионная версия фосфексной гранаты с расширенным радиусом и удвоенной длительностью горения фосфекса."
  }),
  rangedW("Phosphor Torch / Фосфорный Факел", {
    img: ITEM_ART("phosphor-torch"),
    cls: "basic", wtype: "flame", range: 25, rof: [1, 0, 0],
    damage: "1d10+9", dmgType: "energy", dmgSub: "Fl", pen: 2, clip: 6, reload: "2",
    weight: 8, r: 2,
    props: [prop("blinding", 0), prop("flame", 0), prop("linger", 0), prop("scatter"), prop("spray")],
    special: "Flame · Дл. Винтовка · Flame (2d10), Linger (1d10). Режим очистки: можно снизить Dmg до 0, увеличив Spray до 90° и Rng на +10 м (Flame такой атаки действует только на растения, трупы и т.п.). Scatter отражает жар на сверхкороткой дистанции.",
    description: "Очищающий фосфорный огнемёт птераксиев-стерилизаторов для выжигания укрытий и заражённых зон."
  }),
  rangedW("Incendine Igniter / Инцендиновый Зажигатель", {
    cls: "basic", wtype: "flame", range: 15, rof: [1, 0, 0],
    damage: "1d10+6", dmgType: "energy", dmgSub: "Fl", pen: 0, clip: 6, reload: "2",
    weight: 6, r: 0,
    props: [prop("flame", 0), prop("linger", 0), prop("spray")],
    special: "Flame · Винтовка · Linger (1d5). Сужение струи: перед атакой можно снижать угол Spray шагами по 5° вплоть до 0°; каждый шаг даёт +1 Dmg, каждые 2 шага +1 Pen. При 0° оружие теряет Spray (не работает по Ордам / Пироманьяк) и Linger.",
    description: "Модифицированный огнемёт боевых сервиторов (класса Инсендио) под контролем техножреца, позволяющий фокусировать струю в прожигающий луч."
  }),
  rangedW("Cognis Flamer / Когнис Огнемёт", {
    cls: "pistol", wtype: "flame", range: 20, rof: [1, 0, 0],
    damage: "1d10+6", dmgType: "energy", dmgSub: "Fl", pen: 0, clip: 2, reload: "2",
    weight: 3.5, r: 2,
    props: [prop("cognis"), prop("flame", 0), prop("linger", 0), prop("spray")],
    special: "Flame · Пистолет · Linger (1d5) · Высокотехнологичное. Авто-Караул Духа Машины: если владелец недееспособен — перехватывает управление с BS=I и P=I по ближайшим врагам. Если владелец не атаковал в свой ход — все Когнис Огнемёты не в руках (кроме заменяющих руки) входят в Караул. Максимум активных одновременно: P.b.",
    description: "Огнемёт с бдительным Духом Машины, устанавливаемый на Катафронов и механодендриты техножрецов."
  }),
  rangedW("D'Laku Crusade-Pattern Hellgun / Д'Лакуйский Хеллган Походного Паттерна", {
    cls: "basic", wtype: "laser", range: 100, rof: [1, 3, 6],
    damage: "1d10+7", dmgType: "energy", dmgSub: "Ls", pen: 7, clip: 60, reload: "2",
    weight: 4, r: 3,
    props: [prop("felling", 2), prop("recharge"), prop("storm", 2), prop("surge", 5)],
    special: "Las · Винтовка · +Power Setting (регулировка мощности). Хотшот эпохи ВКП/Ереси с высокой плотностью огня (ранцевое питание на 60 выстрелов).",
    description: "Хотшот-лазган боевых пилигримов Великого Крестового Похода и Ереси Хоруса с ранцевым питанием."
  }),
  rangedW("Voltaic Blaster / Вольтаик Бластер", {
    img: ITEM_ART("voltaic-blaster"),
    cls: "pistol", wtype: "exotic", range: 30, rof: [1, 0, 0],
    damage: "1d10+10", dmgType: "energy", dmgSub: "El", pen: 4, clip: 5, reload: "2",
    weight: 3.5, r: 4,
    props: [prop("arc", 8, 2), prop("haywire", 1), prop("imprecise"), prop("shocking")],
    special: "Exotic · Пистолет · Arc (8/2d10) — дуги имеют Haywire (0) и Shocking. Биологические цели при провале Shocking получают Усталость = Степени Провала. Игнорирует бонус AP от Machine; цели с Machine не могут автопроходить/перебрасывать Shocking и получают 1 Непоглощённый E урон в голову за каждый Провал. Перманентный −20 на Соц. тесты (кроме Запугивания) против Корпускариев и Электрожрецов.",
    description: "Энергетический бластер, выбивающий жизненную и Движущую Силу. Ненавидим Корпускариями и Электрожрецами."
  }),
  rangedW("Arc Blaster / Дуговой Бластер", {
    img: ITEM_ART("arc-blaster"),
    cls: "basic", wtype: "exotic", range: 30, rof: [1, 0, 0],
    damage: "2d10+7", dmgType: "energy", dmgSub: "El", pen: 4, clip: 30, reload: "10",
    weight: 15, r: 2,
    props: [prop("arc", 8, 2), prop("combi"), prop("haywire", 0), prop("imprecise")],
    special: "Ex(Arc) · Винтовка · Arc (8/2d10), Combi, Haywire (0), Imprecise. Легко интегрируется в броню и системы гастариев-экстерминаторов.",
    description: "Дуговой бластер манипул гастариев-экстерминаторов, не требующий индивидуальной подгонки под броню."
  }),
  rangedW("Eradication Pistol / Искореняющий Пистолет", {
    img: ITEM_ART("eradication-pistol"),
    cls: "pistol", wtype: "exotic", range: 10, rof: [1, 0, 0],
    damage: "1d10+4", dmgType: "energy", pen: 3, clip: 2, reload: "2",
    weight: 4, r: 4,
    props: [prop("cognis")],
    rangeBands: [
      { label: "3–7 м", dice: 1, pen: 3 },
      { label: "до 3 м", dice: 2, pen: 6 }
    ],
    special: "Exotic · Пистолет · Молекулярный распад: на дистанции 3–7 м получает +1d10 Dmg и +3 Pen; на дистанции ≤ 3 м получает +2d10 Dmg и +6 Pen.",
    description: "Оружие последнего довода Архимагосов и Доминусов, разрушающее молекулярные связи цели в упор."
  }),
  rangedW("Aegis Anbaric Shock Blaster Pistol / Шоковый Пистолет-Бластер «Эгида Анбарик»", {
    cls: "pistol", wtype: "exotic", range: 25, rof: [1, 0, 0],
    damage: "0", dmgType: "energy", dmgSub: "El", pen: 0, clip: 5, reload: "½",
    weight: 4.5, r: 4,
    props: [prop("haywire", 0), prop("shocking")],
    special: "Exotic · Пистолет · Не наносит урона. Интенсивность Haywire бросает 1d10+5, а тесты против Shocking получают штраф −40.",
    description: "Оружие СШК Эгида времён Крестового Похода Энгевин (Каликсис), перегружающее нервную систему и аугметику мощными ЭМИ-импульсами."
  }),
  rangedW("Neutron Fusil / Нейтронная Фузея", {
    img: ITEM_ART("neutron-fusil"),
    cls: "heavy", wtype: "exotic", range: 80, rof: [1, 0, 0],
    damage: "5d10+10", dmgType: "energy", dmgSub: "Ls", pen: 10, clip: 5, reload: "5",
    weight: 40, r: 3,
    props: [prop("concussive", 2), prop("haywire", 1), prop("imprecise"), prop("proven", 3)],
    special: "Exotic · Тяжёлое · Перед прочими эффектами наносит 2d10 всем укрытиям на пути. При Экстр. уроне или 10+ Непоглощённого урона луч пробивает цель насквозь, теряя −1d10 за каждую следующую цель. Шаблон Haywire не теряет интенсивность 2 раунда по технике и складывается с другими Фузеями. Без интеграции в Руку-оружие получает Recharge; даже встроенная требует удержания второй рукой/мехадендритом (иначе Незакреплённое).",
    description: "Ужасающее тяжёлое нейтронное орудие гастариев-фузилёров, пробивающее строй врагов, укрытия и электронику техники."
  }),
  rangedW("Cant Grenade / Кант-Граната", {
    folder: F_THROWN, cls: "thrown", wtype: "exotic", range: 0, rof: [1, 0, 0],
    damage: "0", dmgType: "energy", pen: 0, clip: 0, reload: "–",
    weight: 0.5, r: 2,
    props: [prop("blast", 12), prop("linger", 0)],
    special: "Метательное · Blast (12/6/3), Linger (1d5). Три зоны одновременно: Blast (12) — глушит вокс; Blast (6) — рвёт Ноосферу и команды по ней; Blast (3) — авто-оглушает сервиторов/безвольных роботов на 5 раундов, скитариям T−30 (или Беспомощность на Провалы раундов; со взломанной лояльностью +60, при провале Оглушение), отменяет и блокирует все Техночудеса кроме Аниматеургии, снимает коды защиты/лояльности на время Оглушения. Демонически одержимые и носители Рунических цепей иммунны.",
    description: "Скрапкод-граната, обрушивающая волну бинарного шума на Вокс, Ноосферу и контуры подчинения сервиторов и скитариев."
  }),
  rangedW("Arc Grenade / Дуговая Граната", {
    folder: F_THROWN, cls: "thrown", wtype: "exotic", range: 0, rof: [1, 0, 0],
    damage: "1d10+8", dmgType: "energy", dmgSub: "El", pen: 4, clip: 0, reload: "–",
    weight: 0.5, r: 1,
    props: [prop("arc", 5, 1), prop("blast", 3), prop("haywire", 3)],
    special: "Метательное · Arc (5/1d10), Blast (3), Haywire (3). Дуги имеют Haywire (0). Кубик, вызвавший дугу, перебрасывается с рейтингом Arc +1 каскадно до промаха, затем рейтинг сбрасывается. Если кубик не вызвал дугу — автоматически создаёт 2 дуги без урона, но с Haywire (0).",
    description: "Импульсная граната птераксиев-преследователей для каскадной перегрузки машин и поражения пехоты."
  }),
  rangedW("Grav-Wave Shock Grenade / Грав-Волновая Шоковая Граната", {
    folder: F_THROWN, cls: "thrown", wtype: "exotic", range: 0, rof: [1, 0, 0],
    damage: "0", dmgType: "impact", pen: 0, clip: 0, reload: "–",
    weight: 4, r: 2,
    props: [prop("blast", 5)],
    special: "Метательное / Мина · Blast (5). Пехота в зоне: тест T−20 или SPD=1 (если не ниже) и запрет Бега на Провалы раундов. Техника (кроме Сверхтяжёлой): Operate−30+(10×Размер) или на Провалы раундов SPD=2, Манёвренность=0, только Малый Ход; экипаж получает неизбегаемое Concussive (−1).",
    description: "Тяжёлая минная гравитационная граната, останавливающая гусеницы бронетехники и прижимающая пехоту к земле."
  }),

  // ── Рукопашное и боевой щит ──
  meleeW("Breacher / Прорыватель", {
    img: ITEM_ART("breacher"),
    wtype: "exotic", grips: "2р", profileLabel: "Бур", reach: 2,
    damage: "3d10+6", dmgType: "rending", pen: 5, balance: -2, weight: 20, r: 1,
    props: [prop("contained"), prop("extreme", 9), prop("tearing"), prop("imprecise"), prop("reinforced"), prop("wrecker", 5)],
    special: "Ex(Mining) · 2р · Тяжёлое импровизированное оружие. Накопление пробития: +5 Pen за каждое попадание по одной и той же цели (вплоть до 40 Pen); по другой цели копится свой счётчик. За Раунд без попаданий по цели теряет −10 Pen (до минимума 5 Pen).",
    description: "Адамантиевый проходческий бур с генераторами дробящих полей; обычно интегрируется в руку сервитора либо переносится на ручной раме."
  }),
  meleeW("Control Stave / Посох Контроля", {
    img: ITEM_ART("control-stave"),
    wtype: "power", grips: "1р [2р]", profileLabel: "Булава", reach: 3,
    damage: "1d10+6", dmgType: "energy", pen: 7, balance: -1, weight: 1, r: 3,
    props: [prop("imprecise"), prop("powerField")],
    gripProps2h: [{ key: "concussive", rating: 0 }],
    special: "Power · 1р [2р] · Булава · В двуручном хвате (2р) получает Concussive (0). Требует активный имплант «Корона Маршала»: позволяет перебрасывать все тесты Командования скитариями и даёт доп. Полудействие на Командование скитариями через Ноосферу.",
    description: "Также известен как Посох Аукторит — регалия Маршалов Скитариев по обе стороны Схизмы, усиливающая ноосферные командные импульсы."
  }),
  meleeW("Corposant Stave / Посох Корпосант", {
    wtype: "shock", grips: "2р", profileLabel: "Посох", reach: 4,
    damage: "2d10+6", dmgType: "energy", dmgSub: "El", pen: 0, balance: 1, weight: 2, r: 4,
    props: [prop("arc", 8, 2), prop("contained"), prop("reinforced"), prop("shocking")],
    special: "Shock · 2р · Посох · Rng 2–4 · Arc (8/2d10). Доктрина Люминен: увеличивает дальность всех Техночудес Доктрины Люминен; «Люминен Шок» получает дальность (I.b + макс. Rng оружия)×5 м; в Техночудесах Доктрины Люминен заменяет все ½ I.b на полный I.b.",
    description: "Редкий символ корпускариев («Посох Огней Эльмоса»), многократно усиливающий манифестации Движущей Силы."
  }),
  meleeW("Phase Claw / Фазовая Клешня", {
    img: ITEM_ART("phase-claw"),
    wtype: "power", grips: "Л", profileLabel: "Когти.Р", reach: 0,
    damage: "2d10", dmgType: "energy", pen: 10, balance: -2, weight: 2, r: 4,
    props: [prop("crunch"), prop("mighty"), prop("powerField"), prop("reinforced")],
    special: "Power · Л · Когти.Р · Устанавливается как бионика вместо ладони и не может быть снята. Три пальца (возможны трудности при особо тонких работах), но сравнима с силовым кулаком Астартес.",
    description: "Почти утраченная компактная силовая клешня маршалов скитариев из корпусов боевых пилигримов."
  }),
  meleeW("Hydraulic Claw / Гидравлическая Клешня", {
    img: ITEM_ART("hydraulic-claw"),
    wtype: "exotic", grips: "Л+П", profileLabel: "Когти.Р", reach: 0,
    damage: "2d10+20", dmgType: "impact", dmgSub: "Cr", pen: 0, balance: -2, weight: 50, r: 3,
    props: [prop("crunch"), prop("imprecise"), prop("mighty"), prop("powerField")],
    special: "Exotic · Л+П · Когти.Р · Бионика вместо руки (нельзя снять, не пригодна для тонких работ). Даёт +20 S и Unnatural S (8) при использовании этой руки (учтено в профиле с Mighty), считается за 3 руки в Борьбе. Снижает A на −10 у персонажей Размера ≤ 0 без Фрейма Доминуса, Секутора или Архимагоса.",
    description: "Тяжёлая боевая клешня сервиторов Катафрон, смазанная маслом спящих титанов."
  }),
  meleeW("Mag-Inverter Shield / Маг-Инвертирующий Щит", {
    img: ITEM_ART("mag-inverter-shield"),
    wtype: "lowtech", grips: "1р+П", profileLabel: "Каплевидный щит", reach: 3,
    damage: "1d5", dmgType: "energy", pen: 0, balance: 0, weight: 4, r: 3,
    props: [prop("defensive"), prop("reinforced")],
    shieldAP: 5, shieldZones: "Т+Р1+(Г)/(Н1+Н2)", shieldForm: "Каплевидный",
    special: "Primary · 1р+П · AP 5 · Защита: Т+Р1+(Г)/(Н1+Н2). Считается как 2 персонажа с Лорикой Кирофатис. После получения Попадания тест T+0: за каждый Успех (макс. I.b) добавляет +2 Dmg к следующей атаке Дуговой Пикой ИЛИ +5 к Рейтингу Силового Щита на следующую атаку.",
    description: "Древнейший инверсионный щит Аксиархов Секутариев, преобразующий кинетическую и энергетическую мощь вражеских ударов в заряд Дуговой Пики или силового щита."
  }),

  // ── Имплантные боевые профили (связаны с имплантами через linkedWeapon) ──
  meleeW("Mnemonic Inload Spike (имплант) / Мнемонический Загрузочный Шип (имплант)", {
    folder: F_IMPL_W, wtype: "primitive", grips: "Встр.", profileLabel: "Нож", reach: 5,
    damage: "1d5+1", dmgType: "rending", pen: 2, balance: 0, weight: 0, r: 2,
    props: [prop("primitive")],
    special: "Rng 3–5 (Poor.Q: Rng 1, только по обездвиженным). Профиль примитивного ножа с модификацией Mono (Pen 2, без снижения урона от Primitive). Боевой ввод в неверный порт (обычно Сочленение −40): встречный Tech-Use(I)+10 vs Tech-Use(I)+0 или T+0 — за Провал урон в I (техножрец/вольный скитарий) или 1 Усталость (сервитор/подчинённый скитарий).",
    description: "Боевой профиль импланта «Мнемонический Загрузочный Шип»."
  }),
  rangedW("Metalican Lung Exhale / Активный Выдох Металиканских Лёгких", {
    folder: F_IMPL_W, cls: "pistol", wtype: "flame", range: 10, rof: [1, 0, 0],
    damage: "1d10+4", dmgType: "chemical", dmgSub: "Tx", pen: 0, clip: 0, reload: "–",
    weight: 0, r: 4,
    props: [prop("spray"), prop("corrosive", 2), prop("rad", 0), prop("toxic", 1)],
    special: "Боевой профиль режима «Активный Выдох» Металиканских Лёгких (профиль пистолета-огнемёта, C(Tx), без Flame/Linger; Corrosive (2), Rad (1d5), Toxic (1); ×3 против растений). Good.Q: +1 Corrosive/Toxic и Rad → 1d10. Best.Q: +Linger (2d10).",
    description: "Ядовитое облако активного выдоха кибернетических Металиканских Лёгких."
  })
];

// ════════════════════════════════════════════════════════════════════════════
//  2. БОЕПРИПАСЫ И РАСХОДНИКИ ОРУЖИЯ МЕХАНИКУМ (4 позиции)
// ════════════════════════════════════════════════════════════════════════════
const F_AMMO = ["Механикум", "Боеприпасы"];
export const MECHANICUM_AMMO = [
  {
    name: "Phosphex Capsule / Капсула Фосфекса",
    type: "ammo", img: IMG_AMMO, folder: F_AMMO,
    system: {
      book: MECHANICUM_BOOK_KEY, source: MECHANICUM_SOURCE,
      description: "Запасная герметичная капсула с фосфексом для Фосфексного Пистолета (6 выстрелов). Редкость R 3 (+1 для не-Механикум).",
      notes: "", weaponTypes: ["exotic"], ammoCategory: "mechanus",
      rarity: 3, availability: 3, quantity: 1, weight: 0.5,
      attackMod: 0, damageMod: 0, damageDiceMod: 0, damageTypeOverride: "", damageSubtype: "Fl",
      penetrationMod: 0, rangeMod: 0, rangeMultiplier: 1.0, reliabilityMod: 0, clipMult: 1.0,
      addedProps: [], removedProps: [], condMods: [],
      special: "Боеприпас для Phosphex Pistol (R 3)."
    }
  },
  {
    name: "Phosphex Tank / Бак Фосфекса",
    type: "ammo", img: IMG_AMMO, folder: F_AMMO,
    system: {
      book: MECHANICUM_BOOK_KEY, source: MECHANICUM_SOURCE,
      description: "Сверхтяжёлый баллон фосфекса для Фосфексного Сжигающего Орудия (6 выстрелов). Редкость R 3 (+1 для не-Механикум).",
      notes: "", weaponTypes: ["exotic", "flame"], ammoCategory: "flame_fuel",
      rarity: 3, availability: 3, quantity: 1, weight: 4,
      attackMod: 0, damageMod: 0, damageDiceMod: 0, damageTypeOverride: "", damageSubtype: "Fl",
      penetrationMod: 0, rangeMod: 0, rangeMultiplier: 1.0, reliabilityMod: 0, clipMult: 1.0,
      addedProps: [], removedProps: [], condMods: [],
      special: "Боеприпас для Phosphex Incinerator Cannon (R 3)."
    }
  },
  {
    name: "Vengeance Adhesive Cartridge / Картридж клейкой жидкости («Возмездие»)",
    type: "ammo", img: IMG_AMMO, folder: F_AMMO,
    system: {
      book: MECHANICUM_BOOK_KEY, source: MECHANICUM_SOURCE,
      description: "Сменный картридж быстротвердеющей адгезионной жидкости для гранатомёта «Возмездие». Хватает на 20 выстрелов.",
      notes: "", weaponTypes: ["launcher"], ammoCategory: "mechanus",
      rarity: -1, availability: -1, quantity: 1, weight: 0.5,
      attackMod: 0, damageMod: 0, damageDiceMod: 0, damageTypeOverride: "", damageSubtype: "",
      penetrationMod: 0, rangeMod: 0, rangeMultiplier: 1.0, reliabilityMod: 0, clipMult: 1.0,
      addedProps: [], removedProps: [], condMods: [],
      special: "Дозаправка адгезива на 20 выстрелов для Vengeance Grenade Launcher (R −1)."
    }
  },
  {
    name: "Vengeance Remote Micro-Cogitator / Микро-когитатор детонации гранаты («Возмездие»)",
    type: "ammo", img: IMG_AMMO, folder: F_AMMO,
    system: {
      book: MECHANICUM_BOOK_KEY, source: MECHANICUM_SOURCE,
      description: "Привязывает гранату к микро-когитатору гранатомёта «Возмездие», позволяя дистанционно подорвать её за Свободное действие (в том числе не в свой ход) нажатием руны у спускового крючка. Отключается в зоне ЭМИ.",
      notes: "", weaponTypes: ["launcher", "grenade"], ammoCategory: "mechanus",
      rarity: -1, availability: -1, quantity: 1, weight: 0,
      attackMod: 0, damageMod: 0, damageDiceMod: 0, damageTypeOverride: "", damageSubtype: "",
      penetrationMod: 0, rangeMod: 0, rangeMultiplier: 1.0, reliabilityMod: 0, clipMult: 1.0,
      addedProps: [], removedProps: [], condMods: [],
      special: "Дистанционный подрыв Свободным действием (включая вне хода); отказ в зоне ЭМИ."
    }
  }
];

// ════════════════════════════════════════════════════════════════════════════
//  3. БРОНЯ МЕХАНИКУМ И КАТАФРОНОВ (3 позиции)
// ════════════════════════════════════════════════════════════════════════════
export const MECHANICUM_ARMOR = [
  {
    name: "Sicarian Battle Armour / Боевые Латы Сикарийца",
    type: "armor", img: ITEM_ART("sicarian-battle-armour"), folder: F_ARMOR,
    system: {
      book: MECHANICUM_BOOK_KEY, source: MECHANICUM_SOURCE,
      armorType: "carapace",
      head: 6, body: 6, leftArm: 5, rightArm: 5, leftLeg: 5, rightLeg: 5,
      maxAgility: 100, strengthBonus: 0, wpBonus: 0,
      quality: "common", availability: 1, weight: 6,
      properties: ["conductive", "sealed", "void"],
      propRatings: {},
      special: "Интегрирована в плоть Сикарийца (моды: Insulated, Thermal, Foam Sealant, Thrusters, Cooler, Transteel; улучшается как жёсткая). Аегиум: Nimble (+10), −20% веса тела (не снаряжения). Мантия Искателя: смена бионических конечностей за 5 мин без теста (+Good.Q руки и ноги). Актуаторные Банки: иммунитет к Усталости от бега/марша + 1⚡ (как Потенциа-Коил, заряжается как Электу-Индукторами). Мозжечковые Анализаторы Путей: трудный ландшафт как обычный для движения; +10 Stealth (+20 в промпустоши/имперском городе). Черепные Цепи (Бинарный Кант ×50), Ноосферный Фид, Катехизисы Командования (Binary Dominion).",
      description: "Боевые латы, интегрированные в плоть Сикарийцев. Можно снимать секции для ремонта или снять все секции (теряя Аегиум), но полная замена требует операции как для бионики."
    }
  },
  {
    name: "Kataphron Breachplate / Бронелаты Катафрон",
    type: "armor", img: IMG_ARMOR, folder: F_ARMOR,
    system: {
      book: MECHANICUM_BOOK_KEY, source: MECHANICUM_SOURCE,
      armorType: "power",
      head: 9, body: 10, leftArm: 9, rightArm: 9, leftLeg: 9, rightLeg: 9,
      maxAgility: 100, strengthBonus: 0, wpBonus: 0,
      quality: "common", availability: 4, weight: 65,
      properties: ["hard", "heavy", "sealed"],
      propRatings: {},
      special: "Тяжёлая штурмовая броня Катафрона Прорывателя (AP 9/10/9/9; Hard, Heavy, Sealed).",
      description: "Сверхпрочные бронепластины прорыва боевых сервиторов Катафрон Прорыватель."
    }
  },
  {
    name: "Kataphron Demiplate / Полулаты Катафрон",
    type: "armor", img: IMG_ARMOR, folder: F_ARMOR,
    system: {
      book: MECHANICUM_BOOK_KEY, source: MECHANICUM_SOURCE,
      armorType: "carapace",
      head: 5, body: 6, leftArm: 2, rightArm: 2, leftLeg: 2, rightLeg: 2,
      maxAgility: 100, strengthBonus: 0, wpBonus: 0,
      quality: "common", availability: 3, weight: 32,
      properties: ["hard", "heavy", "sealed"],
      propRatings: {},
      special: "Броня Катафрона Уничтожителя (AP 5/6/2/2; Hard, Heavy, Sealed). Теплоотвод: при первом за бой уроне от Overheats получает всего 1 Непоглощённый E урон в торс, выводя тепло наружу. Повышает Надёжность плазменного оружия на +2.",
      description: "Облегчённые полулаты с теплоотводными радиаторами для Катафрона Уничтожителя."
    }
  }
];

// ════════════════════════════════════════════════════════════════════════════
//  4. ИМПЛАНТЫ И КИБЕРНЕТИКА МЕХАНИКУМ (14 позиций)
// ════════════════════════════════════════════════════════════════════════════
function impl(name, category, r, installed, effect, description, opts = {}) {
  return {
    name,
    type: "implant",
    img: opts.img || IMG_GEAR,
    folderPath: opts.folderPath || ["Механикум и Сервиторы", "Кибернетика Механикум"],
    system: {
      book: MECHANICUM_BOOK_KEY,
      source: MECHANICUM_SOURCE,
      category,
      quality: opts.quality || "common",
      availability: r,
      installed,
      description,
      effect,
      linkedWeapon: opts.linkedWeapon || "",
      effects: fx(opts.effects || {})
    }
  };
}

export const MECHANICUM_IMPLANTS = [
  impl(
    "Sicarian Battle Armour (Интегрированный комплект) / Боевые Латы Сикарийца (Имплант)",
    "skitarii", 1, "всё тело",
    "Броня 6/6/5/5 (голова/торс/руки/ноги; Conductive, Sealed, Void; моды Insulated, Thermal, Foam Sealant, Thrusters, Cooler, Transteel). Интегрирована в плоть (улучшается как жёсткая).\n"
      + "Аегиум: Nimble (+10) и −20% веса тела (не от снаряжения). Мантия Искателя: смена бионических конечностей за 5 мин без теста (в комплекте Good.Q руки и ноги). Актуаторные Банки: иммунитет к Усталости от бега/марша; работают как Потенциа-Коил на 1⚡ (заряжаются как Электу-Индукторами). Мозжечковые Анализаторы Путей: трудный ландшафт как обычный в движении; +10 Stealth (+20 в промпустоши или имперском городе). Черепные Цепи (Бинарный Кант ×50), Ноосферный Фид и Катехизисы Командования (Binary Dominion).",
    "R:1 (+1 для не-Механикум). Интегрированный кибернетический комплект боевых лат Сикарийца.",
    {
      img: ITEM_ART("sicarian-battle-armour"),
      folderPath: ["Механикум и Сервиторы", "Кибернетика Скитарии"],
      effects: { apHead: 6, apBody: 6, apArms: 5, apLegs: 5 }
    }
  ),
  impl(
    "Emotional Vault / Хранилище Эмоций",
    "cybernetic", 1, "голова (затылок)",
    "Записывает активность мозга и эмоции на внутренний когитатор (720 ч; яркие эмоции вроде Ярости = 20–700 ч). Два порта на затылке (ввод/вывод). Выдать ложные эмоции: встречный Deceive(I)+0 vs Tech-Use(I)+0 или Scrutiny(I/P)+0 (Scrutiny(P) видит только общую недостоверность). Сопротивление загрузке эмоций: Tech-Use(I)+0 vs Tech-Use(I)+0. Poor.Q: ресурс 24 ч. Good.Q: 1 год. Best.Q: 100 лет, +10 ко всем Социальным тестам и +30 на Scrutiny.",
    "R:1 (+1 для не-Механикум). Кибернетический регистратор эмоций для допросов и психоанализа."
  ),
  impl(
    "Retribution Code / Код Возмездия",
    "cybernetic", 1, "кортикальный узел",
    "При гибели носителя «закрепляется» на убийце на I.b раундов, громко оповещая по Воксу и Ноосфере (+60 к обнаружению точной локации; привязывается к ауспексам). После I.b раундов отпечаток держится ещё I.b недель (отслеживание через Ноосферное сканирование без +60). Считается Техночудом. Не срабатывает при убийстве парией, дискордантом, варп-оружием, в зоне/оружием Haywire, демоном, техноассасином, из другого измерения или слишком быстрой смертью. Poor.Q: 1 раунд (остаток I.b раундов). Good.Q: не срабатывает только от техноассасина, дискорданта и другого измерения. Best.Q: не срабатывает только от техноассасина.",
    "R:1 (+1 для не-Механикум). Кибернетическая метка возмездия элитных скитариев и техножрецов."
  ),
  impl(
    "Beta-Wave Generator / Генератор Бета-Волн",
    "mechOther", 2, "гортань / вокс-решётка",
    "Требует открытого рта или рабочей вокс-решётки. Полное действие: шаблон Blast (max(I.b, 10)) вокруг себя — все смертные Люди, скитарии и сервиторы могут немедленно войти в Ярость Свободным действием и не могут выйти, пока генератор работает (подчиняясь своим техножрецам). Пассивно: +20 на тесты провокации врага (издёвки, вывод в Ярость и т.п.). Poor.Q: цели не могут выйти из Ярости 2d10 раундов. Good.Q: действует на Животных. Best.Q: как Good.Q + действует на всех с человеческой генетикой (вкл. абхуманов) или когнитивными имплантами.",
    "R:2 (+1 для не-Механикум). Акустический генератор ярости (версия кибернетики; существует также переносной инструмент 3×3 / 10 кг)."
  ),
  impl(
    "Mnemonic Inload Spike / Мнемонический Загрузочный Шип",
    "mechOther", 2, "конечность / затылок",
    "Односторонняя скоростная передача знаний/навыков от кортикального импланта к порту когитатора или другого техножреца (считается завершённым обучением с гарантированными успехами Учителя = I.b; КД 120−I.b(цели)×3 ч, мин. 24 ч). Боевой профиль: примитивный нож + Mono, Rng 3–5. Втыкание в неверный порт (Сочленение −40): встречный Tech-Use(I)+10 vs Tech-Use(I)+0 или T+0 → за Провал урон в I (техножрец/вольный скитарий) или 1 Усталость (сервитор/подчинённый скитарий). Poor.Q: Rng 1, атака только по обездвиженным. Good.Q: позволяет бросать тест на Успехи в конце обучения. Best.Q: совместим с портами некронов, тау, вотаннов и друкхари.",
    "R:2 (+1 для не-Механикум). Загрузочный шип лексмехаников для мгновенной передачи данных и выжигания вражеской бионики.",
    { linkedWeapon: "Mnemonic Inload Spike (имплант) / Мнемонический Загрузочный Шип (имплант)" }
  ),
  impl(
    "Adamantine Hand / Адамантиновая Рука",
    "bionic", 3, "рука",
    "Считается Best.Q бионической рукой. Даёт +6 Поглощения (вместо +2) на заменённую руку, свойства Mighty и Reinforced, Unnatural S (8) при использовании этой руки. Полудействие перед рукопашной атакой этой рукой → удвоить S.b в расчёте эффектов. Считается оружием с хватом Р+П. За 2 часа настройки можно отключить Mighty, снизить Unnatural S до 2 и убрать удвоение S.b, сняв хват Р+П (и вернуть обратно за 2 часа).",
    "R:3 (+1 для не-Механикум). Цельноадамантиевая серво-рука чудовищной мощи и прочности.",
    { quality: "best", effects: { apArms: 6 } }
  ),
  impl(
    "Aspergillum of Tarentum / Аспергилла Тарента",
    "mechOther", 3, "торс / плечи",
    "Полудействие: шаблон Blast (I.b) вокруг себя покрывает цели священными маслами. Союзникам своей ветви Механикум (Механикус Марса или Тёмный Механикум) до конца боя/сцены: +1 Надёжность всего оружия, +1 AP во все зоны (включая Сочленения) и +1 Dmg всему Высокотехнологичному оружию. 1 капсула священного масла = 10 активаций. Poor.Q: только распыление масла без бонусов. Good.Q: также +1 Качество всему снаряжению Механикум до конца боя/сцены. Best.Q: как Good.Q + после активации до конца боя 1 доп. Полудействие на Техночудеса или Командование через Ноосферу.",
    "R:3 (+1 для не-Механикум). Кибернетическое кропило священных масел (также может ставиться как модификация брони)."
  ),
  impl(
    "Binary Cortex / Бинарная Кора",
    "mechOther", 3, "голова / черепная полость",
    "Подсадка мозга второго техножреца. Штраф −2 к Инициативе. Даёт +1 ОД, доступ к WS/BS/I/P/F второго мозга (вкл. Unnatural) и его навыкам (кроме Acrobatics, Athletics, Awareness, Dodge, Parry, Psyniscience, Sleight of Hand, Stealth). Реген Когниции +½ I.b (окр.▲) второго мозга, лимит Когниции +I.b второго мозга. Позволяет компилировать и поддерживать 2 Славословия одновременно. При враждебности второго мозга: −2 Реакции. Poor.Q: без доп. ОД; бросает дважды с выбором худшего на Оглушение, Усталость и ментальные психосилы. Good.Q: штраф Init −1 + выбор (лимит Атак/Концентраций 2 ИЛИ +1 ОД ИЛИ +1 Реакция на Избегания). Best.Q: без штрафа Init, 2 эффекта Good.Q, +2 ОД вместо +1 и +1 Реакция.",
    "R:3 (+1 для не-Механикум). Двойной когнитивный контур с подсаженным сознанием второго техножреца.",
    { effects: { initMod: -2 } }
  ),
  impl(
    "Bionics of Veneration / Бионика Почтения",
    "mechOther", 3, "всё тело",
    "Освящённый комплект Good.Q всей бионики (кроме Кортикального Импланта). Даёт +10 на Социальные тесты и +10 Inf при взаимодействии с Механикум любой стороны. Постоянный бонус +10 к тестам Техночудес. Акустическое предупреждение превращает все Незримые не-мистические атаки (пули, снайпер, радиация, ЭМИ) в Зримые (не засекает варп/мистику ксеносов). За особые заслуги может ставиться не-Механикум. Poor.Q: не оповещает об атаках. Good.Q: снижает интенсивность Haywire по носителю на −2. Best.Q: как Good.Q + весь комплект становится Best.Q с 1 доп. свойством.",
    "R:3 (+1 для не-Механикум). Почётная освящённая бионика старших техножрецов и магосов с непрерывными вокс-литаниями."
  ),
  impl(
    "Cerebral Techno-Mitre / Церебральная Техно-Митра",
    "mechFocus", 3, "голова",
    "Перед любым тестом можно потратить до 5 Когниции, получая +5 к тесту за каждую потраченную Когницию (до +25). Не действует на психосилы, активацию техночудес, ритуалы и сопротивление мистике. Бонус удваивается (+10 за 1⚙, до +50) на тесты Командования машинами! Poor.Q: бонус не удваивается. Good.Q: бонус работает также на Техночудеса. Best.Q: как Good.Q + при наличии Рунической цепи работает на Психосилы и Ритуалы.",
    "R:3 (+1 для не-Механикум). Вычислительная митра паттерна Грайя для тактического расчёта."
  ),
  impl(
    "Anzion's Pseudogenetor / Анзионский Псевдогенетор",
    "mechadendrite", 4, "спина (4 слота мехадендритов)",
    "Занимает 4 слота механодендритов. Установка наносит 1d10+1 урона в T и 1d3 перманентного урона в T (не возвращается при удалении). Включает комплект: 2 Дендрита-Лезвия, 2 Мехатендрила, 1 Медицинский Мехадендрит, 1 Оптический Мехадендрит, 1 Фуцелиновый Факел и 1 Серво-Рука (Качество Псевдогенетора определяет Качество всех мехадендритов). Анзионская Операция (12 раундов / 60 с по удерживаемой в Борьбе или Оглушённой/Ступор/Без Сознания/Беспомощной цели в базовом контакте): скоростное полевое вскрытие и расчленение жертвы с получением анатомических данных.",
    "R:4 (+1 для не-Механикум). Хирургический комплекс механодендритов для мгновенного полевого вскрытия ксеносов и пленных.",
    { folderPath: ["Механикум и Сервиторы", "Мехадендриты"] }
  ),
  impl(
    "Cantic Thrallnet / Хоральная Траллсеть",
    "skitarii", 4, "голова (требует Корону Маршала)",
    "Работает только с активной Короной Маршала. Даёт +1 ОД на Командование через Ноосферу. Все подчинённые скитарии получают бонус +I.b ко всем характеристикам (кроме Cor и Inf; при Cor ≥ 90 — и к Cor). Риск командования (в т.ч. Машинами) постоянно считается не ниже 4 уровня. Позволяет перехватывать прямой контроль над скитариями в их инициативу (используя свои WS, BS, I, P, F, навыки, таланты и ментальные трейты до начала след. хода скитария; при гибели контролируемого скитария носитель получает 1d5 урона в WS/BS/I/P/F и 1 Усталость).",
    "R:4 (+1 для не-Механикум). Стратегическая ноосферная сеть управления когортами скитариев.",
    { folderPath: ["Механикум и Сервиторы", "Кибернетика Скитарии"] }
  ),
  impl(
    "Cybernetica Cortex / Кибернетическая Кора",
    "mechOther", 4, "спина / торс",
    "При командовании только Машинами лимит командования увеличен в I.b раз (без талантов, приравнивающих живых к машинам, кроме Good/Best.Q). Можно передать неограниченно подчинённых машин в Командном Присутствии под управление Коры. Профиль Коры: Init 1d10+I.b, I 50, Unnatural I (2), Command+10, C.L(War)+30, F.L(Mechanicum)+20, Tech-Use+20, S.L(Tactica Imperialis)+10; таланты Air of Authority, Back to Back, Binary Dominion; 2 ОД Командования (+1 ОД за 5⚙ владельца, макс. +2 ОД/Раунд). Даёт −10 A при Размере ≤ 0 без Фрейма Доминуса или Архимагоса. Poor.Q: I 40. Good.Q: I 60, Unnatural I (4), все навыки +1 ступень (до +30), работает с талантами приравнивания к машинам. Best.Q: I 70, Unnatural I (6), применяет Техночудеса Доктрины Пастырь Императивов на до 15 скитариев (Когниция своя, Энергия/Железо владельца).",
    "R:4 (+1 для не-Механикум). Искусственный тактический мозг Легио Кибернетика для автономного командования автоматонами и машинами.",
    { img: ITEM_ART("cybernetica-cortex") }
  ),
  impl(
    "Metalican Lung / Металиканские Лёгкие",
    "bionic", 4, "грудная клетка",
    "Считается Best.Q бионическими лёгкими. Иммунитет к собственным лёгким (кроме Активного Выдоха) и ко всем ядам типа Газ. Три режима (или выкл.): (1) Пассивный — Blast (T.b), в начале хода существа получают неизбегаемое Corrosive (1), Rad (1), Toxic (1); (2) Активная Аура — Blast (max(I.b, T.b)), Corrosive (2), Rad (1d10), Toxic (2); (3) Активный Выдох — атака как пистолет-огнемёт (C(Tx), Corrosive (2), Rad (1d5), Toxic (1), без Flame/Linger). Все эффекты утраиваются против растений. Poor.Q: всегда только Пассивный режим. Good.Q: +1 Corrosive и Toxic, Rad: 1→1d5→1d10→2d10. Best.Q: как Good.Q + шаблоны Blast и Выдоха получают Linger (2d10).",
    "R:4 (+1 для не-Механикум). Токсичные бионические лёгкие мира-кузницы Металика.",
    { quality: "best", linkedWeapon: "Metalican Lung Exhale / Активный Выдох Металиканских Лёгких" }
  )
];

// ════════════════════════════════════════════════════════════════════════════
//  5. СНАРЯЖЕНИЕ, РЕЛИКВИИ И РАСХОДНИКИ МЕХАНИКУМ (9 позиций)
// ════════════════════════════════════════════════════════════════════════════
const F_GEAR = ["Механикум", "Снаряжение и Реликвии"];
function mechGear(name, cat, r, weight, opts = {}) {
  return {
    name,
    type: "gear",
    img: opts.img || IMG_GEAR,
    folder: opts.folder || F_GEAR,
    system: {
      book: MECHANICUM_BOOK_KEY,
      source: MECHANICUM_SOURCE,
      gearCategory: cat,
      availability: r,
      weight,
      quantity: opts.quantity ?? 1,
      quality: "common",
      description: opts.description || "",
      effect: opts.effect || "",
      reminder: opts.reminder || "",
      worn: opts.worn || "",
      isRig: false,
      rig: { comfort: "normal", backSlot: false, slots: [], magLocks: [] },
      itemSize: opts.itemSize || "",
      linkedWeapon: "",
      qualityEffects: opts.q || { poor: "", good: "", best: "" },
      bonuses: opts.bonuses || [],
      effects: fx(opts.effects || {})
    }
  };
}

export const MECHANICUM_GEAR = [
  mechGear("Omnispex / Омниспекс", "misc", 2, 3, {
    worn: "1 рука (или связь с ретинальным дисплеем)",
    description: "Агрессивная боевая вариация ауспекса скитариев с хищным Духом Машины для обнаружения засад даже в скверную погоду.",
    effect: "Дальность до 200 м. +20 на тесты Awareness на поиск тепла, ноосферы и органики. Одновременно сканирует 4 режима (Вокс, Жизнь, Тепло, Энергия) на уровне Best.Q ауспекса. Плоскость сканирования 3 м (угол и высоту можно менять).",
    reminder: "Омниспекс (200м): +20 Awareness (тепло/ноосфера/органика), 4 режима Best.Q",
    q: {
      poor: "Как Poor.Q ауспекс.",
      good: "Как Good.Q ауспекс.",
      best: "Позволяет добавить 5-й одновременный режим сканирования."
    }
  }),
  mechGear("Rod of Office / Посох Власти", "misc", 2, 2, {
    worn: "1 рука",
    description: "Символ власти старших техножрецов и доверенных скитариев со встроенными контурами оживления машин.",
    effect: "Прикосновением к сервитору, скитарию или техножрецу: трата до T.b цели Энергии снижает Усталость/Оглушение/Ступор/Без Сознания/Беспомощный на 1 раунд за 1⚡ (или сразу снимает 1-раундовый статус). Трата 3⚡: иммунитет цели к Haywire на I.b носителя раундов. Может оживлять выключенные когитаторы и электронику.",
    reminder: "Посох Власти: снятие статусов за ⚡; 3⚡ → иммунитет к Haywire на I.b раундов",
    q: {
      poor: "Лишь символ власти без эффектов; реквизируется и крафтится как R 0.",
      good: "Может тратить Когницию вместо Энергии по курсу 3⚙ → 1⚡.",
      best: "Конвертация 2⚙ → 1⚡; способен оживлять ксенотех (кроме варп-технологий аэльдари, орков и т.п.)."
    }
  }),
  mechGear("Doctrina Wafer / Доктринальная Пластина", "misc", 3, 0.1, {
    itemSize: "1x1",
    description: "Редкая биокибернетическая пластина Легио Кибернетика размером с карту Таро Императора, хранящая боевые протоколы автоматонов Кастелян.",
    effect: "Хранит и перезаписывает боевые доктрины автоматонов Кастелян через инфопланшеты; при многократной перезаписи изнашивается и требует замены.",
    reminder: "Доктринальная Пластина (Легио Кибернетика)"
  }),
  mechGear("Imperative Surge-Wafer / Пластина Всплеска Императивов", "misc", 3, 0.1, {
    itemSize: "1x1",
    description: "Драгоценная одноразовая пластина с древними императивами Омниссии, которые не способен воспроизвести ни один когитатор.",
    effect: "Расходник (вставляется в разъём техножреца, действует до конца боя/сцены): мгновенно восстанавливает всю Когницию и Энергию, утраивает (×3) лимит Энергии, удваивает (×2) лимит Когниции, добавляет +I.b к ежеходному регену Когниции и +1⚡ в раунд. Все союзники (сервиторы, в латах скитариев или с имплантами Механикум) получают +20 BS и WS.",
    reminder: "Всплеск Императивов: полные ⚙/⚡, ×2 макс. ⚙, ×3 макс. ⚡, +I.b реген, +1⚡/р, +20 BS/WS союзникам",
    q: {
      poor: "Не даёт бонуса союзникам и не увеличивает скорость восстановления Когниции.",
      good: "Можно распространить полный эффект ещё на 2 персонажей.",
      best: "Можно распространить полный эффект ещё на I.b персонажей."
    }
  }),
  mechGear("Repulsion-Shield Dome / Силовой Отталкивающий Купол", "misc", 3, 50, {
    worn: "Стационарная установка (50 кг)",
    description: "Крупногабаритный генератор отталкивающего поля, срывающий дальний огонь и вынуждающий врага идти в рукопашную.",
    effect: "Сфера радиусом 20 м и высотой 10 м, закрывающая сектор 90° (настройка заранее или через Ноосферу). Все снаряды в обе стороны через купол теряют −1d10 Dmg и −2d10 Pen и не получают бонусов Accurate; выстрелы с Дальней/Сверхдальней останавливаются полностью; гранаты застревают и падают. Не действует на лучи и плазму. Деактивируется при смещении > 0.5 м за Раунд.",
    reminder: "Отталкивающий Купол (20м, 90°): −1d10 Dmg, −2d10 Pen снарядам, стоп Дальней/гранат",
    q: {
      poor: "Снижает лишь −1d5 Dmg и −1d10 Pen.",
      good: "Выбор: сектор 180° ИЛИ −2d10+1 Dmg ИЛИ «дружественная» сторона с −1d5 Dmg / −1d10 Pen.",
      best: "Выбор: 360° ИЛИ −3d10+2 Dmg ИЛИ «дружественная» сторона без штрафов ИЛИ силовой барьер 1–25/– от всего быстрее дозвуковой пули."
    }
  }),
  mechGear("Arkhan's Diviner / Предсказатель Аркхана", "misc", 4, 1.5, {
    worn: "Перчатка",
    description: "Сложная перчатка-археотех с древними когитаторами, названная в честь Аркхана Лэнда.",
    effect: "Носитель постоянно ощущает присутствие древних технологий на своей планете и автопроходит тесты на построение примерного маршрута к ближайшему СШК/археотеху. В космосе/на корабле ощущает направление к ближайшей ценной древней технологии (СШК ТЭТ, либо ксено-/варп-тех при их отсутствии).",
    reminder: "Предсказатель Аркхана: авто-маршрут к древним технологиям/СШК"
  }),
  mechGear("Autocaduces of Arkhan Land / Автокадуцей Аркхана Лэнда", "misc", 4, 3, {
    worn: "Посох (1–2 руки)",
    description: "Покрытый рунами Омниссии посох, способный пробуждать мёртвые механизмы.",
    effect: "Раз в сутки удар посохом по любой человеческой технологии немедленно пробуждает её (не чинит): при наличии критических повреждений работает I.b минут; без крит. повреждений работает минимум I.b дней даже без электропитания.",
    reminder: "Автокадуцей (1/сутки): пробуждает технологию на I.b мин / I.b дней без питания"
  }),
  mechGear("Solar Flare / Солнечная Вспышка", "mystic", 4, 2, {
    worn: "Пояс / ранец",
    description: "Редчайшее устройство мира-кузницы Люциус, сочетающее телепортацию и термоядерную вспышку для экстренного выхода Архимагоса из боя.",
    effect: "Полное действие: центрирует на себе шаблон Blast (5d10) с Blinding (5), игнорирующий обычные фото-визоры (варп-природа), и телепортирует носителя на 10d100 м (на той же высоте, не внутрь объектов) либо к заранее настроенному варп-маяку. Перезарядка: 1d10 дней.",
    reminder: "Солнечная Вспышка: Blast (5d10) Blinding (5) + телепорт 10d100 м (КД 1d10 дней)",
    q: {
      poor: "КД 5d10 дней; вызывает Варп-Феномен (+10) в точках входа и выхода.",
      good: "Дистанция 10d1000 м или телепорт к маяку в пределах Звёздной Системы.",
      best: "Как Good.Q + КД 1 день + радиус маяка до Субсектора."
    }
  }),
  mechGear("Uncreator Gauntlet / Перчатка Нетворца", "mystic", 5, 2.5, {
    img: ITEM_ART("uncreator-gauntlet"),
    worn: "Перчатка",
    description: "Ужасающая хроно-реликвия ТЭТ и десятков ксенорас (не более двух десятков во всей галактике), способная откатывать время для механизмов.",
    effect: "Полное действие + касание: изменяет состояние предмета во времени (защищены лишь артефакты Богов и другие Перчатки Нетворца) — разобрать на сырьё или готовые компоненты (с глубоким пониманием устройства; после разборки нельзя восстановить), обрушить в худшее состояние ИЛИ откатить в наилучшее идеальное состояние (оживить Рыцаря, комплекс ТЭТ, ксенотех). Привлекает внимание Богов, Провидцев, Криптеков, Инквизиции и Архимагосов.",
    reminder: "Перчатка Нетворца: хроно-восстановление до идеала или мгновенная разборка механизма"
  })
];

// ════════════════════════════════════════════════════════════════════════════
//  6. ИНСТРУМЕНТ И МОДИФИКАЦИЯ БРОНИ МЕХАНИКУМ
// ════════════════════════════════════════════════════════════════════════════
export const MECHANICUM_TOOLS = [
  {
    name: "Beta-Wave Generator (Инструмент) / Генератор Бета-Волн (Переносной)",
    type: "tool", img: IMG_GEAR, folder: ["Механикум", "Инструменты"],
    system: {
      book: MECHANICUM_BOOK_KEY, source: MECHANICUM_SOURCE,
      toolCategory: "general", availability: 2, weight: 10, quantity: 1, quality: "common",
      description: "Переносная версия Генератора Бета-Волн (габариты 3×3, вес 10 кг). Редкость +1 для не-Механикум.",
      effect: "Полное действие: Blast (max(I.b, 10)) — смертные Люди, скитарии и сервиторы могут Свободным действием войти в Ярость и не выходят, пока генератор работает (подчиняясь техножрецам). Пассивно: +20 на тесты провокации врага.",
      reminder: "Генератор Бета-Волн (3×3, 10кг): Blast Ярости + +20 провокация",
      linkedWeapon: "",
      qualityEffects: {
        poor: "Цели не могут выйти из Ярости 2d10 раундов.",
        good: "Воздействует также на Животных.",
        best: "Как Good.Q + действует на всех с человеческой генетикой (абхуманов) и когнитивными имплантами."
      },
      bonuses: [],
      effects: fx()
    }
  }
];

export const MECHANICUM_ARMOR_MODS = [
  {
    name: "Aspergillum of Tarentum (Мод. брони) / Аспергилла Тарента",
    type: "armorMod", img: IMG_MOD, folder: ["Механикум", "Модификации брони"],
    system: {
      book: MECHANICUM_BOOK_KEY, source: MECHANICUM_SOURCE,
      description: "Распылитель священных масел на броне (Полудействие: Blast (I.b)). Союзникам своей ветви Механикум до конца боя/сцены: +1 Надёжность оружия, +1 AP ко всем зонам (вкл. Сочленения), +1 Dmg Высокотехнологичному оружию. 1 капсула масла = 10 активаций. Poor.Q: без бонусов. Good.Q: +1 Качество снаряжения Механикум. Best.Q: +1 Полудействие на Техночудеса или Командование через Ноосферу.",
      notes: "", category: "armor", modGroup: "general",
      requirement: "Любая броня (Механикум; Редкость +1 для не-Механикум). Установка: Tech-Use+0 или Trade (Armourer)+20.",
      installedOn: "", weight: 2, availability: 3, quality: "common",
      activatable: true, active: false,
      effects: {
        apAll: 1, apHead: 0, apBody: 0, apArms: 0, apLegs: 0,
        apVsEnergy: 0, apVsImpact: 0, apVsRending: 0, apVsBlast: 0,
        apVsEl: 0, apVsLs: 0, apVsFl: 0, apVsCr: 0, apVsFr: 0, apVsWarp: 0,
        apVsWarpWeapon: false, visorAP: 0,
        maxAgilityMod: 0, maxAgilityCap: 0, apMult: 1, superAP: 0,
        weightPct: 0, carrySBonus: 0, flyer: 0, critLegMod: 0, haywireReduce: 0,
        immuneMelta: false, immuneDeflagrate: false, immuneBlinding: false,
        noRun: false, noMove: false, noDodge: false,
        stripUnnaturalAg: false, removeConductive: false,
        addProps: [], skillBonuses: [],
        special: "При активации (Полудействие, Blast I.b): +1 Надёжность, +1 AP (вкл. Сочленения), +1 Dmg хай-тек оружия союзникам Механикум.",
        charBonusStat: "", charBonusValue: 0, charBonuses: [], charValueBonuses: [],
        armourAll: 0, naturalArmour: 0, fearRating: 0, sizeMod: 0, initMod: 0, speedMod: 0, woundsBonus: 0,
        propRatings: {},
        forceField: { rating: 0, rearRating: 0, kind: "", zones: "" }
      }
    }
  }
];

// ════════════════════════════════════════════════════════════════════════════
//  7. ЧЕРТЫ МИНЬОНОВ И СЕРВИТОРОВ (в компендиум traits)
// ════════════════════════════════════════════════════════════════════════════
function mTrait(name, benefit, description, opts = {}) {
  return {
    name,
    type: "trait",
    img: IMG_TRAIT,
    folder: opts.folder || "Черты Миньонов и Механизмов",
    folderParent: "Механикум и Сервиторы",
    system: {
      book: MECHANICUM_BOOK_KEY,
      source: MECHANICUM_SOURCE,
      description,
      benefit,
      hasRating: Boolean(opts.hasRating),
      rating: Number(opts.rating) || 0,
      hasRating2: false,
      rating2: 0,
      effects: { ...TRAIT_FX0, ...(opts.effects || {}) }
    }
  };
}

export const MECHANICUM_TRAITS = [
  mTrait(
    "Base of Servitor / База Сервитора",
    "Черта Миньона (Цена 1; М+; Низ/Обы/Выс). Даёт Machine (Рейтинг+1) и Natural Weapons (1, Кулаки); задаёт I/P/W/F=10, WS/BS=15, −15 A (спец. модели могут обходить). Без сна и штрафов монотонности (питание пастой или 2 ч подзарядки). +40 на сопротивление Демонической одержимости (−20 демону). Бесплатный серво-манипулятор. Сервиторизация: 8 ч, 2 био-руки + 2 био-ноги + корт. имплант, Medicae−30, C.L(Tech)+10 или F.L(Mechanicum)+0 (провал = гибель).",
    "Базовая черта создания миньона-сервитора (группа Сила, цена 1, категория Механизмы, для Низших/Обычных/Высших миньонов). Сервитор из иной расы сохраняет её трейты (редкость по усмотрению ГМа).",
    { hasRating: true, rating: 2 }
  ),
  mTrait(
    "Cherub / Херувим",
    "Черта Миньона (Цена 4; М+; Обы/Выс). Даёт Machine (Рейтинг), Flyer (Рейтинг+3), Size (−1), навыки Awareness+20 и Stealth+20; снижает Раны на −8 (мин. до 4). +40 на сопротивление Демонической одержимости (−20 демону).",
    "Черта создания миньона-херувима (группа Сила, цена 4, категория Механизмы, для Обычных и Высших миньонов).",
    { hasRating: true, rating: 2, effects: { sizeMod: -1 } }
  ),
  mTrait(
    "Servitor Reflash / Профильный Боец и Рабочий (Перепрошивка)",
    "Персонаж с Tech-Use+10 и C.L(Tech/War)+10 либо F.L(Mechanicum)+0 может за 1 смену перепрошить базового Вооружённого или Трудового сервитора в разрешённый подкласс (для передачи навыков/талантов нужно иметь их самому или на пластине данных). Вооружённый сервитор под командованием техножреца: +20 против Страха и Подавления.",
    "Правило перепрошивки и специализации сервиторов Механикум."
  ),
  mTrait(
    "Gladiator Momentum / Гладиатор (Очки Момента)",
    "Попадание в рукопашной/метательном или успешное Избегание: +1 Момент; промах или полученное попадание: −1 (отменённые Избеганием не меняют; макс. A.b без Unnatural A; сгорают в конце боя). +5 на тесты WS/S/A за очко. Трата 1 очка: +3 Успеха к успешному тесту WS/S/A, перевод провала (не крита) в 1 Успех, замена смертельного крита на Беспомощность, либо игнор Оглушения/Кровотечения/Усталости. Если в конце хода Момента больше, чем в конце прошлого: F+0 (+10/очко, +5 за небронир. зону) как Короткая Команда (без действия) или Запугивание. В зоне с AP≤2 от брони: непоглощённый урон ÷3 (окр.▲).",
    "Боевая черта Хроногладиатора."
  )
];

// ════════════════════════════════════════════════════════════════════════════
//  8. ТЕХНИКА: АВТОМАТА ПАТТЕРНА САНКЦИОНАТ (Некромунда) + ЕГО ОРУДИЯ
// ════════════════════════════════════════════════════════════════════════════
function vehWep(name, o) {
  return {
    name,
    type: "weapon",
    img: IMG_VEH,
    folder: ["Механикум и Сервиторы", "Орудия Санкционата"],
    system: {
      book: MECHANICUM_BOOK_KEY,
      source: MECHANICUM_SOURCE,
      weaponClass: o.cls || "heavy",
      weaponType: o.wtype || "solid",
      range: o.range ?? 30,
      balance: o.balance ?? 0,
      rof_single: o.rof?.[0] ?? 1,
      rof_semi: o.rof?.[1] ?? 0,
      rof_full: o.rof?.[2] ?? 0,
      damage: o.damage ?? "1d10",
      damageType: o.dmgType || "impact",
      damageSubtype: o.dmgSub || "",
      penetration: o.pen ?? 0,
      magazineCur: o.clip ?? 0,
      magazineMax: o.clip ?? 0,
      reload: o.reload ?? "1",
      quality: "common",
      availability: o.r ?? 2,
      weight: o.weight ?? 0,
      weaponProps: o.props || [],
      rangeBands: o.rangeBands || [],
      special: o.special || "",
      description: o.description || o.special || "",
      vehicleMount: {
        isMounted: true, stationId: "", mount: o.mount || "arm",
        hArc: o.hArc || "Перед 180°", vArc: "", standard: false, reloads: 10, slotId: "", options: []
      }
    }
  };
}

export const MECHANICUM_VEHICLE_WEAPONS = [
  vehWep("Sanctionner Kick / Пинок Санкционата", {
    cls: "melee", wtype: "lowtech", range: 2, rof: [0, 0, 0],
    damage: "1d10+13", dmgType: "impact", dmgSub: "Cr", pen: 0, balance: -2, clip: 0, reload: "–", r: 0,
    props: [prop("reinforced")],
    special: "Ноги (Rng 0–2): может атаковать ногами только когда не использует другое рукопашное оружие."
  }),
  vehWep("Sanctionner Palatine Shotgun / Палатинский Дробовик (Санкционат)", {
    cls: "heavy", wtype: "solid", range: 30, rof: [1, 2, 3],
    damage: "2d10+7", dmgType: "impact", pen: 1, clip: 96, reload: "4", r: 2,
    props: [prop("scatter"), prop("tearing")],
    special: "Стрелковая рука Санкционата · Альтернативный режим: [Spray, Tearing]."
  }),
  vehWep("Sanctionner Frag Cannon / Фраг-Пушка (Санкционат)", {
    cls: "heavy", wtype: "solid", range: 30, rof: [1, 2, 4],
    damage: "2d10+6", dmgType: "blast", dmgSub: "Fr", pen: 4, clip: 20, reload: "2", r: 2,
    props: [prop("flush"), prop("reliable"), prop("scatter"), prop("tearing")],
    special: "Стрелковая рука Санкционата · Flush, Reliable, Scatter, Tearing."
  }),
  vehWep("Sanctionner Concussion Cannon / Оглушающая Пушка (Санкционат)", {
    cls: "heavy", wtype: "exotic", range: 50, rof: [1, 0, 0],
    damage: "0", dmgType: "impact", pen: 0, clip: 0, reload: "–", r: 3,
    props: [prop("concussive", 4), prop("blast", 5), prop("wrecker", 2)],
    special: "Стрелковая рука Санкционата · Бесконечный боезапас (∞); Concussive (4), Blast (5), Wrecker (2)."
  }),
  vehWep("Sanctionner Suppression Carbine / Подавительный Карабин (Санкционат)", {
    cls: "launcher", wtype: "launcher", range: 60, rof: [1, 2, 0],
    damage: "0", dmgType: "blast", pen: 0, clip: 8, reload: "2", r: 3,
    props: [prop("carbine"), prop("imprecise")],
    special: "Стрелковая рука Санкционата · Урон: L.Выстрелы."
  }),
  vehWep("Sanctionat Hand / Рука Санкционата", {
    cls: "melee", wtype: "power", range: 3, rof: [0, 0, 0],
    damage: "2d10+25", dmgType: "impact", dmgSub: "Cr", pen: 6, balance: -1, clip: 0, reload: "–", r: 0,
    props: [prop("crunch"), prop("imprecise"), prop("powerField")],
    special: "Рукопашная рука Санкционата (Кулак, Rng 0–3): Crunch, Imprecise, Power Field."
  }),
  vehWep("Sanctionner Assault Ram / Штурмовой Таран (Санкционат)", {
    cls: "melee", wtype: "lowtech", range: 3, rof: [0, 0, 0],
    damage: "1d10+30", dmgType: "impact", pen: 4, balance: -2, clip: 0, reload: "–", r: 3,
    props: [prop("concussive", 6), prop("imprecise"), prop("reinforced"), prop("wrecker", 4)],
    special: "Рукопашная рука Санкционата · Имеет встроенный авто-гранатомёт."
  }),
  vehWep("Sanctionat Shock Baton / Шоковая Дубинка Санкционата", {
    cls: "melee", wtype: "shock", range: 5, rof: [0, 0, 0],
    damage: "2d10+16", dmgType: "energy", dmgSub: "El", pen: 2, balance: 0, clip: 0, reload: "–", r: 3,
    props: [prop("imprecise"), prop("haywire", 0), prop("shocking")],
    special: "Рукопашная рука Санкционата (Булава, Rng 5): даёт штраф −30 на тест против Shocking."
  }),
  vehWep("Sanctionat Auto Grenade Launcher / Встроенный Авто-Гранатомёт Санкционата", {
    cls: "launcher", wtype: "launcher", range: 80, rof: [1, 3, 6],
    damage: "0", dmgType: "blast", pen: 0, clip: 18, reload: "2", r: 3,
    props: [prop("imprecise")],
    special: "Встроенное орудие рукопашной руки Санкционата · Урон: Выстрелы · Магазин 6×3."
  })
];

export const MECHANICUM_VEHICLES = [
  {
    name: "Автомата Паттерна Санкционат / Sanctionner Pattern Automata",
    folder: "Механикум и Сервиторы",
    img: ACTOR_ART("sanctionner-automata"),
    system: {
      book: MECHANICUM_BOOK_KEY,
      source: MECHANICUM_SOURCE,
      houserule: "",
      faction: "mechanicus",
      subfaction: "Некромунда (Паланитские Силовики)",
      dimensions: "2,2 × 3,4 × 3,7 м · 10 т",
      lore: "Полуразумные дредноуты-сервоавтоматы размером с Огрина («Закономаты»), используемые Паланитскими Силовиками Некромунды. Пилотируются психообусловленными и трансплантированными мозгами особо фанатичных силовиков. Самовосстанавливаются и служат мобильным оплотом отряда.",
      factionRules: [],
      specialRules: [
        "Шлем: когда авточувства Санкционата отключены или повреждены, пилот сохраняет обзор собственными глазами 210°.",
        "Гиростабилизация: Трудный Ландшафт не замедляет Санкционата; пилот перебрасывает тесты, чтобы не упасть при Беге и Натиске через Трудный Ландшафт.",
        "Дредноут: эта техника работает по правилам Дредноута."
      ],
      options: [
        "Стрелковая рука: Auto Grenade Launcher (R1), Bolter (R1), Autocannon (R2), Combi-Bolter (R2), Frag Cannon (R2), Palatine Shotgun (R2), Quad Heavy Stubber (R2), Concussion Cannon (R3), Storm Bolter (R3), Suppression Carbine (R3).",
        "Рукопашная рука: Sanctionat Hand (база), Assault Ram (R3, встр. авто-гранатомёт), Sanctionat Shock Baton (R3, −30 Shocking).",
        "Встроенное орудие рукопашной руки: Sanctionat Auto Grenade Launcher (R3, S/3/6, Clip 6×3)."
      ],
      variants: [],
      availableEquipment: [],
      vehicleClass: "Дредноут-сервоавтомат (Закономат)",
      vehicleType: "walker",
      origin: "Некромунда",
      commander: "",
      manoeuvrability: 0,
      operate: 0,
      size: 2,
      chassis: {
        type: "walker",
        spd: 10,
        spdDamage: 0,
        manoeuvreDamage: 0,
        strength: 75,
        unnaturalS: 8
      },
      armour: { front: 35, side: 35, rear: 22 },
      structure: { value: 35, max: 35, critical: 0 },
      dreadnought: { enabled: true },
      ammoReloads: 10,
      availability: 3,
      notes: "AP 35/35/22, Стр. 35, Walker (10, S 75 + Unnatural S 8 = S.b 15), Размер 2. Экипаж: 1 Пилот. Работает по правилам Дредноута.",
      gmNotes: "Источник: Арсенал Механикум, Сервиторы, Скитарии и тому подобное (Профили Некромунды)."
    },
    _crew: ["pilot"],
    _traits: [
      "Damage Control", "Enclosed", "Indestructible Chassis",
      "Land Resupply", "Onslaught", "Reinforced Armour", "Sealed"
    ],
    _weapons: [
      {
        w: "Sanctionner Palatine Shotgun", role: "pilot", mount: "arm", hArc: "Перед 180°", std: true,
        alt: [
          "Auto Grenade Launcher", "Bolter", "Autocannon", "Combi-Bolter",
          "Sanctionner Frag Cannon", "Quad Heavy Stubber",
          "Sanctionner Concussion Cannon", "Storm Bolter", "Sanctionner Suppression Carbine"
        ]
      },
      {
        w: "Sanctionat Hand", role: "pilot", mount: "arm", hArc: "Перед 180°", std: true,
        alt: ["Sanctionner Assault Ram", "Sanctionat Shock Baton"]
      },
      {
        w: "Sanctionat Auto Grenade Launcher", role: "pilot", mount: "arm", hArc: "Перед 180°", std: true
      },
      {
        w: "Sanctionner Kick", role: "pilot", mount: "legs", hArc: "Перед 180°", std: true
      }
    ],
    _gear: [],
    _rarity: 3
  }
];
