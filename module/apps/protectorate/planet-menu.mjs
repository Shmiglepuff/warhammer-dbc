// module/apps/protectorate/planet-menu.mjs
// Контекстное меню планеты Протектората (экстракциумы, улучшения, десятина, столица) и диалог постройки.

import {
  RESOURCE_TYPES, RESOURCE_ICONS, improvementPool, makeImprovement,
  improvementFlow, improvementEffects, IMP_CATEGORIES
} from "../../constants/star-system.mjs";
import { esc } from "../../helpers/html.mjs";
import { WhDialog } from "../../helpers/dialog.mjs";
import { openEditImprovementDialog, openTitheDialog, openBuildImprovementDialog as openStrategicBuildDialog } from "./dialogs.mjs";
import { extractiumList } from "./state.mjs";
import { getProtectorateState, invalidateProtectorateCache } from "./store.mjs";
import { enqueueBuild } from "./actions.mjs";

const RAW_KEYS = Object.entries(RESOURCE_TYPES).filter(([, d]) => d.cat === "raw").map(([k]) => k);

let _closePlanetMenu = null;

function fmtResFlow(obj) {
  return Object.entries(obj || {}).filter(([, v]) => Number(v))
    .map(([k, v]) => `${RESOURCE_TYPES[k]?.label || k} ${v > 0 ? "+" : ""}${v}`).join(", ");
}

function fmtFxSummary(imp) {
  const fx = improvementEffects(imp);
  return [
    fx.def ? `Оборона +${fx.def}` : "",
    fx.order ? `Порядок ${fx.order > 0 ? "+" : ""}${fx.order}` : "",
    fx.orderDrift ? `Дрейф ${fx.orderDrift > 0 ? "+" : ""}${fx.orderDrift}/ц.` : "",
    fx.pf ? `ФП +${fx.pf}` : "",
    fx.shipyard ? "Верфь" : "",
    fx.scrutiny ? `Ордосы +${fx.scrutiny}` : ""
  ].filter(Boolean).join(" · ");
}

function impTooltip(imp, cat) {
  const lines = [`<b>${esc(imp.name)}</b>${cat ? ` — <i>${esc(cat.label)}</i>` : ""}`];
  if (imp.desc) lines.push(esc(imp.desc));
  const { gives, spends } = improvementFlow(imp);
  const g = fmtResFlow(gives), s = fmtResFlow(spends), fx = fmtFxSummary(imp);
  if (g) lines.push(`<span style="color:var(--wh-ok);">Даёт: ${esc(g)}</span>`);
  if (s) lines.push(`<span style="color:var(--wh-fail);">Тратит: ${esc(s)}</span>`);
  if (fx) lines.push(`<span style="color:var(--cs-rim-hi, #e8ca82);">Эффекты: ${esc(fx)}</span>`);
  return lines.join("<br>");
}

function impPlainSummary(p) {
  const { gives, spends } = improvementFlow({ res: p.r, cat: p.c });
  const g = fmtResFlow(gives), s = fmtResFlow(spends), fx = fmtFxSummary(p);
  return [g ? `Даёт: ${g}` : "", s ? `Тратит: ${s}` : "", fx ? `Эффекты: ${fx}` : ""].filter(Boolean).join("  ·  ");
}

function impPoolKey(s) {
  const a = s?.allegiance;
  if (a === "xenos") return "xenos";
  if (a === "humans") return "humans";
  return a || "imperium";
}

/** Закрывает открытое контекстное меню планеты, если оно активно. */
export function closePlanetContextMenu() {
  _closePlanetMenu?.();
  if (typeof document !== "undefined") {
    document.querySelectorAll(".wh-extr-menu").forEach(m => m.remove());
  }
}

