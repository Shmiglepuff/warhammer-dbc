// Данные «Книги Трона». Сгенерировано из books/loyalists/src/chapters; не дублирует Чудеса Жабьей Книги.
export const LOYALIST_ARCHETYPES = {
  "loyal01": {
    "name": "Страж",
    "race": "custodes",
    "group": "Империум — Архетип Кустодия",
    "wounds": "18+1d5",
    "charBonus": {},
    "skills": "Command, Intimidate, Scholastic Lore (Tactica Imperialis)+10, Interrogate или Charm.",
    "talents": "Counter Attack, Sure Strike, Swift Attack, Blademaster или Bodyguard.",
    "gear": "Броня Аурамита (глава VIII). Копьё Стража (Good.Q) **или** Клинок Часового (Good.Q) и Щит Претория, **или** Топор Кастеляна.",
    "trait": {
      "name": "Клятва Моментус",
      "benefit": "Перед боем Страж называет одного противника. Против него Страж получает +10 к атакам и Избеганию и может перебрасывать урон. За Очко Судьбы он может сменить цель Клятвы во время боя."
    },
    "desc": ""
  },
  "loyal02": {
    "name": "Гвардеец",
    "race": "human",
    "group": "Империум — Астра Милитарум",
    "wounds": "10+1d5",
    "charBonus": {
      "bs": 5,
      "t": 2
    },
    "skills": "Athletics, Awareness, Dodge, Common Lore (Imperial Guard)+10, Common Lore (War), Scholastic Lore (Tactica Imperialis), Operate (Surface), Command или Intimidate, Survival или Stealth, Tech-Use или Medicae, Dodge+10 или Parry+10.",
    "talents": "Jaded, Quick Draw, Rapid Reload, Weapon Training (Las, Primary, Solid Projectile, любые 2), Catfall или Combat Sense, Sure Strike или Deadeye Shot или Marksman, Bayonet Charge или Covering Fire, Hunker Down или Tracking Aim.",
    "gear": "Lasgun (Best.Q) или Long-Las (Good.Q) или Plasma Gun, Laspistol (Good.Q), Knife (+Mono), Full Flak Armour (Good.Q), 3 Frag и 3 Krak Grenade, Rebreather или Magnoculars или Vox Caster, Medkit.",
    "trait": {
      "name": "Только Смерть Освобождает от Долга",
      "benefit": "Провалив тест Морали, Страха, Шока или Подавления, гвардеец может потратить Очко Судьбы и преуспеть с 1 Успехом. Пока он стоит, гвардейцы-подчинённые в его Командном Присутствии получают +10 к тестам против Подавления."
    },
    "desc": "Ветеран полка Имперской Гвардии — один из немногих, кто пережил достаточно боёв, чтобы в нём заметили что-то большее, чем номер."
  },
  "loyal03": {
    "name": "Штурмовик",
    "race": "human",
    "group": "Империум — Милитарум Темпестус",
    "wounds": "10+1d5",
    "charBonus": {
      "ag": 5,
      "bs": 2
    },
    "skills": "Acrobatics, Athletics+10, Awareness, Common Lore (Militarum Tempestus), Common Lore (Imperial Creed), Dodge+10, Operate (Aeronautica), Stealth+10, Survival.",
    "talents": "Jaded, Quick Draw, Rapid Reload, Deadeye Shot, Weapon Training (Las, Primary, Shock), Hatred (по выбору), Hip Shooting или Double Tap, Leap Up или Catfall, Lightning Reflexes или Combat Sense, Takedown или Disarm.",
    "gear": "Hellgun (Good.Q) или Hot-shot Volley Gun, Hotshot Pistol (Good.Q), Knife (+Mono), Tempestus Carapace (Good.Q), Grav-Chute, 4 Frag и 4 Krak Grenade, Vox-Bead.",
    "trait": {
      "name": "Сброс",
      "benefit": "В первый Раунд после высадки (гравишют, десантный транспорт, телепорт) штурмовик получает +10 ко всем атакам и бесплатное полудвижение. Раз за бой он может потратить Очко Судьбы, чтобы Избежать атаки, не тратя Реакцию."
    },
    "desc": "Выпускник Схолы Прогениум, натасканный убивать по приказу и не задавать вопросов. Отряды Темпестуса падают с неба туда, куда Гвардии не дойти."
  },
  "loyal04": {
    "name": "Комиссар-Кадет",
    "race": "human",
    "group": "Империум — Комиссариат",
    "wounds": "10+1d5",
    "charBonus": {
      "fel": 5,
      "wp": 2
    },
    "skills": "Awareness, Command+10, Intimidate+10, Interrogate, Scrutiny, Common Lore (Imperial Guard, Imperial Creed), Scholastic Lore (Tactica Imperialis), Parry, Charm или Deceive.",
    "talents": "Air of Authority, Iron Discipline, Field Execution, Quick Draw, Weapon Training (Bolt, Chain, Las, Primary), Disturbing Voice или Radiant Presence, Sure Strike или Deadeye Shot.",
    "gear": "Bolt Pistol (Good.Q), Chain Sword (Good.Q), Флак-шинель (Full Flak Armour), Loud Hailer, униформа и фуражка Комиссариата.",
    "trait": {
      "name": "Сила Примера",
      "benefit": "Союзники в Командном Присутствии комиссара могут использовать его W вместо своей для тестов Морали, Страха и Шока. Казнив бегущего подчинённого (Field Execution), комиссар может потратить Очко Судьбы: все подчинённые в Командном Присутствии мгновенно выходят из Паники, Шока и Подавления."
    },
    "desc": "Офицер политической службы, чьё дело — вера и дисциплина полка. Его болт-пистолет решает споры, которых не решила проповедь."
  },
  "loyal05": {
    "name": "Арбитр",
    "race": "human",
    "group": "Империум — Адептус Арбитес",
    "wounds": "11+1d5",
    "charBonus": {
      "t": 5,
      "per": 2
    },
    "skills": "Awareness+10, Inquiry, Interrogate+10, Intimidate, Scrutiny+10, Dodge, Parry, Operate (Surface), Common Lore (Adeptus Arbites)+10, Scholastic Lore (Judgement)+10.",
    "talents": "Jaded, Takedown, Weapon Training (Shock, Solid Projectile, Primary), Hunker Down или Double Team, Bodyguard или Disarm, Paranoia или Light Sleeper.",
    "gear": "Vox-Legi Shotgun (Good.Q), Shock Maul (Good.Q), Shock Shield, Arbites Carapace (Good.Q), 2 пары наручников, Значок Арбитра.",
    "trait": {
      "name": "Лекс Империалис",
      "benefit": "+20 к Запугиванию и Допросу против нарушителей Закона. Поразив цель Шоковым оружием или щитом, арбитр может потратить Очко Судьбы: цель автоматически Оглушена на 1 Раунд, без теста."
    },
    "desc": "Судья, страж и палач Закона Императора. Арбитр не служит планетарным властям: он служит Лекс Империалис, а власти отвечают перед ним."
  },
  "loyal06": {
    "name": "Сестра Битвы",
    "race": "human",
    "group": "Империум — Адепта Сороритас",
    "wounds": "10+1d5",
    "charBonus": {
      "bs": 5,
      "wp": 2
    },
    "skills": "Athletics, Awareness, Common Lore (Adeptus Ministorum, Imperial Creed)+10, Linguistics (High Gothic), Dodge+10 или Parry+10, Medicae или Tech-Use, Charm или Intimidate.",
    "talents": "Jaded, Quick Draw, Hatred (Еретики), Weapon Training (Bolt, Flame, Chain, Primary), Bolter Drill или Deadeye Shot, Hip Shooting или Sure Strike, Fearless или Unshakeable Will.",
    "gear": "Bolter (Good.Q), Bolt Pistol, Chain Sword или Hand Flamer, Силовая Броня Сороритас (глава VIII), Чётки и Священный Текст.",
    "trait": {
      "name": "Пылающее Сердце",
      "benefit": "Сестра получает трейт True Faith и знает одно Чудо Веры (глава VI). Она иммунна к Страху от демонов ниже Высших, а Высшие демоны дают ей Страх на 1 ступень ниже."
    },
    "desc": "Воительница Экклезиархии, чья вера — такое же оружие, как её болтер. Ордена Militant горят огнём, который не гаснет и под тысячей ран."
  },
  "loyal07": {
    "name": "Госпитальер",
    "race": "human",
    "group": "Империум — Орден Госпитальер",
    "wounds": "9+1d5",
    "charBonus": {
      "int": 5,
      "wp": 2
    },
    "skills": "Awareness, Charm, Medicae+20, Common Lore (Adeptus Ministorum), Scholastic Lore (Chymistry)+10, Trade (Chymist), Forbidden Lore (Astartes Implants) или Linguistics (High Gothic), Dodge.",
    "talents": "Frontline Medic, Fast Stitches, Restitching, Resistance (Poisons), Weapon Training (Bolt, Chain, Primary), Jaded или Cold Hearted.",
    "gear": "Bolt Pistol, Chain Sword, Лёгкая Броня Госпитальер (Light Power Armour), Medkit (Best.Q), 20 доз Химии до R1, Чётки.",
    "trait": {
      "name": "Длань Милосердия",
      "benefit": "Провалив любой тест лечения, госпитальер может потратить Очко Судьбы и преуспеть с 1 Успехом. Её Первую Помощь можно оказать повторно на то же ранение, если первая попытка провалилась."
    },
    "desc": "Сестра-целительница. Её руки зашивают раны святых и закрывают глаза тех, кого уже не спасти."
  },
  "loyal08": {
    "name": "Проповедник",
    "race": "human",
    "group": "Империум — Экклезиархия",
    "wounds": "9+1d5",
    "charBonus": {
      "fel": 5,
      "wp": 2
    },
    "skills": "Charm+10, Command+10, Inquiry, Intimidate, Scrutiny, Common Lore (Adeptus Ministorum, Imperial Creed)+10, Linguistics (High Gothic), Dodge или Parry.",
    "talents": "Air of Authority, Disturbing Voice, Hatred (Еретики), Weapon Training (Chain, Flame, Primary, Solid Projectile), Iron Discipline или Radiant Presence, Frenzy.",
    "gear": "Eviscerator или Chain Sword (Good.Q), Hand Flamer или Autopistol, Флак-ризы (Flak Armour), Священное Писание, Loud Hailer.",
    "trait": {
      "name": "Огонь Проповеди",
      "benefit": "Перед боем проповедник проходит тест Charm (F)+0. При успехе Inf.b союзников получают Fearless до конца первого Раунда; за Очко Судьбы — все в его Командном Присутствии. Проповедник получает трейт True Faith и знает одно Чудо Веры (глава VI). Он также выбирает одну традицию Имперской Веры и начинает с тремя известными Молитвами Воодушевления вместо обычных двух (глава VI)."
    },
    "desc": "Голос Императора среди тех, кто никогда Его не увидит. Проповедник ведёт за собой толпы фанатиков, и в его руках цепной меч свят так же, как Писание."
  },
  "loyal09": {
    "name": "Аколит Инквизиции",
    "race": "human",
    "group": "Империум — Ордосы",
    "wounds": "9+1d5",
    "charBonus": {
      "per": 5,
      "int": 2
    },
    "skills": "Awareness+10, Inquiry+10, Scrutiny+10, Deceive, Logic, Security, Stealth, Linguistics (High Gothic), Common Lore (Imperium), Forbidden Lore (любые 2), Dodge или Parry.",
    "talents": "Clues From the Crowd, Light Sleeper, Paranoia, Weapon Training (любые 3), Total Recall или Unremarkable, Cover Up или Peer (по выбору), Hatred (Еретики или Ксеносы, или Демоны).",
    "gear": "Laspistol (Best.Q) или Autopistol (Best.Q) или Needler Pistol, Sword (Good.Q) или Knife (+Mono), Mesh Armour или Flak Coat, Auspex или Disguise Kit, или Comm Leach, Vox-Bead.",
    "trait": {
      "name": "Глаза Ордоса",
      "benefit": "Провалив тест Awareness, Inquiry или Scrutiny при поиске улик, аколит может потратить Очко Судьбы и преуспеть с 1 Успехом. Ссылаясь на своего Инквизитора, он получает +10 к Реквизиции и Давлению."
    },
    "desc": "Глаза, уши и порой руки Инквизитора. Аколит не носит розетту, но говорит от имени того, кто её носит, и знает, что этим именем нельзя злоупотреблять."
  },
  "loyal10": {
    "name": "Санкционированный Псайкер",
    "race": "human",
    "group": "Империум — Адептус Астра Телепатика",
    "wounds": "7+1d5",
    "charBonus": {
      "wp": 10,
      "fel": -3
    },
    "skills": "Awareness, Psyniscience+10, Scrutiny, Common Lore (Adeptus Astra Telepathica), Forbidden Lore (Psykers, Warp)+10, Dodge или Parry.",
    "talents": "Psy Rating (×2), 1000 xp на Психосилы, Jaded, Warp Sense, Weapon Training (Primary, Las), Resistance (Psychic Powers), Strong Minded или Unshakeable Will.",
    "gear": "Force Staff, Laspistol, Flak Uniform, Psy-focus, Ошейник санкционирования (знак Схоластики Псайкана).",
    "trait": {
      "name": "Санкционирование",
      "benefit": "Трейт Psyker с PR2. Персонаж Связанный и, в отличие от Беглого Псайкера, не получает стартовой Порчи. Если Феномен вызвал Прорыв, он может потратить Очко Судьбы на переброс Феномена. Начинает с одним ментальным расстройством (тяжесть −1): Схоластика Псайкана не проходит бесследно."
    },
    "desc": "Псайкер, прошедший через Чёрные Корабли и не сломавшийся. Он служит полку или кораблю, пока Император не заберёт его душу — так или иначе.",
    "isPsyker": true,
    "psykerClass": "bound"
  },
  "loyal11": {
    "name": "Астропат",
    "race": "human",
    "group": "Империум — Адептус Астра Телепатика",
    "wounds": "7+1d5",
    "charBonus": {
      "wp": 10,
      "per": -5
    },
    "skills": "Psyniscience+20, Awareness, Common Lore (Adeptus Astra Telepathica)+10, Linguistics (High Gothic), Scholastic Lore (Cryptology), Forbidden Lore (Warp)+10.",
    "talents": "Psy Rating (×2), 750 xp на Психосилы (Телепатия), Strong Minded, Warp Sense, Weapon Training (Primary), Heightened Senses (Hearing, Touch).",
    "gear": "Force Staff (посох астропата), Robes, Таро Императора, Vox-Bead.",
    "trait": {
      "name": "Связанный Душой",
      "benefit": "Трейт Psyker с PR2, Связанный, и Трейт Soul Bound (Император). Астропат слеп, но видит психически: всё в радиусе P.b×5 м он воспринимает через Psyniscience без штрафа за слепоту. Он иммунен к Одержимости, а его тесты против Феноменов и Прорывов получают +10. Этот бонус не суммируется с другими бонусами архетипа к тем же тестам; модификаторы Талантов применяются обычно. Психосилы Астропатии (корбук, стр. 298) — его ремесло. Цена и искажения посланий — в главе V."
    },
    "desc": "Связанный душой с Императором, астропат перекрикивает Варп, неся послания между звёздами. Глаза — цена этой связи."
  },
  "loyal12": {
    "name": "Техножрец",
    "race": "mechanicus",
    "group": "Империум — Адептус Механикус",
    "wounds": "12+1d5",
    "charBonus": {
      "int": 5,
      "t": 2
    },
    "skills": "Linguistics (Binary Cant), Logic, Tech-Use+10, Common Lore (Tech)+20, Forbidden Lore (Mechanicus)+10, Forbidden Lore (Archeotech), Scholastic Lore (Chymistry или Numerology), Trade (Armourer, Weaponsmith), Awareness или Medicae, Dodge или Parry.",
    "talents": "750 xp на Техночудеса, Die Hard, Technical Knock, Weapon Training (любые 4), Mechadendrite Use (Weapon, Utility), Apocrypha Coil или Virtual Memory, Meditation или Total Recall, Armour-Monger или Weapon-Tech.",
    "gear": "как у Еретеха (корбук, стр. 20), но без запретных томов: Hotshot Pistol (Good.Q) или Bolt Pistol, Power Axe или Arc Maul, Enforcer Carapace и Vulcanized Cloak, 4 Бионики до R2, 3 Кибернетики Механикум до R2, 2 Мехадендрита, Cogitator (Best.Q), Combi-Tool (Good.Q).",
    "trait": {
      "name": "Благословение Омниссии",
      "benefit": "Игнорирует требования по Inf для Миньонов-машин. Провалив тест Tech-Use при ремонте или пробуждении машинного духа, может потратить Очко Судьбы и преуспеть с 1 Успехом."
    },
    "desc": "Жрец Бога-Машины, верный Марсу. Его плоть уступила место металлу, а молитвы — двоичному канту.",
    "isTechpriest": true,
    "grantsImplants": true
  },
  "loyal13": {
    "name": "Адепт Администратума",
    "race": "human",
    "group": "Империум — Адептус Администратум",
    "wounds": "8+1d5",
    "charBonus": {
      "int": 5,
      "per": 2
    },
    "skills": "Logic+10, Inquiry, Scrutiny, Commerce, Common Lore (Adeptus Administratum, Imperium)+10, Scholastic Lore (любые 3)+10, Linguistics (High Gothic, любые 2), Security или Tech-Use.",
    "talents": "Total Recall, Polyglot, Weapon Training (Primary, Las), Meditation или Workaholic, Paranoia или Light Sleeper, Clues From the Crowd или Cover Up.",
    "gear": "Laspistol или Autopistol, Robes, Cogitator (Good.Q) и 3 Data-slate, Servo-skull (Good.Q).",
    "trait": {
      "name": "Архивы Терры",
      "benefit": "Раз за сессию адепт может потратить Очко Судьбы, чтобы знать нужный факт, как если бы у него был подходящий Lore+10. Реквизиция документов, допусков и сведений получает +20."
    },
    "desc": "Писец, архивариус, аудитор. Адепт Администратума знает, где лежит любой документ Империума, — и что в нём не написано."
  },
  "loyal14": {
    "name": "Пустотник",
    "race": "human",
    "group": "Империум — Имперский Флот",
    "wounds": "9+1d5",
    "charBonus": {
      "ag": 5,
      "int": 2
    },
    "skills": "Awareness, Dodge, Navigation (Stellar)+10, Operate (Voidship)+10, Common Lore (Imperial Navy)+10, Tech-Use, Command или Intimidate, Security или Commerce.",
    "talents": "Catfall, Quick Draw, Weapon Training (Las, Solid Projectile, Primary), Resistance (Cold), Jaded или Light Sleeper, Double Team или Takedown.",
    "gear": "Shotgun (Good.Q) или Laspistol (Best.Q), Sword (Good.Q) — абордажная сабля, Void Suit, Rebreather, Флотская униформа (Flak Coat).",
    "trait": {
      "name": "Дитя Пустоты",
      "benefit": "В невесомости и вакууме использует I вместо A для передвижения и получает Преимущество. Может потратить Очко Судьбы, чтобы перебросить тест управления кораблём или навигации (свой или своего корабля, Книга Пустоты)."
    },
    "desc": "Офицер, канонир или абордажник пустотного корабля. Он видел больше звёзд, чем большинство людей видит фонарей."
  },
  "loyal25": {
    "name": "Аристократ",
    "race": "human",
    "group": "Империум — Имперская Знать",
    "wounds": "10+1d5",
    "charBonus": {
      "fel": 5,
      "int": 2
    },
    "skills": "Awareness, Charm+10, Command, Commerce или Deceive, Inquiry или Scrutiny, Linguistics (High Gothic), Common Lore (Imperium, Nobility), Scholastic Lore (Heraldry), Dodge или Parry.",
    "talents": "Air of Authority, Peer (Nobility), Quick Draw, Weapon Training (Las, Primary, Solid Projectile), Iron Discipline или Radiant Presence, Decadence или Jaded.",
    "gear": "Needler Pistol или Laspistol (Best.Q), Power Sword (Good.Q) или Sword (Best.Q), Xeno Mesh, Vox-Bead.",
    "trait": {
      "name": "Власть Рода",
      "benefit": "Против тех, для кого его род и титул имеют значение, Аристократ получает +10 к Charm, Command и Intimidate, а также +10 к Реквизиции. Провалив тест Charm, Command, Commerce или Deceive при взаимодействии с имперской организацией, он может потратить Очко Судьбы и преуспеть с 1 Успехом."
    },
    "desc": "Наследник древнего рода, привыкший к тому, что его слово открывает двери, а родовая печать весит больше любого приказа. За каждым таким привилегированным именем стоят долги, соперники и обязательства перед Троном."
  },
  "loyal15": {
    "name": "Тактический Десантник",
    "race": "astartes",
    "group": "Империум — Боевая Линия",
    "wounds": "15+1d5",
    "charBonus": {},
    "skills": "Command, Scholastic Lore (Tactica Imperialis)+10, Awareness+10 или Dodge+10.",
    "talents": "Bolter Drill, Rapid Reload, Deadeye Shot или Hip Shooting, Double Team или Covering Fire.",
    "gear": "L. Bolter (Good.Q), L. Bolt Pistol, L. Combat Knife, 4 L. Frag и 4 L. Krak Grenade.",
    "trait": {
      "name": "Доктрины Кодекса",
      "benefit": "В начале боя выбирает доктрину: **Опустошитель** (+10 к тяжёлому оружию), **Тактика** (+10 к стрелковым атакам) или **Штурм** (+10 к рукопашным атакам). Доктрина действует до конца боя. За Очко Судьбы её можно сменить."
    },
    "desc": ""
  },
  "loyal16": {
    "name": "Штурмовой Десантник",
    "race": "astartes",
    "group": "Империум — Ангелы Смерти",
    "wounds": "15+1d5",
    "charBonus": {},
    "skills": "Acrobatics или Athletics+10, Intimidate.",
    "talents": "Leap Up, Swift Attack, Berserk Charge или Hammer Blow, Sure Strike или Two Weapon Wielder (Melee).",
    "gear": "L. Jump Pack, L. Chain Sword (Good.Q), L. Bolt Pistol, 4 L. Krak Grenade.",
    "trait": {
      "name": "Удар с Небес",
      "benefit": "Натиск с прыжкового ранца получает +10 к атаке и +2 Dmg. Раз за бой за Очко Судьбы штурмовик может сразу после Натиска выйти из ближнего боя полудвижением, не провоцируя свободных атак."
    },
    "desc": ""
  },
  "loyal17": {
    "name": "Опустошитель",
    "race": "astartes",
    "group": "Империум — Огневая Поддержка",
    "wounds": "15+1d5",
    "charBonus": {},
    "skills": "Awareness+10, Tech-Use.",
    "talents": "Hip Shooting, Mighty Shot, Rapid Reload или Covering Fire.",
    "gear": "L. Heavy Bolter (Good.Q) или L. Missile Launcher, или L. Lascannon, или L. Multi-Melta; L. Bolt Pistol, Signum или Targeter.",
    "trait": {
      "name": "Сигнум",
      "benefit": "Стреляет из тяжёлого оружия после полудвижения без штрафа. За Очко Судьбы добавляет BS.b Успехов к тесту Подавляющего огня."
    },
    "desc": ""
  },
  "loyal18": {
    "name": "Разведчик",
    "race": "astartes",
    "group": "Империум — Десятая Рота",
    "wounds": "15+1d5",
    "charBonus": {},
    "skills": "Stealth+10, Survival+10, Awareness+10.",
    "talents": "Deadeye Shot, Catfall или Leap Up, Tracking Aim или Hip Shooting.",
    "gear": "L. Sniper Rifle или L. Shotgun, или L. Bolter; L. Combat Knife, Chameleoline Cloak (Good.Q), L. Scout Armour (Carapace, вместо силовой брони).",
    "trait": {
      "name": "Тень Ордена",
      "benefit": "+20 к Stealth в укрытии или в тусклом свете. За Очко Судьбы первая атака по цели, не заметившей разведчика, получает +1 кубик урона."
    },
    "desc": ""
  },
  "loyal19": {
    "name": "Апотекарий",
    "race": "astartes",
    "group": "Империум — Хранитель Геносемени",
    "wounds": "15+1d5",
    "charBonus": {},
    "skills": "Forbidden Lore (Astartes Implants), Trade (Chymist), Athletics+10, Medicae+10.",
    "talents": "Frontline Medic, Restitching, Sure Strike, Fast Stitches или Precise Blow.",
    "gear": "L. Chain Sword, Narthecium (Good.Q), Reductor, 20 доз Химии до R1.",
    "trait": {
      "name": "Хранитель Семени",
      "benefit": "Провалив тест лечения или работы с Геносеменем, апотекарий может потратить Очко Судьбы и преуспеть с 1 Успехом. Извлечённые им прогеноиды хранятся вдвое дольше. Подняв Первой Помощью Раны десантника в Замедленной Анимации хотя бы до −7, он может вывести его из анимации без апотекариона."
    },
    "desc": ""
  },
  "loyal20": {
    "name": "Технодесантник",
    "race": "astartes",
    "group": "Империум — Кузня Ордена",
    "wounds": "17+1d5",
    "charBonus": {},
    "skills": "Linguistics (Binary Cant), Forbidden Lore (Mechanicus), Trade (Armourer, Weaponsmith), Tech-Use+10.",
    "talents": "500 xp на Техночудеса, Blessing of Steel, Mechadendrite Use (Weapon, Utility).",
    "gear": "Импланты Механикум, L. Power Axe (до R3, Good.Q), Серворука (Мехадендрит R3), Combi-Tool (Good.Q).",
    "trait": {
      "name": "Экстренное Обслуживание",
      "benefit": "За Очко Судьбы и полное действие чинит повреждения оружия, брони или машины Легиона, обычно требующие смены работы."
    },
    "desc": "",
    "isTechpriest": true,
    "grantsImplants": true
  },
  "loyal21": {
    "name": "Библиарий",
    "race": "astartes",
    "group": "Империум — Либрариум",
    "wounds": "15+1d5",
    "charBonus": {},
    "skills": "Psyniscience, Scholastic Lore (Occult), Forbidden Lore (Warp, Daemons and Psykers), Deceive или Scrutiny.",
    "talents": "Psy Rating (×2), 500 xp на Психосилы, Meditation или Warp Sense.",
    "gear": "L. Bolt Pistol, L. Force Weapon (до R4), Psychic Hood (корбук, стр. 246).",
    "trait": {
      "name": "Либрариум",
      "benefit": "Трейт Psyker с PR2, Связанный, без Порчи. Получает Фокус дисциплины Либрариум (корбук, стр. 363) или, если у его Ордена есть своя, — Дисциплины Ордена (глава V)."
    },
    "desc": ""
  },
  "loyal22": {
    "name": "Капеллан",
    "race": "astartes",
    "group": "Империум — Хранитель Душ",
    "wounds": "15+1d5",
    "charBonus": {},
    "skills": "Charm, Intimidate+10, Common Lore (Imperial Creed)+10, Command.",
    "talents": "Hatred (любые 2), Iron Discipline, Fearless или Disturbing Voice.",
    "gear": "L. Крозиус Арканум (Power Maul, Good.Q), L. Bolt Pistol, Шлем-череп, Розарий (глава VIII).",
    "trait": {
      "name": "Литании Ненависти",
      "benefit": "В первый Раунд ближнего боя союзники-Астартес в Командном Присутствии капеллана перебрасывают проваленные рукопашные атаки. За Очко Судьбы эффект длится ещё один Раунд. Капеллан ведёт исповедь, снижающую Притязание (см. «Собственность Бога»)."
    },
    "desc": ""
  },
  "loyal23": {
    "name": "Чемпион Ордена",
    "race": "astartes",
    "group": "Империум — Клинок Ордена",
    "wounds": "15+1d5",
    "charBonus": {},
    "skills": "Command, Scholastic Lore (Heraldry), Charm или Intimidate, Scrutiny или Deceive.",
    "talents": "Blademaster или Counter Attack, Air of Authority или Disturbing Voice, Sure Strike или Precise Blow.",
    "gear": "L. Power Sword (до R3, Good.Q), L. Bolt Pistol, L. Combat Shield.",
    "trait": {
      "name": "Поединщик",
      "benefit": "Вызвав врага на поединок, чемпион получает +10 к WS против него. За Очко Судьбы может отменить одно попадание этого врага, как успешное Парирование без траты Реакции."
    },
    "desc": ""
  },
  "loyal24": {
    "name": "Брат-Рыцарь",
    "race": "astartes",
    "group": "Империум — Серые Рыцари",
    "wounds": "15+1d5",
    "charBonus": {},
    "skills": "Psyniscience, Forbidden Lore (Daemons)+10, Scholastic Lore (Occult), Common Lore (Imperial Creed).",
    "talents": "Psy Rating (×1), 500 xp на Психосилы (Доминус и Санктик, глава V), Strong Minded, Hatred (Демоны).",
    "gear": "L. Nemesis Force Weapon (Good.Q), L. Storm Bolter, L. Power Armour (Эгида).",
    "trait": {
      "name": "Эгида",
      "benefit": "Трейт Psyker с PR1, Связанный, без Порчи. Броня и разум брата защищены гексаграмматическими оберегами: демоны получают −PR×5 к атакам Одержимостью против него, а психосилы, направленные на него, — −PR×5 к тесту манифестации."
    },
    "desc": "Каждый Серый Рыцарь — псайкер. Его учат сражаться с тем, о чём нельзя знать, и забывать всё, кроме долга.",
    "isPsyker": true,
    "psykerClass": "bound"
  }
};

