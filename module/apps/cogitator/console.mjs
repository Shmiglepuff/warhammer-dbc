// module/apps/cogitator/console.mjs
// Консоль когитатора (просмотр / правка / взлом / дневник) и live-хуки JournalEntry.

import { COG_SECURITY } from "../cogitator-gen.mjs";
import { HACK_GAME_TYPES } from "../../constants/hacking-minigames.mjs";
import { WhAppBase } from "../../sheets/v2/legacy-app.mjs";
import { ensureStyle } from "../../helpers/lazy-css.mjs";
import {
  NS, FLAG, secLabel, defaultCogitator,
  normalizePageFolders, buildPageTreeRows, buildFolderSelectOptions, getFolderPathLabel,
  userQualifiesBinary, canEditCogitator, getCogOwnerIds, buildOwnerOwnershipPatch,
  pageCommands, extractInlineLinkTargets,
  getCog, isCog, _consoles, refreshCogManager
} from "./model.mjs";
import { scrapText, buildCogStyle, safeImgUrl, renderBody } from "./render-text.mjs";
import { bootLines, runBoot, typeOut } from "./effects.mjs";
import { CogCast, clearCastScrapFor } from "./cast.mjs";
import { showBodyContextMenu, openLinkDialog, openPasswordDialog, wireEditListeners } from "./authoring.mjs";
import { findHackerActor, runCogitatorHack, saveCogitatorDiary, runCogitatorAction } from "./hack.mjs";

const _sessionState = new Map();
function _getSessionEntry(journalId) {
  const key = `${journalId}:${globalThis.game?.user?.id || "anon"}`;
  let st = _sessionState.get(key);
  if (!st) {
    st = { unlocked: new Set(), lockUntil: 0, alarm: false };
    _sessionState.set(key, st);
  }
  return st;
}

/** Синхронизирует локальный набор взломанных страниц на клиенте с мировым флагом `hackedPages`. */
export function syncSessionHackedPages(journalId, hackedPages = []) {
  const persisted = new Set(Array.isArray(hackedPages) ? hackedPages : []);
  const prefix = `${journalId}:`;
  let removedAny = false;
  for (const [k, st] of _sessionState.entries()) {
    if (!k.startsWith(prefix) || !st?.unlocked) continue;
    for (const pid of [...st.unlocked]) {
      if (!persisted.has(pid)) {
        st.unlocked.delete(pid);
        removedAny = true;
      }
    }
  }
  const app = _consoles.get(journalId);
  if (app && removedAny) {
    app.found = [];
    app.foundPage = null;
    app.cmdMsg = "> СИСТЕМА ЗАЩИТЫ ВОССТАНОВЛЕНА";
  }
  return removedAny;
}

/** Сбрасывает статус «ВЗЛОМАН» у когитатора (только ГМ) и обновляет все открытые окна. */
export async function resetCogitatorHacks(journal) {
  if (!globalThis.game?.user?.isGM || !journal) return false;
  syncSessionHackedPages(journal.id, []);
  const app = _consoles.get(journal.id);
  if (app) {
    app.unlocked.clear();
    app.found = [];
    app.foundPage = null;
    if (app.draft) app.draft.hackedPages = [];
    app.cmdMsg = "> СИСТЕМА ЗАЩИТЫ ВОССТАНОВЛЕНА";
  }
  await journal.update({ [`flags.${NS}.${FLAG}.hackedPages`]: [] });
  if (app?.rendered) app.render(false);
  refreshCogManager();
  return true;
}

