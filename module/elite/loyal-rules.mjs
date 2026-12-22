// Здесь только проверенные числовые модификаторы. Сюжетные условия, связь,
// видимость и границы подразделения подтверждаются выбором целей и флажками.
// ID устойчив к переименованию переводов. Один предмет не даёт соседние таланты.
const normalize = s => String(s ?? "").toLowerCase().replace(/ё/g, "е")
  .replace(/[’‘]/g, "'").replace(/[—–]/g, "-").replace(/\s+/g, " ").trim();
const aliases = name => String(name || "").split(/\s+\/\s+/);
const byName = new Map();
export const loyalRules = new Map();
export const championEngine = "Чемпион Императора";
// У самого доспеха всегда есть базовое поле. Изменяем его порог, не добавляя
// второго броска поля и не импортируя движок ресурсов в каталог экипировки.
export function faithRating(_item, actor) {
  const flags = actor?.flags?.["warhammer-dbc"];
  if (!flags || !ownedLoyalRules(actor).has("pendulum")) return 35;
  const effect = flags.loyalLedger?.pendulum;
  if (effect?.combat && effect.combat !== globalThis.game?.combat?.id) return 35;
  if (effect?.overload) return 0;
  const steps = Number(flags.lengMap?.[championEngine]?.value) || 0;
  return 35 + 5 * Math.max(0, Math.min(3, Math.floor(steps)));
}
export const loyalTargetKey = actor => actor.uuid.replace(/[^A-Za-z0-9]/g, "_");
export function selectedEnemy() {
  const targets = Array.from(globalThis.game?.user?.targets || []);
  return targets.length === 1 ? targets[0].actor : null;
}
export function verdictFor(actor, target = selectedEnemy()) {
  if (!target?.uuid) return null;
  const row = actor.flags?.["warhammer-dbc"]?.loyalLedger?.circles?.[loyalTargetKey(target)];
  if (row?.combat && row.combat !== globalThis.game?.combat?.id) return null;
  return row || null;
}
function rule(id, type, name, data) {
  const keys = aliases(name);
  const label = keys.find(k => /[а-яё]/i.test(k)) || keys[0];
  const def = { id, type, name, label, ...data };
  loyalRules.set(id, def);
  for (const key of keys) byName.set(type + ":" + normalize(key), def);
}
export function loyalRule(item) {
  const type = item?.type;
  if (type !== "trait" && type !== "talent" && type !== "ability") return;
  for (const key of aliases(item.name)) {
    const n = normalize(key);
    const def = type === "ability"
      ? byName.get("talent:" + n) || byName.get("trait:" + n)
      : byName.get(type + ":" + n);
    if (def) return def;
  }
}
export function ownedLoyalRules(actor) {
  const rules = new Map();
  for (const item of actor?.items || []) {
    const def = loyalRule(item);
    if (def) rules.set(def.id, def);
  }
  return rules;
}
const test = (keys, mod, when = "", options = {}) => ({ keys: keys.split(" "), mod, when, ...options });
const hit = (mod, when = "", side = "", extra = {}) => ({ mod, when, side, ...extra });
const action = (label, effect, scope = "self", duration = "combat", extra = {}) => ({ label, effect, scope, duration, ...extra });
const fear = "Страх или Подавление";
const evade = "dodge parry";
const social = "charm command commerce deceive inquiry interrogate intimidate";
const surface = /surface|поверхн|наземн/i;
const lore = "scholasticLore commonLore forbiddenLore";

// Караул, ордена и Экклезиархия
rule("titan", "talent", "Tesseract Vault / Тессерактовый Лабиринт", { tests: [test("interrogate " + lore, 20, "узник тессерактового лабиринта")] });
rule("ammo", "trait", "Конструктор Боекомплекта Вахты / Watch-Armoury Munitions", {
  summary: "Выберите один спецбоеприпас для болт-оружия или дробовика. Для уже заряженного особого патрона повторно не отмечайте."
});
rule("sigismund", "talent", "Oath of Sigismund / Клятва Сигизмунда", {
  hits: [hit(20, "Чистый Удар Чёрным Мечом", "melee", { rof: ["melee"] })],
  summary: "В окне обычной атаки Чёрным Мечом выберите Extreme (8)."
});
rule("crux", "trait", "Крукс Терминатус / Crux Terminatus", {
  hits: [hit(10, "следующая атака по источнику после полного предотвращения Крита")],
  tests: [test("wp", 10, "вместо атаки против Подавления от источника предотвращённого Крита")]
});
rule("deathwing", "talent", "Deathwing’s Stubbornness / Упорство Крыла Смерти", { tests: [test("*", 20, "Haywire или сбой терминаторской брони")] });
rule("wedge", "trait", "Заготовленные Планы Кодекса / Codex Contingencies", {
  actions: {
    pen: action("Клин и Молот · +10, +2 Pen", { hits: [hit(10, "", "melee", { rof: ["charge"] })], chargePen: 2 }, "one", "round"),
    shock: action("Клин и Молот · +10, Shocking", { hits: [hit(10, "", "melee", { rof: ["charge"] })], chargeShock: true }, "one", "round")
  }
});
rule("company", "talent", "Lead from the Front / Впереди Роты", { actions: {
  mark: action("Впереди роты · +10", { hits: [hit(10, "следующая атака по отмеченному врагу")] }, "allies", "round")
}});
rule("codex", "talent", "Master of Doctrines / Мастер Доктрин", { actions: {
  devastator: action("Опустошитель", { hits: [hit(10, "не двигались в этот ход", "ranged")] }, "allies"),
  assault: action("Штурм", { hits: [hit(10, "Натиск или врагов больше", "melee")] }, "allies"),
  tactical: action("Тактика", { init: 1, tests: [test(evade, 10, "укрытие или выход из боя")] }, "allies")
}});
rule("confession", "trait", "Печать Исповедальни / Seal of the Confessional", { actions: {
  vow: action("Епитимья · +10", { tests: [test("wp", 10, "разово против Страха, Одержимости или Порчи")] }, "one", "manual"),
  broken: action("Нарушена · −10 W", { tests: [test("wp", -10)] }, "one", "manual")
}});
rule("pastor", "talent", "Steadfast Pastor / Непреклонный Пастырь", { actions: {
  loyalty: action("Стойкость паствы", { tests: [test("wp", 10, "против смены лояльности")] }, "group", "manual"),
  exposed: action("Ложь вскрыта", { tests: [test("wp", 20, "против смены лояльности")] }, "group", "manual")
}});
rule("culture", "trait", "Синкретический Катехизис / Syncretic Creed", { actions: {
  peace: action("Община · +10", { tests: [test("charm inquiry trade", 10, "мирный контакт с общиной")] }, "group", "manual")
}});
rule("witness", "talent", "Fearless Witness / Бесстрашный Свидетель", { tests: [test("wp", 10, "Страх от ксеносов, гигантской фауны или незнакомых явлений")] });
rule("pilgrim", "talent", "Wayfinder’s Blessing / Благословение Следопыта", { actions: {
  path: action("Молитва странника", { tests: [test("navigation", 10, "ориентирование"), test("awareness", 10, "засады")] }, "allies", "manual")
}});
rule("language", "trait", "Смысл и Подтекст / Subtext & Cadence", { tests: [test("linguistics", 10), test("trade", 10, "", { spec: /linguist|лингвист|языковед/i })] });
rule("catechism", "trait", "Единый Катехизис / Laud Hailer of Unity", { actions: {
  words: action("Перевод · +10", { tests: [test("charm command intimidate", 10, "переговоры через Диалогус")] }, "one", "manual")
}});
rule("grammar", "trait", "Грамматика Чистоты / Grammar of Purity", { tests: [test("wp", 20, "Порча, гипноз или внушение при чтении проклятого текста")] });
rule("archive", "talent", "Archival Memory / Архивная Память", { tests: [test("scholasticLore commonLore", 20, "архив, один раз за сессию")] });
rule("forgery", "talent", "Forgery’s Mark / Печать Подлога", { tests: [test("scrutiny logic linguistics scholasticLore", 20, "выявление подлога")] });
rule("gothic", "talent", "Voice of High Gothic / Глас Высокого Готика", { actions: {
  voice: action("Глас · +10", { tests: [test("intimidate inf", 10, "давление через Диалогус")] }, "one", "manual")
}});
rule("forbidden", "talent", "Censored Codex / Запретный Перевод", { actions: {
  text: action("Перевод · +15", { tests: [test("forbiddenLore wp", 15, "по материалам запретного перевода")] }, "allies", "manual")
}});
rule("tale", "trait", "Сказания о Святой / Tales of the Saint", { actions: {
  warrior: action("Воительница · +1 урон", { meleeDmg: 1 }, "allies"),
  holy: action("Праведница · +10", { tests: [test("wp", 10, "Мораль, Страх или Подавление")] }, "allies")
}});
rule("lash", "trait", "Ритм Вербератора / Verberator’s Cadence", { actions: {
  flame: action("Разжечь пламя · +10 WS", { chars: { ws: 10 } }, "one", "targetEnd", { fatigue: 1 }),
  pace: action("Темп · +2 SPD, +10 на Натиск", { speed: 2, hits: [hit(10, "следующий Натиск", "melee", { rof: ["charge"] })] }, "one", "targetEnd", { fatigue: 1 })
}});
rule("martyrdom", "talent", "Witness of Penance / Свидетельница Покаяния", { actions: {
  voice: action("Мученичество · +10 WS", { chars: { ws: 10 } }, "allies", "manual")
}});
rule("statute", "trait", "Устав Приората / Mandate of the Order", { actions: {
  charge: action("Устав Натиска · +1 Pen", { meleePen: 1 }, "allies", "round"),
  revenge: action("Возмездие · +10", { hits: [hit(10, "следующая атака по обидчику")] }, "one", "targetEnd")
}});
rule("anointed", "talent", "Anointed Blade / Освящённый Клинок", { tests: [test("parry", 10, "личным клинком против демона или одержимого")] });
rule("offender", "trait", "Карающая Длань / Vengeance of the Martyr", { hits: [hit(10, "клеймённый обидчик")] });
rule("redemption", "trait", "Жажда Искупления / Thirst for Absolution", { summary: "Без доспехов +1 SPD. Ниже половины Ран дополнительно +2 S.b и +1 T.b." });
rule("rev", "trait", "Разгон Эвисцератора / Momentum of the Penitent", { summary: "Эвисцератор без Imprecise при Натиске или Полной атаке." });
rule("pain", "talent", "Pain is Prayer / Боль — Молитва", { summary: "Непоглощённые попадания дают до +5 урона. Сброс после попадания в ближнем бою." });

