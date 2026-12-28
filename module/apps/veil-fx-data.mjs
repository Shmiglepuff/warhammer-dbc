// module/apps/veil-fx-data.mjs
// ════════════════════════════════════════════════════════════════════════
//  Хоррор-движок Завесы (Warhammer 40,000):
//   «Голоса Варпа» (шифр Энунции + 5 уникальных кириллических шрифтов Богов +
//   перекличка голосов + личное обращение по имени + царапины безумия) +
//   резкие скримеры 25-го кадра + искажение пространства (#board) + ползучий туман.
// ════════════════════════════════════════════════════════════════════════

export const VEIL_FX_MODES = Object.freeze({
  full: "Полный хоррор (голоса с шифром, скримеры 25-го кадра, искажение, звук)",
  atmosphere: "Только атмосфера (цветокор, туман и разломы, без голосов и скримеров)",
  off: "Выключено"
});

export const VEIL_ASSET_BASE = "systems/warhammer-dbc/";

export const VEIL_FONT_PATHS = Object.freeze([
  "assets/fonts/AmaticSC-normal-700-cyrillic.woff2",
  "assets/fonts/MarckScript-normal-400-cyrillic.woff2",
  "assets/fonts/RubikBurned-normal-400-cyrillic.woff2",
  "assets/fonts/RubikGlitch-normal-400-cyrillic.woff2",
  "assets/fonts/RubikWetPaint-normal-400-cyrillic.woff2"
]);

export const VEIL_ASSET_PATHS = Object.freeze([
  "assets/veil/warp-fog-tile.webp",
  "assets/veil/rift-undivided.webp",
  "assets/veil/rift-khorne.webp",
  "assets/veil/rift-nurgle.webp",
  "assets/veil/rift-tzeentch.webp",
  "assets/veil/rift-slaanesh.webp",
  "assets/veil/hand-claw-anim.webp",
  "assets/veil/apparition-souls.webp",
  "assets/veil/apparition-phantasm.webp",
  "assets/veil/apparition-eye.webp",
  "assets/veil/apparition-khorne.webp",
  "assets/veil/apparition-nurgle.webp",
  "assets/veil/apparition-tzeentch.webp",
  "assets/veil/apparition-slaanesh.webp"
]);

