// module/combat/tracker-v2-rows.mjs
// ═════════════════════════════════════════════════════════════════════════════
//  Трекер боя 2.0: компактная тактическая строка состояния бойца (ОД, Реакции,
//  активные состояния, Дозор/OW и 1-клик мини-действия для ГМа/владельца).
//  Слой L3 (combat/): без импортов из apps/, sheets/, boot/, seed/.
// ═════════════════════════════════════════════════════════════════════════════

import { NS, esc } from "../helpers/html.mjs";
import { actorItemsArray } from "../helpers/utils.mjs";
import { getTurnBudget, executeQuickAttack } from "./auto-combat.mjs";
import { _performDodge } from "./defense.mjs";
import { getOverwatchState } from "./maneuver-opposed.mjs";

const BUDGET_ACTOR_TYPES = new Set(["character", "daemon", "demonPrince"]);
const _boundTrackers = new WeakMap();

function _readFlag(doc, key) {
  if (!doc) return undefined;
  if (typeof doc.getFlag === "function") {
    try { return doc.getFlag(NS, key); } catch { /* fallback below */ }
  }
  return doc.flags?.[NS]?.[key];
}

function _activeStatusSet(actor) {
  const set = new Set();
  const effects = actor?.effects;
  if (!effects) return set;
  const list = Array.isArray(effects) ? effects : (Array.isArray(effects.contents) ? effects.contents : [...effects]);
  for (const eff of list) {
    if (!eff || eff.disabled) continue;
    const sts = eff.statuses;
    if (!sts) continue;
    for (const id of sts) {
      if (id) set.add(String(id));
    }
  }
  return set;
}

function _findPrimaryWeapon(actor) {
  if (!actor) return { id: "", name: "" };
  const items = actorItemsArray(actor);
  if (actor.type === "ship") {
    const w = items.find(i => i?.type === "component" && !i.system?.stored && i.system?.kind === "weapon" && !i.system?.damaged && !i.system?.unpowered && !i.system?.destroyed);
    return w ? { id: String(w.id || w._id || ""), name: String(w.name || "") } : { id: "", name: "" };
  }
  const weapons = items.filter(i => i?.type === "weapon");
  if (!weapons.length) return { id: "", name: "" };
  const needsEquipped = !actor.type || BUDGET_ACTOR_TYPES.has(actor.type);
  const pool = needsEquipped ? weapons.filter(w => Boolean(w.system?.equipped)) : weapons;
  if (!pool.length) return { id: "", name: "" };

  const mainId = String(actor.system?.hands?.main || _readFlag(actor, "mainHandId") || "");
  const picked = (mainId && pool.find(w => String(w.id || w._id || "") === mainId)) || pool[0];
  return picked
    ? { id: String(picked.id || picked._id || ""), name: String(picked.name || "") }
    : { id: "", name: "" };
}

