// module/apps/cogitator/console.mjs
// Консоль когитатора (просмотр / правка / взлом / дневник) и live-хуки JournalEntry.

import { COG_SECURITY } from "../cogitator-gen.mjs";
import { HACK_GAME_TYPES } from "../../constants/hacking-minigames.mjs";
import { WhAppBase } from "../../sheets/v2/legacy-app.mjs";
import {
  NS, FLAG, secLabel, defaultCogitator,
  userQualifiesBinary, pageCommands, getCog, isCog,
  _consoles, refreshCogManager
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

export class CogitatorConsole extends WhAppBase {
  static get defaultOptions() {
    return foundry.utils.mergeObject(super.defaultOptions, {
      classes: ["warhammer-dbc", "wh-cogterm"],
      template: "systems/warhammer-dbc/templates/apps/cogitator.hbs",
      width: 720, height: 660, resizable: true
    });
  }
  constructor(journalId, edit = false, options = {}) {
    super(foundry.utils.mergeObject({ id: "wh-cog-" + journalId }, options, { inplace: false }));
    this.journalId = journalId;
    this.mode = "view";
    this.currentPageId = null;
    this.selectedPageId = null;
    this.draft = null;
    this.cmdMsg = "";
    this.asPlayer = false;
    this._booted = false;
    this._typedPage = null;
    this._cancelBoot = null;
    this._hacking = false;
    this._saving = false;
    const sess = _getSessionEntry(journalId);
    this._sess = sess;
    this.unlocked = sess.unlocked;
    this.found = [];
    if (edit && game.user.isGM) this._initDraft();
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
    this.selectedPageId = this.draft.startPage || this.draft.pages[0]?.id;
    this.mode = "edit";
  }
  _getHeaderControls() {
    const controls = super._getHeaderControls ? super._getHeaderControls() : [];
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
        },
        {
          action: "cog-edit",
          icon: "fa-solid fa-pen",
          label: "Правка ⇄ Консоль",
          onClick: () => {
            if (this.mode === "edit") { this.draft = null; this.mode = "view"; this.currentPageId = null; }
            else { this._initDraft(); }
            this.render(false);
          }
        }
      );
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
    this.unlocked.clear();
    this.found = [];
    this.foundPage = null;
    await this.journal.update({ [`flags.${NS}.${FLAG}.hackedPages`]: [] });
    this.cmdMsg = "> СИСТЕМА ЗАЩИТЫ ВОССТАНОВЛЕНА";
    if (this.rendered) this.render(false);
  }
  async _runAction(actionId) { return runCogitatorAction(this, actionId); }

  _lockLeft() { return Math.max(0, Math.ceil((this.lockUntil - Date.now()) / 1000)); }
  _hacker() { return findHackerActor(); }
  async _hack() { return runCogitatorHack(this); }
  async _saveDiary(text) { return saveCogitatorDiary(this, text); }

  _stopScrap() { if (this._scrapTimer) { clearInterval(this._scrapTimer); this._scrapTimer = null; } }
  _stopLockTimer() { if (this._lockTimer) { clearInterval(this._lockTimer); this._lockTimer = null; } }

  async close(options) {
    this._closeBodyMenu?.();
    this._stopBoot();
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

    if (this.mode === "edit") {
      const d = this.draft;
      const page = this._page(d, this.selectedPageId);
      this.selectedPageId = page?.id || null;
      const acc = d.binaryAccess ||= { techpriest: true, users: [] };
      return {
        edit: true, isGM,
        title: d.title, theme: d.theme,
        clickableTokens: !!d.clickableTokens,
        hackable: d.hackable !== false,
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
        pages: d.pages.map((p, i) => ({
          id: p.id, name: p.name, selected: p.id === this.selectedPageId,
          idx: i, isFirst: i === 0, isLast: i === d.pages.length - 1
        })),
        page: page ? {
          ...page,
          prompt: page.prompt ?? "ВВЕДИТЕ КОМАНДУ:",
          links: (page.links || []).map((lk, i) => ({ idx: i, token: lk.token, command: lk.command || "", target: lk.target })),
          actions: (page.actions || []).map((a, i) => ({
            idx: i, id: a.id, label: a.label || "", type: a.type || "toggle",
            locked: !!a.locked, onLabel: a.onLabel || "ВКЛ", offLabel: a.offLabel || "ВЫКЛ",
            text: a.text || "", isToggleLike: a.type !== "clue"
          })),
          pageOptions: d.pages.map(pp => ({ id: pp.id, name: pp.name }))
        } : null,
        pageOptions: d.pages.map(pp => ({ id: pp.id, name: pp.name }))
      };
    }

    const d = getCog(j);
    if (!this.currentPageId) this.currentPageId = d?.startPage || d?.pages?.[0]?.id || null;
    const page = this._page(d, this.currentPageId);
    const asPlayer = isGM && this.asPlayer;
    const qualifies = asPlayer ? false : userQualifiesBinary(d);
    const gmView = isGM && !asPlayer;
    const inputPage   = !!page?.input;
    const inputShared = !!page?.inputShared;
    const inputValue  = inputPage
      ? (inputShared ? (page.inputText || "") : ((page.entries || {})[game.user.id] || ""))
      : "";
    const diaryEntries = (isGM && inputPage && !inputShared)
      ? Object.entries(page.entries || {})
          .map(([uid, txt]) => ({ name: game.users.get(uid)?.name || uid, text: txt }))
          .filter(e => e.text && e.text.trim())
      : [];
    const pageChanged = this._typedPage !== page?.id;
    const boot = !this._booted;
    const pageUnlocked = this._isPageUnlocked(d, page?.id);
    const hasHackedAny = (Array.isArray(d?.hackedPages) && d.hackedPages.length > 0) || this.unlocked.size > 0;
    const hasLockedActions = (page?.actions || []).some(a => a.locked);
    const hasSecrets = /【B】/.test(page?.body || "") || (page?.links || []).some(l => !l.token && l.command) || hasLockedActions;
    const namesById = Object.fromEntries((d?.pages || []).map(p => [p.id, p.name]));
    const seenTargets = new Set();
    const navButtons = [];
    for (const c of pageCommands(page)) {
      if (!c.target || seenTargets.has(c.target)) continue;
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
    const showBack = Boolean(d?.startPage && page?.id && d.startPage !== page.id && !seenTargets.has(d.startPage));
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
      edit: false, isGM, asPlayer,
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
      inputPage, inputShared, inputValue, diaryEntries,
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
    this._stopBoot();
    this._stopScrap();
    this._stopLockTimer();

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
      const cmdInput = el.querySelector(".cog-cmd-input") || el.querySelector(".cog-hidden-input");
      const echo = el.querySelector(".cog-echo");
      el.querySelector("[data-act=submit-cmd]")?.addEventListener("click", () => {
        if (cmdInput) this._submitCommand(cmdInput.value);
      });
      if (cmdInput) {
        const focus = () => { try { cmdInput.focus(); } catch { /* ignore */ } };
        if (!el.querySelector(".cog-input")) setTimeout(focus, 30);
        cmdInput.addEventListener("input", () => { if (echo) echo.textContent = cmdInput.value; });
        cmdInput.addEventListener("keydown", (ev) => {
          if (ev.key === "Enter") { ev.preventDefault(); this._submitCommand(cmdInput.value); }
          else if (ev.key === "Escape") { cmdInput.value = ""; if (echo) echo.textContent = ""; }
        });
        screen?.addEventListener("mousedown", (e) => {
          if (e.target.closest("a,button,input,textarea,select")) return;
          setTimeout(focus, 0);
        });
      }

      const diaryTa = el.querySelector(".cog-input");
      if (diaryTa) {
        diaryTa.addEventListener("mousedown", e => e.stopPropagation());
        diaryTa.addEventListener("change", () => this._saveDiary(diaryTa.value));
        diaryTa.addEventListener("keydown", ev => {
          if (ev.key === "Enter" && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); diaryTa.blur(); }
        });
        const grow = () => { diaryTa.style.height = "auto"; diaryTa.style.height = Math.max(90, diaryTa.scrollHeight) + "px"; };
        diaryTa.addEventListener("input", grow); setTimeout(grow, 0);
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
      wireEditListeners(this, el, () => this.render(false));
    }
  }

  _enterEdit() {
    if (!game.user.isGM) return;
    this._initDraft(); this.render(false);
  }

  async _save() {
    if (this._saving || !this.draft) return;
    const j = this.journal;
    if (!j) return;
    this._saving = true;
    try {
      await j.update({ name: "Когитатор: " + (this.draft.title || "без имени"), [`flags.${NS}.${FLAG}`]: this.draft });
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
  } else if (edit && game.user.isGM && app.mode !== "edit") {
    app._initDraft();
  }
  app._lastRenderPromise = Promise.resolve(app.render(true)).catch(err => {
    if (!app.rendered && _consoles.get(journalId) === app) _consoles.delete(journalId);
    console.error("warhammer-dbc | openCogitator render failed:", err);
    ui.notifications?.error(`Когитатор: не удалось открыть окно — ${err?.message || err}`);
    return null;
  });
  return app;
}

if (typeof Hooks !== "undefined") {
  Hooks.on("updateJournalEntry", (doc) => {
    const app = _consoles.get(doc.id);
    if (app?.rendered && app.mode !== "edit") app.render(false);
    if (isCog(doc)) refreshCogManager();
  });
  Hooks.on("deleteJournalEntry", (doc) => {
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
  });
}
