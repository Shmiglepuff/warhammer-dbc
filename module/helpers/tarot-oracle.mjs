// ════════════════════════════════════════════════════════════════════════
//  Движок генерации толкования раскладов Таро Императора (Warhammer DBC).
//  Чистый, детерминированный, без DOM/Foundry-зависимостей (< 0.2 мс/расклад).
//  Анализирует ВСЕ вытянутые карты, их перевороты, полярность, разброс,
//  синергию мастей, тематические сферы, знаковые линзы расклада (Крест /
//  Пентаграмма), редкие «Созвездия Таро», исход ритуала и шёпот пластин.
// ════════════════════════════════════════════════════════════════════════

import { TAROT_SPREADS, SUITS, cardByN, cardTitle, cardSuitLine } from "../constants/tarot.mjs";
import {
  TAROT_DOMAINS,
  TAROT_CARD_SEMANTICS,
  TAROT_SUIT_PAIRS,
  TAROT_CONSTELLATIONS
} from "../constants/tarot-semantics.mjs";

const COURT_RANKS = new Set(["Мастер", "Лорд", "Чемпион", "Слуга", "Туз"]);

/** Детерминированный 32-битный FNV-1a хэш для выбора формулировок без мерцания UI. */
function fnv1a(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function pick(list, seed, salt = 0) {
  if (!list.length) return "";
  return list[(seed + salt * 2654435761) % list.length];
}

function cardWeight(card, isSignal) {
  let w = card.suit === "major" ? 1.65 : (COURT_RANKS.has(card.rank) ? 1.25 : 1.0);
  if (isSignal) w *= 1.2;
  return w;
}

function cardProfile(card, reversed, pos, idx) {
  const sem = TAROT_CARD_SEMANTICS[card.n] || {
    upOmen: 0, revOmen: -1, role: "fate", upTags: ["authority"], revTags: ["intrigue"],
    upMotif: "неясное движение сил", revMotif: "искажённое отражение замысла"
  };
  const omen = reversed ? sem.revOmen : sem.upOmen;
  const tags = reversed ? sem.revTags : sem.upTags;
  const motif = reversed ? sem.revMotif : sem.upMotif;
  const signal = Boolean(pos?.signal);
  const weight = cardWeight(card, signal);
  return {
    idx,
    posKey: pos?.key || `s${idx}`,
    posName: pos?.name || `Позиция ${idx + 1}`,
    signal,
    card,
    n: card.n,
    title: cardTitle(card),
    suitLine: cardSuitLine(card),
    reversed: Boolean(reversed),
    omen,
    tags,
    motif,
    role: sem.role,
    weight
  };
}

/** Определение 7-уровневого вердикта судьбы с учётом среднего омена И полярного напряжения. */
function classifyVerdict(entries, seed) {
  let sumW = 0;
  let weightedOmen = 0;
  let maxOmen = -Infinity;
  let minOmen = Infinity;
  let discordiaCount = 0;
  let majorRevCount = 0;

  for (const e of entries) {
    sumW += e.weight;
    weightedOmen += e.omen * e.weight;
    if (e.omen > maxOmen) maxOmen = e.omen;
    if (e.omen < minOmen) minOmen = e.omen;
    if (e.card.suit === "discordia") discordiaCount++;
    if (e.card.suit === "major" && e.reversed) majorRevCount++;
  }

  const avg = sumW ? (weightedOmen / sumW) : 0;
  const spread = entries.length >= 2 ? (maxOmen - minOmen) : 0;

  // Высокий контраст: свет и бездна одновременно (напр., Бог Император + Демон).
  if (entries.length >= 2 && spread >= 4 && avg > -1.15 && avg < 1.15) {
    return {
      key: "volatile",
      label: "Смутный и противоречивый знак",
      shortLabel: "На грани крайностей",
      tone: "volatile",
      avg,
      summary: pick([
        "В раскладе столкнулись несовместимые крайности: редкий шанс соседствует с опасностью сокрушительного срыва.",
        "Свет и тьма легли вплотную — великий выигрыш и тяжёлое падение отделяет один неверный шаг.",
        "Поле сил наэлектризовано до предела: полутонов не будет, развязка окажется либо спасением, либо катастрофой."
      ], seed, 1)
    };
  }

  if (avg >= 1.45) {
    return {
      key: "blessed",
      label: "Благословенный знак",
      shortLabel: "Явный свет",
      tone: "favorable",
      avg,
      summary: pick([
        "Редкое окно милости: обстоятельства и незримые силы складываются в вашу пользу, если действовать твёрдо.",
        "Свод открыт и благосклонен — нити судьбы поддерживают замысел, хотя Империум и здесь не прощает беспечности.",
        "Силы расклада выстраиваются в опору: верное решение способно принести больше, чем вы рассчитываете."
      ], seed, 2)
    };
  }

  if (avg >= 0.45) {
    return {
      key: "favorable",
      label: "Благоприятный, но требовательный",
      shortLabel: "Склонность к свету",
      tone: "favorable",
      avg,
      summary: pick([
        "Шанс на успех реален, но дорога не будет лёгкой — опоры достаточно, чтобы пройти испытание при должной осмотрительности.",
        "Весы склоняются в благоприятную сторону, однако каждая победа потребует дисциплины и готовности принять ответственность.",
        "Просвет впереди отчётлив: у вас есть чем опереться, но малейшая гордыня или спешка способны смазать исход."
      ], seed, 3)
    };
  }

  if (avg > -0.55) {
    return {
      key: "ambivalent",
      label: "Двойственный знак · На острие весов",
      shortLabel: "Равновесие",
      tone: "ambivalent",
      avg,
      summary: pick([
        "Карты не выносят готового приговора: надежда и угроза уравновешены, а решающий вес положит выбор самих смертных.",
        "Знаки сплелись в тонком равновесии — выгода здесь неотделима от цены, а союзник может оказаться испытанием.",
        "Нить судьбы ещё не натянута до конца: происходящее может обернуться и обретением, и утратой в зависимости от вашего шага."
      ], seed, 4)
    };
  }

  if (avg > -1.35) {
    return {
      key: "ominous",
      label: "Тревожное предзнаменование",
      shortLabel: "Сгущение теней",
      tone: "ominous",
      avg,
      summary: pick([
        "Тени сгущаются: дело таит скрытую цену, противодействие или ловушку, которую нельзя брать нахрапом.",
        "Расклад предостерегает — привычный путь окажется опаснее, чем выглядит, и потребует холодного расчёта.",
        "Поток событий тяжёл и неспокоен: лёгкой победы не предвидится, главная задача — не потерять больше, чем обретёте."
      ], seed, 5)
    };
  }

  if (avg > -2.05 && !(discordiaCount >= 3 || majorRevCount >= 2)) {
    return {
      key: "dire",
      label: "Роковой знак",
      shortLabel: "Суровый рок",
      tone: "dire",
      avg,
      summary: pick([
        "Суровое знамение: безопасных троп почти не осталось, и выбор сведётся к тому, чем именно вы готовы пожертвовать.",
        "Тяжёлая тень лежит на всём замысле — без отступления, хитрости или решительного перелома столкновение дорого обойдётся.",
        "Карты бьют тревогу: против вас работают силы, которые не остановятся сами по себе, а промедление лишь усилит удар."
      ], seed, 6)
    };
  }

  return {
    key: "cursed",
    label: "Мрачный свод · Тяжкое испытание",
    shortLabel: "Крайняя угроза",
    tone: "cursed",
    avg,
    summary: pick([
      "Один из самых тяжёлых сводов Таро: скверна, измена или неотвратимая расплата пропитывают это дело насквозь.",
      "Над замыслом сгустилась почти беспросветная тьма — любое прямое движение грозит провалом, если не пересмотреть сам подход.",
      "Пластины Таро холодеют в руках: судьба предупреждает о бедствии, спастись от которого удастся лишь ценой смелых и болезненных решений."
    ], seed, 7)
  };
}

/** Определение масштаба сил (Смертные / Высшие силы / Судьбоносный узел). */
function classifyScale(entries) {
  const majors = entries.filter(e => e.card.suit === "major");
  if (majors.length >= 3) {
    return {
      key: "cosmic",
      label: "Судьбоносный узел",
      detail: `В раскладе сразу ${majors.length} Старших Аркана (${majors.map(m => m.card.name).join(", ")}) — затронуты силы, выходящие далеко за пределы личных планов.`
    };
  }
  if (majors.length >= 1) {
    const names = majors.map(m => `${m.card.name}${m.reversed ? " (перевёрн.)" : ""}`).join(" и ");
    return {
      key: "elevated",
      label: "Тень Высших Сил",
      detail: `Смертные дела сплелись со Старшей Арканой (${names}) — происходящее отзовётся глубже, чем кажется на поверхности.`
    };
  }
  return {
    key: "mortal",
    label: "Дело смертных",
    detail: "Старших Арканов нет — всё решают людские страсти, клятвы, приказы, ошибки и расчёт конкретных лиц."
  };
}

/** Анализ переворотов свода. */
function classifyVault(entries) {
  const revCount = entries.filter(e => e.reversed).length;
  const upCount = entries.length - revCount;
  const ratio = entries.length ? revCount / entries.length : 0;

  if (entries.length >= 2 && revCount === 0) {
    return {
      key: "clear", label: "Ясный свод", upCount, revCount,
      note: "Все знаки легли прямо — силы действуют открыто, без двойного дна."
    };
  }
  if (entries.length >= 2 && revCount === entries.length) {
    return {
      key: "inverted", label: "Опрокинутый свод", upCount, revCount,
      note: "Все карты перевёрнуты — видимое обманчиво, а скрытые мотивы и подмена важнее громких слов."
    };
  }
  if (ratio >= 0.6) {
    return {
      key: "shadowed", label: "Искажённое отражение", upCount, revCount,
      note: "Перевёрнутые карты перевешивают — в деле много задержек, недомолвок, внутреннего надлома или скрытого сопротивления."
    };
  }
  return {
    key: "balanced", label: "Свет и тень", upCount, revCount,
    note: "Прямые и перевёрнутые знаки перемешаны: явная цель наталкивается на скрытые преграды и недосказанные мотивы."
  };
}

/** Расчёт доминирующих тематических сфер (топ-3). */
function computeDomains(entries) {
  const scores = new Map();
  for (const e of entries) {
    e.tags.forEach((tag, rankIdx) => {
      const bonus = rankIdx === 0 ? 1.35 : (rankIdx === 1 ? 1.0 : 0.7);
      scores.set(tag, (scores.get(tag) || 0) + e.weight * bonus);
    });
  }
  return [...scores.entries()]
    .filter(([k]) => TAROT_DOMAINS[k])
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([key, score]) => ({
      key,
      label: TAROT_DOMAINS[key].label,
      gen: TAROT_DOMAINS[key].gen,
      tone: TAROT_DOMAINS[key].tone,
      score: Number(score.toFixed(2))
    }));
}

