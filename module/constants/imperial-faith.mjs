// Традиции Имперской Веры из «Книги Трона».
// Это воодушевление и вероучение, а не психосилы и не Чудеса Веры.
export const IMPERIAL_FAITH_TRADITIONS = [
  {
    key: "orthodoxy",
    name: "Соборная Ортодоксия",
    text: "Вы получаете одну дополнительную Молитву Воодушевления и можете вдохновлять ею на 2 союзников больше."
  },
  {
    key: "martyrdom",
    name: "Культ Мученичества",
    text: "Если вы ранены, союзники получают дополнительно +5 к тестам Морали и Страха от ваших Молитв. Общий предел бонусов сохраняется."
  },
  {
    key: "crusade",
    name: "Путь Крестового Похода",
    text: "Для вас «Гимн Крестового Похода» читается полудействием вместо полного действия."
  },
  {
    key: "purification",
    name: "Путь Очищения",
    text: "Вы получаете +10 к Intimidate против еретиков и мутантов. Ваши Молитвы, требующие назвать врага, действуют также против союзников этого врага."
  },
  {
    key: "missionary",
    name: "Миссионерский Путь",
    text: "Тест Молитвы можно совершать через Charm вместо Common Lore (Imperial Creed); первое мирное обращение к новой аудитории получает +10."
  },
  {
    key: "saints",
    name: "Почитание Святых",
    text: "Выберите святого покровителя. Раз за сцену Молитва, прочитанная с его именем, длится на 1 Раунд дольше.",
    patron: true
  }
];

export function imperialFaithByKey(key) {
  return IMPERIAL_FAITH_TRADITIONS.find(tradition => tradition.key === key) || null;
}

// Поправки «Книги Трона» к трейту True Faith Жабы (гл. VI). Текст Жабы не меняется — поправки идут отдельным абзацем.
export const TRUE_FAITH_BOOK_NOTES = "Поправки Книги Трона: иммунитет к мутациям по корбуку (стр. 439) вместо проверок W; "
  + "+3 Очка Судьбы — это Очки Веры, их тратят только на Чудеса и защиты трейта; на пороге Cor 100 — тест W+0 и смерть (корбук) "
  + "или цены тела Жабы, один раз; при Cor выше 20 Чудеса молчат; не больше одного бесплатного Чуда за сцену.";

// Добродетели Императора (Книга Трона, гл. I) — отражение Богов для лоялиста.
// Цвета и сигилы — как у Покровителя Хаоса, чтобы панель выбора выглядела единообразно.
const VSIG = name => `systems/warhammer-dbc/assets/virtues/sig-${name}.svg`;
export const LOYAL_VIRTUES = [
  { key: "valour", label: "Доблесть", mirror: "Кхорн", sigil: VSIG("valour"), crest: "systems/warhammer-dbc/assets/elite-icons/elite-greyknight.webp", color: "#e06a4a", gc2: "#7a2a18", glow: "rgba(224,106,74,.75)",
    focus: "Праведный гнев, воинская честь, отвага, месть врагам Императора.",
    fate: "+ Праведный Удар: Очко Судьбы — автоуспех WS/BS с 1 Успехом. − Раны Чести: «Исцеление» на 2 Раны меньше и недоступно в ближнем бою." },
  { key: "insight", label: "Прозрение", mirror: "Тзинч", sigil: VSIG("insight"), crest: "systems/warhammer-dbc/assets/rogue-trader/icons/rt-navigator.webp", color: "#5fb4ff", gc2: "#24569a", glow: "rgba(95,180,255,.75)",
    focus: "Бдительность, расследование, знание врага, тщательный план.",
    fate: "+ Озарение: «Успех» уже с Inf 0+, с Inf 30+ — 1d5 Успехов. − Сомнение: нельзя «Усиление»." },
  { key: "fortitude", label: "Стойкость", mirror: "Нургл", sigil: VSIG("fortitude"), crest: "systems/warhammer-dbc/assets/elite-icons/elite-astartes.webp", color: "#9cc45a", gc2: "#4a5a20", glow: "rgba(156,196,90,.75)",
    focus: "Долг до последнего вздоха, аскеза, выносливость, самопожертвование.",
    fate: "+ Несокрушимость: «Исцеление» берёт максимум кубика. − Смирение: нельзя «Переброс»." },
  { key: "perfection", label: "Чистота", mirror: "Слаанеш", sigil: VSIG("perfection"), crest: "systems/warhammer-dbc/assets/elite-icons/elite-ecclesiarchy.webp", color: "#d58ad8", gc2: "#6a2c6e", glow: "rgba(213,138,216,.75)",
    focus: "Чистота тела и помыслов, отказ от излишеств и соблазна, безупречность обряда, верность обету.",
    fate: "+ Безупречность: Очко Судьбы снимает Критический Эффект (кроме потери конечности, смерти, Оглушения). − Гордыня: нельзя «Приход в себя»." },
  { key: "faith", label: "Вера", mirror: "Неделимый", sigil: VSIG("faith"), crest: "systems/warhammer-dbc/assets/rogue-trader/icons/rt-sororitas-faith.webp", color: "#e5c76b", gc2: "#7a5f22", glow: "rgba(229,199,107,.75)",
    focus: "Равное служение во всём; Император прежде любой добродетели. Чудеса Веры дешевле на 100 xp.",
    fate: "Траты Очков Судьбы без изменений." }
];
export function loyalVirtueByKey(key) { return LOYAL_VIRTUES.find(v => v.key === key) || null; }
