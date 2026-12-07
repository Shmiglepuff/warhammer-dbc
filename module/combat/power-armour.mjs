// module/combat/power-armour.mjs
// ═════════════════════════════════════════════════════════════════════════════
//  Боевые и тестовые провайдеры для хоумрулов «Снятый шлем» и
//  «Особенности силовой брони Астартес» (Адептус Тяпляпус).
//  Регистрируются идемпотентно через registerPowerArmourProviders() из init.mjs.
// ═════════════════════════════════════════════════════════════════════════════

import {
  TEST_MOD_PROVIDERS,
  ATTACK_CTX_PROVIDERS,
  ROLL_FX_PROVIDERS
} from "../constants/talent-mechanics.mjs";
import { SKILLS_DEF, GROUP_SKILLS_DEF } from "../constants/skills.mjs";
import { resolveActorPowerArmour } from "../constants/power-armour-history.mjs";

const DEFAULT_TALENT_MOD = {
  TEST_MOD_PROVIDERS,
  ATTACK_CTX_PROVIDERS,
  ROLL_FX_PROVIDERS
};

function pushProviderOnce(list, fn) {
  if (!Array.isArray(list)) return false;
  const pid = fn.__paProviderId;
  if (list.some(existing => existing === fn || (pid && existing?.__paProviderId === pid))) {
    return false;
  }
  list.push(fn);
  return true;
}

/**
 * Провайдер модификаторов тестов характеристик и навыков:
 *  • Снятый шлем силовой брони: +5 авто ко всем тестам на основе Fellowship.
 *  • Особенности силовой брони: Stealth, Command, Intimidate, Charm, Dodge в ближнем бою,
 *    WP (Подавление / Страх / Демоническое присутствие / Дух героя Fearless).
 */
