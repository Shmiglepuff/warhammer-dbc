// module/sheets/ship/shipyard.mjs — «Верфь» (установка/замена/снятие узлов), библиотека и таблица узлов.
import { SHIP_TYPES } from "../../constants/ship.mjs";
import { shipHullCategory } from "../../constants/ship-tokens.mjs";
import { openLibraryBrowser } from "../../apps/library-browser.mjs";
import { packIndex } from "../../helpers/pack-cache.mjs";
import { esc } from "../../helpers/html.mjs";
import { KIND_LABELS } from "./constants.mjs";

const SHIPYARD_INDEX_FIELDS = [
  "system.kind", "system.power", "system.space", "system.sp", "system.hulls",
  "system.weapon.wType", "system.weapon.strength", "system.weapon.damage", "system.weapon.range"
];

export const ShipyardMixin = {
  /** Верфь: обработчики вкладки «Узлы». */
  _wireShipyard(html) {
    const root = html[0]?.querySelector?.(".yd") ?? html.find(".yd")[0];
    if (!root) return;
    const sel = (v) => { this._bpSel = v; this.render(false); };
    const hl = (id, on) => root.querySelectorAll(`[data-node="${id}"]`).forEach(e => e.classList.toggle("hl", on));
    root.querySelectorAll("[data-node]").forEach(el => {
      el.addEventListener("mouseenter", () => hl(el.dataset.node, true));
      el.addEventListener("mouseleave", () => hl(el.dataset.node, false));
    });
    root.querySelectorAll("[data-yd-node]").forEach(el => el.addEventListener("click", ev => { ev.preventDefault(); sel({ t: "node", id: el.dataset.ydNode }); }));
    root.querySelectorAll("[data-yd-node]").forEach(el => el.addEventListener("dblclick", ev => { ev.preventDefault(); this.actor.items.get(el.dataset.ydNode)?.sheet.render(true); }));
    root.querySelectorAll("[data-yd-slot]").forEach(el => el.addEventListener("click", ev => { ev.preventDefault(); sel({ t: "slot", kind: el.dataset.ydSlot, arc: el.dataset.arc || "" }); }));
    const cur = () => (this._bpSel?.t === "node" ? this.actor.items.get(this._bpSel.id) : null);
    root.querySelectorAll("[data-yd-arc]").forEach(el => el.addEventListener("click", () => { if (this.isEditable) cur()?.update({ "system.weapon.arc": el.dataset.ydArc }); }));
    root.querySelectorAll("[data-yd-set]").forEach(el => el.addEventListener("click", () => {
      const it = cur(); if (!it || !this.isEditable) return;
      const f = el.dataset.ydSet, v = el.dataset.v === "1";
      if (!!it.system[f] !== v) it.update({ [`system.${f}`]: v });
    }));
    root.querySelectorAll("[data-yd-toggle]").forEach(el => el.addEventListener("click", () => {
      const it = cur(); if (!it || !this.isEditable) return;
      const f = el.dataset.ydToggle; it.update({ [`system.${f}`]: !it.system[f] });
    }));
    root.querySelectorAll("[data-yd-act]").forEach(el => el.addEventListener("click", async () => {
      const it = cur(); if (!it) return;
      const a = el.dataset.ydAct;
      if (a === "edit") return it.sheet.render(true);
      if (!this.isEditable) return;
      if (a === "replace") {
        const c = root.querySelector(".yd-cands");
        if (c) { c.hidden = !c.hidden; if (!c.hidden) this._bpFillCandidates(c); }
        return;
      }
      if (a === "remove") {
        const ok = await foundry.applications.api.DialogV2.confirm({
          window: { title: "Снять узел" },
          classes: ["warhammer-dbc", "wh-holo"],
          rejectClose: false,
          content: `<p>Снять <b>${foundry.utils.escapeHTML(it.name)}</b> с корабля? Узел будет удалён с листа (в компендиуме он остаётся).</p>`
        });
        if (ok) { this._bpSel = null; await it.delete(); }
      }
    }));
    const cands = root.querySelector(".yd-cands");
    if (cands && !cands.hidden) this._bpFillCandidates(cands);
  },

  /** Подбор узлов из библиотеки для пустого гнезда или замены (через кэш packIndex). */
  async _bpFillCandidates(box) {
    const kind = box.dataset.kind || "supplemental", arc = box.dataset.arc || "", replaceId = box.dataset.replace || "";
    const list = box.querySelector(".yd-cand-list"), q = box.querySelector(".yd-cand-q");
    const pack = game.packs.get("warhammer-dbc.ship-components");
    if (!pack) { list.innerHTML = `<div class="yd-none">Компендиум узлов не найден.</div>`; return; }
    const idx = await packIndex("warhammer-dbc.ship-components", SHIPYARD_INDEX_FIELDS);
    const hullName = this.actor.items.find(i => i.type === "component" && i.system.kind === "hull")?.name || "";
    const cat = String(shipHullCategory(hullName, this.actor.system.shipType) || "").toLowerCase();
    const fits = (h) => { const t = String(h || "").toLowerCase(); if (!t || /все|all/.test(t) || !cat) return true; return t.includes(cat.slice(0, 6)); };
    const WT = { macrobattery: "Макробатарея", lance: "Лэнс", nova: "Нова", torpedo: "Торпеды", bay: "Ангар" };
    const rows = idx.filter(e => e.system?.kind === kind).map(e => {
      const s = e.system || {}, w = s.weapon || {};
      return {
        id: e._id, name: e.name, fit: fits(s.hulls), p: s.power ?? 0, spc: s.space ?? 0, sp: s.sp ?? 0, hulls: s.hulls || "",
        meta: kind === "weapon" ? `${WT[w.wType] || ""} · S${w.strength ?? 0} · ${w.damage || "—"} · ${w.range ?? 0} ПЕ` : ""
      };
    }).sort((a, b) => (b.fit - a.fit) || a.name.localeCompare(b.name, "ru"));
    const draw = () => {
      const f = (q?.value || "").trim().toLowerCase();
      const show = rows.filter(r => !f || r.name.toLowerCase().includes(f)).slice(0, 80);
      list.innerHTML = show.map(r => `<div class="yd-cand ${r.fit ? "" : "nofit"}" data-tooltip="${esc(r.hulls ? "Корпуса: " + r.hulls : "")}">
          <span class="yd-cand-n"><b>${esc(r.name)}</b>${r.meta ? `<small>${esc(r.meta)}</small>` : ""}</span>
          <span class="yd-cand-s"><i data-tooltip="Энергия">${r.p}</i><i data-tooltip="Пространство">${r.spc}</i><i data-tooltip="Очки корабля">${r.sp}</i></span>
          <button type="button" data-yd-install="${r.id}" data-tooltip="${replaceId ? "Поставить вместо текущего" : "Установить на корабль"}"><i class="fa-solid fa-plus"></i></button></div>`).join("")
        || `<div class="yd-none">Подходящих узлов нет.</div>`;
      list.querySelectorAll("[data-yd-install]").forEach(b => b.addEventListener("click", async () => {
        if (!this.isEditable) return;
        const doc = await pack.getDocument(b.dataset.ydInstall); if (!doc) return;
        const data = doc.toObject();
        const old = replaceId ? this.actor.items.get(replaceId) : (kind === "hull" ? this.actor.items.find(i => i.type === "component" && i.system.kind === "hull") : null);
        if (kind === "weapon") data.system.weapon = { ...(data.system.weapon || {}), arc: arc || old?.system?.weapon?.arc || "" };
        const [it] = await this.actor.createEmbeddedDocuments("Item", [data]);
        if (old) await old.delete();
        this._bpSel = it ? { t: "node", id: it.id } : null;
        this.render(false);
      }));
    };
    q?.addEventListener("input", draw);
    draw();
  }
};