// Инквизиция, династии, Телепатика
rule("united", "talent", "Driven Forward / Единый Натиск", { actions: {
  sector: action("Натиск · до F.b Покаянных", { hits: [hit(10, "по цели Мистрессы или в том же секторе", "melee")] }, "allies", "round", { limit: "fel" })
}});
rule("sweep", "talent", "Sweeping Penance / Размашистое Покаяние", { hits: [hit(-10, "круговой взмах, двуручное цепное, 1 Усталость", "melee", { rof: ["charge", "allout", "fullatk"] })] });
rule("question", "trait", "Полевое Дознание / Field Interrogation", {
  tests: [test("interrogate", 10, "вещественная улика или компромат")],
  actions: { shaken: action("Потеря самообладания", { tests: [test("deceive charm wp", -10, "против Дознавателя и отряда")] }, "one", "manual") }
});
rule("rosette", "trait", "Инквизиторская Розетта / The Inquisitorial Rosette", { tests: [
  test("inf", 10, "Давление на подданного с меньшим Inf при предъявлении Розетты"),
  test("inf", 20, "имперская Реквизиция при предъявлении Розетты")
]});
rule("ordo", "trait", "Призвание Ордоса / Mandate of the Ordo", { tests: [
  test("interrogate", 20, "Еретикус против еретиков или ведьм"),
  test("wp", 10, "Еретикус против ментальной психосилы, только лучший бонус"),
  test("techUse " + lore, 10, "Ксенос, опознание чужих артефактов"),
  test("wp", 20, "Маллеус, Страх от демонов"),
  test("scrutiny interrogate inf", 10, "Малый Ордос, профильная цель")
]});
rule("network", "trait", "Теневая Сеть Ордоса / Shadow Conclave", { tests: [test("inquiry stealth inf", 20, "оперативное прикрытие ячейки")] });
rule("fortress", "talent", "Fortress of the Mind / Разум-Крепость", { tests: [test("wp", 20, "контроль разума или запугивание, только лучший бонус")] });
rule("puritan", "talent", "Puritan’s Wrath / Гнев Пуританина", { tests: [test("wp", 0, "Страх профильной цели, только Пуританин", { adv: true })] });
rule("radical", "talent", "Radical’s Bargain / Сделка Радикала", { tests: [
  test("wp", 20, "дневной тест против Порчи от ношения артефакта"),
  test("wp", 10, "Демоническое Владычество")
]});
rule("vigil", "trait", "Безмолвное Бдение / Silent Vigil", { tests: [test("wp", 10, "Мораль, сопротивление обольщению, запугиванию или предательству")] });
rule("ram", "talent", "Shield Slam / Таранный Удар Щитом", { summary: "Удар щитом в свой ход получает Concussive (1) и +1 Pen. Отжим даёт +1 Pen." });
rule("warrant", "trait", "Хартия Вольной Торговли / Warrant of Trade", { tests: [test("commerce inf", 10, "Торговля или Реквизиция по Хартии, без повтора Знака Власти")] });
rule("gamble", "trait", "Ставка Первопроходца / Venture and Stakes", { tests: [test("commerce", 20, "Высокая Ставка до броска")] });
rule("account", "talent", "Merchant’s Gambit / Купеческий Расчёт", { tests: [test("commerce inf", 10, "следующая Торговля или Реквизиция в порту")] });
rule("barter", "talent", "Cold Trade Charter / Хартия Холодной Торговли", { tests: [test("commerce", 10, "бартер с независимыми ксеносами")] });
rule("chancellor", "talent", "Chancellor of the Vault / Канцлер Казны", { tests: [test("inf", 20, "Реквизиция для династии вместо сдвига количества")] });
rule("boarding", "trait", "Абордажная Дружина / Armsmen Boarding Cadre", { actions: {
  party: action("Абордажная дружина", { hits: [hit(10)], tests: [test("wp", 10, "Подавление")] }, "allies")
}});
rule("sector", "trait", "Доктрина Переборок / Bulkhead & Choke-Point Doctrine", { hits: [hit(10, "Караул, пересечение сектора", "ranged")] });
rule("signature", "talent", "Armourer’s Signature / Именная Выучка", { hits: [hit(10, "изученный подтип")], summary: "+1 урон выбранным подтипом в окне атаки." });
rule("bulkhead", "talent", "Hold the Bulkhead / Удержать Переборку", { actions: {
  hold: action("Удержание · +2 WS.b", { bonus: { ws: 2 }, tests: [test("s t ag athletics", 20, "против Сбивания или Отбрасывания")] })
}});
rule("bridge", "trait", "Сердце Корабля / Heart of the Vessel", { tests: [test("operate", 10, "Штурвал, манёвр корабля", { spec: /voidship|космич|звездол|пустот/i })] });
rule("zeroG", "trait", "Трёхмерное Мышление / Three-Dimensional Vector", {
  tests: [test("ag acrobatics athletics", 0, "манёвры в невесомости", { adv: true }), test("dodge", 10, "невесомость при дублировании преимущества")],
  hits: [hit(10, "невесомость при дублировании преимущества", "ranged")]
});
rule("orbital", "trait", "Глаза с Орбиты / Orbital Overwatch", { actions: {
  landing: action("Высадка", { tests: [test("dodge", 10, "вражеский огонь при высадке")] }, "allies", "round")
}});
rule("infantry", "trait", "Щит Пехотного Строя / Shield of the Line", { actions: {
  screen: action("Щит строя", { tests: [test("wp", 10, fear)] }, "allies")
}});
rule("watcher", "talent", "Under the Commissar’s Eye / Под Прицелом Надзирателя", { tests: [test("wp", 10, "Страх, Шок или Одержимость под надзором")] });
rule("unison", "talent", "Bound Chorus / Связанный Унисон", { actions: {
  choir: action("Связанный унисон", { tests: [test("wp", 10, "Страх, Шок, вражеские ментальные психосилы, для не-астропатов также Одержимость")] }, "allies")
}});
rule("intercept", "talent", "Astral Interception / Астральный Перехват", { tests: [test("psyniscience", 10, "перехват с хором от 5 астропатов")] });
rule("warpCourse", "trait", "Сонастройка с Навигатором / Beacon of the Void", { actions: {
  tune: action("Сонастройка", { tests: [test("navigation", 10, "", { spec: /warp|варп/i })] }, "one", "manual")
}});
rule("heading", "trait", "Пеленг Глубокой Пустоты / Void-Echo Bearing", { actions: {
  bearing: action("Пеленг", { tests: [test("navigation", 10, "по пеленгу", { spec: /surface|поверхн|звездн|stellar/i })] }, "allies", "manual")
}});
rule("synch", "trait", "Тактическая Синхронизация / Tactical Thought-Sync", { actions: {
  fire: action("Наведение огня", { hits: [hit(10, "видимая цель сети", "ranged")] }, "one", "caster"),
  mind: action("Ментальный подпор", { tests: [test("wp", 15, "следующий тест против Страха, Подавления или психосилы")] }, "one", "caster")
}});
rule("astronomican", "trait", "Отблеск Золотого Трона / Radiance of the Golden Throne", { actions: {
  light: action("Отблеск", { tests: [test("wp", 10, "Порча или Одержимость")] }, "allies")
}});
rule("thoughtmark", "trait", "Обет Безмолвия и Мыслезнак / Oath of Tranquility", { tests: [
  test("stealth", 10, "скрытные действия звена"),
  test("intimidate", 20, "псайкеры, еретики или культисты"),
  test("wp", 20, "обычное эмоциональное убеждение или лесть")
]});
rule("anathema", "trait", "Охота Анафемы / Anathema’s Hunt", { summary: "Оружие Сестёр против псайкеров, демонов и Одержимых в окне атаки." });
rule("silentTeam", "talent", "Thoughtmark Cadence / Строй Мыслезнака", { hits: [hit(10, "строй знака, не суммировать с Double Team")] });
rule("nullMaiden", "talent", "Null Maiden / Нуль-Дева", { tests: [test(evade, 20, "Избегание психосилы")] });

