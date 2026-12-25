// module/weapons/aeldari-drukhari.mjs
// Автоматизация уникальных правил оружия Друкхари, Азуриан, Арлекинов, Экзодитов и Иннари.

const bonus = (actor, k) => Number(actor?.system?.characteristics?.[k]?.bonus) || 0;
const basePR = (actor) => Number(actor?.system?.psyker?.rating) || 0;
const wName = (w) => String(w?.name || "");
const hasToggle = (ctx, key) => Array.isArray(ctx?.toggles) && ctx.toggles.includes(key);

// Вспомогательные матчеры оружия (учитывают RU и EN названия; без ASCII \b на кириллице!)
const isKlaive = (nm) => /^(?:Клэйв|Клейв|Klaive)(?=$|[\s/(«"–-])/i.test(nm) && !/Полуклэйв|Полуклейв|Demiklaive/i.test(nm);
const isDemiklaive = (nm) => /Полуклэйв|Полуклейв|Demiklaive/i.test(nm);
const isHekatariiSpear = (nm) => /Гекатрийское Копь[ёе]|Hekatarii Spear/i.test(nm);
const isAmputator = (nm) => /^(?:Ампутатор|Amputator)(?=$|[\s/(«"–-])/i.test(nm);
const isImpaler = (nm) => /^(?:Пронзатель|Impaler)(?=$|[\s/(«"–-])/i.test(nm);
const isVenomBlade = (nm) => /^(?:Ядовитый Клинок|Venom Blade)(?=$|[\s/(«"–-])/i.test(nm);
const isDjinnBlade = (nm) => /Клинок Джинна|Djinn Blade/i.test(nm);
const isPunisher = (nm) => /^(?:Каратель|Punisher)(?=$|[\s/(«"–-])/i.test(nm);
const isHuskblade = (nm) => /Клинок Обдиратель|Huskblade/i.test(nm);
const isAgonizer = (nm) => /^(?:Агонатор|Агонайзер|Agonizer)(?=$|[\s/(«"–-])/i.test(nm);
const isElectroWhip = (nm) => /Электрокоррозивный Хлыст|Electrocorrosive Whip/i.test(nm);
const isRazorflail = (nm) => /^(?:Бритвоцеп|Razorflail)(?=$|[\s/(«"–-])/i.test(nm);
const isHydraGauntlet = (nm) => /Перчатка Гидры|Hydra Gauntlet/i.test(nm);
const isHellglaive = (nm) => /Адская Глефа|Hellglaive/i.test(nm);
const isStunclaw = (nm) => /Оглушающие Когти|Stunclaw/i.test(nm);
const isBertenZhar = (nm) => /Бертен-Жар|Тело Смерти|Berten/i.test(nm);
const isUdav = (nm) => /Осколкарабин\s*[«"]?Удав/i.test(nm);
const isPenetrator = (nm) => /Осколочная Винтовка\s*[«"]?Пробиватель/i.test(nm);
const isShredder = (nm) => /^(?:Шреддер|Shredder)(?=$|[\s/(«"–-])/i.test(nm);
const isHorrorfex = (nm) => /Хоррорфекс|Horrorfex/i.test(nm);
const isDoomwave = (nm) => /Губительная Волна|Doomwave/i.test(nm);
const isDarkLance = (nm) => /Т[ёе]мное Копь[ёе]|Dark Lance/i.test(nm);
const isHeatLance = (nm) => /Тепловое Копь[ёе]|Heat Lance/i.test(nm);
const isDisruptionBlaster = (nm) => /Бластер Помех|Haywire Blaster/i.test(nm);

// Азуриане / Аспекты / Иннари
const isAvengerCatapult = (nm) => /Сюрикен Катапульта Мстителей|Хранитель Врат|Стрела Кхейна/i.test(nm);
const isGatekeeperCatapult = (nm) => /Хранитель Врат/i.test(nm);
const isSwoopingLasblaster = (nm) => /Лазбластер Пикирующих Ястребов/i.test(nm);
const isCloudsweeper = (nm) => /Сметающий Облака/i.test(nm);
const isHawksTalon = (nm) => /Коготь Ястреба/i.test(nm);
const isSunburstPistol = (nm) => /Солнечный Пистолет/i.test(nm);
const isMandiblasters = (nm) => /Мандибластеры|Mandiblaster/i.test(nm);
const isFirePike = (nm) => /Огненная Пика|Fire Pike/i.test(nm);
const isEyeAkAelron = (nm) => /Око Ак-Аэлрона/i.test(nm);
const isKhaineWrath = (nm) => /Гнев Кхейна/i.test(nm);
const isStarPistol = (nm) => /Зв[ёе]здный Пистолет/i.test(nm);
const isReaperPlasma = (nm) => /^Жнец$/i.test(nm);
const isScorpionClaw = (nm) => /Скорпионья Клешня/i.test(nm);
const isScorpionBite = (nm) => /Скорпионий Хват/i.test(nm);
const isDragonAxe = (nm) => /Драконий Топор/i.test(nm);
const isScorpionTail = (nm) => /Хвост Скорпиона/i.test(nm);
const isDragonTooth = (nm) => /Зуб Дракона/i.test(nm);
const isSlipsword = (nm) => /Скользящий Меч/i.test(nm);
const isGlassSword = (nm) => /Стеклянный Меч/i.test(nm);
const isIshaWitchblade = (nm) => /Ведьмин Клинок Иши|Witchblade of Isha/i.test(nm);
const isDebilitatingWitchblade = (nm) => /Истощающий Ведьмин Клинок|Debilitating Witchblade/i.test(nm);
const isMercilessWitchblade = (nm) => /Беспощадный Ведьмин Клинок|Merciless Witchblade/i.test(nm);
const isCroneWitchblade = (nm) => /Ведьмин Клинок Старухи|Witchblade of Crone/i.test(nm);
const isImmortolator = (nm) => /Самосожжение|Immortolator/i.test(nm);
const isElliarnaBlade = (nm) => /Сияющий Клинок Эллиарны/i.test(nm);
const isSoulRepentant = (nm) => /Раскаивающий Души/i.test(nm);
const isDoombringerSpear = (nm) => /Вестник Рока/i.test(nm);
const isVoidSabre = (nm) => /Пустотная Сабля/i.test(nm);
const isStarGlaive = (nm) => /Зв[ёе]здная Глефа/i.test(nm);
const isSorbakDoom = (nm) => /Рок Сорбака/i.test(nm);
const isThundererWhip = (nm) => /Громовержец/i.test(nm);
const isVibroRifle = (nm) => /Вибро Винтовка/i.test(nm);
const isAspectDart = (nm) => /Дротик С Прямым Лезвием|Сюрикен Дротик|Полый Дротик|Дротик Обездвиживатель|Сейсмическое Копь[ёе]/i.test(nm);
const isImmobilizerDart = (nm) => /Дротик Обездвиживатель|Сейсмическое Копь[ёе]/i.test(nm);
const isFusionDisk = (nm) => /Граната:\s*Фузионный Диск/i.test(nm);

// Арлекины
const isHarlPowerSword = (nm) => /Силовой Меч Арлекинов/i.test(nm);
const isZephyrglaive = (nm) => /Ветряная Глефа/i.test(nm);
const isHarlKiss = (nm) => /Поцелуй Арлекина/i.test(nm);
const isSlicingBlades = (nm) => /Рассекающие Клинки/i.test(nm);
const isStorierOrRose = (nm) => /Меч-Сказитель|Роза Цегораха/i.test(nm);
const isHarlShurikenPistol = (nm) => /Сюрикен Пистолет Арлекинов/i.test(nm);
const isHarlFusionPistol = (nm) => /Фузионный Пистолет Арлекинов/i.test(nm);
const isHarlEmbrace = (nm) => /Объятие Арлекина/i.test(nm);
const isHarlShurikenCannon = (nm) => /Сюрикенная Пушка (Арлекинов|Шута Смерти)/i.test(nm);
const isShriekerCannon = (nm) => /Сюрикенная Пушка Шута Смерти|Крикун/i.test(nm);
const isCrescendo = (nm) => /^Крещендо(?=$|[\s/(«"–-])/i.test(nm);

// Экзодиты
const isKurnousRanged = (nm) => /Лук Курноуса|Рука Курноуса|Kurnous Bow/i.test(nm);
const isExoditeKnightSpear = (nm) => /Копь[ёе] Рыцаря Экзодита|Spear of the Exodite Knight/i.test(nm);
const isHuntingBlade = (nm) => /^Охотничий Клинок(?=$|[\s/(«"–-])/i.test(nm);
const isStoneStaff = (nm) => /^Каменный Посох(?=$|[\s/(«"–-])/i.test(nm);
const isUldanorethi = (nm) => /Длинная Винтовка Улданоретхи|Ульданоретхи/i.test(nm);

/** Проверка, может ли экипированный предмет парировать Flexible (Силовой Меч Арлекинов, Тяжёлый Хопеш Поликс). */
export function weaponCanParryFlexible(weapon) {
  const nm = wName(weapon);
  return Boolean(weapon && (isHarlPowerSword(nm) || /Тяж[ёе]лый Хопеш Поликс|Polix/i.test(nm)));
}

/** Провайдер модификаторов диалога атаки для оружия Друкхари / Аэльдари / Арлекинов / Экзодитов. */
export function aeldariWeaponAttackCtx(actor, weapon, { isMelee = false } = {}, res) {
  const nm = wName(weapon);
  if (!nm) return;

  // ── Клэйв (БАГ ИГРОКА: +20 по сочленениям; на 5+ СУ — бесплатная доп. атака в то же сочленение) ──
  if (isMelee && isKlaive(nm)) {
    res.jointAimMod += 20;
    res.notes.push("Клэйв: +20 на атаки по сочленениям; при 5+ СУ — бесплатная доп. атака в то же сочленение.");
  }
  if (isMelee && isDemiklaive(nm)) {
    res.rerolls.push("Полуклэйв: переброс атак (выбор лучшего результата); Контратака двумя полуклэйвами");
  }
  if (isMelee && isVenomBlade(nm)) {
    res.rerolls.push("Ядовитый Клинок: переброс всех тестов этим оружием");
    res.toggles.push({ key: "wp-venom-blade-poisoned", label: "Ядовитый Клинок: цель отравлена (+2 к кубам урона вместо +1)" });
  }
  if (isMelee && isSlicingBlades(nm)) {
    res.rerolls.push("Рассекающие Клинки (пара): переброс 1 теста атаки и 1 Парирования в ход");
  }
  if (isMelee && isHellglaive(nm)) {
    res.toggles.push({ key: "wp-hellglaive-hellion", label: "Адская Глефа (на геллионе): +20 по сочленениям" });
    res.hit.push({ key: "wp-hellglaive-joint", label: "Адская Глефа: на геллионе (+20 по сочленениям)", mod: 20, auto: false });
  }
  if (isMelee && isRazorflail(nm)) {
    res.toggles.push({ key: "wp-razorflail-whip", label: "Бритвоцеп: режим Хлыста (4–8, Flexible, −Reinforced)" });
  }
  if (isMelee && isHydraGauntlet(nm)) {
    res.toggles.push({ key: "wp-hydra-spikes", label: "Перчатка Гидры: шипы (Когти.Р, R-урон, +4 Dmg, +2 Pen)" });
  }
  if (isMelee && isElectroWhip(nm)) {
    res.toggles.push({ key: "wp-electro-whip-el", label: "Электрокоррозивный Хлыст: переключить урон в E(El)" });
  }
  if (isMelee && isStunclaw(nm)) {
    res.toggles.push({ key: "wp-stunclaw-charge", label: "Оглушающие Когти: Натиск верхом / на геллионе (+1d10 Dmg)" });
  }
  if (!isMelee && isUdav(nm)) {
    res.hit.push({ key: "wp-udav-s", label: "Осколкарабин «Удав»: одиночный (−10)", mod: -10, auto: true, rof: ["single"] });
    res.hit.push({ key: "wp-udav-semi", label: "Осколкарабин «Удав»: короткая (+10)", mod: 10, auto: true, rof: ["semi", "wideSemi"] });
    res.hit.push({ key: "wp-udav-full", label: "Осколкарабин «Удав»: длинная (+20)", mod: 20, auto: true, rof: ["full", "wideFull"] });
  }
  if (!isMelee && isShredder(nm)) {
    res.toggles.push({ key: "wp-shredder-arc", label: "Шреддер: режим Arcing + Blast (2), Rng 60 м (вместо Spray)" });
  }
  if (!isMelee && isHorrorfex(nm)) {
    res.toggles.push({ key: "wp-horrorfex-close", label: "Хоррорфекс: доп. удар ускоренной гранатой (+1d10+12 I(Cr), в упор +2d10+12)" });
  }

  // ── Азуриане / Аспекты ─────────────────────────────────────────────────────
  if (!isMelee && isAvengerCatapult(nm)) {
    res.toggles.push({ key: "wp-avenger-long", label: "Катапульта Мстителей: Дальнобойный (−2 Dmg, −1 Pen, ×1.5 Rng)" });
    res.toggles.push({ key: "wp-avenger-close", label: "Катапульта Мстителей: Ближний (+2 Dmg, +1 Pen, ½ Rng)" });
    res.toggles.push({ key: "wp-avenger-over", label: "Катапульта Мстителей: Усиленный (+3 Dmg, +2 Pen, Extreme 8)" });
  }
  if (!isMelee && isSwoopingLasblaster(nm)) {
    res.hit.push({ key: "wp-hawk-high", label: "Лазбластер Ястребов: цель ниже стрелка", mod: 10, auto: false });
  }
  if (!isMelee && isCloudsweeper(nm)) {
    res.toggles.push({ key: "wp-cloudsweeper-ext", label: "Сметающий Облака: AP брони пробито Pen → Extreme (7)" });
  }
  if (!isMelee && isMandiblasters(nm)) {
    res.hit.push({ key: "wp-mandiblaster", label: "Мандибластеры: психическое наведение (+40, всегда В Упор)", mod: 40, auto: true });
  }
  if (!isMelee && isEyeAkAelron(nm)) {
    res.hit.push({ key: "wp-eye-ak", label: "Око Ак-Аэлрона: всегда бонусы Полного Прицеливания (+40)", mod: 40, auto: true });
  }
  if (!isMelee && isKhaineWrath(nm)) {
    res.toggles.push({ key: "wp-khaine-frenzy", label: "Гнев Кхейна: владелец в Ярости (+1d10 Dmg)" });
    res.toggles.push({ key: "wp-khaine-hatred", label: "Гнев Кхейна: на поле есть цель Hatred (+1d10 Dmg)" });
  }
  if (!isMelee && isStarPistol(nm)) {
    res.toggles.push({ key: "wp-starpistol-max", label: "Звёздный Пистолет: режим Maximal без Recharge (+1d10 Dmg, +2 Pen)" });
  }
  if (isMelee && isSlipsword(nm)) {
    res.toggles.push({ key: "wp-slipsword-cor", label: "Скользящий Меч: против цели с Порчей (+Cor.b цели к Dmg и Pen; база +3)" });
  }
  if (isMelee && isElliarnaBlade(nm)) {
    res.toggles.push({ key: "wp-elliarna-ork", label: "Сияющий Клинок Эллиарны: против Оркоидов (+1d10, Mighty, ×2 Felling)" });
  }
  if (isMelee && isCroneWitchblade(nm)) {
    res.hit.push({ key: "wp-crone-opposed", label: "Ведьмин Клинок Старухи: против избегания / соревновательного приёма (+30)", mod: 30, auto: false });
  }
  if (!isMelee && isSorbakDoom(nm)) {
    res.hit.push({ key: "wp-sorbak-fate", label: "Рок Сорбака: цель с ОС/Inf (+10 за каждое; базово +20)", mod: 20, auto: false });
    res.toggles.push({ key: "wp-sorbak-dmg", label: "Рок Сорбака: против цели с ОС/Inf (+1d10 Dmg)" });
  }
  if (!isMelee && isAspectDart(nm)) {
    res.toggles.push({ key: "wp-dart-veh", label: "Психокостяной Дротик: Полное Прицеливание по технике (+16 Pen)" });
  }
  if (isMelee && isThundererWhip(nm)) {
    res.toggles.push({ key: "wp-thunderer-cond", label: "Громовержец: непоглощ. урон / Conductive броня (+1d10+2 Dmg)" });
  }
  if (!isMelee && isVibroRifle(nm)) {
    res.toggles.push({ key: "wp-vibro-charged", label: "Вибро Винтовка: закреплённый заряженный выстрел (+1d10 Dmg, Recharge)" });
  }
  if (!isMelee && isFusionDisk(nm)) {
    res.hit.push({ key: "wp-fusion-disk-pen", label: "Фузионный Диск: штраф метания (−20)", mod: -20, auto: true });
    res.toggles.push({ key: "wp-fusion-disk-direct", label: "Фузионный Диск: прямое попадание центром (Lance)" });
  }

  // ── Арлекины ───────────────────────────────────────────────────────────────
  if (isMelee && isStorierOrRose(nm)) {
    const ab3 = bonus(actor, "ag") * 3;
    if (ab3 > 0) res.hit.push({ key: "wp-cegorach-art", label: `${nm}: +3×A.b к атакам`, mod: ab3, auto: true });
  }
  if (isMelee && isZephyrglaive(nm)) {
    res.toggles.push({ key: "wp-zephyr-pen", label: "Ветряная Глефа: Pen пробила броню цели (+1d10 Dmg)" });
  }
  if (isMelee && isHarlKiss(nm)) {
    res.toggles.push({ key: "wp-harl-kiss-ext", label: "Поцелуй Арлекина: цель с Machine/Unn.T (Extreme повышается до 6)" });
  }
  if (!isMelee && isHarlShurikenCannon(nm)) {
    res.toggles.push({ key: "wp-harl-antiarmor", label: "Режим против техники: Pen ×3 (обычно 18), без Storm/Extreme/Toxic" });
  }
  if (!isMelee && isCrescendo(nm)) {
    res.jointAimMod += bonus(actor, "ag") * 3;
    res.hit.push({ key: "wp-crescendo-still", label: "Крещендо: не двигался (все ОД, мин 2 → BS+20)", mod: 20, auto: false });
  }

  // ── Экзодиты ───────────────────────────────────────────────────────────────
  if (!isMelee && isKurnousRanged(nm)) {
    res.toggles.push({ key: "wp-kurnous-maiden", label: "На Девственном Мире против захватчиков (+1d10 Dmg, +4 Pen)" });
  }
  if (isMelee && isHuntingBlade(nm)) {
    res.toggles.push({ key: "wp-hunting-immob", label: "Охотничий Клинок: цель обездвижена / в Snare / Monofilament (+1d10 Dmg)" });
  }

  // Пассивный бонус от Вестника Рока в руках на стрелковые атаки
  if (!isMelee && actor?.items?.some?.(i => i.type === "weapon" && i.system?.equipped && isDoombringerSpear(i.name))) {
    res.hit.push({ key: "wp-doombringer-ranged", label: "Вестник Рока (в руке): +10 к стрельбе", mod: 10, auto: true });
  }
}

/** Провайдер эффектов броска урона/свойств для оружия Друкхари / Аэльдари / Арлекинов / Экзодитов. */
export function aeldariWeaponRollFx(ctx) {
  const { actor, weapon, isMelee, rofMode, aimTarget, pointBlank, shortRange, gripKey } = ctx || {};
  const nm = wName(weapon);
  if (!nm) return null;
  const isJoint = aimTarget?.value === "joint";
  const out = [];

  // ── Друкхари ───────────────────────────────────────────────────────────────
  if (isMelee && isKlaive(nm) && isJoint) {
    out.push({
      label: "Клэйв: +20 по сочленениям",
      cardNote: "⚔️ Клэйв: при 5+ СУ на атаке в сочленение — бесплатная доп. атака поверх лимита в то же сочленение без штрафа!"
    });
  }
  if (isMelee && isHekatariiSpear(nm)) {
    const wsb = bonus(actor, "ws");
    if (wsb > 0) out.push({ dmg: wsb, pen: wsb, label: `Гекатрийское Копьё: +WS.b (+${wsb} Dmg и Pen)` });
  }
  if (isMelee && isAmputator(nm)) {
    out.push({
      halfTargetTb: true,
      tripleNetDamage: true,
      label: "Ампутатор: ½ T.b цели и ×3 непоглощённого урона (рука/нога: S+20 vs T+30 → Крит I/R 7)"
    });
  }
  if (isMelee && isImpaler(nm)) {
    const effSb = Math.max(bonus(actor, "s"), actor?.items?.some?.(i => i.type === "talent" && /Eldanesh Technique/i.test(i.name)) ? bonus(actor, "ag") : 0);
    if (effSb > 4) out.push({ rerollDmgBest: true, label: `Пронзатель (S.b ${effSb} > 4): переброс урона (лучший результат)` });
  }
  if (isMelee && isVenomBlade(nm)) {
    const add = hasToggle(ctx, "wp-venom-blade-poisoned") ? 2 : 1;
    out.push({ dieAdd: add, label: `Ядовитый Клинок: +${add} к каждому кубу урона (до 10)` });
  }
  if (isMelee && isPunisher(nm)) {
    out.push({
      shieldRatingPenalty: 35,
      label: "Каратель: −35 тех. щитам, Power Field 1–95 (1–50 vs Reinforced), на 9–10 отключение щита на раунд"
    });
  }
  if (isMelee && isBertenZhar(nm)) {
    const ib = bonus(actor, "int");
    out.push({ critBonus: 1, extraExtremeLevel: ib, label: `Бертен-Жар: Крит +1, Экстрем. урон +I.b (${ib})` });
  }
  if (isMelee && isRazorflail(nm) && hasToggle(ctx, "wp-razorflail-whip")) {
    out.push({ props: [{ key: "flexible" }], removeProps: ["reinforced"], label: "Бритвоцеп (Хлыст 4–8): Flexible, без Reinforced" });
  }
  if (isMelee && isHydraGauntlet(nm) && hasToggle(ctx, "wp-hydra-spikes")) {
    out.push({ dmg: 4, pen: 2, damageType: "rending", label: "Перчатка Гидры (шипы): R-урон, +4 Dmg, +2 Pen" });
  }
  if (isMelee && isElectroWhip(nm) && hasToggle(ctx, "wp-electro-whip-el")) {
    out.push({ damageType: "energy", damageSubtype: "El", label: "Электрокоррозивный Хлыст: тип урона E(El)" });
  }
  if (isMelee && isStunclaw(nm) && hasToggle(ctx, "wp-stunclaw-charge")) {
    out.push({ bonusDice: 1, label: "Оглушающие Когти (Натиск на геллионе): +1d10 Dmg" });
  }
  if (isMelee && isHuskblade(nm)) {
    out.push({ cardNote: "💀 Клинок Обдиратель: при пробитии брони цель получает 1d5 (1d10 при Size 1+) урона в S, T и A." });
  }
  if (isMelee && isDjinnBlade(nm)) {
    out.push({ cardNote: "🗡️ Клинок Джинна: непоглощ. урон наносится также в S и T; при Крите/Экстр. дополнительно +1d5+WS.b в S и T." });
  }
  if (isMelee && isAgonizer(nm)) {
    out.push({ cardNote: "⚡ Агонатор: при Экстр. уроне 1d5 (+2/Размер) в S и P (в Best.Q перманентно); можно менять урон на штраф к Shocking." });
  }
  if (!isMelee && isPenetrator(nm) && isJoint) {
    out.push({ props: [{ key: "toxic", rating: 6 }], label: "Пробиватель (в сочленение): Toxic +1 (6); в шею — тест ½ Toxic или паралич" });
  }
  if (!isMelee && isShredder(nm)) {
    const patch = { targetEvadeMod: -10, label: "Шреддер: −10 на физ. избегание (смерть/потеря конечн. → паралич)" };
    if (hasToggle(ctx, "wp-shredder-arc")) {
      patch.props = [{ key: "arcing" }, { key: "blast", rating: 2 }];
      patch.removeProps = ["spray"];
      patch.label = "Шреддер (Arcing + Blast 2, 60 м): −10 физ. избеганию";
    }
    out.push(patch);
  }
  if (!isMelee && isHorrorfex(nm) && hasToggle(ctx, "wp-horrorfex-close")) {
    out.push({ bonusFormula: pointBlank ? "2d10+12" : "1d10+12", label: `Хоррорфекс: удар ускоренной гранатой (${pointBlank ? "2d10+12" : "1d10+12"} I(Cr) до взрыва)` });
  }
  if (!isMelee && isDoomwave(nm)) {
    const daem = (actor?.items || []).filter(i => i.type === "trait" && /Daemonic|Демоническ/i.test(i.name))
      .reduce((m, i) => Math.max(m, Number(i.system?.rating) || Number(String(i.name).match(/\((\d+)\)/)?.[1]) || 0), 0);
    if (daem > 0) out.push({ dmg: daem, label: `Губительная Волна: +Daemonic (${daem}) к урону` });
  }
  if (!isMelee && isDarkLance(nm)) {
    out.push({ cardNote: "🌑 Тёмное Копьё: по цели Size ≤1 тест T−10 или ×2 урона (▲); Size ≤0 испаряется бесследно." });
  }
  if (!isMelee && isHeatLance(nm)) {
    out.push({ cardNote: "🔥 Тепловое Копьё: по цели Size ≤2 тест T−30 или ×2 урона (▲); Size ≤1 при непогл. уроне — Крит E 6." });
  }
  if (!isMelee && isDisruptionBlaster(nm)) {
    out.push({ cardNote: "⚡ Бластер Помех: при Haywire 9+ техника получает 5d5 непоглощаемого E и цепной разряд 3 раунда." });
  }

  // ── Азуриане / Малые Аспекты / Видящие ─────────────────────────────────────
  if (!isMelee && isAvengerCatapult(nm)) {
    if (hasToggle(ctx, "wp-avenger-long")) out.push({ dmg: -2, pen: -1, label: "Катапульта Мстителей (Дальнобойный): −2 Dmg, −1 Pen" });
    else if (hasToggle(ctx, "wp-avenger-close")) out.push({ dmg: 2, pen: 1, label: "Катапульта Мстителей (Ближний): +2 Dmg, +1 Pen" });
    else if (hasToggle(ctx, "wp-avenger-over")) out.push({ dmg: 3, pen: 2, props: [{ key: "extreme", rating: 8 }], label: "Катапульта Мстителей (Усиленный): +3 Dmg, +2 Pen, Extreme (8)" });
  }
  if (isMelee && isGatekeeperCatapult(nm)) {
    out.push({ dmg: 3, pen: 1, props: [{ key: "concussive", rating: 0 }], label: "Хранитель Врат (рукопашная): +3 Dmg, +1 Pen, Concussive (0)" });
  }
  if (!isMelee && isCloudsweeper(nm) && hasToggle(ctx, "wp-cloudsweeper-ext")) {
    out.push({ props: [{ key: "extreme", rating: 7 }], label: "Сметающий Облака (AP пробито): Extreme (7)" });
  }
  if (!isMelee && isHawksTalon(nm) && pointBlank) {
    out.push({ props: [{ key: "lance" }], label: "Коготь Ястреба (В Упор): Lance" });
  }
  if (!isMelee && isFirePike(nm) && pointBlank) {
    out.push({ props: [{ key: "proven", rating: 6 }], label: "Огненная Пика (В Упор): Proven (6)" });
  }
  if (!isMelee && isSunburstPistol(nm)) {
    out.push({ cardNote: "☀️ Солнечный Пистолет: Proven равен числу чётных успехов атаки (до 10), +1 Dmg/Pen за чётный успех." });
  }
  if (!isMelee && isKhaineWrath(nm)) {
    let extraD = 0;
    if (hasToggle(ctx, "wp-khaine-frenzy")) extraD += 1;
    if (hasToggle(ctx, "wp-khaine-hatred")) extraD += 1;
    if (extraD > 0) out.push({ bonusDice: extraD, label: `Гнев Кхейна: +${extraD}d10 Dmg` });
  }
  if (!isMelee && isStarPistol(nm) && hasToggle(ctx, "wp-starpistol-max")) {
    out.push({ bonusDice: 1, pen: 2, props: [{ key: "blast", rating: 2 }], label: "Звёздный Пистолет (Maximal без Recharge): +1d10 Dmg, +2 Pen, Blast (2)" });
  }
  if (!isMelee && isReaperPlasma(nm)) {
    out.push({ cardNote: "🔥 Жнец: дополнительно выпускает Spray 30 м (1d10+10 E(Fl), Pen 5, Blinding 0, Flame 2d10)." });
  }
  if (isMelee && isDragonAxe(nm)) {
    out.push({ bypassMeltaPen: 15, label: "Драконий Топор: Flame (2d10); против иммунных к Melta Pen → 15" });
  }
  if (isMelee && isScorpionTail(nm) && isJoint) {
    out.push({ props: [{ key: "toxic", rating: 3 }], label: "Хвост Скорпиона (сочленение): Toxic +1 (3)" });
  }
  if (isMelee && isDragonTooth(nm)) {
    const infb = bonus(actor, "inf");
    if (infb > 0) out.push({ dmg: infb, label: `Зуб Дракона: +Inf.b (+${infb} Dmg)` });
  }
  if (isMelee && isSlipsword(nm) && hasToggle(ctx, "wp-slipsword-cor")) {
    out.push({ dmg: 3, pen: 3, label: "Скользящий Меч (+Cor.b цели к Dmg/Pen; базово +3)" });
  }
  if (isMelee && isGlassSword(nm)) {
    const ab = Math.min(10, bonus(actor, "ag"));
    if (ab > 0) out.push({ dmg: ab, pen: ab, label: `Стеклянный Меч: +A.b (+${ab} Dmg и Pen; 12-й удар → взрыв Blast 8)` });
  }
  if (isMelee && isIshaWitchblade(nm)) {
    out.push({ useWpbForSb: true, label: `Ведьмин Клинок Иши: W.b (${bonus(actor, "wp")}) вместо S.b/A.b в уроне и поглощении` });
  }
  if (isMelee && isDebilitatingWitchblade(nm)) {
    const pr = basePR(actor);
    out.push({
      noForcePen: true,
      props: pr > 0 ? [{ key: "felling", rating: pr }] : [],
      label: `Истощающий Ведьмин Клинок: без Force Pen, Felling (+${pr})`
    });
  }
  if (isMelee && isMercilessWitchblade(nm)) {
    out.push({ noForcePen: true, label: "Беспощадный Ведьмин Клинок: без Force Pen, срывает поддерживаемые силы" });
  }
  if (isMelee && isImmortolator(nm)) {
    const pr = basePR(actor);
    out.push({ cardNote: `🔥 Самосожжение: Flame (${Math.max(1, Math.ceil(pr / 2))}d10), избегание −${pr * 3}, Spray +${pr * 5} м.` });
  }
  if (isMelee && isElliarnaBlade(nm) && hasToggle(ctx, "wp-elliarna-ork")) {
    out.push({ bonusDice: 1, props: [{ key: "mighty" }, { key: "felling", rating: 12 }], label: "Сияющий Клинок Эллиарны (vs Орки): +1d10, Mighty, ×2 Felling" });
  }
  if (isMelee && isSoulRepentant(nm)) {
    const infb = bonus(actor, "inf");
    const hat2 = (actor?.items || []).filter(i => i.type === "talent" && /Hatred|Ненависть/i.test(i.name) && (Number(i.system?.tier) || 1) >= 2).length;
    const total = infb + hat2;
    if (total > 0) out.push({ dmg: total, pen: total, label: `Раскаивающий Души: +Inf.b (${infb}) + Hatred T2 (${hat2}) к Dmg/Pen` });
  }
  if (isMelee && isVoidSabre(nm)) {
    out.push({ ignoreOrganicTb: true, label: "Пустотная Сабля: игнорирует органический T.b, психический Toxic (в S и T)" });
  }
  if (isMelee && isStarGlaive(nm)) {
    out.push({ cardNote: "⭐ Звёздная Глефа: при 5+ СУ — доп. атака (далее 6+, 7+…)." });
  }
  if (!isMelee && isSorbakDoom(nm) && hasToggle(ctx, "wp-sorbak-dmg")) {
    out.push({ bonusDice: 1, label: "Рок Сорбака (цель с ОС/Inf): +1d10 Dmg" });
  }
  if (!isMelee && isAspectDart(nm)) {
    if (hasToggle(ctx, "wp-dart-veh")) out.push({ pen: 16, label: "Психокостяной Дротик (по технике с Полным Прицелом): +16 Pen" });
    if (isImmobilizerDart(nm)) out.push({ ignoreShield: true, label: "Дротик Обездвиживатель: игнорирует силовые щиты (кроме некронских фазовых)" });
  }
  if (isMelee && isThundererWhip(nm) && hasToggle(ctx, "wp-thunderer-cond")) {
    out.push({ bonusDice: 1, dmg: 2, label: "Громовержец (непогл./Conductive): +1d10+2 Dmg" });
  }
  if (!isMelee && isVibroRifle(nm) && hasToggle(ctx, "wp-vibro-charged")) {
    out.push({ bonusDice: 1, props: [{ key: "recharge" }], label: "Вибро Винтовка (заряженный выстрел): +1d10 Dmg, Recharge" });
  }
  if (!isMelee && isFusionDisk(nm) && hasToggle(ctx, "wp-fusion-disk-direct")) {
    out.push({ props: [{ key: "lance" }], label: "Фузионный Диск (прямое попадание): Lance" });
  }

  // ── Арлекины ───────────────────────────────────────────────────────────────
  if (isMelee && isHarlPowerSword(nm)) {
    const patch = {
      shieldRatingPenalty: 25,
      props: [{ key: "proven", rating: 9 }],
      label: "Силовой Меч Арлекинов: −25 щитам, Proven (9), парирует Flexible"
    };
    if (isJoint) {
      patch.bonusDice = 1;
      patch.cardNote = "🎭 Силовой Меч Арлекинов (в сочленение): +1d10 и ещё +1d10 за каждые 3 Успеха!";
    }
    out.push(patch);
  }
  if (isMelee && isZephyrglaive(nm) && hasToggle(ctx, "wp-zephyr-pen")) {
    out.push({ bonusDice: 1, label: "Ветряная Глефа (Pen пробила AP): +1d10 Dmg" });
  }
  if (isMelee && isHarlKiss(nm)) {
    const wsb = bonus(actor, "ws");
    const extRating = hasToggle(ctx, "wp-harl-kiss-ext") ? 6 : 1;
    out.push({
      critBonus: 2,
      extraExtremeLevel: wsb,
      props: [{ key: "extreme", rating: extRating }],
      label: `Поцелуй Арлекина: Extreme (${extRating}), Крит R +2, Экстр. +WS.b (${wsb})`,
      cardNote: "💋 Поцелуй Арлекина: при непогл. уроне цель проходит T−30 или получает Крит R = Провалам (до 7)."
    });
  }
  if (isMelee && isSlicingBlades(nm)) {
    const shPen = bonus(actor, "ws") * 3;
    out.push({ shieldRatingPenalty: shPen, label: `Рассекающие Клинки: −${shPen} (WS.b×3) рейтингу щитов цели` });
  }
  if (isMelee && isStorierOrRose(nm)) {
    const ab = bonus(actor, "ag");
    out.push({
      dmg: ab,
      pen: ab,
      targetEvadeMod: -(ab * 3),
      shieldRatingPenalty: ab * 3,
      label: `${nm}: +${ab} Dmg/Pen, врагам −${ab * 3} на избегание и щиты`
    });
  }
  if (!isMelee && isHarlShurikenPistol(nm) && isJoint) {
    out.push({ bonusDice: 1, cardNote: "🎭 Сюрикен Пистолет Арлекинов (в сочленение): +1d10 и ещё +1d10 за каждые 3 Успеха!" });
  }
  if (!isMelee && isHarlFusionPistol(nm)) {
    if (pointBlank) out.push({ ignoreArmor: true, label: "Фузионный Пистолет Арлекинов (В Упор): игнорирует AP брони цели" });
    if (isJoint) out.push({ bonusDice: 1, cardNote: "🎭 Фузионный Пистолет Арлекинов (в сочленение): +1d10 и ещё +1d10 за каждые 3 Успеха!" });
  }
  if (!isMelee && isHarlEmbrace(nm)) {
    if (pointBlank) out.push({ bonusDice: 1, dmg: 6, pen: 3, label: "Объятие Арлекина (В Упор): +1d10, +6 Dmg, +3 Pen" });
    else if (shortRange) out.push({ dmg: 4, pen: 2, label: "Объятие Арлекина (Короткая): +4 Dmg, +2 Pen" });
  }
  if (!isMelee && isHarlShurikenCannon(nm)) {
    if (hasToggle(ctx, "wp-harl-antiarmor")) {
      out.push({ penMult: 3, removeProps: ["storm", "extreme", "toxic"], label: "Сюрикенная Пушка Арлекинов (против техники): Pen ×3, без Storm/Extreme/Toxic" });
    }
    if (isShriekerCannon(nm)) {
      out.push({ cardNote: "☠️ Пушка Крикун: на 3+ СУ дополнительно 1d10 урона в S и T цели; гибель от Toxic → взрыв 1d10+6 R, Blast (7), Toxic (7)!" });
    }
  }
  if (!isMelee && isCrescendo(nm)) {
    const ab = bonus(actor, "ag");
    out.push({ dmg: ab, label: `Крещендо: +A.b (+${ab} Dmg), +${ab * 3} в сочленения` });
  }

  // ── Экзодиты ───────────────────────────────────────────────────────────────
  if (!isMelee && isKurnousRanged(nm) && hasToggle(ctx, "wp-kurnous-maiden")) {
    out.push({ bonusDice: 1, pen: 4, label: `${nm} (Девственный Мир vs захватчики): +1d10 Dmg, +4 Pen` });
  }
  if (isMelee && isExoditeKnightSpear(nm) && rofMode === "charge") {
    out.push({ bonusDice: 1, label: "Копьё Рыцаря Экзодита (Натиск): +1d10 Dmg" });
  }
  if (isMelee && isHuntingBlade(nm)) {
    if (isJoint) out.push({ bonusDice: 1, dmg: 4, label: "Охотничий Клинок (в шею/сочленение): +1d10+4 Dmg" });
    if (hasToggle(ctx, "wp-hunting-immob")) out.push({ bonusDice: 1, label: "Охотничий Клинок (обездвиженная цель): +1d10 Dmg" });
  }

  // ── Двуручные свойства (2р хват) — страховка, если на старых предметах нет gripProps2h ──
  if (isMelee && String(gripKey || "") === "2р") {
    if (/Эльдарская Силовая Булава|Эльдарский Силовой Кистень/i.test(nm)) {
      out.push({ props: [{ key: "concussive", rating: 0 }], label: "Двуручный хват: Concussive (0)" });
    } else if (/Эльдарский Шоковый Молот/i.test(nm)) {
      out.push({ props: [{ key: "concussive", rating: 3 }], label: "Двуручный хват: Concussive (3)" });
    } else if (/Психокостяной Молот/i.test(nm)) {
      out.push({ props: [{ key: "concussive", rating: 1 }, { key: "shocking" }], label: "Двуручный хват: Concussive (1), Shocking" });
    }
  }

  return out.length ? out : null;
}

/** Пассивные бонусы навыков и тестов от экипированного оружия Друкхари / Аэльдари / Экзодитов. */
export function aeldariWeaponTestMods(actor, { skillKey = "", charKey = "" } = {}) {
  const mods = [];
  const equipped = (actor?.items || []).filter(i => i.type === "weapon" && i.system?.equipped);
  for (const w of equipped) {
    const nm = wName(w);
    if (skillKey === "command" && isVenomBlade(nm)) {
      mods.push({ key: "wp-venom-cmd", talent: "Ядовитый Клинок", label: "Ядовитый Клинок: командование Друкхари", mod: 30, auto: false });
    }
    if (skillKey === "operate" && isHellglaive(nm)) {
      mods.push({ key: "wp-hellglaive-op", talent: "Адская Глефа", label: "Адская Глефа: Operate (Aeronautica) на геллионе", mod: 10, auto: false });
    }
    if (skillKey === "command" && isStarGlaive(nm)) {
      mods.push({ key: "wp-starglaive-cmd", talent: "Звёздная Глефа", label: "Звёздная Глефа: командование эльдарами", mod: 20, auto: false });
    }
    if ((skillKey === "dodge" || skillKey === "parry") && isStarGlaive(nm)) {
      mods.push({ key: "wp-starglaive-ev", talent: "Звёздная Глефа", label: "Звёздная Глефа: физическое избегание", mod: 20, auto: true });
    }
    if (skillKey === "survival" && isUldanorethi(nm)) {
      mods.push({ key: "wp-uldan-surv", talent: "Винтовка Ульданоретхи", label: "Винтовка Ульданоретхи: автоуспех Survival в дикой природе", mod: 0, auto: true, note: "Автоуспех Survival в дикой природе" });
    }
    if (skillKey === "trade" && isHuntingBlade(nm)) {
      mods.push({ key: "wp-hunting-trade", talent: "Охотничий Клинок", label: "Охотничий Клинок: тонкая работа Trade (Carpenter/Cook/Farmer/Jeweler/Mason)", mod: 10, auto: false });
    }
    if (charKey === "s" && isScorpionClaw(nm)) {
      mods.push({ key: "wp-scorp-claw-s", talent: "Скорпионья Клешня", label: "Скорпионья Клешня: тесты рукой (+20 S)", mod: 20, auto: false });
    }
    if (charKey === "s" && isScorpionBite(nm)) {
      mods.push({ key: "wp-scorp-bite-s", talent: "Скорпионий Хват", label: "Скорпионий Хват: тесты рукой (+10 S)", mod: 10, auto: false });
    }
  }
  return mods;
}

/** Психо-бонусы от эльдарского/экзодитского оружия (Каменный Посох, Посох Туманов, Копьё Малан’тай, Гравитационный Клинок). */
export function aeldariWeaponPsyFx(actor, power, fx) {
  const equipped = (actor?.items || []).filter(i => i.type === "weapon" && i.system?.equipped);
  const disc = String(power?.system?.discipline || power?.name || "").toLowerCase();
  for (const w of equipped) {
    const nm = wName(w);
    if (isStoneStaff(nm) && /биомант|геомант|миров[а-яё]*\s+пев|bioman|geoman|worldsing/i.test(disc)) {
      fx.testMod += 10;
      fx.notes.push("Каменный Посох (на земле): +10 (+15 вбитый в землю)");
    }
    if (/Посох Туманов|Копь[ёе] Малан[’']?тай/i.test(nm)) {
      fx.testMod += 15;
      fx.notes.push(`${nm}: Best.Q Психофокус (+15)`);
    }
    if (/Гравитационный Клинок/i.test(nm) && /телекинез|telekines/i.test(disc)) {
      fx.testMod += 30;
      fx.notes.push("Гравитационный Клинок (Телекинетический режим): +30 Телекинез");
    }
  }
}
