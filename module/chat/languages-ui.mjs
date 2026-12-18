// module/chat/languages-ui.mjs
// Интерфейс и жизненный цикл рунических языков в стиле Переводчика Номаи (Outer Wilds):
//   • Компактная полоса выбора языка в композере чата (Foundry v13/v14 ProseMirror + Popout)
//   • Перехват слэш-команд (/lang, /язык, /eldar, /drukhari, /necron, /binary, /chaos, /ork, /tau...)
//   • Карточка чата с процедурной SVG-спиралью, волновой анимацией расшифровки и звуком Web Audio
//   • 1-клик панель ГМа в карточке: «Раскрыть всем», «Имя языка», и персональные чипы всех игроков
//   • Опциональный строгий Zero-Leak режим с GM-хранилищем и выдачей через asGM()

import {
  LANGUAGES_CATALOG,
  LANGUAGE_GROUPS,
  LANGUAGE_BY_ID,
  CIPHER_TIERS,
  getLanguageScript
} from "./languages-catalog.mjs";
import {
  fnv1a,
  escLangHtml as escHtml,
  stripChatHtmlToPlain,
  transliterateToRunes,
  buildPartialTokens,
  encodeLangPayload,
  decodeLangPayload,
  evaluateActorLanguageAccess,
  listActorKnownLanguages,
  evaluateUserLanguageAccess,
  parseLanguageCommand,
  buildOuterWildsSvg
} from "./languages-engine.mjs";
import { playLanguageTranslatorFx } from "./languages-audio.mjs";
import { registerGMHandler, asGM } from "../apps/gm-console/sockets.mjs";
import { applyChatMode, chatMode } from "../helpers/utils.mjs";

const SYS = "warhammer-dbc";
const FLAG_KEY = "whLang";
const MAX_VAULT_ENTRIES = 200;

/** Текущий выбор композера на клиенте (сохраняется на сессию). */
const composerState = {
  langId: "",        // "" = Обычный (Низкий Готик)
  hideName: false,   // только ГМ: скрывать название языка от незнающих
  minRankBonus: 0    // только ГМ: 0 / 10 / 20
};

/** Отслеживание последнего уровня доступа на клиенте для живой волны при раскрытии ГМом. */
const _seenAccess = new Map();       // messageId -> "none" | "partial" | "full"
/** Клиентский кэш Zero-Leak расшифровок. */
const _vaultCache = new Map();       // messageId -> full plaintext
const _vaultPartialCache = new Map(); // messageId -> scrubbed partialTokens[]
/** Активные rAF-анимации расшифровки (для отмены при переключении). */
const _activeRaf = new WeakMap();    // HTMLElement -> rafId
/** Защита от двойной регистрации слушателей. */
let _initialized = false;
let _settingsRegistered = false;

function getSettingSafe(key, fallback) {
  try {
    const v = globalThis.game?.settings?.get?.(SYS, key);
    return v === undefined ? fallback : v;
  } catch {
    return fallback;
  }
}

function isReducedMotion() {
  try {
    if (globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) return true;
    const mode = getSettingSafe("animMode", "full");
    return mode === "off" || mode === "minimal";
  } catch {
    return false;
  }
}

/**
 * Собрать релевантных актёров пользователя для проверки навыка Лингвистики.
 */
export function getUserRelevantActors(user) {
  const g = globalThis.game;
  if (!user || !g) return [];
  const out = [];
  const seen = new Set();
  const push = (a) => {
    if (!a || !a.id || seen.has(a.id)) return;
    seen.add(a.id);
    out.push(a);
  };

  // 1. Контролируемые токены (только для текущего клиента)
  if (user.id === g.user?.id) {
    for (const tok of (globalThis.canvas?.tokens?.controlled ?? [])) {
      if (tok?.actor?.isOwner) push(tok.actor);
    }
  }
  // 2. Закреплённый персонаж игрока
  if (user.character) push(user.character);
  // 3. Персонажи типа character/daemon/demonPrince, которыми владеет игрок (если character не задан или их несколько)
  for (const a of (g.actors?.contents ?? [])) {
    if (!a || !["character", "daemon", "demonPrince"].includes(a.type)) continue;
    try {
      if (a.testUserPermission?.(user, "OWNER")) push(a);
    } catch { /* ignore */ }
  }
  return out;
}

/** Определить активного актёра для говорящего игрока (выбор доступных языков в композере). */
function getSpeakerActorForComposer() {
  const g = globalThis.game;
  const ctrl = (globalThis.canvas?.tokens?.controlled ?? []).find(t => t?.actor?.isOwner)?.actor;
  if (ctrl) return ctrl;
  if (g?.user?.character) return g.user.character;
  return (g?.actors?.contents ?? []).find(a => a.type === "character" && a.isOwner) ?? null;
}

// ── Регистрация настроек (вызывается в Hooks.once("init")) ───────────────────

