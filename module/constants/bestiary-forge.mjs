// Кузница бестиария: лорные происхождения × полноценные боевые роли DBC.
// Каталог создаётся в памяти; актёры материализуются только по команде ГМ.
import { BESTIARY_LIBRARY } from "./bestiary-library.mjs";
import { LEGIONS } from "./legions.mjs";
import { AELDARI_WORLDS, AELDARI_CORSAIR_BANDS } from "./aeldari-origins.mjs";
import { isAeldariBranch } from "./aeldari-branches.mjs";
import { DRUKHARI_KABALS, DRUKHARI_WYCH_CULTS, DRUKHARI_COVENS } from "./drukhari-factions.mjs";
import { NL_ARCHETYPES } from "./nightlords-chargen.mjs";
import { NL_ELITES } from "./nightlords-elites.mjs";
import { daemonEntries } from "./bestiary-daemons.mjs";
import { nurgleEntries } from "./bestiary-nurgle.mjs";
import { tyranidEntries } from "./bestiary-tyranids.mjs";
import { gscEntries } from "./bestiary-gsc.mjs";
import { expandedXenosEntries } from "./bestiary-expanded-xenos.mjs";
import { expandedGalaxyEntries } from "./bestiary-expanded-galaxy.mjs";
import { resolveBestiaryArt, bestiaryTokenDim } from "./bestiary-portraits.mjs";
import { esc } from "../helpers/html.mjs";

const IMG = "icons/svg/mystery-man.svg";
const CHARS = ["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel", "inf"];
const FX0 = { charBonusStat: "", charBonusValue: 0, armourAll: 0, fearRating: 0, sizeMod: 0 };
const CH = values => Object.fromEntries(CHARS.map(k => {
  const base = values[k] ?? 0;
  return [k, { base, advance: 0, supernatural: 0, improvement: "none", total: base, bonus: Math.floor(base / 10), cost: 0 }];
}));
const SK = values => Object.fromEntries(Object.entries(values).map(([k, rank]) => [k, { rank, cost: 0, total: 0 }]));
const trait = (name, benefit, effects = {}, rating = 0) => ({ inline: {
  name, type: "trait", img: "icons/svg/item-bag.svg",
  system: { description: "", benefit, source: "Бестиарий", hasRating: !!rating, rating,
    hasRating2: false, rating2: 0, effects: { ...FX0, ...effects } }
} });
const ability = (name, benefit, tier = 2) => ({ inline: {
  name, type: "talent", img: "icons/svg/upgrade.svg",
  system: { description: "", benefit, tier, requirement: "", aptitudes: [], specialization: "Бестиарий", effects: { ...FX0 } }
} });
const gun = (q, extra = {}) => ({ ...kitRef("weapons", q), equipped: true, ...extra });
const melee = gun;
const armor = q => ({ ...kitRef("armor", q), equipped: true });
const tal = q => kitRef("talents", q);
const psy = q => kitRef("psychic-powers", q);
const nav = q => kitRef("navigator-powers", q);
const tech = q => kitRef("tech-powers", q);
const implant = q => kitRef("implants", q);
const gear = q => kitRef("gear", q);
const tool = q => kitRef("tools", q);
const chem = q => kitRef("chemistry", q);
// Предметы фракций, которых ещё нет в общих компендиумах, имеют полноценные
// редактируемые профили. Они создаются только вместе с конкретным противником.
const forgedWeapon = (name, o = {}) => ({ inline: {
  name, type: "weapon", img: "icons/svg/item-bag.svg",
  system: {
    weaponClass: o.class || "melee", weaponType: o.weaponType || "lowtech",
    range: o.range ?? 1, balance: o.balance || 0,
    rof_single: o.rof?.[0] || 0, rof_semi: o.rof?.[1] || 0, rof_full: o.rof?.[2] || 0,
    damage: o.damage || "1d10", damageType: o.damageType || "rending", penetration: o.pen || 0,
    magazineCur: o.clip || 0, magazineMax: o.clip || 0, reload: o.reload || "–",
    quality: "common", availability: o.availability ?? 4, weight: o.weight || 0,
    special: o.special || "Профиль Кузницы Бестиария.", weaponProps: o.props || [], rangeBands: [],
    equipped: o.equipped ?? true,
    ...(o.shieldAP != null ? { shieldAP: o.shieldAP, shieldZones: o.zones || "Т+Р1+Р2", shieldForm: "Ручной щит" } : {})
  }
} });
const forgedArmor = (name, ap, o = {}) => ({ inline: {
  name, type: "armor", img: "icons/svg/item-bag.svg",
  system: {
    armorType: o.armorType || "carapace", head: ap, body: ap + (o.bodyBonus || 0),
    leftArm: ap, rightArm: ap, leftLeg: ap, rightLeg: ap, maxAgility: o.maxAgility ?? 100,
    strengthBonus: o.strengthBonus || 0, wpBonus: 0, quality: "common", availability: o.availability ?? 4,
    weight: o.weight || 0, properties: o.properties || [], propRatings: {}, special: o.special || "Профиль Кузницы Бестиария.", equipped: true
  }
} });
const forgedGear = (name, effect, o = {}) => ({ inline: {
  name, type: "gear", img: "icons/svg/item-bag.svg",
  system: {
    gearCategory: o.category || "misc", availability: o.availability ?? 4, weight: o.weight || 0,
    quantity: 1, quality: "common", description: effect, effect, reminder: "", worn: o.worn || "",
    isRig: false, rig: { comfort: "normal", backSlot: false, slots: [], magLocks: [] }, itemSize: "",
    linkedWeapon: "", qualityEffects: { poor: "", good: "", best: "" }, bonuses: []
  }
} });

const KIT_ALIASES = {
  "weapons:сторожевое копьё": ["Копьё Стража"],
  "weapons:гвардейский болтер": ["Болт-Каст (Копьё Стража)"],
  "weapons:цепной меч": ["Пиломеч"],
  "weapons:психосиловой кинжал": ["Психосиловой Нож"],
  "armor:аурамитовая броня": ["Броня Аурамита"],
  "armor:панцирная броня": ["Лёгкий Панцирь"],
  "armor:силовая броня сороритас": ["Силовая Броня Саббат"],
  "armor:броня ассасина": ["Синскин"],
  "armor:синткожа": ["Синскин"],
  "armor:панцирь механикус": ["Драконья Чешуя"],
  "gear:молитвенник": ["Священный Текст"],
  "gear:навигационные инструменты": { pack: "tools", q: ["Cartograph"] },
  "chemistry:combat stimms": ["Stimm"],
  "psychic-powers:psychic shriek": ["Psychic Scream"]
};
const FORGED_KIT = {
  "gear:небесная доска": () => forgedGear("Скайборд Геллиона", "Летун (12). Позволяет совершать воздушные налёты; профиль движения применяется по правилам Flyer.", { category: "mobility", weight: 8, worn: "Спина" }),
  "weapons:гаусс расщепитель": () => forgedWeapon("Гаусс Расщепитель", { class: "basic", weaponType: "exotic", range: 80, rof: [1,0,0], damage: "1d10+5", damageType: "energy", pen: 5, clip: 30, weight: 4, props: [{ key: "tearing", rating: 0, rating2: 0 }], special: "Гаусс-разложение. Реанимационные протоколы владельца описаны отдельной способностью." }),
  "weapons:гаусс бластер": () => forgedWeapon("Гаусс Бластер", { class: "basic", weaponType: "exotic", range: 100, rof: [1,2,0], damage: "1d10+6", damageType: "energy", pen: 6, clip: 20, weight: 5, props: [{ key: "tearing", rating: 0, rating2: 0 }], special: "Тяжёлое гаусс-оружие Бессмертных." }),
  "weapons:гиперфазовый меч": () => forgedWeapon("Гиперфазовый Меч", { weaponType: "power", damage: "1d10+6", damageType: "energy", pen: 6, balance: 1, weight: 3, props: [{ key: "powerField", rating: 0, rating2: 0 }] }),
  "weapons:щит дисперсии": () => forgedWeapon("Щит Дисперсии", { weaponType: "power", damage: "1d10+4", damageType: "impact", pen: 4, weight: 5, shieldAP: 8, props: [{ key: "defensive", rating: 0, rating2: 0 }, { key: "reinforced", rating: 0, rating2: 0 }] }),
  "weapons:тяжёлый гаусс разрушитель": () => forgedWeapon("Тяжёлый Гаусс Разрушитель", { class: "heavy", weaponType: "exotic", range: 150, rof: [1,0,0], damage: "2d10+8", damageType: "energy", pen: 10, clip: 10, weight: 12, props: [{ key: "tearing", rating: 0, rating2: 0 }] }),
  "weapons:чоппа": () => forgedWeapon("Чоппа", { damage: "1d10+3", pen: 2, weight: 3, special: "Орочье естественное оружие; учитывает бонус Силы владельца." }),
  "weapons:большая шута": () => forgedWeapon("Большая Шута", { class: "heavy", weaponType: "solid", range: 80, rof: [0,3,8], damage: "1d10+4", damageType: "impact", pen: 2, clip: 60, weight: 8 }),
  "weapons:большая дубина": () => forgedWeapon("Большая Чоппа", { damage: "2d10+4", pen: 3, balance: -1, weight: 7, props: [{ key: "reinforced", rating: 0, rating2: 0 }] }),
  "weapons:циклический ионный разрядник": () => forgedWeapon("Циклический Ионный Разрядник", { class: "basic", weaponType: "exotic", range: 60, rof: [1,3,0], damage: "1d10+6", damageType: "energy", pen: 5, clip: 24, weight: 6 }),
  "weapons:плазменная винтовка (тау)": () => forgedWeapon("Плазменная Винтовка Тау", { class: "basic", weaponType: "plasma", range: 80, rof: [1,2,0], damage: "1d10+7", damageType: "energy", pen: 6, clip: 24, weight: 6 }),
  "weapons:гиперфазовые когти": () => forgedWeapon("Серпо-Когти", { damage: "1d10+3", pen: 2, props: [{ key: "tearing", rating: 0, rating2: 0 }], special: "Парное естественное оружие Тиранида." }),
  "weapons:плеватель смерти": () => forgedWeapon("Плеватель Смерти", { class: "basic", weaponType: "exotic", range: 60, rof: [1,3,0], damage: "1d10+5", pen: 4, special: "Живое биооружие; боезапас не ограничен в обычном бою." }),
  "weapons:крушащие когти": () => forgedWeapon("Крушащие Когти", { damage: "2d10+8", pen: 5, weight: 0, props: [{ key: "reinforced", rating: 0, rating2: 0 }, { key: "tearing", rating: 0, rating2: 0 }], special: "Естественное оружие Карнифекса." }),
  "armor:боевая броня тау": () => forgedArmor("Боевая Броня Тау", 6, { bodyBonus: 1, maxAgility: 60, weight: 12, properties: ["sealed"], special: "Броня Огненных Воинов; герметична и оснащена тактическими сенсорами." })
};
function kitRef(pack, q) {
  const query = Array.isArray(q) ? q : [q];
  const key = `${pack}:${String(query[0] || "").toLowerCase()}`;
  if (FORGED_KIT[key]) return FORGED_KIT[key]();
  const alias = KIT_ALIASES[key];
  return { pack: alias?.pack || pack, q: alias?.q || alias || query };
}
const fear = (n, note = "") => trait(`Fear (${n}) / Страх (${n})`, note || `Противники проходят тест против Страха (${n}).`, { fearRating: n }, n);
const unnat = (stat, n, label) => trait(`Unnatural ${stat.toUpperCase()} (${n}) / Сверхъестественная ${label} (${n})`, `+${n} к бонусу характеристики.`, { charBonusStat: stat, charBonusValue: n }, n);
const nat = n => trait(`Natural Armour (${n}) / Естественная Броня (${n})`, `Естественная броня ${n} на всех локациях.`, { armourAll: n }, n);
const size = n => trait(`Size (${n}) / Размер (${n})`, `Модификатор размера ${n}.`, { sizeMod: n }, n);
const notes = (role, tactics, origin = "", special = "") => [
  `Боевая роль: ${role}.\n\nТактика: ${tactics}`,
  origin ? `Происхождение: ${origin}${special ? `. ${special}` : ""}` : "",
  "Профиль создан Кузницей Бестиария. Все предметы остаются редактируемыми на листе актёра."
].filter(Boolean).join("\n\n");
const baseSystem = (race, alignment, c, wounds, skills, extra = {}) => ({
  race, alignment, size: extra.size ?? 0,
  characteristics: CH(c), wounds: { value: wounds, max: wounds, critical: 0, firstAidUsed: false },
  fate: { value: extra.fate ?? 0, max: extra.fate ?? 0 },
  corruption: { value: extra.corruption ?? 0, threshold: 0 }, insanity: { value: extra.insanity ?? 0, threshold: 0 },
  skills: SK(skills), ...extra
});
const record = (id, name, faction, subfaction, role, threat, system, kit, tactics, special = "", tags = []) => ({
  id, name, faction, subfaction, role, threat, forge: true, tags: [...tags, faction, role], special,
  folderParent: faction, folder: subfaction, system: { ...system, notes: `${system.notes || ""}${notes(role, tactics, subfaction, special)}` }, kit
});

// ── Общие расовые пакеты ──────────────────────────────────────────────────────
const ASTARTES_CORE = [
  trait("Nimble (10) / Проворный (10)", "Проворство 10; Чёрный Панцирь учитывается движком.", {}, 10),
  size(1), unnat("s", 4, "Сила"), unnat("t", 4, "Стойкость"),
  trait("Gene-Seed / Геносемя", "Полный набор органов Астартес; эффекты и потери контролируются вкладкой физиологии.")
];
const ELDAR_CORE = [
  trait("Dark Sight / Тёмное Зрение", "Видит в темноте без штрафов."),
  trait("Nimble (10) / Проворный (10)", "Атакующим по нему −A.b к попаданию.", {}, 10),
  unnat("ag", 4, "Ловкость"), unnat("per", 4, "Восприятие"),
  trait("Eldarten / Тело Аэльдари", "Дополнительная Реакция; +4 Инициативы; избегает атаки Орды и «Троек» как одиночные. Долгожитель и устойчив к обычным болезням."),
  trait("Psyker / Псайкер", "Эльдарский Дар. PR определяется боевой ролью; дисциплины выдаются предметами психосил.")
];
const DRU_CORE = [
  ...ELDAR_CORE.slice(0, 4),
  trait("Druchiiten / Тело Друкхари", "Дополнительная Реакция; +4 Инициативы; не страдает от боли и пост-эффектов наркотиков; авто-обнаруживает яды по запаху."),
  trait("Through the Pain / Через Боль", "Копит и тратит Очки Боли по правилам Друкхари вместо Очков Судьбы и Бесчестья."),
  trait("Godless / Безбожник", "Нет Очков Судьбы, Бесчестья и Покровительства.")
];

