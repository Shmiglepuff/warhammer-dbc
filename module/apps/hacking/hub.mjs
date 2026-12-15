// module/apps/hacking/hub.mjs
// ═════════════════════════════════════════════════════════════════════════════
//  Конструктор Взломов ГМа (HackHubApp — строго только для ГМа):
//    • Вкладка 1: Конструктор и Персональная Выдача каждому игроку по отдельности
//      (выбор актёра игрока, цепочка 1–5 этапов, режимы таймера, вес навыков,
//      кастомный контент ГМа, seed, авто-последствия при победе/провале)
//    • Вкладка 2: Библиотека узлов кампании + запертые двери (тумблер «Сами»)
//      + когитаторы + справочник 7 механик
//    • Вкладка 3: Живой пульт ГМа (прогресс каждого игрока отдельно +
//      вмешательство в реальном времени: +15 с, +подсказка, Засчитать, Отозвать)
// ═════════════════════════════════════════════════════════════════════════════

import {
  HACK_BUILTIN_PRESETS,
  HACK_DIFFICULTY_TIERS,
  HACK_GAME_MAP,
  HACK_GAME_TYPES,
  hackLevelToTier,
  resolveHackLevel
} from "../../constants/hacking-minigames.mjs";
import { sanitizeHackCustom } from "../../helpers/hacking-engines.mjs";
import { computeActorCyberDefense } from "../../helpers/noosphere-hacking.mjs";
import { ensureTemplates } from "../../helpers/template-loader.mjs";
import { WhAppBase } from "../../sheets/v2/legacy-app.mjs";
import { openHackMinigame } from "./app.mjs";
import {
  dismissHackRequest,
  listGmChallenges,
  listHackRequests,
  sendHackChallengeToPlayer,
  sendLiveDirective
} from "./boot.mjs";

const NS = "warhammer-dbc";
let _hubInstance = null;