/** Визуальная и типографическая сигнатура каждого Бога и освящённой земли. */
export const VEIL_PROFILES = Object.freeze({
  sacred: {
    key: "sacred",
    label: "Освящённая Завеса",
    primary: [236, 206, 134],
    secondary: [134, 224, 186],
    vignette: "rgba(38, 30, 12, 0.22)",
    fogFilter: "sepia(0.85) hue-rotate(8deg) saturate(1.55) brightness(0.88)",
    boardTorn: "brightness(1.03) contrast(1.03) sepia(0.08)",
    boardInfernal: "brightness(1.04) contrast(1.04) sepia(0.10)",
    particleKind: "incense",
    riftArt: "",
    screamers: [],
    breachScreamer: "",
    voiceStyle: "sacred",
    cipherGlyphs: "",
    heartbeat: false
  },
  undivided: {
    key: "undivided",
    label: "Неделимый Варп",
    primary: [198, 148, 255],
    secondary: [216, 62, 104],
    vignette: "rgba(18, 4, 28, 0.48)",
    fogFilter: "sepia(0.6) hue-rotate(232deg) saturate(2.1) brightness(0.66)",
    boardTorn: "contrast(1.10) saturate(0.80) hue-rotate(-10deg)",
    boardInfernal: "contrast(1.18) saturate(0.68) hue-rotate(-16deg) brightness(0.92)",
    particleKind: "ash",
    riftArt: "assets/veil/rift-undivided.webp",
    screamers: [
      "assets/veil/apparition-souls.webp",
      "assets/veil/apparition-eye.webp",
      "assets/veil/apparition-phantasm.webp"
    ],
    breachScreamer: "assets/veil/apparition-souls.webp",
    voiceStyle: "scrawl",
    cipherGlyphs: "ѪѮѰ҂⛧⌖☍⟁⟐ΩΘϟᛟᚦᛉᛇ†",
    heartbeat: false
  },
  khorne: {
    key: "khorne",
    label: "Кхорн",
    primary: [242, 68, 56],
    secondary: [248, 162, 66],
    vignette: "rgba(44, 4, 8, 0.52)",
    fogFilter: "sepia(0.9) hue-rotate(-36deg) saturate(3.2) brightness(0.60)",
    boardTorn: "contrast(1.14) saturate(1.12) sepia(0.18) hue-rotate(-20deg)",
    boardInfernal: "contrast(1.24) saturate(1.20) sepia(0.28) hue-rotate(-28deg) brightness(0.91)",
    particleKind: "embers",
    riftArt: "assets/veil/rift-khorne.webp",
    screamers: [
      "assets/veil/apparition-khorne.webp",
      "assets/veil/apparition-phantasm.webp"
    ],
    breachScreamer: "assets/veil/apparition-khorne.webp",
    voiceStyle: "burned",
    cipherGlyphs: "ᚦᛉᛇᛟᚺ⚔†✖‡ѪЖХШ",
    heartbeat: true
  },
  nurgle: {
    key: "nurgle",
    label: "Нургл",
    primary: [170, 212, 82],
    secondary: [128, 152, 58],
    vignette: "rgba(16, 26, 5, 0.52)",
    fogFilter: "sepia(0.95) hue-rotate(42deg) saturate(2.2) brightness(0.62)",
    boardTorn: "contrast(1.06) saturate(0.76) sepia(0.24) hue-rotate(36deg)",
    boardInfernal: "contrast(1.13) saturate(0.66) sepia(0.36) hue-rotate(42deg) brightness(0.90)",
    particleKind: "spores",
    riftArt: "assets/veil/rift-nurgle.webp",
    screamers: [
      "assets/veil/apparition-nurgle.webp",
      "assets/veil/apparition-souls.webp"
    ],
    breachScreamer: "assets/veil/apparition-nurgle.webp",
    voiceStyle: "rot",
    cipherGlyphs: "☣☤☥◌◎●○۞҂ѮѰЖ",
    heartbeat: false
  },
  tzeentch: {
    key: "tzeentch",
    label: "Тзинч",
    primary: [92, 204, 255],
    secondary: [204, 112, 255],
    vignette: "rgba(6, 16, 42, 0.50)",
    fogFilter: "sepia(0.85) hue-rotate(174deg) saturate(2.9) brightness(0.68)",
    boardTorn: "contrast(1.12) saturate(1.08) hue-rotate(16deg)",
    boardInfernal: "contrast(1.22) saturate(1.18) hue-rotate(24deg) brightness(0.92)",
    particleKind: "sparks",
    riftArt: "assets/veil/rift-tzeentch.webp",
    screamers: [
      "assets/veil/apparition-tzeentch.webp",
      "assets/veil/apparition-eye.webp"
    ],
    breachScreamer: "assets/veil/apparition-tzeentch.webp",
    voiceStyle: "glitch",
    cipherGlyphs: "⟁⟐⧖⌖☍ÆΘΩΣΨΔϟ",
    heartbeat: false
  },
  slaanesh: {
    key: "slaanesh",
    label: "Слаанеш",
    primary: [242, 134, 222],
    secondary: [255, 222, 178],
    vignette: "rgba(36, 5, 32, 0.48)",
    fogFilter: "sepia(0.75) hue-rotate(272deg) saturate(2.5) brightness(0.66)",
    boardTorn: "contrast(1.12) saturate(1.15) hue-rotate(-24deg)",
    boardInfernal: "contrast(1.22) saturate(1.26) hue-rotate(-32deg) brightness(0.93)",
    particleKind: "silk",
    riftArt: "assets/veil/rift-slaanesh.webp",
    screamers: [
      "assets/veil/apparition-slaanesh.webp",
      "assets/veil/apparition-eye.webp"
    ],
    breachScreamer: "assets/veil/apparition-slaanesh.webp",
    voiceStyle: "script",
    cipherGlyphs: "☥✧✦◈❖⟐ÆΨΩϞ",
    heartbeat: false
  }
});

