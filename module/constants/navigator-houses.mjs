// Дома Навис Нобилитэ и стартовые мутации — «Книга Пустоты», стр. 179–180.
// Числовые эффекты применяет creation.mjs; предмет мутации хранит все броски во флагах.

const trait = (name, benefit, extra = {}) => ({ name, benefit, ...extra });

export const NAVIGATOR_MUTATIONS = [
  {
    key: "multiJointed", name: "Многосуставчатые конечности", min: 1, max: 15,
    text: "Получаете Acrobatics и Sleight of Hand. Если один из навыков уже известен, вместо него получаете +3 A; если известны оба — +6 A.",
    effect: { kind: "skillsOrAgility", skills: ["Acrobatics", "Sleight of Hand"] }
  },
  {
    key: "elongatedBody", name: "Вытянутое тело", min: 16, max: 30,
    text: "Потеряйте 1d5 T и получите столько же A. Несовместимо с Раздутым телом.",
    effect: { kind: "transferD5", from: "t", to: "ag" }, incompatible: ["bloatedBody"]
  },
  {
    key: "paleSkin", name: "Бледная и безволосая кожа", min: 31, max: 45,
    text: "Кожа становится мертвенно-бледной, а волосы на теле исчезают. Косметическая мутация без числовых модификаторов.",
    effect: { kind: "cosmetic" }
  },
  {
    key: "blackEyes", name: "Глаза чёрные как пустота", min: 46, max: 55,
    text: "Глаза становятся абсолютно чёрными. Получаете трейт Dark Sight.",
    effect: { kind: "traits" },
    traits: [trait("Dark Sight / Ночное Зрение", "Видит в темноте без штрафов за слабое освещение и полную тьму.")]
  },
  {
    key: "witheredBody", name: "Иссохшее тело", min: 56, max: 60,
    text: "Потеряйте 10 S; SPD уменьшается вдвое. Несовместимо с Раздутым телом.",
    effect: { kind: "withered", characteristics: { s: -10 } }, incompatible: ["bloatedBody"]
  },
  {
    key: "bloatedBody", name: "Раздутое тело", min: 61, max: 65,
    text: "Получите +5 Ран и трейт Sturdy. Вы не можете совершать действие Бег. Несовместимо с Вытянутым и Иссохшим телом.",
    effect: { kind: "bloated", wounds: 5, noRun: true }, incompatible: ["elongatedBody", "witheredBody"],
    traits: [trait("Sturdy / Надёжный", "+20 на сопротивление Борьбе и Оглушению; +30 на сопротивление сбиванию с ног и отбрасыванию.")]
  },
  {
    key: "webbedDigits", name: "Перепонки", min: 66, max: 70,
    text: "Потеряйте 5 F. В жидкости перемещаетесь на полную SPD и плаваете без тестов Athletics в обычных условиях.",
    effect: { kind: "characteristics", characteristics: { fel: -5 } }
  },
  {
    key: "inhumanFace", name: "Нечеловеческое лицо", min: 71, max: 75,
    text: "Черты лица становятся пугающе нечеловеческими. Получаете трейт Fear (1).",
    effect: { kind: "traits" },
    traits: [trait("Fear (1) / Страх (1)", "Видящие персонажа существа проходят тест Страха рейтинга 1.", { hasRating: true, rating: 1, effects: { fearRating: 1 } })]
  },
  {
    key: "clawedFingers", name: "Пальцы как когти", min: 76, max: 80,
    text: "Пальцы заканчиваются когтями. Получаете Natural Weapons (1, Когти).",
    effect: { kind: "traits" },
    traits: [trait("Natural Weapons (1, Когти) / Естественное Оружие (1, Когти)", "Когти считаются естественным оружием с рейтингом 1.", { hasRating: true, rating: 1 })]
  },
  {
    key: "needleTeeth", name: "Зубы, острые как иглы", min: 81, max: 85,
    text: "Получаете Natural Weapons (1, Укус) и теряете 1d5 F.",
    effect: { kind: "needleTeeth", loseD5: "fel" },
    traits: [trait("Natural Weapons (1, Укус) / Естественное Оружие (1, Укус)", "Укус считается естественным оружием с рейтингом 1.", { hasRating: true, rating: 1 })]
  },
  {
    key: "unnaturalGrace", name: "Ненормальная грация", min: 86, max: 90,
    text: "Движения становятся сверхъестественно точными. Получаете Unnatural Agility (2).",
    effect: { kind: "traits" },
    traits: [trait("Unnatural Agility (2) / Сверхъест. Ловкость (2)", "+2 к Бонусу Ловкости.", { hasRating: true, rating: 2, effects: { charBonusStat: "ag", charBonusValue: 2 } })]
  },
  {
    key: "remarkableVitality", name: "Необычайная живучесть", min: 91, max: 95,
    text: "Тело восстанавливается с неестественной скоростью. Получаете Regeneration (2).",
    effect: { kind: "traits" },
    traits: [trait("Regeneration (2) / Регенерация (2)", "В начале каждого Хода тест T+0; при успехе восстанавливаете 2 Раны.", { hasRating: true, rating: 2 })]
  },
  {
    key: "frighteningAura", name: "Пугающая аура", min: 96, max: 100,
    text: "Получаете −10 на дружелюбные социальные тесты и +10 на запугивание и тесты, связанные со страхом.",
    effect: { kind: "social", friendly: -10, intimidation: 10 }
  }
];

export const NAVIGATOR_MUTATION_BY_KEY = Object.fromEntries(NAVIGATOR_MUTATIONS.map(m => [m.key, m]));

export const NAVIGATOR_HOUSES = {
  nomadic: {
    key: "nomadic", name: "Странствующие", title: "Странствующий Дом",
    description: "Дом проводит жизнь в пустоте, переходя от корабля к кораблю. Такие Навигаторы особенно близки к Варпу и искусны в прокладывании курса.",
    talents: ["Proximity to the Warp"], skills: ["Navigation (Warp)+10"], randomMutations: 1
  },
  ruling: {
    key: "ruling", name: "Властвующие", title: "Властвующий Дом",
    description: "Дом обладает древними привилегиями и весом среди Имперской знати. Его наследники контролируют свой варп-глаз и сохраняют видимость человеческой нормы.",
    talents: ["Concentrated Gaze", "Peer (Имперская Знать)"],
    mutationChoices: ["multiJointed", "elongatedBody", "paleSkin", "blackEyes"]
  },
  shrouded: {
    key: "shrouded", name: "Таящиеся", title: "Таящийся Дом",
    description: "Дом скрывает свои обряды и знания даже от других Навис Нобилитэ. Его Навигаторы особенно чутки к присутствию Варпа.",
    navigatorPowers: ["Gaze into the Abyss / Взгляд в бездну"],
    navigatorPowerTestMods: { "Gaze into the Abyss / Взгляд в бездну": 10 }, randomMutations: 1
  },
  outcast: {
    key: "outcast", name: "Опальные", title: "Опальный Дом",
    description: "Дом утратил прежнее положение и несёт наследие скверны. Его потомки меняют судьбу и плоть, но платят за это Порчей и выраженными мутациями.",
    talents: ["Changing Destiny and Genes"], randomMutations: 2, corruption: "1d5"
  }
};

export function navigatorHouseByKey(key) {
  return NAVIGATOR_HOUSES[String(key || "")] || null;
}

export function navigatorMutationForRoll(roll) {
  const value = Number(roll);
  return NAVIGATOR_MUTATIONS.find(m => value >= m.min && value <= m.max) || null;
}