export const LOYALIST_ELITES = [
  {
    "name": "Паладин Серых Рыцарей",
    "god": "",
    "race": "Астартес",
    "group": "Ордена Астартес",
    "req": "Архетип Брат-Рыцарь (глава II) или признание Ордо Маллеус. W 50, PR 3+, Forbidden Lore (Daemons)+20.; 3000 xp",
    "note": "Становление: Брат-Рыцарь проходит Испытания Паладина в залах Титана. Астартес другого Ордена может стать Паладином только одним путём: выжить в схватке с Высшим Демоном и получить признание Ордо Маллеус. Тогда его память стирают, а прежний Орден записывает его погибшим. Такой персонаж сначала получает Культуру «Серые Рыцари» и трейты Брата-Рыцаря.",
    "charBonus": "+5 W, +3 WS",
    "freeTalents": "Psy Rating (+1), Resistance (Psychic Powers), Mastery (Forbidden Lore (Daemons))",
    "freeTraits": "Unnatural W (+2), Touched by the Fate (+2)",
    "gear": "L. Terminator Armour (Эгида), L. Nemesis Force Weapon (Best.Q)",
    "traits": [
      [
        "Эгида Паладина",
        "Усиливает Эгиду Брата-Рыцаря: демоны и псайкеры, направляющие силы непосредственно на Паладина или пытающиеся воздействовать на его разум, получают −PR×5 к манифестации (максимум −30). Паладин иммунен к Одержимости."
      ],
      [
        "Молот Демонов Паладина",
        "Атаки Немезисом против демонов игнорируют также From Beyond, а Psychic Force Немезиса добавляет PR к урону против них."
      ],
      [
        "Печати Очищения",
        "Паладин копит **Печати** (максимум W.b; полный запас в начале каждого боя). +1, когда он изгоняет или убивает демона. Траты, по одному очку: **Святой Огонь** — +1 эPR к психосиле, направленной на демона или одержимого; **Неколебимый Разум** — −10 к броску по таблице Феноменов после своей манифестации; **Молот Демонов** — перебросить урон Немезиса против демона."
      ]
    ],
    "talents": [
      [
        "Nemesis Mastery / Мастерство Немезиса",
        1,
        "Доблесть, Нет",
        "Раз в Раунд за свободное действие и тест W+0 добавляет PR к урону следующей атаки Немезисом."
      ],
      [
        "Incinerator Litany / Литания Инсинератора",
        2,
        "Вера, PR 3",
        "Огнемёты и психосилы с Flame в руках персонажа против демонов наносят +PR урона и вызывают тест Нестабильности."
      ],
      [
        "Unyielding Anvil / Несгибаемая Наковальня",
        2,
        "Стойкость, Нет",
        "Пока персонаж не двигался в этот Ход, он не может быть Сбит с ног или Оглушён, а его T.b против демонов удваивается."
      ],
      [
        "Brotherhood of Psykers / Братство Псайкеров",
        3,
        "Вера, PR 4",
        "При использовании Пути Силы «Психический Хор» (корбук, стр. 291) Паладин может вести хор из Серых Рыцарей в Командном Присутствии, даже если они не знают выбранную психосилу. Все остальные требования и риски Хора сохраняются; Феномены бросаются один раз за манифестацию хора."
      ],
      [
        "Hammerhand / Молот-Рука",
        2,
        "Доблесть, PR 3",
        "Раз за бой полудействием и тестом W+0: до конца боя рукопашные атаки персонажа получают +½ бPR (окр.▲) к урону и Concussive (1)."
      ],
      [
        "Sanctuary / Святилище",
        3,
        "Вера, PR 4, Inf 40",
        "Раз за бой полным действием очерчивает круг радиусом PR м вокруг себя на W.b Раундов. Демон, входящий в круг или атакующий из него, сначала проходит тест W−20; при провале его действие пропадает. Союзники внутри получают +10 к тестам против Страха."
      ]
    ]
  },
  {
    "name": "Караул Смерти",
    "god": "",
    "race": "Астартес",
    "group": "Ордена Астартес",
    "req": "Раса: Астартес. Forbidden Lore (Xenos)+10, Hatred (Ксеносы), 2 боевые миссии против ксеносов, Inf 25.; 2500 xp",
    "note": "Становление: Орден направляет ветерана в Караул по древнему договору. Вахта длится годы или десятилетия, после неё ветеран обычно возвращается в родной Орден с опытом, которого нет у его братьев. Некоторые остаются в Карауле. Чёрные Щиты — отдельный путь тех, кто отрёкся от прошлого.",
    "charBonus": "+3 BS, +3 WS",
    "freeTalents": "Forbidden Lore (Xenos)+20, Deadeye Shot, Hatred (Ксеносы — ещё 2 расы)",
    "freeTraits": "Touched by the Fate (+1)",
    "gear": "L. Stalker Pattern Bolter или L. Deathwatch Shotgun, 4 магазина Спецбоеприпасов (Kraken, Vengeance, Hellfire, Dragonfire)",
    "traits": [
      [
        "Тактика Миссии",
        "В начале боя персонаж называет одну расу ксеносов. Против неё он получает +10 ко всем атакам и тестам Awareness, а его атаки получают +1 Pen. За Очко Судьбы — до конца боя ещё одна раса."
      ],
      [
        "Спецбоеприпасы",
        "Персонаж может реквизировать особые боеприпасы Караула Смерти без штрафа за Редкость и переключаться между двумя загруженными типами за свободное действие."
      ],
      [
        "Данные Миссии",
        "Ветеран Караула копит **Данные** (максимум I.b; копятся с нуля в каждом бою). +1 за каждый успешный тест Awareness или Forbidden Lore (Xenos), раскрывший слабость названной расы, и +1 за убитого ею Элитного противника. Траты, по одному очку: **Уязвимое Место** — +2 Pen к одной атаке по названной расе; **Смена Магазина** — переключиться на другой спецбоеприпас без действия; **Сигнал Тревоги** — союзник в Командном Присутствии перебрасывает проваленное Избегание против названной расы."
      ]
    ],
    "talents": [
      [
        "Xenos Lore / Ксенопознание",
        1,
        "Прозрение, Нет",
        "Тест Forbidden Lore (Xenos) за полудействие: при успехе узнаёт слабое место существа — его следующие Избирательные атаки по нему без штрафа."
      ],
      [
        "Kill Team / Отряд Смерти",
        2,
        "Чистота, Нет",
        "Союзники-Астартес в 10 м делят с ним Тактику Миссии."
      ],
      [
        "Black Shield / Чёрный Щит",
        2,
        "Стойкость, Нет",
        "Отрёкся от прошлого. Проклятье его Легиона и Ордена не действует на него, но Культура тоже теряется."
      ],
      [
        "Watch Master / Мастер Дозора",
        3,
        "Прозрение, Inf 40",
        "Раз за бой за Очко Судьбы назначает «Приоритетную Цель»: все союзники в Командном Присутствии получают +20 к атакам по ней на 1 Раунд."
      ],
      [
        "Special Issue / Особая Выдача",
        1,
        "Чистота, Нет",
        "Начинает каждую миссию с двумя дополнительными магазинами Спецбоеприпасов по выбору. Смена типа на лету раз за бой не требует свободного действия."
      ],
      [
        "Oath of the Watch / Клятва Дозора",
        3,
        "Вера, Inf 35",
        "Раз за сессию за Очко Судьбы: до конца боя атаки персонажа против расы его Тактики Миссии игнорируют Natural Armour и Unnatural T цели."
      ]
    ]
  },
  {
    "name": "Чемпион Императора",
    "god": "",
    "race": "Астартес",
    "group": "Ордена Астартес",
    "req": "Раса: Астартес. WS 55, W 45, Добродетель Доблесть или Вера, Чемпион Ордена или Vow-Taker (Обет Крестоносца, ступень 2+).; 3000 xp",
    "note": "Становление: Перед битвой одному из братьев является видение Императора. Капеллан признаёт его, и тот надевает реликвии, которые носили до него десятки Чемпионов. Многие погибают в первом же бою, но ни один — без убитого вождя.",
    "charBonus": "+5 WS, +3 W",
    "freeTalents": "Blademaster, Counter Attack, Fearless",
    "freeTraits": "Unnatural WS (+2), Touched by the Fate (+2)",
    "gear": "Чёрный Меч (L. Power Sword, Best.Q, Sanctified), Доспех Веры (L. Artificer Armour с розарием)",
    "traits": [
      [
        "Поединок Чести",
        "Чемпион обязан вызвать сильнейшего вражеского вождя в бою. Против вызванного он получает Преимущество на все тесты WS и Избегания. Уклонение от поединка — Прегрешение."
      ],
      [
        "Доспех Веры",
        "Раз за бой за Очко Судьбы полностью игнорирует одно попадание. Это не Чудо Веры: оно не требует Истинной Веры и работает при любой Порче."
      ],
      [
        "Слава Поединка",
        "Чемпион копит **Слава** (максимум W.b; копятся с нуля в каждом бою). +1 за каждое своё попадание по вызванному на Поединок Чести и +1, если он отказался от помощи союзника против него. Траты, по одному очку: **Удар Императора** — +1d10 урона по вызванному; **Не Отступлю** — игнорировать Страх, Шок или Подавление до конца Раунда; **Свидетельство Веры** — союзники, видящие Поединок, получают +10 к тестам Страха до конца боя."
      ]
    ],
    "talents": [
      [
        "Slayer of Champions / Убийца Чемпионов",
        2,
        "Доблесть, Нет",
        "Против персонажей с Inf выше своего — +2 Dmg и +2 Pen."
      ],
      [
        "Holy Fury / Святая Ярость",
        2,
        "Вера, Нет",
        "Раз за бой, убив противника, вызванного на Поединок Чести, восстанавливает 1d5 Ран и 1d5 Очков Судьбы, но не выше своих максимумов."
      ],
      [
        "Martyr's Blade / Клинок Мученика",
        3,
        "Доблесть, Slayer of Champions",
        "Умирая, перед смертью совершает ещё одну рукопашную атаку с Преимуществом."
      ],
      [
        "Accept Any Challenge / Принять Любой Вызов",
        1,
        "Доблесть, Нет",
        "Если враг вызывает на поединок союзника в Командном Присутствии, Чемпион может принять вызов вместо него и переместиться к врагу на SPD свободным действием. Против принятого вызова +10 к Избеганию."
      ],
      [
        "Honour of the Emperor / Честь Императора",
        2,
        "Вера, Нет",
        "Пока Чемпион ведёт Поединок Чести, союзники в Командном Присутствии получают +10 к тестам против Страха и Подавления. Гибель вызванного вождя вызывает у его подчинённых тест Паники с −10."
      ],
      [
        "Relic of the Black Sword / Реликвия Чёрного Меча",
        3,
        "Чистота, Slayer of Champions",
        "Чёрный Меч получает Proven (3), а против Демонов, Псайкеров и целей с Inf 40+ — Felling (2)."
      ]
    ]
  },
  {
    "name": "Терминатор Первой Роты",
    "god": "",
    "race": "Астартес",
    "group": "Ветераны Астартес",
    "req": "Раса: Астартес. Inf 35, Armour Training (Terminator), 1 Элитный Архетип или 50 лет службы.; 3000 xp",
    "note": "Становление: Магистр Ордена или Капитан Первой Роты лично вручает Крукс Терминатус. Носить его без права — святотатство.",
    "charBonus": "+5 T, +3 S",
    "freeTalents": "Armour Training (Terminator), Hip Shooting, Unshakeable Will",
    "freeTraits": "Touched by the Fate (+1)",
    "gear": "L. Terminator Armour (Indomitus), L. Storm Bolter, L. Power Fist или L. Thunder Hammer и Storm Shield",
    "traits": [
      [
        "Крукс Терминатус",
        "Раз за Раунд, когда попадание наносит ему Экстремальный урон или вызывает Критический Эффект, он может пройти тест W+0. При успехе уровень Критического Эффекта уменьшается на 2."
      ],
      [
        "Телепортационный Удар",
        "Терминатор может начать бой «на орбите» и в любой Ход появиться через телепортариум в 2d10 м от выбранной точки. В этот Ход он получает +10 к атакам."
      ],
      [
        "Неумолимость",
        "Терминатор копит **Решимость** (максимум T.b; полный запас в начале каждого боя). Тратится только в бою. Траты, по одному очку: **Латы Терминатора** — после броска урона +2 AP против одного попадания; **Неумолимый Шаг** — Полное Движение полудействием без штрафа к стрельбе; **Точная Наводка** — разброс Телепортационного Удара −1d10 м."
      ]
    ],
    "talents": [
      [
        "Relentless / Неумолимый",
        1,
        "Стойкость, Нет",
        "Нет штрафа к стрельбе при полном движении в Терминаторской броне."
      ],
      [
        "Bulwark / Бастион",
        2,
        "Стойкость, Storm Shield",
        "Союзники за его спиной (в 2 м позади) получают его щит как укрытие."
      ],
      [
        "Crushing Advance / Сокрушающий Натиск",
        2,
        "Доблесть, Нет",
        "Натиск в Терминаторской броне сбивает с ног всех Размером ниже его на пути (тест S против S)."
      ],
      [
        "Deathwing Veteran / Ветеран Крыла",
        3,
        "Чистота, Inf 45",
        "Раз за бой за Очко Судьбы все Терминаторы в Командном Присутствии получают его Крукс Терминатус на 1 Раунд."
      ],
      [
        "Teleport Homer / Телепортационный Маяк",
        1,
        "Прозрение, Нет",
        "Разброс Телепортационного Удара — 1d10 м вместо 2d10. Противники в 10 м от точки появления проходят тест Страха (1)."
      ],
      [
        "Relic Plate / Реликтовый Доспех",
        2,
        "Стойкость, Inf 40",
        "Раз за бой персонаж игнорирует один эффект Snare, Concussive или Crippling, наложенный на него."
      ],
      [
        "Hundred Battles / Сотня Битв",
        3,
        "Стойкость, Inf 45",
        "В Терминаторской броне иммунен к Подавлению. Урон от атак с Blast, Spray и Flame по нему уменьшается на 2 после брони."
      ]
    ]
  },
  {
    "name": "Капитан Ордена",
    "god": "",
    "race": "Астартес",
    "group": "Ветераны Астартес",
    "req": "Раса: Астартес. Inf 40, Command+20, Scholastic Lore (Tactica Imperialis)+20, Iron Discipline.; 3000 xp",
    "note": "Становление: Капитана назначает Магистр Ордена, обычно из числа ветеранов-сержантов или лейтенантов роты.",
    "charBonus": "+5 F, +3 WS, +3 BS",
    "freeTalents": "Air of Authority, Frontline Commander, Rites of Battle (см. ниже)",
    "freeTraits": "Touched by the Fate (+2)",
    "gear": "Железный Ореол, L. Power Sword (Good.Q) или L. Relic Blade, L. Master-crafted Bolter",
    "traits": [
      [
        "Обряды Битвы",
        "Раз в Раунд капитан выбирает до F.b союзников-Астартес в Командном Присутствии: каждый из них может перебросить один проваленный тест до начала следующего Хода капитана. Общее правило одного переброса на тест сохраняется. Капитан может передавать союзникам-Астартес свои Очки Судьбы только для немедленного использования."
      ],
      [
        "Железный Ореол",
        "Силовое поле (как Силовой Щит корбука с рейтингом 1-55/—), не перегружается до конца боя."
      ],
      [
        "Воля Командира",
        "Капитан копит **Командование** (максимум F.b; полный запас в начале каждого боя). +1, когда союзник-Астартес в Командном Присутствии убивает Элитного противника. Траты, по одному очку: **Расширенный Обряд** — Обряды Битвы затрагивают ещё F.b союзников в этом Раунде; **Боевой Приказ** — один союзник-Астартес в Командном Присутствии сразу совершает полудействие вне очереди; **Отвага Ордена** — союзники в Командном Присутствии +10 к тестам Страха и Подавления до конца Раунда."
      ]
    ],
    "talents": [
      [
        "Tactical Doctrine / Тактическая Доктрина",
        1,
        "Прозрение, Нет",
        "Доктрины Кодекса (архетип Тактический Десантник) капитан может давать всей роте."
      ],
      [
        "Strike Fast / Бей Первым",
        2,
        "Доблесть, Нет",
        "В первый Раунд боя союзники в Командном Присутствии получают +2 к Инициативе и +10 к атакам."
      ],
      [
        "Chapter Master's Mantle / Мантия Магистра",
        3,
        "Вера, Inf 60",
        "Командное Присутствие удваивается. Раз за сессию Очко Судьбы капитана восстанавливает все Очки Судьбы союзников-Астартес."
      ],
      [
        "Lead from the Front / Впереди Строя",
        1,
        "Доблесть, Нет",
        "Союзники-Астартес, совершающие Натиск в тот же Раунд, что и капитан, получают +10 к WS до конца Раунда."
      ],
      [
        "Codex Withdrawal / Отход по Кодексу",
        2,
        "Прозрение, Нет",
        "Раз за бой до F.b союзников в Командном Присутствии могут выйти из ближнего боя без ответных атак и переместиться на SPD."
      ],
      [
        "Orbital Strike / Орбитальный Удар",
        3,
        "Вера, Inf 50, корабль Ордена на орбите",
        "Раз за сессию вызывает удар с орбиты: через 1 Раунд в выбранной точке Blast (8), 3d10+10 X, Pen 10, разброс 1d10 м."
      ]
    ]
  },
  {
    "name": "Рубикон Примарис",
    "god": "",
    "race": "Астартес (не Примарис)",
    "group": "Ветераны Астартес",
    "req": "Раса: Астартес (не Примарис). T 50, W 45, Апотекарион Ордена или Лаборатория Биологис.; 2000 xp",
    "note": "Становление: Операция занимает месяц. По её завершении персонаж проходит тест T+0, модифицированный условиями (как культивация Геносемени, корбук стр. 485). Успех — он Примарис. Провал — кома на 1d5 месяцев и повторная попытка за полную цену. Критический Провал — смерть, если её не отменят Чудесное Спасение или Божественная Защита.",
    "charBonus": "Персонаж получает все эффекты субрасы **Примарис** (глава II)",
    "freeTalents": "",
    "freeTraits": "Touched by the Fate (+1)",
    "gear": "L. Mk X Tacticus Armour",
    "traits": [
      [
        "Пересечённый Рубикон",
        "Мутации Геносемени Легиона у него ослабевают: одну из мутаций (по выбору игрока и ГМа) он больше не получает. Но рядом с теми, кто не пересёк Рубикон, его тяготит отчуждение: −5 к социальным тестам с не-Примарис Астартес."
      ],
      [
        "Наследие Двух Эпох",
        "Примарис копит **Наследие** (максимум T.b; полный запас в начале сессии, хранятся до её конца). +1, когда он применяет Old Ways или учит молодых братьев (по решению ГМа). Траты, по одному очку: **Мощь Примариса** — +1 к Unnatural S до конца Раунда; **Закалка Ветерана** — снять 1 уровень Усталости; **Память Легиона** — перебросить тест Scholastic Lore или Common Lore об Астартес."
      ]
    ],
    "talents": [
      [
        "Second Birth / Второе Рождение",
        1,
        "Стойкость, Нет",
        "Велизарианская Печь срабатывает дважды за бой."
      ],
      [
        "Old Ways / Старые Пути",
        2,
        "Вера, Нет",
        "Сохраняет традиции и связи прошлого: снимает штраф отчуждения и даёт +10 к социальным тестам со старыми Астартес."
      ],
      [
        "Magnificat Surge / Разгон Магнификата",
        2,
        "Стойкость, Нет",
        "Раз за бой свободным действием: +1 к Unnatural S и Unnatural A до конца следующего Хода, после чего персонаж получает 1 Усталость."
      ],
      [
        "Bridge of Generations / Мост Поколений",
        2,
        "Вера, Old Ways",
        "Союзники-Астартес первых поколений в Командном Присутствии получают +10 к Морали и могут использовать его Доктрины и Обряды, как Примарис."
      ],
      [
        "Veteran of Two Eras / Ветеран Двух Эпох",
        3,
        "Чистота, Inf 40",
        "Может носить Терминаторскую броню и доспехи Mk I–VIII: магистр-кузнец подгоняет к ним Чёрный Панцирь. Сохраняет все Таланты брони, полученные до Рубикона."
      ]
    ]
  },
  {
    "name": "Исповедник",
    "god": "",
    "race": "Человек",
    "group": "Экклезиархия",
    "req": "Архетип Проповедник или признание Экклезиархии. F 45, W 40, Command+10, Common Lore (Imperial Creed)+20, Forbidden Lore (Heresy).; 2000 xp",
    "note": "Становление: Исповедника посвящает высший клирик или Инквизиция, которой он служит. Он получает право вести расследования веры, принимать исповедь и назначать покаяние, но не неограниченную власть над чужими приходами.",
    "charBonus": "+5 F, +3 W",
    "freeTalents": "Exorcist, Iron Discipline, Peer (Экклезиархия)",
    "freeTraits": "Touched by the Fate (+1)",
    "gear": "Розарий, Священное Писание (Best.Q), церемониальные ризы",
    "traits": [
      [
        "Голос Исповедника",
        "Пока действует его Молитва, союзники в её области могут использовать W Исповедника вместо своего для первого теста Страха или Подавления за сцену. Это не распространяется на существ, неспособных понять обращение."
      ],
      [
        "Обличение Ереси",
        "После успешного теста Scrutiny или Forbidden Lore (Heresy), выявившего ложь или еретическое учение, Исповедник получает +10 к следующему социальному тесту против разоблачённого и его слушателей."
      ],
      [
        "Пламенная Проповедь",
        "Исповедник копит **Пыл** (максимум F.b; полный запас в начале сцены, остаток сгорает в её конце). +1 за каждую успешно прочитанную Молитву и за каждую разоблачённую ересь (Обличение Ереси). Траты, по одному очку: **Глас Трона** — область действующей Молитвы удваивается; **Огонь Слова** — союзники в области Молитвы +10 к тестам Страха и Шока до конца сцены; **Проклятие Еретику** — один еретик, слышащий Исповедника, проходит тест Страха (1)."
      ]
    ],
    "talents": [
      [
        "Утешение Осуждённого",
        1,
        "Вера, Нет",
        "Час исповеди и успешный тест Charm снимают союзнику 1 пункт Безумия, полученный в текущей сессии; на одного персонажа действует раз за сессию."
      ],
      [
        "Непреклонный Пастырь",
        2,
        "Стойкость, Нет",
        "Исповедник и союзники под его Молитвой получают +10 против попыток убеждения, обмана и запугивания."
      ],
      [
        "Торжественная Анафема",
        3,
        "Вера, Exorcist",
        "Молитва «Катехизис Изгнания» читается полудействием; её бонус по-прежнему входит в общий предел Молитв."
      ],
      [
        "Fiery Rhetoric / Пламенная Риторика",
        2,
        "Доблесть, Charm+10",
        "Перед боем тест Charm+0: при успехе до F.b союзников получают Hatred к одной названной группе врагов до конца боя. Не суммируется с уже имеющимся Hatred к той же группе."
      ],
      [
        "Penitent Confession / Исповедь Кающегося",
        3,
        "Вера, Inf 40",
        "Раз за сессию час исповеди снимает союзнику 1d5 Порчи, полученной в этой сессии. Взамен Исповедник назначает покаяние; невыполненное покаяние — Прегрешение."
      ]
    ]
  },
  {
    "name": "Миссионер",
    "god": "",
    "race": "Человек",
    "group": "Экклезиархия",
    "req": "Архетип Проповедник или разрешение Миссионариата. F 40, P 35, Survival, Charm+10, Common Lore (Imperial Creed)+10.; 1500 xp",
    "note": "Становление: Миссионер получает от Миссионариата или вольного торговца направление к неизведанному миру. Его успех измеряют не только обращённые общины, но и сведения, которые удаётся доставить Империуму.",
    "charBonus": "+3 F, +3 P, +2 T",
    "freeTalents": "Polyglot, Resistance (Poisons), Talented (Survival)",
    "freeTraits": "",
    "gear": "Survival Suit, переводческий Лексмеханик, копии Катехизиса на простом готике",
    "traits": [
      [
        "Слово среди Чужих",
        "После часа мирного общения Миссионер может объяснить простые понятия Имперского Культа через тест Charm+0 даже без общего языка. При успехе слушатели считаются понимающими его Молитвы до конца сцены; это не даёт им общего знания языка."
      ],
      [
        "Путь Первого Контакта",
        "Миссионер получает +10 к тестам Charm, Inquiry и Survival во время первого мирного контакта с изолированной культурой. Он не получает этот бонус после начала боевых действий."
      ],
      [
        "Паства",
        "Миссионер копит **Обращённые** (максимум F.b; полный запас в начале сессии, хранятся до её конца). +1 за каждый успешный тест Charm, обративший человека или общину в Имперский Культ. Траты, по одному очку: **Проводник** — обращённый местный даёт +10 к Survival или Inquiry на эту сцену; **Защитники Веры** — обращённые встают на защиту: Миньон-Орда Магнитуды 5×F.b с Fanatic на одну сцену; **Мирный Знак** — враждебная община прежде нападения выслушает Миссионера (ГМ не начинает бой без тестов)."
      ]
    ],
    "talents": [
      [
        "Живой Катехизис",
        1,
        "Вера, Нет",
        "Раз за сессию после часа наставления до F.b слушателей могут повторить одну известную Миссионеру Молитву, но самостоятельно читать её не могут."
      ],
      [
        "Проводник и Пастырь",
        2,
        "Прозрение, Нет",
        "Союзники под «Молитвой Странника» получают +10 к навигации и не страдают от обычных потерь направления в исследуемой местности."
      ],
      [
        "Общая Вера",
        2,
        "Вера, Миссионерский Путь",
        "Раз за сцену Миссионер может повторить проваленный тест Молитвы, адресованной представителям местного культа."
      ],
      [
        "Fearless Witness / Бесстрашный Свидетель",
        1,
        "Стойкость, Нет",
        "+10 к тестам против Страха перед ксеносами и чуждыми существами. Дикари и члены местных культов получают −10 к Запугиванию против него."
      ],
      [
        "Convert the Masses / Обращение Масс",
        3,
        "Вера, Inf 35",
        "После недели проповеди и теста Charm−10 обращённая община даёт ему Миньон-Орду новообращённых (Магнитуда 15, Fanatic). Орда следует за ним, пока он остаётся с общиной."
      ]
    ]
  },
  {
    "name": "Диалогус",
    "god": "",
    "race": "Человек, только женщины",
    "group": "Экклезиархия",
    "req": "Архетип Сестра Битвы или Госпитальер, либо признание Орденов Диалогус. I 40, F 35, Linguistics (High Gothic)+10, два дополнительных языка, Scholastic Lore (любое)+10.; 1500 xp",
    "note": "Становление: Сестра проходит обучение в небоевом Ордене Диалогус и получает доступ к архивам, посольствам и экспедициям. Она остаётся служительницей Экклезиархии, а не универсальным криптографом любого тайного шифра.",
    "charBonus": "+5 I, +3 F",
    "freeTalents": "Total Recall, Polyglot, Talented (Linguistics)",
    "freeTraits": "",
    "gear": "Лексмеханик (Best.Q), дата-тиара, санкционированные переводы Писания",
    "traits": [
      [
        "Смысл и Подтекст",
        "При успешном изучении неизвестного текста Диалогус получает дополнительно один верный вывод о его происхождении, назначении или намеренных искажениях. ГМ сообщает его без дополнительного теста."
      ],
      [
        "Единый Катехизис",
        "Раз за сцену Диалогус может перед чтением Молитвы перевести её слушателям. При успешном тесте Linguistics+0 языковой барьер не мешает действию этой Молитвы."
      ],
      [
        "Сила Слова",
        "Диалогус копит **Слово** (максимум I.b; полный запас в начале сцены, остаток сгорает в её конце). +1 за каждый успешный тест Linguistics или перевод для союзника. Траты, по одному очку: **Устами Диалогус** — союзник получает +10 к Charm, Command или Intimidate, пока она говорит за него; **Безупречный Перевод** — тест Linguistics считается пройденным с 1 Успехом; **Слово Писания** — Единый Катехизис действует ещё на одну языковую группу."
      ]
    ],
    "talents": [
      [
        "Архивная Память",
        1,
        "Прозрение, Total Recall",
        "Раз за сессию получает +20 к одному тесту Scholastic Lore, если имеет хотя бы час доступа к подходящему архиву."
      ],
      [
        "Голос Переговоров",
        2,
        "Вера, Нет",
        "Во время официальных переговоров союзники, следующие её переводу и совету, получают +10 к первому тесту Charm или Deceive."
      ],
      [
        "Запретный Перевод",
        3,
        "Прозрение, I 45",
        "Может изучать еретические тексты ради анализа с +10 к тестам W против их идеологического воздействия; это не снимает обычных рисков Порчи."
      ],
      [
        "Forgery's Mark / Печать Подлога",
        1,
        "Прозрение, Нет",
        "+20 к выявлению поддельных документов, печатей и ложных переводов."
      ],
      [
        "Voice of High Gothic / Глас Высокого Готика",
        2,
        "Чистота, Linguistics (High Gothic)+20",
        "Указ или приговор, оглашённый ею на Высоком Готике, даёт союзному представителю Экклезиархии или Инквизиции +10 к Давлению в этой сцене."
      ]
    ]
  },
  {
    "name": "Имагифер",
    "god": "",
    "race": "Человек, только женщины",
    "group": "Экклезиархия",
    "req": "Архетип Сестра Битвы. F 40, W 40, Command, True Faith, одна известная Молитва Воодушевления.; 2000 xp",
    "note": "Становление: Канонисса вручает Имагифер символ Ордена или освящённую реликвию. Потеря знамени — не просто утрата снаряжения, а тяжёлое Прегрешение, требующее покаяния.",
    "charBonus": "+5 F, +3 W",
    "freeTalents": "Iron Discipline, Unshakeable Will, Radiant Presence",
    "freeTraits": "Touched by the Fate (+1)",
    "gear": "Священное Знамя Ордена, Bolter (Good.Q), Силовая Броня Сороритас",
    "traits": [
      [
        "Знамя Ордена",
        "Пока Имагифер держит знамя видимым, союзники, видящие его в Командном Присутствии, получают +10 к тестам Страха и Подавления. Это воодушевление не суммируется с другим одинаковым бонусом Молитвы."
      ],
      [
        "Священный Центр",
        "Действующая Молитва Имагифер распространяется от знамени даже после того, как сама она замолчала. Если знамя падает, скрывается или покидает Командное Присутствие носительницы, эффект немедленно прекращается."
      ],
      [
        "Благословение Знамени",
        "Имагифер копит **Благословения** (максимум W.b; полный запас в начале каждого боя). +1, когда союзник в Командном Присутствии убивает врага, видя знамя. Траты, по одному очку: **Под Знаменем** — союзники, видящие знамя, перебрасывают проваленные тесты Страха до конца Раунда; **Отзвук Молитвы** — Священный Центр держит Молитву ещё 1 Раунд; **Знамя не Падёт** — до конца своего Хода Имагифер не опускается ниже 1 Раны."
      ]
    ],
    "talents": [
      [
        "Ни Шагу Назад",
        1,
        "Стойкость, Нет",
        "Раз за Раунд союзник в 3 м от знамени может перебросить проваленный тест Подавления."
      ],
      [
        "Образ Святого",
        2,
        "Вера, Почитание Святых",
        "Молитва, обращённая к изображённому Святому, длится дополнительный Раунд, не превышая общего максимума 5."
      ],
      [
        "Знамя Не Падёт",
        3,
        "Стойкость, W 45",
        "Получив смертельное ранение, Имагифер может потратить Очко Судьбы, чтобы удержать знамя до конца следующего Раунда; спасения от смерти это не даёт."
      ],
      [
        "Rally to the Standard / Сбор у Знамени",
        1,
        "Доблесть, Нет",
        "Союзники в Панике или Подавлении, видящие знамя, в начале своего Хода проходят повторный тест с +10."
      ],
      [
        "Simulacrum Imperialis / Симулякрум Империалис",
        2,
        "Вера, True Faith",
        "Раз за бой одна Сестра в Командном Присутствии может совершить Чудо Веры, оплатив его Очком Судьбы Имагифер вместо своего."
      ]
    ]
  },
  {
    "name": "Мистресса Репентии",
    "god": "",
    "race": "Человек, только женщины",
    "group": "Экклезиархия",
    "req": "Архетип Сестра Битвы или Репентия. WS 45, F 40, Command+10, Hatred (Еретики или Ведьмы).; 2000 xp",
    "note": "Становление: Канонисса назначает Мистрессу после испытания веры и самообладания. Она отвечает за покаянных сестёр и не может самовольно даровать им прощение.",
    "charBonus": "+5 WS, +3 F",
    "freeTalents": "Iron Discipline, Weapon Training (Eviscerator), Combat Master",
    "freeTraits": "",
    "gear": "Eviscerator (Good.Q), Neural Whip, Силовая Броня Сороритас",
    "traits": [
      [
        "Вести Покаянных",
        "Сёстры Репентии в Командном Присутствии используют W Мистрессы для тестов Страха и Подавления, если он выше. Они не получают штрафов к выполнению её приказов из-за Ярости."
      ],
      [
        "Искупление Долгом",
        "«Плач Покаяния» Мистресса может читать полудействием, если выбирает целями только себя и Сестёр Репентии. Все прочие ограничения Молитвы сохраняются."
      ],
      [
        "Плеть Покаяния",
        "Мистресса копит **Покаяние** (максимум W.b; копятся с нуля в каждом бою). +1, когда Сестра Репентии в Командном Присутствии получает Раны или погибает. Траты, по одному очку: **Ярость Покаянных** — Сёстры Репентии в Командном Присутствии +1 к Unnatural S до конца Раунда; **Боль — Молитва** — одна Репентия сразу выходит из Оглушения; **Вперёд, Грешницы!** — одна Репентия сразу совершает Натиск вне очереди."
      ]
    ],
    "talents": [
      [
        "Дисциплина Кнута",
        1,
        "Доблесть, Neural Whip",
        "Раз за Раунд успешный приказ снимает с союзной Репентии эффект Ярости без прекращения действия Frenzy, если она сама того желает."
      ],
      [
        "Единый Натиск",
        2,
        "Доблесть, Нет",
        "Когда Мистресса совершает Натиск, до F.b Репентий рядом получают +10 к тестам WS до конца Раунда."
      ],
      [
        "Долг Прежде Смерти",
        3,
        "Вера, W 45",
        "Раз за бой за Очко Судьбы Мистресса позволяет одной Репентии при смертельном ранении остаться в сознании до конца своего следующего Хода; исход ранения не отменяется."
      ],
      [
        "Lash of the Verberator / Плеть Вербератора",
        2,
        "Доблесть, Neural Whip",
        "Раз за Раунд удар нейрохлыстом по согласной Репентии даёт той одну дополнительную рукопашную атаку в этот Раунд и 1 Усталость."
      ],
      [
        "Witness of Penance / Свидетельница Покаяния",
        3,
        "Вера, Inf 35",
        "Репентии под её началом могут вернуться в Орден после 2 сражений вместо 3. Решение утверждает Канонисса."
      ]
    ]
  },
  {
    "name": "Канонисса",
    "god": "",
    "race": "Человек, только женщины",
    "group": "Экклезиархия",
    "req": "Архетип Сестра Битвы. F 50, WS 45, Inf 40, Command+20, Scholastic Lore (Tactica Imperialis)+10, признание Ордена Сороритас.; 3000 xp",
    "note": "Становление: Канониссу избирает и утверждает руководство Ордена. Персонаж без собственного Ордена может быть младшей Канониссой или командиром отдельной миссии с согласия ГМа.",
    "charBonus": "+5 F, +3 WS, +3 BS",
    "freeTalents": "Air of Authority, Frontline Commander, Iron Discipline",
    "freeTraits": "Touched by the Fate (+2)",
    "gear": "Силовая Броня Сороритас (Best.Q), Power Sword (Good.Q), Bolter (Good.Q), Розарий",
    "traits": [
      [
        "Голос Канониссы",
        "Её Молитвы затрагивают всех Сестёр Сороритас в Командном Присутствии, независимо от обычного предела целей; на прочих союзников предел действует как обычно."
      ],
      [
        "Приказ Ордена",
        "Раз за бой полным действием Канонисса отдаёт строевой приказ. До F.b союзников в Командном Присутствии могут немедленно встать или переместиться на половину своего Движения; это не даёт дополнительных атак и не позволяет выйти из вражеского ближнего боя без обычных последствий."
      ],
      [
        "Длань Ордена",
        "Канонисса копит **Длань** (максимум F.b; полный запас в начале каждого боя). +1, когда Сестра в Командном Присутствии творит Чудо Веры или убивает Элитного противника. Траты, по одному очку: **Ещё Приказ** — отдать Приказ Ордена повторно в этом бою, полудействием; **Святая Ярость** — Сёстры в Командном Присутствии +10 к WS и BS до конца Раунда; **Щит Обета** — одна Сестра в Командном Присутствии перебрасывает проваленное Избегание."
      ]
    ],
    "talents": [
      [
        "Обет Командира",
        1,
        "Вера, Нет",
        "Пока действует её Молитва, Канонисса получает +10 к Command; одинаковые бонусы не суммируются."
      ],
      [
        "Строй Сороритас",
        2,
        "Чистота, Command+20",
        "Сёстры в 5 м от двух и более союзных Сестёр получают +5 к Морали; максимум один такой бонус на персонажа."
      ],
      [
        "Во Имя Ордена",
        3,
        "Вера, Inf 50",
        "Раз за сессию Канонисса может дать одну свою известную Молитву прочитать другой Сестре; цели определяются по F читающей, а ограничение одной активной Молитвы сохраняется."
      ],
      [
        "Blessed Blade / Благословенный Клинок",
        2,
        "Чистота, Power Sword",
        "Её силовой меч получает +1 Dmg и Sanctified."
      ],
      [
        "Lead the Righteous / Веди Праведных",
        3,
        "Доблесть, Inf 45",
        "Раз за бой полудействием: до конца Раунда Сёстры в Командном Присутствии перебрасывают проваленные тесты попадания. Общее правило одного переброса сохраняется."
      ]
    ]
  },
  {
    "name": "Целестинка",
    "god": "",
    "race": "Человек, только женщины",
    "group": "Святые и Покаянные",
    "req": "Архетип Сестра Битвы. BS 45, WS 40, W 45, знает 2 Чуда Веры.; 2500 xp",
    "note": "Становление: Канонисса Ордена производит Сестру в Целестинки после подвига, свидетелем которого была.",
    "charBonus": "+3 WS, +3 BS, +3 W",
    "freeTalents": "Bodyguard, Fearless, Hatred (Ведьмы)",
    "freeTraits": "Touched by the Fate (+2)",
    "gear": "Силовая Броня Сороритас (Best.Q), Bolter (Best.Q), Power Sword (Good.Q)",
    "traits": [
      [
        "Священный Щит",
        "Персонаж может принимать атаки по охраняемому союзнику (Bodyguard) без траты Реакции раз в Раунд. Если он погибает, защищая этого союзника, его Мученичество (глава I) срабатывает автоматически."
      ],
      [
        "Вера Целестинки",
        "Раз за сессию может использовать Чудо Веры без траты Очка Судьбы."
      ],
      [
        "Священный Долг",
        "Целестинка копит **Долг** (максимум T.b; копятся с нуля в каждом бою). +1, когда она принимает атаку вместо охраняемого союзника. Траты, по одному очку: **Щит Веры** — +2 AP против принятого попадания (после броска урона); **Кара** — сразу одна Стандартная Атака ближнего боя по тому, кто атаковал охраняемого; **Рядом** — переместиться к охраняемому на SPD без свободных атак."
      ]
    ],
    "talents": [
      [
        "Sacresant Halo / Ореол Сакресанты",
        2,
        "Вера, Нет",
        "Щит Сакресанты: как Storm Shield, против демонов +2 к его рейтингу."
      ],
      [
        "Living Wall / Живая Стена",
        2,
        "Стойкость, Нет",
        "Целестинки в 3 м от персонажа получают +10 к Избеганию."
      ],
      [
        "Hand of the Canoness / Рука Канониссы",
        3,
        "Чистота, Inf 35",
        "Может отдавать Очки Судьбы Сёстрам в Командном Присутствии."
      ],
      [
        "Unquestioning Duty / Беспрекословный Долг",
        1,
        "Стойкость, Нет",
        "Иммунна к Подавлению, пока охраняемый ею союзник находится в 5 м."
      ],
      [
        "Geminae Superia / Геминэ Супериа",
        2,
        "Вера, Inf 30",
        "Охраняя Благословлённого или Живого Святого, получает его Ореол Святости как собственный трейт и +10 к Избеганию."
      ]
    ]
  },
  {
    "name": "Репентия",
    "god": "",
    "race": "Человек, только женщины",
    "group": "Святые и Покаянные",
    "req": "Архетип Сестра Битвы или Госпитальер. Тяжкое Прегрешение или приговор Сестёр.; 1500 xp",
    "note": "Становление: Сестру лишают имени и брони. Её ведёт Мистресса Репентии, хлыст которой не даёт ей остановиться.",
    "charBonus": "+5 S, +5 WS, −5 F",
    "freeTalents": "Frenzy, Berserk Charge, Weapon Training (Eviscerator), Die Hard",
    "freeTraits": "Unnatural T (+1), Zealot",
    "gear": "Eviscerator (Good.Q), лохмотья. Броню носить не может",
    "traits": [
      [
        "Жажда Искупления",
        "Не может отступать и игнорирует Страх, Шок и Подавление. Пока Раны ниже половины, получает +2 к Unnatural S."
      ],
      [
        "Смертью Искуплённая",
        "Погибнув в бою, Репентия считается искупившей вину: её имя возвращают, а Мученичество (глава I) срабатывает автоматически. Выжив после 3 сражений по решению Мистрессы, она может вернуться в Орден, сохранив Таланты архетипа."
      ],
      [
        "Кровь Покаяния",
        "Репентия копит **Кровь** (максимум T.b; копятся с нуля в каждом бою). +1 за каждое попадание, нанёсшее ей Раны. Траты, по одному очку: **Искупительный Удар** — +1d10 урона следующей рукопашной атакой; **Не Сейчас** — игнорировать эффект Критического Урона, кроме смерти и потери конечности; **Неистовство** — одна дополнительная рукопашная атака в этот Ход."
      ]
    ],
    "talents": [
      [
        "Sweeping Penance / Размашистое Покаяние",
        1,
        "Доблесть, Нет",
        "Эвисцератор получает Blast (2) в рукопашной."
      ],
      [
        "Pain is Prayer / Боль — Молитва",
        2,
        "Стойкость, Нет",
        "Каждый раз, получая непоглощённый урон, получает +1 к урону следующей атаки (до +5)."
      ],
      [
        "Penitent's Endurance / Выносливость Покаяния",
        1,
        "Стойкость, Нет",
        "Игнорирует штрафы от первых 2 пунктов Усталости."
      ],
      [
        "Blood Offering / Кровь в Уплату",
        2,
        "Вера, Нет",
        "Убив в рукопашной еретика, мутанта или демона, снимает 1 Порчу. Не больше 3 Порчи за сессию."
      ],
      [
        "Sanctified by Pain / Освящённая Болью",
        3,
        "Вера, W 40",
        "Пока у неё Отрицательные Раны, её рукопашные атаки получают Sanctified и +2 Dmg, а сама она не теряет сознания до конца боя. Смерть наступает по обычным правилам."
      ]
    ]
  },
  {
    "name": "Благословлённый",
    "god": "",
    "race": "любая имперская",
    "group": "Святые и Покаянные",
    "req": "Знает 3 Чуда Веры, Inf 30, Добродетель Вера, Cor не выше 10.; 3000 xp",
    "note": "Становление: Чудо происходит при свидетелях и разносится по округе. Экклезиархия начинает дознание.",
    "charBonus": "+5 W, +5 F",
    "freeTalents": "Radiant Presence",
    "freeTraits": "Blessed, Touched by the Fate (+2)",
    "gear": "",
    "traits": [
      [
        "Ореол Святости",
        "Союзники в Командном Присутствии получают +10 к тестам против Страха и Порчи. Демоны и псайкеры-еретики в его присутствии — −10 ко всем тестам."
      ],
      [
        "Путь к Беатификации",
        "Открывает путь к Возвышению в Живого Святого (глава VII). Каждый раз, совершая Чудо Веры при свидетелях, получает +1 Inf. Каждое Прегрешение — −2 Inf."
      ],
      [
        "Благодать",
        "Благословлённый копит **Благодать** (максимум W.b; полный запас в начале сессии, хранятся до её конца). +1 за каждое Чудо Веры при свидетелях. Траты, по одному очку: **Исцеляющее Касание** — союзник, которого он касается, восстанавливает 1d10 Ран; **Свет Веры** — союзники в Командном Присутствии +10 к тестам против Порчи до конца сцены; **Изыди** — демон в поле зрения проходит тест Страха (2) или отступает от него на SPD."
      ]
    ],
    "talents": [
      [
        "Hands of Healing / Целящие Руки",
        2,
        "Вера, Нет",
        "Чудо Веры «Милость Императора» восстанавливает дополнительно W.b Ран."
      ],
      [
        "Pilgrim Host / Пилигримы",
        2,
        "Вера, Inf 35",
        "За ним следует толпа пилигримов — Миньон-Орда (Магнитуда 20) с Fanatic."
      ],
      [
        "Martyr's Shroud / Саван Мученика",
        3,
        "Вера, Inf 50",
        "Раз за сессию: Чудесное Спасение не уменьшает Влияние, а увеличивает его на 1d10."
      ],
      [
        "Aura of Purity / Аура Чистоты",
        2,
        "Вера, Нет",
        "Союзники в Командном Присутствии получают вдвое меньше Порчи (окр.▼) от Страха, демонов и варп-явлений."
      ],
      [
        "Prophetic Dreams / Пророческие Сны",
        3,
        "Прозрение, Inf 40",
        "Раз за сессию ГМ отвечает «да» или «нет» на один вопрос о будущем. Ответ правдив, но может быть неполным."
      ]
    ]
  },
  {
    "name": "Дознаватель",
    "god": "",
    "race": "Человек",
    "group": "Инквизиция",
    "req": "Архетип Аколит Инквизиции или Inf 25. Покровитель-Инквизитор.; 1500 xp",
    "note": "Становление: Инквизитор официально берёт персонажа в ученики и выдаёт ему знак Ордоса.",
    "charBonus": "+3 P, +3 I, +3 W",
    "freeTalents": "Peer (Inquisition), Air of Authority",
    "freeTraits": "Touched by the Fate (+1)",
    "gear": "Инсигния Ордоса, Bolt Pistol (Good.Q) или Hotshot Pistol",
    "traits": [
      [
        "Голос Мастера",
        "Персонаж может применять Давление и Реквизицию от имени своего Инквизитора, используя его Inf вместо своего. Злоупотребление — Прегрешение, а ответ придётся держать перед мастером."
      ],
      [
        "Мандат Мастера",
        "Дознаватель копит **Мандат** (максимум Inf.b; полный запас в начале сессии, хранятся до её конца). +1, когда он выполняет поручение своего Инквизитора (по решению ГМа). Траты, по одному очку: **Розетта** — +20 к одному тесту Intimidate или Command против имперца; **Именем Мастера** — одно Давление без теста против имперца с Inf ниже Inf Инквизитора; **Доклад** — связаться с Инквизитором и получить один ответ или распоряжение."
      ]
    ],
    "talents": [
      [
        "Investigator / Следователь",
        1,
        "Прозрение, Нет",
        "Удваивает Успехи в Исследованиях, связанных с ересью, ксеносами или демонами."
      ],
      [
        "Master's Shadow / Тень Мастера",
        2,
        "Прозрение, Нет",
        "Раз за сессию за Очко Судьбы получает от мастера помощь: агента, сведения или снаряжение до R3."
      ],
      [
        "Borrowed Authority / Заёмная Власть",
        1,
        "Прозрение, Нет",
        "+10 к Interrogate и Scrutiny, когда действует по прямому поручению мастера."
      ],
      [
        "Acolyte Cell / Ячейка Аколитов",
        2,
        "Чистота, Нет",
        "Держит до 2 Миньонов-аколитов без требований по Inf."
      ],
      [
        "Rite of Ascension / Обряд Восхождения",
        3,
        "Вера, Inf 35",
        "Элитный Архетип Инквизитор стоит ему на 500 xp меньше. После 3 успешных расследований Конклав рассматривает его без поручителя."
      ]
    ]
  },
  {
    "name": "Инквизитор",
    "god": "",
    "race": "Человек (или любая — с разрешения ГМа)",
    "group": "Инквизиция",
    "req": "Дознаватель или Inf 40. Scrutiny+20, Forbidden Lore (любые 2)+20, Interrogate+10. Признание Конклава.; 3000 xp",
    "note": "Становление: Инквизитор-покровитель представляет ученика Конклаву. Если хотя бы один Инквизитор поручится за него, ученик получает розетту.",
    "charBonus": "+5 W, +5 P, +3 F",
    "freeTalents": "Paranoia, Unshakeable Will, Cover Up (на 20 Inf)",
    "freeTraits": "Touched by the Fate (+2)",
    "gear": "Инквизиторская Розетта, Bolt Pistol (Best.Q) или Inferno Pistol, Power Sword (Good.Q) или Null Rod, Carapace Armour (Best.Q) или Power Armour (лёгкая)",
    "traits": [
      [
        "Инквизиторская Розетта",
        "Давление Инквизитора действует на любого имперца с меньшим Inf, вне любой вертикали власти. Реквизиция получает +20. Отказ подчиниться Розетте — ересь, и тот, кто отказал, это знает."
      ],
      [
        "Ордо",
        "Инквизитор выбирает Ордо:\n- **Еретикус** — Hatred (Еретики, Ведьмы); +20 к Допросу еретиков и к тестам против психосил еретиков;\n- **Ксенос** — Hatred (Ксеносы); Forbidden Lore (Xenos)+20; без штрафов пользуется ксенотехом;\n- **Маллеус** — Hatred (Демоны); Forbidden Lore (Daemons)+20; тест Страха против демонов с +20, и он может проводить ритуалы Экзорцизма и Изгнания без штрафа за отсутствие Чудес Веры."
      ],
      [
        "Полномочия Ордоса",
        "Инквизитор копит **Полномочия** (максимум Inf.b; полный запас в начале сессии, хранятся до её конца). +1 за раскрытый заговор, пойманного еретика или изгнанного демона. Траты, по одному очку: **Реквизиция Ордоса** — +20 к одной Реквизиции; **Именем Императора** — на сцену подчинить себе имперское подразделение (взвод, судно, отряд Арбитрес); **Печать Инквизиции** — закрыть, опечатать или изъять любой имперский объект без спора."
      ]
    ],
    "talents": [
      [
        "Inquisitorial Retinue / Свита",
        1,
        "Прозрение, Нет",
        "Персонаж может держать в свите до Inf.b Миньонов (любых имперских), игнорируя требования по Inf."
      ],
      [
        "Declare Exterminatus / Право Экстерминатуса",
        3,
        "Вера, Inf 60",
        "Может приговорить мир к уничтожению. ГМ решает, найдётся ли флот, чтобы исполнить приговор."
      ],
      [
        "Radical's Bargain / Сделка Радикала",
        2,
        "Прозрение, мировоззрение Радикал",
        "Может использовать демоническое оружие, демонхостов и ритуалы Хаоса как Радикал, но Порча от них уменьшается вдвое (окр.▼)."
      ],
      [
        "Puritan's Wrath / Гнев Пуританина",
        2,
        "Доблесть, мировоззрение Пуританин",
        "Против целей своего Ордо +2 Dmg и Преимущество на тесты Страха."
      ],
      [
        "Fortress of the Mind / Разум-Крепость",
        1,
        "Стойкость, Нет",
        "+20 к тестам против психосил контроля разума и против Запугивания."
      ],
      [
        "Chamber Militant / Палата Милитант",
        3,
        "Вера, Inf 50",
        "Раз за кампанию призывает союзников своего Ордо: отряд Караула Смерти, Серых Рыцарей или Сестёр Безмолвия. Состав и время прибытия определяет ГМ."
      ]
    ]
  },
  {
    "name": "Крестоносец",
    "god": "",
    "race": "Человек",
    "group": "Свита Инквизитора",
    "req": "WS 45, Bodyguard, Parry+10, служба Инквизитору.; 1500 xp",
    "note": "Становление: Крестоносец приносит клятву мастеру. Нарушить её — тяжкое Прегрешение.",
    "charBonus": "+5 WS, +3 T",
    "freeTalents": "Bodyguard, Counter Attack, Hatred (по выбору)",
    "freeTraits": "",
    "gear": "Storm Shield, Power Sword (Good.Q), Carapace Armour (Good.Q)",
    "traits": [
      [
        "Щит Крестоносца",
        "Поднятый Storm Shield прикрывает и охраняемого союзника в 1 м от Крестоносца. Против демонов рейтинг щита +2."
      ],
      [
        "Обет Защиты",
        "Крестоносец копит **Обет** (максимум T.b; копятся с нуля в каждом бою). +1, когда его Storm Shield отражает атаку демона или психосилу. Траты, по одному очку: **Святой Щит** — рейтинг Storm Shield +2 против одной атаки; **Удар Щитом** — сразу Shield Bash по атаковавшему, без действия; **К Мастеру** — переместиться к охраняемому Инквизитору на 2×SPD без свободных атак."
      ]
    ],
    "talents": [
      [
        "Oathsworn / Присягнувший",
        2,
        "Стойкость, Нет",
        "Пока его мастер жив и в поле зрения, Крестоносец не может быть Оглушён или испуган."
      ],
      [
        "Shield Stance / Стойка Щита",
        1,
        "Стойкость, Нет",
        "В Защитной Стойке +10 к Парированию щитом."
      ],
      [
        "Shield Bash / Удар Щитом",
        1,
        "Доблесть, Нет",
        "После успешного Парирования щитом раз в Раунд свободным действием бьёт им: 1d10+S.b I, Pen 0, Concussive (1)."
      ],
      [
        "Vow of Protection / Обет Защиты",
        2,
        "Вера, Oathsworn",
        "Раз за бой, когда охраняемый союзник получает смертельный урон в пределах SPD, Крестоносец перемещается к нему и принимает попадание как Bodyguard."
      ],
      [
        "Blade of Purgation / Клинок Очищения",
        3,
        "Доблесть, WS 55",
        "Против целей своего Hatred его рукопашные атаки получают +2 Pen и Sanctified."
      ]
    ]
  },
  {
    "name": "Вольный Торговец",
    "god": "",
    "race": "Человек",
    "group": "Вольные Торговцы",
    "req": "Inf 40, Command+20, Commerce+20. Патент Вольного Торговца (наследство или дар).; 2500 xp",
    "note": "Становление: Патент передаётся по наследству или жалуется высшей властью. Права на него оспаривают кузены, кредиторы и Инквизиция.",
    "charBonus": "+5 F, +3 I, +3 W",
    "freeTalents": "Air of Authority, Peer (Вольные Торговцы, Флот, Механикус), Radiant Presence",
    "freeTraits": "Touched by the Fate (+2)",
    "gear": "Патент, корабль династии (Книга Пустоты), Digital Weapons или Archeotech Pistol (Good.Q), Power Sword (Good.Q), Xeno Mesh (Best.Q)",
    "traits": [
      [
        "Патент",
        "Персонаж получает **Фактор Прибыли** (Книга Пустоты) 30 и Свиту — до F.b Миньонов-людей без требований по Inf. Его Давление действует на любого имперца за пределами Империума."
      ],
      [
        "Корона Изгнанника",
        "Вне пространства Империума персонаж может объявить мир своим доменом. Его законы там — Лекс Империалис."
      ],
      [
        "Удача Династии",
        "Вольный Торговец копит **Удача** (максимум F.b; полный запас в начале сессии, хранятся до её конца). +1 за выгодную сделку, новый торговый путь или открытый мир. Траты, по одному очку: **Счастливый Случай** — перебросить тест Приобретения или Торговли; **Сделка Века** — +10 к одному тесту Commerce, Charm или Deceive в переговорах; **Верная Свита** — член Свиты появляется там, где нужен, в пределах корабля или колонии."
      ]
    ],
    "talents": [
      [
        "Into the Unknown / В Неведомое",
        1,
        "Прозрение, Нет",
        "+20 к тестам Navigation (Stellar) и Survival в неисследованных системах."
      ],
      [
        "Deal of the Century / Сделка Века",
        2,
        "Чистота, Нет",
        "Раз за сессию тест Commerce+0: при успехе Фактор Прибыли +1d5."
      ],
      [
        "Dynasty / Династия",
        3,
        "Вера, Inf 55",
        "Раз за сессию может призвать флот или армию династии (масштаб — по Фактору Прибыли и решению ГМа)."
      ],
      [
        "Trader's Gambit / Ставка Торговца",
        1,
        "Чистота, Нет",
        "Раз за сессию перебрасывает проваленный тест Commerce, Charm или Command в переговорах."
      ],
      [
        "Xenos Dealings / Сделки с Чужими",
        2,
        "Прозрение, Inf 45",
        "Реквизиция ксенотеха без Прегрешения. Если о сделке узнаёт Инквизиция, Торговец теряет 1d5 Inf."
      ]
    ]
  },
  {
    "name": "Сенешаль",
    "god": "",
    "race": "Человек",
    "group": "Свита Вольного Торговца",
    "req": "Inquiry+10, Commerce+10, Deceive+10, служба Вольному Торговцу.; 1500 xp",
    "charBonus": "+5 I, +3 F",
    "freeTalents": "Clues From the Crowd, Peer (Underworld), Cover Up",
    "freeTraits": "",
    "gear": "Needler Pistol (Good.Q), Mesh Armour, Data-slate (Best.Q)",
    "traits": [
      [
        "Сеть Агентов",
        "Раз за сессию тест Inquiry+0: Успехи — число полезных сведений о любом человеке или организации в пределах досягаемости корабля. Может тратить Фактор Прибыли Торговца как Inf для Реквизиции."
      ],
      [
        "Нити Влияния",
        "Сенешаль копит **Связи** (максимум I.b; полный запас в начале сессии, хранятся до её конца). +1 за каждого нового полезного должника или осведомителя. Траты, по одному очку: **Нужный Человек** — найти нужного специалиста или чиновника за одну сцену; **Долговая Расписка** — +20 к Charm или Intimidate против того, кто должен династии; **Тишина** — одно событие не попадает в слухи и доклады (по решению ГМа)."
      ]
    ],
    "talents": [
      [
        "Ledger of Debts / Книга Долгов",
        2,
        "Прозрение, Нет",
        "Раз за сессию находит компромат или долг, позволяющий провести Давление на цель с Inf выше своего."
      ],
      [
        "Silver Tongue / Серебряный Язык",
        1,
        "Чистота, Нет",
        "+10 к Charm и Deceive, когда говорит от имени своего Торговца."
      ],
      [
        "Web of Intrigue / Паутина Интриг",
        2,
        "Прозрение, Нет",
        "+20 к Inquiry о заговорах против Торговца. За Очко Судьбы узнаёт о покушении на него за сцену до того, как оно случится."
      ],
      [
        "Bought Silence / Купленное Молчание",
        2,
        "Чистота, Нет",
        "Тратит 1 Фактор Прибыли, чтобы сделка или событие не попали в отчёты: расследование Администратума и Инквизиции получает −20."
      ],
      [
        "Master of Coin / Хозяин Казны",
        3,
        "Вера, Inf 40",
        "Раз за сессию Реквизиция Торговца, проводимая через Сенешаля, получает +20."
      ]
    ]
  },
  {
    "name": "Мастер Оружия",
    "god": "",
    "race": "любая имперская",
    "group": "Свита Вольного Торговца",
    "req": "WS 40, BS 40, Command+10, служба Вольному Торговцу.; 1500 xp",
    "charBonus": "+3 WS, +3 BS, +3 T",
    "freeTalents": "Bodyguard, Frontline Commander, Weapon Training (любые 2)",
    "freeTraits": "",
    "gear": "оружие до R3 (Good.Q), Carapace Armour (Good.Q)",
    "traits": [
      [
        "Дружина",
        "Командует до F.b×5 вооружённых бойцов (Орда или Миньоны) без требований по Inf. В абордаже его люди получают +10 к атакам."
      ],
      [
        "Муштра",
        "Мастер Оружия копит **Муштра** (максимум T.b; полный запас в начале каждого боя). +1, когда его дружина выдерживает тест Подавления или Страха. Траты, по одному очку: **Залп!** — дружина в Командном Присутствии бьёт залпом: +1 к Магнитуде урона Орды; **Держать Строй** — дружина игнорирует Подавление до конца Раунда; **Последний Рубеж** — сам Мастер получает +10 к WS и Избеганию до конца Раунда."
      ]
    ],
    "talents": [
      [
        "Weapon Master / Мастер Оружия",
        2,
        "Чистота, Нет",
        "Выбирает тип оружия: +10 к атакам и +1 Dmg этим типом."
      ],
      [
        "Boarding Master / Мастер Абордажа",
        1,
        "Доблесть, Нет",
        "+10 к атакам в тесных пространствах: коридорах корабля, туннелях, отсеках."
      ],
      [
        "Armsman Drill / Муштра Дружины",
        2,
        "Чистота, Нет",
        "Его дружина получает +10 BS при залповой стрельбе по одной цели."
      ],
      [
        "Personal Guard / Личная Охрана",
        2,
        "Стойкость, Нет",
        "Раз в Раунд защищает своего Торговца как Bodyguard, не тратя Реакцию."
      ],
      [
        "Last Line / Последний Рубеж",
        3,
        "Доблесть, WS 50",
        "Раз за бой: пока Торговец в 5 м, Мастер Оружия получает Unnatural WS (+2) до конца боя."
      ]
    ]
  },
  {
    "name": "Пустотный Магистр",
    "god": "",
    "race": "Человек",
    "group": "Свита Вольного Торговца",
    "req": "Operate (Voidship)+20 или Navigation (Stellar)+20, служба Вольному Торговцу.; 1500 xp",
    "charBonus": "+5 A, +3 I",
    "freeTalents": "Skilled Pilot (корабли), Hotshot Pilot или Gunner",
    "freeTraits": "",
    "gear": "Void Suit (Best.Q), Laspistol (Best.Q)",
    "traits": [
      [
        "Сердце Корабля",
        "Пока он на мостике, корабль династии получает +10 к тестам маневра или стрельбы (выбор в начале боя). За Очко Судьбы переброс одного теста корабля."
      ],
      [
        "Чутьё Пустоты",
        "Пустотный Магистр копит **Чутьё** (максимум P.b; полный запас в начале каждого боя). Тратится в корабельном бою; +1, когда корабль уклоняется от залпа. Траты, по одному очку: **Манёвр Уклонения** — перебросить тест манёвра корабля; **Точный Расчёт** — +10 к одному залпу корабля; **На Таран** — +1d10 урона Прочности при таране."
      ]
    ],
    "talents": [
      [
        "Void Instinct / Чутьё Пустоты",
        1,
        "Прозрение, Нет",
        "+10 к Operate (Voidship) и Navigation (Stellar) в астероидах, туманностях и минных полях."
      ],
      [
        "Crack Gunner / Меткий Канонир",
        1,
        "Чистота, Нет",
        "Корабельные орудия под его прямым командованием игнорируют штраф за Дальнюю Дистанцию."
      ],
      [
        "Evasive Manoeuvre / Противоракетный Манёвр",
        2,
        "Чистота, Нет",
        "Раз за корабельный бой одна атака по кораблю династии бросается с −20."
      ],
      [
        "Machine Spirit's Favour / Милость Духа Машины",
        2,
        "Вера, Tech-Use+10",
        "Раз за сессию тест Tech-Use+0: машинный дух корабля восстанавливает 1d5 Прочности или снимает один Критический Эффект корабля."
      ],
      [
        "Ramming Speed / Таранный Ход",
        3,
        "Доблесть, Operate (Voidship)+30",
        "Таран кораблём династии наносит +1d10 урона Прочности, а первый Критический Эффект своего корабля от тарана игнорируется."
      ]
    ]
  },
  {
    "name": "Примарис-Псайкер",
    "god": "",
    "race": "Человек",
    "group": "Санкционированные Мистики",
    "req": "Архетип Санкционированный Псайкер или Астропат. PR 4, W 50, Psyniscience+20.; 2500 xp",
    "charBonus": "+5 W, +3 F",
    "freeTalents": "Psy Rating (+1), Strong Minded, Warp Conduit или Warp Sense",
    "freeTraits": "Touched by the Fate (+1)",
    "gear": "Force Staff (Best.Q), Laspistol (Best.Q), Psy-focus",
    "traits": [
      [
        "Хор Псайкеров",
        "При использовании Пути Силы «Психический Хор» (корбук, стр. 291) Примарис-Псайкер получает +1 эPR за каждого санкционированного хориста в Командном Присутствии, максимум до удвоения собственного PR. Хористы расходуют действия и выполняют все требования Хора; при Прорыве урон делится между всеми участниками. Без действующего Хора этот Трейт не даёт бонуса."
      ],
      [
        "Санкционированная Мощь",
        "Примарис-Псайкер копит **Мощь** (максимум W.b; полный запас в начале каждого боя). Тратится только на психосилы. Траты, по одному очку: **Направленный Поток** — +1 эPR к одной психосиле; **Дисциплина Схоластики** — −10 к броску по таблице Феноменов; **Быстрое Плетение** — манифестировать вторую психосилу полудействием в этот Ход."
      ]
    ],
    "talents": [
      [
        "Psychic Lash / Психический Хлыст",
        2,
        "Прозрение, Нет",
        "Наносит урон психосилами по Орде, удваивая потерю Магнитуды."
      ],
      [
        "Nightshroud / Ночной Покров",
        3,
        "Вера, PR 5",
        "Союзники в его Командном Присутствии получают −PR×3 к попаданию по ним дальнобойными атаками."
      ],
      [
        "Under the Commissar's Eye / Под Надзором",
        1,
        "Стойкость, Нет",
        "Пока рядом Комиссар или Надзиратель (глава V), перебрасывает первый бросок Феномена за бой."
      ],
      [
        "Lightning Arc / Дуга Молний",
        2,
        "Доблесть, PR 4",
        "Его психосилы типа Атака могут получить Shocking и +бPR Pen (по выбору при манифестации)."
      ],
      [
        "Psychic Maelstrom / Психический Вихрь",
        3,
        "Доблесть, PR 6",
        "Раз за бой: атакующая психосила по Орде получает Blast +бPR, а Орда теряет ещё 1d10 Магнитуды."
      ]
    ]
  },
  {
    "name": "Мастер Хора",
    "god": "",
    "race": "Человек",
    "group": "Санкционированные Мистики",
    "req": "Архетип Астропат. PR 3, W 45, Command+10, Psyniscience+20.; 2000 xp",
    "note": "Становление: Схоластика Псайкана назначает его главой астропатического хора. Хор — от пяти до сотни астропатов.",
    "charBonus": "+5 W, +3 F",
    "freeTalents": "Psy Rating (+1), Iron Discipline",
    "freeTraits": "Touched by the Fate (+1)",
    "gear": "",
    "traits": [
      [
        "Голос Хора",
        "Пока хор (5+ астропатов) с ним, Астральная Телепатия персонажа получает +2 эPR. Искажение посланий (глава V) бросается с −2, а Прорыв при отправке послания поражает хор, а не его. Без хора — обычный астропат."
      ],
      [
        "Тысяча Голосов",
        "Мастер Хора копит **Голоса** (максимум W.b; полный запас в начале сессии, хранятся до её конца). +1 за каждое послание, отправленное без Искажения. Траты, по одному очку: **Чистый Канал** — снизить степень Искажения послания на одну; **Слаженный Хор** — +1 эPR Астральной Телепатии на одно послание; **Щит Хора** — хор принимает на себя Прорыв Варпа персонажа (ГМ решает, кто из хора погиб)."
      ]
    ],
    "talents": [
      [
        "Choir Discipline / Дисциплина Хора",
        2,
        "Чистота, Нет",
        "Раз в сессию может перебросить бросок по таблице Искажений."
      ],
      [
        "Thousand Voices / Тысяча Голосов",
        3,
        "Вера, PR 4",
        "С хором 20+ отправляет послание через сектор, а не систему; цена для него — 1 Усталость вместо теста потери W."
      ],
      [
        "Choir Rota / Посменный Хор",
        1,
        "Стойкость, Нет",
        "Усталость от долгой Астральной Телепатии он может распределять между хористами."
      ],
      [
        "Bound Chorus / Связанный Хор",
        2,
        "Вера, Нет",
        "Астропаты хора в его Командном Присутствии получают +10 против Одержимости и Прорывов."
      ],
      [
        "Astral Interception / Астральный Перехват",
        3,
        "Прозрение, PR 5",
        "Тест Psyniscience−20 перехватывает чужое астропатическое послание в системе. Прочесть его символы — отдельный тест Scholastic Lore (Cryptology)."
      ]
    ]
  },
  {
    "name": "Корабельный Астропат",
    "god": "",
    "race": "Человек",
    "group": "Санкционированные Мистики",
    "req": "Архетип Астропат. PR 2, Operate (Voidship) или Navigation (Warp), служба на корабле.; 1500 xp",
    "charBonus": "+5 W, +3 P",
    "freeTalents": "Light Sleeper, Warp Sense",
    "freeTraits": "Touched by the Fate (+1)",
    "gear": "",
    "traits": [
      [
        "Маяк Пустоты",
        "Пока корабль в Варпе, Навигатор, работающий с персонажем, получает +10 к Navigation (Warp). За 1 Раунд до пробоя поля Геллера персонаж чувствует его и может поднять тревогу. Безумие от варп-перехода (глава VII) для него уменьшается вдвое."
      ],
      [
        "Нить Маяка",
        "Астропат копит **Нить** (максимум W.b; полный запас в начале сессии, хранятся до её конца). +1 за каждые сутки варп-перехода без происшествий. Траты, по одному очку: **Голос в Буре** — Навигатор перебрасывает тест Navigation (Warp); **Чутьё Демона** — заранее узнать о прорыве Поля Геллера (ГМ предупреждает за 1 Раунд); **Сигнал Бедствия** — послание с корабля в Варпе без штрафа за варп-бурю."
      ]
    ],
    "talents": [
      [
        "Astral Tether / Астральный Трос",
        2,
        "Прозрение, Нет",
        "Принимает послания на корабле в Варпе (обычно это невозможно) с −20."
      ],
      [
        "Gellar Whisper / Шёпот Геллера",
        3,
        "Стойкость, PR 3",
        "Раз за переход может заменить результат таблицы событий Варпа корбука на соседний."
      ],
      [
        "Distress Choir / Сигнал Бедствия",
        1,
        "Вера, Нет",
        "Если корабль в смертельной опасности, послание бедствия отправляется без теста потери W."
      ],
      [
        "Daemon Scent / Чуткость к Скверне",
        2,
        "Прозрение, Нет",
        "+20 к Psyniscience на борту своего корабля: чует демонов, Одержимых и варп-разрывы в отсеках."
      ],
      [
        "Voice in the Storm / Голос в Шторме",
        3,
        "Вера, PR 4",
        "Раз за переход: если Навигатор потерял Астрономикон, астропат ведёт корабль к ближайшему хору. Navigation (Warp) возможна с −20."
      ]
    ]
  },
  {
    "name": "Боевой Астропат",
    "god": "",
    "race": "Человек",
    "group": "Санкционированные Мистики",
    "req": "Архетип Астропат. PR 2, Common Lore (War), Scholastic Lore (Tactica Imperialis).; 1500 xp",
    "charBonus": "+3 W, +3 I",
    "freeTalents": "Vox Discipline (глава IV), Combat Formation",
    "freeTraits": "Touched by the Fate (+1)",
    "gear": "",
    "traits": [
      [
        "Психический Вокс",
        "Связывает до W.b офицеров и сержантов телепатической сетью на расстоянии до PR км. Команды по сети не глушатся, а Командная Дистанция для них не действует. Если в сети кто-то гибнет, персонаж проходит тест W+0, иначе 1 Усталость."
      ],
      [
        "Психическая Сеть",
        "Боевой Астропат копит **Сеть** (максимум W.b; полный запас в начале каждого боя). Тратится в бою; +1 за каждый вражеский замысел, раскрытый через Enemy Minds. Траты, по одному очку: **Безмолвный Приказ** — приказ по сети исполняется на 1 Раунд раньше (сразу); **Общее Зрение** — союзник в сети видит то, что видит другой, — без штрафов за слепую стрельбу до конца Раунда; **Щит Разума** — союзник в сети +20 к тесту против психосилы."
      ]
    ],
    "talents": [
      [
        "Battle Augury / Боевое Гадание",
        2,
        "Прозрение, Нет",
        "В начале боя тест Psyniscience+0: за каждый Успех один союзник в сети получает +1 к Инициативе."
      ],
      [
        "Mind Shield Net / Щит Сети",
        3,
        "Стойкость, PR 4",
        "Союзники в сети получают +PR×2 к тестам против психосил и Страха."
      ],
      [
        "Silent Orders / Безмолвные Приказы",
        1,
        "Чистота, Нет",
        "Приказы и Доктрины по Психическому Воксу передаются свободным действием."
      ],
      [
        "Enemy Minds / Чужие Мысли",
        2,
        "Прозрение, PR 3",
        "Раз за бой тест Psyniscience против W вражеского командира в PR×100 м: при успехе узнаёт его следующий приказ."
      ],
      [
        "Shared Sight / Общее Зрение",
        3,
        "Прозрение, PR 4",
        "Участники сети стреляют по цели, видимой любому из них, со штрафом −10 вместо штрафа за невидимую цель."
      ]
    ]
  },
  {
    "name": "Астропат-Трансцендент",
    "god": "",
    "race": "Человек",
    "group": "Санкционированные Мистики",
    "req": "Архетип Астропат. PR 6, W 60, Inf 35. Не меньше 50 лет службы или 100 отправленных посланий.; 3500 xp",
    "note": "Становление: Схоластика признаёт его Трансцендентом. Его послания несут печать Терры.",
    "charBonus": "+10 W, −5 T",
    "freeTalents": "Psy Rating (+1), Mental Fortitude",
    "freeTraits": "Unnatural W (+2), Touched by the Fate (+2)",
    "gear": "",
    "traits": [
      [
        "Свет Трона",
        "Трансцендент копит **Свет** (максимум W.b; полный запас в начале сессии, хранятся до её конца). +1, когда он видит Астрономикон или касается святыни Императора. Траты, по одному очку: **Маяк Душ** — все союзники в PR×10 м получают +10 к тестам против Порчи до конца сцены; **Взгляд Души** — узнать, одержим ли или осквернён человек в поле зрения; **Изгнание** — демон в PR×5 м проходит Warp Instability."
      ]
    ],
    "talents": [
      [
        "Soul Beacon / Маяк Души",
        3,
        "Вера, Нет",
        "Псайкеры-лоялисты в радиусе PR×10 м перебрасывают броски Феноменов."
      ],
      [
        "Witness of the Throne / Свидетель Трона",
        3,
        "Вера, Inf 45",
        "Раз в сессию — видение от Астрономикона: ГМ даёт честную подсказку о ближайшей угрозе."
      ],
      [
        "Soul-Sight / Зрение Души",
        2,
        "Прозрение, Нет",
        "Слепота не мешает его Awareness в радиусе PR×10 м: он видит души, а не тела. Бездушные (Парии, автоматоны) для него невидимы."
      ],
      [
        "Choir of One / Хор Одного",
        2,
        "Стойкость, Нет",
        "Отправляя послание без хора, бросает Искажение с −2, а тест потери W проходит с +10."
      ],
      [
        "The Last Message / Последнее Послание",
        3,
        "Вера, Нет",
        "Умирая, отправляет послание без теста и без Искажения через весь сектор. Оно доходит до Терры."
      ]
    ]
  },
  {
    "name": "Сестра Тишины",
    "god": "",
    "race": "Человек, только женщины",
    "group": "Санкционированные Мистики",
    "req": "Субраса Пария. WS 40, Linguistics (Battle Cant)+10, обет молчания.; 2500 xp",
    "charBonus": "+5 WS, +5 W",
    "freeTalents": "Fearless, Hatred (Ведьмы, Демоны), Weapon Training (Exotic)",
    "freeTraits": "Touched by the Fate (+1)",
    "gear": "Executioner Greatblade или Vratine Boltgun, Vratine Armour",
    "traits": [
      [
        "Обет Молчания",
        "Сестра не говорит, общаясь только жестами (Battle Cant). Её аура Парии усиливается: псайкеры в ауре получают −бPR×5 вместо −бPR×3, а демоны — −40."
      ],
      [
        "Безмолвие",
        "Сестра Тишины копит **Безмолвие** (максимум W.b; полный запас в начале каждого боя). +1, когда псайкер в её ауре проваливает манифестацию или получает Прорыв. Траты, по одному очку: **Расширенная Аура** — аура Парии вдвое шире до конца Раунда; **Пустота Внутри** — демон в ауре теряет Daemonic до конца Раунда; **Гаснущий Свет** — одна психосила в ауре гаснет немедленно."
      ]
    ],
    "talents": [
      [
        "Witchseeker / Охотница на Ведьм",
        2,
        "Прозрение, Нет",
        "Ощущает псайкеров и демонов в радиусе W.b×10 м, даже скрытых."
      ],
      [
        "Null Maiden / Нуль-Дева",
        3,
        "Стойкость, Нет",
        "Атаки по ней психосилами автоматически проваливаются."
      ],
      [
        "Silent Order / Немой Строй",
        1,
        "Чистота, Нет",
        "Союзники, знающие Battle Cant, получают её приказы беззвучно в пределах видимости, вне Командной Дистанции."
      ],
      [
        "Witch-Hunter's Blade / Клинок Охотницы",
        2,
        "Доблесть, Нет",
        "Против псайкеров и демонов +2 Dmg и +2 Pen. Псайкер, получивший от неё непоглощённый урон, теряет 1 бPR до конца Раунда."
      ],
      [
        "Oblivion Knight / Рыцарь Забвения",
        3,
        "Стойкость, Inf 35",
        "Радиус её ауры Парии удваивается. Парии-союзники в Командном Присутствии получают её Обет Молчания."
      ]
    ]
  },
  {
    "name": "Магос Эксплоратор",
    "god": "",
    "race": "Человек",
    "group": "Механикус",
    "req": "Архетип Техножрец. I 50, Tech-Use+30, Forbidden Lore (Archeotech)+20, 3 Кибернетики Механикум.; 3000 xp",
    "charBonus": "+5 I, +3 T",
    "freeTalents": "Infused Knowledge, Total Recall",
    "freeTraits": "Touched by the Fate (+1)",
    "gear": "Volkite Serpenta или Archeotech Pistol, магосский посох (Power Axe, Good.Q), 3 Мехадендрита",
    "traits": [
      [
        "Охотник за Знанием",
        "Удваивает Успехи в Исследованиях археотеха и ксенотеха. Может разбирать ксенотех без Прегрешения, хотя пуритане его за это не любят."
      ],
      [
        "Жажда Знания",
        "Магос Эксплоратор копит **Знание** (максимум I.b; полный запас в начале сессии, хранятся до её конца). +1 за каждый изученный археотех или ксенотех. Траты, по одному очку: **Свет Омниссии** — +20 к одному тесту Tech-Use или Forbidden Lore (Archeotech); **Священный Образец** — определить назначение артефакта без теста; **Сервиторы-Разведчики** — получить карту местности или схему объекта за одну сцену."
      ]
    ],
    "talents": [
      [
        "Explorator Fleet / Флот Эксплораторов",
        3,
        "Прозрение, Inf 50",
        "Получает в распоряжение флот-эксплоратор (как Вольный Торговец — Фактор Прибыли 20)."
      ],
      [
        "Archaeo-Divination / Археопрорицание",
        2,
        "Прозрение, Нет",
        "Раз за сцену тест Forbidden Lore (Archeotech)+0 позволяет определить назначение, основной риск и один безопасный способ активации неизвестного устройства."
      ],
      [
        "Survey Servitors / Сервиторы Разведки",
        1,
        "Прозрение, Нет",
        "Получает 2 сервитора-исследователя (Миньоны) с Auspex."
      ],
      [
        "Questing Mind / Ищущий Разум",
        1,
        "Стойкость, Нет",
        "+10 к Survival и к тестам против Страха в неизведанных системах и древних руинах."
      ],
      [
        "Sacred Pattern / Священный Шаблон",
        2,
        "Вера, Нет",
        "Найденный фрагмент ШСК даёт ему +1d5 Inf у Механикус и +20 к Реквизиции на мирах-кузнях до конца кампании."
      ]
    ]
  },
  {
    "name": "Магос Доминус",
    "god": "",
    "race": "Человек",
    "group": "Механикус",
    "req": "Архетип Техножрец или Скитарий. I 45, Command+10, Scholastic Lore (Tactica Imperialis)+10, Tech-Use+20.; 2500 xp",
    "charBonus": "+5 I, +3 BS, +3 F",
    "freeTalents": "Air of Authority, Combat Formation, Noospheric Communion",
    "freeTraits": "Touched by the Fate (+1)",
    "gear": "Volkite Blaster или Phosphor Serpenta, Power Axe (Good.Q), Мехадендрит управления",
    "traits": [
      [
        "Боевой Ноосферный Контур",
        "Союзники-Механикус и Скитарии в Командном Присутствии получают +10 к тестам против Подавления и могут использовать I Доминуса вместо своей для тестов инициативы. Раз в Раунд за свободное действие Доминус обозначает одну видимую цель: до его следующего Хода первая атака каждого такого союзника по ней получает +10 BS."
      ],
      [
        "Боевая Ноосфера",
        "Магос Доминус копит **Ноосфера** (максимум I.b; полный запас в начале каждого боя). +1, когда союзник-Скитарий в Командном Присутствии убивает врага. Траты, по одному очку: **Доктрина Атаки** — Скитарии в Командном Присутствии +10 к BS до конца Раунда; **Доктрина Защиты** — Скитарии в Командном Присутствии +10 к Избеганию до конца Раунда; **Перегрузка Сети** — вражеская машина или сервитор в поле зрения теряет Ход (тест Tech-Use против её Tech-Use)."
      ]
    ],
    "talents": [
      [
        "Skitarii Marshal / Маршал Скитариев",
        1,
        "Прозрение, Command+20",
        "Командует отрядом до I.b×2 Скитариев-Миньонов без учёта обычных требований Inf. Их редкое вооружение реквизируется с +10."
      ],
      [
        "Data-Smith Offensive / Наступление Датасмита",
        2,
        "Чистота, Нет",
        "Раз за бой меняет боевой протокол союзных автоматонов и сервиторов в Командном Присутствии: до конца Раунда они получают либо +10 WS, либо +10 BS."
      ],
      [
        "Master of the Legion / Владыка Легиона",
        3,
        "Вера, Inf 45",
        "Командное Присутствие удваивается для Скитариев, сервиторов и автоматонов. Раз за сессию получает подкрепление из манипулы Скитариев по согласованию с ГМом."
      ],
      [
        "Shroudpsalm / Псалом Покрова",
        1,
        "Чистота, Нет",
        "Раз за бой: Скитарии в Командном Присутствии получают +10 к Избеганию против стрельбы до конца Раунда."
      ],
      [
        "Canticle of Destruction / Канон Разрушения",
        2,
        "Доблесть, Нет",
        "Раз за бой: Скитарии в Командном Присутствии получают +1 Pen до конца Раунда."
      ]
    ]
  },
  {
    "name": "Магос Биологис",
    "god": "",
    "race": "Человек",
    "group": "Механикус",
    "req": "Архетип Техножрец. I 45, Medicae+20, Scholastic Lore (Chymistry)+10, Forbidden Lore (Astartes Implants или Genetics)+10.; 2000 xp",
    "charBonus": "+5 I, +3 W, +3 T",
    "freeTalents": "Frontline Medic, Resistance (Poisons), Total Recall",
    "freeTraits": "Touched by the Fate (+1)",
    "gear": "Медицинский Мехадендрит, Medkit (Best.Q), диагностический ауспекс, 5 доз священных стимулянтов",
    "traits": [
      [
        "Плоть и Металл",
        "Первая Помощь Биологиса восстанавливает дополнительно I.b Ран и одновременно снимает один эффект отравления или болезни, если он преуспел в противостоящем тесте Medicae. Он может обслуживать бионику и геносемя без штрафа за непрофильную специализацию."
      ],
      [
        "Коллекция Образцов",
        "Магос Биологис копит **Образцы** (максимум I.b; полный запас в начале сессии, хранятся до её конца). +1 за каждый взятый образец ткани необычного существа. Траты, по одному очку: **Сыворотка** — снять отравление или болезнь у союзника; **Стимм-Тигель** — союзник получает +10 к S или T на сцену; **Знание Плоти** — +2 к урону по существу, чей образец изучен."
      ]
    ],
    "talents": [
      [
        "Genetic Audit / Генетический Аудит",
        1,
        "Прозрение, Нет",
        "За час исследования образца определяет мутации, генетические отклонения и известные геносеменные линии тестом Medicae+0. Это не заменяет расследование происхождения образца."
      ],
      [
        "Stimm Crucible / Горнило Стимулянтов",
        2,
        "Стойкость, Trade (Chymist)",
        "Раз за бой союзник в 2 м получает +10 к следующему тесту T и игнорирует Усталость на 1 Раунд, после чего получает 1 Усталость."
      ],
      [
        "Preservation of the Gene-Seed / Сохранение Геносемени",
        3,
        "Вера, Forbidden Lore (Astartes Implants)+20",
        "Может извлечь и стабилизировать геносемя погибшего Астартеса даже в тяжёлых полевых условиях; тест Medicae−10 вместо обычных штрафов. Порча и необычные мутации могут потребовать отдельного теста."
      ],
      [
        "Biosanct Purge / Биологическая Чистка",
        1,
        "Прозрение, Нет",
        "+20 к Medicae против болезней, ядов и биооружия."
      ],
      [
        "Augmetic Graft / Пересадка Аугметики",
        2,
        "Чистота, Medicae+30",
        "+20 к тестам установки имплантов и бионики. Установка занимает вдвое меньше времени."
      ]
    ]
  },
  {
    "name": "Магос Кибернетика",
    "god": "",
    "race": "Человек",
    "group": "Механикус",
    "req": "Архетип Техножрец. I 50, Tech-Use+20, Logic+10, Forbidden Lore (Mechanicus)+20.; 2500 xp",
    "charBonus": "+5 I, +3 BS, +3 T",
    "freeTalents": "Noospheric Communion, Rite of Calibration, Technical Knock",
    "freeTraits": "Touched by the Fate (+1)",
    "gear": "Контроллер Автоматонов, Мехадендрит управления, Arc Maul (Good.Q), Data-slate (Best.Q)",
    "traits": [
      [
        "Владыка Протоколов",
        "Под его непосредственным управлением может находиться до I.b боевых автоматонов или боевых сервиторов. Раз в Раунд за свободное действие один из них повторяет проваленный тест WS или BS. Потеря управляемой машины причиняет Кибернетике 1 Усталость от ноосферного отклика."
      ],
      [
        "Канон Протоколов",
        "Магос Кибернетика копит **Протоколы** (максимум I.b; полный запас в начале каждого боя). Тратится в бою на подчинённых автоматонов и сервиторов. Траты, по одному очку: **Протокол Защитника** — автоматон +10 к Избеганию и не покидает позицию; **Протокол Завоевателя** — автоматон +10 к WS и BS до конца Раунда; **Немедленный Приказ** — один автоматон сразу совершает действие вне очереди."
      ]
    ],
    "talents": [
      [
        "Protector Protocol / Протокол Защитника",
        1,
        "Стойкость, Нет",
        "Управляемый автоматон в 3 м может Реакцией принять атаку по Кибернетике на себя, используя собственные Избегание и броню."
      ],
      [
        "Conqueror Protocol / Протокол Завоевателя",
        2,
        "Доблесть, Нет",
        "Раз за бой управляемые автоматоны получают +1 RoF или одну дополнительную рукопашную атаку до конца Раунда. После этого один из них получает эффект перегрузки по выбору ГМа."
      ],
      [
        "Sanctified Cortex / Освящённый Кортекс",
        3,
        "Вера, Tech-Use+30",
        "Автоматоны под его управлением получают +20 против Haywire, вражеского перехвата и демонического заражения. Кибернетика может отключить такую машину свободным действием, предотвращая её использование врагом."
      ],
      [
        "Mind Impulse Link / Импульсная Связь",
        1,
        "Прозрение, Нет",
        "Управляет автоматонами на расстоянии до I.b×100 м без прямой видимости."
      ],
      [
        "Doctrina Imperatives / Доктрина Императивов",
        2,
        "Чистота, Нет",
        "Смена протокола управляемых автоматонов — свободное действие."
      ]
    ]
  },
  {
    "name": "Магос Редуктор",
    "god": "",
    "race": "Человек",
    "group": "Механикус",
    "req": "Архетип Техножрец. I 45, Tech-Use+20, Scholastic Lore (Tactica Imperialis)+10, Trade (Armourer или Weaponsmith).; 2000 xp",
    "charBonus": "+5 I, +3 S, +3 T",
    "freeTalents": "Hunker Down, Jaded, Rite of Calibration",
    "freeTraits": "Touched by the Fate (+1)",
    "gear": "Arc Maul или Power Axe, Melta Bombs ×2, Auspex, Enforcer Carapace (Good.Q)",
    "traits": [
      [
        "Расчёт Разрушения",
        "После Раунда наблюдения за строением, укреплением или машиной Редуктор проходит тест Tech-Use+0. При успехе его атаки и заряды по этой цели игнорируют 2 AP или 2 Структурной Брони и наносят +2 урона. Эффект сохраняется до конца сцены."
      ],
      [
        "Уравнение Разрушения",
        "Магос Редуктор копит **Расчёт** (максимум I.b; полный запас в начале каждого боя). +1 за каждый успешный Расчёт Разрушения. Траты, по одному очку: **Точка Слома** — +1d10 урона по строению, укреплению или машине; **Корректировка Огня** — разброс артиллерии или взрывчатки −1d10 м; **Обрушение** — выбранная стена или перекрытие рушится в конце Раунда."
      ]
    ],
    "talents": [
      [
        "Siege Savant / Осадный Знаток",
        1,
        "Прозрение, Нет",
        "+20 к подготовке и обезвреживанию инженерных зарядов. Время установки рассчитанного заряда уменьшается вдвое."
      ],
      [
        "Ordnance Litany / Литания Орднанса",
        2,
        "Чистота, Нет",
        "Раз за бой тяжёлое оружие союзника в Командном Присутствии не страдает от первого перегрева или отказа."
      ],
      [
        "Earthshaker / Сотрясатель Земли",
        3,
        "Доблесть, Inf 40",
        "Раз за сессию реквизирует осадное орудие с расчётом или один полноценный артиллерийский залп; масштаб согласуется с ГМом и наличием сил Механикус."
      ],
      [
        "Breach Specialist / Мастер Пролома",
        1,
        "Доблесть, Нет",
        "+10 к попаданию по укреплениям, дверям и неподвижной технике."
      ],
      [
        "Barrage Calculus / Расчёт Залпа",
        2,
        "Прозрение, Нет",
        "Отклонение Blast-атак союзной артиллерии и гранатомётов под его наблюдением уменьшается вдвое."
      ]
    ]
  },
  {
    "name": "Лексмеханик",
    "god": "",
    "race": "Человек",
    "group": "Механикус",
    "req": "Архетип Техножрец или Адепт Администратума. I 45, Logic+20, Tech-Use+10, Scholastic Lore (любые 2)+10.; 1500 xp",
    "charBonus": "+5 I, +5 P",
    "freeTalents": "Total Recall, Infused Knowledge, Polyglot",
    "freeTraits": "Touched by the Fate (+1)",
    "gear": "Cogitator (Best.Q), имплант памяти, Data-slate (Best.Q), Servo-skull",
    "traits": [
      [
        "Абсолютный Расчёт",
        "Раз за сцену Лексмеханик задаёт ГМу один конкретный вопрос о доступных данных и получает точный ответ после теста Logic+0. При 3+ Успехах он также обнаруживает скрытую взаимосвязь или несоответствие. Ответ ограничен сведениями, которые можно извлечь из имеющихся источников."
      ],
      [
        "Ряды Данных",
        "Лексмеханик копит **Расчёты** (максимум I.b; полный запас в начале сцены, остаток сгорает в её конце). +1 за каждый подключённый когитатор или архив. Траты, по одному очку: **Вероятностный Вердикт** — ГМ называет самый вероятный исход одного плана; **Мнемоническая Выборка** — +20 к тесту Logic или Scholastic Lore; **Логистика** — союзник получает нужный предмет из запасов, если он мог там быть."
      ]
    ],
    "talents": [
      [
        "Predictive Logistics / Предсказательная Логистика",
        1,
        "Прозрение, Нет",
        "Раз за сессию до начала Реквизиции объявляет один предмет R2 или ниже заранее заготовленным; тест получает +20."
      ],
      [
        "Cogitator Uplink / Когитаторный Контур",
        2,
        "Чистота, Noospheric Communion",
        "До I.b союзников в Командном Присутствии используют его бонус к одному исследовательскому тесту за сцену, если могут получать его данные."
      ],
      [
        "Probability Verdict / Вердикт Вероятности",
        3,
        "Прозрение, Logic+30",
        "Раз за бой после теста союзника в Командном Присутствии Лексмеханик объявляет заранее рассчитанную поправку: результат теста изменяется на 10 в благоприятную сторону."
      ],
      [
        "Mnemonic Store / Мнемохранилище",
        1,
        "Прозрение, Нет",
        "Раз за сессию +20 к одному тесту Common или Scholastic Lore."
      ],
      [
        "Data Purge / Чистка Данных",
        2,
        "Чистота, Нет",
        "Тест Tech-Use стирает или шифрует архив. Попытка восстановить его получает −30."
      ]
    ]
  },
  {
    "name": "Виндикар",
    "god": "",
    "race": "Человек",
    "group": "Официо Ассасинорум",
    "req": "BS 55, P 45, A 40, Awareness+20, Stealth+20, Призыв Храма.; 3500 xp",
    "charBonus": "+5 BS, +5 P",
    "freeTalents": "Deadeye Shot, Marksman, Tracking Aim, Sharpshooter",
    "freeTraits": "Unnatural BS (+2), Unnatural P (+2), Touched by the Fate (+1)",
    "gear": "Exitus Rifle, Exitus Pistol, Spy Mask, Chameleoline Cloak (Best.Q), Синскин",
    "traits": [
      [
        "Один Выстрел",
        "Прицельный выстрел с полным прицеливанием добавляет BS.b к урону. Если такой выстрел убивает цель, союзники цели в пределах видимости проходят тест Страха (2)."
      ],
      [
        "Насест",
        "Пока Виндикар не двигается и остаётся в укрытии, тесты Awareness и Psyniscience на его обнаружение получают −40, а ауспексы и неестественные чувства должны пройти соответствующий тест с тем же штрафом. Противник, видевший, как Виндикар занимал позицию, игнорирует этот эффект. После выстрела тест на определение позиции проходит с −30 до конца следующего Хода."
      ],
      [
        "Терпение Охотника",
        "Виндикар копит **Прицел** (максимум P.b; копятся с нуля в каждом бою). +1 за каждый полный Раунд прицеливания без движения. Траты, по одному очку: **Смертельный Выстрел** — +1d10 урона прицельного выстрела; **Сквозь Укрытие** — выстрел игнорирует AP укрытия; **Экзитус** — сменить тип патрона Экзитус без действия."
      ]
    ],
    "talents": [
      [
        "Exitus Rounds / Патроны Экзитус",
        1,
        "Чистота, Нет",
        "Особые патроны (смена — свободное действие): Щитобой (игнорирует силовые поля), Турбо-пенетратор (+6 Pen), Адское пламя (Toxic (4), против органики +1d10 Dmg)."
      ],
      [
        "Patient Hunter / Терпеливый Охотник",
        2,
        "Стойкость, Нет",
        "За каждый Раунд прицеливания сверх полного — +1 Успех к следующему выстрелу (до +3)."
      ],
      [
        "Deathblow / Смертельный Выстрел",
        3,
        "Чистота, Patient Hunter",
        "Раз за сессию за Очко Судьбы прицельный выстрел по Избирательной локации автоматически наносит Экстремальный урон."
      ],
      [
        "Spymask Calibration / Настройка Маски",
        1,
        "Прозрение, Нет",
        "Spy Mask даёт +20 к выстрелам по скрытым целям и в темноте. Дым и пыль не мешают его стрельбе."
      ],
      [
        "Ricochet / Рикошет",
        2,
        "Чистота, BS 60",
        "Стреляет рикошетом по цели вне линии видимости, если знает её положение, с −20."
      ]
    ]
  },
  {
    "name": "Каллидус",
    "god": "",
    "race": "Человек",
    "group": "Официо Ассасинорум",
    "req": "A 50, F 45, Deceive+20, Acrobatics+10, Призыв Храма.; 3500 xp",
    "charBonus": "+5 A, +5 F",
    "freeTalents": "Assassin Strike, Mimic, Unremarkable, Step Aside",
    "freeTraits": "Unnatural A (+2), Touched by the Fate (+2)",
    "gear": "C'Tan Phase Knife, Neural Shredder, 6 доз Polymorphine, Синскин",
    "traits": [
      [
        "Мастер Полиморфина",
        "Полиморфин действует на Каллидуса как на женщину (корбук, стр. 283), его действие длится сутки, а изменение внешности занимает полудействие без теста. Час наблюдения позволяет скопировать внешность и голос конкретного человека. Тесты Deceive при этом получают +30."
      ],
      [
        "Удар из Маски",
        "Первая атака Каллидуса, сбросившего маскировку, считается атакой по Беспомощной цели."
      ],
      [
        "Тысяча Лиц",
        "Каллидус копит **Личины** (максимум F.b; полный запас в начале сессии, хранятся до её конца). +1 за каждую сцену, прожитую в чужой личине без разоблачения. Траты, по одному очку: **Чужой Голос** — +20 к Deceive, выдавая себя за другого; **Исчезновение** — после атаки сразу скрыться в толпе (тест Stealth +20); **Царство Хаоса** — враги в 10 м проходят тест Awareness−10 или теряют Реакцию до конца Раунда."
      ]
    ],
    "talents": [
      [
        "Reign of Confusion / Царство Смятения",
        2,
        "Прозрение, Нет",
        "Раскрывшись и убив командира, вызывает тест Паники у всех его подчинённых в Командном Присутствии."
      ],
      [
        "Thousand Faces / Тысяча Лиц",
        2,
        "Прозрение, Нет",
        "Держит в памяти до I.b готовых личин, переходя в любую без часа наблюдения."
      ],
      [
        "Phase Strike / Фазовый Удар",
        3,
        "Чистота, Нет",
        "Атака Фазовым Ножом за Очко Судьбы проходит сквозь любое Парирование и любую броню, кроме фазовой."
      ],
      [
        "Stolen Voice / Украденный Голос",
        1,
        "Чистота, Нет",
        "Отдаёт приказы голосом скопированного человека. Подчинённые выполняют их без теста, пока не возникнут сомнения (Scrutiny −20)."
      ],
      [
        "Impossible Contortion / Невозможный Изгиб",
        2,
        "Чистота, Нет",
        "+20 к освобождению из Борьбы и пут. Протискивается в отверстия на 2 Размера меньше своего."
      ]
    ]
  },
  {
    "name": "Эверсор",
    "god": "",
    "race": "Человек",
    "group": "Официо Ассасинорум",
    "req": "WS 45, A 50, T 45, Призыв Храма.; 3000 xp",
    "charBonus": "+5 WS, +5 A, +3 T",
    "freeTalents": "Frenzy, Berserk Charge, Swift Attack, Sprint, Lightning Reflexes",
    "freeTraits": "Unnatural WS (+2), Unnatural A (+2), Touched by the Fate (+1)",
    "gear": "Neuro Gauntlet, Power Sword (Good.Q), Bolt Pistol (Best.Q), 10 доз Frenzon, Синскин",
    "traits": [
      [
        "Химическое Безумие",
        "Френзон не даёт Эверсору Пост-Эффектов и Зависимости. В Ярости он сохраняет Избегание и способность выбирать цели."
      ],
      [
        "Мёртвая Рука",
        "Игнорирует Оглушение и первый Критический Эффект за бой. Умирая, взрывается: Blast (5), 2d10+5 X, Pen 4. Отменить взрыв нельзя."
      ],
      [
        "Френзон",
        "Эверсор копит **Дозы** (максимум T.b; полный запас в начале каждого боя). Тратятся только в бою. Траты, по одному очку: **Выброс** — одна дополнительная атака в этот Ход; **Перегрузка** — снять всю Усталость; **Химическая Ярость** — +1 к Unnatural S и Unnatural A до конца Раунда."
      ]
    ],
    "talents": [
      [
        "Bloodlust / Кровожадность",
        1,
        "Доблесть, Нет",
        "Каждое убийство в рукопашной даёт бесплатное полудвижение."
      ],
      [
        "Overdrive / Перегрузка",
        2,
        "Доблесть, Нет",
        "Раз за бой за Очко Судьбы получает дополнительный полный Ход, после которого — 1d5 Усталости."
      ],
      [
        "Sentinel Array / Сенсорный Массив",
        2,
        "Прозрение, Нет",
        "Не может быть застигнут врасплох; Избегание атак сзади без штрафа."
      ],
      [
        "Frenzon Surge / Всплеск Френзона",
        2,
        "Стойкость, Нет",
        "Раз за бой свободным действием вводит дозу: восстанавливает 1d10 Ран и снимает Оглушение."
      ],
      [
        "Executioner's Rampage / Бойня",
        3,
        "Доблесть, Bloodlust",
        "Каждое убийство в рукопашной даёт дополнительную атаку по другой цели в досягаемости, не больше A.b за Ход."
      ]
    ]
  },
  {
    "name": "Кулексус",
    "god": "",
    "race": "Человек (Пария)",
    "group": "Официо Ассасинорум",
    "req": "Субраса Пария. BS 40, W 40, Stealth+20, Призыв Храма.; 3500 xp",
    "charBonus": "+5 BS, +5 W",
    "freeTalents": "Deadeye Shot, Hatred (Ведьмы, Демоны), Fearless",
    "freeTraits": "Touched by the Fate (+1)",
    "gear": "Animus Speculum, Psyk-Out Grenade ×4, Синскин",
    "traits": [
      [
        "Пожиратель Душ",
        "Анимус Спекулюм в руках Кулексуса (корбук, стр. 246) может стрелять поглощённой психической энергией: за каждого псайкера в его ауре — 1 выстрел (Rng 30 м, 2d10+бPR цели E, Pen 6, Warp Weapon), до конца Хода."
      ],
      [
        "Нечто Неправильное",
        "Существа с душой в его ауре получают Страх (2) от одного его вида. Каждый псайкер, погибший в его ауре, восстанавливает ему 1 Очко Судьбы."
      ],
      [
        "Поглощённые Души",
        "Кулексус копит **Души** (максимум W.b; копятся с нуля в каждом бою). +1 за каждую психосилу, погасшую в его ауре, и за каждого псайкера, погибшего в ней. Траты, по одному очку: **Выстрел Души** — +1d10 урона выстрелом Анимус Спекулюма; **Пустота** — псайкер в ауре проходит тест W или теряет следующий Ход; **Пожиратель** — восстановить 1d5 Ран."
      ]
    ],
    "talents": [
      [
        "Soul-Blank / Пустота",
        2,
        "Стойкость, Нет",
        "Демоны в ауре — дополнительно −20 к атакам по нему."
      ],
      [
        "Life Drain / Иссушение",
        3,
        "Прозрение, Нет",
        "Может сжать ауру до касания: противник, которого он держит в Борьбе, получает 1d10 урона в W каждый Раунд."
      ],
      [
        "Etherium / Эфириум",
        1,
        "Прозрение, Нет",
        "Шлем Храма сбивает прицел: существа с душой получают −20 к атакам по нему на дистанции больше 10 м."
      ],
      [
        "Psychic Siphon / Психосифон",
        2,
        "Стойкость, Нет",
        "Каждая психосила, нацеленная на него и проваленная из-за ауры, даёт Анимус Спекулюму 1 дополнительный выстрел."
      ],
      [
        "Hollow Presence / Полое Присутствие",
        3,
        "Стойкость, Нет",
        "Его невозможно обнаружить психосилами, Psyniscience и демоническими чувствами."
      ]
    ]
  },
  {
    "name": "Ванус",
    "god": "",
    "race": "Человек",
    "group": "Официо Ассасинорум",
    "req": "I 55, Logic+20, Tech-Use+10, Scholastic Lore (Cryptology)+10, Призыв Храма.; 2500 xp",
    "charBonus": "+5 I, +5 P",
    "freeTalents": "Total Recall, Paranoia, Infused Knowledge",
    "freeTraits": "Touched by the Fate (+2)",
    "gear": "Needler Pistol (Best.Q), Cogitator (Best.Q), Spy Mask, Синскин",
    "traits": [
      [
        "Информационная Война",
        "Раз за сессию за Очко Судьбы вражеская организация или войско в зоне действия теряет связь и Командное Присутствие до конца боя. Реквизиция и Исследования сведений получают +30."
      ],
      [
        "Предвидение",
        "В начале боя Ванус проходит тест Logic+0. За каждые 2 Успеха союзники получают +1 к Инициативе, а одна вражеская засада раскрывается."
      ],
      [
        "Алгоритм Победы",
        "Ванус копит **Алгоритмы** (максимум I.b; полный запас в начале каждого боя). +1 за каждые 2 Успеха теста Предвидения в начале боя. Траты, по одному очку: **Расчёт Атаки** — союзник в Командном Присутствии +10 к одной атаке; **Отказ Связи** — вражеское подразделение теряет вокс до конца Раунда; **Предсказанный Ход** — перебросить вражеский тест (выбор Вануса) один раз."
      ]
    ],
    "talents": [
      [
        "Data-Ghost / Призрак в Сети",
        2,
        "Прозрение, Нет",
        "Может подменить записи, приказы и пикт-ленты любой сети, к которой подключён (тест Tech-Use с модификатором защиты)."
      ],
      [
        "Endgame / Эндшпиль",
        3,
        "Прозрение, Inf 40",
        "Раз за кампанию сводит цель и её врага в одном месте и времени по своему выбору."
      ],
      [
        "Infocyte Link / Инфоцит",
        1,
        "Прозрение, Нет",
        "Подключается к сети полудействием. +20 к Tech-Use при взломе."
      ],
      [
        "Predictive Ambush / Расчётная Засада",
        2,
        "Прозрение, Нет",
        "Раз за бой союзник по его указанию атакует цель как Застигнутую Врасплох."
      ],
      [
        "Collapse the Network / Обрушение Сети",
        3,
        "Чистота, Logic+30",
        "Раз за кампанию организация теряет 1d10 Inf и связь с подчинёнными на 1d5 дней."
      ]
    ]
  },
  {
    "name": "Вененум",
    "god": "",
    "race": "Человек",
    "group": "Официо Ассасинорум",
    "req": "I 45, Trade (Chymist)+20, Medicae+10, Призыв Храма.; 2500 xp",
    "charBonus": "+5 I, +3 A",
    "freeTalents": "Poisoner, Resistance (Poisons), Unremarkable",
    "freeTraits": "Touched by the Fate (+1)",
    "gear": "Dartcaster (Good.Q), Needler Pistol (Best.Q), 3 дозы Genophage, набор ядов (10 доз до R3), Синскин",
    "traits": [
      [
        "Мастер Ядов",
        "Создаёт яды с Редкостью до I.b−1 за смену. Тесты против его ядов получают −20. Генофаг (корбук, стр. 287) он реквизирует как предмет R4."
      ],
      [
        "Естественные Причины",
        "Смерть от его яда, если её не расследует Инквизиция, всегда признаётся естественной. Расследование — тест Medicae−30."
      ],
      [
        "Арсенал Ядов",
        "Вененум копит **Токсины** (максимум I.b; полный запас в начале сессии, хранятся до её конца). +1 за каждую смену работы в лаборатории. Траты, по одному очку: **Медленный Яд** — яд срабатывает через выбранное время (до суток); **Смертельная Доза** — тест против его яда получает ещё −10; **Противоядие** — мгновенно снять один яд с союзника."
      ]
    ],
    "talents": [
      [
        "Toxin Mastery / Знаток Токсинов",
        2,
        "Прозрение, Нет",
        "Может смешивать два яда в одной дозе: действуют оба."
      ],
      [
        "Kiss of Death / Поцелуй Смерти",
        3,
        "Чистота, Нет",
        "Яд с вектором Контакт он может нанести на себя, и он действует при любом касании (включая рукопашные попадания по нему)."
      ],
      [
        "Precise Dart / Точный Дротик",
        1,
        "Чистота, Нет",
        "Избирательная атака дротикомётом или игловиком в незащищённую зону без штрафа."
      ],
      [
        "Inured / Привитый",
        1,
        "Стойкость, Нет",
        "Иммунитет к собственным ядам и +20 к тестам против всех прочих."
      ],
      [
        "Delayed Agent / Отложенная Смерть",
        2,
        "Прозрение, Нет",
        "Задаёт яду отсроченное действие до 1d10 дней."
      ]
    ]
  },
  {
    "name": "Верипекс",
    "god": "",
    "race": "Человек",
    "group": "Адептус Арбитрес",
    "req": "Архетип Арбитр. Medicae+10, Inquiry+10, Scholastic Lore (Judgement)+10.; 1500 xp",
    "charBonus": "+5 I, +3 P",
    "freeTalents": "Total Recall, Foresight",
    "freeTraits": "Touched by the Fate (+1)",
    "gear": "Auspex (Good.Q), набор криминалиста (Medkit Good.Q), Data-slate",
    "traits": [
      [
        "Улики Не Лгут",
        "+20 к тестам расследования на месте преступления. За Очко Судьбы ГМ называет одну правдивую деталь о преступнике: рост, оружие, время, сообщника."
      ],
      [
        "Цепь Улик",
        "Верипекс копит **Улики** (максимум I.b; полный запас в начале сцены, остаток сгорает в её конце). +1 за каждый успешный тест расследования на месте преступления. Траты, по одному очку: **Правдивая Деталь** — ГМ называет одну правдивую деталь о преступнике (вместо Очка Судьбы); **Неопровержимо** — +20 к допросу подозреваемого с уликами; **Реконструкция** — восстановить ход событий на месте преступления."
      ]
    ],
    "talents": [
      [
        "Psychic Residue / Психический Отпечаток",
        2,
        "Прозрение, Нет",
        "Тест Psyniscience−20 на месте: узнаёт, использовались ли психосилы или колдовство."
      ],
      [
        "Reconstruct / Реконструкция",
        3,
        "Чистота, Logic+20",
        "Восстанавливает ход событий преступления; Допрос подозреваемого после этого получает +20."
      ],
      [
        "Autopsy / Вскрытие",
        1,
        "Прозрение, Нет",
        "Час работы с телом и тест Medicae+0 точно устанавливают время, причину смерти и оружие."
      ],
      [
        "Chem-Assay / Химический Анализ",
        1,
        "Прозрение, Нет",
        "+20 к определению веществ: наркотиков, ядов, взрывчатки, следов боевой химии."
      ],
      [
        "Trace Field / Поле Следов",
        2,
        "Чистота, Auspex",
        "Скан места происшествия восстанавливает перемещения за последний час: +20 к Awareness и Inquiry, и ГМ указывает, откуда стреляли."
      ],
      [
        "Chain of Evidence / Цепь Улик",
        3,
        "Прозрение, Reconstruct",
        "Если обвинение строится на его уликах, Судья выносит приговор без допроса, а оправдание обвиняемого требует Inf выше Inf Верипекса."
      ]
    ]
  },
  {
    "name": "Кастигатор",
    "god": "",
    "race": "Человек",
    "group": "Адептус Арбитрес",
    "req": "Архетип Арбитр. WS 40, T 40, Weapon Training (Shock).; 1500 xp",
    "charBonus": "+5 T, +3 WS",
    "freeTalents": "Hunker Down, Takedown, Double Team",
    "freeTraits": "Touched by the Fate (+1)",
    "gear": "Shock Shield, Shock Maul (Best.Q), Arbites Carapace (Best.Q)",
    "traits": [
      [
        "Стена Щитов",
        "Строй из 3+ арбитров со щитами: каждый получает +10 AP от атак спереди и не может быть Сбит с ног. Против Орд толпы каждое попадание персонажа убирает 1 дополнительную единицу Магнитуды."
      ],
      [
        "Порядок",
        "Кастигатор копит **Порядок** (максимум T.b; полный запас в начале каждого боя). +1, когда Стена Щитов выдерживает Натиск. Траты, по одному очку: **Сомкнуть Щиты** — Стена Щитов ещё +2 AP до конца Раунда; **Разгон** — Орда в ближнем бою со Стеной теряет 1d5 Магнитуды; **Шоковая Линия** — атаки шоковой дубинкой Оглушают на 1 Раунд дольше."
      ]
    ],
    "talents": [
      [
        "Riot Breaker / Разгон Толпы",
        2,
        "Доблесть, Нет",
        "Натиск на Орду вызывает у неё тест Подавления с −10."
      ],
      [
        "Cyber-Mastiff Handler / Проводник Кибермастифа",
        2,
        "Стойкость, Нет",
        "Получает одного Кибермастифа (глава VIII) — Миньона-зверя участка. Команды ему — полудействие."
      ],
      [
        "Shock Line / Шоковый Строй",
        1,
        "Доблесть, Нет",
        "Шоковый Щит в его руках бьёт током и при парировании вооружённых атак: атакующий проходит тест T+0 или Оглушён на 1 Раунд."
      ],
      [
        "Lock-Shield Chain / Цепь Оцепления",
        2,
        "Стойкость, Нет",
        "Соседние арбитры с Оцепительными или Шоковыми Щитами получают +10 к Парированию, пока он держит строй рядом с ними."
      ],
      [
        "Break the Riot / Сломить Бунт",
        3,
        "Доблесть, Riot Breaker",
        "Натиск строя Кастигаторов вызывает у Орды тест Паники. Каждое его попадание по Орде с Shocking убирает ещё 1d5 Магнитуды."
      ]
    ]
  },
  {
    "name": "Проктор",
    "god": "",
    "race": "Человек",
    "group": "Адептус Арбитрес",
    "req": "Архетип Арбитр. Inf 30, Command+10, Scholastic Lore (Judgement)+20.; 2500 xp",
    "charBonus": "+5 F, +3 W",
    "freeTalents": "Air of Authority, Iron Discipline",
    "freeTraits": "Touched by the Fate (+1)",
    "gear": "участок-крепость (сюжетно), Bolt Pistol (Good.Q), Power Maul (Good.Q), Arbites Carapace (Best.Q)",
    "traits": [
      [
        "Участок",
        "Может выделить на задачу до Inf.b арбитров-Миньонов. +20 к Реквизиции в арсенале участка. Давление на планетарных силовиков и губернаторскую стражу — вне любой вертикали."
      ],
      [
        "Ресурсы Участка",
        "Проктор копит **Ресурсы** (максимум Inf.b; полный запас в начале сессии, хранятся до её конца). +1 за каждое раскрытое преступление в юрисдикции. Траты, по одному очку: **Подкрепление** — отряд из Inf.b арбитров прибывает за одну сцену; **Блокада** — перекрыть квартал или уровень улья на сцену; **Ордер Участка** — выписать Ордер без визы Судьи."
      ]
    ],
    "talents": [
      [
        "Lockdown / Режим Изоляции",
        2,
        "Прозрение, Нет",
        "Объявляет район закрытым: все выходы перекрыты за 1d5 часов."
      ],
      [
        "Precinct Fortress / Участок-Крепость",
        3,
        "Стойкость, Inf 40",
        "В своём участке союзники получают +10 к тестам обороны и Подавления."
      ],
      [
        "Precinct Writ / Ордер Участка",
        1,
        "Прозрение, Нет",
        "Выписывает Ордера (глава VIII) от имени участка без визы Судьи."
      ],
      [
        "Internal Audit / Внутренняя Проверка",
        2,
        "Прозрение, Нет",
        "+20 к Scrutiny и Inquiry при поиске коррупции, сговора и ереси среди арбитров и силовиков."
      ],
      [
        "Precinct Mobilisation / Поднять Участок",
        3,
        "Стойкость, Inf 40",
        "Раз за сессию поднимает отряд подавления: Орда арбитров (Магнитуда 20, Arbites Carapace, Shock Mauls) на одну сцену."
      ]
    ]
  },
  {
    "name": "Судья",
    "god": "",
    "race": "Человек",
    "group": "Адептус Арбитрес",
    "req": "Inf 45, Scholastic Lore (Judgement)+30, Interrogate+20. Архетип Арбитр или Элитный Архетип Проктор.; 3000 xp",
    "charBonus": "+5 W, +5 F",
    "freeTalents": "Peer (Adeptus Arbites), Strong Minded",
    "freeTraits": "Touched by the Fate (+2)",
    "gear": "",
    "traits": [
      [
        "Приговор",
        "Может вынести приговор любому имперцу ниже Инквизитора, Магистра Ордена и Лорда Сектора: смерть, арест, конфискация. Отказ исполнить приговор — бунт против Империума. Давление Судьи действует на любого имперца с меньшим Inf вне вертикали."
      ],
      [
        "Воля Закона",
        "Судья копит **Закон** (максимум W.b; полный запас в начале сессии, хранятся до её конца). +1 за каждый вынесенный и исполненный Приговор. Траты, по одному очку: **Голос Закона** — +20 к Intimidate или Command против нарушителя Лекс Империалис; **Полевой Трибунал** — вынести Приговор полным действием прямо на месте; **Мандат Терры** — один имперец ниже Лорда Сектора обязан подчиниться на сцену."
      ]
    ],
    "talents": [
      [
        "Exemplary Execution / Показательная Казнь",
        2,
        "Доблесть, Нет",
        "Казнь осуждённого при свидетелях: союзники получают +10 к тестам против Страха и Подавления до конца сцены."
      ],
      [
        "Letter of the Law / Буква Закона",
        3,
        "Чистота, Нет",
        "В споре или суде перебрасывает проваленный социальный тест, ссылаясь на прецедент."
      ],
      [
        "Voice of the Law / Глас Закона",
        1,
        "Доблесть, Нет",
        "Оглашая приговор, получает +20 к Command и Intimidate. Осуждённый проходит тест Страха (2)."
      ],
      [
        "Field Tribunal / Трибунал на Месте",
        2,
        "Вера, Нет",
        "Полным действием выносит приговор в бою. Союзники получают +1 Dmg и +10 к атакам по осуждённому до конца боя."
      ],
      [
        "Mandate of Terra / Мандат Терры",
        3,
        "Вера, Inf 60",
        "Может отстранить губернатора и временно принять власть над миром до прибытия Лорда-Маршала или утверждения сектора."
      ]
    ]
  },
  {
    "name": "Детектив",
    "god": "",
    "race": "Человек",
    "group": "Адептус Арбитрес",
    "req": "Архетип Арбитр. Deceive+10, Inquiry+20, Awareness+10.; 1500 xp",
    "note": "Становление: Проктор переводит арбитра в следственное отделение и выдаёт ему легенду. Детектив отчитывается только своему Проктору; его настоящее имя знают двое.",
    "charBonus": "+5 P, +3 F",
    "freeTalents": "Clues From the Crowd, Unremarkable",
    "freeTraits": "Touched by the Fate (+1)",
    "gear": "гражданская одежда, Stub Revolver (Good.Q) со скрытой кобурой, Photo-Visor, Data-slate, Значок Арбитра (в тайнике)",
    "traits": [
      [
        "Под Прикрытием",
        "Пока легенда цела, Детектив получает +20 к Deceive и Stealth, чтобы не выдать принадлежность к Арбитрес. Давления у него нет, но показать значок — свободное действие: полномочия возвращаются сразу, а мелкие преступники в его присутствии проходят тест Страха (1). После этого легенда раскрыта."
      ],
      [
        "Сеть Информаторов",
        "Раз за сессию тест Inquiry+0 в своём улье: Успехи — число полезных сведений от осведомителей. Провал на 3+ означает, что один из них сдал Детектива."
      ],
      [
        "Легенда",
        "Детектив копит **Прикрытие** (максимум F.b; полный запас в начале сессии, хранятся до её конца). +1 за каждую сцену, прожитую под прикрытием без разоблачения. Траты, по одному очку: **Своя Шкура** — перебросить проваленный тест Deceive, чтобы сохранить легенду; **Чутьё на Ложь** — узнать, лжёт ли собеседник (без теста); **Значок** — сбросить прикрытие: противники в поле зрения проходят тест Страха (1)."
      ]
    ],
    "talents": [
      [
        "Shadow Tail / Хвост",
        1,
        "Прозрение, Нет",
        "+20 к Stealth и Awareness при слежке. Цель не может оторваться от него в толпе без теста против его Awareness."
      ],
      [
        "Nose for Lies / Нюх на Ложь",
        1,
        "Прозрение, Нет",
        "Раз за сцену перебрасывает проваленный тест Scrutiny против лжи."
      ],
      [
        "Double Game / Двойная Игра",
        2,
        "Чистота, Нет",
        "Участие в преступлении ради легенды не считается Прегрешением, если Детектив отчитался о нём Проктору до конца сессии."
      ],
      [
        "Badge Reveal / Сорвать Маску",
        2,
        "Доблесть, Нет",
        "В Раунд, когда Детектив раскрывает себя, его первая атака по ничего не подозревающей цели считается атакой по Застигнутой Врасплох."
      ],
      [
        "Break the Syndicate / Расколоть Синдикат",
        3,
        "Прозрение, Inf 35",
        "Собрав 3 улики против организации, Детектив обрушивает её: она теряет 1d10 Inf, а её Давление в улье получает −20 до конца кампании."
      ]
    ]
  },
  {
    "name": "Маршал",
    "god": "",
    "race": "Человек",
    "group": "Адептус Арбитрес",
    "req": "Архетип Арбитр. Inf 30, Command+10, Awareness+20, WS 40 или BS 40.; 2500 xp",
    "note": "Становление: Лорд-Маршал сектора или Судья мира назначает его командовать ударной группой. Маршал может действовать вне своего участка по всему миру.",
    "charBonus": "+5 BS, +3 WS, +3 F",
    "freeTalents": "Frontline Commander, Double Team, Tracking Aim",
    "freeTraits": "Touched by the Fate (+1)",
    "gear": "Vox-Legi Shotgun (Best.Q) с Ампутаторами, Arcus Shock Maul (Good.Q), Arbites Carapace (Best.Q), Auspex",
    "traits": [
      [
        "Охота на Беглеца",
        "Маршал называет беглеца, на которого есть Ордер. Против него он получает +10 к Awareness, Survival и Inquiry, а беглец не может уйти от погони через Давление или покровителей ниже Inf Судьи."
      ],
      [
        "Штурмовая Группа",
        "Ведёт в бой до F.b арбитров-Миньонов. При штурме здания или отсека союзники получают +10 к атакам в первый Раунд."
      ],
      [
        "След Беглеца",
        "Маршал копит **След** (максимум P.b; полный запас в начале сцены, остаток сгорает в её конце). +1 за каждый успешный тест Awareness, Survival или Inquiry по беглецу. Траты, по одному очку: **Отсечь Путь** — беглец не может уйти с поля боя в этом Раунде; **Штурм** — союзники +10 к атакам в первый Раунд штурма; **Приказ на Ликвидацию** — +1d10 урона по беглецу с Ордером на Ликвидацию."
      ]
    ],
    "talents": [
      [
        "Relentless Pursuit / Неотступная Погоня",
        1,
        "Стойкость, Нет",
        "Не теряет след беглеца из-за усталости, темноты и погоды. +10 к тестам преследования."
      ],
      [
        "Breach and Clear / Пролом и Зачистка",
        1,
        "Доблесть, Нет",
        "Ворвавшись в помещение, вынуждает противников в нём пройти Awareness−10, иначе они Застигнуты Врасплох."
      ],
      [
        "Suppressing Volley / Залп Подавления",
        2,
        "Чистота, Нет",
        "Раз за бой его группа стреляет залпом по Орде: она теряет ещё 1d5 Магнитуды и проходит тест Подавления."
      ],
      [
        "Cordon / Оцепление",
        2,
        "Прозрение, Inf 35",
        "За час перекрывает выходы из квартала. Беглец внутри может уйти только через тест Stealth−20."
      ],
      [
        "Writ of Termination / Ордер на Отстрел",
        3,
        "Вера, Inf 40",
        "За Очко Судьбы объявляет цель с Ордером вне закона: до конца сцены союзники получают +10 BS и +1 Dmg по ней."
      ]
    ]
  },
  {
    "name": "Проводник Кибермастифов",
    "god": "",
    "race": "Человек",
    "group": "Адептус Арбитрес",
    "req": "Архетип Арбитр. Survival+10 или Tech-Use+10, Command.; 1500 xp",
    "note": "Становление: Мастер своры участка передаёт ему двух мастифов и коды нейроповодка. Потеря мастифа — порча имущества Арбитрес и повод для проверки.",
    "charBonus": "+5 P, +3 A",
    "freeTalents": "Light Sleeper, Sprint",
    "freeTraits": "Touched by the Fate (+1)",
    "gear": "2 Кибермастифа (глава VIII), нейроповодок, Arbites Carapace (Good.Q), Shock Maul (Good.Q)",
    "traits": [
      [
        "Свора",
        "Проводник управляет двумя Кибермастифами-Миньонами без требований по Inf. Команды мастифам — свободное действие, раз в Раунд."
      ],
      [
        "Нейроповодок",
        "Полудействием Проводник видит и слышит через одного мастифа в пределах 1 км. Если мастиф гибнет, Проводник проходит тест W+0, иначе получает 1 Усталость."
      ],
      [
        "Связь Своры",
        "Проводник копит **Связь** (максимум P.b; полный запас в начале каждого боя). +1, когда мастиф сбивает или хватает цель. Траты, по одному очку: **Мёртвая Хватка** — мастиф удерживает цель: она не может отступить; **Взять!** — мастиф сразу совершает Натиск вне очереди; **Глазами Своры** — Нейроповодок свободным действием до конца Раунда."
      ]
    ],
    "talents": [
      [
        "Scent Lock / Взять След",
        1,
        "Прозрение, Нет",
        "Свора получает +20 к выслеживанию по запаху. Запах, взятый с вещи или крови, держится сутки."
      ],
      [
        "Lockjaw / Мёртвая Хватка",
        1,
        "Доблесть, Нет",
        "Укус мастифа получает Snare (1). Схваченная цель не может бежать, пока не освободится."
      ],
      [
        "Guard Protocol / Протокол Охраны",
        2,
        "Стойкость, Нет",
        "Мастиф в 2 м защищает Проводника как Bodyguard."
      ],
      [
        "Servo-Tuning / Настройка Сервоприводов",
        2,
        "Чистота, Tech-Use+10",
        "Мастифы получают Unnatural A (+1) и +2 к SPD."
      ],
      [
        "Pack Leader / Вожак Стаи",
        3,
        "Доблесть, Inf 30",
        "Свора увеличивается до четырёх мастифов. Раз за бой все мастифы атакуют одну цель в один Раунд; цель проходит тест Страха (1)."
      ]
    ]
  },
  {
    "name": "Комиссар",
    "god": "",
    "race": "Человек",
    "group": "Гвардия и Комиссариат",
    "req": "Архетип Комиссар-Кадет. Command+20, Intimidate+20, Inf 30.; 2000 xp",
    "charBonus": "+5 F, +5 W",
    "freeTalents": "Fearless, Frontline Commander, Inspire Wrath или Iron Discipline",
    "freeTraits": "Touched by the Fate (+1)",
    "gear": "Bolt Pistol (Best.Q), Power Sword (Good.Q), Carapace Armour (Good.Q)",
    "traits": [
      [
        "Абсолютная Власть",
        "Давление комиссара действует на любого гвардейца вплоть до генерала. Он может казнить любого из них без суда. Командное Присутствие комиссара +W.b м."
      ],
      [
        "Дисциплина",
        "Комиссар копит **Дисциплина** (максимум W.b; полный запас в начале каждого боя). +1, когда гвардеец в Командном Присутствии проходит тест Страха или Подавления. Траты, по одному очку: **Стальной Взгляд** — подразделение в Командном Присутствии сразу выходит из Подавления; **Ни Шагу Назад** — подразделение получает Fearless до конца Раунда; **Пример** — после Суммарной Казни союзники +10 к атакам до конца Раунда."
      ]
    ],
    "talents": [
      [
        "Summary Execution / Расстрел на Месте",
        1,
        "Доблесть, Field Execution",
        "Казнь — свободное действие, а не полудействие."
      ],
      [
        "Unbreakable / Непоколебимый",
        2,
        "Стойкость, Нет",
        "Пока комиссар жив и виден подразделению, его подчинённые получают +20 к тестам Морали. Раз в Раунд один такой подчинённый может перебросить проваленный тест Морали; общее правило одного переброса сохраняется."
      ],
      [
        "Lord Commissar / Лорд-Комиссар",
        3,
        "Вера, Inf 50",
        "Комиссариат подчиняет ему комиссаров сектора; его присутствие даёт Fearless всем гвардейцам в Командном Присутствии."
      ],
      [
        "Stern Glare / Суровый Взгляд",
        1,
        "Доблесть, Нет",
        "+20 к Intimidate против подчинённых. Паникующий гвардеец, на которого он смотрит, сразу проходит повторный тест."
      ],
      [
        "Blaze of Glory / Слава в Огне",
        3,
        "Вера, Inf 40",
        "Если комиссар гибнет в бою, гвардейцы в его Командном Присутствии получают Fearless и Hatred к убийце до конца боя."
      ]
    ]
  },
  {
    "name": "Офицер Гвардии",
    "god": "",
    "race": "Человек",
    "group": "Гвардия и Комиссариат",
    "req": "Архетип Гвардеец. Command+20, Scholastic Lore (Tactica Imperialis)+20, Inf 25.; 1500 xp",
    "charBonus": "+5 F, +3 I",
    "freeTalents": "Air of Authority, Iron Discipline, Combat Formation",
    "freeTraits": "",
    "gear": "Bolt Pistol или Plasma Pistol (Good.Q), Power Sword или Chain Sword (Best.Q), Carapace Armour (Good.Q), Vox-Caster",
    "traits": [
      [
        "Приказы",
        "Раз в Раунд за полудействие отдаёт Приказ подразделению в Командном Присутствии: «Огонь по готовности!» (+1 RoF) или «Вперёд, за Императора!» (+1 к SPD), или «Держать позицию!» (+20 к Подавлению)."
      ],
      [
        "Голос Командира",
        "Офицер копит **Командование** (максимум F.b; полный запас в начале каждого боя). +1, когда подразделение исполняет его Приказ и убивает врага. Траты, по одному очку: **Второй Приказ** — отдать второй Приказ в этом Раунде, полудействием; **Сосредоточить Огонь** — Приказ «Огонь по готовности!» даёт ещё +1 Pen; **Артиллерия** — вызвать огневую поддержку раньше: удар прибывает в этом Раунде."
      ]
    ],
    "talents": [
      [
        "Vox Network / Вокс-Сеть",
        1,
        "Прозрение, Нет",
        "Приказы действуют на любое подразделение со связью, вне Командного Присутствия."
      ],
      [
        "Artillery Barrage / Артудар",
        2,
        "Доблесть, Inf 30",
        "Раз за бой вызывает артиллерию (Blast 10, 3d10 X, Pen 5)."
      ],
      [
        "Regimental Standard / Знамя Полка",
        2,
        "Вера, Нет",
        "Получает знаменосца-Миньона. Пока знамя поднято, гвардейцы в 10 м от него получают +10 к Морали."
      ],
      [
        "Combined Arms / Совместные Действия",
        2,
        "Прозрение, Нет",
        "Приказы офицера действуют на экипажи союзной техники."
      ],
      [
        "Master of Ordnance / Мастер Орднанса",
        3,
        "Прозрение, Artillery Barrage",
        "Артудар доступен дважды за бой, а его отклонение уменьшается вдвое."
      ]
    ]
  },
  {
    "name": "Буллгрин",
    "god": "",
    "race": "Огрин",
    "group": "Гвардия и Комиссариат",
    "req": "Раса Огрин. S 50, T 50, Bodyguard.; 1500 xp",
    "charBonus": "+5 S, +5 T",
    "freeTalents": "Bodyguard, Hunker Down",
    "freeTraits": "Natural Armour (2)",
    "gear": "Щит-Плита Буллгрина (Slabshield), Grenadier Gauntlet или Power Maul, Ogryn Carapace",
    "traits": [
      [
        "Стена",
        "Щит Буллгрина даёт укрытие (AP щита) всем союзникам Размера 0 в 2 м позади него."
      ],
      [
        "Упорство",
        "Буллгрин копит **Упорство** (максимум T.b; полный запас в начале каждого боя). +1, когда он принимает атаку, предназначенную союзнику позади. Траты, по одному очку: **Упор** — не может быть Сбит с ног или отброшен до конца Раунда; **Таран Щитом** — Натиск со щитом сбивает цель с ног; **До Конца** — игнорировать Усталость до конца боя."
      ]
    ],
    "talents": [
      [
        "Brace / Держать Строй",
        1,
        "Стойкость, Нет",
        "Не может быть Сбит с ног, пока держит щит."
      ],
      [
        "Simple Orders / Простые Приказы",
        1,
        "Чистота, Нет",
        "Получив приказ союзного офицера, +10 к первому тесту его выполнения."
      ],
      [
        "Slab Slam / Удар Плитой",
        2,
        "Доблесть, Нет",
        "Натиск со Щитом-Плитой сбивает с ног цель Размера не больше его собственного (тест S против S) и наносит Concussive (2)."
      ],
      [
        "Living Bulwark / Живой Бастион",
        2,
        "Стойкость, Нет",
        "Раз в Раунд Реакцией принимает на щит попадание по союзнику в 2 м."
      ],
      [
        "Loyal to the End / Верен до Конца",
        3,
        "Вера, Нет",
        "Пока его офицер жив, Буллгрин иммунен к Страху и Подавлению. Если офицер гибнет, Буллгрин впадает в Ярость до конца боя."
      ]
    ]
  },
  {
    "name": "Щит-Капитан",
    "god": "",
    "race": "Кустодий",
    "group": "Кустодии",
    "req": "Раса Кустодий, Inf 40, Command+20.; 3000 xp",
    "charBonus": "+5 WS, +5 F",
    "freeTalents": "Rites of Battle (как Капитан Ордена), Blademaster",
    "freeTraits": "Touched by the Fate (+2)",
    "gear": "Копьё Стража (Best.Q), Ореол Претория (Железный Ореол)",
    "traits": [
      [
        "Око Трона",
        "Союзники в Командном Присутствии перебрасывают проваленные тесты Избегания раз в Раунд."
      ],
      [
        "Расчёт Кустодия",
        "Щит-Капитан копит **Предвидение** (максимум I.b; полный запас в начале каждого боя). +1 за каждую отражённую атаку по союзнику. Траты, по одному очку: **Удар как Один** — союзник в Командном Присутствии сразу совершает Стандартную Атаку; **Аурамитовая Стена** — +3 AP против одного попадания; **Предвидение** — перебросить свою Инициативу или тест Избегания."
      ]
    ],
    "talents": [
      [
        "Sworn Guardian / Клятвенный Страж",
        1,
        "Доблесть, Нет",
        "Перед боем называет охраняемого. Защищает его как Bodyguard без траты Реакции до двух раз за Раунд."
      ],
      [
        "Auramite Mastery / Мастерство Аурамита",
        2,
        "Стойкость, Нет",
        "Броня Аурамита получает +2 AP против Power Field и Melta."
      ],
      [
        "Golden Strategist / Золотой Стратег",
        2,
        "Прозрение, Нет",
        "Раз за бой до F.b союзников меняются местами в порядке Инициативы."
      ],
      [
        "Strike as One / Удар как Один",
        3,
        "Чистота, Inf 50",
        "Раз за бой все Кустодии в Командном Присутствии Реакцией атакуют одну цель."
      ],
      [
        "Emperor's Chosen / Избранник Императора",
        3,
        "Вера, Inf 55",
        "Раз за сессию союзник в Командном Присутствии избегает смерти, как от Божественной Защиты, без затрат."
      ]
    ]
  },
  {
    "name": "Аллари",
    "god": "",
    "race": "Кустодий",
    "group": "Кустодии",
    "req": "Раса Кустодий, Armour Training (Terminator).; 2500 xp",
    "charBonus": "+5 T, +3 S",
    "freeTalents": "",
    "freeTraits": "Touched by the Fate (+1)",
    "gear": "Доспех Аллари (Терминаторская броня с Аурамитом), Копьё Стража (Good.Q)",
    "traits": [
      [
        "Удар Из Ниоткуда",
        "Как Телепортационный Удар (Терминатор Первой Роты), и ещё раз за бой за Очко Судьбы может переместиться в любую точку поля боя в пределах видимости."
      ],
      [
        "Тень Трона",
        "Аллари копит **Тень** (максимум T.b; полный запас в начале каждого боя). Тратится в бою. Траты, по одному очку: **Шаг из Тени** — Телепортационный Удар без разброса; **Казнь Аллари** — +1d10 урона по Элитному противнику; **Неостановимый** — игнорировать Оглушение или Сбит с ног."
      ]
    ],
    "talents": [
      [
        "Ancient Plate / Древний Доспех",
        1,
        "Стойкость, Нет",
        "Иммунитет к Snare, Concussive и сбиванию с ног."
      ],
      [
        "Unstoppable Stride / Неудержимый Шаг",
        2,
        "Доблесть, Нет",
        "Терминаторская броня не снижает его SPD, а Натиск получает +2 м."
      ],
      [
        "Teleport Interdiction / Глушение Телепортов",
        2,
        "Прозрение, Нет",
        "Вражеские телепорты в 50 м от него отклоняются на 3d10 м."
      ],
      [
        "Allarus Execution / Казнь Аллари",
        3,
        "Чистота, WS 60",
        "В Ход появления через телепорт его атака по первой цели получает Felling (3)."
      ],
      [
        "Shield of the Throne / Щит Трона",
        3,
        "Вера, Inf 45",
        "Раз за бой телепортируется к союзнику, получившему смертельный урон, и принимает удар на себя."
      ]
    ]
  },
  {
    "name": "Обет Крестоносца",
    "god": "",
    "race": "любая имперская",
    "group": "Обеты",
    "req": "Inf 25, Добродетель Доблесть, Стойкость или Вера. Обет, принесённый перед свидетелями.; 2000 xp",
    "charBonus": "+3 W, +3 WS или BS",
    "freeTalents": "",
    "freeTraits": "Touched by the Fate (+1)",
    "gear": "",
    "traits": [
      [
        "Клятва",
        "Персонаж называет цель обета: врага, организацию или мир. Против неё он получает +10 ко всем тестам, а отказ от погони за ней — Прегрешение. Исполнив обет, может принести новый, сохранив ступени."
      ],
      [
        "Рвение",
        "Крестоносец Обета копит **Рвение** (максимум W.b; полный запас в начале сессии, хранятся до её конца). +1 за каждый шаг к исполнению обета (по решению ГМа). Траты, по одному очку: **Клятва Крови** — +10 к одному тесту против цели обета; **Неугасимый Пыл** — снять Страх, Шок или Подавление; **Последний Шаг** — перебросить тест, если он приближает исполнение обета."
      ]
    ],
    "talents": [
      [
        "Vow Stage 1 / Ступень Обета 1",
        1,
        "Вера, 500 xp — первая кровь цели обета",
        "Иммунитет к Страху от цели обета. Hatred (цель)."
      ],
      [
        "Vow Stage 2 / Ступень Обета 2",
        2,
        "Вера, 1000 xp — уничтожить отряд или храм цели",
        "+2 Dmg против цели обета. Раз за бой Очко Судьбы — переброс урона."
      ],
      [
        "Vow Stage 3 / Ступень Обета 3",
        2,
        "Вера, 1000 xp — лишиться чего-то дорогого ради обета",
        "Unnatural WS или BS (+2). Его не могут Оглушить союзники цели."
      ],
      [
        "Vow Stage 4 / Ступень Обета 4",
        3,
        "Вера, 1500 xp — убить командира или чемпиона цели",
        "Союзники в Командном Присутствии получают его бонусы против цели."
      ],
      [
        "Vow Stage 5 / Ступень Обета 5",
        3,
        "Вера, 2000 xp — уничтожить цель полностью",
        "Может умереть только от руки врага, против которого он дал обет. Раз за сессию иной смертельный исход предотвращается Божественной Защитой без затрат. Открывает путь к Беатификации (глава VII)."
      ]
    ]
  }
];

