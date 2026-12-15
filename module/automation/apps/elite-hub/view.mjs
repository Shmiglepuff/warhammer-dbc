// module/automation/apps/elite-hub/view.mjs
// UI ApplicationV2 для Хаба Двигателей Элитных Архетипов (ленивое создание класса — безопасно в Node.js).

import { esc, clamp, hasActorTalentMatching } from "../../core/utils.mjs";
import { canEditActor, actorInstanceKey, sanitizeDomId } from "../../core/actor-access.mjs";
import {
  resolveEngineDef,
  getAvailableEngineDefs,
  getEngineDefsForActor
} from "./definitions.mjs";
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

let _coldTradeUiP = null;
const loadColdTradeUi = () => (_coldTradeUiP ??= import("./cold-trade-ui.mjs"));

let _EliteEngineHubClass = null;
const _openInstances = new Map();

function renderPipsHtml(counterKey, current, max, editable = true) {
  const safeMax = clamp(max, 0, 24);
  if (safeMax <= 0) return `<span class="wda-muted">0</span>`;
  let out = "";
  for (let i = 1; i <= safeMax; i++) {
    const on = i <= current;
    out += `<button type="button" class="wda-pip ${on ? "is-on" : ""}" data-wda-pip="${esc(counterKey)}" data-val="${i}" title="${i}/${safeMax}" aria-label="${esc(counterKey)} ${i} из ${safeMax}" ${!editable ? "disabled" : ""}></button>`;
  }
  return out;
}

function resolveAllowedEngineDef(engineKey, allowedDefs) {
  if (!engineKey || !Array.isArray(allowedDefs) || !allowedDefs.length) return null;
  const resolved = resolveEngineDef(engineKey);
  if (!resolved) return null;
  return allowedDefs.find(d => d.key === resolved.key) || null;
}

/**
 * Собрать класс ApplicationV2 для Хаба Элитных Двигателей.
 * Возвращает null, если globalThis.foundry.applications.api.ApplicationV2 недоступен (Node-тесты).
 */
