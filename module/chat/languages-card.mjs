// module/chat/languages-card.mjs
// Гидратация рунических карточек чата, волновая анимация Outer Wilds, 1-клик панель ГМа и клик-действия.

import {
  LANGUAGES_CATALOG,
  LANGUAGE_BY_ID,
  getLanguageScript
} from "./languages-catalog.mjs";
import {
  escLangHtml as escHtml,
  buildPartialTokens,
  decodeLangPayload,
  evaluateActorLanguageAccess,
  evaluateUserLanguageAccess,
  buildOuterWildsSvg
} from "./languages-engine.mjs";
import { playLanguageTranslatorFx } from "./languages-audio.mjs";
import { asGM } from "../apps/gm-console/sockets.mjs";
import { applyChatMode, chatMode } from "../helpers/utils.mjs";
import {
  LANG_SYS,
  LANG_FLAG_KEY,
  seenAccess,
  vaultCache,
  vaultPartialCache,
  getLangSettingSafe,
  isLangReducedMotion,
  getUserRelevantActors,
  getSpeakerActorForComposer,
  readVaultPayload
} from "./languages-vault.mjs";

/** Активные rAF-анимации расшифровки (для отмены при переключении). */
const _activeRaf = new WeakMap(); // HTMLElement -> rafId

function cancelDecodeWave(el) {
  const prev = _activeRaf.get(el);
  if (prev) {
    globalThis.cancelAnimationFrame?.(prev);
    _activeRaf.delete(el);
  }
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

  if (isLangReducedMotion() || !globalThis.requestAnimationFrame) {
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

function buildGmPanelHtml(message, flagData, lang) {
  const g = globalThis.game;
  if (!g?.user?.isGM) return "";

  const allowPartial = Boolean(getLangSettingSafe("langAllowDialectPartial", true));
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
  const prevLevel = msgId ? seenAccess.get(msgId) : undefined;
  const isFresh = (Date.now() - Number(message.timestamp || 0)) < 8000;
  const upgradedNow = Boolean(prevLevel && prevLevel !== "full" && access.level === "full")
    || Boolean(prevLevel === "none" && access.level === "partial");
  if (msgId && trackSeen) seenAccess.set(msgId, access.level);

  const hasDecodedContent = Boolean(plaintext || precomputedPartialTokens?.length);
  const shouldAnimate = Boolean(
    canDecode
    && hasDecodedContent
    && getLangSettingSafe("langAutoDecodeAnim", true)
    && !isLangReducedMotion()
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

  const allowRollBtn = Boolean(!isGM && access.level !== "full" && getLangSettingSafe("langAllowDecodeRoll", true));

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
  const flagData = message.flags?.[LANG_SYS]?.[LANG_FLAG_KEY];
  if (!flagData || !flagData.lang) return;

  const g = globalThis.game;
  const user = g?.user;
  const allowPartial = Boolean(getLangSettingSafe("langAllowDialectPartial", true));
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
      vaultCache.delete(message.id);
      vaultPartialCache.delete(message.id);
    }
  } else {
    if (flagData.payload) {
      plaintext = decodeLangPayload(flagData.payload, flagData.seed);
    } else if (flagData.vault) {
      if (vaultCache.has(message.id)) {
        plaintext = vaultCache.get(message.id);
      } else if (access.level === "partial" && vaultPartialCache.has(message.id)) {
        precomputedPartialTokens = vaultPartialCache.get(message.id);
      } else if (user?.isGM) {
        const enc = readVaultPayload(message.id);
        plaintext = decodeLangPayload(enc, flagData.seed);
        if (plaintext) vaultCache.set(message.id, plaintext);
      } else {
        // Асинхронный Zero-Leak запрос к активному ГМу (не сбрасываем seenAccess временным состоянием!)
        hydrateCardDom(card, message, flagData, { ...access, level: "none", reason: "fetching" }, "", { trackSeen: false });
        card.dataset.whLangPendingVault = "1";
        const note = card.querySelector(".whl-lock-note");
        if (note) note.textContent = "Синхронизация словаря Переводчика…";
        if (flagData.vaultReady === false || !globalThis.game?.ready) return;
        asGM("whLangFetch", { messageId: message.id }).then(res => {
          if (res?.ok && res.text) {
            delete card.dataset.whLangPendingVault;
            vaultCache.set(message.id, res.text);
            vaultPartialCache.delete(message.id);
            if (card.isConnected) hydrateCardDom(card, message, flagData, access, res.text, { trackSeen: true });
          } else if (res?.ok && res.partial && Array.isArray(res.partialTokens)) {
            delete card.dataset.whLangPendingVault;
            vaultPartialCache.set(message.id, res.partialTokens);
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

export async function handleLanguageCardAction(btn) {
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
  const flagData = msg?.flags?.[LANG_SYS]?.[LANG_FLAG_KEY];
  if (!msg || !flagData) return;

  // 2. Игрок: бросок «Попытка расшифровки (Лингвистика)»
  if (act === "roll-ling") {
    const actor = getSpeakerActorForComposer();
    if (!actor) {
      globalThis.ui?.notifications?.warn?.("Выберите своего персонажа или токен для проверки Лингвистики.");
      return;
    }
    const lang = LANGUAGE_BY_ID[flagData.lang];
    const allowPartial = Boolean(getLangSettingSafe("langAllowDialectPartial", true));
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
    await msg.update({ [`flags.${LANG_SYS}.${LANG_FLAG_KEY}`]: nextFlag });
    return;
  }

  if (act === "toggle-hide-name") {
    const nextFlag = { ...flagData, hideName: !flagData.hideName };
    await msg.update({ [`flags.${LANG_SYS}.${LANG_FLAG_KEY}`]: nextFlag });
    return;
  }

  if (act === "toggle-user") {
    const uid = btn.dataset.userId;
    if (!uid) return;
    const set = new Set(Array.isArray(flagData.revealedTo) ? flagData.revealedTo : []);
    if (set.has(uid)) set.delete(uid);
    else set.add(uid);
    const nextFlag = { ...flagData, revealedTo: [...set] };
    await msg.update({ [`flags.${LANG_SYS}.${LANG_FLAG_KEY}`]: nextFlag });
  }
}
