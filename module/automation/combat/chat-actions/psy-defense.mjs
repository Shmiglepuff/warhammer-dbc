// module/automation/combat/chat-actions/psy-defense.mjs
// Усиленный встречный психотест и реакция «Отринуть Ведьму» (Deny the Witch / Psychic Hood).

import {
  NS,
  esc,
  formatSigned,
  getFlag,
  getAutoFlag,
  hasItemBySlugOrPattern,
  evaluateDice,
  postChatCard
} from "../../core/utils.mjs";
import {
  evaluateFatiguePenalty,
  guardAndConsumeReactionOnClick
} from "../reaction-tracker.mjs";
import { evalD100Test } from "../turn-automation.mjs";
import { degWord, failWord, unnaturalForChar, critFailThreshold } from "./card-parser.mjs";

const CHAR_ABBR = Object.freeze({
  ws: "WS", bs: "BS", s: "S", t: "T", ag: "Ag",
  int: "Int", per: "Per", wp: "WP", fel: "Fel", inf: "Inf", cor: "Cor"
});

function scoreRollOutcome(test, rv) {
  return (test.critSuccess ? 10000 : test.critFail ? -10000 : 0)
    + (test.success ? 1000 + test.deg : -test.deg)
    - (Number(rv) || 0) / 1000;
}

/** Проверить наличие Нуль-поля (Null Field) на акторе. */
function actorHasNullField(actor) {
  if (!actor) return false;
  if (actor.system?.conditions?.nullField) return true;
  if (getFlag(actor, NS, "nullField") || getAutoFlag(actor, "nullField")) return true;
  return hasItemBySlugOrPattern(actor, {
    slug: "null-field",
    pattern: /\bNull Field\b|Нуль-поле/i
  });
}

/** Проверить наличие Психического Капюшона (Psychic Hood) на акторе. */
function actorHasPsychicHood(actor, override = null) {
  if (override !== null && override !== undefined) return Boolean(override);
  return hasItemBySlugOrPattern(actor, {
    slug: "psychic-hood",
    pattern: /\bPsychic Hood\b|Психический Капюшон|Пси-капюшон/i,
    types: ["gear", "armor", "armorMod", "implant", "cybernetic", "tool", "ability"]
  });
}

/**
 * Построить полный расчёт данных для встречного психотеста / Отринуть Ведьму.
 */
