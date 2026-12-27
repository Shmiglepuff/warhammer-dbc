// module/constants/races.mjs
//
// Данные рас для Мастера создания. chars — базовые характеристики; bonusRolls/
// bonusPoints/charShift — для распределения при создании (справочно). traits —
// расовые Черты (создаются как предметы с авто-эффектами). talents/skills/gear —
// пока строки/имена (заглушки; таланты и снаряжение прописываем позже).

import { NECRON_RACE_DEF } from "./necrons/chargen.mjs";

export const RACES = {
  human: {
    label: "Человек",
    subraces: ["mutant","stunted","afriel","inheritor","saintBlood","pariah","discordant","navigator"],
    chars: { ws:25, bs:25, s:25, t:25, ag:25, int:25, per:25, wp:25, fel:25, inf:19 },
    bonusRolls: 3, bonusPoints: 11, charShift: 2,
    size: 0,
    skills:  "Common Lore (любые 4), Linguistics (Low Gothic), Trade (любое 1)",
    gear:    "5 элементов Снаряжения/Инструментов до R1 (2 Good.Q, 1 Best.Q), Vox-Bead",
    talents: [],
    traits: [
      { name: "The Quick and The Dead / Быстрые и Мёртвые", benefit: "+2 к Инициативе (авто); Избегает атак Орды и «Троек» под 2-м эффектом Командного Присутствия как атак одиночных целей, их попадания не дают бонусных кубиков урона. При Размере 2+ остаётся только +2 к Инициативе.", effects: { initMod: 2 } },
      { name: "Fast Learner (25) / Ловит на Лету (25)", benefit: "+25% к стартовому опыту и опыту за сессию (ГМ округляет как хочет, вплоть до десятков).", rating: 25, hasRating: true },
    ],
    archetypes: ["Все Архетипы Людей"],
    desc: "Один из несчётных квадриллионов Человечества, способный сражаться наравне с чемпионами Губительных Сил."
  },

  astartes: {
    label: "Астартес",
    subraces: ["primaris", "pureSeeded"],
    chars: { ws:30, bs:30, s:30, t:30, ag:30, int:30, per:30, wp:30, fel:30, inf:19 },
    bonusRolls: 2, bonusPoints: 7, charShift: 0,
    size: 1,
    hasGeneSeed: true,
    skills:  "Athletics, Awareness, Common Lore (War, любое 1), Dodge, Forbidden Lore (Astartes, Horus Heresy and Long War), Linguistics (Low Gothic), Linguistics (Battle Cant или High Gothic), Navigate (Surface), Operate (Surface), Parry",
    gear:    "Power Armour Mk III-VII, Light Bolter или Bolt Pistol, Astartes Combat Knife",
    talents: [
      "Ambidextrous", "Bulging Biceps", "Legion Weapon Training",
      "Heightened Senses (Hearing, Sight)", "Jaded", "Nerves of Steel",
      "Quick Draw", "Resistance (Cold, Heat, Poisons)", "Unarmed Warrior"
    ],
    // Расовые Черты с авто-эффектами (создаются на акторе при применении расы)
    traits: [
      { name: "Amphibious / Амфибия", benefit: "Дышит под водой; перебрасывает Плавание.", effects: {} },
      { name: "Nimble / Проворный", benefit: "Атакующим по нему −10 к попаданию (корбук, стр. 109; сохраняется в силовой броне благодаря Чёрному Панцирю).", rating: 10, hasRating: true, effects: {} },
      { name: "Size (1) / Размер (1)", benefit: "Размер +1 к SPD.", rating: 1, hasRating: true, effects: { sizeMod: 1 } },
      { name: "Unnatural Strength (4) / Сверхъестественная Сила (4)", benefit: "+4 к Бонусу Силы.", rating: 4, hasRating: true, effects: { charBonusStat: "s", charBonusValue: 4 } },
      { name: "Unnatural Toughness (4) / Сверхъестественная Стойкость (4)", benefit: "+4 к Бонусу Стойкости.", rating: 4, hasRating: true, effects: { charBonusStat: "t", charBonusValue: 4 } },
      { name: "Gene-Seed / Геносемя", benefit: "Открывает все преимущества имплантов Геносемени (см. гайд на вкладке СПОСОБНОСТИ).", effects: {} }
    ],
    archetypes: ["Все Архетипы Космодесантников"],
    desc: "Космодесантник Хаоса — генетически улучшенный воин, намного превосходящий смертных."
  },

  custodes: {
    label: "Кустодий", cost: 3000, minStartXp: 9000, subraces: [], archOnly: ["loyal01"],
    chars: { ws:40, bs:35, s:35, t:35, ag:35, int:30, per:35, wp:35, fel:25, inf:25 },
    bonusRolls: 2, bonusPoints: 7, charShift: 0, size: 1,
    skills: "Athletics+10, Awareness+10, Common Lore (Imperium, War), Dodge+10, Forbidden Lore (Heresy, Daemons), Linguistics (High Gothic, Low Gothic, Battle Cant), Parry+20, Scrutiny, Scholastic Lore (любые 2)",
    talents: ["Ambidextrous", "Bulging Biceps", "Heightened Senses (All)", "Jaded", "Nerves of Steel", "Quick Draw", "Resistance (Cold, Heat, Poisons, Psychic Powers)", "Unarmed Warrior", "Legion Weapon Training", "Exotic Weapon Training (Оружие Кустодиев)"],
    traits: [
      { name: "Nimble / Проворный", benefit: "Атакующим по нему −10 к попаданию (корбук, стр. 109).", rating: 10, hasRating: true, effects: {} },
      { name: "Size (1) / Размер (1)", benefit: "Размер +1 к SPD.", rating: 1, hasRating: true, effects: { sizeMod: 1 } },
      { name: "Unnatural Strength (5) / Сверхъестественная Сила (5)", benefit: "+5 к Бонусу Силы.", rating: 5, hasRating: true, effects: { charBonusStat: "s", charBonusValue: 5 } },
      { name: "Unnatural Toughness (5) / Сверхъестественная Стойкость (5)", benefit: "+5 к Бонусу Стойкости.", rating: 5, hasRating: true, effects: { charBonusStat: "t", charBonusValue: 5 } },
      { name: "Unnatural WS (2) / Сверхъестественное Оружейное Мастерство (2)", benefit: "+2 к Бонусу WS.", rating: 2, hasRating: true, effects: { charBonusStat: "ws", charBonusValue: 2 } },
      { name: "Golden Blood / Золотая Кровь", benefit: "Иммунитет к обычным ядам и болезням; удвоенное пассивное восстановление; +1 к максимуму Судьбы (в пределах капа +2); нет мутаций при Cor ниже 80.", effects: {} },
      { name: "Guardians of the Throne / Стражи Трона", benefit: "Inf не ниже 25; Давление на любого имперца ниже Инквизитора. Шедевр Императора: не выбирает Происхождение и Стремления; Элитные Архетипы покупаются за полную цену XP.", effects: {} }
    ],
    gear: "Броня Аурамита и вооружение по архетипу Страж",
    desc: "Индивидуально созданный биоалхимический страж Императора (старт от 9 000+ xp, цена расы 3 000 xp). Не выбирает Происхождение и Стремления."
  },

  azuriane: {
    label: "Азуриане",
    subraces: ["eldanar"],
    chars: { ws:30, bs:30, s:25, t:25, ag:30, int:35, per:30, wp:30, fel:30 },
    bonusRolls: 2, bonusPoints: 7, charShift: 1,
    traits: [
      { name: "Nimble / Проворный", benefit: "Атакующим по нему −10 к попаданию (корбук, стр. 109).", rating: 10, hasRating: true, effects: {} },
      { name: "Psyker / Псайкер", benefit: "PR 0. Древнее Мастерство (см. вкладку ПСИ). Отметьте «Пси-Пробуждение».", rating: 0, hasRating: true, effects: {} },
      { name: "Unnatural Agility (4) / Сверхъест. Ловкость (4)", benefit: "+4 к Бонусу Ловкости.", rating: 4, hasRating: true, effects: { charBonusStat: "ag", charBonusValue: 4 } },
      { name: "Unnatural Perception (4) / Сверхъест. Восприятие (4)", benefit: "+4 к Бонусу Восприятия.", rating: 4, hasRating: true, effects: { charBonusStat: "per", charBonusValue: 4 } },
      { name: "Craftworld Citizen / Житель Мира-Корабля",
        benefit: "Персонаж начинает с 4 Шагами в Путях (Новичок = 1, Следующий = 2, Мастер = 3, Заблудившийся = 4).", effects: {} },
      { name: "Crystal Mind / Кристальный Разум",
        benefit: "Все стартовое Безумие аэльдари снижается вдвое (окр.▼). Получает 1/2/3/4/5 неснижаемого Безумия при покупке враждебных продвижений (навык +0…Mastery = 1…5; талант ур.1/2/3 = 1/3/5; хар-ка +5…+25 = 1…5). Получает Slow Learner (10) за каждую неизлеченную Ментальную травму.", effects: {} },
      { name: "Eldarten / Эльдарское Тело",
        benefit: "Доп. Реакция; инициатива — 3 броска, лучший (с Lightning Reflexes — 4 броска), +4 к Инициативе. Телепатия на 28 м (до 100 слов, −20 на подслушивание/распознание эмоций; Linguistics (Battle Cant) −20 без навыка); эльдарские близнецы — Mind Link на W.b км. Psyniscience с ½ штрафов (Mastery → трейт Warp Sight). При Шоке +100 центрируется варп-феномен без варп-прорыва. Избегает атак Орды/«Троек» как одиночные, без бонус-кубов урона (теряется при Размере 2+). Чист в расчёте Порчи; при 20-кратной Порче — тест по 2 хар-кам (иначе Ментальное Расстройство); на 50 Cor начинается моральное гниение и обращение в Комморита (теряет Illiengau, получает Dorchacarrec и Through the Pain; >100 наркотиков/грехов/пыток → Druchiiten; >10 лет в Коммораге → Dark Sight и −1 PR за каждые 10 лет). Пси-Пробуждение M41–M42: +2 бPR сверх лимита и +550 XP на психосилы. Иммунитет к людским болезням; долгожитель; авто-обнаружение ядов по запаху. Людские стимуляторы = Poor.Q Смертельная Отрава; лечение не-эльдарами требует Forbidden Lore (Xenobiology)+0 и Medicae+10. Слаанешитские «Скорость/Внимательность/Избегание» +1 дружественнее; Кхорнитские «Берсерк/Пугилист» +1 враждебнее.", effects: { initMod: 4 } },
      { name: "Illiengau / Древний Рок",
        benefit: "Порог критического успеха на атаки и не-психические тесты W против последователей и демонов Слаанеш увеличен до 1–10. Свойство Daemonic Presence демонов Слаанеш действует на аэльдари на неограниченной дистанции, а их тесты на поиск аэльдари получают +30. Ветка «Смелость» считается дружественной, но её таланты (кроме Jaded) не работают в присутствии демонов Слаанеш. Если аэльдари не провалил тест Страха в начале боя против них, он получает Hatred (Демоны Той-Что-Жаждет).", effects: {} },
      { name: "Stranger Among Human / Чужак Среди Людей",
        benefit: "Все социальные тесты с людьми (взаимно) получают штраф −20 (−40, если человек знает, что перед ним ксенос). Может маскироваться под мутанта, имея Deceive или Trade (Stylist) на 1 ступень выше Awareness/Scrutiny/Forbidden Lore (Mutants) человека (или на 2 ступени выше против Forbidden Lore (Xenos: Aeldari)).", effects: {} }
    ],
    skills: "Acrobatics+10, Awareness, Common Lore (любые 4), Dodge, Forbidden Lore (любые 2), Scholastic Lore (любые 2), Linguistics (LamEldannar)+10, Linguistics (Low Gothic), Scrutiny, Stealth, Trade (любые 2)",
    skillsNote: "Ещё 2 Навыка на выбор (помимо имеющихся). Из двух Forbidden Lore и из двух Scholastic Lore — по одному на +10. Linguistics: LamEldannar (Aeldari)+10 или (Aeldari, Corsair)+0.",
    talents: ["Aim Focus, Catfall, Heightened Senses (любые 3), Jaded"],
    // «Книга Аэльдари» стр. 6.
    gear: "3 элемента Снаряжения и Инструментов до R1 (2 Good.Q и 1 Best.Q или 2 Best.Q), Spirit Stone или +1 элемент арсенала Аэльдари или Друкхари до R2 (Best.Q)",
    desc: "Аэльдари миров-кораблей (Асурьяни), идущие Путями (Ай'элетхра). Вместо Мировоззрения — Пути." },
  drukhari:  { label: "Друкхари", subraces: ["truebornDrukhari","mandrake","wrack"],
    chars: { ws:30, bs:30, s:25, t:25, ag:30, int:35, per:30, wp:20, fel:30 },
    bonusRolls: 2, bonusPoints: 7, charShift: 1,
    traits: [
      { name: "Dark Sight / Тёмное Зрение", benefit: "Видит в темноте без штрафов.", effects: {} },
      { name: "Nimble / Проворный", benefit: "Атакующим по нему −10 к попаданию (корбук, стр. 109).", rating: 10, hasRating: true, effects: {} },
      { name: "Psyker / Псайкер", benefit: "PR 0, Связанный. Не может развивать дар без обучения у эльдарского варлока/провидца (см. «Тёмная Душа»). Парии действуют на него как на псайкера.", rating: 0, hasRating: true, effects: {} },
      { name: "Unnatural Agility (4) / Сверхъест. Ловкость (4)", benefit: "+4 к Бонусу Ловкости.", rating: 4, hasRating: true, effects: { charBonusStat: "ag", charBonusValue: 4 } },
      { name: "Unnatural Perception (4) / Сверхъест. Восприятие (4)", benefit: "+4 к Бонусу Восприятия.", rating: 4, hasRating: true, effects: { charBonusStat: "per", charBonusValue: 4 } },
      { name: "Reign Craving / Жажда Власти",
        benefit: "+10 на социальные тесты ради власти, свержения или предательства. Вдвое снижает штрафы соц. тестов, пока участвует в заговоре. За идеальную интригу/предательство в нужный момент — до +1d5 Inf.", effects: {} },
      { name: "Druchiiten / Друкхарийское Тело",
        benefit: "Доп. Реакция; +4 к Инициативе (3 броска, лучший; с Lightning Reflexes — 4 броска); избегает атак Орды/«Троек» как одиночные (теряется при Размере 2+). Не получает мутаций и Безумия, но и нет прогрессирующей защиты от страха. Иммунитет к обычным болезням (есть свои); долгожитель; авто-обнаружение добавок в пище по запаху. Не страдает от боли (ощущает, но не страдает) и от пост-эффектов/штрафов наркотиков (зависимость получать может). Ощущает яркие эмоции жертв (авто-поиск). Людские стимуляторы = Poor.Q Смертельная Отрава; лечение не-эльдарами требует Forbidden Lore (Xenobiology)+0 и Medicae+10. Слаанешитские «Скорость/Внимательность/Избегание» +1 дружественнее; Кхорнитские «Берсерк/Пугилист» +1 враждебнее.", effects: { initMod: 4 } },
      { name: "Dorchacarrec / Тёмная Душа",
        benefit: "Взаимный +10 на Атаку и W с демонами Слаанеш. −20 на сопротивление одержимости и больше Cor; −20 на дистанционные гадания и ритуалы по друкхари. При Истончении Завесы −5×Уровень к ментальным тестам. Может питаться эмоциями (психическая «пища»; смерть жертвы от пыток = полноценный сон). Рейтинг Страха всех существ (кроме демонов) против него −1; сородичей-друкхари +1. При 20-кратной Порче — тест по 2 хар-кам, иначе Ментальное Расстройство. Ветка «Смелость» дружественна. Психодар пробуждается обучением у варлока/провидца (W.b+W.b наставника+3d10−I.b наставника недель → Несвязанный PR 3; +2 лимит Боли и +1 ежедневная трата Боли за каждый бPR; Феномен: −3 Боли или +3 Cor; Прорыв: −6 Боли; каждое Очко Боли даёт +2 к Манифестации и +2 на Феномен; до 985.M35 с разрешения ГМ — псайкер бPR 2 или за 1250 XP Древнее Мастерство).", effects: {} },
      { name: "Through the Pain / Через Боль",
        benefit: "Может развивать Psyniscience как враждебный навык (видит лишь тяжелораненых/в страхе, радиус P м). За Реакцию впитывает страдания (крит. эффект боли/болезненная смерть в P.b м) — копит Очки Боли (макс. W.b; 1/раунд с цели). Очки Боли = Очки Бесчестья (Х×строку таблицы); в талантах на Очках Боли — 3 Очка Боли; работают в нуль-поле, кроме Усиления/доп.успехов/переброса Длительных. 1 очко/день вне Паутины — против Голодной Суки (нет Боли → +1d5 Cor). Варп-урон/Выжигание Души сначала выжигает Боль (3 урона за 1 Боль). Сслиты/Астартес дают Боль, только если их T < P друкхари. Теряется при переходе в другую ветвь Аэльдари (снаряжение на Боли работает на Судьбе).", effects: {} },
      { name: "Godless / Безбожник",
        benefit: "Нет Очков Судьбы и Очков Бесчестья (нет Покровительства); Touched by the Fate даёт +2 к максимуму Очков Боли. Для талантов, требующих ОБ, тратит Очки Боли по уровню таланта. Смерть окончательна (см. «Цена Бессмертия»).", effects: {} },
      { name: "The Price of Immortality / Цена Бессмертия",
        benefit: "При гибели Гемункулы Кабала/Ковена/Культа возвращают друкхари из мёртвых: каждую сессию (или более крупный промежуток времени) −2d5 Inf за услуги. Невозможно при Выжигании Души, варп-оружии или поглощении души. Стартовый персонаж без субрасы может отказаться от Черты ради +3d5 стартового Inf.", effects: {} },
      { name: "Stranger Among Human / Чужак Среди Людей",
        benefit: "Все социальные тесты с людьми (взаимно) получают штраф −20 (−40, если человек знает, что перед ним ксенос). Может маскироваться под мутанта, имея Deceive или Trade (Stylist) на 1 ступень выше Awareness/Scrutiny/Forbidden Lore (Mutants) человека (или на 2 ступени выше против Forbidden Lore (Xenos: Aeldari)).", effects: {} }
    ],
    skills: "Acrobatics+10, Athletics, Awareness, Common Lore (Druchii), Common Lore (любые 2), Dodge, Deceive, Inquiry, Linguistics (LamEldannar Druchii), Linguistics (Low Gothic), Stealth, Survival, Scrutiny, Scholastic Lore (любое 1), Intimidate",
    talents: ["Catfall, Decadence, Heightened Senses (любые 3), Light Sleeper, Resistance (Poisons), Jaded, Melee Training (любые 3), Weapon Training (любые 4)"],
    gear: "5 элементов Снаряжения и Инструментов до R1; стрелковое оружие до R1; Hekatrii Blade; Xenomesh Armour (Good.Q) или Kabalite Armour или Wychsuit",
    archetypes: ["drFreebooter", "drAssassin", "drOutcast", "drDuelist", "drPitFighter", "drAlchemist", "drKabalite"],
    archExclude: ["drCourtier"],   // Придворный — только Истиннорождённым
    desc: "Тёмные аэльдари Комморры (Недорождённые); питаются чужой болью, копят Очки Боли. Субрасы: Истиннорождённый, Мандрагора, Развалина." },
  ynnari:    { label: "Иннари",     subraces: [],
    // Иннари выбирают «Прошлое» (бывшую расу) и получают её бонусы + эти Черты.
    pastRaces: ["azuriane", "drukhari", "harlequin", "exodite"],
    traits: [
      { name: "The Reborn / Перерождённые",
        benefit: "Может использовать архетипы и элитные архетипы любых эльдар. Нет штрафов от Illiengau и Dorchacarrec. Автоуспех на тесты против Страха, Шока, Подавления, пыток и запугивания. При смерти без камня душ душу забирает Иннеад (даже при наличии душеловки); выжигание/пожирание души всё равно убивает навеки. Каждый день теряет 1 Cor (мин. 30); не получает Cor из внешних источников (кроме Царства Хаоса/сильного сосредоточения сил Хаоса). Может ощущать и общаться с психокостяными конструктами, имеющими души. Удерживая Камень Душ — общается с ним, временно получая его навыки/таланты (модификацией R2 Камень Душ ставится в броню для постоянного эффекта).", effects: {} },
      { name: "Power of Souls / Сила Душ",
        benefit: "Когда Иннари кого-либо убивает или кто-то умирает в радиусе 10 м — тест W+20, при успехе +1 Мёртвое Могущество (макс. W.b×3). Мёртвое Могущество тратится как Очки Бесчестья в расчёте «Х×строку таблицы» (эффект Cor=0 — 1 ММ, Cor=20 — 2 ММ и т.д.). Мистическая природа — давится нуль-полями; позволяет любому эльдар пользоваться механикой Очков Бесчестья.", effects: {} }
    ],
    desc: "Последователи Иннеада; выбирают Прошлое (бывшую расу) и копят Мёртвое Могущество (макс. W.b×3)." },
  halfEldar: { label: "Полуэльдар", subraces: ["grayman"],
    // «Ответвления», стр. 222-223: характеристики как у Человека, архетип — людской или эльдарский.
    chars: { ws:25, bs:25, s:25, t:25, ag:25, int:25, per:25, wp:25, fel:25, inf:19 },
    bonusRolls: 3, bonusPoints: 11, charShift: 2,
    archFrom: ["human", "azuriane"],
    traits: [
      { name: "Cresldarten / Человеко-Эльдарское Тело",
        benefit: "В начале хода тест A+20 — доп. Реакция (копится до +2). Телепатические жесты с другими полуэльдарами. Автоматически засекает псайкеров в поле зрения. +4 к Инициативе; избегает атак Орды и «Троек» как одиночных, без бонусных кубов урона (при Размере 2+ остаётся лишь +4 Инициативы). Крайне чувствителен к болезням: в антисанитарии тест T+50 или Тяжёлая болезнь; тяжесть прочих болезней +1. Выберите до 2 Характеристик с Unnatural (2) или одну с Unnatural (4). Стартует с 1d3−1 не сверхъестественными мутациями (не влияют на Cor). Ветка «Избегание» всегда дружественна; доступны эльдарские таланты 1-2 уровня.", effects: { initMod: 4 } },
      { name: "Ishnivelehar / Слабый Разум",
        benefit: "−10 на все тесты там, где действует Хаос; −20 на сопротивление Порче; +1d5 Порчи от всех источников. Сам решает, есть ли у него трейт Psyker (Связанный или Несвязанный). Трейт снимается Камнем Душ, Санкционными Цепями, переходом в Хаос, становлением Друкхари/Иннари/Арлекином, жизнью у Экзодитов или полным обучением у Асуриев.", effects: {} },
      { name: "Speak Not Unto The Alien / С Чужаком Ты Не Заговори",
        benefit: "При общении с людьми считается мутантом: −20 на общение (взаимно).", effects: {} }
    ],
    skills: "Common Lore (любые 4), Linguistics (Low Gothic), Trade (любое 1)",
    desc: "Редкие полукровки людей и аэльдари — чаще всего плоды экспериментов Комморры. Характеристики как у Человека; архетип — людской или эльдарский; 1d3−1 мутаций." },
  harlequin: { label: "Арлекин",    subraces: [],
    // Арлекин выбирает «Прошлое» (изначальную расу): от него остаются только Черты —
    // характеристики свои, как у Феис-Дистаура (Младшего Мима), «Ответвления» стр. 229.
    pastRaces: ["azuriane", "drukhari", "exodite"],
    chars: { ws:35, bs:35, s:25, t:25, ag:35, int:35, per:35, wp:35, fel:30 },
    bonusRolls: 2, bonusPoints: 10, charShift: 1,
    fateBase: 1,
    talents: ["Bastion of Iron Will / Оплот Железной Воли"],
    traits: [
      { name: "Nimble / Проворный", benefit: "Атакующим по нему −10 к попаданию (корбук, стр. 109).", rating: 10, hasRating: true, effects: {} },
      { name: "Дары Цегораха / Базовые Черты Арлекина",
        benefit: "Natural Weapons (A.b, Кулаки; Extreme 8). Nimble (+10). Soul-Bound (Цегорах, защита Чёрной Библиотеки). Unnatural WS (+4), Unnatural BS (+4), Unnatural W (+2), Unnatural A (6/+2 сверх прошлых 4), Unnatural P (6/+2 сверх прошлых 4), Unnatural Senses (A.b). Сохраняет трейты прошлых архетипов. Автопроходит любые тесты против Страха (даже сверхъестественного). Теряет штрафы Illiengau (Эльдар) и Dorchacarrec (Друкхари), но сохраняет бонусы. Им труднее манипулировать; угрозы расе/камням душ/поглощению Хаосом не действуют — душа всегда возвращается к Цегораху.",
        effects: { charBonuses: [{ stat: "ws", value: 4 }, { stat: "bs", value: 4 }, { stat: "wp", value: 2 }, { stat: "ag", value: 2 }, { stat: "per", value: 2 }] } },
      { name: "Acrobatic Mastery / Акробатическое Мастерство",
        benefit: "Полудвижение SPD×2, Полное SPD×4, Натиск SPD×8, Бег SPD×14 (со Sprint — удвоение самого Бега, SPD×28, без усталости). +1 ОД, +2 Реакции; в начале хода тест Acrobatics−30 (+1 Реакция на физ. избегание за каждые 3 успеха). Неограниченное число атак и контратак за ход (пока есть ОД/Реакции). Reaper не ограничен полудвижением до исчерпания Натиска; Cleave провоцируется неограниченно (порог 10 непоглощённого урона вместо 16); Быстрая/Молниеносная атака провоцируют Cleave и Whirlwind of Death (баланс одноручного +1; можно совершать с каждой руки в Ход); Assassin Strike — прыжок на полное движение, автоуспех, неограниченное число раз. Талант Step Aside можно брать до P.b раз (не учитывая Unnatural P). Trade(Dancer)(A) вместо BS для метательного (вкл. гранаты) и вместо WS для Финтов/Давления. +Unnatural A успехов к успешным тестам Acrobatics, +2 успеха к проваленным. Раз в ход перебрасывает проваленные Acrobatics/Stealth/Sleight of Hand. Избирательные атаки: первые ½ A.b (▲) попаданий — в выбранную часть. Улучшенный уворот: тратя 2 Реакции — авто-успех уворота/парирования с A.b/WS.b успехами; накапливает успехи уворота. При экстрем. уроне может потратить до 5 Очков Судьбы, +4 за каждое. Синхронизация инициативы и обзора с союзниками-арлекинами в радиусе W/F м.", effects: {} },
      { name: "Untouchable / Неприкосновенные",
        benefit: "Душу нельзя схватить или удержать (но можно поглотить или выжечь). Игнорирует Страх демонов и демонических сущностей. Не может быть одержим.", effects: {} },
      { name: "Will of Cegorach / Воля Цегораха",
        benefit: "Талант Bastion of Iron Will; может использовать W.b вместо PR. Игнорирует иммунитет к психосилам от трейта From Beyond. Игнорирует Тень в Варпе Тиранид и противостоит воле Улья. Теряет весь Cor и не может его получать; не может быть сломлен или встать на сторону Хаоса. Доступен талант «Выступление».", effects: {} },
      { name: "Myriad Masks / Мириада Масок",
        benefit: "Выберите ОДНУ маску (меняется раз в месяц с согласия Мастера Труппы/Цегораха): Маска Света — +1 к SPD и Инициативе; при Быстрой/Молниеносной атаке +1 попадание (сверх лимита). Маска Сумерек — Реакция A−30 против вражеской атаки в радиусе A.b м → Полудвижение к врагу. Маска Ночи — +WS.b (ближний бой) / +BS.b (дальний бой) к Критическим эффектам и экстремальному урону.", effects: {} }
    ],
    // Навыков своих нет: всё приходит от Прошлого (изначальной расы) и архетипа.
    // Держать это в `skills` нельзя — строка описательная, парсер выдачи её не
    // понимает и раньше ругался на неё как на нераспознанный навык.
    skillsNote: "Эльдарские/друкхарийские навыки и таланты — по выбору архетипа и Прошлого.",
    desc: "Слуги Смеющегося Бога (Цегораха). Характеристики Мима; из Прошлого (Азуриане/Друкхари/Экзодит) сохраняются расовые Черты — без штрафов Illiengau/Dorchacarrec." },
  exodite:   { label: "Экзодит",    subraces: [],
    // «Ответвления», стр. 279-280. Общие эльдарские Черты (Crystal Mind, Eldarten,
    // Illiengau, Stranger Among Human) дописываются из Азуриан ниже, после объявления RACES.
    chars: { ws:30, bs:30, s:25, t:30, ag:30, int:30, per:35, wp:30, fel:25 },
    bonusRolls: 2, bonusPoints: 7, charShift: 1,
    fateBase: 1,
    skills: "Acrobatics+10, Athletics+10, Awareness+10, Charm, Common Lore (Exodite), Common Lore (любые 2), Dodge, Navigation (Surface)+10, Linguistics (LamEldannar Exodite), Parry, Stealth, Survival+10, Scholastic Lore (Astromancy)+10, Scholastic Lore (Beasts)+10, Trade (любые 4)",
    skillsNote: "Trade (любые 4): два из них — +10.",
    talents: ["Catfall, Eldar Weapon Training, Heightened Senses (любые 3), Journeyman, Jaded, Resistance (любые 2), Slow Shift"],
    gear: "3 элемента Снаряжения и Инструментов до R1 (из них 2 Good.Q); Spirit Stone",
    traits: [
      { name: "Psyker / Псайкер", benefit: "PR 0. Эльдарский Дар (Древнее Мастерство, см. вкладку ПСИ).", rating: 0, hasRating: true, effects: {} },
      { name: "Unnatural Agility (4) / Сверхъест. Ловкость (4)", benefit: "+4 к Бонусу Ловкости.", rating: 4, hasRating: true, effects: { charBonusStat: "ag", charBonusValue: 4 } },
      { name: "Unnatural Perception (4) / Сверхъест. Восприятие (4)", benefit: "+4 к Бонусу Восприятия.", rating: 4, hasRating: true, effects: { charBonusStat: "per", charBonusValue: 4 } },
      { name: "Exodite / Экзодит",
        benefit: "Игнорирует требования по Inf для миньонов-зверей; максимум миньонов-зверей +P.b×2. Пока он на поле боя, его звери теряют Bestial и Stampede. Обучает командам до P.b×3 зверей; может велеть зверям не добивать врага. Природная местность и туман для него не трудные. Раз в сессию проваленный тест S, T, A или P — успех с 1 успехом. Порог Безумия 120 (но не Порчи).", effects: {} }
    ],
    desc: "Аэльдари Девственных Миров: кочевые племена, Драконьи Лорды, приручённые завры и Мировой Дух вместо мира-корабля. Отказались от психокости и гравитехники ради труда и закалки." },
  sslyth: {
    label: "Сслиты", subraces: [],
    chars: { ws:30, bs:30, s:30, t:35, ag:30, int:25, per:30, wp:25, fel:20 },
    size: 1,
    woundsMod: 10,
    bonusRolls: 2, bonusPoints: 7, charShift: 1,
    fateRoll: "1d10: 1-5 → 1, 6-10 → 2",
    skills: "Athletics+10, Awareness, Common Lore (Druchii), Common Lore (любое 1), " +
            "Forbidden Lore (Pirates), Forbidden Lore (любое 1), Dodge, Deceive, " +
            "Linguistics (LamEldannar Druchii), Linguistics (Low Gothic), Linguistics (Sslyth Language), Stealth, Scrutiny, Survival",
    talents: ["Ambidextrous, Bulging Biceps, Disturbing Voice, Fearless, Snake Eater, " +
              "Heightened Senses (любые 2), Two Weapon Wielder (All), Unarmed Warrior"],
    gear: "4 элемента Снаряжения и Инструментов до R1; Splinter Rifle (Best.Q) или Shardcarabine (Good.Q); " +
          "3 Splinter Pistol; Monomolecular Blade; Kabalite Armour",
    archetypes: ["drFreebooter", "drDuelist", "drAssassin", "drOutcast", "drPitFighter"],
    // «Ответвления», стр. 14: Вольный Стрелок, Дуэлянт, Убийца, Неприкаянный, Боец Ямы.
    archOnly: ["drFreebooter", "drDuelist", "drAssassin", "drOutcast", "drPitFighter"],
    traits: [
      { name: "Auto-Stabilized / Автостабилизация", benefit: "Нет штрафа за стрельбу на ходу.", effects: {} },
      { name: "Bite (4) / Укус (4)", benefit: "Естественное оружие; урон 1d10+T.b цели вместо 1d5.", rating: 4, hasRating: true, effects: {} },
      { name: "Crawler / Ползун", benefit: "Змеиное тело: движение не сковано обычными препятствиями.", effects: {} },
      { name: "Dark Sight / Тёмное Зрение", benefit: "Видит в темноте без штрафов.", effects: {} },
      { name: "Multiple Arms (4) / Множество Рук (4)", benefit: "Четыре руки; все считаются основными, штрафов за множество рук нет.", rating: 4, hasRating: true, effects: {} },
      { name: "Natural Armour (3) / Природная Броня (3)", benefit: "AP 3 по всем локациям.", rating: 3, hasRating: true, effects: { naturalArmour: 3 } },
      { name: "Nimble (10) / Проворный (10)", benefit: "Атакующим по нему −A.b к попаданию.", rating: 10, hasRating: true, effects: {} },
      { name: "Size (1) / Размер (1)", benefit: "Размер +1 к SPD.", rating: 1, hasRating: true, effects: { sizeMod: 1 } },
      { name: "Sturdy / Кряжистый", benefit: "Устойчив к сбиванию с ног и отбрасыванию.", effects: {} },
      { name: "Toxic (3) / Токсичный (3)", benefit: "Естественные атаки ядовиты.", rating: 3, hasRating: true, effects: {} },
      { name: "Unnatural Strength (4) / Сверхъест. Сила (4)", benefit: "+4 к Бонусу Силы.", rating: 4, hasRating: true, effects: { charBonusStat: "s", charBonusValue: 4 } },
      { name: "Unnatural Toughness (4) / Сверхъест. Стойкость (4)", benefit: "+4 к Бонусу Стойкости.", rating: 4, hasRating: true, effects: { charBonusStat: "t", charBonusValue: 4 } },
      { name: "Sslyth Physiology / Физиология Сслита",
        benefit: "Иммунитет к ядам, пост-эффектам и зависимости от наркотиков. +10 к максимуму Ран; лечится как Космодесантник и дополнительно +1 Рана в сутки; кровотечение затягивает тестом T+0 в начале Хода. +4 к Инициативе; избегает атак Орды и «Троек» как одиночные (теряется при Размере 2+). Хвост считается парой рук с Unnatural S (6) и +30 к Athletics для Захвата и Борьбы, освобождая руки. Unnatural Senses (60) на кровь: авто-поиск раненых, различает запахи. Может отключать боль — физические пытки бесполезны. +20 против психосил на разум, +40 против иных воздействий (гипно-индоктринация); W.b перебросов в день против тестов на сознание; иммунен к подавителям воли. Холод: тест T+0 каждый час или 1 усталость; на 4-й — анабиоз (Medicae(I)−40, чтобы отличить от смерти). Наёмничья верность: не предаёт нанимателя; наниматель или уважаемый персонаж получает +30 на Командование Сслитом, сам Сслит — −30 на сопротивление их приказам и −10 на командование не-Сслитами. Получает черту Fanatic в отношении своего нанимателя и вместо Полудвижения совершает Полное Движение при активации Черты.",
        effects: { initMod: 4 } },
      { name: "Non Imperial / Не Имперец",
        benefit: "Все знания об Империуме постоянно враждебны при покупке. Сслит получает штраф −20 на общение с людьми, а люди получают штраф −40 на общение со Сслитом из-за его ксеносской природы.",
        effects: {} }
    ],
    desc: "Змееподобные наёмники Комморага: четыре руки, прочная шкура, сила и стойкость уровня Астартес. Невосприимчивы к боли, слабы к холоду." },

  ogryn: {
    label: "Огрин",
    subraces: [],
    chars: { ws:25, bs:25, s:40, t:45, ag:15, int:10, per:25, wp:25, fel:20, inf:14 },
    woundsMod: 15,
    bonusRolls: 1, bonusPoints: 4, charShift: 1,
    size: 1,
    skills:  "Athletics, Linguistics (Low Gothic)",
    gear:    "3 элемента Снаряжения/Инструментов до R1 (1 Good.Q); снаряжение бесплатно модифицируется под размер Огрина",
    talents: ["Bulging Biceps", "Hardy", "Iron Jaw", "Resistance (Cold, Heat)", "Unarmed Warrior"],
    traits: [
      { name: "Fanatic / Фанатик", benefit: "Может перехватить атаку по союзнику (см. трейт Fanatic)." },
      { name: "Size (1) / Размер (1)", benefit: "Размер +1: ±10 к попаданию по нему за уровень, сдвиг SPD.", rating: 1, hasRating: true, effects: { sizeMod: 1 } },
      { name: "Unnatural Strength (6) / Сверхъест. Сила (6)", benefit: "+6 к Бонусу Сила.", rating: 6, hasRating: true, effects: { charBonusStat: "s", charBonusValue: 6 } },
      { name: "Unnatural Toughness (6) / Сверхъест. Стойкость (6)", benefit: "+6 к Бонусу Стойкость.", rating: 6, hasRating: true, effects: { charBonusStat: "t", charBonusValue: 6 } },
      { name: "Brute Physiology / Физиология Громилы", benefit: "+15 к максимуму Ран (мастер создания добавляет сам). Легко ранен — восстанавливает 1 Рану в минуту, тяжело — 1 в 10 минут, критически — 1 в час (Hardy не влияет). Не умирает от Кровотечения и иммунен к Обескровливанию. В конце своего Хода сам снимает Оглушение. Ест любую органику без пищевых отравлений. −20 на тонкую манипуляцию. Оружие без Ogrynized: −10 (стрелковое −20, нужно спилить скобу); рукопашная таким оружием — 1d10, на 1-3 оно ломается." },
      { name: "BONE-Head / КОСТеголов", benefit: "Говорит простыми фразами (штрафы к соц. тестам по усмотрению ГМа). Любой тест I — минимум полное действие и не больше 1 Успеха. Haywire 3+: не читает/не пишет/не считает больше пяти, авто-провал тестов I, ментальные действия вдвое дольше. Haywire 7+: Ступор на 1 Раунд или пока не покинет поле." },
    ],
    archetypes: ["Ренегат", "Пират", "Дикарь"],
    desc: "Могучий, но недалёкий нижний абхуман, возвышенный вниманием Тёмных Богов."
  },

  ratling: {
    label: "Ратлинг",
    subraces: [],
    chars: { ws:25, bs:35, s:15, t:20, ag:30, int:25, per:30, wp:25, fel:25, inf:14 },
    woundsMod: -4,
    bonusRolls: 1, bonusPoints: 4, charShift: 1,
    size: -1,
    skills:  "Common Lore (любые 2), Linguistics (Low Gothic), Sleight of Hand +10, Stealth +10, Trade (Cook, любое 1)",
    gear:    "5 элементов до R1 (2 Good.Q, 1 Best.Q), Vox-Bead",
    talents: ["Combat Sense", "Heightened Senses (Sight, Smell, Taste)"],
    traits: [
      { name: "Size (-1) / Размер (-1)", benefit: "Размер -1: ±10 к попаданию по нему за уровень, сдвиг SPD.", rating: -1, hasRating: true, effects: { sizeMod: -1 } },
      { name: "Unnatural BS (2) / Сверхъест. BS (2)", benefit: "+2 к Бонусу BS.", rating: 2, hasRating: true, effects: { charBonusStat: "bs", charBonusValue: 2 } },
      { name: "Unnatural Perception (2) / Сверхъест. Восприятие (2)", benefit: "+2 к Бонусу Восприятие.", rating: 2, hasRating: true, effects: { charBonusStat: "per", charBonusValue: 2 } },
      { name: "The Quick and The Dead / Быстрые и Мёртвые", benefit: "+2 к Инициативе (авто); Избегает атак Орды и «Троек» под 2-м эффектом Командного Присутствия как атак одиночных целей, их попадания не дают бонусных кубиков урона. При Размере 2+ остаётся только +2 к Инициативе.", effects: { initMod: 2 } },
      { name: "Fast Learner (15) / Ловит на Лету (15)", benefit: "+15% к стартовому опыту и опыту за сессию (ГМ округляет как хочет, вплоть до десятков).", rating: 15, hasRating: true },
      { name: "Barefoot / Босоногий", benefit: "Не нуждается в обуви (кроме экстремального холода/жары). Без обуви: +20 и переброс тестов Stealth на бесшумное движение и тестов Трудного Ландшафта." },
      { name: "Runt / Коротышка", benefit: "−4 к максимуму Ран (мастер создания учитывает сам). Пользуется оружием для Размера 0, но все винтовки — как длинные винтовки; не держит двуручное стрелковое одной рукой. Модификация Compact снимает эти штрафы." },
    ],
    archetypes: ["Отступник", "Ересиарх", "Ренегат", "Пират", "Дикарь", "Ведьма", "Нумен", "Ассасин"],
    desc: "Маленький, но зоркий и ловкий абхуман — идеальный разведчик и снайпер."
  },

  squat: {
    label: "Скват",
    subraces: [],
    chars: { ws:25, bs:25, s:30, t:35, ag:20, int:30, per:25, wp:30, fel:20, inf:14 },
    bonusRolls: 1, bonusPoints: 4, charShift: 1, gpBonus: 2,
    size: 0,
    skills:  "Common Lore (любые 4), Linguistics (Low Gothic), Tech-Use, Trade (любые 2) +10",
    gear:    "5 элементов до R1 (3 Good.Q, 2 Best.Q), Vox-Bead, +2 очка стартового снаряжения",
    talents: ["Hunker Down", "Tireless", "Workaholic"],
    traits: [
      { name: "Blunted (1) / Затупленный (1)", benefit: "Тусклая душа: защита от психосил и существ Варпа.", rating: 1, hasRating: true },
      { name: "Sturdy / Кряжистый", benefit: "+20 против Захвата/Оглушения, +30 против сбивания и отбрасывания." },
      { name: "Unnatural Strength (2) / Сверхъест. Сила (2)", benefit: "+2 к Бонусу Сила.", rating: 2, hasRating: true, effects: { charBonusStat: "s", charBonusValue: 2 } },
      { name: "Unnatural Toughness (4) / Сверхъест. Стойкость (4)", benefit: "+4 к Бонусу Стойкость.", rating: 4, hasRating: true, effects: { charBonusStat: "t", charBonusValue: 4 } },
      { name: "Fast Learner (10) / Ловит на Лету (10)", benefit: "+10% к стартовому опыту и опыту за сессию (ГМ округляет как хочет, вплоть до десятков).", rating: 10, hasRating: true },
      { name: "Clever Hands / Умелые Руки", benefit: "+15 на тесты Крафта, ремонта и обслуживания с тонкой работой; +30 в экстремальных ситуациях (взлом посреди боя, Расклин, латание скафандра в вакууме)." },
      { name: "Hard as Stone / Крепкий как Камень", benefit: "Лечится как Космодесантник. Преимущество на тесты против ядов, болезней и вакуума (галочка в окне теста T); защита от радиации −3. Нужно 3 ч сна, может не спать до 3 суток (+3 ч сна за каждые бессонные сутки, до 9 ч). Мутации — как у Космодесантника. Живёт втрое дольше людей." },
      { name: "Sure Tread / Надёжная Поступь", benefit: "−1 SPD (авто) и не больше 3×SPD пешком за Ход. Тесты Трудного Ландшафта — через Awareness (P) вместо A; на 3+ Успеха ландшафт его вовсе не замедляет.", effects: { speedMod: -1 } },
      { name: "Void in Veins / Пустота в Венах", benefit: "В невесомости и микрогравитации использует I вместо A для ориентации и передвижения и получает Преимущество на эти тесты." },
    ],
    archetypes: ["Отступник", "Ересиарх", "Ренегат", "Пират", "Дикарь", "Благородный", "Ведьма"],
    desc: "Коренастый абхуман-инженер, крепкий к Порче, но порой поддающийся соблазнам Хаоса."
  },

  beastman: {
    label: "Зверолюд",
    subraces: ["slaangor","pestigor","khorngor","tzaangor"],
    chars: { ws:25, bs:25, s:35, t:35, ag:25, int:15, per:25, wp:25, fel:15, inf:14 },
    bonusRolls: 2, bonusPoints: 7, charShift: 2, startCor: 5,
    size: 0,
    skills:  "Common Lore (любые 2), Linguistics (Low Gothic), Survival",
    gear:    "4 элемента Снаряжения/Инструментов до R1 (1 Good.Q)",
    talents: ["Heightened Senses (Hearing, Smell)", "Unarmed Warrior"],
    traits: [
      { name: "Bite (2) / Укус (2)", benefit: "Естественная атака укусом.", rating: 2, hasRating: true },
      { name: "Digitigrade (1) / Двусоставный (1)", benefit: "Двусоставные ноги: +1 к SPD (авто).", rating: 1, hasRating: true, effects: { speedMod: 1 } },
      { name: "Natural Weapons (1) / Естественное Оружие (1)", benefit: "Рога, Укус, Когти, Копыта.", rating: 1, hasRating: true },
      { name: "Unnatural Strength (2) / Сверхъест. Сила (2)", benefit: "+2 к Бонусу Сила.", rating: 2, hasRating: true, effects: { charBonusStat: "s", charBonusValue: 2 } },
      { name: "Unnatural Toughness (2) / Сверхъест. Стойкость (2)", benefit: "+2 к Бонусу Стойкость.", rating: 2, hasRating: true, effects: { charBonusStat: "t", charBonusValue: 2 } },
      { name: "The Quick and The Dead / Быстрые и Мёртвые", benefit: "+2 к Инициативе (авто); Избегает атак Орды и «Троек» под 2-м эффектом Командного Присутствия как атак одиночных целей, их попадания не дают бонусных кубиков урона. При Размере 2+ остаётся только +2 к Инициативе.", effects: { initMod: 2 } },
      { name: "Fast Learner (20) / Ловит на Лету (20)", benefit: "+20% к стартовому опыту и опыту за сессию (ГМ округляет как хочет, вплоть до десятков).", rating: 20, hasRating: true },
      { name: "Aversion to Order / Отвращение к Порядку", benefit: "Все Таланты групп Lore и Trade враждебны независимо от Покровительства. Не получает бонусов от предбоевых брифингов, Combat Formation и Iron Discipline и не может использовать их сам. Каждая бионика или кибернетика уменьшает его Раны на 2 и T на 5." },
      { name: "Cloven One / Копытный", benefit: "+20 на тесты Трудного Ландшафта. Leap Up, Jumper, Preternatural Speed, Sprint, Tireless и Steady Footwork — дружественны независимо от Покровительства." },
      { name: "Stepchildren of the Gods / Пасынки Богов", benefit: "Максимум Очков Бесчестия −1 (минимум 1). Мутации — как у Космодесантника, и всегда бросает только один кубик на мутации и субмутации." },
    ],
    archetypes: ["Отступник", "Ересиарх", "Ренегат", "Пират", "Дикарь", "Ведьма"],
    desc: "Звероподобный мутант человека: примитивный, но воинственный и агрессивный."
  },
  harpy: {
    label: "Гарпия",
    subraces: [],
    chars: { ws:25, bs:25, s:25, t:20, ag:35, int:25, per:30, wp:25, fel:20, inf:19 },
    bonusRolls: 2, bonusPoints: 7, charShift: 2, startCor: 5,
    size: 0,
    skills:  "Common Lore (любые 2), Linguistics (Low Gothic), Operate (Aeronautica) +10, Trade (любое 1)",
    gear:    "4 элемента до R1 (1 Good.Q, 1 Best.Q)",
    talents: ["Flying Kick", "Pirouette", "Raptor"],
    traits: [
      { name: "Deadly Natural Weapons (2) / Смертельное Естественное Оружие (2)", benefit: "Когти.Р на руках и ногах.", rating: 2, hasRating: true },
      { name: "Flyer (A.b×2) / Летун (A.b×2)", benefit: "Летает со скоростью A.b×2.", rating: 2, hasRating: true },
      { name: "Unnatural Agility (2) / Сверхъест. Ловкость (2)", benefit: "+2 к Бонусу Ловкость.", rating: 2, hasRating: true, effects: { charBonusStat: "ag", charBonusValue: 2 } },
      { name: "The Quick and The Dead / Быстрые и Мёртвые", benefit: "+2 к Инициативе (авто); Избегает атак Орды и «Троек» под 2-м эффектом Командного Присутствия как атак одиночных целей, их попадания не дают бонусных кубиков урона. При Размере 2+ остаётся только +2 к Инициативе.", effects: { initMod: 2 } },
      { name: "Fast Learner (15) / Ловит на Лету (15)", benefit: "+15% к стартовому опыту и опыту за сессию (ГМ округляет как хочет, вплоть до десятков).", rating: 15, hasRating: true },
      { name: "Hollow Bones / Пустые Кости", benefit: "При Поглощении урона I(Cr) T.b уменьшается вдвое (окр.▲)." },
      { name: "Razor Talons / Бритвенные Когти", benefit: "Когти на ногах (не на руках) получают Razor Sharp." },
      { name: "Limited Lift / Ограниченная Подъёмная Сила", benefit: "Поднимает в воздух только свой вес Ношения и не летает с ношей тяжелее. Бонус S силовой брони не увеличивает Ношение для полёта, а вес брони не нивелируется." },
    ],
    archetypes: ["Отступник","Ересиарх","Ренегат","Пират","Дикарь","Благородный","Ведьма","Нумен","Ассасин"],
    desc: "Крылатый абхуман-мутант ТЭТ: быстрый и свободный налётчик."
  },

  naga: {
    label: "Нага",
    subraces: [],
    chars: { ws:25, bs:25, s:30, t:35, ag:30, int:20, per:25, wp:25, fel:20, inf:24 },
    bonusRolls: 2, bonusPoints: 7, charShift: 2, startCor: 5,
    size: 1,
    skills:  "Common Lore (любые 3), Linguistics (Low Gothic)",
    gear:    "4 элемента до R1 (1 Good.Q, 1 Best.Q)",
    talents: ["Ambidextrous", "Hatred (Naga)", "Preternatural Speed", "Sprint"],
    traits: [
      { name: "Bite (3) / Укус (3)", benefit: "Естественная атака укусом (1d10 — см. Adaptive Venom).", rating: 3, hasRating: true },
      { name: "Crawler / Ползун", benefit: "Змеиное тело (см. трейт Crawler)." },
      { name: "Dark Sight / Тёмное Зрение", benefit: "Видит в темноте." },
      { name: "Multiple Arms (4) / Множество Рук (4)", benefit: "Четыре руки.", rating: 4, hasRating: true },
      { name: "Natural Armour (3) / Естественная Броня (3)", benefit: "AP 3 по всем частям тела.", rating: 3, hasRating: true, effects: { armourAll: 3 } },
      { name: "Nimble (10) / Проворный (10)", benefit: "Атакующим по нему −10 к попаданию.", rating: 10, hasRating: true },
      { name: "Size (1) / Размер (1)", benefit: "Размер +1: ±10 к попаданию по нему за уровень, сдвиг SPD.", rating: 1, hasRating: true, effects: { sizeMod: 1 } },
      { name: "Sturdy / Кряжистый", benefit: "+20 против Захвата/Оглушения, +30 против сбивания и отбрасывания." },
      { name: "Toxic (3) / Токсичный (3)", benefit: "Естественное оружие Toxic (3).", rating: 3, hasRating: true },
      { name: "The Quick and The Dead / Быстрые и Мёртвые", benefit: "+2 к Инициативе (авто); Избегает атак Орды и «Троек» под 2-м эффектом Командного Присутствия как атак одиночных целей, их попадания не дают бонусных кубиков урона. При Размере 2+ остаётся только +2 к Инициативе.", effects: { initMod: 2 } },
      { name: "Abominable Physiology / Изуверская Физиология", benefit: "Иммунитет к ядам, пост-эффектам и зависимости от наркотиков (даже сверхъестественных). Лечится как Космодесантник и дополнительно +1 Рана в сутки. В начале Хода затягивает Кровотечение тестом T+0 (авто)." },
      { name: "Adaptive Venom / Адаптивная Отрава", benefit: "Укус — 1d10 вместо 1d5. За Очко Бесчестия превращает яд клыков в любой яд с вектором рана/инъекция/еда и Редкостью до 2 на 1 укус или дозу; 3 Очка — Редкость 3, 5 Очков — Редкость 4." },
      { name: "Constrictor / Удав", benefit: "Хвостом проводит Захват и Борьбу, освобождая руки: хвост — пара рук с Unnatural S (6) и +20 на тесты Athletics." },
      { name: "Dark Prince's Child / Дитя Тёмного Принца", benefit: "Начинает с покровительством Слаанеш и не может его потерять. Впервые набирая 30, 60 и 90 Inf — ещё 2 пары рук (Multiple Arms +2) или +2 к максимуму Очков Бесчестия." },
      { name: "Vanity Unbound / Безграничное Тщеславие", benefit: "Hatred (Наги) распространяется и на мутации «Звероподобный (Змея)» / «Центавр (Змея)»; −20 на соц. взаимодействия со змееподобными. Не признаёт ничьего авторитета и не получает преимуществ Командования (даже от координатора)." },
    ],
    archetypes: ["Отступник","Ересиарх","Ренегат","Пират","Дикарь","Ассасин"],
    desc: "Змееподобный результат экспериментов Скульпторов Плоти по воссозданию Лазр."
  },

  splice: {
    label: "Сплайс",
    subraces: [],
    chars: { ws:25, bs:25, s:25, t:25, ag:25, int:25, per:25, wp:25, fel:25, inf:19 },
    bonusRolls: 2, bonusPoints: 7, charShift: 2,
    size: 0,
    skills:  "Common Lore (любые 4), Linguistics (Low Gothic), Trade (любое 1)",
    gear:    "5 элементов до R1 (2 Good.Q, 1 Best.Q), Vox-Bead",
    talents: ["Heightened Senses (любые 2)", "Resistance (любые 2)", "Catfall или Die Hard"],
    traits: [
      { name: "Bite (1) / Укус (1)", benefit: "Естественная атака укусом.", rating: 1, hasRating: true },
      { name: "Digitigrade (2) / Двусоставный (2)", benefit: "Двусоставные ноги: +2 к SPD (авто).", rating: 2, hasRating: true, effects: { speedMod: 2 } },
      { name: "Quadruped (1) / Четвероногий (1)", benefit: "Передвижение на четырёх (см. трейт).", rating: 1, hasRating: true },
      { name: "Unnatural S или T или A или P (2) / Сверхъест. (выбор) (2)", benefit: "+2 к Бонусу одной из S/T/A/P — укажите характеристику в авто-эффекте трейта.", rating: 2, hasRating: true },
      { name: "The Quick and The Dead / Быстрые и Мёртвые", benefit: "+2 к Инициативе (авто); Избегает атак Орды и «Троек» под 2-м эффектом Командного Присутствия как атак одиночных целей, их попадания не дают бонусных кубиков урона. При Размере 2+ остаётся только +2 к Инициативе.", effects: { initMod: 2 } },
      { name: "Fast Learner (15) / Ловит на Лету (15)", benefit: "+15% к стартовому опыту и опыту за сессию (ГМ округляет как хочет, вплоть до десятков).", rating: 15, hasRating: true },
      { name: "Gene-Splice / Гено-Сплайс", benefit: "По одной адаптации из трёх списков (Сенсорные, Защитные, Атакующие). Дополнительные адаптации (в т.ч. Продвинутые) — до +3, каждая снижает Fast Learner на 5%. Список адаптаций — корбук стр. 12." },
      { name: "Unstable Genome / Нестабильный Геном", benefit: "Урон в Характеристики +1 и ещё +1 за каждую дополнительную адаптацию." },
    ],
    adaptations: "Сенсорные (Ищейка, Ночной Хищник, Электрочутьё, Эхолокация), Защитные (Амфибия, Жгучесть, Чешуя/Панцирь), Атакующие (Выдвижные/Большие Когти, Огромная Пасть, Хлыстообразные Мышцы), Продвинутые (Взрывное Действие, Ядовитые когти, Проворный Хвост, Перевёртыш, Продвинутая Физиология, Регенерация)",
    archetypes: ["Отступник","Ересиарх","Ренегат","Пират","Дикарь","Благородный","Ведьма","Нумен","Ассасин"],
    desc: "Гибрид человека и животного из ДНК ТЭТ; нестабильный геном с выбором адаптаций."
  },

  replicant: {
    label: "Репликант",
    subraces: [],
    chars: { ws:25, bs:25, s:35, t:35, ag:25, int:20, per:20, wp:25, fel:25, inf:14 },
    bonusRolls: 2, bonusPoints: 7, charShift: 2,
    size: 1,
    skills:  "Common Lore (любые 2), Linguistics (Low Gothic), Trade (любое 1) +10",
    gear:    "5 элементов до R1 (2 Good.Q, 1 Best.Q), Vox-Bead",
    talents: ["Bulging Biceps", "Frenzy", "Hardy", "Iron Jaw", "Resistance (любые 2)"],
    traits: [
      { name: "Size (1) / Размер (1)", benefit: "Размер +1: ±10 к попаданию по нему за уровень, сдвиг SPD.", rating: 1, hasRating: true, effects: { sizeMod: 1 } },
      { name: "Unnatural Strength (4) / Сверхъест. Сила (4)", benefit: "+4 к Бонусу Сила.", rating: 4, hasRating: true, effects: { charBonusStat: "s", charBonusValue: 4 } },
      { name: "Unnatural Toughness (4) / Сверхъест. Стойкость (4)", benefit: "+4 к Бонусу Стойкость.", rating: 4, hasRating: true, effects: { charBonusStat: "t", charBonusValue: 4 } },
      { name: "The Quick and The Dead / Быстрые и Мёртвые", benefit: "+2 к Инициативе (авто); Избегает атак Орды и «Троек» под 2-м эффектом Командного Присутствия как атак одиночных целей, их попадания не дают бонусных кубиков урона. При Размере 2+ остаётся только +2 к Инициативе.", effects: { initMod: 2 } },
      { name: "Fast Learner (10) / Ловит на Лету (10)", benefit: "+10% к стартовому опыту и опыту за сессию (ГМ округляет как хочет, вплоть до десятков).", rating: 10, hasRating: true },
      { name: "Alchem Monster / Алхимическое Чудовище", benefit: "Удваивает длительность наркотиков и ядов, но перебрасывает успешные тесты против ядов. Удвоенный недельный лимит наркотиков до броска Зависимости, но перебрасывает успешные тесты Зависимости." },
      { name: "Enduring / Стойкий", benefit: "Нет штрафов Усталости, пока Усталость не выше рейтинга Unnatural T. Лечится как Космодесантник; 4 ч сна в сутки." },
      { name: "Hulking / Амбал", benefit: "Пользуется оружием и снаряжением Легиона как Космодесантник (и получает их штраф за людское). Броня Легиона требует доводки как от мутации." },
      { name: "Hypno-Scars / Гипно-Шрамы", benefit: "Предел Критического Провала тестов I −10 (обычно 86+); Крит. Провал I — Ступор на 1 Раунд. Бросает d100 даже на авто-тестах I." },
      { name: "Serum Hook / Крючок Сывороток", benefit: "Раз в неделю — сыворотка (R0). Без неё 1d5 урона в S и T каждые 8 ч, этот урон не восстанавливается отдыхом. Синтез чужой сыворотки — Исследование Schol.Lore (Chymistry)−10, 30 Успехов; крафт R1, Trade (Chymist)−10, 4 Успеха на дозу." },
      { name: "Expiration Date / Срок Годности", benefit: "Срок жизни 15+1d5 лет (стартовому — минимум 5). Не стареет, в конце 2-3 месяца угасает. Ювенантная медицина: −1d5 лет / 1 год / 2 мес., лимиты возраста ÷5." },
      { name: "Genetic Decay / Генетическое Угасание", benefit: "Каждая мутация (не Дар) −1 год жизни и +1 к урону в Характеристики (в т.ч. от пропущенной сыворотки)." },
    ],
    archetypes: ["Отступник","Ересиарх","Ренегат","Пират","Дикарь","Скитарий"],
    desc: "Генетически модифицированный раб-сверхчеловек, зависимый от гормональных сывороток."
  },

  yigori: {
    label: "Йигори",
    subraces: [],
    chars: { ws:25, bs:25, s:30, t:30, ag:30, int:30, per:30, wp:25, fel:30, inf:19 },
    bonusRolls: 3, bonusPoints: 11, charShift: 2,
    size: 0,
    skills:  "Common Lore (любые 4), Linguistics (Low Gothic), Trade (любое 1)",
    gear:    "5 элементов до R1 (2 Good.Q, 1 Best.Q), Vox-Bead",
    talents: ["Ambidextrous", "Double Team", "Frenzy", "Heightened Senses (Sight, Smell)", "Jumper", "Leap Up", "Resistance (Cold, Heat, Poison)", "Sprint", "Total Recall", "Unarmed Warrior"],
    traits: [
      { name: "Unnatural Strength (2) / Сверхъест. Сила (2)", benefit: "+2 к Бонусу Сила.", rating: 2, hasRating: true, effects: { charBonusStat: "s", charBonusValue: 2 } },
      { name: "Unnatural Toughness (2) / Сверхъест. Стойкость (2)", benefit: "+2 к Бонусу Стойкость.", rating: 2, hasRating: true, effects: { charBonusStat: "t", charBonusValue: 2 } },
      { name: "Unnatural Agility (2) / Сверхъест. Ловкость (2)", benefit: "+2 к Бонусу Ловкость.", rating: 2, hasRating: true, effects: { charBonusStat: "ag", charBonusValue: 2 } },
      { name: "The Quick and The Dead / Быстрые и Мёртвые", benefit: "+2 к Инициативе (авто); Избегает атак Орды и «Троек» под 2-м эффектом Командного Присутствия как атак одиночных целей, их попадания не дают бонусных кубиков урона. При Размере 2+ остаётся только +2 к Инициативе.", effects: { initMod: 2 } },
      { name: "New Men / Новые Люди", benefit: "Лечится как Космодесантник. Иммунитет ко всем болезням (даже сверхъестественным) и пищевым отравлениям. Яды, наркотики и медикаменты — вдвое короче (окр.▼), без побочных эффектов; мгновенные — вдвое слабее. Кровотечение: d20 вместо d10 и затягивание тестом T+0 в начале Хода (авто). До 3 дней без сна, 4 ч сна. Принимает кровь/органы людей и Йигори; штрафы Medicae на пересадку и бионику вдвое меньше. Регенерирует глаз/язык за неделю, орган за две, конечность за два месяца; переломы заживают вчетверо быстрее." },
      { name: "Angel Hunters / Охотники на Ангелов", benefit: "Раз в Раунд перебрасывает любой тест, целью или источником которого является Космодесантник. Йигори в одном Командном Присутствии и в пределах видимости делят эти перебросы." },
      { name: "Pack Consciousness / Сознание Стаи", benefit: "Невербальное общение (2-3-сложные сообщения), стая до 30 синхронизирует разумы. В бою удваивает бонусы Командования и всегда получает все три эффекта Командного Присутствия (W высшего в стае вместо Командира). Для Уклонений может брать Реакции членов стаи в 3 м (с их разрешения)." },
      { name: "Pheromone Glands / Феромонные Железы", benefit: "+10 на соц. взаимодействия с людьми, вдыхающими феромоны (не в герметичной броне, ребризере, по воксу); Соблазнение противоположного пола +30, своего пола — без бонуса." },
    ],
    archetypes: ["Отступник","Ересиарх","Ренегат","Пират","Дикарь","Благородный","Ведьма","Ассасин"],
    desc: "Новый человек апотекария Фабия Байла: универсал с дополнительными органами и сознанием стаи."
  },

  necron: NECRON_RACE_DEF
};

