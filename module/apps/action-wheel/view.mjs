// module/apps/action-wheel/view.mjs
// SVG-геометрия, HTML-шаблоны хаба/секторов/карточек и безопасная строка подсказки (без двойного экранирования).

import { shipHudData } from "../ship-hud.mjs";
import { nightTabFor, sceneState } from "../../nightlords/core.mjs";
import { isNightShip, voidTerror } from "../../nightlords/void-hunt.mjs";
import { getCombatantForActor, getTurnBudget } from "../../combat/auto-combat.mjs";
import { esc } from "../../helpers/html.mjs";
import { fateTerm } from "../../helpers/utils.mjs";
import { isAeldariBranch } from "../../constants/aeldari-branches.mjs";
import { WHEEL_R_OUT } from "../action-wheel-layout.mjs";
import { shortName } from "./sectors-units.mjs";

export const R_IN = 66;
export const R_OUT = WHEEL_R_OUT;
export const R_SUB = 236;

export function preferredWheelSide(segIndex, totalSectors) {
  const n = Math.max(1, Number(totalSectors) || 1);
  const idx = ((Number(segIndex) || 0) % n + n) % n;
  const mid = ((idx * 360 / n) % 360 + 360) % 360;
  if (mid <= 28 || mid >= 332) return "top";
  if (mid >= 152 && mid <= 208) return "bottom";
  return mid < 180 ? "right" : "left";
}

const rad = a => (a - 90) * Math.PI / 180;
const pt = (r, a) => [r * Math.cos(rad(a)), r * Math.sin(rad(a))];

function arcPath(a0, a1, r0, r1) {
  const [x0, y0] = pt(r1, a0), [x1, y1] = pt(r1, a1), [x2, y2] = pt(r0, a1), [x3, y3] = pt(r0, a0);
  const large = a1 - a0 > 180 ? 1 : 0;
  return `M${x0},${y0} A${r1},${r1} 0 ${large} 1 ${x1},${y1} L${x2},${y2} A${r0},${r0} 0 ${large} 0 ${x3},${y3} Z`;
}

export function wheelTheme(actor) {
  if (actor.type === "ship") return isNightShip(actor) ? "theme-night" : "theme-ship";
  if (actor.type === "vehicle") return "theme-veh";
  if (nightTabFor(actor)) return "theme-night";
  if (!isAeldariBranch(actor.system?.race) && actor.system?.alignment === "loyalist") return "theme-loyal";
  return "";
}

function hubResourcePill(actor) {
  if (actor.type === "ship") {
    const d = shipHudData(actor);
    if (isNightShip(actor)) return `<span class="aw-pill night"><i class="wh-gi gi-moon"></i>Ужас ${voidTerror(actor)}/5</span>`;
    return `<span class="aw-pill ${d.vsDown ? "bad" : ""}"><i class="wh-gi gi-energy-shield"></i>Щиты ${d.vsNow}/${d.vsBase}</span>`;
  }
  if (actor.type === "vehicle") {
    const vd = actor.system?.derived || {};
    return `<span class="aw-pill"><i class="wh-gi gi-speedometer"></i>SPD ${vd.effSpd ?? 0} · ${vd.movement?.fullMove ?? 0} м</span>`;
  }
  if (nightTabFor(actor)) {
    const st = sceneState();
    return `<span class="aw-pill night"><i class="wh-gi gi-moon"></i>Ужас ${st.terror}</span>`;
  }
  const fMax = Number(actor.system?.fate?.max) || 0;
  if (fMax > 0) {
    const fVal = Number(actor.system?.fate?.value) || 0;
    const lbl = isAeldariBranch(actor.system?.race)
      ? fateTerm(actor.system).word
      : (actor.system?.alignment === "loyalist" ? "Судьба" : "Бесч.");
    return `<span class="aw-pill"><i class="wh-gi gi-sparkles"></i>${lbl} ${fVal}/${fMax}</span>`;
  }
  return "";
}

