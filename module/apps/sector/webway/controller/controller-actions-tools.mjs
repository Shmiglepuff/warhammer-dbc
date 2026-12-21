// module/apps/sector/webway/controller/controller-actions-tools.mjs
// Генераторы, массовые операции, терминалы разведки, врата сектора и карманные системы Паутины.

import { esc } from "../../../../helpers/html.mjs";
import { WhDialog } from "../../../../helpers/dialog.mjs";
import { isActorVisibleInCurrentView } from "../../state-storage.mjs";
import { WEBWAY_STABILITY, generateSpecialTerritoryProfile } from "../webway-catalog.mjs";
import {
  blankWebway, makeWebwayId, canConnectNexusLink, pointInWebwayZone,
  revealTerminalIntel, autoCollectTerminalIntel
} from "../webway-model.mjs";
import { scanSectorGateCandidates } from "../webway-generator.mjs";
import {
  openWebwayGeneratorDialog, openSpecialTerritoryDialog,
  openCreateSectorGateDialog, generatePocketStarSystem, postWebwayChatCard
} from "../webway-dialogs.mjs";
import {
  ST, editableWebway, is3DActive, persistWebway, deleteItemFromWebway
} from "./controller-state.mjs";
import { jumpToMaterium, openPocket3D } from "./controller-hud.mjs";

