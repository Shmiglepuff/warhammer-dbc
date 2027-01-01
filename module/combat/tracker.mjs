// module/combat/tracker.mjs
// ─────────────────────────────────────────────────────────────────────────────
//  Трекер боя WH: в каждой строке — полоска Ран / Магнитуды / Структуры и
//  Усталость; сверху — «карта хода» текущего участника: его состояния с
//  пояснениями, напоминания (пустой магазин, подзарядка, лежит, горит) и
//  быстрые действия (атака оружием с прицеливанием, встать, потушиться,
//  пропустить / закончить Ход). Чужие враги показывают игрокам только
//  описательное состояние без чисел.
// ─────────────────────────────────────────────────────────────────────────────
import { statusInfo, WH_STATUSES } from "./statuses.mjs";
import { evalTest, testOpts } from "../helpers/test.mjs";
import { chatMode, applyChatMode } from "../helpers/utils.mjs";
import { _reloadWeapon } from "./reload.mjs";
import { effectiveClip, getModEffects } from "./weapon-mods.mjs";
import { isShipNodeDown } from "../constants/ship.mjs";
import { getTurnBudget, setTurnBudget, spendAP, executeQuickAttack, isAutoCombatResolveOn } from "./auto-combat.mjs";
import { evaluateFatiguePenalty } from "../helpers/fatigue.mjs";
import { gi } from "../helpers/gi.mjs";
import { esc } from "../helpers/html.mjs";
import { isAutoInitiativeOn, isAutoSkipDefeatedOn, addSelectedTokensToCombat } from "./initiative.mjs";
import { registerTurnDock, scheduleTurnDock } from "./turn-dock.mjs";
import { computeShipArcAndRange, buildShipTacticalBarHtml, resolveShipTurnStart } from "./void-combat.mjs";
import { buildVehicleTacticalBarHtml } from "./vehicle-combat-auto.mjs";
import { collectCombatantRowState, buildCombatantRowExtrasHtml, bindCombatantRowHandlers } from "./tracker-v2-rows.mjs";

const SYS = "warhammer-dbc";

/** Включено ли ручное редактирование Инициативы в трекере боя. */
export function isManualInitiativeEditOn() {
  try { return game.settings.get(SYS, "manualInitiativeEdit") !== false; }
  catch { return true; }
}

/**
 * Рассчитать новое значение инициативы при сдвиге бойца на 1 позицию вверх (dir < 0) или вниз (dir > 0)
 * в отсортированном списке `turns` (убывание инициативы). Возвращает число с точностью до 2 знаков.
 */
export function computeNudgeInitiative(turns, combatantId, dir) {
  const list = Array.isArray(turns) ? turns : [];
  const idx = list.findIndex(t => t?.id === combatantId);
  if (idx < 0) return null;
  const cur = Number(list[idx]?.initiative);
  if (!Number.isFinite(cur)) return null;
  const round2 = (n) => Math.round(n * 100) / 100;

  if (dir < 0) {
    // Сдвиг выше (увеличить инициативу)
    const prev = idx > 0 ? list[idx - 1] : null;
    const prevVal = prev && Number.isFinite(Number(prev.initiative)) ? Number(prev.initiative) : null;
    if (prevVal == null) return round2(cur + 1);
    const prevPrev = idx > 1 ? list[idx - 2] : null;
    const prevPrevVal = prevPrev && Number.isFinite(Number(prevPrev.initiative)) ? Number(prevPrev.initiative) : null;
    if (prevPrevVal != null && prevPrevVal > prevVal + 0.02) {
      return round2((prevVal + prevPrevVal) / 2);
    }
    return round2(prevVal + 0.01);
  }
  // Сдвиг ниже (уменьшить инициативу)
  const next = idx + 1 < list.length ? list[idx + 1] : null;
  const nextVal = next && Number.isFinite(Number(next.initiative)) ? Number(next.initiative) : null;
  if (nextVal == null) return round2(cur - 1);
  const nextNext = idx + 2 < list.length ? list[idx + 2] : null;
  const nextNextVal = nextNext && Number.isFinite(Number(nextNext.initiative)) ? Number(nextNext.initiative) : null;
  if (nextNextVal != null && nextVal > nextNextVal + 0.02) {
    return round2((nextVal + nextNextVal) / 2);
  }
  return round2(nextVal - 0.01);
}

function fmtInitValue(val) {
  const n = Number(val);
  if (!Number.isFinite(n)) return "";
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100);
}

async function applyCombatantInitiative(combat, cb, val) {
  if (!combat || !cb) return;
  if (typeof combat.setInitiative === "function") {
    await combat.setInitiative(cb.id, val);
  } else {
    await cb.update({ initiative: val });
  }
}

