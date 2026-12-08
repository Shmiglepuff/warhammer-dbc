// ════════════════════════════════════════════════════════════════════════
//  КАРТОГРАФ СЕКТОРА — интерактивность, делегирование событий и редактор.
// ════════════════════════════════════════════════════════════════════════

import { INHABITANTS, STAR_CLASSES } from "../../constants/star-system.mjs";
import { SHIP_RELATIONS } from "../../constants/ship-tokens.mjs";
import { completeSystem } from "../sector-system.mjs";
import { canCommand, planCourse, executeCourse, orbitShip, surveyRoute, auspexScanBody } from "../sector-fleet.mjs";
import { esc } from "../../helpers/html.mjs";
import {
  NS, W, H, EL_ID, PALETTE, ZONE_KINDS, ROUTE_KINDS,
  CANVAS_PRESETS, MIN_W, MAX_W, MIN_H, MAX_H,
  D, RT, CB, editing, atlas, atlasRaw, rawEnvelope, saveAtlas, rid, findShape,
  atlasSize, fitViewRect, maxZoomW, activeAtlasId, activeAtlasMeta, activeAtlasName,
  setActiveAtlas, createSectorAtlas, deleteSectorAtlas, setPrimarySectorAtlas,
  resizeAtlasData, placeShipExclusive, findAtlasIdForSystem
} from "./state-storage.mjs";
import { bbox, ptsAttr, dist, inPoly, blobPoly, smoothPath } from "./geometry.mjs";
import { assignRegions, fleetRequest, travelEstimate } from "./systems-ctx.mjs";
import {
  ensureProtLoaded, handleProtClick, handleProtChange, handleProtSubmit,
  handleProtContextMenu, handleShipProtDock
} from "./protectorate-tab.mjs";
import { importJournal, worldToSystem, completeAll, clearMap, relaxAtlas, autoPlace } from "./journal-import.mjs";
import {
  svgScale, svgPoint, setView, animateView, centerOn, scheduleMap,
  svFit, applyCam, svZoom, enterSystem, exitSystem, renderLegend, drawDraft
} from "./map-render.mjs";
import { renderInspector } from "./inspector.mjs";

export function select(kind, id) {
  if (kind && (D.sel?.kind !== kind || D.sel?.id !== id)) {
    D.itab[kind === "subsector" || kind === "sector" ? "region" : kind] = "main";
  }
  D.sel = kind ? { kind, id } : null;
  if (!kind || D.editShape?.id !== id) D.editShape = null;
  CB.refresh();
}

async function promptRegion(kind) {
  const regions = game.settings.get(NS, "regions") || [];
  const div = document.createElement("div");
  const color = PALETTE[((atlasRaw()?.subsectors?.length || 0) + 1) % PALETTE.length];
  div.innerHTML = `
    <div class="sx-dlg">
      <label>Название ${kind === "sector" ? "сектора" : kind === "zone" ? "зоны" : "субсектора"}
        <input type="text" name="name" list="sx-dlg-regions" autofocus/>
        ${kind === "subsector" ? `<datalist id="sx-dlg-regions">${regions.map(r => `<option value="${esc(r)}">`).join("")}</datalist>` : ""}
      </label>
      ${kind === "zone" ? `<label>Тип<select name="kind">${Object.entries(ZONE_KINDS).map(([k, d]) => `<option value="${k}">${d.label}</option>`).join("")}</select></label>
        <label class="sx-dlg-check"><input type="checkbox" name="gmOnly" checked/> Скрыть от игроков</label>`
        : kind === "subsector" ? `<label>Цвет<input type="color" name="color" value="${color}"/></label>` : ""}
      ${kind === "subsector" ? `<p class="sx-dlg-hint">Совпадающее имя свяжет контур с существующим регионом систем.</p>` : ""}
    </div>`;
  return foundry.applications.api.DialogV2.prompt({
    classes: ["warhammer-dbc", "wh-sx-dlg"],
    window: { title: kind === "sector" ? "Новый сектор" : kind === "zone" ? "Новая зона" : "Новый субсектор" },
    content: div,
    ok: {
      label: "Создать",
      callback: (_ev, btn) => ({
        name: btn.form.elements.name.value.trim(),
        color: btn.form.elements.color?.value,
        kind: btn.form.elements.kind?.value,
        gmOnly: btn.form.elements.gmOnly?.checked
      })
    },
    rejectClose: false
  }).catch(() => null);
}

async function promptNewSectorAtlas() {
  const div = document.createElement("div");
  div.innerHTML = `
    <div class="sx-dlg">
      <label>Название сектора
        <input type="text" name="name" placeholder="Сектор Каликсида" autofocus/>
      </label>
      <label>Подзаголовок картуша
        <input type="text" name="subtitle" placeholder="Сегментум Обскурус · М41"/>
      </label>
      <label>Размер холста
        <select name="preset">
          ${CANVAS_PRESETS.map(p => `<option value="${p.key}" data-w="${p.w}" data-h="${p.h}">${esc(p.label)} (${p.w} × ${p.h} · ${esc(p.hint)})</option>`).join("")}
          <option value="custom">Свой размер…</option>
        </select>
      </label>
      <div class="sx-size-row">
        <label>Ширина<input type="number" name="width" min="${MIN_W}" max="${MAX_W}" step="100" value="${W}"/></label>
        <label>Высота<input type="number" name="height" min="${MIN_H}" max="${MAX_H}" step="100" value="${H}"/></label>
      </div>
      <label class="sx-dlg-check"><input type="checkbox" name="withContour" checked/> Создать базовый контур сектора</label>
      <label class="sx-dlg-check"><input type="checkbox" name="gmOnly"/> Скрыть сектор от игроков</label>
    </div>`;
  const sel = div.querySelector('select[name="preset"]');
  const wIn = div.querySelector('input[name="width"]');
  const hIn = div.querySelector('input[name="height"]');
  sel?.addEventListener("change", () => {
    const p = CANVAS_PRESETS.find(x => x.key === sel.value);
    if (p) { wIn.value = String(p.w); hIn.value = String(p.h); }
  });
  const syncPreset = () => {
    const p = CANVAS_PRESETS.find(x => x.w === Number(wIn.value) && x.h === Number(hIn.value));
    if (sel) sel.value = p ? p.key : "custom";
  };
  wIn?.addEventListener("input", syncPreset);
  hIn?.addEventListener("input", syncPreset);
  return foundry.applications.api.DialogV2.prompt({
    classes: ["warhammer-dbc", "wh-sx-dlg"],
    window: { title: "Новый сектор в мире" },
    content: div,
    ok: {
      label: "Создать сектор",
      icon: "fa-solid fa-plus",
      callback: (_ev, btn) => ({
        name: btn.form.elements.name.value.trim() || "Новый сектор",
        subtitle: btn.form.elements.subtitle.value.trim(),
        width: Number(btn.form.elements.width.value) || W,
        height: Number(btn.form.elements.height.value) || H,
        withContour: !!btn.form.elements.withContour?.checked,
        gmOnly: !!btn.form.elements.gmOnly?.checked
      })
    },
    rejectClose: false
  }).catch(() => null);
}

