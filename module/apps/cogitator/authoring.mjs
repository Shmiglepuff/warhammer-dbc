// module/apps/cogitator/authoring.mjs
// ПКМ-меню и панель быстрого форматирования авторинга, диалоги ссылок/паролей
// и слушатели 3-вкладочной студии редактирования когитатора.

import { esc } from "../../helpers/html.mjs";
import {
  newPage, newPageFolder, newCogAction, getCogOwnerIds,
  MAX_PAGE_FOLDER_DEPTH, getFolderAncestors, getFolderPathLabel,
  buildFolderSelectOptions, isFolderDescendant,
  movePageInFolder, moveFolderInParent, reorderFolderRelative,
  assignPageFolder, reparentFolder, deletePageFolder
} from "./model.mjs";

const FP = () => foundry.applications?.apps?.FilePicker?.implementation || globalThis.FilePicker;

function expandFolderChain(app, d, folderId) {
  const fid = String(folderId || "").trim();
  if (!fid || !app?._collapsedFolders) return;
  app._collapsedFolders.delete(fid);
  for (const anc of getFolderAncestors(d?.folders, fid)) {
    app._collapsedFolders.delete(anc);
  }
}

function pageOptionLabel(d, p) {
  const fp = getFolderPathLabel(d?.folders, p?.folderId);
  return fp ? `${fp} / ${p.name}` : p.name;
}

export async function openFolderDialog(app, { mode = "create", folder = null, defaultParentId = "" } = {}) {
  const d = app.draft;
  if (!d) return;
  const isEdit = mode === "edit" && !!folder;
  const initName = isEdit ? (folder.name || "") : "";
  const initParent = isEdit ? (folder.parentId || "") : String(defaultParentId || "");
  const opts = buildFolderSelectOptions(d.folders || [], {
    excludeSubtreeOf: isEdit ? folder.id : "",
    maxDepth: MAX_PAGE_FOLDER_DEPTH - 1
  });
  const parentOpts = [
    `<option value=""${!initParent ? " selected" : ""}>— Корень —</option>`,
    ...opts.map(o => `<option value="${esc(o.id)}"${o.id === initParent ? " selected" : ""}>${esc(o.pathLabel)}</option>`)
  ].join("");
  const res = await foundry.applications.api.DialogV2.prompt({
    classes: ["warhammer-dbc", "wh-holo"],
    window: { title: isEdit ? "Настроить папку" : (initParent ? "Новая подпапка" : "Новая папка") },
    content: `<div class="cog-dlg">
      <label>Название папки<input name="fn" value="${esc(initName)}" placeholder="напр. Архивы, Логи, Секреты…" autofocus/></label>
      <label>Расположение (родительская папка)<select name="parent">${parentOpts}</select></label>
    </div>`,
    ok: {
      label: isEdit ? "Сохранить" : "Создать",
      callback: (_ev, btn) => ({
        name: (btn.form?.querySelector("[name=fn]")?.value || "").trim(),
        parentId: (btn.form?.querySelector("[name=parent]")?.value || "").trim()
      })
    },
    rejectClose: false
  });
  if (!app.rendered || !app.draft || !res?.name) return;
  app.draft.folders ||= [];
  if (isEdit) {
    const live = app.draft.folders.find(f => f.id === folder.id);
    if (!live) return;
    live.name = res.name;
    if (res.parentId !== (live.parentId || "")) {
      const moved = reparentFolder(app.draft, live.id, res.parentId);
      if (!moved.ok) {
        ui.notifications?.warn?.(moved.reason === "depth"
          ? `Достигнута максимальная глубина вложенности (${MAX_PAGE_FOLDER_DEPTH}).`
          : "Нельзя переместить папку в указанное расположение.");
      }
    }
    expandFolderChain(app, app.draft, live.parentId);
  } else {
    const created = newPageFolder(res.name, "");
    app.draft.folders.push(created);
    if (res.parentId) {
      const moved = reparentFolder(app.draft, created.id, res.parentId);
      if (!moved.ok) created.parentId = "";
    }
    expandFolderChain(app, app.draft, created.id);
  }
  app.render(false);
}

function wrapTextareaSelection(ta, page, pre, post, placeholder = "текст") {
  if (!ta || !page) return;
  const s = ta.selectionStart ?? ta.value.length;
  const e = ta.selectionEnd ?? ta.value.length;
  const sel = ta.value.slice(s, e) || placeholder;
  const next = ta.value.slice(0, s) + pre + sel + post + ta.value.slice(e);
  ta.value = next;
  page.body = next;
  const caretStart = s + pre.length;
  const caretEnd = caretStart + sel.length;
  ta.focus();
  ta.setSelectionRange?.(caretStart, caretEnd);
}

