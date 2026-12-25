// ════════════════════════════════════════════════════════════════════════
//  Боеприпасы (Warhammer DBC) — компендиум "ammunition".
//  Предметы type="ammo". По правилам системы 1 единица запаса = 1 МАГАЗИН
//  (достаточно, чтобы заполнить стандартный магазин оружия).
//
//  Поля автоматики применяются в attack.mjs:
//    damageMod / penetrationMod / rangeMod(+м) / rangeMultiplier(×) /
//    damageTypeOverride / attackMod. Дарованные свойства (Toxic, Flame,
//    Crippling…) и ситуативные эффекты выводятся текстом из `special`,
//    полные правила — в `description`.
//
//  rarity (R) = доступность (availability).
// ════════════════════════════════════════════════════════════════════════

import { AEL_AMMO_EXT } from "./aeldari-gear-ext.mjs";
import { MECHANICUM_AMMO } from "./mechanicum-arsenal.mjs";

const IMG = "icons/svg/target.svg";

function _normProp(p) {
  return typeof p === "string"
    ? { key: p, rating: 0, rating2: 0 }
    : { key: p.key, rating: p.rating ?? 0, rating2: p.rating2 ?? 0 };
}

function _normCondMod(c) {
  return {
    label: c.label || "",
    atk: c.atk || 0,
    dmg: c.dmg || 0,
    pen: c.pen || 0,
    dmgDice: c.dmgDice || 0,
    ...(c.critBonus ? { critBonus: Number(c.critBonus) || 0 } : {}),
    ...(c.targetEvadeMod ? { targetEvadeMod: Number(c.targetEvadeMod) || 0 } : {}),
    ...(c.reliabilityMod ? { reliabilityMod: Number(c.reliabilityMod) || 0 } : {}),
    ...(c.ignoreShield ? { ignoreShield: true } : {}),
    ...(c.ignoreIncorporeal ? { ignoreIncorporeal: true } : {}),
    ...(c.ignoreDaemonic ? { ignoreDaemonic: true } : {}),
    ...(c.ignoreCover ? { ignoreCover: true } : {}),
    wp: (c.wp || []).map(p => (typeof p === "string"
      ? p
      : { key: p.key, rating: p.rating ?? 0, rating2: p.rating2 ?? 0 })),
    rm: [...(c.rm || [])],
    note: c.note || ""
  };
}

// Типы урона: E→energy, I→impact, R→rending, X→blast/взрыв, C→chemical
function A(name, o) {
  return {
    name, type: "ammo", img: o.img || IMG, folder: o.folder,
    system: {
      description:         o.desc || "",
      notes:               "",
      book: o.book ?? (o.cat === "splinter_crystals" ? "aeldari-branches" : "core"),
      weaponTypes:         o.wt || [],
      ammoCategory:        o.cat || "bullets",
      rarity:              o.r ?? 0,
      quantity:            0,
      weight:              o.w ?? 0,
      availability:        o.r ?? 0,
      attackMod:           o.atk ?? 0,
      damageMod:           o.dmg ?? 0,
      // «+1 кубик урона» (Фарос, Осирис, стр. 203) — доп. d10 к первому попаданию.
      damageDiceMod:       o.dmgDice ?? 0,
      damageTypeOverride:  o.dt || "",
      damageSubtype:       o.dtSub || "",
      penetrationMod:      o.pen ?? 0,
      rangeMod:            o.rng ?? 0,
      rangeMultiplier:     o.rngx ?? 1.0,
      reliabilityMod:      o.reliabilityMod ?? 0,
      clipMult:            o.clipMult ?? 1.0,
      clipMod:             o.clipMod ?? 0,
      clipSet:             o.clipSet ?? 0,
      clipInfinite:        Boolean(o.clipInfinite),
      rofSemiMod:          o.rofSemiMod ?? 0,
      rofFullMod:          o.rofFullMod ?? 0,
      rofSemiSet:          o.rofSemiSet ?? -1,
      rofFullSet:          o.rofFullSet ?? -1,
      semiMod:             o.semiMod ?? 0,
      fullMod:             o.fullMod ?? 0,
      aimMod:              o.aimMod ?? 0,
      critBonus:           o.critBonus ?? 0,
      targetEvadeMod:      o.targetEvadeMod ?? 0,
      shieldRatingPenalty: o.shieldRatingPenalty ?? 0,
      noDamage:            Boolean(o.noDamage),
      dieSizeOverride:     o.dieSizeOverride ?? 0,
      tearingExtra:        o.tearingExtra ?? 0,
      ignoreShield:        Boolean(o.ignoreShield),
      ignoreIncorporeal:   Boolean(o.ignoreIncorporeal),
      ignoreDaemonic:      Boolean(o.ignoreDaemonic),
      ignoreCover:         Boolean(o.ignoreCover),
      ignoreNaturalArmour: Boolean(o.ignoreNaturalArmour),
      ignoreOrganicTb:     Boolean(o.ignoreOrganicTb),
      silenced:            Boolean(o.silenced),
      special:             o.props || "",
      // УСЛОВНЫЕ модификаторы (стр. 203): «+10 против целей с душами», «+30
      // против псайкеров и демонов» и т.п. Безусловно применять их нельзя, но
      // и прятать в текст жалко — диалог атаки покажет их отдельными галочками.
      // { label, atk, dmg, pen, dmgDice, wp:[ключи или {key,rating,rating2}], rm:[ключи], note }
      condMods:            (o.cond || []).map(_normCondMod),
      // Свойства ОРУЖИЯ, которые даёт боеприпас (стр. 203): Шип → Crippling(1),
      // Думдум → Tearing/Primitive и т.д. Формат как у оружия: {key, rating, rating2}.
      // Движок атаки подмешивает их к свойствам ствола (attack.mjs).
      properties:          (o.wp || []).map(_normProp),
      removeProps:         [...(o.rm || [])],
      propDeltas:          (o.propDeltas || []).map(d => ({ ...d })),
      ...(o.onHitEffect ? { onHitEffect: structuredClone(o.onHitEffect) } : {})
    }
  };
}

// ── Папки ──
const F_STD = "Стандартные";
const F_BUL = "Специальные · Пули";
const F_SHOT = "Специальные · Дробовик";
const F_AUTO = "Специальные · Автопушка";
const F_BAT = "Специальные · Батареи";
const F_BOLT = "Специальные · Болты";
const F_PLASMA = "Специальные · Плазма";
const F_MELTA = "Специальные · Мельта";
const F_FLAME = "Специальные · Огнемёт";
const F_SPLINTER = "Специальные · Осколочное";

// ── Типы оружия по семействам ──
const WT_SOLID  = ["solid"];
const WT_LAS    = ["laser"];
const WT_BOLT   = ["bolt"];
const WT_PLASMA = ["plasma"];
const WT_MELTA  = ["melta"];
const WT_FLAME  = ["flame"];
const WT_SPLINTER = ["splinter"];

