// module/automation/rules/talents/providers.mjs
// Идемпотентные провайдеры для реестров talent-mechanics.mjs (TEST_MOD / ATTACK_CTX / ROLL_FX / PSY_FX)
// с динамической проверкой настройки `enableTalentPack`.

import {
  NS,
  actorHasElite,
  getSetting,
  hasItemBySlugOrPattern
} from "../../core/utils.mjs";
import { resolveFrenzyState } from "../../core/actor-access.mjs";
import { hasDarkSightUniversal } from "../../core/rules-math.mjs";
import {
  TALENT_MECH,
  TEST_MOD_PROVIDERS,
  ATTACK_CTX_PROVIDERS,
  ROLL_FX_PROVIDERS,
  PSY_FX_PROVIDERS
} from "../../../constants/talent-mechanics.mjs";
import { EXTRA_TALENT_MECH } from "./extra-mech.mjs";
import {
  extractBrutalChargeBonus,
  rollBonusDiceFormula,
  upgradeToggleDiceFormulas
} from "./helpers.mjs";

function currentSceneLightKey() {
  try {
    const scene = globalThis.canvas?.scene ?? globalThis.game?.scenes?.viewed;
    return scene?.getFlag?.(NS, "night")?.light || "normal";
  } catch {
    return "normal";
  }
}

export function wdaTestModProvider(actor, { skillKey = "", charKey = "", lightKey = null } = {}) {
  if (!actor || !getSetting("enableTalentPack", true)) return [];
  const out = [];

  // 1) Универсальное Dark Sight: ТОЛЬКО при полутьме/тьме (dim/dark), никогда при обычном/ярком свете,
  //    и НЕ для Повелителей Ночи (VIII легион уже получает Оккулоб через nightlords/boot.mjs).
  const isNightLordBlood = actor.system?.geneSeed?.legion === "VIII";
  const effectiveLight = lightKey ?? currentSceneLightKey();
  const isLowLight = effectiveLight === "dim" || effectiveLight === "dark";
  if (
    isLowLight &&
    !isNightLordBlood &&
    (skillKey === "awareness" || (!skillKey && charKey === "per")) &&
    hasDarkSightUniversal(actor)
  ) {
    const isDark = effectiveLight === "dark";
    out.push({
      key: "wda#dark-sight",
      talent: "Dark Sight",
      label: isDark
        ? "Dark Sight: без штрафов в полной тьме (компенсация освещения)"
        : "Dark Sight: без штрафов в полутьме (компенсация освещения)",
      mod: isDark ? 20 : 10,
      adv: false,
      deg: 0,
      degX2: false,
      auto: false,
      note: "Видит в полутьме и тьме без штрафов освещения."
    });
  }

  // 2) Пассивки элитного архетипа «Загонщик» (только если включён enableCustomElites)
  if (getSetting("enableCustomElites", true) && actorHasElite(actor, /Загонщик|Zagonshchik/i)) {
    if (skillKey === "survival" || skillKey === "awareness") {
      out.push({
        key: "wda#zagon-track",
        talent: "Загонщик",
        label: "Загонщик: выслеживание намеченной добычи со стаей кибермастифов",
        mod: 10,
        adv: false,
        deg: 0,
        degX2: false,
        auto: false,
        note: "Совместный ауспик-поиск следов через Вокс-канал Наведения."
      });
    }
    if (skillKey === "command") {
      out.push({
        key: "wda#zagon-vox",
        talent: "Загонщик",
        label: "Загонщик: Вокс-канал Наведения (тактическая команда стае в 50 м)",
        mod: 10,
        adv: false,
        deg: 0,
        degX2: false,
        auto: false,
        note: "Передача приказов кибермастифам через вокс-свисток."
      });
    }
  }

  return out;
}
wdaTestModProvider.__wdaProviderId = "wda:test-mods";

