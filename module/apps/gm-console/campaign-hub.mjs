// module/apps/gm-console/campaign-hub.mjs
// Хаб кампании (Lazy DM Run-of-Show) для warhammer-dbc:
//  • План сессии с 8-шаговым запуском сцены (сцена + телепорт Нексуса + музыка + Завеса/Ужас/Свет + звук + раздатка + часы + лог)
//  • Авто-летопись сессии + экспорт в Discord Markdown + сохранение в Журнал
//  • Реестр НИП (NPC CRM) со связкой с Паутиной Связей
//  • Фронты и угрозы со связкой с Часами прогресса
//  • 30-секундный Мастер завершения сессии

import { veilShift } from "../../helpers/veil-state.mjs";
import { applyNightToScenes } from "../../nightlords/core.mjs";
import {
  SYS, GMC_TPL, esc, safeImg, normName, compareRu, setting,
  makeAppBase, decorateApp, refuse, randomId, ensureGmcTemplates
} from "./util.mjs";
import { setWorldSetting } from "./sockets.mjs";
import { getPartyActors, grantAward, transferPartyToScene } from "./adapter.mjs";

const BaseApp = makeAppBase();
export const HUB_SETTING = "gmcCampaignHub";

const HUB_TEMPLATES = Object.freeze([
  `${GMC_TPL}/hub-main.hbs`,
  `${GMC_TPL}/hub-beats.hbs`,
  `${GMC_TPL}/hub-log.hbs`,
  `${GMC_TPL}/hub-crm.hbs`,
  `${GMC_TPL}/hub-fronts.hbs`,
  `${GMC_TPL}/hub-wizard.hbs`
]);

const NPC_STATUSES = {
  alive:   { label: "Жив",     tone: "ok" },
  missing: { label: "Пропал",  tone: "warn" },
  captive: { label: "В плену", tone: "warn" },
  dead:    { label: "Мёртв",   tone: "danger" }
};
const NPC_ATTITUDES = {
  "-2": "Враг (−2)", "-1": "Недоверчивый (−1)", "0": "Нейтральный (0)",
  "1": "Дружелюбный (+1)", "2": "Союзник (+2)"
};

function defaultHub() {
  return {
    v: 1,
    session: { number: 1, title: "Глава 1", strongStart: "", beats: [], secrets: [] },
    log: { recording: false, entries: [] },
    fronts: []
  };
}

export function readCampaignHub() {
  const raw = setting(HUB_SETTING, null);
  const def = defaultHub();
  if (!raw || typeof raw !== "object") return def;
  return {
    v: 1,
    session: {
      ...def.session,
      ...(raw.session || {}),
      beats: Array.isArray(raw.session?.beats) ? globalThis.foundry.utils.deepClone(raw.session.beats) : [],
      secrets: Array.isArray(raw.session?.secrets) ? globalThis.foundry.utils.deepClone(raw.session.secrets) : []
    },
    log: {
      ...def.log,
      ...(raw.log || {}),
      entries: Array.isArray(raw.log?.entries) ? globalThis.foundry.utils.deepClone(raw.log.entries) : []
    },
    fronts: Array.isArray(raw.fronts) ? globalThis.foundry.utils.deepClone(raw.fronts) : []
  };
}

export async function saveCampaignHub(data) {
  if (!globalThis.game?.user?.isGM) return;
  await setWorldSetting(HUB_SETTING, data);
}

let pendingHubWrite = Promise.resolve();
function updateHub(operation) {
  const write = pendingHubWrite.then(operation);
  pendingHubWrite = write.catch(() => {});
  return write;
}

/** Добавить запись в авто-летопись сессии. */
export async function appendSessionLog(text, { category = "note", isPublic = true, force = false } = {}) {
  if (!globalThis.game?.user?.isGM) return null;
  return updateHub(() => appendLogEntry(text, category, isPublic, force));
}