// ── Астартес: 18 легионов, 71 орден/варбанда, отдельные лояльные и хаоситские роли ──
const loyal = new Set(["I", "V", "VI", "VII", "IX", "X", "XIII", "XVIII", "XIX"]);
const MARINE_C = { ws: 48, bs: 47, s: 43, t: 46, ag: 41, int: 36, per: 40, wp: 43, fel: 36, inf: 30 };
const MARINE_SK = { awareness: "trained", athletics: "trained", dodge: "trained", parry: "trained", intimidate: "knows" };
const marineArmor = armor(["Силовая Броня Астартес", "Power Armour", "Силовая Броня"]);
const termArmor = armor("Мк III Индомитус");
const MARINE_ROLES = [
  { id: "line", name: "Тактический десантник", chaos: "Десантник Хаоса", threat: 4, role: "Линейный боец", tactics: "Держит среднюю дистанцию, использует болтерные очереди и не подставляет фланги.", kit: [gun("Болтер (Астартес)"), gun("Болт Пистолет (Астартес)", { equipped: false }), melee("Боевой Нож Астартес"), marineArmor, tal("Bolter Drill"), tal("True Grit")] },
  { id: "assault", name: "Штурмовой десантник", chaos: "Раптор Хаоса", threat: 4, role: "Штурмовик", tactics: "Быстро сокращает дистанцию, связывает стрелков боем и добивает изолированные цели.", c: { ws: 5, bs: -4, ag: 4 }, kit: [gun("Болт Пистолет (Астартес)"), melee("Пиломеч"), marineArmor, gear(["Прыжковый Ранец", "Jump Pack"]), tal("Swift Attack"), tal("Combat Master")] },
  { id: "heavy", name: "Десантник-опустошитель", chaos: "Хавок Хаоса", threat: 4, role: "Тяжёлая огневая поддержка", tactics: "Занимает огневую позицию и подавляет плотные группы; требует прикрытия в ближнем бою.", c: { ws: -4, bs: 6 }, kit: [gun("Тяжёлый Болтер (Астартес)"), melee("Боевой Нож Астартес"), marineArmor, tal("Bulging Biceps"), tal("Mighty Shot")] },
  { id: "veteran", name: "Ветеран-гвардеец", chaos: "Избранный Хаоса", threat: 5, role: "Элитный боец", tactics: "Уверенно действует на любой дистанции, концентрирует атаки на самом опасном противнике.", c: { ws: 7, bs: 7, t: 3, wp: 5 }, wounds: 5, fate: 1, kit: [gun("Шторм Болтер"), melee("Силовой Меч"), marineArmor, tal("Swift Attack"), tal("Combat Master"), tal("Step Aside")] },
  { id: "assassin", name: "Разведчик-элиминатор", chaos: "Охотник Варбанды", threat: 4, role: "Снайпер и разведчик", tactics: "Выбирает командиров и псайкеров, стреляет из укрытия и меняет позицию после залпа.", c: { ws: -4, bs: 9, per: 7, ag: 3 }, kit: [gun("Сталкер Болтер (Астартес)"), melee("Боевой Нож Астартес"), marineArmor, tal("Marksman"), tal("Deadeye Shot"), tal("Hard Target")] },
  { id: "apothecary", name: "Апотекарий", chaos: "Хирург Варбанды", threat: 5, role: "Полевой медик и поддержка", tactics: "Держится за линейными бойцами, восстанавливает ключевых союзников и защищает геносемя павших.", c: { int: 8, per: 3 }, kit: [gun("Болт Пистолет (Астартес)"), melee("Пиломеч"), marineArmor, gear(["Нартеций", "Narthecium"]), tal("Swift Attack"), ability("Полевой Апотекарий", "Medicae считается экспертным; диагностирует и лечит Астартес без штрафа за физиологию.", 3)] },
  { id: "techmarine", name: "Технодесантник", chaos: "Варп-кузнец", threat: 5, role: "Техножрец и боевая поддержка", tactics: "Использует техночудеса и серво-руку, чинит машины, не расходует когницию на мелкие угрозы.", c: { int: 10, bs: 3 }, tech: true, kit: [gun("Болт Пистолет (Астартес)"), melee("Топор Омниссии"), marineArmor, implant("Servo-Arm"), implant("Mind Impulse"), implant("Potentia"), implant("Luminen Capacitors"), implant("Noospheric Uplink"), tech("Luminen Shock"), tech("Benediction of the Omnissiah"), tal("Weapon-Tech")] },
  { id: "librarian", name: "Библиарий", chaos: "Чернокнижник", threat: 5, role: "Боевой псайкер", tactics: "Поддерживает союзников силой, контролирует толпу и бережёт ресурс манифестации для решающего раунда.", c: { ws: -3, int: 7, wp: 12 }, psy: 4, kit: [gun("Болт Пистолет (Астартес)"), melee("Психосиловой Меч"), marineArmor, psy("Smite"), psy("Iron Arm"), psy("Endurance"), tal("Psy Rating")] },
  { id: "chaplain", name: "Капеллан", chaos: "Тёмный Апостол", threat: 5, role: "Командир и вдохновитель", tactics: "Ведёт штурм лично, поддерживает мораль отряда и выбирает поединок с вражеским лидером.", c: { ws: 7, wp: 8, fel: 7 }, wounds: 4, fate: 1, kit: [gun("Болт Пистолет (Астартес)"), melee("Крозиус Арканум"), marineArmor, tal("Fearless"), tal("Air of Authority"), tal("Iron Discipline")] },
  { id: "terminator", name: "Терминатор первой роты", chaos: "Терминатор Хаоса", threat: 5, role: "Тяжёлая элита", tactics: "Принимает огонь на сверхброню, взламывает узкие проходы и уничтожает тяжёлые цели в упор.", c: { ws: 7, bs: 5, t: 5, ag: -5 }, wounds: 8, fate: 1, kit: [gun("Шторм Болтер"), melee("Силовой Кулак"), termArmor, tal("Swift Attack"), tal("True Grit"), tal("Combat Master")] },
  { id: "captain", name: "Капитан ордена", chaos: "Лорд Хаоса", threat: 6, role: "Командир и мини-босс", tactics: "Командует всем боем, назначает приоритетные цели и сохраняет Очко Судьбы против смертельного удара.", c: { ws: 10, bs: 8, t: 5, wp: 9, fel: 12 }, wounds: 10, fate: 2, kit: [gun("Максима Болтер (Астартес)"), gun("Шторм Болтер"), melee("Реликтовый Клинок"), marineArmor, tal("Air of Authority"), tal("Iron Discipline"), tal("Blademaster"), tal("Combat Master"), fear(1)] }
];

function marineEntries() {
  const out = [];
  for (const legion of LEGIONS) {
    const origins = [{ id: "", name: legion.name, data: legion }, ...legion.chapters.map(ch => ({ id: ch.id, name: ch.name, data: ch }))];
    for (const origin of origins) {
      const isLoyal = loyal.has(legion.id);
      for (const role of MARINE_ROLES) {
        const c = { ...MARINE_C };
        for (const [k, v] of Object.entries(role.c || {})) c[k] += v;
        const wounds = 25 + (role.wounds || 0);
        const extra = {
          size: 1, fate: role.fate || 0, corruption: isLoyal ? 5 : 55,
          geneSeed: { legion: legion.id, chapter: origin.id, lost: [] },
          archetype: isLoyal ? "Брат-Рыцарь" : "Десантник Хаоса",
          ...(role.psy ? { isPsyker: true, psyker: { class: "unbound", rating: role.psy, currentRating: role.psy, sustain: 0 } } : {}),
          ...(role.tech ? { isTechpriest: true, cognition: { value: 10, max: 10, regen: 2 }, energy: { value: 8, max: 8 } } : {})
        };
        const culture = [origin.data.culture || legion.culture, origin.data.curse && `Проклятие: ${origin.data.curse}`].filter(Boolean).join("\n\n");
        const roleName = isLoyal ? role.name : role.chaos;
        const id = `marine:${legion.id}:${origin.id || "root"}:${role.id}`;
        out.push(asVariant(record(id, `${roleName} · ${origin.name}`, isLoyal ? "Космодесант" : "Космодесант Хаоса", origin.name, role.role, role.threat,
          baseSystem("astartes", isLoyal ? "loyalist" : "heretic", c, wounds, { ...MARINE_SK, ...(role.tech ? { techUse: "expert", logic: "trained" } : {}), ...(role.psy ? { psyniscience: "trained" } : {}) }, extra),
          [...ASTARTES_CORE, ability(`Культура: ${origin.name}`, culture, 3), ...role.kit], role.tactics, origin.data.geneseed || legion.geneseed,
          ["астартес", isLoyal ? "лоялист" : "хаос", legion.name, role.id]),
          `marine:${isLoyal ? "loyal" : "chaos"}:${role.id}`, roleName, "Базовые профили",
          origin.id ? origin.name : `${legion.name} (легион)`, legion.name));
      }
    }
  }
  return out;
}


// Шаблон «роль × подфракция»: одна карточка в каталоге, подфракция выбирается в карточке.
// templateId объединяет варианты, variantLabel/variantGroup — пункт и группа в выборе.
function asVariant(rec, templateId, templateName, family, variantLabel, variantGroup) {
  return Object.assign(rec, { templateId, templateName, family, variantLabel, variantGroup });
}

// ── Уникальные отряды легионов (по одному-два на легион; Повелители Ночи — nightLordEntries ниже) ──
const UNIQUE_MARINES = [
  ["I", "deathwing", "Рыцарь Крыла Смерти", 5, "Тяжёлая элита", "Идёт молчаливым строем Терминаторов, принимает удары на щит и добивает булавой Абсолюции.", { ws: 9, t: 6, wp: 6, ag: -5 }, 9, 1, [melee(["Силовая Булава", "Силовой Молот"]), melee("Штурмовой Щит"), termArmor, tal("True Grit"), tal("Combat Master"), ability("Рыцарь Внутреннего Круга", "Иммунен к Страху от демонов ниже Высших; знает тайну Падших и не говорит о ней.", 4)]],
  ["I", "ravenwing", "Чёрный Рыцарь Крыла Ворона", 4, "Мобильный охотник", "Налетает на байке, расстреливает цель из плазменного таллона и уходит прежде ответа.", { bs: 6, ag: 5 }, 4, 0, [gun("Плазменный Пистолет (Астартес)"), melee(["Корвусский Молот", "Силовой Молот", "Боевой Молот"]), marineArmor, tal("Hard Target"), tal("Hip Shooting"), ability("Байк Крыла Ворона", "Сражается верхом на реактивном байке: удвоенная скорость, +10 к Избеганию стрельбы на скорости.", 3)]],
  ["V", "outrider", "Охотник Белых Шрамов", 4, "Кавалерия и налёт", "Атакует на полном ходу, рубит силовой саблей и не даёт противнику закрепиться.", { ws: 6, ag: 6 }, 4, 0, [gun("Болт Пистолет (Астартес)"), melee(["Силовая Сабля", "Сабля"]), marineArmor, tal("Swift Attack"), tal("Hard Target"), ability("Наездник Чогориса", "Натиск на байке: +2 м к Натиску и +1 Dmg первой атакой.", 3)]],
  ["VI", "thunderwolf", "Волчий Гвардеец на Громовом Волке", 5, "Ударная кавалерия", "Врезается в строй верхом на огромном волке, рубит морозным клинком и рвёт врагов клыками зверя.", { ws: 10, s: 4, t: 4 }, 8, 1, [melee(["Морозный Осколок", "Силовой Меч"]), melee("Штурмовой Щит"), marineArmor, tal("Swift Attack"), tal("Berserk Charge"), fear(1), ability("Громовой Волк", "Скакун атакует отдельно: укус 1d10+8 R, Pen 3; волк чует врагов на 50 м.", 4)]],
  ["VII", "breacher", "Штурмовой Ветеран Кулаков", 5, "Осадный штурмовик", "Ведёт пролом под абордажным щитом и вскрывает укрепления громовым молотом.", { ws: 7, t: 4 }, 6, 1, [gun("Болтер (Астартес)"), melee("Громовой Молот"), melee("Абордажный Щит"), marineArmor, tal("True Grit"), tal("Combat Master"), ability("Наука Осады", "+10 к атакам по укреплениям и укрытиям; заряды и проломы ставит вдвое быстрее.", 3)]],
  ["IX", "sanguinary", "Сангвинарный Гвардеец", 5, "Элитная гвардия", "Пикирует на прыжковом ранце, разит ангельским клинком и защищает командование Ордена.", { ws: 10, ag: 5, fel: 4 }, 7, 1, [melee(["Силовой Меч", "Силовая Глефа"]), gun("Инферно Пистолет (Астартес)"), marineArmor, gear(["Прыжковый Ранец", "Jump Pack"]), tal("Lightning Attack"), tal("Blademaster"), fear(1)]],
  ["IX", "deathcompany", "Брат Роты Смерти", 4, "Безумный берсерк", "Охвачен Чёрной Яростью: игнорирует раны, бросается на ближайшего врага и не слушает приказов.", { ws: 8, s: 4, int: -10 }, 6, 0, [melee("Силовой Топор"), gun("Болт Пистолет (Астартес)"), marineArmor, gear(["Прыжковый Ранец", "Jump Pack"]), tal("Frenzy"), tal("Berserk Charge"), tal("Fearless"), ability("Чёрная Ярость", "Не может отступать и игнорирует Страх; продолжает сражаться с Отрицательными Ранами до конца боя.", 4)]],
  ["X", "ironfather", "Железный Отец", 5, "Техножрец-командир", "Ведёт клан, чинит машины прямо в бою и ломает врагов серво-руками.", { int: 9, t: 6, wp: 6 }, 8, 1, [gun("Болт Пистолет (Астартес)"), melee("Топор Омниссии"), marineArmor, implant("Servo-Arm"), implant("Mind Impulse"), tal("Weapon-Tech"), tal("True Grit"), ability("Плоть Слаба", "Броня из бионики: +2 AP на всех зонах, иммунен к Кровотечению.", 4)]],
  ["XIII", "honourguard", "Почётный Страж Ультрамара", 5, "Гвардия командира", "Неотступно держится у командира, перехватывает удары и разит силовой секирой.", { ws: 9, t: 4, wp: 5 }, 7, 1, [melee("Силовой Топор"), gun("Болт Пистолет (Астартес)"), marineArmor, tal("Bodyguard"), tal("Combat Master"), tal("Iron Discipline")]],
  ["XVIII", "firedrake", "Огнерождённый Дракон", 5, "Тяжёлая элита", "Терминатор с огнемётом и громовым молотом: выжигает пехоту и встречает тяжёлых врагов в упор.", { ws: 7, t: 7, ag: -5 }, 9, 1, [gun("Тяжёлый Огнемёт (Астартес)"), melee("Громовой Молот"), termArmor, tal("True Grit"), ability("Огненная Закалка", "Иммунен к Flame и урону огнём; огнемёты в его руках +2 Dmg.", 4)]],
  ["XIX", "shadow", "Ветеран Авангарда Ворона", 5, "Скрытный штурмовик", "Падает из тени на прыжковом ранце, вскрывает командира молниевыми когтями и исчезает.", { ws: 9, ag: 7, per: 5 }, 6, 1, [melee("Молниевые Когти"), marineArmor, gear(["Прыжковый Ранец", "Jump Pack"]), tal("Lightning Attack"), tal("Hard Target"), ability("Тень Ворона", "+20 к Stealth в тени; первая атака из скрытности — по Застигнутому Врасплох.", 4)]],
  ["III", "noise", "Шумовой Десантник", 4, "Звуковая поддержка", "Пьяный от какофонии, бьёт звуковым бластером по строю и наслаждается каждым криком.", { bs: 6, per: 4 }, 5, 0, [gun("Звуковой Бластер"), melee("Боевой Нож Астартес"), marineArmor, tal("Mighty Shot"), ability("Метка Слаанеш", "Иммунен к Страху и Оглушению звуком; +10 к атакам по оглушённым целям.", 4)]],
  ["IV", "obliterator", "Облитератор", 6, "Живая артиллерия", "Тело слилось с оружием: выращивает нужный ствол под цель и шагает сквозь огонь.", { bs: 8, s: 8, t: 10, ag: -10 }, 18, 1, [nat(4), size(2), gun("Мельтаган (Астартес)"), gun("Плазмаган (Астартес)"), melee("Силовой Кулак"), tal("Mighty Shot"), fear(2), ability("Вирус Облитератора", "Раз в Раунд может сменить оружие на любое оружие Астартес до R4 без действия.", 5)]],
  ["XII", "berzerker", "Берсерк Кхорна", 4, "Рукопашный безумец", "Мчится к ближайшему врагу с ревом «Кровь Кровавому Богу!» и рубит цепной секирой без пощады.", { ws: 10, s: 4, int: -8 }, 6, 0, [melee("Пилосекира"), gun("Болт Пистолет (Астартес)"), marineArmor, tal("Frenzy"), tal("Berserk Charge"), tal("Swift Attack"), ability("Гвозди Мясника", "Иммунен к Страху; в Ярости +1 атака в ближнем бою, но не может стрелять.", 4)]],
  ["XIV", "plague", "Чумной Десантник", 4, "Несокрушимая пехота", "Медленно и неумолимо наступает сквозь огонь, распространяет мор чумным ножом.", { t: 8, ag: -4 }, 8, 0, [gun("Болтер (Астартес)"), melee("Чумной Нож"), marineArmor, nat(2), tal("True Grit"), ability("Дар Нургла", "Игнорирует первые 2 урона каждого попадания; иммунен к ядам и болезням.", 4)]],
  ["XIV", "blightlord", "Терминатор Чумного Лорда", 5, "Тяжёлая элита", "Терминатор Гвардии Смерти: шагает в облаке мух, выдерживает всё и рубит гниющей секирой.", { ws: 6, t: 10, ag: -6 }, 12, 1, [gun("Комби-Болтер (Астартес)"), melee("Силовой Топор"), termArmor, nat(2), tal("True Grit"), fear(1), ability("Облако Мух", "Атакующие в ближнем бою получают −10; дар Нургла: игнорирует первые 2 урона попадания.", 5)]],
  ["XV", "rubric", "Рубрикант", 4, "Пустая оболочка", "Пыль в доспехе, ведомая волей колдуна: стреляет инферно-зарядами и не знает страха.", { bs: 5, wp: 10 }, 6, 0, [gun("Болтер (Астартес)"), marineArmor, tal("Fearless"), ability("Рубрика Аримана", "Нет Ран как у живого: игнорирует Шок, Страх и Оглушение; болтер стреляет инферно-зарядами (+2 Pen, Warp Weapon).", 4)]],
  ["XV", "scarab", "Терминатор Скарабеев", 5, "Пустая элита", "Древние воины Тысячи Сынов в терминаторской броне: несокрушимы и ведомы колдовской волей.", { ws: 6, t: 6, wp: 10, ag: -5 }, 10, 1, [gun("Комби-Болтер (Астартес)"), melee("Психосиловой Топор"), termArmor, tal("Fearless"), ability("Рубрика Аримана", "Игнорирует Шок, Страх и Оглушение; Warp Weapon на всём оружии.", 5)]],
  ["XVI", "justaerin", "Терминатор Юстаэрин", 5, "Элитная гвардия Абаддона", "Чёрные терминаторы Магистра Войны: разят молниевыми когтями и не отступают.", { ws: 9, t: 6, wp: 6, ag: -5 }, 11, 1, [melee("Молниевые Когти"), gun("Комби-Болтер (Астартес)"), termArmor, tal("Combat Master"), tal("True Grit"), fear(1)]],
  ["XVII", "possessed", "Одержимый", 5, "Демонический штурмовик", "Тело — обитель демона: рвёт врагов когтями и щупальцами, не чувствуя боли.", { ws: 8, s: 6, t: 6, int: -10 }, 10, 0, [nat(3), melee(["Демонические Когти", "Молниевые Когти"]), marineArmor, tal("Frenzy"), fear(2), ability("Демон Внутри", "Daemonic: игнорирует урон без Warp Weapon/Sanctified сверх половины (окр.▲); мутация по выбору ГМа.", 5)]],
  ["XX", "headhunter", "Охотник за Головами Альфа Легиона", 4, "Диверсант", "Внедряется под чужой личиной, устраняет офицера и исчезает в общей суматохе.", { bs: 6, ag: 5, fel: 5 }, 4, 0, [gun("Комби-Мельта (Астартес)"), melee("Боевой Нож Астартес"), marineArmor, tal("Hard Target"), tal("Deadeye Shot"), ability("Гидра Доминатус", "+20 к Deceive при маскировке; первая атака из засады — по Застигнутому Врасплох.", 4)]]
];
function marineUniques() {
  return UNIQUE_MARINES.map(([legionId, id, name, threat, role, tactics, mod, woundBonus, fate, kit]) => {
    const legion = LEGIONS.find(l => l.id === legionId);
    const isLoyal = loyal.has(legionId);
    const c = { ...MARINE_C };
    for (const [k, v] of Object.entries(mod)) c[k] += v;
    const extra = { size: 1, fate, corruption: isLoyal ? 5 : 60, geneSeed: { legion: legionId, chapter: "", lost: [] },
      archetype: isLoyal ? "Брат-Рыцарь" : "Десантник Хаоса" };
    return record(`marine-unique:${legionId}:${id}`, name, isLoyal ? "Космодесант" : "Космодесант Хаоса", legion?.name || legionId, role, threat,
      baseSystem("astartes", isLoyal ? "loyalist" : "heretic", c, 25 + woundBonus, MARINE_SK, extra),
      [...ASTARTES_CORE, ability(`Культура: ${legion?.name || legionId}`, legion?.culture || "", 3), ...kit], tactics, legion?.geneseed || "",
      ["астартес", isLoyal ? "лоялист" : "хаос", legion?.name || "", "уникальный", id]);
  });
}

