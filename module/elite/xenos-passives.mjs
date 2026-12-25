import { wychBlocked, wychTalentsAllowed } from "./wych.mjs";
// Узкая зависимость расчётов персонажа и атаки. Не импортировать листы, каталоги и UI.
const NS = "warhammer-dbc";
const names = new Map();
const norm = s => String(s || "").trim().replace(/ё/gi, "е").replace(/…/g, "...").replace(/[—−–]/g, "-")
  .replace(/[’‘]/g, "'").replace(/\s+/g, " ").toLowerCase();
function add(key, name, type = "talent") {
  for (const alias of name.split(" / ")) names.set(type + ":" + norm(alias), key);
}
add("hydra", "Hydrae / Гидрае");
add("bride", "Bride of Death / Невеста Смерти", "trait");
add("last", "Last Actor / Последний Актер", "trait");
add("cold", "The Cold of Darkness / Холод Тьмы");
add("dark", "Darkness is Our Home / Тьма Дом Родной");
add("hands", "Any Hands... Any Kind! / Любые Руки… Любые!");
add("fire", "Fiery Wounds / Огненные Раны");
add("poisoner", "Sister of Lhilitu / Сестра Лхилиту / Shaimesh Disciple / Ученица Шаимеш", "trait");
add("blessing", "Blessing of Shaimesh / Благословение Шаимеш / Благословение Шаимеша", "trait");
add("antidote", "Daughter of Shaimesh / Дочь Шаимеш");
add("handsPoison", "Hands In A Poison / Руки В Яде");
add("shade", "Lord of Darkness / Владыка Тьмы", "trait");
add("eternal", "Eternal Darkness / Вечная Тьма");
add("empath", "Empath / Эмпат", "trait");
add("fangs", "Deadly Natural Weapons (2, Укус, Щупальца) / Deadly Natural Weapon (2, Щупальца; 7, Укус)", "trait");
add("alien", "Alien Consciousness / Чуждое Сознание / Alien Consciousness, Alien Powers / Чуждое Сознание, Чуждые Силы");
add("past", "Experiencing the Past / Переживание Прошлого");
add("threads", "Invisible Threads / Невидимые Нити", "trait");
add("honoured", "Are–Oras Elourge / Почтенный Мастер");
add("inevitable", "Inevitable / Неизбежный");
add("material", "Material Wreck / Материальное Крушение");
add("emotional", "Emotional Explosion / Эмоциональный Взрыв");
add("conductor", "Conductor of Dark Energy / The Conductor of Dark Energy / Проводник Тёмной Энергии", "trait");
add("darkHand", "Dark Hand / Тёмная Длань");
add("darkFlesh", "Dark Flesh / Тёмная Плоть");
add("hungry", "Hungry Darkness / Голодная Тьма");
add("herald", "Herald of Darkness / Герольд Тьмы");
add("deathHands", "The Hands of Death / Руки Несмерти");
add("dance", "Worshippers of Dance / Почитатели Танца", "trait");
add("arena", "Gladiators of Commoragh / Гладиаторы Комморага", "trait");
add("bladesShow", "Performance of Blades / Представление Клинков");
add("razorwing", "Razorwing / Бритвокрыл", "trait");
add("hellspider", "Hellspider / Адский Паук");
add("barghesi", "Barghesi / Бхаргези");
add("fiend", "Clawed Fiend / Когтистый Дьявол");
add("khymera", "Khymera / Кхимера");
add("spires", "Lord of the Spires of Commoragh / Владыка Шпилей Комморага", "trait");
add("presence", "Terrifying Presence / Ужасающее Присутствие");
add("overlord", "Overlord / Повелитель");
add("science", "Ideal of Science / Идеал Науки", "trait");
add("argument", "Convincing Argument / Убедительный Аргумент");
add("speech", "Sophisticated Speech / Утончённая Речь");
add("speech", "Sophisticated Speech / Утончённая Речь", "trait");
add("eye", "A Trained Eye / Наметанный Глаз");
add("please", "Please At Any Cost! / Угодить Любой Ценой!");
add("tyrant", "Tyrant's Reputation / Репутация Тирана", "trait");
add("hekatrix", "Hekatrix / Гекатрица");
add("solarite", "Solarite / Соларит");
add("shard", "Shard of Poison / Осколок Яда");
add("chosenDark", "Chosen One of Darkness / Избранник Тьмы", "trait");
add("tribeLeader", "Tribe Leader / Лидер Племени", "trait");
add("exalted", "The Exalted Mandrake / Возвышенный Мандрагор", "trait");
add("glimmer", "The Glimmer of Blades / Мерцание Клинков");
add("skulls", "Skulls to the Throne of Mandrakes / Черепа Трону Мандрагор");
add("runes", "Doom Runes / Губительные Руны");
add("limbs", "The Ritual of the Limbs / Ритуал Конечностей", "trait");
add("rotting", "Rotting Life / Гниющая Жизнь");
add("cursedHand", "The Cursed Hand / Проклятая Рука");
add("ice", "Ice Kingdom / Ледяное Царство");
add("omens", "Dark Omens / Тёмные Предзнаменования");
add("pocket", "Game Has Only Just Begun / Игра Только Началась");
add("sentence", "Sentence / Приговор");
add("embrace", "Embrace of Darkness / Объятия Тьмы");
add("stalker", "Stalker / Преследователь");
add("cryo", "Cold of Darkness / Холод Тьмы");
add("role", "Established Role / Установленная Роль", "trait");
add("archsybarite", "Archsybarite / Архисибарит");
add("sky", "Skysplinter Assassin / Ассасин Клана «Осколок Неба»");
add("crimson", "Crimson Duellist / Багряный Дуэлянт");
add("sentinels", "Personal Sentinels / Личная Стража", "trait");
add("approach", "Control The Approaches! / Контролируйте Подходы!");
add("oath", "Mastery of the Oath / Мастерство Присяги");
add("technical", "Technical Error / Техническая Ошибка");
add("wrath", "The Wrath of Kaela Mensha Khaine / Гнев Каэла Менша Кхейна", "trait");
add("crystal", "Exarch of the Crystal Dragons / Экзарх Кристальных Драконов");
add("eagle", "Exarch of the Eagle Pilots / Экзарх Орлиных Пилотов");
add("champion", "The Supreme Champion of Asuryan / Верховный Чемпион Азуриана");
add("will", "Supreme Will / Высшая Воля");
add("friends", "Old Friends / Старые Друзья");
add("unbroken", "The Unbroken Body / Несломленное Тело");
add("creator", "The Creator of Bodies / Творец Тел", "trait");
add("body", "A New Body / Новое Тело", "trait");
add("escape", "You Will Not Escape / Ты Не Сбежишь");
add("wild", "The Wild Hunt / Дикая Охота");
add("agent", "A Non–Existent Agent / Несуществующий Агент", "trait");
add("antipode", "The Antipode of Chaos / Антипод Хаоса", "trait");
add("evolution", "The Gods of Evolution / Боги Эволюции", "trait");
add("alpha", "The Hydra’s Hand / Рука Гидры");
add("metal", "The Hand of Metal / Рука Металла");
add("bone", "The Perfect Bone / Идеальная Кость");
add("spirit", "Master of the Spirit / Мастер Духа");
add("song", "Song of the Warp / Песня Варпа");
add("bladeMaster", "Blade Mastery / Мастерство Клинка");
add("athesdan", "Athesdan / Высший Теневой Провидец");
add("stand", "Spear Stand / Стойка Копья");
add("sword", "Sword Stance / Стойка Меча");
add("stormStrike", "Storm Onslaught / Штормовой Натиск");
add("shadow", "Shadow Dance / Теневой Танец");
add("aristocracy", "The Epitome of Aristocracy / Воплощение Аристократии");
add("webRole", "Role of the Spider / Роль Паука");
add("paint", "Make A Brush Stroke / Сделать Мазок Кисточкой");
add("lie", "Mastery of Lie / Мастерство Лжи");
add("copyFace", "Someone Else's Mask / Чужая Маска");
add("infused", "Infused Knowledge / Вложенные Знания");
add("reaper", "Reaper / Жнец");
add("bloodFire", "Fire in Blood / Огонь в Крови");
add("trick", "Trick Shooter / Стрелок-Трюкач");
add("tracking", "Tracking Aim / Прицел на Упреждение");
add("mimic", "Mimic / Мимик");
add("polyglot", "Polyglot / Полиглот");
add("coverUp", "Cover Up / Работа под Прикрытием");
add("network", "Contact Network / Сеть Контактов");
add("binding", "Blade Binding / Сцепление Клинков");
add("wisdom", "Wisdom of the Ancients / Мудрость Древних");
add("heights", "Born for Heights / Рождены Для Высоты", "trait");
add("ethics", "Corporate Ethics / Корпоративная Этика", "trait");
add("vultures", "Vultures of Commorragh / Стервятники Комморры", "trait");
add("field", "Field Experience / Полевой Опыт", "trait");
add("asset", "A Valuable Asset / Ценный Актив", "trait");
add("weak", "Weak Points / Слабые Места");
add("learn", "Learn On The Go! / Учись На Ходу!");
add("prepare", "Prepare to Battle! / К Бою!");
add("distract", "Distract Him! / Отвлеките Его!");
add("priority", "Priority Task / Приоритетная Задача");
add("burden", "Share the Burdens / Разделяя Тяготы");
add("mantle", "The Wanderer's Mantle / Мантия Странника", "trait");
add("copies", "Omnipresent / Вездесущий", "trait");
add("illusion", "The Illusion of Fire / Иллюзия Огня");
add("remain", "Leave Remaining / Уйти Оставшись");
add("web", "Dive Into The Web / Окунись В Паутину");
add("box", "The Illusion Box / Шкатулка Иллюзий");
add("mirage", "A Mirage of Existence / Иллюзия Существования");
add("incarnate", "Death Incarnate / Смерть Воплощенная", "trait");
add("soul", "Devour the Soul / Пожрать Душу", "trait");
add("death", "Conductor of Death / Проводник Смерти");
add("vulnerable", "Vulnerability / Уязвимость");
add("jester", "Death Is Not The End / Смерть – Это Не Конец", "trait");
add("uniform", "Death Jester Uniform / Униформа Шута Смерти", "trait");
add("domino", "Domino / Домино");
add("hopes", "False Hopes / Ложные Надежды");
add("despair", "Eternal Despair / Вечное Отчаяние");
add("storm", "Sweeping Storm / Сметающий Шторм");
add("moment", "Moment of Dancing / Момент Танца");
add("cognition", "Cognition of Dance / Познание Танца");
add("series", "Incessant Dance / Непрекращающийся Танец");
add("carnage", "Dance of Carnage / Танец Рассечения");
add("speed", "Art of Speed / Искусство Скорости");
add("lord", "Lord of the Exodites / Повелитель Экзодитов", "trait");
add("noble", "Weapons of the Noble Ones / Оружие Благородных", "trait");
add("begin", "The Beginning of the Hunt / Начало Охоты");
add("victim", "Chosen Victim / Выбранная Жертва");
add("middle", "The Middle of the Hunt / Середина Охоты");
add("end", "The End of the Hunt / Конец Охоты");
add("choose", "Right to Choose / Право Избирать");
add("bond", "Unbreakable Bond / Нерушимая Связь", "trait");
add("rider", "Elite of Riders / Элита Всадников", "trait");
add("light", "Light Tread / Лёгкая Поступь");
add("gallop", "Crushing Gallop / Сокрушающий Галоп");
add("through", "Unstoppable Gallop / Неостановимый Галоп");
add("knight", "Knightly Legacy / Рыцарское Наследие");
add("variety", "Rich Variety / Богатое Разнообразие");
add("hero", "Hero of Myths / Герой Мифов");
add("onslaught", "Unstoppable Onslaught / Неостановимый Натиск");
add("cheap", "Cunning Trick (Corsair) / Хитрый Приём Корсара");
add("spider", "Exarch of the Warp Spiders / Экзарх Варп-Пауков");
add("shock", "Shock And Awe / Шок И Трепет");
add("needle", "Transience / Быстротечность");
add("blitz", "Blitz / Блиц");
add("bow", "Bow to the Audience / Поклон Публике");
add("massacre", "Massacre / Бойня");
add("agony", "Agonizing Dance / Агонизирующий Танец");
add("kurnathi", "Kurnathi / Курнати");
add("star", "Starstrider / Звездный Странник");
add("mind", "The Mind and Soul of the Sorrowing / Разум и Душа Горюющего");
add("prince", "The Young Prince / Юный Принц");
add("hammer", "Holy Hammer / Священный Молот");
add("hunt", "The Divine Hunt / Священная Охота", "trait");
add("beast", "The Beast of A Hundred Hunts / Зверь Сотен Охот", "trait");
add("great", "The Beast of the Hunt / Зверь Охоты");
add("horn", "The Horn of Hunting / Рог Охоты");
add("master", "The Master Artisan / Мастер Ремесленник", "trait");
add("artisan", "Artisan Item / Ремесленный Предмет", "trait");
add("optimization", "Process Optimization / Оптимизация Процессов");
add("mastery", "True Mastery / Истинное Мастерство");
add("dedication", "Dedication / Посвящение");
add("armour", "Artisan Armour / Ремесленная Броня");
add("catapult", "Artisan Catapult / Ремесленная Катапульта");
add("blade", "Artisan Blade / Ремесленный Клинок");
add("faith", "Bright Faith / Яркая Вера");
add("play", "Jack Of All Trades / И Швец, И Жнец, И На Игре Дудец", "trait");
add("actor", "Great Actor / Великолепный Актер", "trait");
add("double", "Ardathair / Ардатхаир");
export const maskNames = {
  asuryan: "Asuryan / Азуриана", ahnakh: "Ahnakh-Yet / Ахнакх-Йтх", vaul: "Vaul / Ваула",
  gea: "Gea / Гейи", ieronsath: "Ieronsath / Иеросатх", isha: "Isha / Иши",
  kurnous: "Kurnous / Курноуса", khaine: "Khaine / Кхейна", lileath: "Lileath / Лилеат",
  morai: "Morai-Heg / Морай-Хег", hoec: "Hoec / Хоека"
};
for (const [k, label] of Object.entries(maskNames)) add(k, "Mask of " + label.replace(" / ", " / Маска "));

