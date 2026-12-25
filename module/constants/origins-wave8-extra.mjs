// module/constants/origins-wave8-extra.mjs
// ═════════════════════════════════════════════════════════════════════════════
//  Волна 8 (Block 3A) — расширение L1-реестра происхождений и дочерних орденов:
//   1. ORIGIN_WAVE8_EXTRA_SPECS (72 записи):
//      • 24 Мира-Корабля Аэльдари (сверх 9 из Волны 6A)
//      • 12 Корсарских Банд Аэльдари
//      • 16 Кабалов Друкхари (сверх 4 из Волны 6A)
//      • 10 Культов Ведьм Друкхари (сверх 2 из Волны 6A)
//      • 7 Ковенов Гемункулов (сверх 3 из Волны 6A)
//      • 3 оставшиеся Маски Арлекинов (до 100% — все 11/11 Масок!)
//   2. CHAPTER_CURSE_WAVE8_OVERRIDES (27 записей):
//      • все 10 оставшихся орденов из CHAPTER_GENE_MUTS (17/17 покрытие!)
//      • 17 знаковых орденов-наследников из legions.mjs (I, III, IV, VII, VIII,
//        IX, X, XIII, XV, XIX, GK)
//
//  Строго L1: ноль импортов вне module/constants/.
//  Без кириллических границ слов в регулярных выражениях.
// ═════════════════════════════════════════════════════════════════════════════

const SOCIAL_SKILLS = Object.freeze([
  "charm", "command", "commerce", "deceive", "inquiry", "interrogate", "intimidate", "scrutiny"
]);