/** Одиночные шёпоты-паранойя (расшифровываются из шифра Энунции прямо в сознании игрока). */
export const VEIL_WHISPERS = Object.freeze({
  sacred: [
    "…Император хранит…",
    "…свет не угаснет во тьме…",
    "…несокрушима воля Его…",
    "…чистота веры — твой щит…",
    "…освящённый контур держит Завесу…"
  ],
  undivided: [
    "…стены помнят всех, кто здесь кричал…",
    "…пересчитай тени в зале. одной не хватает…",
    "…не оборачивайся. оно ждёт именно этого…",
    "…ты слышишь этот звон за переборкой?…",
    "…твоя тень шагнула на долю секунды раньше…",
    "…поле Геллера тонкое, как бумага…",
    "…дверь за тобой не заперта…",
    "…он смотрит сквозь твой собственный визор…",
    "…время пропустило удар. заметил?…",
    "…не спи. во сне они заходят без стука…",
    "…свет свечей отбрасывает чужой силуэт…",
    "…ты правда думаешь, что здесь безопасно?…",
    "…назови своё настоящее имя…",
    "…в пустоте за корпусом кто-то дышит…",
    "…они уже внутри палубы…"
  ],
  khorne: [
    "…чувствуешь медь на языке?…",
    "…ладонь сама сжимает рукоять…",
    "…их пульс слишком громкий…",
    "…ударь первым, пока они говорят…",
    "…сталь остыла. накорми её…",
    "…череп треснет легче, чем кажется…",
    "…гнев честнее любых клятв…",
    "…никто из них не уйдёт целым…",
    "…восемь шагов до горла…",
    "…сломай кость. услышь хруст…",
    "…ярость — единственная правда…"
  ],
  nurgle: [
    "…чувствуешь зуд под бронёй?…",
    "…воздух стал сладким и тяжёлым…",
    "…боль утихнет, просто перестань бороться…",
    "…вдохни глубже. споры уже поют в лёгких…",
    "…ржавчина ползёт по швам изнутри…",
    "…плоть устала держаться за кости…",
    "…мухи нашли дорогу сквозь переборки…",
    "…гниль тёплая. гниль прощает всё…",
    "…кашель в темноте — это не твой голос…",
    "…время разлагает даже керамит…"
  ],
  tzeentch: [
    "…выбор был сделан девять веков назад…",
    "…я помню твоё завтра до секунды…",
    "…нити сходятся в этой комнате…",
    "…перечитай приказ. слова изменились…",
    "…ложь точнее истины, если верить в неё…",
    "…ты фигура на чужой доске…",
    "…отражение моргнуло на миг позже тебя…",
    "…девять дверей. восемь ведут в пустоту…",
    "…тайна жжёт твой язык — произнеси её…",
    "…ты уверен, что союзник — тот же человек?…"
  ],
  slaanesh: [
    "…громче… ярче… глубже…",
    "…ещё одно прикосновение клинка…",
    "…боль звучит как натянутая струна…",
    "…ты хочешь большего — не ври себе…",
    "…тишина режет слух, наполни её криком…",
    "…запретное в одном вздохе от тебя…",
    "…совершенен лишь самый край пропасти…",
    "…посмотри, как красиво он боится…",
    "…не сдерживайся. сломай запрет…",
    "…наслаждение и агония — одно слово…"
  ]
});