const SUIT_SPHERES = {
  adeptio:   "долга, веры и слуг Империума",
  discordia: "ереси, измены и дыхания Имматериума",
  exuteria:  "войны, приказа, клинка и жертвы",
  mandatio:  "власти, политики, ресурсов и сословий"
};

/** Синергия и трение мастей Малой Арканы. */
function synthesizeSuits(entries) {
  const counts = {};
  for (const e of entries) {
    if (e.card.suit !== "major") counts[e.card.suit] = (counts[e.card.suit] || 0) + 1;
  }
  const present = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  if (!present.length) {
    return "Расклад целиком состоит из Старших Арканов — бытовые детали отступают перед чистой волей судьбы и рока.";
  }
  if (present.length >= 4) {
    return "В раскладе сошлись все четыре масти: слишком много сторон и интересов тянут одеяло на себя — единого хозяина у ситуации нет.";
  }
  const [topSuit, topCount] = present[0];
  if (topCount >= 3) {
    if (topSuit === "discordia") {
      return `Подавляющий перевес масти ${SUITS[topSuit]}: скверна, измена или чуждое вмешательство задают тон всему происходящему.`;
    }
    return `Явная концентрация масти ${SUITS[topSuit]}: все нити стянуты в область ${SUIT_SPHERES[topSuit] || "единого влияния"}, которая определяет и средства, и цену исхода.`;
  }
  if (present.length >= 2) {
    const pairKey = [present[0][0], present[1][0]].sort().join("+");
    if (TAROT_SUIT_PAIRS[pairKey]) return TAROT_SUIT_PAIRS[pairKey];
  }
  return `Ведущая земная нить — масть ${SUITS[topSuit]} (область ${SUIT_SPHERES[topSuit] || "смертных сил"}).`;
}

