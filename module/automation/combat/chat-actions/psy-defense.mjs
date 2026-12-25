// module/automation/combat/chat-actions/psy-defense.mjs
// Усиленный встречный психотест и реакция «Отринуть Ведьму» (Deny the Witch / Psychic Hood).

import {
  NS,
  esc,
  formatSigned,
  getFlag,
  getAutoFlag,
  findItemsBySlugOrPattern,
  hasItemBySlugOrPattern,
  evaluateDice,
  postChatCard
} from "../../core/utils.mjs";
import { isImplantInstalled } from "../../core/actor-access.mjs";
import {
  evalD100Test,
  degWord,
  failWord,
  unnaturalForChar,
  critFailThreshold
} from "../../core/rules-math.mjs";
import {
  evaluateFatiguePenalty,
  guardAndConsumeReactionOnClick
} from "../reaction-tracker.mjs";
import { isActiveGearOrTool } from "../../../combat/armor-mods.mjs";
import { isHelmetModSuppressed } from "../../../constants/power-armour-history.mjs";

const CHAR_ABBR = Object.freeze({
  ws: "WS", bs: "BS", s: "S", t: "T", ag: "Ag",
  int: "Int", per: "Per", wp: "WP", fel: "Fel", inf: "Inf", cor: "Cor"
});

function scoreRollOutcome(test, rv) {
  return (test.critSuccess ? 10000 : test.critFail ? -10000 : 0)
    + (test.success ? 1000 + test.deg : -test.deg)
    - (Number(rv) || 0) / 1000;
}

/** Проверить, активен / надет / установлен ли предмет Нуль-поля (предмет в рюкзаке не работает). */
function isNullFieldItemActive(actor, item) {
  if (!item) return false;
  const t = item.type;
  if (["trait", "talent", "ability", "mutation"].includes(t)) return true;
  const sys = item.system || {};
  if (sys.activatable && !sys.active) return false;
  if (t === "implant" || t === "cybernetic") {
    return isImplantInstalled(item);
  }
  if (t === "armorMod") {
    const installedOn = String(sys.installedOn || "").trim();
    if (installedOn) {
      const items = actor?.items;
      const host = typeof items?.get === "function"
        ? items.get(installedOn)
        : [...(items || [])].find(x => x?.id === installedOn || x?._id === installedOn);
      return Boolean(host && (host.system?.equipped === true || host.system?.worn === true));
    }
    return sys.installed === true || sys.equipped === true || sys.active === true;
  }
  if (t === "armor") {
    return sys.equipped === true || sys.worn === true;
  }
  if (t === "gear" || t === "tool") {
    const wRaw = sys.worn;
    const wornFalse = wRaw === false || wRaw === 0
      || (typeof wRaw === "string" && ["false", "0", "no", "off"].includes(wRaw.trim().toLowerCase()));
    if (sys.equipped === false || wornFalse) return false;
    return sys.equipped === true
      || sys.worn === true
      || (typeof sys.worn === "string" && sys.worn.trim() !== "")
      || sys.installed === true
      || sys.active === true;
  }
  return Boolean(sys.equipped || sys.worn || sys.installed || sys.active);
}

const PARIAH_TRAIT_RE = /^(?:Pariah|Пария|Untouchable|Неприкасаем)/i;
const HARLEQUIN_UNTOUCHABLE_RE = /Неприкосновенн/i;

/** Проверить, является ли актор Парией / Неприкасаемым (субраса, черта, isBlank или имплант Нуль-Паразит). */
export function isActorPariah(actor) {
  if (!actor) return false;
  const sys = actor.system || {};
  if (sys.implantPariah || sys.isBlank || sys.subrace === "pariah") return true;
  const rawItems = actor.items;
  const items = Array.isArray(rawItems)
    ? rawItems
    : (Array.isArray(rawItems?.contents) ? rawItems.contents : [...(rawItems || [])]);
  return items.some(i => {
    if (i?.type !== "trait") return false;
    const nm = String(i.name || "").trim();
    if (!PARIAH_TRAIT_RE.test(nm)) return false;
    // Арлекинская черта «Untouchable / Неприкосновенные» защищает душу Цегорахом, но НЕ является природой Парии.
    if (sys.race === "harlequin" && /^Untouchable\b/i.test(nm)) return false;
    if (HARLEQUIN_UNTOUCHABLE_RE.test(nm)) return false;
    return true;
  });
}

