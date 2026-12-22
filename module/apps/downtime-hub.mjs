// module/apps/downtime-hub.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Единый центр Межсессионки и Варп-перелёта (Warhammer DBC · ApplicationV2).
//  Синхронизирован через `downtimeState` (module/apps/downtime/store.mjs).
// ════════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/html.mjs";
import { ensureStyle } from "../helpers/lazy-css.mjs";
import { captureScroll } from "../helpers/scroll-keeper.mjs";
import { decorateCogFrame } from "../sheets/v2/legacy-sheet.mjs";
import { loadCraftProjects } from "./craft/store.mjs";
import {
  DOWNTIME_ACTIVITIES,
  DOWNTIME_ACTIVITY_LIST,
  WARP_SEVERITY_META,
  effectiveAssignmentShifts,
  computeTransitSummary
} from "./downtime/engine.mjs";
import {
  loadDowntimeState,
  saveDowntimeState,
  canEditDowntimeAssignment,
  registerDowntimeRefresher,
  unregisterDowntimeRefresher
} from "./downtime/store.mjs";
import { listRetinueMembers, executeDowntimeCycle } from "./downtime/execute.mjs";

const BaseApp = globalThis.foundry?.applications?.api?.ApplicationV2 || class {};

function _defaultPos() {
  const vw = globalThis.innerWidth || 1280;
  const vh = globalThis.innerHeight || 900;
  return {
    width: Math.min(1080, Math.max(660, vw - 60)),
    height: Math.min(760, Math.max(520, vh - 60))
  };
}

function _listWorldActors() {
  const all = globalThis.game?.actors?.contents || [...(globalThis.game?.actors || [])];
  const isGM = Boolean(globalThis.game?.user?.isGM);
  const chars = [];
  const ships = [];
  const vehicles = [];
  for (const a of all) {
    if (!a) continue;
    const vis = isGM || a.isOwner || a.hasPlayerOwner || a.system?.shipRelation === "player";
    if (!vis) continue;
    if (a.type === "character") chars.push(a);
    else if (a.type === "ship") ships.push(a);
    else if (a.type === "vehicle") vehicles.push(a);
  }
  const byName = (a, b) => String(a.name || "").localeCompare(String(b.name || ""), "ru");
  chars.sort(byName);
  ships.sort(byName);
  vehicles.sort(byName);
  return { chars, ships, vehicles };
}

export class DowntimeHubApp extends BaseApp {
  static DEFAULT_OPTIONS = {
    id: "wh-downtime-hub",
    classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-downtime"],
    position: _defaultPos(),
    window: {
      title: "Межсессионка и Варп-перелёт",
      resizable: true,
      icon: "fa-solid fa-hourglass-half"
    }
  };

  constructor(options = {}) {
    super(globalThis.foundry?.utils?.mergeObject?.({ position: _defaultPos() }, options, { inplace: false }) || options);
    this._state = loadDowntimeState();
    this._draft = {
      actorKey: "",
      kind: "craft",
      targetLabel: "",
      projectId: "",
      shifts: 0,
      note: ""
    };
    this._editingId = "";
    this._busy = false;
    this._onWorldSync = () => {
      this._state = loadDowntimeState();
      if (this.rendered) this.render();
    };
    registerDowntimeRefresher(this._onWorldSync);
    this._applyLaunchOptions(options);
  }

  _applyLaunchOptions(options = {}) {
    if (!options || typeof options !== "object") return;
    let changed = false;
    if (options.mode === "warp" || options.mode === "downtime") {
      this._state.mode = options.mode;
      changed = true;
    }
    if (Number.isFinite(Number(options.days)) && Number(options.days) >= 1) {
      this._state.days = Math.max(1, Math.min(365, Math.round(Number(options.days))));
      changed = true;
    }
    if (typeof options.shipId === "string" && options.shipId) {
      this._state.shipId = options.shipId;
      changed = true;
    }
    if (typeof options.title === "string" && options.title.trim()) {
      this._state.title = options.title.trim().slice(0, 120);
      changed = true;
    }
    if (typeof options.gellerActive === "boolean") {
      this._state.gellerActive = options.gellerActive;
      changed = true;
    }
    if (typeof options.hasNavigator === "boolean") {
      this._state.hasNavigator = options.hasNavigator;
      changed = true;
    }
    if (changed && globalThis.game?.user?.isGM) {
      saveDowntimeState(this._state).catch(err => console.warn("warhammer-dbc | downtime init save:", err));
    }
  }

