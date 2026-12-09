// module/ui/cogitator-audio.mjs
// ═══════════════════════════════════════════════════════════════════════════
//  ЗВУКОВОЙ ДВИЖОК КОГИТАТОРА И НАСТРОЙКИ АНИМАЦИЙ (Foundry VTT v13 / v14)
//   • Единый API: play(cue, { volumeScale, pitchJitter }) / playCue(cue, opts)
//   • Чистый Web Audio API синтез (реле, тумблеры, ауспик, кузница, вокс-лента,
//     сдержанные сигналы тревоги) + возможность подложить .ogg/.wav буферы
//   • Антиспам: кулдаун на cue (80–350ms), maxConcurrent = 4, учет системного
//     core.globalInterfaceVolume и prefers-reduced-motion: reduce
//   • Безопасен для Node-тестов (все обращения к DOM / AudioContext защищены).
// ═══════════════════════════════════════════════════════════════════════════

import {
  SAFE_LOOKAHEAD_SEC,
  MIN_ATTACK_SEC,
  MIN_BURST_DUR_SEC,
  createDeterministicNoiseData,
  getDeterministicNoiseOffset,
  isAudioContextReady,
  getSharedAudioContext,
  wireAudioContextUnlock
} from "./audio-dsp.mjs";

const NS = "warhammer-dbc";
const MAX_CONCURRENT = 4;

export const MOTION_MODES = {
  full:   "Полные (плавные переходы)",
  subtle: "Мягкие (только затухание)",
  off:    "Отключены (мгновенно)"
};

/** Карта сигналов когитатора: шина громкости, кулдаун (мс) и примерная длительность. */
export const COGITATOR_CUES = Object.freeze({
  "channel-switch": { bus: "ui",        cooldown: 90,  dur: 0.09 },
  "step-select":    { bus: "ui",        cooldown: 80,  dur: 0.08 },
  "step-confirm":   { bus: "ui",        cooldown: 110, dur: 0.19 },
  "map-ping":       { bus: "mapCraft",  cooldown: 130, dur: 0.22 },
  "map-select":     { bus: "mapCraft",  cooldown: 95,  dur: 0.15 },
  "craft-slot":     { bus: "mapCraft",  cooldown: 90,  dur: 0.12 },
  "craft-run":      { bus: "mapCraft",  cooldown: 220, dur: 0.34 },
  "craft-complete": { bus: "mapCraft",  cooldown: 260, dur: 0.42 },
  "roll-dispatch":  { bus: "alertChat", cooldown: 120, dur: 0.16 },
  "chat-card":      { bus: "alertChat", cooldown: 180, dur: 0.14 },
  "alert-warn":     { bus: "alertChat", cooldown: 260, dur: 0.28 },
  "alert-critical": { bus: "alertChat", cooldown: 360, dur: 0.42 }
});

/** Выравнивание воспринимаемой громкости всех 12 сигналов к общему уровню с sfx.mjs. */
export const CUE_LEVEL_TRIM = Object.freeze({
  "channel-switch": 1.15,
  "step-select":    1.35,
  "step-confirm":   1.25,
  "map-ping":       1.32,
  "map-select":     1.38,
  "craft-slot":     1.12,
  "craft-run":      1.75,
  "craft-complete": 1.25,
  "roll-dispatch":  1.65,
  "chat-card":      1.95,
  "alert-warn":     1.42,
  "alert-critical": 1.28
});

let _ctx = null;
let _masterOut = null;
let _noiseBuf = null;
let _noiseSlot = 0;
let _activeVoices = 0;
let _lastGlobalTs = -Infinity;
const _lastCueTs = new Map();
const _customBuffers = new Map();
let _wired = false;
let _readyAt = 0;
const _freshMessages = new Set();

function readSetting(key, fallback) {
  try {
    if (globalThis.game?.settings?.settings?.has?.(`${NS}.${key}`)) {
      return game.settings.get(NS, key);
    }
  } catch { /* ignore */ }
  try {
    const raw = globalThis.localStorage?.getItem(`${NS}.${key}`);
    if (raw != null) return JSON.parse(raw);
  } catch { /* ignore */ }
  return fallback;
}

