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
import { HUD_ICON_DIR, resolveShipWeaponIcon } from "../helpers/hud-icons.mjs";
import { shipModelFor } from "../constants/ship-tokens.mjs";
import { isNightShip, voidTerror, hasVoidNode, stepVoidTerror, resetVoidTerror, wailDialog, cages, takers, seerCell } from "../nightlords/void-hunt.mjs";

const SYSTEM = "warhammer-dbc";
export const SHIP_TPL = `systems/${SYSTEM}/templates/apps/ship-hud.hbs`;
const DRAWER_KEY = "wh-hud-ship-drawer";
const DEFAULT_SHIP_ART = `systems/${SYSTEM}/assets/rogue-trader/icons/rt-ship-imperial.webp`;

const ARC_ABBR = { prow: "Н", dorsal: "НП", port: "ЛБ", star: "ПБ", keel: "К" };
const WTYPE_ICON = { macrobattery: "gi-bright-explosion", lance: "gi-lightning-helix", nova: "gi-sun", torpedo: "gi-rocket", bay: "gi-jet-fighter" };
const KIND_ICON = {
  hull: "fa-shuttle-space", drive: "fa-fire-flame-simple", warp: "fa-hurricane", gellar: "fa-circle-radiation",
  voidShield: "fa-shield-halved", bridge: "fa-tower-observation", lifeSustainer: "fa-lungs", quarters: "fa-bed",
  augur: "fa-satellite-dish", weapon: "fa-burst", hold: "fa-boxes-stacked", supplemental: "fa-screwdriver-wrench"
};

/** Состояние шкалы по доле оставшегося: ok → warn → crit. */
function barState(pctVal) {
  if (pctVal > 66) return "ok";
  if (pctVal > 33) return "warn";
  return "crit";
}

