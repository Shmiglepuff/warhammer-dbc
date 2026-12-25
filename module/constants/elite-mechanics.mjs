import { xenosRank } from "../elite/xenos-passives.mjs";
// Здесь только проверенные числовые эффекты. Условия сцены подтверждает игрок.
// Имена приводятся к виду компендиума, тип документа существенен. Наличие
// архетипа само по себе не даёт персонажу все покупаемые таланты его ветки.
import { specialtySame } from "./skills.mjs";

const social = "charm command commerce deceive inquiry interrogate intimidate";
const test = (keys, mod, when = "", opts = {}) => ({ keys: keys.split(" "), mod, when, ...opts });
const hit = (mod, when, kind = "") => ({ mod, when, kind });
const norm = s => s.trim().toLowerCase().replace(/ё/g, "е").replace(/[–—]/g, "-").replace(/[’‘]/g, "'").replace(/\s+/g, " ");
const parts = name => String(name || "").split(/\s+\/\s+/);
const defs = new Map();
function define(type, name, data) {
  const aliases = parts(name);
  const rule = { ...data, name, label: aliases.find(s => /[а-яё]/i.test(s)) || name };
  for (const alias of aliases) defs.set(type + ":" + norm(alias), rule);
}
define("trait", "Striking Performance / Разящее Представление", { passive: "performance", summary: "Движение ×3, Натиск ×6 и Бег ×12 от SPD. Сохраняются запреты стойки и брони." });
define("talent", "Blood Dancer / Кровавый Танцор", { summary: "Power Field для четырёх видов оружия действует и при парировании." });
define("talent", "Performance of Blades / Представление Клинков", { summary: "Преимущество на Быструю и Молниеносную атаки. Обычные штрафы сохраняются." });
define("trait", "Beast Master / Мастер Зверей", { passive: "beasts", summary: "В панели миньонов лимит зверей увеличен на P.b. Обучение до 3 × P.b зверей сразу. Требование по Влиянию снято." });
define("trait", "Old Feelings / Старые Ощущения", { tests: [test("intimidate interrogate", 20, "без маски"), test("charm commerce deceive inquiry", -20, "без маски")] });
define("trait", "Haemonculi Coven / Ковен Гемункулов", { tests: [test("medicae scholasticLore:Chymistry trade:Chymist", 80, "работа в лаборатории Гемункула")] });
define("trait", "Invisible Threads / Невидимые Нити", { summary: "+F.b×3 на социальные взаимодействия с Культами Ведьм, Святилищами Инкубов и Ковенами Гемункулов." });
define("talent", "The Contract Network / Сеть Контрактов", { summary: "До Inf.b Архонта раз в месяц реквизиция R2 снаряжения по одной единице через сеть контрактов." });
define("trait", "Power of Strength / Власть Силы", { tests: [test("command", 15, "свой отряд, без детальных команд"), test("intimidate", 15, "вместо Командования своим отрядом")] });
define("talent", "The Cold of Darkness / Холод Тьмы", { limit: 4, tierByRank: [1, 2, 2, 2], summary: "Первое взятие даёт ранг 0. Повторные покупки идут по цене второго уровня." });
define("talent", "Fear Incarnate / Воплощение Страха", { limit: 3, summary: "До трёх рангов. Каждый усиливает Страх против цели с Меткой Мести." });
define("talent", "Eternal Darkness / Вечная Тьма", { limit: 2, tierByRank: [1, 2], summary: "Повторная покупка стоит как талант второго уровня." });
define("trait", "Equalize The Odds / Уравнивание Шансов", { tests: [test("*", 10, "прорыв к своему отряду в пределах 200 м")], hit: hit(10, "прорыв к своему отряду в пределах 200 м") });
define("talent", "Flayer / Свежеватель", { passive: "flayer", summary: "В рукопашной Extreme (8/−1) и Felling (2/+2).", tests: [test("interrogate", 20, "пытка"), test("scrutiny", 20, "распознать ложь при пытке")] });
define("talent", "Disciple of Yaelindra / Ученик Яэлиндры", { passive: "yaelindra", summary: "+1 к имеющимся рейтингам Felling, Toxic и Hallucinogenic." });
define("trait", "Mercenary of the Word / Наёмник Слова", { tests: [test("commerce", 20, "оплата соразмерно угрозе")] });
define("trait", "Mercenary of the Matter / Наёмник Дела", { passive: "matter", summary: "Штраф за атаку в сочленение снижен на 20." });
define("trait", "Intoxicating Uproar / Пьянящий Рёв", { tests: [test("awareness", 20, "слух")] });
define("talent", "For He Cares Not / Ему Не Важно", { hit: hit(20, "Полная атака при Кровотечении", "melee") });
define("trait", "Fleshmetal Body / Тело Из Плотеметалла", { passive: "fleshmetal", summary: "+10 к максимуму Ран. Бег недоступен, Натиск ограничен Полным движением." });
define("trait", "Living Arsenal / Живой Арсенал", { passive: "arsenal", summary: "Стрелковое оружие не заклинивает и не перегревается." });
define("trait", "Broken Chains / Порванные Цепи", { passive: "chains", summary: "+3 к базовому пси-рейтингу и +2 к бонусу Воли." });
define("trait", "Assassin Frame / Фрейм Ассасина", { tests: [test("@s @ag", 10, "тест руками"), test("athletics", 20, "прыжок или карабканье")] });
define("trait", "Lumbering Giant / Громыхающий Гигант", { passive: "giant", summary: "+10 к максимуму Ран. Бег недоступен." });
define("trait", "Masterpiece Frame / Фрейм Шедевра", { tests: [test("trade techUse", 30, "кибернетика или бионика только для своего фрейма")] });
define("trait", "Voice of Omnissiah / Глас Омниссии", { tests: [test(social, 30, "Механикум, Скитарии или Механикус Марса")] });
define("talent", "Blade-Lock / Сцепка Клинков", { hit: hit(10, "следующая атака по цели сцепки за 2 успеха") });
define("trait", "Титул Магистра Ордена / Master of the Chapter", { tests: [test("command operate:Voidship", 20, "орбитальная поддержка")] });
define("trait", "Пастырь Пограничья / Frontier Shepherd", { tests: [test("survival", 10), test("@t", 10, "болезни, климатическое истощение, жара или холод")] });
define("talent", "Vow of the Commander / Обет Командира", { tests: [test("command", 10, "активна Молитва Воодушевления, без Слова Пастыря")] });
define("talent", "Borrowed Mandate / Заёмный Мандат", { tests: [test("scrutiny interrogate", 10, "фигурант дела, есть поручение Наставника и Инсигния")] });
define("trait", "Корона Пограничья / Exile’s Crown", { tests: [test("command charm intimidate", 10, "Домен или переговоры по скреплённому договору")] });
define("talent", "Into the Unknown / В Неведомое", { tests: [test("navigation:Stellar survival awareness", 10, "неисследованная или аномальная область"), test("navigation:Stellar survival awareness", 0, "разведка маршрутов, ресурсов или следов колоний в такой области", { deg: 1 })] });
define("trait", "Чёрный Реестр / Ledger of Leverage", { tests: [test("charm commerce deceive intimidate", 10, "цель из Чёрного Реестра")] });
define("talent", "Voice of the Warrant / Уполномоченный Представитель", { tests: [test("charm deceive commerce", 10, "представительство с печатью, без заимствованного Peer")] });
define("talent", "Whispers of Betrayal / Шёпот Заговора", { tests: [test("inquiry scrutiny", 20, "расследование заговора или саботажа")] });
define("talent", "Astrogator’s Sixth Sense / Звёздное Чутьё", { tests: [test("operate:Voidship operate:Aeronautica navigation:Stellar", 10, "астероиды, туманность, гравитация, шторм или мины")] });
define("trait", "Песнь Поля Геллера / Song of the Gellar Field", { tests: [test("psyniscience", 10, "против угроз из Варпа по условиям Песни")] });
define("talent", "Questing Mind / Ищущий Разум", { tests: [test("survival navigation:Surface navigation:Stellar", 10, "неизведанный мир, скиталец, руины или ксено-комплекс"), test("@wp", 10, "Страх в такой области")] });
define("trait", "Препарирование Генетора / Genetor’s Dissection", { tests: [test("medicae interrogate forbiddenLore", 10, "активный Биопрофиль, Допрос по болевым точкам")] });
define("talent", "Biosanct Purge / Биологическая Чистка", { tests: [test("medicae scholasticLore:Chymistry", 20, "болезни, яды, споры или биооружие")] });
define("trait", "Алгебра Подрыва / Master of Demolition", { tests: [test("techUse", 20, "установка или обезвреживание мин и подрывных зарядов")] });
define("talent", "Breach Specialist / Мастер Пролома", { hit: hit(10, "укрепления, двери, автотурели или неподвижная техника") });
define("talent", "Sapper’s Precision / Сапёрная Выучка", { tests: [test("awareness techUse", 20, "обнаружение, маскировка и обезвреживание мин и ловушек")] });
define("trait", "Мастер Полиморфина / Polymorphine Mastery", { tests: [test("deceive", 20, "выдать себя за скопированную цель")] });
define("trait", "Рой Инфоцитов / Infocyte Swarm", { tests: [test("techUse security", 10, "система с доступом через инфоцитов")] });
define("trait", "«Естественные Причины» и Чтение Химии / Natural Causes & Forensic Ghost", { tests: [test("medicae trade:Chymist", 20, "диагностика отравлений, ядов или подбор противоядий")] });
define("trait", "Тактические Ордера Участка / Tactical Precinct Warrants", { tests: [test("awareness logic", 10, "поиск улик по соответствующему Ордеру")] });
define("talent", "Gavel of Dread / Молот Правосудия", { tests: [test("intimidate scholasticLore:Judgement", 10, "оглашение Приговора")] });
define("talent", "Shadow Tail / Незримый Хвост", { tests: [test("stealth awareness", 20, "скрытая слежка в городе, толпе или транспорте")] });
define("talent", "Badge Reveal / Сорвать Маску", { hit: hit(30, "первая атака из легенды по не подозревающей об этом цели до 10 м") });
define("trait", "Кибермастиф и Выучка Дрессировщика / Cyber-Mastiff Bond", { tests: [test("survival techUse", 10, "сложная команда или полевой ремонт кибермастифа")] });
define("trait", "Власть Официо Префектус / Mandate of the Officio Prefectus", { tests: [test("scrutiny", 10, "солдаты и офицеры Гвардии"), test("intimidate", 10, "солдаты и офицеры Гвардии", { cap: "prefectus" })] });
define("talent", "Stern Glare / Суровый Взгляд", { tests: [test("intimidate", 10, "подчинённые и союзники-имперцы", { cap: "prefectus", group: "uniform" }), test("intimidate", 20, "те же цели, полный мундир Комиссариата", { cap: "prefectus", group: "uniform" })] });
define("talent", "Political Officer’s Vigil / Железный Присмотр", { tests: [test("scrutiny interrogate", 20, "выявление лжи, саботажа, мутации или следов Варпа в полку")] });
define("trait", "Сокрушающий Таран / Avalanche Charge", { tests: [test("athletics", 10, "Напролом со щитом", { via: "s" })] });
define("talent", "Good Boy’s Medal / Медаль за Службу", { tests: [test("@ws @wp", 10, "после применения Медали до конца следующего Хода")], hit: hit(10, "после применения Медали до конца следующего Хода", "melee") });
define("talent", "Sworn Guardian / Клятвенный Страж", { tests: [test("parry", 10, "Bodyguard ради Охраняемого")] });
define("talent", "Unleash the Lions / Спустить Львов", { tests: [test("athletics", 10, "Напролом без союзников в радиусе 5 м", { via: "s" })] });
define("trait", "Only the Worthy Ones! / Только Достойные!", { tests: [test(social, 10, "преступный мир", { group: "corsairs" }), test(social, 15, "корсары, орксары или пираты", { group: "corsairs" })] });
define("talent", "Corsair Prince / Принц Корсаров", { tests: [test(social, 20, "слабее или ниже по статусу")] });
define("trait", "Yirraith kil Yirraith / Око за Око", { tests: [test("*", 10, "враг атаковал господина")], hit: hit(10, "враг атаковал господина") });
define("trait", "Warlord of Kaela Mensha Khaine / Полководец Каэла Менша Кхейна", { tests: [test("command", 10, "свой Аспект")] });
define("trait", "Athe–Ann / Лорд–Воин", { tests: [test("command", 20, "командование эльдарами")] });
define("trait", "Grand–Strategist / Гранд–Стратег", { tests: [test("logic @int", 20, "стратегия и связь между боями и миссиями")] });
define("trait", "The Blade of Asuryan / Клинок Азуриана", { passive: "warlock", summary: "+1 к базовому пси-рейтингу." });
define("trait", "The Sorrow of the Hearer / Горе Слышащего", { tests: [test(social, -10, "не конструкт и не последователь Пути Скорби", { group: "spirit" }), test(social, 20, "психокостяной конструкт", { group: "spirit" })] });
define("trait", "The Rhythm of the Soul / Ритм Души", { passive: "spiritseer", summary: "+1 к базовому пси-рейтингу." });
define("trait", "An Inescapable Event / Неизбежное Событие", { passive: "farseer", summary: "+2 к базовому пси-рейтингу." });
define("talent", "The Skill of the Weaver / Мастерство Ткача", { limit: 3, extraXp: 200, summary: "Каждая повторная покупка дороже на 200 XP." });
define("trait", "Bloody Hands / Кровавые Руки", { passive: "bloodyHands", summary: "За каждые 3 уровня Обескровливания +1 к урону и пробитию в рукопашной. Минимум 1 уровень. Нет штрафа к тестам Стойкости." });
define("talent", "Lava Shell / Лавовая Оболочка", { passive: "lava", summary: "Рукопашные атаки получают Flame." });
define("trait", "The Voice of Power / Голос Власти", { tests: [test(social, 30, "другие эльдары")] });
define("trait", "The Guard Blade / Охранный Клинок", { passive: "guard", tests: [test("parry", 10)], summary: "+1 Реакция только для Парирования." });
define("trait", "Twilight Puppeteer / Кукловод Сумерек", { tests: [test("charm commerce deceive inquiry interrogate intimidate", 20)] });
define("talent", "Hand Trick / Ручной Фокус", { passive: "creidann", summary: "Крейданн получает Independent. Свойство добавляется к профилю выстрела." });
define("trait", "Selfless Warrior / Самоотверженный Воин", { tests: [test("parry @ws @s", 30, "сопротивление обезоруживанию вместо штрафа противнику")] });
define("trait", "Shadow Mask / Маска Тени", { tests: [test("acrobatics awareness navigation:Surface scrutiny security sleightOfHand stealth survival", 20, "вне боя")] });
define("talent", "Rune Library / Библиотека Рун", { limit: 3, summary: "К пределу Рун добавляются I.b и ступени запретных знаний об археотехе за каждый ранг." });
define("talent", "Rune Calculator / Вычислитель Рун", { limit: 3, summary: "В начале боя каждый ранг даёт ещё I.b Рун." });