function readFoundryInterfaceVolume() {
  try {
    const v = globalThis.game?.settings?.get?.("core", "globalInterfaceVolume");
    if (typeof v === "number" && Number.isFinite(v)) return Math.max(0, Math.min(1, v));
  } catch { /* core setting may be absent in some builds or Node */ }
  return 1;
}

export function isCogAudioEnabled() {
  return Boolean(readSetting("cogAudioEnabled", true));
}

export function effectiveCueGain(bus = "ui", volumeScale = 1) {
  if (!isCogAudioEnabled()) return 0;
  const masterPct = Number(readSetting("cogAudioMaster", 50));
  if (!Number.isFinite(masterPct) || masterPct <= 0) return 0;
  const busKey = bus === "mapCraft" ? "cogAudioVolMapCraft"
    : bus === "alertChat" ? "cogAudioVolAlertChat"
    : "cogAudioVolUi";
  const busPct = Number(readSetting(busKey, 100));
  if (!Number.isFinite(busPct) || busPct <= 0) return 0;
  const foundryVol = readFoundryInterfaceVolume();
  const scale = Math.max(0, Math.min(2, Number(volumeScale) || 0));
  return Math.max(0, Math.min(1, (masterPct / 100) * (busPct / 100) * foundryVol * scale * 0.42));
}

export function applyMotionMode(mode = readSetting("cogMotionMode", "full")) {
  const reduced = Boolean(globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);
  const validMode = MOTION_MODES[mode] ? mode : "full";
  let m = validMode;
  if (reduced && m === "full") m = "subtle";
  try { globalThis.localStorage?.setItem(`${NS}.cogMotionMode`, JSON.stringify(validMode)); } catch { /* ignore */ }
  const root = globalThis.document?.documentElement;
  if (!root) return m;
  for (const c of [...root.classList]) if (c.startsWith("wh-motion-")) root.classList.remove(c);
  root.classList.add(`wh-motion-${m}`);
  root.dataset.whMotion = m;
  return m;
}

export function registerCogitatorAudioSettings() {
  if (!globalThis.game?.settings) return;
  const reg = (key, data) => {
    try { game.settings.register(NS, key, data); } catch { /* already registered */ }
  };
  reg("cogAudioEnabled", {
    name: "Звуки терминала когитатора",
    hint: "Включить тактильные щелчки реле, переключение каналов, сигналы карты, крафта и телеметрии чата.",
    scope: "client", config: true, type: Boolean, default: true
  });
  reg("cogAudioMaster", {
    name: "Когитатор: общая громкость (%)",
    hint: "Единая мастер-громкость всех звуков интерфейса и когитатора (синхронизирована с «Звуки интерфейса» в меню темы). 0 — без звука.",
    scope: "client", config: true, type: Number, range: { min: 0, max: 100, step: 5 }, default: 50,
    onChange: v => {
      if (globalThis.__whSyncingAudioVol || !globalThis.game?.settings?.settings?.has?.(`${NS}.uiSfx`)) return;
      const target = Math.max(0, Math.min(1, Math.round(Number(v) || 0) / 100));
      try {
        if (Math.abs((Number(game.settings.get(NS, "uiSfx")) || 0) - target) > 0.005) {
          globalThis.__whSyncingAudioVol = true;
          Promise.resolve(game.settings.set(NS, "uiSfx", target))
            .catch(err => console.warn("warhammer-dbc | cogAudioMaster -> uiSfx sync:", err))
            .finally(() => { globalThis.__whSyncingAudioVol = false; });
        }
      } catch { globalThis.__whSyncingAudioVol = false; }
    }
  });
  reg("cogAudioVolUi", {
    name: "Когитатор: громкость интерфейса и каналов (%)",
    hint: "Громкость переключения вкладок, шагов Мастера и тумблеров.",
    scope: "client", config: true, type: Number, range: { min: 0, max: 100, step: 5 }, default: 100
  });
  reg("cogAudioVolMapCraft", {
    name: "Когитатор: громкость карты сектора и крафта (%)",
    hint: "Громкость пингов карты, переключения сцен в Нексусе и операций кузницы/крафта.",
    scope: "client", config: true, type: Number, range: { min: 0, max: 100, step: 5 }, default: 100
  });
  reg("cogAudioVolAlertChat", {
    name: "Когитатор: громкость чата и тревог (%)",
    hint: "Громкость новых карточек бросков в чате и предупреждений о критическом состоянии.",
    scope: "client", config: true, type: Number, range: { min: 0, max: 100, step: 5 }, default: 100
  });
  reg("cogMotionMode", {
    name: "Плавные переходы когитатора (вкладки, чат, карты)",
    hint: "Полные — мягкие переходы (140–240мс); Мягкие — только затухание без сдвигов; Отключены — мгновенно. Уважает prefers-reduced-motion и режим экономии.",
    scope: "client", config: true, type: String, default: "full",
    choices: MOTION_MODES,
    onChange: v => applyMotionMode(v)
  });
  applyMotionMode();
}