function mountManualInitiative(li, combat, cb) {
  if (!isManualInitiativeEditOn()) return;
  if (!(game.user.isGM || cb?.isOwner)) return;
  const box = li.querySelector(".token-initiative");
  if (!box) return;
  box.querySelector(".whc-init-editor")?.remove();
  box.querySelector(".whc-init-set-btn")?.remove();

  const stop = (ev) => { ev.stopPropagation(); };
  const openInlineInput = (initialVal) => {
    box.innerHTML = "";
    const wrap = document.createElement("div");
    wrap.className = "whc-init-editor is-editing";
    const inp = document.createElement("input");
    inp.type = "text";
    inp.inputMode = "decimal";
    inp.className = "whc-init-input";
    inp.value = initialVal;
    inp.placeholder = "—";
    inp.setAttribute("aria-label", `Инициатива: ${cb.name || ""}`);
    inp.dataset.tooltip = "Введите число (Enter — применить, пусто — сбросить, Esc — отмена)";
    wrap.appendChild(inp);

    let done = false;
    const commit = async (cancel = false) => {
      if (done) return;
      done = true;
      if (cancel) { rerender(); return; }
      const raw = inp.value.trim().replace(",", ".");
      if (raw === "") {
        if (cb.initiative != null) await applyCombatantInitiative(combat, cb, null);
        else rerender();
        return;
      }
      const parsed = Number(raw);
      if (!Number.isFinite(parsed)) {
        ui.notifications?.warn?.("Инициатива должна быть числом (например, 14 или 12.5).");
        rerender();
        return;
      }
      const next = Math.round(parsed * 100) / 100;
      if (next !== cb.initiative) await applyCombatantInitiative(combat, cb, next);
      else rerender();
    };
    inp.addEventListener("pointerdown", stop);
    inp.addEventListener("mousedown", stop);
    inp.addEventListener("click", stop);
    inp.addEventListener("dblclick", stop);
    inp.addEventListener("keydown", (ev) => {
      ev.stopPropagation();
      if (ev.key === "Enter") { ev.preventDefault(); commit(false); }
      else if (ev.key === "Escape") { ev.preventDefault(); commit(true); }
    });
    inp.addEventListener("blur", () => commit(false));
    box.appendChild(wrap);
    inp.focus();
    inp.select();
  };

  if (cb.initiative == null) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "whc-init-set-btn";
    btn.dataset.tooltip = "Задать инициативу вручную";
    btn.setAttribute("aria-label", "Задать инициативу вручную");
    btn.innerHTML = `<i class="fa-solid fa-pen" aria-hidden="true"></i>`;
    btn.addEventListener("pointerdown", stop);
    btn.addEventListener("mousedown", stop);
    btn.addEventListener("click", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      openInlineInput("");
    });
    box.appendChild(btn);
    return;
  }

  // Foundry v13/v14 выводит число в .initiative или .score — заменяем целиком одной кликабельной плашкой без дублей и лишних стрелок.
  const curText = fmtInitValue(cb.initiative);
  const badge = document.createElement("button");
  badge.type = "button";
  badge.className = "initiative whc-init-btn";
  badge.textContent = curText;
  badge.dataset.tooltip = "Клик — изменить инициативу вручную";
  badge.setAttribute("aria-label", `Инициатива ${curText} — нажмите для правки`);
  for (const evt of ["pointerdown", "mousedown", "dblclick"]) badge.addEventListener(evt, stop);
  badge.addEventListener("click", (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    openInlineInput(curText);
  });

  box.innerHTML = "";
  box.appendChild(badge);
}

/** Жизненные показатели актора для полоски. */
function vitals(actor) {
  const s = actor?.system || {};
  switch (actor?.type) {
    case "horde": {
      const v = Number(s.magnitude?.value) || 0, m = Number(s.magnitude?.start) || v || 1;
      return { label: "Магнитуда", v, m, crit: 0, icon: "two-shadows" };
    }
    case "vehicle": {
      const v = Number(s.structure?.value) || 0, m = Number(s.derived?.structureMax ?? s.structure?.max) || v || 1;
      return { label: "Структура", v, m, crit: Number(s.structure?.critical) || 0, icon: "battle-tank" };
    }
    case "ship": {
      const h = s.hullIntegrity || s.hull || {};
      const v = Number(h.value) || 0, m = Number(s.derived?.hullIntegrityMax ?? h.max) || v || 1;
      return { label: "Прочность", v, m, crit: 0, icon: "spaceship" };
    }
    default: {
      const v = Number(s.wounds?.value) || 0, m = Number(s.wounds?.max) || v || 1;
      const thr = Number(s.fatigue?.max) || ((Number(s.characteristics?.t?.bonus) || 0) + (Number(s.characteristics?.wp?.bonus) || 0));
      return { label: "Раны", v, m, crit: Number(s.wounds?.critical) || 0, icon: "heart-beats",
        fat: Number(s.fatigue?.value) || 0, fatMax: thr };
    }
  }
}
/** Словесное состояние для чужих глаз. */
function vagueState(vt) {
  if (vt.crit > 0) return "Критическое";
  const p = vt.v / vt.m;
  return p >= 1 ? "Невредим" : p > 0.6 ? "Задет" : p > 0.25 ? "Ранен" : "Тяжело ранен";
}
const canSee = (actor) => game.user.isGM || actor?.isOwner;

/** Ключ отношения токена (friendly / neutral / hostile) для цветовой каймы портрета. */
function dispositionKey(cb, actor) {
  const d = cb?.token?.disposition ?? actor?.prototypeToken?.disposition;
  if (d === 1) return "friendly";
  if (d === -1) return "hostile";
  if (d === 0 || d === -2) return "neutral";
  return actor?.hasPlayerOwner ? "friendly" : "neutral";
}

