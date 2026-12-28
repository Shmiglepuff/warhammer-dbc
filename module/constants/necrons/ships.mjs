// module/constants/necrons/ships.mjs
// Безынерционный Флот и Корабли-Гробницы «Liber Aeternum» (Гл. IX, ч. II, стр. 220–236; Книга Пустоты DoomBC).
import { NECRON_SRC } from "./core.mjs";

/** 9 Классов Кораблей-Гробниц (стр. 222–224). */
export const NECRON_VOIDSHIPS = [
  { id: "taweret", name: "Транспорт класса «Таверет»", en: "Taweret-Class", type: "Transport", length: "3.1 км", mass: "12 Мт", legion: "14 000", spd: 7, hdw: 7, mn: 8, dt: 10, hi: 60, arm: 19, tr: 2, spc: 56, sp: 44, readySp: 60, rarity: "R2", turn: "90°", slots: "Нос 1, Лев. 1, Прав. 1", traits: "In-build (Гробничный Стазис-Трюм 1/2: LC +20, Robust Design 6 груз), Hybrid Ship (двиг./щиты ЛК), Internal Defense (+5)", livingMetalHi: 1, source: NECRON_SRC },
  { id: "dirge", name: "Рейдер класса «Дирж»", en: "Dirge-Class", type: "Raider", length: "1.1 км", mass: "2.4 Мт", legion: "2 500", spd: 12, hdw: 10, mn: 34, dt: 18, hi: 30, arm: 17, tr: 1, spc: 36, sp: 38, readySp: 48, rarity: "R1", turn: "90°", slots: "Нос 1", traits: "Void Shadow (+15/+15), Thrust (+1)", livingMetalHi: 1, source: NECRON_SRC },
  { id: "jackal", name: "Фрегат класса «Шакал»", en: "Jackal-Class", type: "Frigate", length: "1.9 км", mass: "5.5 Мт", legion: "6 000", spd: 11, hdw: 9, mn: 26, dt: 12, hi: 40, arm: 19, tr: 2, spc: 44, sp: 46, readySp: 57, rarity: "R1", turn: "90°", slots: "Нос 1, Спина 1", traits: "Internal Defense (+5)", livingMetalHi: 1, source: NECRON_SRC },
  { id: "shroud", name: "Лёгкий крейсер класса «Покров»", en: "Shroud-Class", type: "Light Cruiser", length: "3.8 км", mass: "16 Мт", legion: "18 000", spd: 10, hdw: 9, mn: 22, dt: 22, hi: 58, arm: 20, tr: 2, spc: 62, sp: 64, readySp: 82, rarity: "R2", turn: "45°", slots: "Нос 1, Лев. 1, Прав. 1", traits: "Void Shadow (+20/+25), Thrust (+1)", livingMetalHi: 2, source: NECRON_SRC },
  { id: "khopesh", name: "Лёгкий крейсер класса «Кхопеш»", en: "Khopesh-Class", type: "Light Cruiser", length: "4.1 км", mass: "19 Мт", legion: "22 000", spd: 9, hdw: 8, mn: 18, dt: 14, hi: 66, arm: 21, tr: 2, spc: 66, sp: 66, readySp: 82, rarity: "R2", turn: "45°", slots: "Нос 1, Спина 1, Лев. 1, Прав. 1", traits: "Aimer (+5 при стрельбе по одной цели в СХ); также шасси «Картуш» и «Сехем»", livingMetalHi: 2, source: NECRON_SRC },
  { id: "scythe", name: "Крейсер класса «Жнец»", en: "Scythe-Class", type: "Cruiser", length: "5.8 км", mass: "34 Мт", legion: "45 000", spd: 8, hdw: 7, mn: 15, dt: 14, hi: 82, arm: 22, tr: 3, spc: 84, sp: 82, readySp: 111, rarity: "R3", turn: "45°", slots: "Нос 1, Киль 1, Лев. 2, Прав. 2", traits: "Internal Defense (+10) · Флагман Царского Домена Ранга III", livingMetalHi: 2, source: NECRON_SRC },
  { id: "scourge", name: "Гранд-крейсер класса «Бич»", en: "Scourge-Class", type: "Grand Cruiser", length: "7.4 км", mass: "52 Мт", legion: "80 000", spd: 7, hdw: 7, mn: 10, dt: 14, hi: 106, arm: 23, tr: 3, spc: 104, sp: 96, readySp: 131, rarity: "R3", turn: "45°", slots: "Нос 1, Спина 1, Киль 1, Лев. 2, Прав. 2", traits: "Internal Defense (+10), Deadly Ramming (1d5)", livingMetalHi: 3, source: NECRON_SRC },
  { id: "cairn", name: "Линкор-Гробница класса «Каирн»", en: "Cairn-Class", type: "Battleship", length: "15 км", mass: "120 Мт", legion: "250 000", spd: 6, hdw: 6, mn: 5, dt: 18, hi: 145, arm: 25, tr: 5, spc: 142, sp: 125, readySp: 176, rarity: "R4", turn: "45°", slots: "Нос 1, Спина 1, Киль 2, Лев. 3, Прав. 3", traits: "Dreadnought · Флагман Царского Домена Ранга IV", livingMetalHi: "1d5", source: NECRON_SRC },
  { id: "atet", name: "Сверхлинкор класса «Атет»", en: "Atet-Class", type: "Battleship", length: "22 км", mass: "210 Мт", legion: "500 000+", spd: 5, hdw: 6, mn: -5, dt: 20, hi: 215, arm: 28, tr: 6, spc: 178, sp: 148, readySp: 201, rarity: "R5", turn: "45°", slots: "Нос 2, Спина 2, Киль 2, Лев. 3, Прав. 3", traits: "Dreadnought, Breathing Heat (+20), Internal Defense (+5), In-build (Десантная Крипта Монолитов 1/4)", livingMetalHi: "1d5", source: NECRON_SRC },
];

