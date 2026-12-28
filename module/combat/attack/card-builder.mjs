import { modifier as aet } from "../../constants/necrons/runtime.mjs";
// module/combat/attack/card-builder.mjs
// Этап 4 конвейера атаки: сборка HTML-карточки атаки, флагов и публикация сообщения в чат.

import { MELEE_STANCES, MELEE_TECHNIQUES }              from "../../constants/combat.mjs";
import { _degWord, _buildAmmoModString, applyChatMode } from "../../helpers/utils.mjs";
import { extraHordeHits, buildPropertyChatBlock, buildTargetEffectButtons } from "../weapon-properties.mjs";
import { buildQualityChatBlock }                        from "../../constants/quality.mjs";
import { isSplinter, splinterReminders }                from "../../constants/drukhari-splinter.mjs";
import { testNotes }                                    from "../../helpers/test.mjs";
import { esc }                                          from "../../helpers/html.mjs";
import { hasHomeworld }                                 from "../../constants/homeworlds.mjs";
import { isOverwatchActive, clearOverwatch }            from "../maneuver-opposed.mjs";

function _actorHasTalentName(actor, rx) {
  const items = actor?.items;
  if (!items) return false;
  const arr = Array.isArray(items) ? items : (Array.isArray(items.contents) ? items.contents : [...items]);
  return arr.some(i => i?.type === "talent" && rx.test(String(i.name || "")));
}

function _formatAmmoOnHitEffect(eff) {
  if (!eff || typeof eff !== "object") return "";
  const k = String(eff.kind || "").trim().toLowerCase();
  if (!k) return "";
  switch (k) {
    case "stealth":
      return `Скрытность выстрела: слух ${Number(eff.hearingPenalty) || -20}${eff.invisibleBeam ? ", невидимый луч" : ""}${eff.silentWithSuppressor ? " (бесшумно с глушителем)" : ""}`;
    case "bleeding":
      return `Кровотечение при попадании (${eff.rollFormula || "1d10"} ≤ непогл. урон)`;
    case "knockdown":
      return `Сбивание с ног: тест ${String(eff.testChar || "s").toUpperCase()}${Number(eff.testMod) >= 0 ? `+${Number(eff.testMod) || 0}` : Number(eff.testMod)}`;
    case "scrapcode":
      return `Скрапкод (импланты Механикум): тест I${Number(eff.testMod) >= 0 ? `+${Number(eff.testMod) || 0}` : Number(eff.testMod)}, обрыв Ноосферы/Вокса (${eff.cutoffNoosphereVoxDuration || "1d5"} р.)`;
    case "soul_burn":
    case "warp_mental_debuff":
      return `Анти-варп эффект: ${Number(eff.mentalAndWarpPenalty) || -30} к ментальным и варп-тестам до след. Хода`;
    case "witchbane":
      return `Ведьмобой: снимает ${Number(eff.dispelPowers) || 1} пси-силу, ${Number(eff.currentPrMod) || -1} тPR (${eff.durationFormula || "1d10"} р.), Warp Instability`;
    case "nullbolt":
      return `Нуль-болт: тест W${Number(eff.testMod) || -10}, ${Number(eff.currentPrMod) || -2} тPR (${eff.durationFormula || "1d3"} р.), Warp Instability`;
    case "purgatus":
      return `Пургатус: штраф W (${Number(eff.penaltyPerSustained) || -5}/поддерж. силу) и Феномены +${Number(eff.phenomenaBonusPerSustained) || 5}/силу`;
    case "anti_heal":
      return `Блок исцеления на ${Number(eff.blocksHealingRounds) || 2} р.`;
    case "anti_daemon_toxin":
      return "Анти-демонический токсин (игнор Daemonic и Stuff of Nightmares)";
    case "mindscourge_toxin":
      return `Токсин против псайкеров: Избегание ${Number(eff.psykerEvadeBase) || -10} (${Number(eff.psykerEvadePerBasePR) || -5}/бPR)`;
    case "daemon_instability_reroll":
      return "Переброс успеха Warp Instability демона";
    case "warp_disruptor":
      return "Разрушитель Варпа: игнор варп-щитов и Daemonic, тест Warp Instability";
    case "warp_eater":
      return `Пожиратель Варпа: +(${eff.bonusDmgFormula || "Cor.b+Daemonic"}) урона, развеивание и ${Number(eff.currentPrMod) || -1} тPR`;
    case "cryo_shatter":
      return `Крио-осколки: тест T+${Number(eff.testMod) || 10} или ${eff.damageFormula || "1d5"} непогл. R, −1 AP (${eff.armorApDuration || "1d5"} р.)`;
    case "fear":
      return `Страх (${Number(eff.rating) || 1}${eff.multiHitRating ? `, при ${eff.multiHitThreshold || 3}+ попад. — Страх (${eff.multiHitRating})` : ""})`;
    case "marker":
      return "Маркер: подсвечивает цель в темноте";
    case "spasm":
      return `Спазм: тест T+${Number(eff.testMod) || 20} или Повален + Оглушён (${Number(eff.durationRounds) || 1} р.)`;
    case "phase_pierce":
      return "Фазовое пробивание (игнор щитов и первого укрытия/техники)";
    case "secondary_hit":
      return `Вторичное попадание (${eff.hitLocation || "Сочленение / Шея"}): ${eff.damageFormula || "1d5"} ${eff.damageSubtype || ""}`.trim();
    case "toxic_char_damage":
      return `Токсичный урон по характеристикам (${(eff.stats || []).map(s => String(s).toUpperCase()).join("/")})`;
    case "bonus_vs_corruption":
      return `Доп. эффект по Порче (${eff.formula || "Cor.b"})`;
    default:
      return `Особый эффект боеприпаса (${k})`;
  }
}

export const DEATH_WORLD_SURPRISE_NOTE = "Паранойя Выжившего (Мир смерти): атаки Врасплох не получают бонус +30.";

/**
 * Военная зона («Выживание среди убийц»): при успешной одиночной атаке
 * можно сдвинуть результат определения места попадания на ±A.b.
 */
export function warzoneHitLocShiftNote(actor, { hit = false, rofMode = "", isMelee = false, hitsCount = 0, isSwift = false, isLightning = false } = {}) {
  if (!hit || hitsCount !== 1 || !hasHomeworld(actor, "warzone")) return "";
  const isSingleShot = rofMode === "single" || rofMode === "throw";
  const isSingleMelee = Boolean(isMelee) && !isSwift && !isLightning;
  if (!isSingleShot && !isSingleMelee) return "";
  const ag = actor?.system?.characteristics?.ag;
  const agB = Math.max(0, Number(ag?.bonus ?? Math.floor((Number(ag?.total) || 0) / 10)) || 0);
  return `🎯 Выживание среди убийц (Военная зона): можно сдвинуть результат места попадания на ±${agB}`;
}

/**
 * Мир смерти («Паранойя Выжившего»): памятка на карточке атаки, если цель — из Мира смерти.
 */