export function registerLanguageSettings() {
  if (_settingsRegistered || !globalThis.game?.settings) return;
  _settingsRegistered = true;

  const reg = (key, cfg) => {
    try { globalThis.game.settings.register(SYS, key, cfg); } catch { /* already registered */ }
  };

  reg("langChatEnabled", {
    name: "Рунические языки в чате (Outer Wilds Translator)",
    hint: "Добавляет в чат выбор ксено-, имперских и запретных языков с рунами, спиралями-переводчиком и персональным раскрытием для игроков.",
    scope: "world", config: true, type: Boolean, default: true,
    onChange: () => { mountAllLanguageBars(); }
  });
  reg("langAllowDialectPartial", {
    name: "Языки: частичный перевод родственных диалектов",
    hint: "Знание родственного диалекта (например, Аэльдари читает Друкхари или Древний, Глифы Хаоса ↔ Истинный Язык) открывает ~65% слов вместо полного скрытия.",
    scope: "world", config: true, type: Boolean, default: true
  });
  reg("langAllowPlayerAnyLang", {
    name: "Языки: разрешить игрокам выбирать любые языки",
    hint: "Если выключено, игроки могут писать только на языках, которыми владеет их персонаж (по навыку «Лингвистика»).",
    scope: "world", config: true, type: Boolean, default: false,
    onChange: () => { refreshAllLanguageBars(); }
  });
  reg("langAllowDecodeRoll", {
    name: "Языки: кнопка броска «Проверить Лингвистику» в чате",
    hint: "Позволяет игрокам с зашифрованной карточкой нажать кнопку теста Лингвистики / Интеллекта, чтобы ГМ решил раскрыть перевод.",
    scope: "world", config: true, type: Boolean, default: true
  });
  reg("langStrictZeroLeak", {
    name: "Языки: строгий Zero-Leak (хранилище ГМа)",
    hint: "Оригинал сообщений ГМа не записывается в публичные flags чата, а выдаётся авторизованным игрокам через сокет ГМа (защита от просмотра в F12 DevTools).",
    scope: "world", config: true, type: Boolean, default: false
  });
  reg("langVault", {
    name: "Внутреннее хранилище Zero-Leak переводов (legacy)",
    scope: "world", config: false, type: Object, default: {}
  });
  // Серверное хранилище с scope: "user" (Foundry v13/v14) — реплицируется ТОЛЬКО владельцу (ГМу),
  // никогда не отправляется игрокам и не засоряет каталог Журналов.
  try {
    globalThis.game.settings.register(SYS, "langVaultUser", {
      name: "Приватное хранилище Zero-Leak переводов ГМа",
      scope: "user", config: false, type: Object, default: {}
    });
  } catch {
    reg("langVaultUser", {
      name: "Приватное хранилище Zero-Leak переводов ГМа",
      scope: "client", config: false, type: Object, default: {}
    });
  }
  reg("langAutoDecodeAnim", {
    name: "Переводчик чата: волновая анимация (Outer Wilds)",
    hint: "Плавное перетекание рун в текст и световая волна по спирали при появлении нового или только что раскрытого сообщения.",
    scope: "client", config: true, type: Boolean, default: true
  });
  reg("langAudioFx", {
    name: "Переводчик чата: звуковой перезвон расшифровки",
    hint: "Тихий синтезированный ксено-сигнал Web Audio при расшифровке рунического сообщения (учитывает общую громкость).",
    scope: "client", config: true, type: Boolean, default: true
  });
}

// ── Zero-Leak Vault (GM user-scoped server setting — НЕ реплицируется игрокам!) ──

function _findLegacyVaultJournal() {
  const col = globalThis.game?.journal;
  if (!col) return null;
  for (const j of col) {
    if (j?.flags?.[SYS]?.langVaultStore) return j;
  }
  return null;
}

async function saveVaultEntry(msgId, encodedPayload) {
  if (!globalThis.game?.user?.isGM || !msgId || !encodedPayload) return false;
  try {
    const cur = { ...(getSettingSafe("langVaultUser", {}) || {}) };
    cur[msgId] = { p: encodedPayload, t: Date.now() };
    const entries = Object.entries(cur);
    if (entries.length > MAX_VAULT_ENTRIES) {
      entries.sort((a, b) => (a[1]?.t || 0) - (b[1]?.t || 0));
      for (const [k] of entries.slice(0, entries.length - MAX_VAULT_ENTRIES)) delete cur[k];
    }
    await globalThis.game.settings.set(SYS, "langVaultUser", cur);
    return true;
  } catch (err) {
    console.warn("warhammer-dbc | langVaultUser save failed:", err);
    return false;
  }
}

function readVaultPayload(msgId) {
  if (!msgId) return "";
  const userVault = getSettingSafe("langVaultUser", {}) || {};
  if (userVault[msgId]?.p) return userVault[msgId].p;
  // Фоллбэк только на чтение для старых сообщений (legacy Journal / world setting)
  const j = _findLegacyVaultJournal();
  const fromJournal = j?.flags?.[SYS]?.langVaultData?.[msgId]?.p;
  if (fromJournal) return fromJournal;
  const legacy = getSettingSafe("langVault", {}) || {};
  return legacy[msgId]?.p || "";
}

// ── Создание рунического сообщения ───────────────────────────────────────────

export async function createLanguageChatMessage({ text, langId, chatData = null, hideName = false, minRankBonus = 0 } = {}) {
  const g = globalThis.game;
  const lang = LANGUAGE_BY_ID[langId];
  const cleanText = String(text || "").trim();
  if (!g || !lang || !cleanText) return null;

  const seed = fnv1a(`${Date.now()}:${Math.random()}:${lang.id}:${cleanText.slice(0, 32)}`);
  const runes = transliterateToRunes(cleanText, lang.id, seed);
  const encoded = encodeLangPayload(cleanText, seed);
  const strictVault = Boolean(g.user?.isGM && getSettingSafe("langStrictZeroLeak", false));
  const script = getLanguageScript(lang);

  const effectiveHideName = Boolean(hideName && g.user?.isGM);
  // В message.content записывается ТОЛЬКО рунический фолбек (0 русских слов в БД/уведомлениях/экспорте!)
  const fallbackContent = `<div class="wh-lang-card wh-lang-pending" data-lang="${escHtml(lang.id)}" data-script="${escHtml(script.id)}">`
    + `<div class="whl-fallback-head">${escHtml(effectiveHideName ? "Неизвестный скрипт" : lang.name)}</div>`
    + `<div class="whl-fallback-runes">${escHtml(runes)}</div>`
    + `</div>`;

  const flagData = {
    v: 1,
    lang: lang.id,
    seed,
    runes,
    hideName: effectiveHideName,
    minRankBonus: g.user?.isGM ? (Number(minRankBonus) || 0) : 0,
    revealAll: false,
    revealedTo: [],
    vault: strictVault,
    vaultReady: !strictVault,
    payload: strictVault ? "" : encoded
  };

  const baseData = chatData && typeof chatData === "object" ? { ...chatData } : {};
  const speaker = baseData.speaker || globalThis.ChatMessage?.getSpeaker?.() || {};
  const msgData = {
    ...baseData,
    user: g.user.id,
    speaker,
    content: fallbackContent,
    flags: {
      ...(baseData.flags || {}),
      [SYS]: {
        ...(baseData.flags?.[SYS] || {}),
        [FLAG_KEY]: flagData
      }
    }
  };
  // Убираем потенциально конфликтующий type/rolls от сырого chatData
  delete msgData.rolls;

  const created = await globalThis.ChatMessage.create(msgData);
  if (strictVault && created?.id) {
    _vaultCache.set(created.id, cleanText);
    const saved = await saveVaultEntry(created.id, encoded);
    // Если запись в GM-хранилище не удалась — возвращаем payload в сообщение, чтобы текст не пропал навсегда
    try {
      await created.update(saved
        ? { [`flags.${SYS}.${FLAG_KEY}.vaultReady`]: true }
        : { [`flags.${SYS}.${FLAG_KEY}.vault`]: false, [`flags.${SYS}.${FLAG_KEY}.vaultReady`]: true, [`flags.${SYS}.${FLAG_KEY}.payload`]: encoded }
      );
    } catch { /* ignore */ }
  }
  return created;
}