const VERDICT_ICONS = {
  favorable:  "systems/warhammer-dbc/assets/rogue-trader/hud-icons/mod-faith.webp",
  ambivalent: "systems/warhammer-dbc/assets/rogue-trader/hud-icons/psy/psy-divination.webp",
  volatile:   "systems/warhammer-dbc/assets/rogue-trader/hud-icons/psy/psy-tzeentch.webp",
  ominous:    "systems/warhammer-dbc/assets/rogue-trader/hud-icons/psy/psy-umbra.webp",
  dire:       "systems/warhammer-dbc/assets/rogue-trader/hud-icons/psy/psy-daemonology.webp",
  cursed:     "systems/warhammer-dbc/assets/rogue-trader/hud-icons/psy/psy-chaos.webp"
};

/** Описание взаимодействия основной карты со знаковой картой-линзой (II → I, IV → III). */
function describeLensPair(base, lens, roleLabel, seed, pairIdx) {
  const lead = pairIdx === 0
    ? pick(["В основе этого звена —", "Стержень завязки —", "Исходный узел —", "Фундамент здесь —"], seed, 11)
    : pick(["Следующий поворот —", "Ближе к развязке —", "Второй узел —", "Ключевой сдвиг —"], seed, 29);
  const joinLead = (baseObj) => `${lead} ${baseObj.motif}`;

  if (base && !lens) {
    return {
      label: roleLabel,
      cardsLabel: `${base.title}${base.reversed ? " ⭮" : ""}`,
      tone: base.omen >= 1 ? "favorable" : (base.omen <= -1 ? "ominous" : "ambivalent"),
      text: `${joinLead(base)} («${base.title}»). Знаковая линза ещё не открыта.`
    };
  }
  if (!base && lens) {
    return {
      label: roleLabel,
      cardsLabel: `${lens.title}${lens.reversed ? " ⭮" : ""}`,
      tone: lens.omen >= 1 ? "favorable" : (lens.omen <= -1 ? "ominous" : "ambivalent"),
      text: `Знаковая карта «${lens.title}» уже окрашивает эту часть расклада — ${lens.motif}.`
    };
  }

  const pickPair = (arr, saltBase) => arr[((seed + saltBase * 2654435761) + pairIdx) % arr.length];
  let link;
  let tone;
  if (base.omen >= 1 && lens.omen >= 1) {
    tone = "favorable";
    link = pickPair([
      `Знаковая «${lens.title}» усиливает этот знак (${lens.motif}) — нить получает твёрдую опору.`,
      `Рядом ложится знаковая «${lens.title}»: ${lens.motif}, закрепляя благоприятный вектор.`,
      `Знаковая карта «${lens.title}» вторит в унисон (${lens.motif}), открывая верный путь вперёд.`,
      `Поддержку даёт знаковая «${lens.title}» (${lens.motif}), делая опору куда прочнее.`
    ], 13);
  } else if (base.omen >= 0 && lens.omen <= -1) {
    tone = "volatile";
    link = pickPair([
      `Однако знаковая «${lens.title}» отбрасывает тень: ${lens.motif} — за внешним порядком прячется подвох.`,
      `Но знаковая карта «${lens.title}» искажает картину (${lens.motif}) — не доверяйте первому впечатлению.`,
      `Её перебивает знаковая «${lens.title}» (${lens.motif}) — скрытая тень грозит подточить видимое благополучие.`,
      `Тень от «${lens.title}» (${lens.motif}) предупреждает, что спокойствие здесь обманчиво.`
    ], 17);
  } else if (base.omen <= -1 && lens.omen >= 1) {
    tone = "ambivalent";
    link = pickPair([
      `При этом знаковая «${lens.title}» даёт просвет: ${lens.motif} — даже в мрачном раскладе остаётся лазейка.`,
      `Но знаковая карта «${lens.title}» вносит точку опоры (${lens.motif}), не давая угрозе сомкнуться до конца.`,
      `Противовесом встаёт знаковая «${lens.title}» (${lens.motif}) — она ещё способна переломить ход событий.`,
      `Смягчает удар знаковая «${lens.title}» (${lens.motif}) — у квирита остаётся шанс выйти из-под удара.`
    ], 19);
  } else if (base.omen <= -1 && lens.omen <= -1) {
    tone = "dire";
    link = pickPair([
      `Знаковая «${lens.title}» лишь сгущает опасность: ${lens.motif} — одна угроза подпитывает другую.`,
      `Знаковая карта «${lens.title}» усугубляет этот узел (${lens.motif}), сужая пространство для манёвра.`,
      `Вдобавок «${lens.title}» накладывает свой отпечаток (${lens.motif}), делая цену ещё тяжелее.`,
      `Обе карты бьют в одну точку: «${lens.title}» (${lens.motif}) не оставляет лёгкого обхода.`
    ], 23);
  } else {
    tone = "ambivalent";
    link = pickPair([
      `Знаковая «${lens.title}» придаёт этому звену двойственный оттенок: ${lens.motif}.`,
      `Рядом проявляется «${lens.title}» (${lens.motif}) — её влияние качнёт чашу в сторону более решительного.`,
      `Оттенок задаёт знаковая «${lens.title}» (${lens.motif}), оставляя исход открытым.`,
      `Знаковая карта «${lens.title}» (${lens.motif}) связывает этот шаг с неожиданным условием.`
    ], 31);
  }

  return {
    label: roleLabel,
    cardsLabel: `${base.title}${base.reversed ? " ⭮" : ""} ← ${lens.title}${lens.reversed ? " ⭮" : ""}`,
    tone,
    text: `${joinLead(base)} («${base.title}»). ${link}`
  };
}