// Механикус и Храмы
rule("scout", "talent", "Survey Servoskull / Сервочереп Разведки", { actions: {
  map: action("Карта руин", { tests: [test("navigation", 10, "на изученном участке", { spec: surface }), test("awareness", 10, "засады на изученном участке")] }, "group", "manual")
}});
rule("stc", "talent", "STC Fragment Recovery / Священный Шаблон", { tests: [test("inf", 10, "Реквизиция на мире-кузне после находки СШК")] });
rule("noosphere", "trait", "Боевой Ноосферный Контур / Split-Mind Battle Lattice", { actions: {
  link: action("Контур Доминуса", { tests: [test("wp", 10, "Подавление")], dominus: true }, "allies"),
  focus: action("Приоритетная цель", { hits: [hit(10, "первая атака по цели контура")] }, "allies", "caster")
}});
rule("genetor", "trait", "Мастер Плоти и Стали / Architect of Flesh & Steel", { tests: [test("medicae", 10, "подходящее Запретное знание")], actions: {
  heal: action("Первая помощь · +½ I.b", {}, "one", "instant", { heal: true }),
  restore: action("3+ успеха · +½ I.b и −1 Усталость", {}, "one", "instant", { heal: true, fatigue: -1 })
}});
rule("surgery", "talent", "Augmetic Graft / Мастер Аугментации", { tests: [test("medicae", 20, "снижает штраф операции с −30 до −10")] });
rule("seed", "talent", "Preservation of the Gene-Seed / Сохранение Геносемени", { tests: [test(social + " inf", 20, "Ордену возвращено геносемя")] });
rule("cortex", "trait", "Доктринальные Пластины Кортекса / Doctrina Wafers", { actions: {
  aegis: action("Эгида", { armor: 2, noRun: true, tests: [test("wp ag s t athletics", 20, "Подавление или Сбивание с ног")] }, "allies", "manual"),
  protector: action("Протектор", { immobile: true, tests: [test("bs", 10)], hits: [hit(10, "", "ranged")] }, "allies", "manual"),
  conqueror: action("Завоеватель", {
    chars: { ws: 10 }, charge: 6, meleeDmg: 2,
    tests: [test("bs dodge", -10)], hits: [hit(-10, "", "ranged")]
  }, "allies", "manual")
}});
rule("weakpoint", "trait", "Расчёт Точки Слома / Structural Weakpoint Analysis", { actions: {
  scan: action("Уязвимость · +2 Pen", { weakpoint: 2 }, "group", "manual"),
  scan3: action("3+ успеха · +4 Pen", { weakpoint: 4 }, "group", "manual"),
  wall: action("Укрепление · +2 Pen", { weakpoint: 2, structure: true }, "group", "manual"),
  wall3: action("Укрепление · +4 Pen", { weakpoint: 4, structure: true }, "group", "manual")
}});
rule("matrix", "trait", "Абсолютный Расчёт / Absolute Audit", { tests: [test("commerce inquiry logic scholasticLore", 20, "связанный тест после расчёта")] });
rule("reserve", "trait", "Вероятностная Логистика / Supply Chain Forensics", { tests: [test("inf", 20, "Реквизиция одного предмета из резерва")] });
rule("dossier", "trait", "Баллистическое Досье / Ballistic Dossier", { summary: "Выверенный выстрел из Экзитуса даёт −20 к Избеганию цели." });
rule("ricochet", "talent", "Banked Shot / Расчётный Рикошет", { hits: [hit(-20, "рикошет вместо слепой стрельбы", "ranged")] });
rule("exitus", "talent", "Headshot Verdict / Приговор Экзитуса", { summary: "Выверенный выстрел из Экзитуса по локации снижает порог Extreme на 1." });
rule("mask", "trait", "Удар из-под Маски / Strike from Behind the Mask", { tests: [test("deceive", 10, "встречный тест перед атакой")], hits: [hit(30, "Незримое, одиночный удар C’Tan", "melee")] });
rule("confusion", "trait", "Царство Смятения / Reign of Confusion", { tests: [test("stealth", 10, "уход в толпу")] });
rule("bones", "talent", "Impossible Contortion / Вывихнутая Плоть", { tests: [
  test("acrobatics", 10, "наручники или путы"),
  test("acrobatics athletics ag s", 20, "освобождение из Борьбы или Snare")
]});
rule("neuro", "talent", "Toxin Rip / Нейро-Разрыв", { summary: "Нейроперчатка получает +2 Pen, максимум 5." });
rule("slaughter", "trait", "Шквал Резни / Lightning Slaughter", { hits: [hit(-10, "два удара в одном Натиске")] });
rule("voice", "talent", "Stolen Cadence / Украденный Голос", { tests: [test("deceive", 10, "встречный тест украденного голоса")] });
rule("sensor", "talent", "Sentinel Array / Сенсорный Массив", { actions: { indoor: action("В помещении или засаде · +2 Инициативы", { init: 2 }) } });
rule("blood", "trait", "Био-Детонация / Bio-Meltdown", { special: true, tests: [test("t", 20, "под Коктейлем против Кровотечения, яда или Оглушения")] });
rule("overdrive", "trait", "Железы Боевого Коктейля / Frenzon Gland & Combat Cocktail", { actions: {
  cocktail: action("Под Коктейлем · +2 SPD, +1 S.b", { speed: 2, bonus: { s: 1 } }),
  surge: action("Форсаж · дополнительно +10 WS/BS и реакция", { speed: 2, bonus: { s: 1 }, surge: true }),
  crash: action("Отходняк · −10 I, P, A", { tests: [test("int per ag", -10)] }, "self", "manual")
}});
rule("voidShock", "talent", "Pariah’s Backlash / Ответный Шок Бездны", { tests: [test(evade, 20, "ответный шок против психосилы")] });
rule("vox", "trait", "Перехват Узлов и Подмена ИФФ / System", { actions: {
  jam: action("Сбой сенсоров", { tests: [test("awareness bs", -10)], hits: [hit(-10, "", "ranged")] }, "allies", "caster")
}});
rule("tap", "talent", "Rapid Splice / Мгновенная Врезка", { tests: [test("techUse logic", 15, "первый Перехват Узлов или Подмена ИФФ в бою")] });
rule("trap", "talent", "Predictive Killbox / Расчётный Капкан", { actions: {
  signal: action("Капкан · +10, −15 Избегание", { hits: [hit(10, "атака по цели капкана")], trap: true }, "one", "caster")
}});
rule("poison", "talent", "Mithridatism / Привитая Кровь", { tests: [test("t", 10, "яды, токсичные газы или Toxic, сверх Resistance")] });
rule("needle", "talent", "Precise Injection / Точная Игла", { summary: "Дополнительная компенсация штрафа +10 для выверенного выстрела по сочленению или открытой зоне." });