function ensureAudioContext() {
  const shared = getSharedAudioContext();
  if (!shared) return null;
  if (_ctx !== shared) {
    _ctx = shared;
    if (typeof _ctx.createDynamicsCompressor === "function") {
      // Предохранительный лимитер (-6 dB): одиночные сигналы проходят линейно,
      // ограничиваются только наложения нескольких голосов.
      const comp = _ctx.createDynamicsCompressor();
      comp.threshold.value = -6;
      comp.knee.value = 6;
      comp.ratio.value = 8;
      comp.attack.value = 0.002;
      comp.release.value = 0.06;
      comp.connect(_ctx.destination);
      _masterOut = comp;
    } else {
      _masterOut = _ctx.destination;
    }
    const noiseData = createDeterministicNoiseData("cogitator", 0.5, _ctx.sampleRate, 0xC0617A70);
    _noiseBuf = _ctx.createBuffer(1, noiseData.length, _ctx.sampleRate);
    _noiseBuf.getChannelData(0).set(noiseData);
  }
  return _ctx;
}

/** Позволяет зарегистрировать готовый AudioBuffer (.ogg/.wav) для конкретного cue. */
export function registerAudioBuffer(cue, buffer) {
  if (COGITATOR_CUES[cue] && buffer) _customBuffers.set(cue, buffer);
}

function jitter(val, amount) {
  const a = Math.max(0, Math.min(0.15, Number(amount) || 0));
  return val * (1 + (Math.random() * 2 - 1) * a);
}

function tone(a, t0, { type = "triangle", f0 = 320, f1 = null, dur = 0.08, gain = 0.2, lp = 1800, hp = 60 }) {
  const osc = a.createOscillator();
  const filt = a.createBiquadFilter();
  const hpF = a.createBiquadFilter();
  const env = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(f0, t0);
  if (f1 != null && f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(25, f1), t0 + dur);
  filt.type = "lowpass";
  filt.frequency.setValueAtTime(lp, t0);
  hpF.type = "highpass";
  hpF.frequency.setValueAtTime(hp, t0);
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.linearRampToValueAtTime(Math.max(0.0002, gain), t0 + Math.max(MIN_ATTACK_SEC, Math.min(0.008, dur * 0.25)));
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(hpF);
  hpF.connect(filt);
  filt.connect(env);
  env.connect(_masterOut || a.destination);
  osc.onended = () => {
    try { osc.disconnect(); hpF.disconnect(); filt.disconnect(); env.disconnect(); } catch { /* ignore */ }
  };
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function clickNoise(a, t0, { dur = 0.025, bp = 1100, q = 1.8, gain = 0.25 }) {
  if (!_noiseBuf) return;
  const safeDur = Math.max(MIN_BURST_DUR_SEC, dur);
  const src = a.createBufferSource();
  src.buffer = _noiseBuf;
  src.loop = true;
  const filt = a.createBiquadFilter();
  filt.type = "bandpass";
  filt.frequency.setValueAtTime(bp, t0);
  filt.Q.setValueAtTime(q, t0);
  const env = a.createGain();
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.linearRampToValueAtTime(Math.max(0.0002, gain), t0 + MIN_ATTACK_SEC);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + safeDur);
  src.connect(filt);
  filt.connect(env);
  env.connect(_masterOut || a.destination);
  src.onended = () => {
    try { src.disconnect(); filt.disconnect(); env.disconnect(); } catch { /* ignore */ }
  };
  const off = getDeterministicNoiseOffset(_noiseBuf.duration, safeDur, _noiseSlot++);
  src.start(t0, off, safeDur + 0.02);
}