async function finishPolygon() {
  const pts = D.pts.slice(), kind = D.tool;
  D.pts = []; D.cursor = null;
  if (pts.length < 3) { CB.refresh(); return; }
  const res = await promptRegion(kind);
  if (!res) { CB.refresh(); return; }
  const A = atlas(), id = rid();
  let metaPatch = null;
  if (kind === "sector") {
    const meta = activeAtlasMeta();
    const name = res.name || meta.name || "Сектор";
    A.sectors.push({ id, name, poly: pts, desc: "" });
    if (A.sectors.length === 1) metaPatch = { name };
    if (meta.primary && !game.settings.get(NS, "defaultSector")) await game.settings.set(NS, "defaultSector", name);
  } else if (kind === "subsector") {
    const name = res.name || `Субсектор ${A.subsectors.length + 1}`;
    A.subsectors.push({ id, name, color: res.color || PALETTE[0], poly: pts, desc: "" });
    const regions = game.settings.get(NS, "regions") || [];
    if (!regions.includes(name)) await game.settings.set(NS, "regions", [...regions, name]);
  } else {
    A.zones.push({ id, name: res.name || "", kind: res.kind || "warpstorm", poly: pts, desc: "", gmOnly: !!res.gmOnly });
  }
  D.sel = { kind, id }; D.tool = "select";
  await saveAtlas(A, { metaPatch });
  if (kind === "subsector") await assignRegions(A);
}

// ════════════════════════════════════════════════════════════════════════
//  Флот: выбор, курс, активация тела
// ════════════════════════════════════════════════════════════════════════
/** Выбор в слое системы и в списках: корабль, иначе тело (вход в систему при нужде). */
async function svActivate(target) {
  const shp = target.closest?.("[data-ship], [data-pick-ship]");
  if (shp && !shp.closest("[data-act]")) { pickShip(shp.dataset.ship || shp.dataset.pickShip); return true; }
  const svb = target.closest?.(".sx-sysview [data-body], [data-sv-body]");
  if (!svb) return false;
  const sysId = svb.dataset.sys || D.sysId;
  if (D.layer !== "system" || D.sysId !== sysId) await enterSystem(sysId, { animate: false });
  const id = svb.dataset.body ?? svb.dataset.svBody;
  const b = game.actors.get(D.sysId)?.items.get(id);
  D.body = b ? id : null;
  D.sel = { kind: "system", id: D.sysId };
  CB.refresh();
  return true;
}

function pickShip(id) {
  D.sel = { kind: "ship", id };
  CB.refresh();
}

/** Проложить курс корабля до системы to (по маршрутам или напрямую). */
async function setCourse(shipId, to, direct) {
  const A = atlas(), e = A.ships[shipId], ship = game.actors.get(shipId);
  if (!e?.sys || !ship) return;
  if (!canCommand(ship)) { ui.notifications.warn("Курс прокладывает капитан корабля или Мастер."); return; }
  if (e.sys === to) { ui.notifications.info("Корабль уже в этой системе."); return; }
  const plan = planCourse({ A, nodes: RT.ctx.nodes, inPoly }, e.sys, to, { direct });
  if (!plan) return;
  if (!direct && !plan.viaRoutes) ui.notifications.info("Известных маршрутов туда нет — курс проложен прямым прыжком.");
  plan.ship = shipId; plan.by = game.user.id;
  D.course = null; D.sel = { kind: "ship", id: shipId };
  if (game.user.isGM) { D.plan = null; A.plan = plan; await saveAtlas(A); }
  else { D.plan = plan; CB.refresh(); }
}

// ════════════════════════════════════════════════════════════════════════
//  Операции редактора на карте
// ════════════════════════════════════════════════════════════════════════
async function onMapClick(p, t) {
  const tool = editing() ? D.tool : "select";
  if (tool === "select") {
    if (!editing() && D.ruler && t?.k === "system") {
      if (!D.rulerFrom || D.rulerTo) { D.rulerFrom = t.id; D.rulerTo = null; }
      else if (D.rulerFrom !== t.id) D.rulerTo = t.id;
      CB.refresh();
      return;
    }
    if (!editing() && t?.k === "ship") { pickShip(t.id); return; }
    if (!editing() && t?.k === "system") {
      if (D.course) { await setCourse(D.course, t.id, false); return; }
      await enterSystem(t.id);
      return;
    }
    if (!t || t.k === "vtx") { if (!t) select(null); return; }
    select(t.k, t.id);
    return;
  }
  if (["sector", "subsector", "zone"].includes(tool)) {
    const k = D.view.w / (document.querySelector(`#${EL_ID} .sx-map`)?.clientWidth || 1000);
    if (D.pts.length >= 3 && dist(p, D.pts[0]) < 12 * k) { finishPolygon(); return; }
    D.pts.push([Math.round(p[0]), Math.round(p[1])]);
    drawDraft(document.querySelector(`#${EL_ID} .sx-map`));
    return;
  }
  const A = atlas();
  if (tool === "route") {
    if (t?.k !== "system") return;
    if (!D.routeFrom) { D.routeFrom = t.id; CB.refresh(); return; }
    if (D.routeFrom === t.id) return;
    const a = D.routeFrom, b = t.id;
    D.routeFrom = null; D.cursor = null;
    if (!A.routes.some(r => (r.a === a && r.b === b) || (r.a === b && r.b === a))) {
      const id = rid();
      A.routes.push({ id, a, b, kind: "stable", note: "" });
      D.sel = { kind: "route", id };
      await saveAtlas(A);
    } else CB.refresh();
    return;
  }
  if (tool === "label") {
    const text = await foundry.applications.api.DialogV2.prompt({
      classes: ["warhammer-dbc", "wh-sx-dlg"], window: { title: "Подпись на карте" },
      content: `<input type="text" name="t" placeholder="Туманность Скорби, Мальстрём…" autofocus/>`,
      ok: { callback: (_e, b) => b.form.elements.t.value.trim() }, rejectClose: false
    }).catch(() => null);
    if (!text) return;
    const id = rid();
    A.labels.push({ id, text, x: Math.round(p[0]), y: Math.round(p[1]), size: 22 });
    D.sel = { kind: "label", id }; D.tool = "select";
    await saveAtlas(A);
    return;
  }
  if (tool === "system") {
    if (D.placing) {
      const id = D.placing;
      A.pos[id] = [Math.round(p[0]), Math.round(p[1])];
      D.sel = { kind: "system", id }; D.placing = null; D.tool = "select";
      await saveAtlas(A);
      await assignRegions(A, id);
      return;
    }
    const name = await foundry.applications.api.DialogV2.prompt({
      classes: ["warhammer-dbc", "wh-sx-dlg"], window: { title: "Новая звёздная система" },
      content: `<input type="text" name="n" placeholder="Название системы" autofocus/><p class="sx-dlg-hint">Лист откроется — там «Генератор» заполнит систему.</p>`,
      ok: { callback: (_e, b) => b.form.elements.n.value.trim() }, rejectClose: false
    }).catch(() => null);
    if (!name) return;
    const actor = await Actor.create({ name, type: "starSystem", img: "icons/svg/sun.svg", system: { sector: activeAtlasName() || "" } });
    if (!actor) return;
    A.pos[actor.id] = [Math.round(p[0]), Math.round(p[1])];
    D.sel = { kind: "system", id: actor.id }; D.tool = "select";
    await saveAtlas(A);
    await assignRegions(A, actor.id);
    actor.sheet.render(true);
    return;
  }
  if (tool === "erase") {
    if (!t || t.k === "vtx") return;
    D.sel = { kind: t.k, id: t.id };
    await deleteSel(A);
  }
}

