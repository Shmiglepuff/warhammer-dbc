// Liber Noctis — архетипы, слуги и Происхождения для мастера создания. СГЕНЕРИРОВАНО tools/build_nightlords_data.py.
export const NL_CHARGEN = {
 "archetypes": {
  "nl01": {
   "name": "Брат Когтя",
   "race": "astartes",
   "group": "Повелители Ночи — Архетипы Легиона",
   "legion": "VIII",
   "wounds": "15+1d5",
   "charBonus": {},
   "skills": "Awareness+10, Parry+10, Intimidate+10, Stealth+10, Interrogate, Linguistics (Nostraman)",
   "talents": "Bolter Drill или Hip Shooting, Swift Attack или Double Team, Takedown или Disarm",
   "gear": "L. Bolter, L. Bolt Pistol, L. Chainsword, L. Power Armour с символикой Легиона, Вокс-визгун (глава VII)",
   "trait": {
    "name": "Узы Когтя",
    "benefit": "Пока в Командном Присутствии есть другой брат его Когтя, персонаж получает +10 к атакам по цели, которую тот уже атаковал в этот Раунд. Гибель брата Когтя даёт ему Hatred к убийце до конца кампании."
   },
   "desc": "Коготь — отряд из пяти-десяти братьев, связанных кровью и ночами охоты. Брат Когтя — основа Легиона: он стреляет, режет и пугает с одинаковой холодной уверенностью.",
   "img": "p-claw.jpg",
   "source": "Liber Noctis, гл. III"
  },
  "nl02": {
   "name": "Ночной Раптор",
   "race": "astartes",
   "group": "Повелители Ночи — Архетипы Легиона",
   "legion": "VIII",
   "wounds": "15+1d5",
   "charBonus": {},
   "skills": "Acrobatics+10, Dodge+10, Intimidate+10, Operate (Aeronautica), Linguistics (Nostraman)",
   "talents": "Swift Attack, Berserk Charge, Hard Target или Leap Up, Furious Assault или Wallop",
   "gear": "L. Bolt Pistol, L. Chainsword или L. Lightning Claws (пара, до R3), L. Power Armour, Прыжковый Ранец «Ночной Крик» (глава VII)",
   "trait": {
    "name": "Падение из Тьмы",
    "benefit": "Натиск с прыжковым ранцем сверху вызывает у целей в 5 м тест Страха (1). Если цель не видела Раптора до атаки, она считается Застанутой Врасплох (корбук, стр. 32)."
   },
   "desc": "Рапторы падают из ночи на воющих прыжковых ранцах. Многие из них уже не совсем люди: варп меняет их кости и голос, и визг ранца становится их собственным криком.",
   "img": "p-raptor.jpg",
   "source": "Liber Noctis, гл. III"
  },
  "nl03": {
   "name": "Ночной Охотник",
   "race": "astartes",
   "group": "Повелители Ночи — Архетипы Легиона",
   "legion": "VIII",
   "wounds": "15+1d5",
   "charBonus": {},
   "skills": "Awareness+20, Stealth+20, Survival+10, Security, Scrutiny, Linguistics (Nostraman)",
   "talents": "Marksman, Deadeye Shot, Unremarkable или Hard Target, Blind Fighting или Catfall",
   "gear": "L. Stalker Bolter или Long-Las (Best.Q), L. Bolt Pistol, Astartes Combat Knife, L. Power Armour или Scout Carapace, Cameleoline Cloak, Auspex",
   "trait": {
    "name": "Список Обречённых",
    "benefit": "Перед боем Охотник называет до P.b целей. Его атаки по ним из укрытия или темноты получают +10 к попаданию и +2 Dmg. Убийство названной цели вызывает тест Шока у её подчинённых."
   },
   "desc": "Разведчик и снайпер Когтя. Он месяцами живёт в тенях чужого мира, изучает привычки жертв и выбирает, кто умрёт первым, чтобы остальные сломались.",
   "img": "p-hunter.jpg",
   "source": "Liber Noctis, гл. III"
  },
  "nl04": {
   "name": "Мучитель",
   "race": "astartes",
   "group": "Повелители Ночи — Архетипы Легиона",
   "legion": "VIII",
   "wounds": "15+1d5",
   "charBonus": {},
   "skills": "Interrogate+20, Intimidate+10, Medicae, Scrutiny+10, Forbidden Lore (любое), Linguistics (Nostraman)",
   "talents": "Cold Hearted, Frontline Medic, Disturbing Voice, Unshakeable Will",
   "gear": "L. Bolt Pistol, Neural Whip или L. Chainglaive, L. Power Armour, Пыточный Набор (глава VII), Вокс-визгун",
   "trait": {
    "name": "Голос Боли",
    "benefit": "Транслируя допрос пленника по воксу, Мучитель создаёт Ужас (глава IV): все враги на этой частоте проходят тест Страха (1). Успешный Допрос пленника даёт ГМ-подсказку о его отряде и +10 к Запугиванию его союзников до конца сцены."
   },
   "desc": "Палач и допросчик Когтя. Он знает, сколько боли выдерживает человек, а сколько — космодесантник, и превращает страдания пленников в оружие против их союзников.",
   "img": "p-torturer.jpg",
   "source": "Liber Noctis, гл. III"
  },
  "nl05": {
   "name": "Палубный Серв",
   "race": "human",
   "group": "Повелители Ночи — Слуги Легиона",
   "wounds": "9+1d5",
   "charBonus": {
    "t": 5,
    "ag": 2
   },
   "skills": "Survival+10, Stealth+10, Tech-Use, Security, Operate (Voidship), Athletics, Common Lore (Tech), Trade (Voidfarer)",
   "talents": "Jaded, Light Sleeper, Catfall или Resistance (Cold), Weapon Training (Primary, SP)",
   "gear": "Combat Knife, Autopistol, Full Flak Armour, Combi-Tool, фонарь с красным светофильтром",
   "trait": {
    "name": "Знаток Палуб",
    "benefit": "На корабле Легиона серв никогда не теряется и не бывает Застанут Врасплох во тьме. Раз за сессию за Очко Бесчестия он находит проход, тайник или шахту, которые ведут туда, куда нужно, — даже если на схемах их нет."
   },
   "desc": "Рождённый во тьме нижних палуб, он знает корабль лучше машинного духа: каждый вентиляционный короб, каждый мёртвый отсек, каждую тропу, по которой можно уйти от хозяев — и от того, что живёт в трюме.",
   "img": "w-haunt.jpg",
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
   "skills": "Intimidate+10, Deceive+10, Charm, Interrogate, Scrutiny, Tech-Use, Linguistics (Low Gothic), Common Lore (Imperium)",
   "talents": "Disturbing Voice, Jaded, Unshakeable Will, Weapon Training (Las, Primary)",
   "gear": "Laspistol (Good.Q), Loud Hailer (Best.Q), Vox Caster, Full Flak Armour, Torture Tools",
   "trait": {
    "name": "Вестник Ночи",
    "benefit": "Глашатай создаёт Ужас сцены (глава IV) как Повелитель Ночи — Знаком Ночи и Вокс-визгом, с бонусом культуры «Тактика Террора». Раз за сцену за Очко Бесчестия он объявляет ультиматум: вражеская Орда, слышащая его, теряет 1d5 Магнитуды дезертирами ещё до боя."
   },
   "desc": "Голос хозяев в мире смертных. Он зачитывает приговоры на площадях, поёт в вокс-сети чужих гарнизонов и первым выходит к воротам, чтобы объяснить городу, что будет этой ночью.",
   "img": "w-gaffey.jpg",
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
   "skills": "Parry+10, Dodge, Stealth+10, Intimidate, Athletics, Sleight of Hand, Awareness",
   "talents": "Double Team, Unarmed Warrior, Quick Draw, Weapon Training (Primary, Chain, SP)",
   "gear": "Chain Weapon (до R1) или две Combat Knife (Good.Q), Autopistol, Full Flak Armour, трофейный Шлем Ужаса без вокс-рыка (только +10 к Intimidate)",
   "trait": {
    "name": "Кровь Квинтуса",
    "benefit": "В полутьме и тьме атаки головореза по Застанутым Врасплох и Подавленным целям наносят +1d5 урона. Пока его хозяин из Повелителей Ночи в поле зрения, он получает +10 к тестам Страха и Подавления: бояться хозяина страшнее, чем врага."
   },
   "desc": "Наследник банд Нострамо-Квинтус, выросший на кораблях Легиона. Он режет так, как резали его деды в подульях, и мечтает однажды стать одним из тех, кому служит.",
   "img": "p-champion.jpg",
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
   "skills": "Scholastic Lore (любые 2), Forbidden Lore (Horus Heresy and Long War), Linguistics (High Gothic), Inquiry, Scrutiny+10, Logic, Awareness",
   "talents": "Total Recall, Unremarkable, Light Sleeper, Weapon Training (Las)",
   "gear": "Laspistol, Cogitator (Good.Q), пикт-рекордер, чернильные приборы из кости, Mesh Armour",
   "trait": {
    "name": "Свидетель Казни",
    "benefit": "Когда Повелитель Ночи в его присутствии исполняет Приговор (глава IV), сцена получает ещё +1 Ужас. Раз за сессию за Очко Бесчестия летописец находит в своих записях слабость названной цели: ГМ раскрывает один её страх, тайну или уязвимость."
   },
   "desc": "Писец, который записывает каждое преступление жертвы и каждую казнь. Повелители Ночи держат летописцев не из тщеславия: приговор, который никто не запомнил, ничему не учит.",
   "img": "w-veskovic.jpg",
   "source": "Liber Noctis, гл. III"
  }
 },
 "servant": {
  "skills": "Linguistics (Nostraman), Common Lore (Sump)",
  "traits": [
   {
    "name": "Отмеченный Ночью",
    "benefit": "хозяин из Повелителей Ночи может забрать его жизнь в любой момент, и все об этом знают. Персонаж получает +10 к тестам Страха перед Повелителями Ночи — он привык жить рядом с ними, — но −10 к Charm с имперцами, которые чуют на нём их печать."
   },
   {
    "name": "Защита Когтя",
    "benefit": "Слуга, служащий одному Когтю дольше года, может попросить у господ защиты: тот, кто тронет слугу Когтя без разрешения, становится его целью."
   }
  ]
 },
 "origins": [
  {
   "roll": "1-2",
   "name": "Терранец",
   "text": "Один из первых сынов, набранных ещё на Терре. Помнит Легион до нострамцев. +5 W; Талант Iron Discipline. Нострамцы относятся к нему с недоверием: −10 к Charm с ними.",
   "charValue": {
    "wp": 5
   }
  },
  {
   "roll": "3-5",
   "name": "Нострамец Улья",
   "text": "Вырос на улицах Нострамо-Квинтус и помнит, как Ночной Призрак судил их. +5 A; Stealth и Intimidate +10.",
   "charValue": {
    "ag": 5
   }
  },
  {
   "roll": "6",
   "name": "Шахтёрская Глубь",
   "text": "Рос в адамантиевых шахтах, где свет был роскошью. +5 T; Талант Die Hard, Common Lore (Toil).",
   "charValue": {
    "t": 5
   }
  },
  {
   "roll": "7",
   "name": "Похищенный",
   "text": "Набран после гибели Нострамо: Легион вырвал его ребёнком из чужого мира. +5 P; Survival +10; первая причина ненавидеть Империум уже есть.",
   "charValue": {
    "per": 5
   }
  },
  {
   "roll": "8",
   "name": "Рождённый в Пустоте",
   "text": "Вырос на кораблях Легиона после Ереси. Operate (Voidship) +10; не страдает от невесомости и космической болезни.",
   "charValue": {}
  },
  {
   "roll": "9",
   "name": "Пробуждённый",
   "text": "Спал в стазисе тысячи лет и проснулся в чужой эпохе. +5 WS; Forbidden Lore (Horus Heresy and Long War)+10; −10 к Common Lore о современном Империуме.",
   "charValue": {
    "ws": 5
   }
  },
  {
   "roll": "10",
   "name": "Сын Тсагуальсы",
   "text": "Видел смерть отца или вырос в тени крепости, где она случилась. +3 W, +3 P; может взять Талант Prophetic Vision за опыт в любой момент, а не только при создании персонажа (корбук, стр. 490).",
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
    "text": "Бежал от Империума после преступления, которого не простили. +5 WS; Scholastic Lore (Tactica Imperialis)+10. Его бывший Орден помнит его лицо: Астартес этого Ордена получают к нему Hatred.",
    "charValue": {
     "ws": 5
    }
   },
   {
    "roll": "3-4",
    "name": "Беглец Чёрного Легиона",
    "text": "Ушёл от Абаддона и ни разу об этом не пожалел — вслух. +5 W; Command+10. Чемпионы Чёрного Легиона считают его законной добычей.",
    "charValue": {
     "wp": 5
    }
   },
   {
    "roll": "5",
    "name": "Красный Корсар",
    "text": "Пират Хурона, променявший одного тирана на ночь без тиранов. +5 A; Operate (Voidship)+10; не страдает от невесомости.",
    "charValue": {
     "ag": 5
    }
   },
   {
    "roll": "6",
    "name": "Сломанный Пленник",
    "text": "Был лоялистом в плену у Мучителя и вышел из пыточной другим. +5 T; +10 к тестам Страха и Шока; одно Ментальное Расстройство на выбор ГМа.",
    "charValue": {
     "t": 5
    }
   },
   {
    "roll": "7",
    "name": "Наёмник по Контракту",
    "text": "Пришёл за платой и остался, потому что платят кровью. +5 F; Charm и Deceive+10. Держит слово, пока его держат и наниматели.",
    "charValue": {
     "fel": 5
    }
   },
   {
    "roll": "8",
    "name": "Последний из Павшей Банды",
    "text": "Его братьев вырезали, и Коготь подобрал выжившего. +5 P; Survival+10; Hatred к тем, кто уничтожил его банду.",
    "charValue": {
     "per": 5
    }
   },
   {
    "roll": "9",
    "name": "Падший",
    "text": "Тёмный Ангел, бежавший после гибели Калибана. Повелители Ночи ненавидят его Легион, но ценят его ненависть. +5 WS; Hatred (Тёмные Ангелы). Крыло Смерти ищет его особо — это крючок для ГМа.",
    "charValue": {
     "ws": 5
    }
   },
   {
    "roll": "10",
    "name": "Призванный Видением",
    "text": "Провидец Когтя увидел его во сне задолго до встречи. +3 W, +3 P. Раз в сессию он может бросить по таблице видений Кёрза — тень чужого Рока ложится и на него, но Таланты Рока ему всё равно недоступны.",
    "charValue": {
     "wp": 3,
     "per": 3
    }
   }
  ]
 }
};
