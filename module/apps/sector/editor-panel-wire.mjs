// module/apps/sector/editor-panel-wire.mjs
// Делегирование событий панели картографа (клики, поля форм, сабмиты и фильтры).

import { completeSystem } from "../sector-system.mjs";
import { executeCourse, moveShipFree, orbitShip, surveyRoute, auspexScanBody } from "../sector-fleet.mjs";
import {
  NS, D, RT, CB, atlas, atlasRaw, saveAtlas, rid, findShape,
  atlasSize, fitViewRect, maxZoomW, activeAtlasId, activeAtlasMeta, activeAtlasName,
  setActiveAtlas, createSectorAtlas, deleteSectorAtlas, setPrimarySectorAtlas,
  resizeAtlasData, placeShipExclusive
} from "./state-storage.mjs";
import { bbox, inPoly, blobPoly } from "./geometry.mjs";
import { fleetRequest } from "./systems-ctx.mjs";
import {
  ensureProtLoaded, handleProtClick, handleProtChange, handleProtSubmit, handleShipProtDock
} from "./protectorate-tab.mjs";
import { importJournal, worldToSystem, completeAll, clearMap, relaxAtlas, autoPlace } from "./journal-import.mjs";
import {
  animateView, cancelViewAnim, centerOn, scheduleMap,
  svFit, applyCam, svZoom, enterSystem, exitSystem, renderLegend
} from "./map-render.mjs";
import { renderInspector } from "./inspector.mjs";
import {
  safeAsync, promptNewSectorAtlas, confirmResizeClipped, confirmDeleteSector
} from "./editor-dialogs.mjs";
import {
  select, svActivate, setCourse, editSel, deleteSel, doSearch
} from "./editor-map-actions.mjs";