/** 7 Династических Апгрейдов Флота (стр. 226). */
export const NECRON_FLEET_DYNASTY_UPGRADES = [
  { dynasty: "sautekh", name: "Флот Саутеха", desc: "Control Features (+10/Command), +5 Иниц. эскадры; 1/бой 2 разных приказа Командира на Мостике за 1 СХ." },
  { dynasty: "nephrekh", name: "Флот Нефреха", desc: "Fast (+1), Maneuverable (+5); рывки на Полном Ходу / Форсаже / боковые ≤SPD/2 безопасно фазируют сквозь астероиды, обломки и мины." },
  { dynasty: "mephrit", name: "Флот Мефрита", desc: "Long Range (+2; лэнсы и макробатареи), Orbital Strike (+15); некронские орудия на ≤RNG/2 наносят +1 урон." },
  { dynasty: "nihilakh", name: "Флот Нигилаха", desc: "Armored (+1), Internal Defense (+10); движение ≤SPD/2 улучшает Robust Design Квантового Щита на −1 шаг (мин. 4) до след. СХ." },
  { dynasty: "novokh", name: "Флот Новока", desc: "Deadly Ramming (+1d5), Control Features (+10/Command на Абордаж / Hit & Run); потери CP и CM врага при абордаже +2." },
  { dynasty: "szarekhan", name: "Флот Сарехана", desc: "Sacred (4/0), Easy to Repair (2); 1/СХ переброс 1 проваленного Robust Design против Крита или варп-атаки." },
  { dynasty: "ogdobekh", name: "Флот Огдобиха", desc: "Rugged Hull (+6; крейсеры+ +10) и +1 HI/СХ Живого Металла (складывается с Каноптековой Ремонтной Сетью)." },
];

