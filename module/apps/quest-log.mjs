// module/apps/quest-log.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Нативный «Журнал Квестов» Warhammer DBC (ApplicationV2 + Handlebars).
//  Хранилище: world setting `warhammer-dbc.questLog` (живая синхронизация всем клиентам).
//   • Статусы: Активные · Выполненные · Проваленные · Скрытые (ГМ)
//   • Категории: Сюжет · Поручение · Личный · Корабль
//   • Привязки: Заказчик (Актёр → открыть лист) и Локация (Сцена → перейти/осмотреть)
//   • Интерактивный чеклист целей (ГМ: отметить, скрыть, добавить, удалить, в чат)
//   • Заметки отряда (добавляют и ГМ, и игроки через безопасный GM-релей `whQuestOp`)
// ════════════════════════════════════════════════════════════════════════════

import { NS, esc } from "../helpers/html.mjs";
import { ensureStyle } from "../helpers/lazy-css.mjs";
import { registerGmRequestHandler, sendGmRequest, installGmRelay } from "../helpers/socket-auth.mjs";
import { decorateCogFrame } from "../sheets/v2/cog-chrome.mjs";
import { scheduleSceneDock } from "./scene-dock.mjs";

export const QUEST_LOG_SETTING = "questLog";
export const QUEST_GM_ACTION = "whQuestOp";

export const QUEST_CATEGORIES = Object.freeze({
  main:     Object.freeze({ key: "main",     label: "Сюжет",     icon: "fa-crown",         color: "#e6c36c" }),
  side:     Object.freeze({ key: "side",     label: "Поручение", icon: "fa-scroll",        color: "#6ad8a8" }),
  personal: Object.freeze({ key: "personal", label: "Личный",    icon: "fa-user-secret",   color: "#c794ff" }),
  ship:     Object.freeze({ key: "ship",     label: "Корабль",   icon: "fa-shuttle-space", color: "#6cb8f0" })
});
export const QUEST_CATEGORY_LIST = Object.freeze(Object.values(QUEST_CATEGORIES));

export const QUEST_STATUSES = Object.freeze({
  active:    Object.freeze({ key: "active",    label: "Активные",    single: "Активен",   icon: "fa-compass" }),
  completed: Object.freeze({ key: "completed", label: "Выполненные", single: "Выполнен",  icon: "fa-circle-check" }),
  failed:    Object.freeze({ key: "failed",    label: "Проваленные", single: "Провален",  icon: "fa-skull-crossbones" })
});

const _makeId = (p = "q") => `${p}_${globalThis.foundry?.utils?.randomID?.(8) || Math.random().toString(36).slice(2, 10)}`;
const _clean = (v, max = 240) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const _cleanMulti = (v, max = 4000) => String(v ?? "").replace(/\r\n/g, "\n").trim().slice(0, max);

export function normalizeQuestLog(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const list = Array.isArray(src.quests) ? src.quests : [];
  const quests = list.map(q => {
    if (!q || typeof q !== "object") return null;
    const id = String(q.id || "").trim() || _makeId("q");
    const cat = QUEST_CATEGORIES[q.category] ? q.category : "side";
    const status = QUEST_STATUSES[q.status] ? q.status : "active";
    const objectives = (Array.isArray(q.objectives) ? q.objectives : [])
      .filter(o => o && typeof o === "object" && String(o.text || "").trim())
      .map(o => ({
        id: String(o.id || "").trim() || _makeId("o"),
        text: _clean(o.text, 300),
        done: Boolean(o.done),
        failed: Boolean(o.failed),
        hidden: Boolean(o.hidden),
        optional: Boolean(o.optional)
      }));
    const notes = (Array.isArray(q.notes) ? q.notes : [])
      .filter(n => n && typeof n === "object" && String(n.text || "").trim())
      .map(n => ({
        id: String(n.id || "").trim() || _makeId("n"),
        author: _clean(n.author || "Неизвестный", 60),
        userId: String(n.userId || ""),
        text: _cleanMulti(n.text, 1200),
        createdAt: Number(n.createdAt) || Date.now()
      }));
    return {
      id,
      title: _clean(q.title || "Безымянное поручение", 140),
      category: cat,
      status,
      hidden: Boolean(q.hidden),
      pinned: Boolean(q.pinned),
      patronActorId: String(q.patronActorId || "").trim(),
      patronName: _clean(q.patronName || "", 100),
      sceneId: String(q.sceneId || "").trim(),
      locationText: _clean(q.locationText || "", 140),
      reward: _clean(q.reward || "", 220),
      summary: _cleanMulti(q.summary || "", 4000),
      objectives,
      notes,
      createdAt: Number(q.createdAt) || Date.now(),
      updatedAt: Number(q.updatedAt) || Date.now()
    };
  }).filter(Boolean);
  return { version: 1, quests };
}

