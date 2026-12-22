// module/apps/sector/editor-wire/panel-forms.mjs
// Делегирование событий change, submit, keydown и live-input фильтров/ползунков панели картографа.

import {
  NS, D, CB, atlas, atlasRaw, saveAtlas, rid,
  atlasSize, activeAtlasMeta, setActiveAtlas
} from "../state-storage.mjs";
import { blobPoly } from "../geometry.mjs";
import { handleProtChange, handleProtSubmit } from "../protectorate-tab.mjs";
import {
  cancelViewAnim, centerOn, toolHint,
  holoSetVisualPreview, holoInvalidateVisual, holoSetZoneDensityPreview, holoSetDragPreview, holoWake
} from "../map-render.mjs";
import { safeAsync } from "../editor-dialogs.mjs";
import { editSel, doSearch } from "../editor-map-actions.mjs";
import { updateSystemZoneField } from "../system-editor.mjs";
import { isAtlasLabelLocked } from "../overlay2d/primitives.mjs";
import { normalizeStarHex, normalizeStarSize, starSizeLabel } from "../../../constants/star-appearance.mjs";
import { STAR_CONFIGS } from "../../../constants/star-system.mjs";
import {
  GRAVEYARD_PRESETS, WRECK_FACTION_ORDER, normalizeGraveyardConfig
} from "../../../constants/star-system-extended.mjs";
import { findPrimaryStar } from "./panel-system-actions.mjs";