function vitalsHtml(actor, cb = null, isActive = false) {
  const vt = vitals(actor);
  const pct = Math.max(0, Math.min(100, Math.round(vt.v / vt.m * 100)));
  const tone = vt.crit > 0 ? "crit" : pct > 60 ? "ok" : pct > 25 ? "mid" : "low";
  const see = canSee(actor);
  const num = see ? `${vt.v}/${vt.m}${vt.crit ? ` <b class="whc-crit">−${vt.crit}</b>` : ""}` : vagueState(vt);
  const fat = see && vt.fat ? `<span class="whc-fat" data-tooltip="Усталость ${vt.fat}${vt.fatMax ? ` из ${vt.fatMax} (порог потери сознания)` : ""}">${gi("battery-25", { cls: "gi-sm" })}${vt.fat}</span>` : "";
  let reactMini = "";
  const combatStarted = Boolean(cb?.combat?.started ?? game.combat?.started);
  if (see && cb && combatStarted && !isActive && ["character", "daemon", "demonPrince"].includes(actor.type)) {
    const b = getTurnBudget(cb);
    if (b.reactMax > 0) {
      const spent = b.react <= 0;
      const tip = `Реакции в этом Раунде: ${b.react}/${b.reactMax}`;
      reactMini = `<span class="whc-react-mini${spent ? " is-spent" : " has-react"}" data-tooltip="${esc(tip)}"><i class="whc-rm-pip" aria-hidden="true"></i>${b.react}</span>`;
    }
  }
  return `<div class="whc-vitals" data-tooltip="${esc(vt.label)}"><div class="whc-bar ${tone}"><i style="width:${vt.crit ? 100 : pct}%"></i></div>
    <span class="whc-num">${gi(vt.icon, { cls: "gi-sm" })}${num}</span>${fat}${reactMini}</div>`;
}

/** Состояния с пояснениями (из значков актора). */
function conditionChips(actor) {
  const c = actor.system?.conditions || {};
  const ids = new Set();
  for (const e of actor.effects) for (const id of e.statuses ?? []) ids.add(id);
  return [...ids].map(id => {
    const s = statusInfo(id); if (!s) return "";
    const n = s.rounds && Number(c[s.rounds]) > 0 ? ` ${c[s.rounds]}р` : s.level && Number(c[s.level]) > 0 ? ` ${c[s.level]}` : "";
    return `<span class="whc-chip" data-tooltip="${esc(`${s.name}${n}: ${s.hint}`)}"><img src="${s.img}" alt="">${esc(s.name)}${n}</span>`;
  }).join("");
}

/** Оружие для быстрой атаки. */
function quickWeapons(actor) {
  if (actor.type === "ship") {
    return actor.items.filter(i => i.type === "component" && !i.system?.stored && i.system?.kind === "weapon" && !isShipNodeDown(i.system));
  }
  const ws = actor.items.filter(i => i.type === "weapon");
  if (actor.type === "character" || actor.type === "daemon" || actor.type === "demonPrince") return ws.filter(i => i.system.equipped);
  return ws;
}

function weaponEffClipMax(actor, w) {
  const s = w.system || {};
  if (actor.type === "ship" || actor.type === "vehicle") return Number(s.magazineMax) || 0;
  const modFx = getModEffects(actor, w);
  const ammo = s.loadedAmmoId ? actor.items?.get?.(s.loadedAmmoId) || null : null;
  return effectiveClip(w, modFx, ammo);
}

function reminders(actor) {
  const out = [];
  const c = actor.system?.conditions || {};
  if (c.unconscious) out.push({ t: "Без сознания — Ход пропускается.", bad: true });
  else if (c.stunned) out.push({ t: `Оглушён${Number(c.stunnedRounds) ? ` (${c.stunnedRounds} р.)` : ""} — без Действий и Реакций.`, bad: true });
  if (c.pinned) out.push({ t: "Подавлен: в укрытии — одно Полудействие и −20 BS." });
  for (const w of quickWeapons(actor)) {
    if (actor.type === "ship") continue;
    const s = w.system || {};
    const ranged = !["melee", "thrown"].includes(s.weaponClass);
    const clipMax = weaponEffClipMax(actor, w);
    if (ranged && clipMax > 0 && clipMax <= 9999 && !(Number(s.magazineCur) > 0)) out.push({ t: `${w.name}: магазин пуст — перезарядка.`, bad: true });
    if (s.needsRecharge) out.push({ t: `${w.name}: подзарядка — в этот Ход не стреляет.` });
  }
  if (actor.system?.meleeStance && actor.system.meleeStance !== "standard") {
    const st = CONFIG.WARHAMMER?.MELEE_STANCES?.[actor.system.meleeStance];
    if (st) out.push({ t: `Стойка: ${st.label || actor.system.meleeStance}.` });
  }
  const ap = actor.getFlag?.(SYS, "activePrayer");
  if (ap?.id && Number(ap.rounds) > 0) {
    const pName = actor.items?.get(ap.id)?.name || "Молитва";
    out.push({ t: `Молитва «${pName}» (${ap.rounds} р.).` });
  }
  const nlT = Number(canvas?.scene?.getFlag?.(SYS, "night")?.terror) || 0;
  if (nlT >= 3) out.push({ t: `Ужас сцены ${nlT}/10${nlT >= 9 ? " (рядовые бегут, приказы W−10)" : nlT >= 6 ? " (Орды −1d5 Магнитуды)" : " (−10 Страх/Подавление против VIII)"}.` });
  return out;
}