/** Цвет полосы по доле оставшегося (резервное значение для обратной совместимости). */
function barColor(pctVal) {
  if (pctVal > 66) return "#74cf9b";
  if (pctVal > 33) return "#e0ad4f";
  return "#d94348";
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
  const hiRingOffset = Math.round(289 * (1 - hiPct / 100));
  const hiState = hiMax > 0 && hiVal <= 0 ? "crit" : barState(hiPct);
  const segN  = Math.min(Math.max(hiMax, 1), 30);
  const hiSegs = Array.from({ length: segN }, (_, i) => ({ on: hiMax > 0 && i < Math.ceil(hiVal / hiMax * segN) }));

  const vsBase = Number(d.voidShieldsBase) || 0;
  const vsNow  = Number(d.chars?.voidShields) || 0;
  // Пипсы щитов раскладываются дугой под/над силуэтом.
  const shields = Array.from({ length: vsBase }, (_, i) => ({ on: i < vsNow, a: vsBase > 1 ? Math.round(-60 + 120 * i / (vsBase - 1)) : 0 }));

  // Орудия по дугам (ангары и запасные узлы в трюме — не орудия огня).
  const weapons = actor.items.filter(i => i.type === "component" && !i.system?.stored && i.system.kind === "weapon" && i.system.weapon?.wType !== "bay");
  const gunView = (w, arcKey) => {
    const wp = effectiveWeapon(w.system);
    return {
      id: w.id, name: w.name, down: isDown(w.system),
      arcKey, arcAbbr: ARC_ABBR[arcKey] || "—", arcLabel: arcKey ? SHIP_WEAPON_ARCS[arcKey] : "Позиция не назначена",
      icon: WTYPE_ICON[wp.wType] || "gi-crosshair",
      artIcon: resolveShipWeaponIcon(w),
      wKey: wp.wType || "other",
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
  const cpPct = pct(cp, cpMax);
  const cmPct = pct(cm, cmMax);
  const popRows    = crewActiveRows(CREW_POP_TABLE, cp);
  const moraleRows = crewActiveRows(CREW_MORALE_TABLE, cm);
  const penalties  = [...popRows.map(r => ({ t: `CP ≤${r.t}`, fx: r.fx, mutiny: r.mutiny })),
                      ...moraleRows.map(r => ({ t: `CM ≤${r.t}`, fx: r.fx, mutiny: r.mutiny }))];

  // Узлы для панели «Узлы»: повреждённые первыми (только установленные, без трюма).
  const nodes = actor.items.filter(i => i.type === "component" && !i.system?.stored && i.system.kind !== "hull")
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
  const isCrippled = Boolean(d.crippled ?? (hiMax > 0 && hiVal <= 0));
  const alerts = [];
  if (isCrippled) alerts.push({ cls: "crit", t: "Полуразрушен" });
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

  const rawImg = String(actor.img || "").trim();
  const shipImg = (!rawImg || /mystery-man\.svg$/i.test(rawImg)) ? DEFAULT_SHIP_ART : rawImg;

  return {
    ship: true, drawer, nightHunt, hudIconDir: HUD_ICON_DIR,
    id: actor.id, name: actor.name, img: shipImg, model: shipModelFor(actor)?.src || "",
    shipClass: sys.shipClass || "", isOwner: actor.isOwner,
    hi: {
      value: hiVal, max: hiMax, pct: hiPct, ringOffset: hiRingOffset,
      state: hiState, color: barColor(hiPct), crippled: isCrippled, segs: hiSegs
    },
    shields, vsNow, vsBase, vsDown: !!d.voidShieldsDown,
    chars: d.chars || {},
    turnArc: d.turnArc || "—",
    crew: {
      cp, cpMax, cm, cmMax, cpPct, cmPct,
      cpState: barState(cpPct), cmState: barState(cmPct),
      cpColor: barColor(cpPct), cmColor: barColor(cmPct),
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
  el.querySelector("[data-toggle-hotbar]")?.addEventListener("click", () => {
    document.body.classList.toggle("wh-hotbar-on");
  });
  if (!actor) return;
  const sheet = actor.sheet;
  const own   = actor.isOwner;
  const bar   = el.querySelector(".whx-bar");

  const setDrawer = (next) => {
    if (!bar) return;
    bar.dataset.open = next;
    el.querySelectorAll("[data-drawer]").forEach(x => x.classList.toggle("active", x.dataset.drawer === next));
    try { localStorage.setItem(DRAWER_KEY, next); } catch (e) { /* приватный режим */ }
  };

  for (const n of el.querySelectorAll("[data-ship-open]")) n.addEventListener("click", () => actor.sheet.render(true));

  // Выдвижные панели: повторный клик или крестик — закрыть.
  for (const t of el.querySelectorAll("[data-drawer]")) {
    t.addEventListener("click", () => {
      setDrawer(bar?.dataset.open === t.dataset.drawer ? "" : t.dataset.drawer);
    });
  }
  for (const c of el.querySelectorAll("[data-drawer-close]")) {
    c.addEventListener("click", (ev) => { ev.preventDefault(); setDrawer(""); });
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

  // Двусторонняя подсветка: сектор компаса ↔ строка орудий этой дуги.
  for (const w of el.querySelectorAll("[data-arc-hl]")) {
    const k = w.dataset.arcHl;
    w.addEventListener("mouseenter", () => el.querySelectorAll(`[data-arc-row="${k}"]`).forEach(r => r.classList.add("hl")));
    w.addEventListener("mouseleave", () => el.querySelectorAll(`[data-arc-row="${k}"]`).forEach(r => r.classList.remove("hl")));
  }
  for (const row of el.querySelectorAll("[data-arc-row]")) {
    const k = row.dataset.arcRow;
    if (!k || k === "none") continue;
    row.addEventListener("mouseenter", () => el.querySelectorAll(`[data-arc-hl="${k}"]`).forEach(w => w.classList.add("is-hl")));
    row.addEventListener("mouseleave", () => el.querySelectorAll(`[data-arc-hl="${k}"]`).forEach(w => w.classList.remove("is-hl")));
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

  // Щиты схлопнулись / восстановлены (работает и на пипсах, и на пьедестале; только если щиты установлены).
  for (const sh of el.querySelectorAll("[data-ship-shields]")) {
    sh.addEventListener("click", () => {
      if (!own || !(Number(actor.system.derived?.voidShieldsBase) > 0)) return;
      actor.update({ "system.voidShieldsDown": !actor.system.voidShieldsDown });
    });
  }

  // Прочность корпуса: колесо мыши по шкале — ±1.
  for (const hiEl of el.querySelectorAll("[data-ship-hi]")) {
    hiEl.addEventListener("wheel", ev => {
      if (!own) return;
      ev.preventDefault();
      const max = Number(actor.system.derived?.hullIntegrityMax) || 0;
      const now = Number(actor.system.hullIntegrity?.value) || 0;
      const next = Math.max(0, Math.min(max, now + (ev.deltaY < 0 ? 1 : -1)));
      if (next !== now) actor.update({ "system.hullIntegrity.value": next });
    }, { passive: false });
  }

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

/** Инициатива без открытого листа: 1d10 + бонус DT (при активном бое — через трекер). */
export async function _rollInit(actor) {
  if (game.combat && typeof actor.rollInitiative === "function") {
    await actor.rollInitiative({ createCombatants: true });
    return;
  }
  const dt = Number(actor.system.derived?.dt ?? actor.system.derived?.chars?.detection) || 0;
  const dtBonus = Math.floor(Math.max(0, dt) / 10);
  const r  = await (new Roll(`1d10 + ${dtBonus}`)).evaluate();
  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="wh-roll-result"><div class="roll-header">Инициатива корабля</div>
      <div class="roll-dice">1d10 + DT.b ${dtBonus} (DT ${dt}) = <b>${r.total}</b></div></div>`,
    rolls: [r], sound: CONFIG.sounds.dice
  }, chatMode()));
}