// Арбитрес и Гвардия
rule("files", "trait", "Неопровержимое Досье / Irrefutable Dossier", { actions: {
  case: action("Досье · +10", { tests: [test("interrogate scrutiny intimidate", 10, "подозреваемый по делу")] }, "group", "manual"),
  proven: action("4+ улики · +20", { tests: [test("interrogate scrutiny intimidate", 20, "подозреваемый по делу")] }, "group", "manual"),
  order: action("Запрос ордера", { tests: [test("scholasticLore", 20, "выдача ордера", { spec: /judg|правос|закон/i })] }, "one", "manual")
}});
rule("chemistry", "talent", "Chem-Assay / Химический Анализ", { tests: [test("logic medicae techUse", 20, "состав, происхождение или антидот")] });
rule("cordon", "trait", "Стена Оцепления / Phalanx of the Lex", { tests: [test("s ag athletics", 20, "щит, против Сбивания с ног")] });
rule("arrest", "trait", "Скрутить и Оттеснить / Subdue and Cordon", { tests: [test("ws", 10, "встречный тест задержания")] });
rule("stun", "talent", "Overcharged Riot Shield / Разряд Шокового Щита", { summary: "Раз за ход добавьте Shocking к удару щитом в окне атаки." });
rule("gas", "talent", "Gas & Riot Munitions / Спецсредства Разгона", { actions: {
  screen: action("Спецсредства · +10", { hits: [hit(10, "цель под действием спецсредства Кастигатора")] }, "allies")
}});
rule("riot", "talent", "Riot Breaker / Таран Подавления", { summary: "Дополнительный S.b к урону щитом или палицей при Натиске в плотный строй." });
rule("precinct", "trait", "Власть Участка / Command of the Precinct", { tests: [test("inf", 10, "добавка к штатным +10 при запросе снаряжения Арбитрес")] });
rule("internal", "talent", "Internal Audit / Внутренняя Проверка", { tests: [test("scrutiny inquiry logic", 20, "коррупция и фальсификация отчётов")] });
rule("bastion", "talent", "Bastion of the Lex / Бастион Участка", { actions: {
  outpost: action("Опорный пункт", { tests: [test(evade, 10), test("wp", 10, fear)] }, "allies")
}});
rule("sentence", "trait", "Оглашение Приговора / Sentence of the Lex", {
  tests: [test("intimidate", 10, "оглашение приговора")],
  actions: {
    convict: action("Осуждённый · −10", { tests: [test("wp command", -10)] }, "one", "manual"),
    hunt: action("Задержать · +10", { tests: [test("intimidate command", 10, "задержание осуждённого")], hits: [hit(10, "задержание осуждённого")] }, "group")
  }
});
rule("precedent", "trait", "Вес Тысячелетнего Прецедента / Weight of Precedent", { tests: [test("scrutiny", 20, "ложь на допросе или в суде")] });
rule("execution", "talent", "Exemplary Execution / Показательная Казнь", { actions: {
  audience: action("Свидетели казни", { tests: [test("wp", 10, fear)] }, "allies", "manual")
}});
rule("judgement", "talent", "Summary Verdict / Приговор на Месте", { actions: {
  hunt: action("Боевой приговор", { hits: [hit(10, "по Обречённому Законом")], judged: true }, "group")
}});
rule("legend", "trait", "Глубокая Легенда / Deep Cover", { tests: [
  test("deceive stealth", 20, "сокрытие принадлежности к Арбитрес"),
  test("charm inquiry commerce", 10, "преступные круги и низы улья")
]});
rule("fugitive", "trait", "Охота на Беглеца / Writ of Pursuit", { tests: [
  test("awareness survival inquiry", 10, "поиск Беглеца или его окружения"),
  test("operate", 10, "погоня за Беглецом", { spec: surface })
]});
rule("interceptor", "trait", "Перехватчик Магистралей / Interceptor of the Highways", { tests: [test("operate", 10, "перехват или таран", { spec: surface })] });
rule("breach", "trait", "Штурмовой Пролом и Схватка с Главарём / Shock Breach & Duel", { actions: {
  lead: action("Пролом · +10 атака, +2 Инициатива", { hits: [hit(10)], init: 2 }, "group", "round")
}});
rule("pursuit", "talent", "Relentless Pursuit / Неотступная Погоня", { tests: [
  test("survival t", 10, "марш или преследование"),
  test("operate", 10, "преследование", { spec: surface })
]});
rule("clear", "talent", "Breach and Clear / Пролом и Зачистка", { actions: {
  shock: action("Дезориентация · −10", { tests: [test(evade, -10)] }, "allies", "round")
}});
rule("leash", "trait", "Глаза и Чутьё Гончего / Neural Leash Feed", { tests: [test("awareness dodge", -20, "на время подключения к чувствам пса")] });
rule("pin", "trait", "Перехват и Блокировка / Intercept & Pin", { hits: [hit(10, "цель блокирована мастифом")] });
rule("scent", "talent", "Bloodhound Olfactory / Кровавый След", { actions: {
  track: action("Мастиф · по следу", { tests: [test("survival awareness", 20, "след жертвы")] }, "one", "manual")
}});
rule("servos", "talent", "Servo-Tuning / Тонкая Настройка Сервоприводов", { actions: {
  tune: action("Мастиф · +1 A.b, +2 Раны", { bonus: { ag: 1 }, wounds: 2, tests: [test("athletics", 10, "Захват")] }, "allies", "manual", { limit: 2 })
}});
rule("pack", "talent", "Alpha Hound / Парная Свора", { actions: {
  pair: action("Два мастифа · +10 WS", { chars: { ws: 10 } }, "allies", "round", { limit: 2 })
}});
rule("terror", "trait", "Оплот Против Ужаса / Unbroken Line of Will", { tests: [test("wp", 20, "Риск 3+, ментальные психосилы и Одержимость")] });
rule("enemy", "trait", "Клинок и Болт / Sword and Bolt", { tests: [test("parry", 10, "Враг Трона")], hits: [hit(10, "Враг Трона")] });
rule("orders", "trait", "Гвардейские Приказы / Voice of Command", { actions: {
  aim: action("Прицелься!", { hits: [hit(5, "полуприцеливание, без удвоения", "ranged")] }, "allies", "caster"),
  accurate: action("Прицелься! · 4+ успеха", { hits: [hit(5, "полуприцеливание, без удвоения", "ranged")], aimed: true }, "allies", "caster"),
  fire: action("Огонь на поражение!", { hits: [hit(10, "по указанной крупной цели", "ranged")] }, "allies", "caster"),
  move: action("Вперёд, к победе!", { speed: 2 }, "allies", "targetEnd"),
  dig: action("Залечь и держать рубеж!", { tests: [test("wp", 20, "Подавление, без других команд")] }, "allies", "caster")
}});
rule("combined", "talent", "Combined Arms Doctrine / Доктрина Общевойскового Боя", { actions: {
  troops: action("Поддержка пехоты", { hits: [hit(10, "по поражённой цели")] }, "allies", "round"),
  crew: action("Подсветка для расчёта", { hits: [hit(10, "следующий выстрел по подсвеченной цели", "ranged")] }, "allies", "round")
}});
rule("embrasure", "trait", "Передвижная Бойница / Mobile Fortification", { actions: {
  save: action("За щитом · +20 A", { tests: [test("ag", 20, "отмена попадания из передней полусферы")] }, "allies")
}});
rule("loyalty", "trait", "Простая Верность, Крепкие Кости / Simple Faith, Iron Bones", { tests: [test("*", 10, "первый тест на выполнение приказа командира")] });
rule("slab", "talent", "Bone-Crunching Bash / Крушащий Таран Плитой", { summary: "Натиск или Полная атака плитой даёт Pen 2 и Concussive. Прижатие можно отметить в атаке." });

