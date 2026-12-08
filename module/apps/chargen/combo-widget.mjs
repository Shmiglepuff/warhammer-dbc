// module/apps/chargen/combo-widget.mjs
// Тематический выпадающий комбобокс специализаций (.cg-combo).

import { GROUP_SKILL_SPECIALTIES } from "../../constants/skills.mjs";
import { esc } from "../../helpers/html.mjs";

export function ensureComboMenu(app) {
  const host = app.element?.querySelector(".cg-root") || app.element;
  if (app._comboMenu && app._comboMenu.isConnected && app._comboMenu.parentElement === host) return app._comboMenu;
  app._comboMenu?.remove();
  const menu = document.createElement("div");
  menu.className = "cg-combo-menu";
  menu.setAttribute("role", "listbox");
  menu.addEventListener("pointerdown", ev => {
    const item = ev.target.closest?.("[data-combo-val]");
    if (!item) return;
    ev.preventDefault();
    app._pickCombo(item.dataset.comboVal);
  });
  host.appendChild(menu);
  app._comboMenu = menu;
  return menu;
}

export function openCombo(app, combo, { showAll = false } = {}) {
  if (!combo) return;
  const gk = combo.dataset.comboGk;
  const all = GROUP_SKILL_SPECIALTIES[gk] || [];
  if (!all.length) return;
  const idx = Number(combo.dataset.comboIdx);
  const slot = Number(combo.dataset.comboSlot);
  const input = combo.querySelector("input");
  const curVal = String(input?.value || "").trim();
  const q = showAll ? "" : curVal.toLocaleLowerCase("ru");
  const siblings = new Set((app.S.skillChoices[idx] || [])
    .map((v, s) => s === slot ? "" : String(v || "").trim().toLocaleLowerCase("ru"))
    .filter(Boolean));
  const exactMatch = all.some(x => x.toLocaleLowerCase("ru") === q);
  const filtered = (q && !exactMatch)
    ? all.filter(x => x.toLocaleLowerCase("ru").includes(q))
    : all;
  const menu = app._ensureComboMenu();
  if (app._comboEl && app._comboEl !== combo) app._comboEl.classList.remove("open");
  app._comboEl = combo;
  app._comboIdx = -1;
  combo.classList.add("open");
  menu.innerHTML = filtered.length
    ? filtered.map(x => {
        const isCur = x.toLocaleLowerCase("ru") === curVal.toLocaleLowerCase("ru");
        const isTaken = !isCur && siblings.has(x.toLocaleLowerCase("ru"));
        return `<div class="cg-combo-opt ${isCur ? "sel" : ""} ${isTaken ? "taken" : ""}" role="option" data-combo-val="${esc(x)}"><span class="ck">${isCur ? "✓" : ""}</span><span class="tx">${esc(x)}</span>${isTaken ? "<small>уже выбрано</small>" : ""}</div>`;
      }).join("")
    : `<div class="cg-combo-empty">Своя специализация: «${esc(curVal)}»</div>`;
  menu.classList.add("open");
  app._positionCombo();
}

export function positionCombo(app) {
  const combo = app._comboEl, menu = app._comboMenu;
  if (!combo || !menu || !menu.classList.contains("open") || !combo.isConnected) return app._closeCombo();
  const host = menu.offsetParent || menu.parentElement || app.element;
  const hR = host.getBoundingClientRect();
  const r = combo.getBoundingClientRect();
  if (r.bottom < hR.top || r.top > hR.bottom) return app._closeCombo();
  const spaceBelow = Math.min(window.innerHeight, hR.bottom) - r.bottom - 10;
  const spaceAbove = r.top - Math.max(0, hR.top) - 10;
  const flip = spaceBelow < 190 && spaceAbove > spaceBelow;
  const maxH = Math.max(120, Math.min(300, (flip ? spaceAbove : spaceBelow) - 4));
  const w = Math.max(180, Math.round(r.width));
  const left = Math.max(6, Math.min(Math.round(r.left - hR.left - host.clientLeft), Math.round(hR.width - w - 8)));
  menu.style.width = `${w}px`;
  menu.style.left = `${left}px`;
  menu.style.maxHeight = `${Math.round(maxH)}px`;
  if (flip) {
    menu.style.top = "auto";
    menu.style.bottom = `${Math.round(hR.bottom - r.top + 3 - host.clientTop)}px`;
  } else {
    menu.style.bottom = "auto";
    menu.style.top = `${Math.round(r.bottom - hR.top + 3 - host.clientTop)}px`;
  }
}

export function pickCombo(app, val) {
  const combo = app._comboEl;
  if (!combo) return;
  const input = combo.querySelector("input");
  if (input) {
    input.value = val;
    app._updateTrainingWild(input);
    app._refreshTraining();
    app._saveDraft();
  }
  app._closeCombo();
}

export function closeCombo(app) {
  if (app._comboEl) { app._comboEl.classList.remove("open"); app._comboEl = null; }
  if (app._comboMenu) app._comboMenu.classList.remove("open");
  app._comboIdx = -1;
}

export function comboKeydown(app, ev) {
  if (!app._comboEl || !app._comboMenu?.classList.contains("open")) return false;
  const opts = [...app._comboMenu.querySelectorAll(".cg-combo-opt")];
  if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); app._closeCombo(); return true; }
  if (ev.key === "Tab") { app._closeCombo(); return false; }
  if (!opts.length) return false;
  if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
    ev.preventDefault();
    app._comboIdx = ev.key === "ArrowDown"
      ? (app._comboIdx + 1) % opts.length
      : (app._comboIdx <= 0 ? opts.length - 1 : app._comboIdx - 1);
    opts.forEach((o, k) => o.classList.toggle("hi", k === app._comboIdx));
    opts[app._comboIdx]?.scrollIntoView({ block: "nearest" });
    return true;
  }
  if (ev.key === "Enter" && app._comboIdx >= 0 && opts[app._comboIdx]) {
    ev.preventDefault(); ev.stopPropagation();
    app._pickCombo(opts[app._comboIdx].dataset.comboVal);
    return true;
  }
  return false;
}
