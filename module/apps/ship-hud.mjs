// ─────────────────────────────────────────────────────────────────────────────
//  HUD КОРАБЛЯ — нижняя панель для акторов типа "ship" (v2, каркас HUD v3).
//  Живёт в том же контейнере, что и боевой HUD (module/apps/hud.mjs): тот при
//  выборе корабля отдаёт отрисовку сюда.
//  Всегда на виду: корпус/щиты, ВСЕ орудия кнопками «огонь», боевые действия.
//  По требованию — выдвижные панели: Экипаж, Узлы, Трюм, Манёвры.
// ─────────────────────────────────────────────────────────────────────────────

import { SHIP_WEAPON_ARCS, WC_ORDER, crewActiveRows, CREW_POP_TABLE, CREW_MORALE_TABLE, isShipNodeDown }
  from "../constants/ship.mjs";
import { SHIP_MANEUVERS } from "../constants/ship-combat.mjs";
import { effectiveWeapon } from "../constants/ship-quality.mjs";
import { chatMode, applyChatMode } from "../helpers/utils.mjs";
import { shipModelFor } from "../constants/ship-tokens.mjs";
import { isNightShip, voidTerror, hasVoidNode, stepVoidTerror, resetVoidTerror, wailDialog, cages, takers, seerCell } from "../nightlords/void-hunt.mjs";

const SYSTEM = "warhammer-dbc";
export const SHIP_TPL = `systems/${SYSTEM}/templates/apps/ship-hud.hbs`;
const DRAWER_KEY = "wh-hud-ship-drawer";

const ARC_ABBR = { prow: "Н", dorsal: "НП", port: "ЛБ", star: "ПБ", keel: "К" };
const WTYPE_ICON = { macrobattery: "gi-bright-explosion", lance: "gi-lightning-helix", nova: "gi-sun", torpedo: "gi-rocket", bay: "gi-jet-fighter" };
const KIND_ICON = {
  hull: "fa-shuttle-space", drive: "fa-fire-flame-simple", warp: "fa-hurricane", gellar: "fa-circle-radiation",
  voidShield: "fa-shield-halved", bridge: "fa-tower-observation", lifeSustainer: "fa-lungs", quarters: "fa-bed",
  augur: "fa-satellite-dish", weapon: "fa-burst", hold: "fa-boxes-stacked", supplemental: "fa-screwdriver-wrench"
};

/** Цвет полосы по доле оставшегося: зелёный → янтарь → красный. */
function barColor(pct) {
  if (pct > 66) return "#4dffa6";
  if (pct > 33) return "#ffc14d";
  return "#ff6b6b";
}
const pct = (v, max) => (max > 0 ? Math.max(0, Math.min(100, Math.round((v / max) * 100))) : 0);
const isDown = s => isShipNodeDown(s);

/**
 * Данные панели корабля. Всё считается из system.derived, который готовит
 * _prepareShipData — здесь только раскладка под шаблон.
 */