// ── Аэльдари: миры-корабли и корсарские банды ─────────────────────────────────
const ELDAR_C = { ws: 43, bs: 45, s: 31, t: 32, ag: 49, int: 39, per: 46, wp: 43, fel: 36, inf: 20 };
const ELDAR_SK = { awareness: "trained", acrobatics: "trained", dodge: "trained", parry: "trained", stealth: "knows" };
const AELDARI_ROLES = [
  { id: "guardian", name: "Страж", threat: 3, role: "Линейная пехота", tactics: "Перемещается между укрытиями и сосредотачивает сюрикеновый огонь на одной цели.", kit: [gun("Сюрикен Катапульта Стража"), armor("Броня Стража"), tal("Eldar Weapon Training")] },
  { id: "ranger", name: "Рейнджер", corsair: "Корсарский Следопыт", threat: 4, role: "Снайпер и разведчик", tactics: "Остаётся скрытым, снимает офицеров и наблюдателей дальними точными выстрелами.", c: { bs: 7, per: 5 }, kit: [gun("Длинная Винтовка Рейнджера"), armor("Рейнджерская Плетёная Броня"), tal("Marksman"), tal("Deadeye Shot"), tal("Hard Target")] },
  { id: "avenger", name: "Мстящий Аспект", corsair: "Корсарский Воин", threat: 4, role: "Манёвренная элитная пехота", tactics: "Даёт плотный залп и сразу меняет позицию; не принимает затяжной ближний бой.", c: { bs: 5, ws: 3 }, kit: [gun("Сюрикен Катапульта Мстителей"), armor("Броня Зловещего Мстителя"), tal("Bolter Drill"), tal("Hip Shooting")] },
  { id: "banshee", name: "Воющая Баньши", corsair: "Корсарский Дуэлянт", threat: 4, role: "Быстрый штурмовик", tactics: "Использует скорость и маску Баньши, разрезает строй и блокирует реакции противника.", c: { ws: 9, ag: 6 }, kit: [melee("Меч Воющей Баньши"), gun("Сюрикен Пистолет (Murehk)"), armor("Броня Воющей Баньши"), tal("Lightning Attack"), tal("Step Aside"), tal("Combat Master")] },
  { id: "scorpion", name: "Жалящий Скорпион", threat: 4, role: "Скрытный штурмовик", tactics: "Заходит с фланга, атакует из скрытности и сокрушает тяжёлую пехоту клешнёй.", c: { ws: 7, s: 7, t: 4 }, kit: [melee("Пиломеч Скорпиона"), melee("Скорпионья Клешня"), gun("Сюрикен Пистолет (Murehk)"), armor("Броня Жалящего Скорпиона"), tal("Swift Attack"), tal("Furious Assault")] },
  { id: "reaper", name: "Тёмный Жнец", corsair: "Корсарский Опустошитель", threat: 5, role: "Тяжёлая огневая поддержка", tactics: "Удерживает дальние линии огня и разрушает укрытия и тяжёлые доспехи.", c: { bs: 10, t: 5, ag: -4 }, kit: [gun("Ракетница Жнеца"), armor("Броня Тёмного Жнеца"), tal("Mighty Shot"), tal("Crack Shot"), tal("Bulging Biceps")] },
  { id: "warlock", name: "Варлок", corsair: "Корсарский Псайкер", threat: 5, role: "Психическая поддержка", tactics: "Усиливает аспектных воинов, ставит защитные силы и атакует после подготовки позиции.", c: { wp: 12, int: 6 }, psy: 5, kit: [melee("Психокостяной Меч"), gun("Сюрикен Пистолет (Murehk)"), armor("Рунная Броня"), psy("Destructor"), psy("Embolden"), psy("Protect"), tal("Psy Rating")] },
  { id: "farseer", name: "Провидец", threat: 6, role: "Мастер психического боя", tactics: "Управляет боем через прорицание, перебросы и контроль; не остаётся без охраны.", c: { ws: -4, bs: -3, wp: 17, int: 12 }, psy: 7, fate: 2, kit: [melee("Психокостяной Посох"), gun("Пистолет Провидца Рока"), armor("Броня Провидца"), psy("Guide"), psy("Doom"), psy("Fortune"), psy("Mind War"), tal("Psy Rating"), fear(1)] },
  { id: "autarch", name: "Аутарх", corsair: "Князь Корсаров", threat: 6, role: "Командир и универсал", tactics: "Перестраивает тактику под противника, лично устраняет командиров и сохраняет резерв.", c: { ws: 10, bs: 10, ag: 6, fel: 10 }, wounds: 7, fate: 2, kit: [gun("Звёздная Винтовка"), melee("Психокостяная Глефа"), armor("Эльдарская Пустотная Броня"), tal("Air of Authority"), tal("Combat Master"), tal("Lightning Attack"), tal("Step Aside")] }
];
function parseMods(raw) {
  const out = {};
  const key = { WS: "ws", BS: "bs", S: "s", T: "t", A: "ag", I: "int", P: "per", W: "wp", F: "fel" };
  for (const part of String(raw || "").split(",")) {
    const m = part.match(/([+–−-])\s*(\d+)\s*(?:Cor\s*)?(WS|BS|S|T|A|I|P|W|F)(?:\s*\/\s*(WS|BS|S|T|A|I|P|W|F))?/i);
    if (!m) continue;
    const value = (m[1] === "+" ? 1 : -1) * Number(m[2]);
    for (const k of [m[3], m[4]].filter(Boolean)) out[key[k.toUpperCase()]] = (out[key[k.toUpperCase()]] || 0) + value;
  }
  return out;
}
function aeldariEntries() {
  const out = [];
  const origins = [
    ...AELDARI_WORLDS.map(o => ({ ...o, kind: "world" })),
    ...AELDARI_CORSAIR_BANDS.map(o => ({ ...o, kind: "corsair" }))
  ];
  for (const origin of origins) for (const role of AELDARI_ROLES) {
    if (origin.kind === "corsair" && !role.corsair) continue;
    const c = { ...ELDAR_C };
    for (const [k, v] of Object.entries(role.c || {})) c[k] += v;
    for (const [k, v] of Object.entries(parseMods(origin.chars))) if (c[k] != null) c[k] += v;
    const roleName = origin.kind === "corsair" ? role.corsair : role.name;
    const faction = origin.kind === "corsair" ? "Корсары Аэльдари" : "Аэльдари";
    const extra = { fate: role.fate || 1, world: origin.kind === "world" ? origin.id : "", band: origin.kind === "corsair" ? origin.id : "", ...(role.psy ? { isPsyker: true, psyker: { class: "unbound", rating: role.psy, currentRating: role.psy, sustain: 0 } } : {}) };
    out.push(asVariant(record(`aeldari:${origin.id}:${role.id}`, `${roleName} · ${origin.label}`, faction, origin.label, role.role, role.threat,
      baseSystem("azuriane", "", c, 18 + (role.wounds || 0), { ...ELDAR_SK, ...(role.psy ? { psyniscience: "expert" } : {}) }, extra),
      [...ELDAR_CORE, ability(`Происхождение: ${origin.label}`, origin.special, 3), ...role.kit], role.tactics, origin.chars, ["аэльдари", origin.kind, role.id]),
      `aeldari:${origin.kind}:${role.id}`, roleName, origin.kind === "corsair" ? "Базовые профили банд" : "Базовые профили миров-кораблей",
      origin.label, origin.kind === "corsair" ? "Корсарские банды" : "Миры-корабли"));
  }
  return out;
}