// ── Волновая анимация расшифровки в стиле Outer Wilds (Nomai Translator) ─────

function cancelDecodeWave(el) {
  const prev = _activeRaf.get(el);
  if (prev) {
    globalThis.cancelAnimationFrame?.(prev);
    _activeRaf.delete(el);
  }
}

/**
 * Плавное перетекание рун в переведённый текст (слева направо, ~650–900 мс),
 * с перебором 2–3 глифов перед кристаллизацией каждого символа.
 */
function runOuterWildsDecodeWave(targetEl, runesText, finalText, langId, { partialTokens = null, onDone = null } = {}) {
  if (!targetEl) return;
  cancelDecodeWave(targetEl);

  const script = getLanguageScript(langId);
  const glyphs = script.glyphs;
  const plainTarget = partialTokens
    ? partialTokens.map(t => (t.kind === "rune" ? t.rune : t.value)).join("")
    : String(finalText || "");
  const runeSrc = String(runesText || plainTarget);

  if (isReducedMotion() || !globalThis.requestAnimationFrame) {
    renderFinalTextInto(targetEl, finalText, partialTokens);
    onDone?.();
    return;
  }

  const len = Math.max(plainTarget.length, 1);
  const duration = Math.min(950, Math.max(420, 320 + len * 7));
  const start = globalThis.performance?.now?.() ?? Date.now();
  targetEl.classList.add("is-decoding");

  const tick = (now) => {
    const t = Math.min(1, (now - start) / duration);
    // Позиция фронта волны (с небольшим хвостом «мерцающих» символов шириной 6 знаков)
    const wave = t * (len + 7);
    let out = "";
    for (let i = 0; i < len; i++) {
      const ch = plainTarget[i];
      if (/\s/.test(ch)) {
        out += ch;
        continue;
      }
      if (i < wave - 6) {
        out += ch;
      } else if (i < wave) {
        const gIdx = (Math.floor(now / 42) + i * 5) % glyphs.length;
        out += glyphs[gIdx];
      } else {
        out += runeSrc[i] ?? glyphs[i % glyphs.length];
      }
    }
    targetEl.textContent = out;

    if (t < 1) {
      const id = globalThis.requestAnimationFrame(tick);
      _activeRaf.set(targetEl, id);
    } else {
      _activeRaf.delete(targetEl);
      targetEl.classList.remove("is-decoding");
      renderFinalTextInto(targetEl, finalText, partialTokens);
      onDone?.();
    }
  };

  const id = globalThis.requestAnimationFrame(tick);
  _activeRaf.set(targetEl, id);
}

/** Отрисовать итоговый текст (полный или фрагментарно-диалектный с подсвеченными рунами). */
function renderFinalTextInto(targetEl, finalText, partialTokens = null) {
  if (!targetEl) return;
  targetEl.replaceChildren();
  if (!partialTokens) {
    targetEl.textContent = String(finalText || "");
    return;
  }
  const frag = document.createDocumentFragment();
  for (const tok of partialTokens) {
    if (tok.kind === "rune") {
      const sp = document.createElement("span");
      sp.className = "whl-frag-rune";
      sp.dataset.tooltip = "Непереведённый диалектный фрагмент";
      sp.textContent = tok.rune;
      frag.append(sp);
    } else {
      frag.append(document.createTextNode(tok.value));
    }
  }
  targetEl.append(frag);
}

// ── Гидратация карточки чата (renderChatMessageHTML) ─────────────────────────

function buildGmPanelHtml(message, flagData, lang) {
  const g = globalThis.game;
  if (!g?.user?.isGM) return "";

  const allowPartial = Boolean(getSettingSafe("langAllowDialectPartial", true));
  const minRankBonus = Number(flagData.minRankBonus) || 0;
  const revealedSet = new Set(Array.isArray(flagData.revealedTo) ? flagData.revealedTo : []);
  const players = (g.users?.contents ?? []).filter(u => u && !u.isGM);

  const chipsHtml = players.length
    ? players.map(u => {
      const actors = getUserRelevantActors(u);
      const acc = evaluateUserLanguageAccess(u, { ...flagData, revealAll: false, revealedTo: [] }, {
        actors, authorId: message.author?.id || message.user?.id || "", allowDialectPartial: allowPartial
      });
      const isRev = revealedSet.has(u.id) || Boolean(flagData.revealAll);
      let cls = "is-locked";
      let markHtml = `<i class="fa-solid fa-lock" aria-hidden="true"></i>`;
      let tip = `${u.name}: не знает язык — клик, чтобы раскрыть перевод персонально`;

      if (acc.level === "full") {
        cls = "is-skill";
        markHtml = `<i class="fa-solid fa-check" aria-hidden="true"></i>`;
        tip = acc.reason === "author"
          ? `${u.name}: автор сообщения`
          : `${u.name}: понимает по навыку (${acc.matchedSpec || lang.short}${acc.rankBonus ? ` +${acc.rankBonus}` : ""})`;
      } else if (isRev) {
        cls = "is-revealed";
        markHtml = `<i class="fa-solid fa-eye" aria-hidden="true"></i>`;
        tip = flagData.revealAll
          ? `${u.name}: открыто для всех`
          : `${u.name}: перевод раскрыт ГМом — клик, чтобы скрыть обратно`;
      } else if (acc.level === "partial") {
        cls = "is-partial";
        markHtml = escHtml(`${Math.round(acc.ratio * 100)}%`);
        tip = `${u.name}: родственный диалект (${acc.matchedSpec || "частично"}) — клик, чтобы раскрыть 100%`;
      }

      const dotColor = /^#[0-9a-f]{3,8}$/i.test(String(u.color || "")) ? String(u.color) : "#b69049";
      const disabledAttr = acc.level === "full" || flagData.revealAll ? " disabled" : "";
      return `<button type="button" class="whl-gm-chip ${cls}" data-whl-act="toggle-user" data-msg-id="${escHtml(message.id)}" data-user-id="${escHtml(u.id)}" data-tooltip="${escHtml(tip)}"${disabledAttr}>`
        + `<i class="whl-user-dot" style="background:${escHtml(dotColor)}"></i>`
        + `<span class="whl-user-name">${escHtml(u.name)}</span>`
        + `<em class="whl-user-mark">${markHtml}</em>`
        + `</button>`;
    }).join("")
    : `<span class="whl-gm-empty">Нет игроков в мире</span>`;

  const revAllLabel = flagData.revealAll ? "Скрыть ото всех" : "Раскрыть всем";
  const revAllCls = flagData.revealAll ? " is-on" : "";
  const hideLabel = flagData.hideName ? "Имя: скрыто" : "Имя: видно";
  const hideCls = flagData.hideName ? " is-on" : "";
  const tierHint = minRankBonus > 0 ? ` · Шифр +${minRankBonus}` : "";

  return `<div class="whl-gm-panel gmc-gm-only">`
    + `<div class="whl-gm-bar">`
    + `<span class="whl-gm-tag"><i class="fa-solid fa-crown"></i> ГМ${escHtml(tierHint)}</span>`
    + `<button type="button" class="whl-gm-btn${revAllCls}" data-whl-act="reveal-all" data-msg-id="${escHtml(message.id)}" data-tooltip="Мгновенно раскрыть или скрыть перевод для всех игроков в реальном времени">`
    + `<i class="fa-solid ${flagData.revealAll ? "fa-eye-slash" : "fa-eye"}"></i> ${escHtml(revAllLabel)}</button>`
    + `<button type="button" class="whl-gm-btn${hideCls}" data-whl-act="toggle-hide-name" data-msg-id="${escHtml(message.id)}" data-tooltip="Скрывать название языка от незнающих («Неизвестный скрипт»)">`
    + `<i class="fa-solid ${flagData.hideName ? "fa-mask" : "fa-tag"}"></i> ${escHtml(hideLabel)}</button>`
    + `</div>`
    + `<div class="whl-gm-chips">${chipsHtml}</div>`
    + `</div>`;
}