export function readQuestLog() {
  try {
    return normalizeQuestLog(globalThis.game?.settings?.get?.(NS, QUEST_LOG_SETTING));
  } catch {
    return { version: 1, quests: [] };
  }
}

export function countActiveQuests({ isGM = false } = {}) {
  const data = readQuestLog();
  return data.quests.filter(q => q.status === "active" && (isGM || !q.hidden)).length;
}

async function saveQuestLog(data) {
  if (!globalThis.game?.user?.isGM) return false;
  const clean = normalizeQuestLog(data);
  await globalThis.game.settings.set(NS, QUEST_LOG_SETTING, clean);
  return true;
}

export function notifyQuestLogRefresh() {
  try { scheduleSceneDock(); } catch { /* ignore */ }
  const app = globalThis.foundry?.applications?.instances?.get?.("wh-quest-log");
  if (app?.rendered) app.render({ force: false });
}

/** Выполняет безопасную операцию игрока (добавление/удаление своей заметки) на стороне ГМа. */
export async function applyQuestOpAsGM(req, user) {
  if (!globalThis.game?.user?.isGM || !req || typeof req !== "object") return;
  const data = readQuestLog();
  const q = data.quests.find(x => x.id === String(req.questId || ""));
  if (!q || q.hidden) return;

  if (req.op === "addNote") {
    const text = _cleanMulti(req.text, 1200);
    if (!text) return;
    const author = _clean(user?.character?.name || user?.name || "Игрок", 60);
    q.notes.push({
      id: _makeId("n"),
      author,
      userId: String(user?.id || ""),
      text,
      createdAt: Date.now()
    });
    q.updatedAt = Date.now();
    await saveQuestLog(data);
  } else if (req.op === "deleteNote") {
    const noteId = String(req.noteId || "");
    const before = q.notes.length;
    q.notes = q.notes.filter(n => !(n.id === noteId && (user?.isGM || n.userId === String(user?.id || ""))));
    if (q.notes.length !== before) {
      q.updatedAt = Date.now();
      await saveQuestLog(data);
    }
  }
}

export function registerQuestLogSync() {
  const g = globalThis.game;
  if (g?.settings?.register && !g.settings.settings?.has?.(`${NS}.${QUEST_LOG_SETTING}`)) {
    g.settings.register(NS, QUEST_LOG_SETTING, {
      name: "Журнал Квестов кампании",
      hint: "Нативные задания, цели, заказчики и заметки отряда Warhammer DBC.",
      scope: "world",
      config: false,
      type: Object,
      default: { version: 1, quests: [] },
      onChange: () => notifyQuestLogRefresh()
    });
  }
  installGmRelay();
  registerGmRequestHandler(QUEST_GM_ACTION, async (req, user) => {
    try {
      await applyQuestOpAsGM(req, user);
    } catch (err) {
      console.error("Warhammer DBC | QuestLog whQuestOp:", err);
    }
  });
}

