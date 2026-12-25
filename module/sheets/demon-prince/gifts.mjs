// module/sheets/demon-prince/gifts.mjs
// Покупка, авто-генерация предметов и жертвование Демоническими Дарами (корбук 462–464).

import { dpGiftsFor, dpGiftCost, DP_GIFT_NOTE } from "../../constants/demon-prince.mjs";
import { MUTATION_TABLE, GOD_GIFTS, mutationItemData } from "../../constants/mutations.mjs";
import { esc } from "../../helpers/html.mjs";

const _clone = (v) => (typeof globalThis.foundry?.utils?.deepClone === "function"
  ? globalThis.foundry.utils.deepClone(v)
  : structuredClone(v));

// Дары с полной автоматизацией (создают предметы / меняют числа / дают модификаторы тестов при взятии).
// Покрывает 37 из 42 Демонических Даров (все числовые и механические; исключены сугубо
// нарративные/косметические или действующие на внешнего NPC: daemonVisage, anointed,
// godsTribune, mercyHand, fatherOfRage).
export const DP_AUTO_GIFTS = new Set([
  // Общие (16/18)
  "vitality", "daemonName", "fleshFortress", "lesserForm",
  "chaosArmour", "daemonAura", "daemonWill", "daemonFlight",
  "daemonRune", "realityAnchor", "chaosArsenal", "chaosWeapon",
  "bodySnatcher", "giftOfForm", "giftOfSpirit", "immortalMight",
  // Слаанеш (5/6)
  "ecstaticDevotion", "sirenCall", "lordOfQuickness", "soulRip", "boundlessGrace",
  // Нургл (5/6)
  "anchorOfStasis", "toolsOfDecay", "lordOfSloth", "entropyFinger", "indestructible",
  // Кхорн (5/6)
  "infernalGeneral", "obsidianStar", "beaconOfWrath", "searingGaze", "flawlessWarrior",
  // Тзинч (6/6)
  "oneWithWarp", "lordOfLies", "warpflameHalo", "darkWisdom", "sorcerousBlade", "warpDominion"
]);

// Метки характеристик (для Бессмертной Мощи / союзной хар-ки Возвышения).
export const DP_CHAR_LABELS = Object.freeze({
  ws: "Ближний бой (WS)", bs: "Стрельба (BS)", s: "Сила (S)", t: "Стойкость (T)",
  ag: "Ловкость (Ag)", int: "Интеллект (Int)", per: "Восприятие (Per)",
  wp: "Сила Воли (WP)", fel: "Общение (Fel)"
});

const CHAOS_WEAPON_FORMS = Object.freeze({
  blade:   { label: "Демонический Клинок (R)",           damageType: "rending", extraProps: [] },
  maul:    { label: "Демонический Молот (I)",            damageType: "impact",  extraProps: [] },
  polearm: { label: "Демоническая Алебарда (R, Flexible)", damageType: "rending", extraProps: [{ key: "flexible" }] }
});