function openAnchoredMenu(app, { anchorEl = null, clientX = 0, clientY = 0, rowEl = null, compact = false, entries = [] } = {}) {
  const toggleKey = rowEl ? `${rowEl.dataset.folderrow ? "f" : "p"}:${rowEl.dataset.folderrow || rowEl.dataset.pagerow || ""}` : "";
  if (toggleKey && app._activeCtxMenuKey === toggleKey && typeof app._closeBodyMenu === "function") {
    app._closeBodyMenu();
    return;
  }
  app._closeBodyMenu?.();
  document.querySelectorAll(".cog-ctxmenu").forEach(n => n.remove());
  const menu = document.createElement("div");
  menu.className = compact ? "cog-ctxmenu is-compact" : "cog-ctxmenu";
  let timer = null;
  const cleanup = () => {
    if (timer) { clearTimeout(timer); timer = null; }
    menu.remove();
    rowEl?.classList.remove("is-menu-open");
    document.removeEventListener("mousedown", onOutside);
    document.removeEventListener("keydown", onKey);
    if (app._closeBodyMenu === cleanup) {
      app._closeBodyMenu = null;
      app._activeCtxMenuKey = "";
    }
  };
  const onOutside = e2 => {
    if (menu.contains(e2.target)) return;
    if (anchorEl && anchorEl.contains(e2.target)) return;
    cleanup();
  };
  const onKey = e2 => {
    if (e2.key === "Escape") { e2.stopPropagation(); cleanup(); }
  };
  app._closeBodyMenu = cleanup;
  app._activeCtxMenuKey = toggleKey;
  rowEl?.classList.add("is-menu-open");

  for (const ent of entries) {
    if (!ent) continue;
    if (ent.sep) {
      const sep = document.createElement("div");
      sep.className = "cog-ctxsep";
      menu.appendChild(sep);
      continue;
    }
    const b = document.createElement("div");
    b.className = "cog-ctxitem"
      + (ent.disabled ? " disabled" : "")
      + (ent.danger ? " danger" : "");
    if (ent.icon) {
      const ic = document.createElement("i");
      ic.className = `fa-solid ${ent.icon}`;
      ic.setAttribute("aria-hidden", "true");
      b.appendChild(ic);
    }
    const sp = document.createElement("span");
    sp.textContent = ent.label;
    b.appendChild(sp);
    if (!ent.disabled && typeof ent.onClick === "function") {
      b.addEventListener("mousedown", ie => {
        ie.preventDefault();
        ie.stopPropagation();
        cleanup();
        ent.onClick();
      });
    }
    menu.appendChild(b);
  }

  let left = clientX;
  let top = clientY;
  if (anchorEl) {
    const ar = anchorEl.getBoundingClientRect();
    left = ar.right + 4;
    top = ar.top - 2;
  }
  menu.style.left = `${left}px`;
  menu.style.top = `${top}px`;
  document.body.appendChild(menu);
  const r = menu.getBoundingClientRect();
  if (r.right > window.innerWidth - 6) {
    const fallbackX = anchorEl ? (anchorEl.getBoundingClientRect().left - r.width - 4) : (window.innerWidth - r.width - 6);
    menu.style.left = `${Math.max(6, fallbackX)}px`;
  }
  if (r.bottom > window.innerHeight - 6) {
    menu.style.top = `${Math.max(6, window.innerHeight - r.height - 6)}px`;
  }
  timer = setTimeout(() => {
    timer = null;
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("keydown", onKey);
  }, 0);
}

export function showFolderContextMenu(app, rowEl, opts, rerender) {
  const d = app.draft;
  const fid = rowEl?.dataset?.folderrow || "";
  const f = (d?.folders || []).find(x => x.id === fid);
  if (!d || !f) return;
  const canAddSub = rowEl.dataset.canAddsub === "1";
  const isFirst = rowEl.dataset.isFirst === "1";
  const isLast = rowEl.dataset.isLast === "1";

  const entries = [
    {
      icon: "fa-file-circle-plus",
      label: "Новая страница в папке",
      onClick: () => {
        const p = newPage("Новая страница", f.id);
        d.pages.push(p);
        expandFolderChain(app, d, f.id);
        app.selectedPageId = p.id;
        rerender();
      }
    },
    canAddSub ? {
      icon: "fa-folder-plus",
      label: "Создать подпапку",
      onClick: () => openFolderDialog(app, { mode: "create", defaultParentId: f.id })
    } : null,
    {
      icon: "fa-pen",
      label: "Настроить / переименовать…",
      onClick: () => openFolderDialog(app, { mode: "edit", folder: f })
    },
    { sep: true },
    {
      icon: "fa-chevron-up",
      label: "Переместить выше",
      disabled: isFirst,
      onClick: () => { if (moveFolderInParent(d, f.id, -1)) rerender(); }
    },
    {
      icon: "fa-chevron-down",
      label: "Переместить ниже",
      disabled: isLast,
      onClick: () => { if (moveFolderInParent(d, f.id, +1)) rerender(); }
    },
    { sep: true },
    {
      icon: "fa-trash",
      label: "Удалить папку",
      danger: true,
      onClick: async () => {
        const ok = await foundry.applications.api.DialogV2.confirm({
          classes: ["warhammer-dbc", "wh-holo"],
          window: { title: "Удалить папку?" },
          content: `<p>Удалить папку «<b>${esc(f.name)}</b>»? Все страницы и подпапки внутри перенесутся на уровень выше.</p>`,
          rejectClose: false
        });
        if (!ok || !app.rendered || !app.draft) return;
        app._collapsedFolders?.delete?.(f.id);
        deletePageFolder(app.draft, f.id);
        rerender();
      }
    }
  ];
  openAnchoredMenu(app, { ...opts, rowEl, compact: true, entries });
}