/** Сборка структурных нитей и траектории в зависимости от типа расклада. */
function buildSpreadNarrative(spreadKey, byPos, entries, seed, verdict) {
  const threads = [];
  let trajectory = null;

  if (spreadKey === "cross") {
    const c1 = byPos.get("c1") || null;
    const c2 = byPos.get("c2") || null;
    const c3 = byPos.get("c3") || null;
    const c4 = byPos.get("c4") || null;

    if (c1 || c2) threads.push(describeLensPair(c1, c2, "Исток и подоплёка (I ← II)", seed, 0));
    if (c3 || c4) threads.push(describeLensPair(c3, c4, "Поворот и грядущее (III ← IV)", seed, 1));

    if ((c1 || c2) && (c3 || c4)) {
      const p1 = ((c1?.omen ?? 0) + (c2?.omen ?? 0)) / ((c1 ? 1 : 0) + (c2 ? 1 : 0));
      const p2 = ((c3?.omen ?? 0) + (c4?.omen ?? 0)) / ((c3 ? 1 : 0) + (c4 ? 1 : 0));
      const delta = p2 - p1;
      if (delta >= 1.15 && p1 < 0.25) {
        trajectory = {
          label: "Перелом к просвету",
          text: "События начинаются в напряжении или мраке, но вторая половина Креста обещает перелом — если выдержать первый удар, откроется выход."
        };
      } else if (delta <= -1.15 && p2 < 0) {
        trajectory = {
          label: "Сгущение и расплата",
          text: "Начало выглядит обманчиво ровным, но далее нить темнеет: главная опасность проявится не сразу, а ближе к развязке."
        };
      } else if (p1 <= -0.5 && p2 <= -0.5) {
        trajectory = {
          label: "Непрерывное давление",
          text: "Тяжесть не спадает от завязки до финала: одно испытание перетекает в другое, проверяя запас прочности и верность выбору."
        };
      } else if (p1 >= 0.4 && p2 >= 0.75) {
        trajectory = {
          label: "Ровная поступь",
          text: "Редкая согласованность расклада: благое начало укрепляется к развязке и способно привести к достойному финалу, если не сойти с курса."
        };
      } else {
        trajectory = {
          label: "Колебание чаш",
          text: "Крест оставляет развязку открытой: чаши весов качаются, и финальный перевес определят действия квирита, а не слепой случай."
        };
      }
    }
    return { threads, trajectory };
  }

  if (spreadKey === "penta") {
    const heart = byPos.get("heart") || null;
    const mind = byPos.get("mind") || null;
    const hand = byPos.get("hand") || null;
    const eye = byPos.get("eye") || null;
    const shadow = byPos.get("shadow") || null;

    if (heart || mind) {
      const parts = [];
      if (heart) parts.push(`В «Сердце» сокрыт истинный импульс — ${heart.motif} («${heart.title}»).`);
      if (mind) {
        const mindLead = mind.omen >= 1
          ? `Поперёк пути в «Разуме» встаёт принципиальная и серьёзная сила — ${mind.motif} («${mind.title}»).`
          : `Поперёк пути в «Разуме» встаёт враждебная преграда — ${mind.motif} («${mind.title}»).`;
        parts.push(mindLead);
      }
      const conflictTone = (mind && mind.omen <= -2) || (heart && heart.omen <= -2) ? "dire"
        : (heart && heart.omen >= 1 && mind && mind.omen >= 0 ? "volatile" : "ambivalent");
      threads.push({
        label: "Узел конфликта (Сердце vs Разум)",
        cardsLabel: [heart, mind].filter(Boolean).map(x => `${x.title}${x.reversed ? " ⭮" : ""}`).join(" · "),
        tone: conflictTone,
        text: parts.join(" ")
      });
    }

    if (hand) {
      const fragile = hand.omen <= -1 || hand.card.suit === "discordia";
      threads.push({
        label: "Опора и средство (Рука)",
        cardsLabel: `${hand.title}${hand.reversed ? " ⭮" : ""}`,
        tone: fragile ? "ominous" : (hand.omen >= 1 ? "favorable" : "ambivalent"),
        text: fragile
          ? `Инструмент в «Руке» ненадёжен: ${hand.motif} — союзник или выбранное средство способны подвести или обернуться против вас.`
          : `Опорой в «Руке» служит «${hand.title}» — ${hand.motif}. Именно через это звено разумнее искать рычаг.`
      });
    }

    if (eye || shadow) {
      const parts = [];
      if (eye) parts.push(`Знаковый «Глаз» указывает вектор исхода — ${eye.motif} («${eye.title}»).`);
      if (shadow) {
        const priceNote = shadow.omen >= 1
          ? `При этом «Тень» необычно мягка (${shadow.motif}) — цену удастся удержать в разумных границах.`
          : `Однако «Тень» предупреждает о расплате — ${shadow.motif} («${shadow.title}»).`;
        parts.push(priceNote);
      }
      const endTone = (eye?.omen ?? 0) + (shadow?.omen ?? 0) <= -2 ? "dire"
        : ((eye?.omen ?? 0) >= 1 && (shadow?.omen ?? 0) >= 0 ? "favorable" : "volatile");
      threads.push({
        label: "Пророчество и цена (Глаз и Тень)",
        cardsLabel: [eye, shadow].filter(Boolean).map(x => `${x.title}${x.reversed ? " ⭮" : ""}`).join(" · "),
        tone: endTone,
        text: parts.join(" ")
      });
    }

    if (entries.length >= 4) {
      const support = ((heart?.omen ?? 0) + (hand?.omen ?? 0) + (eye?.omen ?? 0)) / 3;
      const shadowHeavy = (shadow?.omen ?? 0) <= -1;
      const handBroken = (hand?.omen ?? 0) <= -1 || hand?.card?.suit === "discordia";
      if ((verdict.avg <= -1.1 || (support <= -0.75 && shadowHeavy)) && handBroken) {
        trajectory = {
          label: "Кольцо угроз",
          text: "Давление сжимается со всех лучей Пентаграммы, а опора в «Руке» трещит — сейчас важнее не гнаться за выигрышем, а сохранить себя и вовремя распознать западню."
        };
      } else if (support >= 0.5 && shadowHeavy) {
        trajectory = {
          label: "Победа с высокой ценой",
          text: "Пентаграмма сулит возможность достичь цели, но «Тень» требует ощутимой расплаты — триумф не пройдёт бесследно."
        };
      } else if (support >= 0.5 && !shadowHeavy) {
        trajectory = {
          label: "Открытая тропа",
          text: "Внутренний мотив, средства и пророчество работают в унисон — преграды преодолимы, если удержать ясность цели."
        };
      } else if (verdict.avg <= -0.9) {
        trajectory = {
          label: "Испытание на излом",
          text: "Внешний напор и скрытая цена перевешивают доступные опоры — прямой напор опасен, потребуется обходной путь или неожиданный союз."
        };
      } else {
        trajectory = {
          label: "Тонкий расчёт",
          text: "Ни один луч Пентаграммы не даёт абсолютного перевеса — развязку определит то, сумеете ли вы верно распорядиться «Рукой» и вовремя заметить «Тень»."
        };
      }
    }
    return { threads, trajectory };
  }

  // Универсальный фолбэк для любых нестандартных раскладов
  for (const e of entries) {
    threads.push({
      label: e.posName,
      cardsLabel: `${e.title}${e.reversed ? " ⭮" : ""}`,
      tone: e.omen >= 1 ? "favorable" : (e.omen <= -1 ? "ominous" : "ambivalent"),
      text: `${e.motif}.`
    });
  }
  return { threads, trajectory };
}

