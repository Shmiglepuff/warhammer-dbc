// module/sheets/ship/shipyard.mjs — «Верфь» (установка/замена/снятие узлов), склад узлов в трюме и библиотека.
import { shipHullCategory, resolveHullShipType, SHIPTYPE_CATEGORY } from "../../constants/ship-tokens.mjs";
import {
  SHIP_WEAPON_ARCS,
  WC_ORDER,
  isShipComponentInstalled,
  parseWeaponCapacity,
  parseWeaponLocationArcs,
  pickDefaultWeaponArc
} from "../../constants/ship.mjs";
const openLibraryBrowser = (...args) => import("../../apps/library-browser.mjs").then(m => m.openLibraryBrowser(...args));
import { hullWithBuiltIns } from "../../helpers/void-builtins.mjs";
import { esc } from "../../helpers/html.mjs";
import { KIND_LABELS, isNodeDown } from "./constants.mjs";
import { ESSENTIAL } from "../ship-blueprint.mjs";
import { openContextMenu } from "../v2/dom-compat.mjs";
import { executeCompartmentDamageControl } from "./damage-control.mjs";

const WT_SHORT = Object.freeze({
  macrobattery: "Макробатарея",
  lance: "Лэнс",
  nova: "Нова",
  torpedo: "Торпеды",
  bay: "Ангар"
});

function retainedNodes(actor, hull) {
  const id = hull?.system?.kind === "hull" && hull.system.voidId;
  return id ? actor.items.filter(i => i.system?.voidBuiltIn === id).map(i => i.id) : [];
}

async function uninstall(actor, item, nodes) {
  if (item.system?.voidBuiltIn) return ui.notifications.warn("Этот узел встроен в корпус.");
  if (nodes.length) return actor.deleteEmbeddedDocuments("Item", [item.id, ...nodes]);
  return item.delete();
}

async function moveToHold(actor, item) {
  if (item.system?.voidBuiltIn) return ui.notifications.warn("Этот узел встроен в корпус.");
  const nodes = retainedNodes(actor, item);
  if (nodes.length) await actor.deleteEmbeddedDocuments("Item", nodes);
  const patch = { "system.stored": true };
  if (item.system?.kind === "weapon") patch["system.weapon.arc"] = "";
  await item.update(patch);
  ui.notifications?.info(`Узел «${item.name}» убран в трюм корабля.`);
}

async function addToShip(actor, doc, { stored = true } = {}) {
  const data = doc.toObject();
  delete data._id;
  delete data.folder;
  delete data.sort;
  if (stored) {
    data.system = { ...(data.system || {}), stored: true };
    if (data.system.kind === "weapon") {
      data.system.weapon = { ...(data.system.weapon || {}), arc: "" };
    }
    await actor.createEmbeddedDocuments("Item", [data]);
    ui.notifications?.info(`Узел «${doc.name}» добавлен в трюм корабля. Установите его на вкладке «Узлы».`);
    return;
  }
  if (data.system.kind === "hull" && actor.items.some(i => isShipComponentInstalled(i) && i.system.kind === "hull")) {
    return ui.notifications.warn("На корабле уже есть корпус. Для замены положите новый корпус в трюм и используйте верфь.");
  }
  data.system = { ...(data.system || {}), stored: false };
  if (data.system.kind === "weapon" && !data.system.weapon?.arc) {
    const autoArc = pickDefaultWeaponArc(actor, data);
    if (autoArc) data.system.weapon = { ...(data.system.weapon || {}), arc: autoArc };
  }
  await actor.createEmbeddedDocuments("Item", await hullWithBuiltIns(data));
  if (data.system.kind === "hull") {
    const patch = {};
    const resolvedType = resolveHullShipType(data, actor.system?.shipType || "");
    if (resolvedType) patch["system.shipType"] = resolvedType;
    if (data.system.hull?.hullIntegrity > 0) patch["system.hullIntegrity.value"] = data.system.hull.hullIntegrity;
    if (Object.keys(patch).length) await actor.update(patch);
  }
  ui.notifications?.info("На корабль установлен узел «" + doc.name + "».");
}

/**
 * Собирает ТОЛЬКО имеющиеся на корабле (в трюме или без позиции) подходящие узлы
 * для установки в пустое гнездо или замены на Верфи.
 */