function _collectTacticalPills(actor, combatant) {
  const c = actor?.system?.conditions || {};
  const sts = _activeStatusSet(actor);
  const pills = [];

  const bleedLevel = Math.max(
    Number(c.bleedingLevel) || 0,
    Number(c.haemorrhagingLevel) || 0,
    typeof c.bleeding === "number" ? c.bleeding : 0,
    Number(_readFlag(actor, "bleedingLevel")) || 0,
    Number(_readFlag(actor, "bleedingStacks")) || 0
  );
  if (c.bleeding || c.haemorrhaging || bleedLevel > 0 || sts.has("bleeding") || sts.has("haemorrhaging")) {
    const lvl = bleedLevel > 0 ? Math.trunc(bleedLevel) : 1;
    pills.push({
      key: "bleeding",
      label: `Кров. ${lvl}`,
      tooltip: `Кровотечение (ур. ${lvl}): тест d10 в конце Хода`,
      tone: "crit",
      icon: "fa-droplet"
    });
  }

  if (c.burning || sts.has("burning")) {
    pills.push({
      key: "burning",
      label: "Горит",
      tooltip: "Горит: тест W+0 в начале Хода, 1d10 E(Fl) в конце Хода",
      tone: "fire",
      icon: "fa-fire"
    });
  }

  const stunR = Math.max(
    Number(c.stunnedRounds) || 0,
    typeof c.stunned === "number" ? c.stunned : 0
  );
  if (c.stunned || stunR > 0 || sts.has("stunned")) {
    const r = Math.trunc(stunR);
    pills.push({
      key: "stunned",
      label: r > 0 ? `Оглуш. ${r}р` : "Оглуш.",
      tooltip: r > 0 ? `Оглушён (${r} р.): без Действий и Реакций` : "Оглушён: без Действий и Реакций",
      tone: "crit",
      icon: "fa-bolt"
    });
  }

  if (c.pinned || sts.has("pinned")) {
    pills.push({
      key: "pinned",
      label: "Подавл.",
      tooltip: "Подавлен: только 1 Полудействие, −20 BS, тест W+0 в конце Хода",
      tone: "warn",
      icon: "fa-shield-halved"
    });
  }

  if (c.prone || sts.has("prone")) {
    pills.push({
      key: "prone",
      label: "Лежит",
      tooltip: "Лежит: в рукопашной −20 (по нему +20), встать — 1 ОД",
      tone: "warn",
      icon: "fa-person-falling"
    });
  }

  const blindR = Math.max(Number(c.blindedRounds) || 0, typeof c.blinded === "number" ? c.blinded : 0);
  if (c.blinded || blindR > 0 || sts.has("blinded")) {
    const r = Math.trunc(blindR);
    pills.push({
      key: "blinded",
      label: r > 0 ? `Ослепл. ${r}р` : "Ослепл.",
      tooltip: "Ослеплён: WS/BS −30, провал зрительных тестов",
      tone: "warn",
      icon: "fa-eye-slash"
    });
  }

  if (c.unconscious || sts.has("unconscious")) {
    pills.push({
      key: "unconscious",
      label: "Без созн.",
      tooltip: "Без сознания: Ход пропускается, цель Беспомощна",
      tone: "crit",
      icon: "fa-skull"
    });
  }

  if (c.helpless || sts.has("helpless")) {
    pills.push({
      key: "helpless",
      label: "Беспом.",
      tooltip: "Беспомощен: авто-попадания в упор/рукопашной и ×2 урон",
      tone: "crit",
      icon: "fa-link"
    });
  }

  if (c.deafened || sts.has("deafened")) {
    pills.push({
      key: "deafened",
      label: "Оглуш. слух",
      tooltip: "Оглох: провал тестов на слух",
      tone: "muted",
      icon: "fa-volume-xmark"
    });
  }

  const shakenFlag = Boolean(
    c.shaken || sts.has("shaken")
    || _readFlag(actor, "shaken")
    || _readFlag(actor, "shock")
    || _readFlag(combatant, "shaken")
  );
  if (shakenFlag) {
    pills.push({
      key: "shaken",
      label: "Шок",
      tooltip: "Шок / Потрясён: штраф к действиям и концентрации",
      tone: "warn",
      icon: "fa-wave-square"
    });
  }

  const owActor = getOverwatchState(actor);
  const owCbRaw = _readFlag(combatant, "overwatch");
  const ow = owActor || (owCbRaw && typeof owCbRaw === "object" && owCbRaw.active === true ? owCbRaw : null);
  if (ow?.active) {
    const detail = [ow.weaponName, ow.coneAngle ? `${ow.coneAngle}°` : ""].filter(Boolean).join(", ");
    pills.push({
      key: "overwatch",
      label: "OW",
      tooltip: detail ? `Перехват (Overwatch): ${detail}` : "Перехват (Overwatch): сектор под прицелом",
      tone: "ow",
      icon: "fa-crosshairs"
    });
  }

  return pills;
}

/**
 * Чистый сборщик тактического состояния строки участника боя (100% Node-testable).
 * @param {object} actor
 * @param {object} combatant
 * @param {{ isActive?: boolean, showDetails?: boolean }} [opts]
 */
