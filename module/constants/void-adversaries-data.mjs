// Книга Пустоты, 22.12.2026, гл. XVI, с. 216–251. Профили кораблей и станций.
// stats — итоговые числа из паспорта. На нескольких позициях power указан за одно орудие.
// Оружие на выбор собирается в void-adversaries.mjs по индексам строк соответствующей таблицы.
export const VOID_SHIP_PROFILES = [
  {
    id: "chaos-infidel", page: 216, group: "Хаос", type: "raider",
    name: "Корсарский рейдер Хаоса «Безбожник» / Chaos Infidel", hull: "«Безбожник»",
    stats: {"spd":10,"mn":25,"dt":10,"arm":17,"vs":1,"hi":36,"tr":1,"hdw":8,"turn":"90°","wc":"Н1, НП1","spc":[33,37],"power":[32,49],"lc":37,"pc":3,"cp":100,"cm":98,"cr":30},
    props: "Easy to Repair (1), Vicious Design (1)",
    note: "Бьёт парой торпедных залпов с противоположных бортов. Предпочитает взять пленных на абордаже.",
    nodes: [
      {"kind":"drive","name":"Двигатель образца «Юпитер» класса 2"},
      {"kind":"gellar","name":"Стандартное поле Геллера"},
      {"kind":"warp","name":"Варп-двигатель «Стрелов-1»"},
      {"kind":"voidShield","name":"Одиночный массив пустотных щитов"},
      {"kind":"bridge","name":"Боевой мостик","props":"Control Features (+10/Tech-Use при ремонте, пока мостик цел)"},
      {"kind":"lifeSustainer","name":"Система жизнеобеспечения «M-1.r»","props":"Enduring Spirit (-1)"},
      {"kind":"quarters","name":"Отсеки насильно набранных","props":"High Spirit (-2)"},
      {"kind":"augur","name":"Комплекс авгуров «M-100»","props":"External"},
      {"kind":"supplemental","name":"Усиленные внутренние переборки","props":"Rugged Hull (+3)"},
      {"kind":"supplemental","name":"Матрица наведения","props":"Aimer (+5)"},
      {"kind":"supplemental","name":"Теневой транспондер","props":"Особое"}
    ],
    weapons: [
      {"name":"Торпедный аппарат «Грифон»","arcs":["prow"],"count":1,"type":"torpedo","power":2,"range":60,"strength":4,"damage":"2d10+14","crit":10,"props":"Explosive, Penetrating (Void Shields); плазменные торпеды, SPD 10, Terminal Penetration (3)"},
      {"name":"Макроорудия «Марс»","arcs":["dorsal"],"count":1,"type":"macrobattery","power":4,"range":6,"strength":3,"damage":"1d10+2","crit":5}
    ]
  },
  {
    id: "chaos-carnage-class-cruiser", page: 216, group: "Хаос", type: "cruiser",
    name: "Крейсер Хаоса «Резня» / Chaos Carnage Class Cruiser", hull: "«Резня»",
    stats: {"spd":7,"mn":5,"dt":10,"arm":20,"vs":2,"hi":73,"tr":2,"hdw":6,"turn":"45°","wc":"НП1, ПБ2, ЛБ2","spc":[67,79],"power":[78,79],"lc":79,"pc":17,"cp":100,"cm":98,"cr":40},
    props: "Vicious Design (1), Aimer (+5; если Стрельба лишь по одной цели в СХ), Thrust (-1), Long Range (+2; бортовые лэнсы и макробатареи)",
    note: "Ведёт бортовую стрельбу с 7 ПЕ или дальше. При HI < 20 отходит за прикрытие. Aimer корпуса действует, только если все выстрелы в СХ направлены в одну цель.",
    nodes: [
      {"kind":"drive","name":"Двигатель образца «Юпитер» класса 4"},
      {"kind":"gellar","name":"Стандартное поле Геллера"},
      {"kind":"warp","name":"Варп-двигатель «Стрелов-2»"},
      {"kind":"voidShield","name":"Множественный массив пустотных щитов"},
      {"kind":"bridge","name":"Командный мостик","props":"Aimer (+5), Control Features (+5/Command), Robust Design (3)"},
      {"kind":"lifeSustainer","name":"Система жизнеобеспечения «M-1.r»","props":"Enduring Spirit (-1)"},
      {"kind":"quarters","name":"Отсеки насильно набранных","props":"High Spirit (-2)"},
      {"kind":"augur","name":"Комплекс авгуров «M-100»","props":"External"},
      {"kind":"supplemental","name":"Бараки","props":"PC (10; солдаты), Control Features (+20/Command при перевозке войск, включая абордаж и Ударил-отступил)"},
      {"kind":"supplemental","name":"Плазмопровода","props":"Особое"}
    ],
    weapons: [
      {"name":"Плазменная батарея «Риза»","arcs":["dorsal"],"count":1,"type":"macrobattery","power":8,"range":5,"strength":4,"damage":"1d10+4","crit":4,"props":"Vapourisation"},
      {"name":"2 батареи макроорудий «Разрушитель»","arcs":["star","port"],"count":2,"type":"macrobattery","power":18,"range":7,"strength":6,"damage":"1d10+3","crit":5,"props":"Heretech (Warp)"}
    ]
  },
  {
    id: "chaos-styx-class-heavy-cruiser", page: 216, group: "Хаос", type: "battlecruiser",
    name: "Тяжёлый крейсер Хаоса «Стикс» / Chaos Styx Class Heavy Cruiser", hull: "«Стикс»",
    stats: {"spd":5,"mn":0,"dt":15,"arm":21,"vs":2,"hi":80,"tr":3,"hdw":5,"turn":"45°","wc":"Н1, НП1, ПБ2, ЛБ2","spc":[81,105],"power":[72,79],"lc":105,"pc":20,"cp":100,"cm":98,"cr":50},
    props: "Thrust (-1)",
    note: "Охотник за двигателями. На 1, 2 или 5 по таблице критических попаданий стрелок может выбрать плазменный двигатель цели.",
    nodes: [
      {"kind":"drive","name":"Двигатель образца «Юпитер» класса 4"},
      {"kind":"gellar","name":"Стандартное поле Геллера"},
      {"kind":"warp","name":"Варп-двигатель «Стрелов-2»"},
      {"kind":"voidShield","name":"Множественный массив пустотных щитов"},
      {"kind":"bridge","name":"Командный мостик","props":"Aimer (+5), Control Features (+5/Command), Robust Design (3)"},
      {"kind":"lifeSustainer","name":"Система жизнеобеспечения образца «Витэ»"},
      {"kind":"quarters","name":"Отсеки насильно набранных","props":"High Spirit (-2)"},
      {"kind":"augur","name":"Комплекс авгуров «M-201.b»","props":"External"},
      {"kind":"supplemental","name":"Бараки","props":"PC (10; солдаты), Control Features (+20/Command при перевозке войск, включая абордаж и Ударил-отступил)"},
      {"kind":"supplemental","name":"Муниториум","props":"Explosive, Особое"},
      {"kind":"supplemental","name":"Комната трофеев","props":"Control Features (+10/Inf, Command, Intimidate и Charm в этой комнате), Особое"}
    ],
    weapons: [
      {"name":"Торпедный аппарат «Марс»","arcs":["prow"],"count":1,"type":"torpedo","power":2,"range":60,"strength":6,"damage":"2d10+14","crit":10,"props":"Explosive, Penetrating (Void Shields); плазменные торпеды, SPD 10, Terminal Penetration (3)"},
      {"name":"Лэнс-излучатель «Проклятый огонь»","arcs":["dorsal"],"count":1,"type":"lance","power":9,"range":12,"strength":1,"damage":"1d10+2","crit":3,"props":"Penetrating (Armour)"},
      {"name":"2 батареи макроорудий «Разрушитель»","arcs":["star","port"],"count":2,"type":"macrobattery","power":9,"range":5,"strength":6,"damage":"1d10+3","crit":5,"props":"Heretech (Warp)"},
      {"name":"Ангарный отсек «Юпитер»","arcs":["star","port"],"count":2,"type":"bay","power":1,"range":0,"strength":2,"damage":"","crit":0,"props":"Истребители «Быстрая Смерть», бомбардировщики «Огонь Погибели», штурмовые лодки «Клешня Страха»"}
    ]
  },
  {
    id: "chaos-despoiler-class-battleship", page: 217, group: "Хаос", type: "battleship",
    name: "Линкор Хаоса «Разоритель» / Chaos Despoiler Class Battleship", hull: "«Разоритель»",
    stats: {"spd":4,"mn":-5,"dt":17,"arm":21,"vs":4,"hi":120,"tr":4,"hdw":5,"turn":"45°","wc":"Н1, НП1, ПБ3, ЛБ3","spc":[83,114],"power":[85,101],"lc":114,"pc":21,"cp":100,"cm":98,"cr":50},
    props: "Warp Luring (/2), Vicious Design (1)",
    note: "Пыточные палубы. Победа в абордаже восстанавливает 1d5 CP за счёт пленных.",
    nodes: [
      {"kind":"drive","name":"Двигатель образца «Юпитер» класса 5"},
      {"kind":"gellar","name":"Стандартное поле Геллера"},
      {"kind":"warp","name":"Варп-двигатель «Стрелов-3»"},
      {"kind":"voidShield","name":"Массив пустотных щитов «Бастион»"},
      {"kind":"bridge","name":"Командный мостик","props":"Aimer (+5), Control Features (+5/Command), Robust Design (3)"},
      {"kind":"lifeSustainer","name":"Система жизнеобеспечения образца «Витэ»"},
      {"kind":"quarters","name":"Каюты рабов","props":"High Spirit (-5)"},
      {"kind":"augur","name":"Комплекс авгуров «M-201.b»","props":"External"},
      {"kind":"supplemental","name":"Бараки","props":"PC (10; солдаты), Control Features (+20/Command при перевозке войск, включая абордаж и Ударил-отступил)"},
      {"kind":"supplemental","name":"Резервный мостик","props":"Особое"},
      {"kind":"supplemental","name":"Арена для поединков","props":"High Spirit (+3)"}
    ],
    weapons: [
      {"name":"Лэнс-излучатель «Молот Солнца»","arcs":["prow"],"count":1,"type":"lance","power":9,"range":9,"strength":1,"damage":"1d10+3","crit":3,"props":"Penetrating (Armour)"},
      {"name":"Лэнс-излучатель «Проклятый огонь»","arcs":["dorsal"],"count":1,"type":"lance","power":9,"range":12,"strength":1,"damage":"1d10+2","crit":3,"props":"Penetrating (Armour)"},
      {"name":"Батарея макроорудий «Разрушитель»","arcs":["star"],"count":1,"type":"macrobattery","power":9,"range":5,"strength":6,"damage":"1d10+3","crit":5,"props":"Heretech (Warp)"},
      {"name":"Батарея макроорудий «Разрушитель»","arcs":["port"],"count":1,"type":"macrobattery","power":9,"range":5,"strength":6,"damage":"1d10+3","crit":5,"props":"Heretech (Warp)"},
      {"name":"Ангарный отсек «Доминация»","arcs":["star","port"],"count":2,"type":"bay","power":1,"range":0,"strength":4,"damage":"","crit":0,"props":"Истребители «Быстрая Смерть», бомбардировщики «Огонь Погибели», штурмовые лодки «Клешня Страха»; Archeotech, Особое"},
      {"name":"Ангарный отсек «Опустошение»","arcs":["star"],"count":1,"type":"bay","power":1,"range":0,"strength":2,"damage":"","crit":0,"props":"Истребители «Быстрая Смерть», бомбардировщики «Огонь Погибели», штурмовые лодки «Клешня Страха»; Repair Deck, Control Features (+10/Переоснастить ордонанс)"},
      {"name":"Ангарный отсек «Опустошение»","arcs":["port"],"count":1,"type":"bay","power":1,"range":0,"strength":2,"damage":"","crit":0,"props":"Истребители «Быстрая Смерть», бомбардировщики «Огонь Погибели», штурмовые лодки «Клешня Страха»; Repair Deck, Control Features (+10/Переоснастить ордонанс)"}
    ]
  },
  {
    id: "wolfpack-raider", page: 220, group: "Пираты", type: "raider",
    name: "Налётчик «волчьей стаи» / Wolfpack Raider", hull: "Налётчик «волчьей стаи»",
    stats: {"spd":10,"mn":30,"dt":10,"arm":15,"vs":1,"hi":30,"tr":1,"hdw":8,"turn":"90°","wc":"Н1, НП1","spc":[34,35],"power":[40,49],"lc":40,"pc":3,"cp":100,"cm":100,"cr":30},
    props: "",
    note: "Атакует слабые цели стаей, избегает боя с настоящим военным кораблём.",
    nodes: [
      {"kind":"drive","name":"Двигатель образца «Юпитер» класса 2"},
      {"kind":"gellar","name":"Стандартное поле Геллера"},
      {"kind":"warp","name":"Варп-двигатель «Стрелов-1»"},
      {"kind":"voidShield","name":"Одиночный массив пустотных щитов"},
      {"kind":"bridge","name":"Командный мостик","props":"Aimer (+5), Control Features (+5/Command), Robust Design (3)"},
      {"kind":"lifeSustainer","name":"Система жизнеобеспечения образца «Витэ»"},
      {"kind":"quarters","name":"Каюты пустоходов"},
      {"kind":"augur","name":"Комплекс авгуров «M-100»","props":"External"},
      {"kind":"supplemental","name":"Улучшенные тормозные двигатели","props":"External, Maneuverable (+5)"},
      {"kind":"supplemental","name":"Тесные грузовые отсеки","props":"LC (5)"}
    ],
    weapons: [
      {"name":"Макроорудия образца «Марс»","arcs":["dorsal"],"count":1,"type":"macrobattery","power":4,"range":6,"strength":3,"damage":"1d10+2","crit":5},
      {"name":"Лазерная батарея «Солнечный Ожог»","arcs":["prow"],"count":1,"type":"macrobattery","power":6,"range":9,"strength":4,"damage":"1d10+2","crit":4}
    ]
  },
  {
    id: "pirate-iconoclast", page: 220, group: "Пираты", type: "raider",
    name: "Пиратский рейдер «Иконоборец» / Pirate Iconoclast", hull: "«Иконоборец»",
    stats: {"spd":10,"mn":25,"dt":10,"arm":14,"vs":1,"hi":28,"tr":1,"hdw":10,"turn":"90°","wc":"НП2","spc":[32,36],"power":[34,49],"lc":41,"pc":3,"cp":100,"cm":100,"cr":20},
    props: "Easy to Repair (2), Vicious Design (1), Thrust (+2)",
    note: "Стая фокусирует огонь с нескольких направлений. Уходит при потере половины HI. Потеря флагмана обращает в бегство всю стаю.",
    nodes: [
      {"kind":"drive","name":"Двигатель образца «Юпитер» класса 2"},
      {"kind":"gellar","name":"Стандартное поле Геллера"},
      {"kind":"warp","name":"Варп-двигатель «Стрелов-1»"},
      {"kind":"voidShield","name":"Одиночный массив пустотных щитов"},
      {"kind":"bridge","name":"Командный мостик","props":"Aimer (+5), Control Features (+5/Command), Robust Design (3)"},
      {"kind":"lifeSustainer","name":"Система жизнеобеспечения образца «Витэ»"},
      {"kind":"quarters","name":"Каюты пустоходов"},
      {"kind":"augur","name":"Комплекс авгуров «M-100»","props":"External"},
      {"kind":"supplemental","name":"Тесные грузовые отсеки","props":"LC (5)"},
      {"kind":"supplemental","name":"Теневой транспондер","props":"Особое"}
    ],
    weapons: [
      {"name":"Макроорудия образца «Марс»","arcs":["dorsal"],"count":1,"type":"macrobattery","power":4,"range":6,"strength":3,"damage":"1d10+2","crit":5},
      {"name":"Макроорудия «Удар грома»","arcs":["dorsal"],"count":1,"type":"macrobattery","power":2,"range":4,"strength":3,"damage":"1d10+1","crit":6}
    ]
  },
  {
    id: "pirate-cobra", page: 220, group: "Пираты", type: "raider",
    name: "Пиратский торпедоносец «Кобра» / Pirate Cobra", hull: "«Кобра»",
    stats: {"spd":10,"mn":30,"dt":10,"arm":15,"vs":1,"hi":30,"tr":1,"hdw":11,"turn":"90°","wc":"Н1, НП1","spc":[34,39],"power":[32,49],"lc":39,"pc":3,"cp":100,"cm":98,"cr":30},
    props: "Thrust (+3), Deep Gun Room (10)",
    note: "Выпускает торпеды с максимальной дистанции и отступает, избегая ближнего боя.",
    nodes: [
      {"kind":"drive","name":"Двигатель образца «Юпитер» класса 2"},
      {"kind":"gellar","name":"Стандартное поле Геллера"},
      {"kind":"warp","name":"Варп-двигатель «Стрелов-1»"},
      {"kind":"voidShield","name":"Одиночный массив пустотных щитов"},
      {"kind":"bridge","name":"Боевой мостик","props":"Control Features (+10/Tech-Use при ремонте, пока мостик цел)"},
      {"kind":"lifeSustainer","name":"Система жизнеобеспечения «M-1.r»","props":"Enduring Spirit (-1)"},
      {"kind":"quarters","name":"Отсеки насильно набранных","props":"High Spirit (-2)"},
      {"kind":"augur","name":"Комплекс авгуров «M-100»","props":"External"},
      {"kind":"supplemental","name":"Элеваторы подачи","props":"Control Features (+20/Переоснастить ордонанс)"},
      {"kind":"supplemental","name":"Матрица наведения","props":"Aimer (+5)"}
    ],
    weapons: [
      {"name":"Торпедный аппарат «Грифон»","arcs":["prow"],"count":1,"type":"torpedo","power":2,"range":60,"strength":4,"damage":"2d10+14","crit":10,"props":"Explosive, Penetrating (Void Shields); плазменные торпеды, SPD 10, Terminal Penetration (3)"},
      {"name":"Макроорудия «Марс»","arcs":["dorsal"],"count":1,"type":"macrobattery","power":4,"range":6,"strength":3,"damage":"1d10+2","crit":5}
    ]
  },
  {
    id: "brute-ram-ship", page: 222, group: "Орки", type: "raider",
    name: "Таранный корабль «Зверь» / Brute Ram Ship", hull: "орочий «таранный корабль»",
    stats: {"spd":8,"mn":20,"dt":10,"arm":15,"vs":1,"hi":30,"tr":1,"hdw":7,"turn":"90°","wc":"НП1","spc":[32,32],"power":[27,30],"lc":37,"pc":13,"cp":100,"cm":103,"cr":30},
    props: "Loadz uv Boyz, Da Big Red Button, Not Proppa, Fuel Hungry, Xenotech (Orks/E), Control Features (+20/таран), 1 Улучшение орочьих кораблей",
    note: "Применяется группами для массированного огня или таранит на полном ходу.",
    nodes: [
      {"kind":"drive","name":"трафейный двихатиль","props":"Xenotech (Orks/E)"},
      {"kind":"gellar","name":"рыальна башие жубы","props":"Xenotech (Orks/E)"},
      {"kind":"warp","name":"варп-двыхатиль","props":"Xenotech (Orks/E)"},
      {"kind":"voidShield","name":"адыночный блох","props":"Xenotech (Orks/E)"},
      {"kind":"bridge","name":"мостик кэпа","props":"Xenotech (Orks/E)"},
      {"kind":"lifeSustainer","name":"ваздушныи помпы","props":"Xenotech (Orks/E)"},
      {"kind":"quarters","name":"казармы байцофф","props":"PC (10; солдаты), Xenotech (Orks/D)"},
      {"kind":"augur","name":"ищущии штуки","props":"Xenotech (Orks/E), External"},
      {"kind":"supplemental","name":"бранираваный нос","props":"Deadly Ramming (1d10), Armored (+2; нос), Xenotech (Orks/D)"},
      {"kind":"supplemental","name":"яма для драк","props":"High Spirit (+3), Xenotech (Orks/D)"},
      {"kind":"supplemental","name":"тезныи грузафыи атсеки","props":"LC (5), Xenotech (Orks/D)"}
    ],
    weapons: [
      {"name":"Трафейные пушки","arcs":["dorsal"],"count":1,"type":"macrobattery","power":4,"range":5,"strength":4,"damage":"1d10+3","crit":5,"props":"Xenotech (Orks/D)"}
    ]
  },
  {
    id: "attack-ship", page: 223, group: "Орки", type: "frigate",
    name: "Ударный корабль / Attack Ship", hull: "Ударный корабль",
    stats: {"spd":5,"mn":15,"dt":10,"arm":16,"vs":1,"hi":40,"tr":1,"hdw":6,"turn":"45°","wc":"Н2, НП1","spc":[42,42],"power":[35,40],"lc":47,"pc":14,"cp":100,"cm":103,"cr":30},
    props: "Loadz uv Boyz, Da Big Red Button, Not Proppa, Fuel Hungry, Xenotech (Orks/E), 1 Улучшение орочьих кораблей",
    note: "Носовые орудия на выбор, не более одного торпедомёта. В строю корабли взаимно прикрывают борта и корму.",
    nodes: [
      {"kind":"drive","name":"трафейный двихатиль","props":"Xenotech (Orks/E)"},
      {"kind":"gellar","name":"рыальна башие жубы","props":"Xenotech (Orks/E)"},
      {"kind":"warp","name":"варп-двыхатиль","props":"Xenotech (Orks/E)"},
      {"kind":"voidShield","name":"адыночный блох","props":"Xenotech (Orks/E)"},
      {"kind":"bridge","name":"мостик кэпа","props":"Xenotech (Orks/E)"},
      {"kind":"lifeSustainer","name":"ваздушныи помпы","props":"Xenotech (Orks/E)"},
      {"kind":"quarters","name":"казармы байцофф","props":"PC (10; солдаты), Xenotech (Orks/D)"},
      {"kind":"augur","name":"ищущии штуки","props":"Xenotech (Orks/E), External"},
      {"kind":"supplemental","name":"бранираваный нос","props":"Deadly Ramming (1d5), Armored (+2; нос), Xenotech (Orks/D)"},
      {"kind":"supplemental","name":"яма для драк","props":"High Spirit (+3), Xenotech (Orks/D)"},
      {"kind":"supplemental","name":"тезныи грузафыи атсеки","props":"LC (5), Xenotech (Orks/D)"}
    ],
    weapons: [
      {"name":"Трафейные макроорудия","arcs":["dorsal"],"count":1,"type":"macrobattery","power":4,"range":5,"strength":3,"damage":"1d10+1","crit":5,"props":"Xenotech (Orks/E)"},
      {"name":"Картечница","arcs":["prow"],"count":1,"type":"macrobattery","power":2,"range":3,"strength":6,"damage":"2d10","crit":4,"props":"Xenotech (Orks/D)"},
      {"name":"Торпедомёт","arcs":["prow"],"count":1,"type":"torpedo","power":2,"range":60,"strength":"1d5","damage":"2d10+14","crit":10,"props":"Unreliable Gunz, Terminal Penetration (3); Torpedoz, Xenotech (Orks/E)"},
      {"name":"Пушки","arcs":["prow"],"count":1,"type":"macrobattery","power":4,"range":5,"strength":"1d5","damage":"1d10+4","crit":6,"props":"Unreliable Gunz, Xenotech (Orks/E)"}
    ]
  },
  {
    id: "savage-gunship", page: 223, group: "Орки", type: "frigate",
    name: "Канонерка «Дикарь» / Savage Gunship", hull: "Канонерка «Дикарь»",
    stats: {"spd":5,"mn":15,"dt":10,"arm":16,"vs":1,"hi":40,"tr":1,"hdw":6,"turn":"45°","wc":"Н2, НП1","spc":[42,42],"power":[31,40],"lc":47,"pc":14,"cp":100,"cm":103,"cr":30},
    props: "Loadz uv Boyz, Da Big Red Button, Not Proppa, Fuel Hungry, Xenotech (Orks/E), 1 Улучшение орочьих кораблей",
    note: "Корабль эскорта с двумя носовыми картечницами.",
    nodes: [
      {"kind":"drive","name":"трафейный двихатиль","props":"Xenotech (Orks/E)"},
      {"kind":"gellar","name":"рыальна башие жубы","props":"Xenotech (Orks/E)"},
      {"kind":"warp","name":"варп-двыхатиль","props":"Xenotech (Orks/E)"},
      {"kind":"voidShield","name":"адыночный блох","props":"Xenotech (Orks/E)"},
      {"kind":"bridge","name":"мостик кэпа","props":"Xenotech (Orks/E)"},
      {"kind":"lifeSustainer","name":"ваздушныи помпы","props":"Xenotech (Orks/E)"},
      {"kind":"quarters","name":"казармы байцофф","props":"PC (10; солдаты), Xenotech (Orks/D)"},
      {"kind":"augur","name":"ищущии штуки","props":"Xenotech (Orks/E), External"},
      {"kind":"supplemental","name":"бранираваный нос","props":"Deadly Ramming (1d5), Armored (+2; нос), Xenotech (Orks/D)"},
      {"kind":"supplemental","name":"яма для драк","props":"High Spirit (+3), Xenotech (Orks/D)"},
      {"kind":"supplemental","name":"тезныи грузафыи атсеки","props":"LC (5), Xenotech (Orks/D)"}
    ],
    weapons: [
      {"name":"Трафейные макроорудия","arcs":["dorsal"],"count":1,"type":"macrobattery","power":4,"range":5,"strength":3,"damage":"1d10+1","crit":5,"props":"Xenotech (Orks/E)"},
      {"name":"Картечница (2)","arcs":["prow"],"count":2,"type":"macrobattery","power":2,"range":3,"strength":6,"damage":"2d10","crit":4,"props":"Xenotech (Orks/D)"}
    ]
  },
  {
    id: "ravager-attack-ship", page: 224, group: "Орки", type: "frigate",
    name: "Ударный корабль «Опустошитель» / Ravager Attack Ship", hull: "Ударный корабль «Опустошитель»",
    stats: {"spd":5,"mn":15,"dt":10,"arm":16,"vs":1,"hi":40,"tr":1,"hdw":6,"turn":"45°","wc":"Н2, НП1","spc":[42,42],"power":[33,40],"lc":47,"pc":14,"cp":100,"cm":103,"cr":30},
    props: "Loadz uv Boyz, Da Big Red Button, Not Proppa, Fuel Hungry, Xenotech (Orks/E), 1 Улучшение орочьих кораблей",
    note: "Орочий эскорт с носовыми пушками и торпедомётом.",
    nodes: [
      {"kind":"drive","name":"трафейный двихатиль","props":"Xenotech (Orks/E)"},
      {"kind":"gellar","name":"рыальна башие жубы","props":"Xenotech (Orks/E)"},
      {"kind":"warp","name":"варп-двыхатиль","props":"Xenotech (Orks/E)"},
      {"kind":"voidShield","name":"адыночный блох","props":"Xenotech (Orks/E)"},
      {"kind":"bridge","name":"мостик кэпа","props":"Xenotech (Orks/E)"},
      {"kind":"lifeSustainer","name":"ваздушныи помпы","props":"Xenotech (Orks/E)"},
      {"kind":"quarters","name":"казармы байцофф","props":"PC (10; солдаты), Xenotech (Orks/D)"},
      {"kind":"augur","name":"ищущии штуки","props":"Xenotech (Orks/E), External"},
      {"kind":"supplemental","name":"бранираваный нос","props":"Deadly Ramming (1d5), Armored (+2; нос), Xenotech (Orks/D)"},
      {"kind":"supplemental","name":"яма для драк","props":"High Spirit (+3), Xenotech (Orks/D)"},
      {"kind":"supplemental","name":"тезныи грузафыи атсеки","props":"LC (5), Xenotech (Orks/D)"}
    ],
    weapons: [
      {"name":"Трафейные макроорудия","arcs":["dorsal"],"count":1,"type":"macrobattery","power":4,"range":5,"strength":3,"damage":"1d10+1","crit":5,"props":"Xenotech (Orks/E)"},
      {"name":"Торпедомёт","arcs":["prow"],"count":1,"type":"torpedo","power":2,"range":60,"strength":"1d5","damage":"2d10+14","crit":10,"props":"Unreliable Gunz, Terminal Penetration (3); Torpedoz, Xenotech (Orks/E)"},
      {"name":"Пушки","arcs":["prow"],"count":1,"type":"macrobattery","power":4,"range":5,"strength":"1d5","damage":"1d10+4","crit":6,"props":"Unreliable Gunz, Xenotech (Orks/E)"}
    ]
  },
  {
    id: "onslaught-attack-ship", page: 224, group: "Орки", type: "frigate",
    name: "Фрегат «Штурм» / Onslaught Attack Ship", hull: "орочий пиратский рейдер типа «Штурм»",
    stats: {"spd":5,"mn":15,"dt":10,"arm":18,"vs":1,"hi":40,"tr":1,"hdw":6,"turn":"45°","wc":"Н2, НП1","spc":[40,40],"power":[35,40],"lc":45,"pc":14,"cp":100,"cm":100,"cr":30},
    props: "Loadz uv Boyz, Da Big Red Button, Not Proppa, Fuel Hungry, Xenotech (Orks/E), 1 Улучшение орочьих кораблей",
    note: "Орочий рейдер, приспособленный для пиратских налётов.",
    nodes: [
      {"kind":"drive","name":"трафейный двихатиль","props":"Xenotech (Orks/E)"},
      {"kind":"gellar","name":"рыальна башие жубы","props":"Xenotech (Orks/E)"},
      {"kind":"warp","name":"варп-двыхатиль","props":"Xenotech (Orks/E)"},
      {"kind":"voidShield","name":"адыночный блох","props":"Xenotech (Orks/E)"},
      {"kind":"bridge","name":"мостик кэпа","props":"Xenotech (Orks/E)"},
      {"kind":"lifeSustainer","name":"ваздушныи помпы","props":"Xenotech (Orks/E)"},
      {"kind":"quarters","name":"казармы байцофф","props":"PC (10; солдаты), Xenotech (Orks/D)"},
      {"kind":"augur","name":"ищущии штуки","props":"Xenotech (Orks/E), External"},
      {"kind":"supplemental","name":"тезныи грузафыи атсеки","props":"LC (5), Xenotech (Orks/D)"},
      {"kind":"supplemental","name":"бранираваный нос","props":"Deadly Ramming (1d5), Armored (+2; нос), Xenotech (Orks/D)"}
    ],
    weapons: [
      {"name":"Трафейнае арудие (2)","arcs":["prow"],"count":2,"type":"macrobattery","power":1,"range":5,"strength":3,"damage":"1d10+2","crit":6,"props":"Xenotech (Orks/D)"},
      {"name":"Башие пушки","arcs":["dorsal"],"count":1,"type":"macrobattery","power":3,"range":4,"strength":"1d5","damage":"1d10+4","crit":6,"props":"Unreliable Gunz, Xenotech (Orks/E)"}
    ]
  },
  {
    id: "spaceship", page: 225, group: "Орки", type: "cruiser",
    name: "Касмалёт / Spaceship", hull: "ужассный или смиртаносный крейсер",
    stats: {"spd":5,"mn":0,"dt":10,"arm":19,"vs":1,"hi":90,"tr":1,"hdw":6,"turn":"45°","wc":"Н2, ПБ2, ЛБ2","spc":[72,72],"power":[58,70],"lc":77,"pc":17,"cp":100,"cm":103,"cr":40},
    props: "Loadz uv Boyz, Da Big Red Button, Not Proppa, Fuel Hungry, Xenotech (Orks/E), 1 Улучшение орочьих кораблей, 1 Улучшение орочьих кораблей капитального класса",
    note: "Выберите два носовых орудия. Б-з-з-пушка и торпедомёт не повторяются и несовместимы друг с другом. На каждый борт два орудийных узла, среди них не более одного взлётного отсека. В отсеке по две эскадрильи истрибил-бамбил и штурмавых лодак.",
    nodes: [
      {"kind":"drive","name":"трафейный двихатиль","props":"Xenotech (Orks/E)"},
      {"kind":"gellar","name":"рыальна башие жубы","props":"Xenotech (Orks/E)"},
      {"kind":"warp","name":"варп-двыхатиль","props":"Xenotech (Orks/E)"},
      {"kind":"voidShield","name":"адыночный блох","props":"Xenotech (Orks/E)"},
      {"kind":"bridge","name":"мостик кэпа","props":"Xenotech (Orks/E)"},
      {"kind":"lifeSustainer","name":"ваздушныи помпы","props":"Xenotech (Orks/E)"},
      {"kind":"quarters","name":"казармы байцофф","props":"PC (10; солдаты), Xenotech (Orks/D)"},
      {"kind":"augur","name":"ищущии штуки","props":"Xenotech (Orks/E), External"},
      {"kind":"supplemental","name":"бранираваный нос","props":"Deadly Ramming (1d5), Armored (+2; нос), Xenotech (Orks/D)"},
      {"kind":"supplemental","name":"яма для драк","props":"High Spirit (+3), Xenotech (Orks/D)"},
      {"kind":"supplemental","name":"тезныи грузафыи атсеки","props":"LC (5), Xenotech (Orks/D)"},
      {"kind":"supplemental","name":"турба-пушки","props":"Overreach, Xenotech (Orks/D)"}
    ],
    weapons: [
      {"name":"Бомбарда","arcs":["prow"],"count":1,"type":"macrobattery","power":5,"range":9,"strength":"1d5+1","damage":"1d10+4","crit":6,"props":"Unreliable Gunz, Xenotech (Orks/E)"},
      {"name":"Картечница","arcs":["prow"],"count":1,"type":"macrobattery","power":2,"range":3,"strength":6,"damage":"2d10","crit":4,"props":"Xenotech (Orks/D)"},
      {"name":"Б-з-з-пушка","arcs":["prow"],"count":1,"type":"lance","power":9,"range":6,"strength":2,"damage":"1d10+4","crit":3,"props":"Penetrating (Armour), Xenotech (Orks/E)"},
      {"name":"Торпедомёт","arcs":["prow"],"count":1,"type":"torpedo","power":2,"range":60,"strength":"1d5+2","damage":"2d10+14","crit":10,"props":"Unreliable Gunz, Terminal Penetration (3); Torpedoz, Xenotech (Orks/E)"},
      {"name":"Пушичная батарея","arcs":["star","port"],"count":1,"type":"macrobattery","power":4,"range":5,"strength":"1d5+1","damage":"1d10+4","crit":6,"props":"Unreliable Gunz, Xenotech (Orks/E)"},
      {"name":"Картечница","arcs":["star","port"],"count":1,"type":"macrobattery","power":2,"range":3,"strength":4,"damage":"2d10","crit":4,"props":"Xenotech (Orks/D)"},
      {"name":"Взлётные отсеки","arcs":["star","port"],"count":1,"type":"bay","power":1,"range":0,"strength":2,"damage":"","crit":0,"props":"Xenotech (Orks/E)"},
      {"name":"Штучные бамбарды","arcs":["star","port"],"count":1,"type":"macrobattery","power":5,"range":6,"strength":"1d5","damage":"1d10+2","crit":5,"props":"Unreliable Gunz (S бросается дважды, берётся больший результат), Xenotech (Orks/E)"}
    ]
  },
  {
    id: "kill-kroozer", page: 225, group: "Орки", type: "cruiser",
    name: "Убойный крузер / Kill Kroozer", hull: "смиртаносный крейсер",
    stats: {"spd":5,"mn":0,"dt":10,"arm":19,"vs":1,"hi":90,"tr":1,"hdw":6,"turn":"45°","wc":"Н2, ПБ2, ЛБ2","spc":[72,72],"power":[47,70],"lc":77,"pc":17,"cp":100,"cm":103,"cr":40},
    props: "Loadz uv Boyz, Da Big Red Button, Not Proppa, Fuel Hungry, Xenotech (Orks/E), 1 Улучшение орочьих кораблей, 1 Улучшение орочьих кораблей капитального класса",
    note: "Ведёт огонь по курсу и с обоих бортов.",
    nodes: [
      {"kind":"drive","name":"трафейный двихатиль","props":"Xenotech (Orks/E)"},
      {"kind":"gellar","name":"рыальна башие жубы","props":"Xenotech (Orks/E)"},
      {"kind":"warp","name":"варп-двыхатиль","props":"Xenotech (Orks/E)"},
      {"kind":"voidShield","name":"адыночный блох","props":"Xenotech (Orks/E)"},
      {"kind":"bridge","name":"мостик кэпа","props":"Xenotech (Orks/E)"},
      {"kind":"lifeSustainer","name":"ваздушныи помпы","props":"Xenotech (Orks/E)"},
      {"kind":"quarters","name":"казармы байцофф","props":"PC (10; солдаты), Xenotech (Orks/D)"},
      {"kind":"augur","name":"ищущии штуки","props":"Xenotech (Orks/E), External"},
      {"kind":"supplemental","name":"бранираваный нос","props":"Deadly Ramming (1d5), Armored (+2; нос), Xenotech (Orks/D)"},
      {"kind":"supplemental","name":"яма для драк","props":"High Spirit (+3), Xenotech (Orks/D)"},
      {"kind":"supplemental","name":"тезныи грузафыи атсеки","props":"LC (5), Xenotech (Orks/D)"},
      {"kind":"supplemental","name":"турба-пушки","props":"Overreach, Xenotech (Orks/D)"}
    ],
    weapons: [
      {"name":"Бомбарда","arcs":["prow"],"count":1,"type":"macrobattery","power":5,"range":9,"strength":"1d5+1","damage":"1d10+4","crit":6,"props":"Unreliable Gunz, Xenotech (Orks/E)"},
      {"name":"Картечница","arcs":["prow"],"count":1,"type":"macrobattery","power":2,"range":3,"strength":6,"damage":"2d10","crit":4,"props":"Xenotech (Orks/D)"},
      {"name":"Пушичная батарея (2)","arcs":["star","port"],"count":2,"type":"macrobattery","power":4,"range":5,"strength":"1d5+1","damage":"1d10+4","crit":6,"props":"Unreliable Gunz, Xenotech (Orks/E)"},
      {"name":"Картечница (2)","arcs":["star","port"],"count":2,"type":"macrobattery","power":2,"range":3,"strength":4,"damage":"2d10","crit":4,"props":"Xenotech (Orks/D)"}
    ]
  },
  {
    id: "terror-ship", page: 226, group: "Орки", type: "cruiser",
    name: "Жуть-корабль / Terror Ship", hull: "ужассный крейсер",
    stats: {"spd":5,"mn":0,"dt":10,"arm":19,"vs":1,"hi":90,"tr":1,"hdw":6,"turn":"45°","wc":"Н2, ПБ2, ЛБ2","spc":[72,72],"power":[45,70],"lc":77,"pc":17,"cp":100,"cm":103,"cr":40},
    props: "Loadz uv Boyz, Da Big Red Button, Not Proppa, Fuel Hungry, Xenotech (Orks/E), 1 Улучшение орочьих кораблей, 1 Улучшение орочьих кораблей капитального класса",
    note: "Авианосец. Две эскадрильи истрибил-бамбил и две эскадрильи штурмавых лодак.",
    nodes: [
      {"kind":"drive","name":"трафейный двихатиль","props":"Xenotech (Orks/E)"},
      {"kind":"gellar","name":"рыальна башие жубы","props":"Xenotech (Orks/E)"},
      {"kind":"warp","name":"варп-двыхатиль","props":"Xenotech (Orks/E)"},
      {"kind":"voidShield","name":"адыночный блох","props":"Xenotech (Orks/E)"},
      {"kind":"bridge","name":"мостик кэпа","props":"Xenotech (Orks/E)"},
      {"kind":"lifeSustainer","name":"ваздушныи помпы","props":"Xenotech (Orks/E)"},
      {"kind":"quarters","name":"казармы байцофф","props":"PC (10; солдаты), Xenotech (Orks/D)"},
      {"kind":"augur","name":"ищущии штуки","props":"Xenotech (Orks/E), External"},
      {"kind":"supplemental","name":"бранираваный нос","props":"Deadly Ramming (1d5), Armored (+2; нос), Xenotech (Orks/D)"},
      {"kind":"supplemental","name":"яма для драк","props":"High Spirit (+3), Xenotech (Orks/D)"},
      {"kind":"supplemental","name":"тезныи грузафыи атсеки","props":"LC (5), Xenotech (Orks/D)"},
      {"kind":"supplemental","name":"турба-пушки","props":"Overreach, Xenotech (Orks/D)"}
    ],
    weapons: [
      {"name":"Бомбарда","arcs":["prow"],"count":1,"type":"macrobattery","power":5,"range":9,"strength":"1d5+1","damage":"1d10+4","crit":6,"props":"Unreliable Gunz, Xenotech (Orks/E)"},
      {"name":"Картечница","arcs":["prow"],"count":1,"type":"macrobattery","power":2,"range":3,"strength":6,"damage":"2d10","crit":4,"props":"Xenotech (Orks/D)"},
      {"name":"Пушичная батарея (2)","arcs":["star","port"],"count":2,"type":"macrobattery","power":4,"range":5,"strength":"1d5+1","damage":"1d10+4","crit":6,"props":"Unreliable Gunz, Xenotech (Orks/E)"},
      {"name":"Взлётные отсеки (2)","arcs":["star","port"],"count":2,"type":"bay","power":1,"range":0,"strength":2,"damage":"","crit":0,"props":"Xenotech (Orks/E)"}
    ]
  },
  {
    id: "hammer-battlekroozer", page: 226, group: "Орки", type: "battlecruiser",
    name: "Баивой крузир «Молот» / Hammer Battlekroozer", hull: "орочий линейный касмалёт",
    stats: {"spd":5,"mn":2,"dt":10,"arm":20,"vs":2,"hi":95,"tr":2,"hdw":6,"turn":"45°","wc":"Н2, ПБ3, ЛБ3","spc":[77,77],"power":[59,75],"lc":82,"pc":17,"cp":100,"cm":103,"cr":40},
    props: "Loadz uv Boyz, Da Big Red Button, Not Proppa, Fuel Hungry, Xenotech (Orks/E), 1 Улучшение орочьих кораблей, 1 Улучшение орочьих кораблей капитального класса",
    note: "Устройство Гарзога стреляет либо как суперпушка, либо торпедами. Используйте один профиль за СХ. В каждом взлётном отсеке по две эскадрильи истрибил-бамбил и штурмавых лодак.",
    nodes: [
      {"kind":"drive","name":"трафейный двихатиль","props":"Xenotech (Orks/E)"},
      {"kind":"gellar","name":"рыальна башие жубы","props":"Xenotech (Orks/E)"},
      {"kind":"warp","name":"варп-двыхатиль","props":"Xenotech (Orks/E)"},
      {"kind":"voidShield","name":"двайной блох","props":"Xenotech (Orks/E)"},
      {"kind":"bridge","name":"мостик кэпа","props":"Xenotech (Orks/E)"},
      {"kind":"lifeSustainer","name":"ваздушныи помпы","props":"Xenotech (Orks/E)"},
      {"kind":"quarters","name":"казармы байцофф","props":"PC (10; солдаты), Xenotech (Orks/D)"},
      {"kind":"augur","name":"ищущии штуки","props":"Xenotech (Orks/E), External"},
      {"kind":"supplemental","name":"бранираваный нос","props":"Deadly Ramming (1d5), Armored (+2; нос), Xenotech (Orks/D)"},
      {"kind":"supplemental","name":"яма для драк","props":"High Spirit (+3), Xenotech (Orks/D)"},
      {"kind":"supplemental","name":"тезныи грузафыи атсеки","props":"LC (5), Xenotech (Orks/D)"},
      {"kind":"supplemental","name":"турба-пушки","props":"Overreach, Xenotech (Orks/D)"}
    ],
    weapons: [
      {"name":"Батарея бомбард","arcs":["prow"],"count":1,"type":"macrobattery","power":5,"range":9,"strength":"1d5+4","damage":"1d10+4","crit":5,"props":"Unreliable Gunz, Xenotech (Orks/E)"},
      {"name":"Смиртаноснае хитрае устройства Гарзога","arcs":["prow"],"count":1,"type":"macrobattery","power":9,"range":4,"strength":5,"damage":"2d10+10","crit":2,"props":"Xenotech (Orks/D)"},
      {"name":"Смиртаноснае хитрае устройства Гарзога (торпедный профиль)","arcs":["prow"],"count":1,"type":"torpedo","power":2,"range":60,"strength":"1d5+2","damage":"2d10+14","crit":10,"props":"Unreliable Gunz, Terminal Penetration (3); Torpedoz, Xenotech (Orks/E)"},
      {"name":"Взлётные отсеки (2)","arcs":["star","port"],"count":2,"type":"bay","power":1,"range":0,"strength":2,"damage":"","crit":0,"props":"Xenotech (Orks/E)"},
      {"name":"Пушичная батарея (2)","arcs":["star","port"],"count":2,"type":"macrobattery","power":4,"range":5,"strength":"1d5+1","damage":"1d10+4","crit":6,"props":"Unreliable Gunz, Xenotech (Orks/E)"},
      {"name":"Картечница (2)","arcs":["star","port"],"count":2,"type":"macrobattery","power":2,"range":3,"strength":4,"damage":"2d10","crit":4,"props":"Xenotech (Orks/D)"}
    ]
  },
  {
    id: "rok", page: 227, group: "Орки", type: "other",
    name: "Булыга / Rok", hull: "орочья «булыга»",
    stats: {"spd":3,"mn":-20,"dt":0,"arm":20,"vs":1,"hi":90,"tr":1,"hdw":5,"turn":"45°","wc":"К3, ПБ1, ЛБ1","spc":[60,70],"power":[48,70],"lc":75,"pc":17,"cp":100,"cm":103,"cr":40},
    props: "Loadz uv Boyz, Da Big Red Button, Not Proppa, Fuel Hungry, Xenotech (Orks/E), 1 Улучшение орочьих кораблей, Переделанный астероид, Неуклюжее движение",
    note: "Дополнительный килевой узел на выбор. Вместо критического повреждения узла на 6+ на 1d10 теряет 1d5 HI. Урон тарана 1d10. Единственный манёвр — вперёд на SPD. Скорость меняют «Полный вперёд» и «Полный ход!». В конце движения поворот до 45° при успехе Operate (Voidship)(I) + MN +0.",
    nodes: [
      {"kind":"drive","name":"трафейный двихатиль","props":"Xenotech (Orks/E)"},
      {"kind":"voidShield","name":"адыночный блох","props":"Xenotech (Orks/E)"},
      {"kind":"bridge","name":"мостик кэпа","props":"Xenotech (Orks/E)"},
      {"kind":"lifeSustainer","name":"ваздушныи помпы","props":"Xenotech (Orks/E)"},
      {"kind":"quarters","name":"казармы байцофф","props":"PC (10; солдаты), Xenotech (Orks/D)"},
      {"kind":"augur","name":"ищущии штуки","props":"Xenotech (Orks/E), External"},
      {"kind":"supplemental","name":"яма для драк","props":"High Spirit (+3), Xenotech (Orks/D)"},
      {"kind":"supplemental","name":"тезныи грузафыи атсеки","props":"LC (5), Xenotech (Orks/D)"},
      {"kind":"supplemental","name":"турба-пушки","props":"Overreach, Xenotech (Orks/D)"}
    ],
    weapons: [
      {"name":"Батарея пушек (2)","arcs":["keel"],"count":2,"type":"macrobattery","power":4,"range":6,"strength":"1d5+2","damage":"1d10+2","crit":6,"props":"Unreliable Gunz, Xenotech (Orks/E)"},
      {"name":"Батарея пушек (по 1 на борт)","arcs":["star","port"],"count":2,"type":"macrobattery","power":4,"range":6,"strength":"1d5+2","damage":"1d10+2","crit":6,"props":"Unreliable Gunz, Xenotech (Orks/E)"},
      {"name":"Картечница","arcs":["keel"],"count":1,"type":"macrobattery","power":2,"range":3,"strength":4,"damage":"2d10","crit":4,"props":"Xenotech (Orks/D)"},
      {"name":"Торпедомёт","arcs":["keel"],"count":1,"type":"torpedo","power":2,"range":60,"strength":"1d5","damage":"2d10+14","crit":10,"props":"Unreliable Gunz, Terminal Penetration (3); Torpedoz, Xenotech (Orks/E)"}
    ]
  },
  {
    id: "rogue-traders-frigate", page: 228, group: "Империум", type: "frigate",
    name: "Фрегат вольного торговца / Rogue Trader’s Frigate", hull: "модифицированный фрегат «Огненный шторм»",
    stats: {"spd":7,"mn":20,"dt":13,"arm":18,"vs":1,"hi":37,"tr":1,"hdw":8,"turn":"90°","wc":"Н1, НП1","spc":[42,44],"power":[45,49],"lc":54,"pc":9,"cp":100,"cm":97,"cr":30},
    props: "Thrust (+1), Rugged Hull (-4), Control Features (+10/Манёвр)",
    note: "Дальность авгуров +5 ПЕ, в том числе в длительных действиях. Любой манёвр, включая таран и внебойные манёвры, получает +10. МИ добавляет один узел Archeotech или подменяет им однотипный узел с пересчётом P и SPC. Держится на дальности лэнса и отступает при потере половины HI.",
    nodes: [
      {"kind":"drive","name":"Двигатель образца «Юпитер» класса 2"},
      {"kind":"gellar","name":"Стандартное поле Геллера"},
      {"kind":"warp","name":"Варп-двигатель «Стрелов-1»"},
      {"kind":"voidShield","name":"Одиночный массив пустотных щитов"},
      {"kind":"bridge","name":"Командный мостик","props":"Aimer (+5), Control Features (+5/Command), Robust Design (3)"},
      {"kind":"lifeSustainer","name":"Система жизнеобеспечения «M-1.r»","props":"Enduring Spirit (-1)"},
      {"kind":"quarters","name":"Каюты пустоходов"},
      {"kind":"augur","name":"Многополосный ауспекс R-50","props":"External, Control Features (+5/Манёвр для избегания звёздных феноменов)"},
      {"kind":"supplemental","name":"Раздельный грузовой трюм","props":"LC (10), Control Features (+5/Commerce с габаритными грузами, погрузка и разгрузка)"},
      {"kind":"supplemental","name":"Усиленные внутренние переборки","props":"Rugged Hull (+3)"},
      {"kind":"supplemental","name":"Роскошные пассажирские покои","props":"High Spirit (-3), PC (5; богачи и знать), Control Features (+10/Inf и Charm с пассажирами покоев)"}
    ],
    weapons: [
      {"name":"Лазерная батарея «Солнечный Ожог»","arcs":["dorsal"],"count":1,"type":"macrobattery","power":6,"range":9,"strength":4,"damage":"1d10+2","crit":4},
      {"name":"Лэнс-излучатель «Кузница Титана»","arcs":["prow"],"count":1,"type":"lance","power":9,"range":6,"strength":1,"damage":"1d10+4","crit":3,"props":"Penetrating (Armour)"}
    ]
  },
  {
    id: "imperial-sword-frigate", page: 228, group: "Империум", type: "frigate",
    name: "Патрульный фрегат «Меч» / Imperial Sword Frigate", hull: "«Меч»",
    stats: {"spd":8,"mn":20,"dt":15,"arm":18,"vs":1,"hi":35,"tr":2,"hdw":8,"turn":"90°","wc":"НП2","spc":[33,44],"power":[36,49],"lc":44,"pc":4,"cp":100,"cm":103,"cr":40},
    props: "Thrust (+1)",
    note: "Эскадра сосредотачивает огонь на одной цели. Через 1d5 СР астропат зовёт подмогу, если ему не помешают.",
    nodes: [
      {"kind":"drive","name":"Двигатель образца «Юпитер» класса 2"},
      {"kind":"gellar","name":"Стандартное поле Геллера"},
      {"kind":"warp","name":"Варп-двигатель «Стрелов-1»"},
      {"kind":"voidShield","name":"Одиночный массив пустотных щитов"},
      {"kind":"bridge","name":"Боевой мостик","props":"Control Features (+10/Tech-Use при ремонте, пока мостик цел)"},
      {"kind":"lifeSustainer","name":"Система жизнеобеспечения образца «Витэ»"},
      {"kind":"quarters","name":"Каюты пустоходов"},
      {"kind":"augur","name":"Комплекс авгуров «M-100»","props":"External"},
      {"kind":"supplemental","name":"Храм-святилище","props":"High Spirit (+3), Warp Reflection (10)"},
      {"kind":"supplemental","name":"Система пожаротушения","props":"Особое"},
      {"kind":"supplemental","name":"Матрица наведения","props":"Aimer (+5)"}
    ],
    weapons: [
      {"name":"Макроорудия «Марс»","arcs":["dorsal"],"count":1,"type":"macrobattery","power":4,"range":6,"strength":3,"damage":"1d10+2","crit":5},
      {"name":"Макроорудия «Марс»","arcs":["dorsal"],"count":1,"type":"macrobattery","power":4,"range":6,"strength":3,"damage":"1d10+2","crit":5}
    ]
  },
  {
    id: "imperial-firestorm-frigate", page: 229, group: "Империум", type: "frigate",
    name: "Фрегат с лэнсом «Огненный шторм» / Imperial Firestorm Frigate", hull: "«Огненный шторм»",
    stats: {"spd":7,"mn":20,"dt":15,"arm":18,"vs":1,"hi":38,"tr":1,"hdw":8,"turn":"90°","wc":"Н1, НП1","spc":[35,44],"power":[41,49],"lc":44,"pc":4,"cp":100,"cm":103,"cr":40},
    props: "Thrust (+1)",
    note: "Лэнс наводится на крупнейшую цель, пока эскорт снимает щиты.",
    nodes: [
      {"kind":"drive","name":"Двигатель образца «Юпитер» класса 2"},
      {"kind":"gellar","name":"Стандартное поле Геллера"},
      {"kind":"warp","name":"Варп-двигатель «Стрелов-1»"},
      {"kind":"voidShield","name":"Одиночный массив пустотных щитов"},
      {"kind":"bridge","name":"Боевой мостик","props":"Control Features (+10/Tech-Use при ремонте, пока мостик цел)"},
      {"kind":"lifeSustainer","name":"Система жизнеобеспечения образца «Витэ»"},
      {"kind":"quarters","name":"Каюты пустоходов"},
      {"kind":"augur","name":"Комплекс авгуров «M-100»","props":"External"},
      {"kind":"supplemental","name":"Просветлённые фокусирующие линзы","props":"Long Range (+2; лэнсы)"},
      {"kind":"supplemental","name":"Дополнительная система охлаждения","props":"Devastating (1; лэнсы)"},
      {"kind":"supplemental","name":"Храм-святилище","props":"High Spirit (+3), Warp Reflection (10)"}
    ],
    weapons: [
      {"name":"Лэнс-излучатель «Молот Солнца»","arcs":["prow"],"count":1,"type":"lance","power":9,"range":11,"strength":1,"damage":"1d10+4","crit":3,"props":"Penetrating (Armour)"},
      {"name":"Макроорудия «Марс»","arcs":["dorsal"],"count":1,"type":"macrobattery","power":4,"range":6,"strength":3,"damage":"1d10+2","crit":5}
    ]
  },
  {
    id: "astartes-gladius-frigate", page: 229, group: "Империум", type: "frigate",
    name: "Фрегат Космодесанта «Гладий» / Astartes Gladius Frigate", hull: "«Гладий»",
    stats: {"spd":10,"mn":28,"dt":15,"arm":19,"vs":1,"hi":34,"tr":3,"hdw":10,"turn":"90°","wc":"НП2","spc":[35,43],"power":[39,51],"lc":43,"pc":5,"cp":100,"cm":100,"cr":50},
    props: "Internal Defense (+15), Thrust (+2)",
    note: "Единственное отделение Космодесанта в капсулах «Шторм» высаживается на добиваемый корабль без щитов. Фрегат атакует повреждённые цели и эскорт с фланга.",
    nodes: [
      {"kind":"drive","name":"Двигатель образца «Станки» класса 2b «Эскорт»","props":"Maneuverable (+3), Fast (+1)"},
      {"kind":"gellar","name":"Стандартное поле Геллера"},
      {"kind":"warp","name":"Варп-двигатель «Стрелов-1»"},
      {"kind":"voidShield","name":"Одиночный массив пустотных щитов"},
      {"kind":"bridge","name":"Командный мостик","props":"Aimer (+5), Control Features (+5/Command), Robust Design (3)"},
      {"kind":"lifeSustainer","name":"Система жизнеобеспечения образца «Витэ»"},
      {"kind":"quarters","name":"Каюты пустоходов"},
      {"kind":"augur","name":"Комплекс авгуров «M-201.b»","props":"External"},
      {"kind":"supplemental","name":"Кельи Астартес","props":"PC (1; астартес), Control Features (+20/переговоры о перевозке, службе и размещении астартес), Control Features (+30/Command при абордаже, его отражении, Ударил-отступил и подавлении бунта, если на борту астартес)"},
      {"kind":"supplemental","name":"Пусковые установки десантных капсул «Шторм»","props":"Особое"}
    ],
    weapons: [
      {"name":"Макроорудия «Марс»","arcs":["dorsal"],"count":1,"type":"macrobattery","power":4,"range":6,"strength":3,"damage":"1d10+2","crit":5},
      {"name":"Макроорудия «Марс»","arcs":["dorsal"],"count":1,"type":"macrobattery","power":4,"range":6,"strength":3,"damage":"1d10+2","crit":5}
    ]
  },
  {
    id: "imperial-lunar-class-cruiser", page: 229, group: "Империум", type: "cruiser",
    name: "Патрульный крейсер «Лунный» / Imperial Lunar Class Cruiser", hull: "«Лунный»",
    stats: {"spd":5,"mn":10,"dt":10,"arm":20,"vs":2,"hi":70,"tr":2,"hdw":6,"turn":"45°","wc":"Н1, ПБ2, ЛБ2","spc":[62,79],"power":[72,79],"lc":79,"pc":17,"cp":100,"cm":103,"cr":40},
    props: "",
    note: "Сопровождение — два «Меча». Стреляет бортом с 6–9 ПЕ. Торпеды бережёт для крупных целей.",
    nodes: [
      {"kind":"drive","name":"Двигатель образца «Юпитер» класса 4"},
      {"kind":"gellar","name":"Стандартное поле Геллера"},
      {"kind":"warp","name":"Варп-двигатель «Стрелов-2»"},
      {"kind":"voidShield","name":"Множественный массив пустотных щитов"},
      {"kind":"bridge","name":"Командный мостик","props":"Aimer (+5), Control Features (+5/Command), Robust Design (3)"},
      {"kind":"lifeSustainer","name":"Система жизнеобеспечения образца «Витэ»"},
      {"kind":"quarters","name":"Каюты пустоходов"},
      {"kind":"augur","name":"Комплекс авгуров «M-100»","props":"External"},
      {"kind":"supplemental","name":"Храм-святилище","props":"High Spirit (+3), Warp Reflection (10)"},
      {"kind":"supplemental","name":"Бараки","props":"PC (10; солдаты), Control Features (+20/Command при перевозке войск, включая абордаж и Ударил-отступил)"}
    ],
    weapons: [
      {"name":"Торпедный аппарат «Марс»","arcs":["prow"],"count":1,"type":"torpedo","power":1,"range":60,"strength":6,"damage":"2d10+14","crit":10,"props":"Explosive, Penetrating (Void Shields); плазменные торпеды, SPD 10, Terminal Penetration (3)"},
      {"name":"Лэнс-батарея «Молот Солнца»","arcs":["star","port"],"count":2,"type":"lance","power":13,"range":9,"strength":2,"damage":"1d10+3","crit":3,"props":"Penetrating (Armour)"},
      {"name":"Макроорудия «Мезоа»","arcs":["star","port"],"count":2,"type":"macrobattery","power":4,"range":5,"strength":4,"damage":"1d10+3","crit":5}
    ]
  },
  {
    id: "merchant", page: 230, group: "Империум", type: "transport",
    name: "Торговец «Купец» / Merchant", hull: "«Купец»",
    stats: {"spd":2,"mn":-30,"dt":0,"arm":10,"vs":1,"hi":45,"tr":1,"hdw":3,"turn":"90°","wc":"Нет","spc":[26,39],"power":[28,39],"lc":64,"pc":3,"cp":100,"cm":102,"cr":20},
    props: "Thrust (-1)",
    note: "Без орудий. Зовёт на помощь и бежит. Сдаётся при потере половины HI или захвате мостика. Добыча 1d5 Грузов по таблице.",
    nodes: [
      {"kind":"drive","name":"Двигатель образца «Юпитер» класса 1"},
      {"kind":"gellar","name":"Стандартное поле Геллера"},
      {"kind":"warp","name":"Варп-двигатель «Стрелов-1»"},
      {"kind":"voidShield","name":"Одиночный массив пустотных щитов"},
      {"kind":"bridge","name":"Торговый мостик","props":"Control Features (+10/Commerce и реквизиция партий от 101 предмета)"},
      {"kind":"lifeSustainer","name":"Система жизнеобеспечения «M-1.r»","props":"Enduring Spirit (-1)"},
      {"kind":"quarters","name":"Каюты пустоходов"},
      {"kind":"augur","name":"Комплекс авгуров «M-100»","props":"External"},
      {"kind":"supplemental","name":"Главный грузовой трюм","props":"LC (20), Control Features (+5/Commerce с габаритными грузами), Особое"},
      {"kind":"supplemental","name":"Тесные грузовые отсеки","props":"LC (5)"},
      {"kind":"supplemental","name":"Автохрам","props":"High Spirit (+2), Warp Reflection (5)"}
    ],
    weapons: [

    ]
  },
  {
    id: "mule-transport-barge", page: 230, group: "Империум", type: "transport",
    name: "Транспортная баржа класса «Мул» / Mule Transport Barge", hull: "«Мул»",
    stats: {"spd":2,"mn":-20,"dt":12,"arm":14,"vs":1,"hi":70,"tr":1,"hdw":5,"turn":"45°","wc":"Н1, ПБ1, ЛБ1","spc":[31,64],"power":[39,39],"lc":89,"pc":6,"cp":100,"cm":102,"cr":30},
    props: "Thrust (+1)",
    note: "Идёт прямо, стреляет по ближайшему противнику и сдаётся при HI < 20. Добыча 1d10 Грузов по таблице.",
    nodes: [
      {"kind":"drive","name":"Двигатель образца «Юпитер» класса 1"},
      {"kind":"gellar","name":"Стандартное поле Геллера"},
      {"kind":"warp","name":"Варп-двигатель «Стрелов-1»"},
      {"kind":"voidShield","name":"Одиночный массив пустотных щитов"},
      {"kind":"bridge","name":"Торговый мостик","props":"Control Features (+10/Commerce и реквизиция партий от 101 предмета)"},
      {"kind":"lifeSustainer","name":"Система жизнеобеспечения «M-1.r»","props":"Enduring Spirit (-1)"},
      {"kind":"quarters","name":"Каюты пустоходов"},
      {"kind":"augur","name":"Комплекс авгуров «M-100»","props":"External"},
      {"kind":"supplemental","name":"Главный грузовой трюм","props":"LC (20), Control Features (+5/Commerce с габаритными грузами), Особое"},
      {"kind":"supplemental","name":"Тесные грузовые отсеки","props":"LC (5)"},
      {"kind":"supplemental","name":"Забота о команде","props":"High Spirit (+2)"}
    ],
    weapons: [
      {"name":"Макроорудия «Марс»","arcs":["prow"],"count":1,"type":"macrobattery","power":4,"range":6,"strength":3,"damage":"1d10+2","crit":5},
      {"name":"Макроорудия «Марс»","arcs":["star"],"count":1,"type":"macrobattery","power":4,"range":6,"strength":3,"damage":"1d10+2","crit":5},
      {"name":"Макроорудия «Марс»","arcs":["port"],"count":1,"type":"macrobattery","power":4,"range":6,"strength":3,"damage":"1d10+2","crit":5}
    ]
  },
  {
    id: "xebec", page: 231, group: "Стриксис", type: "lightCruiser",
    name: "Ксебек / Xebec", hull: "Ксебек",
    stats: {"spd":3,"mn":-10,"dt":40,"arm":15,"vs":3,"hi":55,"tr":2,"hdw":5,"turn":"45°","wc":"НП1, К1, ПБ1, ЛБ1","spc":[37,37],"power":[64,66],"lc":42,"pc":5,"cp":100,"cm":96,"cr":40},
    props: "",
    note: "Караван из 3–5 кораблей. Атакует слабых, с равными торгуется или бежит. Отступает при HI ≤ 10. Целый трофей приносит 1d5 Грузов.",
    nodes: [
      {"kind":"drive","name":"Трофейный двигатель (как Двигатель образца «Станки» класса 3f)","props":"Особое"},
      {"kind":"gellar","name":"Фазовое поле"},
      {"kind":"warp","name":"Потоки Вперёдсмотрящего Глаза стриксис","props":"Xenotech (Stryxis/D), Scent in Warp (+1), Особое"},
      {"kind":"voidShield","name":"Массив призрачного поля стриксис","props":"Xenotech (Stryxis/D)"},
      {"kind":"bridge","name":"Трофейный торговый мостик","props":"Archeotech, Maneuverable (+5), Control Features (+10/Command, Charm, Intimidate, Deceive)"},
      {"kind":"lifeSustainer","name":"Система жизнеобеспечения «M-1.r»","props":"Enduring Spirit (-1)"},
      {"kind":"quarters","name":"Отсеки кабальных рабочих","props":"High Spirit (-5)"},
      {"kind":"augur","name":"Сканер дальней пустоты «Призрачный глаз» стриксис","props":"External, Xenotech (Stryxis/D), Особое"},
      {"kind":"supplemental","name":"Среда обитания стриксис","props":"Enduring Spirit (-2), PC (2; ксеносы), Control Features (+10/Charm с ксеносами на борту)"},
      {"kind":"supplemental","name":"Меновые трюмы","props":"LC (5)"},
      {"kind":"supplemental","name":"Обзорный купол","props":"High Spirit (+1)"}
    ],
    weapons: [
      {"name":"Бортовые макроорудия Призрачного Света","arcs":["star","port"],"count":2,"type":"macrobattery","power":12,"range":5,"strength":6,"damage":"1d10+2","crit":6,"props":"Xenotech (Stryxis/D), Lifetaker (1)"},
      {"name":"Макроорудия Призрачного Света","arcs":["dorsal","keel"],"count":2,"type":"macrobattery","power":8,"range":5,"strength":4,"damage":"1d10+2","crit":6,"props":"Xenotech (Stryxis/D), Lifetaker (1)"}
    ]
  },
  {
    id: "butcher", page: 232, group: "Рак’гол", type: "transport",
    name: "«Мясник» / Butcher", hull: "«Мясник»",
    stats: {"spd":5,"mn":-5,"dt":8,"arm":16,"vs":1,"hi":35,"tr":2,"hdw":6,"turn":"90°","wc":"Н2, К2","spc":[37,37],"power":[35,39],"lc":37,"pc":3,"cp":100,"cm":100,"cr":30},
    props: "",
    note: "Выпускает суда и абордажные торпеды издалека, затем бомбит с низкой орбиты и высаживает штурмовые суда.",
    nodes: [
      {"kind":"drive","name":"Прерывистый ядерный двигатель"},
      {"kind":"gellar","name":"Талисманы от варпа"},
      {"kind":"warp","name":"Варп-двигатель чужих"},
      {"kind":"voidShield","name":"Одиночный массив пустотных щитов"},
      {"kind":"bridge","name":"Мостик главы выводка","props":"Control Features (+10/Tech-Use при ремонте, пока мостик цел)"},
      {"kind":"lifeSustainer","name":"Радиационно-паровая система жизнеобеспечения","props":"Enduring Spirit (-1)"},
      {"kind":"quarters","name":"Норы выводка","props":"Enduring Spirit (+1), Internal Defense (+5)"},
      {"kind":"augur","name":"Авгур «Зрящий в пустоту»","props":"External, RNG 20"},
      {"kind":"supplemental","name":"Боевой когитатор выводка","props":"Aimer (+5), Xenotech (Rak’gol/D)"},
      {"kind":"supplemental","name":"Ловчие системы выводка","props":"Internal Defense (+10), Tempered Flesh (+1), Xenotech (Rak’gol/D)"}
    ],
    weapons: [
      {"name":"Воющие пушки","arcs":["prow"],"count":1,"type":"macrobattery","power":5,"range":4,"strength":7,"damage":"1d5+3","crit":5,"props":"Xenotech (Rak’gol/D), Barrage (2)"},
      {"name":"Трубящий торпедный аппарат","arcs":["prow"],"count":1,"type":"torpedo","power":2,"range":60,"strength":2,"damage":"2d10+11","crit":0,"props":"Explosive, Penetrating (Void Shields); абордажные торпеды, SPD 10, Terminal Penetration (2)"},
      {"name":"2 трюмных ангарных отсека","arcs":["keel"],"count":2,"type":"bay","power":1,"range":0,"strength":2,"damage":"","crit":0,"props":"Maneuverable (-5); эскадрильи «Кровавый свежеватель»"}
    ]
  },
  {
    id: "mauler", page: 232, group: "Рак’гол", type: "frigate",
    name: "«Мучитель» / Mauler", hull: "«Мучитель»",
    stats: {"spd":8,"mn":2,"dt":14,"arm":17,"vs":1,"hi":45,"tr":2,"hdw":7,"turn":"90°","wc":"Н2, НП1","spc":[44,44],"power":[38,49],"lc":44,"pc":4,"cp":100,"cm":100,"cr":40},
    props: "",
    note: "Стреляет торпедами издалека, затем сближается для огня пушками. В эскадре держит вторую линию.",
    nodes: [
      {"kind":"drive","name":"Прерывистый ядерный двигатель"},
      {"kind":"gellar","name":"Талисманы от варпа"},
      {"kind":"warp","name":"Варп-двигатель чужих"},
      {"kind":"voidShield","name":"Одиночный массив пустотных щитов"},
      {"kind":"bridge","name":"Мостик главы выводка","props":"Control Features (+10/Tech-Use при ремонте, пока мостик цел)"},
      {"kind":"lifeSustainer","name":"Радиационно-паровая система жизнеобеспечения","props":"Enduring Spirit (-1)"},
      {"kind":"quarters","name":"Норы выводка","props":"Enduring Spirit (+1), Internal Defense (+5)"},
      {"kind":"augur","name":"Авгур «Зрящий в пустоту»","props":"External, RNG 20"},
      {"kind":"supplemental","name":"Боевой когитатор выводка","props":"Aimer (+5), Xenotech (Rak’gol/D)"},
      {"kind":"supplemental","name":"Ловчие системы выводка","props":"Internal Defense (+10), Tempered Flesh (+1), Xenotech (Rak’gol/D)"}
    ],
    weapons: [
      {"name":"Воющие пушки","arcs":["prow"],"count":1,"type":"macrobattery","power":5,"range":4,"strength":7,"damage":"1d5+3","crit":5,"props":"Xenotech (Rak’gol/D), Barrage (2)"},
      {"name":"Воющие пушки","arcs":["dorsal"],"count":1,"type":"macrobattery","power":5,"range":4,"strength":7,"damage":"1d5+3","crit":5,"props":"Xenotech (Rak’gol/D), Barrage (2)"},
      {"name":"Многоствольный трубящий торпедный аппарат","arcs":["prow"],"count":1,"type":"torpedo","power":2,"range":60,"strength":5,"damage":"2d10+11","crit":0,"props":"Explosive, Penetrating (Void Shields); абордажные торпеды, SPD 10, Terminal Penetration (2); запас 30 торпед"}
    ]
  },
  {
    id: "mangler", page: 233, group: "Рак’гол", type: "lightCruiser",
    name: "«Истязатель» / Mangler", hull: "«Истязатель»",
    stats: {"spd":7,"mn":1,"dt":12,"arm":17,"vs":1,"hi":55,"tr":3,"hdw":7,"turn":"45°","wc":"Н3, К1","spc":[54,54],"power":[51,64],"lc":54,"pc":5,"cp":100,"cm":100,"cr":40},
    props: "",
    note: "Ведёт за собой 1–3 «Мясников» или «Мучителей».",
    nodes: [
      {"kind":"drive","name":"Прерывистый ядерный двигатель"},
      {"kind":"gellar","name":"Талисманы от варпа"},
      {"kind":"warp","name":"Варп-двигатель чужих"},
      {"kind":"voidShield","name":"Одиночный массив пустотных щитов"},
      {"kind":"bridge","name":"Мостик главы выводка","props":"Control Features (+10/Tech-Use при ремонте, пока мостик цел)"},
      {"kind":"lifeSustainer","name":"Радиационно-паровая система жизнеобеспечения","props":"Enduring Spirit (-1)"},
      {"kind":"quarters","name":"Норы выводка","props":"Enduring Spirit (+1), Internal Defense (+5)"},
      {"kind":"augur","name":"Авгур «Зрящий в пустоту»","props":"External, RNG 20"},
      {"kind":"supplemental","name":"Боевой когитатор выводка","props":"Aimer (+5), Xenotech (Rak’gol/D)"},
      {"kind":"supplemental","name":"Ловчие системы выводка","props":"Internal Defense (+10), Tempered Flesh (+1), Xenotech (Rak’gol/D)"}
    ],
    weapons: [
      {"name":"2 воющие пушки","arcs":["prow"],"count":2,"type":"macrobattery","power":5,"range":4,"strength":7,"damage":"1d5+3","crit":5,"props":"Xenotech (Rak’gol/D), Barrage (2)"},
      {"name":"Ревущий лучемёт","arcs":["prow"],"count":1,"type":"lance","power":10,"range":5,"strength":3,"damage":"1d10+1","crit":3,"props":"Xenotech (Rak’gol/D), Penetrating (Armour), Barrage (2)"},
      {"name":"Взлётная палуба","arcs":["keel"],"count":1,"type":"bay","power":1,"range":0,"strength":1,"damage":"","crit":0,"props":"Эскадрильи «Кровавый свежеватель»"}
    ]
  },
  {
    id: "kroot-warsphere", page: 233, group: "Крууты", type: "battleship",
    name: "Боевая сфера круутов / Kroot Warsphere", hull: "Боевая сфера круутов",
    stats: {"spd":2,"mn":20,"dt":10,"arm":20,"vs":2,"hi":140,"tr":3,"hdw":4,"turn":"—","wc":"Н2, К10, ПБ1, ЛБ1","spc":[95,95],"power":[86,101],"lc":95,"pc":9,"cp":100,"cm":104,"cr":40},
    props: "Internal Defense (+15), Control Features (+30/Command при абордаже и Ударил-отступил)",
    note: "Посадка при HI ≥ 50%, взлёт при HI ≥ 75%. Вместо крита теряет 5 HI. Потери CP уменьшаются на 5, минимум 1. Каждый СХ идёт прямо на 2 ПЕ, затем смещается в любом направлении на 1 ПЕ за Успех Operate (Voidship)(I) + MN +0, максимум 3 ПЕ. Не поворачивает. По одной цели бьют до шести из восьми килевых батарей, помимо орудий «Мезоа» на Н и К. Защита +15 учтена однократно.",
    nodes: [
      {"kind":"drive","name":"Двигатели сферы"},
      {"kind":"gellar","name":"Поле варп-скольжения, часть варп-двигателя"},
      {"kind":"warp","name":"Двигатель варп-скольжения"},
      {"kind":"voidShield","name":"Щиты сферы"},
      {"kind":"bridge","name":"Шесть мостиков формирователей","props":"Aimer (+5), Control Features (+5/Command), Robust Design (3)"},
      {"kind":"lifeSustainer","name":"Водорослевые сады-гнёзда"},
      {"kind":"quarters","name":"Общинные ярусы"},
      {"kind":"augur","name":"Всесторонний астросенсорный узел","props":"External, RNG 20"},
      {"kind":"supplemental","name":"Загоны добычи","props":"High Spirit (+1), Travel Supplies (+2), Harvest (2)"},
      {"kind":"supplemental","name":"Охотничьи ямы","props":"High Spirit (+3)"}
    ],
    weapons: [
      {"name":"8 круутских макробатарей","arcs":["keel"],"count":8,"type":"macrobattery","power":4,"range":6,"strength":3,"damage":"1d10+2","crit":5},
      {"name":"2 круутские макробатареи","arcs":["prow"],"count":2,"type":"macrobattery","power":4,"range":5,"strength":4,"damage":"1d10+3","crit":5},
      {"name":"2 круутские макробатареи","arcs":["keel"],"count":2,"type":"macrobattery","power":4,"range":5,"strength":4,"damage":"1d10+3","crit":5},
      {"name":"2 абордажные палубы","arcs":["star","port"],"count":2,"type":"bay","power":1,"range":0,"strength":2,"damage":"","crit":0,"props":"Абордажные баркасы круутов"}
    ]
  },
  {
    id: "hellebore-class-frigate", page: 234, group: "Эльдар", type: "frigate",
    name: "Фрегат класса «Чемерица» / Hellebore Class Frigate", hull: "Фрегат класса «Чемерица»",
    stats: {"spd":14,"mn":42,"dt":25,"arm":14,"vs":0,"hi":25,"tr":1,"hdw":10,"turn":"90°","wc":"Н2, НП1","spc":[19,19],"power":[38,54],"lc":19,"pc":1,"cp":100,"cm":100,"cr":50},
    props: "",
    note: "Тяжёлый фрегат с носовым лэнсом и торпедами.",
    nodes: [
      {"kind":"drive","name":"Солнечные паруса эльдар «Аконит»","props":"Xenotech (Eldar/D), External, Self-Sustaining, Shooting On The Move, Fast (+2), Maneuverable (+5)"},
      {"kind":"voidShield","name":"Голополе эльдар","props":"Xenotech (Eldar/D), Особое, Replacer (Пустотные щиты)"},
      {"kind":"bridge","name":"Мостик провидцев","props":"Control Features (+10/Tech-Use при ремонте, пока мостик цел)"},
      {"kind":"lifeSustainer","name":"Психокостяные контуры"},
      {"kind":"quarters","name":"Покои экипажа"},
      {"kind":"augur","name":"Рунные авгуры","props":"External, RNG 20"},
      {"kind":"supplemental","name":"Кристаллические фокусирующие линзы","props":"Long Range (+2; лэнсы), Xenotech (Eldar/D)"},
      {"kind":"supplemental","name":"Рунный когитатор наведения","props":"Aimer (+5), Xenotech (Eldar/D)"}
    ],
    weapons: [
      {"name":"Пульсарный лэнс","arcs":["prow"],"count":1,"type":"lance","power":10,"range":8,"strength":1,"damage":"1d10+4","crit":3,"props":"Xenotech (Eldar/D), Penetrating (Armour), Особое"},
      {"name":"Батарея звёздных пушек","arcs":["dorsal"],"count":1,"type":"macrobattery","power":5,"range":6,"strength":4,"damage":"1d10+2","crit":4,"props":"Xenotech (Eldar/D), Aimer (+10)"},
      {"name":"Торпедные аппараты","arcs":["prow"],"count":1,"type":"torpedo","power":1,"range":60,"strength":5,"damage":"2d10+10","crit":8,"props":"Xenotech (Eldar/D), Holo-Shrouded, Special Ammunition (нейтронные торпеды эльдар), Особое; нейтронные торпеды, SPD 12, Terminal Penetration (4)"}
    ]
  },
  {
    id: "hemlock-class-destroyer", page: 234, group: "Эльдар", type: "frigate",
    name: "Эсминец класса «Болиголов» / Hemlock Class Destroyer", hull: "Эсминец класса «Болиголов»",
    stats: {"spd":15,"mn":40,"dt":20,"arm":12,"vs":0,"hi":18,"tr":1,"hdw":11,"turn":"90°","wc":"Н1","spc":[13,13],"power":[32,54],"lc":13,"pc":1,"cp":100,"cm":100,"cr":40},
    props: "",
    note: "Эсминец для быстрых ударов одиночным пульсарным лэнсом.",
    nodes: [
      {"kind":"drive","name":"Солнечные паруса эльдар «Аконит»","props":"Xenotech (Eldar/D), External, Self-Sustaining, Shooting On The Move, Fast (+2), Maneuverable (+5)"},
      {"kind":"voidShield","name":"Голополе эльдар","props":"Xenotech (Eldar/D), Особое, Replacer (Пустотные щиты)"},
      {"kind":"bridge","name":"Мостик провидцев","props":"Control Features (+10/Tech-Use при ремонте, пока мостик цел)"},
      {"kind":"lifeSustainer","name":"Психокостяные контуры"},
      {"kind":"quarters","name":"Покои экипажа"},
      {"kind":"augur","name":"Рунные авгуры","props":"External, RNG 20"},
      {"kind":"supplemental","name":"Кристаллические фокусирующие линзы","props":"Long Range (+2; лэнсы), Xenotech (Eldar/D)"},
      {"kind":"supplemental","name":"Рунный когитатор наведения","props":"Aimer (+5), Xenotech (Eldar/D)"}
    ],
    weapons: [
      {"name":"Пульсарный лэнс","arcs":["prow"],"count":1,"type":"lance","power":10,"range":8,"strength":1,"damage":"1d10+4","crit":3,"props":"Xenotech (Eldar/D), Penetrating (Armour), Особое"}
    ]
  },
  {
    id: "nightshade-class-destroyer", page: 234, group: "Эльдар", type: "frigate",
    name: "Эсминец класса «Белладонна» / Nightshade Class Destroyer", hull: "Эсминец класса «Белладонна»",
    stats: {"spd":14,"mn":45,"dt":24,"arm":14,"vs":0,"hi":20,"tr":1,"hdw":10,"turn":"90°","wc":"Н2","spc":[17,17],"power":[26,54],"lc":17,"pc":1,"cp":100,"cm":101,"cr":40},
    props: "",
    note: "Выходит в торпедную атаку под прикрытием голополя.",
    nodes: [
      {"kind":"drive","name":"Солнечные паруса эльдар «Аконит»","props":"Xenotech (Eldar/D), External, Self-Sustaining, Shooting On The Move, Fast (+2), Maneuverable (+5)"},
      {"kind":"voidShield","name":"Голополе эльдар","props":"Xenotech (Eldar/D), Особое, Replacer (Пустотные щиты)"},
      {"kind":"bridge","name":"Мостик провидцев","props":"Control Features (+10/Tech-Use при ремонте, пока мостик цел)"},
      {"kind":"lifeSustainer","name":"Психокостяные контуры"},
      {"kind":"quarters","name":"Покои экипажа"},
      {"kind":"augur","name":"Рунные авгуры","props":"External, RNG 20"},
      {"kind":"supplemental","name":"Рунный когитатор наведения","props":"Aimer (+5), Xenotech (Eldar/D)"},
      {"kind":"supplemental","name":"Звёздный купол","props":"High Spirit (+1), Xenotech (Eldar/D)"}
    ],
    weapons: [
      {"name":"Батарея звёздных пушек","arcs":["prow"],"count":1,"type":"macrobattery","power":5,"range":6,"strength":4,"damage":"1d10+2","crit":4,"props":"Xenotech (Eldar/D), Aimer (+10)"},
      {"name":"Торпедные аппараты","arcs":["prow"],"count":1,"type":"torpedo","power":1,"range":60,"strength":5,"damage":"2d10+10","crit":8,"props":"Xenotech (Eldar/D), Holo-Shrouded, Special Ammunition (нейтронные торпеды эльдар), Особое; нейтронные торпеды, SPD 12, Terminal Penetration (4)"}
    ]
  },
  {
    id: "aconite-class-frigate", page: 235, group: "Эльдар", type: "frigate",
    name: "Фрегат класса «Аконит» / Aconite Class Frigate", hull: "Фрегат класса «Аконит»",
    stats: {"spd":14,"mn":45,"dt":25,"arm":14,"vs":0,"hi":20,"tr":1,"hdw":10,"turn":"90°","wc":"НП1","spc":[14,14],"power":[25,54],"lc":14,"pc":1,"cp":100,"cm":101,"cr":50},
    props: "",
    note: "Корсарский фрегат со звёздными пушками.",
    nodes: [
      {"kind":"drive","name":"Солнечные паруса эльдар «Аконит»","props":"Xenotech (Eldar/D), External, Self-Sustaining, Shooting On The Move, Fast (+2), Maneuverable (+5)"},
      {"kind":"voidShield","name":"Голополе эльдар","props":"Xenotech (Eldar/D), Особое, Replacer (Пустотные щиты)"},
      {"kind":"bridge","name":"Мостик провидцев","props":"Control Features (+10/Tech-Use при ремонте, пока мостик цел)"},
      {"kind":"lifeSustainer","name":"Психокостяные контуры"},
      {"kind":"quarters","name":"Покои экипажа"},
      {"kind":"augur","name":"Рунные авгуры","props":"External, RNG 20"},
      {"kind":"supplemental","name":"Рунный когитатор наведения","props":"Aimer (+5), Xenotech (Eldar/D)"},
      {"kind":"supplemental","name":"Звёздный купол","props":"High Spirit (+1), Xenotech (Eldar/D)"}
    ],
    weapons: [
      {"name":"Батарея звёздных пушек","arcs":["dorsal"],"count":1,"type":"macrobattery","power":5,"range":6,"strength":4,"damage":"1d10+2","crit":4,"props":"Xenotech (Eldar/D), Aimer (+10)"}
    ]
  },
  {
    id: "aurora-class-light-cruiser", page: 235, group: "Эльдар", type: "lightCruiser",
    name: "Лёгкий крейсер класса «Аврора» / Aurora Class Light Cruiser", hull: "Лёгкий крейсер класса «Аврора»",
    stats: {"spd":14,"mn":43,"dt":20,"arm":15,"vs":0,"hi":48,"tr":2,"hdw":10,"turn":"45°","wc":"Н3","spc":[22,22],"power":[46,74],"lc":22,"pc":2,"cp":100,"cm":100,"cr":40},
    props: "",
    note: "Корсарский крейсер для совместного залпа лэнсами и торпедами.",
    nodes: [
      {"kind":"drive","name":"Солнечные паруса эльдар «Аконит»","props":"Xenotech (Eldar/D), External, Self-Sustaining, Shooting On The Move, Fast (+1), Maneuverable (+3)"},
      {"kind":"voidShield","name":"Голополе эльдар","props":"Xenotech (Eldar/D), Особое, Replacer (Пустотные щиты)"},
      {"kind":"bridge","name":"Мостик провидцев","props":"Control Features (+10/Tech-Use при ремонте, пока мостик цел)"},
      {"kind":"lifeSustainer","name":"Психокостяные контуры"},
      {"kind":"quarters","name":"Покои экипажа"},
      {"kind":"augur","name":"Рунные авгуры","props":"External, RNG 20"},
      {"kind":"supplemental","name":"Кристаллические фокусирующие линзы","props":"Long Range (+2; лэнсы), Xenotech (Eldar/D)"},
      {"kind":"supplemental","name":"Рунный когитатор наведения","props":"Aimer (+5), Xenotech (Eldar/D)"}
    ],
    weapons: [
      {"name":"2 пульсарных лэнса","arcs":["prow"],"count":2,"type":"lance","power":10,"range":8,"strength":1,"damage":"1d10+4","crit":3,"props":"Xenotech (Eldar/D), Penetrating (Armour), Особое"},
      {"name":"Торпедные аппараты","arcs":["prow"],"count":1,"type":"torpedo","power":1,"range":60,"strength":5,"damage":"2d10+10","crit":8,"props":"Xenotech (Eldar/D), Holo-Shrouded, Special Ammunition (нейтронные торпеды эльдар), Особое; нейтронные торпеды, SPD 12, Terminal Penetration (4)"}
    ]
  },
  {
    id: "solaris-class-light-cruiser", page: 236, group: "Эльдар", type: "lightCruiser",
    name: "Лёгкий крейсер класса «Солярис» / Solaris Class Light Cruiser", hull: "Лёгкий крейсер класса «Солярис»",
    stats: {"spd":14,"mn":43,"dt":20,"arm":15,"vs":0,"hi":48,"tr":2,"hdw":10,"turn":"45°","wc":"Н3","spc":[23,23],"power":[35,74],"lc":23,"pc":2,"cp":100,"cm":101,"cr":40},
    props: "",
    note: "Прорывается сквозь строй и атакует в упор с носа. Лётная палуба позволяет запускать суда во всех направлениях.",
    nodes: [
      {"kind":"drive","name":"Солнечные паруса эльдар «Аконит»","props":"Xenotech (Eldar/D), External, Self-Sustaining, Shooting On The Move, Fast (+1), Maneuverable (+3)"},
      {"kind":"voidShield","name":"Голополе эльдар","props":"Xenotech (Eldar/D), Особое, Replacer (Пустотные щиты)"},
      {"kind":"bridge","name":"Мостик провидцев","props":"Control Features (+10/Tech-Use при ремонте, пока мостик цел)"},
      {"kind":"lifeSustainer","name":"Психокостяные контуры"},
      {"kind":"quarters","name":"Покои экипажа"},
      {"kind":"augur","name":"Рунные авгуры","props":"External, RNG 20"},
      {"kind":"supplemental","name":"Рунный когитатор наведения","props":"Aimer (+5), Xenotech (Eldar/D)"},
      {"kind":"supplemental","name":"Звёздный купол","props":"High Spirit (+1), Xenotech (Eldar/D)"}
    ],
    weapons: [
      {"name":"2 батареи звёздных пушек","arcs":["prow"],"count":2,"type":"macrobattery","power":5,"range":6,"strength":4,"damage":"1d10+2","crit":4,"props":"Xenotech (Eldar/D), Aimer (+10)"},
      {"name":"Лётная палуба","arcs":["prow"],"count":1,"type":"bay","power":1,"range":0,"strength":1,"damage":"","crit":0,"props":"Запуск в любую сторону; истребители «Тёмная Звезда», бомбардировщики «Орёл»"}
    ]
  },
  {
    id: "eclipse-class-cruiser", page: 236, group: "Эльдар", type: "cruiser",
    name: "Крейсер класса «Затмение» / Eclipse Class Cruiser", hull: "Крейсер класса «Затмение»",
    stats: {"spd":9,"mn":22,"dt":25,"arm":15,"vs":0,"hi":60,"tr":2,"hdw":8,"turn":"45°","wc":"Н2, ПБ1, ЛБ1","spc":[25,25],"power":[46,94],"lc":25,"pc":2,"cp":100,"cm":100,"cr":50},
    props: "",
    note: "Корсарский крейсер с двумя лэнсами и двумя палубами.",
    nodes: [
      {"kind":"drive","name":"Солнечные паруса эльдар «Аконит»","props":"Xenotech (Eldar/D), External, Self-Sustaining, Shooting On The Move, Fast (+1), Maneuverable (+3)"},
      {"kind":"voidShield","name":"Голополе эльдар","props":"Xenotech (Eldar/D), Особое, Replacer (Пустотные щиты)"},
      {"kind":"bridge","name":"Мостик провидцев","props":"Control Features (+10/Tech-Use при ремонте, пока мостик цел)"},
      {"kind":"lifeSustainer","name":"Психокостяные контуры"},
      {"kind":"quarters","name":"Покои экипажа"},
      {"kind":"augur","name":"Рунные авгуры","props":"External, RNG 20"},
      {"kind":"supplemental","name":"Кристаллические фокусирующие линзы","props":"Long Range (+2; лэнсы), Xenotech (Eldar/D)"},
      {"kind":"supplemental","name":"Рунный когитатор наведения","props":"Aimer (+5), Xenotech (Eldar/D)"}
    ],
    weapons: [
      {"name":"2 пульсарных лэнса","arcs":["prow"],"count":2,"type":"lance","power":10,"range":8,"strength":1,"damage":"1d10+4","crit":3,"props":"Xenotech (Eldar/D), Penetrating (Armour), Особое"},
      {"name":"Лётная палуба","arcs":["star","port"],"count":2,"type":"bay","power":1,"range":0,"strength":2,"damage":"","crit":0,"props":"Истребители «Тёмная Звезда», бомбардировщики «Орёл»"}
    ]
  },
  {
    id: "shadow-class-cruiser", page: 237, group: "Эльдар", type: "cruiser",
    name: "Крейсер класса «Тень» / Shadow Class Cruiser", hull: "Крейсер класса «Тень»",
    stats: {"spd":9,"mn":26,"dt":20,"arm":15,"vs":0,"hi":60,"tr":2,"hdw":8,"turn":"45°","wc":"Н4","spc":[26,26],"power":[39,94],"lc":26,"pc":2,"cp":100,"cm":101,"cr":50},
    props: "",
    note: "Крейсер с тяжёлым носовым залпом.",
    nodes: [
      {"kind":"drive","name":"Солнечные паруса эльдар «Аконит»","props":"Xenotech (Eldar/D), External, Self-Sustaining, Shooting On The Move, Fast (+1), Maneuverable (+3)"},
      {"kind":"voidShield","name":"Голополе эльдар","props":"Xenotech (Eldar/D), Особое, Replacer (Пустотные щиты)"},
      {"kind":"bridge","name":"Мостик провидцев","props":"Control Features (+10/Tech-Use при ремонте, пока мостик цел)"},
      {"kind":"lifeSustainer","name":"Психокостяные контуры"},
      {"kind":"quarters","name":"Покои экипажа"},
      {"kind":"augur","name":"Рунные авгуры","props":"External, RNG 20"},
      {"kind":"supplemental","name":"Рунный когитатор наведения","props":"Aimer (+5), Xenotech (Eldar/D)"},
      {"kind":"supplemental","name":"Звёздный купол","props":"High Spirit (+1), Xenotech (Eldar/D)"}
    ],
    weapons: [
      {"name":"3 батареи звёздных пушек","arcs":["prow"],"count":3,"type":"macrobattery","power":5,"range":6,"strength":4,"damage":"1d10+2","crit":4,"props":"Xenotech (Eldar/D), Aimer (+10)"},
      {"name":"Торпедные аппараты","arcs":["prow"],"count":1,"type":"torpedo","power":1,"range":60,"strength":5,"damage":"2d10+10","crit":8,"props":"Xenotech (Eldar/D), Holo-Shrouded, Special Ammunition (нейтронные торпеды эльдар), Особое; нейтронные торпеды, SPD 12, Terminal Penetration (4)"}
    ]
  },
  {
    id: "shadowhunter-class-escort", page: 237, group: "Эльдар", type: "raider",
    name: "Рейдер класса «Теневой охотник» / Shadowhunter Class Escort", hull: "Рейдер класса «Теневой охотник»",
    stats: {"spd":15,"mn":50,"dt":20,"arm":14,"vs":0,"hi":15,"tr":1,"hdw":11,"turn":"90°","wc":"Н1","spc":[15,15],"power":[29,54],"lc":15,"pc":1,"cp":100,"cm":100,"cr":40},
    props: "",
    note: "Вместо батареи звёздных пушек можно поставить один фантомный лэнс.",
    nodes: [
      {"kind":"drive","name":"Солнечные паруса эльдар «Аконит»","props":"Xenotech (Eldar/D), External, Self-Sustaining, Shooting On The Move, Fast (+2), Maneuverable (+5)"},
      {"kind":"voidShield","name":"Голополе эльдар","props":"Xenotech (Eldar/D), Особое, Replacer (Пустотные щиты)"},
      {"kind":"bridge","name":"Мостик провидцев","props":"Control Features (+10/Tech-Use при ремонте, пока мостик цел)"},
      {"kind":"lifeSustainer","name":"Психокостяные контуры"},
      {"kind":"quarters","name":"Покои экипажа"},
      {"kind":"augur","name":"Рунные авгуры","props":"External, RNG 20"},
      {"kind":"supplemental","name":"Кристаллические фокусирующие линзы","props":"Long Range (+2; лэнсы), Xenotech (Eldar/D)"},
      {"kind":"supplemental","name":"Рунный когитатор наведения","props":"Aimer (+5), Xenotech (Eldar/D)"}
    ],
    weapons: [
      {"name":"Батарея звёздных пушек","arcs":["prow"],"count":1,"type":"macrobattery","power":5,"range":6,"strength":4,"damage":"1d10+2","crit":4,"props":"Xenotech (Eldar/D), Aimer (+10)"},
      {"name":"Фантомный лэнс","arcs":["prow"],"count":1,"type":"lance","power":6,"range":8,"strength":1,"damage":"1d10+2","crit":3,"props":"Xenotech (Eldar/D), Penetrating (Armour), Особое"}
    ]
  },
  {
    id: "wraithship", page: 237, group: "Эльдар", type: "lightCruiser",
    name: "Призрачный корабль / Wraithship", hull: "Призрачный корабль",
    stats: {"spd":8,"mn":24,"dt":20,"arm":18,"vs":0,"hi":55,"tr":2,"hdw":7,"turn":"45°","wc":"Н3, ПБ1, ЛБ1","spc":[26,26],"power":[42,74],"lc":26,"pc":2,"cp":100,"cm":100,"cr":50},
    props: "",
    note: "Лёгкий крейсер мира-корабля. Им управляют духи.",
    nodes: [
      {"kind":"drive","name":"Солнечные паруса эльдар «Аконит»","props":"Xenotech (Eldar/D), External, Self-Sustaining, Shooting On The Move, Fast (+1), Maneuverable (+3)"},
      {"kind":"voidShield","name":"Голополе эльдар","props":"Xenotech (Eldar/D), Особое, Replacer (Пустотные щиты)"},
      {"kind":"bridge","name":"Мостик провидцев","props":"Control Features (+10/Tech-Use при ремонте, пока мостик цел)"},
      {"kind":"lifeSustainer","name":"Психокостяные контуры"},
      {"kind":"quarters","name":"Покои экипажа"},
      {"kind":"augur","name":"Рунные авгуры","props":"External, RNG 20"},
      {"kind":"supplemental","name":"Кристаллические фокусирующие линзы","props":"Long Range (+2; лэнсы), Xenotech (Eldar/D)"},
      {"kind":"supplemental","name":"Рунный когитатор наведения","props":"Aimer (+5), Xenotech (Eldar/D)"}
    ],
    weapons: [
      {"name":"Батарея звёздных пушек","arcs":["prow"],"count":1,"type":"macrobattery","power":5,"range":6,"strength":4,"damage":"1d10+2","crit":4,"props":"Xenotech (Eldar/D), Aimer (+10)"},
      {"name":"Пульсарный лэнс","arcs":["prow"],"count":1,"type":"lance","power":10,"range":8,"strength":1,"damage":"1d10+4","crit":3,"props":"Xenotech (Eldar/D), Penetrating (Armour), Особое"},
      {"name":"Лётная палуба","arcs":["star","port"],"count":2,"type":"bay","power":1,"range":0,"strength":1,"damage":"","crit":0,"props":"Истребители «Тёмная Звезда», бомбардировщики «Орёл»"},
      {"name":"Торпедные аппараты","arcs":["prow"],"count":1,"type":"torpedo","power":1,"range":60,"strength":5,"damage":"2d10+10","crit":8,"props":"Xenotech (Eldar/D), Holo-Shrouded, Special Ammunition (нейтронные торпеды эльдар), Особое; нейтронные торпеды, SPD 12, Terminal Penetration (4)"}
    ]
  },
  {
    id: "dragonship", page: 238, group: "Эльдар", type: "cruiser",
    name: "Дракон / Dragonship", hull: "Дракон",
    stats: {"spd":8,"mn":20,"dt":18,"arm":18,"vs":0,"hi":60,"tr":2,"hdw":7,"turn":"45°","wc":"Н3, ПБ1, ЛБ1","spc":[28,28],"power":[42,94],"lc":28,"pc":2,"cp":100,"cm":100,"cr":50},
    props: "",
    note: "Крейсер из призрачной кости мира-корабля.",
    nodes: [
      {"kind":"drive","name":"Солнечные паруса эльдар «Аконит»","props":"Xenotech (Eldar/D), External, Self-Sustaining, Shooting On The Move, Fast (+1), Maneuverable (+3)"},
      {"kind":"voidShield","name":"Голополе эльдар","props":"Xenotech (Eldar/D), Особое, Replacer (Пустотные щиты)"},
      {"kind":"bridge","name":"Мостик провидцев","props":"Control Features (+10/Tech-Use при ремонте, пока мостик цел)"},
      {"kind":"lifeSustainer","name":"Психокостяные контуры"},
      {"kind":"quarters","name":"Покои экипажа"},
      {"kind":"augur","name":"Рунные авгуры","props":"External, RNG 20"},
      {"kind":"supplemental","name":"Кристаллические фокусирующие линзы","props":"Long Range (+2; лэнсы), Xenotech (Eldar/D)"},
      {"kind":"supplemental","name":"Рунный когитатор наведения","props":"Aimer (+5), Xenotech (Eldar/D)"}
    ],
    weapons: [
      {"name":"Батарея звёздных пушек","arcs":["prow"],"count":1,"type":"macrobattery","power":5,"range":6,"strength":4,"damage":"1d10+2","crit":4,"props":"Xenotech (Eldar/D), Aimer (+10)"},
      {"name":"Пульсарный лэнс","arcs":["prow"],"count":1,"type":"lance","power":10,"range":8,"strength":1,"damage":"1d10+4","crit":3,"props":"Xenotech (Eldar/D), Penetrating (Armour), Особое"},
      {"name":"Лётная палуба","arcs":["star","port"],"count":2,"type":"bay","power":1,"range":0,"strength":2,"damage":"","crit":0,"props":"Истребители «Тёмная Звезда», бомбардировщики «Орёл»"},
      {"name":"Торпедные аппараты","arcs":["prow"],"count":1,"type":"torpedo","power":1,"range":60,"strength":5,"damage":"2d10+10","crit":8,"props":"Xenotech (Eldar/D), Holo-Shrouded, Special Ammunition (нейтронные торпеды эльдар), Особое; нейтронные торпеды, SPD 12, Terminal Penetration (4)"}
    ]
  },
  {
    id: "torture-class-cruiser", page: 239, group: "Друкхари", type: "cruiser",
    name: "Крейсер класса «Пытка» / Torture Class Cruiser", hull: "Крейсер класса «Пытка»",
    stats: {"spd":9,"mn":28,"dt":25,"arm":19,"vs":0,"hi":60,"tr":1,"hdw":8,"turn":"45°","wc":"Н2, ПБ1, ЛБ1","spc":[33,33],"power":[40,94],"lc":33,"pc":13,"cp":100,"cm":96,"cr":50},
    props: "",
    note: "Два носовых узла на выбор. Пусковые палубы находятся на обоих бортах.",
    nodes: [
      {"kind":"drive","name":"Солнечные паруса эльдар «Аконит»","props":"Xenotech (Eldar/D), External, Self-Sustaining, Shooting On The Move, Fast (+1), Maneuverable (+3)"},
      {"kind":"voidShield","name":"Генератор теневого поля","props":"Xenotech (Drukhari/D), Void Shadow (+20/+20), Replacer (Пустотные щиты), Особое (стрельба по кораблю получает -20, Ударил-отступил против него — -30)"},
      {"kind":"bridge","name":"Мостик архонта","props":"Aimer (+5), Control Features (+5/Command), Robust Design (3)"},
      {"kind":"lifeSustainer","name":"Жизнеобеспечение друкхари (как Система жизнеобеспечения «M-1.r»)","props":"Enduring Spirit (-1)"},
      {"kind":"quarters","name":"Каюты рабов","props":"High Spirit (-5)"},
      {"kind":"augur","name":"Сенсоры друкхари (как Комплекс авгуров «M-201.b»)","props":"External"},
      {"kind":"supplemental","name":"Пыточные камеры","props":"High Spirit (+1), PC (10; рабы/заключённые), Control Features (+5/Intimidate в Длительных Действиях), Control Features (+10/Inf и Commerce при торговле рабами, если клети не пусты), Особое (каждый занятый PC — 50 едоков, а не 100)"},
      {"kind":"supplemental","name":"Кристаллические фокусирующие линзы","props":"Long Range (+2; лэнсы), Xenotech (Eldar/D)"},
      {"kind":"supplemental","name":"Рунный когитатор наведения","props":"Aimer (+5), Xenotech (Eldar/D)"}
    ],
    weapons: [
      {"name":"2 фантомных лэнса","arcs":["prow"],"count":2,"type":"lance","power":6,"range":8,"strength":1,"damage":"1d10+2","crit":3,"props":"Xenotech (Eldar/D), Penetrating (Armour), Особое"},
      {"name":"Торпедный аппарат","arcs":["prow"],"count":1,"type":"torpedo","power":2,"range":60,"strength":4,"damage":"2d10+14","crit":10,"props":"Explosive, Penetrating (Void Shields); самонаводящиеся плазменные торпеды и «Кровопийцы друкхари», SPD 10, Terminal Penetration (3)"},
      {"name":"Пусковые палубы друкхари (как Ангарный отсек образца «Юпитер»)","arcs":["star","port"],"count":2,"type":"bay","power":1,"range":0,"strength":2,"damage":"","crit":0,"props":"Истребители «Ворон», штурмовые лодки «Работорговец»"}
    ]
  },
  {
    id: "corsair-class-escort", page: 239, group: "Друкхари", type: "raider",
    name: "Рейдер класса «Корсар» / Corsair Class Escort", hull: "Рейдер класса «Корсар»",
    stats: {"spd":13,"mn":45,"dt":20,"arm":15,"vs":0,"hi":20,"tr":1,"hdw":10,"turn":"90°","wc":"Н2","spc":[25,25],"power":[31,54],"lc":25,"pc":12,"cp":100,"cm":96,"cr":50},
    props: "",
    note: "Две носовые позиции. Первая занята дезинтеграторной батареей, вторую выбирает МИ.",
    nodes: [
      {"kind":"drive","name":"Солнечные паруса эльдар «Аконит»","props":"Xenotech (Eldar/D), External, Self-Sustaining, Shooting On The Move, Fast (+2), Maneuverable (+5)"},
      {"kind":"voidShield","name":"Генератор теневого поля","props":"Xenotech (Drukhari/D), Void Shadow (+20/+20), Replacer (Пустотные щиты), Особое (стрельба по кораблю получает -20, Ударил-отступил против него — -30)"},
      {"kind":"bridge","name":"Мостик архонта","props":"Aimer (+5), Control Features (+5/Command), Robust Design (3)"},
      {"kind":"lifeSustainer","name":"Жизнеобеспечение друкхари (как Система жизнеобеспечения «M-1.r»)","props":"Enduring Spirit (-1)"},
      {"kind":"quarters","name":"Каюты рабов","props":"High Spirit (-5)"},
      {"kind":"augur","name":"Сенсоры друкхари (как Комплекс авгуров «M-201.b»)","props":"External"},
      {"kind":"supplemental","name":"Пыточные камеры","props":"High Spirit (+1), PC (10; рабы/заключённые), Control Features (+5/Intimidate в Длительных Действиях), Control Features (+10/Inf и Commerce при торговле рабами, если клети не пусты), Особое (каждый занятый PC — 50 едоков, а не 100)"},
      {"kind":"supplemental","name":"Кристаллические фокусирующие линзы","props":"Long Range (+2; лэнсы), Xenotech (Eldar/D)"},
      {"kind":"supplemental","name":"Рунный когитатор наведения","props":"Aimer (+5), Xenotech (Eldar/D)"}
    ],
    weapons: [
      {"name":"Дезинтеграторная батарея","arcs":["prow"],"count":1,"type":"macrobattery","power":0,"range":6,"strength":4,"damage":"1d10+2","crit":3,"props":"Xenotech (Drukhari/D), Unpowered, Особое (не тратит боезапаса; если она уничтожена, корабль получает 2d5 урона HI, который не снижают броня и щиты)","noAmmo":true},
      {"name":"Фантомный лэнс","arcs":["prow"],"count":1,"type":"lance","power":6,"range":8,"strength":1,"damage":"1d10+2","crit":3,"props":"Xenotech (Eldar/D), Penetrating (Armour), Особое"},
      {"name":"Торпедный аппарат","arcs":["prow"],"count":1,"type":"torpedo","power":2,"range":60,"strength":4,"damage":"2d10+14","crit":10,"props":"Explosive, Penetrating (Void Shields); самонаводящиеся плазменные торпеды и «Кровопийцы друкхари», SPD 10, Terminal Penetration (3)"},
      {"name":"Дезинтеграторная батарея","arcs":["prow"],"count":1,"type":"macrobattery","power":0,"range":6,"strength":4,"damage":"1d10+2","crit":3,"props":"Xenotech (Drukhari/D), Unpowered, Особое (не тратит боезапаса; если она уничтожена, корабль получает 2d5 урона HI, который не снижают броня и щиты)","noAmmo":true}
    ]
  },
  {
    id: "wayfarer-station", page: 240, group: "Станции", type: "other",
    name: "Путевая станция / Wayfarer Station", hull: "путевая станция",
    stats: {"spd":0,"mn":0,"dt":20,"arm":18,"vs":2,"hi":60,"tr":2,"hdw":0,"turn":"—","wc":"К3","spc":[78,80],"power":[47,50],"lc":80,"pc":308,"cp":100,"cm":101,"cr":30},
    props: "",
    note: "Принимает корабли меньше крейсера. При длительном ремонте или восстановлении CM порт даёт +10 к реквизиции при длительном ремонте. Гидропоника снимает потери CP и CM за пребывание в космосе. При крите по иному узлу на 1–5 на 1d10 тот же эффект получает гидропоника. Её уничтожение даёт High Spirit (−5) до восстановления. Килевой огонь с 6 ПЕ и ближе.",
    nodes: [
      {"kind":"drive","name":"Генераторий образца II"},
      {"kind":"voidShield","name":"Множественный массив пустотных щитов"},
      {"kind":"bridge","name":"Мостик коменданта","props":"Control Features (+10/Tech-Use при ремонте, пока мостик цел)"},
      {"kind":"lifeSustainer","name":"Система жизнеобеспечения образца «Витэ»"},
      {"kind":"quarters","name":"Каюты пустоходов"},
      {"kind":"augur","name":"Комплекс авгуров «M-100»","props":"External"},
      {"kind":"supplemental","name":"Гражданские палубы (3)","props":"PC (100)"},
      {"kind":"supplemental","name":"Причал космического дока","props":"Особое"},
      {"kind":"supplemental","name":"Гидропонный отсек","props":"High Spirit (+1), Travel Supplies (+3), Harvest (4), Особое"}
    ],
    weapons: [
      {"name":"Макроорудия «Марс»","arcs":["keel"],"count":1,"type":"macrobattery","power":4,"range":6,"strength":3,"damage":"1d10+2","crit":5},
      {"name":"Макроорудия образца «Марс»","arcs":["keel"],"count":1,"type":"macrobattery","power":4,"range":6,"strength":3,"damage":"1d10+2","crit":5},
      {"name":"Лэнс-излучатель «Звездолом»","arcs":["keel"],"count":1,"type":"lance","power":6,"range":5,"strength":1,"damage":"1d10+2","crit":3,"props":"Penetrating (Armour)"}
    ]
  },
  {
    id: "orbital-highport", page: 241, group: "Станции", type: "other",
    name: "Логистическая орбитальная станция / Orbital Highport", hull: "Логистическая орбитальная станция",
    stats: {"spd":0,"mn":0,"dt":20,"arm":16,"vs":2,"hi":70,"tr":3,"hdw":0,"turn":"—","wc":"К2","spc":[34,34],"power":[31,79],"lc":49,"pc":3,"cp":100,"cm":100,"cr":30},
    props: "",
    note: "Погрузка и выгрузка за 1d5 часов. Провоз контрабанды через досмотр требует Deceive(F) +0 или Commerce(F) +0.",
    nodes: [
      {"kind":"drive","name":"Генераторий образца IV (как Двигатель образца «Юпитер» класса 4)"},
      {"kind":"voidShield","name":"Множественный массив пустотных щитов"},
      {"kind":"bridge","name":"Мостик управления полётами","props":"Control Features (+5/Command по малым судам, пока мостик цел), Особое"},
      {"kind":"lifeSustainer","name":"Система жизнеобеспечения образца «Витэ»"},
      {"kind":"quarters","name":"Каюты пустоходов"},
      {"kind":"augur","name":"Комплекс авгуров «M-100»","props":"External"},
      {"kind":"supplemental","name":"Грузовые трюмы и лихтерные отсеки","props":"Maneuverable (-3), LC (10), Control Features (+5/Commerce с габаритными грузами и Deceive при сокрытии контрабанды)"},
      {"kind":"supplemental","name":"Тесные грузовые отсеки","props":"LC (5)"},
      {"kind":"supplemental","name":"Пикт-писцы","props":"Internal Defense (+10)"}
    ],
    weapons: [
      {"name":"Макроорудия образца «Марс»","arcs":["keel"],"count":1,"type":"macrobattery","power":4,"range":6,"strength":3,"damage":"1d10+2","crit":5},
      {"name":"Макроорудия образца «Марс»","arcs":["keel"],"count":1,"type":"macrobattery","power":4,"range":6,"strength":3,"damage":"1d10+2","crit":5}
    ]
  },
  {
    id: "augury-station", page: 241, group: "Станции", type: "other",
    name: "Наблюдательная станция / Augury Station", hull: "Наблюдательная станция",
    stats: {"spd":0,"mn":0,"dt":40,"arm":14,"vs":1,"hi":35,"tr":2,"hdw":0,"turn":"—","wc":"К1","spc":[22,22],"power":[26,49],"lc":22,"pc":3,"cp":100,"cm":100,"cr":30},
    props: "",
    note: "Замечает в системе любой корабль, кроме идущего Тихим ходом дальше 20 ПЕ. Тревога по воксу за 1 СР, прибытие защиты через 1d5 часов. Межсистемная передача через астропата. Архив даёт +20 к Scholastic Lore (Astromancy)(I) по району системы.",
    nodes: [
      {"kind":"drive","name":"Генераторий образца I (как Двигатель образца «Юпитер» класса 2)"},
      {"kind":"voidShield","name":"Одиночный массив пустотных щитов"},
      {"kind":"bridge","name":"Исследовательский мостик","props":"Control Features (+10/Trade (Astrographer), Navigation (Stellar) и анализ звёздных феноменов), Особое"},
      {"kind":"lifeSustainer","name":"Система жизнеобеспечения образца «Витэ»"},
      {"kind":"quarters","name":"Каюты пустоходов"},
      {"kind":"augur","name":"Комплекс глубокопустотных авгуров","props":"External"},
      {"kind":"supplemental","name":"Камеры астропатического хора","props":"Особое, PC (1; псайкеры), Control Features (+10/Астропатия)"},
      {"kind":"supplemental","name":"Пусковые шахты авгур-зондов","props":"Особое"},
      {"kind":"supplemental","name":"Астрографический когитатор","props":"Control Features (+10/Прокладка курса и Курс на упреждение), Особое"}
    ],
    weapons: [
      {"name":"Макроорудия «Удар грома»","arcs":["keel"],"count":1,"type":"macrobattery","power":2,"range":4,"strength":3,"damage":"1d10+1","crit":6}
    ]
  },
  {
    id: "orbital-defence-platform", page: 242, group: "Станции", type: "other",
    name: "Оборонная станция / Orbital Defence Platform", hull: "Оборонная станция",
    stats: {"spd":0,"mn":0,"dt":25,"arm":22,"vs":3,"hi":115,"tr":4,"hdw":0,"turn":"—","wc":"К4","spc":[56,56],"power":[46,79],"lc":56,"pc":15,"cp":100,"cm":100,"cr":40},
    props: "",
    note: "Стрельба по кораблю, бомбардирующему планету в зоне платформы, получает +10. Защита планеты насчитывает 1d5 независимых платформ.",
    nodes: [
      {"kind":"drive","name":"Генераторий образца IV (как Двигатель образца «Юпитер» класса 4)"},
      {"kind":"voidShield","name":"Сегментированный массив пустотных щитов","props":"Особое"},
      {"kind":"bridge","name":"Боевой мостик","props":"Control Features (+10/Tech-Use при ремонте, пока мостик цел)"},
      {"kind":"lifeSustainer","name":"Система жизнеобеспечения образца «Витэ»"},
      {"kind":"quarters","name":"Каюты пустоходов"},
      {"kind":"augur","name":"Комплекс авгуров «M-201.b»","props":"External"},
      {"kind":"supplemental","name":"Бараки","props":"PC (10; солдаты), Control Features (+20/Command при перевозке войск, включая абордаж и Ударил-отступил)"},
      {"kind":"supplemental","name":"Глубокие крюйт-камеры","props":"Deep Gun Room (10)"}
    ],
    weapons: [
      {"name":"Лэнс-батарея «Молот Солнца»","arcs":["keel"],"count":1,"type":"lance","power":13,"range":9,"strength":2,"damage":"1d10+3","crit":3,"props":"Penetrating (Armour)"},
      {"name":"Макроорудия образца «Мезоа»","arcs":["keel"],"count":1,"type":"macrobattery","power":4,"range":5,"strength":4,"damage":"1d10+3","crit":5},
      {"name":"Макроорудия образца «Мезоа»","arcs":["keel"],"count":1,"type":"macrobattery","power":4,"range":5,"strength":4,"damage":"1d10+3","crit":5},
      {"name":"Торпедный аппарат образца «Марс»","arcs":["keel"],"count":1,"type":"torpedo","power":2,"range":60,"strength":6,"damage":"2d10+14","crit":10,"props":"Explosive, Penetrating (Void Shields); плазменные торпеды, SPD 10, Terminal Penetration (3)"}
    ]
  },
  {
    id: "navigation-beacon", page: 242, group: "Станции", type: "other",
    name: "Навигационная станция / Navigation Beacon", hull: "Навигационная станция",
    stats: {"spd":0,"mn":0,"dt":15,"arm":15,"vs":2,"hi":45,"tr":2,"hdw":0,"turn":"—","wc":"К1","spc":[22,22],"power":[22,49],"lc":22,"pc":2,"cp":100,"cm":102,"cr":30},
    props: "",
    note: "Включённый маяк доступен Проводнику при выходе из варпа по шагу 5. Лоция даёт +10 к манёврам против феноменов системы.",
    nodes: [
      {"kind":"drive","name":"Генераторий образца I (как Двигатель образца «Юпитер» класса 2)"},
      {"kind":"voidShield","name":"Множественный массив пустотных щитов"},
      {"kind":"bridge","name":"Командный мостик","props":"Aimer (+5), Control Features (+5/Command), Robust Design (3)"},
      {"kind":"lifeSustainer","name":"Система жизнеобеспечения образца «Витэ»"},
      {"kind":"quarters","name":"Каюты пустоходов"},
      {"kind":"augur","name":"Комплекс авгуров «M-100»","props":"External"},
      {"kind":"supplemental","name":"Палата Навигатора"},
      {"kind":"supplemental","name":"Астрографический когитатор","props":"Control Features (+10/Прокладка курса и Курс на упреждение), Особое"},
      {"kind":"supplemental","name":"Автохрам","props":"High Spirit (+2), Warp Reflection (5)"}
    ],
    weapons: [
      {"name":"Макроорудия образца «Марс»","arcs":["keel"],"count":1,"type":"macrobattery","power":4,"range":6,"strength":3,"damage":"1d10+2","crit":5}
    ]
  },
  {
    id: "astropathic-station", page: 242, group: "Станции", type: "other",
    name: "Астропатическая станция / Astropathic Station", hull: "Астропатическая станция",
    stats: {"spd":0,"mn":0,"dt":15,"arm":18,"vs":2,"hi":65,"tr":2,"hdw":0,"turn":"—","wc":"К2","spc":[33,33],"power":[33,79],"lc":33,"pc":6,"cp":100,"cm":100,"cr":30},
    props: "",
    note: "Местные корабельные астропаты используют бонусы реле для межсистемной связи. После захвата или гибели хора получают −20 к этой связи. Нужен свой астропат. После сигнала тревоги МИ может ввести патруль через 1d5 дней.",
    nodes: [
      {"kind":"drive","name":"Генераторий образца IV (как Двигатель образца «Юпитер» класса 4)"},
      {"kind":"voidShield","name":"Множественный массив пустотных щитов"},
      {"kind":"bridge","name":"Командный мостик","props":"Aimer (+5), Control Features (+5/Command), Robust Design (3)"},
      {"kind":"lifeSustainer","name":"Система жизнеобеспечения образца «Витэ»"},
      {"kind":"quarters","name":"Каюты пустоходов"},
      {"kind":"augur","name":"Комплекс авгуров «M-100»","props":"External"},
      {"kind":"supplemental","name":"Астропатическое реле","props":"PC (2; псайкеры), Control Features (+10/Астропатия), Transmitter, Особое"},
      {"kind":"supplemental","name":"Камеры астропатического хора","props":"Особое, PC (1; псайкеры), Control Features (+10/Астропатия)"}
    ],
    weapons: [
      {"name":"2 батареи макроорудий образца «Марс»","arcs":["keel"],"count":2,"type":"macrobattery","power":4,"range":6,"strength":3,"damage":"1d10+2","crit":5}
    ]
  },
  {
    id: "void-dock", page: 243, group: "Станции", type: "other",
    name: "Ремонтная станция / Void Dock", hull: "Ремонтная станция",
    stats: {"spd":0,"mn":0,"dt":20,"arm":18,"vs":2,"hi":80,"tr":3,"hdw":0,"turn":"—","wc":"К2","spc":[32,32],"power":[32,79],"lc":32,"pc":3,"cp":100,"cm":100,"cr":30},
    props: "",
    note: "Корабль в доке восстанавливает 1 HI в день без доступа к щитам и орудиям.",
    nodes: [
      {"kind":"drive","name":"Генераторий образца IV (как Двигатель образца «Юпитер» класса 4)"},
      {"kind":"voidShield","name":"Множественный массив пустотных щитов"},
      {"kind":"bridge","name":"Командный мостик","props":"Aimer (+5), Control Features (+5/Command), Robust Design (3)"},
      {"kind":"lifeSustainer","name":"Система жизнеобеспечения образца «Витэ»"},
      {"kind":"quarters","name":"Каюты пустоходов"},
      {"kind":"augur","name":"Комплекс авгуров «M-100»","props":"External"},
      {"kind":"supplemental","name":"Ремонтная палуба малых судов","props":"Repair Deck"},
      {"kind":"supplemental","name":"Мануфакторум","props":"Control Features (+10/Tech-Use при Длительном ремонте и реквизиция на ремонт HI), Особое"}
    ],
    weapons: [
      {"name":"Макроорудия образца «Марс»","arcs":["keel"],"count":1,"type":"macrobattery","power":4,"range":6,"strength":3,"damage":"1d10+2","crit":5},
      {"name":"Макроорудия образца «Марс»","arcs":["keel"],"count":1,"type":"macrobattery","power":4,"range":6,"strength":3,"damage":"1d10+2","crit":5}
    ]
  },
  {
    id: "void-shipyard", page: 243, group: "Станции", type: "other",
    name: "Пустотная верфь / Void Shipyard", hull: "Пустотная верфь",
    stats: {"spd":0,"mn":0,"dt":30,"arm":20,"vs":4,"hi":150,"tr":5,"hdw":0,"turn":"—","wc":"К3, ПБ1, ЛБ1","spc":[69,77],"power":[51,101],"lc":77,"pc":7,"cp":100,"cm":100,"cr":40},
    props: "",
    note: "Крупная судоверфь для обслуживания, реквизиции, ремонта, установки узлов и постройки по главе VIII.",
    nodes: [
      {"kind":"drive","name":"Генераторий образца V (как Двигатель образца «Юпитер» класса 5)"},
      {"kind":"voidShield","name":"Массив пустотных щитов «Бастион»"},
      {"kind":"bridge","name":"Командный мостик","props":"Aimer (+5), Control Features (+5/Command), Robust Design (3)"},
      {"kind":"lifeSustainer","name":"Система жизнеобеспечения образца «Витэ»"},
      {"kind":"quarters","name":"Каюты пустоходов"},
      {"kind":"augur","name":"Комплекс авгуров «M-100»","props":"External"},
      {"kind":"supplemental","name":"Причал космического дока","props":"Особое"},
      {"kind":"supplemental","name":"Мануфакторум","props":"Control Features (+10/Tech-Use при Длительном ремонте и реквизиция на ремонт HI), Особое"}
    ],
    weapons: [
      {"name":"Макроорудия образца «Марс»","arcs":["keel"],"count":1,"type":"macrobattery","power":4,"range":6,"strength":3,"damage":"1d10+2","crit":5},
      {"name":"Макроорудия образца «Марс»","arcs":["keel"],"count":1,"type":"macrobattery","power":4,"range":6,"strength":3,"damage":"1d10+2","crit":5},
      {"name":"Лэнс-излучатель «Звездолом»","arcs":["keel"],"count":1,"type":"lance","power":6,"range":5,"strength":1,"damage":"1d10+2","crit":3,"props":"Penetrating (Armour)"},
      {"name":"Ангарный отсек образца «Юпитер»","arcs":["star","port"],"count":2,"type":"bay","power":1,"range":0,"strength":2,"damage":"","crit":0,"props":"Перехватчики «Фурия»"}
    ]
  },
  {
    id: "hab-station", page: 244, group: "Станции", type: "other",
    name: "Жилая станция / Hab-Station", hull: "Жилая станция",
    stats: {"spd":0,"mn":0,"dt":10,"arm":12,"vs":2,"hi":100,"tr":2,"hdw":0,"turn":"—","wc":"К1","spc":[37,37],"power":[30,79],"lc":37,"pc":3,"cp":100,"cm":103,"cr":20},
    props: "Internal Defense (+10)",
    note: "За каждое попадание сквозь щиты станция теряет 1 CP.",
    nodes: [
      {"kind":"drive","name":"Генераторий образца IV (как Двигатель образца «Юпитер» класса 4)"},
      {"kind":"voidShield","name":"Множественный массив пустотных щитов"},
      {"kind":"bridge","name":"Командный мостик","props":"Aimer (+5), Control Features (+5/Command), Robust Design (3)"},
      {"kind":"lifeSustainer","name":"Система жизнеобеспечения образца «Витэ»"},
      {"kind":"quarters","name":"Каюты пустоходов"},
      {"kind":"augur","name":"Комплекс авгуров «M-100»","props":"External"},
      {"kind":"supplemental","name":"Гидропонный отсек","props":"High Spirit (+1), Travel Supplies (+3), Harvest (4), Особое"},
      {"kind":"supplemental","name":"Медика-палуба","props":"Control Features (+20/Medicae в узле)"},
      {"kind":"supplemental","name":"Автохрам","props":"High Spirit (+2), Warp Reflection (5)"}
    ],
    weapons: [
      {"name":"Макроорудия «Удар грома»","arcs":["keel"],"count":1,"type":"macrobattery","power":2,"range":4,"strength":3,"damage":"1d10+1","crit":6}
    ]
  },
  {
    id: "ramilies-star-fort", page: 244, group: "Станции", type: "other",
    name: "Звёздный форт типа «Рамиллис» / Ramilies Star Fort", hull: "Звёздный форт типа «Рамиллис»",
    stats: {"spd":0,"mn":0,"dt":30,"arm":34,"vs":16,"hi":400,"tr":12,"hdw":0,"turn":"—","wc":"К17, ПБ2, ЛБ2","spc":[157,189],"power":[192,234],"lc":189,"pc":29,"cp":100,"cm":100,"cr":50},
    props: "",
    note: "Четыре квадранта по 100 HI и 4 независимых VS. Попадания идут в квадрант со стороны стрелка, на границе выбор делает стрелок. Квадрант при 0 HI отключается. По цели бьют её квадрант и ближайший соседний, а торпеды бастиона летят в любую сторону. Форт погибает с последним квадрантом. Корабли Флота в 20 ПЕ получают +10 к Command(F). Переброска варп-пузырём с 4–6 буксирами занимает месяцы без работы ангаров и орудий.",
    nodes: [
      {"kind":"drive","name":"Генераторий образца VII (как Двигатель образца «Юпитер» класса 8.6)","props":"Robust Design (4)"},
      {"kind":"gellar","name":"Варп-пузырь форта (как Стандартное поле Геллера; только при переброске буксирами)"},
      {"kind":"voidShield","name":"4 × Массив пустотных щитов «Бастион» (по одному на квадрант)"},
      {"kind":"bridge","name":"Флагманский мостик","props":"Особое"},
      {"kind":"lifeSustainer","name":"Система жизнеобеспечения образца «Витэ»"},
      {"kind":"quarters","name":"Каюты пустоходов"},
      {"kind":"augur","name":"Комплекс авгуров «M-201.b»","props":"External"},
      {"kind":"supplemental","name":"Бараки","props":"PC (10; солдаты), Control Features (+20/Command при перевозке войск, включая абордаж и Ударил-отступил)"},
      {"kind":"supplemental","name":"Резервный мостик","props":"Особое"},
      {"kind":"supplemental","name":"Причал космического дока","props":"Особое"},
      {"kind":"supplemental","name":"Мануфакторум","props":"Control Features (+10/Tech-Use при Длительном ремонте и реквизиция на ремонт HI), Особое"},
      {"kind":"supplemental","name":"Камеры астропатического хора","props":"Особое, PC (1; псайкеры), Control Features (+10/Астропатия)"}
    ],
    weapons: [
      {"name":"8 лэнс-батарей «Молот Солнца», по 2 в квадранте","arcs":["keel"],"count":8,"type":"lance","power":13,"range":9,"strength":2,"damage":"1d10+3","crit":3,"props":"Penetrating (Armour)"},
      {"name":"8 батарей макроорудий образца «Марс», по 2 в квадранте","arcs":["keel"],"count":8,"type":"macrobattery","power":4,"range":6,"strength":3,"damage":"1d10+2","crit":5},
      {"name":"Торпедный аппарат образца «Марс» в бастионе","arcs":["keel"],"count":1,"type":"torpedo","power":2,"range":60,"strength":6,"damage":"2d10+14","crit":10,"props":"Explosive, Penetrating (Void Shields); плазменные торпеды, SPD 10, Terminal Penetration (3)"},
      {"name":"4 ангарных отсека образца «Юпитер», по 2 на ЛБ и ПБ","arcs":["star","port"],"count":4,"type":"bay","power":1,"range":0,"strength":2,"damage":"","crit":0,"props":"Перехватчики «Фурия», бомбардировщики «Звёздный Ястреб», штурмовые лодки «Акула»"}
    ]
  },
  {
    id: "immaterium-surge-station", page: 245, group: "Станции", type: "other",
    name: "Станция всплесков имматериума / Immaterium Surge Station", hull: "Станция всплесков имматериума",
    stats: {"spd":0,"mn":0,"dt":20,"arm":16,"vs":3,"hi":50,"tr":2,"hdw":0,"turn":"—","wc":"К1","spc":[26,26],"power":[30,64],"lc":26,"pc":2,"cp":100,"cm":103,"cr":30},
    props: "",
    note: "Карта даёт +20 к Navigation (Warp)(I) через местный шторм и один переброс варп-столкновения. Раз в сутки на 1 на 1d10 случается варп-столкновение.",
    nodes: [
      {"kind":"drive","name":"Генераторий образца III (как Двигатель образца «Юпитер» класса 3)"},
      {"kind":"gellar","name":"Стандартное поле Геллера"},
      {"kind":"voidShield","name":"Тройной массив пустотных щитов"},
      {"kind":"bridge","name":"Исследовательский мостик","props":"Control Features (+10/Trade (Astrographer), Navigation (Stellar) и анализ звёздных феноменов), Особое"},
      {"kind":"lifeSustainer","name":"Система жизнеобеспечения образца «Витэ»"},
      {"kind":"quarters","name":"Каюты пустоходов"},
      {"kind":"augur","name":"Комплекс глубокопустотных авгуров","props":"External"},
      {"kind":"supplemental","name":"Храм-святилище","props":"High Spirit (+3), Warp Reflection (10)"},
      {"kind":"supplemental","name":"Пусковые шахты авгур-зондов","props":"Особое"}
    ],
    weapons: [
      {"name":"Макроорудия образца «Марс»","arcs":["keel"],"count":1,"type":"macrobattery","power":4,"range":6,"strength":3,"damage":"1d10+2","crit":5}
    ]
  },
  {
    id: "ship-breaker", page: 245, group: "Станции", type: "other",
    name: "Кораблелом / Ship-breaker", hull: "Кораблелом",
    stats: {"spd":0,"mn":0,"dt":10,"arm":18,"vs":1,"hi":90,"tr":2,"hdw":0,"turn":"—","wc":"К1","spc":[28,28],"power":[24,79],"lc":28,"pc":2,"cp":100,"cm":97,"cr":20},
    props: "",
    note: "За неделю разборки остова добывают 1d5 Грузов Материалов, на 10 на 1d10 ещё и уцелевший узел по выбору МИ. Удерживает корабли до лёгкого крейсера включительно. Освобождение через Operate (Voidship)(I) −20.",
    nodes: [
      {"kind":"drive","name":"Генераторий образца IV (как Двигатель образца «Юпитер» класса 4)"},
      {"kind":"voidShield","name":"Одиночный массив пустотных щитов"},
      {"kind":"bridge","name":"Командный мостик","props":"Aimer (+5), Control Features (+5/Command), Robust Design (3)"},
      {"kind":"lifeSustainer","name":"Система жизнеобеспечения «M-1.r»","props":"Enduring Spirit (-1)"},
      {"kind":"quarters","name":"Каюты трюмных крыс","props":"High Spirit (-3), Tempered Flesh (+2; мин. 0; только разгерметизация)"},
      {"kind":"augur","name":"Комплекс авгуров «M-100»","props":"External"},
      {"kind":"supplemental","name":"Буксировочный захват","props":"Особое, External"},
      {"kind":"supplemental","name":"Системы сбора трофеев","props":"Maneuverable (-5), Особое"}
    ],
    weapons: [
      {"name":"Макроорудия «Удар грома»","arcs":["keel"],"count":1,"type":"macrobattery","power":2,"range":4,"strength":3,"damage":"1d10+1","crit":6}
    ]
  },
  {
    id: "void-harbour", page: 245, group: "Станции", type: "other",
    name: "Пустотная гавань / Void Harbour", hull: "Пустотная гавань",
    stats: {"spd":0,"mn":0,"dt":15,"arm":18,"vs":2,"hi":80,"tr":3,"hdw":0,"turn":"—","wc":"К2","spc":[33,33],"power":[30,79],"lc":43,"pc":3,"cp":100,"cm":100,"cr":30},
    props: "",
    note: "Перевалка без челноков за 1d5 часов. Запрещённые товары ищут через Commerce(F) −10. При бое у причалов МИ может настроить против корабля весь порт.",
    nodes: [
      {"kind":"drive","name":"Генераторий образца IV (как Двигатель образца «Юпитер» класса 4)"},
      {"kind":"voidShield","name":"Множественный массив пустотных щитов"},
      {"kind":"bridge","name":"Мостик управления полётами","props":"Control Features (+5/Command по малым судам, пока мостик цел), Особое"},
      {"kind":"lifeSustainer","name":"Система жизнеобеспечения образца «Витэ»"},
      {"kind":"quarters","name":"Каюты пустоходов"},
      {"kind":"augur","name":"Комплекс авгуров «M-100»","props":"External"},
      {"kind":"supplemental","name":"Грузовые трюмы и лихтерные отсеки","props":"Maneuverable (-3), LC (10), Control Features (+5/Commerce с габаритными грузами и Deceive при сокрытии контрабанды)"},
      {"kind":"supplemental","name":"Ремонтная палуба малых судов","props":"Repair Deck"}
    ],
    weapons: [
      {"name":"Макроорудия образца «Марс»","arcs":["keel"],"count":1,"type":"macrobattery","power":4,"range":6,"strength":3,"damage":"1d10+2","crit":5},
      {"name":"Макроорудия образца «Марс»","arcs":["keel"],"count":1,"type":"macrobattery","power":4,"range":6,"strength":3,"damage":"1d10+2","crit":5}
    ]
  },
  {
    id: "orbital-plate", page: 246, group: "Станции", type: "other",
    name: "Орбитальная плита / Orbital Plate", hull: "Орбитальная плита",
    stats: {"spd":0,"mn":0,"dt":10,"arm":20,"vs":3,"hi":150,"tr":4,"hdw":0,"turn":"—","wc":"К3","spc":[49,49],"power":[41,101],"lc":49,"pc":9,"cp":98,"cm":100,"cr":30},
    props: "",
    note: "Лифт перевозит войска и Грузы за час. При 0 HI падает на город с эффектом Атомного удара без радиоактивного заражения.",
    nodes: [
      {"kind":"drive","name":"Генераторий образца V (как Двигатель образца «Юпитер» класса 5)"},
      {"kind":"voidShield","name":"Тройной массив пустотных щитов"},
      {"kind":"bridge","name":"Резиденция губернатора (как Мостик хозяина корабля)","props":"Aimer (+10), Control Features (+5/Operate и Navigation на мостике)"},
      {"kind":"lifeSustainer","name":"Система жизнеобеспечения образца «Витэ»"},
      {"kind":"quarters","name":"Просторные каюты","props":"High Spirit (+3), Crowded (-2)"},
      {"kind":"augur","name":"Комплекс авгуров «M-100»","props":"External"},
      {"kind":"supplemental","name":"Роскошные пассажирские покои","props":"High Spirit (-3), PC (5; богачи и знать), Control Features (+10/Inf и Charm с пассажирами покоев)"},
      {"kind":"supplemental","name":"Медика-палуба","props":"Control Features (+20/Medicae в узле)"},
      {"kind":"supplemental","name":"Пикт-писцы","props":"Internal Defense (+10)"}
    ],
    weapons: [
      {"name":"Макроорудия образца «Мезоа»","arcs":["keel"],"count":1,"type":"macrobattery","power":4,"range":5,"strength":4,"damage":"1d10+3","crit":5},
      {"name":"Макроорудия образца «Мезоа»","arcs":["keel"],"count":1,"type":"macrobattery","power":4,"range":5,"strength":4,"damage":"1d10+3","crit":5},
      {"name":"Макроорудия образца «Марс»","arcs":["keel"],"count":1,"type":"macrobattery","power":4,"range":6,"strength":3,"damage":"1d10+2","crit":5}
    ]
  },
  {
    id: "orbital-fortress-monastery", page: 246, group: "Станции", type: "other",
    name: "Орбитальная крепость-монастырь / Orbital Fortress-Monastery", hull: "Орбитальная крепость-монастырь",
    stats: {"spd":0,"mn":0,"dt":25,"arm":28,"vs":5,"hi":300,"tr":10,"hdw":0,"turn":"—","wc":"К10, ПБ1, ЛБ1","spc":[89,109],"power":[99,139],"lc":109,"pc":11,"cp":100,"cm":100,"cr":50},
    props: "Internal Defense (+30)",
    note: "Абордажников встречают космодесантники. При пробитии брони абордажной торпедой вместо повреждения HI высадите отделение Космодесанта и проведите «Ударил-отступил».",
    nodes: [
      {"kind":"drive","name":"Генераторий образца VI (как Двигатель образца «Юпитер» класса 8.5)","props":"Robust Design (4)"},
      {"kind":"voidShield","name":"Массив осциллирующих пустотных щитов","props":"Archeotech"},
      {"kind":"bridge","name":"Командный мостик","props":"Aimer (+5), Control Features (+5/Command), Robust Design (3)"},
      {"kind":"lifeSustainer","name":"Система жизнеобеспечения образца «Витэ»"},
      {"kind":"quarters","name":"Каюты пустоходов"},
      {"kind":"augur","name":"Комплекс авгуров «M-201.b»","props":"External"},
      {"kind":"supplemental","name":"Кельи Астартес","props":"PC (1; астартес), Control Features (+20/переговоры о перевозке, службе и размещении астартес), Control Features (+30/Command при абордаже, его отражении, Ударил-отступил и подавлении бунта, если на борту астартес)"},
      {"kind":"supplemental","name":"Стратегиум","props":"Особое"}
    ],
    weapons: [
      {"name":"3 лэнс-батареи «Молот Солнца»","arcs":["keel"],"count":3,"type":"lance","power":13,"range":9,"strength":2,"damage":"1d10+3","crit":3,"props":"Penetrating (Armour)"},
      {"name":"5 батарей макроорудий образца «Марс»","arcs":["keel"],"count":5,"type":"macrobattery","power":4,"range":6,"strength":3,"damage":"1d10+2","crit":5},
      {"name":"Торпедный аппарат образца «Марс»","arcs":["keel"],"count":1,"type":"torpedo","power":2,"range":60,"strength":6,"damage":"2d10+14","crit":10,"props":"Explosive, Penetrating (Void Shields); плазменные торпеды, SPD 10, Terminal Penetration (3)"},
      {"name":"Торпедный аппарат образца «Марс» (абордажный)","arcs":["keel"],"count":1,"type":"torpedo","power":2,"range":60,"strength":6,"damage":"2d10+11","crit":0,"props":"Explosive, Penetrating (Void Shields); абордажные торпеды, SPD 10, Terminal Penetration (2), Рейтинг торпеды +20"},
      {"name":"Ангарный отсек «Юпитер»","arcs":["star","port"],"count":2,"type":"bay","power":1,"range":0,"strength":2,"damage":"","crit":0,"props":"Перехватчики «Фурия», бомбардировщики «Звёздный Ястреб», штурмовые лодки «Акула»"}
    ]
  },
  {
    id: "watch-fortress", page: 247, group: "Станции", type: "other",
    name: "Сторожевая крепость Караула Смерти / Watch Fortress", hull: "Сторожевая крепость Караула Смерти",
    stats: {"spd":0,"mn":0,"dt":25,"arm":26,"vs":4,"hi":200,"tr":8,"hdw":0,"turn":"—","wc":"К4","spc":[59,67],"power":[57,101],"lc":67,"pc":7,"cp":100,"cm":100,"cr":50},
    props: "Internal Defense (+20)",
    note: "Добыча из архива даёт +20 к Forbidden Lore (Xenos) для одного народа по выбору МИ.",
    nodes: [
      {"kind":"drive","name":"Генераторий образца V (как Двигатель образца «Юпитер» класса 5)"},
      {"kind":"voidShield","name":"Массив пустотных щитов «Бастион»"},
      {"kind":"bridge","name":"Командный мостик","props":"Aimer (+5), Control Features (+5/Command), Robust Design (3)"},
      {"kind":"lifeSustainer","name":"Система жизнеобеспечения образца «Витэ»"},
      {"kind":"quarters","name":"Каюты пустоходов"},
      {"kind":"augur","name":"Комплекс глубокопустотных авгуров","props":"External"},
      {"kind":"supplemental","name":"Кельи Астартес","props":"PC (1; астартес), Control Features (+20/переговоры о перевозке, службе и размещении астартес), Control Features (+30/Command при абордаже, его отражении, Ударил-отступил и подавлении бунта, если на борту астартес)"},
      {"kind":"supplemental","name":"Стратегиум","props":"Особое"}
    ],
    weapons: [
      {"name":"Лэнс-батарея «Молот Солнца»","arcs":["keel"],"count":1,"type":"lance","power":13,"range":9,"strength":2,"damage":"1d10+3","crit":3,"props":"Penetrating (Armour)"},
      {"name":"Макроорудия образца «Марс»","arcs":["keel"],"count":1,"type":"macrobattery","power":4,"range":6,"strength":3,"damage":"1d10+2","crit":5},
      {"name":"Макроорудия образца «Марс»","arcs":["keel"],"count":1,"type":"macrobattery","power":4,"range":6,"strength":3,"damage":"1d10+2","crit":5},
      {"name":"Торпедный аппарат образца «Марс»","arcs":["keel"],"count":1,"type":"torpedo","power":2,"range":60,"strength":6,"damage":"2d10+14","crit":10,"props":"Explosive, Penetrating (Void Shields); плазменные торпеды, SPD 10, Terminal Penetration (3)"}
    ]
  },
  {
    id: "forge-station", page: 247, group: "Станции", type: "other",
    name: "Станция-кузня Механикус / Forge-Station", hull: "Станция-кузня Механикус",
    stats: {"spd":0,"mn":0,"dt":20,"arm":22,"vs":4,"hi":180,"tr":6,"hdw":0,"turn":"—","wc":"К6","spc":[85,89],"power":[83,101],"lc":89,"pc":8,"cp":100,"cm":100,"cr":40},
    props: "Internal Defense (+10)",
    note: "Обмен узлов по правилам Пустотной верфи, по решению МИ доступен Archeotech. Станцию защищают сервиторы-убийцы.",
    nodes: [
      {"kind":"drive","name":"Генераторий образца V (как Двигатель образца «Юпитер» класса 5)"},
      {"kind":"voidShield","name":"Массив пустотных щитов «Бастион»"},
      {"kind":"bridge","name":"Командный мостик","props":"Aimer (+5), Control Features (+5/Command), Robust Design (3)"},
      {"kind":"lifeSustainer","name":"Система жизнеобеспечения образца «Витэ»"},
      {"kind":"quarters","name":"Каюты пустоходов"},
      {"kind":"augur","name":"Комплекс авгуров «M-100»","props":"External"},
      {"kind":"supplemental","name":"Мануфакторум","props":"Control Features (+10/Tech-Use при Длительном ремонте и реквизиция на ремонт HI), Особое"},
      {"kind":"supplemental","name":"Литейный цех","props":"Особое"},
      {"kind":"supplemental","name":"Причал космического дока","props":"Особое"}
    ],
    weapons: [
      {"name":"2 лэнс-батареи «Молот Солнца»","arcs":["keel"],"count":2,"type":"lance","power":13,"range":9,"strength":2,"damage":"1d10+3","crit":3,"props":"Penetrating (Armour)"},
      {"name":"Макроорудия образца «Марс»","arcs":["keel"],"count":1,"type":"macrobattery","power":4,"range":6,"strength":3,"damage":"1d10+2","crit":5},
      {"name":"2 батареи макроорудий образца «Мезоа»","arcs":["keel"],"count":2,"type":"macrobattery","power":4,"range":5,"strength":4,"damage":"1d10+3","crit":5},
      {"name":"Торпедный аппарат образца «Марс»","arcs":["keel"],"count":1,"type":"torpedo","power":2,"range":60,"strength":6,"damage":"2d10+14","crit":10,"props":"Explosive, Penetrating (Void Shields); плазменные торпеды, SPD 10, Terminal Penetration (3)"}
    ]
  },
  {
    id: "shrine-station", page: 247, group: "Станции", type: "other",
    name: "Базилика-станция Экклезиархии / Shrine-Station", hull: "Базилика-станция Экклезиархии",
    stats: {"spd":0,"mn":0,"dt":10,"arm":18,"vs":3,"hi":100,"tr":3,"hdw":0,"turn":"—","wc":"К2","spc":[39,39],"power":[34,79],"lc":39,"pc":3,"cp":100,"cm":103,"cr":30},
    props: "",
    note: "Защитники автоматически выдерживают Страх и не проверяют боевой дух во время абордажа.",
    nodes: [
      {"kind":"drive","name":"Генераторий образца IV (как Двигатель образца «Юпитер» класса 4)"},
      {"kind":"voidShield","name":"Тройной массив пустотных щитов"},
      {"kind":"bridge","name":"Командный мостик","props":"Aimer (+5), Control Features (+5/Command), Robust Design (3)"},
      {"kind":"lifeSustainer","name":"Система жизнеобеспечения образца «Витэ»"},
      {"kind":"quarters","name":"Каюты пустоходов"},
      {"kind":"augur","name":"Комплекс авгуров «M-100»","props":"External"},
      {"kind":"supplemental","name":"Храм-святилище","props":"High Spirit (+3), Warp Reflection (10)"},
      {"kind":"supplemental","name":"Хранилище либрариума","props":"Control Features (+10/навыки Расследования)"},
      {"kind":"supplemental","name":"Медика-палуба","props":"Control Features (+20/Medicae в узле)"}
    ],
    weapons: [
      {"name":"Макроорудия образца «Мезоа»","arcs":["keel"],"count":1,"type":"macrobattery","power":4,"range":5,"strength":4,"damage":"1d10+3","crit":5},
      {"name":"Макроорудия образца «Марс»","arcs":["keel"],"count":1,"type":"macrobattery","power":4,"range":6,"strength":3,"damage":"1d10+2","crit":5}
    ]
  },
  {
    id: "corsair-haven", page: 248, group: "Станции", type: "other",
    name: "Твердыня корсаров / Corsair Haven", hull: "Твердыня корсаров",
    stats: {"spd":0,"mn":0,"dt":15,"arm":20,"vs":2,"hi":120,"tr":5,"hdw":0,"turn":"—","wc":"К4","spc":[59,59],"power":[51,101],"lc":69,"pc":15,"cp":100,"cm":96,"cr":30},
    props: "",
    note: "Неделя на рынке рабов и успех Command(F) +0 либо Intimidate(W) +0 приносят 1d10 CP.",
    nodes: [
      {"kind":"drive","name":"Генераторий образца V (как Двигатель образца «Юпитер» класса 5)"},
      {"kind":"voidShield","name":"Множественный массив пустотных щитов"},
      {"kind":"bridge","name":"Мостик хозяина корабля","props":"Aimer (+10), Control Features (+5/Operate и Navigation на мостике)"},
      {"kind":"lifeSustainer","name":"Система жизнеобеспечения образца «Витэ»"},
      {"kind":"quarters","name":"Каюты рабов","props":"High Spirit (-5)"},
      {"kind":"augur","name":"Комплекс авгуров «M-100»","props":"External"},
      {"kind":"supplemental","name":"Гауптвахта","props":"High Spirit (+1), PC (10; рабы/заключённые), Control Features (+5/Intimidate в Длительных Действиях), Control Features (+10/Inf и Commerce при торговле рабами, если клети не пусты), Особое"},
      {"kind":"supplemental","name":"Грузовые трюмы и лихтерные отсеки","props":"Maneuverable (-3), LC (10), Control Features (+5/Commerce с габаритными грузами и Deceive при сокрытии контрабанды)"}
    ],
    weapons: [
      {"name":"Батарея макроорудий образца «Разрушитель»","arcs":["keel"],"count":1,"type":"macrobattery","power":9,"range":5,"strength":6,"damage":"1d10+3","crit":5,"props":"Heretech (Warp)"},
      {"name":"Лэнс-батарея «Молот Солнца»","arcs":["keel"],"count":1,"type":"lance","power":13,"range":9,"strength":2,"damage":"1d10+3","crit":3,"props":"Penetrating (Armour)"},
      {"name":"Торпедный аппарат образца «Марс»","arcs":["keel"],"count":1,"type":"torpedo","power":2,"range":60,"strength":6,"damage":"2d10+14","crit":10,"props":"Explosive, Penetrating (Void Shields); плазменные торпеды, SPD 10, Terminal Penetration (3)"},
      {"name":"Макроорудия образца «Мезоа»","arcs":["keel"],"count":1,"type":"macrobattery","power":4,"range":5,"strength":4,"damage":"1d10+3","crit":5}
    ]
  },
  {
    id: "ork-attack-moon", page: 248, group: "Станции", type: "other",
    name: "Баивая луна / Ork Attack Moon", hull: "Баивая луна",
    stats: {"spd":1,"mn":0,"dt":10,"arm":28,"vs":6,"hi":500,"tr":10,"hdw":4,"turn":"—","wc":"Н3, К6, ПБ4, ЛБ4","spc":[119,119],"power":[89,101],"lc":124,"pc":11,"cp":100,"cm":100,"cr":30},
    props: "Особое",
    note: "На Баивую луну не действует неподвижность станций. Идёт прямо на 1 ПЕ без поворота. При столкновении с планетой наносит Атомный удар без заражения. Бамбарды могут стоять на бортах. Раз за СР в начале своего СХ выпускает рядом 1d5 «Зверей», которые действуют со следующего СР. Абордаж не заканчивается. Каждый СХ восстанавливает 1d10 CP.",
    nodes: [
      {"kind":"drive","name":"Дакка-двигла","props":"Xenotech (Orks/E)"},
      {"kind":"voidShield","name":"Орочьи силовые щиты","props":"Xenotech (Orks/E)"},
      {"kind":"bridge","name":"Мостик Варбосса","props":"Xenotech (Orks/E), Control Features (+10/Tech-Use при ремонте, пока мостик цел)"},
      {"kind":"lifeSustainer","name":"Вонючие пещеры","props":"Xenotech (Orks/E), Enduring Spirit (-1)"},
      {"kind":"quarters","name":"Байцовыи площади","props":"Xenotech (Orks/E), High Spirit (-3), Tempered Flesh (+2; мин. 0; только разгерметизация)"},
      {"kind":"augur","name":"Здаровыи ищущии штуки","props":"Xenotech (Orks/E), External, RNG 20"},
      {"kind":"supplemental","name":"яма для драк","props":"High Spirit (+3), Xenotech (Orks/E)"},
      {"kind":"supplemental","name":"тезныи грузафыи атсеки","props":"LC (5), Xenotech (Orks/E)"},
      {"kind":"supplemental","name":"турба-пушки","props":"Overreach, Xenotech (Orks/E)"}
    ],
    weapons: [
      {"name":"Грави-хлыст","arcs":["prow"],"count":1,"type":"macrobattery","power":5,"range":6,"strength":1,"damage":"2d10+6","crit":2,"props":"Xenotech (Orks/E); попадание по эскадрилье бьёт каждый её корабль."},
      {"name":"Лунныи бамбарды (2)","arcs":["prow"],"count":2,"type":"macrobattery","power":5,"range":4,"strength":"1d5","damage":"1d10+6","crit":2,"props":"Death From the Sky, Unreliable Gunz, Xenotech (Orks/E)"},
      {"name":"Лунныи бамбарды (4), по 2 на борт","arcs":["star","port"],"count":4,"type":"macrobattery","power":5,"range":4,"strength":"1d5","damage":"1d10+6","crit":2,"props":"Death From the Sky, Unreliable Gunz, Xenotech (Orks/E)"},
      {"name":"Лунныи бамбарды (6)","arcs":["keel"],"count":6,"type":"macrobattery","power":5,"range":4,"strength":"1d5","damage":"1d10+6","crit":2,"props":"Death From the Sky, Unreliable Gunz, Xenotech (Orks/E)"},
      {"name":"4 пусковые палубы истребителей-бомберов, по 2 на борт","arcs":["star","port"],"count":4,"type":"bay","power":1,"range":0,"strength":2,"damage":"","crit":0,"props":"Xenotech (Orks/E); Истрибила-бамбила, штурмавыи лодки"}
    ]
  },
  {
    id: "mining-station", page: 249, group: "Станции", type: "other",
    name: "Добывающая станция / Mining Station", hull: "Добывающая станция",
    stats: {"spd":0,"mn":0,"dt":10,"arm":20,"vs":1,"hi":100,"tr":2,"hdw":0,"turn":"—","wc":"К1","spc":[43,43],"power":[32,79],"lc":53,"pc":4,"cp":100,"cm":97,"cr":20},
    props: "",
    note: "Приносит 1d5 Грузов Минералов (Руда) в неделю. Подход вне фарватера требует пройти астероидное поле.",
    nodes: [
      {"kind":"drive","name":"Генераторий образца IV (как Двигатель образца «Юпитер» класса 4)"},
      {"kind":"voidShield","name":"Одиночный массив пустотных щитов"},
      {"kind":"bridge","name":"Командный мостик","props":"Aimer (+5), Control Features (+5/Command), Robust Design (3)"},
      {"kind":"lifeSustainer","name":"Система жизнеобеспечения образца «Витэ»"},
      {"kind":"quarters","name":"Каюты трюмных крыс","props":"High Spirit (-3), Tempered Flesh (+2; мин. 0; только разгерметизация)"},
      {"kind":"augur","name":"Комплекс авгуров «M-100»","props":"External"},
      {"kind":"supplemental","name":"Комплекс разработки астероидов","props":"Extractor (минералы), Особое"},
      {"kind":"supplemental","name":"Обогатительный комплекс","props":"Особое"},
      {"kind":"supplemental","name":"Грузовые трюмы и лихтерные отсеки","props":"Maneuverable (-3), LC (10), Control Features (+5/Commerce с габаритными грузами и Deceive при сокрытии контрабанды)"}
    ],
    weapons: [
      {"name":"Макроорудия «Удар грома»","arcs":["keel"],"count":1,"type":"macrobattery","power":2,"range":4,"strength":3,"damage":"1d10+1","crit":6}
    ]
  },
  {
    id: "eldar-haven-spire", page: 249, group: "Станции", type: "other",
    name: "Хрустальный шпиль эльдар / Eldar Haven Spire", hull: "Хрустальный шпиль эльдар",
    stats: {"spd":0,"mn":0,"dt":20,"arm":16,"vs":0,"hi":120,"tr":4,"hdw":0,"turn":"—","wc":"К3, ПБ1, ЛБ1","spc":[29,29],"power":[52,94],"lc":29,"pc":2,"cp":100,"cm":100,"cr":50},
    props: "",
    note: "Голополе эльдар. Через портал Паутины каждые 1d5 раундов прибывает подкрепление. Захватившие портал могут с разрешения МИ попасть в Паутину.",
    nodes: [
      {"kind":"drive","name":"Призрачная матрица","props":"Xenotech (Eldar/D), External, Self-Sustaining"},
      {"kind":"voidShield","name":"Голополе эльдар","props":"Xenotech (Eldar/D), Особое, Replacer (Пустотные щиты)"},
      {"kind":"bridge","name":"Мостик-шпиль","props":"Control Features (+10/Tech-Use при ремонте, пока мостик цел)"},
      {"kind":"lifeSustainer","name":"Психокостяные контуры"},
      {"kind":"quarters","name":"Покои экипажа"},
      {"kind":"augur","name":"Рунные авгуры","props":"External, RNG 20"},
      {"kind":"supplemental","name":"Кристаллические фокусирующие линзы","props":"Long Range (+2; лэнсы), Xenotech (Eldar/D)"},
      {"kind":"supplemental","name":"Рунный когитатор наведения","props":"Aimer (+5), Xenotech (Eldar/D)"}
    ],
    weapons: [
      {"name":"2 пульсарных лэнса эльдар","arcs":["keel"],"count":2,"type":"lance","power":10,"range":8,"strength":1,"damage":"1d10+4","crit":3,"props":"Xenotech (Eldar/D), Penetrating (Armour), Особое"},
      {"name":"Батарея звёздных пушек эльдар","arcs":["keel"],"count":1,"type":"macrobattery","power":5,"range":6,"strength":4,"damage":"1d10+2","crit":4,"props":"Xenotech (Eldar/D), Aimer (+10)"},
      {"name":"Лётная палуба эльдар (как Ангарный отсек образца «Юпитер»)","arcs":["star","port"],"count":2,"type":"bay","power":1,"range":0,"strength":2,"damage":"","crit":0,"props":"Истребители «Тёмная Звезда», бомбардировщики «Орёл»"}
    ]
  },
  {
    id: "tau-orbital-city", page: 250, group: "Станции", type: "other",
    name: "Орбитальный город тау / Tau Orbital City", hull: "Орбитальный город тау",
    stats: {"spd":0,"mn":0,"dt":20,"arm":24,"vs":2,"hi":200,"tr":6,"hdw":0,"turn":"—","wc":"К5, ПБ1, ЛБ1","spc":[69,69],"power":[56,101],"lc":69,"pc":6,"cp":100,"cm":100,"cr":40},
    props: "Internal Defense (+15)",
    note: "Дроны защищают станцию от абордажа. Укороченные рельсотроны сохраняют правило «Разрывающее броню» при S 4 и RNG 12.",
    nodes: [
      {"kind":"drive","name":"Генераторий тау (как Генераторий образца V)"},
      {"kind":"voidShield","name":"Дефлекторные щиты"},
      {"kind":"bridge","name":"Мостик воздушной касты","props":"Aimer (+5), Control Features (+5/Command), Robust Design (3)"},
      {"kind":"lifeSustainer","name":"Система жизнеобеспечения тау (как Система жизнеобеспечения образца «Витэ»)"},
      {"kind":"quarters","name":"Жилые сектора каст"},
      {"kind":"augur","name":"Сенсорная сеть","props":"External, RNG 20"},
      {"kind":"supplemental","name":"Система наведения Огненной касты","props":"Aimer (+5), Xenotech (Tau/D)"},
      {"kind":"supplemental","name":"Медицинский сектор Земной касты","props":"Control Features (+20/Medicae в узле), Xenotech (Tau/D)"}
    ],
    weapons: [
      {"name":"2 батареи рельсотронов тау","arcs":["keel"],"count":2,"type":"macrobattery","power":8,"range":12,"strength":4,"damage":"1d10+4","crit":4,"props":"Xenotech (Tau/D), Особое"},
      {"name":"2 ионных орудия тау","arcs":["keel"],"count":2,"type":"lance","power":9,"range":14,"strength":1,"damage":"1d10+3","crit":3,"props":"Xenotech (Tau/D), Penetrating (Armour), Chain Reaction (2)"},
      {"name":"Ракетная установка тау","arcs":["keel"],"count":1,"type":"torpedo","power":2,"range":60,"strength":6,"damage":"2d10+14","crit":10,"props":"Explosive, Penetrating (Void Shields); ракеты тау: Плазменная боеголовка и Самонаводящаяся система наведения (+30), SPD 10, Terminal Penetration (3)"},
      {"name":"2 ангара, по 1 на ЛБ и ПБ","arcs":["star","port"],"count":2,"type":"bay","power":1,"range":0,"strength":2,"damage":"","crit":0,"props":"Истребители «Барракуда», бомбардировщики «Манта»"}
    ]
  },
  {
    id: "necron-stasis-docks", page: 250, group: "Станции", type: "other",
    name: "Стазис-доки некронов / Necron Stasis Docks", hull: "Стазис-доки некронов",
    stats: {"spd":0,"mn":0,"dt":15,"arm":30,"vs":0,"hi":250,"tr":4,"hdw":0,"turn":"—","wc":"К4","spc":[33,33],"power":[46,94],"lc":33,"pc":3,"cp":100,"cm":100,"cr":50},
    props: "",
    note: "Каждый СХ восстанавливает 1d5 HI. Шум боя, абордажа или провал Tech-Use требует броска 1d10. На 1 по решению МИ пробуждается спящий корабль.",
    nodes: [
      {"kind":"drive","name":"Генераторы-гробницы","props":"Xenotech (Necrons/D), Self-Sustaining"},
      {"kind":"voidShield","name":"Проекторы квантового щита некронов","props":"Xenotech (Necrons/D), Robust Design (6; весь урон), Особое"},
      {"kind":"bridge","name":"Мостик-криптограф","props":"Aimer (+5), Control Features (+5/Command), Robust Design (3)"},
      {"kind":"augur","name":"Сенсоры гробниц","props":"External, RNG 20"},
      {"kind":"supplemental","name":"Целеуказательная матрица","props":"Aimer (+5), Xenotech (Necrons/D)"},
      {"kind":"supplemental","name":"Стражевые протоколы","props":"Internal Defense (+10), Tempered Flesh (+1), Xenotech (Necrons/D)"}
    ],
    weapons: [
      {"name":"3 молниевые дуги некронов","arcs":["keel"],"count":3,"type":"macrobattery","power":6,"range":6,"strength":4,"damage":"1d10+4","crit":4,"props":"Xenotech (Necrons/D), Penetrating (Holofields), Overreach"},
      {"name":"Генератор звёздных импульсов некронов","arcs":["keel"],"count":1,"type":"macrobattery","power":8,"range":4,"strength":1,"damage":"1d10","crit":3,"props":"Xenotech (Necrons/D), Особое"}
    ]
  },
];