// ── Друкхари: отдельные боевые линии Кабалов, Культов и Ковенов ───────────────
const DRU_C = { ws: 46, bs: 46, s: 33, t: 34, ag: 51, int: 37, per: 45, wp: 40, fel: 37, inf: 25 };
const DRU_SK = { awareness: "trained", acrobatics: "trained", dodge: "trained", parry: "trained", deceive: "knows", intimidate: "knows" };
const DRU_ROLES = {
  kabal: [
    { id: "warrior", name: "Кабалитский Воин", threat: 3, role: "Линейный рейдер", tactics: "Бьёт осколочными очередями из-за гравитехники и не вступает в честный бой.", kit: [gun("Осколочная Винтовка"), melee("Тычковый Кинжал Друкхари"), armor("Кабалитская Броня"), tal("Eldar Weapon Training")] },
    { id: "trueborn", name: "Истиннорождённый Ветеран", threat: 4, role: "Элитный стрелок", tactics: "Концентрирует токсичный огонь на наиболее дорогой цели и использует превосходство в снаряжении.", c: { ws: 4, bs: 7, fel: 5 }, kit: [gun("Осколкарабин"), melee("Ядовитый Клинок"), armor("Кабалитская Броня"), tal("Deadeye Shot"), tal("Crack Shot")] },
    { id: "heavy", name: "Кабалитский Опустошитель", threat: 4, role: "Противотанковая поддержка", tactics: "Выбирает тяжёлую броню и технику, стреляет с дальней дистанции под прикрытием воинов.", c: { bs: 7 }, kit: [gun("Тёмное Копьё"), armor("Кабалитская Броня"), tal("Bulging Biceps"), tal("Mighty Shot")] },
    { id: "sybarite", name: "Сибарит", threat: 4, role: "Командир рейдеров", tactics: "Координирует огонь кабалитов и добивает ослабленную цель агонайзером.", c: { ws: 5, bs: 5, fel: 7 }, wounds: 4, kit: [gun("Осколочный Пистолет"), melee("Агонайзер"), armor("Кабалитская Броня"), tal("Air of Authority"), tal("Swift Attack")] },
    { id: "incubus", name: "Инкуб", threat: 5, role: "Тяжёлый дуэлянт", tactics: "Идёт к вражескому чемпиону под защитой лат, режет линию клэйвом и парированием.", c: { ws: 12, bs: -5, s: 6, t: 6, ag: 3 }, wounds: 8, kit: [melee("Клэйв"), armor("Латы Инкуба"), tal("Lightning Attack"), tal("Blademaster"), tal("Combat Master")] },
    { id: "archon", name: "Архонт", threat: 6, role: "Командир и мини-босс", tactics: "Не принимает равный поединок: использует слуг, поля, яды и внезапную атаку клинком.", c: { ws: 10, bs: 9, ag: 8, int: 10, fel: 12 }, wounds: 9, fate: 0, kit: [gun("Бласт Пистолет (Друкхари)"), melee("Клинок Обдиратель"), armor("Призрачная Броня"), chem("Combat Stimms"), tal("Lightning Attack"), tal("Step Aside"), tal("Air of Authority"), fear(1)] }
  ],
  wych: [
    { id: "wych", name: "Ведьма Арены", threat: 4, role: "Быстрый рукопашник", tactics: "Обходит тяжёлых противников, использует уворот и серию точных ударов.", c: { ws: 7, bs: -4, ag: 8 }, kit: [melee("Ведьмин Клинок (Друкхари)"), gun("Осколочный Пистолет"), armor("Ведьмин Костюм"), tal("Lightning Attack"), tal("Step Aside"), tal("Combat Master")] },
    { id: "beast", name: "Укротитель", threat: 4, role: "Контроль поля и звери", tactics: "Держится за зверями и направляет их на стрелков, не принимая удар сам.", c: { fel: 8, per: 5 }, kit: [gun("Осколочный Пистолет"), melee("Электрокоррозивный Хлыст"), armor("Ведьмин Костюм"), tal("Air of Authority"), ability("Вожак Зверей", "Командует зверями Укротителя по правилам элитного архетипа.", 3)] },
    { id: "hellion", name: "Геллион", threat: 4, role: "Воздушный налётчик", tactics: "Атакует сверху, проносится мимо строя и обрывает попытки отступления.", c: { ws: 5, ag: 6 }, kit: [melee("Адская Глефа"), gun("Осколкарабин"), armor("Ведьмин Костюм"), gear(["Небесная Доска", "Skyboard"]), tal("Swift Attack"), tal("Hard Target")] },
    { id: "hekatrix", name: "Гекатрикс", threat: 5, role: "Чемпион арены", tactics: "Провоцирует поединок, связывает сильнейшего и использует реакции для серии контратак.", c: { ws: 12, ag: 9, fel: 6 }, wounds: 6, kit: [melee("Гекатрийский Клинок (Друкхари)"), melee("Осколочная Сеть"), armor("Ведьмин Костюм"), tal("Lightning Attack"), tal("Blademaster"), tal("Counter Attack")] },
    { id: "succubus", name: "Суккуб", threat: 6, role: "Мастер дуэли и мини-босс", tactics: "Убивает лидера стремительной серией, уклоняется от ответа и питается болью зрителей.", c: { ws: 16, ag: 12, per: 5, fel: 9 }, wounds: 10, kit: [melee("Клинок Суккуба"), melee("Бритвоцеп"), armor("Призрачная Броня"), chem("Combat Stimms"), tal("Lightning Attack"), tal("Blademaster"), tal("Step Aside"), fear(1)] }
  ],
  coven: [
    { id: "wrack", name: "Развалина", threat: 3, role: "Пехота Ковена", tactics: "Заходит с ближней дистанции, использует токсичные хирургические инструменты и не отступает.", c: { ws: 2, bs: -8, t: 7, wp: 5 }, kit: [melee("Рука-Ножницы"), melee("Перчатка Плоти"), armor("Затвердевшая Кожа"), tal("Frenzy"), tal("True Grit")] },
    { id: "grotesque", name: "Гротеск", threat: 5, role: "Живой таран", tactics: "Принимает урон и ломает строй; должен быть остановлен сосредоточенным огнём до контакта.", c: { ws: 4, bs: -15, s: 19, t: 19, ag: -8 }, wounds: 22, size: 1, kit: [unnat("s", 4, "Сила"), unnat("t", 4, "Стойкость"), size(1), melee("Ампутатор"), nat(3), tal("Frenzy"), fear(1)] },
    { id: "haemonculus", name: "Гемункул", threat: 6, role: "Алхимик и мини-босс", tactics: "Использует слуг как живой щит, отравляет толпу и сохраняет особые снадобья для чемпионов.", c: { ws: 5, int: 18, per: 8, wp: 8 }, wounds: 8, haem: 3, kit: [gun("Сглаз-винтовка"), melee("Перчатка Плоти"), armor("Психокостяной Тканый Костюм"), chem("Combat Stimms"), tal("Lightning Attack"), fear(2), ability("Идеал Плоти: ступень 3", "Использует ступени Гемункула, таблицы Идеала Плоти и Идеала Варпа на листе персонажа.", 4)] },
    { id: "master", name: "Мастер Боли", threat: 6, role: "Поддержка и контроль", tactics: "Усиливает гротесков и развалин, лишает противника действий ядами и хирургическими инструментами.", c: { int: 12, fel: 8, wp: 7 }, wounds: 6, kit: [gun("Оссефактор"), melee("Ампутатор"), armor("Затвердевшая Кожа"), chem("Combat Stimms"), tal("Air of Authority"), tal("True Grit")] }
  ]
};
function drukhariEntries() {
  const out = [];
  const families = [["kabal", DRUKHARI_KABALS], ["wych", DRUKHARI_WYCH_CULTS], ["coven", DRUKHARI_COVENS]];
  for (const [kind, origins] of families) for (const origin of origins) for (const role of DRU_ROLES[kind]) {
    const c = { ...DRU_C };
    for (const [k, v] of Object.entries(role.c || {})) c[k] += v;
    for (const [k, v] of Object.entries(parseMods(origin.chars))) if (c[k] != null) c[k] += v;
    const extra = { size: role.size || 0, fate: 0, corruption: 20, drukhariFaction: origin.id,
      ...(kind === "coven" && role.id === "wrack" ? { subrace: "wrack" } : {}),
      ...(role.haem ? { archetype: "Гемункул", haemonculus: { stage: role.haem, flesh: [], warp: [] } } : {}) };
    const family = { kabal: "Кабалы", wych: "Культы Ведьм", coven: "Ковены" }[kind];
    out.push(asVariant(record(`dru:${kind}:${origin.id}:${role.id}`, `${role.name} · ${origin.label}`, "Друкхари", origin.label, role.role, role.threat,
      baseSystem("drukhari", "", c, 18 + (role.wounds || 0), DRU_SK, extra),
      [...DRU_CORE, ability(`Происхождение: ${origin.label}`, origin.special, 3), ...role.kit], role.tactics, origin.chars, ["друкхари", kind, role.id]),
      `dru:${kind}:${role.id}`, role.name, `${family} — базовые профили`, origin.label, family));
  }
  return out;
}

// ── Особые прегены: организации Империума, Комморраг и прочие угрозы ──────────
const HUMAN_C = { ws: 38, bs: 39, s: 35, t: 37, ag: 37, int: 37, per: 38, wp: 39, fel: 35, inf: 30 };
const HUMAN_SK = { awareness: "trained", dodge: "trained", parry: "trained", athletics: "knows" };
// ── Повелители Ночи (Liber Noctis): отряды Легиона, элита и смертные слуги ──
const NL_SUB = "Повелители Ночи";
const nlArch = (key) => NL_ARCHETYPES[key];
const nlEliteTraits = (name) => (NL_ELITES.find(e => e.name === name)?.traits || []).map(([n, b]) => trait(n, b));
const nlArchTrait = (key) => { const a = nlArch(key); return a?.trait ? [trait(a.trait.name, a.trait.benefit)] : []; };
const nlCulture = ability("Культура: Повелители Ночи", "«Тактика Террора»: +10 к атакам по Запуганным, Оглушённым, Паникующим и Подавленным целям; +2 Успеха к тестам создания Ужаса. Оккулоб: Dark Sight.", 3);
const NL_MARINES = [
  ["claw", "Брат Когтя", 4, "Линейный боец Когтя", "Действует в паре с братом: оба бьют одну цель, добивают Подавленных и уходят в темноту, если Ужас гаснет.", {}, 0, 0,
    [gun("Болтер «Полночь» (Астартес)"), gun("Болт Пистолет (Астартес)", { equipped: false }), melee("Пиломеч"), marineArmor, gear("Цепи Трофеев"), tal("Bolter Drill"), ...nlArchTrait("nl01")]],
  ["raptor", "Ночной Раптор", 4, "Штурмовик с прыжковым ранцем", "Падает из темноты на изолированную цель, визжит по воксу и снова уходит в небо до ответного залпа.", { ws: 5, bs: -4, ag: 4 }, 0, 0,
    [gun("Болт Пистолет (Астартес)"), melee("Когти Ночи"), marineArmor, gear("Прыжковый Ранец «Ночной Крик»"), gear("Вокс-Визгун"), tal("Swift Attack"), tal("Hard Target"), ...nlArchTrait("nl02")]],
  ["hunter", "Ночной Охотник", 4, "Снайпер и разведчик", "Называет обречённых до боя, стреляет из укрытия во тьме и меняет позицию после каждой казни.", { bs: 8, per: 6, ag: 3, ws: -4 }, 0, 0,
    [gun("Сталкер Болтер (Астартес)"), melee("Боевой Нож Астартес"), marineArmor, gear("Глушитель Света"), tal("Marksman"), tal("Deadeye Shot"), ...nlArchTrait("nl03")]],
  ["torturer", "Мучитель", 4, "Допрос и террор", "Держится позади Когтя с пленником; транслирует крики по воксу и вскрывает врага Пыточным Набором.", { int: 5, wp: 4 }, 0, 0,
    [gun("Болт Пистолет (Астартес)"), melee("Тесак Мясника"), melee("Цепь с Крюками", { equipped: false }), marineArmor, gear("Пыточный Набор"), gear("Кровавый Знак"), ...nlArchTrait("nl04")]],
  ["atramentar", "Атраментар", 6, "Тяжёлая элита (терминатор)", "Телепортируется в сердце врага, держит стену в узком проходе и бьёт по командованию.", { ws: 9, bs: 5, t: 6, ag: -5 }, 9, 1,
    [gun("Шторм Болтер"), melee("Силовой Кулак"), termArmor, tal("True Grit"), tal("Horned Silhouette"), tal("Teleport Ambush"), ...nlEliteTraits("Атраментар"), fear(1)]],
  ["lord", "Повелитель Когтя", 5, "Командир и мини-босс", "Первым врезается в строй, назначает Добычу и пробивает её Первым Клинком, гоняет Коготь Приказами и не оставляет раненых братьев.", { ws: 9, bs: 7, wp: 8, fel: 8 }, 8, 1,
    [gun("Болт Пистолет (Астартес)"), melee(["Молниевые Когти", "Силовой Меч"]), marineArmor, tal("Frontline Commander"), tal("Into the Jaws of Hell"), tal("Combat Master"), tal("Pincer"), tal("Battle Rage"), ...nlEliteTraits("Повелитель Когтя"), fear(2)]],
  ["winged", "Крылатый Ужас", 5, "Элитный охотник неба", "Пикирует первым, уносит жертву в ночь и визжит над полем боя, ломая строй.", { ws: 8, ag: 6, t: 3 }, 6, 1,
    [gun("Визг-Пистолет (Астартес)"), melee("Когти Ночи"), marineArmor, gear("Прыжковый Ранец «Ночной Крик»"), tal("Talon Dive"), tal("Carry Off"), ...nlEliteTraits("Крылатый Ужас"), fear(1)]],
  ["flayer", "Свежеватель", 5, "Апотекарий-палач", "Срезает трофеи с живых, держит пленников живыми и собирает геносемя павших — своих и чужих.", { int: 7, ws: 5, per: 3 }, 5, 1,
    [gun("Болт Пистолет (Астартес)"), melee("Тесак Мясника"), marineArmor, gear(["Нартеций", "Narthecium"]), gear("Плащ из Кожи"), tal("Surgical Strike"), tal("Keep Them Breathing"), ...nlEliteTraits("Свежеватель")]],
  ["sorcerer", "Колдун Нострамо", 5, "Псайкер тьмы", "Гасит свет психическим покровом, шепчет кошмары во тьме и держится за спинами братьев.", { ws: -3, int: 7, wp: 12 }, 4, 1,
    [gun("Болт Пистолет (Астартес)"), melee("Психосиловой Меч"), marineArmor, psy("Smite"), tal("Shroud of Night"), tal("Psy Rating"), ...nlEliteTraits("Колдун Нострамо")], 4],
  ["contekar", "Контекар", 5, "Терминатор нострамской знати", "Держится у знамени, презирает низших и выжигает за собой землю, стирая в пыль знамёна, храмы и укрепления врага.", { ws: 8, bs: 6, wp: 6 }, 7, 1,
    [gun("Шторм Болтер"), melee(["Нострамская Пилоглефа", "Силовой Меч"]), termArmor, gear("Знамя Нострамо"), tal("Contempt for the Lesser"), tal("Raze and Ruin"), ...nlEliteTraits("Контекар"), fear(1)]],
  ["terror", "Палач Отряда Ужаса", 5, "Казнь и запугивание", "Приходит за одной целью по Приговору, отрубает голову на глазах её людей и оставляет Знак Кровавой Ладони.", { ws: 9, s: 3, wp: 5 }, 6, 1,
    [gun("Болт Пистолет (Астартес)"), melee(["Силовой Топор", "Цепной Топор"]), marineArmor, gear("Красные Латные Перчатки"), gear("Кровавый Знак"), tal("Headsman"), tal("Head Hunter"), ...nlEliteTraits("Отряд Ужаса"), fear(1)]]
];
const NL_SERVANTS = [
  ["serf", "nl05", "Палубный Серв", 2, "Проводник и рабочий", "Знает палубы корабля Легиона, ведёт абордажников и прячется в шахтах при первом выстреле.", {}, 0, [gun("Стаб Револьвер"), melee("Нож"), tal("Catfall"), tal("Paranoia")]],
  ["herald", "nl06", "Глашатай Ужаса", 3, "Создаёт Ужас сцены", "Развешивает тела, вещает по воксу ультиматумы и ломает волю Орд до прихода Когтя.", { fel: 6, wp: 4 }, 2, [gun("Лазпистолет"), melee("Нож"), gear("Вокс-Визгун"), gear("Кровавый Знак"), tal("Air of Authority"), tal("Disturbing Voice")]],
  ["thug", "nl07", "Нострамский Головорез", 2, "Ударная толпа во тьме", "Нападает в полутьме на тех, кто уже напуган; рядом с хозяином не бежит.", { ws: 5, s: 3 }, 2, [gun(["Автопистолет", "Стаб Револьвер"]), melee(["Цепной Нож", "Нож"]), tal("Street Fighting"), tal("Double Team")]],
  ["chronicler", "nl08", "Летописец Приговоров", 2, "Свидетель казни", "Держится за Повелителем Ночи, записывает приговоры и находит слабость обречённых.", { int: 8, per: 4 }, 0, [gun("Лазпистолет"), melee("Нож"), tal("Total Recall"), tal("Clues from the Crowds")]],
  ["arbiter", "nl09", "Арбитр-Отступник", 3, "Каратель и подавление", "Бывший судья Арбитрес: вскрывает частоты улья, гасит свет и оглушает цель шоковой булавой со щитом.", { t: 5, per: 4, ws: 4 }, 2, [gun("Дробовик Пистолет"), melee(["Шоковая Булава", "Силовая Булава"]), melee("Штурмовой Щит"), armor(["Панцирь Арбитров", "Carapace"]), tal("Takedown"), tal("Jaded")]],
  ["armourer", "nl10", "Оружейник Когтя", 2, "Пилот и мастер брони", "Поддерживает древнюю броню Mk V и болтеры Когтя без Механикум и водит Громовой Ястреб в тёмных секторах.", { int: 7, ag: 5 }, 1, [gun("Лазпистолет"), melee("Нож"), tool(["Ауспекс", "Auspex"]), tal("Weapon-Tech"), tal("Technical Knock")]]
];
function nightLordEntries() {
  const legion = LEGIONS.find(l => l.id === "VIII");
  const marines = NL_MARINES.map(([id, name, threat, role, tactics, mod, woundBonus, fate, kit, psyRating]) => {
    const c = { ...MARINE_C };
    for (const [k, v] of Object.entries(mod)) c[k] += v;
    const extra = { size: 1, fate, corruption: 55, geneSeed: { legion: "VIII", chapter: "", lost: [], cultureLegion: "VIII" },
      archetype: "Десантник Хаоса", ...(psyRating ? { isPsyker: true, psyker: { class: "unbound", rating: psyRating, currentRating: psyRating, sustain: 0 } } : {}) };
    return record(`nightlords:${id}`, name, "Космодесант Хаоса", NL_SUB, role, threat,
      baseSystem("astartes", "heretic", c, 25 + woundBonus, { ...MARINE_SK, intimidate: "trained", stealth: "trained", ...(psyRating ? { psyniscience: "trained" } : {}) }, extra),
      [...ASTARTES_CORE, nlCulture, trait("Dark Sight / Тёмное Зрение", "Оккулоб: видит в полной темноте без штрафов."), ...kit], tactics, legion?.geneseed || "",
      ["астартес", "хаос", "повелители ночи", "liber noctis", id]);
  });
  const servants = NL_SERVANTS.map(([id, key, name, threat, role, tactics, mod, woundBonus, kit]) => {
    const c = { ...HUMAN_C };
    for (const [k, v] of Object.entries(mod)) c[k] += v;
    return record(`nightlords:${id}`, name, "Космодесант Хаоса", `${NL_SUB}: слуги`, role, threat,
      baseSystem("human", "heretic", c, 12 + woundBonus, { ...HUMAN_SK, intimidate: "knows", stealth: "knows" }, { fate: 0, corruption: 15, archetype: nlArch(key)?.name || name }),
      [trait("Отмеченный Ночью", "Слуга Повелителей Ночи: знает нострамский и жесты Легиона."), ...nlArchTrait(key), ...kit], tactics, "",
      ["человек", "слуга", "повелители ночи", "liber noctis", id]);
  });
  return [...marines, ...servants];
}

