// module/combat/damage/apply-character-post.mjs
// Вспомогательные этапы применения урона персонажу: Теневое Поле, аблативные моды,
// болевые модификации Друкхари, подавление регенерации, карточка урона в чат и авто-отметка павших.

import { DAMAGE_TYPES } from "../../constants/items.mjs";
import { applyCriticalEffects, isLethalCritEffect } from "../crit-fx.mjs";
import { acidBloodSplashSpec, warpSplitSpawnSpec } from "../../constants/combat-traits-mechanics.mjs";
import { rollIcon } from "../../constants/roll-icons.mjs";
import { chatMode, applyChatMode, actorItemsArray, getSystemSetting } from "../../helpers/utils.mjs";
import { esc } from "../../helpers/html.mjs";
import { isHelmetOffEffective } from "../../constants/power-armour-history.mjs";
import { isHandShield, shieldCoversLocation } from "../hand-shield.mjs";

function _actorHasRegeneration(actor) {
  if ((Number(actor?.system?.haemActive?.regen) || 0) > 0) return true;
  if ((Number(actor?.system?.implantRegen) || 0) > 0) return true;
  const types = new Set(["trait", "ability", "mutation"]);
  for (const it of actorItemsArray(actor)) {
    if (!types.has(it.type)) continue;
    const nm = String(it.name || "");
    if (/Wraithbone/i.test(nm)) continue;
    const slug = String(it.system?.mechSlug || it.system?.slug || it.flags?.["warhammer-dbc"]?.mechSlug || "").toLowerCase();
    if (slug === "regeneration" || /^(?:Regeneration|Регенерация)(?![а-яёa-z0-9_])/i.test(nm)) return true;
  }
  return false;
}

/**
 * Структурированная проверка подавления Регенерации без парсинга HTML имён акторов/оружия.
 * @returns {"fire"|"acid"|"warp"|null}
 */
export function resolveRegenSuppressionReason({
  damageType = "",
  subtype = "",
  weaponProps = null,
  netDamage = 0,
  warpSoak = false,
  melta = false
} = {}) {
  if (!(Number(netDamage) > 0)) return null;
  const sub = String(subtype || "").trim().toLowerCase();
  const dt  = String(damageType || "").trim().toLowerCase();
  const propsHas = (key) => {
    if (!weaponProps) return false;
    if (Array.isArray(weaponProps)) return weaponProps.some(p => (typeof p === "string" ? p : p?.key) === key);
    if (weaponProps instanceof Set) return weaponProps.has(key);
    return Boolean(weaponProps[key]);
  };
  if (sub === "fl" || dt === "fire" || dt === "flame" || melta || propsHas("flame") || propsHas("melta")) {
    return "fire";
  }
  if (sub === "ac" || dt === "acid" || dt === "corrosive" || propsHas("acid") || propsHas("corrosive")) {
    return "acid";
  }
  if (warpSoak || dt === "warp" || sub === "warp" || propsHas("warpSoak") || propsHas("warpWeapon")) {
    return "warp";
  }
  return null;
}

/**
 * Теневое Поле Друкхари (SHADOW_FIELD: 30 AP + 40 аблатива, 100% перехват, −E, ½X, Best ≤40).
 */