// Кустодии и великие обеты
rule("kata", "trait", "Школы Ка’та / Martial Ka’tah", { actions: {
  dacatari: action("Дактарай", { horde: true }),
  kaptaris: action("Каптаракс", { speed: -2, noCharge: true, tests: [test("parry", 10), test("ws", 10, "Давление, Финт или Вольт")] }),
  rendax: action("Рендакс", { giant: true, tests: [test(evade, -10, "от других противников")] })
}});
rule("arrival", "trait", "Из Золотого Света / From Golden Light", { hits: [hit(10, "первая атака после телепорта по цели охоты", "melee")], summary: "При атаке по цели охоты отметьте +2 Pen." });
rule("tyrants", "trait", "Убийцы Тиранов / Slayers of Tyrants", { summary: "Против тирана в окне атаки доступно Felling (+1)." });
rule("allarus", "talent", "Allarus Execution / Казнь Аллари", { summary: "Казнь Аллари даёт Felling (+1) и Extreme (9). Можно снизить рейтинг поля на 15." });
rule("oath", "trait", "Пылающий Обет / Burden of the Oath", { tests: [test("t", 10, "лишения, истощение или принуждение к отречению")] });
rule("hatred", "talent", "Vow Stage 1 / Ступень Обета 1 — Первая Кровь", { tests: [test("wp", 20, "Высший Демон или Страх 4 от Цели Обета")], summary: "Повторная Ненависть даёт +1 к рукопашному урону по цели или слугам." });
rule("stronghold", "talent", "Vow Stage 2 / Ступень Обета 2 — Сокрушение Оплота", { summary: "По цели или слугам Обета +2 урона." });
rule("price", "talent", "Vow Stage 3 / Ступень Обета 3 — Цена Жертвы", { summary: "По цели или прямым слугам +1 успех успешной атаки." });
rule("champion", "talent", "Vow Stage 4 / Ступень Обета 4 — Кровь Чемпиона", { actions: {
  squad: action("Клич · до W.b союзников", { oathAlly: true, tests: [test("wp", 20, "Высший Демон или Страх 4 от Цели Обета")] }, "allies", "combat", { limit: "wp" })
}});
rule("verdict", "talent", "Vow Stage 5 / Ступень Обета 5 — Исполненный Приговор", { summary: "По самой Цели Обета +2 Pen и Sanctified." });

