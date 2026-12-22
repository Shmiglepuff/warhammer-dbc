// module/apps/sector/editor-wire/panel-system-actions.mjs
// Обработчики кликов панели картографа, относящиеся к звёздным системам, небесным телам и 2D/3D виду системы.

import { completeSystem } from "../../sector-system.mjs";
import { orbitShip, auspexScanBody, fleetList } from "../../sector-fleet.mjs";
import { D, RT, CB, atlasRaw, saveAtlas, isGmView } from "../state-storage.mjs";
import { fleetRequest } from "../systems-ctx.mjs";
import { worldToSystem, completeAll } from "../journal-import.mjs";
import {
  centerOn, svFit, applyCam, svZoom, enterSystem, exitSystem,
  isHololithMode, holoWake,
  system3DFit, system3DZoom, system3DToggleTilt, system3DFocusBody
} from "../map-render.mjs";
import { select } from "../editor-map-actions.mjs";
import {
  canHostSatellite, openSystemPlaceBodyDialog, deleteSystemBody,
  openSystemZoneDialog, deleteSystemZone, updateSystemZoneField
} from "../system-editor.mjs";
import { playAuspexPing, playWarpCue } from "../holo-audio.mjs";
import { normalizeGraveyardConfig } from "../../../constants/star-system-extended.mjs";
import { toggleVoidFxPopover } from "../system3d/void-fx.mjs";
import { openSystemExportDialog } from "../system3d/export-handout.mjs";

export function findPrimaryStar(actor) {
  const stars = actor?.items?.filter(i => i.type === "celestialBody" && i.system?.bodyType === "star") || [];
  return stars.find(i => !Number(i.system?.starGroup)) || stars[0] || null;
}