/** Контекстное меню планеты: Экстракциумы · Улучшения · Построить · Десятина · Столица. */
export function openPlanetContextMenu(ev, actorId, itemId, onRefresh = null) {
  const actor = game.actors.get(actorId);
  const item = actor?.items.get(itemId);
  if (!item) return;
  const isGM = !!game.user?.isGM;
  if (!isGM && !actor.isOwner) return;

  const doRefresh = () => {
    invalidateProtectorateCache();
    if (typeof onRefresh === "function") onRefresh();
  };
  const base = item.system.resources || {};
  const inst = extractiumList(item.system.extractiums);
  const avail = RAW_KEYS.filter(k => (Number(base[k]) || 0) > 0);

  closePlanetContextMenu();

  const menu = document.createElement("div");
  menu.className = "wh-extr-menu sx-menu";
  menu.style.cssText = `position:fixed;top:${Number(ev?.clientY) || 0}px;left:${Number(ev?.clientX) || 0}px;z-index:10001;`;
  menu.innerHTML = `<div class="wh-extr-head">${esc(item.name)}</div>`;

  let timer = null;
  const cleanup = () => {
    if (timer) { clearTimeout(timer); timer = null; }
    menu.remove();
    document.removeEventListener("click", cleanup);
    document.removeEventListener("contextmenu", cleanup);
    if (_closePlanetMenu === cleanup) _closePlanetMenu = null;
  };
  _closePlanetMenu = cleanup;

  if (isGM && avail.length) {
    const sec = document.createElement("div");
    sec.className = "wh-extr-sub";
    sec.textContent = "ЭКСТРАКЦИУМЫ";
    menu.appendChild(sec);
    for (const k of avail) {
      const on = inst.includes(k);
      const v = Number(base[k]) || 0;
      const it = document.createElement("div");
      it.className = "wh-extr-item" + (on ? " on" : "");
      it.innerHTML = `<img src="${esc(RESOURCE_ICONS[k] || "")}"/><span>${esc(RESOURCE_TYPES[k]?.label || k)} (${v})</span><b>${on ? "✓ снять" : "+ ставить"}</b>`;
      it.addEventListener("click", async () => {
        cleanup();
        try {
          if (on) {
            await item.update({ "system.extractiums": inst.filter(x => x !== k) });
          } else {
            const st = getProtectorateState();
            await enqueueBuild(actor, item, {
              kind: "extractium",
              label: `Экстракциум: ${RESOURCE_TYPES[k]?.label || k}`,
              cat: "extractium",
              payload: { resourceKey: k }
            }, { instant: !!st.sandboxMode });
          }
          doRefresh();
        } catch (err) {
          console.error("warhammer-dbc | planet-menu extractium toggle:", err);
          ui.notifications?.error?.("Не удалось изменить экстракциум.");
        }
      });
      menu.appendChild(it);
    }
  }

  const rawImps = item.system.improvements || [];
  const imps = isGM ? rawImps : rawImps.filter(im => !im.hidden && (!im.secret || !!item.system.revealed));
  if (imps.length > 0) {
    const impSec = document.createElement("div");
    impSec.className = "wh-extr-sub";
    impSec.textContent = isGM ? `УЛУЧШЕНИЯ · ${imps.length} (✎ · ✕)` : `УЛУЧШЕНИЯ · ${imps.length}`;
    menu.appendChild(impSec);
    const listBox = document.createElement("div");
    listBox.className = "wh-imp-list";
    menu.appendChild(listBox);
    for (const imp of imps) {
      const cat = IMP_CATEGORIES[imp.cat];
      const it = document.createElement("div");
      it.className = "wh-extr-item wh-imp-row";
      it.setAttribute("data-tooltip", impTooltip(imp, cat));
      it.innerHTML = `<span class="wh-imp-name">${cat ? `<img src="${esc(cat.svg)}"/>` : ""}<span class="wh-imp-txt">${esc(imp.name)}</span></span>${isGM ? `<span class="wh-imp-tools"><b class="wh-imp-edit" data-tooltip="Изменить улучшение">✎</b><b class="wh-imp-del" data-tooltip="Удалить" style="color:var(--wh-fail);">✕</b></span>` : ""}`;
      if (isGM) {
        it.querySelector(".wh-imp-edit")?.addEventListener("click", clickEv => {
          clickEv.stopPropagation();
          cleanup();
          openEditImprovementDialog(actor, item, imp, doRefresh);
        });
        it.querySelector(".wh-imp-del")?.addEventListener("click", async clickEv => {
          clickEv.stopPropagation();
          cleanup();
          try {
            await item.update({ "system.improvements": (item.system.improvements || []).filter(x => x.id !== imp.id) });
            doRefresh();
          } catch (err) {
            console.error("warhammer-dbc | planet-menu delete improvement:", err);
            ui.notifications?.error?.("Не удалось удалить улучшение.");
          }
        });
      }
      listBox.appendChild(it);
    }
  }

  if (isGM) {
    const sep = document.createElement("div");
    sep.className = "wh-extr-sub";
    sep.textContent = "ДЕЙСТВИЯ";
    menu.appendChild(sep);

    const build = document.createElement("div");
    build.className = "wh-extr-item";
    build.innerHTML = `<span>🏗 Построить улучшение…</span>`;
    build.addEventListener("click", () => { cleanup(); openStrategicBuildDialog(actor, item, doRefresh); });
    menu.appendChild(build);

    const tithe = document.createElement("div");
    tithe.className = "wh-extr-item";
    tithe.innerHTML = `<span>🏛 Десятина…</span>`;
    tithe.addEventListener("click", () => { cleanup(); openTitheDialog(actor, item, doRefresh); });
    menu.appendChild(tithe);

    const cap = document.createElement("div");
    cap.className = "wh-extr-item";
    cap.innerHTML = `<span>★ Назначить столицей</span>`;
    cap.addEventListener("click", async () => {
      cleanup();
      try {
        await game.settings.set("warhammer-dbc", "protectorateCapital", `${actorId}.${itemId}`);
        doRefresh();
      } catch (err) {
        console.error("warhammer-dbc | planet-menu set capital:", err);
        ui.notifications?.error?.("Не удалось назначить столицу Протектората.");
      }
    });
    menu.appendChild(cap);
  }

  document.body.appendChild(menu);
  timer = setTimeout(() => {
    timer = null;
    document.addEventListener("click", cleanup);
    document.addEventListener("contextmenu", cleanup);
  }, 50);
}

