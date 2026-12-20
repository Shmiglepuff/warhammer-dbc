// module/automation/apps/elite-hub/sheet-panel.mjs
// Контекст и привязка событий встроенной панели Core Chaos Pact / кастомных двигателей
// на вкладке «Способности» листа персонажа (работает для всех рас, включая Аэльдари).

import { clamp, hasActorTalentMatching } from "../../core/utils.mjs";
import { canEditActor } from "../../core/actor-access.mjs";
import { eliteEmblemUrl } from "../../../constants/elite-icons.mjs";
import { getEngineDefsForActor } from "./definitions.mjs";
import { getEngineState } from "./state.mjs";
import {
  setEngineStage,
  updateEngineCounter,
  resetEngineState,
  toggleEngineFlag,
  addEngineListEntry,
  removeEngineListEntry,
  spendEngineAction
} from "./actions.mjs";

const CHAOS_GOD_LABELS = new Set(["Кхорн", "Нургл", "Тзинч", "Слаанеш", "Неделимый"]);
const _panelUiState = new Map();
const _uiStorageKey = (actorId) => `wh-dbc.coreDeck.${actorId}`;

function _readUi(actorId) {
  if (!actorId) return { activeKey: "", showAll: false, collapsed: {} };
  if (_panelUiState.has(actorId)) return _panelUiState.get(actorId);
  let parsed = null;
  try {
    const raw = globalThis.localStorage?.getItem?.(_uiStorageKey(actorId));
    if (raw) parsed = JSON.parse(raw);
  } catch { /* ignore */ }
  const collapsed = (parsed?.collapsed && typeof parsed.collapsed === "object" && !Array.isArray(parsed.collapsed))
    ? { ...parsed.collapsed }
    : {};
  const st = {
    activeKey: typeof parsed?.activeKey === "string" ? parsed.activeKey : "",
    showAll: Boolean(parsed?.showAll),
    collapsed
  };
  _panelUiState.set(actorId, st);
  return st;
}

export function setCoreEnginesUiState(actorId, patch = {}) {
  if (!actorId) return;
  const cur = _readUi(actorId);
  const next = {
    activeKey: patch.activeKey !== undefined ? String(patch.activeKey || "") : cur.activeKey,
    showAll: patch.showAll !== undefined ? Boolean(patch.showAll) : cur.showAll,
    collapsed: patch.collapsed !== undefined ? { ...cur.collapsed, ...patch.collapsed } : { ...cur.collapsed }
  };
  _panelUiState.set(actorId, next);
  try {
    globalThis.localStorage?.setItem?.(_uiStorageKey(actorId), JSON.stringify(next));
  } catch { /* ignore */ }
  return next;
}

/** Есть ли у актёра Пактовый или Хаоситский элитный двигатель (Вампир, Мейстер, Ревенант, Когитор и т.д.). */
export function hasChaosPactElite(actor) {
  if (!actor) return false;
  return getEngineDefsForActor(actor).some(d => d.hasStages || CHAOS_GOD_LABELS.has(d.god));
}