const _AMMO_LIBRARY = [
  // ══════════════ СТАНДАРТНЫЕ ══════════════
  A("Пули", { folder: [F_STD], cat: "bullets", wt: ["solid","lowtech"], r: -3,
    desc: "Стандартные боеприпасы для стаб- и авто-оружия. 1 единица = полный магазин." }),
  A("Дробь", { folder: [F_STD], cat: "shotgun_shells", wt: WT_SOLID, r: -2,
    desc: "Стандартная картечь для дробовиков. 1 единица = полный магазин." }),
  A("Тяжёлая дробь", { folder: [F_STD], cat: "shotgun_shells", wt: WT_SOLID, r: -1,
    desc: "Боеприпас флотской дробепушки. 1 единица = полный магазин." }),
  A("Сеточный выстрел", { folder: [F_STD], cat: "exotic", wt: ["exotic"], r: -1,
    desc: "Заряд сеточной пушки. 1 единица = полный магазин." }),
  A("Авто-снаряды", { folder: [F_STD], cat: "auto_shells", wt: WT_SOLID, r: 0,
    desc: "Стандартные снаряды для автопушек. 1 единица = полный магазин." }),
  A("Лёгкие авто-снаряды", { folder: [F_STD], cat: "auto_shells", wt: WT_SOLID, r: 1,
    desc: "Снаряды для цепной пушки и штурмовой пушки. 1 единица = полный магазин." }),
  A("Зачарованные пули", { folder: [F_STD], cat: "exotic", wt: ["exotic"], r: 3,
    desc: "Боеприпас пушки «Жнец Душ». 1 единица = полный магазин." }),
  A("Батареи", { folder: [F_STD], cat: "batteries", wt: WT_LAS, r: -1,
    desc: "Заряд для ручного лаз-оружия. Может быть перезаряжена от сети или генераторов. 1 единица = полный магазин." }),
  A("Тяжёлые батареи", { folder: [F_STD], cat: "batteries", wt: WT_LAS, r: 0,
    desc: "Заряд для тяжёлого лаз-оружия. Может быть перезаряжена от сети или генераторов. 1 единица = полный магазин." }),
  A("Сверхконденсаторы", { folder: [F_STD], cat: "batteries", wt: ["laser","exotic"], r: 2,
    desc: "Заряд для волькитового и грав-оружия. Может быть перезаряжен от сети или генераторов. 1 единица = полный магазин." }),
  A("Болты", { folder: [F_STD], cat: "bolts", wt: WT_BOLT, r: 1,
    desc: "Стандартные болты для болт-оружия. 1 единица = полный магазин." }),
  A("Плазменное топливо", { folder: [F_STD], cat: "plasma_fuel", wt: WT_PLASMA, r: 2,
    desc: "Топливная ячейка для плазма-оружия. 1 единица = полный магазин." }),
  A("Мельта-топливо", { folder: [F_STD], cat: "melta_fuel", wt: WT_MELTA, r: 1,
    desc: "Топливная ячейка для мельта-оружия. 1 единица = полный магазин." }),
  A("Прометий", { folder: [F_STD], cat: "flame_fuel", wt: WT_FLAME, r: 0,
    desc: "Горючее для огнемётов. 1 единица = полный бак." }),
  A("Стрелы", { folder: [F_STD], cat: "arrows", wt: ["lowtech"], r: -3,
    desc: "Боеприпас для луков и арбалетов. 1 единица = полный запас (колчан)." }),
  A("Амуниция Механикум", { folder: [F_STD], cat: "mechanus", wt: ["exotic"], r: 1,
    desc: "Боеприпас для экзотического оружия Механикум. 1 единица = полный магазин." }),
  A("Экзотическая амуниция", { folder: [F_STD], cat: "exotic", wt: ["exotic"], r: 2,
    desc: "Боеприпас для экзотического оружия. 1 единица = полный магазин." }),
  // ── Стандартные боеприпасы Аэльдари и Друкхари (ael#2023, br#1355) ──
  A("Психокостяные кристаллы", { folder: [F_STD], cat: "shuriken_crystals", wt: ["shuriken"], r: -3, book: "aeldari",
    desc: "Стандартные психокостяные кристаллы-сердечники для сюрикен-оружия Аэльдари. 1 единица = полный магазин." }),
  A("Призменные кристаллы", { folder: [F_STD], cat: "batteries", wt: ["prisma"], r: 2, book: "aeldari",
    desc: "Стандартные кристаллы-накопители для призменного оружия Аэльдари. Могут перезаряжаться от психокостяной сети (или переводиться через Психозарядник). 1 единица = полный магазин." }),
  A("Моносетевые капсулы", { folder: [F_STD], cat: "monofilament", wt: ["monofilament"], r: -1, book: "aeldari",
    desc: "Стандартные капсулы с мономолекулярной сетью для моносетевого оружия Аэльдари. 1 единица = полный магазин." }),
  A("Мононитевые капсулы", { folder: [F_STD], cat: "monofilament", wt: ["monofilament"], r: 0, book: "aeldari",
    desc: "Стандартные капсулы с мономолекулярной нитью для мононитевого оружия Аэльдари. 1 единица = полный магазин." }),
  A("Фузионное топливо", { folder: [F_STD], cat: "melta_fuel", wt: ["fusion"], r: 1, book: "aeldari",
    desc: "Стандартная топливная ячейка для фузионного оружия Аэльдари. 1 единица = полный магазин." }),
  A("Темносветовое топливо", { folder: [F_STD], cat: "darklight_fuel", wt: ["darklight"], r: 2, book: "aeldari-branches",
    desc: "Стандартная капсула антисвета для тёмносветового оружия Друкхари. 1 единица = полный магазин." }),

  // ══════════════ ПУЛИ (специальные) ══════════════
  A("Трассер", { folder: [F_BUL], cat: "bullets", wt: WT_SOLID, r: -2,
    cond: [{ label: "Повторный выстрел по той же цели", atk: 5 }],
    props: "+5 на следующий выстрел по той же цели",
    desc: "Пуля оставляет ярко светящийся след. Даёт +5 на следующий выстрел по той же цели. Более редкие пули могут браться в модификации трассеров без увеличения редкости." }),
  A("Шип", { folder: [F_BUL], cat: "bullets", wt: WT_SOLID, r: -1, wp: [{ key: "crippling", rating: 1 }],
    props: "Crippling (1)",
    desc: "Пустотелая пуля, заполненная тесно скрученной бритвенно-острой проволокой, терзающей рану. Даёт свойство Crippling (1)." }),
  A("Думдум", { folder: [F_BUL], cat: "bullets", wt: WT_SOLID, r: -1, dmg: 2, wp: [{ key: "crippling", rating: 1 }, "primitive", "tearing"],
    props: "Crippling (1), Primitive, Tearing",
    desc: "Экспансивная пуля, наносящая максимальный урон по мягким тканям. Даёт +2 урона и свойства Crippling (1), Primitive и Tearing." }),
  A("Токс", { folder: [F_BUL], cat: "bullets", wt: WT_SOLID, r: -1, wp: [{ key: "toxic", rating: 2 }],
    props: "Toxic (2)",
    desc: "Пуля, оставляющая в ране след из быстро растворимого порошкового яда. Даёт свойство Toxic (2)." }),
  A("Субзвуковая", { folder: [F_BUL], cat: "bullets", wt: WT_SOLID, r: -1,
    silenced: true,
    cond: [{ label: "Тихий выстрел (−20 к Слуху; с глушителем — бесшумно)", note: "Снижает слышимость выстрела как глушитель; в связке с глушителем выстрел бесшумен" }],
    onHitEffect: { kind: "stealth", hearingPenalty: -20, silentWithSuppressor: true },
    props: "Тише выстрел (как глушитель); с глушителем — бесшумно",
    desc: "Уменьшает звук выстрела аналогично глушителю; в комбинации с глушителем делает выстрел бесшумным." }),
  A("Кровопускатель", { folder: [F_BUL], cat: "bullets", wt: WT_SOLID, r: 0,
    cond: [{ label: "Биологическая цель: при непоглощённом уроне 1d10 ≤ урон → Кровотечение", note: "Антикоагулянт: бросок 1d10 ≤ непоглощённого урона вызывает Кровотечение" }],
    onHitEffect: { kind: "bleeding", targetFilter: "biological", rollFormula: "1d10", threshold: "netDamage", grantsCondition: "bleeding" },
    props: "Кровотечение при непоглощённом уроне по биологической цели (1d10 ≤ урон)",
    desc: "Пуля с пустым наконечником, заполненным антикоагулянтом. Когда наносит непоглощённый урон по биологической цели, бросьте 1d10 — если результат не выше урона, цель получает Кровотечение." }),
  A("Останавливатель", { folder: [F_BUL], cat: "bullets", wt: WT_SOLID, r: 0, pen: 3,
    desc: "Бронебойная пуля со стальным наконечником. Даёт +3 Пробитие." }),
  A("Инферно", { folder: [F_BUL], cat: "bullets", wt: WT_SOLID, r: 1, dt: "energy", dtSub: "Fl", wp: ["flame"],
    props: "Flame",
    desc: "Пуля с пустым наконечником, заполненная прометием. Меняет вид урона на E(Fl), даёт свойство Flame." }),
  A("Шататель", { folder: [F_BUL], cat: "bullets", wt: WT_SOLID, r: 1,
    cond: [{ label: "Телдритический импульс: цель S+20+(15×Размер) или Сбита с ног", note: "При попадании цель проходит тест S+20+(15×Размер), иначе падает (Сбит с ног)" }],
    onHitEffect: { kind: "knockdown", testChar: "s", testMod: 20, sizeMult: 15, grantsCondition: "prone" },
    props: "Тест S+20+(15×Размер) или сбит с ног",
    desc: "Пуля с телдритовым сердечником, придающим дополнительный момент при остановке, сотрясая цель ударом. Цель при попадании должна пройти тест S+20+(15×Размер), или её собьёт с ног." }),
  A("Пилум", { folder: [F_BUL], cat: "bullets", wt: WT_SOLID, r: 2, dmg: 2, pen: 4, rngx: 1.5,
    desc: "Фигурная стреловидная пуля из адамантия. Увеличивает дальность на 50%, даёт +2 урона и +4 Пробитие." }),
  A("Рёв", { folder: [F_BUL], cat: "bullets", wt: WT_SOLID, r: 2, dmg: 3, dt: "blast", rngx: 0.5, wp: ["tearing"],
    props: "Tearing",
    desc: "Пуля с уменьшенной дейтериевой боеголовкой для стандартного болта. Меняет вид урона на X, даёт +3 урона и свойство Tearing, но уменьшает дальность вдвое." }),
  A("Глитчшип", { folder: [F_BUL], cat: "bullets", wt: WT_SOLID, r: 3,
    cond: [{ label: "Цель с Имплантами Механикум: I+0 или −1 Процесс/нечёт. Провал (Крит.провал — обрыв 1d5 р.)", note: "Тест I+0: срыв 1 Процесса (вкл. Славословия) за нечётный Провал; Крит. провал — обрыв Ноосферы/вокса на 1d5 р." },
           { label: "Цель без Имплантов Механикум: авто-обрыв Ноосферы и вокса на 1d5 р.", note: "Автоматически отрезает от Ноосферы и вокс-связи на 1d5 Раундов" }],
    onHitEffect: { kind: "scrapcode", targetFilter: "mechanicusImplants", testChar: "int", testMod: 0, disruptProcessesOddDoP: true, cutoffNoosphereVoxDuration: "1d5" },
    props: "Против целей с Имплантами Механикум: тест I+0 или потеря Процессов",
    desc: "Пуля с миниатюрным излучателем скрапкода. Цель с Имплантами Механикум при попадании должна пройти тест I+0, или прекратить по 1 Процессу на свой выбор (включая скомпилированные Славословия) за каждый нечётный Провал, а при Критическом Провале на 1d5 Раундов отрезается от Ноосферы и вокс-связи. Цели без Имплантов Механикум автоматически на 1d5 Раундов отрезаются от Ноосферы и вокс-связи." }),
  A("Свисток", { folder: [F_BUL], cat: "bullets", wt: WT_SOLID, r: 3,
    cond: [{ label: "Цель обладает душой (+10, +3 Dmg, Razor Sharp)", atk: 10, dmg: 3, wp: ["razorSharp"] },
           { label: "Псайкер / демон / Эльдар (+20, +6 Dmg, Razor Sharp — вместо предыдущего)", atk: 20, dmg: 6, wp: ["razorSharp"] },
           { label: "Цель — Эльдар: −30 на её Избегание", note: "Штраф применяет защищающийся" }],
    props: "+10 попадание и Razor Sharp против обладающих душой (до +20/+6 против псайкеров, демонов, Эльдар)",
    desc: "Фигурная пуля из эльдарской психокости с осколком разбитого камня душ, притягивающаяся к душам врагов с пронзительным свистом. Даёт +10 на попадание, +3 урона и Razor Sharp против целей с душами; до +20 на попадание и +6 урона против псайкеров, демонов и Эльдар, а против Эльдар также штраф −30 на Избегание от этих пуль." }),
  A("Фарос", { folder: [F_BUL], cat: "bullets", wt: WT_SOLID, r: 4,
    cond: [{ label: "Цель — псайкер или демон (+30, +1d10, Sanctified)", atk: 30, dmgDice: 1, wp: ["sanctified"] }],
    props: "+1 кубик урона, +30 атака и Sanctified против псайкеров и демонов; ярко светит для пси-чутья",
    desc: "Пуля из праха псайкеров, пожертвованных Астрономикону. Даёт +1 кубик урона, +30 на атаку и свойство Sanctified против псайкеров и демонов, но ярко светится для пси-чутья и Варп-зрения, засекаясь ими автоматически." }),
  A("Осирис", { folder: [F_BUL], cat: "bullets", wt: WT_SOLID, r: 4, dt: "blast", dmgDice: 1,
    cond: [{ label: "Цель отмечена на ретинальном дисплее (полудействие)", atk: 20,
             note: "Игнорирует укрытие цели, штрафы за скорость, высоту, ближний бой и заложников" }],
    props: "+1 кубик урона; при ретинальной отметке +20 и игнор укрытий, разворот при уклонении",
    desc: "Археотеховые пули с грав-репульсорами и микрокогитаторами, огибающие препятствия и преследующие цели, детонирующие при попадании. Даёт +1 кубик урона и меняет тип урона на X. Если стрелок носит силовую броню с авточувствами и вокс-связью или ретинальный дисплей с когитатором, он может за полудействие отметить цель, получив +20 на стрельбу, игнорируя укрытия, штрафы за скорость/высоту/ближний бой/заложников; если цель уклонится — пуля развернётся и нанесёт ещё одно попадание с обратной стороны." }),

  // ══════════════ ДРОБОВИК (специальные) ══════════════
  A("Пламенник", { folder: [F_SHOT], cat: "shotgun_shells", wt: WT_SOLID, r: -1, dt: "energy", dtSub: "Fl", rngx: 0.5, wp: ["spray"], rm: ["scatter"],
    props: "Spray; убирает Scatter",
    desc: "Зажигательный магниевый выстрел, превращающий дробовик в кустарный огнемёт. Меняет вид урона на E(Fl), уменьшает дальность вдвое, даёт свойство Spray, убирает свойство Scatter." }),
  A("Мастерключ", { folder: [F_SHOT], cat: "shotgun_shells", wt: WT_SOLID, r: -1, rngx: 0.5, wp: [{ key: "concussive", rating: 0 }, "primitive"],
    cond: [{ label: "Неподвижная цель в упор (+1d10)", dmgDice: 1 }],
    props: "Concussive (0), Primitive; +1d10 по неподвижным целям в упор",
    desc: "Тальковый заряд для вышибания замков. Уменьшает дальность вдвое, даёт +1d10 урона по неподвижным целям в упор, свойства Concussive (0) и Primitive." }),
  A("Капсула", { folder: [F_SHOT], cat: "shotgun_shells", wt: WT_SOLID, r: -1, dmg: -2, dt: "impact", dtSub: "Cr", wp: [{ key: "concussive", rating: -1 }, "primitive"], rm: ["scatter"], dieSizeOverride: 5,
    props: "Кубик урона → 1d5; Concussive (−1), Primitive; убирает Scatter",
    desc: "Плотная резиновая капсула для нелетального применения. Меняет кубик урона на 1d5, вид урона на I(Cr), даёт −2 урона и свойства Concussive (−1) и Primitive, убирает свойство Scatter." }),
  A("Пуля (Slug)", { folder: [F_SHOT], cat: "shotgun_shells", wt: WT_SOLID, r: -1, dmg: 2, rm: ["scatter"],
    props: "Убирает Scatter",
    desc: "Стандартная крупнокалиберная пуля для дробовика. Даёт +2 урона, убирает свойство Scatter." }),
  A("Сетка", { folder: [F_SHOT], cat: "shotgun_shells", wt: WT_SOLID, r: 0, rngx: 0.5, wp: [{ key: "snare", rating: 1 }], noDamage: true,
    props: "Без урона; Snare (1)",
    desc: "Выстрел сжатой сеткой из стальной проволоки. Уменьшает дальность вдвое, не наносит урона, даёт свойство Snare (1)." }),
  A("Флешеты", { folder: [F_SHOT], cat: "shotgun_shells", wt: WT_SOLID, r: 0, dt: "rending", pen: 2, reliabilityMod: -1,
    props: "−1 Надёжность оружия",
    desc: "Выстрел с пучком оперённых стальных игл вместо картечи. Меняет вид урона на R, даёт +2 Пробитие, уменьшает Надёжность оружия на 1." }),
  A("Инферно (дробовик)", { folder: [F_SHOT], cat: "shotgun_shells", wt: WT_SOLID, r: 1, dt: "energy", dtSub: "Fl", wp: ["flame"], rm: ["scatter"],
    props: "Flame; убирает Scatter",
    desc: "Зажигательная пуля для дробовика, заполненная прометием. Меняет вид урона на E(Fl), даёт свойство Flame, убирает свойство Scatter." }),
  A("Воскблок", { folder: [F_SHOT], cat: "shotgun_shells", wt: WT_SOLID, r: 1,
    cond: [{ label: "Короткая дистанция: +1d10 Scatter (как в Упор)", dmgDice: 1 }],
    props: "Доп. кубик Scatter на Короткой дистанции (как в Упор)",
    desc: "Блок дроби, скреплённый восковой капсулой, позволяет наносить дополнительный кубик урона от свойства Scatter на Короткой дистанции так же, как в Упор." }),
  A("Ампутатор", { folder: [F_SHOT], cat: "shotgun_shells", wt: WT_SOLID, r: 2, dmg: 3, pen: 2, dt: "blast", wp: ["tearing"], rm: ["scatter"],
    props: "Tearing; убирает Scatter",
    desc: "Тяжёлая разрывная пуля для дробовика, используемая Арбитрами для дальнего боя. Меняет вид урона на X, даёт +3 урона, +2 Пробитие и свойство Tearing, убирает свойство Scatter." }),
  A("Бич", { folder: [F_SHOT], cat: "shotgun_shells", wt: WT_SOLID, r: 2, dmg: -2, dt: "chemical", wp: [{ key: "corrosive", rating: 2 }], rm: ["scatter"],
    props: "Corrosive (2); убирает Scatter",
    desc: "Пустотелая пуля, заполненная мощной кислотой. Меняет вид урона на C, даёт −2 урона и свойство Corrosive (2), убирает свойство Scatter." }),
  A("Праведник", { folder: [F_SHOT], cat: "shotgun_shells", wt: WT_SOLID, r: 3, wp: ["sanctified"],
    cond: [{ label: "Цель имеет Порчу (+½ Cor.b окр.▲ к урону)", note: "+ceil(Cor.b / 2) к урону" }],
    onHitEffect: { kind: "bonus_vs_corruption", formula: "ceil(corB/2)" },
    props: "Sanctified; +½ Cor.b цели (окр. вверх) к урону",
    desc: "Выстрел, начинённый священными солями из слёз пилигримов на священных мирах Экклезиархии. Даёт +½ Cor.b цели (округление вверх) к урону и свойство Sanctified." }),

  // ══════════════ АВТОПУШКА (специальные) ══════════════
  A("Трассер (автопушка)", { folder: [F_AUTO], cat: "auto_shells", wt: WT_SOLID, r: 0,
    cond: [{ label: "Повторный выстрел по той же цели", atk: 5 }],
    props: "+5 на следующий выстрел по той же цели",
    desc: "Снаряд оставляет ярко светящийся след. Даёт +5 на следующий выстрел по той же цели, но выдаёт стрелка. Более редкие снаряды могут браться в модификации трассеров без увеличения редкости." }),
  A("Фраг", { folder: [F_AUTO], cat: "auto_shells", wt: WT_SOLID, r: 1, dmg: -6, dmgDice: -1, pen: -4, dt: "blast", dtSub: "Fr", wp: [{ key: "blast", rating: 3 }], rm: ["accurate"],
    props: "Blast (3); −1 кубик урона; убирает Accurate",
    desc: "Противопехотный осколочный снаряд, взрывающийся перед целью. Меняет вид урона на X(Fr), убирает 1 кубик урона, даёт −6 урона, −4 Пробитие и свойство Blast (3), убирает свойство Accurate." }),
  A("Диаволо", { folder: [F_AUTO], cat: "auto_shells", wt: WT_SOLID, r: 2, dmgDice: -1, pen: -4, dt: "impact", wp: ["flame"],
    props: "Flame; −1 кубик урона; поджог машины при непоглощённом уроне в корпус/башню (1d10:10+)",
    desc: "Снаряд с зажигательной смесью вместо взрывчатки. Меняет вид урона на I, убирает 1 кубик урона, даёт −4 Пробитие и свойство Flame; при непоглощённом уроне в корпус или башню машины бросьте 1d10: 10+ начинает Пожар (8+ при попадании в корму)." }),
  A("Венатор", { folder: [F_AUTO], cat: "auto_shells", wt: WT_SOLID, r: 2, pen: 4, rngx: 1.25,
    desc: "Редкий бронебойный снаряд с адамантиевым наконечником и сердечником. Увеличивает дальность на 25%, даёт +4 Пробитие." }),

  // ══════════════ БАТАРЕИ (специальные) ══════════════
  A("Химпак", { folder: [F_BAT], cat: "batteries", wt: WT_LAS, r: -2,
    cond: [{ label: "Метание полуразряженного Химпака (≥50%: граната 2d10+3 E, Pen 2, Blast 3, Toxic 0)", wp: [{ key: "blast", rating: 3 }, { key: "toxic", rating: 0 }], note: "Не перезаряжается; при Клине на ≥50% разряда взрывается тем же профилем и ломает оружие до починки сменой работы" }],
    onHitEffect: { kind: "chempak", rechargeable: false, explodesOnJamAtHalfDepleted: true, grenadeProfile: { damage: "2d10+3", damageType: "energy", penetration: 2, blast: 3, toxic: 0 } },
    props: "Не перезаряжается; при ≥50% разряде — граната 2d10+3 E, Pen 2, Blast 3, Toxic (0)",
    desc: "Химическая одноразовая батарея, нестабильная по мере разрядки. Не может быть перезаряжена. Если разряжена хотя бы на 50%, её можно метнуть как гранату (2d10+3 E, Pen 2, Blast 3, Toxic (0)); но при Клине оружия такая полуразряженная батарея взрывается с тем же профилем и делает оружие бесполезным, пока его не починят сменой работы (без теста)." }),
  A("Хотшот Вливатель", { folder: [F_BAT], cat: "batteries", wt: WT_LAS, r: 0, dmgDice: 1, pen: 7, wp: ["tearing"], reliabilityMod: -2, clipSet: 1,
    props: "+1d10 урона, Tearing; −2 Надёжность; 1 выстрел; несовместим с хотшот-оружием",
    desc: "Перегруженная батарея, вгоняющая весь заряд одновременно, придавая лазгану мощь хотшота. Даёт +1d10 урона, +7 Пробитие, свойство Tearing, уменьшает Надёжность на 2. Разряжается после 1 выстрела в любом режиме. Несовместима с хотшот-оружием." }),
  A("Укреплённая батарея", { folder: [F_BAT], cat: "batteries", wt: WT_LAS, r: 1, reliabilityMod: 1,
    props: "+1 Надёжность оружия",
    desc: "Высококачественная батарея, способная выдерживать перегрузки. Увеличивает Надёжность оружия на 1. При перезарядке от огня становится обычной батареей." }),

  // ══════════════ БОЛТЫ (специальные) ══════════════
  A("Трассер (болт)", { folder: [F_BOLT], cat: "bolts", wt: WT_BOLT, r: 1,
    cond: [{ label: "Повторный выстрел по той же цели", atk: 5 }],
    props: "+5 на следующий выстрел по той же цели",
    desc: "Болт оставляет ярко светящийся след. Даёт +5 на следующий выстрел по той же цели, но выдаёт стрелка." }),
  A("Газовый", { folder: [F_BOLT], cat: "bolts", wt: WT_BOLT, r: 1, dmg: -3, dt: "rending", rngx: 0.5, silenced: true,
    props: "Тихий; не взрывается; с глушителем — бесшумно",
    desc: "Примитивная дешёвая версия болта Сталкер на тяге сжатого газа. Меняет вид урона на R, даёт −3 урона и −50% дальности, уменьшает звук и не взрывается при попадании; с глушителем делает выстрел бесшумным." }),
  A("Драконий огонь", { folder: [F_BOLT], cat: "bolts", wt: WT_BOLT, r: 2, dt: "energy", dtSub: "Fl", wp: ["flame"], ignoreCover: true,
    props: "Flame; игнорирует укрытия",
    desc: "Зажигательный болт, начинённый сжатым горючим газом. Меняет вид урона на E(Fl), даёт свойство Flame, игнорирует укрытия." }),
  A("Вратобой", { folder: [F_BOLT], cat: "bolts", wt: WT_BOLT, r: 2, dt: "impact", dtSub: "Cr",
    cond: [{ label: "Цель/укрытие из земли, камня, рокрита (×2 урон, ½ AP укрытия)", note: "Удваивает урон до поглощения и делит пополам расчётный AP укрытий из земли/камня/рокрита" }],
    onHitEffect: { kind: "knockdown", testChar: "s", testMod: 10, sizeMult: 15, grantsCondition: "prone" },
    props: "I(Cr); ×2 урон по земле/камню/рокриту; тест S+10+(15×Размер) или сбит с ног",
    desc: "Пустотелый болт с жидким телдритом, увеличивающим массу при остановке. Меняет вид урона на I(Cr), удваивает урон против целей из земли, камня и рокрита (до поглощения) и уменьшает вдвое расчётный AP укрытий из этих материалов; цель должна пройти тест S+10+(15×Размер), или её собьёт с ног." }),
  A("Адский огонь", { folder: [F_BOLT], cat: "bolts", wt: WT_BOLT, r: 2, dt: "chemical", wp: [{ key: "extreme", rating: 9 }, { key: "toxic", rating: 3 }], ignoreNaturalArmour: true,
    props: "Extreme (9), Toxic (3); против биологических игнорирует Natural Armour",
    desc: "Болт с мутагенными токсинами. Меняет вид урона на C, против биологических существ игнорирует Трейт Natural Armour, даёт свойства Extreme (9) и Toxic (3)." }),
  A("Корвидари", { folder: [F_BOLT], cat: "bolts", wt: WT_BOLT, r: 2,
    cond: [{ label: "Лазерный прицел (×2 бонус, работает на очереди)", atk: 10 }],
    props: "Удваивает бонусы лазерного прицела; работает и для очередей",
    desc: "Болт с системой лазерного наведения. Удваивает бонусы от лазерного прицела и позволяет получать эти бонусы для очередей, а не только одиночных выстрелов." }),
  A("Кракен", { folder: [F_BOLT], cat: "bolts", wt: WT_BOLT, r: 2, pen: 4, rngx: 1.5,
    desc: "Бронебойный болт с адамантиевым наконечником и сердечником. Увеличивает дальность на 50%, даёт +4 Пробитие." }),
  A("Метал Шторм", { folder: [F_BOLT], cat: "bolts", wt: WT_BOLT, r: 2, dmg: -2, pen: -2, dt: "blast", dtSub: "Fr", wp: [{ key: "blast", rating: 2 }],
    props: "Blast (2)",
    desc: "Осколочный болт, взрывающийся на подлёте к цели. Меняет вид урона на X(Fr), даёт −2 урона, −2 Пробитие и свойство Blast (2)." }),
  A("Осколкопеснь", { folder: [F_BOLT], cat: "bolts", wt: WT_BOLT, r: 2, dmg: -4,
    props: "Разбивает небронированное стекло (визоры, прицелы) в радиусе 5 м",
    desc: "При детонации выдаёт мощную звуковую волну, разбивающую неукреплённое стекло. Даёт −4 урона; всё небронированное стекло (включая визоры без AP, оптические/коллиматорные прицелы и магнокуляры) в радиусе 5 м от места попадания рассыпается в осколки." }),
  A("Сталкер", { folder: [F_BOLT], cat: "bolts", wt: WT_BOLT, r: 2, dmg: -2, dt: "rending", silenced: true,
    props: "Тихий; не взрывается; с глушителем — бесшумно",
    desc: "Дозвуковой снайперский болт. Меняет вид урона на R, даёт −2 урона, уменьшает звук и не взрывается при попадании; с глушителем делает выстрел бесшумным." }),
  A("Месть", { folder: [F_BOLT], cat: "bolts", wt: WT_BOLT, r: 2, pen: 8, dt: "energy", wp: [{ key: "felling", rating: 2 }, "overheats"],
    props: "Felling (2), Overheats",
    desc: "Нестабильный болт с мельта-ядром как у миниатюрной мельта-бомбы. Меняет вид урона на E, даёт +8 Пробитие и свойства Felling (2) и Overheats." }),
  A("Асфикс", { folder: [F_BOLT], cat: "bolts", wt: WT_BOLT, r: 3, wp: [{ key: "toxic", rating: 2 }], ignoreDaemonic: true,
    onHitEffect: { kind: "warp_mental_debuff", ignoresDaemonic: true, ignoresStuffOfNightmares: true, mentalAndWarpPenalty: -30, duration: "until_next_shooter_turn" },
    props: "Toxic (2) (игнор Daemonic/Stuff of Nightmares); −30 на ментальные/Варп-тесты до конца хода",
    desc: "Болт с оболочкой из психоактивного яда, разработанный на Просперо против Психнойенов. Даёт Toxic (2), игнорирующий Трейты Daemonic и Stuff of Nightmares; цель, получившая урон от этого яда, также получает штраф −30 (не складывающийся) на все ментальные действия и встречные тесты против психосил, выжигания души, одержимости и прочих воздействий Варпа до конца следующего Хода стрелка." }),
  A("Гибельный удар", { folder: [F_BOLT], cat: "bolts", wt: WT_BOLT, r: 3, wp: [{ key: "felling", rating: 4 }, "razorSharp"], reliabilityMod: -1,
    props: "Felling (4), Razor Sharp; −1 Надёжность",
    desc: "Болт с двумя взрывными ядрами (контактное и внутреннее), разработанный против космодесантников. Даёт свойства Felling (4) и Razor Sharp, уменьшает Надёжность оружия на 1." }),
  A("Желчный", { folder: [F_BOLT], cat: "bolts", wt: WT_BOLT, r: 3, dt: "chemical", wp: [{ key: "corrosive", rating: 3 }], rm: ["tearing"],
    props: "Corrosive (3); убирает Tearing",
    desc: "Самодельный болт Гвардии Смерти с кислотой из мутировавшей железы Бетчера Чумного Десантника. Меняет вид урона на C, даёт свойство Corrosive (3), убирает свойство Tearing." }),
  A("Кровавый осколок", { folder: [F_BOLT], cat: "bolts", wt: WT_BOLT, r: 3, pen: 2, wp: [{ key: "crippling", rating: 3 }],
    props: "Crippling (3)",
    desc: "Бронебойный болт элиты Кровавых Ангелов, выстреливающий в рану зазубренную мономолекулярную ленту. Даёт +2 Пробитие и свойство Crippling (3)." }),
  A("Адское копьё", { folder: [F_BOLT], cat: "bolts", wt: WT_BOLT, r: 3, dt: "rending", wp: ["piercing"], rm: ["tearing"], ignoreDaemonic: true,
    onHitEffect: { kind: "daemon_instability_reroll", ignoresDaemonic: true, requiresProp: "piercing" },
    props: "Piercing; игнор поглощения Daemonic; убирает Tearing; демон перебрасывает успешную нестабильность",
    desc: "Болт с игловидным сердечником из освящённого серебра. Меняет вид урона на R, игнорирует поглощение от Трейта Daemonic, теряет Tearing, даёт Piercing; демон, страдающий от Piercing, должен перебрасывать успешные тесты на нестабильность." }),
  A("Гиперрост", { folder: [F_BOLT], cat: "bolts", wt: WT_BOLT, r: 3, wp: [{ key: "toxic", rating: 4 }],
    props: "Toxic (4); аблативные раны и помехи действиям части тела",
    desc: "Болт Фабия Байла с мутагенным токсином, вызывающим взрывной рост плоти. Даёт Toxic (4); после урона от яда цель получает столько же аблативных Ран в ту же часть тела; пока они есть, цель перебрасывает успешные физические тесты этой частью; опухоли на торсе мешают двуручному оружию, на голове — ослепляют." }),
  A("Морфей", { folder: [F_BOLT], cat: "bolts", wt: WT_BOLT, r: 3, dt: "rending", noDamage: true,
    props: "Профиль 1d10 R, Pen 2; урон от попадания не наносится — инъекция при пробитии",
    desc: "Болты-инъекторы. Меняют профиль на 1d10 R, Pen 2 и не наносят урон от попадания — бросок на урон определяет пробитие брони, после чего вводится заряженная смесь." }),
  A("Буря", { folder: [F_BOLT], cat: "bolts", wt: WT_BOLT, r: 3, dt: "energy", dtSub: "El", wp: ["shocking"],
    cond: [{ label: "Против цели с Machine (+3 урона)", dmg: 3 }],
    props: "Shocking; +3 урона по целям с Machine",
    desc: "Редкий болт с ядром-сверхконденсатором, разряжающимся при взрыве. Меняет вид урона на E(El), даёт +3 урона по целям с Трейтом Machine и свойство Shocking." }),
  A("Инферно Тзинча", { folder: [F_BOLT], cat: "bolts", wt: WT_BOLT, r: 3, dmg: -4, dt: "energy", wp: ["warpWeapon"], rm: ["tearing"],
    props: "Warp Weapon; убирает Tearing",
    desc: "Зачарованный болт Тысячи Сынов, поражающий душу цели. Меняет вид урона на E, даёт −4 урона и свойство Warp Weapon, убирает Tearing." }),
  A("Скорпиус", { folder: [F_BOLT], cat: "bolts", wt: WT_BOLT, r: 3, rngx: 2.0,
    cond: [{ label: "Трассер: повторный выстрел (+5)", atk: 5 },
           { label: "В сочленение/визор/незащищённое тело (+1d10)", dmgDice: 1 }],
    props: "Трассер; +1d10 по сочленениям/визору/незащищённому телу; авто-Клин при любой очереди",
    desc: "Сверхскоростной снайперский болт с ракетным двигателем. Считается трассером, увеличивает дальность вдвое, даёт +1d10 урона при попадании в сочленение брони, визор или незащищённое тело; автоматически заклинивает оружие при стрельбе любой очередью." }),
  A("Улисс", { folder: [F_BOLT], cat: "bolts", wt: WT_BOLT, r: 3, noDamage: true,
    props: "Вокс-маячок; без урона",
    desc: "Болт с тормозными двигателями, почти останавливающийся перед контактом и мягко налепляющий на броню цели вокс-маячок. Не наносит урона и не ощущается через жёсткую броню; позволяет отслеживать цель на расстоянии." }),
  A("Гроза Ведьм", { folder: [F_BOLT], cat: "bolts", wt: WT_BOLT, r: 3,
    cond: [{ label: "Цель — псайкер / демон (≥1 урона: сброс 1 психосилы, −1 тPR на 1d10 х., тест Warp Instability)", note: "При ≥1 непоглощённого урона цель развеивает 1 психосилу, теряет −1 тPR на 1d10 Ходов и проходит тест Warp Instability" }],
    onHitEffect: { kind: "witchbane", trigger: "netDamage>=1", dispelPowers: 1, currentPrMod: -1, durationFormula: "1d10", triggerWarpInstability: true },
    props: "При ≥1 урона: развеять психосилу, −1 тPR на 1d10 ходов, тест на нестабильность",
    desc: "Ядро с нейроингибиторами и варп-поглощающими материалами. Если цель получила хотя бы 1 урона, она должна развеять одну психосилу (по выбору), понижает свой тPR на 1 на 1d10 Ходов и немедленно проходит тест на нестабильность при Трейте Warp Instability." }),
  A("Деревенант", { folder: [F_BOLT], cat: "bolts", wt: WT_BOLT, r: 4,
    cond: [{ label: "Цель не поклоняется Императору (запрет лечения 2 р.; некроны телепортируются в гробницу)", note: "Блокирует любое восстановление Ран на 2 Раунда (даже за ОС/ОБ); некроны при гибели уходят в гробницу" }],
    onHitEffect: { kind: "anti_heal", targetFilter: "non_imperial_faithful", blocksHealingRounds: 2, blocksFateInfamyHeal: true, necronForcedPhaseOut: true },
    props: "Цель-неимператорец не лечит Раны 2 раунда; некроны телепортируются в гробницу",
    desc: "В оболочку встроены осколки костей Сестёр Битвы-мучениц. Если болт наносит урон цели, не поклоняющейся Императору как единственному богу, та не может восстанавливать Раны (даже тратой Очков Бесчестия/Судьбы) 2 Раунда. Некроны, «убитые» под этим эффектом, немедленно телепортируются в гробницу из-за сбоя протоколов реанимации." }),
  A("Псиболт", { folder: [F_BOLT], cat: "bolts", wt: WT_BOLT, r: 4, wp: ["sanctified"], reliabilityMod: -1,
    cond: [{ label: "Цель имеет Порчу (+½ Cor.b окр.▲ к урону)", note: "+ceil(Cor.b / 2) к урону" }],
    onHitEffect: { kind: "bonus_vs_corruption", formula: "ceil(corB/2)" },
    props: "Sanctified; +½ Cor.b цели (окр. вверх) урона; −1 Надёжность",
    desc: "Чрезвычайно редкий болт, заряженный психическими отходами Золотого Трона (Инквизиция, Серые Рыцари). Даёт +½ Cor.b цели (округление вверх) к урону и свойство Sanctified, уменьшает Надёжность на 1." }),
  A("Землетрясение", { folder: [F_BOLT], cat: "bolts", wt: WT_BOLT, r: 4, wp: [{ key: "concussive", rating: 2 }],
    props: "Concussive (2); все на земле в радиусе 3 м — тест A−20 или сбиты с ног",
    desc: "При детонации создаёт локализированное сотрясение земли. Даёт Concussive (2); все стоящие на земле цели в радиусе 3 м от цели (включая саму цель) должны пройти тест A−20, или их сбивает с ног." }),
  A("Искатель", { folder: [F_BOLT], cat: "bolts", wt: WT_BOLT, r: 4,
    cond: [{ label: "Цель отмечена на ретинальном дисплее (+20, игнор укрытий)", atk: 20 }],
    props: "При ретинальной отметке: +20, игнор укрытий, разворот при уклонении",
    desc: "Высокотехнологичные болты с манёвренными двигателями и микрокогитаторами. Если стрелок носит силовую броню с авточувствами и вокс-связью, он может за полудействие отметить цель на ретинальном дисплее, получив +20 на стрельбу, игнорируя укрытия и штрафы; если цель уклонится — болт развернётся и нанесёт ещё одно попадание с обратной стороны." }),

  // ══════════════ ПЛАЗМЕННОЕ ТОПЛИВО (специальные) ══════════════
  A("Фторированное", { folder: [F_PLASMA], cat: "plasma_fuel", wt: WT_PLASMA, r: 1,
    cond: [{ label: "Перегрев / Перезарядка: облако на операторе (Blast 2, Smoke 2, Toxic 3)", wp: [{ key: "blast", rating: 2 }, { key: "smoke", rating: 2 }, { key: "toxic", rating: 3 }], note: "Вектор Газ (Контакт), центрируется на операторе" }],
    onHitEffect: { kind: "operator_hazard", triggers: ["overheat", "reload"], vector: "gas_contact", blast: 2, smoke: 2, toxic: 3 },
    props: "При Перегреве/Перезарядке: облако Газ(Контакт) Blast (2), Smoke (2), Toxic (3) на операторе",
    desc: "Дешёвое, но токсичное плазменное топливо. При Перегреве и при Перезарядке центрирует на операторе облако ядовитого газа (вектор: Газ (Контакт)): Blast (2), Smoke (2), Toxic (3)." }),
  A("Стабилизированное", { folder: [F_PLASMA], cat: "plasma_fuel", wt: WT_PLASMA, r: 3, reliabilityMod: 1,
    props: "+1 Надёжность оружия",
    desc: "Очищенный фотонизированный водород высшего качества. Увеличивает Надёжность оружия на 1." }),
  A("Нестабильное", { folder: [F_PLASMA], cat: "plasma_fuel", wt: WT_PLASMA, r: 3, reliabilityMod: -1,
    cond: [{ label: "Режим Maximal (+2 Dmg, Blast +1)", dmg: 2, wp: [{ key: "blast", rating: 1 }] }],
    props: "В режиме Maximal: +2 урона и Blast (1) (или +1 к Blast); −1 Надёжность во всех режимах",
    desc: "Дейтериево-тритиевая смесь, запускающая термоядерную реакцию при перегрузке плазмы. В режиме Maximal даёт +2 урона и свойство Blast (1) (или +1 к Blast); во всех режимах уменьшает Надёжность на 1." }),

  // ══════════════ МЕЛЬТА-ТОПЛИВО (специальные) ══════════════
  A("Ионизированное", { folder: [F_MELTA], cat: "melta_fuel", wt: WT_MELTA, r: 2,
    cond: [{ label: "В Упор (+1d10, Blinding 1)", dmgDice: 1, wp: [{ key: "blinding", rating: 1 }] },
           { label: "Дальняя и дальше (−1d10)", dmgDice: -1 }],
    props: "В упор: +1 кубик урона, Blinding (1); на Боевой — макс. кубик→мин.; на Дальней+ −1 кубик",
    desc: "Топливо, облучённое экзотическими частицами, выдающее мощный поток энергии, быстро теряющий силу с дистанцией. Даёт +1 кубик урона и Blinding (1) в Упор, но на Боевой дистанции наибольший кубик урона заменяется наименьшим, а на Дальней и дальше — −1 кубик урона." }),
  A("Облучённое", { folder: [F_MELTA], cat: "melta_fuel", wt: WT_MELTA, r: 2, wp: [{ key: "proven", rating: 3 }, { key: "extreme", rating: 9, rating2: -1 }],
    props: "Proven (3), Extreme (9/−1); стрелок получает 1d10 урона в Т (радиация)",
    desc: "Обогащённое дейтерием мельта-топливо, дающее более мощную реакцию, но больше радиации. Даёт свойства Proven (3) и Extreme (9/−1), но при выстреле стрелок получает 1d10 урона в Т от радиации." }),
  A("Сверхтекучее", { folder: [F_MELTA], cat: "melta_fuel", wt: WT_MELTA, r: 3, dmgDice: 1, wp: ["tearing"],
    props: "+1 кубик урона, Tearing; тратит 2 топлива; брызги 2d10 E(Fl), Pen 2, Flame, Blast (2), Linger (1d5)",
    desc: "Редкое сверхтекучее топливо вливает больше топлива в камеру реакции. Даёт +1 кубик урона и Tearing, но тратит 2 топлива на выстрел; непрореагировавшие излишки выливаются из ствола шаблоном 2d10 E(Fl), Pen 2, Flame, Blast (2), Linger (1d5), центрированным на краю Базы стрелка в направлении выстрела." }),

  // ══════════════ ОГНЕМЁТНОЕ ТОПЛИВО (специальные) ══════════════
  A("Пена", { folder: [F_FLAME], cat: "flame_fuel", wt: WT_FLAME, r: 0, rm: ["flame"], noDamage: true,
    props: "Без урона; убирает Flame; тушит горящих, ослепляет и оглушает",
    desc: "Быстро расширяющаяся химическая пена. Не наносит урон и убирает Flame, тушит горящие цели, оставляя их слепыми и глухими, пока они не потратят полудействие, чтобы прочистить глаза и уши." }),
  A("Прометиевая завеса", { folder: [F_FLAME], cat: "flame_fuel", wt: WT_FLAME, r: 1, wp: ["smoke"],
    props: "Smoke на весь шаблон огнемёта",
    desc: "Прометий, выпускающий густой едкий дым. Получает свойство Smoke на весь шаблон огнемёта." }),
  A("Токс спрей", { folder: [F_FLAME], cat: "flame_fuel", wt: WT_FLAME, r: 1, dt: "chemical", wp: [{ key: "toxic", rating: 0 }, { key: "corrosive", rating: 2 }], rm: ["flame"], reliabilityMod: -1,
    props: "Toxic (0), Corrosive (2); убирает Flame; −1 Надёжность (перманентно)",
    desc: "Токсичная кислота, распыляемая из огнемёта, повреждающая его механизмы. Меняет вид урона на C, получает свойства Toxic (0) и Corrosive (2), убирает Flame, перманентно уменьшает Надёжность на 1 (даже после смены топлива)." }),
  A("Освящённый прометий", { folder: [F_FLAME], cat: "flame_fuel", wt: WT_FLAME, r: 2, wp: ["sanctified"],
    props: "Sanctified",
    desc: "Прометий, освящённый имперскими жрецами — самое распространённое священное оружие Империума. Даёт свойство Sanctified." }),
  A("Фосфорный прометий", { folder: [F_FLAME], cat: "flame_fuel", wt: WT_FLAME, r: 2, wp: [{ key: "flame", rating: "2d10" }, { key: "linger", rating: "1d10" }, { key: "blinding", rating: 0 }],
    props: "Flame (2d10), Linger (1d10), Blinding (0)",
    desc: "Прометий с белым фосфором, используемый Скитариями. Меняет свойство Flame на Flame (2d10), Linger (1d5) на Linger (1d10) и даёт Blinding (0)." }),
  A("Сдерживающая пена", { folder: [F_FLAME], cat: "flame_fuel", wt: WT_FLAME, r: 3, wp: [{ key: "snare", rating: 0 }], rm: ["flame"], noDamage: true,
    props: "Без урона; Snare (0); убирает Flame",
    desc: "Быстро расширяющаяся липкая пена, твердеющая в упругую массу, в которой вязнут противники. Не наносит урон, получает свойство Snare (0) и убирает Flame." }),
  A("Зачарованный прометий", { folder: [F_FLAME], cat: "flame_fuel", wt: WT_FLAME, r: 3, pen: 4, wp: ["tearing"],
    props: "+4 Пробитие и Tearing — только на начальном попадании",
    desc: "Прометий, пропитанный силой демонов в колдовском ритуале (легион Тысячи Сынов). Даёт +4 Пробитие и Tearing, но только на начальном попадании." }),

  // ─────────── Осколочное (Друкхари): ядокристаллы ───────────
  A("Базовые Ядокристаллы", { folder: [F_SPLINTER], cat: "splinter_crystals", wt: WT_SPLINTER, r: -1, wp: [{ key: "toxic", rating: 2 }],
    props: "Toxic (2)",
    desc: "Классические ядовитые кристаллы, используемые в осколочном оружии. Дают Toxic (2). Если применяется любой другой боеприпас, то Toxic с осколочного оружия пропадает." }),
  A("Антикоагулянты", { folder: [F_SPLINTER], cat: "splinter_crystals", wt: WT_SPLINTER, r: 0, rm: ["toxic"],
    cond: [{ label: "Непоглощённый урон > T.b (Crippling 1 + Кровотечение)", wp: [{ key: "crippling", rating: 1 }] }],
    props: "Кровотечение + Crippling (1), если непоглощённый урон > T.b",
    desc: "Особые кристаллы, что приоритезируют вызывание кровотечения яду. Используются во многих культах и кабалах, посвящённых Кхейну. Если непоглощённый урон по цели выше, чем её T.b, то вызывает Кровотечение и Crippling (1). Пока цель не избавится от Crippling, она не сможет избавиться от кровотечения." }),
  A("Резонирующие", { folder: [F_SPLINTER], cat: "splinter_crystals", wt: WT_SPLINTER, r: 1, wp: [{ key: "blast", rating: 1 }, { key: "toxic", rating: 1 }],
    cond: [{ label: "Штраф Избегания (−2×Скорострельность выстрела)", targetEvadeMod: -2, note: "−2 за каждый выстрел режима огня" }],
    props: "Blast (1), Toxic (1); −2×Скорострельность на Избегание",
    desc: "Кристаллы резонируют с биологическими, магнитными и духовными свойствами цели, взрываясь при ощущении тел. Дают Blast (1) и Toxic (1). Дают штраф −2×Скорострельность на Избегание." }),
  A("Парализаторы", { folder: [F_SPLINTER], cat: "splinter_crystals", wt: WT_SPLINTER, r: 1, wp: [{ key: "toxic", rating: 2 }],
    onHitEffect: { kind: "toxic_char_damage", stats: ["ws", "ag"] },
    props: "Toxic (2); урон от Toxic — в WS и A",
    desc: "Яд в этих кристаллах более утончённый и вместо простого отравления постепенно парализует цель. Дают Toxic (2). Урон от Toxic наносится в WS и A." }),
  A("Сверхтоксичные", { folder: [F_SPLINTER], cat: "splinter_crystals", wt: WT_SPLINTER, r: 2, wp: [{ key: "toxic", rating: 4 }],
    props: "Toxic (4)",
    desc: "Ядовитые кристаллы, производимые ковенами для своих нужд и для истиннорождённых кабалитов. Дают Toxic (4)." }),
  A("Прессованные", { folder: [F_SPLINTER], cat: "splinter_crystals", wt: WT_SPLINTER, r: 2, dmg: 2, pen: 1, wp: [{ key: "toxic", rating: 1 }],
    props: "+2 Урон, +1 Пробитие, Toxic (1)",
    desc: "Особо спрессованные кристаллы, которые способны наносить больший урон, но жертвуют токсичностью. Дают +2 Dmg, +1 Pen и Toxic (1)." }),
  A("Демонобой", { folder: [F_SPLINTER], cat: "splinter_crystals", wt: WT_SPLINTER, r: 3, wp: [{ key: "toxic", rating: 2 }], ignoreDaemonic: true,
    cond: [{ label: "Против живых целей (Toxic снижается до 0)", wp: [{ key: "toxic", rating: 0 }], note: "Снижает Toxic до 0 против живых целей" }],
    onHitEffect: { kind: "anti_daemon_toxin", ignoresDaemonic: true, ignoresStuffOfNightmares: true, toxicVsLiving: 0 },
    props: "Toxic (2) игнор Daemonic/Stuff Of Nightmares; против живых Toxic 0",
    desc: "Особо редкие ядовитые кристаллы, создаваемые преимущественно только гемункулами для своих нужд — они способны поражать сам варп своим ядом, но куда более слабее органику. Дают Toxic (2), игнорирующий трейты Daemonic и Stuff Of Nightmares. Снижают Toxic до 0 против живых целей." }),
  A("Мыслеплеть", { folder: [F_SPLINTER], cat: "splinter_crystals", wt: WT_SPLINTER, r: 3, wp: [{ key: "toxic", rating: 2 }],
    cond: [{ label: "Цель — псайкер (−10−5×бPR к Избеганию)", targetEvadeMod: -10, note: "Дополнительно −5×бPR цели к Избеганию (включая психосилы)" }],
    onHitEffect: { kind: "mindscourge_toxin", psykerEvadeBase: -10, psykerEvadePerBasePR: -5 },
    props: "Toxic (2); псайкерам −10−5×бPR к Избеганию; при провале против яда — тяжёлые эффекты",
    desc: "Особо чувствительные кристаллы, создаваемые под какофонию боли и криков умирающего псайкера (особенно пленных эльдар), которые поражают душу и сознание цели. Дают Toxic (2). Псайкеры получают штраф −10−5×бPR к Избеганию, в том числе с помощью психосил. Если цель провалит тест против яда, то: Псайкер должен развеять психосилу, что требует PR выше его базового; Тираниды теряют синаптическую связь на 1 Ход (суммируется); Орки, эльдары и имперцы не могут применять Очки Судьбы на 1 Ход (суммируется); Друкхари не могут поглощать Боль на 1 Ход (суммируется)." }),

  // ─────────── Книга Трона Revised, гл. V: Анти-Варп и Серые Рыцари ───────────
  A("Purgatus / Пургатус", { folder: [F_STD], cat: "arrows", wt: ["lowtech", "exotic"], r: 3, w: 0.1, book: "throne",
    wp: ["sanctified"], rm: ["primitive"], ignoreDaemonic: true,
    cond: [{ label: "Псайкер при непоглощённом уроне: W−(5×подд., макс −25) → развеивание и Феномен", note: "Провал: развеять 1 психосилу за 2 Провала▲ + Варп-Феномен +(5×подд., макс +20)" }],
    onHitEffect: { kind: "purgatus", testChar: "wp", penaltyPerSustained: -5, maxPenalty: -25, phenomenaBonusPerSustained: 5, maxPhenomenaBonus: 20 },
    props: "Sanctified, снимает Primitive; псайкер W−(5×подд., макс. −25) → развеивание 1/2 Провалов▲ и Феномен +(5×подд., макс. +20)",
    desc: "Болт для Condemnor Crossbow и арбалетов (1 реквизиция = 5 болтов, Wt 0,1 кг/болт; +1 R не-Сороритас/Ордо Еретикус, +2 R ренегатам/Хаосу). Даёт Sanctified и снимает Primitive. При непоглощённом уроне псайкер проходит тест W − (5 × число поддерживаемых психосил, макс. W−25): при провале развеивает 1 поддерживаемую психосилу за каждые 2 Провала (▲) и вызывает Варп-Феномен +(5 × число поддерживаемых, макс. +20; на Прорыв не переносится). Предметы подавления/переброса требуют теста W−10 или получают −10." }),
  A("Nullbolt / Нульболт", { folder: [F_BOLT], cat: "bolts", wt: WT_BOLT, r: 4, dt: "rending", book: "throne",
    wp: ["sanctified"], rm: ["tearing"], reliabilityMod: -1, ignoreDaemonic: true,
    cond: [{ label: "Существо с душой (1/Раунд): W−10 → 1d3 р. −10 Мент. и −2 тPR (демон: Warp Instability)", note: "При 5+ Провалах Оглушение на 1 Раунд; при 0 тPR сброс поддержания и запрет каста; Парии иммунны" }],
    onHitEffect: { kind: "nullbolt", limitPerRound: 1, testChar: "wp", testMod: -10, mentalMod: -10, currentPrMod: -2, durationFormula: "1d3", stunAtDoP: 5, triggerWarpInstability: true, pariahImmune: true },
    props: "Sanctified, урон → R, снимает Tearing, −1 Надёжность; 1/Раунд W−10 → 1d3 р. −10 Мент. и −2 тPR",
    desc: "Эксклюзивно для Серых Рыцарей и Ордо Маллеус (Книга Трона Revised, стр. 179). Даёт Sanctified, меняет тип урона на R, снимает Tearing и снижает Надёжность на 1. Не чаще 1/Раунд на цель существо с душой при непоглощённом уроне проходит W−10: провал → на 1d3 Раунда −10 Ментальные и −2 тPR (при 0 тPR сброс поддержания и запрет каста), на 5+ Провалах Оглушение на 1 Раунд. Демон проходит обычный тест Warp Instability (1/Раунд). Парии иммунны." })
];