export function collectCombatantRowState(actor, combatant = null, { isActive = false, showDetails = true } = {}) {
  const actorType = actor ? String(actor.type || "character") : "";
  const hasBudget = Boolean(actor && BUDGET_ACTOR_TYPES.has(actorType));

  let ap = 0;
  let apMax = 0;
  let react = 0;
  let reactMax = 0;
  if (actor && hasBudget) {
    const cbProxy = combatant
      ? {
          ...combatant,
          actor: combatant.actor ?? actor,
          getFlag: typeof combatant.getFlag === "function"
            ? combatant.getFlag.bind(combatant)
            : ((ns, k) => combatant.flags?.[ns]?.[k])
        }
      : { actor, getFlag: () => undefined };
    const b = getTurnBudget(cbProxy);
    ap = Math.max(0, Number(b?.ap) || 0);
    apMax = Math.max(0, Number(b?.apMax) || 0);
    react = Math.max(0, Number(b?.react) || 0);
    reactMax = Math.max(0, Number(b?.reactMax) || 0);
  }

  const pills = actor ? _collectTacticalPills(actor, combatant) : [];
  const primary = _findPrimaryWeapon(actor);
  const canDodge = Boolean(
    actor && (BUDGET_ACTOR_TYPES.has(actorType) || (actorType === "vehicle" && actor.system?.derived?.walker))
  );

  return {
    actorId: String(actor?.id || ""),
    combatantId: String(combatant?.id || ""),
    actorType,
    isActive: Boolean(isActive),
    showDetails: Boolean(showDetails),
    hasBudget,
    ap,
    apMax,
    react,
    reactMax,
    pills,
    hasOverwatch: pills.some(p => p.key === "overwatch"),
    firstWeaponId: primary.id,
    firstWeaponName: primary.name,
    canDodge
  };
}

/**
 * Собирает компактную HTML-полосу Tracker 2.0 для `li.combatant`.
 * Для чужих врагов при `showDetails=false` скрывает числовые ОД/Реакции, оставляя только видимые значки состояний.
 */
export function buildCombatantRowExtrasHtml(state, { canAct = false, isActive = false } = {}) {
  if (!state) return "";
  const active = Boolean(isActive || state.isActive);
  const showNumbers = Boolean(state.showDetails && state.hasBudget);
  const pills = Array.isArray(state.pills) ? state.pills : [];
  const allowActions = Boolean(canAct);

  if (!showNumbers && !pills.length && !allowActions) return "";

  const ap = Math.max(0, Math.trunc(Number(state.ap) || 0));
  const apMax = Math.max(0, Math.trunc(Number(state.apMax) || 0));
  const react = Math.max(0, Math.trunc(Number(state.react) || 0));
  const reactMax = Math.max(0, Math.trunc(Number(state.reactMax) || 0));

  const budgetHtml = showNumbers
    ? `<span class="whc-v2-budget">
        <span class="whc-v2-stat whc-v2-ap${ap <= 0 ? " is-empty" : ""}" data-tooltip="${esc(`Очки Действий (Полудействия): ${ap}/${apMax}`)}">ОД <b>${ap}/${apMax}</b></span>
        <span class="whc-v2-stat whc-v2-react${react <= 0 ? " is-empty" : ""}" data-tooltip="${esc(`Реакции в этом Раунде: ${react}/${reactMax}`)}">Р <b>${react}/${reactMax}</b></span>
      </span>`
    : "";

  const pillsHtml = pills.length
    ? `<span class="whc-v2-pills">${pills.map(p =>
        `<span class="whc-v2-pill is-${esc(p.tone || "warn")}" data-whc-pill="${esc(p.key)}" data-tooltip="${esc(p.tooltip || p.label)}">${esc(p.label)}</span>`
      ).join("")}</span>`
    : "";

  const actionBtns = [];
  if (allowActions) {
    if (state.firstWeaponId) {
      const wpnTip = state.firstWeaponName ? `Быстрая атака: ${state.firstWeaponName}` : "Быстрая атака";
      actionBtns.push(
        `<button type="button" class="whc-v2-btn is-atk" data-whc-row-act="quick-attack" data-weapon-id="${esc(state.firstWeaponId)}" data-tooltip="${esc(wpnTip)}" aria-label="${esc(wpnTip)}"><i class="fa-solid fa-crosshairs" aria-hidden="true"></i></button>`
      );
    }
    if (state.canDodge) {
      actionBtns.push(
        `<button type="button" class="whc-v2-btn is-dodge" data-whc-row-act="dodge" data-tooltip="Быстрое Уклонение" aria-label="Быстрое Уклонение"><i class="fa-solid fa-person-running" aria-hidden="true"></i></button>`
      );
    }
    actionBtns.push(
      `<button type="button" class="whc-v2-btn is-sheet" data-whc-row-act="sheet" data-tooltip="Открыть лист бойца" aria-label="Открыть лист бойца"><i class="fa-solid fa-id-card" aria-hidden="true"></i></button>`
    );
    if (active) {
      actionBtns.push(
        `<button type="button" class="whc-v2-btn is-next" data-whc-row-act="next-turn" data-tooltip="Передать ход следующему" aria-label="Передать ход следующему"><i class="fa-solid fa-forward-step" aria-hidden="true"></i></button>`
      );
    }
  }
  const actionsHtml = actionBtns.length ? `<span class="whc-v2-acts">${actionBtns.join("")}</span>` : "";

  return `<div class="whc-v2-row${active ? " is-active" : ""}" data-combatant-id="${esc(state.combatantId)}">${budgetHtml}${pillsHtml}${actionsHtml}</div>`;
}