export function buildEnhancedPsyOpposedData(actor, {
  charKey = "wp",
  baseMod = 0,
  isPsyPower = true,
  isMindControl = false,
  isInterrogate = false,
  isHated = false,
  hasPsychicHood = null,
  nightTerror = null,
  nightShift = 0
} = {}) {
  const key = String(charKey || "wp").toLowerCase();
  const sys = actor?.system || {};
  const base = key === "cor"
    ? (Number(sys.corruption?.value) || 0)
    : (Number(sys.characteristics?.[key]?.total ?? sys.characteristics?.[key]?.value ?? 0) || 0);

  const currentPR = Math.max(0, Number(sys.psyker?.currentRating ?? sys.psyker?.rating ?? 0) || 0);
  const autoNullify = Boolean(isPsyPower && actorHasNullField(actor));
  const psychicHood = actorHasPsychicHood(actor, hasPsychicHood);

  const mods = [];
  const notes = [];
  let totalMod = Number(baseMod) || 0;
  if (baseMod) mods.push({ key: "baseMod", label: "Модификатор теста", value: Number(baseMod) });

  if (autoNullify) {
    notes.push("Нуль-поле: психосила автоматически аннулируется без броска!");
  }

  let advantage = false;
  let hasBastion = false;

  if (key === "wp") {
    const hasOrthoproxy = hasItemBySlugOrPattern(actor, {
      slug: "orthoproxy",
      pattern: /\bOrthoproxy\b|Ортопрокси/i,
      types: ["talent", "ability"]
    });
    if (hasOrthoproxy) {
      if (isMindControl || isInterrogate) {
        totalMod += 20;
        mods.push({ key: "orthoproxy", label: "Orthoproxy (разум/допрос)", value: 20 });
      } else {
        notes.push("Orthoproxy (+20, если эффект — контроль разума или допрос)");
      }
    }

    if (isPsyPower) {
      const bastion = hasItemBySlugOrPattern(actor, {
        slug: "bastion-of-iron-will",
        pattern: /\bBastion of Iron Will\b|Бастион Железной Воли/i,
        types: ["talent", "ability"]
      });
      if (bastion && currentPR > 0) {
        const val = currentPR * 5;
        hasBastion = true;
        totalMod += val;
        mods.push({ key: "bastion", label: `Bastion of Iron Will (+${currentPR}×5)`, value: val });
      }

      const hasHood = (actor.items || []).some(i =>
        ["gear", "armor", "armorMod", "implant"].includes(i.type)
        && /Psychic Hood|Психическ(?:ий|ого)\s+Капюшон|Пси-Капюшон/i.test(i.name || "")
      );
      if (hasItemBySlugOrPattern(actor, { slug: "deny-the-witch", pattern: /\bDeny the Witch\b|Отвергнуть Ведьму|Отринуть Ведьму/i, types: ["talent", "ability"] })) {
        const wpB = Number(sys.characteristics?.wp?.bonus) || Math.floor((Number(sys.characteristics?.wp?.total) || 0) / 10);
        if (!hasHood) {
          notes.push(`Deny the Witch: действие Пси-Капюшон без Капюшона со штрафом −10 на дистанции ${wpB * 5} м (W.b×5 м).`);
        } else {
          notes.push("Deny the Witch: позволяет применять действие Пси-Капюшон без Капюшона (−10, W.b×5 м).");
        }
      }

      if (hasItemBySlugOrPattern(actor, { slug: "psychic-hood-training", pattern: /\bPsychic Hood Training\b|Капюшон Либрариума|Обучение Пси-Капюшону|Тренировка Пси-Капюшона/i, types: ["talent", "ability"] })) {
        const bPR = Number(sys.psyker?.rating) || 0;
        if (hasHood) {
          totalMod += 10;
          mods.push({ key: "psychicHoodTraining", label: "Psychic Hood Training (кап +20)", value: 10 });
          notes.push(`Psychic Hood Training: +10 к Пси-Капюшону (суммарный бонус капюшона/талантов не выше +20), дальность +${bPR * 5} м (+бPR×5 м).`);
        } else {
          notes.push("Psychic Hood Training: требует надетого Психического Капюшона (без него не работает).");
        }
      }

      if (hasItemBySlugOrPattern(actor, { slug: "defiance", pattern: /\bDefiance\b|Неповиновение/i, types: ["talent", "ability"] })) {
        if (isHated) {
          advantage = true;
          notes.push("Defiance: Преимущество (2d100, лучший) против Ненавистного.");
        } else {
          notes.push("Defiance: даёт Преимущество против Ненавистного.");
        }
      }
    }
  }

  const fat = evaluateFatiguePenalty(actor, key, { nightTerror, nightShift });
  if (fat.penalty !== 0) {
    totalMod += fat.penalty;
    mods.push({ key: "fatigue", label: fat.reason, value: fat.penalty });
  } else if (fat.immune && (Number(sys.fatigue?.value) || 0) >= 1) {
    notes.push(`${fat.reason} (без штрафа Усталости)`);
  }

  const threshold = base + totalMod;

  return {
    actorName: actor?.name || "Персонаж",
    charKey: key,
    base,
    baseMod: Number(baseMod) || 0,
    totalMod,
    threshold,
    advantage,
    autoNullify,
    hasPsychicHood: psychicHood,
    hasBastion,
    currentPR,
    mods,
    notes
  };
}

/** Выполнить бросок с учётом Преимущества (Defiance). */
async function rollPossiblyAdvantaged(actor, charKey, threshold, advantage, rollFn) {
  const testOpts = {
    unnatural: unnaturalForChar(actor, charKey),
    critFailAt: critFailThreshold(actor, charKey)
  };
  const d1 = await evaluateDice("1d100", { rollFn });
  const t1 = evalD100Test(d1.total, threshold, testOpts);
  let picked = { roll: d1.total, rollObj: d1.roll, test: t1 };
  let otherRoll = null;
  const rolls = [d1.roll].filter(Boolean);

  if (advantage) {
    const d2 = await evaluateDice("1d100", { rollFn });
    const t2 = evalD100Test(d2.total, threshold, testOpts);
    if (d2.roll) rolls.push(d2.roll);
    if (scoreRollOutcome(t2, d2.total) > scoreRollOutcome(t1, d1.total)) {
      otherRoll = d1.total;
      picked = { roll: d2.total, rollObj: d2.roll, test: t2 };
    } else {
      otherRoll = d2.total;
    }
  }

  return { ...picked, otherRoll, rolls };
}

