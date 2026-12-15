// module/apps/hacking/hub-fields.mjs
// Схемы полей тонкой настройки этапов, конструкторы форм и константы состояния HackHubApp.

export const NS = "warhammer-dbc";

export const STATE_LABELS = Object.freeze({
  sent: "Отправлено…",
  opened: "Открыл окно…",
  progress: "В процессе…",
  won: "✔ Взломан",
  lost: "✖ Провал",
  cancelled: "Прервано",
  recalled: "Отозвано ГМом"
});

export const ACTIVE_STATES = new Set(["sent", "opened", "progress"]);

export function defaultStageCustom() {
  return {
    timeSec: 0,
    noTimer: false,
    maxMistakes: 0,
    hints: -1,
    seed: "",
    mathCount: 0,
    mathOps: "auto",
    mathCustomItems: "",
    wordsCols: 0,
    wordsCount: 0,
    wordsCustomList: "",
    wordleLen: 0,
    wordleCandidates: 0,
    wordleDecoys: -1,
    wordleCustomPassword: "",
    wordleCustomPool: "",
    matrixSize: 0,
    matrixSeqLen: 0,
    matrixBuffer: 0,
    matrixAlphabet: "hex",
    mazeCols: 0,
    mazeRows: 0,
    mazeStrictness: "normal",
    mazeShields: -1,
    mazeFog: false,
    signalSize: 0,
    signalEditableCols: 0,
    signalRelays: -1,
    lockpickMode: "both",
    lockpickPins: 0,
    lockpickPicks: 0,
    lockpickZoneScale: 0,
    lockpickSpeedScale: 0,
    lockpickReverse: false,
    netmapMode: "auto",
    netmapNodes: 0,
    netmapCandles: 0,
    netmapDaemons: -1,
    pocketsCount: 0,
    pocketsSeqLen: 0,
    pocketsTtlSec: 0,
    pocketsCustomSeq: "",
    pairsMode: "memorize",
    pairsMemorizeSec: 0,
    pairsCount: 0,
    pairsSymbolSet: "binary",
    pairsCustomList: "",
    dialsMode: "drift",
    dialsLen: 0,
    dialsCustomWord: "",
    dialsCustomHint: "",
    tuneMode: "sequential",
    tuneChannels: 0,
    tuneHoldSec: 0,
    tuneDrift: "normal",
    tuneCustomMessage: "",
    polaritySize: 0,
    polarityPattern: "cross",
    polarityGoal: "all",
    polaritySteps: 0,
    shellMode: "hybrid",
    shellSteps: 0,
    shellStealth: "auto",
    shellCustomScript: "",
    hardwareMode: "guided",
    hardwareStrict: false,
    hardwareWires: 0,
    hardwareSwitches: 0,
    hardwareCandles: 0,
    litanyCount: 0,
    litanyDecoys: -1,
    litanyCustomList: "",
    wiresSize: 0,
    wiresCount: 0,
    wiresFillAll: false,
    cipherAlphabet: "auto",
    cipherMissingPct: -1,
    cipherCustomText: "",
    cipherCustomHint: ""
  };
}

function selField(key, label, val, opts, wide = false) {
  return {
    isSelect: true, key, label, wide,
    options: opts.map(([v, lbl]) => ({ value: v, label: lbl, selected: String(val ?? "") === String(v) }))
  };
}
function numField(key, label, val, min, max, step = 1) {
  return { isNumber: true, key, label, value: val ?? 0, min, max, step };
}
function txtField(key, label, val, placeholder = "", wide = false) {
  return { isText: true, key, label, value: val ?? "", placeholder, wide };
}
function areaField(key, label, val, placeholder = "") {
  return { isTextarea: true, key, label, value: val ?? "", placeholder, wide: true };
}
function cbField(key, label, checked) {
  return { isCheckbox: true, key, label, checked: Boolean(checked), wide: true };
}