const _BRANCHES_AMMO = new Set(["Темносветовое топливо","Базовые Ядокристаллы","Антикоагулянты","Резонирующие","Парализаторы","Сверхтоксичные","Прессованные","Демонобой","Мыслеплеть","Психодерево","Драконий Хитин","Кристаллизованный Драконий Хитин","Друкхарийский Токс","Слеза Иши","Рукопожатие Арлекина","Токсичная Моносеть","Антисветовая Плазма","Спазм","Свежеватель","Оглушающие Осколки","Агонизатор","Гемоспазм","Костноцвет","Галлюциноген","Машинобой","Едкий Яд","Гниль Плоти","Осколок Темного Света","Вытягивающие","Багрянец","Оссуарий","Поцелуй Лхамеи"]);

// Структурированное обогащение спецбоеприпасов из AEL_AMMO_EXT и MECHANICUM_AMMO
// (без мутации импортируемых справочников — 100% покрытие бывших text-only записей).
const SPECIAL_AMMO_ENRICHMENTS = Object.freeze({
  "Крыло Жнеца": {
    cond: [
      { label: "Попадание: цель проходит тест Fear (1) (земной страх)", note: "При 1–2 попаданиях — Fear (1)" },
      { label: "3+ попаданий: Fear (2) (земной страх)", note: "Повышает Fear до 2" }
    ],
    onHitEffect: { kind: "fear", rating: 1, multiHitThreshold: 3, multiHitRating: 2, mundane: true }
  },
  "Маркер Цели": {
    cond: [{ label: "Цель помечена флуоресцентной краской (светится во тьме)", note: "Выдаёт позицию цели во тьме для союзников" }],
    onHitEffect: { kind: "marker", revealsInDarkness: true }
  },
  "Дротик": {
    cond: [{ label: "Ударный импульс: цель S+20+(15×Размер) или Сбита с ног", note: "При попадании цель проходит тест S+20+(15×Размер), иначе падает (Сбит с ног)" }],
    onHitEffect: { kind: "knockdown", testChar: "s", testMod: 20, sizeMult: 15, grantsCondition: "prone" }
  },
  "Тупой Диск": {
    cond: [{ label: "Тупой удар: цель S+20+(15×Размер) или Сбита с ног", note: "При попадании цель проходит тест S+20+(15×Размер), иначе падает (Сбит с ног)" }],
    onHitEffect: { kind: "knockdown", testChar: "s", testMod: 20, sizeMult: 15, grantsCondition: "prone" }
  },
  "Факел Ваула": {
    cond: [{ label: "Холодовое хрупкое разрушение: T+10 или 1d5 непогл. R; −1 AP зоны на 1d5 р.", note: "Тест T+10 (Холод) или 1d5 непоглощённого R; AP поражённой зоны −1 на 1d5 Раундов (складывается)" }],
    onHitEffect: { kind: "cryo_shatter", testChar: "t", testMod: 10, damageFormula: "1d5", damageType: "rending", unsoakable: true, armorApMod: -1, armorApDuration: "1d5", stacks: true }
  },
  "Вой": {
    cond: [{ label: "Длинная очередь (Короткая с Крылом Жнеца / Одиночный с Гармоническим): разбивает стекло в 5 м", note: "Всё небронированное стекло (визоры без AP, оптические/коллиматорные прицелы, магнокуляры) в радиусе 5 м рассыпается" }],
    onHitEffect: { kind: "sonic_shatter_glass", radiusMeters: 5, triggerMode: "full" }
  },
  "Мерцающий Сюрикен": {
    ignoreShield: true,
    ignoreIncorporeal: true,
    ignoreCover: true,
    cond: [{ label: "Фазовое пробивание (игнор Incorporeal, щитов купола/сквозных и первого укрытия/техники)", ignoreShield: true, ignoreIncorporeal: true, ignoreCover: true, note: "Поражает бестелесных, псайкеров, некронов и мандрагор сквозь щиты и первое укрепление/технику" }],
    onHitEffect: { kind: "phase_pierce", ignoreShieldTypes: ["dome", "through"], penetratesFirstBarrierOrVehicle: true }
  },
  "Ожог Души": {
    ignoreDaemonic: true,
    cond: [{ label: "Варп-сущность / псайкер (игнор Daemonic/Stuff of Nightmares; −30 ментал/Варп-тесты)", wp: ["sanctified"], ignoreDaemonic: true, note: "Игнорирует Daemonic и Stuff of Nightmares; цель при уроне получает −30 на ментальные действия и тесты против Варпа до конца след. Хода стрелка" }],
    onHitEffect: { kind: "soul_burn", ignoresDaemonic: true, ignoresStuffOfNightmares: true, mentalAndWarpPenalty: -30, duration: "until_next_shooter_turn" }
  },
  "Кровопускатель (Сюрикен)": {
    cond: [{ label: "Биологическая цель: при непоглощённом уроне 1d10 ≤ урон → Кровотечение", note: "Антикоагулянт: бросок 1d10 ≤ непоглощённого урона вызывает Кровотечение" }],
    onHitEffect: { kind: "bleeding", targetFilter: "biological", rollFormula: "1d10", threshold: "netDamage", grantsCondition: "bleeding" }
  },
  "Варп-Дизраптор": {
    ignoreShield: true,
    ignoreDaemonic: true,
    cond: [{ label: "Анти-варп (игнор колдовских щитов, Daemonic/Stuff of Nightmares, тест Warp Instability)", wp: ["sanctified"], ignoreShield: true, ignoreDaemonic: true, note: "Только Одиночный выстрел; вызывает немедленный тест Warp Instability" }],
    onHitEffect: { kind: "warp_disruptor", ignoreWarpShields: true, ignoresDaemonic: true, triggerWarpInstability: true }
  },
  "Варп-Пожиратель": {
    cond: [{ label: "Пожирание Варпа (+Cor.b + Daemonic к Dmg; каждые 3 непогл. урона: −1 психосила и −1 тPR на 1d10 х.)", note: "Только Одиночный выстрел" }],
    onHitEffect: { kind: "warp_eater", bonusDmgFormula: "corB+daemonic", dispelPerNetDamage: 3, currentPrMod: -1, durationFormula: "1d10" }
  },
  "Слеза Иши": {
    ignoreNaturalArmour: true
  },
  "Солнечный Конденсатор": {
    cond: [{ label: "Солнечная зарядка (время зарядки от света ÷2)", note: "Ускоряет зарядку батареи от источников света вдвое" }],
    onHitEffect: { kind: "recharge_speed", source: "light", timeMultiplier: 0.5 }
  },
  "Световой Конденсатор / Light Capacitor": {
    cond: [{ label: "Светопаруса (Своб. действ.: зарядка от любого света ×2; убрать Полудействием)", note: "Пока паруса раскрыты, ячейку нельзя зарядить в оружие" }],
    onHitEffect: { kind: "recharge_speed", source: "any_light", timeMultiplier: 0.5, deployAction: "free", stowAction: "half" }
  },
  "Батарея Тихого Света": {
    silenced: true,
    cond: [{ label: "УФ-луч без трассера и приглушённый звук (−20 к Слуху врагов)", note: "Враг не получает +5 за видимый луч; проверки Слуха −20" }],
    onHitEffect: { kind: "stealth", hearingPenalty: -20, invisibleBeam: true }
  },
  "Поющая Ячейка": {
    clipInfinite: true,
    onHitEffect: { kind: "infinite_clip", clipInfinite: true }
  },
  "Вентилируемая Плазма": {
    cond: [{ label: "После выстрела на стрелке центрируется Smoke (Blast + 1)", wp: [{ key: "smoke", rating: 1 }], note: "Облако дыма вокруг стрелка радиусом Blast + 1" }],
    onHitEffect: { kind: "shooter_smoke", radiusFormula: "blast+1" }
  },
  "Жидкий Солнечный Огонь": {
    dt: "energy",
    dtSub: "Fl",
    cond: [{ label: "Обжигающий пар: доп. попадание в сочленение 1d5+½ фикс. Dmg E(Fl), Pen 0", note: "При попадании наносит дополнительный урон паром в сочленение брони" }],
    onHitEffect: { kind: "secondary_hit", hitLocation: "Сочленение / Шея", damageFormula: "1d5+floor(flatDmg/2)", damageType: "energy", damageSubtype: "Fl", penetration: 0 }
  },
  "Спазм": {
    cond: [{ label: "Непоглощённый урон: цель T+20 или Сбитие с Ног и Ступор на 1 раунд", note: "Заменяет Toxic: нейротоксические судороги" }],
    onHitEffect: { kind: "spasm", testChar: "t", testMod: 20, grantsConditions: ["prone", "stunned"], durationRounds: 1 }
  },
  "Гниль Плоти": {
    ignoreNaturalArmour: true
  },
  "Багрянец": {
    ignoreNaturalArmour: true,
    ignoreOrganicTb: true
  },
  "Phosphex Capsule / Капсула Фосфекса": {
    clipSet: 6,
    dt: "energy",
    dtSub: "Fl"
  },
  "Phosphex Tank / Бак Фосфекса": {
    clipSet: 6,
    dt: "energy",
    dtSub: "Fl"
  },
  "Vengeance Adhesive Cartridge / Картридж клейкой жидкости («Возмездие»)": {
    clipSet: 20,
    cond: [{ label: "Клейкий заряд «Возмездие» (20 выстрелов; отрыв Athletics(S)−10)", note: "После 10 м полёта граната прилипает к цели или укрытию" }],
    onHitEffect: { kind: "adhesive_cartridge", charges: 20, stickAfterMeters: 10, detachSkill: "athletics", detachMod: -10 }
  },
  "Vengeance Remote Micro-Cogitator / Микро-когитатор детонации гранаты («Возмездие»)": {
    cond: [{ label: "Дистанционный подрыв Свободным действием (вкл. вне хода; отказ в ЭМИ)", note: "Позволяет подорвать прилипшую гранату нажатием руны; не работает в зоне ЭМИ" }],
    onHitEffect: { kind: "remote_detonator", action: "free", worksOffTurn: true, disabledByHaywire: true }
  }
});