/** Проверить наличие активного Нуль-поля (Null Field / Нуль-Паразит / Пария) на акторе. */
function actorHasNullField(actor) {
  if (!actor) return false;
  if (isActorPariah(actor)) return true;
  if (actor.system?.conditions?.nullField) return true;
  if (getFlag(actor, NS, "nullField") || getAutoFlag(actor, "nullField")) return true;
  const matches = findItemsBySlugOrPattern(actor, {
    slug: "null-field",
    pattern: /\bNull Field\b|Нуль-поле|\bNull Parasite\b|Нуль-Паразит/i
  });
  return matches.some(it => isNullFieldItemActive(actor, it));
}

/** Проверить, активен / надет / установлен ли предмет Психического Капюшона. */
function isPsychicHoodItemActive(actor, item) {
  if (!item) return false;
  if (item.type === "ability" || item.type === "talent" || item.type === "trait") return true;
  const sys = item.system || {};
  if (sys.activatable && !sys.active) return false;
  if (item.type === "implant" || item.type === "cybernetic") {
    return isImplantInstalled(item);
  }
  if (item.type === "armor") {
    return sys.equipped === true || sys.worn === true;
  }
  if (item.type === "armorMod") {
    const installedOn = String(sys.installedOn || "").trim();
    if (!installedOn) return false;
    const items = actor?.items;
    const host = typeof items?.get === "function"
      ? items.get(installedOn)
      : [...(items || [])].find(x => x?.id === installedOn || x?._id === installedOn);
    if (!host || (host.system?.equipped !== true && host.system?.worn !== true)) return false;
    return !isHelmetModSuppressed(host, item);
  }
  if (item.type === "gear" || item.type === "tool") {
    return isActiveGearOrTool(item);
  }
  return false;
}

/** Проверить наличие надетого/активного Психического Капюшона (или Best.Q Ментальной Цитадели). */
function actorHasPsychicHood(actor, override = null) {
  if (override !== null && override !== undefined) return Boolean(override);
  if (actor?.system?.implantGrantsPsychicHood) return true;
  const matches = findItemsBySlugOrPattern(actor, {
    slug: "psychic-hood",
    pattern: /\bPsychic Hood\b|Психическ(?:ий|ого)\s+Капюшон|Пси-Капюшон/i,
    types: ["gear", "armor", "armorMod", "implant", "cybernetic", "tool", "ability"]
  });
  if (matches.some(it => isPsychicHoodItemActive(actor, it))) return true;
  // Фолбэк без предварительного prepareDerivedData: Best.Q установленная Ментальная Цитадель
  const citadels = findItemsBySlugOrPattern(actor, {
    pattern: /\bMental Citadel\b|Ментальн[а-яё]*\s+Цитадел/i,
    types: ["implant", "cybernetic"]
  });
  return citadels.some(it => {
    const q = String(it.system?.quality || "common").toLowerCase();
    return (q === "best" || q === "artisan") && isPsychicHoodItemActive(actor, it);
  });
}

/**
 * Построить полный расчёт данных для встречного психотеста / Отринуть Ведьму.
 */
