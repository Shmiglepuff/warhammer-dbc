// module/hooks/weapon-prop-effects.mjs
// Применение эффектов особых свойств оружия (Оглушающее, Ослепляющее, Грав, Моносеть, Вибро и т.д.).

import { CONDITION_LEVEL_FIELD }   from "../combat/weapon-properties.mjs";
import { applyDamageToToken }      from "../combat/damage.mjs";
import { evaluateFatiguePenalty }  from "../automation/combat/reaction-tracker.mjs";
import { rollIcon }                from "../constants/roll-icons.mjs";
import { evalTest, testOpts }      from "../helpers/test.mjs";
import { chatMode, applyChatMode } from "../helpers/utils.mjs";
import { physiology }              from "../helpers/physiology.mjs";
import { esc }                     from "../helpers/html.mjs";
import { sendGmRequest, registerGmRequestHandler, installGmRelay, isPlainObject } from "../helpers/socket-auth.mjs";

const ALLOWED_WPROP_CONDS = new Set([
  "stunned", "blinded", "burning", "radiation", "bleeding", "fatigued",
  "haemorrhaging", "poisoned", "pinned", "hallucinogenic", "prone", "helpless", "stupor"
]);
const SAFE_BURN_FORMULA_RE = /^\d{1,2}d\d{1,2}(?:\s*[+-]\s*\d{1,3})?$/i;

let _wpropRelayReady = false;

function _hasOwnerPerm(doc, user) {
  if (!doc || !user) return false;
  if (typeof doc.testUserPermission === "function") return !!doc.testUserPermission(user, "OWNER");
  return (doc.ownership?.[user.id] ?? doc.ownership?.default ?? 0) >= 3;
}

function _isVisibleOnSceneOrCombat(actor, token) {
  if (!actor) return false;
  if (token?.hidden === true || actor.hidden === true || actor.token?.hidden === true) return false;
  const scene = token?.parent?.tokens ? token.parent : (globalThis.canvas?.scene ?? globalThis.game?.scenes?.active ?? null);
  const combat = globalThis.game?.combat ?? null;
  if (!scene && !combat) return true;
  for (const t of (scene?.tokens ?? [])) {
    if (!t || t.hidden) continue;
    if (token && (t === token || (t.uuid && t.uuid === token.uuid))) return true;
    if (actor.id && (t.actor?.id === actor.id || t.actorId === actor.id)) return true;
  }
  for (const c of (combat?.combatants ?? [])) {
    if (!c || c.hidden || c.token?.hidden) continue;
    if (actor.id && (c.actor?.id === actor.id || c.actorId === actor.id)) return true;
  }
  return false;
}

function _sanitizeConditionPatch(rawPatch, actor) {
  if (!isPlainObject(rawPatch)) return {};
  const clean = {};
  for (const [k, v] of Object.entries(rawPatch)) {
    if (k.startsWith("system.conditions.")) {
      const field = k.slice("system.conditions.".length);
      if (ALLOWED_WPROP_CONDS.has(field)) {
        clean[k] = Boolean(v);
        continue;
      }
      if (Object.values(CONDITION_LEVEL_FIELD).includes(field)) {
        const n = Number(v);
        if (Number.isFinite(n)) {
          const cur = Number(actor?.system?.conditions?.[field]) || 0;
          clean[k] = Math.max(cur, Math.max(0, Math.min(50, Math.round(n))));
        }
      }
    } else if (k === "flags.warhammer-dbc.burningFormula" && typeof v === "string" && SAFE_BURN_FORMULA_RE.test(v.trim())) {
      clean[k] = v.trim();
    }
  }
  return clean;
}

