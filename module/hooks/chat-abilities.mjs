import { bloodPenalty } from "../helpers/elite-blood.mjs";
// module/hooks/chat-abilities.mjs
// Обработчики особых кнопок способностей и пси-реакций в карточках чата.

import { rollPsyOpposed }          from "../combat/psy-opposed.mjs";
import { dispatchPsyApply }        from "../combat/psy-effects.mjs";
import { markDead }                from "../combat/crit-fx.mjs";
import { applyDamageToActor }      from "../combat/damage/apply-character.mjs";
import { resolveManeuverOpposed }  from "../combat/maneuver-opposed.mjs";
import {
  applyRitualAversionFromDataset,
  applyRitualManifestationFromDataset,
  applyRitualCurseFromDataset,
  applyRitualCircleFromDataset,
  resolveRitualExorcismOpposed
} from "../combat/ritual-manifestation.mjs";
import { resolveHazardCardAction } from "../combat/environment-hazards.mjs";
import { SKILL_RANKS } from "../constants/characteristics.mjs";
import { SKILLS_DEF, GROUP_SKILLS_DEF } from "../constants/skills.mjs";
import { resolveWave3TalentDerived } from "../constants/talent-mech-wave3.mjs";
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

function _resolveOpposedTargetSkill(actor, skillKey, fallbackChar = "wp") {
  const sk = String(skillKey || "").trim();
  if (!sk) {
    const base = Number(actor?.system?.characteristics?.[fallbackChar]?.total ?? actor?.system?.characteristics?.[fallbackChar]?.base) || 0;
    return { base, charKey: fallbackChar, label: fallbackChar.toUpperCase() };
  }
  const singleDef = SKILLS_DEF[sk];
  const groupDef = GROUP_SKILLS_DEF[sk];
  const charKey = singleDef?.char || groupDef?.char || fallbackChar;
  const label = singleDef?.label || groupDef?.label || sk;
  const charTot = Number(actor?.system?.characteristics?.[charKey]?.total ?? actor?.system?.characteristics?.[charKey]?.base) || 0;
  const single = actor?.system?.skills?.[sk];
  if (single && typeof single === "object") {
    if (single.total != null && Number.isFinite(Number(single.total))) return { base: Number(single.total), charKey, label };
    const rBon = SKILL_RANKS[single.rank ?? "untrained"]?.bonus ?? -20;
    return { base: charTot + rBon + (Number(single.miscBonus ?? single.misc) || 0), charKey, label };
  }
  const grp = actor?.system?.groupSkills?.[sk];
  if (Array.isArray(grp) && grp.length) {
    let best = -Infinity;
    for (const entry of grp) {
      if (entry?.total != null && Number.isFinite(Number(entry.total))) {
        best = Math.max(best, Number(entry.total));
      } else {
        const rBon = SKILL_RANKS[entry?.rank ?? "untrained"]?.bonus ?? -20;
        best = Math.max(best, charTot + rBon + (Number(entry?.miscBonus ?? entry?.misc) || 0));
      }
    }
    if (Number.isFinite(best)) return { base: best, charKey, label };
  }
  return { base: charTot - 20, charKey, label };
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
        const hasHerosSleep = resolveWave3TalentDerived(actor).herosSleep;
        await ChatMessage.create(applyChatMode({
          speaker: ChatMessage.getSpeaker({ actor }), rolls: [roll],
          content: `<div class="wh-roll-result"><div class="roll-header">Сус-ан Мембрана — ${esc(actor.name)}</div>
            <div class="roll-threshold">W+30${fatPen ? ` (${fatPen} уст.)` : ""}: порог <b>${thr}</b>, бросок <b>${roll.total}</b></div>
            <div class="roll-outcome">${r.success
              ? `<span class="roll-success">Замедленная анимация</span> — без сознания и Беспомощен. Диагноз −60 (For.Lore (Astartes Implants) снимает); вывод — апотекарион, Medicae−40, 12−Успехи ч (мин. 3).`
              : `<span class="roll-failure">Мембрана не сработала</span> — смерть.${hasHerosSleep ? " <i>(Сон Героя: доступен переброс активации Сус-ан мембраны!)</i>" : ""}`}</div></div>`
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
      const pending = () => ds.mockeryId
        && actor.getFlag("warhammer-dbc", "mockeryId") === ds.mockeryId
        && actor.system.wounds?.value <= 0 && actor.system.wounds?.critical > 0;
      if (!pending()) return ui.notifications.warn("Этот спасбросок больше не актуален.");
      try {
        const haemPen = actor.system.conditions?.haemorrhaging
          ? bloodPenalty(actor.system)
          : 0;
        const thr  = (actor.system.characteristics?.t?.total ?? 0) + 10 + haemPen;
        const roll = await new Roll("1d100").evaluate();
        const r    = evalTest(roll.total, thr, testOpts(actor, "t"));
        if (!pending()) return;
        if (r.success) {
          await actor.update({ "system.wounds.value": 0, "system.wounds.critical": 0, "flags.warhammer-dbc.-=mockeryId": null });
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
        } else {
          await actor.unsetFlag("warhammer-dbc", "mockeryId");
          if (ds.lethal === "1") {
            try { await markDead(actor); } catch (e) { console.warn("warhammer-dbc | mockery markDead:", e); }
          }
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

  // Кислотная Кровь (Acid Blood X): ответный брызг 1d10+X E(Ac), Pen X, Corrosive атакующему в ближнем бою.
  html.querySelectorAll(".wh-acid-blood-btn").forEach(btn => {
    btn.addEventListener("click", async (ev) => {
      ev.preventDefault();
      const el = ev.currentTarget;
      if (el.disabled) return;
      const ds = el.dataset;
      const rating = Math.max(1, Number(ds.rating) || 1);
      const srcName = ds.sourceName || "Кислотная Кровь";
      const target = resolveTokenActor({
        tokenUuid: String(ds.attackerUuid || "").includes(".Token.") ? ds.attackerUuid : "",
        actorUuid: ds.attackerUuid || ""
      }) || canvas.tokens?.controlled?.[0]?.actor;
      if (!target) return ui.notifications?.warn("⚠️ Выберите токен атакующего для применения урона Кислотной Крови.");
      if (!target.isOwner && !game.user?.isGM) return ui.notifications?.warn("Применить урон может владелец цели или ГМ.");
      el.disabled = true;
      try {
        const dmgRoll = await new Roll(`1d10+${rating}`).evaluate();
        await applyDamageToActor(target, {
          rawDamage: dmgRoll.total,
          penetration: rating,
          damageType: "energy",
          subtype: "Ac",
          hitLocation: "Торс",
          attackerName: srcName,
          weaponName: `Кислотная Кровь (${rating})`,
          corrosiveRating: rating,
          weaponProps: [{ key: "corrosive", rating }],
          rearAttack: false
        });
      } finally {
        el.disabled = false;
      }
    });
  });

  // Встречный ответ на боевой манёвр (Борьба, Повалить, Обезоружить, Финт, Давление, Удар Щитом)
  html.querySelectorAll(".wh-maneuver-oppose-btn").forEach(btn => {
    btn.addEventListener("click", async (ev) => {
      ev.preventDefault();
      const el = ev.currentTarget;
      if (el.disabled) return;
      el.disabled = true;
      try {
        await resolveManeuverOpposed(el.dataset);
      } finally {
        el.disabled = false;
      }
    });
  });

  // Кликабельные кнопки опасностей среды (TacticalHazardBehavior, environmental: true -> Protective X)
  html.querySelectorAll(".wh-hazard-roll-btn").forEach(btn => {
    btn.addEventListener("click", async (ev) => {
      ev.preventDefault();
      const el = ev.currentTarget;
      if (el.disabled) return;
      el.disabled = true;
      try { await resolveHazardCardAction(el.dataset); } finally { el.disabled = false; }
    });
  });

  // Пост-эффекты Ритуалов (Отвращение Варпа, Проявление демона, Проклятия, Круги, встречный Экзорцизм)
  for (const [sel, fn] of [
    [".wh-ritual-aversion-btn", applyRitualAversionFromDataset],
    [".wh-ritual-manifest-btn", applyRitualManifestationFromDataset],
    [".wh-ritual-curse-btn", applyRitualCurseFromDataset],
    [".wh-ritual-circle-btn", applyRitualCircleFromDataset],
    [".wh-ritual-exorcism-btn", resolveRitualExorcismOpposed]
  ]) {
    html.querySelectorAll(sel).forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        if (el.disabled) return;
        el.disabled = true;
        try { await fn(el.dataset); } finally { el.disabled = false; }
      });
    });
  }

  // 1-клик применение структурированных эффектов Сил Навигатора (ActiveEffect, состояния, снятие Усталости)
  html.querySelectorAll(".wh-nav-apply-btn").forEach(btn => {
    btn.addEventListener("click", async (ev) => {
      ev.preventDefault();
      const el = ev.currentTarget;
      if (el.disabled || !el.dataset.navPayload) return;
      let payload;
      try { payload = JSON.parse(el.dataset.navPayload); } catch { return; }
      const scope = payload.targetScope || "enemies";
      const targets = [];
      const addActor = (a) => { if (a && !targets.includes(a)) targets.push(a); };
      if (scope === "self" && payload.casterUuid) {
        addActor(_resolveAbilityActor({ actorUuid: payload.casterUuid }));
      } else {
        for (const t of [...(game.user?.targets ?? [])]) addActor(t?.actor ?? t?.document?.actor);
        if (!targets.length && el.dataset.navTargets) {
          try {
            const dsTargets = JSON.parse(el.dataset.navTargets);
            if (Array.isArray(dsTargets)) {
              for (const u of dsTargets) addActor(_resolveAbilityActor({ actorUuid: u }));
            }
          } catch { /* ignore */ }
        }
        if (!targets.length && Array.isArray(payload.targetUuids)) {
          for (const u of payload.targetUuids) addActor(_resolveAbilityActor({ actorUuid: u }));
        }
        if (!targets.length) {
          for (const t of [...(canvas.tokens?.controlled ?? [])]) addActor(t?.actor);
        }
      }
      if (!targets.length) return ui.notifications?.warn("⚠️ Отметьте цель (T) или выделите её токен на сцене!");
      el.disabled = true;
      try {
        const appliedNames = [];
        for (const tgt of targets) {
          if (!tgt.isOwner && !game.user?.isGM) continue;
          if (payload.activeEffectData && typeof tgt.createEmbeddedDocuments === "function") {
            const ae = globalThis.foundry?.utils?.deepClone ? globalThis.foundry.utils.deepClone(payload.activeEffectData) : structuredClone(payload.activeEffectData);
            await tgt.createEmbeddedDocuments("ActiveEffect", [ae]);
          }
          const upd = {};
          for (const cond of (payload.conditions || [])) {
            const key = typeof cond === "string" ? cond : cond?.key;
            if (!key) continue;
            upd[`system.conditions.${key}`] = true;
            const rnds = Number(cond?.rounds);
            if (key === "stunned" && Number.isFinite(rnds) && rnds > 0) {
              const curStun = Number(tgt.system?.conditions?.stunnedRounds) || 0;
              upd["system.conditions.stunnedRounds"] = Math.max(curStun, Math.floor(rnds));
            }
          }
          if (Number(payload.clearFatigue) > 0) {
            const curF = Math.max(0, Number(tgt.system?.fatigue?.value) || 0);
            upd["system.fatigue.value"] = Math.max(0, curF - Number(payload.clearFatigue));
          }
          if (Object.keys(upd).length) await tgt.update(upd);
          appliedNames.push(tgt.name || "Цель");
        }
        if (appliedNames.length) {
          const extraBits = [];
          const fearRating = Math.max(0, Math.floor(Number(payload.fearRating) || 0));
          if (fearRating > 0) extraBits.push(`Страх (${fearRating})`);
          const ws = payload.warpShock && typeof payload.warpShock === "object" ? payload.warpShock : null;
          if (ws) {
            if (ws.corruptionFormula) extraBits.push(`Варп-отдача: ${ws.corruptionFormula} Порчи`);
            if (ws.blockSafePsyMode) extraBits.push(`Запрет Безопасного режима (+${Number(ws.extraPhenomenaMod) || 0} к Феноменам)`);
            if (ws.failStunRounds) extraBits.push(`Оглушение при провале (${ws.failStunRounds} р.)`);
          }
          const suffix = extraBits.length ? ` — ${extraBits.join("; ")}` : "";
          ui.notifications?.info(`Сила навигатора применена: ${appliedNames.join(", ")}${suffix}.`);
          if ((fearRating > 0 || ws) && typeof globalThis.ChatMessage?.create === "function") {
            const pName = String(payload.powerName || "Сила навигатора");
            await ChatMessage.create(applyChatMode({
              speaker: ChatMessage.getSpeaker({ actor: targets[0] }),
              content: `<div class="wh-roll-result"><div class="roll-header">👁️ ${esc(pName)} → ${esc(appliedNames.join(", "))}</div>${extraBits.map(b => `<div class="roll-threshold">${esc(b)}</div>`).join("")}</div>`
            }, chatMode()));
          }
        }
      } finally {
        el.disabled = false;
      }
    });
  });

  // Встречный бросок сопротивления для кнопок Элитных Двигателей Лоялистов (Wave 5A)
  html.querySelectorAll(".wh-leng-oppose-btn[data-wh-leng-opposed]").forEach(btn => {
    btn.addEventListener("click", async (ev) => {
      ev.preventDefault();
      const el = ev.currentTarget;
      if (el.disabled) return;
      let spec;
      try { spec = JSON.parse(el.dataset.whLengOpposed || "{}"); } catch { return; }
      const sel = canvas.tokens?.controlled?.[0]?.actor;
      const actor = (sel && sel.isOwner) ? sel : (game.user?.character || null);
      if (!actor) return ui.notifications?.warn("⚠️ Выделите токен цели, проходящей встречный тест.");
      el.disabled = true;
      try {
        const resolved = _resolveOpposedTargetSkill(actor, spec.targetSkill, spec.targetChar || "wp");
        const ck = resolved.charKey;
        const base = resolved.base;
        const mod = Number(spec.targetMod) || 0;
        const fat = evaluateFatiguePenalty(actor, ck).penalty;
        const thr = base + mod + fat;
        const r = await new Roll("1d100").evaluate();
        const evRes = evalTest(r.total, thr, testOpts(actor, ck));
        const casterDos = Math.max(0, Number(spec.dos) || 0);
        const defSigned = evRes.success ? evRes.deg : -evRes.deg;
        const resisted = evRes.success && defSigned > casterDos;
        await ChatMessage.create(applyChatMode({
          speaker: ChatMessage.getSpeaker({ actor }),
          rolls: [r],
          sound: CONFIG.sounds.dice,
          content: `<div class="wh-roll-result">
            <div class="roll-header">🛡️ Сопротивление: ${esc(spec.label || "Элитное умение")} — ${esc(actor.name)}</div>
            <div class="roll-threshold">${esc(resolved.label)} ${base}${mod ? ` ${mod > 0 ? "+" : ""}${mod}` : ""}${fat ? ` (${fat} уст.)` : ""} = <b>${thr}</b> · Бросок: <b>${r.total}</b> (против ${casterDos} СУ)</div>
            <div class="roll-outcome">${resisted
              ? `<span class="roll-success">Сопротивление успешно (${evRes.deg} СУ)!</span>`
              : `<span class="roll-failure">Не устоял (${evRes.success ? `${evRes.deg} СУ` : `провал ${evRes.deg} СП`}) — эффект сработал!</span>`}</div>
          </div>`
        }, chatMode()));
      } finally {
        el.disabled = false;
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
        await rollPsyOpposed(ds, { isPsyPower, message });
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
      const actor = _resolveAbilityActor(btn.dataset);
      const damage = Number(btn.dataset.dmg) || 0;
      if (!actor) return;
      btn.disabled = true;
      try {
        const { applyWarpInstabilityDamage } = await _loadDaemonActions();
        await applyWarpInstabilityDamage(actor, damage);
      } catch (e) {
        btn.disabled = false;
        throw e;
      }
    });
  });

  for (const [selector, command] of Object.entries({
    ".wh-daemon-possess-next": "next",
    ".wh-daemon-possess-repel-dmg": "repel",
    ".wh-daemon-possess-host": "host",
    ".wh-daemon-possess-leave": "leave"
  })) {
    html.querySelectorAll(selector).forEach(btn => {
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        if (btn.disabled) return;
        const { actorUuid, targetUuid, cardId } = btn.dataset;
        const daemon = _resolveAbilityActor({ actorUuid });
        const target = _resolveAbilityActor({ actorUuid: targetUuid });
        if (!daemon?.isOwner) return ui.notifications?.warn("Нужен доступ к листу демона.");
        if (!target || !cardId) return ui.notifications?.warn("Карточка устарела или цель недоступна.");
        btn.disabled = true;
        try {
          const { usePossessionCard } = await _loadDaemonActions();
          await usePossessionCard(daemon, target, command, cardId);
        } catch (e) {
          btn.disabled = false;
          throw e;
        }
      });
    });
  }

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