const _TRAIT_KEY_CACHE = new Map();
const _TALENT_KEY_CACHE = new Map();
const _XENOS_KEY_CACHE_MAX = 2048;
const RE_AERO = /авиа|aeronautica/i;
const RE_HYDRA_GLOVE = /Перчатка Гидры|Hydra Gauntlet/i;

const head = item => norm(String(item?.name || "").split(/\s+\/\s+/, 1)[0]);
export function xenosKey(item) {
  // У Холодов Тьмы совпадает русский перевод, английское имя — определяющее.
  if (!item) return;
  const t = item.type;
  if (t !== "trait" && t !== "talent") return;
  const rawName = item.name;
  if (typeof rawName === "string") {
    const cache = t === "trait" ? _TRAIT_KEY_CACHE : _TALENT_KEY_CACHE;
    const hit = cache.get(rawName);
    if (hit !== undefined) return hit || undefined;
    const res = names.get(t + ":" + head(item)) || "";
    if (cache.size >= _XENOS_KEY_CACHE_MAX) cache.clear();
    cache.set(rawName, res);
    return res || undefined;
  }
  return names.get(t + ":" + head(item));
}
export const xenosCoverage = [...names.keys()].map(key => key.slice(key.indexOf(":") + 1));
export const xenosItems = actor => {
  const raw = actor?.items;
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  if (Array.isArray(raw.contents)) return raw.contents;
  return Array.from(raw.values?.() ?? raw);
};
export const xenoFlag = (doc, key) => doc?.flags?.[NS]?.[key];
export const xenoBonus = (actor, stat) => Math.max(0, Math.trunc(Number(actor?.system?.characteristics?.[stat]?.bonus) || 0));
export const xenoOwned = (actor, key) => {
  const list = xenosItems(actor);
  const out = [];
  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    if (xenosKey(item) === key && !wychBlocked(actor, item)) out.push(item);
  }
  return out;
};

