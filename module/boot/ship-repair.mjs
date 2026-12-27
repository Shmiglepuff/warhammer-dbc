// module/boot/ship-repair.mjs
// Одноразовая безопасная авто-починка кораблей мира при загрузке ГМа:
//  1) связывает прототип и размещённые токены кораблей игроков (shipRelation === "player" или default ownership = Owner);
//  2) восстанавливает дуги установленных орудий без позиции (последствие старого world-sync v0.6.0–v0.7.0)
//     с учётом Location Requirements и симметричной раскладки дубликатов по бортам.

import {
  SHIP_WEAPON_ARCS,
  WC_ORDER,
  isShipComponentInstalled,
  parseWeaponCapacity,
  parseWeaponLocationArcs
} from "../constants/ship.mjs";
import { esc } from "../helpers/html.mjs";

export const SHIP_ARC_LINK_REPAIR_VERSION = 1;
const SETTING_KEY = "shipArcLinkRepairVersion";

function _itemsArray(actor) {
  if (!actor?.items) return [];
  if (Array.isArray(actor.items)) return actor.items;
  return [...(actor.items.values?.() ?? actor.items ?? [])];
}

/**
 * Чистый расчёт плана авто-починки одного корабля (удобно тестировать без Foundry).
 * @param {object} ship — Actor типа "ship"
 * @param {Array<{sceneId:string, sceneName?:string, id:string, actorId:string, actorLink?:boolean}>} sceneTokens
 */
export function planShipAutoRepair(ship, sceneTokens = []) {
  const out = { linkPrototype: false, tokenLinks: [], weaponUpdates: [] };
  if (!ship || ship.type !== "ship") return out;

  const isPlayerShip = ship.system?.shipRelation === "player"
    || Number(ship.ownership?.default) >= 3;
  if (isPlayerShip) {
    if (!ship.prototypeToken?.actorLink) out.linkPrototype = true;
    for (const tok of sceneTokens) {
      if (tok && tok.actorId === (ship.id ?? ship._id) && !tok.actorLink) {
        out.tokenLinks.push({
          sceneId: tok.sceneId,
          sceneName: tok.sceneName || "",
          tokenId: tok.id
        });
      }
    }
  }

  const installed = _itemsArray(ship).filter(i => isShipComponentInstalled(i));
  const hull = installed.find(i => i.system?.kind === "hull");
  if (!hull) return out;

  const cap = parseWeaponCapacity(hull.system?.hull?.weaponCapacity || "");
  const used = { prow: 0, dorsal: 0, port: 0, star: 0, keel: 0 };
  const nameCountsByArc = Object.fromEntries(WC_ORDER.map(k => [k, new Map()]));
  const normName = (n) => String(n || "").trim().toLowerCase();

  const unassigned = [];
  for (const it of installed) {
    if (it.system?.kind !== "weapon" || it.system?.weapon?.wType === "bay") continue;
    const arc = it.system.weapon?.arc || "";
    if (WC_ORDER.includes(arc)) {
      used[arc]++;
      const nm = normName(it.name);
      nameCountsByArc[arc].set(nm, (nameCountsByArc[arc].get(nm) || 0) + 1);
    } else {
      unassigned.push({
        id: it.id ?? it._id,
        name: it.name || "",
        allowed: parseWeaponLocationArcs(it.system)
      });
    }
  }
  if (!unassigned.length) return out;

  // Сначала расставляем наиболее ограниченные орудия (с Location Requirements), затем свободные.
  unassigned.sort((a, b) => {
    const aHas = a.allowed.length > 0 ? 0 : 1;
    const bHas = b.allowed.length > 0 ? 0 : 1;
    if (aHas !== bHas) return aHas - bHas;
    if (a.allowed.length !== b.allowed.length) return a.allowed.length - b.allowed.length;
    return a.name.localeCompare(b.name, "ru") || String(a.id).localeCompare(String(b.id));
  });

  for (const w of unassigned) {
    const pool = (w.allowed.length ? w.allowed : WC_ORDER).filter(arc => (cap[arc] || 0) > used[arc]);
    if (!pool.length) continue;
    const nm = normName(w.name);
    // Выбираем дугу с минимумом одноимённых орудий (чтобы пары симметрично ложились на ЛБ и ПБ),
    // затем с наибольшим числом свободных слотов.
    pool.sort((a, b) => {
      const ca = nameCountsByArc[a].get(nm) || 0;
      const cb = nameCountsByArc[b].get(nm) || 0;
      if (ca !== cb) return ca - cb;
      const fa = (cap[a] || 0) - used[a];
      const fb = (cap[b] || 0) - used[b];
      if (fa !== fb) return fb - fa;
      return WC_ORDER.indexOf(a) - WC_ORDER.indexOf(b);
    });
    const chosen = pool[0];
    used[chosen]++;
    nameCountsByArc[chosen].set(nm, (nameCountsByArc[chosen].get(nm) || 0) + 1);
    out.weaponUpdates.push({
      _id: w.id,
      name: w.name,
      arc: chosen,
      "system.weapon.arc": chosen
    });
  }

  return out;
}

