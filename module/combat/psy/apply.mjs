// module/combat/psy/apply.mjs
// Применение эффектов психосил (heal, ablative, buff, debuff, condition, charDamage, fear, veil) к актору/сцене.

import { psyValue } from "../psy-formula.mjs";
import { esc, NS } from "../../helpers/html.mjs";
import { CONDITIONS_DEF } from "../../constants/conditions.mjs";
import { readVeil, writeVeil } from "../../helpers/veil-state.mjs";
import { evalTest, testOpts } from "../../helpers/test.mjs";
import { applyChatMode, chatMode, _degWord } from "../../helpers/utils.mjs";
import { rollIcon } from "../../constants/roll-icons.mjs";
import { evaluateFatiguePenalty } from "../../helpers/fatigue.mjs";
import { CHAR_KEYS, ALLOWED_PSY_KINDS, psySgn, psyCharAbbr, actorEffectsList } from "./evaluate.mjs";
import { buildPsyActiveEffectData } from "./active-effect.mjs";
import { ignoresTelepathy, xenoOwned } from "../../elite/xenos-passives.mjs";
import { safeUuidSync } from "../../helpers/actor-resolve.mjs";

async function _rollOrEvalInt(formulaOrNum, rolls = []) {
  if (typeof formulaOrNum === "number" && Number.isFinite(formulaOrNum)) {
    return Math.round(formulaOrNum);
  }
  const s = String(formulaOrNum ?? "").trim();
  if (!s) return 0;
  if (/^-?\d+$/.test(s)) return parseInt(s, 10);
  if (typeof globalThis.Roll === "function") {
    try {
      const r = await new Roll(s).evaluate();
      rolls.push(r);
      return Number(r.total) || 0;
    } catch {
      /* fallback below */
    }
  }
  const v = psyValue(s, {});
  return v != null ? v : 0;
}

async function _postPsyApplyCard(actor, title, lines, rolls = []) {
  if (typeof globalThis.ChatMessage?.create !== "function" || !lines.length) return;
  const speaker = actor ? ChatMessage.getSpeaker({ actor }) : { alias: "Псайкана" };
  const body = `
    <div class="wh-roll-result wh-psy-apply-card">
      <div class="roll-header">${rollIcon("spark", "#c98bff")}${esc(title)}</div>
      ${lines.map(l => `<div class="roll-threshold">${l}</div>`).join("")}
    </div>`;
  const msgData = applyChatMode({
    speaker,
    content: body,
    ...(rolls.length ? { rolls, sound: globalThis.CONFIG?.sounds?.dice } : {})
  }, chatMode());
  await ChatMessage.create(msgData);
}

/**
 * Применяет эффект психосилы (`heal`, `ablative`, `buff`, `debuff`, `condition`,
 * `charDamage`, `fear`, `veil`) к целевому актору (или сцене для `veil`).
 * @param {Actor|null} targetActor
 * @param {object} payload
 * @param {{ scene?: Scene|null, messageId?: string }} [opts]
 */