export function wdaAttackCtxProvider(actor, _weapon, { isMelee = false } = {}, res) {
  if (!actor || !res || !getSetting("enableTalentPack", true)) return;

  // 1) Blind Fighting: когда актор Ослеплён и атакует в рукопашной — половинит штраф −30 (+15, auto: true)
  const hasBlindFighting = hasItemBySlugOrPattern(actor, {
    slug: "blind-fighting",
    pattern: /^Blind Fighting\b|Бой Вслепую/i,
    types: ["talent"]
  });
  if (hasBlindFighting && isMelee && actor.system?.conditions?.blinded) {
    const existing = res.hit.find(h => h.key === "Blind Fighting#0" || h.key === "wda#blind-fighting");
    const label = "Бой Вслепую: Ослеплён (половинит штраф −30 → −15)";
    if (existing) {
      existing.mod = 15;
      existing.auto = true;
      existing.label = label;
    } else {
      res.hit.push({
        key: "wda#blind-fighting",
        label,
        mod: 15,
        auto: true,
        rof: null
      });
    }
  }

  // 2) Target Selection: в стрельбе даёт галочку +20 для отмены штрафа стрельбы в рукопашную
  const hasTargetSelection = hasItemBySlugOrPattern(actor, {
    slug: "target-selection",
    pattern: /^Target Selection\b|Выбор Целей/i,
    types: ["talent"]
  });
  if (hasTargetSelection && !isMelee) {
    const already = res.hit.some(h => h.key === "Target Selection#0" || h.key === "wda#target-selection");
    if (!already) {
      res.hit.push({
        key: "wda#target-selection",
        label: "Выбор Целей: стрельба в рукопашную (отменяет штраф −20)",
        mod: 20,
        auto: false,
        rof: null
      });
    }
  }

  // 3) Пассивки элитного архетипа «Загонщик» (фланговая травля стаи)
  if (getSetting("enableCustomElites", true) && actorHasElite(actor, /Загонщик|Zagonshchik/i)) {
    if (!res.hit.some(h => h.key === "wda#zagon-flank")) {
      res.hit.push({
        key: "wda#zagon-flank",
        label: isMelee
          ? "Загонщик: цель загнана кибермастифами (фланг стаи)"
          : "Загонщик: Вокс-наведение по цели во фланге кибермастифов (Размер ≤ 1)",
        mod: 10,
        auto: false,
        rof: null
      });
    }
    if (!res.toggles.some(t => t.key === "wda#zagon-focus")) {
      res.toggles.push({
        key: "wda#zagon-focus",
        label: "Загонщик: Согласованная травля стаи (+2 Dmg по схваченной/отмеченной добыче)"
      });
    }
  }
}
wdaAttackCtxProvider.__wdaProviderId = "wda:attack-ctx";

export function wdaRollFxProvider(ctx) {
  if (!ctx?.actor || !getSetting("enableTalentPack", true)) return null;
  const { actor, isMelee = false, rofMode = "", toggles = [] } = ctx;
  const out = [];

  // 1) Brutal Charge (X): ТОЛЬКО для рукопашного Натиска!
  if (isMelee && rofMode === "charge") {
    const brutalBonus = extractBrutalChargeBonus(actor);
    if (brutalBonus > 0) {
      out.push({
        dmg: brutalBonus,
        label: `Brutal Charge (${brutalBonus}): +${brutalBonus} Dmg при Натиске`
      });
    }
  }

  // 2) Загонщик: Согласованная травля стаи (+2 Dmg при активной галочке)
  if (toggles.includes("wda#zagon-focus") && getSetting("enableCustomElites", true) && actorHasElite(actor, /Загонщик|Zagonshchik/i)) {
    out.push({
      dmg: 2,
      label: "Загонщик: Согласованная травля стаи (+2 Dmg)"
    });
  }

  // 3) Опциональные внешние toggle-эффекты с bonusDiceFormula (если переданы в ctx)
  if (Array.isArray(ctx.bonusDiceToggles)) {
    for (const item of ctx.bonusDiceToggles) {
      if (!item?.formula || (item.key && !toggles.includes(item.key))) continue;
      const rolled = rollBonusDiceFormula(item.formula, ctx.rollFn);
      out.push({
        dmg: rolled.total,
        rolledDice: rolled,
        label: `${item.label || item.key || "Бонусные кубы"}: ${rolled.total >= 0 ? "+" : "−"}${Math.abs(rolled.total)} (${rolled.formula})`
      });
    }
  }

  return out.length ? out : null;
}
wdaRollFxProvider.__wdaProviderId = "wda:roll-fx";