function imperialEntries() {
  const defs = [
    ["inquisitor", "Инквизитор-Идеолог", "Ордо Еретикус", 5, "Командир и социальный босс", "Командует свитой, использует полномочия, силу воли и подготовленные средства против конкретной угрозы.", { wp: 14, int: 10, fel: 12 }, 6, [gun("Болт Пистолет"), melee("Силовой Меч"), armor(["Панцирная Броня", "Carapace"]), tal("Air of Authority"), tal("Iron Discipline"), tal("Fearless"), fear(1)]],
    ["deathwatch", "Ветеран Караула Смерти", "Караул Смерти", 5, "Охотник на ксеносов", "Выбирает боеприпасы под цель, отмечает приоритетного ксеноса и ведёт огонь на поражение.", { ws: 10, bs: 10, t: 5, wp: 7 }, 8, [gun("Сталкер Болтер (Астартес)"), melee("Силовой Меч"), marineArmor, tal("Mighty Shot"), tal("Crack Shot"), tal("True Grit"), ability("Отряд Смерти", "Знает слабости ксеносов; союзные Астартес получают преимущества тактики миссии.", 3)]],
    ["grey", "Паладин Серых Рыцарей", "Серые Рыцари", 6, "Демоноборец и чемпион", "Связывает демонического лидера, усиливает немезис-оружие психосилой и игнорирует обычный страх.", { ws: 14, bs: 7, wp: 16, t: 5 }, 10, [gun("Шторм Болтер"), melee("Немезис Меч"), termArmor, psy("Hammerhand"), psy("Sanctuary"), tal("Lightning Attack"), tal("Blademaster"), fear(1)]],
    ["custodes", "Щит-Капитан Кустодес", "Адептус Кустодес", 6, "Непревзойдённый дуэлянт", "Перехватывает атаки на подопечных, уничтожает чемпионов и почти не оставляет уязвимых направлений.", { ws: 20, bs: 14, s: 15, t: 15, ag: 10, wp: 15 }, 18, [melee("Сторожевое Копьё"), gun("Гвардейский Болтер"), armor(["Аурамитовая Броня", "Auramite"]), tal("Lightning Attack"), tal("Blademaster"), tal("Step Aside"), tal("Combat Master"), fear(2)]],
    ["sister", "Целестинка Сороритас", "Адепта Сороритас", 4, "Элитная верующая", "Действует в связке с сёстрами, применяет молитвы для воодушевления и концентрирует болтерный огонь.", { ws: 7, bs: 8, wp: 9, fel: 5 }, 4, [gun("Болтер"), melee("Цепной Меч"), armor(["Силовая Броня Сороритас", "Power Armour"]), tal("Bolter Drill"), tal("True Grit"), gear(["Молитвенник", "Prayer"])]],
    ["repentia", "Сестра Репентия", "Адепта Сороритас", 4, "Берсерк и таран", "Идёт в ближний бой без колебаний, врезается эвисцератором в самую опасную пехотную цель.", { ws: 11, bs: -8, s: 7, t: 5, wp: 8 }, 5, [melee("Эвисцератор"), armor(["Роба", "Leather"]), tal("Frenzy"), tal("Swift Attack"), tal("Fearless")]],
    ["canoness", "Канонисса Ордена", "Адепта Сороритас", 5, "Командир веры", "Отдаёт строевые приказы, вдохновляет молитвой и вступает в поединок после подготовки сёстрами.", { ws: 10, bs: 9, wp: 12, fel: 12 }, 8, [gun("Болт Пистолет"), melee("Силовой Меч"), armor(["Силовая Броня Сороритас", "Power Armour"]), tal("Air of Authority"), tal("Iron Discipline"), tal("Blademaster"), fear(1)]],
    ["confessor", "Исповедник Экклезиархии", "Экклезиархия", 4, "Воодушевление и контроль", "Читает молитвы, усиливает союзников верой и обрушивает крозиус на неверных.", { ws: 6, wp: 12, fel: 12 }, 5, [gun("Огнемёт"), melee("Крозиус Арканум"), armor(["Флак Броня", "Flak"]), tal("Air of Authority"), tal("Fearless"), tal("Frenzy")]],
    ["psyker", "Санкционированный Псайкер", "Адептус Астра Телепатика", 4, "Боевой псайкер", "Использует защиту и контроль до прямой атаки, избегает рискованной манифестации без необходимости.", { ws: -7, int: 8, wp: 13 }, 0, [gun("Лазпистолет"), melee("Психосиловой Посох"), armor(["Флак Броня", "Flak"]), psy("Telekinesis"), psy("Endurance"), psy("Smite"), tal("Psy Rating")]],
    ["navigator", "Навигатор Дома", "Навис Нобилите", 4, "Варп-контроль и поддержка", "Держится за охраной, использует Немигающий взор против живых целей и Замри пред моим взором против псайкеров и демонов.", { ws: -8, bs: -4, int: 8, per: 8, wp: 10 }, 0, [gun("Лазпистолет"), armor(["Панцирная Броня", "Carapace"]), gear(["Навигационные Инструменты", "Navigation"]), nav("The Lidless Stare"), nav("Held in my Gaze"), ability("Варп-Око Навигатора", "Применяет силы Навигатора Книги Пустоты; третий глаз опасен для существ Варпа.", 4)]],
    ["vindicare", "Виндикар", "Официо Ассасинорум", 6, "Снайпер-босс", "Устраняет ключевую цель специальным патроном и меняет позицию; в ближнем бою полагается на уворот.", { ws: 3, bs: 22, ag: 13, per: 16 }, 6, [gun("Винтовка Экзитус"), gun("Пистолет Экзитус"), armor(["Броня Ассасина", "Carapace"]), tal("Marksman"), tal("Deadeye Shot"), tal("Mighty Shot"), tal("Hard Target")]],
    ["eversor", "Эверсор", "Официо Ассасинорум", 6, "Штурмовой убийца", "Врывается в строй, разрывает несколько целей и игнорирует ранения до последнего.", { ws: 20, bs: 4, s: 12, t: 12, ag: 14 }, 14, [gun("Палач"), melee("Силовой Клинок"), melee("Нейро Перчатка"), armor(["Броня Ассасина", "Carapace"]), tal("Lightning Attack"), tal("Frenzy"), tal("Combat Master"), fear(2)]],
    ["callidus", "Каллидус", "Официо Ассасинорум", 6, "Инфильтратор и дуэлянт", "Начинает бой с выгодной позиции, устраняет лидера и разрушает командование противника.", { ws: 15, bs: 9, ag: 15, int: 10, fel: 10 }, 8, [gun("Нейральный Шредер"), melee("Фазовый Нож К'Тан"), armor(["Синткожа", "Carapace"]), tal("Lightning Attack"), tal("Step Aside"), tal("Blademaster")]],
    ["culexus", "Кулексус", "Официо Ассасинорум", 6, "Антипсайкер", "Выбирает псайкеров и демонов, подавляет их силы анимус-спекулюмом и психическим ужасом.", { ws: 10, bs: 13, wp: 17, per: 9 }, 10, [gun("Арканный Глаз (Анимус Спекулюм)"), melee("Психосиловой Кинжал"), armor(["Синткожа", "Carapace"]), tal("Hard Target"), tal("Fearless"), fear(3)]],
    ["magos", "Магос Доминус", "Адептус Механикус", 5, "Техножрец и командир", "Использует энергию на боевые техночудеса, серво-оружие против тяжёлых целей и когницию для контроля машин.", { int: 17, bs: 6, t: 8, wp: 7 }, 7, [gun("Грав Пушка"), melee("Топор Омниссии"), armor(["Панцирь Механикус", "Carapace"]), implant("Servo-Arm"), implant("Mind Impulse"), implant("Potentia"), implant("Luminen Capacitors"), implant("Noospheric Uplink"), tech("Luminen Smite"), tech("Benediction of the Omnissiah"), tal("Weapon-Tech")]],
    ["arbites", "Судья Арбитрес", "Адептус Арбитрес", 5, "Командир и контроль", "Ведёт стену щитов, выносит приговор командиру врага и подавляет сопротивление силовой дубиной.", { ws: 9, bs: 8, wp: 10, fel: 10 }, 6, [gun("Дробовик Пистолет"), melee("Силовая Булава"), melee("Штурмовой Щит"), armor(["Панцирь Арбитров", "Carapace"]), tal("Air of Authority"), tal("Iron Discipline"), fear(1)]],
    ["commissar", "Лорд-Комиссар", "Астра Милитарум", 4, "Командир и мораль", "Держит строй, казнит дезертиров и вдохновляет гвардейцев личным примером.", { ws: 7, bs: 7, wp: 10, fel: 12 }, 5, [gun("Болт Пистолет"), melee("Силовой Меч"), armor(["Флак Броня", "Flak"]), tal("Air of Authority"), tal("Iron Discipline"), tal("Fearless")]],
    ["scion", "Темпестус Прайм", "Милитарум Темпестус", 4, "Элитный штурмовик", "Быстро занимает позицию, выжигает защиту хотшот-лазганом и действует по коротким командам.", { ws: 3, bs: 10, ag: 5, per: 4 }, 4, [gun("Хотшот Залпвинтовка"), melee("Боевой Нож"), armor(["Панцирь Силовиков", "Carapace"]), tal("Deadeye Shot"), tal("Crack Shot"), tal("Hip Shooting")]]
  ];
  return defs.map(([id, name, faction, threat, role, tactics, mod, woundBonus, kit]) => {
    const marine = ["deathwatch", "grey"].includes(id), custodes = id === "custodes";
    const c = { ...MARINE_C };
    for (const [k, v] of Object.entries(marine || custodes ? { ...MARINE_C } : HUMAN_C)) c[k] = v;
    for (const [k, v] of Object.entries(mod)) c[k] = (c[k] || 0) + v;
    const psyker = ["grey", "psyker"].includes(id);
    const techpriest = id === "magos";
    return record(`imperial:${id}`, name, "Империум", faction, role, threat,
      baseSystem(custodes ? "custodes" : marine ? "astartes" : "human", "loyalist", c, (marine || custodes ? 27 : 17) + woundBonus, { ...(marine || custodes ? MARINE_SK : HUMAN_SK), ...(techpriest ? { techUse: "expert", logic: "expert" } : {}) }, {
        fate: threat >= 5 ? 2 : 1, size: marine || custodes ? 1 : 0,
        geneSeed: marine ? { legion: id === "grey" ? "VII" : "XIII", chapter: "", lost: [] } : undefined,
        isPsyker: psyker, psyker: psyker ? { class: "bound", rating: id === "grey" ? 5 : 4, currentRating: id === "grey" ? 5 : 4, sustain: 0 } : undefined,
        isTechpriest: techpriest, cognition: techpriest ? { value: 12, max: 12, regen: 2 } : undefined,
        energy: techpriest ? { value: 10, max: 10 } : undefined,
        navigatorHouse: id === "navigator" ? "По выбору ГМ" : undefined
      }), [...(marine ? ASTARTES_CORE : []), ...(custodes ? [unnat("s", 6, "Сила"), unnat("t", 6, "Стойкость"), unnat("ag", 4, "Ловкость"), size(1)] : []), ...kit], tactics, "", ["империум", id]);
  });
}