async function appendLogEntry(text, category, isPublic, force) {
  const hub = readCampaignHub();
  if (!hub.log.recording && !force) return null;
  const clean = String(text ?? "").trim();
  if (!clean) return null;
  const now = new Date();
  const timeLabel = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  const entry = { id: randomId(8), ts: Date.now(), timeLabel, category, isPublic: Boolean(isPublic), text: clean.slice(0, 600) };
  hub.log.entries.push(entry);
  if (hub.log.entries.length > 250) hub.log.entries = hub.log.entries.slice(-250);
  await saveCampaignHub(hub);
  return entry;
}

/** Собрать чистый Discord Markdown отчёт по текущей сессии. */
export function buildDiscordRecap({ includeSecrets = false } = {}) {
  const hub = readCampaignHub();
  const s = hub.session;
  const entries = hub.log.entries.filter(e => includeSecrets || e.isPublic);
  const lines = [`# Сессия #${s.number}: ${s.title || "Хроника Сектора"}`, ""];
  if (entries.length) {
    lines.push("## Ключевые события");
    for (const e of entries) {
      lines.push(`- **[${e.timeLabel || "—"}]** ${e.text}${e.isPublic ? "" : " *(тайно ГМ)*"}`);
    }
    lines.push("");
  }
  const doneSecrets = (s.secrets || []).filter(x => x.done);
  if (doneSecrets.length) {
    lines.push("## Открытые тайны и зацепки");
    for (const sec of doneSecrets) lines.push(`- ${sec.text}`);
    lines.push("");
  }
  return lines.join("\n").trim();
}

export function openCampaignHub(tab = "") {
  if (!globalThis.game?.user?.isGM) return refuse("Хаб кампании доступен только ГМу.");
  const existing = globalThis.foundry?.applications?.instances?.get?.("wh-gmc-hub");
  const app = existing ?? new CampaignHub();
  if (tab) app.activeTab = tab;
  app.render({ force: true });
  return app;
}

export class CampaignHub extends BaseApp {
  static DEFAULT_OPTIONS = {
    id: "wh-gmc-hub",
    classes: ["warhammer-dbc", "wh-gmc-app", "wh-gmc-hub"],
    window: { title: "Хаб Кампании — Lazy DM", icon: "fa-solid fa-chess-rook", resizable: true },
    position: { width: 820, height: 680 },
    actions: {
      setTab: CampaignHub.#onSetTab,
      addBeat: CampaignHub.#onAddBeat,
      editBeat: CampaignHub.#onEditBeat,
      deleteBeat: CampaignHub.#onDeleteBeat,
      toggleBeatDone: CampaignHub.#onToggleBeatDone,
      launchBeat: CampaignHub.#onLaunchBeat,
      addSecret: CampaignHub.#onAddSecret,
      toggleSecret: CampaignHub.#onToggleSecret,
      deleteSecret: CampaignHub.#onDeleteSecret,
      toggleRecording: CampaignHub.#onToggleRecording,
      addLogEntry: CampaignHub.#onAddLogEntry,
      deleteLogEntry: CampaignHub.#onDeleteLogEntry,
      copyDiscord: CampaignHub.#onCopyDiscord,
      saveJournal: CampaignHub.#onSaveJournal,
      openRelations: CampaignHub.#onOpenRelations,
      quickNpc: CampaignHub.#onQuickNpc,
      editNpcMeta: CampaignHub.#onEditNpcMeta,
      openActor: CampaignHub.#onOpenActor,
      addFront: CampaignHub.#onAddFront,
      tickFrontClock: CampaignHub.#onTickFrontClock,
      deleteFront: CampaignHub.#onDeleteFront,
      finishSession: CampaignHub.#onFinishSession
    }
  };

  static PARTS = {
    main: { template: `${GMC_TPL}/hub-main.hbs` }
  };