function synthCue(a, cue, baseGain, jit) {
  const g = baseGain * (CUE_LEVEL_TRIM[cue] ?? 1);
  const t = a.currentTime + SAFE_LOOKAHEAD_SEC;
  const j = f => jitter(f, Math.min(0.025, Number(jit) || 0));
  switch (cue) {
    case "channel-switch":
      clickNoise(a, t, { dur: 0.026, bp: j(980), q: 2.2, gain: g * 0.72 });
      tone(a, t, { type: "triangle", f0: j(210), f1: j(118), dur: 0.06, gain: g * 0.55, lp: 900 });
      tone(a, t + 0.018, { type: "sine", f0: j(620), f1: j(480), dur: 0.045, gain: g * 0.24, lp: 1600 });
      break;
    case "step-select":
      clickNoise(a, t, { dur: 0.018, bp: j(1450), q: 2.6, gain: g * 0.6 });
      tone(a, t, { type: "triangle", f0: j(340), f1: j(260), dur: 0.045, gain: g * 0.38, lp: 1400 });
      break;
    case "step-confirm":
      clickNoise(a, t, { dur: 0.022, bp: j(1150), q: 2.0, gain: g * 0.65 });
      tone(a, t, { type: "triangle", f0: j(330), f1: j(330), dur: 0.075, gain: g * 0.36, lp: 1500 });
      tone(a, t + 0.06, { type: "sine", f0: j(495), f1: j(492), dur: 0.13, gain: g * 0.34, lp: 1700 });
      break;
    case "map-ping":
      tone(a, t, { type: "sine", f0: j(780), f1: j(740), dur: 0.19, gain: g * 0.26, lp: 1800 });
      tone(a, t, { type: "triangle", f0: j(390), f1: j(380), dur: 0.16, gain: g * 0.18, lp: 1100 });
      break;
    case "map-select":
      clickNoise(a, t, { dur: 0.02, bp: j(1250), q: 2.4, gain: g * 0.55 });
      tone(a, t, { type: "sine", f0: j(520), f1: j(680), dur: 0.11, gain: g * 0.32, lp: 1800 });
      break;
    case "craft-slot":
      clickNoise(a, t, { dur: 0.032, bp: j(820), q: 1.9, gain: g * 0.8 });
      tone(a, t, { type: "triangle", f0: j(165), f1: j(95), dur: 0.085, gain: g * 0.55, lp: 720 });
      break;
    case "craft-run":
      clickNoise(a, t, { dur: 0.03, bp: j(900), q: 1.8, gain: g * 0.6 });
      tone(a, t + 0.02, { type: "sawtooth", f0: j(130), f1: j(260), dur: 0.26, gain: g * 0.24, lp: 680 });
      tone(a, t + 0.12, { type: "triangle", f0: j(260), f1: j(390), dur: 0.18, gain: g * 0.22, lp: 1100 });
      break;
    case "craft-complete":
      clickNoise(a, t, { dur: 0.024, bp: j(1080), q: 2.0, gain: g * 0.5 });
      tone(a, t, { type: "triangle", f0: j(294), dur: 0.18, gain: g * 0.32, lp: 1400 });
      tone(a, t + 0.075, { type: "sine", f0: j(440), dur: 0.24, gain: g * 0.32, lp: 1700 });
      tone(a, t + 0.15, { type: "sine", f0: j(587), dur: 0.26, gain: g * 0.26, lp: 1900 });
      break;
    case "roll-dispatch":
      clickNoise(a, t, { dur: 0.016, bp: j(1500), q: 2.5, gain: g * 0.52 });
      clickNoise(a, t + 0.042, { dur: 0.018, bp: j(1220), q: 2.3, gain: g * 0.45 });
      tone(a, t + 0.02, { type: "triangle", f0: j(280), f1: j(420), dur: 0.09, gain: g * 0.28, lp: 1400 });
      break;
    case "chat-card":
      clickNoise(a, t, { dur: 0.022, bp: j(1680), q: 2.2, gain: g * 0.38 });
      tone(a, t + 0.015, { type: "sine", f0: j(540), f1: j(480), dur: 0.085, gain: g * 0.18, lp: 1400 });
      break;
    case "alert-warn":
      tone(a, t, { type: "triangle", f0: j(370), f1: j(355), dur: 0.10, gain: g * 0.34, lp: 960 });
      tone(a, t + 0.12, { type: "triangle", f0: j(305), f1: j(290), dur: 0.13, gain: g * 0.32, lp: 880 });
      break;
    case "alert-critical":
      tone(a, t, { type: "sawtooth", f0: j(245), f1: j(210), dur: 0.14, gain: g * 0.32, lp: 620 });
      tone(a, t + 0.17, { type: "sawtooth", f0: j(196), f1: j(172), dur: 0.19, gain: g * 0.36, lp: 560 });
      break;
  }
}

