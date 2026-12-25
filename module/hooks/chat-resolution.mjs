import { hitsForDefender, hitCountForDefender } from "../elite/wych.mjs";
import { sightParryModifier } from "../elite/night-support.mjs";
import { inevitableDefense } from "../elite/xenos-passives.mjs";
// module/hooks/chat-resolution.mjs
// Живой статус резолюции атаки и обработчики защиты/применения урона на карточках чата.

import { _performDodge, _performParry } from "../combat/defense.mjs";
import { showApplyDamageDialog, damageCandidates, applyDamageToToken } from "../combat/damage.mjs";
import {
  handleDefenseFromCard,
  autoResolveAttackMessage,
  saveAttackResolution,
  computeRemainingHits
} from "../combat/auto-combat.mjs";
import { _performSwerve }              from "../combat/vehicle.mjs";
import { readAttackResolution } from "../combat/auto-combat/resolution.mjs";
import { esc }                         from "../helpers/html.mjs";
import { checkTypedReactionAvailable } from "../automation/combat/reaction-tracker.mjs";
import { getSetting }                  from "../automation/core/utils.mjs";
import { storedTargets, defenderActor, dmgFromDataset } from "./dataset.mjs";

const resolvingCards = new WeakSet();

function _resolveDefender(message) {
  const sel = canvas.tokens?.controlled?.[0]?.actor;
  if (sel?.isOwner) return sel;
  return defenderActor(message);
}

/** Обновляет визуальный статус отбитых/применённых попаданий и баннер резолюции. */
function _renderResolutionBanner(message, html) {
  const res = readAttackResolution(message);
  if (!res) return;

  const card = html.querySelector(".wh-roll-result");
  const isMultiTarget = storedTargets(message).length > 1
    || Boolean(res.byTarget && Object.keys(res.byTarget).length > 1);
  const dmgBtns = [...html.querySelectorAll(".roll-apply-dmg-section .wh-apply-dmg-btn:not(.wh-deflagrate-btn), .roll-damage-section .wh-apply-dmg-btn:not(.wh-deflagrate-btn), .cc-acts .wh-apply-dmg-btn:not(.wh-deflagrate-btn)")];
  const ev = Math.max(0, Number(res.evaded) || 0);
  if (!isMultiTarget) {
    dmgBtns.forEach((b, idx) => {
      const line = b.closest(".roll-hit-line, .roll-damage-hit");
      if (idx < ev) {
        b.classList.add("wh-evaded");
        b.disabled = true;
        b.title = `Отбито (${res.verb})`;
        line?.classList.add("is-evaded");
      } else if (res.applied || res.appliedHits?.includes(idx)) {
        b.disabled = true;
        b.classList.add("wh-applied");
        line?.classList.add("is-applied");
      }
    });
  } else if (res.applied) {
    dmgBtns.forEach(b => {
      b.disabled = true;
      b.classList.add("wh-applied");
      b.closest(".roll-hit-line, .roll-damage-hit")?.classList.add("is-applied");
    });
  }

  const allEvadedBy = e => (Number(e.left) || 0) <= 0 && !e.appliedHits?.length;
  const allBtn = html.querySelector(".wh-apply-all-btn");
  if (allBtn) {
    if (res.applied || (!isMultiTarget && res.left <= 0)) {
      allBtn.disabled = true;
      allBtn.textContent = (!isMultiTarget && allEvadedBy(res)) ? "Отбито" : "Применено";
    } else if (!isMultiTarget) {
      allBtn.textContent = `Применить оставшиеся (${res.left})`;
    }
  }

  const autoBtn = html.querySelector(".wh-auto-resolve-btn");
  if (autoBtn && res.applied) {
    autoBtn.disabled = true;
    autoBtn.textContent = "✓ Разрешено";
  }

  if (card && !card.querySelector(".wh-res-banner")) {
    const entries = (isMultiTarget && res.byTarget) ? Object.values(res.byTarget) : [res];
    const allEvaded = entries.every(allEvadedBy);
    const tone = allEvaded ? "ok" : (res.applied ? "done" : "warn");
    const txt = entries.map(e => {
      const safeDefName = esc(e.defenderName);
      const safeVerb = esc(e.verb);
      const received = e.appliedHits?.length ? e.totalHits - e.evaded : e.left;
      return allEvadedBy(e)
        ? `${safeDefName} (${safeVerb}): все ${e.totalHits} попад. отбиты!`
        : `${safeDefName} (${safeVerb}): отбито ${e.evaded}/${e.totalHits}, прошло ${received}${e.applied ? " · урон применён" : ""}`;
    }).join(" · ");
    const banner = document.createElement("div");
    banner.className = `wh-res-banner ${tone}`;
    banner.innerHTML = `<i class="fa-solid ${allEvaded ? "fa-shield-halved" : "fa-bolt"}"></i><span>${txt}</span>`;
    const acts = card.querySelector(".cc-acts");
    if (acts) acts.before(banner); else card.append(banner);
  }
}

