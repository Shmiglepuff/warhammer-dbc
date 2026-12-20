// ════════════════════════════════════════════════════════════════════════
//  Библиотека брони Азуриан (Аэльдари) для компендиума «Броня — DBC».
//  Папка «Азуриане» → «Ячеистая» / «Аспектная».
//  Свойства — строкой `props`, парсятся в массив ключей system.properties
//  (реестр ARMOR_PROPERTIES). Рейтинги/группы/неузнанное — памяткой в special.
//  Вся эльдарская броня считается Силовой (для модификаций/систем) и Ячеистой
//  (в расчёте правил урона/сочленений).
// ════════════════════════════════════════════════════════════════════════

import { applyCatalogOverlay } from "./catalog/apply-catalog.mjs";

// Имя свойства брони → ключ реестра ARMOR_PROPERTIES.
const ARMOR_ALIASES = {
  "Protective": "protective", "Sealed": "sealed", "Void": "void", "Stealthed": "stealthed",
  "Hard": "hard", "Heavy": "heavy", "Cloak": "cloak", "Undersuit": "undersuit",
  "Primitive": "primitive", "Soft": "soft", "Gorget": "gorget", "Open": "open",
  "Aspect": "aspect", "Runes of Protection": "runesOfProtection",
  "Wraithbone Regeneration": "wraithboneRegen", "Special": "special",
  "Conductive": "conductive", "Rods": "rods", "Blinders": "blinders", "Flak": "flak"
};

// Строка свойств брони → { properties:[ключи], notes:[...] }
function parseArmorProps(str) {
  if (!str) return { properties: [], notes: [], ratings: {} };
  const tokens = []; let depth = 0, cur = "";
  for (const ch of str) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === "," && depth === 0) { tokens.push(cur.trim()); cur = ""; }
    else cur += ch;
  }
  if (cur.trim()) tokens.push(cur.trim());

  const properties = [], notes = [], ratings = {};
  for (const tok of tokens) {
    if (!tok) continue;
    const m = tok.match(/^(.*?)\s*\((.*)\)\s*$/);
    let name = tok, rating = null;
    if (m) { name = m[1].trim(); rating = m[2].trim(); }
    const key = ARMOR_ALIASES[name];
    if (!key) { notes.push(tok); continue; }
    if (!properties.includes(key)) properties.push(key);
    if (rating != null) {
      // Числовой рейтинг (Protective 2, Gorget 8, Blinders 120) кладём в
      // машинное поле — раньше он уходил только текстом и ни на что не влиял.
      const n = Number(rating);
      if (Number.isFinite(n) && String(n) === rating.trim()) ratings[key] = n;
      else {
        if (key === "protective" && /^[A-Z]\.b$/i.test(rating.trim())) ratings[key] = rating.trim();
        notes.push(`${name} (${rating})`);
      }
    }
  }
  return { properties, notes, ratings };
}

// Броня. o: {at, ap:[h,b,a,l], ap2, maxA, agP(штраф A), abl(аблативные Раны), unS, size(Размер не ниже), sb(+S), wb(+W), props, wt, av, note}
import { AELDARI_ARSENAL_EXT } from "./aeldari-arsenal-ext.mjs";
import { TOAD_GEAR } from "./toad-extra.mjs";

function A(folder, name, o) {
  const { properties, notes, ratings } = parseArmorProps(o.props || "");
  if (o.note) notes.push(o.note);
  const ap = o.ap || [0, 0, 0, 0];
  return {
    folder, name, type: "armor",
    system: {
      ...(o.book ? { book: o.book } : {}),
      ...(o.desc ? { description: o.desc } : {}),
      armorType: o.at || "mesh",
      // Друкхарийская и эльдарская броня считается по своей таблице Качества (5 уровней).
      drukhari: folder?.[0] === "Друкхари",
      eldar: ["Азуриане", "Арлекины", "Экзодиты", "Иннари", "Корсары", "Аэльдари"].includes(folder?.[0]),
      head: ap[0] || 0, body: ap[1] || 0,
      leftArm: ap[2] || 0, rightArm: ap[2] || 0,
      leftLeg: ap[3] || 0, rightLeg: ap[3] || 0,
      maxAgility: o.maxA ?? 100, strengthBonus: o.sb ?? 0, wpBonus: o.wb ?? 0,
      ...(o.agP ? { agPenalty: o.agP } : {}),
      ...(o.abl ? { ablative: { value: o.abl, max: o.abl } } : {}),
      ...(o.unS ? { unS: o.unS } : {}),
      ...(o.size ? { sizeMin: o.size } : {}),
      quality: "common", availability: o.av ?? 0, weight: o.wt ?? 0,
      properties, propRatings: ratings, special: notes.join(". "),
      // Второй профиль AP: сверхброня терминаторов (атаки с Pen не выше этого
      // уровня режут урон вдвое) или защита задней арки у Мк III (стр. 234-235).
      ...(o.ap2 ? { apSecond: {
        head: o.ap2[0] || 0, body: o.ap2[1] || 0,
        arms: o.ap2[2] || 0, legs: o.ap2[3] || 0,
        kind: o.ap2kind || "super"
      } } : {})
    }
  };
}

const MESH = ["Азуриане", "Ячеистая"];
const ASP  = ["Азуриане", "Аспектная"];
const DARM = ["Друкхари", "Броня"];
const IMP_APRIM  = ["Имперское", "Броня", "Примитивная"];
const IMP_AIMPR  = ["Имперское", "Броня", "Импровизированная"];
const IMP_AFLAK  = ["Имперское", "Броня", "Флак"];
const IMP_ACARA  = ["Имперское", "Броня", "Панцирная"];
const IMP_AMESH  = ["Имперское", "Броня", "Ячеистая"];
const IMP_AOTHER = ["Имперское", "Броня", "Прочая"];
const IMP_APOW   = ["Имперское", "Броня", "Силовая"];
const IMP_AEXO   = ["Имперское", "Броня", "Экзо-Костюм"];
const AST_APOW   = ["Астартес", "Броня", "Силовая"];
const AST_TERM   = ["Астартес", "Броня", "Терминаторская"];
const AST_AEXO   = ["Астартес", "Броня", "Экзо-Костюм"];
const HQ_ARM     = ["Арлекины", "Снаряжение"];