/** Компоненты Кораблей-Гробниц с Двойной Экономикой SP (Некроны / Чужаки, стр. 227–232). */
export const NECRON_SHIP_COMPONENTS = [
  // Двигатели
  { cat: "engine", name: "Безынерционный Двигатель Некронов", sp: "1 / 6", rarity: "R1 / R5", origin: "D", desc: "P.Gen 50/67/82/94, SPC 9/10/12/14, Inertialess, Self-Sustaining, FTL (1.5), Replacer (Warp/Geller/Occulum)." },
  { cat: "engine", name: "Фазово-Призрачный Двигатель", sp: "2 / 7", rarity: "R2 / R5", origin: "D", desc: "P.Gen 46/62/76, SPC 8/9/11, Void Shadow (+15/+15), Fast (+1)." },
  { cat: "engine", name: "Сингулярное Безынерционное Ядро", sp: "3 / 8", rarity: "R3 / R5", origin: "D", desc: "Крейсеры+: P.Gen 98/122/165, SPC 14/16/18, FTL (1.25), Robust Design (5; двиг.)." },
  // Квантовые щиты (VS 0)
  { cat: "shield", name: "Проекторы Квантовых Щитов", sp: "1 / 3", rarity: "R1 / R5", origin: "D", desc: "P 6/8/10, SPC 2, VS 0, Robust Design (6; весь урон)." },
  { cat: "shield", name: "Экран Фазовой Завесы", sp: "2 / 5", rarity: "R2 / R5", origin: "D", desc: "P 6/8, SPC 2, Robust Design (7), Void Shadow (+15/+20), −15 сканы врага >10 VU." },
  { cat: "shield", name: "Перегруженный Квантовый Массив", sp: "3 / —", rarity: "R3 / —", origin: "E", desc: "Крейсеры+: P 11/14, SPC 3, Robust Design (5; весь урон; при 1 падает до 7 до след. СХ)." },
  // Мостики, Крипты, Авгуры
  { cat: "bridge", name: "Криптографический Мостик", sp: "1 / 4", rarity: "R1 / R4", origin: "D", desc: "P 2/3, SPC 1/2, Aimer +5, Control +5/Cmd, RD 3." },
  { cat: "bridge", name: "Помост Астромантии Криптеков", sp: "2 / —", rarity: "R2 / —", origin: "E", desc: "P 3/4, SPC 2, Sensitive +10, Control +10/TU & Scrutiny, −1 Заряд пуст. действий, 1/бой беспл. Arc Augury." },
  { cat: "bridge", name: "Командный Помост Фаэрона", sp: "3 / —", rarity: "R3 / —", origin: "E", desc: "Крейсеры+: P 4, SPC 3, Control +10/Cmd, Int Def +10, Enduring Spirit +2, строй 6 VU, +5 Иниц. эскадры." },
  { cat: "crypt", name: "Легионные Стазис-Крипты", sp: "0 / —", rarity: "R0 / —", origin: "E", desc: "P 2/3/4, SPC 2/3/4, Tempered Flesh +1, Enduring Spirit +1." },
  { cat: "crypt", name: "Саркофаги Быстрой Реанимации", sp: "2 / —", rarity: "R2 / —", origin: "E", desc: "P 3/4/5, SPC 3/4/5, Tempered Flesh +2, Int Def +5, авто +1d10 CP после боя." },
  { cat: "augur", name: "Тахионная Паутина Ауспексов", sp: "2 / 5", rarity: "R2 / R5", origin: "D", desc: "DT +20, RNG 30, P 5, Control +10 Focused Augury/Vuln Scan, игнор туманностей и астероидов." },
  { cat: "augur", name: "Солярный Хронометрический Массив", sp: "3 / —", rarity: "R3 / —", origin: "E", desc: "ЛК+: DT +20, RNG 25, P 6, Aimer +5, 1/бой заставляет 1 врага в 15 VU объявить манёвр раньше вас." },
  // 8 Вооружений (Self-Sustaining)
  { cat: "weapon", name: "Дуговая Батарея Молний (Lightning Arc)", sp: "1 / 4", rarity: "R1 / R5", origin: "D", desc: "Макро: P 6/SPC 3, S 4, 1d10+4, Crit 4, RNG 6, Penetrating (Holofields), Overreach." },
  { cat: "weapon", name: "Бортовая Дуговая Батарея", sp: "2 / 5", rarity: "R2 / R5", origin: "D", desc: "Макро ЛК+ (Борт): P 10/SPC 5, S 6, 1d10+4, Crit 4, RNG 6, Penetrating (Holofields), Overreach." },
  { cat: "weapon", name: "Батарея Гаусс-Потока", sp: "2 / 4", rarity: "R2 / R5", origin: "D", desc: "Макро: P 7/SPC 3, S 5, 1d10+3, Crit 3, RNG 5, Penetrating (Holofields); Крит снимает −2 ARM (до −6)." },
  { cat: "weapon", name: "Генератор Звёздного Импульса", sp: "2 / 6", rarity: "R2 / R4", origin: "D", desc: "Макро (Киль): P 8/SPC 5, S 1, 1d10, Crit 3, RNG 4; уничтожает все не-некронские торпеды и МЛА в 4 VU." },
  { cat: "weapon", name: "Корпускулярный Хлыст (Particle Whip)", sp: "2 / 5", rarity: "R2 / R5", origin: "D", desc: "Лэнс: P 10/SPC 4, S 2, 1d10+4, Crit 2, RNG 9, Penetrating (Armour, Holofields); 3+ СУ игнорируют Пустотные Щиты." },
  { cat: "weapon", name: "Тяжёлый Корпускулярный Хлыст", sp: "4 / 7", rarity: "R3 / R5", origin: "D", desc: "Лэнс ГК/ЛК (Нос/Спина): P 14/SPC 6, S 3, 1d10+5, Crit 2, RNG 10, Chain Reaction (2); 2+ СУ игнор Пустотные Щиты." },
  { cat: "weapon", name: "Пустотный Луч Судного Дня", sp: "4 / —", rarity: "R4 / —", origin: "E", desc: "Лэнс Кр+ (Нос/Киль): P 13/SPC 6, S 1, 2d10+8, Crit 2, RNG 12, Orbital Strike (+15), Slow Reload; 2+ СУ крит и блок перезарядки щитов 1 СХ." },
  { cat: "weapon", name: "Портальный Ангар Запуска", sp: "2 / —", rarity: "R2 / —", origin: "E", desc: "Ангар: P 2/SPC 4 (S 2) или P 3/SPC 6 (S 3), Repair Deck, +15 Refit Ordnance. МЛА: Роковая Коса, Ночной Саван, Ночная Коса, Рой-Пиявки." },
  // Ключевые дополнительные узлы (13)
  { cat: "supp", name: "Гробничный Портальный Массив", sp: "2 / —", rarity: "R2 / —", origin: "E", desc: "P 4/SPC 2: ≤4 VU телепорт сквозь поднятые Пустотные щиты (+20 Cmd H&R, кап +30), дистанционный абордаж без сцепки." },
  { cat: "supp", name: "Гробница Ужаса (Sepulchre)", sp: "4 / —", rarity: "R4 / —", origin: "E", desc: "ГК/ЛК: P 10/SPC 4; 1/СХ волна ужаса 6 VU: живым кораблям −2d5 CM, псайкерам/Навигаторам −30 и ×2 Угрозы Варпа." },
  { cat: "supp", name: "Ноктилитовая Нуль-Матрица", sp: "2 / 5", rarity: "R2 / R5", origin: "D", desc: "P 5/SPC 2, Sacred (5/0): 8 VU −20 вражеским Астропатам/Навигаторам/псайкерам, +15 к Штилю Сектора." },
  { cat: "supp", name: "Каноптековая Ремонтная Сеть", sp: "2 / 5", rarity: "R2 / R5", origin: "D", desc: "P 3/SPC 2, Easy to Repair (5): +1 HI/СХ Живого Металла (работает даже на не-некронском корабле!), −1 СХ Аварийного ремонта." },
  { cat: "supp", name: "Ядро Тессерактового Хранилища", sp: "4 / —", rarity: "R4 / —", origin: "E", desc: "Кр+: P 6/SPC 4, вмещает Темницу Хранителя (Ранг III–IV), открывает постоянный Звёздный Сифон К'Тан." },
  { cat: "supp", name: "Десантная Крипта Монолитов", sp: "2 / —", rarity: "R2 / —", origin: "E", desc: "P 4/SPC 5, LC (25; техника/легионы): 4 Монолита/Обелиска/Сераптека + 20 лёгкой техники, +15 высадка сквозь ПВО." },
  // Liber Aeternum, с. 228, 231–232. Первая цена для династий, вторая для ксено-интеграции.
  { cat:"bridge", name:"Автономный Нейро-Узел", sp:"1 / —", rarity:"R1 / —", origin:"E", desc:"P 2, SPC 1. Транспорты, рейдеры и фрегаты. Proficiency (+5), Robust Design (4, мостик). При критическом результате 8 штраф за обезглавление −10." },
  { cat:"crypt", name:"Залы Свежевателей / Уничтожителей", sp:"2 / —", rarity:"R2 / —", origin:"E", desc:"P 2/3, SPC 2/3. Control Features (+15 Command для абордажа и налёта), High Spirit (−10). После победы в абордаже цель теряет ещё 1d5 CM." },
  { cat:"crypt", name:"Призматическая Стазис-Галерея", sp:"2 / —", rarity:"R2 / —", origin:"E", desc:"P 3, SPC 4. Транспорты и Л.Кр+. LC (+15), PC (10), экспонаты в стазисе без штрафа CM. Robust Design (6, грузы), нет порчи грузов." },
  { cat:"augur", name:"Сенсоры Гробниц", sp:"0 / 4", rarity:"R0 / R4", origin:"D", desc:"P 3, SPC 0. DT +15, RNG 20. External, Rad-Shielded. Тахионная связь в пределах сектора." },
  { cat:"supp", name:"Целеуказательная Матрица", sp:"1 / 3", rarity:"R1 / R4", origin:"D", desc:"P 2, SPC 1. Aimer (+5). Связывает батареи в общую сеть наведения." },
  { cat:"supp", name:"Стражевые Протоколы", sp:"1 / 3", rarity:"R1 / R4", origin:"D", desc:"P 2, SPC 1. Internal Defense (+10), Tempered Flesh (+1)." },
  { cat:"supp", name:"Корабельный Ключ Дольмена", sp:"3 / —", rarity:"R3 / —", origin:"E", desc:"P 6, SPC 3. Л.Кр+. Переход через Врата для отряда до четырёх судов без Геоманта. Раз за арку можно открыть временный проход с риском обвала и засады." },
  { cat:"supp", name:"Фазовый Маскировщик «Сумрак»", sp:"2 / 5", rarity:"R2 / R5", origin:"D", desc:"P 4, SPC 0. Рейдеры, фрегаты и лёгкие крейсеры. External, Void Shadow (+20/+25). На тихом ходу безопасный проход мин и астероидов. Стрельба снимает маскировку до следующего СХ." },
  { cat:"supp", name:"Звёздный Жнец-Коллектор", sp:"2 / 4", rarity:"R2 / R4", origin:"D", desc:"P 4, SPC 0. Транспорты и Кр+. External, Extractor. Неделя на низкой орбите звезды восполняет живой металл и до 15 HI." },
  { cat:"supp", name:"Хронометрический Стабилизатор", sp:"3 / —", rarity:"R3 / —", origin:"E", desc:"P 4, SPC 1. Integral (мостик). Раз за бой бесплатно перебросьте неудачный манёвр или Robust Design для одного пропущенного крита." },
  { cat:"supp", name:"Матрица Ноосферного Перехвата", sp:"2 / 5", rarity:"R2 / R5", origin:"D", desc:"P 3, SPC 1. +20 для подавления связи в 10 ПЕ. При победе на 2+ успеха цель теряет захват и получает −10 BS на один СХ." },
];