async function postQuestToChat(q, headerText = "Обновление задания") {
  if (!globalThis.ChatMessage?.create || !q) return;
  const cat = QUEST_CATEGORIES[q.category] || QUEST_CATEGORIES.side;
  const st = QUEST_STATUSES[q.status] || QUEST_STATUSES.active;
  const visObj = (q.objectives || []).filter(o => !o.hidden);
  const objHtml = visObj.length
    ? `<ul class="wh-ql-chat-objs">${visObj.map(o => `<li class="${o.done ? "is-done" : o.failed ? "is-fail" : ""}"><i class="fa-solid ${o.done ? "fa-square-check" : o.failed ? "fa-square-xmark" : "fa-square"}"></i><span>${esc(o.text)}</span></li>`).join("")}</ul>`
    : "";
  const rewardHtml = q.reward ? `<div class="wh-ql-chat-rew"><i class="fa-solid fa-coins"></i> <b>Награда:</b> ${esc(q.reward)}</div>` : "";
  const content = `<div class="wh-ql-chat-card" style="--qcat:${esc(cat.color)}">
    <div class="wh-ql-chat-eyebrow"><i class="fa-solid ${esc(cat.icon)}"></i> ${esc(headerText)} · ${esc(cat.label)} · ${esc(st.single)}</div>
    <div class="wh-ql-chat-title">${esc(q.title)}</div>
    ${q.summary ? `<div class="wh-ql-chat-sum">${esc(q.summary.slice(0, 320))}${q.summary.length > 320 ? "…" : ""}</div>` : ""}
    ${objHtml}
    ${rewardHtml}
  </div>`;
  await ChatMessage.create({
    user: game.user.id,
    speaker: { alias: "Журнал Квестов" },
    content
  });
}