export function wirePanelFormEvents(el) {
  el.addEventListener("change", safeAsync("change", async ev => {
    if (await handleProtChange(ev.target)) return;
    if (ev.target.matches?.("[data-helm-ship]")) {
      const sid = ev.target.value;
      if (sid) {
        D.activeShip = sid;
        D.sel = { kind: "ship", id: sid };
        D.course = null;
        const e = atlasRaw()?.ships?.[sid];
        const p = e?.sys ? atlasRaw()?.pos?.[e.sys] : null;
        if (p) centerOn(p, 760);
        CB.refresh();
      }
      return;
    }
    if (ev.target.dataset.act === "atlas-switch") {
      cancelViewAnim();
      setActiveAtlas(ev.target.value);
      CB.refresh();
      return;
    }
    if (ev.target.dataset.act === "layer-opt") {
      const lk = ev.target.dataset.layer;
      if (lk) {
        (D.layers ??= { routes: true, labels: true, subsectors: true, zones: true, grid: true, ships: true })[lk] = !!ev.target.checked;
        holoWake();
        CB.refresh();
      }
      return;
    }
    if (ev.target.dataset.act === "archive-role") {
      D.archiveRole = ev.target.value || "";
      CB.refresh();
      return;
    }
    if (ev.target.dataset.act === "node-era-status") {
      if (!game.user.isGM) return;
      const eid = ev.target.dataset.eraId, nid = ev.target.dataset.nodeId;
      const A = atlas();
      const er = (A.eras || []).find(x => x.id === eid);
      if (er && nid) {
        (er.systemStates ??= {})[nid] = ev.target.value || "intact";
        await saveAtlas(A);
        holoInvalidateVisual();
      }
      return;
    }
    const eraF = ev.target.dataset.eraF;
    if (eraF) {
      if (!game.user.isGM) return;
      const eid = ev.target.dataset.eraId;
      const A = atlas();
      const er = (A.eras || []).find(x => x.id === eid);
      if (er) {
        er[eraF] = ev.target.type === "range" ? Number(ev.target.value) : ev.target.value;
        await saveAtlas(A);
        holoInvalidateVisual();
      }
      return;
    }
    const visF = ev.target.dataset.visF;
    if (visF) {
      if (!game.user.isGM) return;
      const A = atlas();
      const val = ev.target.type === "checkbox" ? ev.target.checked
        : (ev.target.type === "range" || ev.target.type === "number") ? Number(ev.target.value)
          : ev.target.value;
      A.visual = { ...(A.visual || {}), [visF]: val };
      await saveAtlas(A);
      holoInvalidateVisual();
      return;
    }
    const sysZoneF = ev.target.dataset.syszoneF;
    if (sysZoneF && game.user.isGM && D.layer === "system") {
      const actor = game.actors.get(D.sysId);
      const zid = ev.target.closest("[data-edit-syszone]")?.dataset.editSyszone || D.sysZoneId;
      if (actor && zid) {
        const val = ev.target.type === "checkbox" ? !!ev.target.checked
          : (ev.target.type === "number" || ev.target.type === "range" || sysZoneF === "intensity") ? Number(ev.target.value)
            : ev.target.value;
        await updateSystemZoneField(actor, zid, sysZoneF, val);
      }
      return;
    }
    const sysActorF = ev.target.dataset.sysActorF;
    if (sysActorF && game.user.isGM && D.layer === "system") {
      const actor = game.actors.get(D.sysId);
      if (actor && sysActorF === "binaryInteraction") {
        const mode = String(ev.target.value || "none");
        const g0Stars = actor.items.filter(i => i.type === "celestialBody" && i.system?.bodyType === "star" && (Number(i.system?.starGroup) || 0) === 0);
        const patch = { "system.binaryInteraction": mode };
        if (g0Stars.length === 2 && actor.items.filter(i => i.type === "celestialBody" && i.system?.bodyType === "star").length === 2) {
          patch["system.starConfig"] = mode !== "none" ? STAR_CONFIGS.mergingBinary : STAR_CONFIGS.closeBinary;
        }
        await actor.update(patch);
        holoWake();
        CB.refresh();
      }
      return;
    }
    if (ev.target.dataset.gyPreset !== undefined && game.user.isGM && D.layer === "system") {
      const preset = GRAVEYARD_PRESETS[ev.target.value];
      const actor = game.actors.get(D.sysId);
      const bid = ev.target.closest("[data-edit-body]")?.dataset.editBody || D.body;
      const b = actor?.items.get(bid);
      if (preset && b) {
        const curSeed = Number(b.system?.graveyard?.seed) || Math.floor(1000 + Math.random() * 8999);
        await b.update({
          "system.graveyard": {
            count: preset.count,
            spread: preset.spread,
            shape: preset.shape,
            seed: curSeed,
            includeHulks: !!preset.includeHulks,
            mix: { ...preset.mix }
          }
        });
        holoWake();
        CB.refresh();
      }
      return;
    }
    const gyF = ev.target.dataset.gyF;
    const gyMixK = ev.target.dataset.gyMix;
    if ((gyF || gyMixK) && game.user.isGM && D.layer === "system") {
      const actor = game.actors.get(D.sysId);
      const bid = ev.target.closest("[data-edit-body]")?.dataset.editBody || D.body;
      const b = actor?.items.get(bid);
      if (b) {
        const cur = normalizeGraveyardConfig(b.system?.graveyard, 1001);
        const next = {
          count: cur.count,
          spread: cur.spread,
          shape: cur.shape,
          seed: cur.seed,
          includeHulks: cur.includeHulks,
          mix: { ...cur.mix }
        };
        if (gyF === "count") next.count = Math.max(3, Math.min(80, Math.round(Number(ev.target.value) || 18)));
        else if (gyF === "spread") next.spread = Math.max(24, Math.min(240, Math.round(Number(ev.target.value) || 72)));
        else if (gyF === "shape") next.shape = String(ev.target.value || "cluster");
        else if (gyF === "includeHulks") next.includeHulks = !!ev.target.checked;
        else if (gyMixK && WRECK_FACTION_ORDER.includes(gyMixK)) {
          next.mix[gyMixK] = Math.max(0, Math.min(100, Math.round(Number(ev.target.value) || 0)));
        }
        await b.update({ "system.graveyard": next });
        holoWake();
        CB.refresh();
      }
      return;
    }
    const bodyF = ev.target.dataset.bodyF;
    if (bodyF && game.user.isGM && D.layer === "system") {
      const actor = game.actors.get(D.sysId);
      const bid = ev.target.closest("[data-edit-body]")?.dataset.editBody || D.body;
      const b = actor?.items.get(bid);
      if (b) {
        if (bodyF === "name") {
          const nm = String(ev.target.value || "").trim();
          if (nm) await b.update({ name: nm });
        } else if (bodyF === "starGroup") {
          await b.update({ "system.starGroup": Math.max(0, Math.min(2, Number(ev.target.value) || 0)) });
          holoWake();
        } else if (bodyF === "starSize") {
          await b.update({ "system.starSize": normalizeStarSize(ev.target.value) });
          holoWake();
        } else if (bodyF === "starColorPreset") {
          const val = String(ev.target.value || "");
          await b.update(val
            ? { "system.starColorPreset": val, "system.starCustomColor": "" }
            : { "system.starColorPreset": "" });
          holoWake();
        } else if (bodyF === "starCustomColor") {
          const hex = normalizeStarHex(ev.target.value);
          if (hex) {
            await b.update({ "system.starCustomColor": hex, "system.starColorPreset": "" });
            holoWake();
          }
        } else if (bodyF === "starClass") {
          await b.update({ "system.starClass": ev.target.value });
          holoWake();
        } else if (bodyF === "riftTier") {
          await b.update({ "system.riftTier": Math.max(1, Math.min(3, Math.round(Number(ev.target.value) || 2))) });
          holoWake();
        } else if (bodyF === "riftWidth") {
          const w = Math.max(22, Math.min(160, Math.round(Number(ev.target.value) || 56)));
          D.riftBrushWidth = w;
          await b.update({ "system.riftWidth": w });
          holoWake();
        } else if (bodyF === "riftPalette") {
          await b.update({ "system.riftPalette": String(ev.target.value || "cicatrix") });
          holoWake();
        } else if (bodyF === "worldClass") {
          const val = String(ev.target.value || "");
          await b.update({ "system.worldClass": val });
          holoWake();
        } else if (bodyF === "shattered") {
          if (b.system.worldClass === "shattered") { ev.target.checked = true; return; }
          await b.update({ "system.shattered": !!ev.target.checked });
          holoWake();
        } else if (bodyF === "bodySize") {
          await b.update({ "system.bodySize": String(ev.target.value || "") });
          holoWake();
        } else if (bodyF === "sectorModel") {
          await b.update({ "flags.warhammer-dbc.sectorModel": ev.target.value, "flags.warhammer-dbc.sectorModelManual": true });
        } else if (ev.target.type === "checkbox") {
          await b.update({ [`system.${bodyF}`]: !!ev.target.checked });
        } else {
          await b.update({ [`system.${bodyF}`]: ev.target.value });
        }
      }
      return;
    }
    const f = ev.target.dataset.f, sf = ev.target.dataset.sysF, fl = ev.target.dataset.flag, secF = ev.target.dataset.sectorF;
    if (f === "search") { await doSearch(ev.target.value); return; }
    if (!game.user.isGM) return;
    if (f === "mapW" || f === "mapH" || f === "resizeMode") return;
    if (sf && D.sel?.kind === "system") {
      const a = game.actors.get(D.sel.id);
      if (a) {
        if (sf === "name") {
          const nm = String(ev.target.value || "").trim();
          if (nm) await a.update({ name: nm });
        } else if (sf === "starClass") {
          const star = findPrimaryStar(a);
          if (star) { await star.update({ "system.starClass": ev.target.value }); holoWake(); }
        } else if (sf === "starSize") {
          const star = findPrimaryStar(a);
          if (star) { await star.update({ "system.starSize": normalizeStarSize(ev.target.value) }); holoWake(); }
        } else if (sf === "starColorPreset") {
          const star = findPrimaryStar(a);
          const val = String(ev.target.value || "");
          if (star) {
            await star.update(val
              ? { "system.starColorPreset": val, "system.starCustomColor": "" }
              : { "system.starColorPreset": "" });
            holoWake();
          }
        } else if (sf === "starCustomColor") {
          const star = findPrimaryStar(a);
          const hex = normalizeStarHex(ev.target.value);
          if (star && hex) {
            await star.update({ "system.starCustomColor": hex, "system.starColorPreset": "" });
            holoWake();
          }
        } else if (sf === "discovered") {
          const L = CONST.DOCUMENT_OWNERSHIP_LEVELS;
          await a.update({ "ownership.default": ev.target.checked ? L.OBSERVER : L.NONE, "system.discovered": ev.target.checked });
        } else if (sf === "inProtectorate") {
          await a.update({ "system.inProtectorate": ev.target.checked });
        } else if (sf === "sectorModel") {
          await a.update({ "flags.warhammer-dbc.sectorModel": ev.target.value });
          holoWake();
        } else if (sf === "binaryInteraction") {
          const mode = String(ev.target.value || "none");
          const g0Stars = a.items.filter(i => i.type === "celestialBody" && i.system?.bodyType === "star" && (Number(i.system?.starGroup) || 0) === 0);
          const allStars = a.items.filter(i => i.type === "celestialBody" && i.system?.bodyType === "star");
          const patch = { "system.binaryInteraction": mode };
          if (g0Stars.length === 2 && allStars.length === 2) {
            patch["system.starConfig"] = mode !== "none" ? STAR_CONFIGS.mergingBinary : STAR_CONFIGS.closeBinary;
          }
          await a.update(patch);
          holoWake();
        } else {
          await a.update({ [`system.${sf}`]: ev.target.value });
        }
      }
      return;
    }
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
    if (f === "labelCurve" || f === "labelAngle" || f === "curve" || f === "angle") {
      if (isAtlasLabelLocked(atlasRaw(), D.sel.kind, D.sel.id)) return;
      holoSetDragPreview(null);
    }
    const val = ev.target.type === "checkbox" ? ev.target.checked : ev.target.type === "range" ? Number(ev.target.value) : ev.target.value;
    if (f === "labelLocked" && val) holoSetDragPreview(null);
    await editSel(atlas(), f, val);
  }));

  el.addEventListener("submit", safeAsync("submit", async ev => {
    const form = ev.target.closest?.("form[data-pform]");
    if (!form) return;
    ev.preventDefault();
    await handleProtSubmit(form);
  }));

  el.addEventListener("keydown", safeAsync("search-enter", async ev => { if (ev.target.dataset?.f === "search" && ev.key === "Enter") await doSearch(ev.target.value); }));

  el.addEventListener("input", ev => {
    if (ev.target.dataset?.act === "archive-search") {
      D.archiveQ = ev.target.value || "";
      const q = D.archiveQ.trim().toLowerCase();
      let totalVis = 0;
      el.querySelectorAll(".sx-archive .sx-ar-grp").forEach(g => {
        const searchOnly = g.classList.contains("is-search-only");
        if (searchOnly && !q) {
          g.style.display = "none";
          return;
        }
        let n = 0;
        g.querySelectorAll(".sx-ar-item").forEach(r => {
          const on = !q || (r.dataset.q || "").includes(q);
          const wrap = r.closest(".sx-ar-item-wrap") || r;
          wrap.style.display = on ? "" : "none";
          if (on) n++;
        });
        g.style.display = n ? "" : "none";
        const badge = g.querySelector(".sx-ar-gh em");
        if (badge) badge.textContent = String(n);
        totalVis += n;
      });
      const emptyEl = el.querySelector(".sx-archive .sx-ar-empty");
      if (emptyEl) emptyEl.style.display = totalVis ? "none" : "";
      return;
    }
    if (ev.target.dataset?.act === "brush-width") {
      D.brushWidth = Math.max(28, Math.min(160, Number(ev.target.value) || 56));
      const bEl = ev.target.closest(".sx-ed-width")?.querySelector(".sx-ed-wrow b");
      if (bEl) bEl.textContent = `${Math.round(D.brushWidth)} px`;
      const hEl = el.querySelector(".sx-hint");
      if (hEl) hEl.innerHTML = toolHint();
      return;
    }
    if (ev.target.dataset?.act === "zone-density") {
      D.zoneDensity = Math.max(0.15, Math.min(2.2, Number(ev.target.value) || 1.0));
      const bEl = ev.target.closest(".sx-ed-dens")?.querySelector(".sx-ed-wrow b");
      if (bEl) bEl.textContent = `${Math.round(D.zoneDensity * 100)}%`;
      return;
    }
    if (ev.target.dataset?.f === "density" && D.sel?.kind === "zone" && game.user?.isGM) {
      const val = Math.max(0.15, Math.min(2.2, Number(ev.target.value) || 1.0));
      D.zoneDensity = val;
      const bEl = ev.target.closest(".sx-zone-dens")?.querySelector(".sx-ed-wrow b");
      if (bEl) bEl.textContent = `${Math.round(val * 100)}%`;
      holoSetZoneDensityPreview(D.sel.id, val);
      return;
    }
    if ((ev.target.dataset?.f === "labelCurve" || ev.target.dataset?.f === "curve") && D.sel && game.user?.isGM) {
      if (isAtlasLabelLocked(atlasRaw(), D.sel.kind, D.sel.id)) return;
      const val = Math.max(-110, Math.min(110, Math.round(Number(ev.target.value) || 0)));
      const bEl = ev.target.closest(".sx-lbl-pose")?.querySelector(`[data-lbl-readout="${ev.target.dataset.f}"]`);
      if (bEl) bEl.textContent = val > 0 ? `+${val}` : String(val);
      holoSetDragPreview({ mode: "label-curve", kind: D.sel.kind, id: D.sel.id, curve: val });
      return;
    }
    if ((ev.target.dataset?.f === "labelAngle" || ev.target.dataset?.f === "angle") && D.sel && game.user?.isGM) {
      if (isAtlasLabelLocked(atlasRaw(), D.sel.kind, D.sel.id)) return;
      const val = Math.max(-180, Math.min(180, Math.round(Number(ev.target.value) || 0)));
      const bEl = ev.target.closest(".sx-lbl-pose")?.querySelector(`[data-lbl-readout="${ev.target.dataset.f}"]`);
      if (bEl) bEl.textContent = `${val}°`;
      holoSetDragPreview({ mode: "label-rot", kind: D.sel.kind, id: D.sel.id, angle: val });
      return;
    }
    if (ev.target.dataset?.act === "sys-rift-brush-w") {
      D.riftBrushWidth = Math.max(22, Math.min(160, Math.round(Number(ev.target.value) || 56)));
      const out = el.querySelector("[data-sys-rift-brush-out]");
      if (out) out.textContent = String(D.riftBrushWidth);
      const hEl = el.querySelector(".sx-hint");
      if (hEl) hEl.innerHTML = toolHint();
      return;
    }
    if (ev.target.dataset?.bodyF === "riftWidth") {
      const out = ev.target.closest(".sx-fld")?.querySelector("[data-rift-width-readout]");
      if (out) out.textContent = String(ev.target.value);
      return;
    }
    if (ev.target.dataset?.gyF === "count" || ev.target.dataset?.gyF === "spread") {
      const out = ev.target.closest(".sx-gy-panel")?.querySelector(`[data-gy-readout="${ev.target.dataset.gyF}"]`);
      if (out) out.textContent = String(ev.target.value);
      return;
    }
    if (ev.target.dataset?.gyMix) {
      const panel = ev.target.closest(".sx-gy-panel");
      if (panel) {
        const mix = {};
        for (const fk of WRECK_FACTION_ORDER) {
          mix[fk] = Number(panel.querySelector(`[data-gy-mix="${fk}"]`)?.value) || 0;
        }
        const norm = normalizeGraveyardConfig({ mix });
        for (const fk of WRECK_FACTION_ORDER) {
          const bEl = panel.querySelector(`[data-gy-pct="${fk}"]`);
          if (bEl) bEl.textContent = `${norm.pcts[fk]}%`;
          const seg = panel.querySelector(`[data-gy-seg="${fk}"]`);
          if (seg) seg.style.flex = String(norm.pcts[fk] || 0);
        }
      }
      return;
    }
    if (ev.target.dataset?.bodyF === "starSize" || ev.target.dataset?.sysF === "starSize") {
      const n = normalizeStarSize(ev.target.value);
      const fld = ev.target.closest(".sx-fld");
      const out = fld?.querySelector("[data-star-size-readout]");
      const clsSel = ev.target.closest(".sx-sys-ed-sel, .ix-body")?.querySelector('[data-body-f="starClass"], [data-sys-f="starClass"]');
      const cls = clsSel?.value || "yellowDwarf";
      if (out && n > 0) out.textContent = `${n}/10 · ${starSizeLabel(n, cls)}`;
      return;
    }
    const visF = ev.target.dataset?.visF;
    if (!visF || !game.user?.isGM) return;
    const isRng = ev.target.type === "range";
    const val = isRng ? Number(ev.target.value) : ev.target.value;
    if (isRng) {
      const em = ev.target.closest(".sx-vis-rng")?.querySelector("em");
      if (em) em.textContent = (visF === "tilt" || visF === "yaw") ? `${Math.round(val)}°` : `${Math.round(val * 100)}%`;
    }
    holoSetVisualPreview({ [visF]: val });
  });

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