function turnPanel(combat) {
  const cb = combat?.combatant;
  if (!combat?.started || !cb) return "";
  const actor = cb.actor;
  const own = actor && canSee(actor);
  const idx = combat.turns.findIndex(t => t.id === cb.id);
  const next = combat.turns.slice(idx + 1).concat(combat.turns.slice(0, idx)).find(t => !t.defeated);
  const c = actor?.system?.conditions || {};
  const budget = getTurnBudget(cb);
  const autoOn = isAutoCombatResolveOn();
  const aimState = actor?.system?.aiming || "none";
  const acts = [];
  let tacBar = "";
  const myTok = cb.token?.object ?? actor?.getActiveTokens?.()?.[0] ?? null;
  const tgtTok = [...(game.user?.targets ?? [])].find(t => (t.actor ?? t.document?.actor)?.id !== actor?.id) || null;
  let shipGeo = null;
  if (own && actor) {
    if (actor.type === "ship") {
      tacBar = buildShipTacticalBarHtml(actor, myTok, tgtTok);
      if (tgtTok) shipGeo = computeShipArcAndRange(actor, myTok, tgtTok);
    } else if (actor.type === "vehicle") {
      tacBar = buildVehicleTacticalBarHtml(actor, myTok, tgtTok);
    }
    for (const w of quickWeapons(actor).slice(0, 4)) {
      const s = w.system || {};
      const isShipWpn = actor.type === "ship";
      const ranged = isShipWpn || !["melee", "thrown"].includes(s.weaponClass);
      const clipMax = isShipWpn ? 0 : weaponEffClipMax(actor, w);
      const dry = !isShipWpn && ranged && clipMax > 0 && clipMax <= 9999 && !(Number(s.magazineCur) > 0);
      const label = w.name.split(" / ").pop().replace(/\s*\(.*\)\s*$/, "");
      if (dry) {
        acts.push(`<button type="button" class="whc-act" data-whc="reload" data-item="${w.id}" data-tooltip="Перезарядить: ${esc(w.name)}">${gi("reload-gun-barrel", { cls: "gi-sm" })}${esc(label)}</button>`);
      } else if (isShipWpn) {
        const wg = shipGeo?.evaluateWeapon?.(w) || null;
        const oob = Boolean(wg && (wg.arcOk === false || wg.outOfRange));
        const tagBits = [];
        if (wg?.arcAbbr) tagBits.push(wg.arcAbbr);
        if (wg?.outOfRange) tagBits.push("вне дальн.");
        else if (wg?.arcOk === false) tagBits.push("вне дуги");
        else if (wg?.band != null) tagBits.push(wg.band > 0 ? `+${wg.band}` : `${wg.band}`);
        const tagHtml = tagBits.length ? `<em class="whc-act-tag">${esc(tagBits.join("·"))}</em>` : "";
        const tip = `Огонь из батареи: ${w.name}${wg?.arcOk === false ? " (цель вне дуги)" : wg?.outOfRange ? " (вне максимальной дальности)" : ""}`;
        acts.push(`<button type="button" class="whc-act${oob ? " whc-oob" : ""}" data-whc="attack" data-item="${w.id}" data-tooltip="${esc(tip)}">${gi("crosshair", { cls: "gi-sm" })}${esc(label)}${tagHtml}</button>`);
      } else {
        acts.push(`<button type="button" class="whc-act" data-whc="attack" data-item="${w.id}" data-tooltip="ЛКМ — выбрать цель и диалог атаки · Shift+ЛКМ — ⚡ Быстрая атака по текущей цели">${gi(ranged ? "crosshair" : "crossed-swords", { cls: "gi-sm" })}${esc(label)}</button>`);
      }
    }
    if (actor.type === "ship") {
      const readyMacros = actor.items.filter(i => i.type === "component" && !i.system?.stored && i.system?.kind === "weapon" && i.system?.weapon?.wType === "macrobattery" && !isShipNodeDown(i.system));
      if (readyMacros.length >= 2) {
        acts.push(`<button type="button" class="whc-act" data-whc="ship-salvo" data-tooltip="Объединённый залп макробатарей">${gi("bright-explosion", { cls: "gi-sm" })}Залп</button>`);
      }
      acts.push(`<button type="button" class="whc-act" data-whc="ship-ram" data-tooltip="Таран корабля">${gi("rocket", { cls: "gi-sm" })}Таран</button>`);
      acts.push(`<button type="button" class="whc-act" data-whc="ship-boarding" data-tooltip="Абордаж (встречный Command)">${gi("two-shadows", { cls: "gi-sm" })}Абордаж</button>`);
      acts.push(`<button type="button" class="whc-act" data-whc="ship-turrets" data-tooltip="Огонь турелей против торпед и МЛА">${gi("checked-shield", { cls: "gi-sm" })}Турели</button>`);
      if (actor.system?.voidShieldsDown) {
        acts.push(`<button type="button" class="whc-act whc-on" data-whc="ship-shields-up" data-tooltip="Восстановить Пустотные Щиты корабля">${gi("shield", { cls: "gi-sm" })}Щиты ↺</button>`);
      }
    } else if (actor.type === "vehicle") {
      if (!actor.system?.derived?.swerveDisabled) {
        acts.push(`<button type="button" class="whc-act" data-whc="veh-swerve" data-tooltip="Вираж — реакция уклонения техникой">${gi("steering-wheel", { cls: "gi-sm" })}Вираж</button>`);
      }
      acts.push(`<button type="button" class="whc-act" data-whc="veh-ram" data-tooltip="Таран техникой">${gi("battle-tank", { cls: "gi-sm" })}Таран</button>`);
    }
    if (["character", "daemon", "demonPrince"].includes(actor.type)) {
      const aimLbl = aimState === "half" ? "Прицел +10" : aimState === "full" ? "Прицел +20" : "Прицел";
      acts.push(`<button type="button" class="whc-act ${aimState !== "none" ? "whc-on" : ""}" data-whc="aim" data-tooltip="ЛКМ — цикл: Нет → ½Д (+10) → ПД (+20) · ПКМ — сбросить прицел без траты ОД">${gi("targeted", { cls: "gi-sm" })}${aimLbl}</button>`);
    }
    if (c.prone) acts.push(`<button type="button" class="whc-act" data-whc="stand" data-tooltip="Полудействие (1 ОД)">${gi("run", { cls: "gi-sm" })}Встать</button>`);
    if (c.burning) acts.push(`<button type="button" class="whc-act" data-whc="douse" data-tooltip="Полудействие, тест A−20">${gi("fire-extinguisher", { cls: "gi-sm" })}Потушиться</button>`);
    acts.push(`<button type="button" class="whc-act" data-whc="command" data-tooltip="Командный Пульт">${gi("megaphone", { cls: "gi-sm" })}</button>`);
    acts.push(`<button type="button" class="whc-act" data-whc="sheet" data-tooltip="Открыть лист">${gi("id-card", { cls: "gi-sm" })}</button>`);
    acts.push(`<button type="button" class="whc-act whc-end" data-whc="end">${gi("fast-forward-button", { cls: "gi-sm" })}${c.stunned || c.unconscious ? "Пропустить Ход" : "Конец Хода"}</button>`);
  }
  const apPips = Array.from({ length: Math.max(1, budget.apMax) }, (_, i) =>
    `<i class="whc-pip ${i < budget.ap ? "on" : ""}" data-whc="set-ap" data-val="${i + 1 === budget.ap ? i : i + 1}" data-tooltip="ОД (полудействия): клик — изменить"></i>`).join("");
  const rPips = Array.from({ length: Math.max(1, budget.reactMax) }, (_, i) =>
    `<i class="whc-pip react ${i < budget.react ? "on" : ""}" data-whc="set-react" data-val="${i + 1 === budget.react ? i : i + 1}" data-tooltip="Реакции в этом Раунде: клик — изменить"></i>`).join("");
  const budgetBar = (own && actor && ["character", "daemon", "demonPrince"].includes(actor.type)) ? `
    <div class="whc-budget">
      <span class="whc-bgrp"><small>ОД</small>${apPips}<b>${budget.ap}/${budget.apMax}</b></span>
      <span class="whc-bgrp"><small>Реакц.</small>${rPips}<b>${budget.react}/${budget.reactMax}</b></span>
      ${game.user.isGM ? `<button type="button" class="whc-auto-pill ${autoOn ? "on" : ""}" data-whc="toggle-auto" data-tooltip="Авто-применение оставшегося урона после Уклонения/Парирования">⚡ Авто-бой: ${autoOn ? "ВКЛ" : "ВЫКЛ"}</button>` : ""}
    </div>` : "";
  const rem = own && actor ? reminders(actor) : [];
  return `<section class="whc-turn" data-combatant-id="${cb.id}">
    <div class="whc-turn-head">
      <img src="${esc(cb.img || actor?.img || "icons/svg/mystery-man.svg")}" alt="">
      <div class="whc-turn-id"><small>Раунд ${combat.round} · Ход ${idx + 1}/${combat.turns.length}</small><b>${esc(cb.name)}</b>
        ${actor ? vitalsHtml(actor, cb, true) : ""}</div>
    </div>
    ${budgetBar}
    ${tacBar}
    ${actor ? `<div class="whc-chips">${conditionChips(actor)}</div>` : ""}
    ${rem.length ? `<ul class="whc-rem">${rem.map(r => `<li class="${r.bad ? "bad" : ""}">${esc(r.t)}</li>`).join("")}</ul>` : ""}
    ${acts.length ? `<div class="whc-acts">${acts.join("")}</div>` : ""}
    ${next ? `<div class="whc-next">Следующий: <b>${esc(next.name)}</b></div>` : ""}
  </section>`;
}