function hydrateCardDom(card, message, flagData, access, plaintext, { trackSeen = true, precomputedPartialTokens = null } = {}) {
  const lang = LANGUAGE_BY_ID[flagData.lang] || LANGUAGES_CATALOG[0];
  const script = getLanguageScript(lang);
  const g = globalThis.game;
  const isGM = Boolean(g?.user?.isGM);

  const canDecode = access.level === "full" || access.level === "partial";
  const showName = isGM || canDecode || !flagData.hideName;
  const titleText = showName ? lang.name : "Неопознанный ксено-скрипт";
  const subText = showName ? lang.en : "UNKNOWN SCRIPT // DECODER OFFLINE";

  let statusText = "Неизвестные руны";
  let statusCls = "is-locked";
  if (access.level === "full") {
    statusCls = "is-decoded";
    if (access.reason === "gm") statusText = flagData.revealAll ? "ГМ · Открыто всем" : "ГМ · Расшифровано";
    else if (access.reason === "author") statusText = "Ваша речь";
    else if (access.reason === "revealAll") statusText = "Перевод раскрыт";
    else if (access.reason === "revealed") statusText = "Раскрыто ГМом";
    else statusText = `Переводчик · ${access.matchedSpec || lang.short}`;
  } else if (access.level === "partial") {
    statusCls = "is-partial";
    statusText = `Диалект · ~${Math.round(access.ratio * 100)}%`;
  }

  const msgId = message.id || "";
  const prevLevel = msgId ? _seenAccess.get(msgId) : undefined;
  const isFresh = (Date.now() - Number(message.timestamp || 0)) < 8000;
  const upgradedNow = Boolean(prevLevel && prevLevel !== "full" && access.level === "full")
    || Boolean(prevLevel === "none" && access.level === "partial");
  if (msgId && trackSeen) _seenAccess.set(msgId, access.level);

  const hasDecodedContent = Boolean(plaintext || precomputedPartialTokens?.length);
  const shouldAnimate = Boolean(
    canDecode
    && hasDecodedContent
    && getSettingSafe("langAutoDecodeAnim", true)
    && !isReducedMotion()
    && (upgradedNow || (isFresh && prevLevel === undefined))
  );

  const partialTokens = access.level === "partial"
    ? (precomputedPartialTokens?.length
      ? precomputedPartialTokens
      : (plaintext ? buildPartialTokens(plaintext, lang.id, flagData.seed, access.ratio) : null))
    : null;
  const displayPlain = plaintext || (partialTokens ? partialTokens.map(t => t.value).join("") : "");

  const svgMarkup = buildOuterWildsSvg(lang.id, flagData.seed, {
    decoded: access.level === "full",
    partial: access.level === "partial"
  });

  const allowRollBtn = Boolean(!isGM && access.level !== "full" && getSettingSafe("langAllowDecodeRoll", true));

  const toggleBtnHtml = canDecode
    ? `<button type="button" class="whl-toggle-btn" data-whl-act="toggle-mode" data-msg-id="${escHtml(msgId)}" data-mode="text" data-tooltip="Переключить: Переводчик Outer Wilds ↔ Исходные руны">`
      + `<i class="fa-solid fa-language"></i> <span>Руны</span></button>`
    : "";

  const rollBtnHtml = allowRollBtn
    ? `<div class="whl-player-acts">`
      + `<button type="button" class="whl-roll-btn" data-whl-act="roll-ling" data-msg-id="${escHtml(msgId)}" data-tooltip="Бросить проверку Лингвистики / Интеллекта для попытки расшифровки">`
      + `<i class="fa-solid fa-magnifying-glass"></i> Попытка расшифровки (Лингвистика)</button>`
      + `</div>`
    : "";

  const lockedHintHtml = access.level === "none"
    ? `<div class="whl-lock-note"><i class="fa-solid fa-satellite-dish"></i> `
      + `${escHtml(showName ? `Словарь не загружен · Требуется Лингвистика (${lang.short})` : "Сигнал не опознан · Нет совпадений в словарях Переводчика")}`
      + `</div>`
    : "";

  const gmPanelHtml = buildGmPanelHtml(message, flagData, lang);

  card.className = `wh-lang-card ${statusCls}${shouldAnimate ? " is-sweep" : ""}`;
  card.dataset.lang = lang.id;
  card.dataset.script = script.id;
  card.dataset.msgId = msgId;
  card.style.setProperty("--whl-acc", script.accent);
  card.style.setProperty("--whl-soft", script.accentSoft);
  card.style.setProperty("--whl-glow", script.glow);
  card.style.setProperty("--whl-ink", script.ink);

  card.innerHTML = `<div class="whl-head">`
    + `<span class="whl-sigil"><i class="${escHtml(lang.icon)}"></i></span>`
    + `<div class="whl-titles"><b>${escHtml(titleText)}</b><small>${escHtml(subText)}</small></div>`
    + `<span class="whl-status ${statusCls}">${escHtml(statusText)}</span>`
    + toggleBtnHtml
    + `</div>`
    + `<div class="whl-spiral-wrap" data-tooltip="${escHtml(showName ? lang.hint : "Неизвестная ксено-письменность")}">${svgMarkup}</div>`
    + `<div class="whl-body">`
    + `<div class="whl-text ${canDecode ? "is-translated" : "is-runic"}"></div>`
    + (canDecode ? `<div class="whl-runes-sub" aria-hidden="true"></div>` : "")
    + `</div>`
    + lockedHintHtml
    + rollBtnHtml
    + gmPanelHtml;

  const textEl = card.querySelector(".whl-text");
  const subRunesEl = card.querySelector(".whl-runes-sub");
  if (subRunesEl) subRunesEl.textContent = flagData.runes || "";

  // Храним расшифрованные данные на элементе (только когда у клиента уже есть право доступа)
  card._whlState = {
    langId: lang.id,
    runes: flagData.runes || "",
    plaintext: canDecode ? displayPlain : "",
    partialTokens,
    showingRunes: !canDecode
  };

  if (!canDecode) {
    textEl.textContent = flagData.runes || "";
  } else if (shouldAnimate) {
    textEl.textContent = flagData.runes || "";
    playLanguageTranslatorFx(lang.id, upgradedNow ? "reveal" : "decode");
    runOuterWildsDecodeWave(textEl, flagData.runes, displayPlain, lang.id, { partialTokens });
  } else {
    renderFinalTextInto(textEl, displayPlain, partialTokens);
  }
}