/**
 * Выполнить усиленный встречный психотест защитника против манифестации псайкера.
 */
export async function rollEnhancedPsyOpposed(defenderActor, opts = {}) {
  if (!defenderActor) return { ok: false, reason: "Нет защищающегося актора." };
  const {
    charKey = "wp",
    baseMod = 0,
    casterDeg = 0,
    casterThr = 0,
    safe = false,
    powerName = "Психосила",
    casterName = "Псайкер",
    isPsyPower = true,
    isMindControl = false,
    isInterrogate = false,
    isHated = false,
    hasPsychicHood = null,
    rollFn = null,
    silent = false
  } = opts;

  const data = buildEnhancedPsyOpposedData(defenderActor, {
    charKey, baseMod, isPsyPower, isMindControl, isInterrogate, isHated, hasPsychicHood
  });

  if (data.autoNullify) {
    if (!silent) {
      await postChatCard({
        actor: defenderActor,
        title: `🛡 Нуль-поле — ${powerName}`,
        subtitle: `Защитник: ${esc(defenderActor.name)}`,
        lines: [
          `<span class="roll-success">Нуль-поле автоматически аннулирует психосилу «${esc(powerName)}»!</span>`
        ],
        cls: "wda-psy-null-card"
      });
    }
    return {
      ok: true,
      autoNullify: true,
      defenderWins: true,
      casterWins: false,
      margin: 99,
      roll: null,
      otherRoll: null,
      test: null,
      data
    };
  }

  const rolled = await rollPossiblyAdvantaged(defenderActor, data.charKey, data.threshold, data.advantage, rollFn);
  const t = rolled.test;
  const defSigned = t.success ? t.deg : -t.deg;
  const defForDiff = (safe && !t.success) ? 0 : defSigned;

  let casterWins;
  let margin;
  if (casterDeg !== defSigned) {
    casterWins = casterDeg > defSigned;
    margin = casterWins ? (casterDeg - defForDiff) : (defSigned - casterDeg);
  } else {
    casterWins = casterThr >= data.threshold;
    margin = 1;
  }

  if (!silent) {
    const abbr = CHAR_ABBR[data.charKey] || data.charKey.toUpperCase();
    const modDesc = data.mods.map(m => `${esc(m.label)} ${esc(formatSigned(m.value))}`).join(", ");
    const verdict = casterWins
      ? `<span class="roll-failure">${esc(casterName)} побеждает — ${esc(margin)} ${esc(degWord(margin))} на встречном</span>`
      : `<span class="roll-success">${esc(defenderActor.name)} сопротивляется — ${esc(margin)} ${esc(degWord(margin))}</span>`;

    const lines = [
      `${esc(abbr)}: <b>${esc(data.base)}</b>${modDesc ? ` (${modDesc})` : ""} → Порог: <b>${esc(data.threshold)}</b>${safe ? " · безопасный (vss)" : ""}`,
      `Бросок: <b>${esc(rolled.roll)}</b>${rolled.otherRoll != null ? ` (Преимущество, второй: ${esc(rolled.otherRoll)})` : ""} — ${t.success ? `успех, ${esc(t.deg)} ${esc(degWord(t.deg))}` : `провал, ${esc(t.deg)} ${esc(failWord(t.deg))}`}`,
      `Псайкер: ${esc(casterDeg)} ${esc(degWord(casterDeg))} (Порог ${esc(casterThr)})`,
      verdict,
      ...data.notes.map(n => esc(n))
    ];
    await postChatCard({
      actor: defenderActor,
      title: `✨ Усил. сопротивление: ${powerName}`,
      lines,
      rolls: rolled.rolls,
      cls: "wda-psy-opposed-card"
    });
  }

  return {
    ok: true,
    autoNullify: false,
    defenderWins: !casterWins,
    casterWins,
    margin,
    roll: rolled.roll,
    otherRoll: rolled.otherRoll,
    test: t,
    data
  };
}

/**
 * Реакция «Отринуть Ведьму» (Deny the Witch / Психический Капюшон) против манифестации.
 */
