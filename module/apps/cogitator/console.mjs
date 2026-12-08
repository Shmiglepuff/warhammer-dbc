// module/apps/cogitator/console.mjs
// Консоль когитатора (просмотр / правка / взлом / дневник) и live-хуки JournalEntry.

import { signedDeg } from "../../helpers/test.mjs";
import { esc } from "../../helpers/html.mjs";
import { sendGmRequest } from "../../helpers/socket-auth.mjs";
import { COG_SECURITY } from "../cogitator-gen.mjs";
import { WhAppBase } from "../../sheets/v2/legacy-app.mjs";
import {
  NS, FLAG, secMod, secLabel, newPage, defaultCogitator,
  userQualifiesBinary, pageCommands, getCog, isCog,
  _consoles, refreshCogManager
} from "./model.mjs";
import { scrapText, buildCogStyle, safeImgUrl, renderBody } from "./render-text.mjs";
import { bootLines, runBoot, typeOut } from "./effects.mjs";
import { CogCast, clearCastScrapFor } from "./cast.mjs";

const FP = () => foundry.applications?.apps?.FilePicker?.implementation || globalThis.FilePicker;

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
    this.unlocked = new Set();
    this.found = [];
    this.lockUntil = 0;
    this._alarm = false;
    if (edit && game.user.isGM) this._initDraft();
  }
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
          action: "cog-cast",
          icon: "fa-solid fa-tower-broadcast",
          label: "Всем на экран",
          onClick: () => {
            if (CogCast.isCasting(this.journalId)) CogCast.stop();
            else CogCast.start(this);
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

  // ── ПКМ-меню авторинга по телу страницы ──
  _showBodyMenu(ev, el) {
    const ta = el.querySelector("[name=page-body]");
    if (!ta) return;
    const d = this.draft;
    const page = this._page(d, this.selectedPageId);
    if (!page) return;
    const s = ta.selectionStart, e = ta.selectionEnd;
    const hasSel = s !== e;
    this._closeBodyMenu?.();
    document.querySelectorAll(".cog-ctxmenu").forEach(n => n.remove());
    const menu = document.createElement("div");
    menu.className = "cog-ctxmenu";
    let timer = null;
    const cleanup = () => {
      if (timer) { clearTimeout(timer); timer = null; }
      menu.remove();
      document.removeEventListener("mousedown", onOutside);
      if (this._closeBodyMenu === cleanup) this._closeBodyMenu = null;
    };
    const onOutside = e2 => { if (!menu.contains(e2.target)) cleanup(); };
    this._closeBodyMenu = cleanup;
    const item = (label, fn, disabled = false) => {
      const b = document.createElement("div");
      b.className = "cog-ctxitem" + (disabled ? " disabled" : "");
      b.textContent = label;
      if (!disabled) b.addEventListener("mousedown", ie => { ie.preventDefault(); cleanup(); fn(); });
      menu.appendChild(b);
    };
    const wrapSel = (pre, post) => {
      ta.value = ta.value.slice(0, s) + pre + ta.value.slice(s, e) + post + ta.value.slice(e);
      page.body = ta.value;
      this.render(false);
    };
    item("🔗 Сделать ссылкой…", () => { page.body = ta.value; this._linkDialog(ta, page, s, e); }, !hasSel);
    item("⚙ Требует техножреца (двоичный код)", () => wrapSel("【TP】", "【/TP】"), !hasSel);
    item("☠ Скрапкод (красная мешанина)", () => wrapSel("【S】", "【/S】"), !hasSel);
    item("🔒 Заблокировано ([ЗАБЛОКИРОВАНО] для игроков)", () => wrapSel("【B】", "【/B】"), !hasSel);
    item("🔑 Пароль / скрытая команда…", () => { page.body = ta.value; this._passwordDialog(page); });
    item((d.clickableTokens ? "☑ " : "☐ ") + "Кликабельные токены", () => {
      page.body = ta.value;
      d.clickableTokens = !d.clickableTokens;
      this.render(false);
    });
    menu.style.left = ev.clientX + "px"; menu.style.top = ev.clientY + "px";
    document.body.appendChild(menu);
    const r = menu.getBoundingClientRect();
    if (r.right > window.innerWidth) menu.style.left = (window.innerWidth - r.width - 6) + "px";
    if (r.bottom > window.innerHeight) menu.style.top = (window.innerHeight - r.height - 6) + "px";
    timer = setTimeout(() => { timer = null; document.addEventListener("mousedown", onOutside); }, 0);
  }
  async _linkDialog(ta, page, s, e) {
    const sel = ta.value.slice(s, e);
    const opts = this.draft.pages.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join("");
    const res = await foundry.applications.api.DialogV2.prompt({
      classes: ["warhammer-dbc"],
      window: { title: "Сделать ссылкой" },
      content: `<div class="cog-dlg"><label>Переход на страницу<select name="tgt">${opts}</select></label>`
        + `<label>Команда для ввода (пусто = из текста)<input name="cmd" placeholder="напр. 1"/></label>`
        + `<div class="cog-dlg-hint">Текст «${esc(sel)}» станет ссылкой (кликабельной при включённых токенах; команда работает всегда).</div></div>`,
      ok: {
        label: "Создать",
        callback: (_ev, btn) => ({
          tgt: btn.form?.querySelector("[name=tgt]")?.value || "",
          cmd: (btn.form?.querySelector("[name=cmd]")?.value || "").trim()
        })
      },
      rejectClose: false
    });
    if (!this.rendered || !this.draft) return;
    if (!res) return;
    const livePage = this._page(this.draft, page?.id);
    if (!livePage) return;
    const src = ta.isConnected ? ta.value : (livePage.body || "");
    const next = src.slice(0, s) + `【L:${res.tgt}:${res.cmd}】` + sel + `【/L】` + src.slice(e);
    if (ta.isConnected) ta.value = next;
    livePage.body = next;
    this.render(false);
  }
  async _passwordDialog(page) {
    const opts = this.draft.pages.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join("");
    const res = await foundry.applications.api.DialogV2.prompt({
      classes: ["warhammer-dbc"],
      window: { title: "Пароль / скрытая команда" },
      content: `<div class="cog-dlg"><label>Пароль / команда<input name="pw" placeholder="напр. ADMIN2847" autofocus/></label>`
        + `<label>Переход на страницу<select name="tgt">${opts}</select></label>`
        + `<div class="cog-dlg-hint">Скрытая команда: не видна в тексте, срабатывает при вводе в консоли.</div></div>`,
      ok: {
        label: "Создать",
        callback: (_ev, btn) => ({
          pw: (btn.form?.querySelector("[name=pw]")?.value || "").trim(),
          tgt: btn.form?.querySelector("[name=tgt]")?.value || ""
        })
      },
      rejectClose: false
    });
    if (!this.rendered || !this.draft) return;
    if (!res?.pw) return;
    const livePage = this._page(this.draft, page?.id);
    if (!livePage) return;
    (livePage.links ||= []).push({ token: "", command: res.pw, target: res.tgt });
    this.render(false);
  }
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

  _lockLeft() { return Math.max(0, Math.ceil((this.lockUntil - Date.now()) / 1000)); }

  _hacker() {
    const tok = canvas?.tokens?.controlled?.find(t => t.actor?.isOwner)?.actor;
    if (tok) return tok;
    if (game.user.character) return game.user.character;
    return game.actors.find(a => a.type === "character" && a.isOwner && a.hasPlayerOwner) || null;
  }

  async _hack() {
    if (this._hacking) return;
    this._hacking = true;
    try {
      const d = getCog(this.journal);
      if (!d) return;
      if (this._lockLeft() > 0 && !game.user.isGM) {
        this.cmdMsg = `> ТЕРМИНАЛ ЗАБЛОКИРОВАН: ${this._lockLeft()} С`;
        this.render(false);
        return;
      }
      if (d.hackable === false) { this.cmdMsg = "> ЗАЩИТА НЕ ПОДДАЁТСЯ: УЗЕЛ ИЗОЛИРОВАН"; this.render(false); return; }
      const page = this._page(d, this.currentPageId);
      if (!page) return;
      const actor = this._hacker();
      if (!actor) { this.cmdMsg = "> НЕТ ОПЕРАТОРА: ВЫБЕРИТЕ СВОЙ ТОКЕН"; this.render(false); return; }
      const sk = actor.system?.skills?.techUse;
      const isRank = r => r && r !== "untrained";
      const trained = !!sk && (isRank(sk.rank) || isRank(sk.grantedRank));
      const hasTotal = sk?.total !== null && sk?.total !== "" && sk?.total !== undefined && Number.isFinite(Number(sk.total));
      const base = hasTotal ? Number(sk.total) : ((actor.system?.characteristics?.int?.total ?? 25) - 20);
      const mod = secMod(d.security);
      const target = Math.max(1, base + mod);
      const roll = await new Roll("1d100").evaluate();
      const rv = roll.total;
      const dos = signedDeg(rv, target);
      const ok = dos > 0;
      const title = esc(d.title || this.journal?.name || "Когитатор");
      if (ok) {
        this.unlocked.add(page.id);
        const names = Object.fromEntries((d.pages || []).map(p => [p.id, p.name]));
        this.foundPage = page.id;
        this.found = (page.links || []).filter(l => !l.token && l.command && l.target).map(l => `${l.command} → ${names[l.target] || "?"}`);
        this.cmdMsg = `> ВЗЛОМ УСПЕШЕН (${dos} ст.)${this.found.length ? "" : (/【B】/.test(page.body || "") ? ": ДАННЫЕ РАСШИФРОВАНЫ" : ": СКРЫТЫХ ДАННЫХ НЕТ")}`;
        this._typedPage = null;
      } else {
        const secs = 20 * Math.abs(dos);
        this.lockUntil = Date.now() + secs * 1000;
        this._alarm = true;
        this.cmdMsg = `> ТРЕВОГА: НЕСАНКЦИОНИРОВАННЫЙ ДОСТУП. БЛОКИРОВКА ${secs} С`;
      }
      await ChatMessage.create({
        speaker: ChatMessage.getSpeaker({ actor }),
        content: `<div class="wh-cog-hackmsg ${ok ? "ok" : "bad"}"><b><i class="fa-solid fa-terminal"></i> Взлом когитатора «${title}»</b>
          <div>Tech-Use${trained ? "" : " (без навыка, Инт −20)"} ${base}, защита «${secLabel(d.security)}» ${mod >= 0 ? "+" : ""}${mod} → предел <b>${target}</b></div>
          <div>1d100 = <b>${rv}</b> — ${ok ? `успех, ${dos} ст.` : `провал, ${Math.abs(dos)} ст.`}</div></div>`
      });
      if (!ok && dos <= -3) {
        ChatMessage.create({
          content: `<b>Когитатор «${title}»:</b> ${esc(actor.name)} провалил взлом на ${Math.abs(dos)} ст. — дух машины разгневан, узел поднимает тревогу.`,
          whisper: game.users.filter(u => u.isGM).map(u => u.id)
        });
      }
      if (this.rendered) this.render(false);
    } finally {
      this._hacking = false;
    }
  }

  async _saveDiary(text) {
    const j = this.journal; if (!j) return;
    const d = getCog(j);
    const page = this._page(d, this.currentPageId);
    if (!page?.input) return;
    const shared = !!page.inputShared;
    const val = String(text ?? "").slice(0, 20000);
    if (game.user.isGM || j.isOwner) {
      const pages = foundry.utils.deepClone(d.pages || []);
      const pg = pages.find(p => p.id === page.id); if (!pg) return;
      if (shared) pg.inputText = val;
      else { (pg.entries ||= {})[game.user.id] = val; }
      await j.update({ [`flags.${NS}.${FLAG}.pages`]: pages });
    } else {
      try {
        await sendGmRequest("cogitatorDiary", {
          journalId: this.journalId,
          pageId: page.id,
          text: val
        });
        this.cmdMsg = "> ЗАПИСЬ ОТПРАВЛЕНА";
      } catch (err) {
        console.warn("warhammer-dbc | cogitatorDiary:", err);
        this.cmdMsg = "> ОШИБКА ПЕРЕДАЧИ ЗАПИСИ";
      }
      if (this.rendered) this.render(false);
    }
  }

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
        securityOptions: COG_SECURITY.map(o => ({ ...o, modStr: (o.mod >= 0 ? "+" : "") + o.mod, selected: o.key === (d.security || "mid") })),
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
    const hasSecrets = /【B】/.test(page?.body || "") || (page?.links || []).some(l => !l.token && l.command);
    return {
      edit: false, isGM, asPlayer,
      boot, typeIt: pageChanged && !boot, pageId: page?.id || "",
      bootLines: boot ? bootLines(d) : [],
      broadcasting: isGM && CogCast.isCasting(this.journalId),
      hackable: d?.hackable !== false && (hasSecrets || this.unlocked.has(page?.id)),
      secLabel: secLabel(d?.security), lockLeft: this._lockLeft(), alarm: this._alarm,
      found: this.foundPage === page?.id ? this.found : [],
      imageUrl: safeImgUrl(page?.image || ""),
      bodyHtml: renderBody(page, { clickable: !!d?.clickableTokens, qualifies, gmView, unlocked: this.unlocked.has(page?.id) }),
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
      this.cmdMsg = ""; this.currentPageId = a.dataset.target; this.render(false);
    }));
    el.querySelector("[data-act=back]")?.addEventListener("click", () => {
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
      el.querySelector("[data-act=caststop]")?.addEventListener("click", () => { CogCast.stop(); this.render(false); });
      if (game.user.isGM && CogCast.isCasting(this.journalId)) CogCast.page(this);
      const cmdInput = el.querySelector(".cog-hidden-input");
      const echo = el.querySelector(".cog-echo");
      if (cmdInput) {
        const focus = () => { try { cmdInput.focus(); } catch { /* ignore */ } };
        if (!el.querySelector(".cog-input")) setTimeout(focus, 30);
        cmdInput.addEventListener("input", () => { if (echo) echo.textContent = cmdInput.value; });
        cmdInput.addEventListener("keydown", (ev) => {
          if (ev.key === "Enter") { ev.preventDefault(); this._submitCommand(cmdInput.value); }
          else if (ev.key === "Escape") { cmdInput.value = ""; if (echo) echo.textContent = ""; }
        });
        screen?.addEventListener("mousedown", (e) => {
          if (e.target.closest("a,button,input,textarea")) return;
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
          if (document.hidden) return;
          scraps.forEach(s => { s.textContent = scrapText(Number(s.dataset.len) || 40); });
        }, 140);
      }
    }

    if (this.mode !== "edit") return;
    const d = this.draft;
    const rerender = () => this.render(false);
    el.querySelector("[name=cog-title]")?.addEventListener("change", e => { d.title = e.target.value; });
    el.querySelector("[name=theme-fg]")?.addEventListener("change", e => { d.theme.fg = e.target.value; });
    el.querySelector("[name=theme-bg]")?.addEventListener("change", e => { d.theme.bg = e.target.value; });
    el.querySelector("[name=theme-accent]")?.addEventListener("change", e => { d.theme.accent = e.target.value; });
    el.querySelector("[name=theme-crt]")?.addEventListener("change", e => { d.theme.crt = e.target.checked; });
    el.querySelector("[name=start-page]")?.addEventListener("change", e => { d.startPage = e.target.value; });
    el.querySelector("[name=clickable-tokens]")?.addEventListener("change", e => { d.clickableTokens = e.target.checked; });
    el.querySelector("[name=hackable]")?.addEventListener("change", e => { d.hackable = e.target.checked; });
    el.querySelector("[name=security]")?.addEventListener("change", e => { d.security = e.target.value; });
    d.binaryAccess ||= { techpriest: true, users: [] };
    el.querySelector("[name=bin-techpriest]")?.addEventListener("change", e => { d.binaryAccess.techpriest = e.target.checked; });
    el.querySelectorAll("[data-binuser]").forEach(cb => cb.addEventListener("change", e => {
      const uid = cb.dataset.binuser; const arr = (d.binaryAccess.users ||= []);
      if (e.target.checked) { if (!arr.includes(uid)) arr.push(uid); } else d.binaryAccess.users = arr.filter(x => x !== uid);
    }));

    el.querySelector("[name=page-body]")?.addEventListener("contextmenu", ev => { ev.preventDefault(); this._showBodyMenu(ev, el); });

    el.querySelectorAll("[data-selpage]").forEach(b => b.addEventListener("click", () => { this.selectedPageId = b.dataset.selpage; rerender(); }));
    el.querySelector("[data-act=addpage]")?.addEventListener("click", () => { const p = newPage(); d.pages.push(p); this.selectedPageId = p.id; rerender(); });

    const pf = el.querySelector(".cog-b-pagefilter");
    if (pf) {
      pf.addEventListener("input", () => {
        const q = pf.value.trim().toLowerCase();
        el.querySelectorAll(".cog-b-pagerow").forEach(row => {
          const nm = (row.querySelector(".cog-b-pagebtn")?.textContent || "").toLowerCase();
          row.style.display = (!q || nm.includes(q)) ? "" : "none";
        });
      });
    }
    const movePage = (id, dir) => {
      const i = d.pages.findIndex(p => p.id === id);
      const t = i + dir;
      if (i < 0 || t < 0 || t >= d.pages.length) return;
      const [pg] = d.pages.splice(i, 1); d.pages.splice(t, 0, pg);
      rerender();
    };
    el.querySelectorAll("[data-moveup]").forEach(b => b.addEventListener("click", () => movePage(b.dataset.moveup, -1)));
    el.querySelectorAll("[data-movedown]").forEach(b => b.addEventListener("click", () => movePage(b.dataset.movedown, +1)));
    el.querySelector("[data-act=delpage]")?.addEventListener("click", () => {
      if (d.pages.length <= 1) return;
      d.pages = d.pages.filter(p => p.id !== this.selectedPageId);
      if (d.startPage === this.selectedPageId) d.startPage = d.pages[0].id;
      this.selectedPageId = d.pages[0].id; rerender();
    });

    const page = this._page(d, this.selectedPageId);
    if (page) {
      el.querySelector("[name=page-name]")?.addEventListener("change", e => { page.name = e.target.value; rerender(); });
      el.querySelector("[name=page-title]")?.addEventListener("change", e => { page.title = e.target.value; });
      el.querySelector("[name=page-prompt]")?.addEventListener("change", e => { page.prompt = e.target.value; });
      el.querySelector("[name=page-body]")?.addEventListener("change", e => { page.body = e.target.value; });
      el.querySelector("[name=page-color]")?.addEventListener("change", e => { page.color = e.target.value; });
      el.querySelector("[name=page-color-clear]")?.addEventListener("click", () => { page.color = ""; rerender(); });
      el.querySelector("[name=page-image]")?.addEventListener("change", e => { page.image = e.target.value.trim(); rerender(); });
      el.querySelector("[data-act=pickimg]")?.addEventListener("click", () => {
        new (FP())({ type: "image", current: page.image || "", callback: path => { page.image = path; rerender(); } }).browse();
      });
      el.querySelector("[data-act=clearimg]")?.addEventListener("click", () => { page.image = ""; rerender(); });
      el.querySelector("[name=page-input]")?.addEventListener("change", e => { page.input = e.target.checked; rerender(); });
      el.querySelector("[name=page-input-shared]")?.addEventListener("change", e => { page.inputShared = e.target.checked; });
      el.querySelector("[data-act=addlink]")?.addEventListener("click", () => { (page.links ||= []).push({ token: "[1]", command: "", target: d.pages[0].id }); rerender(); });
      el.querySelectorAll("[data-linktoken]").forEach(inp => inp.addEventListener("change", e => { page.links[Number(inp.dataset.linktoken)].token = e.target.value; }));
      el.querySelectorAll("[data-linkcmd]").forEach(inp => inp.addEventListener("change", e => { page.links[Number(inp.dataset.linkcmd)].command = e.target.value; }));
      el.querySelectorAll("[data-linktarget]").forEach(sel => sel.addEventListener("change", e => { page.links[Number(sel.dataset.linktarget)].target = e.target.value; }));
      el.querySelectorAll("[data-linkdel]").forEach(b => b.addEventListener("click", () => { page.links.splice(Number(b.dataset.linkdel), 1); rerender(); }));
    }

    el.querySelector("[data-act=save]")?.addEventListener("click", () => this._save());
    el.querySelector("[data-act=cancel]")?.addEventListener("click", () => { this.draft = null; this.mode = "view"; this.currentPageId = null; this.render(false); });
  }

  _enterEdit() {
    if (!game.user.isGM) return;
    this._initDraft(); this.render(false);
  }
  async _save() {
    const j = this.journal;
    if (!j) return;
    await j.update({ name: "Когитатор: " + (this.draft.title || "без имени"), [`flags.${NS}.${FLAG}`]: this.draft });
    this.draft = null; this.mode = "view"; this.currentPageId = null; this.render(false);
    ui.notifications?.info("Когитатор сохранён.");
    refreshCogManager();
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
    throw err;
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
    refreshCogManager();
  });
}