export function hydrateLanguageMessage(message, root) {
  if (!message || !root) return;
  const flagData = message.flags?.[SYS]?.[FLAG_KEY];
  if (!flagData || !flagData.lang) return;

  const g = globalThis.game;
  const user = g?.user;
  const allowPartial = Boolean(getSettingSafe("langAllowDialectPartial", true));
  const actors = getUserRelevantActors(user);
  const authorId = message.author?.id || message.user?.id || "";
  const access = evaluateUserLanguageAccess(user, flagData, {
    actors, authorId, allowDialectPartial: allowPartial
  });

  let card = root.querySelector(".wh-lang-card");
  if (!card) {
    const mc = root.querySelector(".message-content");
    if (!mc) return;
    card = document.createElement("div");
    card.className = "wh-lang-card";
    mc.replaceChildren(card);
  }

  let plaintext = "";
  let precomputedPartialTokens = null;
  if (access.level === "none") {
    if (message.id && !user?.isGM) {
      _vaultCache.delete(message.id);
      _vaultPartialCache.delete(message.id);
    }
  } else {
    if (flagData.payload) {
      plaintext = decodeLangPayload(flagData.payload, flagData.seed);
    } else if (flagData.vault) {
      if (_vaultCache.has(message.id)) {
        plaintext = _vaultCache.get(message.id);
      } else if (access.level === "partial" && _vaultPartialCache.has(message.id)) {
        precomputedPartialTokens = _vaultPartialCache.get(message.id);
      } else if (user?.isGM) {
        const enc = readVaultPayload(message.id);
        plaintext = decodeLangPayload(enc, flagData.seed);
        if (plaintext) _vaultCache.set(message.id, plaintext);
      } else {
        // Асинхронный Zero-Leak запрос к активному ГМу (не сбрасываем _seenAccess временным состоянием!)
        hydrateCardDom(card, message, flagData, { ...access, level: "none", reason: "fetching" }, "", { trackSeen: false });
        card.dataset.whLangPendingVault = "1";
        const note = card.querySelector(".whl-lock-note");
        if (note) note.textContent = "Синхронизация словаря Переводчика…";
        if (flagData.vaultReady === false || !globalThis.game?.ready) return;
        asGM("whLangFetch", { messageId: message.id }).then(res => {
          if (res?.ok && res.text) {
            delete card.dataset.whLangPendingVault;
            _vaultCache.set(message.id, res.text);
            _vaultPartialCache.delete(message.id);
            if (card.isConnected) hydrateCardDom(card, message, flagData, access, res.text, { trackSeen: true });
          } else if (res?.ok && res.partial && Array.isArray(res.partialTokens)) {
            delete card.dataset.whLangPendingVault;
            _vaultPartialCache.set(message.id, res.partialTokens);
            if (card.isConnected) hydrateCardDom(card, message, flagData, access, "", { trackSeen: true, precomputedPartialTokens: res.partialTokens });
          } else if (card.isConnected) {
            const curNote = card.querySelector(".whl-lock-note");
            if (curNote) curNote.textContent = "Требуется активный ГМ для Zero-Leak расшифровки";
          }
        }).catch(() => {
          if (card.isConnected) {
            const curNote = card.querySelector(".whl-lock-note");
            if (curNote) curNote.textContent = "Требуется активный ГМ для Zero-Leak расшифровки";
          }
        });
        return;
      }
    }
  }

  hydrateCardDom(card, message, flagData, access, plaintext, { precomputedPartialTokens });
}

// ── Делегированный обработчик кликов на карточках ────────────────────────────

