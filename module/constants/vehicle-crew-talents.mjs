// module/constants/vehicle-crew-talents.mjs
// Мост талантов экипажа, пилотов, всадников и Дредноутов к боевой автоматике техники (строго L1).
// Не импортирует ничего выше module/constants/; безопасные регэкспы для кириллицы.

const DRIVER_ROLES    = Object.freeze(["driver", "pilot", "dreadnought"]);
const PILOT_CMD_ROLES = Object.freeze(["driver", "pilot", "commander", "dreadnought"]);
const GUNNER_ROLES    = Object.freeze(["gunner", "driver", "pilot", "commander", "dreadnought"]);
const COMMAND_ROLES   = Object.freeze(["commander", "driver", "pilot", "dreadnought"]);
const DREAD_ROLES     = Object.freeze(["pilot", "driver", "commander", "dreadnought"]);
const LOADER_ROLES    = Object.freeze(["loader", "gunner", "commander", "driver", "pilot"]);
const ALL_CREW_ROLES  = Object.freeze(["commander", "driver", "pilot", "gunner", "loader", "dreadnought"]);

function _charBonus(actor, key, fallback = 3) {
  const ch = actor?.system?.characteristics?.[key];
  if (!ch) return fallback;
  const direct = Number(ch.bonus);
  if (Number.isFinite(direct) && direct > 0) return direct;
  const tot = Number(ch.total ?? ch.base ?? ch.value);
  if (Number.isFinite(tot) && tot > 0) return Math.floor(tot / 10) + (Number(ch.unnatural) || 0);
  return fallback;
}

function _actorItems(actor) {
  if (!actor?.items) return [];
  if (Array.isArray(actor.items)) return actor.items;
  if (typeof actor.items.values === "function") return [...actor.items.values()];
  return [...actor.items];
}

/**
 * Каноничный справочник талантов экипажа техники, пилотов, всадников и Дредноутов
 * (соответствует module/constants/talents-library.mjs: Всадник, Пилот, Техника/Дредноуты, Аэльдари).
 */