  activeTab = "beats";
  npcFilter = "";
  #saveTimer = null;
  #sessionEdits = null;
  #flushSession() {
    clearTimeout(this.#saveTimer);
    this.#saveTimer = null;
    const edits = this.#sessionEdits;
    if (!edits) return pendingHubWrite;
    this.#sessionEdits = null;
    return updateHub(async () => {
      const hub = readCampaignHub();
      if (edits.number !== hub.session.number) return;
      Object.assign(hub.session, edits);
      await saveCampaignHub(hub);
    });
  }
  #npcFindTimer = null;

  async _prepareContext() {
    await ensureGmcTemplates(HUB_TEMPLATES);
    const hub = readCampaignHub();
    const clocks = setting("gmcProgressClocks", { clocks: [] })?.clocks ?? [];
    const clockById = new Map(clocks.map(c => [c.id, c]));

    const beats = (hub.session.beats || []).map(b => {
      const tags = [];
      if (b.sceneId) tags.push(`Сцена: ${globalThis.game?.scenes?.get?.(b.sceneId)?.name || "—"}`);
      if (b.playlistId) tags.push(`Музыка: ${globalThis.game?.playlists?.get?.(b.playlistId)?.name || "—"}`);
      if (b.veilDelta) tags.push(`Завеса ${b.veilDelta > 0 ? `+${b.veilDelta}` : b.veilDelta}`);
      if (b.terror != null && b.terror !== "") tags.push(`Ужас ${b.terror}/10`);
      if (b.light) tags.push(`Свет: ${b.light}`);
      if (b.soundKey) tags.push(`Звук: ${b.soundKey}`);
      if (b.waveId) {
        const w = (setting("gmcEncounterPresets", { list: [] })?.list ?? []).find(x => x.id === b.waveId);
        if (w) tags.push(`Волна: ${w.name}`);
      }
      if (b.handoutId) {
        const h = (setting("gmcHandoutsArchive", { items: [] })?.items ?? []).find(x => x.id === b.handoutId);
        if (h) tags.push(`Раздатка: ${h.title}`);
      }
      return { ...b, tagsText: tags.join(" · ") };
    });

    const q = normName(this.npcFilter);
    const npcs = (globalThis.game?.actors?.contents ?? [])
      .filter(a => (a.type === "character" && !a.hasPlayerOwner) || a.getFlag?.(SYS, "npcMeta"))
      .map(a => {
        const meta = a.getFlag?.(SYS, "npcMeta") || {};
        const st = NPC_STATUSES[meta.status] ? meta.status : "alive";
        const att = String(meta.attitude ?? "0");
        return {
          uuid: a.uuid, name: a.name, img: safeImg(a.img),
          faction: meta.faction || "", location: meta.location || "", voice: meta.voice || "", notes: meta.notes || "",
          statusLabel: NPC_STATUSES[st].label, statusTone: NPC_STATUSES[st].tone,
          attitudeLabel: NPC_ATTITUDES[att] || "Нейтральный (0)"
        };
      })
      .filter(n => !q || normName(`${n.name} ${n.faction} ${n.location} ${n.voice} ${n.notes}`).includes(q))
      .sort((a, b) => compareRu(a.name, b.name));

    const fronts = (hub.fronts || []).map(f => {
      const clk = f.clockId ? clockById.get(f.clockId) : null;
      return { ...f, clockId: clk ? clk.id : "", clockText: clk ? `${clk.name}: ${clk.filled}/${clk.segments}` : "" };
    });

    return {
      session: hub.session,
      nextSessionNumber: (Number(hub.session.number) || 1) + 1,
      beats,
      secrets: hub.session.secrets || [],
      secretsDone: (hub.session.secrets || []).filter(s => s.done).length,
      log: hub.log,
      logCount: (hub.log.entries || []).length,
      logEntries: [...(hub.log.entries || [])].reverse(),
      npcs,
      npcFilter: this.npcFilter,
      fronts,
      isTabBeats: this.activeTab === "beats",
      isTabLog: this.activeTab === "log",
      isTabCrm: this.activeTab === "crm",
      isTabFronts: this.activeTab === "fronts",
      isTabWizard: this.activeTab === "wizard"
    };
  }