export class CogitatorConsole extends WhAppBase {
  static get defaultOptions() {
    return foundry.utils.mergeObject(super.defaultOptions, {
      classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-cogterm"],
      template: "systems/warhammer-dbc/templates/apps/cogitator.hbs",
      width: 720, height: 660, resizable: true
    });
  }
  constructor(journalId, edit = false, options = {}) {
    super(foundry.utils.mergeObject({ id: "wh-cog-" + journalId }, options, { inplace: false }));
    this.journalId = journalId;
    this.mode = "view";
    this.editTab = "pages";
    this.currentPageId = null;
    this.selectedPageId = null;
    this._collapsedFolders = new Set();
    this.draft = null;
    this.draftPrivate = false;
    this.cmdMsg = "";
    this.asPlayer = false;
    this._booted = false;
    this._typedPage = null;
    this._cancelBoot = null;
    this._uiTimers = new Set();
    this._renderAbort = null;
    this._hacking = false;
    this._saving = false;
    const sess = _getSessionEntry(journalId);
    this._sess = sess;
    this.unlocked = sess.unlocked;
    this.found = [];
    if (edit && canEditCogitator(this.journal)) this._initDraft();
  }
  get lockUntil() { return this._sess?.lockUntil || 0; }
  set lockUntil(v) { if (this._sess) this._sess.lockUntil = Number(v) || 0; }
  get _alarm() { return Boolean(this._sess?.alarm); }
  set _alarm(v) { if (this._sess) this._sess.alarm = Boolean(v); }
  _stopBoot() {
    if (this._cancelBoot) {
      this._cancelBoot();
      this._cancelBoot = null;
    }
  }
  _initDraft() {
    this._stopBoot();
    this._stopLockTimer();
    this._stopScrap();
    this.draft = foundry.utils.deepClone(getCog(this.journal)) || defaultCogitator();
    this.draft.folders = Array.isArray(this.draft.folders) ? this.draft.folders : [];
    normalizePageFolders(this.draft);
    this._collapsedFolders = new Set();
    const normOwners = getCogOwnerIds(this.draft);
    this.draft.ownerUserIds = normOwners;
    this.draft.ownerUserId = normOwners[0] || "";
    this._draftBase = foundry.utils.deepClone(this.draft);
    const L = globalThis.CONST?.DOCUMENT_OWNERSHIP_LEVELS?.OBSERVER ?? 2;
    this.draftPrivate = (this.journal?.ownership?.default ?? 0) < L;
    this.editTab = "pages";
    this.selectedPageId = this.draft.startPage || this.draft.pages[0]?.id;
    this.mode = "edit";
    if (this.rendered && typeof this.setPosition === "function") {
      const w = Number(this.position?.width) || 0;
      const h = Number(this.position?.height) || 0;
      if (w < 880 || h < 660) {
        this.setPosition({ width: Math.max(880, w), height: Math.max(660, h) });
      }
    }
  }
  _getHeaderControls() {
    const controls = super._getHeaderControls ? super._getHeaderControls() : [];
    const canEdit = canEditCogitator(this.journal);
    if (game.user.isGM) {
      controls.unshift(
        {
          action: "cog-eye",
          icon: "fa-solid fa-eye",
          label: "Глазами игрока ⇄ ГМ",
          onClick: () => {
            if (this.mode === "edit") { this.draft = null; this.mode = "view"; this.currentPageId = null; }
            this.asPlayer = !this.asPlayer;
            this.render(false);
          }
        },
        {
          action: "cog-pin",
          icon: "fa-solid fa-map-pin",
          label: "Кнопкой на сцену",
          onClick: () => {
            import("./scene-pins.mjs")
              .then(m => m.startPinPlacement(this.journalId))
              .catch(err => console.warn("warhammer-dbc | cog-pin:", err));
          }
        },
        {
          action: "cog-cast",
          icon: "fa-solid fa-tower-broadcast",
          label: "Всем на экран",
          onClick: async () => {
            if (CogCast.isCasting(this.journalId)) CogCast.stop();
            else await CogCast.start(this);
            this.render(false);
          }
        }
      );
    }
    if (canEdit) {
      controls.unshift({
        action: "cog-edit",
        icon: "fa-solid fa-pen",
        label: "Правка ⇄ Консоль",
        onClick: () => {
          if (this.mode === "edit") { this.draft = null; this.mode = "view"; this.currentPageId = null; }
          else { this._initDraft(); }
          this.render(false);
        }
      });
    }
    return controls;
  }

  _showBodyMenu(ev, el) { showBodyContextMenu(this, ev, el); }
  async _linkDialog(ta, page, s, e) { return openLinkDialog(this, ta, page, s, e); }
  async _passwordDialog(page) { return openPasswordDialog(this, page); }

  get journal() { return game.journal.get(this.journalId); }
  get title() {
    return (getCog(this.journal)?.title || "Когитатор") + (this.mode === "edit" ? " — правка" : "");
  }
  _page(data, id) { return data?.pages?.find(p => p.id === id) || data?.pages?.[0] || null; }

  _submitCommand(raw) {
    const cmd = (raw || "").trim();
    if (!cmd) return;
    const d = getCog(this.journal);
    const page = this._page(d, this.currentPageId);
    const norm = cmd.toLowerCase();
    if (this._lockLeft() > 0 && !game.user.isGM) {
      this.cmdMsg = `> ТЕРМИНАЛ ЗАБЛОКИРОВАН: ${this._lockLeft()} С`; this.render(false); return;
    }
    if (["взлом", "взломать", "hack", "override"].includes(norm)) { this._hack(); return; }
    const link = pageCommands(page).find(c => c.target && c.cmd === norm);
    if (link) { this.cmdMsg = ""; this.currentPageId = link.target; this.render(false); return; }
    if (["0", "назад", "back", "меню", "menu", "exit"].includes(norm) && d?.startPage && this.currentPageId !== d.startPage) {
      this.cmdMsg = ""; this.currentPageId = d.startPage; this.render(false); return;
    }
    this.cmdMsg = `> ${cmd}: КОМАНДА НЕ РАСПОЗНАНА`;
    this.render(false);
  }