export async function handleSystemPanelAction(act, { el, t, getA, sysA }) {
  switch (act) {
    case "sys-open-generator": {
      if (!game.user.isGM) return true;
      const targetActor = game.actors.get(D.layer === "system" ? D.sysId : D.sel?.id);
      if (!targetActor || targetActor.type !== "starSystem") return true;
      const { openGenerateSystemDialog } = await import("../../../sheets/star-system/generator-dialog.mjs");
      openGenerateSystemDialog(targetActor);
      return true;
    }
    case "sys-planet-art": {
      if (!isGmView() || D.layer !== "system") return true;
      const actor = game.actors.get(D.sysId);
      const body = actor?.items.get(t.dataset.body || D.body);
      if (actor?.type === "starSystem" && body?.type === "celestialBody") {
        const { openPlanetStudio } = await import("../planet-studio.mjs");
        openPlanetStudio(body, () => { holoWake(); CB.refresh(); });
      }
      return true;
    }
    case "sys-star-gen": {
      if (!game.user.isGM) return true;
      const targetActor = game.actors.get(D.layer === "system" ? D.sysId : D.sel?.id);
      if (!targetActor || targetActor.type !== "starSystem") return true;
      const explicitBody = t.dataset.body ? targetActor.items.get(t.dataset.body) : null;
      const activeBody = (D.layer === "system" && D.body) ? targetActor.items.get(D.body) : null;
      const starItem = (explicitBody?.system?.bodyType === "star" ? explicitBody : null)
        || (activeBody?.system?.bodyType === "star" ? activeBody : null)
        || findPrimaryStar(targetActor);
      const { openStarGeneratorDialog } = await import("../../../sheets/star-system/star-generator-dialog.mjs");
      openStarGeneratorDialog({
        actor: targetActor,
        starItem,
        editPrimary: !starItem,
        onSaved: () => { holoWake(); CB.refresh(); }
      });
      return true;
    }
    case "sys-star-preset-pick": {
      if (!game.user.isGM || D.layer !== "system") return true;
      const targetActor = game.actors.get(D.sysId);
      const bid = t.closest("[data-edit-body]")?.dataset.editBody || D.body;
      const b = targetActor?.items.get(bid);
      const preset = String(t.dataset.preset || "");
      if (b && preset) {
        const same = !b.system?.starCustomColor && b.system?.starColorPreset === preset;
        await b.update({ "system.starColorPreset": same ? "" : preset, "system.starCustomColor": "" });
        holoWake();
      }
      return true;
    }
    case "sys-star-color-clear": {
      if (!game.user.isGM || D.layer !== "system") return true;
      const targetActor = game.actors.get(D.sysId);
      const bid = t.closest("[data-edit-body]")?.dataset.editBody || D.body;
      const b = targetActor?.items.get(bid);
      if (b) { await b.update({ "system.starCustomColor": "" }); holoWake(); }
      return true;
    }
    case "sys-star-size-auto": {
      if (!game.user.isGM || D.layer !== "system") return true;
      const targetActor = game.actors.get(D.sysId);
      const bid = t.closest("[data-edit-body]")?.dataset.editBody || D.body;
      const b = targetActor?.items.get(bid);
      if (b) { await b.update({ "system.starSize": 0 }); holoWake(); }
      return true;
    }
    case "sys-primary-color-clear": {
      if (!game.user.isGM || D.sel?.kind !== "system") return true;
      const star = findPrimaryStar(game.actors.get(D.sel.id));
      if (star) { await star.update({ "system.starCustomColor": "" }); holoWake(); }
      return true;
    }
    case "sys-primary-size-auto": {
      if (!game.user.isGM || D.sel?.kind !== "system") return true;
      const star = findPrimaryStar(game.actors.get(D.sel.id));
      if (star) { await star.update({ "system.starSize": 0 }); holoWake(); }
      return true;
    }
    case "sys-rift-redraw": {
      if (!game.user.isGM || D.layer !== "system") return true;
      const targetActor = game.actors.get(D.sysId);
      const bid = t.dataset.id || t.closest("[data-edit-body]")?.dataset.editBody || D.body;
      const b = targetActor?.items.get(bid);
      if (b && b.system?.bodyType === "warpRift") {
        D.sysTool = "warpRift";
        D.riftRedrawId = b.id;
        D.riftBrushWidth = Math.max(22, Math.min(160, Math.round(Number(b.system?.riftWidth) || D.riftBrushWidth || 56)));
        ui.notifications?.info(`Режим кисти для «${b.name}»: зажмите ЛКМ на карте и проведите линию разлома.`);
        CB.refresh();
      }
      return true;
    }
    case "sys-rift-reset": {
      if (!game.user.isGM || D.layer !== "system") return true;
      const targetActor = game.actors.get(D.sysId);
      const bid = t.dataset.id || t.closest("[data-edit-body]")?.dataset.editBody || D.body;
      const b = targetActor?.items.get(bid);
      if (b && b.system?.bodyType === "warpRift") {
        if (D.riftRedrawId === b.id) D.riftRedrawId = "";
        await b.update({ "system.riftPath": [] });
        holoWake();
        CB.refresh();
      }
      return true;
    }
    case "sys-graveyard-reseed": {
      if (!game.user.isGM || D.layer !== "system") return true;
      const targetActor = game.actors.get(D.sysId);
      const bid = t.closest("[data-edit-body]")?.dataset.editBody || D.body;
      const b = targetActor?.items.get(bid);
      if (b) {
        const cur = normalizeGraveyardConfig(b.system?.graveyard, 1001);
        const nextSeed = Math.floor(100 + Math.random() * 998900);
        await b.update({
          "system.graveyard": {
            count: cur.count,
            spread: cur.spread,
            shape: cur.shape,
            seed: nextSeed,
            includeHulks: cur.includeHulks,
            mix: { ...cur.mix }
          }
        });
        holoWake();
        CB.refresh();
      }
      return true;
    }
    case "sys-body-del": {
      const targetActor = game.actors.get(D.sysId);
      const bid = t.dataset.id || D.body;
      if (targetActor && bid) await deleteSystemBody(targetActor, bid);
      return true;
    }
    case "sys-zone-add": {
      const targetActor = game.actors.get(t.dataset.sys || (D.layer === "system" ? D.sysId : D.sel?.id));
      if (targetActor && game.user.isGM) await openSystemZoneDialog(targetActor);
      return true;
    }
    case "sys-zone-edit": {
      const targetActor = game.actors.get(D.layer === "system" ? D.sysId : D.sel?.id);
      const zid = t.dataset.id || D.sysZoneId;
      if (targetActor && zid && game.user.isGM) await openSystemZoneDialog(targetActor, { zoneId: zid });
      return true;
    }
    case "sys-zone-del": {
      const targetActor = game.actors.get(D.layer === "system" ? D.sysId : D.sel?.id);
      const zid = t.dataset.id || D.sysZoneId;
      if (targetActor && zid && game.user.isGM) await deleteSystemZone(targetActor, zid);
      return true;
    }
    case "sys-zone-hide": {
      const targetActor = game.actors.get(D.layer === "system" ? D.sysId : D.sel?.id);
      const zid = t.dataset.id || D.sysZoneId;
      if (targetActor && zid && game.user.isGM) {
        const curZ = (targetActor.system?.systemZones || []).find(z => z?.id === zid);
        if (curZ) await updateSystemZoneField(targetActor, zid, "hidden", !curZ.hidden);
      }
      return true;
    }
    case "sys-zone-color-clear": {
      const targetActor = game.actors.get(D.layer === "system" ? D.sysId : D.sel?.id);
      const zid = t.dataset.id || D.sysZoneId;
      if (targetActor && zid && game.user.isGM) await updateSystemZoneField(targetActor, zid, "customColor", "");
      return true;
    }
    case "sys-add-moon": {
      const targetActor = game.actors.get(D.sysId);
      const host = targetActor?.items.get(t.dataset.host || D.body);
      if (targetActor && host && canHostSatellite(host)) {
        await openSystemPlaceBodyDialog(targetActor, {
          tool: "moon",
          bodyType: "moon",
          zone: host.system?.zone || "primaryBiosphere",
          parentId: host.id,
          asSatellite: true,
          hostBody: host,
          orbitAngle: Math.floor(Math.random() * 360),
          orbitOrder: 500
        });
      }
      return true;
    }
    case "sys-enter":
      if (D.sel?.kind === "system") await enterSystem(D.sel.id);
      return true;
    case "focus-body-sys": {
      const sid = t.dataset.id;
      if (!sid) return true;
      D.inspCollapsed = false;
      select("system", sid);
      const p = atlasRaw()?.pos?.[sid];
      if (p) centerOn(p, 600);
      return true;
    }
    case "world-center": {
      const w = (atlasRaw()?.worlds || []).find(x => x.id === D.sel?.id);
      if (w && Number.isFinite(w.x) && Number.isFinite(w.y)) centerOn([w.x, w.y], 1150);
      return true;
    }
    case "sv3d-tilt":
      system3DToggleTilt();
      t.classList.toggle("on");
      return true;
    case "sv3d-void-fx": {
      const stage = el.querySelector(".sv3d-stage");
      if (stage) toggleVoidFxPopover(stage);
      return true;
    }
    case "sv3d-export": {
      const targetActor = game.actors.get(D.layer === "system" ? D.sysId : D.sel?.id);
      if (!targetActor || targetActor.type !== "starSystem") return true;
      const sysShips = fleetList(RT.ctx?.A || getA()).filter(f => f.sys === targetActor.id && !f.inWarp);
      openSystemExportDialog(targetActor, {
        isGM: isGmView(),
        sectorName: RT.ctx?.sectorName || "",
        ships: sysShips
      });
      return true;
    }
    case "sys-exit":
      exitSystem();
      return true;
    case "sys-complete":
      if (sysA) await completeSystem(sysA);
      return true;
    case "complete-all":
      await completeAll();
      return true;
    case "sv-spin":
      D.spin = !D.spin;
      RT.svSig = "";
      CB.refresh();
      return true;
    case "sv-fit": {
      if (isHololithMode()) { system3DFit(); return true; }
      const host = el.querySelector(".sx-sysview");
      RT.svCam = { id: D.sysId, ...svFit(host) };
      applyCam(host);
      return true;
    }
    case "sv-zoom":
      if (isHololithMode()) system3DZoom(Number(t.dataset.z) || 1);
      else svZoom(el.querySelector(".sx-sysview"), Number(t.dataset.z) || 1);
      return true;
    case "body-back":
      D.body = null;
      D.sysZoneId = null;
      CB.refresh();
      return true;
    case "body-focus":
      if (D.body && isHololithMode()) system3DFocusBody(D.body, 520);
      return true;
    case "body-sheet": {
      const b = game.actors.get(D.sysId)?.items.get(D.body);
      if (b && !isGmView() && b.system?.signal && !b.system?.scouted) {
        ui.notifications?.info?.("Неопознанный сигнал — сначала проведите разведку ауспексом.");
        return true;
      }
      b?.sheet.render(true);
      return true;
    }
    case "body-journal": {
      const b = game.actors.get(D.sysId)?.items.get(D.body);
      const jUuid = b?.getFlag?.("warhammer-dbc", "journalUuid") || game.actors.get(D.sysId)?.system?.journalUuid;
      const doc = jUuid ? await fromUuid(jUuid) : null;
      if (doc?.parent?.sheet) doc.parent.sheet.render({ force: true, pageId: doc.id });
      else if (doc?.sheet) doc.sheet.render({ force: true });
      return true;
    }
    case "body-art-popout": {
      const src = t.dataset.src, title = t.dataset.title || "Локация";
      const V2 = foundry.applications?.apps?.ImagePopout || globalThis.ImagePopout;
      if (src && V2) new V2({ src, window: { title }, showTitle: true }).render({ force: true });
      return true;
    }
    case "body-scout":
    case "body-reveal": {
      const b = game.actors.get(D.sysId)?.items.get(D.body);
      if (b && game.user.isGM) await b.update(act === "body-scout" ? { "system.scouted": !b.system.scouted } : { "system.revealed": !b.system.revealed });
      return true;
    }
    case "body-auspex": {
      const sysActor = game.actors.get(D.sysId), b = sysActor?.items.get(D.body);
      const shipEntry = RT.ctx?.fleet?.find(sh => sh.canMove && sh.sys === D.sysId && !sh.inWarp);
      if (sysActor && b && shipEntry) { playAuspexPing(); await auspexScanBody(sysActor, b, shipEntry.actor, RT.ctx?.A); CB.refresh(); }
      return true;
    }
    case "sv3d-send-ship": {
      const shipEntry = RT.ctx?.fleet?.find(sh => sh.canMove && sh.sys === D.sysId && !sh.inWarp);
      const sysA2 = game.actors.get(D.sysId);
      if (shipEntry && sysA2 && D.body) {
        playWarpCue("in");
        if (game.user.isGM) await orbitShip({ A: getA(), saveAtlas }, shipEntry.id, sysA2, D.body);
        else {
          try { await fleetRequest("orbit", { ship: shipEntry.id, sys: D.sysId, body: D.body }); }
          catch (err) { console.error("warhammer-dbc | sv3d-send-ship:", err); }
        }
        CB.refresh();
      }
      return true;
    }
    case "sys-open":
      sysA?.sheet.render(true);
      return true;
    case "sys-center": {
      const p = atlasRaw()?.pos?.[D.sel?.id];
      if (p) centerOn(p, 600);
      return true;
    }
    case "sys-journal": {
      const jUuid = atlasRaw()?.flags?.[D.sel?.id]?.journal || sysA?.system?.journalUuid;
      const doc = jUuid ? await fromUuid(jUuid) : null;
      if (doc?.parent?.sheet) doc.parent.sheet.render({ force: true, pageId: doc.id });
      else if (doc?.sheet) doc.sheet.render({ force: true });
      return true;
    }
    case "sys-disc": {
      if (!sysA) return true;
      const L = CONST.DOCUMENT_OWNERSHIP_LEVELS;
      const open = (sysA.ownership?.default ?? 0) >= L.OBSERVER;
      await sysA.update({ "ownership.default": open ? L.NONE : L.OBSERVER, "system.discovered": !open });
      return true;
    }
    case "sys-prot":
      if (sysA) await sysA.update({ "system.inProtectorate": !sysA.system.inProtectorate });
      return true;
    case "sys-unplace": {
      if (sysA) {
        const A = getA();
        delete A.pos[sysA.id];
        A.routes = A.routes.filter(r => r.a !== sysA.id && r.b !== sysA.id);
        D.sel = null;
        await saveAtlas(A);
      }
      return true;
    }
    case "world-to-system":
      await worldToSystem(getA(), D.sel?.id);
      return true;
    default:
      return false;
  }
}