export function eliteRule(type, name) {
  if (type !== "trait" && type !== "talent") return null;
  const aliases = parts(name);
  const def = defs.get(type + ":" + norm(aliases[0]));
  if (!def || !aliases.every(s => defs.get(type + ":" + norm(s)) === def)) return null;
  return def;
}

export function ownedEliteRules(items) {
  const rules = new Set();
  for (const item of items?.values?.() ?? items ?? []) {
    const rule = eliteRule(item?.type, item?.name);
    if (rule) rules.add(rule);
  }
  return rules;
}

export function elitePassives(items) {
  const active = new Set();
  for (const rule of ownedEliteRules(items)) if (rule.passive) active.add(rule.passive);
  return active;
}

export function eliteTestMods(actor, { skillKey, charKey, spec }) {
  const rows = [];
  for (const rule of ownedEliteRules(actor?.items)) {
    for (const [i, t] of (rule.tests || []).entries()) {
      if (t.via && t.via !== charKey) continue;
      if (!t.keys.some(token => {
        if (token === "*") return !!(skillKey || charKey);
        const [key, specialty] = token.split(":");
        if (!skillKey) return key === "@" + charKey;
        return key === skillKey && (!specialty || specialtySame(spec, specialty));
      })) continue;
      rows.push({ key: "elite-" + rule.name + "#" + i, label: [rule.label, t.when].filter(Boolean).join(" · "),
        talent: rule.label, mod: t.mod, deg: t.deg || 0, auto: !t.when, group: t.group, cap: t.cap });
    }
  }
  return rows;
}

export function eliteHitMods(actor, melee) {
  const rows = [];
  for (const rule of ownedEliteRules(actor?.items)) {
    const h = rule.hit;
    if (!h || (h.kind && h.kind !== (melee ? "melee" : "ranged"))) continue;
    rows.push({ key: "elite-" + rule.name, label: rule.label + " · " + h.when, mod: h.mod, auto: false });
  }
  return rows;
}

export function eliteTalentRank(actor, doc) {
  const craft = xenosRank(actor, doc);
  if (craft) return craft;
  const rule = eliteRule("talent", doc.name);
  if (!rule?.limit) return null;
  let owned = 0;
  for (const item of actor?.items?.values?.() ?? actor?.items ?? []) {
    if (eliteRule(item.type, item.name) === rule) owned++;
  }
  return {
    owned, limit: rule.limit, full: owned >= rule.limit,
    tier: rule.tierByRank?.[Math.min(owned, rule.limit - 1)] || doc.system?.tier || 1,
    extraXp: Math.min(owned, rule.limit - 1) * (rule.extraXp || 0)
  };
}