export function deathWorldSurpriseCardNote(targets = [], flagged = false) {
  if (flagged) return DEATH_WORLD_SURPRISE_NOTE;
  const list = Array.isArray(targets) ? targets : [...(targets ?? [])];
  const hasDeath = list.some(t => hasHomeworld(t?.actor ?? t?.object?.actor ?? t, "death"));
  return hasDeath ? DEATH_WORLD_SURPRISE_NOTE : "";
}

/**
 * Формирует HTML-карточку атаки, выставляет флаг перезарядки при необходимости,
 * сохраняет контекст атаки/целей во флагах и публикует ChatMessage.
 */
export async function publishAttackCard(actor, item, profile, hitResult, dmgResult, { charKey, threshold, rofMode, aimTarget, opts = {}, attackTargets = null }) {
  const sys = item.system || profile.sys;
  const {
    isThrown, isGrenade, isMelee, isPsyker,
    profile: P, effDmgType, dmgSubtypeTag, modFx,
    loadedAmmo, ammoSys, ammoDmgType, ammoSpecial,
    offNote, feralOldWaysNote, tfx, wProps, wp,
    effMagMax, effRofSemi, effRofFull, hasMag,
    shortRange, pointBlank, band, maximalOn
  } = profile;

  const {
    roll, twinRoll, advantageRoll, avoidedByAgility, rv, rollMode, test, helplessAuto, hit, twinBoth, deg,
    locRoll, hitLocLabel, targetIsVehicle, locForHit, hitsCount, rofLabel,
    ammoSpent, ammoWarning
  } = hitResult;

  const {
    forceBonus, pen, meltaDoubled = false, basePenetration = pen,
    dtLabel, addSb, sbEff, taintedAdd, bftbgBonus,
    damageRolls, allRolls, sprayJammed, talentBonusRolls
  } = dmgResult;

  const attackerTokenUuid = (actor.token ?? actor.getActiveTokens?.()[0]?.document)?.uuid || "";

  // Эффекты, открывающиеся по Порче владельца (стр. 220, Чёрная Булава):
  // печатаем только те, что уже доступны при текущей Cor, — остальные молчат.
  const corVal   = Number(actor.system?.corruption?.value ?? 0);
  const corNotes = (sys.corEffects || [])
    .filter(e => corVal >= (Number(e.cor) || 0))
    .map(e => `<div class="roll-wprop-note">Порча ${esc(e.cor)}+: ${esc(e.text)}</div>`)
    .join("");

  const hitLines = damageRolls.map((d, i) => {
    const loc    = locForHit(i);
    const extStr = d.hasExtreme ? `
      <div class="roll-extreme-block">
        <b>Экстремальный урон</b> · d5: ${d.extremeLevel}
        ${d.critEffect ? `<div class="roll-crit-effect">${d.critEffect}</div>` : ""}
      </div>` : "";
    const bonusStr = (d.bonusNote
      ? `<span class="roll-bonus-dice">+${d.bonusNote} ${d.executionerShot ? "Кредо Палачей" : "Меткое"}</span>` : "")
      + (d.nightMaskBonus ? `<span class="roll-bonus-dice">+${d.nightMaskBonus} Маска Ночи</span>` : "");
    const hitTalentRolls = Array.isArray(d.talentBonusRolls) ? d.talentBonusRolls : talentBonusRolls;
    const talentBonusStr = hitTalentRolls.length
      ? `<span class="roll-bonus-dice">${hitTalentRolls.map(r => `${esc(r.formula)}: +${r.total}`).join(", ")}</span>` : "";
    const dosSwapStr = d.dosSwapGain > 0
      ? `<span class="roll-bonus-dice" data-tooltip="Правило стр. 34: можно заменить 1 куб урона на Успехи (${deg}) → итого ${d.total + d.dosSwapGain}">замена на СУ: ${d.total + d.dosSwapGain}</span>` : "";
    const deflLine = d.deflagrateNote ? `
      <div class="roll-wprop-note">Выгорание (${wp.deflagrateRating}): все в ${wp.deflagrateRating} м от цели, КРОМЕ неё, получают
        <b>${d.deflagrateNote}</b> X(Fr), Pen 0 (как от Взрыва). Если у цели в этой части тела AP &lt; 2 — она сама получает ${wp.deflagrateRating} непоглощаемого E.
        <button class="wh-apply-dmg-btn wh-deflagrate-btn" type="button" data-damage="${d.deflagrateNote}" data-penetration="0"
          data-damage-type="blast" data-subtype="Fr" data-blast="1" data-deflagrate="1" data-hit-location="Торс"
          data-weapon-name="${esc(item.name)} (Выгорание)"
          data-attacker="${esc(actor.name)}" data-attacker-token="${esc(attackerTokenUuid)}">Выгорание ${d.deflagrateNote} → окружающим</button>
      </div>` : "";
    const arcLine = d.arcNote ? `
      <div class="roll-wprop-note">⚡ Дуга (${wp.arcRating}+, сработок: ${d.arcTriggers}): ближайшая цель в 5 м получает
        <b>${d.arcNote}</b> E(El), Pen 0 (${esc(d.arcFormulaUsed)}).
        <button class="wh-apply-dmg-btn wh-deflagrate-btn" type="button" data-damage="${d.arcNote}" data-penetration="0"
          data-damage-type="energy" data-subtype="El" data-hit-location="Торс"
          data-weapon-name="${esc(item.name)} (Дуга)"
          data-attacker="${esc(actor.name)}" data-attacker-token="${esc(attackerTokenUuid)}">Дуга ${d.arcNote} → ближайшему</button>
      </div>` : "";
    const msStr = d.msPenalty
      ? `<span class="roll-hit-pen">−${d.msPenalty} мульти-удар</span>` : "";
    return `<div class="roll-hit-line">
      <span class="roll-hit-idx">Попадание ${i + 1}</span>
      <span class="roll-hit-dmg">${d.total}</span>
      <span class="roll-hit-loc">${loc}</span>
      ${bonusStr || talentBonusStr || dosSwapStr || msStr ? `<span class="roll-hit-extra">${bonusStr}${talentBonusStr}${dosSwapStr}${msStr}</span>` : ""}
    </div>${extStr}${deflLine}${arcLine}`;
  }).join("");

  let suppressionHtml = "";
  if (rofMode === "suppression") {
    // Тест Подавления срабатывает ВСЕГДА, даже при промахе (стр. 35): −10 для полуавто, −20 для авто.
    const supPen = effRofFull > 0 ? "−20" : "−10";
    const supCap = effRofFull || effRofSemi || 1;
    suppressionHtml = `<div class="roll-suppression">
      Подавление: все в секторе 45° проходят тест Подавления (${supPen})
      ${hit ? `<br>ГМ распределяет <b>${hitsCount}</b> попадан${hitsCount === 1 ? "ие" : hitsCount < 5 ? "ия" : "ий"} в торс по случайным целям в секторе (нечётные Успехи, макс. RoF ${supCap})` : ""}
    </div>`;
  }
  const sprayJamHtml = sprayJammed
    ? `<div class="roll-allout-note">⚠️ Спрей-клин (на 1-м кубе урона выпало 9${wp.reliabilityScore <= -1 ? "/8" : ""}): после этого залпа оружие заклинило (нужен Расклин)!</div>`
    : "";

  const allOutNote = opts.isAllOut
    ? `<div class="roll-allout-note">Полная атака — до начала следующего Хода нельзя совершать Физические Избегания (Уклонение и Парирование).</div>`
    : (rofMode === "careful"
      ? `<div class="roll-allout-note">Осторожная атака — до начала следующего Хода все Физические Избегания атакующего +10.</div>`
      : "");

  const techOpts      = opts.techniqueOpts || {};
  const fallbackTech  = (!techOpts.techniqueLabel && (opts.isLightning || opts.isSwift))
    ? MELEE_TECHNIQUES[opts.isLightning ? "lightning" : "swift"]
    : null;
  const techLbl       = techOpts.techniqueLabel || fallbackTech?.label || "";
  const techChatNote  = techOpts.chatNote || fallbackTech?.chatNote || "";
  const techniqueHtml = techLbl ? `
    <div class="roll-technique-block">
      Приём: <b>${techLbl}</b>
      ${techOpts.stanceLabel ? ` | Стойка: <b>${techOpts.stanceLabel}</b>` : ""}
      ${techChatNote ? `<div class="roll-technique-note">${techChatNote}</div>` : ""}
    </div>` : "";

  const aimingNote = opts.aimingLabel
    ? `<div class="roll-aiming-note">${opts.aimingLabel}</div>` : "";

  const silencedAmmo = !isMelee && Boolean(profile.silenced || ammoSys?.silenced);
  const ammoOnHitEff = (!isMelee && (profile.onHitEffect || ammoSys?.onHitEffect)) || null;
  const ammoOnHitText = _formatAmmoOnHitEffect(ammoOnHitEff);

  let ammoInfoHtml = "";
  if (!isMelee && !isThrown) {
    const modStr = loadedAmmo ? _buildAmmoModString(ammoSys) : "";
    const magCur = sys.magazineCur ?? "?";
    const magMax = effMagMax ?? sys.magazineMax ?? "?";
    ammoInfoHtml = `
      <div class="roll-ammo-block${!loadedAmmo ? " roll-ammo-none" : ""}">
        Боеприпасы: <b>${loadedAmmo ? esc(loadedAmmo.name) : "стандартные"}</b>
        ${modStr ? `<span class="roll-ammo-mods">(${esc(modStr)})</span>` : ""}
        ${hasMag ? `| Магазин: <b>${magCur}/${magMax}</b>` : ""}
        ${ammoSpent > 0 ? `<span class="roll-ammo-spent">(израсходовано: ${ammoSpent})</span>` : ""}
        ${silencedAmmo ? `<div class="roll-ammo-special">🔇 Бесшумный боеприпас (−20 к обнаружению выстрела на слух)</div>` : ""}
        ${ammoOnHitText ? `<div class="roll-ammo-special">⚡ Эффект при попадании: ${esc(ammoOnHitText)}</div>` : ""}
        ${ammoSpecial ? `<div class="roll-ammo-special">${esc(ammoSpecial)}</div>` : ""}
        ${(opts.ammoCondLabels || []).length
          ? `<div class="roll-ammo-cond">Учтено: ${opts.ammoCondLabels.map(esc).join("; ")}</div>` : ""}
      </div>
      ${ammoWarning}`;
  } else if (silencedAmmo || ammoOnHitText) {
    ammoInfoHtml = `
      <div class="roll-ammo-block">
        ${silencedAmmo ? `<div class="roll-ammo-special">🔇 Бесшумный боеприпас (−20 к обнаружению выстрела на слух)</div>` : ""}
        ${ammoOnHitText ? `<div class="roll-ammo-special">⚡ Эффект при попадании: ${esc(ammoOnHitText)}</div>` : ""}
      </div>`;
  }

  // Модификаторы Избеганий цели: приём, Агрессивная стойка атакующего (−10 к
  // Избеганиям от его рукопашных атак, стр. 38), Критический Успех атаки (−30, стр. 34),
  // Широкая очередь (−20 только к Уклонению, стр. 35), Рассеивание в упор/на короткой (−20 к Избеганиям, стр. 170),
  // модификации оружия и боеприпасы (targetEvadeMod), а также post-hit DoS-масштабирование Sure Shot / Grenade Cooking.
  const togglesList    = Array.isArray(opts.talentToggles) ? opts.talentToggles : [];
  const dosActual      = Math.max(1, Number(deg) || 1);
  const tfxNotesList   = Array.isArray(tfx?.notes) ? [...tfx.notes] : [];
  let postHitEvadeDelta = 0;
  if (hit && !isMelee && togglesList.includes("Sure Shot")) {
    const preIdx = tfxNotesList.findIndex(n => /Sure Shot/i.test(String(n || "")));
    if (preIdx >= 0 || _actorHasTalentName(actor, /Sure\s+Shot|Верн[а-яё]*\s+Выстрел/i)) {
      const targetMod = -10 * dosActual;
      postHitEvadeDelta += preIdx >= 0 ? (targetMod - (-10)) : targetMod;
      const updatedLabel = `Sure Shot: цель ${targetMod} к Избеганиям (−10×${dosActual} СУ)`;
      if (preIdx >= 0) tfxNotesList[preIdx] = updatedLabel;
      else tfxNotesList.push(updatedLabel);
    }
  }
  if (hit && !isMelee && togglesList.includes("Grenade Cooking")) {
    const preIdx = tfxNotesList.findIndex(n => /Grenade Cooking/i.test(String(n || "")));
    if (preIdx >= 0 || _actorHasTalentName(actor, /Grenade\s+Cooking|Выдержк[а-яё]*\s+Гранат/i)) {
      const targetMod = -5 * dosActual;
      postHitEvadeDelta += preIdx >= 0 ? (targetMod - (-10)) : targetMod;
      const updatedLabel = `Grenade Cooking: Уклонения цели ${targetMod} (−5×${dosActual} СУ)`;
      if (preIdx >= 0) tfxNotesList[preIdx] = updatedLabel;
      else tfxNotesList.push(updatedLabel);
    }
  }

  const atkStanceMod   = isMelee ? (MELEE_STANCES[actor.system.meleeStance || "standard"]?.targetEvadeMod ?? 0) : 0;
  // Чарующее Присутствие (Слаанеш, Книга Хаоса): все враги −10 на Избегания против атак демона.
  const alluringMod    = (((actor.type === "daemon" || actor.type === "demonPrince") && actor.system.allegiance === "slaanesh")
    || actor.items?.some(i => i.type === "trait" && /Alluring Presence|Чарующее Присутствие/i.test(i.name))) ? -10 : 0;
  const critOnlyMod    = test.critSuccess ? -30 : 0;
  const wideBurstMod   = (rofMode === "wideSemi" || rofMode === "wideFull") ? -20 : 0;
  const scatterEvMod   = (!isMelee && wp.scatter && (shortRange || pointBlank)) ? -20 : 0;
  const itemEvadeMod   = (Number(profile.targetEvadeMod ?? ((Number(modFx?.targetEvadeMod) || 0) + (isMelee ? 0 : (Number(ammoSys?.targetEvadeMod) || 0)))) || 0) + postHitEvadeDelta;
  const targetDodgeMod = (techOpts.targetDodgeMod ?? 0) <= -900 ? -999 : (techOpts.targetDodgeMod ?? 0) + atkStanceMod + alluringMod + critOnlyMod + wideBurstMod + scatterEvMod + itemEvadeMod + (profile.xenosDodgeMod || 0);
  const targetParryMod = (techOpts.targetParryMod ?? 0) <= -900 ? -999 : (techOpts.targetParryMod ?? 0) + atkStanceMod + alluringMod + critOnlyMod + scatterEvMod + itemEvadeMod;

  // Избегание не встречное (стр. 33): Успех отменяет по одному попаданию за Успех;
  // от Cheap Shot каждое попадание стоит 2 Успеха (стр. 166); Cage Firing умножает стоимость (evadeCostMult).
  const evadeHits      = Math.max(1, hitsCount || 1);
  const evadeCostMult  = Math.max(1, Number(tfx?.evadeCostMult) || ((!isMelee && togglesList.includes("Cage Firing") && _actorHasTalentName(actor, /Cage\s+Firing|Огнев[а-яё]*\s+Клет/i)) ? 2 : 1));
  const evadeCost      = Math.max(wp.cheapShot ? 2 : 1, Number(profile.condEvadeCost) || 1) * evadeCostMult;
  const cannotDodge = targetDodgeMod <= -900;
  // Стрелковые атаки нельзя парировать; Гибкое оружие (Flexible) парируется только Силовым Мечом Арлекинов (проверяется в _performParry).
  const cannotParry = !isMelee || targetParryMod <= -900;
  const flexibleParryOnly = isMelee && wp.flexible && !cannotParry;
  const atkSizeVal  = Number(actor.system?.sizeTotal ?? actor.system?.size) || 0;
  const isUnarmedAttack = Boolean(
    opts.unarmedAttack
    || sys.unarmed
    || sys.weaponClass === "unarmed"
    || sys.weaponType === "unarmed"
  );
  const unarmedWarriorFlag = Boolean(tfx?.unarmedWarrior);

  const defenseButtons = hit ? `
    <div class="roll-defense-section">
      <div class="roll-section-head">Защита цели <span class="roll-head-hint">— выберите токен защищающегося</span></div>
      <div class="roll-defense-btns">
        ${cannotDodge
          ? `<button class="wh-dodge-btn wh-dodge-disabled" disabled>
               Уклонение (невозможно)
             </button>`
          : `<button class="wh-dodge-btn" type="button" data-extra-mod="${targetDodgeMod}" data-hits="${evadeHits}" data-cost="${evadeCost}">
               Уклонение${targetDodgeMod !== 0 ? ` (${targetDodgeMod >= 0 ? "+" : ""}${targetDodgeMod})` : ""}
             </button>`
        }
        ${cannotParry
          ? `<button class="wh-parry-btn wh-dodge-disabled" disabled>
               Парирование (невозможно${!isMelee ? " — выстрел" : ""})
             </button>`
          : `<button class="wh-parry-btn" type="button" data-extra-mod="${targetParryMod}" data-hits="${evadeHits}" data-cost="${evadeCost}"
               data-attacker-size="${atkSizeVal}" data-power-field="${wp.powerField ? 1 : 0}" data-power-field-chance="${profile.powerFieldChance || 75}" data-unarmed-attack="${isUnarmedAttack ? 1 : 0}"
               data-unarmed-warrior="${unarmedWarriorFlag ? 1 : 0}" data-flexible="${flexibleParryOnly ? 1 : 0}">
               Парирование${flexibleParryOnly ? " (Гибкое)" : ""}${targetParryMod !== 0 ? ` (${targetParryMod >= 0 ? "+" : ""}${targetParryMod})` : ""}
             </button>`
        }
        ${targetIsVehicle
          ? (cannotDodge
              ? `<button class="wh-swerve-btn wh-dodge-disabled" disabled>Вираж (невозможно)</button>`
              : `<button class="wh-swerve-btn" type="button" data-extra-mod="${targetDodgeMod}" data-hits="${evadeHits}" data-cost="${evadeCost}"
                   data-tooltip="Техника: Operate − Размер×10">Вираж${targetDodgeMod !== 0 ? ` (${targetDodgeMod >= 0 ? "+" : ""}${targetDodgeMod})` : ""}</button>`)
          : ""}
      </div>
      ${techOpts.chatNote && (targetDodgeMod !== 0 || targetParryMod !== 0 || cannotDodge)
        ? `<div class="roll-defense-note">${techOpts.chatNote}</div>` : ""}
    </div>` : "";

  // Цели атаки запоминаются в карточке: Применить/Уклонение работают и без
  // повторного выбора токена. Токен атакующего — для стороны брони техники.
  const targetDocs        = (attackTargets ?? [...(game.user?.targets ?? [])]).map(t => t.document).filter(Boolean);
  const targetLine        = targetDocs.length
    ? `<div class="roll-target-line"><i class="fa-solid fa-crosshairs"></i> Цель: ${targetDocs.map(t => `<b>${esc(t.name)}</b>`).join(", ")}</div>` : "";
  const warzoneNote = warzoneHitLocShiftNote(actor, {
    hit, rofMode, isMelee, hitsCount,
    isSwift: !!opts.isSwift, isLightning: !!opts.isLightning
  });
  const deathWorldNote = deathWorldSurpriseCardNote(targetDocs, !!opts.targetDeathWorld);

  // Подвид урона из боеприпаса (damageSubtype), модификации/пси-баффа, профиля или строки («1d10 I(Cr)»):
  // влияет на броню при применении (Cr — без Мягкой и ½ шлема, El — без Проводящей, Fl — огонь, Fr — флак ×2; стр. 42).
  const ammoSubDirect = !isMelee ? (ammoSys?.damageSubtype || "") : "";
  const ammoSubTag    = !isMelee ? (((String(ammoDmgType || "")).match(/\((Cr|Fr|El|Fl|Ls|Tx|Ac)\)/i) || [])[1] || "") : "";
  const dmgSubtype    = Object.prototype.hasOwnProperty.call(profile, "effDmgSubtype")
    ? (profile.effDmgSubtype || "")
    : (ammoSubDirect || ammoSubTag || (modFx?.damageSubtype || "") || (P?.damageSubtype || sys.damageSubtype || "") || dmgSubtypeTag || "");

  const extraCritBonus      = Number(profile.extraCritBonus ?? ((Number(modFx?.critBonus) || 0) + (isMelee ? 0 : (Number(ammoSys?.critBonus) || 0)))) || 0;
  const totalCritBonus      = (Number(tfx?.critBonus) || 0) + extraCritBonus;
  const shieldRatingPenalty = Number(profile.shieldRatingPenalty ?? ((Number(modFx?.shieldRatingPenalty) || 0) + (isMelee ? 0 : (Number(ammoSys?.shieldRatingPenalty) || 0)))) || 0;
  const noDamage            = Boolean(dmgResult.noDamage || profile.noDamage || (!isMelee && ammoSys?.noDamage));

  const modAmmoChips = [];
  if (itemEvadeMod !== 0) {
    modAmmoChips.push(`Избегание цели ${itemEvadeMod > 0 ? "+" : ""}${itemEvadeMod}`);
  }
  if (shieldRatingPenalty !== 0) {
    modAmmoChips.push(`Щиты цели −${Math.abs(shieldRatingPenalty)} к рейтингу`);
  }
  if (extraCritBonus !== 0) {
    modAmmoChips.push(`Крит. урон ${extraCritBonus > 0 ? "+" : ""}${extraCritBonus}`);
  }
  if (noDamage) {
    modAmmoChips.push("Без урона (только эффекты свойств)");
  }
  const modAmmoChipsHtml = modAmmoChips.length
    ? `<div class="roll-wprop-note">${modAmmoChips.map(esc).join(" · ")}</div>`
    : "";
  const meleeCondHtml = ((isMelee || isThrown) && (opts.ammoCondLabels || []).length)
    ? `<div class="roll-wprop-note">Учтено: ${opts.ammoCondLabels.map(esc).join("; ")}</div>`
    : "";

  // Доп. попадания по Орде (стр. 54): Blast(X) +X, Flame +1, Power Field +1,
  // Spray +Rng/5 (▼). Применяются, только если цель урона — Орда.
  const hordeHits = extraHordeHits(wProps, wp, sys);

  // Wave 4A: рейтинги Corrosive (X), Crippling (X) и Piercing для кнопки применения урона.
  const corrosiveEntry  = wProps.find(p => p.key === "corrosive");
  const corrosiveRaw    = (Number(wp.corrosiveRating) || 0) > 0
    ? String(wp.corrosiveRating)
    : (wp.corrosiveFormula || String(corrosiveEntry?.ratingText || corrosiveEntry?.rating || "").trim());
  const corrosiveActive = Boolean(wp.corrosive || corrosiveEntry) && corrosiveRaw !== "" && corrosiveRaw !== "0";
  const cripplingRating = Math.max(0, Number(wp.cripplingRating) || Number(wProps.find(p => p.key === "crippling")?.rating) || 0);
  const piercingRating  = (wp.piercing || wProps.some(p => p.key === "piercing"))
    ? Math.max(1, Number(wp.piercingRating) || Number(wProps.find(p => p.key === "piercing")?.rating) || 1)
    : 0;

  // Кнопка применения урона (только если было попадание и есть урон)
  const applyDmgButtons = (hit && damageRolls.length > 0) ? damageRolls.map((d, i) => {
    const loc = locForHit(i);
    const directive = actor.flags?.["warhammer-dbc"]?.necron?.activeProtocol;
    const stars = wp.gaussRating && directive?.id === "vengeful_stars" && directive.dir === "dir2";
    return `<button class="wh-apply-dmg-btn" type="button"
      data-damage="${d.total}"${d.arena ? ` data-arena-hit="${esc(d.arena.id)}"` : ""}
      data-penetration="${pen}"
      data-damage-type="${esc(ammoDmgType || effDmgType)}"
      data-hit-location="${esc(loc)}"
      data-vehicle-side="${esc(opts.vehicleSide || "")}"
      data-weapon-name="${esc(item.name)}"
      data-attacker="${esc(actor.name)}"
      data-attacker-token="${esc(attackerTokenUuid)}"
      data-felling="${(Number(wp.fellingRating)||0)+aet(actor,'felling')}"
      data-primitive="${wp.primitive ? 1 : 0}"
      data-ignore-shield="${wp.ignoreShield ? 1 : 0}"
      data-ignore-incorporeal="${(tfx?.ignoreIncorporeal || (!isMelee && ammoSys?.ignoreIncorporeal)) ? 1 : 0}"
      data-ignore-cover="${profile.ignoreCover ? 1 : 0}"
      data-ignore-daemonic="${profile.ignoreDaemonic ? 1 : 0}"
      data-ignore-natural-armour="${profile.ignoreNaturalArmour ? 1 : 0}"
      data-ignore-stuff-of-nightmares="${profile.ignoreStuffOfNightmares ? 1 : 0}"
      data-reduce-daemonic="${Math.max(0, Number(profile.reduceDaemonic) || 0)}"
      data-ignore-target-tb="${profile.ignoreTargetTb ? 1 : 0}"
      data-ignore-melta-immunity="${profile.ignoreMeltaImmunity ? 1 : 0}"
      data-shield-overload-bonus="${Math.max(0, Number(profile.shieldOverloadBonus) || 0)}"
      data-ignore-hand-shield="${wp.ignoreHandShield ? 1 : 0}"
      data-warp-soak="${wp.warpSoak && !aet(actor,'warpOff') ? 1 : 0}"
      data-lance="${wp.lance ? 1 : 0}"
      data-power-field="${wp.powerField ? 1 : 0}"
      data-melta="${wp.meltaShort ? 1 : 0}"
      data-melta-doubled="${meltaDoubled ? 1 : 0}"
      data-base-penetration="${basePenetration}"
      data-called-shot="${aimTarget?.value ? 1 : 0}"
      data-sanctified="${wp.sanctified ? 1 : 0}"
      data-force="${forceBonus > 0 && !aet(actor,'warpOff') ? 1 : 0}"
      data-extreme="${d.hasExtreme ? 1 : 0}"
      data-extreme-level="${d.extremeLevel || 0}"
      data-ignore-deflector="${(wp.sanctified || forceBonus > 0 || wp.warpSoak) ? 1 : 0}"
      data-point-blank="${(isMelee || pointBlank) ? 1 : 0}"
      data-devastating="${wp.devastatingRating || 0}"
      data-horde-hits="${hordeHits}"
      data-melee-size="${isMelee ? (Number(actor.system?.sizeTotal ?? actor.system?.size) || 0) : -99}"
      data-ignore-dome="${techOpts.ignoreDome ? 1 : 0}"
      data-cover="${isMelee ? 0 : (Number(opts.cover) || 0)}"
      data-blast="${wProps.some(p => p.key === "blast") ? 1 : 0}"
      data-helpless="${helplessAuto ? 1 : 0}"
      data-crit-bonus="${totalCritBonus}"
      data-shield-rating-penalty="${(shieldRatingPenalty||0)+(aet(actor,'pierce')?20:0)}"
      data-stun-only="${techOpts.stunOnly ? 1 : 0}"
      data-change-rating="${wp.changeRating || 0}"
      data-bane-rating="${wp.baneRating || 0}"
      data-distortion="${wp.distortionRating || 0}"
      data-haywire="${Number(wProps.find(p=>p.key==="haywire")?.rating)||0}"
      data-gauss="${wp.gaussRating ? wp.gaussRating+Number(!!stars)+aet(actor,'gauss') : 0}" data-stars="${stars ? 1 : 0}"
      data-anti-armour="${wp.antiArmourRating || 0}"
      data-dice-count="${d.diceCount || 0}" data-max-die="${d.maxDie || 0}" data-attack-successes="${Number(deg) || 0}"
      data-weapon-class="${esc(item.system?.weaponClass || "")}" data-spray="${wp.spray?1:0}"
      data-gauss-heavy="${actor.type === "vehicle" || /heavy|тяж/i.test(item.system?.class || item.system?.weaponClass || "") || Number(String(item.system?.rarity ?? item.system?.availability).replace(/\D/g,"")) >= 4 ? 1 : 0}"
      data-hyperphase="${wp.hyperphase ? 1 : 0}" data-transdimensional="${wp.transdimensional ? 1 : 0}"
      data-phase-mod="${wp.phaseMod || wp.gaussRating && /фазов[а-яё]+ модулятор/i.test(item.system?.special || "") ? 1 : 0}"
      data-hyper-master="${wp.hyperphase && actor.items?.some?.(i => /гиперфазное рассечение/i.test(i.name)) ? 1 : 0}"
      data-void-sever="${wp.voidSever ? 1 : 0}" data-synaptic="${wp.synapticRating || 0}" data-entropic="${wp.entropicRating || 0}"
      data-enmitic="${wp.enmiticRating || 0}" data-noctilith="${wp.noctilithRating || 0}"
      data-solar-flare="${wp.solarFlareRating || 0}" data-quantum-lock="${["single","semi"].includes(rofMode) ? wp.quantumLockRating || 0 : 0}"
      data-noctilith="${wp.noctilithRating || 0}"
      data-weapon-props="${esc(wProps.map(p => p.key).join(","))}"
      data-tainted="${wp.taintedCorB ? 1 : 0}"
      data-is-daemon="${(actor.type === "daemon" || actor.type === "demonPrince") ? 1 : 0}"
      data-is-psy="${(actor.system?.isPsyker || wp.forcePR || wp.warpSoak || wp.witchsEdge || Boolean(opts.isPsy) || Boolean(profile.isPsy)) ? 1 : 0}"
      data-template="${(wp.spray || wProps.some(p => p.key === "blast")) ? 1 : 0}"
      data-half-target-tb="${tfx?.halfTargetTb ? 1 : 0}"
      data-triple-net="${tfx?.tripleNetDamage ? 1 : 0}"
      data-soak-with-wp="${tfx?.soakWithWp ? 1 : 0}"
      data-ignore-organic-tb="${tfx?.ignoreOrganicTb ? 1 : 0}"
      data-ignore-armor="${tfx?.ignoreArmor ? 1 : 0}"
      data-bypass-melta-pen="${Number(tfx?.bypassMeltaPen) || 0}"
      data-unarmed-attack="${isUnarmedAttack ? 1 : 0}"
      data-attack-visible="${opts.attackVisible === false || opts.unseen ? 0 : 1}"
      data-is-melee="${isMelee ? 1 : 0}"
      data-night-mask-applied="${d.nightMaskApplied ? 1 : 0}"
      data-pain-on-hit="${profile.painOnHit || 0}"
      data-pain-living="${profile.painOnLiving || 0}"
      data-pain-bonus="${profile.painBonus || 0}"
      data-natural-roll="${Number(rv) || 0}"
      data-is-splinter="${isSplinter(sys) ? 1 : 0}"
      data-toxic-rating="${Number(wProps.find(p => p.key === "toxic")?.rating) || 0}"${corrosiveActive ? `\n      data-corrosive-rating="${esc(corrosiveRaw)}"` : ""}${cripplingRating > 0 ? `\n      data-crippling-rating="${cripplingRating}"` : ""}${piercingRating > 0 ? `\n      data-piercing-rating="${piercingRating}"` : ""}
      data-subtype="${esc(dmgSubtype)}">
      ${techOpts.stunOnly ? `Оглушение ${i + 1}: <b>${d.total}</b> → ${loc}` : `Применить урон ${i + 1}: <b>${d.total}</b> → ${loc}`}
    </button>`;
  }).join("") : "";

  const applyDmgSection = applyDmgButtons ? `
    <div class="roll-apply-dmg-section">
      <div class="roll-section-head">Применить к цели <span class="roll-head-hint">— ${targetDocs.length ? "цель запомнена" : "выберите токен"}</span></div>
      ${applyDmgButtons}
      ${damageRolls.length > 1 ? `<button class="wh-apply-all-btn" type="button" data-tooltip="Все непробитые защитой попадания по очереди — к цели атаки">Применить всё (${damageRolls.length})</button>` : ""}
      <button class="wh-auto-resolve-btn" type="button" data-tooltip="1 клик: цель автоматически выбирает лучшую защиту (если есть Реакции), бросает её и получает оставшийся урон со щитами и бронёй">⚡ Авто-резолв</button>
    </div>` : "";

  const hitCountNote  = hitsCount > 1 ? ` (${hitsCount} попадани${hitsCount < 5 ? "я" : "й"})` : "";
  const meleeBaseLbl  = ({ melee: "Стандартная", careful: "Осторожная", charge: "Натиск", allout: "Полная", fullatk: "Полная", free: "Свободная" })[rofMode] || "Рукопашная";
  const meleeSuffix   = opts.isLightning ? " · Молниеносная" : (opts.isSwift ? " · Быстрая" : "");
  const modeLine      = isMelee ? `${meleeBaseLbl}${meleeSuffix}` : (rofMode === "throw" ? "Бросок" : rofLabel);
  const grenadeFumble = (isGrenade && !isMelee && test.critFail)
    ? `<div class="roll-allout-note">Критический Промах гранатой: она падает под ноги броску и взрывается!</div>` : "";
  const outcomeHtml   = (hit
    ? `<span class="roll-success">Попадание — ${deg} ${_degWord(deg)}${hitCountNote}</span>`
    : `<span class="roll-failure">Промах — ${deg} ${_degWord(deg)}</span>`)
    + (advantageRoll ? `<div class="roll-threshold">Представление Клинков · Преимущество. Выбран ${roll.total}, второй бросок ${advantageRoll.total}.</div>` : "")
    + (avoidedByAgility ? `<div class="roll-threshold">Сверхловкость · попаданий меньше на ${avoidedByAgility}.</div>` : "")
    + (twinRoll ? `<div class="roll-threshold" style="font-size:0.85em;">Спаренное: броски ${roll.total} и ${twinRoll.total}${twinBoth ? " — оба успешны, +1 попадание" : ""}</div>` : "")
    + testNotes(test)
    + (helplessAuto ? `<div class="roll-threshold" style="font-size:0.85em;">Цель Беспомощна: попадание автоматическое, урон ×2 до Поглощения.</div>` : "");
  const aimNote = aimTarget?.value
    ? `<div class="roll-aim-note">Прицел: <b>${esc(aimTarget.label.replace(/\s*\(.*\)/, ""))}</b></div>`
    : "";
  const sbNote = addSb
    ? `, S.b +${sbEff}${wp.mightySB ? " (Могучее ×2)" : wp.containedSB ? " (Сдержанное)" : ""}`
    : "";
  const talentFormulaMeta = damageRolls.length > 1 && talentBonusRolls.length
    ? `, ${talentBonusRolls.map(r => `+${esc(r.formula)}/попад.`).join(", ")}`
    : (talentBonusRolls.length ? `, ${talentBonusRolls.map(r => `${esc(r.formula)} +${r.total}`).join(", ")}` : "");
  const taintedNote = (taintedAdd ? `, Порча +${taintedAdd}` : "")
    + (bftbgBonus ? `, Кровь Богу Крови +${bftbgBonus}` : "")
    + talentFormulaMeta;
  const damageSection = damageRolls.length > 0 ? `
    <div class="roll-damage-section">
      <div class="roll-section-head">Урон</div>
      <div class="roll-damage-meta">${esc(dtLabel)}${dmgSubtype ? ` (${esc(dmgSubtype)})` : ""} · Пробитие ${pen}${sbNote}${taintedNote}</div>
      ${hitLines}
    </div>` : "";

  // Блок особых свойств и кнопки эффектов на цель
  const wPropsBlock      = buildPropertyChatBlock(wProps);
  const targetEffectBtns = buildTargetEffectButtons(wProps, { hit, netDamageKnown: false });

  // Выжигание Души: для Психосилового и Колдовского Лезвия (Witch's Edge) в руках псайкера при попадании.
  const soulBurnBtn = (hit && (wp.forcePR || wp.witchsEdge) && isPsyker) ? `
    <div class="roll-wprop-effects">
      <button class="wh-soulburn-btn" type="button" data-attacker-id="${esc(actor.id)}" data-attacker-uuid="${esc(actor.uuid || "")}">
        Выжигание Души (выберите токен цели)
      </button>
    </div>` : "";

  // Пост-бросковые спец-уведомления (Клэйв 5+ СУ в сочленение, Солнечный Пистолет, Выстрел Насквозь, Резонирующее, Карабин, Квад).
  const specialPostNotes = [];
  if (hit && deg >= 5 && aimTarget?.value === "joint" && /^(?:Клэйв|Клейв|Klaive)(?![а-яёa-z0-9_])/i.test(String(item.name || "")) && !/Полуклэйв|Полуклейв|Demiklaive/i.test(String(item.name || ""))) {
    specialPostNotes.push(`⚔️ Клэйв (${deg} СУ в сочленение): можно совершить бесплатную дополнительную атаку поверх лимита в то же сочленение БЕЗ штрафа за сочленение!`);
  }
  if (hit && /Солнечный Пистолет/i.test(String(item.name || ""))) {
    const evenDeg = Math.min(10, Math.floor(deg / 2));
    if (evenDeg > 0) specialPostNotes.push(`☀️ Солнечный Пистолет (${deg} СУ): активен Proven (${evenDeg}) и +${evenDeg} Dmg/Pen за чётные успехи.`);
  }
  if (hit && wp.throughShot) {
    specialPostNotes.push(`➡️ Выстрел Насквозь: пробивает цель и летит дальше по прямой, если AP цели < ${pen * 2} (Pen×2).`);
  }
  if (hit && wp.resonant) {
    specialPostNotes.push(profile.resonanceDouble
      ? `🔊 Резонирующее + Камера Гармонического Резонанса: накладывает +2 Резонанса за попадание (макс. Размер+2).`
      : `🔊 Резонирующее: накладывает +1 Резонанс (макс. Размер+2); каждое очко Резонанса умножает кубы урона Резонирующего оружия.`);
  }
  if (hit && (Number(profile.shockingPenPerMono) || 0) < 0 && wp.monofilamentRating > 0) {
    const shPen = Number(profile.shockingPenPerMono) * wp.monofilamentRating;
    specialPostNotes.push(`⚡ Болевой Резонатор: штраф на тест Shocking цели ${shPen} (−5 за уровень Monofilament ${wp.monofilamentRating}).`);
  }
  if (hit && profile.avgDamage) {
    specialPostNotes.push(`⚖️ Перераспределитель Кинетики: использованы средние значения кубов урона.`);
  }
  if ((Number(profile.powerFieldChance) || 0) >= 100) {
    specialPostNotes.push(`⚡ Штормовое Поле: 100% уничтожение не-силового оружия при парировании; при Крит. Провале — удар оружием в свою руку без S.b.`);
  }
  if (!isMelee && wp.carbine) {
    specialPostNotes.push(`🔫 Карабин: уклонения в тесном бою/рукопашной дают цели +10 вместо +20.`);
  }
  if (!isMelee && wp.quad) {
    specialPostNotes.push(`💥 Квад: 2 раздельных атаки, ×4 расход боеприпасов (при заклинивании снижается до Спаренного).`);
  }
  for (const cn of (tfx?.cardNotes || [])) {
    if (cn && !specialPostNotes.includes(cn)) specialPostNotes.push(cn);
  }

  // Перезарядка: пометить, что оружие требует подзарядки (Recharge или Максимальный режим)
  let rechargeNote = "";
  if ((wp.recharge || maximalOn) && !isMelee) {
    await item.update({ "system.needsRecharge": true });
    rechargeNote = `<div class="roll-allout-note">Перезарядка: следующий ход — подзарядка (стрелять можно раз в 2 хода).</div>`;
  }
  const maximalNote = maximalOn
    ? `<div class="roll-allout-note">Максимальный режим: +1d10 урона, +2 Проб., Взрыв(2), ×2 расход, Перезарядка.</div>`
    : "";

  // Просмотр кубов (#7) — стандартные «коробочки» Foundry, разворачиваемые кликом
  const renderedDice = (await Promise.all(allRolls.map(r => r.render()))).join("");
  const diceDetails = `
    <details class="roll-dice-details">
      <summary>Показать кубы</summary>
      ${renderedDice}
    </details>`;

  const messageData = applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `
      <div class="wh-roll-result">
        ${techniqueHtml}
        ${aimingNote}
        ${ammoInfoHtml}
        <div class="roll-header">${esc(item.name)}</div>
        ${opts.attackNote
          ? `<details class="roll-collapsible roll-note-collapsible">
               <summary class="roll-section-head"><span class="roll-sum-title">Хват и приёмы</span></summary>
               <div class="roll-threshold" style="font-size:0.82em;">${opts.attackNote}</div>
             </details>`
          : ""}
        ${wPropsBlock}
        ${buildQualityChatBlock(item)}
        ${isSplinter(sys) ? splinterReminders() : ""}
        <div class="roll-statline">
          <span class="roll-stat"><label>Порог</label><b>${threshold}</b></span>
          <span class="roll-stat"><label>Режим</label><b>${modeLine}</b></span>
          <span class="roll-stat"><label>Бросок</label><b>${rv}</b></span>
        </div>
        <div class="roll-outcome">${outcomeHtml}</div>
        ${targetLine}
        ${hit && hitsCount > 0
          ? `<div class="roll-location">Место попадания: <b>${hitLocLabel}</b>${(!aimTarget?.value && !wp.spray && !wProps.some(p => p.key === "blast") && rofMode !== "suppression") ? ` (${locRoll})` : ""}</div>`
          : ""}
        ${warzoneNote ? `<div class="roll-wprop-note">${esc(warzoneNote)}</div>` : ""}
        ${aimNote}
        ${damageSection}
        ${modAmmoChipsHtml}
        ${meleeCondHtml}
        ${maximalNote}
        ${offNote ? `<div class="roll-wprop-note">${esc(offNote)}</div>` : ""}
        ${feralOldWaysNote ? `<div class="roll-wprop-note">${esc(feralOldWaysNote)}</div>` : ""}
        ${deathWorldNote ? `<div class="roll-wprop-note">${esc(deathWorldNote)}</div>` : ""}
        ${tfxNotesList.length ? `<div class="roll-wprop-note">Таланты и оружие: ${tfxNotesList.map(esc).join(" · ")}</div>` : ""}
        ${specialPostNotes.map(n => `<div class="roll-wprop-note">${esc(n)}</div>`).join("")}
        ${corNotes}
        ${band ? `<div class="roll-wprop-note">Дистанция: ${esc(band.label)}${band.dice ? ` (+${band.dice}d10 урона)` : ""}${band.dmg ? ` (+${band.dmg} урона)` : ""}${band.pen ? ` (+${band.pen} Проб.)` : ""}</div>` : ""}
        ${wp.devastatingRating ? `<div class="roll-wprop-note">Опустошительное (${wp.devastatingRating}): по Орде +${wp.devastatingRating} урона в Магнитуду</div>` : ""}
        ${wp.wreckerRating ? `<div class="roll-wprop-note">Крушитель (${wp.wreckerRating}): +${wp.wreckerRating}d10 по земле/камню/рокриту/стеклу, AP таких укрытий вдвое меньше</div>` : ""}
        ${wp.ordnance ? `<div class="roll-wprop-note">Артиллерия: все прочие атаки стрелка до начала его следующего Хода получают ${wp.otherAttacksMod}</div>` : ""}
        ${suppressionHtml}
        ${sprayJamHtml}
        ${grenadeFumble}
        ${allOutNote}
        ${rechargeNote}
        ${diceDetails}
        ${defenseButtons}
        ${applyDmgSection}
        ${soulBurnBtn}
        ${targetEffectBtns}
      </div>`,
    rolls: allRolls,
    sound: CONFIG.sounds.dice
  }, rollMode);

  // Сохраняем контекст атаки, чтобы переброс/+10 за Очко Судьбы могли
  // повторить именно эту атаку целиком (с местом попадания, уроном, защитой).
  const { forcedRoll, ...storedOpts } = opts;
  const _findProp = (k) => (wProps || []).find(p => String(p?.key || "").toLowerCase() === k) || null;
  const _blastR = Math.max(Number(_findProp("blast")?.rating) || 0, maximalOn ? 2 : 0);
  const _barrageR = Number(_findProp("barrage")?.rating) || (_findProp("barrage") ? 4 : 0);
  const _smokeR = Number(_findProp("smoke")?.rating) || 0;
  const _haywireR = Number(_findProp("haywire")?.rating) || 0;
  const _isFlame = Boolean(_findProp("flame") || /flamer|огнем[её]т/iu.test(String(item.name || "")));
  const _isSpray = Boolean(wp.spray || _findProp("spray"));
  let templateSpec = null;
  if (_isSpray) {
    const len = Number(P?.range || sys.range) || 30;
    templateSpec = {
      kind: _isFlame ? "flame" : "spray", shapeType: "cone",
      lengthMeters: len, angleDeg: 30, radiusMeters: len,
      label: `${item.name} (${_isFlame ? "Огнемёт" : "Спрей"} ${len} м)`,
      color: _isFlame ? "#ff521b" : "#ff9d3b", allowDodge: true, dodgeMod: 0, flame: _isFlame, blastRating: 0
    };
  } else if (Math.max(_blastR, _barrageR, _smokeR, _haywireR) > 0) {
    const r = Math.max(_blastR, _barrageR, _smokeR, _haywireR);
    const kind = _blastR > 0 ? (_isFlame ? "flame" : "blast") : (_barrageR > 0 ? "barrage" : (_smokeR > 0 ? "smoke" : "haywire"));
    templateSpec = {
      kind, shapeType: "circle", radiusMeters: r, lengthMeters: 0, angleDeg: 0,
      label: `${item.name} (Взрыв ${r} м)`,
      color: kind === "flame" ? "#ff521b" : (kind === "smoke" ? "#8fa3b0" : (kind === "haywire" ? "#4fd1ff" : "#ff6b2b")),
      allowDodge: true, dodgeMod: 0, flame: _isFlame, blastRating: r
    };
  }

  messageData.flags = foundry.utils.mergeObject(messageData.flags || {}, {
    "warhammer-dbc": {
      attack: {
        actorId: actor.id, actorUuid: actor.uuid || "", tokenUuid: attackerTokenUuid,
        ...(damageRolls.some(d => d.arena) ? { arenaRolls:damageRolls.map(d => d.arena || null) } : {}),
        itemId: item.id, charKey, deferSuperagility: hitResult.deferSuperagility, melee: isMelee, hit: Boolean(hit && hitsCount > 0),
        threshold, rofMode, aimTarget: aimTarget ?? null, opts: storedOpts
      },
      targets: targetDocs.map(t => t.uuid),
      ...(templateSpec ? { templateSpec } : {})
    }
  });

  await ChatMessage.create(messageData);

  try {
    const vfxTargets = targetDocs.slice(0, 6);
    for (const td of vfxTargets) {
      globalThis.Hooks?.callAll?.("warhammer-dbc.combatVfx", {
        kind: "attack",
        attackerTokenUuid,
        attackerId: actor.id,
        attackerUuid: actor.uuid || "",
        targetTokenUuid: td?.uuid || "",
        targetActor: td?.actor || null,
        weapon: item,
        weaponName: item.name,
        damageType: effDmgType,
        subtype: dmgSubtype,
        props: wProps,
        isMelee
      });
    }
  } catch { /* non-blocking VFX hook */ }

  if (!isMelee && isOverwatchActive(actor)) {
    await clearOverwatch(actor);
  }
}