  _onClose(options) {
    unregisterDowntimeRefresher(this._onWorldSync);
    return super._onClose?.(options);
  }

  async _renderHTML() {
    await ensureStyle("downtime");
    const st = this._state;
    const user = globalThis.game?.user;
    const isGM = Boolean(user?.isGM);
    const { chars, ships, vehicles } = _listWorldActors();
    const retinue = listRetinueMembers();
    const craftProjects = loadCraftProjects();
    const isWarp = st.mode === "warp";
    const summary = computeTransitSummary({
      days: st.days,
      warpTransit: isWarp,
      gellerActive: st.gellerActive,
      hasNavigator: st.hasNavigator,
      assignments: st.assignments.filter(a => !a.done)
    });

    if (st.shipId && !ships.some(s => s.id === st.shipId)) st.shipId = "";

    const shipOpts = [
      `<option value="">— без корабля —</option>`,
      ...ships.map(s => `<option value="${esc(s.id)}" ${s.id === st.shipId ? "selected" : ""}>${esc(s.name)} (HI ${Number(s.system?.hullIntegrity?.value) || 0}/${Number(s.system?.derived?.hullIntegrityMax || s.system?.hullIntegrity?.max) || 0})</option>`)
    ].join("");

    const actorOpts = [
      chars.length ? `<optgroup label="Персонажи">${chars.map(a => `<option value="actor:${esc(a.id)}" ${this._draft.actorKey === `actor:${a.id}` ? "selected" : ""}>${esc(a.name)}</option>`).join("")}</optgroup>` : "",
      ships.length ? `<optgroup label="Корабли">${ships.map(a => `<option value="actor:${esc(a.id)}" ${this._draft.actorKey === `actor:${a.id}` ? "selected" : ""}>🚀 ${esc(a.name)}</option>`).join("")}</optgroup>` : "",
      vehicles.length ? `<optgroup label="Техника">${vehicles.map(a => `<option value="actor:${esc(a.id)}" ${this._draft.actorKey === `actor:${a.id}` ? "selected" : ""}>⚙ ${esc(a.name)}</option>`).join("")}</optgroup>` : "",
      retinue.length ? `<optgroup label="Свита">${retinue.map(m => `<option value="retinue:${esc(m.id)}" ${this._draft.actorKey === `retinue:${m.id}` ? "selected" : ""}>★ ${esc(m.name)} (Лояльн. ${Number(m.loyalty) || 75})</option>`).join("")}</optgroup>` : ""
    ].filter(Boolean).join("");

    const kindOpts = DOWNTIME_ACTIVITY_LIST.map(a =>
      `<option value="${esc(a.key)}" ${this._draft.kind === a.key ? "selected" : ""}>${esc(a.label)} (${a.daysPerShift} дн./см.)</option>`
    ).join("");

    const showProjSelect = this._draft.kind === "craft" || this._draft.kind === "biolab";
    const projOpts = [
      `<option value="">— без привязки к Мастерской —</option>`,
      ...craftProjects.filter(p => (p.mode === "bio") === (this._draft.kind === "biolab")).map(p => `<option value="${esc(p.id)}" ${this._draft.projectId === p.id ? "selected" : ""}>${esc(p.title || p.bioImplant || `Проект ${p.id}`)} (${esc(p.mode)})</option>`)
    ].join("");

    const cardsHtml = st.assignments.length
      ? st.assignments.map(a => {
        const def = DOWNTIME_ACTIVITIES[a.kind] || DOWNTIME_ACTIVITIES.craft;
        const effShifts = effectiveAssignmentShifts(a, st.days);
        const canEdit = canEditDowntimeAssignment(a, user);
        const proj = a.projectId ? craftProjects.find(p => p.id === a.projectId) : null;
        const projBadge = proj ? `<span class="dh-pill is-proj"><i class="fa-solid fa-link"></i> ${esc(proj.title || proj.bioImplant || proj.id)}</span>` : "";
        const targetHtml = a.targetLabel ? `<span class="dh-card-target">${esc(a.targetLabel)}</span>` : "";
        const noteHtml = a.note ? `<div class="dh-card-note">${esc(a.note)}</div>` : "";
        return `<article class="dh-card ${a.done ? "is-done" : ""}" data-asg-id="${esc(a.id)}">
          <div class="dh-card-ico"><i class="${esc(def.icon)}"></i></div>
          <div class="dh-card-body">
            <div class="dh-card-top">
              <b class="dh-card-actor">${esc(a.actorName || "Исполнитель")}</b>
              <span class="dh-pill">${esc(def.short)}</span>
              <span class="dh-pill is-num">${effShifts} см.</span>
              ${projBadge}
            </div>
            ${targetHtml}
            ${noteHtml}
          </div>
          <div class="dh-card-acts">
            ${canEdit ? `<button type="button" class="cg-raw dh-ico-btn ${a.done ? "is-ok" : ""}" data-dh-act="toggle-done" data-asg-id="${esc(a.id)}" data-tooltip="${a.done ? "Вернуть в работу" : "Отметить выполненным"}"><i class="fa-solid ${a.done ? "fa-circle-check" : "fa-circle"}"></i></button>` : ""}
            ${canEdit ? `<button type="button" class="cg-raw dh-ico-btn" data-dh-act="edit-asg" data-asg-id="${esc(a.id)}" data-tooltip="Редактировать назначение"><i class="fa-solid fa-pen"></i></button>` : ""}
            ${canEdit ? `<button type="button" class="cg-raw dh-ico-btn is-del" data-dh-act="del-asg" data-asg-id="${esc(a.id)}" data-tooltip="Удалить назначение"><i class="fa-solid fa-xmark"></i></button>` : ""}
          </div>
        </article>`;
      }).join("")
      : `<div class="dh-empty">Добавьте назначения для персонажей, корабля или свиты ниже — затем ГМ прокрутит весь цикл одной кнопкой.</div>`;

    const actorLoadHtml = Object.values(summary.shiftsByActor).length
      ? Object.values(summary.shiftsByActor).map(x =>
        `<div class="dh-load-row ${x.overloaded ? "is-warn" : ""}">
          <span>${esc(x.actorName)}</span>
          <b>${x.totalShifts} см. · ${x.totalDays} дн. (${x.assignmentCount})</b>
        </div>`
      ).join("")
      : `<div class="dh-empty is-sm">Пока нет активных исполнителей.</div>`;

    const historyHtml = st.history.length
      ? st.history.map(h => {
        const sev = WARP_SEVERITY_META[h.worstSeverity] || WARP_SEVERITY_META.calm;
        return `<div class="dh-hist-row">
          <div class="dh-hist-top">
            <span class="dh-hist-mode ${h.mode === "warp" ? "is-warp" : ""}">${h.mode === "warp" ? "✦ Варп" : "⏳ Цикл"}</span>
            <b>${esc(h.title)}</b>
            <em>${h.days} дн. · ${h.totalShifts} см.</em>
            ${h.mode === "warp" ? `<span class="dh-sev is-${esc(sev.key)}">${esc(sev.label)}</span>` : ""}
          </div>
          ${h.summary ? `<div class="dh-hist-sum">${esc(h.summary)}</div>` : ""}
          <div class="dh-hist-foot">${esc(h.dateLabel || "")}${h.shipName ? ` · ${esc(h.shipName)}` : ""}</div>
        </div>`;
      }).join("")
      : `<div class="dh-empty is-sm">Журнал циклов пуст.</div>`;

    const dayPresets = [3, 7, 14, 30].map(d =>
      `<button type="button" class="cg-raw dh-preset ${st.days === d ? "is-on" : ""}" data-dh-days="${d}" ${isGM ? "" : "disabled"}>${d} дн.</button>`
    ).join("");

    return `<div class="dh-root ${isWarp ? "is-warp" : "is-downtime"}">
      <header class="dh-head">
        <div class="dh-head-row">
          <div class="dh-mode-seg" role="tablist" aria-label="Режим цикла">
            <button type="button" class="cg-raw dh-mode-btn ${!isWarp ? "is-on" : ""}" data-dh-mode="downtime" ${isGM ? "" : "disabled"}><i class="fa-solid fa-hourglass-half"></i> Межсессионка</button>
            <button type="button" class="cg-raw dh-mode-btn ${isWarp ? "is-on" : ""}" data-dh-mode="warp" ${isGM ? "" : "disabled"}><i class="fa-solid fa-star-of-life"></i> Варп-перелёт</button>
          </div>
          <input type="text" class="dh-title-inp" data-dh-field="title" value="${esc(st.title)}" placeholder="Название цикла / маршрута…" ${isGM ? "" : "disabled"} aria-label="Название цикла"/>
          <div class="dh-days-box">
            <label><span>Дней</span><input type="number" inputmode="numeric" data-dh-field="days" value="${st.days}" min="1" max="365" ${isGM ? "" : "disabled"}/></label>
            <div class="dh-presets">${dayPresets}</div>
          </div>
        </div>
        <div class="dh-head-row is-sub">
          <label class="dh-ship-sel"><span>Корабль</span><select data-dh-field="shipId" ${isGM ? "" : "disabled"}>${shipOpts}</select></label>
          <div class="dh-warp-toggles">
            <button type="button" class="cg-raw dh-toggle ${st.gellerActive ? "is-ok" : "is-danger"}" data-dh-act="toggle-geller" ${isGM ? "" : "disabled"} data-tooltip="Состояние генератора поля Геллера во время перехода">
              <i class="fa-solid ${st.gellerActive ? "fa-shield-halved" : "fa-triangle-exclamation"}"></i> Геллер: ${st.gellerActive ? "ВКЛ" : "ОТКЛ"}
            </button>
            <button type="button" class="cg-raw dh-toggle ${st.hasNavigator ? "is-ok" : "is-warn"}" data-dh-act="toggle-nav" ${isGM ? "" : "disabled"} data-tooltip="Наличие Навигатора на мостике">
              <i class="fa-solid ${st.hasNavigator ? "fa-eye" : "fa-eye-slash"}"></i> Навигатор: ${st.hasNavigator ? "ЕСТЬ" : "НЕТ"}
            </button>
          </div>
        </div>
      </header>

      <section class="dh-kpis">
        <div class="dh-kpi"><span>Длительность</span><b>${summary.days} <small>дн.</small></b></div>
        <div class="dh-kpi"><span>Всего смен</span><b>${summary.totalShifts} <small>(${summary.totalAssignments} зад.)</small></b></div>
        <div class="dh-kpi"><span>Припасы</span><b>${summary.suppliesUsed} <small>ед. / ${summary.rationDays} чел.-дн.</small></b></div>
        <div class="dh-kpi is-risk-${esc(summary.warpRiskTier)}"><span>Варп-риск</span><b>${esc(summary.warpRiskLabel)} <small>${isWarp ? `${summary.warpEventRolls} броск.` : "—"}</small></b></div>
      </section>

      <div class="dh-grid">
        <section class="dh-col-main">
          <div class="dh-sec-h">
            <span><i class="fa-solid fa-list-check"></i> Назначения команды (${st.assignments.length})</span>
            ${isGM && st.assignments.some(a => a.done) ? `<button type="button" class="cg-raw dh-mini-btn" data-dh-act="reset-done"><i class="fa-solid fa-rotate-left"></i> Сбросить отметки</button>` : ""}
          </div>
          <div class="dh-cards" data-scroll-key="cards">${cardsHtml}</div>

          <form class="dh-composer" data-dh-composer="1">
            <div class="dh-comp-head">${this._editingId ? "Редактировать назначение" : "Добавить назначение"}</div>
            <div class="dh-comp-row">
              <label><span>Исполнитель</span><select data-dh-draft="actorKey">${actorOpts || `<option value="">— нет актёров —</option>`}</select></label>
              <label><span>Деятельность</span><select data-dh-draft="kind">${kindOpts}</select></label>
              <label class="dh-sm"><span>Смен (0=авто)</span><input type="number" inputmode="numeric" data-dh-draft="shifts" value="${Number(this._draft.shifts) || 0}" min="0" max="180"/></label>
            </div>
            <div class="dh-comp-row">
              ${showProjSelect ? `<label><span>Проект Мастерской</span><select data-dh-draft="projectId">${projOpts}</select></label>` : ""}
              <label><span>Цель / объект</span><input type="text" data-dh-draft="targetLabel" value="${esc(this._draft.targetLabel)}" placeholder="Плазмаган, дело №4, отсек двигателя…"/></label>
              <label><span>Заметка</span><input type="text" data-dh-draft="note" value="${esc(this._draft.note)}" placeholder="Комментарий для журнала…"/></label>
            </div>
            <div class="dh-comp-acts">
              <button type="button" class="cg-raw dh-btn-pri" data-dh-act="save-asg"><i class="fa-solid ${this._editingId ? "fa-check" : "fa-plus"}"></i> ${this._editingId ? "Сохранить" : "Добавить"}</button>
              ${this._editingId ? `<button type="button" class="cg-raw dh-mini-btn" data-dh-act="cancel-edit">Отмена</button>` : ""}
            </div>
          </form>
        </section>

        <aside class="dh-col-side">
          <div class="dh-panel">
            <div class="dh-sec-h"><span><i class="fa-solid fa-gauge-high"></i> Нагрузка и выполнение</span></div>
            <div class="dh-load-list">${actorLoadHtml}</div>
            ${summary.overloadedCount > 0 ? `<div class="dh-warn-box"><i class="fa-solid fa-triangle-exclamation"></i> Перегруз смен у ${summary.overloadedCount} исполн.</div>` : ""}
            <button type="button" class="cg-raw dh-exec-btn" data-dh-act="execute" ${isGM && !this._busy ? "" : "disabled"}>
              <i class="fa-solid ${isWarp ? "fa-rocket" : "fa-play"}"></i> ${isWarp ? "Прокрутить варп-перелёт" : "Прокрутить цикл"}
            </button>
            ${!isGM ? `<div class="dh-hint">Запуск цикла и броски Варпа доступны только Ведущему. Вы можете редактировать назначения своих персонажей.</div>` : ""}
          </div>

          <div class="dh-panel dh-hist-panel">
            <div class="dh-sec-h"><span><i class="fa-solid fa-scroll"></i> История циклов (${st.history.length}/30)</span></div>
            <div class="dh-hist-list" data-scroll-key="history">${historyHtml}</div>
          </div>
        </aside>
      </div>
    </div>`;
  }