/** Поиск редких знаковых сочетаний («Созвездия Таро»). */
function findConstellations(entries) {
  const numSet = new Set(entries.map(e => e.n));
  const revSet = new Set(entries.filter(e => e.reversed).map(e => e.n));
  const suitCounts = {};
  for (const e of entries) suitCounts[e.card.suit] = (suitCounts[e.card.suit] || 0) + 1;

  const ctx = {
    count: entries.length,
    revCount: revSet.size,
    majorCount: suitCounts.major || 0,
    suitCounts,
    has: n => numSet.has(n),
    isRev: n => revSet.has(n),
    hasAny: arr => arr.some(n => numSet.has(n))
  };

  return TAROT_CONSTELLATIONS
    .filter(c => c.match(ctx))
    .sort((a, b) => b.priority - a.priority)
    .slice(0, 2)
    .map(({ id, title, text, tone }) => ({ id, title, text, tone }));
}

const DOMAIN_GM_HOOKS = {
  betrayal:   "Намекните на двойное дно у знакомого союзника, покровителя или связного — не обязательно прямое злодейство, возможно столкновение интересов.",
  intrigue:   "Перенесите часть напряжения в кулуары: скрытая сделка, перехваченная депеша или неожиданное условие фракции усилят расклад.",
  faith:      "Сделайте убеждения и догму точкой выбора: чудо, фанатичный союзник или моральная цена верности.",
  warp:       "Усильте мистический фон сцены — истончение Завесы, странные совпадения, шёпот в воксе или пророческий сон.",
  war:        "Обозначьте, что конфликт зреет к силовому решению, но победа зависит от позиции, тактики или верности строю.",
  authority:  "Вмешайте вес Имперской машины: приказ свыше, юрисдикцию, проверку или давление старшего по рангу.",
  sacrifice:  "Подготовьте развилку с ощутимой ценой — чтобы спасти главное, героям придётся чем-то рискнуть или пожертвовать.",
  void:       "Свяжите поворот с дорогой, изоляцией, пустотным переходом, забытым остовом или оторванностью от подкреплений.",
  knowledge:  "Сделайте ключом к развязке скрытый факт, архивную зацепку, запретный источник или неудобную правду.",
  machine:    "Задействуйте древний механизм, когитатор, артефакт или непредсказуемую логику Механикус.",
  corruption: "Покажите первые следы порчи не в лоб, а косвенно: странные символы, болезнь, шепчущий соблазн или угасающую надежду.",
  xenos:      "Намекните на чужую, нечеловеческую логику за кулисами — мотивы третьей стороны не укладываются в привычные имперские рамки.",
  people:     "Дайте голос «маленьким людям» — отчаяние толпы, верность рядовых или поступок простого смертного может всё перевернуть.",
  craft:      "Обратите внимание на конкретный предмет, работу мастера, печать или редкий артефакт, в котором скрыт ключ к ситуации.",
  death:      "Подчеркните необратимость момента: прежний порядок или этап истории подходит к черте, за которой назад пути нет."
};