function defaultStageCustom() {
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

function buildExtendedTuneFields(gameKey, c = {}) {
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

function makeStage(gameKey = "auto", level = 5, label = "", custom = null) {
  return {
    gameKey: String(gameKey || "auto"),
    level: Math.max(1, Math.min(10, Math.trunc(Number(level) || 5))),
    label: String(label || ""),
    custom: { ...defaultStageCustom(), ...(custom && typeof custom === "object" ? custom : {}) }
  };
}

function fmtClock(sec) {
  const s = Math.max(0, Math.ceil(Number(sec) || 0));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

export function resolveOperatorActor(explicitActor = null) {
  if (explicitActor) return explicitActor;
  const tok = canvas?.tokens?.controlled?.find(t => t.actor?.isOwner)?.actor;
  if (tok) return tok;
  if (game.user?.character) return game.user.character;
  return game.actors?.find(a => a.type === "character" && a.isOwner && a.hasPlayerOwner)
    || game.actors?.find(a => a.type === "character" && a.isOwner)
    || null;
}

export function listLockedDoorsOnScene(scene = canvas?.scene) {
  if (!scene?.walls) return [];
  const lockedState = CONST.WALL_DOOR_STATES?.LOCKED ?? 2;
  const out = [];
  let idx = 0;
  for (const w of scene.walls) {
    if (!w || Number(w.door) <= 0 || Number(w.ds) !== lockedState) continue;
    if (w.getFlag?.(NS, "hackBlocked") === true) continue;
    if (Number(w.door) === 2 && !game.user?.isGM) continue;
    idx++;
    const kind = String(w.getFlag?.(NS, "hackLockKind") || "mechanical");
    const level = Math.max(1, Math.min(10, Math.trunc(Number(w.getFlag?.(NS, "hackLevel")) || 4)));
    const rawGame = String(w.getFlag?.(NS, "hackGame") || (kind === "mechanical" ? "lockpick" : "auto"));
    const infoWard = Math.max(0, Math.trunc(Number(w.getFlag?.(NS, "hackInfoWard")) || 0));
    const playerSelf = w.getFlag?.(NS, "hackPlayerSelf") === true;
    const tier = hackLevelToTier(level);
    const tierMeta = HACK_DIFFICULTY_TIERS[tier - 1] || HACK_DIFFICULTY_TIERS[1];
    const customName = String(w.getFlag?.(NS, "hackName") || "").trim();
    const isMech = kind === "mechanical";
    const gLabel = rawGame === "auto"
      ? (isMech ? "Отмычки / Затвор" : "Авто (электронный)")
      : (HACK_GAME_MAP[rawGame]?.label || rawGame);
    out.push({
      id: w.id,
      wall: w,
      name: customName || `Запертая дверь #${idx}`,
      kind,
      kindLabel: isMech ? "Механический замок" : "Электронный шлюз",
      level,
      infoWard,
      playerSelf,
      tier,
      tierLabel: tierMeta.label,
      tierColor: tierMeta.color,
      gameKey: rawGame,
      gameLabel: gLabel,
      icon: isMech ? "fa-key" : "fa-microchip"
    });
  }
  return out;
}

function listAccessibleCogitators() {
  const out = [];
  const SEC_NAMES = { open: "Нет", low: "Низкая", mid: "Средняя", high: "Высокая", max: "Максимальная" };
  for (const j of (game.journal || [])) {
    const d = j.flags?.[NS]?.cogitator;
    if (!d) continue;
    out.push({
      id: j.id,
      title: d.title || j.name || "Когитатор",
      security: d.security || "mid",
      secLabel: SEC_NAMES[d.security] || "Средняя",
      infoWard: Math.max(0, Math.trunc(Number(d.infoWard) || 0)),
      hackGame: d.hackGame || "auto",
      playerSelf: d.allowPlayerSelfHack === true,
      startPage: d.startPage || d.pages?.[0]?.id || "",
      hacked: Array.isArray(d.hackedPages) && d.hackedPages.length > 0
    });
  }
  return out.slice(0, 24);
}

function readCustomPresets() {
  try {
    const raw = game.settings?.get?.(NS, "hackPresets");
    return Array.isArray(raw) ? raw.filter(p => p && p.id && p.name) : [];
  } catch {
    return [];
  }
}

function normalizeTab(raw) {
  if (raw === "live") return "live";
  if (raw === "library" || raw === "objects" || raw === "catalog") return "library";
  return "designer";
}

const STATE_LABELS = {
  sent: "Отправлено…",
  opened: "Открыл окно…",
  progress: "В процессе…",
  won: "✔ Взломан",
  lost: "✖ Провал",
  cancelled: "Прервано",
  recalled: "Отозвано ГМом"
};

const ACTIVE_STATES = new Set(["sent", "opened", "progress"]);

export class HackHubApp extends WhAppBase {
  static get defaultOptions() {
    return foundry.utils.mergeObject(super.defaultOptions, {
      id: "wh-hack-hub",
      classes: ["warhammer-dbc", "wh-holo", "wh-hack-hub"],
      title: "Конструктор Взломов ГМа",
      template: "systems/warhammer-dbc/templates/apps/hack-hub.hbs",
      width: 920,
      height: 700,
      resizable: true
    });
  }

  constructor({ actor = null, tab = "designer", targetUserId = "", prefill = null } = {}) {
    super();
    this._explicitActor = actor;
    this._tab = normalizeTab(tab);
    this._tuneOpen = false;
    this._consOpen = false;
    this._activeStageIdx = 0;

    const nonGmUsers = [...(game.users || [])]
      .filter(u => !u.isGM)
      .sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name, "ru"));
    this._focusedUserId = (targetUserId && game.users?.get?.(targetUserId))
      ? targetUserId
      : (nonGmUsers[0]?.id || "");
    this._userActorMap = new Map();

    this._gm = {
      targetTitle: "Защищённый узел",
      stages: [makeStage("auto", 5)],
      infoWard: 0,
      extraMod: 0,
      timerMode: "per_stage",
      sharedTimeSec: 0,
      skillWeight: "normal",
      gmNote: "",
      winClue: "",
      failAlert: "",
      chatVisibility: "public",
      allowDiceFallback: false,
      allowSwitch: false,
      linkedDoor: null,
      linkedCogitator: null,
      linkedLabel: "",
      consequences: {
        unlockDoor: true,
        unlockCogitator: true,
        winJournalId: "",
        winMacroId: "",
        failFatigue: false,
        failMacroId: ""
      }
    };

    if (prefill) this.applyPrefill(prefill);

    this._onTrackerHook = (rec, opts = {}) => {
      if (!this.rendered) return;
      if (opts?.ephemeral && rec?.challengeId) {
        if (this._tab === "live") {
          this._patchLiveChallengeCard(rec);
        } else {
          this._refreshLiveBadgesOnly();
        }
        return;
      }
      if (this._tab === "live") {
        this.render(false);
        return;
      }
      // На вкладке конструктора не сбиваем фокус ввода: обновляем живой бейдж, а полный рендер только если не печатаем
      const activeTag = document.activeElement?.tagName;
      const typingInside = Boolean(
        this.element?.contains?.(document.activeElement)
        && (activeTag === "INPUT" || activeTag === "TEXTAREA" || activeTag === "SELECT")
      );
      if (typingInside) {
        this._refreshLiveBadgesOnly();
      } else {
        this.render(false);
      }
    };
    Hooks.on("warhammerDbc.hackTrackerUpdated", this._onTrackerHook);
  }

  _patchLiveChallengeCard(rec) {
    const root = this.element;
    if (!root || !rec?.challengeId) return;
    const escId = typeof CSS?.escape === "function"
      ? CSS.escape(String(rec.challengeId))
      : String(rec.challengeId).replace(/["\\]/g, "\\$&");
    const card = root.querySelector(`[data-hklive-card="${escId}"]`);
    if (!card) {
      this.render(false);
      return;
    }
    const stageEl = card.querySelector("[data-hklive-stage]");
    if (stageEl) {
      const stageCount = Math.max(1, Number(rec.stageCount) || 1);
      const stageNum = Math.min(stageCount, (Number(rec.stageIdx) || 0) + 1);
      stageEl.textContent = `${stageNum}/${stageCount}`;
    }
    const clockEl = card.querySelector("[data-hklive-clock]");
    if (clockEl) {
      clockEl.textContent = rec.noTimer ? "∞" : (rec.timeLeft > 0 ? fmtClock(rec.timeLeft) : "—");
    }
    const misEl = card.querySelector("[data-hklive-mistakes]");
    if (misEl) misEl.textContent = String(Number(rec.mistakes) || 0);
  }

  _refreshLiveBadgesOnly() {
    const root = this.element;
    if (!root) return;
    const activeCount = listGmChallenges().filter(c => ACTIVE_STATES.has(c.state)).length;
    const badge = root.querySelector("[data-hkhub-live-badge]");
    if (badge) {
      badge.textContent = String(activeCount);
      badge.hidden = activeCount <= 0;
    }
  }

  applyPrefill(p = {}) {
    if (!p || typeof p !== "object") return;
    if (p.targetUserId && game.users?.get?.(p.targetUserId)) {
      this._focusedUserId = p.targetUserId;
    }
    if (p.actorId && this._focusedUserId) {
      this._userActorMap.set(this._focusedUserId, String(p.actorId));
    }
    if (p.targetTitle) this._gm.targetTitle = String(p.targetTitle);
    const fallbackLevel = p.level != null
      ? Math.max(1, Math.min(10, Math.trunc(Number(p.level) || 5)))
      : (p.security ? resolveHackLevel(p.security, p.infoWard || 0) : (this._gm.stages[0]?.level || 5));

    if (Array.isArray(p.stages) && p.stages.length) {
      this._gm.stages = p.stages.slice(0, 5).map(s => makeStage(s.gameKey, s.level ?? fallbackLevel, s.label, s.custom));
      this._activeStageIdx = 0;
    } else if (p.gameKey || p.level != null || p.security || p.custom) {
      this._gm.stages = [makeStage(p.gameKey || this._gm.stages[0]?.gameKey || "auto", fallbackLevel, "", p.custom)];
      this._activeStageIdx = 0;
    }

    if (p.infoWard != null) this._gm.infoWard = Math.max(0, Math.min(6, Math.trunc(Number(p.infoWard) || 0)));
    if (p.extraMod != null) this._gm.extraMod = Math.max(-40, Math.min(40, Math.trunc(Number(p.extraMod) || 0)));
    if (p.timerMode) this._gm.timerMode = String(p.timerMode);
    if (p.sharedTimeSec != null) this._gm.sharedTimeSec = Math.max(0, Math.trunc(Number(p.sharedTimeSec) || 0));
    if (p.skillWeight) this._gm.skillWeight = String(p.skillWeight);
    if (p.gmNote != null) this._gm.gmNote = String(p.gmNote);
    if (p.winClue != null) this._gm.winClue = String(p.winClue);
    if (p.failAlert != null) this._gm.failAlert = String(p.failAlert);
    if (p.chatVisibility) this._gm.chatVisibility = String(p.chatVisibility);
    if (p.allowDiceFallback != null) this._gm.allowDiceFallback = Boolean(p.allowDiceFallback);
    if (p.allowSwitch != null) this._gm.allowSwitch = Boolean(p.allowSwitch);
    if (p.consequences && typeof p.consequences === "object") {
      this._gm.consequences = { ...this._gm.consequences, ...p.consequences };
    }
    this._gm.linkedDoor = p.linkedDoor || null;
    this._gm.linkedCogitator = p.linkedCogitator || null;
    this._gm.linkedLabel = p.linkedDoor?.label || p.linkedCogitator?.label || "";
  }

  _activeStage() {
    if (!this._gm.stages.length) this._gm.stages = [makeStage("auto", 5)];
    this._activeStageIdx = Math.max(0, Math.min(this._gm.stages.length - 1, this._activeStageIdx));
    return this._gm.stages[this._activeStageIdx];
  }

  _actorChoicesForUser(u) {
    const owned = [...(game.actors || [])].filter(a => a.type === "character" && a.testUserPermission?.(u, "OWNER"));
    if (u.character && !owned.some(a => a.id === u.character.id)) owned.unshift(u.character);
    const chosenId = this._userActorMap.get(u.id) || u.character?.id || owned[0]?.id || "";
    if (chosenId) this._userActorMap.set(u.id, chosenId);
    return owned.map(a => {
      const cDef = a.system ? computeActorCyberDefense(a) : null;
      return {
        id: a.id,
        name: a.name,
        img: a.img,
        tech: cDef?.techUseTotal ?? 0,
        sec: cDef?.securityTotal ?? 0,
        selected: a.id === chosenId
      };
    });
  }

  _buildNodePayload(forUserId = "") {
    const stages = this._gm.stages.slice(0, 5).map(s => ({
      gameKey: s.gameKey || "auto",
      level: Math.max(1, Math.min(10, Math.trunc(Number(s.level) || 5))),
      label: String(s.label || "").trim(),
      custom: sanitizeHackCustom({ ...s.custom, skillWeight: this._gm.skillWeight, noTimer: this._gm.timerMode === "none" })
    }));
    return {
      targetTitle: this._gm.targetTitle.trim() || "Защищённый узел",
      actorId: forUserId ? (this._userActorMap.get(forUserId) || "") : "",
      stages,
      gameKey: stages[0].gameKey,
      level: stages[0].level,
      infoWard: this._gm.infoWard,
      extraMod: this._gm.extraMod,
      timerMode: this._gm.timerMode,
      sharedTimeSec: this._gm.sharedTimeSec,
      skillWeight: this._gm.skillWeight,
      gmNote: this._gm.gmNote,
      winClue: this._gm.winClue,
      failAlert: this._gm.failAlert,
      chatVisibility: this._gm.chatVisibility,
      allowDiceFallback: this._gm.allowDiceFallback,
      allowSwitch: this._gm.allowSwitch,
      linkedDoor: this._gm.linkedDoor,
      linkedCogitator: this._gm.linkedCogitator,
      consequences: { ...this._gm.consequences }
    };
  }

  async getData() {
    await ensureTemplates([
      "systems/warhammer-dbc/templates/apps/hack-hub-gm.hbs",
      "systems/warhammer-dbc/templates/apps/hack-hub-library.hbs",
      "systems/warhammer-dbc/templates/apps/hack-hub-live.hbs"
    ]);

    const actor = resolveOperatorActor(this._explicitActor);
    const lockedDoors = listLockedDoorsOnScene(canvas?.scene);
    const cogitators = listAccessibleCogitators();
    const rawChallenges = listGmChallenges();

    const activeByUser = new Map();
    for (const c of rawChallenges) {
      if (ACTIVE_STATES.has(c.state) && !activeByUser.has(c.userId)) {
        activeByUser.set(c.userId, c);
      }
    }

    const players = [...(game.users || [])]
      .filter(u => !u.isGM)
      .sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name, "ru"))
      .map(u => {
        const choices = this._actorChoicesForUser(u);
        const selAct = choices.find(x => x.selected) || choices[0] || null;
        const live = activeByUser.get(u.id);
        return {
          id: u.id,
          name: u.name,
          active: Boolean(u.active),
          focused: this._focusedUserId === u.id,
          img: selAct?.img || u.avatar || "icons/svg/mystery-man.svg",
          actorChoices: choices,
          liveBadge: live ? `В игре (${live.stageIdx + 1}/${live.stageCount})` : ""
        };
      });

    if (!players.some(p => p.focused) && players.length) {
      this._focusedUserId = players[0].id;
      players[0].focused = true;
    }
    const focusedPlayer = players.find(p => p.focused) || null;

    const rawRequests = listHackRequests().map(r => ({
      ...r,
      gameLabel: r.gameKey === "auto" ? "Авто" : (HACK_GAME_MAP[r.gameKey]?.short || r.gameKey)
    }));

    const challenges = rawChallenges.map(c => {
      const gLabel = c.gameKey === "auto" ? "Авто" : (HACK_GAME_MAP[c.gameKey]?.short || c.gameKey);
      const isActive = ACTIVE_STATES.has(c.state);
      return {
        ...c,
        gameLabel: gLabel,
        stageNum: Math.min(c.stageCount, (c.stageIdx || 0) + 1),
        isActive,
        isWon: c.state === "won",
        stateLabel: STATE_LABELS[c.state] || c.state,
        clockText: c.noTimer ? "∞" : (c.timeLeft > 0 ? fmtClock(c.timeLeft) : "—"),
        elapsedText: c.mode === "dice" ? "1d100" : `${(Number(c.elapsedSec) || 0).toFixed(1)} с`
      };
    });
    const activeChallengesCount = challenges.filter(c => c.isActive).length;

    const st = this._activeStage();
    const stTier = hackLevelToTier(st.level);
    const stTierMeta = HACK_DIFFICULTY_TIERS[stTier - 1] || HACK_DIFFICULTY_TIERS[2];
    const stGame = st.gameKey || "auto";

    const stageTabs = this._gm.stages.map((s, idx) => {
      const gm = HACK_GAME_MAP[s.gameKey];
      return {
        idx,
        num: idx + 1,
        active: idx === this._activeStageIdx,
        icon: gm?.icon || "fa-shuffle",
        short: s.label || gm?.short || "Авто",
        level: s.level
      };
    });

    const formatPreset = (p, isCustom) => {
      const sts = Array.isArray(p.stages) && p.stages.length ? p.stages : [{ gameKey: p.gameKey || "auto", level: p.level ?? 5 }];
      const stageSummary = sts.length > 1
        ? `${sts.length} этапов: ${sts.map(x => HACK_GAME_MAP[x.gameKey]?.short || "Авто").join(" → ")}`
        : (HACK_GAME_MAP[sts[0].gameKey]?.label || "Автоподбор");
      return {
        ...p,
        custom: isCustom,
        icon: p.icon || HACK_GAME_MAP[sts[0].gameKey]?.icon || "fa-star",
        level: p.level ?? sts[0].level ?? 5,
        stageSummary
      };
    };

    const presets = [
      ...HACK_BUILTIN_PRESETS.map(p => formatPreset(p, false)),
      ...readCustomPresets().map(p => formatPreset(p, true))
    ];

    const journals = [...(game.journal || [])]
      .filter(j => !j.flags?.[NS]?.cogitator)
      .slice(0, 60)
      .map(j => ({ id: j.id, name: j.name, selectedWin: j.id === this._gm.consequences.winJournalId }));

    const macros = [...(game.macros || [])]
      .slice(0, 60)
      .map(m => ({
        id: m.id,
        name: m.name,
        selectedWin: m.id === this._gm.consequences.winMacroId,
        selectedFail: m.id === this._gm.consequences.failMacroId
      }));

    return {
      actor,
      isTabDesigner: this._tab === "designer",
      isTabLibrary: this._tab === "library",
      isTabLive: this._tab === "live",
      requests: rawRequests,
      lockedDoors,
      lockedDoorsCount: lockedDoors.length,
      cogitators,
      players,
      focusedPlayer,
      gm: this._gm,
      isSharedTimer: this._gm.timerMode === "shared",
      gmLinkedLabel: this._gm.linkedLabel || "",
      tuneOpen: this._tuneOpen,
      consOpen: this._consOpen,
      stagesCount: this._gm.stages.length,
      canAddStage: this._gm.stages.length < 5,
      canDelStage: this._gm.stages.length > 1,
      stageTabs,
      activeStage: {
        ...st,
        tierMeta: stTierMeta,
        isAuto: stGame === "auto",
        isMath: stGame === "math",
        isWords: stGame === "words",
        isWordle: stGame === "wordle",
        isMatrix: stGame === "matrix",
        isMaze: stGame === "maze",
        isSignal: stGame === "signal",
        isLockpick: stGame === "lockpick",
        extraTuneFields: buildExtendedTuneFields(stGame, st.custom)
      },
      presets,
      challenges,
      activeChallengesCount,
      journals,
      macros,
      games: HACK_GAME_TYPES.map(g => ({
        ...g,
        skillHint: g.skill === "security" ? "Security(I)" : "Tech-Use + Security",
        selectedStage: g.key === stGame
      }))
    };
  }

  activateListeners(html) {
    super.activateListeners(html);
    const root = html?.[0] ?? html;
    if (!root) return;

    // ── Вкладки и шапка ──
    root.querySelectorAll("[data-hkhub-tab]").forEach(btn => {
      btn.addEventListener("click", () => {
        this._tab = normalizeTab(btn.dataset.hkhubTab);
        this.render(false);
      });
    });

    root.querySelector("[data-hkhub-refresh]")?.addEventListener("click", () => this.render(false));
    root.querySelector("[data-hkhub-cyber]")?.addEventListener("click", async () => {
      const actor = resolveOperatorActor(this._explicitActor);
      if (!actor) return;
      const mod = await import("../cyber-hack-console.mjs");
      mod.openCyberHackConsole(actor);
    });

    // ── Входящие запросы игроков ──
    root.querySelectorAll("[data-hkreq-quick]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const req = listHackRequests().find(r => r.requestId === btn.dataset.hkreqQuick);
        if (!req) return;
        const r = await sendHackChallengeToPlayer(req.userId, {
          targetTitle: req.targetTitle,
          actorId: req.actorId,
          gameKey: req.gameKey,
          level: req.level,
          infoWard: req.infoWard,
          linkedDoor: req.linkedDoor,
          linkedCogitator: req.linkedCogitator,
          allowDiceFallback: false,
          allowSwitch: false
        });
        if (r.ok) {
          dismissHackRequest(req.requestId);
          ui.notifications?.info(`Мини-игра «${req.targetTitle}» выдана игроку ${req.userName}.`);
          this._tab = "live";
          this.render(false);
        }
      });
    });

    root.querySelectorAll("[data-hkreq-load]").forEach(btn => {
      btn.addEventListener("click", () => {
        const req = listHackRequests().find(r => r.requestId === btn.dataset.hkreqLoad);
        if (!req) return;
        this.applyPrefill({
          targetUserId: req.userId,
          actorId: req.actorId,
          targetTitle: req.targetTitle,
          gameKey: req.gameKey,
          level: req.level,
          infoWard: req.infoWard,
          linkedDoor: req.linkedDoor,
          linkedCogitator: req.linkedCogitator
        });
        dismissHackRequest(req.requestId);
        this._tab = "designer";
        this.render(false);
      });
    });

    root.querySelectorAll("[data-hkreq-dismiss]").forEach(btn => {
      btn.addEventListener("click", () => {
        dismissHackRequest(btn.dataset.hkreqDismiss);
        this.render(false);
      });
    });

    // ── Персональные карточки игроков ──
    root.querySelectorAll("[data-hkhub-focus-user]").forEach(card => {
      card.addEventListener("click", (ev) => {
        if (ev.target.closest("select, button")) return;
        this._focusedUserId = card.dataset.hkhubFocusUser;
        this.render(false);
      });
    });

    root.querySelectorAll("[data-hkhub-user-actor]").forEach(sel => {
      sel.addEventListener("change", () => {
        this._userActorMap.set(sel.dataset.hkhubUserActor, String(sel.value || ""));
      });
    });

    root.querySelectorAll("[data-hkhub-push-one]").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.stopPropagation();
        const uid = btn.dataset.hkhubPushOne;
        const u = game.users?.get?.(uid);
        const res = await sendHackChallengeToPlayer(uid, this._buildNodePayload(uid));
        if (res.ok) {
          ui.notifications?.info(`Мини-игра «${this._gm.targetTitle}» выдана лично игроку ${u?.name || ""}!`);
          this.render(false);
        }
      });
    });

    // ── Основные поля узла ──
    root.querySelector("[data-hkhub-unlink]")?.addEventListener("click", () => {
      this._gm.linkedDoor = null;
      this._gm.linkedCogitator = null;
      this._gm.linkedLabel = "";
      this.render(false);
    });
    root.querySelector("[data-hkhub-gm-title]")?.addEventListener("input", (ev) => { this._gm.targetTitle = String(ev.currentTarget.value || ""); });
    root.querySelector("[data-hkhub-gm-tmode]")?.addEventListener("change", (ev) => {
      this._gm.timerMode = String(ev.currentTarget.value || "per_stage");
      this.render(false);
    });
    root.querySelector("[data-hkhub-gm-sharedsec]")?.addEventListener("input", (ev) => {
      this._gm.sharedTimeSec = Math.max(0, Math.min(900, Math.trunc(Number(ev.currentTarget.value) || 0)));
    });
    root.querySelector("[data-hkhub-gm-skillw]")?.addEventListener("change", (ev) => { this._gm.skillWeight = String(ev.currentTarget.value || "normal"); });
    root.querySelector("[data-hkhub-gm-vis]")?.addEventListener("change", (ev) => { this._gm.chatVisibility = String(ev.currentTarget.value || "public"); });
    root.querySelector("[data-hkhub-gm-ward]")?.addEventListener("input", (ev) => { this._gm.infoWard = Math.max(0, Math.min(6, Math.trunc(Number(ev.currentTarget.value) || 0))); });
    root.querySelector("[data-hkhub-gm-mod]")?.addEventListener("input", (ev) => { this._gm.extraMod = Math.max(-40, Math.min(40, Math.trunc(Number(ev.currentTarget.value) || 0))); });
    root.querySelector("[data-hkhub-gm-note]")?.addEventListener("input", (ev) => { this._gm.gmNote = String(ev.currentTarget.value || ""); });
    root.querySelector("[data-hkhub-gm-dice]")?.addEventListener("change", (ev) => { this._gm.allowDiceFallback = Boolean(ev.currentTarget.checked); });
    root.querySelector("[data-hkhub-gm-switch]")?.addEventListener("change", (ev) => { this._gm.allowSwitch = Boolean(ev.currentTarget.checked); });

    // ── Цепочка этапов (1–5) ──
    root.querySelectorAll("[data-hkst-sel]").forEach(btn => {
      btn.addEventListener("click", () => {
        this._activeStageIdx = Number(btn.dataset.hkstSel) || 0;
        this.render(false);
      });
    });

    root.querySelector("[data-hkst-add]")?.addEventListener("click", () => {
      if (this._gm.stages.length >= 5) return;
      const prev = this._activeStage();
      this._gm.stages.push(makeStage("auto", prev.level));
      this._activeStageIdx = this._gm.stages.length - 1;
      this.render(false);
    });

    root.querySelector("[data-hkst-del]")?.addEventListener("click", () => {
      if (this._gm.stages.length <= 1) return;
      this._gm.stages.splice(this._activeStageIdx, 1);
      this._activeStageIdx = Math.max(0, this._activeStageIdx - 1);
      this.render(false);
    });

    const st = this._activeStage();
    root.querySelector("[data-hkst-game]")?.addEventListener("change", (ev) => {
      st.gameKey = String(ev.currentTarget.value || "auto");
      this.render(false);
    });
    root.querySelector("[data-hkst-label]")?.addEventListener("input", (ev) => {
      st.label = String(ev.currentTarget.value || "");
    });
    root.querySelector("[data-hkst-level]")?.addEventListener("input", (ev) => {
      st.level = Math.max(1, Math.min(10, Math.trunc(Number(ev.currentTarget.value) || 5)));
      const tMeta = HACK_DIFFICULTY_TIERS[hackLevelToTier(st.level) - 1] || HACK_DIFFICULTY_TIERS[2];
      const lbl = root.querySelector("[data-hkst-lvl-lbl]");
      if (lbl) { lbl.textContent = `${tMeta.label} · Ур. ${st.level}/10`; lbl.style.color = tMeta.color; }
      const dsc = root.querySelector("[data-hkst-lvl-desc]");
      if (dsc) dsc.textContent = tMeta.desc;
      const activePillEm = root.querySelector(".hk-stage-pill.is-active em");
      if (activePillEm) activePillEm.textContent = `Ур.${st.level}`;
    });

    // ── Тонкая настройка этапа и кастомный контент ──
    const tuneBox = root.querySelector(".hk-tune-box");
    tuneBox?.addEventListener("toggle", () => { this._tuneOpen = Boolean(tuneBox.open); });
    root.querySelectorAll("[data-tune]").forEach(inp => {
      const key = inp.dataset.tune;
      const sync = () => {
        if (inp.type === "number") {
          st.custom[key] = inp.value === "" ? "" : (Number.isFinite(Number(inp.value)) ? Number(inp.value) : 0);
        } else {
          st.custom[key] = String(inp.value ?? "");
        }
      };
      inp.addEventListener("input", sync);
      inp.addEventListener("change", sync);
    });
    root.querySelectorAll("[data-tune-cb]").forEach(cb => {
      cb.addEventListener("change", () => {
        st.custom[cb.dataset.tuneCb] = Boolean(cb.checked);
      });
    });
    root.querySelector("[data-hkhub-tune-reset]")?.addEventListener("click", () => {
      st.custom = defaultStageCustom();
      this.render(false);
    });

    // ── Последствия ──
    const consBox = root.querySelector(".hk-cons-box");
    consBox?.addEventListener("toggle", () => { this._consOpen = Boolean(consBox.open); });
    root.querySelector("[data-hkhub-win-clue]")?.addEventListener("input", (ev) => { this._gm.winClue = String(ev.currentTarget.value || ""); });
    root.querySelector("[data-hkhub-fail-alert]")?.addEventListener("input", (ev) => { this._gm.failAlert = String(ev.currentTarget.value || ""); });
    root.querySelector("[data-hkhub-win-journal]")?.addEventListener("change", (ev) => { this._gm.consequences.winJournalId = String(ev.currentTarget.value || ""); });
    root.querySelector("[data-hkhub-win-macro]")?.addEventListener("change", (ev) => { this._gm.consequences.winMacroId = String(ev.currentTarget.value || ""); });
    root.querySelector("[data-hkhub-fail-macro]")?.addEventListener("change", (ev) => { this._gm.consequences.failMacroId = String(ev.currentTarget.value || ""); });
    root.querySelector("[data-hkhub-fail-fatigue]")?.addEventListener("change", (ev) => { this._gm.consequences.failFatigue = Boolean(ev.currentTarget.checked); });

    // ── Нижняя панель действий конструктора ──
    root.querySelector("[data-hkhub-gm-test]")?.addEventListener("click", () => {
      const p = this._buildNodePayload(this._focusedUserId);
      const testActor = p.actorId ? game.actors?.get?.(p.actorId) : resolveOperatorActor(this._explicitActor);
      openHackMinigame({
        ...p,
        actor: testActor,
        practice: true,
        allowSwitch: true,
        context: p.gameKey === "lockpick" ? "door_mech" : "cogitator"
      });
    });

    root.querySelector("[data-hkhub-preset-save]")?.addEventListener("click", async () => {
      const p = this._buildNodePayload();
      const name = p.targetTitle.slice(0, 48);
      const list = readCustomPresets();
      const gMeta = HACK_GAME_MAP[p.stages[0]?.gameKey];
      list.push({
        id: `usr_${Date.now()}`,
        name,
        targetTitle: p.targetTitle,
        icon: gMeta?.icon || "fa-star",
        gameKey: p.gameKey,
        level: p.level,
        stages: p.stages,
        infoWard: p.infoWard,
        extraMod: p.extraMod,
        timerMode: p.timerMode,
        sharedTimeSec: p.sharedTimeSec,
        skillWeight: p.skillWeight,
        gmNote: p.gmNote,
        winClue: p.winClue,
        failAlert: p.failAlert,
        chatVisibility: p.chatVisibility,
        allowDiceFallback: p.allowDiceFallback,
        allowSwitch: p.allowSwitch,
        consequences: p.consequences
      });
      await game.settings.set(NS, "hackPresets", list.slice(-24));
      ui.notifications?.info(`Узел «${name}» сохранён в библиотеку мира.`);
      this.render(false);
    });

    root.querySelector("[data-hkhub-gm-send]")?.addEventListener("click", async () => {
      const uid = this._focusedUserId;
      const u = uid ? game.users?.get?.(uid) : null;
      if (!u || u.isGM) {
        ui.notifications?.warn("Выберите игрока в списке выше.");
        return;
      }
      const res = await sendHackChallengeToPlayer(uid, this._buildNodePayload(uid));
      if (res.ok) {
        ui.notifications?.info(`Узел «${this._gm.targetTitle}» выдан лично игроку ${u.name}!`);
        this._tab = "live";
        this.render(false);
      }
    });

    // ── Вкладка 2: Библиотека, двери, когитаторы, 7 механик ──
    const findPreset = (id) => [...HACK_BUILTIN_PRESETS, ...readCustomPresets()].find(x => x.id === id);

    root.querySelectorAll("[data-hkhub-preset-apply]").forEach(btn => {
      btn.addEventListener("click", () => {
        const p = findPreset(btn.dataset.hkhubPresetApply);
        if (!p) return;
        this.applyPrefill({ ...p, targetTitle: p.targetTitle || p.name });
        this._tab = "designer";
        this.render(false);
      });
    });

    root.querySelectorAll("[data-hkhub-preset-test]").forEach(btn => {
      btn.addEventListener("click", () => {
        const p = findPreset(btn.dataset.hkhubPresetTest);
        if (!p) return;
        openHackMinigame({
          actor: resolveOperatorActor(this._explicitActor),
          targetTitle: p.targetTitle || p.name,
          stages: p.stages,
          gameKey: p.gameKey || "auto",
          level: p.level ?? 5,
          infoWard: p.infoWard ?? 0,
          extraMod: p.extraMod ?? 0,
          timerMode: p.timerMode || "per_stage",
          sharedTimeSec: p.sharedTimeSec ?? 0,
          skillWeight: p.skillWeight || "normal",
          custom: p.custom || null,
          practice: true,
          allowSwitch: true
        });
      });
    });

    root.querySelectorAll("[data-hkhub-preset-del]").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.stopPropagation();
        const id = btn.dataset.hkhubPresetDel;
        await game.settings.set(NS, "hackPresets", readCustomPresets().filter(p => p.id !== id));
        this.render(false);
      });
    });

    root.querySelectorAll("[data-hkhub-door-self]").forEach(cb => {
      cb.addEventListener("change", async () => {
        const wall = canvas?.scene?.walls?.get?.(cb.dataset.hkhubDoorSelf);
        if (wall) await wall.setFlag(NS, "hackPlayerSelf", Boolean(cb.checked));
      });
    });

    root.querySelectorAll("[data-hkhub-door-pan]").forEach(btn => {
      btn.addEventListener("click", () => {
        const wall = canvas?.scene?.walls?.get?.(btn.dataset.hkhubDoorPan);
        if (!wall?.c || !canvas?.animatePan) return;
        const [x1, y1, x2, y2] = wall.c;
        canvas.animatePan({ x: (x1 + x2) / 2, y: (y1 + y2) / 2, duration: 350 });
      });
    });

    root.querySelectorAll("[data-hkhub-door-send]").forEach(btn => {
      btn.addEventListener("click", () => {
        const d = listLockedDoorsOnScene(canvas?.scene).find(x => x.id === btn.dataset.hkhubDoorSend);
        if (!d || !canvas?.scene) return;
        this.applyPrefill({
          targetTitle: d.name,
          gameKey: d.gameKey,
          level: d.level,
          infoWard: d.infoWard,
          linkedDoor: { sceneId: canvas.scene.id, wallId: d.id, label: `Дверь «${d.name}»` }
        });
        this._tab = "designer";
        this.render(false);
      });
    });

    root.querySelectorAll("[data-hkhub-cog-self]").forEach(cb => {
      cb.addEventListener("change", async () => {
        const j = game.journal?.get?.(cb.dataset.hkhubCogSelf);
        if (j) await j.update({ [`flags.${NS}.cogitator.allowPlayerSelfHack`]: Boolean(cb.checked) });
      });
    });

    root.querySelectorAll("[data-hkhub-cog-open]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const mod = await import("../cogitator.mjs");
        mod.openCogitator(btn.dataset.hkhubCogOpen);
      });
    });

    root.querySelectorAll("[data-hkhub-cog-send]").forEach(btn => {
      btn.addEventListener("click", () => {
        const c = listAccessibleCogitators().find(x => x.id === btn.dataset.hkhubCogSend);
        if (!c) return;
        this.applyPrefill({
          targetTitle: c.title,
          security: c.security,
          infoWard: c.infoWard,
          gameKey: c.hackGame !== "dice" ? c.hackGame : "auto",
          linkedCogitator: { journalId: c.id, pageId: c.startPage, label: `Когитатор «${c.title}»` }
        });
        this._tab = "designer";
        this.render(false);
      });
    });

    root.querySelectorAll("[data-hkhub-launch-game]").forEach(btn => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.hkhubLaunchGame;
        const gMeta = HACK_GAME_MAP[key];
        openHackMinigame({
          actor: resolveOperatorActor(this._explicitActor),
          targetTitle: gMeta ? gMeta.label : "Взлом",
          gameKey: key,
          level: 5,
          practice: true,
          allowSwitch: true,
          context: key === "lockpick" ? "door_mech" : "cogitator"
        });
      });
    });

    root.querySelectorAll("[data-hkhub-cat-send]").forEach(btn => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.hkhubCatSend;
        const gMeta = HACK_GAME_MAP[key];
        this.applyPrefill({ targetTitle: gMeta ? gMeta.label : "Защищённый узел", gameKey: key });
        this._tab = "designer";
        this.render(false);
      });
    });

    // ── Вкладка 3: Живой пульт ГМа ──
    root.querySelectorAll("[data-hklive-cmd]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const cmd = btn.dataset.hkliveCmd;
        const id = btn.dataset.hkliveId;
        const amt = Number(btn.dataset.hkliveAmt) || 0;
        const ok = await sendLiveDirective(id, cmd, amt);
        if (ok) {
          const labels = { add_time: `+${amt} с`, add_hint: `+${amt} подск.`, force_win: "успех засчитан", recall: "вызов отозван" };
          ui.notifications?.info(`Команда игроку: ${labels[cmd] || cmd}.`);
          this.render(false);
        }
      });
    });

    root.querySelectorAll("[data-hklive-resend]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const rec = listGmChallenges().find(x => x.challengeId === btn.dataset.hkliveResend);
        if (!rec) return;
        const res = await sendHackChallengeToPlayer(rec.userId, { ...rec.payload, consequences: rec.consequences });
        if (res.ok) {
          ui.notifications?.info(`Новый сеанс «${rec.targetTitle}» выдан игроку ${rec.userName}.`);
          this.render(false);
        }
      });
    });
  }

  async close(options) {
    if (this._onTrackerHook) {
      Hooks.off("warhammerDbc.hackTrackerUpdated", this._onTrackerHook);
      this._onTrackerHook = null;
    }
    if (_hubInstance === this) _hubInstance = null;
    return super.close(options);
  }
}

export function openHackHub(opts = {}) {
  if (!game.user?.isGM) {
    ui.notifications?.warn("Конструктор мини-игр взлома доступен только ГМу.");
    return null;
  }
  if (_hubInstance?.rendered) {
    if (opts.actor) _hubInstance._explicitActor = opts.actor;
    if (opts.tab) _hubInstance._tab = normalizeTab(opts.tab);
    if (opts.targetUserId) _hubInstance._focusedUserId = opts.targetUserId;
    if (opts.prefill) _hubInstance.applyPrefill(opts.prefill);
    _hubInstance.render(false);
    _hubInstance.bringToFront?.();
    return _hubInstance;
  }
  _hubInstance = new HackHubApp(opts);
  _hubInstance.render(true);
  return _hubInstance;
}