/**
 * Проиграть сигнал когитатора с защитой от спама и лимитом голосов.
 * @returns {boolean} true, если сигнал запущен
 */
export function play(cue, { volumeScale = 1, pitchJitter = 0.04 } = {}) {
  const meta = COGITATOR_CUES[cue];
  if (!meta) return false;
  const gain = effectiveCueGain(meta.bus, volumeScale);
  if (gain <= 0.0001) return false;

  const now = globalThis.performance?.now?.() ?? Date.now();
  if (now - _lastGlobalTs < 24) return false;
  const prev = _lastCueTs.get(cue) ?? -Infinity;
  if (now - prev < meta.cooldown) return false;
  if (_activeVoices >= MAX_CONCURRENT) return false;

  const a = ensureAudioContext();
  if (!a || !isAudioContextReady(a)) return false;

  const customBuf = _customBuffers.get(cue);
  const voiceDurSec = (customBuf && Number.isFinite(customBuf.duration) && customBuf.duration > 0)
    ? customBuf.duration
    : meta.dur;
  let voiceReleased = false;
  const releaseVoice = () => {
    if (voiceReleased) return;
    voiceReleased = true;
    _activeVoices = Math.max(0, _activeVoices - 1);
  };

  try {
    if (customBuf) {
      const src = a.createBufferSource();
      src.buffer = customBuf;
      const rate = jitter(1, pitchJitter);
      src.playbackRate.value = rate;
      const env = a.createGain();
      env.gain.value = gain;
      src.connect(env);
      env.connect(_masterOut || a.destination);
      src.onended = () => {
        try { src.disconnect(); env.disconnect(); } catch { /* ignore */ }
        releaseVoice();
      };
      src.start();
    } else {
      synthCue(a, cue, gain, pitchJitter);
    }
    _lastGlobalTs = now;
    _lastCueTs.set(cue, now);
    globalThis.__whCogAudioTs = now;
    _activeVoices++;
    setTimeout(releaseVoice, Math.ceil(voiceDurSec * 1000) + 60);
    return true;
  } catch (err) {
    console.debug("warhammer-dbc | cogitator-audio play:", err);
    return false;
  }
}