async function handleLanguageCardAction(btn) {
  const act = btn.dataset.whlAct;
  const msgId = btn.dataset.msgId;
  const g = globalThis.game;
  if (!act || !msgId || !g) return;

  // 1. Локальное переключение «Переводчик ↔ Руны» (без сетевых вызовов!)
  if (act === "toggle-mode") {
    const card = btn.closest(".wh-lang-card");
    const st = card?._whlState;
    const textEl = card?.querySelector(".whl-text");
    if (!st || !textEl || (!st.plaintext && !st.partialTokens?.length)) return;

    const labelSpan = btn.querySelector("span");
    if (!st.showingRunes) {
      cancelDecodeWave(textEl);
      st.showingRunes = true;
      textEl.classList.remove("is-translated");
      textEl.classList.add("is-runic");
      textEl.textContent = st.runes;
      card.classList.remove("is-sweep");
      if (labelSpan) labelSpan.textContent = "Перевод";
      playLanguageTranslatorFx(st.langId, "lock");
    } else {
      st.showingRunes = false;
      textEl.classList.remove("is-runic");
      textEl.classList.add("is-translated");
      if (labelSpan) labelSpan.textContent = "Руны";
      card.classList.remove("is-sweep");
      void card.offsetWidth;
      card.classList.add("is-sweep");
      playLanguageTranslatorFx(st.langId, "decode");
      runOuterWildsDecodeWave(textEl, st.runes, st.plaintext, st.langId, { partialTokens: st.partialTokens });
    }
    return;
  }

  const msg = g.messages?.get?.(msgId);
  const flagData = msg?.flags?.[SYS]?.[FLAG_KEY];
  if (!msg || !flagData) return;

  // 2. Игрок: бросок «Попытка расшифровки (Лингвистика)»
  if (act === "roll-ling") {
    const actor = getSpeakerActorForComposer();
    if (!actor) {
      globalThis.ui?.notifications?.warn?.("Выберите своего персонажа или токен для проверки Лингвистики.");
      return;
    }
    const lang = LANGUAGE_BY_ID[flagData.lang];
    const allowPartial = Boolean(getSettingSafe("langAllowDialectPartial", true));
    const access = evaluateActorLanguageAccess(actor, flagData.lang, {
      allowDialectPartial: allowPartial,
      minRankBonus: Number(flagData.minRankBonus) || 0
    });
    const intTotal = Number(actor.system?.characteristics?.int?.total ?? actor.system?.characteristics?.int?.value ?? 30);
    const mod = access.bonus >= 0 ? access.bonus : -20;
    const target = Math.max(5, Math.min(95, intTotal + mod));
    const roll = await new globalThis.Roll("1d100").evaluate();
    const total = Number(roll.total) || 50;
    const ok = total <= target;
    const deg = ok ? Math.floor((target - total) / 10) + 1 : Math.floor((total - target) / 10) + 1;
    const titleLang = flagData.hideName && !access.matchedSpec ? "Неизвестный скрипт" : (lang?.name || "Язык");
    const modLabel = mod >= 0 ? `+${mod}` : `${mod}`;
    const basis = access.matchedSpec ? `Лингвистика (${access.matchedSpec}) ${modLabel}` : `Нетренированная Лингвистика (${modLabel})`;

    const cardHtml = `<div class="wh-roll-result">`
      + `<div class="roll-header">Расшифровка · ${escHtml(titleLang)}</div>`
      + `<div class="roll-threshold">${escHtml(basis)} → Порог: <b>${target}</b></div>`
      + `<div class="roll-dice">Бросок d100: <b>${total}</b></div>`
      + `<div class="roll-outcome"><span class="${ok ? "roll-success" : "roll-failure"}">${ok ? "Успех" : "Провал"} (${deg} ст.)</span></div>`
      + `</div>`;

    const rollMsgData = applyChatMode({
      user: g.user.id,
      speaker: globalThis.ChatMessage.getSpeaker({ actor }),
      rolls: [roll],
      sound: globalThis.CONFIG?.sounds?.dice,
      content: cardHtml
    }, chatMode());
    await globalThis.ChatMessage.create(rollMsgData);
    return;
  }

  // 3. Действия только ГМа (сериализуются через update документа ChatMessage)
  if (!g.user?.isGM) return;

  if (act === "reveal-all") {
    const nextRevealAll = !flagData.revealAll;
    const nextFlag = { ...flagData, revealAll: nextRevealAll };
    // Если сообщение было в строгом Zero-Leak хранилище: при общем раскрытии отдаём payload, при скрытии снова очищаем!
    if (flagData.vault) {
      if (nextRevealAll && !flagData.payload) {
        const enc = readVaultPayload(msg.id);
        if (enc) nextFlag.payload = enc;
      } else if (!nextRevealAll) {
        nextFlag.payload = "";
      }
    }
    await msg.update({ [`flags.${SYS}.${FLAG_KEY}`]: nextFlag });
    return;
  }

  if (act === "toggle-hide-name") {
    const nextFlag = { ...flagData, hideName: !flagData.hideName };
    await msg.update({ [`flags.${SYS}.${FLAG_KEY}`]: nextFlag });
    return;
  }

  if (act === "toggle-user") {
    const uid = btn.dataset.userId;
    if (!uid) return;
    const set = new Set(Array.isArray(flagData.revealedTo) ? flagData.revealedTo : []);
    if (set.has(uid)) set.delete(uid);
    else set.add(uid);
    const nextFlag = { ...flagData, revealedTo: [...set] };
    await msg.update({ [`flags.${SYS}.${FLAG_KEY}`]: nextFlag });
  }
}

// ── Композер выбора языка над полем ввода чата (.wh-lang-bar) ────────────────

function populateLanguageSelect(sel) {
  const g = globalThis.game;
  if (!sel || !g) return;
  const isGM = Boolean(g.user?.isGM);
  const allowAny = Boolean(getSettingSafe("langAllowPlayerAnyLang", false));
  const actor = getSpeakerActorForComposer();
  const known = listActorKnownLanguages(actor);
  const knownMap = new Map(known.map(k => [k.lang.id, k]));

  const prev = composerState.langId;
  sel.replaceChildren();

  const optCommon = document.createElement("option");
  optCommon.value = "";
  optCommon.textContent = "Обычный (Низкий Готик)";
  sel.append(optCommon);

  if (isGM || allowAny) {
    // Для ГМа (или при разрешении всем) — сгруппированный каталог всех языков
    if (known.length) {
      const ogKnown = document.createElement("optgroup");
      ogKnown.label = actor ? `★ Языки: ${actor.name}` : "★ Известные персонажу";
      for (const k of known) {
        const o = document.createElement("option");
        o.value = k.lang.id;
        o.textContent = `★ ${k.lang.name}${k.bonus > 0 ? ` (+${k.bonus})` : ""}`;
        ogKnown.append(o);
      }
      sel.append(ogKnown);
    }
    for (const grp of LANGUAGE_GROUPS) {
      const items = LANGUAGES_CATALOG.filter(l => l.group === grp.id);
      if (!items.length) continue;
      const og = document.createElement("optgroup");
      og.label = grp.label;
      for (const l of items) {
        const o = document.createElement("option");
        o.value = l.id;
        o.textContent = knownMap.has(l.id) ? `★ ${l.name}` : l.name;
        og.append(o);
      }
      sel.append(og);
    }
  } else {
    // Для игрока — только известные его персонажу языки
    for (const k of known) {
      const o = document.createElement("option");
      o.value = k.lang.id;
      o.textContent = `${k.lang.name}${k.bonus > 0 ? ` (+${k.bonus})` : ""}`;
      sel.append(o);
    }
    if (!known.length) {
      const o = document.createElement("option");
      o.value = "";
      o.disabled = true;
      o.textContent = "— нет изученных особых языков —";
      sel.append(o);
    }
  }

  // Сохранить выбранный язык, если он всё ещё доступен
  const hasPrev = [...sel.options].some(o => o.value === prev && !o.disabled);
  composerState.langId = hasPrev ? prev : "";
  sel.value = composerState.langId;
}