  _onRender(ctx, opts) {
    super._onRender?.(ctx, opts);
    const el = this.element;
    if (!el) return;
    decorateApp(el);

    const scheduleSessionSave = event => {
      const field = event.target.name === "hubTitle" ? "title" : "strongStart";
      this.#sessionEdits ||= { number: ctx.session.number };
      this.#sessionEdits[field] = event.target.value;
      clearTimeout(this.#saveTimer);
      this.#saveTimer = setTimeout(() => this.#flushSession(), 450);
    };
    el.querySelector("input[name='hubTitle']")?.addEventListener("input", scheduleSessionSave);
    el.querySelector("textarea[name='hubStrongStart']")?.addEventListener("input", scheduleSessionSave);
    el.querySelector("input[name='hubNpcFind']")?.addEventListener("input", (ev) => {
      this.npcFilter = ev.currentTarget.value;
      clearTimeout(this.#npcFindTimer);
      this.#npcFindTimer = setTimeout(() => {
        if (!this.rendered) return;
        Promise.resolve(this.render()).then(() => {
          const inp = this.element?.querySelector?.("input[name='hubNpcFind']");
          if (inp) { inp.focus({ preventScroll: true }); inp.setSelectionRange?.(inp.value.length, inp.value.length); }
        });
      }, 180);
    });
  }

  _onClose(options) {
    clearTimeout(this.#saveTimer);
    this.#saveTimer = null;
    clearTimeout(this.#npcFindTimer);
    this.#npcFindTimer = null;
    return super._onClose?.(options);
  }

  async close(options) {
    await this.#flushSession();
    clearTimeout(this.#npcFindTimer);
    this.#npcFindTimer = null;
    return super.close?.(options);
  }

  static async #onSetTab(_ev, target) {
    await this.#flushSession();
    this.activeTab = target.dataset.tab || "beats";
    this.render();
  }

  static async #promptBeat(existing = null) {
    const DialogV2 = globalThis.foundry?.applications?.api?.DialogV2;
    const scenes = `<option value="">— не менять сцену —</option>`
      + [...(globalThis.game?.scenes ?? [])].map(s => `<option value="${esc(s.id)}"${s.id === existing?.sceneId ? " selected" : ""}>${esc(s.name)}</option>`).join("");
    const playlists = `<option value="">— не менять музыку —</option>`
      + [...(globalThis.game?.playlists ?? [])].map(p => `<option value="${esc(p.id)}"${p.id === existing?.playlistId ? " selected" : ""}>${esc(p.name)}</option>`).join("");
    const lights = [["", "— не менять —"], ["bright", "Яркий свет"], ["normal", "Свет"], ["dim", "Полутьма"], ["dark", "Тьма"]]
      .map(([k, l]) => `<option value="${k}"${k === (existing?.light || "") ? " selected" : ""}>${l}</option>`).join("");
    const waves = `<option value="">— без волны —</option>`
      + (setting("gmcEncounterPresets", { list: [] })?.list ?? []).map(w => `<option value="${esc(w.id)}"${w.id === existing?.waveId ? " selected" : ""}>${esc(w.name)}</option>`).join("");
    const handouts = `<option value="">— без раздатки —</option>`
      + (setting("gmcHandoutsArchive", { items: [] })?.items ?? []).map(h => `<option value="${esc(h.id)}"${h.id === existing?.handoutId ? " selected" : ""}>${esc(h.title)}</option>`).join("");

    return DialogV2.prompt({
      window: { title: existing ? "Редактировать эпизод" : "Новый эпизод (Run-of-Show)" },
      classes: ["warhammer-dbc", "wh-gmc-dlg"],
      content: `<div class="gmc-form-grid">
        <label class="gmc-span2"><span>Название эпизода</span><input type="text" name="title" value="${esc(existing?.title || "")}" placeholder="Засада в шпилях Улья…" autofocus></label>
        <label class="gmc-span2"><span>Описание / подсказка ГМу</span><input type="text" name="summary" value="${esc(existing?.summary || "")}"></label>
        <label><span>Сцена (+ телепорт отряда)</span><select name="sceneId">${scenes}</select></label>
        <label><span>Музыка (Playlist)</span><select name="playlistId">${playlists}</select></label>
        <label><span>Δ Завеса Варпа</span><input type="number" name="veilDelta" value="${existing?.veilDelta ?? 0}" step="1"></label>
        <label><span>Ужас сцены (0–10, пусто — не менять)</span><input type="number" name="terror" value="${existing?.terror ?? ""}" min="0" max="10"></label>
        <label><span>Освещение</span><select name="light">${lights}</select></label>
        <label><span>SFX-пэд при пуске</span><input type="text" name="soundKey" value="${esc(existing?.soundKey || "")}" placeholder="klaxon / warp_bell / vox…"></label>
        <label><span>Волна подкреплений</span><select name="waveId">${waves}</select></label>
        <label><span>Раздатка игрокам</span><select name="handoutId">${handouts}</select></label>
      </div>`,
      ok: {
        label: "Сохранить",
        callback: (_e, btn) => {
          const f = btn.form.elements;
          return {
            id: existing?.id || randomId(8),
            done: Boolean(existing?.done),
            title: f.title.value.trim() || "Эпизод",
            summary: f.summary.value.trim(),
            sceneId: f.sceneId.value,
            playlistId: f.playlistId.value,
            veilDelta: Number(f.veilDelta.value) || 0,
            terror: f.terror.value === "" ? "" : Math.max(0, Math.min(10, Number(f.terror.value) || 0)),
            light: f.light.value,
            soundKey: f.soundKey.value.trim(),
            waveId: f.waveId.value,
            handoutId: f.handoutId.value
          };
        }
      },
      rejectClose: false
    });
  }

  static async #onAddBeat() {
    const beat = await CampaignHub.#promptBeat(null);
    if (!beat) return;
    const hub = readCampaignHub();
    hub.session.beats.push(beat);
    await saveCampaignHub(hub);
    this.render();
  }

