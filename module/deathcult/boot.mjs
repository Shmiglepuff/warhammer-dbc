// module/deathcult/boot.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Книга «Ассасин и Культ Смерти» — интеграция в движок бросков (зеркало module/loyalists/boot.mjs):
//   • TEST_MOD_PROVIDERS: Darkness — My Old Friend (+20 Stealth в сумерках/дыму/темноте),
//     Creed of the Cult (Прядильщики: +10 Избегание против отмеченной цели),
//     Blood Momentum (+10 Stealth после убийства), Mortis Needles (+10 сокрытие),
//     Exsanguinator Vial (+10 Страх/Подавление);
//   • ATTACK_CTX_PROVIDERS + ROLL_FX_PROVIDERS: Anatomy of Death, Dance of Death (Удар с Хода),
//     Creed of the Cult (Сангвинарии, Палачи), Phantom Step, Severing Strike,
//     One Strike, One Death, Misericorde.
// ════════════════════════════════════════════════════════════════════════════

import { TEST_MOD_PROVIDERS, ATTACK_CTX_PROVIDERS, ROLL_FX_PROVIDERS } from "../constants/talent-mechanics.mjs";
import {
  actorHasDeathCultItem,
  hasLightShroud,
  hasDanceOfDeath,
  hasDarknessFriend,
  hasAnatomyOfDeath,
  creedDoctrineOf,
  isTwoHandedExecutionerWeapon,
  isExecutionerPistol
} from "../helpers/death-cult.mjs";

const halfUp = (n) => Math.ceil((Number(n) || 0) / 2);
const charBonus = (a, k) => Number(a?.system?.characteristics?.[k]?.bonus) || 0;

let _registered = false;