function _collectXenosPowers(ctx) {
  let powers = null;
  const add = (item) => {
    const k = xenosKey(item);
    if (!k) return;
    if (!powers) powers = new Map();
    const list = powers.get(k);
    if (list) list.push(item);
    else powers.set(k, [item]);
  };
  if (ctx?.buckets) {
    const tr = ctx.buckets.trait;
    for (let i = 0; i < tr.length; i++) add(tr[i]);
    const tl = ctx.buckets.talent;
    for (let i = 0; i < tl.length; i++) add(tl[i]);
  } else {
    const list = ctx?.items ? ctx.items : xenosItems(ctx?.actor);
    for (let i = 0; i < list.length; i++) add(list[i]);
  }
  return powers;
}
// В актуальной редакции «Чуждое Сознание» снимает From Beyond, но не даёт иммунитета к Телепатии.
export function ignoresTelepathy() {
  return false;
}
export function inevitableDefense(actor, message, props) {
  const psy = Boolean(xenoFlag(message, "psyCast"));
  const grouped = String(props || "").split(",").some(key => ["blast", "flush", "storm"].includes(key));
  if ((!psy && !grouped) || !xenoOwned(actor, "inevitable").length || ignoresTelepathy(actor, message)) return {};
  return { psy, grouped };
}
const medusaProfiles = new Map([
  ["глазная вспышка", "eye"], ["eyeburst", "eye"], ["эмпатия", "empathy"], ["empathy", "empathy"],
  ["кома", "coma"], ["coma", "coma"]
]);
export function medusaProfile(actor, item) {
  if (item?.type !== "weapon" || item.system?.weaponType !== "exotic") return null;
  const key = medusaProfiles.get(head(item));
  if (!key || !xenoOwned(actor, "empath").length) return null;
  return key;
}
export function xenosRangedStat(actor, item) {
  return medusaProfile(actor, item) ? "wp" : "bs";
}
const amount = (n, limit) => Math.min(limit, Math.max(0, Math.trunc(Number(n)) || 0));

export function xenosRank(actor, doc) {
  const key = xenosKey({ type: "talent", name: doc?.name });
  if (key !== "optimization" && key !== "dedication") return null;
  const w = actor?.system?.characteristics?.wp;
  const unnatural = Math.max(Number(w?.supernatural) || 0, xenoBonus(actor, "wp") - Math.floor((w?.total || 0) / 10));
  const limit = key === "optimization" ? xenoBonus(actor, "int")
    : 1 + [1, 8, 12, 16].filter(threshold => unnatural >= threshold).length;
  const owned = xenoOwned(actor, key).length;
  return { owned, limit, full: owned >= limit, tier: doc.system?.tier || 1, extraXp: 0 };
}

export function hydraGlove(weapon) {
  return weapon?.type === "weapon" && RE_HYDRA_GLOVE.test(weapon.name);
}
export function shaimeshWeapon(item) {
  if (item?.type !== "weapon") return false;
  const { damageType, damageSubtype } = item.system || {};
  return damageType === "rending" || (damageType === "impact" && (!damageSubtype || damageSubtype === "Cr"))
    || (damageType === "blast" && damageSubtype === "Fr");
}
export function shaimeshBlessing(item, now = globalThis.game?.time?.worldTime) {
  const state = xenoFlag(item, "xenosBlessing");
  return state?.until > now ? state : null;
}
export function hydraState(actor) {
  const data = xenoFlag(actor, "xenosHydra");
  if (!data?.count) return null;
  if (!wychTalentsAllowed(actor)) return null;
  const items = xenosItems(actor);
  const glove = items.find(i => i.id === data.weaponId && hydraGlove(i));
  if (!glove || !items.some(i => i.id === data.itemId && xenosKey(i) === "hydra")) return null;
  const agBonus = xenoBonus(actor, "ag") || Math.floor((Number(actor?.system?.characteristics?.ag?.total ?? actor?.system?.characteristics?.ag?.base) || 0) / 10);
  return { glove, count: amount(data.count, agBonus) };
}

export function xenosReactions(actor) {
  const state = hydraState(actor);
  return {
    base: xenoOwned(actor, "last").length ? xenoBonus(actor, "ag") : null,
    parryOnly: state?.glove.system?.equipped ? Math.floor(state.count / 3) : 0
  };
}

export function xenosMinHits(actor, opts) {
  return (opts?.isSwift || opts?.isLightning) && xenoOwned(actor, "bride").length
    ? Math.ceil(xenoBonus(actor, "ag") / 3) : 0;
}

