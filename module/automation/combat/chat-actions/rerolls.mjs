// module/automation/combat/chat-actions/rerolls.mjs
// Таланты бесплатного переброса (Blademaster, Oath of Moment, Knife Fighter, Wrestler,
// Die Hard, Unshakeable Faith, Nerves of Steel, Unshakeable Will) и учёт лимитов.

import {
  MODULE_ID,
  esc,
  setFlag,
  unsetFlag,
  getAutoFlag,
  hasItemBySlugOrPattern,
  evaluateDice,
  postChatCard
} from "../../core/utils.mjs";
import { evalD100Test } from "../turn-automation.mjs";
import { isKnifeWeapon, isSwordWeapon } from "../two-weapon.mjs";
import { degWord, failWord, unnaturalForChar, critFailThreshold } from "./card-parser.mjs";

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

/** Определить контекст раунда/сцены/сообщения. */
function resolveUsageContext(opts = {}) {
  return {
    round: opts.round !== undefined ? opts.round : (globalThis.game?.combat?.started ? globalThis.game.combat.round : null),
    combatId: opts.combatId !== undefined ? opts.combatId : (globalThis.game?.combat?.id || null),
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
    return false;
  }
  if (ctx.round != null && used.round != null) {
    if (ctx.combatId && used.combatId && ctx.combatId !== used.combatId) return true;
    return used.round !== ctx.round;
  }
  if (ctx.round == null && ctx.messageId != null && used.messageId != null) {
    return used.messageId !== ctx.messageId;
  }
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
  await setFlag(actor, MODULE_ID, FLAG_REROLLS_USED, nextMap);
  return nextMap[talentKey];
}

/** Сбросить трекер использованных перебросов (всех, только раундовых или только сценовых). */
export async function resetRerollUsage(actor, scope = "all") {
  if (!actor) return;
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
  await setFlag(actor, MODULE_ID, FLAG_REROLLS_USED, nextMap);
}

/**
 * Подобрать доступные таланты бесплатного переброса для данного актора и типа карточки.
 */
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
 * Выполнить реальный переброс по выбранному таланту и записать использование.
 */
export async function executeTalentReroll(actor, candidate, opts = {}) {
  if (!actor || !candidate?.key) return { ok: false, reason: "Нет данных для переброса." };
  const cardKind = String(opts.cardKind || "").toLowerCase();

  await markRerollUsed(actor, candidate.key, opts);

  // ── Вариант A: Переброс Кровотечения (Die Hard) — 1d10 / 1d20 ──
  if (cardKind === "bleeding" || (candidate.key === "die-hard" && opts.isBleeding)) {
    const bleedD20 = Boolean(actor.system?.physio?.bleedD20);
    const dieFormula = bleedD20 ? "1d20" : "1d10";
    const haemLvl = Number(actor.system?.conditions?.haemorrhagingLevel) || 0;
    const dice = await evaluateDice(dieFormula, { rollFn: opts.rollFn });
    const modifiedRoll = dice.total - haemLvl;
    const survived = modifiedRoll > 0;
    const noHaem = modifiedRoll > 5;

    if (!opts.silent) {
      const outcomeHtml = !survived
        ? `<span class="roll-failure">Смерть от потери крови (${esc(modifiedRoll)} ≤ 0)</span>`
        : (!noHaem
          ? `<span class="roll-failure">+1 уровень Обескровливания (${esc(modifiedRoll)})</span>`
          : `<span class="roll-success">Без последствий в этот Ход (${esc(modifiedRoll)} > 5)</span>`);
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
      candidate
    };
  }

  // ── Вариант B: Переброс урона ножом (Knife Fighter) ──
  if (candidate.rerollType === "damage" || candidate.key === "knife-fighter") {
    const rawDmg = String(opts.weapon?.system?.damage || opts.damageFormula || "1d10")
      .replace(/\s+[REIXCРЕИ](?:\([^)]*\))?\s*$/i, "")
      .trim() || "1d10";
    const dice = await evaluateDice(rawDmg, { rollFn: opts.rollFn });
    if (!opts.silent) {
      await postChatCard({
        actor,
        title: `✨ Переброс урона: ${candidate.label} — ${actor.name || "Персонаж"}`,
        subtitle: opts.weapon?.name ? `Оружие: ${esc(opts.weapon.name)}` : "",
        lines: [
          `Формула урона: <b>${esc(rawDmg)}</b> · Новый результат: <b>${esc(dice.total)}</b>`
        ],
        rolls: [dice.roll],
        cls: "wda-reroll-card"
      });
    }
    return { ok: true, rollType: "damage", formula: rawDmg, roll: dice.total, candidate };
  }

  // ── Вариант C: Стандартный тест 1d100 ──
  const charKey = String(opts.charKey || "ws").toLowerCase();
  const threshold = Number(opts.threshold ?? actor.system?.characteristics?.[charKey]?.total ?? 0) || 0;

  const dice = await evaluateDice("1d100", { rollFn: opts.rollFn });
  const test = evalD100Test(dice.total, threshold, {
    unnatural: unnaturalForChar(actor, charKey),
    critFailAt: critFailThreshold(actor, charKey)
  });

  if (!opts.silent) {
    const scopeLabel = candidate.limitScope === "scene" ? "1/сцену" : "1/раунд";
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