export function wdaPsyFxProvider(actor, _power, fx) {
  if (!actor || !fx || !getSetting("enableTalentPack", true)) return;
  fx.notes ??= [];

  if (hasItemBySlugOrPattern(actor, {
    slug: "warp-lock",
    pattern: /^Warp Lock\b|Варп-Замок/i,
    types: ["talent"]
  })) {
    fx.notes.push("Варп-Замок: 1/сессию можно отменить Психический Феномен (получив 1d5 урона в W без Пробития)");
  }

  const isFrenzied = resolveFrenzyState(actor);
  const hasMentalRage = hasItemBySlugOrPattern(actor, {
    slug: "mental-rage",
    pattern: /^Mental Rage\b|Ментальный Гнев/i,
    types: ["talent"]
  });
  if (isFrenzied && !hasMentalRage) {
    fx.notes.push("Ярость: в активной Ярости нельзя применять психосилы (нужен талант Mental Rage)");
  }
}
wdaPsyFxProvider.__wdaProviderId = "wda:psy-fx";

const DEFAULT_TALENT_MOD = {
  TALENT_MECH,
  TEST_MOD_PROVIDERS,
  ATTACK_CTX_PROVIDERS,
  ROLL_FX_PROVIDERS,
  PSY_FX_PROVIDERS
};

function pushProviderOnce(list, provider) {
  if (!Array.isArray(list)) return false;
  const pid = provider.__wdaProviderId;
  if (list.some(fn => fn === provider || (pid && fn?.__wdaProviderId === pid))) {
    return false;
  }
  list.push(provider);
  return true;
}

/**
 * Безопасно зарегистрировать `EXTRA_TALENT_MECH`, модернизацию `bonusDiceFormula` и все
 * поставщики (`TEST_MOD_PROVIDERS`, `ATTACK_CTX_PROVIDERS`, `ROLL_FX_PROVIDERS`, `PSY_FX_PROVIDERS`).
 * Идемпотентно: повторный вызов не перезаписывает существующие ключи и не дублирует поставщиков.
 */
export function registerTalentPack(talentMod = DEFAULT_TALENT_MOD, opts = {}) {
  const result = {
    addedTalents: [],
    skippedTalents: [],
    upgradedDiceTalents: [],
    providersRegistered: []
  };
  if (!talentMod || typeof talentMod !== "object") return result;

  const mech = talentMod.TALENT_MECH;
  if (mech && typeof mech === "object") {
    for (const [key, def] of Object.entries(EXTRA_TALENT_MECH)) {
      if (Object.prototype.hasOwnProperty.call(mech, key)) {
        result.skippedTalents.push(key);
        continue;
      }
      mech[key] = def.toggle ? { ...def, toggle: { ...def.toggle } } : { ...def };
      result.addedTalents.push(key);
    }

    if (opts.upgradeDice === true || typeof opts.rollFn === "function") {
      result.upgradedDiceTalents = upgradeToggleDiceFormulas(mech, { rollFn: opts.rollFn });
    }
  }

  if (pushProviderOnce(talentMod.TEST_MOD_PROVIDERS, wdaTestModProvider)) {
    result.providersRegistered.push("TEST_MOD_PROVIDERS");
  }
  if (pushProviderOnce(talentMod.ATTACK_CTX_PROVIDERS, wdaAttackCtxProvider)) {
    result.providersRegistered.push("ATTACK_CTX_PROVIDERS");
  }
  if (pushProviderOnce(talentMod.ROLL_FX_PROVIDERS, wdaRollFxProvider)) {
    result.providersRegistered.push("ROLL_FX_PROVIDERS");
  }
  if (pushProviderOnce(talentMod.PSY_FX_PROVIDERS, wdaPsyFxProvider)) {
    result.providersRegistered.push("PSY_FX_PROVIDERS");
  }

  return result;
}