const oathNames = ["control the approaches!", "mastery of the oath", "push back the enemy!", "the fateful oath",
  "kurnathi", "the unshakable oath", "контролируйте подходы!", "мастерство присяги", "оттеснить врага!",
  "судьбоносная клятва", "курнати", "незыблемая клятва"];
export function oathCount(items) {
  const keys = new Set();
  for (const i of items) {
    if (i.type !== "talent") continue;
    const idx = oathNames.indexOf(head(i));
    if (idx >= 0) keys.add(idx % 6);
  }
  return keys.size;
}

// Повышается только вклад своего архетипа, а не все источники характеристики.
// Пустой или удалённый трейт не считается автоматически выданным.
function upgrade(items, source, stat, value) {
  let granted = 0;
  for (const i of items) {
    if (i.type !== "trait" || norm(xenoFlag(i, "eliteGrant")) !== norm(source)) continue;
    const e = i.system?.effects;
    if (e?.charBonusStat === stat) granted += Number(e.charBonusValue) || 0;
    for (const b of e?.charBonuses || []) if (b?.stat === stat) granted += Number(b.value) || 0;
  }
  return granted > 0 ? Math.max(0, value - granted) : 0;
}

export const huntForms = {
  falcon: "Сокол", bear: "Медведь", wolf: "Волк", boar: "Кабан", snake: "Змей", dragon: "Дракон"
};
export function huntState(item, now = globalThis.game?.time?.worldTime) {
  const state = xenoFlag(item, "xenosForm");
  if (!state || !Object.hasOwn(huntForms, state.form) || !(state.until > now)) return null;
  return state;
}
export function huntProfile(form, great, authority) {
  switch (form) {
    case "falcon": return { per: great ? 6 : 4 };
    case "bear": return { s: great ? 6 : 2, t: great ? 6 : 2, ap: great ? 7 : 5 };
    case "wolf": return { fel: (great ? 6 : 2) + (authority ? (great ? 2 : 4) : 0) };
    case "boar": return { t: great ? 7 : 3, ap: great ? 9 : 5, regen: great ? 4 : 2 };
    case "snake": return { ap: great ? 4 : 2 };
    case "dragon": return { s: great ? 4 : 3, t: great ? 4 : 3, ap: great ? 7 : null };
    default: return {};
  }
}
export function battleCount(item, combat = globalThis.game?.combat) {
  const state = xenoFlag(item, "xenosHands");
  return state && state.combat === (combat?.id || "") ? amount(state.count, xenosKey(item) === "deathHands" ? 6 : 4) : 0;
}
export function xenosNaturalArmor(ctx, natural) {
  const powers = _collectXenosPowers(ctx);
  if (!powers) return natural;
  const state = huntState(powers.get("beast")?.[0]);
  if (!state) return natural;
  const great = powers.has("great");
  const profile = huntProfile(state.form, great, state.authority);
  return Math.max(natural || 0, (profile.ap === null ? state.natural : profile.ap) || 0);
}
export function activeMasks(actor) {
  const [master] = xenoOwned(actor, "actor");
  const stage = xenoFlag(master, "xenosMasks");
  if (!Array.isArray(stage?.keys)) return new Set();
  const limit = xenoOwned(actor, "double").length ? 2 : 1;
  const selected = stage.keys.filter(k => Object.hasOwn(maskNames, k) && xenoOwned(actor, k).length);
  return new Set(selected.slice(0, limit));
}
export function applyXenosSkills(ctx) {
  const { actor, system } = ctx;
  const skills = system.skills;
  const addSkill = (k, n) => {
    if (!skills?.[k]) return;
    skills[k].miscBonus += n;
    skills[k].total += n;
  };
  const powers = _collectXenosPowers(ctx);
  if (powers) {
    const owned = (key) => {
      const list = powers.get(key);
      if (!list) return [];
      return list.filter(item => !wychBlocked(actor, item));
    };
    if (owned("tyrant").length) addSkill("intimidate", Math.ceil(system.characteristics.inf.total / 2));
    if (owned("infused").length) {
      for (const group of ["commonLore", "scholasticLore"]) for (const s of system.groupSkills?.[group] || []) {
        if (!s.rank || s.rank === "untrained") s.total = system.characteristics[s.char || "int"]?.total ?? s.total;
      }
    }
    if (powers.has("actor") && activeMasks(actor).has("kurnous")) {
      const n = 2 * xenoBonus(actor, "per");
      addSkill("survival", n);
      addSkill("stealth", n);
    }
    const role = xenoFlag(owned("play")[0], "xenosRole")?.role;
    if (role === "diamond") addSkill("acrobatics", 20);
    if (role === "queen") addSkill("psyniscience", 10);
    const stacks = xenosBattle(owned("cognition")[0]);
    for (const k of ["dodge", "parry"]) if (stacks?.[k]) addSkill(k, amount(stacks[k], 30));
    const dodge = xenosBattle(owned("mirage")[0])?.evade;
    if (dodge) for (const k of ["dodge", "parry"]) addSkill(k, dodge);
  }
  if (xenosBattle(actor)?.hunted) for (const k of ["dodge", "parry"]) addSkill(k, -20);
  if (ctx.xenosFlying) {
    const n = 5 * xenoBonus(actor, "ag");
    for (const entry of system.groupSkills?.operate || []) {
      if (RE_AERO.test(entry.name)) entry.total += n;
    }
  }
}

