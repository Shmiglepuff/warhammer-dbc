// module/apps/veil-fx-data.mjs
// ════════════════════════════════════════════════════════════════════════
//  Конфигурация атмосферного движка Завесы (Warhammer 40,000).
//  Палитры и физика частиц/трещин для 5 Богов Хаоса + Освящённая земля /
//  Ноктилит, периферийные шёпоты-паранойя и сбои телеметрии Когитатора.
// ════════════════════════════════════════════════════════════════════════

export const VEIL_FX_MODES = Object.freeze({
  full: "Полный хоррор (разломы, частицы, шёпот, сбои когитатора)",
  atmosphere: "Только атмосфера (разломы и частицы, без текста)",
  off: "Выключено"
});

/** Визуальная сигнатура каждого Бога и защитного/освящённого поля. */
export const VEIL_PROFILES = Object.freeze({
  sacred: {
    key: "sacred",
    label: "Освящённая Завеса",
    primary: [228, 198, 128],
    secondary: [120, 224, 180],
    vignette: "rgba(38, 30, 12, 0.24)",
    particleKind: "incense",
    crackStyle: "none",
    glimpseKind: "none",
    heartbeat: false
  },
  undivided: {
    key: "undivided",
    label: "Неделимый Варп",
    primary: [176, 114, 245],
    secondary: [194, 46, 86],
    vignette: "rgba(22, 4, 34, 0.56)",
    particleKind: "ash",
    crackStyle: "jagged",
    glimpseKind: "star-eye",
    heartbeat: false
  },
  khorne: {
    key: "khorne",
    label: "Кхорн",
    primary: [224, 44, 52],
    secondary: [232, 134, 54],
    vignette: "rgba(44, 4, 8, 0.58)",
    particleKind: "embers",
    crackStyle: "scar",
    glimpseKind: "slash",
    heartbeat: true
  },
  nurgle: {
    key: "nurgle",
    label: "Нургл",
    primary: [148, 192, 62],
    secondary: [110, 136, 52],
    vignette: "rgba(18, 28, 6, 0.58)",
    particleKind: "spores",
    crackStyle: "vein",
    glimpseKind: "flies",
    heartbeat: false
  },
  tzeentch: {
    key: "tzeentch",
    label: "Тзинч",
    primary: [68, 184, 255],
    secondary: [192, 92, 255],
    vignette: "rgba(8, 18, 42, 0.56)",
    particleKind: "threads",
    crackStyle: "prism",
    glimpseKind: "astrolabe-eye",
    heartbeat: false
  },
  slaanesh: {
    key: "slaanesh",
    label: "Слаанеш",
    primary: [236, 98, 214],
    secondary: [255, 196, 244],
    vignette: "rgba(38, 6, 34, 0.55)",
    particleKind: "silk",
    crackStyle: "porcelain",
    glimpseKind: "mirror",
    heartbeat: false
  }
});

/** Тонкие личные шёпоты-паранойя (появляются только в дымке у края экрана, разлетаются при наведении курсора). */
export const VEIL_WHISPERS = Object.freeze({
  undivided: [
    "…стены дышат…", "…не оборачивайся…", "…кто-то стоит за спиной…",
    "…ты слышишь этот звон?…", "…тень двинулась раньше тебя…", "…завеса тоньше шёлка…",
    "…свет не дотянется…", "…назови своё имя…", "…дверь за тобой открыта…",
    "…здесь холодно…", "…он смотрит сквозь стекло…", "…время сбилось на шаг…",
    "…не спи…", "…ты не один в зале…", "…поле Геллера дрогнуло…"
  ],
  khorne: [
    "…чувствуешь медь на губах?…", "…ладонь помнит рукоять…", "…ударь первым…",
    "…их пульс слишком громкий…", "…сталь остыла…", "…никто не уйдёт целым…",
    "…гнев чище лжи…", "…сломай его…", "…кровь пахнет железом…"
  ],
  nurgle: [
    "…чувствуешь зуд под кожей?…", "…воздух стал сладким…", "…боль утихнет, обещаю…",
    "…кашель в темноте…", "…дыши глубже… споры…", "…ржавчина на швах…",
    "…плоть устала держаться…", "…мухи нашли дорогу…", "…тепло гниения…"
  ],
  tzeentch: [
    "…выбор уже сделан…", "…я помню твоё завтра…", "…нити сходятся здесь…",
    "…посмотри ещё раз…", "…ложь точнее истины…", "…ты пешка в чужом ходе…",
    "…девять шагов до порога…", "…отражение моргнуло позже…", "…тайна жжёт язык…"
  ],
  slaanesh: [
    "…громче… ярче…", "…ещё одно прикосновение…", "…боль звучит как струна…",
    "…ты хочешь большего…", "…не сдерживайся…", "…тишина режет слух…",
    "…запретное так близко…", "…совершенен лишь предел…"
  ]
});