  static async #onEditBeat(_ev, target) {
    const hub = readCampaignHub();
    const cur = hub.session.beats.find(b => b.id === target.dataset.id);
    if (!cur) return;
    const next = await CampaignHub.#promptBeat(cur);
    if (!next) return;
    const idx = hub.session.beats.findIndex(b => b.id === cur.id);
    hub.session.beats[idx] = next;
    await saveCampaignHub(hub);
    this.render();
  }

  static async #onDeleteBeat(_ev, target) {
    const hub = readCampaignHub();
    hub.session.beats = hub.session.beats.filter(b => b.id !== target.dataset.id);
    await saveCampaignHub(hub);
    this.render();
  }

  static async #onToggleBeatDone(_ev, target) {
    const hub = readCampaignHub();
    const b = hub.session.beats.find(x => x.id === target.dataset.id);
    if (!b) return;
    b.done = !b.done;
    await saveCampaignHub(hub);
    this.render();
  }

  /** 8-шаговый запуск эпизода в 1 клик! */
  static async #onLaunchBeat(_ev, target) {
    const hub = readCampaignHub();
    const b = hub.session.beats.find(x => x.id === target.dataset.id);
    if (!b) return;
    const destination = b.sceneId ? globalThis.game?.scenes?.get(b.sceneId) : globalThis.canvas?.scene;
    if (b.sceneId && (!destination || !await transferPartyToScene(b.sceneId, { activate: true }))) {
      globalThis.ui?.notifications?.warn?.("Эпизод не запущен. Проверьте сцену назначения и перенос отряда.");
      return;
    }
    if (b.playlistId) {
      const m = await import("./soundboard.mjs");
      await m.playMoodPlaylist(b.playlistId);
    }
    const scId = b.sceneId || globalThis.canvas?.scene?.id;
    if (b.veilDelta && destination) await veilShift(destination, b.veilDelta, `Эпизод: ${b.title}`);
    if (scId && (b.terror !== "" || b.light)) {
      await applyNightToScenes([scId], {
        ...(b.terror !== "" ? { terror: Number(b.terror) } : {}),
        ...(b.light ? { light: b.light, syncDarkness: true } : {}),
        reason: `Эпизод: ${b.title}`
      });
    }
    if (b.soundKey) {
      const m = await import("./soundboard.mjs");
      await m.playSoundByQuery(b.soundKey);
    }
    if (b.waveId) {
      const m = await import("./encounter-director.mjs");
      await m.triggerEncounterWave(b.waveId, { startCombat: true });
    }
    if (b.handoutId) {
      const m = await import("./handouts-spotlight.mjs");
      const it = m.readHandoutsArchive().items.find(x => x.id === b.handoutId);
      if (it) m.broadcastHandout(it);
    }
    b.done = true;
    await saveCampaignHub(hub);
    await appendSessionLog(`Запущен эпизод: ${b.title}${b.summary ? ` — ${b.summary}` : ""}`, { category: "scene", isPublic: true });
    globalThis.ui?.notifications?.info?.(`Эпизод «${b.title}» запущен!`);
    this.render();
  }

  static async #onAddSecret() {
    const DialogV2 = globalThis.foundry?.applications?.api?.DialogV2;
    const text = await DialogV2.prompt({
      window: { title: "Новая зацепка / секрет" },
      classes: ["warhammer-dbc", "wh-gmc-dlg"],
      content: `<textarea name="txt" class="gmc-textarea" placeholder="Факт, улика или слух…" autofocus></textarea>`,
      ok: { label: "Добавить", callback: (_e, btn) => btn.form.elements.txt.value.trim() },
      rejectClose: false
    });
    if (!text) return;
    const hub = readCampaignHub();
    hub.session.secrets.push({ id: randomId(6), text, done: false });
    await saveCampaignHub(hub);
    this.render();
  }

  static async #onToggleSecret(_ev, target) {
    const hub = readCampaignHub();
    const s = hub.session.secrets.find(x => x.id === target.dataset.id);
    if (!s) return;
    s.done = !s.done;
    await saveCampaignHub(hub);
    this.render();
  }

  static async #onDeleteSecret(_ev, target) {
    const hub = readCampaignHub();
    hub.session.secrets = hub.session.secrets.filter(x => x.id !== target.dataset.id);
    await saveCampaignHub(hub);
    this.render();
  }

  static async #onToggleRecording() {
    const hub = readCampaignHub();
    hub.log.recording = !hub.log.recording;
    await saveCampaignHub(hub);
    this.render();
  }

  static async #onAddLogEntry() {
    const inp = this.element?.querySelector("input[name='hubLogInput']");
    const pub = this.element?.querySelector("input[name='hubLogPublic']");
    const txt = inp?.value?.trim();
    if (!txt) return;
    await appendSessionLog(txt, { isPublic: Boolean(pub?.checked), force: true });
    if (inp) inp.value = "";
    this.render();
  }

  static async #onDeleteLogEntry(_ev, target) {
    const hub = readCampaignHub();
    hub.log.entries = hub.log.entries.filter(e => e.id !== target.dataset.id);
    await saveCampaignHub(hub);
    this.render();
  }

  static async #onCopyDiscord(_ev, target) {
    const includeSecrets = target.dataset.secrets === "1";
    const md = buildDiscordRecap({ includeSecrets });
    try {
      await navigator.clipboard.writeText(md);
      globalThis.ui?.notifications?.info?.("Сводка скопирована в буфер обмена (Discord Markdown).");
    } catch {
      globalThis.ui?.notifications?.warn?.("Не удалось скопировать в буфер — откройте консоль или сохраните в Журнал.");
    }
  }

  static async #onSaveJournal() {
    const hub = readCampaignHub();
    const md = buildDiscordRecap({ includeSecrets: true });
    const html = md.split("\n").map(l => `<p>${esc(l)}</p>`).join("");
    const doc = await globalThis.JournalEntry.create({
      name: `Хроника — Сессия #${hub.session.number}: ${hub.session.title}`,
      pages: [{ name: "Отчёт сессии", type: "text", text: { content: html } }]
    });
    doc?.sheet?.render?.(true);
    globalThis.ui?.notifications?.info?.("Летопись сохранена в Журнал мира.");
  }

  static #onOpenRelations() {
    globalThis.game?.warhammerDBC?.openRelationsGraph?.();
  }

  static async #onQuickNpc() {
    const m = await import("./quick-actions.mjs");
    await m.openImprovNpcDialog();
  }

  static async #onEditNpcMeta(_ev, target) {
    const actor = await globalThis.fromUuid?.(target.dataset.uuid);
    if (!actor) return;
    const meta = actor.getFlag?.(SYS, "npcMeta") || {};
    const DialogV2 = globalThis.foundry?.applications?.api?.DialogV2;
    const stOpts = Object.entries(NPC_STATUSES).map(([k, v]) => `<option value="${k}"${k === (meta.status || "alive") ? " selected" : ""}>${v.label}</option>`).join("");
    const attOpts = Object.entries(NPC_ATTITUDES).map(([k, v]) => `<option value="${k}"${k === String(meta.attitude ?? "0") ? " selected" : ""}>${v}</option>`).join("");
    const res = await DialogV2.prompt({
      window: { title: `Досье НИП: ${actor.name}` },
      classes: ["warhammer-dbc", "wh-gmc-dlg"],
      content: `<div class="gmc-form-grid">
        <label><span>Фракция</span><input type="text" name="faction" value="${esc(meta.faction || "")}"></label>
        <label><span>Локация</span><input type="text" name="location" value="${esc(meta.location || "")}"></label>
        <label><span>Статус</span><select name="status">${stOpts}</select></label>
        <label><span>Отношение</span><select name="attitude">${attOpts}</select></label>
        <label class="gmc-span2"><span>Голос / манера</span><input type="text" name="voice" value="${esc(meta.voice || "")}"></label>
        <label class="gmc-span2"><span>Заметки / долги / секреты</span><textarea name="notes" class="gmc-textarea" style="min-height:70px">${esc(meta.notes || "")}</textarea></label>
      </div>`,
      ok: {
        label: "Сохранить",
        callback: (_e, btn) => {
          const f = btn.form.elements;
          return { faction: f.faction.value.trim(), location: f.location.value.trim(), status: f.status.value, attitude: f.attitude.value, voice: f.voice.value.trim(), notes: f.notes.value.trim() };
        }
      },
      rejectClose: false
    });
    if (!res) return;
    await actor.setFlag(SYS, "npcMeta", res);
    this.render();
  }

  static async #onOpenActor(_ev, target) {
    (await globalThis.fromUuid?.(target.dataset.uuid))?.sheet?.render?.(true);
  }

  static async #onAddFront() {
    const DialogV2 = globalThis.foundry?.applications?.api?.DialogV2;
    const clocks = setting("gmcProgressClocks", { clocks: [] })?.clocks ?? [];
    const clkOpts = `<option value="">— без часов —</option><option value="__new__">+ Создать новые Часы (6 сегм.)</option>`
      + clocks.map(c => `<option value="${esc(c.id)}">${esc(c.name)} (${c.filled}/${c.segments})</option>`).join("");
    const data = await DialogV2.prompt({
      window: { title: "Новый Фронт / Угроза" },
      classes: ["warhammer-dbc", "wh-gmc-dlg"],
      content: `<div class="gmc-form-grid">
        <label class="gmc-span2"><span>Название фронта</span><input type="text" name="name" placeholder="Культ Багровой Завесы…" autofocus></label>
        <label class="gmc-span2"><span>Конечная цель угрозы</span><input type="text" name="goal" placeholder="Призвать Варп-шторм над сектором"></label>
        <label class="gmc-span2"><span>Привязать Часы прогресса</span><select name="clockId">${clkOpts}</select></label>
        <label class="gmc-span2"><span>Зловещие предзнаменования (по строкам)</span><textarea name="portents" class="gmc-textarea" style="min-height:70px"></textarea></label>
      </div>`,
      ok: {
        label: "Создать",
        callback: (_e, btn) => {
          const f = btn.form.elements;
          return { name: f.name.value.trim() || "Фронт", goal: f.goal.value.trim(), clockId: f.clockId.value, portents: f.portents.value.trim() };
        }
      },
      rejectClose: false
    });
    if (!data) return;
    let clockId = data.clockId;
    if (clockId === "__new__") {
      const m = await import("./clocks-timers.mjs");
      const created = await m.createClock({ name: data.name, segments: 6, pinned: false, visibleToPlayers: false });
      clockId = created?.id || "";
    }
    const hub = readCampaignHub();
    hub.fronts.push({ id: randomId(8), name: data.name, goal: data.goal, portents: data.portents, clockId });
    await saveCampaignHub(hub);
    this.render();
  }

  static async #onTickFrontClock(_ev, target) {
    const m = await import("./clocks-timers.mjs");
    await m.tickClock(target.dataset.clockId, Number(target.dataset.delta) || 1);
    this.render();
  }

  static async #onDeleteFront(_ev, target) {
    const hub = readCampaignHub();
    hub.fronts = hub.fronts.filter(f => f.id !== target.dataset.id);
    await saveCampaignHub(hub);
    this.render();
  }

  static async #onFinishSession() {
    if (this._finishing) return;
    this._finishing = true;
    try {
      await this.#flushSession();
      await this.#finishSession();
    } finally { this._finishing = false; }
  }

  async #finishSession() {
    const el = this.element;
    const xp = Number(el?.querySelector("input[name='wizXp']")?.value) || 0;
    const pf = Number(el?.querySelector("input[name='wizPf']")?.value) || 0;
    const nextTitle = el?.querySelector("input[name='wizNextTitle']")?.value?.trim() || "";
    const hub = readCampaignHub();
    if (xp || pf || hub.session.pendingAward) {
      // Persist the recipient list before the first payment. Each receipt lives in
      // the same Actor update as XP and PF, so retries skip committed recipients.
      const reward = hub.session.pendingAward || {
        id: randomId(16), xp, pf, actors: getPartyActors().map(a => a.id)
      };
      if (!hub.session.pendingAward) {
        hub.session.pendingAward = reward;
        await saveCampaignHub(hub);
        if (readCampaignHub().session.pendingAward?.id !== reward.id) return refuse("Не удалось сохранить список наград.");
      }
      const party = reward.actors.map(id => game.actors.get(id));
      if (party.some(a => !a)) return refuse("Получатель награды не найден. Проверьте состав отряда.");
      await grantAward(party, {
        xp: reward.xp, pf: reward.pf, rewardId: reward.id,
        reason: `Итоги сессии #${hub.session.number}: ${hub.session.title}`
      });
      if (party.some(a => a.getFlag(SYS, "sessionRewardId") !== reward.id)) {
        return refuse("Не все награды записаны. При повторе опыт получат только пропущенные участники.");
      }
      delete hub.session.pendingAward;
    }
    const carriedSecrets = (hub.session.secrets || []).filter(s => !s.done);
    hub.session.number = (Number(hub.session.number) || 1) + 1;
    hub.session.title = nextTitle || `Глава ${hub.session.number}`;
    hub.session.beats = [];
    hub.session.secrets = carriedSecrets;
    hub.log.entries = [];
    hub.log.recording = false;
    await saveCampaignHub(hub);
    if (readCampaignHub().session.number !== hub.session.number) {
      return refuse("Не удалось сохранить завершение сессии. Повторите действие.");
    }
    globalThis.ui?.notifications?.info?.(`Сессия завершена! Подготовлена сессия #${hub.session.number} (перенесено нераскрытых зацепок: ${carriedSecrets.length}).`);
    this.activeTab = "beats";
    this.render();
  }
}