  _replaceHTML(result, content) {
    const restore = captureScroll(content);
    content.innerHTML = result;
    restore();
  }

  async _onRender(context, options) {
    await super._onRender?.(context, options);
    const el = this.element;
    if (!el) return;
    decorateCogFrame(el);
    this._bindEvents(el);
  }

  _bindEvents(el) {
    if (el.dataset.dhBound === "1") return;
    el.dataset.dhBound = "1";

    el.addEventListener("change", (ev) => {
      const fEl = ev.target?.closest?.("[data-dh-field]");
      if (fEl && el.contains(fEl)) {
        if (!globalThis.game?.user?.isGM) return;
        const field = fEl.dataset.dhField;
        if (field === "days") this._state.days = Math.max(1, Math.min(365, Math.round(Number(fEl.value) || 7)));
        else if (field === "title") this._state.title = String(fEl.value || "").trim().slice(0, 120);
        else if (field === "shipId") this._state.shipId = String(fEl.value || "");
        saveDowntimeState(this._state);
        this.render();
        return;
      }

      const dEl = ev.target?.closest?.("[data-dh-draft]");
      if (dEl && el.contains(dEl)) {
        const key = dEl.dataset.dhDraft;
        this._draft[key] = key === "shifts" ? Math.max(0, Math.min(180, Math.round(Number(dEl.value) || 0))) : String(dEl.value || "");
        if (key === "kind") this.render();
      }
    });

    el.addEventListener("input", (ev) => {
      const dEl = ev.target?.closest?.("[data-dh-draft]");
      if (!dEl || !el.contains(dEl)) return;
      const key = dEl.dataset.dhDraft;
      if (key === "targetLabel" || key === "note") this._draft[key] = String(dEl.value || "");
    });

    el.addEventListener("click", (ev) => {
      const btn = ev.target?.closest?.("button");
      if (!btn || !el.contains(btn) || btn.disabled) return;

      if (btn.dataset.dhMode) {
        if (!globalThis.game?.user?.isGM) return;
        this._state.mode = btn.dataset.dhMode === "warp" ? "warp" : "downtime";
        saveDowntimeState(this._state);
        this.render();
        return;
      }
      if (btn.dataset.dhDays) {
        if (!globalThis.game?.user?.isGM) return;
        this._state.days = Math.max(1, Math.min(365, Number(btn.dataset.dhDays) || 7));
        saveDowntimeState(this._state);
        this.render();
        return;
      }

      const act = btn.dataset.dhAct;
      if (!act) return;
      if (act === "toggle-geller") {
        this._state.gellerActive = !this._state.gellerActive;
        saveDowntimeState(this._state);
        this.render();
      } else if (act === "toggle-nav") {
        this._state.hasNavigator = !this._state.hasNavigator;
        saveDowntimeState(this._state);
        this.render();
      } else if (act === "save-asg") {
        this._saveDraftAssignment(el);
      } else if (act === "cancel-edit") {
        this._editingId = "";
        this._draft = { actorKey: "", kind: "craft", targetLabel: "", projectId: "", shifts: 0, note: "" };
        this.render();
      } else if (act === "edit-asg") {
        this._startEditAssignment(btn.dataset.asgId);
      } else if (act === "del-asg") {
        this._deleteAssignment(btn.dataset.asgId);
      } else if (act === "toggle-done") {
        this._toggleAssignmentDone(btn.dataset.asgId);
      } else if (act === "reset-done") {
        this._state.assignments = this._state.assignments.map(a => ({ ...a, done: false }));
        saveDowntimeState(this._state);
        this.render();
      } else if (act === "execute") {
        this._executeCycle().catch(err => {
          console.error("warhammer-dbc | Downtime execute:", err);
          globalThis.ui?.notifications?.error?.(`Межсессионка: ${err?.message || "ошибка выполнения цикла"}`);
        });
      }
    });
  }