async function onAction(ev, combat) {
  const btn = ev.target.closest("[data-whc]"); if (!btn) return;
  ev.preventDefault(); ev.stopPropagation();
  if (btn.dataset.busy === "1") return;
  if (btn.closest(".whc-turn")?.dataset.combatantId !== combat?.combatant?.id) return;
  const actor = combat?.combatant?.actor; if (!actor) return;
  btn.dataset.busy = "1";
  try {
    return await _runTrackerAction(btn, actor, combat, ev);
  } catch (err) {
    console.error("Warhammer DBC | combat tracker action:", err);
  } finally {
    delete btn.dataset.busy;
  }
}

async function _runTrackerAction(btn, actor, combat, ev = null) {
  const kind = btn.dataset.whc;
  if (kind === "end") return combat.nextTurn();
  if (kind === "sheet") return actor.sheet.render(true);
  if (kind === "command") return game.warhammerDBC?.openCommandConsole?.(actor.id);
  if (kind === "toggle-auto" && game.user.isGM) {
    const cur = isAutoCombatResolveOn();
    await game.settings.set(SYS, "autoCombatResolve", !cur);
    return rerender();
  }
  if (kind === "set-ap") {
    await setTurnBudget(combat.combatant, { ap: Number(btn.dataset.val) || 0 });
    return rerender();
  }
  if (kind === "set-react") {
    await setTurnBudget(combat.combatant, { react: Number(btn.dataset.val) || 0 });
    return rerender();
  }
  if (kind === "aim") {
    const cur = actor.system?.aiming || "none";
    const next = cur === "none" ? "half" : cur === "half" ? "full" : "none";
    await actor.update({ "system.aiming": next });
    if (next === "half" || next === "full") await spendAP(actor, 1);
    return rerender();
  }
  if (kind === "stand") {
    await spendAP(actor, 1);
    return actor.update({ "system.conditions.prone": false });
  }
  if (kind === "douse") {
    const fat = evaluateFatiguePenalty(actor, "ag").penalty;
    const thr = (Number(actor.system.characteristics?.ag?.total) || 0) - 20 + fat;
    const r = await new Roll("1d100").evaluate();
    const res = evalTest(r.total, thr, testOpts(actor, "ag"));
    // Потушить себя (стр. 43): полудействие (1 ОД), персонаж падает на землю (Лежит).
    await spendAP(actor, 1);
    const upd = { "system.conditions.prone": true };
    if (res.success) {
      upd["system.conditions.burning"] = false;
      if (actor.getFlag?.(SYS, "burningFormula")) upd[`flags.${SYS}.-=burningFormula`] = null;
    }
    await actor.update(upd);
    return ChatMessage.create(applyChatMode({ speaker: ChatMessage.getSpeaker({ actor }), rolls: [r],
      content: `<div class="wh-roll-result"><div class="roll-header">Потушить себя — ${esc(actor.name)}</div>
        <div class="roll-threshold">A−20${fat ? ` ${fat >= 0 ? "+" : "−"}${Math.abs(fat)} (уст.)` : ""}: порог <b>${thr}</b>, бросок <b>${r.total}</b></div>
        <div class="roll-outcome">${res.success ? `<span class="roll-success">Пламя сбито (персонаж лежит)</span>` : `<span class="roll-failure">Всё ещё горит (персонаж лежит)</span>`}</div></div>` }, chatMode()));
  }
  if (kind === "ship-salvo") return actor.sheet?._showSalvoDialog?.();
  if (kind === "ship-ram") return actor.sheet?._showRamDialog?.();
  if (kind === "ship-boarding") return actor.sheet?._showBoardingDialog?.();
  if (kind === "ship-turrets") return actor.sheet?._showTurretDialog?.();
  if (kind === "ship-shields-up") {
    await actor.update({ "system.voidShieldsDown": false });
    ui.notifications?.info?.(`${actor.name}: Пустотные щиты восстановлены.`);
    return rerender();
  }
  if (kind === "veh-swerve") {
    const { _performSwerve } = await import("./vehicle/swerve.mjs");
    return _performSwerve(actor);
  }
  if (kind === "veh-ram") {
    const { showRamDialog } = await import("./vehicle/ram.mjs");
    return showRamDialog(actor);
  }
  if (kind === "reload") {
    const item = actor.items.get(btn.dataset.item); if (!item) return;
    if (actor.type === "vehicle") return actor.sheet?._reloadVehicleWeapon?.(item);
    return _reloadWeapon(actor, item);
  }
  if (kind === "attack") {
    const item = actor.items.get(btn.dataset.item); if (!item) return;
    if (actor.type === "ship") return actor.sheet?._aimAndFire?.(item);
    if (ev?.shiftKey && ["character", "daemon", "demonPrince"].includes(actor.type)) {
      return executeQuickAttack(actor, item);
    }
    const sheet = actor.sheet;
    const go = () => actor.type === "horde" ? sheet._hordeAttackDialog?.(item.id)
      : actor.type === "vehicle" ? sheet._showVehicleFireDialog?.(item)
      : sheet._showAttackDialog?.(item);
    const { beginTargeting } = await import("./aim.mjs");
    return beginTargeting(actor, item, go);
  }
}