  _isPageUnlocked(d, pageId) {
    if (!pageId) return false;
    if (this.unlocked.has(pageId)) return true;
    return Array.isArray(d?.hackedPages) && d.hackedPages.includes(pageId);
  }
  async _resetHacks() {
    if (!game.user.isGM || !this.journal) return;
    await resetCogitatorHacks(this.journal);
  }
  async _runAction(actionId) { return runCogitatorAction(this, actionId); }

  _lockLeft() { return Math.max(0, Math.ceil((this.lockUntil - Date.now()) / 1000)); }
  _hacker() { return findHackerActor(); }
  async _hack() { return runCogitatorHack(this); }
  async _saveDiary(text) { return saveCogitatorDiary(this, text); }

  _stopScrap() { if (this._scrapTimer) { clearInterval(this._scrapTimer); this._scrapTimer = null; } }
  _stopLockTimer() { if (this._lockTimer) { clearInterval(this._lockTimer); this._lockTimer = null; } }
  _stopUiTimers() {
    if (!this._uiTimers) return;
    for (const id of this._uiTimers) clearTimeout(id);
    this._uiTimers.clear();
  }
  _scheduleUiTimer(fn, ms) {
    this._uiTimers ||= new Set();
    const id = setTimeout(() => {
      this._uiTimers?.delete(id);
      if (this.rendered) fn();
    }, ms);
    this._uiTimers.add(id);
    return id;
  }
  _abortRenderListeners() {
    if (this._renderAbort) {
      this._renderAbort.abort();
      this._renderAbort = null;
    }
  }

  async close(options) {
    this._closeBodyMenu?.();
    this._stopBoot();
    this._stopUiTimers();
    this._abortRenderListeners();
    this._stopScrap();
    this._stopLockTimer();
    if (CogCast.isCasting(this.journalId)) {
      clearCastScrapFor(this.journalId);
      CogCast.stop();
    }
    if (_consoles.get(this.journalId) === this) _consoles.delete(this.journalId);
    this._booted = false; this._typedPage = null;
    return super.close(options);
  }