export function buildExtendedTuneFields(gameKey, c = {}) {
  switch (gameKey) {
    case "netmap":
      return [
        selField("netmapMode", "Режим сети", c.netmapMode || "auto", [
          ["auto", "Авто (1–5 Проникн., 6+ Дуэль)"],
          ["infiltrate", "Проникновение (к Ядру)"],
          ["duel", "Дуэль с ИСБ (пошаговая)"]
        ]),
        numField("netmapNodes", "Узлов (0=авто, 8–22)", c.netmapNodes, 0, 22),
        numField("netmapCandles", "Свечей (0=авто, 4–30)", c.netmapCandles, 0, 30),
        numField("netmapDaemons", "Демон-узлов (−1=авто, 0–5)", c.netmapDaemons, -1, 5)
      ];
    case "pockets":
      return [
        numField("pocketsCount", "Карманов (0=авто, 6–12)", c.pocketsCount, 0, 12),
        numField("pocketsSeqLen", "Длина цепочки (0=авто, 3–8)", c.pocketsSeqLen, 0, 8),
        numField("pocketsTtlSec", "TTL фрагмента (0=авто, 2–12 с)", c.pocketsTtlSec, 0, 12),
        areaField("pocketsCustomSeq", "Своя цепочка фрагментов (через пробел или |)", c.pocketsCustomSeq, "INIT AUTH DECRYPT UNLOCK")
      ];
    case "pairs":
      return [
        selField("pairsMode", "Режим пар", c.pairsMode || "memorize", [
          ["memorize", "Запоминание → слепая цепь"],
          ["flip", "Скрытые контакты (память)"]
        ]),
        selField("pairsMemorizeSec", "Время запоминания", c.pairsMemorizeSec || 0, [
          ["0", "Авто по сложности"], ["2", "2 с (экстрим)"], ["5", "5 с"], ["10", "10 с"],
          ["15", "15 с"], ["20", "20 с"], ["25", "25 с"], ["30", "30 с"]
        ]),
        numField("pairsCount", "Пар (0=авто, 3–10)", c.pairsCount, 0, 10),
        selField("pairsSymbolSet", "Набор символов", c.pairsSymbolSet || "binary", [
          ["binary", "Бинарные (0110 ↔ 1001)"],
          ["mechanicus", "Механикум (коды)"],
          ["runes", "Руны и глифы"]
        ]),
        areaField("pairsCustomList", "Свои пары (по строке: «ЛЕВЫЙ = ПРАВЫЙ»)", c.pairsCustomList, "ОМНИССИЯ = 0110\nМАРС = 1001")
      ];
    case "dials":
      return [
        selField("dialsMode", "Режим роторов", c.dialsMode || "drift", [
          ["drift", "Вращение + тайминг остановки"],
          ["manual", "Ручной подбор по резонансу"]
        ]),
        numField("dialsLen", "Букв (0=авто, 4–8)", c.dialsLen, 0, 8),
        txtField("dialsCustomWord", "Своё слово / код (3–10)", c.dialsCustomWord, "Напр. ОМНИССИЯ"),
        txtField("dialsCustomHint", "Подсказка к слову", c.dialsCustomHint, "Напр. Покровитель Кузни")
      ];
    case "tune":
      return [
        selField("tuneMode", "Режим настройки волн", c.tuneMode || "sequential", [
          ["sequential", "Поочерёдный дрейф с предупреждением"],
          ["staged", "Поэтапная фиксация каналов (1 → 2 → 3)"]
        ], true),
        selField("tuneChannels", "Каналов", c.tuneChannels || 0, [
          ["0", "Авто (2 или 3)"], ["2", "2 канала (Частота, Амплитуда)"], ["3", "3 канала (+Фаза)"]
        ]),
        numField("tuneHoldSec", "Удержание (0=авто, 3–15 с)", c.tuneHoldSec, 0, 15),
        selField("tuneDrift", "Нестабильность сигнала", c.tuneDrift || "normal", [
          ["low", "Слабый дрейф"], ["normal", "Стандартный"], ["storm", "Варп-помехи"]
        ]),
        txtField("tuneCustomMessage", "Текст расшифровки передачи", c.tuneCustomMessage, "КОД ДОСТУПА: АЛЬФА-941", true)
      ];
    case "polarity":
      return [
        selField("polaritySize", "Размер сетки", c.polaritySize || 0, [
          ["0", "Авто (3×3 .. 5×5)"], ["3", "3×3"], ["4", "4×4"], ["5", "5×5"]
        ]),
        selField("polarityPattern", "Влияние на соседей", c.polarityPattern || "cross", [
          ["cross", "Крест (+)"], ["diag", "Диагонали (×)"], ["line", "Вся линия (┼)"]
        ]),
        selField("polarityGoal", "Условие победы", c.polarityGoal || "all", [
          ["all", "Вся схема в «+»"], ["zone", "Выделенный контур «ЦЕЛЬ» в «+»"]
        ]),
        numField("polaritySteps", "Шагов запутывания (0=авто, 2–10)", c.polaritySteps, 0, 10)
      ];
    case "shell":
      return [
        selField("shellMode", "Режим терминала", c.shellMode || "hybrid", [
          ["hybrid", "Гибрид (ввод + кнопки команд)"], ["typing", "Только ручной ввод"]
        ]),
        numField("shellSteps", "Шагов протокола (0=авто, 2–10)", c.shellSteps, 0, 10),
        selField("shellStealth", "Фаза сокрытия следов", c.shellStealth || "auto", [
          ["auto", "Авто (Ур. 6+ требует очистки логов)"],
          ["on", "Всегда включать сокрытие следов"],
          ["off", "Без фазы сокрытия"]
        ]),
        areaField("shellCustomScript", "Свой скрипт CLI (строка: «команда | подсказка | вывод», до 10 шагов)", c.shellCustomScript, "scan | Просканируйте порт | > НАЙДЕН КЛЮЧ 7A\nsudo bypass | Выполните обход | > ДОСТУП ОТКРЫТ")
      ];
    case "hardware":
      return [
        selField("hardwareMode", "Режим ритуала", c.hardwareMode || "guided", [
          ["guided", "По Свитку Обряда (с инструкцией и лимитом ошибок)"],
          ["blind", "Вслепую (∞ ошибок, без Свитка, на время по отклику)"]
        ], true),
        numField("hardwareSwitches", "Тумблеров (0=авто, 3–8)", c.hardwareSwitches, 0, 8),
        numField("hardwareWires", "Проводов (0=авто, 3–6)", c.hardwareWires, 0, 6),
        numField("hardwareCandles", "Свечей молитвы (0=авто, 3–5)", c.hardwareCandles, 0, 5),
        cbField("hardwareStrict", "Строгий порядок Обряда (только в обычном режиме)", c.hardwareStrict)
      ];
    case "litany":
      return [
        selField("litanyCount", "Количество молитв", c.litanyCount || 0, [
          ["0", "Авто (1–3)"], ["1", "1 молитва"], ["2", "2 молитвы"], ["3", "3 молитвы"]
        ]),
        numField("litanyDecoys", "Фраз-обманок (−1=авто, 0–4)", c.litanyDecoys, -1, 4),
        areaField("litanyCustomList", "Свои молитвы (фразы через |, ересь с !)", c.litanyCustomList, "Омниссия всеведущий | прими сей труд | пробуди дух машины | !скверна пустоты")
      ];
    case "wires":
      return [
        selField("wiresSize", "Размер платы", c.wiresSize || 0, [
          ["0", "Авто (5×5 .. 8×8)"], ["5", "5×5"], ["6", "6×6"], ["7", "7×7"], ["8", "8×8"]
        ]),
        numField("wiresCount", "Цветных пар (0=авто, 3–8)", c.wiresCount, 0, 8),
        cbField("wiresFillAll", "Требовать 100% заполнения всех ячеек платы", c.wiresFillAll)
      ];
    case "cipher":
      return [
        selField("cipherAlphabet", "Алфавит / Кодекс", c.cipherAlphabet || "auto", [
          ["auto", "Случайный Кодекс"],
          ["morse", "Вокс-Морзе (со звуком)"],
          ["aeldari", "Руны Аэльдари"],
          ["ork", "Глифы Орков"],
          ["mechanicus", "Бинарный Кант (Механикум)"]
        ]),
        numField("cipherMissingPct", "% повреждённых букв Кодекса (−1=авто, 0–50)", c.cipherMissingPct, -1, 50),
        txtField("cipherCustomText", "Своя фраза для шифрования (до 36 симв.)", c.cipherCustomText, "Напр. ТРОН ТЕРРЫ", true),
        txtField("cipherCustomHint", "Подсказка-контекст к перехвату", c.cipherCustomHint, "Напр. Имперский вокс-перехват", true)
      ];
    default:
      return [];
  }
}

export function makeStage(gameKey = "auto", level = 5, label = "", custom = null) {
  return {
    gameKey: String(gameKey || "auto"),
    level: Math.max(1, Math.min(10, Math.trunc(Number(level) || 5))),
    label: String(label || ""),
    custom: { ...defaultStageCustom(), ...(custom && typeof custom === "object" ? custom : {}) }
  };
}

export function fmtClock(sec) {
  const s = Math.max(0, Math.ceil(Number(sec) || 0));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

export function normalizeTab(raw) {
  if (raw === "live") return "live";
  if (raw === "library" || raw === "objects" || raw === "catalog") return "library";
  return "designer";
}