const _AELDARI_ARMOR = [

  // ─────────────────────────── ЯЧЕИСТАЯ ───────────────────────────
  A(MESH, "Эльдарская Рейдерская Броня", { ap:[4,4,4,4], props:"Sealed, Wraithbone Regeneration", wt:2, av:0, note:"Безоружная атака может считаться Best.Q Мононожом; починка +30." }),
  A(MESH, "Броня Стража", { ap:[4,5,4,4], props:"Protective (4), Sealed, Stealthed, Void, Wraithbone Regeneration", wt:3, av:1, note:"Визор, ретинальный дисплей, когитатор; моды Osmotic Life Sustainer, Bio-Monitor; лёгкий ранец." }),
  A(MESH, "Рейнджерская Плетёная Броня", { ap:[4,4,4,4], props:"Aspect (Рейнджеры), Protective (2), Stealthed, Undersuit", wt:2, av:2, note:"Best.Q Хамелеолиновый Плащ, фото-визор, охотничий визор, Best.Q ребризер." }),
  A(MESH, "Эльдарская Пустотная Броня", { ap:[5,5,5,5], props:"Protective (4), Sealed, Stealthed, Void, Wraithbone Regeneration", wt:4, av:2, note:"Ретинальный дисплей, охотничий визор; моды Thermal, Cooler, Osmotic Life Sustainer, Bio-Monitor; в вакууме/слабой гравитации Flyer (12); лёгкий ранец." }),
  A(MESH, "Рунная Броня", { ap:[6,7,6,6], props:"Aspect (Видящие), Protective (6), Runes of Protection, Sealed, Stealthed, Void, Wraithbone Regeneration", wt:3, av:3, note:"Позволяет поддерживать 2 психосилы без траты тPR. AP работает против варп-урона. +2 бPR к Runes of Protection. Усиления поглощения по свойствам оружия (см. справочник). Специализации: Варлока/Духовидца/Провидца/Певца Кости." }),
  A(MESH, "Плащ Теней", { ap:[0,1,1,1], props:"Aspect (Видящие), Cloak, Stealthed, Undersuit", wt:1, av:3, note:"Видящий (Идущий+): до 3 раз/бой Свободным действием — психосила Крепость Туманов (бPR 6, автоуспех). Восстановление: 1 заряд/24 ч или 8 ч медитации (бPR 6)." }),
  A(MESH, "Роба Чемпиона", { ap:[0,1,1,1], props:"Aspect (Видящие), Stealthed, Undersuit", wt:3, av:3, note:"+10 атака, +20 командование. 1 тPR → 2 аблативных AP (психощит, слабеет 1d5+1/раунд)." }),
  A(MESH, "Мантия Смеющегося Бога", { ap:[0,0,0,0], props:"Protective (A.b), Stealthed", wt:0, av:4, note:"AP = A.b−4 по всем зонам. Модификация Autosenses. +2 к максимуму Очков Судьбы; всегда возвращается владельцу." }),
  A(MESH, "Шлем Арасты", { ap:[6,0,0,0], props:"Special", wt:0, av:4, note:"Шлем. Трейт Fear (2/+1). Встраивается в любую броню." }),
  A(MESH, "Броня Провидца", { ap:[2,2,2,2], props:"Aspect (Провидцы/Путевидцы), Protective (4), Runes of Protection, Stealthed", wt:1, av:4, note:"+10 манифестация, +20 сопротивление психосилам/одержимости (×2 против Слаанеш), +10 на Прорицание и ритуалы." }),
  A(MESH, "Броня Эльданеша", { ap:[6,6,6,6], props:"Protective (6), Runes of Protection, Sealed, Stealthed, Void, Wraithbone Regeneration", wt:5, av:4, note:"Как Рунная. В начале хода: до бПР в Runes of Protection → удваивает их." }),
  A(MESH, "Броня Фортуны", { ap:[6,6,6,6], props:"Protective (6), Runes of Protection, Sealed, Stealthed, Void, Wraithbone Regeneration", wt:5, av:4, note:"Как Рунная. Колдовской Щит-Дефлектор 1–10+PR×5/−; можно передать союзнику (себе остаётся 1–25/−)." }),
  A(MESH, "Броня Азуриана", { ap:[5,5,5,5], props:"Protective (6), Runes of Protection, Sealed, Stealthed, Void, Wraithbone Regeneration", wt:5, av:4, note:"Как Рунная. Темпормортис: 5 зарядов (1/час) — взрыв 9 м замедляет врагов на 2 раунда." }),
  A(MESH, "Провидение", { ap:[6,0,0,0], props:"Aspect (Видящие), Runes of Protection, Special", wt:0, av:5, note:"Шлем. Best.Q Стекло Души, Good.Q Призрачный Шлем. Раз/бой — Стазис 3 раунда: неуязвим, психосилы за полудействие + Цикл (6), без лимита." }),
  A(MESH, "Мантия Малан’тай", { ap:[2,2,2,2], props:"Aspect (Видящие), Runes of Protection, Special", wt:0, av:5, note:"Шлем. 4 камня душ + Best.Q Призрачный Шлем. Раз/бой — провидцы из камней манифестируют по 2 психосилы." }),

  // ─────────────────────────── АСПЕКТНАЯ ───────────────────────────
  A(ASP, "Броня Воющей Баньши", { at:"aspect", ap:[6,7,6,6], props:"Aspect (Воющие Баньши), Protective (5), Sealed, Void, Wraithbone Regeneration", wt:5, av:4, note:"Встроенный Шлем Баньши (активация — свободное действие)." }),
  A(ASP, "Броня Варп-Паука", { at:"aspect", ap:[7,8,7,7], maxA:50, wb:5, props:"Aspect (Варп-Пауки), Hard, Protective (7), Sealed, Void, Wraithbone Regeneration", wt:25, av:4, note:"Multiple Arms (+2) с Best.Q Мономечами; +10 на сопротивление психосилам и варп-проявлениям; генератор прыжков варп-пауков." }),
  A(ASP, "Броня Жалящего Скорпиона", { at:"aspect", ap:[7,8,7,7], maxA:70, wb:5, sb:10, props:"Aspect (Жалящие Скорпионы), Hard, Protective (7), Sealed, Stealthed, Void, Wraithbone Regeneration", wt:8, av:4, note:"Good.Q хамелеоновый плащ; встроены мандибластеры." }),
  A(ASP, "Броня Зловещего Мстителя", { at:"aspect", ap:[6,7,6,6], props:"Aspect (Зловещие Мстители), Protective (5), Sealed, Void, Wraithbone Regeneration", wt:6, av:4, note:"Встроенный сигнум-целеуказатель (распространяет прицел на отмеченные цели)." }),
  A(ASP, "Броня Огненного Дракона", { at:"aspect", ap:[7,8,7,7], maxA:70, wb:10, props:"Aspect (Огненные Драконы), Hard, Protective (7), Sealed, Stealthed, Void, Wraithbone Regeneration", wt:15, av:4, note:"AP работает против урона от Огня и удваивается против E(Fl) урона." }),
  A(ASP, "Броня Пикирующего Ястреба", { at:"aspect", ap:[5,6,5,5], props:"Aspect (Пикирующие Ястребы), Protective (5), Sealed, Void, Wraithbone Regeneration", wt:5, av:4, note:"Встроенные спектральные крылья." }),
  A(ASP, "Броня Сияющего Копья", { at:"aspect", ap:[7,8,7,7], maxA:60, wb:10, props:"Aspect (Сияющие Копья), Hard, Protective (7), Sealed, Stealthed, Void, Wraithbone Regeneration", wt:15, av:4, note:"+20 на управление гравициклами." }),
  A(ASP, "Броня Тёмного Жнеца", { at:"aspect", ap:[8,8,8,8], maxA:50, wb:10, sb:10, props:"Aspect (Тёмные Жнецы), Hard, Protective (8), Sealed, Stealthed, Void, Wraithbone Regeneration", wt:25, av:4, note:"Без движения: Auto-Stabilized и Sturdy; дальномер тёмных жнецов." }),
  A(ASP, "Броня Теневого Фантома", { at:"aspect", ap:[7,8,7,7], wb:5, props:"Aspect (Теневые Фантомы), Hard, Protective (7), Sealed, Stealthed, Void, Wraithbone Regeneration", wt:10, av:5, note:"Спектральные крылья и голо-поле R3." }),
  A(ASP, "Броня Экзарха", { at:"aspect", ap:[0,0,0,0], wb:5, props:"Aspect (Экзархи)", wt:0, av:5, note:"+1/+1/+1/+1 AP к носимой аспектной броне. Слияние с душами камня (−30 пока не слился). Считается любой аспектной бронёй." }),
  A(ASP, "Броня Горху", { at:"aspect", ap:[7,8,7,7], wb:15, sb:10, props:"Protective (8), Sealed, Void, Wraithbone Regeneration", wt:10, av:5, note:"Regeneration (7), Undying + таланты; нельзя снять; проклятие забвения навыков (см. справочник)." }),
  A(ASP, "Броня Идранель", { at:"aspect", ap:[6,7,6,6], props:"Aspect (Видящие), Protective (6), Runes of Protection, Sealed, Stealthed, Void, Wraithbone Regeneration", wt:3, av:5, note:"Как Рунная. Психосилы Проблеск и Прекогнитивное Уклонение (PR 8)." }),
  A(ASP, "Три Луны", { at:"aspect", ap:[6,7,6,6], props:"Aspect (Видящие), Protective (6), Runes of Protection, Sealed, Stealthed, Void, Wraithbone Regeneration", wt:4, av:5, note:"Как Рунная. В начале раунда — 1d5 (−1 без Очков Судьбы), выбор эффекта Трёх Лун (благословения/рок)." }),
  A(ASP, "Пластина Стража Душ", { at:"aspect", ap:[0,5,5,5], props:"Protective (5), Sealed, Void, Wraithbone Regeneration", wt:5, av:5, note:"+10 WS/BS на тесты, +10 S/A на атакующие. Снимает форс. «ничью» против Unnatural." }),
  A(ASP, "Шлем Стража Кселльтона", { at:"aspect", ap:[6,0,0,0], props:"Special", wt:0, av:5, note:"Шлем. Психокостяные конструкты в 100 м видят носителя сквозь преграды; Fanatic к нему, ×2 SPD. Берёт свойства носимой брони." }),
  A(ASP, "Призрачный Шлем Алишазиера", { at:"aspect", ap:[6,0,0,0], props:"Runes of Protection, Special", wt:0, av:5, note:"Шлем. Best.Q Призрачный Шлем с камнем душ Алишазиеры (бПР 9, хар-ки 50, W 70) — советы/манифестация." }),
  A(ASP, "Фениксийские Латы", { at:"aspect", book:"aeldari", ap:[14,14,14,14], ap2:[3,5,4,4], wb:20, sb:10, props:"Hard, Protective (10), Sealed, Stealthed, Void", wt:20, av:5, note:"R: † (уникальный артефакт Феникс Лордов). Сверхброня (вторичный профиль AP: 3/5/4/4). W +20, S +10. Работает по правилам Брони Экзарха; AP не снижается; камень душ и броня неуничтожимы.", desc:"Легендарная броня Феникс Лордов Аэльдари (R: †). Внутри находятся первые неуничтожимые камни душ, хранящие личности всех прошлых носителей. Работает по правилам Брони Экзарха, но носитель автоматически сливается с личностью Феникс Лорда. Ни камень душ, ни броня не могут быть уничтожены, очищены, осквернены или опустошены; AP брони не может быть снижено никаким образом; ядро и броня самовосстанавливаются." }),

  // ─────────────────────────── ДРУКХАРИ ───────────────────────────
  A(DARM, "Туника из Ксеношкуры", { at:"mesh", ap:[0,0,0,3], props:"Soft", wt:2, av:-1, note:"Одежда Мандрагор. Варианты по шкуре: человек (1 AP, R−3), бритвокрыл (2 AP, Spikes Pen 3 Razor Sharp), адский паук (3 AP, Spikes Toxic 1), Когтистый Дьявол (4 AP, Flak), Кхимера (2 AP, +2 vs Warp Weapon), Мегазавр (6 AP, Flak)." }),
  A(DARM, "Ксеноячеистая Броня", { at:"mesh", ap:[4,4,4,4], props:"Flak, Sealed, Stealthed", wt:3, av:-1, note:"Flak — против Осколочного (Best.Q) и Стаб (Good.Q) оружия." }),
  A(DARM, "Кабалитская Броня", { at:"mesh", ap:[4,5,4,4], props:"Protective (4), Sealed, Stealthed, Void", wt:5, av:-1, note:"Затвердевает по приказу; Хим-Инжектор стимуляторов; крепится к нервам (минута надеть/снять). Моды Spikes, Foam Sealant, Vox Link, плечевой когитатор. Не-Друкхари: W+0/T+0 или 1d5 усталости/урона в W." }),
  A(DARM, "Ведьмин Костюм", { at:"mesh", ap:[0,3,3,3], ap2:[0,2,2,2], ap2kind:"rear", props:"", wt:1, av:0, note:"Передняя арка 180° — 0/3/3/3; задняя арка 180° — 0/2/2/2. Под него попадает броня Геллионов/Разбойников. Гладиатор: считается 2 AP и не закрывает всё тело." }),
  A(DARM, "Затвердевшая Кожа", { at:"mesh", ap:[0,0,0,0], wb:5, props:"Special", wt:3, av:1, note:"AP = T.b носителя (макс. 8 AP). W +5." }),
  A(DARM, "Психокостяной Тканый Костюм", { at:"mesh", ap:[5,5,5,5], wb:5, props:"Sealed, Stealthed, Void", wt:1.3, av:2, note:"W +5. Встроенные поля (по качеству): Защитное (купол 1–25/5), Рассеивающее (дым 2 м, Nimble→20), Амортизирующее (Good.Q, Flak), Подавляющее (Best.Q, Blunted 0, −10 психотестам). Био-монитор, вокс, ретин. дисплей." }),
  A(DARM, "Призрачная Броня", { at:"mesh", ap:[6,7,6,6], props:"Protective (4), Sealed, Void", wt:2.5, av:3, note:"Тяжёлый доспех (силовой для модов). Поля: Защитное (1–35/1, перегрузка → Blinding 2), Рассеивающее (Nimble→30), Амортизирующее (Good.Q, Flak + Protective 4), Подавляющее (Best.Q, Blunted 1, −20 психотестам)." }),
  A(DARM, "Латы Инкуба", { at:"mesh", ap:[9,10,9,9], maxA:60, wb:10, sb:10, props:"Hard, Protective (9), Sealed, Void", wt:8, av:5, note:"W +10, S +10. Неперегружаемый Щит-Дефлектор 1–20/–. Как Кабалитская Броня. Иммунитет к радиации/давлению. Без тренировки Инкуба: без +S, Max.A 30, −40 на атаки. Редкость −1 для Инкуба." }),

  // ─────────────────────────── ИМПЕРСКОЕ: ПРИМИТИВНАЯ ───────────────────────────
  A(IMP_APRIM, "Выделанная Кожа", { at:"simple", ap:[0,1,1,1], props:"Primitive, Soft, Undersuit", wt:2, av:-3 }),
  A(IMP_APRIM, "Меха", { at:"simple", ap:[0,2,2,0], props:"Primitive, Soft", wt:4, av:-3 }),
  A(IMP_APRIM, "Стёганка", { at:"simple", ap:[0,3,2,2], maxA:50, props:"Primitive, Soft, Undersuit", wt:4.5, av:-2 }),
  A(IMP_APRIM, "Стальные Колодки", { at:"simple", ap:[0,0,4,4], props:"Conductive, Hard, Primitive, Rods", wt:2, av:-2 }),
  A(IMP_APRIM, "Кольчужный Капюшон", { at:"simple", ap:[4,0,0,0], props:"Conductive, Open, Primitive, Soft", wt:1, av:-1 }),
  A(IMP_APRIM, "Кольчужный Жилет", { at:"simple", ap:[0,4,0,0], maxA:45, props:"Conductive, Primitive, Soft, Undersuit", wt:4, av:-1 }),
  A(IMP_APRIM, "Кольчужный Хауберк", { at:"simple", ap:[0,4,4,4], maxA:35, props:"Conductive, Heavy, Primitive, Soft", wt:10, av:-1 }),
  A(IMP_APRIM, "Латный Шлем", { at:"simple", ap:[5,0,0,0], props:"Conductive, Hard, Open, Primitive", wt:1.5, av:-1 }),
  A(IMP_APRIM, "Бригандина", { at:"simple", ap:[0,5,5,5], maxA:50, props:"Conductive, Hard, Heavy, Primitive", wt:16, av:0 }),
  A(IMP_APRIM, "Латная Кираса", { at:"simple", ap:[0,6,0,0], maxA:50, props:"Conductive, Hard, Heavy, Primitive", wt:10, av:0 }),
  A(IMP_APRIM, "Великий Шлем", { at:"simple", ap:[7,0,0,0], props:"Blinders (120), Conductive, Hard, Primitive", wt:3, av:1 }),
  A(IMP_APRIM, "Латный Доспех", { at:"simple", ap:[6,6,5,5], maxA:40, props:"Conductive, Gorget (8), Hard, Heavy, Primitive", wt:20, av:1 }),

  // ─────────────────────────── ИМПЕРСКОЕ: ИМПРОВИЗИРОВАННАЯ ───────────────────────────
  A(IMP_AIMPR, "Рабочий Комбинезон", { at:"simple", ap:[0,1,1,1], maxA:45, props:"Primitive, Protective (2), Soft, Undersuit", wt:2, av:-4 }),
  A(IMP_AIMPR, "Рабочий Шлем", { at:"simple", ap:[2,0,0,0], props:"Hard, Primitive, Protective (5)", wt:1, av:-4 }),
  A(IMP_AIMPR, "Импровизированная Броня", { at:"simple", ap:[0,3,2,2], maxA:40, props:"Primitive, Soft", wt:6, av:-3 }),
  A(IMP_AIMPR, "Шахтерский Скафандр", { at:"carapace", ap:[2,3,2,2], maxA:30, props:"Gorget (9), Protective (4), Hard, Open, Primitive", wt:8, av:-2 }),
  A(IMP_AIMPR, "Металлоломная Броня", { at:"carapace", ap:[4,5,4,4], maxA:25, props:"Conductive, Hard, Heavy, Primitive", wt:30, av:-2 }),
  A(IMP_AIMPR, "Пустотный Скафандр", { at:"simple", ap:[1,2,2,2], maxA:30, props:"Open, Sealed, Soft, Void", wt:4, av:-1 }),
  A(IMP_AIMPR, "Ветреный Скафандр", { at:"simple", ap:[4,4,4,4], maxA:30, props:"Open, Sealed, Soft", wt:16, av:0 }),

  // ─────────────────────────── ИМПЕРСКОЕ: ФЛАК ───────────────────────────
  A(IMP_AFLAK, "Флак Фуражка", { at:"flak", ap:[3,0,0,0], props:"Flak, Open, Soft", wt:0.5, av:-1 }),
  A(IMP_AFLAK, "Флак Плащ", { at:"flak", ap:[3,3,3,3], props:"Cloak, Flak, Open, Soft", wt:1, av:-1 }),
  A(IMP_AFLAK, "Флак Униформа", { at:"flak", ap:[0,3,3,3], maxA:65, props:"Flak, Soft, Undersuit", wt:1.5, av:-1 }),
  A(IMP_AFLAK, "Флак Шинель", { at:"flak", ap:[0,4,4,4], maxA:40, props:"Flak, Soft, Sealed, Protective (2)", wt:5, av:-1 }),
  A(IMP_AFLAK, "Флак Шлем", { at:"flak", ap:[4,0,0,0], props:"Flak, Hard, Open", wt:1.2, av:-1 }),
  A(IMP_AFLAK, "Флак Жилет", { at:"flak", ap:[0,4,0,0], maxA:55, props:"Flak, Hard", wt:4, av:-1 }),
  A(IMP_AFLAK, "Закрытый Флак Шлем", { at:"flak", ap:[4,0,0,0], props:"Flak, Hard, Sealed", wt:1.4, av:0 }),
  A(IMP_AFLAK, "Полная Флак Броня", { at:"flak", ap:[4,4,4,4], maxA:50, props:"Flak, Hard, Sealed", wt:11, av:0 }),
  A(IMP_AFLAK, "Укреплённый Флак", { at:"flak", ap:[5,6,5,5], maxA:40, props:"Flak, Hard, Heavy, Protective (3), Sealed", wt:16, av:1 }),

  // ─────────────────────────── ИМПЕРСКОЕ: ПАНЦИРНАЯ ───────────────────────────
  A(IMP_ACARA, "Панцирный Шлем", { at:"carapace", ap:[6,0,0,0], props:"Conductive, Hard, Open", wt:1.5, av:1 }),
  A(IMP_ACARA, "Панцирная Маска", { at:"carapace", ap:[6,0,0,0], props:"Blinders (180), Conductive, Hard", wt:2, av:1 }),
  A(IMP_ACARA, "Панцирный Нагрудник", { at:"carapace", ap:[0,6,0,0], maxA:60, props:"Conductive, Hard", wt:6, av:1 }),
  A(IMP_ACARA, "Лёгкий Панцирь", { at:"carapace", ap:[0,6,5,5], maxA:55, props:"Conductive, Hard, Heavy", wt:12, av:1 }),
  A(IMP_ACARA, "Панцирь Силовиков", { at:"carapace", ap:[6,6,6,6], maxA:45, props:"Conductive, Hard, Heavy", wt:15, av:1 }),
  A(IMP_ACARA, "Пустотный Панцирь", { at:"carapace", ap:[6,6,5,5], maxA:40, props:"Blinders (180), Conductive, Hard, Heavy, Sealed, Void", wt:16, av:1 }),
  A(IMP_ACARA, "Панцирь Арбитров", { at:"carapace", ap:[6,6,6,6], maxA:50, props:"Conductive, Hard, Heavy, Sealed", wt:15, av:2 }),
  A(IMP_ACARA, "Панцирь Темпестус", { at:"carapace", ap:[6,7,6,6], maxA:50, props:"Conductive, Gorget (7), Hard, Heavy, Sealed, Void", wt:12, av:2 }),
  A(IMP_ACARA, "Панцирь Скаутов", { at:"carapace", ap:[5,7,6,6], props:"Open, Hard, Stealthed", wt:21, av:3 }),

  // ─────────────────────────── ИМПЕРСКОЕ: ЯЧЕИСТАЯ ───────────────────────────
  A(IMP_AMESH, "Ячеистый Капюшон", { at:"mesh", ap:[4,0,0,0], props:"Open, Protective (2)", wt:0.5, av:1 }),
  A(IMP_AMESH, "Ячеистый Плащ", { at:"mesh", ap:[4,4,4,4], props:"Cloak, Open, Protective (2)", wt:1, av:1 }),
  A(IMP_AMESH, "Ячеистый Поддоспешник", { at:"mesh", ap:[0,4,4,4], props:"Protective (2), Sealed, Stealthed, Undersuit", wt:2, av:1 }),
  A(IMP_AMESH, "Ячеистая Броня", { at:"mesh", ap:[4,4,4,4], props:"Protective (2), Open, Stealthed, Sealed", wt:3, av:1 }),
  A(IMP_AMESH, "Тяжёлая Ячеистая Броня", { at:"mesh", ap:[5,6,5,5], props:"Protective (4), Sealed, Stealthed, Void", wt:5, av:2 }),
  A(IMP_AMESH, "Ксено-Ячейка", { at:"mesh", ap:[4,5,4,4], props:"Protective (4), Sealed, Stealthed, Void", wt:1, av:2 }),
  A(IMP_AMESH, "Тяжёлая Ксено-Ячейка", { at:"mesh", ap:[6,7,6,6], props:"Hard, Protective (6), Sealed, Stealthed, Void", wt:3, av:3 }),
  A(IMP_AMESH, "Ксено-Ячеистые Латы", { at:"mesh", ap:[8,10,8,8], maxA:50, props:"Gorget (7), Hard, Heavy, Protective (8), Sealed, Stealthed, Void", wt:8, av:4 }),

  // ─────────────────────────── ИМПЕРСКОЕ: ПРОЧАЯ ───────────────────────────
  A(IMP_AOTHER, "Ксено-Шкуры", { at:"simple", ap:[0,6,6,0], maxA:50, props:"Soft", wt:9, av:1 }),
  A(IMP_AOTHER, "Комбинезон из Синтекожи", { at:"simple", ap:[2,2,2,2], props:"Sealed, Soft, Stealthed, Undersuit", wt:0.5, av:2 }),
  A(IMP_AOTHER, "Вулканизированный Плащ", { at:"simple", ap:[4,4,4,4], props:"Cloak, Open, Soft", wt:4, av:2 }),
  A(IMP_AOTHER, "Силовая Сбруя", { at:"power", ap:[0,4,4,0], maxA:40, props:"Conductive, Heavy, Rods", wt:15, av:3 }),
  A(IMP_AOTHER, "Обсидиановые Латы", { at:"carapace", ap:[8,10,8,8], props:"Gorget (7), Hard, Heavy", wt:4, av:4 }),

  // ─────────────────────────── ИМПЕРСКОЕ: СИЛОВАЯ (мортальная) ───────────────────────────
  A(IMP_APOW, "Лёгкая Силовая Броня", { at:"power", ap:[7,8,7,7], sb:10, wt:40, av:2, note:"Не увеличивает Размер, нет штрафа на тонкие манипуляции. Снять/надеть 15/5 мин. В выключенном состоянии — обычная броня с Max.A 35." }),
  A(IMP_APOW, "Силовая Броня Саббат", { at:"power", ap:[7,8,7,7], sb:10, wt:35, av:3, note:"Адепта Сороритас. +4 к S.b в расчёте подъёмного веса. Не увеличивает Размер, нет штрафа. Снять/надеть 15/5 мин. Выключенная — обычная броня с Max.A 50." }),
  A(IMP_APOW, "Силовая Броня", { at:"power", ap:[8,9,8,8], sb:20, wt:75, av:3, note:"Без подготовки Max.A 35, если носитель не подключён через MIU или не имеет таланта Armour Training (Power Armour). +4 к S.b в расчёте подъёмного веса." }),
  A(IMP_APOW, "Драконья Чешуя", { at:"power", ap:[8,9,8,8], sb:20, wt:65, av:2, note:"Древняя силовая броня Механикум. Носят только персонажи с Имплантами Механикум (питается от Катушки Потенции, без батареи). Даёт Трейт Nimble (10), не подавляет Трейты, совместима с имплантами/мутациями." }),
  A(IMP_APOW, "Броня Врантин", { at:"power", ap:[9,11,9,9], sb:15, wt:35, av:5, note:"Латы Сестёр Тишины. Не увеличивает Размер, нет штрафа. Снять/надеть 15/5 мин. Выключенная — обычная Max.A 35. Включённая: +20 К; полудействием вкл/выкл поле Парии (аура до 1 м). Иммунна к Haywire; Поддерживаемый Источник Питания; нельзя ставить др. системы в ранец." }),

  // ─────────────────────────── АСТАРТЕС: СИЛОВАЯ ───────────────────────────
  A(AST_APOW, "Мк II Крестовый Поход", { at:"power", ap:[8,9,7,7], sb:25, wt:280, av:4, note:"Автоматика даёт +5 вместо +10. Угол обзора ограничен 120°, штраф к Stealth до −20." }),
  A(AST_APOW, "Мк III Железный", { at:"power", ap2:[9,7,6,6], ap2kind:"rear", ap:[9,12,9,9], sb:25, wt:300, av:3, note:"Тыл бронирован слабее: AP 9/7/6/6. Автоматика +5 вместо +10. Обзор 180°, угол 120°, штраф к Stealth до −20." }),
  A(AST_APOW, "Мк IV Максимус", { at:"power", ap:[8,9,8,8], sb:20, wt:220, av:3, note:"Ретинальный дисплей; Targeter — прицел распространяется на оружие." }),
  A(AST_APOW, "Мк V Ереси", { at:"power", ap:[8,8,8,8], sb:20, wt:200, av:2, note:"Автоматика +5 вместо +10. Тесты на ремонт и обслуживание получают +30." }),
  A(AST_APOW, "Мк VI Корвус", { at:"power", ap:[8,9,8,8], sb:20, wt:170, av:3, note:"Авточувства дают +15 вместо +10 и включают нюх. +10 на Operate (Aeronautica); нет обычного штрафа к Stealth." }),
  A(AST_APOW, "Мк VII Аквила", { at:"power", ap:[8,10,8,8], sb:20, wt:180, av:3, note:"Финальная модель Ереси: системы Mk IV + упрощённое производство, мономолекулярные заклёпки. Основная модель Лоялистов в 41-м тыс.; у Хаоса — с грабежом/трофеями, заменяет Mk V." }),
  A(AST_APOW, "Мк VIII Странник", { at:"power", ap:[8,11,8,8], sb:20, wt:190, av:4, props:"Gorget (6)", note:"Бронированный горжет частично защищает голову." }),
  A(AST_APOW, "Мк X Примарис", { at:"power", ap:[8,10,8,8], sb:20, wt:170, av:4, note:"Модульная, перестраивается без тестов. Тактикус: +1 AP всем зонам, Gorget (6), целеуказатель в авточувствах как Mk IV, +20 на обслуживание/ремонт как Mk V. Гравис: +3 AP всем зонам, Gorget (5), +10 аблативных Ран (восстановимы ремонтом), Трейт Auto-Stabilized; свободным действием закрыть горжет → попадания в голову идут в торс, нет бонуса >90°, теряется Auto-Stabilized; чёрный панцирь без Nimble, −15 к Ловкости. Фобос: авточувства +15 вместо +10, нет штрафа Stealth, невидим для тепловизора/аускультации, +Преимущество к Трудному Ландшафту и Stealth (бесшумность). Доступна в играх 42-го тыс. и позже." }),
  A(AST_APOW, "Ремесленная Броня", { at:"power", ap:[12,12,12,12], sb:20, wt:160, av:5, note:"Несёт особые свойства Mk IV, Mk VI и Mk VIII одновременно. Линзы и сочленения имеют AP 8." }),
  A(AST_APOW, "Броня Эгида", { at:"power", ap:[9,11,9,9], sb:20, wt:190, av:5, note:"Броня Серых Рыцарей. AP работает против Варп-Оружия; +20 на встречные тесты против психосил и демонической одержимости. Только как трофей. Несёт свойства Mk IV/VI/VIII." }),

  // ─────────────────────────── АСТАРТЕС: ТЕРМИНАТОРСКАЯ ───────────────────────────
  // Сверхброня (стр. 235): второй профиль AP — атаки с Pen не выше него наносят ½ урона (окр. вверх, до Поглощения) и без Экстремального.
  // Столбец «W» книги = аблативные Раны (abl), «A» = штраф к Ловкости (agP). Все: Auto-Stabilized, Sturdy, нет Nimble; нельзя Прыгать/Уклоняться/Acrobatics; иммунитет к радиации/давлению.
  A(AST_TERM, "Мк I Сатурнин", { at:"power", agP:30, abl:15, ap2:[4,6,5,5], ap:[16,20,18,18], sb:40, maxA:25, wt:1600, av:5, props:"Gorget (4)", note:"Сверхброня. Второй профиль AP: 4/6/5/5. +15 аблативных Ран. Штраф −30 к Ловкости. Экспериментальная: нельзя Бежать, поворот ≤90°/ход, скорость Натиска вдвое, обзор 90°. На спину — тяжёлое/длинное оружие (Shoulder Mount)." }),
  A(AST_TERM, "Мк II Катафракт", { at:"power", agP:25, abl:10, ap2:[3,5,5,5], ap:[14,15,15,15], sb:30, maxA:35, wt:1200, av:4, props:"Gorget (5)", note:"Сверхброня. Второй профиль AP: 3/5/5/5. +10 аблативных Ран. Штраф −25 к Ловкости. Нельзя Бежать, обзор 120°. Неперегружаемый щит-купол 1–50." }),
  A(AST_TERM, "Мк III Индомитус", { at:"power", ap2:[3,5,4,4], agP:20, abl:10, ap:[14,14,14,14], sb:30, maxA:45, wt:1000, av:4, note:"Сверхброня. Второй профиль AP: 3/5/4/4. +10 аблативных Ран. Штраф −20 к Ловкости. Обзор 180°. Неперегружаемый щит-дефлектор 1–35. Есть уменьшенная мортальная версия (400 кг, R 5)." }),
  A(AST_TERM, "Мк IV Тартарос", { at:"power", ap2:[3,5,4,4], agP:15, abl:10, ap:[14,14,14,14], sb:30, wt:800, av:5, props:"Gorget (6)", note:"Сверхброня. Второй профиль AP: 3/5/4/4. +10 аблативных Ран. Штраф −15 к Ловкости. Самая подвижная. Неперегружаемый щит-дефлектор 1–35." }),
  A(AST_TERM, "Терминатор Эгида", { at:"power", ap2:[3,5,4,4], agP:15, abl:10, ap:[14,15,14,14], sb:30, wt:800, av:5, note:"Серые Рыцари. Сверхброня. Второй профиль AP: 3/5/4/4. +10 аблативных Ран. Штраф −15 к Ловкости. Щит-дефлектор как Mk III/Mk IV. AP против Варп-Оружия; +30 на встречные тесты против психосил и демонической одержимости. Иммунитет к Демоническому Присутствию + Трейт Fear (2); только трофей." }),

  // ─────────────────────────── ЭКЗО-КОСТЮМЫ (стр. 236) ───────────────────────────
  // Столбцы: AP, W (аблативные Раны), S (бонус; у Таллакса — S становится 60), UnS, Size (Размер не ниже), Max.A.
  A(IMP_AEXO, "Лорика Таллакс", { at:"power", ap:[6,8,6,6], abl:30, unS:6, size:1, wt:350, av:3, note:"Кибер-доспех Механикум для смертельно раненых Скитариев. Операция 8 ч (Medicae −20): Раны персонажа опускаются до 5; S и T становятся 60; Трейты Digitigrade (3), Flyer (10), Machine (AP доспеха), Unnatural T (6). При отключении — Задыхается. Не спит. Тепло-, радио-, магнитное и энерго-зрение 60 м (сквозь стены). Латные перчатки. В левой руке — Молниевое Ружьё (заменяемо на длинную винтовку или Мульти-мельту Легиона, R 4); стрельба двумя руками (с Подавителями Отдачи — одной). Экзо-Костюм: Auto-Stabilized и Sturdy; Чёрный Панцирь не сохраняет Nimble; в отключённом — обездвижен и Беспомощен. Попадания в незакрытые части (Х) игнорируют аблативные Раны. Криты в конечности костюма ломают их, а не персонажа (Усталость и Кровотечение игнорируются, «Смерть» — конечность бесполезна до починки). Винтовки — как пистолеты, длинные винтовки и тяжёлое — как винтовки; есть нужные Таланты для оружия костюма. Оружие в корпусе — Independent, сектор 90° вперёд; энергетическое питается от реактора, прочее — Backpack Feed." }),
  A(IMP_AEXO, "Лорика Урсаракс", { at:"power", ap:[6,8,6,6], abl:30, unS:8, size:1, wt:350, av:4, note:"Вариант Лорики Таллакс с теми же свойствами, кроме: Flyer (12), Unnatural S (8), Brutal Charge (2); пара Л. Молниевых Когтей «Крестоносец» (или Л. Силовые Кулаки) и Волькитовый Испепелитель в корпусе (30 м, S/–/–, 3d10+4 E(Ls), Pen 4, ∞, Deflagrate (4), Independent); не получает урона от своих взрывов Deflagrate. Экзо-Костюм: Auto-Stabilized и Sturdy; Чёрный Панцирь не сохраняет Nimble; в отключённом — обездвижен и Беспомощен. Попадания в незакрытые части (Х) игнорируют аблативные Раны. Криты в конечности костюма ломают их, а не персонажа (Усталость и Кровотечение игнорируются, «Смерть» — конечность бесполезна до починки). Винтовки — как пистолеты, длинные винтовки и тяжёлое — как винтовки; есть нужные Таланты для оружия костюма. Оружие в корпусе — Independent, сектор 90° вперёд; энергетическое питается от реактора, прочее — Backpack Feed." }),
  A(AST_AEXO, "Боевой Доспех Центурион", { at:"power", ap:[0,18,18,18], abl:25, sb:30, unS:6, size:2, maxA:30, wt:3500, av:3, note:"Голова (Х) не закрыта. Нельзя Бежать, Прыгать, Уклоняться и Acrobatics. Перчатки — латные. В торсе Ураганный Болтер (360 болтов; или спаренная Ракетная Установка на 16, или Авто-Гранатомёт Легиона на 60). На каждой руке — Огнемёт Легиона и Осадная Дрель (П+Л, 5d10 R, Pen 12, Imprecise, Reinforced, Tearing, Wrecker (3), Бл −2). Атакует обеими руками без штрафа. Пилот в силовой броне входит/выходит полным действием; попадания с задней арки 90° идут прямо в пилота. Экзо-Костюм: Auto-Stabilized и Sturdy; Чёрный Панцирь не сохраняет Nimble; в отключённом — обездвижен и Беспомощен. Попадания в незакрытые части (Х) игнорируют аблативные Раны. Криты в конечности костюма ломают их, а не персонажа (Усталость и Кровотечение игнорируются, «Смерть» — конечность бесполезна до починки). Винтовки — как пистолеты, длинные винтовки и тяжёлое — как винтовки; есть нужные Таланты для оружия костюма. Оружие в корпусе — Independent, сектор 90° вперёд; энергетическое питается от реактора, прочее — Backpack Feed." }),
  A(IMP_AEXO, "Боевой Доспех Парагон", { at:"power", ap:[0,20,20,20], abl:30, sb:40, unS:8, size:1, maxA:50, wt:1500, av:4, note:"Целестианки Сестёр Битвы. +4 SPD пешком. Поле смещения (как щит-купол) переводит попадания в голову и руки пилота в торс; случайные в руки — в руки доспеха. Когда аблативные Раны падают до 0, остаток урона этой атаки не переходит на пилота. Пилот может действовать своими руками. В торсе 2 Штормболтера (общий магазин 360) или 2 Авто-Гранатомёта Легиона (60). Правая перчатка латная, берёт оружие Легиона и Огринов, двуручное ББ одной рукой; Боевой Клинок Парагон (1р [Об], 2d10+8 E, Pen 6, Power Field, Бл 2) или Боевая Булава Парагон (2d10+10 E, Pen 5, Concussive (1), Imprecise, Power Field, Бл 0), оба считаются от Размера 2 при Парировании. Левая рука — Л. Тяжёлый Болтер. Пилот в лёгкой силовой броне или броне Саббат. Экзо-Костюм: Auto-Stabilized и Sturdy; Чёрный Панцирь не сохраняет Nimble; в отключённом — обездвижен и Беспомощен. Попадания в незакрытые части (Х) игнорируют аблативные Раны. Криты в конечности костюма ломают их, а не персонажа (Усталость и Кровотечение игнорируются, «Смерть» — конечность бесполезна до починки). Винтовки — как пистолеты, длинные винтовки и тяжёлое — как винтовки; есть нужные Таланты для оружия костюма. Оружие в корпусе — Independent, сектор 90° вперёд; энергетическое питается от реактора, прочее — Backpack Feed." }),

  // ─────────────────────────── АРЛЕКИНЫ: СНАРЯЖЕНИЕ ───────────────────────────
  // Снаряжение арлекинов: для арлекина редкость −2; работает только в одобренных руках;
  // иммунно к Haywire/Null-полям; трофей у не-арлекина — как Poor.Q.
  A(HQ_ARM, "Голокостюм (Dathedi)", { at:"mesh", book:"aeldari-branches", ap:[0,3,3,3], maxA:100, wt:0.1, av:4, props:"Protective (A.b), Stealthed, Wraithbone Regeneration", note:"Встроенное голо-поле R3 (Poor.Q: R1, Good.Q: R4, Best.Q: R5). Встроенные системы/модификации (независимо от типа): Holo-Veil, Hydra Coils, Thermal, Cooler, Foam Sealant, Magnetized Boot Soles, Autosenses. Ячеистая броня. С Ложным Лицом даёт Sealed и Void. Не даёт эффектов вместе с другой бронёй.", desc:"Голокостюм (Dathedi). Встроено голо-поле R3 (Poor.Q снижает до R1, Good.Q повышает до R4, Best.Q — до R5). Встроенные системы и модификации (независимо от типа): Holo-Veil, Hydra Coils, Thermal, Cooler, Foam Sealant, Magnetized Boot Soles, Autosenses. Как и вся эльдарская броня — ячеистая. Вместе с Ложным Лицом даёт свойства Sealed и Void. Не даёт никаких эффектов, если носится любая иная броня." }),
  A(HQ_ARM, "Ложное Лицо (Agaith)", { at:"mesh", book:"aeldari-branches", ap:[3,0,0,0], maxA:100, wt:0.1, av:4, note:"Шлем AP 3; принимает модификации и системы силовой брони. Встроены Vox Link и Autosenses. Фиксирует попытки чтения мыслей (даёт ложные данные); все тесты Scrutiny против носителя автопроваливаются; голографическая смена выражения. Вариации: Перекошенная (подход в ББ / взгляд в лицо / избират. или прицел. атака → тест против Fear 3, даже демоны; астартес/машины застывают), Ужасная (при атаке W+20 — изучить врага: Fear 1 для остальных, сверхъестественный Fear 4 для изученного), Страшная (враги в W.b×3 м не автопроходят Страх/Шок/Подавление и получают −5, не складывается). Poor.Q: без систем/модов; Good.Q: Good.Q Пси-Капюшон; Best.Q: Best.Q Психофокус и Пси-Капюшон + неограниченно визоров.", desc:"Ложное Лицо (Agaith) — шлем AP 3, принимающий модификации и системы силовой брони. Встроены Vox Link и Autosenses. Фиксирует попытки прочитать сознание/помыслы и выдаёт ложные данные; все тесты Scrutiny против носителя автоматически проваливаются; выражение маски голографически меняется. Три вариации: Перекошенная Маска (Fear 3 при сближении/взгляде в лицо/избирательной или прицельной атаке, в т.ч. демоны, астартес/машины застывают), Ужасная Маска (тест W+20 при атаке: Fear 1 для всех, сверхъестественный Fear 4 для изученной цели), Страшная Маска (враги в W.b×3 м не автопроходят Страх/Шок/Подавление и получают −5, не складывается). Poor.Q: не даёт системы и модификации. Good.Q: устанавливает Good.Q Пси-Капюшон. Best.Q: устанавливает Best.Q Психофокус и Пси-Капюшон, неограниченно визоров." }),
  A(HQ_ARM, "Униформа Шута Смерти / Death Jester Uniform", { at:"mesh", book:"aeldari-branches", ap:[8,8,8,8], maxA:100, wt:0.1, av:4, props:"Hard, Protective (A.b), Sealed, Special, Void, Wraithbone Regeneration", note:"Встроены Best.Q Photo-Visor, Preysense Visor, Retinal Display, Rebreather и Dark Reaper Range Finder. Встроенный рюкзак с Light Backpack Feed (×5 Clip для оружия Эльдар, сохраняет Quick Draw). Трейты Auto-Stabilized и Sturdy. В остальном работает как Dathedi. Позволяет без штрафов использовать оружие с техники арлекинов.", desc:"Крепкая броня Шутов Смерти (Мантия Смерти / Марганшок). Имеет встроенные Best.Q Photo-Visor, Preysense Visor, Retinal Display, Rebreather и Dark Reaper Range Finder, а также рюкзак, дающий модификацию Light Backpack Feed (×5 Clip для оружия Эльдар с сохранением Quick Draw). Даёт трейты Auto-Stabilized и Sturdy. В остальном работает как Dathedi. Пока персонаж носит эту броню, он может без штрафов использовать оружие с техники арлекинов." }),
  // Артефакты Чёрной Библиотеки
  A(HQ_ARM, "Звёздное Одеяние", { at:"mesh", ap:[0,3,3,3], maxA:100, wt:0.1, av:5, props:"Protective (A.b), Stealthed, Wraithbone Regeneration", note:"Как Best.Q Голокостюм (Dathedi). Неперегружаемый щит-дефлектор 1–50/– (до 1–90/–, если в прошлом раунде носитель действовал или избегал). Рукопашные атаки по носителю получают Blinding (A.b)." }),
  A(HQ_ARM, "Маска Секретов", { at:"mesh", ap:[3,0,0,0], maxA:100, wt:0.1, av:5, note:"Как Best.Q Ложное Лицо (Agaith). Иммунитет к Страху/Шоку/Подавлению; Fear (4) (даже высшие демоны/бесстрашные). Провалившие тест Страха становятся Беспомощными (неуменьшаемо). После боя — цена по решению ГМ." })
];