  getData() {
    const j = this.journal;
    if (!j) return { missing: true };
    const isGM = game.user.isGM;
    const canEdit = canEditCogitator(j);

    if (this.mode === "edit") {
      const d = this.draft;
      normalizePageFolders(d);
      const page = this._page(d, this.selectedPageId);
      this.selectedPageId = page?.id || null;
      const treeRows = buildPageTreeRows(d, { selectedPageId: this.selectedPageId, collapsedIds: this._collapsedFolders });
      const curFolderId = page?.folderId || "";
      const folderOptions = buildFolderSelectOptions(d.folders).map(o => ({ ...o, selected: o.id === curFolderId }));
      const hasFolders = d.folders.length > 0;
      const allCollapsed = hasFolders && d.folders.every(f => this._collapsedFolders.has(f.id));
      const pageOptions = d.pages.map(pp => {
        const fp = getFolderPathLabel(d.folders, pp.folderId);
        return { id: pp.id, name: fp ? `${fp} / ${pp.name}` : pp.name };
      });
      const acc = d.binaryAccess ||= { techpriest: true, users: [] };
      const ownerIds = getCogOwnerIds(d);
      const ownerSet = new Set(ownerIds);
      const resolvedInputMode = page?.inputMode || ((page?.inputText || Object.keys(page?.entries || {}).length > 0) ? "note" : "log");
      const activeTab = (this.editTab === "access" && !isGM) ? "pages" : (this.editTab || "pages");
      const themeSwatches = [
        { key: "imperial", label: "Изумруд", fg: "#33ff66", bg: "#020a04", accent: "#8dffb0" },
        { key: "medical", label: "Медблок", fg: "#6be3ff", bg: "#02090e", accent: "#c8f4ff" },
        { key: "mechanicus", label: "Механикус", fg: "#ffae33", bg: "#0d0702", accent: "#ffd98a" },
        { key: "night", label: "Нострамо", fg: "#9ac4ff", bg: "#050814", accent: "#e0edff" },
        { key: "heretic", label: "Скрапкод", fg: "#ff5447", bg: "#0e0303", accent: "#ff9f94" },
        { key: "warp", label: "Эмпирей", fg: "#c77dff", bg: "#090312", accent: "#e8c5ff" }
      ];
      return {
        edit: true, isGM, canEdit,
        editTab: activeTab,
        isPagesTab: activeTab === "pages",
        isAccessTab: activeTab === "access",
        isAppearanceTab: activeTab === "appearance",
        title: d.title, theme: d.theme,
        themeSwatches,
        ownerIds,
        ownersCount: ownerIds.length,
        draftPrivate: !!this.draftPrivate,
        ownerPlayers: game.users.filter(u => !u.isGM).map(u => ({ id: u.id, name: u.name, selected: ownerSet.has(u.id) })),
        clickableTokens: !!d.clickableTokens,
        hackable: d.hackable !== false,
        hackedCount: Array.isArray(d.hackedPages) ? d.hackedPages.length : 0,
        hasHackedAny: (Array.isArray(d.hackedPages) && d.hackedPages.length > 0) || this.unlocked.size > 0,
        allowPlayerSelfHack: d.allowPlayerSelfHack === true,
        infoWard: Math.max(0, Math.trunc(Number(d.infoWard) || 0)),
        securityOptions: COG_SECURITY.map(o => ({ ...o, modStr: (o.mod >= 0 ? "+" : "") + o.mod, selected: o.key === (d.security || "mid") })),
        hackGameOptions: [
          { key: "auto", label: "Автоподбор", selected: !d.hackGame || d.hackGame === "auto" },
          ...HACK_GAME_TYPES.map(g => ({ key: g.key, label: `${g.short} — ${g.label}`, selected: d.hackGame === g.key })),
          { key: "dice", label: "Только бросок 1d100", selected: d.hackGame === "dice" }
        ],
        binTechpriest: acc.techpriest !== false,
        players: game.users.filter(u => !u.isGM).map(u => ({ id: u.id, name: u.name, allowed: (acc.users || []).includes(u.id) })),
        startPage: d.startPage,
        pagesCount: d.pages.length,
        foldersCount: d.folders.length,
        hasFolders,
        allCollapsed,
        canDeletePage: d.pages.length > 1,
        treeRows,
        folderOptions,
        pages: d.pages.map((p, i) => ({
          id: p.id, name: p.name, folderId: p.folderId || "", selected: p.id === this.selectedPageId,
          isStart: p.id === d.startPage,
          hasInput: !!p.input,
          actionsCount: (p.actions || []).length,
          linksCount: (p.links || []).length,
          idx: i, isFirst: i === 0, isLast: i === d.pages.length - 1
        })),
        page: page ? {
          ...page,
          folderId: page.folderId || "",
          isStart: page.id === d.startPage,
          inputMode: resolvedInputMode,
          prompt: page.prompt ?? "ВВЕДИТЕ КОМАНДУ:",
          previewImg: safeImgUrl(page.image || ""),
          editorStyle: buildCogStyle(d, page),
          links: (page.links || []).map((lk, i) => ({ idx: i, token: lk.token, command: lk.command || "", target: lk.target })),
          actions: (page.actions || []).map((a, i) => ({
            idx: i, id: a.id, label: a.label || "", type: a.type || "toggle",
            locked: !!a.locked, onLabel: a.onLabel || "ВКЛ", offLabel: a.offLabel || "ВЫКЛ",
            text: a.text || "", isToggleLike: a.type !== "clue"
          })),
          pageOptions
        } : null,
        previewStyle: buildCogStyle(d, null),
        pageOptions
      };
    }

    const d = getCog(j);
    if (!this.currentPageId) this.currentPageId = d?.startPage || d?.pages?.[0]?.id || null;
    const page = this._page(d, this.currentPageId);
    const asPlayer = isGM && this.asPlayer;
    const qualifies = asPlayer ? false : userQualifiesBinary(d);
    const gmView = isGM && !asPlayer;
    const ownerNames = getCogOwnerIds(d).map(uid => game.users.get(uid)?.name || "").filter(Boolean);
    const ownerName = ownerNames.length <= 2
      ? ownerNames.join(", ")
      : `${ownerNames.slice(0, 2).join(", ")} +${ownerNames.length - 2}`;
    const ownerFullNames = ownerNames.join(", ");
    const inputPage   = !!page?.input;
    const inputShared = !!page?.inputShared;
    const inputMode = inputPage
      ? (page.inputMode || ((page.inputText || Object.keys(page.entries || {}).length > 0) ? "note" : "log"))
      : "note";
    const isLogMode = inputPage && inputMode === "log";
    const isNoteMode = inputPage && inputMode !== "log";
    const inputValue  = isNoteMode
      ? (inputShared ? (page.inputText || "") : ((page.entries || {})[game.user.id] || ""))
      : "";
    const diaryEntries = (isGM && isNoteMode && !inputShared)
      ? Object.entries(page.entries || {})
          .map(([uid, txt]) => ({ name: game.users.get(uid)?.name || uid, text: txt }))
          .filter(e => e.text && e.text.trim())
      : [];
    const rawLogList = isLogMode
      ? (inputShared
        ? (Array.isArray(page.logEntries) ? page.logEntries : [])
        : (Array.isArray(page.userLogs?.[game.user.id]) ? page.userLogs[game.user.id] : []))
      : [];
    const logFeed = rawLogList.map(e => ({
      id: e.id,
      stamp: e.stamp || "",
      author: e.author || "",
      showAuthor: inputShared && Boolean(e.author),
      text: e.text || "",
      targetUserId: game.user.id,
      canDel: Boolean(isGM || canEdit || e.authorId === game.user.id)
    }));
    const gmLogArchives = (isGM && !asPlayer && isLogMode && !inputShared)
      ? Object.entries(page.userLogs || {})
          .filter(([uid, arr]) => uid !== game.user.id && Array.isArray(arr) && arr.length)
          .map(([uid, arr]) => ({
            uid,
            name: game.users.get(uid)?.name || uid,
            entries: arr.map(e => ({ id: e.id, stamp: e.stamp || "", text: e.text || "", targetUserId: uid }))
          }))
      : [];
    const pageChanged = this._typedPage !== page?.id;
    const boot = !this._booted;
    const pageUnlocked = this._isPageUnlocked(d, page?.id);
    const hasHackedAny = (Array.isArray(d?.hackedPages) && d.hackedPages.length > 0) || this.unlocked.size > 0;
    const hasLockedActions = (page?.actions || []).some(a => a.locked);
    const hasSecrets = /【B】/.test(page?.body || "") || (page?.links || []).some(l => !l.token && l.command) || hasLockedActions;
    const namesById = Object.fromEntries((d?.pages || []).map(p => [p.id, p.name]));
    const inlineTargets = extractInlineLinkTargets(page, d?.clickableTokens !== false);
    const seenTargets = new Set();
    const navButtons = [];
    for (const c of pageCommands(page)) {
      if (!c.target || seenTargets.has(c.target)) continue;
      // Не дублируем пункты меню, которые уже кликабельны прямо внутри экрана терминала
      if (inlineTargets.has(c.target)) continue;
      // Не раскрываем скрытые парольные ссылки в панели навигации (если страница ещё не взломана)
      const isHiddenPass = (page?.links || []).some(l => l.target === c.target && !l.token && l.command);
      if (isHiddenPass && !gmView && !pageUnlocked) continue;
      seenTargets.add(c.target);
      navButtons.push({
        cmd: c.cmd,
        target: c.target,
        label: namesById[c.target] || c.cmd.toUpperCase()
      });
    }
    const showBack = Boolean(
      d?.startPage && page?.id && d.startPage !== page.id
      && !seenTargets.has(d.startPage) && !inlineTargets.has(d.startPage)
    );
    const actionButtons = (page?.actions || []).map(a => {
      const blocked = Boolean(a.locked) && !gmView && !pageUnlocked;
      const active = a.type === "clue" ? !!a.claimed : !!a.state;
      const badge = blocked
        ? "ЗАБЛОК."
        : (a.type === "clue" ? (active ? "ИЗВЛЕЧЕНО" : "В ЧАТ") : (active ? (a.onLabel || "ВКЛ") : (a.offLabel || "ВЫКЛ")));
      const icon = blocked ? "fa-lock"
        : a.type === "clue" ? (active ? "fa-check" : "fa-file-export")
        : a.type === "sceneDoors" ? (active ? "fa-door-open" : "fa-door-closed")
        : a.type === "alarm" ? "fa-triangle-exclamation"
        : (active ? "fa-toggle-on" : "fa-toggle-off");
      return { id: a.id, label: a.label, type: a.type, blocked, active, badge, icon };
    });
    return {
      edit: false, isGM, canEdit, asPlayer, ownerName, ownerFullNames,
      boot, typeIt: pageChanged && !boot, pageId: page?.id || "",
      bootLines: boot ? bootLines(d) : [],
      broadcasting: isGM && CogCast.isCasting(this.journalId),
      hackable: d?.hackable !== false && hasSecrets && !pageUnlocked,
      hasHackedAny,
      pageUnlocked,
      infoWard: Math.max(0, Math.trunc(Number(d?.infoWard) || 0)),
      secLabel: secLabel(d?.security), lockLeft: this._lockLeft(), alarm: this._alarm,
      found: this.foundPage === page?.id ? this.found : [],
      imageUrl: safeImgUrl(page?.image || ""),
      bodyHtml: renderBody(page, { clickable: d?.clickableTokens !== false, qualifies, gmView, unlocked: pageUnlocked }),
      navButtons, showBack, actionButtons,
      inputPage, inputShared, isLogMode, isNoteMode, inputValue, diaryEntries, logFeed, gmLogArchives,
      prompt: (page?.prompt ?? "ВВЕДИТЕ КОМАНДУ:"),
      cmdMsg: this.cmdMsg || "",
      style: buildCogStyle(d, page),
      crt: !!d?.theme?.crt
    };
  }