export function wheelHtml(W, pinned) {
  const { sectors, actor } = W;
  const n = sectors.length, step = 360 / n, gap = 2.0;
  const S = R_OUT + 28;
  const segs = sectors.map((s, i) => {
    const a0 = i * step - step / 2 + gap / 2, a1 = (i + 1) * step - step / 2 - gap / 2, mid = i * step;
    const [ix, iy] = pt((R_IN + R_OUT) / 2, mid);
    const empty = !s.items?.length;
    return `<g class="aw-seg seg-${esc(s.key)} ${W.active === i ? "on" : ""} ${empty ? "empty" : ""}" data-seg="${i}">
      <path d="${arcPath(a0, a1, R_IN, R_OUT)}"/>
      <foreignObject x="${ix - 43}" y="${iy - 25}" width="86" height="50"><div xmlns="http://www.w3.org/1999/xhtml" class="aw-seg-in"><i class="wh-gi gi-${s.gi}"></i><span>${esc(s.label)}</span></div></foreignObject>
    </g>`;
  }).join("");

  const isShip = actor.type === "ship", isVeh = actor.type === "vehicle";
  const curHp = isShip ? Number(actor.system.hullIntegrity?.value ?? 0) : isVeh ? Number(actor.system.structure?.value ?? 0) : Number(actor.system.wounds?.value ?? 0);
  const maxHp = isShip
    ? Number(actor.system.derived?.hullIntegrityMax ?? actor.system.hullIntegrity?.max ?? 0)
    : isVeh
      ? Number(actor.system.derived?.structureMax ?? actor.system.structure?.max ?? 0)
      : Number(actor.system.wounds?.max ?? 0);
  const hpPct = maxHp > 0 ? Math.max(0, Math.min(100, Math.round(curHp / maxHp * 100))) : 0;
  const hpState = hpPct <= 33 ? "bad" : hpPct <= 66 ? "warn" : "ok";
  const ringR = R_IN - 4;
  const circ = 2 * Math.PI * ringR;
  const dashOff = (circ * (1 - hpPct / 100)).toFixed(1);
  const hpLbl = isShip ? "Корпус" : isVeh ? "Стр." : "Раны";

  const cb = getCombatantForActor(actor);
  let budgetHtml = "";
  if (cb && !isShip && !isVeh) {
    const b = getTurnBudget(cb);
    const apDots = Array.from({ length: Math.max(1, b.apMax) }, (_, i) => `<i class="aw-ap ${i < b.ap ? "on" : ""}"></i>`).join("");
    const rDots = Array.from({ length: Math.max(1, b.reactMax) }, (_, i) => `<i class="aw-re ${i < b.react ? "on" : ""}"></i>`).join("");
    budgetHtml = `<div class="aw-hub-ap" data-tooltip="ОД: ${b.ap}/${b.apMax} · Реакции: ${b.react}/${b.reactMax}">${apDots}<span class="aw-ap-sep">·</span>${rDots}</div>`;
  }

  return `<div class="aw-shell">
    <svg class="aw-svg" viewBox="${-S} ${-S} ${2 * S} ${2 * S}" width="${2 * S}" height="${2 * S}">
      <circle class="aw-halo-outer" r="${R_OUT + 12}"/>
      <circle class="aw-halo" r="${R_OUT + 4}"/>
      ${segs}
      <circle class="aw-hub" r="${R_IN - 5}"/>
      <circle class="aw-hub-track" r="${ringR}"/>
      <circle class="aw-hub-hp ${hpState}" r="${ringR}" stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${dashOff}" transform="rotate(-90)"/>
    </svg>
    <div class="aw-hubin">
      <b>${esc(shortName(W.token.name, 16))}</b>
      <small>${hpLbl} ${curHp}/${maxHp}</small>
      ${budgetHtml}
      ${hubResourcePill(actor)}
      <span class="aw-hubbtns">
        <button type="button" class="aw-pin ${pinned ? "on" : ""}" data-tooltip="Закрепить колесо" aria-label="Закрепить"><i class="wh-gi gi-pin"></i></button>
        <button type="button" class="aw-sheet" data-tooltip="${isShip ? "Открыть лист корабля" : isVeh ? "Открыть лист техники" : "Открыть лист персонажа"}" aria-label="Лист"><i class="wh-gi gi-open-book"></i></button>
        <button type="button" class="aw-close" data-tooltip="Закрыть (Esc)" aria-label="Закрыть"><i class="wh-gi gi-cancel"></i></button>
      </span>
    </div>
    <div class="aw-subs"></div>
  </div>`;
}

function targetPillHtml(W) {
  const selfKey = W?.actor?.uuid || W?.actor?.id;
  const tgt = [...(game.user?.targets ?? [])].find(t => t !== W?.token && (t?.actor?.uuid || t?.actor?.id) !== selfKey);
  if (!tgt) return "";
  let distStr = "";
  if (W?.token?.center && tgt.center && canvas?.grid?.measurePath) {
    try {
      const d = canvas.grid.measurePath([W.token.center, tgt.center])?.distance;
      if (Number.isFinite(d)) distStr = ` · ${Math.round(d)} м`;
    } catch { /* ignore */ }
  }
  return `<span class="aw-tgt-pill" data-tooltip="Текущая цель атаки (Shift+Клик или ⚡ ударит сразу)"><i class="fa-solid fa-crosshairs"></i><b>${esc(shortName(tgt.name, 16))}</b>${distStr}<button type="button" class="aw-tgt-clr" data-tooltip="Сбросить цель">×</button></span>`;
}