function otherEntries() {
  const defs = [
    ["harlequin", "Арлекин-Труппер", "Арлекины", "Труппа Цегораха", 5, "Акробатический штурмовик", "Танцует через линию огня, использует голо-поле и наносит серию атак с обеих рук.", "harlequin", { ws: 62, bs: 56, s: 35, t: 35, ag: 66, int: 42, per: 50, wp: 52, fel: 43 }, 23, [unnat("ws", 4, "Мастерство Боя"), unnat("bs", 4, "Меткость"), unnat("ag", 4, "Ловкость"), unnat("wp", 4, "Воля"), gun("Сюрикен Пистолет Арлекинов"), melee("Поцелуй Арлекина"), armor("Мантия Смеющегося Бога"), tal("Lightning Attack"), tal("Step Aside"), tal("Combat Master")]],
    ["deathjester", "Шут Смерти", "Арлекины", "Труппа Цегораха", 5, "Тяжёлая поддержка", "Перемещается независимо, высмеивает жертву и уничтожает её крикуном из неожиданного сектора.", "harlequin", { ws: 51, bs: 65, s: 35, t: 35, ag: 62, int: 44, per: 56, wp: 53, fel: 38 }, 22, [unnat("bs", 4, "Меткость"), unnat("ag", 4, "Ловкость"), gun("Сюрикенная Пушка Шута Смерти (Крикун)"), armor("Мантия Смеющегося Бога"), tal("Mighty Shot"), tal("Deadeye Shot"), fear(1)]],
    ["solitaire", "Солитер", "Арлекины", "Труппа Цегораха", 6, "Легендарный убийца", "Движется как вспышка, проходит весь отряд насквозь и выбирает самую сильную цель без колебаний.", "harlequin", { ws: 78, bs: 63, s: 42, t: 42, ag: 79, int: 47, per: 60, wp: 66, fel: 20 }, 32, [unnat("ws", 6, "Мастерство Боя"), unnat("ag", 6, "Ловкость"), unnat("wp", 4, "Воля"), gun("Сюрикен Пистолет Арлекинов"), melee("Поцелуй Арлекина"), melee("Силовой Меч Арлекинов"), armor("Мантия Смеющегося Бога"), tal("Lightning Attack"), tal("Blademaster"), tal("Step Aside"), fear(3)]],
    ["mandrake", "Мандрагора-Тенеткач", "Комморраг", "Мандрагоры", 5, "Теневой убийца", "Появляется из тени, бьёт по изолированной цели и исчезает до ответного залпа.", "drukhari", { ws: 53, bs: 50, s: 39, t: 40, ag: 61, int: 35, per: 52, wp: 49, fel: 25 }, 24, [...DRU_CORE, melee("Мономолекулярный Клинок"), armor("Туника из Ксеношкуры"), nat(2), tal("Swift Attack"), tal("Hard Target"), fear(1), ability("Теневой Переход", "Перемещается между тенями по правилам Мандрагор; тьма является естественным укрытием.", 4)]],
    ["sslyth", "Сслит-Телохранитель", "Комморраг", "Наёмники", 4, "Тяжёлый телохранитель", "Прикрывает нанимателя четырьмя руками, стреляет без потери темпа и перехватывает рукопашников.", "sslyth", { ws: 49, bs: 48, s: 49, t: 52, ag: 42, int: 30, per: 42, wp: 39, fel: 24 }, 35, [unnat("s", 4, "Сила"), unnat("t", 4, "Стойкость"), nat(3), size(1), gun("Осколкарабин"), melee("Мономолекулярный Клинок"), armor("Кабалитская Броня"), tal("Two Weapon Wielder"), tal("True Grit")]],
    ["cybermastiff", "Кибермастиф", "Империум", "Адептус Арбитрес", 3, "Миньон-зверь и ищейка (без Bestial)", "Идёт по следу, сбивает беглеца с ног и держит мёртвой хваткой до прихода арбитра; Верность = P Проводника. Навыки: Awareness+10, Survival+10, Athletics+0, Dodge+0, Stealth+0.", "human", { ws: 35, bs: 1, s: 35, t: 35, ag: 30, int: 10, per: 40, wp: 25, fel: 5 }, 12,
      [{ inline: { name: "Встроенный панцирь Кибермастифа", type: "armor", img: "icons/svg/item-bag.svg", system: { armorType: "carapace", head: 2, body: 2, leftArm: 2, rightArm: 2, leftLeg: 2, rightLeg: 2, maxAgility: 100, quality: "common", availability: 3, weight: 0, special: "Встроенный панцирь AP 2 (вместе с Machine (2) даёт AP 4 во всех зонах)." } }, equipped: true },
       { inline: { name: "Укус Кибермастифа", type: "weapon", img: "icons/svg/item-bag.svg", system: { weaponClass: "melee", weaponType: "primitive", range: 0, balance: -2, rof_single: 0, rof_semi: 0, rof_full: 0, damage: "1d10+3", damageType: "rending", penetration: 2, magazineCur: 0, magazineMax: 0, reload: "–", quality: "common", availability: 3, weight: 0, special: "Естественное оружие (Rng 0, Bl −2, Reinforced, Tearing)", weaponProps: [{ key: "reinforced", rating: 0, rating2: 0 }, { key: "tearing", rating: 0, rating2: 0 }] } }, equipped: true },
       trait("Natural Weapons (Укус) / Естественное Оружие", "Укус: естественное оружие ближнего боя."),
       trait("Deadly Natural Weapons (2, Укус) / Смертоносное Естественное Оружие (2)", "Укус получает +2 к урону/Pen и Reinforced.", {}, 2),
       trait("Machine (2) / Машина (2)", "Машина: +2 AP везде (со встроенным панцирем AP 2 — итого AP 4), иммунитет к ядам и удушью (без Bestial).", { armourAll: 2 }, 2),
       trait("Quadruped / Четвероногий", "Скорость движения удвоена."),
       trait("Dark-Sight / Тёмное Зрение", "Видит в темноте без штрафов."),
       tal("Heightened Senses"), tal("Takedown"), tal("Sprint")]],
    ["cybermastiff-renegade", "Кибермастиф-Ренегат", "Отступники", "Загонщик", 3, "Обычный Миньон (Двойной Контур: Зверь / Машина)", "Перепрошитый кибермастиф Загонщика без имперских кодов безопасности. В «Звере» (Лояльность=P): Bestial, +2 SPD, Unnatural P(+2), преследование при Выходе из боя. В «Машине» (Лояльность=I): From Beyond, Sturdy, −1 SPD, телеметрия снимает штрафы тьмы/дыма/лёгкого укрытия в 5 м. Навыки: Awareness+10, Athletics, Survival+10 (в «Звере»).", "human", { ws: 35, bs: 20, s: 40, t: 40, ag: 40, int: 15, per: 45, wp: 30, fel: 5 }, 12,
      [{ inline: { name: "Панцирный кожух Кибермастифа-Ренегата", type: "armor", img: "icons/svg/item-bag.svg", system: { armorType: "carapace", head: 2, body: 2, leftArm: 2, rightArm: 2, leftLeg: 2, rightLeg: 2, maxAgility: 100, quality: "common", availability: 2, weight: 0, special: "Панцирный кожух AP 2 + Machine (2) = AP 4/4/4/4 (Погл. 8/8/8/8 при T.b 4)." } }, equipped: true },
       { inline: { name: "Укус Кибермастифа-Ренегата", type: "weapon", img: "icons/svg/item-bag.svg", system: { weaponClass: "melee", weaponType: "primitive", range: 0, balance: 0, rof_single: 0, rof_semi: 0, rof_full: 0, damage: "1d10+3", damageType: "rending", penetration: 2, magazineCur: 0, magazineMax: 0, reload: "–", quality: "common", availability: 0, weight: 0, special: "Естественное оружие (Core стр. 108–109): 1d10+3 R, Pen 2, Reinforced, Tearing", weaponProps: [{ key: "reinforced", rating: 0, rating2: 0 }, { key: "tearing", rating: 0, rating2: 0 }] } }, equipped: true },
       trait("Natural Weapons (Укус) / Естественное Оружие", "Укус: 1d10+3 R, Pen 2, Reinforced, Tearing."),
       trait("Machine (2) / Машина (2)", "Машина (2) + панцирный кожух 2 = AP 4 во всех зонах (Погл. 8). Ремонт через Tech-Use.", { armourAll: 2 }, 2),
       trait("Quadruped (0) / Четвероногий (0)", "Скорость движения удвоена."),
       trait("Dark-Sight / Тёмное Зрение", "Видит в темноте без штрафов."),
       trait("Bestial / Звериный (только в «Звере»)", "Активен только в Режиме «Зверь» Двойного Контура."),
       ability("Двойной Контур (Зверь / Машина)", "В начале Хода Загонщик переключает 1 пса за свободное действие (или всю свору за Полудействие). Повторно чаще раза в 2 Раунда — перегрев (1 Усталость или 1d5 E в голову).", 3)]],
    ["urghul", "Ур-Гул", "Комморраг", "Твари Комморрага", 3, "Скрытный хищник", "Охотится стаей, нападает из темноты и ранит уязвимые конечности.", "human", { ws: 44, bs: 10, s: 39, t: 39, ag: 48, int: 20, per: 46, wp: 32, fel: 10 }, 18, [nat(2), melee("Мономолекулярный Клинок"), tal("Frenzy"), tal("Swift Attack"), tal("Hard Target")]],
    ["exodite", "Драконий Рыцарь", "Экзодиты", "Дома Драконьих Лордов", 4, "Кавалерия и штурм", "Использует скорость зверя, копьё и защиту Мирового Духа; не воюет в тесноте без нужды.", "exodite", { ws: 51, bs: 42, s: 38, t: 39, ag: 50, int: 34, per: 47, wp: 43, fel: 40 }, 25, [...ELDAR_CORE, gun("Лазбластер"), melee("Психокостяное Копьё"), armor("Эльдарская Рейдерская Броня"), tal("Swift Attack"), tal("Combat Master"), ability("Драконья Связь", "Управляет боевым зверем Экзодитов; бонусы всадника и зверя применяются по правилам верхового боя.", 3)]],
    ["necron", "Некрон-Воин", "Некроны", "Династии", 3, "Бессмертная пехота", "Медленно наступает строем и разлагает цель гаусс-орудием; восстанавливается после тяжёлых ран.", "", { ws: 35, bs: 40, s: 40, t: 45, ag: 25, int: 25, per: 35, wp: 40, fel: 10 }, 20, [unnat("t", 2, "Стойкость"), nat(4), gun(["Гаусс Расщепитель", "Gauss Flayer"]), ability("Реанимационные Протоколы", "После уничтожения может вернуться в строй по правилам Некронов.", 3)]],
    ["immortal", "Некрон-Бессмертный", "Некроны", "Династии", 4, "Тяжёлая пехота", "Удерживает позицию и концентрирует гаусс-огонь на бронированной пехоте.", "", { ws: 40, bs: 46, s: 45, t: 50, ag: 28, int: 28, per: 38, wp: 44, fel: 10 }, 26, [unnat("t", 4, "Стойкость"), nat(5), gun(["Гаусс Бластер", "Gauss Blaster"]), tal("True Grit"), ability("Реанимационные Протоколы", "После уничтожения может вернуться в строй по правилам Некронов.", 3)]],
    ["lychguard", "Личгвард", "Некроны", "Династии", 5, "Элитный страж", "Принимает атаки на щит дисперсии и разрубает тяжёлую пехоту гиперфазовым мечом.", "", { ws: 53, bs: 38, s: 50, t: 55, ag: 32, int: 30, per: 40, wp: 49, fel: 10 }, 32, [unnat("s", 4, "Сила"), unnat("t", 4, "Стойкость"), nat(6), melee(["Гиперфазовый Меч", "Hyperphase Sword"]), melee(["Щит Дисперсии", "Dispersion Shield"]), tal("Swift Attack"), tal("Combat Master")]],
    ["destroyer", "Некрон-Разрушитель", "Некроны", "Культ Разрушителей", 5, "Тяжёлая огневая платформа", "Выбирает самую дорогую цель и уничтожает её тяжёлым гаусс-орудием, не считаясь с потерями.", "", { ws: 35, bs: 55, s: 50, t: 55, ag: 35, int: 25, per: 45, wp: 45, fel: 5 }, 32, [unnat("t", 4, "Стойкость"), nat(6), gun(["Тяжёлый Гаусс Разрушитель", "Heavy Gauss Cannon"]), tal("Mighty Shot"), tal("Crack Shot"), fear(1)]],
    ["orkboy", "Орк-Боец", "Орки", "Кланы", 2, "Толпа и ближний бой", "Идёт вперёд под крики ВАААГХ, стреляет на ходу и полагается на число.", "", { ws: 40, bs: 25, s: 43, t: 44, ag: 29, int: 20, per: 28, wp: 33, fel: 25 }, 18, [unnat("t", 2, "Стойкость"), gun(["Шута", "Shoota"]), melee(["Чоппа", "Choppa"]), nat(2), tal("Frenzy")]],
    ["orknob", "Орк-Ноб", "Орки", "Кланы", 4, "Командир и громила", "Проламывает строй силовой клешнёй и гонит мальчиков вперёд личным примером.", "", { ws: 50, bs: 29, s: 55, t: 53, ag: 31, int: 23, per: 31, wp: 40, fel: 34 }, 31, [unnat("s", 4, "Сила"), unnat("t", 4, "Стойкость"), size(1), gun(["Большая Шута", "Big Shoota"]), melee("Силовой Кулак"), nat(3), tal("Swift Attack"), tal("Frenzy"), fear(1)]],
    ["weirdboy", "Орк-Вырдбой", "Орки", "Кланы", 5, "Нестабильный псайкер", "Накапливает энергию ВАААГХ и высвобождает её большой разрушительной силой, рискуя собственной головой.", "", { ws: 43, bs: 25, s: 46, t: 47, ag: 29, int: 20, per: 29, wp: 48, fel: 25 }, 24, [unnat("t", 2, "Стойкость"), melee(["Большая Дубина", "Big Choppa"]), psy(["Zzap", "Варп Взрыв"]), tal("Psy Rating"), ability("Энергия ВАААГХ", "Усиливается рядом с орками; перегрузка опасна и для него, и для окружающих.", 4)]],
    ["firewarrior", "Огненный Воин Тау", "Тау", "Септы", 3, "Дальняя линейная пехота", "Держит дистанцию, применяет импульсные винтовки залпами и отступает к дронам при сближении.", "", { ws: 25, bs: 43, s: 31, t: 34, ag: 32, int: 34, per: 39, wp: 34, fel: 32 }, 15, [gun("Импульсная Винтовка (Тау)"), armor(["Боевая Броня Тау", "Carapace"]), tal("Deadeye Shot")]],
    ["crisis", "Командир Кризис Тау", "Тау", "Септы", 5, "Летающая боевая платформа", "Наносит залп с прыжка, уходит за укрытие и комбинирует оружие против конкретной цели.", "", { ws: 36, bs: 53, s: 45, t: 48, ag: 42, int: 42, per: 46, wp: 44, fel: 44 }, 32, [nat(5), size(1), gun(["Циклический Ионный Разрядник", "Cyclic Ion Blaster"]), gun("Плазменная Винтовка (Тау)"), tal("Mighty Shot"), tal("Air of Authority")]]
  ];
  return defs.map(([id, name, faction, subfaction, threat, role, tactics, race, c, wounds, kit]) => record(`other:${id}`, name, faction, subfaction, role, threat,
    baseSystem(race, isAeldariBranch(race) ? "" : (faction === "Империум" ? "loyalist" : faction === "Арлекины" || faction === "Экзодиты" ? "renegade" : "heretic"), c, wounds, HUMAN_SK, { fate: threat >= 5 ? 1 : 0, size: c.ws > 60 ? 1 : 0,
      ...(id === "mandrake" ? { subrace: "mandrake" } : {}),
      isPsyker: ["weirdboy", "zoanthrope"].includes(id), psyker: ["weirdboy", "zoanthrope"].includes(id) ? { class: "unbound", rating: id === "zoanthrope" ? 6 : 4, currentRating: id === "zoanthrope" ? 6 : 4, sustain: 0 } : undefined }),
    kit, tactics, "", [faction, id]));
}