export async function pickChoice(title, choices) {
  const opts = Object.entries(choices)
    .map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`)
    .join("");
  return foundry.applications.api.DialogV2.prompt({
    window: { title },
    classes: ["warhammer-dbc", "wh-holo"],
    rejectClose: false,
    content: `<label>${esc(title)}: <select name="c">${opts}</select></label>`,
    ok: { label: "Выбрать", callback: (_ev, btn) => btn.form.elements.c.value }
  }).catch(() => null);
}

// Строит предметы, создаваемые Демоническим Даром (помечены flag dpGift=giftId и dpGiftKey=def.key).
export function buildGiftItems(def, giftId, favorAtBuy, x = 0, extra = {}) {
  const opts = extra && typeof extra === "object" ? extra : {};
  const flags = { "warhammer-dbc": { dpGift: giftId, dpGiftKey: def.key } };
  const trait = (name, benefit, effects = {}, rating = null, img = "icons/svg/aura.svg", extraSys = {}) => ({
    name, type: "trait", img, flags: _clone(flags),
    system: {
      description: "", benefit, source: "Демонический Дар",
      hasRating: rating != null, rating: rating ?? 0, hasRating2: false, rating2: 0,
      effects: {
        charBonusStat: "", charBonusValue: 0, charBonuses: [], charValueBonuses: [],
        armourAll: 0, fearRating: 0, sizeMod: 0, initMod: 0, speedMod: 0, ...effects
      },
      ...extraSys
    }
  });
  const ability = (name, benefit, img = "icons/svg/aura.svg", extraSys = {}) => ({
    name, type: "ability", img, flags: _clone(flags),
    system: {
      description: "", notes: "", benefit, cost: 0,
      effects: { charBonusStat: "", charBonusValue: 0, fearRating: 0, initMod: 0 },
      god: def.god === "common" ? "" : (def.god || ""), requirement: "", specialization: "",
      testChar: "", testMod: 0, tier: 0, ...extraSys
    }
  });
  const shield = (name, ratingMax, desc, shieldType = "dome") => ({
    name, type: "forcefield", img: "icons/svg/aura.svg", flags: _clone(flags),
    system: {
      description: desc, shieldNature: "warp", shieldType, ratingMin: 1, ratingMax,
      overloadThreshold: 0, currentRating: ratingMax, isSpecialRating: false, equipped: true,
      status: "active", quality: "best", availability: 0, weight: 0
    }
  });
  const pistol = (name, extraSys, props) => ({
    name, type: "weapon", img: "icons/svg/explosion.svg", flags: _clone(flags),
    system: {
      description: "", notes: "", weaponClass: "pistol", weaponType: "psychic", range: 30,
      balance: 0, reload: "—", magazineCur: 0, magazineMax: 0, rof_single: 1, rof_semi: 0, rof_full: 0,
      damage: "", damageType: "energy", penetration: 0, quality: "best", availability: 0, weight: 0,
      attackBonus: 0, special: "Clip ∞; может использовать WS вместо BS", equipped: true,
      weaponProps: props, ...extraSys
    }
  });

  switch (def.key) {
    // ── Общие Дары ────────────────────────────────────────────────────────
    case "fleshFortress":
      return {
        items: [trait("Крепость Плоти (+1 Inf.b Хоста)",
          "Будучи в Хосте, считает свой Inf.b на 1 выше в расчёте трансформации Хоста.", {}, 1)],
        notes: ["Добавлен Трейт «Крепость Плоти» (+1 Inf.b при трансформации Хоста)."]
      };
    case "lesserForm":
      return {
        items: [trait("Малая Форма (Размер ±1)",
          "В Истинной Форме или Вселении: полным действием уменьшить свой Размер на 1 или вернуть обратно (макс. 2, мин. −2). В Хосте — до естественного Размера Хоста.")],
        notes: ["Добавлен Трейт «Малая Форма» (смена Размера на 1 полным действием)."]
      };
    case "chaosArmour": {
      const modLabel = { spikes: "Шипы", reflec: "Отражающая", ceramite: "Керамит", ablative: "Аблативная" }[opts.armourMod] || "Керамит";
      return {
        items: [{
          name: `Броня Хаоса (${modLabel})`, type: "armor", img: "icons/svg/shield.svg", flags: _clone(flags),
          system: {
            description: `Соткана из энергий Варпа (Daemonic Armament). Модификация: ${modLabel}. Смена модификации — свободное действие + Очко Бесчестия.`,
            notes: "", armorType: "power", stacks: false, maxAgility: 100, equipped: true,
            head: 12, body: 12, leftArm: 12, rightArm: 12, leftLeg: 12, rightLeg: 12,
            quality: "best", availability: 0, weight: 0, properties: [], strengthBonus: 0, wpBonus: 0
          }
        }],
        notes: [`Создана Броня Хаоса 12/12/12/12 (${modLabel}).`]
      };
    }
    case "daemonAura":
      return {
        items: [shield("Демоническая Аура", 30, "Не перегружающийся сквозной чародейский щит 1-30. Вкл/выкл свободным действием.", "through")],
        notes: ["Создан щит «Демоническая Аура» 1-30 (сквозной, не перегружается)."]
      };
    case "daemonWill":
      return {
        items: [trait("Демоническая Воля (+10×Фавор)",
          "+10 на все тесты Демонического Владычества (подчинение демонов и против чужого подчинения) за каждый непотраченный пункт Фавора.")],
        notes: ["Добавлен Трейт «Демоническая Воля» (+10 × текущий Фавор к тестам Демонического Владычества)."]
      };
    case "daemonFlight":
      return {
        items: [trait("Flyer (2×A.b)", "Трейт Flyer: скорость полёта = 2×A.b. Крылья декоративны и для полёта не нужны.", { flyerAgMult: 2 }, 2, "icons/svg/wing.svg")],
        notes: ["Добавлен Трейт Flyer (2×A.b)."]
      };
    case "daemonRune":
      return {
        items: [ability("Демоническая Руна",
          "Раз за бой или сцену: потратить 1 Очко Бесчестия, чтобы полностью нивелировать одно попадание (после Избеганий и щитов).")],
        notes: ["Добавлена способность «Демоническая Руна» (1/бой: 1 ОБ — отмена попадания)."]
      };
    case "chaosArsenal":
      return {
        items: [trait("Арсенал Хаоса",
          "Всё демоническое стрелковое оружие получает три магазина (как «Селектор Патронов»), с 4-м режимом — стандартные патроны без траты. 1 Очко Бесчестия заполняет магазин копией оставшихся патронов.")],
        notes: ["Добавлен Трейт «Арсенал Хаоса» (3 магазина + бесконечные стандартные патроны)."]
      };
    case "chaosWeapon": {
      const form = CHAOS_WEAPON_FORMS[opts.weaponKind] || CHAOS_WEAPON_FORMS.blade;
      const wb = Math.max(0, Number(opts.wpBonus) || 0);
      const dmg = wb > 0 ? `2d10+${wb}` : "2d10";
      return {
        items: [{
          name: `Оружие Хаоса — ${form.label}`, type: "weapon", img: "icons/svg/sword.svg", flags: _clone(flags),
          system: {
            description: "Соткано из чистой воли (Daemonic Armament). Считается Демоническим Оружием, питающимся силой самого Принца (уже включает +1 кубик от Могущества Принца и +W.b к Dmg/Pen).",
            notes: "", weaponClass: "melee", weaponType: "Демоническое", range: 0,
            balance: 0, reload: "—", magazineCur: 0, magazineMax: 0, rof_single: 0, rof_semi: 0, rof_full: 0,
            damage: dmg, damageType: form.damageType, penetration: wb, quality: "best", availability: 0, weight: 0,
            attackBonus: 0,
            special: "Daemonic Armament; +W.b к Dmg/Pen; игнорирует T.b и иммунитеты Daemonic/Stuff of Nightmares; призыв/развоплощение",
            equipped: true,
            weaponProps: [{ key: "reinforced" }, ...form.extraProps]
          }
        }],
        notes: [`Создано «Оружие Хаоса» (${form.label}, ${dmg}, Pen ${wb}, Reinforced).`]
      };
    }
    case "bodySnatcher":
      return {
        items: [
          trait("Phase / Фазирование", "В Истинной Форме: Трейт Phase (смена фазы; неуязвим для обычного оружия в эфирной фазе)."),
          trait("Possession / Одержимость", "В Истинной Форме: Трейт Possession. Проведя 24 часа в захваченном теле, может трансформировать его в полноценный Демонхост.")
        ],
        notes: ["Добавлены Трейты Phase и Possession (Похититель Тел)."]
      };
    case "giftOfForm": {
      const mutName = String(opts.mutationName || "").trim();
      if (!mutName) {
        return {
          items: [trait("Дар Формы (мутация не выбрана)",
            "Выбрать одну мутацию 1–100 (и субмутацию; не субмутации других Богов).")],
          notes: ["Дар Формы записан (выберите мутацию 1–100)."]
        };
      }
      const mutData = _clone(mutationItemData(mutName));
      delete mutData.folder;
      delete mutData.folderParent;
      mutData.flags = { ...(mutData.flags || {}), ..._clone(flags) };
      return {
        items: [mutData],
        notes: [`Добавлена мутация «${mutName}» (Дар Формы).`]
      };
    }
    case "giftOfSpirit": {
      const gName = String(opts.giftName || "").trim();
      const gGod = String(opts.giftGod || "").trim();
      if (!gName) {
        return {
          items: [trait("Дар Духа (дар не выбран)",
            "Выбрать один дар-мутацию из списка своего Бога.")],
          notes: ["Дар Духа записан (выберите дар-мутацию своего Бога)."]
        };
      }
      const giftData = _clone(mutationItemData(gName, gGod));
      delete giftData.folder;
      delete giftData.folderParent;
      giftData.flags = { ...(giftData.flags || {}), ..._clone(flags) };
      return {
        items: [giftData],
        notes: [`Добавлен Дар Бога «${gName}» (Дар Духа).`]
      };
    }
    case "immortalMight": {
      const stat = opts.stat || "s";
      const lbl = DP_CHAR_LABELS[stat] || stat;
      return {
        items: [trait(`Unnatural ${lbl} (+${x})`,
          `Сверхъестественная характеристика: +${x} к ${lbl}.b (бонусные Успехи). Повтор для той же характеристики заменяет старый.`,
          { charBonuses: [{ stat, value: x }] }, x)],
        notes: [`Unnatural ${lbl} (+${x}) применён (движок считает бонус).`]
      };
    }

    // ── Слаанеш ───────────────────────────────────────────────────────────
    case "ecstaticDevotion":
      return {
        items: [trait("Экстатическая Преданность (Миньоны ×2)",
          "Удваивает максимальное количество Миньонов. Может призывать демонов других Богов как Миньонов, но их Лояльность −20.")],
        notes: ["Добавлен Трейт «Экстатическая Преданность» (лимит Миньонов ×2)."]
      };
    case "sirenCall":
      return {
        items: [trait("Зов Сирены (+40 Charm)",
          "+40 на тесты Charm. Действием: встречный Charm+0 vs W+0 (как психосила) — при победе цель на Успехи раундов не может атаковать Принца.",
          { testMods: [{ skill: ["charm"], mod: 40, auto: true, when: "Зов Сирены" }] }, 40)],
        notes: ["Добавлен Трейт «Зов Сирены» (+40 к тестам Charm)."]
      };
    case "lordOfQuickness":
      return {
        items: [trait("Повелитель Живости (+полудействие Движения)",
          "Дополнительное полудействие только на Движение (можно комбинировать с обычным полудействием для полного действия). Два Хода подряд — разные действия Движения.")],
        notes: ["Добавлен Трейт «Повелитель Живости» (+полудействие Движения)."]
      };
    case "soulRip":
      return {
        items: [pistol("Вырывание Души — Siphon Soul",
          { weaponType: "psychic", range: 30, damage: "3d10", penetration: 0, description: "Пистолет-душелов Слаанеш: вырывает душу и вручает её Богу." },
          [{ key: "independent" }, { key: "shocking" }, { key: "tearing" }, { key: "warpWeapon" }])],
        notes: ["Создано оружие «Siphon Soul» (3d10 E, Pen 0, Clip ∞)."]
      };
    case "boundlessGrace":
      return {
        items: [trait("Безграничная Грация",
          "Критический Успех на Уклонении восстанавливает одну Реакцию. Критическое Попадание рукопашной атакой даёт ещё одну базовую рукопашную атаку тем же оружием.")],
        notes: ["Добавлен Трейт «Безграничная Грация» (Крит Уклонения → +1 Реакция; Крит рукопашной → доп. атака)."]
      };

    // ── Нургл ─────────────────────────────────────────────────────────────
    case "anchorOfStasis":
      return {
        items: [trait("Якорь Неизменности (+40 против изменения формы)",
          "+40 на все тесты против психосил, демонических даров и сверхъестественных эффектов, влияющих на физическую форму. Действием: аура 7м, подавляющая изменение местности.",
          { testMods: [{ char: ["t", "wp"], mod: 40, auto: false, when: "против психосил, даров и эффектов, влияющих на физическую форму" }] }, 40)],
        notes: ["Добавлен Трейт «Якорь Неизменности» (+40 против изменения физической формы)."]
      };
    case "toolsOfDecay":
      return {
        items: [trait("Орудия Разложения",
          "Всё рукопашное оружие покрывается некротической слизью: свойства Felling (2), Toxic (2) и Rad (2d10).",
          {}, null, "icons/svg/poison.svg",
          { weaponProps: [{ key: "felling", rating: 2 }, { key: "toxic", rating: 2 }, { key: "rad", rating: "2d10" }] })],
        notes: ["Добавлен Трейт «Орудия Разложения» (рукопашное оружие: Felling 2, Toxic 2, Rad 2d10)."]
      };
    case "lordOfSloth":
      return {
        items: [trait("Повелитель Праздности (реген Inf.b Ран)",
          "Восстанавливает Inf.b Ран, если начинает Ход, не потратив ни одной Реакции с конца предыдущего Хода, при условии что подвергался атакам.")],
        notes: ["Добавлен Трейт «Повелитель Праздности» (восстановление Inf.b Ран без траты Реакций)."]
      };
    case "entropyFinger":
      return {
        items: [trait("Перст Энтропии",
          "Живой персонаж, начинающий Ход в Захвате с Принцем, проходит тест T+0 или умирает (3+ Провала — прах). Полным действием: до 7м³ предмета/выкл. машины в прах.")],
        notes: ["Добавлен Трейт «Перст Энтропии» (Захват: T+0 или смерть)."]
      };
    case "indestructible":
      return {
        items: [
          trait("Size (+1) / Неуничтожимый", "Туша разбухает: +1 к Размеру.", { sizeMod: 1 }, 1),
          trait("Regeneration (7)", "Регенерация (7): авто-восстановление Ран без тестов в начале Хода.", { regen: 7 }, 7),
          trait("Бремя Колосса (−15 A)", "Масса лишает подвижности: −15 к Ловкости; теряет способность к полёту, если была.",
            { charValueBonuses: [{ stat: "ag", value: -15 }] })
        ],
        notes: ["Неуничтожимый: Size +1, Regeneration (7), A −15 применены."]
      };

    // ── Кхорн ─────────────────────────────────────────────────────────────
    case "infernalGeneral":
      return {
        items: [trait("Инфернальный Генерал",
          "Удваивает Успехи на тесты Командования для приказов атаковать. Приказы возможны даже в Ярости; +30 для приказов другим персонажам в Ярости.",
          {
            testMods: [
              { skill: ["command"], mod: 0, degX2: true, auto: false, when: "приказы атаковать (Успехи ×2)" },
              { skill: ["command"], mod: 30, auto: false, when: "приказы другим персонажам в Ярости" }
            ]
          })],
        notes: ["Добавлен Трейт «Инфернальный Генерал» (Командование: Успехи ×2 на атаку, +30 в Ярости)."]
      };
    case "obsidianStar":
      return {
        items: [trait("Обсидиановая Звезда (+40 против психосил)",
          "Аура отрицания магии радиусом Inf.b×4 м. Псайкеры в ауре: тPR вдвое (окр.▲), оружие теряет Force, нельзя нацеливать психосилы на Принца. Все существа в ауре: +40 на встречные тесты против психосил.",
          { testMods: [{ char: ["wp", "t", "ag", "s", "int", "per", "fel"], mod: 40, auto: false, when: "встречный тест против психосил (Обсидиановая Звезда)" }] }, 40)],
        notes: ["Добавлен Трейт «Обсидиановая Звезда» (аура Inf.b×4м, +40 против психосил)."]
      };
    case "beaconOfWrath":
      return {
        items: [trait("Светоч Гнева (аура 8м)",
          "Аура ярости 8м (вкл/выкл полудействием). Не в Ярости — W+0 или Ярость без выхода в ауре. Персонажи в Ярости в ауре перебрасывают тесты WS, S и T.")],
        notes: ["Добавлен Трейт «Светоч Гнева» (аура 8м: Ярость, переброс WS/S/T)."]
      };
    case "searingGaze":
      return {
        items: [pistol("Пылающий Взор — Searing Gaze",
          { weaponType: "melta", range: 120, damage: "2d10+16", penetration: 8, description: "Пламя гнева Кхорна в глазницах." },
          [{ key: "felling", rating: 4 }, { key: "flame" }, { key: "independent" }, { key: "melta" }, { key: "recharge" }])],
        notes: ["Создано оружие «Searing Gaze» (2d10+16 E, Pen 8, Felling 4)."]
      };
    case "flawlessWarrior":
      return {
        items: [trait("Безупречный Воин (+1 ОБ/Ход)",
          "1 дополнительное Очко Бесчестия, тратится только на улучшение рукопашной атаки. Восстанавливается в начале каждого Хода.", {}, 1)],
        notes: ["Добавлен Трейт «Безупречный Воин» (+1 боевое Очко Бесчестия каждый Ход на рукопашную атаку)."]
      };

    // ── Тзинч ─────────────────────────────────────────────────────────────
    case "oneWithWarp":
      return {
        items: [trait("Един с Варпом",
          "Автоматически проходит тесты пси-чутья и тесты Знаний для понимания пси-чутья с Критическими Успехами.")],
        notes: ["Добавлен Трейт «Един с Варпом» (авто-Крит на Пси-чутьё и связанные Знания)."]
      };
    case "lordOfLies":
      return {
        items: [trait("Повелитель Лжи (+40 Deceive)",
          "+40 на все тесты Deceive. 1 Очко Бесчестия: до I.b часов психосилы, ритуалы и сверхъестественные способности не засекают его как демона.",
          { testMods: [{ skill: ["deceive"], mod: 40, auto: true, when: "Повелитель Лжи" }] }, 40)],
        notes: ["Добавлен Трейт «Повелитель Лжи» (+40 к тестам Deceive)."]
      };
    case "warpflameHalo": {
      const rmax = 10 * Math.max(1, favorAtBuy);
      const haloShield = shield("Нимб Варп-Пламени", rmax, `Не перегружающийся чародейский щит-купол 1-${rmax} (10×текущий Фавор). Пока активен — все рукопашные атаки получают Flame.`);
      haloShield.flags["warhammer-dbc"].dpGiftKey = "warpflameHalo";
      return {
        items: [haloShield],
        notes: [`Создан щит «Нимб Варп-Пламени» 1-${rmax}.`]
      };
    }
    case "darkWisdom":
      return {
        items: [trait("Тёмная Мудрость",
          "Уменьшает вдвое (окр.▲) требуемый банк Успехов для любого длительного исследования.")],
        notes: ["Добавлен Трейт «Тёмная Мудрость» (банк Успехов исследований ÷2 ↑)."]
      };
    case "sorcerousBlade":
      return {
        items: [trait("Чародейский Клинок (Force)",
          "Всё поглощённое рукопашное оружие и естественное оружие получает свойство Force.",
          {}, null, "icons/svg/sword.svg",
          { weaponProps: [{ key: "force" }] })],
        notes: ["Добавлен Трейт «Чародейский Клинок» (свойство Force на рукопашное и естественное оружие)."]
      };
    case "warpDominion":
      return {
        items: [ability("Власть над Варпом",
          "1 Очко Бесчестия: два дополнительных полудействия только на манифестацию или использование психосил (могут быть атаками и концентрациями сверх обычных).")],
        notes: ["Добавлена способность «Власть над Варпом» (1 ОБ → +2 полудействия на психосилы)."]
      };
  }
  return { items: [] };
}

export async function buyDemonPrinceGift(sheet, ev) {
  const actor = sheet.actor;
  const key = ev.currentTarget.closest("[data-gift]")?.dataset.gift;
  const godKey = actor.system.allegiance || "undivided";
  const def = dpGiftsFor(godKey).find(g => g.key === key);
  if (!def) return;

  const gifts = foundry.utils.deepClone(actor.system.dp?.gifts || []);
  const owned = gifts.filter(g => g.key === key).length;
  if (def.unique && owned) return ui.notifications.warn("Этот Дар можно взять только один раз.");
  let cost = dpGiftCost(def, owned);
  let x = 0;

  if (def.variable) {
    const rawX = Number(await foundry.applications.api.DialogV2.prompt({
      window: { title: def.label },
      classes: ["warhammer-dbc", "wh-holo"],
      rejectClose: false,
      content: `<p>${esc(def.text)}</p><label>X (Фавор): <input type="number" name="x" value="1" min="1" step="1" autofocus/></label>`,
      ok: { label: "Взять дар", callback: (_ev, btn) => btn.form.elements.x.value }
    }).catch(() => 0));
    x = Math.floor(rawX);
    if (!Number.isInteger(x) || x < 1) return;
    cost = x;
  }

  const extra = {};
  if (def.key === "immortalMight") {
    extra.stat = await pickChoice("Бессмертная Мощь — Характеристика", DP_CHAR_LABELS);
    if (!extra.stat) return;
  }
  if (def.key === "chaosArmour") {
    extra.armourMod = await pickChoice("Броня Хаоса — модификация",
      { spikes: "Шипы", reflec: "Отражающая", ceramite: "Керамит", ablative: "Аблативная" });
    if (!extra.armourMod) return;
  }
  if (def.key === "chaosWeapon") {
    extra.weaponKind = await pickChoice("Оружие Хаоса — форма",
      Object.fromEntries(Object.entries(CHAOS_WEAPON_FORMS).map(([k, v]) => [k, v.label])));
    if (!extra.weaponKind) return;
    extra.wpBonus = Math.max(0, Number(actor.system.characteristics?.wp?.bonus) || 0);
  }
  if (def.key === "giftOfForm") {
    const mutChoices = Object.fromEntries(
      MUTATION_TABLE
        .filter(([lo, hi]) => lo >= 1 && hi <= 100)
        .map(([lo, hi, name]) => [name, `${lo === hi ? lo : `${lo}–${hi}`} — ${name}`])
    );
    extra.mutationName = await pickChoice("Дар Формы — Мутация (1–100)", mutChoices);
    if (!extra.mutationName) return;
  }
  if (def.key === "giftOfSpirit") {
    const godEntry = GOD_GIFTS[godKey];
    let giftChoices;
    if (godEntry) {
      giftChoices = Object.fromEntries(
        godEntry.gifts.map(g => [`${godKey}|${g.name}`, `${g.range} — ${g.name}`])
      );
    } else {
      giftChoices = Object.fromEntries(
        Object.entries(GOD_GIFTS).flatMap(([gk, gd]) =>
          gd.gifts.map(g => [`${gk}|${g.name}`, `[${gd.label}] ${g.range} — ${g.name}`])
        )
      );
    }
    const picked = await pickChoice("Дар Духа — Дар Бога", giftChoices);
    if (!picked) return;
    const [gGod, ...rest] = picked.split("|");
    extra.giftGod = gGod;
    extra.giftName = rest.join("|");
  }

  const favor = Math.max(0, Number(actor.system.dp?.favor) || 0);
  if (favor < cost) return ui.notifications.warn(`Недостаточно Фавора: нужно ${cost}, есть ${favor}.`);

  const giftId = foundry.utils.randomID();
  let removeItemIds = [];
  if (def.key === "immortalMight") {
    const prior = gifts.filter(g => g.key === "immortalMight" && g.stat === extra.stat);
    removeItemIds = actor.items
      .filter(i => prior.some(p => i.getFlag("warhammer-dbc", "dpGift") === p.id)).map(i => i.id);
    for (const p of prior) { const ix = gifts.indexOf(p); if (ix >= 0) gifts.splice(ix, 1); }
  }

  const entry = { id: giftId, key: def.key, god: def.god, name: def.label, paid: cost, x, noSacrifice: !!def.noSacrifice };
  if (def.key === "immortalMight") entry.name = `Бессмертная Мощь: Unnatural ${DP_CHAR_LABELS[extra.stat]}`;
  if (def.key === "giftOfForm" && extra.mutationName) entry.name = `Дар Формы: ${extra.mutationName}`;
  if (def.key === "giftOfSpirit" && extra.giftName) entry.name = `Дар Духа: ${extra.giftName}`;
  if (extra.stat) entry.stat = extra.stat;
  gifts.push(entry);
  const upd = { "system.dp.gifts": gifts, "system.dp.favor": favor - cost };

  const notes = [];
  let woundsDelta = 0;
  if (def.key === "vitality")      { woundsDelta = 10; notes.push("Максимум Ран +10."); }
  if (def.key === "indestructible") { woundsDelta = 20; notes.push("+1 Размер, +20 Ран, Regeneration (7), −15 A, теряет полёт."); }
  if (woundsDelta) {
    entry.woundsDelta = woundsDelta;
    const baseMax = Number(actor._source?.system?.wounds?.max ?? actor.system.wounds?.max) || 0;
    upd["system.wounds.max"] = baseMax + woundsDelta;
  }
  if (def.key === "daemonName") {
    const inf = actor.system.characteristics?.inf ?? {};
    if ((inf.total ?? 0) < 100) upd["system.characteristics.inf.base"] = (Number(inf.base) || 0) + Math.min(5, 100 - (inf.total ?? 0));
    upd["system.dp.syllables"] = (Number(actor.system.dp?.syllables) || 0) + 1;
    notes.push("Бесчестие +5 (до 100), +1 слог Истинного Имени. Эффекты, использовавшие старое Имя, разорваны.");
  }

  const built = buildGiftItems(def, giftId, Math.max(0, favor - cost), x, extra);
  (built.notes || []).forEach(n => notes.push(n));

  if (removeItemIds.length) await actor.deleteEmbeddedDocuments("Item", removeItemIds);
  await actor.update(upd);
  if (built.items?.length) await actor.createEmbeddedDocuments("Item", built.items);

  await sheet._dpCard(`⛧ ДАР ${def.god === "common" ? "ХАОСА" : esc(sheet._god.gen.toUpperCase())} — ${esc(def.label)}${x ? ` (X=${x})` : ""}`, [
    `<i>${esc(DP_GIFT_NOTE)}</i>`,
    esc(def.text),
    `Потрачено Фавора: <b>${cost}</b>. Остаток: <b>${favor - cost}</b>.`,
    ...notes.map(n => `<b>${esc(n)}</b>`)
  ]);
}

export async function sacrificeDemonPrinceGift(sheet, ev) {
  const actor = sheet.actor;
  const id = ev.currentTarget.closest("[data-gift-id]")?.dataset.giftId;
  const gifts = foundry.utils.deepClone(actor.system.dp?.gifts || []);
  const idx = gifts.findIndex(g => g.id === id);
  if (idx < 0) return;
  const gift = gifts[idx];
  if (gift.noSacrifice) return ui.notifications.warn("Этим даром нельзя жертвовать — лишь Бог-патрон может отнять его.");

  const ok = await foundry.applications.api.DialogV2.confirm({
    window: { title: "Жертвование даром" },
    classes: ["warhammer-dbc", "wh-holo"],
    rejectClose: false,
    content: `<p>Пожертвовать даром <b>${esc(gift.name)}</b>? Вернётся половина (окр.▼) потраченного Фавора (${Math.floor((gift.paid || 0) / 2)}), но Фавор не поднимется выше 5.</p>`
  }).catch(() => false);
  if (!ok) return;

  gifts.splice(idx, 1);
  const favor = Math.max(0, Number(actor.system.dp?.favor) || 0);
  const refund = Math.floor((gift.paid || 0) / 2);
  const newFavor = favor >= 5 ? favor : Math.min(5, favor + refund);
  const upd = { "system.dp.gifts": gifts, "system.dp.favor": newFavor };

  if (gift.woundsDelta) {
    const wm = Number(actor._source?.system?.wounds?.max ?? actor.system.wounds?.max) || 0;
    upd["system.wounds.max"] = Math.max(0, wm - gift.woundsDelta);
  }

  const itemIds = actor.items.filter(i => i.getFlag("warhammer-dbc", "dpGift") === gift.id).map(i => i.id);
  if (itemIds.length) await actor.deleteEmbeddedDocuments("Item", itemIds);

  await actor.update(upd);
  await sheet._dpCard(`🕯 ЖЕРТВОВАНИЕ — ${esc(gift.name)}`, [
    "Дар растворяется в эфире за считанные минуты единения с Богом.",
    `Возвращено Фавора: <b>${newFavor - favor}</b> (половина от ${gift.paid || 0}, окр.▼, не выше 5 текущего).`
  ]);
}