/** Обработчик прикладных/генераторных и интеграционных команд Уровня 1. */
export async function handleWebwayToolsAction(act, el, _host, W, isGM) {
  switch (act) {
    case "open-generator": {
      if (!isGM) return true;
      openWebwayGeneratorDialog({
        ctx: ST.ctx,
        currentWebway: W,
        onGenerated: async nextW => {
          ST.sel = null;
          ST.cam2d = null;
          ST.cam3dFitted = false;
          await persistWebway(nextW);
          ui.notifications?.info(`Паутина сгенерирована: ${nextW.nodes.length} узлов, ${nextW.edges.length} коридоров, ${nextW.zones.length} зон.`);
        }
      });
      return true;
    }
    case "open-special": {
      if (!isGM) return true;
      openSpecialTerritoryDialog({
        onCreate: async prof => {
          const freshW = editableWebway();
          const [cx, cy] = is3DActive()
            ? ST.cam3d.worldToAtlas(ST.cam3d.tx, ST.cam3d.tz)
            : [ST.cam2d?.x ?? freshW.width * 0.5, ST.cam2d?.y ?? freshW.height * 0.5];
          const node = {
            id: makeWebwayId("wn"), kind: "special",
            x: Math.round(cx + (Math.random() - 0.5) * 140),
            y: Math.round(cy + (Math.random() - 0.5) * 120),
            z: Math.round(is3DActive() ? (ST.cam3d.ty || 0) : 0),
            name: prof.name, stability: prof.stability || "stable",
            owner: prof.owner || "abandoned", revealed: Boolean(ST.newRevealed !== false),
            special: {
              archetypeKey: prof.archetypeKey, category: prof.category, icon: prof.icon,
              color: prof.color, halls: prof.halls, mechanics: prof.mechanics, hook: prof.hook
            }
          };
          freshW.nodes.push(node);
          ST.sel = { kind: "node", id: node.id };
          await persistWebway(freshW);
          ui.notifications?.info(`Добавлена особая территория: ${prof.category} «${prof.name}».`);
        }
      });
      return true;
    }
    case "import-sector-gates": {
      if (!isGM) return true;
      const cands = scanSectorGateCandidates(ST.ctx?.systems || []);
      const existing = new Set(W.nodes.map(n => n.linkedSystemId).filter(Boolean));
      const toAdd = cands.filter(c => !existing.has(c.systemId)).slice(0, 8);
      if (!toAdd.length) {
        ui.notifications?.info("Все найденные врата и системы сектора уже связаны с Паутиной.");
        return true;
      }
      const wasEmpty = !W.nodes.length;
      const cx = W.width * 0.5, cy = W.height * 0.5;
      const rx = W.width * 0.36, ry = W.height * 0.34;
      toAdd.forEach((c, idx) => {
        const a = (idx / toAdd.length) * Math.PI * 2 - Math.PI * 0.5;
        W.nodes.push({
          id: makeWebwayId("wn"), kind: c.suggestedKind,
          x: Math.round(cx + Math.cos(a) * rx), y: Math.round(cy + Math.sin(a) * ry),
          z: 0,
          name: c.bodyName ? `${c.bodyName} (${c.systemName})` : `Врата ${c.systemName}`,
          stability: c.suggestedKind === "warpRift" ? "breached" : "stable",
          linkedSystemId: c.systemId, linkedBodyId: c.bodyId || "", revealed: Boolean(ST.newRevealed !== false)
        });
      });
      if (wasEmpty) { ST.cam3dFitted = false; ST.cam2d = null; }
      await persistWebway(W);
      ui.notifications?.info(`Импортировано точек входа из сектора: ${toAdd.length}.`);
      return true;
    }
    case "auto-link-nexuses": {
      if (!isGM) return true;
      const nexuses = W.nodes.filter(n => n.kind === "nexus");
      const gates = W.nodes.filter(n => n.kind === "webwayGate");
      if (!nexuses.length || !gates.length) {
        ui.notifications?.warn("Нужна хотя бы одна Нексус-зона и хотя бы одни Врата в Паутину (варп-разломы и дольмены не подключаются).");
        return true;
      }
      const pairSet = new Set(W.edges.map(e => e.a < e.b ? `${e.a}|${e.b}` : `${e.b}|${e.a}`));
      let added = 0;
      for (const nex of nexuses) {
        for (const g of gates) {
          if (!canConnectNexusLink(nex, g)) continue;
          const pk = nex.id < g.id ? `${nex.id}|${g.id}` : `${g.id}|${nex.id}`;
          if (pairSet.has(pk)) continue;
          pairSet.add(pk);
          W.edges.push({
            id: makeWebwayId("we"), a: nex.id, b: g.id, widthClass: "giant",
            stability: "stable", isNexusLink: true, revealed: false, bend: 26
          });
          added++;
        }
      }
      await persistWebway(W);
      ui.notifications?.info(`Создано скрытых Нексус-связей с Вратами в Паутину: ${added}.`);
      return true;
    }
    case "nexus-link-all": {
      if (!isGM) return true;
      const nex = W.nodes.find(n => n.id === el.dataset.id && n.kind === "nexus");
      if (!nex) return true;
      const gates = W.nodes.filter(n => canConnectNexusLink(nex, n));
      const pairSet = new Set(W.edges.map(e => e.a < e.b ? `${e.a}|${e.b}` : `${e.b}|${e.a}`));
      let added = 0;
      for (const g of gates) {
        const pk = nex.id < g.id ? `${nex.id}|${g.id}` : `${g.id}|${nex.id}`;
        if (pairSet.has(pk)) continue;
        pairSet.add(pk);
        W.edges.push({
          id: makeWebwayId("we"), a: nex.id, b: g.id, widthClass: "giant",
          stability: "stable", isNexusLink: true, revealed: false, bend: 24
        });
        added++;
      }
      await persistWebway(W);
      ui.notifications?.info(`К Нексусу подключено врат: ${added} (варп-разломы и дольмены исключены).`);
      return true;
    }
    case "sync-zone-stability": {
      if (!isGM) return true;
      const badZones = W.zones.filter(z => z.kind === "breached" || z.kind === "warpTear");
      const goodZones = W.zones.filter(z => z.kind === "stable");
      let changedNodes = 0, changedEdges = 0;
      const byId = new Map(W.nodes.map(n => [n.id, n]));
      for (const n of W.nodes) {
        if (n.kind === "warpRift") continue;
        const inBad = badZones.some(z => pointInWebwayZone(n.x, n.y, z));
        const inGood = goodZones.some(z => pointInWebwayZone(n.x, n.y, z));
        const nextSt = inBad ? "breached" : (inGood ? "stable" : n.stability);
        if (nextSt !== n.stability) { n.stability = nextSt; changedNodes++; }
      }
      for (const e of W.edges) {
        if (e.isNexusLink || e.stability === "sealed") continue;
        const nA = byId.get(e.a), nB = byId.get(e.b);
        if (!nA || !nB) continue;
        const mx = (nA.x + nB.x) * 0.5, my = (nA.y + nB.y) * 0.5;
        const inBad = badZones.some(z => pointInWebwayZone(mx, my, z))
          || nA.stability === "breached" || nB.stability === "breached";
        const inGood = !inBad && (goodZones.some(z => pointInWebwayZone(mx, my, z))
          || (nA.stability === "stable" && nB.stability === "stable"));
        const nextSt = inBad ? "breached" : (inGood ? "stable" : e.stability);
        if (nextSt !== e.stability) { e.stability = nextSt; changedEdges++; }
      }
      await persistWebway(W);
      ui.notifications?.info(`Стабильность синхронизирована с зонами (узлов: ${changedNodes}, коридоров: ${changedEdges}).`);
      return true;
    }
    case "reveal-all":
      if (!isGM) return true;
      for (const n of W.nodes) { n.revealed = true; n.gmOnly = false; }
      for (const e of W.edges) { if (!e.isNexusLink) { e.revealed = true; e.gmOnly = false; } }
      for (const z of W.zones) { z.revealed = true; z.gmOnly = false; }
      await persistWebway(W);
      ui.notifications?.info("Все обычные узлы, коридоры и зоны открыты игрокам (нексус-линии и обрывы тупиков сохранены в тайне).");
      return true;
    case "hide-all":
      if (!isGM) return true;
      for (const n of W.nodes) { n.revealed = false; n.scoutedByTerminal = false; n.deadEndRevealed = false; }
      for (const e of W.edges) { e.revealed = false; e.scoutedByTerminal = false; }
      for (const z of W.zones) { z.revealed = false; }
      await persistWebway(W);
      ui.notifications?.info("Вся Паутина скрыта под туманом войны.");
      return true;
    case "clear-webway": {
      if (!isGM) return true;
      if (W.nodes.length || W.edges.length || W.zones.length) {
        const ok = await WhDialog.confirm({
          title: "Очистить Паутину сектора?",
          content: `<p>Удалить все узлы (${W.nodes.length}), коридоры (${W.edges.length}) и зоны (${W.zones.length}) Паутины текущего сектора? Действие можно отменить через Undo.</p>`
        });
        if (!ok) return true;
      }
      ST.sel = null;
      ST.pathFrom = null;
      ST.pathTo = null;
      ST.pathResult = null;
      ST.cam2d = null;
      ST.cam3dFitted = false;
      await persistWebway(blankWebway());
      ui.notifications?.info("Карта Паутины текущего сектора очищена.");
      return true;
    }
    case "delete-selected":
      if (!isGM || !ST.sel) return true;
      deleteItemFromWebway(W, ST.sel.kind, ST.sel.id);
      if (ST.pathFrom === ST.sel.id || ST.pathTo === ST.sel.id) {
        ST.pathFrom = null; ST.pathTo = null; ST.pathResult = null;
      }
      ST.sel = null;
      await persistWebway(W);
      return true;
    case "term-collect": {
      if (!isGM) return true;
      const n = W.nodes.find(x => x.id === el.dataset.id && x.kind === "terminal");
      if (!n) return true;
      const hops = Math.max(1, Math.min(4, Number(el.dataset.hops) || 2));
      const { nodeIds, edgeIds } = autoCollectTerminalIntel(W, n.id, hops);
      n.intelNodeIds = nodeIds;
      n.intelEdgeIds = edgeIds;
      await persistWebway(W);
      ui.notifications?.info(`Терминал собрал разведданные (${hops} перех.): ${edgeIds.length} кор., ${nodeIds.length} узл.`);
      return true;
    }
    case "term-toggle-edge": {
      if (!isGM) return true;
      const n = W.nodes.find(x => x.id === el.dataset.id && x.kind === "terminal");
      const eid = el.dataset.edge;
      if (!n || !eid) return true;
      const eSet = new Set(n.intelEdgeIds || []);
      if (el.checked) eSet.add(eid);
      else eSet.delete(eid);
      // Пересчитываем привязанные узлы строго из актуальных отмеченных коридоров (без сирот, тупиков и gmOnly)
      const byId = new Map(W.nodes.map(x => [x.id, x]));
      const nSet = new Set();
      for (const e of W.edges) {
        if (!eSet.has(e.id) || e.isNexusLink) continue;
        const a = byId.get(e.a), b = byId.get(e.b);
        if (a && a.id !== n.id && !a.deadEnd && !a.gmOnly) nSet.add(a.id);
        if (b && b.id !== n.id && !b.deadEnd && !b.gmOnly) nSet.add(b.id);
      }
      n.intelEdgeIds = [...eSet];
      n.intelNodeIds = [...nSet];
      await persistWebway(W);
      return true;
    }
    case "term-grant": {
      if (!isGM) return true;
      const res = revealTerminalIntel(W, el.dataset.id);
      await persistWebway(W);
      ui.notifications?.info(`Игрокам переданы разведданные терминала: открыто коридоров — ${res.edgesRevealed}, узлов — ${res.nodesRevealed}.`);
      return true;
    }
    case "term-chat": {
      if (!isGM) return true;
      const n = W.nodes.find(x => x.id === el.dataset.id && x.kind === "terminal");
      if (!n) return true;
      const byId = new Map(W.nodes.map(x => [x.id, x]));
      const names = (n.intelNodeIds || []).map(id => byId.get(id)?.name).filter(Boolean);
      await postWebwayChatCard({
        title: `Разведданные: ${n.name}`,
        subtitle: "Терминал Паутины · Дешифровка маршрутов",
        badges: [`Коридоров: ${(n.intelEdgeIds || []).length}`, `Узлов: ${names.length}`],
        lines: [
          names.length
            ? `<b>Считанные ориентиры:</b> ${names.map(x => esc(x)).join(", ")}.`
            : "Навигационный кристалл передал схему ближайших переходов.",
          "Оставшиеся ответвления и возможные тупики придётся исследовать лично."
        ]
      });
      return true;
    }
    case "jump-materium": {
      const n = W.nodes.find(x => x.id === el.dataset.id);
      jumpToMaterium(n);
      return true;
    }
    case "create-sector-gate": {
      if (!isGM) return true;
      const n = W.nodes.find(x => x.id === el.dataset.id);
      if (!n) return true;
      const targetNodeId = n.id;
      openCreateSectorGateDialog({
        node: n, ctx: ST.ctx,
        onCreated: async worldEntry => {
          const freshW = editableWebway();
          const fn = freshW.nodes.find(x => x.id === targetNodeId);
          if (fn) fn.linkedWorldId = worldEntry.id;
          await persistWebway(freshW, {
            mutateAtlas: A => {
              A.worlds = Array.isArray(A.worlds) ? [...A.worlds, worldEntry] : [worldEntry];
            }
          });
          ui.notifications?.info(`На карте сектора созданы уникальные врата «${worldEntry.name}» (${worldEntry.x}, ${worldEntry.y}).`);
        }
      });
      return true;
    }
    case "gen-pocket-sys": {
      if (!isGM) return true;
      const n = W.nodes.find(x => x.id === el.dataset.id && x.kind === "pocket");
      if (!n) return true;
      const actor = await generatePocketStarSystem({ node: n, sectorName: ST.ctx?.sectorName || "Паутина" });
      if (actor) {
        n.pocketSystemId = actor.id;
        await persistWebway(W);
      }
      return true;
    }
    case "open-pocket-3d": {
      const n = W.nodes.find(x => x.id === el.dataset.id && x.kind === "pocket");
      await openPocket3D(n);
      return true;
    }
    case "pocket-constructor": {
      if (!isGM) return true;
      const n = W.nodes.find(x => x.id === el.dataset.id && x.kind === "pocket");
      const actor = n?.pocketSystemId ? game.actors?.get?.(n.pocketSystemId) : null;
      if (!actor) return true;
      const { openGenerateSystemDialog } = await import("../../../../sheets/star-system/generator-dialog.mjs");
      openGenerateSystemDialog(actor);
      return true;
    }
    case "open-pocket-sheet": {
      const n = W.nodes.find(x => x.id === el.dataset.id && x.kind === "pocket");
      const actor = n?.pocketSystemId ? game.actors?.get?.(n.pocketSystemId) : null;
      if (actor && ((isGM && !ST.asPlayer) || isActorVisibleInCurrentView(actor, 2))) {
        actor.sheet?.render?.(true);
      }
      return true;
    }
    case "reroll-special": {
      if (!isGM) return true;
      const n = W.nodes.find(x => x.id === el.dataset.id && x.kind === "special");
      if (!n) return true;
      const prof = generateSpecialTerritoryProfile(n.special?.archetypeKey || "", Math.random);
      n.name = prof.name;
      n.owner = prof.owner;
      n.special = {
        archetypeKey: prof.archetypeKey, category: prof.category, icon: prof.icon,
        color: prof.color, halls: prof.halls, mechanics: prof.mechanics, hook: prof.hook
      };
      await persistWebway(W);
      return true;
    }
    case "special-chat": {
      if (!isGM) return true;
      const n = W.nodes.find(x => x.id === el.dataset.id && x.kind === "special");
      if (!n?.special) return true;
      await postWebwayChatCard({
        title: n.name,
        subtitle: `Особая территория Паутины · ${n.special.category}`,
        badges: [WEBWAY_STABILITY[n.stability]?.label || "Стабильная"],
        lines: [
          n.special.halls?.length ? `<b>Ключевые залы:</b> ${n.special.halls.map(h => esc(h)).join(" · ")}` : "",
          n.special.mechanics ? `<b>Эффект:</b> ${esc(n.special.mechanics)}` : ""
        ].filter(Boolean)
      });
      return true;
    }
    default:
      return false;
  }
}