export function registerWeaponPropRelay() {
  if (_wpropRelayReady) return;
  _wpropRelayReady = true;
  installGmRelay();
  registerGmRequestHandler("whWeaponPropEffect", async (msg, requester) => {
    if (!requester || typeof msg?.targetUuid !== "string" || !msg.targetUuid) return;
    const doc = typeof globalThis.fromUuid === "function" ? await fromUuid(msg.targetUuid).catch(() => null) : null;
    const actor = doc?.actor ?? (doc?.system ? doc : null);
    const token = doc?.actor ? doc : null;
    if (!actor) return;

    if (!requester.isGM) {
      let hasParticipant = _hasOwnerPerm(actor, requester);
      if (!hasParticipant) {
        const scene = globalThis.canvas?.scene ?? globalThis.game?.scenes?.active ?? null;
        for (const t of (scene?.tokens ?? [])) {
          if (_hasOwnerPerm(t?.actor, requester)) { hasParticipant = true; break; }
        }
      }
      if (!hasParticipant) {
        for (const c of (globalThis.game?.combat?.combatants ?? [])) {
          if (_hasOwnerPerm(c?.actor, requester)) { hasParticipant = true; break; }
        }
      }
      if (!hasParticipant || (!_hasOwnerPerm(actor, requester) && !_isVisibleOnSceneOrCombat(actor, token))) {
        console.warn("Warhammer DBC | whWeaponPropEffect отклонён: недостаточно прав или цель скрыта", msg);
        return;
      }
    }

    const patch = _sanitizeConditionPatch(msg.update, actor);
    if (Object.keys(patch).length) await actor.update(patch);
  });
}

if (typeof globalThis.Hooks?.once === "function") {
  globalThis.Hooks.once("ready", () => registerWeaponPropRelay());
}

async function _commitTargetPatch(token, actor, patch) {
  if (!actor || !patch || !Object.keys(patch).length) return false;
  if (actor.isOwner) {
    await actor.update(patch);
    return true;
  }
  if (!game.users?.activeGM) {
    ui.notifications?.warn("Нужен ГМ в игре, чтобы применить эффект к чужому персонажу.");
    return false;
  }
  const targetUuid = token?.document?.uuid || actor.token?.uuid || actor.uuid || "";
  if (!targetUuid) return false;
  return Boolean(await sendGmRequest("whWeaponPropEffect", { targetUuid, update: patch }));
}

/** Таблица интенсивности ЭМИ / Haywire (DoomBC, стр. 167–168). */
export function haywireTableResult(val) {
  const v = Number(val) || 1;
  if (v <= 2) {
    return {
      range: "1–2",
      tier: "Незначительные помехи",
      text: "Заметного эффекта нет (лёгкие помехи в вокс-связи и приборах)."
    };
  }
  if (v <= 4) {
    return {
      range: "3–4",
      tier: "Слабое нарушение",
      text: "Все действия с электроникой, ауспексами, связью и управлением техникой получают штраф −10."
    };
  }
  if (v <= 6) {
    return {
      range: "5–6",
      tier: "Сильное нарушение",
      text: "Все действия с электроникой и техникой получают штраф −20; силовое и шоковое оружие выключается (как Примитивное); силовые щиты снижают рейтинг вдвое (окр.▲)."
    };
  }
  if (v <= 8) {
    return {
      range: "7–8",
      tier: "Мёртвая зона",
      text: "Вся электроника, силовая броня, ауспексы, воксы и энергооружие отключаются; силовые щиты гаснут; техника с электроприводами обездвиживается до спада поля."
    };
  }
  return {
    range: "9–10+",
    tier: "Пробой / Выгорание",
    text: "Как «Мёртвая зона», но электроника и цепи выгорают — приборы и узлы техники выходят из строя (требуется ремонт Tech-Use), кибернетика причиняет 1d5 Усталости."
  };
}

/** Привязывает обработчик кнопок применения особых свойств оружия. */
export function bindWeaponPropEffectHandlers(html) {
  registerWeaponPropRelay();
  html.querySelectorAll(".wh-wprop-apply-btn").forEach(btn => {
    btn.addEventListener("click", async (ev) => {
      ev.preventDefault();
      const msgId = ev.currentTarget.closest?.("[data-message-id]")?.dataset?.messageId
        || html?.dataset?.messageId
        || "";
      await _applyWeaponPropEffect(ev.currentTarget.dataset, { attackMessageId: msgId });
    });
  });
}

