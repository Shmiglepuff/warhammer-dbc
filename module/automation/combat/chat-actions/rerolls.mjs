// module/automation/combat/chat-actions/rerolls.mjs
// Таланты бесплатного переброса (Blademaster, Oath of Moment, Knife Fighter, Wrestler,
// Die Hard, Unshakeable Faith, Nerves of Steel, Unshakeable Will) и учёт лимитов.

import {
  MODULE_ID,
  esc,
  formatSigned,
  setFlag,
  unsetFlag,
  getAutoFlag,
  actorItems,
  hasItemBySlugOrPattern,
  evaluateDice,
  postChatCard
} from "../../core/utils.mjs";
import { canEditActor } from "../../core/actor-access.mjs";
import { replaceFlag } from "../../../helpers/utils.mjs";
import {
  evalD100Test,
  degWord,
  failWord,
  unnaturalForChar,
  critFailThreshold,
  isKnifeWeapon,
  isSwordWeapon
} from "../../core/rules-math.mjs";
import { _executeAttackRoll } from "../../../combat/attack.mjs";
import { getModEffects, mergeWeaponPropEntries } from "../../../combat/weapon-mods.mjs";
import { resolveWeaponPropsList, aggregateAuto } from "../../../combat/weapon-properties.mjs";
import { qualityEffects } from "../../../constants/quality.mjs";

const FLAG_REROLLS_USED = "rerollsUsed";

/** Реестр талантов бесплатного переброса. */
export const REROLL_TALENTS = Object.freeze([
  {
    key: "blademaster",
    slug: "blademaster",
    name: "Blademaster",
    label: "Мастер Клинка",
    pattern: /\bBlademaster\b|Мастер Клинка/i,
    kinds: ["melee", "attack"],
    limitScope: "round",
    rerollType: "d100",
    weaponCheck: (w) => !w || isSwordWeapon(w) || isKnifeWeapon(w) || /клин|меч|топор|сабл|нож|blade|sword|axe|knife|dagger/i.test(String(w.name || ""))
  },
  {
    key: "oath-of-moment",
    slug: "oath-of-moment",
    name: "Oath of Moment",
    label: "Клятва Момента",
    pattern: /\bOath of Moment\b|Клятва Момента/i,
    kinds: ["attack", "melee", "ranged"],
    limitScope: "round",
    rerollType: "d100"
  },
  {
    key: "knife-fighter",
    slug: "knife-fighter",
    name: "Knife Fighter",
    label: "Боец на Ножах",
    pattern: /\bKnife Fighter\b|Боец на Ножах/i,
    kinds: ["damage", "melee"],
    limitScope: "round",
    rerollType: "damage",
    weaponCheck: (w) => !w || isKnifeWeapon(w)
  },
  {
    key: "wrestler",
    slug: "wrestler",
    name: "Wrestler",
    label: "Борец",
    pattern: /\bWrestler\b|Борец/i,
    kinds: ["grapple", "melee", "dodge"],
    limitScope: "round",
    rerollType: "d100"
  },
  {
    key: "die-hard",
    slug: "die-hard",
    name: "Die Hard",
    label: "Крепкий Орешек",
    pattern: /\bDie Hard\b|Крепкий Орешек/i,
    kinds: ["bleeding", "shock", "toughness"],
    limitScope: "round",
    rerollType: "bleeding"
  },
  {
    key: "unshakeable-faith",
    slug: "unshakeable-faith",
    name: "Unshakeable Faith",
    label: "Непоколебимая Вера",
    pattern: /\bUnshakeable Faith\b|Непоколебимая Вера/i,
    kinds: ["fear", "shock", "corruption"],
    limitScope: "scene",
    rerollType: "d100"
  },
  {
    key: "nerves-of-steel",
    slug: "nerves-of-steel",
    name: "Nerves of Steel",
    label: "Стальные Нервы",
    pattern: /\bNerves of Steel\b|Стальные Нервы/i,
    kinds: ["pinning", "morale"],
    limitScope: "round",
    rerollType: "d100"
  },
  {
    key: "unshakeable-will",
    slug: "unshakeable-will",
    name: "Unshakeable Will",
    label: "Несокрушимая Воля",
    pattern: /\bUnshakeable Will\b|Несокрушимая Воля/i,
    kinds: ["morale", "fear", "pinning"],
    limitScope: "round",
    rerollType: "d100"
  }
]);