/** Диалог постройки улучшения на планете (из пула фракции/класса или своё). */
export function openBuildImprovementDialog(actor, item, onSave = null) {
  const s = item.system;
  const pool = improvementPool({ worldClass: s.worldClass, key: impPoolKey(s), sp: s.xenosSpecies, bodyType: s.bodyType });
  const have = new Set((s.improvements || []).map(i => i.name));
  const byCat = {};
  pool.forEach((p, i) => { (byCat[p.c || "other"] ??= []).push({ p, i }); });
  const catOrder = [...Object.keys(IMP_CATEGORIES), "other"];
  const grouped = catOrder.filter(c => byCat[c]).map(c => {
    const label = IMP_CATEGORIES[c]?.label || "Прочее";
    const items = byCat[c].map(({ p, i }) =>
      `<option value="${i}" title="${esc(impPlainSummary(p))}">${esc(p.n)}${have.has(p.n) ? " (уже есть)" : ""}</option>`).join("");
    return `<optgroup label="${esc(label)}">${items}</optgroup>`;
  }).join("");
  const opts = `<option value="custom">— Своё (вписать) —</option>` + grouped;
  const catOpts = `<option value="">— без категории —</option>` +
    Object.entries(IMP_CATEGORIES).map(([k, def]) => `<option value="${esc(k)}">${esc(def.label)}</option>`).join("");
  const resRows = Object.entries(RESOURCE_TYPES).map(([k, def]) =>
    `<div class="ss-imp-res-row" data-tooltip="${esc(def.label)}">
      <div class="ss-imp-res-name"><img src="${esc(RESOURCE_ICONS[k] || "")}"/> <span>${esc(def.label)}</span></div>
      <div class="ss-imp-res-inputs">
        <input type="number" class="imp-give" data-res="${esc(k)}" placeholder="+" min="0" data-tooltip="Сколько даёт"/>
        <input type="number" class="imp-spend" data-res="${esc(k)}" placeholder="-" min="0" data-tooltip="Сколько тратит"/>
      </div>
     </div>`).join("");

  new WhDialog({
    title: `Построить улучшение — ${item.name}`,
    content: `<div class="ss-gen">
      <label class="ss-gen-field"><span>Улучшение</span><select id="imp-pick">${opts}</select></label>
      <p class="ss-gen-hint" id="imp-desc"></p>
      <div id="imp-custom" class="ss-imp-custom">
        <label class="ss-gen-field"><span>Название</span><input type="text" id="imp-name" placeholder="Название улучшения"/></label>
        <label class="ss-gen-field"><span>Тип улучшения</span><select id="imp-cat">${catOpts}</select></label>
        <label class="ss-gen-field"><span>Описание</span><input type="text" id="imp-cdesc" placeholder="Кратко"/></label>
        <div class="ss-imp-res-grid">${resRows}</div>
      </div>
    </div>`,
    buttons: {
      ok: {
        icon: '<i class="fas fa-hammer"></i>', label: "Построить",
        callback: async html => {
          const root = html?.[0] ?? html;
          const val = root.querySelector("#imp-pick")?.value;
          const list = foundry.utils.deepClone(item.system.improvements || []);
          if (val === "custom") {
            const name = (root.querySelector("#imp-name")?.value || "").trim() || "Своё улучшение";
            const res = {}, cost = {};
            root.querySelectorAll(".imp-give").forEach(i => { const v = Number(i.value) || 0; if (v) res[i.dataset.res] = v; });
            root.querySelectorAll(".imp-spend").forEach(i => { const v = Number(i.value) || 0; if (v) cost[i.dataset.res] = v; });
            list.push({
              id: foundry.utils.randomID(), name,
              desc: (root.querySelector("#imp-cdesc")?.value || "").trim(),
              cat: root.querySelector("#imp-cat")?.value || "",
              res, cost, hidden: false, secret: false, custom: true
            });
            await item.update({ "system.improvements": list });
            ui.notifications?.info(`«${item.name}»: построено своё улучшение «${name}».`);
          } else {
            const p = pool[Number(val)];
            if (!p) return;
            list.push(makeImprovement(p));
            await item.update({ "system.improvements": list });
            ui.notifications?.info(`«${item.name}»: построено улучшение «${p.n}».`);
          }
          if (typeof onSave === "function") onSave();
        }
      },
      cancel: { label: "Отмена" }
    },
    default: "ok",
    render: html => {
      const root = html?.[0] ?? html;
      const pickEl = root.querySelector("#imp-pick");
      const customEl = root.querySelector("#imp-custom");
      const descEl = root.querySelector("#imp-desc");
      const upd = () => {
        const val = pickEl?.value;
        const custom = val === "custom";
        if (customEl) customEl.style.display = custom ? "" : "none";
        if (!descEl) return;
        if (custom) {
          descEl.textContent = "Впишите название и эффекты: «Даёт» — производство, «Тратит» — содержание.";
        } else {
          const p = pool[Number(val)];
          const plain = p ? impPlainSummary(p) : "";
          descEl.innerHTML = `${esc(p?.d || "")}${plain ? `<br><b>${esc(plain)}</b>` : ""}`;
        }
      };
      pickEl?.addEventListener("change", upd);
      upd();
    }
  }, { width: 480, classes: ["warhammer-dbc", "wh-holo", "wh-sx-dlg"] }).render(true);
}