  activateListeners(html) {
    super.activateListeners(html);
    const el = html instanceof HTMLElement ? html : (html?.[0] ?? html);
    const titleEl = this.element?.querySelector?.(".window-title");
    if (titleEl) titleEl.textContent = this.title;
    this._closeBodyMenu?.();
    this._stopBoot();
    this._stopUiTimers();
    this._abortRenderListeners();
    this._stopScrap();
    this._stopLockTimer();
    const abortCtrl = typeof AbortController === "function" ? new AbortController() : null;
    this._renderAbort = abortCtrl;
    const listenerOpts = abortCtrl ? { signal: abortCtrl.signal } : undefined;

    el.querySelectorAll(".cog-link[data-target]").forEach(a => a.addEventListener("click", () => {
      if (this._lockLeft() > 0 && !game.user.isGM) {
        this.cmdMsg = `> ТЕРМИНАЛ ЗАБЛОКИРОВАН: ${this._lockLeft()} С`; this.render(false); return;
      }
      this.cmdMsg = ""; this.currentPageId = a.dataset.target; this.render(false);
    }));
    el.querySelector("[data-act=back]")?.addEventListener("click", () => {
      if (this._lockLeft() > 0 && !game.user.isGM) {
        this.cmdMsg = `> ТЕРМИНАЛ ЗАБЛОКИРОВАН: ${this._lockLeft()} С`; this.render(false); return;
      }
      const d = getCog(this.journal); this.cmdMsg = ""; this.currentPageId = d?.startPage; this.render(false);
    });
    el.querySelector("[data-act=edit]")?.addEventListener("click", () => this._enterEdit());

    if (this.mode === "view") {
      const screen = el.matches?.(".cog-screen") ? el : el.querySelector(".cog-screen");
      const body = el.querySelector(".cog-body");
      const pid = screen?.dataset.page || null;
      if (screen?.querySelector(".cog-boot")) {
        this._booted = true; this._typedPage = pid;
        if (body) body.style.visibility = "hidden";
        this._cancelBoot = runBoot(screen, () => {
          this._cancelBoot = null;
          if (body && body.isConnected) { body.style.visibility = ""; typeOut(body); }
        });
      } else if (screen?.classList.contains("type-it") && body) {
        this._typedPage = pid; typeOut(body);
      }
      if (this._alarm) { this._alarm = false; screen?.classList.add("cog-alarm"); }
      this._stopLockTimer();
      if (this._lockLeft() > 0) {
        this._lockTimer = setInterval(() => {
          if (!this.rendered) { this._stopLockTimer(); return; }
          const t = el.querySelector(".cog-lock b");
          const left = this._lockLeft();
          if (t) t.textContent = left;
          if (left <= 0) { this._stopLockTimer(); this.cmdMsg = "> БЛОКИРОВКА СНЯТА"; this.render(false); }
        }, 1000);
      }
      el.querySelector("[data-act=hack]")?.addEventListener("click", () => this._hack());
      el.querySelector("[data-act=push-hack]")?.addEventListener("click", () => {
        if (!game.user?.isGM) return;
        const d = getCog(this.journal);
        const page = this._page(d, this.currentPageId);
        import("../hacking/boot.mjs").then(m => m.openHackHub({
          tab: "designer",
          prefill: {
            targetTitle: d?.title || this.journal?.name || "Когитатор",
            security: d?.security || "mid",
            infoWard: Math.max(0, Math.trunc(Number(d?.infoWard) || 0)),
            gameKey: (d?.hackGame && d.hackGame !== "dice") ? d.hackGame : "auto",
            linkedCogitator: page ? { journalId: this.journalId, pageId: page.id, label: `${d?.title || "Когитатор"} · ${page.name}` } : null
          }
        })).catch(() => {});
      });
      el.querySelector("[data-act=reset-hacks]")?.addEventListener("click", () => this._resetHacks());
      el.querySelector("[data-act=pin-scene]")?.addEventListener("click", () => {
        import("./scene-pins.mjs").then(m => m.startPinPlacement(this.journalId)).catch(() => {});
      });
      el.querySelectorAll("[data-cog-action]").forEach(b => b.addEventListener("click", () => this._runAction(b.dataset.cogAction)));
      el.querySelector("[data-act=caststop]")?.addEventListener("click", () => { CogCast.stop(); this.render(false); });
      if (game.user.isGM && CogCast.isCasting(this.journalId)) CogCast.page(this);
      // Защита системных комбинаций Ctrl+C / Ctrl+V / Ctrl+X / Ctrl+A / Ctrl+Z от перехвата глобальными хоткеями Foundry
      const guardClipboardKeys = (node) => {
        node?.addEventListener("keydown", (ev) => {
          if (ev.ctrlKey || ev.metaKey) {
            ev.stopPropagation();
            return;
          }
          if (ev.key !== "Escape") ev.stopPropagation();
        });
      };
      screen?.addEventListener("keydown", (ev) => {
        if ((ev.ctrlKey || ev.metaKey) && globalThis.getSelection?.()?.toString()) {
          ev.stopPropagation();
        }
      }, listenerOpts);

      const cmdInput = el.querySelector(".cog-cmd-input") || el.querySelector(".cog-hidden-input");
      const echo = el.querySelector(".cog-echo");
      el.querySelector("[data-act=submit-cmd]")?.addEventListener("click", () => {
        if (cmdInput) this._submitCommand(cmdInput.value);
      });
      if (cmdInput) {
        guardClipboardKeys(cmdInput);
        const focus = () => { try { if (cmdInput.isConnected) cmdInput.focus(); } catch { /* ignore */ } };
        if (!el.querySelector(".cog-input, .cog-log-input")) this._scheduleUiTimer(focus, 30);
        cmdInput.addEventListener("input", () => { if (echo) echo.textContent = cmdInput.value; });
        cmdInput.addEventListener("keydown", (ev) => {
          if (ev.key === "Enter") { ev.preventDefault(); this._submitCommand(cmdInput.value); }
          else if (ev.key === "Escape") { cmdInput.value = ""; if (echo) echo.textContent = ""; }
        });
        screen?.addEventListener("click", (e) => {
          if (globalThis.getSelection?.()?.toString()) return;
          if (e.target.closest("a,button,input,textarea,select,.cog-body,.cog-log-feed,.cog-diary-all")) return;
          focus();
        }, listenerOpts);
      }

      const logInput = el.querySelector(".cog-log-input");
      if (logInput) {
        guardClipboardKeys(logInput);
        const growLog = () => {
          logInput.style.height = "auto";
          logInput.style.height = Math.min(140, Math.max(32, logInput.scrollHeight)) + "px";
        };
        const submitLog = async () => {
          const txt = logInput.value.trim();
          if (!txt) return;
          if (this._postingLog) return;
          this._postingLog = true;
          try {
            const saved = await this._saveDiary({ op: "log-add", text: txt });
            if (saved === false) return;
            if (logInput.value.trim() === txt) logInput.value = "";
            growLog();
          } finally { this._postingLog = false; }
          this._scheduleUiTimer(() => {
            this.element?.querySelector?.(".cog-log-input")?.focus();
          }, 20);
        };
        logInput.addEventListener("input", growLog);
        logInput.addEventListener("keydown", (ev) => {
          if (ev.key === "Enter" && !ev.shiftKey) {
            ev.preventDefault();
            submitLog();
          }
        });
        el.querySelector("[data-act=log-add]")?.addEventListener("click", submitLog);
        this._scheduleUiTimer(() => {
          if (!logInput.isConnected) return;
          growLog();
          try { logInput.focus(); } catch { /* ignore */ }
        }, 25);
      }
      el.querySelectorAll("[data-log-del]").forEach(btn => btn.addEventListener("click", async () => {
        const entryId = btn.dataset.logDel || "";
        const targetUserId = btn.dataset.logUid || game.user.id;
        if (!entryId) return;
        await this._saveDiary({ op: "log-del", entryId, targetUserId });
      }));

      const diaryTa = el.querySelector(".cog-input");
      if (diaryTa) {
        guardClipboardKeys(diaryTa);
        diaryTa.addEventListener("mousedown", e => e.stopPropagation());
        diaryTa.addEventListener("change", () => this._saveDiary({ op: "note", text: diaryTa.value }));
        diaryTa.addEventListener("keydown", ev => {
          if (ev.key === "Enter" && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); diaryTa.blur(); }
        });
        const grow = () => {
          if (!diaryTa.isConnected) return;
          diaryTa.style.height = "auto";
          diaryTa.style.height = Math.max(90, diaryTa.scrollHeight) + "px";
        };
        diaryTa.addEventListener("input", grow);
        this._scheduleUiTimer(grow, 0);
      }
      this._stopScrap();
      const scraps = el.querySelectorAll(".cog-scrapcode[data-len]");
      if (scraps.length) {
        this._scrapTimer = setInterval(() => {
          if (!this.rendered) { this._stopScrap(); return; }
          if (document.hidden) return;
          scraps.forEach(s => { s.textContent = scrapText(Number(s.dataset.len) || 40); });
        }, 140);
      }
      return;
    }