export function collectShipyardCandidates(actor, { kind = "supplemental", arc = "", replaceId = "" } = {}) {
  const items = Array.isArray(actor?.items) ? actor.items : [...(actor?.items?.values?.() ?? actor?.items ?? [])];
  const hullItem = items.find(i => isShipComponentInstalled(i) && i.system?.kind === "hull") || null;
  const hullName = hullItem?.name || "";
  const cat = String(shipHullCategory(hullName, actor?.system?.shipType || "", hullItem) || "").toLowerCase();

  const fitsHull = (h) => {
    const t = String(h || "").toLowerCase();
    if (!t || /все|all/.test(t) || !cat) return true;
    return t.split(",").some(label => {
      if (!label.trim().startsWith(cat.slice(0, 7))) return false;
      const min = label.match(/SPC\s*(\d+)\+/i);
      return !min || Number(hullItem?.system?.hull?.spaceMax) >= Number(min[1]);
    });
  };

  const rows = [];
  for (const it of items) {
    if (it?.type !== "component") continue;
    const id = it.id ?? it._id;
    if (replaceId && id === replaceId) continue;
    const s = it.system || {};
    const isStored = Boolean(s.stored);
    const w = s.weapon || {};
    let include = false;
    let sourceLabel = "в трюме";
    let arcWarn = "";

    if (kind === "weapon") {
      if (s.kind !== "weapon") continue;
      if (arc && w.wType === "bay") continue;
      if (isStored) {
        include = true;
        sourceLabel = "в трюме";
      } else if (w.wType !== "bay" && !WC_ORDER.includes(w.arc)) {
        include = true;
        sourceLabel = "без позиции";
      }
      if (include && arc) {
        const allowed = parseWeaponLocationArcs(s);
        if (allowed.length && !allowed.includes(arc)) {
          arcWarn = allowed.map(k => SHIP_WEAPON_ARCS[k] || k).join(", ");
        }
      }
    } else if (kind === "supplemental") {
      if (isStored && ["supplemental", "other", "history"].includes(s.kind)) {
        include = true;
      }
    } else if (isStored && s.kind === kind) {
      include = true;
    }

    if (!include) continue;
    const hullOk = kind === "hull" ? true : fitsHull(s.hulls);
    const fit = hullOk && !arcWarn;
    rows.push({
      id,
      name: it.name || "",
      title: s.voidName || "",
      page: s.voidPage || 0,
      fit,
      isStored,
      sourceLabel,
      arcWarn,
      p: s.kind === "hull" ? (s.hull?.powerGen ?? 0) : (s.power ?? 0),
      spc: s.kind === "hull" ? (s.hull?.spaceMax ?? 0) : (s.space ?? 0),
      sp: s.sp ?? 0,
      hulls: s.hulls || "",
      meta: kind === "weapon"
        ? `${WT_SHORT[w.wType] || ""} · S${w.strength ?? 0} · ${w.wType === "torpedo" ? "боеголовка" : (w.damage || "—")} · ${w.range ?? 0} ПЕ`
        : (kind === "hull" ? (SHIPTYPE_CATEGORY[s.hull?.shipType] || "") : (KIND_LABELS[s.kind] || ""))
    });
  }

  return rows.sort((a, b) => (Number(b.fit) - Number(a.fit)) || (Number(a.isStored) - Number(b.isStored)) || a.name.localeCompare(b.name, "ru"));
}