export function shipHudData(actor) {
  const sys = actor.system;
  const d   = sys.derived || {};

  const hiMax = Number(d.hullIntegrityMax) || 0;
  const hiVal = Number(sys.hullIntegrity?.value) || 0;
  const hiPct = pct(hiVal, hiMax);
  const segN  = Math.min(Math.max(hiMax, 1), 30);
  const hiSegs = Array.from({ length: segN }, (_, i) => ({ on: hiMax > 0 && i < Math.ceil(hiVal / hiMax * segN) }));

  const vsBase = Number(d.voidShieldsBase) || 0;
  const vsNow  = Number(d.chars?.voidShields) || 0;
  // Пипсы щитов раскладываются дугой над силуэтом (−60°…+60°).
  const shields = Array.from({ length: vsBase }, (_, i) => ({ on: i < vsNow, a: vsBase > 1 ? Math.round(-60 + 120 * i / (vsBase - 1)) : 0 }));

  // Орудия по дугам (ангары — не орудия огня).
  const weapons = actor.items.filter(i => i.type === "component" && i.system.kind === "weapon" && i.system.weapon?.wType !== "bay");
  const gunView = (w, arcKey) => {
    const wp = effectiveWeapon(w.system);
    return {
      id: w.id, name: w.name, down: isDown(w.system),
      arcKey, arcAbbr: ARC_ABBR[arcKey] || "—", arcLabel: arcKey ? SHIP_WEAPON_ARCS[arcKey] : "Позиция не назначена",
      icon: WTYPE_ICON[wp.wType] || "gi-crosshair", wKey: wp.wType || "other",
      strength: wp.strength || 0, damage: wp.wType === "torpedo" ? "торп." : (wp.damage || "—"),
      crit: wp.crit || 0, range: wp.range || 0
    };
  };
  const guns = [];
  for (const key of WC_ORDER)
    for (const w of weapons.filter(x => x.system.weapon?.arc === key)) guns.push(gunView(w, key));
  for (const w of weapons.filter(x => !WC_ORDER.includes(x.system.weapon?.arc))) guns.push(gunView(w, ""));

  const cp = Number(sys.crew?.population) || 0;
  const cm = Number(sys.crew?.morale) || 0;
  const cpMax = Number(d.cpMax) || (100 + (Number(d.crewMaxBonus) || 0));
  const cmMax = (Number(sys.crew?.moraleMax) || 100) + (Number(d.moraleMaxBonus) || 0);
  const popRows    = crewActiveRows(CREW_POP_TABLE, cp);
  const moraleRows = crewActiveRows(CREW_MORALE_TABLE, cm);
  const penalties  = [...popRows.map(r => ({ t: `CP ≤${r.t}`, fx: r.fx, mutiny: r.mutiny })),
                      ...moraleRows.map(r => ({ t: `CM ≤${r.t}`, fx: r.fx, mutiny: r.mutiny }))];

  // Узлы для панели «Узлы»: повреждённые первыми.
  const nodes = actor.items.filter(i => i.type === "component" && i.system.kind !== "hull")
    .map(i => ({ id: i.id, name: i.name, icon: KIND_ICON[i.system.kind] || "fa-gear", down: isDown(i.system) }))
    .sort((a, b) => (b.down - a.down) || a.name.localeCompare(b.name, "ru"));

  let drawer = "";
  try { drawer = localStorage.getItem(DRAWER_KEY) || ""; } catch (e) { /* приватный режим */ }

  // Дуги: компас готовности и орудия по дугам (Н сверху, борта по бокам, К снизу).
  const ARC_POS = { prow: "n", dorsal: "c", port: "w", star: "e", keel: "s" };
  const arcs = [...WC_ORDER, ""].map(k => {
    const list = guns.filter(g => (g.arcKey || "") === k);
    return { key: k || "none", pos: ARC_POS[k] || "x", abbr: ARC_ABBR[k] || "—", label: k ? SHIP_WEAPON_ARCS[k] : "Без позиции",
      guns: list, ready: list.filter(g => !g.down).length, down: list.filter(g => g.down).length,
      state: !list.length ? "none" : list.every(g => g.down) ? "dead" : list.some(g => g.down) ? "part" : "ok" };
  });
  const alerts = [];
  if (hiMax > 0 && hiVal <= 0) alerts.push({ cls: "crit", t: "Полуразрушен" });
  if (d.voidShieldsDown) alerts.push({ cls: "warn", t: "Щиты схлопнуты" });
  if (penalties.some(r => r.mutiny)) alerts.push({ cls: "crit", t: "Порог бунта" });
  const nd = nodes.filter(n => n.down).length; if (nd) alerts.push({ cls: "warn", t: `Узлы −${nd}`, tip: `Не работает узлов: ${nd}` });
  if (d.overBudget) alerts.push({ cls: "warn", t: "Перегруз" });
  const sup = d.supplies || null;
  const nightHunt = isNightShip(actor) ? {
    terror: voidTerror(actor),
    vox: hasVoidNode(actor, "Вокс-Хор Мучеников"),
    cages: hasVoidNode(actor, "Клетки Распятых"),
    takers: hasVoidNode(actor, "Отсеки Похитителей"),
    seer: hasVoidNode(actor, "Келья Провидца")
  } : null;
  return {
    ship: true, drawer, nightHunt,
    id: actor.id, name: actor.name, img: actor.img, model: shipModelFor(actor)?.src || "",
    shipClass: sys.shipClass || "", isOwner: actor.isOwner,
    hi: { value: hiVal, max: hiMax, pct: hiPct, color: barColor(hiPct), crippled: hiMax > 0 && hiVal <= 0, segs: hiSegs },
    shields, vsNow, vsBase, vsDown: !!d.voidShieldsDown,
    chars: d.chars || {},
    turnArc: d.turnArc || "—",
    crew: {
      cp, cpMax, cm, cmMax, cpPct: pct(cp, cpMax), cmPct: pct(cm, cmMax),
      cpColor: barColor(pct(cp, cpMax)), cmColor: barColor(pct(cm, cmMax)),
      rating: sys.crew?.rating || "",
      penalties, mutiny: penalties.some(r => r.mutiny)
    },
    guns, gunsDown: guns.filter(g => g.down).length, gunsReady: guns.filter(g => !g.down).length,
    arcs, arcCompass: arcs.filter(a => a.key !== "none"), arcRows: arcs.filter(a => a.guns.length), alerts,
    nodes, nodesDown: nodes.filter(n => n.down).length,
    maneuvers: SHIP_MANEUVERS,
    supplies: sup ? { ...sup, pct: sup.pct ?? pct(sup.value, sup.max) } : null,
    lc: d.lc || null, pc: d.pc || null,
    defilement: { value: Number(sys.defilement) || 0, isDaemon: !!d.defilement?.isDaemon, next: d.defilement?.nextDp || 0 },
    overBudget: !!d.overBudget,
    aimer: d.aimer || 0
  };
}

/**
 * Обработчики панели корабля. Диалоги боя живут на листе — дёргаем их методы
 * напрямую, лист при этом открывать не нужно.
 */
