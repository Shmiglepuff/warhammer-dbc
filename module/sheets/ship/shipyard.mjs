// module/sheets/ship/shipyard.mjs — «Верфь» (установка/замена/снятие узлов), библиотека и таблица узлов.
import { shipHullCategory, resolveHullShipType, SHIPTYPE_CATEGORY } from "../../constants/ship-tokens.mjs";
import { pickDefaultWeaponArc } from "../../constants/ship.mjs";
const openLibraryBrowser = (...args) => import("../../apps/library-browser.mjs").then(m => m.openLibraryBrowser(...args));
import { hullWithBuiltIns } from "../../helpers/void-builtins.mjs";
import { packIndex } from "../../helpers/pack-cache.mjs";
import { esc } from "../../helpers/html.mjs";
import { KIND_LABELS, isNodeDown } from "./constants.mjs";
import { openContextMenu } from "../v2/dom-compat.mjs";
import { executeCompartmentDamageControl } from "./damage-control.mjs";

const SHIPYARD_INDEX_FIELDS = [
  "system.kind", "system.voidName", "system.voidPage", "system.power", "system.space", "system.sp", "system.hulls",
  "system.hull.shipType",
  "system.weapon.wType", "system.weapon.strength", "system.weapon.damage", "system.weapon.range"
];

function retainedNodes(actor, hull) {
  const id = hull?.system?.kind === "hull" && hull.system.voidId;
  return id ? actor.items.filter(i => i.system?.voidBuiltIn === id).map(i => i.id) : [];
}

async function uninstall(actor, item, nodes) {
  if (item.system?.voidBuiltIn) return ui.notifications.warn("Этот узел встроен в корпус.");
  if (nodes.length) return actor.deleteEmbeddedDocuments("Item", [item.id,...nodes]);
  return item.delete();
}

async function addToShip(actor, doc) {
  const data = doc.toObject();
  delete data._id;
  delete data.folder;
  delete data.sort;
  if (data.system.kind === "hull" && actor.items.some(i => i.type === "component" && i.system.kind === "hull")) {
    return ui.notifications.warn("На корабле уже есть корпус. Для замены используйте верфь.");
  }
  if (data.system.kind === "weapon" && !data.system.weapon?.arc) {
    const autoArc = pickDefaultWeaponArc(actor, data);
    if (autoArc) data.system.weapon = { ...(data.system.weapon || {}), arc: autoArc };
  }
  await actor.createEmbeddedDocuments("Item", await hullWithBuiltIns(data));
  if (data.system.kind === "hull") {
    const patch = {};
    if (data.system.hull?.shipType) patch["system.shipType"] = data.system.hull.shipType;
    if (data.system.hull?.hullIntegrity > 0) patch["system.hullIntegrity.value"] = data.system.hull.hullIntegrity;
    if (Object.keys(patch).length) await actor.update(patch);
  }
  ui.notifications.info("На корабль установлен узел «" + doc.name + "».");
}