export function buildEnhancedPsyOpposedData(actor, {
  charKey = "wp",
  baseMod = 0,
  isPsyPower = true,
  isDenyTheWitch = false,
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
  const hasDenyTheWitch = hasItemBySlugOrPattern(actor, {
    slug: "deny-the-witch",
    pattern: /\bDeny the Witch\b|Отвергнуть Ведьму|Отринуть Ведьму/i,
    types: ["talent", "ability"]
  });
  const hasPsychicHoodTraining = hasItemBySlugOrPattern(actor, {
    slug: "psychic-hood-training",
    pattern: /\bPsychic Hood Training\b|Капюшон Либрариума|Обучение Пси-Капюшону|Тренировка Пси-Капюшона/i,
    types: ["talent", "ability"]
  });

  const mods = [];
  const notes = [];
  let totalMod = Number(baseMod) || 0;
  if (baseMod) mods.push({ key: "baseMod", label: "Модификатор теста", value: Number(baseMod) });

  const isPariah = isActorPariah(actor);
  if (autoNullify) {
    notes.push(isPariah
      ? "Пария / Нуль-поле: психосила автоматически аннулируется без броска!"
      : "Нуль-поле: психосила автоматически аннулируется без броска!");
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

      // Имплантная защита от психосил и варпа (Ментальная Цитадель +30 W, Ментальный Щит +20/+10/+30 W).
      let impPsyBon = Number(sys.implantPsyResistBonus) || 0;
      if (!impPsyBon) {
        const psyImpls = findItemsBySlugOrPattern(actor, {
          pattern: /\bMental Citadel\b|Ментальн[а-яё]*\s+Цитадел|\bMind Shield\b|Ментальн[а-яё]*\s+Щит/i,
          types: ["implant", "cybernetic"]
        });
        for (const pi of psyImpls) {
          if (!isImplantInstalled(pi)) continue;
          const pnm = String(pi.name || "");
          if (/Mental Citadel|Ментальн[а-яё]*\s+Цитадел/i.test(pnm)) {
            impPsyBon = Math.max(impPsyBon, 30);
          } else {
            const pq = String(pi.system?.quality || "common").toLowerCase();
            impPsyBon = Math.max(impPsyBon, pq === "poor" ? 10 : 20);
          }
        }
      }
      if (impPsyBon > 0) {
        totalMod += impPsyBon;
        mods.push({ key: "implantPsyResist", label: impPsyBon >= 30 ? "Ментальная Цитадель / Щит (имплант)" : "Ментальный Щит (имплант)", value: impPsyBon });
      }

      if (hasDenyTheWitch) {
        const wpB = Number(sys.characteristics?.wp?.bonus) || Math.floor((Number(sys.characteristics?.wp?.total) || 0) / 10);
        if (!psychicHood) {
          notes.push(`Deny the Witch: действие Пси-Капюшон без Капюшона со штрафом −10 на дистанции ${wpB * 5} м (W.b×5 м).`);
        } else {
          notes.push("Deny the Witch: позволяет применять действие Пси-Капюшон без Капюшона (−10, W.b×5 м).");
        }
      }

      if (hasPsychicHoodTraining) {
        const bPR = Number(sys.psyker?.rating) || 0;
        if (!psychicHood) {
          notes.push("Psychic Hood Training: требует надетого Психического Капюшона (без него не работает).");
        } else if (!isDenyTheWitch) {
          // По правилам DoomBC Psychic Hood Training работает ТОЛЬКО для действия Пси-Капюшона (Deny the Witch), не на обычные встречные психотесты.
          notes.push(`Psychic Hood Training: +10 к реакции Пси-Капюшона (суммарный бонус капюшона/таланта не выше +20), дальность +${bPR * 5} м (+бPR×5 м).`);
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
  } else if ((fat.suppressed || fat.immune) && (Number(sys.fatigue?.value) || 0) >= 1) {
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
    isPariah,
    hasPsychicHood: psychicHood,
    hasDenyTheWitch,
    hasPsychicHoodTraining,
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
    isDenyTheWitch: true,
    isMindControl,
    isHated,
    hasPsychicHood
  });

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

  // Право на реакцию «Отринуть Ведьму»: требуется надетый Психический Капюшон или талант Deny the Witch
  if (!data.hasPsychicHood && !data.hasDenyTheWitch) {
    const reason = "Для «Отринуть Ведьму» требуется надетый Психический Капюшон или талант Deny the Witch.";
    if (!silent) globalThis.ui?.notifications?.warn?.(`${defenderActor.name}: ${reason}`);
    return {
      ok: false,
      blocked: true,
      denied: false,
      autoNullify: false,
      reason,
      data
    };
  }

  if (!data.hasPsychicHood && data.hasDenyTheWitch) {
    data.totalMod -= 10;
    data.threshold -= 10;
    data.mods.push({ key: "denyNoHood", label: "Deny the Witch (без Пси-Капюшона)", value: -10 });
  } else if (data.hasPsychicHood) {
    const baseHoodBonus = (!data.hasBastion && data.currentPR > 0) ? (data.currentPR * 5) : 0;
    let hoodBonusAdded = 0;
    if (baseHoodBonus > 0) {
      hoodBonusAdded = baseHoodBonus;
      data.totalMod += hoodBonusAdded;
      data.threshold += hoodBonusAdded;
      data.mods.push({ key: "psychicHood", label: `Пси-Капюшон (+${data.currentPR}×5)`, value: hoodBonusAdded });
    }
    if (data.hasPsychicHoodTraining) {
      const existingHoodOrBastion = data.hasBastion ? (data.currentPR * 5) : hoodBonusAdded;
      // Psychic Hood Training добавляет до +10 (до капа +20), НИКОГДА не урезая базовый бонус капюшона PR×5 при PR 5+!
      const targetTotal = Math.max(existingHoodOrBastion, Math.min(20, existingHoodOrBastion + 10));
      const trainingBonus = Math.max(0, targetTotal - existingHoodOrBastion);
      if (trainingBonus > 0) {
        data.totalMod += trainingBonus;
        data.threshold += trainingBonus;
        data.mods.push({ key: "psychicHoodTraining", label: "Psychic Hood Training (кап +20)", value: trainingBonus });
      }
      const bPR = Number(defenderActor.system?.psyker?.rating) || 0;
      data.notes.push(`Psychic Hood Training: +${trainingBonus} к Пси-Капюшону (бонус таланта до капа +20), дальность +${bPR * 5} м (+бPR×5 м).`);
    }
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