async function editSel(A, f, val) {
  const s = D.sel;
  if (!s || !game.user.isGM) return;
  const list = { sector: A.sectors, subsector: A.subsectors, zone: A.zones, route: A.routes, label: A.labels, world: A.worlds }[s.kind];
  const obj = list?.find(x => x.id === s.id);
  if (!obj) return;
  const oldName = obj.name;
  obj[f] = val;
  await saveAtlas(A);
  if (s.kind === "subsector" && f === "name" && oldName && val && oldName !== val) {
    const regions = (game.settings.get(NS, "regions") || []).map(r => (r === oldName ? val : r));
    if (!regions.includes(val)) regions.push(val);
    await game.settings.set(NS, "regions", regions);
    const ups = game.actors.filter(a => a.type === "starSystem" && a.system.region === oldName).map(a => ({ _id: a.id, "system.region": val }));
    if (ups.length) await Actor.updateDocuments(ups);
  }
}

async function deleteSel(A) {
  const s = D.sel;
  if (!s || !game.user.isGM) return;
  const KEYS = { sector: "sectors", subsector: "subsectors", zone: "zones", route: "routes", label: "labels", world: "worlds" };
  if (s.kind === "system") { delete A.pos[s.id]; A.routes = A.routes.filter(r => r.a !== s.id && r.b !== s.id); }
  else if (KEYS[s.kind]) {
    if (s.kind === "sector" || s.kind === "subsector") {
      const obj = A[KEYS[s.kind]].find(x => x.id === s.id);
      const ok = await foundry.applications.api.DialogV2.confirm({
        classes: ["warhammer-dbc", "wh-sx-dlg"], window: { title: "Удалить контур?" },
        content: `<p>Удалить ${s.kind === "sector" ? "сектор" : "субсектор"} «${esc(obj?.name || "")}» с карты? Системы и их субсектор не изменятся.</p>`,
        rejectClose: false
      });
      if (!ok) return;
    }
    A[KEYS[s.kind]] = A[KEYS[s.kind]].filter(x => x.id !== s.id);
    if (s.kind === "world") A.routes = A.routes.filter(r => r.a !== s.id && r.b !== s.id);
  }
  D.sel = null; D.editShape = null;
  await saveAtlas(A);
}

function doSearch(q) {
  D.search = q || "";
  const lq = D.search.trim().toLowerCase();
  if (!lq) { CB.refresh(); return; }
  const isGM = !!game.user.isGM;
  const canSee = a => isGM || a.testUserPermission(game.user, "OBSERVER");
  const candidates = game.actors.filter(a => a.type === "starSystem" && canSee(a));
  const exact = candidates.filter(a => a.name.toLowerCase() === lq);
  const partial = candidates.filter(a => a.name.toLowerCase().includes(lq) && !exact.includes(a));
  const ordered = [...exact, ...partial];
  const curRaw = atlasRaw();
  let target = ordered.find(a => curRaw?.pos?.[a.id]) || null;
  let targetAtlasId = null;
  if (!target) {
    const env = rawEnvelope();
    for (const a of ordered) {
      const foundId = findAtlasIdForSystem(env, a.id, { isGM });
      if (foundId) { target = a; targetAtlasId = foundId; break; }
    }
  }
  if (target) {
    if (targetAtlasId && targetAtlasId !== activeAtlasId()) setActiveAtlas(targetAtlasId);
    const p = atlasRaw()?.pos?.[target.id];
    if (p) {
      if (D.layer === "system") { D.layer = "sector"; D.body = null; }
      D.sel = { kind: "system", id: target.id };
      centerOn(p, 600);
    }
  }
  CB.refresh();
}