// Жабья книга, загонщик и Культ Смерти
rule("ritual", "trait", "Ritual Bloodletting / Ритуал Кровопускания", { actions: {
  blood: action("Кровопускание · +5", { all: 5 }, "group", "caster"),
  chief: action("Важная жертва · +10", { all: 10 }, "group", "caster")
}});
rule("howl", "talent", "Primal Howl / Первобытный Вой", { actions: {
  herd: action("Вой стада · +10 S, T", { chars: { s: 10, t: 10 } }, "allies", "caster"),
  khorne: action("Кхорн · +10 S, WS, +4 урон", { chars: { s: 10, ws: 10 }, meleeDmg: 4 }, "allies", "caster"),
  nurgle: action("Нургл · +10 T и 1d10 аблативных Ран", { chars: { t: 10 } }, "allies", "caster"),
  slaanesh: action("Слаанеш · +10 A, −1 Усталость", { chars: { ag: 10 } }, "allies", "targetEnd", { fatigue: -1 }),
  tzeentch: action("Тзинч · +10 P", { chars: { per: 10 } }, "allies", "caster")
}});
rule("aura", "talent", "Warp-Tainted Aura / Аура Скверны", { actions: {
  corruption: action("Аура · +20", { tests: [test("*", 20, "Сопротивление внутри ауры")] }, "allies", "caster")
}});
rule("mark", "talent", "Hex-Marked Prey / Проклятая Метка", { actions: {
  curse: action("Метка · +15", { hits: [hit(15, "по Проклятому")] }, "allies"),
  khorne: action("Кхорн · +15 и Proven (3)", { hits: [hit(15, "по Проклятому")], curse: "proven" }, "allies"),
  nurgle: action("Нургл · +15 и Toxic (1)", { hits: [hit(15, "по Проклятому")], curse: "toxic" }, "allies"),
  slaanesh: action("Слаанеш · −10 Избегание", { tests: [test(evade, -10, "против атак Шамана")] }, "one"),
  ...Object.fromEntries(["s","t","ag","int","wp"].map((key,i) => [key, action("Тзинч · −10 " + ["S","T","A","I","W"][i], { chars: { [key]: -10 } }, "one")]))
}});
rule("aquila", "trait", "Broken Aquila / Спиленная Аквила", { tests: [
  test("command", 10, "Короткая команда"), test("ws athletics", 10, "приём задержания"),
  test("intimidate", 10, "арбитры, гвардейцы, силовики или банды")
]});
rule("triangulation", "trait", "Triangulation / Триангуляция Загона", { tests: [test("ws athletics", 10, "манёвр против цели загона")] });
rule("hound", "talent", "Cortical Override / Перегрузка Моста", { actions: {
  overload: action("Синхронный срыв · +1 Реакция", { reactions: 1 }, "one", "intRounds")
}});
rule("velvet", "talent", "Velvet Dagger / Бархатный Кинжал", { summary: "Первый удар скрытым оружием даёт +1 Pen либо +2 урона по открытой зоне." });
rule("elixir", "talent", "Forbidden Rejuvenat / Эликсир Сомнительной Юности", { actions: {
  fel: action("Эликсир · +10 F", { chars: { fel: 10 } }, "one", "manual"),
  ag: action("Эликсир · +10 A", { chars: { ag: 10 } }, "one", "manual"),
  per: action("Эликсир · +10 P", { chars: { per: 10 } }, "one", "manual")
}});
rule("maim", "talent", "Severing Strike / Рассекающий Удар", { actions: {
  leg: action("Нога · ½ SPD", { halfSpeed: true, noCharge: true }, "one", "targetEnd"),
  arm: action("Рука · −20", { hits: [hit(-20, "поражённой рукой")], tests: [test("*", -20, "действие поражённой рукой")] }, "one", "targetEnd"),
  eye: action("Глаз · −20", { hits: [hit(-20, "зависит от зрения")], tests: [test("*", -20, "зависит от зрения")] }, "one", "targetEnd"),
  torso: action("Торс · −1 Реакция", { reactions: -1 }, "one", "targetEnd")
}});

// Целевые счётчики являются частью того же боевого состояния, что и приказы.
rule("seals", "trait", "Оттиски Серебряной Печати / Seals of the Silver Ward", { special: true });
rule("names", "trait", "Книга Истинных Имён / Litany of the True Name", { special: true });
rule("purifier", "talent", "Purifier’s Pyre / Пламя Очистителя", { special: true });
rule("library", "talent", "Inscribe the Grimoire / Запись в Либрариум", { special:true, tests: [test("wp forbiddenLore", 10, "Книга Истинных Имён против записанного демона")] });
rule("seam", "talent", "Silver Stitch / Серебряный Шов", { special: true });
rule("watch", "trait", "Протоколы Вахты / Protocols of the Watch", { actions: {
  one: action("Маллеус · одна пробоина", { holes: 1 }, "group"),
  two: action("Маллеус · две пробоины", { holes: 2 }, "group")
}});
rule("vision", "trait", "Видение Золотого Трона / Vision of the Golden Throne", { special: true, actions: {
  wall: action("Стена перед Бурей", { hits: [hit(-20, "На виду у Чемпиона, атака по его союзнику")] }, "allies", "willRounds")
}});
rule("circle", "trait", "Круг Суда / Circle of Judgement", { special: true });
rule("pendulum", "trait", "Маятник Доспеха Веры / Pendulum of Faith", { special: true });
rule("deflect", "talent", "Suffer Not the Unclean / Не Терпи Нечистого", { special: true });
rule("walk", "talent", "Walk Through the Fire / Сквозь Пламя", { special: true });
rule("detonation", "talent", "Volatile Payload / Катализатор Смерти", { special: true });
rule("kiss", "talent", "Kiss of the Venenum / Поцелуй Вененума", { tests: [test("sleightOfHand", 10, "передача яда при толчке в толпе")] });
rule("horns", "trait", "Symbol of Power / Символ Власти", { actions: {
  invoke: action("1d5+2 урона себе · +2 эPR", { pr: 2, phen: 10 }, "self", "manual", { wound: "1d5+2" })
}});
rule("sacrifice", "talent", "Rite of Self-Sacrifice / Ритуал Самопожертвования", { actions: {
  rite: action("1d5+1 урона себе · +2 эPR", { pr: 2, tainted: true }, "self", "targetEnd", { wound: "1d5+1" }),
  khorne: action("Кхорн · 1d5+1 урона себе", { bloodDmg: true, tainted: true }, "self", "targetEnd", { wound: "1d5+1" }),
  maximum: action("Кхорн · 6 урона себе", { bloodDmg: true, tainted: true }, "self", "targetEnd", { wound: "6" }),
  nurgle: action("Нургл · 1d5+1 урона себе", { pr: 1, tainted: true }, "self", "targetEnd", { wound: "1d5+1" }),
  slaanesh: action("Слаанеш · 1d5+1 урона себе", {
    pr: 1, tainted: true, chars: { ag: 10 }, reactions: 2, hits: [hit(-15, "атака за Реакцию изящным оружием")]
  }, "self", "targetEnd", { wound: "1d5+1" }),
  tzeentch: action("Тзинч · 1d5+1 урона себе", { pr: 2, tainted: true, psyNext: 20 }, "self", "targetEnd", { wound: "1d5+1" })
}});
rule("dual", "trait", "Dual-Cortex Link / Двойной Контур", { actions: {
  beast: action("Зверь · +2 SPD, +2 P.b", { beast: true }, "allies", "manual"),
  machine: action("Машина · −1 SPD", { machine: true }, "allies", "manual"),
  repair: action("После ремонта · Tech-Use −10", null, "one", "instant")
}});
rule("relay", "talent", "Split-Second Relay / Ретранслятор Рефлексов", { actions: {
  sync: action("Свора · лучшая инициатива", { sharedInit: true }, "group")
}});
rule("chrome", "talent", "Cannibalize Chassis / Потрошение Хрома", { actions: {
  turret: action("Мастиф · спинная турель", { turret: true }, "one", "manual")
}});
rule("stray", "talent", "Law of the Stray / Закон Бродячей Стаи", { special: true });