// ── Рядовые противники (Угроза I–IV): армия, СПО, силовики, банды, обыватели, культы ──
// Баланс по корбуку (стр. 4: «Рядовые» — без бонусных бросков): средний человек ≈ 25+2d10,
// ступень угрозы ≈ ±4 к ключевым характеристикам. Раны: I — 8, II — 10, III — 13, IV — 16.
const LOW_C = { ws: 30, bs: 30, s: 30, t: 30, ag: 30, int: 30, per: 30, wp: 30, fel: 28, inf: 12 };
const LOW_W = [0, 8, 10, 13, 16, 20, 24];
const lowChars = (threat, ...mods) => {
  const c = {};
  for (const k of Object.keys(LOW_C)) c[k] = LOW_C[k] + (k === "inf" ? 0 : (threat - 2) * 4);
  for (const m of mods) for (const [k, v] of Object.entries(m || {})) c[k] = (c[k] || 0) + v;
  return c;
};
// [id, имя, угроза, роль, тактика, модификаторы, +раны, навыки, комплект]
const GUARD_ROLES = [
  ["trooper", "Гвардеец", 3, "Линейная пехота", "Стреляет залпами из укрытия, держит строй и отступает только по приказу.", {}, 0, { awareness: "trained", dodge: "knows", athletics: "knows" },
    [gun("Лазган"), melee("Боевой Нож"), armor("Флак Броня"), gun("Фраг", { equipped: false }), tal("Rapid Reload")]],
  ["sergeant", "Сержант Гвардии", 3, "Командир отделения", "Раздаёт короткие приказы, держит отделение в укрытии и лично добивает прорвавшихся.", { ws: 5, bs: 4, wp: 5, fel: 6 }, 2, { awareness: "trained", command: "trained", dodge: "trained", parry: "knows" },
    [gun("Лазпистолет"), melee("Пиломеч"), armor("Флак Броня"), tal("Air of Authority"), tal("Iron Discipline")]],
  ["medic", "Полевой медик", 3, "Поддержка", "Держится за линией огня, вытаскивает раненых и стреляет только в упор.", { int: 6, per: 2 }, 0, { awareness: "trained", medicae: "trained", dodge: "knows" },
    [gun("Лазпистолет"), melee("Боевой Нож"), armor("Флак Броня"), tool(["Medkit / Аптечка", "Аптечка"]), tal("Resistance")]],
  ["heavy", "Расчёт тяжёлого оружия", 3, "Огневая поддержка", "Занимает позицию и прижимает противника очередями; без прикрытия уязвим в ближнем бою.", { bs: 5, s: 3, ag: -3 }, 1, { awareness: "trained", athletics: "trained" },
    [gun("Тяжёлый Стаббер"), gun("Лазпистолет", { equipped: false }), armor("Флак Броня"), tal("Bulging Biceps")]],
  ["flamer", "Огнемётчик", 3, "Зачистка укрытий", "Подходит вплотную под прикрытием, выжигает траншеи и коридоры.", { t: 2, wp: 2 }, 1, { awareness: "knows", athletics: "trained", dodge: "knows" },
    [gun("Огнемёт"), melee("Боевой Нож"), armor("Флак Броня"), tal("Resistance")]],
  ["sniper", "Снайпер Гвардии", 3, "Снайпер", "Выбирает офицеров и связистов, стреляет из засады и меняет позицию после выстрела.", { bs: 8, per: 6, ws: -4 }, 0, { awareness: "trained", stealth: "trained", survival: "knows" },
    [gun("Снайперская Винтовка"), gun("Лазпистолет", { equipped: false }), armor("Флак Броня"), tal("Marksman"), tal("Deadeye Shot")]],
  ["veteran", "Ветеран Гвардии", 4, "Опытный боец", "Знает цену каждому укрытию: стреляет первым, бросает гранату в нужный момент и не паникует.", { ws: 4, bs: 6, t: 2, wp: 5 }, 1, { awareness: "trained", dodge: "trained", parry: "knows", stealth: "knows", athletics: "trained" },
    [gun("Хотшот Лазган"), melee("Боевой Нож"), armor("Укреплённый Флак"), gun("Фраг", { equipped: false }), tal("Rapid Reload"), tal("Hard Target"), tal("Nerves of Steel")]],
  ["officer", "Офицер Гвардии", 4, "Командир взвода", "Командует из-за линии, распределяет огонь и держит взвод от бегства.", { ws: 4, bs: 4, int: 6, wp: 7, fel: 9 }, 1, { awareness: "trained", command: "expert", dodge: "trained", parry: "trained", scrutiny: "knows" },
    [gun("Болт Пистолет"), melee("Пиломеч"), armor("Укреплённый Флак"), tal("Air of Authority"), tal("Iron Discipline"), tal("Nerves of Steel")]]
];
const REGIMENTS = [
  ["Кадия", { bs: 3, wp: 2 }, "Лучшие стрелки Гвардии: дисциплина и выучка с детства."],
  ["Катачан", { s: 3, t: 3, ws: 3, int: -3 }, "Мир смерти: выживальщики, ловушки, ножевой бой."],
  ["Валгалла", { t: 4, wp: 2, ag: -2 }, "Ледяной мир: стойкость и упрямство до последнего."],
  ["Мордиан", { wp: 4, bs: 2, ag: -2 }, "Железная Гвардия: строевая дисциплина и залповый огонь."],
  ["Тэлларн", { ag: 3, per: 3 }, "Пустынные рейдеры: манёвр, засады и выносливость."],
  ["Армагеддон", { t: 2, wp: 2 }, "Стальной Легион: ветераны бесконечной войны с орками."],
  ["Вострия", { bs: 4, ag: -2 }, "Первенцы: старинные винтовки и мастерство огня."]
];

const PDF_ROLES = [
  ["conscript", "Новобранец СПО", 1, "Боевое мясо", "Стреляет в общую сторону, бежит при первых потерях.", { wp: -4 }, 0, { awareness: "knows" },
    [gun("Лазган"), armor(["Флак Жилет", "Флак Униформа"]), tal("Rapid Reload")]],
  ["trooper", "Боец СПО", 2, "Ополчение", "Держит блокпосты и стены, без командира быстро теряет волю к бою.", {}, 0, { awareness: "knows", dodge: "knows" },
    [gun("Лазган"), melee("Нож"), armor("Флак Униформа"), tal("Rapid Reload"), tal("Double Team")]],
  ["officer", "Офицер СПО", 3, "Командир ополчения", "Командует криком и личным примером; сдаётся, если бой проигран.", { wp: 4, fel: 5 }, 1, { command: "trained", awareness: "trained", dodge: "knows" },
    [gun("Лазпистолет"), melee("Пиломеч"), armor("Флак Жилет"), tal("Air of Authority"), tal("Iron Discipline")]]
];
const PDF_WORLDS = [["Ульевой мир", { per: 2 }], ["Аграрный мир", { s: 2, t: 2, int: -2 }], ["Мир-кузница", { int: 3, bs: 1 }]];

const ENFORCER_ROLES = [
  ["patrol", "Силовик Улья", 2, "Патруль", "Действует парой, бьёт шоковой дубинкой и вызывает подкрепление.", { ws: 2, wp: 2 }, 1, { awareness: "trained", intimidate: "knows", dodge: "knows" },
    [gun("Стаб Револьвер"), melee("Шоковая Палица"), armor("Панцирь Силовиков"), tal("Takedown"), tal("Double Team")]],
  ["riot", "Штурмовик Силовиков", 3, "Подавление беспорядков", "Идёт стеной щитов, ломает толпу шоковыми палицами и газом.", { ws: 4, t: 3, wp: 3 }, 2, { awareness: "trained", intimidate: "trained", parry: "trained" },
    [gun("Помповый Дробовик"), melee("Шоковая Палица"), armor("Панцирь Силовиков"), tal("Takedown"), tal("Nerves of Steel")]],
  ["sergeant", "Сержант Силовиков", 3, "Командир наряда", "Координирует облаву, допрашивает на месте и стреляет без предупреждения.", { ws: 4, bs: 4, wp: 4, fel: 3 }, 2, { awareness: "trained", interrogate: "trained", intimidate: "trained", command: "knows" },
    [gun("Помповый Дробовик"), melee("Шоковая Палица"), armor("Панцирь Силовиков"), tal("Takedown"), tal("Air of Authority")]]
];

const GANG_ROLES = [
  ["juve", "Юнец банды", 1, "Мелкая шпана", "Прячется за старшими, стреляет из-за угла и бежит, если запахло жареным.", { ws: -2, wp: -3, ag: 2 }, 0, { stealth: "knows", dodge: "knows" },
    [gun("Стаб Револьвер"), melee("Нож"), tal("Sprint")]],
  ["ganger", "Бандит", 2, "Боец банды", "Перебегает между укрытиями, стреляет короткими очередями и полагается на числа.", {}, 0, { awareness: "knows", dodge: "knows", intimidate: "knows" },
    [gun("Автоган"), melee("Нож"), armor(["Флак Жилет", "Кожанка"]), tal("Street Fighting"), tal("Quick Draw")]],
  ["heavy", "Тяжеловес банды", 2, "Огневая поддержка", "Закрепляется на высоте и прижимает противника из тяжёлого стаббера.", { bs: 3, s: 3, ag: -2 }, 1, { awareness: "knows", athletics: "knows" },
    [gun("Тяжёлый Стаббер"), melee("Нож"), armor("Флак Жилет"), tal("Bulging Biceps")]],
  ["bruiser", "Громила банды", 2, "Ближний бой", "Врывается в укрытие, крушит цепной железкой и отвлекает на себя огонь.", { ws: 5, s: 4, t: 3, bs: -3 }, 2, { athletics: "trained", intimidate: "trained", parry: "knows" },
    [melee("Пиломеч"), gun("Стаб Револьвер", { equipped: false }), armor("Флак Жилет"), tal("Frenzy"), tal("Street Fighting")]],
  ["champion", "Чемпион банды", 3, "Ударный ветеран", "Выбирает самого опасного врага, идёт на него лично и поднимает дух банды.", { ws: 5, bs: 5, ag: 3 }, 2, { awareness: "trained", dodge: "trained", parry: "trained", intimidate: "trained" },
    [gun("Автопистолет"), melee("Пиломеч"), armor("Укреплённый Флак"), tal("Two Weapon Wielder"), tal("Street Fighting")]],
  ["leader", "Главарь банды", 3, "Командир и босс подулья", "Командует из-за спин, торгуется до последнего и стреляет первым, если торг не удался.", { ws: 5, bs: 6, wp: 5, fel: 7 }, 3, { awareness: "trained", command: "trained", dodge: "trained", intimidate: "trained", deceive: "knows", commerce: "knows" },
    [gun("Болт Пистолет"), melee("Пиломеч"), armor("Укреплённый Флак"), tal("Air of Authority"), tal("Street Fighting"), tal("Quick Draw")]]
];
const GANGS = [
  ["Голиаф", { s: 4, t: 4, int: -3, fel: -2 }, "Мускулы и химия: выращенные в чанах здоровяки."],
  ["Эшер", { ag: 4, ws: 2, s: -2 }, "Женский дом: яды, клинки и быстрота."],
  ["Орлок", { bs: 2, t: 2 }, "Рудокопы и оружейники: упрямые и злые."],
  ["Ван Саар", { int: 4, bs: 2, t: -2 }, "Техники подулья в герметичных костюмах."],
  ["Делак", { per: 3, ag: 2, fel: -2 }, "Шпионы в масках: знают всё обо всех."],
  ["Кавдор", { wp: 4, ws: 2, int: -2 }, "Фанатики Искупления: огонь и проповеди."],
  ["Мусорщики свалки", { t: 2, fel: -4 }, "Отбросы дна улья: мутации и отчаяние."]
];

const CIVIL_ROLES = [
  ["citizen", "Обыватель", 1, "Мирный житель", "Прячется, зовёт силовиков, сражается только загнанным в угол.", { ws: -4, bs: -4, wp: -2 }, 0, { awareness: "knows" }, [melee("Нож"), tal("Sprint")]],
  ["worker", "Рабочий-громила", 1, "Толпа", "Дерётся инструментом, давит массой, рассеивается после первых смертей.", { s: 4, t: 3, int: -3 }, 1, { athletics: "trained" }, [melee("Кистень"), tal("Bulging Biceps")]],
  ["scribe", "Писарь Администратума", 1, "Свидетель и источник", "Знает бумаги и долги, лжёт неумело, при угрозе сразу сдаётся.", { int: 8, ws: -6, bs: -6 }, 0, { logic: "trained", inquiry: "trained", scrutiny: "knows" }, [forgedWeapon("Тяжёлый Латунный Кодекс", { damage: "1d5+1", damageType: "impact", pen: 0, balance: -1, props: [{ key: "primitive", rating: 0 }], special: "Импровизированная защита чиновника." }), tool(["Dataslate / Инфопланшет", "Инфопланшет"]), tal("Total Recall")]],
  ["merchant", "Торговец", 1, "Социальная цель", "Торгуется, подкупает и зовёт охрану; в бою — только из-за прилавка.", { fel: 8, int: 4, ws: -4 }, 0, { commerce: "trained", charm: "knows", deceive: "knows", scrutiny: "knows" }, [gun("Автопистолет", { equipped: false }), tal("Peer")]],
  ["priest", "Проповедник Экклезиархии", 2, "Вдохновитель толпы", "Поднимает толпу проповедью, проклинает еретиков и лезет в огонь за веру.", { wp: 8, fel: 6 }, 0, { charm: "trained", intimidate: "knows", command: "knows" }, [gun("Стаб Револьвер"), melee("Кистень"), armor(["Роба", "Флак Униформа"]), tal("Air of Authority"), tal("Pure Faith")]],
  ["noble", "Дворянин", 2, "Социальный босс", "Говорит через слуг и охрану, использует связи и угрозы; в бою стреляет из дуэльного пистолета.", { fel: 10, int: 5, inf: 15, s: -3 }, 0, { charm: "trained", command: "trained", deceive: "trained", scrutiny: "trained", commerce: "knows" }, [gun("Лазпистолет"), melee("Нож"), tal("Peer"), tal("Air of Authority")]],
  ["bodyguard", "Телохранитель знати", 3, "Охрана", "Встаёт между нанимателем и угрозой, стреляет первым и уводит подопечного.", { ws: 5, bs: 5, ag: 3, per: 3 }, 2, { awareness: "trained", dodge: "trained", parry: "trained", scrutiny: "knows" }, [gun("Автопистолет"), melee("Шоковая Палица"), armor("Лёгкий Панцирь"), tal("Quick Draw"), tal("Disarm")]]
];

const CULT_ROLES = [
  ["rabble", "Культист-отребье", 1, "Толпа фанатиков", "Бежит вперёд с криком, давит числом и умирает за покровителя.", { wp: 2, int: -3 }, 0, { intimidate: "knows" }, [gun("Стаб Револьвер"), melee("Нож"), tal("Double Team")]],
  ["fanatic", "Культист-фанатик", 2, "Ударная толпа", "Атакует без страха, пока жив проповедник; знает тайные пути улья.", { ws: 3, wp: 4 }, 0, { stealth: "knows", intimidate: "knows", dodge: "knows" }, [gun("Автоган"), melee("Пиломеч"), tal("Frenzy")]],
  ["enforcer", "Кнут культа", 3, "Надсмотрщик", "Гонит толпу вперёд, казнит бегущих и прикрывает проповедника.", { ws: 5, bs: 3, wp: 4 }, 2, { intimidate: "trained", command: "knows", dodge: "knows", parry: "knows" }, [gun("Помповый Дробовик"), melee("Пиломеч"), armor("Флак Жилет"), tal("Air of Authority")]],
  ["mutant", "Мутант-громила", 3, "Таран", "Ломится напролом, рвёт противника голыми руками и игнорирует боль.", { s: 8, t: 8, ws: 4, int: -8, fel: -8, bs: -6 }, 4, { athletics: "trained", intimidate: "trained" }, [nat(2), size(1), melee("Кистень"), tal("Frenzy"), fear(1)]],
  ["preacher", "Проповедник культа", 3, "Лидер толпы", "Держит культ в фанатичном угаре, проклинает врагов и бежит первым, если ритуал сорван.", { wp: 8, fel: 8, int: 4 }, 0, { charm: "trained", deceive: "trained", command: "trained", intimidate: "knows" }, [gun("Лазпистолет"), melee("Нож"), tal("Air of Authority")]],
  ["champion", "Избранник культа", 4, "Чемпион покровителя", "Отмечен даром Бога: ищет достойного противника и не отступает.", { ws: 8, s: 4, t: 4, wp: 6 }, 3, { athletics: "trained", intimidate: "trained", parry: "trained", dodge: "trained" }, [gun("Автопистолет"), melee("Пиломеч"), armor("Укреплённый Флак"), tal("Swift Attack"), tal("Frenzy"), fear(1)]]
];
const CULTS = [
  ["Культ Кхорна", { ws: 3, s: 2, int: -2 }, "Кровь для Бога Крови: ближний бой и ярость.", 10],
  ["Культ Нургла", { t: 4, ag: -2 }, "Чума и стойкость: не чувствуют ран.", 10],
  ["Культ Тзинча", { int: 3, wp: 2, s: -2 }, "Тайны и обман: колдовство и заговоры.", 10],
  ["Культ Слаанеш", { fel: 3, ag: 2 }, "Излишества и боль: соблазн и скорость.", 10],
  ["Культ Неделимого", {}, "Служат всем Богам: самый пёстрый сброд.", 8]
];