export const playCue = (cueName, options = {}) => play(cueName, options);

/** Аккуратно навешивает одноразовую анимацию появления без залипающих классов. */
export function triggerTransientClass(el, cls, timeoutMs = 320) {
  if (!el?.classList) return;
  if (globalThis.document?.documentElement?.dataset?.whMotion === "off") return;
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
  let done = false;
  const clean = () => {
    if (done) return;
    done = true;
    el.classList.remove(cls);
  };
  el.addEventListener("animationend", clean, { once: true });
  setTimeout(clean, timeoutMs);
}

/** Сброс внутренних кулдаунов (для юнит-тестов). */
export function _resetAudioStateForTests() {
  _lastGlobalTs = -Infinity;
  _lastCueTs.clear();
  _activeVoices = 0;
}

/**
 * Определяет, какой контекстный сигнал когитатора соответствует DOM-элементу клика.
 * Используется и самим cogitator-audio.mjs, и themes.mjs (чтобы исключить двойной клик).
 * @param {Element|null} target
 * @returns {string|null}
 */
export function resolveCogitatorClickCue(target) {
  if (!target || typeof target.closest !== "function") return null;
  if (target.closest("#board, .editor-content, [contenteditable], [data-no-click-sfx]")) return null;
  if (target.closest(".sheet-tabs .item, .cbx-subtab, .bcx-subtab, .whc-mode-btn, .sx-tabs a, #sidebar-tabs .ui-control, .whs-nav-btn")) {
    return "channel-switch";
  }
  if (target.closest(".wh-cgn .cgt-tarot-card, .wh-cgn .cg-btn.pri, .wh-cgn [data-act='create']")) {
    return "step-confirm";
  }
  if (target.closest(".wh-cgn .cg-step, .wh-cgn .cg-card, .wh-cgn .cg-sub, .wh-cgn .cg-align, .wh-cgn .cg-virtue, .wh-cgn .cg-apt-card")) {
    return "step-select";
  }
  if (target.closest("#wh-sector .sx-sys, #wh-sector [data-id], .ssx-orb, .wh-nx-card, .wh-nx-go, .wh-nx-tools button")) {
    return "map-select";
  }
  if (target.closest(".wh-cwx .cwx-finish, .wh-cwx [data-act='finish'], .wh-cwx [data-act='complete']")) {
    return "craft-complete";
  }
  if (target.closest(".wh-cwx .cwx-roll, .wh-cwx [data-act='shift'], .wh-cwx [data-act='roll'], .wh-cwx .cwx-new button")) {
    return "craft-run";
  }
  if (target.closest(".wh-cwx .cwx-pcard, .wh-cwx .cwx-modes button, .wh-cwx .cwx-groups button, .wh-cwx .cwx-cats button, .wh-cwx .cwx-kinds button")) {
    return "craft-slot";
  }
  if (target.closest(".char-roll, .skill-roll, .weapon-attack-roll, .cbx-dodge-btn, .cbx-parry-btn, .psy-manifest-btn, .tech-activate-btn, .whx-fire, .whx-rbtn, .wh-dodge-btn, .wh-parry-btn, .wh-apply-dmg-btn")) {
    return "roll-dispatch";
  }
  return null;
}

/**
 * Подключает делегированные триггеры UI и хуки чата Foundry (вызывается на ready).
 * Не меняет ни одной игровой формулы или обработчика листа.
 */