export function createEliteEngineHubClass() {
  const Base = globalThis.foundry?.applications?.api?.ApplicationV2;
  if (!Base) return null;
  if (_EliteEngineHubClass) return _EliteEngineHubClass;

  class EliteEngineHub extends Base {
    static DEFAULT_OPTIONS = {
      id: "wda-elite-engine-hub",
      classes: ["warhammer-dbc", "wda-window", "wda-elite-hub"],
      window: {
        title: "Элитные Двигатели — Core Chaos & Кастом",
        resizable: true,
        icon: "fa-solid fa-crown"
      },
      position: { width: 760, height: 680 }
    };

    constructor(actor, opts = {}) {
      const instKey = actorInstanceKey(actor);
      super({ ...opts, id: instKey ? `wda-elite-hub-${sanitizeDomId(instKey)}` : "wda-elite-engine-hub" });
      this._actor = actor || null;
      this._actorKey = instKey;
      const allDefs = getAvailableEngineDefs();
      const actorDefs = actor ? getEngineDefsForActor(actor) : [];
      const initialDef = resolveAllowedEngineDef(opts.engineKey, allDefs)
        || actorDefs[0]
        || allDefs[0]
        || null;
      this._activeKey = initialDef?.key || "";
      this._ctCategory = "all";
      this._ctQuery = "";
      this._hooks = [];
      this._busy = false;
    }

    get title() {
      const name = this._actor?.name ? ` — ${this._actor.name}` : "";
      return `Элитные Двигатели${name}`;
    }

    _matchesThisActor(doc, { isDeleteToken = false } = {}) {
      if (!this._actor || !doc) return false;
      if (isDeleteToken) {
        return Boolean(
          this._actor.isToken
          && this._actor.token?.id
          && doc.id
          && doc.id === this._actor.token.id
        );
      }
      const myKey = actorInstanceKey(this._actor);
      const docKey = actorInstanceKey(doc);
      if (myKey && docKey && myKey === docKey) return true;
      const tokActorKey = doc.actor ? actorInstanceKey(doc.actor) : "";
      if (myKey && tokActorKey && myKey === tokActorKey) return true;
      if (this._actor.token?.id && doc.id && this._actor.token.id === doc.id) return true;
      return false;
    }

    _ensureHooks() {
      if (this._hooks.length > 0 || !globalThis.Hooks?.on) return;
      const onUpdate = (doc) => {
        if (!this._actor || !this.rendered) return;
        if (this._matchesThisActor(doc)) this.render();
      };
      const onDeleteActor = (doc) => {
        if (!this._actor) return;
        if (this._matchesThisActor(doc)) this.close();
      };
      const onDeleteToken = (doc) => {
        if (!this._actor) return;
        if (this._matchesThisActor(doc, { isDeleteToken: true })) this.close();
      };
      this._hooks.push(["updateActor", globalThis.Hooks.on("updateActor", onUpdate)]);
      this._hooks.push(["deleteActor", globalThis.Hooks.on("deleteActor", onDeleteActor)]);
      this._hooks.push(["deleteToken", globalThis.Hooks.on("deleteToken", onDeleteToken)]);
    }

    _cleanupHooks() {
      if (globalThis.Hooks?.off) {
        for (const [name, id] of this._hooks) {
          globalThis.Hooks.off(name, id);
        }
      }
      this._hooks = [];
    }

    _renderIfNoHook() {
      if (this._hooks.length === 0) this.render();
    }

    async _runAction(controlEl, fn) {
      if (this._busy) return;
      this._busy = true;
      const hasDisabledProp = controlEl != null && "disabled" in controlEl;
      const prevDisabled = hasDisabledProp ? Boolean(controlEl.disabled) : false;
      if (hasDisabledProp) controlEl.disabled = true;
      try {
        await fn();
      } finally {
        this._busy = false;
        if (hasDisabledProp && !prevDisabled) {
          controlEl.disabled = false;
        }
      }
    }

    _onClose(options) {
      this._cleanupHooks();
      const key = this._actorKey || actorInstanceKey(this._actor);
      if (key) _openInstances.delete(key);
      return super._onClose?.(options);
    }

    async close(options = {}) {
      this._cleanupHooks();
      const key = this._actorKey || actorInstanceKey(this._actor);
      if (key) _openInstances.delete(key);
      return super.close(options);
    }

    async _renderHTML() {
      this._ensureHooks();
      const actor = this._actor;
      if (!actor) {
        return `<div class="wda-shell"><div class="wda-empty">Выберите токен или актора, чтобы открыть Хаб Элитных Двигателей.</div></div>`;
      }

      const editable = canEditActor(actor);
      const actorDefs = getEngineDefsForActor(actor);
      const allDefs = getAvailableEngineDefs();
      const visibleDefs = actorDefs.length > 0 ? actorDefs : allDefs;

      const resolvedDef = resolveAllowedEngineDef(this._activeKey, allDefs) || visibleDefs[0];
      this._activeKey = resolvedDef.key;
      const def = resolvedDef;
      const state = getEngineState(actor, def.key);
      const isOwnedElite = actorDefs.some(d => d.key === def.key);

      const tabsHtml = visibleDefs.map(d => `
        <button type="button" class="wda-tab ${d.key === def.key ? "is-active" : ""}" data-wda-engine-tab="${esc(d.key)}">
          <i class="${esc(d.icon)}" aria-hidden="true"></i>
          <span>${esc(d.name)}</span>
        </button>`).join("");

      const allSelectHtml = actorDefs.length > 0
        ? `<select class="wda-select wda-engine-switcher" data-wda-switch-any aria-label="Открыть другой двигатель">
             <option value="">+ Все двигатели…</option>
             ${allDefs.map(d => `<option value="${esc(d.key)}" ${d.key === def.key ? "selected" : ""}>${esc(d.name)} (${esc(d.god)})</option>`).join("")}
           </select>`
        : "";

      const stageBarHtml = def.hasStages ? `
        <section class="wda-panel">
          <div class="wda-panel-head">
            <span class="wda-panel-title">Стадия Пакта</span>
            <span class="wda-badge">Стадия ${esc(state.stage)} / ${esc(def.maxStage)}</span>
          </div>
          <div class="wda-stage-bar">
            ${Array.from({ length: (def.maxStage ?? 5) + 1 }, (_, s) => `
              <button type="button" class="wda-stage-btn ${s === state.stage ? "is-active" : ""}" data-wda-stage="${s}" ${!editable ? "disabled" : ""}>
                Стадия ${s}
              </button>`).join("")}
          </div>
        </section>` : "";

      const capsHtml = (def.capLabels || []).length ? `
        <section class="wda-caps-grid">
          ${def.capLabels.map(cl => {
            const raw = state.caps[cl.key];
            const valText = (cl.prefix && typeof raw === "number" && raw > 0) ? `${cl.prefix}${raw}` : String(raw ?? "—");
            return `<div class="wda-cap-pill">
              <span class="wda-cap-lbl">${esc(cl.label)}</span>
              <strong class="wda-cap-val">${esc(valText)}</strong>
            </div>`;
          }).join("")}
        </section>` : "";

      const countersHtml = def.counters.map(cDef => {
        const curVal = state.counters[cDef.key] ?? 0;
        const maxVal = Number(state.caps[cDef.capKey]) || 0;
        return `
          <div class="wda-counter-row">
            <div class="wda-counter-meta">
              <strong>${esc(cDef.label)}</strong>
              <span class="wda-counter-num">${esc(curVal)} / ${esc(maxVal)}</span>
            </div>
            <div class="wda-counter-controls">
              <button type="button" class="wda-step-btn" data-wda-step="${esc(cDef.key)}" data-delta="-1" title="Уменьшить" ${!editable ? "disabled" : ""}>−</button>
              <div class="wda-pips">${renderPipsHtml(cDef.key, curVal, maxVal, editable)}</div>
              <button type="button" class="wda-step-btn" data-wda-step="${esc(cDef.key)}" data-delta="1" title="Увеличить" ${!editable ? "disabled" : ""}>+</button>
            </div>
          </div>`;
      }).join("");

      const togglesHtml = (def.toggles || []).map(tDef => {
        const on = Boolean(state.toggles[tDef.key]);
        const locked = def.hasStages && (tDef.minStage || 0) > state.stage;
        return `
          <div class="wda-toggle-row ${locked ? "is-locked" : ""}">
            <div class="wda-toggle-info">
              <strong>${esc(tDef.label)}</strong>
              ${tDef.hint ? `<small>${esc(tDef.hint)}</small>` : ""}
            </div>
            <button type="button" class="wda-toggle-btn ${on ? "is-on" : ""}" data-wda-toggle="${esc(tDef.key)}" ${locked || !editable ? "disabled" : ""}>
              ${locked ? `Стадия ${esc(tDef.minStage)}+` : (on ? "АКТИВНО" : "ВЫКЛ")}
            </button>
          </div>`;
      }).join("");

      const listsHtml = (def.lists || []).map(lDef => {
        const entries = state.lists[lDef.key] || [];
        const full = entries.length >= (lDef.max || 8);
        return `
          <section class="wda-panel wda-list-box">
            <div class="wda-panel-head">
              <span class="wda-panel-title">${esc(lDef.label)}</span>
              <span class="wda-badge">${esc(entries.length)} / ${esc(lDef.max)}</span>
            </div>
            <div class="wda-tags">
              ${entries.length
                ? entries.map((entry, idx) => `
                  <span class="wda-tag">
                    <span>${esc(entry)}</span>
                    <button type="button" class="wda-tag-del" data-wda-list-del="${esc(lDef.key)}" data-idx="${idx}" title="Удалить" ${!editable ? "disabled" : ""}>×</button>
                  </span>`).join("")
                : `<span class="wda-muted">Список пуст</span>`}
            </div>
            <div class="wda-list-add">
              <input type="text" class="wda-input" data-wda-list-input="${esc(lDef.key)}" placeholder="${esc(lDef.placeholder || "Добавить...")}" ${full || !editable ? "disabled" : ""}>
              <button type="button" class="wda-btn" data-wda-list-add="${esc(lDef.key)}" ${full || !editable ? "disabled" : ""}>Добавить</button>
            </div>
          </section>`;
      }).join("");

      const spendsHtml = def.spends.map((sp, idx) => {
        const cKey = sp.counter || def.primaryCounter;
        const cDef = def.counters.find(c => c.key === cKey);
        const curVal = Number(state.counters[cKey]) || 0;
        const cost = sp.cost != null ? Math.max(0, Number(sp.cost) || 0) : 1;
        const stageLocked = def.hasStages && (Number(sp.minStage) || 0) > state.stage;
        const talentLocked = Boolean(sp.requireTalent?.matcher && !hasActorTalentMatching(actor, sp.requireTalent.matcher));
        let extraLack = false;
        const extraBadges = [];
        const minReqHints = [];
        if (talentLocked) {
          minReqHints.push(`Требуется талант «${sp.requireTalent.label || "Тайный Контракт"}»`);
        }
        if (sp.minCounter) {
          for (const [mk, mv] of Object.entries(sp.minCounter)) {
            const mDef = def.counters.find(c => c.key === mk);
            const mNeed = Math.max(0, Number(mv) || 0);
            if ((Number(state.counters[mk]) || 0) < mNeed) {
              extraLack = true;
              minReqHints.push(`Требуется «${mDef?.label || mk}» ≥ ${mNeed}`);
            }
          }
        }
        if (sp.extraCost) {
          for (const [ek, ev] of Object.entries(sp.extraCost)) {
            const eDef = def.counters.find(c => c.key === ek);
            if ((Number(state.counters[ek]) || 0) < Number(ev)) extraLack = true;
            extraBadges.push(`${ev} ${eDef?.label || ek}`);
          }
        }
        const disabled = !editable || stageLocked || talentLocked || (cost > 0 && curVal < cost) || extraLack;
        const badgeParts = [];
        if (cost > 0) badgeParts.push(`${cost} ${cDef?.label || cKey}`);
        badgeParts.push(...extraBadges);
        const costBadge = badgeParts.length ? badgeParts.join(" + ") : "Свободно / Тактика";
        return `
          <button type="button" class="wda-spend-btn ${disabled ? "is-disabled" : ""}" data-wda-spend="${idx}" ${disabled ? "disabled" : ""}>
            <div class="wda-spend-head">
              <strong>${esc(sp.name)}</strong>
              <span class="wda-cost-badge">${esc(costBadge)}</span>
            </div>
            <div class="wda-spend-desc">${esc(sp.text)}</div>
            ${stageLocked ? `<div class="wda-stage-lock">Требуется Стадия Пакта ${esc(sp.minStage)}</div>` : ""}
            ${minReqHints.length ? `<div class="wda-stage-lock">${esc(minReqHints.join(" · "))}</div>` : ""}
          </button>`;
      }).join("");

      const coldTradeHtml = def.slug === "cold-trader"
        ? (await loadColdTradeUi()).renderColdTradeCatalogSection(actor, state, { category: this._ctCategory, query: this._ctQuery, editable })
        : "";

      return `
        <div class="wda-shell wda-theme-${esc(def.theme || "chaos")}">
          <header class="wda-header">
            <div class="wda-title-block">
              <div class="wda-title-main">
                <i class="${esc(def.icon)}" aria-hidden="true"></i>
                <span>${esc(def.name)}</span>
                <span class="wda-actor-chip">${esc(actor.name)}</span>
              </div>
              <div class="wda-subtitle">${esc(def.subtitle)}${!isOwnedElite ? " · (предпросмотр)" : ""}${!editable ? " · только чтение" : ""}</div>
            </div>
            <div class="wda-header-actions">${allSelectHtml}</div>
          </header>

          <nav class="wda-tabs" role="tablist">${tabsHtml}</nav>

          <div class="wda-scroll">
            ${stageBarHtml}
            ${capsHtml}
            <section class="wda-panel">
              <div class="wda-panel-head">
                <span class="wda-panel-title">Счётчики ресурсов</span>
              </div>
              <div class="wda-counters">${countersHtml}</div>
              ${togglesHtml ? `<div class="wda-toggles">${togglesHtml}</div>` : ""}
            </section>
            ${listsHtml}
            <section class="wda-panel">
              <div class="wda-panel-head">
                <span class="wda-panel-title">Траты и Способности</span>
              </div>
              <div class="wda-spend-list">${spendsHtml}</div>
            </section>
            ${coldTradeHtml}
          </div>

          <footer class="wda-footer">
            <button type="button" class="wda-btn wda-btn-warn" data-wda-reset ${!editable ? "disabled" : ""}>
              <i class="fa-solid fa-rotate-left" aria-hidden="true"></i> Сброс ресурсов
            </button>
            <button type="button" class="wda-btn" data-wda-close>Закрыть</button>
          </footer>
        </div>`;
    }

    _replaceHTML(result, content) {
      const prevScrollTop = content.querySelector(".wda-scroll")?.scrollTop ?? 0;
      content.innerHTML = result;
      const nextScroll = content.querySelector(".wda-scroll");
      if (nextScroll && prevScrollTop > 0) nextScroll.scrollTop = prevScrollTop;
    }

    _onRender() {
      const root = this.element;
      if (!root || !this._actor) return;
      const actor = this._actor;
      const key = this._activeKey;
      const allowedDefs = getAvailableEngineDefs();

      root.querySelectorAll("[data-wda-engine-tab]").forEach(btn => {
        btn.addEventListener("click", (ev) => {
          ev.preventDefault();
          const chosen = resolveAllowedEngineDef(btn.dataset.wdaEngineTab, allowedDefs);
          if (!chosen) return;
          this._activeKey = chosen.key;
          this.render();
        });
      });

      root.querySelector("[data-wda-switch-any]")?.addEventListener("change", (ev) => {
        const nextKey = ev.currentTarget.value;
        const chosen = resolveAllowedEngineDef(nextKey, allowedDefs);
        if (chosen) {
          this._activeKey = chosen.key;
          this.render();
        }
      });

      root.querySelectorAll("[data-wda-stage]").forEach(btn => {
        btn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          if (btn.disabled) return;
          await this._runAction(btn, async () => {
            await setEngineStage(actor, key, Number(btn.dataset.wdaStage));
            this._renderIfNoHook();
          });
        });
      });

      root.querySelectorAll("[data-wda-pip]").forEach(btn => {
        btn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          if (btn.disabled) return;
          await this._runAction(btn, async () => {
            const cKey = btn.dataset.wdaPip;
            const clickedVal = Number(btn.dataset.val);
            const curVal = getEngineState(actor, key)?.counters?.[cKey] ?? 0;
            const targetVal = curVal === clickedVal ? clickedVal - 1 : clickedVal;
            await updateEngineCounter(actor, key, cKey, targetVal, { exact: true });
            this._renderIfNoHook();
          });
        });
      });

      root.querySelectorAll("[data-wda-step]").forEach(btn => {
        btn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          if (btn.disabled) return;
          await this._runAction(btn, async () => {
            await updateEngineCounter(actor, key, btn.dataset.wdaStep, Number(btn.dataset.delta));
            this._renderIfNoHook();
          });
        });
      });

      root.querySelectorAll("[data-wda-toggle]").forEach(btn => {
        btn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          if (btn.disabled) return;
          await this._runAction(btn, async () => {
            await toggleEngineFlag(actor, key, btn.dataset.wdaToggle);
            this._renderIfNoHook();
          });
        });
      });

      root.querySelectorAll("[data-wda-list-add]").forEach(btn => {
        btn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          if (btn.disabled) return;
          const lKey = btn.dataset.wdaListAdd;
          const inp = root.querySelector(`[data-wda-list-input="${lKey}"]`);
          if (!inp?.value?.trim()) return;
          await this._runAction(btn, async () => {
            await addEngineListEntry(actor, key, lKey, inp.value);
            this._renderIfNoHook();
          });
        });
      });

      root.querySelectorAll("[data-wda-list-input]").forEach(inp => {
        inp.addEventListener("keydown", async (ev) => {
          if (ev.key !== "Enter") return;
          ev.preventDefault();
          const lKey = inp.dataset.wdaListInput;
          if (!inp.value.trim()) return;
          const addBtn = root.querySelector(`[data-wda-list-add="${lKey}"]`);
          await this._runAction(addBtn || inp, async () => {
            await addEngineListEntry(actor, key, lKey, inp.value);
            this._renderIfNoHook();
          });
        });
      });

      root.querySelectorAll("[data-wda-list-del]").forEach(btn => {
        btn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          if (btn.disabled) return;
          await this._runAction(btn, async () => {
            await removeEngineListEntry(actor, key, btn.dataset.wdaListDel, Number(btn.dataset.idx));
            this._renderIfNoHook();
          });
        });
      });

      root.querySelectorAll("[data-wda-spend]").forEach(btn => {
        btn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          if (btn.disabled) return;
          await this._runAction(btn, async () => {
            await spendEngineAction(actor, key, Number(btn.dataset.wdaSpend));
            this._renderIfNoHook();
          });
        });
      });

      root.querySelectorAll("[data-wda-ct-cat]").forEach(btn => {
        btn.addEventListener("click", (ev) => {
          ev.preventDefault();
          this._ctCategory = btn.dataset.wdaCtCat || "all";
          this.render();
        });
      });

      const ctSearch = root.querySelector("[data-wda-ct-search]");
      if (ctSearch) {
        ctSearch.addEventListener("input", () => {
          this._ctQuery = ctSearch.value || "";
          const q = this._ctQuery.trim().toLowerCase();
          root.querySelectorAll("[data-wda-ct-lot]").forEach(card => {
            const show = !q || (card.textContent || "").toLowerCase().includes(q);
            card.style.display = show ? "" : "none";
          });
        });
      }

      root.querySelector("[data-wda-ct-lead]")?.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const btn = ev.currentTarget;
        await this._runAction(btn, async () => {
          const { rollAndPostColdTradeLead } = await loadColdTradeUi();
          await rollAndPostColdTradeLead(actor, getEngineState(actor, key), { category: this._ctCategory });
        });
      });

      root.querySelectorAll("[data-wda-ct-chat]").forEach(btn => {
        btn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          await this._runAction(btn, async () => {
            const { postColdTradeLotToChat } = await loadColdTradeUi();
            await postColdTradeLotToChat(actor, btn.dataset.wdaCtChat, getEngineState(actor, key));
          });
        });
      });

      root.querySelectorAll("[data-wda-ct-grant]").forEach(btn => {
        btn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          if (btn.disabled) return;
          await this._runAction(btn, async () => {
            const { grantColdTradeLotToActor } = await loadColdTradeUi();
            await grantColdTradeLotToActor(actor, btn.dataset.wdaCtGrant, getEngineState(actor, key));
          });
        });
      });

      root.querySelectorAll("[data-wda-ct-contract]").forEach(btn => {
        btn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          if (btn.disabled) return;
          await this._runAction(btn, async () => {
            const { executeSecretContractForLot } = await loadColdTradeUi();
            await executeSecretContractForLot(actor, btn.dataset.wdaCtContract, getEngineState(actor, key));
            this._renderIfNoHook();
          });
        });
      });

      const resetBtn = root.querySelector("[data-wda-reset]");
      resetBtn?.addEventListener("click", async (ev) => {
        ev.preventDefault();
        if (resetBtn.disabled) return;
        await this._runAction(resetBtn, async () => {
          await resetEngineState(actor, key);
          this._renderIfNoHook();
        });
      });

      root.querySelector("[data-wda-close]")?.addEventListener("click", (ev) => {
        ev.preventDefault();
        this.close();
      });
    }
  }

  _EliteEngineHubClass = EliteEngineHub;
  return _EliteEngineHubClass;
}

/**
 * Открыть Хаб Элитных Двигателей для указанного (или активного) актора.
 */
export function openEliteEngineHub(actor = null, opts = {}) {
  const target = actor
    || globalThis.canvas?.tokens?.controlled?.[0]?.actor
    || globalThis.game?.user?.character
    || null;
  if (!target) {
    globalThis.ui?.notifications?.warn?.("Выберите токен или назначьте персонажа для открытия Элитного Двигателя.");
    return null;
  }
  const HubClass = createEliteEngineHubClass();
  if (!HubClass) return null;

  const instKey = actorInstanceKey(target);
  let inst = instKey ? _openInstances.get(instKey) : null;
  if (!inst) {
    inst = new HubClass(target, opts);
    if (instKey) _openInstances.set(instKey, inst);
  } else {
    inst._actor = target;
    inst._actorKey = instKey;
    const allowedDefs = getAvailableEngineDefs();
    const chosen = resolveAllowedEngineDef(opts.engineKey, allowedDefs);
    if (chosen) {
      inst._activeKey = chosen.key;
    }
  }
  inst.render({ force: true });
  return inst;
}