/** Слушатели верфи, библиотеки узлов и таблицы компонентов/грузов/торпед. */
export function bindShipyardListeners(sheet, html) {
  const idOf = (ev) => ev.currentTarget.closest("[data-item-id]")?.dataset.itemId;

  // Первичная настройка: сначала выбирается только корпус.
  html.find(".ship-hull-start").on("click", async ev => {
    ev.preventDefault();
    await openLibraryBrowser(sheet.actor, {
      title: "Новый корабль — Выбор корпуса",
      packs: ["warhammer-dbc.ship-components"],
      filter: doc => doc.type === "component" && doc.system.kind === "hull",
      groupBy: doc => doc.system.shipType ? (SHIP_TYPES[doc.system.shipType] || "Корпуса") : "Корпуса",
      custom: { label: "Создать свой корпус", data: { name: "Новый корпус", type: "component", system: { kind: "hull" } } },
      empty: "В библиотеке нет доступных корпусов."
    });
  });

  // Библиотека корпусов, обязательных систем, орудий и улучшений.
  html.find(".ship-library-component").click(async () => {
    await openLibraryBrowser(sheet.actor, {
      title: "Библиотека — Узлы корабля",
      packs: ["warhammer-dbc.ship-components"],
      filter: doc => doc.type === "component",
      groupBy: doc => KIND_LABELS[doc.system.kind] || doc.folder?.name || "Прочие узлы",
      custom: { label: "Создать свой", data: { name: "Новый узел", type: "component", system: { kind: "supplemental" } } }
    });
  });

  // ── Верфь («Узлы»): выбор узла/гнезда, инспектор, установка/замена/снятие ──
  sheet._wireShipyard(html);

  // Мостик: неисправный узел → верфь с выбранным узлом.
  html.find("[data-yd-goto]").on("click", ev => {
    ev.preventDefault();
    sheet._bpSel = { t: "node", id: ev.currentTarget.dataset.ydGoto };
    sheet.activateLegacyTab?.("components");
    sheet.render(false);
  });

  // Создать новый узел прямо на корабле.
  html.find(".ship-create-component").click(async () => {
    const [it] = await sheet.actor.createEmbeddedDocuments("Item", [
      { name: "Новый узел", type: "component", system: { kind: "supplemental" } }
    ]);
    it?.sheet.render(true);
  });

  // Левый клик по названию — открыть лист узла / груза / торпеды.
  html.find(".ship-comp-open, .ship-cargo-open, .ship-torpedo-open").click(ev => sheet.actor.items.get(idOf(ev))?.sheet.render(true));

  // Назначение позиции орудия (Оснащённость).
  html.find(".ship-arc-select").on("change", ev => {
    const id = ev.currentTarget.dataset.itemId;
    if (id) sheet.actor.items.get(id)?.update({ "system.weapon.arc": ev.currentTarget.value });
  });

  // Быстрые переключатели «Внешний» / «Повреждён».
  html.find(".ship-comp-toggle").change(ev => {
    const el = ev.currentTarget;
    const id = idOf(ev);
    if (id) sheet.actor.items.get(id)?.update({ [`system.${el.dataset.flag}`]: el.checked });
  });

  // Правый клик по строке узла — контекстное меню (Редактировать / Удалить).
  html.find(".ship-comp-row, .cargo-row, .torpedo-row").on("contextmenu", ev => {
    ev.preventDefault(); ev.stopPropagation();
    $(".wh-context-menu").remove();
    const id   = $(ev.currentTarget).data("item-id");
    const item = sheet.actor.items.get(id);
    if (!item) return;
    const menu = $(`
      <div class="wh-context-menu">
        <div class="wh-ctx-item wh-ctx-edit">Редактировать</div>
        <div class="wh-ctx-item wh-ctx-delete">Удалить</div>
      </div>
    `).css({ top: ev.clientY + "px", left: ev.clientX + "px", position: "fixed" });
    $("body").append(menu);
    setTimeout(() => { $(document).one("click.wh-ctx", () => menu.remove()); }, 50);
    menu.find(".wh-ctx-edit").on("click", ev2 => {
      ev2.stopPropagation(); menu.remove(); $(document).off("click.wh-ctx");
      item.sheet.render(true);
    });
    menu.find(".wh-ctx-delete").on("click", ev2 => {
      ev2.stopPropagation(); menu.remove(); $(document).off("click.wh-ctx");
      item.delete();
    });
  });
}