/** Перекличка / спор 2–3 разных голосов в голове с разных сторон экрана (+3..+5+). */
export const VEIL_DIALOGUES = Object.freeze({
  undivided: [
    ["…он лжёт тебе…", "…нет. он просто боится…", "…УБЕЙ ЕГО ПЕРВЫМ."],
    ["…слышишь стук за переборкой?…", "…за бортом вакуум…", "…тогда КТО стучит?"],
    ["…закрой глаза…", "…НЕ ЗАКРЫВАЙ. ОН ПОДОЙДЁТ БЛИЖЕ."],
    ["…ты помнишь, как сюда вошёл?…", "…ты не входил… ты здесь всегда был…"],
    ["…они смотрят на тебя…", "…они знают, что ты сделал…", "…БЕГИ."]
  ],
  khorne: [
    ["…слышишь их пульс?…", "…СЛИШКОМ ГРОМКИЙ…", "…ЗАСТАВЬ ЕГО ЗАМОЛЧАТЬ."],
    ["…клинок жаждет…", "…НЕ ЖДИ ПРИКАЗА. РЕЖЬ."],
    ["…они слабы…", "…СЛОМАЙ ХРЕБЕТ. ПРОЛЕЙ КРОВЬ."]
  ],
  nurgle: [
    ["…зачем ты всё ещё терпишь боль?…", "…отпусти…", "…гниль тёплая, она примет тебя…"],
    ["…что-то шевелится под кожей…", "…не чеши… пусть вылупится…"],
    ["…сталь сгниёт…", "…останется только дар Дедушки…"]
  ],
  tzeentch: [
    ["…ты сам принял это решение?…", "…проверь. ход записан заранее…"],
    ["…один из них уже предал…", "…а может, предал ты?…", "…ВСПОМНИ."],
    ["…всё меняется…", "…даже твоё лицо в отражении…"]
  ],
  slaanesh: [
    ["…тише… не бойся…", "…ещё острее… ещё глубже…", "…НЕ ОСТАНАВЛИВАЙСЯ."],
    ["…как скучна их сдержанность…", "…покажи им истинный восторг…"],
    ["…слышишь эту ноту?…", "…она звучит только для тебя…"]
  ]
});

/** Личные обращения по имени персонажа игрока ({NAME}). */
export const VEIL_PERSONAL_TEMPLATES = Object.freeze({
  undivided: [
    "…{NAME}… ты слышишь меня?…",
    "…не оборачивайся, {NAME}…",
    "…это не твои мысли, {NAME}…",
    "…{NAME}… они уже решили бросить тебя здесь…",
    "…посмотри на свои руки, {NAME}…",
    "…{NAME}… зачем ты открыл дверь?…"
  ],
  khorne: [
    "…{NAME}… КРОВЬ ЖДЁТ ТЕБЯ…",
    "…ударь первым, {NAME}…",
    "…{NAME}… ТВОЙ ГНЕВ ЧИЩЕ ИХ ЛЖИ…"
  ],
  nurgle: [
    "…{NAME}… ты так устал бороться…",
    "…дыши глубже, {NAME}… боль уйдёт…",
    "…{NAME}… плоть уже сдалась…"
  ],
  tzeentch: [
    "…{NAME}… ты уже проиграл этот ход…",
    "…{NAME}… посмотри, кто дёргает твои нити…",
    "…твоё имя написано в девятой книге, {NAME}…"
  ],
  slaanesh: [
    "…{NAME}… не сдерживайся…",
    "…ты хочешь большего, {NAME}…",
    "…{NAME}… ещё один шаг к пределу…"
  ]
});

/** Навязчивые «царапины на стене» — каскад повторов на +4 / +5+. */
export const VEIL_SCRAWLS = Object.freeze({
  undivided: [
    ["не смотри", "не смотри", "НЕ СМОТРИ", "ОН СЗАДИ"],
    ["пусто", "внутри пусто", "ПОЛЕ ПАЛО", "ОНИ ЗДЕСЬ"],
    ["не верь", "не верь им", "НЕ ВЕРЬ НИКОМУ"]
  ],
  khorne: [
    ["кровь", "КРОВЬ", "РЕЖЬ", "ДО КОНЦА"],
    ["ударь", "СЛОМАЙ", "ЧЕРЕПА ТРОНУ"]
  ],
  nurgle: [
    ["тише", "дыши", "СПОРЫ", "СГНИЙ"],
    ["больно", "скоро пройдёт", "ОТПУСТИ"]
  ],
  tzeentch: [
    ["девять", "ДЕВЯТЬ", "ВСЁ ЛОЖЬ", "ТЫ ПЕШКА"],
    ["смотри", "ПЕРЕЧИТАЙ", "НИТИ СОШЛИСЬ"]
  ],
  slaanesh: [
    ["громче", "ЯРЧЕ", "ЕЩЁ", "СЛОМАЙСЯ"],
    ["ближе", "глубже", "ПРЕДЕЛ БЛИЗКО"]
  ]
});