/** Выбор опорной («ключевой») карты расклада и психо-реактивного видения для ГМ. */
function selectKeystoneAndGM(entries, domains, vault, constellations) {
  const ranked = [...entries].sort((a, b) => {
    const sa = a.weight * (1.2 + Math.abs(a.omen) * 0.45) + (a.card.suit === "major" ? 1.0 : 0);
    const sb = b.weight * (1.2 + Math.abs(b.omen) * 0.45) + (b.card.suit === "major" ? 1.0 : 0);
    return sb - sa;
  });
  const keystone = ranked[0];

  const hooks = [];
  for (const d of domains.slice(0, 2)) {
    if (DOMAIN_GM_HOOKS[d.key]) hooks.push(DOMAIN_GM_HOOKS[d.key]);
  }
  if (vault.key === "inverted" || vault.key === "shadowed") {
    hooks.push("Обилие перевёрнутых карт подсказывает: самая очевидная версия событий, скорее всего, ложна или скрывает второе дно.");
  } else if (constellations.length) {
    hooks.push(`Обыграйте образ созвездия «${constellations[0].title}» как повторяющийся мотив в ближайших сценах.`);
  }

  return {
    keystone: {
      n: keystone.n,
      title: keystone.title,
      suitLine: keystone.suitLine,
      reversed: keystone.reversed,
      posName: keystone.posName,
      motif: keystone.motif
    },
    gmAdvice: {
      hooks: hooks.slice(0, 3),
      visionCard: keystone.title,
      visionText: keystone.card.ch
    }
  };
}