function resolveUsageContext(opts = {}) {
  const combat = globalThis.game?.combat;
  return {
    round: opts.round !== undefined ? opts.round : (combat?.started ? combat.round : null),
    combatId: opts.combatId !== undefined ? opts.combatId : (combat?.started ? (combat.id || null) : null),
    sceneId: opts.sceneId !== undefined ? opts.sceneId : (globalThis.canvas?.scene?.id || null),
    messageId: opts.messageId !== undefined ? opts.messageId : null
  };
}

/** Проверить, доступен ли переброс для указанного таланта в текущем раунде/сцене/сообщении. */
export function isRerollAvailable(actor, talentKey, limitScope = "round", opts = {}) {
  if (!actor || !talentKey) return false;
  const map = getAutoFlag(actor, FLAG_REROLLS_USED);
  const used = map?.[talentKey];
  if (!used) return true;

  const ctx = resolveUsageContext(opts);
  if (limitScope === "scene") {
    if (ctx.sceneId != null && used.sceneId != null) {
      return used.sceneId !== ctx.sceneId;
    }
    if ((ctx.sceneId != null) !== (used.sceneId != null)) return true;
    if (ctx.messageId != null && used.messageId != null) {
      return used.messageId !== ctx.messageId;
    }
    return false;
  }
  if (ctx.round != null && used.round != null) {
    if (ctx.combatId && used.combatId && ctx.combatId !== used.combatId) return true;
    return used.round !== ctx.round;
  }
  if (ctx.round != null && used.round == null) return true;
  if (ctx.round == null && used.round != null) return true;
  if (ctx.round == null && ctx.messageId != null && used.messageId != null) {
    return used.messageId !== ctx.messageId;
  }
  if (ctx.round == null && ctx.messageId != null && used.messageId == null) return true;
  return false;
}

/** Отметить талант переброса как использованный в текущем раунде/сцене/сообщении. */
export async function markRerollUsed(actor, talentKey, opts = {}) {
  if (!actor || !talentKey) return null;
  const ctx = resolveUsageContext(opts);
  const prevMap = getAutoFlag(actor, FLAG_REROLLS_USED);
  const nextMap = (prevMap && typeof prevMap === "object") ? { ...prevMap } : {};
  const prevCount = Number(nextMap[talentKey]?.count) || 0;
  nextMap[talentKey] = {
    round: ctx.round,
    combatId: ctx.combatId,
    sceneId: ctx.sceneId,
    messageId: ctx.messageId,
    count: prevCount + 1,
    ts: Date.now()
  };
  if (canEditActor(actor)) {
    await replaceFlag(actor, MODULE_ID, FLAG_REROLLS_USED, nextMap, { unsetIfEmpty: true });
  }
  return nextMap[talentKey];
}

/** Сбросить трекер использованных перебросов (всех, только раундовых или только сценовых). */
export async function resetRerollUsage(actor, scope = "all") {
  if (!actor || !canEditActor(actor)) return;
  if (scope === "all") {
    await unsetFlag(actor, MODULE_ID, FLAG_REROLLS_USED);
    return;
  }
  const prevMap = getAutoFlag(actor, FLAG_REROLLS_USED);
  if (!prevMap || typeof prevMap !== "object") return;
  const byKey = new Map(REROLL_TALENTS.map(t => [t.key, t.limitScope]));
  const nextMap = {};
  for (const [k, v] of Object.entries(prevMap)) {
    if (byKey.get(k) !== scope) nextMap[k] = v;
  }
  await replaceFlag(actor, MODULE_ID, FLAG_REROLLS_USED, nextMap, { unsetIfEmpty: true });
}

