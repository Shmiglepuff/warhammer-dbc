// module/constants/loyalist-archetypes.mjs
// Базовые архетипы «Книги Трона» (вынесены из 930 КБ loyalists.mjs, чтобы
// constants/archetypes.mjs не тянул LOYALIST_ELITES и каталоги сидера).
export const LOYALIST_ARCHETYPES = {
  "loyal01": {
    "name": "Страж",
    "race": "custodes",
    "group": "Империум — Архетип Кустодия",
    "wounds": "18+1d5",
    "charBonus": {},
    "skills": "Command, Intimidate, Scholastic Lore (Tactica Imperialis)+10, Interrogate или Charm.",
    "talents": "Counter Attack, Sure Strike, Swift Attack, Blademaster или Bodyguard.",
    "gear": "Броня Аурамита (глава VIII). Копьё Стража (обычного качества) или Клинок Часового (обычного качества) и Щит Претория, или Топор Кастеляна.",
    "trait": {
      "name": "Клятва Моментус / Oath of the Momentus",
      "benefit": "Перед боем Страж называет одного противника. Против него Страж получает +10 к атакам и Избеганию и может перебрасывать урон (один раз на атаку). За 1 Очко Судьбы он может сменить цель Клятвы в свой Ход свободным действием."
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
    "skills": "Athletics, Awareness, Dodge, Parry, Common Lore (Imperial Guard)+10, Common Lore (War), Scholastic Lore (Tactica Imperialis), Operate (Surface), Command или Intimidate, Survival или Stealth, Tech-Use или Medicae, Dodge+10 или Parry+10.",
    "talents": "Jaded, Quick Draw, Rapid Reload, Weapon Training (Las, Primary, Solid Projectile, любые 2), Catfall или Combat Sense, Sure Strike или Deadeye Shot или Marksman, Bayonet Charge или Covering Fire, Hunker Down или Tracking Aim, Trench Bomber или Take Cover!, Double Team или Takedown, Hip Shooting или Double Tap.",
    "gear": "Lasgun (Best.Q) или Long-Las (Good.Q) или Plasma Gun или Flamer (Good.Q) (Огрин: Ripper Gun); Laspistol (Best.Q) или Autopistol (Best.Q); Chainsword (Good.Q) или Knife (+Mono) и штык; 4 модификации для оружия (до R2); Reinforced Flak или Full Flak Armour (Best.Q) и Flak Longcoat; 3 модификации для брони (до R2); 4 Frag, 4 Krak и 2 Smoke Grenade; Rebreather (Good.Q) или Magnoculars (Good.Q) или Vox Caster; Medkit (Good.Q).",
    "trait": {
      "name": "Удержать Рубеж / Hold the Line",
      "benefit": "Находясь в укрытии либо в 2 м от союзника, Гвардеец получает +10 к тестам Морали, Страха, Шока и Подавления. Подчинённые и союзники в его Командном Присутствии (или в том же укрытии) получают +10 против Подавления и перебрасывают единицы на кубиках урона при стрельбе по цели, которую Гвардеец уже поразил в этом Раунде (Перекрёстный Огонь). Провалив тест Морали, Страха, Шока или Подавления, Гвардеец может потратить 1 Очко Судьбы и преуспеть с 1 Успехом (работает и при Добродетели Стойкость)."
    },
    "desc": "Ветеран полка Имперской Гвардии — один из немногих, кто пережил десятки штурмов и усвоил главную науку войны: сталь, укрытие и перекрёстный огонь важнее пустой бравады."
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
    "skills": "Acrobatics, Athletics+10, Awareness+10, Common Lore (Militarum Tempestus, War), Common Lore (Imperial Creed), Dodge+10, Operate (Aeronautica), Stealth+10, Survival, Security или Tech-Use.",
    "talents": "Jaded, Quick Draw, Rapid Reload, Deadeye Shot, Weapon Training (Las, Primary, Shock, любые 2), Hatred (любое 1), Hip Shooting или Double Tap, Leap Up или Catfall, Lightning Reflexes или Combat Sense, Takedown или Disarm, Marksman или Sharpshooter.",
    "gear": "Hotshot Lasgun (Good.Q) или Hotshot Volleygun с заплечной батареей; Hotshot Pistol (Good.Q); Knife (+Mono) или Shock Maul; 4 модификации для оружия (до R2); Tempestus Carapace (Good.Q); 3 модификации для брони (до R2); Grav-Chute; 4 Frag, 4 Krak и 2 Smoke или Stun Grenade; Vox-Bead (Good.Q).",
    "trait": {
      "name": "Удар с Высадки / Drop Assault",
      "benefit": "В первый Раунд боя после высадки, прорыва помещения или засады (гравишют, десантный челнок, телепорт, штурм двери) Штурмовик получает +10 ко всем атакам, +2 к Инициативе и бесплатное полудвижение. Стреляя по целям в пределах половинной дальности своего оружия, он игнорирует штрафы за дым и слабый свет. Раз за бой он может потратить 1 Очко Судьбы, чтобы Избежать атаки, не тратя Реакцию."
    },
    "desc": "Выпускник Схолы Прогениум, натасканный убивать по приказу и не задавать вопросов. Отряды Темпестуса падают с неба туда, куда Гвардии не дойти."
  },
  "loyal04": {
    "name": "Комиссар-Кадет",
    "race": "human",
    "group": "Империум — Официо Префектус",
    "wounds": "10+1d5",
    "charBonus": {
      "fel": 5,
      "wp": 2
    },
    "skills": "Awareness, Command+10, Intimidate+10, Interrogate, Scrutiny+10, Common Lore (Imperial Guard, Imperial Creed), Scholastic Lore (Tactica Imperialis), Parry, Dodge, Charm или Deceive.",
    "talents": "Air of Authority, Iron Discipline, Field Execution, Quick Draw, Jaded, Weapon Training (Bolt, Chain, Las, Primary), Melee Training (Меч), Disturbing Voice или Radiant Presence, Sure Strike или Deadeye Shot, Commissarial Presence или Stern Discipline.",
    "gear": "Bolt Pistol (Good.Q) или Plasma Pistol; Chainsword (Good.Q) или Power Sword; 3 модификации для оружия (до R2); Carapace Chestplate и Flak Longcoat (Good.Q); 2 модификации для брони (до R2); Loud Hailer (Good.Q); Vox-Bead; униформа и фуражка Официо Префектус.",
    "trait": {
      "name": "Сила Примера / By Example",
      "benefit": "Союзники в Командном Присутствии комиссара могут использовать его W вместо своей для тестов Морали, Страха и Шока. Казнив бегущего подчинённого (Field Execution), комиссар немедленно снимает Панику, Шок и Подавление со всех подчинённых в Командном Присутствии; потратив 1 Очко Судьбы в свой Ход либо убив вражеского офицера или чемпиона в бою, он достигает того же эффекта без казни союзника — одной жёсткой командой и личным примером."
    },
    "desc": "Офицер политической службы, чьё дело — вера и дисциплина полка. Его болт-пистолет решает споры, которых не решила проповедь."
  },
  "loyal05": {
    "name": "Арбитр",
    "race": "human",
    "group": "Империум — Адептус Арбитрес",
    "wounds": "11+1d5",
    "charBonus": {
      "t": 5,
      "per": 2
    },
    "skills": "Awareness+10, Inquiry+10, Interrogate+10, Intimidate+10, Scrutiny+10, Dodge, Parry, Athletics, Operate (Surface), Common Lore (Adeptus Arbites)+10, Scholastic Lore (Judgement)+10, Security или Logic.",
    "talents": "Jaded, Takedown, Quick Draw, Weapon Training (Shock, Solid Projectile, Primary, любые 1), Melee Training (Булава), Hunker Down или Double Team, Bodyguard или Disarm, Paranoia или Light Sleeper, Stare of the Law или Shield Drill или Shock Expert, Hard Target или Iron Jaw.",
    "gear": "Vox-Legi Shotgun (Good.Q) и 2 магазина спецпатронов (до R1); Shock Maul (Good.Q); Shock Shield или Lock Shield; 3 модификации для оружия (до R2); Arbites Carapace (Good.Q); 2 модификации для брони (до R2); 2 пары силовых наручников; 2 Stun или Choke Grenade; Значок Арбитра; Vox-Bead.",
    "trait": {
      "name": "Длань Закона / Lex Imperialis",
      "benefit": "+10 к Intimidate, Interrogate и Scrutiny против подозреваемых и нарушителей Закона (+20, если на цель выписан Ордер, глава VIII). Раз в Раунд успешное Парирование щитом или попадание Шоковым оружием накладывает на цель −10 к следующему тесту Избегания или T против Оглушения. Поразив цель Шоковым оружием или щитом, Арбитр может потратить 1 Очко Судьбы: цель Размером 0–1 автоматически Оглушена на 1 Раунд без теста (цели Размером 2+ проходят тест T−20)."
    },
    "desc": "Судья, страж и палач Лекс Империалис. Арбитр не подчиняется планетарным губернаторам: он служит Закону Императора, а власти отвечают перед ним."
  },
  "loyal06": {
    "name": "Сестра Битвы",
    "race": "human",
    "group": "Империум — Адепта Сороритас (только женщины)",
    "wounds": "10+1d5",
    "charBonus": {
      "bs": 5,
      "wp": 2
    },
    "skills": "Athletics, Awareness, Common Lore (Adeptus Ministorum, Imperial Creed)+10, Scholastic Lore (Imperial Creed), Linguistics (High Gothic), Scrutiny, Dodge+10 или Parry+10, Medicae или Tech-Use, Charm или Intimidate.",
    "talents": "Jaded, Quick Draw, Rapid Reload, Hatred (Еретики), Weapon Training (Bolt, Flame, Chain, Primary), Melee Training (Меч), Bolter Doctrine или Deadeye Shot, Hip Shooting или Sure Strike, Unshakeable Will или Unshakeable Faith.",
    "gear": "Bolter (Good.Q) или Flamer (Good.Q); Bolt Pistol; Chainsword или Hand Flamer; 2 модификации для оружия (до R2); Sabbat Power Armour; 1 модификация или система для брони (до R2); Чётки и Священный Текст.",
    "trait": {
      "name": "Пылающее Сердце / Burning Heart",
      "benefit": "Сестра получает Трейт True Faith, знает 1 Чудо Веры I Круга (глава VI) и выбирает Обет одного из шести Орденов Милитант (глава VIII). Она считает рейтинг Страха любых демонов и еретиков на 1 ступень ниже (Страх 1 игнорируется полностью) и получает +10 к тестам сопротивления враждебным психосилам."
    },
    "desc": "Воительница Орденов Милитант (только женщины), чья вера — такое же оружие, как её болтер и керамит доспеха. Сёстры горят огнём, который не гаснет и под тысячей ран."
  },
  "loyal07": {
    "name": "Госпитальер",
    "race": "human",
    "group": "Империум — Орден Госпитальер (только женщины)",
    "wounds": "9+1d5",
    "charBonus": {
      "int": 5,
      "wp": 2
    },
    "skills": "Awareness, Charm+10, Medicae+20, Common Lore (Adeptus Ministorum, Imperial Creed), Scholastic Lore (Chymistry)+10, Trade (Chymist)+10, Scrutiny, Forbidden Lore (Astartes Implants) или Linguistics (High Gothic), Dodge, Parry.",
    "talents": "Frontline Medic, Fast Stitches, Restitching, Resistance (Poisons, Diseases), Quick Draw, Weapon Training (Bolt, Chain, Primary), Jaded или Cold Hearted, Unshakeable Will или Unshakeable Faith, Meditation или Total Recall.",
    "gear": "Bolt Pistol (Good.Q) или Needler Pistol; Chainsword; 1 модификация для оружия (до R2); Light Power Armour; 2 модификации для брони (до R2); Medkit (Best.Q); Chem Injector (Good.Q); 20 доз Химии до R1 и 3 дозы до R2; Чётки.",
    "trait": {
      "name": "Длань Милосердия / Hand of Mercy",
      "benefit": "Первую Помощь Госпитальера можно оказать повторно на то же ранение, если первая попытка провалилась. При успешном лечении (Medicae) цель дополнительно снимает 1 Усталость либо получает +10 к следующему тесту против яда, болезни или кровотечения. Провалив любой тест лечения или стабилизации, Госпитальер может потратить 1 Очко Судьбы и преуспеть с 1 Успехом (работает и при Добродетели Стойкость)."
    },
    "desc": "Сестра-целительница (только женщины), выходящая под шрапнель без колебаний. Её руки зашивают раны святых и закрывают глаза тех, кого уже не спасти."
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
    "skills": "Charm+10, Command+10, Inquiry, Intimidate+10, Scrutiny, Common Lore (Adeptus Ministorum, Imperial Creed)+10, Common Lore (Imperium), Scholastic Lore (Imperial Creed), Scholastic Lore (Legend или Occult), Linguistics (High Gothic), Dodge или Parry.",
    "talents": "Air of Authority, Disturbing Voice, Hatred (Еретики), Frenzy, Quick Draw, Weapon Training (Chain, Flame, Primary, Solid Projectile), Melee Training (Меч), Iron Discipline или Radiant Presence, Canticle of Hate или Unshakeable Faith, Inspire Wrath или Jaded.",
    "gear": "Eviscerator или Chainsword (Best.Q); Hand Flamer (Good.Q) или Autopistol (Best.Q); 2 модификации для оружия (до R2); Full Flak Armour (Good.Q) или Light Carapace под рясой; 2 модификации для брони (до R2); Священное Писание (Good.Q); Loud Hailer (Good.Q); Чётки.",
    "trait": {
      "name": "Огонь Проповеди / Fire of the Sermon",
      "benefit": "Проповедник получает Трейт True Faith, знает 1 Чудо Веры I Круга, выбирает 1 ветвь Имперской Веры и начинает с тремя Молитвами Воодушевления вместо обычных двух (глава VI). Перед боем он проходит тест Charm (F)+0: при успехе до Inf.b союзников получают иммунитет к Страху и Подавлению на первый Раунд боя и +1 к урону в первом рукопашном ударе; за 1 Очко Судьбы эффект охватывает всех союзников в его Командном Присутствии."
    },
    "desc": "Голос Императора среди тех, кто никогда Его не увидит. Проповедник ведёт за собой толпы фанатиков, и ревущий цепной меч в его руках свят наравне с Писанием."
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
    "skills": "Awareness+10, Inquiry+10, Scrutiny+10, Deceive+10, Logic, Security, Stealth, Interrogate, Linguistics (High Gothic), Common Lore (Imperium, Underworld), Forbidden Lore (любые 2), Dodge или Parry.",
    "talents": "Clues from the Crowds, Light Sleeper, Paranoia, Jaded, Quick Draw, Weapon Training (любые 3), Melee Training (любое 1), Total Recall или Unremarkable, Cover Up (суммарно на 6 Inf без траты Inf) или Peer (любые 2), Hatred (Еретики, Ксеносы, Демоны или Псайкеры), Inquisitor’s Gaze или Witch Hunter или Xenologist.",
    "gear": "Laspistol (Best.Q) или Autopistol (Best.Q) или Needler Pistol (Good.Q); Power Sword или Chainsword (Good.Q) или Knife (+Mono, Best.Q); 4 модификации для оружия (до R2); Mesh Armour (Good.Q) или Light Carapace или Flak Longcoat (Best.Q); 3 модификации для брони (до R2); Auspex (Good.Q) или Disguise Kit (Best.Q) или Comm Leach (Good.Q); Photo-Visor или Stummer; Vox-Bead.",
    "trait": {
      "name": "Глаза Ордоса / Eyes of the Ordo",
      "benefit": "Ссылаясь на мандат своего Инквизитора, Аколит получает +10 к Реквизиции и Давлению. Раз за сцену он может получить Преимущество на тест Awareness, Inquiry или Scrutiny при расследовании. Провалив такой тест при поиске критической улики, он может потратить 1 Очко Судьбы и преуспеть с 1 Успехом (работает и при Добродетели Стойкость)."
    },
    "desc": "Глаза, уши и порой руки Инквизитора. Аколит не носит розетту открыто, но вскрывает заговоры, вербует осведомителей и знает, что чужим именем нельзя злоупотреблять."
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
    "skills": "Awareness, Psyniscience+10, Scrutiny, Scholastic Lore (Occult), Common Lore (Adeptus Astra Telepathica), Forbidden Lore (Psykers, Warp)+10, Dodge или Parry.",
    "talents": "Psy Rating (×2), 1000 xp на Психосилы, Jaded, Warp Sense, Weapon Training (Primary, Las), Resistance (Psychic Powers), Strong Minded или Unshakeable Will, Sanctioned Discipline или Deny the Witch.",
    "gear": "Force Staff; Laspistol (Good.Q); Knife (+Mono); Full Flak Armour или Mesh Armour; 2 модификации для оружия или брони (до R1); Psy-focus (Good.Q); Ошейник санкционирования (знак Схоластики Псайкана).",
    "trait": {
      "name": "Санкционирование / Imperial Sanctioning",
      "benefit": "Трейт Psyker (итоговый стартовый рейтинг бPR 2). Персонаж считается Связанным псайкером и не получает стартовой Порчи. Когда он тратит 1 Очко Судьбы на переброс Феномена Варпа, и этот Феномен вызвал Прорыв Варпа, он может перебросить и Прорыв без дополнительной траты Очка Судьбы. Начинает игру с одним ментальным расстройством (тяжесть −1): Схоластика Псайкана не проходит бесследно."
    },
    "desc": "Псайкер, прошедший через Чёрные Корабли и не сломавшийся в Схоластике Псайкана. Он служит полку или Инквизитору, пока Император не заберёт его душу — так или иначе.",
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
    "skills": "Psyniscience+20, Awareness, Scrutiny, Common Lore (Adeptus Astra Telepathica)+10, Linguistics (High Gothic), Scholastic Lore (Cryptology), Forbidden Lore (Warp)+10, Dodge или Parry.",
    "talents": "Psy Rating (×2), 1000 xp на Психосилы (не менее 500 xp в Телепатию или Астропатию), Strong Minded, Warp Sense, Weapon Training (Primary), Heightened Senses (Hearing, Touch), Chorister или Deny the Witch.",
    "gear": "Force Staff (посох астропата); Laspistol или Knife (+Mono); Mesh Undersuit (Good.Q) под рясой астропата; Psy-focus (Good.Q); Таро Императора; Vox-Bead.",
    "trait": {
      "name": "Связанный Душой / Soul-Bound Sight",
      "benefit": "Трейт Psyker (итоговый стартовый рейтинг бPR 2), Связанный, и Трейт Soul-Bound (Император). Астропат слеп физически, но воспринимает мир психически: всё в радиусе P.b×5 м (минимум 10 м) он ощущает через Psyniscience без штрафа за слепоту; существ-Парий в этом радиусе он воспринимает как отчётливые пустые силуэты. Иммунен к Одержимости, тесты против Феноменов и Прорывов получают +10 (не суммируется с другими бонусами архетипа к тем же тестам; Таланты применяются обычно). Психосилы Астропатии и Астропатические Послания (глава V) — его ремесло."
    },
    "extraTraits": [
      { "name": "Soul-Bound (Император) / Связанный Душой (Император)", "benefit": "Душа связана с Императором: иммунитет к Одержимости, −10 к Феноменам Варпа." }
    ],
    "desc": "Связанный душой с Императором, астропат перекрикивает Варп, неся послания между звёздами. Выжженные глаза — вечная цена этой связи.",
    "isPsyker": true,
    "psykerClass": "bound"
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
    "skills": "Linguistics (Binary Cant), Logic, Tech-Use+10, Common Lore (Tech)+20, Forbidden Lore (Mechanicus)+10, Forbidden Lore (Archeotech), Scholastic Lore (Chymistry или Numerology), Trade (Armourer, Weaponsmith), Trade (Engineer или Chymist), Awareness или Medicae, Dodge или Parry, Commerce или Security.",
    "talents": "750 xp на Техночудеса, Die Hard, Technical Knock, Weapon Training (любые 4), Exotic Weapon Training (любое 1), Mechadendrite Use (Weapon, Utility), Apocrypha Coil или Virtual Memory, Meditation или Total Recall, Armour-Monger или Weapon-Tech, Minion (Низший, Машина) или Cold Hearted.",
    "gear": "Hotshot Pistol (Good.Q) или Bolt Pistol или Phosphor Blast Pistol; Power Axe или Arc Maul или Poleaxe (Best.Q, +Mono); Enforcer Carapace и Vulcanized Cloak; 4 Бионики или Кибернетики (до R2 Good.Q или R1 Best.Q); 3 Кибернетики Механикум (до R2); 2 Мехадендрита (R3, R2 Good.Q или R1 Best.Q); Cogitator (Best.Q) и Retinal Display; Combi-Tool (Good.Q).",
    "trait": {
      "name": "Благословение Омниссии / Blessing of the Omnissiah",
      "benefit": "Игнорирует требования по Inf для Миньонов-машин. Провалив тест Tech-Use при ремонте, калибровке или пробуждении машинного духа, может потратить 1 Очко Судьбы и преуспеть с 1 Успехом (работает и при Добродетели Стойкость)."
    },
    "desc": "Жрец Бога-Машины, верный догме Марса. Его плоть уступила место металлу, а молитвы — двоичному канту.",
    "isTechpriest": true,
    "grantsImplants": true
  },
  "loyal13": {
    "name": "Адепт Администратума",
    "race": "human",
    "group": "Империум — Адептус Администратум",
    "wounds": "9+1d5",
    "charBonus": {
      "int": 5,
      "per": 2
    },
    "skills": "Logic+10, Inquiry+10, Scrutiny+10, Commerce+10, Common Lore (Adeptus Administratum, Imperium)+10, Scholastic Lore (любые 3)+10, Forbidden Lore (любое 1), Linguistics (High Gothic, любые 2), Security или Tech-Use, Deceive или Charm, Dodge или Parry.",
    "talents": "Total Recall, Polyglot, Jaded, Weapon Training (Primary, Las, Solid Projectile), Meditation или Workaholic, Paranoia или Light Sleeper, Clues from the Crowds или Cover Up (на 6 Inf без траты Inf), Peer (Administratum, любое 1), Unremarkable или Mimic, Foresight или Wisdom of the Ancients.",
    "gear": "Laspistol (Best.Q) или Autopistol (Best.Q) или Dueling Laser; Knife (+Mono) или Sword; 2 модификации для оружия (до R2); Mesh Armour или Mesh Undersuit (Good.Q) под рясой; 2 модификации для брони (до R2); Cogitator (Best.Q); 3 Data-slate; Servo-skull (Good.Q); Auspex или Magnoculars; Vox-Bead.",
    "trait": {
      "name": "Архивы Терры / Archives of Terra",
      "benefit": "Получает +20 к Реквизиции документов, ордеров, транспортных допусков и сведений и может использовать I вместо F при тестах Commerce и бюрократического Давления. Раз за сцену, потратив 1 Очко Судьбы, извлекает из памяти или архивов точный факт, схему объекта или прецедент: автоматический успех подходящего Lore+10 с I.b Успехами, раскрывающий одну скрытую слабость врага/объекта либо дающий +10 всему отряду на следующую профильную проверку в сцене."
    },
    "desc": "Писец, архивариус, аудитор. Адепт Администратума знает, где лежит любой документ Империума, — и что в нём умолчали."
  },
  "loyal14": {
    "name": "Пустотник",
    "race": "human",
    "group": "Империум — Имперский Флот",
    "wounds": "10+1d5",
    "charBonus": {
      "ag": 5,
      "int": 2
    },
    "skills": "Acrobatics, Awareness+10, Dodge+10, Parry, Navigation (Stellar)+10, Operate (Voidship)+10, Operate (Aeronautica), Common Lore (Imperial Navy)+10, Tech-Use, Command или Intimidate, Security или Commerce.",
    "talents": "Catfall, Quick Draw, Jaded, Rapid Reload, Weapon Training (Las, Solid Projectile, Primary, любые 1), Melee Training (любые 2), Resistance (Cold), Light Sleeper или Combat Sense, Double Team или Takedown, Close Quarters или Knife Fighter или Gun Guard, Ambidextrous или Two Weapon Wielder (Melee или Ranged).",
    "gear": "Assault Shotgun (Good.Q) или Vox-Legi Shotgun (Good.Q) или Lascarbine (Best.Q); Laspistol (Best.Q) или Bolt Revolver; Chainsword (Good.Q) или Storm Axe или Sword (Best.Q, абордажная сабля); 4 модификации для оружия (до R2); Void Carapace или Heavy Mesh Armour; 3 модификации для брони (до R2); Rebreather (Good.Q); Mag-Boots (Good.Q); Vox-Bead.",
    "trait": {
      "name": "Хозяин Палуб / Master of the Decks",
      "benefit": "В невесомости, вакууме и тесных коридорах шириной до 4 м использует I вместо A для манёвров и получает Преимущество на тесты Acrobatics, Dodge и Operate (Voidship). При совмещении с Происхождением «Рождённый в Пустоте» дополнительно получает +10 к Navigation (Stellar) или Operate (Voidship) на выбор. Потратив 1 Очко Судьбы, может перебросить любой тест управления кораблём, навигации или корабельной артиллерии (свой или своего судна, Книга Пустоты) с бонусом +10 к перебросу."
    },
    "desc": "Офицер, канонир или абордажник Имперского Флота, привыкший драться в невесомости и узких переборках. Он видел больше звёзд, чем большинство людей видит фонарей."
  },
  "loyal25": {
    "name": "Аристократ",
    "race": "human",
    "group": "Империум — Имперская Знать",
    "wounds": "11+1d5",
    "charBonus": {
      "fel": 5,
      "int": 2
    },
    "skills": "Awareness, Charm+10, Command+10, Commerce или Deceive, Inquiry или Scrutiny, Linguistics (High Gothic, любые 1), Common Lore (Imperium, Nobility)+10, Scholastic Lore (Heraldry)+10, Dodge+10, Parry+10, Acrobatics или Athletics.",
    "talents": "Air of Authority, Peer (Nobility, любое 1), Quick Draw, Sure Strike, Weapon Training (Las, Primary, Solid Projectile, любые 1), Melee Training (любые 2), Iron Discipline или Radiant Presence, Decadence или Jaded, Flip или Pirouette или Catfall, Deflect Shot или Counter Attack или Swift Attack, Exotic Weapon Training (любое 1) или Disarm, Minion (Низший, Человек) или Good Reputation (Nobility).",
    "gear": "Dueling Laser (Good.Q) или Needler Pistol (Good.Q) или Hotshot Pistol (Best.Q); Power Sword (Good.Q) или Power Rapier (Good.Q); Digital Laser или Digital Needler; 5 модификаций для оружия (до R3); Heavy Mesh Armour (Good.Q) или Xeno Mesh (Best.Q) или Light Power Armour; 3 модификации для брони (до R3); Родовая Печать; Vox-Bead (Good.Q).",
    "trait": {
      "name": "Власть Рода / Authority of the Bloodline",
      "benefit": "Против тех, для кого его род, титул или патент имеют значение, получает +10 к Charm, Command, Intimidate, Commerce и Реквизиции. Раз за сцену в имперском поселении может задействовать связи дома, чтобы без броска Реквизиции получить аудиенцию, пропуск, временный транспорт или информатора. Провалив тест Charm, Command, Commerce или Deceive при взаимодействии с имперской структурой, может потратить 1 Очко Судьбы и преуспеть с 1 Успехом (работает и при Добродетели Стойкость)."
    },
    "desc": "Наследник древнего шпиля, Рыцарского Дома или вольноторговой династии, привыкший к тому, что родовая печать весит больше любого приказа. За таким именем всегда стоят долги, соперники и обязательства перед Троном."
  },
  "loyal15": {
    "name": "Тактический Десантник",
    "race": "astartes",
    "group": "Империум — Боевая Линия",
    "wounds": "16+1d5",
    "charBonus": {},
    "skills": "Command, Scholastic Lore (Tactica Imperialis)+10, Awareness+10 или Dodge+10.",
    "talents": "Rapid Reload, Deadeye Shot или Hip Shooting, Double Team или Covering Fire, Chamber In или Sure Strike.",
    "gear": "L. Bolter (Good.Q), L. Bolt Pistol, L. Combat Knife, 3 модификации для оружия (до R2), 2 магазина спецболтов (до R2), 4 L. Frag и 4 L. Krak Grenade.",
    "trait": {
      "name": "Доктрины Кодекса / Codex Doctrines",
      "benefit": "В начале боя выбирает боевую доктрину до конца сцены (за 1 Очко Судьбы в начале своего Хода её можно сменить): Опустошитель (+10 BS из тяжёлого оружия и на дальней дистанции, +1 Pen по технике и укрытиям); Тактика (+10 BS из болт- и стрелкового оружия на ближней и средней дистанции; переброс единиц на кубиках урона при Одиночном выстреле или Короткой очереди); Штурм (+10 WS в ближнем бою и +1 Pen в Раунде Натиска)."
    },
    "desc": ""
  },
  "loyal16": {
    "name": "Штурмовой Десантник",
    "race": "astartes",
    "group": "Империум — Ангелы Смерти",
    "wounds": "16+1d5",
    "charBonus": {},
    "skills": "Operate (Aeronautica), Acrobatics или Athletics+10, Intimidate.",
    "talents": "Leap Up, Swift Attack, Berserk Charge или Hammer Blow, Sure Strike или Two Weapon Wielder (Melee).",
    "gear": "L. Jump Pack, L. Chainsword (Good.Q), L. Bolt Pistol, 2 модификации для оружия (до R2), 4 L. Frag и 4 L. Krak Grenade.",
    "trait": {
      "name": "Удар с Небес / Strike from the Skies",
      "benefit": "Совершая Натиск с прыжкового ранца, получает +10 WS, +2 Dmg и создаёт ударную волну приземления: цель Натиска (Размером не крупнее десантника) проходит тест S+0, иначе сбивается с ног (а если устояла — теряет 1 Реакцию до своего следующего Хода). Раз за бой за 1 Очко Судьбы сразу после Натиска может выпрыгнуть из ближнего боя полудвижением, не провоцируя свободных атак."
    },
    "desc": ""
  },
  "loyal17": {
    "name": "Опустошитель",
    "race": "astartes",
    "group": "Империум — Огневая Поддержка",
    "wounds": "16+1d5",
    "charBonus": {},
    "skills": "Awareness+10, Tech-Use, Stealth или Trade (Weaponsmith).",
    "talents": "Rapid Reload, Technical Knock, Mighty Shot или Deadeye Shot, Saturation Fire или Covering Fire.",
    "gear": "L. Heavy Bolter (Good.Q) или L. Missile Launcher или L. Lascannon или L. Multi-Melta; Backpack Feed или Heavy Power Cable; L. Bolt Pistol; Signum или Targeter; 2 модификации для оружия (до R2).",
    "trait": {
      "name": "Огневой Заслон / Devastator Doctrine",
      "benefit": "Игнорирует штраф за стрельбу из тяжёлого оружия на ходу после полудвижения, даже без свойства Gyro-Stabilized. При ведении Подавляющего огня или Караула с неподвижной позиции добавляет +1 дополнительный выстрел в предел Караула. За 1 Очко Судьбы добавляет +BS.b Успехов к тесту Подавляющего огня либо подсвечивает подавленную цель для всего отряда (+10 BS союзникам по этой цели до начала следующего Хода Опустошителя)."
    },
    "desc": ""
  },
  "loyal18": {
    "name": "Разведчик",
    "race": "astartes",
    "group": "Империум — Десятая Рота",
    "wounds": "16+1d5",
    "charBonus": {},
    "skills": "Stealth+10, Survival+10, Awareness+10, Acrobatics или Security.",
    "talents": "Deadeye Shot, Sharpshooter или Marksman, Catfall или Leap Up, Tracking Aim или Lightning Reflexes.",
    "gear": "L. Stalker Bolter или L. Sniper Rifle (Good.Q) или L. Shotgun (Good.Q); L. Bolt Pistol; L. Combat Knife; 3 модификации для оружия (до R3); Chameleoline Cloak (Good.Q); Auspex (Good.Q); 4 L. Frag, 2 L. Krak и 2 Smoke Grenade; Scout Carapace (AP 5/7/6/6, Stealthed — заменяет стартовую Силовую Броню).",
    "trait": {
      "name": "Тень Ордена / Shadow of the Tenth",
      "benefit": "Получает +10 к Stealth (складывается с Хамелеолиновым плащом) и игнорирует штрафы Трудного Ландшафта при скрытном перемещении. Первая атака за бой по цели, не заметившей Разведчика, бесплатно получает +1 кубик урона и +2 Pen, игнорируя бонус AP укрытия. За 1 Очко Судьбы сразу после Одиночного выстрела из засады Разведчик может немедленно уйти обратно в скрытность тестом Stealth+0 свободным действием либо передать разведданные отряду (+10 BS и WS всем союзникам по этой цели на 1 Раунд)."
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
    "gear": "L. Chainsword, Narthecium (Good.Q), Reductor, 20 доз Химии до R1.",
    "trait": {
      "name": "Хранитель Семени / Keeper of the Seed",
      "benefit": "Провалив любой тест лечения или работы с Геносеменем, может потратить 1 Очко Судьбы и преуспеть с 1 Успехом (работает и при Добродетели Стойкость). Извлечённые им прогеноиды хранятся вдвое дольше. Подняв Первой Помощью Раны десантника в Замедленной Анимации хотя бы до −7, Апотекарий может потратить 1 Очко Судьбы, чтобы пробудить его из анабиоза прямо в поле без апотекариона."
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
    "gear": "Импланты Механикум, L. Power Axe (до R3, Good.Q), Серворука или 1 Мехадендрит (R3 или R2 Good.Q), Combi-Tool (Good.Q).",
    "trait": {
      "name": "Экстренное Обслуживание / Emergency Maintenance",
      "benefit": "Может потратить 1 Очко Судьбы и полное действие, чтобы починить повреждения оружия, брони или снаряжения Легиона, обычно требующие до одной смены работы."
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
    "skills": "Psyniscience, Scholastic Lore (Occult), Forbidden Lore (Warp, Daemons, Psykers), Deceive или Scrutiny.",
    "talents": "Psy Rating (×2), 500 xp на Психосилы, Meditation или Warp Sense.",
    "gear": "L. Bolt Pistol, L. Force Weapon (до R4), Psychic Hood.",
    "trait": {
      "name": "Либрариум / Librarius",
      "benefit": "Трейт Psyker (итоговый стартовый рейтинг бPR 2). Считается Связанным псайкером и не получает стартовой Порчи. Получает Фокус дисциплины Либрариум (корбук, стр. 363; глава V) либо, если у его Ордена есть своя психошкола, Фокус Дисциплины Ордена (глава V)."
    },
    "desc": "",
    "isPsyker": true,
    "psykerClass": "bound"
  },
  "loyal22": {
    "name": "Капеллан",
    "race": "astartes",
    "group": "Империум — Хранитель Душ",
    "wounds": "15+1d5",
    "charBonus": {},
    "skills": "Charm, Intimidate+10, Common Lore (Imperial Creed)+10, Scholastic Lore (Imperial Creed), Command.",
    "talents": "Hatred (любые 2), Iron Discipline, Unshakeable Will или Disturbing Voice, Canticle of Hate или Sure Strike.",
    "gear": "Crozius Arcanum (Sanctified активируется при Литаниях Ненависти тестом Scholastic Lore (Imperial Creed) (W)+10); L. Bolt Pistol; Шлем-череп (интегрирован в шлем Силовой Брони, +10 к Intimidate против смертных и еретиков); Полевой Розарий Капеллана (силовое поле-купол 1–35/10; при Inf 30+ Капитул вручает полноценный Rosarius 1–50/10).",
    "trait": {
      "name": "Литании Ненависти / Litanies of Hate",
      "benefit": "В первый Раунд ближнего боя все союзники-Астартес в Командном Присутствии Капеллана перебрасывают проваленные рукопашные атаки (засчитывается как исполнение Литаний для активации Sanctified на Крозиусе). За 1 Очко Судьбы эффект длится ещё 1 Раунд. Проводит исповедь, снижающую Притязание у Сынов Проклятых Легионов (см. «Собственность Бога»)."
    },
    "desc": ""
  },
  "loyal23": {
    "name": "Чемпион Ордена",
    "race": "astartes",
    "group": "Империум — Клинок Ордена",
    "wounds": "16+1d5",
    "charBonus": {},
    "skills": "Command, Scholastic Lore (Heraldry), Scrutiny или Deceive, Charm или Intimidate.",
    "talents": "Blademaster или Counter Attack, Blade Reader или Disarm или Radiant Presence, Sure Strike или Precise Blow, Swift Attack или Bodyguard.",
    "gear": "L. Power Sword (до R3, Good.Q), L. Bolt Pistol, Astartes Combat Shield, 2 модификации для оружия (до R2).",
    "trait": {
      "name": "Поединщик / Duellist",
      "benefit": "Бросив вражескому воину или командиру вызов на поединок (не более одной цели одновременно), Чемпион получает +10 WS и +1 к Балансу оружия или щита при Парировании его атак. За 1 Очко Судьбы он может отменить одно попадание этого врага как автоматическое успешное Парирование без траты Реакции."
    },
    "desc": ""
  },
  "loyal24": {
    "name": "Брат-Рыцарь",
    "race": "astartes",
    "group": "Империум — Серые Рыцари (только с культурой «Серые Рыцари»)",
    "wounds": "15+1d5",
    "charBonus": {},
    "skills": "Psyniscience, Forbidden Lore (Daemons)+10, Scholastic Lore (Occult), Common Lore (Imperial Creed).",
    "talents": "Psy Rating (×1), 500 xp на Психосилы (Доминус и Санктик, глава V), Strong Minded, Hatred (Демоны).",
    "gear": "L. Nemesis Force Weapon (обычного качества, глава V), L. Storm Bolter, L. Power Armour (Эгида).",
    "trait": {
      "name": "Эгида / The Aegis",
      "benefit": "Трейт Psyker (итоговый стартовый рейтинг бPR 1), Связанный, без стартовой Порчи. Броня и разум брата защищены гексаграмматическими оберегами: демоны получают −бPR×5 к атакам Одержимостью против него, а направленные непосредственно в него вражеские психосилы — −бPR×5 к тесту манифестации."
    },
    "extraTraits": [
      {
        "name": "Молот Демонов / Daemonhammer",
        "benefit": "Атаки оружием Немезис против демонов игнорируют Stuff of Nightmares и уменьшают рейтинг Daemonic цели на бPR. При успешной активации психосилового свойства оружия (корбук, стр. 214) либо за 1 Очко Судьбы рейтинг Daemonic этой цели игнорируется полностью на эту атаку."
      }
    ],
    "desc": "Каждый Серый Рыцарь — псайкер (только с культурой «Серые Рыцари»). Его учат сражаться с тем, о чём нельзя знать, и забывать всё, кроме долга.",
    "isPsyker": true,
    "psykerClass": "bound"
  }
};