export function initCogitatorAudio() {
  if (_wired || !globalThis.document) return;
  _wired = true;
  _readyAt = Date.now();
  applyMotionMode();

  // Одноразовая синхронизация старых дефолтов громкости (65% / 90% -> единый уровень с uiSfx)
  try {
    const syncFlag = `${NS}.audioLevelSyncV1`;
    if (globalThis.localStorage?.getItem(syncFlag) !== "1" && globalThis.game?.settings?.settings?.has?.(`${NS}.uiSfx`)) {
      const uiVol = Math.max(0, Math.min(1, Number(game.settings.get(NS, "uiSfx")) || 0));
      const targetPct = Math.round(uiVol * 100);
      globalThis.__whSyncingAudioVol = true;
      const ops = [];
      if (Math.abs((Number(game.settings.get(NS, "cogAudioMaster")) || 0) - targetPct) >= 1) {
        ops.push(game.settings.set(NS, "cogAudioMaster", targetPct));
      }
      if (Number(game.settings.get(NS, "cogAudioVolAlertChat")) === 90) {
        ops.push(game.settings.set(NS, "cogAudioVolAlertChat", 100));
      }
      Promise.all(ops)
        .catch(err => console.warn("warhammer-dbc | audioLevelSyncV1:", err))
        .finally(() => {
          globalThis.__whSyncingAudioVol = false;
          try { globalThis.localStorage?.setItem(syncFlag, "1"); } catch { /* ignore */ }
        });
    }
  } catch { globalThis.__whSyncingAudioVol = false; }

  // Авто-смягчение при системной смене prefers-reduced-motion
  try {
    globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.addEventListener?.("change", () => applyMotionMode());
  } catch { /* ignore */ }

  // Разблокировка AudioContext на жесте пользователя (снимается только при state === "running")
  wireAudioContextUnlock(() => isCogAudioEnabled(), ensureAudioContext);

  // Один делегированный слушатель кликов по осмысленным элементам когитатора
  document.addEventListener("click", ev => {
    if (!ev.isTrusted || !isCogAudioEnabled()) return;
    const t = ev.target instanceof Element ? ev.target : null;
    const cue = resolveCogitatorClickCue(t);
    if (!cue) return;
    ev.__whAudioHandled = true;
    play(cue);
  }, { capture: true, passive: true });

  // События чата: проигрываем звук ТОЛЬКО для новых видимых пользователю сообщений
  if (globalThis.Hooks) {
    Hooks.on("createChatMessage", msg => {
      if (Date.now() - _readyAt < 1500) return;
      if (msg?.visible === false) return;
      if (msg?.blind && !globalThis.game?.user?.isGM) return;
      const uid = globalThis.game?.user?.id;
      const whisper = Array.isArray(msg?.whisper) ? msg.whisper : [];
      if (whisper.length > 0 && msg?.visible !== true && uid && msg?.author?.id !== uid && !whisper.includes(uid)) {
        return;
      }
      if (msg?.id) {
        _freshMessages.add(msg.id);
        setTimeout(() => _freshMessages.delete(msg.id), 4000);
      }
      const html = String(msg?.content || "");
      const isCrit = /psy-peril|roll-critical-fail|CRITICAL INTEGRITY|Опасность Варпа/i.test(html);
      const isWarn = /psy-phenomenon|roll-failure|Феномен Варпа/i.test(html);
      if (isCrit) play("alert-critical");
      else if (isWarn && msg?.author?.id === uid) play("alert-warn");
      else if (msg?.author?.id === uid || /wh-roll-result/i.test(html)) play("chat-card");
    });

    const onChatRender = (msg, element) => {
      if (!msg?.id || !_freshMessages.has(msg.id)) return;
      _freshMessages.delete(msg.id);
      const el = element instanceof HTMLElement ? element : element?.[0];
      if (el) triggerTransientClass(el, "wh-chat-enter", 300);
    };
    Hooks.on("renderChatMessageHTML", onChatRender);
  }

  // Публичный API для макросов и сторонних модулей
  if (globalThis.game) {
    game.warhammerDBC = foundry.utils.mergeObject(game.warhammerDBC || {}, {
      audio: { play, playCue, registerAudioBuffer, applyMotionMode, COGITATOR_CUES }
    });
  }
}

export const CogitatorAudio = Object.freeze({
  play,
  playCue,
  registerAudioBuffer,
  applyMotionMode,
  effectiveCueGain,
  resolveCogitatorClickCue,
  COGITATOR_CUES
});