// Группировка рас для выпадающего списка (optgroup)
// Экзодиты разделяют общие эльдарские Черты Азуриан (те же тексты книги).
RACES.exodite.traits.push(...RACES.azuriane.traits.filter(t =>
  /^(Crystal Mind|Eldarten|Illiengau|Stranger Among Human)/.test(t.name)));

export const RACE_GROUPS = [
  { label: "Люди",           races: ["human","astartes","custodes","ogryn","ratling","beastman","replicant","yigori"] },
  { label: "Отродия",        races: ["harpy","naga","splice"] },
  { label: "Аэльдари",       races: ["azuriane","drukhari","ynnari","halfEldar","harlequin","exodite"] },
  { label: "Другие Ксеносы", races: ["squat","sslyth","necron"] }
];

// Ключи рас аэльдари (для поля «Происхождение» и пр.)
export const AELDARI_RACES = ["azuriane","drukhari","ynnari","halfEldar","harlequin","exodite"];

// Расы с доступом к Пути Силы «Древнее Мастерство» (без Друкхари, Полуэльдар и Серых Людей).
export const ANCIENT_MASTERY_RACES = ["azuriane", "ynnari", "harlequin", "exodite"];

// Ксеносы вне Империума (ветви Аэльдари + Сслит): никогда не считаются имперскими Лоялистами Книги Трона,
// даже если в actor.system.alignment технически записано "loyalist" (не-Хаос / Очки Судьбы).
export const NON_IMPERIAL_RACES = Object.freeze(["azuriane", "drukhari", "ynnari", "harlequin", "exodite", "corsair", "sslyth", "necron"]);