export function applyXenosTraits(ctx) {
  const { items, system, traitCharBonus: bonuses } = ctx;
  const powers = _collectXenosPowers(ctx);
  const order = xenosBattle(ctx.actor);
  if (!powers) {
    if (order?.limp) ctx.traitSpeedMod -= Math.max(...Object.values(order.limp), 0);
    if (order?.spiritFel) for (const k of ["ws","bs"]) {
      const c = system.characteristics[k];
      ctx.traitCharValueBonus[k] = (ctx.traitCharValueBonus[k] || 0) + order.spiritFel - (c.base || 0) - (c.advance || 0);
    }
    if (order?.spirit) for (const k of order.spirit === "spear" ? ["ws", "t"] : ["bs", "per"]) {
      ctx.traitCharValueBonus[k] = (ctx.traitCharValueBonus[k] || 0) + 10;
    }
    system.xenosTribeDebt = false;
    return;
  }
  const getLast = (key) => {
    const list = powers.get(key);
    return list ? list[list.length - 1] : undefined;
  };
  const grant = (key, n) => { if (n) bonuses[key] = (bonuses[key] || 0) + n; };
  if (xenoFlag(getLast("heights"), "xenosFlying") && hasScourgeKit(items)) {
    ctx.xenosFlying = true;
    grant("ag", 4);
  }
  if (powers.has("spires")) ctx.traitCharValueBonus.inf = (ctx.traitCharValueBonus.inf || 0) + 30;
  const body = xenoFlag(getLast("body"), "xenosBody");
  if (body) for (const k of ["ws","bs","s","t","ag","int","per","wp","fel","inf"]) {
    const n = Math.min(5, items.filter(i => body[i.id] === k && boneImplant(i)).length);
    if (n) ctx.traitCharValueBonus[k] = (ctx.traitCharValueBonus[k] || 0) + n;
  }
  if (order?.limp) ctx.traitSpeedMod -= Math.max(...Object.values(order.limp), 0);
  if (order?.spiritFel) for (const k of ["ws","bs"]) {
    const c = system.characteristics[k];
    ctx.traitCharValueBonus[k] = (ctx.traitCharValueBonus[k] || 0) + order.spiritFel - (c.base || 0) - (c.advance || 0);
  }
  if (order?.spirit) for (const k of order.spirit === "spear" ? ["ws", "t"] : ["bs", "per"]) {
    ctx.traitCharValueBonus[k] = (ctx.traitCharValueBonus[k] || 0) + 10;
  }
  const masks = powers.has("actor") ? activeMasks(ctx.actor) : new Set();
  for (const key of ["isha", "vaul", "asuryan"]) if (masks.has(key)) grant("int", 2);
  if (masks.has("asuryan")) grant("fel", 2);
  if (masks.has("khaine")) grant(xenoFlag(getLast("actor"), "xenosMasks")?.stat === "bs" ? "bs" : "ws", 4);
  if (masks.has("morai")) {
    const fb = (ctx.preCharBonuses.fel || 0) + (bonuses.fel || 0) + (ctx.pathPassives?.charBonus?.fel || 0);
    for (const k of ["int", "wp"]) ctx.traitCharValueBonus[k] = (ctx.traitCharValueBonus[k] || 0) + fb;
  }
  if (xenoFlag(getLast("play"), "xenosRole")?.role === "knight") ctx.traitSpeedMod += 2;
  if (powers.has("star")) grant("per", 2);
  if (powers.has("kurnathi") && oathCount(items) >= 5) { grant("ws", 2); grant("bs", 2); }
  if (powers.has("prince")) for (const k of ["ws", "bs", "s"]) grant(k, upgrade(items, "Принц Кхейна", k, 4));
  if (powers.has("hammer")) grant("int", upgrade(items, "Кузнец Ваула", "int", 10));
  if (powers.has("horn")) for (const k of ["bs", "ws"]) grant(k, upgrade(items, "Охотник Курноуса", k, 4));
  if (powers.has("mind")) {
    const un = k => (system.characteristics[k]?.supernatural || 0) + (bonuses[k] || 0) + (ctx.pathPassives?.charBonus?.[k] || 0);
    const diff = un("int") - un("wp");
    grant(diff > 0 ? "wp" : "int", Math.abs(diff));
  }
  if (xenoFlag(getLast("dark"), "xenosDark")) { grant("s", 4); grant("t", 4); }
  const tribeDebt = Boolean(xenoFlag(getLast("tribeLeader"), "xenosDebt"));
  system.xenosTribeDebt = tribeDebt;
  const arms = battleCount(getLast("hands"));
  const extra = battleCount(getLast("deathHands"));
  if (tribeDebt) {
    if (system.daemonicTb) grant("t", -system.daemonicTb);
    system.daemonicTb = 0;
    if (arms) grant("s", arms);
  } else if (arms || extra) {
    grant("s", arms); grant("t", arms + extra);
    system.daemonicTb = (system.daemonicTb || 0) + arms + extra;
  }
  const great = powers.has("great");
  if (great) grant("t", 4);
  const state = huntState(getLast("beast"));
  if (state) {
    const profile = huntProfile(state.form, great, state.authority);
    for (const key of ["per", "s", "t", "fel"]) grant(key, profile[key]);
    if (profile.regen) system.implantRegen = Math.max(system.implantRegen || 0, profile.regen);
  }
}

export function applyXenosDerived(ctx) {
  const powers = _collectXenosPowers(ctx);
  if (!powers) return;
  const wings = powers.get("heights")?.[0];
  if (ctx.xenosFlying && powers.has("solarite")) {
    ctx.itemFlyerRating = Math.max(ctx.itemFlyerRating || 0, xenoBonus(ctx.actor, "ag") + 4 + 6);
  }
  if (wings && hasScourgeKit(ctx.items)) {
    const loss = amount(xenoFlag(wings, "xenosLoss"), 4);
    ctx.traitWoundsBonus = (ctx.traitWoundsBonus || 0) - loss;
    for (const [k, max] of [["s", 50], ["t", 60]]) {
      const stat = ctx.system.characteristics[k];
      if (stat?.total > max) {
        stat.bonus -= Math.floor(stat.total / 10) - max / 10;
        stat.total = max;
      }
    }
  }
  if (xenoFlag(powers.get("mantle")?.[0], "xenosPhase")) {
    ctx.itemFlyerRating = Math.max(ctx.itemFlyerRating || 0, xenoBonus(ctx.actor, "per"));
  }
  if (powers.has("dance")) {
    ctx.xenosDance = true;
    ctx.itemReactionsMod = (ctx.itemReactionsMod || 0) + 1;
  }
  let delta = powers.has("hydra") ? -(hydraState(ctx.actor)?.count || 0) : 0;
  if (powers.has("prince")) {
    delta += xenoBonus(ctx.actor, "s") + xenoBonus(ctx.actor, "t");
  }
  if (delta) ctx.traitWoundsBonus = (ctx.traitWoundsBonus || 0) + delta;
}