function syncBarVisualState(bar) {
  if (!bar) return;
  const lang = LANGUAGE_BY_ID[composerState.langId];
  const sel = bar.querySelector(".whl-bar-select");
  if (sel && sel.value !== composerState.langId) sel.value = composerState.langId;

  if (lang) {
    const script = getLanguageScript(lang);
    bar.classList.add("is-active");
    bar.style.setProperty("--whl-acc", script.accent);
    bar.style.setProperty("--whl-glow", script.glow);
    bar.style.setProperty("--whl-soft", script.accentSoft);
  } else {
    bar.classList.remove("is-active");
    bar.style.removeProperty("--whl-acc");
    bar.style.removeProperty("--whl-glow");
    bar.style.removeProperty("--whl-soft");
  }

  const hideBtn = bar.querySelector(".whl-bar-hide");
  if (hideBtn) {
    hideBtn.classList.toggle("is-on", composerState.hideName);
    hideBtn.setAttribute("aria-pressed", String(composerState.hideName));
  }
  const tierBtn = bar.querySelector(".whl-bar-tier");
  if (tierBtn) {
    const tier = CIPHER_TIERS.find(t => t.minBonus === composerState.minRankBonus) || CIPHER_TIERS[0];
    tierBtn.textContent = tier.short;
    tierBtn.classList.toggle("is-on", tier.minBonus > 0);
    tierBtn.dataset.tooltip = `Сложность шифра: ${tier.label} (клик — переключить +0 / +10 / +20)`;
  }
}

function buildLanguageBarElement() {
  const g = globalThis.game;
  const isGM = Boolean(g?.user?.isGM);
  const bar = document.createElement("div");
  bar.className = "wh-lang-bar";

  const ico = document.createElement("span");
  ico.className = "whl-bar-ico";
  ico.dataset.tooltip = "Язык речи в чате (руны в стиле Outer Wilds). Команды: /eldar, /drukhari, /necron, /binary, /chaos, /ork, /tau, /lang <язык> <текст>";
  ico.innerHTML = `<i class="fa-solid fa-language"></i>`;

  const sel = document.createElement("select");
  sel.className = "whl-bar-select";
  sel.setAttribute("aria-label", "Язык сообщения в чате");
  sel.dataset.nativeSelect = "true";
  populateLanguageSelect(sel);
  sel.addEventListener("change", () => {
    composerState.langId = sel.value || "";
    refreshAllLanguageBars(false);
  });

  bar.append(ico, sel);

  if (isGM) {
    const hideBtn = document.createElement("button");
    hideBtn.type = "button";
    hideBtn.className = "whl-bar-btn whl-bar-hide";
    hideBtn.dataset.tooltip = "Инкогнито: скрывать название языка от незнающих («Неопознанный ксено-скрипт»)";
    hideBtn.innerHTML = `<i class="fa-solid fa-mask"></i>`;
    hideBtn.addEventListener("click", (ev) => {
      ev.preventDefault();
      composerState.hideName = !composerState.hideName;
      refreshAllLanguageBars(false);
    });

    const tierBtn = document.createElement("button");
    tierBtn.type = "button";
    tierBtn.className = "whl-bar-btn whl-bar-tier";
    tierBtn.textContent = "+0";
    tierBtn.addEventListener("click", (ev) => {
      ev.preventDefault();
      const idx = CIPHER_TIERS.findIndex(t => t.minBonus === composerState.minRankBonus);
      const next = CIPHER_TIERS[(idx + 1) % CIPHER_TIERS.length];
      composerState.minRankBonus = next.minBonus;
      refreshAllLanguageBars(false);
    });

    bar.append(hideBtn, tierBtn);
  }

  syncBarVisualState(bar);
  return bar;
}

function mountLanguageBarInContainer(container) {
  if (!container) return;
  const enabled = getSettingSafe("langChatEnabled", true);
  const existing = container.querySelector(".wh-lang-bar");
  if (!enabled) {
    existing?.remove();
    return;
  }
  if (existing) {
    populateLanguageSelect(existing.querySelector(".whl-bar-select"));
    syncBarVisualState(existing);
    return;
  }

  const chatMsg = container.querySelector("#chat-message, textarea.chat-input, prose-mirror#chat-message");
  if (!chatMsg) return;
  const form = chatMsg.closest("#chat-form, .chat-form, .chat-input") || chatMsg.parentElement;
  if (!form || !form.parentElement) return;

  const bar = buildLanguageBarElement();
  // Ставим прямо перед #chat-form (сразу под/рядом с .wh-dice-tray, не затрагивая #chat-controls popout-rescue)
  form.parentElement.insertBefore(bar, form);
}

export function mountAllLanguageBars() {
  const doc = globalThis.document;
  if (!doc) return;
  const sidebarChat = doc.querySelector("#chat");
  if (sidebarChat) mountLanguageBarInContainer(sidebarChat);
  const popoutChat = doc.querySelector("#chat-popout");
  if (popoutChat) mountLanguageBarInContainer(popoutChat);
}

export function refreshAllLanguageBars(repopulate = true) {
  const doc = globalThis.document;
  if (!doc) return;
  for (const bar of doc.querySelectorAll(".wh-lang-bar")) {
    if (repopulate) populateLanguageSelect(bar.querySelector(".whl-bar-select"));
    syncBarVisualState(bar);
  }
}

/** Программно выбрать язык чата (для макросов и Command Palette). */
export function setChatLanguage(query) {
  if (!query) {
    composerState.langId = "";
    refreshAllLanguageBars(false);
    return null;
  }
  const lang = LANGUAGE_BY_ID[query] || LANGUAGES_CATALOG.find(l => l.id === query || l.aliases.includes(String(query).toLowerCase()));
  if (!lang) return null;
  composerState.langId = lang.id;
  refreshAllLanguageBars(true);
  return lang;
}

// ── Инициализация хуков и сокетов ────────────────────────────────────────────