/** Является ли раса неимперской ксено-расой (вне Империума). */
export function isNonImperialRace(raceKey) {
  return NON_IMPERIAL_RACES.includes(String(raceKey || ""));
}

/** Истинный имперский лоялист (подпадает под правила «Книги Трона», запрет Высшего Колдовства и т.д.). */
export function isImperialLoyalist(actor) {
  const sys = actor?.system;
  if (!sys || actor?.type !== "character") return false;
  if (sys.alignment !== "loyalist") return false;
  return !isNonImperialRace(sys.race);
}

export const SUBRACES = {
  mutant:      "Мутант",
  stunted:     "Затупленный",
  afriel:      "Африэль",
  inheritor:   "Наследник",
  saintBlood:  "Кровь Святого",
  primaris:    "Примарис",
  pureSeeded:  "Чистокровный",
  pariah:      "Пария",
  discordant:  "Дискордант",
  navigator:   "Навигатор",
  eldanar:          "Эльданар",
  truebornDrukhari: "Истиннорожденный",
  mandrake:         "Мандрагора",
  wrack:            "Развалина",
  grayman:          "Серый Человек",
  slaangor:    "Слаангор",
  pestigor:    "Пестигор",
  khorngor:    "Кхорнгор",
  tzaangor:    "Тзаангор"
};