let _rerender = null;
function rerender() {
  const hasMain = Boolean(ui.combat?.rendered);
  const hasPop = Boolean(ui.combat?.popout?.rendered);
  if (!hasMain && !hasPop) return;
  clearTimeout(_rerender);
  _rerender = setTimeout(() => {
    if (ui.combat?.rendered) ui.combat.render();
    if (ui.combat?.popout?.rendered) ui.combat.popout.render();
  }, 120);
}
const inCombat = (actor) => !!actor && (game.combat?.combatants ?? []).some(c =>
  actor.token ? c.tokenId === actor.token.id : c.actor === actor
);

let _trackerRegistered = false;

export function registerTracker() {
  if (_trackerRegistered) return;
  _trackerRegistered = true;
  registerTurnDock();

  try {
    game.settings.register(SYS, "manualInitiativeEdit", {
      name: "Ручное изменение Инициативы в трекере боя",
      hint: "Позволяет ГМу и владельцам токенов вручную менять значение Инициативы и сдвигать порядок хода стрелками в трекере боя.",
      scope: "world",
      config: true,
      type: Boolean,
      default: true,
      onChange: () => rerender()
    });
  } catch (e) { /* уже зарегистрировано */ }

  Hooks.on("renderCombatTracker", (app, html) => {
    const root = html instanceof HTMLElement ? html : html?.[0];
    if (!root) return;
    const combat = app.viewed ?? game.combat;
    if (combat) {
      for (const li of root.querySelectorAll("li.combatant[data-combatant-id]")) {
        const cb = combat.combatants.get(li.dataset.combatantId);
        const actor = cb?.actor;
        if (cb || actor) li.dataset.disp = dispositionKey(cb, actor);
        if (cb) mountManualInitiative(li, combat, cb);
        if (!actor) continue;
        li.querySelector(".whc-vitals")?.remove();
        li.querySelector(".whc-v2-row")?.remove();
        const isActive = combat.started && combat.combatant?.id === cb.id;
        const showDetails = canSee(actor);
        const nameEl = li.querySelector(".token-name .name");
        nameEl?.insertAdjacentHTML("afterend", vitalsHtml(actor, cb, isActive));
        const rowState = collectCombatantRowState(actor, cb, { isActive, showDetails });
        const rowExtrasHtml = buildCombatantRowExtrasHtml(rowState, { canAct: showDetails, isActive });
        if (rowExtrasHtml) {
          (li.querySelector(".whc-vitals") || nameEl)?.insertAdjacentHTML("afterend", rowExtrasHtml);
        }
        li.classList.add(`whc-type-${actor.type}`);
      }
      bindCombatantRowHandlers(root, combat);
    }

    root.querySelector(".whc-tools-deck")?.remove();
    root.querySelector(".whc-gm-bar")?.remove();
    const isGM = Boolean(game.user?.isGM);
    const autoInitOn = isGM ? isAutoInitiativeOn() : false;
    const skipDeadOn = isGM ? isAutoSkipDefeatedOn() : false;
    const toolsRowHtml = isGM
      ? `<div class="whc-tools-row is-gm" role="toolbar" aria-label="Боевые инструменты">
          <button type="button" class="cg-raw whc-gm-btn is-tool is-swarm" data-whc-gm="swarm" data-tooltip="Залп отряда, массовый урон/статусы и нумерация токенов"><i class="fa-solid fa-users-rays" aria-hidden="true"></i><span>Залп отряда</span></button>
          <button type="button" class="cg-raw whc-gm-btn is-tool is-saves" data-whc-gm="group-saves" data-tooltip="Групповые спасброски — Страх, Подавление, Яд, Огонь и произвольные тесты"><i class="fa-solid fa-shield-halved" aria-hidden="true"></i><span>Спасброски</span></button>
          <button type="button" class="cg-raw whc-gm-btn is-tool is-telemetry" data-whc-gm="telemetry" data-tooltip="Разбор сражения — боевая телеметрия, MVP и отчёт в летопись"><i class="fa-solid fa-chart-column" aria-hidden="true"></i><span>Разбор боя</span></button>
          <button type="button" class="cg-raw whc-gm-btn is-tool is-squad" data-whc-gm="squad" data-tooltip="Отряд и Когезия — доктрины, Отрядный/Соло-режим и пул Когезии"><i class="fa-solid fa-people-group" aria-hidden="true"></i><span>Отряд · Когезия</span></button>
        </div>
        <div class="whc-gm-bar" role="toolbar" aria-label="Быстрые настройки трекера ГМа">
          <button type="button" class="cg-raw whc-gm-btn is-add" data-whc-gm="add-no-init" data-tooltip="Добавить выделенные на сцене токены в бой БЕЗ броска Инициативы (также работает Shift+клик в Token HUD)"><i class="fa-solid fa-user-plus" aria-hidden="true"></i><span>Без броска</span></button>
          <button type="button" class="cg-raw whc-gm-btn ${autoInitOn ? "on" : ""}" data-whc-gm="toggle-auto-init" data-tooltip="Автоброс Инициативы при добавлении токенов в бой: ${autoInitOn ? "ВКЛ" : "ВЫКЛ"} (клик — переключить)"><i class="fa-solid fa-dice-d20" aria-hidden="true"></i><span>Авто-иниц: ${autoInitOn ? "ВКЛ" : "ВЫКЛ"}</span></button>
          <button type="button" class="cg-raw whc-gm-btn ${skipDeadOn ? "on" : ""}" data-whc-gm="toggle-skip-dead" data-tooltip="Автоматически пропускать ход мёртвых/побеждённых: ${skipDeadOn ? "ВКЛ" : "ВЫКЛ"}"><i class="fa-solid fa-skull" aria-hidden="true"></i><span>Пропуск: ${skipDeadOn ? "ВКЛ" : "ВЫКЛ"}</span></button>
        </div>`
      : `<div class="whc-tools-row is-player" role="toolbar" aria-label="Боевые инструменты игрока">
          <button type="button" class="cg-raw whc-gm-btn is-tool is-squad" data-whc-gm="squad" data-tooltip="Отряд и Когезия — доктрины, Отрядный/Соло-режим и пул Когезии"><i class="fa-solid fa-people-group" aria-hidden="true"></i><span>Отряд · Когезия</span></button>
          <button type="button" class="cg-raw whc-gm-btn is-tool is-telemetry" data-whc-gm="telemetry" data-tooltip="Разбор сражения — статистика и сводка боя"><i class="fa-solid fa-chart-column" aria-hidden="true"></i><span>Разбор боя</span></button>
        </div>`;
    const deckHtml = `<div class="whc-tools-deck">${toolsRowHtml}</div>`;
    const header = root.querySelector(".combat-tracker-header");
    const listEl = root.querySelector("ol.combat-tracker");
    if (header) header.insertAdjacentHTML("afterend", deckHtml);
    else if (listEl) listEl.insertAdjacentHTML("beforebegin", deckHtml);
    const deck = root.querySelector(".whc-tools-deck");
    deck?.addEventListener("click", async (ev) => {
      const b = ev.target.closest("[data-whc-gm]");
      if (!b) return;
      ev.preventDefault();
      ev.stopPropagation();
      const act = b.dataset.whcGm;
      if (act === "add-no-init" && isGM) {
        await addSelectedTokensToCombat({ rollInitiative: false });
        return;
      }
      if (act === "toggle-auto-init" && isGM) {
        await game.settings.set(SYS, "autoInitiative", !isAutoInitiativeOn());
        rerender();
        return;
      }
      if (act === "toggle-skip-dead" && isGM) {
        await game.settings.set(SYS, "autoSkipDefeated", !isAutoSkipDefeatedOn());
        rerender();
        return;
      }
      if (act === "swarm" && isGM) {
        game.warhammerDBC?.openGmSwarmDialog?.();
        return;
      }
      if (act === "group-saves" && isGM) {
        game.warhammerDBC?.openGroupSaveDialog?.();
        return;
      }
      if (act === "telemetry") {
        game.warhammerDBC?.openCombatTelemetry?.();
        return;
      }
      if (act === "squad") {
        game.warhammerDBC?.openSquadCohesion?.();
      }
    });

    root.querySelector(".whc-turn")?.remove();
    if (combat) {
      const panel = turnPanel(combat);
      const list = root.querySelector("ol.combat-tracker");
      if (panel && list) {
        list.insertAdjacentHTML("beforebegin", panel);
        const turnEl = root.querySelector(".whc-turn");
        turnEl.addEventListener("click", ev => onAction(ev, combat));
        turnEl.addEventListener("contextmenu", async ev => {
          const aimBtn = ev.target.closest('[data-whc="aim"]');
          if (!aimBtn || turnEl.dataset.combatantId !== combat.combatant?.id) return;
          ev.preventDefault(); ev.stopPropagation();
          const act = combat?.combatant?.actor;
          if (act && (act.system?.aiming || "none") !== "none") {
            await act.update({ "system.aiming": "none" });
            rerender();
          }
        });
      }
    }
    scheduleTurnDock();
  });
  // Раны/состояния/ОД участника боя меняются — обновить трекер (игнорируем несвязанные флаги вроде заметок/кэша).
  const _affectsTracker = (ch) => {
    if (!ch || typeof ch !== "object") return true;
    if ("name" in ch || "img" in ch) return true;
    const s = ch.system;
    if (s && ("wounds" in s || "structure" in s || "magnitude" in s || "fatigue" in s || "conditions" in s || "aiming" in s || "defensiveStance" in s || "actionPoints" in s || "reactions" in s || "hull" in s)) return true;
    const wf = ch.flags?.[SYS];
    if (wf && ("turnBudget" in wf || "overwatch" in wf || "shaken" in wf || "aeternumEffects" in wf || "hiddenName" in wf)) return true;
    return false;
  };
  Hooks.on("updateActor", (actor, change) => { if (inCombat(actor) && _affectsTracker(change)) rerender(); });
  Hooks.on("updateCombatant", () => rerender());
  for (const h of ["createActiveEffect", "updateActiveEffect", "deleteActiveEffect"]) Hooks.on(h, (eff) => { if (inCombat(eff.parent)) rerender(); });
  Hooks.on("updateItem", (item) => { if ((item.type === "weapon" || item.type === "component") && inCombat(item.parent)) rerender(); });
  Hooks.on("targetToken", (user) => {
    if (user?.id !== game.user?.id) return;
    const actType = game.combat?.started ? game.combat?.combatant?.actor?.type : "";
    if (actType === "ship" || actType === "vehicle") rerender();
  });

  // Подзарядка (стр. 170): выстрел → следующий Ход оружие заряжается → потом снова готово (только при движении боя вперёд).
  Hooks.on("combatTurnChange", async (combat, prior, current) => {
    if (game.users.activeGM?.id !== game.user.id) return;
    const pr = Number(prior?.round ?? 0), cr = Number(current?.round ?? 0);
    const pt = Number(prior?.turn ?? -1), ct = Number(current?.turn ?? -1);
    if (!(cr > pr || (cr === pr && ct > pt))) return;
    const prev = combat.combatants.get(prior?.combatantId)?.actor;
    const next = combat.combatants.get(current?.combatantId)?.actor;
    try {
      if (prev) {
        const done = prev.items.filter(i => i.type === "weapon" && i.system.needsRecharge && i.getFlag(SYS, "rechargeArmed"));
        if (done.length) await prev.updateEmbeddedDocuments("Item", done.map(i => ({ _id: i.id, "system.needsRecharge": false, [`flags.${SYS}.rechargeArmed`]: false })));
      }
      if (next) {
        const arm = next.items.filter(i => i.type === "weapon" && i.system.needsRecharge && !i.getFlag(SYS, "rechargeArmed"));
        if (arm.length) await next.updateEmbeddedDocuments("Item", arm.map(i => ({ _id: i.id, [`flags.${SYS}.rechargeArmed`]: true })));
        if (next.type === "ship") {
          await resolveShipTurnStart(next);
        }
      }
    } catch (e) { console.error("Warhammer DBC | Подзарядка/ход корабля:", e); }
  });
}

export { WH_STATUSES };