/** Пары телеметрии Когитатора: сначала достоверная строка 40k-ауспекса, затем короткая порча, затем откат. */
export const COGITATOR_GLITCHES = Object.freeze({
  undivided: [
    { pre: "AUSPEX // GELLAR-FLUX: 74.2%",    corrupt: "ОШИБКА // БИОСИГНАТУРА В 0.4 М ПОЗАДИ", post: "SIGNAL RESTORED // IGNORE" },
    { pre: "VOX-CH 04 // CARRIER LOCKED",     corrupt: "ВОКС // ОНИ ГОВОРЯТ ТВОИМ ГОЛОСОМ",      post: "NOISE SUPPRESSED" },
    { pre: "CHRONO-SYNC // 00:00:01.004",     corrupt: "ХРОНОМЕТР // ВРЕМЯ ИДЁТ НАЗАД",          post: "DRIFT COMPENSATED" },
    { pre: "REALSPACE INTEGRITY // 61.8%",    corrupt: "ТРЕВОГА // ПЕРЕБОРКИ НЕ СУЩЕСТВУЮТ",     post: "RECALIBRATING…" },
    { pre: "NOOSPHERE // HANDSHAKE OK",       corrupt: "КОГИТАТОР // НЕ ОБОРАЧИВАЙСЯ",           post: "BUFFER PURGED" }
  ],
  khorne: [
    { pre: "AUSPEX // THERMAL SPIKE +14K",    corrupt: "СБОЙ // ПУЛЬС 188 // КРОВЬ В КАБЕЛЯХ",   post: "SENSOR OVERLOAD" },
    { pre: "ARMOURY SEAL // LOCKED",          corrupt: "ДИРЕКТИВА // УБЕЙ БЛИЖНЕГО",             post: "SCRAPCODE PURGED" },
    { pre: "VOX-NET // STATIC BURST",         corrupt: "АУСПЕКС // ВОСЕМЬ ШАГОВ ДО РЕЗНИ",       post: "CARRIER RECOVERED" }
  ],
  nurgle: [
    { pre: "ATMO-SCRUBBER // O2 19.4%",       corrupt: "БИО-ТРЕВОГА // СПОРЫ В ЛЁГКИХ ЭКИПАЖА",  post: "FILTER OVERRIDE" },
    { pre: "HULL CORROSION // NOMINAL",       corrupt: "ДИАГНОСТИКА // МЕТАЛЛ ГНИЁТ ИЗНУТРИ",    post: "DATA CORRUPTED" },
    { pre: "MEDICAE-SCAN // VITALS OK",       corrupt: "ТЕЛЕМЕТРИЯ // ТЫ УЖЕ МЁРТВ, НО ДЫШИШЬ",  post: "RETRYING SCAN…" }
  ],
  tzeentch: [
    { pre: "ASTRO-CHART // BEARING 09.9°",    corrupt: "ПЕРЕХВАТ // ТЫ УЖЕ ВИДЕЛ ЭТОТ ХОД",      post: "VECTOR RESET" },
    { pre: "COGITATOR // LOGIC TREE 9/9",     corrupt: "ПАРАДОКС // СОЮЗНИК ЛЖЁТ ТЕБЕ",          post: "BRANCH PRUNED" },
    { pre: "PSYNISCIENCE // TRACE DETECTED",  corrupt: "АРХИВ // НАБЛЮДАТЕЛЬ ВНУТРИ ЭКРАНА",     post: "STACK FLUSHED" }
  ],
  slaanesh: [
    { pre: "AUDIO-GAIN // −6.0 dB NOMINAL",   corrupt: "ПЕРЕГРУЗКА // СЛЫШИШЬ ЭТУ НОТУ?",        post: "LIMITER ENGAGED" },
    { pre: "OPTIC-FEED // CONTRAST 1.00",     corrupt: "АНОМАЛИЯ // БОЛЬ СТАЛА СЛИШКОМ ЯРКОЙ",   post: "LENS RECALIBRATED" },
    { pre: "HEART-RATE // 72 BPM",            corrupt: "СБОЙ // ЕЩЁ БЛИЖЕ // НЕ ОТВОДИ ВЗГЛЯД",  post: "SYNC RESTORED" }
  ]
});