export function showPageContextMenu(app, rowEl, opts, rerender) {
  const d = app.draft;
  const pid = rowEl?.dataset?.pagerow || "";
  const p = (d?.pages || []).find(x => x.id === pid);
  if (!d || !p) return;
  const isStart = rowEl.dataset.isStart === "1" || d.startPage === p.id;
  const isFirst = rowEl.dataset.isFirst === "1";
  const isLast = rowEl.dataset.isLast === "1";
  const canDelete = (d.pages || []).length > 1;

  const entries = [
    {
      icon: "fa-star",
      label: isStart ? "Стартовая страница" : "Сделать стартовой",
      disabled: isStart,
      onClick: () => { d.startPage = p.id; rerender(); }
    },
    { sep: true },
    {
      icon: "fa-chevron-up",
      label: "Переместить выше",
      disabled: isFirst,
      onClick: () => { if (movePageInFolder(d, p.id, -1)) rerender(); }
    },
    {
      icon: "fa-chevron-down",
      label: "Переместить ниже",
      disabled: isLast,
      onClick: () => { if (movePageInFolder(d, p.id, +1)) rerender(); }
    },
    { sep: true },
    {
      icon: "fa-trash",
      label: "Удалить страницу",
      danger: true,
      disabled: !canDelete,
      onClick: () => {
        if ((d.pages || []).length <= 1) return;
        d.pages = d.pages.filter(x => x.id !== p.id);
        if (d.startPage === p.id) d.startPage = d.pages[0].id;
        if (app.selectedPageId === p.id) app.selectedPageId = d.pages[0].id;
        rerender();
      }
    }
  ];
  openAnchoredMenu(app, { ...opts, rowEl, compact: true, entries });
}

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
  const item = (iconCls, label, fn, disabled = false) => {
    const b = document.createElement("div");
    b.className = "cog-ctxitem" + (disabled ? " disabled" : "");
    const ico = document.createElement("i");
    ico.className = `fa-solid ${iconCls}`;
    ico.setAttribute("aria-hidden", "true");
    ico.style.marginRight = "6px";
    b.append(ico, document.createTextNode(label));
    if (!disabled) b.addEventListener("mousedown", ie => { ie.preventDefault(); cleanup(); fn(); });
    menu.appendChild(b);
  };
  const wrapSel = (pre, post) => {
    wrapTextareaSelection(ta, page, pre, post);
  };
  item("fa-link", "Сделать ссылкой…", () => { page.body = ta.value; openLinkDialog(app, ta, page, s, e); }, !hasSel);
  item("fa-gear", "Требует техножреца (двоичный код)", () => wrapSel("【TP】", "【/TP】"), !hasSel);
  item("fa-skull", "Скрапкод (красная мешанина)", () => wrapSel("【S】", "【/S】"), !hasSel);
  item("fa-lock", "Заблокировано ([ЗАБЛОКИРОВАНО] для игроков)", () => wrapSel("【B】", "【/B】"), !hasSel);
  item("fa-key", "Пароль / скрытая команда…", () => { page.body = ta.value; openPasswordDialog(app, page); });
  item(d.clickableTokens ? "fa-square-check" : "fa-square", "Кликабельные токены", () => {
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
  const hasSel = sel.length > 0;
  const opts = app.draft.pages.map(p => `<option value="${esc(p.id)}">${esc(pageOptionLabel(app.draft, p))}</option>`).join("");
  const res = await foundry.applications.api.DialogV2.prompt({
    classes: ["warhammer-dbc", "wh-holo"],
    window: { title: "Вставить ссылку на страницу" },
    content: `<div class="cog-dlg">
      ${hasSel ? "" : `<label>Текст ссылки в консоли<input name="lbl" placeholder="напр. [1] АРХИВ" autofocus/></label>`}
      <label>Переход на страницу<select name="tgt">${opts}</select></label>
      <label>Команда для ввода (пусто = из текста)<input name="cmd" placeholder="напр. 1"/></label>
      <div class="cog-dlg-hint">${hasSel ? `Текст «${esc(sel)}»` : "Указанный текст"} станет кликабельной ссылкой; команда сработает и через строку ввода.</div>
    </div>`,
    ok: {
      label: "Вставить",
      callback: (_ev, btn) => ({
        lbl: (btn.form?.querySelector("[name=lbl]")?.value || "").trim(),
        tgt: btn.form?.querySelector("[name=tgt]")?.value || "",
        cmd: (btn.form?.querySelector("[name=cmd]")?.value || "").trim()
      })
    },
    rejectClose: false
  });
  if (!app.rendered || !app.draft || !res) return;
  const livePage = app._page(app.draft, page?.id);
  if (!livePage) return;
  const targetName = app.draft.pages.find(p => p.id === res.tgt)?.name || "РАЗДЕЛ";
  const linkText = hasSel ? sel : (res.lbl || `[${res.cmd || "*"}] ${targetName.toUpperCase()}`);
  const src = ta.isConnected ? ta.value : (livePage.body || "");
  const next = src.slice(0, s) + `【L:${res.tgt}:${res.cmd}】` + linkText + `【/L】` + src.slice(e);
  if (ta.isConnected) ta.value = next;
  livePage.body = next;
  app.render(false);
}

export async function openPasswordDialog(app, page) {
  const opts = app.draft.pages.map(p => `<option value="${esc(p.id)}">${esc(pageOptionLabel(app.draft, p))}</option>`).join("");
  const res = await foundry.applications.api.DialogV2.prompt({
    classes: ["warhammer-dbc", "wh-holo"],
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

  // Переключение вкладок студии («Страницы» / «Доступ и владельцы» / «Оформление»)
  el.querySelectorAll("[data-edit-tab]").forEach(btn => btn.addEventListener("click", () => {
    const nextTab = btn.dataset.editTab || "pages";
    if (nextTab === app.editTab) return;
    app.editTab = nextTab;
    rerender();
  }));

  el.querySelector("[name=cog-title]")?.addEventListener("input", e => { d.title = e.target.value; });

  // Вкладка «Оформление» — живой предпросмотр и 1-кликовые пресеты
  const syncPreview = () => {
    const prev = el.querySelector(".cge-preview-box");
    if (!prev) return;
    prev.style.setProperty("--cog-fg", d.theme?.fg || "#33ff66");
    prev.style.setProperty("--cog-bg", d.theme?.bg || "#020a04");
    prev.style.setProperty("--cog-accent", d.theme?.accent || "#8dffb0");
    prev.classList.toggle("cog-crt", !!d.theme?.crt);
  };
  el.querySelector("[name=theme-fg]")?.addEventListener("input", e => { d.theme.fg = e.target.value; syncPreview(); });
  el.querySelector("[name=theme-bg]")?.addEventListener("input", e => { d.theme.bg = e.target.value; syncPreview(); });
  el.querySelector("[name=theme-accent]")?.addEventListener("input", e => { d.theme.accent = e.target.value; syncPreview(); });
  el.querySelector("[name=theme-crt]")?.addEventListener("change", e => { d.theme.crt = e.target.checked; syncPreview(); });
  el.querySelectorAll("[data-swatch-fg]").forEach(b => b.addEventListener("click", () => {
    d.theme.fg = b.dataset.swatchFg || d.theme.fg;
    d.theme.bg = b.dataset.swatchBg || d.theme.bg;
    d.theme.accent = b.dataset.swatchAccent || d.theme.accent;
    rerender();
  }));
  el.querySelector("[name=start-page]")?.addEventListener("change", e => { d.startPage = e.target.value; });
  el.querySelector("[name=clickable-tokens]")?.addEventListener("change", e => { d.clickableTokens = e.target.checked; });

  // Вкладка «Доступ и владельцы» — мультивыбор игроков-владельцев, защита и бинарный кант
  el.querySelector("[data-act=reset-hacks-edit]")?.addEventListener("click", async () => {
    if (!game.user?.isGM) return;
    d.hackedPages = [];
    await app._resetHacks();
    ui.notifications?.info("Взлом когитатора сброшен — защита восстановлена.");
    rerender();
  });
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
  el.querySelector("[name=draft-private]")?.addEventListener("change", e => {
    app.draftPrivate = e.target.checked;
  });

  const setOwners = (ids) => {
    const clean = [...new Set((ids || []).filter(Boolean))];
    d.ownerUserIds = clean;
    d.ownerUserId = clean[0] || "";
  };
  el.querySelectorAll("[data-owner-user]").forEach(cb => cb.addEventListener("change", e => {
    const uid = cb.dataset.ownerUser;
    const cur = getCogOwnerIds(d);
    if (e.target.checked) setOwners([...cur, uid]);
    else setOwners(cur.filter(x => x !== uid));
    cb.closest(".cge-chip")?.classList.toggle("on", e.target.checked);
    const badge = el.querySelector("[data-owners-count]");
    if (badge) {
      badge.textContent = String(d.ownerUserIds.length);
      badge.hidden = d.ownerUserIds.length === 0;
    }
  }));
  el.querySelector("[data-owners-all]")?.addEventListener("click", () => {
    setOwners(game.users.filter(u => !u.isGM).map(u => u.id));
    rerender();
  });
  el.querySelector("[data-owners-none]")?.addEventListener("click", () => {
    setOwners([]);
    rerender();
  });
  d.binaryAccess ||= { techpriest: true, users: [] };
  el.querySelector("[name=bin-techpriest]")?.addEventListener("change", e => { d.binaryAccess.techpriest = e.target.checked; });
  el.querySelectorAll("[data-binuser]").forEach(cb => cb.addEventListener("change", e => {
    const uid = cb.dataset.binuser;
    const arr = (d.binaryAccess.users ||= []);
    if (e.target.checked) { if (!arr.includes(uid)) arr.push(uid); }
    else d.binaryAccess.users = arr.filter(x => x !== uid);
    cb.closest(".cge-chip")?.classList.toggle("on", e.target.checked);
  }));

  // Вкладка «Страницы» — дерево папок и подпапок, перестановка, drag-and-drop и поиск
  el.querySelectorAll("[data-selpage]").forEach(b => b.addEventListener("click", () => {
    app.selectedPageId = b.dataset.selpage;
    rerender();
  }));
  el.querySelectorAll("[data-toggle-folder]").forEach(b => {
    b.addEventListener("click", () => {
      const fid = b.dataset.toggleFolder;
      if (!fid) return;
      app._collapsedFolders ||= new Set();
      if (app._collapsedFolders.has(fid)) app._collapsedFolders.delete(fid);
      else app._collapsedFolders.add(fid);
      rerender();
    });
    b.addEventListener("dblclick", ev => {
      ev.preventDefault();
      ev.stopPropagation();
      const f = (d.folders || []).find(x => x.id === b.dataset.toggleFolder);
      if (f) openFolderDialog(app, { mode: "edit", folder: f });
    });
  });
  el.querySelector("[data-act=toggle-all-folders]")?.addEventListener("click", () => {
    app._collapsedFolders ||= new Set();
    const allF = d.folders || [];
    const allCol = allF.length > 0 && allF.every(f => app._collapsedFolders.has(f.id));
    if (allCol) app._collapsedFolders.clear();
    else allF.forEach(f => app._collapsedFolders.add(f.id));
    rerender();
  });
  el.querySelector("[data-act=addfolder]")?.addEventListener("click", () => {
    const curPage = app._page(d, app.selectedPageId);
    openFolderDialog(app, { mode: "create", defaultParentId: curPage?.folderId || "" });
  });
  el.querySelectorAll("[data-folder-menu]").forEach(b => b.addEventListener("click", ev => {
    ev.preventDefault();
    ev.stopPropagation();
    const rowEl = b.closest(".cge-folderitem");
    if (rowEl) showFolderContextMenu(app, rowEl, { anchorEl: b }, rerender);
  }));
  el.querySelectorAll(".cge-folderitem").forEach(rowEl => rowEl.addEventListener("contextmenu", ev => {
    ev.preventDefault();
    ev.stopPropagation();
    showFolderContextMenu(app, rowEl, { clientX: ev.clientX, clientY: ev.clientY }, rerender);
  }));
  el.querySelectorAll("[data-page-menu]").forEach(b => b.addEventListener("click", ev => {
    ev.preventDefault();
    ev.stopPropagation();
    const rowEl = b.closest(".cge-pageitem");
    if (rowEl) showPageContextMenu(app, rowEl, { anchorEl: b }, rerender);
  }));
  el.querySelectorAll(".cge-pageitem").forEach(rowEl => rowEl.addEventListener("contextmenu", ev => {
    ev.preventDefault();
    ev.stopPropagation();
    showPageContextMenu(app, rowEl, { clientX: ev.clientX, clientY: ev.clientY }, rerender);
  }));
  el.querySelector("[data-act=addpage]")?.addEventListener("click", () => {
    const curPage = app._page(d, app.selectedPageId);
    const fid = curPage?.folderId || "";
    const p = newPage("Новая страница", fid);
    d.pages.push(p);
    expandFolderChain(app, d, fid);
    app.selectedPageId = p.id;
    rerender();
  });

  // Drag & Drop страниц и папок: перестановка выше/ниже (край строки) и вложение (середина строки или корень)
  let activeDrag = null;
  const clearDropClasses = () => {
    el.querySelectorAll(".drop-hover, .drop-before, .drop-after").forEach(n => {
      n.classList.remove("drop-hover", "drop-before", "drop-after");
    });
  };
  el.querySelectorAll("[data-drag-kind][data-drag-id]").forEach(row => {
    row.addEventListener("dragstart", ev => {
      activeDrag = { kind: row.dataset.dragKind, id: row.dataset.dragId };
      ev.dataTransfer?.setData("text/plain", `${activeDrag.kind}:${activeDrag.id}`);
      if (ev.dataTransfer) ev.dataTransfer.effectAllowed = "move";
      row.classList.add("is-dragging");
      el.querySelector(".cge-sidebar")?.classList.add("is-dnd");
    });
    row.addEventListener("dragend", () => {
      activeDrag = null;
      row.classList.remove("is-dragging");
      el.querySelector(".cge-sidebar")?.classList.remove("is-dnd");
      clearDropClasses();
    });
  });
  el.querySelectorAll("[data-drop-folder]").forEach(zone => {
    const targetFid = zone.dataset.dropFolder || "";
    const isFolderRow = zone.classList.contains("cge-folderitem");
    const resolveFolderDropMode = (ev) => {
      if (!activeDrag || activeDrag.kind !== "folder") return null;
      if (!targetFid) {
        const cur = (d.folders || []).find(f => f.id === activeDrag.id);
        return cur ? ((cur.parentId || "") !== "" ? "into" : "root-top") : null;
      }
      if (activeDrag.id === targetFid) return null;
      if (isFolderDescendant(d.folders, targetFid, activeDrag.id)) return null;
      if (isFolderRow && ev) {
        const rect = zone.getBoundingClientRect();
        const relY = (ev.clientY - rect.top) / Math.max(1, rect.height);
        if (relY < 0.28) return "before";
        if (relY > 0.72) return "after";
      }
      const cur = (d.folders || []).find(f => f.id === activeDrag.id);
      if (cur && (cur.parentId || "") === targetFid) {
        if (isFolderRow && ev) {
          const rect = zone.getBoundingClientRect();
          return (ev.clientY - rect.top) < rect.height * 0.5 ? "before" : "after";
        }
        return null;
      }
      return "into";
    };
    const canDropPage = () => {
      if (!activeDrag || activeDrag.kind !== "page") return false;
      const cur = (d.pages || []).find(p => p.id === activeDrag.id);
      return cur ? (cur.folderId || "") !== targetFid : false;
    };
    zone.addEventListener("dragover", ev => {
      if (!activeDrag) return;
      if (activeDrag.kind === "page") {
        if (!canDropPage()) return;
        ev.preventDefault();
        if (ev.dataTransfer) ev.dataTransfer.dropEffect = "move";
        zone.classList.add("drop-hover");
        return;
      }
      if (activeDrag.kind === "folder") {
        const mode = resolveFolderDropMode(ev);
        if (!mode) return;
        ev.preventDefault();
        if (ev.dataTransfer) ev.dataTransfer.dropEffect = "move";
        zone.classList.toggle("drop-before", mode === "before");
        zone.classList.toggle("drop-after", mode === "after");
        zone.classList.toggle("drop-hover", mode === "into" || mode === "root-top");
      }
    });
    zone.addEventListener("dragleave", ev => {
      if (!zone.contains(ev.relatedTarget)) zone.classList.remove("drop-hover", "drop-before", "drop-after");
    });
    zone.addEventListener("drop", ev => {
      zone.classList.remove("drop-hover", "drop-before", "drop-after");
      if (!activeDrag) {
        const raw = ev.dataTransfer?.getData("text/plain") || "";
        const [kind, id] = raw.split(":");
        if ((kind === "page" || kind === "folder") && id) activeDrag = { kind, id };
      }
      if (!activeDrag) return;
      if (activeDrag.kind === "page") {
        if (!canDropPage()) return;
        ev.preventDefault();
        ev.stopPropagation();
        const drag = activeDrag;
        activeDrag = null;
        if (assignPageFolder(d, drag.id, targetFid)) {
          expandFolderChain(app, d, targetFid);
          rerender();
        }
        return;
      }
      if (activeDrag.kind === "folder") {
        const mode = resolveFolderDropMode(ev);
        if (!mode) return;
        ev.preventDefault();
        ev.stopPropagation();
        const drag = activeDrag;
        activeDrag = null;
        if (mode === "before" || mode === "after") {
          const res = reorderFolderRelative(d, drag.id, targetFid, mode);
          if (!res.ok) {
            ui.notifications?.warn?.(res.reason === "depth"
              ? `Достигнута максимальная глубина вложенности (${MAX_PAGE_FOLDER_DEPTH}).`
              : "Нельзя переместить папку сюда.");
            return;
          }
          expandFolderChain(app, d, res.parentId);
          rerender();
          return;
        }
        if (mode === "root-top") {
          const idx = (d.folders || []).findIndex(f => f?.id === drag.id);
          if (idx > 0) {
            const [item] = d.folders.splice(idx, 1);
            d.folders.unshift(item);
            rerender();
          }
          return;
        }
        const res = reparentFolder(d, drag.id, targetFid);
        if (!res.ok) {
          ui.notifications?.warn?.(res.reason === "depth"
            ? `Достигнута максимальная глубина вложенности (${MAX_PAGE_FOLDER_DEPTH}).`
            : "Нельзя переместить папку внутрь самой себя.");
          return;
        }
        expandFolderChain(app, d, targetFid);
        rerender();
      }
    });
  });

  // Живой поиск по страницам и папкам (включая свёрнутые ветки без потери фокуса)
  const pf = el.querySelector(".cog-b-pagefilter");
  if (pf) {
    pf.addEventListener("input", () => {
      const q = pf.value.trim().toLowerCase();
      const rows = [...el.querySelectorAll(".cge-pageitem, .cge-folderitem")];
      if (!q) {
        rows.forEach(r => { r.classList.remove("is-search-hit", "is-search-miss"); });
        return;
      }
      const revealFolders = new Set();
      const directHits = new Set();
      for (const r of rows) {
        const hay = (r.dataset.search || "").toLowerCase();
        if (hay.includes(q)) {
          directHits.add(r);
          if (r.dataset.folderrow) revealFolders.add(r.dataset.folderrow);
          for (const anc of (r.dataset.ancestors || "").split(",").filter(Boolean)) {
            revealFolders.add(anc);
          }
        }
      }
      for (const r of rows) {
        const keep = directHits.has(r)
          || (r.dataset.folderrow && revealFolders.has(r.dataset.folderrow))
          || (r.dataset.pagerow && (r.dataset.ancestors || "").split(",").some(anc => anc && directHits.has(el.querySelector(`.cge-folderitem[data-folderrow="${anc}"]`))));
        r.classList.toggle("is-search-hit", Boolean(keep));
        r.classList.toggle("is-search-miss", !keep);
      }
    });
  }
  el.querySelector("[data-act=setstart]")?.addEventListener("click", () => {
    if (app.selectedPageId) { d.startPage = app.selectedPageId; rerender(); }
  });
  el.querySelector("[data-act=delpage]")?.addEventListener("click", () => {
    if (d.pages.length <= 1) return;
    d.pages = d.pages.filter(p => p.id !== app.selectedPageId);
    if (d.startPage === app.selectedPageId) d.startPage = d.pages[0].id;
    app.selectedPageId = d.pages[0].id;
    rerender();
  });

  // Редактор активной страницы
  const page = app._page(d, app.selectedPageId);
  if (page) {
    const bodyTa = el.querySelector("[name=page-body]");
    bodyTa?.addEventListener("contextmenu", ev => { ev.preventDefault(); app._showBodyMenu(ev, el); });
    bodyTa?.addEventListener("input", e => { page.body = e.target.value; });

    // Видимая панель быстрого форматирования текста над редактором
    el.querySelectorAll("[data-fmt]").forEach(btn => btn.addEventListener("click", () => {
      if (!bodyTa) return;
      page.body = bodyTa.value;
      const fmt = btn.dataset.fmt;
      const s = bodyTa.selectionStart ?? bodyTa.value.length;
      const e = bodyTa.selectionEnd ?? bodyTa.value.length;
      if (fmt === "link") { openLinkDialog(app, bodyTa, page, s, e); return; }
      if (fmt === "pass") { openPasswordDialog(app, page); return; }
      if (fmt === "secret") { wrapTextareaSelection(bodyTa, page, "【B】", "【/B】", "СЕКРЕТНЫЕ ДАННЫЕ"); return; }
      if (fmt === "tp") { wrapTextareaSelection(bodyTa, page, "【TP】", "【/TP】", "БИНАРНЫЙ КАНТ"); return; }
      if (fmt === "scrap") { wrapTextareaSelection(bodyTa, page, "【S】", "【/S】", "СКРАПКОД"); return; }
      if (fmt === "banner") {
        const heading = (bodyTa.value.slice(s, e) || page.title || "ЗАГОЛОВОК").trim().toUpperCase();
        const block = `=========================================\n  ${heading}\n=========================================\n`;
        const next = bodyTa.value.slice(0, s) + block + bodyTa.value.slice(e);
        bodyTa.value = next;
        page.body = next;
        bodyTa.focus();
      }
    }));

    el.querySelector("[name=page-name]")?.addEventListener("change", e => { page.name = e.target.value; rerender(); });
    el.querySelector("[name=page-folder]")?.addEventListener("change", e => {
      const nextFid = e.target.value || "";
      if (assignPageFolder(d, page.id, nextFid)) {
        expandFolderChain(app, d, nextFid);
        rerender();
      }
    });
    el.querySelector("[name=page-title]")?.addEventListener("input", e => { page.title = e.target.value; });
    el.querySelector("[name=page-prompt]")?.addEventListener("input", e => { page.prompt = e.target.value; });
    el.querySelector("[name=page-color]")?.addEventListener("input", e => {
      page.color = e.target.value;
      if (bodyTa) bodyTa.style.setProperty("--cog-fg", page.color);
    });
    el.querySelector("[name=page-color-clear]")?.addEventListener("click", () => { page.color = ""; rerender(); });
    el.querySelector("[name=page-image]")?.addEventListener("change", e => { page.image = e.target.value.trim(); rerender(); });
    el.querySelector("[data-act=pickimg]")?.addEventListener("click", () => {
      new (FP())({ type: "image", current: page.image || "", callback: path => { page.image = path; rerender(); } }).browse();
    });
    el.querySelector("[data-act=clearimg]")?.addEventListener("click", () => { page.image = ""; rerender(); });
    el.querySelector("[name=page-input]")?.addEventListener("change", e => {
      page.input = e.target.checked;
      if (page.input && !page.inputMode) page.inputMode = "log";
      rerender();
    });
    el.querySelector("[name=page-input-mode]")?.addEventListener("change", e => { page.inputMode = e.target.value || "log"; });
    el.querySelector("[name=page-input-shared]")?.addEventListener("change", e => { page.inputShared = e.target.checked; });

    el.querySelector("[data-act=addlink]")?.addEventListener("click", () => {
      (page.links ||= []).push({ token: "[1]", command: "", target: d.pages[0].id });
      rerender();
    });
    el.querySelectorAll("[data-linktoken]").forEach(inp => inp.addEventListener("input", e => { page.links[Number(inp.dataset.linktoken)].token = e.target.value; }));
    el.querySelectorAll("[data-linkcmd]").forEach(inp => inp.addEventListener("input", e => { page.links[Number(inp.dataset.linkcmd)].command = e.target.value; }));
    el.querySelectorAll("[data-linktarget]").forEach(sel => sel.addEventListener("change", e => { page.links[Number(sel.dataset.linktarget)].target = e.target.value; }));
    el.querySelectorAll("[data-linkdel]").forEach(b => b.addEventListener("click", () => { page.links.splice(Number(b.dataset.linkdel), 1); rerender(); }));

    el.querySelector("[data-act=addaction]")?.addEventListener("click", () => {
      const selType = el.querySelector("[name=new-action-type]")?.value || "toggle";
      (page.actions ||= []).push(newCogAction(selType));
      rerender();
    });
    el.querySelectorAll("[data-actlabel]").forEach(inp => inp.addEventListener("input", e => { page.actions[Number(inp.dataset.actlabel)].label = e.target.value; }));
    el.querySelectorAll("[data-acttype]").forEach(sel => sel.addEventListener("change", e => { page.actions[Number(sel.dataset.acttype)].type = e.target.value; rerender(); }));
    el.querySelectorAll("[data-actlocked]").forEach(cb => cb.addEventListener("change", e => { page.actions[Number(cb.dataset.actlocked)].locked = e.target.checked; }));
    el.querySelectorAll("[data-acton]").forEach(inp => inp.addEventListener("input", e => { page.actions[Number(inp.dataset.acton)].onLabel = e.target.value; }));
    el.querySelectorAll("[data-actoff]").forEach(inp => inp.addEventListener("input", e => { page.actions[Number(inp.dataset.actoff)].offLabel = e.target.value; }));
    el.querySelectorAll("[data-acttext]").forEach(inp => inp.addEventListener("input", e => { page.actions[Number(inp.dataset.acttext)].text = e.target.value; }));
    el.querySelectorAll("[data-actdel]").forEach(b => b.addEventListener("click", () => { page.actions.splice(Number(b.dataset.actdel), 1); rerender(); }));
  }

  el.querySelector("[data-act=save]")?.addEventListener("click", () => app._save());
  el.querySelector("[data-act=cancel]")?.addEventListener("click", () => {
    app.draft = null;
    app.mode = "view";
    app.currentPageId = null;
    app.render(false);
  });
}
