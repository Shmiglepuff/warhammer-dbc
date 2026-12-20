// module/apps/sector/editor-wire/panel-fleet-actions.mjs
// Обработчики кликов панели картографа, относящиеся к флоту, курсам, разведке маршрутов и дальномеру.

import { executeCourse, moveShipFree, orbitShip, surveyRoute } from "../../sector-fleet.mjs";
import { WhDialog } from "../../../helpers/dialog.mjs";
import { esc } from "../../../helpers/html.mjs";
import {
  D, RT, CB, atlasRaw, saveAtlas, placeShipExclusive, purgeDeletedActor
} from "../state-storage.mjs";
import { inPoly } from "../geometry.mjs";
import { fleetRequest, activeCommandShip } from "../systems-ctx.mjs";
import { handleShipProtDock } from "../protectorate-tab.mjs";
import { centerOn, enterSystem, exitSystem } from "../map-render.mjs";
import { setCourse } from "../editor-map-actions.mjs";
import { playWarpCue } from "../holo-audio.mjs";

export async function execShipFreeMove(getA, shipActId) {
  const sid = shipActId();
  const A = getA();
  const plan = (A.plan?.ship === sid ? A.plan : null) || (D.plan?.ship === sid ? D.plan : null);
  if (!plan || !sid || !RT.ctx?.nodes) return;
  const path = plan.legs?.length ? [plan.legs[0].a, ...plan.legs.map(l => l.b)] : null;
  D.plan = null;
  D.course = null;
  playWarpCue("in");
  if (game.user.isGM) {
    await moveShipFree({ A, nodes: RT.ctx.nodes, saveAtlas }, plan.ship, plan.to, { path });
  } else {
    if (!game.users?.activeGM) {
      ui.notifications?.warn("Мастер вне сети — перемещение корабля требует активного Мастера.");
      return;
    }
    try {
      await fleetRequest("freeMove", { ship: plan.ship, to: plan.to, path });
      ui.notifications?.info(`Корабль направлен в «${RT.ctx.nodes[plan.to]?.name || "систему"}» (без проверки).`);
      CB.refresh();
    } catch (err) {
      console.error("warhammer-dbc | fleetRequest freeMove:", err);
      ui.notifications?.error("Не удалось переместить корабль.");
    }
  }
}

export async function moveShipFreeFromSelect(el, t, getA) {
  const sid = D.sel?.id;
  const toSysId = t.closest(".sx-ship-free")?.querySelector("[data-ship-move-sys]")?.value
    || el.querySelector("[data-ship-move-sys]")?.value;
  if (!sid || !toSysId || !RT.ctx?.nodes) return;
  D.plan = null;
  D.course = null;
  if (game.user.isGM) {
    await moveShipFree({ A: getA(), nodes: RT.ctx.nodes, saveAtlas }, sid, toSysId);
  } else {
    if (!game.users?.activeGM) {
      ui.notifications?.warn("Мастер вне сети — перемещение корабля требует активного Мастера.");
      return;
    }
    try {
      await fleetRequest("freeMove", { ship: sid, to: toSysId });
      ui.notifications?.info(`Корабль направлен в «${RT.ctx.nodes[toSysId]?.name || "систему"}» (без проверки).`);
      CB.refresh();
    } catch (err) {
      console.error("warhammer-dbc | fleetRequest freeMove:", err);
      ui.notifications?.error("Не удалось переместить корабль.");
    }
  }
}