/** Крупный выжженный императив при «Волне прорыва». */
export const VEIL_BREACH_IMPERATIVES = Object.freeze({
  undivided: ["ЗАВЕСА ПАЛА", "ОНИ ВНУТРИ", "ПОЛЕ ГЕЛЛЕРА СОРВАНО", "РЕАЛЬНОСТЬ ТРЕЩИТ"],
  khorne: ["КРОВЬ БОГУ КРОВИ", "УБЕЙ ИХ ВСЕХ", "РЕЗНЯ НАЧАЛАСЬ", "ЧЕРЕПА ТРОНУ"],
  nurgle: ["ВДОХНИ ЧУМУ", "ПЛОТЬ СДАЛАСЬ", "ГНИЛЬ ПРИШЛА", "ДАР РАЗЛОЖЕНИЯ"],
  tzeentch: ["НИТИ ПОРВАНЫ", "ВСЁ — ОБМАН", "ДЕВЯТЬ ВРАТ ОТКРЫТЫ", "ВРЕМЯ СЛОМАНО"],
  slaanesh: ["СЛОМАЙ ПРЕДЕЛ", "КРИЧИ ГРОМЧЕ", "БОЛЬ — ЭТО МУЗЫКА", "ОТДАЙСЯ ЭКСТАЗУ"]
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

/** Превращает часть символов текста в шифр Энунции по доле расшифровки progress ∈ [0..1]. */
export function scrambleEnuncia(text, glyphs, progress = 0, rng = Math.random) {
  if (!text || !glyphs || progress >= 1) return text;
  const gArr = [...glyphs];
  const chars = [...text];
  return chars.map((ch) => {
    if (ch === " " || ch === "…" || ch === "." || ch === "," || ch === "—" || ch === "!" || ch === "?" || ch === ":") {
      return ch;
    }
    if (progress > 0 && rng() < progress) return ch;
    return gArr[Math.floor(rng() * gArr.length) % gArr.length];
  }).join("");
}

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

/**
 * Безопасные периферийные зоны для «Голосов в голове» (в % viewport):
 * обходят верхне-левый док сцены, верхний компас, нижний HUD токена и правый сайдбар.
 * side = "left" | "right" | "" для переклички голосов с противоположных сторон.
 */
export function pickWhisperZone(rng = Math.random, side = "") {
  const leftZones = [
    { xMin: 9,  xMax: 23, yMin: 31, yMax: 66, align: "left",  side: "left" },   // левая периферия ниже дока сцены
    { xMin: 43, xMax: 58, yMin: 14, yMax: 22, align: "left",  side: "left" }    // верхний свод правее дока сцены
  ];
  const rightZones = [
    { xMin: 60, xMax: 75, yMin: 14, yMax: 25, align: "right", side: "right" },  // верх-право (левее сайдбара)
    { xMin: 65, xMax: 76, yMin: 32, yMax: 66, align: "right", side: "right" }   // правая периферия (левее сайдбара)
  ];
  const pool = side === "left" ? leftZones : (side === "right" ? rightZones : [...leftZones, ...rightZones]);
  const z = pool[Math.floor(rng() * pool.length) % pool.length];
  return {
    x: +(z.xMin + rng() * (z.xMax - z.xMin)).toFixed(2),
    y: +(z.yMin + rng() * (z.yMax - z.yMin)).toFixed(2),
    align: z.align,
    side: z.side
  };
}