// Отдельные расчёты и эффекты для выданных черт и талантов. Цели выбирает
// игрок, в том числе если основание эффекта определяется ходом сюжета.
const direct = (buttons,extra={}) => ({buttons,...extra});
const modes = (actions,extra={}) => ({actions,...extra});
const shift = (label,effect,scope="allies",duration="caster",extra={}) => action(label,effect,scope,duration,extra);
const levels = (key,n,make) => Object.fromEntries(Array.from({length:n},(_,i)=>[key+(i+1),make(i+1)]));
rule("secrecy","trait","Обет Абсолютной Тайны / Oath of Absolute Secrecy", direct({ break:"Нарушить · погасить Оттиски и Слоги", restore:"Принести покаяние" }));
rule("echo","talent","Echo of the Vision / Эхо Видения", direct({inherit:"Передать Круг и Знаки союзнику"}));
rule("hulk","talent","Hulk-Clearer Cadence / Шаг Зачистки Скитальца", modes({sector:shift("Караул · Подавление +0",{tests:[test("wp",-20,"в коридоре вместо штатных +20")]}, "allies","round")}));
rule("cyclone","talent","Cyclone Overload / Перегрузка Боезапаса", modes({feed:shift("Перегрузить подачу",{overfeed:true},"self","manual"), pin:shift("Задетым · Подавление −10",{tests:[test("wp",-10,"Подавление от перегрузки")]},"allies","round")}));
rule("relic","talent","Relic of the First Company / Реликвия Первой Роты", modes({wake:shift("Пробудить реликвию · 1 ОС",{superAP:2},"self","targetEnd",{once:"combat",fate:1})}));
rule("rites","trait","Обряды Битвы / Rites of Battle", direct({halo:"Переброс Железного Нимба · 1d100",lend:"Потратить 1 ОС за подчинённого"}));
rule("retreat","talent","Feigned Retreat / Ложное Отступление", modes({out:shift("После Выхода · −10",{hits:[hit(-10,"одиночный из пистолета или винтовки","ranged",{rof:["single"]})]},"group","round")}));
rule("shepherd","trait","Пастырское Богослужение / Voice of the Shepherd", modes({will:shift("Передать W Исповедника",{borrowWill:true},"allies","manual"),...levels("morale",4,n=>shift("Мораль +"+n*5+" · 1 ОС",{tests:[test("wp",n*5,"Мораль при Молитве")]},"allies","manual",{fate:1}))}));
rule("refutation","talent","Rhetorical Counter / Опровержение Ереси", modes({silence:shift("Оратор · −20",{tests:[test(social,-20,"перед той же аудиторией")]},"one","manual")}));
rule("rally","talent","Rally to the Standard / Сбор у Святыни", modes({rally:shift("Подавление или паника · +10",{tests:[test("wp",10,"дополнительная попытка сбросить Подавление или Панику")]},"allies","manual")}));
rule("lament","trait","Искупление Долгом / Lament of Duty", modes({fallen:shift("Первое падение · +1 S.b",{bonus:{s:1}},"group","nextRound",{once:"combat"})}));
rule("formation","talent","Formation of the Sororitas / Строй Сороритас", modes({rank:shift("Строй · Мораль +5",{tests:[test("wp",5,"Мораль в строю")]},"group","manual"), explosive:shift("Взрыв · +1 AP и Мораль +5",{armor:1,tests:[test("wp",5,"Мораль в строю")]},"group","manual")}));
rule("sacresant","talent","Sacresant Aegis / Эгида Сакресанты", {summary:"Штормовой или абордажный щит получает Sanctified при атаке."});
rule("redeemed","trait","Смертью Искуплённая / Redeemed in Death", direct({battle:"Выжить в тяжёлом бою",mercy:"Прощение · 3 боя",supervised:"Прощение под надзором · 2 боя"}));
rule("cleanse","talent","Sanguine Penance / Кровавое Искупление", direct({kill:"Обычная Порча · убийство",failure:"Порча от Провала · убийство",reset:"Начать новую сессию"}));
rule("purity","talent","Aura of Purity / Аура Чистоты", direct(levels("cor",10,n=>"Порча "+n+" → "+Math.max(1,Math.floor(n/2)))));
rule("master","trait","Голос Мастера / Voice of the Master", direct({mandate:"Предел Inf по отмеченному Наставнику",archive:"Закрытое досье · тест 60"}));
rule("caseFile","talent","Case File / Досье Ордоса", {tests:[test("inquiry forbiddenLore logic",0,"расследование без набора",{deg:1}),test("inquiry forbiddenLore logic",0,"с набором или архивом",{deg:2})]});
rule("fleet","talent","Fleet of the Dynasty / Армада Династии", {tests:[test("command",10,"при Peer флота или торговцев без дублирования"),test("command",20,"при Good Reputation вместо Peer")]});
rule("debts","talent","Broker of Debts / Вексельный Нажим", direct({limit:"Давление · предел по Inf Торговца"}));
rule("gunnery","talent","Long-Range Gunnery / Дальний Расчёт Батарей", {hits:[hit(10,"снять штраф −10 за Дальнюю дистанцию бортового орудия","ranged")]});
rule("evasive","talent","Evasive Vector / Противоракетный Вектор", modes({dodge:shift("Сорвать прицел · −20",{hits:[hit(-20,"один выстрел по машине","ranged")]},"one","round",{once:"combat"})}));
rule("rota","talent","Choir Rota / Посменный Хор", modes({rest:shift("Медитация 30 минут · −1 Усталость",null,"self","instant",{fatigue:-1})}));
rule("tether","talent","Astral Tether / Астральный Трос", modes({warp:shift("Сообщение в Варпе · −20",{psyMod:-20},"self","manual")}));
rule("storm","talent","Voice in the Storm / Голос в Шторме", {tests:[test("psyniscience",-20,"вместо Navigation (Warp) до ближайшего хора")]});
rule("quest","trait","Охотник за СШК / Quest for Knowledge", {tests:[test("techUse logic forbiddenLore scholasticLore trade",0,"исследование или обратная разработка археотеха, СШК или ксенотеха",{twice:true})]});
rule("explorer","talent","Explorator Charter / Флот Эксплораторов", {tests:[test("inf",10,"капсула снаряжения Механикус до R 3")]});
rule("crossfire","talent","Noospheric Crossfire / Перекрёстный Ноосферный Огонь", modes({aim:shift("Перекрёстный огонь",{crossfire:true},"group","round")}));
rule("maniple","talent","Lord of the Maniple / Владыка Манипулы", modes({order:shift("Короткая команда · −2 Когниции",null,"self","instant",{cognition:2,once:"round"})}));
rule("sanctum","talent","Sanctified Cortex / Освящённый Кортекс", modes({seal:shift("Экранировать кортекс",{tests:[test("*",20,"скрапкод, вселение или ноосферный перехват")]},"allies","manual"),stasis:shift("Отключение · 1 Когниция",{immobile:true,stasis:true},"one","manual",{cognition:1})}));
rule("telemetry","trait","Распределённая Логис-Матрица / Shared Logis Telemetry", modes(levels("data",3,n=>shift(n+" ЛД · +"+n*5+" за 1 Когницию",{hits:[hit(n*5,"одна атака по цели расчёта")],tests:[test("*",n*5,"одно Избегание или встречная проверка против цели расчёта")]},"one","targetEnd",{once:"round",cognition:1}))));
rule("statistics","talent","Statistical Anomaly / Статистическая Аномалия", direct({logic:"Logic вместо Scrutiny"}));
rule("momentum","talent","Killing Momentum / Вихрь Бойни", direct({next:"Новая атака · Реакция или Усталость"}));
rule("etherium","trait","Эфириум / Etherium", modes({tight:shift("Сверхсжатие · −20",{hits:[hit(-20,"по Кулексусу, при наличии души")]},"allies","manual"),half:shift("Полусжатие · −20",{hits:[hit(-20,"по Кулексусу свыше 10 м","ranged")],tests:[test("awareness inquiry",-30,"опознание при W ≤45")]},"allies","manual")}));
rule("hollow","talent","Hollow Veil / Полая Пелена", modes({veil:shift("Попытки засечь · −30",{tests:[test("psyniscience",-30,"обнаружение ауры Кулексуса")]},"allies","manual")}));
rule("horror","talent","Soul-Horror / Ужас Бездушного", modes({psyker:shift("Псайкер · −10",{all:-10},"allies","targetEnd"),daemon:shift("Демон · −10, ещё −10 по Кулексусу",{all:-10,hits:[hit(-10,"по Кулексусу")]},"allies","targetEnd")}));
rule("accident","talent","The Perfect Accident / Идеальный Несчастный Случай", {tests:[test("logic scholasticLore",-10,"после суток разведки · Логика или Криптология")]});
rule("synthesis","trait","Полевой Синтез Вененума / Venenum Synthesis", modes({toxic:shift("Усиленная порция · Toxic +1",{toxicBoost:true},"self","manual"),save:shift("Формула · T−10",{tests:[test("t",-10,"усиленная формула, предел суммарно −30")]},"one","manual"),mask:shift("Маскировка · −20",{tests:[test("medicae awareness",-20,"анализ замаскированной порции")]},"allies","manual")}));
rule("binary","trait","Бинарные и Отложенные Токсины / Binary & Delayed Agents", modes({component:shift("Компонент А · 48 часов",{binary:true},"one","manual"),trigger:shift("Компонент Б · T−10",{tests:[test("t",-10,"первый тест, предел суммарно −30")]},"one","manual")}));
rule("compound","talent","Co-Synergistic Compound / Двойная Смесь", {tests:[test("trade",-10,"лабораторная работа над двойной смесью",{spec:/химик|chymist|chemist/i})]});
rule("forensics","talent","Warp Forensics / Криминалистика Варпа", {tests:[test("logic",-10,"физические следы Варпа"),test("logic forbiddenLore",10,"добавка за Auspex при осмотре следов Варпа")]});
rule("chain","talent","Prosecutorial Chain / Обвинительная Цепь", modes({trial:shift("Подсудимый · Inf−20",{tests:[test("inf",-20,"оспаривание при 3+ подтверждённых уликах")]},"one","manual")}));
rule("suppress","trait","Гашение Бунта / Riot Suppression", modes({stun:shift("Сопротивление · −10",{tests:[test("t per",-10,"Shocking, Stun или Photon, без Shock Expert")]},"allies","round")},{summary:"Удары щитом или Shocking по Орде добавляют Магнитуду в профиле атаки."}));
rule("tribunal","trait","Ходячий Трибунал / Walking Tribunal", direct({rank:"Сопоставить Inf Судьи и подданного"}));
rule("glory","talent","Blaze of Glory / Слава в Огне", modes({last:shift("Смерть Комиссара · Fearless и Hatred",{immuneFear:true,hits:[hit(10,"Ненависть к виновнику, без повтора Hatred","melee")]},"allies","combat")}));
rule("voxNet","talent","Vox Network / Штабная Вокс-Сеть", direct({link:"Проверить сеть Вокс при Haywire"}));
rule("cadence","talent","Senior Officer’s Cadence / Сдвоенный Приказ", modes(Object.fromEntries(Object.entries(loyalRules.get("orders").actions).map(([k,a])=>[k,{...a,duration:"caster",once:"round"}]))));
rule("anchor","talent","Anchor the Line / Вкопаться в Грунт", {tests:[test("athletics s",30,"Sturdy при попытке сдвинуть, без дублирования"),test("acrobatics",10,"возместить штраф Башенного щита к равновесию")]});
rule("mastery","talent","Stance Mastery / Непрерывность Ка’та", modes({hide:shift("Скрыть стойку · −20",{tests:[test("awareness",-20,"распознать стойку Ка’та")]},"allies","manual")}));
rule("example","talent","Peerless Exemplar / Избранник Десяти Тысяч", modes({full:shift("Кустодию · вся стойка",{shareKata:true},"one","caster",{once:"combat"}),part:shift("Союзнику · штрих стойки",{shareKata:true},"one","caster",{once:"combat"})}));
rule("stride","talent","Unstoppable Stride / Неудержимый Шаг", {summary:"К Натиску +2 м. Штраф A доспеха Аллари исключается из базовой скорости."});
rule("quarry","trait","Клятва Преследования / The Sworn Quarry", direct({sleep:"Цель устранена · усыпить Ступени",renew:"Принести новый Обет"},{hits:[hit(5,"Цель Обета и её слуги")],tests:[test("awareness inquiry scrutiny survival commonLore forbiddenLore",10,"поиск Цели Обета или её слуг"),test("wp",10,"против обмана, соблазна, Страха или ментальной атаки Цели Обета")]}));
rule("litany","trait","Ступени Подвига / Living Litany of the Crusade", direct({feat:"Подтверждённый Подвиг · +1 Inf и ОС",cap:"Подвиг при пределе Inf · +1 ОС"}));