// Броня из docx-версий книг Аэльдари, которой не было в PDF (малые Аспекты, Инкубы…): aeldari-arsenal-ext.mjs.
for (const [kind, folder, name, o, desc] of AELDARI_ARSENAL_EXT) {
  if (kind !== "A") continue;
  const item = A(folder, name, o);
  if (desc) item.system.description = desc;
  _AELDARI_ARMOR.push(item);
}

// Броня/экзокостюмы («Книга Трона Revised», гл. V: Немезис Дреднайт) из toad-extra.mjs.
for (const g of TOAD_GEAR) {
  for (const r of g.armour) {
    const ap = String(r["AP"] || "0").split("/").map(x => parseInt(x) || 0);
    const isThrone = g.book === "throne";
    const sb = parseInt(String(r["S"] || "0").replace(/[+\s]/g, "")) || 0;
    const item = A([isThrone ? "Книга Трона" : "Жабья Книга", "Арсенал Серых Рыцарей"], (r["Название"] || g.name).replace(/\s*\/\s*/, " / "), {
      at: "power", ap: [ap[0], ap[1] ?? ap[0], ap[2] ?? ap[0], ap[3] ?? ap[0]], maxA: parseInt(r["Max. A"]) || 100,
      sb, unS: parseInt(r["Un.S"]) || 0, size: parseInt(r["Size"]) || 0,
      wt: parseFloat(String(r["Wt"] || "0").replace(/\s+/g, "")) || 0, av: g.r,
      abl: parseInt(r["W"]) || 0,
      note: `${r["S"] ? "S " + r["S"] + ". " : ""}AP «X» — зона без брони (Голова прикрыта полем смещения 1–75/– с передней/боковых арок). R: † (не реквизируется). ◆ ${isThrone ? "«Книга Трона Revised», гл. V." : "«Жабья Книга Псайкеров», автор — Жаба."}` });
    if (isThrone) item.system.book = "throne";
    item.system.description = g.desc;
    _AELDARI_ARMOR.push(item);
  }
}

export const AELDARI_ARMOR = applyCatalogOverlay(_AELDARI_ARMOR, { pack: "armor", extra: [] });