  _resolveActorChoice(actorKey) {
    const raw = String(actorKey || "");
    if (raw.startsWith("actor:")) {
      const id = raw.slice(6);
      const a = globalThis.game?.actors?.get?.(id);
      return { actorId: id, actorName: a?.name || "Персонаж" };
    }
    if (raw.startsWith("retinue:")) {
      const id = raw.slice(8);
      const m = listRetinueMembers().find(x => x.id === id);
      return { actorId: id, actorName: m?.name || "Свита" };
    }
    return { actorId: "", actorName: "Отряд" };
  }

  _saveDraftAssignment(el) {
    const form = el.querySelector("[data-dh-composer]");
    const read = (k) => form?.querySelector(`[data-dh-draft="${k}"]`)?.value ?? this._draft[k] ?? "";
    const actorKey = String(read("actorKey") || "");
    const kind = String(read("kind") || "craft");
    const targetLabel = String(read("targetLabel") || "").trim();
    const projectId = ["biolab", "craft"].includes(kind) ? String(read("projectId") || "").trim() : "";
    if (projectId && !loadCraftProjects().some(p => p.id === projectId && (p.mode === "bio") === (kind === "biolab"))) {
      return ui.notifications?.warn("Выберите проект подходящего типа.");
    }
    const note = String(read("note") || "").trim();
    const shifts = Math.max(0, Math.min(180, Math.round(Number(read("shifts")) || 0)));
    const { actorId, actorName } = this._resolveActorChoice(actorKey);

    const candidate = {
      id: this._editingId || `asg-${globalThis.foundry?.utils?.randomID?.(8) || Math.random().toString(36).slice(2, 10)}`,
      actorId,
      actorName,
      kind,
      targetLabel,
      projectId,
      note,
      shifts,
      done: false,
      createdBy: globalThis.game?.user?.id || ""
    };
    if (!canEditDowntimeAssignment(candidate, globalThis.game?.user)) {
      globalThis.ui?.notifications?.warn?.("Вы можете назначать задачи только своим персонажам.");
      return;
    }

    const list = [...this._state.assignments];
    const idx = this._editingId ? list.findIndex(a => a.id === this._editingId) : -1;
    if (idx >= 0) list[idx] = { ...list[idx], ...candidate, done: list[idx].done };
    else list.push(candidate);

    this._state.assignments = list;
    this._editingId = "";
    this._draft = { actorKey, kind, targetLabel: "", projectId: "", shifts: 0, note: "" };
    saveDowntimeState(this._state);
    this.render();
  }