/**
 * Главная функция анализа и генерации толкования расклада Таро Императора.
 * @param {object} tarot — состояние вкладки Таро ({ spread, slots, question, variation, lastRitual })
 * @param {object} [opts] — опциональные переопределения ({ variation, ritual })
 * @returns {object|null} структурированный разбор расклада или null, если карты не выбраны
 */
export function analyzeTarotSpread(tarot, opts = {}) {
  if (!tarot || !Array.isArray(tarot.slots)) return null;
  const spreadKey = tarot.spread || "cross";
  const sp = TAROT_SPREADS[spreadKey] || TAROT_SPREADS.cross;
  const positions = sp?.positions || [];

  const entries = [];
  const byPos = new Map();
  tarot.slots.forEach((sl, idx) => {
    if (!sl?.cardN) return;
    const card = cardByN(sl.cardN);
    if (!card) return;
    const pos = positions[idx] || { key: `s${idx}`, name: `Карта ${idx + 1}`, signal: false };
    const prof = cardProfile(card, sl.reversed, pos, idx);
    entries.push(prof);
    byPos.set(pos.key, prof);
  });

  if (!entries.length) return null;

  const variation = Number.isFinite(Number(opts.variation))
    ? Number(opts.variation)
    : (Number(tarot.variation) || 0);
  const sig = `${spreadKey}|${entries.map(e => `${e.idx}:${e.n}${e.reversed ? "r" : "u"}`).join(",")}|v${variation}`;
  const seed = fnv1a(sig);

  const verdict = classifyVerdict(entries, seed);
  verdict.icon = VERDICT_ICONS[verdict.tone] || VERDICT_ICONS.ambivalent;
  const scale = classifyScale(entries);
  const vault = classifyVault(entries);
  const domains = computeDomains(entries);
  const suitSynthesis = synthesizeSuits(entries);
  const constellations = findConstellations(entries);
  const { threads, trajectory } = buildSpreadNarrative(spreadKey, byPos, entries, seed, verdict);
  const { keystone, gmAdvice } = selectKeystoneAndGM(entries, domains, vault, constellations);

  // Формируем цельный художественный абзац «Суть пророчества» (абстрактный, без рельсов)
  const domPhrase = domains.length >= 2
    ? `Расклад затрагивает сферы ${domains[0].gen} и ${domains[1].gen} — главный нерв: ${domains[0].tone}.`
    : (domains.length === 1 ? `Главная ось расклада лежит в области ${domains[0].gen} (${domains[0].tone}).` : "");

  const isPartial = entries.length < positions.length;
  const partialNote = isPartial
    ? `Открыта лишь часть расклада (${entries.length} из ${positions.length}) — узор ещё дописывается.`
    : "";

  const keystoneSentence = `Ключевая нота всего свода — «${keystone.title}»${keystone.reversed ? " (перевёрнутая)" : ""}: ${keystone.motif}.`;

  const summaryParts = [
    verdict.summary,
    domPhrase,
    keystoneSentence,
    scale.detail,
    partialNote
  ].filter(Boolean);
  const summaryText = summaryParts.join(" ");

  // Интеграция последнего броска Ритуала Гадания (если проводился)
  const ritual = opts.ritual ?? tarot.lastRitual ?? null;
  let ritualNote = null;
  if (ritual && typeof ritual === "object") {
    if (ritual.success === false) {
      ritualNote = {
        kind: "corrupted",
        text: `Ритуал гадания нарушен (${ritual.deg || 1} СП): до ${ritual.corruptedCards || 1} карт могут быть искажены дыханием Варпа — часть предзнаменований способна обмануть или увести в ловушку.`
      };
    } else if (ritual.success === true && (ritual.deg || 0) >= 3) {
      ritualNote = {
        kind: "pure",
        text: `Чистый ритуал (${ritual.deg} СУ): Завеса отступила ровно — символы легли без помех Имматериума.`
      };
    }
  }

  // Компактный текстовый фолбэк (совместимость с tarotHint())
  const plainParts = [
    `${verdict.label}.`,
    summaryText,
    suitSynthesis,
    trajectory ? `${trajectory.label}: ${trajectory.text}` : "",
    constellations.length ? `Знаковое сочетание «${constellations[0].title}»: ${constellations[0].text}` : ""
  ].filter(Boolean);

  return {
    drawnCount: entries.length,
    totalSlots: positions.length || entries.length,
    isPartial,
    variation,
    verdict,
    scale,
    vault,
    domains,
    keystone,
    summaryText,
    suitSynthesis,
    threads,
    trajectory,
    constellations,
    ritualNote,
    gmAdvice,
    plainText: plainParts.join(" ")
  };
}