export async function handleFleetPanelAction(act, { el, t, ev, getA, sysA, shipActId }) {
  switch (act) {
    case "route-survey": {
      if (D.sel?.kind === "route" && RT.ctx?.nodes) {
        await surveyRoute({ A: getA(), nodes: RT.ctx.nodes, saveAtlas }, D.sel.id);
        CB.refresh();
      }
      return true;
    }
    case "ruler-toggle":
      D.ruler = !D.ruler;
      if (!D.ruler) { D.rulerFrom = null; D.rulerTo = null; }
      CB.refresh();
      return true;
    case "ruler-clear":
      D.ruler = false;
      D.rulerFrom = null;
      D.rulerTo = null;
      CB.refresh();
      return true;
    case "ship-resupply-map":
    case "ship-repair-map":
      await handleShipProtDock(act, atlasRaw());
      return true;
    case "ship-place": {
      const id = el.querySelector("[data-ship-pick]")?.value;
      if (!id || !game.user.isGM || !sysA) return true;
      D.sel = { kind: "ship", id };
      await placeShipExclusive(id, sysA.id, "");
      return true;
    }
    case "helm-focus": {
      if (ev.target.closest?.("[data-helm-ship]")) return true;
      const sid = t.closest?.("[data-helm-id]")?.dataset.helmId || activeCommandShip(RT.ctx)?.id;
      if (!sid) return true;
      D.sel = { kind: "ship", id: sid };
      D.activeShip = sid;
      const e = atlasRaw()?.ships?.[sid];
      const p = e?.sys ? atlasRaw()?.pos?.[e.sys] : null;
      if (p) centerOn(p, 720);
      CB.refresh();
      return true;
    }
    case "helm-course": {
      const sid = t.closest?.("[data-helm-id]")?.dataset.helmId || activeCommandShip(RT.ctx)?.id;
      if (!sid) return true;
      D.activeShip = sid;
      D.course = D.course === sid ? null : sid;
      if (D.course && D.layer === "system") exitSystem(); else CB.refresh();
      return true;
    }
    case "sys-course-here": {
      const toSysId = D.sel?.kind === "system" ? D.sel.id : (D.layer === "system" ? D.sysId : null);
      const cmd = activeCommandShip(RT.ctx);
      if (!toSysId || !cmd) return true;
      if (D.layer === "system") exitSystem();
      await setCourse(cmd.id, toSysId, false);
      return true;
    }
    case "ship-course": {
      const sid = shipActId();
      if (!sid) return true;
      D.activeShip = sid;
      D.course = D.course === sid ? null : sid;
      if (D.course && D.layer === "system") exitSystem(); else CB.refresh();
      return true;
    }
    case "ship-uncourse": {
      const sid = shipActId(), A = getA();
      if (!sid) return true;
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
      return true;
    }
    case "ship-direct": {
      const sid = shipActId();
      const A = atlasRaw();
      const cur = (D.plan?.ship === sid ? D.plan : null) || (A.plan?.ship === sid ? A.plan : null);
      if (cur) await setCourse(cur.ship, cur.to, !cur.direct);
      return true;
    }
    case "ship-send": {
      const sid = shipActId();
      const pl = D.plan?.ship === sid ? D.plan : D.plan;
      if (pl) {
        if (!game.users?.activeGM) { ui.notifications.warn("Мастер вне сети — курс пока сохранён только у вас."); return true; }
        try {
          await fleetRequest("plan", { plan: pl });
          ui.notifications.info("Курс передан Мастеру.");
          D.plan = null;
          CB.refresh();
        } catch (err) {
          console.error("warhammer-dbc | fleetRequest plan:", err);
          ui.notifications?.error("Не удалось передать курс Мастеру.");
        }
      }
      return true;
    }
    case "ship-exec":
    case "ship-exec-one": {
      const sid = shipActId();
      const A = getA();
      const plan = (A.plan?.ship === sid ? A.plan : null) || (D.plan?.ship === sid ? D.plan : null);
      if (!plan || !game.user.isGM || !RT.ctx?.nodes) return true;
      D.plan = null;
      playWarpCue("in");
      await executeCourse({ A, nodes: RT.ctx.nodes, inPoly, saveAtlas }, plan.ship, plan, { singleLeg: act === "ship-exec-one" });
      return true;
    }
    case "ship-sheet":
      game.actors.get(D.sel?.id)?.sheet.render(true);
      return true;
    case "ship-goto": {
      const e = atlasRaw()?.ships?.[D.sel?.id];
      if (e?.sys) { const sid = D.sel.id; await enterSystem(e.sys); D.sel = { kind: "ship", id: sid }; CB.refresh(); }
      return true;
    }
    case "ship-hide": {
      const A = getA(), e = A.ships[D.sel?.id];
      if (e && game.user.isGM) { e.hidden = !e.hidden; await saveAtlas(A); }
      return true;
    }
    case "ship-remove": {
      const sid = D.sel?.id;
      const sh = sid ? game.actors.get(sid) : null;
      if (!game.user.isGM || !sid) return true;
      const removeFromMap = async () => {
        const A = getA();
        if (A.ships[sid]) {
          delete A.ships[sid];
          if (A.plan?.ship === sid) A.plan = null;
          D.sel = null;
          await saveAtlas(A);
        }
      };
      if (!sh) { await removeFromMap(); return true; }
      new WhDialog({
        title: `Убрать корабль — ${sh.name}`,
        content: `<p>Что сделать с кораблём <b>«${esc(sh.name)}»</b>?</p>
          <ul style="margin:6px 0 0 18px;font-size:12px;line-height:1.45">
            <li><b>Снять с карты</b> — убрать маркер с карты сектора (лист корабля останется в Актёрах).</li>
            <li><b>Удалить актёра корабля</b> — полностью удалить корабль с карты, из Протектората и из мира Foundry.</li>
          </ul>`,
        buttons: {
          mapOnly: {
            icon: '<i class="fa-solid fa-anchor-circle-xmark"></i>',
            label: "Снять с карты",
            callback: async () => {
              await removeFromMap();
              ui.notifications?.info(`Корабль «${sh.name}» снят с карты сектора.`);
            }
          },
          deleteActor: {
            icon: '<i class="fa-solid fa-trash"></i>',
            label: "Удалить актёра",
            callback: async () => {
              await purgeDeletedActor(sh);
              D.sel = null;
              await sh.delete();
              ui.notifications?.info(`Корабль «${sh.name}» полностью удалён.`);
              CB.refresh();
            }
          },
          cancel: { label: "Отмена" }
        },
        default: "mapOnly"
      }, { width: 480, classes: ["warhammer-dbc", "wh-sx-dlg"] }).render(true);
      return true;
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
      return true;
    }
    default:
      return false;
  }
}