/** Пустотные действия на мостике (6 Криптека + 3 Владыки + Звёздный Сифон К'Тан, стр. 234–235). */
export const NECRON_BRIDGE_ACTIONS = [
  { role: "cryptek", name: "Резонанс Квантового Щита", desc: "2 Зар. (1 с Помостом), TU/Astromancy + CR×3 (Войдмант +15): −1 шаг RD щита (мин. 4) ИЛИ +1d5+1 HI." },
  { role: "cryptek", name: "Фазовый Ход Корабля", desc: "1 СХ корабль безопасно фазирует сквозь астероиды, минные поля и обломки." },
  { role: "cryptek", name: "Звёздный Пробой Щитов", desc: "Следующий залп срывает +2 доп. VS (+1 шаг чужому Квантовому Щиту) и −3 ARM поражённой проекции на 1 СХ." },
  { role: "cryptek", name: "Темпоральный Сдвиг Курса", desc: "Переброс проваленного манёвра ИЛИ +3 Иниц. и −15 по вражеским торпедам и МЛА." },
  { role: "cryptek", name: "Ноосферный Штурм Палуб", desc: "≤6 VU: −20 вражеской стрельбе/обнаружению на 1 СХ и +10 к портальному абордажу." },
  { role: "cryptek", name: "Ноктилитовый Штиль Сектора", desc: "10 VU: −30 Астропатам/Навигаторам; встречный против Навигатора срывает варп-прыжок на 1d5 СХ и даёт −20 манёвру, −1d5 CM." },
  { role: "overlord", name: "Синхронизация Батарей", desc: "1 Импульс, Command/Tactica +0: Aimer (+10) всем орудиям (или +15 одному + переброс 1 на уроне или +1 СУ на пробой щитов)." },
  { role: "overlord", name: "Портально-Гробничный Штурм", desc: "+10 Абордаж / Hit & Run ≤4 VU, +1 доп. Крит при победе." },
  { role: "overlord", name: "Безынерционный Приказ", desc: "+2 VU скорости со свободным безынерционным сдвигом даже крейсерам/линкорам, −15 враж. торпедам/МЛА." },
  { role: "keeper", name: "Залп Звёздного Сифона К'Тан (Ранг III–IV)", desc: "TU/FL C'tan +0 (+1 стартовая Печать на след. бой): +2 доп. VS, на 2+ СУ +1d5 HI + эффект Аспекта К'Тан." },
];