export async function applyShadowFieldInterception(actor, effDamageData, {
  damageType, weaponName, unsoakable, preRedirectNotes
}) {
  let effDamageForCalc = effDamageData;
  const sf = actor.system?.shadowField;
  if (!sf?.active || unsoakable) return { blockedResult: null, effDamageForCalc };

  const dt = String(damageType || "").toLowerCase();
  const subLower = String(effDamageData.subtype || effDamageData.damageSubtype || "").toLowerCase();
  const natRoll = Number(effDamageData.naturalRoll ?? effDamageData.attackRoll ?? 0);
  const {gaussRating,solarFlareRating,hyperphase,transdimensional,phaseMod} = effDamageData;
  const special = phaseMod || gaussRating || hyperphase || transdimensional || solarFlareRating;
  if (!special && sf.quality === "best" && natRoll > 0 && natRoll <= 40) {
    await ChatMessage.create(applyChatMode({
      speaker: { alias: "Система" },
      content: `<div class="wh-roll-result"><div class="roll-header">${rollIcon("shield", "#9d7eff")}Теневое Поле (Best.Q) → ${esc(actor.name)}</div>
        <div class="roll-outcome"><span class="roll-success">Атака (бросок ${natRoll} ≤ 40) полностью поглощена и рассеяна во тьме.</span></div></div>`
    }, chatMode()));
    try { globalThis.Hooks?.callAll?.("warhammer-dbc.combatVfx", { kind: "shield", actorId: actor.id, actorUuid: actor.uuid || "", shieldKind: "warp", blocked: true }); } catch { /* ignore */ }
    return { blockedResult: { netDamage: 0, blocked: true, shadowField: true }, effDamageForCalc };
  }
  if (!special && dt === "energy" && (sf.quality !== "poor" || subLower === "ls")) {
    await ChatMessage.create(applyChatMode({
      speaker: { alias: "Система" },
      content: `<div class="wh-roll-result"><div class="roll-header">${rollIcon("shield", "#9d7eff")}Теневое Поле → ${esc(actor.name)}</div>
        <div class="roll-outcome"><span class="roll-success">Энергетическая атака (${esc(weaponName || "E")}) полностью рассеяна во тьме.</span></div></div>`
    }, chatMode()));
    return { blockedResult: { netDamage: 0, blocked: true, shadowField: true }, effDamageForCalc };
  }
  let sfRaw = Math.max(0, Number(effDamageForCalc.rawDamage) || 0);
  let sfPen = Math.max(0, Number(effDamageForCalc.penetration) || 0);
  if (!special && dt === "explosive" && sf.quality !== "poor") {
    sfRaw = Math.floor(sfRaw / 2);
    sfPen = Math.floor(sfPen / 2);
    effDamageForCalc = { ...effDamageForCalc, rawDamage: sfRaw, penetration: sfPen };
    preRedirectNotes.push(`Теневое Поле: урон и пробитие X уменьшены вдвое (${sfRaw} / Pen ${sfPen})`);
  }
  if (sf.quality !== "poor" && sf.ablativeCur > 0 && sfRaw > 0) {
    const sfEffAp = Math.max(0, sf.ap - sfPen);
    const hit = Math.max(0, sfRaw - sfEffAp);
    const sfOverflow = gaussRating && !phaseMod && !hyperphase && !transdimensional ? Math.ceil(hit/2) : hit;
    const sfAbsorbed = Math.min(sf.ablativeCur, sfOverflow + 10*(Number(solarFlareRating)||0));
    const nextAbl = Math.max(0, sf.ablativeCur - sfAbsorbed);
    const sfSpill = Math.max(0, sfOverflow - sf.ablativeCur);
    const sfItem = actorItemsArray(actor).find(i => (i.id ?? i._id) === sf.itemId);
    if (sfItem) {
      if (typeof sfItem.setFlag === "function") await sfItem.setFlag("warhammer-dbc", "shadowFieldAblative", nextAbl);
      else if (typeof sfItem.update === "function") await sfItem.update({ "flags.warhammer-dbc.shadowFieldAblative": nextAbl });
      else { sfItem.flags ??= {}; sfItem.flags["warhammer-dbc"] ??= {}; sfItem.flags["warhammer-dbc"].shadowFieldAblative = nextAbl; }
    }
    if (sfSpill <= 0) {
      await ChatMessage.create(applyChatMode({
        speaker: { alias: "Система" },
        content: `<div class="wh-roll-result"><div class="roll-header">${rollIcon("shield", "#9d7eff")}Теневое Поле → ${esc(actor.name)}</div>
          <div class="roll-damage-meta">Урон ${sfRaw} − AP поля ${sfEffAp} (30 − Pen ${sfPen}) = ${sfOverflow} · аблатив поля: <b>${sf.ablativeCur} → ${nextAbl}/${sf.ablativeMax}</b></div>
          <div class="roll-outcome"><span class="roll-success">Попадание полностью остановлено Теневым Полем.${nextAbl === 0 ? " <b>Запас исчерпан — требуется ремонт (8 ч, Tech-Use −30).</b>" : ""}</span></div></div>`
      }, chatMode()));
      return { blockedResult: { netDamage: 0, blocked: true, shadowField: true, shadowFieldAblative: nextAbl }, effDamageForCalc };
    }
    effDamageForCalc = { ...effDamageForCalc, rawDamage: sfSpill, penetration: 0 };
    preRedirectNotes.push(`Теневое Поле пробито (аблатив ${sf.ablativeCur} → 0/${sf.ablativeMax}, остаток урона ${sfSpill})`);
  } else if (sf.quality !== "poor" && sf.ablativeCur <= 0) {
    preRedirectNotes.push("Теневое Поле: аблативный запас 0/40 (действуют только тьма, −E и ½X)");
  }
  return { blockedResult: null, effDamageForCalc };
}

