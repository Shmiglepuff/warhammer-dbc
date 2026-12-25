import { bloodPenalty } from "../helpers/elite-blood.mjs";
import { hasChaosRule } from "../elite/chaos-rules.mjs";
// module/hooks/weapon-prop-effects.mjs
// Применение эффектов особых свойств оружия (Оглушающее, Ослепляющее, Грав, Моносеть, Вибро и т.д.).

import { CONDITION_LEVEL_FIELD } from "../combat/weapon-properties.mjs";
import { applyDamageToToken } from "../combat/damage.mjs";
import { evaluateFatiguePenalty } from "../helpers/fatigue.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import {
  haywireTableResult,
  DISTORTION_TABLE_INFANTRY,
  DISTORTION_TABLE_VEHICLE,
  distortionTableResult,
  computeMonofilamentHit,
  evaluateVibroKnockback,
  evaluateVibroVehicleBlast
} from "../constants/weapon-prop-tables.mjs";
import { evalTest, testOpts } from "../helpers/test.mjs";
import { chatMode, applyChatMode } from "../helpers/utils.mjs";
import { physiology } from "../helpers/physiology.mjs";
import { esc } from "../helpers/html.mjs";
import {
  sendGmRequest,
  registerGmRequestHandler,
  installGmRelay,
  resolveAuthorizedScene,
  validateWeaponPropEffect
} from "../helpers/socket-auth.mjs";
import { SAFE_BURN_FORMULA_RE } from "../helpers/socket-auth/validate-wprop.mjs";

export {
  haywireTableResult,
  DISTORTION_TABLE_INFANTRY,
  DISTORTION_TABLE_VEHICLE,
  distortionTableResult,
  computeMonofilamentHit,
  evaluateVibroKnockback,
  evaluateVibroVehicleBlast
};

let _wpropRelayReady = false;

export function registerWeaponPropRelay() {
  if (_wpropRelayReady) return;
  _wpropRelayReady = true;
  installGmRelay();
  registerGmRequestHandler("whWeaponPropEffect", async (msg, requester) => {
    if (!requester || typeof msg?.targetUuid !== "string" || !msg.targetUuid) return;
    const doc = typeof globalThis.fromUuid === "function"
      ? await fromUuid(msg.targetUuid).catch(() => null)
      : null;
    const actor = doc?.actor ?? (doc?.system ? doc : null);
    const token = doc?.actor ? doc : null;
    if (!actor) return;

    const message = (typeof msg.attackMessageId === "string" && msg.attackMessageId)
      ? globalThis.game?.messages?.get?.(msg.attackMessageId)
      : null;
    const scene = resolveAuthorizedScene(token, requester);

    const check = validateWeaponPropEffect({ ...msg, userId: requester.id }, {
      users: globalThis.game?.users,
      actor,
      token,
      message,
      combat: globalThis.game?.combat ?? null,
      scene
    });
    if (!check.ok) {
      console.warn(`Warhammer DBC | whWeaponPropEffect отклонён: ${check.reason}`, msg);
      return;
    }

    await actor.update(check.patch);
  });
}

if (typeof globalThis.Hooks?.once === "function") {
  globalThis.Hooks.once("ready", () => registerWeaponPropRelay());
}

async function _commitTargetPatch(token, actor, patch, attackMessageId = "") {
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
  return Boolean(await sendGmRequest("whWeaponPropEffect", {
    targetUuid,
    update: patch,
    ...(attackMessageId ? { attackMessageId } : {})
  }));
}

/** Привязывает обработчик кнопок применения особых свойств оружия. */
export function bindWeaponPropEffectHandlers(html) {
  registerWeaponPropRelay();
  html.querySelectorAll(".wh-wprop-apply-btn").forEach(btn => {
    btn.addEventListener("click", async (ev) => {
      ev.preventDefault();
      const el = ev.currentTarget;
      if (el.dataset.busy === "1") return;
      el.dataset.busy = "1";
      try {
        const msgId = el.closest?.("[data-message-id]")?.dataset?.messageId
          || html?.dataset?.messageId
          || "";
        await _applyWeaponPropEffect(el.dataset, { attackMessageId: msgId });
      } finally {
        delete el.dataset.busy;
      }
    });
  });
}