export function xenosAttack(actor, item, { isMelee, entries, fx, opts = {}, rofMode }) {
  const has = key => entries.some(p => p.key === key);
  const grant = (key, fields) => { if (!has(key)) entries.push({ key, ...fields }); };
  const flags = new Set(xenosItems(actor).map(xenosKey));
  const target = xenosTarget(opts);
  if (flags.has("speed") && target && !opts.talentToggles?.includes("Art of Speed")) {
    const delta = speedDelta(actor, target);
    if (delta) { fx.dmg += delta; fx.notes.push("Искусство Скорости · +" + delta + " к урону"); }
  }
  if (flags.has("box")) fx.notes.push("Шкатулка Иллюзий · активировать силовой щит даже при отсутствии урона");
  if (!isMelee && flags.has("storm") && rofMode === "suppression") fx.notes.push("Сметающий Шторм · −10 на сопротивление Подавлению");
  const command = xenosBattle(actor);
  if (command?.ice) {
    if (!isMelee) fx.reliability = (fx.reliability || 0) - 2;
    else if (!["powerField", "force", "warpWeapon", "flame", "mystical"].some(has) && item.system?.weaponType !== "power") {
      fx.loyalDamageType = "impact";
      fx.notes.push("Ледяное Царство · I(Cr)");
    }
  }
  if (isMelee && command?.glimmer && /мерцающ.*стал|shimmering steel|glimmering steel/i.test(item.name + " " + (item.system?.special || ""))) {
    grant("warpWeapon");
    fx.xenosGlimmer = true;
    fx.notes.push("Мерцание Клинков · Warp Weapon (1 раунд), половина Dmg");
  }
  if (!isMelee && flags.has("sky") && Number(item.system?.range) > 0) {
    const add = item.system.weaponType === "splinter" ? 20 : item.system.weaponType === "darklight" ? 10 : 0;
    if (add) fx.loyalRangeMult = (fx.loyalRangeMult || 1) * (1 + add / item.system.range);
  }
  if (!isMelee && xenoFlag(item, "xenosShard") && item.system?.magazineCur > 0) {
    grant("toxic");
    const prop = entries.find(e => e.key === "toxic");
    prop.rating = (Number(prop.rating) || 0) + 1;
    fx.notes.push("Осколок Яда · " + xenoFlag(item, "xenosShard").poison);
  }
  const task = xenosBattle(xenoOwned(actor, "priority")[0]);
  if (target?.uuid && (task?.targets?.includes(target.uuid) || command?.targets?.includes(target.uuid))) {
    const pen = task?.targets?.includes(target.uuid) ? xenoBonus(actor, "fel") : command.pen;
    fx.pen += pen;
    fx.notes.push("Приоритетная Задача · +" + pen + " к пробитию");
  }
  if (command?.weak && opts.aimTarget?.value === "joint") fx.dmg += Math.ceil(command.weak / 2);
  if (command?.learn && !isMelee) {
    const recoil = entries.find(e => e.key === "recoil");
    if (recoil?.rating > 0) recoil.rating--;
  }
  if (!isMelee && command?.distract && command.distract === target?.uuid && ["single", "semi"].includes(rofMode)) {
    const surge = entries.find(e => e.key === "surge");
    if (surge) surge.rating = (Number(surge.rating) || 0) + 2;
    else grant("surge", { rating: 2 });
  }
  const shuriken = xenoFlag(item, "xenosShuriken");
  if (!isMelee && shuriken) {
    if (shuriken === "precise") grant("eldarPrecise");
    if (shuriken === "proven") {
      grant("proven");
      const proven = entries.find(e => e.key === "proven");
      proven.rating = Math.max(4, Number(proven.rating) || 0);
    }
    if (shuriken === "cover") fx.notes.push("Сюрикены · игнорировать укрытие, скорость, высоту и ближний бой");
  }
  if (flags.has("bond")) {
    const mount = xenosMount(actor);
    if (mount) {
      if (flags.has("rider")) {
        fx.dmg += xenoBonus(actor, "per");
        fx.notes.push("Элита Всадников · +" + xenoBonus(actor, "per") + " к урону");
      }
      const spear = /копь[ёея]|пика|spear|lance/i.test(item.name);
      if (flags.has("hero") && target && !opts.talentToggles?.includes("Hero of Myths")) {
        const diff = larger(actor, target);
        fx.deg = (fx.deg || 0) + diff;
        if (spear) fx.bonusDice = (fx.bonusDice || 0) + Math.ceil(Math.max(0, size(target)) / 2);
        fx.notes.push("Герой Мифов · +" + diff + " успехов");
      }
      if (flags.has("knight") && (rofMode === "charge" || opts.techniqueOpts?.baseKey === "charge") && !opts.talentToggles?.includes("Knightly Legacy")) {
        fx.xenosKnight = true;
        fx.dmg += xenoBonus(mount, "s");
        if (spear) fx.bonusDice = (fx.bonusDice || 0) + 1;
        else (fx.bonusFormulas ||= []).push("1d5");
        fx.notes.push("Рыцарское Наследие · +" + xenoBonus(mount, "s") + " и " + (spear ? "1d10" : "1d5") + ", уклонение −5/СУ до −40");
      }
    }
  }
  if (xenoFlag(item, "xenosFilament") && has("monofilament")) {
    const mono = entries.find(e => e.key === "monofilament");
    mono.rating = (Number(mono.rating) || 0) + 1;
    grant("surge", { rating: 2 });
    fx.notes.push("Экзарх Варп-Пауков · Monofilament +1, Surge 2");
  }
  if (flags.has("cheap") && xenoFlag(item, "xenosCheap")?.actor === actor.uuid && !has("cheapShot")) {
    grant("cheapShot");
    fx.notes.push("Хитрый Приём Корсара · Cheap Shot");
  }
  const medusa = !isMelee && flags.has("empath") && medusaProfile(actor, item);
  if (medusa) {
    const pr = Math.max(0, Number(actor.system?.psyker?.rating) || 0);
    if (medusa === "eye") { fx.dmg += pr * 2; fx.pen += pr; }
    if (medusa === "empathy") { fx.dmg += pr; fx.pen += pr; }
    const mat = xenoOwned(actor, "material")[0];
    if (mat && xenoFlag(mat, "xenosStripWarp")) {
      for (let i = entries.length - 1; i >= 0; i--) {
        if (entries[i].key === "warpWeapon") entries.splice(i, 1);
      }
    }
    fx.notes.push("Эмпат · тест W · Незримая · бPR " + pr);
  }
  const doom = !isMelee && /Губительн(ый Шок|ый Шторм|ая Волна)|Doom(shock|wave|storm)/i.test(item.name);
  if (flags.has("hungry") && (isMelee || doom || opts.pointBlank || opts.rangeZone === "cb")) {
    for (const key of ["corrosive", "crippling"]) {
      const current = entries.find(e => e.key === key);
      if (!current) grant(key, { rating: isMelee || doom ? 3 : 1 });
      else if (Number.isFinite(Number(current.rating ?? 0))) current.rating = Number(current.rating || 0) + 1;
    }
    fx.notes.push("Голодная Тьма · Corrosive, Crippling");
  }
  if (!isMelee && flags.has("darkHand")) {
    const dark = xenoOwned(actor, "darkHand")[0];
    if (opts.pointBlank || xenoFlag(dark, "xenosClose")) {
      const bonus = Number(actor.system?.daemonicTb || 0);
      fx.dmg += bonus;
      fx.notes.push("Тёмная Длань · + " + bonus + " к урону");
    }
  }
  if (shaimeshWeapon(item) && shaimeshBlessing(item)) {
    for (const key of ["crippling", "felling", "toxic"]) {
      const current = entries.find(e => e.key === key);
      if (!current) grant(key, { rating: key === "felling" ? 4 : 2 });
      else if (Number.isFinite(Number(current.rating ?? 0))) current.rating = Number(current.rating || 0) + 2;
    }
    fx.notes.push("Благословение Шаимеша · Crippling +2, Felling 4/+2, Toxic +2");
  }
  if (isMelee && flags.has("play")) {
    const role = xenoFlag(xenoOwned(actor, "play")[0], "xenosRole")?.role;
    if (role === "rook" || role === "movingRook") {
      const dmg = role === "rook" ? 3 : 6;
      fx.dmg += dmg;
      fx.notes.push("Саэдат · Ладья · +" + dmg + " к урону");
    }
  }
  if (isMelee && flags.has("hydra")) {
    const spikes = hydraState(actor);
    if (spikes && spikes.glove.id === item.id && spikes.glove.system?.equipped) {
      fx.dmg += spikes.count;
      fx.pen += spikes.count;
      fx.notes.push("Гидрае · +" + spikes.count + " к урону и пробитию");
    }
  }
  if (isMelee && flags.has("fire") && !has("flame")) {
    const formula = "1d10+" + xenoBonus(actor, "int");
    grant("flame", { rating: formula });
    fx.notes.push("Огненные Раны · Flame (" + formula + ")");
  }
  if (!flags.has("hunt") && !flags.has("wild")) return;
  const bow = !isMelee && (has("draw") || /(?:^|[\s(/])(лук|дротик[и]?|bow|javelins?|darts?)(?:$|[\s)/])/i.test(item.name));
  if (!bow && !(isMelee && has("primitive"))) return;
  if (flags.has("wild")) {
    if (bow) {
      for (const [k, base, inc] of [["crippling", 3, 1], ["extreme", 8, -1], ["felling", 4, 2]]) {
        const prop = entries.find(e => e.key === k);
        if (prop) prop.rating = Math.max(1, (Number(prop.rating) || 0) + inc);
        else grant(k, { rating: base });
      }
      grant("mighty");
    } else for (const key of ["duelingWeapon", "powerField", "stepByStep"]) grant(key);
    fx.notes.push("Дикая Охота");
  }
  if (!flags.has("hunt")) return;
  for (let i = entries.length - 1; i >= 0; i--) {
    if (entries[i].key === "primitive") entries.splice(i, 1);
  }
  if (bow) {
    grant("veryReliable"); grant("razorSharp");
    const draw = entries.find(e => e.key === "draw");
    if (draw) Object.assign(draw, { rating: xenoBonus(actor, "s"), rating2Text: "∞" });
    fx.notes.push("Священная Охота · Very Reliable, Razor Sharp, без Primitive");
  } else {
    grant("reinforced"); grant("eldarRazorSharp"); grant("mighty");
    fx.notes.push("Священная Охота · Reinforced, Eldar Razor Sharp, Mighty, без Primitive");
  }
}