/**
 * Делегирует клики по 1-клик мини-кнопкам Tracker 2.0 на `ol.combat-tracker`.
 * Безопасно заменяет старый слушатель при повторном рендере без утечек.
 */
export function bindCombatantRowHandlers(root, combat) {
  if (!root || typeof root.querySelector !== "function") return;
  const host = root.querySelector("ol.combat-tracker") || root;
  if (!host || typeof host.addEventListener !== "function") return;

  const prev = _boundTrackers.get(host);
  if (prev?.controller) prev.controller.abort();
  else if (prev?.onClick && typeof host.removeEventListener === "function") host.removeEventListener("click", prev.onClick);

  const controller = typeof AbortController === "function" ? new AbortController() : null;

  const onClick = async (ev) => {
    const btn = ev.target?.closest?.("[data-whc-row-act]");
    if (!btn) return;
    ev.preventDefault();
    ev.stopPropagation();
    if (btn.dataset.busy === "1") return;

    const act = btn.dataset.whcRowAct;
    const cid = btn.closest("[data-combatant-id]")?.dataset.combatantId
      || btn.closest("li.combatant")?.dataset.combatantId
      || "";
    const cb = combat?.combatants?.get?.(cid)
      || (Array.isArray(combat?.combatants) ? combat.combatants.find(x => x?.id === cid) : null);
    const actor = cb?.actor;
    if (!actor) return;

    const user = globalThis.game?.user;
    if (user && !user.isGM && !actor.isOwner) return;

    btn.dataset.busy = "1";
    try {
      if (act === "sheet") {
        actor.sheet?.render?.(true);
        return;
      }
      if (act === "next-turn") {
        if (combat?.started && combat.combatant?.id === cb.id && typeof combat.nextTurn === "function") {
          await combat.nextTurn();
        }
        return;
      }
      if (act === "dodge") {
        await _performDodge(actor);
        return;
      }
      if (act === "quick-attack") {
        const wId = btn.dataset.weaponId || "";
        const items = actorItemsArray(actor);
        const wpn = (wId && (actor.items?.get?.(wId) || items.find(i => String(i.id || i._id) === wId)))
          || items.find(i => i?.type === "weapon" && i.system?.equipped)
          || items.find(i => i?.type === "weapon");
        if (!wpn) {
          globalThis.ui?.notifications?.warn?.(`${actor.name}: нет экипированного оружия для быстрой атаки.`);
          return;
        }
        if (actor.type === "ship") {
          actor.sheet?._aimAndFire?.(wpn);
        } else if (actor.type === "vehicle") {
          actor.sheet?._showVehicleFireDialog?.(wpn);
        } else if (actor.type === "horde") {
          actor.sheet?._hordeAttackDialog?.(wpn.id);
        } else {
          await executeQuickAttack(actor, wpn);
        }
      }
    } catch (err) {
      console.error("Warhammer DBC | tracker-v2 row action:", err);
    } finally {
      delete btn.dataset.busy;
    }
  };

  _boundTrackers.set(host, { controller, onClick });
  if (controller) host.addEventListener("click", onClick, { signal: controller.signal });
  else host.addEventListener("click", onClick);
}
