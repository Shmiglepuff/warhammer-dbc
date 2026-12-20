// module/chat/languages-ui.mjs
// Интерфейс и жизненный цикл рунических языков в стиле Переводчика Номаи (Outer Wilds).
// Тонкий оркестратор над ./languages-vault.mjs, ./languages-card.mjs и ./languages-bar.mjs.

import {
  LANGUAGE_BY_ID,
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
  evaluateUserLanguageAccess,
  parseLanguageCommand
} from "./languages-engine.mjs";
import { registerGMHandler } from "../apps/gm-console/sockets.mjs";
import {
  LANG_SYS,
  LANG_FLAG_KEY,
  composerState,
  vaultCache,
  getLangSettingSafe,
  getUserRelevantActors,
  getSpeakerActorForComposer,
  saveVaultEntry,
  readVaultPayload
} from "./languages-vault.mjs";
import { hydrateLanguageMessage, handleLanguageCardAction } from "./languages-card.mjs";
import { mountAllLanguageBars, refreshAllLanguageBars, setChatLanguage } from "./languages-bar.mjs";

export {
  getUserRelevantActors,
  hydrateLanguageMessage,
  mountAllLanguageBars,
  refreshAllLanguageBars,
  setChatLanguage
};

/** Защита от двойной регистрации слушателей. */
let _initialized = false;
let _settingsRegistered = false;

// ── Регистрация настроек (вызывается в Hooks.once("init")) ───────────────────

export function registerLanguageSettings() {
  if (_settingsRegistered || !globalThis.game?.settings) return;
  _settingsRegistered = true;

  const reg = (key, cfg) => {
    try { globalThis.game.settings.register(LANG_SYS, key, cfg); } catch { /* already registered */ }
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
    globalThis.game.settings.register(LANG_SYS, "langVaultUser", {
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

// ── Создание рунического сообщения ───────────────────────────────────────────

export async function createLanguageChatMessage({ text, langId, chatData = null, hideName = false, minRankBonus = 0 } = {}) {
  const g = globalThis.game;
  const lang = LANGUAGE_BY_ID[langId];
  const cleanText = String(text || "").trim();
  if (!g || !lang || !cleanText) return null;

  const seed = fnv1a(`${Date.now()}:${Math.random()}:${lang.id}:${cleanText.slice(0, 32)}`);
  const runes = transliterateToRunes(cleanText, lang.id, seed);
  const encoded = encodeLangPayload(cleanText, seed);
  const strictVault = Boolean(g.user?.isGM && getLangSettingSafe("langStrictZeroLeak", false));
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
      [LANG_SYS]: {
        ...(baseData.flags?.[LANG_SYS] || {}),
        [LANG_FLAG_KEY]: flagData
      }
    }
  };
  // Убираем потенциально конфликтующий type/rolls от сырого chatData
  delete msgData.rolls;

  const created = await globalThis.ChatMessage.create(msgData);
  if (strictVault && created?.id) {
    vaultCache.set(created.id, cleanText);
    const saved = await saveVaultEntry(created.id, encoded);
    // Если запись в GM-хранилище не удалась — возвращаем payload в сообщение, чтобы текст не пропал навсегда
    try {
      await created.update(saved
        ? { [`flags.${LANG_SYS}.${LANG_FLAG_KEY}.vaultReady`]: true }
        : { [`flags.${LANG_SYS}.${LANG_FLAG_KEY}.vault`]: false, [`flags.${LANG_SYS}.${LANG_FLAG_KEY}.vaultReady`]: true, [`flags.${LANG_SYS}.${LANG_FLAG_KEY}.payload`]: encoded }
      );
    } catch { /* ignore */ }
  }
  return created;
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
    if (!getLangSettingSafe("langChatEnabled", true)) return true;
    const raw = stripChatHtmlToPlain(rawMessage);
    if (!raw) return true;

    const canSpeak = (langId) => Boolean(
      globalThis.game?.user?.isGM
      || getLangSettingSafe("langAllowPlayerAnyLang", false)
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
    const flagData = msg?.flags?.[LANG_SYS]?.[LANG_FLAG_KEY];
    const requester = typeof requesterOrId === "string"
      ? globalThis.game?.users?.get?.(requesterOrId)
      : requesterOrId;
    if (!msg || !flagData || !requester) return { ok: false };

    const allowPartial = Boolean(getLangSettingSafe("langAllowDialectPartial", true));
    const actors = getUserRelevantActors(requester);
    const authorId = msg.author?.id || msg.user?.id || "";
    const access = evaluateUserLanguageAccess(requester, flagData, {
      actors, authorId, allowDialectPartial: allowPartial
    });
    if (access.level === "none") return { ok: false };

    const cached = vaultCache.get(msg.id);
    const text = cached || decodeLangPayload(flagData.payload || readVaultPayload(msg.id), flagData.seed);
    if (!text) return { ok: false };
    if (!cached) vaultCache.set(msg.id, text);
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