/** Подобрать доступные таланты бесплатного переброса для данного актора и типа карточки. */
export function detectRerollCandidates(actor, cardKind = "any", opts = {}) {
  if (!actor) return [];
  const kind = String(cardKind || "any").toLowerCase();
  const out = [];

  for (const def of REROLL_TALENTS) {
    if (kind !== "any" && !def.kinds.includes(kind)) continue;
    const owned = hasItemBySlugOrPattern(actor, {
      slug: def.slug,
      pattern: def.pattern,
      types: ["talent", "ability"]
    });
    if (!owned) continue;
    if (opts.weapon && typeof def.weaponCheck === "function" && !def.weaponCheck(opts.weapon)) {
      continue;
    }
    const available = isRerollAvailable(actor, def.key, def.limitScope, opts);
    if (!available && !opts.includeUsed) continue;
    out.push({
      key: def.key,
      name: def.name,
      label: def.label,
      limitScope: def.limitScope,
      rerollType: def.rerollType || "d100",
      available
    });
  }

  return out;
}

/**
 * Выполнить реальный переброс по выбранному таланту и записать использование ПОСЛЕ успешного броска.
 * Проверяет права через `canEditActor(actor)` и сохраняет зону попадания + спец. свойства оружия для Knife Fighter.
 */
export async function executeTalentReroll(actor, candidate, opts = {}) {
  if (!actor || !candidate?.key) return { ok: false, reason: "Нет данных для переброса." };
  if (!canEditActor(actor)) {
    const reason = "Нет прав на переброс для этого актора.";
    if (!opts.silent) globalThis.ui?.notifications?.warn?.(`${actor.name || "Персонаж"}: ${reason}`);
    return { ok: false, blocked: true, reason, candidate };
  }

  const cardKind = String(opts.cardKind || "").toLowerCase();
  const talentDef = REROLL_TALENTS.find(t => t.key === candidate.key);
  const limitScope = candidate.limitScope || talentDef?.limitScope || "round";

  if (opts.skipAvailabilityCheck !== true && !isRerollAvailable(actor, candidate.key, limitScope, opts)) {
    const reason = `Переброс «${candidate.label || candidate.name || candidate.key}» уже использован (${limitScope === "scene" ? "1/сцену" : "1/раунд"}).`;
    if (!opts.silent) globalThis.ui?.notifications?.warn?.(`${actor.name || "Персонаж"}: ${reason}`);
    return { ok: false, blocked: true, reason, candidate };
  }

  // ── Вариант A: Переброс Кровотечения (Die Hard) — 1d10 / 1d20 ──
  if (cardKind === "bleeding" || (candidate.key === "die-hard" && opts.isBleeding)) {
    const bleedD20 = Boolean(actor.system?.physio?.bleedD20);
    const dieFormula = bleedD20 ? "1d20" : "1d10";
    const curHaemLvl = Math.max(0, Number(actor.system?.conditions?.haemorrhagingLevel) || 0);
    const hands = actor.system?.bloodyHands;
    const gain = hands ? 2 : 1;
    const threshold = hands ? 8 : 5;
    const haemLvl = hands ? 0 : (opts.alreadyIncremented ? Math.max(0, curHaemLvl - 1) : curHaemLvl);
    const dice = await evaluateDice(dieFormula, { rollFn: opts.rollFn });
    const modifiedRoll = dice.total - haemLvl;
    const survived = modifiedRoll > 0;
    const noHaem = modifiedRoll > threshold;

    let revertedHaemorrhaging = false;
    if (opts.alreadyIncremented && noHaem && curHaemLvl > 0 && !opts.dryRun && typeof actor.update === "function") {
      const nextLvl = Math.max(hands ? 1 : 0, curHaemLvl - gain);
      const patch = { "system.conditions.haemorrhagingLevel": nextLvl };
      if (nextLvl === 0) patch["system.conditions.haemorrhaging"] = false;
      await actor.update(patch);
      revertedHaemorrhaging = true;
    }

    if (!opts.dryRun) await markRerollUsed(actor, candidate.key, opts);

    if (!opts.silent) {
      const outcomeHtml = !survived
        ? `<span class="roll-failure">Смерть от потери крови (${esc(modifiedRoll)} ≤ 0)</span>`
        : (!noHaem
          ? `<span class="roll-failure">+${gain} к Обескровливанию (${esc(modifiedRoll)})</span>`
          : `<span class="roll-success">Без последствий в этот Ход (${esc(modifiedRoll)} > ${threshold})${revertedHaemorrhaging ? " — уровень Обескровливания откачен" : ""}</span>`);
      await postChatCard({
        actor,
        title: `✨ Переброс Кровотечения: ${candidate.label} — ${actor.name || "Персонаж"}`,
        subtitle: `Куб: ${esc(dieFormula)}${haemLvl ? ` − ${esc(haemLvl)} (Обескровливание)` : ""}`,
        lines: [
          `Новый бросок ${esc(dieFormula)}: <b>${esc(dice.total)}</b>${haemLvl ? ` − ${esc(haemLvl)} = <b>${esc(modifiedRoll)}</b>` : ""}`,
          outcomeHtml
        ],
        rolls: [dice.roll],
        cls: "wda-reroll-card"
      });
    }

    return {
      ok: true,
      rollType: dieFormula,
      roll: dice.total,
      modifiedRoll,
      haemLvl,
      survived,
      noHaem,
      revertedHaemorrhaging,
      candidate
    };
  }

  // ── Вариант B: Переброс урона ножом (Knife Fighter) ──
  if (candidate.rerollType === "damage" || candidate.key === "knife-fighter") {
    const weapon = opts.weapon || null;
    const origDs = opts.origDamageDataset || {};
    const rawDmg = String(weapon?.system?.damage || opts.damageFormula || "1d10")
      .replace(/\s+[REIXCРЕИ](?:\([^)]*\))?\s*$/i, "")
      .trim() || "1d10";
    const dice = await evaluateDice(rawDmg, { rollFn: opts.rollFn });
    const wClass = String(weapon?.system?.weaponClass || "melee").toLowerCase();
    const isMelee = !weapon || wClass === "melee" || wClass === "thrown";
    const sbBonus = isMelee
      ? (Number(actor.system?.characteristics?.s?.bonus) || Math.floor((Number(actor.system?.characteristics?.s?.total) || 0) / 10))
      : 0;
    let modDmgBonus = 0;
    let modPenBonus = 0;
    let wp = null;
    if (weapon) {
      try {
        const mfx = getModEffects(actor, weapon);
        modDmgBonus = Number(mfx?.damageMod) || 0;
        modPenBonus = Number(mfx?.penMod) || 0;
        wp = aggregateAuto(resolveWeaponPropsList(mergeWeaponPropEntries(weapon, mfx)));
      } catch {
        if (weapon.id) {
          for (const it of actorItems(actor)) {
            if (it.type === "weaponMod" && it.system?.installedOn === weapon.id) {
              modDmgBonus += Number(it.system?.effects?.damageMod) || 0;
              modPenBonus += Number(it.system?.effects?.penMod) || 0;
            }
          }
        }
      }
    }
    const qualDmgBonus = weapon ? (Number(qualityEffects(weapon)?.auto?.damageMod) || 0) : 0;
    const totalDamage = Math.max(0, dice.total + sbBonus + modDmgBonus + qualDmgBonus);
    const pen = origDs.penetration !== undefined && origDs.penetration !== ""
      ? Math.max(0, Number(origDs.penetration) || 0)
      : Math.max(0, (Number(weapon?.system?.penetration) || 0) + modPenBonus);
    const dmgType = String(origDs.damageType || weapon?.system?.damageType || "rending");
    const hitLoc = String(opts.hitLocation || origDs.hitLocation || "Торс");
    const attackerToken = String(origDs.attackerToken || actor.token?.document?.uuid || actor.token?.uuid || "");
    const felling = origDs.felling ?? wp?.fellingRating ?? 0;
    const powerField = origDs.powerField ?? (wp?.powerField ? 1 : 0);
    const sanctified = origDs.sanctified ?? (wp?.sanctified ? 1 : 0);
    const force = origDs.force ?? 0;
    const primitive = origDs.primitive ?? (wp?.primitive ? 1 : 0);
    const toxic = origDs.toxic ?? wp?.toxicRating ?? 0;
    const distortion = origDs.distortion ?? origDs.distortionRating ?? wp?.distortionRating ?? 0;
    const warpSoak = origDs.warpSoak ?? (wp?.warpSoak ? 1 : 0);
    const subtype = origDs.subtype ?? origDs.damageSubtype ?? "";
    const ignoreShield = origDs.ignoreShield ?? (wp?.ignoreShield ? 1 : 0);
    const ignoreHandShield = origDs.ignoreHandShield ?? (wp?.ignoreHandShield ? 1 : 0);
    const ignoreDome = origDs.ignoreDome ?? 0;
    const ignoreDeflector = origDs.ignoreDeflector ?? ((wp?.sanctified || wp?.warpSoak || Number(force) > 0) ? 1 : 0);
    const lance = origDs.lance ?? (wp?.lance ? 1 : 0);
    const melta = origDs.melta ?? (wp?.meltaShort ? 1 : 0);
    const meltaDoubled = origDs.meltaDoubled ?? 0;
    const basePen = origDs.basePenetration ?? pen;
    const devastating = origDs.devastating ?? wp?.devastatingRating ?? 0;
    const hordeHits = origDs.hordeHits ?? 0;
    const blast = origDs.blast ?? 0;
    const helpless = origDs.helpless ?? 0;
    const pointBlank = origDs.pointBlank ?? (isMelee ? 1 : 0);
    const cover = origDs.cover ?? 0;
    const shieldRatingPenalty = origDs.shieldRatingPenalty ?? 0;
    const stunOnly = origDs.stunOnly ?? 0;
    const changeRating = origDs.changeRating ?? wp?.changeRating ?? 0;
    const baneRating = origDs.baneRating ?? wp?.baneRating ?? 0;
    const critBonus = origDs.critBonus ?? 0;
    const meleeSize = origDs.meleeSize ?? (isMelee ? (Number(actor.system?.sizeTotal ?? actor.system?.size) || 0) : -99);

    if (!opts.dryRun) await markRerollUsed(actor, candidate.key, opts);

    if (!opts.silent) {
      const parts = [`куб <b>${esc(dice.total)}</b>`];
      if (sbBonus) parts.push(`S.b ${esc(formatSigned(sbBonus))}`);
      if (modDmgBonus) parts.push(`моды ${esc(formatSigned(modDmgBonus))}`);
      const applyBtn = `<button class="wh-apply-dmg-btn" type="button"
        data-damage="${esc(totalDamage)}"
        data-penetration="${esc(pen)}"
        data-base-penetration="${esc(basePen)}"
        data-damage-type="${esc(dmgType)}"
        data-hit-location="${esc(hitLoc)}"
        data-weapon-name="${esc(weapon?.name || candidate.label)}"
        data-attacker="${esc(actor.name || "Персонаж")}"
        data-attacker-token="${esc(attackerToken)}"
        data-felling="${esc(felling)}"
        data-power-field="${esc(powerField)}"
        data-sanctified="${esc(sanctified)}"
        data-force="${esc(force)}"
        data-primitive="${esc(primitive)}"
        data-toxic="${esc(toxic)}"
        data-distortion="${esc(distortion)}"
        data-warp-soak="${esc(warpSoak)}"
        data-subtype="${esc(subtype)}"
        data-ignore-shield="${esc(ignoreShield)}"
        data-ignore-hand-shield="${esc(ignoreHandShield)}"
        data-ignore-dome="${esc(ignoreDome)}"
        data-ignore-deflector="${esc(ignoreDeflector)}"
        data-lance="${esc(lance)}"
        data-melta="${esc(melta)}"
        data-melta-doubled="${esc(meltaDoubled)}"
        data-devastating="${esc(devastating)}"
        data-horde-hits="${esc(hordeHits)}"
        data-blast="${esc(blast)}"
        data-helpless="${esc(helpless)}"
        data-point-blank="${esc(pointBlank)}"
        data-cover="${esc(cover)}"
        data-shield-rating-penalty="${esc(shieldRatingPenalty)}"
        data-stun-only="${esc(stunOnly)}"
        data-change-rating="${esc(changeRating)}"
        data-bane-rating="${esc(baneRating)}"
        data-crit-bonus="${esc(critBonus)}"
        data-melee-size="${esc(meleeSize)}">Применить урон: <b>${esc(totalDamage)}</b> (Pen ${esc(pen)}) → ${esc(hitLoc)}</button>`;
      await postChatCard({
        actor,
        title: `✨ Переброс урона: ${candidate.label} — ${actor.name || "Персонаж"}`,
        subtitle: weapon?.name ? `Оружие: ${esc(weapon.name)}` : "",
        lines: [
          `Формула: <b>${esc(rawDmg)}</b> (${parts.join(" · ")}) → Итого урон: <b>${esc(totalDamage)}</b>`,
          `<div class="roll-apply-dmg-section">${applyBtn}</div>`
        ],
        rolls: [dice.roll],
        cls: "wda-reroll-card"
      });
    }
    return {
      ok: true,
      rollType: "damage",
      formula: rawDmg,
      roll: dice.total,
      sbBonus,
      modDmgBonus,
      totalDamage,
      pen,
      hitLocation: hitLoc,
      candidate
    };
  }

  // ── Вариант C: Стандартный тест 1d100 (и полноценный переброс атаки через конвейер) ──
  const charKey = String(opts.charKey || "ws").toLowerCase();
  const threshold = Number(opts.threshold ?? actor.system?.characteristics?.[charKey]?.total ?? 0) || 0;

  const dice = await evaluateDice("1d100", { rollFn: opts.rollFn });
  const test = evalD100Test(dice.total, threshold, {
    unnatural: unnaturalForChar(actor, charKey),
    critFailAt: critFailThreshold(actor, charKey)
  });

  if (!opts.rollFn && opts.weapon && ["melee", "ranged", "attack"].includes(cardKind)
    && typeof _executeAttackRoll === "function" && typeof globalThis.Roll === "function") {
    const rofMode = opts.rofMode || (cardKind === "melee" ? "melee" : "single");
    await _executeAttackRoll(actor, opts.weapon, charKey, threshold, rofMode, opts.aimTarget ?? null, {
      ...(opts.attackOpts || {}),
      forcedRoll: dice.total,
      skipAmmo: true,
      skipAP: true,
      attackNote: `Переброс (${candidate.label || candidate.name})`
    });
    // Помечаем переброс использованным ТОЛЬКО после успешного завершения _executeAttackRoll
    if (!opts.dryRun) await markRerollUsed(actor, candidate.key, opts);
    return { ok: true, usedSystem: true, rollType: "1d100", roll: dice.total, threshold, test, candidate };
  }

  if (!opts.dryRun) await markRerollUsed(actor, candidate.key, opts);

  if (!opts.silent) {
    const scopeLabel = limitScope === "scene" ? "1/сцену" : "1/раунд";
    const outcomeHtml = test.success
      ? `<span class="roll-success">Успех — ${esc(test.deg)} ${esc(degWord(test.deg))}</span>`
      : `<span class="roll-failure">Провал — ${esc(test.deg)} ${esc(failWord(test.deg))}</span>`;
    await postChatCard({
      actor,
      title: `✨ Переброс: ${candidate.label} — ${actor.name || "Персонаж"}`,
      subtitle: `${opts.contextLabel ? `${esc(opts.contextLabel)} · ` : ""}Лимит: ${esc(scopeLabel)}`,
      lines: [
        `Порог: <b>${esc(threshold)}</b> · Новый бросок 1d100: <b>${esc(dice.total)}</b>`,
        outcomeHtml
      ],
      rolls: [dice.roll],
      cls: "wda-reroll-card"
    });
  }

  return { ok: true, rollType: "1d100", roll: dice.total, threshold, test, candidate };
}