export const LOYALIST_TALENTS_LIBRARY = [
  {
    "name": "Fervent Faith / Пламенная Вера",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Вера",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Открывает путь к Истинной Вере: персонаж может купить трейт True Faith (глава VI) за 1000 xp. Пока Cor выше 20, Чудеса Веры ему недоступны.",
      "tier": 1,
      "requirement": "W 35, Cor ≤ 20",
      "aptitudes": [
        "wp",
        "social"
      ],
      "god": "Вера",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Unshakeable Faith / Непоколебимая Вера",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Вера",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Раз за бой перебрасывает проваленный тест против Страха, Шока или Порчи.",
      "tier": 1,
      "requirement": "Нет",
      "aptitudes": [
        "wp",
        "defence"
      ],
      "god": "Стойкость",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Litany of Hate / Литания Ненависти",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Вера",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Персонаж знает одноимённую Молитву (глава VI) и читает её полудействием вместо полного действия. Против цели его Hatred она даёт +10 WS и BS; обычные ограничения Молитв сохраняются.",
      "tier": 1,
      "requirement": "Hatred (любой)",
      "aptitudes": [
        "fel",
        "social"
      ],
      "god": "Доблесть",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Righteous Fury / Праведная Ярость",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Вера",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Впав в Ярость против еретиков, мутантов или демонов, получает +2 Dmg и не теряет возможности Парировать.",
      "tier": 2,
      "requirement": "True Faith",
      "aptitudes": [
        "ws",
        "offence"
      ],
      "god": "Доблесть",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Sacred Flame / Священное Пламя",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Вера",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Огнемёты в его руках получают Sanctified.",
      "tier": 2,
      "requirement": "True Faith",
      "aptitudes": [
        "bs",
        "finesse"
      ],
      "god": "Вера",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Hymn of Battle / Боевой Гимн",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Вера",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Пока персонаж поёт (свободное действие каждый Ход), союзники в Командном Присутствии получают +1 к Инициативе и +5 к Морали.",
      "tier": 2,
      "requirement": "Нет",
      "aptitudes": [
        "fel",
        "social"
      ],
      "god": "Чистота",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Martyr's Gift / Дар Мученика",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Вера",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Его Мученичество (глава I) даёт союзникам ещё +1 Очко Судьбы сверх максимума до конца сессии.",
      "tier": 2,
      "requirement": "Unshakeable Faith",
      "aptitudes": [
        "t",
        "defence"
      ],
      "god": "Стойкость",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Divine Ministration / Божественное Попечение",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Вера",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Лимит «Изменение (13)» его Чудес увеличивается на W.b.",
      "tier": 3,
      "requirement": "True Faith, знает 3 Чуда",
      "aptitudes": [
        "wp",
        "psyker"
      ],
      "god": "Вера",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Inquisitor's Gaze / Взгляд Инквизитора",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Инквизиция",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "+20 к Scrutiny против лжи. Существо с Cor 20+ под его взглядом проходит тест W+0, или выдаёт себя (нервозность, оговорка, знак).",
      "tier": 1,
      "requirement": "Scrutiny",
      "aptitudes": [
        "per",
        "social"
      ],
      "god": "Прозрение",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Witch Hunter / Охотник на Ведьм",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Инквизиция",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "+10 к атакам по псайкерам. Псайкеры получают −10 к манифестации, если персонаж в их поле зрения.",
      "tier": 1,
      "requirement": "Hatred (Ведьмы)",
      "aptitudes": [
        "ws",
        "offence"
      ],
      "god": "Доблесть",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Xenologist / Ксенолог",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Инквизиция",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "+10 к Forbidden Lore (Xenos). Узнаёт ксенотех и его назначение тестом Tech-Use+0.",
      "tier": 1,
      "requirement": "Forbidden Lore (Xenos)",
      "aptitudes": [
        "int",
        "knowledge"
      ],
      "god": "Прозрение",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Interrogation Mastery / Мастер Допроса",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Инквизиция",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Удваивает Успехи Допроса. Сломленный им допрашиваемый не может солгать.",
      "tier": 2,
      "requirement": "Interrogate+10",
      "aptitudes": [
        "int",
        "social"
      ],
      "god": "Прозрение",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Exorcist / Экзорцист",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Инквизиция",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "+20 к ритуалам Экзорцизма и Изгнания (глава VI). Успешный Экзорцизм снижает Притязание (глава II) ещё на 1.",
      "tier": 2,
      "requirement": "Forbidden Lore (Daemons)",
      "aptitudes": [
        "wp",
        "knowledge"
      ],
      "god": "Вера",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Daemon Lore / Познание Демона",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Инквизиция",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Узнав истинное имя демона (тест Forbidden Lore −20), получает против него +20 ко всем тестам.",
      "tier": 2,
      "requirement": "Forbidden Lore (Daemons)+20",
      "aptitudes": [
        "int",
        "knowledge"
      ],
      "god": "Прозрение",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Cleansing Fire / Очищающий Огонь",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Инквизиция",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Атаки по еретикам и мутантам +1 Dmg. Убийство таких целей огнём вызывает у их союзников Страх (1).",
      "tier": 2,
      "requirement": "Hatred (Еретики или Мутанты)",
      "aptitudes": [
        "bs",
        "offence"
      ],
      "god": "Доблесть",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Unquestioned Authority / Непререкаемая Власть",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Инквизиция",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Давление на имперцев с Inf ниже его на 20 и больше проходит без теста.",
      "tier": 3,
      "requirement": "Inf 40, Peer (Inquisition)",
      "aptitudes": [
        "fel",
        "social"
      ],
      "god": "Вера",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Commissarial Presence / Комиссарское Присутствие",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Командование",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Подчинённые в Командном Присутствии получают +10 к Морали. Если кто-то из них бежит, остальные получают ещё +10, пока бегущий не будет наказан.",
      "tier": 1,
      "requirement": "Intimidate",
      "aptitudes": [
        "wp",
        "social"
      ],
      "god": "Стойкость",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Stern Discipline / Суровая Дисциплина",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Командование",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Подчинённые выходят из Подавления в начале своего Хода, а не в конце.",
      "tier": 1,
      "requirement": "Iron Discipline",
      "aptitudes": [
        "fel",
        "social"
      ],
      "god": "Доблесть",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Fight to the Last / Сражаться до Последнего",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Командование",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Пока персонаж жив и в поле зрения, его подчинённые не могут быть сломлены Паникой.",
      "tier": 2,
      "requirement": "Нет",
      "aptitudes": [
        "wp",
        "social"
      ],
      "god": "Стойкость",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Inspiring Oration / Вдохновляющая Речь",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Командование",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Перед боем тест Command (F)+0. При успехе Успехи — число союзников, которые получают +1 Очко Судьбы до конца боя.",
      "tier": 2,
      "requirement": "Charm+10 или Command+10",
      "aptitudes": [
        "fel",
        "social"
      ],
      "god": "Чистота",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Hero of the Imperium / Герой Империума",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Командование",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Его имя знают в армии: +10 Inf для Давления на военных и Реквизиции в армии.",
      "tier": 3,
      "requirement": "Inf 35",
      "aptitudes": [
        "fel",
        "social"
      ],
      "god": "Вера",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Grenadier / Гренадер",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Полк",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "+10 к метанию гранат, дальность броска ×1.5.",
      "tier": 1,
      "requirement": "Нет",
      "aptitudes": [
        "bs",
        "finesse"
      ],
      "god": "Доблесть",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Take Cover! / В Укрытие!",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Полк",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Реакцией бросается в укрытие или на землю, не тратя Избегания. Тест Подавления в укрытии получает +20.",
      "tier": 1,
      "requirement": "Нет",
      "aptitudes": [
        "ag",
        "defence"
      ],
      "god": "Стойкость",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Vox Discipline / Вокс-Дисциплина",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Полк",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Приказы и Командование по воксу без штрафа к дальности.",
      "tier": 1,
      "requirement": "Нет",
      "aptitudes": [
        "int",
        "social"
      ],
      "god": "Прозрение",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Lasgun Volley / Лазерный Залп",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Полк",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Если 3+ союзника-гвардейца в этом Раунде стреляли из лазганов в ту же цель, его очередь получает +1 попадание.",
      "tier": 2,
      "requirement": "Weapon Training (Las)",
      "aptitudes": [
        "bs",
        "offence"
      ],
      "god": "Чистота",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "First Rank, Fire! / Первая Шеренга, Огонь!",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Полк",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Отряд из 5+ гвардейцев под его командой раз за бой даёт залп: каждый участник +1 RoF к одной атаке.",
      "tier": 2,
      "requirement": "Command",
      "aptitudes": [
        "bs",
        "social"
      ],
      "god": "Доблесть",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Veteran's Instincts / Чутьё Ветерана",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Полк",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Не может быть застигнут засадой, если не спит.",
      "tier": 2,
      "requirement": "Awareness+10",
      "aptitudes": [
        "per",
        "fieldcraft"
      ],
      "god": "Прозрение",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Born Soldier / Прирождённый Солдат",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Полк",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Получает Weapon Training для всех стандартных групп оружия Гвардии (Las, Solid Projectile, Primary, Bolt, Flame, Launcher). Раз за бой перезаряжается свободным действием.",
      "tier": 3,
      "requirement": "Inf 25",
      "aptitudes": [
        "bs",
        "general"
      ],
      "god": "Чистота",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Bolter Doctrine / Болтерная Доктрина",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Сороритас",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Одиночный выстрел из болтера: +1 Pen. Полуавтоматический огонь: +10.",
      "tier": 1,
      "requirement": "Weapon Training (Bolt)",
      "aptitudes": [
        "bs",
        "finesse"
      ],
      "god": "Чистота",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Purge the Witch / Очистить Ведьму",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Сороритас",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Псайкер, получивший непоглощённый урон от её огнемёта, проходит тест W+0, или не может манифестировать до конца следующего Хода.",
      "tier": 2,
      "requirement": "Hatred (Ведьмы)",
      "aptitudes": [
        "bs",
        "offence"
      ],
      "god": "Доблесть",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Holy Trinity / Святая Троица",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Сороритас",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Сменить болтер, огнемёт и мельту в руках — свободное действие. Если в одном бою использовала все три — +1 Очко Судьбы.",
      "tier": 2,
      "requirement": "Weapon Training (Bolt, Flame, Melta)",
      "aptitudes": [
        "bs",
        "general"
      ],
      "god": "Чистота",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Act of Faith / Акт Веры",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Сороритас",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Раз за сессию может совершить Чудо Веры, не тратя Очка Судьбы.",
      "tier": 2,
      "requirement": "True Faith",
      "aptitudes": [
        "wp",
        "psyker"
      ],
      "god": "Вера",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Unbroken Sisterhood / Несломленное Сестринство",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Сороритас",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Раз за бой за Очко Судьбы все Сёстры в Командном Присутствии мгновенно выходят из Шока, Паники и Подавления.",
      "tier": 3,
      "requirement": "Inf 30",
      "aptitudes": [
        "wp",
        "social"
      ],
      "god": "Стойкость",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "And They Shall Know No Fear / И Не Ведают Они Страха",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Доктрины Кодекса",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Иммунитет к Страху не сверхъестественной природы. Сломленный Паникой, приходит в себя в начале следующего Хода автоматически.",
      "tier": 1,
      "requirement": "Раса Астартес",
      "aptitudes": [
        "wp",
        "defence"
      ],
      "god": "Стойкость",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Codex Discipline / Дисциплина Кодекса",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Доктрины Кодекса",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Может пользоваться Доктринами Кодекса (архетип Тактический Десантник), но с бонусом +5 вместо +10.",
      "tier": 1,
      "requirement": "Раса Астартес",
      "aptitudes": [
        "int",
        "social"
      ],
      "god": "Чистота",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Combat Squads / Боевые Отделения",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Доктрины Кодекса",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Отряд под его командой можно разделить на два, и каждая половина получает Командное Присутствие.",
      "tier": 1,
      "requirement": "Command",
      "aptitudes": [
        "int",
        "social"
      ],
      "god": "Прозрение",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Oath of Moment / Клятва Момента",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Доктрины Кодекса",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Перед боем выбирает цель: против неё перебрасывает проваленные броски попадания раз в Раунд.",
      "tier": 2,
      "requirement": "Нет",
      "aptitudes": [
        "ws",
        "offence"
      ],
      "god": "Доблесть",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Shock Assault / Штурмовой Удар",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Доктрины Кодекса",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Натиск даёт ему ещё одну рукопашную атаку в этом Ходу.",
      "tier": 2,
      "requirement": "Нет",
      "aptitudes": [
        "ws",
        "offence"
      ],
      "god": "Доблесть",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Angels of Death / Ангелы Смерти",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Доктрины Кодекса",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Убив врага, получает +2 к Инициативе в следующем Раунде (до +6).",
      "tier": 2,
      "requirement": "Нет",
      "aptitudes": [
        "ag",
        "offence"
      ],
      "god": "Доблесть",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Honour the Chapter / Честь Ордена",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Доктрины Кодекса",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Ещё один Навык или Талант по выбору становится дружественным, как по Культуре Ордена.",
      "tier": 3,
      "requirement": "Inf 35",
      "aptitudes": [
        "fel",
        "general"
      ],
      "god": "Чистота",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Sanctioned Discipline / Санкционированная Дисциплина",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Санкционированная Псайкана",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Персонаж становится Связанным псайкером и получает −10 к броску по таблице Феноменов.",
      "tier": 1,
      "requirement": "Psyker",
      "aptitudes": [
        "wp",
        "psyker"
      ],
      "god": "Стойкость",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Deny the Witch / Отвергнуть Ведьму",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Санкционированная Псайкана",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Может совершать действие Пси-Капюшон (корбук, стр. 290) без Психического Капюшона, с −10.",
      "tier": 1,
      "requirement": "PR 1",
      "aptitudes": [
        "wp",
        "psyker"
      ],
      "god": "Вера",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Psychic Hood Training / Капюшон Либрариума",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Санкционированная Псайкана",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "+10 к тестам Пси-Капюшона. Действие Пси-Капюшон защищает и союзников в PR×5 м.",
      "tier": 2,
      "requirement": "Deny the Witch",
      "aptitudes": [
        "wp",
        "tech"
      ],
      "god": "Прозрение",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Warp Ward / Варп-Оберег",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Санкционированная Псайкана",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Броски по таблице Прорывов −20.",
      "tier": 2,
      "requirement": "Sanctioned Discipline",
      "aptitudes": [
        "wp",
        "defence"
      ],
      "god": "Вера",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Chorister / Хорист",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Санкционированная Псайкана",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "В Пути Силы «Психический Хор» (корбук, стр. 291) засчитывается за двух хористов.",
      "tier": 2,
      "requirement": "Soul Bound",
      "aptitudes": [
        "wp",
        "psyker"
      ],
      "god": "Прозрение",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Emperor's Radiance / Сияние Императора",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Санкционированная Псайкана",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Атакующие психосилы против демонов и одержимых наносят +PR урона и получают Sanctified.",
      "tier": 3,
      "requirement": "PR 4, True Faith",
      "aptitudes": [
        "wp",
        "psyker"
      ],
      "god": "Вера",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Noospheric Communion / Ноосферное Единение",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Механикус",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Персонаж может молча обмениваться данными с машинами, сервиторами и существами с подходящими имплантами в пределах I.b×5 м. Тесты Tech-Use против его защищённой ноосферы получают −10.",
      "tier": 1,
      "requirement": "Tech-Use+10",
      "aptitudes": [
        "int",
        "tech"
      ],
      "god": "Прозрение",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Rite of Calibration / Обряд Калибровки",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Механикус",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Десять минут работы и тест Tech-Use+0: одно оружие или единица брони до конца следующего боя получает +5 к тестам на применение либо +1 AP соответственно. Повторная калибровка того же предмета до конца сцены невозможна.",
      "tier": 1,
      "requirement": "Tech-Use",
      "aptitudes": [
        "int",
        "finesse"
      ],
      "god": "Чистота",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Binharic Cant / Бинарный Кант",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Механикус",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Литания на бинарном канте позволяет союзникам-Механикус и сервиторам в Командном Присутствии получить +10 против Страха и Подавления до конца Раунда.",
      "tier": 1,
      "requirement": "Linguistics (Binary Cant)",
      "aptitudes": [
        "wp",
        "social"
      ],
      "god": "Вера",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Machine Spirit's Favour / Благоволение Машинного Духа",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Механикус",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Раз за бой после отказа, перегрева или перегрузки снаряжения персонаж проходит тест Tech-Use+0. При успехе негативный эффект отменяется; при провале снаряжение всё равно можно починить обычным порядком.",
      "tier": 2,
      "requirement": "Tech-Use+20",
      "aptitudes": [
        "wp",
        "tech"
      ],
      "god": "Вера",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Overclocked Servos / Форсированные Сервоприводы",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Механикус",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "За полудействие персонаж получает +2 к движению и +10 к тестам S до конца следующего Хода, после чего получает 1 Усталость.",
      "tier": 2,
      "requirement": "Силовая броня или механические импланты",
      "aptitudes": [
        "s",
        "tech"
      ],
      "god": "Доблесть",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Sanctified Unguents / Освящённые Елеи",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Механикус",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Обряд над одной машиной снимает эффекты Haywire и даёт +20 к следующему тесту против Haywire или технического саботажа в течение сцены.",
      "tier": 2,
      "requirement": "Common Lore (Tech)+10",
      "aptitudes": [
        "wp",
        "tech"
      ],
      "god": "Стойкость",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Master of the Motive Force / Владыка Движущей Силы",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Механикус",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Раз за сцену персонаж восстанавливает 1d5+I.b пунктов Структуры повреждённой машины или снимает один негативный эффект с энергетической системы. На живых существ не действует.",
      "tier": 3,
      "requirement": "Tech-Use+30, Forbidden Lore (Archeotech)+10",
      "aptitudes": [
        "int",
        "tech"
      ],
      "god": "Прозрение",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Omnissiah's Vengeance / Месть Омниссии",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Механикус",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Раз за Раунд при попадании по транспорту, сервитору, боевому автоматону или существу с кибернетикой атака получает +2 Pen. Против обычной органики без имплантов не действует.",
      "tier": 3,
      "requirement": "Weapon Training (любая энергетическая или электрическая группа)",
      "aptitudes": [
        "bs",
        "offence"
      ],
      "god": "Доблесть",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Stare of the Law / Взгляд Закона",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Арбитрес",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "+10 к Intimidate и Interrogate против тех, на кого выписан Ордер.",
      "tier": 1,
      "requirement": "Нет",
      "aptitudes": [
        "wp",
        "social"
      ],
      "god": "Доблесть",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Shield Drill / Строевая Выучка",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Арбитрес",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Если союзник со щитом стоит в 2 м, Парирование щитом получает +10.",
      "tier": 1,
      "requirement": "Нет",
      "aptitudes": [
        "t",
        "defence"
      ],
      "god": "Стойкость",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Shock Expert / Мастер Шока",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Арбитрес",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Тесты против Shocking его оружия получают −10.",
      "tier": 1,
      "requirement": "Weapon Training (Shock)",
      "aptitudes": [
        "ws",
        "finesse"
      ],
      "god": "Чистота",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Precinct Contacts / Связи Участка",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Арбитрес",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "+10 к Inquiry и Реквизиции в участках Арбитрес любого мира.",
      "tier": 1,
      "requirement": "Нет",
      "aptitudes": [
        "fel",
        "social"
      ],
      "god": "Прозрение",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Hard Arrest / Жёсткое Задержание",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Арбитрес",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Оглушённую или схваченную цель он сковывает наручниками полудействием без теста.",
      "tier": 2,
      "requirement": "Takedown",
      "aptitudes": [
        "ws",
        "offence"
      ],
      "god": "Доблесть",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Amputator Drill / Работа Ампутаторами",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Арбитрес",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Патроны Ампутатор в его дробовике получают ещё +1 Pen, а смена типа патронов — свободное действие.",
      "tier": 2,
      "requirement": "Weapon Training (Solid Projectile)",
      "aptitudes": [
        "bs",
        "finesse"
      ],
      "god": "Чистота",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Letter of the Lex / Знаток Лекса",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Арбитрес",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Выписывает Ордер за 10 минут вместо часа. +10 к Давлению, если ссылается на конкретный закон.",
      "tier": 2,
      "requirement": "Scholastic Lore (Judgement)+20",
      "aptitudes": [
        "int",
        "knowledge"
      ],
      "god": "Прозрение",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Unbending Law / Несгибаемый Закон",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Арбитрес",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Иммунитет к Давлению и подкупу со стороны тех, против кого он ведёт дело. Раз за сессию перебрасывает проваленный тест W против социального воздействия.",
      "tier": 3,
      "requirement": "Inf 30",
      "aptitudes": [
        "wp",
        "defence"
      ],
      "god": "Стойкость",
      "specialization": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  }
];