export function xenosBattle(doc, combat = globalThis.game?.combat) {
  const state = xenoFlag(doc, "xenosBattle");
  return state?.combat === (combat?.id || "") ? state : null;
}
export function hasScourgeKit(items) {
  const installed = items.filter(i => i.type === "implant" && xenoFlag(i, "installed"));
  return [/hollow bones|полые кости/i, /modified muscles|модифицированные мышцы/i, /wings|крылья/i]
    .every(re => installed.some(i => re.test(i.name)));
}
export function xenosTarget(opts = {}) {
  if ("targetActor" in opts) return opts.targetActor;
  const targets = globalThis.game?.user?.targets;
  return targets?.size === 1 ? [...targets][0]?.actor : null;
}
export function xenosMount(actor) {
  const bond = xenoFlag(xenoOwned(actor, "bond")[0], "xenosBond");
  if (!bond?.active || !bond.ids?.includes(bond.active)) return null;
  const mount = globalThis.game?.actors?.get?.(bond.active);
  return mount?.type === "character" && mount !== actor ? mount : null;
}
export const speedDelta = (actor, target) => Math.max(0, Math.floor(actor?.system?.movement?.spd - target?.system?.movement?.spd) || 0);
const size = a => Number(a?.system?.sizeTotal ?? a?.system?.size) || 0;
const larger = (a, t) => Math.max(0, size(t) - size(a));
export function xenosAttackContext(actor, weapon, opts = {}, res) {
  const target = xenosTarget(opts);
  const items = xenosItems(actor);
  const powers = new Map(items.map(item => [xenosKey(item), item]));
  const hit = (key, label, mod, auto = true) => {
    if (mod) res.hit.push({ key: "xenos-" + key, label, mod, auto, rof: null });
  };
  if (powers.has("vultures") && items.some(i => i.type === "armor" && i.system?.equipped && /призрачн|ghostplate/i.test(i.name))
      && items.some(i => i.type === "weapon" && i.system?.equipped && i.system.weaponClass === "heavy")
      && (weapon?.system?.drukhari || /splinter|darklight/.test(weapon?.system?.weaponType))) res.range.add("noUnbraced");
  if (powers.has("uniform") && items.some(i => i.type === "armor" && i.system?.equipped && /Death Jester Uniform|униформа шута смерти/i.test(i.name))) res.range.add("noUnbraced");
  const order = xenosBattle(actor);
  if (items.some(i => i?.type === "trait" && /^Quiet Elimination\b/i.test(String(i.name || "")))) {
    hit("quiet-elim", "Тихое Устранение · ножи, игольчатые или осколочные пистолеты", 10, false);
  }
  if (powers.has("trick") && !opts.isMelee) hit("trick", "Стрелок-Трюкач · необычная цель", 30, false);
  if (powers.has("sky") && !opts.isMelee && xenosBattle(powers.get("sky"))?.alone) {
    res.range.add("noLongPenalty");
    res.jointAimMod += 30;
  }
  if (order?.cult) hit("cult", "Гекатрица · подготовленный тест", order.cult, false);
  if (order?.weak) res.jointAimMod += order.weak * 2;
  const mount = powers.has("bond") && xenosMount(actor);
  const hidden = new Set();
  if (powers.has("speed") && Number.isFinite(target?.system?.movement?.spd)) hidden.add("Art of Speed");
  if (mount || powers.has("bond")) {
    hidden.add("Knightly Legacy");
    hidden.add("Hero of Myths");
    res.hit = res.hit.filter(h => !h.key.startsWith("Hero of Myths#"));
    if (target && mount && powers.has("hero")) hit("size", "Герой Мифов", larger(actor, target) * 10);
  }
  res.toggles = res.toggles.filter(t => !hidden.has(t.key));
  if (!target) return;
  const guards = xenosBattle(target)?.guards;
  if (guards?.length) hit("guards", "Личная Стража", -10 * Math.min(3, guards.length));
  const series = xenosBattle(powers.get("series"));
  if (series?.target && series.target === target.uuid) {
    res.hit = res.hit.filter(h => !h.key.startsWith("Incessant Dance#"));
    hit("series", "Непрекращающийся Танец", series.bonus);
  }
  const task = xenosBattle(powers.get("priority"));
  const bow = xenosBattle(powers.get("bow"));
  const c = globalThis.game?.combat;
  if (bow?.targets?.includes(target.uuid) && (!bow.turn || bow.turn === [c?.id, c?.round, c?.turn].join("/"))) {
    hit("bow", "Поклон Публике", bow.bonus);
  }
  if (target.uuid && (task?.targets?.includes(target.uuid) || order?.targets?.includes(target.uuid))) hit("task", "Приоритетная Задача · ступень прицеливания", 10);
  if (mantleActive(target)) {
    hit("mantle", "Мантия Странника · на 1 попадание меньше, минимум 1", -xenoBonus(target, "ag"));
  }
}