/** Применяет авто-починку ко всем кораблям и сценам мира (только активный ГМ, 1 раз). */
export async function runShipAutoRepair() {
  const g = globalThis.game;
  if (!g?.user?.isGM) return null;
  if (g.users?.activeGM && g.users.activeGM !== g.user && g.users.activeGM.id !== g.user.id) return null;
  const curVer = Number(g.settings?.get?.("warhammer-dbc", SETTING_KEY)) || 0;
  if (curVer >= SHIP_ARC_LINK_REPAIR_VERSION) return null;

  const allSceneTokens = [];
  const sceneMap = new Map();
  for (const sc of (g.scenes?.values?.() ?? g.scenes ?? [])) {
    sceneMap.set(sc.id, sc);
    for (const tok of (sc.tokens?.values?.() ?? sc.tokens ?? [])) {
      if (!tok.actorLink && tok.actorId) {
        allSceneTokens.push({
          sceneId: sc.id,
          sceneName: sc.name || "",
          id: tok.id,
          actorId: tok.actorId,
          actorLink: false
        });
      }
    }
  }

  const summary = [];
  let errors = 0;
  const ships = [...(g.actors?.values?.() ?? g.actors ?? [])].filter(a => a?.type === "ship");

  for (const ship of ships) {
    const plan = planShipAutoRepair(ship, allSceneTokens);
    if (!plan.linkPrototype && !plan.tokenLinks.length && !plan.weaponUpdates.length) continue;
    const shipNotes = [];
    try {
      if (plan.linkPrototype) {
        await ship.update({ "prototypeToken.actorLink": true });
        shipNotes.push("прототип токена связан с актёром");
      }
      if (plan.tokenLinks.length) {
        const byScene = new Map();
        for (const tl of plan.tokenLinks) {
          if (!byScene.has(tl.sceneId)) byScene.set(tl.sceneId, []);
          byScene.get(tl.sceneId).push({ _id: tl.tokenId, actorLink: true });
        }
        for (const [sceneId, updates] of byScene) {
          const sc = sceneMap.get(sceneId);
          if (sc) await sc.updateEmbeddedDocuments("Token", updates);
        }
        shipNotes.push(`связано токенов на сценах: ${plan.tokenLinks.length}`);
      }
      if (plan.weaponUpdates.length) {
        const patches = plan.weaponUpdates.map(u => ({ _id: u._id, "system.weapon.arc": u.arc }));
        await ship.updateEmbeddedDocuments("Item", patches, { whWorldSync: true });
        const arcList = plan.weaponUpdates.map(u => `${u.name} → ${SHIP_WEAPON_ARCS[u.arc] || u.arc}`).join("; ");
        shipNotes.push(`орудия (${plan.weaponUpdates.length}): ${arcList}`);
      }
      summary.push({ name: ship.name, notes: shipNotes });
    } catch (err) {
      errors++;
      console.error(`Warhammer DBC | Ошибка авто-починки корабля «${ship.name}»:`, err);
    }
  }

  if (errors === 0) {
    await g.settings.set("warhammer-dbc", SETTING_KEY, SHIP_ARC_LINK_REPAIR_VERSION);
  }

  if (summary.length && globalThis.ChatMessage?.create) {
    const gmIds = [...(g.users?.values?.() ?? [])].filter(u => u.isGM).map(u => u.id);
    const rows = summary.map(s =>
      `<li><b>${esc(s.name)}</b>: ${esc(s.notes.join(" · "))}</li>`
    ).join("");
    await globalThis.ChatMessage.create({
      whisper: gmIds,
      content: `<div class="wh-roll-result">
        <div class="roll-header"><i class="fa-solid fa-wrench"></i> Автовосстановление кораблей</div>
        <div class="roll-threshold" style="font-size:12px">Связь токенов кораблей игроков и дуги орудий автоматически восстановлены:</div>
        <ul style="margin:6px 0 0 16px;padding:0;font-size:12px">${rows}</ul>
      </div>`
    });
    globalThis.ui?.notifications?.info?.(`Warhammer DBC: автовосстановление кораблей завершено (${summary.length}).`);
  }

  return { summary, errors };
}

export function registerShipAutoRepair() {
  Hooks.once("init", () => {
    game.settings.register("warhammer-dbc", SETTING_KEY, {
      scope: "world",
      config: false,
      type: Number,
      default: 0
    });
  });
  Hooks.once("ready", () => {
    void runShipAutoRepair();
  });
}
