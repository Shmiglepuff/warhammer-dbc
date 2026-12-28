// module/apps/veil-fx-data.mjs
// ════════════════════════════════════════════════════════════════════════
//  Конфигурация хоррор-движка Завесы (Warhammer 40,000 — «Отказ Поля Геллера»).
//  Профили цветокора мира (#board), ползучего тумана, 2K-разломов, крупных
//  видений под каждого Бога, шёпотов-паранойи и сбоев Когитатора.
// ════════════════════════════════════════════════════════════════════════

export const VEIL_FX_MODES = Object.freeze({
  full: "Полный хоррор (искажение мира, туман, видения, шёпот, звук прорыва)",
  atmosphere: "Только атмосфера (цветокор, туман и разломы, без видений и текста)",
  off: "Выключено"
});

export const VEIL_ASSET_BASE = "systems/warhammer-dbc/";

export const VEIL_ASSET_PATHS = Object.freeze([
  "assets/veil/warp-fog-tile.webp",
  "assets/veil/rift-undivided.webp",
  "assets/veil/rift-khorne.webp",
  "assets/veil/rift-nurgle.webp",
  "assets/veil/rift-tzeentch.webp",
  "assets/veil/rift-slaanesh.webp",
  "assets/veil/apparition-hands.webp",
  "assets/veil/apparition-souls.webp",
  "assets/veil/apparition-phantasm.webp",
  "assets/veil/apparition-eye.webp",
  "assets/veil/apparition-khorne.webp",
  "assets/veil/apparition-nurgle.webp",
  "assets/veil/apparition-tzeentch.webp",
  "assets/veil/apparition-slaanesh.webp"
]);

/** Визуальная сигнатура каждого Бога и освящённой земли. */
export const VEIL_PROFILES = Object.freeze({
  sacred: {
    key: "sacred",
    label: "Освящённая Завеса",
    primary: [232, 202, 132],
    secondary: [130, 224, 186],
    vignette: "rgba(38, 30, 12, 0.22)",
    fogFilter: "sepia(0.85) hue-rotate(8deg) saturate(1.6) brightness(0.9)",
    boardTorn: "brightness(1.03) contrast(1.03) sepia(0.08)",
    boardInfernal: "brightness(1.04) contrast(1.04) sepia(0.10)",
    particleKind: "incense",
    riftArt: "",
    apparitions: [],
    breachApparition: "",
    apparitionFilter: "",
    heartbeat: false
  },
  undivided: {
    key: "undivided",
    label: "Неделимый Варп",
    primary: [176, 114, 245],
    secondary: [204, 52, 92],
    vignette: "rgba(18, 4, 28, 0.50)",
    fogFilter: "sepia(0.6) hue-rotate(232deg) saturate(2.1) brightness(0.68)",
    boardTorn: "contrast(1.10) saturate(0.80) hue-rotate(-10deg)",
    boardInfernal: "contrast(1.18) saturate(0.68) hue-rotate(-16deg) brightness(0.92)",
    particleKind: "ash",
    riftArt: "assets/veil/rift-undivided.webp",
    apparitions: [
      "assets/veil/apparition-souls.webp",
      "assets/veil/apparition-eye.webp",
      "assets/veil/apparition-phantasm.webp"
    ],
    breachApparition: "assets/veil/apparition-souls.webp",
    apparitionFilter: "contrast(1.08)",
    heartbeat: false
  },
  khorne: {
    key: "khorne",
    label: "Кхорн",
    primary: [232, 54, 48],
    secondary: [242, 148, 56],
    vignette: "rgba(44, 4, 8, 0.54)",
    fogFilter: "sepia(0.9) hue-rotate(-36deg) saturate(3.2) brightness(0.62)",
    boardTorn: "contrast(1.14) saturate(1.12) sepia(0.18) hue-rotate(-20deg)",
    boardInfernal: "contrast(1.24) saturate(1.20) sepia(0.28) hue-rotate(-28deg) brightness(0.91)",
    particleKind: "embers",
    riftArt: "assets/veil/rift-khorne.webp",
    apparitions: [
      "assets/veil/apparition-khorne.webp",
      "assets/veil/apparition-phantasm.webp",
      "assets/veil/apparition-souls.webp"
    ],
    breachApparition: "assets/veil/apparition-khorne.webp",
    apparitionFilter: "contrast(1.12) saturate(1.15)",
    heartbeat: true
  },
  nurgle: {
    key: "nurgle",
    label: "Нургл",
    primary: [152, 194, 68],
    secondary: [116, 142, 54],
    vignette: "rgba(16, 26, 5, 0.54)",
    fogFilter: "sepia(0.95) hue-rotate(42deg) saturate(2.2) brightness(0.64)",
    boardTorn: "contrast(1.06) saturate(0.76) sepia(0.24) hue-rotate(36deg)",
    boardInfernal: "contrast(1.13) saturate(0.66) sepia(0.36) hue-rotate(42deg) brightness(0.90)",
    particleKind: "spores",
    riftArt: "assets/veil/rift-nurgle.webp",
    apparitions: [
      "assets/veil/apparition-nurgle.webp",
      "assets/veil/apparition-souls.webp"
    ],
    breachApparition: "assets/veil/apparition-nurgle.webp",
    apparitionFilter: "contrast(1.08)",
    heartbeat: false
  },
  tzeentch: {
    key: "tzeentch",
    label: "Тзинч",
    primary: [72, 188, 255],
    secondary: [192, 96, 255],
    vignette: "rgba(6, 16, 42, 0.52)",
    fogFilter: "sepia(0.85) hue-rotate(174deg) saturate(2.9) brightness(0.70)",
    boardTorn: "contrast(1.12) saturate(1.08) hue-rotate(16deg)",
    boardInfernal: "contrast(1.22) saturate(1.18) hue-rotate(24deg) brightness(0.92)",
    particleKind: "sparks",
    riftArt: "assets/veil/rift-tzeentch.webp",
    apparitions: [
      "assets/veil/apparition-tzeentch.webp",
      "assets/veil/apparition-eye.webp",
      "assets/veil/apparition-souls.webp"
    ],
    breachApparition: "assets/veil/apparition-tzeentch.webp",
    apparitionFilter: "contrast(1.10) saturate(1.12)",
    heartbeat: false
  },
  slaanesh: {
    key: "slaanesh",
    label: "Слаанеш",
    primary: [232, 108, 206],
    secondary: [255, 208, 240],
    vignette: "rgba(36, 5, 32, 0.50)",
    fogFilter: "sepia(0.75) hue-rotate(272deg) saturate(2.5) brightness(0.68)",
    boardTorn: "contrast(1.12) saturate(1.15) hue-rotate(-24deg)",
    boardInfernal: "contrast(1.22) saturate(1.26) hue-rotate(-32deg) brightness(0.93)",
    particleKind: "silk",
    riftArt: "assets/veil/rift-slaanesh.webp",
    apparitions: [
      "assets/veil/apparition-slaanesh.webp",
      "assets/veil/apparition-eye.webp",
      "assets/veil/apparition-souls.webp"
    ],
    breachApparition: "assets/veil/apparition-slaanesh.webp",
    apparitionFilter: "contrast(1.08)",
    heartbeat: false
  }
});