export function registerDeathCultMechanics() {
  if (_registered) return;
  _registered = true;

  // ── 1. Модификаторы тестов навыков и характеристик ────────────────────────
  TEST_MOD_PROVIDERS.push((actor, { skillKey, charKey }) => {
    if (!actor || actor.type !== "character") return [];
    const out = [];

    if (hasDarknessFriend(actor)) {
      if (skillKey === "stealth") {
        out.push({
          key: "dc-darkness-stealth",
          label: "Тень — Мой Давний Друг: сумерки, дым или темнота (также переброс провалов Stealth)",
          mod: 20,
          auto: false
        });
      }
      if (skillKey === "sleightOfHand") {
        out.push({
          key: "dc-darkness-soh",
          label: "Тень — Мой Давний Друг: переброс проваленного теста Sleight of Hand",
          mod: 0,
          auto: false,
          note: "Переброс неудачного теста Sleight of Hand"
        });
      }
    }

    if (skillKey === "stealth" && hasLightShroud(actor) && actorHasDeathCultItem(actor, /Blood\s+Momentum|Инерция\s+Казни/i, ["talent", "ability"])) {
      out.push({
        key: "dc-blood-momentum-stealth",
        label: "Инерция Казни (Лёгкий Покров): скрыться после убийства через Assassin Strike",
        mod: 10,
        auto: false
      });
    }

    const creed = creedDoctrineOf(actor);
    if ((creed === "weaver" || creed === "any") && (skillKey === "dodge" || skillKey === "parry")) {
      out.push({
        key: "dc-creed-weaver-evade",
        label: "Кредо Прядильщиков: Избегание против отмеченной цели",
        mod: 10,
        auto: false
      });
    }

    if (skillKey === "sleightOfHand" && actorHasDeathCultItem(actor, /Mortis\s+Needles|Иглы\s+Смерти/i, ["weapon"])) {
      out.push({
        key: "dc-mortis-conceal",
        label: "Иглы Смерти: сокрытие в рукавах и складках",
        mod: 10,
        auto: false
      });
    }

    if (charKey === "wp" && actorHasDeathCultItem(actor, /Exsanguinator\s+Vial|Фляга\s+Эксангвинатора/i, ["gear"])) {
      out.push({
        key: "dc-exsanguinator-wp",
        label: "Фляга Эксангвинатора (после свежей крови достойного врага): Страх и Подавление",
        mod: 10,
        auto: false
      });
    }

    return out;
  });

  // ── 2. Окно атаки (модификаторы к попаданию и галочки броска) ─────────────
  ATTACK_CTX_PROVIDERS.push((actor, weapon, { isMelee }, res) => {
    if (!actor || actor.type !== "character") return;

    const lightShroud = hasLightShroud(actor);
    const agB = charBonus(actor, "ag");
    const perB = charBonus(actor, "per");
    const wsB = charBonus(actor, "ws");
    const bsB = charBonus(actor, "bs");
    const halfAg = halfUp(agB);
    const isThrown = weapon?.system?.weaponClass === "thrown";
    const creed = creedDoctrineOf(actor);

    // Anatomy of Death / Анатомия Смерти (базовый архетип «Ассасин»)
    if (hasAnatomyOfDeath(actor)) {
      res.hit.push({
        key: "dc-anatomy-hit",
        label: "Анатомия Смерти (изучённая цель / Врасплох / Незримое): −10 штрафа Избирательной атаки",
        mod: 10,
        auto: false
      });
      res.toggles.push({
        key: "dc-anatomy",
        label: `Анатомия Смерти: удвоенная/утроенная AP цели −${perB} (не ниже базовой); при попадании раскрывает AP и T.b`
      });
    }

    // Misericorde / Мизерикорд: Выпад в сочленение или глаз → дополнительно −10 штрафа
    if (isMelee && /Misericorde|Мизерикорд/i.test(String(weapon?.name || ""))) {
      res.hit.push({
        key: "dc-misericorde-thrust",
        label: "Мизерикорд (Выпад в сочленение или глаз): дополнительно −10 штрафа Избирательной",
        mod: 10,
        auto: false
      });
    }

    // Dance of Death / Танец Смерти — Удар с Хода (Лёгкий Покров)
    if (hasDanceOfDeath(actor) && lightShroud) {
      const extraExec = (creed === "executioner" && isTwoHandedExecutionerWeapon(weapon)) ? 2 : 0;
      const penBonus = halfAg + extraExec;
      const rangedDmgNote = (!isMelee && !isThrown) ? ` и +${halfAg} Dmg` : "";
      res.toggles.push({
        key: "dc-dash-strike",
        label: `Удар с Хода (3+ м / Незримое / тыл / сверху): +${penBonus} Pen${rangedDmgNote}, −15 Избегание цели, игнор штрафов Обр. Хвата`
      });
    }

    // Creed of the Cult: Сангвинарии (Обратный хват → Tearing или Extreme 9)
    if (isMelee && (creed === "sanguinary" || creed === "any")) {
      res.toggles.push({
        key: "dc-creed-sang-rev",
        label: "Кредо Сангвинариев (клинок в Обратном Хвате): Tearing (или Extreme (9), если Tearing уже есть)"
      });
    }

    // Creed of the Cult: Палачи (одиночный прицельный выстрел в упор / Короткой на 3+ Успеха → +1d10 Dmg)
    if (!isMelee && (creed === "executioner" || creed === "any")) {
      res.toggles.push({
        key: "dc-creed-exec-shot",
        label: "Кредо Палачей: одиночный прицельный в упор/Короткой (3+ Успеха) → +1d10 Dmg (без Экстр. урона)"
      });
    }

    // Phantom Step / Шаг за Гранью (Лёгкий Покров): +20 попадание с тыла после Уклонения 4+ У
    if (lightShroud && actorHasDeathCultItem(actor, /Phantom\s+Step|Шаг\s+за\s+Гранью/i, ["talent", "ability"])) {
      res.hit.push({
        key: "dc-phantom-step",
        label: "Шаг за Гранью (после Уклонения 4+ У): атака с тыла, обход физ. щита, Удар с Хода",
        mod: 20,
        auto: false
      });
    }

    // Severing Strike / Рассекающий Удар
    if (actorHasDeathCultItem(actor, /Severing\s+Strike|Рассекающий\s+Удар/i, ["talent", "ability"])) {
      res.toggles.push({
        key: "dc-severing",
        label: `Рассекающий Удар (Избирательная в Ближнем контакте): порог Сверхброни −${perB}, игнор Скрытых Сочленений/Gorget/Head Guard, увечье локации`
      });
    }

    // One Strike, One Death / Один Удар — Одна Смерть
    if (actorHasDeathCultItem(actor, /One\s+Strike,\s*One\s+Death|Один\s+Удар\s*[—–-]\s*Одна\s+Смерть/i, ["talent", "ability"])) {
      const provenR = Math.min(7, isMelee ? wsB : bsB);
      const shieldNote = isMelee
        ? "обход Щитов-куполов (с Выпадом — и Сквозных)"
        : `снижение Силового Щита цели на −${2 * bsB} (в упор/Короткой)`;
      res.toggles.push({
        key: "dc-one-strike",
        label: `Один Удар — Одна Смерть (одиночная Избирательная): Proven (${provenR}), ${shieldNote}`
      });
    }
  });

  // ── 3. Эффекты броска атаки (урон / Pen / свойства / Избегание / Щиты) ────
  ROLL_FX_PROVIDERS.push((ctx) => {
    const { actor, weapon, isMelee, toggles = [] } = ctx || {};
    if (!actor || actor.type !== "character") return null;
    const out = [];

    const lightShroud = hasLightShroud(actor);
    const agB = charBonus(actor, "ag");
    const perB = charBonus(actor, "per");
    const wsB = charBonus(actor, "ws");
    const bsB = charBonus(actor, "bs");
    const halfAg = halfUp(agB);
    const isThrown = weapon?.system?.weaponClass === "thrown";
    const creed = creedDoctrineOf(actor);

    // Пассив Кредо Палачей: пистолеты (кроме Spray/Blast) получают свойство Precise.
    if (!isMelee && creed === "executioner" && isExecutionerPistol(weapon)) {
      out.push({
        props: [{ key: "precise" }],
        label: "Кредо Палачей: Пистолет получает Precise"
      });
    }

    // Anatomy of Death / Анатомия Смерти
    if (toggles.includes("dc-anatomy") && hasAnatomyOfDeath(actor)) {
      out.push({
        label: `Анатомия Смерти: удвоенная/утроенная AP цели −${perB} (не ниже базовой); при попадании раскрывает AP локации и T.b цели`
      });
    }

    // Dance of Death — Удар с Хода (Лёгкий Покров)
    if (toggles.includes("dc-dash-strike") && hasDanceOfDeath(actor) && lightShroud) {
      const extraExec = (creed === "executioner" && isTwoHandedExecutionerWeapon(weapon)) ? 2 : 0;
      const pen = halfAg + extraExec;
      const dmg = (!isMelee && !isThrown) ? halfAg : 0;
      const parts = [`+${pen} Pen`];
      if (dmg > 0) parts.push(`+${dmg} Dmg`);
      parts.push("−15 к Избеганию цели");
      out.push({
        pen,
        dmg,
        targetEvadeMod: -15,
        label: `Удар с Хода (${parts.join(", ")})`
      });
    }

    // Creed of the Cult — Сангвинарии (Обратный Хват)
    if (isMelee && toggles.includes("dc-creed-sang-rev") && (creed === "sanguinary" || creed === "any")) {
      const existingProps = Array.isArray(weapon?.system?.weaponProps) ? weapon.system.weaponProps : [];
      const hasTearing = existingProps.some(p => (typeof p === "string" ? p : p?.key) === "tearing");
      if (hasTearing) {
        out.push({
          props: [{ key: "extreme", rating: 9 }],
          label: "Кредо Сангвинариев (Обратный Хват): Extreme (9)"
        });
      } else {
        out.push({
          props: [{ key: "tearing" }],
          label: "Кредо Сангвинариев (Обратный Хват): Tearing"
        });
      }
    }

    // Creed of the Cult — Палачи (одиночный прицельный выстрел на 3+ Успеха → +1d10 Dmg)
    if (!isMelee && toggles.includes("dc-creed-exec-shot") && (creed === "executioner" || creed === "any")) {
      out.push({
        executionerShot: true,
        label: "Кредо Палачей (3+ Успеха в упор/Короткой): +1d10 Dmg (не вызывает Экстр. урон, не сумм. с Accurate)"
      });
    }

    // Severing Strike / Рассекающий Удар
    if (toggles.includes("dc-severing") && actorHasDeathCultItem(actor, /Severing\s+Strike|Рассекающий\s+Удар/i, ["talent", "ability"])) {
      out.push({
        label: `Рассекающий Удар: порог Сверхброни цели −${perB}, игнор Скрытых Сочленений/Gorget/Head Guard; при Пробитии Брони — увечье локации (1/Ход)`
      });
    }

    // One Strike, One Death / Один Удар — Одна Смерть
    if (toggles.includes("dc-one-strike") && actorHasDeathCultItem(actor, /One\s+Strike,\s*One\s+Death|Один\s+Удар\s*[—–-]\s*Одна\s+Смерть/i, ["talent", "ability"])) {
      const provenR = Math.max(1, Math.min(7, isMelee ? wsB : bsB));
      const shieldPen = !isMelee ? Math.max(0, 2 * bsB) : 0;
      out.push({
        props: [{ key: "proven", rating: provenR }],
        shieldRatingPenalty: shieldPen,
        label: isMelee
          ? `Один Удар — Одна Смерть: Proven (${provenR}), обход Щитов-куполов (с Выпадом — и Сквозных)`
          : `Один Удар — Одна Смерть: Proven (${provenR}), рейтинг Силового Щита цели −${shieldPen}`
      });
    }

    return out.length ? out : null;
  });
}