/** Привязывает обработчики защиты, авто-резолва и применения урона на карточке чата. */
export function bindChatResolutionHandlers(message, html) {
  _renderResolutionBanner(message, html);
  // Пока идёт обработка одного попадания, «Применить всё» и авторазрешение
  // ещё видят старое состояние той же карточки, даже в другом окне чата.
  const bindAction = (btn, action) => btn.addEventListener("click", async ev => {
    if (resolvingCards.has(message)) return;
    resolvingCards.add(message);
    try { await action(ev); }
    finally { resolvingCards.delete(message); }
  });

  // Уклонение
  const hit = html.querySelector(".roll-apply-dmg-section .wh-apply-dmg-btn");
  const defense = actor => inevitableDefense(actor, message, hit?.dataset.weaponProps);
  if (hit && message.flags?.["warhammer-dbc"]?.psyCast && !html.querySelector(".wh-dodge-btn")
      && [...(globalThis.canvas?.tokens?.placeables ?? [])].some(t => t.actor?.isOwner && defense(t.actor).psy)) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "wh-dodge-btn";
    btn.textContent = "Неизбежный · Уклонение";
    btn.dataset.inevitable = "1";
    btn.dataset.hits = String(html.querySelectorAll(".roll-apply-dmg-section .wh-apply-dmg-btn").length);
    hit.closest(".roll-apply-dmg-section").append(btn);
  }
  html.querySelectorAll(".wh-dodge-btn:not(.wh-pinning-btn)").forEach(btn => {
    bindAction(btn, async (ev) => {
      ev.preventDefault();
      const el = ev.currentTarget;
      if (el.disabled) return;
      const defender = _resolveDefender(message);
      if (!defender) {
        return ui.notifications.warn("⚠️ Выберите токен защищающегося персонажа на сцене!");
      }
      const { psy, grouped } = defense(defender);
      if (el.dataset.inevitable && !psy) return ui.notifications.warn("Уклонение доступно только с талантом «Неизбежный» против действующей психосилы.");
      if (getSetting("enableTypedReactions", true)) {
        const check = checkTypedReactionAvailable(defender, "dodge");
        if (!check.ok) {
          return ui.notifications.warn(`${defender.name}: ${check.reason}`);
        }
      }
      el.disabled = true;
      try {
        const extraMod = parseInt(el.dataset.extraMod || "0", 10) || 0;
        const evHits = hitCountForDefender(message, defender, parseInt(el.dataset.hits || "1", 10) || 1);
        const evCost = parseInt(el.dataset.cost || "1", 10) || 1;
        const atkMeta = message?.flags?.["warhammer-dbc"]?.attack || null;
        const feintAttacker = atkMeta?.tokenUuid || atkMeta?.actorUuid || atkMeta?.actorId || null;
        const defRes = await _performDodge(defender, psy ? 0 : extraMod, evHits, evCost, grouped, { attacker: feintAttacker });
        if (defRes?.ok) await handleDefenseFromCard(message, defender, defRes, dmgFromDataset, "dodge");
      } finally {
        el.disabled = false;
      }
    });
  });

  // Парирование
  html.querySelectorAll(".wh-parry-btn").forEach(btn => {
    bindAction(btn, async (ev) => {
      ev.preventDefault();
      const el = ev.currentTarget;
      if (el.disabled) return;
      const defender = _resolveDefender(message);
      if (!defender) {
        return ui.notifications.warn("⚠️ Выберите токен защищающегося персонажа на сцене!");
      }
      if (getSetting("enableTypedReactions", true)) {
        const check = checkTypedReactionAvailable(defender, "parry");
        if (!check.ok) {
          return ui.notifications.warn(`${defender.name}: ${check.reason}`);
        }
      }
      el.disabled = true;
      try {
        const ds = el.dataset;
        const extraMod = parseInt(ds.extraMod || "0", 10) || 0;
        const evHits = hitCountForDefender(message, defender, parseInt(ds.hits || "1", 10) || 1);
        const evCost = parseInt(ds.cost || "1", 10) || 1;
        const attackerSize = ds.attackerSize !== undefined && ds.attackerSize !== "" ? parseInt(ds.attackerSize, 10) : null;
        const atkMeta = message?.flags?.["warhammer-dbc"]?.attack || null;
        const feintAttacker = atkMeta?.tokenUuid || atkMeta?.actorUuid || atkMeta?.actorId || null;
        const defRes = await _performParry(defender, extraMod + sightParryModifier(defender, message), evHits, evCost, {
          grouped: defense(defender).grouped,
          unarmedAttack: ds.unarmedAttack === "1",
          unarmedWarrior: ds.unarmedWarrior === "1",
          attackerFlexible: ds.flexible === "1",
          attackerSize: Number.isFinite(attackerSize) ? attackerSize : null,
          attackerPowerField: ds.powerField === "1",
          attackerPowerFieldChance: parseInt(ds.powerFieldChance || "75", 10) || 75,
          attacker: feintAttacker
        });
        if (defRes?.ok) await handleDefenseFromCard(message, defender, defRes, dmgFromDataset, "parry");
      } finally {
        el.disabled = false;
      }
    });
  });

  // Вираж (реакция техники — как Уклонение, но Operate − Размер×10)
  html.querySelectorAll(".wh-swerve-btn").forEach(btn => {
    bindAction(btn, async (ev) => {
      ev.preventDefault();
      const el = ev.currentTarget;
      if (el.disabled) return;
      const defender = _resolveDefender(message);
      if (!defender) {
        return ui.notifications.warn("⚠️ Выберите токен машины на сцене!");
      }
      if (getSetting("enableTypedReactions", true)) {
        const check = checkTypedReactionAvailable(defender, "swerve");
        if (!check.ok) {
          return ui.notifications.warn(`${defender.name}: ${check.reason}`);
        }
      }
      el.disabled = true;
      try {
        const extraMod = parseInt(el.dataset.extraMod || "0", 10) || 0;
        const evHits = hitCountForDefender(message, defender, parseInt(el.dataset.hits || "1", 10) || 1);
        const evCost = parseInt(el.dataset.cost || "1", 10) || 1;
        const defRes = await _performSwerve(defender, extraMod, evHits, evCost);
        if (defRes?.ok) await handleDefenseFromCard(message, defender, defRes, dmgFromDataset, "swerve");
      } finally {
        el.disabled = false;
      }
    });
  });

  // 1-клик «⚡ Авто-резолв» (защита цели → оставшийся урон)
  html.querySelectorAll(".wh-auto-resolve-btn").forEach(btn => {
    bindAction(btn, async (ev) => {
      ev.preventDefault();
      const el = ev.currentTarget;
      if (el.disabled) return;
      el.disabled = true;
      try {
        await autoResolveAttackMessage(message, dmgFromDataset);
      } finally {
        if (!readAttackResolution(message)?.applied) el.disabled = false;
      }
    });
  });

  // Применение урона (цель — отмеченная сейчас, иначе сохранённая в карточке; Shift+клик — окно предпросмотра)
  html.querySelectorAll(".wh-apply-dmg-btn").forEach(btn => {
    if (!btn.dataset.tooltip && !btn.title) {
      btn.title = "Применить урон (Shift+клик — предпросмотр поглощения и правка зоны/укрытия)";
    }
    bindAction(btn, async (ev) => {
      ev.preventDefault();
      const el = ev.currentTarget;
      if (el.dataset.busy === "1") return;
      el.dataset.busy = "1";
      try {
        const buttons = [...html.querySelectorAll(".wh-apply-dmg-btn:not(.wh-deflagrate-btn)")];
        const index = buttons.indexOf(el);
        const track = index >= 0 && !!(message?.getFlag?.("warhammer-dbc", "attack") || message?.getFlag?.("warhammer-dbc", "psyCast"));
        const applyHit = async (token, data, opts) => {
          const key = token.document?.uuid || token.uuid;
          const previous = readAttackResolution(message);
          const entry = previous?.byTarget?.[key] || (!previous?.byTarget ? previous : null);
          if (previous?.applied || entry?.applied || entry?.appliedHits?.includes(index) || index < (entry?.evaded || 0)) return false;
          const incoming = hitsForDefender(message, token.actor, buttons);
          if (index >= incoming.length) {
            ui.notifications.info("Сверхловкость · это попадание по выбранной цели отменено.");
            return false;
          }
          if (!await applyDamageToToken(token, data, opts)) return false;
          const appliedHits = [...(entry?.appliedHits || []), index];
          const left = computeRemainingHits(incoming, entry?.evaded, appliedHits).remaining.length;
          const next = {
            ...entry, defenderName: token.actor?.name, defenderUuid: token.actor?.uuid,
            defenderId: token.actor?.id, defenderTokenUuid: key, verb: entry?.verb || "Без защиты",
            evaded: entry?.evaded || 0, totalHits: incoming.length, appliedHits, left, applied: left === 0, ts: Date.now()
          };
          await saveAttackResolution(message, { ...next, byTarget: { [key]: next } });
          return true;
        };
        const applied = await showApplyDamageDialog(dmgFromDataset(el.dataset), {
          ...(track ? { applyHit } : {}),
          targets: storedTargets(message),
          attackMessageId: message.id,
          forceDialog: Boolean(ev.shiftKey)
        });
        if (applied) el.classList.add("wh-applied");
      } finally {
        delete el.dataset.busy;
      }
    });
  });

  // «Применить всё / оставшиеся»: учитывает per-target evaded, исключает кнопки Выгорания и корректно снимает блокировку.
  html.querySelectorAll(".wh-apply-all-btn").forEach(btn => {
    bindAction(btn, async (ev) => {
      ev.preventDefault();
      const el = ev.currentTarget;
      if (el.disabled) return;
      const doc = new DOMParser().parseFromString(message.content, "text/html");
      const allHits = [...doc.querySelectorAll(".roll-apply-dmg-section .wh-apply-dmg-btn:not(.wh-deflagrate-btn), .roll-damage-section .wh-apply-dmg-btn:not(.wh-deflagrate-btn)")]
        .map(b => dmgFromDataset(b.dataset));
      if (!allHits.length) return;
      const curRes = readAttackResolution(message);
      const byTarget = (curRes?.byTarget && typeof curRes.byTarget === "object") ? curRes.byTarget : {};
      const storedUuids = storedTargets(message);
      const tokens = damageCandidates(storedUuids);
      if (!tokens.length) return ui.notifications.warn("⚠️ Выберите или отметьте токен цели!");

      el.disabled = true;
      let allOk = true;
      let anyApplied = false;
      const updatedByTarget = {};
      let lastTargetEntry = null;
      try {
        for (const t of tokens) {
          const tActor = t?.actor ?? t?.document?.actor;
          const tokUuid = t?.document?.uuid || t?.uuid || "";
          const tokKey = tokUuid || tActor?.uuid || tActor?.id || "";
          const targetRes = (tokKey && byTarget[tokKey])
            || (!Object.keys(byTarget).length ? curRes : null);
          if (curRes?.applied || targetRes?.applied) continue;
          const evadedForTarget = Math.max(0, Number(targetRes?.evaded) || 0);
          const incoming = hitsForDefender(message, tActor, allHits);
          const { remaining } = computeRemainingHits(incoming, evadedForTarget, targetRes?.appliedHits);
          const mkEntry = () => (targetRes
            ? { ...targetRes, applied: true, ts: Date.now() }
            : {
                defenderName: tActor?.name || "Цель",
                defenderId: tActor?.id || "",
                defenderUuid: tActor?.uuid || "",
                defenderTokenUuid: tokUuid,
                verb: "Без защиты",
                evaded: evadedForTarget,
                totalHits: incoming.length,
                left: remaining.length,
                applied: true,
                ts: Date.now()
              });
          if (!remaining.length) {
            const entry = mkEntry();
            if (tokKey) updatedByTarget[tokKey] = entry;
            lastTargetEntry = entry;
            anyApplied = true;
            continue;
          }
          const ok = Boolean(await applyDamageToToken(t, remaining, { attackMessageId: message.id }));
          if (ok) {
            anyApplied = true;
            const entry = mkEntry();
            if (tokKey) updatedByTarget[tokKey] = entry;
            lastTargetEntry = entry;
          } else {
            allOk = false;
          }
        }
        const mergedByTarget = { ...byTarget, ...updatedByTarget };
        const hasUnresolvedAoE = storedUuids.length > 1
          && !storedUuids.every(u => Boolean(mergedByTarget[u]?.applied));

        if (anyApplied) {
          if (allOk && !hasUnresolvedAoE) {
            html.querySelectorAll(".roll-apply-dmg-section .wh-apply-dmg-btn:not(.wh-deflagrate-btn), .roll-damage-section .wh-apply-dmg-btn:not(.wh-deflagrate-btn), .cc-acts .wh-apply-dmg-btn:not(.wh-deflagrate-btn)")
              .forEach(b => {
                b.classList.add("wh-applied");
                b.closest(".roll-hit-line, .roll-damage-hit")?.classList.add("is-applied");
              });
          }
          const base = curRes || lastTargetEntry || {
            defenderName: "Цель",
            verb: "Без защиты",
            evaded: 0,
            totalHits: allHits.length,
            left: allHits.length
          };
          await saveAttackResolution(message, {
            ...base,
            applied: allOk && !hasUnresolvedAoE,
            ...(Object.keys(updatedByTarget).length ? { byTarget: updatedByTarget } : {})
          });
        }
      } finally {
        const freshRes = readAttackResolution(message);
        const freshByTarget = (freshRes?.byTarget && typeof freshRes.byTarget === "object")
          ? { ...byTarget, ...freshRes.byTarget, ...updatedByTarget }
          : { ...byTarget, ...updatedByTarget };
        const unresolvedAoE = storedUuids.length > 1
          && !storedUuids.every(u => Boolean(freshByTarget[u]?.applied));
        const freshApplied = Boolean(freshRes?.applied);
        if (unresolvedAoE || (!freshApplied && !(anyApplied && allOk))) el.disabled = false;
      }
    });
  });
}