async function openQuestEditorDialog(existing = null) {
  const DialogV2 = globalThis.foundry?.applications?.api?.DialogV2;
  if (!DialogV2) return null;

  const isEdit = Boolean(existing);
  const q = existing || {
    title: "",
    category: "main",
    status: "active",
    hidden: false,
    pinned: false,
    patronActorId: "",
    patronName: "",
    sceneId: globalThis.canvas?.scene?.id || "",
    locationText: "",
    reward: "",
    summary: "",
    objectives: []
  };

  const actors = [...(game.actors?.values?.() ?? [])]
    .filter(a => a && a.type !== "starSystem")
    .sort((a, b) => a.name.localeCompare(b.name, "ru"));
  const scenes = [...(game.scenes?.values?.() ?? [])]
    .sort((a, b) => a.name.localeCompare(b.name, "ru"));

  const objLines = (q.objectives || []).map(o => `${o.done ? "[x] " : ""}${o.hidden ? "[ГМ] " : ""}${o.text}`).join("\n");

  const content = `<div class="wh-ql-ed">
    <div class="wh-ql-ed-field">
      <label>Название задания</label>
      <input type="text" name="title" value="${esc(q.title)}" placeholder="Например: Вербовка техножрецов на «Сумеречном Крюке»" required maxlength="140"/>
    </div>

    <div class="wh-ql-ed-grid3">
      <div class="wh-ql-ed-field">
        <label>Категория</label>
        <select name="category">
          ${QUEST_CATEGORY_LIST.map(c => `<option value="${c.key}" ${q.category === c.key ? "selected" : ""}>${esc(c.label)}</option>`).join("")}
        </select>
      </div>
      <div class="wh-ql-ed-field">
        <label>Статус</label>
        <select name="status">
          ${Object.values(QUEST_STATUSES).map(s => `<option value="${s.key}" ${q.status === s.key ? "selected" : ""}>${esc(s.single)}</option>`).join("")}
        </select>
      </div>
      <div class="wh-ql-ed-flags">
        <label class="wh-ql-chk"><input type="checkbox" name="pinned" ${q.pinned ? "checked" : ""}/><span>Закрепить</span></label>
        <label class="wh-ql-chk"><input type="checkbox" name="hidden" ${q.hidden ? "checked" : ""}/><span>Скрыть (ГМ)</span></label>
      </div>
    </div>

    <div class="wh-ql-ed-grid2">
      <div class="wh-ql-ed-field">
        <label>Заказчик (Актёр мира)</label>
        <select name="patronActorId">
          <option value="">— Без привязки —</option>
          ${actors.map(a => `<option value="${esc(a.id)}" ${q.patronActorId === a.id ? "selected" : ""}>${esc(a.name)}</option>`).join("")}
        </select>
      </div>
      <div class="wh-ql-ed-field">
        <label>Или имя заказчика текстом</label>
        <input type="text" name="patronName" value="${esc(q.patronName)}" placeholder="Если заказчик не заведён актёром"/>
      </div>
    </div>

    <div class="wh-ql-ed-grid2">
      <div class="wh-ql-ed-field">
        <label>Связанная сцена</label>
        <select name="sceneId">
          <option value="">— Без привязки —</option>
          ${scenes.map(s => `<option value="${esc(s.id)}" ${q.sceneId === s.id ? "selected" : ""}>${esc(s.name)}</option>`).join("")}
        </select>
      </div>
      <div class="wh-ql-ed-field">
        <label>Ориентир / локация</label>
        <input type="text" name="locationText" value="${esc(q.locationText)}" placeholder="Станция, сектор, палуба…"/>
      </div>
    </div>

    <div class="wh-ql-ed-field">
      <label>Награда / ставка</label>
      <input type="text" name="reward" value="${esc(q.reward)}" placeholder="Например: +2 техножреца в экипаж, доступ к археотеху…"/>
    </div>

    <div class="wh-ql-ed-field">
      <label>Описание и вводная</label>
      <textarea name="summary" rows="4" placeholder="Суть поручения, обстоятельства, риски и скрытые мотивы…">${esc(q.summary)}</textarea>
    </div>

    ${isEdit ? "" : `<div class="wh-ql-ed-field">
      <label>Начальные цели <small>(по одной на строку; префикс [x] — выполнено, [ГМ] — скрыто)</small></label>
      <textarea name="objectivesText" rows="4" placeholder="Найти следы техножрецов в доках&#10;Договориться с архимагосом&#10;[ГМ] Проверить лояльность еретика">${esc(objLines)}</textarea>
    </div>`}
  </div>`;

  return DialogV2.wait({
    window: { title: isEdit ? `Редактировать задание — ${q.title}` : "Новое задание в Журнал Квестов", icon: "fa-solid fa-scroll" },
    classes: ["warhammer-dbc", "wh-holo", "wh-ql-dlg"],
    position: { width: 580 },
    content,
    buttons: [
      {
        action: "save",
        label: isEdit ? "Сохранить изменения" : "Создать задание",
        icon: "fa-solid fa-check",
        default: true,
        callback: (_ev, btn) => {
          const f = btn.form;
          const title = _clean(f.elements.title?.value, 140);
          if (!title) {
            ui.notifications?.warn("Укажите название задания.");
            return null;
          }
          const out = {
            title,
            category: f.elements.category?.value || "side",
            status: f.elements.status?.value || "active",
            pinned: Boolean(f.elements.pinned?.checked),
            hidden: Boolean(f.elements.hidden?.checked),
            patronActorId: String(f.elements.patronActorId?.value || ""),
            patronName: _clean(f.elements.patronName?.value, 100),
            sceneId: String(f.elements.sceneId?.value || ""),
            locationText: _clean(f.elements.locationText?.value, 140),
            reward: _clean(f.elements.reward?.value, 220),
            summary: _cleanMulti(f.elements.summary?.value, 4000)
          };
          if (!isEdit && f.elements.objectivesText) {
            out.objectives = String(f.elements.objectivesText.value || "")
              .split("\n")
              .map(line => line.trim())
              .filter(Boolean)
              .map(line => {
                let text = line;
                let done = false;
                let hidden = false;
                if (/^\[x\]\s*/i.test(text)) { done = true; text = text.replace(/^\[x\]\s*/i, ""); }
                if (/^\[(?:гм|gm)\]\s*/i.test(text)) { hidden = true; text = text.replace(/^\[(?:гм|gm)\]\s*/i, ""); }
                return { id: _makeId("o"), text: _clean(text, 300), done, failed: false, hidden, optional: false };
              })
              .filter(o => o.text);
          }
          return out;
        }
      },
      { action: "cancel", label: "Отмена", icon: "fa-solid fa-xmark", callback: () => null }
    ],
    rejectClose: false
  });
}

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

