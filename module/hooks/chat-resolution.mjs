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
import { esc }                         from "../helpers/html.mjs";
import { checkTypedReactionAvailable } from "../automation/combat/reaction-tracker.mjs";
import { getSetting }                  from "../automation/core/utils.mjs";
import { storedTargets, defenderActor, dmgFromDataset } from "./dataset.mjs";

function _resolveDefender(message) {
  const sel = canvas.tokens?.controlled?.[0]?.actor;
  if (sel?.isOwner) return sel;
  return defenderActor(message);
}

/** Обновляет визуальный статус отбитых/применённых попаданий и баннер резолюции. */
function _renderResolutionBanner(message, html) {
  const res = message?.getFlag?.("warhammer-dbc", "resolution");
  if (!res) return;

  const card = html.querySelector(".wh-roll-result");
  const isMultiTarget = Boolean(res.byTarget && Object.keys(res.byTarget).length > 1);
  const dmgBtns = [...html.querySelectorAll(".wh-apply-dmg-btn")];
  const ev = Math.max(0, Number(res.evaded) || 0);
  if (!isMultiTarget) {
    dmgBtns.forEach((b, idx) => {
      if (idx < ev) {
        b.classList.add("wh-evaded");
        b.disabled = true;
        b.title = `Отбито (${res.verb})`;
      } else if (res.applied) {
        b.classList.add("wh-applied");
      }
    });
  } else if (res.applied) {
    dmgBtns.forEach(b => b.classList.add("wh-applied"));
  }

  const allBtn = html.querySelector(".wh-apply-all-btn");
  if (allBtn) {
    if (res.applied || (!isMultiTarget && res.left <= 0)) {
      allBtn.disabled = true;
      allBtn.textContent = (!isMultiTarget && res.left <= 0) ? "Отбито" : "Применено";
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
    const entries = isMultiTarget ? Object.values(res.byTarget) : [res];
    const allEvaded = entries.every(e => (Number(e.left) || 0) <= 0);
    const tone = allEvaded ? "ok" : (res.applied ? "done" : "warn");
    const txt = entries.map(e => {
      const safeDefName = esc(e.defenderName);
      const safeVerb = esc(e.verb);
      return (Number(e.left) || 0) <= 0
        ? `${safeDefName} (${safeVerb}): все ${e.totalHits} попад. отбиты!`
        : `${safeDefName} (${safeVerb}): отбито ${e.evaded}/${e.totalHits}, прошло ${e.left}${e.applied ? " · урон применён" : ""}`;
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

  // Уклонение
  html.querySelectorAll(".wh-dodge-btn").forEach(btn => {
    btn.addEventListener("click", async (ev) => {
      ev.preventDefault();
      const defender = _resolveDefender(message);
      if (!defender) {
        return ui.notifications.warn("⚠️ Выберите токен защищающегося персонажа на сцене!");
      }
      if (getSetting("enableTypedReactions", true)) {
        const check = checkTypedReactionAvailable(defender, "dodge");
        if (!check.ok) {
          return ui.notifications.warn(`${defender.name}: ${check.reason}`);
        }
      }
      const extraMod = parseInt(ev.currentTarget.dataset.extraMod || "0");
      const evHits = parseInt(ev.currentTarget.dataset.hits || "1") || 1;
      const evCost = parseInt(ev.currentTarget.dataset.cost || "1") || 1;
      const defRes = await _performDodge(defender, extraMod, evHits, evCost);
      if (defRes?.ok) await handleDefenseFromCard(message, defender, defRes, dmgFromDataset, "dodge");
    });
  });

  // Парирование
  html.querySelectorAll(".wh-parry-btn").forEach(btn => {
    btn.addEventListener("click", async (ev) => {
      ev.preventDefault();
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
      const extraMod = parseInt(ev.currentTarget.dataset.extraMod || "0");
      const evHits = parseInt(ev.currentTarget.dataset.hits || "1") || 1;
      const evCost = parseInt(ev.currentTarget.dataset.cost || "1") || 1;
      const ds = ev.currentTarget.dataset;
      const attackerSize = ds.attackerSize !== undefined && ds.attackerSize !== "" ? parseInt(ds.attackerSize, 10) : null;
      const defRes = await _performParry(defender, extraMod, evHits, evCost, {
        unarmedAttack: ds.unarmedAttack === "1",
        attackerSize: Number.isFinite(attackerSize) ? attackerSize : null,
        attackerPowerField: ds.powerField === "1"
      });
      if (defRes?.ok) await handleDefenseFromCard(message, defender, defRes, dmgFromDataset, "parry");
    });
  });

  // Вираж (реакция техники — как Уклонение, но Operate − Размер×10)
  html.querySelectorAll(".wh-swerve-btn").forEach(btn => {
    btn.addEventListener("click", async (ev) => {
      ev.preventDefault();
      const defender = _resolveDefender(message);
      if (!defender) {
        return ui.notifications.warn("⚠️ Выберите токен машины на сцене!");
      }
      const extraMod = parseInt(ev.currentTarget.dataset.extraMod || "0");
      const evHits = parseInt(ev.currentTarget.dataset.hits || "1") || 1;
      const evCost = parseInt(ev.currentTarget.dataset.cost || "1") || 1;
      const defRes = await _performSwerve(defender, extraMod, evHits, evCost);
      if (defRes?.ok) await handleDefenseFromCard(message, defender, defRes, dmgFromDataset);
    });
  });

  // 1-клик «⚡ Авто-резолв» (защита цели → оставшийся урон)
  html.querySelectorAll(".wh-auto-resolve-btn").forEach(btn => {
    btn.addEventListener("click", async (ev) => {
      ev.preventDefault();
      ev.currentTarget.disabled = true;
      try {
        await autoResolveAttackMessage(message, dmgFromDataset);
      } finally {
        if (!message?.getFlag?.("warhammer-dbc", "resolution")?.applied) ev.currentTarget.disabled = false;
      }
    });
  });

  // Применение урона (цель — отмеченная сейчас, иначе сохранённая в карточке)
  html.querySelectorAll(".wh-apply-dmg-btn").forEach(btn => {
    btn.addEventListener("click", async (ev) => {
      ev.preventDefault();
      const applied = await showApplyDamageDialog(dmgFromDataset(ev.currentTarget.dataset), {
        targets: storedTargets(message),
        attackMessageId: message.id
      });
      if (applied) ev.currentTarget.classList.add("wh-applied");
    });
  });

  // «Применить всё / оставшиеся»: применяет только непробитые защитой попадания
  html.querySelectorAll(".wh-apply-all-btn").forEach(btn => {
    btn.addEventListener("click", async (ev) => {
      ev.preventDefault();
      const doc = new DOMParser().parseFromString(message.content, "text/html");
      const allHits = [...doc.querySelectorAll(".roll-apply-dmg-section .wh-apply-dmg-btn")].map(b => dmgFromDataset(b.dataset));
      const curRes = message?.getFlag?.("warhammer-dbc", "resolution");
      const { remaining } = computeRemainingHits(allHits, curRes?.evaded || 0);
      if (!remaining.length) return;
      const tokens = damageCandidates(storedTargets(message));
      if (!tokens.length) return ui.notifications.warn("⚠️ Выберите или отметьте токен цели!");
      ev.currentTarget.disabled = true;
      for (const t of tokens) await applyDamageToToken(t, remaining, { attackMessageId: message.id });
      html.querySelectorAll(".wh-apply-dmg-btn").forEach(b => b.classList.add("wh-applied"));
      if (curRes) await saveAttackResolution(message, { ...curRes, applied: true });
    });
  });
}
