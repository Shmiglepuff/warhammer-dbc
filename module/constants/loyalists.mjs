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

export const LOYALIST_ELITES = [
  {
    "name": "Паладин Серых Рыцарей",
    "god": "",
    "race": "Астартес",
    "group": "Ордена Астартес",
    "req": "Раса: Космодесантник (Культура «Серые Рыцари» / Брат-Рыцарь — или признание Ордо Маллеус). W 55, WS 50, Psyker, PR 3, Forbidden Lore (Daemons)+20, Scholastic Lore (Occult)+10.; 3000 xp",
    "lore": "Шестьсот шестьдесят шестой Орден скрыт от глаз Империума на спутнике Сатурна, и даже среди братьев Титана Паладины стоят особняком. Прошедший Восемь Испытаний знает, что демона редко удержит простая сталь: клинок Немезис должен бить в такт с произнесённым Истинным Именем, а гексаграмматические руны доспеха — впитывать рассеянное колдовство, обращая чужую силу в оковы для заклинателя.\nИз своих побед Паладин собирает личный Либрариум Запрета. Каждое сломленное заклятие оставляет след на серебряной броне его Эгиды, а каждая схватка с порождением Эмпиреев превращается в суровый обряд узнавания тайного имени, пока последнее слово не вырвет тварь из реальности.",
    "become": "Брат-Рыцарь Серых Рыцарей завершает все Восемь Испытаний Титана, венцом которых становится личное изгнание одного из шестисот шестидесяти шести могущественных демонов Либрариума Демоники с одним лишь оружием Немезис и строкой его Имени. Псайкер Астартес из другого Ордена может пройти этот путь лишь в исключительном случае — пережив столкновение с Высшим Демоном и получив допуск Ордо Маллеус; его память зачищают, прежний Орден записывает его павшим, а персонаж сначала принимает Культуру «Серые Рыцари» (глава VIII) и базовый Трейт Эгида Брата-Рыцаря (глава II).",
    "charBonus": "+5 W, +5 WS",
    "freeSkills": "повышает Forbidden Lore (Daemons) до +30 (если уже +30 — компенсация по общим правилам главы III)",
    "freeTalents": "Psy Rating (×1), Mental Fortitude",
    "costOfPath": "Не может добровольно принять Покровительство Бога Хаоса (Падение возможно только при Cor 100).",
    "gear": "L. Terminator Armour (Мк III «Индоминус», руны Эгиды), L. Nemesis Force Weapon (Good.Q), L. Storm Bolter",
    "traits": [
      [
        "Оттиски Серебряной Печати / Seals of the Silver Ward",
        "• Гексаграмматические печати Эгиды Паладина впитывают остатки сломленного колдовства. Всякий раз, когда Паладин успешно блокирует или отменяет враждебную психосилу (Пси-Капюшоном, встречным тестом или сопротивлением) либо парирует Немезисом атаку со свойством Warp Weapon или Daemonic, руны его доспеха получают 1 Оттиск Запрета (максимум бPR; Оттиски сохраняются до конца сцены). Кроме того, один раз за бой за полудействие и успешный тест W+0 Паладин может прочесть краткую Литанию Запрета, заряжая доспех 1 Оттиском даже при отсутствии псайкеров или демонов в бою. Оттиски разряжаются двумя способами:\n• Заклепать Разрыв: при успешном попадании Немезисом по демону, одержимому или псайкеру сбросить любое число Оттисков — за каждый Оттиск цель теряет 1 пункт рейтинга Daemonic или 1 пункт тPR до конца сцены. Если Daemonic опускается до 0, демон теряет Stuff of Nightmares и немедленно проходит тест Warp Instability. Отражённый Шторм: потратив Реакцию, когда противник в бPR × 5 м манифестирует психосилу, сбросить 1 или более Оттисков — заклинатель обязан немедленно совершить бросок по таблице Феноменов Варпа (или добавить +15 за каждый Оттиск к уже выпавшему Феномену), причём сам Паладин и союзники в бPR м от него полностью игнорируют последствия этого Феномена."
      ],
      [
        "Книга Истинных Имён / Litany of the True Name",
        "• В схватке против одного конкретного демона, одержимого или демонолога Паладин шаг за шагом вскрывает его запретные слоги. Он накапливает на цели Слоги Имени (Ступень 1 → 2 → 3), получая не более +1 ступени на одну цель за Раунд, если в этот Раунд выполнено хотя бы одно из условий: а) нанесение непоглощённого урона оружием Немезис; б) успешное отражение психосилы или атаки Одержимостью от этой цели; в) успешный тест Forbidden Lore (Daemons)+0 за полудействие (один раз за бой против этой цели). Ступени действуют до конца сцены:\n• Ступень 1 (Назван): цель не может стать невидимой, телепортироваться или добровольно развоплотиться в Варп, не победив во встречном тесте W против Паладина. Ступень 2 (Скован): цель не может тратить Очки Бесчестия или Реакции против Паладина, а её ауры\n• (Daemonic Presence, рейтинг Страха) перестают действовать на союзников в бPR × 3 м от Паладина. Ступень 3 (Приговорён): за полудействие Паладин оглашает полное Имя цели, тратя 1 Очко Судьбы (если у цели осталось не больше половины от максимальных Ран, трата Очка Судьбы не требуется). Цель обязана пройти встречный тест W против W Паладина (для рядовых Низших Демонов тест цели идёт с −10), иначе немедленно изгоняется в Варп (из Одержимого вырывается демон, нанося носителю 2d10 урона в W, но спасая смертную оболочку). Существо со статусом Высшего Демона вместо мгновенного изгнания получает 3d10 непоглощаемого E (Sanctified) урона и сбрасывает Слоги на Ступень 1."
      ],
      [
        "Обет Абсолютной Тайны / Oath of Absolute Secrecy",
        "Паладин получает Unnatural Willpower (+2) (не увеличивает максимальный Пси-Рейтинг) и полный иммунитет к Одержимости. Однако цена чистоты 666-го Ордена строга: Паладин не имеет права принимать помощь от колдунов Хаоса, несанкционированных псайкеров и демонического оружия — применение их сил, ритуалов или артефактов рядом с собой ради своей выгоды немедленно гасит все его текущие Оттиски и Слоги до принесения покаяния Капитулу. Любые случайные свидетели полного обряда изгнания ниже статуса Инквизитора подлежат обету молчания под печатью Ордо Маллеус (либо зачистке памяти вне отряда игрока)."
      ]
    ],
    "talents": [
      [
        "Aegis Transfer / Перенос Эгиды",
        1,
        "PR 3",
        "Касанием латной перчатки Паладин переносит серебряную защиту своей брони на брата по оружию или порог укрытия. За полудействие он передаёт свой иммунитет к Одержимости, штраф против враждебных психосил (−бPR × 5) и до 2 своих Оттисков Запрета одному союзнику (или запертой двери/артефакту в 1 м) до конца сцены. Пока перенос активен, сам Паладин лишается этих свойств своей Эгиды (кроме Unnatural W), но может вернуть их себе в любой момент свободным действием.",
        "Стойкость",
        [
          "defence",
          "psyker"
        ]
      ],
      [
        "Purifier’s Pyre / Пламя Очистителя",
        1,
        "PR 3",
        "Серебряное пламя Серых Рыцарей не обжигает праведного, но выжигает нечисть до кости. За полное действие Паладин разряжает 2 или более Оттисков Запрета в конус белого огня (15 м, Spray, Sanctified). Атака не наносит никакого урона персонажам с Cor 0, но всем существам с Cor 10+ и демонам наносит 1d10 E за каждый сброшенный Оттиск плюс Cor.b цели (у демонов вместо Cor.b прибавляется их бPR), с Pen, равным бPR Паладина.",
        "Вера",
        [
          "wp",
          "psyker"
        ]
      ],
      [
        "Inscribe the Grimoire / Запись в Либрариум",
        2,
        "Forbidden Lore (Daemons)+30",
        "Успешно изгнав демона на 3-й ступени Книги Истинных Имён, Паладин навечно запечатлевает его Имя на серебряных страницах своего личного Либрариума (хранит до I.b постоянных Имён одновременно). При любой будущей встрече с этим же демоном (или его культистами-одержимыми) цель начинает бой сразу на Ступени 1 (Назван), а все тесты Книги Истинных Имён против неё проходят с +10. Паладин также может потратить час на создание копии свитка этого Имени для союзного Инквизитора или Брата-Рыцаря (действует однократно).",
        "Прозрение",
        [
          "int",
          "knowledge"
        ]
      ],
      [
        "Chain of Souls / Цепь Душ",
        2,
        "PR 4, Command+10",
        "Перед схваткой Паладин связывает обетной связью себя и своих соратников. За полное действие он соединяет свою душу с числом согласных союзников до ½ W.b (окр. ▲) на сцену. Всякий раз, когда связанный союзник получает очки Порчи, попадает под атаку Одержимостью или ментальную психосилу, Паладин может Реакцией перехватить этот эффект и его бросок сопротивления целиком на себя (при успехе защитной проверки Паладин может обратить перехваченную силу в 1 Оттиск Запрета). Однако если сам Паладин впадает в Ступор или Оглушение либо вызывает Варп-Прорыв, отдача наносит 1 уровень Усталости всем участникам Цепи.",
        "Вера",
        [
          "wp",
          "defence"
        ]
      ],
      [
        "Tesseract Vault / Тессерактовый Лабиринт",
        3,
        "Inf 45, Inscribe the Grimoire",
        "Паладину доверяют древние некронские и арканные темницы Титана (либо он умеет сплести временную псайкерскую клетку ценой 1 Очка Судьбы на одну сцену). Когда демон достигает 3-й ступени (Приговорён), Паладин вместо изгнания может запечатать его в Тессерактовом Лабиринте (применяются те же правила встречного теста W, без урона Высшему Демону, который втягивается лишь при доведении до 0 Ран). Пленённая сущность служит источником сведений для расследований Титана (+20 к тестам допроса и изучения его культа и истинных имён его слуг) и может быть доставлена в Капитул. Кроме того, Паладин может единожды сокрушить Лабиринт за полное действие, навсегда уничтожив сосуд ради закрытия активного Варп-разлома или срыва ритуала того же Бога в радиусе бPR × 10 м (сущность при этом окончательно изгоняется в Варп).",
        "Прозрение",
        [
          "int",
          "psyker"
        ]
      ],
      [
        "Silver Stitch / Серебряный Шов",
        3,
        "PR 5, Inf 40",
        "Когда завеса Варпа рвётся рядом с братьями, Паладин принимает удар на себя. Если в радиусе бPR × 10 м открывается Варп-Прорыв или завершается вражеский ритуал призыва демона, Паладин может Реакцией принять отдачу: он получает 1d5 непоглощаемого урона в W и впадает в Ступор до начала своего следующего Хода, но полностью отменяет Прорыв или срывает призыв (призываемый демон не появляется, а Прорыв сводится к безобидному локальному Феномену).",
        "Стойкость",
        [
          "wp",
          "defence"
        ]
      ]
    ]
  },
  {
    "name": "Ветеран Караула Смерти",
    "god": "",
    "race": "Астартес",
    "group": "Ордена Астартес",
    "req": "Раса: Космодесантник. BS 45 или WS 45, I 40, Forbidden Lore (Xenos)+10, Awareness+10, Hatred (любая раса ксеносов), Inf 25.; 2500 xp",
    "lore": "В Крепостях Вахты на краю освоенного космоса собирают ветеранов сотен Орденов. Здесь сыновья давних соперников учатся работать под единым вокс-шифром, разбираться в анатомии десятков чужеродных видов и пересобирать боекомплект между двумя вылетами. За годы Долгой Вахты десантник осваивает четыре сменных Протокола и перестраивает строй Отряда Смерти на ходу — стоит лишь выяснить, кто именно скрывается во тьме: тиранидский организм-передатчик, некронская фаланга или аспектные воины эльдар.\nОсобое место в Крепостях занимают Чёрные Щиты — воины, явившиеся на Вахту со сточенной геральдикой и поклявшиеся до гибели не произносить имени прежнего Ордена. О прошлом их не спрашивают: пока болтер бьёт по врагам человечества, брат с серебряным наплечником стоит в одном строю со всеми.",
    "become": "Орден направляет ветерана на Долгую Вахту по древней клятве Ордо Ксенос (или кандидат приходит как Чёрный Щит). Он принимает чёрную краску доспеха, приносит обет неразглашения ксенотайн и завершает хотя бы одну боевую операцию в составе Отряда Смерти.",
    "charBonus": "+5 BS или +5 WS, +5 I",
    "freeSkills": "повышает Forbidden Lore (Xenos) на одну ступень (до +20; если уже +20 — до +30; если +30 — компенсация по общим правилам главы III)",
    "freeTalents": "Deadeye Shot или Sure Strike, Hatred (Ксеносы — выберите 2 дополнительные расы)",
    "gear": "L. Stalker Bolter или L. Deathwatch Shotgun (глава VIII), полевой набор анатомического вскрытия",
    "traits": [
      [
        "Протоколы Вахты / Protocols of the Watch",
        "Перед каждой миссией (либо сменив план за 1 Очко Судьбы в начале своего Хода) ветеран активирует один из четырёх Протоколов Вахты, перестраивающий тактику боя:\n• «Венеатор» (Перехват манёвром): когда противник в прямой видимости совершает движение или выходит из ближнего боя, ветеран может потратить Реакцию, чтобы сдвинуться на ½ SPD и нанести перехватывающий Одиночный выстрел или Обычную рукопашную атаку. «Фургор» (Разлом строя): когда ветеран поражает Орду или цель, в 2 м от которой находятся другие враги, он может обменять любые Успехи на попадание сверх первого (1 к 1) на принудительное Сбивание с ног, Обезоруживание или срыв координации цели (цель не передаёт ауры и командные бонусы до следующего Хода ветерана). «Маллеус» (Пробоина в панцире): не чаще 1 раза в Раунд попадание ветерана по противнику Размером 1+ или технике оставляет на поражённой локации\n• Пробоину (максимум 2 Пробоины на одной локации). До конца боя все атаки любых союзников по этой локации получают +2 Pen за каждую Пробоину и снижают Natural Armour цели на 2 за каждую Пробоину. «Пургус» (Зачистка гнезда): ветеран и союзники в 5 м от него не получают штрафов к стрельбе сквозь дым, споровые облака, темноту и позиции друг друга (без риска дружественного огня), а метательные гранаты ветерана могут быть выставлены на отложенную детонацию по вокс-команде (до I.b Ходов после броска)."
      ],
      [
        "Конструктор Боекомплекта Вахты / Watch-Armoury Munitions",
        "• Перед началом каждой миссии (при доступе к снабжению Крепости Вахты или полевому контейнеру) ветеран комплектует I.b (минимум 3) бесплатных магазинов спецбоеприпасов для личного болт-оружия (пистолет, винтовка или болтер; не тяжёлое оружие) или дробовика Караула, распределяя их по четырём типам:\n• Кракен: дальность стрельбы +50%, +3 Pen; на дробовике убирает Scatter и меняет его на Accurate. Адское Пламя (Hellfire): мутагенная кислота; по живым целям без герметичной защиты выше AP 8 сохраняет базовый урон оружия, меняет тип урона на C, добавляет свойство Toxic (3) и игнорирует Natural Armour (при Одиночном выстреле наносит дополнительно +1d5 урона; против полностью механических целей не действует). Огонь Дракона (Dragonfire): фосфорная смесь; выстрел игнорирует бонус AP укрытия до 6, получает Flame, а при выстреле в стену или пол рядом с укрытием накрывает цель шаблоном Blast (2). Возмездие (Vengeance): дестабилизирующее ядро; +5 Pen, но оружие на этот выстрел получает Unreliable (при 91+ перегревается и требует прочистки полудействием).\n• Всё болт-оружие и дробовики Караула в руках ветерана считаются оснащёнными двойным селектором Ammo Selector (переключение между двумя заряженными типами патронов свободным действием)."
      ],
      [
        "Живое Ксено-Досье / Xenos Dossier",
        "• Проведя полевое вскрытие трупа ксеноса (10 минут, тест Medicae+0 или Forbidden Lore (Xenos)+0) либо детальный осмотр захваченного узла его технологий, ветеран навсегда вносит этот вид в личное Ксено-Досье. Раз за сцену, успешно попав по существу из Досье, ветеран передаёт в вокс-сеть отряда его Слабое Звено: до конца боя вся ячейка наносит Избирательные атаки (Called Shot) в выбранную локацию этого вида без штрафа, а при первом Критическом Эффекте по такой цели ГМ обязан раскрыть одно её скрытое свойство, иммунитет или уязвимость."
      ]
    ],
    "talents": [
      [
        "Field Autopsy / Контр-Синтез",
        1,
        "Medicae+0",
        "То, что убило ксеноса однажды, убьёт и весь его выводок. Проведя полевое вскрытие существа из Ксено-Досье, ветеран извлекает образец ткани, хитина или энергетической ячейки и за одну смену работы изготавливает 1 магазин Контр-патронов. В текущем задании против этого конкретного вида ксеносов такие патроны наносят +1d10 урона и добавляют свойство Toxic (2) (для органики) либо Haywire (2) (для синтетики и энергополей).",
        "Прозрение",
        [
          "int",
          "knowledge"
        ]
      ],
      [
        "Black Shield’s Vow / Обет Чёрного Щита",
        1,
        "Отречение от прежнего Ордена или Легиона",
        "Десантник стачивает аквилу и смывает геральдику, уходя в безвестность Долгой Вахты. Он теряет Культуру и Проклятье своего прежнего Ордена или Легиона (для Сына Проклятых Легионов сохраняется генокод, но тесты по таблице «Тирании Бога» сдвигаются на +10 в пользу сопротивления, а Притязание не растёт от Прегрешений прежнего Легиона). Взамен Культура «Братство Вахты» делает дружественными 2 Навыка или Таланта на выбор (по одному из категорий Off и Def/Knw), любые попытки опознать его прошлое получают −30, а раз за сессию он может отложить собственную гибель от Критического Эффекта на T.b Раундов, чтобы завершить приказ.",
        "Стойкость",
        [
          "wp",
          "defence"
        ]
      ],
      [
        "Oath of the Kill-Team / Клятва Отряда Смерти",
        2,
        "Command+10",
        "Воины разных Орденов прикрывают слабости друг друга без лишних слов. Перед началом миссии до F.b союзников приносят совместную Клятву цели. Один раз в каждом Раунде двое участников Клятвы на вокс-связи могут поменяться местами в очереди Инициативы (в начале Раунда), а один раз за сцену (или ценой полудействия передающего) один участник Клятвы может передать свою неиспользованную Реакцию другому участнику в прямой видимости.",
        "Чистота",
        [
          "fel",
          "fieldcraft"
        ]
      ],
      [
        "Xenophase Salvage / Трофейная Ксенофаза",
        2,
        "Forbidden Lore (Xenos)+20, Tech-Use+10",
        "В глубинах Крепостей Вахты Ордо Ксенос допускает ветеранов к снятию узлов с чужеродного оружия. Потратив смену работы и пройдя тест Tech-Use−10, персонаж способен адаптировать трофейное ксенооружие под хват Астартес либо перенести 1 ксено-свойство (Razor Sharp, Toxic (2), +50% дальности и тому подобное с одобрения ГМа) на своё имперское оружие на одну миссию (такое оружие получает Unreliable и вызывает вопросы у Пуритан, если не запечатано допуском Инквизитора). Также ветеран получает Exotic Weapon Training (Xenophase) для ксенофазовых клинков Караула.",
        "Прозрение",
        [
          "int",
          "tech"
        ]
      ],
      [
        "Synapse Severance / Разрыв Синапса",
        3,
        "BS 55 или WS 55, Forbidden Lore (Xenos)+20",
        "Рои тиранидов держатся на синапсе, фаланги ксеносов — на сигнале лордов. Успешно поразив ксеноса-командира, синаптическую тварь или ретранслятор связи, ветеран может потратить 1 Очко Судьбы: на 1d5 Раундов цель физически отрезается от своей командной или синаптической сети. Все её командные ауры, синаптический контроль и распределение бонусов выключаются, а зависимые подчинённые и Орды в радиусе действия её ауры обязаны немедленно пройти тест Инстинкта или Паники.",
        "Доблесть",
        [
          "offence",
          "knowledge"
        ]
      ],
      [
        "Watch-Fortress Extraction / Маяк Крепости Вахты",
        3,
        "Inf 45",
        "На перевязи ветерана закреплён зашифрованный ретранслятор орбитальной поддержки Вахты. Один раз за игровую арку (или раз за сессию, если на орбите дежурит корабль Караула Смерти) за полное действие он активирует Маяк, выбирая один из двух откликов:\n• Десантная Капсула Арсенала: через 1d3 Раунда с орбиты в заданную точку (радиус разброса 2d5 м; попадание наносит 2d10+6 I вставшим под удар) падает бронированный под с полным пополнением боекомплекта отряда и 1 тяжёлым или ксено-оружием уровня R4 на миссию. Аварийный Телепорт-Перенос: через 1 Раунд орбитальный телепортариум (или челнок перехвата) забирает до F.b союзников либо захваченный артефакт из 10 м вокруг Маяка в безопасную точку эвакуации.",
        "Вера",
        [
          "fieldcraft",
          "social"
        ]
      ]
    ]
  },
  {
    "name": "Чемпион Императора",
    "god": "",
    "race": "Астартес",
    "group": "Ордена Астартес",
    "req": "Раса: Космодесантник. Добродетель: Доблесть, Чистота или Вера. WS 55, W 45, Parry+20, Fearless или Iron Discipline. Нарративно: архетип Чемпион Ордена (глава II), либо Обет Крестоносца (ступень Vow Stage 2+, глава III), либо победа в единоборстве над вражеским чемпионом с Inf 40+ (угроза Мастерская+).; 3000 xp",
    "lore": "Ни один Орден не назначает Чемпиона Императора по ротации и не присваивает это звание за выслугу лет. Накануне великой битвы, когда крестовый флот выходит из Варпа к охваченному войной миру, одного из сынов Дорна или его наследников поражает видение. Шум казарм и стук молотов кузницы стихают, оставляя ясный образ грядущей схватки и вражеского военачальника, которому суждено пасть от Чёрного Меча.\nПриняв это бремя, брат отрекается от прежнего командования и тактических ролей. Его долг прост и смертелен: пройти сквозь огонь туда, где стоит сильнейший враг, очертить Круг Суда, принять на освящённый доспех любые удары и не опускать клинка, пока приговор Императора не исполнится.",
    "become": "Кандидат переживает видение Императора накануне боя, проходит строгую исповедь и испытание чистоты у Капеллана Ордена (Cor ≤ 20), после чего облачается в Доспех Веры и принимает Чёрный Меч своей роты.",
    "charBonus": "+5 WS, +5 W, −5 F",
    "freeTalents": "Blademaster, Counter Attack",
    "costOfPath": "Мантия Без Имени (Цена пути): Чемпион отрекается от тактического управления — он не может использовать навык Command, отдавать приказы или получать бонусы от чужого командования в бою. Нарушение Обета Чемпиона или достижение Cor 21+ отключает все его Трейты до искупления перед Капелланом.",
    "gear": "Чёрный Меч (глава VIII), Доспех Веры (глава VIII)",
    "traits": [
      [
        "Видение Золотого Трона / Vision of the Golden Throne",
        "Перед вступлением в крупный бой Чемпион вслух возвещает одно из трёх Пророчеств, открывшихся ему накануне:\n• «Сломленный Щит»: первый удар Чёрным Мечом по вражескому вождю в этом бою автоматически перегружает его силовое поле или раскалывает щит до конца следующего Раунда (независимо от рейтинга поля). «Стена перед Бурей»: первые W.b Раундов боя враги в прямой видимости Чемпиона, атакующие его союзников вместо него самого, получают штраф −20 к попаданию и считают перемещение мимо Чемпиона Трудным Ландшафтом. «Час Предрешённый»: перед началом боя Чемпион вслепую бросает 1d100 и записывает выпавшее число как «Отпечаток Видения». Позже в этом бою (один раз за бой, сразу после броска любого 1d100 в схватке с целью Вызова — своего или вражеского) он может подменить реальный результат записанным значением (если записанное число — 01 или 96–00, удержание такого перелома судьбы требует траты 1 Очка Судьбы при подмене).\nЕсли Пророчество исполнено и вражеский вождь пал от руки Чемпиона, в конце боя Чемпион снимает всю Усталость и не получает Безумия от ужасов этой сцены."
      ],
      [
        "Круг Суда / Circle of Judgement",
        "В начале боя Чемпион называет сильнейшего вражеского командира, чемпиона или чудовище в поле зрения и бросает ему Вызов (после гибели вызванного он вправе огласить новый Вызов). Внутри Круга Суда атаки Чемпиона по цели Вызова нельзя перенаправить на телохранителей (Bodyguard, Fanatic). Не чаще 1 раза в Раунд цель получает 1 Знак Приговора, когда промахивается по Чемпиону или её удар парируется Чемпионом; кроме того, она получает отдельный +1 Знак Приговора, если уклоняется от сближения или призывает подмогу в дуэль (максимум Знаков на цели — W.b).\nПопав по цели Вызова Чёрным Мечом (или двуручным силовым мечом), Чемпион может сбросить все накопленные на ней Знаки, огласив Приговор (эффекты можно комбинировать в любом соотношении по 1 Знаку за эффект):\n• Неотвратимость (1 Знак): заставляет цель перебросить одно успешное Уклонение или бросок силового поля против этой атаки. Пробитая Гордыня (1 Знак): уменьшает AP брони цели против этой атаки на 2. Тяжесть Клинка (1 Знак): увеличивает итоговый уровень Критического Эффекта от этой атаки на +1.\n• Уклонение от схватки с целью Вызова без веской причины (спасения реликвии или гибели отряда) считается Прегрешением."
      ],
      [
        "Маятник Доспеха Веры / Pendulum of Faith",
        "• Пока Чемпион носит Доспех Веры (при Cor ≤ 20), пластины несут встроенное силовое поле 1–35 / 1–05. Не чаще 1 раза в Раунд, когда Чемпион выдерживает непоглощённое или остановленное полем вражеское попадание и в свой следующий Ход не отступает от врага, порог поля крепнет на +5 до конца боя (максимум 1–50). Если поле перегружается (выпало 01–05), оно не отключается на весь бой, а восстанавливается на стартовом пороге (1–35) спустя 1 полный Ход, в течение которого Чемпион продолжал двигаться вперёд или сражаться."
      ]
    ],
    "talents": [
      [
        "Vow of the Unbroken Line / Обет Несломленного Строя",
        1,
        "W 45",
        "Когда Чёрный Меч поднят впереди строя, смертные и братья стоят до конца. Пока Чемпион находится ближе к цели Вызова, чем его союзники, все союзники в радиусе W.b × 2 м могут использовать результат его теста против Страха, Шока и Подавления вместо собственного броска.",
        "Стойкость",
        [
          "wp",
          "defence"
        ]
      ],
      [
        "Blade-Lock / Сцепка Клинков",
        1,
        "Parry+20",
        "Парировав удар вражеского чемпиона, Чемпион вколачивает перекрестье меча в гарду противника, связывая его на короткой дистанции. Раз в Раунд той же Реакцией, потраченной на успешное Парирование удара цели Круга Суда (Размером не крупнее Чемпиона +1), Чемпион может объявить сцепку (встречный тест S или WS): при успехе оба дуэлянта не могут перемещаться и атаковать кого-либо ещё до начала следующего Хода Чемпиона, враг лишается стрелковых атак и второй руки, немедленно получает 1 Знак Приговора, а за каждые 2 Успеха Чемпиона его следующая атака по этой цели получает +10 к попаданию.",
        "Доблесть",
        [
          "ws",
          "defence"
        ]
      ],
      [
        "Suffer Not the Unclean / Не Терпи Нечистого",
        2,
        "W 50",
        "Лезвие Чёрного Меча рассекает колдовской огонь так же, как сталь. Чемпион может парировать Чёрным Мечом (или двуручным силовым мечом) направленные непосредственно в него стрелковые психосилы и энергетические лучи (встречный тест Parry против психотеста или BS атакующего). При успехе выстрел или психосила безвредно рассеиваются о клинок, а вражеский псайкер или стрелок в прямой видимости получает 1 Знак Приговора.",
        "Чистота",
        [
          "ws",
          "wp"
        ]
      ],
      [
        "Walk Through the Fire / Сквозь Пламя",
        2,
        "Inf 35",
        "Для идущего к вражескому вождю рядовая пехота — лишь помеха под сапогами керамита. Совершая Натиск или Полное Движение к цели Круга Суда, Чемпион может прорываться сквозь пространство рядовых врагов Размером 0 и Орды: враги на пути проходят тест S+0 либо Сбиваются с ног и получают 1d10+S.b I урона, а все провоцируемые по Чемпиону свободные атаки при этом манёвре проходят с Помехой.",
        "Вера",
        [
          "s",
          "offence"
        ]
      ],
      [
        "Oath of Sigismund / Клятва Сигизмунда",
        3,
        "WS 60, Inf 45",
        "Один раз за бой в Круге Суда Чемпион целиком вкладывает вес тела и духа в один выверенный выпад, полностью отказываясь от защиты до начала своего следующего Хода (не может Уклоняться и Парировать). Этот «Чистый Удар» Чёрным Мечом проводится Обычной Атакой с бонусом +20 WS, Преимуществом на бросок попадания и свойством Extreme (8), добавляет +1 бесплатный Знак Приговора к текущему броску и не может быть Парирован (отвести удар можно только Уклонением или силовым полем).",
        "Доблесть",
        [
          "ws",
          "offence"
        ]
      ],
      [
        "Echo of the Vision / Эхо Видения",
        3,
        "Inf 50",
        "Знамя Чемпиона падает лишь тогда, когда некому поднять Чёрный Меч. Если Чемпион погибает в бою (или приносит себя в жертву по правилу Мученичества), любой союзник-Астартес или лоялист с Добродетелью Доблесть, Чистота или Вера может за полудействие поднять с его тела Чёрный Меч. До конца этого сражения поднявший клинок союзник немедленно получает Трейт Круг Суда и все Знаки Приговора, уже накопленные на вражеском вожде, чтобы завершить оборванный приговор.",
        "Вера",
        [
          "wp",
          "fieldcraft"
        ]
      ]
    ]
  },
  {
    "name": "Терминатор Первой Роты",
    "god": "",
    "race": "Астартес",
    "group": "Ветераны Астартес",
    "req": "Раса: Космодесантник. T 50, W 45, WS 45 или BS 45, Inf 35.; 2500 xp",
    "lore": "Когда штурм захлёбывается в узких коридорах космического скитальца, а переборки плавятся от чужеродной плазмы, в дело вступает Первая Рота. На левом наплечнике каждого её ветерана покоится Крукс Терминатус — каменный или адамантиевый крест, в сердцевину которого, по преданию Орденов, вплавлена крупица доспеха самого Императора со времён битвы на «Мстительном Духе».\nОблачившись в тактическую броню Дредноута, ветеран выходит из телепортариума в плотный строй врага, перекрывает абордажные проходы собственным корпусом и продавливает оборону там, где гнётся ферробетон.",
    "become": "Боевой брат совершает серию выдающихся подвигов на острие абордажа или в зачистке космических скитальцев, после чего Совет Ветеранов и Капеллан Ордена испытывают его стойкость и принимают у него присягу Хранителя Крукс Терминатус. При посвящении воин проходит нейро-синхронизацию с тактической бронёй Дредноута в кузницах Арсенала Первой Роты.",
    "charBonus": "+5 T, +5 W",
    "freeTalents": "Armour Training (Терминаторская Броня) (корбук, стр. 86), Unshakeable Will (корбук, стр. 93)",
    "costOfPath": "Все Трейты (кроме Крукс Терминатус) и Дополнительные Таланты этого архетипа действуют только пока персонаж облачён в Терминаторскую Броню.",
    "gear": "L. Terminator Armour (Мк III «Индоминус», корбук, стр. 235: AP 14, Сверхброня 3/5/4/4, 10 аблативных Ран, щит-дефлектор 1–35) и один из комплектов вооружения Первой Роты: L. Storm Bolter и L. Power Fist; либо L. Thunder Hammer и Storm Shield (щит-купол 1–65/1, корбук, стр. 216); либо пара L. Lightning Claws",
    "traits": [
      [
        "Крукс Терминатус / Crux Terminatus",
        "• Вмурованная в священный крест крупица жертвы Императора не позволяет ветерану пасть от случайной удачи врага. Один раз за Раунд, когда по персонажу срабатывает Экстремальный Урон (бросок 1d5 по таблице Критических Повреждений, корбук, стр. 34) или когда он должен получить Критическое Повреждение при уходе в Отрицательные Раны (корбук, стр. 42), он может пройти проверку Силы Воли (W+0) либо потратить 1 Очко Судьбы для автоматического успеха с 3 Степенями Успеха:\n• При успехе итоговый уровень Критического Эффекта (либо выпавшее на 1d5 значение таблицы при Экстремальном Уроне) снижается на 1 + ½ Успехов (окр.▲), максимум до −4. Если итоговый уровень падает до 0 или ниже, Критический Эффект полностью отменяется (а при срабатывании от Экстремального Урона отменяется в том числе 1 единица непоглощаемого урона, наносимая без пробития Поглощения). Если Критический Эффект или Экстремальный Урон был полностью предотвращён, ветеран получает бонус +10 к своей следующей атаке или проверке Подавления против источника этого удара до конца своего следующего Хода.\nКрукс Терминатус действует и вне терминаторской брони, пока знак отличия надет на доспех персонажа."
      ],
      [
        "Остриё Телепортариума / Teleportarium Spearhead",
        "Персонаж обучен переходить из варп-сдвига телепортариума прямо в боевой контакт без дезориентации:\n• Резерв: при наличии орбитальной поддержки, телепорт-камеры на корабле или союзного Телепортационного Маяка на карте ветеран может начать сцену в резерве и прибыть на поле боя в начале любого своего Хода вместо обычной расстановки. Рассеивание: стандартное рассеивание составляет 2d10 м в случайном направлении (1d10 м, если в радиусе 15 м находится союзник с воксом или ауспексом; 0 м в радиусе 30 м от союзного Teleport Homer, корбук, стр. 256). Если рассеивание выпадает в твёрдое препятствие, терминатор смещается на ближайшую свободную клетку по правилам корбука (стр. 235), однако перегрузка полей наносит 1d5 урона в аблативные Раны брони (или обычные, если аблатив исчерпан), накладывает 1 уровень Усталости и лишает Свободной Атаки с прибытия. Озоновый всполох: в момент материализации все враги в радиусе 5 м от точки выхода немедленно теряют активные состояния Прицеливания (Aim) и Караула (Overwatch), а также обязаны пройти тест T+0 (+20, если надет герметичный шлем с фотолинзами и респиратором). Провалившие тест цели теряют свою Реакцию и получают штраф −20 на все броски Избегания до начала своего следующего Хода. Удар с прибытия: в Ход телепортации (если не было смещения из твёрдого препятствия) персонаж может совершить 1 Одиночный Выстрел (Single Shot) или Обычную Атаку ближнего боя (Standard Attack) свободным действием в дополнение к своим обычным действиям, но не может совершать Натиск (Charge) в этот Ход."
      ],
      [
        "Таран Космических Скитальцев / Bulkhead Breaker",
        "• В узких коридорах скитальца и замкнутых абордажных проходах терминатор сам становится заслоном и тараном:\n• Живой заслон: противники Размера 1 (Астартес, огрин, орк-ноб) и меньше (по шкале корбука, стр. 30) не могут пройти через клетку ветерана или мимо него в коридоре шириной до 3 м, пока терминатор стоит на ногах, если не выиграют Встречную Проверку Athletics (S)−20. Союзники, находящиеся в 2 м строго позади ветерана, могут вести огонь через его сектор без штрафа и получают +6 AP фронтального укрытия против атак, идущих через силуэт терминатора. Сокрушение переборок: когда персонаж использует базовое правило разрушения препятствий (корбук, стр. 28: за полудействие выломать кусок двери, стены или люка, если S.b + T.b > AP), в расчёте порога пробития ветеран удваивает свой S.b (а при ношении Силового Кулака или Цепного Кулака автоматически проламывает неармированные переборки и люки с AP ≤ 24 за полудействие без броска), открывая проход для существ Размера 1 и меньше."
      ]
    ],
    "talents": [
      [
        "Teleport Calibration / Калибровка Телепортариума",
        1,
        "Tech-Use+0 или Inf 35",
        "При прибытии по Острию Телепортариума ветеран может бросить 2d10 на рассеивание дважды и выбрать меньшее расстояние (при наличии своего Teleport Homer, корбук, стр. 256, его сигнал пробивает перекрытия как Good.Q без штрафа). Кроме того, один раз за миссию (при сохранении связи с кораблём) ветеран за полное действие и 1 Очко Судьбы калибрует экстренный обратный захват: в начале его следующего Хода телепортариум поднимает обратно на борт его самого и до 2 касающихся его союзников (эффект срывается, если до начала следующего Хода ветеран сдвинулся с места или получил Оглушение).",
        "Прозрение",
        [
          "int",
          "tech"
        ]
      ],
      [
        "Hulk-Clearer Cadence / Шаг Зачистки Скитальца",
        1,
        "T 50",
        "Ветеран приучен зачищать углы и шлюзы тяжёлым шагом. В свой Ход он может совершить Полудвижение (Half Move) и выставить действие Караул (Overwatch, корбук, стр. 35) как полудействие (вместо полного действия) в секторе до 45°. Кроме того, в узких помещениях и коридорах цели, спровоцировавшие его Караул, проходят обязательный тест Подавления со сложностью +0 вместо +20.",
        "Стойкость",
        [
          "t",
          "offence"
        ]
      ],
      [
        "Storm Shield Interlock / Замок Штормовых Щитов",
        2,
        "Parry+10, наличие Storm Shield",
        "Пока у ветерана экипирован и активен Штормовой Щит (1–65 / 1, корбук, стр. 216), он может в начале Хода за полудействие упереться щитом: до начала следующего Хода он невосприимчив к Сбиванию с ног (Knockdown), Отбрасыванию (Knockback) и эффекту Concussive, а его щит защищает от атак со свойствами Blast и Spray с фронтальных 180°. Если рядом (в пределах 2 м) стоит союзник со Штормовым Щитом в такой же стойке, их поля сцепляются: оба получают +5 к рейтингу поля щита (максимум 1–75) и один раз за бой могут проигнорировать первую Перегрузку своего щита.",
        "Чистота",
        [
          "ws",
          "defence"
        ]
      ],
      [
        "Cyclone Overload / Перегрузка Боезапаса",
        2,
        "BS 50, Tech-Use+0",
        "При стрельбе из штурмболтера, штурмовой пушки, тяжёлого огнемёта или ракетной установки «Циклон» ветеран может свободным действием перегрузить ленту или давление подачи, снижая Надёжность оружия на 1 ступень по шкале корбука (стр. 36: Reliable → обычное → Unreliable → Very Unreliable) до конца перезарядки или одного Хода охлаждения: Скорострельность (RoF) увеличивается на +1 (для ракет — радиус Blast увеличивается на +1, для тяжёлого огнемёта — дальность конуса Spray увеличивается на +5 м), а задетые цели проходят тест Подавления с дополнительным штрафом −10.",
        "Доблесть",
        [
          "bs",
          "offence"
        ]
      ],
      [
        "Deathwing’s Stubbornness / Упорство Крыла Смерти",
        3,
        "W 55, Inf 45",
        "Ветеран получает полный иммунитет к свойству Snare и бонус +20 к любым тестам против Haywire и системных сбоев брони. Если его Терминаторская Броня теряет питание (корбук, стр. 235), ветеран не становится Беспомощным и способен продолжать движение и бой за счёт мускульной силы и Чёрного Панциря в течение T.b Раундов (со штрафом −20 WS/BS, половинной SPD и без бонуса к S от брони).",
        "Стойкость",
        [
          "t",
          "defence"
        ]
      ],
      [
        "Relic of the First Company / Реликвия Первой Роты",
        3,
        "Inf 50",
        "Освящённый доспех ветерана хранит клятвы поколений Первой Роты. Один раз за бой за полудействие и 1 Очко Судьбы ветеран пробуждает машинный дух реликвии: до конца его следующего Хода Сверхброня его Терминаторской Брони (корбук, стр. 235) повышается на +2 во всех локациях, снимается текущая Перегрузка со Штормового Щита или персонального силового поля, а все союзные Космодесантники в 5 м могут 1 раз за этот Раунд применить свойство Крукс Терминатус ветерана. Аблативные Раны этим талантом не восстанавливаются (корбук, стр. 42).",
        "Вера",
        [
          "wp",
          "defence"
        ]
      ]
    ]
  },
  {
    "name": "Капитан Ордена",
    "god": "",
    "race": "Астартес",
    "group": "Ветераны Астартес",
    "req": "Раса: Космодесантник. F 50, I 45, WS 45 или BS 45, Command+20, Scholastic Lore (Tactica Imperialis)+20, Iron Discipline, Inf 40.; 3000 xp",
    "lore": "Тысяча космодесантников побеждает не числом, а тем, что в переломную секунду сражения сотня братьев роты бьёт туда, где вражеский строй уже готов сломаться. Капитан возглавляет одну из десяти рот Ордена или сводную ударную группу крестового похода и носит древний ритуальный титул одного из Магистров, отвечая за бастионы, арсенал, флот или темп маршей.\nНа поле боя Капитан редко полагается на импровизацию: ещё до первого выстрела он просчитывает узловые переломы схватки по канонам Кодекса Астартес и вскрывает заготовленный контр-манёвр в тот миг, когда противник уверен в успехе.",
    "become": "Боевой брат, прошедший службу сержантом и ветераном Первой Роты, выдвигается Советом Капитанов после гибели прежнего командующего ротой либо назначается Магистром Ордена во главе ударного отряда крестового похода. При вступлении в должность он приносит клятву ротному штандарту и принимает знаки власти Магистра Ордена.",
    "charBonus": "+5 F, +5 I",
    "freeTalents": "Air of Authority, Frontline Commander",
    "costOfPath": "Бремя Командира (Цена пути): на плечах Капитана лежит кровь его роты. Всякий раз, когда под его прямым командованием погибает брат-Космодесантник (или союзный элитный отряд) либо проваливается основная миссия, Капитан немедленно получает 1 уровень Усталости и штраф −10 к Command до тех пор, пока не возглавит отмщение, не вернёт геносемя павшего или не принесёт клятву искупления перед Капелланом.",
    "gear": "Железный Нимб / Iron Halo (корбук, стр. 240–241: щит-купол 1–50 / 5, крепится за воротником силовой брони и отключается через Чёрный Панцирь), L. Relic Blade (или L. Power Sword Good.Q), L. Master-crafted Bolter",
    "traits": [
      [
        "Титул Магистра Ордена / Master of the Chapter",
        "• При получении архетипа персонаж выбирает один из четырёх канонических титулов Магистров Ордена (сменить его нельзя):\n• Магистр Стражи (Master of the Watch): заведует обороной орбитальных бастионов и крепости-монастыря. Когда Капитан и подчинённые в его Командном Присутствии сражаются в укрытии или укреплённой позиции, броня их укрытия повышается на +4 AP, а вражеские проверки Скрытности (Stealth) и попытки устроить засаду против них получают штраф −20. Магистр Арсенала (Master of the Arsenal): хранитель реликвариев и оружейных Ордена. Капитан получает +20 к тестам Приобретения снаряжения и боеприпасов для своего отряда. Перед началом каждой миссии он может за 1 час благословения и калибровки в оружейной повысить Надёжность до F.b единиц оружия или брони отряда на 1 ступень (либо снять существующий износ), а один раз за бой свободным действием может отдать тактическую команду «Сброс/ Перевод ленты!», позволяющую 1 союзнику в Командном Присутствии в свой Ход сократить время следующей Перезарядки на 1 шаг (или сбросить Перегрев оружия за полудействие).\n• Магистр Флота (Master of the Fleet): командир ударных крейсеров и десантных барж. Получает +20 к тестам Command и Operate (Voidship), связанным с орбитальной поддержкой и десантированием. Пока на орбите планеты находится союзный боевой корабль с вокс-линком, отряд под Командным Присутствием Капитана получает орбитальные ауспекс-данные (+10 к тестам Awareness и Scholastic Lore (Tactica Imperialis) на открытой местности), а при высадке с орбиты в десантных капсулах или «Громовых Ястребах» союзная группа получает +3 к Инициативе и +10 к атакам в первый Раунд боя. Магистр Маршей (Master of the Marches): распорядитель темпа наступления и манёвров. Вся союзная группа при наличии связи увеличивает скорость стратегического марша (корбук, стр. 29) на +25%, а в первом Раунде любого боя все подчинённые в Командном Присутствии Капитана получают +2 к Инициативе и +1 к SPD."
      ],
      [
        "Заготовленные Планы Кодекса / Codex Contingencies",
        "До начала схватки (если группа потратила хотя бы 1 минуту на рекогносцировку или предбоевой инструктаж) Капитан проходит тест Scholastic Lore (Tactica Imperialis)+0: при провале он успевает заготовить только 1 Тактический План (при 3+ Провалах — 0), при успехе — 2 Тактических Плана, при 3+ Степенях Успеха — 3 Тактических Плана.\nНе чаще 1 Плана за Раунд Капитан может потратить свою Реакцию (в свой или чужой Ход), чтобы выкрикнуть кодовую руну и активировать один из следующих манёвров (неиспользованные Планы сгорают в конце боя):\n• Контр-Удар: когда враг промахивается по одному союзнику в Командном Присутствии или заканчивает перемещение в 10 м от него, этот союзник может немедленно совершить 1 Одиночный Выстрел (не из Тяжёлого оружия) или Обычную Атаку ближнего боя без траты своей Реакции. Клин и Молот: когда один союзник в Командном Присутствии совершает Натиск (Charge) по цели, уже получившей урон от другого союзника в этом Раунде, он получает +10 к проверке атаки и +2 к Пробитию (Pen) (либо свойство Shocking, если оружие ударное или силовое) на эту атаку. Отсечь Огнём: когда противник пытается совершить Выход из Боя (Disengage) или скрыться за укрытием, до ½ F.b (окр.▲) союзников в Командном Присутствии с готовым стрелковым оружием могут потратить свою Реакцию, чтобы сделать по нему Одиночный Выстрел (или Короткую Очередь со штрафом −10) с обязательным тестом Подавления +0 для цели при попадании. Резерв Роты: когда союзник в Командном Присутствии падает на 0 Ран или проваливает тест Страха либо Подавления, он немедленно проходит повторную проверку Морали с +10 (либо при уходе в 0 и Отрицательные Раны остаётся в сознании на 1 Раунд с\n• 1 Раной вместо падения и откладывает Критический Эффект до конца своего следующего Хода)."
      ],
      [
        "Обряды Битвы / Rites of Battle",
        "• Присутствие Капитана спаивает разрозненных бойцов в монолитное боевое соединение:\n• Выверенный Приказ: один раз за Раунд свободным действием Капитан может позволить 1 подчинённому в Командном Присутствии перебросить проваленный тест Морали, Страха или Подавления. Либо в свой Ход Капитан тратит полудействие (тест не требуется, пока Командное Присутствие активно), чтобы позволить 1 подчинённому в Командном Присутствии перебросить любую 1 проваленную боевую проверку до начала следующего Хода Капитана (общее правило одного переброса на тест сохраняется). Укрепление Воли: Капитан может тратить собственные Очки Судьбы на броски подчинённых в своём Командном Присутствии (при их согласии), применяя стандартные эффекты Очка Судьбы так, словно союзник потратил своё. Освящённый Нимб: один раз за бой при выпадении перегрузки (01–05) на своём Железном Нимбе Капитан может перебросить бросок поля (второй результат окончателен)."
      ]
    ],
    "talents": [
      [
        "Master of Doctrines / Мастер Доктрин",
        1,
        "Command+20, Scholastic Lore (Tactica Imperialis)+20",
        "В начале каждого боя свободным действием Капитан объявляет одну Доктрину Кодекса (смена в бою требует полудействия; одинаковые бонусы к тестам не складываются с другими источниками Доктрин и Молитв):\n• Опустошитель (Devastator): +10 BS союзникам в Командном Присутствии, которые не двигались в этот Ход. Штурм (Assault): +10 WS союзникам в Командном Присутствии при Натиске (Charge) или в бою с превосходящим числом врагов. Тактика (Tactical): +1 к Инициативе и +10 к проверкам Dodge и Parry для союзников в укрытии или совершающих Выход из Боя.",
        "Доблесть",
        [
          "fel",
          "social"
        ]
      ],
      [
        "Lead from the Front / Впереди Роты",
        1,
        "WS 50 или BS 50",
        "Когда Капитан первым из союзников в текущем Раунде поражает противника Размера 1 и более (либо вражеского Лидера или Элиту), все подчинённые в его Командном Присутствии получают +10 к своей следующей атаке против этой цели до конца Раунда.",
        "Доблесть",
        [
          "ws",
          "social"
        ]
      ],
      [
        "Feigned Retreat / Ложное Отступление",
        2,
        "Scholastic Lore (Tactica Imperialis)+20",
        "Пока активно Командное Присутствие Капитана, он сам и подчинённые в его присутствии могут совершать действие Выход из Боя (Disengage, корбук, стр. 32) за полудействие (вместо полного действия) и в тот же Ход стрелять из пистолетов или винтовок в Одиночном режиме со штрафом −10.",
        "Прозрение",
        [
          "int",
          "social"
        ]
      ],
      [
        "Astartes Exemplar / Образец Астартес",
        2,
        "Inf 45, W 45",
        "Один раз за бой, когда Капитан полностью блокирует вражескую атаку своим Железным Нимбом либо убивает в бою вражеского командира, Элиту, Псайкера или существо Размера 2 и более, все подчинённые в его Командном Присутствии немедленно сбрасывают эффект Подавления и снимают 1 уровень Усталости.",
        "Чистота",
        [
          "wp",
          "social"
        ]
      ],
      [
        "Orbital Bombardment / Орбитальный Удар",
        3,
        "Титул Магистра, вокс-связь с флотом, Inf 50",
        "Один раз за сюжетную арку при наличии союзного ударного крейсера или эсминца на орбите (под открытым небом или на верхних уровнях укрепления) Капитан тратит полное действие и 1 Очко Судьбы, чтобы навести целеуказатель (проверка BS+0 или Scholastic Lore (Tactica Imperialis)+0: при провале снаряд уходит на 3d10 м в случайную сторону, при успехе — на 2d10 − 5 × Успехов м). Тонкий луч целеуказателя заметен в точке удара (Awareness+0). В конце следующего Раунда по этой точке обрушивается орбитальный залп: 2d10+12 E (или X) урона, Pen 8, Blast (10), Concussive (2), оставляющий кратер и облако пыли (−20 к зрению на 1d5 Раундов). Если орбита подавлена пустотными щитами или цель находится в плотном подземелье, талант применить нельзя.",
        "Вера",
        [
          "fel",
          "offence"
        ]
      ],
      [
        "Mantle of the Chapter Master / Мантия Магистра Ордена",
        3,
        "Inf 55, F 55",
        "Капитан считается имеющим уровень Риска на +1 выше реального при передаче команд по воксу (максимум 5, корбук, стр. 51) и может поддерживать сразу 2 преимущества Командного Присутствия одновременно (корбук, стр. 52). Число Планов по Заготовленным Планам Кодекса увеличивается на +1. Один раз за игровую сессию свободным действием и за 1 Очко Судьбы Капитан отдаёт великий приказ: все союзные персонажи с пулом Очков Судьбы в Командном Присутствии (кроме самого Капитана и рядовых Миньонов) восстанавливают 1 потраченное Очко Судьбы (не выше своего максимума), снимают 1 уровень Усталости и получают Преимущество (Advantage, корбук, стр. 26) на свою следующую проверку до конца следующего Хода.",
        "Вера",
        [
          "fel",
          "social"
        ]
      ]
    ]
  },
  {
    "name": "Исповедник",
    "god": "",
    "race": "Человек",
    "group": "Экклезиархия",
    "req": "Раса: Человек. Архетип Проповедник (или официальное признание высших иерархов Экклезиархии). F 45, W 40, Command+10, Common Lore (Imperial Creed)+20, Forbidden Lore (Heresy)+0, Scrutiny+0.; 2000 xp",
    "lore": "Там, где инквизитор приносит костёр с орбиты, Исповедник вскрывает гниль изнутри прихода. Он слушает предсмертные признания осуждённых, назначает телесную епитимью заблудшим и произносит публичный приговор так, чтобы ложь отступника рассыпалась на глазах у его же паствы.",
    "become": "Старший клирик, Епископ или Инквизитор посвящает кандидата в сан Исповедника после многолетнего служения, испытания стойкости духа и принесения обета Тайны Исповедальни. Новопосвящённый получает право принимать исповедь у слуг Трона, вести дознания по делам веры и назначать очистительную епитимью, но не приобретает неограниченной власти над чужими епархиями.",
    "charBonus": "+5 F, +3 W",
    "freeTalents": "Exorcist (глава IV), Iron Discipline (корбук, стр. 90), Peer (Экклезиархия)",
    "costOfPath": "Цена сана (Печать Исповеди): нарушение тайны исповеди без прямого доказательства измены Трону, равно как и укрывательство нераскаявшегося еретика, считается тяжким Прегрешением (−1d5 Inf)",
    "gear": "Розарий / Rosarius (корбук, стр. 240–241: щит-купол 1–50 / 10 с ударной волной при отражении в ближнем бою или в упор), Священное Писание (Best.Q, символический фокус +20 для Экзорцизма), церемониальные ризы",
    "traits": [
      [
        "Печать Исповедальни / Seal of the Confessional",
        "Исповедник связывает душу кающегося строгим духовным обетом прежде, чем она надломится под грузом ужасов Галактики. Потратив 1 час наедине с согласным союзником и пройдя тест Charm+0 или Scrutiny+0, Исповедник принимает исповедь и налагает посильную Епитимью до конца текущей миссии:\n• Снимает 1 очко Безумия, полученное этим союзником в текущей сессии (один раз за сессию на одного персонажа, с соблюдением правил порогов главы VII). Даёт союзнику бонус +10 ко всем тестам против Страха, Демонической Одержимости и Порчи на время исполнения Епитимьи (однократно на каждую Епитимью; не суммируется с одинаковыми бонусами от других духовных обетов). Если кающийся впоследствии проходит месячное Покаяние (глава VII) под надзором Исповедника, время очищения сокращается вдвое (до 2 недель), а финальный тест W+0 получает бонус +10.\nЕсли подопечный умышленно бросает Епитимью без веской причины, он получает штраф −10 к тестам W на оставшуюся миссию, а для самого Исповедника содействие такому нарушению — Прегрешение."
      ],
      [
        "Суд Слова / Indictment of the Wicked",
        "Обличённый Исповедником грешник теряет власть над сердцами слушателей. После того как Исповедник успешно выявляет ложь, скрытый еретический мотив или след колдовства при помощи Scrutiny, Forbidden Lore (Heresy) либо факта вражеского Прорыва или атаки Варпа, он может за полудействие огласить публичное Обвинение — встречный тест Command+0 или Charm+0 против W+0 цели (если у цели Cor 20+ или Притязание > 0, Исповедник получает +10). При победе цель становится Обвинённой до конца сцены (Исповедник может держать не более 1 активного Обвинения одновременно):\n• Все союзники, слышащие Исповедника, получают +10 к сопротивлению Страху, ментальным психосилам, Charm и Deceive со стороны этой цели. Сама цель получает −10 к F и W при попытках командовать, убеждать свидетелей и в тестах сопротивления Экзорцизму и Запугиванию Исповедника."
      ],
      [
        "Пастырское Богослужение / Voice of the Shepherd",
        "• Слово Исповедника скрепляет волю паствы, пока звучит его Молитва Воодушевления (глава VI):\n• Пока активна любая его Молитва, каждый затронутый ею союзник один раз за время действия этой Молитвы может использовать показатель W Исповедника вместо собственного при прохождении теста Страха или Подавления (не распространяется на существ, не понимающих языка или невосприимчивых к Молитвам). В начале чтения Молитвы (или свободным действием, пока она активна) Исповедник может потратить 1 Очко Судьбы, чтобы дополнительно передать всем союзникам в своём Командном Присутствии эффект Короткой Команды «Укрепление Морали» (корбук, стр. 52: бонус +(Успехи Молитвы × 5) в пределах лимита Max.У от Риска, корбук, стр. 51, и общего потолка бонусов Молитв +20, глава VI, к тестам Морали, а также попытка сбросить Подавление или Шок в начале и в конце своего Хода до конца действия Молитвы)."
      ]
    ],
    "talents": [
      [
        "Absolution of the Condemned / Отпущение Обречённому",
        1,
        "Common Lore (Imperial Creed)+20",
        "Перед боем или казнью Исповедник за 10 минут обряда и тест Charm+0 отпускает сомнения до F.b союзников: в первом столкновении сцены они автоматически игнорируют первый проваленный тест Шока или 1 уровень Усталости (однократно до конца боя).",
        "Вера",
        [
          "fel",
          "social"
        ]
      ],
      [
        "Steadfast Pastor / Непреклонный Пастырь",
        2,
        "W 45",
        "Пока действует его Молитва, Исповедник и затронутые ею союзники получают +10 против попыток социального убеждения, лжи, запугивания и ментальных атак на смену лояльности (+20, если Исповедник уже вскрыл ложь источника через Суд Слова).",
        "Стойкость",
        [
          "wp",
          "defence"
        ]
      ],
      [
        "Fiery Rhetoric / Пламенная Риторика",
        2,
        "Charm+10",
        "За 1 минуту пламенной проповеди перед боем и тест Charm+0 до F.b союзников, слышавших речь, получают Талант Hatred против одной названной группы врагов (Еретики, Демоны, Конкретный Культ или Ксеносы) на этот бой. Не складывается с уже имеющимся Hatred к той же группе.",
        "Доблесть",
        [
          "fel",
          "social"
        ]
      ],
      [
        "Solemn Anathema / Торжественная Анафема",
        3,
        "Exorcist",
        "Молитву «Катехизис Изгнания» (глава VI) Исповедник может читать за полудействие (её бонус по-прежнему входит в общий предел Молитв +20). При этом бонус Символического Фокуса к Экзорцизму применяется и к проверке самой этой Молитвы.",
        "Вера",
        [
          "wp",
          "knowledge"
        ]
      ],
      [
        "Rite of Scourging / Обряд Очистительной Епитимьи",
        3,
        "Inf 40, W 50",
        "Не чаще 1 раза в месяц на одного персонажа Исповедник может провести жёсткий соборный обряд бичевания и покаяния (занимает сутки в часовне или святом месте): подопечный получает 1d5 непоглощаемых Ран (не впадая в смерть ниже 1 Раны), а Исповедник проходит тест W−10. При успехе цель смывает 1 + Успехи (максимум 5) пунктов Порчи строго по правилам Очищения главы VII (Порча от Провала снимается вдвое хуже, а само покаяние не опускает Порчу ниже 10).",
        "Вера",
        [
          "wp",
          "social"
        ]
      ]
    ]
  },
  {
    "name": "Миссионер",
    "god": "",
    "race": "Человек",
    "group": "Экклезиархия",
    "req": "Раса: Человек. Архетип Проповедник (или официальный патент Миссионариата / Вольного Торговца). F 40, P 35, Survival+0, Charm+10, Common Lore (Imperial Creed)+10.; 1500 xp",
    "lore": "Там, где свет Астрономикона едва пробивается сквозь пустоту, Миссионер уходит в дикие дебри пограничья и отрезанные звёздные системы. Он ищет не древние сокровища, а одичавшие людские племена: переплавляет местные предания о Солнечном Царе или Духе Бури в догмат Имперского Кредо, выживает в отравленных джунглях и останавливает копьё дикаря прежде, чем прольётся кровь.",
    "become": "Миссионер получает верительные грамоты Миссионариата Галактики или нанимается к Вольному Торговцу, направляющемуся за границы освоенных субсекторов. Он приносит обет нести слово Кредо в неосвоенные миры и доставлять Империуму донесения о новых культурах, ресурсах и возможных очагах ксено- или варп-скверны.",
    "charBonus": "+3 F, +3 P, +2 T",
    "freeTalents": "Polyglot (корбук, стр. 91), Resistance (Poisons)",
    "gear": "походный климат-костюм (AP 2 на все локации, встроенная защита от экстремальных температур и базовый ребризер), Вокс-переводчик (Good.Q), копии Катехизиса на простом готике",
    "traits": [
      [
        "Синкретический Катехизис / Syncretic Creed",
        "Миссионер умеет узнавать отблеск Императора в самых чуждых дикарских мифах. Проведя 1 час в мирном общении и наблюдении за незнакомой культурой людей или аборигенов, он может пройти тест Charm+0 или Inquiry+0:\n• При успехе Миссионер находит нужные образы и жесты: слушатели начинают понимать суть его Молитв Воодушевления даже без общего языка до конца сцены (общего знания языка это не даёт). Пока в отношении этой общины не начаты боевые действия, Миссионер и сопровождающие его союз-\n• ники получают +10 ко всем мирным тестам Charm, Inquiry и Trade с представителями этой общины."
      ],
      [
        "Пастырь Пограничья / Frontier Shepherd",
        "• Долгие переходы через пепельные пустоши и болота миров смерти закалили Миссионера и научили вести за собой неподготовленных спутников:\n• Он получает постоянный бонус +10 к тестам Survival и к тестам T против болезней, климатического истощения, жары и холода. Группа численностью до T.b × 2 человек, которую ведёт Миссионер, тратит вдвое меньше воды и пайков при переходах и не может сбиться с пути в обычной неисследованной местности (не считая сверхъестественных лабиринтов Варпа и пси-миражей)."
      ],
      [
        "Знак Мирного Посланца / Parley of Peace",
        "• Смело шагнув навстречу враждебным копьям или ружьям без обнажённого оружия, Миссионер способен остановить резню до первого выстрела. В начале столкновения с враждебно настроенными, но разумными людьми или дикарями (не демонами, бездумными ордами и не врагами в Frenzy), до бросков Инициативы, он может поднять символ Веры и пройти встречный тест Charm+0 против W+0 лидера врагов. При победе стороны не бросают Инициативу: враги приостанавливают атаку минимум на 1 минуту мирных переговоров, позволяя группе применить социальные навыки, разойтись или раскрыть истинную причину враждебности. Эффект немедленно прекращается, если кто-либо из группы игрока совершает враждебное действие или достаёт оружие."
      ]
    ],
    "talents": [
      [
        "Living Catechism / Живой Катехизис",
        1,
        "Common Lore (Imperial Creed)+10",
        "Один раз за сессию после 1 часа совместных распевов до F.b слушателей запоминают 1 известную Миссионеру Молитву Воодушевления (глава VI): любой из них может затем 1 раз зачитать её за Миссионера в том же качестве, используя собственный тест Charm+0 или W+0 (самостоятельно изучать новые Молитвы это не даёт).",
        "Вера",
        [
          "fel",
          "social"
        ]
      ],
      [
        "Fearless Witness / Бесстрашный Свидетель",
        1,
        "W 35",
        "Миссионер получает +10 ко всем тестам против Страха, вызванного ксеносами, гигантской фауной и незнакомыми явлениями. Дикари и члены изолированных культов получают −10 к попыткам Запугивания (Intimidate) против него.",
        "Стойкость",
        [
          "wp",
          "defence"
        ]
      ],
      [
        "Wayfinder’s Blessing / Благословение Следопыта",
        2,
        "Survival+10",
        "Союзники, находящиеся под действием его «Молитвы Странника» (глава VI), получают +10 к тестам ориентирования и Awareness против засад на местности и игнорируют штрафы к скорости от трудного природного ландшафта.",
        "Прозрение",
        [
          "per",
          "fieldcraft"
        ]
      ],
      [
        "Common Faith / Общая Вера",
        2,
        "Миссионерский Путь (традиция, глава VI)",
        "Один раз за сцену Миссионер может перебросить проваленный тест Молитвы Воодушевления, если читает её для представителей местного культа или новообращённых (правило одного переброса на тест сохраняется).",
        "Вера",
        [
          "fel",
          "social"
        ]
      ],
      [
        "Flock of the Frontier / Паства Пограничья",
        3,
        "Inf 35, Charm+20",
        "После 1 недели проповеди и успешного теста Charm−10 среди населения дикого или пограничного мира Миссионер получает Peer (Эта община) и может поднять Ополчение Защитников (Миньон-Орда Магнитуды 10 + Успехи × 2). Ополчение не обладает Трейтом Fanatic, действует только на своей родной территории или в своём поселении ради его защиты и не может быть вывезено за пределы общины.",
        "Вера",
        [
          "fel",
          "social"
        ]
      ]
    ]
  },
  {
    "name": "Диалогус",
    "god": "",
    "race": "Человек (только женщины)",
    "group": "Экклезиархия",
    "req": "Раса: Человек (только женщины). Архетип Сестра Битвы или Госпитальер (либо официальное признание Орденов Диалогус). I 40, F 35, Linguistics (High Gothic)+10, Linguistics (любые 2 дополнительные специализации)+0, Scholastic Lore (любая)+10.; 1500 xp",
    "lore": "Судебный текстолог, дешифровщик и вокс-дипломат Адепта Сороритас. Сестра Ордена Диалогус служит словом, шифром и печатью: по сбитому ритму Высокого Готика она распознаёт фальшивую папскую буллу, ведёт переговоры с ксеносами-посланниками и превращает запретный гримуар в очищенную от скверны сводку для штабов и трибуналов.",
    "become": "Сестра проходит многолетнюю послушническую выучку в монастырях-скрипториях одного из небоевых Орденов Диалогус, сдаёт экзамен на безупречное чтение архаичных наречий и получает аккредитацию при дипломатических миссиях Экклезиархии или штабах крестовых походов. Она остаётся монахиней Сороритас, а не светским шифровальщиком.",
    "charBonus": "+5 I, +3 F",
    "freeTalents": "Total Recall (корбук, стр. 94), Polyglot (корбук, стр. 91)",
    "gear": "Лингво-когитатор (Best.Q), вокс-тиара (Лаудатор, усилитель речи на 100 м), набор санкционированных переводов Писания и печатей сверки",
    "traits": [
      [
        "Смысл и Подтекст / Subtext & Cadence",
        "Диалогус различает руку писца, скрытый шифр и догматический изъян там, где другие видят обычную хронику:\n• Она получает постоянный бонус +10 к тестам всех специализаций Linguistics и Trade (Linguist). При каждом успешном изучении неизвестного или зашифрованного текста, записи либо речи (тестом Linguistics, Scrutiny или Scholastic Lore) ГМ бесплатно сообщает ей 1 достоверный скрытый вывод — о проис-\n• хождении автора, времени составления, скрытом диалекте или намеренном искажении оригинала."
      ],
      [
        "Единый Катехизис / Laud Hailer of Unity",
        "• Через освящённый вокс-лаудатор её голос пробивает языковые барьеры, сохраняя смысл и весомость каждой интонации:\n• Один раз за сцену (или при поддержании вокс-перевода за полудействие в Ход) успешный тест Linguistics+0 (или Trade (Linguist)+0 при работе через Polyglot) полностью снимает языковой барьер для 1 Молитвы Воодушевления, Команды союзного командира или дипломатических переговоров на всю сцену. Во время живых переговоров, когда Диалогус выступает переводчиком-советником для союзника (Инквизитора, Вольного Торговца, Капитана), тот получает бонус +10 к проверкам Charm, Command или Intimidate против собеседников, принимающих её перевод."
      ],
      [
        "Грамматика Чистоты / Grammar of Purity",
        "• Ум Диалогус вышколен строгой схоластикой, чтобы прикасаться к проклятым словам и не сгорать от них:\n• При чтении и переводе еретических фолиантов, ксено-табличек и психоактивных текстов она получает +20 к тестам W против получения Порчи от чтения (глава VII), ментального внушения, гипноза и когнитивных ловушек. Время расшифровки незнакомых наречий, рун и шифров сокращается для неё вдвое."
      ]
    ],
    "talents": [
      [
        "Archival Memory / Архивная Память",
        1,
        "Total Recall",
        "Вспоминая изученные трактаты и реестры, Диалогус один раз за сессию получает +20 к одному тесту любого навыка группы Scholastic Lore или Common Lore (при доступе к архиву хотя бы на 1 час бонус действует весь день).",
        "Прозрение",
        [
          "int",
          "knowledge"
        ]
      ],
      [
        "Forgery’s Mark / Печать Подлога",
        1,
        "Scrutiny+0",
        "Она замечает малейшее несоответствие чернил, восковых печатей, хроник и оборотов речи, получая +20 к выявлению поддельных документов, фальшивых приказов и намеренных искажений в переводах.",
        "Прозрение",
        [
          "per",
          "knowledge"
        ]
      ],
      [
        "Voice of High Gothic / Глас Высокого Готика",
        2,
        "Linguistics (High Gothic)+20",
        "Эдикт, обвинение или судебный приговор, зачитанный ею на безупречном Высоком Готике в присутствии союзного представителя Экклезиархии, Адептус Арбитрес или Инквизиции, даёт тому +10 к тестам Давления (глава I) и Intimidate в этой сцене.",
        "Чистота",
        [
          "fel",
          "social"
        ]
      ],
      [
        "Rhetorical Counter / Опровержение Ереси",
        2,
        "Charm+10",
        "Услышав софистику еретика или лжепроповедь (за полудействие в социальной сцене или Реакцию в бою), Диалогус вскрывает догматическую ошибку встречным тестом Common Lore (Imperial Creed)+0 (или Scholastic Lore (Imperial Creed)+0) против Deceive или Charm врага: при победе оратор теряет внимание толпы, а его социальные проверки с этой аудиторией до конца сцены идут со штрафом −20.",
        "Вера",
        [
          "int",
          "social"
        ]
      ],
      [
        "Censored Codex / Запретный Перевод",
        3,
        "I 45, Forbidden Lore (любое)+10",
        "Потратив смену работы и успешно пройдя тест Linguistics−10 и проверку W+20 против Порчи от чтения (глава VII), Диалогус составляет очищенную от порченых символов и когнитивных крючков аналитическую сводку по еретическому тексту. Все союзники, изучившие её сводку (10 минут), получают +15 к тестам Forbidden Lore и сопротивлению ритуалам или аргументам описанного культа на миссию без риска получить Порчу от чтения оригинала.",
        "Прозрение",
        [
          "int",
          "knowledge"
        ]
      ]
    ]
  },
  {
    "name": "Имагифер",
    "god": "",
    "race": "Человек (только женщины)",
    "group": "Экклезиархия",
    "req": "Раса: Человек (только женщины). Архетип Сестра Битвы. F 40, W 40, Command+0, Common Lore (Imperial Creed)+10, Трейт True Faith (глава VI), минимум 1 известная Молитва Воодушевления.; 2000 xp",
    "lore": "Хранительница Симулякрума Империалис несёт на окованном сталью древке святыню своего Ордена — кости мученицы, изваяние святой или опалённый штандарт прошлых походов. Она меняет Сказания о Святой под нужды боя, водружает Симулякрум в землю как незыблемый алтарь и питает Чудеса Веры боевых сестёр из собственного запаса благодати.",
    "become": "Канонисса или Конклав Ордена избирает достойнейшую из Сестёр после обороны святыни или спасения реликвии из огня и вручает ей Симулякрум Империалис (реликварий с мощами мученицы Ордена, скульптурой святой или древним штандартом). Потеря или осквернение Симулякрума считается тяжким Прегрешением, а Трейты Имагифер бездействуют, пока она не вернёт святыню.",
    "charBonus": "+5 F, +3 W",
    "freeTalents": "Iron Discipline (корбук, стр. 90), Radiant Presence (корбук, стр. 89)",
    "costOfPath": "Цена Реликвии: утрата Симулякрума без гибели носительницы накладывает −1d5 Inf и статус Прегрешения до возвращения святыни; все Трейты архетипа работают только при наличии Симулякрума.",
    "gear": "Симулякрум Империалис (двуручное знамя-реликварий; боевой профиль: 1d10+2 I, Pen 0, Sanctified, Reinforced; пока знамя не водружено в землю, одна рука занята удержанием древка — особое правило Симулякрума позволяет стрелять из болтера с опорой на древко со штрафом −10 BS), Bolter (Good.Q), Силовая Броня Саббат (корбук, стр. 233: AP 7/8/7/7, S +10)",
    "traits": [
      [
        "Сказания о Святой / Tales of the Saint",
        "• Пока Симулякрум поднят или водружён и виден союзникам в радиусе W.b × 3 м, Имагифер может в начале боя (или сменив Сказание за полудействие в свой Ход) провозгласить одно из трёх Сказаний о Святой:\n• Сказание Воительницы: все союзники в радиусе действия, видящие Симулякрум, добавляют +1 к своему S.b в расчёте урона рукопашных атак (не увеличивает общую Силу и не суммируется с другими бонусами подобного типа). Сказание Стойкой: броня и укрытия союзников в радиусе действия, видящих Симулякрум, гасят пробитие вражеских атак: значение Pen любых входящих попаданий уменьшается на 1 (минимум 0; не складывается от нескольких Имагифер и со свойством Аурамит Кустодиев). Сказание Праведницы: все союзники в радиусе действия, видящие Симулякрум, получают +10 к тестам Морали, Страха и Подавления (входит в стандартный лимит +20 Молитв, глава VI)."
      ],
      [
        "Священный Якорь / Sacred Anchor",
        "• Имагифер умеет закрепить реликварий в земле или феррокрите, превратив точку обороны в неприступный алтарь:\n• Потратив полудействие, она с силой водружает Симулякрум в свою клетку (или ближайшую): руки Имагифер полностью освобождаются для стрельбы и клинка, а активная Молитва Воодушевления продолжает исходить от точки Симулякрума до конца своего срока, даже если сама Имагифер замолчала или получила Оглушение. Пока Симулякрум водружён (или высоко поднят), он излучает антидемоническую ауру Реликвии (глава VI): все демоны в радиусе W.b м от самого Симулякрума получают −10 к своим атакам. Само по себе знамя не даёт бесплатного Чуда Реликвии (глава VI), если не обладает отдельным статусом освящённой Реликвии. Если враг добирается до водружённого Симулякрума и опрокидывает его (полное действие + Athletics (S)+0) либо срывает его захватом, аура мгновенно гаснет, а Имагифер и видящие это Сёстры немедленно проходят тест Морали +0."
      ],
      [
        "Сосуд Чудес / Vessel of Miracles",
        "• Освящённые кости и символы в Симулякруме усиливают благодать веры. Один раз за сцену, когда союзная носительница True Faith в радиусе W.b × 3 м от Симулякрума активирует Чудо Веры (с соблюдением общего предела не более 1 бесплатного Чуда на персонажа за сцену, глава VI), Имагифер может выбрать один из двух эффектов:\n• Принять цену: оплатить активацию этого Чуда тратой 1 собственного Очка Веры (из пула True Faith Имагифер) вместо Очка союзницы.\n• Расширить милость: усилить творимое рядом Чудо с типом Изменение (W.b), включив в него +2 дополнительных союзника (не выше предела с талантом Divine Ministration) без траты дополнительного Очка Судьбы."
      ]
    ],
    "talents": [
      [
        "Not One Step Back / Ни Шагу Назад",
        1,
        "Iron Discipline",
        "Один раз за Раунд любой союзник в радиусе W.b м от Симулякрума может перебросить проваленный тест Подавления или сопротивления Отбрасыванию (Knockback), соблюдая правило одного переброса на тест.",
        "Стойкость",
        [
          "wp",
          "defence"
        ]
      ],
      [
        "Rally to the Standard / Сбор у Святыни",
        1,
        "Command+10",
        "Союзники в состоянии Подавления или Паники, видящие Симулякрум, в начале своего Хода могут немедленно пройти дополнительную попытку сбросить эффект с бонусом +10.",
        "Доблесть",
        [
          "fel",
          "social"
        ]
      ],
      [
        "Icon of the Saint / Образ Святой",
        2,
        "Почитание Святых (традиция, глава VI)",
        "Когда Имагифер читает Молитву Воодушевления, связанную с изображённым на её Симулякруме Святым, длительность Молитвы увеличивается на +1 Раунд (в пределах общего максимума 6 Раундов с учётом традиции Почитание Святых), а охват целей Молитвы растёт на +2 и радиус аур Симулякрума увеличивается на +2 м.",
        "Вера",
        [
          "fel",
          "social"
        ]
      ],
      [
        "Litany of Two Tales / Двойная Хвала",
        2,
        "W 45, Command+10",
        "Один раз за бой за полное действие и трату 1 Очка Судьбы Имагифер возвышает глас Симулякрума: до конца её следующего Хода действуют сразу два Сказания о Святой одновременно вместо одного.",
        "Чистота",
        [
          "wp",
          "social"
        ]
      ],
      [
        "Unfallen Banner / Несокрушимая Святыня",
        3,
        "W 45, Inf 40",
        "Если Имагифер падает на 0 Ран, впадает в Ступор или Оглушение, когда Симулякрум находится в её руках или водружён, она может потратить 1 Очко Судьбы (не даёт спасения от смерти): её тело застывает нерушимой опорой либо знамя остаётся стоять в земле, сохраняя все ауры Сказаний и Молитву активными до конца следующего Раунда без проверки Морали союзников при падении знаменосца.",
        "Стойкость",
        [
          "wp",
          "defence"
        ]
      ]
    ]
  },
  {
    "name": "Мистресса Репентии",
    "god": "",
    "race": "Человек (только женщины)",
    "group": "Экклезиархия",
    "req": "Раса: Человек (только женщины). Архетип Сестра Битвы (или искупившая вину и восстановленная в Ордене Репентия). WS 45, F 40, Command+10, Hatred (Еретики или Ведьмы).; 2000 xp",
    "lore": "Надзирательница покаянных отрядов ведёт в бой тех, кто ищет очищения кровью — сестёр-репентий, арко-флагеллантов, зилотов и соратников, давших обет искупления. Свист её нейрального кнута и погребальные литании не дают слепой ярости рассыпать строй, направляя гнев кающихся прямо в гущу вражеских рядов.",
    "become": "Канонисса назначает испытанную боевую сестру (или прошедшую очищение бывшую Репентию) надзирать за покаянными отрядами Ордена. Кандидатка должна доказать твёрдость нервов и отсутствие слепой жестокости: она обязана направить грешниц к искуплению через подвиг долга, а не пустить их на бессмысленную бойню.",
    "charBonus": "+5 WS, +3 F",
    "freeTalents": "Iron Discipline, Weapon Training (Shock) (и Weapon Training (Chain), если ещё не изучен), Combat Master (корбук, стр. 66)",
    "gear": "Нейральный Кнут / Neural Whip (корбук, стр. 210: 1р, Rng 5–7, 1d10+1 E(El), Pen 0, Flexible, Imprecise, Shocking), Eviscerator (Good.Q, корбук, стр. 209: 2р [Бл], Rng 3–6, 2d10+2 R, Pen 6, Imprecise, Power Field, Mighty, Tearing), Силовая Броня Саббат (корбук, стр. 233)",
    "traits": [
      [
        "Пастырь Покаянных / Shepherd of the Penitent",
        "• Мистресса ведёт в бой любых бойцов, добровольно ищущих очищения в сражении. Перед началом схватки статус Покаянных для её способностей имеют все союзные Репентии, арко-флагелланты и зилоты подчинённых отрядов, а также до ½ F.b (окр. ▲) согласных союзников из группы игрока, принявших перед боем публичный обет искупления:\n• Все Покаянные в её Командном Присутствии могут использовать показатель W Мистрессы вместо своего в тестах Страха и Подавления. Подчинённые под действием Таланта Frenzy (корбук, стр. 77) в её Командном Присутствии не теряют способность выполнять её приказы и по её команде (или Короткой Команде) выбирают конкретную цель среди ближайших врагов вместо слепой атаки ближайшего существа."
      ],
      [
        "Ритм Вербератора / Verberator’s Cadence",
        "• Мистресса использует нейральный кнут, чтобы встряхнуть кающихся и задать темп натиску. В свой Ход за полудействие она может нанести ритуальный удар (или хлестнуть по земле перед целью) по 1 добровольному либо подчинённому Покаянному в базовом контакте или на дистанции до 2 м, не нанося урона и без срабатывания Shocking, но накладывая 1 уровень Усталости. Не чаще 1 раза за Раунд на одну цель эта цель немедленно получает один из эффектов по выбору Мистрессы:\n• Разжечь Пламя: если цель обладает талантом Frenzy (или принадлежит к Репентиям либо флагеллантам) и ещё не входила в Ярость в этом бою (корбук, стр. 77), она немедленно входит в Frenzy свободным действием; прочие добровольные Покаянные вместо полной Frenzy получают +10 WS и иммунитет к Подавлению до конца своего следующего Хода.\n• Вырвать из Шока: мгновенно избавляется от Оглушения, Подавления или Паники. Темп Искупления: до конца своего следующего Хода получает +2 к SPD и +10 к следующей атаке с Натиска (Charge)."
      ],
      [
        "Искупление Долгом / Lament of Duty",
        "Надзирательница поёт погребальную литанию над ещё живыми грешницами, обращая их боль в ярость праведных:\n• Молитву «Плач Покаяния» (глава VI) Мистресса читает за полудействие (вместо полного действия), если охватывает ею только себя и Покаянных. Когда впервые в бою любой Покаянный в её Командном Присутствии падает ниже половины своих максимальных Ран (или гибнет в бою), Мистресса и все остальные Покаянные в её Командном Присутствии немедленно получают +1 к Unnatural S до конца следующего Раунда (эффект не складывается сам с собой при гибели нескольких бойцов подряд)."
      ]
    ],
    "talents": [
      [
        "Discipline of the Lash / Дисциплина Кнута",
        1,
        "Weapon Training (Shock), Command+10",
        "Один раз за Раунд успешной Командой (или применением Ритма Вербератора) Мистресса может разрешить союзнику в Frenzy выбрать тактический манёвр либо иную цель или сохранить право Парировать до начала его следующего Хода (как временный Battle Rage, корбук, стр. 77), не прекращая саму Frenzy.",
        "Доблесть",
        [
          "ws",
          "social"
        ]
      ],
      [
        "Driven Forward / Единый Натиск",
        2,
        "WS 45",
        "Когда Мистресса совершает Натиск (Charge) или связывает врага в ближнем бою, до F.b Покаянных в 5 м от неё получают +10 к тестам WS при атаке той же цели (или целей в том же секторе) до конца Раунда.",
        "Доблесть",
        [
          "ws",
          "offence"
        ]
      ],
      [
        "Lash of Fury / Хлыст Неистовства",
        2,
        "Weapon Training (Shock), W 40",
        "Один раз за бой на одного Покаянного, применив Ритм Вербератора в базовом контакте или на дистанции до 2 м, Мистресса заставляет его нанести ответный взмах: цель получает только базовую 1 Усталость от Ритма и тратит свою Реакцию, чтобы немедленно совершить 1 Обычную Рукопашную Атаку (Standard Attack) по ближайшему врагу вне очереди.",
        "Доблесть",
        [
          "ws",
          "offence"
        ]
      ],
      [
        "Duty Before Death / Долг Прежде Смерти",
        3,
        "W 45",
        "Один раз за бой за Реакцию и 1 Очко Судьбы Мистресса приказывает Покаянному в Командном Присутствии, получившему смертельный Критический Эффект или упавшему на отрицательные Раны: боец остаётся в сознании и боеспособен до конца своего следующего Хода (1 раз за бой), после чего исход ранения наступает по обычным правилам.",
        "Вера",
        [
          "wp",
          "defence"
        ]
      ],
      [
        "Witness of Penance / Свидетельница Покаяния",
        3,
        "Inf 35, Command+20",
        "Свидетельство Мистрессы ускоряет духовное очищение: выжившая Репентия под её началом считается искупившей вину после 2 крупных сражений вместо 3 (окончательное прощение утверждает Канонисса). Кроме того, если Покаянный искупает вину Мученичеством, его предсмертный пример даёт всем Покаянным в Командном Присутствии +10 к WS на оставшуюся сцену.",
        "Вера",
        [
          "fel",
          "social"
        ]
      ]
    ]
  },
  {
    "name": "Канонисса",
    "god": "",
    "race": "Человек (только женщины)",
    "group": "Экклезиархия",
    "req": "Раса: Человек (только женщины). Архетип Сестра Битвы (признание руководства Ордена Адепта Сороритас). F 50, WS 45 или BS 45, Command+20, Scholastic Lore (Tactica Imperialis)+10, Трейт True Faith (глава VI) и минимум 2 изученных Чуда Веры, Inf 40.; 3000 xp",
    "lore": "Канонисса возглавляет приорат или целый боевой Орден Адепта Сороритас. Её голос сплетает молитвы и Чудеса боевых сестёр в единый хор, её Устав определяет боевой облик подразделения, а под её командованием перекрёстный огонь Святой Троицы — болтера, огнемёта и мельты — обращает вражеские рубежи в пепел.",
    "become": "Совет Старших Сестёр или Прецепторисса Ордена избирает нового командира после гибели прежней Канониссы, утверждая выбор через многодневное бдение у реликвий и обряд коронования венцом шипов или роз. Персонаж без собственного крупного Ордена с одобрения ГМа возглавляет самостоятельную Миссию или Приорат как младшая Канонисса.",
    "charBonus": "+5 F, +3 W, +3 WS или +3 BS",
    "freeTalents": "Air of Authority (корбук, стр. 89), Frontline Commander (корбук, стр. 90), Iron Discipline (корбук, стр. 90)",
    "costOfPath": "Цена сана (Клятва Приората): бегство с поля боя без приказа вышестоящего иерарха или утрата освящённой святыни Ордена считается тяжким Прегрешением (−1d5 Inf и запрет на использование Хора Истинной Веры до прохождения Покаяния)",
    "gear": "Силовая Броня Саббат (Best.Q, корбук, стр. 233), Розарий / Rosarius (корбук, стр. 240–241: щит-купол 1–50 / 10 с ударной волной), Power Sword (Good.Q) или Eviscerator (Good.Q, корбук, стр. 209), Bolter (Best.Q)",
    "traits": [
      [
        "Хор Истинной Веры / Choir of Faith",
        "• Канонисса соединяет молитвы и Чудеса отряда в единый хор, снимая нагрузку со своих боевых сестёр:\n• Все её Молитвы Воодушевления охватывают всех Сестёр Адепта Сороритас в её Командном Присутствии, игнорируя стандартный предел F.b + ½ Успехов (на прочих союзников-мужчин и гвардейцев лимит действует как обычно). В начале своего Хода Канонисса может свободным действием перенять Поддержание активного Чуда Веры (глава VI) у одной согласной союзной Сестры в\n• Командном Присутствии на себя: отныне Канонисса тратит своё действие Поддержания, освобождая руки и разум соратницы для атаки и движения. Канонисса может удерживать одновременно не более 1 активного Чуда Веры (своего или перенятого) и обязана обладать активной True Faith с Cor ≤ 20."
      ],
      [
        "Доктрина Святой Троицы / Doctrine of the Holy Trinity",
        "Адепта Сороритас славятся священным триединством своего арсенала: Болт поражает еретика, Огонь вымывает скверну, Мельта плавит броню и плоть. Один раз за Раунд, если в течение этого Раунда по одной и той же цели нанесли фактическое попадание (после Избеганий; для Spray — если цель не Отскочила за пределы шаблона) союзники из Командного Присутствия Канониссы (включая её саму), использовавшие минимум 2 разных класса оружия из Святой Троицы (Bolt, Flame, Melta), цель объявляется Осуждённой Троицей до конца этого Раунда (один выстрел из комби-оружия засчитывается только за 1 класс — требуются раздельные попадания разных классов):\n• Все последующие атаки оружием класса Bolt, Flame, Melta, а также клинком Канониссы по этой цели до конца Раунда получают +2 к Пробитию (Pen) и +10 к попаданию (либо налагают штраф −10 к тестам A против атак со свойством Spray). Если до конца этого же Раунда по Осуждённой Троицей цели попадает третий (недостающий) класс Святой Троицы, на неё обрушивается Приговор Троицы (1 раз за Раунд): цель немедленно получает +1d5 непоглощаемого E (Sanctified) урона и обязана пройти тест Морали (W−10), при провале оказываясь подавленной страхом божественного гнева до конца следующего Хода."
      ],
      [
        "Устав Приората / Mandate of the Order",
        "В дополнение к родному Ордену Милитант (глава VIII) Канонисса утверждает один из четырёх боевых Уставов своего Приората (сменить нельзя):\n• Устав Возмездия: когда союзная Сестра в её Командном Присутствии впервые за Раунд получает урон в Раны, её следующая атака против обидчика до конца следующего Хода получает +10 к попаданию (1 раз за Раунд для каждой Сестры). Устав Благодати: один раз за сцену, когда союзница в Командном Присутствии творит Чудо Веры I или II Круга и Канонисса проходит тест W+0 с 3+ Успехами, потраченное Очко Веры тут же возвращается в пул (засчитывается в общий лимит 1 бесплатного Чуда на персонажа за сцену, глава VI; действует независимо от выбранного Ордена Милитант). Устав Натиска: Сёстры в Командном Присутствии получают +1 Pen к своим рукопашным атакам в Ход Натиска и первый Раунд ближнего боя; сама Канонисса один раз за бой может перебросить один куб урона рукопашной атаки.\n• Устав Строя: один раз за бой в свой Ход Канонисса тратит полудействие и отдаёт приказ перестроения: до F.b союзников в Командном Присутствии могут немедленно встать из положения лёжа, сместиться на расстояние до ½ SPD или сделать и то и другое без срыва их Прицеливания (Aim) или Караула (Overwatch) (но не выходя из вражеского ближнего боя без обычных последствий)."
      ]
    ],
    "talents": [
      [
        "Vow of the Commander / Обет Командира",
        1,
        "Common Lore (Imperial Creed)+20",
        "Пока активна любая её Молитва Воодушевления, Канонисса получает +10 к тестам Command (не суммируется со «Словом Пастыря», глава VI, если оба активны одновременно).",
        "Вера",
        [
          "fel",
          "social"
        ]
      ],
      [
        "Formation of the Sororitas / Строй Сороритас",
        2,
        "Command+20",
        "Пока не менее 2 союзных Сестёр Сороритас (включая Канониссу) находятся в 5 м друг от друга в прямой видимости, каждая из них получает +5 к Морали (максимум один такой бонус) и +1 AP против взрывных атак (X), стоя плечом к плечу.",
        "Чистота",
        [
          "wp",
          "defence"
        ]
      ],
      [
        "Anointed Blade / Освящённый Клинок",
        2,
        "Weapon Training (Power) или Weapon Training (Chain)",
        "Личный силовой меч или Эвисцератор Канониссы навсегда получает +1 Dmg, +1 Pen и свойство Sanctified (если ещё не имел). Против демонов и одержимых клинок дополнительно даёт +10 на Парирование.",
        "Чистота",
        [
          "ws",
          "offence"
        ]
      ],
      [
        "In the Name of the Order / Во Имя Ордена",
        3,
        "Inf 50, Command+20",
        "Канонисса способна поддерживать до 2 разных Молитв Воодушевления одновременно (общий предел бонусов +20 на один тест сохраняется, глава VI); либо один раз за бой она может поручить союзной Сестре в Командном Присутствии прочитать за полудействие одну известную Канониссе Молитву с бонусом +10, используя показатель Common Lore (Imperial Creed) Канониссы.",
        "Вера",
        [
          "fel",
          "social"
        ]
      ],
      [
        "Lead the Righteous / Веди Праведных",
        3,
        "Inf 45, WS 45 или BS 45",
        "Один раз за бой за полное действие и 1 Очко Судьбы Канонисса поднимает клинок и оглашает боевую клятву: до начала её следующего Хода все союзные Сёстры в её Командном Присутствии автоматически проходят тесты Подавления и могут один раз перебросить проваленный тест попадания (WS или BS), соблюдая правило одного переброса на тест.",
        "Доблесть",
        [
          "fel",
          "offence"
        ]
      ]
    ]
  },
  {
    "name": "Целестинка",
    "god": "",
    "race": "Человек (только женщины)",
    "group": "Святые и Покаянные",
    "req": "раса — человек (только женщины); архетип Сестра Битвы; BS 45, WS 40, W 45; Трейт True Faith (глава VI) и минимум 2 изученных Чуда Веры.; 2500 xp",
    "lore": "Прошедшая десятки боёв Сестра Битвы переходит в Целестинский строй, чтобы стоять у плеча Канониссы, Инквизитора или Благословлённого. Воительница Сакресанты принимает смертельные удары на щит и доспех, обрывает натиск врага в шаге от охраняемой святыни и тут же карает каждого, кто поднял оружие на её Подопечного.",
    "become": "Канонисса или Прецепторисса Ордена лично производит Сестру Битвы в Целестинки после подвига стойкости или спасения командующей на глазах сестёр. При посвящении воительница приносит торжественный Обет Опеки и получает освящённый клинок и шлем Ордена.",
    "charBonus": "+3 WS, +3 BS, +3 W",
    "freeTalents": "Bodyguard (корбук, стр. 65), Fearless (корбук, стр. 93), Hatred (Ведьмы)",
    "gear": "Силовая Броня Саббат (Best.Q, корбук, стр. 233); Power Sword (Good.Q); на выбор — Bolter (Best.Q) для стрелковой гвардии или Bolt Pistol (Good.Q) и Storm Shield для строя Сакресанты (щит-купол 1–65/1, корбук, стр. 216)",
    "traits": [
      [
        "Живой Щит Обета / Sworn Ward",
        "Перед началом схватки или в начале первого Раунда Целестинка называет 1 согласного союзника своим Подопечным. Сменить Подопечного в бою можно за Полудействие, только если прежний погиб.\n• 1 раз за Раунд без траты Реакции Целестинка может защитить Подопечного, применив Талант Bodyguard (корбук, стр. 65) либо перехватив попадание на себя по правилам Трейта Fanatic (корбук, стр. 108: сместившись на расстояние до ½ SPD, чтобы встать на пути удара после бросков Избегания Подопечного, но до броска урона). Принимая удар телом вместо Подопечного, Целестинка получает +2 AP во всех локациях до конца этой атаки.\n• Если Целестинка окончательно погибает, отказавшись от спасения и приняв смертельный удар ради защиты Подопечного, её гибель автоматически выполняет условие сознательной жертвы для Мученичества (глава I)."
      ],
      [
        "Карающая Длань / Vengeance of the Martyr",
        "• Тот, кто ударил Подопечного Целестинки, подписывает себе приговор.\n• Всякий раз, когда противник наносит урон Подопечному либо вынуждает Целестинку перехватить атаку через Живой Щит Обета, этот враг объявляется Клеймённым Обидчиком до конца следующего Хода Целестинки. Против Клеймённого Обидчика Целестинка получает +10 к проверкам атак и игнорирует штрафы трудного ландшафта при сближении с ним. 1 раз за Раунд, если её Реакция ещё не потрачена, Целестинка может немедленно потратить её на 1 Обычную Рукопашную Атаку или 1 Одиночный Выстрел из пистолета либо болтера по Клеймённому Обидчику в пределах досягаемости."
      ],
      [
        "Вера Целестинки / Celestian’s Conviction",
        "• Верность обету связывает телохранительницу и того, кого она хранит.\n• 1 раз за сцену Целестинка может сотворить изученное ею Чудо Веры I или II Круга без траты Очка Веры или Очка Судьбы (засчитывается в общий предел — не более 1 бесплатного Чуда на персонажа за сцену, глава VI). Если в момент активации этого Чуда типа Изменение (W.b) Подопечный находится в пределах 5 метров, он включается в число целей Чуда дополнительно, сверх обычного предела W.b."
      ]
    ],
    "talents": [
      [
        "Unquestioning Duty / Беспрекословный Долг",
        1,
        "Нет",
        "Пока Подопечный находится в 5 метрах от Целестинки, она обладает полным иммунитетом к Подавлению и Отбрасыванию (Knockback), а противники не получают бонус к атакам за численное превосходство (Ganging Up) против неё и Подопечного.",
        "Стойкость",
        [
          "wp",
          "defence"
        ]
      ],
      [
        "Sacresant Aegis / Эгида Сакресанты",
        2,
        "Weapon Training (Primary)",
        "Любой Storm Shield (корбук, стр. 216) или Boarding Shield (корбук, стр. 215) в её руках освящается обетом Ордена: приобретает свойство Sanctified, получает +10 к рейтингу защитного поля против атак демонов и Варп-оружия (максимум 1–75) и позволяет Целестинке Парировать стрелковые атаки по Подопечному через Bodyguard (корбук, стр. 65) в зоне досягаемости без Таланта Deflect Shot.",
        "Вера",
        [
          "ws",
          "defence"
        ]
      ],
      [
        "Living Wall / Живая Стена",
        2,
        "Bodyguard",
        "Пока Целестинка держит строй рядом с союзниками, её Подопечный и другие союзные Целестинки в радиусе 3 метров получают +10 к тестам Избегания (Dodge и Parry). Бонус не складывается от нескольких Целестинок.",
        "Стойкость",
        [
          "ag",
          "defence"
        ]
      ],
      [
        "Geminae Superia / Геминэ Супериа",
        2,
        "Inf 30",
        "Когда её Подопечным выбран Благословлённый или Живой Святой, Целестинка получает +10 к Избеганию, а вокруг неё самой действует зона Ореола Святости Подопечного (эффекты двух Ореолов не складываются). Кроме того, 1 раз за бой за трату 1 Очка Судьбы она может перехватить смертельную атаку по Подопечному, преодолев дистанцию до SPD × 2 метров.",
        "Вера",
        [
          "wp",
          "social"
        ]
      ],
      [
        "Hand of the Canoness / Рука Канониссы",
        3,
        "Inf 35",
        "Преданность Целестинки укрепляет волю тех, кого она хранит. 1 раз за Раунд за Свободное действие Целестинка может потратить собственное Очко Судьбы на бросок или спасение Подопечного либо собственное Очко Веры — строго на активацию Чуда Веры Подопечным или другой союзной Сестрой в пределах W.b × 3 м. Чудо Веры, сотворённое за счёт переданного Очка Судьбы или Очка Веры, не запускает эффекты восстановления Очков Судьбы у союзников (включая способность ступени Беатифицированного, глава VII).",
        "Чистота",
        [
          "fel",
          "social"
        ]
      ]
    ]
  },
  {
    "name": "Репентия",
    "god": "",
    "race": "Человек (только женщины)",
    "group": "Святые и Покаянные",
    "req": "раса — человек (только женщины); архетип Сестра Битвы или Госпитальер; нарративно — тяжкое Прегрешение или судебный приговор Конклава Ордена Сороритас.; 1500 xp",
    "lore": "Сестра, совершившая тяжкое прегрешение или нарушившая обет, сама срывает силовую броню и уходит в передовую колонну кающихся. Вооружённая одним двуручным Эвисцератором, она бросается в самую гущу вражеского строя: чем ближе гибель, тем яростнее рвёт плоть цепной клинок, пока кровь не смоет вину.",
    "become": "Сестру публично лишают прежнего имени, силовой брони и знаков отличия, опоясывают пергаментами покаяния и направляют в подразделение Репентий под присмотр Мистрессы Репентии.",
    "charBonus": "+5 S, +5 WS, −5 F",
    "freeTalents": "Frenzy (корбук, стр. 77), Berserk Charge (корбук, стр. 77), Die Hard (корбук, стр. 67), Weapon Training (Chain) (если ещё не изучен), Melee Training (Меч) (корбук, стр. 86)",
    "freeTraits": "Unnatural T (+1), Zealot (глава IV)",
    "costOfPath": "Цена Пути (Отречение от лат): до полного искупления вины Репентия не имеет права носить какую-либо броню (AP 0 от доспехов)",
    "gear": "Eviscerator (Good.Q, корбук, стр. 209: 2р [Бл], Rng 3–6, 2d10+2 R, Pen 6, Imprecise, Power Field, Mighty, Tearing), лохмотья покаяния и обетные свитки",
    "traits": [
      [
        "Жажда Искупления / Thirst for Absolution",
        "• Боль заглушает страх, а близость гибели разжигает боевую ярость бездоспешной воительницы. Пока Репентия не носит броню (AP 0 от доспехов):\n• Она обладает полным иммунитетом к Подавлению и Шоку и получает +1 к SPD. Когда её текущие Раны опускаются ниже половины максимума, она дополнительно получает +2 к Unnatural S и +1 к Unnatural T. В том же состоянии 1 раз за бой при получении Критического Повреждения она может пройти тест W+0 и при успехе игнорировать 1 Критический Эффект (кроме мгновенной смерти и потери конечности) до конца боя."
      ],
      [
        "Разгон Эвисцератора / Momentum of the Penitent",
        "• Тяжёлый двуручный цепной меч в руках Репентии срывает плоть и броню, набирая чудовищную инерцию от её ярости и полученных ран.\n• При проведении Натиска (Charge) или Полной Атаки (All Out Attack) двуручным цепным оружием (Eviscerator или аналогичным) оружие Репентии игнорирует свойство Imprecise. Если в текущем Раунде до начала своего удара (либо с конца своего прошлого Хода) Репентия получила непоглощённый урон, её следующая успешная рукопашная атака получает +1 дополнительный Успех строго для правила замены куба урона (корбук, стр. 34)."
      ],
      [
        "Смертью Искуплённая / Redeemed in Death",
        "• Из колонны кающихся ведут лишь две дороги — гибель с оружием в руках или чудо выживания.\n• Если Репентия окончательно погибает в бою, не отступив от врага и отказавшись от спасения, её имя возвращается в скрижали Ордена, а её гибель автомати-\n• чески выполняет условие сознательной жертвы для Мученичества (глава I). Выжив в 3 тяжёлых сражениях (или в 2 — под надзором Мистрессы Репентии с соответствующим талантом) и получив прощение Канониссы, она восстанавливается в правах Ордена: вновь получает право носить броню и сохраняет изученные Таланты и базовый Unnatural T (+1), но все боевые бонусы Жажды Искупления перестают действовать, как только на ней надета броня."
      ]
    ],
    "talents": [
      [
        "Penitent’s Endurance / Выносливость Покаяния",
        1,
        "Нет",
        "Репентия игнорирует штрафы от первых 2 уровней Усталости (порог потери сознания при Усталости > T.b сохраняется) и получает +10 ко всем тестам против Кровотечения.",
        "Стойкость",
        [
          "t",
          "defence"
        ]
      ],
      [
        "Pain is Prayer / Боль — Молитва",
        2,
        "Нет",
        "Каждое вражеское попадание, нанёсшее ей непоглощённый урон, накапливает +1 Dmg к её следующей рукопашной атаке (максимум +5 Dmg; бонус сбрасывается после следующего успешного удара).",
        "Стойкость",
        [
          "t",
          "offence"
        ]
      ],
      [
        "Sweeping Penance / Размашистое Покаяние",
        2,
        "WS 45, Melee Training (Меч)",
        "При совершении Натиска или Полной Атаки двуручным цепным оружием Репентия может провести широкий круговой взмах со штрафом −10 WS и ценой 1 уровня Усталости: удар поражает сразу до 2 смежных врагов в базовом контакте (каждый бросает на Избегание отдельно, урон считается по основному броску) либо наносит +1 дополнительное попадание при атаке по Орде.",
        "Доблесть",
        [
          "ws",
          "offence"
        ]
      ],
      [
        "Sanguine Penance / Кровавое Искупление",
        2,
        "Нет",
        "Лично убив в рукопашном бою серьёзного еретика, мутанта или демона (уровень угрозы не ниже равного или Элиту), Репентия смывает 1 пункт своей Порчи (не более 3 пунктов за сессию). Соблюдаются общие правила Очищения (глава VII): снятие 1 пункта Порчи от Провала требует 2 таких убийств, а очищение боем не опускает Порчу ниже 10.",
        "Вера",
        [
          "wp",
          "defence"
        ]
      ],
      [
        "Sanctified by Pain / Освящённая Болью",
        3,
        "W 40",
        "Пока Репентия находится в Отрицательных Ранах, лезвие её цепного оружия вспыхивает праведным светом: атаки им получают свойство Sanctified и +2 Dmg, а сама она не теряет сознания от Отрицательных Ран до конца боя (смерть от критических эффектов наступает по обычным правилам).",
        "Вера",
        [
          "wp",
          "offence"
        ]
      ]
    ]
  },
  {
    "name": "Благословлённый",
    "god": "",
    "race": "Любая имперская",
    "group": "Святые и Покаянные",
    "req": "раса — любая имперская (кроме Парии; Трейт Затупленный также исключён); Добродетель — любая (обычно Вера; с согласия ГМа избранником Трона может стать носитель любой из пяти Добродетелей, что определяет дальнейшую Святую Мощь при Возвышении, глава VII); Трейт True Faith (глава VI) и минимум 3 изученных Чуда Веры; Inf 30; Cor не выше 10.; 3000 xp",
    "lore": "Смертный, через которого проговорила воля Золотого Трона, и предтеча Живого Святого (глава VII). Пока его душа остаётся чистой, само его присутствие обжигает демонов и врачует раны верных, но путь к Беатификации не прощает слабости: малейшее падение во тьму обрывает дарованную благодать, а следом идут дознаватели Конклава.",
    "become": "Неоспоримое Чудо происходит на глазах множества свидетелей — в решающем сражении, при осаде собора или пробое поля Геллера — и молва разносится по сектору. Экклезиархия и Инквизиция открывают дознание, проверяя избранника на ересь и чистоту помыслов; лишь выдержав проверку, он вступает на путь Беатификации.",
    "charBonus": "+5 W, +5 F",
    "freeTalents": "Radiant Presence (корбук, стр. 89)",
    "freeTraits": "Blessed (глава IV: +1 к максимуму Очков Судьбы, иммунитет к Демонической Одержимости при Cor < 40)",
    "costOfPath": "Цена Святости (Испытание Трона): избранник навсегда оказывается под пристальным надзором Экклезиархии и Инквизиции. Если его Порча поднимается до Cor 11+, все Особенности этого архетипа (кроме отслеживания отката по Пути к Беатификации) немедленно замораживаются, пока он не очистится до Cor ≤ 10.",
    "traits": [
      [
        "Ореол Святости / Halo of Sanctity",
        "• Невидимое сияние Трона окружает праведника, укрепляя верных и обжигая тварей Варпа.\n• Все союзники в радиусе W.b × 3 метров (а также подчинённые в его Командном Присутствии, если он командует) получают +10 к тестам против Страха, Демонической Одержимости и Порчи. Все демоны, одержимые и псайкеры с Cor 20+ в той же области получают штраф −10 ко всем тестам (штраф не складывается с другими Ореолами Святости)."
      ],
      [
        "Путь к Беатификации / Path to Beatification",
        "• Избранник официально вступает на дорогу церковного прославления (глава VII), открывающую доступ к ступеням Почитаемого, Беатифицированного и Возвышению в Живого Святого.\n• 1 раз за игровую сессию (вплоть до порога Inf 75), сотворив Чудо Веры при свидетелях в реальной смер-\n• тельной угрозе, переломившее исход схватки или спасшее жизни верных, Благословлённый получает +1 Inf. Творение Чудес вне реальной опасности Влияния не приносит. Каждое Прегрешение (глава I) налагает на него дополнительную потерю −2 Inf, а тяжкое Прегрешение откатывает ступень Беатификации (глава VII)."
      ],
      [
        "Прикосновение Благодати / Vessel of Grace",
        "Благословлённый направляет свои Очки Веры (из пула True Faith, глава VI) в прямую милость Трона — целительную и изгоняющую.\n• Возложение Рук: за Полное действие и 1 Очко Веры касанием союзника исцеляет 1d10 + W.b Ран и немедленно останавливает любое обычное Кровотечение. Слово Изгнания: за Полудействие и 1 Очко Веры обращается к одному демону или одержимому в радиусе W.b × 5 метров в прямой видимости и проводит Встречный тест W+0 против W+0 цели. При победе цель получает 1d10 + W.b E (Sanctified) непоглощаемого урона и либо вынуждена отступить на SPD метров прочь, либо немедленно проходит тест Warp Instability."
      ]
    ],
    "talents": [
      [
        "Hands of Healing / Целящие Руки",
        2,
        "Чудо Веры «Милость Императора»",
        "Чудо Веры «Милость Императора» (глава VI) восстанавливает целям дополнительно +W.b Ран, а применение Возложения Рук дополнительно снимает 1 уровень Усталости или прекращает действие одного обычного Яда или Болезни.",
        "Вера",
        [
          "wp",
          "defence"
        ]
      ],
      [
        "Aura of Purity / Аура Чистоты",
        2,
        "Cor ≤ 10",
        "Союзники, находящиеся внутри его Ореола Святости, получают вдвое меньше очков Порчи (округление вниз, минимум 1; не действует на Порчу от Провала) от Страха, присутствия демонов, Феноменов и Прорывов Варпа.",
        "Вера",
        [
          "wp",
          "defence"
        ]
      ],
      [
        "Pilgrim Host / Пилигримы",
        2,
        "Inf 35 (бесплатно на ступени «Почитаемый», глава VII)",
        "За Благословлённым следует преданная паства пилигримов — Миньон-Орда Магнитуды 15 с Трейтом Fanatic (корбук, стр. 108). Пилигримы — не наёмники: они не участвуют в скрытных проникновениях и орбитальных абордажах без транспорта, а умышленная отправка паствы на верную гибель без святой необходимости считается тяжким Прегрешением.",
        "Вера",
        [
          "fel",
          "social"
        ]
      ],
      [
        "Martyr’s Shroud / Саван Мученика",
        3,
        "Inf 50, Cor ≤ 5",
        "1 раз за сюжетную арку, когда Благословлённый прибегает к Чудесному Спасению (глава I), провидение оберегает его имя: он не теряет Влияние (0 потерь Inf вместо 1d10+10). Положенные 1d10 очков Безумия начисляются как обычно.",
        "Вера",
        [
          "wp",
          "defence"
        ]
      ],
      [
        "Prophetic Dreams / Пророческие Сны",
        3,
        "Inf 40",
        "1 раз за игровую сессию после глубокого сна или часа молитвенного бдения Мастер даёт правдивый ответ («да», «нет» или краткое символическое видение) на один конкретный вопрос персонажа о грядущих событиях или скрытой угрозе; ответ никогда не бывает ложным, но может быть неполным.\nКонклав Ордосов и тени Официо Ассасинорум",
        "Прозрение",
        [
          "per",
          "psyker"
        ]
      ]
    ]
  },
  {
    "name": "Дознаватель",
    "god": "",
    "race": "Человек",
    "group": "Инквизиция",
    "req": "раса — человек; архетип Аколит Инквизиции (глава II) или Inf 25; I 35, P 35, W 35; Scrutiny+10, Interrogate+0, Forbidden Lore (любой 1)+0; нарративно — действующий Покровитель-Инквизитор, принявший персонажа в прямое подчинение.; 1500 xp",
    "lore": "Полевой ученик и правая рука Инквизитора, которому доверена тень чужой власти. Он ещё не носит Розетту, но уже ведёт самостоятельные расследования, держит конспиративную ячейку и ломает подозреваемых на допросах, зная, что каждый неверный шаг ударит по репутации Наставника — а через него и по собственной шее.",
    "become": "Инквизитор переводит проявившего себя оперативника из рядовых аколитов в ранг Дознавателя, вручает ему номерную Инсигнию Ордоса, личный канал шифрованной связи и закрытое дело, с которым ученику предстоит справиться самостоятельно. С этого дня Дознаватель становится законным кандидатом на будущую Розетту — и первой мишенью для врагов своего Наставника.",
    "charBonus": "+3 P, +3 I, +3 W",
    "freeTalents": "Peer (Inquisition) (корбук, стр. 91; если уже изучен — любой Талант Ур. 1 со Склонностью Soc, требованиям которого персонаж отвечает), Air of Authority (корбук, стр. 89; если уже изучен — любой Талант Ур. 1 со Склонностью F или Soc, требованиям которого персонаж отвечает)",
    "costOfPath": "Цена Доверия (Подотчётность Наставнику): Дознаватель отвечает перед своим Инквизитором за каждое слово, сказанное от его имени. Умышленное злоупотребление полномочиями Наставника в личных целях, сокрытие улик или провал, скомпрометировавший Ордос, наказывается Прегрешением (глава I) и может привести к отзыву Инсигнии.",
    "gear": "Инсигния Ордоса (глава VIII: +10 к Реквизиции и Давлению на имперцев с меньшим Inf внутри вертикали Ордоса, −10 Charm с гражданскими); на выбор — Bolt Pistol (Good.Q, корбук, стр. 165, 177: +1 к Надёжности) или Hotshot Pistol (корбук, стр. 175); на выбор — Investigator Kit (корбук, стр. 257) или Torture Tools (корбук, стр. 258)",
    "traits": [
      [
        "Голос Мастера / Voice of the Master",
        "• Дознаватель выступает уполномоченным представителем своего Наставника, подкрепляя собственные требования весом чужого имени.\n• Поручение Наставника: при проведении теста Давления (1 раз за сцену) или Реквизиции (1 раз за сессию) (корбук, стр. 438; глава I) против имперских властей Дознаватель может сослаться на прямое поручение Наставника: он использует значение min(Inf Наставника, свой Inf + 15) вместо собственного Inf (в том числе для проверки условия «цель имеет более низкий Inf» при Давлении) и игнорирует штраф −20 за обращение вне своей вертикали власти. Эффект не действует на других Инквизиторов, Кустодиев и Магистров Орденов Астартес и не складывается с бонусами Глаз Ордоса (глава II) и Инсигнии Ордоса (глава VIII) на тот же тест. При провале на 3+ Провала либо при вскрывшемся блефе без реального мандата цель\n• вправе направить запрос в Конклав, что грозит Дознавателю Прегрешением (глава I). Канал Доклада (1 раз за сессию): в небоевой сцене, имея доступ к воксу, астропату или конспиративному тайнику, Дознаватель может отправить зашифрованный рапорт Наставнику и получить одну оперативную услугу Ордоса: проверку закрытого досье (один тест Common, Scholastic или Forbidden Lore по теме дела с целевым значением 60), санкцию на проход на охраняемый имперский объект либо временную выдачу одного предмета снаряжения редкости до R 2 (предмет подлежит возврату по окончании операции)."
      ],
      [
        "Полевое Дознание / Field Interrogation",
        "У Дознавателя редко есть целые сутки и стационарная пыточная камера — ему нужно выбить правду в подвале, трюме или до прихода подкрепления культа.\n• Экспресс-допрос: вне боя Дознаватель может провести ускоренный допрос (корбук, стр. 59) за 10 минут вместо W.b часов, совершив Встречный тест Interrogate (W)+0 против W+0 пленника (+10 при наличии вещественной улики или компромата). При победе он получает 1 правдивый ответ за каждые 2 Успеха (минимум 1, максимум 3). В отличие от стандартных пыток (корбук, стр. 59), даже при 3+ Провалах Экспресс-допрос не наносит 1d10 непоглощаемого R урона (допрашиваемый лишь замыкается); проводить Экспресс-допрос можно не чаще 1 раза в 24 часа на одного пленника (любой провал закрывает этого пленника для повторного Экспресс-допроса на сутки, оставляя только стандартные многочасовые пытки или индоктринацию по корбуку, стр. 59). Очная Ставка (1 раз за сцену): в социальной сцене или бою за Полудействие Дознаватель предъявляет улику или бросает резкое обвинение одной цели, слышащей и понимающей его — Встречный тест Scrutiny (P)+0 или Interrogate (W)+0 против Deceive (F)+0 или W+0 цели. При успехе цель теряет самообладание и получает −10 к тестам Deceive, Charm и W против Дознавателя и его отряда до конца сцены, а при 3+ Успехах совершает явную оговорку, взгляд или непроизвольный жест, выдающий скрытый факт (на усмотрение Мастера)."
      ],
      [
        "Шифр и Оперативная Сеть / Cipher & Dossier",
        "Дознаватель обучен вести закрытые дела Инквизиции без утечек и поддерживать собственную конспиративную базу.\n• Тематический навык Forbidden Lore Ордоса его Наставника (например, Heresy, Xenos, Daemons или профильное знание Малого Ордоса) считается для него дружественным, а время, требуемое на длительные тесты Исследования (корбук, стр. 469), анализа шифров и архивных поисков по расследуемому делу, сокращается вдвое. Дознаватель бесплатно поддерживает 1 конспиративную ячейку по правилам Таланта Cover Up (корбук, стр. 91), эквивалентную вложению 2 Inf (средние\n• характеристики агентов 30, локальная Реквизиция до R 1, укрытие и сбор слухов), не тратя собственный Inf. В случае раскрытия или гибели ячейки новую можно развернуть между миссиями за 1 сюжетную паузу и успешный тест Inquiry+0."
      ]
    ],
    "talents": [
      [
        "Case File / Досье Ордоса",
        1,
        "Нет",
        "При успешном тесте Исследования (корбук, стр. 469), Inquiry или Forbidden Lore, связанном с расследованием ереси, ксеносов или демонов, Дознаватель получает +1 дополнительный Успех (а при использовании Investigator Kit или архивных материалов Ордоса — +2 дополнительных Успеха; не применяется к боевым и магическим тестам).",
        "Прозрение",
        [
          "int",
          "knowledge"
        ]
      ],
      [
        "Borrowed Mandate / Заёмный Мандат",
        1,
        "Нет",
        "Пока Дознаватель действует по поручению своего Наставника и носит Инсигнию Ордоса, он получает +10 к Scrutiny и Interrogate против фигурантов дела, а также +10 к тестам против Deceive со стороны имперских чиновников и свидетелей.",
        "Прозрение",
        [
          "per",
          "social"
        ]
      ],
      [
        "Acolyte Cell / Ячейка Аколитов",
        2,
        "F 35 или Inf 30",
        "Под началом Дознавателя служит оперативная пара — до 2 Низших Миньонов-людей (корбук, стр. 111–113: связной, боевик, техник, писец и т. п.), не требующих покупки отдельных Талантов Minion и не занимающих слоты обычного лимита F.b, пока персонаж остаётся Дознавателем. Одного из них можно улучшить до Обычного Миньона-человека (корбук, стр. 111) за фиксированную доплату 250 XP при выполнении облегчённых требований Inf 30, F 40, Command+0 (вместо F 45, Command+10). При гибели или выбывании аколита замену можно нанять между миссиями по правилам корбука (стр. 113) с одобрения Наставника. При возвышении в Инквизитора оперативная пара сохраняется, но засчитывается внутрь общего лимита его свиты (Inf.b при наличии Inquisitorial Retinue, иначе F.b).",
        "Чистота",
        [
          "fel",
          "social"
        ]
      ],
      [
        "Master’s Shadow / Тень Мастера",
        2,
        "Inf 30",
        "Усиливает Канал Доклада (Голос Мастера): 1 раз за сессию за трату 1 Очка Судьбы Дознаватель может запросить экстренное вмешательство ресурсов Наставника — временное выделение специалиста-агента на сцену, расшифровку критически важных сведений либо выдачу одного предмета снаряжения редкости до R 3 на время операции (на усмотрение ГМа, с учётом доступности связи в системе).",
        "Прозрение",
        [
          "int",
          "social"
        ]
      ],
      [
        "Rite of Ascension / Обряд Восхождения",
        3,
        "Inf 35",
        "Базовая цена Элитного Архетипа Инквизитор снижается на 500 XP (до 2500 XP), а прямой карьерный шаг Дознаватель → Инквизитор не увеличивает счётчик Элитных Архетипов k для правила удвоения 2^(k−1) (корбук, стр. 114) при покупке Инквизитора (если Дознаватель был 1-й элиткой при k = 1, Инквизитор стоит ровно 2500 XP; если 2-й при k = 2 — 2500 × 2 = 5000 XP; при покупке любых иных последующих Элитных Архетипов оба архетипа учитываются в счётчике обычным порядком). Кроме того, завершив 3 крупных расследования, Дознаватель вправе подать прошение в Конклав без поручительства прежнего Наставника.",
        "Вера",
        [
          "wp",
          "social"
        ]
      ]
    ]
  },
  {
    "name": "Инквизитор",
    "god": "",
    "race": "Человек (иная имперская — с разрешения ГМа)",
    "group": "Инквизиция",
    "req": "раса — человек (иная имперская раса — только с прямого разрешения ГМа); архетип Дознаватель или Inf 40; W 45, P 40, I 40; Scrutiny+20, Interrogate+10, Forbidden Lore (любые 2)+10; нарративно — признание Конклава сектора (поручительство действующего Инквизитора либо самостоятельное представление по Rite of Ascension).; 3000 xp",
    "lore": "Носитель Инквизиторской Розетты — высший судья, контрразведчик и палач Империума, отвечающий только перед Золотым Троном и судом равных в Конклаве. Его печать способна опечатать шпиль улья, призвать карательный крейсер и сместить планетарного губернатора — пока сам Инквизитор способен отстоять своё решение мечом, расчётом и весом среди соперников своего Ордоса.",
    "become": "Инквизитор-наставник (или сам кандидат, доказавший состоятельность в череде дел) предстаёт перед закрытым Конклавом сектора. Если ни один из присутствующих Инквизиторов не выдвигает доказательного обвинения в ереси или некомпетентности, а минимум один полноправный Инквизитор подтверждает достоинство претендента, кандидату вручают Инквизиторскую Розетту с криптографической печатью Ордоса.",
    "charBonus": "+5 W, +5 P, +3 F",
    "freeTalents": "Paranoia (корбук, стр. 62; если уже изучен — любой Талант Ур. 2 со Склонностью P или FC, требованиям которого персонаж отвечает), Unshakeable Will (корбук, стр. 93; если уже изучен — любой Талант Ур. 2 со Склонностью W или Def), Cover Up (корбук, стр. 91; если уже изучен — любой Талант Ур. 1 со Склонностью I, Knw или Soc, требованиям которого персонаж отвечает)",
    "costOfPath": "Цена Мандата (Суд Конклава): Розетта не делает Инквизитора безнаказанным. Утрата или передача собственной Розетты чужаку — тяжкое Прегрешение (глава I, −1d10 Inf), а каждое крупное решение (казнь губернатора, мобилизация армии, радикальные опыты) становится поводом для интриг соперников в Конклаве.",
    "gear": "Инквизиторская Розетта (глава VIII, R †); на выбор — Bolt Pistol (Best.Q, корбук, стр. 165, 177: +2 к Надёжности) или Inferno Pistol (корбук, стр. 181); на выбор — Power Sword (Good.Q, корбук, стр. 165, 211: 1р [2р, Об], Меч, Rng 2–4, 1d10+5 E, Pen 5, Power Field, Bl 1, +5 к тестам с оружием) или Null Rod (корбук, стр. 256, R 4); на выбор — Tempestus Carapace (Best.Q, корбук, стр. 165, 229: AP 7/8/7/7, Max.A 50), Arbites Carapace (Best.Q, корбук, стр. 165, 229: AP 7/7/7/7, Max.A 50) или Light Power Armour (корбук, стр. 233: AP 7/8/7/7, S +10, без увеличения Размера)",
    "traits": [
      [
        "Инквизиторская Розетта / The Inquisitorial Rosette",
        "• Предъявление криптографически заверенной Розетты ломает бюрократические барьеры Империума. Все эффекты действуют, только пока Розетта физически при Инквизиторе и он выступает открыто.\n• Непререкаемая юрисдикция: Инквизитор применяет Давление (корбук, стр. 438; глава I) против любого подданного Империума с более низким Inf вне любой вертикали власти без штрафа −20 и с бонусом +10 (исключение — другие Инквизиторы, Адептус Кустодес и Магистры Орденов Астартес, с которыми общение идёт на равных). Тесты Реквизиции имперского снаряжения, транспорта и архивов получают +20. Отказ — Ересь: имперец с более низким Inf, открыто отказавшийся подчиниться подтверждённой Розетте, по имперскому праву совершает измену, и Инквизитор вправе арестовать или казнить его на месте (однако убийство высокопоставленного сановника без доказательств неминуемо вызовет расследование Конклава). Право Изъятия и Прикомандирования (1 раз за сцену): предъявив Розетту, Инквизитор может либо опечатать и изъять имперский объект, груз или архив, принадлежащий имперцу с более низким Inf (при равном или более высоком Inf владельца требуется встречный тест Inf+0 или санкция Конклава), либо тестом Давления — а с Талантом Unquestioned Authority (глава IV) без теста, если Inf командира или владельца ниже Inf Инквизитора на 20 и более и цель не принадлежит к суверенным ветвям вроде Астартес, Кустодиев или Механикус — на 1 сцену или операцию прикомандировать местное имперское подразделение (отряд СПО или Арбитрес, патрульный челнок, расчёт гвардейцев — состав определяет ГМ по обстановке). Одновременно под прикомандированием может находиться не более 1 подразделения; прикомандирование нового немедленно отпускает прежнее на его пост."
      ],
      [
        "Призвание Ордоса / Mandate of the Ordo",
        "• При Становлении Инквизитор выбирает один Великий Ордос либо один Малый Ордос (глава VIII). Если персонаж уже принадлежал к Малому Ордосу на этапе Аколита или Дознавателя, он вправе перейти в Великий Ордос\nлибо остаться в своём Малом Ордосе. Если выбранный Ордос выдаёт уже имеющуюся у персонажа специализацию Таланта Hatred (корбук, стр. 77), взамен берётся иная специализация Hatred либо любой Талант Ур. 2 со Склонностью Off, требованиям которого персонаж отвечает.\n• Ордо Еретикус: получает Hatred (Еретики) и Hatred (Ведьмы); получает Forbidden Lore (Heresy)+0 или повышает его на +1 ступень (максимум +30; если уже +30, то +10 к тестам этого навыка); получает +20 к Interrogate против еретиков и ведьм, а также +10 к тестам сопротивления психосилам (включая встречные тесты W) несанкционированных и еретических псайкеров. Ордо Ксенос: получает Hatred (Ксеносы); получает Forbidden Lore (Xenos)+0 или повышает его на +1 ступень (максимум +30; иначе +10 к тестам); все специализации Таланта Exotic Weapon Training для ксено-оружия (Ex(Splinter), Ex(Shuriken), Ex(Pulse), Ex(Digital) и индивидуальное ксено-оружие Exotic, корбук, стр. 86, 197) становятся для него дружественными; штраф за использование незнакомого ксено-оружия без нужного Таланта снижается с −20 до −10, а тесты Tech-Use и Lore на опознание ксеноартефактов получают +10. Ордо Маллеус: получает Hatred (Демоны); получает Forbidden Lore (Daemons)+0 или повышает его на +1 ступень (максимум +30; иначе +10 к тестам); получает +20 к тестам против Страха, вызванного демонами и Варп-сущностями; может заменять Scholastic Lore (Imperial Creed) и Scholastic Lore (Occult) в требованиях и проверках Ритуалов Экзорцизма и Изгнания (корбук, стр. 403–404; глава VI) на Forbidden Lore (Daemons) — бросок от I по колонке модификаторов Occult либо, при вере в божественность Императора, бросок Forbidden Lore (Daemons) (W) или чистого W по колонке Imperial Creed, как при True Faith (глава VI). Ступени Forbidden Lore (Daemons) сверх +0 сокращают время ритуала обычным порядком, но для Великого Изгнания по-прежнему требуются Запись (4), Истинное Имя демона и ступень +30 в Forbidden Lore (Daemons) либо Scholastic Lore (Imperial Creed/Occult). Инквизитор может проводить эти ритуалы без обязательного символического фокуса (при наличии фокуса получает бонус по его качеству) и с бонусом +10 (складывается с Талантом Exorcist, глава IV, в пределах общего потолка внешних бонусов +30 из главы VI). Малый Ордос (глава VIII — Хронос, Сикариус, Машинум, Сепультурум, Милитум): Инквизитор получает полные базовые эффекты выбранного Малого Ордоса (для Ордо Милитум снятие штрафа вне вертикали заменяется на +10 к Command и к тестам Реквизиции в структурах Астра Милитарум и Имперского Флота), а также статусное инквизиторское усиление, выдаваемое каждому Инквизитору Малого Ордоса независимо от того, вступил ли он в этот Ордос ранее или при Становлении: получает +0 или повышает на +1 ступень (максимум +30; если уже +30, то +10 к тестам) один из дружественных навыков своего Малого Ордоса и получает +10 к Scrutiny, Interrogate и Давлению против профильных целей своего Ордоса (соответственно: бюрократов и хроно-\n• манов, внутренних ренегатов Инквизиции, тех-еретиков, чумных культистов или мятежных офицеров армии и флота)."
      ],
      [
        "Теневая Сеть Ордоса / Shadow Conclave",
        "• За плечами Инквизитора стоят официальные гарнизоны, спящие ячейки, осведомители и конспиративные квартиры.\n• При использовании Таланта Cover Up (корбук, стр. 91) Инквизитор может содержать до Inf.b оперативных ячеек уровнем до 3 Inf каждая за счёт фондов Ордоса без необратимой траты собственного Inf (ячейка от Дознавателя включается в этот лимит и сразу повышается до уровня 3 Inf). Эти ячейки засчитываются в условие 5+ ячеек для покупки Таланта Contact Network (корбук, стр. 92), но их развёртывание в новом секторе по-прежнему требует игрового времени и отыгрыша. В случае раскрытия или гибели ячейки новую можно развернуть между миссиями за 1 сюжетную паузу и успешный тест Inquiry+0 (не более 1 ячейки за паузу). Если Inf.b Инквизитора снижается ниже числа его бесплатных ячеек (например, после Чудесного Спасения, глава I), избыточные ячейки замораживаются (не функционируют и не засчитываются для Contact Network) до восстановления Inf.b. Мобилизация Ячейки (1 раз за сессию): на мире, где действует его ячейка, Инквизитор может задействовать её как оперативное прикрытие — получить +20 к одному тесту Inquiry, Stealth или Реквизиции сведений и документов либо организовать конспиративное убежище, смену легенды и эвакуацию отряда от местных сил правопорядка."
      ]
    ],
    "talents": [
      [
        "Fortress of the Mind / Разум-Крепость",
        1,
        "Нет",
        "Инквизитор получает +20 к тестам сопротивления психосилам контроля разума и тестам против Intimidate. Бонус не складывается с Orthoproxy (корбук, стр. 99), Resistance (Psychic Powers) (корбук, стр. 67) и бонусом сопротивления Ордо Еретикус на тот же тест (применяется наибольший; суммарный бонус на тест сопротивления ментальной психосиле вместе со снаряжением, включая Null Rod, корбук, стр. 256, не превышает +40).",
        "Стойкость",
        [
          "wp",
          "defence"
        ]
      ],
      [
        "Inquisitorial Retinue / Свита Инквизитора",
        2,
        "Inf 40 или F 35",
        "Свита Инквизитора объединяет разнородных специалистов — аколитов, сервиторов, кибермастифов: при наличии Миньонов разных групп (Человек, Зверь, Машина) максимальное число Миньонов равно Inf.b вместо наименьшего из F.b, P.b и I.b (корбук, стр. 111). При покупке Талантов Низшего и Обычного имперского Миньона (не Демона) Инквизитор игнорирует требования по Command, Tech-Use и Survival и снижает требования по Inf на 10. Кроме того, 1 Низший Миньон-человек (писец, савант, агент или телохранитель) присоединяется к свите сразу при взятии этого Таланта; и он, и сохранившаяся пара аколитов из Acolyte Cell засчитываются внутрь общего лимита Inf.b.",
        "Прозрение",
        [
          "fel",
          "social"
        ]
      ],
      [
        "Puritan’s Wrath / Гнев Пуританина",
        2,
        "Мировоззрение Пуританин (глава II)",
        "Против профильных целей своего Ордоса (еретики и ведьмы, ксеносы, демоны или враги Малого Ордоса) атаки Инквизитора наносят +2 Dmg, а все тесты против Страха, вызываемого этими целями, проходят с Преимуществом (корбук, стр. 26). При смене мировоззрения на Радикала действие Таланта замораживается.",
        "Доблесть",
        [
          "wp",
          "offence"
        ]
      ],
      [
        "Radical’s Bargain / Сделка Радикала",
        2,
        "Мировоззрение Радикал (глава II)",
        "При ношении Демонического Оружия или артефакта Хаоса (глава VII; корбук, стр. 429) Инквизитор получает +20 к ежедневному тесту W+0 на избежание 1 Порчи; очки Порчи из источников на 1d5 или 1d10 (ритуалы Хаоса, призыв, Прорывы Варпа, Демоническая Одержимость, глава VII; кроме неснимаемой 1 Порчи от Провала за акт Радикала, глава II) уменьшаются вдвое (округление вниз, минимум 1). Кроме того, Инквизитор получает +10 к тестам Демонического Владычества (W) (корбук, стр. 394, 429) на подчинение Демонического Оружия и удержание Демонхоста (корбук, стр. 394, 398). Разоблачение пуританским Конклавом влечёт немедленное объявление Экскомуникат Трайторис.",
        "Прозрение",
        [
          "wp",
          "knowledge"
        ]
      ],
      [
        "Chamber Militant / Палата Милитант",
        3,
        "Inf 50",
        "1 раз за сюжетную арку (не чаще 1 раза за крупный этап кампании) Инквизитор вправе направить официальный запрос в Палату Милитант своего Ордоса: Адепта Сороритас (Еретикус), Караул Смерти (Ксенос) или Серых Рыцарей (Маллеус; либо прикомандированный отряд Сестёр Тишины при совместной операции; для Малых Ордосов — профильное ударное подразделение на усмотрение ГМа). Состав ударной группы, сроки прибытия и оперативные условия определяет ГМ; ложный или корыстный вызов Палаты Милитант — тяжкое Прегрешение (−2d10 Inf) и трибунал Конклава.",
        "Вера",
        [
          "fel",
          "social"
        ]
      ],
      [
        "Declare Exterminatus / Печать Экстерминатуса",
        3,
        "Inf 60",
        "Высшее и самое страшное право Инквизиции: Инквизитор уполномочен подписать Декрет Экстерминатуса и приговорить обречённый мир к орбитальному уничтожению. Исполнение приговора требует наличия боевого флота, циклонных торпед или вирусных бомб (определяет ГМ), а после исполнения Инквизитор обязан предстать перед Экстерминатус-Трибуналом Конклава и доказать, что иной способ спасти сектор отсутствовал.",
        "Вера",
        [
          "wp",
          "social"
        ]
      ]
    ]
  },
  {
    "name": "Крестоносец",
    "god": "",
    "race": "Человек",
    "group": "Свита Инквизитора",
    "req": "раса — человек; WS 45, T 35, W 35; Parry+10; Weapon Training (Primary); нарративно — прохождение аскезы в Доме Клинка и Щита и присяга на службу Инквизитору, прелату Экклезиархии или иному высокопоставленному слуге Трона.; 1500 xp",
    "lore": "Безмолвный аскет Дома Клинка и Щита — ордена воинов-телохранителей Экклезиархии, которых кардиналы и Инквизиторы берут в личную свиту ради одного: чтобы стальной щит и силовой меч всегда стояли между их господином и клинком убийцы. Закованный в тяжёлый панцирь, он держит глухую оборону и навязывает ближнюю дуэль любому прорвавшемуся чудовищу.",
    "become": "После многолетнего обучения в монастыре Дома Клинка и Щита кандидат приносит Обет Молчания и Защиты перед своим Господином (Инквизитором, Кардиналом или командиром свиты). С этой минуты личная воля и амбиции Крестоносца принадлежат служению; умышленное нарушение клятвы, бегство с поля боя при живом Господине или предательство — тяжкое Прегрешение (глава I).",
    "charBonus": "+5 WS, +3 T",
    "freeTalents": "Bodyguard (корбук, стр. 65; если уже изучен — Savior, корбук, стр. 71, либо любой Талант Ур. 1 со Склонностью WS или Def), Counter Attack (корбук, стр. 72; если уже изучен — любой Талант Ур. 2 со Склонностью WS или Def), Melee Training (Меч) (корбук, стр. 86; если уже изучен — иная специализация Melee Training либо любой Талант Ур. 1 со Склонностью WS или Off), Weapon Training (Power) (корбук, стр. 86; если уже изучен — иная специализация Weapon Training либо любой Талант Ур. 1 со Склонностью Off), Hatred (Еретики, Ведьмы или Демоны — один по выбору; корбук, стр. 77; если все три уже изучены — иная специализация Hatred либо Талант Ур. 2 со Склонностью Off)",
    "costOfPath": "Цена Обета (Аскеза Дома): Крестоносец связан уставом сурового послушания — он не владеет личным состоянием, отвергает роскошь и не может действовать против законного приказа своего Господина (за исключением явной ереси, обязывающей обратиться в Конклав или покарать предателя)",
    "gear": "на выбор — Storm Shield (корбук, стр. 215–216: 1р+П, Экю, Rng 0–3, 1d10 E, Pen 0, AP 4, Защита Р1+Т+(Г), Defensive, Power Field, Reinforced, защитное поле 1–65/1) или Scutum Endurant (Good.Q, корбук, стр. 165, 215–216: укреплённый башенный щит, 1р+П, Башенный, Rng 0–3, 1d5 I(Cr), Pen 0, AP 6, Защита Т+Р1+Р2+Н1+Н2+(Г), Defensive, Reinforced, +5 на все тесты со щитом, окно обзора, разъём под винтовку, иммунитет к Flush рядом со стеной или таким же щитом); Power Sword (Good.Q, корбук, стр. 165, 211: 1р [2р, Об], Меч, Rng 2–4, 1d10+5 E, Pen 5, Power Field, Bl 1, +5 на все тесты с оружием); на выбор — Arbites Carapace (Good.Q, корбук, стр. 165, 229: AP 6/6/6/6, Max.A 50, Conductive, Hard, Heavy, Sealed, +1 AP от I-урона с передней арки 180°, +10 против сбивания с ног и перемещения, −10 к Избирательным атакам по сочленениям и визорам) или Enforcer Carapace (Best.Q, корбук, стр. 165, 229: AP 7/7/7/7, Max.A 45, Conductive, Hard, Heavy, −10 к Избирательным атакам по сочленениям и визорам и +2 AP в них)",
    "traits": [
      [
        "Щит Дома Клинка / Aegis of the House",
        "По умолчанию Подопечным Крестоносца считается его Господин, которому принесена клятва при Становлении. Если Господин отсутствует в сцене либо поручил охрану другому лицу, перед началом сцены или в начале первого Раунда боя Крестоносец назначает 1 согласного союзника своим Подопечным (сменить Подопечного в бою можно за Полудействие, только если прежний погиб, выведен из строя или покинул поле боя).\n• Прикрытие Подопечного: пока Крестоносец держит ручной щит в руке, его Подопечный (либо иной 1 выбранный союзник, если Подопечный не рядом), находящийся в базовом контакте с фланга или за плечом Крестоносца, получает половину AP щита (округление вверх) во все локации, указанные в поле Защита этого щита (корбук, стр. 40), от атак с переднего и щитового сектора 180°. Если Крестоносец находится в Защитной или Прикрывающей Стойке (корбук, стр. 38): со Storm Shield (корбук, стр. 215–216) защитное поле купола 1–65/1 также прикрывает этого союзника от атак с тех же углов (при Перегрузке купола на 01 щит отключается обычным порядком на 1d5 Раундов; если у Подопечного активен собственный технологический силовой щит вроде Rosarius или Refractor Field, взаимная перегрузка по корбуку, стр. 240 не возникает, но против каждой атаки применяется только один технологический щит с наибольшим рейтингом); с не-силовым башенным щитом (например, Scutum Endurant или Boarding Shield, корбук, стр. 215–216) этот союзник получает полный AP щита вместо половины во все его укрываемые зоны, а также дополнительно +1 AP против стрелковых атак с тех же углов. Заслон против Нечистого: против атак демонов, одержимых и любого оружия со свойством Warp Weapon (корбук, стр. 170) любой ручной щит в руках Крестоносца получает +2 AP, причём и этот бонус, и\n• базовое AP щита сохраняют действие даже против Warp Weapon. Дополнительно против таких атак у Storm Shield рейтинг защитного поля повышается на +5 (до 1–70/1; при складывании с другими эффектами итоговый рейтинг не превышает 1–75), а с не-силовым башенным щитом Крестоносец и его Подопечный в базовом контакте получают ещё +1 AP (итого +3 AP против нечисти и Warp Weapon) и переброс проваленного теста против Отбрасывания (Knockback) и Сбивания с ног."
      ],
      [
        "Школа Клинка и Щита / Stance of Blade and Shield",
        "• Выучка Дома Клинка и Щита обращает оборонительные стойки (корбук, стр. 38) в строгий ритм парирования и ответных ударов.\n• Обученная Защита: пока Крестоносец сражается мечом в связке с ручным щитом, в Защитной Стойке (корбук, стр. 38) его атака мечом требует Полудействие вместо Полного действия (как обычно, без возможности проводить Натиск), а в Прикрывающей Стойке (корбук, стр. 38) бонус врагов к рукопашным атакам по самому Крестоносцу снижается с +20 до +10. Ритм Ответа: когда Крестоносец успешно Парирует щитом рукопашную атаку (включая перехват по Таланту Bodyguard, корбук, стр. 65) и применяет Counter Attack (корбук, стр. 72, 1 раз за Раунд), он выбирает один из двух приёмов: Выпад Клинком: в отступление от ограничения на «это же оружие» (корбук, стр. 72) наносит ответный удар мечом вместо щита без штрафа −10 от Counter Attack (при +0; работает и при успешном Парировании самим мечом); Отжим Щитом: проводит толчок щитом — Встречный тест WS+0 (без штрафа −10 от Defensive) против Athletics (S)+0 или WS+0 нападавшего; при победе противник получает базовый урон щита (с добавлением S.b), а если его Размер ≤ 1 (включая Астартес и Огринов, корбук, стр. 30) — дополнительно отбрасывается на 1 метр прочь от Крестоносца и его Подопечного."
      ],
      [
        "Безмолвное Бдение / Silent Vigil",
        "• Аскетичная дисциплина делает Крестоносца глухим к страху, лести и уловкам врага.\n• Крестоносец получает +10 к тестам Морали, а также к сопротивлению Intimidate, Charm и эффектам, пытающимся заставить его предать или бросить своего Господина. Вызов Стража (1 раз за бой): за Полудействие Крестоносец может совершить стремительный манёвр на расстояние до SPD × 2 метров к своему Подопечному либо навстречу прямой угрозе (противники Размера 0 не получают по нему Свободных Атак за выход из боя на этом рывке) и бросить немой вызов 1 противнику, оказавшемуся в базовом контакте в конце движения. До конца следующего Хода Крестоносца любая\n• попытка этой цели атаковать в ближнем бою кого-либо кроме Крестоносца провоцирует от него 1 Свободную Атаку мечом с бонусом +10 WS (не более 1 раза за Раунд; не суммируется со Свободной Атакой от Прикрывающей Стойки, корбук, стр. 38, на один и тот же удар врага — находясь в Прикрывающей Стойке, Крестоносец совершает одну общую Свободную Атаку мечом с бонусом +10 WS, а не две)."
      ]
    ],
    "talents": [
      [
        "Wall of Iron Faith / Стена Стойкости",
        1,
        "Нет",
        "В Защитной или Прикрывающей Стойке (корбук, стр. 38) Крестоносец получает +10 к Парированию щитом (складывается со свойством Defensive, корбук, стр. 167) и игнорирует штраф −10 свойства Defensive при всех наступательных атаках щитом.",
        "Стойкость",
        [
          "ws",
          "defence"
        ]
      ],
      [
        "Shield Slam / Таранный Удар Щитом",
        1,
        "S 35",
        "Наступательные атаки ручным щитом в свой Ход Крестоносца получают свойство Concussive (1) (корбук, стр. 167) и +1 Pen. Ответный Отжим Щитом (Школа Клинка и Щита) также получает +1 Pen, а при победе на Отжиме с 2+ Успехами противник Размера ≤ 1 (корбук, стр. 30) отбрасывается на 2 метра вместо 1, получает −10 к последующим атакам до конца Раунда, лишается дополнительных атак в этот Ход (если они у него оставались) и не чаще 1 раза за бой подвергается эффекту Concussive (1).",
        "Доблесть",
        [
          "s",
          "offence"
        ]
      ],
      [
        "Oathsworn / Присягнувший",
        2,
        "Нет",
        "Пока Подопечный жив и находится в поле зрения Крестоносца, тот автоматически проходит тесты против Страха рейтинга 1–2 (как обычного, так и сверхъестественного, корбук, стр. 53) и получает +20 к тестам против Страха рейтинга 3+. Кроме того, 1 раз за Раунд при получении состояния Оглушён (Stunned) он может немедленно, без траты действий и Реакции, пройти тест W+0 и при успехе проигнорировать Оглушение.",
        "Стойкость",
        [
          "wp",
          "defence"
        ]
      ],
      [
        "Intercessor’s Step / Шаг Заступника",
        2,
        "Oathsworn",
        "1 раз за бой, когда Подопечный в пределах SPD метров от Крестоносца подвергся успешному попаданию (после броска атаки, но до броска урона), Крестоносец может вне очереди и без траты Реакции преодолеть это расстояние (противники Размера 0 не получают по нему Свободных Атак за выход из боя на этом рывке), встать перед Подопечным и выбрать одно из двух: либо принять попадание на собственный щит и доспех (действует против рукопашных и стрелковых атак, в том числе после проваленного Избегания Подопечного; AP и защитное поле щита работают в полном объёме), либо — если атака рукопашная и Подопечный ещё не совершал Избегания — провести немедленное Парирование щитом по Bodyguard (корбук, стр. 65) вместо Избегания Подопечного.",
        "Вера",
        [
          "ag",
          "defence"
        ]
      ],
      [
        "Blade of Purgation / Клинок Очищения",
        3,
        "WS 55",
        "Меч Крестоносца обращается в орудие экклезиархического суда: против целей своего Таланта Hatred его рукопашные атаки мечом получают +2 Pen и свойство Sanctified (корбук, стр. 170). Если оружие уже имеет свойство Sanctified, оно дополнительно получает +2 Dmg против демонов, одержимых и целей с Cor 30+.",
        "Доблесть",
        [
          "ws",
          "offence"
        ]
      ]
    ]
  },
  {
    "name": "Вольный Торговец",
    "god": "",
    "race": "Человек",
    "group": "Вольные Торговцы",
    "req": "раса — человек; F 45; Inf 40; Command+20, Commerce+20; нарративно — Патент Вольного Торговца (унаследованный по праву крови, отвоёванный в суде династии или пожалованный высшей властью Империума).; 2500 xp",
    "lore": "Обладатель древнего Патента, подписанного Высшими Лордами Терры — а в старейших династиях, по преданию, самой дланью Императора. Внутри имперских границ он вынужден лавировать между Администратумом, Инквизицией и кредиторами, но за чертой света Астрономикона его слово обретает силу закона, а на кон в переговорах ложатся целые флоты и фамильная честь дома.",
    "become": "Право на Патент редко достаётся без крови: на него претендуют побочные ветви рода, торговые картели, держатели старых векселей и бдительные агенты Инквизиции. Лишь пройдя церемонию утверждения, приняв присягу старших офицеров флагмана и доказав способность удержать Хартию в руках, претендент становится Вольным Торговцем.",
    "charBonus": "+5 F, +3 I, +3 W",
    "freeTalents": "Air of Authority (корбук, стр. 89), Radiant Presence (корбук, стр. 89), Peer (Вольные Торговцы, Имперский Флот, Адептус Механикус) (корбук, стр. 91; при совпадении с уже изученным талантом — компенсация по общему правилу главы III)",
    "costOfPath": "Цена Пути (Бремя Династии): власть Патента неразрывно связана с самой Хартией и платёжеспособностью дома. Если Патент утрачен, официально оспорен судом сектора или Фактор Прибыли (PF) династии падает до 0, все привилегии Хартии Вольной Торговли и Короны Пограничья приостанавливаются до восстановления прав. Нарушение законов Империума и открытая торговля запретным ксенотехом внутри имперских границ остаются тяжким Прегрешением (глава I)",
    "gear": "Патент Вольного Торговца (гербовый пергамент в стазис-футляре, Знак Власти, глава I); флагман династии (создаётся по правилам «Книги Пустоты» и решению ГМа); на выбор — Archeotech Laser (корбук, стр. 175–176: Las, пистолет, 40 м, S/2/–, 1d10+9 E(Ls), Pen 4, ∞, Accurate, Combi, Extreme (9), Precise, Very Reliable) или 2 единицы Digital Weapons до R 3 (корбук, стр. 197, перстни Ex(Digital); требуют Exotic Weapon Training (Digital)); Power Sword, Power Saber или Power Rapier (Good.Q, корбук, стр. 165, 211: Power, Rng 2–4 / 2–3 / 3–5, 1d10+5 E, Pen 5, Power Field, +5 к тестам с оружием); на выбор — Heavy Mesh Armour (Good.Q, корбук, стр. 230: имперская 5/6/5/5, Protective (4), Sealed, Stealthed, Void, без Сочленений, встроенные Backpack и Slate Monitron) или Xeno Mesh (Best.Q) с адаптированным под человека шлемом (корбук, стр. 230: 5/6/5/5, Protective (4), Sealed, Stealthed, Void, без Сочленений, со встроенными системами и самовосстановлением брони Эльдар; открытое ношение ксеноброни в границах Империума может считаться Прегрешением)",
    "traits": [
      [
        "Хартия Вольной Торговли / Warrant of Trade",
        "Древний пергамент превращает капитал и фамильное имя в государственную силу, признанную по всей Галактике.\n• Династия получает стартовый Фактор Прибыли (PF) 30 (по правилам «Книги Пустоты»). Если кампания ведётся без «Книги Пустоты», Патент вместо стартового PF 30 даёт постоянный бонус +10 к тестам Реквизиции и Торговли (корбук, стр. 438) для нужд экспедиции, корабля и Свиты (не складывается с бонусом Знака Власти +10 из пункта ниже — итого не более +10 от самого Патента). При проведении Реквизиции и Торговли (корбук, стр. 438) Вольный Торговец может использовать наибольшее из своего Inf и текущего PF династии, а при игре с «Книгой Пустоты» предъявление Патента как Знака Власти (глава I) даёт +10 на закупки, связанные с оснащением флагмана, колонии или Свиты (без «Книги Пустоты» этот +10 уже учтён выше и не удваивается). За пределами официальных границ Империума (в Просторах, Пограничье, вольных портах и некартографированных системах) Давление (корбук, стр. 438; глава I) Вольного Торговца действует на любого\n• имперца с меньшим Inf вне вертикали власти (не распространяется на Инквизиторов, Космодесантников и Кустодиев, сохраняющих независимый мандат). Личная Свита: Вольный Торговец бесплатно получает 1 Обычного Миньона-человека (либо 2 Низших Миньонов-людей на выбор — телохранителя, переводчика, торгпреда или камергера) без траты опыта, в счёт общего лимита F.b Миньонов и по стандартным правилам Лояльности и замены (корбук, стр. 111–112). Кроме того, он вправе приобрести за опыт по стандартным правилам 1 Высшего Миньона-человека с пониженным порогом Inf 40 (вместо Inf 50; требования F 50 и Command+20 сохраняются)."
      ],
      [
        "Корона Пограничья / Exile’s Crown",
        "• Там, где кончается власть Адептус Администратум, начинается суверенитет носителя Патента.\n• Вне пространства Империума Вольный Торговец вправе официально объявить открытый мир, орбитальную станцию или колонию своим Доменом — на этой территории его указы имеют силу Лекс Империалис, пока сам Империум не аннексирует сектор. На борту своего флагмана, в границах собственного Домена либо в переговорах на условиях заключённого под его печатью договора Вольный Торговец получает +10 к тестам Command, Charm и Intimidate, а его Командное Присутствие (корбук, стр. 51–52) в бою на собственной территории или палубе увеличивает предел Max.У от Риска на +1 (для Риска 1–4; на Риске 5 лимита нет). Вне границ Империума мирные переговоры, дипломатический обмен и торговля с изолированными людскими мирами и малыми ксено-анклавами (не со слугами Хаоса и не с тотальными угрозами вроде Тиранидов или Орочьих Вааагх!) не считаются Прегрешением, если служат разведке, прибыли и экспансии Империума."
      ],
      [
        "Ставка Первопроходца / Venture and Stakes",
        "• Великие состояния в 41-м тысячелетии не наживаются осторожностью — Вольный Торговец умеет бросать на чашу весов имя и капитал династии в решающий миг.\n• Высокая Ставка (1 раз за сцену): перед важной проверкой Commerce, Charm, Command, Deceive, Navigation (Stellar) либо тестом Реквизиции или Торговли (своей или члена своей Свиты в прямой слышимости или по воксу; в бою объявляется за Свободное действие в свой Ход либо за Реакцию на бросок союзника; не применяется к проверке Commerce−20 на постоянный рост PF в таланте «Предприятие Века») Вольный Торговец может поставить имя дома на кон: объявленная до броска Ставка даёт тесту +20; объявленная после провала — право перебросить тест (с соблюдением правила одного переброса на тест). На одном тесте Реквизиции или Торговли может действовать не более одного разового бонуса от способностей Вольного Торговца и Сенешаля («Высокая Ставка»,\n• «Купеческий Расчёт», «Предприятие Века», «Канцлер Казны» — применяется наибольший); Цена риска: если тест со Ставкой всё равно провален, репутация и кредит доверия династии несут урон — до конца следующей сцены все тесты Реквизиции, Торговли и социального взаимодействия с этой стороной или портом получают −10, а при Критическом Провале (96–00) или 4+ Провалах династия дополнительно несёт сюжетный убыток, штрафную неустойку или временное снижение PF на −1 до покрытия долга (по решению ГМа). Логистика Дома (1 раз за сессию): находясь на борту корабля, в колонии либо в порту, где действует фактория династии, Вольный Торговец может задействовать заранее отданные приказы: один не-боевой член Свиты (или заранее закреплённый NPC-Миньон, не связанный сейчас другой опасной сценой) либо ящик штатного снаряжения до R 0 из уже имеющихся в трюмах флагмана или на складах фактории запасов династии (либо, по решению ГМа, разовый расходный или временный комплект до R −1 / R 0, подлежащий обязательному возврату после миссии; способность не создаёт бесплатного постоянного снаряжения в обход Реквизиции) успевает прибыть к началу нужной сцены при условии сюжетной досягаемости, без нарушения блокады или телепортации сквозь вакуум."
      ]
    ],
    "talents": [
      [
        "Into the Unknown / В Неведомое",
        1,
        "Navigation (Stellar)+0 или Survival+0",
        "В неисследованных системах, на некартографированных мирах и в аномальных областях Пограничья Вольный Торговец получает +10 к тестам Navigation (Stellar), Survival и Awareness, а его успешные проверки на разведку маршрутов, ресурсов или следов древних колоний получают +1 дополнительный Успех.",
        "Прозрение",
        [
          "int",
          "fieldcraft"
        ]
      ],
      [
        "Merchant’s Gambit / Купеческий Расчёт",
        1,
        "Нет",
        "Когда Вольный Торговец применяет Высокую Ставку в переговорах о контракте, торговом пути или проходе через блокаду и добивается успеха на 3+ Успеха, он выжимает дополнительную преференцию: следующая проверка Реквизиции или Торговли в этом порту или системе получает +10 (действует до конца текущей стоянки или сцены и не складывается на одном тесте с «Высокой Ставкой», «Предприятием Века» или «Канцлером Казны» — применяется наибольший разовый бонус).",
        "Чистота",
        [
          "fel",
          "social"
        ]
      ],
      [
        "Cold Trade Charter / Хартия Холодной Торговли",
        2,
        "Inf 45",
        "Вольный Торговец умеет проводить скупку и обмен ксенотеха (корбук, стр. 197, 230) через подставные каналы на границе Империума. Реквизиция и Торговля ксенотехом за пределами имперских миров не вызывают Прегрешения (глава I) и получают +10 при бартере с независимыми ксено-дельцами. Однако если о такой сделке узнаёт Инквизиция или имперские власти на имперском мире, Торговец немедленно теряет 1d5 Inf и получает Талант Enemy (Ордо Ксенос) (или усиливает его на +1 ступень) до урегулирования дела.",
        "Прозрение",
        [
          "int",
          "social"
        ]
      ],
      [
        "Grand Charter Venture / Предприятие Века",
        2,
        "Inf 45",
        "1 раз за сессию в торговом порту, колонии или при заключении крупного контракта Вольный Торговец проходит тест Commerce+0: при успехе династия получает временный торговый профицит +10 (плюс +5 за каждые 2 Успеха сверх первого, максимум +20) на одну крупную проверку Реквизиции или Торговли до конца сессии (постоянный PF не растёт; не складывается на одном тесте с «Высокой Ставкой», «Купеческим Расчётом» и «Канцлером Казны» — применяется наибольший разовый бонус). Кроме того, не чаще 1 раза за крупную сюжетную арку (с одобрения ГМа) он может запустить масштабное Торговое Предприятие (новый варп-маршрут, колонию, монополию), выставив в залог 1 единицу PF (или равноценный актив либо судно) и пройдя тест Commerce−20 (применять «Высокую Ставку» к этому тесту запрещено): при успехе постоянный PF растёт на +1 (или +2 при 4+ Успехах); при провале выставленный залог безвозвратно теряется (−1 PF или утрата актива).",
        "Чистота",
        [
          "int",
          "social"
        ]
      ],
      [
        "Fleet of the Dynasty / Армада Династии",
        3,
        "Inf 55",
        "Не чаще 1 раза за сюжетную арку Вольный Торговец может разослать зашифрованный астропатический приказ вассальным капитанам, дочерним ветвям дома и гарнизонам своих колоний, призвав подкрепление династии — эскортный корабль, вооружённый транспорт или роту наёмников либо домашней гвардии (масштаб, состав и время прибытия определяются ГМом исходя из PF и удалённости Домена). Возглавляя в бою или кампании силы своего дома, вассалов и союзных флотилий, Торговец применяет базовый бонус +10 от своего Таланта Peer (Вольные Торговцы) или Peer (Имперский Флот) также к боевым и стратегическим тестам Command (не складывается в +20 с тем же Peer; при наличии Good Reputation используется её бонус).",
        "Вера",
        [
          "fel",
          "social"
        ]
      ]
    ]
  },
  {
    "name": "Сенешаль",
    "god": "",
    "race": "Человек",
    "group": "Свита Вольного Торговца",
    "req": "раса — человек; I 40, F 35; Inquiry+10, Commerce+10, Deceive+10; нарративно — служба на посту казначея, главного фактора или теневого советника Вольного Торговца (либо крупного торгового дома).; 1500 xp",
    "lore": "Правая рука Вольного Торговца: канцлер чёрной кассы, устроитель подставных факторий и брокер чужих секретов. Он держит целые миры за горло через долговые расписки, фиктивные конторы и двойную бухгалтерию — точно зная, кому задолжал губернатор, через какой склад идёт контрабанда и чью подпись достаточно подложить в папку ревизора, чтобы замолчал целый порт.",
    "become": "Вольный Торговец передаёт кандидату шифроключи от чёрной казны, печати подставных контор и закрытые долговые реестры династии. С этого момента Сенешаль отвечает перед домом за ликвидность активов, вербовку портовых осведомителей и чистоту следов каждой опасной операции.",
    "charBonus": "+5 I, +3 F",
    "freeTalents": "Clues from the Crowds (корбук, стр. 91), Cover Up (корбук, стр. 91), Peer (Преступный мир) или Peer (Торговые Гильдии) (корбук, стр. 91; при совпадении с уже изученным талантом — компенсация по общему правилу главы III)",
    "costOfPath": "Цена должности (Хранитель Чёрной Кассы): Сенешаль посвящён в тайны, способные разрушить династию. Предательство, разглашение финансовых секретов дома конкурентам или хищение казны в личных целях карается утратой статуса, потерей 1d5 Inf (тяжкое Прегрешение) и получением Enemy (Бывшая династия).",
    "gear": "на выбор — Needler Pistol (Good.Q, корбук, стр. 193: Ex(Needler), 45 м, S/3/5, 1d10+1 R, Pen 2, Clip 60, Accurate, Precise, Reliable, Toxic (1), +Scope; требует Exotic Weapon Training (Needler)) или Laspistol (Best.Q, корбук, стр. 175: Las, 30 м, S/2/–, 1d10+2 E(Ls), Pen 0, Clip 30, Combi, Very Reliable, +Power Setting); Mesh Armour (корбук, стр. 230: 4/4/4/4, Protective (2), Open, Stealthed, Sealed, без Сочленений); Dataslate (Best.Q, корбук, стр. 253: укреплён от ударов и внешней среды, синхронизируется с когитаторами и системами брони по воксу), набор подставных печатей и векселей",
    "traits": [
      [
        "Теневая Фактория / Shadow Factory",
        "Сенешаль ведёт разведку и снабжение чужими руками, опираясь на сеть подставных контор, маклеров и портовых клерков.\n• Он бесплатно получает 2 стартовые ячейки агентов по правилам Таланта Cover Up (корбук, стр. 91, уровень 2: средние характеристики агентов 30, уровень Реквизиции 1) без траты собственного Inf. Если ячейка раскрыта или ликвидирована, её можно восстановить в новом порту после 1 недели работы и успешного теста Commerce+0 или Deceive+0. Роспуск или ликвидация этих 2 бесплатных ячеек не возвращает и не начисляет Inf. 1 раз за игровую сессию, находясь в порту, улье или на связи со своей сетью, Сенешаль может потратить 2 часа и пройти тест Inquiry+0 (на I или F на выбор): при успехе он добывает до числа Успехов (максимум I.b) конкретных проверенных фактов о финансах, поставщиках, долгах, охране или теневых связях одного лица\n• либо организации в пределах системы. Провал на 3+ Провалах выдаёт интерес его агентов конкурентам или местной службе безопасности. Проводя Реквизицию или Торговлю (корбук, стр. 438) в интересах экспедиции, Сенешаль может использовать PF своего Вольного Торговца (или его Inf, если кампания ведётся без «Книги Пустоты») вместо собственного Inf, оформляя сделку на подставное лицо без упоминания герба дома (поскольку Патент при такой подставной сделке не предъявляется, бонус Знака Власти +10 к ней не применяется)."
      ],
      [
        "Чёрный Реестр / Ledger of Leverage",
        "• Вместо пустых угроз Сенешаль собирает на сильных мира сего финансовые крючки — непогашенные векселя, откаты, подложные манифесты и запрещённые поставки.\n• Всякий раз, когда Сенешаль вскрывает тайный долг, подлог, взятку или коммерческий компромат на конкретное лицо либо фракцию (успешным тестом Inquiry, Commerce, Scrutiny либо через Теневую Факторию), он вносит цель в свой Чёрный Реестр. Одновременно можно поддерживать актуальные досье не более чем на I.b целей или организаций. Против цели из Чёрного Реестра Сенешаль получает постоянный бонус +10 ко всем тестам Charm, Commerce, Deceive и Intimidate. 1 раз за сцену Сенешаль может предъявить Долговую Расписку или Компромат (сбрасывая запись из Реестра) ради решающего нажима: он получает +20 вместо пассивных +10 на один тест Charm, Commerce, Intimidate или Давления против этой цели, а при Давлении может игнорировать штраф −20 за вмешательство в чужую имперскую вертикаль, если улика бьёт по нарушениям внутри этой самой вертикали. После такого шантажа жертва запоминает обиду и при удобном случае попытается свести счёты."
      ],
      [
        "Бумажный След / Paper Trail & Clean Exit",
        "• Выучка Сенешаля одинаково полезна в архивах таможни и в секунду, когда переговоры внезапно срываются в перестрелку.\n• Подставная Проводка: потратив 1 час и пройдя тест Commerce+0 или Deceive (I)+0, Сенешаль маскирует одну коммерческую операцию, партию груза или визит Свиты через цепь фиктивных накладных и подставных судов. Любые попытки таможни, Администратума, гильдий или конкурирующих шпионов отследить связь с династией через Inquiry, Logic или Scholastic Lore (Bureaucracy) получают штраф −5 × Успехи (максимум −25). Экстренное Свертывание (1 раз за бой): если встреча сорвалась в бой или облаву, Сенешаль может в свой Ход за Свободное действие активировать протокол глубокого шифрования своего Dataslate (повышая сложность его взлома на −30) и в этот же Ход совершить Выход из Боя (корбук, стр. 32) за Полудействие\n• вместо Полного действия, ускользая из-под удара под прикрытием суматохи или телохранителей."
      ]
    ],
    "talents": [
      [
        "Voice of the Warrant / Уполномоченный Представитель",
        1,
        "Нет",
        "Выступая от имени своего Вольного Торговца с верительной печатью казначея, Сенешаль получает +10 к тестам Charm, Deceive и Commerce и может пользоваться Талантами Peer своего Вольного Торговца (но не его Good Reputation) в деловых и дипломатических переговорах. Бонус +10 от представительства не складывается с перенимаемым Peer Вольного Торговца (итого не более +10 от этого Таланта на один тест).",
        "Чистота",
        [
          "fel",
          "social"
        ]
      ],
      [
        "Broker of Debts / Вексельный Нажим",
        2,
        "Commerce+20",
        "Сбрасывая запись из своего Чёрного Реестра, Сенешаль вправе провести Давление (корбук, стр. 438) даже против цели с Inf выше собственного (до Inf + 15 выше собственного либо до уровня Inf своего Вольного Торговца — что выше), если цель уязвима для финансового, делового или репутационного шантажа. Не действует на Инквизиторов, Космодесантников (включая Магистров Орденов) и Кустодиев, сохраняющих независимый мандат.",
        "Прозрение",
        [
          "int",
          "social"
        ]
      ],
      [
        "Whispers of Betrayal / Шёпот Заговора",
        2,
        "Inquiry+20",
        "Сенешаль получает +20 к тестам Inquiry и Scrutiny, когда расследует заговоры, саботаж, подкуп экипажа или готовящиеся покушения против своего Вольного Торговца и активов дома. Кроме того, 1 раз за сессию за трату 1 Очка Судьбы его осведомители перехватывают тревожный сигнал: он узнаёт о покушении, засаде или аресте счетов за одну сцену до удара, и Свиту нельзя застать Врасплох в этом столкновении.",
        "Прозрение",
        [
          "per",
          "social"
        ]
      ],
      [
        "Gilded Silence / Позолоченное Молчание",
        2,
        "Deceive+20",
        "1 раз за сессию Сенешаль может подкупить аудиторов, портовых клерков или брокеров (временно заморозив 1 единицу PF династии до конца текущей сюжетной арки — либо приняв штраф −10 к тестам Реквизиции до конца сессии, если кампания ведётся без «Книги Пустоты»): одна конкретная сделка или компрометирующий инцидент исчезают из локальных реестров, а расследования Администратума, Арбитрес и Инквизиции по документальному следу получают дополнительный штраф −20 (физические улики на месте событий не стираются).",
        "Чистота",
        [
          "fel",
          "social"
        ]
      ],
      [
        "Chancellor of the Vault / Канцлер Казны",
        3,
        "Inf 40, Commerce+20, минимум 3 активные ячейки Cover Up",
        "Сенешаль получает Талант Contact Network (корбук, стр. 92) со сниженным порогом от 3 ячеек вместо 5 (его 2 бесплатные ячейки Теневой Фактории учитываются, но требуется минимум 1 собственная ячейка, созданная за Inf). Кроме того, 1 раз за сессию строго один отдельный бросок Реквизиции или Торговли (в одном выбранном мире при использовании Contact Network, а не все мировые броски разом), проводимый Сенешалем для династии, получает +20 либо сдвигает модификатор Количества (корбук, стр. 165) на 1 ступень в сторону большей партии при оснащении экипажа и абордажников. Не складывается на одном тесте с «Высокой Ставкой», «Купеческим Расчётом» и «Предприятием Века» (применяется наибольший разовый бонус).",
        "Вера",
        [
          "int",
          "social"
        ]
      ]
    ]
  },
  {
    "name": "Мастер Оружия",
    "god": "",
    "race": "Любая имперская",
    "group": "Свита Вольного Торговца",
    "req": "раса — любая имперская; WS 40, BS 40; Inf 35; Command+10; нарративно — назначение начальником корабельной охраны и оружейной на службе Вольного Торговца.; 2000 xp",
    "lore": "Начальник корабельной дружины, хранитель арсенала и старший офицер абордажной обороны. Там, где офицер Гвардии двигает батареи по открытым равнинам, Мастер Оружия ведёт бой в узких стальных кишках пустотных судов, на шлюзовых переборках и в душных люках в шаге от своего капитана. Он превращает дверной косяк в огневую точку, держит оружейную в безупречной наладке и ведёт в бой Абордажную Дружину за стеной щитов.",
    "become": "Вольный Торговец вручает кандидату шифроключи от арсенала флагмана, коды управления герметичными переборками и штандарт Дружины. С этого дня Мастер Оружия несёт личную ответственность за дисциплину гарнизона, отражение вражеских абордажей и сохранность жизни капитана в любой высадке.",
    "charBonus": "+3 WS, +3 BS, +3 T",
    "freeTalents": "Bodyguard (корбук, стр. 65), Iron Discipline (корбук, стр. 90), Weapon Training (1 группа на выбор, корбук, стр. 86; при совпадении с уже изученным талантом — компенсация по общему правилу главы III)",
    "costOfPath": "Цена долга (Ответственность за Борт): прорыв абордажников на мостик по халатности Мастера Оружия либо массовое дезертирство Дружины влечёт потерю 1d5 Inf и отстранение от ключей арсенала до искупления вины; гибель Вольного Торговца в присутствии живого и боеспособного Мастера Оружия считается тяжким Прегрешением",
    "gear": "на выбор — Void Carapace (Good.Q, корбук, стр. 229: 6/6/5/5, Max.A 40, Blinders (180), Conductive, Hard, Heavy, Sealed, Void, встроенные Маг-Сапоги и модификация Thrusters) или Enforcer Carapace (Good.Q, корбук, стр. 229: 6/6/6/6, Max.A 45, Conductive, Hard, Heavy) вместе с отдельными Mag-Boots (корбук, стр. 244); Boarding Shield (корбук, стр. 215–216: Primary, 1р+П, Башенный, Rng 0–3, 1d5 I(Cr), AP 6, Defensive, с разъёмом под винтовку для стрельбы с одной руки); 1 основное оружие до R 2 (Good.Q, на выбор под изученные Weapon Training)",
    "traits": [
      [
        "Абордажная Дружина / Armsmen Boarding Cadre",
        "Мастер Оружия возглавляет отборную корабельную гвардию, муштрованную для захвата и обороны палуб.\n• Он получает под своё начало строго одну постоянную Миньон-Орду корабельных абордажников (создаётся как Низший Миньон по правилам «Орды Миньонов», корбук, стр. 111–113, без траты дополнительного опыта и без требований Таланта «Орда Миньонов» по F 50, Inf 45 и Command+20; занимает 1 слот в общем лимите Миньонов F.b, но не менее 1 при F.b = 0) с максимальной Магнитудой F.b × 4 (минимум 10, максимум 25). Дружина действует только как единая Орда (её нельзя дробить на отдельных Миньонов с самостоятельными действиями), а её потери в Магнитуде восполняются только между миссиями за счёт вербовки или резерва палуб (корбук, стр. 54). Корабельная Выучка: в отличие от неорганизованных толп (корбук, стр. 54, обычно воспринимающих лишь эффекты 1 и 3 Командного Присутствия), Абордажная Дружина обучена строгим сигналам и воспринимает от Мастера Оружия Короткие Команды «Укрепление Морали» и «Общая Команда» (корбук, стр. 52, с обычным лимитом Max.У от Риска и бонусом или штрафом Слаженности; бонус от «Общей Команды» для Абордажной Дружины ограничен максимумом +10). В абордажах, корабельных коридорах, отсеках и при защите шлюзов бойцы Дружины получают +10 к тестам атак и +10 к тестам против Подавления."
      ],
      [
        "Доктрина Переборок / Bulkhead & Choke-Point Doctrine",
        "Мастер Оружия обращает узкие коридоры, люки и броневые переборки в смертельные ловушки для нападающих.\n• В замкнутых пространствах (корабельные палубы, шлюзы, бункеры, коридоры и проходы шириной до 6 м) сам Мастер Оружия и его подчинённые в Командном Присутствии (корбук, стр. 51–52, включая Дружину) получают +2 AP к значению любого используемого стационарного укрытия (корбук, стр. 36: бронекосяки, переборки, завалы) и не несут штрафов за тесноту при работе с двуручным оружием и абордажными щитами. Контроль Отсеков: имея доступ к локальному пульту переборки либо активную вокс-связь с мостиком или инженерным постом (на борту корабля династии — без теста; на чужом судне или станции — только при прямом доступе к пульту и успешном тесте Tech-Use+0), Мастер Оружия может:\n• 1 раз за Раунд за Полудействие захлопнуть или разблокировать герметичную бронепереборку либо запустить дымовую завесу вентиляции, отрезая вражеские подкрепления или перекрывая линию огня; 1 раз за бой или сцену за Полное действие запустить аварийную откачку атмосферы в смежном герметичном отсеке: срабатывает предупреждающая сирена, и аварийные клапаны открываются через 1 полный Раунд (в начале следующего Хода Мастера Оружия, давая целям шанс покинуть отсек или загерметизировать шлемы). Откачка идёт постепенно и не вызывает Взрывной Декомпрессии (2d10 урона), но по её завершении в отсеке устанавливается вакуум, вынуждая противников без пустотной брони со свойством Void действовать по правилам вакуума (корбук, стр. 227, 483). В любом бою (в том числе на открытой поверхности) при выставлении действия Караул (Overwatch, корбук, стр. 35, сектор 45°) Мастер Оружия получает +10 BS по целям, пересекающим его сектор обстрела, и может совместить подготовку Караула со смещением на 1 метр за ближайший угол или укрытие."
      ],
      [
        "Блюститель Оружейной и Свиты / Master of the Ship’s Armoury",
        "• Безупречный уход за арсеналом и стальная хватка у плеча капитана отличают Мастера Оружия от обычного наёмника.\n• Регламент Арсенала: потратив 1 час перед высадкой или ожидаемым абордажем, Мастер Оружия проводит отладку и снаряжение своего основного оружия, по 1 единице личного оружия у до I.b союзников из Свиты и штатного вооружения своей Дружины: до конца следующей миссии Надёжность (корбук, стр. 35) этого оружия повышается на 1 ступень (Unreliable → обычное, обычное → Reliable, Reliable → Very Reliable; выше Very Reliable не поднимается), а Дружине может быть выдан 1 профильный тип боеприпасов для её штатных ружей или дробовиков из доступных запасов корабля (по решению ГМа). Отсекающий Перехват: защищая своего Вольного Торговца (или одного назначенного перед боем члена Свиты) Талантом Bodyguard (корбук, стр. 65), Мастер Оружия может парировать направленную на подопечного рукопашную атаку в том числе прикладом тяжёлого или двуручного стрелкового оружия (щит Boarding Shield, корбук, стр. 215–216, парирует по обычным правилам щитов). 1 раз за Раунд при успешном Парировании за Bodyguard он может немедленно оттеснить нападавшего на 1 метр назад (не провоцируя Свободных Атак) при победе во встречном тесте S+0 против S+0, если цель Размера не выше 1 (человек, орк, Астартес или огрин, корбук, стр. 30), разрывая базовый контакт с охраняемым."
      ]
    ],
    "talents": [
      [
        "Deck-Clearer’s Instinct / Мастер Абордажа",
        1,
        "Нет",
        "В тесных пространствах (коридоры кораблей, отсеки, шлюзы, тоннели и помещения шириной до 6 м) Мастер Оружия получает +10 к тестам рукопашных атак и стрельбы на Короткой дистанции и Дистанции в упор (корбук, стр. 35) и вдвое снижает штраф за стрельбу по врагу в ближнем бою (с −20 до −10, корбук, стр. 37), если союзником в схватке выступает член Свиты или его Дружина. Правило случайного попадания в участников схватки при промахе на 1–2 Провала или очередью (корбук, стр. 37) сохраняется; полное снятие риска дружественного огня требует Таланта Target Selection (корбук, стр. 81).",
        "Доблесть",
        [
          "ws",
          "offence"
        ]
      ],
      [
        "Armourer’s Signature / Именная Выучка",
        2,
        "Weapon Training (выбранная группа), WS 45 или BS 45",
        "Мастер Оружия выбирает один конкретный подтип оружия в рамках изученной им группы Weapon Training (например, дробовики из Solid Projectile, болтеры из Bolt, силовые сабли из Power или лазганы из Las; талант можно взять только один раз). Атаки этим подтипом оружия в его руках получают +10 к проверкам попадания и +1 Dmg, а 1 раз за бой он может устранить заклинивание этого оружия за Полудействие без теста.",
        "Чистота",
        [
          "finesse",
          "offence"
        ]
      ],
      [
        "Breach-Deck Volley / Залповая Выучка Дружины",
        2,
        "Command+20",
        "Когда Мастер Оружия отдаёт своей Абордажной Дружине Короткую Команду «Общая Команда» на стрелковые атаки (корбук, стр. 52) и Дружина имеет Магнитуду 10+, она может 1 раз за Раунд провести Сосредоточенный Залп: если в этот Ход Дружина не меняет позицию и концентрирует весь свой стрелковый огонь строго в 1 цель (не распределяя атаки по другим целям, корбук, стр. 54), этот залп получает +1 Pen (или +2 Pen при Магнитуде 20+) и вынуждает цель пройти тест Подавления (W−10, корбук, стр. 36).",
        "Чистота",
        [
          "bs",
          "social"
        ]
      ],
      [
        "Shield of the Warrant / Личный Щит Патента",
        2,
        "Parry+10",
        "1 раз за Раунд, если атакующий находится на расстоянии удара от Мастера Оружия (либо траектория выстрела проходит на расстоянии удара при наличии талантов парирования стрельбы), Мастер Оружия может применить Талант Bodyguard (корбук, стр. 65) для защиты Вольного Торговца (либо одного заранее названного в начале боя члена Свиты), не тратя свою Реакцию.",
        "Стойкость",
        [
          "ws",
          "defence"
        ]
      ],
      [
        "Hold the Bulkhead / Удержать Переборку",
        3,
        "WS 50",
        "1 раз за бой за Свободное действие, удерживая дверной проём, шлюзовую переборку либо находясь в пределах 5 метров от своего Вольного Торговца, Мастер Оружия занимает несокрушимую стойку до конца боя (эффект спадает, если он добровольно отходит далее 5 м от выбранного рубежа или капитана): он получает Unnatural WS (+2), +20 против Сбивания с ног и Отбрасывания, а противники не могут прорваться мимо него действием Напролом (корбук, стр. 37) без победы во встречном тесте Athletics (S), на котором Мастер Оружия получает бонус +20.",
        "Доблесть",
        [
          "ws",
          "defence"
        ]
      ]
    ]
  },
  {
    "name": "Пустотный Магистр",
    "god": "",
    "race": "Человек",
    "group": "Свита Вольного Торговца",
    "req": "раса — человек; I 40 или A 40; Operate (Voidship)+20 или Navigation (Stellar)+20; нарративно — служба старшим рулевым, штурманом или старшим канониром на корабле Вольного Торговца.; 1500 xp",
    "lore": "Старший рулевой, астрогатор, канонир мостика и командир орбитального крыла. Он чувствует инерцию многокилометрового крейсера кончиками пальцев и ведёт судно сквозь минные пояса и астероидные поля, а сойдя с мостика — сажает штурмовой катер под зенитным огнём, свободно ориентируется в невесомости мёртвого скитальца и наводит огонь отряда по данным ауспекса и орбитальных авгуров.",
    "become": "Прежний Пустотный Магистр или капитан допускает кандидата к трону штурвала на мостике и проводит обряд сонастройки с капризным Машинным Духом флагмана. С этого часа корабль признаёт его руку на рычагах, а офицеры палуб доверяют его расчётам в каждый миг пустотного боя.",
    "charBonus": "+5 I, +3 A",
    "freeSkills": "Operate (Aeronautica)+0 (если уже изучен — повышается на +10, вплоть до +30)",
    "freeTalents": "Hotshot Pilot (корбук, стр. 88: пилотирование незнакомой и ксенотехники с −10), а также Ace Operator (корбук, стр. 88) или Roll With It (корбук, стр. 88) на выбор (при совпадении с уже изученным талантом — компенсация по общему правилу главы III)",
    "costOfPath": "Цена штурвала (Дитя Палуб): привыкший к искусственной гравитации, палубному воздуху и приборным панелям Пустотный Магистр неуютно чувствует себя в затяжных пеших переходах по дикой поверхности: при длительных наземных маршах (корбук, стр. 29) под открытым небом он получает −10 к тестам Survival (штраф не действует на станциях, в пустотных скитальцах, бункерах и при управлении техникой).",
    "gear": "Void Suit (Best.Q, корбук, стр. 228: 2/3/3/3, Max.A 30, Open, Sealed, Soft, Void, со встроенной модификацией Thrusters и встроенными Mag-Boots качества Good.Q — микродвигатели на сжатом воздухе до 4 м в невесомости, корбук, стр. 244); Laspistol (Best.Q, корбук, стр. 175: Las, 30 м, S/2/–, 1d10+2 E(Ls), Pen 0, Clip 30, Combi, Very Reliable, +Power Setting); Auspex (Good.Q, корбук, стр. 254: сканнер 50 м, +30 Awareness, вывод диапазона частот вокса, существа до Размера −4, пустоты до −2 и расширенные режимы)",
    "traits": [
      [
        "Сердце Корабля / Heart of the Vessel",
        "На мостике флагмана и за штурвалом штурмового катера Пустотный Магистр берёт на себя наведение батарей, маневрирование и работу авгуров.\n• Пока он занимает пост на мостике корабля династии, в начале каждого Стратегического Раунда (или космического боя по правилам «Книги Пустоты») он выбирает один фокус мостика: Штурвал (+10 к манёврам Operate (Voidship) и Navigation (Stellar)), Канонада (+10 к стрельбе корабельных орудий под его наводкой) либо Авгурия (+10 к Направленной Авгурии и Тихому ходу). 1 раз за космический бой (на посту корабля династии) либо 1 раз за наземный или атмосферный бой (за штурвалом челнока, шаттла, скиммера или любой боевой техники) Пустотный Магистр может без траты Очка Судьбы перебросить один проваленный тест своего корабля, подчинённого расчёта на его посту или пилотируемого транспорта (правило одного переброса на тест сохраняется). Если Пустотный Магистр имеет стартовый архетип Пустотник (глава II), то при использовании переброса за Очко Судьбы от Трейта Дитя Пустоты он дополнительно получает +10 к этому перебросу либо игнорирует штрафы Размера машины при манёвре. Управляя челноками, орбитальными катерами и атмосферными машинами (Operate (Aeronautica)), он вправе использовать высшее из I и A для проверок маневрирования и уклонения от зенитного огня."
      ],
      [
        "Трёхмерное Мышление / Three-Dimensional Vector",
        "Привычка читать векторы в пустоте даёт Пустотному Магистру ощутимое преимущество на планетах и в мёртвых коридорах космических скитальцев.\n• Стихия Вакуума: он игнорирует штраф −10 A и запрет на Бег при включённых Mag-Boots (корбук, стр. 244), не страдает от дезориентации в невесомости и получает Преимущество (корбук, стр. 26) на тесты манёвров и равновесия в вакууме и микрогравитации. Если его стартовый архетип Пустотник или происхождение Рождённый в Пустоте уже дают Преимущество в невесомости, вместо дубля он получает +10 к Dodge и стрелковым атакам в невесомости и вакууме. Баллистическая Поправка (1 раз за Раунд, в любом бою): за Полудействие, видя цель или ведя её по Auspex либо бортовым авгурам, Пустотный Магистр проходит тест Operate (Voidship)+0 или Navigation (Stellar)+0 (на I). При успехе он мгновенно выдаёт по\n• воксу упреждение и угол стрельбы: до начала его следующего Хода следующая стрелковая атака его самого, бортового стрелка его транспорта либо 1 союзника на вокс-связи по этой цели получает +10 BS либо (на выбор стрелка) считает дистанцию на 1 категорию ближе строго для расчёта модификатора дальности BS (например, Дальняя → Боевая или Экстремальная → Дальняя; не снижает ниже Короткой, корбук, стр. 35; не активирует зависящие от дистанции свойства оружия вроде Melta или Scatter, корбук, стр. 169–170, и не складывается с собственным Прицеливанием самого Пустотного Магистра)."
      ],
      [
        "Глаза с Орбиты / Orbital Overwatch",
        "• Даже спустившись на поверхность мира, Пустотный Магистр сохраняет прямую вокс-связь с флагманом на высокой орбите и пилотами ангарной палубы.\n• Орбитальная Рекогносцировка: пока флагман династии (или вооружённый челнок с авгурами) находится на орбите и поддерживает вокс-связь, Пустотный Магистр может за 10 минут работы и тест Operate (Voidship)+0 или Tech-Use+0 запросить прогон авгуров по квадрату радиусом до 2 км — ГМ раскрывает крупные источники энергии, скопления техники, позиции ПВО и пригодные посадочные площадки. Горячая Эвакуация: когда Пустотный Магистр лично пилотирует челнок или катер при высадке или эвакуации под огнём (либо ведёт пилота-подчинённого по воксу), тест посадки и взлёта в боевой зоне получает +10, а в первый Раунд высадки или погрузки пассажиры получают +10 к тестам Dodge против вражеского огня, пока челнок прикрывает сектор дымом дюз и бортовыми турелями."
      ]
    ],
    "talents": [
      [
        "Astrogator’s Sixth Sense / Звёздное Чутьё",
        1,
        "Нет",
        "Пустотный Магистр получает +10 к тестам Operate (Voidship), Operate (Aeronautica) и Navigation (Stellar) в астероидных поясах, туманностях, гравитационных колодцах, штормовой атмосфере и минных полях, а также не может быть застигнут Врасплох, пока находится за штурвалом или на посту авгуров.",
        "Прозрение",
        [
          "per",
          "fieldcraft"
        ]
      ],
      [
        "Long-Range Gunnery / Дальний Расчёт Батарей",
        1,
        "Operate (Voidship)+10",
        "Корабельные орудия под его прямой наводкой («Книга Пустоты»), а также стационарные и бортовые орудия пилотируемого или управляемого им транспорта игнорируют штраф за Дальнюю дистанцию и не получают штрафов к точности от движения собственного судна или машины на высокой скорости.",
        "Чистота",
        [
          "int",
          "offence"
        ]
      ],
      [
        "Evasive Vector / Противоракетный Вектор",
        2,
        "Operate (Aeronautica)+10",
        "1 раз за космический бой одна вражеская атака (залп макробатарей, торпед или лэнса) по кораблю династии под его управлением совершается со штрафом −20. В наземном или атмосферном бою 1 раз за бой Пустотный Магистр может за Реакцию (объявляемую до броска атаки противника) и успешный профильный тест Operate (Aeronautica)+0 или Operate (Surface)+0 резко сорвать пилотируемый челнок или транспорт с прицела, наложив −20 на одну вражескую стрелковую атаку по его машине.",
        "Чистота",
        [
          "ag",
          "defence"
        ]
      ],
      [
        "Helm-Spirit Communion / Сродство с Мостиком",
        2,
        "Tech-Use+10",
        "1 раз за игровую сессию за Полное действие и успешный тест Tech-Use+0 на посту мостика (либо в кабине пилотируемой техники) Пустотный Магистр умиротворяет Машинный Дух судна, перераспределяя контуры питания: корабль восстанавливает 1d5 Прочности либо временно подавляет 1 Критический Эффект до конца боя (для челнока или наземной техники — восстанавливает 1d5 Структуры или отменяет 1 эффект поломки либо пожара до конца боя; полноценный ремонт после схватки по-прежнему требуется).",
        "Вера",
        [
          "int",
          "tech"
        ]
      ],
      [
        "Ramming Speed / Таранный Ход",
        3,
        "Operate (Voidship)+30",
        "1 раз за космический бой, когда Пустотный Магистр ведёт корабль династии на Таран («Книга Пустоты»), столкновение наносит дополнительно +1d10 урона Прочности, а первый Критический Эффект, который собственный корабль должен был получить от удара, игнорируется благодаря выверенному углу корпуса. 1 раз за наземный или атмосферный бой при проведении действия Напролом или тарана (корбук, стр. 37) на пилотируемом катере или бронетранспорте машина также наносит +1d10 урона и снижает получаемый собой урон от столкновения вдвое (округление вниз).",
        "Доблесть",
        [
          "int",
          "offence"
        ]
      ]
    ]
  },
  {
    "name": "Примарис-Псайкер",
    "god": "",
    "race": "Человек",
    "group": "Санкционированные Мистики",
    "req": "Раса Человек; архетип Санкционированный Псайкер (или иной санкционированный псайкер с талантом Sanctioned Discipline, глава IV); W 50, бPR 4; Psyniscience+20, Forbidden Lore (Psykers)+10.; 2500 xp",
    "lore": "Боевой офицер Схоластика Псайкана, прикомандированный к штабу Астра Милитарум. В его шею впаяны контуры Психического Ошейника, за спиной стоит Надзиратель со взведённым пистолетом, а впереди держит рубеж пехотная линия. Когда Имматериум рвётся наружу, Примарис-Псайкер принимает отдачу в собственную черепную коробку, чтобы гвардейцы успели сделать следующий залп.",
    "become": "Закалённый в кампаниях псайкер проходит комиссию Схоластика Псайкана и Департаменто Муниторум — многосуточное испытание стабильности под нуль-полями и допрос на верность Трону. Выдержав проверку, он получает офицерский патент Примарис-Псайкера, боевой психосиловой посох с аквилой и усиленный Психический Ошейник с контурами аварийного сдерживания.",
    "charBonus": "+5 W, +3 F",
    "freeTalents": "Psy Rating (×1) (корбук, стр. 97; в пределах базового W.b — если к моменту вступления бPR уже равен базовому W.b, повышение откладывается до следующего роста W.b либо по выбору игрока компенсируется талантом Ур. 3 из группы Псайкана или «Санкционированная Псайкана» по правилам главы III), Sanctioned Discipline (глава IV; если уже изучен — взамен выдаётся Warp Ward, глава IV, либо иная компенсация по правилам главы III), Deny the Witch (глава IV), Iron Discipline (корбук, стр. 90)",
    "costOfPath": "Цена Пути (Клеймо Надзора): Офицерский патент не снимает с псайкера подозрения Империума. Примарис-Псайкер остаётся под действием правила Надзирателя (глава V), а вызванный им на глазах штаба или комиссариата Прорыв Варпа, приведший к гибели союзников, немедленно влечёт служебное расследование и потерю −1d5 Inf",
    "gear": "Force Staff (Best.Q) (корбук, стр. 165, 213: 2р [1р], Посох, Rng 2–4, 1d10+2 I(Cr), Pen 0, +10 WS, Force, Imprecise; служит психофокусом), Laspistol (Best.Q) (корбук, стр. 175), Psykana Collar / Психический Ошейник (Good.Q) (глава V: +15 против Одержимости и демонических пси- хосил, −15 к Феноменам, −10 I не для психосил), Psy Focus / Психофокус (Good.Q) (корбук, стр. 248), офицерская флак-шинель (Flak Longcoat, корбук, стр. 229: –/4/4/4, Max.A 40, Flak, Soft, Sealed, Protective (2)) с инсигнией Схоластики",
    "traits": [
      [
        "Ошейник Железного Сдерживания / Collar of Iron Discipline",
        "Примарис-Псайкер умеет замыкать контуры сдерживания на собственной нервной системе, забирая удар Варпа на себя прежде, чем тот разорвёт строй гвардейцев:\n• Ношение Психического Ошейника (глава V) налагает на него лишь половинный штраф к Интеллекту (−5 I вместо −10 I), а сгоревшие при перебросе Феномена кристаллы Ошейника он восстанавливает в полевых условиях за 1 час работы с тестом Tech-Use+0 (вместо полной смены). 2 раза за бой (не чаще 1 раза за Раунд), когда его манифестация психосилы вызывает Феномен (после броска 1d100 по таблице Феноменов и всех модификаторов, но до применения эффекта или броска Прорыва), Примарис-Псайкер может зажать поток внутри Ошейника, добровольно получив 1 уровень Усталости и 1d5 непоглощаемого E урона в голову: при итоговом броске Феномена 1–74 Феномен полностью гасится без проявления и без получения 1 Порчи от Варп-Шока; при итоговом броске 75+ (Прорыв Варпа) Ошейник не отменяет Прорыв, но сглаживает его напор: Примарис-Псайкер бросает по таблице Прорывов дважды и выбирает меньший результат (не складывается с трейтом Soul-Bound)."
      ],
      [
        "Боевое Плетение Псайканы / Sanctioned Battle-Weave",
        "Годы строевой муштры Схоластики доводят уставные формулы Тауматургии: Примарис (корбук, стр. 297) до сухого боевого рефлекса:\n• При использовании Пути Силы «Литании Санкционирования» (глава V) с Психосиловым Посохом в руках 1 раз за Раунд психосила строго из подветви Тауматургия: Примарис с действием Полудействие (Smite, Psychic Maelstrom, Mist Shroud, Fortress of Mists, Psychic Barrier, Blade Bonding, Blade Weaver; корбук, стр. 297) не увеличивает время манифестации на дополнительное Полудействие, сохраняя бонус +1 эPR и модификатор +10 к Феноменам (глава V). На Missile Halt (Реакция) правило Литаний не распространяется (корбук, стр. 291, 297). Если в свой Ход Примарис-Псайкер не совершал действий Движения и не совершает их до конца Хода (удерживая позицию в строю и опираясь на посох), его боевой Force Staff стабилизирует плетение без занятия слота Пути Силы, давая +5 (или +10 для Best.Q) к одному психотесту в этот Ход."
      ],
      [
        "Щит Пехотного Строя / Shield of the Line",
        "• Примарис-Псайкер обучен сражаться в огневой линии Астра Милитарум и держать под рукой полевые звенья санкционированных псайкеров:\n• Опора Строя: пока Примарис-Псайкер поддерживает защитную психосилу либо пока активна его Длительная защитная психосила (Mist Shroud, Fortress of Mists, Psychic Barrier и аналоги; корбук, стр. 297), все его подчинённые в Командном Присутствии (корбук, стр. 51–52) или союзники в пределах 5 м от него получают +10 к тестам против Подавления и Страха от варп-эффектов. Когда он поражает противника психосилой типа Атака, набрав 2+ Успеха, цель подсвечивается в Эмпиреях до начала его следующего Хода: союзники в его Командном Присутствии получают +10 BS на стрельбу по ней (не более 1 подсвеченной цели одновременно; общий бонус от целеуказания не выше +20). Полевая Батарея: при использовании Пути Силы «Психический Хор» (корбук, стр. 291) и «Хор Империума» (глава V) среди санкционированных псайкеров он может устанавливать связь с согласными хористами в пределах W.b × 2 м (вместо W.b м) и удерживать её в пределах прямой голосовой слышимости своего Командного Присутствия без вокса (до W.b × 10 м вместо W.b × 5 м). Кроме того, 1 раз за бой, когда другой союзный санкционированный псайкер в его полевой батарее или в пределах его Командного Присутствия без вокса вызывает Феномен (но не Прорыв), Примарис-Псайкер может Реакцией перехватить его на свой Ошейник Железного Сдерживания (с оплатой цены и в счёт лимита трейта)."
      ]
    ],
    "talents": [
      [
        "Under the Commissar’s Eye / Под Прицелом Надзирателя",
        1,
        "Нет",
        "Пока в поле зрения Примарис-Псайкера находится его Надзиратель (глава V — комиссар, старший офицер или агент Инквизиции), он получает +10 к тестам против Страха, Шока и Одержимости, а 1 раз за бой может перебросить либо проваленный встречный тест против вражеской психосилы, либо 1 бросок по таблице Феноменов (не Прорывов; правило одного переброса на тест сохраняется).",
        "Стойкость",
        [
          "wp",
          "defence"
        ]
      ],
      [
        "Psychic Lash / Психический Хлыст",
        2,
        "бPR 4",
        "1 раз за Раунд, когда атакующая психосила Примарис-Псайкера наносит урон в Магнитуду Орде (корбук, стр. 54), он может добровольно принять 1 уровень Усталости, чтобы протянуть разряд по строю врага и нанести Орде дополнительно +½ эPR (окр.▲) урона в Магнитуду.",
        "Доблесть",
        [
          "wp",
          "offence"
        ]
      ],
      [
        "Lightning Arc / Дуга Молний",
        2,
        "бPR 4",
        "1 раз за Раунд, до броска психотеста одной атакующей психосилы с типом урона E, Примарис-Псайкер может перевести поток в электрокинетическую дугу ценой штрафа −20 на психотест (если психосила имеет свойства Spray, Blast или наносит несколько попаданий, он дополнительно принимает 1 уровень Усталости): при успехе атака приобретает свойство Shocking и увеличивает Pen на +½ бPR (окр.▲).",
        "Доблесть",
        [
          "wp",
          "psyker"
        ]
      ],
      [
        "Nightshroud / Ночной Покров",
        3,
        "бPR 5, психосила Mist Shroud",
        "Когда Примарис-Псайкер манифестирует и активно поддерживает психосилу Mist Shroud / Саван Тумана (корбук, стр. 297, с обычной ценой −1 тPR на поддержание), он сгущает туман в непроглядную психическую тень: вместо базового штрафа дыма (−20 стрельба / −10 рукопашная; корбук, стр. 34) облако накладывает на противников внутри или атакующих сквозь него штраф Тьмы (−30 стрельба / −20 рукопашная; корбук, стр. 34), а ауспексы, фотовизоры и тепловизоры ниже Best.Q не пробивают эту завесу. Союзники, выбранные при манифестации Mist Shroud, видят сквозь облако свободно.",
        "Прозрение",
        [
          "wp",
          "defence"
        ]
      ],
      [
        "Vortex of the Scholastica / Буря Схоластики",
        3,
        "бPR 6, психосила Psychic Maelstrom",
        "1 раз за бой, манифестируя Psychic Maelstrom (или иную атакующую психосилу со свойствами Spray или Blast) в Усиленном режиме, Примарис-Псайкер расширяет угол Spray до 60° (либо увеличивает Blast на +2) и вынуждает задетую Орду немедленно пройти тест на Психологический Урон (корбук, стр. 54, W + Магнитуда), даже если её потери за Раунд составили менее 25%.",
        "Доблесть",
        [
          "wp",
          "psyker"
        ]
      ]
    ]
  },
  {
    "name": "Мастер Хора",
    "god": "",
    "race": "Человек",
    "group": "Санкционированные Мистики",
    "req": "Раса Человек; архетип Астропат (или псайкер с трейтом Soul-Bound (Император), корбук, стр. 110); W 45, бPR 3; Command+10, Psyniscience+20, Forbidden Lore (Psykers)+10; психосилы Astral Telepathy и Astral Listener (корбук, стр. 298).; 2000 xp",
    "lore": "Хранитель Астропатического Шпиля и дирижёр Хорового Слияния Душ. Старший астропат крепости, планетарного ретранслятора или флагмана не перекрикивает Варп в одиночку: он сводит десятки душесвязанных голосов в единый строй, вычищает мусор из межзвёздных снов и даже вдали от башни умеет собрать соратников в общий ритм воли.",
    "become": "Адептус Астра Телепатика возводит испытанного астропата в сан Мастера Хора, вверяя ему шпиль связи, ретрансляционную станцию или корабельный хор из пяти и более астропатов. При вступлении в должность он проходит обряд Сонастройки Камертона, связывая своё эхо в Имматериуме с душами подчинённых хористов.",
    "charBonus": "+5 W, +3 F",
    "freeTalents": "Psy Rating (×1) (корбук, стр. 97; в пределах базового W.b — при достижении предела откладывается до роста W.b или компенсируется талантом Ур. 3 из группы Псайкана / «Санкционированная Псайкана» по главе III), Chorister (глава IV), Iron Discipline (корбук, стр. 90)",
    "costOfPath": "Цена сана (Бремя Слияния): Связь душ обоюдоостра. Всякий раз, когда астропат, находящийся в активном Психическом Хоре с Мастером Хора, погибает или впадает в необратимое безумие, Мастер Хора обязан пройти тест W+0, иначе получает 1 уровень Усталости и 1 очко Безумия",
    "gear": "церемониальный Force Staff (Good.Q) (корбук, стр. 165, 213) с серебряным камертоном-навершием, пентаграмматические вериги хора (+10 к тестам создания Святых Оберегов, глава V, и к тестам против Одержимости), ретрансляционные скрижали с рельефной записью (+10 к Scholastic Lore (Cryptology) при дешифровке в стационарном хоре)",
    "traits": [
      [
        "Дирижёр Хорового Слияния / Conductor of the Choir",
        "• Мастер Хора сводит чужую волю в единый канал как в ретрансляционной башне, так и на выездных заданиях:\n• При использовании Пути Силы «Психический Хор» (корбук, стр. 291) и «Хор Империума» (глава V) потолок его суммарного бPR от хористов равен W.b + 1 за каждую ступень Command выше +0 (вместо P.b + Forbidden Lore (Warp)), но не превышает удвоенного собственного бPR. Его талант Chorister (глава IV) действует и в роли Хормейстера: пока с ним связан хотя бы 1 хорист, сам Мастер Хора дополнительно добавляет +1 к суммарному бPR Хора (в пределах этого потолка). При отправке, приёме или расшифровке астропатических посланий (корбук, стр. 298) во главе хора из 5+ Астропатов Мастер Хора снижает бросок по Таблице Искажений (глава V) на −2 (минимум 1), а временный урон в W от провала теста T+0 за особо важное послание (глава V) распределяется по 1 пункту между согласными участниками хора по выбору Мастера Хора (минимум 1 пункт обязан принять сам Мастер Хора при его провале). Унисон Воли (вне башни): если рядом нет других Астропатов, Мастер Хора может за 1 минуту распева (или Полудействие в бою) связать до F.b согласных союзников в прямой голосовой слышимости своего Командного Присутствия (без вокса) в ритмический унисон до конца боя или сцены (даже не-псайкеров; не занимает слот Пути Силы, но не совмещается с одновременным Психическим Хором). Участники не добавляют PR, но пока слышат его и не находятся в Панике или Оглушении, его психотесты Телепатии и Астропатии получают +5 за каждых 2 участников (максимум +15), а любая его телепатическая психосила поддержки типа Изменение (X) (Mind Link, Inspire и\n• аналоги; корбук, стр. 321) может охватить на +2 цели больше обычного предела."
      ],
      [
        "Ретранслятор Астрального Эха / Harmonic Relay",
        "Мастер Хора принимает и пересылает шквал межзвёздных снов без обычного выгорания:\n• После сеанса Astral Listener (корбук, стр. 298) период его духовного истощения сокращается вдвое — до 12 − ½ W.b (окр.▼) часов (минимум 1 час), а при работе во главе хора из 4+ астропатов он вовсе не теряет способности манифестировать психосилы после прослушивания. 1 раз за сцену, получив результат 1–8 по Таблице Искажений (глава V), Мастер Хора может немедленно пройти тест Scholastic Lore (Cryptology)+0 (или Psyniscience+0) и за каждые 2 Успеха сдвинуть результат Искажения на 1 ступень вверх к меньшему искажению (уход ниже 1 полностью очищает послание). Психосилы Astropathic Choir и Astral Aegis (корбук, стр. 298) открываются ему для изучения на 1 бPR раньше стандартного порога (при бPR 4+ и бPR 6+ соответственно)."
      ],
      [
        "Живой Буфер Хора / Choral Conduit",
        "Хор держит перегрузку Имматериума сообща, принимая отдачу на общие плечи:\n• Когда Мастер Хора получает Усталость от манифестации психосил Астропатии или Телепатии, находясь в активном Психическом Хоре, он может перенести 1 уровень Усталости на согласного хориста (если итоговая Усталость хориста остаётся строго ниже его порога потери сознания T.b + W.b; корбук, стр. 43). 1 раз за бой (или сеанс астропатии), когда в активном Психическом Хоре («Хор Империума», глава V) случается Прорыв Варпа, Мастер Хора может сбить волну усилиями согласных хористов: каждый согласный хорист принимает 1 уровень Усталости, снижая итоговый бросок по таблице Прорывов на −5 за каждого такого хориста (максимум −25; совместимо с базовым делением урона Хора Империума, но не при перенаправлении Прорыва на одного хориста по корбуку, стр. 291). Умышленное сжигание живых хористов ради малозначимой или корыстной цели влечёт Прегрешение (глава I)."
      ]
    ],
    "talents": [
      [
        "Choir Rota / Посменный Хор",
        1,
        "Нет",
        "Грамотное чередование вахт позволяет хору из 5+ астропатов под его началом вести круглосуточный приём и отправку посланий сутками без накопления истощения. Сам Мастер Хора снимает 1 уровень Усталости от Астропатии за 30 минут медитации вместо часа.",
        "Стойкость",
        [
          "fel",
          "social"
        ]
      ],
      [
        "Choir Discipline / Камертон Чистоты",
        2,
        "Нет",
        "1 раз за игровую сессию при броске 1d10 по Таблице Искажений (глава V) Мастер Хора может перебросить результат и выбрать меньшее искажение (правило одного переброса на бросок сохраняется). Если зал хора защищён Святыми Оберегами (глава V), бросок Искажения дополнительно получает −1.",
        "Чистота",
        [
          "wp",
          "psyker"
        ]
      ],
      [
        "Bound Chorus / Связанный Унисон",
        2,
        "Iron Discipline",
        "Все участники его Психического Хора и Унисона Воли получают +10 к тестам против Страха, Шока и вражеских ментальных психосил (не-Астропаты среди них — также +10 против Демонической Одержимости). Кроме того, когда внутри активного Психического Хора с Мастером Хора случается Прорыв Варпа, защита трейта Soul-Bound (корбук, стр. 110: два броска по таблице Прорывов с выбором результата) распространяется на всех не-душесвязанных союзных псайкеров этого Хора.",
        "Вера",
        [
          "wp",
          "defence"
        ]
      ],
      [
        "Voice Across the Sector / Голос Сквозь Сектор",
        3,
        "бPR 4, психосила Astropathic Choir",
        "Возглавляя стационарный хор из 15+ Астропатов (или флагманский хор с ретранслятором), Мастер Хора пробивает Astral Telepathy через два соседних сектора или в пределах Сегментума без промежуточной ретрансляции. Обязательный тест T+0 за особо важное послание (глава V) он заменяет получением 2 уровней Усталости (риск потери 1 W при 96–00 на психотесте сохраняется).",
        "Вера",
        [
          "wp",
          "psyker"
        ]
      ],
      [
        "Astral Interception / Астральный Перехват",
        3,
        "бPR 5, Scholastic Lore (Cryptology)+10",
        "Во время сеанса Astral Listener (корбук, стр. 298) Мастер Хора может прослушать чужие эхо в пределах звёздной системы тестом Psyniscience−20 (+10 в Хоре из 5+ астропатов): при успехе он перехватывает копию чужого астропатического послания, не прерывая доставку (для подмены нужна Astral Deception, корбук, стр. 298). Расшифровка символов требует отдельного теста Dream Deciphering или Scholastic Lore (Cryptology)−10.",
        "Прозрение",
        [
          "per",
          "psyker"
        ]
      ]
    ]
  },
  {
    "name": "Корабельный Астропат",
    "god": "",
    "race": "Человек",
    "group": "Санкционированные Мистики",
    "req": "Раса Человек; архетип Астропат; W 40, бPR 2; Operate (Voidship)+0, Navigation (Warp)+0 или Navigation (Stellar)+0 (корбук, стр. 59–60); не менее одного пережитого варп-перехода на борту имперского судна.; 1500 xp",
    "lore": "Слухач пустоты, напарник Навигатора и сторож Поля Геллера. Он слышит дрожь защитного купола раньше когитаторов мостика, держит пеленг на Астрономикон сквозь бури и так же чутко ловит проколы Завесы, телепортационные вспышки и демонический гул на абордажах и планетарных высадках.",
    "become": "Астропат приносит присягу капитану корабля Имперского Флота, Вольного Торговца или Чёрного Корабля и проходит недельную сонастройку с корабельным генератором Поля Геллера, астропатической капеллой и шпилем Навигатора, вживляя ритм судна в собственное Пси-Чутьё.",
    "charBonus": "+5 W, +3 P",
    "freeTalents": "Light Sleeper (корбук, стр. 64), Psychic Locus (корбук, стр. 95 — без требования Meditation), Unshakeable Will (корбук, стр. 93)",
    "gear": "Void Suit (Good.Q) (корбук, стр. 228) со встроенной астропатической гарнитурой-фокусом, медный камертон-хронометр (+5 к тестам Navigation (Warp) и Psyniscience при оценке временных аномалий Варпа), корабельная верительная печать связи",
    "traits": [
      [
        "Песнь Поля Геллера / Song of the Gellar Field",
        "Корабельный Астропат слышит малейшее напряжение границы между Материумом и Эмпиреями — как на орбите, так и на поверхности планеты:\n• На борту в Варпе: за 1 полный Раунд до пробоя Поля Геллера, демонического вторжения в отсек или аномалии перехода Астропат слышит диссонанс и успевает поднять тревогу, предотвращая статус Врасплох для себя и всех членов экипажа на вокс-связи. Количество очков Безумия, получаемых им от варп-переходов и пробоя Поля Геллера (глава VII), уменьшается вдвое (округление вниз, минимум 1). На планете и на абордажах: Астропат пассивно ощущает любые проколы Завесы в радиусе бPR × 15 м — приближающуюся телепортацию (за 1 Раунд до выхода, с определением точки материализации с точностью до 5 м), активные ритуалы Призыва, перегрузку Поля Стабилизации Варпа (глава V) и скрытых демонов в Истинной Форме, получая +10 к Psyniscience и +1 к Инициативе в бою с такими угрозами."
      ],
      [
        "Сонастройка с Навигатором / Beacon of the Void",
        "Привычка часами ловить отблеск Астрономикона делает Астропата надёжным помощником Навигатора и хранителем корабельного локуса:\n• Пока корабль идёт сквозь Варп, Навигатор (или штурман), работающий в связке с Корабельным Астропатом, получает +10 к тестам Navigation (Warp). Кроме того, 1 раз за варп-переход Астропат может войти в глубокий транс (приняв 1 уровень Усталости), чтобы позволить Навигатору перебросить проваленный тест Navigation (Warp). При применении таланта Psychic Locus (корбук, стр. 95) его родной корабль считается постоянно запомненным Локусом сверх обычного лимита (не стирает настройку на планетарную местность и охватывает весь корпус судна независимо от предела P.b × 100 м). Этот корабельный Локус обладает постоянным\n• запасом Успехов, равным P.b Астропата, и работает по штатной механике Psychic Locus: снижение броска по таблице Феноменов на Успехи × 5 с уменьшением текущего запаса на 1 после каждого применения; потраченные Успехи восстанавливаются по 1 за каждые сутки на борту в реальном космосе либо полностью при 8-часовой перенастройке."
      ],
      [
        "Пеленг Глубокой Пустоты / Void-Echo Bearing",
        "• Корабельный Астропат пробивает астральные бури в открытом космосе и держит безошибочный пеленг на маяки во время высадок:\n• Отправляя Astral Telepathy (корбук, стр. 298) с борта одиночного корабля в пустоте либо с поверхности планеты, отрезанной варп-штормом или орбитальной блокадой, он игнорирует до −20 штрафов за изоляцию и помехи и не получает штрафа Искажения за отсутствие планетарного ретранслятора. Высадочный Пеленг: потратив 1 минуту (или Полное Действие в бою) и пройдя тест Psyniscience+0, Астропат берёт безошибочный пеленг на знакомый ориентир — свой корабль на орбите, союзного Астропата или Навигатора, либо мощный очаг Варпа в пределах бPR × 5 км (или на орбите той же планеты), определяя направление, примерную дистанцию и наличие опасных возмущений Варпа над целью. Отряд, идущий по его пеленгу, получает +10 к Navigation (Surface/Stellar)."
      ]
    ],
    "talents": [
      [
        "Distress Beacon / Послание Бедствия",
        1,
        "Нет",
        "Когда корабль или отряд на поверхности оказывается в неминуемой смертельной опасности, Корабельный Астропат отправляет короткий сигнал бедствия (Astral Telepathy) вдвое быстрее обычного — за 10 − ½ P.b (окр.▼) мин (минимум 1 мин) и без прохождения теста T+0 на потерю W (глава V; 1 уровень Усталости начисляется как обычно).",
        "Вера",
        [
          "wp",
          "psyker"
        ]
      ],
      [
        "Astral Tether / Астральный Трос",
        2,
        "Психосила Astral Listener",
        "Астропат способен вылавливать и посылать короткие астропатические сообщения, находясь на борту корабля внутри Варпа (что обычно невозможно), проходя психотест со штрафом −20 вместо автоматического провала.",
        "Прозрение",
        [
          "per",
          "psyker"
        ]
      ],
      [
        "Daemon Scent / Чуткость к Скверне",
        2,
        "Psyniscience+20",
        "На борту своего корабля (или в пределах активного наземного Psychic Locus) Астропат получает +20 к Psyniscience на обнаружение демонов, Одержимых, еретических алтарей и скрытых варп-разрывов, а также автоматически различает истинное психическое эхо сквозь иллюзии и Tangle Weave (корбук, стр. 296) с эPR ≤ бPR.",
        "Прозрение",
        [
          "per",
          "defence"
        ]
      ],
      [
        "Gellar Whisper / Шёпот Геллера",
        3,
        "бPR 3",
        "1 раз за варп-переход (приняв 2 уровня Усталости) Астропат сглаживает рябь Поля Геллера, смещая выпавший результат таблицы событий варп-перехода на соседнюю строку по выбору. В наземном бою 1 раз за бой тем же усилием (2 Усталости, Реакция) он укрепляет один защитный барьер (Поле Стабилизации Варпа, Святой Оберег из главы V или Psychic Barrier, корбук, стр. 297) в пределах бPR × 5 м, отменяя 1 попытку демона или психосилы разрушить его.",
        "Стойкость",
        [
          "wp",
          "defence"
        ]
      ],
      [
        "Voice in the Storm / Голос в Шторме",
        3,
        "бPR 4, Navigation (Warp)+0",
        "Если Навигатор судна погиб, выведен из строя или потерял свет Астрономикона в варп-буре, Корабельный Астропат способен вести корабль к ближайшему имперскому астропатическому хору, используя собственное Psyniscience вместо Navigation (Warp) со штрафом −20.",
        "Вера",
        [
          "wp",
          "fieldcraft"
        ]
      ]
    ]
  },
  {
    "name": "Боевой Астропат",
    "god": "",
    "race": "Человек",
    "group": "Санкционированные Мистики",
    "req": "Раса Человек; архетип Астропат; W 40, I 40, бPR 2; Common Lore (War)+0, Scholastic Lore (Tactica Imperialis)+0; психосила Thought Sending или Mind Link (Телепатия; корбук, стр. 318, 321).; 1500 xp",
    "lore": "Офицер телепатической связи и глушения вражеских умов. Приписанный к штабу полка или штурмовой ячейке, Боевой Астропат заменяет уязвимые вокс-каналы: приказы идут сквозь радиопомехи и поля Haywire прямо в сознание бойцов, сводят сектора огня и одновременно топят вражеских командиров в белом ментальном шуме.",
    "become": "После ускоренного военно-тактического курса при штабе Астра Милитарум или оперативной группе Инквизиции Астропат осваивает армейские шифры, привязку к штабным вокс-узлам и техники телепатического подавления вражеских каналов связи.",
    "charBonus": "+3 W, +3 I",
    "freeTalents": "Vox Discipline (глава IV), Combat Formation (корбук, стр. 62)",
    "freePowers": "Mind Link (корбук, стр. 321; если уже изучена — взамен выдаётся Inspire, корбук, стр. 321, при выполнении требований либо 150 xp целевого кредита на изучение психосил Телепатии)",
    "gear": "Full Flak Armour (Good.Q) (корбук, стр. 229), Laspistol (Good.Q) (корбук, стр. 175), тактический Dataslate (корбук, стр. 253) со шрифтом Брайля и аудиовыводом, защищённый штабной вокс-передатчик",
    "traits": [
      [
        "Психический Вокс-Контур / Psychic Vox-Net",
        "• В начале боя (или заранее, за 1 минуту настройки) Боевой Астропат без психотеста и без штрафа к тPR разворачивает закрытую телепатическую сеть между собой и до W.b согласными союзниками в радиусе бPR × 500 м:\n• Приказы, Короткие и Детальные Команды (корбук, стр. 51–52) и Доктрины, передаваемые по контуру, нельзя перехватить обычными вокс-средствами и заглушить полями Haywire или электронными помехами. Командир, включённый в контур, передаёт своё Командное Присутствие участникам сети независимо от слышимости голоса (лимит численности подчинённых F.b × 2 / F.b × 20 и лимит Max.У от Риска 1–5 по корбуку, стр. 51–52, сохраняются). Цена Контура: когда участник сети погибает или получает Критический Эффект в голову, Боевой Астропат обязан пройти тест W+0, иначе получает 1 уровень Усталости от ментальной отдачи (не чаще 1 раза за Раунд). Попадание участника в ауру Парии (корбук, стр. 6) мгновенно отключает его от сети до выхода из неё."
      ],
      [
        "Тактическая Синхронизация / Tactical Thought-Sync",
        "• Пока активен Психический Вокс-Контур, Боевой Астропат 1 раз за Раунд в свой Ход за Полудействие может перевести внимание сети в один из двух манёвров (без психотеста, если в области нет сильных варп-помех; эффекты не складываются сами с собой и с бонусами другой Синхронизации):\n• Наведение Огня: выбирает 1 противника, которого видит хотя бы один участник сети. До начала следующего Хода Астропата 1 другой участник сети получает +10 BS по этой цели (при условии прямой видимости цели самим стрелком) и снижает штраф за частичное укрытие или дым на 10 — либо может атаковать невидимую для себя цель, которую видит союзник в сети, со штрафом −20 вместо слепой стрельбы, если между ними нет сплошной непробиваемой преграды. Ментальный Подпор: укрепляет разум 1 участника сети в пределах бPR × 20 м, даруя ему +15 к следующему тесту против Страха, Подавления или вражеской ментальной психосилы до начала следующего Хода Астропата."
      ],
      [
        "Психические Помехи / Static of the Blind",
        "• Боевой Астропат глушит вражеское командование так же безжалостно, как прикрывает своё:\n• 1 раз за Раунд за Полудействие он обрушивает резкий телепатический «белый шум» на одного вражеского офицера, связиста или псайкера в пределах бPR × 15 м, находящегося в прямой видимости либо в зоне активного психического контакта или обнаружения (ментальный психический эффект: блокируется нуль-полем Парии, Психическим Капюшоном и бонусами\n• Strong Minded; Встречный тест Psyniscience+0 против W+0 цели). При победе цель до конца своего следующего Хода теряет возможность отдавать Короткие и Детальные Команды, пользоваться воксом и поддерживать телепатические связи с союзниками, а её тесты Command и психотесты получают штраф −10 (дополнительно −5 за каждые 2 Успеха сверх первого, максимум −20). Адаптация к шуму: каждая повторная попытка применить Психические Помехи против той же цели в том же бою даёт цели накопительный бонус +10 к W; Астропат может добровольно принять 1 уровень Усталости, чтобы продавить адаптацию и игнорировать этот накопленный бонус цели в текущий Раунд."
      ]
    ],
    "talents": [
      [
        "Instant Dispatch / Мгновенная Передача",
        1,
        "Нет",
        "Командир, отдающий приказы через Психический Вокс-Контур из тыла (Риск 1; корбук, стр. 51), повышает свой потолок Max.У с 3 до 5. Кроме того, 1 раз за Раунд Боевой Астропат может Свободным действием перехватить и ретранслировать в контур Короткую Команду (корбук, стр. 52) союзного командира, находящегося вне контура (принятую по воксу или услышанную лично), либо продублировать Короткую Команду «Личная Команда» командира из контура на второго участника сети с теми же Успехами.",
        "Чистота",
        [
          "int",
          "social"
        ]
      ],
      [
        "Battle Augury / Боевое Предвидение",
        2,
        "Combat Formation",
        "В начале боя (сразу после бросков Инициативы, если отряд не застигнут Врасплох) Боевой Астропат проходит тест Psyniscience+0: для числа участников Психического Вокс-Контура, равного числу Успехов (максимум W.b), бонус Combat Formation возрастает до +2 к Инициативе на весь бой (дополнительно +1 поверх Combat Formation), и они не считаются застигнутыми Врасплох от засад, замеченных любым участником сети.",
        "Прозрение",
        [
          "per",
          "fieldcraft"
        ]
      ],
      [
        "Read the Enemy / Чтение Замысла",
        2,
        "бPR 3, Scholastic Lore (Tactica Imperialis)+10",
        "1 раз за бой за Полудействие Астропат прощупывает замысел вражеского командира в радиусе бPR × 30 м (Встречный тест Psyniscience+0 против W+0): при победе Мастер раскрывает основной тактический приказ врага на текущий Раунд (фокус огня, манёвр, засада или отход), а все участники Психического Вокс-Контура получают +10 к Избеганию (Dodge/Parry) от атак этого командира и его непосредственных подчинённых до конца Раунда.",
        "Прозрение",
        [
          "per",
          "psyker"
        ]
      ],
      [
        "Mind-Shield Lattice / Оплетение Щитом",
        3,
        "бPR 4",
        "Все участники Психического Вокс-Контура в пределах бPR × 15 м от Астропата получают пассивный бонус +10 к тестам против Страха, Подавления и ментальных психосил. При применении Ментального Подпора бонус выбранной цели возрастает до +20 и даёт 1 переброс проваленного встречного теста против контроля разума (не складывается с Strong Minded, корбук, стр. 100).",
        "Стойкость",
        [
          "wp",
          "defence"
        ]
      ],
      [
        "Triangulated Overwatch / Сетевой Караул",
        3,
        "бPR 4",
        "Когда участник Психического Вокс-Контура держит Караул (Overwatch; корбук, стр. 35), Астропат сводит его прицел с глазами наблюдателя из сети: стрелок получает +10 BS по целям в пределах своего сектора 45°, которых видит сам и которые одновременно подсвечены союзником в сети (по цели, видимой только союзнику в сети без прямой видимости самого стрелка, он может стрелять со штрафом −20 вместо слепой стрельбы, если нет сплошной непробиваемой преграды). Кроме того, при стрельбе из оружия с RoF ≥ 2 стрелок может сделать 1 дополнительный одиночный выстрел в Карауле сверх лимита ½ BS.b (строго не более наибольшего RoF оружия, корбук, стр. 35; не чаще 1 раза за Раунд на всю сеть).",
        "Прозрение",
        [
          "per",
          "finesse"
        ]
      ]
    ]
  },
  {
    "name": "Астропат-Трансцендент",
    "god": "",
    "race": "Человек",
    "group": "Санкционированные Мистики",
    "req": "Раса Человек; архетип Астропат с трейтом Soul-Bound (Император); W 60, бPR 6, Inf 35; Psyniscience+30, Forbidden Lore (Warp)+20; Порча (Cor) не выше 20; десятилетия безупречной службы Адептус Астра Телепатика (либо не менее сотни отправленных межзвёздных посланий и пережитый прямой отблеск Астрономикона).; 3500 xp",
    "lore": "Полый Сосуд Астрономикона. Лишь единицы из миллионов Астропатов доживают до этого чина, не сгорев за десятилетия связи. Их кожа высохла до хрупкого пергамента, кости стали лёгкими, как у птицы, но выжженная душа держит Свет Императора напрямую — обращая Варп в ослепительное белое пламя ценой остатков собственной плоти.",
    "become": "Конклав Схоластика Псайкана признаёт старца Трансцендентом и скрепляет его сан личной печатью Терры. Отныне он стоит вне обычной полковой и флотской субординации, отвечая лишь перед Верховным Магистром Адептус Астра Телепатика, Лордами-Инквизиторами и самим Золотым Троном.",
    "charBonus": "+10 W, −5 T, −5 S",
    "freeTalents": "Psy Rating (×1) (корбук, стр. 97; в пределах базового W.b — при достижении предела откладывается до роста W.b или компенсируется талантом Ур. 3 из группы Псайкана / «Санкционированная Псайкана» по главе III), Mental Fortitude (корбук, стр. 68), Warp Ward (глава IV)",
    "freeTraits": "Unnatural W (+1) (корбук, стр. 110; Unnatural W не увеличивает максимальный Пси-Рейтинг — предел бPR по-прежнему считается от базового W.b)",
    "costOfPath": "Цена Пути (Иссушение Сосуда): Тело Трансцендента надломлено и иссушено. Он не может носить жёсткую (Hard), тяжёлую (Heavy) или силовую броню (только робы, мягкую броню и защитные поля; как у Дикого Псайкера, корбук, стр. 139), а его максимум Ран навсегда уменьшается на −2 (не ниже 5). Если его Порча подни- мается до Cor 21+, все три трейта этого архетипа гаснут (при сохранении телесных ограничений) до полного очищения до Cor ≤ 20",
    "gear": "печать Трансцендента Терры (+10 к Давлению и Реквизиции в структурах Адептус Астра Телепатика и Имперского Флота), реликтовый Force Staff (Best.Q) (корбук, стр. 165, 213) с вплавленным осколком терранского психокварца",
    "traits": [
      [
        "Полый Сосуд Астрономикона / Hollow Vessel of the Astronomican",
        "Выжженная светом Трона душа пропускает Варп с ослепительной, безжалостной чистотой — ценой разрушения смертной оболочки:\n• При манифестации психосил в Безопасном режиме (корбук, стр. 289) Трансцендент рассчитывает эPR как тPR − 2 (вместо ½ тPR, минимум 1). Сжигание Сосуда (2 раза за бой, не чаще 1 раза за Раунд): при манифестации любой психосилы Астропатии, Телепатии, Прорицания или Тауматургии в Обычном или Усиленном режиме Трансцендент может добровольно принять 1d5 временного урона в T. Этот урон вызван духовным выгоранием сосуда и не снимается психосилами, химией, бионикой или талантами вроде Meditation (корбук, стр. 95) — он восстанавливается исключительно естественным полным покоем по 1 пункту за сутки; при падении T до 10 и ниже Трансцендент немедленно теряет сознание на 1d5 часов. Взамен Трансцендент: увеличивает эPR этой психосилы на +2; снижает бросок вызванного ею Феномена на −15 (не складывается с модификатором Психического Ошейника из главы V — применяется лучший бонус; если итоговый результат остался ниже 75 и не перешёл в Прорыв, Варп-Шок в 1 очко Порчи не начисляется)."
      ],
      [
        "Отблеск Золотого Трона / Radiance of the Golden Throne",
        "Рядом с Трансцендентом отступает тень Варпа, а его обнажённый взгляд обжигает Нерождённых:\n• Негасимый Маяк: сам Трансцендент и союзники-лоялисты в радиусе бPR × 3 м получают +10 к тестам против Порчи и Демонической Одержимости (не складывается с Ореолом Святости Благословлённого — применяется лучший бонус).\n• Вспышка Астрономикона (1 раз за бой, Полное действие): срывая повязку с пустых глазниц и принимая 2 уровня Усталости, Трансцендент выпускает волну белого света в радиусе бPR × 3 м: все демоны с трейтом Warp Instability (корбук, стр. 110) в области обязаны немедленно пройти тест Warp Instability со штрафом −15, а при провале дополнительно получают 1d10 + бPR E (Sanctified) непоглощаемого урона; все Одержимые (корбук, стр. 129–131) и иные демонические вместилища без Warp Instability в области обязаны пройти тест W−15, иначе получают 1d10 + бPR E (Sanctified) непоглощаемого урона, а управляющий телом демон проходит тест W−15 (встречный против носителя, если тот в сознании) — при провале его Проявление и Дары Одержимого срываются до конца следующего Хода; все поддерживаемые вражеские психосилы в этой зоне с эPR ниже бPR Трансцендента требуют от своего псайкера немедленного теста W−10 или развеиваются."
      ],
      [
        "Взор Сквозь Пелену / Sight of Pure Souls",
        "• Трансцендент давно перестал видеть камень и железо — перед ним горят только отражения душ в Варпе:\n• Радиус его врождённого психического зрения (Астропат, глава II) расширяется до бPR × 10 м, и в пределах этого радиуса слепота не накладывает штрафов на Awareness, Scrutiny и наведение психосил по обладающим душой целям. 1 раз за сцену за Полудействие, всмотревшись в одно существо в поле своего психического зрения (Встречный тест Psyniscience+0 против W+0 цели), он безошибочно узнаёт, имеет ли цель Порчу 20+, скрытый дар Psyker, Демоническую Одержимость или Метку Бога Хаоса (иллюзии и маскировка ниже его бPR душу не скрывают). Слепое Пятно: существа и машины без души (Парии, боевые автоматоны, безмозглые сервиторы, механизмы и некронские конструкты) видятся ему как бесформенные провалы пустоты. Против них сохраняются полные штрафы статуса Ослеплённый (автопровал BS, −30 WS и тестов зрения; атаки таких врагов считаются Незримыми, корбук, стр. 43), если союзники не подсказывают их точное положение."
      ]
    ],
    "talents": [
      [
        "Choir of One / Хор Одного",
        2,
        "Нет",
        "Голос Трансцендента в Эмпиреях равен целому шпилю: отправляя или принимая астропатические послания (корбук, стр. 298) в одиночку, он снижает бросок по Таблице Искажений (глава V) на −2 и получает +15 к тесту T+0 за особо важное послание.",
        "Стойкость",
        [
          "wp",
          "psyker"
        ]
      ],
      [
        "Empyreal Anchor / Эмпирейный Якорь",
        2,
        "бPR 6",
        "1 раз за сцену, когда союзник в пределах бPR × 5 м проваливает тест против Страха, Шока или Демонической Одержимости, Трансцендент может Реакцией (приняв 1 уровень Усталости) перехватить ментальный удар на свой разум, позволив союзнику перебросить тест с бонусом +15.",
        "Прозрение",
        [
          "wp",
          "defence"
        ]
      ],
      [
        "Soul Beacon / Маяк Души",
        3,
        "бPR 7",
        "Санкционированные псайкеры-лоялисты в радиусе бPR × 5 м от Трансцендента (включая его самого) могут опираться на его свет Астрономикона: каждый такой псайкер 1 раз за бой может перебросить бросок по таблице Феноменов (но не Прорывов; правило одного переброса на бросок сохраняется).",
        "Вера",
        [
          "wp",
          "psyker"
        ]
      ],
      [
        "Witness of the Throne / Свидетель Трона",
        3,
        "Inf 45",
        "1 раз за игровую сессию после часа безмолвной медитации (ценой 1 уровня Усталости) Трансцендент обращает взор к Астрономикону: Мастер даёт ему правдивое символическое видение о ближайшей смертельной угрозе, скрытом предателе или точке истончения Завесы в текущей миссии. Видение может быть иносказательным, но никогда не бывает ложным.",
        "Вера",
        [
          "per",
          "psyker"
        ]
      ],
      [
        "The Last Message / Последнее Послание",
        3,
        "бPR 7",
        "В миг своей окончательной гибели (если Трансцендент отказывается от Чудесного Спасения и осознанно принимает Мученичество, глава I) он высвобождает остаток своей души: без психотеста, без Феноменов и без Искажения отправляет кристально чистое послание через весь Сегментум — вплоть до Святой Терры, а вспышка его ухода наносит всем демонам в радиусе бPR × 5 м 2d10 + бPR E (Sanctified) непоглощаемого урона.",
        "Вера",
        [
          "wp",
          "social"
        ]
      ]
    ]
  },
  {
    "name": "Сестра Тишины",
    "god": "",
    "race": "Человек (Пария, только женщины)",
    "group": "Санкционированные Мистики",
    "req": "Раса Человек (только женщины, субраса Пария; корбук, стр. 6); WS 40 или BS 40, W 40; Linguistics (Thoughtmark / Мыслезнак)+0 или Linguistics (Battle Cant)+10; принятие Обета Безмолвия (Oath of Tranquility) и посвящение в кадр Безмолвного Сестринства на Чёрном Корабле или в Крепости Сомнус.; 2500 xp",
    "lore": "Нуль-Дева Безмолвного Сестринства, клинок Охоты на Ведьм и страж Чёрных Кораблей. Рождённая Парией без отражения в Варпе, Сестра Тишины навечно отреклась от голоса и любых милостей Судьбы. Её опора — жёсткая выучка Брони Врантин, позволяющая сжимать и раскрывать бездну нуль-поля прямо в схватке, бесшумный язык жестов Мыслезнак и ремесло трёх боевых кадров Ордена.",
    "become": "Рекрут-Пария проходит годы безмолвного обучения в рядах Анафемы Псайкана — сперва как послушница, ещё сохраняющая право речи для связи с внешним миром, а затем приносит нерушимый Обет Безмолвия, получает подогнанную Броню Врантин и вступает в один из трёх боевых кадров Сестринства.",
    "charBonus": "+5 WS или +5 BS, +5 W",
    "freeTalents": "Fearless (корбук, стр. 93), Hatred (Псайкеры / Ведьмы, Демоны) (корбук, стр. 77; засчитывается как Hatred (Ведьмы) для Purge the Witch, глава IV), Linguistics (Thoughtmark / Мыслезнак)+10 (если ещё не изучен или на ступени +0)",
    "costOfPath": "Цена Пути (Анафема Судьбы и Обет Безмолвия): Как истинный Пария (корбук, стр. 6), Сестра Тишины не может обладать True Faith и творить Чудеса Веры, её Cor навсегда остаётся 0, и ни одна способность этого архетипа не использует Очки Судьбы. Нарушение Обета Безмолвия (устная речь без прямого приказа именем Золотого Трона или крайней смертельной необходимости) — тяжкое Прегрешение (−1d5 Inf). Выбор Кадра Анафемы Псайкана (выбирается один раз при вступлении в архетип; определяет профильную характеристику, владение и кадровое оружие): Бдительная (Vigilator) — штурмовой палач с двуручным клинком: +5 WS, +5 W; таланты Exotic Weapon Training (Executioner Greatblade) (корбук, стр. 86) и Melee Training (Меч) (корбук, стр. 86); оружие — Executioner Greatblade / Клинок Палача (глава VIII: 2р [Бл], Меч, Rng 3–6, 2d10+6 E, Pen 7, Power Field, Proven (2)). Прокуратор (Prosecutor) — стрелковая стража и конвой Чёрных Кораблей: +5 BS, +5 W; таланты Exotic Weapon Training (Vratine Boltgun) (корбук, стр. 86) и Rapid Reload (корбук, стр. 63); оружие — Vratine Boltgun / Вратинский Болтер (глава VIII: 100 м, S/3/–, 1d10+6 X, Pen 4, Clip 24, Rld 1, Tearing, Reliable). Охотница на Ведьм (Witchseeker) — зачистка колдовских гнёзд огнём: +5 BS, +5 W; таланты Weapon Training (Flame) (корбук, стр. 86) и Purge the Witch (глава IV); оружие — Flamer (Best.Q) (корбук, стр. 182: 20 м, S/–/–, 1d10+6 E(Fl), Pen 2, Clip 6, Rld 2, Flame, Spray, Linger (1d5)) и 2 Psyk-out Grenades / Психо-Аут Гранаты (глава VIII)",
    "gear": "Vrantine Armour / Броня Врантин (корбук, стр. 233: AP 9/11/9/9, S +15, +20 A во включённом состоянии, Размер 0, иммунна к Haywire, встроенный подавитель поля Парии до 1 м), оружие выбранного Кадра и 1 Psyk-out Grenade (дополнительно к гранатам Охотницы)",
    "traits": [
      [
        "Модуляция Пустоты / Modulation of the Void",
        "• Контуры Брони Врантин (корбук, стр. 233) и дисциплина Сестринства позволяют Сестре Тишины управлять формой и плотностью своей пустоты. Не чаще 1 раза за Ход за Полудействие (либо за Свободное действие, если на ней включена Броня Врантин) она переключает нуль-поле между тремя режимами. Сцену она начинает в Сжатом Поле или Усиленной Ауре по выбору; по окончании Раунда после Фокусированного Выброса поле автоматически возвращается в Усиленную Ауру:\n• Сжатое Поле (1 м, подавитель Брони Врантин включён): не мешает союзникам в строю пользоваться Очками Судьбы и тестами Морали. Сама Сестра сохраняет полный иммунитет Парии к прямым психосилам и Cor 0, а в 1 м и при касании эффекты Парии действуют в полную силу. Усиленная Аура (W.b × 3 м, подавитель отключён): безмолвная выучка обостряет её ауру Парии — псайкеры в зоне получают −бPR × 4 (вместо −бPR × 3) на все тесты, а демоны — −35 (вместо −30). Сработавшиеся союзники, знающие Thoughtmark и находящиеся дальше 1 м от Сестры, не обязаны перебрасывать успешные тесты Морали от её ауры (запрет на Очки Судьбы и психосилы внутри ауры сохраняется). Фокусированный Выброс (1 раз за бой; плюс максимум 1 дополнительный раз за бой ценой 2 уровней Усталости при переключении из Сжатого Поля, строго не чаще 1 раза за Раунд и без повторного возврата в Сжатое Поле в тот же Ход): Сестра резко срывает экранирование до конца Раунда, либо расширяя радиус круговой ауры до W.b × 4.5 м (окр. ▲), либо вытягивая её в направленный луч (полосу) длиной W.b × 5 м и шириной 3 м перед собой. Все поддерживаемые вражеские психосилы в области (кроме Непрямых; корбук, стр. 6, 290) немедленно развеиваются, а все демоны с трейтом Warp Instability (корбук, стр. 110) в области, не находившиеся в её ауре Парии до момента Выброса, немедленно проходят внеочередной тест Warp Instability со штрафом −(W.b × 5). Демоны, уже находившиеся внутри ауры, повторный тест не проходят, но получают дополнительный штраф −10 к своему штатному тесту Нестабильности в этот Раунд."
      ],
      [
        "Обет Безмолвия и Мыслезнак / Oath of Tranquility",
        "Отказ от голоса оттачивает язык пальцев, взгляда и осанки до предельной точности:\n• В пределах прямой видимости (или по пикт-трансляции на визоры союзников) Сестра Тишины передаёт сложные тактические указания и Короткие Команды (корбук, стр. 51–52) любым союзникам, знающим Thoughtmark или Battle Cant, абсолютно бесшумно — эти команды не глушатся вокс-помехами, работают в вакууме и при статусе Оглохший, а при скрытных действиях звена дают +10 к Stealth. Социальный штраф Парии (−30 к взаимодействиям с имеющими душу; корбук, стр. 6) не применяется к её тестам Command и взаимодействию с носителями Thoughtmark (на других Парий и на Intimidate этот штраф не действует и по базовым правилам), а её тесты Intimidate против псайкеров, еретиков и культистов получают дополнительный бонус +20. Она иммунна к сверхъестественному, психическому и эмпатическому Charm или внушению и получает +20 к сопротивлению обычному эмоциональному убеждению и словесной лести (фактологическая ложь через Deceive по-прежнему проверяется навыком Scrutiny)."
      ],
      [
        "Охота Анафемы / Anathema’s Hunt",
        "• Сестра Тишины ощущает близость Варпа как ледяной зуд по кромке собственной пустоты и без жалости рвёт колдовскую концентрацию:\n• Чутьё Пустоты: не будучи псайкером, она способна тестом Awareness+0 инстинктивно засекать активные манифестации психосил, псайкеров с бPR 3+ и демонов в радиусе W.b × 5 м. Гроза Ведьм: при атаках её кадровым оружием против псайкеров, демонов и Одержимых действуют следующие бонусы: Vratine Boltgun и Psyk-out Grenade получают +10 BS; Flamer (оружие со свойством Spray; корбук, стр. 170) налагает −10 на тест A+0 цели для уклонения от струи; Executioner Greatblade получает +10 WS против Одержимых (не складывается с +10 от Hatred по псайкерам и демонам — применяется лучший бонус) и повышает свой рейтинг Proven на +1 (до Proven (3)) против всех трёх категорий; все такие атаки игнорируют защиту чародейских щитов и психосил типа Изменение или Вливание (кроме Непрямых). Слом Концентрации: всякий раз, когда Сестра наносит непоглощённый урон псайкеру в ближнем бою либо внутри своей активной ауры Парии (не более 1 раза за Раунд на одну цель), цель теряет 1 тPR до конца своего следующего Хода и обязана пройти тест W−10, иначе все поддерживаемые ею психосилы мгновенно развеиваются."
      ]
    ],
    "talents": [
      [
        "Thoughtmark Cadence / Строй Мыслезнака",
        1,
        "Нет",
        "1 раз за бой Сестра Тишины может передать Короткую Команду (стандартный тест Command+0; корбук, стр. 52) союзникам в прямой видимости, знающим Thoughtmark или Battle Cant, Свободным действием вместо Полудействия. Кроме того, если двое или более таких союзников в одном Раунде атакуют одного и того же псайкера или демона, их атаки по нему получают +10 (аналогично Double Team, корбук, стр. 71, но работает и в стрельбе; с Double Team не суммируется).",
        "Чистота",
        [
          "int",
          "social"
        ]
      ],
      [
        "Witch-Bane Strike / Кара Ведьмам",
        2,
        "WS 45 или BS 45",
        "Атаки кадровым оружием Сестры Тишины против псайкеров, демонов и Одержимых получают +2 Dmg и +2 Pen. Кроме того, вызвав Экстремальный Урон (корбук, стр. 34) по псайкеру или демону (не более 1 раза за Раунд на одну цель), Сестра может вместо броска 1d5 по таблице Критических Повреждений лишить псайкера трейта Psyker до конца его следующего Хода (либо навязать демону автоматические +2 Провала к ближайшему тесту Warp Instability).",
        "Доблесть",
        [
          "wp",
          "offence"
        ]
      ],
      [
        "Witchseeker’s Scent / След Ведьмы",
        2,
        "Awareness+10",
        "Радиус её Чутья Пустоты расширяется до W.b × 10 м, и она засекает даже скрытых псайкеров (бPR 2+), не манифестирующих психосилы прямо сейчас (Встречный тест Awareness+0 против W+0). В течение 24 часов после крупного Феномена, Прорыва или ритуала она выслеживает ведьму по остаточному следу пустоты с бонусом +20 к Awareness и Survival.",
        "Прозрение",
        [
          "per",
          "fieldcraft"
        ]
      ],
      [
        "Null Maiden / Нуль-Дева",
        3,
        "W 50",
        "Чернота её души гасит даже косвенные отголоски колдовства, перед которыми бессилен обычный Пария: любые Непрямые психосилы (корбук, стр. 290), нацеленные на Сестру или проходящие через её активную ауру, теряют −2 эPR (минимум 1), а сама она получает +20 к Избеганию от них и снижает их урон на W.b. При использовании опционального правила продавливания нуль-полей (глава V) её эффективный W.b для сопротивления ауры возрастает на +2.",
        "Стойкость",
        [
          "wp",
          "defence"
        ]
      ],
      [
        "Oblivion Knight / Рыцарь Забвения",
        3,
        "Inf 35, W 50",
        "Высший чин Безмолвного Сестринства. В режиме Усиленной Ауры радиус её поля Парии возрастает до W.b × 4 м, а в режиме Фокусированного Выброса — до круговой ауры радиусом W.b × 5 м либо направленного луча длиной W.b × 6 м (шириной 3 м). Когда рядом с ней сражаются другие Парии (в её Командном Присутствии или в W.b × 5 м), их нуль-поля резонируют: штраф псайкерам в перекрывающейся зоне усиливается ещё на −10, а демоны внутри неё теряют 2 пункта рейтинга Daemonic (не ниже 0).\nАрхимагосы Марса и боевые автоматоны Легио Кибернетика",
        "Стойкость",
        [
          "wp",
          "social"
        ]
      ]
    ]
  },
  {
    "name": "Магос Эксплоратор",
    "god": "",
    "race": "Человек или Скват-Техножрец",
    "group": "Механикус",
    "req": "Раса Человек (или Скват с архетипом Техножрец, глава II); архетип Техножрец (глава II) или иной носитель трейта Mechanicum Implants (корбук, стр. 20); I 50, P 40; Tech-Use+20, Forbidden Lore (Archeotech)+20, Navigation (Surface или Stellar)+10; не менее 3 установленных имплантов из раздела Кибернетика Механикум (корбук, стр. 271–276).; 3000 xp",
    "lore": "Первопроходец Поиска Знания и владелец Хартии Флота Эксплораторов. Он уходит за предел Астрономикона — в Когнитивные Пустоши, на мёртвые космические скитальцы и в гробницы чужих цивилизаций, разворачивая собственную Ноосферу среди обломков и вырывая у пустоты забытые фрагменты СШК.",
    "become": "Конклав мира-кузницы или Верховный Магос Эксплоратор вручает кандидату Хартию Поиска Знания после подтверждения крупного археотехнического открытия, расшифровки древнего шаблона или возвращения из экспедиции за пределами имперских карт. Новый Магос получает автономию в полевых исследованиях в обмен на священную обязанность передавать найденные СШК Марсу.",
    "charBonus": "+5 I, +3 P, +3 T",
    "freeTalents": "Infused Knowledge (корбук, стр. 94), Exotic Weapon Training (любая 1 технологическая группа оружия Механикум или археотеха; корбук, стр. 86), Peer (Адептус Механикус) (корбук, стр. 91; при дубле — компенсация по главе III)",
    "costOfPath": "Цена Пути (Обет Поиска Знания): Сокрытие найденного исправного фрагмента СШК от родного мира-кузницы, а равно умышленное уничтожение неиспорченного Хаосом археотеха (кроме случаев крайней необходимости ради спасения жизни или сдерживания врага) — тяжкое Прегрешение (−1d5 Inf среди Механикус и интерес Ордо Машинум)",
    "gear": "Volkite Serpenta (корбук, стр. 183) или Archeotech Laser (корбук, стр. 175: пистолет, Rng 40 м, RoF S/2/–, 1d10+9 E(Ls), Pen 4, Clip ∞, R 4, Accurate, Combi, Extreme (9), Precise, Very Reliable), Omnissiah Axe (Good.Q) (корбук, стр. 211–212: 2р [Бл], Rng 4–5 Топор / 5–6 Копьё / 2–4 Посох, встроенный Combi-Tool, +10 к тестам Техночудес, кроме Техночудес, использующих Топор Омниссии как Железо), Noospheric Emitters (Good.Q) (корбук, стр. 272: снижают цену генерации Ноосферы и Ксеноосферы на 1 Когницию и работают как Вокс-Кастер равного Качества), Optical Mechadendrite (Good.Q) (корбук, стр. 278), Cartograph (Best.Q) (корбук, стр. 255)",
    "traits": [
      [
        "Охотник за СШК / Quest for Knowledge",
        "Разум Эксплоратора натренирован вычитывать следы древних схем в любом ржавом обломке:\n• Во всех Исследованиях (корбук, стр. 467, 469) и обратной разработке археотеха, фрагментов СШК и ксенотеха Эксплоратор удваивает полученные Успехи, а длительность одной смены Исследования сокращается с 8 до 6 часов (не суммируется с иными сокращениями длительности смены, включая фрейм Lexmechanic, корбук, стр. 273, и талант Mnemonic Vault, ниже жёсткого минимума в 4 часа). Прагматизм Границы: Эксплоратор вправе разбирать, диагностировать и проводить контролируемые испытания ксенотеха и неиспорченных реликвий без Прегрешения (глава I). Постоянное боевое ношение ксенотеха и работа с демоническими машинами по-прежнему подчиняются правилам Мировоззрения (глава II), а пуритане Механикус и Ордо Машинум относятся к его вольности с настороженностью (−10 к социальным тестам). Живая Диагностика: потратив Полудействие и 1 Когницию при касании (или сканировании сенсорами в пределах 10 м) неизвестного устройства, он проходит тест Forbidden Lore (Archeotech)+0 или Tech-Use+0: при успехе мгновенно определяет его назначение, тип энергопитания, главный риск отказа и безопасный способ активации или отключения."
      ],
      [
        "Маяк в Когнитивных Пустошах / Beacon in the Cognitive Wastes",
        "• Привыкший работать на мёртвых планетах и дрейфующих скитальцах, Эксплоратор перестраивает свои Noospheric Emitters (корбук, стр. 272) в устойчивый полевой узел Ноосферы (корбук, стр. 368):\n• Пока его Noospheric Emitters активны (антенны выдвинуты), в Когнитивных Пустошах цена генерации локальной Ноосферы радиусом I × 10 м дополнительно снижается на 1 Когницию — итого до 0 Когниции в Раунд как для самого Эксплоратора, так и для всех союзных техножрецов и Скитариев внутри радиуса (если Эмиттеры втянуты или отключены, действуют обычные цены генерации по корбуку, стр. 368). Пока Noospheric Emitters активны, при подключении к Ксеноосфере (корбук, стр. 368) цена её интерпретации также снижается до 0 Когниции в Раунд, а сам Эксплоратор применяет Техночудеса к не-варповым машинам ксеносов без штрафа за чужеродность архитектуры (на психокостные и демонические конструкции сохраняется штраф −10). Калибровочный Импульс (1 раз за бой, Свободное Действие): на 1 Раунд Эксплоратор транслирует спутникам в радиусе I × 2 м (по воксу или Ноосфере) телеметрию своих оптических и ауспекс-сенсоров: до начала его следующего Хода союзники игнорируют штрафы видимости от темноты, пыли и дыма (кроме Shroud Bomb, корбук, стр. 188), а их визоры и ауспексы игнорируют штраф −10 от полей Haywire интенсивностью до 4 (корбук, стр. 168)."
      ],
      [
        "Пробуждение Реликвий / Archeotech Jury-Rig",
        "• Там, где обычный технопровидец боится тронуть капризный реликт, Эксплоратор умеет примирить его с древним духом машины:\n• Полевое Пробуждение: за 10 минут работы и тест Tech-Use−10 (либо в бою за Полное Действие, 2 Когниции и тест Tech-Use−20) он может временно стабилизировать 1 образец археотеха, экзотического оружия (R 3+), сломанного генератора или древнего механизма до конца сцены: повышает Надёжность устройства на 1 ступень (корбук, стр. 35, максимум до Very Reliable) либо обходит неисправность энергопитания, запитав энергетическое оружие или прибор с электропитанием от своей Катушки Потенции (1 заряд Катушки = 1 выстрел тяжёлого или 3 выстрела ручного энергооружия, либо 10 минут работы прибора). Резонанс Археотеха (1 раз за сцену, Свободное Действие за 2 Когниции): используя собственное археотех- или экзотическое оружие либо устройство (R 3+), Эксплоратор может либо перебросить проваленный тест атаки или активации (правило одного переброса на тест сохраняется), либо немедленно отменить его первый Клин или Перегрев."
      ]
    ],
    "talents": [
      [
        "Survey Servoskull / Сервочереп Разведки",
        1,
        "Нет",
        "Получает 1 разведывательного сервочерепа (Низший Миньон-машина с Комплексным Трейтом Servoskull, корбук, стр. 112, со встроенным Auspex вместо оружия и вокс-каналом; занимает 1 слот Миньона-машины I.b; если у персонажа уже есть сервочереп-миньон, дооснащает его модулем картографии и вокс-каналом без расхода нового слота). За 10 минут облёта он составляет трёхмерную схему руин или комплекса, давая группе +10 к Navigation (Surface) и Awareness против засад на этом участке.",
        "Прозрение",
        [
          "per",
          "tech"
        ]
      ],
      [
        "Questing Mind / Ищущий Разум",
        1,
        "Нет",
        "Получает +10 к тестам Survival, Navigation (Surface/Stellar) и ко всем тестам против Страха на неизведанных мирах, космических скитальцах, в древних руинах и ксено-комплексах. Срок, который он выдерживает без сна без штрафов (корбук, стр. 483), удваивается.",
        "Стойкость",
        [
          "wp",
          "fieldcraft"
        ]
      ],
      [
        "STC Fragment Recovery / Священный Шаблон",
        2,
        "Forbidden Lore (Archeotech)+20",
        "Каждый подтверждённый и переданный Культу Механикус фрагмент СШК или уникальный неиспорченный артефакт Тёмной Эры Технологий приносит Эксплоратору +1d5 Inf (не чаще 1 раза за сюжетную арку) и постоянный бонус +10 к Реквизиции на мирах-кузнях (при повторных находках суммируется не выше +20). Также снижает Банк Успехов при обратной разработке чертежей (корбук, стр. 469) на 25% (окр.▲).",
        "Вера",
        [
          "int",
          "social"
        ]
      ],
      [
        "Xeno-Engineered Override / Обход Чужой Матрицы",
        2,
        "Tech-Use+30",
        "1 раз за сцену, будучи подключённым к Ксеноосфере (корбук, стр. 368) или касаясь чужеродного либо древнего механизма, Эксплоратор тратит Полное Действие и 2 Когниции на тест Tech-Use−10 (встречный против оператора или Инфограждения, если есть): при успехе отключает охранную систему, шлюз или защитный барьер на I.b Раундов либо заставляет 1 вражескую авто-турель или дрона пропустить следующий Ход.",
        "Прозрение",
        [
          "int",
          "tech"
        ]
      ],
      [
        "Explorator Charter / Флот Эксплораторов",
        3,
        "Inf 50, Peer (Адептус Механикус)",
        "Мир-кузница закрепляет за Магосом экспедиционное судно Механикус — фрегат или лёгкий крейсер с мобильным мануфакторумом и орбитальным авгур-массивом (по согласованию с ГМом). 1 раз за сюжетную миссию на планете под орбитой своего судна Магос может запросить орбитальное сканирование (карта энергоисточников и руин в радиусе 50 км), сброс капсулы снабжения (тест Реквизиции +10 на снаряжение Механикус до R 3) или экстренный эвакуационный челнок.",
        "Прозрение",
        [
          "fel",
          "social"
        ]
      ]
    ]
  },
  {
    "name": "Магос Доминус",
    "god": "",
    "race": "Человек или Скват-Техножрец",
    "group": "Механикус",
    "req": "Раса Человек (или Скват с архетипом Техножрец, глава II); архетип Техножрец (глава II) или Скитарий (корбук, стр. 20); I 45, BS 40; Command+10, Tech-Use+20, Scholastic Lore (Tactica Imperialis)+10, Forbidden Lore (Mechanicum)+10.; 2500 xp",
    "lore": "Полевой полководец священных манипул Марса и вещатель боевых Кантиклов Омниссии. Его расщеплённый когитаторный разум прямо под артобстрелом просчитывает вероятности боя, сводит огонь когорт Скитариев на уязвимые цели и перестраивает боевые Славословия Пастыря Императивов на ходу.",
    "become": "Совет Магосов-Милитантов мира-кузницы утверждает кандидата в звании Доминуса после командования боевой операцией Скитариев или обороны мануфакторума. Если кандидат возводится из офицеров Скитариев (Альфа-Примус или Маршал), ему проводят обряд жреческого посвящения с вживлением базового комплекта Mechanicum Implants (корбук, стр. 20) и гипнообучением бинарной логике и работе со служебными мехадендритами.",
    "charBonus": "+5 I, +3 BS, +3 F",
    "freeSkills": "Logic+0 (выдаётся, только если персонаж пришёл из Скитариев и ещё не имел его)",
    "freeTalents": "Air of Authority (корбук, стр. 89), Binary Dominion (корбук, стр. 103), Noospheric Communion (глава IV), Mechadendrite Use (Utility) (корбук, стр. 104 — выдаётся, если ещё не изучен), а также 2 бесплатных Техночуда из суб-школы Пастырь Императивов стоимостью до 250 xp каждое (корбук, стр. 383–384 — например, Shroudpsalm и Benediction of the Omnissiah либо Protector Imperative и Conqueror Imperative; при дубле — компенсация по главе III)",
    "freeTraits": "Mechanicum Implants (если персонаж пришёл из Скитариев и ещё не имел их; при сохранении интегрированных Skitarii War Plate действует правило совмещения по корбуку, стр. 269: +1 к максимуму зарядов Катушки Потенции, −1 к регенерации Когниции в Ход и социальные штрафы среди консервативных Механикус, пока несъёмные Латы не будут удалены отдельной операцией, корбук, стр. 20, 269)",
    "gear": "Phosphor Serpenta (Good.Q) (корбук, стр. 189) или Volkite Blaster (корбук, стр. 183: тяжёлое Cognis-оружие весом 32 кг, требующее достаточной Силы, серво-подвеса или установки на опору), Omnissiah Axe (корбук, стр. 211–212: 2р [Бл], встроенный Combi-Tool, +10 к тестам Техночудес, кроме Техночудес, использующих Топор Омниссии как Железо), Technical Mechadendrite (корбук, стр. 278) и Vox Caster (Good.Q) (корбук, стр. 247)",
    "traits": [
      [
        "Боевой Ноосферный Контур / Split-Mind Battle Lattice",
        "Когнитивные кластеры Доминуса увязывают подчинённых в тактическую сеть внутри его Командного Присутствия (корбук, стр. 51–52: F.b × 20 подчинённых с Air of Authority везде, куда достаёт Ноосфера или вокс):\n• Все союзники с Mechanicum Implants, Skitarii War Plate или трейтом Machine в его Командном Присутствии получают +10 к тестам против Подавления и могут использовать I.b Доминуса вместо собственного A.b при броске Инициативы. Приоритетная Цель Контура (1 раз за Раунд, Свободное Действие за 1 Когницию): Доминус вводит в тактическую сеть телеметрию 1 видимой цели (видимой лично ему либо через визор или оптику любого подключённого подчинённого). До начала его следующего Хода первая атака каждого союзника в его Командном Присутствии по этой цели получает +10 к попаданию (WS или BS) и игнорирует штрафы темноты, тумана и обычного дыма."
      ],
      [
        "Дирижёр Кантиклов Омниссии / Canticle Conductor",
        "Доминус владеет полевой литургией Пастыря Императивов (корбук, стр. 383–384) на уровне боевого рефлекса:\n• Он может держать скомпилированным 1 дополнительное Славословие (1) из суб-школы Пастырь Императивов без траты Когниции на его поддержание в Процессе (0 вместо ½ Когниции, корбук, стр. 367, пока оно не активировано). Боевая Рекомпиляция (1 раз за бой): в свой Ход Доминус может потратить ментальное Полудействие и 2 Когниции, чтобы прямо посреди сражения заменить уже скомпилированное Славословие (1) суб-школы Пастырь Императивов на другое известное ему Славословие (1) той же суб-школы (не создаёт новую компиляцию с нуля и не заменяет талант Votive Mass, корбук, стр. 106). Сводный Вокс-Канал: активируя любой боевой Императив (корбук, стр. 367, 383–384), Доминус может включить в число его целей до ½ I.b (окр.▲) обычных союзников-имперцев с вокс-бусиной (без имплантов Механикус и силовой брони): технические и броне-актуаторные Императивы (Shroudpsalm, Bulwark Imperative, Aggressor Imperative) на них не действуют, но тактические Императивы (Conqueror, Protector, Evasion, Fortress) работают в половину величины (+15 / −15, +4 / −4 AP укрытий и аналогично), а Benediction of the Omnissiah и Incantation of the Iron Soul дают таким союзникам 1 переброс на время действия Императива."
      ],
      [
        "Автосимулякра и Контркод / Master of the Macro-Machine",
        "Полевое тело Доминуса оснащено встроенными ремонтными микро-сервоприводами и модулем подавления вражеской электроники:\n• Полевая Автосимулякра (1 раз за Ход, максимум I.b обычных Ран за бой): в начале своего Хода (если Доминус не в Отрицательных Ранах) он может за Свободное Действие и 1 Когницию восстановить себе 1 обычную Рану (работает в том числе при наличии трейта Machine, но не восстанавливает Аблативные Раны; корбук, стр. 42, 235). Тактическое Глушение (1 раз за Раунд, не чаще 1 раза за бой на одну цель; Полудействие за 3 Когниции): Доминус направляет агрессивный боевой импульс по 1 видимой вражеской машине, сервитору, автоматону или цели в силовой броне в пределах Ноосферы — Встречный тест Tech-Use (I)+0 против Tech-Use (I)+0 цели (или её Инфограждения, корбук, стр. 368; живая цель в силовой броне с Чёрным Панцирем или имплантом MIU вправе сопротивляться тестом W+0 или S+0 вместо Tech-Use, продавливая сбой сервоприводов). При победе Доминуса: неуправляемая машина, сервитор или автоматон (Machine, Размер ≤ 2) теряет 1 ОД (Полудействие) в свой следующий Ход (при победе на 3+ Успеха — теряет весь следующий Ход); живая цель в силовой броне, техника Размера 3+ или демоническая машина получает штраф −10 к тестам WS, BS, A и маневрирования на 1 Раунд без потери ОД."
      ]
    ],
    "talents": [
      [
        "Canticles in Unison / Сводный Кантикл",
        1,
        "Знает 2+ Техночуда Пастыря Императивов",
        "1 раз за бой при активации Славословия (1) суб-школы Пастырь Императивов цена активации в Когниции снижается на 2 (минимум 1 Когниция). Кроме того, Командное Присутствие Доминуса и его Императивы игнорируют штрафы −10 и −20 к действиям связи и командования от вокс-помех и полей Haywire интенсивностью до 6 (включая «Сильное Нарушение», корбук, стр. 168), а в «Мёртвой Зоне» (7–8) сохраняют локальную вокс-передачу голосом и аварийным каналом на 1 Раунд.",
        "Чистота",
        [
          "int",
          "tech"
        ]
      ],
      [
        "Noospheric Crossfire / Перекрёстный Ноосферный Огонь",
        2,
        "BS 45",
        "Когда сам Доминус и минимум 1 его союзник из Командного Присутствия в течение одного Раунда обстреливают одну и ту же цель, отмеченную Приоритетной Целью Контура, вторая и последующие стрелковые атаки по этой цели до конца Раунда получают +1 Pen (против целей с трейтом Machine или в силовой броне — +2 Pen).",
        "Доблесть",
        [
          "bs",
          "offence"
        ]
      ],
      [
        "Tactical Reroute / Тактическая Перенастройка",
        2,
        "Tech-Use+20",
        "1 раз за бой в начале своего Хода Доминус может потратить 2 Когниции, чтобы инвертировать активный Императив из пары противоположностей (Conqueror ↔ Protector, Bulwark ↔ Aggressor, Evasion ↔ Fortress; корбук, стр. 384) для всех затронутых им целей до конца следующего Хода, если знает оба Императива пары, без траты второй компиляции Славословия.",
        "Чистота",
        [
          "int",
          "tech"
        ]
      ],
      [
        "Skitarii Cohort / Когорта Скитариев",
        3,
        "Inf 35 (или Благословение Омниссии), Command+20, Binary Flock",
        "Заменяет покупку таланта Орда Миньонов для личной манипулы Скитариев (корбук, стр. 111, 113): генерируется как Орда Низших Миньонов-машин с Магнитудой I.b × 3 и занимает 1 слот Миньона-машины. Поскольку Skitarii War Plate (R 1) запрещены Низшим Миньонам (корбук, стр. 269), когорта получает упрощённую броню уровня R 0 без Атомантического щита и модулей Скитариев (либо отказывается от второго стартового предмета по правилам корбука, стр. 111, ради лёгкого панциря R 1 без щита и модулей). Реквизиция оружия Механикус для когорты получает +10.",
        "Прозрение",
        [
          "int",
          "social"
        ]
      ],
      [
        "Lord of the Maniple / Владыка Манипулы",
        3,
        "Inf 45, Command+20",
        "1 раз за Раунд Доминус может отдать Короткую Команду (корбук, стр. 52) Скитариям, сервиторам и автоматонам в своём Командном Присутствии за Свободное Действие и 2 Когниции вместо Полудействия (лимит Max.У от Риска сохраняется). 1 раз за сюжетную миссию при наличии сил Механикус на театре боевых действий может запросить подкрепление — тактическую группу Скитариев или лёгкий шагоход Железноход (по согласованию с ГМом).",
        "Вера",
        [
          "int",
          "social"
        ]
      ]
    ]
  },
  {
    "name": "Магос Биологис",
    "god": "",
    "race": "Человек или Скват-Техножрец",
    "group": "Механикус",
    "req": "Раса Человек (или Скват с архетипом Техножрец, глава II); архетип Техножрец (глава II) или иной носитель трейта Mechanicum Implants (корбук, стр. 20); I 45, T 35; Medicae+20, Scholastic Lore (Chymistry)+10, Forbidden Lore (Xenobiology, Astartes Implants или Mutants)+10 (корбук, стр. 58).; 2000 xp",
    "lore": "Жрец священного кода плоти, ксенобиолог, генетик и полевой патологоанатом Дивизио Биологис. Для него живой организм — совершеннейшая из машин Омниссии: он вскрывает ксеносов ради их уязвимых нервных узлов, варит очищенные сыворотки в полевых условиях и бережёт чистоту человеческого генома и Геносемени Астартес.",
    "become": "Кандидат защищает полевой трактат перед Конклавом Генеторов — расшифровку генома неизвестного ксено-вида, патогена мира смерти или сложной аугментационной операции — и приносит клятву Чистоты Человеческой Формы, получая допуск в биолаборатории Дивизио Биологис.",
    "charBonus": "+5 I, +3 T, +3 W",
    "freeTalents": "Frontline Medic (корбук, стр. 69), Field Surgeon (корбук, стр. 69), Resistance (Poison) (корбук, стр. 67), а также бесплатное Техночудо Sanctus Purge (корбук, стр. 380; при дубле — компенсация по главе III)",
    "costOfPath": "Цена Пути (Закон Чистоты Формы): Намеренное скрещивание человеческой плоти с ксено-генами или варп-мутагенами ради создания гибридов — тяжкая техно-ересь и Прегрешение (глава I). Изучение образцов и синтез противоядий или вакцин разрешены и поощряются",
    "gear": "Medicae Mechadendrite (Good.Q) (корбук, стр. 278: +10 к практическим тестам Medicae, 6 инъекторов, остановка Кровотечения и фиксация конечностей за Полудействие), Sanctus Canister (Good.Q) (корбук, стр. 272: биохимический модуль Биологис, 6 инжекторов), Medkit (Best.Q) (корбук, стр. 257), Auspex (Good.Q) с биосканером (корбук, стр. 254), 6 доз чистых имперских медикаментов и стимуляторов на выбор (Stimm, Detox, Countertox, Plumbata; корбук, стр. 279–280)",
    "traits": [
      [
        "Препарирование Генетора / Genetor’s Dissection",
        "• Вскрытие врага превращает его анатомию в открытый чертёж в памяти когитаторов Биологиса:\n• Потратив 5 минут и пройдя тест Medicae+0 (или Forbidden Lore (Xenobiology)+0 для ксеносов) над свежим трупом либо биопробой живого существа, Биологис составляет Биопрофиль этого вида. В оперативной памяти одновременно хранятся до I.b активных Биопрофилей; подгрузка старого из архива занимает 10 минут. Против существ из активного Биопрофиля сам Биологис получает +10 к тестам Medicae, Interrogate (болевые точки) и Forbidden Lore, а его собственные атаки получают +2 Dmg и +1 Pen. Анатомическая Сводка (1 раз за бой, Свободное Действие за 1 Когницию): Биологис передаёт по воксу или Ноосфере карту уязвимых нервных узлов и органов изученного вида до I.b союзникам: до конца боя их атаки по существам этого вида получают +2 Dmg (не действует на чистых демонов, некронов и цели с трейтом Machine без живой органики; бонусы нескольких Биологисов не суммируются). Если изученное существо производит яд, кислоту или болезнь, успешное Препарирование немедленно раскрывает их вектор заражения (корбук, стр. 285, 470) и даёт +20 к тестам синтеза противоядия или вакцины против них."
      ],
      [
        "Биохимический Тигель / Bio-Crucible Synthesis",
        "• Магос Биологис переводит свою Sanctus Canister (корбук, стр. 272, 380) и Медицинский Мехадендрит в режим полевого синтеза для всего отряда:\n• Чистая Инъекция (не более 1 очищенной дозы на одного пациента в сутки): вводя союзнику медикамент или боевой стимулятор Редкостью до R 1 (Stimm, Spur, Detox, Plumbata и аналоги; корбук, стр. 279–280), Биологис может потратить 1 Когницию и пройти тест Medicae+0. При успехе длительность Пост-Эффекта (или Оглушения от Detox) сокращается вдвое (окр.▼,\n• минимум 1 Раунд), числовые штрафы Пост-Эффекта к тестам уменьшаются вдвое (−10 вместо −20), а эта первая доза в сутки не засчитывается пациенту в недельный порог Зависимости (корбук, стр. 280). При повторном введении препаратов тому же пациенту в те же сутки и для стимуляторов Редкостью R 2+ Пост-Эффект и Зависимость действуют обычно (способность не подменяет личную Doctrina Bakhan, корбук, стр. 380). Целевой Антиген (1 раз за сцену, Полное Действие за 2 Когниции): осмотрев отравленного или заражённого союзника в базовом контакте, Биологис проходит тест Medicae+0 или Scholastic Lore (Chymistry)+0: при успехе синтезирует и вводит таргетную сыворотку, которая мгновенно снимает 1 активный Яд (без Оглушения, как у Detox) либо замораживает развитие 1 обычной или ксено-Болезни на 24 часа и даёт +20 к следующему суточному тесту лечения (корбук, стр. 49, 470). На варповые болезни Нургла сыворотка требует 3+ Успеха и даёт только +10 к сопротивлению симптомам на сутки."
      ],
      [
        "Мастер Плоти и Стали / Architect of Flesh & Steel",
        "Для Генетора нет границы между живой клеткой и освящённой бионикой:\n• Первая Помощь (корбук, стр. 49) Магоса Биологиса восстанавливает пациенту дополнительно +½ I.b (окр. ▲) Ран, а при 3+ Успехах теста одновременно останавливает 1 обычное Кровотечение или снимает 1 уровень Усталости. Он проводит операции и лечение на людях, абхуманах, Астартес и ксеносах, а также обслуживает бионику и органы Геносемени без штрафа за непрофильную физиологию (при наличии подходящего Forbidden Lore получает +10). Бионика и кибернетика обычного качества (Common.Q) и выше (включая полевые импланты, по аналогии с Blessed Autosimulacra, корбук, стр. 270), установленные руками Магоса Биологиса, не отторгаются трейтом Regeneration (корбук, стр. 109)."
      ]
    ],
    "talents": [
      [
        "Genetic Audit / Генетический Аудит",
        1,
        "Medicae+20",
        "За 30 минут лабораторного или полевого анализа биопробы (кровь, ткань, спора) и тест Medicae+0 безошибочно выявляет мутации, скрытое заражение генокрадами или паразитами, степень биологического родства и известные линии Геносемени Астартес (без архивов не устанавливает личность или происхождение образца).",
        "Прозрение",
        [
          "int",
          "knowledge"
        ]
      ],
      [
        "Biosanct Purge / Биологическая Чистка",
        1,
        "Нет",
        "Получает +20 ко всем тестам Medicae и Scholastic Lore (Chymistry) при противодействии болезням, ядам, спорам и био-оружию, а сам Биологис приобретает полный иммунитет к обычным Лёгким и Тяжёлым болезням (корбук, стр. 470).",
        "Стойкость",
        [
          "int",
          "defence"
        ]
      ],
      [
        "Adrenal Crucible / Горнило Стимуляторов",
        2,
        "Trade (Chymist)+0",
        "1 раз за бой за Полудействие, 1 Когницию и 1 дозу Stimm (в том числе из инжектора Sanctus Canister; корбук, стр. 272) вводит союзнику в базовом контакте очищенный боевой коктейль: на 3 Раунда союзник получает +10 к S и T и игнорирует штрафы от Усталости и Оглушения; по окончании действия получает лишь 1 уровень Усталости без прочих пост-эффектов.",
        "Стойкость",
        [
          "t",
          "fieldcraft"
        ]
      ],
      [
        "Augmetic Graft / Мастер Аугментации",
        2,
        "Medicae+30",
        "При установке бионики и био-имплантов (корбук, стр. 49, 263–264) снижает базовый штраф операции с −30 до −10 для любых пациентов (включая не-Механикус) и сокращает время восстановления вдвое (до минимума 12 часов для обычных пациентов и 1 часа для носителей Mechanicum Implants или Skitarii War Plate с учётом Cyber-Mantle и Cyberpreacher; корбук, стр. 20, 49, 104). Кроме того, 1 раз на одного пациента может подогнать 1 бионический орган или конечность, подняв её эффективное Качество на +1 (до Best.Q) для тестов носителя.",
        "Чистота",
        [
          "int",
          "tech"
        ]
      ],
      [
        "Preservation of the Gene-Seed / Сохранение Геносемени",
        3,
        "Forbidden Lore (Astartes Implants)+20",
        "Способен извлечь, очистить от токсинов и стабилизировать прогеноиды погибшего Астартес или Примарис в тяжёлых полевых условиях даже без Reductor (корбук, стр. 255) тестом Medicae−10 (с Reductor — автоматически, а допустимое время после гибели удваивается). При Порче или мутации Геносемени может пройти отдельный тест Medicae−20, чтобы законсервировать чистый образец для Апотекариона Ордена; возврат спасённого Геносемени даёт +20 к социальным тестам и Реквизиции с этим Орденом на 1 сюжетную арку.",
        "Вера",
        [
          "int",
          "knowledge"
        ]
      ]
    ]
  },
  {
    "name": "Магос Кибернетика",
    "god": "",
    "race": "Человек или Скват-Техножрец",
    "group": "Механикус",
    "req": "Раса Человек (или Скват с архетипом Техножрец, глава II); архетип Техножрец (глава II) или иной носитель трейта Mechanicum Implants (корбук, стр. 20); I 50, T 40; Tech-Use+20, Logic+10, Forbidden Lore (Mechanicum)+20.; 2500 xp",
    "lore": "Датасмит и хранитель запечатанных ангаров Легио Кибернетика. Под его рукой шагают в бой древние боевые автоматоны Империума — Кастеланы, Вораксы, Кастеллаксы и Таллаксы. В груди каждого из них спит освящённый Биопластиковый Кортекс, а режим боя переключается ритуальными Доктринальными Пластинами прямо под огнём.",
    "become": "После проверки верности и принесения Клятвы Против Изуверского Интеллекта кандидата допускают в закрытые хранилища Легио Кибернетика. Ему вживляют сопряжение под Cortex Controller, выдают зашифрованные доктринальные пластины и вверяют пробуждение боевого автоматона, чьим поводырём и стражем он становится.",
    "charBonus": "+5 I, +3 BS, +3 T",
    "freeTalents": "Binary Dominion (корбук, стр. 103), Noospheric Communion (глава IV), Rite of Calibration (глава IV; при дубле — компенсация по главе III)",
    "costOfPath": "Цена Пути (Опасность Изуверского Интеллекта): Магос Кибернетика отвечает головой перед Конклавом и Инквизицией за соблюдение ограничителей Биопластикового Кортекса. Оставление боевого автоматона без присмотра, повлёкшее гибель имперских подданных, либо умышленное снятие когнитивных оков кортекса в обход догмата — тяжкое Прегрешение (глава I), вплоть до обвинения в техно-ереси",
    "gear": "Cortex Controller / Контроллер Автоматонов (глава VIII: R 4, модуль на спину, Wt 2 кг, радиус дистанционного управления 100 м, отдача команд Полудействием), Arc Maul (Good.Q) (корбук, стр. 210: 1р [2р], Булава, Rng 3, 2d10+6 E(El), Pen 4, Arc (7/2d10+6), Contained, Shocking, Haywire (0)) или Power Axe (Good.Q) (корбук, стр. 211), Technical Mechadendrite (корбук, стр. 278), Dataslate (Best.Q) (корбук, стр. 253) с комплектом доктринальных дата-пластин и Боевой Автоматон Легио Кибернетика (1 машина: создаётся по правилам Обычного Миньона-Машины, корбук, стр. 111–112, с обязательным базовым трейтом Machine (4) и Биопластиковым Кортексом; первый выданный Легио Кибернетика автоматон не требует Inf 30, но занимает 1 слот в общем лимите Миньонов I.b — если все слоты заняты, позволяет бесплатно переоборудовать 1 имеющегося Миньона-Машину под стандарты Кибернетики; для последующих Обычных и Высших Миньонов-машин не-Техножрецы без трейта Благословение Омниссии соблюдают обычные требования Inf, корбук, стр. 111; впоследствии машину можно улучшить до Высшего — Размер 2, уровень тяжёлого Кастелана — или Превосходящего Миньона, доплатив разницу в опыте по корбуку, стр. 111, 113)",
    "traits": [
      [
        "Доктринальные Пластины Кортекса / Doctrina Wafers",
        "Боевые автоматоны под прямым кортикальным контролем Магоса Кибернетика (одновременно не более ½ I.b (окр.▼), минимум 1, максимум 3 боевых автоматонов в пределах общего лимита Миньонов-машин I.b; осталь-\n• ные слоты остаются под сервиторов и сервочерепов) действуют строго в одном из трёх боевых протоколов (по умолчанию — Эгида):\n• Протокол «Эгида» (Aegis): Автоматон переходит в режим стойкой обороны: получает +2 AP во всех локациях (если оснащён силовым щитом-рефлектором — дополнительно +10 к порогу отражения щита) и +20 к сопротивлению сбиванию с ног и Подавлению, но не может совершать Бег (максимальное движение за Ход — SPD × 2). Протокол «Протектор» (Protector): Автоматон вбивает опорные стабилизаторы в грунт и превращается в огневую платформу: его скорость падает до SPD 0 (до смены протокола), однако он получает трейт Auto-Stabilized (если ещё не имел), +10 к тестам BS, сектор Караула (Overwatch; корбук, стр. 35) расширяется с 45° до 90°, а 1 раз за Раунд он может либо перебросить проваленный тест BS, либо добавить +1 к RoF полуавтоматического или автоматического режима стрельбы с базовым числовым значением 2+ (например, S/2/– → S/3/– или –/–/4 → –/–/5; не действует на одиночное оружие S/–/– и оружие со свойствами Recharge, Ordnance, Blast или Spray). Протокол «Завоеватель» (Conqueror): Автоматон снимает ограничители сервоприводов и бросается в ближний бой: получает +10 к WS, +2 к базовому SPD при Натиске (итого +6 м к дистанции Натиска ×3; корбук, стр. 29) и +2 Dmg в рукопашных атаках, но обязан сближаться с ближайшим видимым врагом (если Кибернетика не задал иную цель командой) и получает −10 к тестам BS и Dodge.\n• Переключение протокола: вставить новую дата-пластину в слот на груди автоматона в базовом контакте — Полудействие без теста; переключить протокол дистанционно через Cortex Controller (до 100 м) — Полудействие, 1 Когниция и тест Tech-Use+0."
      ],
      [
        "Кортикальная Связь / Cortex Tether",
        "• Пока боевой автоматон находится в радиусе действия Cortex Controller (100 м), он остаётся продолжением вычислительной воли Датасмита:\n• Автоматон автоматически проходит проверки Лояльности (корбук, стр. 112) и не поддаётся Страху и Подавлению. Корректировка Кортекса (1 раз за Раунд, Свободное Действие за 1 Когницию): один управляемый боевой автоматон в зоне связи может немедленно перебросить проваленный тест WS или BS (правило одного переброса на тест сохраняется). Отклик Кортекса (Цена связи): если управляемый боевой автоматон уничтожен или выведен из строя в бою, пока подключён к Контроллеру, резкий разрыв кортикального канала наносит Магосу Кибернетике 1 уровень Усталости и лишает его 1 Когниции в начале следующего Хода."
      ],
      [
        "Полевой Ремонт Датасмита / Datasmith’s Rig",
        "Магос Кибернетика умеет реанимировать повреждённое шасси и усмирять сбоящий кортекс прямо под огнём противника:\n• В базовом контакте со своим автоматоном (или Миньоном-машиной) он может за Полное Действие, 2 Когниции и тест Tech-Use+0 провести экстренную калибровку: восстанавливает машине 1d5 + Успехи обычных Ран (не восстанавливает Аблативные Раны, корбук, стр. 42, 235; не чаще 1 раза за бой на каждую конкретную машину) либо мгновенно снимает с неё эффект Оглушения или Haywire интенсивностью до 4 (без таланта Sanctified Unguents, глава IV; против полей Haywire интенсивностью 5+ этот талант по-прежнему требуется)."
      ]
    ],
    "talents": [
      [
        "Interposing Chassis / Стальной Щит Датасмита",
        1,
        "Нет",
        "Пока управляемый боевой автоматон находится в 3 м от Кибернетики (в протоколе «Эгида» — в 5 м), он может потратить свою Реакцию, чтобы заслонить хозяина корпусом и принять на себя 1 атаку, направленную по Кибернетике, используя собственные AP, T.b и силовые щиты (не более 1 перехвата в Раунд суммарно на персонажа, независимо от числа автоматонов рядом).",
        "Стойкость",
        [
          "t",
          "defence"
        ]
      ],
      [
        "Long-Range Cortex Relay / Дальний Кортекс-Канал",
        1,
        "Noospheric Communion",
        "Расширяет радиус дистанционного управления через Cortex Controller со 100 м до I.b × 100 м (в пределах Ноосферы или вокс-ретрансляции, без требования прямой видимости). Также позволяет смотреть через оптику автоматона по правилам Ноосферного Контроля (корбук, стр. 368) со сниженным штрафом −10 к собственному зрению вместо −30.",
        "Прозрение",
        [
          "int",
          "tech"
        ]
      ],
      [
        "Overdrive Wafers / Форсажные Пластины",
        2,
        "Tech-Use+20",
        "1 раз за бой в свой Ход Кибернетика тратит 2 Когниции (Свободное Действие) на активацию аварийного форсажа на 1 подконтрольном автоматоне: до конца Раунда машина получает +1 к RoF и +1 Pen на одну стрелковую атаку (в протоколе «Протектор» — только для полуавтоматического или автоматического режима с базовым числовым значением 2+; не действует на S/–/–, Recharge, Ordnance, Blast, Spray и не суммируется с бонусом +1 RoF от протокола «Протектор» на одну и ту же атаку, позволяя совместить форсаж с перебросом BS) либо 1 дополнительную одиночную рукопашную атаку (в протоколе «Завоеватель»). В начале следующего Хода автоматон получает 1d5 непоглощаемого E урона от перегрева и теряет 1 ОД на сброс тепла.",
        "Доблесть",
        [
          "int",
          "offence"
        ]
      ],
      [
        "Rapid Protocol Shift / Мгновенная Смена Протокола",
        2,
        "Logic+20",
        "1 раз за Раунд дистанционная смена боевого протокола (Эгида, Протектор или Завоеватель) на 1 автоматоне через Cortex Controller выполняется за Свободное Действие вместо Полудействия и без теста Tech-Use (по-прежнему требует 1 Когниции).",
        "Чистота",
        [
          "int",
          "tech"
        ]
      ],
      [
        "Sanctified Cortex / Освящённый Кортекс",
        3,
        "Tech-Use+30",
        "Биопластиковые кортексы всех автоматонов под его управлением экранированы гексаграмматическими печатями: они считают интенсивность полей Haywire на 2 ниже, получают +20 против ноосферного перехвата (Order of Elder Sheev, Numerica Dominion; корбук, стр. 385), скрапкода и демонического вселения. За Реакцию и 1 Когницию Кибернетика может подать сигнал Абсолютного Отключения, мгновенно погрузив захваченную врагом машину в глухой стазис до ручной перезагрузки.",
        "Вера",
        [
          "wp",
          "tech"
        ]
      ]
    ]
  },
  {
    "name": "Магос Редуктор",
    "god": "",
    "race": "Человек или Скват-Техножрец",
    "group": "Механикус",
    "req": "Раса Человек (или Скват с архетипом Техножрец, глава II); архетип Техножрец (глава II) или иной носитель трейта Mechanicum Implants (корбук, стр. 20); I 45, S 35; Tech-Use+20, Scholastic Lore (Tactica Imperialis)+10, Trade (Engineer, Armourer или Weaponsmith)+10 (корбук, стр. 61).; 2000 xp",
    "lore": "Инженер священного разрушения, мастер орднанса и осадной баллистики Ордо Редуктор. Для него крепостные стены, бункеры и корпуса тяжёлой бронетехники — задачи на расчёт напряжений, решаемые фуцелином, мельта-зарядами и навесной стрельбой до полного обрушения преграды.",
    "become": "Ордо Редуктор принимает техножреца после того, как тот лично рассчитал и провёл пролом вражеской крепостной стены, укреплённого бастиона или уничтожение сверхтяжёлой боевой машины. Посвящённый приносит клятву Благословенной Энтропии: всё, что противостоит Империуму, подлежит разбору до основания.",
    "charBonus": "+5 I, +3 S, +3 T",
    "freeTalents": "Hunker Down (корбук, стр. 68), Jaded (корбук, стр. 93), Rite of Calibration (глава IV), Weapon Training (Launcher) (корбук, стр. 86; при дубле — компенсация по главе III)",
    "gear": "Servo-Arm (корбук, стр. 277–278: R 3, осадный серво-манипулятор S 75 (7), занимает 2 порта Кибер-Мантии), Power Axe (Good.Q) (корбук, стр. 211) или Arc Maul (Good.Q) (корбук, стр. 210), Melta Bomb ×2 (корбук, стр. 188), Demolition Charge (5 кг фуцелиновой взрывчатки; корбук, стр. 188), Auspex (Good.Q) (корбук, стр. 254), укрепление имеющейся панцирной брони (Enforcer Carapace; корбук, стр. 229) до качества Good.Q с осадными экранами (+1 AP против взрывного урона X; если броня уже Good.Q или выше — сохраняет экран +1 AP против X)",
    "traits": [
      [
        "Расчёт Точки Слома / Structural Weakpoint Analysis",
        "Редуктор читает несущие швы феррокрита и стыки танковых плит с той же скоростью, с какой писец просматривает ведомость:\n• Потратив Полудействие и 1 Когницию (либо 1 Раунд наблюдения вне боя) на сканирование видимого укрепления, стены, переборки, укрытия, боевого автоматона (Machine) или техники и пройдя тест Tech-Use+0, Редуктор фиксирует её критические узлы до конца сцены (не более 1 рассчитанной цели одновременно; на обычную живую пехоту без бронекорпуса Machine или техники не применяется). Все атаки самого Редуктора, а также все взрывные (Blast), Melta, Ordnance и подрывные заряды его союзников (получивших расчёт по воксу или Ноосфере) по этой цели получают +2 Pen (при 3+ Успехах теста — +4 Pen). Если рассчитанная цель — укрепление, стена, переборка или укрытие (включая феррокрит и бронированные металлоконструкции, но не техника и не автоматоны Machine), прямые атаки и заложенные заряды по ней также получают свойство Wrecker (1) (если оружие уже имеет Wrecker (X), рейтинг увеличивается на +1; корбук, стр. 170 — бонус +1d10 Dmg и уменьшение AP укрытий вдвое от прямых попаданий действуют строго против статичных конструкций и укрытий). При попадании по рассчитанному укрытию (корбук, стр. 36) оно теряет 1d5 AP вместо 1 AP, а при прямом попадании взрывом (Blast) защитный множитель укрытия (×2 / ×3 / ×4; корбук, стр. 36) понижается на одну ступень (например, с ×3 до ×2 против X урона или с ×2 до ×1 против E взрыва)."
      ],
      [
        "Алгебра Подрыва / Master of Demolition",
        "Магос Редуктор кладёт заряды точно по несущим линиям, заставляя преграду рушиться в заданную сторону:\n• Настройка таймера или вокс-детонатора бомб (Demolition Charge, Melta Bomb, Circuit Bomb; корбук, стр. 188) занимает 1 Полное Действие вместо 1 минуты (12 Ходов), а на установку и обезвреживание мин и подрывных зарядов он получает +20 к Tech-Use. Направленный Пролом: заложив Demolition Charge или Melta Bomb на цель, предварительно отмеченную Расчётом Точки Слома (тест Tech-Use+0), Редуктор фокусирует кумулятивный импульс строго в преграду: заряд наносит +1d10 дополнительного урона по рассчитанной цели (по укреплениям и стенам этот бонус\n• заменяет прибавку урона от Wrecker (1), а не суммируется с ней, сохраняя снижение AP конструкции); радиус Blast в обратную сторону (к своим войскам, прикрытым экраном заряда) сокращается вдвое; если урон пробивает итоговый защитный AP стены или перекрытия (с учётом снижения множителя от Расчёта Точки Слома; корбук, стр. 36) либо обнуляет AP укрытия, конструкция контролируемо обрушивается в конце Раунда, пробивая проход шириной 2–4 м — либо заваливает проём обломками: все под перекрытием получают 2d10+4 I(Cr), но могут избежать обвала тестом A+0 без траты Реакции (как при Spray; корбук, стр. 170), отскочив за пределы зоны завала."
      ],
      [
        "Когитация Осадного Огня / Siege Ballistics",
        "• Когитаторы Редуктора просчитывают параболу снарядов и поправки на ветер быстрее целого штаба артиллеристов:\n• Для расчёта траектории Навесной стрельбы (Arcing; корбук, стр. 166) Редуктор может проходить Tech-Use+0 вместо Logic−10; при успехе его расчёт координирует огонь всей подключённой батареи или расчётов гранатомётов и миномётов до смены цели. Поправка Разброса (1 раз за Раунд, Свободное Действие за 1 Когницию): когда сам Редуктор или союзный стрелок в зоне его наблюдения либо Ноосферы промахивается из оружия со свойством Blast (корбук, стр. 36) или Arcing (корбук, стр. 166), дистанция смещения (1d10 или 2d10 м) уменьшается вдвое (окр. ▼) — минимум на I.b м, вплоть до 0 при промахе на 1 Провал."
      ]
    ],
    "talents": [
      [
        "Breach Specialist / Мастер Пролома",
        1,
        "Нет",
        "Получает +10 к попаданию по укреплениям, баррикадам, дверям, бункерам, авто-турелям и неподвижной технике. При применении действия Разорвать (корбук, стр. 28) или атаке Серво-Рукой либо Плазменным Резаком по люкам, дверям и переборкам добавляет +I.b к сумме S.b + T.b (либо к урону по неживым конструкциям).",
        "Доблесть",
        [
          "bs",
          "offence"
        ]
      ],
      [
        "Sapper’s Precision / Сапёрная Выучка",
        1,
        "Tech-Use+20",
        "Переделка гранат в мины (корбук, стр. 188), изготовление и минирование подрывными зарядами занимают вдвое меньше времени. Получает +20 к тестам Awareness и Tech-Use на обнаружение, маскировку и обезвреживание мин и ловушек, а также умеет обезвреживать неразорвавшиеся снаряды и мины за Полудействие тестом Tech-Use−10.",
        "Прозрение",
        [
          "int",
          "tech"
        ]
      ],
      [
        "Ordnance Litany / Литания Орднанса",
        2,
        "Rite of Calibration",
        "1 раз за бой в качестве Реакции (за 1 Когницию) умиротворяет дух тяжёлого оружия, гранатомёта, ракетницы или орудия техники — своего либо союзного в пределах Ноосферы или Командного Присутствия: мгновенно отменяет первый Клин, Перегрев (Overheats) или Перегрузку, позволяя выстрелу состояться без сбоя.",
        "Чистота",
        [
          "int",
          "tech"
        ]
      ],
      [
        "Resonant Shatter / Резонансный Пробой",
        2,
        "Tech-Use+30",
        "1 раз за бой, когда Редуктор (или союзник по его расчёту Точки Слома) наносит непоглощённый урон технике (Размер 1+) или тяжёлому автоматону (Machine 3+), Редуктор может Свободным Действием активировать резонансный срыв: цель теряет 1d5 AP в поражённой зоне до полевого ремонта (но не более половины базового AP) и получает штраф −10 к тестам маневрирования на 1 Раунд.",
        "Прозрение",
        [
          "int",
          "offence"
        ]
      ],
      [
        "Earthshaker / Сотрясатель Земли",
        3,
        "Inf 40, Scholastic Lore (Tactica Imperialis)+20",
        "1 раз за сюжетную миссию при наличии на театре боевых действий артиллерии Механикус, Гвардии или осадной батареи орбитального корабля (по согласованию с ГМом) Редуктор получает приоритетный код наведения одного полноценного осадного залпа (передача координат и кода наведения занимает Полное Действие и тест Tech-Use+0 по правилам Arcing, корбук, стр. 166; залп — эквивалент Ordnance-орудия, прибытие через 1d3 Раунда) либо право реквизировать тяжёлую осадную пушку с расчётом сервиторов на время штурма.",
        "Доблесть",
        [
          "int",
          "social"
        ]
      ]
    ]
  },
  {
    "name": "Лексмеханик",
    "god": "",
    "race": "Человек, Скват-Техножрец или Ратлинг-Адепт",
    "group": "Механикус",
    "req": "Раса Человек (или Скват-Техножрец / Ратлинг-Адепт Администратума, глава II); архетип Техножрец или Адепт Администратума (глава II); I 45, P 35; Logic+20, Tech-Use+10, Scholastic Lore (любые 2)+10.; 1500 xp",
    "lore": "Живой когитатор, стратегический аудитор и оператор Логис-прогнозирования. Он подключает свой Logis Engine к боевой сети отряда, вылавливает скрытые несоответствия в архивах и ведомостях снабжения и переводит накопленные Логис-Данные в выверенные поправки для каждого выстрела союзников.",
    "become": "Кандидат выдерживает суточный экзамен Вычисления перед трибуналом Ордена Лексмехаников — безошибочную сверку и сжатие гигантского логистического массива без потери данных. Если кандидат пришёл из рядов Адептов Администратума, он приносит обет Культу Механикус и получает ритуальную имплантацию базовых Mechanicum Implants (корбук, стр. 20) и Logis Engine (корбук, стр. 272).",
    "charBonus": "+5 I, +5 P",
    "freeSkills": "Linguistics (Binary Cant)+0 и Forbidden Lore (Mechanicum)+0 (выдаются, только если персонаж пришёл из Адептов Администратума и ещё не имел их — для доступа к Техночудесам по корбуку, стр. 367)",
    "freeTalents": "Calculus Logi (корбук, стр. 103), Foresight (корбук, стр. 94), а также бесплатное Техночудо Logis Input (корбук, стр. 386; при дубле — компенсация по главе III)",
    "freeTraits": "Mechanicum Implants (если персонаж пришёл из Адептов Администратума и ещё не имел их)",
    "gear": "Logis Engine (Good.Q) (корбук, стр. 272: технофокус Ордена Лексмехаников, восстановление Когниции за Реакцию или Полудействие), Memorance Implant (Good.Q) (корбук, стр. 266: память на 3 суток полных сенсорных записей), Cogitator (Best.Q) (корбук, стр. 255), Dataslate (Best.Q) (корбук, стр. 253), 1 Сервочереп-Архивариус (Низший Миньон-машина с Комплексным Трейтом Servoskull, корбук, стр. 112, со встроенным Pict Caster и вокс-рекордером вместо оружия; занимает 1 слот Миньона-машины; если персонаж уже имеет Cogitator или Servo-skull от стартового архетипа из главы II, он улучшает их до нужного Качества и конфигурации архивариуса, не получая лишних копий)",
    "traits": [
      [
        "Абсолютный Расчёт / Absolute Audit",
        "• Там, где обычный следователь видит груду разрозненных бумаг и слухов, Лексмеханик за минуты выводит математическую картину событий:\n• 1 раз за сцену, обработав доступный массив сведений (документы, логи когитаторов, ведомости снабжения, записи Memorance Implant или улики сцены) за 1 минуту (либо в срочной ситуации за Полное Действие и 2 Когниции) и пройдя тест Logic+0, Лексмеханик задаёт Мастеру 1 конкретный фактологический вопрос по этим материалам и получает точный, неискажённый ответ (строго в пределах сведений, логически извлекаемых из имеющихся источников). При 3+ Успехах на этом тесте он дополнительно вскрывает скрытое несоответствие, подлог или системное узкое место (поддельную накладную, окно в графике патрулей, перебой в поставках боеприпасов врага), получая +20 к следующему связанному тесту расследования, Commerce или планирования операции."
      ],
      [
        "Распределённая Логис-Матрица / Shared Logis Telemetry",
        "• Лексмеханик превращает свой Logis Engine (корбук, стр. 272, 386) в предиктивный узел для всего отряда:\n• Пока у него активно Техночудо Logis Input (корбук, стр. 386) и накоплен хотя бы 1 пункт Логис-Данных (ЛД) на динамическую цель, он может передавать расчётные поправки 1 союзнику, который слышит его по воксу или Ноосфере:\n• Предиктивная Поправка (до броска; 1 раз за Раунд, Полудействие и 1 Когниция): до конца следующего Хода этого союзника тот получает бонус +(5 × ЛД) (максимум +15) к одному тесту атаки, Избегания или встречному тесту против этой цели; Коррекция Траектории (после броска; 1 раз за бой, Свободное Действие / вне своего Хода за 2 Когниции и 2 ЛД): Лексмеханик сбрасывает 2 накопленных ЛД с этой цели сразу после броска союзника против неё, сдвигая результат его теста на 10 в благоприятную сторону (повышая число Успехов или обращая близкий провал в успех; Критический Провал 96–00 не отменяется)."
      ],
      [
        "Вероятностная Логистика / Supply Chain Forensics",
        "Лексмеханик выигрывает кампании ещё на складе — за счёт вовремя внесённых резервов и незаметных сбоев в тылу противника:\n• Заблаговременный Резерв (1 раз за игровую сессию): при подготовке миссии или прямо на задании (при наличии доступа к складу, обозу, грузовому отсеку корабля либо походному снаряжению группы) Лексмеханик проходит тест Logic+0 или Commerce+0 и объявляет, что нужная позиция была заблаговременно внесена в ведомость снабжения. При успехе группа либо без теста Реквизиции извлекает из запасов 1 расходник или утилитарный инструмент Редкостью R 0 и ниже (боеприпасы, батареи, гранаты, аптечку и т. п., если они разумно могли там находиться), либо получает бонус +20 к тесту Реквизиции на 1 предмет Редкостью R 1 (при 3+ Успехах — до R 2), заранее оформленный в ведомостях снабжения. Ошибка в Ведомости: получив доступ к логистическим архивам, вокс-сводкам или бюрократическим каналам противника и потратив 1 час на тест Logic−10 (или Scholastic Lore (Bureaucracy)−10), Лексмеханик может незаметно внести микроскопический сбой в цепочку снабжения врага (задержать смену караула, перенаправить партию боеприпасов, заблокировать электронный пропуск), создав для отряда конкретное тактическое преимущество перед штурмом или проникновением."
      ]
    ],
    "talents": [
      [
        "Mnemonic Vault / Мнемохранилище",
        1,
        "Logic+20",
        "Расширенная индексация Memorance Implant и личного Cogitator: 1 раз за сессию Лексмеханик получает +20 к одному тесту Common Lore, Scholastic Lore или Forbidden Lore при доступе к своим банкам данных. Длительность одной смены Исследований (корбук, стр. 467, 469) по архивам и записям сокращается на 2 часа (не суммируется с иными сокращениями, включая фрейм Lexmechanic, корбук, стр. 273, и трейт Магоса Эксплоратора, ниже жёсткого минимума в 4 часа).",
        "Прозрение",
        [
          "int",
          "knowledge"
        ]
      ],
      [
        "Statistical Anomaly / Статистическая Аномалия",
        1,
        "Logic+20",
        "Выявляет ложь и подлоги по микроскопическим отклонениям в формулировках, пульсе и паттернах речи: может использовать Logic (I) вместо Scrutiny (P) при аудите письменных отчётов, записей пикт-кастеров и вокса, а также на допросе или переговорах с целью, на которую у него накоплен хотя бы 1 пункт ЛД.",
        "Прозрение",
        [
          "per",
          "knowledge"
        ]
      ],
      [
        "Cogitator Uplink / Когитаторный Контур",
        2,
        "Noospheric Communion",
        "При совместном расследовании, дешифровке, навигации или инженерном анализе до I.b союзников, связанных с Лексмехаником по воксу или Ноосфере, могут 1 раз за сцену использовать его уровень продвижения Навыка (Logic, Tech-Use или Scholastic Lore) вместо собственного при ассистировании или выполнении задачи под его диктовку.",
        "Чистота",
        [
          "int",
          "tech"
        ]
      ],
      [
        "Data Purge / Криптографическая Чистка",
        2,
        "Tech-Use+20",
        "За Полное Действие, 2 Когниции и тест Tech-Use+0 (подключившись к когитатору, архиву или инфо-хранилищу) Лексмеханик стирает, фрагментирует или перешифровывает массив данных: любые попытки восстановить или взломать его в дальнейшем получают штраф −30 (при 4+ Успехах носитель выжигается логической петлёй — восстановление невозможно без археотех-сканеров).",
        "Чистота",
        [
          "int",
          "tech"
        ]
      ],
      [
        "Probability Verdict / Вердикт Вероятности",
        3,
        "Logic+30, Logis Input",
        "1 раз за сессию, потратив 10 минут перед ключевой операцией или столкновением на прогон боевых моделей в своём Logis Engine и пройдя тест Logic−10, Лексмеханик получает от Мастера раскрытие 1 скрытого тактического фактора предстоящей сцены (засады, подкрепления, инженерной ловушки или уязвимого звена обороны). Если Техночудо Logis Input активно у него в Процессах к началу 1-го Раунда (иначе по корбуку, стр. 386, накопленные ЛД сгорают), он автоматически начинает бой с 2 ЛД на всех видимых противниках (в пределах лимита ЛД от продвижения Logic, корбук, стр. 386).",
        "Прозрение",
        [
          "int",
          "knowledge"
        ]
      ]
    ]
  },
  {
    "name": "Виндикар",
    "god": "",
    "race": "Человек",
    "group": "Официо Ассасинорум",
    "req": "Раса Человек; BS 55, P 45, A 40; Awareness+20, Stealth+20; призыв Храма Виндикар (избран в детстве, без иных Элитных Архетипов).; 3500 xp",
    "lore": "Снайпер Высших Лордов, способный сутками неподвижно лежать среди оплавленных балок шпиля ради одного выдоха и одного выстрела. Его ремесло — выслеживание через прицел, мёртвая непо-\nдвижность Насеста, точный выбор спецпатронов Экзитус и стрельба с дистанций, на которых цель даже не слышит выстрела.",
    "become": "После многолетней выучки на полигонах Храма кандидат проходит Испытание Одного Выстрела — многодневное неподвижное ожидание в смертельной среде и поражение движущейся цели единственной пулей. Приняв девиз «Exitus Acta Probat», ассасин получает именную пару оружия Экзитус и Маску Шпиона, подогнанные под его анатомию.",
    "charBonus": "+5 BS, +5 P",
    "freeTalents": "Exotic Weapon Training (Exitus) (корбук, стр. 86, 193), Deadeye Shot (корбук, стр. 79), Marksman (корбук, стр. 80), Sharpshooter (корбук, стр. 80), Tracking Aim (корбук, стр. 81)",
    "freeTraits": "Unnatural BS (+2) (корбук, стр. 110)",
    "costOfPath": "Цена Пути (Закон Одного Выстрела): Виндикар не может брать другие Элитные Архетипы. Промах по главной назначенной цели в ключевой миссии, приведший к её бегству, равно как утрата оружия Экзитус или Spy Mask — тяжкое Прегрешение (−1d5 Inf)",
    "gear": "Exitus Rifle / Винтовка Экзитус (корбук, стр. 193–194: Ex(Exitus), винтовка, 300 м, S/–/–, 2d10+6 I, Pen 9, Clip 10, Rld 1, Accurate [бонусные кубы вызывают Экстремальный Урон], Extreme (9), Precise, Proven (3), Tearing, бесшумна и без вспышки, встроенные Ammo Selector и Omni-Scope); Exitus Pistol / Пистолет Экзитус (корбук, стр. 193–194: Ex(Exitus), пистолет, 70 м, S/3/–, 2d10+6 I, Pen 9, Clip 9, Rld 1, те же свойства + Ammo Selector, Red-Dot); штатный боекомплект спецпатронов Экзитус на миссию (корбук, стр. 194): по 3 патрона каждого типа — Shieldbreaker / Щитобой (игнорирует купольные и сквозные силовые щиты, но не дефлекторы; двойной рейтинг перегрузки), Turbopenetrator / Турбопробойник (+5d10 Pen, 9–10 на кубах пробития вызывают Экстремальный Урон, сквозное пробитие) и Hellfire / Адский Огонь (урон C, против органики игнорирует Natural Armour, Extreme (8), Toxic (3) с 3d10 урона); сверх лимита миссии требуют Реквизиции R 3 или особого снабжения Храма; Spy Mask / Маска Шпиона (корбук, стр. 246: встроенный Best.Q ребризер, ретинальный дисплей, ночное и тепловидение, ауспекс 50 м, баллистический расчёт, контейнеры питания); Chameleoline Cloak (Best.Q) (корбук, стр. 247), Синскин (глава VIII: AP 4 во всех зонах, Max.A —, Soft, Sealed, +10 Stealth/Acrobatics, несовместим с другой бронёй)",
    "traits": [
      [
        "Баллистическое Досье / Ballistic Dossier",
        "Виндикар читает походку, дыхание и ритм охраны жертвы, выстраивая безупречную линию огня:\n• Выполнив в свой Ход Полное Прицеливание (2 ОД; корбук, стр. 33) по видимой цели без перемещения, Виндикар начинает её баллистическое ведение. Ведение сбрасывается, если цель полностью скрылась из виду на весь Раунд, переместилась за сплошную преграду вне его сенсоров или Виндикар сменил цель. Если в следующий Ход без перемещения Виндикар продолжает ведение той же цели действием Полу-Прицеливание (1 ОД) и сразу же производит Одиночный Выстрел (1 ОД), этот выстрел считается Выверенным Выстрелом (бонусы двух Прицеливаний не складываются — используется бонус Полного Прицеливания +20, удваиваемый Accurate до +40): выстрел игнорирует половину (окр. ▼) бонуса AP от обычных укрытий цели (корбук, стр. 36) — либо, если цель находится вне укрытия, накладывает дополнительный штраф −10 на попытки врагов вычислить позицию стрелка по траектории этого выстрела; проверка Избегания (Dodge) цели против этого выстрела получает штраф −20 (не лишает права на Избегание полностью, если цель не застигнута Врасплох); если Выверенный Выстрел убивает цель, все её союзники в 10 м, видевшие гибель, обязаны пройти тест Страха (1) — либо тест Подавления −20, если позиция Виндикара не раскрыта."
      ],
      [
        "Мёртвый Насест / Silent Perch",
        "Оборудовав стрелковую позицию (за 1 минуту маскировки вне боя или Полное Действие в укрытии в бою) и оставаясь неподвижным в укрытии в Синскине и Хамелеолиновом Плаще, Виндикар сливается с руинами:\n• Пока Виндикар неподвижен на подготовленном Насесте, его обнаружение проверяется единым тестом Awareness−30 (заменяет встречный тест Stealth и не складывается с бонусами Chameleoline Cloak и Синскина; ауспексы и Unnatural Senses также проходят этот тест с −30, кроме прямого контакта или теплового сканирования в пределах 10 м без термоэкрана; враг, видевший, как Виндикар занимал позицию, игнорирует этот штраф). Благодаря абсолютной бесшумности и подавлению вспышки оружия Экзитус (корбук, стр. 194) первый выстрел с подготовленного Насеста не раскрывает\n• позицию автоматически: попытка вычислить стрелка по раневому каналу и траектории проходит с Awareness−20. Каждый последующий выстрел с той же точки без смены позиции ослабляет этот штраф на +10 (до −10, затем +0). Сразу после выстрела с Насеста Виндикар может в конце этого же Хода Свободным Действием залечь (принять положение лёжа; корбук, стр. 32) или сместиться глубже за укрытие, не теряя статуса подготовленного Насеста (поскольку Лечь и смещение имеют тип Движение, штраф −30 к ответной стрельбе от Chameleoline Cloak Best.Q, корбук, стр. 247, в этот Раунд не сохраняется — действует стандартная защита укрытия и положения лёжа −20)."
      ],
      [
        "Владыка Экзитуса / Master of the Exitus",
        "• В руках Виндикара храмовая пара оружия раскрывается до предела своих возможностей:\n• Помимо штатного переключения между 3 заряженными магазинами за Свободное действие через встроенный Ammo Selector (корбук, стр. 193, 199), Виндикар умеет за Полудействие дослать 1 единичный спецпатрон Экзитус (Shieldbreaker, Turbopenetrator или Hellfire) напрямую в патронник без смены всего магазина. Предельная Баллистика: используя Spy Mask (корбук, стр. 246) в связке с Omni-Scope (корбук, стр. 199), он способен вести огонь из Exitus Rifle на сверхдальней дистанции свыше Экстремальной (900 м; корбук, стр. 35) — вплоть до Rng × 4 (1200 м). Такие выстрелы всегда требуют Полного Прицеливания и получают неснимаемый штраф −20 (не компенсируемый Marksman или Scope). Ближний Рубеж: 1 раз за бой Виндикар может сбросить винтовку на тактический ремень и выхватить Exitus Pistol за Свободное Действие (без таланта Quick Draw). Кроме того, его одиночные выстрелы из Exitus Pistol не получают штрафа −20 за стрельбу в рукопашную схватку и не задевают союзников при обычном промахе на 1–2 Провала (корбук, стр. 34, 37; кроме Критического Провала 96–00)."
      ]
    ],
    "talents": [
      [
        "Deadshot Recalibration / Поправка Ветра и Сердца",
        1,
        "Нет",
        "1 раз за бой при проведении Выверенного Выстрела или первого выстрела с подготовленного Мёртвого Насеста Виндикар может перебросить проваленный тест BS (правило одного переброса на тест сохраняется). Пока на нём надета Spy Mask, атмосферные помехи (ливень, пыль, обычный дым и туман, но не Завесовая Бомба и не тьма Варпа) не накладывают штрафов на его стрельбу даже без Прицеливания и из любого оружия, включая Exitus Pistol и выстрелы в Карауле.",
        "Чистота",
        [
          "bs",
          "finesse"
        ]
      ],
      [
        "Neural Mask Link / Прямой Канал Маски",
        1,
        "I 40",
        "Храмовые височные порты и ментальная выучка позволяют Виндикару активировать прямой нейроинтерфейс Spy Mask (корбук, стр. 246: одновременная работа всех режимов оптики и Unnatural Senses (50) по данным ауспекса) уже при I.b 4+ (вместо I.b 7+ по корбуку). Также получает +10 к Awareness в контрснайперском поиске.",
        "Прозрение",
        [
          "per",
          "tech"
        ]
      ],
      [
        "Banked Shot / Расчётный Рикошет",
        2,
        "BS 60, Logic+0",
        "Если цель скрылась за углом или переборкой вне прямой видимости, но Виндикар точно знает её текущее положение (видел в прошлом Раунде, засекает ауспексом Spy Mask в 50 м или получает пикт-наводку союзника) и рядом есть твёрдая отражающая поверхность (металл, камень, феррокрит), он может провести Одиночный Выстрел рикошетом со штрафом −20 BS без штрафа слепой стрельбы. Цель теряет бонус укрытия со стороны рикошета, но выстрел не может быть Избирательным в глаза или сочленения и не получает бонусных кубов Accurate.",
        "Прозрение",
        [
          "bs",
          "knowledge"
        ]
      ],
      [
        "Overwatch of the Spire / Караул Шпиля",
        2,
        "Tracking Aim",
        "Занимая Караул (Overwatch; корбук, стр. 35) с Exitus Rifle или иной винтовкой S/–/–, Виндикар может сузить сектор наблюдения (отказавшись от стандартных 45° Караула и 180° сектора Fish-Eye Sight внутри Omni-Scope; корбук, стр. 199) до 1 конкретной цели или коридора шириной 4 м: когда цель открывается в этой зоне до начала его следующего Хода, одиночный выстрел в Карауле получает бонус Полу-Прицеливания (+10, удваивается Accurate до +20) и активирует свойство Accurate (добавляя не более +1d10 бонусного урона от Accurate на прерывающем выстреле).",
        "Стойкость",
        [
          "per",
          "fieldcraft"
        ]
      ],
      [
        "Headshot Verdict / Приговор Экзитуса",
        3,
        "BS 65, Sharpshooter",
        "1 раз за бой, выполняя Выверенный Выстрел (по процедуре Баллистического Досье) по Избирательной локации из оружия Экзитус, Виндикар снижает порог свойства Extreme на кубах урона этого выстрела на 1 (например, Extreme (9) → Extreme (8), а у Hellfire Extreme (8) → Extreme (7); снижение не распространяется на +5d10 кубы пробития патрона Turbopenetrator; корбук, стр. 194). Если этот выстрел вызывает Экстремальный Урон (корбук, стр. 34), Виндикар бросает 2d5 по таблице Критических Повреждений и выбирает лучший результат вместо одного 1d5.",
        "Чистота",
        [
          "bs",
          "offence"
        ]
      ]
    ]
  },
  {
    "name": "Каллидус",
    "god": "",
    "race": "Человек",
    "group": "Официо Ассасинорум",
    "req": "Раса Человек; A 50, F 45; Deceive+20, Acrobatics+10, Scrutiny+10; призыв Храма Каллидус (биоинженерная перестройка под Полиморфин, без иных Элитных Архетипов).; 3500 xp",
    "lore": "Чужое лицо за плечом советника, фазовый клинок в рукаве и ядовитая паранойя, выжигающая заговор изнутри. Перестроенная под Полиморфин плоть Каллидус позволяет месяцами жить в логове жертвы, ударить в миг сброса личины и раствориться в толпе, оставив выживших подозревать друг друга.",
    "become": "Рекрут проходит мучительную гормональную и клеточную перестройку в лабораториях Храма Каллидус, позволяющую её телу безопасно принимать Полиморфин, а затем выдерживает экзамен многомесячного внедрения в охраняемый дом под чужим лицом. Получив Фазовый Нож К’Тан и Нейральный Шредер, агент перестаёт существовать под собственным именем.",
    "charBonus": "+5 A, +5 F",
    "freeTalents": "Exotic Weapon Training (C’Tan Phase Knife) (корбук, стр. 86, 217), Exotic Weapon Training (Neural Shredder) (корбук, стр. 86, 193), Melee Training (Нож) (корбук, стр. 86), Assassin Strike (корбук, стр. 73), Mimic (корбук, стр. 91), Unremarkable (корбук, стр. 91), Step Aside (корбук, стр. 66)",
    "freeTraits": "Unnatural A (+2) (корбук, стр. 110)",
    "costOfPath": "Цена Пути (Бремя Чужих Лиц): Каллидус не может брать другие Элитные Архетипы. Глубокая перестройка психики под чужие личины размывает собственное «я»: проведя более 7 суток подряд в одной чужой роли без уединения или протокола дебрифинга, Каллидус проходит тест W+0 или получает 1 очко Безумия. Утрата C’Tan Phase Knife или Neural Shredder — тяжкое Прегрешение (−1d5 Inf)",
    "gear": "C’Tan Phase Knife / Фазовый Нож К’Тан (корбук, стр. 217–218: Exotic, П, Нож, Rng 1–3, 1d10+5 R, Pen 14, Felling (6), Power Field, Precise, Bl 0; игнорирует силовые щиты кроме некронских фазовых, кабель питания считается Chains); Neural Shredder / Нейральный Шредер (корбук, стр. 193–194: Exotic, пистолет, 20 м, S/–/–, 2d10+2 X, Pen 4, Clip 12, Rld 3, Maximal, Shocking, Spray; бьёт в голову, поглощается через W.b, автопробитие брони для Shocking); 6 доз Полиморфина (корбук, стр. 283; восполняется Храмом между миссиями); Синскин (глава VIII: AP 4, Max.A —, Soft, Sealed, +10 Stealth/Acrobatics; адаптированная версия Храма Каллидус меняет цвет и фактуру вместе с Полиморфином, имитируя обычную одежду и униформу)",
    "traits": [
      [
        "Мастер Полиморфина / Polymorphine Mastery",
        "• Генетические модификации Храма полностью раскрывают свойства Полиморфина (корбук, стр. 283):\n• Независимо от исходного пола Каллидус препарат действует по высшему порогу: длительность каждой дозы составляет 24 часа, Пост-Эффект (урон в A) сни-\n• жается до 1 уровня Усталости (вместо 1d10 или 2d10+5 урона в A), а порог Зависимости не срабатывает при штатном режиме до 1 дозы в сутки. Под действием Полиморфина смена внешности в пределах человеческого вида (любой пол, возраст, черты лица и комплекция ±40% — уровень 5+ Успехов) занимает Полудействие без теста. Перестройка костей и плоти под гуманоидного ксеноса того же Размера (Размер 0: эльдар, орк, тау, гибрид генокрадов) требует 1 минуты и теста A+10 — любой успех на этом тесте сразу даёт эффект порога 7+ Успехов (корбук, стр. 283). Проведя минимум 1 час живого наблюдения за конкретным человеком (или изучив подробные аудио- и пикт-записи), Каллидус копирует его внешность, походку, мимику и тембр (Mimic; корбук, стр. 91), получая +20 к тестам Deceive при выдаче себя за него (обход гено-сканеров и сканеров сетчатки по-прежнему требует отдельного инструментария вроде Disguise Kit Best.Q; корбук, стр. 258)."
      ],
      [
        "Удар из-под Маски / Strike from Behind the Mask",
        "Когда доверенное лицо вытягивает из рукава живой фазовый клинок, жертва на долю секунды цепенеет — но настороженный боец ещё может поймать ложное движение:\n• Условия активации (1 раз за сцену): Каллидус провела не менее 10 минут в активной маскировке (под Полиморфином или в роли внутри окружения цели) и оставалась нераскрытой до начала атаки. В момент сбрасывания личины (первая одиночная рукопашная атака C’Tan Phase Knife либо выстрел Neural Shredder) Каллидус проходит Встречный тест Deceive+10 против Scrutiny+0 или Awareness+0 цели (на выбор цели; цели с талантом Paranoia или предупреждённые о диверсантах получают +10): Победа Каллидус — ветка C’Tan Phase Knife (одиночная рукопашная атака): цель считается Застигнутой Врасплох против этого удара (корбук, стр. 32, 34: атака получает +30 и тип Незримое, цель теряет Реакцию на Избегание этого удара; цель не считается Беспомощной и не пропускает ход, если бой уже начался), а удар получает фиксированную прибавку +½ A.b (окр. ▲) к урону и +1 Успех строго для правила замены куба урона (корбук, стр. 34; значение Pen клинка при этом не превышает базовых 14); Победа Каллидус — ветка Neural Shredder (Spray; корбук, стр. 170, 193–194): обманутая цель (и строго только она, а не прочие существа в конусе 30°) лишается права на бросок A+0 для отмены попадания от Spray, теряет Реакцию на Избегание этого выстрела и получает +½ A.b (окр.▲) к урону; Победа цели: жертва в последний миг замечает угрозу — атака проходит как обычная без статуса Врасплох, без отмены A+0 и без бонуса урона, а цель сохраняет Реакцию на Избегание."
      ],
      [
        "Царство Смятения / Reign of Confusion",
        "• Вслед за ударом Каллидус в стане врага вспыхивает паранойя — никто больше не уверен, кто стоит рядом:\n• Шок Предательства (1 раз за бой): в тот Раунд, когда Каллидус впервые сбрасывает маскировку и наносит урон цели (либо совершает явную диверсию посреди врагов), все разумные вражеские наблюдатели в пределах 15 м проходят тест W−10 (или W−20, если погиб их командир либо Каллидус скрывалась в облике одного из их соратников): провалившие теряют Реакцию до конца текущего Раунда, не могут передавать и получать бонусы Командного Присутствия (корбук, стр. 51–52) до конца следующего Хода и получают штраф −10 к Awareness и BS. Уход в Толпу: применив Assassin Strike (корбук, стр. 73) в помещении с укрытиями, сумерках, дыму или в скоплении людей, Каллидус может немедленно совершить попытку Stealth+10 для сокрытия из поля зрения, а в начале следующего Хода за Полудействие (под активным Полиморфином) сменить внешность на новую нейтральную личину."
      ]
    ],
    "talents": [
      [
        "Stolen Cadence / Украденный Голос",
        1,
        "Mimic",
        "Выступая под Полиморфином в облике вражеского офицера или сановника, Каллидус может отдавать его подчинённым ложные распоряжения и Короткие Команды (отход, смена сектора, пропуск агентов) через Встречный тест Deceive+10 против Scrutiny+0 (или W+0 истинного командира, если он рядом): при победе подчинённые выполняют не очевидно самоубийственный приказ 1 Раунд или до прямого разоблачения (повторная попытка на тех же людях идёт с −20).",
        "Чистота",
        [
          "fel",
          "social"
        ]
      ],
      [
        "Impossible Contortion / Вывихнутая Плоть",
        1,
        "Acrobatics+10",
        "Текучие связки под Полиморфином позволяют Каллидус свободно пролезать в вентиляцию и щели на 2 Размера меньше своего (Размер 0 → проём Размера −2; корбук, стр. 30), выворачиваться из обычных наручников и пут за Полное Действие тестом Acrobatics+10 и получать +20 к освобождению из Борьбы и эффекта Snare.",
        "Чистота",
        [
          "ag",
          "fieldcraft"
        ]
      ],
      [
        "Gallery of Masks / Галерея Личин",
        2,
        "Deceive+20",
        "Каллидус хранит в мышечной и голосовой памяти до I.b ранее изученных конкретных личин (прошедших часовое наблюдение) и под активным Полиморфином переходит в любую из них за Полудействие без повторного наблюдения, сохраняя бонус +20 к Deceive.",
        "Прозрение",
        [
          "int",
          "social"
        ]
      ],
      [
        "Neural Overdrive / Резонанс Шредера",
        2,
        "Exotic Weapon Training (Neural Shredder)",
        "Точная настройка импульса Neural Shredder (корбук, стр. 193–194): существа со слабой волей (W ≤ 35) в конусе Spray её Шредера получают штраф −10 к тесту A+0 на уклонение от струи, а тест T+0 против свойства Shocking проходит с −10 (и +1 дополнительным Раундом Оглушения при провале на 3+ Провала).",
        "Прозрение",
        [
          "bs",
          "offence"
        ]
      ],
      [
        "Phase Feint / Фазовый Прокол",
        3,
        "WS 45, Exotic Weapon Training (C’Tan Phase Knife)",
        "1 раз за бой перед одиночной рукопашной атакой C’Tan Phase Knife (корбук, стр. 217–218) Каллидус смещает фазу живого металла: попытка Парировать этот удар получает штраф −20 (кроме некронского фазового и психосилового оружия), клинок игнорирует свойство Reinforced обычного и технологического вражеского оружия (не действует на мистическое — психосиловое, руническое, демоническое, Оружие Наследия — и некронское фазовое оружие, как у Searing Blade; корбук, стр. 218), а если броня цели в точке удара превышает AP 14, Pen этого единственного удара возрастает до 18.",
        "Чистота",
        [
          "ws",
          "finesse"
        ]
      ]
    ]
  },
  {
    "name": "Эверсор",
    "god": "",
    "race": "Человек",
    "group": "Официо Ассасинорум",
    "req": "Раса Человек; WS 45, A 50, T 45; Athletics+10 или Acrobatics+10, Dodge+10; призыв Храма Эверсор (подсадка второго сердца, нейро-шунтов и желез стимуляторов, крио-стазис между миссиями; без иных Элитных Архетипов).; 3000 xp",
    "lore": "Орудие шокового террора, спускаемое с орбиты в крио-капсуле туда, где нужно вырезать весь командный бункер за одну минуту. В его плоть вшиты второе сердце, железы боевого коктейля и терминальный биодетонатор; каждый впрыск разгоняет его за пределы человеческой выносливости — и неизбежно ломает тело тяжёлым отходняком, когда бой стихает.",
    "become": "Кандидат переживает жесточайшую биохимическую и хирургическую перестройку в клиниках Храма Эверсор (смертность среди неофитов превышает половину), получает имплантацию резервного сердца, желез боевого коктейля и терминального биодетонатора. Вне контрактов его держат в крио-стазисе на борту судна Храма или Инквизиции.",
    "charBonus": "+5 WS, +5 A, +3 T",
    "freeTalents": "Exotic Weapon Training (Neuro Gauntlet) (корбук, стр. 86, 217), Exotic Weapon Training (Executioner Pistol) (глава VIII — покрывает оба профиля Пистолета Палача: болт Ex(Executioner) и иглу Ex(Needler); при выборе замены пистолета на Bolt Pistol Best.Q вместо этого таланта выдаётся Weapon Training (Bolt), корбук, стр. 86), Weapon Training (Power) (корбук, стр. 86), Melee Training (Меч) (корбук, стр. 86), Frenzy (корбук, стр. 77), Battle Rage (корбук, стр. 77), Berserk Charge (корбук, стр. 77), Swift Attack (корбук, стр. 72), Sprint (корбук, стр. 63), Lightning Reflexes (корбук, стр. 62)",
    "freeTraits": "Unnatural A (+2) (корбук, стр. 110)",
    "costOfPath": "Цена Пути (Крио-Стазис и Зверь в Крови): Эверсор не может брать другие Элитные Архетипы. Нестабильная химия и агрессивное психокондиционирование разрушают его социальные навыки: он получает −20 ко всем социальным тестам (кроме Intimidate, где получает +10). При длительном пребывании вне боя без крио-стабилизации или подавителей Храма любая серьёзная провокация требует теста W+0, иначе Эверсор срывается в Frenzy. Утрата снаряжения Храма — тяжкое Прегрешение",
    "gear": "Neuro Gauntlet / Нейро Перчатка (корбук, стр. 217–218: Exotic, Л, Когти.Р, Rng 1, 1d10+3 R, Pen 3, Extreme (8), Reinforced, Toxic (4), Bl 0; яд игнорирует иммунитеты Daemonic и Stuff of Nightmares, на 3/5/7+ Успехах −5 к тесту и +1d10 к урону яда, распадается без следа); Power Sword (Good.Q) (корбук, стр. 211: 1р [2р, Об], Меч, Rng 2–4, 1d10+5 E, Pen 5, Power Field, Bl +1); Executioner Pistol / Пистолет Палача (глава VIII: комби-оружие Болт — 30 м, S/2/–, 1d10+6 X, Pen 4, Clip 8, Rld 1, Combi, Reliable, Tearing + Игла — 45 м, S/–/–, 1d10+1 R, Pen 2, Clip 8, Rld 1, Accurate, Precise, Silenced, Toxic (4); при желании заменяется на Bolt Pistol Best.Q, корбук, стр. 177, с одновременной заменой Exotic Weapon Training (Executioner Pistol) на Weapon Training (Bolt)); Melta Bomb ×2 (корбук, стр. 188), подкожный железистый резервуар Храма Эверсор (по активации работает как подкожный Chem Injector Best.Q, корбук, стр. 247, но вмещает 10 доз боевого коктейля Храма — смеси очищенного Frenzon и Slaught; восполняется Храмом между миссиями), Синскин (глава VIII)",
    "traits": [
      [
        "Железы Боевого Коктейля / Frenzon Gland & Combat Cocktail",
        "• Подкожный железистый резервуар Эверсора разгоняет его тело до запредельных перегрузок, но каждый впрыск неизбежно взимает тяжёлую цену после боя:\n• Активация Коктейля (Свободное Действие в начале Хода, тратит 1 дозу): Эверсор мгновенно входит в Ярость (Frenzy; корбук, стр. 77) на 1d5 + T.b Раундов. Пока активен Коктейль, сверх обычной Frenzy (+10 WS, S, W, иммунитет к Оглушению, автопроход Морали, игнорирование штрафа −10 от Усталости) и Battle Rage (сохраняет Парирование) Эверсор сохраняет Уклонение (Dodge), получает +2 к SPD и Unnatural S (+1), может выбирать приоритетного врага среди видимых противников и имеет право стрелять из пистолета в упор или в ближнем бою (вопреки ограничению Frenzy «только рукопашная», корбук, стр. 77). При этом он по-прежнему обязан сближаться и атаковать врага каждый Ход; если врагов в прямой видимости не осталось, обязан пройти тест W+0,\n• иначе бросается на ближайшего союзника или крушит окружение. Форсаж Передозировки (не более 1 раза за Ход, максимум 2 раза за бой): уже находясь под Коктейлем, Эверсор может впрыснуть ещё 1 дозу за Свободное действие, чтобы до конца текущего Хода дополнительно получить +1 Реакцию (эффект Slaught; корбук, стр. 281) и +10 к WS и BS (компенсируя штраф −20 BS Ярости для точной стрельбы в упор из Executioner Pistol). Отходняк: как только действие Коктейля заканчивается, тело Эверсора накрывает химический обвал — он немедленно получает 2 уровня Усталости (плюс ещё 2 уровня Усталости и 1d5 временного урона в T и P за каждый применённый в этом бою Форсаж Передозировки) и на 1 час получает штраф −10 ко всем тестам I, P и A. Обычный Detox (корбук, стр. 279) лишь переводит его в Оглушение, но не снимает Усталость от выгорания тканей (восстанавливается отдыхом, крио-капсулой или профильным уходом Medicae). Без стабилизирующей дозы или крио-стазиса раз в 3 дня его T и W временно снижаются на −10."
      ],
      [
        "Био-Детонация / Bio-Meltdown",
        "Резервное сердце и перенасыщенные взрывоопасными ферментами ткани не дают Эверсору остановиться, пока он дышит, а его гибель превращают в последний заряд:\n• Пока активен Боевой Коктейль, Эверсор получает +20 к тестам T против Кровотечения, ядов и эффектов, вызывающих Оглушение, а 1 раз за бой при получении Критического Эффекта (кроме мгновенной смерти и уничтожения головы) может пройти тест T+0, чтобы отсрочить его последствия до окончания действия Коктейля (после чего травма немедленно вступает в силу). Мёртвая Рука: в момент окончательной гибели Эверсора (когда он не спасён Чудесным Спасением; отменить детонацию нельзя) его железы и энергоблок мгновенно взрываются. Все существа и объекты в радиусе 5 м (включая союзников) получают попадание 2d10+8 X, Pen 6, Blast (5), Corrosive (2) (уклонение по правилам Blast; корбук, стр. 36). Тело Эверсора и всё его храмовое снаряжение безвозвратно уничтожаются в плазменно-кислотной вспышке."
      ],
      [
        "Шквал Резни / Lightning Slaughter",
        "Эверсор создан, чтобы ворваться в помещение и перебить охрану прежде, чем та успеет поднять оружие:\n• Во время Натиска (Charge; корбук, стр. 37) Эверсор может провести комбинированный штурмовой удар: вместе с основной одиночной атакой Натиска (Neuro Gauntlet или Power Sword) он наносит либо 1 дополнительный одиночный удар другим рукопашным оружием (Power Sword / Neuro Gauntlet), либо 1 одиночный выстрел в упор из Executioner Pistol (или Bolt Pistol) — оба броска в этом Натиске идут со штрафом −10 (соблюдая лимит 1 Атаки за Ход; Swift Attack на Натиск по правилам корбука, стр. 72, не применяется,\n• а свойство Toxic срабатывает по одной и той же цели не более 1 раза за этот Натиск, даже если попали оба удара или игла). Прорыв сквозь Трупы (1 раз за Раунд): убив или выведя из строя противника в ближнем бою, Эверсор немедленно совершает бесплатное перемещение на ½ SPD м (не вызывающее свободных атак от поверженного и смежных с ним врагов в 1 м) к следующей цели."
      ]
    ],
    "talents": [
      [
        "Sentinel Array / Сенсорный Массив",
        1,
        "Lightning Reflexes",
        "Черепной радар-массив отслеживает периметр на 360°: Эверсора невозможно застать Врасплох, он не получает штрафов на Избегание от атак с фланга и со спины и получает +2 к Инициативе в закрытых помещениях и при штурме засад.",
        "Прозрение",
        [
          "per",
          "fieldcraft"
        ]
      ],
      [
        "Toxin Rip / Нейро-Разрыв",
        2,
        "Exotic Weapon Training (Neuro Gauntlet)",
        "Эверсор рвёт стыки доспеха когтями Neuro Gauntlet (корбук, стр. 217–218), открывая путь нейротоксину: значение Pen Перчатки повышается на +2 (до Pen 5), а при попадании по бронированной цели с 3+ Успехами (или при Избирательном попадании в сочленение вне Ярости; корбук, стр. 34) цель получает дополнительный штраф −10 к первому тесту T против свойства Toxic (4) Перчатки (работает и в состоянии Ярости; не чаще 1 раза за Раунд по одной цели).",
        "Доблесть",
        [
          "ws",
          "offence"
        ]
      ],
      [
        "Adrenal Surge / Адреналиновый Рывок",
        2,
        "T 45",
        "1 раз за бой в свой Ход (Свободное Действие, тратит 1 дозу Коктейля) второе сердце Эверсора даёт аварийный выброс: он мгновенно получает 1d5 + T.b временных Аблативных Ран (не лечатся, сгорают по окончании боя; корбук, стр. 42) и сбрасывает Оглушение и обычное Кровотечение. В конце боя добавляет +1 уровень Усталости к Отходняку.",
        "Стойкость",
        [
          "t",
          "defence"
        ]
      ],
      [
        "Killing Momentum / Вихрь Бойни",
        3,
        "WS 55, Swift Attack",
        "Строго не более 1 раза за Раунд, если Эверсор убивает или выводит из строя противника в ближнем бою и после шага от Прорыва сквозь Трупы в досягаемости его оружия оказывается другой враг, он может потратить свою Реакцию (или принять +1 Усталость сверх Отходняка, если Реакций нет), чтобы немедленно нанести этому новому врагу 1 Обычную Рукопашную Атаку.",
        "Доблесть",
        [
          "ws",
          "offence"
        ]
      ],
      [
        "Volatile Payload / Катализатор Смерти",
        3,
        "T 50",
        "Расширенные железы-катализаторы усиливают Био-Детонацию до 3d10+10 X, Pen 8, Blast (8), Corrosive (3). Кроме того, пока Эверсор жив и находится под действием Боевого Коктейля, его дымящееся, искажённое химией тело внушает ужас: враги, впервые атакованные им в ближнем бою в эту сцену или начинающие Ход в базовом контакте с ним, проходят тест Страха (1).",
        "Стойкость",
        [
          "t",
          "offence"
        ]
      ]
    ]
  },
  {
    "name": "Кулексус",
    "god": "",
    "race": "Человек (Пария)",
    "group": "Официо Ассасинорум",
    "req": "Раса Человек (субраса Пария; корбук, стр. 6, глава II); BS 40, W 45; Stealth+20, Awareness+10; призыв Храма Кулексус (вывезен в тайную цитадель Храма на краю Галактики; без иных Элитных Архетипов).; 3500 xp",
    "lore": "Живая прореха в мироздании, вызывающая животный ужас даже у братьев из других Храмов. Одиночный охотник на колдунов и демонов, он обращает чужую силу Варпа в боеприпас для шлема Animus Speculum, стирает себя из восприятия смертных контуром Эфириума и высасывает Пси-Рейтинг прямо из жертвы.",
    "become": "Найденный агентами Официо ребёнок с геном Парии проходит бесчеловечную изоляцию в недрах Храма Кулексус, где его учат сжимать и направлять собственную пустоту, как клинок. Завершив испытания в камерах с захваченными псайкерами, он получает Animus Speculum и синскин с контурами Эфириума.",
    "charBonus": "+5 BS, +5 W",
    "freeTalents": "Deadeye Shot (корбук, стр. 79), Fearless (корбук, стр. 93), Hard Target (корбук, стр. 66), Hatred (Псайкеры) (корбук, стр. 77), Hatred (Демоны) (корбук, стр. 77), Step Aside (корбук, стр. 66)",
    "freeTraits": "Unnatural W (+2) (корбук, стр. 110 — расширяет базовую ауру Парии W.b × 3 м и усиливает встречные проверки Воли)",
    "costOfPath": "Цена Пути (Анафема Судьбы и Изгой среди Живых): Как абсолютный Пария (корбук, стр. 6), Кулексус лишён Очков Судьбы, не может обладать True Faith и Чудесами Веры, его Cor навсегда остаётся 0, и ни одна его способность не тратит и не восстанавливает Очки Судьбы (даже при сжатии ауры до собственного тела его чёрная душа полностью обрывает нити Судьбы). Сохраняются все социальные штрафы Парии (−30 с имеющими душу, −60 с псайкерами и демонами; корбук, стр. 6); Кулексус не может выступать формальным командиром отрядов обычных людей (кроме других Парий или сервиторов) и не может брать другие Элитные Архетипы. Утрата Animus Speculum — тяжкое Прегрешение",
    "gear": "Animus Speculum / Анимус Спекулюм (корбук, стр. 246: шлем с Warp Sight, управлением шириной ауры Парии от «только на себя» до ×2 радиуса, усилителем «стирания из восприятия» при сжатии ≤ ½ радиуса, накопителем до 50 психических зарядов и встроенным оружием Arcanum Eye / Арканный Глаз: пистолет, 50 м, S/3/5, 1d10+6 E, Pen 0, Accurate, Extreme (9), Independent, Sanctified, Warp Weapon, 5 зарядов за выстрел, +1 куб урона и −1 к Extreme за каждые полные 4 бPR псайкера или 25 Inf демона); Психо-Аут Граната ×4 (глава VIII: Метательное, Rng S.b × 3 м, R 5, Wt 0.5 кг, 1d10+5 E, Pen 4, Blast (4); псайкеры в радиусе теряют 1d5 тPR до конца следующего Раунда и сбрасывают поддержание психосил, демоны получают удвоенный базовый урон и проходят тест Warp Instability; восполняются Храмом между миссиями); Синскин (глава VIII: AP 4, Max.A —, Soft, Sealed, +10 Stealth/Acrobatics, интегрированный с контуром Эфириума)",
    "traits": [
      [
        "Эфириум / Etherium",
        "• Синскин Кулексуса в связке со сжатым полем Animus Speculum (корбук, стр. 246) создаёт когнитивную пелену — мозг существа с душой инстинктивно соскальзывает с зияющей пустоты. Выбор ширины поля определяет баланс между неуловимостью и подавлением Варпа:\n• Режим Сверхсжатия (аура сжата строго «только на себя» либо до радиуса ≤ 3 м): пока Кулексус носит Синскин и Animus Speculum в этом режиме, все атаки обладающих душой существ (кроме других Парий, бездушных машин и некронов) по нему получают штраф −20 на любых дистанциях, а бонусы Прицеливания и свойства Accurate против него не действуют. Аура при этом не накрывает удалённых врагов и почти не питает накопитель Анимуса; при сжатии «только на себя» отключается и Fear. Полусжатый режим (от 4 м до ½ базового радиуса — штатный порог усилителя Animus Speculum; корбук, стр. 246): когнитивное размытие Эфириума накладывает −20 только на стрелковые атаки с дистанции свыше 10 м (вблизи и в рукопашной цель уже ощущает пустоту телом, поэтому Прицеливание, Accurate и атаки в пределах 10 м проходят без штрафа Эфириума). Если противник внутри этой ауры проваливает штатный тест W−20 усилителя Animus Speculum (корбук, стр. 246), его разум вытесняет образ ассасина до начала его следующего Хода или пока Кулексус не атакует его — первая атака Кулексуса по этой цели становится Незримой (корбук, стр. 34), а при уходе из поля зрения в памяти свидетелей с W ≤ 45 остаётся лишь размытое пятно (−30 к Awareness и Inquiry при опознании). Полная / расширенная аура (> ½ радиуса, до ×2): максимальное подавление Варпа, Fear (2/3) и быстрый сбор зарядов Анимуса, но защита Эфириума полностью отключена.\n• Переключение режима ширины ауры выполняется Свободным Действием не чаще 1 раза за Ход (нельзя расширить и снова сжать ауру в один и тот же Ход)."
      ],
      [
        "Пожиратель Пси-Рейтинга / Psychic Siphon",
        "• Кулексус обращает саму силу Варпа против её хозяев, втягивая психическую энергию прямо в накопитель Animus Speculum (корбук, стр. 246):\n• Всякий раз, когда внутри активной ауры Парии Кулексуса вражеский псайкер проваливает психотест, его поддерживаемая психосила гаснет от ауры либо ритуал обрывается аурой, Animus Speculum немед-\n• ленно получает +5 психических зарядов (в пределах максимума 50). Опустошение Ведьмы (1 раз за Раунд): когда выстрел из Arcanum Eye (корбук, стр. 246) наносит непоглощённый урон псайкеру или демону, жертва обязана пройти тест W−10 (усиленный ещё на −5 за каждые полные 2 Успеха попадания сверх первого, максимум −25): псайкер при провале теряет 1 пункт тPR (при 3+ Провалах — 2 пункта тPR) до конца своего следующего Хода, а Animus Speculum мгновенно втягивает +5 психических зарядов за каждый отнятый пункт тPR; демон при провале теряет 1 Реакцию до начала своего следующего Хода и получает штраф −10 к своему обязательному тесту Warp Instability (корбук, стр. 6, 110). Удержание Заряда и Порог Подпитки: при наличии 20+ зарядов в Animus Speculum Кулексус может подавить естественную утечку в начале Хода, даже если все враги отступили из его ауры на 1 Раунд (при 2 и более пустых Раундах подряд штатная потеря 20 зарядов в начале Хода по корбуку, стр. 246, действует как обычно). Союзники и пленные вне активного боя не могут поднять заряд Animus Speculum выше 10 психических зарядов — накопление 11–50 зарядов и их удержание происходят исключительно в активном бою от враждебных источников."
      ],
      [
        "Нечто Неправильное / Abomination of the Void",
        "Чёрная дыра на месте души Кулексуса стократ мучительнее ауры обычного Парии (корбук, стр. 6):\n• Пока его аура Парии не сжата до самого себя (то есть касается окружающих), Кулексус обладает трейтом Fear (2) (корбук, стр. 108) для всех обладающих душой существ внутри его ауры — и Fear (3) для псайкеров и демонов (по корбуку, стр. 6, псайкеры и демоны в ауре Парии игнорируют любые эффекты, позволяющие автоматически проходить тесты Морали и Страха; на других Парий и бездушные механизмы Страх не действует). Касание Бездны: помимо базового урона касания Парии (бPR непоглощаемого R урона псайкерам и 3d10 демонам; корбук, стр. 6), Кулексус использует W вместо S в тестах удержания Борьбы (Grapple) против псайкеров и демонов, а его безоружные атаки по ним получают свойство Warp Weapon (корбук, стр. 170) и наносят дополнительно +1d5 непоглощаемого урона (не чаще 1 раза за Раунд на одну цель)."
      ]
    ],
    "talents": [
      [
        "Hollow Veil / Полая Пелена",
        1,
        "Stealth+20",
        "Скрывает даже сам провал в Варпе вокруг Кулексуса: его невозможно отследить косвенными предсказаниями Прорицания, Таро, ритуалами Наблюдения (корбук, стр. 413) и непрямыми пси-ловушками, а любая попытка засечь саму чёрную дыру его ауры через Psyniscience получает штраф −30.",
        "Стойкость",
        [
          "wp",
          "fieldcraft"
        ]
      ],
      [
        "Soul-Horror / Ужас Бездушного",
        2,
        "W 50",
        "Когда псайкер или демон внутри ауры Кулексуса проваливает тест Страха или Warp Instability, боль отрыва от Варпа сковывает его: он получает дополнительный штраф −10 ко всем тестам до конца своего следующего Хода, а все атаки демона по Кулексусу (включая физическое оружие) дополнительно получают −10.",
        "Доблесть",
        [
          "wp",
          "social"
        ]
      ],
      [
        "Life Drain / Вытягивание Жизни",
        2,
        "W 50",
        "Удерживая обладающее душой существо в Захвате / Борьбе (Grapple), Кулексус за Полудействие (Тип: Атака, Борьба; не более 1 раза за Раунд) прижимает ладони к жертве и проходит Встречный тест W+0 против W+0 цели (псайкеры с −бPR × 3 от ауры): при победе жертва получает 1d5 + ½ W.b (окр.▲) временного урона в W (при W = 0 впадает в кошмарный сон; корбук, стр. 42) и 1 уровень Усталости, а Animus Speculum поглощает +10 психических зарядов (при применении на пленных вне активного боя заряд шлема не поднимается выше порога 10 зарядов).",
        "Прозрение",
        [
          "wp",
          "offence"
        ]
      ],
      [
        "Pariah’s Backlash / Ответный Шок Бездны",
        3,
        "W 55",
        "Когда псайкер атакует Кулексуса Непрямой психосилой (корбук, стр. 6, 290), Кулексус может заодно с Реакцией Избегания от этой психосилы (не тратя дополнительной Реакции; либо отдельной Реакцией, если от Непрямой психосилы нельзя Избегать, корбук, стр. 32–33) резко раскрыть линзу Animus Speculum: снижает эPR этой психосилы против себя на −2 (минимум 1) и получает +20 к тесту Избегания от неё. Если при этом сам колдующий псайкер находится внутри его ауры Парии, он обязан немедленно пройти тест W−10 или получить 1 уровень Усталости и потерять поддержание 1 активной психосилы.",
        "Стойкость",
        [
          "wp",
          "defence"
        ]
      ],
      [
        "Speculum Overcharge / Фокусировка Анимуса",
        3,
        "BS 50, W 55",
        "1 раз за бой, имея в Animus Speculum не менее 30 психических зарядов, Кулексус за Полное Действие разряжает весь накопленный запас (30–50 зарядов) в единый луч Arcanum Eye по одной цели в 50 м: выстрел считается Одиночным с Полным Прицеливанием (+20, удваивается Accurate до +40 на попадание, но без бонусных кубов урона от Accurate), добавляет +1d10 E урона за каждые полные 15 зарядов (+2d10 за 30–44 заряда, максимум +3d10 за 45–50 зарядов; бонусные кубы не вызывают Экстремальный Урон) и снижает поглощение W.b псайкеров и демонов на −2 (минимум 1; для прочих целей поглощение W.b не меняется). После выстрела накопитель обнуляется (0), и шлем не может стрелять до конца следующего Хода.",
        "Чистота",
        [
          "bs",
          "offence"
        ]
      ]
    ]
  },
  {
    "name": "Ванус",
    "god": "",
    "race": "Человек",
    "group": "Официо Ассасинорум",
    "req": "Раса Человек; I 55, P 45; Logic+20, Tech-Use+10, Security+10, Scholastic Lore (Cryptology)+10 (корбук, стр. 59–61); призыв Храма Ванус (обучен в Чёрных Библиотеках данных Вануса; без иных Элитных Архетипов).; 2500 xp",
    "lore": "Инфоцит-аналитик, для которого чистейшее убийство обходится без единого выстрела. Выпуская колонию кибернетических микро-дронов, Ванус врезается в когитаторы, авто-турели, шлюзы и вокс-каналы врага, переписывает коды «свой-чужой» и стравливает противников друг с другом прежде, чем те поймут, кто перерезал провода.",
    "become": "Кандидат сдаёт экзамен «Бескровного Приговора» — устраняет защищённую цель в моделируемом или реальном улье, не войдя с ней в прямой бой, исключительно через перехват систем, утечки сведений и руки её собственных врагов. После посвящения ему вживляют нейровокс-шунт управления Инфоцитами и выдают наручный инфо-ткач Data-Loom.",
    "charBonus": "+5 I, +5 P",
    "freeTalents": "Total Recall (корбук, стр. 94), Paranoia (корбук, стр. 62), Foresight (корбук, стр. 94), а также на выбор Exotic Weapon Training (Needler) или Exotic Weapon Training (Dartcaster) (корбук, стр. 86, 193 — под выбранный пистолет самообороны)",
    "freeTraits": "Unnatural I (+1) (корбук, стр. 110)",
    "costOfPath": "Цена Пути (Догмат Чистых Рук): Ванус не может брать другие Элитные Архетипы. Храм Ванус презирает грубую бойню: если Ванус вынужден лично прикончить главную цель контракта в открытой перестрелке или рукопашной вместо устранения через саботаж, перехват систем или чужие руки, миссия признаётся несовершенной (награда Inf за контракт снижается вдвое). Захват и расшифровка Инфоцитов Храма противником — тяжкое Прегрешение",
    "gear": "Колония Инфоцитов / Infocytes (глава VIII: R 5, Wt 0.5 кг; 3 активных микро-дрона — кибер-насекомые разведки и врезки Храма, Размер −4 [−40 на попадание по корбуку, стр. 30], 1 Рана, AP 0, Hoverer (6) и лазанье по стенам и вентиляции, бесшумные, оптика + вокс-передатчик + разъём врезки; не занимают слоты Миньонов, не имеют собственных Характеристик и не могут атаковать напрямую; утраченные восполняются Храмом между миссиями); Cogitator (Best.Q) (корбук, стр. 255 — миниатюризированный наручный инфо-ткач Data-Loom, Wt 1 кг, +10 к тестам); Храмовая Комм-Пиявка (автономная мини-версия Comm Leach Best.Q, корбук, стр. 254: Wt 0.5 кг, R 4, не требует подключения к Vox Caster и статичной установки на столе, +10 к перехвату); Визор Нетспектр / Netspectre (глава VIII: R 5, Wt 0.5 кг; мультиспектральный ретинальный дисплей, фото-визор и интерфейс управления Инфоцитами); на выбор: Needler Pistol (Best.Q) (корбук, стр. 193) или Dartcaster (Good.Q) (корбук, стр. 193–194 — со штатным нейротоксином Toxic (4)); Синскин (глава VIII)",
    "traits": [
      [
        "Рой Инфоцитов / Infocyte Swarm",
        "• Колония из 3 микро-дронов Инфоцитов служит глазами, ушами и пальцами Вануса по всему комплексу:\n• Ванус управляет Инфоцитами по закрытому нейровокс-каналу на дистанции до I.b × 50 м (используя друг друга и местные вокс-сети как ретрансляторы; за сплошными экранированными переборками — до 50 м по акустическому или кабельному каналу). В бою перемещение 1 Инфоцита (до 6 м за Ход, Hoverer (6)) выполняется Свободным Действием 1 раз за Ход, а одновременное перестроение всей колонии из 2–3 дронов — Полудействием. Скрытая Разведка: Инфоцит передаёт Ванусу живой пикт- и аудиопоток, позволяя проводить тесты Awareness, Scrutiny и Logic из безопасного укрытия. Обнаружение Инфоцитов проверяется единым тестом Awareness−30 при неподвижности или скрытном перемещении (Размер −4; корбук, стр. 30) либо Awareness−20 при активной стыковке вплотную к терминалу. Физическая Врезка: за Полудействие Вануса Инфоцит стыкуется с терминалом, кабелем вокса, камерой, замком, авто-турелью или разъёмом охранного сервитора, предоставляя Ванусу удалённый доступ к этой системе и бонус +10 к Tech-Use и Security при её взломе. Одна вспышка Haywire или попадание Blast мгновенно уничтожают Инфоцита."
      ],
      [
        "Перехват Узлов и Подмена ИФФ / System",
        "Hijack & IFF Spoof Получив доступ к когитатору, системе безопасности или вокс-узлу (напрямую или через врезавшийся Инфоцит), Ванус за Полное Действие проходит Встречный тест Tech-Use+0 (или Security+0) против Инфограждения сети (корбук, стр. 368; при отсутствии Инфограждения — против I оператора либо модификатора от +0 до −20 по уровню охраны). При победе он на 1 + ½ Успехов (окр.▼) Раундов (или до ручной перезагрузки оператором; не более 1 перехвата на конкретный узел одновременно) активирует один из трёх эффектов:\n• Подмена ИФФ («Свой-Чужой»): переписывает коды авто-турели, охранного сервитора, минного периметра или автоматического шлюза — система начинает опознавать врагов Вануса как нарушителей и открывает огонь (либо срабатывает) по ближайшему из них, игнорируя союзников Вануса. Для перехвата боевого автоматона под прямым кортикальным контролем вражеского техножреца требуется победа в тесте Tech-Use−20 против Tech-Use+0 техножреца. Разрыв Вокса и Помехи Сенсоров: глушит локальный тактический вокс в зоне узла (противники не могут передавать Командное Присутствие и Короткие Команды по воксу; корбук, стр. 51–52) либо навязывает ложную картинку пикт-камерам, ауспексам и шлемным авточувствам (−10 к Awareness и BS подключённых врагов на 1 Раунд при 3+ Успехах). Техногенная Ловушка (мгновенное одноразовое срабатывание): перегружает силовой щиток, паропровод, грузовой кран, магнитный замок или герметичную переборку в пределах узла — создаёт в точке срабатывания однократную ударную опасность радиусом 3 м (1d10+4 E(El), Pen 2, Shocking либо 2d10 I(Cr) обрушение или зажим; существа в зоне 3 м могут отскочить тестом A+0 без траты Реакции, как от Spray; корбук, стр. 170) либо герметично блокирует отсек бронедверью на 1 + ½ Успехов (окр. ▼) Раундов до взлома Security−20 или разрушения двери."
      ],
      [
        "Смерть Чужими Руками / Kill by Proxy",
        "Ванус выигрывает схватку до первого выстрела, просчитывая слабые звенья охраны и срывая планы противника утечками:\n• Расчёт Схватки (Начало боя): если до начала боя Ванус наблюдал за полем хотя бы 1 минуту (лично или через Инфоцитов) либо взломал местный канал связи, он проходит тест Logic+0: за каждые 2 Успеха (максимум +3) сам Ванус и до I.b союзников на его вокс-канале получают +1 к Инициативе на этот бой, а 1 скрытая засада или ловушка в зоне обзора Инфоцитов немедленно раскрывается. Утечка Кодов и Компромата: потратив 1 час на обработку перехваченных данных и пройдя тест Scholastic Lore (Cryptology)+0 или Logic+0, Ванус проводит точечную информационную диверсию (поддельный рапорт, ложная тревога в соседнем секторе, компрометирующая утечка): вражеская фракция оттягивает часть патруля или охраны на сцену либо конкретная цель получает −10 к социальным тестам и\n• Реквизиции в пределах текущей миссии (не наносит постоянного урона Влиянию цели)."
      ]
    ],
    "talents": [
      [
        "Ghost in the Feed / Призрак в Потоке",
        1,
        "Security+10",
        "Подключившись к локальной сети наблюдения или когитатору (напрямую или через Инфоцита), Ванус тестом Tech-Use+0 против Инфограждения в реальном времени вырезает себя и до I.b союзников с пикт-камер, датчиков Screamer (корбук, стр. 254) и журналов доступа, а также подменяет архивные логи (расследование подлога в дальнейшем идёт со штрафом −20).",
        "Прозрение",
        [
          "int",
          "tech"
        ]
      ],
      [
        "Rapid Splice / Мгновенная Врезка",
        1,
        "Tech-Use+10",
        "Стыковка Инфоцита с узлом или прямое подключение к терминалу выполняются за Свободное Действие вместо Полудействия, а первый тест Перехвата Узлов и Подмены ИФФ в каждом бою получает бонус +15 и занимает Полудействие вместо Полного действия.",
        "Чистота",
        [
          "int",
          "finesse"
        ]
      ],
      [
        "Predictive Killbox / Расчётный Капкан",
        2,
        "Logic+20",
        "1 раз за бой в свой Ход за Полудействие Ванус просчитывает траекторию 1 цели, видимой ему лично или через Инфоцита (тест Logic+0): до начала следующего Хода Вануса 1 выбранный союзник на его вокс-канале получает +10 к атаке по этой цели, а её тест Избегания против этой атаки получает штраф −15. Если цель ещё не знала о позиции атакующего союзника, этот единственный удар дополнительно получает +30 и тип Незримое (аналогично Скрытной Атаке, корбук, стр. 34, без навязывания пропуска хода от статуса Врасплох).",
        "Прозрение",
        [
          "per",
          "knowledge"
        ]
      ],
      [
        "Blackout Protocol / Протокол Затмения",
        2,
        "Scholastic Lore (Cryptology)+20",
        "1 раз за сцену при успешном Перехвате Узлов на центральном когитаторе или вокс-ретрансляторе комплекса Ванус запускает каскадный сбой в радиусе до 100 м (или 1 палубы/ сектора) на 1d5 + 2 Раундов: гаснет штатный свет (штраф Тьмы для врагов без оптики), отключаются обычные вокс-бусины и неэкранированные авто-двери, а незащищённая электроника на 1 Раунд подвергается эффекту поля Haywire фиксированной интенсивностью 3 («Слабое Нарушение», корбук, стр. 168, без броска 1d10: штраф −10 к действиям с высокотехнологичным снаряжением, −1 SPD силовой броне и Машинам, Машины имеют только 1 Полудействие).",
        "Чистота",
        [
          "int",
          "tech"
        ]
      ],
      [
        "The Perfect Accident / Идеальный Несчастный Случай",
        3,
        "I 60, Logic+30, Inf 35",
        "1 раз за сюжетную арку (крупную операцию), проведя минимум 1 сутки сетевой разведки по досье цели и победив во Встречном тесте Logic−10 и Scholastic Lore (Cryptology)−10 против I+0 / Inf+0 цели (или Scrutiny+0 / Security+0 главы её службы безопасности и контрразведки — берётся высший показатель), Ванус выстраивает цепочку утечек и подлогов между целью и её соперниками, властями или культами. В ближайшую ключевую сцену вмешивается третья сила (засада конкурента, рейд Арбитрес или Инквизиции, сбой охраны или мятеж подчинённых), выманивая цель из убежища и отвлекая часть её охраны — вплоть до половины при 3+ Успехах перевеса, либо приводя к гибели чужими руками, если у цели не хватает ресурсов отразить удар. При провале встречного теста контрразведка цели засекает утечку и усиливает режим безопасности.",
        "Прозрение",
        [
          "int",
          "social"
        ]
      ]
    ]
  },
  {
    "name": "Вененум",
    "god": "",
    "race": "Человек",
    "group": "Официо Ассасинорум",
    "req": "Раса Человек; I 45, A 40; Trade (Chymist)+20, Medicae+10, Sleight of Hand+10 (корбук, стр. 59, 61); призыв Храма Вененум (вырос в токсин-садах Храма, прошёл митридатизацию; без иных Элитных Архетипов).; 2500 xp",
    "lore": "Алхимик тихой смерти, в чьих руках кубок амасека, застёжка плаща и игла Дарткастера опаснее болтера. Отравитель Храма Вененум собирает бинарные токсины из двух безвредных реагентов прямо в крови жертвы, задаёт им отложенный таймер и стирает следы яда так, чтобы консилиум списал смерть на больное сердце.",
    "become": "С детства приучаемый к микродозам смертельных ядов в закрытых оранжереях и лабораториях Храма Вененум, кандидат доказывает своё искусство, синтезируя с нуля целевой бесследный токсин и устраняя испытуемого так, чтобы врачебный консилиум признал смерть естественной. В награду он получает полевой набор алхимика и право на санкционированную капсулу Генофага.",
    "charBonus": "+5 I, +3 A, +3 T",
    "freeTalents": "Exotic Weapon Training (Dartcaster) (корбук, стр. 86, 193 — покрывает и храмовый Дротикомёт Вененум, глава VIII), Exotic Weapon Training (Needler) (корбук, стр. 86, 193), Poisoner (корбук, стр. 70 — при Избирательном попадании ядовитым оружием цель перебрасывает успешный тест, урон яда бросается дважды), Resistance (Poison) (корбук, стр. 67), Unremarkable (корбук, стр. 91)",
    "freeTraits": "Unnatural T (+1) (корбук, стр. 110)",
    "costOfPath": "Цена Пути (Ядовитая Кровь): Вененум не может брать другие Элитные Архетипы. Многолетняя химическая перестройка изменила его обмен веществ: обычная Первая Помощь чужих медиков (не знакомых с его формулами) восстанавливает ему на 2 Раны меньше (минимум 1), а длительность обычных боевых стимуляторов на нём сокращается вдвое. Несанкционированная передача рецептур Храма либо случайное массовое отравление непричастных имперских чиновников вопреки директиве — тяжкое Прегрешение",
    "gear": "Dartcaster / Дарткастер (Good.Q) (корбук, стр. 193–194: Exotic, пистолет, 20 м, S/–/–, 1d10 R, Pen 0, Clip 6, Rld 2, Combi, Reliable, Precise, Revolver, Toxic (4), бесшумный; не наносит урон по Ранам — бросок урона определяет пробитие брони для инъекции любого яда-инъекции) либо храмовый Дротикомёт Вененум / Venenum Dartcaster (глава VIII: Exotic, пистолет, 30 м, S/–/–, 1d10+2 R, Pen 2, Clip 6, Rld 2, Precise, Reliable, Revolver, бесшумный; аналогично определяет пробитие брони для инъекции яда из запаса владельца); Needler Pistol (Best.Q) (корбук, стр. 193: Ex(Needler), пистолет, 45 м, S/3/5, 1d10+1 R, Pen 2, Clip 60, Rld ½, Accurate, Precise, Toxic (1), бесшумный + Scope); Полевой Набор Алхимика Вененум (компактная химлаборатория уровня Best.Q инструментов для ядов, Wt 1.5 кг, даёт +20 к Trade (Chymist) по правилам Крафта; корбук, стр. 467); штатный запас токсинов Храма на миссию: 6 порций ядов R 0–2 и 2 порции ядов R 3 обычного Качества (Comm.Q; корбук, стр. 285–287; кроме Agent Delta и Agent Sigma, требующих мозговой жидкости псайкера-донора, корбук, стр. 286; Escape остаётся строго капсулой самоубийства и нейтрализуется при любом смешении), 2 дозы Countertox / Detox (корбук, стр. 279) и 1 санкционированная капсула Genophage / Генофаг (Comm.Q; корбук, стр. 287; выдаётся Храмом строго на одну утверждённую живую цель контракта, требует 5 минут настаивания на её генетическом материале, не более 1 дозы на миссию, не реквизируется и не синтезируется в поле, не действует на существ с иммунитетом к ядам — Daemonic, Stuff of Nightmares, Machine, Undying; против живых сверхсуществ уровня Кустодиев, Примархов, Тиранов Улья, Лордов-биомутантов и иных биологических целей с Unnatural T (4+) Генофаг не срабатывает без спасброска — цель проходит одиночный тест T−20, не усиливаемый калибровкой и не подлежащий перебросу от Poisoner: при успехе теряет половину текущих Ран и получает 3d10 непоглощаемого урона C(Tx) вместо мгновенной гибели, при провале умирает в конце следующего Хода по корбуку, стр. 287); Синскин (глава VIII)",
    "traits": [
      [
        "Полевой Синтез Вененума / Venenum Synthesis",
        "• Вененум синтезирует и калибрует яды по правилам Крафта (корбук, стр. 467–468):\n• Быстрый полевой синтез (Comm.Q): за 1 рабочую смену (8 часов, тест Trade (Chymist)+0 с инструмен-\n• тами и базовыми реагентами) он может синтезировать 1 порцию яда обычного Качества (Comm.Q) из каталога корбука (стр. 285–287) Редкостью R 0–2 — а в стационарной лаборатории или Apothecarion (корбук, стр. 259) с редкими прекурсорами 1 порцию Comm.Q Редкостью R 3 (Agent Delta и Agent Sigma всегда требуют псайкера-донора; корбук, стр. 286). Для создания ядов Качества Good.Q (×4 Банка), Best.Q (×14 Банка) и любых ядов R 4 (Банк 60 и уникальные редкие реагенты) в полном объёме применяются стандартные расширенные Банки и штрафы Редкости и Качества Крафта (корбук, стр. 467–468). Genophage (R 5) невозможно изготовить в поле — его выдаёт только Храм. Тонкая Калибровка (1 модификация на порцию): потратив 1 час лабораторной работы и пройдя тест Trade (Chymist)+0 над готовой порцией яда R 0–3, Вененум придаёт ей одно из трёх свойств: Усиление Формулы: налагает дополнительный штраф −10 на тест T против этого яда (суммарный штраф от Качества и калибровки не может превышать −30 сверх базового модификатора яда; для ядов на механике Toxic (X) повышает X на +1, не выше потолка Toxic (5)); Смена Вектора: переводит яд на смежный вектор (Рана ↔ Инъекция либо Еда ↔ Контакт через кожу; корбук, стр. 285); не применяется к ядам без спасброска T/W (Escape, Morpeus, Mindwipe, Mindmend), к психоактивным реагентам на мозговой жидкости псайкера (Agent Delta, Agent Sigma; корбук, стр. 286), к кислотному газу TP-III и к Genophage; Био-Маскировка: лишает яд цвета, вкуса и запаха — он не засекается вкусом, нюхом, дегустацией и Нейроглотисом Астартес (требует инструментального анализа или целенаправленного теста Awareness−20 / Medicae−20)."
      ],
      [
        "Бинарные и Отложенные Токсины / Binary & Delayed Agents",
        "Почерк Храма Вененум — поражать жертву, когда ассасин уже покинул систему, либо собирать смертельную формулу прямо в кровотоке из двух безобидных веществ:\n• Инкубационный Таймер: модифицируя порцию яда вектора Еда, Контакт или Инъекция (1 час, тест Trade (Chymist)+0; кроме Escape, Agent Delta, Agent Sigma и Genophage без таланта Lethal Incubation), Вененум задаёт точную задержку срабатывания от 10 минут до 24 часов. В период инкубации яд инертен и не даёт симптомов; яд с задержкой свыше 1 часа нельзя использовать для мгновенного боевого урона Toxic. Бинарный Токсин: Вененум может разделить 1 порцию яда R 0–3 со спасброском T/W (не применяется к ядам без спасброска — Escape, Morpeus, Mindwipe, Mindmend — а также к Agent Delta, Agent Sigma, TP-III и Genophage) на Компонент А (полностью инертное вещество, маскируемое под вино, парфюм, мазь или пыль на бумагах; не определяется обычными тестами ядов, держится в организме жертвы до 48 часов) и Компонент Б (триггер — капля другого напитка, дым благовония или выстрел иглой Dartcaster / Needler). Когда носитель Компонента А\n• получает Компонент Б, яд мгновенно синтезируется в кровотоке: эффективность превентивного Countertox снижается вдвое, а первый тест T против яда получает дополнительный штраф −10 (в пределах общего потолка калибровки −30)."
      ],
      [
        "«Естественные Причины» и Чтение Химии / Natural Causes & Forensic Ghost",
        "• Смерть от рук Вененума редко поднимает тревогу, оставляя зацепку лишь самому дотошному вскрытию:\n• Скрытая Патология: все синтезированные или модифицированные Вененумом яды распадаются в тканях в течение 1 часа после смерти жертвы, имитируя отказ сердца, инсульт или скоротечную лихорадку. Обычный осмотр и рядовое вскрытие всегда фиксируют естественную причину; доказать факт отравления способен лишь квалифицированный специалист (Инквизиция, Магос Биологис, Апотекарий, Верипекс), проведший полноценную лабораторную экспертизу со штрафом −20 к Medicae или Scholastic Lore (Chymistry) (либо −30, если применён Бинарный Токсин). Чтение Химии: Вененум получает +20 к Medicae и Trade (Chymist) при диагностике отравлений, опознании ядов и подборе противоядий, за Полудействие тестом Awareness+0 распознаёт известные яды R 0–3 в пище, воздухе или на ране и никогда не отравляется случайно при работе со своими реагентами."
      ]
    ],
    "talents": [
      [
        "Precise Injection / Точная Игла",
        1,
        "Exotic Weapon Training (Dartcaster) или (Needler)",
        "При стрельбе из Dartcaster, Дротикомёта Вененум или Needler с Прицеливанием Вененум снижает штраф за Избирательную атаку по незащищённой бронёй локации или сочленению (корбук, стр. 34) ещё на 10 (поверх свойства Precise; корбук, стр. 169). Кроме того, по сочленениям Dartcaster и Дротикомёт Вененум получают +2 к броску определения пробития брони (корбук, стр. 42, 194; без добавления урона по Ранам).",
        "Чистота",
        [
          "bs",
          "finesse"
        ]
      ],
      [
        "Mithridatism / Привитая Кровь",
        1,
        "Resistance (Poison)",
        "Годы митридатизации даруют Вененуму полный иммунитет к собственным ядам R 0–2 (кроме Genophage, настроенного на его собственную ДНК) и дополнительный бонус +10 (итого +20 вместе с Resistance (Poison)) ко всем тестам T против прочих ядов, токсичных газов и свойства Toxic. Кроме того, Вененум не Оглушается Пост-Эффектом препарата Detox (корбук, стр. 279).",
        "Стойкость",
        [
          "t",
          "defence"
        ]
      ],
      [
        "Co-Synergistic Compound / Двойная Смесь",
        2,
        "Trade (Chymist)+20, Scholastic Lore (Chymistry)+10",
        "За 1 час лабораторной работы и тест Trade (Chymist)−10 Вененум соединяет в одной дозе два разных яда R 0–2 с общим вектором и спасброском T/W (нельзя включать яды без спасброска — Escape, Mindwipe — и Agent Delta/Sigma; максимум один из двух ядов может наносить прямой урон Toxic или C(Tx), а второй обязан быть контролирующим или ослабляющим — например, Deadlock, Midnighter, Rattle, Tranq, Hallucinogen; корбук, стр. 285–286). Жертва проходит тест против каждого из двух эффектов отдельно.",
        "Прозрение",
        [
          "int",
          "knowledge"
        ]
      ],
      [
        "Kiss of the Venenum / Поцелуй Вененума",
        2,
        "Mithridatism, Sleight of Hand+10",
        "С помощью защитных лаков и подкожных мембран Вененум может безопасно для себя нанести 1 дозу контактного яда R 0–3 со спасброском T/W (базового либо переведённого на Контакт; не применяется к ядам без спасброска — Escape, Morpeus, Mindwipe, Mindmend — а также к Agent Delta, Agent Sigma и Genophage) на собственные губы, ладони или перчатки Синскина на срок до 1 часа и передать её при поцелуе, рукопожатии, толчке в толпе (Встречный тест Sleight of Hand+10 против Awareness+0) либо безоружном касании или Захвате в бою без пробития брони, если в точке касания открыта кожа цели (1 контакт расходует дозу).",
        "Чистота",
        [
          "ag",
          "finesse"
        ]
      ],
      [
        "Lethal Incubation / Длинный Поводок",
        3,
        "I 50, Trade (Chymist)+30",
        "Предел Инкубационного Таймера расширяется с 24 часов до 1d10 дней (точная задержка задаётся в часах), а Компонент А Бинарного Токсина сохраняется в крови жертвы до 7 суток. Кроме того, 1 раз за миссию Вененум может перевести санкционированную Храмом капсулу Genophage (корбук, стр. 287) на вектор Еда либо задать ей задержку до 6 часов (ограничение против живых сверхсуществ с Unnatural T (4+) и исключение существ с иммунитетом к ядам сохраняются в полном объёме).",
        "Прозрение",
        [
          "int",
          "finesse"
        ]
      ]
    ]
  },
  {
    "name": "Верипекс",
    "god": "",
    "race": "Человек",
    "group": "Адептус Арбитрес",
    "req": "Раса — Человек; архетип Арбитр; характеристики I 40, P 35; навыки Medicae+10, Logic+10 (или Scrutiny+20), Scholastic Lore (Judgement)+10.; 1500 xp",
    "lore": "Судебный криминалист, патологоанатом и баллистик участка. По углу раневого канала, пороховой гари, составу яда и остаточному фону запретных артефактов Верипекс восстанавливает картину преступления с точностью когитатора. Его заключение вшивают в обвинительный акт, который не развалит ни стряпчий гильдии, ни советник шпилевого дома.",
    "become": "Проктор или Судья направляет наиболее методичного арбитра в секционные залы и криминалистические когитатории участка на годовую практику при судебном морге. По завершении стажировки Верипекс получает личную печать эксперта-криминалиста и допуск на опечатанные места преступлений.",
    "charBonus": "+5 I, +3 P",
    "freeTalents": "Total Recall (корбук, стр. 94; если уже изучен — Analytical Eye, корбук, стр. 64, или любой Талант Ур. 1 со склонностью I/Knw, требованиям которого персонаж отвечает), Foresight (корбук, стр. 94; если уже изучен — любой Талант Ур. 2 со склонностью I/Knw, требованиям которого персонаж отвечает)",
    "costOfPath": "Цена пути (Неприкосновенность Протокола): фальсификация улики, сокрытие подтверждённого вещественного доказательства или дача заведомо ложного экспертного заключения караются как тяжкое Прегрешение (глава I): при раскрытии Верипекс теряет 2d10 Inf и подлежит Внутренней Проверке",
    "gear": "Investigator Kit (Good.Q; корбук, стр. 165, 257), Auspex (Good.Q; корбук, стр. 165, 254), Medkit (Good.Q; корбук, стр. 165, 257), Dataslate (Good.Q; корбук, стр. 253 — с защищённой базой баллистических и химических эталонов)",
    "traits": [
      [
        "Реконструкция Места Преступления / Crime Scene Reconstruction",
        "• Верипекс читает нетронутое или частично зачищенное место происшествия как открытый протокол:\n• Потратив 10 минут на осмотр места преступления, Верипекс проходит одну сводную проверку Logic (I)+0 или Awareness (P)+0 (с учётом Investigator Kit и Auspex по обычным правилам): за каждый Успех (максимум I.b) он фиксирует 1 Подтверждённую Улику — Мастер сообщает один конкретный правдивый факт о происшествии (точное время, число участников, рост, вес или особенность походки, тип оружия или боеприпаса, угол и дистанцию атаки, путь отхода). При 3+ Успехах Верипекс дополнительно восстанавливает полную последовательность событий на месте (кто вошёл первым, где завязалась борьба, что пытались скрыть или инсценировать). 1 раз за сцену Верипекс может потратить 1 Очко Судьбы, чтобы без броска обнаружить 1 скрытую физическую улику, которую пропустили все остальные участники сцены, либо получить 1 конкретную правдивую зацепку о преступнике (при условии, что физический след существует)."
      ],
      [
        "Неопровержимое Досье / Irrefutable Dossier",
        "Собранные Верипексом вещественные доказательства ломают защиту обвиняемого и в допросной, и в суде:\n• Против подозреваемого, в отношении которого Верипекс лично задокументировал минимум 2 Подтверждённые Улики по текущему делу, сам Верипекс и любой союзник, изучивший его досье, получают +10 к проверкам Interrogate, Scrutiny и Intimidate (+20, если собрано 4+ Подтверждённых Улик; бонус не складывается с бонусом Ордера базового Арбитра — берётся наибольший, а суммарный бонус от способностей Адептус Арбитрес и Досье к этой проверке не превышает +30). Попытки подозреваемого солгать через Deceive вопреки предъявленным фактам получают штраф −10 (−20 при 4+ Уликах). Когда Верипекс прикладывает своё досье к запросу на Ордер (глава VIII), Проктор, Маршал или Судья получает +20 к проверке Scholastic Lore (Judgement) на его выдачу."
      ],
      [
        "Взгляд Криминалиста / Forensic Eye",
        "Привычка замечать микроповреждения брони, следы смазки, швы имплантов и мышечное напряжение выручает Верипекса и в схватке:\n• В начале первого Раунда боя (Свободным Действием, если Верипекс не застигнут Врасплох) или за Полудействие в свой Ход (1 раз на конкретную цель за сцену) Верипекс изучает 1 видимого противника проверкой Awareness (P)+0 или Medicae (I)+0. При успехе Мастер раскрывает скрытые ранения и бионику цели, уязвимые сочленения брони и тип её оружия, а до конца сцены 1 раз за Раунд либо сам Верипекс, либо 1 союзник, которому он указал точку поражения по воксу (Свободное Действие), снижает штраф Избирательной Атаки (корбук, стр. 34) по этой\n• цели на 10 (на 20 при 3+ Успехах) и получает +1 Pen к этой атаке."
      ]
    ],
    "talents": [
      [
        "Forensic Autopsy / Судебное Вскрытие",
        1,
        "Medicae+10",
        "Час работы с телом и успешная проверка Medicae (I)+0 безошибочно устанавливают точное время и причину смерти, тип оружия или яда, порядок нанесения ран и наличие ксено-, аугметических или мутационных вмешательств. Успех засчитывается как 1 Подтверждённая Улика для Досье.",
        "Прозрение",
        [
          "int",
          "fieldcraft"
        ]
      ],
      [
        "Chem-Assay / Химический Анализ",
        1,
        "Нет",
        "Персонаж получает +20 к проверкам Logic, Medicae и Tech-Use при определении состава, происхождения и противоядия для ядов, наркотиков, боевой химии, горючих смесей и взрывчатки. При наличии Investigator Kit или Medkit анализ занимает 1d5 минут вместо часа.",
        "Прозрение",
        [
          "int",
          "knowledge"
        ]
      ],
      [
        "Ballistic & Trace Scan / Трасология и Баллистика",
        2,
        "Awareness+10 или Tech-Use+0",
        "Сканирование места происшествия при помощи Auspex (10 минут, тест Tech-Use (I)+0 или Awareness (P)+0) восстанавливает траектории выстрелов и перемещения субъектов за последний час: Мастер точно указывает огневые позиции, калибр или тип энергоимпульса и направление отхода, а проверки Awareness и Inquiry по горячим следам этой сцены получают +10.",
        "Чистота",
        [
          "per",
          "tech"
        ]
      ],
      [
        "Warp Forensics / Криминалистика Варпа",
        2,
        "Logic+10",
        "Верипекс не владеет псайкерским даром и не применяет Psyniscience — он распознаёт физические следы воздействия Варпа: ионизацию, термические аномалии, некроз тканей, помехи Auspex и ритуальную геометрию. Потратив 10 минут и пройдя Logic (I)−10, Forbidden Lore (Psykers)+0 или Forbidden Lore (Warp)+0 (+10 с Auspex), он определяет, применялись ли здесь психосилы или колдовство, примерный масштаб всплеска и природу эффекта.",
        "Прозрение",
        [
          "int",
          "knowledge"
        ]
      ],
      [
        "Prosecutorial Chain / Обвинительная Цепь",
        3,
        "Logic+20, Scholastic Lore (Judgement)+20",
        "Если обвинение опирается минимум на 3 Подтверждённые Улики Верипекса, Судья вправе вынести Приговор (глава VIII) без дополнительного допроса обвиняемого. Любая попытка подсудимого оспорить такой Ордер или Приговор через Inf получает штраф −20, а в суде обвиняемый должен обладать Inf строго выше наибольшего из Inf Верипекса и Судьи, утвердившего дело.",
        "Чистота",
        [
          "int",
          "social"
        ]
      ]
    ]
  },
  {
    "name": "Кастигатор",
    "god": "",
    "race": "Человек",
    "group": "Адептус Арбитрес",
    "req": "Раса — Человек; архетип Арбитр; характеристики WS 40, T 40, S 35; навыки Parry+10, Athletics+0.; 1500 xp",
    "lore": "Тяжёлый боец линий подавления из отрядов Субдукторов. Когда в нижнем улье вспыхивает голодный бунт и сотни рабочих с арматурой и самодельными огнемётами накатываются на магистраль, Кастигаторы смыкают магнитные замки Оцепительных Щитов, подают ток на кромки палиц и шагают вперёд, вминая мятежников в феррокрит.",
    "become": "Арбитр проходит службу в ударных отрядах подавления мятежей, выдержав не менее трёх крупных разгонов бунта в первой шеренге без шага назад. Получив нашивки Кастигатора, он проходит подгонку усиленного панциря и сцепного щита в арсенале участка.",
    "charBonus": "+5 T, +3 WS",
    "freeTalents": "Breacher (корбук, стр. 63; если уже изучен — Stonewall, корбук, стр. 68), Shield Drill (глава IV; если уже изучен — Shock Expert, глава IV, или любой Талант Ур. 1 со склонностью T/Def, требованиям которого персонаж отвечает), Hard Arrest (глава IV; если уже изучен — Combat Master, корбук, стр. 66)",
    "gear": "На выбор: Lock Shield (Good.Q — Оцепительный Щит, корбук, стр. 165, 215–216: Rng 0–3, AP 4, магнитная сцепка) или Shock Shield (Good.Q — Шоковый Щит, корбук, стр. 165, 215–216: Rng 0–3, AP 3, Defensive, ответный разряд 1d10 E, Pen 0, Shocking при парировании безоружных или естественных атак либо при попадании ими в Защитной Стойке); Shock Maul (Best.Q; корбук, стр. 165, 210: Rng 3, +10 к тестам, +1 к урону — итого 1d10+2 E(El)); Arbites Carapace (Best.Q; корбук, стр. 165, 229: AP 7/7/7/7, Max.A 50); 2 Stun Grenade, 2 Photon Grenade, 2 Smoke Grenade (корбук, стр. 187–188) и 2 пары Шоковых Наручников (глава VIII)",
    "traits": [
      [
        "Стена Оцепления / Phalanx of the Lex",
        "Кастигатор обучен держать сплошную линию щитов в тесных коридорах и на площадях улья:\n• Пока Кастигатор держит щит и стоит в базовом контакте хотя бы с 1 союзником со щитом (или в одиночку перекрывает проход шириной до 2 м в Защитной Стойке, корбук, стр. 38), он и все примыкающие союзники со щитами получают +2 AP щита от атак из передней полусферы (180°) и +20 к проверкам против Сбивания с ног и принудительного смещения (для Lock Shield, корбук, стр. 216, вместо этого усиливается штатная магнитная сцепка: +25 за соседа, максимум +50).\n• Орды в ближнем бою со Стеной Оцепления снижают свой бонус к урону от Магнитуды (корбук, стр. 54) на 1 кубик урона (1d10, минимум 0 кубиков), а сам Кастигатор не может быть Окружён (враги не получают бонуса за численное превосходство спереди)."
      ],
      [
        "Гашение Бунта / Riot Suppression",
        "• Кастигатор обучен дробить плотные толпы мятежников и вырубать зачинщиков оглушающим разрядом:\n• Против Орд (корбук, стр. 54) каждая успешная атака Кастигатора рукопашным оружием со свойством Shocking или удар щитом снимает дополнительно 1 единицу Магнитуды (максимум +2 дополнительной Магнитуды за Раунд). Когда Кастигатор применяет свойство Shocking или гранаты Stun / Photon (корбук, стр. 166–167, 170, 187), штраф к проверке сопротивления целей усиливается на −10 (T−10 против Shocking, T−30 против Stun / Concussive (2), P−10 против Photon / Blinding (0)). Этот штраф не складывается со штрафом таланта Shock Expert (глава IV), а суммарный штраф от способностей Адептус Арбитрес к проверке против Shocking не опускается ниже −20."
      ],
      [
        "Скрутить и Оттеснить / Subdue and Cordon",
        "• Кастигатор ломает строй противника и заковывает зачинщиков прямо посреди схватки:\n• 1 раз за Раунд, успешно Спарировав щитом рукопашную атаку противника Размера ≤ 1 либо попав по противнику Размера ≤ 1 оружием со свойством Shocking, Кастигатор может Свободным Действием провести против него встречную проверку Athletics (S)+0 (или WS+0) против Athletics (S)+0, Acrobatics (A)+0 или WS+0 цели (по выбору цели). При победе он отталкивает противника на 2 м назад (при желании занимая его место без провоцирования атак) либо немедленно Сбивает его с ног. В дополнение к таланту Hard Arrest (глава IV) Кастигатор может надеть Наручники или Шоковые Наручники на Сбитую с ног цель Размера ≤ 1 за Полудействие (встречный тест WS+10 против Dodge или Athletics цели), а при наличии Hard Arrest — применять его эффект к Оглушённой цели Свободным Действием (1 раз за Раунд, соблюдая ограничения таланта Hard Arrest по Размеру, броне и S.b цели)."
      ]
    ],
    "talents": [
      [
        "Overcharged Riot Shield / Разряд Шокового Щита",
        1,
        "Shield Drill (глава IV)",
        "Шоковый Щит (корбук, стр. 216) в руках Кастигатора наносит свой электрический разряд (1d10 E, Pen 0, Shocking) не только при безоружных ударах, но и при успешном Парировании любой рукопашной атаки металлическим или проводящим оружием (кроме силового и демонического). 1 раз за Ход при ударе щитом (Тип: Щит, корбук, стр. 40, 215) Кастигатор также добавляет свойство Shocking.",
        "Доблесть",
        [
          "ws",
          "defence"
        ]
      ],
      [
        "Lock-Shield Interlock / Сцепка Оцепления",
        2,
        "WS 45, T 45",
        "Пока Кастигатор стоит в Стене Оцепления, все примыкающие к нему союзники с Lock Shield или Shock Shield получают +10 к проверкам Парирования (не складывается с Shield Drill, глава IV — передаёт его эффект союзникам в строю без этого таланта). Сам Кастигатор может 1 раз за Раунд потратить Реакцию (включая дополнительную Реакцию от Защитной Стойки, корбук, стр. 38), чтобы выполнить Перехват щитом (как Bodyguard, корбук, стр. 65) для защиты соседа в строю от рукопашной атаки спереди.",
        "Стойкость",
        [
          "t",
          "defence"
        ]
      ],
      [
        "Riot Breaker / Таран Подавления",
        2,
        "S 40",
        "Совершая Натиск со щитом на вражескую Орду или плотную группу противников (3+ врагов в радиусе 3 м), Кастигатор пробивает их передний ряд: цель Натиска получает +S.b к урону удара щитом или палицей, а Орда немедленно проходит проверку Подавления (W + Магнитуда − 10, корбук, стр. 54). Отдельные цели Размера ≤ 1 в базовом контакте проходят тест Athletics (S)−10, иначе отбрасываются на 1 м и Сбиваются с ног.",
        "Доблесть",
        [
          "s",
          "offence"
        ]
      ],
      [
        "Gas & Riot Munitions / Спецсредства Разгона",
        2,
        "BS 35",
        "Кастигатор мастерски обращается со спецсредствами разгона (гранаты Stun, Photon, Smoke, Web, Hallucinogenic, Gas Bomb — корбук, стр. 187–188 — и боеприпасы Pellet / Net для дробовика, корбук, стр. 204): он не получает штрафов за бросок гранаты в ближний бой, а при промахе отклонение его гранат уменьшается вдвое (минимум 1 м). Союзники в герметичном Arbites Carapace (Sealed, корбук, стр. 229) или респираторах (корбук, стр. 245) защищены от его газовых завес, при наличии оптики Preysense или Auspex видят сквозь его Smoke (корбук, стр. 170) и получают +10 к атакам против целей под статусами Оглушён, Ослеплён, Отравлен или Галлюцинации от его спецсредств.",
        "Чистота",
        [
          "bs",
          "finesse"
        ]
      ],
      [
        "Break the Riot / Сломить Бунт",
        3,
        "Riot Breaker, WS 50",
        "1 раз за Раунд, когда Кастигатор наносит урон Орде оружием со свойством Shocking либо врезается в неё Натиском во главе строя со щитами (2+ бойца), Орда теряет дополнительно 1d5 Магнитуды и немедленно проходит тест Подавления (W + Магнитуда − 10). Если Магнитуда Орды опустилась ниже половины начальной, вместо Подавления она проходит тест Психологического Урона (W + Магнитуда − 10, с учётом базового штрафа −10 ниже половины Магнитуды; при провале теряет Провалы × 3 Магнитуды, корбук, стр. 54).",
        "Доблесть",
        [
          "wp",
          "offence"
        ]
      ]
    ]
  },
  {
    "name": "Проктор",
    "god": "",
    "race": "Человек",
    "group": "Адептус Арбитрес",
    "req": "Раса — Человек; архетип Арбитр; влияние Inf 30; характеристики F 40, W 35; навыки Command+10, Scholastic Lore (Judgement)+20.; 2500 xp",
    "lore": "Командир участка-крепости и полномочный страж порядка в десятках кварталов улья. В руках Проктора сходятся вокс-каналы патрулей, ключи от оружейной и изоляторов, а также номерная печать оперативных Ордеров. По его приказу опускаются шлюзы секторов, броневики выходят из гаражей, а местные силовики губернатора освобождают улицы для Лекс Империалис.",
    "become": "Судья мира или Лорд-Маршал сектора назначает проверенного ветерана командующим участком-крепостью — после гибели прежнего Проктора, подавления крупного заговора или открытия нового опорного поста в неспокойном улье. Ему вручают шифры вокс-сети участка, ключи от оружейной и номерную Печать Ордеров Участка.",
    "charBonus": "+5 F, +3 W",
    "freeTalents": "Air of Authority (корбук, стр. 89; если уже изучен — Rally, корбук, стр. 89, или любой Талант Ур. 1 со склонностью F/Soc, требованиям которого персонаж отвечает), Iron Discipline (корбук, стр. 90; если уже изучен — Duty Above All, корбук, стр. 90, или любой Талант Ур. 2 со склонностью F/Soc, требованиям которого персонаж отвечает), Weapon Training (Bolt) и Weapon Training (Power) (корбук, стр. 86; если уже изучены — любые другие специализации Weapon Training)",
    "costOfPath": "Цена пути (Ответственность Проктора): провал обороны участка, массовый бунт в вверенном районе без подавления или выпуск ложного либо корыстного Ордера (глава VIII) караются строже, чем для рядового арбитра: за раскрытое злоупотребление властью Проктор теряет 2d10 Inf и немедленно попадает под Внутреннюю Проверку Судьи",
    "gear": "Участок-Крепость (сюжетная база отделения, глава VIII) и Печать Ордеров Участка; Bolt Pistol (Good.Q; корбук, стр. 165, 177: +1 Надёжность, Reliable); на выбор — Arcus Shock Maul (Good.Q; корбук, стр. 165, 210: Rng 3, +5 к тестам) или Power Mace (Good.Q; корбук, стр. 165, 211: Rng 3, +5 к тестам); Arbites Carapace (Best.Q; корбук, стр. 165, 229: AP 7/7/7/7, Max.A 50)",
    "traits": [
      [
        "Власть Участка / Command of the Precinct",
        "• Проктор распоряжается личным составом, арсеналом и авторитетом вверенного ему участка-крепости:\n• Гарнизон на операцию: перед выходом на миссию в своей юрисдикции Проктор может выделить в сопровождение не более 1 активного отделения численностью до Inf.b Арбитров — Обычных Миньонов (снаряжение по лимиту R ≤ 1, корбук, стр. 111: Enforcer Carapace, корбук, стр. 229; Assault Shotgun, стр. 173, либо Shock Maul, стр. 210, и Assault Shield, стр. 215). Погибшие восполняются гарнизоном между миссиями, но бессмысленный расход личного состава влечёт дисциплинарную проверку и −1 Inf. Арсенал участка: стандартный бонус участка к Реквизиции (+10, глава VIII) возрастает для Проктора до +20 при запросе штатного снаряжения Арбитрес и боеприпасов. Верховенство над силовиками: при исполнении имперских обязанностей Давление Проктора действует на планетарных силовиков, гарнизон губернатора и гражданскую администрацию его района вне любой вертикали (с учётом правил юрисдикции, глава VIII)."
      ],
      [
        "Тактические Ордера Участка / Tactical Precinct Warrants",
        "Проктор обращает статьи Лекс Империалис в немедленные оперативные меры. При выдаче Ордера (глава VIII: 1 час и тест Scholastic Lore (Judgement)+0, кроме Ордера на Казнь) Проктор может снабдить его оперативным предписанием (одновременно активно не более 2 оперативных Ордеров):\n• Ордер на Арест и Привод: все союзники, действующие по этому Ордеру, получают +10 к проверкам Inquiry для поиска цели и +10 к тестам Захвата и приёма Оглушить (корбук, стр. 38, 72) при её задержании. Ордер на Обыск и Изъятие: позволяет законно вскрывать опечатанные склады, аристократические поместья и счета, давая +10 к Awareness и Logic при поиске улик и замораживая Реквизицию цели в этом районе на 1d5 дней. Ордер на Привлечение Сил: обязывает местную стражу губернатора выставить кордон, выделить транспорт или передать задержанных Арбитрес в течение 1d5 × 10 минут (отказ приравнивается к бунту против Империума)."
      ],
      [
        "Координация Штурмовых Групп / Watch-Captain’s Coordination",
        "Управляя подчинёнными по шифрованной вокс-сети участка, Проктор передаёт Командное Присутствие (корбук, стр. 51–52) всем подчинённым, которые слышат его по воксу:\n• Проктор увеличивает предел Max.У от уровня Риска (корбук, стр. 51) на +1 при Риске 1–4 (до 4 / 6 / 8 / 11 соответственно; на Риске 5 лимита нет). Когда Проктор отдаёт Короткую или Детальную Команду (корбук, стр. 52) на занятие укрытия, Перебежку или Караул (корбук, стр. 32, 35), подчинённые дополни-\n• тельно получают +10 к связанным тестам (Acrobatics, Stealth или BS при стрельбе из Караула). 1 раз за игровую сессию Проктор может вызвать по воксу Дежурный Патруль (если место действия находится в пределах доступности его улья или района): подкрепление прибывает пешим строем либо высаживается со штатного транспорта участка, который сразу покидает зону боя, через 1d5 + 2 Раундов (или в начале следующей сцены в закрытых глубинах улья) и восполняет потери либо заменяет текущее отделение эскорта, не превышая лимит в 1 активное отделение и Inf.b Обычных Миньонов одновременно."
      ]
    ],
    "talents": [
      [
        "Rapid Warrant Protocol / Ускоренный Ордер",
        1,
        "Scholastic Lore (Judgement)+20",
        "1 раз за сессию Проктор может оформить Экстренный Ордер прямо на месте за Полное Действие под запись вокс-лога участка (тест Scholastic Lore (Judgement)−10; при наличии таланта Letter of the Lex, глава IV, тест проходит без штрафа +0) с обязательством заверить документ в архиве участка в течение 24 часов. Обычное ускорение выпуска Ордеров по-прежнему даёт талант Letter of the Lex.",
        "Прозрение",
        [
          "int",
          "social"
        ]
      ],
      [
        "District Lockdown / Блокада Района",
        2,
        "Command+20",
        "1 раз за сессию Проктор вводит в одном квартале или ярусе улья режим изоляции: через 1d5 часов (вдвое быстрее при поддержке стражи губернатора) все легальные шлюзы, лифты и магистрали перекрыты блокпостами Арбитрес. Любая попытка прорваться или тайно вывезти груз либо беглеца из зоны блокады требует успешной встречной проверки Stealth−20 или Deceive−20 против дозора. Блокада держится до 24 часов; дальнейшее продление требует санкции Судьи.",
        "Прозрение",
        [
          "int",
          "social"
        ]
      ],
      [
        "Internal Audit / Внутренняя Проверка",
        2,
        "Scrutiny+10",
        "Проктор получает +20 к проверкам Scrutiny, Inquiry и Logic при выявлении коррупции, подделки отчётов, сговора с бандами или ереси среди арбитров, силовиков и чиновников Администратума. Уличённый в коррупции должностной противник получает −20 к проверкам сопротивления Давлению Проктора до конца сцены.",
        "Прозрение",
        [
          "per",
          "social"
        ]
      ],
      [
        "Bastion of the Lex / Бастион Участка",
        3,
        "Inf 40, Iron Discipline",
        "Внутри своего Участка-Крепости или на любом укреплённом опорном пункте, подготовленном его гарнизоном не менее 6 часов, все союзники в Командном Присутствии Проктора получают +10 к проверкам Parry, Dodge, Подавления и Страха, а укрытия участка дают дополнительные +2 AP за счёт встроенных бронеставок и бойниц.",
        "Стойкость",
        [
          "wp",
          "defence"
        ]
      ],
      [
        "Precinct Mobilisation / Мобилизация Гарнизона",
        3,
        "Inf 40, Command+20",
        "1 раз за игровую сессию при открытом мятеже или угрозе прорыва в своей юрисдикции Проктор поднимает по тревоге резерв подавления участка: на 1 сцену в его распоряжение поступает Миньон-Орда Арбитров Подавления (Магнитуда 20, Arbites Carapace AP 6, вооружены Shock Maul и Lock Shield; в профиле Орды щиты дают устойчивость к смещению и Захватам без прибавки +4 AP сверх брони, а стрелки ведут огонь строго нелетальными капсулами Pellet, корбук, стр. 204, без бонусных кубиков урона от Магнитуды). Орда не применяется для скрытных миссий и не покидает юрисдикцию участка; гибель более половины Магнитуды без веской причины влечёт расследование Лорда-Маршала.",
        "Стойкость",
        [
          "fel",
          "social"
        ]
      ]
    ]
  },
  {
    "name": "Судья",
    "god": "",
    "race": "Человек",
    "group": "Адептус Арбитрес",
    "req": "Раса — Человек; архетип Арбитр (или любой Элитный Архетип Адептус Арбитрес); влияние Inf 45; характеристики W 45, F 40; навыки Scholastic Lore (Judgement)+30, Interrogate+20.; 3000 xp",
    "lore": "Высший магистрат Лекс Империалис на планете. Перед его чёрной мантией и медными весами Закона умолкают бароны гильдий, капитаны СПО и Планетарные Губернаторы. Судья держит в памяти тысячи томов прецедентов, вынесенных за десять тысячелетий, и одним росчерком пера отправляет целые благородные дома на сервиторизацию или эшафот.",
    "become": "После десятилетий безупречной службы в Адептус Арбитрес и сдачи жесточайших экзаменов по кодексам Лекс Империалис перед конклавом старших Судей сектора кандидата утверждает лично Лорд-Маршал. При возведении в сан Судья приносит вечную клятву беспристрастности, получает Печать Высшего Суда и право выносить окончательные Приговоры от имени Золотого Трона.",
    "charBonus": "+5 W, +5 F",
    "freeTalents": "Peer (Adeptus Arbites) (корбук, стр. 91; если уже изучен — любой другой Peer имперской структуры или Талант Ур. 1 со склонностью F/Soc, требованиям которого персонаж отвечает), Strong Minded (корбук, стр. 100; если уже изучен — Unshakeable Will, корбук, стр. 93), Unbending Law (глава IV; если уже изучен — любой Талант Ур. 3 со склонностью W/Def, требованиям которого персонаж отвечает), Weapon Training (Bolt) или Weapon Training (Power) на выбор под стартовое оружие (корбук, стр. 86; если уже изучен — любая другая специализация Weapon Training)",
    "costOfPath": "Цена пути (Клятва Беспристрастности): Судья обязан карать нарушение Лекс Империалис независимо от рангов, родства и прошлых заслуг — вплоть до союзников по отряду. Сознательное укрывательство Измены или Ереси, получение взятки или заведомо неправосудный смертный приговор караются как тяжкое Прегрешение (глава I), стоят 2d10 Inf и могут повлечь отстранение Лордом-Маршалом",
    "gear": "Мантия Судьи (бронированный плащ поверх панциря) со встроенным Loud Hailer (Good.Q; корбук, стр. 255) и Печатью Высшего Суда; Arbites Carapace (Best.Q; корбук, стр. 165, 229: AP 7/7/7/7, Max.A 50); Когитатор Лекс Империалис (миниатюризованный Cogitator Best.Q, корбук, стр. 255: вес 1 кг, +10 к Scholastic Lore (Judgement) при поиске и сверке прецедентов); на выбор — Bolt Pistol (Best.Q; корбук, стр. 165, 177: +2 Надёжность, Very Reliable) или Arcus Shock Maul (Best.Q; корбук, стр. 165, 210: Rng 3, +10 к тестам, +1 к урону и свойство Shocking на силовом профиле)",
    "traits": [
      [
        "Ходячий Трибунал / Walking Tribunal",
        "• В любом уголке планеты Судья вершит суд именем Императора поверх планетарных властей:\n• Судья обладает полным правом выписывать Ордера любого типа (глава VIII), включая Ордер на Казнь, и выносить окончательные Приговоры (глава VIII: от штрафа и каторги до конфискации имущества рода, сервиторизации и публичной казни) любому имперскому подданному ниже Инквизитора, Магистра Ордена Астартес, Высшего Лорда или Лорда Сектора. Давление Судьи действует на любого имперца с более низким Inf вне любой вертикали (за исключением структур Инквизиции, Адептус Астартес и Адептус Кустодес). Отказ подданного исполнить законно вынесенный Приговор автоматически классифицируется как Мятеж против Империума."
      ],
      [
        "Оглашение Приговора / Sentence of the Lex",
        "• Когда Судья именем Императора зачитывает обвинение и вердикт, теряют самообладание даже закалённые убийцы и мятежные офицеры:\n• 1 раз за сцену (в начале боя либо за Полное Действие во время схватки, если вина цели установлена или преступление совершается на глазах Судьи) Судья оглашает Приговор (Измена или Ересь, глава VIII) 1 конкретному противнику или предводителю вражеской группы в пределах слышимости его голоса или вокс-усилителя, проходя Встречный тест Intimidate (W)+10 (или Scholastic Lore (Judgement) (I)+0) против W+0 цели. При победе Судьи осуждённый получает состояние Обречённый Законом до конца сцены: если цель — имперский подданный (включая ренегатов-людей), её мораль надломлена: она получает −10 к проверкам W и Command, а её подчинённые-люди проходят тест W+0, иначе теряют бонус Командного Присутствия этого лидера на 1d5 Раундов; сам Судья и союзники в его Командном Присутствии получают +10 к проверкам Intimidate, Command и\n• атакам на задержание либо исполнение приговора по Обречённому (если Приговор требует живого ареста — бонус к Захвату и приёму Оглушить, корбук, стр. 38, 72; если казни — +1 к урону по цели)."
      ],
      [
        "Вес Тысячелетнего Прецедента / Weight of Precedent",
        "За каждым словом Судьи стоит десять тысячелетий имперской судебной практики:\n• В любом юридическом споре, суде, допросе или переговорах с имперскими чиновниками Судья может заменять базовую характеристику в проверках Charm, Intimidate или Command на W или I, а при успешной ссылке на исторический прецедент (Scholastic Lore (Judgement)+0) снижает эффективный Inf оппонента в этом споре на 10 (на 20 при 3+ Успехах; снижение не применяется ко встречному тесту Inf в таланте Mandate of Terra). Судья обладает иммунитетом к мирским попыткам Charm, Deceive и Intimidate со стороны лиц с Inf ниже его собственного (в дополнение к защите таланта Unbending Law от Давления и подкупа) и получает +20 к проверкам Scrutiny против ложных показаний на допросе или в суде."
      ]
    ],
    "talents": [
      [
        "Gavel of Dread / Молот Правосудия",
        1,
        "Intimidate+10",
        "При оглашении Приговора (Трейт «Оглашение Приговора») Судья получает +10 к тесту Intimidate и Scholastic Lore (Judgement) (в дополнение к бонусам Ордера и Значка), а сам Осуждённый при провале встречного теста немедленно проходит проверку Страха (2) (корбук, стр. 53; не действует на неразумных существ и демонов).",
        "Доблесть",
        [
          "wp",
          "social"
        ]
      ],
      [
        "Exemplary Execution / Показательная Казнь",
        2,
        "Inf 50",
        "Когда Судья лично или его официальный палач по его приказу приводит в исполнение законный смертный Приговор над изменником либо еретиком на глазах у свидетелей, все верные Империуму союзники, наблюдавшие казнь, получают +10 к проверкам против Страха и Подавления до конца сцены (1 раз за сессию; казнь невиновного не даёт бонуса и карается как Прегрешение).",
        "Доблесть",
        [
          "fel",
          "social"
        ]
      ],
      [
        "Summary Verdict / Приговор на Месте",
        2,
        "W 50",
        "Судья может огласить боевой Приговор (Трейт «Оглашение Приговора») за Полудействие вместо Полного Действия (по-прежнему не более 1 активного Осуждённого за бой). Пока цель носит клеймо Обречённого Законом, сам Судья и союзники в пределах его Командного Присутствия получают против неё +10 к проверкам атак и +2 к урону (либо +1 Pen, если цель в броне AP 6+) до конца боя. Этот боевой бонус заменяет боевой бонус Трейта «Оглашение Приговора» и не суммируется с ним.",
        "Вера",
        [
          "wp",
          "offence"
        ]
      ],
      [
        "Lex Ultima / Высший Прецедент",
        3,
        "Scholastic Lore (Judgement)+30",
        "1 раз за сцену в суде, споре юрисдикций, допросе или переговорах с имперской властью Судья может перебросить проваленную социальную проверку (или проверку Inf либо Давления), процитировав неопровержимую статью Лекс Империалис из архивов Терры, и добавить +1 Успех при успешном перебросе.",
        "Чистота",
        [
          "int",
          "social"
        ]
      ],
      [
        "Mandate of Terra / Мандат Терры",
        3,
        "Inf 60, Peer (Adeptus Arbites)",
        "1 раз за кампанию (или сюжетную арку), располагая документально подтверждёнными доказательствами Измены или Ереси (саботаж Десятины, сговор с врагом, укрывательство культа), Судья вправе предъявить Обвинительный Акт самому Планетарному Губернатору: выиграв встречный тест Inf (либо опираясь на присутствие Инквизиции или Имперского Флота), он отстраняет губернатора и вводит временное Управление Адептус Арбитрес на планете до прибытия Лорда-Маршала или Администратума. Попытка применить Мандат без реальных улик Измены карается обвинением в мятеже и потерей 3d10 Inf.",
        "Вера",
        [
          "fel",
          "social"
        ]
      ]
    ]
  },
  {
    "name": "Детектив",
    "god": "",
    "race": "Человек",
    "group": "Адептус Арбитрес",
    "req": "Раса — Человек; архетип Арбитр; характеристики P 35, F 35; навыки Deceive+10, Inquiry+20, Stealth+0 (или Common Lore (Crime)+0).; 1500 xp",
    "lore": "Арбитр без чёрного панциря. Он носит промасленный плащ нижнего улья, пьёт грязный амасек в притонах контрабандистов и месяцами работает плечом к плечу с головорезами синдиката, чтобы вскрыть канал поставок ксенооружия или найти покровителя культа в верхних шпилях. Его настоящее имя знают лишь двое — он сам и его Проктор. Когда в полумраке склада на ладони Детектива вспыхивает медный Значок Арбитра, бежать банде уже поздно.",
    "become": "Проктор или Судья отбирает арбитра без заметных боевых шрамов и репутации карателя, переводит его в закрытый следственный отдел и уничтожает его открытое личное дело. Детектив получает легенду, поддельные документы гильдии или банды и прямой зашифрованный канал связи со своим куратором.",
    "charBonus": "+5 P, +3 F",
    "freeTalents": "Clues from the Crowds (корбук, стр. 91; если уже изучен — любой Талант Ур. 1 со склонностью F/Gen, требованиям которого персонаж отвечает), Unremarkable (корбук, стр. 91; если уже изучен — Mimic, корбук, стр. 91)",
    "costOfPath": "Цена пути (Без Значка — Без Защиты): пока Детектив работает под прикрытием, он не может пользоваться Давлением, Реквизицией участка и правовым иммуни- тетом Арбитрес. Попав в руки местных силовиков или враждебной банды, он остаётся один на один со своей легендой, пока не предъявит Значок",
    "gear": "гражданская одежда по легенде, комплект поддельных документов и Disguise Kit (Good.Q; корбук, стр. 165, 258); Stub Revolver (Good.Q; корбук, стр. 165, 171: +1 Надёжность, Very Reliable) в скрытой кобуре (проверка Awareness−20 для обнаружения при поверхностном осмотре); Mesh Undersuit (корбук, стр. 230: скрытая под одеждой защита AP –/4/4/4, Protective (2), Sealed, Stealthed, Undersuit); Photo-Visor (корбук, стр. 245), Dataslate (корбук, стр. 253) и Значок Арбитра (глава VIII — в тайнике)",
    "traits": [
      [
        "Глубокая Легенда / Deep Cover",
        "Детектив обучен растворяться в преступной среде и удерживать вымышленную личность под прицелом подозрений:\n• Пока легенда не раскрыта, Детектив получает +20 к проверкам Deceive и Stealth, направленным на сокрытие его принадлежности к Адептус Арбитрес, и +10 к социальным проверкам (Charm, Inquiry, Commerce) в преступных кругах и низах улья. 1 раз за сцену, если Детектив проваливает проверку Deceive или Stealth, угрожающую разоблачением его легенды, он может мгновенно придумать правдоподобную отговорку и перебросить проваленную проверку (второй результат окончателен; на разоблачение физическим предъявлением Значка или телепатией не действует)."
      ],
      [
        "Сеть Осведомителей / Street Informant Web",
        "В каждом крупном улье, где Детектив провёл хотя бы неделю работы, у него есть «глаза и уши» среди барменов, скупщиков краденого и мелких доносчиков:\n• 1 раз за игровую сессию (потратив 1d5 часов на обход тайных контактов) Детектив проходит проверку Inquiry (F)+0: каждый Успех (максимум F.b) приносит 1 конкретное полезное сведение (расположение притона, маршрут каравана контрабандистов, имя связного, слабое место охраны) либо организует 1 безопасную явку или схрон. Цена утечки: провал этой проверки на 3+ Провала означает, что один из информаторов перекуплен или сломлен — враждебная фракция узнаёт, что по её следу идёт неизвестный ищейка, а при 5+ Провалах на явке Детектива ждёт засада."
      ],
      [
        "Предъявление Значка / Flash the Badge",
        "Миг, когда человек в дешёвом плаще достаёт из-под полы тяжёлый медный Значок Адептус Арбитрес, сеет панику среди тех, кто считал его «своим»:\n• В любой момент Свободным Действием Детектив может сбросить легенду и предъявить Значок Арбитра (глава VIII): все его полномочия, доступ к Давлению и право на вызов ближайшего патруля Арбитрес восстанавливаются мгновенно. Все не ожидавшие этого преступники, бандиты и коррумпированные подданные с Inf ниже Inf Детектива в пределах 15 м в прямой видимости немедленно проходят проверку Страха (1) (корбук, стр. 53) и получают −3 к Инициативе (минимум 1, шкала 1d10 + A.b, корбук, стр. 32) в первом Раунде, если бой начинается сразу после раскрытия. После предъявления Значка текущая легенда сгорает среди всех выживших свидетелей: для нового внедрения в ту же среду потребуются смена внешности, новые документы и не менее недели подготовки."
      ]
    ],
    "talents": [
      [
        "Shadow Tail / Незримый Хвост",
        1,
        "Stealth+0",
        "Детектив получает +20 к Stealth и Awareness при скрытой слежке в городе, толпе или на транспорте. Отслеживаемая цель не может оторваться от него в людной зоне без победы во встречной проверке Stealth или Navigation (Surface) против его Awareness.",
        "Прозрение",
        [
          "per",
          "fieldcraft"
        ]
      ],
      [
        "Nose for Lies / Нюх на Ложь",
        1,
        "Scrutiny+10",
        "1 раз за сцену Детектив может перебросить проваленную проверку Scrutiny против попытки обмана (Deceive) или сокрытия мотивов; при успехе он распознаёт ложь и точно определяет, какую именно тему собеседник старается скрыть.",
        "Прозрение",
        [
          "per",
          "social"
        ]
      ],
      [
        "Double Game / Двойная Игра",
        2,
        "Deceive+20",
        "Вынужденное участие в мелком преступлении ради сохранения легенды (контрабанда, подлог, потасовка без убийства невинных лояльных граждан и без актов Ереси или Хаоса) не считается Прегрешением (глава I) и не снижает Inf, при условии что Детектив по шифрованному каналу отчитался об этом Проктору или Судье до конца игровой сессии.",
        "Чистота",
        [
          "wp",
          "social"
        ]
      ],
      [
        "Badge Reveal / Сорвать Маску",
        2,
        "Quick Draw",
        "В тот Раунд, когда Детектив сбрасывает нераскрытую легенду через Предъявление Значка, он игнорирует штрафы за извлечение оружия из скрытой кобуры или тайника (выхватывая его одновременно со Значком), а его первая атака (выстрел из пистолета, удар дубинкой или приём Оглушить, корбук, стр. 38, 72) по ничего не подозревавшей цели в радиусе 10 м получает +30 к попаданию и не допускает Избегания (корбук, стр. 34).",
        "Доблесть",
        [
          "ag",
          "offence"
        ]
      ],
      [
        "Break the Syndicate / Расколоть Синдикат",
        3,
        "Inf 35, Inquiry+20",
        "Собрав минимум 3 независимые улики против преступного синдиката, коррупционной гильдии или подпольной ячейки (финансы, логистика, руководство) и передав материалы Проктору или Судье (либо лично возглавив облаву), Детектив обрушивает структуру: целевая организация немедленно теряет 1d10 Inf, а все её проверки Давления и Реквизиции в этом улье получают −20 до полного переформирования (минимум на 1d5 месяцев; повторно к той же ячейке не применяется).",
        "Прозрение",
        [
          "int",
          "social"
        ]
      ]
    ]
  },
  {
    "name": "Маршал",
    "god": "",
    "race": "Человек",
    "group": "Адептус Арбитрес",
    "req": "Раса — Человек; архетип Арбитр; влияние Inf 30; характеристики WS 40 или BS 40, P 40; навыки Awareness+20, Command+10, Survival+10 (или Operate (Surface)+10).; 2500 xp",
    "lore": "Полевой охотник, перехватчик магистралей и командир мобильной штурмовой группы Арбитрес. Когда особо опасный беглец, еретик или мятежный аристократ уходит за пределы участка, Маршал садится на тяжёлый бронированный байк и выходит на след. Его Ордер действует по всей планете, в магазине дробовика лежат патроны «Ампутатор», и погоня кончается только кандалами или телом в дорожной пыли.",
    "become": "Судья мира или Лорд-Маршал сектора присваивает звание Маршала отличившемуся в полевых операциях арбитру, вручая ему Общепланетарный Мандат Розыска. Маршал вправе пересекать границы любых районов, промзон и пустошей планеты в преследовании цели без отдельного согласования с местными Прокторами.",
    "charBonus": "+5 BS, +3 WS, +3 F",
    "freeTalents": "Frontline Commander (корбук, стр. 90; если уже изучен — любой Талант Ур. 3 со склонностью W/Soc, требованиям которого персонаж отвечает), Tracking Aim (корбук, стр. 81; если уже изучен — Marksman или Scanning Advance, корбук, стр. 80), Skilled Rider (корбук, стр. 87; если уже изучен — Saddle Jump, Trot, Defensive Rider, корбук, стр. 87, или любой Талант Ур. 1 со склонностью A/FC, требованиям которого персонаж отвечает), Weapon Training (Power) (корбук, стр. 86; если уже изучен — любая другая специализация Weapon Training)",
    "gear": "Vox-Legi Shotgun (Best.Q; корбук, стр. 165, 173: Very Reliable) с 2 магазинами патронов Amputator (корбук, стр. 204: X, +3 Dmg, +2 Pen, Tearing, без Scatter) и 1 магазином Net (корбук, стр. 204: Snare (1) на половинной дальности); Arcus Shock Maul (Good.Q; корбук, стр. 165, 210: Rng 3, +5 к тестам); Arbites Carapace (Best.Q; корбук, стр. 165, 229: AP 7/7/7/7, Max.A 50); Auspex (корбук, стр. 254) и закреплённый служебный Heavy Bike (корбук, стр. 481 — бронированный патрульный мотоцикл участка; в кампании доступен в гараже участка)",
    "traits": [
      [
        "Охота на Беглеца / Writ of Pursuit",
        "• Маршал вправе выписывать Ордера на Розыск и Арест (глава VIII: 1 час и тест Scholastic Lore (Judgement)+0) с действием по всей планете и назначать 1 приоритетного Беглеца (сменить цель можно лишь после поимки либо гибели прежней или официального закрытия дела):\n• Против названного Беглеца и его ближайшего окружения Маршал получает +10 к проверкам Awareness, Survival, Inquiry и Operate (Surface) при выслеживании и преследовании. Беглец не может закрыть погоню, снять розыск или остановить отряд Маршала при помощи Давления, взяток или покровителей с Inf ниже Inf Маршала (или Судьи, утвердившего дело). В бою с Маршалом Беглец при попытке совершить Выход из Боя (корбук, стр. 32) из базового контакта обязан пройти встречный тест Acrobatics (A)+0 или Athletics (S)+0 против WS+0 Маршала (при провале Маршал наносит по нему Свободную Атаку), а также получает −10 к проверкам Вольта (корбук, стр. 32) и тестам ухода от погони."
      ],
      [
        "Перехватчик Магистралей / Interceptor of the Highways",
        "• Маршал виртуозно ведёт погони и огонь с ходу на тяжёлом байке или штурмовом броневике:\n• При управлении мотоциклом или наземной техникой (Heavy Bike, корбук, стр. 481, и аналоги; правила Верхового Боя, корбук, стр. 477) Маршал может вести огонь из двуручного Vox-Legi Shotgun (корбук, стр. 173) одной рукой с рулевого крепления байка без штрафа за нехватку рук, игнорирует штрафы к стрельбе с движущегося транспорта до −20, получает +10 к манёврам перехвата и приёму Напролом (корбук, стр. 37, 477), а движение байка в этот Ход не прерывает его активное Прицеливание (корбук, стр. 33) для выстрелов из дробовика или пистолета. 1 раз за Раунд, если Беглец или преследуемый транспорт пытается оторваться (используя Бег, Выход из Боя, корбук, стр. 32, или манёвр ускорения) в пределах досягаемости оружия Маршала, Маршал может потратить Реакцию на 1 немедленный Перехватывающий Выстрел (включая патрон Net или Избирательную Атаку по колёсам либо приводу; при этом снимается штраф −20 за Бег и скорость цели, корбук, стр. 34, а стандартный штраф Избирательной Атаки сохраняется)."
      ],
      [
        "Штурмовой Пролом и Схватка с Главарём / Shock Breach & Duel",
        "• Маршал выбивает дверь первым и берёт на себя самого опасного врага в комнате:\n• В миссиях по поимке Беглеца Маршал ведёт мобильную группу преследования численностью до ½ F.b (окр. вверх) Низших Миньонов-Арбитров на служебных байках (снаряжение по лимиту R ≤ 0, корбук, стр. 111: Full Flak Armour, корбук, стр. 229; Assault Shotgun, стр. 173, или Shock Maul, стр. 210; Motorcycle / Heavy Bike, стр. 481; выделяются строго на погоню и штурм, не более 1 группы одновременно). В первый Раунд после пролома двери, окна или преграды (корбук, стр. 28) сам Маршал и союзники в его группе преследования получают +10 к проверкам атак и +2 к Инициативе. Когда Маршал вступает в бой на близкой дистанции (≤ 10 м) или в рукопашной лично против своего Беглеца либо главаря вражеской банды, 1 раз за Раунд он может перебросить один проваленный бросок атаки или Избегания против этой цели (при условии, что на цель оформлен Ордер)."
      ]
    ],
    "talents": [
      [
        "Relentless Pursuit / Неотступная Погоня",
        1,
        "Awareness+20",
        "Маршал не теряет след Беглеца из-за темноты, дождя, смога или обычной усталости, игнорирует штрафы первых 2 уровней Усталости во время преследования и получает +10 к проверкам марша (корбук, стр. 29), погони и Survival или Operate (Surface).",
        "Стойкость",
        [
          "t",
          "fieldcraft"
        ]
      ],
      [
        "Breach and Clear / Пролом и Зачистка",
        1,
        "Quick Draw или Breacher",
        "1 раз за бой, врываясь в закрытое помещение или отсек (выбив дверь или применив прорывной заряд либо Masterkey, корбук, стр. 204), Маршал и его штурмовая группа действуют молниеносно: все противники внутри, не ожидавшие прорыва с этого направления и не находившиеся в активном Карауле (корбук, стр. 35), проходят тест Awareness−10, иначе в первый Раунд дезориентированы (теряют 1 ОД и получают −10 к проверкам Избегания).",
        "Доблесть",
        [
          "ag",
          "offence"
        ]
      ],
      [
        "Roadblock & Interdiction / Блокпост и Перехват",
        2,
        "Inf 35, Operate (Surface)+10 или Survival+10",
        "Маршал отсекает пути отхода конкретной цели без долгой блокады целого района: потратив 15–30 минут и пройдя Awareness+0 или Operate (Surface)+0, он перекрывает до 1d5 ближайших транспортных развязок или выходов из зоны силами патрулей и ловушек. Попытка Беглеца проскользнуть через перехват требует успеха во встречной проверке Stealth−20 или Operate (Surface)−20; провал выводит его прямо под огонь группы преследования Маршала.",
        "Прозрение",
        [
          "per",
          "fieldcraft"
        ]
      ],
      [
        "Pinned by the Law / Залп Закона",
        2,
        "BS 45, Command+10",
        "1 раз за бой, потратив Полное Действие (как Детальную Команду, корбук, стр. 52), Маршал организует синхронный Залп Подавления силами 2+ союзников со стрелковым оружием в пределах Командного Присутствия (они тратят свою ближайшую стрелковую атаку или Караул). Если огонь ведётся по Орде, она теряет дополнительно 1d5 Магнитуды и проходит тест Подавления (W + Магнитуда − 10, корбук, стр. 54). Если по одиночной цели или укрытию — цель проходит тест Подавления (W−20, корбук, стр. 36), при провале оказывается Подавлена и дополнительно теряет право на Реакцию до начала следующего Хода Маршала (не действует на цели с иммунитетом к Подавлению — Fearless, From Beyond — и на цели в рукопашной).",
        "Чистота",
        [
          "bs",
          "offence"
        ]
      ],
      [
        "Writ of Termination / Ордер на Ликвидацию",
        3,
        "Inf 40",
        "1 раз за сессию за Полудействие и 1 Очко Судьбы (при наличии законного Ордера на Казнь либо факта Измены или Ереси на месте, глава VIII) Маршал объявляет Беглеца Вне Закона по планетарной вокс-сети. До конца сцены атаки Маршала по Беглецу игнорируют штрафы за дистанцию (до Дальней включительно) и за Бег или движение цели (корбук, стр. 34–35), получают +1 Pen и игнорируют 2 ед. AP укрытия, а сам Беглец не может тратить Очки Судьбы или Бесчестия на переброс Избегания либо ухода от погони против Маршала. На всей планете блокируются укрытия, транспорт и помощь от обычных имперских подданных (пособничество приравнивается к Измене; проверки Inquiry и Awareness на поимку Беглеца получают +20).",
        "Вера",
        [
          "wp",
          "offence"
        ]
      ]
    ]
  },
  {
    "name": "Проводник Кибермастифов",
    "god": "",
    "race": "Человек",
    "group": "Адептус Арбитрес",
    "req": "Раса — Человек; архетип Арбитр; характеристики P 40, A 35; навыки Awareness+10, Survival+10 (или Tech-Use+10).; 1500 xp",
    "lore": "Кинолог-охотник штурмовых и розыскных отделений Адептус Арбитрес. Его напарник — полуживой зверь из плоти, бронестали и сервоприводов, лишённый страха, жалости и сна. Через вживлённый в затылок интерфейс Нейроповодка Проводник видит мир хищным инфракрасным взглядом пса, чует запах пота и пороха за сотни метров и наводит стальные челюсти на цель одной беззвучной мыслью.",
    "become": "Мастер псарни участка подбирает молодого Кибермастифа под нейропрофиль арбитра и проводит хирургическую калибровку Нейроповодка. Напарники проходят месяц совместных учений в лабиринтах нижнего улья. Мастиф числится дорогостоящим боевым активом Адептус Арбитрес: его потеря по халатности Проводника влечёт дисциплинарную проверку и штраф −1 Inf, а замена или капитальный ремонт занимают время и требуют Реквизиции в участке.",
    "charBonus": "+5 P, +3 A",
    "freeTalents": "Sprint (корбук, стр. 63; если уже изучен — Preternatural Speed, корбук, стр. 63, или любой Талант Ур. 3 со склонностью A/FC, требованиям которого персонаж отвечает), Light Sleeper (корбук, стр. 64; если уже изучен — Heightened Senses (Hearing), корбук, стр. 64)",
    "costOfPath": "Цена пути (Нейроотдача): сенсорная связка работает в обе стороны. Если Кибермастиф получает Критическое Повреждение или гибнет, пока активен канал Нейроповодка, Проводник немедленно проходит проверку W+0: при провале получает 1 уровень Усталости и Оглушён на 1 Раунд от болевого импульса обратной связи",
    "gear": "1 Кибермастиф Адептус Арбитрес (Готовый Миньон-Зверь, корбук, стр. 113; профиль см. ниже); Нейроповодок (глава VIII: зашифрованная связь на дистанции до 1 км, поддерживает до 2 мастифов); Arbites Carapace (Good.Q; корбук, стр. 229); Shock Maul (Good.Q; корбук, стр. 165, 210: Rng 3, +5 к тестам) и Combi-Tool (корбук, стр. 257 — для полевого техобслуживания мастифа)",
    "note": "◆ ПРОФИЛЬ: КИБЕРМАСТИФ АДЕПТУС АРБИТРЕС\nГотовый Миньон-Зверь (корбук, стр. 113; глава VIII) · R 3 · Размер 0 · SPD 8/16/24/48 (Quadruped 0)\nХарактеристики: WS 35, BS 01, S 40, T 40, A 40, I 10, P 45 (с Unnatural P (+2): P.b 6, +1 Успех при успешных тестах P и правило ничьей во встречных тестах, корбук, стр. 110), W 30, F 05. Раны: 12 · Броня: AP 4 во всех зонах (встроенный панцирь AP 2 + Machine (2), корбук, стр. 108) · Поглощение: 8 во всех зонах (T.b 4 + AP 4). Навыки: Awareness+10, Survival+10, Athletics+0, Dodge+0, Stealth+0. Атака: Киберчелюсти — Тип: Укус (Deadly Natural Weapons (2, Укус), корбук, стр. 108), Rng 0, 1d10+7 R (база 1d10+3 R + S.b 4, корбук, стр. 34), Pen 2, Reinforced, Tearing, Bl −2; удерживая цель в Захвате, может автоматически провести укус Свободным Действием в свой Ход (корбук, стр. 41). Трейты: Dark Sight, Deadly Natural Weapons (2, Укус), Machine (2), Quadruped (0) (передние лапы считаются 1 рукой в Захвате, корбук, стр. 109), Unnatural P (+2). Дисциплина и Ремонт: Лояльность равна P Проводника (корбук, стр. 112); боевое кондиционирование и кибернетизация подавляют звериную панику (у мастифа нет Трейта Bestial, по аналогии с Боевой тренировкой, корбук, стр. 479); не боится Страха (1–2) и получает +20 против Страха 3+; подчиняется только носителю Нейроповодка; лечится как смесь органики и машины — проверкой Medicae для плоти или Tech-Use для ремонта сервоприводов и брони.",
    "traits": [
      [
        "Кибермастиф и Выучка Дрессировщика / Cyber-Mastiff Bond",
        "Проводник ведёт своего кибернетического зверя напрямую, минуя общие ограничения на свиту:\n• Проводник содержит и ведёт 1 Кибермастифа (Готовый Миньон-Зверь, корбук, стр. 113) без требований к Inf: его штатный мастиф не расходует лимит Миньонов по Inf. Управление Кибермастифом через Нейроповодок подчиняется правилам Дрессировки (корбук, стр. 52): проверка проходит по Survival (P), лимит Успехов определяется через Awareness и Survival, мастиф знает до 2 × I = 20 команд, а таланты Лидерства на него не действуют. Благодаря Нейроповодку Проводник может заменять Survival (P) на Tech-Use (I) для подачи нейрокоманд, отдаёт команды Свободным Действием (1 раз за Раунд) вместо Полудействия и получает +10 к тестам Survival или Tech-Use при отдаче сложных команд и полевом ремонте пса."
      ],
      [
        "Глаза и Чутьё Гончего / Neural Leash Feed",
        "• Проводник переключает восприятие на сенсоры кибермастифа и использует пса для скрытной разведки:\n• За Полудействие Проводник подключается к зрению (включая Dark Sight), слуху и обонятельным анализаторам Кибермастифа на дистанции до 1 км. Пока канал активен, Проводник получает −20 к проверкам Awareness и Dodge вокруг собственного тела, но видит и слышит глазами пса и может сам проходить проверки Awareness и Scrutiny по его сенсорной картинке. Пока Кибермастиф находится в пределах 30 м от Проводника и не выведен из строя, Проводника невозможно застигнуть Врасплох обычной засадой (Stealth), если засада не превзошла встречную проверку Awareness мастифа (с учётом Unnatural P (+2), корбук, стр. 61, 110)."
      ],
      [
        "Перехват и Блокировка / Intercept & Pin",
        "• В бою пёс отрезает беглецу путь отхода, пока хозяин заходит на оглушающий удар:\n• 1 раз за Раунд на всю свору, если Проводник заранее отдал в свой Ход команду «Перехват!» (без траты Свободного Действия в чужой Ход) и противник пытается совершить Выход из Боя (корбук, стр. 32) либо пробежать в пределах 4 м от готового к действию Кибермастифа (не потратившего Реакцию), мастиф тратит Реакцию, бросается в базовый контакт (до ½ SPD по прямой) и совершает 1 Атаку Укусом (в Реакции эффект таланта Clamp-Jaw Servo не срабатывает) либо попытку Захвата (корбук, стр. 38). Пока Кибермастиф удерживает противника в Захвате (корбук, стр. 38, 41), сам Проводник получает +10 к проверкам атак и приёма Оглушить (корбук, стр. 38, 72) по этой цели (в дополнение к стандартным штрафам схваченной цели) и не рискует случайно попасть в своего мастифа при стрельбе по ней на близкой дистанции (≤ 10 м)."
      ]
    ],
    "talents": [
      [
        "Bloodhound Olfactory / Кровавый След",
        1,
        "Survival+10",
        "Обонятельный анализатор Кибермастифа запоминает образец запаха (с одежды, гильзы или капли крови) на срок до 72 часов и получает +20 к проверкам Survival и Awareness при выслеживании этой цели, включая поиск сквозь толпу, дождь и урбанистический смог.",
        "Прозрение",
        [
          "per",
          "fieldcraft"
        ]
      ],
      [
        "Clamp-Jaw Servo / Зажим Челюстей",
        1,
        "Нет",
        "Усиленные сервоприводы челюстей повышают Pen укуса Кибермастифа на +1 (итого Pen 3) и добавляют +2 к урону при укусе уже Схваченной цели. Кроме того, 1 раз за Раунд, нанеся цели Размера ≤ 1 хотя бы 1 ед. непоглощённого урона укусом в свой собственный Ход (не в Реакции), мастиф может Свободным Действием совершить по ней бесплатную попытку Захвата (встречная проверка Athletics (S)+0 против Athletics (S)+0 цели с учётом штрафа за разницу в Размере, корбук, стр. 38, 41).",
        "Доблесть",
        [
          "s",
          "offence"
        ]
      ],
      [
        "Guard Protocol / Протокол Охраны",
        2,
        "Awareness+20",
        "Пока Кибермастиф находится в пределах 2 м от Проводника или указанного им Подопечного, он может тратить свою Реакцию, чтобы защитить его от рукопашной атаки: либо принять попадание на себя по механике Трейта Fanatic (корбук, стр. 108), либо перехватить атаку проверкой WS+0 (аналогично Bodyguard, корбук, стр. 65, без штрафов за неизученный Parry, Bl и безоружное парирование; мастиф не может безопасно перехватывать оружие со свойством Power Field — при такой попытке попадание приходится ему в голову, корбук, стр. 109, 169). Перехват не даёт бесплатной контратаки и не запускает Clamp-Jaw Servo.",
        "Стойкость",
        [
          "ws",
          "defence"
        ]
      ],
      [
        "Servo-Tuning / Тонкая Настройка Сервоприводов",
        2,
        "Tech-Use+10",
        "Потратив 1 час калибровки с Combi-Tool, Проводник модернизирует приводы и силовую раму своего Кибермастифа (или обоих мастифов при наличии таланта Alpha Hound): пёс получает Unnatural A (+1) (+1 к A.b в Инициативе и SPD — итого SPD 10/20/30/60 с Quadruped), +2 к максимуму Ран (итого 14) и +10 к проверкам Athletics в Захвате.",
        "Чистота",
        [
          "int",
          "tech"
        ]
      ],
      [
        "Alpha Hound / Парная Свора",
        3,
        "Inf 30, Survival+20 или Tech-Use+20",
        "Проводник получает право вести одновременно 2 Кибермастифов через свой Нейроповодок (полный лимит устройства, глава VIII, без затрат лимита Inf) и отдавать им общую команду одним Свободным Действием (лимит срабатывания Перехвата остаётся 1 раз за Раунд на всю свору). 1 раз за бой, когда оба мастифа одновременно атакуют или окружают одну и ту же цель в один Раунд, оба получают +10 WS, а цель немедленно проходит проверку Страха (1) (корбук, стр. 53).",
        "Доблесть",
        [
          "per",
          "social"
        ]
      ]
    ]
  },
  {
    "name": "Комиссар",
    "god": "",
    "race": "Человек",
    "group": "Гвардия и Комиссариат",
    "req": "Раса — Человек; архетип Комиссар-Кадет (либо особое назначение Официо Префектус для выпускника Схолы Прогениум); характеристики F 40, W 45; навыки Command+20, Intimidate+20, Scrutiny+10; таланты Field Execution (корбук, стр. 89), Iron Discipline (корбук, стр. 90); влияние Inf 30.; 2000 xp",
    "lore": "Полноправный офицер Официо Префектус, стоящий вне полковой цепочки командования. Комиссар подчиняется лишь Высшему Комиссариату, Лорду-Командующему похода и Инквизиции, а его слово весит больше звёзд полковника. Когда строй дрожит перед демоном или чудовищем, Комиссар выходит в первую шеренгу с болт-пистолетом и клинком, оставляя солдатам простой выбор между смертью от врага и расстрелом на месте.",
    "become": "Старший Комиссар-наставник или Совет Официо Префектус сектора утверждает производство кадета в полноправные Комиссары после образцовой службы на фронте — подавления мятежа, вскрытия ереси в командном составе или удержания прорванного рубежа. Новопосвящённый приносит клятву верности Императору, получает чёрную шинель с алым поясом, патент на Полевую Казнь и приписку к полку или сводной боевой группе.",
    "charBonus": "+5 W, +5 F",
    "freeTalents": "Fearless (корбук, стр. 93), Frontline Commander (корбук, стр. 90), Weapon Training (Power) (корбук, стр. 86; дополнительно Weapon Training (Plasma) при выборе Plasma Pistol либо иной Талант Weapon Training на выбор при выборе Bolt Pistol). Если какой-либо из указанных талантов уже изучен, взамен выдаётся другой Талант того же уровня из групп «Лидерство», «Смелость» или «Командование и Комиссариат» с одобрения Мастера",
    "costOfPath": "Цена Мундира (Одиночество Официо Префектус): Комиссар никогда не бывает «своим» в полку. Он несёт постоянный штраф −10 к мирным тестам Charm с солдатами и офицерами Астра Милитарум и Флота — они слушаются и боятся его, но держатся настороже. Произвольная казнь стойкого и лояльного бойца без состава трусости, мятежа или ереси, равно как и укрывательство измены внутри полка, карается как тяжкое Прегрешение (глава I) и влечёт проверку Комиссариата.",
    "gear": "Bolt Pistol (Best.Q; корбук, стр. 177) или Plasma Pistol (Good.Q; корбук, стр. 179); Power Sword (Good.Q; корбук, стр. 211) или Chainsword (Best.Q; корбук, стр. 209); Enforcer Carapace (Good.Q; корбук, стр. 227, 229: AP 6/6/6/6, Max.A 50, −10 на Избирательные атаки в сочленения и визоры, стр. 165 — офицерский панцирь под чёрной шинелью); Loud Hailer (Best.Q; корбук, стр. 255: экранирован от Haywire, перебивает пушечный грохот и сирены Арбитрес), фуражка с имперской аквилой и верительный патент Официо Префектус",
    "traits": [
      [
        "Власть Официо Префектус / Mandate of the Officio Prefectus",
        "Полномочия Комиссара стоят выше полковой иерархии, а его присутствие держит строй в стальной узде:\n• Вне полковой вертикали: Давление (глава I) Комиссара действует на любого военнослужащего Астра Милитарум, СПО и Имперского Флота (ниже Адмирала) с меньшим Inf вплоть до полковника и генерала без штрафа за вмешательство в чужую вертикаль. При доказанной трусости, некомпетентности или измене он вправе прямо на поле боя отстранить или казнить офицера и немедленно принять командование его частью. Против офицеров и солдат Гвардии Комиссар получает +10 к тестам Scrutiny и Intimidate (суммарный бонус к Intimidate от этой особенности и таланта Stern Glare не превышает +20). Приговор как Урок: когда Комиссар успешно применяет Талант Field Execution (корбук, стр. 89) против сломленного, бегущего или впавшего в панику подчинённого, казнь немедленно сбрасывает Шок, Подавление, Панику и отступление со всех прочих подчинённых в его Командном Присутствии (корбук, стр. 51–52), 1 раз за бой восстанавливает +10 к Слаженности отряда (корбук, стр. 51, не выше стартовой на миссию) и даёт всем подчинённым в КП +10 к тестам атак и Избегания до конца следующего Хода Комиссара.\n• Двойная Узда Командования: Комиссар может поддерживать одновременно 2 преимущества Командного Присутствия (корбук, стр. 52) вместо одного: одним из них всегда остаётся преимущество №3 (подчинённые используют W Командира в тестах Морали), а второе выбирается из двух оставшихся (№1 — Экстремальный Урон либо №2 — концентрация атак) и может переключаться в начале каждого Хода Комиссара."
      ],
      [
        "Оплот Против Ужаса / Unbroken Line of Will",
        "• Выучка Схолы Прогениум позволяет Комиссару удерживать рассудок полка под демоническим воем и вражеским колдовством. Пока Комиссар поддерживает Командное Присутствие (корбук, стр. 51–52) и разделяет опасность со строем на Риске 3+ (корбук, стр. 51):\n• Все подчинённые в его КП снижают рейтинг вражеского Страха (корбук, стр. 53) на 1 ступень (Страх 1 игнорируется ими полностью), а штрафы от вражеского Трейта Daemonic Presence (корбук, стр. 108) и вражеского Запугивания (Intimidate) против них уменьшаются вдвое (округление вниз). Если кто-либо из подчинённых в КП попадает под психический контроль или принуждение, остальные бойцы отряда автоматически проходят проверку W+0 на сохранение Командования (корбук, стр. 51), а сам Комиссар получает +20 к тестам сопротивления ментальным психосилам и Демонической Одержимости (корбук, стр. 109). 1 раз за Раунд, когда отряд Комиссара должен потерять Слаженность (корбук, стр. 51) либо союзная Орда под его командованием должна получить Психологический Урон в Магнитуду (корбук, стр. 54), он может потратить Реакцию и пройти тест Command (W)+0 (с учётом лимита Max.У от Риска, корбук, стр. 51): при успехе потеря Слаженности отменяется полностью (аналогично Rally, корбук, стр. 89), а Психологический Урон по Орде снижается на число Успехов (вплоть до 0)."
      ],
      [
        "Клинок и Болт / Sword and Bolt",
        "• Опытные комиссары не отсиживаются в штабах — они выходят навстречу вражескому чемпиону с пистолетом в одной руке и клинком в другой:\n• Приговор Чемпиону: в свой Ход Свободным Действием Комиссар называет 1 видимого вражеского командира, чемпиона, псайкера или противника Размера 1+ (корбук, стр. 30; не более 1 цели одновременно) Врагом Трона. Пока цель жива и Комиссар вступает с ней в ближний бой (либо находится не далее 10 м на линии огня без укрытия), его уровень Риска считается равным 5 (корбук, стр. 51), а все его атаки и Парирования против этой цели получают +10. Выстрел в Упор: когда Комиссар держит пистолет в одной руке и цепной или силовой меч в другой, он считается владеющим Two Weapon Wielder (Melee, Ranged) (корбук, стр. 85) строго для этой пары оружия (включая выполнение требования Таланта Sidearm,\n• корбук, стр. 85) и атакует обоими оружиями со стандартным штрафом парного боя −20 (без отдельного штрафа −20 за неосновную руку для пистолета, корбук, стр. 34; штраф снижается до −10 при наличии Ambidextrous или Sidearm, корбук, стр. 85, и до 0 при наличии обоих). Кроме того, 1 раз за Раунд, успешно Парировав рукопашную атаку в базовом контакте, он может без траты дополнительной Реакции произвести по атакующему 1 Базовую стрелковую атаку из пистолета в упор (BS+0, модификатор дистанции в рукопашной +0, корбук, стр. 35; без режима Maximal; не складывается с Counter Attack и Riposte, корбук, стр. 72, на то же Парирование). Триумф Примера: лично убив или обратив в бегство названного Врага Трона на глазах подчинённых, Комиссар автоматически совершает Подвиг (корбук, стр. 52: бесплатная Короткая Команда Свободным Действием через W, WS или BS) и мгновенно снимает Подавление, Шок и Панику со всех подчинённых в КП — добиваясь эффекта Полевой Казни без жертв среди своих."
      ]
    ],
    "talents": [
      [
        "Summary Execution / Расстрел на Месте",
        1,
        "Field Execution",
        "Применение Field Execution (корбук, стр. 89) вместе со смертельной атакой по сломленному подчинённому занимает у Комиссара Полудействие и не расходует его лимит Атак в Ход по противникам (не чаще 1 раза за Раунд). Если в руке Комиссара заряженный пистолет, встречный тест Intimidate (W)+0 против W+0 при применении Field Execution получает бонус +20.",
        "Доблесть",
        [
          "wp",
          "social"
        ]
      ],
      [
        "Stern Glare / Суровый Взгляд",
        1,
        "Intimidate+20",
        "Комиссар получает +10 к Intimidate против подчинённых и союзников-имперцев (+20 в полном мундире Комиссариата; суммарный бонус к Intimidate от этого таланта и Трейта «Власть Официо Префектус» не превышает +20). 1 раз за Раунд в начале своего Хода Свободным Действием он фиксирует взглядом 1 Подавленного, охваченного Шоком или дрогнувшего подчинённого в прямой видимости (до 30 м) и проходит тест Intimidate (W)+0: подчинённый немедленно проходит повторный тест выхода из Подавления или Шока (только для эффектов Шока, допускающих выход тестом W+0, с соблюдением запрета на выход в первый Ход Шока для результатов 41–80 и 121–140, корбук, стр. 53) либо тест Сломленного Отряда (корбук, стр. 52) с бонусом +10, используя Успехи теста Intimidate (W)+0 Комиссара по правилу устрашения командиром (корбук, стр. 52).",
        "Стойкость",
        [
          "wp",
          "social"
        ]
      ],
      [
        "Political Officer’s Vigil / Железный Присмотр",
        2,
        "Scrutiny+10",
        "Комиссар получает +20 к Scrutiny и Interrogate при выявлении лжи, саботажа, мутации и следов Варпа среди личного состава и санкционированных псайкеров полка. Усиливает правило «Надзиратель» (глава V): если союзный псайкер в прямой видимости вызывает Варп-Прорыв (корбук, стр. 292), пытается скрыть Феномен либо применяет Запретную психосилу, Реакция Надзирателя (1 атака как по Беспомощной цели либо активация детонатора ошейника) включает бесплатное выхватывание пистолета и разрешается до броска 1d100 по таблице Варп-Прорывов (корбук, стр. 292). Если эта Реакция убивает или выводит псайкера из строя, бросок 1d100 по таблице Прорывов получает модификатор −25 (не чаще 1 раза за бой).",
        "Прозрение",
        [
          "per",
          "social"
        ]
      ],
      [
        "Blaze of Glory / Слава в Огне",
        3,
        "Inf 40",
        "Комиссар автоматически побеждает в проверке Героического Конца (корбук, стр. 52) с 5 Успехами (удерживая КП на 5 Раундов и немедленно отдавая Короткую Команду через W). Если Комиссар погибает, теряет сознание в Критических Ранах либо выбывает из боя через Божественную Защиту (глава I; не чаще 1 раза за сессию), все подчинённые в его КП до конца боя получают Таланты Fearless (корбук, стр. 93) и Hatred (корбук, стр. 77) против противника, выведшего Комиссара из строя, и его отряда, а также 1 переброс атаки против этого противника за бой.",
        "Доблесть",
        [
          "wp",
          "social"
        ]
      ],
      [
        "Lord Commissar / Лорд-Комиссар",
        3,
        "Inf 50, W 50",
        "Высший полевой чин Официо Префектус. Комиссар получает Peer (Официо Префектус) и Peer (Астра Милитарум) (корбук, стр. 91; или +10 сверх уже имеющегося, как Good Reputation, корбук, стр. 92), командует младшими комиссарами сектора и применяет Давление (глава I) на офицеров армии и флота с меньшим Inf вплоть до Лорд-Генералов. Пока Лорд-Комиссар поддерживает КП на Риске 4+ (корбук, стр. 51), все подчинённые в его КП автоматически проходят тесты против Страха 1–2, а 1 раз за бой за 1 Очко Судьбы (Свободным Действием) он дарует им эффект Into the Jaws of Hell (корбук, стр. 90: автоуспех всех тестов Морали) до начала своего следующего Хода.",
        "Вера",
        [
          "fel",
          "social"
        ]
      ]
    ]
  },
  {
    "name": "Офицер Гвардии",
    "god": "",
    "race": "Человек",
    "group": "Гвардия и Комиссариат",
    "req": "Раса — Человек (иные расы с офицерским патентом Астра Милитарум — только по решению Мастера); архетип Гвардеец или Штурмовик (либо под- тверждённый офицерский патент Астра Милитарум); характеристики F 40, I 40; навыки Command+20, Scholastic Lore (Tactica Imperialis)+20; влияние Inf 25.; 1500 xp",
    "lore": "Командир роты, батальона или сводной боевой группы Астра Милитарум. В его подчинении — сотни и тысячи смертных солдат, расчёты тяжёлого оружия, бронетранспортёры и полковые батареи. Офицер Гвардии ломает противника уставными Гвардейскими Приказами, слаженным огнём бронетехники и своевременным миномётным залпом туда, где проседает передовая.",
    "become": "После долгой службы сержантом-ветераном, выпуска из офицерской академии Департаменто Муниторум или экстренного полевого производства на месте погибшего командира роты кандидат получает офицерский патент лейтенанта, капитана роты или полковника. Вместе с командными вокс-частотами и правом запроса наземной батареи на него ложится полная ответственность за людей и технику вверенного участка.",
    "charBonus": "+5 F, +3 I",
    "freeTalents": "Air of Authority (корбук, стр. 89), Iron Discipline (корбук, стр. 90), Combat Formation (корбук, стр. 62), Weapon Training под оба выбранных ниже вида офицерского оружия (Bolt или Plasma и Power или Chain, корбук, стр. 86). Если какой-либо из указанных талантов уже изучен, взамен выдаётся другой Талант того же уровня из групп «Лидерство», «Общие» или «Полк» с одобрения Мастера",
    "costOfPath": "Цена Погон (Ответственность за Участок): Офицер отвечает головой за удержание сектора и вверенное имущество Муниторума. Самовольное оставление позиции без приказа, сдача полкового знамени или бессмысленная растрата прикомандированной техники и батарей влекут взыскание штаба (−1d5 Inf) и временный отзыв доступа к Вызову Полевой Артиллерии до реабилитации.",
    "gear": "Bolt Pistol (Good.Q; корбук, стр. 177) или Plasma Pistol (Good.Q; корбук, стр. 179); Power Sword (Good.Q; корбук, стр. 211) или Chainsword (Best.Q; корбук, стр. 209); Enforcer Carapace (Good.Q; корбук, стр. 227, 229: AP 6/6/6/6, Max.A 50, −10 на Избирательные атаки в сочленения и визоры, стр. 165 — полковой офицерский панцирь) или Tempestus Carapace (Good.Q; корбук, стр. 227, 229: AP 6/7/6/6, Max.A 55, −10 на Избирательные атаки в сочленения и визоры, стр. 165 — для выходцев из Штурмовиков); Vox Caster (Good.Q; корбук, стр. 247: связь до 300 км, Инфограждение +4, синхронизируется с вокс-бусинами отряда) и Magnoculars (Good.Q; корбук, стр. 253: встроенный дальномер и передача координат цели по воксу для наводки артиллерии)",
    "traits": [
      [
        "Гвардейские Приказы / Voice of Command",
        "Уставные команды Астра Милитарум, вбитые муштрой на плацу, позволяют Офицеру управлять огнём и манёвром целого взвода. 1 раз за Раунд за Полудействие Офицер проходит тест Command (F)+0 (с учётом Слаженности и лимита Max.У от Риска, корбук, стр. 51) и отдаёт 1 Гвардейский Приказ всем подчинённым в своём Командном Присутствии (при совершении Подвига, корбук, стр. 52, Офицер может заменить бесплатную Короткую\n• Команду на 1 Гвардейский Приказ Свободным Действием). Приказ действует до начала следующего Хода Офицера; его бонусы не складываются с бонусами обычных Коротких Команд (корбук, стр. 52) на те же проверки — берётся лучший эффект. На 1 союзную гвардейскую Орду (сверх ограничения корбука, стр. 54) действуют строго три Приказа в сокращённом объёме: «Залечь и держать рубеж!» (+20 к тестам Подавления, без +4 AP), «Вперёд, к победе!» (+2 к SPD и игнорирование первого уровня Трудного Ландшафта) и «Огонь на поражение!» (+1 дополнительное попадание в Магнитуду при атаке по вражеской Орде); прочие эффекты Приказов на Орды не распространяются.\n• «Прицелься!» (Take Aim!): до начала следующего Хода Офицера подчинённые, выполняющие Полу-прицеливание (корбук, стр. 33), получают дополнительный бонус +5 BS (итого +15 вместо +10; эта прибавка +5 не удваивается свойством Accurate, корбук, стр. 166) и могут перебрасывать выпавшие «1» на кубиках урона (один раз на куб) в своей первой стрелковой атаке. Если Офицер набрал 4+ Успеха на тесте Приказа (что требует уровня Риска 2+, корбук, стр. 51), первая стрелковая атака каждого подчинённого Одиночным Выстрелом или Короткой Очередью (корбук, стр. 35) дополнительно получает +1 Pen. «Первая шеренга — огонь, вторая — огонь!» (First Rank, Fire! Second Rank, Fire!): применяется не чаще 1 раза в 2 Раунда и требует минимум 2 подчинённых в строю в КП Офицера. Подчинённые, вооружённые пехотным оружием групп Las или Solid Projectile типов Винтовка или Пистолет с Pen ≤ 4 (без свойств Blast, Spray, Recharge, Ordnance и Storm, корбук, стр. 170; не Тяжёлое оружие), увеличивают вторую или третью позицию RoF на +1 в своей следующей атаке Короткой или Длинной Очередью (не применяется к Одиночному Выстрелу S, корбук, стр. 35; одиночное оружие S/–/– временно получает режим S/2/–; боеприпасы расходуются как обычно). Если у Офицера также изучен талант Главы IV First Rank, Fire!, бонусы к RoF не складываются, но 1 раз за бой Офицер может отдать этот Приказ Свободным Действием без теста, игнорируя ограничение 1 раза в 2 Раунда. «Огонь на поражение!» (Fire at Will!): против одной названной Офицером цели Размера 1+ (корбук, стр. 30) либо вражеской Орды подчинённые получают +10 BS и +1 Успех строго для правила замены кубика урона (корбук, стр. 34; по Орде — +1 дополнительное попадание в Магнитуду при успешной очереди, корбук, стр. 54). При наличии таланта Bring It Down! (корбук, стр. 90) и стрельбе по цели Размера 2+ Офицер может обменять весь бонус +10 BS и +1 Успех этого Приказа на +1d5 Dmg к первой успешной атаке каждого подчинённого. «Вперёд, к победе!» (Move! Move! Move!): подчинённые получают +2 к SPD до конца своего следующего Хода, игнорируют первый уровень Трудного Ландшафта, а стрелковые атаки по ним во время Бега или Натиска получают штраф −10 (как Hard Target, не складывается с ним). «Залечь и держать рубеж!» (Dig In!): подчинённые могут немедленно Залечь Свободным Действием вне\n• очереди, получают +20 к тестам Подавления (корбук, стр. 36; не складывается с талантом Главы IV Take Cover! и прочими командными бонусами к Подавлению — берётся наибольший), а пока находятся в укрытии — увеличивают его броню на +4 AP (добавляется в последнюю очередь: не удваивается Талантом Hunker Down, корбук, стр. 68, и не умножается множителями укрытия против взрывов, корбук, стр. 36)."
      ],
      [
        "Координация Расчётов и Бронетехники / Fire Support Coordination",
        "Офицер мыслит секторами обстрела, расчётами тяжёлого оружия и взаимодействием с прикомандированной бронетехникой:\n• Выучка расчётов: союзные расчёты тяжёлого оружия (автопушки, тяжёлые болтеры, лазпушки, ракетные установки, полевые миномёты) в Командном Присутствии Офицера выполняют Закрепление (Brace, корбук, стр. 35) Свободным Действием (раз в Ход, если не совершали Бег или Натиск), а при наличии второго номера расчёта в базовом контакте сокращают время Перезарядки (Rld) на 1 Полное действие (с 1 до ½; минимум ½ действия). Коррекция сектора: потратив Полудействие в свой Ход (с помощью Magnoculars Good.Q, корбук, стр. 253, или Vox Caster, стр. 247), Офицер наводит 1 союзный расчёт тяжёлого оружия или 1 боевую машину в своём КП на видимую цель: до начала следующего Хода Офицера их следующая стрелковая атака по этой цели получает +10 BS (не складывается с Signum, корбук, стр. 247, подсветкой от Combined Arms Doctrine и бонусами BS от Гвардейских Приказов) и может вестись по координатам сквозь дым, тьму или вне прямой видимости самого расчёта или стрелка (как On This Mark, корбук, стр. 80, без Прицеливания и Избирательных атак). Экипажи бронетехники: Гвардейские Приказы Офицера (кроме «Первая шеренга — огонь!») напрямую действуют на экипажи прикомандированной имперской техники (БТР «Химера», «Леман Русс», шагоходы «Часовой»): «Прицелься!» даёт наводчику орудия +5 BS к Полу-прицеливанию и переброс «1» на кубиках урона (и +1 Pen на 4+ Успехах при Одиночном Выстреле или Короткой Очереди; не складывается с +10 BS от «Коррекции сектора» и Combined Arms Doctrine), «Вперёд, к победе!» — +10 к тестам Operate (Surface) и +2 к скорости машины, «Залечь и держать рубеж!» — +10 к Виражу или Уклонению шагохода, постановке дымовой завесы и тушению пожара."
      ],
      [
        "Вызов Полевой Артиллерии / Ground Battery Request",
        "Каждый Офицер Гвардии располагает приписной шифр-частотой полковой миномётной батареи (доступно при боевых действиях на поверхности планеты в зоне развёртывания полка, при наличии связи по Vox Caster и под открытым небом; невозможно в глубоких подземельях, внутри космических скитальцев и под куполом активных\n• пустотных щитов). 1 раз за бой Офицер тратит Полное Действие, передаёт координаты по воксу и проходит тест Scholastic Lore (Tactica Imperialis)+0 (или Logic+0; с Magnoculars Good.Q, корбук, стр. 253, — бонус +10):\n• Задержка прилёта: батарея ведёт огонь навесом (Arcing, корбук, стр. 166) — залп ложится в конце следующего Раунда (противники, заметившие сигнальную шашку либо лазер или услышавшие нарастающий свист мин по тесту Awareness+0, успевают сместиться или укрыться до взрыва). Рассеивание: при успехе точка падения смещается на 2d10 − (Успехи × 3) метров (минимум 0 м) в случайном направлении (1d8, корбук, стр. 36, 166). При провале залп уходит на 2d10 + (Провалы × 5) метров (с риском накрыть собственные порядки); при Критическом Провале (96–00) залп срывается или ложится с максимальным отклонением по усмотрению Мастера. Профиль Полкового Миномётного Залпа (батарея Field Mortar, корбук, стр. 186–187): Осколочный (Frag): 2d10+2 X(Fr), Pen 2, Blast (6), Tearing (против укрытий действует правило ×4 AP против X(Fr), корбук, стр. 36 — миномёт выкашивает пехоту на открытой местности и Орды, но не проламывает доты); все живые цели в зоне взрыва (если урон способен им навредить) проходят обязательный тест Подавления (W−10, корбук, стр. 36); либо Дымовая Завеса (Smoke): Smoke (12) на 1d5+2 Раундов (без урона; мгновенно закрывает сектор для рывка пехоты или эвакуации)."
      ]
    ],
    "talents": [
      [
        "Vox Network / Штабная Вокс-Сеть",
        1,
        "Наличие Vox Caster (корбук, стр. 247) или Vox-Bead (стр. 245)",
        "Передача Гвардейских Приказов, Командного Присутствия и вызова Полевой Артиллерии по Vox Caster (корбук, стр. 247) или Vox-Bead (корбук, стр. 245, в пределах их штатной дальности) игнорирует помехи, экранирование помещений и эффекты Haywire рейтингом до 6 включительно (корбук, стр. 168). Кроме того, Офицер может применять «Коррекцию сектора» по целям вне собственной прямой видимости, используя координаты любого союзного наблюдателя в своей вокс-сети, либо одним Полудействием «Коррекции сектора» навести сразу 2 союзных расчёта тяжёлого оружия на одну и ту же цель.",
        "Прозрение",
        [
          "int",
          "social"
        ]
      ],
      [
        "Regimental Standard / Знамя Полка",
        2,
        "Inf 30",
        "За Офицером следует Знаменосец Полка — Низший Миньон-Человек (корбук, стр. 111–113, гвардеец с полковым штандартом; занимает 1 ячейку в общем лимите Миньонов F.b без необходимости покупать отдельный Талант Миньона; при гибели заменяется из полка между миссиями). Пока знамя поднято и видно в радиусе 15 м, союзники-гвардейцы получают +10 к тестам Морали (не складывается с Radiant Presence, корбук, стр. 89). 1 раз за бой знамя отменяет потерю до 5 очков Слаженности отряда (корбук, стр. 51), а пока оно поднято, Слаженность отряда не опускается ниже −10. Если враг захватывает или роняет знамя, отряд немедленно теряет −10 Слаженности до возвращения стяга.",
        "Вера",
        [
          "fel",
          "social"
        ]
      ],
      [
        "Senior Officer’s Cadence / Сдвоенный Приказ",
        2,
        "Command+20, F 45",
        "1 раз за бой Офицер может отдать второй Гвардейский Приказ в тот же Ход за второе Полудействие (либо Свободным Действием, если первый Приказ отдан по Подвигу) — разным отделениям и экипажам либо тому же отряду (в этом случае два разных Гвардейских Приказа действуют на один отряд одновременно до начала следующего Хода Офицера). Дополнительные применения в том же бою возможны за трату 1 Очка Судьбы (не чаще 1 раза за Раунд), но строго на разные отделения, расчёты или экипажи (второй Приказ на тот же отряд допускается только 1 раз за бой).",
        "Прозрение",
        [
          "fel",
          "social"
        ]
      ],
      [
        "Combined Arms Doctrine / Доктрина Общевойскового Боя",
        2,
        "Scholastic Lore (Tactica Imperialis)+20",
        "Когда союзная техника или расчёт тяжёлого оружия в КП Офицера наносит урон врагу или подавляет вражеский отряд, союзная пехота в КП до конца Раунда получает +10 к атакам по этой цели, а 1 такая цель в Раунд (только если она не обладает иммунитетом к Подавлению) не может применять Караул (корбук, стр. 35) против сближающейся пехоты из КП. И наоборот: цель, поражённая очередью пехоты в КП, считается подсвеченной (+10 BS, не складывается с Signum, корбук, стр. 247, «Коррекцией сектора» и бонусами BS от Гвардейских Приказов) для следующего выстрела союзной техники или тяжёлого расчёта в том же Раунде. Находясь в башенке техники при наличии Таланта Tank Commander (корбук, стр. 88), Офицер может заменить свою свободную Короткую Команду экипажу на 1 Гвардейский Приказ (максимум 1 Гвардейский Приказ экипажу в Раунд).",
        "Доблесть",
        [
          "int",
          "offence"
        ]
      ],
      [
        "Master of Ordnance / Мастер Орднанса",
        3,
        "Inf 35, Scholastic Lore (Tactica Imperialis)+30",
        "Офицер получает прямой шифр-канал тяжёлого дивизиона самоходок «Василиск» и осадных батарей:\nВызов Полевой Артиллерии доступен 2 раза за бой (не чаще 1 залпа в 2 Раунда), а итоговая дистанция рассеивания после вычета Успехов уменьшается вдвое (округление вниз). 1 раз за миссию за Полное Действие и 1 Очко Судьбы Офицер вызывает Тяжёлый Залп «Василиска» (прилёт в конце следующего Раунда, рассеивание по формуле Вызова Полевой Артиллерии вдвое ниже): 2d10+8 X, Pen 5, Blast (8), Concussive (1), Wrecker (1) (корбук, стр. 170).\n• Задетые цели проходят тест Подавления (W−20), а в точке попадания остаётся воронка (Трудный Ландшафт −10 и укрытие AP 8).",
        "Прозрение",
        [
          "int",
          "offence"
        ]
      ]
    ]
  },
  {
    "name": "Буллгрин",
    "god": "",
    "race": "Огрин",
    "group": "Гвардия и Комиссариат",
    "req": "Раса — Огрин (корбук, стр. 8: Size (1), Unnatural S (6), Unnatural T (6), Fanatic, Brute Physiology, BONE-Head); характеристики S 50, T 50, WS 40; архетип Гвардеец (либо служба в штурмовом подразделении аблюдей Астра Милитарум).; 1500 xp",
    "lore": "Огрин-штурмовик в тяжёлом панцире, с плитовым щитом и силовой булавой или гренадерской перчаткой. В шкале Размеров Огрин имеет Размер 1 (корбук, стр. 30) — вровень с Космодесантником — и с рождения наделён громадной силой, живучестью Brute Physiology и самоотверженным Трейтом Fanatic (корбук, стр. 8, 108). На передовой Буллгрин прикрывает «маленьких» от шрапнели, проламывает вражеские траншеи и заслоняет своего офицера до последнего вздоха.",
    "become": "Самых крупных, смирных и верных Огринов с имплантом BONE-Head (либо прошедших жёсткую полевую выучку под присмотром сержанта-инструктора и Комиссара) отбирают в штурмовые отделения Милитарум Ауксила. Великану подгоняют клёпаные пластины панциря, вручают тяжёлый штурмовой щит и вбивают три простых правила: «Маленьких не бросать. Плитой — вперёд. Слушать Командира».",
    "charBonus": "+5 S, +5 T",
    "freeTalents": "Bodyguard (корбук, стр. 65), Hunker Down (корбук, стр. 68), Weapon Training (Power или Launcher — под выбранное оружие ниже; Булава и Щит не требуют отдельной специализации Weapon Training, корбук, стр. 86). Если какой-либо из указанных талантов уже изучен, взамен выдаётся другой Талант того же уровня из групп «Избегание», «Стойкость» или «Ближний Бой» с одобрения Мастера",
    "freeTraits": "Sturdy / Надёжный (корбук, стр. 110: +20 к тестам сопротивления Борьбе и Оглушению, +30 против сбивания с ног и отбрасывания)",
    "costOfPath": "Цена Пути (Простой Ум, Тяжёлый Шаг): Буллгрин сохраняет все ограничения BONE-Head и Brute Physiology (корбук, стр. 8: уязвимость импланта к полям Haywire 3+ / 7+, штраф −20 к тонкой манипуляции и штраф за неогринизированное оружие). Ношение Ogryn Carapace (Max.A 40) и Slab Shield (Л. Башенный щит, корбук, стр. 215) лишает его возможности Бега (с Slab Shield) и накладывает штраф −10 на тесты Stealth из-за грохота тяжёлых пластин",
    "gear": "Ogryn Carapace / Карапакс Огрина (глава VIII: AP 7/8/7/7, Max.A 40, Hard, Heavy, Ogrynized, Wt 40 кг); Щит Буллгрина (на выбор): Slab Shield / Плитовой Щит (корбук, стр. 215–216: Primary, 1р+П, Л. Башенный, Rng 0–3, 1d10 I(Cr), Pen 0, AP 8, Защита Т+Р1+Н1+Н2+ (Г+Р2), Defensive, Ogrynized [Hefty (I(Cr)), Reinforced], Wt 30 кг, встроенное бронеокно для обзора) или Brute Shield / Щит Громилы (глава VIII: пласталевый щит Департаменто Муниторум подтипа Экю со свойствами Ogrynized, корбук, стр. 169, и Brute Shielding, корбук, стр. 226 — Primary, 1р+П, Экю, Rng 0–3, 1d5 I(Cr), Pen 0, AP 6, Защита Р1+Т+(Г), Defensive, Reinforced, Ogrynized, Wt 16 кг, R 2; неперегружаемый технологический щит-дефлектор 1–25 от попаданий, против которых применяется его AP; специальная выучка Буллгрина позволяет свободно парировать и атаковать этим щитом начиная с S.b 11+, тогда как прочим Огринам требуется S.b 12+, корбук, стр. 226; в отличие от Slab Shield не запрещает Бег); Оружие Буллгрина (на выбор): Power Mace / Силовая Булава (Ogrynized; корбук, стр. 211, 169: Power, 1р [2р], Булава, Rng 3, 1d10+6 E, Pen 4, Imprecise, Power Field, Reinforced, Ogrynized, Bl −1, Wt 1.6 кг; в 2р Хвате получает Concussive (0)) или Grenadier Gauntlet / Гренадерская Перчатка (корбук, стр. 186: Launcher, винтовка [занимает 1 руку], Rng 30 м, RoF S/–/–, L. Выстрелы, Clip 4, Rld 1, Imprecise, Reliable, Ogrynized [Hefty (I(Cr)), Reinforced], Wt 40 кг; позволяет сразу после попадания ею в рукопашной провести автоматический выстрел в упор) с 12 выстрелами L. Frag и 4 выстрелами L. Krak (корбук, стр. 186–187)",
    "traits": [
      [
        "Передвижная Бойница / Mobile Fortification",
        "Массивный силуэт Огрина (Размер 1, корбук, стр. 30) и его бронещит служат живым бруствером для хрупких союзников:\n• За спиной великана: пока Буллгрин стоит на ногах с экипированным Slab Shield (или иным Ogrynized щитом подтипа Л. Башенный / Башенный), до 2 союзников Размера 0 и меньше (корбук, стр. 30), находящихся в пределах 2 метров строго в тени его щита позади него относительно стрелка, получают укрытие от стрельбы с AP его щита (AP 8 от Slab Shield + модификации щита; в секторе фронтальных 180°, не складывается с прочими укрытиями — берётся лучшее; против взрывов укрытие действует по правилам корбука, стр. 36). Если Буллгрин держит Brute Shield (Экю), до 2 союзников Размера 0 строго позади него получают частичное укрытие AP 4 за счёт его туши Размера 1. Союзники за его спиной могут вести огонь поверх его плеча или из-за края щита без штрафа за перекрытие линии огня, однако выставляют голову и руки по обычным правилам укрытий (корбук, стр. 36). Окопаться Плитой: потратив Полудействие (используя Hunker Down, корбук, стр. 68), Буллгрин вбивает\n• нижнюю кромку Slab Shield в землю или настил: до начала его следующего Хода щит считается недеградирующим укрытием (не теряет AP при пробитии, корбук, стр. 36), даёт до 2 укрывшимся союзникам Размера 0 позади него +2 AP сверх AP щита (итого AP 10 за Slab Shield), а против оружия со свойством Spray (корбук, стр. 170) с фронтальных 180° даёт им +20 к тесту A+0 отмены попадания и сохраняет половину AP щита (+4 AP) вопреки Flush. Полное перекрытие шаблонов Spray с фронтальных 180° действует строго в узких коридорах и проходах шириной до 2 м либо когда с обоих флангов в 1 м стоят стены или союзные Буллгрины со Slab Shield (аналогично Scutum Endurant, корбук, стр. 216). Ни сам Буллгрин, ни укрывающиеся за ним союзники не могут удваивать AP щита или туши Буллгрина через Hunker Down (корбук, стр. 68) — удвоение Hunker Down применяется только к стационарным укрытиям местности. Щитовая Преданность: 1 раз за Раунд, когда Буллгрин перехватывает вражеский удар по союзнику с помощью своего расового Трейта Fanatic (корбук, стр. 8, 108), он успевает развернуться к угрозе щитом: AP его щита (и поле-дефлектор Brute Shield) полностью применяются против перехваченного попадания, если атака не была нанесена из засады со спины."
      ],
      [
        "Сокрушающий Таран / Avalanche Charge",
        "• Три центнера мускулов, карапакса и пластальной плиты, разогнавшиеся в узкой траншее, проламывают строй вернее штурмового БТР:\n• Таранный Натиск: при совершении Натиска (Charge, корбук, стр. 37) с экипированным Ogrynized щитом Буллгрин игнорирует штраф −10 свойства Defensive (корбук, стр. 167) на атаку щитом и добавляет к урону щита +½ T.b (округление вниз) за счёт инерции и массы. При попадании щитом с Натиска цель Размера 1 и меньше (корбук, стр. 30) проходит Встречный тест Athletics (S)+0 или Acrobatics (A)+0 против Athletics (S)+0 Буллгрина (как в приёме Повалить, корбук, стр. 38, с обычным штрафом −10 для целей Размера 0): при провале она Сбита с ног и отброшена на 1 метр прочь. Пролом Строя (Напролом): при проведении действия Напролом (Overrun, корбук, стр. 37) со щитом Буллгрин получает +10 к Athletics (S) и наносит сбитым врагам урон своего щита вместо Пинка. Если он прорывается Напролом сквозь вражескую Орду из существ Размера 0, он наносит Орде дополнительно 1d5 урона в Магнитуду и вынуждает её пройти тест Подавления (W+0 с бонусом Магнитуды, корбук, стр. 54). Взрыв в Упор: когда Буллгрин применяет особую рукопашную атаку Grenadier Gauntlet (корбук, стр. 186: автоматический выстрел в упор после попадания перчаткой в ближнем бою), он инстинктивно прикрывается щитом и наплечником: сам Буллгрин получает +6 AP против собственного взрыва перчатки и автоматически проходит тест против Concussive от него."
      ],
      [
        "Простая Верность, Крепкие Кости / Simple Faith, Iron Bones",
        "Буллгрин не понимает длинных речей и тонкой политики, но твёрдо знает, кого обязан защищать:\n• «Маленький Командир»: перед началом миссии или боя Буллгрин называет 1 союзного офицера или человека-лидера (Офицера Гвардии, Комиссара, Инквизитора; сменить выбор можно между сценами или при гибели прежнего) своим Командиром. Когда этот Командир отдаёт Буллгрину Команду (корбук, стр. 51–52) или Гвардейский Приказ простыми словами (в 2–3 слова: «Стой!», «Бей!», «Закрой!»), Буллгрин получает +10 к первому тесту на выполнение этого приказа и может использовать W Командира вместо своей против Страха, Подавления и ментальных психосил, пока слышит его голос. Твёрдолобость Костеголова: прямолинейность импланта BONE-Head (корбук, стр. 8) плохо поддаётся утончённому обману: враждебные тесты Deceive, Charm, иллюзии и ментальные психосилы соблазна получают штраф −10 против Буллгрина (а попытки заставить его бросить пост или предать Командира — штраф −20). Кроме того, 1 раз за бой, получив уровень Усталости либо попав в поле Haywire 3–6 (корбук, стр. 8, 168), Буллгрин может пройти тест T+0, чтобы проигнорировать 1 уровень Усталости либо на 1 Раунд отмахнуться от помех BONE-Head (при Haywire 7+ Ступор наступает по обычным правилам)."
      ]
    ],
    "talents": [
      [
        "Anchor the Line / Вкопаться в Грунт",
        1,
        "S 50",
        "Пока Буллгрин держит в руке Ogrynized щит и находится в Защитной или Прикрывающей Стойке (корбук, стр. 38), он не может быть Сбит с ног или насильно смещён обычными рукопашными атаками и приёмами существ Размера 1 и меньше (корбук, стр. 30). Против гравитационного оружия (Graviton, корбук, стр. 167), психосил, взрывов, таранов техники и существ Размера 2+ абсолютный иммунитет не действует, но сохраняется бонус Sturdy (+30) и 1 переброс проваленного теста S или Athletics за Раунд. Талант также снимает штраф −10 Л. Башенного щита (корбук, стр. 215) с тестов Acrobatics на удержание равновесия и Группирование.",
        "Стойкость",
        [
          "s",
          "defence"
        ]
      ],
      [
        "Good Boy’s Medal / Медаль за Службу",
        1,
        "Нет",
        "Похвала Командира и блестящий полковой значок на груди значат для Буллгрина всё. 1 раз за бой, получив похвалу или Личную Команду (корбук, стр. 52) от своего Командира (либо союзного Комиссара или Офицера), Буллгрин Свободным Действием немедленно снимает 1 уровень Усталости и получает +10 к тестам WS и W до конца своего следующего Хода. Пока полковой знак приколот к его броне, он получает +10 к тестам Морали в присутствии Командира.",
        "Чистота",
        [
          "wp",
          "social"
        ]
      ],
      [
        "Slab-Wall / Стена Плит",
        2,
        "Bodyguard",
        "1 раз за Раунд без траты Реакции Буллгрин может защитить союзника Размера 0–1: либо применить расовый Трейт Fanatic (корбук, стр. 108), переместившись на расстояние до 2 м на путь рукопашной или стрелковой атаки (если Буллгрин не в Захвате, не обездвижен и не Сбит с ног) и приняв попадание на свой щит и доспех после Избегания союзника, до броска урона; либо применить Bodyguard (корбук, стр. 65) строго по его условию досягаемости (атакующий — или линия стрельбы при способности парировать выстрелы — на расстоянии удара Rng от Буллгрина). Если рядом (≤ 2 м) стоит другой Буллгрин со Slab Shield, оба смыкают плиты и получают +2 AP на щит с фронтальных 180°.",
        "Стойкость",
        [
          "t",
          "defence"
        ]
      ],
      [
        "Bone-Crunching Bash / Крушащий Таран Плитой",
        2,
        "S 55",
        "При Натиске либо Полной Атаке своим Slab Shield или Brute Shield удар щитом получает Pen 2 и свойство Concussive (1) (корбук, стр. 167; для Slab Shield на Натиске по целям Размера 0–1 — Concussive (2)). Если удар прижимает цель Размера 0–1 к стене, технике или другому щиту Буллгрина, атака наносит дополнительно +1d5 урона.",
        "Доблесть",
        [
          "s",
          "offence"
        ]
      ],
      [
        "Loyal to the End / Верен до Конца",
        3,
        "T 55",
        "Пока выбранный Командир жив и находится в поле зрения (или слышен по воксу), Буллгрин автоматически проходит тесты против Страха и Подавления. 1 раз за бой, если Командир падает без сознания или погибает на его глазах, Буллгрин немедленно Свободным Действием входит в состояние Frenzy (корбук, стр. 77, сохраняя право Парировать щитом и не атакуя союзников), получает +2 к SPD при движении к убийце или телу Командира и не теряет сознание от накопленной Усталости до конца боя (по окончании боя получает 2 уровня Усталости).\nКогти Императора у Врат Вечности",
        "Вера",
        [
          "wp",
          "defence"
        ]
      ]
    ]
  },
  {
    "name": "Щит-Капитан",
    "god": "",
    "race": "Кустодий",
    "group": "Кустодии",
    "req": "Раса — Кустодий (глава II); характеристики WS 50, F 40; навыки Command+20, Scholastic Lore (Tactica Imperialis)+10; влияние Inf 40.; 3000 xp",
    "lore": "Полководец Воинства Щита (Shield-Host), мастер боевых школ Ка’та и первый среди равных в рядах Десяти Тысяч. Под его началом сражаются суверенные воины — другие Кустодии, Сёстры Тишины и прославленные чемпионы Империума, каждый из которых привык действовать в одиночку. Щит-Капитан связывает их удары без громогласной муштры, переламывает ход схватки мгновенной сменой стоек Ка’та и читает замыслы вражеских военачальников так же ясно, как столетиями читал покушения в Кровавых Играх Императорского Дворца.",
    "become": "После столетий безупречного бдения и побед в Кровавых Играх Императорского Дворца Капитан-Генерал или Совет Трибунов вверяет Кустодию командование Воинством Щита и конкретную Директиву Трона за пределами Солнечной системы. В зале у Врат Вечности в имя воина вплетают новое боевое титло, а на его Броню Аурамита возлагают плащ, лавр и Ореол Претория.",
    "charBonus": "+5 WS, +5 F",
    "freeTalents": "Combat Master (корбук, стр. 66), Air of Authority (корбук, стр. 89). Если один из Талантов уже изучен, персонаж получает компенсацию Талантом того же уровня по общим правилам главы III",
    "costOfPath": "Цена Пути (Директива Трона и Суверенность Воинства): Щит-Капитан выступает строго ради доверенной ему Директивы Золотого Трона (защита ключевой персоны, упреждающий удар по угрозе Терре, закрытие прорыва). Умышленное нарушение Директивы ради сторонней имперской политики, оставление доверенного поста либо утрата именного оружия или доспеха Кустодия без попытки возврата караются как тяжкое Прегрешение (глава I) с дополнительной потерей −1d5 Inf. В силу суверенной природы Десяти Тысяч Щит-Капитан не подчиняется чужой командной иерархии и не получает бонусов от чужого Командного Присутствия и Команд (за исключением другого Щит-Капитана, Трибуна или Капитана-Генерала)",
    "gear": "Ореол Претория: именной генератор поля с профилем Iron Halo / Железный Нимб (корбук, стр. 240–241: технологичный щит-купол 1–50/5, управляется без потери времени через нейроинтерфейс Брони Аурамита; перегрузка охлаждается 1 час или чинится тестом Tech-Use−30 за 15 минут); Мастерское улучшение личного оружия Кустодия (+1 ступень Качества, максимум до Best.Q): в кампании его личное Копьё Стража, Клинок Часового или Топор Кастеляна (глава VIII) доводится мастерами Терры на +1 ступень (Comm.Q → Good.Q либо Good.Q → Best.Q). При создании персонажа сразу с этим Элитным Архетипом выдаётся один комплект в качестве Good.Q: Копьё Стража (Good.Q), или Клинок Часового (Good.Q) и Щит Претория, или Топор Кастеляна (Good.Q); Мизерикордия (Misericordia): ритуальный кинжал права жизни и смерти Десяти Тысяч (глава VIII: Ex (Оружие Кустодиев), 1р [Об], Нож, Rng 0–1, 1d10+5 E, Pen 5, Power Field, Precise, Bl +1, Wt 1 кг, R †; позволяет наносить удары с Rng 0 внутри силовых куполов по правилам корбука, стр. 240, а альтернативный хват [Об] работает по аналогии с Power Knife, корбук, стр. 211)",
    "traits": [
      [
        "Школы Ка’та / Martial Ka’tah",
        "Щит-Капитан в совершенстве овладел боевыми школами Легио Кустодес, развивающими систему Стоек (корбук, стр. 37–38). В начале своего Хода за стандартное Свободное действие «Смена Стойки и Хвата» (корбук, стр. 37 — строго пешком, до совершения рукопашной атаки, не чаще 1 раза за Ход, если иное не указано Талантом) он вправе принять одну из трёх Высших Стоек Ка’та вместо обычных Стоек:\n• Ка’та Дактарай (Dacatari — Вихрь против Многих): стойка кругового сечения против орд и численного перевеса. Рукопашные атаки оружием Кустодиев по Ордам наносят +2 дополнительного урона в Магнитуду (складывается с Whirlwind of Death, корбук, стр. 73). В стойке Дактарай Щит-Капитан может распределять попадания приёма Swift Attack (корбук, стр. 72) между любыми врагами в досягаемости рукопашной атаки (в базовом контакте для оружия с Rng 0–7, корбук, стр. 39). Применяя приём Широкий Взмах (корбук, стр. 38) либо атакуя приёмом Swift Attack по Орде или с распределением попаданий минимум по 2 разным противникам, он игнорирует штраф −10 от свойства Defensive (корбук, стр. 167, если оружие им обладает; на одиночные и дуэльные приёмы по одной цели — Обычная Атака, Выпад, Пила или сфокусированный в одного врага Swift Attack — штраф Defensive сохраняется). Уязвимость стойки: атаки из Дактарая не могут быть Избирательными, а против одиночных целей Размера 2+ (корбук, стр. 30) их Pen снижается на −2 (не ниже 0). Ка’та Каптаракс (Kaptaris — Узел Удержания): стойка контроля, парирования и сковывания дуэлянта. Тесты Парирования (Parry) Щит-Капитана, а также действия Давление и Финт (корбук, стр. 37) в его Ход получают бонус +10. Любой противник Размера 1 и меньше (корбук, стр. 30) в базовом контакте со Щит-Капитаном при попытке совершить Выход из Боя (Disengage, корбук, стр. 32) обязан сперва выиграть у него Встречный тест Athletics (S) или Acrobatics (A) против Parry (WS) Щит-Капитана (с бонусом +10 от Каптаракса, но без бонусов свойства Defensive и ручного щита) — при провале попытка срывается, действие потрачено, и враг\n• остаётся связан в рукопашной. Против действия Вольт (корбук, стр. 32) от такого противника Щит-Капитан получает тот же бонус +10 к своему встречному тесту WS. Уязвимость стойки: находясь в Каптараксе, Щит-Капитан не может совершать Полную Атаку (All Out Attack) и Натиск (Charge), а его SPD для перемещения уменьшается на −2. Ка’та Рендакс (Rendax — Пробой Тиранов): стойка предельной концентрации против чудовищ, техники и тяжеловесов. Рукопашные атаки Щит-Капитана по целям Размера 2+, технике и носителям Сверхброни (корбук, стр. 235) получают +2 Pen и свойство Felling (2) (корбук, стр. 167; если у оружия уже есть Felling, например у Топора Кастеляна, рейтинг повышается на +1). Против таких целей приём Пила (корбук, стр. 38, игнорирующий силовые щиты-куполы) не получает штрафа −10 к попаданию. Уязвимость стойки: сосредоточившись на одной крупной цели, Щит-Капитан открывает фланги — все атаки от иных противников (кроме его текущей цели либо цели Клятвы Моментус) получают +10 на попадание по нему, а его тесты Избегания от них проходят со штрафом −10 до начала его следующего Хода."
      ],
      [
        "Воинство Львов / Shield-Host Coordination",
        "• Воинство Щита — союз равных мастеров, где каждый боец действует по собственному разумению, но подчиняется общему замыслу Щит-Капитана:\n• Равный среди Равных: Щит-Капитан использует правила Командования и Командного Присутствия (корбук, стр. 51–52, до F.b × 20 целей с Air of Authority и с соблюдением лимита Max.У от Риска) с особой поправкой: союзные персонажи игроков, другие Кустодии, Сёстры Тишины, Космодесантники и Инквизиторы, не состоящие в его формальном подчинении, получают полные эффекты его Командного Присутствия и Коротких Команд без штрафов Координатора (корбук, стр. 51: полный бонус Слаженности без права принуждать их приказом против воли). Когти Императора: пока в его Командном Присутствии сражаются другие Кустодии или Сёстры Тишины (Thoughtmark, глава III), Щит-Капитан в пределах прямой видимости передаёт им Командное Присутствие и Короткие Команды абсолютно бесшумно — знаками Battle Cant и микромоторикой боя (не глушится вокс-помехами, работает в вакууме и внутри нуль-поля Парии без траты Очков Судьбы). Удар Львиной Стаи (1 раз за Раунд): когда Щит-Капитан при активном Командном Присутствии успешно отдаёт Личную Команду (корбук, стр. 52) союзнику либо лично наносит урон цели своей Клятвы Моментус (глава II), 1 другой союзник в его Командном Присутствии (по выбору Щит-Капитана) до конца текущего Раунда получает +10 к одной проверке атаки или Избегания против той же цели (не суммируется с бонусом самой Личной Команды на один и тот же\n• бросок — применяется лучший; не создаёт бесплатных дополнительных атак)."
      ],
      [
        "Мастер Кровавых Игр / Master of the Blood Games",
        "Столетия Кровавых Игр в Императорском Дворце научили Щит-Капитана вскрывать вражеский замысел раньше, чем тот успеет развернуться:\n• Опережающий Темп: Щит-Капитан может использовать I.b вместо A.b при броске Инициативы (если I.b выше). Кроме того, 1 раз за бой, сразу после определения порядка Инициативы (до начала первого Хода), он может поменять местами в порядке Инициативы себя и 1 согласного союзника (либо двух согласных союзников в своём Командном Присутствии, не меняя числа их Ходов в Раунде). Вскрытие Ловушки (1 раз за бой): когда вражеский командир, чемпион или ассасин в поле зрения Щит-Капитана активирует тактический манёвр либо отдаёт Короткую или Детальную Команду (корбук, стр. 52), Щит-Капитан может потратить свою Реакцию и провести Встречный тест Scholastic Lore (Tactica Imperialis) (I)+0 или Command (I)+0 против Command, Deceive или I противника: при победе вражеская Команда или тактический манёвр срывается, а сам Щит-Капитан получает право немедленно сменить свою Стойку Ка’та вне своего Хода без траты дополнительного действия; против засады (Врасплох, корбук, стр. 32) Щит-Капитан вправе применить эту способность до начала 1-го Раунда, заранее сжигая свою Реакцию 1-го Раунда (в обход запрета статуса Врасплох на Реакции, корбук, стр. 32): при победе во Встречном тесте статус Врасплох немедленно снимается с самого Щит-Капитана и до F.b × 20 союзников в прямой видимости или на вокс-связи (даже если Командное Присутствие ещё не было активировано), а сам Щит-Капитан сразу принимает выбранную Стойку Ка’та."
      ]
    ],
    "talents": [
      [
        "Stance Mastery / Непрерывность Ка’та",
        1,
        "WS 55",
        "Переходы между школами Ка’та становятся неразличимыми для глаза. 1 раз за бой (и ещё 1 раз за бой за трату 1 Очка Судьбы) Щит-Капитан может выполнить дополнительную Смену Стойки (корбук, стр. 37) уже после своей рукопашной атаки — в конце своего Хода за Свободное действие. Эта дополнительная смена не учитывается в базовый лимит 1/ Ход Школ Ка’та и обходит ограничение «1 Концентрация в Ход» (корбук, стр. 32, 37): например, можно принять Рендакс в начале Хода, нанести удар и в конце того же Хода перейти в Каптаракс для защиты. Кроме того, проверки Awareness (WS) противников для распознавания его текущей Стойки (корбук, стр. 38) получают штраф −20.",
        "Чистота",
        [
          "ws",
          "finesse"
        ]
      ],
      [
        "Auramite Temper / Закалка Аурамита",
        2,
        "Броня Аурамита или Доспех Аллари",
        "Щит-Капитан принимает пробойные удары под острым углом аурамитовых пластин. Пока он облачён в Броню Аурамита или Доспех Аллари (глава VIII) и не Оглушён и не Беспомощен, свойство Аурамит уменьшает Pen атак со свойствами Power Field, Melta и Lance на 2 (вместо 1, не ниже 0). Кроме того, 1 раз за бой, получив Экстремальный Урон (корбук, стр. 34), он снижает результат броска 1d5 по таблице Критических Повреждений на −2 (при результате ≤ 0 критический эффект отменяется, но 1 ед. непоглощаемого урона при нулевом пробитии сохраняется).",
        "Стойкость",
        [
          "t",
          "defence"
        ]
      ],
      [
        "Sworn Guardian / Клятвенный Страж",
        2,
        "Bodyguard (корбук, стр. 65)",
        "Перед началом боя Щит-Капитан называет 1 согласного союзника своим Охраняемым (сменить цель в бою можно за Полудействие лишь после гибели или эвакуации прежнего). Применяя Талант Bodyguard (корбук, стр. 65, с обычной тратой своей Реакции) ради Охраняемого, он получает +10 к Parry и при успехе вправе немедленно применить свой базовый Counter Attack (корбук, стр. 72, в счёт лимита 1/ Раунд) по обидчику Охраняемого. 1 раз за бой он может выполнить 1 такой перехват Bodyguard ради Охраняемого без траты Реакции ценой 1 Очка Судьбы.",
        "Доблесть",
        [
          "ws",
          "defence"
        ]
      ],
      [
        "Coordinated Apex / Апекс-Удар Воинства",
        3,
        "Inf 50, Command+20",
        "1 раз за бой за Полное Действие и успешный тест Command (F)+0 (с учётом Слаженности и лимита Max.У от Риска, корбук, стр. 51) Щит-Капитан задаёт синхронный удар по одной видимой цели: до min(Успехи теста с учётом Риска, ½ F.b окр. вверх) союзников в его Командном Присутствии (приоритетно Кустодии и Сёстры Тишины) в пределах досягаемости или дальности могут немедленно потратить свою Реакцию, чтобы провести по цели 1 Базовую Рукопашную Атаку (одиночный удар приёмом Обычная Атака, корбук, стр. 38, без Swift Attack и Lightning Attack) или 1 Одиночный Выстрел (не из Тяжёлого оружия). Если атаку провели минимум 2 союзника, AP брони цели против попаданий этого залпа снижается на −2 от перекрёстного пробоя с разных векторов.",
        "Чистота",
        [
          "fel",
          "offence"
        ]
      ],
      [
        "Peerless Exemplar / Избранник Десяти Тысяч",
        3,
        "Inf 55, W 50",
        "1 раз за бой Свободным Действием Щит-Капитан передаёт свою активную Стойку Ка’та 1 союзному Кустодию в своём Командном Присутствии до начала своего следующего Хода (либо даёт 1 не-Кустодию в КП базовый штрих стойки без её уязвимости: +1 урон в Магнитуду Орд от Дактарая, +10 Parry от Каптаракса или +1 Pen по целям Размера 2+ от Рендакса). Кроме того, 1 раз за сессию, когда союзник в его Командном Присутствии прибегает к Чудесному Спасению или Божественной Защите (глава I), Щит-Капитан может потратить 1 собственное Очко Судьбы, чтобы вдвое уменьшить итоговые потери Влияния (Inf) и получаемое Безумие этого союзника (остаток потерь округляется вверх; прочие последствия Спасения сохраняются).",
        "Вера",
        [
          "wp",
          "social"
        ]
      ]
    ]
  },
  {
    "name": "Аллари",
    "god": "",
    "race": "Кустодий",
    "group": "Кустодии",
    "req": "Раса — Кустодий (глава II); характеристики S 50, T 50, WS 50; навыки Athletics+20, Awareness+20; влияние Inf 35.; 2500 xp",
    "lore": "Охотник на тиранов, еретических магистров и чудовищ, облачённый в реликтовый Доспех Аллари. Аллари выходят Из Золотого Света прямо в сердце вражеской ставки, сметают телохранителей залпом наручного гранатомёта «Баллистус», проламываются сквозь строй охраны и обрушивают Топор Кастеляна на вражеского вождя или тварь Размера 2+.",
    "become": "Страж, доказавший в боях умение в одиночку выследить и обезглавить вражеского военачальника, проходит обряд «Разделения Львов» и многодневную нейро-подгонку под индивидуальный Доспех Аллари в секретных кузницах Императорского Дворца. Получив право на телепортацию Из Золотого Света, он вступает в братство Аллари-Кустодиев.",
    "charBonus": "+5 T, +3 S",
    "freeTalents": "Armour Training (Терминаторская Броня) (корбук, стр. 86: +10 Max.A, штраф к A уменьшен на 5; если уже изучен — компенсация Талантом Ур. 2 по общим правилам главы III)",
    "costOfPath": "Условие действия: все Особенности и Дополнительные Таланты этого архетипа действуют только пока персонаж облачён в Доспех Аллари (или иную Терминаторскую броню Кустодиев).\nЦена Пути (Тяжесть Сверхброни): пока на персонаже надет Доспех Аллари (глава VIII, Wt 900 кг), применяются все общие ограничения Терминаторской брони (корбук, стр. 235): он теряет расовый Трейт Nimble (10), не может Прыгать, Уклоняться (Dodge) и проходить тесты Acrobatics, несёт штраф −15 A (снижается до −10 A с Armour Training) и Max.A 45 (55 с Armour Training). Кроме того, в этом доспехе он получает −20 к Stealth и не способен скрываться в укрытиях меньше своего силуэта",
    "gear": "Доспех Аллари (глава VIII: AP 16/17/16/16, Сверхброня 4/6/5/5, S +30, Max.A 45, −15 A, +10 аблативных Ран, Auto-Stabilized, Sturdy, Hard, Heavy, Sealed, Аурамит, Wt 900 кг, R †; адаптирован под всё Оружие Кустодиев и позволяет держать двуручное оружие одной рукой как двумя, корбук, стр. 235) со встроенным в левое предплечье Наручным Гранатомётом «Баллистус»; Топор Кастеляна (глава VIII: Ex (Оружие Кустодиев), 2р, Топор, Rng 3–5, 2d10+10 E, Pen 10, Power Field, Felling (2), Concussive (1), Reinforced; встроенный Болт-Каст: Винт., 100 м, S/2/–, 1d10+9 X, Pen 5, Clip 10, Rld 1, Tearing) или Копьё Стража (глава VIII); 6 штатных выстрелов «Баллистус» и 4 гранатомётных выстрела Легиона (2 L. Krak, 2 L. Stun, корбук, стр. 187). ВСТРОЕННОЕ ОРУЖИЕ: НАРУЧНЫЙ ГРАНАТОМЁТ ◆ «БАЛЛИСТУС» (BALISTUS GRENADE LAUNCHER) Ex (Оружие Кустодиев) / Launcher · Пистолет (встроенный) · Rng 30 м · RoF S/–/– · Dmg 1d10+6 X(Fr) · Pen 2 · Clip 6 · Rld 2 · Blast (3), Concussive (0), Imprecise, Independent, Reliable · Wt — (встроен в Доспех Аллари) · R † За счёт встроенного автонаведения Доспеха Аллари этот наручный гранатомёт использует свойство Independent (корбук, стр. 168, в отличие от Wrist, стр. 170): 1 раз за Раунд при совершении любой атаки (включая рукопашную) Аллари может также выстрелить из «Баллистуса» без занятия рук. Для расчёта стрельбы в рукопашной он считается винтовкой (корбук, стр. 35, 168), а таланты Chamber In, Field Assembly и Rapid Reload на него не действуют. Закрытый список боеприпасов: гранатомёт принимает только штатные осколочно-оглушающие заряды «Баллистуса» и стандартные гранатомётные выстрелы Легиона L. Frag, L. Stun, L. Photon и L. Krak (корбук, стр. 186–187). Загрузка экзотических выстрелов (включая L. Plasma, L. Haywire, L. Web, L. Psyk-Out, L. Acid, Vortex и аналоги) запрещена, а эффекты «Огонь в Упор» и «Рассеивающий Залп» работают только со штатными зарядами «Баллистуса», L. Frag и L. Stun (не с L. Krak и не с L. Photon)",
    "traits": [
      [
        "Из Золотого Света / From Golden Light",
        "• Телепортариумы Дворца и имперских флагманов сбрасывают Аллари прямо в ставку вражеского командования ради точечного обезглавливания:\n• Выход на Охоту: при наличии орбитальной телепорт-камеры или действующего имперского телепорт-контура в системе Аллари может начать бой в резерве и материализоваться в начале любого своего Хода на открытой точке в пределах 10 метров от видимой союзникам цели охоты (вражеского командира или чемпиона, псайкера с бPR 3+ либо существа или техники Размера 2+). Рассеивание составляет 2d10 метров (1d10 м при наводке союзным воксом или ауспексом; 0 м в 30 м от союзного Teleport Homer, корбук, стр. 256); при попадании в твёрдое препятствие доспех смещается в ближайшую свободную клетку (корбук, стр. 235), получая 1d5 урона в аблативные Раны брони (или обычные, если аблатив исчерпан) и 1 Усталость. Молния Золотой Зари: в Ход материализации Аллари не может совершать Натиск (Charge), однако (если не было смещения из препятствия) он немедленно получает бесплатное Полудвижение в сторону цели охоты либо 1 Одиночный Выстрел из Болт-Каста или «Баллистуса» за Свободное Действие (этот выстрел допускается в обход лимита «1 Атака в Ход», корбук, стр. 32, и не запускает повторно свойство\n• Independent, корбук, стр. 168), а его первая рукопашная атака в этот или следующий Ход по цели Клятвы Моментус (либо по существу или технике Размера 2+) получает +10 WS и +2 Pen. Золотой Отзыв (1 раз за миссию): пока над полем боя сохраняется орбитальная телепорт-связь, Аллари может за Полное Действие и трату 1 Очка Судьбы запустить повторный переброс: если до начала его следующего Хода он не взят в Захват и не получил Оглушения, в начале следующего Хода он растворяется в золотом сиянии и материализуется в другой точке поля боя в прямой видимости союзников (рассеивание 1d10 м, без повторного бонуса «Молнии Золотой Зари») — либо эвакуируется на борт корабля."
      ],
      [
        "Убийцы Тиранов / Slayers of Tyrants",
        "Доспех Аллари и Топор Кастеляна выкованы, чтобы сокрушать тех, кого не способна остановить обычная пехота, и прорубаться сквозь живую стену их охраны:\n• Кара Исполинам: в атаках против вражеских Командиров и Чемпионов (Inf 40+ либо статус Босса или Элиты), псайкеров с бPR 4+ и любых целей Размера 2+ (Дредноут, орк-босс, ликтор, танк, Высший Демон — корбук, стр. 30) Аллари перебрасывает выпавшие «1» на кубиках урона рукопашного оружия (соблюдая правило одного переброса на куб при совмещении с Клятвой Моментус), а рейтинг Felling его рукопашного оружия возрастает на +1 (корбук, стр. 167; если свойства Felling не было — оружие получает Felling (1)). Прорыв Свиты: когда вражеский телохранитель или миньон пытается защитить цель Клятвы Моментус Аллари или существо Размера 2+ от его рукопашной атаки, действуют следующие правила: противник с Талантом Bodyguard (корбук, стр. 65) получает штраф −20 к Parry, а миньон с Unholy Devotion (корбук, стр. 93) — штраф −20 к тесту A+0 на перехват; защитник с Трейтом Fanatic (корбук, стр. 108) вместо автоматического перехвата обязан пройти тест Athletics (S)−20 или A−20 (по своему выбору) — при провале перехват срывается, Реакция потрачена, и удар идёт в исходную цель; против Прикрывающей Стойки (корбук, стр. 38) Аллари игнорирует штраф −20 к атаке по прикрываемой цели, а Свободная Атака защитника по Аллари проходит со штрафом −20; если перехват через Bodyguard, Fanatic, Unholy Devotion или распределение попадания по Орде всё же удался и перехватчик имеет Размер 1 или меньше, ударная инерция девятисот килограммов аурамита сбивает его с пути: он обязан пройти тест Athletics (S) −10, иначе Сбивается с ног и отбрасывается на 1 метр, освобождая подступ к главной цели."
      ],
      [
        "Шквал «Баллистуса» / Balistus Barrage",
        "• Встроенный в предплечье гранатомёт позволяет Аллари взламывать защитный строй вражеской свиты прямо в ходе рукопашного натиска:\n• Огонь в Упор: применяя Наручный Гранатомёт «Баллистус» через свойство Independent (корбук, стр. 168: одновременно с основной атакой 1 раз за Раунд) со штатными зарядами, L. Frag или L. Stun (не работает с L. Krak и L. Photon), Аллари в исключение из запрета корбука (стр. 37) может стрелять по целям в пределах 10 метров даже будучи связан в рукопашной, игнорируя штраф −20 за стрельбу в рукопашную и правило случайного попадания в контакт при 1–2 Провалах (корбук, стр. 37). Против целей в базовом контакте с самим Аллари бонус +30 к Избеганию от стрельбы винтовкой в рукопашной (корбук, стр. 35, 168) сохраняется как обычно (против целей вне его контакта этот бонус не применяется). Направленный выброс штатного заряда «Баллистуса» (X(Fr)) не задевает самого Аллари в его Доспехе Аллари (по аналогии с Suppression Carbine, корбук, стр. 186; для L. Frag и L. Stun центр взрыва выбирается вне собственного радиуса Blast, иначе Аллари также получает эффект; союзники в радиусе Blast всегда попадают под действие как обычно). Рассеивающий Залп: 1 раз за Раунд при попадании штатным выстрелом «Баллистуса», L. Stun или L. Frag (не работает с L. Krak и L. Photon) все враги Размера 1 и меньше, накрытые шаблоном Blast (даже если они прошли тест Concussive или полностью поглотили урон Frag), обязаны пройти тест A+0 или W+0 (по выбору цели): при провале они до начала следующего Хода Аллари теряют право совершать Свободные Атаки (корбук, стр. 37) и не могут применять Bodyguard (корбук, стр. 65), Fanatic (корбук, стр. 108) и Unholy Devotion (корбук, стр. 93) для прикрытия своего командира. Автоподатчик Предплечья: интегрированный механизм Доспеха Аллари сокращает время перезарядки «Баллистуса» с 2 Полных Действий до 1 Полного Действия (несмотря на общее ограничение Independent на Rapid Reload, корбук, стр. 168)."
      ]
    ],
    "talents": [
      [
        "Unleash the Lions / Спустить Львов",
        1,
        "WS 50",
        "Классическая тактика Аллари — рассыпаться в автономную охоту. Пока в радиусе 5 метров от Аллари нет ни одного другого союзника, он получает +10 к Athletics (S) при действии Напролом (корбук, стр. 37), а противники не получают бонуса за численное превосходство (корбук, стр. 34) в рукопашных атаках по нему.",
        "Доблесть",
        [
          "s",
          "offence"
        ]
      ],
      [
        "Unstoppable Stride / Неудержимый Шаг",
        2,
        "S 55, Athletics+20",
        "Сервоприводы Доспеха Аллари и мощь Кустодия гасят чудовищную массу брони. Штраф −A от Доспеха Аллари не снижает его базовую SPD (сохраняясь для тестов A и Инициативы); при движении и Натиске он игнорирует уменьшение SPD вдвое и тест A от обычного Трудного Ландшафта (модификаторы +10 / +0 / −10 по таблице корбука, стр. 29: дым, грязь, лужи, тьма, глубокий снег, густой подлесок, лёд; экстремальные завалы −20 и сверхъестественные зоны вроде Graviton, корбук, стр. 168, действуют как обычно), а дистанция его Натиска (Charge) дополнительно увеличивается на +2 метра.",
        "Доблесть",
        [
          "s",
          "fieldcraft"
        ]
      ],
      [
        "Ancient Plate / Древний Доспех",
        2,
        "T 55, Доспех Аллари",
        "Монолитный центр тяжести реликвийной брони делает Аллари почти несдвигаемым. Он получает +20 ко всем тестам сопротивления свойству Snare (корбук, стр. 170) и +10 к тестам сопротивления Concussive (корбук, стр. 167), Сбиванию с ног и Отбрасыванию (складывается с Sturdy, корбук, стр. 110, 235). Кроме того, 1 раз за бой Свободным Действием он может полностью проигнорировать один проваленный тест против Snare, Concussive или Сбивания с ног.",
        "Стойкость",
        [
          "t",
          "defence"
        ]
      ],
      [
        "Teleport Interdiction / Глушение Телепортов",
        2,
        "Tech-Use+0 или Inf 40",
        "Аксиоматический маяк доспеха создаёт узконаправленный резонансный шум в прилегающем слое Имматериума. Вражеские телепортации и ритуальные выходы из Варпа с точкой назначения в радиусе 30 метров от Аллари (кроме защищённых маяком Best.Q или Высших Демонов при завершённом ритуале) сбиваются: их рассеивание возрастает на +2d10 метров в случайном направлении. Если враг всё же материализуется в радиусе 10 метров, Аллари может 1 раз за Раунд потратить свою Реакцию, чтобы совершить по прибывшему 1 Одиночный Выстрел из Болт-Каста или «Баллистуса» (без Короткой Очереди и без цепного срабатывания Independent).",
        "Прозрение",
        [
          "per",
          "tech"
        ]
      ],
      [
        "Allarus Execution / Казнь Аллари",
        3,
        "WS 60, Inf 45",
        "Не чаще 1 раза за бой в свой Ход (включая Ход прибытия по «Из Золотого Света», объявив приговор до броска) одна Стандартная Атака или атака с Натиска Топором Кастеляна или Копьём Стража по вражескому Командиру или Чемпиону, цели своей Клятвы Моментус либо существу или технике Размера 2+ получает дополнительно Felling (+1) (складывается с профилем оружия и «Убийцами Тиранов», итого не выше Felling (4) для Топора Кастеляна) и свойство Extreme (9) (корбук, стр. 34, 167), а при попадании снижает рейтинг силового щита-дефлектора или купола цели на −15 на этот удар (корбук, стр. 240; против цели без силового поля вместо этого даёт +1 к броску 1d5 Критического Повреждения при Экстремальном Уроне, корбук, стр. 34).",
        "Чистота",
        [
          "ws",
          "offence"
        ]
      ]
    ]
  },
  {
    "name": "Обет Крестоносца",
    "god": "",
    "race": "Любая имперская",
    "group": "Обеты",
    "req": "Раса — любая имперская (Человек, Абхуман, Космодесантник, Примарис, Кустодий; Парии, корбук, стр. 6, также могут принять Обет, не используя эффекты Очков Судьбы и Истинной Веры; Затупленные, корбук, стр. 5, тратят Очки Судьбы как обычно, но не вступают в путь Истинной Веры и Благословлённого); Добродетель — Доблесть, Стойкость, Чистота или Вера; характеристика W 40; влияние Inf 25; нарративно — публичный Обет, торжественно произнесённый перед свидетелями (отрядом, капелланом, исповедником или на реликвии; для носителей Обета Безмолвия — скреплённый безмолвным знамением) с чётким указанием Цели Обета, одобренной Масте- ром (масштаб Цели должен быть соразмерен кампании — ни рядовой разбойник, ни расплывчатое «все враги Империума»).; 2000 xp",
    "lore": "Священная клятва возмездия и неотступного крестового похода. Гвардеец, поклявшийся вырезать культ, спаливший его родной улей; Сестра Битвы, приковавшая клинок цепью до гибели Демона-Принца; Чёрный Храмовник, начертавший имя еретического магистра на наплечнике перед восхождением к мантии Чемпиона Императора (глава III), — все они идут одной суровой дорогой. Обет не\nдарит варп-мутаций и не торгует душой: его мощь раскрывается через пять последовательных Ступеней (Vow Stage 1–5), каждая из которых открывается лишь после подлинного Подвига на пути к Цели.",
    "become": "Над телом павшего товарища, у пепелища собора или перед боевым штандартом персонаж вслух (или безмолвным знамением для носителей Обета Безмолвия) называет Цель Обета и скрепляет клятву зримым знаком — пергаментом обета на броне, клеймом на ладони или цепью-скрепой на рукояти оружия. Свидетели запоминают клятву, и отныне сам Империум судит каждый его шаг.",
    "charBonus": "+3 W, +3 WS или +3 BS",
    "freeTalents": "Unshakeable Will (корбук, стр. 93; если уже изучен — компенсация Талантом Ур. 2 по общим правилам главы III)",
    "costOfPath": "Цена Обета (Тяжкое Прегрешение и Проклятие Клятвопреступника): Умышленный отказ от преследования Цели Обета при наличии реальной возможности ударить по ней, заключение позорной сделки с ней либо самовольное сложение неисполненного Обета караются как тяжкое Прегрешение (глава I: потеря 1 ОС или 1 Порчи от Провала + лишение Добродетели с переходом на Веру до искупления), немедленно замораживают все Особенности и Ступени Обета и налагают штраф −10 ко всем тестам W и F до прохождения публичного покаяния и искупления делом (уничтожения значимого оплота Цели Обета либо месяца Покаяния по главе VII с одобрения Мастера). При Падении в Хаос (Cor 100 или добровольное отступничество, глава VII) Обет и все его Ступени навсегда угасают без возврата XP",
    "gear": "свиток Обета, обетные печати или ритуальная цепь-скрепа на оружие (знак статуса)",
    "traits": [
      [
        "Клятва Преследования / The Sworn Quarry",
        "Вступая в архетип, персонаж совместно с Мастером чётко определяет Цель Обета: конкретного могущественного врага и его личное воинство, конкретную враждебную организацию (варбанду, культ, кабал, орочье племя, флот-осколок) либо конкретный осквернённый мир или крепость, подлежащие очищению.\n• Неуклонный Курс: против Цели Обета и её прямых слуг или членов персонаж получает постоянный бонус +10 к проверкам выслеживания, разведки и опознания следов (Awareness, Inquiry, Scrutiny, Survival, Common Lore, Forbidden Lore), +10 к тестам W против их попыток обмана, соблазна, Страха и ментальных атак, а также +5 к проверкам атак по ним. Обновление Клятвы: когда текущая Цель Обета окончательно уничтожена или освобождена, персонаж\n• снимает бремя прежней клятвы (получая сюжетную награду Влияния по решению Мастера) и сохраняет все купленные Ступени Обета (Vow Stage 1–5) в спящем виде до принесения нового соразмерного Обета перед свидетелями (не ранее начала следующей миссии или арки)."
      ],
      [
        "Пылающий Обет / Burden of the Oath",
        "• Клятва выжигает усталость и страх, но требует идти вперёд без колебаний:\n• Неотступный Шаг: преследуя Цель Обета на марше, в осаде или в схватке с её силами, персонаж игнорирует штраф −10 при 1 уровне Усталости (штраф включается со 2-го уровня; порог потери сознания при наборе T.b + W.b Усталости, корбук, стр. 43, сохраняется) и получает +10 к тестам T против истощения, лишений и пыток или допросов, направленных на отречение от Обета. Кровью Скреплено (1 раз за бой): столкнувшись в бою с Целью Обета или её прямыми приспешниками, персонаж может в начале своего Хода Свободным Действием вслух (либо безмолвным жестом или знаками Thoughtmark для носителей Обета Безмолвия) провозгласить свой Обет: он немедленно сбрасывает эффекты Подавления (Pinned, корбук, стр. 36) и Шока (Shock; не снимает Ментальные Расстройства) и получает Преимущество (корбук, стр. 26) на 1 проверку атаки или W против Цели Обета в этот Ход. Если в тот же Ход он не наносит урона Цели Обета и не сближается с ней (либо промахивается заявленной атакой), напряжение клятвы истощает его: в конце Хода он получает 1 уровень Усталости. Способность не требует Очков Судьбы и работает даже у Парий."
      ],
      [
        "Ступени Подвига / Living Litany of the Crusade",
        "• Сила Обета раскрывается последовательно через пять Дополнительных Талантов — Ступени Обета (Vow Stage 1–5):\n• Порядок Восхождения: все пять Ступеней приобретаются строго по порядку (1 → 2 → 3 → 4 → 5) по стандартной стоимости Талантов своего уровня (Ур. 1 / Ур. 1 / Ур. 2 / Ур. 2 / Ур. 3 с учётом Добродетели и Склонностей; глава I; корбук, стр. 55), но покупка каждой Ступени разрешается только после совершения её сюжетного Подвига в кампании (при создании персонажа на высоком стартовом опыте с одобрения Мастера допускается взять до Vow Stage 2 включительно, отразив подвиги в предыстории). Свидетельство Крови: впервые в кампании совершив Подвиг очередной Ступени Обета (с подтверждением Мастера), персонаж немедленно получает +1 к Inf (не превышая потолка текущей арки) и восстанавливает 1 потраченное Очко Судьбы (если обладает ими, не выше максимума). Путь Чемпиона: достижение Vow Stage 2+ удовлетворяет нарративному допуску Элитного Архетипа\n• Чемпион Императора (глава III) для Космодесантников."
      ]
    ],
    "talents": [
      [
        "Vow Stage 1 / Ступень Обета 1 — Первая Кровь",
        1,
        "Подвиг — пролить первую кровь Цели Обета (лично победить её воина или сорвать её малый замысел)",
        "Персонаж получает Талант Hatred (корбук, стр. 77) против Цели Обета и её слуг (обновляется вместе с Целью при принесении нового Обета; если Hatred против этой группы уже есть — добавляет +1 к урону рукопашных атак по ней) и становится полностью иммунным к Страху (Fear) от Цели Обета (кроме Высших Демонов и существ с Fear (4), против которых получает +20 к тесту Страха).",
        "Вера",
        [
          "wp",
          "offence"
        ]
      ],
      [
        "Vow Stage 2 / Ступень Обета 2 — Сокрушение Оплота",
        1,
        "Vow Stage 1; Подвиг — уничтожить отряд, ячейку, капище или аванпост Цели Обета",
        "Атаки персонажа против Цели Обета и её слуг наносят +2 Dmg. Кроме того, 1 раз за бой после попадания по Цели Обета он может потратить 1 Очко Судьбы (только для Парий, лишённых Очков Судьбы по природе, корбук, стр. 6: вместо траты ОС принять 1 уровень Усталости — эта Усталость не игнорируется «Неотступным Шагом»), чтобы перебросить все кубики урона этой атаки (правило одного переброса на бросок сохраняется). Засчитывается как Vow Stage 2+ для допуска в Чемпиона Императора (глава III).",
        "Вера",
        [
          "wp",
          "offence"
        ]
      ],
      [
        "Vow Stage 3 / Ступень Обета 3 — Цена Жертвы",
        2,
        "Vow Stage 2, Inf 35; Подвиг — добровольно пожертвовать чем-то подлинно дорогим ради Обета (реликвией, званием, опорой, частью плоти или шансом на спасение)",
        "Закалённый жертвой крестоносец обретает ледяную точность возмездия: против Цели Обета и её прямых слуг успешные атаки персонажа получают +1 дополнительный Успех (учитывается для попадания и для правила замены кубика урона Успехами по корбуку, стр. 34, без повышения WS.b или BS.b и без правила форсированной ничьей Сверхъестественной Характеристики, корбук, стр. 110), а сам персонаж не может быть Оглушён (Stunned, корбук, стр. 43) атаками и способностями Цели Обета и её приспешников.",
        "Вера",
        [
          "wp",
          "defence"
        ]
      ],
      [
        "Vow Stage 4 / Ступень Обета 4 — Кровь Чемпиона",
        2,
        "Vow Stage 3, Inf 40; Подвиг — лично сразить видного командира, чемпиона, колдуна или чудовище Цели Обета",
        "Клич крестоносца сплачивает соратников в смертельный кулак. Пока персонаж сражается в одном бою против Цели Обета (в пределах прямой видимости или голосовой слышимости), до W.b согласных союзников (отдельных персонажей или до W.b бойцов одного подразделения — не Орды целиком) получают бонусы его Ступени Обета 1 (Hatred и защиту от Страха против Цели Обета) и +1 Dmg в атаках по Цели Обета. Эффекты Ступеней 2, 3 и 5 остаются строго личными.",
        "Вера",
        [
          "fel",
          "social"
        ]
      ],
      [
        "Vow Stage 5 / Ступень Обета 5 — Исполненный Приговор",
        3,
        "Vow Stage 4, Inf 45; Подвиг — окончательно сокрушить Цель Обета (либо вступить в финальный бой против её верховного воплощения в кульминации кампании)",
        "Приговор Обета обретает вес воли Императора:\n• Все атаки персонажа против Цели Обета приобретают свойство Sanctified (корбук, стр. 170) и +2 Pen. 1 раз за сюжетную арку, пока у него нет неискуплённого Нарушения Обета, если смертельный удар наносит не Цель Обета и не её слуги, провидение хранит его для главного врага: он может применить Чудесное Спасение или Божественную Защиту (глава I) без потери Влияния (0 потерь Inf), получая положенное Безумие как обычно (Пария вместо этого 1 раз за арку — кроме случаев полного уничтожения тела или эффекта Vortex — остаётся в 0 Ран без сознания с отменой смертельного Критического Эффекта, получая 1d5 Безумия). Завершив Великий Обет на Ступени 5 при Cor ≤ 10 и наличии True Faith, персонаж удовлетворяет нарративному Становлению Благословлённого (глава III) и засчитывает завершённый Обет как 5 засвидетельствованных Чудес на Пути к Беатификации (глава VII; уже будучи Благословлённым, он получает единовременно +1d5 Inf — не более 1 раза за всю кампанию).",
        "Вера",
        [
          "wp",
          "defence"
        ]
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
      "benefit": "Открывает путь к Истинной Вере: персонаж получает право купить Трейт True Faith (глава VI) за 1000 xp. Как и для всех носителей этого Трейта, при Порче выше 20 Чудеса Веры и Очки Веры временно недоступны до очищения (глава VI).",
      "tier": 1,
      "requirement": "W 35, Cor ≤ 20",
      "aptitudes": [
        "wp",
        "psyker"
      ],
      "god": "Вера",
      "specialization": "",
      "book": "throne",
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
      "benefit": "Раз за сцену перебрасывает проваленный тест против Страха, Шока или сопротивления получению Порчи от прямых эффектов Варпа и демонов (на Порчу от Провала и тесты порогов мутации не распространяется).",
      "tier": 1,
      "requirement": "W 30",
      "aptitudes": [
        "wp",
        "defence"
      ],
      "god": "Стойкость",
      "specialization": "",
      "book": "throne",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Canticle of Hate / Песнь Ненависти",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Вера",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Персонаж бесплатно изучает Молитву «Литания Ненависти» (глава VI) и читает её полудействием вместо полного действия. Если названный в Молитве враг совпадает со специализацией его Hatred, тест чтения Молитвы получает +10; сам боевой бонус Молитвы остаётся стандартным (+10 к WS и BS в пределах общих ограничений Молитв).",
      "tier": 1,
      "requirement": "Common Lore (Imperial Creed), Hatred (любой)",
      "aptitudes": [
        "fel",
        "social"
      ],
      "god": "Доблесть",
      "specialization": "",
      "book": "throne",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Wrath of the Faithful / Гнев Верных",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Вера",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Пока Cor ≤ 20 и персонаж находится в Ярости (Frenzy), его рукопашные атаки против еретиков, мутантов и демонов получают +2 к урону и свойство Sanctified. Право Парировать в Ярости по-прежнему требует таланта Battle Rage (корбук, стр. 77).",
      "tier": 2,
      "requirement": "Frenzy, True Faith",
      "aptitudes": [
        "ws",
        "offence"
      ],
      "god": "Доблесть",
      "specialization": "",
      "book": "throne",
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
      "benefit": "Пока Cor ≤ 20, огнемёты в руках персонажа получают свойство Sanctified. Подожжённые ими цели также получают урон от Горения (Flame) со свойством Sanctified.",
      "tier": 2,
      "requirement": "True Faith",
      "aptitudes": [
        "general",
        "offence"
      ],
      "god": "Вера",
      "specialization": "",
      "book": "throne",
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
      "benefit": "В начале боя (до бросков Инициативы) или за полудействие в свой Ход персонаж начинает петь боевой гимн (поддержание — свободное действие каждый Ход; пока поёт, он не может говорить, отдавать устные Команды или читать иные Молитвы). Все согласные союзники в пределах слышимости (F.b × 5 м) получают +2 к Инициативе (пересчёт с начала следующего Раунда, если пение начато уже в бою) и +10 к тестам против Страха и Подавления (не складывается с Молитвами и Radiant Presence сверх общего предела +20).",
      "tier": 2,
      "requirement": "F 35, Common Lore (Imperial Creed)",
      "aptitudes": [
        "fel",
        "social"
      ],
      "god": "Чистота",
      "specialization": "",
      "book": "throne",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Martyr’s Gift / Дар Мученика",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Вера",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Раз за бой, получив непоглощённый урон от вражеской атаки, персонаж может укрепить дух товарищей собственной стойкостью: один союзник в пределах слышимости немедленно снимает Подавление либо получает +10 к следующему тесту Морали или Страха до конца Раунда. Кроме того, при окончательной гибели персонажа по правилу Мученичества (глава I) союзники получают дополнительно +1 временное Очко Судьбы сверх максимума до конца сессии; временные Очки Судьбы от нескольких мучеников и иных способностей не складываются.",
      "tier": 2,
      "requirement": "Unshakeable Faith",
      "aptitudes": [
        "t",
        "defence"
      ],
      "god": "Стойкость",
      "specialization": "",
      "book": "throne",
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
      "benefit": "Базовый предел свойства Изменение (W.b) для Чудес Веры персонажа удваивается (до W.b × 2 целей). Каждая дополнительная трата Очка Веры или Очка Судьбы на расширение Чуда по-прежнему добавляет стандартные +W.b целей (не удваиваясь). Сторонние усиления охвата вроде Сосуда Чудес Имагифер прибавляют цели поверх этого предела и талантом не удваиваются.",
      "tier": 3,
      "requirement": "True Faith, знает 3 Чуда",
      "aptitudes": [
        "wp",
        "psyker"
      ],
      "god": "Вера",
      "specialization": "",
      "book": "throne",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Inquisitor’s Gaze / Взгляд Инквизитора",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Инквизиция",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "+10 к Scrutiny для распознавания лжи. Проведя не менее 1 минуты в прямом разговоре или допросе с существом с Cor 20+, персонаж может раз за сцену на цель провести встречный тест Scrutiny+0 против Deceive (W)+0: при победе цель нервничает, допускает оговорку или невольный жест, выдавая присутствие скверны (без раскрытия её точной природы).",
      "tier": 1,
      "requirement": "Scrutiny+10",
      "aptitudes": [
        "per",
        "social"
      ],
      "god": "Прозрение",
      "specialization": "",
      "book": "throne",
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
      "benefit": "Персонаж перебрасывает проваленные тесты Forbidden Lore (Xenos) при опознании ксеносов, их биологии и артефактов (1 раз на тест). Назначение и принцип работы незнакомого ксенотеха он определяет тестом Forbidden Lore (Xenos)+0, а если владеет навыком Tech-Use, снижает штраф за чужеродную технологию на 20.",
      "tier": 1,
      "requirement": "Forbidden Lore (Xenos)",
      "aptitudes": [
        "int",
        "knowledge"
      ],
      "god": "Прозрение",
      "specialization": "",
      "book": "throne",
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
      "benefit": "Персонаж получает +10 к стрелковым атакам по псайкерам (дополняя рукопашный бонус Hatred). Враждебные псайкеры в пределах W.b × 3 м от него, видящие его и находящиеся в прямой видимости, получают −10 к тестам манифестации психосил; штрафы от нескольких персонажей с этим Талантом не суммируются.",
      "tier": 2,
      "requirement": "Hatred (Псайкеры или Ведьмы)",
      "aptitudes": [
        "ws",
        "offence"
      ],
      "god": "Доблесть",
      "specialization": "",
      "book": "throne",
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
      "benefit": "При успешном тесте Interrogate персонаж получает дополнительно +½ W.b (округление вниз, минимум +1) Успехов. Жертва, проигравшая тест Пыток на 3+ Успеха (или сломленная Индоктринацией до W 0), не может намеренно лгать на вопросы, ответы на которые ей известны; если ответа не знает, признаётся в незнании вместо выдумывания.",
      "tier": 2,
      "requirement": "Interrogate+10",
      "aptitudes": [
        "wp",
        "social"
      ],
      "god": "Прозрение",
      "specialization": "",
      "book": "throne",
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
      "benefit": "+10 к тестам Ритуалов Экзорцизма (корбук, стр. 403–404; на психосилу Banishment не распространяется и входит в общий предел внешних бонусов +30, глава VI) и раз за сцену переброс проваленного теста такого ритуала. Успешный обряд Изгнания снижает Притязание (глава II) ещё на 1.",
      "tier": 2,
      "requirement": "Scholastic Lore (Imperial Creed)+10 или Scholastic Lore (Occult)+10 (либо Common Lore (Imperial Creed)+10 и Forbidden Lore (Daemons))",
      "aptitudes": [
        "wp",
        "knowledge"
      ],
      "god": "Вера",
      "specialization": "",
      "book": "throne",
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
      "benefit": "За полное действие в бою (или 1 час изучения следов и архивов) и тест Forbidden Lore (Daemons)−20 персонаж распознаёт истинную природу, класс и уязвимость конкретного демона (сюжетного Истинного Имени это не открывает): до конца сцены он получает +10 к тестам против Страха, Одержимости и психосил этого демона, а также +10 к Ритуалам Экзорцизма против него. Если персонаж сюжетно узнал подлинное Истинное Имя демона, этот бонус к тестам W и Экзорцизма возрастает до +20 (на атаки и Избегание не распространяется).",
      "tier": 2,
      "requirement": "Forbidden Lore (Daemons)+20",
      "aptitudes": [
        "int",
        "knowledge"
      ],
      "god": "Прозрение",
      "specialization": "",
      "book": "throne",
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
      "benefit": "Стрелковые и огнемётные атаки персонажа по еретикам и мутантам наносят +1 к урону (не чаще одного раза на цель за атаку при очередях). Если он сжигает такую цель заживо огнём или огнемётом, её союзники в радиусе 10 м, видящие гибель товарища, проходят тест против Страха (1).",
      "tier": 2,
      "requirement": "Hatred (Еретики или Мутанты)",
      "aptitudes": [
        "bs",
        "offence"
      ],
      "god": "Доблесть",
      "specialization": "",
      "book": "throne",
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
      "benefit": "Давление на имперских гражданских и военных служащих с Inf ниже его на 20 и более проходит без теста (не заставляет нарушать священные обеты, совершать очевидное самоубийство или измену Трону). На Астартес, Кустодиев, Магосов Механикус и другие суверенные ветви власти (включая носителей Unbending Law) автоуспех не действует — вместо этого талант снимает штраф −20 за вмешательство в чужую вертикаль (глава I).",
      "tier": 3,
      "requirement": "Inf 40, Peer (Inquisition)",
      "aptitudes": [
        "fel",
        "social"
      ],
      "god": "Вера",
      "specialization": "",
      "book": "throne",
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
    "folder": "Командование и Комиссариат",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Подчинённые в Командном Присутствии получают +10 к тестам Морали (не складывается с Radiant Presence). Если комиссар показательно казнит или жёстко наказывает бегущего либо сломленного подчинённого (полевой казнью или выстрелом), остальные подчинённые в Командном Присутствии получают дополнительно +10 к Морали (итого +20) до конца боя.",
      "tier": 1,
      "requirement": "W 40, Intimidate",
      "aptitudes": [
        "wp",
        "social"
      ],
      "god": "Стойкость",
      "specialization": "",
      "book": "throne",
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
    "folder": "Командование и Комиссариат",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Подчинённые в Командном Присутствии персонажа проходят тест выхода из Подавления (корбук, стр. 36) в начале своего Хода вместо конца; при успехе они действуют в этот Ход без штрафов Подавления.",
      "tier": 2,
      "requirement": "Iron Discipline",
      "aptitudes": [
        "fel",
        "social"
      ],
      "god": "Стойкость",
      "specialization": "",
      "book": "throne",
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
    "folder": "Командование и Комиссариат",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Пока персонаж жив, боеспособен и находится в поле зрения, его подчинённые автоматически проходят тесты «Сломленного Отряда» (корбук, стр. 52) и не впадают в панику от Горения или Удушья.",
      "tier": 2,
      "requirement": "W 40, Command",
      "aptitudes": [
        "wp",
        "social"
      ],
      "god": "Стойкость",
      "specialization": "",
      "book": "throne",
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
    "folder": "Командование и Комиссариат",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Раз за сессию за 1 минуту речи перед боем персонаж проходит тест Command (F)+0 или Charm (F)+0. При успехе до ½ F.b (округление вверх, но не больше числа Успехов) слышавших союзников получают +1 временное Очко Судьбы до конца боя — его можно потратить только на «Переброс», «Усиление» или «Второе Дыхание» (не на Чудеса Веры и не на Таланты). С другими временными Очками Судьбы не складывается.",
      "tier": 3,
      "requirement": "F 45, Inf 30, Charm+20 или Command+20",
      "aptitudes": [
        "fel",
        "social"
      ],
      "god": "Чистота",
      "specialization": "",
      "book": "throne",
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
    "folder": "Командование и Комиссариат",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Имя персонажа знают на фронтах и в штабах. Он получает +20 к тестам Влияния (Inf) для Давления на военных и для Реквизиции в армейских и флотских структурах (Inf.b при этом не растёт), а раз за сессию может перебросить проваленный тест Command или Морали на глазах у подчинённых.",
      "tier": 3,
      "requirement": "Inf 35",
      "aptitudes": [
        "fel",
        "social"
      ],
      "god": "Вера",
      "specialization": "",
      "book": "throne",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Trench Bomber / Окопный Бомбардир",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Полк",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "+10 к броскам попадания метательными гранатами; дальность броска гранат увеличивается на +S.b метров (совместим с Талантом Grenadier, корбук, стр. 82).",
      "tier": 1,
      "requirement": "BS 30",
      "aptitudes": [
        "bs",
        "finesse"
      ],
      "god": "Доблесть",
      "specialization": "",
      "book": "throne",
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
      "benefit": "Когда по персонажу объявляют стрелковую атаку (до броска попадания) или Стрельбу на Подавление, он может потратить Реакцию (без теста Dodge), чтобы немедленно залечь на месте или сместиться на расстояние до ½ SPD в ближайшее укрытие. Тесты Подавления в укрытии получают +20.",
      "tier": 1,
      "requirement": "A 30",
      "aptitudes": [
        "ag",
        "defence"
      ],
      "god": "Стойкость",
      "specialization": "",
      "book": "throne",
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
      "benefit": "При отдаче Команд по воксу лимит Успехов от Риска 1 (корбук, стр. 51) повышается с 3 до 5 (как при Риске 2), а радиопомехи и глушение налагают на 10 меньший штраф на тесты Command и передачу приказов.",
      "tier": 1,
      "requirement": "Command или Tech-Use",
      "aptitudes": [
        "int",
        "social"
      ],
      "god": "Прозрение",
      "specialization": "",
      "book": "throne",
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
      "benefit": "Если в этом Раунде по той же цели уже вели огонь из лазерного оружия не менее 2 союзников (или союзная Орда пехоты с лазганами), персонаж получает +10 к BS и +1 дополнительное попадание при успешной стрельбе очередью из лазгана или хотшот-лазгана (в пределах максимального RoF оружия; при одиночном выстреле — +1 к урону).",
      "tier": 2,
      "requirement": "Weapon Training (Las)",
      "aptitudes": [
        "bs",
        "offence"
      ],
      "god": "Чистота",
      "specialization": "",
      "book": "throne",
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
      "benefit": "Раз за бой за полное действие и успешный тест Command (F)+0 (как Детальная Команда) командир отдаёт приказ отряду из 3+ подчинённых (или союзной Орде пехоты), вооружённых нетяжёлым оружием класса Las или Solid Projectile (без свойств Blast и Spray): в этот Раунд каждый участник увеличивает наибольший RoF своей следующей очереди на +1 (оружие с режимом S/–/– получает S/2/–; атака Орды наносит +1 дополнительное попадание).",
      "tier": 2,
      "requirement": "Command+10",
      "aptitudes": [
        "bs",
        "social"
      ],
      "god": "Доблесть",
      "specialization": "",
      "book": "throne",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Veteran’s Instincts / Чутьё Ветерана",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Полк",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Если персонажа застают Врасплох (корбук, стр. 32), пока он бодрствует, он проходит тест Awareness (P)+10: при успехе он не считается застигнутым Врасплох и действует в первый Раунд обычным образом (если у него также есть Rapid Reaction — успех автоматический).",
      "tier": 2,
      "requirement": "P 40, Awareness+10",
      "aptitudes": [
        "per",
        "fieldcraft"
      ],
      "god": "Прозрение",
      "specialization": "",
      "book": "throne",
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
      "benefit": "Персонаж получает Weapon Training для двух недостающих стандартных групп оружия Гвардии на выбор (Las, Solid Projectile, Primary, Bolt, Flame, Launcher; если все шесть уже изучены, он получает +5 к BS при стрельбе из оружия этих групп на средней и дальней дистанции). Раз за бой он может перезарядить нетяжёлое оружие с временем перезарядки Rld 1–2 свободным действием либо сократить перезарядку более тяжёлого оружия на 2 шага.",
      "tier": 3,
      "requirement": "BS 40, Inf 25",
      "aptitudes": [
        "bs",
        "general"
      ],
      "god": "Чистота",
      "specialization": "",
      "book": "throne",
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
      "benefit": "При стрельбе из нетяжёлого болтерного оружия (болтера, болт-пистолета или штурмболтера) одиночный выстрел получает +1 к Pen, а Короткая Очередь — +5 к тесту BS (+10 к BS, если персонаж прицелился или не двигался в этот Ход).",
      "tier": 1,
      "requirement": "BS 35, Weapon Training (Bolt)",
      "aptitudes": [
        "bs",
        "finesse"
      ],
      "god": "Чистота",
      "specialization": "",
      "book": "throne",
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
      "benefit": "Псайкер, получивший непоглощённый урон от огнемёта персонажа, проходит тест W+0: при провале он немедленно теряет все поддерживаемые психосилы и не может манифестировать новые до конца своего следующего Хода.",
      "tier": 2,
      "requirement": "Weapon Training (Flame), Hatred (Псайкеры или Ведьмы)",
      "aptitudes": [
        "general",
        "offence"
      ],
      "god": "Доблесть",
      "specialization": "",
      "book": "throne",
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
      "benefit": "Раз в Ход персонаж может свободным действием сменить в руках одно нетяжёлое оружие из Святой Троицы (болтер, огнемёт или мельту) на другое из этой тройки (тяжёлое оружие вроде мультимельты или тяжёлого огнемёта меняется обычным действием). Если в одном бою персонаж нанёс успешные атаки по враждебным целям всеми тремя типами оружия, он раз за сессию восстанавливает 1 потраченное Очко Судьбы (не выше максимума).",
      "tier": 2,
      "requirement": "Weapon Training (Bolt, Flame, Melta)",
      "aptitudes": [
        "bs",
        "general"
      ],
      "god": "Чистота",
      "specialization": "",
      "book": "throne",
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
      "benefit": "Раз за сессию может сотворить изученное Чудо Веры I или II Круга (глава VI), не тратя Очка Веры или Очка Судьбы (входит в общий предел не более 1 бесплатного Чуда на персонажа за сцену, глава VI).",
      "tier": 2,
      "requirement": "True Faith",
      "aptitudes": [
        "wp",
        "psyker"
      ],
      "god": "Вера",
      "specialization": "",
      "book": "throne",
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
      "benefit": "Раз за бой за полудействие (или Реакцию в момент провала союзником теста Морали) и трату 1 Очка Судьбы все Сёстры и согласные союзники в пределах слышимости (F.b × 5 м) немедленно выходят из Шока, Подавления, состояния Сломленного Отряда (корбук, стр. 52) и паники от Горения, а до конца следующего Раунда получают +20 к тестам Морали и Страха и игнорируют штрафы от 1 уровня Усталости.",
      "tier": 3,
      "requirement": "Inf 30",
      "aptitudes": [
        "wp",
        "social"
      ],
      "god": "Стойкость",
      "specialization": "",
      "book": "throne",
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
      "benefit": "Персонаж невосприимчив к Страху несверхъестественной природы (действует и в бою против обычных и ксеносских угроз без связи с Варпом). Оказавшись в состоянии Сломленного Отряда (корбук, стр. 52) или в панике от Горения, в начале своего следующего Хода он автоматически приходит в себя без теста (на Подавление и Шок это не распространяется).",
      "tier": 1,
      "requirement": "Раса Астартес, W 35",
      "aptitudes": [
        "wp",
        "defence"
      ],
      "god": "Стойкость",
      "specialization": "",
      "book": "throne",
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
      "benefit": "Отряд под командой персонажа можно разделить на две боевые группы: командир назначает во второй группе заместителя и может одновременно поддерживать для каждой половины свой отдельный эффект Командного Присутствия (корбук, стр. 52) даже вне прямой видимости при наличии вокс-связи.",
      "tier": 1,
      "requirement": "Раса Астартес, Command",
      "aptitudes": [
        "int",
        "social"
      ],
      "god": "Прозрение",
      "specialization": "",
      "book": "throne",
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
      "benefit": "Персонаж может пользоваться Доктринами Кодекса (архетип Тактический Десантник, глава II) с бонусом +5 вместо +10 (не складывается с Трейтом Доктрины Кодекса; Тактический Десантник вместо +5 получает право раз за бой сменить Доктрину свободным действием без траты Очка Судьбы).",
      "tier": 2,
      "requirement": "Раса Астартес, Scholastic Lore (Tactica Imperialis)",
      "aptitudes": [
        "int",
        "social"
      ],
      "god": "Чистота",
      "specialization": "",
      "book": "throne",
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
      "benefit": "В первый Раунд, когда персонаж вступает в ближний бой с Натиска (не чаще 1 раза за бой против каждой цели), он может потратить 1 Реакцию, чтобы после основной атаки Натиска провести ещё одну Обычную Рукопашную Атаку со штрафом −10 (не комбинируется в том же Ходу с Furious Assault, Swift Attack или Lightning Attack).",
      "tier": 2,
      "requirement": "Раса Астартес, WS 40",
      "aptitudes": [
        "ws",
        "offence"
      ],
      "god": "Доблесть",
      "specialization": "",
      "book": "throne",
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
      "benefit": "Лично убив врага (уровень угрозы не ниже рядового; снятие 1 Магнитуды Орды не считается — только уничтожение Орды), до конца своего следующего Хода получает +1 к SPD и +10 к следующей проверке Натиска или Intimidate (при нескольких убийствах в одном Ходу бонус не складывается).",
      "tier": 2,
      "requirement": "Раса Астартес, A 40",
      "aptitudes": [
        "ag",
        "offence"
      ],
      "god": "Доблесть",
      "specialization": "",
      "book": "throne",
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
      "benefit": "Персонаж выбирает 1 Навык и 1 Талант (кроме Psy Rating, Mastery, Beyond Human и Minion of Chaos) — они навсегда становятся для него дружественными, как по Культуре Ордена (без возврата уже потраченного ранее опыта).",
      "tier": 2,
      "requirement": "Inf 35, Раса Астартес",
      "aptitudes": [
        "fel",
        "general"
      ],
      "god": "Чистота",
      "specialization": "",
      "book": "throne",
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
      "benefit": "Перед боем (или в свой первый Ход, заметив врага) выбирает одну конкретную цель на весь бой (сменить её нельзя): против неё 1 раз в Раунд может перебросить проваленный бросок попадания (WS или BS; правило одного переброса на тест сохраняется).",
      "tier": 3,
      "requirement": "Раса Астартес, W 40",
      "aptitudes": [
        "ws",
        "offence"
      ],
      "god": "Доблесть",
      "specialization": "",
      "book": "throne",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Veteran of Two Eras / Ветеран Двух Эпох",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Доктрины Кодекса",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Чёрный Панцирь космодесантника и интерфейсы его доспеха выверены под древние и новые стандарты. Персонаж может носить любую обычную силовую броню помимо Mk X (Mk I–VIII) без доводки как от мутации (на Терминаторскую броню и Экзо-Костюмы ограничение Примарис не распространяется), сохраняет все Таланты брони, полученные до перехода Рубикона, и получает +10 к тестам Charm и Command при общении с братьями-Перворождёнными.",
      "tier": 1,
      "requirement": "Субраса Примарис",
      "aptitudes": [
        "t",
        "tech"
      ],
      "god": "Чистота",
      "specialization": "",
      "book": "throne",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Second Birth / Второе Рождение",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Доктрины Кодекса",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Велизариево Горнило стабилизировано и выдерживает повторный цикл регенеративного выброса. Персонаж может активировать Велизариево Горнило 2 раза за миссию вместо 1. После завершения второго срабатывания перегруженный орган вызывает термическое истощение: персонаж получает 2 уровня Усталости и проходит тест T+0, иначе теряет 1d5 непоглощаемых Ран.",
      "tier": 2,
      "requirement": "Субраса Примарис",
      "aptitudes": [
        "t",
        "defence"
      ],
      "god": "Стойкость",
      "specialization": "",
      "book": "throne",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Magnificat Surge / Разгон Магнификата",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Доктрины Кодекса",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Раз за бой свободным действием персонаж форсирует гормональный контур Магнификата: до конца своего следующего Хода он получает +1 к Unnatural Strength и +2 к Скорости (SPD). По окончании эффекта на него накладывается 1 уровень Усталости.",
      "tier": 2,
      "requirement": "Субраса Примарис, T 50",
      "aptitudes": [
        "s",
        "offence"
      ],
      "god": "Доблесть",
      "specialization": "",
      "book": "throne",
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
      "benefit": "Персонаж становится Связанным псайкером (если ранее был Несвязанным), получает −10 к броскам по таблице Феноменов в Обычном режиме (в Усиленном режиме бонус не действует; от Порчи за Варп-Шок талант не защищает) и доступ к Пути Силы «Литании Санкционирования» (глава V).",
      "tier": 2,
      "requirement": "Psyker, W 40, санкционирование Схоластикой Псайкана (глава V)",
      "aptitudes": [
        "wp",
        "psyker"
      ],
      "god": "Стойкость",
      "specialization": "",
      "book": "throne",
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
      "benefit": "Может совершать действие Пси-Капюшон (корбук, стр. 290) без Психического Капюшона со штрафом −10 и на уменьшенной дистанции W.b × 5 м. Бонусы от Таланта Psychic Hood Training без надетого Психического Капюшона не применяются.",
      "tier": 2,
      "requirement": "W 40, PR 2",
      "aptitudes": [
        "wp",
        "psyker"
      ],
      "god": "Вера",
      "specialization": "",
      "book": "throne",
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
      "benefit": "При ношении Психического Капюшона (корбук, стр. 246) персонаж получает +10 к тестам действия Пси-Капюшон (корбук, стр. 290; суммарный бонус от качества капюшона, снятого шлема и талантов не превышает +20), а максимальная дистанция подавления вражеских психосил увеличивается на +бPR × 5 м сверх базовых W × 1 м.",
      "tier": 2,
      "requirement": "PR 2, Psyniscience+10",
      "aptitudes": [
        "wp",
        "tech"
      ],
      "god": "Прозрение",
      "specialization": "",
      "book": "throne",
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
      "benefit": "В Пути Силы «Психический Хор» (корбук, стр. 291) персонаж засчитывается за двух хористов. При распределении урона от Прорыва в Хоре Империума (глава V) он, однако, считается одним участником.",
      "tier": 2,
      "requirement": "Soul-Bound",
      "aptitudes": [
        "wp",
        "psyker"
      ],
      "god": "Прозрение",
      "specialization": "",
      "book": "throne",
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
      "benefit": "Броски персонажа по таблице Прорывов уменьшаются на 10. Раз за сцену, когда происходит Прорыв, он может принять 1 уровень Усталости, чтобы уменьшить этот конкретный бросок на 15 вместо 10.",
      "tier": 3,
      "requirement": "W 50, PR 3, Sanctioned Discipline",
      "aptitudes": [
        "wp",
        "defence"
      ],
      "god": "Вера",
      "specialization": "",
      "book": "throne",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Emperor’s Radiance / Сияние Императора",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Санкционированная Псайкана",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Пока Cor ≤ 20, атакующие психосилы персонажа против демонов и одержимых получают свойство Sanctified и наносят +эPR урона (для сил с множественными попаданиями вроде Психического Обстрела или Психического Шторма бонус урона применяется только к первому попаданию по каждой цели).",
      "tier": 3,
      "requirement": "PR 4, True Faith",
      "aptitudes": [
        "wp",
        "psyker"
      ],
      "god": "Вера",
      "specialization": "",
      "book": "throne",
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
      "benefit": "Персонаж может обмениваться Инфоречью с машинами, сервиторами и носителями MIU или вокс-имплантов в пределах I.b × 5 м даже в Когнитивных Пустошах без траты Когниции на генерацию Ноосферы (доступа к Техночудесам в Пустошах это не даёт). Вражеские тесты Ноосферного Сканирования и Техночудес Ноотеургии и Аниматеургии против него и его Инфограждённого снаряжения (корбук, стр. 368) получают −10.",
      "tier": 1,
      "requirement": "Tech-Use+10",
      "aptitudes": [
        "int",
        "tech"
      ],
      "god": "Прозрение",
      "specialization": "",
      "book": "throne",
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
      "benefit": "Десять минут работы и тест Tech-Use+0: одно оружие (+5 к тестам на применение) или один комплект брони (+1 AP в одной выбранной зоне тела) сохраняют калибровку до конца следующего боя. Персонаж может одновременно поддерживать калибровку не более одного предмета (как Blessing of Steel, корбук, стр. 104); эффекты Rite of Calibration и Blessing of Steel на одном предмете не складываются.",
      "tier": 1,
      "requirement": "Tech-Use",
      "aptitudes": [
        "int",
        "finesse"
      ],
      "god": "Чистота",
      "specialization": "",
      "book": "throne",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Binary Cant / Бинарный Кант",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Механикус",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Активируется полудействием. Литания на бинарном канте позволяет союзникам из Адептус Механикус и сервиторам в пределах слышимости (W.b × 5 м или в Командном Присутствии, если оно активно) получить +10 к тестам против Страха и Подавления до конца Раунда.",
      "tier": 1,
      "requirement": "Импланты Механикум, Linguistics (Binary Cant)",
      "aptitudes": [
        "wp",
        "social"
      ],
      "god": "Вера",
      "specialization": "",
      "book": "throne",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Machine Spirit’s Favour / Благоволение Машинного Духа",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Механикус",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Раз за бой за Реакцию сразу после Клина, Перегрева (Overheats) или Перегрузки силового щита персонаж проходит тест Tech-Use+0: при успехе негативный эффект отменяется; при провале снаряжение чинится обычным порядком.",
      "tier": 2,
      "requirement": "Tech-Use+20",
      "aptitudes": [
        "wp",
        "tech"
      ],
      "god": "Вера",
      "specialization": "",
      "book": "throne",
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
      "benefit": "За полудействие (не чаще раза в 2 Хода) персонаж получает +2 к SPD и +10 к тестам S (не увеличивает S.b в уроне) до конца следующего Хода, после чего получает 1 уровень Усталости (техножрец может потратить 1 заряд Катушки Потенции вместо Усталости).",
      "tier": 2,
      "requirement": "Силовая броня, Импланты Механикум, Латы Скитарии или бионические ноги",
      "aptitudes": [
        "s",
        "tech"
      ],
      "god": "Доблесть",
      "specialization": "",
      "book": "throne",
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
      "benefit": "За полное действие в базовом контакте и тест Tech-Use+0 в бою (или за 1 минуту без теста вне боя) обряд над одной машиной (либо носителем силовой брони или Трейта Machine) снижает действующую на цель интенсивность Haywire (корбук, стр. 167) на 4 (снимая отключение при снижении до 2 и ниже; выгорание на результатах 9–10 обряд не чинит). До конца сцены интенсивность любого следующего эффекта Haywire на цель снижается на 2, а защита от техно-саботажа и Скрапкода получает +20.",
      "tier": 2,
      "requirement": "Tech-Use, Common Lore (Tech)+10",
      "aptitudes": [
        "wp",
        "tech"
      ],
      "god": "Стойкость",
      "specialization": "",
      "book": "throne",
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
      "benefit": "Раз за сцену за полное действие в базовом контакте и тест Tech-Use+0 персонаж восстанавливает 1d5+I.b пунктов Структуры повреждённой технике или предмету (либо 1d5+I.b Ран существу с Трейтом Machine без живой органики — автоматону или сервитору) либо снимает один временный сбой или перегрузку энергетической системы. На обычных живых существ не действует.",
      "tier": 3,
      "requirement": "Tech-Use+30, Forbidden Lore (Archeotech)+10",
      "aptitudes": [
        "int",
        "tech"
      ],
      "god": "Прозрение",
      "specialization": "",
      "book": "throne",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "initMod": 0,
        "fearRating": 0
      }
    }
  },
  {
    "name": "Omnissiah’s Vengeance / Месть Омниссии",
    "type": "talent",
    "img": "icons/svg/upgrade.svg",
    "folderParent": "Империум",
    "folder": "Механикус",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Раз за Раунд при попадании по транспорту, автоматону, существу с Трейтом Machine или цели в силовой броне атака получает +I.b к Pen (максимум +6) и наносит +1d5 E(El) урона. Против обычной органики без силовой брони и Трейта Machine не действует.",
      "tier": 3,
      "requirement": "Weapon Training (Las, Melta, Plasma или Shock) либо Exotic Weapon Training (любое оружие Механикум)",
      "aptitudes": [
        "bs",
        "offence"
      ],
      "god": "Доблесть",
      "specialization": "",
      "book": "throne",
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
      "benefit": "+10 к Intimidate и Interrogate против тех, на кого выписан Ордер (глава VIII). Суммарный бонус от этого таланта и Трейта Арбитра «Длань Закона» на один тест не превышает +20, но при успехе персонаж получает +1 дополнительный Успех.",
      "tier": 1,
      "requirement": "Нет",
      "aptitudes": [
        "wp",
        "social"
      ],
      "god": "Доблесть",
      "specialization": "",
      "book": "throne",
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
      "benefit": "Если в пределах 2 м стоит союзник со щитом, Парирование щитом получает +10 (бонус не суммируется при наличии нескольких союзников со щитами рядом).",
      "tier": 1,
      "requirement": "Parry",
      "aptitudes": [
        "t",
        "defence"
      ],
      "god": "Стойкость",
      "specialization": "",
      "book": "throne",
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
      "benefit": "Тесты Стойкости против свойства Shocking рукопашного шокового оружия и шоковых щитов персонажа (не распространяется на гранаты и дистанционные эффекты) получают штраф −10.",
      "tier": 1,
      "requirement": "WS 35, Weapon Training (Shock)",
      "aptitudes": [
        "ws",
        "finesse"
      ],
      "god": "Чистота",
      "specialization": "",
      "book": "throne",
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
      "benefit": "+10 к Inquiry при работе через осведомителей и архивы Арбитрес. Кроме того, персонаж пользуется своим бонусом Участка (+10 к Реквизиции, глава VIII) в участках Адептус Арбитрес любого имперского мира (с бонусом родного участка и Значка Арбитра не складывается сверх +20).",
      "tier": 1,
      "requirement": "Нет",
      "aptitudes": [
        "fel",
        "social"
      ],
      "god": "Прозрение",
      "specialization": "",
      "book": "throne",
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
      "benefit": "Имея наручники в свободной руке (или достав их с Quick Draw), полудействием сковывает Беспомощную, Оглушённую или схваченную цель Размером не выше своего, без Силовой или Терминаторской брони и с S.b не выше, чем у Арбитра: против Беспомощной цели или цели с меньшим S.b — без теста, против прочих схваченных или оглушённых целей даёт +20 на тест Пересилить вместо автоуспеха.",
      "tier": 2,
      "requirement": "Takedown",
      "aptitudes": [
        "ws",
        "offence"
      ],
      "god": "Доблесть",
      "specialization": "",
      "book": "throne",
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
      "benefit": "Патроны Ампутатор (корбук, стр. 204) в его дробовике получают ещё +1 Pen (итого +3 Pen). Раз в Ход свободным действием может либо переключиться между заряженными типами патронов в двухствольном или подствольном дробовике (как Revolver, корбук, стр. 168), либо дослать 1 спецпатрон с патронташа в патронник (как Chamber In, корбук, стр. 79), не перезаряжая весь магазин.",
      "tier": 2,
      "requirement": "Weapon Training (Solid Projectile)",
      "aptitudes": [
        "bs",
        "finesse"
      ],
      "god": "Чистота",
      "specialization": "",
      "book": "throne",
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
      "benefit": "Персонаж, обладающий полномочиями выписывать Ордер (глава VIII), оформляет его за 10 минут вместо часа; рядовой Арбитр с этим талантом способен подготовить безупречный проект Ордера для немедленной подписи Проктора, Судьи или Маршала. Ссылаясь на конкретные статьи Лекс Империалис, персонаж получает +10 к Давлению (суммарный бонус от Ордера, Значка и этого таланта не превышает +20).",
      "tier": 2,
      "requirement": "Scholastic Lore (Judgement)+20",
      "aptitudes": [
        "int",
        "knowledge"
      ],
      "god": "Прозрение",
      "specialization": "",
      "book": "throne",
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
      "benefit": "Против официальных фигурантов дела, по которому выписан Ордер (глава VIII), персонаж обладает иммунитетом к подкупу и получает +20 к сопротивлению Давлению, Charm, Deceive и Intimidate. Давление чужих вертикалей власти он может оспаривать встречным тестом W вместо Inf (прямую субординацию Лорда-Маршала и Инквизитора Ордоса с более высоким Inf это не отменяет). Раз за сцену перебрасывает проваленный тест W против социального или ментального давления.",
      "tier": 3,
      "requirement": "Inf 30, W 40",
      "aptitudes": [
        "wp",
        "defence"
      ],
      "god": "Стойкость",
      "specialization": "",
      "book": "throne",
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
    "name": "Blessed / Благословенный Троном",
    "type": "trait",
    "img": "icons/svg/aura.svg",
    "folder": "Империум",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "+1 к максимуму единого пула Очков Судьбы (не добавляет Очков Веры; глава I). Персонаж не может стать жертвой Одержимости (Possession, корбук, стр. 109) и ритуалов вселения демона (корбук, стр. 394), пока его Порча ниже 40.",
      "source": "Книга Трона Revised, гл. IV",
      "book": "throne",
      "hasRating": false,
      "rating": 0,
      "hasRating2": false,
      "rating2": 0,
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "armourAll": 0,
        "fearRating": 0,
        "sizeMod": 0
      }
    }
  },
  {
    "name": "Pure Soul / Чистая Душа (X)",
    "type": "trait",
    "img": "icons/svg/aura.svg",
    "folder": "Империум",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Получаемая Порча (кроме Порчи от Провала и добровольного принятия Даров или Пактов Хаоса) уменьшается на X (до минимума 0). Для Порчи от Провала снижение работает на X до минимума 1.",
      "source": "Книга Трона Revised, гл. IV",
      "book": "throne",
      "hasRating": true,
      "rating": 1,
      "hasRating2": false,
      "rating2": 0,
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "armourAll": 0,
        "fearRating": 0,
        "sizeMod": 0
      }
    }
  },
  {
    "name": "Sanctified Flesh / Освящённая Плоть",
    "type": "trait",
    "img": "icons/svg/aura.svg",
    "folder": "Империум",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Естественное оружие и безоружные атаки персонажа получают свойство Sanctified. Демоны, вступающие с ним в телесный контакт (атакуя безоружно, когтями, укусом, рогами или удерживая в Борьбе, но не дистанционным Daemonic Armament), получают 1d5 непоглощаемого E урона со свойством Sanctified; при Борьбе этот урон наносится в начале каждого Хода контакта.",
      "source": "Книга Трона Revised, гл. IV",
      "book": "throne",
      "hasRating": false,
      "rating": 0,
      "hasRating2": false,
      "rating2": 0,
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "armourAll": 0,
        "fearRating": 0,
        "sizeMod": 0
      }
    }
  },
  {
    "name": "Zealot / Фанатик Веры",
    "type": "trait",
    "img": "icons/svg/aura.svg",
    "folder": "Империум",
    "system": {
      "description": "",
      "notes": "",
      "benefit": "Иммунитет к Запугиванию и Страху от еретиков и мутантов (но не Высших Демонов; не путать с Трейтом Fanatic, корбук, стр. 108). Не может отступать от врагов Императора без теста W+0, а от еретиков и мутантов — без теста W−20 либо прямого приказа командира или Мистрессы.",
      "source": "Книга Трона Revised, гл. IV",
      "book": "throne",
      "hasRating": false,
      "rating": 0,
      "hasRating2": false,
      "rating2": 0,
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "armourAll": 0,
        "fearRating": 0,
        "sizeMod": 0
      }
    }
  }
];

export const LOYALIST_PRAYERS_LIBRARY = [
  {
    "name": "Император Защищает",
    "type": "talent", "img": "icons/svg/book.svg", "folderParent": "Империум", "folder": "Молитвы Воодушевления",
    "system": {
      "description": "", "notes": "«Он стоит между нами и тьмой. Чего нам бояться?»",
      "benefit": "+10 к тестам Страха и Шока.\n\nПолное действие · Common Lore (Imperial Creed) (F или W)+0 · раз за сцену.",
      "tier": 1, "requirement": "Common Lore (Imperial Creed); 100 xp", "aptitudes": ["wp", "social"], "god": "Вера",
      "specialization": "Молитва Воодушевления", "effects": { "charBonusStat": "", "charBonusValue": 0, "initMod": 0, "fearRating": 0 }
    }
  },
  {
    "name": "Только Смерть Освобождает от Долга",
    "type": "talent", "img": "icons/svg/book.svg", "folderParent": "Империум", "folder": "Молитвы Воодушевления",
    "system": {
      "description": "", "notes": "«Пока ты дышишь, ты служишь. Поднимись!»",
      "benefit": "+10 к Морали и Подавлению. Раз за действие Молитвы союзник может встать из положения лёжа свободным действием.\n\nПолное действие · Common Lore (Imperial Creed) (F или W)+0 · раз за сцену.",
      "tier": 1, "requirement": "Common Lore (Imperial Creed); 100 xp", "aptitudes": ["wp", "social"], "god": "Вера",
      "specialization": "Молитва Воодушевления", "effects": { "charBonusStat": "", "charBonusValue": 0, "initMod": 0, "fearRating": 0 }
    }
  },
  {
    "name": "Гимн Крестового Похода",
    "type": "talent", "img": "icons/svg/book.svg", "folderParent": "Империум", "folder": "Молитвы Воодушевления",
    "system": {
      "description": "", "notes": "«Вперёд, и пусть наши шаги будут приговором!»",
      "benefit": "+10 к WS и +10 к тестам против Страха во время Натиска.\n\nПолное действие · Common Lore (Imperial Creed) (F или W)+0 · раз за сцену.",
      "tier": 1, "requirement": "Common Lore (Imperial Creed); 100 xp", "aptitudes": ["wp", "social"], "god": "Вера",
      "specialization": "Молитва Воодушевления", "effects": { "charBonusStat": "", "charBonusValue": 0, "initMod": 0, "fearRating": 0 }
    }
  },
  {
    "name": "Псалом Непоколебимых",
    "type": "talent", "img": "icons/svg/book.svg", "folderParent": "Империум", "folder": "Молитвы Воодушевления",
    "system": {
      "description": "", "notes": "«Мы не отступим. Здесь стена. Здесь Трон.»",
      "benefit": "+10 к Морали и Подавлению. Союзник, проваливший тест Подавления, получает +20 к тесту выхода из Подавления в конце этого же Хода (корбук, стр. 36). Если Молитве осталось длиться 2+ Раунда, читающий может сократить её оставшийся срок на 1 Раунд, чтобы один союзник немедленно проигнорировал проваленный тест Подавления.\n\nПолное действие · Common Lore (Imperial Creed) (F или W)+0 · раз за сцену.",
      "tier": 1, "requirement": "Common Lore (Imperial Creed); 100 xp", "aptitudes": ["wp", "social"], "god": "Вера",
      "specialization": "Молитва Воодушевления", "effects": { "charBonusStat": "", "charBonusValue": 0, "initMod": 0, "fearRating": 0 }
    }
  },
  {
    "name": "Молитва Мученика",
    "type": "talent", "img": "icons/svg/book.svg", "folderParent": "Империум", "folder": "Молитвы Воодушевления",
    "system": {
      "description": "", "notes": "«Боль пройдёт. Имя останется.»",
      "benefit": "+10 к тестам T против Усталости, Оглушения, Ядов, Болезней и Кровотечения. Сами Раны не уменьшает.\n\nПолное действие · Common Lore (Imperial Creed) (F или W)+0 · раз за сцену.",
      "tier": 1, "requirement": "Common Lore (Imperial Creed); 100 xp", "aptitudes": ["wp", "social"], "god": "Вера",
      "specialization": "Молитва Воодушевления", "effects": { "charBonusStat": "", "charBonusValue": 0, "initMod": 0, "fearRating": 0 }
    }
  },
  {
    "name": "Наставление Воина",
    "type": "talent", "img": "icons/svg/book.svg", "folderParent": "Империум", "folder": "Молитвы Воодушевления",
    "system": {
      "description": "", "notes": "«Дыхание ровно. Прицел верен. Император судит итог.»",
      "benefit": "+10 к BS, если персонаж не двигался в этот Ход.\n\nПолное действие · Common Lore (Imperial Creed) (F или W)+0 · раз за сцену.",
      "tier": 1, "requirement": "Common Lore (Imperial Creed); 100 xp", "aptitudes": ["wp", "social"], "god": "Вера",
      "specialization": "Молитва Воодушевления", "effects": { "charBonusStat": "", "charBonusValue": 0, "initMod": 0, "fearRating": 0 }
    }
  },
  {
    "name": "Литания Ненависти",
    "type": "talent", "img": "icons/svg/book.svg", "folderParent": "Империум", "folder": "Молитвы Воодушевления",
    "system": {
      "description": "", "notes": "«Назови врага — и не дай ему пощады.»",
      "benefit": "При чтении называется один вид врагов или организация: +10 к WS и BS против них. Талант Canticle of Hate (глава IV) позволяет читать её полудействием.\n\nПолное действие · Common Lore (Imperial Creed) (F или W)+0 · раз за сцену.",
      "tier": 1, "requirement": "Common Lore (Imperial Creed); 100 xp", "aptitudes": ["wp", "social"], "god": "Вера",
      "specialization": "Молитва Воодушевления", "effects": { "charBonusStat": "", "charBonusValue": 0, "initMod": 0, "fearRating": 0 }
    }
  },
  {
    "name": "Плач Покаяния",
    "type": "talent", "img": "icons/svg/book.svg", "folderParent": "Империум", "folder": "Молитвы Воодушевления",
    "system": {
      "description": "", "notes": "«Мы ошибались. Теперь мы искупим.»",
      "benefit": "Союзники немедленно снимают состояние Сломленного Отряда (корбук, стр. 52), панику от Горения или один эффект Шока (но не Ментальное Расстройство), а до конца действия Молитвы получают +10 к тестам против Страха и Шока. Снятие эффекта срабатывает не чаще 1 раза за сцену на цель.\n\nПолное действие · Common Lore (Imperial Creed) (F или W)+0 · раз за сцену.",
      "tier": 1, "requirement": "Common Lore (Imperial Creed); 100 xp", "aptitudes": ["wp", "social"], "god": "Вера",
      "specialization": "Молитва Воодушевления", "effects": { "charBonusStat": "", "charBonusValue": 0, "initMod": 0, "fearRating": 0 }
    }
  },
  {
    "name": "Слово Пастыря",
    "type": "talent", "img": "icons/svg/book.svg", "folderParent": "Империум", "folder": "Молитвы Воодушевления",
    "system": {
      "description": "", "notes": "«Смотри на своих. Веди их. Они — твоя клятва.»",
      "benefit": "+10 к тестам Command; число союзников, затрагиваемых Командованием читающего и его следующей Молитвой, увеличивается на +2 (в том числе сверх предела F.b × 2), а радиус слышимости голоса для его Молитв растёт на +5 м.\n\nПолное действие · Common Lore (Imperial Creed) (F или W)+0 · раз за сцену.",
      "tier": 1, "requirement": "Common Lore (Imperial Creed); 100 xp", "aptitudes": ["wp", "social"], "god": "Вера",
      "specialization": "Молитва Воодушевления", "effects": { "charBonusStat": "", "charBonusValue": 0, "initMod": 0, "fearRating": 0 }
    }
  },
  {
    "name": "Молитва Странника",
    "type": "talent", "img": "icons/svg/book.svg", "folderParent": "Империум", "folder": "Молитвы Воодушевления",
    "system": {
      "description": "", "notes": "«Дорога испытывает тело, но не долг.»",
      "benefit": "+10 к Survival и тестам против Усталости от марша, жары, холода и лишений.\n\nПолное действие · Common Lore (Imperial Creed) (F или W)+0 · раз за сцену.",
      "tier": 1, "requirement": "Common Lore (Imperial Creed); 100 xp", "aptitudes": ["wp", "social"], "god": "Вера",
      "specialization": "Молитва Воодушевления", "effects": { "charBonusStat": "", "charBonusValue": 0, "initMod": 0, "fearRating": 0 }
    }
  },
  {
    "name": "Рука Милосердия",
    "type": "talent", "img": "icons/svg/book.svg", "folderParent": "Империум", "folder": "Молитвы Воодушевления",
    "system": {
      "description": "", "notes": "«Служи живым, чтобы они могли служить Ему.»",
      "benefit": "+10 к Medicae и +10 к тестам против Страха при виде раненых союзников. Инструменты и время лечения не заменяет.\n\nПолное действие · Common Lore (Imperial Creed) (F или W)+0 · раз за сцену.",
      "tier": 1, "requirement": "Common Lore (Imperial Creed); 100 xp", "aptitudes": ["wp", "social"], "god": "Вера",
      "specialization": "Молитва Воодушевления", "effects": { "charBonusStat": "", "charBonusValue": 0, "initMod": 0, "fearRating": 0 }
    }
  },
  {
    "name": "Катехизис Изгнания",
    "type": "talent", "img": "icons/svg/book.svg", "folderParent": "Империум", "folder": "Молитвы Воодушевления",
    "system": {
      "description": "", "notes": "«Нечистый, ты не имеешь здесь власти!»",
      "benefit": "+10 к следующему тесту Ритуала Экзорцизма, начатому до конца действия Молитвы (входит в общий потолок внешних бонусов Экзорцизма +30). Само чтение ритуалом не считается.\n\nПолное действие · Common Lore (Imperial Creed) (F или W)+0 · раз за сцену.",
      "tier": 1, "requirement": "Common Lore (Imperial Creed); 100 xp", "aptitudes": ["wp", "social"], "god": "Вера",
      "specialization": "Молитва Воодушевления", "effects": { "charBonusStat": "", "charBonusValue": 0, "initMod": 0, "fearRating": 0 }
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
    "text": "Common Lore (Tech)+10, Tech-Use. Linguistics (Binary Cant) понимает, но не говорит (без Имплантов Механикум). +10 к Реквизиции у Адептус Механикус.",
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
    "feature": "Пустотная Выучка",
    "text": "Navigation (Stellar) или Operate (Voidship). В невесомости и микрогравитации использует I вместо A и получает Преимущество. Если архетип даёт Трейт «Хозяин Палуб» (Пустотник), дополнительно +10 к Navigation (Stellar) или Operate (Voidship). −5 к социальным тестам с «планетниками» (он им непривычен).",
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
    "text": "Просыпается порок Геносемени. XII: при виде крови тест W+0, иначе Ярость. XIV: тест T+0, иначе тяжёлая болезнь (корбук, стр. 470) до конца сессии (если иммунен к обычным болезням — считается варповой и тест с +10). III: Гиперчувствительность — −10 к тестам, кроме Awareness, до конца сессии. XV: плоть течёт — тест T+0, иначе временная мутация до конца сессии."
  },
  {
    "from": 10,
    "to": 10,
    "name": "Клеймо",
    "text": "Бог пытается поставить метку. Тест W−20, при провале персонаж получает Метку Бога-хозяина и 2d10 Порчи. Метку снимает только Экзорцизм с тестом −30."
  }
];

export const GOD_CLAIM_TEXT = "**Печать Генокода.** Персонаж начинает игру с 1d10 Порчи.\n\n**Притязание (0-10).** Насколько крепко Бог держит персонажа. Стартовое значение — 1d5.\n\n**Притязание растёт на +1, когда персонаж:**\n- получает Порчу;\n- впадает в Ярость (XII), заражается болезнью (XIV), предаётся излишеству (III) или манифестирует психосилу с Феноменом (XV);\n- совершает Прегрешение, если его Добродетель — отражение Бога-хозяина: Доблесть для XII, Стойкость для XIV, Чистота для III, Прозрение для XV.\n\nВстреча с демоном или артефактом Бога-хозяина даёт +2.\n\n**Притязание падает:**\n- на 1d5 (+1 с Exorcist) — за полноценный ритуал Изгнания (5 мин, W−20) или Очищающего Экзорцизма (1 ч, Scholastic Lore (Imperial Creed/Occult)) не чаще 1 раза в месяц на персонажа;\n- на 1 — раз в месяц за исповедь у Капеллана или проповедника с тестом W+0.\n\n**Испытание.** В начале каждой сессии ГМ бросает 1d10. Если результат не больше Притязания (+2 при Знаке «Голос» Cor 60+ без двойного броска), Бог напоминает о себе — бросок по таблице «Тирания Бога».\n\n**Падение.** Достигнув 100 Порчи, персонаж падает сразу к Богу-хозяину: становится Хаоситом с Покровительством этого Бога и получает его Метку.";

export const LOYAL_MINDSETS = {
  "Пуританин": "Врага надо уничтожать, а не изучать. Пуританин получает +10 к тестам против Порчи и против Страха, вызванного демонами. Forbidden Lore (Daemons, Warp, Heresy) для него всегда враждебны; запретные психошколы недоступны (кроме санкционированной Чистой Демонологии у Серых Рыцарей и уполномоченных Ордо Маллеус). Использование запретных артефактов или колдовства — Прегрешение независимо от Добродетели.",
  "Радикал": "Чтобы победить врага, надо понять его, а порой и использовать его оружие. Радикал не получает штрафов к Forbidden Lore и может изучать запретные психошколы (Колдовство и Тёмную Демонологию; Высшее Колдовство и школы Богов Хаоса недоступны всем лоялистам), а также пользоваться ксенотехом, демоническим оружием и запретными томами без Прегрешения. За каждую сцену использования демонического оружия или запретного тома он проходит тест W+0, при провале получая +1 Порчу от Провала (заменяет Прегрешение и суточную проверку); чистый ксенотех, не связанный с Варпом, Порчи не даёт. Пуритане относятся к радикалу с подозрением (−10 к социальным тестам, если знают о его методах)."
};

export const SORORITAS_ORDERS = [
  {
    "name": "Нашей Мученицы Леди",
    "friendly": "Fearless, Furious Assault",
    "feature": "Кровь Мучениц",
    "text": "Когда Сестра в пределах видимости гибнет или сама впервые за бой падает ниже ½ макс. Ран, получает +10 WS и BS до конца боя (до 2 раз за бой, макс. +20 WS/BS)."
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
    "text": "Стартовое цепное оружие (или первый Эвисцератор) получает +1 Качество (до Best.Q). В Ярости сохраняет только Парирование (как Battle Rage) и получает +1 к урону при Натиске."
  },
  {
    "name": "Священной Розы",
    "friendly": "Iron Discipline, Air of Authority",
    "feature": "Безмятежность",
    "text": "Союзники в Командном Присутствии (или в пределах W.b м, если Сестра не ведёт КП) получают +10 к тестам против Страха и Порчи (дополнительно к Ореолу Святости, если он есть)."
  },
  {
    "name": "Эбенового Кубка",
    "friendly": "Scholastic Lore (Imperial Creed), Total Recall",
    "feature": "Древнейший Орден",
    "text": "При одном и более Успехе её Литании и Молитвы (глава VI) дают +5 сверх обычного бонуса; их общий бонус не превышает +20. +10 к тестам Экзорцизма (в пределах потолка +30)."
  },
  {
    "name": "Доблестного Сердца",
    "friendly": "True Grit, Die Hard",
    "feature": "Покаянный Обет",
    "text": "Раз за бой (или раз за сцену вне боя — только W/T) может принять 1 непоглощаемую Рану, чтобы перебросить проваленный тест W, T или Избегания."
  }
];

export const GUARD_REGIMENTS = [
  {
    "name": "Кадия",
    "mods": { "bs": 3, "wp": 3, "fel": -3 },
    "modsText": "+3 BS, +3 W, −3 F",
    "friendly": "Hunker Down, Nerves of Steel",
    "feature": "Рождён у Врат",
    "text": "+10 к тестам против Страха демонов и Порчи у Ока Ужаса (замещает Происхождение).",
    "gear": "Lasgun (Best.Q, Kantrael), Magnoculars"
  },
  {
    "name": "Катачан",
    "mods": { "s": 3, "t": 3, "fel": -3 },
    "modsText": "+3 S, +3 T, −3 F",
    "friendly": "Survival, Takedown",
    "feature": "Смертельный Мир",
    "text": "+20 к Survival в джунглях; иммунитет к естественным ядам R0–1 и +10 T против прочих токсинов (замещает Происхождение).",
    "gear": "Клык Катачана (Knife Best.Q +Mono или Sword Good.Q +Mono), Chameleoline Cloak, Flak Vest"
  },
  {
    "name": "Криг",
    "mods": { "t": 3, "wp": 3, "fel": -3 },
    "modsText": "+3 T, +3 W, −3 F",
    "friendly": "Duty Above All, Die Hard",
    "feature": "Искупление Кровью",
    "text": "Автоматически проходит тесты Морали и Паники, ведущие к отступлению. −10 к Charm, Commerce и Inquiry вне полка (замещает Происхождение).",
    "gear": "Противогаз, Lasgun (Lucius), Шинель"
  },
  {
    "name": "Мордиан",
    "mods": { "wp": 3, "bs": 3, "ag": -3 },
    "modsText": "+3 W, +3 BS, −3 A",
    "friendly": "Iron Discipline, Combat Formation",
    "feature": "Железная Гвардия",
    "text": "+10 W против Подавления (и Подавление −10 врагу), пока стоит в строю 3+ союзников в пределах 3 м (замещает Происхождение).",
    "gear": "Парадная униформа как Full Flak (Good.Q)"
  },
  {
    "name": "Вальхалла",
    "mods": { "t": 3, "wp": 3, "per": -3 },
    "modsText": "+3 T, +3 W, −3 P",
    "friendly": "Tireless, Hardy",
    "feature": "Сыны Льда",
    "text": "Иммунитет к естественному холоду; +10 к тестам Морали и Страха в окружении (замещает Происхождение).",
    "gear": "Шинель (Flak Longcoat, утеплённая)"
  },
  {
    "name": "Талларн",
    "mods": { "ag": 3, "per": 3, "s": -3 },
    "modsText": "+3 A, +3 P, −3 S",
    "friendly": "Skilled Rider, Sprint",
    "feature": "Пустынные Рейдеры",
    "text": "+10 к Stealth и Survival в пустыне; +10 на первую атаку из засады / по Застигнутому Врасплох (замещает Происхождение).",
    "gear": "Плащ, тюрбан (Respirator)"
  },
  {
    "name": "Армагеддон",
    "mods": { "t": 3, "bs": 3, "int": -3 },
    "modsText": "+3 T, +3 BS, −3 I",
    "friendly": "Hardy, Hunker Down",
    "feature": "Стальной Легион",
    "text": "Механизированный полк: даёт Operate (Surface) (или +10, если уже изучен) (замещает Происхождение).",
    "gear": "Противогаз, шинель Стального Легиона"
  },
  {
    "name": "Востроя",
    "mods": { "bs": 3, "int": 3, "ag": -3 },
    "modsText": "+3 BS, +3 I, −3 A",
    "friendly": "Tech-Use, Lightning Reflexes",
    "feature": "Первенцы",
    "text": "Огнестрельное оружие полка стартует с +1 Качеством (+1 мод R2 для Штурмовика/Комиссара); −5 к Charm (вечный долг) (замещает Происхождение).",
    "gear": "Lasgun (Vostroya, Best.Q)"
  },
  {
    "name": "Танит (опционально)",
    "mods": { "ag": 3, "per": 3, "t": -3 },
    "modsText": "+3 A, +3 P, −3 T",
    "friendly": "Stealth, Survival",
    "feature": "Призраки",
    "text": "+10 к Stealth и Navigation (Surface) в лесу и руинах; игнорирует 1 ступень Трудного Ландшафта при скрытном перемещении (замещает Происхождение).",
    "gear": "Chameleoline Cloak, кинжал «Серебряная Смерть» (Knife Good.Q +Mono), Flak Vest"
  }
];

export const MINOR_ORDOS = [
  {
    "name": "Ордо Хронос",
    "friendly": "Commerce, Logic",
    "spec": "Счёт, учёт, налог, время",
    "text": "Commerce и Logic дружественны. +20 к поиску улик в документах и финансах. Раз за сессию — переброс любого теста Common/Scholastic/Forbidden Lore (1 переброс на тест).",
    "feature": "Счёт, учёт, налог, время"
  },
  {
    "name": "Ордо Сикариус",
    "friendly": "Scrutiny, Security",
    "spec": "Безопасность Инквизиции, внутренние враги",
    "text": "Scrutiny и Security дружественны. +10 к тестам против Deceive и маскировки. Вне Ордоса не доверяет никому: −10 к Charm.",
    "feature": "Безопасность Инквизиции, внутренние враги"
  },
  {
    "name": "Ордо Машинум",
    "friendly": "Tech-Use, Forbidden Lore (Archeotech)",
    "spec": "Надзор за Механикус, тех-ересь",
    "text": "Tech-Use и Forbidden Lore (Archeotech) дружественны. Даёт Hatred (Тёмные Механикум и тех-еретики). +10 к Давлению на Механикус; Аколиты и Дознаватели не получают штрафа −20 вне своей вертикали при работе с Механикус.",
    "feature": "Надзор за Механикус, тех-ересь"
  },
  {
    "name": "Ордо Сепультурум",
    "friendly": "Medicae, Forbidden Lore (Daemons)",
    "spec": "Нежить, чумные культы, Ходячие Мертвецы",
    "text": "Medicae и Forbidden Lore (Daemons) дружественны. Даёт Hatred (Чумные культы и нежить). Иммунитет к обычным болезням и +20 к тестам T против Варп-Болезней.",
    "feature": "Нежить, чумные культы, Ходячие Мертвецы"
  },
  {
    "name": "Ордо Милитум",
    "friendly": "Command, Scholastic Lore (Tactica Imperialis)",
    "spec": "Надзор за армией и флотом",
    "text": "Command и Scholastic Lore (Tactica Imperialis) дружественны. Аколиты и Дознаватели не получают штрафа −20 вне вертикали при Давлении на офицеров Гвардии и Флота; полноценный Инквизитор получает +10 к Command и Реквизиции в Гвардии и Флоте.",
    "feature": "Надзор за армией и флотом"
  }
];

