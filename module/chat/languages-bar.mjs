// module/chat/languages-bar.mjs
// Компактная полоса выбора языка в композере чата (.wh-lang-bar) для Foundry v13/v14 ProseMirror + Popout.

import {
  LANGUAGES_CATALOG,
  LANGUAGE_GROUPS,
  LANGUAGE_BY_ID,
  CIPHER_TIERS,
  getLanguageScript
} from "./languages-catalog.mjs";
import { listActorKnownLanguages } from "./languages-engine.mjs";
import {
  composerState,
  getLangSettingSafe,
  getSpeakerActorForComposer
} from "./languages-vault.mjs";

function populateLanguageSelect(sel) {
  const g = globalThis.game;
  if (!sel || !g) return;
  const isGM = Boolean(g.user?.isGM);
  const allowAny = Boolean(getLangSettingSafe("langAllowPlayerAnyLang", false));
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
  const enabled = getLangSettingSafe("langChatEnabled", true);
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