// ════════════════════════════════════════════════════════════════════════
//  Подписка DOM-событий шторки
// ════════════════════════════════════════════════════════════════════════
export function wireSectorDrawer(el) {
  const svgOf = () => el.querySelector(".sx-map");

  el.addEventListener("click", async ev => {
    // Слой системы: корабль → тело (строки списков тоже).
    if (!ev.target.closest("[data-act]") && !ev.target.closest(".sx-sysview") && await svActivate(ev.target)) return;
    const pa = ev.target.closest("[data-pact]");
    if (pa) {
      ev.preventDefault();
      await handleProtClick(pa, RT.ctx);
      return;
    }
    const ovBtn = ev.target.closest("[data-ov]");
    if (ovBtn) {
      D.overlay = ovBtn.dataset.ov || "normal";
      if (D.overlay === "protectorate" || D.overlay === "threats") ensureProtLoaded();
      CB.refresh();
      return;
    }
    if (ev.target.closest("[data-act='legend']")) {
      D.legend = !D.legend;
      el.querySelector(".sx-legend").innerHTML = renderLegend();
      return;
    }
    const itab = ev.target.closest("[data-itab]");
    if (itab) {
      const [key, tab] = itab.dataset.itab.split(":");
      D.itab[key] = tab;
      if (RT.ctx) {
        const ins = el.querySelector(".sx-insp");
        ins.innerHTML = renderInspector(RT.ctx);
        RT.inspKey = "";
        ins.scrollTop = 0;
      }
      return;
    }
    const t = ev.target.closest("[data-act],[data-tab],[data-tool],[data-pick],[data-place],[data-color]");
    if (!t || t.closest(".sx-map")) return;
    let _A = null;
    const getA = () => (_A ??= atlas());
    if (t.dataset.tab) { D.tab = t.dataset.tab; try { game.tooltip?.deactivate?.(); } catch (e) {} CB.refresh(); return; }
    if (t.dataset.tool) { D.tool = t.dataset.tool; D.pts = []; D.routeFrom = null; D.placing = null; D.editShape = null; CB.refresh(); return; }
    if (t.dataset.pick) {
      select(t.dataset.pick, t.dataset.id);
      const raw = atlasRaw();
      if (t.dataset.pick === "system") { const p = raw?.pos?.[t.dataset.id]; if (p) centerOn(p); }
      else {
        const shp = findShape(raw, t.dataset.pick, t.dataset.id);
        if (shp) { const b = bbox(shp.poly); centerOn([(b.x + b.x2) / 2, (b.y + b.y2) / 2], Math.max(500, (b.x2 - b.x) * 1.5)); }
      }
      return;
    }
    if (t.dataset.place) { D.placing = D.placing === t.dataset.place ? null : t.dataset.place; D.tool = D.placing ? "system" : "select"; CB.refresh(); return; }
    if (t.dataset.color && D.sel) { await editSel(getA(), t.dataset.f, t.dataset.color); return; }
    const sysA = D.sel?.kind === "system" ? game.actors.get(D.sel.id) : null;
    switch (t.dataset.act) {
      case "toggle": CB.toggle(); break;
      case "edit-mode":
        D.edit = !D.edit; D.tool = "select"; D.pts = []; D.routeFrom = null; D.placing = null; D.editShape = null; D.course = null;
        if (D.edit && D.layer === "system") { D.layer = "sector"; D.body = null; }
        CB.refresh(); break;
      case "sys-enter": if (D.sel?.kind === "system") await enterSystem(D.sel.id); break;
      case "ix-home": if (D.layer === "system") exitSystem(); D.sel = null; D.body = null; CB.refresh(); break;
      case "ix-fleet": D.sel = null; D.itab.sector = "fleet"; CB.refresh(); break;
      case "map-fit": animateView(fitViewRect(atlasRaw()), 360).then(() => scheduleMap()); break;
      case "map-zoom": {
        cancelAnimationFrame(RT.anim);
        const rawA = atlasRaw();
        const { w: cw, h: ch } = atlasSize(rawA);
        const f = Number(t.dataset.z) || 1;
        const cx = D.view.x + D.view.w / 2, cy = D.view.y + D.view.h / 2;
        const nw = Math.max(220, Math.min(maxZoomW(rawA), D.view.w * f)), nh = nw * (ch / cw);
        animateView({ x: cx - nw / 2, y: cy - nh / 2, w: nw }, 180).then(() => scheduleMap());
        break;
      }
      case "atlas-new": {
        if (!game.user.isGM) break;
        const spec = await promptNewSectorAtlas();
        if (!spec) break;
        await createSectorAtlas(spec);
        ui.notifications?.info(`Создан сектор «${spec.name}» (${spec.width} × ${spec.height}).`);
        break;
      }
      case "atlas-resize-preset": {
        const pw = Number(t.dataset.w), ph = Number(t.dataset.h);
        const wIn = el.querySelector('[data-f="mapW"]');
        const hIn = el.querySelector('[data-f="mapH"]');
        if (wIn && pw) wIn.value = String(pw);
        if (hIn && ph) hIn.value = String(ph);
        el.querySelectorAll('[data-act="atlas-resize-preset"]').forEach(b => b.classList.toggle("on", b === t));
        break;
      }
      case "atlas-resize": {
        if (!game.user.isGM) break;
        const nw = Number(el.querySelector('[data-f="mapW"]')?.value);
        const nh = Number(el.querySelector('[data-f="mapH"]')?.value);
        const mode = el.querySelector('[data-f="resizeMode"]')?.value || "center";
        const cur = atlas();
        const res = resizeAtlasData(cur, nw, nh, mode);
        if (res.atlas.width === cur.width && res.atlas.height === cur.height) {
          ui.notifications?.info(`Размер карты уже ${cur.width} × ${cur.height}.`);
          break;
        }
        if (res.clippedCount > 0) {
          const ok = await foundry.applications.api.DialogV2.confirm({
            classes: ["warhammer-dbc", "wh-sx-dlg"],
            window: { title: "Уменьшить размер карты?" },
            content: `<p>При размере <b>${res.atlas.width} × ${res.atlas.height}</b> часть элементов (${res.clippedCount}) окажется за пределами рамки. Продолжить? (Для сжатия без обрезки выберите «Пропорционально растянуть / сжать всё».)</p>`,
            rejectClose: false
          }).catch(() => false);
          if (!ok) break;
        }
        await saveAtlas(res.atlas);
        D.view = fitViewRect(res.atlas);
        CB.refresh();
        ui.notifications?.info(`Размер карты сектора изменён на ${res.atlas.width} × ${res.atlas.height}.`);
        break;
      }
      case "atlas-primary": {
        if (!game.user.isGM) break;
        const nm = activeAtlasName();
        await setPrimarySectorAtlas(activeAtlasId());
        ui.notifications?.info(`Сектор «${nm}» назначен основным.`);
        break;
      }
      case "atlas-delete": {
        if (!game.user.isGM) break;
        const nm = activeAtlasName();
        const ok = await foundry.applications.api.DialogV2.confirm({
          classes: ["warhammer-dbc", "wh-sx-dlg"],
          window: { title: "Удалить сектор из атласа?" },
          content: `<p>Удалить карту сектора «${esc(nm)}»? Акторы звёздных систем и кораблей <b>не удаляются</b> и останутся в мире.</p>`,
          rejectClose: false
        }).catch(() => false);
        if (!ok) break;
        const deleted = await deleteSectorAtlas(activeAtlasId());
        if (deleted) ui.notifications?.info(`Сектор «${nm}» удалён из атласа.`);
        break;
      }
      case "preset-silence-reach": {
        if (!game.user.isGM) break;
        const mod = await import("./preset-silence-reach.mjs");
        await mod.installSilenceReachSector();
        break;
      }
      case "tab-prot": D.tab = "prot"; CB.refresh(); break;
      case "relax": await relaxAtlas(); break;
      case "clear-map": await clearMap(); break;
      case "shape-center": {
        const shp = findShape(atlasRaw(), D.sel?.kind, D.sel?.id);
        if (shp) { const b = bbox(shp.poly); centerOn([(b.x + b.x2) / 2, (b.y + b.y2) / 2], Math.max(500, (b.x2 - b.x) * 1.5)); }
        break;
      }
      case "label-center": { const l = (atlasRaw().labels || []).find(x => x.id === D.sel?.id); if (l) centerOn([l.x, l.y], 700); break; }
      case "sys-exit": exitSystem(); break;
      case "sys-complete": if (sysA) await completeSystem(sysA); break;
      case "complete-all": await completeAll(); break;
      case "sv-spin": D.spin = !D.spin; RT.svSig = ""; CB.refresh(); break;
      case "sv-fit": { const host = el.querySelector(".sx-sysview"); RT.svCam = { id: D.sysId, ...svFit(host) }; applyCam(host); break; }
      case "sv-zoom": svZoom(el.querySelector(".sx-sysview"), Number(t.dataset.z) || 1); break;
      case "body-back": D.body = null; CB.refresh(); break;
      case "body-sheet": { const b = game.actors.get(D.sysId)?.items.get(D.body); b?.sheet.render(true); break; }
      case "body-journal": {
        const b = game.actors.get(D.sysId)?.items.get(D.body);
        const jUuid = b?.getFlag?.("warhammer-dbc", "journalUuid") || game.actors.get(D.sysId)?.system?.journalUuid;
        const doc = jUuid ? await fromUuid(jUuid) : null;
        if (doc?.parent?.sheet) doc.parent.sheet.render({ force: true, pageId: doc.id });
        else if (doc?.sheet) doc.sheet.render({ force: true });
        break;
      }
      case "body-art-popout": {
        const src = t.dataset.src, title = t.dataset.title || "Локация";
        const V2 = foundry.applications?.apps?.ImagePopout || globalThis.ImagePopout;
        if (src && V2) new V2({ src, window: { title }, showTitle: true }).render({ force: true });
        break;
      }
      case "body-scout": case "body-reveal": {
        const b = game.actors.get(D.sysId)?.items.get(D.body);
        if (b && game.user.isGM) await b.update(t.dataset.act === "body-scout" ? { "system.scouted": !b.system.scouted } : { "system.revealed": !b.system.revealed });
        break;
      }
      case "body-auspex": {
        const sysActor = game.actors.get(D.sysId), b = sysActor?.items.get(D.body);
        const shipEntry = RT.ctx?.fleet?.find(sh => sh.canMove && sh.sys === D.sysId);
        if (sysActor && b && shipEntry) { await auspexScanBody(sysActor, b, shipEntry.actor, RT.ctx?.A); CB.refresh(); }
        break;
      }
      case "route-survey": {
        if (D.sel?.kind === "route") { await surveyRoute({ A: getA(), nodes: RT.ctx.nodes, saveAtlas }, D.sel.id); CB.refresh(); }
        break;
      }
      case "ruler-toggle": {
        D.ruler = !D.ruler;
        if (!D.ruler) { D.rulerFrom = null; D.rulerTo = null; }
        CB.refresh();
        break;
      }
      case "ruler-clear": {
        D.ruler = false; D.rulerFrom = null; D.rulerTo = null;
        CB.refresh();
        break;
      }
      case "ship-resupply-map": case "ship-repair-map": {
        await handleShipProtDock(t.dataset.act, atlasRaw());
        break;
      }
      case "ship-place": {
        const id = el.querySelector("[data-ship-pick]")?.value;
        if (!id || !game.user.isGM || !sysA) break;
        D.sel = { kind: "ship", id };
        await placeShipExclusive(id, sysA.id, "");
        break;
      }
      case "ship-course":
        D.course = D.course === D.sel?.id ? null : D.sel?.id;
        if (D.course && D.layer === "system") exitSystem(); else CB.refresh();
        break;
      case "ship-uncourse": {
        const sid = D.sel?.id, A = getA();
        if (D.plan?.ship === sid) D.plan = null;
        if (A.plan?.ship === sid) {
          if (game.user.isGM) { A.plan = null; await saveAtlas(A); }
          else {
            try { await fleetRequest("clearPlan", { ship: sid }); }
            catch (err) {
              console.error("warhammer-dbc | fleetRequest clearPlan:", err);
              ui.notifications?.error("Не удалось отменить курс корабля.");
            }
          }
        }
        CB.refresh();
        break;
      }
      case "ship-direct": {
        const A = atlasRaw();
        const cur = (D.plan?.ship === D.sel?.id ? D.plan : null) || (A.plan?.ship === D.sel?.id ? A.plan : null);
        if (cur) await setCourse(cur.ship, cur.to, !cur.direct);
        break;
      }
      case "ship-send":
        if (D.plan) {
          if (!game.users?.activeGM) { ui.notifications.warn("Мастер вне сети — курс пока сохранён только у вас."); break; }
          try {
            await fleetRequest("plan", { plan: D.plan });
            ui.notifications.info("Курс передан Мастеру.");
            D.plan = null;
            CB.refresh();
          } catch (err) {
            console.error("warhammer-dbc | fleetRequest plan:", err);
            ui.notifications?.error("Не удалось передать курс Мастеру.");
          }
        }
        break;
      case "ship-exec": {
        const A = getA();
        const plan = (A.plan?.ship === D.sel?.id ? A.plan : null) || (D.plan?.ship === D.sel?.id ? D.plan : null);
        if (!plan || !game.user.isGM) break;
        D.plan = null;
        await executeCourse({ A, nodes: RT.ctx.nodes, inPoly, saveAtlas }, plan.ship, plan);
        break;
      }
      case "ship-sheet": game.actors.get(D.sel?.id)?.sheet.render(true); break;
      case "ship-goto": {
        const e = atlasRaw()?.ships?.[D.sel?.id];
        if (e?.sys) { const sid = D.sel.id; await enterSystem(e.sys); D.sel = { kind: "ship", id: sid }; CB.refresh(); }
        break;
      }
      case "ship-hide": { const A = getA(), e = A.ships[D.sel?.id]; if (e && game.user.isGM) { e.hidden = !e.hidden; await saveAtlas(A); } break; }
      case "ship-remove": {
        const A = getA();
        if (game.user.isGM && A.ships[D.sel?.id]) { delete A.ships[D.sel.id]; if (A.plan?.ship === D.sel.id) A.plan = null; D.sel = null; await saveAtlas(A); }
        break;
      }
      case "ship-orbit": {
        const sid = t.dataset.ship, bid = t.dataset.body;
        if (game.user.isGM) await orbitShip({ A: getA(), saveAtlas }, sid, game.actors.get(D.sysId), bid);
        else {
          try { await fleetRequest("orbit", { ship: sid, sys: D.sysId, body: bid }); }
          catch (err) {
            console.error("warhammer-dbc | fleetRequest orbit:", err);
            ui.notifications?.error("Не удалось отправить запрос на смену орбиты.");
          }
        }
        break;
      }
      case "auto-place": await autoPlace(); break;
      case "sys-open": sysA?.sheet.render(true); break;
      case "sys-center": { const p = atlasRaw()?.pos?.[D.sel?.id]; if (p) centerOn(p, 600); break; }
      case "sys-journal": {
        const jUuid = atlasRaw()?.flags?.[D.sel?.id]?.journal || sysA?.system?.journalUuid;
        const doc = jUuid ? await fromUuid(jUuid) : null;
        if (doc?.parent?.sheet) doc.parent.sheet.render({ force: true, pageId: doc.id });
        else if (doc?.sheet) doc.sheet.render({ force: true });
        break;
      }
      case "sys-disc": {
        if (!sysA) break;
        const L = CONST.DOCUMENT_OWNERSHIP_LEVELS;
        const open = (sysA.ownership?.default ?? 0) >= L.OBSERVER;
        await sysA.update({ "ownership.default": open ? L.NONE : L.OBSERVER, "system.discovered": !open });
        break;
      }
      case "sys-prot": if (sysA) await sysA.update({ "system.inProtectorate": !sysA.system.inProtectorate }); break;
      case "sys-unplace": {
        if (sysA) {
          const A = getA();
          delete A.pos[sysA.id]; A.routes = A.routes.filter(r => r.a !== sysA.id && r.b !== sysA.id); D.sel = null;
          await saveAtlas(A);
        }
        break;
      }
      case "edit-shape": D.editShape = D.editShape?.id === D.sel?.id ? null : { ...D.sel }; CB.refresh(); break;
      case "del-shape": await deleteSel(getA()); break;
      case "import-journal": { const jid = el.querySelector("[data-imp-journal]")?.value; if (jid) await importJournal(jid); break; }
      case "world-to-system": await worldToSystem(getA(), D.sel?.id); break;
    }
  });

  el.addEventListener("change", async ev => {
    if (await handleProtChange(ev.target)) return;
    if (ev.target.dataset.act === "atlas-switch") {
      setActiveAtlas(ev.target.value);
      CB.refresh();
      return;
    }
    const f = ev.target.dataset.f, sf = ev.target.dataset.sysF, fl = ev.target.dataset.flag, secF = ev.target.dataset.sectorF;
    if (f === "search") { doSearch(ev.target.value); return; }
    if (!game.user.isGM) return;
    if (f === "mapW" || f === "mapH" || f === "resizeMode") return;
    if (sf && D.sel?.kind === "system") { const a = game.actors.get(D.sel.id); if (a) await a.update({ [`system.${sf}`]: ev.target.value }); return; }
    if (fl && D.sel?.kind === "system") { const A = atlas(); (A.flags[D.sel.id] ??= {})[fl] = ev.target.checked; await saveAtlas(A); return; }
    if (secF) {
      const A = atlas();
      const meta = activeAtlasMeta();
      if (secF === "gmOnly") {
        await saveAtlas(A, { metaPatch: { gmOnly: ev.target.checked } });
        return;
      }
      const val = ev.target.value;
      const { w: cw, h: ch } = atlasSize(A);
      if (!A.sectors.length) A.sectors.push({ id: rid(), name: meta.name || "Сектор", poly: blobPoly([cw / 2, ch / 2], Math.round(cw * 0.45), Math.round(ch * 0.43), 1), desc: "" });
      const old = A.sectors[0].name || meta.name;
      A.sectors[0][secF] = val;
      await saveAtlas(A, { metaPatch: secF === "name" ? { name: val } : null });
      if (secF === "name" && val && val !== old) {
        if (meta.primary) await game.settings.set(NS, "defaultSector", val);
        const ups = game.actors.filter(a => a.type === "starSystem" && a.system.sector === old).map(a => ({ _id: a.id, "system.sector": val }));
        if (ups.length) await Actor.updateDocuments(ups);
      }
      return;
    }
    if (!f || !D.sel) return;
    const val = ev.target.type === "checkbox" ? ev.target.checked : ev.target.type === "range" ? Number(ev.target.value) : ev.target.value;
    await editSel(atlas(), f, val);
  });

  el.addEventListener("submit", async ev => {
    const form = ev.target.closest?.("form[data-pform]");
    if (!form) return;
    ev.preventDefault();
    await handleProtSubmit(form);
  });

  el.addEventListener("keydown", ev => { if (ev.target.dataset?.f === "search" && ev.key === "Enter") doSearch(ev.target.value); });

  // Поиск в кандидатах протектората.
  el.addEventListener("input", ev => {
    if (!ev.target.matches?.("[data-pq], [data-pfilter='cands']")) return;
    D.pq = ev.target.value;
    const q = D.pq.trim().toLowerCase();
    el.querySelectorAll(".px-cand").forEach(r => { r.style.display = !q || (r.dataset.q || "").includes(q) ? "" : "none"; });
  });

  // Поиск в списке систем досье — без перерисовки, просто прячем строки.
  el.addEventListener("input", ev => {
    if (!ev.target.matches?.("[data-ix-filter]")) return;
    D.ixq = ev.target.value;
    const q = D.ixq.trim().toLowerCase();
    el.querySelectorAll(".sx-insp .ix-grp").forEach(g => {
      let n = 0;
      g.querySelectorAll(".ix-row").forEach(r => { const on = !q || (r.dataset.q || "").includes(q); r.style.display = on ? "" : "none"; if (on) n++; });
      g.style.display = n ? "" : "none";
    });
  });

  el.addEventListener("wheel", ev => {
    const host = ev.target.closest(".sx-sysview");
    if (host) { ev.preventDefault(); svZoom(host, ev.deltaY < 0 ? 1.15 : 1 / 1.15, ev.clientX, ev.clientY); return; }
    const svg = ev.target.closest(".sx-map");
    if (!svg) return;
    ev.preventDefault();
    cancelAnimationFrame(RT.anim);
    const [mx, my] = svgPoint(svg, ev);
    const k = ev.deltaY < 0 ? 1 / 1.18 : 1.18;
    const nw = Math.max(220, Math.min(maxZoomW(atlasRaw()), D.view.w * k)), f = nw / D.view.w;
    setView({ x: mx - (mx - D.view.x) * f, y: my - (my - D.view.y) * f, w: nw });
    // Приблизились колесом к звезде — входим в её систему (как назад колесом — выход к сектору).
    if (ev.deltaY < 0 && !editing() && !D.course && nw <= 340 && RT.ctx) {
      let best = null, bd = nw * 0.2;
      for (const s of RT.ctx.systems) if (s.pos) { const d = dist(s.pos, [mx, my]); if (d < bd) { bd = d; best = s; } }
      if (best) enterSystem(best.id);
    }
  }, { passive: false });

  el.addEventListener("pointerdown", ev => {
    const host = ev.target.closest(".sx-sysview");
    if (host && ev.button === 0 && !ev.target.closest(".sv-ctl") && RT.svCam) {
      RT.svMoved = false;
      RT.svDrag = { x: ev.clientX, y: ev.clientY, cx: RT.svCam.x, cy: RT.svCam.y, tgt: ev.target };
      host.setPointerCapture(ev.pointerId);
      return;
    }
    const svg = ev.target.closest(".sx-map");
    if (!svg || ev.button !== 0) return;
    cancelAnimationFrame(RT.anim);
    const p = svgPoint(svg, ev);
    const tgt = ev.target.closest("[data-k]");
    const rawA = atlasRaw();
    let origPos = null;
    if (tgt?.dataset.k === "system") origPos = rawA?.pos?.[tgt.dataset.id] ? [...rawA.pos[tgt.dataset.id]] : null;
    else if (tgt?.dataset.k === "label") {
      const lb = (rawA?.labels || []).find(x => x.id === tgt.dataset.id);
      if (lb) origPos = [lb.x, lb.y];
    }
    D.drag = {
      start: [ev.clientX, ev.clientY], p0: p, origPos, moved: false,
      tgt: tgt ? { k: tgt.dataset.k, id: tgt.dataset.id, i: Number(tgt.dataset.i) } : null,
      view0: { ...D.view }, mode: "pan"
    };
    if (editing() && D.tool === "select") {
      if (tgt?.dataset.k === "vtx") D.drag.mode = "vtx";
      else if (tgt?.dataset.k === "system") D.drag.mode = "sys";
      else if (tgt?.dataset.k === "label") D.drag.mode = "label";
    }
    svg.setPointerCapture(ev.pointerId);
  });

  const cancelDrag = () => { D.drag = null; RT.svDrag = null; RT.svMoved = false; };
  el.addEventListener("pointercancel", cancelDrag);
  el.addEventListener("lostpointercapture", cancelDrag);

  el.addEventListener("pointermove", ev => {
    if (RT.svDrag) {
      const dx = ev.clientX - RT.svDrag.x, dy = ev.clientY - RT.svDrag.y;
      if (!RT.svMoved && Math.hypot(dx, dy) < 4) return;
      RT.svMoved = true;
      RT.svCam = { ...RT.svCam, x: RT.svDrag.cx + dx, y: RT.svDrag.cy + dy };
      applyCam(el.querySelector(".sx-sysview"));
      return;
    }
    const svg = ev.target.closest?.(".sx-map") || (D.drag ? svgOf() : null);
    if (!svg) return;
    const p = svgPoint(svg, ev);
    if (!D.drag && editing() && (D.pts.length || D.routeFrom)) { D.cursor = p; drawDraft(svg); return; }
    if (!D.drag) return;
    const dx = ev.clientX - D.drag.start[0], dy = ev.clientY - D.drag.start[1];
    if (!D.drag.moved && Math.hypot(dx, dy) < 4) return;
    D.drag.moved = true;
    const m = D.drag.mode, t = D.drag.tgt;
    if (m === "pan") {
      const kk = svgScale(svg, D.drag.view0);
      setView({ x: D.drag.view0.x - dx * kk, y: D.drag.view0.y - dy * kk, w: D.drag.view0.w }, false);
    } else if (m === "sys") {
      const o = D.drag.p0, tr = `translate(${p[0] - o[0]} ${p[1] - o[1]})`;
      svg.querySelector(`.sx-sys[data-id="${t.id}"]`)?.setAttribute("transform", tr);
      svg.querySelector(`.sx-sys-name[data-for="${t.id}"]`)?.setAttribute("transform", tr);
      svg.querySelectorAll(".sx-route").forEach(r => r.style.opacity = ".25");
    } else if (m === "label") {
      const g = svg.querySelector(`.sx-label[data-id="${t.id}"]`);
      const nx = D.drag.origPos ? D.drag.origPos[0] + (p[0] - D.drag.p0[0]) : p[0];
      const ny = D.drag.origPos ? D.drag.origPos[1] + (p[1] - D.drag.p0[1]) : p[1];
      g?.setAttribute("x", nx); g?.setAttribute("y", ny);
    } else if (m === "vtx" && D.editShape) {
      const c = svg.querySelectorAll(".sx-vtx")[t.i];
      c?.setAttribute("cx", p[0]); c?.setAttribute("cy", p[1]);
      const shp = svg.querySelector(`[data-k="${D.editShape.kind}"][data-id="${D.editShape.id}"]`);
      if (shp) {
        const pts = [...svg.querySelectorAll(".sx-vtx")].map(vv => [Number(vv.getAttribute("cx")), Number(vv.getAttribute("cy"))]);
        shp.querySelectorAll("polygon").forEach(pg => pg.setAttribute("points", ptsAttr(pts)));
        const dPath = smoothPath(pts);
        shp.querySelectorAll("path").forEach(pa => pa.setAttribute("d", dPath));
      }
    }
  });

  el.addEventListener("pointerup", async ev => {
    if (RT.svDrag) {
      const d = RT.svDrag; RT.svDrag = null;
      if (!RT.svMoved) await svActivate(d.tgt);
      RT.svMoved = false;
      return;
    }
    const svg = svgOf();
    if (!D.drag || !svg) return;
    const drag = D.drag; D.drag = null;
    const p = svgPoint(svg, ev);
    const t = drag.tgt;
    if (drag.moved) {
      if (drag.mode === "pan") { scheduleMap(); return; }
      if (!editing()) return;
      const A = atlas();
      if (drag.mode === "sys") {
        const nx = drag.origPos ? drag.origPos[0] + (p[0] - drag.p0[0]) : p[0];
        const ny = drag.origPos ? drag.origPos[1] + (p[1] - drag.p0[1]) : p[1];
        A.pos[t.id] = [Math.round(nx), Math.round(ny)];
        await saveAtlas(A);
        await assignRegions(A, t.id);
      } else if (drag.mode === "label") {
        const l = A.labels.find(x => x.id === t.id);
        if (l) {
          l.x = Math.round(drag.origPos ? drag.origPos[0] + (p[0] - drag.p0[0]) : p[0]);
          l.y = Math.round(drag.origPos ? drag.origPos[1] + (p[1] - drag.p0[1]) : p[1]);
          await saveAtlas(A);
        }
      } else if (drag.mode === "vtx" && D.editShape) {
        const shp = findShape(A, D.editShape.kind, D.editShape.id);
        if (shp) { shp.poly[t.i] = [Math.round(p[0]), Math.round(p[1])]; await saveAtlas(A); if (D.editShape.kind === "subsector") await assignRegions(A); }
      }
      return;
    }
    await onMapClick(p, t);
  });

  el.addEventListener("dblclick", ev => {
    if (!ev.target.closest(".sx-map") || !editing()) return;
    if (["sector", "subsector", "zone"].includes(D.tool) && D.pts.length >= 3) {
      const k = svgScale(svgOf());
      if (D.pts.length > 3 && dist(D.pts.at(-1), D.pts.at(-2)) < 8 * k) D.pts.pop();
      finishPolygon();
    }
  });

  el.addEventListener("contextmenu", ev => {
    const pl = ev.target.closest("[data-pactor]");
    if (pl && D.tab === "prot") {
      handleProtContextMenu(ev, pl);
      return;
    }
    const vtx = ev.target.closest(".sx-vtx");
    if (vtx && editing() && D.editShape) {
      ev.preventDefault();
      const A = atlas(), shp = findShape(A, D.editShape.kind, D.editShape.id);
      if (shp && shp.poly.length > 3) { shp.poly.splice(Number(vtx.dataset.i), 1); saveAtlas(A); }
    }
  });

  document.addEventListener("keydown", ev => {
    if (!D.open || ev.target?.isContentEditable || ev.target?.closest?.("input, textarea, select, [contenteditable]")) return;
    if (document.querySelector("dialog[open], .application.dialog, #context-menu, #wh-select-popup.is-open")) return;
    if (!editing() && ev.key === "Escape") {
      if (D.ruler) { D.ruler = false; D.rulerFrom = null; D.rulerTo = null; CB.refresh(); ev.stopPropagation(); }
      else if (D.course) { D.course = null; CB.refresh(); ev.stopPropagation(); }
      else if (D.layer === "system") { if (D.body) { D.body = null; CB.refresh(); } else exitSystem(); ev.stopPropagation(); }
      else { CB.toggle(false); ev.stopPropagation(); }
      return;
    }
    if (!editing()) return;
    if (ev.key === "Escape" && (D.pts.length || D.routeFrom || D.placing)) { D.pts = []; D.routeFrom = null; D.placing = null; D.cursor = null; CB.refresh(); ev.stopPropagation(); }
    else if (ev.key === "Enter" && D.pts.length >= 3) finishPolygon();
    else if (ev.key === "Backspace" && D.pts.length) { D.pts.pop(); drawDraft(svgOf()); ev.preventDefault(); }
  }, true);

  // Карточка у курсора на карте сектора: читаем кэшированный RT.ctx (без deepClone atlas())
  // и ограничиваем позиционирование одним RAF на кадр.
  let _hoverRaf = 0, _hoverEv = null;
  el.addEventListener("pointermove", ev => {
    _hoverEv = ev;
    if (_hoverRaf) return;
    _hoverRaf = requestAnimationFrame(() => {
      _hoverRaf = 0;
      const e = _hoverEv; if (!e) return;
      const wrap = el.querySelector(".sx-mapwrap"), card = el.querySelector(".sx-hovercard");
      if (!card || !wrap) return;
      const g = !D.drag && e.target.closest?.(".sx-map .sx-sys, .sx-map .sx-sys-name, .sx-map .sx-ship, .sx-map .sx-route");
      const isRoute = g?.classList.contains("sx-route");
      const isShip = g?.classList.contains("sx-ship");
      const s = g && !isShip && !isRoute ? RT.ctx?.byId[g.dataset.id || g.dataset.for] : null;
      const f = isShip ? RT.ctx?.fleetById?.[g.dataset.id] : null;
      const rt = isRoute ? (RT.ctx?.A?.routes || []).find(x => x.id === g.dataset.id) : null;
      if (!s && !f && !rt) { card.classList.remove("on"); return; }
      if (s) {
        const inh = s.inhabitants.filter(kk => game.user.isGM || kk !== "heretics").map(kk => INHABITANTS[kk]).join(", ");
        card.className = `sv-hover sx-hovercard on own-${s.chaos && game.user.isGM ? "chaos" : s.inhabitants.includes("mechanicus") ? "mechanicus" : s.inhabitants.includes("astartes") ? "astartes" : s.lost ? "abandoned" : "imperial"}`;
        card.innerHTML = `<b>${s.key || s.capital ? "✠ " : ""}${esc(s.name)}</b><small>${esc(STAR_CLASSES[s.starClass] || "")}${s.region ? ` · ${esc(s.region)}` : ""}</small>
          <em>${s.lost ? "Потерянный мир · " : ""}тел ${s.total || 0} · обитаемых ${s.habitable || 0}${inh ? ` · ${esc(inh)}` : ""}</em>
          <i class="hc-hint">${D.ruler ? "клик — точка дальномера" : D.course ? "клик — цель курса" : "клик — войти в систему"}</i>`;
      } else if (f) {
        card.className = "sv-hover sx-hovercard on";
        card.innerHTML = `<b>${esc(f.name)}</b><small>${esc(SHIP_RELATIONS[f.rel]?.label || "Корабль")}</small><em>${esc(RT.ctx?.byId[f.sys]?.name || "")}</em>`;
      } else if (rt) {
        const na = RT.ctx?.nodes?.[rt.a]?.name || "?", nb = RT.ctx?.nodes?.[rt.b]?.name || "?";
        const kd = ROUTE_KINDS[rt.kind] || ROUTE_KINDS.stable;
        const est = travelEstimate(rt, RT.ctx.nodes, RT.ctx.A);
        card.className = "sv-hover sx-hovercard on";
        card.innerHTML = `<b>${esc(na)} ↔ ${esc(nb)}</b><small style="color:${kd.color}">${esc(kd.label)}${est ? ` · ${esc(est.formula)} сут.${est.mult > 1 ? ` ×${est.mult}` : ""}` : ""}</small>${rt.note ? `<em>${esc(rt.note)}</em>` : ""}`;
      }
      const r = wrap.getBoundingClientRect();
      card.style.left = `${Math.min(e.clientX - r.left + 16, r.width - card.offsetWidth - 8)}px`;
      card.style.top = `${Math.min(e.clientY - r.top + 14, r.height - card.offsetHeight - 8)}px`;
    });
  });

  // Карточка у курсора в слое системы: имя, тип, владелец.
  el.addEventListener("pointermove", ev => {
    const host = ev.target.closest?.(".sx-sysview");
    if (!host) return;
    const card = host.querySelector(".sv-hover");
    if (!card) return;
    const t = RT.svDrag ? null : ev.target.closest?.("[data-hn]");
    if (!t) { card.classList.remove("on"); return; }
    const r = host.getBoundingClientRect();
    card.className = `sv-hover on own-${t.dataset.hk || "none"}`;
    card.innerHTML = `<b>${esc(t.dataset.hn)}</b>${t.dataset.ht ? `<small>${esc(t.dataset.ht)}</small>` : ""}${t.dataset.ho ? `<em>${esc(t.dataset.ho)}</em>` : ""}`;
    const x = ev.clientX - r.left + 16, y = ev.clientY - r.top + 14;
    card.style.left = `${Math.min(x, r.width - card.offsetWidth - 8)}px`;
    card.style.top = `${Math.min(y, r.height - card.offsetHeight - 8)}px`;
  });

  // Скрываем всплывающие карточки только когда курсор покидает область карты (НЕ capture!).
  el.querySelector(".sx-mapwrap")?.addEventListener("pointerleave", () => {
    el.querySelectorAll(".sv-hover").forEach(c => c.classList.remove("on"));
  });

  // Наведение на систему — показать её подпись, даже если она «в толпе».
  el.addEventListener("pointerover", ev => {
    const g = ev.target.closest?.(".sx-sys");
    el.querySelectorAll(".sx-sys-name.hover").forEach(n => n.classList.remove("hover"));
    if (g) el.querySelector(`.sx-sys-name[data-for="${g.dataset.id}"]`)?.classList.add("hover");
  });
}