// Данные субрас Человека (стоимость в опыте + эффект). Применение — позже Мастером.
export const SUBRACE_DATA = {
  mutant: {
    label: "Мутант", cost: 500, startCor: 5,
    effect: "+5 Cor и 1 дополнительная мутация (выбор из списка). Навыки Deceive или For.Lore (Mutants) становятся дружественными.",
    traits: []
  },
  stunted: {
    archExclude: ["witch", "renegadePsyker", "loyal10", "loyal11"],
    label: "Затупленный", cost: 500,
    effect: "Трейт Blunted (1), но максимум Очков Бесчестия −1 (минимум 1). За 750/1000/1250 xp — Blunted 2/3/4 (и штраф к максимуму Бесчестия −2/−3/−4, всё ещё минимум 1). Мутации — как у Космодесантника. Не берёт архетипы с трейтом Psyker (Ведьма, Беглый Псайкер).",
    traits: [{ name: "Blunted (1) / Затупленный (1)", benefit: "Тусклая душа: защита от психосил и существ Варпа. Максимум Очков Бесчестия −1 (минимум 1).", rating: 1, hasRating: true, effects: {} }]
  },
  afriel: {
    label: "Африэль", cost: 750,
    effect: "Клон-чемпион: 2 Характеристики и 3 Навыка становятся дружественными. ГМ периодически бросает лишние проблемы; криты врагов чаще нацелены на Африэля.",
    traits: []
  },
  inheritor: {
    label: "Наследник", cost: 1000,
    effect: "Кровь Лорда Хаоса: +1 к максимуму Очков Бесчестья; видения предка (подсказки). Чудесное Спасение/Божественная Защита: бросок 2 кубика, меньший. Трейт Помазанник (5) Демон-Принца.",
    traits: []
  },
  saintBlood: {
    label: "Кровь Святого", cost: 1000, loyalOnly: true,
    effect: "Книга Трона Revised, гл. II (заменяет «Наследника» для лоялиста): +1 к максимуму Очков Судьбы (в пределах капа +2), трейт Pure Soul (1) (снижает обычную Порчу на 1 до 0, Порчу от Провала — до минимума 1). Видения святого предка во сне/медитации. Чудесное Спасение / Божественная Защита — два броска, берётся меньший. Трейт True Faith стоит 500 xp (вместо 1000), первое Чудо Веры I Круга — бесплатно.",
    traits: [
      { name: "Saint Blood / Кровь Святого", benefit: "+1 к максимуму Очков Судьбы (в пределах капа +2); при Чудесном Спасении / Божественной Защите бросает Влияние и Безумие дважды и берёт меньшее; True Faith стоит 500 xp, первое Чудо I Круга бесплатно.", hasRating: false, effects: {} },
      { name: "Pure Soul (1) / Чистая Душа (1)", benefit: "Обычная получаемая Порча уменьшается на 1 (до 0); Порча от Провала уменьшается на 1 (до минимума 1).", rating: 1, hasRating: true, effects: {} }
    ]
  },
  primaris: {
    label: "Примарис", cost: 2000, isPrimaris: true,
    effect: "Космодесантники Примарис — технологический венец развития Астартес (с самого начала, через Рубикон Примарис или еретические арканные процессы). Органы (устанавливаются между Бископеей и Гемастаменом; проверка установки Medicae−30 + For.Lore (Astartes)+0, провал — d10 урона в T; итог установки: UnS (6) и UnT (6), не +6): Витые Жилы (+1 UnS/UnT, +1 рана), Магнификат (+1 UnS/UnT, +1 рана), Велизариево Горнило (при переходе в Тяжело/Критически раненое состояние: Regeneration (+T.b) и +5×T.b на тесты Регенерации; каждый ход −2 к трейту и −10 к бонусу; обычно 1/миссию). Из-за большего размера любая обычная силовая броня кроме Mk X требует доводки как от мутации (на Терминаторскую броню и Экзо-Костюмы не влияет). Рубикон Примарис в игре: 3 комбинированных теста Medicae−50 с For.Lore (Astartes)−20 (провал убивает; успех на всех трёх превращает в Примарис и убивает — отменяется Чудесным Спасением/Божественной Защитой; крит. успех на всех трёх — без смерти). Стартовое снаряжение: любая стартовая броня заменяется на Mk X Primaris; редкость любого оружия со свойством Legion (P) на старте снижена на 1 (не складывается с Ancient Warrior); альтернативные выборы оружия для Расы, Избранного, Искателя, Хавока и Чародея.",
    traits: [
      {
        name: "Sinew Coils / Витые Жилы",
        benefit: "Сухожилия Примарис Космодесантника усиливаются дурометаллическими кабелями, которые могут сжиматься с ужасающей силой, давая дополнительную силу и устойчивость к повреждению. Даёт +1 к рейтингам Unnatural (T) и Unnatural (S) Космодесантника, а также +1 рану.\nPoor.Q: Не получает +1 рану.\nGood.Q: Даёт бонус +10 на проверки Athletics.\nBest.Q: Как и Good.Q. Даёт бонус +10 на тесты Acrobatics.",
        hasRating: false,
        effects: { charBonuses: [{ stat: "s", value: 1 }, { stat: "t", value: 1 }], woundsBonus: 1 }
      },
      {
        name: "Magnificat / Магнификат",
        benefit: "Маленькая доля размером с ноготь, которая вставляется в кору головного мозга. Магнификат выделяет гормоны, которые увеличивают функции роста организма, а также усиливают функции других имплантатов Космодесантника, особенно Бископеи и Оссмодулы. Даёт +1 к рейтингам Unnatural (T) и Unnatural (S) Космодесантника, а также +1 рану.\nPoor.Q: Не получает +1 рану.\nGood.Q: Получает +2 раны.\nBest.Q: Получает +3 раны.",
        hasRating: false,
        effects: { charBonuses: [{ stat: "s", value: 1 }, { stat: "t", value: 1 }], woundsBonus: 1 }
      },
      {
        name: "Belisarian Furnace / Велизариево Горнило",
        benefit: "Орган, который подключается к обоим сердцам Астартес и остаётся в спокойствии большую часть времени. Во время угрожающей травмы выпускает коктейль стимуляторов и регенерирующих клеток. Когда Примарис получает урон, что опускает его в Тяжело или Критически раненое состояние, Горнило активируется, давая Примарис Трейт Regeneration (+T.b) и +5×T.b на тесты прохождения Регенерации. За каждый ход после этого Трейт уменьшает своё значение на 2, а бонус уменьшается на 10. После того как бонус от органа прекращается, он входит обратно в гибернацию и начинает восстановление после того, как стрессовая ситуация пройдёт (обычно 1 раз за миссию).\nPoor.Q: Regeneration (+½T.b (окр.▲)) и +2×T.b на тесты прохождения регенерации.\nGood.Q: Даёт бонус +30 на любые тесты регенерации.\nBest.Q: Как и Good.Q. Работает пассивно, и вместо своих обычных эффектов даёт пассивно Regeneration (+5).",
        hasRating: false,
        effects: {}
      }
    ]
  },
  pureSeeded: {
    label: "Чистокровный", cost: 1500, isPureSeeded: true,
    charMods: { s: 5, t: 5, wp: 5, int: 5, inf: 5 },
    skills: "Scholastic Lore (Philosophy, Tactica Imperialis), Forbidden Lore (Horus Heresy and Long War)+10, Common Lore (Imperium)",
    talents: ["Ancient Warrior"],
    effect: "Чистокровные — древнейшие из легионеров эпохи Великого Крестового Похода, выращенные на основе первозданного, не деградировавшего геносемени, взятого напрямую от живых примархов. Все 19 канонических имплантов функционируют идеально. Характеристики: +5 S, T, W, I и Inf. Навыки: Scholastic Lore (Philosophy, Tactica Imperialis), Forbidden Lore (Horus Heresy and Long War)+10, Common Lore (Imperium). Талант: Ancient Warrior. Черты: Плоть от плоти примарха (без недостатков имплантов геносемени Легиона), Груз Веков (+20 к броскам Ментальной Травмы, +1 Тяжести при получении Ментальных Расстройств, скидка 50% на элитный архетип «Ветеран Долгой Войны»), Эхо Прошлого (тайные броски Inf МИ на охоту за головой).",
    traits: [
      {
        name: "Flesh of the Primarch's Flesh / Плоть от плоти примарха",
        benefit: "Персонаж вышел из времён, когда Астартес создавались из чистого геносемени самого примарха. Он не получает недостатков имплантов Астартес от геносемени Легиона:\n• Имперские Кулаки — Сус-ан Мембрана и Железа Бетчера работают.\n• Повелители Ночи — Оккулоб не получает штраф на зрение на ярком свету и защищает от ослепления.\n• Гвардия Ворона — Мукраноид и Железа Бетчера работают, Меланохром защищает от радиации.\n• Саламандры — Бископея не даёт −10 A, Каталептический Узел не даёт −2 к Инициативе, Оккулоб защищает от ослепления.",
        hasRating: false,
        effects: {}
      },
      {
        name: "Weight of Ages / Груз Веков",
        benefit: "Давление веков и неизгладимая травма братоубийственной войны оставили след на разуме персонажа. При броске на Ментальную Травму добавляет +20 к результату броска. Получая Ментальное Расстройство, получает его на +1 Тяжести. Позволяет брать элитный архетип «Ветеран Долгой Войны» со скидкой 50%.",
        hasRating: false,
        effects: {}
      },
      {
        name: "Echo of the Past / Эхо Прошлого",
        benefit: "Имя персонажа наверняка есть в архивах лоялистов — это может привести к охоте за его головой, стоит Империуму узнать о его присутствии. МИ время от времени совершает тайные броски Inf персонажа: при провале ничего не происходит, при успехе враждебная сила открывает охоту за головой (чем больше успехов — тем серьёзнее противник).",
        hasRating: false,
        effects: {}
      }
    ]
  },
  pariah: {
    archExclude: ["witch", "renegadePsyker", "loyal10", "loyal11"],
    label: "Пария", cost: 1500,
    effect: "Аура чернокнижия (W.b×3 м): иммунитет к психосилам/демоническим дарам; псайкеры −бPR×3; демоны −30; не имеет Порчи/Судьбы; −30 социальные (кроме запугивания), −60 к псайкерам/демонам. Не может брать Архетипы Ведьма и Псайкер.",
    traits: [{ name: "Pariah / Пария", benefit: "Аура чернокнижия (Untouchable).", hasRating: false, effects: {} }]
  },
  discordant: {
    archExclude: ["skitarii", "heretek", "loyal12"],
    label: "Дискордант", cost: 1500,
    talents: ["Enemy (Adeptus Mechanicus, Dark Mechanicum)"],
    effect: "Аура Haywire (W.b×3 м, интенсивность W.b): глушит технику; иммунитет к электромагнитным полям; бионика и импланты изнашиваются. Талант Enemy (Adeptus Mechanicus, Dark Mechanicum). Не может брать Архетипы Техножрец и Скитарий.",
    traits: [{ name: "Discordant / Дискордант", benefit: "Аура Haywire (радиус W.b×3 м, интенсивность W.b) против техники.", hasRating: false, effects: {} }]
  },
  navigator: {
    archOnly: ["apostate", "heresiarch", "pirate", "noble", "numen"],
    archAdd: ["loyal25", "loyal09", "loyal13", "loyal14"],
    label: "Навигатор", cost: 750,
    skills: "Navigation (Warp), Psyniscience",
    talents: ["Lodesman"],
    navigatorPowers: ["The Lidless Stare / Немигающий взор"],
    effect: "Навигатор (Книга Пустоты, с. 153) получает Navigator's Gene, Navigation (Warp) +0, Psyniscience +0, талант Lodesman и силу «Немигающий взор». Архетипы по книге — Отступник, Демонолог, Пират, Благородный и Нумен. В старом перечне системы сохранён Ересиарх. Для лоялистов также доступны Аристократ, Аколит Инквизиции, Адепт Администратума и Пустотник.",
    traits: [{ name: "Navigator's Gene / Ген Навигатора",
      benefit: "Считается псайкером для направленных на них эффектов. Не может получить черту Psyker, кроме даров Богов с разрешения МИ. Не получает Порчу от Феноменов. Использует силы, таланты и таблицу мутаций навигаторов. Допустимо колдовство, не требующее психического дара.",
      hasRating: false, effects: {} }]
  },

  // ── Субрасы Аэльдари ──
  eldanar: {
    label: "Эльданар", cost: 2500, parent: "azuriane",
    fateMod: 1, infBestOf: 3, charChoice: "+2 к трём на выбор",
    effect: "Потомок Эльданеша. +3 ко всем характеристикам и ещё +2 к трём на выбор; +5 Inf (Inf бросается трижды, берётся лучший); +1 к максимуму Очков Судьбы. 3 Характеристики и 6 Навыков на выбор всегда дружественны. Не получает доп. Порчу от расы, Путей и иных источников. Чует эльдарские артефакты и руины — но и могущественные существа легко находят его.",
    charMods: { ws: 3, bs: 3, s: 3, t: 3, ag: 3, int: 3, per: 3, wp: 3, fel: 3, inf: 5 },
    traits: [{ name: "Blood of Eldanesh / Кровь Эльданеша",
      benefit: "+1 к максимуму Очков Судьбы. 3 Характеристики и 6 Навыков на выбор всегда дружественны; ещё +2 к трём Характеристикам на выбор. Не получает дополнительную Порчу от расы, Путей и иных источников. Естественное чутьё на эльдарские артефакты и руины.", effects: {} }]
  },
  grayman: {
    label: "Серый Человек", cost: 0, parent: "halfEldar",
    bonusRolls: 2, bonusPoints: 7, charShift: 1,
    isPsyker: true, psyRating: 1, psyClass: "bound",
    innatePowers: ["Blur", "Compel", "Deja Vu", "Invisibility"],
    innatePowersBprBonus: 1,
    removesTraits: ["Cresldarten", "Ishnivelehar", "Speak Not Unto The Alien"],
    effect: "Неудачный эксперимент эльдар, осевший на Некромунде. Характеристики и генерация Асуриани (2 броска / 7 очков / смещение 1) вместо полуэльдарских, архетипы — людские. Теряет трейты Полуэльдара, оставляя только Oteshii: доп. Реакция, телепатия, Nimble (10), Fearless, Связанный псайкер (PR 1), врождённые психосилы Blur/Compel/Deja Vu/Invisibility (+1 бPR), камуфляж (+10 Stealth, врагам −20 Awareness и −10 атаки); крайне миролюбивы.",
    charMods: { ws: 5, bs: 5, ag: 5, int: 10, per: 5, wp: 5, fel: 5 },
    archOnlyRace: "human",
    talents: ["Fearless"],
    traits: [
      { name: "Oteshii / Серые Люди",
        benefit: "Доп. Реакция. Телепатия через «Мысленную Связь» без серьёзных ограничений, PR для неё +3 (+1 за каждый Inf.b). Psyniscience с ½ штрафов (Mastery → Warp Sight). +4 к Инициативе, бросает её трижды; избегает атак Орды/«Троек» как одиночных (при Размере 2+ — лишь +4 Инициативы). Без физических мутаций; Cor считается как Безумие (бонусы снижения Cor работают и против Безумия). Талант Fearless; трейт Nimble (10). Околобессмертен по возрасту. Ветки «Скорость», «Внимательность», «Избегание» всегда дружественны. Камуфляж: в ярком свету +10 к Stealth, врагам −20 к Awareness и −10 на атаки по нему (в тусклом ×2, во тьме ×3; в ярости дополнительно +5 к бонусу и −5 к штрафам). Врождённые психосилы Blur, Compel, Deja Vu, Invisibility (+1 к бPR для них; в ярости — без штрафов и ограничений). Миролюбие: не впадает в ярость, пока не атакован первым (при атаке первым — свободное действие на вход в ярость); прощает оскорбления; начать бой — тест W−20. Всегда Связанный псайкер (только божественное вмешательство может изменить).", effects: { initMod: 4 } },
      { name: "Psyker / Псайкер", benefit: "PR 1, Связанный (всегда Связанный; только божественное вмешательство может изменить). Врождённые психосилы: Blur, Compel, Deja Vu, Invisibility (+1 к бPR для них).", rating: 1, hasRating: true, effects: {} },
      { name: "Nimble (10) / Проворный (10)", benefit: "Атакующим по нему −A.b к попаданию.", rating: 10, hasRating: true, effects: {} }
    ]
  },

  // ── Субрасы Зверолюда (посвящённые Богам Хаоса) ─────────────────────────
  slaangor: {
    label: "Слаангор", cost: 750, god: "Слаанеш", parent: "beastman",
    removesTraits: ["Digitigrade"],
    effect: "Не может потерять покровительство Слаанеш. +5 A, +5 P, Трейт Digitigrade (3). За полное действие и Очко Бесчестия превращает руку в Клешню (Deadly Natural Weapons) до конца боя/сцены. Искушение наслаждением — тест W+10. Открывает доступ к Таланту 3-го ур. Slaangor Fiendblood (приобретается за XP).",
    charMods: { ag: 5, per: 5 },
    traits: [
      { name:"Digitigrade (3) / Двусоставный (3)", benefit:"Двусоставные ноги: +3 к SPD (авто).", rating:3, hasRating:true, effects: { speedMod: 3 } },
      { name:"Gift of Excess / Дар Излишеств", benefit:"За полное действие и Очко Бесчестия превращает одну руку в Клешню (Pincer Claw: Хв 1р, Когти.Р 0-4, 1d10+2 R, Extreme (8), Razor Sharp, Reinforced, Tearing — как Deadly Natural Weapons); обратно — полное действие бесплатно, в конце боя/сцены сама. Если действие обещает немедленное наслаждение, ГМ может потребовать тест W+10 — иначе выполняет его." }
    ]
  },
  pestigor: {
    label: "Пестигор", cost: 750, god: "Нургл", parent: "beastman",
    effect: "Не может потерять покровительство Нургла. +5 T, +5 I, Трейт Toxic (1). За полное действие и Очко Бесчестия — Sturdy и Stuff of Nightmares до конца боя/сцены. Лень — тест W+10. Открывает доступ к Таланту 3-го ур. Pestigor Mourner (приобретается за XP).",
    charMods: { t: 5, int: 5 },
    traits: [
      { name:"Toxic (1) / Токсичный (1)", benefit:"Естественное оружие Toxic (1).", rating:1, hasRating:true },
      { name:"Gift of Decay / Дар Тлена", benefit:"За полное действие и Очко Бесчестия получает Трейты Sturdy и Stuff of Nightmares до конца боя или сцены. Если действие не критически необходимо, ГМ может потребовать тест W+10 — иначе ленится (но присоединяется, если инициативу проявят соратники)." }
    ]
  },
  khorngor: {
    label: "Кхорнгор", cost: 750, god: "Кхорн", parent: "beastman",
    effect: "Не может потерять покровительство Кхорна. +5 WS, +5 S, Трейт Brutal Charge (2), Талант Frenzy. За свободное действие и Очко Бесчестия — Natural Weapons становятся Deadly и Brutal Charge (+2) до конца боя/сцены. Урон/оскорбления/угрозы — тест W+10 или Ярость. Открывает доступ к Таланту 3-го ур. Khorngor Butcher (приобретается за XP).",
    charMods: { ws: 5, s: 5 },
    talents: ["Frenzy"],
    traits: [
      { name:"Brutal Charge (2) / Брутальный Натиск (2)", benefit:"+2 урона при Натиске.", rating:2, hasRating:true },
      { name:"Gift of Wrath / Дар Гнева", benefit:"За свободное действие и Очко Бесчестия до конца боя или сцены все Natural Weapons становятся Deadly Natural Weapons, а Brutal Charge получает +2. Получая урон, оскорбления или угрозы, проходит тест W+10 или впадает в Ярость (может провалить намеренно)." }
    ]
  },
  tzaangor: {
    label: "Тзаангор", cost: 750, god: "Тзинч", parent: "beastman",
    effect: "+5 I, +5 F; не может потерять покровительство Тзинча. Теряет Natural Weapons (Рога/Когти), Aversion to Order и Stepchildren of the Gods. Открывает доступ к Таланту 3-го ур. Tzaangor Enlightened (приобретается за XP).",
    charMods: { int: 5, fel: 5 },
    removesTraits: ["Natural Weapons", "Aversion to Order", "Stepchildren of the Gods"],
    traits: []
  },

  // ── Субрасы Друкхари ──
  truebornDrukhari: {
    archAdd: ["drCourtier"],
    label: "Истиннорождённый", cost: 1500, parent: "drukhari",
    gpBonus: 3, bonusRollsAdd: 2, bonusPoints: 11, infBestOf: 2,
    effect: "Рождён естественным путём. Таланты «Пилот» и «Всадник» +1 враждебнее; «Социальное» +1 дружественнее; Charm/Deceive/Scrutiny +1 дружественнее; Stealth/Survival +1 враждебнее. Талант Paranoia или Lightning Reflexes; Kabalite Weapon Training; +3 Очка Снаряжения; +6 модификаций стартового снаряжения (до R2); дважды бросок на Влияние (выбор большего); +2 броска характеристик или 11 Бонусных Очков. Доступ к архетипу Придворный.",
    talents: ["Paranoia или Lightning Reflexes", "Kabalite Weapon Training"],
    traits: []
  },
  mandrake: {
    archOnly: ["drAssassin", "drOutcast", "drPitFighter"],
    label: "Мандрагора", cost: 2000, parent: "drukhari",
    effect: "Дитя теневого царства Элиндрах. +5 S/T, −10 I/F. Stealth → +10. Теряет талант Jaded. Таланты Disturbing Voice, Fearless, Unarmed Warrior. Стартовое снаряжение (кроме снаряжения/инструментов) → Glimmersteel Blade (Good.Q) и Xenohide Tunic. Архетипы: Убийца, Неприкаянный, Боец Ямы.",
    charMods: { s: 5, t: 5, int: -10, fel: -10 },
    skills: ["Stealth+10"],
    removesTalents: ["Jaded"],
    gear: ["Glimmersteel Blade (Good.Q)", "Xenohide Tunic"],
    replacesBaseGear: true,
    talents: ["Disturbing Voice", "Fearless", "Unarmed Warrior"],
    traits: [
      { name: "Unnatural Strength (4) / Сверхъест. Сила (4)", benefit: "+4 к Бонусу Силы.", rating: 4, hasRating: true, effects: { charBonusStat: "s", charBonusValue: 4 } },
      { name: "Unnatural Toughness (2) / Сверхъест. Стойкость (2)", benefit: "+2 к Бонусу Стойкости.", rating: 2, hasRating: true, effects: { charBonusStat: "t", charBonusValue: 2 } },
      { name: "Daemonic (3) / Демонический (3)", benefit: "Поглощение варп-урона +3 к T.b (от теневого измерения, не Варпа; обходится Force/Sanctified/Warp Weapon).", rating: 3, hasRating: true, effects: { charBonusStat: "t", charBonusValue: 3 } },
      { name: "Phase / Фаза", benefit: "Может входить в фазовое состояние (взаимодействует с миром только во Тьме; высокотех. снаряжение пропадает в тенях и возвращается Poor.Q).", effects: {} },
      { name: "Drasii / Житель Тьмы",
        benefit: "Игнорирует страх (включая сверхъест. ужас) и свойства Daemonic/Daemonic Presence/From Beyond/Stuff of Nightmares врагов. Видит сквозь любую тьму. Аура холода 16 м. +2 Боли при усталости/уроне Холодом цели рядом (1/раунд за цель). Не может иметь миньонов-зверей не из Элиндраха или не лоботомированных. Бонусы от татуировок теряются под Sealed-бронёй / бронёй с AP во всех частях или >4 AP. В Слабом Свете/Тьме +20 и Преимущество на Уворот/Скрытность; успешное избегание во тьме/слабом свете даёт Incorporeal до начала хода. Может входить в теневое измерение (телепорт до 500 м между тёмными точками; выход — Незримая атака, гаснут обычные источники света в W.b м; лечение 1 рана / 10 мин в теневом измерении). Автопровал соц. тестов с чужаками без Linguistics+10 или Charm+20; с друкхари +10 F, с мандрагорами +30 F. Иммунитет к холоду/вакууму, +30 vs среда. Убийство: −1 усталость, +1 рана и заряд «Губительное Пламя» (Doomfire: Пистолет, 20м, S/3/–, 1d10+6 E, Pen 4, Corrosive (1d5), Crippling (4), Shocking; 1 заряд в начале битвы, до W.b зарядов; не создаёт новое пламя; при Crippling цель проходит T+0 в начале хода или +1 усталость). Должен убивать оружием из Мерцающей Стали раз в 36 дней.", effects: {} }
    ]
  },
  wrack: {
    archOnly: ["drAssassin", "drAlchemist", "drOutcast", "drPitFighter", "drFreebooter", "drKabalite"],
    label: "Развалина", cost: 2000, parent: "drukhari",
    note: "Можно улучшить один трейт за 3 очка снаряжения",
    effect: "Гемаколит, хирургически перестроенный Гемункулами. +5 S/T. Таланты Ambidextrous, Bulging Biceps, Resistance (Cold, Heat), Unarmed Warrior. Архетипы: Убийца, Алхимик, Неприкаянный, Боец Ямы, Вольный Стрелок, Кабалит. Элитный архетип Гемункул вдвое дешевле. Можно улучшить один трейт за 3 очка снаряжения.",
    charMods: { s: 5, t: 5 },
    talents: ["Ambidextrous", "Bulging Biceps", "Resistance (Cold, Heat)", "Unarmed Warrior"],
    traits: [
      { name: "Unnatural Strength (2) / Сверхъест. Сила (2)", benefit: "+2 к Бонусу Силы.", rating: 2, hasRating: true, effects: { charBonusStat: "s", charBonusValue: 2 } },
      { name: "Unnatural Toughness (2) / Сверхъест. Стойкость (2)", benefit: "+2 к Бонусу Стойкости.", rating: 2, hasRating: true, effects: { charBonusStat: "t", charBonusValue: 2 } },
      { name: "Machine (2) / Машина (2)", benefit: "+2 AP естественной брони; но иммунен к Haywire и лечится ремонтом и медикаментами.", rating: 2, hasRating: true, effects: { armourAll: 2, machine: 2 } },
      { name: "Toxic (2) / Токсичный (2)", benefit: "Интегрированное рукопашное оружие (природное) получает Toxic (2).", rating: 2, hasRating: true, effects: {} },
      { name: "Wrack’s Body / Тело Развалины",
        stacksNaturalArmourWithMachine: true,
        benefit: "Не носит немодифицированную броню (но Size 0). Best.Q Инъекторы в руках; постоянно имеет Best.Q Аптечку, Good.Q Комби-Инструмент, Следовательский Набор и Пыточные Инструменты. Сам ставит импланты/кибернетику за минуту. Соединяет (складывает) броню от Machine и Natural Armour. При потере сознания/гибели создаёт наивысшее число Очков Боли (удовлетворяет условия талантов на доп. Очки Боли). Элитный архетип Гемункул вдвое дешевле. Черты можно улучшать за 3 ОС при создании или у Гемункула (услуга R3): Machine (2→4), Multiple Arms (2→4), Natural Armour (0→4), Toxic (2→4), Unnatural S (2→4), Unnatural T (2→4), Size (0→1 и +7 Ран).", effects: {} }
    ]
  }
};