export async function applyPsyEffectToActor(targetActor, payload = {}, opts = {}) {
  const kind = String(payload?.kind || "");
  if (!ALLOWED_PSY_KINDS.has(kind)) {
    return { ok: false, reason: `Неизвестный тип пси-эффекта: ${kind}` };
  }
  const powerName = String(payload.powerName || "Психосила");
  const message = opts.messageId && globalThis.game?.messages?.get?.(opts.messageId);
  if (targetActor && kind !== "veil" && ignoresTelepathy(targetActor, message)) {
    if (!payload.silent) globalThis.ui?.notifications?.info?.(targetActor.name + " · иммунитет к Телепатии.");
    return { ok: true, kind, immune: true };
  }
  const rolls = [];

  // ── 1. Сдвиг Завесы сцены ─────────────────────────────────────────────────
  if (kind === "veil") {
    const delta = Math.max(-5, Math.min(5, Math.round(Number(payload.veilDelta) || 0)));
    if (!delta) return { ok: false, reason: "Нулевой сдвиг Завесы." };
    const scene = opts?.scene ?? payload.scene ?? globalThis.canvas?.scene ?? globalThis.game?.scenes?.current ?? null;
    if (!scene) return { ok: false, reason: "Нет активной сцены." };
    const v = readVeil(scene);
    v.manual = (Number(v.manual) || 0) + delta;
    v.log = [{ delta, note: `Психосила: ${powerName}`, time: Date.now() }, ...(v.log || [])].slice(0, 30);
    await writeVeil(scene, v);
    if (!payload.silent) {
      await _postPsyApplyCard(null, `Завеса — ${powerName}`, [
        `Истончение Завесы сцены изменено на <b>${esc(psySgn(delta))}</b>.`
      ]);
    }
    return { ok: true, kind, delta };
  }

  // ── 2. Тест Страха (может вызываться и без цели → карточка запроса) ───────
  if (kind === "fear") {
    const fearRating = Math.max(1, Math.min(4, Math.round(Number(payload.fearRating) || 1)));
    const { resolveFearTest, requestFearTestCard } = await import("../../automation/combat/chat-actions/fear.mjs");
    if (!targetActor) {
      let caster = null;
      if (payload.casterActorUuid && typeof globalThis.fromUuid === "function") {
        try {
          const doc = await fromUuid(payload.casterActorUuid);
          caster = doc?.actor ?? doc ?? null;
        } catch {
          caster = null;
        }
      }
      await requestFearTestCard(caster, { fearRating, sourceName: powerName, castId: opts.messageId });
      return { ok: true, kind, fearRating, requested: true };
    }
    const caster = message?.flags?.[NS]?.psyCast?.actorUuid || payload.casterActorUuid;
    const casterDoc = safeUuidSync(caster);
    const res = await resolveFearTest(targetActor, {
      ignoreFromBeyond: !!xenoOwned(casterDoc?.actor ?? casterDoc, "alien").length,
      fearRating,
      sourceName: powerName,
      extraMod: Number(payload.extraMod) || 0,
      silent: Boolean(payload.silent)
    });
    return { ok: true, kind, fearRating, result: res };
  }

  if (!targetActor) return { ok: false, reason: "Целевой актор не найден." };
  const safeTargetName = esc(targetActor.name || "Цель");

  // ── 3. Исцеление / снятие Усталости и Состояний ──────────────────────────
  if (kind === "heal") {
    const upd = {};
    const lines = [];
    let healed = 0;

    if (payload.healFormula) {
      healed = Math.max(0, Math.min(100, await _rollOrEvalInt(payload.healFormula, rolls)));
      if (healed > 0) {
        let curW = Number(targetActor.system?.wounds?.value) || 0;
        let curC = Number(targetActor.system?.wounds?.critical) || 0;
        const maxW = Number(targetActor.system?.wounds?.max) || 0;
        const before = curW - curC;
        let rem = healed;
        if (curC > 0) {
          const cut = Math.min(curC, rem);
          curC -= cut;
          rem -= cut;
        }
        if (rem > 0) {
          curW += maxW > 0 ? Math.min(rem, Math.max(0, maxW - curW)) : rem;
        }
        healed = Math.max(0, curW - curC - before);
        upd["system.wounds.value"] = curW;
        upd["system.wounds.critical"] = curC;
        lines.push(`💚 Восстановлено Ран: <b>${esc(healed)}</b> → Раны: <b>${esc(curW)}${maxW ? `/${esc(maxW)}` : ""}</b>${curC ? ` (Крит: ${esc(curC)})` : ""}.`);
      }
    }

    if (payload.clearFatigue) {
      const curFat = Number(targetActor.system?.fatigue?.value) || 0;
      let nextFat = curFat;
      if (String(payload.clearFatigue).toLowerCase() === "all") {
        nextFat = 0;
      } else {
        const drop = Math.max(0, Math.min(20, await _rollOrEvalInt(payload.clearFatigue, rolls)));
        nextFat = Math.max(0, curFat - drop);
      }
      upd["system.fatigue.value"] = nextFat;
      if (nextFat <= 0) {
        upd["system.conditions.fatigued"] = false;
        upd["system.conditions.fatiguedLevel"] = 0;
      }
      lines.push(`😌 Усталость: <b>${esc(curFat)}</b> → <b>${esc(nextFat)}</b>.`);
    }

    const clearedLabels = [];
    for (const key of (Array.isArray(payload.clearConditions) ? payload.clearConditions : [])) {
      if (!key) continue;
      upd[`system.conditions.${key}`] = false;
      const lvlField = CONDITIONS_DEF[key]?.levelField;
      if (lvlField) upd[`system.conditions.${lvlField}`] = 0;
      clearedLabels.push(CONDITIONS_DEF[key]?.label || key);
    }
    if (clearedLabels.length) {
      lines.push(`✨ Сняты состояния: <b>${esc(clearedLabels.join(", "))}</b>.`);
    }

    if (Object.keys(upd).length) await targetActor.update(upd);
    if (!payload.silent && lines.length) {
      await _postPsyApplyCard(targetActor, `${powerName} → ${targetActor.name}`, lines, rolls);
    }
    return { ok: true, kind, healed, updates: upd };
  }

  // ── 4. Временный аблативный щит ──────────────────────────────────────────
  if (kind === "ablative") {
    const amount = Math.max(
      0,
      Math.min(
        100,
        payload.ablativeFormula
          ? await _rollOrEvalInt(payload.ablativeFormula, rolls)
          : (Math.round(Number(payload.value) || 0))
      )
    );
    if (amount <= 0) return { ok: false, reason: "Нулевой размер аблативного щита." };
    let durRounds = Number(payload.durationRounds) || 0;
    if (!durRounds && payload.durationFormula) {
      durRounds = Math.max(1, await _rollOrEvalInt(payload.durationFormula, rolls));
    }
    const combat = globalThis.game?.combat;
    const expiresRound = (durRounds > 0 && combat?.started) ? (combat.round || 0) + durRounds : null;
    const slug = powerName.toLowerCase().replace(/[^a-z0-9а-яё]+/gi, "-").replace(/^-|-$/g, "").slice(0, 32) || "shield";
    const { addAblativeLayer } = await import("../../automation/combat/ablative-undo.mjs");
    const res = await addAblativeLayer(targetActor, {
      label: powerName,
      value: amount,
      source: `psy:${payload.powerId || slug}`,
      id: payload.layerId || `psy-${slug}`,
      expiresRound
    });
    if (!payload.silent) {
      await _postPsyApplyCard(targetActor, `${powerName} → ${targetActor.name}`, [
        `🛡️ Добавлен аблативный щит: <b>+${esc(amount)}</b> Ран (всего аблативных: <b>${esc(res.total)}</b>)${durRounds ? ` · длит. <b>${esc(durRounds)}</b> р.` : ""}.`
      ], rolls);
    }
    return { ok: true, kind, amount, total: res.total };
  }

  // ── 5. Бафф / Дебафф (Foundry ActiveEffect) ──────────────────────────────
  if (kind === "buff" || kind === "debuff") {
    const aeData = payload.effectData
      ? (globalThis.foundry?.utils?.deepClone?.(payload.effectData) ?? structuredClone(payload.effectData))
      : buildPsyActiveEffectData(
          { name: powerName, id: payload.powerId || "", img: payload.img || "icons/svg/daze.svg" },
          payload.evaluated,
          {
            durationRounds: payload.durationRounds,
            casterActorUuid: payload.casterActorUuid,
            sourceLabel: powerName,
            sourceKind: payload.sourceKind || ""
          }
        );

    aeData.flags ??= {};
    aeData.flags[NS] ??= {};
    aeData.flags[NS].psyEffect ??= { powerName, powerId: String(payload.powerId || "") };
    const peMeta = aeData.flags[NS].psyEffect;
    if (payload.sourceKind && !peMeta.sourceKind) {
      peMeta.sourceKind = String(payload.sourceKind);
    }
    if (payload.forceFieldNature && !peMeta.forceFieldNature) {
      peMeta.forceFieldNature = String(payload.forceFieldNature);
    } else if (!peMeta.forceFieldNature && peMeta.sourceKind === "tech") {
      peMeta.forceFieldNature = "technological";
    }

    let durRounds = Number(aeData.duration?.rounds ?? payload.durationRounds) || 0;
    if (!durRounds && payload.durationFormula) {
      durRounds = Math.max(1, await _rollOrEvalInt(payload.durationFormula, rolls));
      if (durRounds > 0) {
        const combat = globalThis.game?.combat;
        aeData.duration = {
          rounds: durRounds,
          ...(combat?.started
            ? { combat: combat.id, startRound: combat.round ?? 0, startTurn: combat.turn ?? 0 }
            : {})
        };
      }
    }

    const oldIds = actorEffectsList(targetActor)
      .filter(e => e?.flags?.[NS]?.psyEffect?.powerName === powerName && e.id)
      .map(e => e.id);
    // Сначала убедиться, что Foundry действительно создала новый эффект:
    // отмена preCreateActiveEffect возвращает пустой массив без исключения.
    const [created] = await targetActor.createEmbeddedDocuments("ActiveEffect", [aeData]);
    if (!created) return { ok: false, reason: "Создание эффекта отменено." };
    if (oldIds.length) {
      try {
        await targetActor.deleteEmbeddedDocuments("ActiveEffect", oldIds);
        if (oldIds.some(id => targetActor.effects?.has?.(id))) throw new Error("Снятие старого эффекта отменено.");
      } catch (error) {
        await targetActor.deleteEmbeddedDocuments("ActiveEffect", [created.id]);
        throw error;
      }
    }
    if (!payload.silent) {
      const durTxt = durRounds > 0 ? ` на <b>${esc(durRounds)}</b> р.` : "";
      await _postPsyApplyCard(targetActor, `${powerName} → ${targetActor.name}`, [
        `✨ Эффект «<b>${esc(powerName)}</b>» наложен на ${safeTargetName}${durTxt}.`
      ], rolls);
    }
    return { ok: true, kind, effectName: powerName, durationRounds: durRounds || null };
  }

  // ── 6. Наложение состояния / раздельные спасброски / усталость / порча / безумие ──
  if (kind === "condition") {
    const condList = Array.isArray(payload.conditions)
      ? payload.conditions
      : (payload.condition ? [payload.condition] : []);
    const lines = [];
    const upd = {};

    let resistedCount = 0;
    let appliedCondCount = 0;
    let fatiguedHandledInCond = false;
    let fatiguedResisted = false;
    let fatiguedAddTotal = 0;
    const fatiguedNotes = [];
    const multi = condList.length > 1;

    for (const cnd of condList) {
      const key = String(cnd?.key || "").trim();
      if (!key) continue;
      const label = CONDITIONS_DEF[key]?.label || key;

      if (cnd.resistChar && !payload.skipResist) {
        const rChar = String(cnd.resistChar).toLowerCase();
        const rMod = Number(cnd.resistMod) || 0;
        const base = Number(targetActor.system?.characteristics?.[rChar]?.total) || 0;
        const fatPen = evaluateFatiguePenalty(targetActor, rChar).penalty;
        const thr = base + rMod + fatPen;
        const rVal = await _rollOrEvalInt("1d100", rolls);
        const t = evalTest(rVal, thr, testOpts(targetActor, rChar));
        const tag = multi ? ` (${esc(label)})` : "";
        lines.push(
          `Спасбросок ${esc(psyCharAbbr(rChar))}${esc(psySgn(rMod))}${tag}: порог <b>${esc(thr)}</b>, бросок <b>${esc(rVal)}</b> → ` +
          (t.success
            ? `<span class="roll-success">Сопротивление (${esc(t.deg)} ${esc(_degWord(t.deg))})</span>`
            : `<span class="roll-failure">Провал (${esc(t.deg)} ${esc(_degWord(t.deg))})</span>`)
        );
        if (t.success) {
          resistedCount += 1;
          if (key === "fatigued") fatiguedResisted = true;
          continue;
        }
      }

      appliedCondCount += 1;
      if (key === "fatigued") {
        // Унифицируем начисление Усталости в один вызов addFatigue (исключаем гонку с statuses.mjs при fatigue.value === 0).
        const valSource = cnd.rounds || cnd.level || payload.fatigueTarget || "";
        const n = valSource ? Math.max(1, Math.min(20, await _rollOrEvalInt(valSource, rolls))) : 1;
        fatiguedHandledInCond = true;
        fatiguedAddTotal += n;
        if (cnd.note) fatiguedNotes.push(cnd.note);
        continue;
      }

      const lvlField = CONDITIONS_DEF[key]?.levelField;
      upd[`system.conditions.${key}`] = true;
      let detail = "";
      if (lvlField) {
        const valSource = cnd.rounds || cnd.level || "";
        const n = valSource ? Math.max(1, Math.min(50, await _rollOrEvalInt(valSource, rolls))) : 1;
        const cur = Number(upd[`system.conditions.${lvlField}`] ?? targetActor.system?.conditions?.[lvlField]) || 0;
        const permanent = lvlField.endsWith("Rounds") && targetActor.system?.conditions?.[key] && cur === 0;
        upd[`system.conditions.${lvlField}`] = permanent ? 0 : Math.max(cur, n);
        detail = permanent ? " (бессрочно)" : ` (${cnd.rounds ? `${n} р.` : `ур. ${n}`})`;
      }
      lines.push(`⚠️ Состояние: <b>${esc(label)}${esc(detail)}</b>${cnd.note ? ` — ${esc(cnd.note)}` : ""}.`);
    }

    const allResisted = condList.length > 0 && appliedCondCount === 0 && resistedCount > 0;
    if (!allResisted) {
      if (payload.corTarget) {
        const corAdd = Math.max(0, Math.min(20, await _rollOrEvalInt(payload.corTarget, rolls)));
        if (corAdd > 0) {
          const cur = Number(targetActor.system?.corruption?.value) || 0;
          upd["system.corruption.value"] = cur + corAdd;
          lines.push(`🌀 Порча: <b>+${esc(corAdd)}</b> (${esc(cur)} → ${esc(cur + corAdd)}).`);
        }
      }
      if (payload.insanityTarget) {
        const insAdd = Math.max(0, Math.min(20, await _rollOrEvalInt(payload.insanityTarget, rolls)));
        if (insAdd > 0) {
          const cur = Number(targetActor.system?.insanity?.value) || 0;
          upd["system.insanity.value"] = cur + insAdd;
          lines.push(`💀 Безумие: <b>+${esc(insAdd)}</b> (${esc(cur)} → ${esc(cur + insAdd)}).`);
        }
      }

      if (Object.keys(upd).length) await targetActor.update(upd);

      let fatAdd = 0;
      if (fatiguedHandledInCond) {
        fatAdd = Math.min(20, fatiguedAddTotal);
      } else if (!fatiguedResisted && payload.fatigueTarget) {
        fatAdd = Math.max(0, Math.min(20, await _rollOrEvalInt(payload.fatigueTarget, rolls)));
      }
      if (fatAdd > 0) {
        const { addFatigue } = await import("../fatigue.mjs");
        const f = await addFatigue(targetActor, fatAdd);
        const noteSuffix = fatiguedNotes.length ? ` — ${esc(fatiguedNotes.join("; "))}` : "";
        lines.push(`😓 Усталость: <b>+${esc(fatAdd)}</b> (всего: <b>${esc(f.val)}/${esc(f.thr)}</b>${f.ko ? " — без сознания!" : ""})${noteSuffix}.`);
      }
    }

    if (!payload.silent && lines.length) {
      await _postPsyApplyCard(targetActor, `${powerName} → ${targetActor.name}`, lines, rolls);
    }
    return { ok: true, kind, resisted: allResisted, resistedCount, appliedCondCount, updates: upd };
  }

  // ── 7. Урон характеристике ────────────────────────────────────────────────
  if (kind === "charDamage") {
    const stat = String(payload.charDamageStat || "").toLowerCase();
    if (!CHAR_KEYS.has(stat)) return { ok: false, reason: `Некорректная характеристика: ${stat}` };
    const amount = Math.max(
      0,
      Math.min(
        50,
        payload.amount != null && Number.isFinite(Number(payload.amount)) && Number(payload.amount) > 0
          ? Math.round(Number(payload.amount))
          : Math.max(0, await _rollOrEvalInt(payload.charDamageFormula, rolls))
      )
    );
    if (amount <= 0) return { ok: false, reason: "Нулевой урон характеристике." };
    const cur = Number(targetActor.system?.charDamage?.[stat]) || 0;
    await targetActor.update({ [`system.charDamage.${stat}`]: cur + amount });
    if (!payload.silent) {
      await _postPsyApplyCard(targetActor, `${powerName} → ${targetActor.name}`, [
        `🔻 Урон в характеристику <b>${esc(psyCharAbbr(stat))}</b>: <b>+${esc(amount)}</b> (накоплено: ${esc(cur)} → <b>${esc(cur + amount)}</b>).`
      ], rolls);
    }
    return { ok: true, kind, stat, amount };
  }

  // ── 8. Восстановление Когниции / Энергии Техночудом ───────────────────────
  if (kind === "techResource") {
    const upd = {};
    const lines = [];
    let cogGained = 0;
    let energyGained = 0;

    if (payload.cognitionGain) {
      const curCog = Number(targetActor.system?.cognition?.value) || 0;
      const maxCog = Number(targetActor.system?.cognition?.max) || 0;
      let nextCog = curCog;
      if (String(payload.cognitionGain).trim().toLowerCase() === "all") {
        nextCog = maxCog > 0 ? Math.max(curCog, maxCog) : curCog;
      } else {
        const amount = Math.max(0, Math.min(20, await _rollOrEvalInt(payload.cognitionGain, rolls)));
        nextCog += maxCog > 0 ? Math.min(amount, Math.max(0, maxCog - curCog)) : amount;
      }
      cogGained = Math.max(0, nextCog - curCog);
      upd["system.cognition.value"] = nextCog;
      lines.push(`⚙️ Когниция: <b>+${esc(cogGained)}</b> (${esc(curCog)} → <b>${esc(nextCog)}${maxCog > 0 ? `/${esc(maxCog)}` : ""}</b>).`);
    }

    if (payload.energyGain) {
      const curEn = Number(targetActor.system?.energy?.value) || 0;
      const maxEn = Number(targetActor.system?.energy?.maxTotal ?? targetActor.system?.energy?.max) || 0;
      let nextEn = curEn;
      if (String(payload.energyGain).trim().toLowerCase() === "all") {
        nextEn = maxEn > 0 ? Math.max(curEn, maxEn) : curEn;
      } else {
        const amount = Math.max(0, Math.min(20, await _rollOrEvalInt(payload.energyGain, rolls)));
        nextEn += maxEn > 0 ? Math.min(amount, Math.max(0, maxEn - curEn)) : amount;
      }
      energyGained = Math.max(0, nextEn - curEn);
      upd["system.energy.value"] = nextEn;
      lines.push(`⚡ Энергия: <b>+${esc(energyGained)}</b> (${esc(curEn)} → <b>${esc(nextEn)}${maxEn > 0 ? `/${esc(maxEn)}` : ""}</b>).`);
    }

    if (!Object.keys(upd).length) {
      return { ok: false, reason: "Нет восстанавливаемых ресурсов (Когниция/Энергия)." };
    }
    await targetActor.update(upd);
    if (!payload.silent && lines.length) {
      await _postPsyApplyCard(targetActor, `${powerName} → ${targetActor.name}`, lines, rolls);
    }
    return { ok: true, kind, cogGained, energyGained, updates: upd };
  }

  return { ok: false, reason: "Необработанный тип эффекта." };
}