/**
 * Аблативная модификация брони/щита (+5 AP, −1 за каждое попадание по прикрытой зоне; приоритет щиту).
 */
export async function degradeAblativeArmorMod(actor, {
  armorKey, rawDamage, ignoreArmor, ignoreHandShield, warpSoak, unsoakable, isJointPre, isEyePre, armorNotes
}) {
  if (unsoakable || ignoreArmor || warpSoak || isJointPre || isEyePre || !(rawDamage > 0)) return null;
  const itemsList = actorItemsArray(actor);
  const isAblMod = (m) => m?.type === "armorMod"
    && !(m.system?.activatable && !m.system?.active)
    && Boolean(m.system?.effects?.ablativeAp || /^Аблативная(?![а-яё])|^Ablative\b/i.test(String(m.name || "")));
  const remForAbl = (m) => {
    const deg = Math.max(0, Number(
      typeof m.getFlag === "function" ? m.getFlag("warhammer-dbc", "ablativeDegraded") : m.flags?.["warhammer-dbc"]?.ablativeDegraded
    ) || 0);
    const base = Number(m.system?.effects?.apAll) > 0 ? Number(m.system?.effects?.apAll) : 5;
    return { deg, base, rem: Math.max(0, base - deg) };
  };
  let ablTargetMod = null;
  let ablHostName = "";
  // 1) Приоритет — экипированный ручной щит, прикрывающий локацию (если щит не проигнорирован).
  if (!ignoreHandShield) {
    for (const w of itemsList) {
      if (!isHandShield(w) || !w.system?.equipped || !shieldCoversLocation(actor, w, armorKey)) continue;
      const wId = w.id ?? w._id;
      const m = itemsList.find(it => isAblMod(it) && it.system?.installedOn === wId && remForAbl(it).rem > 0);
      if (m) { ablTargetMod = m; ablHostName = w.name || "щит"; break; }
    }
  }
  // 2) Иначе — надетая броня, прикрывающая эту локацию.
  if (!ablTargetMod) {
    for (const a of itemsList) {
      if (a.type !== "armor" || !a.system?.equipped) continue;
      if (armorKey === "head" && isHelmetOffEffective(a)) continue;
      if (!((Number(a.system?.[armorKey]) || 0) > 0)) continue;
      const aId = a.id ?? a._id;
      const m = itemsList.find(it => isAblMod(it) && it.system?.installedOn === aId && remForAbl(it).rem > 0);
      if (m) { ablTargetMod = m; ablHostName = a.name || "броня"; break; }
    }
  }
  if (!ablTargetMod) return null;

  const { deg, rem } = remForAbl(ablTargetMod);
  const priorCoating = { id: ablTargetMod.id, degraded: deg };
  const nextDeg = deg + 1;
  const nextRem = Math.max(0, rem - 1);
  if (typeof ablTargetMod.setFlag === "function") {
    await ablTargetMod.setFlag("warhammer-dbc", "ablativeDegraded", nextDeg);
  } else if (typeof ablTargetMod.update === "function") {
    await ablTargetMod.update({ "flags.warhammer-dbc.ablativeDegraded": nextDeg });
  } else {
    ablTargetMod.flags ??= {};
    ablTargetMod.flags["warhammer-dbc"] ??= {};
    ablTargetMod.flags["warhammer-dbc"].ablativeDegraded = nextDeg;
  }
  armorNotes.push(`Аблативная (${esc(ablHostName)}): слой повреждён (+${rem} → +${nextRem} AP${nextRem === 0 ? ", модификация утрачена" : ""})`);
  return priorCoating;
}

