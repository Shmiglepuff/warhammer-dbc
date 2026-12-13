// module/apps/cogitator/authoring.mjs
// ПКМ-меню авторинга, диалоги ссылок/паролей и слушатели режима правки консоли когитатора.

import { esc } from "../../helpers/html.mjs";
import { newPage, newCogAction } from "./model.mjs";

const FP = () => foundry.applications?.apps?.FilePicker?.implementation || globalThis.FilePicker;

export function showBodyContextMenu(app, ev, el) {
  const ta = el.querySelector("[name=page-body]");
  if (!ta) return;
  const d = app.draft;
  const page = app._page(d, app.selectedPageId);
  if (!page) return;
  const s = ta.selectionStart, e = ta.selectionEnd;
  const hasSel = s !== e;
  app._closeBodyMenu?.();
  document.querySelectorAll(".cog-ctxmenu").forEach(n => n.remove());
  const menu = document.createElement("div");
  menu.className = "cog-ctxmenu";
  let timer = null;
  const cleanup = () => {
    if (timer) { clearTimeout(timer); timer = null; }
    menu.remove();
    document.removeEventListener("mousedown", onOutside);
    if (app._closeBodyMenu === cleanup) app._closeBodyMenu = null;
  };
  const onOutside = e2 => { if (!menu.contains(e2.target)) cleanup(); };
  app._closeBodyMenu = cleanup;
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
    app.render(false);
  };
  item("🔗 Сделать ссылкой…", () => { page.body = ta.value; openLinkDialog(app, ta, page, s, e); }, !hasSel);
  item("⚙ Требует техножреца (двоичный код)", () => wrapSel("【TP】", "【/TP】"), !hasSel);
  item("☠ Скрапкод (красная мешанина)", () => wrapSel("【S】", "【/S】"), !hasSel);
  item("🔒 Заблокировано ([ЗАБЛОКИРОВАНО] для игроков)", () => wrapSel("【B】", "【/B】"), !hasSel);
  item("🔑 Пароль / скрытая команда…", () => { page.body = ta.value; openPasswordDialog(app, page); });
  item((d.clickableTokens ? "☑ " : "☐ ") + "Кликабельные токены", () => {
    page.body = ta.value;
    d.clickableTokens = !d.clickableTokens;
    app.render(false);
  });
  menu.style.left = ev.clientX + "px"; menu.style.top = ev.clientY + "px";
  document.body.appendChild(menu);
  const r = menu.getBoundingClientRect();
  if (r.right > window.innerWidth) menu.style.left = (window.innerWidth - r.width - 6) + "px";
  if (r.bottom > window.innerHeight) menu.style.top = (window.innerHeight - r.height - 6) + "px";
  timer = setTimeout(() => { timer = null; document.addEventListener("mousedown", onOutside); }, 0);
}

export async function openLinkDialog(app, ta, page, s, e) {
  const sel = ta.value.slice(s, e);
  const opts = app.draft.pages.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join("");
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
  if (!app.rendered || !app.draft || !res) return;
  const livePage = app._page(app.draft, page?.id);
  if (!livePage) return;
  const src = ta.isConnected ? ta.value : (livePage.body || "");
  const next = src.slice(0, s) + `【L:${res.tgt}:${res.cmd}】` + sel + `【/L】` + src.slice(e);
  if (ta.isConnected) ta.value = next;
  livePage.body = next;
  app.render(false);
}

export async function openPasswordDialog(app, page) {
  const opts = app.draft.pages.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join("");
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
  if (!app.rendered || !app.draft || !res?.pw) return;
  const livePage = app._page(app.draft, page?.id);
  if (!livePage) return;
  (livePage.links ||= []).push({ token: "", command: res.pw, target: res.tgt });
  app.render(false);
}