export const VEHICLE_CREW_TALENT_SPECS = Object.freeze([
  // ── Дредноуты (12 каноничных талантов DoomBC_Machines.pdf) ─────────────────
  {
    key: "ancientOfWar",
    name: "Ancient of War / Древний Воин",
    pattern: /Ancient\s+of\s+War|Древний\s+Воин/i,
    roles: DREAD_ROLES,
    summary: "+10 аура командования (союзным Астартес в 20 м против Страха/Подавления)",
    apply: (out) => {
      out.commandAuraBonus += 10;
      out.notes.push("Древний Воин: +10 союзным Астартес в 20 м против Страха/Подавления, +20 Lore (War/Tactica).");
    }
  },
  {
    key: "ironcladWill",
    name: "Ironclad Will / Железная Воля",
    pattern: /Ironclad\s+Will|Железная\s+Воля/i,
    roles: DREAD_ROLES,
    summary: "+20 к тестам Рассудка, +10 защита Саркофага/психики",
    apply: (out) => {
      out.sarcophagusBonus += 10;
      out.notes.push("Железная Воля: +20 к тестам Рассудка и +10 сопротивление психосилам разума/Одержимости.");
    }
  },
  {
    key: "relentlessAdvance",
    name: "Relentless Advance / Неумолимое Наступление",
    pattern: /Relentless\s+Advance|Неумолимое\s+Наступление/i,
    roles: GUNNER_ROLES,
    summary: "+10 BS на ходу (без штрафа за Полный Ход), +10 Наблюдение, переброс клинов",
    apply: (out) => {
      out.bsBonus += 10;
      out.overwatchBonus += 10;
      out.notes.push("Неумолимое Наступление: стрельба из тяжёлого оружия на Полном Ходу без штрафа и с перебросом клинов.");
    }
  },
  {
    key: "crushingStride",
    name: "Crushing Stride / Сокрушающая Поступь",
    pattern: /Crushing\s+Stride|Сокрушающая\s+Поступь/i,
    roles: DREAD_ROLES,
    summary: "Таран/Топот при Натиске: +1d10, +S.b урона, Pen +4, сбивает пехоту",
    apply: (out, actor) => {
      const sb = _charBonus(actor, "s", 4);
      out.ramBonusDice += 1;
      out.ramBonusFlat += sb;
      out.ramPen += 4;
      out.notes.push(`Сокрушающая Поступь: при Натиске доп. Таран/Топот +1d10+${sb}, Pen +4 (сбивает пехоту ≤2).`);
    }
  },
  {
    key: "sarcophagusBastion",
    name: "Sarcophagus Bastion / Бастион Саркофага",
    pattern: /Sarcophagus\s+Bastion|Бастион\s+Саркофага/i,
    roles: DREAD_ROLES,
    summary: "Крит в Корпус −2 (мин. 1), +2 Саркофаг/AP, переброс против Пожара",
    apply: (out) => {
      out.critReduce += 2;
      out.sarcophagusBonus += 2;
      out.apAllBonus += 2;
      out.fireCritReroll = true;
      out.notes.push("Бастион Саркофага: криты в Корпус −2 (мин. 1), +2 AP/Саркофаг и переброс против Пожара.");
    }
  },
  {
    key: "twinLinkedMastery",
    name: "Twin-Linked Mastery / Мастер Спаренных Орудий",
    pattern: /Twin-?Linked\s+Mastery|Мастер\s+Спаренных\s+Орудий/i,
    roles: GUNNER_ROLES,
    summary: "Спаренное оружие при успехе обоих бросков +2 доп. попадания (+1 сверх нормы), +5 BS",
    apply: (out) => {
      out.twinLinkedBonus += 1;
      out.bsBonus += 5;
      out.notes.push("Мастер Спаренных Орудий: при успехе обоих бросков Спаренного оружия +2 доп. попадания вместо +1.");
    }
  },
  {
    key: "furyOfTheAncients",
    name: "Fury of the Ancients / Ярость Древних",
    pattern: /Fury\s+of\s+the\s+Ancients|Ярость\s+Древних/i,
    roles: DREAD_ROLES,
    summary: "При <50% Структуры: +10 WS, +2 S.b, иммунитет к Оглушению",
    apply: (out, _actor, vehicleState) => {
      const hasLimit = Boolean(vehicleState && Number(vehicleState.structureMax) > 0);
      const belowHalf = !hasLimit || (Number(vehicleState.structureValue) < Number(vehicleState.structureMax) * 0.5);
      if (belowHalf) {
        out.wsBonus += 10;
        out.unnaturalSBonus += 2;
        out.ramBonusFlat += 2;
        out.stunImmune = true;
        out.furyActive = true;
        out.notes.push("Ярость Древних АКТИВНА: +10 WS, +2 S.b и иммунитет к Оглушению.");
      } else {
        out.notes.push("Ярость Древних (ожидает <50% Структуры): даст +10 WS, +2 S.b и иммунитет к Оглушению.");
      }
    }
  },
  {
    key: "siegeBreaker",
    name: "Siege Breaker / Сокрушитель Осады",
    pattern: /Siege\s+Breaker|Сокрушитель\s+Осады/i,
    roles: GUNNER_ROLES,
    summary: "Против укреплений и техники: Wrecker (2), +4 к урону и +4 к Пробитию",
    apply: (out) => {
      out.siegeBonusDmg += 4;
      out.siegeBonusPen += 4;
      out.ramPen += 4;
      out.notes.push("Сокрушитель Осады: атаки по укреплениям и технике получают Wrecker (2), +4 Dmg и +4 Pen.");
    }
  },
  {
    key: "venerableWisdom",
    name: "Venerable Wisdom / Почтенная Мудрость",
    pattern: /Venerable\s+Wisdom|Почтенная\s+Мудрость/i,
    roles: DREAD_ROLES,
    summary: "+20 аура командования (30 м) и −1 к тяжести крит-эффекта (переброс раз в бой)",
    apply: (out) => {
      out.commandAuraBonus += 20;
      out.critReduce += 1;
      out.notes.push("Почтенная Мудрость: раз в бой переброс Структуры/крит-эффекта или +20 Command союзникам в 30 м.");
    }
  },
  {
    key: "adamantineParry",
    name: "Adamantine Parry / Адамантиевое Парирование",
    pattern: /Adamantine\s+Parry|Адамантиевое\s+Парирование/i,
    roles: DREAD_ROLES,
    summary: "Убирает штраф Размера при Парировании, +10 WS на парирование, +1 Реакция",
    apply: (out) => {
      out.wsBonus += 10;
      out.extraReaction += 1;
      out.parryExtraReaction += 1;
      out.ignoreParrySizePenalty = true;
      out.notes.push("Адамантиевое Парирование: без штрафа Размера при Парировании и +1 Реакция (только Парирование).");
    }
  },
  {
    key: "helbruteRampage",
    name: "Helbrute Rampage / Буйство Хелбрута",
    pattern: /Helbrute\s+Rampage|Буйство\s+Хелбрута/i,
    roles: DREAD_ROLES,
    summary: "+5 WS/BS; при получении урона — бесплатная Свободная атака в начале хода",
    apply: (out) => {
      out.wsBonus += 5;
      out.bsBonus += 5;
      out.helbruteRampage = true;
      out.notes.push("Буйство Хелбрута: после непоглощённого урона — бесплатная Свободная атака ближайшей цели.");
    }
  },
  {
    key: "eternalVigil",
    name: "Eternal Vigil / Вечное Бдение",
    pattern: /Eternal\s+Vigil|Вечное\s+Бдение/i,
    roles: DREAD_ROLES,
    summary: "Потеря Рассудка вдвое (▼), +10 Саркофаг/бдение ×2 срока",
    apply: (out) => {
      out.sarcophagusBonus += 10;
      out.sanityLossHalved = true;
      out.notes.push("Вечное Бдение: потеря Рассудка снижена вдвое (▼), удвоенное бодрствование без гибернации.");
    }
  },

  // ── Пилот (13 каноничных талантов) ─────────────────────────────────────────
  {
    key: "pedalToMetal",
    name: "Pedal to Metal / Педаль в Пол",
    pattern: /Pedal\s+to\s+(?:the\s+)?Metal|Педаль\s+в\s+Пол/i,
    roles: DRIVER_ROLES,
    summary: "+P.b к SPD (рывок по прямой без поворотов и Виража)",
    apply: (out, actor) => {
      const pb = Math.max(1, _charBonus(actor, "per", 3));
      out.spdBonus += pb;
      out.notes.push(`Педаль в Пол: рывок +${pb} SPD (без поворотов и Виража в этот ход).`);
    }
  },
  {
    key: "pushTheLimit",
    name: "Push the Limit / Преодолеть Предел",
    pattern: /Push\s+the\s+Limit|Преодолеть\s+Предел/i,
    roles: DRIVER_ROLES,
    summary: "+10 к Operate на манёвры (при провале 1 непогл. урон/СУП в шасси)",
    apply: (out) => {
      out.manoeuvreBonus += 10;
      out.notes.push("Преодолеть Предел: раз в раунд +10 Operate на манёвры (провал: 1 непогл. урон за СУП).");
    }
  },
  {
    key: "putThatOut",
    name: "Put That Out! / Гаси Это!",
    pattern: /Put\s+That\s+Out|Гаси\s+Это/i,
    roles: ALL_CREW_ROLES,
    summary: "Гарантированное тушение Пожара за полное действие (+10 тушение)",
    apply: (out) => {
      out.fireExtinguishBonus += 10;
      out.notes.push("Гаси Это!: полное действие тушит Пожар в машине (ценой 1 Усталости и 1d10 E(Fl)).");
    }
  },
  {
    key: "screechingSteel",
    name: "Screeching Steel / С Визгом Стали",
    pattern: /Screeching\s+Steel|С\s+Визгом\s+Стали/i,
    roles: GUNNER_ROLES,
    summary: "Стрельба из орудия с поломкой «Орудие Заклинило» за 1 Усталости",
    apply: (out) => {
      out.notes.push("С Визгом Стали: допускает стрельбу из заклинившего орудия прямого управления за 1 Усталости.");
    }
  },
  {
    key: "aceOperator",
    name: "Ace Operator / Ас Оператор",
    pattern: /Ace\s+(?:Operator|Pilot)|Ас[\s-]+(?:Оператор|Пилот)/i,
    roles: DRIVER_ROLES,
    summary: "+10 Манёвр, +5 Вираж, снижение урона Крушения на A.b",
    apply: (out, actor) => {
      const agb = Math.max(1, _charBonus(actor, "ag", 3));
      out.manoeuvreBonus += 10;
      out.swerveBonus += 5;
      out.crashDamageReduce += agb;
      out.notes.push(`Ас Оператор / Пилот: +10 Манёвр, +5 Вираж, ОБ снижает провалы вождения и урон Крушения на ${agb}.`);
    }
  },
  {
    key: "dive",
    name: "Dive / Нырок",
    pattern: /(?:^|[^a-zа-яё])Dive(?:$|[^a-zа-яё])|Нырок/i,
    roles: DRIVER_ROLES,
    summary: "+10 Вираж; на Высокой высоте — уход в Нырок на Приземную от всех атак",
    apply: (out) => {
      out.swerveBonus += 10;
      out.notes.push("Нырок: с Высокой высоты может уйти на Приземную вместо Виража, избегая всех атак (входит в Штопор).");
    }
  },
  {
    key: "hotshotPilot",
    name: "Hotshot Pilot / Искусный Пилот",
    pattern: /Hotshot\s+Pilot|Искусный\s+Пилот/i,
    roles: DRIVER_ROLES,
    summary: "+10 к Маневрированию; вождение незнакомой/ксенотехники лишь с −10",
    apply: (out) => {
      out.manoeuvreBonus += 10;
      out.notes.push("Искусный Пилот: +10 Манёвр, водит ксено- и незнакомую технику лишь со штрафом −10.");
    }
  },
  {
    key: "jink",
    name: "Jink / Манёвр Уклонения",
    pattern: /(?:^|[^a-zа-яё])Jink(?:$|[^a-zа-яё])|Ман[её]вр\s+Уклонения/i,
    roles: DRIVER_ROLES,
    summary: "+10 Jink/Вираж, переброс Виража без штрафов Размера и −Манёвренности",
    apply: (out) => {
      out.jinkBonus += 10;
      out.swerveBonus += 10;
      out.swerveReroll = true;
      out.crashDamageReduce += 3;
      out.notes.push("Манёвр Уклонения (Jink): +10 к Виражу и переброс Виража без штрафов Размера и отрицат. Манёвренности.");
    }
  },
  {
    key: "rollWithIt",
    name: "Roll With It / Выдержи",
    pattern: /Roll\s+With\s+It|Выдержи/i,
    roles: ALL_CREW_ROLES,
    summary: "Крит −1, уклонение экипажа от аварий/взрывов, −3 урон Крушения",
    apply: (out) => {
      out.critReduce += 1;
      out.crashDamageReduce += 3;
      out.notes.push("Выдержи: экипаж может Уклоняться от аварий/взрывов, крит −1.");
    }
  },
  {
    key: "senseOfBalance",
    name: "Sense of Balance / Чувство Баланса",
    pattern: /Sense\s+of\s+Balance|Чувство\s+Баланса/i,
    roles: DRIVER_ROLES,
    summary: "+5 Манёвр; Operate(P)−10 отменяет Опрокидывание шагохода",
    apply: (out) => {
      out.manoeuvreBonus += 5;
      out.notes.push("Чувство Баланса: пилот шагохода может пройти Operate(P)−10, чтобы отменить Опрокидывание.");
    }
  },
  {
    key: "holdHarder",
    name: "Hold Harder! / Держитесь!",
    pattern: /Hold\s+Harder|Держитесь/i,
    roles: DRIVER_ROLES,
    summary: "+20 к Operate на манёвры (провал: крит 1d5 в шасси)",
    apply: (out) => {
      out.manoeuvreBonus += 20;
      out.notes.push("Держитесь!: раз в раунд +20 Operate на манёвры (при провале крит 1d5 в шасси).");
    }
  },
  {
    key: "tankAce",
    name: "Tank Ace / Танковый Ас",
    pattern: /Tank\s+Ace|Танковый\s+Ас/i,
    roles: GUNNER_ROLES,
    summary: "+10 BS, +10 аура; применяет и передаёт экипажу до ½ I.b талантов Стрелка",
    apply: (out) => {
      out.bsBonus += 10;
      out.commandAuraBonus += 10;
      out.notes.push("Танковый Ас: +10 BS и передача до ½ I.b талантов группы Стрелок команде под Командным Присутствием.");
    }
  },
  {
    key: "tankCommander",
    name: "Tank Commander / Танковый Командир",
    pattern: /Tank\s+Commander|Танковый\s+Командир/i,
    roles: COMMAND_ROLES,
    summary: "+10 аура командования, +5 BS, +10 Наблюдение, общая Инициатива и своб. Команда",
    apply: (out) => {
      out.commandAuraBonus += 10;
      out.bsBonus += 5;
      out.overwatchBonus += 10;
      out.notes.push("Танковый Командир: экипаж действует в Инициативу командира, свободная Короткая Команда каждый ход.");
    }
  },

  // ── Всадник (11 каноничных талантов) ───────────────────────────────────────
  {
    key: "defensiveRider",
    name: "Defensive Rider / Всадник-Защитник",
    pattern: /Defensive\s+Rider|Всадник-Защитник/i,
    roles: DRIVER_ROLES,
    summary: "Может принять не-избирательные попадания по байку на себя",
    apply: (out) => {
      out.notes.push("Всадник-Защитник: может перевести не-избирательные попадания по байку на себя.");
    }
  },
  {
    key: "saddleJump",
    name: "Saddle Jump / Прыжок в Седло",
    pattern: /Saddle\s+Jump|Прыжок\s+в\s+Седло/i,
    roles: ALL_CREW_ROLES,
    summary: "Посадка и спешивание с байка/открытой машины свободным действием",
    apply: (out) => {
      out.notes.push("Прыжок в Седло: посадка/высадка свободным действием.");
    }
  },
  {
    key: "skilledRider",
    name: "Skilled Rider / Опытный Всадник",
    pattern: /Skilled\s+Rider|Опытный\s+Всадник/i,
    roles: DRIVER_ROLES,
    summary: "Переброс Виража/удержания, безопасное спрыгивание при Крушении (−3 урон)",
    apply: (out) => {
      out.swerveReroll = true;
      out.crashDamageReduce += 3;
      out.notes.push("Опытный Всадник: переброс удержания, Operate(A)+10 для спрыгивания без урона при крушении.");
    }
  },
  {
    key: "trot",
    name: "Trot / Рысь",
    pattern: /(?:^|[^a-zа-яё])Trot(?:$|[^a-zа-яё])|(?:^|[^а-яё])Рысь(?:$|[^а-яё])/i,
    roles: DRIVER_ROLES,
    summary: "Игнорирует штраф Трудного Ландшафта при движении ≤ SPD",
    apply: (out) => {
      out.ignoreTerrainPenalty = true;
      out.notes.push("Рысь: движение ≤ SPD игнорирует Трудный Ландшафт и штрафы действий.");
    }
  },
  {
    key: "ironMount",
    name: "Iron Mount / Железный Скакун",
    pattern: /Iron\s+Mount|Железный\s+Скакун/i,
    roles: DRIVER_ROLES,
    summary: "+2 AP машине при успешном переносе попадания Operate−10",
    apply: (out) => {
      out.apAllBonus += 2;
      out.notes.push("Железный Скакун: Operate−10 переносит удар на байк/машину и даёт +AP на 3+ СУ.");
    }
  },
  {
    key: "hussar",
    name: "Hussar / Гусар",
    pattern: /(?:^|[^a-zа-яё])Hussar(?:$|[^a-zа-яё])|Гусар/i,
    roles: GUNNER_ROLES,
    summary: "+5 WS; дополнительная рукопашная атака при Налёте/Верховой атаке",
    apply: (out) => {
      out.wsBonus += 5;
      out.notes.push("Гусар: дополнительная атака с Налёта/Верховой атаки (Devastating 2 против Орды).");
    }
  },
  {
    key: "mountSense",
    name: "Mount Sense / Чувство Скакуна",
    pattern: /Mount\s+Sense|Чувство\s+Скакуна/i,
    roles: DRIVER_ROLES,
    summary: "+10 Манёвр и бонус на тесты Трудного Ландшафта",
    apply: (out) => {
      out.manoeuvreBonus += 10;
      out.notes.push("Чувство Скакуна: общая Инициатива и бонус на Трудный Ландшафт.");
    }
  },
  {
    key: "squire",
    name: "Squire / Оруженосец",
    pattern: /(?:^|[^a-zа-яё])Squire(?:$|[^a-zа-яё])|Оруженосец/i,
    roles: PILOT_CMD_ROLES,
    summary: "+10 Манёвр (без штрафа за пассажира), +5 аура командования",
    apply: (out) => {
      out.manoeuvreBonus += 10;
      out.commandAuraBonus += 5;
      out.notes.push("Оруженосец: убирает −10 за пассажира и даёт свободную Короткую Команду.");
    }
  },
  {
    key: "unstoppableCharge",
    name: "Unstoppable Charge / Неостановимый Натиск",
    pattern: /Unstoppable\s+Charge|Неостановимый\s+Натиск/i,
    roles: DRIVER_ROLES,
    summary: "+2 Pen при Натиске/Таране (Felling ½ WS.b)",
    apply: (out) => {
      out.ramPen += 2;
      out.notes.push("Неостановимый Натиск: +2 Pen и Felling (½ WS.b) при Натиске.");
    }
  },
  {
    key: "dragonKnight",
    name: "Dragon Knight / Драконий Рыцарь",
    pattern: /Dragon\s+Knight|Драконий\s+Рыцарь/i,
    roles: PILOT_CMD_ROLES,
    summary: "+5 WS и +5 Вираж (координация атак и уклонений)",
    apply: (out) => {
      out.wsBonus += 5;
      out.swerveBonus += 5;
      out.notes.push("Драконий Рыцарь: полудействие Survival−10 даёт +3×СУ к Атакам или Избеганиям машины.");
    }
  },
  {
    key: "roadkill",
    name: "Roadkill / Переехать",
    pattern: /(?:^|[^a-zа-яё])Roadkill(?:$|[^a-zа-яё])|Переехать/i,
    roles: DRIVER_ROLES,
    summary: "Таран/Напролом: +1d10, +A.b урона, +P.b Pen, Tearing, авто-сбивание",
    apply: (out, actor) => {
      const agb = _charBonus(actor, "ag", 3);
      const perb = _charBonus(actor, "per", 3);
      out.ramBonusDice += 1;
      out.ramBonusFlat += agb;
      out.ramPen += perb;
      out.notes.push(`Переехать (Roadkill): Таран/Напролом +1d10+${agb} R (Tearing), Pen +${perb}, сбивает цель с ног.`);
    }
  },

  // ── Дополнительные каноничные и тактические таланты экипажа ────────────────
  {
    key: "hardTarget",
    name: "Hard Target / Трудная Цель",
    pattern: /Hard\s+Target|Трудная\s+Цель/i,
    roles: DRIVER_ROLES,
    summary: "+5 Вираж/Jink; стрельба по машине на полном ходу/натиске −10",
    apply: (out) => {
      out.swerveBonus += 5;
      out.jinkBonus += 5;
      out.notes.push("Трудная Цель: при Натиске/Полном Ходу стрельба по машине получает −10.");
    }
  },
  {
    key: "tankHunter",
    name: "Tank Hunter / Охотник на Танки",
    pattern: /Tank\s+Hunter|Охотник\s+на\s+Танки/i,
    roles: GUNNER_ROLES,
    summary: "+4 Pen против вражеской техники (Common Lore (War)−10 → +2×I.b Pen)",
    apply: (out, actor) => {
      const ib = _charBonus(actor, "int", 3);
      out.siegeBonusPen += Math.max(4, ib);
      out.notes.push(`Охотник на Танки: +${Math.max(4, ib)} Pen против техники (до +2×I.b после Common Lore War−10).`);
    }
  },
  {
    key: "exarchEaglePilots",
    name: "Exarch of the Eagle Pilots / Экзарх Орлиных Пилотов",
    pattern: /Exarch\s+of\s+the\s+Eagle\s+Pilots|Экзарх\s+Орлиных\s+Пилотов/i,
    roles: DRIVER_ROLES,
    summary: "+10 Манёвр, +10 BS, +1 Реакция; заменяет весь экипаж (+2 ОД/слот)",
    apply: (out) => {
      out.manoeuvreBonus += 10;
      out.bsBonus += 10;
      out.extraReaction += 1;
      out.notes.push("Экзарх Орлиных Пилотов: управляет за весь экипаж (+2 ОД за каждое пустое место), +10 Манёвр/BS.");
    }
  },
  {
    key: "rapidReloadCrew",
    name: "Rapid Reload / Быстрая Перезарядка",
    pattern: /Rapid\s+Reload|Быстрая\s+Перезарядка/i,
    roles: LOADER_ROLES,
    summary: "Сокращает время перезарядки орудий машины вдвое",
    apply: (out) => {
      out.reloadRapid = true;
      out.notes.push("Быстрая Перезарядка (экипаж): уменьшает Rld орудий на 2 за действие.");
    }
  },
  {
    key: "deadlyRam",
    name: "Deadly Ram / Смертоносный Таран",
    pattern: /Deadly\s+Ram|Смертоносный\s+Таран/i,
    roles: DRIVER_ROLES,
    summary: "Таран: +1d10 урона, +2 Pen, −4 ответного урона от крупной цели",
    apply: (out) => {
      out.ramBonusDice += 1;
      out.ramPen += 2;
      out.ramCounterReduce += 4;
      out.notes.push("Смертоносный Таран: +1d10 урона Тарана, +2 Pen и −4 к ответному урону.");
    }
  },
  {
    key: "stuntDriver",
    name: "Stunt Driver / Водитель-Каскадёр",
    pattern: /Stunt\s+Driver|Водитель-Каскад[её]р/i,
    roles: DRIVER_ROLES,
    summary: "+10 Манёвр, +10 Вираж, игнорирует штраф Трудного Ландшафта",
    apply: (out) => {
      out.manoeuvreBonus += 10;
      out.swerveBonus += 10;
      out.ignoreTerrainPenalty = true;
      out.notes.push("Водитель-Каскадёр: +10 Манёвр, +10 Вираж, игнорирует Трудный Ландшафт.");
    }
  },
  {
    key: "armouredWarfare",
    name: "Armoured Warfare / Бронетанковая Война",
    pattern: /Armou?red\s+Warfare|Бронетанковая\s+Война/i,
    roles: PILOT_CMD_ROLES,
    summary: "+3 Лобовая AP, −3 ответного урона Тарана, +5 аура командования",
    apply: (out) => {
      out.apFrontBonus += 3;
      out.ramCounterReduce += 3;
      out.commandAuraBonus += 5;
      out.notes.push("Бронетанковая Война: +3 Лобовая AP (выгодный угол постановки), −3 к ответному урону Тарана.");
    }
  },
  {
    key: "mobileFortress",
    name: "Mobile Fortress / Подвижная Крепость",
    pattern: /Mobile\s+Fortress|Подвижная\s+Крепость/i,
    roles: PILOT_CMD_ROLES,
    summary: "+2 AP Все, +2 Лобовая AP, Крит −1, +10 Наблюдение",
    apply: (out) => {
      out.apAllBonus += 2;
      out.apFrontBonus += 2;
      out.critReduce += 1;
      out.overwatchBonus += 10;
      out.notes.push("Подвижная Крепость: +2 AP Все (+4 Лоб), Крит −1, +10 Наблюдение.");
    }
  }
]);