/**
 * Болевые модификации оружия Друкхари (Болевые Каналы / Похититель Боли / Болевой Проводник) при нанесении непоглощённого урона.
 */
export async function applyDrukhariPainOnHit(actor, attackerActor, { pierced, damageData, armorNotes }) {
  if (!(pierced > 0) || !attackerActor) return;
  const painOnHit = Math.max(0, Number(damageData.painOnHit) || 0);
  const painOnLiving = Math.max(0, Number(damageData.painOnLiving) || 0);
  const painBonus = Math.max(0, Number(damageData.painBonus) || 0);
  const isNonLivingTarget = actor.type === "vehicle" || actor.type === "horde"
    || actor.type === "daemon" || actor.type === "demonPrince"
    || actorItemsArray(actor).some(i => i.type === "trait" && /^(?:Machine|Daemonic|Машина|Демоническ)/i.test(String(i.name || "")));
  let painGain = painOnHit + (isNonLivingTarget ? 0 : painOnLiving);
  let conductorTriggered = false;
  const targetTrackKey = String((actor.isToken && actor.uuid) || actor.id || actor.uuid || actor.name || "");
  let nextConductorTargets = null;
  if (painGain > 0 && painBonus > 0 && targetTrackKey) {
    const recorded = attackerActor.getFlag?.("warhammer-dbc", "painConductorTargets")
      ?? attackerActor.flags?.["warhammer-dbc"]?.painConductorTargets;
    const prevTargets = Array.isArray(recorded) ? [...recorded] : [];
    if (!prevTargets.includes(targetTrackKey)) {
      painGain += painBonus;
      conductorTriggered = true;
      prevTargets.push(targetTrackKey);
      nextConductorTargets = prevTargets;
    }
  }
  const attackerUsesPain = attackerActor.system?.race === "drukhari" || Boolean(attackerActor.system?.painActive);
  if (painGain > 0 && attackerUsesPain) {
    const curPain = Math.max(0, Number(attackerActor.system?.fate?.value) || 0);
    // Тот же предел, что и при подготовке листа. Иначе лишние очки
    // сохраняются в _source и возвращаются при увеличении максимума.
    const limit = Number(attackerActor.system?.fate?.max ?? 99);
    const maxPain = Number.isFinite(limit) ? Math.max(0, limit) : 99;
    const nextPain = Math.min(maxPain, curPain + painGain);
    const atkPatch = { "system.fate.value": nextPain };
    if (nextConductorTargets) atkPatch["flags.warhammer-dbc.painConductorTargets"] = nextConductorTargets;
    if (attackerActor.isOwner !== false && typeof attackerActor.update === "function") {
      await attackerActor.update(atkPatch);
    } else {
      attackerActor.system.fate ??= { value: 0, max: 99 };
      attackerActor.system.fate.value = nextPain;
      if (nextConductorTargets) {
        attackerActor.flags ??= {};
        attackerActor.flags["warhammer-dbc"] ??= {};
        attackerActor.flags["warhammer-dbc"].painConductorTargets = nextConductorTargets;
      }
    }
    armorNotes.push(`Болевые моды: ${esc(attackerActor.name)} получает +${nextPain - curPain} Очк. Боли (${curPain} → ${nextPain})${conductorTriggered ? " [Болевой Проводник]" : ""}`);
  }
}

/**
 * Пост-обработка: расчёт критических эффектов, карточка урона в чат, подавление регенерации и авто-отметка павших.
 */