/** Тонкие личные шёпоты-паранойя (появляются в периферии, рассыпаются в пепел при наведении курсора). */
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

/** Определяет, должен ли сдвиг Завесы (prev → next) вызвать разовый Прорыв Поля Геллера. */
export function isBurstTriggerDelta(prevTotal, nextTotal) {
  if (!Number.isFinite(prevTotal) || !Number.isFinite(nextTotal)) return false;
  if (nextTotal <= prevTotal) return false;
  if (nextTotal >= 3 && (nextTotal - prevTotal >= 2 || (prevTotal < 3 && nextTotal >= 3) || (prevTotal < 5 && nextTotal >= 5))) {
    return true;
  }
  return nextTotal >= 4 && nextTotal > prevTotal;
}

/** Безопасная периферийная зона шёпота (вдали от дока сцены, HUD и сайдбара). */
export function pickWhisperZone(rng = Math.random) {
  const zones = [
    { xMin: 58, xMax: 74, yMin: 13, yMax: 23, align: "right" },  // верх-право
    { xMin: 44, xMax: 62, yMin: 13, yMax: 21, align: "left" },   // верхний свод правее дока сцены
    { xMin: 10, xMax: 21, yMin: 34, yMax: 66, align: "left" },   // левая периферия (ниже дока сцены)
    { xMin: 66, xMax: 75, yMin: 32, yMax: 66, align: "right" }   // правая периферия (левее сайдбара)
  ];
  const z = zones[Math.floor(rng() * zones.length) % zones.length];
  return {
    x: +(z.xMin + rng() * (z.xMax - z.xMin)).toFixed(2),
    y: +(z.yMin + rng() * (z.yMax - z.yMin)).toFixed(2),
    align: z.align
  };
}

/** Периферийная теневая зона для крупного живописного видения (вдали от дока сцены и центрального токена). */
export function pickApparitionZone(rng = Math.random) {
  const zones = [
    { xMin: 74, xMax: 84, yMin: 22, yMax: 34 },  // верх-право (глубокие тени свода)
    { xMin: 73, xMax: 84, yMin: 54, yMax: 66 },  // низ-право (выше нижнего HUD)
    { xMin: 13, xMax: 21, yMin: 44, yMax: 60 }   // середина-лево (ниже дока сцены, выше списка игроков)
  ];
  const z = zones[Math.floor(rng() * zones.length) % zones.length];
  return {
    x: +(z.xMin + rng() * (z.xMax - z.xMin)).toFixed(2),
    y: +(z.yMin + rng() * (z.yMax - z.yMin)).toFixed(2)
  };
}