// Боеприпасы из docx книг Аэльдари: сюрикены (форма/материал/свойство), батареи, моносети,
// топливо, осколочные кристаллы (aeldari-gear-ext.mjs). Числа и свойства — из текста карточки.
for (const x of AEL_AMMO_EXT) {
  const ov = SPECIAL_AMMO_ENRICHMENTS[x.name] || {};
  const rmNote = x.rm?.length ? ` Снимает свойства: ${x.rm.join(", ")}.` : "";
  const mergedCond = [...(x.cond ?? x.condMods ?? []), ...(ov.cond ?? [])];
  const mergedWp = [...(x.wp ?? []), ...(ov.wp ?? [])];
  const mergedRm = [...new Set([...(x.rm ?? []), ...(ov.rm ?? [])])];
  _AMMO_LIBRARY.push(A(x.name, {
    folder: [x.folder], cat: x.cat, wt: x.wt, r: x.r,
    book: x.book || ((String(x.folder || "").startsWith("Друкхари") || _BRANCHES_AMMO.has(x.name)) ? "aeldari-branches" : "aeldari"),
    atk: ov.atk ?? x.atk, dmg: ov.dmg ?? x.dmg, dmgDice: ov.dmgDice ?? x.dmgDice, pen: ov.pen ?? x.pen,
    rng: ov.rng ?? x.rng, rngx: ov.rngx ?? x.rngx, dt: ov.dt ?? x.dt, dtSub: ov.dtSub ?? x.dtSub,
    wp: mergedWp, rm: mergedRm, propDeltas: ov.propDeltas ?? x.propDeltas, cond: mergedCond,
    reliabilityMod: ov.reliabilityMod ?? x.reliabilityMod,
    clipMult: ov.clipMult ?? x.clipMult, clipMod: ov.clipMod ?? x.clipMod, clipSet: ov.clipSet ?? x.clipSet,
    clipInfinite: Boolean(ov.clipInfinite || x.clipInfinite || x.name === "Поющая Ячейка" || /Clip\s+становится\s+бесконечным/i.test(String(x.desc || ""))),
    rofSemiMod: ov.rofSemiMod ?? x.rofSemiMod, rofFullMod: ov.rofFullMod ?? x.rofFullMod,
    rofSemiSet: ov.rofSemiSet ?? x.rofSemiSet, rofFullSet: ov.rofFullSet ?? x.rofFullSet,
    semiMod: ov.semiMod ?? x.semiMod, fullMod: ov.fullMod ?? x.fullMod, aimMod: ov.aimMod ?? x.aimMod,
    critBonus: ov.critBonus ?? x.critBonus, targetEvadeMod: ov.targetEvadeMod ?? x.targetEvadeMod,
    shieldRatingPenalty: ov.shieldRatingPenalty ?? x.shieldRatingPenalty,
    noDamage: ov.noDamage ?? x.noDamage, dieSizeOverride: ov.dieSizeOverride ?? x.dieSizeOverride, tearingExtra: ov.tearingExtra ?? x.tearingExtra,
    ignoreShield: Boolean(ov.ignoreShield || x.ignoreShield),
    ignoreIncorporeal: Boolean(ov.ignoreIncorporeal || x.ignoreIncorporeal),
    ignoreDaemonic: Boolean(ov.ignoreDaemonic || x.ignoreDaemonic),
    ignoreCover: Boolean(ov.ignoreCover || x.ignoreCover),
    ignoreNaturalArmour: Boolean(ov.ignoreNaturalArmour || x.ignoreNaturalArmour),
    ignoreOrganicTb: Boolean(ov.ignoreOrganicTb || x.ignoreOrganicTb),
    silenced: Boolean(ov.silenced || x.silenced),
    onHitEffect: ov.onHitEffect ?? x.onHitEffect ?? null,
    props: (x.special || "").slice(0, 240) + rmNote, desc: x.desc
  }));
}