export function mantleActive(target) {
  if (!target || (globalThis.game?.combat?.round || 1) >= 3) return false;
  const mantle = xenoOwned(target, "mantle")[0];
  return !!mantle && !xenosBattle(mantle)?.attacked;
}
export async function xenosAfterAttack(actor, target, hits, mode) {
  if (!actor?.isOwner || !actor.updateEmbeddedDocuments) return;
  const changes = [];
  for (const i of xenosItems(actor)) {
    const key = xenosKey(i);
    if (key !== "mantle" && key !== "series") continue;
    const state = xenosBattle(i) || {};
    const save = data => changes.push({ _id: i.id, ["flags." + NS + ".xenosBattle"]: { ...data, combat: globalThis.game?.combat?.id || "" } });
    if (key === "mantle" && !state.attacked) save({ attacked: true });
    if (key !== "series" || !target?.uuid) continue;
    if (state.target !== target.uuid && ["free", "counter", "counterattack"].includes(mode)) continue;
    const previous = state.target === target.uuid ? state.bonus || 0 : 0;
    const bonus = Math.min(30, previous + (hits > 0 ? 10 : 0));
    if (state.bonus !== bonus || state.target !== target.uuid) save({ target: target.uuid, bonus });
  }
  if (changes.length) await actor.updateEmbeddedDocuments("Item", changes);
}

export function arenaPenalty(actor) {
  const c = globalThis.game?.combat;
  const state = xenoFlag(actor, "wychArena");
  const arena = state?.penalty != null ? state : xenosBattle(xenoOwned(actor, "arena")[0]);
  if (!arena?.penalty || arena.round !== (c?.started ? c.id + "/" + c.round : "")) return 0;
  if (!c?.started && arena.expires != null && arena.expires <= globalThis.game?.time?.worldTime) return 0;
  return arena.penalty;
}

export function hasCrowSpirits(actor) {
  const b = String(actor?.system?.band || "");
  if (b === "crowSpirits" || b === "ravenSpirits") return true;
  return xenosItems(actor).some(i =>
    i?.type === "trait" && /Не Оставляя Свидетелей|Leaving No Witnesses|Враньи Духи/i.test(String(i.name || ""))
  );
}

export function xenosTestMods(actor, { skillKey, charKey, spec } = {}) {
  const out = [];
  const order = xenosBattle(actor);
  const add = (key, label, mod, auto = false) => out.push({ key: "xenos-" + key, label, talent: label, mod, adv: false, deg: 0, auto });
  const target = xenosTarget();
  if (["dodge","parry"].includes(skillKey) || !skillKey && charKey === "ag") {
    const penalty = arenaPenalty(actor);
    if (penalty) add("arena", "Гладиаторы Комморага", penalty, true);
  }
  if (target && skillKey === "medicae" && xenoOwned(target,"body").length) add("body","Новое Тело", -20, true);
  const speechItems = xenoOwned(actor, "speech");
  if (speechItems.length) {
    if (target && charKey === "fel") {
      const delta = actor.system.characteristics.fel.total - target.system?.characteristics?.fel?.total;
      if (delta > 0) add("speech", "Утончённая Речь", delta);
    }
    const isSocial = charKey === "fel" || ["charm", "command", "commerce", "deceive", "inquiry", "interrogate", "intimidate", "scrutiny"].includes(skillKey);
    if (isSocial && speechItems.some(i => i.type === "trait")) {
      add("speech-lore", "Утончённая Речь (знания +10 о фракции собеседника)", 15, false);
    }
  }
  if ((charKey === "fel" || ["charm", "command", "commerce", "deceive", "inquiry", "intimidate"].includes(skillKey)) && xenoOwned(actor, "threads").length) {
    const bonus = 3 * xenoBonus(actor, "fel");
    if (bonus) add("threads", "Невидимые Нити · Культы / Инкубы / Ковены", bonus, false);
  }
  if (!skillKey && charKey === "wp" && hasCrowSpirits(actor)) {
    out.push(
      { key: "xenos-crow-frenzy", talent: "Враньи Духи", label: "Враньи Духи · сопротивление Ярости / уход от боя (не азуриане)", mod: -20, adv: false, deg: 0, auto: false },
      { key: "xenos-crow-mind",   talent: "Враньи Духи", label: "Враньи Духи · против гипно-индоктринации / чтения мыслей", mod: 60, adv: false, deg: 0, auto: false },
      { key: "xenos-crow-note",   talent: "Враньи Духи", label: "Не Оставляя Свидетелей", mod: 0, adv: false, deg: 0, auto: false,
        note: "Игнорирует Daemonic Presence; иммунитет к пыткам и чтению прошлого/будущего; Fear (2) против демонов рангом ниже Герольда." }
    );
  }
  if (!skillKey && charKey === "wp" && order?.presence) add("presence", "Ужасающее Присутствие · воздействие на разум", order.presence);
  if (!skillKey && charKey === "wp" && order?.will) add("will", "Высшая Воля · Страх, Шок, Подавление", order.will - actor.system.characteristics.wp.total);
  if (["dodge","parry","command"].includes(skillKey) && order?.cult) add("cult","Гекатрица · подготовленный тест", order.cult);
  if (charKey === "wp" && !skillKey && target && xenoOwned(target,"aristocracy").length
    && ["aeldari","eldar","asuryani","exodite","ynnari","corsair"].includes(actor.system?.race)) add("aristocracy","Сопротивление социальному тесту Владыки", -20);
  if (skillKey === "command" && xenoOwned(actor, "archsybarite").length) {
    const n = xenosBattle(xenoOwned(actor, "archsybarite")[0])?.cohesion || 0;
    if (n >= 10) out.push({ key: "xenos-cohesion", label: "Архисибарит · свой отряд", talent: "Архисибарит", mod: 0, adv: false, auto: false,
      deg: n === 30 ? Math.max(0, xenoBonus(actor,"fel") - Math.floor(actor.system.characteristics.fel.total / 10)) + 4 : Math.ceil(n / 20) });
  }
  if (!skillKey && charKey === "wp") {
    if (order?.morale) add("morale", "Домино · Мораль", order.morale);
    if (order?.hunted) add("hunt", "Конец Охоты · Страх, Шок, Подавление", -20);
    if (order?.lord) add("lord", "Повелитель Экзодитов · Мораль", order.lord);
  }
  if (!skillKey && charKey === "t" && order?.hunted) add("stun", "Конец Охоты · против оглушения", -20);
  if (skillKey === "athletics" && xenoOwned(actor, "heights").length) {
    const implants = xenosItems(actor).filter(i => i.type === "implant" && xenoFlag(i, "installed") && /bat wings|крылья летучей мыши|monoclaws|монокогти/i.test(i.name));
    if (implants.length) add("climb", "Бичеватель · Карабканье", 20 * implants.length);
  }
  return out;
}


export function boneImplant(i) {
  return ["implant","cybernetic"].includes(i.type) && xenoFlag(i, "installed") &&
    /wraithbone|психокост/i.test((i.name || "") + " " + (i.system?.description || ""));
}