/** Вычисляет ярус визуальных эффектов по суммарному Истончению Завесы. */
export function computeVeilFxTier(total) {
  const t = Number(total) || 0;
  if (t <= -3) return "sacred";
  if (t < 0) return "dense";
  if (t === 0) return "stable";
  if (t <= 2) return "thin";
  if (t <= 4) return "torn";
  return "infernal";
}

/** Возвращает профиль визуальной материи с учётом уровня Завесы и доминирующего Бога. */
export function veilFxProfile(total, god = "") {
  const tier = computeVeilFxTier(total);
  if (tier === "sacred" || tier === "dense") return VEIL_PROFILES.sacred;
  if (god && VEIL_PROFILES[god]) return VEIL_PROFILES[god];
  return VEIL_PROFILES.undivided;
}

/** Определяет, должен ли сдвиг Завесы (prev → next) вызвать разовую ударную волну прорыва. */
export function isBurstTriggerDelta(prevTotal, nextTotal) {
  if (!Number.isFinite(prevTotal) || !Number.isFinite(nextTotal)) return false;
  if (nextTotal <= prevTotal) return false;
  if (nextTotal >= 3 && (nextTotal - prevTotal >= 2 || (prevTotal < 3 && nextTotal >= 3) || (prevTotal < 5 && nextTotal >= 5))) {
    return true;
  }
  return nextTotal >= 4 && nextTotal > prevTotal;
}

/**
 * Выбирает безопасную периферийную точку (в % viewport) для шёпота:
 * только вдоль тёмной периферии, вдали от правого сайдбара и центра карты,
 * никогда не обрезаясь о край экрана.
 */
export function pickWhisperZone(rng = Math.random) {
  const zones = [
    { xMin: 16, xMax: 34, yMin: 14, yMax: 24, align: "left" },   // верх-лево (правее HUD сцены/левого меню)
    { xMin: 56, xMax: 78, yMin: 12, yMax: 22, align: "right" },  // верх-право (левее правого сайдбара)
    { xMin: 12, xMax: 26, yMin: 72, yMax: 84, align: "left" },   // низ-лево (выше списка игроков)
    { xMin: 58, xMax: 79, yMin: 76, yMax: 86, align: "right" },  // низ-право
    { xMin: 72, xMax: 82, yMin: 38, yMax: 60, align: "right" }   // правая периферия (левее сайдбара)
  ];
  const z = zones[Math.floor(rng() * zones.length) % zones.length];
  return {
    x: +(z.xMin + rng() * (z.xMax - z.xMin)).toFixed(2),
    y: +(z.yMin + rng() * (z.yMax - z.yMin)).toFixed(2),
    align: z.align
  };
}