async function installExistingComponent(actor, chosen, { kind, arc = "", old = null } = {}) {
  if (!chosen || chosen.type !== "component") return null;
  if (old?.system?.voidBuiltIn) {
    ui.notifications?.warn("Этот узел встроен в корпус.");
    return null;
  }
  const targetKind = kind || chosen.system?.kind || "supplemental";
  if (old && old.id !== chosen.id) {
    const oldNodes = retainedNodes(actor, old);
    if (oldNodes.length) await actor.deleteEmbeddedDocuments("Item", oldNodes);
    const oldPatch = { "system.stored": true };
    if (old.system?.kind === "weapon") oldPatch["system.weapon.arc"] = "";
    await old.update(oldPatch);
  }
  const patch = { "system.stored": false };
  if (targetKind === "weapon") {
    patch["system.weapon.arc"] = arc || old?.system?.weapon?.arc || chosen.system?.weapon?.arc || "";
  }
  await chosen.update(patch);

  if (targetKind === "hull") {
    const hullData = chosen.toObject();
    const withBuiltIns = await hullWithBuiltIns(hullData);
    const builtIns = withBuiltIns.slice(1);
    if (builtIns.length && chosen.system?.voidId) {
      const hasBuiltIns = actor.items.some(i => i.system?.voidBuiltIn === chosen.system.voidId);
      if (!hasBuiltIns) await actor.createEmbeddedDocuments("Item", builtIns);
    }
    const hullPatch = {};
    const resolvedType = resolveHullShipType(chosen, actor.system?.shipType || "");
    if (resolvedType && resolvedType !== actor.system?.shipType) {
      hullPatch["system.shipType"] = resolvedType;
    }
    if (!old || (Number(actor.system?.hullIntegrity?.value) || 0) <= 0) {
      const hiMax = Number(chosen.system?.hull?.hullIntegrity) || 0;
      if (hiMax > 0) hullPatch["system.hullIntegrity.value"] = hiMax;
    }
    if (Object.keys(hullPatch).length) await actor.update(hullPatch);
  }
  return chosen;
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
        const choice = await foundry.applications.api.DialogV2.wait({
          window: { title: "Снять узел" },
          classes: ["warhammer-dbc", "wh-holo"],
          rejectClose: false,
          content: `<p>Снять <b>${esc(it.name)}</b> с корабля?</p><p style="opacity:.82;font-size:12px">Можно убрать узел в <b>Трюм</b> (чтобы потом снова установить на верфи или продать) либо удалить навсегда.</p>`,
          buttons: [
            { action: "store", label: "Убрать в трюм", icon: "fa-solid fa-boxes-stacked", default: true },
            { action: "delete", label: "Удалить навсегда", icon: "fa-solid fa-trash" },
            { action: "cancel", label: "Отмена" }
          ]
        });
        if (choice === "store") {
          this._bpSel = null;
          await moveToHold(this.actor, it);
        } else if (choice === "delete") {
          this._bpSel = null;
          await uninstall(this.actor, it, retainedNodes(this.actor, it));
        }
      }
    }));
    const cands = root.querySelector(".yd-cands");
    if (cands && !cands.hidden) this._bpFillCandidates(cands);
  },

  /** Подбор ТОЛЬКО имеющихся на корабле (без позиции / в трюме) узлов для пустого гнезда или замены. */
  async _bpFillCandidates(box) {
    const kind = box.dataset.kind || "supplemental", arc = box.dataset.arc || "", replaceId = box.dataset.replace || "";
    const list = box.querySelector(".yd-cand-list"), q = box.querySelector(".yd-cand-q");
    const rows = collectShipyardCandidates(this.actor, { kind, arc, replaceId });
    const kindLbl = KIND_LABELS[kind] || kind;

    const draw = () => {
      const f = (q?.value || "").trim().toLowerCase();
      const show = rows.filter(r => !f || [r.name, r.title, r.sourceLabel].some(label => label.toLowerCase().replaceAll("ё", "е").includes(f.replaceAll("ё", "е"))));
      if (!rows.length) {
        list.innerHTML = `<div class="yd-none yd-empty-hold">
          <span>На борту и в трюме нет узлов типа «${esc(kindLbl)}».</span>
          <small>Добавьте новый узел во вкладке «Трюм» или перетащите его на лист корабля.</small>
          <button type="button" class="yd-open-cargo shx-hbtn"><i class="fa-solid fa-boxes-stacked"></i>Перейти в Трюм</button>
        </div>`;
        list.querySelector(".yd-open-cargo")?.addEventListener("click", ev => {
          ev.preventDefault();
          this.activateLegacyTab?.("cargo");
        });
        return;
      }
      list.innerHTML = show.map(r => {
        const tip = [
          r.title,
          r.page && "с. " + r.page,
          r.hulls && "Корпуса: " + r.hulls,
          r.arcWarn && "Требуемая дуга: " + r.arcWarn
        ].filter(Boolean).join(" · ");
        return `<div class="yd-cand ${r.fit ? "" : "nofit"}" data-tooltip="${esc(tip)}">
          <span class="yd-cand-n"><b>${esc(r.name)}</b><small><em class="yd-cand-src ${r.isStored ? "in-hold" : "loose"}">${esc(r.sourceLabel)}</em>${r.meta ? ` · ${esc(r.meta)}` : ""}</small></span>
          <span class="yd-cand-s"><i data-tooltip="Энергия">${r.p}</i><i data-tooltip="Пространство">${r.spc}</i><i data-tooltip="Очки корабля">${r.sp}</i></span>
          <button type="button" data-yd-install="${r.id}" data-tooltip="${replaceId ? "Поставить вместо текущего (текущий уйдёт в трюм)" : "Установить в гнездо"}"><i class="fa-solid fa-plus"></i></button></div>`;
      }).join("") || `<div class="yd-none">По запросу ничего не найдено среди узлов на борту.</div>`;

      list.querySelectorAll("[data-yd-install]").forEach(b => b.addEventListener("click", async () => {
        if (!this.isEditable || this._ydInstalling || b.disabled) return;
        this._ydInstalling = true;
        b.disabled = true;
        try {
          const chosen = this.actor.items.get(b.dataset.ydInstall);
          if (!chosen) return;
          const old = replaceId
            ? this.actor.items.get(replaceId)
            : (kind === "hull" ? this.actor.items.find(i => isShipComponentInstalled(i) && i.system.kind === "hull") : null);
          const installed = await installExistingComponent(this.actor, chosen, { kind, arc, old });
          if (installed) {
            this._bpSel = { t: "node", id: installed.id };
            this.render(false);
          }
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

  // Переходы между «Узлами» (Верфь) и «Трюмом» (запасные узлы).
  html.find(".ship-goto-cargo-comps").on("click", ev => {
    ev.preventDefault();
    sheet.activateLegacyTab?.("cargo");
  });
  html.find(".ship-goto-shipyard").on("click", ev => {
    ev.preventDefault();
    sheet.activateLegacyTab?.("components");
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

/** Редактируемые слушатели верфи, склада узлов в трюме и контекстного меню строк. */
export function bindShipyardListeners(sheet, html) {
  const idOf = (ev) => ev.currentTarget.closest("[data-item-id]")?.dataset.itemId;

  // Первичная настройка пустого корабля: сначала выбирается только корпус.
  html.find(".ship-hull-start").on("click", async ev => {
    ev.preventDefault();
    await openLibraryBrowser(sheet.actor, {
      title: "Новый корабль — Выбор корпуса",
      packs: ["warhammer-dbc.ship-components"],
      onPick: doc => addToShip(sheet.actor, doc, { stored: false }),
      filter: doc => doc.type === "component" && doc.system.kind === "hull",
      groupBy: doc => doc.folder?.name || "Корпуса",
      custom: { label: "Создать свой корпус", data: { name: "Новый корпус", type: "component", system: { kind: "hull", stored: false } } },
      empty: "В библиотеке нет доступных корпусов."
    });
  });

  // Библиотека корпусов, обязательных систем, орудий и улучшений (добавляет в Трюм корабля).
  html.find(".ship-library-component").click(async () => {
    await openLibraryBrowser(sheet.actor, {
      title: "Библиотека — Добавить узел в трюм",
      packs: ["warhammer-dbc.ship-components"],
      onPick: doc => addToShip(sheet.actor, doc, { stored: true }),
      filter: doc => doc.type === "component",
      groupBy: doc => KIND_LABELS[doc.system.kind] || doc.folder?.name || "Прочие узлы",
      custom: { label: "Создать свой (в трюм)", data: { name: "Новый узел", type: "component", system: { kind: "supplemental", stored: true } } }
    });
  });

  // Создать новый узел сразу в трюме корабля.
  html.find(".ship-create-component").click(async () => {
    const [it] = await sheet.actor.createEmbeddedDocuments("Item", [
      { name: "Новый узел", type: "component", system: { kind: "supplemental", stored: true } }
    ]);
    it?.sheet.render(true);
  });

  // Установить запасной узел из трюма на корабль (или открыть верфь с нужным гнездом).
  html.find(".stored-comp-install").on("click", async ev => {
    ev.preventDefault();
    ev.stopPropagation();
    const item = sheet.actor.items.get(idOf(ev));
    if (!item || item.type !== "component") return;
    const kind = item.system?.kind || "supplemental";

    if (kind === "weapon" && item.system?.weapon?.wType !== "bay") {
      const autoArc = pickDefaultWeaponArc(sheet.actor, item);
      if (autoArc) {
        await installExistingComponent(sheet.actor, item, { kind: "weapon", arc: autoArc });
        sheet._bpSel = { t: "node", id: item.id };
        sheet.activateLegacyTab?.("components");
        sheet.render(false);
        ui.notifications?.info(`Орудие «${item.name}» установлено на дугу «${SHIP_WEAPON_ARCS[autoArc] || autoArc}».`);
        return;
      }
      // Несколько свободных дуг или слоты заняты — открываем Верфь на ближайшей подходящей дуге.
      const hull = sheet.actor.items.find(i => isShipComponentInstalled(i) && i.system?.kind === "hull");
      const cap = parseWeaponCapacity(hull?.system?.hull?.weaponCapacity || "");
      const allowed = parseWeaponLocationArcs(item.system);
      const targetArc = allowed.find(k => (cap[k] || 0) > 0) || WC_ORDER.find(k => (cap[k] || 0) > 0) || "";
      sheet._bpSel = targetArc ? { t: "slot", kind: "weapon", arc: targetArc } : null;
      sheet.activateLegacyTab?.("components");
      sheet.render(false);
      return;
    }

    if (kind === "hull") {
      const curHull = sheet.actor.items.find(i => isShipComponentInstalled(i) && i.system?.kind === "hull");
      if (!curHull) {
        await installExistingComponent(sheet.actor, item, { kind: "hull" });
        sheet._bpSel = { t: "node", id: item.id };
        sheet.activateLegacyTab?.("components");
        sheet.render(false);
        return;
      }
      sheet._bpSel = { t: "node", id: curHull.id };
      sheet.activateLegacyTab?.("components");
      sheet.render(false);
      ui.notifications?.info("На корабле уже стоит корпус — нажмите «Заменить» в инспекторе, чтобы поставить корпус из трюма.");
      return;
    }

    if (ESSENTIAL.includes(kind)) {
      const existing = sheet.actor.items.find(i => isShipComponentInstalled(i) && i.system?.kind === kind);
      if (existing) {
        sheet._bpSel = { t: "node", id: existing.id };
        sheet.activateLegacyTab?.("components");
        sheet.render(false);
        ui.notifications?.info(`Гнездо «${KIND_LABELS[kind] || kind}» занято — нажмите «Заменить», чтобы поменять на узел из трюма.`);
        return;
      }
    }

    await installExistingComponent(sheet.actor, item, { kind });
    sheet._bpSel = { t: "node", id: item.id };
    sheet.activateLegacyTab?.("components");
    sheet.render(false);
    ui.notifications?.info(`Узел «${item.name}» установлен на корабль.`);
  });

  // Удалить запасной узел из трюма навсегда.
  html.find(".stored-comp-delete").on("click", async ev => {
    ev.preventDefault();
    ev.stopPropagation();
    const item = sheet.actor.items.get(idOf(ev));
    if (!item) return;
    const ok = await foundry.applications.api.DialogV2.confirm({
      window: { title: "Удалить узел из трюма" },
      classes: ["warhammer-dbc", "wh-holo"],
      rejectClose: false,
      content: `<p>Удалить запасной узел <b>${esc(item.name)}</b> из трюма корабля?</p>`
    });
    if (ok) await item.delete();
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
  html.find(".ship-comp-row, .stored-comp-row, .cargo-row, .stash-row, .torpedo-row").on("contextmenu", ev => {
    ev.preventDefault(); ev.stopPropagation();
    const id   = ev.currentTarget.dataset.itemId;
    const item = sheet.actor.items.get(id);
    if (!item) return;
    const isInstalledComp = item.type === "component" && !item.system?.stored && !item.system?.voidBuiltIn;
    const ctx = openContextMenu({
      html: `<div class="wh-context-menu">
        <div class="wh-ctx-item wh-ctx-edit">Редактировать</div>
        ${isInstalledComp ? `<div class="wh-ctx-item wh-ctx-store">Убрать в трюм</div>` : ""}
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
    ctx.menu.querySelector(".wh-ctx-store")?.addEventListener("click", ev2 => {
      ev2.stopPropagation(); ctx.close();
      void moveToHold(sheet.actor, item);
    });
    ctx.menu.querySelector(".wh-ctx-delete")?.addEventListener("click", ev2 => {
      ev2.stopPropagation(); ctx.close();
      void uninstall(sheet.actor, item, retainedNodes(sheet.actor, item));
    });
  });
}