export function powerArmourTestModProvider(actor, { skillKey = "", charKey = "" } = {}, opts = {}) {
  if (!actor) return [];
  const pa = resolveActorPowerArmour(actor, opts);
  const out = [];

  const normChar = String(charKey || "").toLowerCase();
  const skillDefChar = skillKey
    ? String(SKILLS_DEF[skillKey]?.char || GROUP_SKILLS_DEF[skillKey]?.char || "").toLowerCase()
    : "";
  const effChar = normChar || skillDefChar;
  const isFelBased = normChar ? normChar === "fel" : skillDefChar === "fel";

  // 1) Снятый шлем силовой брони
  if (pa.powerHelmetOff) {
    if (isFelBased) {
      out.push({
        key: "pa#helmetless-fel",
        talent: "Снятый шлем",
        label: "Снятый шлем силовой брони: тест на основе Fellowship",
        mod: 5,
        adv: false,
        deg: 0,
        degX2: false,
        auto: true,
        note: "0 AP головы, авточувства и моды шлема отключены."
      });
    }
    if (skillKey === "awareness" || (!skillKey && effChar === "per")) {
      out.push({
        key: "pa#helmetless-senses",
        talent: "Снятый шлем",
        label: "Снятый шлем: авточувства отключены",
        mod: 0,
        adv: false,
        deg: 0,
        degX2: false,
        auto: false,
        note: "Авточувства и модификации шлема не работают; вокс через горжет передаёт только звук."
      });
    }
  }

  // 2) Особенности силовой брони Астартес
  if (!pa.historiesEnabled || !pa.active) return out;

  const hasId = (id) => pa.entries.some(e => e.id === id);

  if (skillKey === "stealth" && pa.skillMods.stealth) {
    out.push({
      key: "pa#stealth",
      talent: "Пусть враг знает",
      label: "Силовая броня (Пусть враг знает): скрытность",
      mod: pa.skillMods.stealth,
      adv: false,
      deg: 0,
      degX2: false,
      auto: true
    });
  }

  if (skillKey === "command") {
    if (hasId("let_foe_know")) {
      out.push({
        key: "pa#cmd-let-foe-know",
        talent: "Пусть враг знает",
        label: "Силовая броня (Пусть враг знает): Командование",
        mod: 10,
        adv: false,
        deg: 0,
        degX2: false,
        auto: true
      });
    }
    if (hasId("heros_shame")) {
      out.push({
        key: "pa#cmd-heros-shame",
        talent: "Позор героя",
        label: "Силовая броня (Позор героя): Командование",
        mod: -10,
        adv: false,
        deg: 0,
        degX2: false,
        auto: true
      });
    }
    if (hasId("chosen_of_chaos")) {
      out.push({
        key: "pa#cmd-chosen",
        talent: "Избранный Хаоса",
        label: "Силовая броня (Избранный Хаоса): Командование",
        mod: 5,
        adv: false,
        deg: 0,
        degX2: false,
        auto: true
      });
    }
  }

  if (skillKey === "intimidate") {
    if (pa.skillMods.intimidate) {
      out.push({
        key: "pa#intimidate",
        talent: "Потрёпанный войной",
        label: "Силовая броня (Потрёпанный войной): Запугивание",
        mod: pa.skillMods.intimidate,
        adv: false,
        deg: 0,
        degX2: false,
        auto: true
      });
    }
    if (pa.meleeFearBonus > 0) {
      out.push({
        key: "pa#melee-fear-note",
        talent: "Ужас да станет другом твоим",
        label: "Ужас да станет другом твоим",
        mod: 0,
        adv: false,
        deg: 0,
        degX2: false,
        auto: false,
        note: `Носитель получает трейт Fear (+${pa.meleeFearBonus}) против любого противника в ближнем бою.`
      });
    }
  }

  if (skillKey === "charm" && pa.skillMods.charm) {
    out.push({
      key: "pa#charm",
      talent: "Потрёпанный войной",
      label: "Силовая броня (Потрёпанный войной): Обаяние",
      mod: pa.skillMods.charm,
      adv: false,
      deg: 0,
      degX2: false,
      auto: true
    });
  }

  if (skillKey === "dodge" && pa.skillMods.dodgeMelee) {
    out.push({
      key: "pa#dodge-melee",
      talent: "Неизбежность гнева",
      label: "Силовая броня (Неизбежность гнева): уклонение в ближнем бою",
      mod: pa.skillMods.dodgeMelee,
      adv: false,
      deg: 0,
      degX2: false,
      auto: false
    });
  }

  if (!skillKey && effChar === "wp") {
    if (pa.fearResistMod > 0 && pa.fearResistMod === pa.pinningResistMod) {
      out.push({
        key: "pa#wp-fear-pin",
        talent: "Силовая броня",
        label: "Силовая броня: сопротивление Подавлению и Страху",
        mod: pa.fearResistMod,
        adv: false,
        deg: 0,
        degX2: false,
        auto: false
      });
    } else {
      if (pa.fearResistMod > 0) {
        out.push({
          key: "pa#wp-fear",
          talent: "Силовая броня",
          label: "Силовая броня: сопротивление Страху",
          mod: pa.fearResistMod,
          adv: false,
          deg: 0,
          degX2: false,
          auto: false
        });
      }
      if (pa.pinningResistMod > 0) {
        out.push({
          key: "pa#wp-pin",
          talent: "Силовая броня",
          label: "Силовая броня: сопротивление Подавлению",
          mod: pa.pinningResistMod,
          adv: false,
          deg: 0,
          degX2: false,
          auto: false
        });
      }
    }
    if (pa.daemonicPresenceResist > 0) {
      out.push({
        key: "pa#wp-daemonic",
        talent: "Порча Варпа",
        label: "Порча Варпа: сопротивление Демоническому присутствию",
        mod: pa.daemonicPresenceResist,
        adv: false,
        deg: 0,
        degX2: false,
        auto: false
      });
    }
    if (pa.fearless) {
      out.push({
        key: "pa#wp-fearless",
        talent: "Дух героя",
        label: "Дух героя (транс): Fearless",
        mod: 0,
        adv: false,
        deg: 0,
        degX2: false,
        auto: false,
        note: "Боевой транс активен: талант Fearless (иммунитет к Страху и Подавлению). После боя 1к10 Порчи."
      });
    }
  }

  return out;
}
powerArmourTestModProvider.__paProviderId = "pa:test-mods";

/**
 * Провайдер контекста атаки:
 *  • Боевые трофеи: +5 к WS и BS при Прицеливании по трофейному типу врага (ксенос / демоны бога).
 */