export function createEmptyVehicleCrewTalents() {
  return {
    spdBonus: 0,
    manoeuvreBonus: 0,
    swerveBonus: 0,
    swerveReroll: false,
    jinkBonus: 0,
    bsBonus: 0,
    wsBonus: 0,
    twinLinkedBonus: 0,
    ramBonusDice: 0,
    ramBonusFlat: 0,
    ramPen: 0,
    ramCounterReduce: 0,
    critReduce: 0,
    sarcophagusBonus: 0,
    apAllBonus: 0,
    apFrontBonus: 0,
    overwatchBonus: 0,
    extraReaction: 0,
    parryExtraReaction: 0,
    ignoreParrySizePenalty: false,
    ignoreTerrainPenalty: false,
    siegeBonusDmg: 0,
    siegeBonusPen: 0,
    commandAuraBonus: 0,
    unnaturalSBonus: 0,
    stunImmune: false,
    sanityLossHalved: false,
    reloadRapid: false,
    fireExtinguishBonus: 0,
    fireCritReroll: false,
    crashDamageReduce: 0,
    furyActive: false,
    helbruteRampage: false,
    notes: [],
    matched: []
  };
}

/**
 * Разрешить все активные таланты экипажа и пилота Дредноута.
 *
 * @param {Array<{ role?: string, actor?: object }>} crewEntries — посаженный экипаж
 * @param {object|null} [vehicleState=null] — опциональное состояние машины ({ structureValue, structureMax, isDreadnought })
 */