export const ShipyardMixin = {
  /** Верфь: обработчики вкладки «Узлы». */
  _wireShipyard(html) {
    const root = html[0]?.querySelector?.(".yd") ?? html.find(".yd")[0];
    if (!root) return;
    const scope = root.closest?.('.tab[data-tab="components"]') ?? root;
    const sel = (v) => { this._bpSel = v; this.render(false); };
    const hl = (id, on) => scope.querySelectorAll(`[data-node="${id}"]`).forEach(e => e.classList.toggle("hl", on));
    scope.querySelectorAll("[data-node]").forEach(el => {
      el.addEventListener("mouseenter", () => hl(el.dataset.node, true));
      el.addEventListener("mouseleave", () => hl(el.dataset.node, false));
    });
    scope.querySelectorAll("[data-yd-node]").forEach(el => el.addEventListener("click", ev => { ev.preventDefault(); sel({ t: "node", id: el.dataset.ydNode }); }));
    scope.querySelectorAll("[data-yd-node]").forEach(el => el.addEventListener("dblclick", ev => { ev.preventDefault(); this.actor.items.get(el.dataset.ydNode)?.sheet.render(true); }));
    scope.querySelectorAll("[data-yd-slot]").forEach(el => el.addEventListener("click", ev => { ev.preventDefault(); sel({ t: "slot", kind: el.dataset.ydSlot, arc: el.dataset.arc || "" }); }));
    const cur = () => (this._bpSel?.t === "node" ? this.actor.items.get(this._bpSel.id) : null);
    scope.querySelectorAll("[data-bp-dc]").forEach(btn => btn.addEventListener("click", async ev => {
      ev.preventDefault();
      ev.stopPropagation();
      if (!this.isEditable || btn.disabled) return;
      const actionKey = btn.dataset.bpDc;
      const compId = btn.dataset.compId || cur()?.id || "";
      if (!actionKey || !compId) return;
      btn.disabled = true;
      try {
        await executeCompartmentDamageControl(this.actor, compId, actionKey);
      } finally {
        btn.disabled = false;
      }
    }));
    root.querySelectorAll("[data-yd-arc]").forEach(el => el.addEventListener("click", () => { if (this.isEditable) cur()?.update({ "system.weapon.arc": el.dataset.ydArc }); }));
    root.querySelectorAll("[data-yd-set]").forEach(el => el.addEventListener("click", () => {
      const it = cur(); if (!it || !this.isEditable) return;
      const f = el.dataset.ydSet, v = el.dataset.v === "1";
      if (f === "damaged") {
        // Синхронизируем оба поля состояния узла: damaged (bool) и status (enum), в т.ч. сброс разгерметизации.
        const hasAnyHazard = Boolean(it.system.damaged || (it.system.status && it.system.status !== "intact"));
        if ((!v && hasAnyHazard) || isNodeDown(it.system) !== v) {
          it.update({ "system.damaged": v, "system.status": v ? "damaged" : "intact" });
        }
        return;
      }
      if (!!it.system[f] !== v) it.update({ [`system.${f}`]: v });
    }));
    root.querySelectorAll("[data-yd-act]").forEach(el => el.addEventListener("click", async () => {
      const it = cur(); if (!it) return;
      const a = el.dataset.ydAct;
      if (a === "edit") return it.sheet.render(true);
      if (!this.isEditable) return;
      if (it.system.voidBuiltIn) return ui.notifications.warn("Этот узел встроен в корпус.");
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
        if (ok) { this._bpSel = null; await uninstall(this.actor, it, retainedNodes(this.actor,it)); }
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
    const hullItem = this.actor.items.find(i => i.type === "component" && i.system.kind === "hull") || null;
    const hullName = hullItem?.name || "";
    const cat = String(shipHullCategory(hullName, this.actor.system.shipType, hullItem) || "").toLowerCase();
    const fits = (h) => {
      const t = String(h || "").toLowerCase();
      if (!t || /все|all/.test(t) || !cat) return true;
      return t.split(",").some(label => {
        if (!label.trim().startsWith(cat.slice(0, 7))) return false;
        const min = label.match(/SPC\s*(\d+)\+/i);
        return !min || Number(hullItem?.system.hull?.spaceMax) >= Number(min[1]);
      });
    };
    const WT = { macrobattery: "Макробатарея", lance: "Лэнс", nova: "Нова", torpedo: "Торпеды", bay: "Ангар" };
    const rows = idx.filter(e => e.system?.kind === kind).map(e => {
      const s = e.system || {}, w = s.weapon || {};
      return {
        id: e._id, name: e.name, title: s.voidName || "", page: s.voidPage, fit: fits(s.hulls), p: s.power ?? 0, spc: s.space ?? 0, sp: s.sp ?? 0, hulls: s.hulls || "",
        meta: kind === "weapon"
          ? `${WT[w.wType] || ""} · S${w.strength ?? 0} · ${w.damage || "—"} · ${w.range ?? 0} ПЕ`
          : (kind === "hull" ? (SHIPTYPE_CATEGORY[s.hull?.shipType] || "") : "")
      };
    }).sort((a, b) => (b.fit - a.fit) || a.name.localeCompare(b.name, "ru"));
    const draw = () => {
      const f = (q?.value || "").trim().toLowerCase();
      const show = rows.filter(r => !f || [r.name, r.title].some(label => label.toLowerCase().replaceAll("ё", "е").includes(f.replaceAll("ё", "е")))).slice(0, 80);
      list.innerHTML = show.map(r => `<div class="yd-cand ${r.fit ? "" : "nofit"}" data-tooltip="${esc([r.title, r.page && "с. " + r.page, r.hulls && "Корпуса: " + r.hulls].filter(Boolean).join(" · "))}">
          <span class="yd-cand-n"><b>${esc(r.name)}</b>${r.meta ? `<small>${esc(r.meta)}</small>` : ""}</span>
          <span class="yd-cand-s"><i data-tooltip="Энергия">${r.p}</i><i data-tooltip="Пространство">${r.spc}</i><i data-tooltip="Очки корабля">${r.sp}</i></span>
          <button type="button" data-yd-install="${r.id}" data-tooltip="${replaceId ? "Поставить вместо текущего" : "Установить на корабль"}"><i class="fa-solid fa-plus"></i></button></div>`).join("")
        || `<div class="yd-none">Подходящих узлов нет.</div>`;
      list.querySelectorAll("[data-yd-install]").forEach(b => b.addEventListener("click", async () => {
        if (!this.isEditable || this._ydInstalling || b.disabled) return;
        this._ydInstalling = true;
        b.disabled = true;
        try {
          const doc = await pack.getDocument(b.dataset.ydInstall); if (!doc) return;
          const data = doc.toObject();
          delete data._id;
          delete data.folder;
          delete data.sort;
          const old = replaceId ? this.actor.items.get(replaceId) : (kind === "hull" ? this.actor.items.find(i => i.type === "component" && i.system.kind === "hull") : null);
          if (kind === "weapon") data.system.weapon = { ...(data.system.weapon || {}), arc: arc || old?.system?.weapon?.arc || "" };
          if (old?.system.voidBuiltIn) return ui.notifications.warn("Этот узел встроен в корпус.");
          const nodes = retainedNodes(this.actor,old);
          const [it] = await this.actor.createEmbeddedDocuments("Item", await hullWithBuiltIns(data));
          if (old) await uninstall(this.actor,old,nodes);
          // При установке/замене корпуса синхронизируем класс корабля (shipType) и инициализируем Прочность при первом корпусе.
          if (kind === "hull") {
            const hullPatch = {};
            const resolvedType = resolveHullShipType(data, this.actor.system?.shipType || "");
            if (resolvedType && resolvedType !== this.actor.system?.shipType) {
              hullPatch["system.shipType"] = resolvedType;
            }
            if (!old || (Number(this.actor.system?.hullIntegrity?.value) || 0) <= 0) {
              const hiMax = Number(data.system?.hull?.hullIntegrity) || 0;
              if (hiMax > 0) hullPatch["system.hullIntegrity.value"] = hiMax;
            }
            if (Object.keys(hullPatch).length) await this.actor.update(hullPatch);
          }
          this._bpSel = it ? { t: "node", id: it.id } : null;
          this.render(false);
        } finally {
          this._ydInstalling = false;
          b.disabled = false;
        }
      }));
    };
    box._ydCandAc?.abort();
    const ac = new AbortController();
    box._ydCandAc = ac;
    q?.addEventListener("input", draw, { signal: ac.signal });
    q?.addEventListener("change", ev => ev.stopPropagation(), { signal: ac.signal });
    draw();
  }
};

/** Просмотровые слушатели верфи (доступны и наблюдателям). */
export function bindShipyardPublicListeners(sheet, html) {
  const idOf = (ev) => ev.currentTarget.closest("[data-item-id]")?.dataset.itemId;
  sheet._wireShipyard(html);

  // Мостик: неисправный узел → верфь с выбранным узлом.
  html.find("[data-yd-goto]").on("click", ev => {
    ev.preventDefault();
    sheet._bpSel = { t: "node", id: ev.currentTarget.dataset.ydGoto };
    sheet.activateLegacyTab?.("components");
    sheet.render(false);
  });

  // Левый клик по названию — открыть лист узла / груза / торпеды.
  html.find(".ship-comp-open, .ship-cargo-open, .ship-torpedo-open").click(ev => sheet.actor.items.get(idOf(ev))?.sheet.render(true));

  // Открыть базовый актёр корабля из баннера непривязанного токена.
  html.find(".ship-open-base-actor").on("click", ev => {
    ev.preventDefault();
    const baseActor = game.actors?.get?.(sheet.actor.id);
    if (baseActor) baseActor.sheet?.render(true);
  });
}

/** Редактируемые слушатели верфи, библиотеки узлов и контекстного меню строк. */
export function bindShipyardListeners(sheet, html) {
  // Первичная настройка: сначала выбирается только корпус.
  html.find(".ship-hull-start").on("click", async ev => {
    ev.preventDefault();
    await openLibraryBrowser(sheet.actor, {
      title: "Новый корабль — Выбор корпуса",
      packs: ["warhammer-dbc.ship-components"],
      onPick: doc => addToShip(sheet.actor,doc),
      filter: doc => doc.type === "component" && doc.system.kind === "hull",
      groupBy: doc => doc.folder?.name || "Корпуса",
      custom: { label: "Создать свой корпус", data: { name: "Новый корпус", type: "component", system: { kind: "hull" } } },
      empty: "В библиотеке нет доступных корпусов."
    });
  });

  // Библиотека корпусов, обязательных систем, орудий и улучшений.
  html.find(".ship-library-component").click(async () => {
    await openLibraryBrowser(sheet.actor, {
      title: "Библиотека — Узлы корабля",
      packs: ["warhammer-dbc.ship-components"],
      onPick: doc => addToShip(sheet.actor,doc),
      filter: doc => doc.type === "component",
      groupBy: doc => KIND_LABELS[doc.system.kind] || doc.folder?.name || "Прочие узлы",
      custom: { label: "Создать свой", data: { name: "Новый узел", type: "component", system: { kind: "supplemental" } } }
    });
  });

  // Создать новый узел прямо на корабле.
  html.find(".ship-create-component").click(async () => {
    const [it] = await sheet.actor.createEmbeddedDocuments("Item", [
      { name: "Новый узел", type: "component", system: { kind: "supplemental" } }
    ]);
    it?.sheet.render(true);
  });

  // Связать непривязанный токен корабля (и его прототип) с базовым актёром мира.
  html.find(".ship-link-token").on("click", async ev => {
    ev.preventDefault();
    if (!game.user?.isGM) return;
    const tok = sheet.actor.token;
    const baseActor = game.actors?.get?.(sheet.actor.id);
    if (!tok || !baseActor) return;
    const ok = await foundry.applications.api.DialogV2.confirm({
      window: { title: `Связать токен «${baseActor.name}»` },
      classes: ["warhammer-dbc", "wh-holo"],
      rejectClose: false,
      content: `<p>Связать этот токен и прототип корабля <b>${esc(baseActor.name)}</b> с основным актёром в списке «Актёры»?</p>
        <p style="opacity:.85;font-size:12px">После привязки узлы, дуги орудий, груз и экипаж будут едиными на всех сценах. Локальные правки только этой копии токена (если были) заменятся данными основного корабля.</p>`
    });
    if (!ok) return;
    await baseActor.update({ "prototypeToken.actorLink": true });
    await tok.update({ actorLink: true });
    sheet.close();
    baseActor.sheet?.render(true);
    ui.notifications?.info(`Корабль «${baseActor.name}» связан с основным актёром (прототип и токен на сцене).`);
  });

  // Назначение позиции орудия (Оснащённость).
  html.find(".ship-arc-select").on("change", ev => {
    ev.stopPropagation();
    const id = ev.currentTarget.dataset.itemId;
    if (id) sheet.actor.items.get(id)?.update({ "system.weapon.arc": ev.currentTarget.value });
  });

  // Правый клик по строке узла/груза/склада/торпеды — контекстное меню (Редактировать / Удалить).
  html.find(".ship-comp-row, .cargo-row, .stash-row, .torpedo-row").on("contextmenu", ev => {
    ev.preventDefault(); ev.stopPropagation();
    const id   = ev.currentTarget.dataset.itemId;
    const item = sheet.actor.items.get(id);
    if (!item) return;
    const ctx = openContextMenu({
      html: `<div class="wh-context-menu">
        <div class="wh-ctx-item wh-ctx-edit">Редактировать</div>
        <div class="wh-ctx-item wh-ctx-delete">Удалить</div>
      </div>`,
      x: ev.clientX,
      y: ev.clientY,
      delay: 50
    });
    if (!ctx) return;
    ctx.menu.querySelector(".wh-ctx-edit")?.addEventListener("click", ev2 => {
      ev2.stopPropagation(); ctx.close();
      item.sheet.render(true);
    });
    ctx.menu.querySelector(".wh-ctx-delete")?.addEventListener("click", ev2 => {
      ev2.stopPropagation(); ctx.close();
      void uninstall(sheet.actor,item,retainedNodes(sheet.actor,item));
    });
  });
}