    if (this.mode === "edit") {
      el.addEventListener("keydown", ev => {
        if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "s") {
          ev.preventDefault();
          ev.stopPropagation();
          this._save();
        }
      }, listenerOpts);
      el.querySelectorAll("input, textarea").forEach(inp => inp.addEventListener("keydown", ev => {
        if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "s") return;
        if (ev.ctrlKey || ev.metaKey || ev.key !== "Escape") ev.stopPropagation();
      }));
      wireEditListeners(this, el, () => this.render(false));
    }
  }

  _enterEdit() {
    if (!canEditCogitator(this.journal)) return;
    this._initDraft(); this.render(false);
  }

  async _save() {
    if (this._saving || !this.draft) return;
    const j = this.journal;
    if (!j || !canEditCogitator(j)) return;
    this._saving = true;
    try {
      normalizePageFolders(this.draft);
      const prevOwners = getCogOwnerIds(getCog(j));
      const nextOwners = getCogOwnerIds(this.draft);
      this.draft.ownerUserIds = nextOwners;
      this.draft.ownerUserId = nextOwners[0] || "";
      const base = this._draftBase || {}, current = getCog(j) || {};
      const changed = (a, b) => JSON.stringify(a) !== JSON.stringify(b);
      const patch = {};
      for (const [key, value] of Object.entries(this.draft)) {
        if (!changed(value, base[key])) continue;
        // Never send a stale page array with a title edit. If editing the pages
        // themselves, preserve diary data by page id and refuse parallel author edits.
        if (key === "pages" && Array.isArray(base.pages)) {
          const diaryKeys = ["entries", "inputText", "logEntries", "userLogs"];
          const authored = pages => pages.map(page => Object.fromEntries(
            Object.entries(page).filter(([field]) => !diaryKeys.includes(field))
          ));
          const latest = normalizePageFolders(foundry.utils.deepClone(current)).pages || [];
          const deleted = base.pages.filter(page => !value.some(p => p.id === page.id));
          if (changed(authored(base.pages), authored(latest))
              || deleted.some(page => changed(page, latest.find(p => p.id === page.id)))) {
            ui.notifications?.warn("Страницы изменились во время редактирования. Скопируйте правки и откройте актуальную версию.");
            return;
          }
          patch[`flags.${NS}.${FLAG}.pages`] = value.map(page => {
            const from = latest.find(p => p.id === page.id);
            if (!from) return page;
            const updated = { ...page };
            for (const field of diaryKeys) {
              if (Object.hasOwn(from, field)) updated[field] = from[field];
              else delete updated[field];
            }
            return updated;
          });
        } else {
          patch[`flags.${NS}.${FLAG}.${key}`] = value;
        }
      }
      if (base.title !== this.draft.title) patch.name = "Когитатор: " + (this.draft.title || "без имени");
      if (game.user.isGM) {
        Object.assign(patch, buildOwnerOwnershipPatch(prevOwners, nextOwners, { makePrivate: Boolean(this.draftPrivate) }));
      }
      await j.update(patch);
      this.draft = null;
      this.mode = "view";
      this.currentPageId = null;
      if (this.rendered) this.render(false);
      ui.notifications?.info("Когитатор сохранён.");
      refreshCogManager();
    } catch (err) {
      console.error("warhammer-dbc | CogitatorConsole _save:", err);
      ui.notifications?.error(`Когитатор: не удалось сохранить — ${err?.message || err}`);
    } finally {
      this._saving = false;
    }
  }
}