  _startEditAssignment(asgId) {
    const a = this._state.assignments.find(x => x.id === asgId);
    if (!a || !canEditDowntimeAssignment(a, globalThis.game?.user)) return;
    const actorExists = a.actorId && globalThis.game?.actors?.get?.(a.actorId);
    this._editingId = a.id;
    this._draft = {
      actorKey: a.actorId ? (actorExists ? `actor:${a.actorId}` : `retinue:${a.actorId}`) : "",
      kind: a.kind,
      targetLabel: a.targetLabel || "",
      projectId: a.projectId || "",
      shifts: a.shifts || 0,
      note: a.note || ""
    };
    this.render();
  }

  _deleteAssignment(asgId) {
    const a = this._state.assignments.find(x => x.id === asgId);
    if (!a || !canEditDowntimeAssignment(a, globalThis.game?.user)) return;
    this._state.assignments = this._state.assignments.filter(x => x.id !== asgId);
    if (this._editingId === asgId) this._editingId = "";
    saveDowntimeState(this._state);
    this.render();
  }

  _toggleAssignmentDone(asgId) {
    const a = this._state.assignments.find(x => x.id === asgId);
    if (!a || !canEditDowntimeAssignment(a, globalThis.game?.user)) return;
    a.done = !a.done;
    saveDowntimeState(this._state);
    this.render();
  }

  async _executeCycle() {
    if (!globalThis.game?.user?.isGM) {
      globalThis.ui?.notifications?.warn?.("Прокрутить цикл межсессионки или варп-перелёт может только ГМ.");
      return;
    }
    if (this._busy) return;
    this._busy = true;
    this.render();
    try {
      const st = this._state;
      const isWarp = st.mode === "warp";
      const { warpEvents } = await executeDowntimeCycle(st);
      globalThis.ui?.notifications?.info?.(isWarp
        ? `Варп-перелёт «${st.title}» (${st.days} дн.) завершён. Событий: ${warpEvents.length}.`
        : `Цикл межсессионки «${st.title}» (${st.days} дн.) выполнен.`);
    } finally {
      this._busy = false;
      if (this.rendered) this.render();
    }
  }
}

let _inst = null;
export function openDowntimeHub(options = {}) {
  if (_inst && _inst.rendered) {
    _inst._state = loadDowntimeState();
    _inst._applyLaunchOptions(options);
    _inst.render({ force: true });
    _inst.bringToFront?.();
    return _inst;
  }
  _inst = new DowntimeHubApp(options);
  _inst.render({ force: true });
  return _inst;
}
