// module/constants/small-craft.mjs
// Библиотека Малых Летательных Аппаратов (МЛА / эскадрильи) для компендиума small-craft.

export { CRAFT_KINDS } from "./small-craft-enums.mjs";

const IMG = "systems/warhammer-dbc/assets/item-icons/small-craft.svg";
const KIND_LABEL = { fighter: "Истребитель", bomber: "Бомбардировщик", assaultBoat: "Штурмовая лодка", multipurpose: "Многоцелевой" };

// C(name, faction, kind, {cr, crAlt, spd, size, props})
const C = (name, faction, kind, o) => {
  const book = o.book || (faction === "Аэльдари" ? "aeldari" : "void");
  const bookLabel = book === "necrons" ? "Liber Aeternum, с. 230" : book === "aeldari" ? "Книга Аэльдари" : "Книга Пустоты, с. 118–119";
  const cr = o.cr ?? 0, crAlt = o.crAlt ?? 0, spd = o.spd ?? 0, size = o.size ?? 0, r = o.r ?? 2;
  const props = o.props || "";
  const crStr = crAlt ? `${cr} / альт. ${crAlt}` : String(cr);
  const propsSuffix = props && props !== "Нет" ? `, Свойства: ${props}` : "";
  return {
    name, type: "smallCraft", img: IMG, folder: ["МЛА", faction],
    system: {
      craftKind: kind, faction, book,
      cr, crAlt, spd, squadronSize: size,
      props, rarity: r,
      description: o.desc || `Малый летательный аппарат (${KIND_LABEL[kind] || kind}), фракция: ${faction} («${bookLabel}»). SPD: ${spd}, SR: ${crStr}, Эскадрилья: ${size}, Роль: independent, Редкость (R): ${r}${propsSuffix}.`
    }
  };
};

const _SMALL_CRAFT = [
  C("Перехватчик «Роковая Коса»", "Некроны", "fighter", {book:"necrons", cr:15, spd:12, size:12, props:"Excellent Pilots, Robust Craft. При победе истребителей на 3+ успеха уничтожает ещё одну вражескую эскадрилью бомбардировщиков в 1 ПЕ."}),
  C("Бомбардировщик «Ночной Покров»", "Некроны", "bomber", {book:"necrons",cr:8,spd:10,size:8,props:"Robust Craft. Игнорирует 5 ARM. Крит вызывает пожар или термоперегрузку."}),
  C("Десантная «Ночная Коса»", "Некроны", "assaultBoat", {book:"necrons",cr:10,spd:12,size:10,props:"Robust Craft. Портал даёт +10 к налёту и при 4+ успехах обходит один оставшийся пустотный щит."}),
  C("Штурмовой Рой Скарабеев", "Некроны", "multipurpose", {book:"necrons",cr:5,crAlt:4,spd:10,size:20,props:"Multipurpose Craft. Успешный налёт вместо урона HI может снизить ARM стороны на 2 до ремонта или отключить внешний узел."}),
  // ── Имперские ──
  C("Перехватчик «Фурия»",          "Имперские", "fighter",     { cr: 10, spd: 10, size: 20, props: "Robust Craft" }),
  C("Бомбардировщик «Звёздный Ястреб»", "Имперские", "bomber",  { cr: 0,  spd: 6,  size: 10, props: "Robust Craft" }),
  C("Штурмовая лодка «Акула»",      "Имперские", "assaultBoat", { cr: 5,  spd: 10, size: 8,  props: "Нет" }),
  C("Штурмовая лодка «Пургио»", "Имперские", "assaultBoat", { cr: 10, spd: 9, size: 10, r: 3, props: "Robust Craft" }),
  // ── Хаос ──
  C("Истребитель «Быстрая Смерть»", "Хаос", "fighter",     { cr: 10, spd: 11, size: 30, props: "Fragile Craft" }),
  C("Бомбардировщик «Огонь Погибели»", "Хаос", "bomber",   { cr: 0,  spd: 7,  size: 15, props: "Fragile Craft" }),
  C("Штурмовая лодка «Клешня Страха»", "Хаос", "assaultBoat", { cr: 5, spd: 11, size: 15, props: "Нет" }),
  // ── Аэльдари ──
  C("Истребитель «Тёмная Звезда»",  "Аэльдари", "fighter", { cr: 15, spd: 12, size: 12, props: "Excellent Pilots" }),
  C("Бомбардировщик «Орёл»",        "Аэльдари", "bomber",  { cr: 6,  spd: 9,  size: 6,  props: "Excellent Pilots, Holo-Shrouded" }),
  // ── Рак'гол ──
  C("Штурмовая лодка «Кровавый свежеватель»",           "Рак'гол", "multipurpose", { cr: 8, crAlt: 4, spd: 9, size: 15, props: "Multipurpose Craft (штурмовая лодка; истребитель, 4)" }),
  // ── Орки ──
  C("Истрибила-бамбила",            "Орки", "multipurpose", { cr: 8, crAlt: 5, spd: 8, size: 25, props: "Multipurpose Craft (истребитель; бомбардировщик, 5)" }),
  C("Штурмавыи лодки",              "Орки", "assaultBoat",  { cr: 8, spd: 10, size: 15, props: "Нет" }),
  // ── Тау ──
  C("Истребитель «Барракуда»", "Тау", "fighter", { cr: 12, spd: 9, size: 16, props: "Нет" }),
  C("Бомбардировщик «Манта»", "Тау", "multipurpose", { cr: 6, crAlt: 10, spd: 6, size: 4, props: "Multipurpose Craft (бомбардировщик; штурмовая лодка, 10), Robust Craft" }),
  // ── Друкхари ──
  C("Истребитель «Ворон»", "Друкхари", "fighter", { cr: 15, spd: 12, size: 12, props: "Excellent Pilots" }),
  C("Штурмовая лодка «Работорговец»", "Друкхари", "assaultBoat", { cr: 5, spd: 12, size: 10, props: "Excellent Pilots" }),
  // ── Крууты ──
  C("Абордажный баркас круутов", "Крууты", "assaultBoat", { cr: 5, spd: 9, size: 15, props: "Нет" })
];

export const SMALL_CRAFT = _SMALL_CRAFT;