export function openCogitator(journalId, edit = false) {
  let app = _consoles.get(journalId);
  if (!app) {
    app = new CogitatorConsole(journalId, edit);
    _consoles.set(journalId, app);
  } else if (edit && canEditCogitator(app.journal) && app.mode !== "edit") {
    app._initDraft();
  }
  app._lastRenderPromise = ensureStyle("cogitator")
    .then(() => app.render(true))
    .catch(err => {
    if (!app.rendered && _consoles.get(journalId) === app) _consoles.delete(journalId);
    console.error("warhammer-dbc | openCogitator render failed:", err);
    ui.notifications?.error(`Когитатор: не удалось открыть окно — ${err?.message || err}`);
    return null;
  });
  return app;
}

const _cogJournalHookIds = [];

if (typeof Hooks !== "undefined" && !globalThis.__whCogConsoleHooksWired) {
  globalThis.__whCogConsoleHooksWired = true;
  _cogJournalHookIds.push(["updateJournalEntry", Hooks.on("updateJournalEntry", (doc, changes) => {
    if (isCog(doc)) {
      const cogFlags = changes?.flags?.[NS]?.[FLAG];
      const flatKey = `flags.${NS}.${FLAG}.hackedPages`;
      const hackedTouched = Boolean(
        (cogFlags && Object.prototype.hasOwnProperty.call(cogFlags, "hackedPages"))
        || (changes && Object.prototype.hasOwnProperty.call(changes, flatKey))
      );
      if (hackedTouched) {
        syncSessionHackedPages(doc.id, getCog(doc)?.hackedPages || []);
      }
    }
    const app = _consoles.get(doc.id);
    if (app?.rendered && app.mode !== "edit") {
      const current = getCog(doc)?.pages?.some(p => p.id === app.currentPageId);
      const input = app.element?.querySelector?.(".cog-log-input, .cog-input");
      if (!current && app.currentPageId && input?.value?.trim()) {
        ui.notifications?.warn("Страница удалена. Скопируйте текст из поля перед переходом на другую страницу.");
      } else {
        if (!current) app.currentPageId = null;
        app.render(false);
      }
    }
    if (isCog(doc)) refreshCogManager();
  })]);
  _cogJournalHookIds.push(["deleteJournalEntry", Hooks.on("deleteJournalEntry", (doc) => {
    const prefix = `${doc.id}:`;
    for (const key of [..._sessionState.keys()]) {
      if (key.startsWith(prefix)) _sessionState.delete(key);
    }
    const app = _consoles.get(doc.id);
    if (app) {
      _consoles.delete(doc.id);
      if (app.rendered) app.close();
    }
    if (CogCast.isCasting(doc.id)) {
      clearCastScrapFor(doc.id);
      CogCast.stop();
    }
    import("./scene-pins.mjs").then(m => m.cleanupPinsForJournal(doc.id)).catch(() => {});
    refreshCogManager();
  })]);
}