export const LOYALIST_TRAITS_LIBRARY = [
  {
    "name": "Blessed / Благословлённый",
    "type": "trait",
    "img": "icons/svg/upgrade.svg",
    "folder": "Империум",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "+1 к максимуму Очков Судьбы. Не может быть Одержим, пока Cor ниже 40.",
      "source": "Книга Трона",
      "hasRating": false,
      "rating": 0,
      "effects": {}
    }
  },
  {
    "name": "Pure Soul / Чистая Душа (X)",
    "type": "trait",
    "img": "icons/svg/upgrade.svg",
    "folder": "Империум",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Получаемая Порча уменьшается на X (минимум 1).",
      "source": "Книга Трона",
      "hasRating": true,
      "rating": 1,
      "effects": {}
    }
  },
  {
    "name": "Sanctified Flesh / Освящённая Плоть",
    "type": "trait",
    "img": "icons/svg/upgrade.svg",
    "folder": "Империум",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Его естественное оружие и безоружные атаки получают Sanctified. Демоны, атакующие его голыми руками, получают 1d5 урона.",
      "source": "Книга Трона",
      "hasRating": false,
      "rating": 0,
      "effects": {}
    }
  },
  {
    "name": "Zealot / Фанатик Веры",
    "type": "trait",
    "img": "icons/svg/upgrade.svg",
    "folder": "Империум",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Иммунитет к Запугиванию и Страху от еретиков. Не может отступать от врагов Императора без теста W+0; от врагов, против которых действует его иммунитет к Страху, он не отступает добровольно.",
      "source": "Книга Трона",
      "hasRating": false,
      "rating": 0,
      "effects": {}
    }
  }
];