// ── Применение эффекта свойства оружия (Оглушающее, Ослепляющее и т.п.) ──────
async function _applyWeaponPropEffect(ds, { attackMessageId = "" } = {}) {
  let token = null;
  if (ds.wpTargetUuid && typeof globalThis.fromUuid === "function") {
    const doc = await fromUuid(ds.wpTargetUuid).catch(() => null);
    if (doc?.actor) token = doc.object ?? doc;
  }
  if (!token?.actor) {
    const targeted = [...(game.user?.targets ?? [])];
    token = targeted[0] ?? canvas.tokens?.controlled?.[0] ?? null;
  }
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
  const testMod    = parseInt(ds.wpTestMod || "0", 10) || 0;
  const perDoP     = ds.wpLevelPerDop === "1";
  const useRounds  = ds.wpRounds === "1";
  const oddDoP     = ds.wpOddDop === "1";
  const fixedRnd   = parseInt(ds.wpFixedRounds || "0", 10) || 0;
  const dmgFormula = ds.wpDamage  || "";
  const isFlame    = propKey === "flame" || (condition === "burning" && /Огонь|Flame/i.test(label));
  const rollMode   = chatMode();

  // ЭМИ / Haywire (DoomBC, стр. 167–168)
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
    const armorHaywireRed = actor.type !== "vehicle" ? Math.max(0, Number(actor.system?.absorption?.haywireReduce) || 0) : 0;
    const hRoll = await new Roll("1d10").evaluate();
    const hVal  = hRoll.total + haywireBonus - armorHaywireRed;
    const entry = haywireTableResult(hVal);
    const radiusNote = ratingVal > 0 ? ` · Радиус сферы: <b>${ratingVal} м</b>` : "";
    const warpNote = (actor.type === "vehicle" && isHaywireImmune && isWarpOrPsy)
      ? `<div class="roll-threshold" style="font-size:0.85em;">Психокость не защищает от варп/пси-источника Haywire.</div>`
      : "";
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="wh-roll-result">
        <div class="roll-header">${rollIcon("bolt", "#6fe6ff")}${safeLabel} → ${esc(actor.name)}</div>
        <div class="roll-dice">1d10${haywireBonus ? ` ${haywireBonus > 0 ? "+" : ""}${haywireBonus}` : ""}${armorHaywireRed ? ` − ${armorHaywireRed} (броня)` : ""} = <b>${hVal}</b>${radiusNote}</div>
        <div class="roll-outcome"><b>${esc(entry.tier)} (${esc(entry.range)}):</b> ${esc(entry.text)}</div>
        ${warpNote}
        <div class="roll-threshold" style="font-size:0.82em;opacity:.85;">Интенсивность поля снижается на 2 в конце каждого Хода.</div>
      </div>`,
      rolls: [hRoll],
      sound: CONFIG.sounds.dice
    }, rollMode));
    return;
  }

  // Рад (X) (DoomBC, стр. 168): автоматический урон X в T при пробитии брони; 10+ за бой → T+0 после боя.
  if (kind === "rad" || propKey === "rad") {
    const rawRad = String(ds.wpRating || dmgFormula || "1").trim() || "1";
    const radRolls = [];
    let radDmg = 1;
    const canRollRad = typeof globalThis.Roll?.validate !== "function" || globalThis.Roll.validate(rawRad);
    if (canRollRad) {
      try {
        const rRoll = await new Roll(rawRad).evaluate();
        radRolls.push(rRoll);
        radDmg = Math.max(1, Number(rRoll.total) || 1);
      } catch {
        radDmg = Math.max(1, parseInt(rawRad, 10) || 1);
      }
    } else {
      radDmg = Math.max(1, parseInt(rawRad, 10) || 1);
    }
    const curRad = Math.max(0, Number(actor.system?.conditions?.radiationLevel) || 0);
    const nextRad = curRad + radDmg;
    const patch = {
      "system.conditions.radiation": true,
      "system.conditions.radiationLevel": nextRad
    };
    let tDmgLine = "";
    if (actor.type !== "vehicle") {
      const curTDmg = Math.max(0, Number(actor.system?.charDamage?.t) || 0);
      const nextTDmg = curTDmg + radDmg;
      patch["system.charDamage.t"] = nextTDmg;
      tDmgLine = ` · Урон в Стойкость (T): <b>+${radDmg}</b> (всего: <b>${nextTDmg}</b>)`;
    }
    const okPatch = await _commitTargetPatch(token, actor, patch, attackMessageId);
    const sicknessWarn = (actor.type !== "vehicle" && nextRad >= 10)
      ? `<div class="roll-threshold" style="color:#ff9b6a;"><b>⚠️ Накоплено ${nextRad} ≥ 10 урона от радиации:</b> после боя цель проходит тест <b>T+0</b> или получает лучевую болезнь.</div>`
      : "";
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="wh-roll-result">
        <div class="roll-header">${rollIcon("skull", "#b8ff6b")}${safeLabel} (${esc(rawRad)}) → ${esc(actor.name)}</div>
        <div class="roll-dice">Облучение: <b>${radDmg}</b>${tDmgLine}</div>
        <div class="roll-threshold">Накопленная радиация за бой: <b>${nextRad}</b>${!actor.isOwner && okPatch ? " (отправлено ГМу)" : ""}</div>
        ${sicknessWarn}
      </div>`,
      rolls: radRolls,
      ...(radRolls.length ? { sound: CONFIG.sounds.dice } : {})
    }, rollMode));
    return;
  }

  // Иммунитет брони к Ослеплению (Авто-чувства, Фотовизор и т.п.; пробивается Чудом «Ослепительное Сияние»)
  if (condition === "blinded" && actor.system?.absorption?.immuneBlinding && ds.wpIgnoreBlindingImmune !== "1") {
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="wh-roll-result"><div class="roll-header">${safeLabel} → ${esc(actor.name)}</div><div class="roll-outcome"><span class="roll-success">Иммунитет к Ослеплению (системы брони / визор) — эффект не наложен.</span></div></div>`
    }, rollMode));
    return;
  }

  // Погибель (Bane X, Нургл): техника уже получает +X непоглощаемого урона в applyDamageToVehicle
  if (kind === "bane" && actor.type === "vehicle") {
    const rating = parseInt(ds.wpRating || dmgFormula || "0", 10) || 0;
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="wh-roll-result"><div class="roll-header">${safeLabel} → ${esc(actor.name)}</div><div class="roll-outcome"><span class="roll-success">Погибель (${rating}) по технике уже учитывается автоматически при применении урона атаки (без повторного списания).</span></div></div>`
    }, rollMode));
    return;
  }

  // Грав (стр. 167): Размер 4+ иммунен; по технике (<4) — авто-урон Размер×2 в корпус (мин. 1), SPD=0 на 1 раунд, Operate(A)−10 для шагоходов/скиммеров/летающих.
  if (kind === "grav") {
    const gravSize = Number(actor.system.derived?.sizeTotal ?? actor.system.sizeTotal ?? actor.system.size) || 0;
    if (gravSize >= 4) {
      await ChatMessage.create(applyChatMode({
        speaker: ChatMessage.getSpeaker({ actor }),
        content: `<div class="wh-roll-result"><div class="roll-header">${safeLabel} → ${esc(actor.name)}</div><div class="roll-outcome"><span class="roll-success">Размер 4+ — иммунитет к Грав-эффекту.</span></div></div>`
      }, rollMode));
      return;
    }
    if (actor.type === "vehicle") {
      const vehDmg = Math.max(1, gravSize * 2);
      const applied = await applyDamageToToken(token, {
        rawDamage: vehDmg,
        penetration: 0,
        damageType: "impact",
        subtype: "Cr",
        hitLocation: "Корпус",
        attackerName: label,
        weaponName: label,
        unsoakable: true,
        ignoreShield: true,
        ignoreArmor: true
      }, { attackMessageId });
      const moveType = String(actor.system?.vehicleType || actor.system?.movement?.type || "").toLowerCase();
      const needsOperate = /walker|skimmer|fly|air|plane|jet|шагоход|скиммер|лет|авиа/i.test(moveType);
      const opNote = needsOperate
        ? `<div class="roll-threshold">⚙️ Шагоход / Скиммер / Летающий: экипаж проходит <b>Operate (A) −10</b> или машина опрокидывается / теряет управление.</div>`
        : `<div class="roll-threshold">⚙️ Если техника — Шагоход, Скиммер или Летающая: тест <b>Operate (A) −10</b>.</div>`;
      await ChatMessage.create(applyChatMode({
        speaker: ChatMessage.getSpeaker({ actor }),
        content: `<div class="wh-roll-result">
          <div class="roll-header">${safeLabel} → ${esc(actor.name)}</div>
          <div class="roll-outcome"><span class="roll-failure">Грав-перегрузка по технике (Размер ${gravSize}): <b>${vehDmg}</b> непоглощаемого I(Cr) урона корпусу${!actor.isOwner && applied ? " (отправлено ГМу)" : ""}.</span></div>
          <div class="roll-threshold">🛑 <b>SPD снижен до 0</b> на 1 раунд.</div>
          ${opNote}
        </div>`
      }, rollMode));
      return;
    }
  }

  const allRolls = [];
  const ratingVal = parseInt(ds.wpRating || dmgFormula || "0", 10) || 0;

  // Тест сопротивления цели
  let resisted = false, rollHtml = "", deg = 1;
  let effChar = testChar;
  if (kind === "monofilament" || propKey === "snare") {
    const agV = actor.system.characteristics?.ag?.total ?? 0;
    const sV  = actor.system.characteristics?.s?.total ?? 0;
    effChar = agV >= sV ? "ag" : "s";
  }
  if ((kind === "distortion" || kind === "vibro") && actor.type === "vehicle") {
    effChar = "";
  }
  if (effChar) {
    const charTotal = (actor.type === "vehicle" && effChar === "s")
      ? (Number(actor.system.chassis?.strength) || 0)
      : (actor.system.characteristics?.[effChar]?.total ?? 0);
    let effMod = testMod;
    if (kind === "distortion" && ratingVal > 0) {
      effMod = -(ratingVal * 10);
    } else if (kind === "grav") {
      const sz = Number(actor.system.derived?.sizeTotal ?? actor.system.sizeTotal ?? actor.system.size) || 0;
      const bodyAP = actor.type === "vehicle"
        ? (Number(actor.system.derived?.armour?.front ?? actor.system.armour?.front ?? actor.system.armour?.side ?? actor.system.armor?.front ?? actor.system.armor?.side) || 0)
        : (Number(actor.system.absorption?.armorOnly?.body) || 0);
      effMod += -(20 * sz) - (3 * bodyAP);
    }
    const runesResistKinds = new Set(["blinding", "concussive", "flame", "grav", "hallucinogenic", "rad", "shocking", "snare", "toxic"]);
    const hasRunesProp = actor.type !== "vehicle" && (
      (actor.system?.absorption?.armorProps || []).includes("runesOfProtection")
      || (Number(actor.system?.absorption?.runesOfProtection) || 0) > 0
    );
    const runesBonusPR = hasRunesProp
      ? ((Number(actor.system?.psyker?.rating) || 0) + (Number(actor.system?.absorption?.runesOfProtection) || 0))
      : 0;
    const runesResistMod = (runesBonusPR > 0 && (runesResistKinds.has(kind) || runesResistKinds.has(propKey)))
      ? (runesBonusPR * 5)
      : 0;
    effMod += runesResistMod;
    const fatPen = actor.type === "vehicle" ? 0 : evaluateFatiguePenalty(actor, effChar).penalty;
    const haemPen = (effChar === "t" && actor.system.conditions?.haemorrhaging) ? bloodPenalty(actor.system) : 0;
    const threshold = charTotal + effMod + fatPen + haemPen;
    const roll      = await new Roll("1d100").evaluate();
    allRolls.push(roll);
    const rv        = roll.total;
    const _t        = evalTest(rv, threshold, testOpts(actor, effChar));
    resisted        = _t.success;
    deg             = _t.deg;
    rollHtml = `
      <div class="roll-threshold">${esc(effChar.toUpperCase())}: <b>${charTotal}</b>${effMod !== 0 ? ` ${effMod >= 0 ? "+" : ""}${effMod}` : ""}${runesResistMod ? ` (вкл. Руны Защиты +${runesResistMod})` : ""}${fatPen ? ` ${fatPen >= 0 ? "+" : "−"}${Math.abs(fatPen)} (Уст.)` : ""}${haemPen ? ` ${haemPen} (Обескр.)` : ""} → Порог: <b>${threshold}</b></div>
      <div class="roll-dice">Бросок: <b>${rv}</b></div>
      <div class="roll-outcome">${resisted
        ? `<span class="roll-success">Цель сопротивилась — эффект не наложен</span>`
        : `<span class="roll-failure">Провал (${deg} ст.) — эффект наложен</span>`}</div>`;
  }

  // Состояния при провале (на технику пехотные состояния Prone/Helpless/Pinned не пишутся)
  const conditionsToApply = [];
  if (actor.type !== "vehicle") {
    if (kind === "grav") conditionsToApply.push(["prone", false], ["helpless", false]);
    else if (kind === "monofilament") conditionsToApply.push(["pinned", false], ["helpless", false]);
    else if (condition) conditionsToApply.push([condition, true]);
  }

  let appliedNote = "";
  if (!resisted && conditionsToApply.length) {
    const update = {};
    const applied = [];
    for (const [cond, hasLevel] of conditionsToApply) {
      if (cond === "fatigued") {
        const fatAdd = hasLevel
          ? (perDoP ? (oddDoP ? Math.ceil(deg / 2) : deg) : (fixedRnd || 1))
          : 1;
        const curFat = Number(actor.system?.fatigue?.value) || 0;
        const nextFat = curFat + Math.max(1, fatAdd);
        update["system.fatigue.value"] = nextFat;
        update["system.conditions.fatigued"] = true;
        const fatThr = Number(actor.system?.fatigue?.max)
          || ((actor.system?.characteristics?.t?.bonus ?? 0) + (actor.system?.characteristics?.wp?.bonus ?? 0));
        const ko = fatThr > 0 && nextFat >= fatThr;
        if (ko) update["system.conditions.unconscious"] = true;
        applied.push(`${safeLabel} (+${Math.max(1, fatAdd)} Усталости → ${nextFat}${ko ? ", без сознания!" : ""})`);
        continue;
      }
      update[`system.conditions.${cond}`] = true;
      const levelField = CONDITION_LEVEL_FIELD[cond];
      if (hasLevel && levelField) {
        let lvl = perDoP ? (oddDoP ? Math.ceil(deg / 2) : deg) : (fixedRnd || 1);
        if (cond === "blinded" && physiology(actor).blindCap) lvl = Math.min(lvl, 1);
        const cur = actor.system.conditions?.[levelField] ?? 0;
        update[`system.conditions.${levelField}`] = Math.max(cur, lvl);
        applied.push(`${safeLabel} (${useRounds ? "раундов" : "ур."}: ${lvl})`);
      } else {
        const poisonRnd = (cond === "poisoned" && perDoP) ? (oddDoP ? Math.ceil(deg / 2) : deg) : 0;
        applied.push(
          cond === "prone" ? "Сбита с ног"
            : cond === "helpless" ? "Беспомощна"
              : cond === "pinned" ? (kind === "monofilament" ? "Связана (Моносеть)" : "Прижата")
                : cond === "stupor" ? "Ступор (Сновидение)"
                  : (cond === "poisoned" && poisonRnd > 0) ? `${safeLabel} (раундов: ${poisonRnd})`
                    : safeLabel
        );
      }
    }
    const burnFormula = isFlame && SAFE_BURN_FORMULA_RE.test(String(dmgFormula || "").trim())
      ? String(dmgFormula).trim()
      : "";
    if (burnFormula) update["flags.warhammer-dbc.burningFormula"] = burnFormula;
    const okPatch = await _commitTargetPatch(token, actor, update, attackMessageId);
    const burnNote = burnFormula ? ` (горение в конце хода: ${esc(burnFormula)} E(Fl) без брони)` : "";
    appliedNote = `<div class="roll-threshold">Состояние: <b>${applied.join(", ")}</b>${burnNote}${!actor.isOwner && okPatch ? " (отправлено ГМу)" : ""}</div>`;
  }
  if (!resisted && kind === "challenge") {
    appliedNote += `<div class="roll-threshold">⚔️ <b>Вызов (Кхорн):</b> до конца следующего Хода цель не может добровольно выходить из рукопашной (кроме уклонения от атаки по площади).</div>`;
  }

  // Особые интерактивные эффекты (Моносеть, Вибро, Деформирование)
  let extraNote = "";
  if (!resisted && kind === "monofilament") {
    const jRoll = await new Roll("1d5").evaluate();
    allRolls.push(jRoll);
    const mono = computeMonofilamentHit(ratingVal, deg);
    extraNote += `<div class="roll-threshold">🕸️ <b>Моносеть (${ratingVal}):</b> 1d5 = <b>${jRoll.total}</b>${jRoll.total <= ratingVal ? " → <b>ПОПАДАНИЕ В СОЧЛЕНЕНИЕ!</b>" : ""} · Урон <b>${mono.damage} R</b>, Pen <b>${mono.pen}</b>, −1 AP во всех частях (против Monofilament). Экстремальный урон / Крит. эффект <b>+${mono.extremeCritBonus}</b>. Освободившаяся цель (получившая урон) получает <b>Crippling (${mono.cripplingRating})</b>. Режется клинком Pen 4+ или Power Field.</div>`;
  }
  if (kind === "vibro") {
    if (actor.type === "vehicle") {
      const opBase = Number(actor.system?.derived?.effectiveOperate ?? actor.system?.operate) || 0;
      const opMod = -(ratingVal * 10);
      const opThr = opBase + opMod;
      const opRoll = await new Roll("1d100").evaluate();
      allRolls.push(opRoll);
      const opRes = evalTest(opRoll.total, opThr);
      const vb = evaluateVibroVehicleBlast(ratingVal, opRes.success, opRes.deg);
      extraNote += `<div class="roll-threshold">〰️ <b>Вибро + Blast по технике — Operate (Surface) (A) ${opMod}:</b> база <b>${opBase}</b> → порог <b>${opThr}</b>, 1d100 = <b>${opRoll.total}</b> → ${opRes.success
        ? `<span class="roll-success">пилот удержал машину (без критов)</span>`
        : `<span class="roll-failure">провал (${opRes.deg} ст.) → <b>${vb.critCount}</b> Крит. Поврежд. (1 за Провал, макс. 6; если техника полностью в шаблоне Blast)</span>`}</div>`;
    } else {
      const sTot = actor.system.characteristics?.s?.total ?? 0;
      const sFatPen = evaluateFatiguePenalty(actor, "s").penalty;
      const sMod = ratingVal > 0 ? -(ratingVal * 10) : testMod;
      const sThr = sTot + sMod + sFatPen;
      const sRoll = await new Roll("1d100").evaluate();
      allRolls.push(sRoll);
      const sRes = evalTest(sRoll.total, sThr, testOpts(actor, "s"));
      const kb = evaluateVibroKnockback(ratingVal, sRes.success, sRes.deg);
      const resisted = kb.prone && hasChaosRule(actor, "ordinator");
      if (kb.prone && !resisted) {
        await _commitTargetPatch(token, actor, { "system.conditions.prone": true }, attackMessageId);
      }
      extraNote += `<div class="roll-threshold">〰️ <b>Вибро — отброс (S${sMod}${sFatPen ? ` ${sFatPen >= 0 ? "+" : "−"}${Math.abs(sFatPen)} уст.` : ""}):</b> порог <b>${sThr}</b>, 1d100 = <b>${sRoll.total}</b> → ${sRes.success
        ? `<span class="roll-success">устоял</span>`
        : `<span class="roll-failure">отброшен на ${kb.knockedBackMeters} м${resisted ? ", Ординатор остался на ногах" : kb.prone ? ` и сбит с ног (Ничком, ${sRes.deg} Провалов ≥ 5)!` : ` (${sRes.deg} Провалов; Ничком только при 5+)`}</span>`}</div>`;
    }
  }
  if (kind === "distortion") {
    const isVeh = actor.type === "vehicle";
    const dRoll = await new Roll("1d100").evaluate();
    allRolls.push(dRoll);
    const dv = dRoll.total;
    const entry = distortionTableResult(dv, { isVehicle: isVeh });
    extraNote += `<div class="roll-threshold">🕳️ <b>Таблица Деформирования (${isVeh ? "техника" : "не-техника"}, 1d100 = ${dv} · ${esc(entry.range)}):</b> <b>${esc(entry.title)}:</b> ${esc(entry.text)}</div>`;
  }

  // Доп. урон (с проверкой Roll.validate + try/catch для защиты от неразбираемых формул вроде "Xd5")
  let dmgNote = "";
  const toxicCustomDmg = (propKey === "toxic" && String(ds.wpRating2 || "").trim() && String(ds.wpRating2).trim() !== "0")
    ? String(ds.wpRating2).trim()
    : "";
  const effDmgFormula = isFlame ? ""
    : (kind === "vibro" && actor.type === "vehicle") ? ""
    : (kind === "distortion" && actor.type === "vehicle") ? String(ratingVal)
    : (!resisted && kind === "grav") ? `1d10 + ${deg}`
    : (!resisted && kind === "bane") ? String(deg)
    : (!resisted && (kind === "vibro" || kind === "distortion")) ? String(ratingVal + deg)
    : (kind === "monofilament" || kind === "challenge") ? ""
    : (toxicCustomDmg || String(dmgFormula || "").trim());
  if (!resisted && effDmgFormula) {
    const canRoll = typeof globalThis.Roll?.validate !== "function" || globalThis.Roll.validate(effDmgFormula);
    if (canRoll) {
      try {
        const dmgRoll = await new Roll(effDmgFormula).evaluate();
        allRolls.push(dmgRoll);
        const dmg = Math.max(0, Number(dmgRoll.total) || 0);
        if (dmg > 0) {
          const extraDmgType = kind === "grav" ? "impact"
            : (kind === "bane" || propKey === "toxic") ? "chemical"
            : (kind === "distortion" || kind === "vibro") ? "blast"
            : "energy";
          const extraSubtype = kind === "grav" ? "Cr" : "";
          const isGravInfantry = kind === "grav";
          const gravLoc = isGravInfantry
            ? (actor.system?.conditions?.prone ? "Торс" : (Math.random() < 0.5 ? "Л. Нога" : "П. Нога"))
            : "Торс";
          const applied = await applyDamageToToken(token, {
            rawDamage: dmg,
            penetration: 0,
            damageType: extraDmgType,
            subtype: extraSubtype,
            hitLocation: gravLoc,
            attackerName: label,
            weaponName: label,
            unsoakable: !isGravInfantry,
            ignoreShield: true,
            ignoreArmor: !isGravInfantry
          }, { attackMessageId });
          dmgNote = isGravInfantry
            ? `<div class="roll-threshold">${rollIcon("burst","#ffb84d")}Доп. урон I(Cr) (в ${esc(gravLoc.toLowerCase())}, поглощается бронёй и T.b): <b>${dmg}</b>${!actor.isOwner && applied ? " (отправлено ГМу)" : ""}</div>`
            : `<div class="roll-threshold">${rollIcon("burst","#ffb84d")}Доп. непоглощаемый урон${kind === "bane" ? " (C, Погибель — минуя иммунитет к ядам)" : (kind === "vibro" || kind === "distortion") ? " (X, взрывной)" : ""}: <b>${dmg}</b>${!actor.isOwner && applied ? " (отправлено ГМу)" : ""}</div>`;
        }
      } catch (err) {
        console.warn(`Warhammer DBC | weapon-prop-effects некорректная формула урона «${effDmgFormula}»:`, err);
        dmgNote = `<div class="roll-threshold">${rollIcon("warn","#ffb84d")}Формула доп. урона «<b>${esc(effDmgFormula)}</b>» требует ручного броска.</div>`;
      }
    } else {
      dmgNote = `<div class="roll-threshold">${rollIcon("warn","#ffb84d")}Формула доп. урона «<b>${esc(effDmgFormula)}</b>» требует ручного броска.</div>`;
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