function _norm(raw) {
  return String(raw ?? "")
    .replace(/[\u2018\u2019\u201A\u201B\u0060\u00B4]/g, "'")
    .replace(/ё/gi, "е")
    .replace(/[–—−]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function _halfUp(n) {
  return Math.ceil((Number(n) || 0) / 2);
}

function _charBonus(actor, key) {
  const c = actor?.system?.characteristics?.[key];
  if (!c) return 0;
  if (c.bonus !== undefined && c.bonus !== null && Number.isFinite(Number(c.bonus))) {
    return Math.max(0, Number(c.bonus));
  }
  return Math.max(0, Math.floor((Number(c.total ?? c.value ?? c.base) || 0) / 10));
}

function _addMap(target, patch) {
  if (!patch) return;
  for (const [k, v] of Object.entries(patch)) {
    const n = Number(v) || 0;
    if (n) target[k] = (target[k] || 0) + n;
  }
}

function _makeModRow(key, talent, label, {
  mod = 0, adv = false, dis = false, deg = 0, degX2 = false, auto = false, group = "", note = ""
} = {}) {
  return { key, talent, label, mod, adv, dis, deg, degX2, auto, group, note };
}

function _weaponQualityTier(weapon) {
  const q = _norm(weapon?.system?.quality || "common");
  if (q === "poor") return 0;
  if (q === "good") return 2;
  if (q === "best") return 3;
  if (q === "artisan" || q === "arts") return 4;
  return 1;
}

function _isBladedWeapon(weapon) {
  if (!weapon) return false;
  const hay = _norm(`${weapon.name || ""} ${weapon.system?.weaponType || ""} ${weapon.system?.special || ""}`);
  return /меч|клинок|кинжал|нож|сабл|рапир|глеф|алебард|копь|sword|blade|knife|dagger|sabre|glaive|spear/.test(hay);
}

function _isSplinterOrNeedle(weapon) {
  if (!weapon) return false;
  const hay = _norm(`${weapon.name || ""} ${weapon.system?.weaponType || ""} ${weapon.system?.special || ""}`);
  return /осколоч|игольч|splinter|needle/.test(hay);
}

function _isImprovised(weapon) {
  if (!weapon) return false;
  const hay = _norm(`${weapon.name || ""} ${weapon.system?.weaponType || ""} ${weapon.system?.special || ""}`);
  return /импровиз|подручн|improvis/.test(hay);
}

// ═════════════════════════════════════════════════════════════════════════════
// 1. ORIGIN_WAVE8_EXTRA_SPECS (72 происхождения)
// ═════════════════════════════════════════════════════════════════════════════

export const ORIGIN_WAVE8_EXTRA_SPECS = Object.freeze({
  // ── Миры-Корабли Аэльдари (24) ─────────────────────────────────────────────
  altansar: Object.freeze({
    id: "altansar",
    group: "craftworld",
    label: "Мир-Корабль Альтансар",
    en: "Craftworld Altansar",
    derived(_actor, out) {
      out.summaryChips.push("Альтансар: +1 ОС (сделка Иннеада), +10 Атаки и W против Демонов Хаоса (демоны Слаанеш +10 против вас)");
    },
    testMods(_actor, { skillKey, charKey }) {
      if (!skillKey && (charKey === "wp" || charKey === "ws" || charKey === "bs")) {
        return [_makeModRow(`w8#orig#altansar#${charKey}`, "Бесконечная Война (Альтансар)",
          "Альтансар: против Демонов Хаоса (вместо штрафов Illiengau)", { mod: 10, auto: false })];
      }
      return [];
    },
    attackMods(_actor, { targetIsDaemon }) {
      if (!targetIsDaemon) return null;
      return { hitMod: 10, notes: ["Альтансар (Бесконечная Война): +10 на атаки против Демонов Хаоса"] };
    }
  }),

  aontai: Object.freeze({
    id: "aontai",
    group: "craftworld",
    label: "Мир-Корабль Аон’тай",
    en: "Craftworld Aon'tai",
    derived(_actor, out) {
      out.summaryChips.push("Аон’тай: Hatred (Биель-Тан), 1/сцену переброс любого теста против другого Эльдара");
    },
    testMods(_actor, { skillKey, charKey }) {
      if (!skillKey && (charKey === "ws" || charKey === "bs" || charKey === "wp")) {
        return [_makeModRow(`w8#orig#aontai#${charKey}`, "Павшие Дети (Аон’тай)",
          "Аон’тай: 1/сцену переброс любого теста против другого Эльдара (Hatred: Биель-Тан)",
          { mod: 0, auto: false, note: "переброс vs Эльдар 1/сцену" })];
      }
      return [];
    }
  }),

  aringhe: Object.freeze({
    id: "aringhe",
    group: "craftworld",
    label: "Мир-Корабль Арингхе",
    en: "Craftworld Aringhe",
    derived(_actor, out) {
      out.summaryChips.push("Арингхе: +3 Linguistics, +10 на все соц. тесты при подготовке к встрече");
    },
    testMods(_actor, { skillKey }) {
      if (SOCIAL_SKILLS.includes(skillKey)) {
        return [_makeModRow("w8#orig#aringhe#soc", "Речь — Тоже Оружие (Арингхе)",
          "Арингхе: подготовленные дипломатические переговоры и встречи", { mod: 10, auto: false })];
      }
      return [];
    }
  }),

  belshammon: Object.freeze({
    id: "belshammon",
    group: "craftworld",
    label: "Мир-Корабль Бель-Шаммон",
    en: "Craftworld Bel-Shammon",
    derived(actor, out) {
      const r = _charBonus(actor, "wp");
      out.summaryChips.push(`Бель-Шаммон: поле неудачи ${r} м (при ≥1 ОС врагам −10 и +1 Провал; случайные опасности бьют в вас)`);
    },
    testMods(_actor, { skillKey, charKey }) {
      if (!skillKey && charKey === "wp") {
        return [_makeModRow("w8#orig#belshammon#aura", "Павшие Предвестники (Бель-Шаммон)",
          "Бель-Шаммон: поле неудачи W.b м (−10 и +1 Провал врагам пока есть ≥1 ОС)",
          { mod: 0, auto: true, note: "аура неудачи W.b м" })];
      }
      return [];
    }
  }),

  dolthe: Object.freeze({
    id: "dolthe",
    group: "craftworld",
    label: "Мир-Корабль Долтхе",
    en: "Craftworld Dolthe",
    derived(_actor, out) {
      out.summaryChips.push("Долтхе: +2 доп. Успеха на успешную Скрытность; при 4+ СУ в броне Долтхе невидим для авгуров/бионики");
    },
    testMods(_actor, { skillKey }) {
      if (skillKey === "stealth") {
        return [_makeModRow("w8#orig#dolthe#stealth", "Мастера Обмана (Долтхе)",
          "Долтхе: +2 доп. Успеха на успешный Stealth (4+ СУ в броне Долтхе скрывают от тех. обнаружения)",
          { mod: 0, deg: 2, auto: true })];
      }
      return [];
    }
  }),

  drohai: Object.freeze({
    id: "drohai",
    group: "craftworld",
    label: "Мир-Корабль Дрохай",
    en: "Craftworld Drohai",
    derived(_actor, out) {
      out.summaryChips.push("Дрохай: +10 на тесты против Эльдар других Миров-Кораблей, +макс.ОС к первому урону по ним; автопровал соц. с ними");
    },
    testMods(_actor, { skillKey, charKey }) {
      if (!skillKey && (charKey === "ws" || charKey === "bs" || charKey === "wp")) {
        return [_makeModRow(`w8#orig#drohai#${charKey}`, "Последние Выжившие (Дрохай)",
          "Дрохай: против Эльдар других Миров-Кораблей (+макс. ОС к 1-му урону 1/сессию на цель)",
          { mod: 10, auto: false })];
      }
      return [];
    }
  }),

  zaisuthra: Object.freeze({
    id: "zaisuthra",
    group: "craftworld",
    label: "Мир-Корабль Зайсутхра",
    en: "Craftworld Zaisuthra",
    derived(_actor, out) {
      out.fearDelta += 1;
      out.summaryChips.push("Зайсутхра: Deadly Natural Weapons (3, Когти), Fear (1), Natural Armour (2), −30 соц. с другими Эльдар");
    },
    testMods(_actor, { skillKey }) {
      if (SOCIAL_SKILLS.includes(skillKey)) {
        return [_makeModRow("w8#orig#zaisuthra#soc", "Дети Двух Пантеонов (Зайсутхра)",
          "Зайсутхра: генокультистские черты (−30 соц., макс. 1 СУ с Эльдар кроме Арлекинов/Экзодитов)",
          { mod: -30, auto: false })];
      }
      return [];
    },
    attackMods(_actor, { isMelee, unarmedAttack }) {
      if (!isMelee || !unarmedAttack) return null;
      return { dmg: 3, notes: ["Зайсутхра (Дети Двух Пантеонов): Deadly Natural Weapons (3, Когти)"] };
    }
  }),

  zulasa: Object.freeze({
    id: "zulasa",
    group: "craftworld",
    label: "Мир-Корабль Зу’ласа",
    en: "Craftworld Zu'lasa",
    derived(_actor, out) {
      out.summaryChips.push("Зу’ласа: ветки Пугилист/Берсерк дружественны; в Ярости против Хаоса 1/сцену переброс и авто-10 на урон");
    },
    attackMods(_actor, { targetIsChaos, targetIsDaemon }) {
      if (!targetIsChaos && !targetIsDaemon) return null;
      return { notes: ["Зу’ласа (Место Паломничества): в Ярости vs Хаос 1/сцену переброс теста и авто-10 на кубе урона"] };
    }
  }),

  idrahae: Object.freeze({
    id: "idrahae",
    group: "craftworld",
    label: "Мир-Корабль Идрахае",
    en: "Craftworld Idrahae",
    derived(_actor, out) {
      out.woundsBonus += 4;
      out.summaryChips.push("Идрахае: +4 Раны, Hatred (Захватчики, Легион Проклятых), отступление только по W+0");
    },
    testMods(_actor, { skillKey, charKey }) {
      if (!skillKey && charKey === "wp") {
        return [_makeModRow("w8#orig#idrahae#stand", "Стоические Приверженцы (Идрахае)",
          "Идрахае: удержание позиции — отступление требует теста W+0", { mod: 0, auto: false, note: "W+0 чтобы отступить" })];
      }
      return [];
    }
  }),

  illisar: Object.freeze({
    id: "illisar",
    group: "craftworld",
    label: "Мир-Корабль Иллисар",
    en: "Craftworld Illisar",
    derived(_actor, out) {
      out.summaryChips.push("Иллисар: фокус Хрономантии, +2 тPR при усиленной Хрономантии, Enemy (Ордо Хронос)");
    },
    testMods(_actor, { skillKey, charKey }) {
      if (skillKey === "psyniscience" || (!skillKey && charKey === "wp")) {
        return [_makeModRow("w8#orig#illisar#chrono", "Дети Времени (Иллисар)",
          "Иллисар: в усиленном режиме Хрономантии +2 тPR", { mod: 0, auto: false, note: "+2 тPR Хрономантия (Push)" })];
      }
      return [];
    }
  }),

  ilSaraidh: Object.freeze({
    id: "ilSaraidh",
    group: "craftworld",
    label: "Мир-Корабль Иль’Сараидх",
    en: "Craftworld Il'Saraidh",
    derived(_actor, out) {
      out.fearImmune = true;
      if (!out.friendlyTalents.includes("Paranoia")) out.friendlyTalents.push("Paranoia");
      out.summaryChips.push("Иль’Сараидх: автопрохождение Страха/Подавления/Паники, +30 против пси на разум/Тзинча/Слаанеш");
    },
    testMods(_actor, { skillKey, charKey }) {
      if (!skillKey && charKey === "wp") {
        return [_makeModRow("w8#orig#ilSaraidh#mind", "Противники Лжецов (Иль’Сараидх)",
          "Иль’Сараидх: против психосил на разум (Мезмеризм/Иллюзионизм/Тзинч/Слаанеш)", { mod: 30, auto: false })];
      }
      return [];
    },
    damageIn(_actor, { fromPsy, isMindControl, isFear }) {
      const notes = [];
      let psyResistBonus = 0;
      let fearReduce = 0;
      if (isFear) {
        fearReduce = 10;
        notes.push("Иль’Сараидх: автопрохождение Страха, Подавления и Паники");
      }
      if (fromPsy || isMindControl) {
        psyResistBonus = 30;
        notes.push("Иль’Сараидх: +30 против психосил на разум (Телепатия/Тзинч/Слаанеш)");
      }
      return notes.length ? { psyResistBonus, fearReduce, notes } : null;
    }
  }),

  yieltva: Object.freeze({
    id: "yieltva",
    group: "craftworld",
    label: "Мир-Корабль Йиэльтва",
    en: "Craftworld Yieltva",
    derived(_actor, out) {
      out.summaryChips.push("Йиэльтва: Hatred (Астартес, Ультрамарины), 3 переброса атак против Ультрамаринов и наследников");
    },
    attackMods(_actor, { isMelee, targetIsAstartes }) {
      if (!targetIsAstartes) return null;
      return {
        hitMod: isMelee ? 10 : 0,
        notes: ["Йиэльтва (Воины Мести): Hatred (Астартес/Ультрамарины), 3 переброса на атаки против Ультрамаринов"]
      };
    }
  }),

  kalraktri: Object.freeze({
    id: "kalraktri",
    group: "craftworld",
    label: "Мир-Корабль Кал’рактри",
    en: "Craftworld Kal'raktri",
    derived(_actor, out) {
      out.summaryChips.push("Кал’рактри: автопрохождение земной паники, +30 против Страха, +30 психотесты при Медитации");
    },
    testMods(_actor, { skillKey, charKey }) {
      if (!skillKey && charKey === "wp") {
        return [
          _makeModRow("w8#orig#kalraktri#fear", "Меланхоличное Спокойствие (Кал’рактри)",
            "Кал’рактри: сопротивление Страху (автопрохождение земной паники)", { mod: 30, auto: false }),
          _makeModRow("w8#orig#kalraktri#medit", "Меланхоличное Спокойствие (Кал’рактри)",
            "Кал’рактри: манифестация психосил с Путём Силы «Медитация»", { mod: 30, auto: false })
        ];
      }
      return [];
    },
    damageIn(_actor, { isFear }) {
      if (!isFear) return null;
      return { fearReduce: 1, notes: ["Кал’рактри: +30 на тесты против Страха, автопрохождение земной паники"] };
    }
  }),

  kaltse: Object.freeze({
    id: "kaltse",
    group: "craftworld",
    label: "Мир-Корабль Калт’се",
    en: "Craftworld Kalt'se",
    derived(_actor, out) {
      out.summaryChips.push("Калт’се: Hatred (Некроны), +3 к тестам за каждого призрачного конструкта в 100 м против Некрон (макс. +15)");
    },
    attackMods(_actor, { isMelee, targetIsNecron }) {
      if (!targetIsNecron) return null;
      return {
        hitMod: isMelee ? 10 : 0,
        notes: ["Калт’се (Нашедшие Месть): Hatred (Некроны), +3 на все тесты за каждого конструкта рядом (до +15)"]
      };
    }
  }),

  krudarah: Object.freeze({
    id: "krudarah",
    group: "craftworld",
    label: "Мир-Корабль Крударах",
    en: "Craftworld Krudarah",
    derived(actor, out) {
      const ib = _charBonus(actor, "int");
      out.summaryChips.push(`Крударах: Полное д./Реакция W−20 — игнор техночуда/скрап-кода/криптека на ${ib} Раундов`);
    },
    testMods(actor, { skillKey, charKey }) {
      if (!skillKey && charKey === "wp") {
        const ib = _charBonus(actor, "int");
        return [_makeModRow("w8#orig#krudarah#tech", "Погибшие Технологии (Крударах)",
          `Крударах (Полное д./Реакция): игнорировать эффект техночуда/скрап-кода на ${ib} Раундов`, { mod: -20, auto: false })];
      }
      return [];
    }
  }),

  lanedin: Object.freeze({
    id: "lanedin",
    group: "craftworld",
    label: "Мир-Корабль Лан’един",
    en: "Craftworld Lan'edin",
    derived(_actor, out) {
      out.summaryChips.push("Лан’един: ×4 поглощение E(Ls) в броне Лан’едина; успешное Избегание E(Ls) отражает выстрел в источник");
    },
    damageIn(_actor, { subtype }) {
      if (_norm(subtype) === "ls") {
        return { dmgReduce: 4, notes: ["Лан’един (Воины Света): ×4 поглощение E(Ls) в родной броне; Избегание отражает луч"] };
      }
      return null;
    }
  }),

  magkSithraal: Object.freeze({
    id: "magkSithraal",
    group: "craftworld",
    label: "Мир-Корабль Магк’Ситхраал",
    en: "Craftworld Magk'Sithraal",
    derived(_actor, out) {
      out.summaryChips.push("Магк’Ситхраал: Hatred (Астартес, Кровавые Ангелы, Титаны), +1 СУ на не-пси атаки против Астартес");
    },
    testMods(_actor, { skillKey, charKey }) {
      if (!skillKey && (charKey === "ws" || charKey === "bs")) {
        return [_makeModRow(`w8#orig#magkSithraal#${charKey}`, "Убийцы Ангелов (Магк’Ситхраал)",
          "Магк’Ситхраал: атаки (кроме психосил) против Астартес", { mod: 0, deg: 1, auto: false })];
      }
      return [];
    },
    attackMods(_actor, { isMelee, targetIsAstartes }) {
      if (!targetIsAstartes) return null;
      return {
        hitMod: isMelee ? 10 : 0,
        notes: ["Магк’Ситхраал (Убийцы Ангелов): Hatred (Астартес) и +1 СУ на не-пси атаки по Астартес"]
      };
    }
  }),

  malantai: Object.freeze({
    id: "malantai",
    group: "craftworld",
    label: "Мир-Корабль Малан’тай",
    en: "Craftworld Malan'tai",
    derived(_actor, out) {
      out.summaryChips.push("Малан’тай: Hatred (Тираниды), +20 соц. с Серыми Рыцарями, +2 тPR и +2 W.b против Тени-в-Варпе Тиранид");
    },
    testMods(_actor, { skillKey }) {
      if (SOCIAL_SKILLS.includes(skillKey)) {
        return [_makeModRow("w8#orig#malantai#gk", "Опустошённые (Малан’тай)",
          "Малан’тай: социальные тесты с Серыми Рыцарями", { mod: 20, auto: false })];
      }
      return [];
    }
  }),

  meudVuaid: Object.freeze({
    id: "meudVuaid",
    group: "craftworld",
    label: "Мир-Корабль Меуд-Вуаид",
    en: "Craftworld Meud-Vuaid",
    derived(_actor, out) {
      out.summaryChips.push("Меуд-Вуаид: +10 атаки и +5 прочие тесты внутри пустотных кораблей, городов-ульев и подземелий");
    },
    testMods(_actor, { skillKey, charKey }) {
      const isAtk = !skillKey && (charKey === "ws" || charKey === "bs");
      return [_makeModRow(`w8#orig#meudVuaid#${skillKey || charKey}`, "Чистильщики (Меуд-Вуаид)",
        isAtk ? "Меуд-Вуаид: атаки на корабле / в улье / под землёй" : "Меуд-Вуаид: тесты на корабле / в улье / под землёй",
        { mod: isAtk ? 10 : 5, auto: false })];
    }
  }),

  miandroth: Object.freeze({
    id: "miandroth",
    group: "craftworld",
    label: "Мир-Корабль Миандротх",
    en: "Craftworld Miandroth",
    derived(_actor, out) {
      out.summaryChips.push("Миандротх: +1 СУ на Stealth; скрытность работает против пси-чутья, техники, чтения душ и Прорицания");
    },
    testMods(_actor, { skillKey }) {
      if (skillKey === "stealth") {
        return [_makeModRow("w8#orig#miandroth#stealth", "Незримые Гости (Миандротх)",
          "Миандротх: +1 СУ на Скрытность (скрывает от пси-чутья, техники и Прорицания)", { mod: 0, deg: 1, auto: true })];
      }
      return [];
    }
  }),

  morRiohi: Object.freeze({
    id: "morRiohi",
    group: "craftworld",
    label: "Мир-Корабль Мор-Риох’и",
    en: "Craftworld Mor-Rioh'i",
    derived(_actor, out) {
      out.summaryChips.push("Мор-Риох’и: Преимущество и +10 на Финты (и защиту от Финта), +20 на Давление (и защиту от него)");
    },
    testMods(_actor, { skillKey, charKey }) {
      if (!skillKey && charKey === "ws") {
        return [
          _makeModRow("w8#orig#morRiohi#feint", "Обучающиеся на Ошибках (Мор-Риох’и)",
            "Мор-Риох’и: Финт и противостояние вражескому Финту", { mod: 10, adv: true, auto: false }),
          _makeModRow("w8#orig#morRiohi#press", "Обучающиеся на Ошибках (Мор-Риох’и)",
            "Мор-Риох’и: Давление и противостояние вражескому Давлению", { mod: 20, auto: false })
        ];
      }
      return [];
    }
  }),

  tuonoetar: Object.freeze({
    id: "tuonoetar",
    group: "craftworld",
    label: "Мир-Корабль Туоноетар",
    en: "Craftworld Tuonoetar",
    derived(_actor, out) {
      _addMap(out.charBonus, { s: 1, t: 1 });
      out.summaryChips.push("Туоноетар: Unnatural S (+1), Unnatural T (+1), Hatred (Пожиратели Миров, Астартес)");
    },
    attackMods(_actor, { isMelee, targetIsAstartes }) {
      if (!isMelee || !targetIsAstartes) return null;
      return { hitMod: 10, notes: ["Туоноетар (Непожранные): Hatred (Пожиратели Миров, Астартес) +10 WS"] };
    }
  }),

  khto: Object.freeze({
    id: "khto",
    group: "craftworld",
    label: "Мир-Корабль Хто",
    en: "Craftworld Khto",
    derived(_actor, out) {
      out.summaryChips.push("Хто: Hatred (Варп), атаки против существ Варпа получают Proven (3); Благословенные Припадки на 4+ Провалах");
    },
    attackMods(_actor, { isMelee, targetIsDaemon, targetIsChaos }) {
      if (!targetIsDaemon && !targetIsChaos) return null;
      return {
        hitMod: isMelee ? 10 : 0,
        props: [{ key: "proven", rating: 3 }],
        notes: ["Хто (Противники Ша’Эйл): Proven (3) и Hatred против существ из Варпа"]
      };
    }
  }),

  estheriaAnaris: Object.freeze({
    id: "estheriaAnaris",
    group: "craftworld",
    label: "Мир-Корабль Эстхериа-Анарис",
    en: "Craftworld Estheria-Anaris",
    derived(_actor, out) {
      out.summaryChips.push("Эстхериа-Анарис: Преимущество на 1 тест WS/бой; клинковое оружие +2 Dmg за ступень качества выше Comm.Q (до +6)");
    },
    testMods(_actor, { skillKey, charKey }) {
      if (!skillKey && charKey === "ws") {
        return [_makeModRow("w8#orig#estheriaAnaris#ws", "Клинки Анариса (Эстхериа-Анарис)",
          "Эстхериа-Анарис: 1/бой Преимущество на тест WS", { mod: 0, adv: true, auto: false })];
      }
      return [];
    },
    attackMods(_actor, { isMelee, weapon }) {
      if (!isMelee || !_isBladedWeapon(weapon)) return null;
      const tier = _weaponQualityTier(weapon);
      const dmg = Math.max(0, Math.min(6, (tier - 1) * 2));
      if (!dmg) return null;
      return { dmg, notes: [`Эстхериа-Анарис (Клинки Анариса): +${dmg} Dmg клинкового оружия по качеству`] };
    }
  }),

  // ── Корсарские Банды Аэльдари (12) ─────────────────────────────────────────
  solarFlare: Object.freeze({
    id: "solarFlare",
    group: "corsairBand",
    label: "Братство Солнечной Вспышки",
    en: "Brotherhood of the Solar Flare",
    derived(_actor, out) {
      out.summaryChips.push("Братство Солнечной Вспышки: +10/+20 vs пси/тех людей (Фаэндрис), ½ Machine Некронов (Сириолас), +2 Экстр./+1 Крит vs Орки (Эрандаэль)");
    },
    testMods(_actor, { skillKey, charKey }) {
      if (!skillKey && charKey === "wp") {
        return [_makeModRow("w8#orig#solarFlare#resist", "Братство Ненависти (Солнечная Вспышка)",
          "Под командованием Фаэндриса: против психосил и техночудес людей (+20 при Hatred)", { mod: 10, auto: false })];
      }
      return [];
    },
    attackMods(_actor, { targetIsNecron }) {
      if (targetIsNecron) {
        return { notes: ["Братство Солнечной Вспышки (Сириолас): снижает вдвое (окр.▲) Machine Некронов (игнор на Избирательной)"] };
      }
      return null;
    }
  }),

  warpHunters: Object.freeze({
    id: "warpHunters",
    group: "corsairBand",
    label: "Варп-Охотники",
    en: "Warp Hunters",
    derived(_actor, out) {
      out.corruptionResistBonus = Math.max(out.corruptionResistBonus, 100);
      out.summaryChips.push("Варп-Охотники: иммунитет к Порче от Хаоситов; +1d5 урона после поглощения по Хаосу рядом со Следопытом");
    },
    attackMods(_actor, { targetIsChaos, targetIsDaemon }) {
      if (!targetIsChaos && !targetIsDaemon) return null;
      return { notes: ["Варп-Охотники: +1d5 урона после поглощения по силам Хаоса рядом со Следопытом"] };
    }
  }),

  crowSpirits: Object.freeze({
    id: "crowSpirits",
    group: "corsairBand",
    label: "Враньи Духи",
    en: "Crow Spirits",
    derived(_actor, out) {
      out.fearDelta += 2;
      out.summaryChips.push("Враньи Духи: Fear (2) на демонов ниже Герольда, игнор Daemonic Presence, +60 vs чтение мыслей/индоктринация, −20 сдержать Ярость");
    },
    testMods(_actor, { skillKey, charKey }) {
      if (!skillKey && charKey === "wp") {
        return [
          _makeModRow("w8#orig#crowSpirits#mind", "Не Оставляя Свидетелей (Враньи Духи)",
            "Враньи Духи: против гипно-индоктринации и чтения мыслей (иммунитет к пыткам)", { mod: 60, auto: false }),
          _makeModRow("w8#orig#crowSpirits#frenzy", "Не Оставляя Свидетелей (Враньи Духи)",
            "Враньи Духи: сдерживание входа в Ярость / уклонение от боя", { mod: -20, auto: false })
        ];
      }
      return [];
    },
    damageIn(_actor, { isMindControl, fromPsy }) {
      if (!isMindControl && !fromPsy) return null;
      return { psyResistBonus: 60, notes: ["Враньи Духи: +60 против чтения мыслей и индоктринации, игнор Daemonic Presence"] };
    }
  }),

  thornsOuter: Object.freeze({
    id: "thornsOuter",
    group: "corsairBand",
    label: "Дети Шипов (Внешний Фронт)",
    en: "Children of Thorns (Outer Reaches)",
    derived(_actor, out) {
      out.summaryChips.push("Дети Шипов (Внешний Фронт): Hatred (Коммораг/Кабалы/Архонты), +Inf.b цели к урону по элите и командирам Друкхари");
    },
    attackMods(_actor, { isMelee }) {
      return { notes: [isMelee
        ? "Дети Шипов: Hatred (Коммораг/Кабалы/Архонты) и +Inf.b цели к урону по властителям/элите Друкхари"
        : "Дети Шипов: +Inf.b цели к урону по властителям, командирам и элите Друкхари"] };
    }
  }),

  spineBreakers: Object.freeze({
    id: "spineBreakers",
    group: "corsairBand",
    label: "Конклав Ломающих Хребет",
    en: "Conclave of the Spine-Breakers",
    derived(_actor, out) {
      out.summaryChips.push("Ломающие Хребет: Interrogate +20 (психопытки без физ. травм, 1d10 урона в W и 2 ответа вместо 1)");
    },
    testMods(_actor, { skillKey }) {
      if (skillKey === "interrogate") {
        return [_makeModRow("w8#orig#spineBreakers#int", "Кающие (Ломающие Хребет)",
          "Ломающие Хребет: тонкая психологическая пытка (1d10 в W, 2 ответа)", { mod: 20, auto: true })];
      }
      return [];
    }
  }),

  alaiMercenaries: Object.freeze({
    id: "alaiMercenaries",
    group: "corsairBand",
    label: "Корпус Наёмников Алай",
    en: "Alai Mercenary Corps",
    derived(_actor, out) {
      out.summaryChips.push("Наёмники Алай: в состоянии Ярости каждый Раунд восстанавливает 1 потраченное Очко Судьбы");
    }
  }),

  doomstormAvengers: Object.freeze({
    id: "doomstormAvengers",
    group: "corsairBand",
    label: "Мстители Гибельного Шторма",
    en: "Doomstorm Avengers",
    derived(actor, out) {
      const wsb = _charBonus(actor, "ws");
      const bsb = _charBonus(actor, "bs");
      out.summaryChips.push(`Мстители Гибельного Шторма: +${wsb} рук. / +${bsb} стрелк. Dmg против ярых ксенофобов`);
    },
    attackMods(actor, { isMelee, targetIsImperial }) {
      if (!targetIsImperial) return null;
      const bonus = _charBonus(actor, isMelee ? "ws" : "bs");
      return {
        dmg: bonus,
        notes: [`Мстители Гибельного Шторма (Поднятый Меч): +${bonus} Dmg против ярых ксенофобов`]
      };
    }
  }),

  skyRaiders: Object.freeze({
    id: "skyRaiders",
    group: "corsairBand",
    label: "Небесные Налётчики",
    en: "Sky Raiders",
    derived(_actor, out) {
      out.summaryChips.push("Небесные Налётчики: Hatred (Космические Волки, Астартес), игнор форс-ничьей Unnatural WS/S vs Астартес, Fear (+1) против имперцев");
    },
    attackMods(_actor, { isMelee, targetIsAstartes, targetIsImperial }) {
      if (isMelee && targetIsAstartes) {
        return { hitMod: 10, notes: ["Небесные Налётчики: Hatred (Астартес) +10 WS, без форс-ничьей от Unnatural WS/S"] };
      }
      if (targetIsImperial) {
        return { notes: ["Небесные Налётчики: Fear (+1) против любых имперцев"] };
      }
      return null;
    }
  }),

  supernaturalRaiders: Object.freeze({
    id: "supernaturalRaiders",
    group: "corsairBand",
    label: "Сверхъестественные Налётчики",
    en: "Eldritch Raiders",
    derived(_actor, out) {
      out.summaryChips.push("Сверхъестественные Налётчики: в 1–3 Раундах Преимущество на 1 бросок/Раунд; Fear (1) и игнор Тени-в-Варпе Тиранид");
    },
    testMods(_actor, { skillKey, charKey }) {
      if (!skillKey && (charKey === "ws" || charKey === "bs")) {
        return [_makeModRow(`w8#orig#eldritch#${charKey}`, "Беспощадный Удар (Сверхъест. Налётчики)",
          "Сверхъестественные Налётчики (1–3 Раунды): Преимущество на 1 бросок/Раунд", { mod: 0, adv: true, auto: false })];
      }
      return [];
    }
  }),

  steelEyed: Object.freeze({
    id: "steelEyed",
    group: "corsairBand",
    label: "Сталеглазые Разорители",
    en: "Steel-Eyed Reavers",
    derived(_actor, out) {
      out.summaryChips.push("Сталеглазые Разорители: начало хода Psyniscience(P)+0 → +1 Реакция Избегания; +20 против Навигаторов");
    },
    testMods(_actor, { skillKey, charKey }) {
      const out = [];
      if (skillKey === "psyniscience") {
        out.push(_makeModRow("w8#orig#steelEyed#psy", "Всевидящее Око (Сталеглазые)",
          "Сталеглазые Разорители: против Навигаторов (а также тест P+0 в начале хода на +1 Реакцию Избегания)",
          { mod: 20, auto: false }));
      }
      if (!skillKey && (charKey === "wp" || charKey === "t")) {
        out.push(_makeModRow(`w8#orig#steelEyed#nav_${charKey}`, "Всевидящее Око (Сталеглазые)",
          "Сталеглазые Разорители: против способностей Навигатора", { mod: 20, auto: false }));
      }
      return out;
    }
  }),

  duskAvengers: Object.freeze({
    id: "duskAvengers",
    group: "corsairBand",
    label: "Сумеречные Мстители",
    en: "Dusk Avengers",
    derived(actor, out) {
      const wb = _charBonus(actor, "wp");
      out.summaryChips.push(`Сумеречные Мстители: Hatred (Мстители Гибельного Шторма), +${wb} Dmg по корсарам (+${wb * 2} при Hatred)`);
    },
    attackMods(actor) {
      const wb = _charBonus(actor, "wp");
      return { notes: [`Сумеречные Мстители (Незабытая Обида): +${wb} Dmg против любых корсаров (+${wb * 2} при Hatred)`] };
    }
  }),

  blackSuns: Object.freeze({
    id: "blackSuns",
    group: "corsairBand",
    label: "Чёрные Солнца",
    en: "Black Suns",
    derived(_actor, out) {
      out.summaryChips.push("Чёрные Солнца: +40 против Страха/Шока/Подавления от не-корсаров Эльдар; им −20 против вашего Страха");
    },
    testMods(_actor, { skillKey, charKey }) {
      if (!skillKey && charKey === "wp") {
        return [_makeModRow("w8#orig#blackSuns#morale", "Излишество Путей (Чёрные Солнца)",
          "Чёрные Солнца: против Страха, Шока и Подавления от не-корсаров Эльдар", { mod: 40, auto: false })];
      }
      return [];
    }
  }),

  // ── Кабалы Друкхари (16) ───────────────────────────────────────────────────
  kab_bagrovoy_slezy: Object.freeze({
    id: "kab_bagrovoy_slezy",
    group: "kabal",
    label: "Кабал Багровой Слезы",
    en: "Kabal of the Crimson Tear",
    derived(_actor, out) {
      out.summaryChips.push("Кабал Багровой Слезы: верящие в Императора −20 Мораль от вас; вы −20 против Чудес Веры и Чистой Демонологии");
    },
    testMods(_actor, { skillKey, charKey }) {
      if (!skillKey && charKey === "wp") {
        return [_makeModRow("w8#orig#crimsonTear#faith", "Неприятный Опыт (Багровая Слеза)",
          "Кабал Багровой Слезы: против Чудес Веры и Чистой Демонологии", { mod: -20, auto: false })];
      }
      return [];
    }
  }),

  kab_vechnoy_nochi: Object.freeze({
    id: "kab_vechnoy_nochi",
    group: "kabal",
    label: "Кабал Вечной Ночи",
    en: "Kabal of the Endless Night",
    derived(_actor, out) {
      out.summaryChips.push("Кабал Вечной Ночи: игнор Resistance у Астартес, −10 Астартес против ваших ловушек и ядов");
    },
    attackMods(_actor, { targetIsAstartes }) {
      if (!targetIsAstartes) return null;
      return { notes: ["Кабал Вечной Ночи: игнорирует Resistance у Астартес; −10 их тестам против ваших ловушек и ядов"] };
    }
  }),

  kab_zloveshchego_vzglyada: Object.freeze({
    id: "kab_zloveshchego_vzglyada",
    group: "kabal",
    label: "Кабал Зловещего Взгляда",
    en: "Kabal of the Baleful Gaze",
    derived(_actor, out) {
      out.summaryChips.push("Кабал Зловещего Взгляда: в проигрышной ситуации +10 ко всем тестам и авто-Мораль; после поражения W+10 или −30");
    },
    testMods(_actor, { skillKey, charKey }) {
      return [_makeModRow(`w8#orig#balefulGaze#${skillKey || charKey}`, "Поднявшиеся со Дна (Зловещий Взгляд)",
        "Кабал Зловещего Взгляда: в заведомо проигрышной ситуации (+автопрохождение Морали)", { mod: 10, auto: false })];
    }
  }),

  kab_kastratorov: Object.freeze({
    id: "kab_kastratorov",
    group: "kabal",
    label: "Кабал Кастраторов",
    en: "Kabal of the Flayers / Escalucators",
    derived(_actor, out) {
      out.summaryChips.push("Кабал Кастраторов: против мужчин +10 Атаки, +1 Крит (R), +30 пытки, +20 Command сломленными");
    },
    testMods(_actor, { skillKey, charKey }) {
      const out = [];
      if (!skillKey && (charKey === "ws" || charKey === "bs")) {
        out.push(_makeModRow(`w8#orig#kastratory#${charKey}`, "Женское Дело (Кабал Кастраторов)",
          "Кабал Кастраторов: атаки против мужчин (переброс урона при попадании в Ногу, +1 R Крит)", { mod: 10, auto: false }));
      }
      if (skillKey === "interrogate") {
        out.push(_makeModRow("w8#orig#kastratory#torture", "Женское Дело (Кабал Кастраторов)",
          "Кабал Кастраторов: тесты пыток против мужчин", { mod: 30, auto: false }));
      }
      if (skillKey === "command") {
        out.push(_makeModRow("w8#orig#kastratory#cmd", "Женское Дело (Кабал Кастраторов)",
          "Кабал Кастраторов: командование сломленными мужчинами", { mod: 20, auto: false }));
      }
      return out;
    }
  }),

  kab_kipyashchey_krovi: Object.freeze({
    id: "kab_kipyashchey_krovi",
    group: "kabal",
    label: "Кабал Кипящей Крови",
    en: "Kabal of the Boiling Blood",
    derived(_actor, out) {
      out.summaryChips.push("Кабал Кипящей Крови: 10 мин подготовки добавляют Toxic (+2) Осколочному/Игольчатому оружию на бой");
    },
    attackMods(_actor, { weapon }) {
      if (!_isSplinterOrNeedle(weapon)) return null;
      return {
        props: [{ key: "toxic", rating: 2 }],
        notes: ["Кабал Кипящей Крови (Танец Яда): Осколочное/Игольчатое оружие получает Toxic (+2)"]
      };
    }
  }),

  kab_krovavogo_kogtya: Object.freeze({
    id: "kab_krovavogo_kogtya",
    group: "kabal",
    label: "Кабал Кровавого Когтя",
    en: "Kabal of the Bloodied Talon",
    derived(_actor, out) {
      out.summaryChips.push("Кабал Кровавого Когтя: Hatred (Белые Шрамы), +10 WS/BS/A против них, +30 vs Страх/Подавление Астартес");
    },
    testMods(_actor, { skillKey, charKey }) {
      if (!skillKey && charKey === "wp") {
        return [_makeModRow("w8#orig#bloodTalon#fear", "Хан Ханов (Кровавый Коготь)",
          "Кабал Кровавого Когтя: против Страха/Подавления Астартес (автопрохождение vs Белые Шрамы)", { mod: 30, auto: false })];
      }
      return [];
    },
    attackMods(_actor, { targetIsAstartes }) {
      if (!targetIsAstartes) return null;
      return { notes: ["Кабал Кровавого Когтя: +10 WS/BS/Ag против Белых Шрамов, +30 vs Страх Астартес"] };
    }
  }),

  kab_krovavogo_cveteniya: Object.freeze({
    id: "kab_krovavogo_cveteniya",
    group: "kabal",
    label: "Кабал Кровавого Цветения / Висящего Черепа",
    en: "Kabal of the Bladed Lotus / Hanging Skull",
    derived(_actor, out) {
      out.summaryChips.push("Кабал Кровавого Цветения: автопрохождение Страха Слаанеш; +10 Атаки и Избегание рядом с союзным кабалом");
    },
    testMods(_actor, { skillKey, charKey }) {
      if (skillKey === "dodge" || skillKey === "parry" || (!skillKey && (charKey === "ws" || charKey === "bs"))) {
        return [_makeModRow(`w8#orig#bloodBloom#${skillKey || charKey}`, "Довольные Марионетки (Кровавое Цветение)",
          "Кабал Кровавого Цветения: бок о бок с бойцом другого союзного кабала", { mod: 10, auto: false })];
      }
      return [];
    },
    damageIn(_actor, { isFear, isSlaanesh }) {
      if (isFear && isSlaanesh !== false) {
        return { fearReduce: 10, notes: ["Кабал Кровавого Цветения: автопрохождение Страха против последователей Слаанеш"] };
      }
      return null;
    }
  }),

  kab_nefritovogo_nozha: Object.freeze({
    id: "kab_nefritovogo_nozha",
    group: "kabal",
    label: "Кабал Нефритового Ножа",
    en: "Kabal of the Jade Knife",
    derived(actor, out) {
      const ib = _charBonus(actor, "int");
      out.summaryChips.push(`Кабал Нефритового Ножа: Hatred (Псайкеры), +${ib} Dmg по псайкерам, −30 на сопротивление психосилам`);
    },
    testMods(_actor, { skillKey, charKey }) {
      if (!skillKey && charKey === "wp") {
        return [_makeModRow("w8#orig#jadeKnife#psy", "Психическое Эхо (Нефритовый Нож)",
          "Кабал Нефритового Ножа: сопротивление психосилам", { mod: -30, auto: false })];
      }
      return [];
    },
    damageIn(_actor, { fromPsy }) {
      if (!fromPsy) return null;
      return { psyResistBonus: -30, notes: ["Кабал Нефритового Ножа: −30 к сопротивлению психосилам"] };
    }
  }),

  kab_obsidianovoy_rozy: Object.freeze({
    id: "kab_obsidianovoy_rozy",
    group: "kabal",
    label: "Кабал Обсидиановой Розы",
    en: "Kabal of the Obsidian Rose",
    derived(_actor, out) {
      out.summaryChips.push("Кабал Обсидиановой Розы: стартовое оружие до R3 Best.Q; −20 при использовании оружия ниже Best.Q");
    },
    attackMods(_actor, { weapon }) {
      if (!weapon) return null;
      if (_weaponQualityTier(weapon) < 3) {
        return { hitMod: -20, notes: ["Кабал Обсидиановой Розы (Идеал Оружия): −20 с оружием ниже Best.Q"] };
      }
      return null;
    }
  }),

  kab_oniksovogo_shrama: Object.freeze({
    id: "kab_oniksovogo_shrama",
    group: "kabal",
    label: "Кабал Ониксового Шрама",
    en: "Kabal of the Onyx Scar",
    derived(_actor, out) {
      out.summaryChips.push("Кабал Ониксового Шрама: Ноктилитовый Оберег (+20 vs Одержимость, −10 вражеским психосилам/варп-дарам, +10 порог Выжигания)");
    },
    testMods(_actor, { skillKey, charKey }) {
      if (!skillKey && charKey === "wp") {
        return [_makeModRow("w8#orig#onyxScar#poss", "Ноктилитовый Оберег (Ониксовый Шрам)",
          "Кабал Ониксового Шрама: против Одержимости (вражеским психосилам −10)", { mod: 20, auto: false })];
      }
      return [];
    },
    damageIn(_actor, { fromPsy }) {
      if (!fromPsy) return null;
      return { psyResistBonus: 10, notes: ["Ноктилитовый Оберег (Ониксовый Шрам): вражеские психосилы и варп-дары −10, демоны Слаанеш без бонусов"] };
    }
  }),

  kab_polunochnoy_ohoty: Object.freeze({
    id: "kab_polunochnoy_ohoty",
    group: "kabal",
    label: "Кабал Полуночной Охоты",
    en: "Kabal of the Midnight Hunt",
    derived(actor, out) {
      const ab = _charBonus(actor, "ag");
      out.initMod += 2;
      out.summaryChips.push(`Кабал Полуночной Охоты: +2 Init, +10 манёвренность техники; блиц 1d10+1 раундов (+${ab} ко всем тестам, затем −20 на 2 раунда)`);
    },
    testMods(actor, { skillKey }) {
      if (skillKey === "operate") {
        return [_makeModRow("w8#orig#midnightHunt#op", "Скоростная Охота (Полуночная Охота)",
          "Кабал Полуночной Охоты: манёвренность управляемой техники +10", { mod: 10, auto: true })];
      }
      const ab = _charBonus(actor, "ag");
      return [_makeModRow(`w8#orig#midnightHunt#blitz_${skillKey || "char"}`, "Скоростная Охота (Блиц)",
        `Кабал Полуночной Охоты: в отведённые 1d10+1 раундов блица (+A.b = +${ab})`, { mod: ab, auto: false })];
    }
  }),

  kab_posledney_nenavisti: Object.freeze({
    id: "kab_posledney_nenavisti",
    group: "kabal",
    label: "Кабал Последней Ненависти",
    en: "Kabal of the Last Hatred",
    derived(actor, out) {
      const wb = _charBonus(actor, "wp");
      out.regen = Math.max(out.regen, 1);
      out.summaryChips.push(`Кабал Последней Ненависти: Regeneration (+1), поглощение T.b+W.b (+${wb}), автопобеда против Одержимости`);
    },
    damageIn(actor) {
      const wb = _charBonus(actor, "wp");
      return { dmgReduce: wb, notes: [`Кабал Последней Ненависти (Привязанность): +W.b (+${wb}) к поглощению урона`] };
    }
  }),

  kab_rezhushchego_solnca: Object.freeze({
    id: "kab_rezhushchego_solnca",
    group: "kabal",
    label: "Кабал Режущего Солнца",
    en: "Kabal of the Severed Sun",
    derived(_actor, out) {
      out.summaryChips.push("Кабал Режущего Солнца: +10 Короткая / +20 Длинная очередь (+Подавление+10); −30 без Длинной/Тяжёлого");
    },
    attackMods(_actor, { isMelee, rofMode }) {
      if (isMelee) return null;
      if (rofMode === "semi") return { hitMod: 10, notes: ["Кабал Режущего Солнца: +10 на Короткую очередь (+Подавление+10)"] };
      if (rofMode === "full") return { hitMod: 20, notes: ["Кабал Режущего Солнца: +20 на Длинную очередь (+Подавление+10)"] };
      return null;
    }
  }),

  kab_serebryanogo_klyka: Object.freeze({
    id: "kab_serebryanogo_klyka",
    group: "kabal",
    label: "Кабал Серебряного Клыка",
    en: "Kabal of the Silver Fang",
    derived(actor, out) {
      const wsb = _charBonus(actor, "ws");
      out.summaryChips.push(`Кабал Серебряного Клыка: Быстрая/Молниеносная атака с базой Натиска; +${wsb} Dmg по целям без рукопашного оружия`);
    },
    attackMods(actor, { isMelee }) {
      if (!isMelee) return null;
      const wsb = _charBonus(actor, "ws");
      return { notes: [`Кабал Серебряного Клыка (Мастера Клинка): +${wsb} Dmg по целям с не-рукопашным оружием; Натиск с Быстрой/Молниеносной`] };
    }
  }),

  kab_trinadcatogo_shepota: Object.freeze({
    id: "kab_trinadcatogo_shepota",
    group: "kabal",
    label: "Кабал Тринадцатого Шёпота",
    en: "Kabal of the Thirteenth Whisper",
    derived(_actor, out) {
      out.summaryChips.push("Кабал Тринадцатого Шёпота: в темноте +5 ко всем тестам и +10 на физическое Избегание, Peer (Мандрагоры)");
    },
    testMods(_actor, { skillKey, charKey }) {
      const isEvade = skillKey === "dodge" || skillKey === "parry";
      return [_makeModRow(`w8#orig#whisper13#${skillKey || charKey}`, "Друзья Тьмы (Тринадцатый Шёпот)",
        isEvade ? "Кабал Тринадцатого Шёпота: физическое Избегание во тьме" : "Кабал Тринадцатого Шёпота: тесты в темноте",
        { mod: isEvade ? 10 : 5, auto: false })];
    }
  }),

  kab_ubyvayushchey_luny: Object.freeze({
    id: "kab_ubyvayushchey_luny",
    group: "kabal",
    label: "Кабал Убывающей Луны",
    en: "Kabal of the Waning Moon",
    derived(_actor, out) {
      out.summaryChips.push("Кабал Убывающей Луны: каждая 1-я атака в Раунд получает Wrecker (+1); Hatred (Кабал Умирающего Солнца)");
    },
    attackMods() {
      return {
        props: [{ key: "wrecker", rating: 1 }],
        notes: ["Кабал Убывающей Луны: первая атака в Раунд получает Wrecker (+1)"]
      };
    }
  }),

  // ── Культы Ведьм Друкхари (10) ─────────────────────────────────────────────
  wych_vechnoy_boli: Object.freeze({
    id: "wych_vechnoy_boli",
    group: "wychCult",
    label: "Культ Вечной Боли",
    en: "Cult of Eternal Agony",
    derived(_actor, out) {
      out.summaryChips.push("Культ Вечной Боли: Fear (+1) против яро верующих; Proven (4) и Extreme (9) по целям в шоке от богохульства");
    },
    attackMods(_actor, { targetIsImperial }) {
      if (!targetIsImperial) return null;
      return { notes: ["Культ Вечной Боли (Богоубийцы): Fear (+1) против верующих; Proven (4)/Extreme (9) по целям в шоке"] };
    }
  }),

  wych_vysvobozhdennoy_yarosti: Object.freeze({
    id: "wych_vysvobozhdennoy_yarosti",
    group: "wychCult",
    label: "Культ Высвобождённой Ярости",
    en: "Cult of Unleashed Fury",
    derived(_actor, out) {
      out.summaryChips.push("Культ Высвобождённой Ярости (Кхэлас Мэнаид): в Ярости Unnatural W (+8) в защите, +2 рук. Dmg, Extreme (7) и Proven (3)");
    },
    attackMods(actor, { isMelee }) {
      if (!isMelee) return null;
      const frenzied = Boolean(actor?.system?.conditions?.frenzied);
      if (!frenzied) {
        return { notes: ["Культ Высвобождённой Ярости: в Ярости Кхэлас Мэнаид +2 Dmg, Extreme (7), Proven (3)"] };
      }
      return {
        dmg: 2,
        props: [{ key: "extreme", rating: 7 }, { key: "proven", rating: 3 }],
        notes: ["Культ Высвобождённой Ярости (Кхэлас Мэнаид активна): +2 Dmg, Extreme (7), Proven (3)"]
      };
    }
  }),

  wych_zastyvshego_serdca: Object.freeze({
    id: "wych_zastyvshego_serdca",
    group: "wychCult",
    label: "Культ Застывшего Сердца",
    en: "Cult of the Frozen Heart",
    derived(_actor, out) {
      out.summaryChips.push("Культ Застывшего Сердца: всё рукопашное оружие получает Shocking и +1 к рейтингу Toxic");
    },
    attackMods(_actor, { isMelee }) {
      if (!isMelee) return null;
      return {
        props: [{ key: "shocking", rating: 0 }],
        notes: ["Культ Застывшего Сердца (Один Исход): рукопашное оружие получает Shocking и +1 к Toxic"]
      };
    }
  }),

  wych_klinkovoy_ruki: Object.freeze({
    id: "wych_klinkovoy_ruki",
    group: "wychCult",
    label: "Культ Клинковой Руки",
    en: "Cult of the Bladed Hand",
    derived(actor, out) {
      const ab = _charBonus(actor, "ag");
      out.summaryChips.push(`Культ Клинковой Руки: Deadly Natural Weapons (${ab}, безоруж., макс. Pen 3); без оружия Natural Armour (${_halfUp(ab)})`);
    },
    attackMods(actor, { isMelee, unarmedAttack }) {
      if (!isMelee || !unarmedAttack) return null;
      const ab = _charBonus(actor, "ag");
      return {
        dmg: ab,
        pen: Math.min(3, ab),
        notes: [`Культ Клинковой Руки (Ломая Рамки): Deadly Natural Weapons (${ab}, макс. Pen 3)`]
      };
    }
  }),

  wych_nevidimogo_shipa: Object.freeze({
    id: "wych_nevidimogo_shipa",
    group: "wychCult",
    label: "Культ Невидимого Шипа",
    en: "Cult of the Unseen Thorn",
    derived(actor, out) {
      const wsb = _charBonus(actor, "ws");
      out.summaryChips.push(`Культ Невидимого Шипа: +20 на Избирательные атаки, +${wsb} Dmg по сочленениям (первые 2 раунда против цели)`);
    },
    testMods(_actor, { skillKey, charKey }) {
      if (!skillKey && (charKey === "ws" || charKey === "bs")) {
        return [_makeModRow(`w8#orig#unseenThorn#${charKey}`, "Показуха для Слабых (Невидимый Шип)",
          "Культ Невидимого Шипа: Избирательные атаки (первые 2 раунда vs цель; +WS.b Dmg по сочленениям)", { mod: 20, auto: false })];
      }
      return [];
    }
  }),

  wych_pervoy_krovi: Object.freeze({
    id: "wych_pervoy_krovi",
    group: "wychCult",
    label: "Культ Первой Крови",
    en: "Cult of the First Blood",
    derived(_actor, out) {
      _addMap(out.charBonus, { per: 4 });
      out.fatigueIgnoreThreshold = Math.max(out.fatigueIgnoreThreshold, 1);
      out.summaryChips.push("Культ Первой Крови: Unnatural P (+4), без штрафов от 1-й Усталости (при ней автоуспех наркотиков)");
    }
  }),

  wych_sedmogo_gorya: Object.freeze({
    id: "wych_sedmogo_gorya",
    group: "wychCult",
    label: "Культ Седьмого Горя",
    en: "Cult of the Seventh Woe",
    derived(actor, out) {
      const pb = _charBonus(actor, "per");
      out.summaryChips.push(`Культ Седьмого Горя: Peer (Арлекины), +${pb} Dmg по синаптическим Тиранидам`);
    },
    attackMods(actor) {
      const pb = _charBonus(actor, "per");
      return { notes: [`Культ Седьмого Горя: +${pb} (P.b) к урону по синаптическим тварям Тиранид`] };
    }
  }),

  wych_skorbi: Object.freeze({
    id: "wych_skorbi",
    group: "wychCult",
    label: "Культ Скорби",
    en: "Cult of Sorrow",
    derived(_actor, out) {
      out.summaryChips.push("Культ Скорби: +5 ко всем тестам во тьме, Daemonic (+1), Good Reputation (Мандрагоры)");
    },
    testMods(_actor, { skillKey, charKey }) {
      return [_makeModRow(`w8#orig#sorrow#${skillKey || charKey}`, "Ощущение Тьмы (Культ Скорби)",
        "Культ Скорби: сражаясь во тьме", { mod: 5, auto: false })];
    }
  }),

  wych_stalnogo_klyka: Object.freeze({
    id: "wych_stalnogo_klyka",
    group: "wychCult",
    label: "Культ Стального Клыка",
    en: "Cult of the Steel Fang",
    derived(_actor, out) {
      out.summaryChips.push("Культ Стального Клыка: Everything a Weapon; импровизированное оружие +2 Pen и без Primitive");
    },
    attackMods(_actor, { weapon }) {
      if (!_isImprovised(weapon)) return null;
      return { pen: 2, notes: ["Культ Стального Клыка: импровизированное оружие +2 Pen и теряет Primitive"] };
    }
  }),

  wych_ubiystva: Object.freeze({
    id: "wych_ubiystva",
    group: "wychCult",
    label: "Культ Убийства",
    en: "Cult of Slaying",
    derived(_actor, out) {
      out.summaryChips.push("Культ Убийства: +20 ремонт скайбордов/разорителей/рейдеров, +10 на все тесты в бою на них");
    },
    testMods(_actor, { skillKey, charKey }) {
      if (skillKey === "techUse") {
        return [_makeModRow("w8#orig#slaying#repair", "Небесная Смерть (Культ Убийства)",
          "Культ Убийства: починка скайбордов, джетбайков и рейдеров", { mod: 20, auto: false })];
      }
      if (skillKey === "operate" || (!skillKey && (charKey === "ws" || charKey === "bs"))) {
        return [_makeModRow(`w8#orig#slaying#mount_${skillKey || charKey}`, "Небесная Смерть (Культ Убийства)",
          "Культ Убийства: в бою на скайборде / разорителе / рейдере", { mod: 10, auto: false })];
      }
      return [];
    }
  }),

  // ── Ковены Гемункулов (7) ──────────────────────────────────────────────────
  cov_vechnoy_spirali: Object.freeze({
    id: "cov_vechnoy_spirali",
    group: "coven",
    label: "Ковен Вечной Спирали",
    en: "Coven of the Eternal Spiral",
    derived(_actor, out) {
      out.summaryChips.push("Ковен Вечной Спирали: +60 крафт Машин Боли Кронос; получение ОБ лечит равное число Ран");
    },
    testMods(_actor, { skillKey }) {
      if (skillKey === "techUse" || skillKey === "trade") {
        return [_makeModRow("w8#orig#eternalSpiral#cronos", "Ковен Вечной Спирали",
          "Ковен Вечной Спирали: крафт Машин Боли Кронос", { mod: 60, auto: false })];
      }
      return [];
    }
  }),

  cov_dvenadcati: Object.freeze({
    id: "cov_dvenadcati",
    group: "coven",
    label: "Ковен Двенадцати",
    en: "Coven of Twelve",
    derived(_actor, out) {
      out.woundsBonus -= 3;
      out.summaryChips.push("Ковен Двенадцати: −3 Раны (без кожи), созданное оружие +1 качество (до Best.Q), с Arts.Q использует I вместо WS/BS/S");
    }
  }),

  cov_detey_kosti: Object.freeze({
    id: "cov_detey_kosti",
    group: "coven",
    label: "Ковен Детей Кости",
    en: "Coven of the Children of Bone",
    derived(_actor, out) {
      out.summaryChips.push("Ковен Детей Кости: +30 и Преимущество на создание Гротесков; Fear (+1) против Людей и Тау");
    },
    testMods(_actor, { skillKey }) {
      if (skillKey === "medicae" || skillKey === "trade") {
        return [_makeModRow("w8#orig#boneChildren#grot", "Творцы Боли (Дети Кости)",
          "Ковен Детей Кости: создание Гротесков", { mod: 30, adv: true, auto: false })];
      }
      return [];
    }
  }),

  cov_zakruchennoy_spirali: Object.freeze({
    id: "cov_zakruchennoy_spirali",
    group: "coven",
    label: "Ковен Закрученной Спирали",
    en: "Coven of the Twisted Spiral",
    derived(_actor, out) {
      _addMap(out.charBonus, { s: 2, t: 2, ag: 2 });
      out.summaryChips.push("Ковен Закрученной Спирали: Unnatural S (+2), Unnatural T (+2), Unnatural A (+2), Enemy (Адептус Кустодес)");
    }
  }),

  cov_telesnogo_nozha: Object.freeze({
    id: "cov_telesnogo_nozha",
    group: "coven",
    label: "Ковен Телесного Ножа",
    en: "Coven of the Flesh Knife",
    derived(_actor, out) {
      out.summaryChips.push("Ковен Телесного Ножа: Fear (+2) vs Слаанеш (−20 демонам), арканирование демонов Слаанеш через FL(Warp)−10");
    },
    testMods(_actor, { skillKey }) {
      if (skillKey === "forbiddenLore") {
        return [_makeModRow("w8#orig#fleshKnife#snare", "Страх Слаанеш (Телесный Нож)",
          "Ковен Телесного Ножа: заарканивание демона Слаанеш в I.b м (vs W+0)", { mod: -10, auto: false })];
      }
      return [];
    }
  }),

  cov_trinadcati_shramov: Object.freeze({
    id: "cov_trinadcati_shramov",
    group: "coven",
    label: "Ковен Тринадцати Шрамов",
    en: "Coven of the Thirteen Scars",
    derived(_actor, out) {
      out.summaryChips.push("Ковен Тринадцати Шрамов: автопрохождение Страха против последователей Слаанеш, Peer (Дети Императора, Фабий Байл)");
    },
    damageIn(_actor, { isFear, isSlaanesh }) {
      if (isFear && isSlaanesh !== false) {
        return { fearReduce: 10, notes: ["Ковен Тринадцати Шрамов: автопрохождение Страха против последователей Слаанеш"] };
      }
      return null;
    }
  }),

  cov_ebenovogo_zhala: Object.freeze({
    id: "cov_ebenovogo_zhala",
    group: "coven",
    label: "Ковен Эбенового Жала",
    en: "Coven of the Ebon Sting",
    derived(_actor, out) {
      out.summaryChips.push("Ковен Эбенового Жала: +60 крафт Машин Боли Талос, яды −1 редкость и +1 качество при R3+");
    },
    testMods(_actor, { skillKey }) {
      if (skillKey === "techUse" || skillKey === "trade") {
        return [_makeModRow("w8#orig#ebonSting#talos", "Армада Талосов (Эбеновое Жало)",
          "Ковен Эбенового Жала: крафт Машин Боли Талос", { mod: 60, auto: false })];
      }
      return [];
    }
  }),

  // ── Оставшиеся 3 Маски Арлекинов (до 100% — все 11/11!) ────────────────────
  reaperMirth: Object.freeze({
    id: "reaperMirth",
    group: "masque",
    label: "Маска Веселья Жнеца",
    en: "Masque of the Reaper's Mirth",
    derived(actor, out) {
      const role = _norm(actor?.system?.harlequinRoleMask || "");
      if (role === "light" || role === "twilight") {
        _addMap(out.charValueBonus, { fel: 8 });
        out.summaryChips.push("Маска Веселья Жнеца (Свет/Сумерки): +8 F, Enemy (Империум, Механикум)");
      } else if (role === "dark" || role === "night") {
        out.summaryChips.push("Маска Веселья Жнеца (Ночь): Шут Смерти −1500 XP, Enemy (Империум, Механикум)");
      } else {
        out.summaryChips.push("Маска Веселья Жнеца: Свет/Сумерки +8 F; Ночь — Шут Смерти −1500 XP");
      }
    }
  }),

  endlessSong: Object.freeze({
    id: "endlessSong",
    group: "masque",
    label: "Маска Непрекращающейся Песни",
    en: "Masque of the Endless Song",
    derived(_actor, out) {
      out.summaryChips.push("Маска Непрекращающейся Песни: Peer (Ультве, Саламандры), +10 Trade (Armourer/Weaponsmith) и Common Lore (Nocturne)");
    },
    testMods(_actor, { skillKey }) {
      if (skillKey === "trade") {
        return [_makeModRow("w8#orig#endlessSong#craft", "Поиски Забытого (Непрекращающаяся Песнь)",
          "Маска Непрекращающейся Песни: оружейное и доспешное ремесло Ноктюрна", { mod: 10, auto: false })];
      }
      return [];
    }
  }),

  shatteredMirage: Object.freeze({
    id: "shatteredMirage",
    group: "masque",
    label: "Маска Разбитого Миража",
    en: "Masque of the Shattered Mirage",
    derived(_actor, out) {
      out.summaryChips.push("Маска Разбитого Миража: Peer (Ведьмы Комморага), доступ к элитным архетипам Ведьм и Мандрагоре-Арлекину");
    },
    attackMods(_actor, { isMelee }) {
      if (!isMelee) return null;
      return { notes: ["Маска Разбитого Миража (Танец Погибели): слияние школ арены Комморага и ближнего боя Арлекинов"] };
    }
  })
});

// ═════════════════════════════════════════════════════════════════════════════
// 2. CHAPTER_CURSE_WAVE8_OVERRIDES (27 дочерних орденов: все 10 оставшихся
//    CHAPTER_GENE_MUTS + 17 знаковых наследников из legions.mjs)
// ═════════════════════════════════════════════════════════════════════════════

export const CHAPTER_CURSE_WAVE8_OVERRIDES = Object.freeze({
  // ── 10 оставшихся орденов из CHAPTER_GENE_MUTS (закрываем 17/17!) ─────────
  firelords: Object.freeze({
    legion: "VII",
    name: "Мрак / Пламенный Натиск (Повелители Пламени)",
    note: "Повелители Пламени: Мульти-лёгкое хранит до 5 зарядов прометия (плевок как Л. Ручной Огнемёт, Independent); культура «Пламенный Натиск».",
    derived(_actor, _state, out) {
      out.summaryChips.push("Повелители Пламени: Мульти-лёгкое хранит 5 зарядов прометия (плевок-огнемёт Independent)");
    }
  }),

  atlantian: Object.freeze({
    legion: "IX",
    name: "Красная Жажда / Чёрный Гнев (Атлантские Копья)",
    rageModDelta: 20,
    note: "Атлантские Копья: Каталептический Узел без снов, фокус Прорицания; 8 ч медитации дают +20 и Преимущество против Чёрного Гнева на неделю.",
    testMods(_actor, _state, { skillKey, charKey }) {
      if (!skillKey && charKey === "wp") {
        return [_makeModRow("w8#chap#atlantian#medit", "Атлантские Копья",
          "Атлантские Копья (после 8 ч медитации): против Чёрного Гнева (+20 и Преимущество на неделю)",
          { mod: 20, adv: true, auto: false })];
      }
      return [];
    }
  }),

  stardragons: Object.freeze({
    legion: "X",
    name: "Презрение к Слабости (Звёздные Драконы)",
    note: "Звёздные Драконы: Оккулоб — частичная цветовая слепота (не различает красный), Железа Бетчера не работает; +10 стрельба по целям ниже / +10 рук. при спуске.",
    attackMods(_actor, _state, { isMelee }) {
      return {
        notes: [isMelee
          ? "Звёздные Драконы (Сила Небес): +10 на рукопашные атаки в Ход спуска хотя бы на одну высоту"
          : "Звёздные Драконы (Сила Небес): +10 на стрелковые атаки по целям ниже"]
      };
    }
  }),

  ironsnakes: Object.freeze({
    legion: "XIII",
    name: "Фаланга (Железные Змеи)",
    note: "Железные Змеи: Оссмодула — на 10–15% выше (Размер 1), культура «Фаланга» (копьё + абордажный щит, Double Team, Quick Store)."
  }),

  silverskulls: Object.freeze({
    legion: "XIII",
    name: "Химерическая Сталь (Серебряные Черепа)",
    note: "Серебряные Черепа: химерическое геносемя Жиллимана и Пертурабо (+20 операции бионики, ×4 восстановление); Рейдеры Укреплений.",
    testMods(_actor, _state, { skillKey }) {
      if (skillKey === "medicae") {
        return [_makeModRow("w8#chap#silverskulls#bionic", "Серебряные Черепа",
          "Серебряные Черепа (химерическое геносемя): операции бионики и ×4 восстановление", { mod: 20, auto: false })];
      }
      return [];
    }
  }),

  mortifactors: Object.freeze({
    legion: "XIII",
    name: "Почёт в Смерти (Мортифакторы)",
    note: "Мортифакторы: Сус-ан Мембрана не работает; Омофагея перенимает дружественный Навык/Талант из мозга брата; реликварий костей даёт Never Die/Pain Is an Illusion/Fearless/Strong Minded."
  }),

  nemesis: Object.freeze({
    legion: "XIII",
    name: "Кающиеся Палачи (Немезис)",
    note: "Немезис: ускоренное старение органов (100 лет); +10 против ментальных расстройств и 1/сцену переброс против опасностей среды.",
    testMods(_actor, _state, { skillKey, charKey }) {
      if (!skillKey && charKey === "wp") {
        return [_makeModRow("w8#chap#nemesis#mental", "Кающиеся Палачи (Немезис)",
          "Немезис: сопротивление ментальным расстройствам (+1/сцену переброс против среды)", { mod: 10, auto: false })];
      }
      return [];
    }
  }),

  blackdragons: Object.freeze({
    legion: "XVIII",
    name: "Милосердие / Огнём и Когтем (Чёрные Драконы)",
    note: "Чёрные Драконы: Оссмодула — костяные шипы Natural Weapons (3, Рога + Когти), Мукраноид (+20 жар, +1 рад, +4 E(Fl)); контратака рогами за Реакцию.",
    damageIn(_actor, _state, { subtype }) {
      const sub = _norm(subtype || "");
      if (sub === "fl" || sub === "flame") {
        return { dmgReduce: 4, notes: ["Чёрные Драконы (Мукраноид): +4 поглощения E(Fl) урона"] };
      }
      if (sub === "rad" || sub === "radiation") {
        return { dmgReduce: 1, notes: ["Чёрные Драконы (Мукраноид): +1 защиты от радиации"] };
      }
      return null;
    }
  }),

  stormgiants: Object.freeze({
    legion: "XVIII",
    name: "Милосердие / Могущество (Штормовые Великаны)",
    note: "Штормовые Великаны: на 30–40% крупнее (без Nimble в силовой броне, +1 дальность рукопашной), Бископея +2 Unnatural S, +1 Размер в Борьбе.",
    derived(_actor, _state, out) {
      out.summaryChips.push("Штормовые Великаны: +2 Unnatural S (геносемя), +1 дальность рук., +1 Размер в Борьбе");
    }
  }),

  deathspectres: Object.freeze({
    legion: "XIX",
    name: "Пепельная Слепота / За Гранью Смерти (Призраки Смерти)",
    note: "Призраки Смерти: Сус-ан Мембрана 1/сутки исцеляет 2×СУ Ран (засекается как Биомантия), Resistance (Psychic Powers), Strong Minded.",
    testMods(_actor, _state, { skillKey, charKey }) {
      if (!skillKey && charKey === "wp") {
        return [_makeModRow("w8#chap#deathspectres#susan", "За Гранью Смерти (Призраки Смерти)",
          "Призраки Смерти: 1/сутки Сус-ан Мембрана исцеляет 2×СУ Ран в конце след. Хода", { mod: 0, auto: false, note: "2×СУ Ран (Биомантия)" })];
      }
      return [];
    }
  }),

  // ── 17 знаковых дочерних орденов из legions.mjs ───────────────────────────
  consecrators: Object.freeze({
    legion: "I",
    name: "Непрощённый / Реликварий (Освятители)",
    note: "Освятители: хранители древних реликвий I Легиона; Awareness и Security дружественны, Charm враждебен."
  }),

  covenant: Object.freeze({
    legion: "I",
    name: "Непрощённый / Хранители Знаний (Стражи Завета)",
    note: "Стражи Завета: все Scholastic/Forbidden Lore дружественны, Infused Knowledge, +30 на тест Lore 1/сцену.",
    testMods(_actor, _state, { skillKey }) {
      if (skillKey === "scholasticLore" || skillKey === "forbiddenLore" || skillKey === "commonLore") {
        return [_makeModRow("w8#chap#covenant#lore", "Хранители Знаний (Стражи Завета)",
          "Стражи Завета: 1/сцену бонус к тесту Lore", { mod: 30, auto: false })];
      }
      return [];
    }
  }),

  violators: Object.freeze({
    legion: "III",
    name: "Отмеченный / Венец Чувственности (Насильники)",
    note: "Насильники: Кортикальный Имплант Best.Q — при движении >A.b+1 м или получении непоглощ. урона переброс всех тестов WS и A до конца след. Хода."
  }),

  ironcoven: Object.freeze({
    legion: "IV",
    name: "Неверная Длань / Варп и Сталь (Железный Ковен)",
    note: "Железный Ковен: Hatred (Imperial Fists, Khorne), Dominator, Mind Killer; −2 СУ Коротким Командам без Iron Discipline."
  }),

  crimsonfists: Object.freeze({
    legion: "VII",
    name: "Мрак / Несокрушимая Воля (Багровые Кулаки)",
    note: "Багровые Кулаки: Hatred (Orks), Reposition, Mind Killer; стойкость в окружении (Resistance, Iron Jaw, Fearless дружественны)."
  }),

  exorcists: Object.freeze({
    legion: "VII",
    name: "Мрак / Демоноборцы (Экзорцисты)",
    note: "Экзорцисты: Hatred (Daemons), тесты демонов на обнаружение/атаку/одержимость −20, иммунитет к Демоническому Присутствию (≤−10).",
    attackMods(_actor, _state, { isMelee, targetIsDaemon }) {
      if (!isMelee || !targetIsDaemon) return null;
      return { hitMod: 10, notes: ["Экзорцисты (Демоноборцы): Hatred (Daemons) +10 WS, демоны получают −20 против вас"] };
    },
    damageIn(_actor, _state, { isDaemon, isFear }) {
      if (!isDaemon) return null;
      return {
        psyResistBonus: 20,
        fearReduce: isFear ? 2 : 0,
        notes: ["Экзорцисты (Демоноборцы): −20 тестам демонов против вас и иммунитет к Демоническому Присутствию (≤−10)"]
      };
    }
  }),

  retributors: Object.freeze({
    legion: "VII",
    name: "Мрак / Импульсоры (Отмстители)",
    note: "Отмстители: +10 на атаки по целям в 5 м от уже атакованных под тем же Командным Присутствием.",
    testMods(_actor, _state, { skillKey, charKey }) {
      if (!skillKey && (charKey === "ws" || charKey === "bs")) {
        return [_makeModRow(`w8#chap#retributors#${charKey}`, "Импульсоры (Отмстители)",
          "Отмстители: огонь по целям в 5 м от атакованных в общем Командном Присутствии", { mod: 10, auto: false })];
      }
      return [];
    }
  }),

  brotherhoodnight: Object.freeze({
    legion: "VIII",
    name: "Рок Ночного Призрака / Храм Ужаса (Братство Ночи)",
    note: "Братство Ночи: +2 СУ на создание ужасающей обстановки; +3 за каждый СУ на ритуалы в этой местности.",
    testMods(_actor, _state, { skillKey }) {
      if (skillKey === "intimidate" || skillKey === "interrogate") {
        return [_makeModRow("w8#chap#brotherhoodnight#terror", "Храм Ужаса (Братство Ночи)",
          "Братство Ночи: создание ужасающей обстановки", { mod: 0, deg: 2, auto: false })];
      }
      return [];
    }
  }),

  vermillion: Object.freeze({
    legion: "IX",
    name: "Красная Жажда / Чёрный Гнев (Ангелы Киновари)",
    thirstModDelta: 30,
    rageModDelta: 30,
    note: "Ангелы Киновари: при принятии человеческой крови за месяц +30 против Красной Жажды и Чёрного Гнева и переброс против Чёрного Гнева (Лоялисту +1 Порчи за каждое получение Порчи)."
  }),

  charnel: Object.freeze({
    legion: "IX",
    name: "Красная Жажда / Чёрный Гнев (Гвардия Склепов)",
    thirstModDelta: 15,
    rageModDelta: 15,
    note: "Гвардия Склепов: +15 против Красной Жажды и Чёрного Гнева в тесном помещении (≤12 м), +30 в машине/≤5 м; Blind Fighting."
  }),

  redtalons: Object.freeze({
    legion: "X",
    name: "Презрение к Слабости / Окровавленные Когти (Красные Когти)",
    note: "Красные Когти: Перфекционизм неизлечим; 1/сцену или бой — переброс любого теста S, T или W."
  }),

  sonsofmedusa: Object.freeze({
    legion: "X",
    name: "Презрение к Слабости / Братоубийцы (Сыны Медузы)",
    note: "Сыны Медузы: 1/сцену или бой — переброс любого атакующего или защитного броска против другого Астартес.",
    attackMods(_actor, _state, { targetIsAstartes }) {
      if (!targetIsAstartes) return null;
      return { notes: ["Сыны Медузы (Братоубийцы): 1/сцену переброс любого атакующего/защитного броска против Астартес"] };
    }
  }),

  doomeagles: Object.freeze({
    legion: "XIII",
    name: "Крылья Мёртвых (Роковые Орлы)",
    note: "Роковые Орлы: Resistance (Fear), Unshakeable Will, +10 против ментальных расстройств.",
    testMods(_actor, _state, { skillKey, charKey }) {
      if (!skillKey && charKey === "wp") {
        return [_makeModRow("w8#chap#doomeagles#mental", "Крылья Мёртвых (Роковые Орлы)",
          "Роковые Орлы: против ментальных расстройств и Страха", { mod: 10, auto: false })];
      }
      return [];
    }
  }),

  bladesofmagnus: Object.freeze({
    legion: "XV",
    name: "Изменение Плоти / Рабы Магнуса (Клинки Магнуса)",
    note: "Клинки Магнуса: Трейты Psyber (Магнус) и Soul-Bound; Магнус слышит/видит через вас и направляет вашу волю."
  }),

  tizcanhost: Object.freeze({
    legion: "XV",
    name: "Изменение Плоти / Ангелы Разрушения (Тизканское Воинство)",
    note: "Тизканское Воинство: неизлечимое расстройство Агрессия (Тяжесть ≥−4); при Push с тратой ОБ на доп. Успехи добавляет СУ к урону силы против одной цели."
  }),

  raptors: Object.freeze({
    legion: "XIX",
    name: "Пепельная Слепота / Полевое Ремесло (Рапторы)",
    note: "Рапторы: Полевое Ремесло — 1/сцену переброс Survival; Awareness, Stealth, Survival и снайперские таланты дружественны."
  }),

  "gk-toad": Object.freeze({
    legion: "GK",
    name: "Клин Клином (Серые Рыцари — Жабья Книга)",
    note: "Серые Рыцари (Жабья Книга): W−20 вне Безопасного режима; при Прорыве W+10 или −20 и −1 Реакция; +30 против психосил и сил демонов, 2×W.b поглощение Warp Weapon.",
    derived(_actor, _state, out) {
      _addMap(out.charBonus, { wp: 2 });
      out.summaryChips.push("Серые Рыцари (Жабья Книга): +2 Unnatural W, +30 vs пси/демоны, Клин Клином (W−20 вне Безопасного)");
    },
    damageIn(_actor, _state, { fromPsy, isDaemon }) {
      if (!fromPsy && !isDaemon) return null;
      return { psyResistBonus: 30, notes: ["Серые Рыцари (Жабья Книга): +30 на сопротивление психосилам и силам демонов"] };
    }
  })
});