export async function rollDenyTheWitch(defenderActor, {
  casterDeg = 0,
  casterThr = 0,
  powerName = "Психосила",
  casterName = "Псайкер",
  isHated = false,
  isMindControl = false,
  hasPsychicHood = null,
  consumeReaction = true,
  combatant = null,
  rollFn = null,
  silent = false
} = {}) {
  if (!defenderActor) return { ok: false, reason: "Нет защищающегося актора." };

  const data = buildEnhancedPsyOpposedData(defenderActor, {
    charKey: "wp",
    baseMod: 0,
    isPsyPower: true,
    isMindControl,
    isHated,
    hasPsychicHood
  });

  if (data.hasPsychicHood && data.currentPR > 0 && !data.hasBastion) {
    const hoodVal = data.currentPR * 5;
    data.totalMod += hoodVal;
    data.threshold += hoodVal;
    data.mods.push({ key: "psychicHood", label: `Пси-Капюшон (+${data.currentPR}×5)`, value: hoodVal });
  }

  if (data.autoNullify) {
    if (!silent) {
      await postChatCard({
        actor: defenderActor,
        title: `🛡 Отринуть Ведьму (Нуль-поле) — ${powerName}`,
        lines: [
          `<span class="roll-success">${esc(defenderActor.name)}: Нуль-поле автоматически аннулирует «${esc(powerName)}»!</span>`
        ],
        cls: "wda-deny-witch-card"
      });
    }
    return {
      ok: true,
      denied: true,
      autoNullify: true,
      roll: null,
      otherRoll: null,
      test: null,
      margin: 99,
      data
    };
  }

  let reactionResult = null;
  if (consumeReaction) {
    reactionResult = await guardAndConsumeReactionOnClick(defenderActor, "other", { combatant, silent });
    if (!reactionResult.allowed) {
      return {
        ok: false,
        blocked: true,
        denied: false,
        autoNullify: false,
        reason: reactionResult.reason,
        data
      };
    }
  }

  const rolled = await rollPossiblyAdvantaged(defenderActor, "wp", data.threshold, data.advantage, rollFn);
  const t = rolled.test;
  const cDeg = Math.max(0, Number(casterDeg) || 0);

  let denied = false;
  let margin = 0;
  if (t.success) {
    if (t.deg > cDeg) {
      denied = true;
      margin = t.deg - cDeg;
    } else if (t.deg === cDeg) {
      denied = data.threshold > casterThr;
      margin = 1;
    } else {
      denied = false;
      margin = cDeg - t.deg;
    }
  } else {
    denied = false;
    margin = cDeg + t.deg;
  }

  if (!silent) {
    const modDesc = data.mods.map(m => `${esc(m.label)} ${esc(formatSigned(m.value))}`).join(", ");
    const verdict = denied
      ? `<span class="roll-success">Психосила «${esc(powerName)}» ОТРИНУТА (подавлена)!</span>`
      : `<span class="roll-failure">Не удалось отринуть «${esc(powerName)}» (${esc(casterName)} пробивает защиту).</span>`;

    await postChatCard({
      actor: defenderActor,
      title: `🛡 Отринуть Ведьму — ${defenderActor.name}`,
      subtitle: `Против: ${esc(powerName)} (${esc(casterName)}, ${esc(cDeg)} СУ, Порог ${esc(casterThr)})`,
      lines: [
        `WP: <b>${esc(data.base)}</b>${modDesc ? ` (${modDesc})` : ""} → Порог: <b>${esc(data.threshold)}</b>`,
        `Бросок: <b>${esc(rolled.roll)}</b>${rolled.otherRoll != null ? ` (Преимущество, второй: ${esc(rolled.otherRoll)})` : ""} — ${t.success ? `успех, ${esc(t.deg)} ${esc(degWord(t.deg))}` : `провал, ${esc(t.deg)} ${esc(failWord(t.deg))}`}`,
        verdict,
        ...data.notes.map(n => esc(n))
      ],
      rolls: rolled.rolls,
      cls: "wda-deny-witch-card"
    });
  }

  return {
    ok: true,
    denied,
    autoNullify: false,
    roll: rolled.roll,
    otherRoll: rolled.otherRoll,
    test: t,
    margin,
    reaction: reactionResult,
    data
  };
}