function commonEntries() {
  const build = (prefix, faction, sub, subMod, subNote, roles, align, tags, extra = {}) => roles.map(([id, name, threat, role, tactics, mod, wb, sk, kit]) =>
    record(`common:${prefix}:${id}:${sub}`, name, faction, sub, role, threat,
      baseSystem("human", align, lowChars(threat, subMod, mod), (LOW_W[threat] || 10) + wb, sk, { fate: 0, corruption: extra.corruption || 0, archetype: name }),
      kit, tactics, subNote, [...tags, id]));
  return [
    ...REGIMENTS.flatMap(([n, m, note]) => build("guard", "Империум", `Астра Милитарум: ${n}`, m, note, GUARD_ROLES, "loyalist", ["империум", "гвардия", n])),
    ...PDF_WORLDS.flatMap(([n, m]) => build("pdf", "Империум", `Силы Планетарной Обороны: ${n}`, m, "Местное ополчение: дисциплины меньше, чем у Гвардии.", PDF_ROLES, "loyalist", ["империум", "сро", n])),
    ...build("enf", "Империум", "Силовики Улья", {}, "Закон улья: облавы, допросы и подавление толп.", ENFORCER_ROLES, "loyalist", ["империум", "силовики"]),
    ...GANGS.flatMap(([n, m, note]) => build("gang", "Подулей", `Банда: ${n}`, m, note, GANG_ROLES, "renegade", ["подулей", "банда", n])),
    ...build("civ", "Обыватели", "Улей", {}, "Люди, с которыми говорят, — и иногда стреляют.", CIVIL_ROLES, "loyalist", ["обыватели", "социалка"]),
    ...CULTS.flatMap(([n, m, note, cor]) => build("cult", "Ересь и культы", n, m, note, CULT_ROLES, "heretic", ["культ", "хаос", n], { corruption: cor }))
  ];
}

// ── Старые записи сохраняются как «Классические»; новые имеют явную угрозу/роль ──
export function inferThreat(entry) {
  if (Number.isFinite(Number(entry?.threat)) && Number(entry.threat) > 0) {
    return Math.max(1, Math.min(6, Math.round(Number(entry.threat))));
  }
  const c = entry.system?.characteristics || {};
  const physVals = ["ws", "bs", "s", "t"].map(k => Number(c[k]?.base) || 0);
  const nonZeroPhys = physVals.filter(v => v > 0);
  const hasZeroBody = (Number(c.s?.base) || 0) <= 0 || (Number(c.t?.base) || 0) <= 0;
  const physAvg = hasZeroBody && nonZeroPhys.length
    ? nonZeroPhys.reduce((a, b) => a + b, 0) / nonZeroPhys.length
    : physVals.reduce((a, b) => a + b, 0) / 4;
  const mentalPeak = Math.max(Number(c.int?.base) || 0, Number(c.wp?.base) || 0, Number(c.per?.base) || 0);
  const statBase = hasZeroBody
    ? Math.max(physAvg, physAvg * 0.55 + mentalPeak * 0.45)
    : physAvg;

  let unnatSum = 0;
  let soakTraits = 0;
  let fear = 0;
  for (const raw of entry.kit || []) {
    const it = raw?.inline || raw;
    const isTrait = it?.type === "trait" || raw?.pack === "traits";
    if (!isTrait) continue;
    const nm = String(it?.name || raw?.name || "");
    const fx = it?.system?.effects || {};
    if (/^(?:unnatural|сверхъестеств)/i.test(nm)) {
      const m = nm.match(/\(\+?(\d+)\)/);
      unnatSum += Math.max(Number(fx.charBonusValue) || 0, Number(it?.system?.rating) || 0, m ? Number(m[1]) : 0);
    }
    if (/^(?:machine|машина|daemonic|демоническ)/i.test(nm)) {
      const m = nm.match(/\((\d+)\)/);
      soakTraits += Math.max(Number(fx.armourAll) || 0, Number(fx.charBonusValue) || 0, Number(it?.system?.rating) || 0, m ? Number(m[1]) : 0);
    }
    if (/^(?:fear|страх|ужас)/i.test(nm)) {
      const m = nm.match(/\((\d+)\)/);
      fear = Math.max(fear, Math.max(Number(fx.fearRating) || 0, Number(it?.system?.rating) || 0, m ? Number(m[1]) : 0));
    }
  }
  const traitBonus = (unnatSum >= 12 ? Math.min(18, (unnatSum - 8) * 0.5) : 0)
    + (soakTraits >= 10 ? Math.min(10, (soakTraits - 8) * 1.2) : 0)
    + (fear >= 3 ? (fear - 2) * 3 : 0);

  const score = statBase + (Number(entry.system?.wounds?.max) || 0) * 0.45 + (entry.kit?.length || 0) * 0.7 + traitBonus;
  return Math.max(1, Math.min(6, Math.round((score - 18) / 10)));
}
function classicRecord(entry, index) {
  const faction = entry.folderParent || "Прочие";
  const role = String(entry.system?.notes || "").match(/<b>Роль:<\/b>\s*([^.<]+)/i)?.[1] || "Классический профиль";
  return { ...entry, id: `classic:${index}`, faction, subfaction: entry.folder || faction, role,
    threat: inferThreat(entry), tags: [faction, entry.folder, "классический"], classic: true };
}


// ── Психосилы: каждому псайкеру — набор его традиции ─────────────────────────
// Раньше у многих было 1–2 силы (у Колдуна Нострамо — только Сокрушение).
// Размер набора растёт с PR: 3 силы при PR 1–2, до 6 при PR 7+.
// Имена — «EN / RU» как в компендиуме (точное совпадение) либо русская часть.
const PSY_SETS = {
  nightlords: ["Shadow Step / Теневой Шаг", "Darkness / Тьма", "Enveloping Darkness / Оплетающая Тьма", "Umbral Tendrils / Мрачные Щупальца", "Terrify / Ужас", "Nightmare Mantle / Мантия Кошмаров", "Spectral Blade / Призрачный Клинок"],
  tzeentch: ["Bolt of Change / Снаряд Перемен", "Doombolt / Снаряд Рока", "Flicker / Мерцание", "Warp-Flame Ward / Оберег Варп-Пламени", "Mindscourge / Мыслеплеть", "Boon of Tzeentch / Дар Тзинча"],
  nurgle: ["Nurgle's Rot / Гниль Нургла", "Putrefying Embrace / Гнилостные Объятья", "Inviolable Flesh / Нерушимая Плоть", "Vile Contagion / Гнусное Заражение", "Rain of Foulness / Отвратный Дождь"],
  slaanesh: ["Hellshriek / Адский Вопль", "Lash of Submission / Плеть Подчинения", "Symphony of Pain / Симфония Боли", "Celeritous Senses / Стремительные Чувства", "Acquiescence / Уступчивость"],
  chaos: ["Doombolt / Снаряд Рока", "Warptime / Искажение Времени", "Wind of Chaos / Ветер Хаоса", "Hex of Decrepitude / Проклятье Дряхлости", "Diabolic Strength / Дьявольская Сила", "Dark Summoning / Тёмный Призыв"],
  greyKnight: ["Hammerhand / Молоторукий", "Sanctuary / Святилище", "Purge Soul / Очищение Души", "Cleansing Flame / Очищающее Пламя", "Banishment / Изгнание"],
  librarian: ["Might of Heroes / Мощь Героев", "Psychic Fortress / Психическая Крепость", "Null Zone / Нуль Зона", "Force Dome / Силовой Купол", "Heroic Smite / Героическое Сокрушение", "Iron Arm / Железная Рука"],
  inquisition: ["Castigation / Кара", "Purgatus / Очищение", "Dominate / Доминация", "Mental Interrogation / Психический Допрос", "Psychic Fortitude / Психическая Стойкость"],
  astropath: ["Sending / Послание", "Astral Telepathy / Астральная Телепатия", "Psychic Scream / Психический Крик", "Mind Probe / Чтение Разума", "Astral Aegis / Астральная Эгида"],
  sanctioned: ["Psychic Barrier / Психический Барьер", "Force Bolt / Силовой Снаряд", "Telekinetic Shield / Телекинетический Щит", "Endurance / Выносливость", "Precognition / Предвиденье", "Terrify / Ужас"],
  warlock: ["Destructor / Уничтожение", "Embolden / Ободрение", "Protect / Оберег", "Witch Flame / Ведьмино Пламя", "Conceal / Сокрытие", "Enhance / Озарение", "Jinx / Сглаз"],
  farseer: ["Guide / Направление (Аэльдари)", "Fortune / Фортуна (Аэльдари)", "Mind War / Война Умов (Аэльдари)", "Eternal Doom / Вечный Рок (Аэльдари)", "Eldritch Storm / Сверхъестественный Шторм", "Executioner / Палач", "Witch Strike / Удар Ведьмы (Аэльдари)"],
  ork: ["Zzap! / Бжик!", ["Голововзрывалка"], ["Прыжок"], ["Кулаки Горки"], ["Путь Войны"], ["В Клочья!"]],
  tyranid: ["Warp Blast / Варп-Взрыв", "Psychic Scream / Психический Крик (Жаба)", "Catalyst / Катализатор", "Dominion / Доминион", "The Horror / Кошмар", "Warp Field / Варп Поле"],
  brood: ["Mind Control / Контроль Сознание", "Psionic Blast / Псионический Взрыв", "Mass Hypnosis / Массовый Гипноз", "Psionic Shield / Псионический Щит", "Mental Onslaught / Ментальный Натиск"],
  beast: ["Wyrd-Bones / Колдовские Кости", "Viletide / Гнилостная Волна", "Curse Of The Weakling / Проклятие Слабака", "Savage Onslaught / Дикий Натиск", "Herd Unity / Единство Стада"],
  weave: ["Ancestral Gaze / Взор Предков", "Grudge / Обида", "Fortify / Укрепление", "Null Vortex / Нуль Вихрь", "Ancestral Wrath / Гнев Предков", "Crushing Contempt / Подавляющее Презрение"],
  witch: ["Smite / Сокрушение", "Terrify / Ужас", "Wither / Увядание", "Hex of Decrepitude / Проклятье Дряхлости", "Spark / Искра", "Dark Summoning / Тёмный Призыв"]
};
/** Традиция псайкера по имени/фракции/мировоззрению записи. */
function psyTradition(e) {
  const t = `${e.name} ${e.faction} ${e.subfaction} ${(e.tags || []).join(" ")}`.toLowerCase();
  const heretic = e.system?.alignment === "heretic" || /хаос|культ|еретик|предател/.test(t);
  if (/повелители ночи|нострамо|\bviii\b/.test(t) || e.system?.geneSeed?.legion === "VIII") return "nightlords";
  if (/тзинч|тысяча сынов|\bxv\b|рубрик/.test(t) || (heretic && e.system?.geneSeed?.legion === "XV")) return "tzeentch";
  if (/нургл|гвардия смерти|\bxiv\b/.test(t) || (heretic && e.system?.geneSeed?.legion === "XIV")) return "nurgle";
  if (/слаанеш|дети императора|\biii\b/.test(t) || (heretic && e.system?.geneSeed?.legion === "III")) return "slaanesh";
  if (/серы[йех] рыцар/.test(t)) return "greyKnight";
  if (/гримнир|вотанн|скват|лиги кин|рунный жрец/.test(t)) return "weave";
  if (/орк|вырдбой|вааагх/.test(t)) return "ork";
  if (/тиранид|зоантроп|улей/.test(t)) return "tyranid";
  if (/генокрад|культ генокрада|выводк|магус|патриарх/.test(t)) return "brood";
  if (/зверолюд|шаман/.test(t)) return "beast";
  if (/провидец|духовидец/.test(t)) return "farseer";
  if (/аэльдари|эльдар|варлок|корсар|друкхари|арлекин|иннари|экзодит/.test(t)) return "warlock";
  if (heretic && e.system?.race === "astartes") return "chaos";
  if (heretic) return "witch";
  if (/инквизи/.test(t)) return "inquisition";
  if (/астропат|хор/.test(t)) return "astropath";
  if (e.system?.race === "astartes") return "librarian";
  return "sanctioned";
}
/** Все части имени силы (EN и RU) — чтобы не выдать одну силу дважды. */
const psyParts = (q) => (Array.isArray(q) ? q : [q]).flatMap(x => String(x).toLowerCase().split("/")).map(x => x.replace(/[^\p{L}\p{N} ]/gu, "").trim()).filter(Boolean);
const PSY_CHAOS = new Set(["nightlords", "tzeentch", "nurgle", "slaanesh", "chaos", "witch"]);
// Лоялистские силы шаблона Библиария, которые хаоситам не подходят.
const PSY_LOYAL_ONLY = new Set(["iron arm", "endurance", "железная рука", "выносливость"]);
function withPsyKit(e) {
  const isPsy = e.system?.isPsyker || (e.kit || []).some(k => k?.pack === "psychic-powers");
  if (!isPsy) return e;
  const trad = psyTradition(e);
  let kit = e.kit || [];
  if (PSY_CHAOS.has(trad)) kit = kit.filter(k => k?.pack !== "psychic-powers" || !psyParts(k.q).some(x => PSY_LOYAL_ONLY.has(x)));
  const pr = Number(e.system?.psyker?.rating) || 3;
  const want = Math.max(4, Math.min(7, 3 + Math.floor(pr / 2)));
  const have = kit.filter(k => k?.pack === "psychic-powers");
  const owned = new Set(have.flatMap(k => psyParts(k.q)));
  // Сокрушение — базовая атака почти любой традиции, кроме Чужих со своей школой.
  const pool = [...PSY_SETS[trad], ...(["ork", "tyranid", "brood", "beast", "farseer", "warlock", "weave"].includes(trad) ? [] : ["Smite / Сокрушение"])];
  const add = [];
  for (const q of pool) {
    if (have.length + add.length >= want) break;
    const parts = psyParts(q);
    if (parts.some(x => owned.has(x))) continue;
    parts.forEach(x => owned.add(x)); add.push(psy(q));
  }
  return { ...e, kit: [...kit, ...add], psyTradition: trad };
}

let CACHE;
export function forgeCatalog() {
  if (!CACHE) CACHE = [
    ...BESTIARY_LIBRARY.filter(e => e.folderParent !== "Демоны Хаоса").map(classicRecord),
    ...daemonEntries(), ...nurgleEntries(), ...tyranidEntries(), ...gscEntries(),
    ...expandedXenosEntries(), ...expandedGalaxyEntries(),
    ...marineEntries(), ...marineUniques(), ...aeldariEntries(), ...drukhariEntries(),
    ...imperialEntries(), ...otherEntries(), ...nightLordEntries(), ...commonEntries()
  ].map(withPsyKit).map(entry => {
    const art = resolveBestiaryArt(entry);
    const pt = entry.prototypeToken || {};
    const tokDim = bestiaryTokenDim(entry);
    return {
      ...entry,
      img: art.img,
      tokenImg: art.token,
      thumbImg: art.thumb,
      artKey: art.key,
      prototypeToken: { ...pt, width: pt.width || tokDim, height: pt.height || tokDim, texture: { ...(pt.texture || {}), src: art.token } },
      search: `${entry.name} ${entry.faction} ${entry.subfaction} ${entry.role} ${(entry.tags || []).join(" ")} ${entry.special || ""}`.toLowerCase()
    };
  });
  return CACHE;
}
export const FORGE_THREATS = [
  { value: 1, label: "I · Мелкая угроза", hint: "Рабы, слабые слуги, боевое мясо" },
  { value: 2, label: "II · Рядовая угроза", hint: "Одиночный боец или член большой группы" },
  { value: 3, label: "III · Обученная угроза", hint: "Линейный солдат, опасен отрядом" },
  { value: 4, label: "IV · Элитная угроза", hint: "Опасный противник для подготовленной ячейки" },
  { value: 5, label: "V · Мастерская угроза", hint: "Чемпион, мини-босс или специалист высшего уровня" },
  { value: 6, label: "VI · Легендарная угроза", hint: "Босс кампании, требует подготовки и ресурсов" }
];
export function forgeOrigins(faction) {
  const map = new Map();
  for (const e of forgeCatalog()) if (e.forge && (!faction || e.faction === faction)) map.set(e.subfaction, e.subfaction);
  return [...map.values()].sort((a, b) => a.localeCompare(b, "ru"));
}
export function forgeRoles(faction) {
  const map = new Map();
  for (const e of forgeCatalog()) if (e.forge && (!faction || e.faction === faction)) map.set(e.role, e.role);
  return [...map.values()].sort((a, b) => a.localeCompare(b, "ru"));
}