export function wireShipHud(el, actor) {
  if (!actor) return;
  const sheet = actor.sheet;
  const own   = actor.isOwner;
  const bar   = el.querySelector(".whx-bar");

  for (const n of el.querySelectorAll("[data-ship-open]")) n.addEventListener("click", () => actor.sheet.render(true));

  // Выдвижные панели: повторный клик — закрыть.
  for (const t of el.querySelectorAll("[data-drawer]")) {
    t.addEventListener("click", () => {
      const key = bar.dataset.open === t.dataset.drawer ? "" : t.dataset.drawer;
      bar.dataset.open = key;
      el.querySelectorAll("[data-drawer]").forEach(x => x.classList.toggle("active", x.dataset.drawer === key));
      try { localStorage.setItem(DRAWER_KEY, key); } catch (e) { /* приватный режим */ }
    });
  }

  // Огонь из конкретного орудия.
  for (const b of el.querySelectorAll("[data-fire-id]")) {
    b.addEventListener("click", () => {
      if (!own) return;
      const it = actor.items.get(b.dataset.fireId);
      if (it) sheet._aimAndFire(it);
    });
    b.addEventListener("contextmenu", ev => { ev.preventDefault(); actor.items.get(b.dataset.fireId)?.sheet.render(true); });
  }

  // Компас: наведение на сектор подсвечивает орудия этой дуги.
  for (const w of el.querySelectorAll("[data-arc-hl]")) {
    const k = w.dataset.arcHl;
    w.addEventListener("mouseenter", () => el.querySelectorAll(`[data-arc-row="${k}"]`).forEach(r => r.classList.add("hl")));
    w.addEventListener("mouseleave", () => el.querySelectorAll(`[data-arc-row="${k}"]`).forEach(r => r.classList.remove("hl")));
  }

  // Боевые действия.
  const act = {
    salvo:   () => sheet._showSalvoDialog(),
    ram:     () => sheet._showRamDialog(),
    board:   () => sheet._showBoardingDialog(),
    turret:  () => sheet._showTurretDialog(),
    crit:    () => sheet._rollShipCrit(),
    init:    () => _rollInit(actor),
    mutiny:  () => sheet._rollMutiny(),
    quell:   () => sheet._showMutinyQuell(),
    morale:  () => sheet._showCrewRecovery("morale"),
    recruit: () => sheet._showCrewRecovery("population"),
    nlDark:  () => stepVoidTerror(actor, 1),
    nlReset: () => resetVoidTerror(actor),
    nlWail:  () => wailDialog(actor),
    nlCages: () => cages(actor),
    nlTakers:() => takers(actor),
    nlSeer:  () => seerCell(actor)
  };
  for (const b of el.querySelectorAll("[data-ship-act]")) {
    b.addEventListener("click", () => { if (own) act[b.dataset.shipAct]?.(); });
  }

  // Щиты схлопнулись / восстановлены.
  el.querySelector("[data-ship-shields]")?.addEventListener("click", () => {
    if (own) actor.update({ "system.voidShieldsDown": !actor.system.voidShieldsDown });
  });

  // Прочность корпуса: колесо мыши по шкале — ±1.
  el.querySelector("[data-ship-hi]")?.addEventListener("wheel", ev => {
    if (!own) return;
    ev.preventDefault();
    const max = Number(actor.system.derived?.hullIntegrityMax) || 0;
    const now = Number(actor.system.hullIntegrity?.value) || 0;
    const next = Math.max(0, Math.min(max, now + (ev.deltaY < 0 ? 1 : -1)));
    if (next !== now) actor.update({ "system.hullIntegrity.value": next });
  }, { passive: false });

  // Узлы: клик по иконке-состоянию — синхронно меняет damaged и status.
  for (const n of el.querySelectorAll("[data-node-toggle]")) {
    n.addEventListener("click", () => {
      const it = actor.items.get(n.dataset.nodeToggle);
      if (own && it) {
        const nextDown = !isShipNodeDown(it.system);
        it.update({ "system.damaged": nextDown, "system.status": nextDown ? "damaged" : "intact" });
      }
    });
  }
  for (const n of el.querySelectorAll("[data-node-open]")) {
    n.addEventListener("click", () => actor.items.get(n.dataset.nodeOpen)?.sheet.render(true));
  }

  // Запасы: ±1 месяц (с учётом вычисленного derived.supplies.value при пустом поле).
  for (const b of el.querySelectorAll("[data-supplies]")) {
    b.addEventListener("click", () => {
      if (!own) return;
      const max = actor.system.derived?.supplies?.max ?? 6;
      const now = actor.system.derived?.supplies?.value ?? (Number(actor.system.supplies?.value) || 0);
      actor.update({ "system.supplies.value": Math.max(0, Math.min(max, now + Number(b.dataset.supplies))) });
    });
  }
}

/** Инициатива без открытого листа: 1d10 + DT. */
export async function _rollInit(actor) {
  const dt = actor.system.derived?.chars?.detection || 0;
  const r  = await (new Roll(`1d10 + ${dt}`)).evaluate();
  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="wh-roll-result"><div class="roll-header">Инициатива корабля</div>
      <div class="roll-dice">1d10 + DT ${dt} = <b>${r.total}</b></div></div>`,
    rolls: [r], sound: CONFIG.sounds.dice
  }, chatMode()));
}