function buildOneCoreEngineCtx(actor, def, editable) {
  const state = getEngineState(actor, def.key);
  const primaryDef = def.counters.find(c => c.key === def.primaryCounter) || def.counters[0] || null;
  const primaryVal = primaryDef ? (Number(state.counters[primaryDef.key]) || 0) : 0;
  const primaryMax = primaryDef ? (Number(state.caps[primaryDef.capKey]) || 0) : 0;

  const stages = def.hasStages
    ? Array.from({ length: (def.maxStage ?? 5) + 1 }, (_, n) => ({
        n,
        active: n === state.stage
      }))
    : [];

  const capPills = (def.capLabels || []).map(cl => {
    const raw = state.caps[cl.key];
    const value = (cl.prefix && typeof raw === "number" && raw > 0) ? `${cl.prefix}${raw}` : String(raw ?? "—");
    return { label: cl.label, value };
  });

  const counters = def.counters.map(cDef => {
    const value = Number(state.counters[cDef.key]) || 0;
    const max = Math.max(0, Number(state.caps[cDef.capKey]) || 0);
    const showPips = max > 0 && max <= 12;
    const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
    const pips = showPips
      ? Array.from({ length: clamp(max, 0, 12) }, (_, idx) => ({ n: idx + 1, on: idx + 1 <= value }))
      : [];
    return {
      key: cDef.key,
      label: cDef.label,
      value,
      max,
      pct,
      showPips,
      pips,
      canDec: editable && value > 0,
      canInc: editable && value < max
    };
  });

  const toggles = (def.toggles || []).map(tDef => {
    const on = Boolean(state.toggles[tDef.key]);
    const locked = def.hasStages && (Number(tDef.minStage) || 0) > state.stage;
    return {
      key: tDef.key,
      label: tDef.label,
      hint: tDef.hint || "",
      on,
      locked,
      minStage: Number(tDef.minStage) || 0,
      disabled: !editable || locked
    };
  });

  const lists = (def.lists || []).map(lDef => {
    const entries = (state.lists[lDef.key] || []).map((text, idx) => ({ idx, text }));
    const max = lDef.max || 8;
    const full = entries.length >= max;
    return {
      key: lDef.key,
      label: lDef.label,
      max,
      count: entries.length,
      entries,
      full,
      placeholder: lDef.placeholder || "Добавить…",
      inputDisabled: !editable || full
    };
  });

  const spends = (def.spends || []).map((sp, i) => {
    const cKey = sp.counter || def.primaryCounter;
    const cDef = def.counters.find(c => c.key === cKey);
    const curVal = Number(state.counters[cKey]) || 0;
    const cost = sp.cost != null ? Math.max(0, Number(sp.cost) || 0) : 1;
    const stageLocked = def.hasStages && (Number(sp.minStage) || 0) > state.stage;
    const talentLocked = Boolean(sp.requireTalent?.matcher && !hasActorTalentMatching(actor, sp.requireTalent.matcher));
    let extraLack = false;
    const badgeParts = [];
    const reqHints = [];

    if (cost > 0) badgeParts.push(`${cost}`);
    if (sp.extraCost) {
      for (const [ek, ev] of Object.entries(sp.extraCost)) {
        const eDef = def.counters.find(c => c.key === ek);
        if ((Number(state.counters[ek]) || 0) < Number(ev)) extraLack = true;
        badgeParts.push(`+${ev} ${eDef?.label || ek}`);
      }
    }
    if (sp.minCounter) {
      for (const [mk, mv] of Object.entries(sp.minCounter)) {
        const mDef = def.counters.find(c => c.key === mk);
        if ((Number(state.counters[mk]) || 0) < Math.max(0, Number(mv) || 0)) {
          extraLack = true;
          reqHints.push(`${mDef?.label || mk} ≥ ${mv}`);
        }
      }
    }
    if (stageLocked) reqHints.push(`Стадия ${sp.minStage}+`);
    if (talentLocked) reqHints.push(`Талант «${sp.requireTalent.label || "требуется"}»`);

    const dis = !editable || stageLocked || talentLocked || (cost > 0 && curVal < cost) || extraLack;
    const costTip = cost > 0 ? `${cost} ${cDef?.label || cKey}` : "Без траты ресурса";
    const tooltip = [
      `${sp.name} (${costTip})`,
      sp.text,
      reqHints.length ? `Требуется: ${reqHints.join(", ")}` : ""
    ].filter(Boolean).join(" — ");

    const isFree = cost === 0 && !sp.extraCost;
    return {
      i,
      name: sp.name,
      badge: badgeParts.length ? badgeParts.join(" ") : "Своб.",
      isFree,
      stageLocked,
      talentLocked,
      reqTag: reqHints[0] || "",
      dis,
      tooltip
    };
  });

  return {
    key: def.key,
    slug: def.slug,
    name: def.name,
    subtitle: def.subtitle || "",
    god: def.god || "",
    theme: def.theme || "chaos",
    icon: def.icon || "fa-solid fa-crown",
    emblemUrl: eliteEmblemUrl({ name: def.name, god: def.god }),
    hasStages: Boolean(def.hasStages),
    hasMetaBar: Boolean(def.hasStages || capPills.length),
    maxStage: def.maxStage ?? 5,
    stage: state.stage,
    stages,
    primaryLabel: primaryDef?.label || "",
    primaryVal,
    primaryMax,
    capPills,
    counters,
    toggles,
    lists,
    spends,
    editable
  };
}