export function resolveVehicleCrewTalents(crewEntries, vehicleState = null) {
  const out = createEmptyVehicleCrewTalents();
  if (!Array.isArray(crewEntries) || crewEntries.length === 0) return out;

  const appliedKeys = new Set();

  for (const entry of crewEntries) {
    if (!entry || typeof entry !== "object") continue;
    const actor = entry.actor || null;
    if (!actor) continue;
    const role = String(entry.role || "").trim().toLowerCase();
    // Пассажиры не дают бонусы управления/ведения боя машины.
    if (role === "passenger") continue;

    const actorName = String(actor.name || entry.name || "Экипаж");
    const items = _actorItems(actor);
    if (!items.length) continue;

    const talentItems = items.filter(it => {
      if (!it) return false;
      const t = String(it.type || "");
      return t === "talent" || t === "ability" || t === "trait";
    });
    if (!talentItems.length) continue;

    for (const spec of VEHICLE_CREW_TALENT_SPECS) {
      if (appliedKeys.has(spec.key)) continue;
      if (role && Array.isArray(spec.roles) && !spec.roles.includes(role)) continue;

      const hit = talentItems.find(it => {
        const nm = String(it.name || "");
        const slug = String(it.system?.slug || "");
        return spec.pattern.test(nm) || (slug && spec.pattern.test(slug.replace(/-/g, " ")));
      });
      if (!hit) continue;

      appliedKeys.add(spec.key);
      spec.apply(out, actor, vehicleState);
      out.matched.push({
        key: spec.key,
        name: String(hit.name || spec.name),
        role: role || "crew",
        actorName,
        summary: spec.summary
      });
    }
  }

  return out;
}