export const LOYALIST_PRAYERS_LIBRARY = [
  {
    "name": "Император Защищает",
    "type": "talent",
    "img": "icons/svg/book.svg",
    "folderParent": "Империум",
    "folder": "Молитвы Воодушевления",
    "system": {
      "description": "",
      "notes": "«Он стоит между нами и тьмой. Чего нам бояться?»",
      "benefit": "+10 к тестам Страха и Шока.\n\nПолное действие · Common Lore (Imperial Creed)+0 · раз за сцену.",
      "tier": 1,
      "requirement": "Common Lore (Imperial Creed); 100 xp",
      "aptitudes": [
        "wp",
        "social"
      ],
      "god": "Вера",
      "specialization": "Молитва Воодушевления",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Только Смерть Освобождает от Долга",
    "type": "talent",
    "img": "icons/svg/book.svg",
    "folderParent": "Империум",
    "folder": "Молитвы Воодушевления",
    "system": {
      "description": "",
      "notes": "«Пока ты дышишь, ты служишь. Поднимись!»",
      "benefit": "+10 к Морали и Подавлению. Раз за действие Молитвы союзник может встать из положения лёжа свободным действием.\n\nПолное действие · Common Lore (Imperial Creed)+0 · раз за сцену.",
      "tier": 1,
      "requirement": "Common Lore (Imperial Creed); 100 xp",
      "aptitudes": [
        "wp",
        "social"
      ],
      "god": "Вера",
      "specialization": "Молитва Воодушевления",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Гимн Крестового Похода",
    "type": "talent",
    "img": "icons/svg/book.svg",
    "folderParent": "Империум",
    "folder": "Молитвы Воодушевления",
    "system": {
      "description": "",
      "notes": "«Вперёд, и пусть наши шаги будут приговором!»",
      "benefit": "+10 WS и +10 к тестам против Страха во время Натиска.\n\nПолное действие · Common Lore (Imperial Creed)+0 · раз за сцену.",
      "tier": 1,
      "requirement": "Common Lore (Imperial Creed); 100 xp",
      "aptitudes": [
        "wp",
        "social"
      ],
      "god": "Вера",
      "specialization": "Молитва Воодушевления",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Псалом Непоколебимых",
    "type": "talent",
    "img": "icons/svg/book.svg",
    "folderParent": "Империум",
    "folder": "Молитвы Воодушевления",
    "system": {
      "description": "",
      "notes": "«Мы не отступим. Здесь стена. Здесь Трон.»",
      "benefit": "+10 к Морали и Подавлению; при провале Подавления длительность эффекта уменьшается на 1 Раунд вместо обычного результата.\n\nПолное действие · Common Lore (Imperial Creed)+0 · раз за сцену.",
      "tier": 1,
      "requirement": "Common Lore (Imperial Creed); 100 xp",
      "aptitudes": [
        "wp",
        "social"
      ],
      "god": "Вера",
      "specialization": "Молитва Воодушевления",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Молитва Мученика",
    "type": "talent",
    "img": "icons/svg/book.svg",
    "folderParent": "Империум",
    "folder": "Молитвы Воодушевления",
    "system": {
      "description": "",
      "notes": "«Боль пройдёт. Имя останется.»",
      "benefit": "+10 к тестам T против Усталости, Оглушения и продолжительного урона. Не уменьшает сами Раны.\n\nПолное действие · Common Lore (Imperial Creed)+0 · раз за сцену.",
      "tier": 1,
      "requirement": "Common Lore (Imperial Creed); 100 xp",
      "aptitudes": [
        "wp",
        "social"
      ],
      "god": "Вера",
      "specialization": "Молитва Воодушевления",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Наставление Воина",
    "type": "talent",
    "img": "icons/svg/book.svg",
    "folderParent": "Империум",
    "folder": "Молитвы Воодушевления",
    "system": {
      "description": "",
      "notes": "«Дыхание ровно. Прицел верен. Император судит итог.»",
      "benefit": "+10 BS, если персонаж не двигался в этот Ход.\n\nПолное действие · Common Lore (Imperial Creed)+0 · раз за сцену.",
      "tier": 1,
      "requirement": "Common Lore (Imperial Creed); 100 xp",
      "aptitudes": [
        "wp",
        "social"
      ],
      "god": "Вера",
      "specialization": "Молитва Воодушевления",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Литания Ненависти",
    "type": "talent",
    "img": "icons/svg/book.svg",
    "folderParent": "Империум",
    "folder": "Молитвы Воодушевления",
    "system": {
      "description": "",
      "notes": "«Назови врага — и не дай ему пощады.»",
      "benefit": "При чтении называется один вид врагов или организация. +10 WS и BS против них. Талант Litany of Hate позволяет читать её полудействием.\n\nПолное действие · Common Lore (Imperial Creed)+0 · раз за сцену.",
      "tier": 1,
      "requirement": "Common Lore (Imperial Creed); 100 xp",
      "aptitudes": [
        "wp",
        "social"
      ],
      "god": "Вера",
      "specialization": "Молитва Воодушевления",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Плач Покаяния",
    "type": "talent",
    "img": "icons/svg/book.svg",
    "folderParent": "Империум",
    "folder": "Молитвы Воодушевления",
    "system": {
      "description": "",
      "notes": "«Мы ошибались. Теперь мы искупим.»",
      "benefit": "Союзники немедленно снимают один эффект Паники или Шока, но не Ментальное Расстройство. Каждый может получить такой эффект раз за сцену.\n\nПолное действие · Common Lore (Imperial Creed)+0 · раз за сцену.",
      "tier": 1,
      "requirement": "Common Lore (Imperial Creed); 100 xp",
      "aptitudes": [
        "wp",
        "social"
      ],
      "god": "Вера",
      "specialization": "Молитва Воодушевления",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Слово Пастыря",
    "type": "talent",
    "img": "icons/svg/book.svg",
    "folderParent": "Империум",
    "folder": "Молитвы Воодушевления",
    "system": {
      "description": "",
      "notes": "«Смотри на своих. Веди их. Они — твоя клятва.»",
      "benefit": "+10 к Command и +2 м к Командному Присутствию читающего.\n\nПолное действие · Common Lore (Imperial Creed)+0 · раз за сцену.",
      "tier": 1,
      "requirement": "Common Lore (Imperial Creed); 100 xp",
      "aptitudes": [
        "wp",
        "social"
      ],
      "god": "Вера",
      "specialization": "Молитва Воодушевления",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Молитва Странника",
    "type": "talent",
    "img": "icons/svg/book.svg",
    "folderParent": "Империум",
    "folder": "Молитвы Воодушевления",
    "system": {
      "description": "",
      "notes": "«Дорога испытывает тело, но не долг.»",
      "benefit": "+10 к Survival и тестам против Усталости от марша, жары, холода и лишений.\n\nПолное действие · Common Lore (Imperial Creed)+0 · раз за сцену.",
      "tier": 1,
      "requirement": "Common Lore (Imperial Creed); 100 xp",
      "aptitudes": [
        "wp",
        "social"
      ],
      "god": "Вера",
      "specialization": "Молитва Воодушевления",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Рука Милосердия",
    "type": "talent",
    "img": "icons/svg/book.svg",
    "folderParent": "Империум",
    "folder": "Молитвы Воодушевления",
    "system": {
      "description": "",
      "notes": "«Служи живым, чтобы они могли служить Ему.»",
      "benefit": "+10 к Medicae и +10 к тестам против Страха при виде раненых союзников. Не заменяет инструменты и время лечения.\n\nПолное действие · Common Lore (Imperial Creed)+0 · раз за сцену.",
      "tier": 1,
      "requirement": "Common Lore (Imperial Creed); 100 xp",
      "aptitudes": [
        "wp",
        "social"
      ],
      "god": "Вера",
      "specialization": "Молитва Воодушевления",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Катехизис Изгнания",
    "type": "talent",
    "img": "icons/svg/book.svg",
    "folderParent": "Империум",
    "folder": "Молитвы Воодушевления",
    "system": {
      "description": "",
      "notes": "«Нечистый, ты не имеешь здесь власти!»",
      "benefit": "+10 к следующему тесту Экзорцизма или Изгнания, начатому до конца действия Молитвы. Само чтение не является ритуалом.\n\nПолное действие · Common Lore (Imperial Creed)+0 · раз за сцену.",
      "tier": 1,
      "requirement": "Common Lore (Imperial Creed); 100 xp",
      "aptitudes": [
        "wp",
        "social"
      ],
      "god": "Вера",
      "specialization": "Молитва Воодушевления",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  }
];

export const LOYALIST_ORIGINS = [
  {
    "roll": 1,
    "name": "Мир-Улей",
    "mods": {
      "ag": 3,
      "fel": 3,
      "t": -3
    },
    "modsText": "+3 A, +3 F, −3 T",
    "feature": "Дитя Шпилей",
    "text": "Common Lore (Underworld) и Navigation (Surface) для ульев +10. +10 к Stealth и Awareness в толпе; Трудным Ландшафтом для него не считаются руины, свалки и тоннели подулья.",
    "pickTwo": false
  },
  {
    "roll": 2,
    "name": "Мир Смерти",
    "mods": {
      "s": 3,
      "t": 3,
      "fel": -3
    },
    "modsText": "+3 S, +3 T, −3 F",
    "feature": "Выживальщик",
    "text": "Survival+10, Resistance (Poisons). +10 к тестам против враждебной среды. −10 к социальным тестам в «цивилизованной» обстановке, пока не проведёт там хотя бы месяц.",
    "pickTwo": false
  },
  {
    "roll": 3,
    "name": "Мир-Кузница",
    "mods": {
      "int": 3,
      "t": 3,
      "fel": -3
    },
    "modsText": "+3 I, +3 T, −3 F",
    "feature": "Подданный Омниссии",
    "text": "Common Lore (Tech)+10, Tech-Use. Linguistics (Binary Cant) понимает, но не говорит. +10 к Реквизиции у Адептус Механикус.",
    "pickTwo": false
  },
  {
    "roll": 4,
    "name": "Мир-Храм",
    "mods": {
      "wp": 3,
      "fel": 3,
      "per": -3
    },
    "modsText": "+3 W, +3 F, −3 P",
    "feature": "Взращённый в Вере",
    "text": "Common Lore (Imperial Creed)+10. +10 к тестам против Страха, вызванного демонами и колдовством. Первое Чудо Веры (глава VI) стоит ему на 100 xp дешевле.",
    "pickTwo": false
  },
  {
    "roll": 5,
    "name": "Феодальный Мир",
    "mods": {
      "ws": 3,
      "s": 3,
      "int": -3
    },
    "modsText": "+3 WS, +3 S, −3 I",
    "feature": "Кровь и Сталь",
    "text": "Melee Training (любое 1), Skilled Rider или Survival. Сложную технику (кроме оружия) первые полгода использует с −10.",
    "pickTwo": false
  },
  {
    "roll": 6,
    "name": "Рождённый в Пустоте",
    "mods": {
      "wp": 3,
      "int": 3,
      "s": -3
    },
    "modsText": "+3 W, +3 I, −3 S",
    "feature": "Дитя Пустоты",
    "text": "Navigation (Stellar) или Operate (Voidship). В невесомости и микрогравитации использует I вместо A и получает Преимущество. −5 к социальным тестам с «планетниками» (он им непривычен).",
    "pickTwo": false
  },
  {
    "roll": 7,
    "name": "Мир-Крепость",
    "mods": {
      "bs": 3,
      "wp": 3,
      "fel": -3
    },
    "modsText": "+3 BS, +3 W, −3 F",
    "feature": "Врата Ада",
    "text": "Common Lore (War)+10, Talent Hatred (Хаос). +10 к тестам Морали против сил Хаоса.",
    "pickTwo": false
  },
  {
    "roll": 8,
    "name": "Аграрный Мир",
    "mods": {
      "t": 3,
      "s": 3,
      "int": -3
    },
    "modsText": "+3 T, +3 S, −3 I",
    "feature": "Земля и Труд",
    "text": "Trade (Farmer) или Survival+10, Talent Hardy или Tireless. Не нуждается в изысканной пище и легко переносит тяжёлый физический труд.",
    "pickTwo": false
  },
  {
    "roll": 9,
    "name": "Схола Прогениум",
    "mods": {
      "ws": 3,
      "wp": 3,
      "fel": -3
    },
    "modsText": "+3 WS, +3 W, −3 F",
    "feature": "Сирота Империума",
    "text": "Common Lore (Imperial Creed), Scholastic Lore (Tactica Imperialis), Weapon Training (Primary). Talent Hatred (по выбору: Ксеносы, Еретики или Мутанты).",
    "pickTwo": false
  },
  {
    "roll": 10,
    "name": "Имперский Мир",
    "mods": {},
    "modsText": "+2 к двум Х-кам на выбор",
    "feature": "Обычный Подданный",
    "text": "Common Lore (Imperium)+10 и Common Lore (любое 1). Не получает штрафов к социальным тестам ни в одной имперской среде.",
    "pickTwo": true
  }
];

export const GOD_TYRANNY = [
  {
    "from": 1,
    "to": 3,
    "name": "Шёпот",
    "text": "Голос в крови, видения, сны. Тест W+0, при провале +1 Порча."
  },
  {
    "from": 4,
    "to": 5,
    "name": "Искушение",
    "text": "Бог предлагает силу: до конца сессии Unnatural (+2) к Характеристике Бога (Кхорн — WS, Нургл — T, Слаанеш — A, Тзинч — W) или полное исцеление прямо сейчас. Согласие: +1d5 Порчи и +1 Притязание. Отказ: тест W−10, при провале 1 Усталость от внутренней борьбы."
  },
  {
    "from": 6,
    "to": 7,
    "name": "Охота",
    "text": "Демоны Бога-хозяина чуют персонажа: получают Преимущество на его поиск. В ближайшей подходящей сцене появляется Низший Демон или культ этого Бога."
  },
  {
    "from": 8,
    "to": 9,
    "name": "Зов Крови",
    "text": "Просыпается порок Геносемени. XII: при виде крови тест W+0, иначе Ярость. XIV: тяжёлая болезнь (корбук, стр. 470) на сессию. III: Гиперчувствительность — −10 к тестам, кроме Awareness, до конца сессии. XV: плоть течёт — тест T+0, иначе временная мутация до конца сессии."
  },
  {
    "from": 10,
    "to": 10,
    "name": "Клеймо",
    "text": "Бог пытается поставить метку. Тест W−20, при провале персонаж получает Метку Бога-хозяина и 2d10 Порчи. Метку снимает только Экзорцизм с тестом −30."
  }
];

export const GOD_CLAIM_TEXT = "**Печать Генокода.** Персонаж начинает игру с 1d10 Порчи.\n\n**Притязание (0-10).** Насколько крепко Бог держит персонажа. Стартовое значение — 1d5.\n\n**Притязание растёт на +1, когда персонаж:**\n- получает Порчу;\n- впадает в Ярость (XII), заражается болезнью (XIV), предаётся излишеству (III) или манифестирует психосилу с Феноменом (XV);\n- совершает Прегрешение, если его Добродетель — отражение Бога-хозяина: Доблесть для XII, Стойкость для XIV, Чистота для III, Прозрение для XV.\n\nВстреча с демоном или артефактом Бога-хозяина даёт +2.\n\n**Притязание падает:**\n- на 1d5 — за успешный ритуал Экзорцизма над персонажем (глава VI);\n- на 1 — раз в месяц за исповедь у Капеллана или проповедника с тестом W+0.\n\n**Испытание.** В начале каждой сессии ГМ бросает 1d10. Если результат не больше Притязания, Бог напоминает о себе — бросок по таблице «Тирания Бога».\n\n**Падение.** Достигнув 100 Порчи, персонаж падает сразу к Богу-хозяину: становится Хаоситом с Покровительством этого Бога и получает его Метку.";

export const LOYAL_MINDSETS = {
  "Пуританин": "Врага надо уничтожать, а не изучать. Пуританин получает +10 к тестам против Порчи и против Страха, вызванного демонами. Forbidden Lore (Daemons, Warp, Heresy) для него всегда враждебны. Прикоснуться к запретному артефакту для пуританина — Прегрешение независимо от Добродетели.",
  "Радикал": "Чтобы победить врага, надо понять его, а порой и использовать его оружие. Радикал не получает штрафов к Forbidden Lore и может пользоваться ксенотехом, демоническим оружием и запретными томами без Прегрешения. Но каждое такое применение даёт ему 1 Порчу (от Провала), а пуритане относятся к нему с подозрением (−10 к социальным тестам, если они знают о его методах)."
};

export const SORORITAS_ORDERS = [
  {
    "name": "Нашей Мученицы Леди",
    "friendly": "Fearless, Furious Assault",
    "feature": "Кровь Мучениц",
    "text": "Раз за бой, когда Сестра в пределах видимости гибнет, до конца боя +10 WS и BS. Повторные срабатывания не суммируются, общий бонус не превышает +20."
  },
  {
    "name": "Посеребрённого Покрова",
    "friendly": "True Grit, Tenacity",
    "feature": "Безмолвная Стойкость",
    "text": "Раз за бой игнорирует один эффект Шока или Подавления."
  },
  {
    "name": "Кровавой Розы",
    "friendly": "Berserk Charge, Swift Attack",
    "feature": "Алая Ярость",
    "text": "Эвисцератор и цепное оружие получают +1 Качество при старте. В Ярости сохраняет Избегание."
  },
  {
    "name": "Священной Розы",
    "friendly": "Iron Discipline, Air of Authority",
    "feature": "Безмятежность",
    "text": "Союзники в Командном Присутствии получают +10 к тестам против Страха и Порчи (дополнительно к Ореолу Святости, если он есть)."
  },
  {
    "name": "Эбенового Кубка",
    "friendly": "Common Lore (Imperial Creed), Total Recall",
    "feature": "Древнейший Орден",
    "text": "При одном и более Успехе её Литании и Молитвы (глава VI) дают +5 сверх обычного бонуса; их общий бонус не превышает +20. +10 к тестам Экзорцизма."
  },
  {
    "name": "Доблестного Сердца",
    "friendly": "True Grit, Die Hard",
    "feature": "Покаянный Обет",
    "text": "Раз за сцену может получить 1 Рану, чтобы перебросить проваленный тест."
  }
];

export const GUARD_REGIMENTS = [
  {
    "name": "Кадия",
    "mods": {
      "bs": 3,
      "wp": 3
    },
    "modsText": "+3 BS, +3 W",
    "friendly": "Hunker Down, Nerves of Steel",
    "feature": "Рождён у Врат",
    "text": "+10 к тестам против Страха демонов и Порчи у Ока Ужаса.",
    "gear": "Lasgun (Good.Q)"
  },
  {
    "name": "Катачан",
    "mods": {
      "s": 3,
      "t": 3
    },
    "modsText": "+3 S, +3 T",
    "friendly": "Survival, Takedown",
    "feature": "Смертельный Мир",
    "text": "+20 к Survival в джунглях; иммунитет к естественным ядам R0-1.",
    "gear": "Нож Катачан (Knife +Mono) вместо Flak — Flak Vest"
  },
  {
    "name": "Криг",
    "mods": {
      "t": 3,
      "wp": 3
    },
    "modsText": "+3 T, +3 W",
    "friendly": "Duty Above All, Cannon Fodder",
    "feature": "Искупление Кровью",
    "text": "Не проходит тесты Страха при отступлении — он не отступает. −10 ко всем социальным тестам.",
    "gear": "Противогаз, Lasgun (Lucius), Шинель"
  },
  {
    "name": "Мордиан",
    "mods": {
      "wp": 3,
      "bs": 3
    },
    "modsText": "+3 W, +3 BS",
    "friendly": "Iron Discipline, Combat Formation",
    "feature": "Железная Гвардия",
    "text": "Подавление против строя из 3+ мордианцев −10.",
    "gear": "Парадная униформа как Flak (Good.Q)"
  },
  {
    "name": "Валхалла",
    "mods": {
      "t": 3,
      "wp": 3
    },
    "modsText": "+3 T, +3 W",
    "friendly": "Tireless, Hardy",
    "feature": "Сыны Льда",
    "text": "Иммунитет к холоду; тесты против Страха в окружении с +10.",
    "gear": "Шинель (Flak Coat, утеплённая)"
  },
  {
    "name": "Талларн",
    "mods": {
      "ag": 3,
      "per": 3
    },
    "modsText": "+3 A, +3 P",
    "friendly": "Skilled Rider, Sprint",
    "feature": "Пустынные Рейдеры",
    "text": "+10 к Stealth и Survival в пустыне; удары из засады +10.",
    "gear": "Плащ, тюрбан (Rebreather)"
  },
  {
    "name": "Армагеддон",
    "mods": {
      "t": 3,
      "bs": 3
    },
    "modsText": "+3 T, +3 BS",
    "friendly": "Hardy, Hunker Down",
    "feature": "Стальной Легион",
    "text": "Механизированный полк: Operate (Surface)+10.",
    "gear": "Противогаз, шинель Стального Легиона"
  },
  {
    "name": "Вострой",
    "mods": {
      "bs": 3,
      "int": 3
    },
    "modsText": "+3 BS, +3 I",
    "friendly": "Tech-Use, Lightning Reflexes",
    "feature": "Первенцы",
    "text": "Огнестрельное оружие полка стартует с +1 Качеством; −5 к Charm (вечный долг).",
    "gear": "Hot-shot Lasgun (Good.Q)"
  }
];

export const MINOR_ORDOS = [
  {
    "name": "Ордо Хронос",
    "spec": "Счёт, учёт, налог, время",
    "text": "Commerce и Logic дружественны. +20 к поиску улик в документах и финансах. Раз за сессию — переброс любого теста Lore.",
    "feature": "Счёт, учёт, налог, время"
  },
  {
    "name": "Ордо Сикариус",
    "spec": "Безопасность Инквизиции, внутренние враги",
    "text": "Scrutiny и Security дружественны. +10 к тестам против Deceive и маскировки. Вне Ордоса не доверяет никому: −10 к Charm.",
    "feature": "Безопасность Инквизиции, внутренние враги"
  },
  {
    "name": "Ордо Машинум",
    "spec": "Надзор за Механикус, тех-ересь",
    "text": "Tech-Use и Forbidden Lore (Archeotech) дружественны. Hatred (тех-еретики). +10 к Давлению на Механикус.",
    "feature": "Надзор за Механикус, тех-ересь"
  },
  {
    "name": "Ордо Сепультурум",
    "spec": "Нежить, чумные культы, Ходячие Мертвецы",
    "text": "Medicae и Forbidden Lore (Daemons) дружественны. Hatred (чумные). Иммунитет к болезням R0-2.",
    "feature": "Нежить, чумные культы, Ходячие Мертвецы"
  },
  {
    "name": "Ордо Милитум",
    "spec": "Надзор за армией и флотом",
    "text": "Command и Scholastic Lore (Tactica Imperialis) дружественны. Давление действует на офицеров Гвардии и флота вне любой вертикали.",
    "feature": "Надзор за армией и флотом"
  }
];

