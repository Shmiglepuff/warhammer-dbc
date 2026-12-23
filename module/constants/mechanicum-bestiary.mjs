// module/constants/mechanicum-bestiary.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Бестиарий книги «Арсенал Механикум, Сервиторы, Скитарии и тому подобное»
//  29 полных статблоков (Сервиторы, Катафроны, Сервочерепа, Херувимы,
//  Машины Хаоса, Машины Самеха, Профили Некромунды, Эхиндакс, КОТ, Хроногладиатор).
//  Чистый листовой модуль L0 (использует createBestiaryBuilders).
// ════════════════════════════════════════════════════════════════════════════

import { createBestiaryBuilders } from "./bestiary-builders.mjs";
import { MECHANICUM_BOOK_KEY, MECHANICUM_SOURCE } from "./mechanicum-arsenal.mjs";

const ART = (slug) => `systems/warhammer-dbc/assets/mechanicum/actors/${slug}.webp`;
const FALLBACK = "icons/svg/mystery-man.svg";

const B = createBestiaryBuilders({
  traitSource: MECHANICUM_SOURCE,
  abilitySpec: MECHANICUM_SOURCE,
  weaponImg: "icons/svg/sword.svg",
  defaultWeaponType: "lowtech",
  defaultWeaponPen: 0,
  defaultWeaponDamage: "1d10+4",
  defaultWeaponAvail: 2,
  mapWeaponProps: true,
  useClip: true,
  armorImg: "icons/svg/shield.svg",
  defaultArmorType: "carapace",
  defaultArmorAvail: 3,
  ffOverload: 10
});

const { CH, SK, tr, ab, wp, arm, ff, tal, gun, unnat, fear, sizeTr } = B;

const machine = (n) => tr(
  `Machine (${n}) / Машина (${n})`,
  `Тело из машин: +${n} AP на все локации (складывается с бронёй, не с Natural Armour). Иммунитет к вакууму, ядам, болезням, удушью; уязвим к ЭМИ; чинится ремонтом (Tech-Use).`,
  { armourAll: n },
  n
);

const daemonic = (n) => tr(
  `Daemonic (${n}) / Демонический (${n})`,
  `+${n} к Бонусу Стойкости (поглощение урона); иммунитет к ядам, болезням, радиации. Уязвим к Force, Sanctified и Warp Weapon.`,
  { charBonusStat: "t", charBonusValue: n },
  n
);

// Книга Механикум, «База Сервитора» и «Херувим». В профилях НПС
// характеристики, Machine, размер и раны заданы явно, второй раз их не начисляем.
const servitorBase = () => tr("Base of Servitor / База Сервитора",
  "Не нуждается во сне и не получает штрафов за монотонную работу. Нужна питательная паста или 2 часа у зарядной станции. +40 против одержимости, демону −20. У этой модели уже учтены параметры корпуса.");
const voxBead = () => ({ inline: { type: "gear", name: "Micro-bead / Вокс-бусина",
  img: "icons/svg/item-bag.svg", system: { description: "Голосовая связь для приёма команд.", quantity: 1 } } });
const specialty = (name, rank, char = "int") => ({ specialty: name, rank, char, cost: 0, grantedRank: rank, total: 0 });

const F_ROOT = "Механикум и Сервиторы";
const F_SERV = "Сервиторы";
const F_SKUL = "Сервочерепа и Херувимы";
const F_CHAO = "Машины Хаоса";
const F_SAME = "Машины Самеха";
const F_NECR = "Некромунда";
const F_OTHR = "Прочие Механизмы";

function npc(name, folder, slug, sys, kit) {
  const img = slug ? ART(slug) : FALLBACK;
  return {
    name,
    type: "character",
    folderParent: F_ROOT,
    folder,
    img,
    ...(slug ? { prototypeToken: { texture: { src: img } } } : {}),
    system: {
      book: MECHANICUM_BOOK_KEY,
      source: MECHANICUM_SOURCE,
      race: "human",
      alignment: "loyalist",
      size: 0,
      fate: { value: 0, max: 0 },
      ...sys
    },
    kit
  };
}