export function wirePanelEvents(el, { installSilenceReachPreset } = {}) {
  el.addEventListener("click", safeAsync("click", async ev => {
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
    const t = ev.target.closest("[data-act],.sx-tabs [data-tab],[data-tool],[data-pick],[data-place],[data-color]");
    if (!t || t.closest(".sx-map")) return;
    let _A = null;
    const getA = () => (_A ??= atlas());
    if (t.dataset.tab) {
      if (D.tab === t.dataset.tab) return;
      cancelViewAnim();
      D.tab = t.dataset.tab;
      try { game.tooltip?.deactivate?.(); } catch (err) { console.debug("warhammer-dbc | sector tooltip deactivate:", err); }
      CB.refresh();
      return;
    }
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
      case "toggle": cancelViewAnim(); CB.toggle(); break;
      case "edit-mode":
        cancelViewAnim();
        D.edit = !D.edit; D.tool = "select"; D.pts = []; D.routeFrom = null; D.placing = null; D.editShape = null; D.course = null;
        if (D.edit && D.layer === "system") { D.layer = "sector"; D.body = null; }
        CB.refresh(); break;
      case "sys-enter": if (D.sel?.kind === "system") await enterSystem(D.sel.id); break;
      case "ix-home": if (D.layer === "system") exitSystem(); D.sel = null; D.body = null; CB.refresh(); break;
      case "ix-fleet": D.sel = null; D.itab.sector = "fleet"; CB.refresh(); break;
      case "map-fit": animateView(fitViewRect(atlasRaw()), 360).then(ok => { if (ok) scheduleMap(); }); break;
      case "map-zoom": {
        cancelViewAnim();
        const rawA = atlasRaw();
        const { w: cw, h: ch } = atlasSize(rawA);
        const f = Number(t.dataset.z) || 1;
        const cx = D.view.x + D.view.w / 2, cy = D.view.y + D.view.h / 2;
        const nw = Math.max(220, Math.min(maxZoomW(rawA), D.view.w * f)), nh = nw * (ch / cw);
        animateView({ x: cx - nw / 2, y: cy - nh / 2, w: nw }, 180).then(ok => { if (ok) scheduleMap(); });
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
          const ok = await confirmResizeClipped(res.atlas.width, res.atlas.height, res.clippedCount);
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
        const ok = await confirmDeleteSector(nm);
        if (!ok) break;
        const deleted = await deleteSectorAtlas(activeAtlasId());
        if (deleted) ui.notifications?.info(`Сектор «${nm}» удалён из атласа.`);
        break;
      }
      case "preset-silence-reach": {
        if (!game.user.isGM || !installSilenceReachPreset) break;
        await installSilenceReachPreset();
        break;
      }
      case "tab-prot": cancelViewAnim(); D.tab = "prot"; CB.refresh(); break;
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
        if (D.sel?.kind === "route" && RT.ctx?.nodes) {
          await surveyRoute({ A: getA(), nodes: RT.ctx.nodes, saveAtlas }, D.sel.id);
          CB.refresh();
        }
        break;
      }
      case "ruler-toggle":
        D.ruler = !D.ruler;
        if (!D.ruler) { D.rulerFrom = null; D.rulerTo = null; }
        CB.refresh();
        break;
      case "ruler-clear":
        D.ruler = false; D.rulerFrom = null; D.rulerTo = null;
        CB.refresh();
        break;
      case "ship-resupply-map": case "ship-repair-map":
        await handleShipProtDock(t.dataset.act, atlasRaw());
        break;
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
        if (!plan || !game.user.isGM || !RT.ctx?.nodes) break;
        D.plan = null;
        await executeCourse({ A, nodes: RT.ctx.nodes, inPoly, saveAtlas }, plan.ship, plan);
        break;
      }
      case "ship-exec-free": {
        const sid = D.sel?.id;
        const A = getA();
        const plan = (A.plan?.ship === sid ? A.plan : null) || (D.plan?.ship === sid ? D.plan : null);
        if (!plan || !sid || !RT.ctx?.nodes) break;
        const path = plan.legs?.length ? [plan.legs[0].a, ...plan.legs.map(l => l.b)] : null;
        D.plan = null; D.course = null;
        if (game.user.isGM) {
          await moveShipFree({ A, nodes: RT.ctx.nodes, saveAtlas }, plan.ship, plan.to, { path });
        } else {
          if (!game.users?.activeGM) { ui.notifications?.warn("Мастер вне сети — перемещение корабля требует активного Мастера."); break; }
          try {
            await fleetRequest("freeMove", { ship: plan.ship, to: plan.to, path });
            ui.notifications?.info(`Корабль направлен в «${RT.ctx.nodes[plan.to]?.name || "систему"}» (без проверки).`);
            CB.refresh();
          } catch (err) {
            console.error("warhammer-dbc | fleetRequest freeMove:", err);
            ui.notifications?.error("Не удалось переместить корабль.");
          }
        }
        break;
      }
      case "ship-move-free": {
        const sid = D.sel?.id;
        const toSysId = t.closest(".sx-ship-free")?.querySelector("[data-ship-move-sys]")?.value
          || el.querySelector("[data-ship-move-sys]")?.value;
        if (!sid || !toSysId || !RT.ctx?.nodes) break;
        D.plan = null; D.course = null;
        if (game.user.isGM) {
          await moveShipFree({ A: getA(), nodes: RT.ctx.nodes, saveAtlas }, sid, toSysId);
        } else {
          if (!game.users?.activeGM) { ui.notifications?.warn("Мастер вне сети — перемещение корабля требует активного Мастера."); break; }
          try {
            await fleetRequest("freeMove", { ship: sid, to: toSysId });
            ui.notifications?.info(`Корабль направлен в «${RT.ctx.nodes[toSysId]?.name || "систему"}» (без проверки).`);
            CB.refresh();
          } catch (err) {
            console.error("warhammer-dbc | fleetRequest freeMove:", err);
            ui.notifications?.error("Не удалось переместить корабль.");
          }
        }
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
  }));

  el.addEventListener("change", safeAsync("change", async ev => {
    if (await handleProtChange(ev.target)) return;
    if (ev.target.dataset.act === "atlas-switch") {
      cancelViewAnim();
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
  }));

  el.addEventListener("submit", safeAsync("submit", async ev => {
    const form = ev.target.closest?.("form[data-pform]");
    if (!form) return;
    ev.preventDefault();
    await handleProtSubmit(form);
  }));

  el.addEventListener("keydown", ev => { if (ev.target.dataset?.f === "search" && ev.key === "Enter") doSearch(ev.target.value); });

  el.addEventListener("input", ev => {
    if (!ev.target.matches?.("[data-pq], [data-pfilter='cands']")) return;
    D.pq = ev.target.value;
    const q = D.pq.trim().toLowerCase();
    el.querySelectorAll(".px-cand").forEach(r => { r.style.display = !q || (r.dataset.q || "").includes(q) ? "" : "none"; });
  });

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
}
