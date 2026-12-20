// module/hooks/chat-abilities.mjs
// Обработчики особых кнопок способностей и пси-реакций в карточках чата.

import { rollPsyOpposed }          from "../combat/psy-opposed.mjs";
import { dispatchPsyApply }        from "../combat/psy-effects.mjs";
import { markDead }                from "../combat/crit-fx.mjs";
import { guardAndConsumeReactionOnClick } from "../automation/combat/reaction-tracker.mjs";
import { evaluateFatiguePenalty }  from "../helpers/fatigue.mjs";
import { resolveTokenActor }       from "../helpers/actor-resolve.mjs";
import { evalTest, testOpts }      from "../helpers/test.mjs";
import { chatMode, applyChatMode } from "../helpers/utils.mjs";
import { esc }                     from "../helpers/html.mjs";
import { defenderActor, storedTargets } from "./dataset.mjs";

const _loadDaemonActions = () => import("../sheets/daemon-actions.mjs");

function _resolveAbilityActor(ds) {
  const au = String(ds?.actorUuid || "").trim();
  return resolveTokenActor({
    tokenUuid: au.includes(".Token.") ? au : "",
    tokenId: ds?.tokenId || "",
    actorUuid: au,
    actorId: ds?.actorId || ""
  });
}

/** Привязывает обработчики Сус-ан Мембраны, Насмешки Над Жизнью и встречных пси-тестов. */
export function bindChatAbilityHandlers(message, html) {
  // Сус-ан Мембрана (стр. 487): W+30 — замедленная анимация вместо смерти.
  html.querySelectorAll(".wh-susan-btn").forEach(btn => {
    btn.addEventListener("click", async (ev) => {
      ev.preventDefault();
      const ds = ev.currentTarget.dataset;
      const actor = _resolveAbilityActor(ds);
      if (!actor) return;
      if (!actor.isOwner) return ui.notifications.warn("Бросок делает владелец персонажа или ГМ.");
      if (btn.disabled) return;
      btn.disabled = true;
      try {
        const fatPen = evaluateFatiguePenalty(actor, "wp").penalty;
        const thr  = (actor.system.characteristics?.wp?.total ?? 0) + 30 + fatPen;
        const roll = await new Roll("1d100").evaluate();
        const r    = evalTest(roll.total, thr, testOpts(actor, "wp"));
        if (r.success) {
          await actor.update({ "system.conditions.unconscious": true, "system.conditions.helpless": true });
        } else {
          try { await markDead(actor); } catch (e) { console.warn("warhammer-dbc | susan markDead:", e); }
        }
        await ChatMessage.create(applyChatMode({
          speaker: ChatMessage.getSpeaker({ actor }), rolls: [roll],
          content: `<div class="wh-roll-result"><div class="roll-header">Сус-ан Мембрана — ${esc(actor.name)}</div>
            <div class="roll-threshold">W+30${fatPen ? ` (${fatPen} уст.)` : ""}: порог <b>${thr}</b>, бросок <b>${roll.total}</b></div>
            <div class="roll-outcome">${r.success
              ? `<span class="roll-success">Замедленная анимация</span> — без сознания и Беспомощен. Диагноз −60 (For.Lore (Astartes Implants) снимает); вывод — апотекарион, Medicae−40, 12−Успехи ч (мин. 3).`
              : `<span class="roll-failure">Мембрана не сработала</span> — смерть.`}</div></div>`
        }, chatMode()));
      } catch (e) {
        btn.disabled = false;
        throw e;
      }
    });
  });

  // Насмешка Над Жизнью (Нургл, Книга Хаоса): раз в Раунд при падении < 0 Ран — T+10 → остаться на 0 Ран.
  html.querySelectorAll(".wh-mockery-btn").forEach(btn => {
    btn.addEventListener("click", async (ev) => {
      ev.preventDefault();
      const ds = ev.currentTarget.dataset;
      const actor = _resolveAbilityActor(ds);
      if (!actor) return;
      if (!actor.isOwner) return ui.notifications.warn("Бросок делает владелец демона или ГМ.");
      if (btn.disabled) return;
      btn.disabled = true;
      try {
        const haemPen = actor.system.conditions?.haemorrhaging
          ? -5 * (Number(actor.system.conditions?.haemorrhagingLevel) || 0)
          : 0;
        const thr  = (actor.system.characteristics?.t?.total ?? 0) + 10 + haemPen;
        const roll = await new Roll("1d100").evaluate();
        const r    = evalTest(roll.total, thr, testOpts(actor, "t"));
        if (r.success) {
          await actor.update({ "system.wounds.value": 0, "system.wounds.critical": 0 });
          if (actor.statuses?.has?.("dead") || actor.effects?.some?.(e => e.statuses?.has?.("dead"))) {
            await actor.toggleStatusEffect?.("dead", { active: false });
          }
          const tokId = actor.token?.id;
          const cbs = (game.combat?.combatants ?? []).filter(c =>
            (tokId ? c.tokenId === tokId : c.actorId === actor.id) && c.defeated
          );
          if (cbs.length && game.user.isGM) {
            await game.combat.updateEmbeddedDocuments("Combatant", cbs.map(c => ({ _id: c.id, defeated: false })));
          }
        } else if (ds.lethal === "1") {
          try { await markDead(actor); } catch (e) { console.warn("warhammer-dbc | mockery markDead:", e); }
        }
        await ChatMessage.create(applyChatMode({
          speaker: ChatMessage.getSpeaker({ actor }), rolls: [roll],
          content: `<div class="wh-roll-result"><div class="roll-header">☣️ Насмешка Над Жизнью — ${esc(actor.name)}</div>
            <div class="roll-threshold">T+10${haemPen ? ` (${haemPen} обескр.)` : ""}: порог <b>${thr}</b>, бросок <b>${roll.total}</b></div>
            <div class="roll-outcome">${r.success
              ? `<span class="roll-success">Успех (${r.deg} СУ)!</span> Отрицательные Раны отменены — демон остаётся на <b>0</b> Ранах.`
              : `<span class="roll-failure">Провал (${r.deg} СП)</span> — критический урон остаётся в силе${ds.lethal === "1" ? " (смерть)" : ""}.`}</div></div>`
        }, chatMode()));
      } catch (e) {
        btn.disabled = false;
        throw e;
      }
    });
  });

  // Встречный тест цели против психосилы / техночуда (стр. 25)
  html.querySelectorAll(".wh-psy-oppose-btn").forEach(btn => {
    btn.addEventListener("click", async (ev) => {
      ev.preventDefault();
      const el = ev.currentTarget;
      if (el.disabled) return;
      el.disabled = true;
      try {
        const ds = el.dataset;
        const isPsyPower = ds.isPsy !== "0";
        await rollPsyOpposed(ds, { isPsyPower });
      } finally {
        el.disabled = false;
      }
    });
  });

  // Реакция «Вмешательство» против манифестации психосилы (Жабья Книга Псайкеров).
  html.querySelectorAll(".wh-psy-interfere-btn").forEach(btn => {
    btn.addEventListener("click", async (ev) => {
      ev.preventDefault();
      const el = ev.currentTarget;
      if (el.disabled) return;
      const sel = canvas.tokens?.controlled?.[0]?.actor;
      const actor = sel?.isOwner ? sel : defenderActor(message);
      if (!actor) return ui.notifications.warn("⚠️ Выберите токен персонажа, выполняющего Вмешательство.");
      const ds = el.dataset;
      const casterDeg = parseInt(ds.casterDeg || "0") || 0;
      const pName = ds.powerName || "психосила";
      const tals = new Set((actor.items || []).filter(i => i.type === "talent").map(i => i.name.toLowerCase()));
      const hasStop = [...tals].some(n => n.includes("stop grumbling") || n.includes("не бухти"));
      const hasWits = [...tals].some(n => n.includes("battle of the wits") || n.includes("битва умов"));
      const hasCntr = [...tals].some(n => n.includes("countermeasure") || n.includes("контрмера"));
      const pr = Number(actor.system.psyker?.currentRating) || 0;
      if (pr <= 0 && !hasStop) {
        return ui.notifications.warn(`${actor.name}: для Вмешательства нужен Пси-Рейтинг > 0 или талант «Stop Grumbling! / Не Бухти!».`);
      }
      el.disabled = true;
      try {
        const reactGuard = await guardAndConsumeReactionOnClick(actor, "other");
        if (!reactGuard.allowed) return;
        const statKey = (pr <= 0 && hasStop) ? "ws" : "wp";
        const base = Number(actor.system.characteristics?.[statKey]?.total) || 0;
        const fatPen = evaluateFatiguePenalty(actor, statKey).penalty;
        const thr = base + (statKey === "wp" ? pr * 5 : 0) + fatPen;
        const r = await new Roll("1d100").evaluate();
        const res = evalTest(r.total, thr, testOpts(actor, statKey));
        const removed = res.success ? res.deg : 0;
        const left = Math.max(0, casterDeg - removed);
        const notes = [];
        if (hasStop && pr <= 0) notes.push("Не Бухти! (через WS, без Пси-Рейтинга)");
        if (hasWits) notes.push("Битва Умов (без рукопашной атаки)");
        if (hasCntr) notes.push("Контрмера (можно совместить с Пси-Капюшоном за ту же Реакцию)");
        await ChatMessage.create(applyChatMode({
          speaker: ChatMessage.getSpeaker({ actor }),
          content: `<div class="wh-roll-result">
            <div class="roll-header">⚔️ Вмешательство — ${esc(actor.name)} → ${esc(pName)}</div>
            <div class="roll-threshold">${statKey.toUpperCase()} <b>${base}</b>${statKey === "wp" ? ` + 5×тPR(${pr})` : ""}${fatPen ? ` ${fatPen >= 0 ? "+" : "−"}${Math.abs(fatPen)} (уст.)` : ""} → порог <b>${thr}</b> · 1d100: <b>${r.total}</b></div>
            <div class="roll-outcome">${res.success
              ? `<span class="roll-success">Снято ${removed} СУ → у манифестации осталось <b>${left}</b>${left === 0 ? " (СИЛА СОРВАНА!)" : ""}</span>`
              : `<span class="roll-failure">Провал (${res.deg} СП) — манифестация не нарушена (осталось ${casterDeg} СУ).</span>`}</div>
            ${notes.length ? `<div class="dmg-tb-note">${notes.join(" · ")}</div>` : ""}
          </div>`,
          rolls: [r], sound: CONFIG.sounds.dice
        }, chatMode()));
      } finally {
        el.disabled = false;
      }
    });
  });

  // 1-клик применение эффектов психосил (бафф/дебафф, лечение, щит, состояние, урон хар-ке, Страх, Завеса)
  html.querySelectorAll("[data-psy-action]").forEach(btn => {
    btn.addEventListener("click", async (ev) => {
      ev.preventDefault();
      const el = ev.currentTarget;
      const kind = el.dataset.psyAction || "";
      const scope = el.dataset.psyScope || "self";
      let payload = { kind };
      if (el.dataset.psyPayload) {
        try {
          payload = { ...JSON.parse(el.dataset.psyPayload), kind };
        } catch (err) {
          console.warn("warhammer-dbc | Некорректный data-psy-payload:", err);
          return;
        }
      }

      if (kind === "veil") {
        el.disabled = true;
        try {
          await dispatchPsyApply({ targetActorUuids: [], payload, messageId: message?.id || "" });
        } finally {
          el.disabled = false;
        }
        return;
      }

      // Сохраняем TokenDocument UUID (для корректной проверки видимости на сцене у ГМа), fallback — actor.uuid.
      const resolveTokensToUuids = (tokens) => [...new Set(
        (tokens || [])
          .map(t => t?.document?.uuid || t?.uuid || (t?.actor ?? t?.document?.actor)?.uuid || "")
          .filter(Boolean)
      )];

      let targetActorUuids = [];
      if (scope === "self" && payload.casterActorUuid) {
        targetActorUuids = [payload.casterActorUuid];
      } else {
        // Приоритет: текущие targets → data-psy-targets → storedTargets → controlled (чтобы враждебные эффекты не били выделенного кастера).
        const targeted = [...(game.user?.targets ?? [])];
        if (targeted.length) {
          targetActorUuids = resolveTokensToUuids(targeted);
        }
        if (!targetActorUuids.length && el.dataset.psyTargets) {
          try {
            const parsed = JSON.parse(el.dataset.psyTargets);
            if (Array.isArray(parsed)) {
              targetActorUuids = [...new Set(parsed.filter(u => typeof u === "string" && u))];
            }
          } catch { /* ignore */ }
        }
        if (!targetActorUuids.length) {
          targetActorUuids = [...new Set(storedTargets(message).filter(Boolean))];
        }
        if (!targetActorUuids.length) {
          const controlled = [...(canvas.tokens?.controlled ?? [])];
          if (controlled.length) {
            targetActorUuids = resolveTokensToUuids(controlled);
          }
        }
        if (!targetActorUuids.length && (scope === "self" || kind === "techResource") && payload.casterActorUuid) {
          targetActorUuids = [payload.casterActorUuid];
        }
      }

      if (!targetActorUuids.length && kind !== "fear") {
        return ui.notifications.warn("⚠️ Отметьте цель (T) или выделите её токен на сцене!");
      }

      el.disabled = true;
      try {
        await dispatchPsyApply({ targetActorUuids, payload, messageId: message?.id || "" });
      } finally {
        el.disabled = false;
      }
    });
  });

  // ── Автоматика Демонов в карточках чата (Нестабильность, Одержимость, Страх) ──
  html.querySelectorAll(".wh-daemon-instab-apply").forEach(btn => {
    btn.addEventListener("click", async (ev) => {
      ev.preventDefault();
      if (btn.disabled) return;
      const actor = _resolveAbilityActor(ev.currentTarget.dataset);
      if (!actor) return;
      btn.disabled = true;
      try {
        const { applyWarpInstabilityDamage } = await _loadDaemonActions();
        await applyWarpInstabilityDamage(actor, Number(ev.currentTarget.dataset.dmg) || 0);
      } catch (e) {
        btn.disabled = false;
        throw e;
      }
    });
  });

  html.querySelectorAll(".wh-daemon-possess-next").forEach(btn => {
    btn.addEventListener("click", async (ev) => {
      ev.preventDefault();
      if (btn.disabled) return;
      const ds = ev.currentTarget.dataset;
      const daemon = _resolveAbilityActor({ actorUuid: ds.actorUuid });
      const target = _resolveAbilityActor({ actorUuid: ds.targetUuid });
      if (!daemon || !target) return ui.notifications?.warn("Не найден актор демона или цели.");
      if (!daemon.isOwner && !game.user?.isGM) return ui.notifications?.warn("Бросок делает владелец демона или ГМ.");
      btn.disabled = true;
      try {
        const { executePossessionRound } = await _loadDaemonActions();
        await executePossessionRound(daemon, target, {
          daemonMod: Number(ds.dmod) || 0,
          targetMod: Number(ds.tmod) || 0
        });
      } catch (e) {
        btn.disabled = false;
        throw e;
      }
    });
  });

  html.querySelectorAll(".wh-daemon-possess-repel-dmg").forEach(btn => {
    btn.addEventListener("click", async (ev) => {
      ev.preventDefault();
      if (btn.disabled) return;
      const ds = ev.currentTarget.dataset;
      const daemon = _resolveAbilityActor({ actorUuid: ds.actorUuid });
      if (!daemon) return;
      btn.disabled = true;
      try {
        const { applyWarpInstabilityDamage } = await _loadDaemonActions();
        await applyWarpInstabilityDamage(daemon, Number(ds.dmg) || 0, { reason: "Отпор Одержимости (1d10 E)" });
      } catch (e) {
        btn.disabled = false;
        throw e;
      }
    });
  });

  html.querySelectorAll(".wh-daemon-possess-host").forEach(btn => {
    btn.addEventListener("click", async (ev) => {
      ev.preventDefault();
      if (btn.disabled) return;
      const ds = ev.currentTarget.dataset;
      const daemon = _resolveAbilityActor({ actorUuid: ds.actorUuid });
      const target = _resolveAbilityActor({ actorUuid: ds.targetUuid });
      if (!daemon) return;
      btn.disabled = true;
      try {
        const { applyPossessionTakeover } = await _loadDaemonActions();
        await applyPossessionTakeover(daemon, target, Number(ds.bonusWounds) || 0);
      } catch (e) {
        btn.disabled = false;
        throw e;
      }
    });
  });

  html.querySelectorAll(".wh-daemon-possess-leave").forEach(btn => {
    btn.addEventListener("click", async (ev) => {
      ev.preventDefault();
      if (btn.disabled) return;
      const ds = ev.currentTarget.dataset;
      const daemon = _resolveAbilityActor({ actorUuid: ds.actorUuid });
      const target = _resolveAbilityActor({ actorUuid: ds.targetUuid });
      if (!daemon) return;
      btn.disabled = true;
      try {
        const { leavePossessedHost } = await _loadDaemonActions();
        await leavePossessedHost(daemon, target);
      } catch (e) {
        btn.disabled = false;
        throw e;
      }
    });
  });

  html.querySelectorAll(".wh-daemon-fear-roll").forEach(btn => {
    btn.addEventListener("click", async (ev) => {
      ev.preventDefault();
      const ds = ev.currentTarget.dataset;
      const sel = canvas.tokens?.controlled?.[0]?.actor;
      const actor = (sel && sel.isOwner) ? sel : (game.user?.character || null);
      if (!actor) return ui.notifications?.warn("Выделите токен персонажа, проходящего тест Страха.");
      const fear = Number(ds.fear) || 1;
      const fearMod = Number(ds.fearMod) || 0;
      const presPen = Number(ds.presencePen) || 0;
      const fatPen = evaluateFatiguePenalty(actor, "wp").penalty;
      const wp = Number(actor.system?.characteristics?.wp?.total ?? actor.system?.characteristics?.wp?.base) || 0;
      const thr = wp + fearMod - presPen + fatPen;
      const roll = await new Roll("1d100").evaluate();
      const r = evalTest(roll.total, thr, testOpts(actor, "wp"));
      await ChatMessage.create(applyChatMode({
        speaker: ChatMessage.getSpeaker({ actor }),
        rolls: [roll],
        sound: CONFIG.sounds.dice,
        content: `<div class="wh-roll-result">
          <div class="roll-header">😱 Тест Страха (${fear}) — ${esc(actor.name)}</div>
          <div class="roll-threshold">Источник: ${esc(ds.sourceName || "Демон")} · W ${wp}${fearMod ? ` ${fearMod}` : ""}${presPen ? ` − ${presPen} (Присутствие)` : ""}${fatPen ? ` (${fatPen} уст.)` : ""} = <b>${thr}</b> · Бросок: <b>${roll.total}</b></div>
          <div class="roll-outcome">${r.success
            ? `<span class="roll-success">Устоял (${r.deg} СУ)!</span>`
            : `<span class="roll-failure">Провал (${r.deg} СП)</span> — бросок по Таблице Шока с бонусом <b>+${r.deg * 10}</b>!`}</div>
        </div>`
      }, chatMode()));
    });
  });
}