/**
 * Построить контекст встроенной панели Core/Pact двигателей для вкладки «Способности».
 * Возвращает null, если у актёра нет ни одного двигателя из CORE_ELITE_ENGINES.
 */
export function coreEnginesPanelContext(actor) {
  if (!actor) return null;
  const defs = getEngineDefsForActor(actor);
  if (!defs.length) return null;

  const editable = canEditActor(actor);
  const list = defs.map(d => buildOneCoreEngineCtx(actor, d, editable));
  const actorId = String(actor.id || actor._id || "");
  const ui = _readUi(actorId);
  const activeKey = list.some(e => e.key === ui.activeKey) ? ui.activeKey : list[0].key;
  const multi = list.length > 1;
  const showAll = multi && Boolean(ui.showAll);

  const engines = list.map(e => ({
    ...e,
    collapsed: Boolean(ui.collapsed?.[e.key]),
    isTabActive: e.key === activeKey,
    isVisible: !multi || showAll || e.key === activeKey
  }));

  return {
    count: engines.length,
    multi,
    showAll,
    activeKey,
    engines
  };
}

/**
 * Привязать обработчики событий к встроенной панели Core/Pact двигателей на листе персонажа.
 */
export function wireCoreEngines(html, actor) {
  const root = html?.[0] ?? html;
  if (!root?.querySelector || !actor) return;
  const deck = root.querySelector(".ceng-deck");
  if (!deck) return;
  if (deck.dataset?.whCengWired === "1") return;
  if (deck.dataset) deck.dataset.whCengWired = "1";

  const actorId = String(actor.id || actor._id || "");
  const engKeyOf = (el) => el?.closest?.("[data-ceng-key]")?.dataset?.cengKey || "";

  const applyDeckView = (activeKey, showAll) => {
    deck.classList.toggle("is-all", Boolean(showAll));
    deck.querySelectorAll("[data-ce-tab]").forEach(btn => {
      btn.classList.toggle("is-active", btn.dataset.ceTab === activeKey);
    });
    deck.querySelectorAll(".ceng-card[data-ceng-key]").forEach(card => {
      card.hidden = !showAll && card.dataset.cengKey !== activeKey;
    });
    const toggleBtn = deck.querySelector("[data-ce-view-all]");
    if (toggleBtn) {
      toggleBtn.classList.toggle("is-on", Boolean(showAll));
      const count = toggleBtn.dataset.ceCount || "";
      const ic = toggleBtn.querySelector("i");
      const lbl = toggleBtn.querySelector("span");
      if (ic) ic.className = showAll ? "fa-solid fa-layer-group" : "fa-solid fa-table-cells-large";
      if (lbl) lbl.textContent = showAll ? "Вкладки" : `Все (${count})`;
    }
  };

  deck.querySelectorAll("[data-ce-tab]").forEach(btn => {
    btn.addEventListener("click", ev => {
      ev.preventDefault();
      const nextKey = btn.dataset.ceTab || "";
      setCoreEnginesUiState(actorId, { activeKey: nextKey, showAll: false });
      applyDeckView(nextKey, false);
    });
  });

  deck.querySelector("[data-ce-view-all]")?.addEventListener("click", ev => {
    ev.preventDefault();
    const cur = _readUi(actorId);
    const nextAll = !cur.showAll;
    const activeKey = cur.activeKey || deck.querySelector("[data-ce-tab].is-active")?.dataset?.ceTab || "";
    setCoreEnginesUiState(actorId, { activeKey, showAll: nextAll });
    applyDeckView(activeKey, nextAll);
  });

  deck.querySelectorAll("[data-ce-open-hub]").forEach(btn => {
    btn.addEventListener("click", ev => {
      ev.preventDefault();
      import("./view.mjs")
        .then(m => m.openEliteEngineHub(actor, { engineKey: engKeyOf(btn) }))
        .catch(err => console.error("warhammer-dbc | openEliteEngineHub:", err));
    });
  });

  deck.querySelectorAll("[data-ce-collapse]").forEach(btn => {
    btn.addEventListener("click", ev => {
      ev.preventDefault();
      const card = btn.closest(".ceng-card[data-ceng-key]");
      const key = card?.dataset?.cengKey || "";
      if (!card || !key) return;
      const nextCollapsed = !card.classList.contains("is-collapsed");
      card.classList.toggle("is-collapsed", nextCollapsed);
      btn.setAttribute("aria-expanded", String(!nextCollapsed));
      btn.dataset.tooltip = nextCollapsed ? "Развернуть панель архетипа" : "Свернуть панель архетипа";
      setCoreEnginesUiState(actorId, { collapsed: { [key]: nextCollapsed } });
    });
  });

  if (!canEditActor(actor)) return;

  const on = (sel, fn) => deck.querySelectorAll(sel).forEach(el => {
    el.addEventListener("click", async ev => {
      ev.preventDefault();
      if (el.disabled || el.dataset.busy === "1") return;
      el.dataset.busy = "1";
      try { await fn(el, engKeyOf(el)); } finally { delete el.dataset.busy; }
    });
  });

  on("[data-ce-stage]", (el, key) => setEngineStage(actor, key, Number(el.dataset.ceStage)));
  on("[data-ce-step]", (el, key) => updateEngineCounter(actor, key, el.dataset.ceStep, Number(el.dataset.delta) || 0));
  on("[data-ce-pip]", (el, key) => {
    const cKey = el.dataset.cePip;
    const n = Number(el.dataset.val) || 0;
    const cur = Number(getEngineState(actor, key)?.counters?.[cKey]) || 0;
    return updateEngineCounter(actor, key, cKey, cur === n ? n - 1 : n, { exact: true });
  });
  on("[data-ce-toggle]", (el, key) => toggleEngineFlag(actor, key, el.dataset.ceToggle));
  on("[data-ce-spend]", (el, key) => spendEngineAction(actor, key, Number(el.dataset.ceSpend)));
  on("[data-ce-reset]", (_el, key) => resetEngineState(actor, key));
  on("[data-ce-list-del]", (el, key) => removeEngineListEntry(actor, key, el.dataset.ceListDel, Number(el.dataset.idx)));

  const submitList = async (listKey, cardEl, key) => {
    const inp = cardEl?.querySelector?.(`[data-ce-list-input="${listKey}"]`);
    const val = String(inp?.value || "").trim();
    if (!val) return;
    const res = await addEngineListEntry(actor, key, listKey, val);
    if (res?.ok && inp) inp.value = "";
  };

  on("[data-ce-list-add]", (el, key) => submitList(el.dataset.ceListAdd, el.closest("[data-ceng-key]"), key));
  deck.querySelectorAll("[data-ce-list-input]").forEach(inp => {
    inp.addEventListener("keydown", async ev => {
      if (ev.key !== "Enter") return;
      ev.preventDefault();
      ev.stopPropagation();
      const card = inp.closest("[data-ceng-key]");
      const key = card?.dataset?.cengKey || "";
      if (key) await submitList(inp.dataset.ceListInput, card, key);
    });
  });
}