export const MECHANICUM_BESTIARY = [
  // ══════════════════════════════════════════════════════════════════════════
  //  1. СЕРВИТОРЫ (9 профилей: 7 базовых + Катафрон Прорыватель и Уничтожитель)
  // ══════════════════════════════════════════════════════════════════════════

  npc("Archivid / Архивид", F_SERV, "", {
    size: 0,
    characteristics: CH({ ws: 30, bs: 10, s: 45, t: 30, ag: 30, int: 25, per: 20, wp: 10, fel: 25, inf: 0 }),
    wounds: { value: 18, max: 18, critical: 0, firstAidUsed: false },
    skills: SK({
      acrobatics: "trained", athletics: "trained", awareness: "trained",
      charm: "knows", deceive: "knows", interrogate: "veteran", intimidate: "veteran",
      medicae: "veteran", scrutiny: "veteran", techUse: "knows"
    }),
    notes: "<p><b>Паукообразный пыточный сервитор (R: 2).</b> Дорогая модель с 8 конечностями на рельсах, способная имитировать голоса и личности ради ментальных и физических пыток. Вне пыток — безвольная машина.</p>"
      + "<p><b>Комплексный Мастер Пыток:</b> +20 W, Unnatural P (4) и Unnatural W (4) для пыток и детекции лжи; обширная база знаний (4 C.L+10, 1 F.L+0, 2 S.L+0, 2 L.+0, 3 Trade+0). За 12 ч с Маскировочным Комплектом меняет форму и голос (Fear → 2 против жертвы, +20 соц. тесты против цели маскировки). Может использовать все 8 рук одновременно.</p>"
      + "<p><b>Снаряжение:</b> Вокс-бусина, Good.Q Аптечка (2-й эфф.), 2× Инъектор, Следовательский Набор, Good.Q Маскировочный Комплект, Best.Q Пыточные Инструменты.</p>"
  }, [
    voxBead(),
    machine(4), fear(1), sizeTr(1),
    unnat("ws", 1, "Ближний Бой"), unnat("s", 4, "Сила"),
    tr("Deadly Natural Weapons (4, Когти, Косы, Укус)", "Смертоносное природное оружие: +4 Pen и Reinforced.", {}, 4),
    tr("Multiple Arms (8)", "8 конечностей; Архивид может использовать все одновременно.", {}, 8),
    tr("Quadruped (2)", "Увеличенная скорость перемещения на множестве конечностей (SPD 8/16/24/48).", {}, 2),
    tr("Sturdy", "+20 на тесты против опрокидывания и захвата."),
    tr("Комплексный Мастер Пыток", "+20 W, Unnatural P (4) и Unnatural W (4) на пытки и поиск лжи; за 12 ч маскировки Fear (2) и +20 соц. тесты против жертвы."),
    tal("Ambidextrous"), tal("But a Scratch"), tal("Combat Master"), tal("Field Surgeon"),
    tal("Jaded"), tal("Torturer"), tal(["Two Weapon Wielder (Melee)", "Two Weapon Wielder"]),
    wp("Claws / Когти Архивида", { class: "melee", range: 1, damage: "1d10+12", damageType: "rending", pen: 4, balance: 0, props: ["reinforced"] }),
    wp("Scythes / Косы Архивида", { class: "melee", range: 3, damage: "1d10+12", damageType: "rending", pen: 4, balance: 1, props: ["reinforced"] }),
    wp("Bite / Укус Архивида", { class: "melee", range: 0, damage: "1d10+12", damageType: "rending", pen: 4, balance: -2, props: ["reinforced", "tearing"] })
  ]),

  npc("Armed Servitor / Вооружённый Сервитор", F_SERV, "armed-servitor", {
    size: 0,
    characteristics: CH({ ws: 25, bs: 25, s: 50, t: 48, ag: 30, int: 20, per: 30, wp: 10, fel: 10, inf: 0 }),
    wounds: { value: 20, max: 20, critical: 0, firstAidUsed: false },
    skills: SK({ athletics: "knows", awareness: "knows" }),
    notes: "<p><b>Базовый боевой/орудийный сервитор (R: −2; Низший миньон, с классом — Средний/Высший/Превосходящий).</b></p>"
      + "<p><b>Профильный Боец.</b> На вкладке «Когитатор» выберите одно Ремесло (+0) и боевой класс. Для разрешённой перепрошивки нужна одна смена, Tech-Use +10 и Common Lore (Tech/War) +10 либо Forbidden Lore (Mechanicum) +0.</p>"
      + "<p>Под командованием техножреца: <b>+20 против Страха и Подавления</b>. Снаряжение: Вокс-бусина, 1–2 опциональных оружия.</p>"
  }, [
    voxBead(),
    servitorBase(),
    machine(6), unnat("s", 2, "Сила"),
    tr("Dark Sight", "Зрение в темноте без штрафов."),
    tr("Natural Weapons (1, Кулаки)", "Природное оружие: Кулаки.", {}, 1),
    tr("Профильный Боец", "Под командованием техножреца +20 к тестам против Страха и Подавления. База для перепрошивки в боевые классы."),
    tal("Ambidextrous"), tal("Jaded"), tal("Nerves of Steel"), tal("Two Weapon Wielder"),
    wp("Fists / Кулаки Сервитора", { class: "melee", range: 1, damage: "1d10+8", damageType: "impact", pen: 0, balance: 0, props: ["primitive"] })
  ]),

  npc("Kataphron Breacher / Катафрон Прорыватель", F_SERV, "armed-servitor", {
    size: 1,
    characteristics: CH({ ws: 45, bs: 45, s: 50, t: 50, ag: 30, int: 20, per: 30, wp: 10, fel: 10, inf: 0 }),
    wounds: { value: 25, max: 25, critical: 0, firstAidUsed: false },
    skills: SK({ athletics: "trained", awareness: "trained", techUse: "knows" }),
    notes: "<p><b>Элитный боевой сервитор Катафрон Прорыватель (R: +3).</b> Гусеничное шасси, Бронелаты Катафрон (9/10/9/9, Hard, Heavy, Sealed). По книге имеет 16 талантов и 12 навыков на выбор создателя. Опция полной лоботомии: прямое управление через Ноосферу + иммунитет к Страху, Шоку и Подавлению.</p>"
      + "<p><b>Правая рука:</b> Дуговая Клешня (+1 Haywire за нечётный Успех ≥ 3) или Гидравлическая Клешня (= 3 руки в Борьбе). <b>Левая рука:</b> Тяжёлая Дуговая Винтовка, Торсионная Пушка (цель удваивает T.b) или Плазменный Каливер.</p>"
  }, [
    voxBead(),
    servitorBase(),
    tr("Гусеничное шасси", "Бионические ноги Катафрона заменены гусеницами."),
    machine(6), sizeTr(1), unnat("s", 4, "Сила"), unnat("t", 4, "Стойкость"),
    tr("Auto-Stabilized", "Всегда считается закреплённым; тяжёлое оружие без штрафа."),
    tr("Dark Sight", "Зрение в темноте."),
    tr("Sturdy", "+20 против опрокидывания и Борьбы."),
    tal("Ambidextrous"), tal("Jaded"), tal("Nerves of Steel"), tal("Two Weapon Wielder"),
    arm("Kataphron Breachplate / Бронелаты Катафрон", 9, { armorType: "power", bodyBonus: 1, weight: 65, properties: ["hard", "heavy", "sealed"] }),
    wp("Arc Claw / Дуговая Клешня", { class: "melee", weaponType: "exotic", range: 0, damage: "3d10+2", damageType: "energy", pen: 4, balance: -2, props: [{ key: "arc", rating: 8, rating2: 3 }, "contained", "shocking", { key: "haywire", rating: 0 }], special: "За каждый нечётный Успех на попадание (3, 5, 7…) даёт +1 на броске Haywire." }),
    wp("Hydraulic Claw (Kataphron) / Гидравлическая Клешня Катафрона", { class: "melee", weaponType: "exotic", range: 0, damage: "2d10+38", damageType: "impact", pen: 0, balance: -2, equipped: false, props: ["crunch", "imprecise", "mighty", "powerField"], special: "Считается как 3 руки в Борьбе." }),
    wp("Heavy Arc Rifle / Тяжёлая Дуговая Винтовка", { class: "heavy", weaponType: "exotic", range: 150, rof: [1, 3, 5], damage: "2d10+6", damageType: "energy", pen: 4, clip: 60, reload: "2", props: [{ key: "arc", rating: 8, rating2: 2 }, { key: "haywire", rating: 0 }, "imprecise"] }),
    wp("Torsion Cannon / Торсионная Пушка", { class: "heavy", weaponType: "exotic", range: 300, rof: [1, 0, 0], damage: "3d10+8", damageType: "impact", pen: 30, clip: 20, reload: "4", equipped: false, props: [{ key: "extreme", rating: 8 }], special: "Цель удваивает свой T.b в расчёте поглощения урона от этого оружия." }),
    wp("Plasma Caliver / Плазменный Каливер", { class: "basic", weaponType: "plasma", range: 80, rof: [1, 3, 6], damage: "1d10+10", damageType: "energy", pen: 10, clip: 48, reload: "5", equipped: false, props: ["maximal", "overheats"] })
  ]),

  npc("Kataphron Destroyer / Катафрон Уничтожитель", F_SERV, "armed-servitor", {
    size: 1,
    characteristics: CH({ ws: 45, bs: 45, s: 50, t: 50, ag: 30, int: 20, per: 30, wp: 10, fel: 10, inf: 0 }),
    wounds: { value: 25, max: 25, critical: 0, firstAidUsed: false },
    skills: SK({ athletics: "trained", awareness: "trained", techUse: "knows" }),
    notes: "<p><b>Элитный огневой сервитор Катафрон Уничтожитель (R: +3).</b> Гусеничное шасси, Полулаты Катафрон (5/6/2/2, первый за бой Overheats → 1 Непоглощённый E урон в торс; +2 Надёжность плазменного оружия).</p>"
      + "<p><b>Правая рука:</b> Тяжёлая Гравпушка (Grav +1d10 Dmg и удваивает Провалы цели) или Плазменная Кулеврина Катафрона. <b>Левая рука:</b> Фосфорный Бластер или Когнис Огнемёт (авто-Караул Духа Машины).</p>"
  }, [
    voxBead(),
    servitorBase(),
    tr("Гусеничное шасси", "Бионические ноги Катафрона заменены гусеницами."),
    machine(6), sizeTr(1), unnat("s", 4, "Сила"), unnat("t", 4, "Стойкость"),
    tr("Auto-Stabilized", "Всегда считается закреплённым; тяжёлое оружие без штрафа."),
    tr("Dark Sight", "Зрение в темноте."),
    tr("Sturdy", "+20 против опрокидывания и Борьбы."),
    tal("Ambidextrous"), tal("Jaded"), tal("Nerves of Steel"), tal("Two Weapon Wielder"),
    { inline: {
      name: "Kataphron Demiplate / Полулаты Катафрон", type: "armor", img: "icons/svg/shield.svg",
      system: {
        armorType: "carapace", head: 5, body: 6, leftArm: 2, rightArm: 2, leftLeg: 2, rightLeg: 2,
        maxAgility: 100, strengthBonus: 0, wpBonus: 0, quality: "common", availability: 3, weight: 32,
        properties: ["hard", "heavy", "sealed"], propRatings: {}, equipped: true,
        special: "При первом за бой Overheats получает 1 Непоглощённый E урон в торс; +2 к Надёжности плазменного оружия."
      }
    }, equipped: true },
    wp("Heavy Grav-Cannon / Тяжёлая Гравпушка", { class: "heavy", weaponType: "exotic", range: 150, rof: [1, 3, 6], damage: "0", damageType: "impact", pen: 15, clip: 72, reload: "2", props: ["grav", "imprecise"], special: "Свойство Grav наносит на +1d10 Dmg больше и удваивает Провалы цели." }),
    wp("Kataphron Plasma Culverin / Плазменная Кулеврина Катафрона", { class: "heavy", weaponType: "plasma", range: 175, rof: [0, 0, 8], damage: "1d10+14", damageType: "energy", pen: 10, clip: 96, reload: "5", equipped: false, props: ["maximal", "overheats"] }),
    wp("Phosphor Blaster / Фосфорный Бластер", { class: "basic", weaponType: "exotic", range: 100, rof: [1, 3, 0], damage: "2d10+4", damageType: "energy", pen: 5, clip: 24, reload: "2", props: [{ key: "blinding", rating: 0 }, { key: "flame", rating: 0 }, "imprecise"], special: "Flame (2d10)." }),
    wp("Cognis Flamer (Kataphron) / Когнис Огнемёт Катафрона", { class: "pistol", weaponType: "flame", range: 30, rof: [1, 0, 0], damage: "1d10+6", damageType: "energy", pen: 0, clip: 8, reload: "2", equipped: false, props: ["cognis", { key: "flame", rating: 0 }, { key: "linger", rating: 0 }, "spray"], special: "Linger (1d5). Авто-Караул Духа Машины с BS=I и P=I (лимит P.b)." })
  ]),

  npc("Labor Servitor / Трудовой Сервитор", F_SERV, "labor-servitor", {
    size: 0,
    characteristics: CH({ ws: 15, bs: 15, s: 50, t: 40, ag: 20, int: 30, per: 25, wp: 10, fel: 10, inf: 0 }),
    wounds: { value: 10, max: 10, critical: 0, firstAidUsed: false },
    skills: SK({ athletics: "knows", awareness: "knows" }),
    groupSkills: { commonLore: [specialty("Технология", "knows")], trade: [specialty("Техномат", "trained")] },
    notes: "<p><b>Базовый промышленный/рабочий сервитор (R: −3; Низший миньон, с профилем — Средний/Высший).</b> Знания: C.L(Tech)+0, Trade(Technomat)+10, 2 любых Trade+0. Бесплатный серво-манипулятор, Вокс-бусина.</p>"
      + "<p><b>Профильный Рабочий.</b> На вкладке «Когитатор» выберите два дополнительных Ремесла (+0) и программу. Для перепрошивки нужна одна смена и навыки техножреца. Нужные знания должны быть у мастера или на пластине данных.</p>"
  }, [
    voxBead(),
    servitorBase(),
    machine(3),
    tr("Natural Weapons (1, Кулаки)", "Природное оружие: Кулаки.", {}, 1),
    tr("Профильный Рабочий", "Перепрошивка за 1 смену (Tech-Use+10 и C.L(Tech/War)+10 или F.L(Mechanicum)+0) с передачей навыков от мастера или пластины данных."),
    tal("Ambidextrous"), tal("Jaded"), tal("Two Weapon Wielder"),
    wp("Fists / Кулаки Трудового Сервитора", { class: "melee", range: 1, damage: "1d10+6", damageType: "impact", pen: 0, balance: 0, props: ["primitive"] })
  ]),

  npc("Obliviate / Обеспамятивший", F_SERV, "obliviate", {
    alignment: "heretic", size: 0,
    characteristics: CH({ ws: 35, bs: 1, s: 40, t: 30, ag: 30, int: 10, per: 35, wp: 40, fel: 1, inf: 0 }),
    wounds: { value: 10, max: 10, critical: 0, firstAidUsed: false },
    skills: SK({ awareness: "knows" }),
    notes: "<p><b>Еретехнический подавленный сервитор без души (R: 2).</b> Творение архиеретеха Иллюциса Гризвальди. Без командира атакует любого встречного. Вариант с усиленными клинками заменяет Natural Weapons на Deadly Natural Weapons (2).</p>"
      + "<p><b>Ужас Не-Смерти:</b> Fear (1) против знающих его природу, Fear (2) против осознающих ужас гибели души, Fear (3) против друзей и родственников жертвы.</p>"
  }, [
    machine(3), unnat("s", 2, "Сила"), fear(1),
    tr("Blunted (0)", "Душа уничтожена подавителем воли.", {}, 0),
    tr("From Beyond", "Иммунитет к Страху, Подавлению, Безумию и ментальным психосилам."),
    tr("Natural Weapons (0, Когти, Укус)", "Природное оружие: Когти и Укус.", {}, 0),
    tr("Ужас Не-Смерти", "Fear (1) для знающих природу, Fear (2) для осознающих ужас, Fear (3) для близких."),
    tal("Fearless"),
    wp("Bite / Укус Обеспамятившего", { class: "melee", range: 0, damage: "1d10+6", damageType: "rending", pen: 0, balance: -2, props: ["primitive"] }),
    wp("Claws / Когти Обеспамятившего", { class: "melee", range: 1, damage: "1d10+6", damageType: "rending", pen: 0, balance: 0, props: ["primitive"] })
  ]),

  npc("Servo-Rat / Сервокрыса", F_SERV, "", {
    size: -3,
    characteristics: CH({ ws: 15, bs: 0, s: 15, t: 15, ag: 30, int: 20, per: 30, wp: 10, fel: 10, inf: 0 }),
    wounds: { value: 5, max: 5, critical: 0, firstAidUsed: false },
    skills: SK({ awareness: "trained", stealth: "trained" }),
    notes: "<p><b>Разведывательный микро-сервитор (R: 1).</b> Снаряжение: Вокс-бусина, пикт-кастер в глазах (опц. когитатор/порты взлома).</p>"
      + "<p><b>Контакт:</b> связь по воксу/ноосфере до 5 км (меньше в экранированных зонах), трансляция зрения и чувств оператору.</p>"
  }, [
    voxBead(),
    machine(1), sizeTr(-3),
    tr("Dark Sight", "Зрение в темноте."),
    tr("Natural Weapons (3, Укус)", "Острые кибер-резцы.", {}, 3),
    tr("Контакт (5 км)", "Передача зрения и чувств хозяину по воксу/ноосфере на дистанцию до 5 км."),
    tal(["Heightened Senses (Все)", "Heightened Senses"]),
    wp("Bite / Укус Сервокрысы", { class: "melee", range: 0, damage: "1d10+4", damageType: "rending", pen: 0, balance: 0, props: ["primitive", "tearing"] })
  ]),

  npc("Servo-Raptor / Сервораптор", F_SERV, "servo-raptor", {
    size: -1,
    characteristics: CH({ ws: 35, bs: 1, s: 31, t: 33, ag: 52, int: 35, per: 39, wp: 10, fel: 10, inf: 0 }),
    wounds: { value: 10, max: 10, critical: 0, firstAidUsed: false },
    skills: SK({ acrobatics: "knows", awareness: "trained", dodge: "knows" }),
    groupSkills: { operate: [specialty("Авиа", "trained", "ag")] },
    notes: "<p><b>Бионическая разведывательная птица (R: 0; Operate(Aero)+10).</b> Снаряжение: Вокс-бусина, пикт-кастер в глазах.</p>"
      + "<p><b>Контакт (15 км):</b> трансляция чувств по воксу/ноосфере (не пробивает тяжёлое экранирование). <b>Варианты:</b> Охотничий Ястреб (R1), Пси-Ворон (R2, +1 тPR, Good.Q Ауспекс), Пси-Орёл (R2, +1 тPR, Precise, Deadly Natural Weapons 2).</p>"
  }, [
    voxBead(),
    machine(1), sizeTr(-1), unnat("per", 4, "Восприятие"),
    tr("Dark Sight", "Зрение в темноте."),
    tr("Flyer (12)", "Полёт со скоростью 12 (SPD 9/18/27/54).", { flyer: 12 }, 12),
    tr("Natural Weapons (0, Клюв, Когти)", "Природное оружие: Клюв и Когти.", {}, 0),
    tr("Контакт (15 км)", "Трансляция зрения и чувств по воксу/ноосфере до 15 км."),
    tal("Double Team"), tal(["Heightened Senses (All)", "Heightened Senses"]), tal("Lightning Reflexes"),
    wp("Beak and Claws / Клюв и Когти Сервораптора", { class: "melee", range: 2, damage: "1d10+3", damageType: "rending", pen: 0, balance: -2, props: ["primitive", "tearing"] })
  ]),

  npc("Cyber-Mastiff / Кибер-Мастиф (Механикум)", F_SERV, "cyber-mastiff", {
    size: -1,
    characteristics: CH({ ws: 35, bs: 0, s: 40, t: 35, ag: 30, int: 20, per: 35, wp: 10, fel: 10, inf: 0 }),
    wounds: { value: 15, max: 15, critical: 0, firstAidUsed: false },
    skills: SK({ athletics: "trained", awareness: "trained", stealth: "trained", survival: "trained" }),
    notes: "<p><b>Кибернетический боевой пёс (R: 1; Средний миньон, с паттерном — Высший; +1 R за каждый доп. паттерн).</b> Снаряжение: Вокс-бусина.</p>"
      + "<p><b>7 паттернов (через Перепрошивку):</b> Димаксион Прокцион (следопыт Unnatural Senses 30), Пушечная Гончая (2 бортовых ствола BS 40), Жёсткий Кибер-Мастиф (Некромунда, Machine 6, Razor Sharp +4 Dmg), R-VR (автопопадание Свободной атакой, +30 против Вольта), Паттерн Сириус (Укус +6 Dmg Felling 2), Паттерн Буллпап (маг-лапы, Shocking/двойной Tearing), Обросший (Unn S 4, Unn T 2).</p>"
  }, [
    voxBead(),
    machine(4), sizeTr(-1),
    tr("Dark Sight", "Зрение в темноте."),
    tr("Deadly Natural Weapons (4, Укус, Когти)", "Смертоносное природное оружие: Pen 4 и Reinforced.", {}, 4),
    tr("Quadruped (0)", "Четвероногое (SPD 6/12/18/36).", {}, 0),
    tr("Послушный Пёс", "Беспрекословно исполняет заложенные команды хозяина, вплоть до прицельных укусов."),
    tal("Chokehold"), tal("Fearless"), tal(["Heightened Senses (Smell)", "Heightened Senses"]), tal("Pounce"), tal("Sure Strike"),
    wp("Bite / Укус Кибер-Мастифа", { class: "melee", range: 1, damage: "1d10+8", damageType: "rending", pen: 4, balance: 0, props: ["reinforced", "tearing"] }),
    wp("Claws / Когти Кибер-Мастифа", { class: "melee", range: 1, damage: "1d10+8", damageType: "rending", pen: 4, balance: 0, props: ["reinforced"] })
  ]),

  // ══════════════════════════════════════════════════════════════════════════
  //  2. СЕРВОЧЕРЕПА И ХЕРУВИМЫ (2 профиля)
  // ══════════════════════════════════════════════════════════════════════════

  npc("Servo-Skull / Сервочереп", F_SKUL, "servo-skull", {
    size: -2,
    characteristics: CH({ ws: 15, bs: 15, s: 10, t: 20, ag: 30, int: 15, per: 30, wp: 10, fel: 1, inf: 0 }),
    wounds: { value: 4, max: 4, critical: 0, firstAidUsed: false },
    skills: SK({ awareness: "trained", dodge: "knows", stealth: "trained" }),
    notes: "<p><b>Парящий дрон-фамильяр из человеческого черепа (R: 0).</b> Снаряжение: Вокс-бусина.</p>"
      + "<p><b>Сервочереп:</b> нет торса и ног, иммунен к удушью; 1 «рука» под встроенный пистолет/комп. винтовку/нож или одноручный инструмент (+15 на тесты с ним, нельзя выбить); лёгкие мехатендрилы носят предметы Размера ≤ −2.</p>"
      + "<p><b>Модификации:</b> Усилитель Гнева (R2, Генератор Бета-Волн), Корпус Мимир (R4, Psyker 3, 4 психосилы, 1 ОД/ход до 4 ОД), Маяк Доминатор (R2 / Железные Руки R1, 5 кг Ауспекс + Awareness+30), Нуль Сервочереп (R4 / Инквизиция R3, Пария Сестры Тишины), Многопрофильность (+1 «рука», +1 R).</p>"
  }, [
    voxBead(),
    machine(2), sizeTr(-2),
    tr("Hoverer (4)", "Антигравитационное парение (SPD 8/16/24/48).", {}, 4),
    tr("Сервочереп", "Нет торса/ног; 1 встроенный слот (+15 на тесты с ним); лёгкие мехатендрилы (Размер ≤ −2)."),
    tal("Fearless")
  ]),

  npc("Cherub / Херувим", F_SKUL, "cherub", {
    size: -1,
    characteristics: CH({ ws: 10, bs: 10, s: 16, t: 20, ag: 28, int: 16, per: 27, wp: 10, fel: 10, inf: 0 }),
    wounds: { value: 4, max: 4, critical: 0, firstAidUsed: false },
    skills: SK({ awareness: "veteran", stealth: "veteran" }),
    notes: "<p><b>Биоскульптурный крылатый фамильяр (R: 2).</b> Знания: 2 C.L+10, 2 Trade+20. Снаряжение: Вокс-бусина.</p>"
      + "<p><b>Запрограммированные Инстинкты:</b> не атакует без прямого приказа; убегает при ранении или испуге; без приказов садится повыше и наблюдает. +40 сопротивление Демонической одержимости (−20 демону).</p>"
      + "<p><b>Варианты:</b> Орда (Swarm 5, Раны 20, ×5 Поглощение, Size 1, Deadly Natural Weapons 1 Крылья), Нефилим (R3; 20 на 1d20 при создании), Истинный Нефилим (R4; все статы +5, I=40, 2 Mastery, обширные знания).</p>"
  }, [
    voxBead(),
    tr("Cherub / Херувим", "Херувим сопротивляется демонической одержимости с бонусом +40, демон получает штраф −20. Параметры модели уже учитывают Машину, Полёт, Размер, навыки и раны."),
    machine(2), sizeTr(-1),
    tr("Flyer (5)", "Крылья и гравитационный генератор (Flyer 5).", { flyer: 5 }, 5),
    tr("Запрограммированные Инстинкты", "Не вступает в бой без приказа; при ранении бежит; +40 против Демонической одержимости."),
    tal("Fearless")
  ]),

  // ══════════════════════════════════════════════════════════════════════════
  //  3. МАШИНЫ ХАОСА (4 профиля)
  // ══════════════════════════════════════════════════════════════════════════

  npc("Schismatical (Possessed Tech-Priest) / Схизматикал (Одержимый Техножрец)", F_CHAO, "", {
    alignment: "heretic", size: 0, isTechpriest: true,
    characteristics: CH({ ws: 40, bs: 40, s: 39, t: 52, ag: 31, int: 58, per: 33, wp: 36, fel: 25, inf: 0 }),
    wounds: { value: 12, max: 12, critical: 0, firstAidUsed: false },
    skills: SK({
      athletics: "trained", awareness: "trained", dodge: "knows",
      logic: "veteran", parry: "knows", techUse: "veteran"
    }),
    groupSkills: { forbiddenLore: [specialty("Механикум", "trained")],
      linguistics: [specialty("Низкий Готик", "knows"), specialty("Бинарный Кант", "trained")] },
    notes: "<p><b>Одержимый инфовирусом техножрец / Схизматикал Глубоких Инфогробниц (инфопланшет с вирусом R: 4).</b></p>"
      + "<p><b>Машинное Заражение:</b> в начале хода Своб. действием тест I−10 — за 1d10 раундов обращает машинного духа когитатора в отголосок; простые механизмы в 10 м (1 за Успех) переходят под контроль сразу. Против аугментированных: встречные I+0 vs I+0 до 4 Успехов → полный контроль над всей кибернетикой жертвы. Полным действием отделяет отголосок на когитаторе в нового Схизматикала.</p>"
      + "<p><b>Информационный Паразит:</b> урон в мех. зоны бьёт обоих; при смерти тела переселяется в заражённый когитатор в I.b×10 м (либо тест I+30 с накоп. −10/сутки чтобы пережить смерть; гибнет окончательно в ЭМИ / ауре дискорданта [1d10 непогл./ход] / без когитаторов). Без оболочки: Incorporeal, Parasite (до I.b×5 целей, броня = инфоограждение), Fear (1) против техножрецов/скитариев. Изгнание: Tech-Use vs Tech-Use раз в max(1, I.b(вируса)−I.b) ч; литании Гнева (S.L Imperial Creed(I)−20 в 50 м) наносят 1 непогл. урон за Успех.</p>"
      + "<p><b>Боевой бонус:</b> +5 Dmg и +5 Pen к первой атаке в раунд из плазменного, мельта и экзотического оружия (кроме ручн. огнемёта и грав-оружия). <b>Супермассив:</b> Раны 40, статы +10, I ещё +12, Unnatural I (8), деление Я на I.b частей.</p>"
  }, [
    tr("Mechanicum Implants / Импланты Механикум", "Полный набор базовых имплантов Механикум."),
    tr("Машинное Заражение", "Заражение когитаторов (I−10, 1d10 раундов), контроль механизмов в 10 м (1/Успех), захват чужой кибернетики (4 Успеха I vs I)."),
    tr("Информационный Паразит", "Переселение в заражённые когитаторы; Incorporeal/Parasite в Ноосфере; уязвим к ЭМИ, дискордантам и литаниям Гнева."),
    tal("Ambidextrous"), tal("Analytical Eye"), tal("Binary Dominion"), tal("Calculus Logi"),
    tal("Combat Formation"), tal("Deadeye Shot"), tal("Die Hard"), tal("Fearless"),
    tal("Igniter"), tal("Iron Jaw"), tal("Mechadendrite Use"),
    tal("Shocker"), tal("Slow Shift"), tal("Sparks"), tal("Takedown"),
    tal("Total Recall"), tal("Weapon-Tech"), tal("Workaholic"),
    arm("Vulcanized Cloak / Вулканизированный Плащ", 4, { armorType: "flak", weight: 3, properties: ["cloak", "open", "soft"] }),
    wp("Omnissiah Axe / Топор Омниссии", { class: "melee", weaponType: "power", range: 5, damage: "2d10+9", damageType: "energy", pen: 6, balance: -1, props: ["imprecise", "powerField"] }),
    wp("Arc Pistol / Дуговой Пистолет", { class: "pistol", weaponType: "exotic", range: 30, rof: [1, 0, 0], damage: "1d10+9", damageType: "energy", pen: 4, clip: 20, reload: "2", props: [{ key: "arc", rating: 9, rating2: 2 }, { key: "haywire", rating: 0 }, "imprecise"], special: "+5 Dmg и +5 Pen к первой атаке в раунд (Weapon-Tech / профиль Схизматикала)." }),
    wp("Phosphor Blast Pistol / Фосфорный Бласт-Пистолет", { class: "pistol", weaponType: "exotic", range: 30, rof: [1, 0, 0], damage: "2d10+3", damageType: "energy", pen: 5, clip: 6, reload: "1", equipped: false, props: ["combi", { key: "blinding", rating: 0 }, { key: "flame", rating: 0 }, "hefty", "imprecise", "reliable"] }),
    wp("Arc Rifle / Дуговая Винтовка", { class: "basic", weaponType: "exotic", range: 100, rof: [1, 3, 0], damage: "1d10+9", damageType: "energy", pen: 4, clip: 30, reload: "2", equipped: false, props: [{ key: "arc", rating: 9, rating2: 2 }, { key: "haywire", rating: 0 }, "imprecise"] })
  ]),

  npc("Goleph / Голеф", F_CHAO, "goleph", {
    alignment: "heretic", size: 0,
    characteristics: CH({ ws: 55, bs: 45, s: 40, t: 55, ag: 50, int: 40, per: 50, wp: 45, fel: 15, inf: 0 }),
    wounds: { value: 20, max: 20, critical: 0, firstAidUsed: false },
    skills: SK({
      acrobatics: "master", athletics: "trained", awareness: "master",
      dodge: "expert", parry: "master", stealth: "master"
    }),
    notes: "<p><b>Коварный кибер-убийца из ТЭТ (Превосходящий миньон, R: 4; R: 3 с Good Reputation Голефские Техноеретики).</b></p>"
      + "<p><b>Убийца из ТЭТ:</b> не подчиняется техночудесам — контролируется только своим Голефическим Ключом (исполняет приказы по букве, ищет лазейки). Снижает интенсивность Haywire на −4 (2 строки вверх). Вход/выход из Ярости Своб. действием без штрафа выбора целей. Sonar Sense на 100 м + тепловидение. Быстрые и Молниеносные атаки могут быть Избирательными, с каждой руки, с Натиска или Полной Атаки. Все тесты обнаружения Голефа (вкл. ауспекс) −30. Удар по неподозревающей цели: +1d10 Dmg и +3 Pen (со спины — ещё +1d10 Dmg и +5 Pen!). Обе руки заменены Мечами Голефа.</p>"
  }, [
    machine(6),
    unnat("ws", 2, "Ближний Бой"), unnat("bs", 2, "Дальний Бой"),
    unnat("s", 2, "Сила"), unnat("t", 2, "Стойкость"), unnat("ag", 4, "Ловкость"),
    tr("Blind", "Ориентируется исключительно через улучшенный Sonar Sense (100 м + тепло)."),
    tr("Brutal Charge (6)", "+6 к урону с Натиска.", {}, 6),
    tr("Nimble (10)", "Атакующим по Голефу −10 к попаданию.", {}, 10),
    tr("Sonar Sense (100 м + тепло)", "Эхолокация и термозрение на 100 м."),
    tr("Убийца из Темной Эры Технологий", "Иммунен к техно-контролю без Ключа; −4 Haywire; −30 на обнаружение; Избирательные Swift/Lightning с обеих рук; +1d10/+3 Pen из скрытности (+ещё +1d10/+5 Pen со спины)."),
    ...[
      "Assassin Strike", "Battle Rage", "Berserk Charge", "Blade Reader", "Blade Shield", "Blademaster",
      "Cleave", "Combat Master", "Counter Attack", "Counterfeint", "Crushing Blow", "Deflect Shot",
      "False Advance", "Final Push", "Flip", "Frenzy", "Furious Assault", "Hard Target", "High Guard",
      "Iron Jaw", "Jumper", "Leap Up", "Lightning Attack", "Lightning Reflexes", "Mental Rage",
      "Paranoia", "Pirouette", "Precise Blow", "Preternatural Speed", "Rapid Reaction", "Reaper",
      "Reckless Charge", "Reprise", "Slip Away", "Speed Awareness", "Sprint", "Steady Footwork",
      "Step Aside", "Sure Strike", "Swift Attack", "Two Weapon Wielder", "Whirlwind of Death"
    ].map(t => tal(t)),
    wp("Goleph Sword / Меч Голефа", { class: "melee", weaponType: "power", range: 4, damage: "1d10+16", damageType: "energy", pen: 7, balance: 1, props: [{ key: "extreme", rating: 9 }, "powerField", { key: "proven", rating: 3 }] }),
    wp("Goleph Sword (Repulsor Throw) / Меч Голефа (Грав-бросок)", { class: "pistol", weaponType: "power", range: 30, rof: [1, 2, 0], damage: "1d10+9", damageType: "energy", pen: 7, clip: 0, reload: "–", props: [{ key: "extreme", rating: 9 }, "powerField"], special: "Бесшумный выстрел без вспышки: клинок летит на грав-репульсорах и возвращается в руку." })
  ]),

  npc("False Man / Ложный Человек", F_CHAO, "false-man", {
    alignment: "heretic", size: 0, isTechpriest: true,
    cognition: { value: 4, max: 4, regen: 2 },
    energy: { value: 4, max: 4 },
    characteristics: CH({ ws: 30, bs: 30, s: 40, t: 50, ag: 30, int: 35, per: 35, wp: 35, fel: 15, inf: 0 }),
    wounds: { value: 15, max: 15, critical: 0, firstAidUsed: false },
    skills: SK({ awareness: "trained", logic: "trained", techUse: "trained" }),
    notes: "<p><b>Техноересь Силика Анимус — машина под личиной техножреца (Средний/Высший/Превосходящий миньон).</b> Знания: 4 C.L+10, 3 F.L+10, 4 S.L+10, 4 Trade+10, Low Gothic+0, Binary Cant+10.</p>"
      + "<p><b>Ложный Человек:</b> стартует с 6 техночудесами любой Школы кроме Аниматеургии (обычно Мотивотеургия) и собственным Железом (работает только в телах других Ложных Людей). Снаряжение: Вокс-бусина, до 8 бионики/кибернетики, до 6 инструментов.</p>"
  }, [
    machine(2),
    tr("Deadly Natural Weapons (4, Когти)", "Смертоносные когти (Pen 4, Reinforced).", {}, 4),
    tr("Mechanicum Implants / Импланты Механикум", "Имитирует полный комплект имплантов Механикум."),
    tr("Ложный Человек", "Осознавшая себя машина; владеет 6 техночудесами (кроме Аниматеургии)."),
    tal("Binary Dominion"), tal("Calculus Logi"), tal("Mechadendrite Use"),
    arm("Vulcanized Cloak / Вулканизированный Плащ", 4, { armorType: "flak", weight: 3, properties: ["cloak", "open", "soft"] }),
    wp("Claws / Когти Ложного Человека", { class: "melee", range: 1, damage: "1d10+8", damageType: "rending", pen: 4, balance: 0, props: ["reinforced"] })
  ]),

  npc("Logos Daemonis / Логос Демонис", F_CHAO, "logos-daemonis", {
    alignment: "heretic", size: 1,
    characteristics: CH({ ws: 45, bs: 45, s: 55, t: 40, ag: 40, int: 45, per: 45, wp: 40, fel: 25, inf: 0 }),
    wounds: { value: 30, max: 30, critical: 0, firstAidUsed: false },
    skills: SK({ logic: "trained", techUse: "trained" }),
    notes: "<p><b>Демонический геометрический механизм-призыватель.</b> Наследует навыки, таланты и более высокие WS/BS/A/I/P/W/F вселённого Демона (кроме Unnatural S, T, A).</p>"
      + "<p><b>Сонм Света Варпа:</b> получаемые рядом очки Безумия или Порчи +2. В начале каждого хода бросок 1d10: на числе бога (5 Фурия, 6 Слаанеш, 7 Нургл, 8 Кхорн, 9 Тзинч, 10 Катарт) воспламеняется всё горючее в 20 м. Каждый раунд все в радиусе W.b (кроме исключений) проходят тест против Одержимости (W 40 демона): успех = иммунитет на 1 день, провал = вселение Низшего демона! Собирает до 5 тел жертв в качестве «теларук» (без трупов бьёт профилем демона).</p>"
  }, [
    machine(4), daemonic(3), sizeTr(1), unnat("s", 4, "Сила"),
    tr("Deadly Natural Weapons (2, Кулаки)", "Кулаки-теларуки с Flame и Reinforced.", {}, 2),
    tr("Сонм Света Варпа", "+2 к Безумию/Порче; 1d10 на числе бога → поджог в 20 м; аура Одержимости (радиус W.b, W 40)."),
    wp("Fists / Теларуки Логос Демониса", { class: "melee", range: 1, damage: "1d10+11", damageType: "rending", pen: 2, balance: 0, props: [{ key: "flame", rating: 0 }, "reinforced"] })
  ]),

  // ══════════════════════════════════════════════════════════════════════════
  //  4. МАШИНЫ САМЕХА (5 профилей)
  // ══════════════════════════════════════════════════════════════════════════

  npc("Simuloptera / Симулоптера", F_SAME, "simuloptera", {
    alignment: "heretic", size: 2,
    characteristics: CH({ ws: 40, bs: 45, s: 60, t: 70, ag: 50, int: 45, per: 50, wp: 50, fel: 25, inf: 0 }),
    wounds: { value: 50, max: 50, critical: 0, firstAidUsed: false },
    skills: SK({
      acrobatics: "trained", athletics: "trained", awareness: "trained",
      dodge: "expert", logic: "trained", parry: "expert", techUse: "trained"
    }),
    notes: "<p><b>200-килограммовая колония нанитов-мимиков с Самеха.</b> Навыки: Navigation(Surface)+10, Operate(All)+20, 4 C.L+10, 1 F.L+10, 2 S.L+10, Low Gothic+0. Снаряжение: до 12 инструментов.</p>"
      + "<p><b>Нанитовая Колония:</b> поглощает трупы/остовы (1+Размер раундов; Своб. для Разм. ≤ −3; Полуд. для ≤ −1), забирая память, навыки, таланты и массу. Принимает форму любого существа/техники в пределах ×100 массы (без теплового/электронного следа; распознать: C.L(War)+10 и Awareness(P)−30). Полным действием ассимилирует оружие/механизм (не Орки/Некроны/Демоническое/Руническое/Наследие/Психо/ракеты). В облике техники заменяет весь экипаж и стреляет из всех орудий за одну атаку.</p>"
  }, [
    machine(3), sizeTr(2),
    unnat("s", 6, "Сила"), unnat("t", 6, "Стойкость"), unnat("int", 2, "Интеллект"),
    tr("Auto-Stabilized", "Не получает штрафов незакреплённого оружия."),
    tr("Dark Sight", "Зрение в темноте."),
    tr("Deadly Natural Weapons (2, Щупальце)", "Смертоносное нанитовое щупальце.", {}, 2),
    tr("From Beyond", "Иммунитет к Страху, Подавлению, Безумию и ментальным психосилам."),
    tr("Regeneration (5)", "Нанитовое самовосстановление: 5 Ран/ход.", {}, 5),
    tr("Sturdy", "+20 против опрокидывания и захвата."),
    tr("Swarm (4)", "Природа нанитового роя.", {}, 4),
    tr("Нанитовая Колония", "Поглощение памяти и массы; мимикрия существ и техники без следа; ассимиляция оружия; замена всего экипажа в форме техники."),
    tal("Ambidextrous"), tal("Analytical Eye"), tal("Combat Master"), tal("Deadeye Shot"),
    tal("Fearless"), tal("Iron Jaw"), tal("Total Recall"),
    wp("Simuloptera Tentacle / Щупальце Симулоптеры", { class: "melee", range: 7, damage: "1d10+14", damageType: "rending", pen: 6, balance: -2, props: ["flexible", "reinforced"] })
  ]),

  npc("Irradial Cogitator / Иррадиальный Когитатор", F_SAME, "irradial-cogitator", {
    alignment: "heretic", size: 3,
    characteristics: CH({ ws: 60, bs: 60, s: 0, t: 0, ag: 0, int: 80, per: 60, wp: 80, fel: 50, inf: 50 }),
    wounds: { value: 35, max: 35, critical: 0, firstAidUsed: false },
    skills: SK({
      awareness: "master", charm: "expert", command: "expert", deceive: "expert",
      interrogate: "master", intimidate: "expert", logic: "master",
      scrutiny: "expert", security: "expert", techUse: "master"
    }),
    notes: "<p><b>Демонический когитатор-божество из Аномалии Хадекс (Размер 3, T.b 5 / Погл. 15, Очки Бесчестия = Inf.b).</b> Знания: C.L(Все)+20, S.L(Все)+20, Trade(Все)+20, 6 F.L+30, 5 L.+20, Navigation(All)+10, Operate(All)+20. Берёт таланты одного Низшего демона или Герольда.</p>"
      + "<p><b>Демонический Когитатор:</b> одновременно управляет до I.b (24) механизмами с загруженной нейронной матрицей в пределах звёздной системы (передаёт им свои I, P, W, F, навыки, таланты и лучший WS/BS). При входе техники в Ноосфере в радиус I.b (24) м: тест Security(I)−30 vs Инфоограждение/Tech-Use+20 → прямой контроль на I.b (24) ч (можно захватывать сразу несколько имплантов/компонентов, −1 ч за каждый до мин. 1 ч).</p>"
  }, [
    machine(10), daemonic(5), fear(3), sizeTr(3),
    unnat("int", 16, "Интеллект"), unnat("per", 8, "Восприятие"),
    unnat("wp", 4, "Сила Воли"), unnat("fel", 4, "Общительность"),
    tr("Daemonic Presence (30/30)", "Угнетающая демоническая аура.", {}, 30),
    tr("Dark Sight", "Зрение в темноте."),
    tr("From Beyond", "Иммунитет к Страху, Подавлению и Безумию."),
    tr("Stuff of Nightmares", "Игнорирует кровотечение, оглушение и большинство критических травм."),
    tr("Демонический Когитатор", "Удалённый контроль до I.b устройств в системе; взлом техники в I.b м (Security−30) на I.b часов."),
    tal("Combat Formation")
  ]),

  npc("Samech Redemption Servitor / Самехский Сервитор Искупления", F_SAME, "samech-redemption-servitor", {
    alignment: "heretic", size: 0,
    characteristics: CH({ ws: 40, bs: 45, s: 50, t: 48, ag: 55, int: 15, per: 40, wp: 10, fel: 10, inf: 0 }),
    wounds: { value: 25, max: 25, critical: 0, firstAidUsed: false },
    skills: {
      ...SK({ acrobatics: "trained", athletics: "trained", awareness: "knows", stealth: "knows" }),
      techUse: { rank: "veteran", char: "per", cost: 0, total: 60 }
    },
    groupSkills: { trade: ["Археолог", "Бронник", "Оружейник"].map(n => specialty(n, "veteran", "per")) },
    notes: "<p><b>Автономный сборщик технологий Самеха (R: 4 вне Иерихона / R: 3 в Иерихоне / R: 2 с Самеха).</b> Tech-Use+20 и Trade(Archaeologist, Armourer, Weaponsmith)+20 используют P вместо I (порог 60). Встроенные Good.Q руки/вездеходные ноги, Best.Q черепная и Good.Q подкожная броня (+2), печь плоти, серво-рука, до 4 мехадендритов.</p>"
      + "<p><b>Грабители Руин:</b> голова вращается на 360°; авто-успех Трудного ландшафта в городе/свалках; над металлом Своб. действием вкл/выкл Hoverer (5). При Критическом эффекте разваливается, притворяется мёртвым 1 ч, затем восстанавливает тело и оружие из хлама за 1 смену. Перегруженный щит-купол (1–40/10): 15 мин перезапуска ИЛИ немедленно за 1d3 Усталости.</p>"
      + "<p><b>Паттерны:</b> Страж (цепное/силовое в шпинделях), Восстановитель (15 кг ауспекс + Паутинник), Скрытень (Fear 2, ремонт ×4 быстрее).</p>"
  }, [
    servitorBase(),
    machine(4), fear(1), unnat("s", 4, "Сила"), unnat("t", 4, "Стойкость"),
    tr("Subdermal & Cranial Armour (2)", "Подкожная и черепная броня: +2 AP ко всем зонам (итого 6/6/6/6 + T.b 8 = 14/14/16/16).", { armourAll: 2 }, 2),
    tr("Auto-Stabilized", "Считается закреплённым."),
    tr("Dark Sight", "Зрение в темноте."),
    tr("Multiple Arms (4)", "4 конечности.", {}, 4),
    tr("Грабители Руин", "Hoverer (5) над металлом; авто-проход искусственного трудного ландшафта; самосборка за 1 смену после крита; перезапуск щита за 1d3 Усталости."),
    ff("Купольный Щит Сервитора Искупления", 40, "tech", "dome", "Силовой щит 1–40/10 (Т/К). Перезапуск за 15 мин или немедленно за 1d3 Усталости."),
    tal("Ambidextrous"), tal("Fearless"), tal("Iron Jaw"), tal("Stonewall"),
    tal("Tireless"), tal("True Grit"), tal("Two Weapon Wielder"),
    wp("Climbing Spindles / Шпиндели для Карабканья", { class: "melee", range: 2, damage: "1d10+12", damageType: "rending", pen: 4, balance: -2, special: "+40 на все тесты Карабканья; Своб. действием намертво закрепиться (без Движения/Уворота); вынуть за Полудействие." }),
    wp("Servo-Arm / Серво-Рука Искупления", { class: "melee", range: 5, damage: "2d10+14", damageType: "impact", pen: 0, balance: -2, props: ["imprecise", "primitive", "reinforced"] }),
    wp("Plasma Cutters / Плазменные Резаки", { class: "pistol", weaponType: "plasma", range: 10, rof: [1, 2, 0], damage: "1d10+8", damageType: "energy", pen: 8, clip: 0, reload: "–", props: ["overheats", "twinLinked"], special: "Бесконечный заряд (∞); режет 1 м металла (до 15 мм) за Ход." }),
    wp("Techxorcism Cannon / Технорцистская Пушка", { class: "heavy", weaponType: "exotic", range: 60, rof: [1, 0, 0], damage: "2d10+6", damageType: "energy", pen: 99, clip: 0, reload: "–", props: [{ key: "blast", rating: 1 }, { key: "haywire", rating: 1 }, "recharge", "shocking"], special: "Pen ∞, Clip ∞. Урон ТОЛЬКО по целям с Machine или технике; цели с бионикой/кибернетикой получают −20 против Shocking." })
  ]),

  npc("Slinnar War Machine / Военная Машина Слиннара", F_SAME, "slinnar-war-machine", {
    alignment: "heretic", size: 1,
    characteristics: CH({ ws: 45, bs: 45, s: 50, t: 50, ag: 50, int: 30, per: 35, wp: 30, fel: 30, inf: 0 }),
    wounds: { value: 30, max: 30, critical: 0, firstAidUsed: false },
    skills: SK({ acrobatics: "trained", athletics: "trained", awareness: "trained" }),
    notes: "<p><b>Плазменный конструкт с вселённой человеческой душой (R: 5 / R: 4 Иерихон / R: 3 Самех).</b> Нет физической головы (атаки в голову/глаза/шею промахиваются, кроме психосил и техночудес; AP –/9/9/9, Погл. –/18/18/18).</p>"
      + "<p><b>Оболочка Погибающей Воли:</b> сохраняет память/навыки/таланты души; каждый год немодифицируемый W+0 или 1d5+1 перм. урона W (на 0 W живёт ещё 1d10 лет).</p>"
      + "<p><b>Пария (Полудействие/ход):</b> полный иммунитет к варпу, ритуалам и прямым психосилам (кроме Непрямых), невидима в варпе, пока тратит Полудействие каждый ход.</p>"
      + "<p><b>Солнечное Ядро:</b> удерживающие в Борьбе и бьющие в Rng 0–1 получают неизбегаемые 2d10 E, Pen ∞, Flame (2d10). Иммунитет к E(Fl) и Горению; прямой прочий E урон ÷2 (иммунитет к Blast/Spray E). При получении E урона авто-активирует Regeneration (3). При t ≥ 30°C или в огне получает Nimble (10). Снаряжение: Вокс-бусина, Шипы на броне.</p>"
  }, [
    machine(9), sizeTr(1), unnat("s", 4, "Сила"), unnat("t", 4, "Стойкость"),
    tr("Dark Sight", "Зрение в темноте."),
    tr("Regeneration (3)", "Работает несмотря на Machine; авто-активация при получении E урона.", {}, 3),
    tr("Stuff of Nightmares", "Игнорирует большинство критических эффектов."),
    tr("Undying", "Иммунитет к ядам, болезням, удушью, вакууму."),
    tr("Солнечное Ядро и Пария", "Нет головы; Пария за Полудействие/ход; аура 2d10 E Pen ∞ Flame в Борьбе и Rng 0–1; иммунитет к огню; E урон ÷2; Nimble (10) в жаре/огне."),
    tal("Ambidextrous"), tal("Fearless"), tal("Furious Assault"), tal("Iron Jaw"),
    tal("Leap Up"), tal("Rapid Reaction"), tal("Stonewall"), tal("Swift Attack"),
    tal("Target Selection"), tal("Tireless"), tal("True Grit"), tal("Two Weapon Wielder"),
    wp("Plasma Scythe / Плазменная Коса Слиннара", { class: "melee", weaponType: "power", range: 4, damage: "2d10+17", damageType: "energy", pen: 10, balance: 0, props: [{ key: "devastating", rating: 2 }, { key: "extreme", rating: 9 }, { key: "felling", rating: 4 }, { key: "flame", rating: 0 }, "powerField"], special: "Интегрированная рука (+15 на тесты); работает пока пылает Солнечное Ядро." }),
    wp("Integrated Plasma Cannon / Интегрированная Плазменная Пушка Слиннара", { class: "heavy", weaponType: "plasma", range: 150, rof: [1, 0, 0], damage: "3d10+16", damageType: "energy", pen: 16, clip: 0, reload: "–", props: [{ key: "devastating", rating: 5 }], special: "Интегрированная рука (+15); Clip ∞. При попадании может потратить 1d10 Dmg и 1 Успех для цепной атаки по цели в 2 м или в 5 м за спиной жертвы." })
  ]),

  npc("Spire Slayer / Убийца Шпилей", F_SAME, "spire-slayer", {
    alignment: "heretic", size: 0,
    characteristics: CH({ ws: 70, bs: 25, s: 60, t: 50, ag: 65, int: 50, per: 50, wp: 50, fel: 15, inf: 0 }),
    wounds: { value: 80, max: 80, critical: 0, firstAidUsed: false },
    skills: SK({
      acrobatics: "expert", athletics: "expert", awareness: "expert",
      dodge: "expert", security: "trained", techUse: "trained"
    }),
    notes: "<p><b>Одушевлённое оружие планетарного геноцида мастеров Самеха (нельзя реквизировать; заказ при Good Reputation Маги Самеха + Lord of War).</b> Адамантиевая Оболочка 9 + Machine 4 + T.b 10 (5+5 Daemonic) = Погл. 23/23/23/23; Сдвоенный щит 1–40/10.</p>"
      + "<p><b>Оболочка:</b> вселяется Возвышенный Низший Демон, Герольд или Высший Демон (объединяет таланты/навыки/психосилы, берёт высшие WS/BS/I/P/W/F без Unnatural).</p>"
      + "<p><b>Трёхфазовость:</b> (1) <i>Поиск</i> — авто-обнаружение жизни на планете; квота W.b×5 млн жертв (псайкер = 100 тыс. × бPR); +30 к пси-чутью против него за каждый миллион. (2) <i>Катастрофа</i> — все статы +20, слияние трейтов демона, +6 ОД, безлимит атак/Swift/Lightning и Реакций, Touched by Fate (10), все атаки +1d10 Dmg и Mighty, Завеса +2 в Cor.b км, Возвышенный → Герольд +3000 XP, планетарный ритуал Бога (Неделимый / 66д Слаанеш / 77д Нургл / 88д Кхорн / 99д Тзинч). (3) <i>Угасание</i> — превращает истреблённый улей в свой всевидящий домен.</p>"
  }, [
    machine(4), daemonic(5), unnat("s", 4, "Сила"), unnat("ag", 6, "Ловкость"),
    tr("Dark Sight", "Зрение в темноте."),
    tr("Flyer (12)", "Полёт со скоростью 12 (SPD 12/36/144/144).", { flyer: 12 }, 12),
    tr("From Beyond", "Иммунитет к Страху, Подавлению, Безумию."),
    tr("Multiple Arms (4)", "4 конечности.", {}, 4),
    tr("Stuff of Nightmares", "Демоническая стойкость к критам."),
    tr("Трёхфазовость (Поиск / Катастрофа / Угасание)", "Полный цикл апокалиптического пробуждения Убийцы Шпилей (см. Заметки)."),
    arm("Adamantine Shell / Адамантиевая Оболочка", 9, { armorType: "power", weight: 0, properties: ["hard", "sealed"] }),
    ff("Сдвоенный Силовой Щит Убийцы Шпилей", 40, "tech", "dome", "1–40/10 (Т/К). Два смешанных щита: при перегрузке первого сразу включается второй; каждый перезапускается за 15 мин или 1d3 Усталости."),
    ...[
      "Ambidextrous", "Assassin Strike", "Combat Master", "Crushing Blow", "Fearless",
      "Furious Assault", "Hard Target", "Iron Jaw", "Leap Up", "Lightning Attack",
      "Preternatural Speed", "Rapid Reaction", "Speed Awareness", "Sprint", "Step Aside",
      "Stonewall", "Swift Attack", "Target Selection", "Tireless", "True Grit", "Two Weapon Wielder"
    ].map(t => tal(t)),
    wp("Empyrean-Forged Pinions / Эмпирические Крылья", { class: "melee", weaponType: "exotic", range: 4, damage: "1d10+14", damageType: "rending", pen: 4, balance: 1, props: ["warpWeapon"] })
  ]),

  // ══════════════════════════════════════════════════════════════════════════
  //  5. ПРОФИЛИ НЕКРОМУНДЫ (6 профилей + Санкционат в vehicles)
  // ══════════════════════════════════════════════════════════════════════════

  npc("Techmite / Техмит", F_NECR, "techmite", {
    size: -1,
    characteristics: CH({ ws: 30, bs: 30, s: 35, t: 35, ag: 35, int: 35, per: 35, wp: 10, fel: 10, inf: 0 }),
    wounds: { value: 10, max: 10, critical: 0, firstAidUsed: false },
    skills: SK({ athletics: "trained", acrobatics: "knows", awareness: "trained", logic: "knows", techUse: "knows" }),
    groupSkills: { commonLore: [specialty("Технология", "knows"), specialty("Sumps", "knows")],
      trade: [specialty("Техномат", "veteran")] },
    notes: "<p><b>Дрон-помощник железноголовых скватов Некромунды (R: 3 / Некромунда R: 2 / связи со скватами R: 1).</b> Знания: C.L(Tech, Sumps)+0, Trade(Technomat)+20. Снаряжение: Комби-инструменты.</p>"
      + "<p><b>Шасси (автовейер):</b> двуногое (Sturdy), гусеничное или 4-колёсное (SPD 9). <b>Варианты:</b> Экзоватор (+3 AP, Unnatural S +2, шахтёрский инструмент) или Окули (Hoverer 10, Good.Q ауспекс, +5 A, Dodge+10, Unnatural A 2).</p>"
  }, [
    machine(5), sizeTr(-1), unnat("s", 3, "Сила"),
    tr("Dark Sight", "Зрение в темноте."),
    tr("Шасси Техмита", "Выбор шасси: 2 ноги (Sturdy), гусеницы или 4 колеса (SPD 9)."),
    tal("Ambidextrous"), tal("Jaded"), tal("Workaholic")
  ]),

  npc("Cyber-Ambull / Кибер-Амбулл (WIP в книге)", F_NECR, "", {
    size: 1,
    characteristics: CH({ ws: 40, bs: 25, s: 50, t: 50, ag: 30, int: 45, per: 30, wp: 10, fel: 10, inf: 0 }),
    wounds: { value: 15, max: 15, critical: 0, firstAidUsed: false },
    skills: SK({ athletics: "knows", dodge: "knows" }),
    notes: "<p><b>Кибернетизированный амбулл инженеров-скватов.</b> Тело в вольфрамовой броне, силовые пилы и перфораторы вместо предплечий, генераторы подавления шума, сиденье инженера-сквата на спине и «рогатый» кронштейн под тяжёлый болтер. При гибели или отделении инженера впадает в яростное замешательство.</p>"
      + "<p><i>Примечание ГМу:</i> в исходном документе книги под заголовком Кибер-Амбулла временно продублирована таблица статов Эхиндакса (сохранена 1-в-1 до авторского обновления профиля).</p>"
  }, [
    machine(6), sizeTr(1), unnat("s", 2, "Сила"), unnat("t", 2, "Стойкость"),
    tr("Auto-Stabilized", "Устойчивая платформа под тяжёлое вооружение."),
    tr("Поле подавления шума", "Горнопроходческие работы почти бесшумны; при потере наездника-сквата впадает в ярость."),
    tal("Ambidextrous"), tal("Fearless"), tal("Two Weapon Wielder"),
    wp("Power Saw / Силовые Пилы и Перфораторы", { class: "melee", range: 5, damage: "2d10+14", damageType: "impact", pen: 0, balance: -2, props: ["imprecise", "primitive", "reinforced"] })
  ]),

  npc("Servant of the Silent Ones / Слуга Безмолвных", F_NECR, "servant-silent-ones", {
    size: 1,
    characteristics: CH({ ws: 40, bs: 40, s: 60, t: 50, ag: 50, int: 35, per: 35, wp: 10, fel: 10, inf: 0 }),
    wounds: { value: 25, max: 25, critical: 0, firstAidUsed: false },
    skills: SK({ acrobatics: "expert", athletics: "expert", awareness: "trained", dodge: "trained" }),
    notes: "<p><b>Пластичный змееподобный конструкт Дома Делакью (R: 4 / Некромунда R: 3 / связи с Делакью R: 2).</b> Снаряжение: Вокс-бусина.</p>"
      + "<p><b>Змееподобное:</b> нет рук, но тело считается за 4 руки в Борьбе; протискивается в щели вдвое уже обычного и свободно движется через проходы в ¼ базы. <b>Вопль:</b> звуковая атака (Pen 30), автопопадает в голову (и автопопадает по удерживаемой в Борьбе цели); не действует на существ без мозга и постройки.</p>"
  }, [
    machine(5), sizeTr(1),
    unnat("s", 6, "Сила"), unnat("t", 6, "Стойкость"), unnat("ag", 4, "Ловкость"),
    tr("Bite (6)", "Мощная жужжащая пасть.", {}, 6),
    tr("Brutal Charge (4)", "+4 к урону с Натиска.", {}, 4),
    tr("Crawler", "Свободно перемещается по стенам и потолкам."),
    tr("Deadly Natural Weapons (6, Укус)", "Смертоносный укус (Pen 6, Reinforced).", {}, 6),
    tr("From Beyond", "Иммунитет к Страху, Подавлению, Безумию."),
    tr("Nimble (10)", "Атакующим по Слуге −10 к попаданию.", {}, 10),
    tr("Sturdy", "+20 против опрокидывания."),
    tr("Змееподобное", "Тело = 4 руки в Борьбе; пролезает в вентиляцию и проходы в ¼ базы."),
    tal("Assassin Strike"), tal("Cleave"), tal("Pin Down"), tal("Pounce"), tal("Reaper"), tal("Wrestler"),
    wp("Bite / Укус Слуги Безмолвных", { class: "melee", range: 1, damage: "1d10+18", damageType: "rending", pen: 6, balance: -2, props: ["reinforced", "tearing"] }),
    wp("Shriek / Вопль", { class: "pistol", weaponType: "exotic", range: 10, rof: [1, 2, 0], damage: "1d10+8", damageType: "blast", pen: 30, clip: 0, reload: "–", special: "Звуковая атака, автопопадание в голову (и автопопадание по цели в Борьбе). Существа без мозга и постройки иммунны." })
  ]),

  npc("Cyberarachnid / Киберарахнид", F_NECR, "cyberarachnid", {
    size: 0,
    characteristics: CH({ ws: 45, bs: 1, s: 45, t: 45, ag: 35, int: 25, per: 35, wp: 10, fel: 10, inf: 0 }),
    wounds: { value: 15, max: 15, critical: 0, firstAidUsed: false },
    skills: SK({ athletics: "trained", acrobatics: "knows", awareness: "trained", dodge: "knows", survival: "trained", parry: "knows" }),
    notes: "<p><b>Паукообразный зачистчик вентиляций паттерна Ван Саар (R: 3 / Некромунда R: 2 / Дом Ван Саар R: 1).</b> SPD 10/20/48/48. Снаряжение: Вокс-бусина.</p>"
      + "<p><b>Мастера Вентиляций:</b> авто-успех ориентации в подулье и вентиляциях; использует все 8 конечностей несмотря на P.b.</p>"
  }, [
    machine(4), unnat("s", 2, "Сила"), unnat("t", 2, "Стойкость"), unnat("ag", 2, "Ловкость"),
    tr("Dark Sight", "Зрение в темноте."),
    tr("Deadly Natural Weapons (2, Укус, Когти)", "Смертоносное природное оружие.", {}, 2),
    tr("Multiple Arms (8)", "8 конечностей (может использовать все).", {}, 8),
    tr("Quadruped (0)", "Быстрое многоногое перемещение.", {}, 0),
    tr("Toxic (2)", "Ядовитый укус/когти.", {}, 2),
    tr("Мастера Вентиляций", "Авто-успех ориентации в подулье и шахтах вентиляции."),
    tal("Double Team"), tal(["Heightened Senses (Smell)", "Heightened Senses"]),
    tal("Gatekeeper"), tal("Lightning Reflexes"), tal("Preternatural Speed"),
    wp("Claws / Когти Киберарахнида", { class: "melee", range: 4, damage: "1d10+8", damageType: "rending", pen: 2, balance: 0, props: ["reinforced", "tearing"] }),
    wp("Bite / Укус Киберарахнида", { class: "melee", range: 0, damage: "1d10+8", damageType: "rending", pen: 2, balance: -2, props: ["reinforced", "tearing", "independent"] })
  ]),

  npc("Piscean Spektor / Пискеанский Спектор", F_NECR, "piscean-spektor", {
    size: 0, isPsyker: true,
    psyker: { rating: 5, class: "unbound" },
    characteristics: CH({ ws: 45, bs: 35, s: 50, t: 50, ag: 30, int: 35, per: 35, wp: 50, fel: 15, inf: 0 }),
    wounds: { value: 20, max: 20, critical: 0, firstAidUsed: false },
    skills: SK({
      acrobatics: "trained", athletics: "trained", awareness: "trained", command: "knows",
      dodge: "expert", parry: "expert", psyniscience: "trained", stealth: "trained"
    }),
    notes: "<p><b>Боевой ксено-сервитор-псайкер Дома Делакью с мозгом Пискеанца (R: 4 / Некромунда R: 3 / Делакью R: 2).</b> Знания: Navigation(Surface)+10, 4 C.L+10, F.L(W, D & P)+0, L.(Piscean)+10, 2 Trade+0.</p>"
      + "<p><b>Псайкер (PR 5, Несвязанный):</b> 9 психосил Телекинеза + до 4 из любой фундаментальной/редкой дисциплины. Hoverer (6) — психический (отключается в нуль-зоне). В Мёртвой Зоне (ЭМИ) теряет трейт Psyker и сбрасывает психосилы до выхода.</p>"
      + "<p><b>Телекинетическое Чудовище:</b> первая манифестация в раунд (Mind Over Matter, Atlas, Jump, Lunge, Levitation, Telekine Mantle) на −1 ОД дешевле; Jump + Lunge вместе за 1 Своб. действие; поддержание Levitation и Telekine Mantle не тратит тPR; при Levitation объединяет SPD Hoverer и Flyer.</p>"
  }, [
    machine(6), unnat("s", 4, "Сила"),
    tr("Dark Sight", "Зрение в темноте."),
    tr("Deadly Natural Weapons (4, Щупальца)", "Смертоносные щупальца (Pen 4).", {}, 4),
    tr("From Beyond", "Иммунитет к Страху, Подавлению, Безумию."),
    tr("Hoverer (6)", "Психическое парение (отключается в нуль-зоне).", {}, 6),
    tr("Multiple Arms (4)", "4 щупальца.", {}, 4),
    tr("Psyker (5, Несвязанный)", "9 психосил Телекинеза + 4 из др. дисциплин; отключается в ЭМИ."),
    tr("Телекинетическое Чудовище", "−1 ОД на 1-ю силу из списка Телекинеза; Jump+Lunge за 1 Своб. действие; бесплатное поддержание Levitation и Telekine Mantle."),
    ...[
      "Blade Reader", "Blind Fighting", "Bodyguard", "Catfall", "Cleave", "Combat Master",
      "Die Hard", "Double Team", "Final Push", "Head Guard", "Heightened Senses", "Leap Up",
      "Meditation", "Preternatural Speed", "Psy Rating", "Quick Draw", "Raptor", "Step Aside",
      "Total Recall", "Warp Sense"
    ].map(t => tal(t)),
    wp("Tentacles / Щупальца Пискеанского Спектора", { class: "melee", range: 5, damage: "1d10+13", damageType: "rending", pen: 4, balance: -2, props: ["flexible", "reinforced"] })
  ]),

  npc("Cephalopod Spektor / Цеплаподский Спектор", F_NECR, "cephalopod-spektor", {
    size: 0,
    characteristics: CH({ ws: 50, bs: 10, s: 40, t: 40, ag: 50, int: 30, per: 50, wp: 10, fel: 15, inf: 0 }),
    wounds: { value: 15, max: 15, critical: 0, firstAidUsed: false },
    skills: SK({ acrobatics: "expert", awareness: "expert", dodge: "expert", security: "trained" }),
    notes: "<p><b>Парящий разведывательный дрон-щупальцевид Дома Делакью с клонированной мозговой тканью хозяина (R: 4 / Некромунда R: 3 / Делакью R: 2).</b> Navigation(Surface)+20. Глубокая когнитивная связь с владельцем, многоспектральные окуляры, опутывающие электрощупальца.</p>"
      + "<p><i>Примечание ГМу:</i> в оригинале книги блок особой способности внизу карточки был случайно скопирован от Пискеанского Спектора (у Цеплаподского нет трейта Psyker); боевой профиль, статы, навыки и таланты разведки перенесены точно по книге.</p>"
  }, [
    machine(6),
    tr("Dark Sight", "Зрение в темноте."),
    tr("Deadly Natural Weapons (4, Щупальца)", "Смертоносные щупальца (Pen 4).", {}, 4),
    tr("From Beyond", "Иммунитет к Страху, Подавлению, Безумию."),
    tr("Hoverer (6)", "Грави-подвесы (SPD 5/10/15/30).", {}, 6),
    tr("Multiple Arms (4)", "4 щупальца.", {}, 4),
    tal(["Heightened Senses (Все)", "Heightened Senses"]), tal("Security Detail"), tal("Sentry"),
    wp("Tentacles / Щупальца Цеплаподского Спектора", { class: "melee", range: 5, damage: "1d10+13", damageType: "rending", pen: 4, balance: -2, props: ["flexible", "reinforced"] })
  ]),

  // ══════════════════════════════════════════════════════════════════════════
  //  6. ОСТАЛЬНЫЕ МЕХАНИЗМЫ (3 профиля: Эхиндакс, КОТ, Хроногладиатор)
  // ══════════════════════════════════════════════════════════════════════════

  npc("Echindax / Эхиндакс", F_OTHR, "echindax", {
    size: 1,
    characteristics: CH({ ws: 40, bs: 25, s: 50, t: 50, ag: 30, int: 45, per: 30, wp: 10, fel: 10, inf: 0 }),
    wounds: { value: 15, max: 15, critical: 0, firstAidUsed: false },
    skills: SK({ athletics: "knows", dodge: "knows" }),
    notes: "<p><b>Механический логистический серводрон Адептус Механикус (R: 3).</b> Чисто механическая природа (не биологический сервитор). Знания: C.L(Tech)+10, F.L(Mechanicum)+0, Trade(Technomat)+20, 2 Trade+10. Снаряжение: Вокс-бусина, комби-инструмент.</p>"
      + "<p><b>Выжидание:</b> без приказов бездействует — требует постоянных приказов за Свободное действие или больше.</p>"
  }, [
    machine(6), sizeTr(1), unnat("s", 2, "Сила"), unnat("t", 2, "Стойкость"),
    tr("Auto-Stabilized", "Стабилизированная платформа."),
    tr("Hoverer (8)", "Парящий логистический дрон.", {}, 8),
    tr("Выжидание", "Без приказов (Своб. действие или больше) переходит в режим ожидания."),
    tal("Ambidextrous"), tal("Fearless"), tal("Journeyman"), tal("Two Weapon Wielder"),
    wp("Servo-Arm / Серво-Рука Эхиндакса", { class: "melee", range: 5, damage: "2d10+14", damageType: "impact", pen: 0, balance: -2, props: ["imprecise", "primitive", "reinforced"] })
  ]),

  npc("Cyber-Alter Task Unit (CAT) / Модуль К.О.Т.", F_OTHR, "cat-unit", {
    size: -1,
    characteristics: CH({ ws: 10, bs: 10, s: 10, t: 25, ag: 40, int: 40, per: 40, wp: 10, fel: 5, inf: 0 }),
    wounds: { value: 12, max: 12, critical: 0, firstAidUsed: false },
    skills: SK({ awareness: "trained", dodge: "trained", stealth: "trained", techUse: "trained" }),
    notes: "<p><b>Кибернетический Осведомитель Телеметрический (R: 1).</b> C.L(Tech)+10. Снаряжение: 5 кг ауспекс, вокс-бусина, МИУ.</p>"
      + "<p><b>Дата-Вор:</b> Полным действием тест Security(I)+0 со штрафом от Техноограждения/сложности (обычный когитатор +0, некронский/эльдарский −40) — скачивает данные за 1 минуту на каждые −10 сложности (например, −30 = 3 минуты).</p>"
  }, [
    machine(3), sizeTr(-1), unnat("int", 2, "Интеллект"), unnat("per", 2, "Восприятие"),
    tr("Dark Sight", "Зрение в темноте."),
    tr("Дата-Вор", "Взлом систем (вкл. ксенотех до −40) за Полное действие Security(I) и скачивание данных (1 мин за −10 сложности)."),
    tal("Total Recall"), tal("Unremarkable")
  ]),

  npc("Chrono-Gladiator / Хроногладиатор", F_OTHR, "chrono-gladiator", {
    size: 0,
    characteristics: CH({ ws: 50, bs: 30, s: 40, t: 40, ag: 40, int: 30, per: 30, wp: 30, fel: 35, inf: 0 }),
    wounds: { value: 15, max: 15, critical: 0, firstAidUsed: false },
    skills: SK({ athletics: "trained", acrobatics: "trained", dodge: "trained", parry: "trained" }),
    notes: "<p><b>Киборг-смертник с таймером жизни (R: 3 с кодом продления).</b> 3 C.L+0, 2 Trade+0. Может взять до 2 талантов элитного архетипа Гладиатор. Вооружается 1–2 встроенными руками-оружием + 0–1 ручным оружием/сетями/стрелковым/гранатами. Снаряжение: Good.Q Хим-Инжектор + до 15 доз (Стимм, Шпор, Френзон, Потрошитель, Тиски, Тиресий, Шквал).</p>"
      + "<p><b>Гладиатор (Очки Момента):</b> +1 Момент за попадание в рукопашной/метательном или успешное Избегание; −1 за промах/полученное попадание (макс. A.b без Unn A; сброс после боя). +5 к WS/S/A за очко. Трата 1 очка: +3 Успеха к успешному тесту WS/S/A, перевод провала (не крита) в 1 Успех, замена смертельного крита на Беспомощность, либо игнор Оглушения/Кровотечения/Усталости. При росте Момента за ход: F+0 (+10/очко, +5 за голую зону) как Короткая Команда (без действия) или Запугивание. Непоглощённый урон в зону с AP ≤ 2 от брони делится на 3 (окр.▲).</p>"
      + "<p><b>Таймер Жизни:</b> истечение подрывает взрывчатку в шее/голове/сердце. Продление: код + 5 мин Tech-Use+10 с Комби-Инструментом.</p>"
  }, [
    machine(4), unnat("s", 2, "Сила"), unnat("t", 2, "Стойкость"),
    tr("Gladiator Momentum / Гладиатор (Очки Момента)", "Очки Момента (до A.b): +5 WS/S/A за очко; трата на +3 Успеха / авто-успех / Беспомощность / снятие Оглушения, Кровотечения, Усталости; урон в зоны с AP ≤ 2 делится на 3."),
    tr("Таймер Жизни", "Встроенная взрывчатка с отсчётом времени жизни; продлевается кодом и 5 мин Tech-Use+10 + Комби-Инструмент."),
    tal("Ambidextrous"), tal("Die Hard"), tal("Everything a Weapon"), tal("Fearless"),
    tal("Iron Jaw"), tal("Precise Blow"), tal("Sure Strike"), tal("Two Weapon Wielder"),
    gun(["Power Fist", "Силовой Кулак"], { equipped: true })
  ])
];