export function powerArmourAttackCtxProvider(actor, _weapon, _ctx = {}, res, opts = {}) {
  if (!actor || !res) return;
  const pa = resolveActorPowerArmour(actor, opts);
  if (!pa.historiesEnabled || !pa.active) return;

  if (pa.skillMods.aimVsFoe > 0 && !res.hit.some(h => h.key === "pa#battle-trophies")) {
    res.hit.push({
      key: "pa#battle-trophies",
      label: "Боевые трофеи: Прицеливание по соответствующему типу ксеноса или демонам бога",
      mod: pa.skillMods.aimVsFoe,
      auto: false,
      rof: null
    });
  }
}
powerArmourAttackCtxProvider.__paProviderId = "pa:attack-ctx";

/**
 * Провайдер эффектов броска атаки:
 *  • Наслаждение смертью: +2 к Критическому урону и памятка −1 Размер Орды.
 */
export function powerArmourRollFxProvider(ctx, opts = {}) {
  if (!ctx?.actor) return null;
  const pa = resolveActorPowerArmour(ctx.actor, opts);
  if (!pa.historiesEnabled || !pa.active) return null;

  const out = [];
  if (pa.critDamageBonus > 0 || pa.hordeMagBonus > 0) {
    const parts = [];
    if (pa.critDamageBonus > 0) parts.push(`+${pa.critDamageBonus} к крит. урону`);
    if (pa.hordeMagBonus > 0) parts.push(`−${pa.hordeMagBonus} Размер Орды`);
    out.push({
      critBonus: pa.critDamageBonus,
      label: `Наслаждение смертью: ${parts.join(", ")}`
    });
  }
  return out.length ? out : null;
}
powerArmourRollFxProvider.__paProviderId = "pa:roll-fx";

/**
 * Модификаторы теста Страха от особенностей силовой брони — для `sanity._rollFear`.
 * Возвращает массив `{ key, label, mod, auto }`.
 */
export function powerArmourFearMods(actor, opts = {}) {
  if (!actor) return [];
  const pa = resolveActorPowerArmour(actor, opts);
  if (!pa.historiesEnabled || !pa.active) return [];

  const out = [];
  const hasId = (id) => pa.entries.some(e => e.id === id);

  if (hasId("blood_of_those_before")) {
    out.push({
      key: "pa-before",
      label: "Силовая броня: Кровь тех, кто был здесь раньше",
      mod: 10,
      auto: true
    });
  }
  if (hasId("chosen_of_chaos")) {
    out.push({
      key: "pa-chosen",
      label: "Силовая броня: Избранный Хаоса",
      mod: 5,
      auto: true
    });
  }
  if (hasId("unvanquished")) {
    const resist = Math.max(0, 10 - (Number(pa.retreatCount) || 0));
    if (resist > 0) {
      out.push({
        key: "pa-unvanquished",
        label: pa.retreatCount > 0
          ? `Силовая броня: Непобедимый (отступл.: ${pa.retreatCount})`
          : "Силовая броня: Непобедимый",
        mod: resist,
        auto: true
      });
    }
  }
  if (pa.daemonicPresenceResist > 0) {
    out.push({
      key: "pa-warp-taint",
      label: "Силовая броня: Порча Варпа (Демоническое присутствие)",
      mod: pa.daemonicPresenceResist,
      auto: false
    });
  }

  return out;
}

/** Проверяет, дарует ли активный транс «Духа героя» талант Fearless. */
export function isPowerArmourFearless(actor, opts = {}) {
  return Boolean(resolveActorPowerArmour(actor, opts).fearless);
}

/** Идемпотентная регистрация провайдеров силовой брони в реестре `talent-mechanics.mjs`. */
export function registerPowerArmourProviders(talentMod = DEFAULT_TALENT_MOD) {
  const registered = [];
  if (!talentMod || typeof talentMod !== "object") return registered;
  if (pushProviderOnce(talentMod.TEST_MOD_PROVIDERS, powerArmourTestModProvider)) {
    registered.push("TEST_MOD_PROVIDERS");
  }
  if (pushProviderOnce(talentMod.ATTACK_CTX_PROVIDERS, powerArmourAttackCtxProvider)) {
    registered.push("ATTACK_CTX_PROVIDERS");
  }
  if (pushProviderOnce(talentMod.ROLL_FX_PROVIDERS, powerArmourRollFxProvider)) {
    registered.push("ROLL_FX_PROVIDERS");
  }
  return registered;
}