function chipHtml(it, k) {
  const arcBadge = it.arcAbbr ? `<span class="aw-arc aw-arc-${esc(it.arc || "none")}">${esc(it.arcAbbr)}</span>` : "";
  const costBadge = it.cost ? `<span class="aw-cost aw-cost-${it.cost === "ПД" ? "full" : it.cost === "Реакц" ? "react" : it.cost === "Своб" ? "free" : "half"}">${esc(it.cost)}</span>` : "";
  const hotkey = k < 9 ? `<kbd class="aw-key">${k + 1}</kbd>` : "";
  const qBtn = it.quickRun ? `<button type="button" class="aw-qatk" data-qsub="${k}" data-tooltip="⚡ Быстрая атака по текущей цели без диалога" aria-label="Быстрая атака: ${esc(it.label)}" style="min-height:0;padding:0;margin:0;"><i class="fa-solid fa-bolt"></i></button>` : "";
  return `<div class="aw-sub in-panel ${it.compact ? "compact" : ""} ${it.on ? "on" : ""} ${it.off ? "off" : ""}" data-sub="${k}">
    <button type="button" class="aw-sub-main" data-sub="${k}" aria-label="${esc(it.label)}" style="display:flex;flex:1 1 auto;min-width:0;width:auto;height:auto;min-height:0;align-items:center;gap:inherit;background:transparent;border:0;padding:0;margin:0;color:inherit;font:inherit;text-align:inherit;cursor:inherit;box-shadow:none;">
      <span class="aw-ic">${it.img ? `<img src="${esc(it.img)}" alt=""/>` : `<i class="wh-gi gi-${it.gi || "cog"}"></i>`}</span>
      <span class="aw-t"><b>${esc(it.label)}</b>${(it.sub || arcBadge) ? `<span class="aw-meta">${arcBadge}${it.sub ? `<em>${esc(it.sub)}</em>` : ""}</span>` : ""}</span>
    </button>
    ${qBtn}${costBadge}${hotkey}${it.on ? `<i class="aw-dot"></i>` : ""}
  </div>`;
}

/** Строка-подсказка под колесом: единая точка HTML-экранирования (без двойного esc). */
export function infoText(W, it) {
  if (!it) {
    const s = W.sectors[W.active];
    return s ? `<b>${esc(s.label)}</b><span>${esc(s.hint || "Наведите на действие или нажмите 1–9. Клик — выполнить.")}</span>` : "";
  }
  const tip = String(it.tip || "")
    .replace(/<br\s*\/?>/gi, " · ")
    .replace(/\r?\n/g, " · ")
    .replace(/<[^>]+>/g, "");
  return `<b>${esc(it.label)}${it.sub ? ` · ${esc(it.sub)}` : ""}</b><span>${esc(tip)}${it.on ? " · ВКЛ" : ""}${it.off ? " · недоступно" : ""}</span>`;
}

export function subsHtml(W, i) {
  const s = W.sectors[i]; if (!s?.items?.length) return "";
  const n = s.items.length;
  const hasGroups = s.items.some(it => it.group);
  const cols = (!hasGroups && n > 10) ? 3 : 2;
  let bodyHtml = "";
  if (hasGroups) {
    const groups = new Map();
    s.items.forEach((it, idx) => {
      const g = it.group || "Прочее";
      if (!groups.has(g)) groups.set(g, []);
      groups.get(g).push({ it, idx });
    });
    bodyHtml = [...groups.entries()].map(([gName, list]) => {
      const isMiniRow = list.every(x => x.it.compact);
      return `<div class="aw-grp">
        <div class="aw-grp-h">${esc(gName)}</div>
        <div class="aw-panel-grid ${isMiniRow ? "mini3" : ""}" style="--cols:${isMiniRow ? 3 : 2}">${list.map(({ it, idx }) => chipHtml(it, idx)).join("")}</div>
      </div>`;
    }).join("");
  } else {
    bodyHtml = `<div class="aw-panel-grid" style="--cols:${cols}">${s.items.map((it, k) => chipHtml(it, k)).join("")}</div>`;
  }
  const initSide = preferredWheelSide(i, W.sectors.length);
  return `<div class="aw-panel ${initSide}" data-side="${initSide}">
    <div class="aw-panel-head">
      <div class="aw-panel-h"><i class="wh-gi gi-${s.gi}"></i>${esc(s.label)}</div>
      ${targetPillHtml(W)}
    </div>
    <div class="aw-panel-body">${bodyHtml}</div>
    <div class="aw-panel-foot">${infoText(W)}</div>
  </div>`;
}