export class QuestLogApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "wh-quest-log",
    classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-ql-app"],
    window: { title: "Журнал Квестов", icon: "fa-solid fa-scroll", resizable: true },
    position: { width: 920, height: 640 }
  };

  static PARTS = {
    main: { template: "systems/warhammer-dbc/templates/apps/quest-log.hbs" }
  };

  constructor(options = {}) {
    super(options);
    this._statusTab = "active";
    this._category = "all";
    this._query = "";
    this._selectedId = String(options.questId || "");
  }

  async _prepareContext() {
    await ensureStyle("quest-log");
    const isGM = Boolean(game.user?.isGM);
    const data = readQuestLog();
    const visibleAll = data.quests.filter(q => isGM || !q.hidden);

    const counts = {
      active: visibleAll.filter(q => q.status === "active" && !q.hidden).length,
      completed: visibleAll.filter(q => q.status === "completed" && !q.hidden).length,
      failed: visibleAll.filter(q => q.status === "failed" && !q.hidden).length,
      hidden: isGM ? visibleAll.filter(q => q.hidden).length : 0
    };

    const statusTabs = [
      { key: "active",    label: "Активные",    icon: "fa-compass",          count: counts.active,    active: this._statusTab === "active" },
      { key: "completed", label: "Выполненные", icon: "fa-circle-check",     count: counts.completed, active: this._statusTab === "completed" },
      { key: "failed",    label: "Проваленные", icon: "fa-skull-crossbones", count: counts.failed,    active: this._statusTab === "failed" }
    ];
    if (isGM) {
      statusTabs.push({ key: "hidden", label: "Скрытые", icon: "fa-eye-slash", count: counts.hidden, active: this._statusTab === "hidden" });
    }

    const byTab = visibleAll.filter(q => {
      if (this._statusTab === "hidden") return q.hidden;
      if (q.hidden) return false;
      return q.status === this._statusTab;
    });

    const catChips = [
      { key: "all", label: "Все", color: "", count: byTab.length, active: this._category === "all" },
      ...QUEST_CATEGORY_LIST.map(c => ({
        key: c.key,
        label: c.label,
        color: c.color,
        count: byTab.filter(q => q.category === c.key).length,
        active: this._category === c.key
      }))
    ];

    const qLower = this._query.trim().toLocaleLowerCase("ru");
    const filtered = byTab
      .filter(q => this._category === "all" || q.category === this._category)
      .filter(q => {
        if (!qLower) return true;
        const hay = `${q.title} ${q.summary} ${q.patronName} ${q.locationText} ${q.reward}`.toLocaleLowerCase("ru");
        return hay.includes(qLower);
      })
      .sort((a, b) => (Number(b.pinned) - Number(a.pinned)) || (b.updatedAt - a.updatedAt));

    const enrichQuest = (q) => {
      const cat = QUEST_CATEGORIES[q.category] || QUEST_CATEGORIES.side;
      const st = QUEST_STATUSES[q.status] || QUEST_STATUSES.active;
      const visObjs = (q.objectives || []).filter(o => isGM || !o.hidden);
      const doneObjs = visObjs.filter(o => o.done).length;
      const totalObjs = visObjs.length;
      const pct = totalObjs ? Math.round((doneObjs / totalObjs) * 100) : (q.status === "completed" ? 100 : 0);

      const patronActor = q.patronActorId ? game.actors?.get?.(q.patronActorId) : null;
      const canOpenPatron = Boolean(patronActor && (isGM || patronActor.testUserPermission?.(game.user, "OBSERVER")));
      const patronLabel = patronActor?.name || q.patronName || "";
      const patronImg = patronActor?.img || "";

      const linkedScene = q.sceneId ? game.scenes?.get?.(q.sceneId) : null;
      const canOpenScene = Boolean(linkedScene && (isGM || linkedScene.flags?.["warhammer-dbc"]?.nexus?.open));
      const sceneLabel = linkedScene?.name || "";

      const notes = (q.notes || []).map(n => ({
        ...n,
        dateText: new Date(n.createdAt).toLocaleDateString("ru", { day: "2-digit", month: "short" }),
        canDelete: isGM || n.userId === String(game.user?.id || "")
      }));

      return {
        ...q,
        catLabel: cat.label,
        catIcon: cat.icon,
        catColor: cat.color,
        statusLabel: st.single,
        statusIcon: st.icon,
        isActive: q.status === "active",
        isCompleted: q.status === "completed",
        isFailed: q.status === "failed",
        objectives: visObjs,
        hasObjectives: totalObjs > 0,
        doneObjs,
        totalObjs,
        progressPct: pct,
        patronLabel,
        patronImg,
        canOpenPatron,
        sceneLabel,
        canOpenScene,
        hasLocation: Boolean(sceneLabel || q.locationText),
        notes,
        hasNotes: notes.length > 0
      };
    };

    const rows = filtered.map(q => {
      const e = enrichQuest(q);
      return { ...e, selected: e.id === this._selectedId };
    });

    let selected = rows.find(r => r.id === this._selectedId) || null;
    if (!selected && rows.length) {
      selected = rows[0];
      selected.selected = true;
      this._selectedId = selected.id;
    }

    return {
      isGM,
      statusTabs,
      catChips,
      query: this._query,
      rows,
      hasRows: rows.length > 0,
      selected,
      totalVisible: visibleAll.length
    };
  }

  _onRender() {
    const el = this.element;
    if (!el) return;
    decorateCogFrame(el);
    const isGM = Boolean(game.user?.isGM);

    // Переключение вкладок статуса, категорий, поиска и выбора квеста
    el.querySelectorAll("[data-ql-status]").forEach(btn => {
      btn.addEventListener("click", () => {
        this._statusTab = btn.dataset.qlStatus || "active";
        this._selectedId = "";
        this.render({ force: false });
      });
    });
    el.querySelectorAll("[data-ql-cat]").forEach(btn => {
      btn.addEventListener("click", () => {
        this._category = btn.dataset.qlCat || "all";
        this.render({ force: false });
      });
    });
    const searchInput = el.querySelector("[data-ql-search]");
    if (searchInput) {
      searchInput.addEventListener("input", ev => {
        this._query = ev.target.value;
        this.render({ force: false });
      });
    }
    el.querySelectorAll("[data-ql-select]").forEach(row => {
      row.addEventListener("click", () => {
        this._selectedId = row.dataset.qlSelect || "";
        this.render({ force: false });
      });
    });

    // Открытие заказчика / переход к сцене
    el.querySelectorAll("[data-ql-open-actor]").forEach(btn => {
      btn.addEventListener("click", () => {
        game.actors?.get?.(btn.dataset.qlOpenActor)?.sheet?.render?.(true);
      });
    });
    el.querySelectorAll("[data-ql-open-scene]").forEach(btn => {
      btn.addEventListener("click", () => {
        game.scenes?.get?.(btn.dataset.qlOpenScene)?.view?.();
      });
    });

    // Заметки отряда (доступны и ГМу, и игрокам)
    const noteForm = el.querySelector("[data-ql-note-form]");
    noteForm?.addEventListener("submit", async ev => {
      ev.preventDefault();
      const inp = noteForm.querySelector("input[name=noteText]");
      const text = _cleanMulti(inp?.value, 1200);
      const qid = noteForm.dataset.qlNoteForm;
      if (!text || !qid) return;
      if (inp) inp.value = "";
      if (isGM) {
        const data = readQuestLog();
        const q = data.quests.find(x => x.id === qid);
        if (!q) return;
        q.notes.push({
          id: _makeId("n"),
          author: _clean(game.user?.name || "ГМ", 60),
          userId: String(game.user?.id || ""),
          text,
          createdAt: Date.now()
        });
        q.updatedAt = Date.now();
        await saveQuestLog(data);
      } else {
        const sent = await sendGmRequest(QUEST_GM_ACTION, { op: "addNote", questId: qid, text });
        if (!sent) ui.notifications?.warn("Чтобы сохранить заметку, в сети должен быть ГМ.");
      }
    });

    el.querySelectorAll("[data-ql-del-note]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const qid = btn.dataset.qlQuest;
        const nid = btn.dataset.qlDelNote;
        if (!qid || !nid) return;
        if (isGM) {
          const data = readQuestLog();
          const q = data.quests.find(x => x.id === qid);
          if (!q) return;
          q.notes = q.notes.filter(n => n.id !== nid);
          q.updatedAt = Date.now();
          await saveQuestLog(data);
        } else {
          await sendGmRequest(QUEST_GM_ACTION, { op: "deleteNote", questId: qid, noteId: nid });
        }
      });
    });

    if (!isGM) return;

    // ── ГМ-управление ──────────────────────────────────────────────────────
    el.querySelector("[data-ql-new]")?.addEventListener("click", async () => {
      const res = await openQuestEditorDialog(null);
      if (!res) return;
      const data = readQuestLog();
      const now = Date.now();
      const q = {
        id: _makeId("q"),
        ...res,
        objectives: res.objectives || [],
        notes: [],
        createdAt: now,
        updatedAt: now
      };
      data.quests.unshift(q);
      this._statusTab = q.hidden ? "hidden" : q.status;
      this._selectedId = q.id;
      await saveQuestLog(data);
      ui.notifications?.info(`Задание «${q.title}» добавлено в Журнал Квестов.`);
    });

    el.querySelectorAll("[data-ql-edit]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const data = readQuestLog();
        const q = data.quests.find(x => x.id === btn.dataset.qlEdit);
        if (!q) return;
        const res = await openQuestEditorDialog(q);
        if (!res) return;
        Object.assign(q, res, { updatedAt: Date.now() });
        this._statusTab = q.hidden ? "hidden" : q.status;
        await saveQuestLog(data);
      });
    });

    el.querySelectorAll("[data-ql-delete]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const data = readQuestLog();
        const q = data.quests.find(x => x.id === btn.dataset.qlDelete);
        if (!q) return;
        const ok = await foundry.applications.api.DialogV2.confirm({
          classes: ["warhammer-dbc", "wh-holo"],
          window: { title: "Удалить задание?" },
          content: `<p>Удалить задание <b>«${esc(q.title)}»</b> вместе со всеми целями и заметками?</p>`
        });
        if (!ok) return;
        data.quests = data.quests.filter(x => x.id !== q.id);
        if (this._selectedId === q.id) this._selectedId = "";
        await saveQuestLog(data);
      });
    });

    el.querySelectorAll("[data-ql-pin]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const data = readQuestLog();
        const q = data.quests.find(x => x.id === btn.dataset.qlPin);
        if (!q) return;
        q.pinned = !q.pinned;
        q.updatedAt = Date.now();
        await saveQuestLog(data);
      });
    });

    el.querySelectorAll("[data-ql-toggle-hidden]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const data = readQuestLog();
        const q = data.quests.find(x => x.id === btn.dataset.qlToggleHidden);
        if (!q) return;
        q.hidden = !q.hidden;
        q.updatedAt = Date.now();
        this._statusTab = q.hidden ? "hidden" : q.status;
        await saveQuestLog(data);
      });
    });

    el.querySelectorAll("[data-ql-set-status]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const data = readQuestLog();
        const q = data.quests.find(x => x.id === btn.dataset.qlQuest);
        const nextStatus = btn.dataset.qlSetStatus;
        if (!q || !QUEST_STATUSES[nextStatus]) return;
        q.status = nextStatus;
        q.updatedAt = Date.now();
        if (!q.hidden) this._statusTab = nextStatus;
        await saveQuestLog(data);
      });
    });

    el.querySelectorAll("[data-ql-chat]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const data = readQuestLog();
        const q = data.quests.find(x => x.id === btn.dataset.qlChat);
        if (!q) return;
        await postQuestToChat(q, q.status === "completed" ? "Задание выполнено" : q.status === "failed" ? "Задание провалено" : "Обновление задания");
        ui.notifications?.info(`Сводка «${q.title}» отправлена в чат.`);
      });
    });

    // Управление целями (добавление, переключение, скрытие, удаление)
    const objForm = el.querySelector("[data-ql-obj-form]");
    objForm?.addEventListener("submit", async ev => {
      ev.preventDefault();
      const inp = objForm.querySelector("input[name=objText]");
      const hid = objForm.querySelector("input[name=objHidden]");
      const text = _clean(inp?.value, 300);
      const qid = objForm.dataset.qlObjForm;
      if (!text || !qid) return;
      const data = readQuestLog();
      const q = data.quests.find(x => x.id === qid);
      if (!q) return;
      q.objectives.push({ id: _makeId("o"), text, done: false, failed: false, hidden: Boolean(hid?.checked), optional: false });
      q.updatedAt = Date.now();
      await saveQuestLog(data);
    });

    el.querySelectorAll("[data-ql-obj-toggle]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const data = readQuestLog();
        const q = data.quests.find(x => x.id === btn.dataset.qlQuest);
        const obj = q?.objectives?.find(o => o.id === btn.dataset.qlObjToggle);
        if (!obj) return;
        obj.done = !obj.done;
        if (obj.done) obj.failed = false;
        q.updatedAt = Date.now();
        await saveQuestLog(data);
      });
    });

    el.querySelectorAll("[data-ql-obj-fail]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const data = readQuestLog();
        const q = data.quests.find(x => x.id === btn.dataset.qlQuest);
        const obj = q?.objectives?.find(o => o.id === btn.dataset.qlObjFail);
        if (!obj) return;
        obj.failed = !obj.failed;
        if (obj.failed) obj.done = false;
        q.updatedAt = Date.now();
        await saveQuestLog(data);
      });
    });

    el.querySelectorAll("[data-ql-obj-hide]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const data = readQuestLog();
        const q = data.quests.find(x => x.id === btn.dataset.qlQuest);
        const obj = q?.objectives?.find(o => o.id === btn.dataset.qlObjHide);
        if (!obj) return;
        obj.hidden = !obj.hidden;
        q.updatedAt = Date.now();
        await saveQuestLog(data);
      });
    });

    el.querySelectorAll("[data-ql-obj-del]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const data = readQuestLog();
        const q = data.quests.find(x => x.id === btn.dataset.qlQuest);
        if (!q) return;
        q.objectives = q.objectives.filter(o => o.id !== btn.dataset.qlObjDel);
        q.updatedAt = Date.now();
        await saveQuestLog(data);
      });
    });
  }
}

export async function openQuestLog(options = {}) {
  await ensureStyle("quest-log");
  const existing = globalThis.foundry?.applications?.instances?.get?.("wh-quest-log");
  if (existing) {
    if (options.questId) existing._selectedId = String(options.questId);
    existing.render({ force: true });
    existing.bringToFront?.();
    return existing;
  }
  const app = new QuestLogApp(options);
  await app.render({ force: true });
  return app;
}