for (const m of MECHANICUM_AMMO) {
  const cloned = structuredClone(m);
  const ov = SPECIAL_AMMO_ENRICHMENTS[cloned.name] || {};
  const s = cloned.system || {};
  s.properties = Array.isArray(s.properties) ? s.properties : (Array.isArray(s.addedProps) ? s.addedProps.map(_normProp) : []);
  s.removeProps = Array.isArray(s.removeProps) ? s.removeProps : (Array.isArray(s.removedProps) ? [...s.removedProps] : []);
  s.propDeltas = Array.isArray(s.propDeltas) ? s.propDeltas : [];
  s.condMods = [...(Array.isArray(s.condMods) ? s.condMods : []), ...(ov.cond || []).map(_normCondMod)];
  if (ov.clipSet !== undefined) s.clipSet = ov.clipSet;
  if (ov.dt) s.damageTypeOverride = ov.dt;
  if (ov.dtSub) s.damageSubtype = ov.dtSub;
  s.clipInfinite = Boolean(ov.clipInfinite || s.clipInfinite);
  s.ignoreShield = Boolean(ov.ignoreShield || s.ignoreShield);
  s.ignoreIncorporeal = Boolean(ov.ignoreIncorporeal || s.ignoreIncorporeal);
  s.ignoreDaemonic = Boolean(ov.ignoreDaemonic || s.ignoreDaemonic);
  s.ignoreCover = Boolean(ov.ignoreCover || s.ignoreCover);
  s.ignoreNaturalArmour = Boolean(ov.ignoreNaturalArmour || s.ignoreNaturalArmour);
  s.ignoreOrganicTb = Boolean(ov.ignoreOrganicTb || s.ignoreOrganicTb);
  s.silenced = Boolean(ov.silenced || s.silenced);
  if (ov.onHitEffect) s.onHitEffect = structuredClone(ov.onHitEffect);
  _AMMO_LIBRARY.push(cloned);
}