// ── Применение эффекта свойства оружия (Оглушающее, Ослепляющее и т.п.) ──────
async function _applyWeaponPropEffect(ds, { attackMessageId = "" } = {}) {
  const targeted = [...(game.user?.targets ?? [])];
  const token = targeted[0] ?? canvas.tokens?.controlled?.[0] ?? null;
  if (!token?.actor) {
    return ui.notifications.warn("⚠️ Отметьте (T) или выберите токен цели на сцене!");
  }
  const actor      = token.actor;
  const propKey    = ds.wpKey      || "";
  const label      = ds.wpLabel    || "Эффект";
  const safeLabel  = esc(label);
  const kind       = ds.wpKind      || "";
  const condition  = ds.wpCondition || "";
  const testChar   = ds.wpTestChar  || "";
  const testMod    = parseInt(ds.wpTestMod || "0");
  const perDoP     = ds.wpLevelPerDop === "1";
  const useRounds  = ds.wpRounds === "1";
  const oddDoP     = ds.wpOddDop === "1";
  const fixedRnd   = parseInt(ds.wpFixedRounds || "0");
  const dmgFormula = ds.wpDamage  || "";
  const isFlame    = propKey === "flame" || (condition === "burning" && /Огонь|Flame/i.test(label));
  const rollMode   = chatMode();

  // ЭМИ / Haywire (DoomBC, стр. 167–168): проверка иммунитета Психокости / haywireImmune
  // у техники от технологических источников, иначе бросок 1d10 (+ рейтинг/мод) по таблице ЭМИ.
  if (kind === "haywire") {
    const isWarpOrPsy = ds.wpSource === "warp" || ds.wpSource === "psy"
      || /варп|пси|warp|psy|деформ|distortion/i.test(label);
    const vehDer = actor.type === "vehicle" ? (actor.system?.derived || {}) : null;
    const isHaywireImmune = Boolean(
      vehDer && (vehDer.haywireImmune || vehDer.wraithbone || vehDer.traitFlags?.haywireImmune || vehDer.traitFlags?.wraithbone)
    );
    if (actor.type === "vehicle" && isHaywireImmune && !isWarpOrPsy) {
      const reason = (vehDer.wraithbone || vehDer.traitFlags?.wraithbone)
        ? "Психокость (Wraithbone)"
        : "Иммунитет к ЭМИ";
      await ChatMessage.create(applyChatMode({
        speaker: ChatMessage.getSpeaker({ actor }),
        content: `<div class="wh-roll-result"><div class="roll-header">${rollIcon("bolt", "#6fe6ff")}${safeLabel} → ${esc(actor.name)}</div><div class="roll-outcome"><span class="roll-success">${esc(reason)} — иммунитет к технологическому Haywire!</span></div></div>`
      }, rollMode));
      return;
    }
    const ratingVal = parseInt(ds.wpRating || dmgFormula || "0", 10) || 0;
    const haywireBonus = parseInt(ds.wpHaywireMod || "0", 10) || 0;
    const hRoll = await new Roll("1d10").evaluate();
    const hVal  = hRoll.total + haywireBonus;
    const entry = haywireTableResult(hVal);
    const radiusNote = ratingVal > 0 ? ` · Радиус сферы: <b>${ratingVal} м</b>` : "";
    const warpNote = (actor.type === "vehicle" && isHaywireImmune && isWarpOrPsy)
      ? `<div class="roll-threshold" style="font-size:0.85em;">Психокость не защищает от варп/пси-источника Haywire.</div>`
      : "";
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="wh-roll-result">
        <div class="roll-header">${rollIcon("bolt", "#6fe6ff")}${safeLabel} → ${esc(actor.name)}</div>
        <div class="roll-dice">1d10${haywireBonus ? ` ${haywireBonus > 0 ? "+" : ""}${haywireBonus}` : ""} = <b>${hVal}</b>${radiusNote}</div>
        <div class="roll-outcome"><b>${esc(entry.tier)} (${esc(entry.range)}):</b> ${esc(entry.text)}</div>
        ${warpNote}
        <div class="roll-threshold" style="font-size:0.82em;opacity:.85;">Интенсивность поля снижается на 2 в конце каждого Хода.</div>
      </div>`,
      rolls: [hRoll],
      sound: CONFIG.sounds.dice
    }, rollMode));
    return;
  }

  // Погибель (Bane X, Нургл): техника уже автоматически получает +X непоглощаемого урона
  // в applyDamageToVehicle (vehicle.mjs) — не дублируем урон повторно при клике по кнопке.
  if (kind === "bane" && actor.type === "vehicle") {
    const rating = parseInt(ds.wpRating || dmgFormula || "0") || 0;
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="wh-roll-result"><div class="roll-header">${safeLabel} → ${esc(actor.name)}</div><div class="roll-outcome"><span class="roll-success">Погибель (${rating}) по технике уже учитывается автоматически при применении урона атаки (без повторного списания).</span></div></div>`
    }, rollMode));
    return;
  }

  // Грав (стр. 167): Размер 4+ иммунен; тест S − (20×Размер) − (3×AP торса).
  if (kind === "grav" && (Number(actor.system.sizeTotal ?? actor.system.size) || 0) >= 4) {
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="wh-roll-result"><div class="roll-header">${safeLabel} → ${esc(actor.name)}</div><div class="roll-outcome"><span class="roll-success">Размер 4+ — иммунитет к Грав-эффекту.</span></div></div>`
    }, rollMode));
    return;
  }

  const allRolls = [];

  // Тест сопротивления цели (если задана характеристика)
  let resisted = false, rollHtml = "", deg = 1;
  // Моносеть (Monofilament X): цель выбирает лучшую из A или S.
  let effChar = testChar;
  if (kind === "monofilament") {
    const agV = actor.system.characteristics?.ag?.total ?? 0;
    const sV  = actor.system.characteristics?.s?.total ?? 0;
    effChar = agV >= sV ? "ag" : "s";
  }
  if (effChar) {
    let charTotal = actor.system.characteristics?.[effChar]?.total ?? 0;
    if (kind === "distortion" && actor.type === "vehicle") {
      charTotal = (Number(actor.system.structure?.max) || 0) + (Number(actor.system.size) || 0) * 10;
    } else if (kind === "vibro" && actor.type === "vehicle") {
      charTotal = (Number(actor.system.structure?.max) || 0) * 2;
    }
    let effMod = testMod;
    if (kind === "grav") {
      const sz = Number(actor.system.sizeTotal ?? actor.system.size) || 0;
      const bodyAP = Number(actor.system.absorption?.armorOnly?.body) || 0;
      effMod += -(20 * sz) - (3 * bodyAP);
    }
    const fatPen = actor.type === "vehicle" ? 0 : evaluateFatiguePenalty(actor, effChar).penalty;
    const haemPen = (effChar === "t" && actor.system.conditions?.haemorrhaging) ? -5 * (Number(actor.system.conditions.haemorrhagingLevel) || 0) : 0;
    const threshold = charTotal + effMod + fatPen + haemPen;
    const roll      = await new Roll("1d100").evaluate();
    allRolls.push(roll);
    const rv        = roll.total;
    // Общий тест (стр. 25) с Unnatural характеристики сопротивления.
    const _t        = evalTest(rv, threshold, testOpts(actor, effChar));
    resisted        = _t.success;
    deg             = _t.deg;
    rollHtml = `
      <div class="roll-threshold">${esc(effChar.toUpperCase())}: <b>${charTotal}</b>${effMod !== 0 ? ` ${effMod >= 0 ? "+" : ""}${effMod}` : ""}${fatPen ? " −10 (Уст.)" : ""}${haemPen ? ` ${haemPen} (Обескр.)` : ""} → Порог: <b>${threshold}</b></div>
      <div class="roll-dice">Бросок: <b>${rv}</b></div>
      <div class="roll-outcome">${resisted
        ? `<span class="roll-success">Цель сопротивилась — эффект не наложен</span>`
        : `<span class="roll-failure">Провал (${deg} ст.) — эффект наложен</span>`}</div>`;
  }

  // Состояния, которые накладываем при провале
  const conditionsToApply = [];
  if (kind === "grav") conditionsToApply.push(["prone", false], ["helpless", false]);
  else if (kind === "monofilament") conditionsToApply.push(["pinned", false], ["helpless", false]);
  else if (condition)  conditionsToApply.push([condition, true]);

  let appliedNote = "";
  if (!resisted && conditionsToApply.length) {
    const update = {};
    const applied = [];
    for (const [cond, hasLevel] of conditionsToApply) {
      update[`system.conditions.${cond}`] = true;
      const levelField = CONDITION_LEVEL_FIELD[cond];
      if (hasLevel && levelField) {
        let lvl = perDoP ? (oddDoP ? Math.ceil(deg / 2) : deg) : (fixedRnd || 1);
        // Оккулоб (стр. 486): Blinding ослепляет не дольше 1 Раунда (кроме VIII/XVIII).
        if (cond === "blinded" && physiology(actor).blindCap) lvl = Math.min(lvl, 1);
        const cur = actor.system.conditions?.[levelField] ?? 0;
        update[`system.conditions.${levelField}`] = Math.max(cur, lvl);
        applied.push(`${safeLabel} (${useRounds ? "раундов" : "ур."}: ${lvl})`);
      } else {
        applied.push(
          cond === "prone" ? "Сбита с ног"
            : cond === "helpless" ? "Беспомощна"
              : cond === "pinned" ? (kind === "monofilament" ? "Связана (Моносеть)" : "Прижата")
                : cond === "stupor" ? "Ступор (Сновидение)"
                  : safeLabel
        );
      }
    }
    // Flame (напр. 2d10): рейтинг задаёт формулу урона Горения в конце хода (поглощается T.b), а не мгновенный непоглощаемый урон!
    const burnFormula = isFlame && SAFE_BURN_FORMULA_RE.test(String(dmgFormula || "").trim())
      ? String(dmgFormula).trim()
      : "";
    if (burnFormula) {
      update["flags.warhammer-dbc.burningFormula"] = burnFormula;
    }
    const okPatch = await _commitTargetPatch(token, actor, update);
    const burnNote = burnFormula ? ` (горение в конце хода: ${esc(burnFormula)} E(Fl) без брони)` : "";
    appliedNote = `<div class="roll-threshold">Состояние: <b>${applied.join(", ")}</b>${burnNote}${!actor.isOwner && okPatch ? " (отправлено ГМу)" : ""}</div>`;
  }
  if (!resisted && kind === "challenge") {
    appliedNote += `<div class="roll-threshold">⚔️ <b>Вызов (Кхорн):</b> до конца следующего Хода цель не может добровольно выходить из рукопашной (кроме уклонения от атаки по площади).</div>`;
  }

  // Особые интерактивные эффекты (Моносеть, Вибро, Деформирование)
  const ratingVal = parseInt(ds.wpRating || dmgFormula || "0") || 0;
  let extraNote = "";
  if (!resisted && kind === "monofilament") {
    const jRoll = await new Roll("1d5").evaluate();
    allRolls.push(jRoll);
    const monoDmg = ratingVal * 5 + deg;
    const monoPen = ratingVal + deg;
    extraNote += `<div class="roll-threshold">🕸️ <b>Моносеть (${ratingVal}):</b> 1d5 = <b>${jRoll.total}</b>${jRoll.total <= ratingVal ? " → <b>ПОПАДАНИЕ В СОЧЛЕНЕНИЕ!</b>" : ""} · Урон <b>${monoDmg} R</b>, Pen <b>${monoPen}</b>, −1 AP во всех частях. Режется клинком Pen 4+ или Power Field.</div>`;
  }
  if (kind === "vibro") {
    const sTot = actor.type === "vehicle"
      ? (Number(actor.system.structure?.max) || 0) * 2
      : (actor.system.characteristics?.s?.total ?? 0);
    const sFatPen = actor.type === "vehicle" ? 0 : evaluateFatiguePenalty(actor, "s").penalty;
    const sThr = sTot + testMod + sFatPen;
    const sRoll = await new Roll("1d100").evaluate();
    allRolls.push(sRoll);
    const sRes = evalTest(sRoll.total, sThr, testOpts(actor, "s"));
    if (!sRes.success && actor.type !== "vehicle") {
      await _commitTargetPatch(token, actor, { "system.conditions.prone": true });
    }
    extraNote += `<div class="roll-threshold">〰️ <b>Вибро — отброс (S${testMod}${sFatPen ? " −10 уст." : ""}):</b> порог <b>${sThr}</b>, 1d100 = <b>${sRoll.total}</b> → ${sRes.success ? `<span class="roll-success">устоял</span>` : `<span class="roll-failure">отброшен на ${ratingVal} м и сбит с ног (Ничком)!</span>`}</div>`;
  }
  if (kind === "distortion") {
    const dRoll = await new Roll("1d100").evaluate();
    allRolls.push(dRoll);
    const dv = dRoll.total;
    const dText = dv <= 10 ? "Пространственный сдвиг: цель смещается на 1d10 м в случайном направлении (оглушена 1 раунд)."
      : dv <= 25 ? "Искажение плоти/брони: −2 AP в зоне попадания и 1d5 Усталости."
      : dv <= 45 ? "Разрыв континуума: цель затянута на полшага в Варп — Ослеплена и Оглушена на 1d5 раундов."
      : dv <= 65 ? "Варп-вывих: 1d10+5 непоглощаемого X-урона и Кровотечение (2)."
      : dv <= 85 ? "Выворачивание: конечность/узел изуродован (бесполезна), +2d5 Порчи (если не иммунна)."
      : "Аннигиляция: фрагмент цели проваливается в Варп — мгновенный Крит-эффект 8+ (или уничтожение узла техники).";
    extraNote += `<div class="roll-threshold">🕳️ <b>Таблица Деформирования (1d100 = ${dv}):</b> ${dText}</div>`;
  }

  // Доп. урон (Токсичное, Грав, Погибель, Вибро, Деформирование) — через applyDamageToToken
  // (сохраняет крит-таблицы, откат урона, корректную обработку Орд/техники и GM-релей).
  // Flame НЕ наносит мгновенного непоглощаемого урона — его рейтинг уходит в Горение!
  let dmgNote = "";
  const effDmgFormula = isFlame ? ""
    : (!resisted && kind === "grav") ? `1d10 + ${deg}`
    : (!resisted && kind === "bane") ? String(deg)
    : (!resisted && (kind === "vibro" || kind === "distortion")) ? String(ratingVal + deg)
    : (kind === "monofilament" || kind === "challenge") ? ""
    : dmgFormula;
  if (!resisted && effDmgFormula) {
    const dmgRoll = await new Roll(effDmgFormula).evaluate();
    allRolls.push(dmgRoll);
    const dmg = Math.max(0, Number(dmgRoll.total) || 0);
    if (dmg > 0) {
      const extraDmgType = kind === "grav" ? "impact"
        : kind === "bane" ? "chemical"
        : kind === "distortion" ? "blast"
        : "energy";
      const extraSubtype = kind === "grav" ? "Cr" : "";
      const applied = await applyDamageToToken(token, {
        rawDamage: dmg,
        penetration: 0,
        damageType: extraDmgType,
        subtype: extraSubtype,
        hitLocation: "Торс",
        attackerName: label,
        weaponName: label,
        unsoakable: true,
        ignoreShield: true,
        ignoreArmor: true
      }, { attackMessageId });
      dmgNote = `<div class="roll-threshold">${rollIcon("burst","#ffb84d")}Доп. непоглощаемый урон${kind === "grav" ? " (I(Cr) в ногу/торс)" : kind === "bane" ? " (C, Погибель — минуя иммунитет к ядам)" : ""}: <b>${dmg}</b>${!actor.isOwner && applied ? " (отправлено ГМу)" : ""}</div>`;
    }
  }

  const messageData = applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `
      <div class="wh-roll-result">
        <div class="roll-header">${safeLabel} → ${esc(actor.name)}</div>
        ${rollHtml}
        ${appliedNote}
        ${extraNote}
        ${dmgNote}
      </div>`,
    rolls: allRolls,
    sound: allRolls.length ? CONFIG.sounds.dice : null
  }, rollMode);
  await ChatMessage.create(messageData);
}