rule("coverUp","talent","Cover Up / Работа под Прикрытием",direct(levels("cell",4,n=>"Ячейка · потратить "+n+" Inf")));
rule("iconSaint","talent","Icon of the Saint / Образ Святой",direct({prayer:"Продлить активную молитву · +1 раунд, +2 цели",range:"Рассчитать молитву и радиус"}));
rule("unfallen","talent","Unfallen Banner / Несокрушимая Святыня",direct({hold:"Удерживать знамя · 1 ОС"}));
rule("splitFocus","talent","Split Focus / Разделённый Взор",{hits:[hit(10,"Полуприцеливание по второй цели парной стрельбы","ranged")]});
rule("duty","talent","Unquestioning Duty / Беспрекословный Долг",modes({near:shift("В 5 м от Подопечного · без Подавления",{freePin:true},"self","manual")}));
rule("pilgrims","talent","Pilgrim Host / Пилигримы",direct({summon:"Призвать Орду · Магнитуда 15"}));
rule("lastDuty","talent","Duty Before Death / Долг Прежде Смерти",modes({stand:shift("Удержать в сознании · Реакция и 1 ОС",{awake:true},"one","targetEnd",{once:"combat",fate:1})}));
rule("anathemaPrayer","talent","Solemn Anathema / Торжественная Анафема",direct({
  ...levels("focus",4,n=>"Фокус +"+n*5),"focus0":"Убрать фокус"
}));

export function anathemaPrayer(actor,item,missionary=false){
  if(!/катехизис изгнания|catechism of (?:banishment|exorcism)/i.test(item?.name)
    || !ownedLoyalRules(actor).has("anathemaPrayer")) return null;
  const raw=Number(actor.flags?.["warhammer-dbc"]?.loyalLedger?.prayerFocus)||0;
  return {focus:missionary?0:Math.min(20,Math.max(0,raw))};
}