const _EXTRA_AMMO = [
  {
    "folder": [
      "Специальные · Огнемёт"
    ],
    "img": "icons/svg/target.svg",
    "name": "Tox Spray / Токс Спрэй",
    "system": {
      "ammoCategory": "flame_fuel",
      "attackMod": 0,
      "availability": 1,
      "book": "core",
      "condMods": [],
      "damageDiceMod": 0,
      "damageMod": 0,
      "damageTypeOverride": "chemical",
      "description": "Токсичная кислота, распыляемая из огнемета, но повреждающая его механизмы, если он не укреплен должным образом, меняет вид урона на С, получает свойства Toxic (0), и Corrosive (2), убирает свойство Flame, перманентно уменьшает Надежность оружия на 1, даже после зарядки другого топлива.",
      "drukhari": false,
      "notes": "Источник: Core p.206",
      "penetrationMod": 0,
      "properties": [
        {
          "key": "toxic",
          "rating": 0,
          "rating2": 0
        },
        {
          "key": "corrosive",
          "rating": 2,
          "rating2": 0
        }
      ],
      "quantity": 12,
      "rangeMod": 0,
      "rangeMultiplier": 1,
      "rarity": 1,
      "source": "",
      "special": "Меняет вид урона на C, Toxic (0), Corrosive (2); убирает Flame; −1 Надёжность (перманентно).",
      "weaponTypes": [
        "flame",
        "exotic"
      ],
      "weight": 0,
      "reliabilityMod": -1,
      "removeProps": [
        "flame"
      ]
    },
    "type": "ammo"
  },
  {
    "folder": [
      "Стандартные",
      "Стрелы"
    ],
    "img": "icons/svg/target.svg",
    "name": "Barbed / Зазубренная",
    "system": {
      "ammoCategory": "arrows",
      "attackMod": 0,
      "availability": -1,
      "book": "core",
      "condMods": [],
      "damageDiceMod": 0,
      "damageMod": 0,
      "damageTypeOverride": "",
      "description": "Стрела с отламывающимся зазубренным наконечником, остающимся в ране, дает свойство Crippling (2).",
      "drukhari": false,
      "notes": "Источник: Core p.206",
      "penetrationMod": 0,
      "properties": [
        {
          "key": "crippling",
          "rating": 2,
          "rating2": 0
        }
      ],
      "quantity": 12,
      "rangeMod": 0,
      "rangeMultiplier": 1,
      "rarity": -1,
      "source": "",
      "special": "Стрела с отламывающимся зазубренным наконечником, остающимся в ране, дает свойство Crippling (2)",
      "weaponTypes": [
        "lowtech"
      ],
      "weight": 0,
      "removeProps": []
    },
    "type": "ammo"
  },
  {
    "folder": [
      "Стандартные",
      "Стрелы"
    ],
    "img": "icons/svg/target.svg",
    "name": "Bodkin / Бодкин",
    "system": {
      "ammoCategory": "arrows",
      "attackMod": 0,
      "availability": -1,
      "book": "core",
      "condMods": [
        {
          "label": "По мягкой примитивной броне или сочленениям жёсткой примитивной брони",
          "atk": 0,
          "dmg": 0,
          "pen": 4,
          "wp": [],
          "note": "+4 Pen"
        }
      ],
      "damageDiceMod": 0,
      "damageMod": 0,
      "damageTypeOverride": "",
      "description": "Стрела с игольчатым наконечником, эффективно пробивающим примитивную броню, дает +4 Pen по мягкой примитивной броне и сочленениям жесткой примитивной брони.",
      "drukhari": false,
      "notes": "Источник: Core p.206",
      "penetrationMod": 0,
      "properties": [],
      "quantity": 12,
      "rangeMod": 0,
      "rangeMultiplier": 1,
      "rarity": -1,
      "source": "",
      "special": "Стрела с игольчатым наконечником, эффективно пробивающим примитивную броню, дает +4 Pen по мягкой примитивной броне и сочленениям жесткой примитивной брони",
      "weaponTypes": [
        "lowtech"
      ],
      "weight": 0,
      "removeProps": []
    },
    "type": "ammo"
  },
  {
    "folder": [
      "Стандартные",
      "Стрелы"
    ],
    "img": "icons/svg/target.svg",
    "name": "Flaming / Огненная",
    "system": {
      "ammoCategory": "arrows",
      "attackMod": 0,
      "availability": -1,
      "book": "core",
      "condMods": [],
      "damageDiceMod": 0,
      "damageMod": -2,
      "damageTypeOverride": "",
      "description": "Стрела с горящим наконечником-факелом с узким шипом для надежного застревания в деревянных стенах и соломенных крышах, дает –2 Dmg, поджигает горючие материалы.",
      "drukhari": false,
      "notes": "Источник: Core p.206",
      "penetrationMod": 0,
      "properties": [],
      "quantity": 12,
      "rangeMod": 0,
      "rangeMultiplier": 1,
      "rarity": -1,
      "source": "",
      "special": "Стрела с горящим наконечником-факелом с узким шипом для надежного застревания в деревянных стенах и соломенных крышах, дает –2 Dmg, поджигает горючие материалы",
      "weaponTypes": [
        "lowtech"
      ],
      "weight": 0,
      "removeProps": []
    },
    "type": "ammo"
  },
  {
    "folder": [
      "Стандартные",
      "Стрелы"
    ],
    "img": "icons/svg/target.svg",
    "name": "Explosive / Разрывная",
    "system": {
      "ammoCategory": "arrows",
      "attackMod": -10,
      "availability": -1,
      "book": "core",
      "condMods": [
        {
          "label": "Наносит Dmg, Pen и свойства установленной гранаты вместо собственных",
          "atk": 0,
          "dmg": 0,
          "wp": [],
          "note": "Граната добывается отдельно"
        }
      ],
      "damageDiceMod": 0,
      "damageMod": 0,
      "damageTypeOverride": "",
      "description": "Стрела, в которую можно установить гранату, дает –10 на попадание, наносит Dmg, Pen и свойства гранаты (которую нужно добыть отдельно) вместо собственных.",
      "drukhari": false,
      "notes": "Источник: Core p.206",
      "penetrationMod": 0,
      "properties": [],
      "quantity": 12,
      "rangeMod": 0,
      "rangeMultiplier": 1,
      "rarity": -1,
      "source": "",
      "special": "Стрела, в которую можно установить гранату, дает –10 на попадание, наносит Dmg, Pen и свойства гранаты (которую нужно добыть отдельно) вместо собственных",
      "weaponTypes": [
        "lowtech"
      ],
      "weight": 0,
      "removeProps": []
    },
    "type": "ammo"
  },
  {
    "folder": [
      "Стандартные",
      "Стрелы"
    ],
    "img": "icons/svg/target.svg",
    "name": "Rope / Веревка",
    "system": {
      "ammoCategory": "arrows",
      "attackMod": -10,
      "availability": -1,
      "book": "core",
      "condMods": [],
      "damageDiceMod": 0,
      "damageMod": 0,
      "damageTypeOverride": "",
      "description": "Стрела с крюком и веревкой, получает –10 на попадание, натягивает за собой веревку, которую можно использовать для лазанья.",
      "drukhari": false,
      "notes": "Источник: Core p.206",
      "penetrationMod": 0,
      "properties": [],
      "quantity": 12,
      "rangeMod": 0,
      "rangeMultiplier": 1,
      "rarity": -1,
      "source": "",
      "special": "Стрела с крюком и веревкой, получает –10 на попадание, натягивает за собой веревку, которую можно использовать для лазанья",
      "weaponTypes": [
        "lowtech"
      ],
      "weight": 0,
      "removeProps": []
    },
    "type": "ammo"
  },
  {
    "folder": [
      "Стандартные",
      "Стрелы"
    ],
    "img": "icons/svg/target.svg",
    "name": "Barbed Mono / Зазубренная Моно",
    "system": {
      "ammoCategory": "arrows",
      "attackMod": 0,
      "availability": -1,
      "book": "core",
      "condMods": [],
      "damageDiceMod": 0,
      "damageMod": 0,
      "damageTypeOverride": "",
      "description": "Стрела с мономолекулярным зазубренным наконечником, получает +2 Pen и свойство Crippling (2), убирает свойство Primitive.",
      "drukhari": false,
      "notes": "Источник: Core p.206",
      "penetrationMod": 2,
      "properties": [
        {
          "key": "crippling",
          "rating": 2,
          "rating2": 0
        }
      ],
      "quantity": 12,
      "rangeMod": 0,
      "rangeMultiplier": 1,
      "rarity": -1,
      "source": "",
      "special": "Стрела с мономолекулярным зазубренным наконечником, получает +2 Pen и свойство Crippling (2), убирает свойство Primitive",
      "weaponTypes": [
        "lowtech"
      ],
      "weight": 0,
      "removeProps": [
        "primitive"
      ]
    },
    "type": "ammo"
  },
  {
    "folder": [
      "Стандартные",
      "Стрелы"
    ],
    "img": "icons/svg/target.svg",
    "name": "Witchslayer / Убийца Ведьм",
    "system": {
      "ammoCategory": "arrows",
      "attackMod": 0,
      "availability": 3,
      "book": "core",
      "condMods": [
        {
          "label": "Цель под эффектом Piercing от этой стрелы",
          "atk": 0,
          "dmg": 0,
          "wp": [],
          "note": "Развеивает все поддерживаемые психосилы и запрещает манифестацию новых, пока стрела не извлечена"
        }
      ],
      "damageDiceMod": 0,
      "damageMod": 4,
      "damageTypeOverride": "",
      "description": "Крайне редкая стрела из арсеналов Ордо Еретикус, выкованная из освященного серебра с адамантиевым сердечником, полым наконечником, наполненным гремучей смесью из освященного прометия, благословленного масла и белого фосфора, и навершием с миниатюрным мельта-буром, проплавляющим даже самую тяжелую броню, дает +4 Dmg, +7 Pen и свойства Flame (2d10) и Sanctified, убирает свойство Primitive. Цель, страдающая от эффекта Piercing от этой стрелы, немедленно развеивает все поддерживаемые психосилы и не может манифестировать новые, пока не вытащит стрелу.",
      "drukhari": false,
      "notes": "Источник: Core p.206",
      "penetrationMod": 7,
      "properties": [
        {
          "key": "flame",
          "rating": "2d10",
          "rating2": 0
        },
        {
          "key": "sanctified",
          "rating": 0,
          "rating2": 0
        }
      ],
      "quantity": 12,
      "rangeMod": 0,
      "rangeMultiplier": 1,
      "rarity": 3,
      "source": "",
      "special": "+4 Dmg, +7 Pen, Flame (2d10), Sanctified; убирает Primitive; при Piercing развеивает и блокирует психосилы до извлечения стрелы.",
      "weaponTypes": [
        "lowtech"
      ],
      "weight": 0,
      "removeProps": [
        "primitive"
      ]
    },
    "type": "ammo"
  }
];

export const AMMO_LIBRARY = [..._AMMO_LIBRARY, ..._EXTRA_AMMO];