export function wireEditListeners(app, el, rerender) {
  const d = app.draft;
  if (!d) return;
  el.querySelector("[name=cog-title]")?.addEventListener("change", e => { d.title = e.target.value; });
  el.querySelector("[name=theme-fg]")?.addEventListener("change", e => { d.theme.fg = e.target.value; });
  el.querySelector("[name=theme-bg]")?.addEventListener("change", e => { d.theme.bg = e.target.value; });
  el.querySelector("[name=theme-accent]")?.addEventListener("change", e => { d.theme.accent = e.target.value; });
  el.querySelector("[name=theme-crt]")?.addEventListener("change", e => { d.theme.crt = e.target.checked; });
  el.querySelector("[name=start-page]")?.addEventListener("change", e => { d.startPage = e.target.value; });
  el.querySelector("[name=clickable-tokens]")?.addEventListener("change", e => { d.clickableTokens = e.target.checked; });
  el.querySelector("[name=hackable]")?.addEventListener("change", e => { d.hackable = e.target.checked; });
  el.querySelector("[name=security]")?.addEventListener("change", e => { d.security = e.target.value; });
  el.querySelector("[name=info-ward]")?.addEventListener("change", e => {
    d.infoWard = Math.max(0, Math.min(20, Math.trunc(Number(e.target.value) || 0)));
  });
  el.querySelector("[name=hack-game]")?.addEventListener("change", e => {
    d.hackGame = String(e.target.value || "auto");
  });
  el.querySelector("[name=allow-player-self-hack]")?.addEventListener("change", e => {
    d.allowPlayerSelfHack = e.target.checked;
  });
  d.binaryAccess ||= { techpriest: true, users: [] };
  el.querySelector("[name=bin-techpriest]")?.addEventListener("change", e => { d.binaryAccess.techpriest = e.target.checked; });
  el.querySelectorAll("[data-binuser]").forEach(cb => cb.addEventListener("change", e => {
    const uid = cb.dataset.binuser; const arr = (d.binaryAccess.users ||= []);
    if (e.target.checked) { if (!arr.includes(uid)) arr.push(uid); } else d.binaryAccess.users = arr.filter(x => x !== uid);
  }));

  el.querySelector("[name=page-body]")?.addEventListener("contextmenu", ev => { ev.preventDefault(); app._showBodyMenu(ev, el); });

  el.querySelectorAll("[data-selpage]").forEach(b => b.addEventListener("click", () => { app.selectedPageId = b.dataset.selpage; rerender(); }));
  el.querySelector("[data-act=addpage]")?.addEventListener("click", () => { const p = newPage(); d.pages.push(p); app.selectedPageId = p.id; rerender(); });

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
    d.pages = d.pages.filter(p => p.id !== app.selectedPageId);
    if (d.startPage === app.selectedPageId) d.startPage = d.pages[0].id;
    app.selectedPageId = d.pages[0].id; rerender();
  });

  const page = app._page(d, app.selectedPageId);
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
    el.querySelector("[data-act=addaction]")?.addEventListener("click", () => {
      const selType = el.querySelector("[name=new-action-type]")?.value || "toggle";
      (page.actions ||= []).push(newCogAction(selType));
      rerender();
    });
    el.querySelectorAll("[data-actlabel]").forEach(inp => inp.addEventListener("change", e => { page.actions[Number(inp.dataset.actlabel)].label = e.target.value; }));
    el.querySelectorAll("[data-acttype]").forEach(sel => sel.addEventListener("change", e => { page.actions[Number(sel.dataset.acttype)].type = e.target.value; rerender(); }));
    el.querySelectorAll("[data-actlocked]").forEach(cb => cb.addEventListener("change", e => { page.actions[Number(cb.dataset.actlocked)].locked = e.target.checked; }));
    el.querySelectorAll("[data-acton]").forEach(inp => inp.addEventListener("change", e => { page.actions[Number(inp.dataset.acton)].onLabel = e.target.value; }));
    el.querySelectorAll("[data-actoff]").forEach(inp => inp.addEventListener("change", e => { page.actions[Number(inp.dataset.actoff)].offLabel = e.target.value; }));
    el.querySelectorAll("[data-acttext]").forEach(inp => inp.addEventListener("change", e => { page.actions[Number(inp.dataset.acttext)].text = e.target.value; }));
    el.querySelectorAll("[data-actdel]").forEach(b => b.addEventListener("click", () => { page.actions.splice(Number(b.dataset.actdel), 1); rerender(); }));
  }

  el.querySelector("[data-act=save]")?.addEventListener("click", () => app._save());
  el.querySelector("[data-act=cancel]")?.addEventListener("click", () => { app.draft = null; app.mode = "view"; app.currentPageId = null; app.render(false); });
}
