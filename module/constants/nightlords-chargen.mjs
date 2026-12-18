// Liber Noctis (Revised) — архетипы, слуги и Происхождения для мастера создания (гл. III).
export const NL_CHARGEN = {
 "archetypes": {
  "nl01": {
   "name": "Брат Когтя",
   "race": "astartes",
   "group": "Повелители Ночи — Архетипы Легиона",
   "legion": "VIII",
   "wounds": "16+1d5",
   "charBonus": {},
   "skills": "Intimidate+10, Stealth или Awareness, Parry или Dodge, Interrogate",
   "talents": "Bolter Drill или Hip Shooting, Double Team или Swift Attack, Takedown или Disarm",
   "gear": "L. Chain Weapon (до R1), L. Bolt Pistol (если расовым взят болтер) или L. Bolter (если взят пистолет), Вокс-Визгун (глава VII)",
   "trait": {
    "name": "Узы Когтя",
    "benefit": "Пока в Командном Присутствии (или в 10 м, если командира нет) сражается другой брат его Когтя, персонаж получает +10 к рукопашным и стрелковым атакам по цели, которую тот уже атаковал с начала текущего Раунда (в ближнем бою не складывается с численным перевесом выше +30). Гибель брата Когтя даёт ему Hatred к убийце до конца кампании."
   },
   "desc": "Коготь — отряд из пяти-десяти братьев, связанных кровью и ночами охоты. Брат Когтя — основа Легиона: он стреляет, режет и гонит добычу на клинки соратников с холодной уверенностью.",
   "img": "systems/warhammer-dbc/assets/chargen-art/arch-nl-claw.webp",
   "source": "Liber Noctis, гл. III"
  },
  "nl02": {
   "name": "Ночной Раптор",
   "race": "astartes",
   "group": "Повелители Ночи — Архетипы Легиона",
   "legion": "VIII",
   "wounds": "15+1d5",
   "charBonus": {},
   "skills": "Operate (Aeronautica)+10, Acrobatics или Dodge, Intimidate или Stealth",
   "talents": "Raptor (корбук, стр. 71), Berserk Charge или Swift Attack, Hard Target или Leap Up",
   "gear": "2×L. Chain Weapon (до R1) или L. Chain Weapon (до R1, Good.Q) и L. Bolt Pistol, Прыжковый Ранец «Ночной Крик» (глава VII), 2×Глушитель Света (глава VII) или 4×L. Frag Grenades",
   "trait": {
    "name": "Падение из Тьмы",
    "benefit": "Натиск в полёте с высоты 3+ м либо из тьмы/укрытия заставляет врагов без Fearless в 5 м от точки приземления пройти тест Страха (1) (1 раз за сцену на цель). Если главная цель не обнаружила Раптора до Натиска, её нельзя Избегать, а Раптор получает +30 к попаданию этим Натиском (в 1-м Раунде боя цель также Застанута Врасплох, корбук стр. 32)."
   },
   "desc": "Штурмовик прыжковых крыльев Легиона. Он падает с тёмных крыш под рёв вокс-визгунов в соплах ранца задолго до того, как варп скрутит его кости.",
   "img": "systems/warhammer-dbc/assets/chargen-art/arch-nl-raptor.webp",
   "source": "Liber Noctis, гл. III"
  },
  "nl03": {
   "name": "Ночной Охотник",
   "race": "astartes",
   "group": "Повелители Ночи — Архетипы Легиона",
   "legion": "VIII",
   "wounds": "15+1d5",
   "charBonus": {},
   "skills": "Stealth+10, Awareness или Survival+10, Security или Scrutiny",
   "talents": "Marksman или Deadeye Shot, Unremarkable или Hard Target, Blind Fighting или Catfall",
   "gear": "Болтер «Полночь» (глава VII) или L. Stalker Bolter или Long-Las (Best.Q), Cameleoline Cloak, Auspex; может заменить расовую Силовую Броню на Scout Carapace (Best.Q) (корбук, стр. 229)",
   "trait": {
    "name": "Список Обречённых",
    "benefit": "Перед боем (наблюдая врага или по разведданным) Охотник отмечает до ½ P.b (окр. ▲) целей (до P.b, если враг выслежен «Охотой», глава IV). Атаки по ним из укрытия, скрытности или темноты получают +10 к попаданию и +2 Dmg. Убийство отмеченной цели вызывает тест Страха (1) (таблица Шока при провале) у её подчинённых без Fearless в 15 м, видевших казнь."
   },
   "desc": "Разведчик и снайпер Когтя. Он месяцами живёт в тенях чужого мира, изучает маршруты офицеров и решает, кто умрёт первым, чтобы остальные сломались.",
   "img": "systems/warhammer-dbc/assets/chargen-art/arch-nl-hunter.webp",
   "source": "Liber Noctis, гл. III"
  },
  "nl04": {
   "name": "Мучитель",
   "race": "astartes",
   "group": "Повелители Ночи — Архетипы Легиона",
   "legion": "VIII",
   "wounds": "15+1d5",
   "charBonus": {},
   "skills": "Interrogate+10, Intimidate или Scrutiny+10, Medicae, Forbidden Lore (любое 1)",
   "talents": "Cold Hearted, Disturbing Voice, Frontline Medic или Unshakeable Will",
   "gear": "L. Chainglaive (корбук, стр. 209, R1) или Neural Whip (корбук, стр. 210), Пыточный Набор (глава VII), Вокс-Визгун (глава VII)",
   "trait": {
    "name": "Голос Боли",
    "benefit": "Раз за сцену, транслируя допрос живого пленника по вражескому воксу (1 минута вне боя или Полное действие в бою при наличии пленника и Вокс-Визгуна), Мучитель даёт +1 Ужас сцены (как «Вокс-визг», глава IV, без теста) и заставляет всех врагов без Fearless на этой частоте пройти тест Страха (1) (1 раз за сцену на цель). Успешный допрос даёт ГМ-сведения об отряде и +10 к Intimidate против его сослуживцев до конца сцены."
   },
   "desc": "Палач и допросчик Когтя. Он знает, сколько боли выдержит смертный, а сколько — Астартес, и превращает страдания пленников в оружие против их союзников.",
   "img": "systems/warhammer-dbc/assets/chargen-art/arch-nl-torturer.webp",
   "source": "Liber Noctis, гл. III"
  },
  "nl05": {
   "name": "Палубный Серв",
   "race": "human",
   "group": "Повелители Ночи — Слуги Легиона",
   "wounds": "10+1d5",
   "charBonus": {
    "t": 5,
    "ag": 2
   },
   "skills": "Stealth+10, Survival+10, Awareness, Dodge, Parry, Tech-Use, Security, Operate (Voidship), Athletics, Trade (Voidfarer), Common Lore (Tech), Sleight of Hand или Acrobatics",
   "talents": "Jaded, Light Sleeper, Quick Draw, Weapon Training (Primary, SP, Las), Melee Training (любое 1), Catfall или Resistance (Cold), Blind Fighting или Technical Knock, Unremarkable или Double Team, Drop and Roll или Hunker Down",
   "gear": "Vox-Legi Shotgun или Autogun (Good.Q), Autopistol (Best.Q), Combat Knife (Best.Q) или Chain Weapon (до R1), 3 Модификации оружия (до R2), Xeno Mesh или Light Carapace, Photo-Visor (Good.Q), Combi-Tool (Good.Q), Stummer или Mag-Boots, фонарь с красным светофильтром",
   "trait": {
    "name": "Знаток Палуб",
    "benefit": "На корабле, станции или в улье серв никогда не теряется и не бывает Застанут Врасплох во тьме или полутьме; его Stealth и Security в технических отсеках получают +10. Раз за сессию за Очко Бесчестия он находит тайный проход, шахту или люк, ведущий в нужный отсек, даже если его нет на схемах."
   },
   "desc": "Рождённый во тьме нижних палуб, он знает корабль лучше машинного духа: каждый вентиляционный короб, мёртвый отсек и слепую зону ауспекса.",
   "img": "systems/warhammer-dbc/assets/chargen-art/arch-nl-armourer.webp",
   "source": "Liber Noctis, гл. III"
  },
  "nl06": {
   "name": "Глашатай Ужаса",
   "race": "human",
   "group": "Повелители Ночи — Слуги Легиона",
   "wounds": "9+1d5",
   "charBonus": {
    "fel": 5,
    "wp": 2
   },
   "skills": "Intimidate+10, Deceive+10, Charm, Command, Interrogate, Scrutiny, Inquiry, Awareness, Tech-Use, Dodge или Parry, Linguistics (High Gothic), Common Lore (Imperium)",
   "talents": "Air of Authority, Disturbing Voice, Jaded, Unshakeable Will, Total Recall, Weapon Training (Las, Primary, SP), Clues From the Crowd или Mimic, Radiant Presence или Inspire Wrath, Cover Up (на 5 Inf без траты Inf) или Minion (Низший, Человек)",
   "gear": "Laspistol (Best.Q) или Blast Pistol, Chain Weapon (до R1, Good.Q) или Shock Weapon, Mesh Armour (Good.Q) или Light Carapace, Loud Hailer (Best.Q), Vox Caster (Good.Q), Photo-Visor, Torture Tools (Good.Q) или Disguise Kit (Good.Q)",
   "trait": {
    "name": "Вестник Ночи",
    "benefit": "Создаёт Ужас сцены (глава IV) Знаком Ночи и Вокс-визгом наравне с Повелителями Ночи (+2 Успеха при успехе, как «Тактика Террора»). Раз за сцену за Очко Бесчестия и тест Intimidate+0 (или Deceive+0) объявляет ультиматум: одна вражеская Орда смертных без Fearless, From Beyond и Mindless, слышащая его, теряет 1d5 + ½ Успехов (окр.▼) Магнитуды дезертирами ещё до боя."
   },
   "desc": "Голос хозяев в мире смертных. Он зачитывает приговоры на площадях, врезается в вокс-сети гарнизонов и сеет панику до высадки Когтей.",
   "img": "systems/warhammer-dbc/assets/chargen-art/arch-nl-prophet.webp",
   "source": "Liber Noctis, гл. III"
  },
  "nl07": {
   "name": "Нострамский Головорез",
   "race": "human",
   "group": "Повелители Ночи — Слуги Легиона",
   "wounds": "11+1d5",
   "charBonus": {
    "ws": 5,
    "ag": 2
   },
   "skills": "Parry+10, Stealth+10, Dodge+10, Awareness, Athletics, Acrobatics, Intimidate, Sleight of Hand, Security или Survival, Interrogate или Scrutiny",
   "talents": "Ambidextrous, Double Team, Quick Draw, Unarmed Warrior, Jaded, Two Weapon Wielder (Melee), Melee Training (любые 2), Weapon Training (Primary, Chain, SP), Blind Fighting или Street Fighting, Disarm или Takedown, Catfall или Knife Fighter",
   "gear": "Chain Weapon (до R1, Good.Q) или 2×Combat Knife (Best.Q, +Mono) или Тесак Мясника (глава VII), Autopistol (Best.Q) или Bolt Revolver, 4 Модификации оружия (до R2), Xeno Mesh или Tempestus Carapace, трофейный шлем с Photo-Visor (Good.Q) и черепом (+10 Intimidate, снимает штрафы тьмы), 2×Smoke Grenades или 1×Глушитель Света",
   "trait": {
    "name": "Кровь Квинтуса",
    "benefit": "В полутьме и тьме рукопашные атаки головореза по Застанутым Врасплох, Подавленным, Оглушённым или провалившим тест Страха целям наносят +1d5 урона (1 раз в Раунд на цель). Пока его хозяин из Повелителей Ночи в поле зрения, он получает +10 к тестам Страха, Шока и Подавления: гнев хозяина страшнее врага."
   },
   "desc": "Наследник банд Нострамо-Квинтус, выросший на кораблях Легиона. Он бьёт в спину из темноты и мечтает однажды стать одним из тех, кому служит.",
   "img": "systems/warhammer-dbc/assets/chargen-art/arch-nl-champion.webp",
   "source": "Liber Noctis, гл. III"
  },
  "nl08": {
   "name": "Летописец Приговоров",
   "race": "human",
   "group": "Повелители Ночи — Слуги Легиона",
   "wounds": "9+1d5",
   "charBonus": {
    "int": 5,
    "per": 2
   },
   "skills": "Scrutiny+10, Logic+10, Awareness, Inquiry, Scholastic Lore (любые 3), Forbidden Lore (Horus Heresy and Long War, любые 2), Linguistics (High Gothic), Tech-Use, Dodge или Parry, Deceive или Stealth",
   "talents": "Total Recall, Unremarkable, Light Sleeper, Jaded, Weapon Training (Las, Primary, SP), Foresight или Wisdom of the Ancients, Clues From the Crowd или Orthoproxy, Rite Puzzler или Polyglot, Unshakeable Will или Minion (Низший, Человек)",
   "gear": "Laspistol (Best.Q) или Needler Pistol, Combat Knife (Good.Q) или Shock Weapon, Mesh Armour (Good.Q), Cogitator (Best.Q), Pict-Recorder (Best.Q), Auspex или Photo-Visor, Vox Caster, костяные чернильные приборы",
   "trait": {
    "name": "Свидетель Казни",
    "benefit": "Когда Повелитель Ночи в его присутствии исполняет Приговор (глава IV), а летописец фиксирует расправу, сцена получает ещё +1 Ужас (в пределах 0–10). Раз за сессию за Очко Бесчестия и тест Logic+0 (или Inquiry+0) летописец поднимает из записей слабость названной цели: ГМ раскрывает её страх, тайну или уязвимость, а первый тест атаки или Intimidate Когтя по ней в следующей сцене получает +10."
   },
   "desc": "Писец, записывающий каждое преступление жертвы и каждую казнь: приговор, который никто не запомнил, ничему не учит.",
   "img": "systems/warhammer-dbc/assets/chargen-art/arch-nl-prophet.webp",
   "source": "Liber Noctis, гл. III"
  },
  "nl09": {
   "name": "Арбитр-Отступник",
   "race": "human",
   "group": "Повелители Ночи — Слуги Легиона",
   "wounds": "11+1d5",
   "charBonus": {
    "t": 5,
    "per": 2
   },
   "skills": "Awareness+10, Inquiry+10, Interrogate+10, Intimidate+10, Scrutiny+10, Dodge, Parry, Athletics, Operate (Surface), Common Lore (Adeptus Arbites)+10, Scholastic Lore (Judgement)+10, Security или Stealth",
   "talents": "Jaded, Takedown, Quick Draw, Weapon Training (Shock, Solid Projectile, Primary, любые 1), Melee Training (Булава), Hunker Down или Double Team, Disarm или Street Fighting, Paranoia или Light Sleeper, Stare of the Law или Shield Drill или Shock Expert (Книга Трона, глава IV), Hard Target или Iron Jaw",
   "gear": "Vox-Legi Shotgun (Good.Q, корбук, стр. 173) и 2 магазина спецпатронов (до R1), Shock Maul (Good.Q, корбук, стр. 210), Shock Shield или Lock Shield (корбук, стр. 215–216), 3 модификации оружия (до R2), перекрашенный Arbites Carapace (Good.Q, корбук, стр. 229) с 2 модификациями (до R2), 2 пары силовых наручников, 2×Stun или Choke Grenade, треснувший Значок Арбитра, Vox-Bead",
   "trait": {
    "name": "Закон Ночи",
    "benefit": "Бывший Арбитр меняет Ордер участка на Приговор VIII Легиона (глава IV): +10 к Intimidate, Interrogate и Scrutiny против граждан Империума и представителей властей (+20, если на цель вынесен Приговор Когтя). Раз в Раунд успешное Парирование щитом или попадание Шоковым оружием накладывает −10 к следующему тесту Избегания цели либо T против Оглушения; за 1 Очко Бесчестия при попадании автоматически Оглушает цель Размером 0–1 на 1 Раунд без теста (Размер 2+ проходит T−20). Знает протоколы и частоты участков Арбитрес (+10 к взлому систем безопасности улья и отключению света для Ужаса сцены)."
   },
   "desc": "Бывший судья Адептус Арбитрес, который увидел, что Лекс Империалис защищает лишь сильных, — и принял закон Ночного Призрака: страх без исключений и казнь без апелляции.",
   "img": "p-rogue-arbiter.webp",
   "source": "Liber Noctis, гл. III"
  },
  "nl10": {
   "name": "Оружейник Когтя",
   "race": "human",
   "group": "Повелители Ночи — Слуги Легиона",
   "wounds": "10+1d5",
   "charBonus": {
    "int": 5,
    "ag": 2
   },
   "skills": "Tech-Use+10, Trade (Armourer)+10, Operate (Aeronautica)+10, Awareness, Dodge, Security, Scrutiny, Common Lore (Tech, Imperial Navy), Forbidden Lore (Adeptus Astartes), Stealth или Sleight of Hand",
   "talents": "Weapon-Tech, Technical Knock, Quick Draw, Jaded, Weapon Training (Las, SP, Primary), Ace Operator (Thunderhawk) или Hotshot Pilot, Armour-Monger или Push the Limit, Light Sleeper или Paranoia, Sound Constitution",
   "gear": "Laspistol (Best.Q) или Autopistol (Best.Q) с 2 модификациями (до R2), тяжёлый ключ оружейника (Club, Good.Q, +Mono) или Combat Knife, Mesh Armour (Good.Q) или лётный панцирь-комбинезон (AP 4, торс/руки/ноги), набор инструментов Астартес (Combi-Tool Good.Q, Multikey, Auspex), лётный шлем с Photo-Visor и Vox-Bead",
   "trait": {
    "name": "Руки Кузницы и Штурвала",
    "benefit": "Вдвое быстрее ремонтирует силовую броню и оружие Повелителей Ночи без святилища Механикум; раз за сессию тест Tech-Use+0 за 10 минут снимает заклинивание или возвращает 1 AP повреждённой броне союзного Астартес. При пилотировании десантного челнока или Громового Ястреба Когтя под огнём и в тёмных секторах получает +10 к Operate (Aeronautica) и может раз за сцену успокоить каприз Духа Машины корабля (глава VIII) тестом Tech-Use+0."
   },
   "desc": "Тот, без кого древняя броня Mk V рассыпалась бы в прах, а Громовой Ястреб не оторвался от палубы. Повелители Ночи не кланяются Механикум — они куют и летают руками своих рабов.",
   "img": "h-septimus.webp",
   "source": "Liber Noctis, гл. III"
  }
 },
 "servant": {
  "skills": "Linguistics (Nostraman)+0, Common Lore (Underworld — тёмные палубы)+0",
  "traits": [
   {
    "name": "Отмеченный Ночью",
    "benefit": "хозяин из Повелителей Ночи может забрать его жизнь в любой момент, и все об этом знают. Персонаж получает +10 к тестам Страха перед Повелителями Ночи и +10 к Intimidate против обычных смертных при открытой символике Легиона, но −10 к Charm с имперцами, опознавшими его печать."
   },
   {
    "name": "Защита Когтя",
    "benefit": "Слуга, доказавший ценность Когтю, находится под его правом собственности — чужак, тронувший его без разрешения господ, становится их добычей."
   }
  ]
 },
 "origins": [
  {
   "roll": "1-2",
   "name": "Терранец",
   "text": "Один из первых сынов, набранных ещё на Терре до прихода Кёрза. +5 W; Scholastic Lore (Tactica Imperialis)+0 (или +10, если уже изучен). Нострамцы чуждаются ветеранов Терры: −10 к Charm и Command с уроженцами Нострамо.",
   "charValue": {
    "wp": 5
   }
  },
  {
   "roll": "3-5",
   "name": "Нострамец Улья",
   "text": "Вырос на улицах Нострамо-Квинтус, среди банд и казней. +5 A; Stealth+0 и Intimidate+0 (либо +10 к одному из них, если оба уже получены от архетипа). −5 к Charm вне преступного мира и банд Легиона.",
   "charValue": {
    "ag": 5
   }
  },
  {
   "roll": "6",
   "name": "Шахтёрская Глубь",
   "text": "Рос в адамантиевых забоях, где свет был роскошью. +5 T; Common Lore (Industrial Worlds — шахты Нострамо)+0; Талант Die Hard (корбук, стр. 66).",
   "charValue": {
    "t": 5
   }
  },
  {
   "roll": "7",
   "name": "Похищенный",
   "text": "Набран после гибели Нострамо: Легион вырвал его ребёнком из чужого мира. +5 P; Survival+10; Hatred к выбранной имперской фракции (по согласованию с ГМом), но −5 к W при столкновении с родным миром или культурой.",
   "charValue": {
    "per": 5
   }
  },
  {
   "roll": "8",
   "name": "Рождённый в Пустоте",
   "text": "Вырос на кораблях Легиона после Ереси. +3 A, +3 I; Operate (Voidship)+10; не страдает от невесомости и космической болезни.",
   "charValue": {
    "ag": 3,
    "int": 3
   }
  },
  {
   "roll": "9",
   "name": "Пробуждённый",
   "text": "Спал в стазисе тысячи лет и проснулся в чужой эпохе. +5 WS; Forbidden Lore (Horus Heresy and Long War)+10 (повышает расовый навык на ступень); −10 к Common Lore о современном Империуме.",
   "charValue": {
    "ws": 5
   }
  },
  {
   "roll": "10",
   "name": "Сын Тсагуальсы",
   "text": "Видел гибель отца или вырос в тени крепости, где она случилась. +3 W, +3 P; может взять Талант Prophetic Vision (корбук, стр. 490) за опыт в ходе кампании, а не только при создании персонажа.",
   "charValue": {
    "wp": 3,
    "per": 3
   }
  }
 ],
 "cloaked": {
  "trait": "пока он не прошёл Кровавое Крещение, сыны Нострамо по крови смотрят на него как на чужака — −10 к его Charm и Command с ними, и в Когте он говорит последним.",
  "baptism": "Приёмный Сын становится своим, когда исполняет первый Приговор (глава IV) на глазах у своего Когтя — или казнит бывшего брата из прежнего Легиона либо Ордена. После Крещения штраф трейта к Charm и Command пропадает, он получает +1 Inf, а его имя впервые называют по-нострамски.",
  "origins": [
   {
    "roll": "1-2",
    "name": "Ренегат Ордена",
    "text": "Бежал от Империума после преступления, которого не простили. +5 WS; Scholastic Lore (Tactica Imperialis)+0. Его бывший Орден помнит его лицо: Астартес этого Ордена получают к нему Hatred.",
    "charValue": {
     "ws": 5
    }
   },
   {
    "roll": "3-4",
    "name": "Беглец Чёрного Легиона",
    "text": "Ушёл от Абаддона и выжил. +5 W; Command+0 (или +10, если уже есть от архетипа). Чемпионы Чёрного Легиона считают его законной добычей.",
    "charValue": {
     "wp": 5
    }
   },
   {
    "roll": "5",
    "name": "Красный Корсар",
    "text": "Пират Гурона, променявший одного тирана на ночь без хозяев. +5 A; Operate (Voidship)+0; не страдает от невесомости.",
    "charValue": {
     "ag": 5
    }
   },
   {
    "roll": "6",
    "name": "Сломанный Пленник",
    "text": "Был лоялистом в плену у Мучителя и вышел из пыточной другим. +5 T; +10 к тестам Страха и Шока (если Jaded уже есть от расы); одно Ментальное Расстройство на выбор ГМа.",
    "charValue": {
     "t": 5
    }
   },
   {
    "roll": "7",
    "name": "Наёмник по Контракту",
    "text": "Пришёл за платой и остался, когда платой стала кровь. +5 F; Charm+0 и Deceive+0 (либо +10 к одному из них). Держит слово, пока его держат и наниматели.",
    "charValue": {
     "fel": 5
    }
   },
   {
    "roll": "8",
    "name": "Последний из Павшей Банды",
    "text": "Его братьев вырезали, и Коготь подобрал выжившего. +5 P; Survival+0; Hatred к фракции, уничтожившей его банду.",
    "charValue": {
     "per": 5
    }
   },
   {
    "roll": "9",
    "name": "Падший",
    "text": "Тёмный Ангел, бежавший после гибели Калибана. +5 WS; Forbidden Lore (Astartes)+10 (повышает расовый навык на ступень); Hatred (Тёмные Ангелы). Крыло Смерти охотится на него особо.",
    "charValue": {
     "ws": 5
    }
   },
   {
    "roll": "10",
    "name": "Призванный Видением",
    "text": "Провидец Когтя увидел его во сне задолго до встречи. +3 W, +3 P. Раз в сессию он может бросить по таблице видений Кёрза (глава IV) — тень чужого Рока ложится и на него, но Таланты Рока ему всё равно недоступны.",
    "charValue": {
     "wp": 3,
     "per": 3
    }
   }
  ]
 }
};

/** Архетипы Liber Noctis (у смертных добавляются общие черты и навыки слуг). */
export const NL_ARCHETYPES = Object.fromEntries(Object.entries(NL_CHARGEN.archetypes).map(([k, a]) => [k, {
  ...a,
  ...(a.race === "human" ? { skills: [a.skills, NL_CHARGEN.servant.skills].filter(Boolean).join(", "), extraTraits: NL_CHARGEN.servant.traits } : {}),
  trait: a.trait?.name ? { name: a.trait.name, benefit: a.trait.benefit } : null
}]));