export async function postCharacterDamageCardAndFinalize({
  actor, system, damageData, attackerActor, attackerName, weaponName,
  damageType, hitLocation, effectiveHitLocation, penetration, primitive,
  felling, ignoreShield, warpSoak, melta, hasDistortion, sub, phys,
  rawDamage, tb, armorAP, effArmorAP, effectivePenetration, totalAbsorption,
  armorNotes, ablativeLine, currentWounds, newWounds, currentCritical, newCritical,
  netDamage, pierced, gotCritical, extremeCritLevel, critEffect, graceSavedFatal,
  mockery, mockeryId, shieldResult, ablUndoSnapshotId, splinterCascadeInfo, w3t
}) {
  const rollMode = chatMode();
  const dtLabel  = DAMAGE_TYPES[damageType] || damageType;

  const propNotes = [];
  if (primitive)   propNotes.push("Примитивное: высокотех. AP ×2 (не более +6)");
  if (felling > 0) propNotes.push(`Разящее ${felling}: −Сверхъест. T`);
  if (ignoreShield && !warpSoak && !hasDistortion) propNotes.push("Силовое поле проигнорировано");
  propNotes.push(...armorNotes);

  const penNum = Math.max(0, Number(penetration) || 0);
  const armorBreakdown = warpSoak
    ? `<div class="dmg-absorption-detail">
        ${rollIcon("warp", "#c98bff")}Варп-Оружие: ${effArmorAP > 0 ? `W.b + AP <b>${effArmorAP}</b> → поглощение <b>${totalAbsorption}</b>` : `игнор брони/T.b — поглощение = W.b <b>${totalAbsorption}</b>`}
        ${propNotes.length ? `<div class="dmg-tb-note">${propNotes.join(" · ")}</div>` : ""}
      </div>`
    : `<div class="dmg-absorption-detail">
        AP брони: <b>${armorAP}</b>
        ${penNum > 0
          ? `− Pen <b>${effectivePenetration}</b>${effectivePenetration !== penNum ? ` (исходный ${penNum})` : ""} = <b>${effArmorAP}</b>`
          : ""}
        + T.b: <b>${tb}</b>
        = Поглощение: <b>${totalAbsorption}</b>
        ${penNum > 0
          ? `<span class="dmg-tb-note">(T.b не игнорируется пробитием)</span>`
          : ""}
        ${propNotes.length ? `<div class="dmg-tb-note">${propNotes.join(" · ")}</div>` : ""}
      </div>`;

  const woundsLine = graceSavedFatal
    ? `Раны сохранены: <b>${currentWounds}</b> (смертельный удар обращён в промах)`
    : ((ablativeLine ? `${ablativeLine}<br>` : "") + (netDamage > 0
      ? `Раны: <b>${currentWounds}</b> → <b>${newWounds}</b>`
      : ablativeLine ? `Настоящие Раны не тронуты` : `Урон поглощён полностью`));

  // Насмешка Над Жизнью (Нургл) и Сус-ан Мембрана (Астартес, Раны не ниже −15; «Сон Героя» расширяет порог до −(10+T.b)).
  // Для Сус-ан сначала даём откатиться условному спасброску крита (напр. T+0) через applyCriticalEffects:
  // кнопка Сус-ан W+30 появляется ТОЛЬКО если спасбросок провален или крит безусловно смертелен.
  const susanLimit = w3t.herosSleep ? Math.max(15, 10 + (system.characteristics?.t?.bonus ?? 0)) : 15;
  const canSusan = Boolean(!graceSavedFatal && ((gotCritical && newCritical <= susanLimit) || extremeCritLevel > 0) && actor.type === "character" && phys.susan);
  const critFx = (!graceSavedFatal && critEffect)
    ? await applyCriticalEffects(actor, critEffect, { noDeath: canSusan || mockery })
    : { html: "", rolls: [], died: false, savedFromDeath: false, pendingDeath: false, sawDeadOp: false, autoApplied: false };

  const textLethal = Boolean(!graceSavedFatal && critEffect && isLethalCritEffect(critEffect));
  const rawDeadly = graceSavedFatal
    ? false
    : ((critFx.autoApplied && critFx.sawDeadOp)
      ? Boolean(critFx.died || critFx.pendingDeath)
      : Boolean(textLethal && !critFx.savedFromDeath));

  const deadly = rawDeadly;
  const susan = Boolean(deadly && canSusan);
  const graceSaveBlock = graceSavedFatal ? `
    <div class="dmg-critical-block" style="border-color:rgba(229,199,107,0.65);">
      <b>✨ Милость Императора</b> — смертельный удар ушёл в сторону как промах (Раны сохранены: <b>${currentWounds}</b>; защита для этой цели израсходована).
    </div>` : "";

  const critLine = gotCritical ? `
    <div class="dmg-critical-block">
      <b>Критический урон</b> · отрицательные раны: <b>${newCritical}</b>
      ${critEffect ? `<div class="roll-crit-effect">${critEffect}</div>` : ""}
      ${critFx.html}
      ${susan ? `<button type="button" class="wh-susan-btn" data-actor-id="${esc(actor.id)}" data-actor-uuid="${esc(actor.uuid || "")}" data-token-id="${esc(actor.token?.id || "")}">${rollIcon("heart", "#8fd0ff")}Сус-ан Мембрана: тест W+30</button>` : ""}
      ${mockery ? `<button type="button" class="wh-mockery-btn" data-mockery-id="${esc(mockeryId)}" data-actor-id="${esc(actor.id)}" data-actor-uuid="${esc(actor.uuid || "")}" data-token-id="${esc(actor.token?.id || "")}" data-lethal="${deadly ? 1 : 0}">${rollIcon("skull", "#8ec957")}Насмешка Над Жизнью: тест T+10 (остаться на 0 Ран)</button>` : ""}
    </div>` : (extremeCritLevel > 0 && critEffect ? `
    <div class="dmg-critical-block">
      <b>Экстремальный критический эффект</b> · уровень: <b>${extremeCritLevel}</b>
      <div class="roll-crit-effect">${critEffect}</div>
      ${critFx.html}
      ${susan ? `<button type="button" class="wh-susan-btn" data-actor-id="${esc(actor.id)}" data-actor-uuid="${esc(actor.uuid || "")}" data-token-id="${esc(actor.token?.id || "")}">${rollIcon("heart", "#8fd0ff")}Сус-ан Мембрана: тест W+30</button>` : ""}
    </div>` : "");

  const shieldFailNote = (shieldResult && !shieldResult.blocked) ? `
    <div class="roll-threshold" style="color:var(--wh-warn, #f2b84b);">
      Щит не сработал — урон применён
    </div>` : "";

  const whFlags = { damageHandled: true };
  if (ablUndoSnapshotId) {
    whFlags.undoRef = { actorUuid: actor.uuid, snapshotId: ablUndoSnapshotId };
  }

  const cascadeTargetUuid = actor.token?.uuid || actor.getActiveTokens?.()[0]?.document?.uuid || "";
  const splinterCascadeBtn = splinterCascadeInfo ? `
    <div class="roll-apply-dmg-section" style="margin-top:6px;">
      <button type="button" class="wh-wprop-apply-btn"
        data-wp-key="toxic" data-wp-kind="toxic"
        data-wp-label="${esc(`Каскад яда (Toxic ${splinterCascadeInfo.rating})`)}"
        data-wp-test-char="t" data-wp-test-mod="${-splinterCascadeInfo.rating * 10}"
        data-wp-damage="${esc(splinterCascadeInfo.damage)}"
        data-wp-rating="${splinterCascadeInfo.rating}"
        data-wp-target-uuid="${esc(cascadeTargetUuid)}">
        ${rollIcon("skull", "#8ec957")}Каскад яда: тест T${splinterCascadeInfo.rating > 0 ? `−${splinterCascadeInfo.rating * 10}` : "+0"} → ${esc(splinterCascadeInfo.damage)} C
      </button>
    </div>` : "";

  const acidSpec = (damageData.isMelee && pierced > 0) ? acidBloodSplashSpec(actor) : null;
  const acidAttackerUuid = damageData.attackerTokenUuid || attackerActor?.token?.uuid || attackerActor?.uuid || "";
  const acidBloodBtn = acidSpec ? `
    <div class="roll-apply-dmg-section" style="margin-top:6px;">
      <button type="button" class="wh-acid-blood-btn"
        data-rating="${acidSpec.rating}"
        data-attacker-uuid="${esc(acidAttackerUuid)}"
        data-source-name="${esc(actor.name)}">
        ${rollIcon("skull", "#8ec957")}${esc(acidSpec.label)} → атакующему
      </button>
    </div>` : "";

  const finalPierced = graceSavedFatal ? 0 : pierced;
  const isLethalOutcome = Boolean(!graceSavedFatal && ((gotCritical && deadly) || (netDamage > 0 && newWounds <= 0 && actor.system?.minorNpc)));
  const warpSplitSpec = isLethalOutcome ? warpSplitSpawnSpec(actor) : null;
  const warpSplitBlock = warpSplitSpec ? `
    <div class="dmg-critical-block" style="border-color:rgba(195,120,255,0.65);">
      <b>⚡ ${esc(warpSplitSpec.note)}</b>
    </div>` : "";

  const messageData = applyChatMode({
    speaker: { alias: "Система" },
    ...(critFx.rolls.length ? { rolls: critFx.rolls } : {}),
    flags: { "warhammer-dbc": whFlags },
    content: `
      <div class="wh-roll-result">
        <div class="roll-header">Урон → ${esc(actor.name)}</div>
        <div class="roll-damage-meta">
          Источник: <b>${esc(attackerName || "?")}</b>${weaponName ? ` (${esc(weaponName)})` : ""}
          · Место: <b>${esc(effectiveHitLocation)}${effectiveHitLocation !== hitLocation ? ` (из: ${esc(hitLocation)})` : ""}</b> · Тип: <b>${esc(dtLabel)}</b> · Урон: <b>${rawDamage}</b>
        </div>
        ${armorBreakdown}
        ${shieldFailNote}
        <div class="roll-damage-section">
          <div class="roll-section-head">Итог</div>
          ${finalPierced > 0
            ? `<div class="roll-hit-line">
                 <span class="roll-hit-idx">Непоглощённый урон</span>
                 <span class="roll-hit-dmg roll-hit-dmg-bad">${finalPierced}</span>
               </div>`
            : `<div class="roll-outcome"><span class="roll-success">${graceSavedFatal ? "Смертельный удар отклонён Милостью Императора" : `Урон поглощён (${rawDamage} ≤ ${totalAbsorption})`}</span></div>`
          }
          <div class="roll-damage-meta">${woundsLine}</div>
        </div>
        ${splinterCascadeBtn}
        ${acidBloodBtn}
        ${graceSaveBlock}
        ${warpSplitBlock}
        ${critLine}
      </div>`
  }, rollMode);

  await ChatMessage.create(messageData);

  // Структурированное подавление Регенерации (огонь/кислота/варп) — без парсинга HTML имён.
  if (netDamage > 0 && getSystemSetting("enableTurnAutomation", true)) {
    const regenReason = resolveRegenSuppressionReason({
      damageType,
      subtype: sub,
      weaponProps: damageData.weaponProps,
      netDamage,
      warpSoak,
      melta
    });
    if (regenReason && _actorHasRegeneration(actor)) {
      const suppPayload = {
        active: true,
        reason: String(regenReason),
        round: globalThis.game?.combat?.round ?? null,
        ts: Date.now()
      };
      if (typeof actor.setFlag === "function") {
        await actor.setFlag("warhammer-dbc", "regenSuppressed", suppPayload);
      } else {
        actor.flags ??= {};
        actor.flags["warhammer-dbc"] ??= {};
        actor.flags["warhammer-dbc"].regenSuppressed = suppPayload;
      }
    }
  }

  // Авто-отметка павших (рядовые NPC на 0 Ран или реальная смерть от крита;
  // откладывается, если актор ещё должен бросить Sus-an Membrane или Mockery of Life).
  try {
    const deferDeath = Boolean(susan || mockery);
    const died = Boolean(gotCritical && deadly && !deferDeath);
    if (died || (!deferDeath && netDamage > 0 && newWounds <= 0 && actor.system?.minorNpc)) {
      const { maybeMarkDefeated } = await import("../auto-combat.mjs");
      await maybeMarkDefeated(actor, { diedFromCrit: died });
    }
  } catch (e) { console.warn("warhammer-dbc | maybeMarkDefeated:", e); }

  return { netDamage: finalPierced, woundsAfter: newWounds, criticalAfter: newCritical, blocked: false, ...(graceSavedFatal ? { graceSavedFatal: true } : {}) };
}