export function initLanguagesChat() {
  if (_initialized) return;
  _initialized = true;

  const HooksRef = globalThis.Hooks;
  if (!HooksRef?.on) return;

  // 1. Монтирование полосы языка в сайдбар и popout
  for (const hook of ["renderChatLog", "renderChatPopout", "renderChatInput", "renderSidebarTab", "renderSidebar", "collapseSidebar"]) {
    HooksRef.on(hook, () => { setTimeout(() => mountAllLanguageBars(), 30); });
  }
  HooksRef.on("controlToken", () => refreshAllLanguageBars(true));
  HooksRef.on("updateActor", (actor) => {
    const active = getSpeakerActorForComposer();
    if (active && actor?.id === active.id) refreshAllLanguageBars(true);
  });

  // 2. Перехват отправки сообщений в чат (работает и для v13 textarea, и для v14 ProseMirror!)
  HooksRef.on("chatMessage", (_chatLog, rawMessage, chatData) => {
    if (!getSettingSafe("langChatEnabled", true)) return true;
    const raw = stripChatHtmlToPlain(rawMessage);
    if (!raw) return true;

    const canSpeak = (langId) => Boolean(
      globalThis.game?.user?.isGM
      || getSettingSafe("langAllowPlayerAnyLang", false)
      || evaluateActorLanguageAccess(getSpeakerActorForComposer(), langId, { allowDialectPartial: false }).level === "full"
    );

    // 2a. Явная слэш-команда (`/lang eldar ...`, `/eldar ...`, `/drukhari ...`)
    const parsed = parseLanguageCommand(raw);
    if (parsed) {
      if (parsed.error) {
        globalThis.ui?.notifications?.warn?.(parsed.error);
        return false;
      }
      if (parsed.setOnly && parsed.reset) {
        setChatLanguage("");
        globalThis.ui?.notifications?.info?.("Язык чата: Обычный (Низкий Готик)");
        return false;
      }
      if (parsed.setOnly && parsed.lang) {
        if (!canSpeak(parsed.lang.id)) {
          globalThis.ui?.notifications?.warn?.(`Ваш персонаж не владеет языком «${parsed.lang.name}».`);
          return false;
        }
        setChatLanguage(parsed.lang.id);
        globalThis.ui?.notifications?.info?.(`Язык чата: ${parsed.lang.name}`);
        return false;
      }
      if (parsed.lang && parsed.text) {
        if (!canSpeak(parsed.lang.id)) {
          globalThis.ui?.notifications?.warn?.(`Ваш персонаж не владеет языком «${parsed.lang.name}».`);
          return false;
        }
        createLanguageChatMessage({
          text: parsed.text,
          langId: parsed.lang.id,
          chatData,
          hideName: composerState.hideName,
          minRankBonus: composerState.minRankBonus
        });
        return false;
      }
    }

    // 2b. Выбранный язык в композере (не перехватываем /roll, /w, /ooc, /me и прочие команды, кроме /ic)
    if (!composerState.langId) return true;
    if (!canSpeak(composerState.langId)) {
      composerState.langId = "";
      refreshAllLanguageBars(true);
      return true;
    }
    let bodyText = raw;
    if (raw.startsWith("/")) {
      const mIc = raw.match(/^\/ic\s+([\s\S]+)$/i);
      if (!mIc) return true;
      bodyText = mIc[1].trim();
      if (!bodyText) return true;
    }

    createLanguageChatMessage({
      text: bodyText,
      langId: composerState.langId,
      chatData,
      hideName: composerState.hideName,
      minRankBonus: composerState.minRankBonus
    });
    return false;
  });

  // 3. Гидратация карточек при рендере и живом обновлении ChatMessage
  HooksRef.on("renderChatMessageHTML", (message, html) => {
    const root = html instanceof HTMLElement ? html : html?.[0];
    if (!root) return;
    hydrateLanguageMessage(message, root);
  });

  // 4. Регистрируем GM Zero-Leak сокет-обработчик синхронно (до рендера истории чата!), а на ready догидратируем отложенные карточки
  registerGMHandler("whLangFetch", async (data, requesterOrId) => {
    const msg = globalThis.game?.messages?.get?.(data?.messageId);
    const flagData = msg?.flags?.[SYS]?.[FLAG_KEY];
    const requester = typeof requesterOrId === "string"
      ? globalThis.game?.users?.get?.(requesterOrId)
      : requesterOrId;
    if (!msg || !flagData || !requester) return { ok: false };

    const allowPartial = Boolean(getSettingSafe("langAllowDialectPartial", true));
    const actors = getUserRelevantActors(requester);
    const authorId = msg.author?.id || msg.user?.id || "";
    const access = evaluateUserLanguageAccess(requester, flagData, {
      actors, authorId, allowDialectPartial: allowPartial
    });
    if (access.level === "none") return { ok: false };

    const cached = _vaultCache.get(msg.id);
    const text = cached || decodeLangPayload(flagData.payload || readVaultPayload(msg.id), flagData.seed);
    if (!text) return { ok: false };
    if (!cached) _vaultCache.set(msg.id, text);
    if (access.level === "partial") {
      // Серверная редакция нераспознанных слов — они не покидают клиент ГМа.
      const rawTokens = buildPartialTokens(text, flagData.lang, flagData.seed, access.ratio);
      const scrubbed = rawTokens.map(t => t.kind === "rune"
        ? { kind: "rune", value: t.rune, rune: t.rune }
        : t);
      return { ok: true, partial: true, partialTokens: scrubbed };
    }
    return { ok: true, text };
  }, { gmOnly: false, auth: "active" });

  HooksRef.once("ready", () => {
    setTimeout(() => mountAllLanguageBars(), 180);
    setTimeout(() => {
      if (typeof document === "undefined") return;
      document.querySelectorAll('.wh-lang-card[data-wh-lang-pending-vault="1"]').forEach(card => {
        const msgId = card.dataset?.msgId || card.closest?.("[data-message-id]")?.dataset?.messageId;
        const msg = msgId ? globalThis.game?.messages?.get?.(msgId) : null;
        if (msg) hydrateLanguageMessage(msg, card.parentElement || card);
      });
    }, 250);

    if (globalThis.document && !globalThis.document._whLangClickBound) {
      globalThis.document._whLangClickBound = true;
      globalThis.document.addEventListener("click", (ev) => {
        const btn = ev.target?.closest?.("[data-whl-act]");
        if (!btn) return;
        ev.preventDefault();
        ev.stopPropagation();
        handleLanguageCardAction(btn).catch(err => {
          console.error("warhammer-dbc | language chat action error:", err);
        });
      });
    }
  });
}
