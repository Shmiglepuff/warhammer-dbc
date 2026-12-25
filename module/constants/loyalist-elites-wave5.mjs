// module/constants/loyalist-elites-wave5.mjs
// ═════════════════════════════════════════════════════════════════════════════
//  Wave 5A (чистый L1 — ТОЛЬКО импорты из ./ внутри module/constants/):
//   1. WAVE5_ENGINE_SPEND_UPGRADES + enrichLoyalEnginesWave5(rawEngines) —
//      механическое обновление всех 19 текстовых и 26 частичных элитных
//      двигателей Лоялистов (100 кнопок → 147/147 кнопок в 52/52 двигателях
//      имеют декларативный fx или выделенный action-обработчик).
//   2. LOYALIST_ELITE_WAVE5_SPECS + чистый L1 рантайм-API для 11 топовых
//      элитных архетипов Лоялистов и Механикум («Книга Трона Revised», гл. III):
//        • Ветеран Караула Смерти   • Магос Кибернетика   • Магос Доминус
//        • Магос Редуктор           • Детектив            • Астропат-Трансцендент
//        • Имагифер                 • Канонисса           • Крестоносец
//        • Виндикар                 • Щит-Капитан
//  Ноль кириллических \b / \w в регулярных выражениях.
// ═════════════════════════════════════════════════════════════════════════════

import { specialtyMatches } from "./skills.mjs";

const NS = "warhammer-dbc";

// ── Чистые вспомогательные функции ───────────────────────────────────────────

const _NORM_CACHE = new Map();
const _NORM_CACHE_MAX = 2048;

function _norm(raw) {
  if (typeof raw === "string") {
    const hit = _NORM_CACHE.get(raw);
    if (hit !== undefined) return hit;
    const res = raw
      .replace(/[\u2018\u2019\u201A\u201B\u0060\u00B4]/g, "'")
      .replace(/ё/gi, "е")
      .replace(/[–—−]/g, "-")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
    if (_NORM_CACHE.size >= _NORM_CACHE_MAX) _NORM_CACHE.clear();
    _NORM_CACHE.set(raw, res);
    return res;
  }
  if (raw == null) return "";
  return _norm(String(raw));
}

function _getFlag(actor, key) {
  if (!actor || !key) return undefined;
  if (typeof actor.getFlag === "function") return actor.getFlag(NS, key);
  return actor.flags?.[NS]?.[key];
}

function _actorItems(actor) {
  const raw = actor?.items;
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  if (Array.isArray(raw.contents)) return raw.contents;
  if (typeof raw.values === "function") return [...raw.values()];
  return [...raw];
}

function _charBonus(actor, key) {
  const c = actor?.system?.characteristics?.[key];
  if (!c) return 0;
  if (c.bonus !== undefined && c.bonus !== null && Number.isFinite(Number(c.bonus))) {
    return Math.max(0, Number(c.bonus));
  }
  return Math.max(0, Math.floor((Number(c.total ?? c.value ?? c.base) || 0) / 10));
}

function _basePsyRating(actor) {
  const r = Number(actor?.system?.psyker?.rating ?? actor?.system?.psyker?.baseRating ?? 0);
  return Number.isFinite(r) && r > 0 ? Math.floor(r) : 0;
}

function _corValue(actor) {
  return Math.max(0, Number(actor?.system?.corruption?.value) || 0);
}

function _actorElites(actor) {
  const sys = actor?.system;
  if (!sys) return [];
  const a1 = sys.eliteArchetype;
  const a2 = sys.elite;
  const a3 = sys.eliteArchetypes;
  const a4 = sys.elites;
  const has3 = Array.isArray(a3) && a3.length > 0;
  const has4 = Array.isArray(a4) && a4.length > 0;
  if (!a1 && !a2 && !has3 && !has4) return [];
  const out = [];
  const push = (v) => {
    if (!v) return;
    const raw = typeof v === "string" ? v : v?.name || v?.id || "";
    if (!raw) return;
    const s = _norm(raw);
    if (s && !out.includes(s)) out.push(s);
  };
  if (a1) push(a1);
  if (a2) push(a2);
  if (has3) {
    for (let i = 0; i < a3.length; i++) push(a3[i]);
  }
  if (has4) {
    for (let i = 0; i < a4.length; i++) push(a4[i]);
  }
  return out;
}

function _hasItem(actor, rx, types = null) {
  for (const it of _actorItems(actor)) {
    if (!it || it.system?.disabled) continue;
    if (types && !types.includes(it.type)) continue;
    if (rx.test(_norm(it.name))) return true;
  }
  return false;
}

function _hasTalent(actor, rx) {
  return _hasItem(actor, rx, ["talent", "ability"]);
}

function _hasTrait(actor, rx) {
  return _hasItem(actor, rx, ["trait", "ability"]);
}

function _hasEquippedArmor(actor, rx) {
  return _actorItems(actor).some(
    i => i?.type === "armor" && i.system?.equipped && rx.test(_norm(i.name))
  );
}

function _hasEquippedShield(actor, rx = null) {
  return _actorItems(actor).some(i => {
    if (!i || i.system?.disabled) return false;
    const isShield = i.system?.weaponType === "shield"
      || /щит|shield|scutum|эгида/i.test(_norm(i.name));
    if (!isShield) return false;
    if (i.system?.equipped === false) return false;
    return !rx || rx.test(_norm(i.name));
  });
}

function _engineModeOf(actor, eliteName) {
  const map = _getFlag(actor, "lengMap");
  const sk = String(eliteName || "").replace(/\./g, "_").trim();
  if (map && typeof map === "object" && Object.prototype.hasOwnProperty.call(map, sk) && map[sk]?.mode !== undefined) {
    return Math.max(0, Number(map[sk].mode) || 0);
  }
  const list = _actorElites(actor);
  if (list[0] === _norm(eliteName)) {
    const legacy = _getFlag(actor, "lengMode");
    if (legacy !== undefined && legacy !== null) return Math.max(0, Number(legacy) || 0);
  }
  return -1;
}

function _lengState(actor, key) {
  const st = _getFlag(actor, "lengState");
  return st && typeof st === "object" ? st[key] : undefined;
}

function _tacticChoice(actor, tacticId) {
  const tac = _getFlag(actor, "loyalTactics");
  return tac && typeof tac === "object" ? tac[tacticId]?.choice : undefined;
}

function _weaponHay(weapon) {
  if (!weapon) return "";
  const s = weapon.system || {};
  return _norm(`${weapon.name || ""} ${s.weaponType || ""} ${s.weaponClass || ""} ${s.special || ""} ${s.profileLabel || ""}`);
}

function _isBoltOrWatchShotgun(w) {
  if (!w) return false;
  const wc = _norm(w.system?.weaponClass);
  if (wc === "heavy") return false;
  const wt = _norm(w.system?.weaponType);
  const hay = _weaponHay(w);
  return wt === "bolt" || hay.includes("болт") || hay.includes("bolt")
    || /дробовик\s+(?:караула|вахты)|(?:deathwatch|watch)\s+shotgun/i.test(hay);
}

function _isExitusWeapon(w) {
  if (!w) return false;
  return /экзитус|exitus/i.test(_weaponHay(w));
}

function _isTrinityWeapon(w) {
  if (!w) return false;
  const wt = _norm(w.system?.weaponType);
  const hay = _weaponHay(w);
  return ["bolt", "flame", "melta"].includes(wt)
    || /болт|огнем|мельт|bolt|flame|melta/i.test(hay);
}

function _isSwordOrEviscerator(w) {
  if (!w) return false;
  return /меч|клинок|эвисцератор|sword|blade|eviscerator/i.test(_weaponHay(w));
}

function _isShieldWeapon(w) {
  if (!w) return false;
  return _norm(w.system?.weaponType) === "shield" || /щит|shield|scutum/i.test(_weaponHay(w));
}

function _isExplosiveOrSiegeWeapon(w) {
  if (!w) return false;
  const wt = _norm(w.system?.weaponType);
  const hay = _weaponHay(w);
  const props = Array.isArray(w.system?.weaponProps) ? w.system.weaponProps : [];
  const hasProp = props.some(p => ["blast", "melta", "ordnance", "wrecker"].includes(_norm(typeof p === "string" ? p : p?.key)));
  return hasProp || ["melta", "launcher", "rocket", "grenade", "explosive"].includes(wt)
    || /мельт|бомб|подрыв|гранат|ракет|орднанс|melta|demolition|ordnance|blast/i.test(hay);
}

function _makeModRow(key, talent, label, {
  mod = 0, adv = false, dis = false, deg = 0, degX2 = false, auto = false, group = "", note = ""
} = {}) {
  return { key, talent, label, mod, adv, dis, deg, degX2, auto, group, note };
}

// ═════════════════════════════════════════════════════════════════════════════
// 1. WAVE5_ENGINE_SPEND_UPGRADES — механические fx/action для 100 кнопок
//    (все 19 текстовых + 26 частичных элитных двигателей → 147/147 кнопок)
// ═════════════════════════════════════════════════════════════════════════════

export const WAVE5_ENGINE_SPEND_UPGRADES = Object.freeze({
  // ── Астартес и Кустодес ────────────────────────────────────────────────────
  "Паладин Серых Рыцарей": Object.freeze({
    "Заклепать Разрыв (1+ Оттиск)": Object.freeze({ action: "w5_paladin_seal_rift" }),
    "Отражённый Шторм (Реакция, 1+ Оттиск)": Object.freeze({ action: "w5_paladin_reflected_storm" }),
    "Изгнание по Имени (Слог 3)": Object.freeze({ action: "w5_paladin_banish_name" })
  }),
  "Ветеран Караула Смерти": Object.freeze({
    "Смена Протокола Вахты": Object.freeze({ action: "w5_watch_protocol" }),
    "Зарядить спецмагазин (−1)": Object.freeze({ action: "w5_watch_ammo" }),
    "Слабое Звено (1/сцена)": Object.freeze({
      fx: {
        attackMod: { hit: 0, calledShotReduce: 20 },
        ae: {
          name: "Слабое Звено (Ксено-Досье)",
          rounds: 10,
          testMods: [{ scope: "attack", mod: 0, label: "Избирательные атаки без штрафа по виду из Ксено-Досье" }],
          specialTags: ["calledShotFree"]
        },
        stateFlag: { key: "watchWeakLinkUsed", mode: "set", value: true }
      }
    })
  }),
  "Чемпион Императора": Object.freeze({
    "Круг Суда (Поединок)": Object.freeze({ action: "w5_circle_of_judgement" }),
    "Восстановить поле после перегрузки": Object.freeze({
      fx: {
        stateFlag: { key: "armourOfFaithOverload", mode: "set", value: false },
        ae: {
          name: "Доспех Веры (поле 1–35)",
          rounds: 10,
          forceFieldRating: 35,
          changes: [{ key: "wda.forceField", value: 35, mode: 4 }]
        }
      }
    }),
    "Сбросить маятник (при отступлении)": Object.freeze({
      fx: {
        resetZero: true,
        stateFlag: { key: "armourOfFaithStep", mode: "set", value: 0 }
      }
    })
  }),
  "Терминатор Первой Роты": Object.freeze({
    "Неумолимый Шаг": Object.freeze({
      fx: {
        ae: {
          name: "Неумолимый Шаг (Живой заслон)",
          toggle: true,
          changes: [{ key: "wda.armour.all", value: 2 }],
          testMods: [{ scope: "s", mod: 20, label: "Сокрушение переборок (×2 S.b)" }],
          grantedTraits: "Фронтальное укрытие +6 AP союзникам в 2 м"
        }
      }
    })
  }),
  "Капитан Ордена": Object.freeze({
    "План: Контр-Удар (Реакция)": Object.freeze({
      fx: {
        ae: {
          name: "План Кодекса: Контр-Удар",
          rounds: 1,
          extraReactions: 1,
          changes: [{ key: "wda.reactions", value: 1 }],
          grantedTraits: "Союзник в КП совершает 1 Одиночный выстрел или Обычную атаку без траты Реакции"
        },
        stateFlag: { key: "codexPlanLast", mode: "set", value: "counter" }
      }
    }),
    "План: Отсечь Огнём (Реакция)": Object.freeze({
      fx: {
        attackMod: { hit: 0, char: "bs" },
        ae: {
          name: "План Кодекса: Отсечь Огнём",
          rounds: 1,
          testMods: [{ scope: "bs", mod: 0, label: "Огонь Реакцией (Подавление +0 при попадании)" }],
          grantedTraits: "До ½ F.b союзников в КП открывают огонь Реакцией с Подавлением +0"
        }
      }
    }),
    "План: Резерв Роты (Реакция)": Object.freeze({
      fx: {
        mentalDef: 10,
        mentalDefReroll: true,
        heal: { flat: 1, onlyIfZero: true },
        conditions: { clear: ["unconscious"] },
        ae: {
          name: "План Кодекса: Резерв Роты",
          rounds: 1,
          rerollRule: "Переброс Морали +10 или удержание на 1 Ране (отложенный Крит)"
        }
      }
    })
  }),
  "Щит-Капитан": Object.freeze({
    "Переключить Стойку Ка’та": Object.freeze({ action: "w5_kata_stance" })
  }),
  "Аллари": Object.freeze({
    "Залп «Баллистус» (−1)": Object.freeze({ action: "w5_allarus_ballistus" })
  }),

  // ── Экклезиархия и Сороритас ───────────────────────────────────────────────
  "Исповедник": Object.freeze({
    "Печать Исповедальни": Object.freeze({ action: "w5_confessor_seal" }),
    "Суд Слова": Object.freeze({
      fx: {
        opposed: {
          actorSkill: "command",
          actorChar: "fel",
          targetChar: "wp",
          label: "Суд Слова (Command/Charm vs W)",
          onWinAe: {
            name: "Осуждён Словом (−10 F/W)",
            rounds: 3,
            changes: [
              { key: "wda.char.fel.mod", value: -10 },
              { key: "wda.char.wp.mod", value: -10 }
            ]
          },
          emitButton: true
        },
        ae: {
          name: "Суд Слова (стойкость союзников)",
          rounds: 3,
          testMods: [{ scope: "fear", mod: 10, label: "Против Страха/ментальных сил/Deceive цели" }]
        }
      }
    }),
    "Пастырское Богослужение": Object.freeze({
      fx: {
        mentalDef: 10,
        conditions: { clear: ["pinned"] },
        ae: {
          name: "Пастырское Богослужение",
          rounds: 3,
          testMods: [{ scope: "fear", mod: 10, label: "Использование W Исповедника против Страха/Подавления" }]
        }
      }
    })
  }),
  "Миссионер": Object.freeze({
    "Синкретический Катехизис": Object.freeze({
      fx: {
        roll: {
          skill: "charm",
          char: "fel",
          mod: 0,
          label: "Синкретический Катехизис (Charm+0)",
          onSuccessFx: {
            ae: {
              name: "Синкретический Катехизис",
              rounds: 10,
              testMods: [
                { scope: "charm", mod: 10, label: "С общиной" },
                { scope: "inquiry", mod: 10, label: "С общиной" },
                { scope: "commerce", mod: 10, label: "Торговля с общиной" }
              ]
            }
          }
        }
      }
    }),
    "Пастырь Пограничья": Object.freeze({
      fx: {
        ae: {
          name: "Пастырь Пограничья",
          toggle: true,
          testMods: [
            { scope: "survival", mod: 10, label: "Выживание" },
            { scope: "t", mod: 10, label: "Болезни, жара, холод, истощение" }
          ]
        }
      }
    }),
    "Знак Мирного Посланца": Object.freeze({
      fx: {
        opposed: {
          actorSkill: "charm",
          actorChar: "fel",
          targetChar: "wp",
          label: "Знак Мирного Посланца (Charm vs W)",
          onWinNote: "Бой приостановлен минимум на 1 минуту мирных переговоров.",
          emitButton: true
        }
      }
    })
  }),
  "Диалогус": Object.freeze({
    "Смысл и Подтекст": Object.freeze({
      fx: {
        roll: { skill: "linguistics", char: "int", mod: 10, label: "Смысл и Подтекст (Linguistics+10)" },
        ae: {
          name: "Смысл и Подтекст",
          toggle: true,
          testMods: [
            { scope: "linguistics", mod: 10, label: "Языки и шифры" },
            { scope: "scrutiny", mod: 10, label: "Скрытый подтекст" }
          ]
        }
      }
    }),
    "Единый Катехизис": Object.freeze({
      fx: {
        roll: {
          skill: "linguistics",
          char: "int",
          mod: 0,
          label: "Единый Катехизис (Linguistics+0)",
          onSuccessFx: {
            ae: {
              name: "Единый Катехизис (Перевод)",
              target: "target",
              rounds: 10,
              testMods: [
                { scope: "charm", mod: 10 },
                { scope: "command", mod: 10 },
                { scope: "intimidate", mod: 10 }
              ]
            }
          }
        }
      }
    }),
    "Грамматика Чистоты": Object.freeze({
      fx: {
        mentalDef: 20,
        ae: {
          name: "Грамматика Чистоты",
          toggle: true,
          testMods: [{ scope: "wp", mod: 20, label: "Порча, внушение и когнитивные ловушки текстов" }]
        }
      }
    })
  }),
  "Имагифер": Object.freeze({
    "Сменить Сказание Симулякрума": Object.freeze({ action: "w5_imagifier_tale" }),
    "Сосуд Чудес": Object.freeze({
      fx: {
        stateFlag: { key: "imagifierVesselUsed", mode: "set", value: true },
        ae: {
          name: "Сосуд Чудес (Симулякрум)",
          rounds: 1,
          grantedTraits: "Оплата Чуда союзницы Очком Веры Имагифер либо +2 цели к Изменению (W.b)"
        }
      }
    })
  }),
  "Мистресса Репентии": Object.freeze({
    "Пастырь Покаянных": Object.freeze({
      fx: {
        mentalDef: 10,
        ae: {
          name: "Пастырь Покаянных",
          toggle: true,
          testMods: [{ scope: "fear", mod: 10, label: "Покаянные используют W Мистрессы против Страха/Подавления" }]
        }
      }
    }),
    "Искупление Долгом": Object.freeze({
      fx: {
        ae: {
          name: "Искупление Долгом (+1 Unnatural S)",
          rounds: 2,
          changes: [{ key: "wda.char.s.unnatural", value: 1 }]
        }
      }
    })
  }),
  "Целестинка": Object.freeze({
    "Живой Щит Обета": Object.freeze({
      fx: {
        def: 10,
        ae: {
          name: "Живой Щит Обета (+2 AP перехват)",
          rounds: 1,
          extraReactions: 1,
          changes: [
            { key: "wda.armour.all", value: 2 },
            { key: "wda.reactions", value: 1 }
          ]
        }
      }
    }),
    "Вера Целестинки": Object.freeze({
      fx: {
        stateFlag: { key: "celestianFreeMiracle", mode: "set", value: true },
        ae: {
          name: "Вера Целестинки (Чудо I–II без ОВ)",
          rounds: 1,
          grantedTraits: "Бесплатное Чудо I–II Круга (1/сцену) + Подопечный сверх лимита"
        }
      }
    })
  }),
  "Репентия": Object.freeze({
    "Жажда Искупления": Object.freeze({ action: "w5_repentia_absolution" }),
    "Разгон Эвисцератора": Object.freeze({
      fx: {
        attackMod: { hit: 0, dmg: 1, char: "ws" },
        weaponBuff: { label: "Разгон Эвисцератора", rounds: 1, damageMod: 1, addProps: [{ key: "tearing" }] },
        ae: {
          name: "Разгон Эвисцератора (без Imprecise)",
          rounds: 1,
          grantedTraits: "Игнор Imprecise при Натиске/Полной атаке; +1 Успех на замену куба урона"
        }
      }
    }),
    "Смертью Искуплённая": Object.freeze({
      fx: {
        stateFlag: { key: "repentiaBattlesSurvived", mode: "inc", max: 3, label: "Боёв искупления" },
        mentalDef: 10,
        conditions: { clear: ["pinned"] }
      }
    })
  }),
  "Обет Крестоносца": Object.freeze({
    "Ступень 2: Переброс урона (1/бой)": Object.freeze({
      fx: {
        stateFlag: { key: "vowRerollUsed", mode: "set", value: true },
        ae: {
          name: "Обет Ст. 2: Переброс урона",
          rounds: 1,
          rerollRule: "Переброс всех кубиков урона по Цели Обета"
        }
      }
    }),
    "Ступень 5: Провидение (1/арка)": Object.freeze({
      fx: {
        ablative: { amount: 10, label: "Провидение Обета" },
        stateFlag: { key: "vowProvidenceUsed", mode: "set", value: true },
        ae: {
          name: "Обет Ст. 5: Провидение",
          rounds: 1,
          grantedTraits: "Чудесное Спасение без потери Inf против не-Цели Обета"
        }
      }
    })
  }),

  // ── Инквизиция, Крестоносцы и Вольные Торговцы ─────────────────────────────
  "Дознаватель": Object.freeze({
    "Голос Мастера": Object.freeze({
      fx: {
        testMod: { scope: "inf", mod: 15, label: "Поручение Наставника (до min(Inf Наставника, Inf+15))", rounds: 10 },
        stateFlag: { key: "interrogatorMandate", mode: "set", value: true }
      }
    }),
    "Полевое Дознание": Object.freeze({
      fx: {
        opposed: {
          actorSkill: "interrogate",
          actorChar: "wp",
          actorMod: 10,
          targetChar: "wp",
          label: "Полевое Дознание / Очная Ставка (Interrogate vs W)",
          onWinAe: {
            name: "Сломлен Очной Ставкой (−10 Deceive/Charm/W)",
            rounds: 10,
            testMods: [
              { scope: "deceive", mod: -10 },
              { scope: "charm", mod: -10 },
              { scope: "wp", mod: -10 }
            ]
          },
          emitButton: true
        }
      }
    }),
    "Шифр и Оперативная Сеть": Object.freeze({
      fx: {
        ae: {
          name: "Шифр и Оперативная Сеть Ордоса",
          toggle: true,
          testMods: [
            { scope: "forbiddenLore", mod: 10, label: "Профильный Ордос" },
            { scope: "inquiry", mod: 10, label: "Ячейка Cover Up (ур. 2)" }
          ]
        }
      }
    })
  }),
  "Инквизитор": Object.freeze({
    "Мобилизация Ячейки (1/сессия)": Object.freeze({
      fx: {
        stateFlag: { key: "inqCellMobilized", mode: "set", value: true },
        ae: {
          name: "Мобилизация Ячейки Ордоса (+20)",
          rounds: 10,
          testMods: [
            { scope: "inquiry", mod: 20 },
            { scope: "stealth", mod: 20 },
            { scope: "inf", mod: 20, label: "Реквизиция сведений/документов" }
          ]
        }
      }
    }),
    "Предъявить Розетту": Object.freeze({
      fx: {
        ae: {
          name: "Инквизиторская Розетта",
          rounds: 10,
          testMods: [
            { scope: "inf", mod: 20, label: "Реквизиция (+10 Давление вне вертикали)" },
            { scope: "intimidate", mod: 10, label: "Авторитет Розетты" }
          ]
        }
      }
    }),
    "Задействовать ячейку (−1)": Object.freeze({
      fx: {
        roll: { skill: "inquiry", char: "fel", mod: 0, label: "Операция ячейки Cover Up (Inquiry+0)" },
        stateFlag: { key: "inqCellsUsed", mode: "inc" }
      }
    })
  }),
  "Крестоносец": Object.freeze({
    "Щит Дома Клинка": Object.freeze({
      fx: {
        def: 10,
        ae: {
          name: "Щит Дома Клинка (+2 AP против Варпа)",
          toggle: true,
          forceFieldRating: 70,
          changes: [{ key: "wda.armour.all", value: 2 }],
          grantedTraits: "Прикрытие Подопечного (½ или полный AP щита) + заслон от Warp Weapon"
        }
      }
    }),
    "Школа Клинка и Щита": Object.freeze({
      fx: {
        def: 10,
        opposed: {
          actorChar: "ws",
          actorMod: 0,
          targetSkill: "athletics",
          targetChar: "s",
          label: "Отжим Щитом / Выпад Клинком (WS vs Athletics/WS)",
          onWinNote: "Цель получает урон щита + S.b и отброс на 1 м (Размер ≤1).",
          emitButton: true
        }
      }
    })
  }),
  "Вольный Торговец": Object.freeze({
    "Хартия Вольной Торговли": Object.freeze({
      fx: {
        ae: {
          name: "Хартия Вольной Торговли",
          toggle: true,
          testMods: [
            { scope: "commerce", mod: 10, label: "Торговля по Хартии" },
            { scope: "inf", mod: 10, label: "Реквизиция по Патенту" }
          ]
        }
      }
    }),
    "Корона Пограничья": Object.freeze({
      fx: {
        ae: {
          name: "Корона Пограничья (Домен/Флагман)",
          toggle: true,
          testMods: [
            { scope: "command", mod: 10 },
            { scope: "charm", mod: 10 },
            { scope: "intimidate", mod: 10 }
          ]
        }
      }
    }),
    "Ставка Первопроходца": Object.freeze({
      fx: {
        stateFlag: { key: "rtHighStakesUsed", mode: "set", value: true },
        ae: {
          name: "Высокая Ставка (+20 / переброс)",
          rounds: 3,
          testMods: [
            { scope: "commerce", mod: 20 },
            { scope: "charm", mod: 20 },
            { scope: "command", mod: 20 },
            { scope: "deceive", mod: 20 },
            { scope: "navigation", mod: 20 },
            { scope: "inf", mod: 20 }
          ],
          rerollRule: "Переброс проваленного теста Высокой Ставки (при провале −10 след. сцену)"
        }
      }
    })
  }),
  "Сенешаль": Object.freeze({
    "Теневая Фактория": Object.freeze({
      fx: {
        roll: { skill: "inquiry", char: "int", mod: 0, label: "Теневая Фактория (Inquiry+0 — до I.b фактов)" },
        stateFlag: { key: "seneschalFactoryUsed", mode: "set", value: true }
      }
    }),
    "Чёрный Реестр": Object.freeze({
      fx: {
        stateFlag: { key: "seneschalDossierSpent", mode: "inc" },
        ae: {
          name: "Чёрный Реестр (Компромат +20)",
          rounds: 3,
          testMods: [
            { scope: "charm", mod: 20 },
            { scope: "commerce", mod: 20 },
            { scope: "deceive", mod: 20 },
            { scope: "intimidate", mod: 20 },
            { scope: "inf", mod: 20, label: "Давление компроматом" }
          ]
        }
      }
    }),
    "Бумажный След": Object.freeze({
      fx: {
        roll: { skill: "commerce", char: "int", mod: 0, label: "Подставная Проводка (Commerce/Deceive+0)" },
        def: 10,
        ae: {
          name: "Экстренное Свертывание",
          rounds: 1,
          grantedTraits: "Шифрование Dataslate (−30 к взлому) и Выход из Боя за Полудействие"
        }
      }
    })
  }),
  "Мастер Оружия": Object.freeze({
    "Абордажная Дружина": Object.freeze({ action: "w5_boarding_cadre" }),
    "Блюститель Оружейной и Свиты": Object.freeze({
      fx: {
        weaponBuff: { label: "Регламент Арсенала (+1 Надёжность)", rounds: 20, reliabilityMod: 1 },
        opposed: {
          actorChar: "s",
          targetChar: "s",
          label: "Отсекающий Перехват (S vs S)",
          onWinNote: "Цель Размера ≤1 оттеснена на 1 м; Bodyguard прикладом.",
          emitButton: true
        }
      }
    })
  }),
  "Пустотный Магистр": Object.freeze({
    "Сердце Корабля": Object.freeze({ action: "w5_void_master_heart" })
  }),

  // ── Псайкеры и Сёстры Тишины ───────────────────────────────────────────────
  "Примарис-Псайкер": Object.freeze({
    "Ошейник Железного Сдерживания": Object.freeze({ action: "w5_primaris_collar" })
  }),
  "Сестра Тишины": Object.freeze({
    "Фокусированный Выброс (−1)": Object.freeze({ action: "w5_sister_null_burst" })
  }),

  // ── Адептус Механикус ──────────────────────────────────────────────────────
  "Магос Эксплоратор": Object.freeze({
    "Охотник за СШК": Object.freeze({
      fx: {
        roll: { skill: "techUse", char: "int", mod: 0, label: "Живая Диагностика (Tech-Use / FL Archeotech+0)" },
        ae: {
          name: "Охотник за СШК",
          toggle: true,
          testMods: [
            { scope: "forbiddenLore", mod: 10, label: "Археотех / СШК (×2 Успехи в Исследованиях)" },
            { scope: "techUse", mod: 10 }
          ]
        }
      }
    }),
    "Маяк в Когнитивных Пустошах": Object.freeze({
      fx: {
        ae: {
          name: "Калибровочный Импульс (игнор тьмы/дыма/Haywire ≤4)",
          rounds: 1,
          testMods: [
            { scope: "awareness", mod: 10 },
            { scope: "bs", mod: 10, label: "Игнор тьмы/пыли/дыма" }
          ],
          specialTags: ["ignoreCover"]
        }
      }
    }),
    "Пробуждение Реликвий": Object.freeze({
      fx: {
        roll: { skill: "techUse", char: "int", mod: -10, label: "Полевое Пробуждение (Tech-Use−10)" },
        weaponBuff: { label: "Пробуждение Реликвий (+1 Надёжность)", rounds: 10, reliabilityMod: 1 },
        ae: {
          name: "Резонанс Реликвии (переброс / отмена Клина)",
          rounds: 1,
          rerollRule: "Переброс атаки/активации или отмена Клина/Перегрева"
        }
      }
    })
  }),
  "Магос Доминус": Object.freeze({
    "Дирижёр Кантиклов Омниссии": Object.freeze({
      fx: {
        cognitionCost: 2,
        ae: {
          name: "Дирижёр Кантиклов (Рекомпиляция + Вокс-Канал)",
          rounds: 3,
          testMods: [{ scope: "command", mod: 10, label: "Сводный Вокс-Канал Императивов" }],
          rerollRule: "Переброс 1 теста (Benediction / Incantation)"
        }
      }
    }),
    "Автосимулякра и Контркод": Object.freeze({ action: "w5_dominus_autosimulacra" })
  }),
  "Магос Биологис": Object.freeze({
    "Биохимический Тигель": Object.freeze({
      fx: {
        roll: { skill: "medicae", char: "int", mod: 0, label: "Целевой Антиген / Чистая Инъекция (Medicae+0)" },
        conditions: { clear: ["poisoned"], target: "target" },
        ae: {
          name: "Биохимический Тигель (+20 лечение болезней)",
          target: "target",
          rounds: 10,
          testMods: [{ scope: "t", mod: 20, label: "Сопротивление болезни/яду" }]
        }
      }
    }),
    "Мастер Плоти и Стали": Object.freeze({
      fx: {
        heal: { flat: 0, halfStatBonus: "int", clearBleed: true, clearFatigue: 1, target: "target" },
        roll: { skill: "medicae", char: "int", mod: 10, label: "Первая Помощь Генетора (+½ I.b Ран)" }
      }
    })
  }),
  "Магос Кибернетика": Object.freeze({
    "Сменить Доктринальную Пластину": Object.freeze({ action: "w5_doctrina_wafer" }),
    "Полевой Ремонт Датасмита": Object.freeze({ action: "w5_datasmith_repair" })
  }),
  "Магос Редуктор": Object.freeze({
    "Когитация Осадного Огня": Object.freeze({
      fx: {
        roll: { skill: "techUse", char: "int", mod: 0, label: "Когитация Осадного Огня (Tech-Use+0 для Arcing)" },
        attackMod: { hit: 10, char: "bs" },
        ae: {
          name: "Когитация Осадного Огня (поправка разброса ½)",
          rounds: 1,
          grantedTraits: "Смещение промаха Blast/Arcing уменьшено вдвое (мин. на I.b м)"
        }
      }
    })
  }),
  "Лексмеханик": Object.freeze({
    "Абсолютный Расчёт": Object.freeze({
      fx: {
        roll: {
          skill: "logic",
          char: "int",
          mod: 0,
          label: "Абсолютный Расчёт (Logic+0)",
          onSuccessFx: {
            ae: {
              name: "Абсолютный Расчёт (+20 след. тест)",
              rounds: 10,
              testMods: [
                { scope: "logic", mod: 20 },
                { scope: "commerce", mod: 20 },
                { scope: "inquiry", mod: 20 },
                { scope: "scrutiny", mod: 20 }
              ]
            }
          }
        }
      }
    }),
    "Вероятностная Логистика": Object.freeze({
      fx: {
        roll: { skill: "logic", char: "int", mod: 0, label: "Заблаговременный Резерв (Logic/Commerce+0)" },
        stateFlag: { key: "lexReserveUsed", mode: "set", value: true },
        ae: {
          name: "Вероятностная Логистика (+20 Реквизиция R1–R2)",
          rounds: 10,
          testMods: [{ scope: "inf", mod: 20, label: "Реквизиция из резерва" }]
        }
      }
    })
  }),

  // ── Официо Ассасинорум ─────────────────────────────────────────────────────
  "Виндикар": Object.freeze({
    "Мёртвый Насест": Object.freeze({
      fx: {
        conditions: { set: ["prone"] },
        stateFlag: { key: "vindicarePerch", mode: "toggle" },
        ae: {
          name: "Мёртвый Насест (Awareness−30)",
          toggle: true,
          testMods: [{ scope: "stealth", mod: 30, label: "Маскировка на Мёртвом Насесте" }],
          grantedTraits: "Обнаружение Awareness−30; первый выстрел из Экзитуса не раскрывает позицию"
        }
      }
    }),
    "Владыка Экзитуса": Object.freeze({ action: "w5_vindicare_exitus" })
  }),
  "Каллидус": Object.freeze({
    "Мастер Полиморфина": Object.freeze({
      fx: {
        stateFlag: { key: "callidusDisguised", mode: "toggle" },
        ae: {
          name: "Облик Полиморфина (+20 Deceive)",
          toggle: true,
          testMods: [{ scope: "deceive", mod: 20, label: "Мастер Полиморфина (24 ч)" }]
        }
      }
    }),
    "Царство Смятения": Object.freeze({
      fx: {
        opposed: {
          actorSkill: "deceive",
          actorChar: "fel",
          targetChar: "wp",
          targetMod: -10,
          label: "Шок Предательства (W−10)",
          onWinAe: {
            name: "Шок Предательства (−10 Awareness/BS, без Реакции)",
            rounds: 1,
            changes: [{ key: "wda.reactions", value: -1 }],
            testMods: [
              { scope: "awareness", mod: -10 },
              { scope: "bs", mod: -10 }
            ]
          },
          emitButton: true
        },
        roll: { skill: "stealth", char: "ag", mod: 10, label: "Уход в тень (Stealth+10)" }
      }
    })
  }),
  "Эверсор": Object.freeze({
    "Био-Детонация": Object.freeze({
      fx: {
        roll: { char: "t", mod: 20, label: "Био-Детонация (T+20 сопротивление / T+0 отложить Крит)" },
        ae: {
          name: "Био-Детонация (+20 T)",
          rounds: 3,
          testMods: [{ scope: "t", mod: 20, label: "Кровотечение, яды, Оглушение под Коктейлем" }]
        }
      }
    }),
    "Шквал Резни": Object.freeze({
      fx: {
        attackMod: { hit: -10, dmg: 2, char: "ws" },
        ae: {
          name: "Шквал Резни (комбинированный Натиск)",
          rounds: 1,
          changes: [{ key: "wda.speed", value: 2 }],
          grantedTraits: "Двойная атака в Натиске (−10) + смещение ½ SPD после убийства"
        }
      }
    })
  }),
  "Кулексус": Object.freeze({
    "Эфириум": Object.freeze({ action: "w5_culexus_etherium" }),
    "Пожиратель Пси-Рейтинга": Object.freeze({ action: "w5_culexus_drain" }),
    "Нечто Неправильное": Object.freeze({
      fx: {
        ae: {
          name: "Нечто Неправильное (Fear 2/3 + Warp Weapon)",
          toggle: true,
          fearRating: 2,
          fearAura: true,
          changes: [{ key: "wda.fear", value: 2, mode: 4 }],
          weaponBuff: { enabled: true, damageMod: 3, addProps: [{ key: "warpWeapon" }] },
          specialTags: ["unsoakable"]
        }
      }
    })
  }),
  "Ванус": Object.freeze({
    "Послать Инфоцита (−1)": Object.freeze({
      fx: {
        roll: { skill: "techUse", char: "int", mod: 10, label: "Врезка Инфоцита (Tech-Use / Security+10)" },
        ae: {
          name: "Подмена ИФФ / Сбой узла (−10 Awareness/BS)",
          target: "target",
          rounds: 2,
          testMods: [
            { scope: "awareness", mod: -10 },
            { scope: "bs", mod: -10 }
          ]
        }
      }
    }),
    "Синтез Нетспектра": Object.freeze({
      fx: {
        roll: {
          skill: "logic",
          char: "int",
          mod: 0,
          label: "Расчёт Схватки Нетспектра (Logic+0)",
          onSuccessFx: {
            ae: {
              name: "Расчёт Схватки Нетспектра (+3 Инициатива)",
              rounds: 10,
              changes: [{ key: "wda.init", value: 3 }]
            }
          }
        }
      }
    })
  }),
  "Вененум": Object.freeze({
    "Полевой Синтез Вененума": Object.freeze({
      fx: {
        roll: {
          skill: "trade",
          spec: "Chymist",
          char: "int",
          mod: 0,
          label: "Полевой Синтез / Калибровка (Trade Chymist+0)",
          onSuccessFx: {
            weaponBuff: { label: "Токсин Вененума (Toxic 2)", rounds: 10, addProps: [{ key: "toxic", rating: 2 }] }
          }
        }
      }
    }),
    "Бинарные и Отложенные Токсины": Object.freeze({
      fx: {
        roll: { skill: "trade", spec: "Chymist", char: "int", mod: 0, label: "Бинарный Токсин (Trade Chymist+0)" },
        stateFlag: { key: "venenumBinaryArmed", mode: "set", value: true },
        ae: {
          name: "Бинарный Токсин готов (−10 T цели)",
          rounds: 10,
          grantedTraits: "Таймер 10 мин–24 ч; триггер Б налагает −10 на первый тест T"
        }
      }
    }),
    "«Естественные Причины» и Чтение Химии": Object.freeze({
      fx: {
        conditions: { clear: ["poisoned"] },
        ae: {
          name: "Чтение Химии (+20 Medicae/Chymist)",
          toggle: true,
          testMods: [
            { scope: "medicae", mod: 20, label: "Диагностика ядов" },
            { scope: "trade", mod: 20, label: "Chymist: яды и противоядия" }
          ]
        }
      }
    })
  }),

  // ── Адептус Арбитрес и Астра Милитарум ─────────────────────────────────────
  "Верипекс": Object.freeze({
    "Реконструкция (10 мин)": Object.freeze({
      fx: {
        roll: { skill: "logic", char: "int", mod: 0, label: "Реконструкция места преступления (Logic/Awareness+0)" },
        stateFlag: { key: "verispexCluesFound", mode: "inc", max: 5 }
      }
    }),
    "Приложить Досье к Ордеру": Object.freeze({ action: "w5_verispex_dossier" })
  }),
  "Кастигатор": Object.freeze({
    "Стена Оцепления": Object.freeze({
      fx: {
        def: 10,
        ae: {
          name: "Стена Оцепления (+2 AP щита, +20 vs Сбивание)",
          toggle: true,
          changes: [{ key: "wda.armour.all", value: 2 }],
          testMods: [
            { scope: "athletics", mod: 20, label: "Против Сбивания с ног" },
            { scope: "s", mod: 20, label: "Удержание строя" }
          ]
        }
      }
    }),
    "Гашение Бунта": Object.freeze({
      fx: {
        attackMod: { hit: 0, dmg: 1, char: "ws" },
        weaponBuff: {
          label: "Гашение Бунта (Shocking −10, +1 Магнитуда)",
          rounds: 3,
          addProps: [{ key: "shocking" }, { key: "devastating", rating: 1 }]
        }
      }
    }),
    "Скрутить и Оттеснить": Object.freeze({
      fx: {
        opposed: {
          actorSkill: "athletics",
          actorChar: "s",
          actorMod: 10,
          targetSkill: "athletics",
          targetChar: "s",
          label: "Скрутить и Оттеснить (Athletics/WS+10 vs Athletics/WS)",
          onWinConditions: ["prone"],
          onWinNote: "Цель оттолкнута на 2 м или Сбита с ног (наручники Полудействием WS+10).",
          emitButton: true
        }
      }
    })
  }),
  "Проктор": Object.freeze({
    "Власть Участка": Object.freeze({
      fx: {
        ae: {
          name: "Власть Участка (+20 Реквизиция Арбитрес)",
          toggle: true,
          testMods: [{ scope: "inf", mod: 20, label: "Реквизиция штатного снаряжения Арбитрес" }]
        }
      }
    }),
    "Тактические Ордера Участка": Object.freeze({
      fx: {
        roll: {
          skill: "scholasticLore",
          spec: "Judgement",
          char: "int",
          mod: 0,
          label: "Оформление Ордера Участка (Judgement+0)",
          onSuccessFx: {
            ae: {
              name: "Оперативный Ордер Участка",
              rounds: 20,
              testMods: [
                { scope: "inquiry", mod: 10 },
                { scope: "awareness", mod: 10 },
                { scope: "logic", mod: 10 }
              ]
            }
          }
        }
      }
    })
  }),
  "Судья": Object.freeze({
    "Ходячий Трибунал": Object.freeze({
      fx: {
        ae: {
          name: "Ходячий Трибунал (Давление вне вертикали)",
          toggle: true,
          testMods: [
            { scope: "inf", mod: 10, label: "Ордера и Давление вне вертикали" },
            { scope: "intimidate", mod: 10 }
          ]
        }
      }
    }),
    "Вес Тысячелетнего Прецедента": Object.freeze({
      fx: {
        roll: { skill: "scholasticLore", spec: "Judgement", char: "int", mod: 0, label: "Ссылка на Прецедент (Judgement+0)" },
        ae: {
          name: "Вес Прецедента (+20 Scrutiny)",
          rounds: 10,
          testMods: [{ scope: "scrutiny", mod: 20, label: "Юридические споры и допросы" }]
        }
      }
    })
  }),
  "Детектив": Object.freeze({
    "Глубокая Легенда": Object.freeze({
      fx: {
        stateFlag: { key: "detectiveCoverActive", mode: "toggle" },
        ae: {
          name: "Глубокая Легенда (+20 Deceive/Stealth, +10 соц.)",
          toggle: true,
          testMods: [
            { scope: "deceive", mod: 20, label: "Сокрытие принадлежности к Арбитрес" },
            { scope: "stealth", mod: 20, label: "Сокрытие принадлежности к Арбитрес" },
            { scope: "charm", mod: 10 },
            { scope: "inquiry", mod: 10 },
            { scope: "commerce", mod: 10 }
          ],
          rerollRule: "1/сцену переброс проваленного Deceive/Stealth"
        }
      }
    }),
    "Сеть Осведомителей": Object.freeze({
      fx: {
        roll: { skill: "inquiry", char: "fel", mod: 0, label: "Сеть Осведомителей (Inquiry+0 — до F.b сведений)" },
        stateFlag: { key: "detectiveInformantsUsed", mode: "set", value: true }
      }
    }),
    "Предъявление Значка": Object.freeze({ action: "w5_detective_flash_badge" })
  }),
  "Маршал": Object.freeze({
    "Охота на Беглеца": Object.freeze({
      fx: {
        stateFlag: { key: "marshalQuarryMarked", mode: "set", value: true },
        ae: {
          name: "Ордер на Беглеца (+10 поиск и погоня)",
          toggle: true,
          testMods: [
            { scope: "awareness", mod: 10 },
            { scope: "survival", mod: 10 },
            { scope: "inquiry", mod: 10 },
            { scope: "operate", mod: 10 }
          ]
        }
      }
    }),
    "Перехватчик Магистралей": Object.freeze({
      fx: {
        ae: {
          name: "Перехватчик Магистралей (+10 Operate, игнор −20)",
          toggle: true,
          extraReactions: 1,
          changes: [{ key: "wda.reactions", value: 1 }],
          testMods: [
            { scope: "operate", mod: 10, label: "Перехват и Напролом" },
            { scope: "bs", mod: 20, label: "Компенсация стрельбы с движения" }
          ]
        }
      }
    })
  }),
  "Проводник Кибермастифов": Object.freeze({
    "Кибермастиф и Выучка Дрессировщика": Object.freeze({
      fx: {
        roll: { skill: "techUse", char: "int", mod: 10, label: "Нейрокоманда / Ремонт Кибермастифа (Tech-Use/Survival+10)" },
        heal: { flat: 2, target: "target" }
      }
    }),
    "Глаза и Чутьё Гончего": Object.freeze({
      fx: {
        ae: {
          name: "Сенсоры Кибермастифа (Dark Sight 1 км)",
          toggle: true,
          testMods: [
            { scope: "awareness", mod: -20, label: "Вокруг себя во время канала" },
            { scope: "dodge", mod: -20, label: "Вокруг себя во время канала" }
          ],
          grantedTraits: "Dark Sight + Unnatural P (+2) через оптику мастифа; нельзя застигнуть Врасплох"
        }
      }
    })
  }),
  "Комиссар": Object.freeze({
    "Оплот Против Ужаса": Object.freeze({
      fx: {
        roll: { skill: "command", char: "wp", mod: 0, label: "Оплот Против Ужаса (Реакция Command(W)+0)" },
        mentalDef: 20,
        ae: {
          name: "Оплот Против Ужаса (+20 W ментальные силы)",
          rounds: 3,
          testMods: [{ scope: "wp", mod: 20, label: "Ментальные психосилы и Одержимость" }]
        }
      }
    })
  }),
  "Буллгрин": Object.freeze({
    "Передвижная Бойница": Object.freeze({
      fx: {
        ablative: { amount: 4, label: "Передвижная Бойница (щит)" },
        ae: {
          name: "Окопаться Плитой (+2 AP укрытие, +20 A Spray)",
          toggle: true,
          changes: [{ key: "wda.armour.all", value: 2 }],
          testMods: [{ scope: "ag", mod: 20, label: "Против Spray" }]
        }
      }
    }),
    "Сокрушающий Таран": Object.freeze({
      fx: {
        attackMod: { hit: 10, dmg: 2, char: "ws" },
        opposed: {
          actorSkill: "athletics",
          actorChar: "s",
          actorMod: 10,
          targetSkill: "athletics",
          targetChar: "s",
          label: "Сокрушающий Таран (Athletics+10 vs Athletics/Acrobatics)",
          onWinConditions: ["prone"],
          onWinNote: "Цель Сбита с ног; в Натиске +½ T.b к урону щита.",
          emitButton: true
        }
      }
    }),
    "Простая Верность, Крепкие Кости": Object.freeze({
      fx: {
        mentalDef: 10,
        roll: {
          char: "t",
          mod: 0,
          label: "Крепкие Кости (T+0 — игнор 1 Усталости / Haywire 3–6)",
          onSuccessFx: { clearFatigue: 1 }
        }
      }
    })
  })
});

/** Применяет Wave 5A механические fx/action ко всем двигателям карты (чистая функция). */
export function enrichLoyalEnginesWave5(rawEngines) {
  if (!rawEngines || typeof rawEngines !== "object") return {};
  const out = {};
  for (const [engName, eng] of Object.entries(rawEngines)) {
    const patchMap = WAVE5_ENGINE_SPEND_UPGRADES[engName];
    if (!patchMap || !Array.isArray(eng?.spends)) {
      out[engName] = eng;
      continue;
    }
    const spends = eng.spends.map(sp => {
      const upg = patchMap[sp?.name];
      if (!upg) return sp;
      return {
        ...sp,
        ...(upg.action ? { action: upg.action } : {}),
        ...(upg.fx ? { fx: { ...(sp.fx || {}), ...upg.fx } } : {})
      };
    });
    out[engName] = { ...eng, spends };
  }
  return out;
}

// ═════════════════════════════════════════════════════════════════════════════
// 2. LOYALIST_ELITE_WAVE5_SPECS — 11 топовых элит Лоялистов и Механикум
// ═════════════════════════════════════════════════════════════════════════════

const _matchElite = (actor, eliteNames, traitRx, talentRx) => {
  const elites = _actorElites(actor);
  if (elites.length && eliteNames.some(n => elites.includes(_norm(n)))) return true;
  if (traitRx && _hasTrait(actor, traitRx)) return true;
  if (talentRx && _hasTalent(actor, talentRx)) return true;
  return false;
};

const _makeEliteMatcher = (eliteNames, traitRx, talentRx) => {
  const eliteSet = new Set(eliteNames.map(_norm));
  const fn = (actor) => {
    const elites = _actorElites(actor);
    if (elites.length) {
      for (let i = 0; i < elites.length; i++) {
        if (eliteSet.has(elites[i])) return true;
      }
    }
    if (traitRx && _hasTrait(actor, traitRx)) return true;
    if (talentRx && _hasTalent(actor, talentRx)) return true;
    return false;
  };
  fn._w5aMeta = { eliteSet, traitRx, talentRx };
  return fn;
};

const _hasCoreElite = (actor, eliteNames, traitRx) => {
  const elites = _actorElites(actor);
  if (elites.length && eliteNames.some(n => elites.includes(_norm(n)))) return true;
  return Boolean(traitRx && _hasTrait(actor, traitRx));
};

export const LOYALIST_ELITE_WAVE5_SPECS = Object.freeze({
  // ── 1. Ветеран Караула Смерти ──────────────────────────────────────────────
  deathwatchVeteran: Object.freeze({
    id: "deathwatchVeteran",
    name: "Ветеран Караула Смерти",
    en: "Deathwatch Veteran",
    group: "Ордена Астартес",
    traits: Object.freeze([
      "Протоколы Вахты / Protocols of the Watch",
      "Конструктор Боекомплекта Вахты / Watch-Armoury Munitions",
      "Живое Ксено-Досье / Xenos Dossier"
    ]),
    talents: Object.freeze([
      "Field Autopsy / Контр-Синтез",
      "Black Shield's Vow / Обет Чёрного Щита",
      "Oath of the Kill-Team / Клятва Отряда Смерти",
      "Xenophase Salvage / Трофейная Ксенофаза",
      "Synapse Severance / Разрыв Синапса",
      "Watch-Fortress Extraction / Маяк Крепости Вахты"
    ]),
    matchActor: _makeEliteMatcher(
      ["Ветеран Караула Смерти", "Караул Смерти", "Deathwatch Veteran"],
      /протокол[аы]?\s+вахты|protocols\s+of\s+the\s+watch|конструктор\s+боекомплекта\s+вахты|живое\s+ксено-досье|xenos\s+dossier/i,
      /field\s+autopsy|контр-синтез|black\s+shield|обет\s+черного\s+щита|oath\s+of\s+the\s+kill-team|клятва\s+отряда\s+смерти|xenophase\s+salvage|трофейная\s+ксенофаза|synapse\s+severance|разрыв\s+синапса|watch-fortress\s+extraction|маяк\s+крепости\s+вахты/i
    ),
    derived(actor, out) {
      const core = _hasCoreElite(actor, ["Ветеран Караула Смерти", "Караул Смерти", "Deathwatch Veteran"], /протокол[аы]?\s+вахты|живое\s+ксено-досье/i);
      const protoIdx = _engineModeOf(actor, "Ветеран Караула Смерти");
      const protoNames = ["Венеатор", "Фургор", "Маллеус", "Пургус"];
      if (core) {
        const pLabel = protoIdx >= 0 ? protoNames[protoIdx] : "Протокол Вахты";
        out.summaryChips.push(`Караул Смерти: ${pLabel} · Спецбоеприпасы и Ксено-Досье`);
      }
      if (_hasTalent(actor, /oath\s+of\s+the\s+kill-team|клятва\s+отряда\s+смерти/i)) {
        out.summaryChips.push("Клятва Отряда Смерти (обмен Инициативой и Реакцией)");
      }
      if (_hasTalent(actor, /black\s+shield|обет\s+черного\s+щита/i)) {
        out.summaryChips.push("Обет Чёрного Щита (−30 опознание, отложенный смертельный Крит)");
      }
    },
    testMods(actor, { skillKey, charKey, spec }) {
      const out = [];
      const core = _hasCoreElite(actor, ["Ветеран Караула Смерти", "Караул Смерти", "Deathwatch Veteran"], /живое\s+ксено-досье|xenos\s+dossier/i);
      if (core && (skillKey === "medicae" || (skillKey === "forbiddenLore" && (!spec || specialtyMatches(spec, "Xenos"))))) {
        out.push(_makeModRow("w5#dw#dossier", "Живое Ксено-Досье",
          "Живое Ксено-Досье: полевое вскрытие и опознание ксеносов", { mod: 10, auto: false }));
      }
      if (_hasTalent(actor, /xenophase\s+salvage|трофейная\s+ксенофаза/i)
        && (skillKey === "techUse" || (skillKey === "forbiddenLore" && (!spec || specialtyMatches(spec, "Xenos"))))) {
        out.push(_makeModRow("w5#dw#xenophase", "Трофейная Ксенофаза",
          "Трофейная Ксенофаза: адаптация и снятие узлов ксенооружия", { mod: 10, auto: false }));
      }
      if (_hasTalent(actor, /black\s+shield|обет\s+черного\s+щита/i) && !skillKey && charKey === "wp") {
        out.push(_makeModRow("w5#dw#blackshield", "Обет Чёрного Щита",
          "Обет Чёрного Щита: сопротивление Тирании Бога", { mod: 10, auto: false }));
      }
      return out;
    },
    attackMods(actor, { isMelee, weapon, rofMode, targetIsXenos, targetIsVehicle, targetSize = 0, calledShot }) {
      const res = { hitMod: 0, dmg: 0, pen: 0, bonusDice: 0, ignoreCover: false, critBonus: 0, notes: [] };
      const core = _hasCoreElite(actor, ["Ветеран Караула Смерти", "Караул Смерти", "Deathwatch Veteran"], /протокол[аы]?\s+вахты|конструктор\s+боекомплекта|живое\s+ксено-досье/i);
      const proto = _engineModeOf(actor, "Ветеран Караула Смерти");
      const loadedSpec = String(_lengState(actor, "watchAmmo") || "").toLowerCase();

      if (core && proto === 2 && (targetIsVehicle || Number(targetSize) >= 1)) {
        res.pen += 2;
        res.notes.push("Протокол Маллеус: +2 Pen (Пробоина, −2 Natural Armour)");
      }
      if (core && proto === 3 && !isMelee) {
        res.ignoreCover = true;
        res.notes.push("Протокол Пургус: огонь без штрафов сквозь дым, споры и темноту");
      }
      if (core && !isMelee && (!weapon || _isBoltOrWatchShotgun(weapon)) && loadedSpec) {
        if (loadedSpec === "kraken") {
          res.pen += 3;
          res.notes.push("Спецбоеприпас Кракен: +3 Pen, дальность ×1.5");
        } else if (loadedSpec === "hellfire") {
          res.dmg += (!rofMode || rofMode === "single") ? 3 : 0;
          res.notes.push("Спецбоеприпас Адское Пламя: C, Toxic (3), игнор Natural Armour (+1d5 на одиночном)");
        } else if (loadedSpec === "dragonfire") {
          res.ignoreCover = true;
          res.notes.push("Спецбоеприпас Огонь Дракона: Flame, игнор AP укрытий до 6");
        } else if (loadedSpec === "vengeance") {
          res.pen += 5;
          res.notes.push("Спецбоеприпас Возмездие: +5 Pen, Unreliable");
        }
      }
      if (core && targetIsXenos && calledShot) {
        res.hitMod += 20;
        res.notes.push("Живое Ксено-Досье (Слабое Звено): Избирательная атака по ксеносу без штрафа");
      }
      if (targetIsXenos && _hasTalent(actor, /field\s+autopsy|контр-синтез/i)) {
        res.bonusDice += 1;
        res.notes.push("Контр-Синтез: +1d10 урона и Toxic (2) / Haywire (2) по изученному виду ксеносов");
      }
      if (targetIsXenos && _hasTalent(actor, /synapse\s+severance|разрыв\s+синапса/i)) {
        res.notes.push("Разрыв Синапса (1 ОС): отключает командные/синаптические ауры ксеноса на 1d5 Раундов");
      }
      return res;
    },
    damageIn() { return { dmgReduce: 0, psyResistBonus: 0, notes: [] }; }
  }),

  // ── 2. Магос Кибернетика ───────────────────────────────────────────────────
  magosCybernetica: Object.freeze({
    id: "magosCybernetica",
    name: "Магос Кибернетика",
    en: "Magos Cybernetica",
    group: "Адептус Механикус",
    traits: Object.freeze([
      "Доктринальные Пластины Кортекса / Doctrina Wafers",
      "Кортикальная Связь / Cortex Tether",
      "Полевой Ремонт Датасмита / Datasmith's Rig"
    ]),
    talents: Object.freeze([
      "Interposing Chassis / Стальной Щит Датасмита",
      "Long-Range Cortex Relay / Дальний Кортекс-Канал",
      "Overdrive Wafers / Форсажные Пластины",
      "Rapid Protocol Shift / Мгновенная Смена Протокола",
      "Sanctified Cortex / Освящённый Кортекс"
    ]),
    matchActor: _makeEliteMatcher(
      ["Магос Кибернетика", "Magos Cybernetica"],
      /доктринальные\s+пластины\s+кортекса|doctrina\s+wafers|кортикальная\s+связь|cortex\s+tether|полевой\s+ремонт\s+датасмита|datasmith/i,
      /interposing\s+chassis|стальной\s+щит\s+датасмита|long-range\s+cortex|дальний\s+кортекс|overdrive\s+wafers|форсажные\s+пластины|rapid\s+protocol\s+shift|мгновенная\s+смена\s+протокола|sanctified\s+cortex|освященный\s+кортекс/i
    ),
    derived(actor, out) {
      const core = _hasCoreElite(actor, ["Магос Кибернетика", "Magos Cybernetica"], /доктринальные\s+пластины|кортикальная\s+связь/i);
      const wafer = _lengState(actor, "doctrinaWafer")
        || _tacticChoice(actor, "cortex")
        || (["protector", "conqueror", "aegis"][_engineModeOf(actor, "Магос Кибернетика")] || "");
      if (core || wafer) {
        if (wafer === "aegis") {
          out.armourAll += 2;
          out.summaryChips.push("Кибернетика · Пластина Эгида (+2 AP, +20 vs Подавление/Сбивание)");
        } else if (wafer === "protector") {
          out.charValueBonus.bs = (out.charValueBonus.bs || 0) + 10;
          out.summaryChips.push("Кибернетика · Пластина Протектор (+10 BS, Auto-Stabilized, сектор 90°)");
        } else if (wafer === "conqueror") {
          out.charValueBonus.ws = (out.charValueBonus.ws || 0) + 10;
          out.speedMod += 2;
          out.summaryChips.push("Кибернетика · Пластина Завоеватель (+10 WS, +2 SPD Натиск, +2 Dmg)");
        } else if (core) {
          out.summaryChips.push("Магос Кибернетика: Кортикальная Связь и Доктринальные Пластины");
        }
      }
      if (_hasTalent(actor, /sanctified\s+cortex|освященный\s+кортекс/i)) {
        out.summaryChips.push("Освящённый Кортекс (Haywire −2, +20 vs ноосферный перехват)");
      }
    },
    testMods(actor, { skillKey, charKey }) {
      const out = [];
      const core = _hasCoreElite(actor, ["Магос Кибернетика", "Magos Cybernetica"], /доктринальные\s+пластины|полевой\s+ремонт\s+датасмита/i);
      const wafer = _lengState(actor, "doctrinaWafer")
        || _tacticChoice(actor, "cortex")
        || (["protector", "conqueror", "aegis"][_engineModeOf(actor, "Магос Кибернетика")] || "");
      if (core && skillKey === "techUse") {
        out.push(_makeModRow("w5#cyb#rig", "Полевой Ремонт Датасмита",
          "Полевой Ремонт Датасмита: калибровка и переключение пластин автоматона", { mod: 10, auto: false }));
      }
      if (wafer === "aegis" && (charKey === "wp" || skillKey === "athletics")) {
        out.push(_makeModRow("w5#cyb#aegis", "Пластина Эгида",
          "Пластина Эгида: сопротивление Подавлению и Сбиванию с ног", { mod: 20, auto: false }));
      }
      if (wafer === "protector" && !skillKey && charKey === "bs") {
        out.push(_makeModRow("w5#cyb#prot", "Пластина Протектор",
          "Пластина Протектор: огневая платформа (Auto-Stabilized, переброс BS / +1 RoF)", { mod: 10, auto: true }));
      }
      if (wafer === "conqueror") {
        if (!skillKey && charKey === "ws") {
          out.push(_makeModRow("w5#cyb#conqWs", "Пластина Завоеватель", "Пластина Завоеватель: штурм", { mod: 10, auto: true }));
        }
        if (skillKey === "dodge" || (!skillKey && charKey === "bs")) {
          out.push(_makeModRow("w5#cyb#conqPen", "Пластина Завоеватель", "Пластина Завоеватель: штраф BS/Dodge", { mod: -10, auto: true }));
        }
      }
      if (_hasTalent(actor, /sanctified\s+cortex|освященный\s+кортекс/i) && (charKey === "wp" || skillKey === "techUse")) {
        out.push(_makeModRow("w5#cyb#sanct", "Освящённый Кортекс",
          "Освящённый Кортекс: защита от ноосферного перехвата, скрапкода и вселения", { mod: 20, auto: false }));
      }
      return out;
    },
    attackMods(actor, { isMelee }) {
      const res = { hitMod: 0, dmg: 0, pen: 0, bonusDice: 0, ignoreCover: false, critBonus: 0, notes: [] };
      const wafer = _lengState(actor, "doctrinaWafer")
        || _tacticChoice(actor, "cortex")
        || (["protector", "conqueror", "aegis"][_engineModeOf(actor, "Магос Кибернетика")] || "");
      if (wafer === "protector" && !isMelee) {
        res.hitMod += 10;
        res.notes.push("Пластина Протектор: +10 BS, Auto-Stabilized, +1 RoF или переброс BS");
      } else if (wafer === "conqueror") {
        if (isMelee) {
          res.hitMod += 10;
          res.dmg += 2;
          res.notes.push("Пластина Завоеватель: +10 WS, +2 рукопашного урона");
        } else {
          res.hitMod -= 10;
          res.notes.push("Пластина Завоеватель: −10 BS");
        }
      }
      if (_hasTalent(actor, /overdrive\s+wafers|форсажные\s+пластины/i) && !isMelee) {
        res.pen += 1;
        res.notes.push("Форсажные Пластины: +1 RoF и +1 Pen на стрелковую атаку (перегрев 1d5 E)");
      }
      return res;
    },
    damageIn(actor) {
      const res = { dmgReduce: 0, psyResistBonus: 0, notes: [] };
      const wafer = _lengState(actor, "doctrinaWafer")
        || _tacticChoice(actor, "cortex")
        || (["protector", "conqueror", "aegis"][_engineModeOf(actor, "Магос Кибернетика")] || "");
      if (wafer === "aegis") {
        res.dmgReduce += 2;
        res.notes.push("Пластина Эгида: +2 AP во всех локациях");
      }
      if (_hasTalent(actor, /sanctified\s+cortex|освященный\s+кортекс/i)) {
        res.psyResistBonus += 20;
        res.notes.push("Освящённый Кортекс: +20 против ноосферного перехвата и вселения, Haywire −2");
      }
      if (_hasTalent(actor, /interposing\s+chassis|стальной\s+щит\s+датасмита/i)) {
        res.notes.push("Стальной Щит Датасмита: автоматон в 3–5 м перехватывает 1 атаку/Раунд");
      }
      return res;
    }
  }),

  // ── 3. Магос Доминус ───────────────────────────────────────────────────────
  magosDominus: Object.freeze({
    id: "magosDominus",
    name: "Магос Доминус",
    en: "Magos Dominus",
    group: "Адептус Механикус",
    traits: Object.freeze([
      "Боевой Ноосферный Контур / Split-Mind Battle Lattice",
      "Дирижёр Кантиклов Омниссии / Canticle Conductor",
      "Автосимулякра и Контркод / Master of the Macro-Machine"
    ]),
    talents: Object.freeze([
      "Canticles in Unison / Сводный Кантикл",
      "Noospheric Crossfire / Перекрёстный Ноосферный Огонь",
      "Tactical Reroute / Тактическая Перенастройка",
      "Skitarii Cohort / Когорта Скитариев",
      "Lord of the Maniple / Владыка Манипулы"
    ]),
    matchActor: _makeEliteMatcher(
      ["Магос Доминус", "Magos Dominus"],
      /боевой\s+ноосферный\s+контур|split-mind\s+battle\s+lattice|дирижер\s+кантиклов|canticle\s+conductor|автосимулякра\s+и\s+контркод|master\s+of\s+the\s+macro-machine/i,
      /canticles\s+in\s+unison|сводный\s+кантикл|noospheric\s+crossfire|перекрестный\s+ноосферный|tactical\s+reroute|тактическая\s+перенастройка|skitarii\s+cohort|когорта\s+скитариев|lord\s+of\s+the\s+maniple|владыка\s+манипулы/i
    ),
    derived(actor, out) {
      const core = _hasCoreElite(actor, ["Магос Доминус", "Magos Dominus"], /боевой\s+ноосферный\s+контур|split-mind\s+battle\s+lattice/i);
      if (core) {
        const delta = Math.max(0, _charBonus(actor, "int") - _charBonus(actor, "ag"));
        if (delta > 0) out.initMod += delta;
        out.summaryChips.push(`Боевой Ноосферный Контур (Инициатива от I.b${delta > 0 ? ` +${delta}` : ""}, +10 vs Подавление)`);
      }
      if (_hasTalent(actor, /canticles\s+in\s+unison|сводный\s+кантикл/i)) {
        out.summaryChips.push("Сводный Кантикл (−2 Когниции 1/бой, игнор Haywire ≤6 связи)");
      }
    },
    testMods(actor, { skillKey, charKey }) {
      const out = [];
      const core = _hasCoreElite(actor, ["Магос Доминус", "Magos Dominus"], /боевой\s+ноосферный\s+контур|автосимулякра/i);
      if (core && !skillKey && charKey === "wp") {
        out.push(_makeModRow("w5#dom#pin", "Боевой Ноосферный Контур",
          "Боевой Ноосферный Контур: сопротивление Подавлению в КП", { mod: 10, auto: false }));
      }
      if (core && skillKey === "techUse") {
        out.push(_makeModRow("w5#dom#jam", "Автосимулякра и Контркод",
          "Тактическое Глушение (3 Когниции): встречный Tech-Use по машинам и силовой броне", { mod: 0, auto: false, note: "Лишает 1 ОД / −10 WS/BS/Ag" }));
      }
      if (_hasTalent(actor, /skitarii\s+cohort|когорта\s+скитариев/i) && !skillKey && charKey === "inf") {
        out.push(_makeModRow("w5#dom#skit", "Когорта Скитариев",
          "Когорта Скитариев: Реквизиция оружия Механикус для когорты", { mod: 10, auto: false }));
      }
      if (_hasTalent(actor, /lord\s+of\s+the\s+maniple|владыка\s+манипулы/i) && skillKey === "command") {
        out.push(_makeModRow("w5#dom#maniple", "Владыка Манипулы",
          "Владыка Манипулы: Короткая Команда Свободным действием за 2 Когниции", { mod: 0, auto: true, note: "1/Раунд св. д." }));
      }
      return out;
    },
    attackMods(actor, { isMelee, targetIsVehicle, targetInCover }) {
      const res = { hitMod: 0, dmg: 0, pen: 0, bonusDice: 0, ignoreCover: false, critBonus: 0, notes: [] };
      const core = _hasCoreElite(actor, ["Магос Доминус", "Magos Dominus"], /боевой\s+ноосферный\s+контур/i);
      const priorityActive = Boolean(_lengState(actor, "dominusPriority") || _tacticChoice(actor, "noosphere") === "focus");
      if (core && priorityActive) {
        res.hitMod += 10;
        if (targetInCover) res.ignoreCover = true;
        res.notes.push("Приоритетная Цель Контура: +10 к попаданию, игнор тьмы и дыма");
      }
      if (!isMelee && _hasTalent(actor, /noospheric\s+crossfire|перекрестный\s+ноосферный/i)) {
        const penAdd = targetIsVehicle ? 2 : 1;
        res.pen += penAdd;
        res.notes.push(`Перекрёстный Ноосферный Огонь: +${penAdd} Pen по приоритетной цели`);
      }
      return res;
    },
    damageIn(actor) {
      const res = { dmgReduce: 0, psyResistBonus: 0, notes: [] };
      if (_hasCoreElite(actor, ["Магос Доминус", "Magos Dominus"], /боевой\s+ноосферный\s+контур/i)) {
        res.psyResistBonus += 10;
        res.notes.push("Боевой Ноосферный Контур: +10 против Подавления");
      }
      return res;
    }
  }),

  // ── 4. Магос Редуктор ──────────────────────────────────────────────────────
  magosReductor: Object.freeze({
    id: "magosReductor",
    name: "Магос Редуктор",
    en: "Magos Reductor",
    group: "Адептус Механикус",
    traits: Object.freeze([
      "Расчёт Точки Слома / Structural Weakpoint Analysis",
      "Алгебра Подрыва / Master of Demolition",
      "Когитация Осадного Огня / Siege Ballistics"
    ]),
    talents: Object.freeze([
      "Breach Specialist / Мастер Пролома",
      "Sapper's Precision / Сапёрная Выучка",
      "Ordnance Litany / Литания Орднанса",
      "Resonant Shatter / Резонансный Пробой",
      "Earthshaker / Сотрясатель Земли"
    ]),
    matchActor: _makeEliteMatcher(
      ["Магос Редуктор", "Magos Reductor"],
      /расчет\s+точки\s+слома|structural\s+weakpoint|алгебра\s+подрыва|master\s+of\s+demolition|когитация\s+осадного\s+огня|siege\s+ballistics/i,
      /breach\s+specialist|мастер\s+пролома|sapper'?s\s+precision|саперная\s+выучка|ordnance\s+litany|литания\s+орднанса|resonant\s+shatter|резонансный\s+пробой|earthshaker|сотрясатель\s+земли/i
    ),
    derived(actor, out) {
      if (_hasCoreElite(actor, ["Магос Редуктор", "Magos Reductor"], /расчет\s+точки\s+слома|алгебра\s+подрыва/i)) {
        out.summaryChips.push("Магос Редуктор: Точка Слома (+2/+4 Pen), Алгебра Подрыва (+20 Tech-Use)");
      }
    },
    testMods(actor, { skillKey }) {
      const out = [];
      const core = _hasCoreElite(actor, ["Магос Редуктор", "Magos Reductor"], /алгебра\s+подрыва|когитация\s+осадного/i);
      if (core && skillKey === "techUse") {
        out.push(_makeModRow("w5#red#demo", "Алгебра Подрыва",
          "Алгебра Подрыва: установка и обезвреживание мин и подрывных зарядов", { mod: 20, auto: false }));
      }
      if (_hasTalent(actor, /sapper'?s\s+precision|саперная\s+выучка/i) && (skillKey === "awareness" || skillKey === "techUse")) {
        out.push(_makeModRow("w5#red#sapper", "Сапёрная Выучка",
          "Сапёрная Выучка: обнаружение, маскировка и обезвреживание мин и ловушек", { mod: 20, auto: false }));
      }
      return out;
    },
    attackMods(actor, { weapon, targetIsVehicle, targetIsStructure }) {
      const res = { hitMod: 0, dmg: 0, pen: 0, bonusDice: 0, ignoreCover: false, critBonus: 0, notes: [] };
      const core = _hasCoreElite(actor, ["Магос Редуктор", "Magos Reductor"], /расчет\s+точки\s+слома|алгебра\s+подрыва/i);
      const isSiegeTarget = Boolean(targetIsVehicle || targetIsStructure);
      if (core && isSiegeTarget) {
        const highDos = _tacticChoice(actor, "weakpoint") === "scan3" || _tacticChoice(actor, "weakpoint") === "wall3";
        const penAdd = highDos ? 4 : 2;
        res.pen += penAdd;
        res.notes.push(`Расчёт Точки Слома: +${penAdd} Pen${targetIsStructure ? ", Wrecker (+1), −1d5 AP укрытия" : ""}`);
      }
      if (core && isSiegeTarget && _isExplosiveOrSiegeWeapon(weapon)) {
        res.bonusDice += 1;
        res.notes.push("Алгебра Подрыва (Направленный Пролом): +1d10 урона по рассчитанной цели");
      }
      if (isSiegeTarget && _hasTalent(actor, /breach\s+specialist|мастер\s+пролома/i)) {
        res.hitMod += 10;
        if (targetIsStructure) res.dmg += _charBonus(actor, "int");
        res.notes.push("Мастер Пролома: +10 к попаданию по укреплениям/технике (+I.b к урону конструкциям)");
      }
      if (targetIsVehicle && _hasTalent(actor, /resonant\s+shatter|резонансный\s+пробой/i)) {
        res.notes.push("Резонансный Пробой (1/бой): непоглощённый урон снимает 1d5 AP техники и даёт −10 манёврам");
      }
      return res;
    },
    damageIn() { return { dmgReduce: 0, psyResistBonus: 0, notes: [] }; }
  }),

  // ── 5. Детектив ────────────────────────────────────────────────────────────
  detective: Object.freeze({
    id: "detective",
    name: "Детектив",
    en: "Detective",
    group: "Адептус Арбитрес",
    traits: Object.freeze([
      "Глубокая Легенда / Deep Cover",
      "Сеть Осведомителей / Street Informant Web",
      "Предъявление Значка / Flash the Badge"
    ]),
    talents: Object.freeze([
      "Shadow Tail / Незримый Хвост",
      "Nose for Lies / Нюх на Ложь",
      "Double Game / Двойная Игра",
      "Badge Reveal / Сорвать Маску",
      "Break the Syndicate / Расколоть Синдикат"
    ]),
    matchActor: _makeEliteMatcher(
      ["Детектив", "Detective"],
      /глубокая\s+легенда|deep\s+cover|сеть\s+осведомителей|street\s+informant|предъявление\s+значка|flash\s+the\s+badge/i,
      /shadow\s+tail|незримый\s+хвост|nose\s+for\s+lies|нюх\s+на\s+ложь|double\s+game|двойная\s+игра|badge\s+reveal|сорвать\s+маску|break\s+the\s+syndicate|расколоть\s+синдикат/i
    ),
    derived(actor, out) {
      if (_hasCoreElite(actor, ["Детектив", "Detective"], /глубокая\s+легенда|deep\s+cover/i)) {
        const active = _lengState(actor, "detectiveCoverActive") !== false;
        out.summaryChips.push(`Детектив: ${active ? "Глубокая Легенда активна (+20 Deceive/Stealth)" : "Значок предъявлен"}`);
      }
    },
    testMods(actor, { skillKey }) {
      const out = [];
      const core = _hasCoreElite(actor, ["Детектив", "Detective"], /глубокая\s+легенда|deep\s+cover/i);
      const coverOn = _lengState(actor, "detectiveCoverActive") !== false;
      if (core && coverOn) {
        if (skillKey === "deceive" || skillKey === "stealth") {
          out.push(_makeModRow("w5#det#cover", "Глубокая Легенда",
            "Глубокая Легенда: сокрытие принадлежности к Арбитрес (1/сцену переброс)", { mod: 20, auto: false }));
        }
        if (skillKey === "charm" || skillKey === "inquiry" || skillKey === "commerce") {
          out.push(_makeModRow("w5#det#street", "Глубокая Легенда",
            "Глубокая Легенда: социальные проверки в криминальных кругах и низах улья", { mod: 10, auto: false }));
        }
      }
      if (_hasTalent(actor, /shadow\s+tail|незримый\s+хвост/i) && (skillKey === "stealth" || skillKey === "awareness")) {
        out.push(_makeModRow("w5#det#tail", "Незримый Хвост",
          "Незримый Хвост: скрытая слежка в городе, толпе или транспорте", { mod: 20, auto: false }));
      }
      if (_hasTalent(actor, /nose\s+for\s+lies|нюх\s+на\s+ложь/i) && skillKey === "scrutiny") {
        out.push(_makeModRow("w5#det#lies", "Нюх на Ложь",
          "Нюх на Ложь: 1/сцену переброс Scrutiny против Deceive + вскрытие скрытой темы", { mod: 10, auto: false, note: "1/сцену переброс" }));
      }
      return out;
    },
    attackMods(actor, { fromAmbush }) {
      const res = { hitMod: 0, dmg: 0, pen: 0, bonusDice: 0, ignoreCover: false, critBonus: 0, notes: [] };
      const revealedNow = Boolean(fromAmbush || _lengState(actor, "badgeRevealReady"));
      if (revealedNow && _hasTalent(actor, /badge\s+reveal|сорвать\s+маску/i)) {
        res.hitMod += 30;
        res.notes.push("Сорвать Маску: +30 к попаданию в ≤10 м по застигнутой цели, без Избегания");
      }
      return res;
    },
    damageIn() { return { dmgReduce: 0, psyResistBonus: 0, notes: [] }; }
  }),

  // ── 6. Астропат-Трансцендент (5/5 талантов + 3 черты) ──────────────────────
  astropathTranscendent: Object.freeze({
    id: "astropathTranscendent",
    name: "Астропат-Трансцендент",
    en: "Astropath Transcendent",
    group: "Адептус Астра Телепатика",
    traits: Object.freeze([
      "Полый Сосуд Астрономикона / Hollow Vessel of the Astronomican",
      "Отблеск Золотого Трона / Radiance of the Golden Throne",
      "Взор Сквозь Пелену / Sight of Pure Souls"
    ]),
    talents: Object.freeze([
      "Choir of One / Хор Одного",
      "Empyreal Anchor / Эмпирейный Якорь",
      "Soul Beacon / Маяк Души",
      "Witness of the Throne / Свидетель Трона",
      "The Last Message / Последнее Послание"
    ]),
    matchActor: _makeEliteMatcher(
      ["Астропат-Трансцендент", "Astropath Transcendent"],
      /полый\s+сосуд\s+астрономикона|hollow\s+vessel|отблеск\s+золотого\s+трона|radiance\s+of\s+the\s+golden\s+throne|взор\s+сквозь\s+пелену|sight\s+of\s+pure\s+souls/i,
      /choir\s+of\s+one|хор\s+одного|empyreal\s+anchor|эмпирейный\s+якорь|soul\s+beacon|маяк\s+души|witness\s+of\s+the\s+throne|свидетель\s+трона|the\s+last\s+message|последнее\s+послание/i
    ),
    derived(actor, out) {
      if (_corValue(actor) >= 21) return;
      const bpr = Math.max(1, _basePsyRating(actor));
      const core = _hasCoreElite(actor, ["Астропат-Трансцендент", "Astropath Transcendent"], /полый\s+сосуд|отблеск\s+золотого\s+трона|взор\s+сквозь\s+пелену/i);
      if (core) {
        out.summaryChips.push(`Астропат-Трансцендент: Пси-зрение ${bpr * 10} м, Маяк ${bpr * 3} м (+10 vs Порча/Одержимость), Безоп. эPR = тPR−2`);
      }
      if (_hasTalent(actor, /choir\s+of\s+one|хор\s+одного/i)) out.summaryChips.push("Хор Одного (−2 Искажение, +15 T на важное послание)");
      if (_hasTalent(actor, /empyreal\s+anchor|эмпирейный\s+якорь/i)) out.summaryChips.push(`Эмпирейный Якорь (${bpr * 5} м: Реакция +15 переброс Страх/Шок/Одержимость)`);
      if (_hasTalent(actor, /soul\s+beacon|маяк\s+души/i)) out.summaryChips.push(`Маяк Души (${bpr * 5} м: 1/бой переброс Феноменов союзным псайкерам)`);
      if (_hasTalent(actor, /witness\s+of\s+the\s+throne|свидетель\s+трона/i)) out.summaryChips.push("Свидетель Трона (1/сессию истинное видение Астрономикона)");
      if (_hasTalent(actor, /the\s+last\s+message|последнее\s+послание/i)) out.summaryChips.push(`Последнее Послание (Мученичество: 2d10+${bpr} E Sanctified демонам в ${bpr * 5} м)`);
    },
    testMods(actor, { skillKey, charKey }) {
      if (_corValue(actor) >= 21) return [];
      const out = [];
      const core = _hasCoreElite(actor, ["Астропат-Трансцендент", "Astropath Transcendent"], /полый\s+сосуд|отблеск\s+золотого\s+трона|взор\s+сквозь\s+пелену/i);
      if (core && !skillKey && charKey === "wp") {
        out.push(_makeModRow("w5#trans#beacon", "Отблеск Золотого Трона",
          "Негасимый Маяк: сопротивление Порче и Демонической Одержимости (бPR×3 м)", { mod: 10, auto: false }));
      }
      if (core && (skillKey === "awareness" || skillKey === "scrutiny" || skillKey === "psyniscience")) {
        out.push(_makeModRow("w5#trans#gaze", "Взор Сквозь Пелену",
          "Взор Сквозь Пелену: психическое зрение бPR×10 м без штрафа слепоты по существам с душой", { mod: 0, auto: true, note: "Без штрафа слепоты по одушевлённым" }));
      }
      if (_hasTalent(actor, /choir\s+of\s+one|хор\s+одного/i) && !skillKey && charKey === "t") {
        out.push(_makeModRow("w5#trans#choirOne", "Хор Одного",
          "Хор Одного: тест T за особо важное астропатическое послание (−2 Искажения)", { mod: 15, auto: false }));
      }
      if (_hasTalent(actor, /empyreal\s+anchor|эмпирейный\s+якорь/i) && !skillKey && charKey === "wp") {
        out.push(_makeModRow("w5#trans#anchor", "Эмпирейный Якорь",
          "Эмпирейный Якорь (1/сцену Реакция, +1 Уст.): переброс Страха/Шока/Одержимости с +15", { mod: 15, auto: false, note: "Переброс +15" }));
      }
      if (_hasTalent(actor, /soul\s+beacon|маяк\s+души/i) && (skillKey === "psyniscience" || charKey === "wp")) {
        out.push(_makeModRow("w5#trans#soulBeacon", "Маяк Души",
          "Маяк Души (1/бой): переброс таблицы Феноменов в радиусе бPR×5 м", { mod: 0, auto: false, note: "1/бой переброс Феноменов" }));
      }
      if (_hasTalent(actor, /witness\s+of\s+the\s+throne|свидетель\s+трона/i) && skillKey === "psyniscience") {
        out.push(_makeModRow("w5#trans#witness", "Свидетель Трона",
          "Свидетель Трона (1/сессию): 1 ч медитации → правдивое видение угрозы/предателя", { mod: 0, auto: false, note: "1/сессию видение" }));
      }
      return out;
    },
    attackMods(actor, { targetIsDaemon }) {
      const res = { hitMod: 0, dmg: 0, pen: 0, bonusDice: 0, ignoreCover: false, critBonus: 0, notes: [] };
      if (_corValue(actor) >= 21) return res;
      if (targetIsDaemon && _hasTalent(actor, /the\s+last\s+message|последнее\s+послание/i)) {
        res.notes.push(`Последнее Послание (при Мученичестве): 2d10+${Math.max(1, _basePsyRating(actor))} непогл. E Sanctified демонам`);
      }
      return res;
    },
    damageIn(actor, { isDaemon, isPsy } = {}) {
      const res = { dmgReduce: 0, psyResistBonus: 0, notes: [] };
      if (_corValue(actor) >= 21) return res;
      const core = _hasCoreElite(actor, ["Астропат-Трансцендент", "Astropath Transcendent"], /отблеск\s+золотого\s+трона|полый\s+сосуд/i);
      if (core) {
        res.psyResistBonus += 10;
        res.notes.push("Негасимый Маяк: +10 против Порчи и Одержимости");
      }
      if (_hasTalent(actor, /empyreal\s+anchor|эмпирейный\s+якорь/i) && (isDaemon || isPsy)) {
        res.psyResistBonus += 15;
        res.notes.push("Эмпирейный Якорь: переброс с +15 против ментального удара");
      }
      if (_hasTalent(actor, /soul\s+beacon|маяк\s+души/i)) {
        res.notes.push("Маяк Души: 1/бой переброс таблицы Феноменов");
      }
      return res;
    }
  }),

  // ── 7. Имагифер ────────────────────────────────────────────────────────────
  imagifier: Object.freeze({
    id: "imagifier",
    name: "Имагифер",
    en: "Imagifier",
    group: "Адепта Сороритас",
    traits: Object.freeze([
      "Сказания о Святой / Tales of the Saint",
      "Священный Якорь / Sacred Anchor",
      "Сосуд Чудес / Vessel of Miracles"
    ]),
    talents: Object.freeze([
      "Not One Step Back / Ни Шагу Назад",
      "Rally to the Standard / Сбор у Святыни",
      "Icon of the Saint / Образ Святой",
      "Litany of Two Tales / Двойная Хвала",
      "Unfallen Banner / Несокрушимая Святыня"
    ]),
    matchActor: _makeEliteMatcher(
      ["Имагифер", "Imagifier"],
      /сказания\s+о\s+святой|tales\s+of\s+the\s+saint|священный\s+якорь|sacred\s+anchor|сосуд\s+чудес|vessel\s+of\s+miracles/i,
      /not\s+one\s+step\s+back|ни\s+шагу\s+назад|rally\s+to\s+the\s+standard|сбор\s+у\s+святыни|icon\s+of\s+the\s+saint|образ\s+святой|litany\s+of\s+two\s+tales|двойная\s+хвала|unfallen\s+banner|несокрушимая\s+святыня/i
    ),
    derived(actor, out) {
      const core = _hasCoreElite(actor, ["Имагифер", "Imagifier"], /сказания\s+о\s+святой|священный\s+якорь/i);
      const tale = _lengState(actor, "imagifierTale")
        || _tacticChoice(actor, "tale")
        || (["warrior", "stoic", "holy"][_engineModeOf(actor, "Имагифер")] || "");
      const radius = Math.max(1, _charBonus(actor, "wp")) * 3 + (_hasTalent(actor, /icon\s+of\s+the\s+saint|образ\s+святой/i) ? 2 : 0);
      if (core || tale) {
        const labels = {
          warrior: `Сказание Воительницы (+1 урон ближн., ${radius} м)`,
          stoic: `Сказание Стойкой (−1 входящий Pen, ${radius} м)`,
          holy: `Сказание Праведницы (+10 Мораль/Страх/Подавление, ${radius} м)`
        };
        out.summaryChips.push(`Имагифер · ${labels[tale] || `Симулякрум (${radius} м)`}`);
      }
    },
    testMods(actor, { skillKey, charKey }) {
      const out = [];
      const tale = _lengState(actor, "imagifierTale")
        || _tacticChoice(actor, "tale")
        || (["warrior", "stoic", "holy"][_engineModeOf(actor, "Имагифер")] || "");
      if (tale === "holy" && !skillKey && charKey === "wp") {
        out.push(_makeModRow("w5#img#holy", "Сказание Праведницы",
          "Сказание Праведницы: Мораль, Страх и Подавление в ауре Симулякрума", { mod: 10, auto: true }));
      }
      if (_hasTalent(actor, /rally\s+to\s+the\s+standard|сбор\s+у\s+святыни/i) && !skillKey && charKey === "wp") {
        out.push(_makeModRow("w5#img#rally", "Сбор у Святыни",
          "Сбор у Святыни: дополнительный тест сброса Подавления/Паники в начале Хода", { mod: 10, auto: false }));
      }
      if (_hasTalent(actor, /not\s+one\s+step\s+back|ни\s+шагу\s+назад/i) && (!skillKey && (charKey === "wp" || charKey === "s") || skillKey === "athletics")) {
        out.push(_makeModRow("w5#img#step", "Ни Шагу Назад",
          "Ни Шагу Назад (1/Раунд): переброс Подавления или сопротивления Отбрасыванию", { mod: 0, auto: false, note: "1/Раунд переброс" }));
      }
      return out;
    },
    attackMods(actor, { isMelee }) {
      const res = { hitMod: 0, dmg: 0, pen: 0, bonusDice: 0, ignoreCover: false, critBonus: 0, notes: [] };
      const tale = _lengState(actor, "imagifierTale")
        || _tacticChoice(actor, "tale")
        || (["warrior", "stoic", "holy"][_engineModeOf(actor, "Имагифер")] || "");
      if (isMelee && tale === "warrior") {
        res.dmg += 1;
        res.notes.push("Сказание Воительницы: +1 к S.b в расчёте урона ближнего боя");
      }
      return res;
    },
    damageIn(actor, { pen = 0, isDaemon = false } = {}) {
      const res = { dmgReduce: 0, psyResistBonus: 0, notes: [] };
      const tale = _lengState(actor, "imagifierTale")
        || _tacticChoice(actor, "tale")
        || (["warrior", "stoic", "holy"][_engineModeOf(actor, "Имагифер")] || "");
      if (tale === "stoic") {
        res.dmgReduce += pen > 0 ? Math.min(1, pen) : 1;
        res.notes.push("Сказание Стойкой: входящее пробитие (Pen) уменьшено на 1");
      }
      if (tale === "holy") {
        res.psyResistBonus += 10;
        res.notes.push("Сказание Праведницы: +10 к Морали, Страху и Подавлению");
      }
      if (isDaemon && _hasCoreElite(actor, ["Имагифер", "Imagifier"], /священный\s+якорь|sacred\s+anchor/i)) {
        res.notes.push("Священный Якорь: демоны в W.b м от Симулякрума получают −10 к атакам");
      }
      return res;
    }
  }),

  // ── 8. Канонисса ───────────────────────────────────────────────────────────
  canoness: Object.freeze({
    id: "canoness",
    name: "Канонисса",
    en: "Canoness",
    group: "Адепта Сороритас",
    traits: Object.freeze([
      "Хор Истинной Веры / Choir of Faith",
      "Доктрина Святой Троицы / Doctrine of the Holy Trinity",
      "Устав Приората / Mandate of the Order"
    ]),
    talents: Object.freeze([
      "Vow of the Commander / Обет Командира",
      "Formation of the Sororitas / Строй Сороритас",
      "Anointed Blade / Освящённый Клинок",
      "In the Name of the Order / Во Имя Ордена",
      "Lead the Righteous / Веди Праведных"
    ]),
    matchActor: _makeEliteMatcher(
      ["Канонисса", "Canoness"],
      /хор\s+истинной\s+веры|choir\s+of\s+faith|доктрина\s+святой\s+троицы|doctrine\s+of\s+the\s+holy\s+trinity|устав\s+приората|mandate\s+of\s+the\s+order/i,
      /vow\s+of\s+the\s+commander|обет\s+командира|formation\s+of\s+the\s+sororitas|строй\s+сороритас|anointed\s+blade|освященный\s+клинок|in\s+the\s+name\s+of\s+the\s+order|во\s+имя\s+ордена|lead\s+the\s+righteous|веди\s+праведных/i
    ),
    derived(actor, out) {
      if (_hasCoreElite(actor, ["Канонисса", "Canoness"], /хор\s+истинной\s+веры|доктрина\s+святой\s+троицы/i)) {
        out.summaryChips.push("Канонисса: Хор Истинной Веры · Доктрина Святой Троицы (+10/+2 Pen)");
      }
      if (_hasTalent(actor, /formation\s+of\s+the\s+sororitas|строй\s+сороритас/i)) {
        out.summaryChips.push("Строй Сороритас (+5 Мораль, +1 AP против взрывов в 5 м от Сестёр)");
      }
    },
    testMods(actor, { skillKey, charKey }) {
      const out = [];
      if (_hasTalent(actor, /vow\s+of\s+the\s+commander|обет\s+командира/i) && skillKey === "command") {
        const prayerOn = Boolean(_getFlag(actor, "activePrayer")?.rounds > 0);
        out.push(_makeModRow("w5#can#vow", "Обет Командира",
          "Обет Командира: бонус к Command при активной Молитве Воодушевления", { mod: 10, auto: prayerOn }));
      }
      if (_hasTalent(actor, /formation\s+of\s+the\s+sororitas|строй\s+сороритас/i) && !skillKey && charKey === "wp") {
        out.push(_makeModRow("w5#can#form", "Строй Сороритас",
          "Строй Сороритас: +5 к Морали плечом к плечу с Сёстрами в 5 м", { mod: 5, auto: false }));
      }
      if (_hasTalent(actor, /anointed\s+blade|освященный\s+клинок/i) && skillKey === "parry") {
        out.push(_makeModRow("w5#can#parry", "Освящённый Клинок",
          "Освящённый Клинок: Парирование личным клинком против демонов и одержимых", { mod: 10, auto: false }));
      }
      if (_hasTalent(actor, /lead\s+the\s+righteous|веди\s+праведных/i) && skillKey === "command") {
        out.push(_makeModRow("w5#can#lead", "Веди Праведных",
          "Веди Праведных (1/бой, 1 ОС): автопроход Подавления и переброс WS/BS для Сестёр в КП", { mod: 0, auto: false, note: "Боевая клятва" }));
      }
      return out;
    },
    attackMods(actor, { isMelee, weapon, rofMode, targetCondemned }) {
      const res = { hitMod: 0, dmg: 0, pen: 0, bonusDice: 0, ignoreCover: false, critBonus: 0, notes: [] };
      const core = _hasCoreElite(actor, ["Канонисса", "Canoness"], /доктрина\s+святой\s+троицы|устав\s+приората/i);
      if (core && targetCondemned && (_isTrinityWeapon(weapon) || (isMelee && _isSwordOrEviscerator(weapon)))) {
        res.hitMod += 10;
        res.pen += 2;
        res.notes.push("Доктрина Святой Троицы (Осуждённая цель): +10 попадание, +2 Pen");
      }
      if (core && isMelee && rofMode === "charge") {
        res.pen += 1;
        res.notes.push("Устав Приората (Натиск): +1 Pen в Натиске");
      }
      if (isMelee && _isSwordOrEviscerator(weapon) && _hasTalent(actor, /anointed\s+blade|освященный\s+клинок/i)) {
        res.dmg += 1;
        res.pen += 1;
        res.notes.push("Освящённый Клинок: +1 Dmg, +1 Pen, Sanctified");
      }
      return res;
    },
    damageIn(actor, { isBlast = false, dmgType = "" } = {}) {
      const res = { dmgReduce: 0, psyResistBonus: 0, notes: [] };
      if (_hasTalent(actor, /formation\s+of\s+the\s+sororitas|строй\s+сороритас/i)) {
        res.psyResistBonus += 5;
        if (isBlast || _norm(dmgType) === "x" || _norm(dmgType) === "explosive") {
          res.dmgReduce += 1;
          res.notes.push("Строй Сороритас: +1 AP против взрывных атак (X)");
        }
      }
      return res;
    }
  }),

  // ── 9. Крестоносец ─────────────────────────────────────────────────────────
  crusader: Object.freeze({
    id: "crusader",
    name: "Крестоносец",
    en: "Crusader",
    group: "Экклезиархия / Инквизиция",
    traits: Object.freeze([
      "Щит Дома Клинка / Aegis of the House",
      "Школа Клинка и Щита / Stance of Blade and Shield",
      "Безмолвное Бдение / Silent Vigil"
    ]),
    talents: Object.freeze([
      "Wall of Iron Faith / Стена Стойкости",
      "Shield Slam / Таранный Удар Щитом",
      "Oathsworn / Присягнувший",
      "Intercessor's Step / Шаг Заступника",
      "Blade of Purgation / Клинок Очищения"
    ]),
    matchActor: _makeEliteMatcher(
      ["Крестоносец", "Crusader"],
      /щит\s+дома\s+клинка|aegis\s+of\s+the\s+house|школа\s+клинка\s+и\s+щита|stance\s+of\s+blade\s+and\s+shield|безмолвное\s+бдение|silent\s+vigil/i,
      /wall\s+of\s+iron\s+faith|стена\s+стойкости|shield\s+slam|таранный\s+удар\s+щитом|oathsworn|присягнувший|intercessor'?s\s+step|шаг\s+заступника|blade\s+of\s+purgation|клинок\s+очищения/i
    ),
    derived(actor, out) {
      if (_hasCoreElite(actor, ["Крестоносец", "Crusader"], /щит\s+дома\s+клинка|школа\s+клинка\s+и\s+щита/i)) {
        out.summaryChips.push("Крестоносец: Щит Дома Клинка (+2 AP vs Варп, +5 Storm Shield), Школа Клинка и Щита");
      }
      if (_hasTalent(actor, /oathsworn|присягнувший/i)) {
        out.summaryChips.push("Присягнувший (авто-успех Страх 1–2, +20 vs Страх 3+, 1/Раунд W+0 игнор Оглушения)");
      }
    },
    testMods(actor, { skillKey, charKey }) {
      const out = [];
      const core = _hasCoreElite(actor, ["Крестоносец", "Crusader"], /безмолвное\s+бдение|silent\s+vigil|щит\s+дома\s+клинка/i);
      if (core && !skillKey && charKey === "wp") {
        out.push(_makeModRow("w5#crus#vigil", "Безмолвное Бдение",
          "Безмолвное Бдение: Мораль и сопротивление Intimidate/Charm/предательству", { mod: 10, auto: true }));
      }
      if (_hasTalent(actor, /wall\s+of\s+iron\s+faith|стена\s+стойкости/i) && skillKey === "parry") {
        out.push(_makeModRow("w5#crus#wall", "Стена Стойкости",
          "Стена Стойкости: Парирование щитом в Защитной или Прикрывающей Стойке", { mod: 10, auto: false }));
      }
      if (_hasTalent(actor, /oathsworn|присягнувший/i) && !skillKey && charKey === "wp") {
        out.push(_makeModRow("w5#crus#oath", "Присягнувший",
          "Присягнувший: авто-успех Страх 1–2, +20 против Страха 3+ (при видимом Подопечном)", { mod: 20, auto: false }));
      }
      return out;
    },
    attackMods(actor, { isMelee, weapon, targetIsDaemon, targetIsPossessed, targetIsHatred }) {
      const res = { hitMod: 0, dmg: 0, pen: 0, bonusDice: 0, ignoreCover: false, critBonus: 0, notes: [] };
      if (!isMelee) return res;
      if (_isShieldWeapon(weapon) && _hasTalent(actor, /wall\s+of\s+iron\s+faith|стена\s+стойкости/i)) {
        res.hitMod += 10;
        res.notes.push("Стена Стойкости: игнорирует −10 Defensive при наступательной атаке щитом");
      }
      if (_isShieldWeapon(weapon) && _hasTalent(actor, /shield\s+slam|таранный\s+удар\s+щитом/i)) {
        res.pen += 1;
        res.notes.push("Таранный Удар Щитом: +1 Pen и Concussive (1)");
      }
      if (_isSwordOrEviscerator(weapon) && _hasTalent(actor, /blade\s+of\s+purgation|клинок\s+очищения/i)
        && (targetIsDaemon || targetIsPossessed || targetIsHatred)) {
        res.pen += 2;
        const alreadySanctified = /sanctified|освящ/i.test(_weaponHay(weapon))
          || (Array.isArray(weapon?.system?.weaponProps) && weapon.system.weaponProps.some(p => _norm(typeof p === "string" ? p : p?.key) === "sanctified"));
        if (alreadySanctified && (targetIsDaemon || targetIsPossessed)) res.dmg += 2;
        res.notes.push(`Клинок Очищения: +2 Pen, Sanctified${alreadySanctified && (targetIsDaemon || targetIsPossessed) ? ", +2 Dmg" : ""}`);
      }
      return res;
    },
    damageIn(actor, { isDaemon = false, isPossessed = false, isWarpWeapon = false } = {}) {
      const res = { dmgReduce: 0, psyResistBonus: 0, notes: [] };
      const core = _hasCoreElite(actor, ["Крестоносец", "Crusader"], /щит\s+дома\s+клинка|безмолвное\s+бдение/i);
      if (core) {
        res.psyResistBonus += 10;
        if (isDaemon || isPossessed || isWarpWeapon) {
          const tower = _hasEquippedShield(actor, /scutum|boarding|башен|абордаж/i);
          const apBonus = tower ? 3 : 2;
          res.dmgReduce += apBonus;
          res.notes.push(`Щит Дома Клинка: +${apBonus} AP против нечисти/Warp Weapon (не игнорируется Warp Weapon)`);
        }
      }
      if (_hasTalent(actor, /oathsworn|присягнувший/i)) {
        res.psyResistBonus += 20;
        res.notes.push("Присягнувший: авто-успех Страх 1–2, +20 vs Страх 3+");
      }
      return res;
    }
  }),

  // ── 10. Виндикар ───────────────────────────────────────────────────────────
  vindicare: Object.freeze({
    id: "vindicare",
    name: "Виндикар",
    en: "Vindicare Assassin",
    group: "Официо Ассасинорум",
    traits: Object.freeze([
      "Баллистическое Досье / Ballistic Dossier",
      "Мёртвый Насест / Silent Perch",
      "Владыка Экзитуса / Master of the Exitus"
    ]),
    talents: Object.freeze([
      "Deadshot Recalibration / Поправка Ветра и Сердца",
      "Neural Mask Link / Прямой Канал Маски",
      "Banked Shot / Расчётный Рикошет",
      "Overwatch of the Spire / Караул Шпиля",
      "Headshot Verdict / Приговор Экзитуса"
    ]),
    matchActor: _makeEliteMatcher(
      ["Виндикар", "Vindicare", "Vindicare Assassin"],
      /баллистическое\s+досье|ballistic\s+dossier|мертвый\s+насест|silent\s+perch|владыка\s+экзитуса|master\s+of\s+the\s+exitus/i,
      /deadshot\s+recalibration|поправка\s+ветра\s+и\s+сердца|neural\s+mask\s+link|прямой\s+канал\s+маски|banked\s+shot|расчетный\s+рикошет|overwatch\s+of\s+the\s+spire|караул\s+шпиля|headshot\s+verdict|приговор\s+экзитуса/i
    ),
    derived(actor, out) {
      if (_hasCoreElite(actor, ["Виндикар", "Vindicare", "Vindicare Assassin"], /баллистическое\s+досье|мертвый\s+насест/i)) {
        const perch = Boolean(_lengState(actor, "vindicarePerch"));
        out.summaryChips.push(`Виндикар: ${perch ? "Мёртвый Насест активен (Awareness−30)" : "Баллистическое Досье и Экзитус"}`);
      }
      if (_hasTalent(actor, /neural\s+mask\s+link|прямой\s+канал\s+маски/i)) {
        out.summaryChips.push("Прямой Канал Маски (Spy Mask с I.b 4+, +10 контрснайперский Awareness)");
      }
    },
    testMods(actor, { skillKey }) {
      const out = [];
      const core = _hasCoreElite(actor, ["Виндикар", "Vindicare", "Vindicare Assassin"], /мертвый\s+насест|silent\s+perch/i);
      if (core && skillKey === "stealth" && _lengState(actor, "vindicarePerch")) {
        out.push(_makeModRow("w5#vin#perch", "Мёртвый Насест",
          "Мёртвый Насест: обнаружение единым тестом Awareness−30", { mod: 30, auto: true }));
      }
      if (_hasTalent(actor, /neural\s+mask\s+link|прямой\s+канал\s+маски/i) && skillKey === "awareness") {
        out.push(_makeModRow("w5#vin#mask", "Прямой Канал Маски",
          "Прямой Канал Маски: контрснайперский поиск", { mod: 10, auto: false }));
      }
      return out;
    },
    attackMods(actor, { isMelee, weapon, aimed, calledShot, targetInCover, overwatch }) {
      const res = { hitMod: 0, dmg: 0, pen: 0, bonusDice: 0, ignoreCover: false, critBonus: 0, notes: [] };
      if (isMelee) return res;
      const core = _hasCoreElite(actor, ["Виндикар", "Vindicare", "Vindicare Assassin"], /баллистическое\s+досье|владыка\s+экзитуса/i);
      const isExitus = !weapon || _isExitusWeapon(weapon);
      const chambered = String(_lengState(actor, "exitusRound") || "").toLowerCase();

      if (core && aimed) {
        res.hitMod += 20;
        res.ignoreCover = true;
        res.notes.push("Баллистическое Досье (Выверенный Выстрел): +20 BS (+40 Accurate), игнор ½ AP укрытий, −20 Dodge цели");
      }
      if (core && isExitus && chambered) {
        if (chambered === "shieldbreaker") {
          res.pen += 4;
          res.notes.push("Патрон Экзитус Shieldbreaker: игнор силовых полей, +4 Pen");
        } else if (chambered === "turbopenetrator") {
          res.pen += 5;
          res.bonusDice += 1;
          res.notes.push("Патрон Экзитус Turbopenetrator: +5 Pen, бронебойные кубы");
        } else if (chambered === "hellfire") {
          res.dmg += 3;
          res.notes.push("Патрон Экзитус Hellfire: Toxic (3), мутагенный урон");
        }
      }
      if (_hasTalent(actor, /deadshot\s+recalibration|поправка\s+ветра\s+и\s+сердца/i)) {
        res.notes.push("Поправка Ветра и Сердца: 1/бой переброс BS, игнор погодных/дымовых помех в Spy Mask");
      }
      if (_hasTalent(actor, /banked\s+shot|расчетный\s+рикошет/i) && targetInCover) {
        res.ignoreCover = true;
        res.notes.push("Расчётный Рикошет (−20 BS): игнор укрытия с отражающей стороны");
      }
      if (_hasTalent(actor, /overwatch\s+of\s+the\s+spire|караул\s+шпиля/i) && overwatch) {
        res.hitMod += 10;
        res.bonusDice += 1;
        res.notes.push("Караул Шпиля: +10 BS (+20 Accurate) и +1d10 Accurate на прерывающем выстреле");
      }
      if (_hasTalent(actor, /headshot\s+verdict|приговор\s+экзитуса/i) && isExitus && (calledShot || aimed)) {
        res.critBonus += 1;
        res.notes.push("Приговор Экзитуса: −1 к порогу Extreme, выбор лучшего из 2d5 по таблице Критов");
      }
      return res;
    },
    damageIn() { return { dmgReduce: 0, psyResistBonus: 0, notes: [] }; }
  }),

  // ── 11. Щит-Капитан ────────────────────────────────────────────────────────
  shieldCaptain: Object.freeze({
    id: "shieldCaptain",
    name: "Щит-Капитан",
    en: "Shield-Captain",
    group: "Адептус Кустодес",
    traits: Object.freeze([
      "Школы Ка'та / Martial Ka'tah",
      "Воинство Львов / Shield-Host Coordination",
      "Мастер Кровавых Игр / Master of the Blood Games"
    ]),
    talents: Object.freeze([
      "Stance Mastery / Непрерывность Ка'та",
      "Auramite Temper / Закалка Аурамита",
      "Sworn Guardian / Клятвенный Страж",
      "Coordinated Apex / Апекс-Удар Воинства",
      "Peerless Exemplar / Избранник Десяти Тысяч"
    ]),
    matchActor: _makeEliteMatcher(
      ["Щит-Капитан", "Shield-Captain", "Shield Captain"],
      /школы\s+ка['’]?та|martial\s+ka['’]?tah|воинство\s+львов|shield-host\s+coordination|мастер\s+кровавых\s+игр|master\s+of\s+the\s+blood\s+games/i,
      /stance\s+mastery|непрерывность\s+ка['’]?та|auramite\s+temper|закалка\s+аурамита|sworn\s+guardian|клятвенный\s+страж|coordinated\s+apex|апекс-удар\s+воинства|peerless\s+exemplar|избранник\s+десяти\s+тысяч/i
    ),
    derived(actor, out) {
      const core = _hasCoreElite(actor, ["Щит-Капитан", "Shield-Captain", "Shield Captain"], /школы\s+ка['’]?та|мастер\s+кровавых\s+игр/i);
      if (core) {
        const delta = Math.max(0, _charBonus(actor, "int") - _charBonus(actor, "ag"));
        if (delta > 0) out.initMod += delta;
      }
      const stance = _lengState(actor, "kataStance")
        || _tacticChoice(actor, "kata")
        || (["kaptaris", "dacatari", "rendax"][_engineModeOf(actor, "Щит-Капитан")] || "");
      if (stance === "kaptaris") {
        out.speedMod -= 2;
        out.summaryChips.push("Щит-Капитан · Ка’та Каптаракс (+10 Parry/Давление/Финт, −2 SPD)");
      } else if (stance === "dacatari") {
        out.summaryChips.push("Щит-Капитан · Ка’та Дактарай (+2 Магнитуда Орд, распределение Swift Attack)");
      } else if (stance === "rendax") {
        out.summaryChips.push("Щит-Капитан · Ка’та Рендакс (+2 Pen, Felling 2 по Размеру 2+/технике)");
      } else if (core) {
        out.summaryChips.push("Щит-Капитан: Высшие Стойки Ка’та и Мастер Кровавых Игр");
      }
      if (_hasTalent(actor, /auramite\s+temper|закалка\s+аурамита/i)) {
        out.summaryChips.push("Закалка Аурамита (−2 Pen от Power/Melta/Lance, 1/бой −2 к 1d5 Крита)");
      }
    },
    testMods(actor, { skillKey, charKey, spec }) {
      const out = [];
      const core = _hasCoreElite(actor, ["Щит-Капитан", "Shield-Captain", "Shield Captain"], /школы\s+ка['’]?та|мастер\s+кровавых\s+игр/i);
      const stance = _lengState(actor, "kataStance")
        || _tacticChoice(actor, "kata")
        || (["kaptaris", "dacatari", "rendax"][_engineModeOf(actor, "Щит-Капитан")] || "");
      if (stance === "kaptaris") {
        if (skillKey === "parry") {
          out.push(_makeModRow("w5#sc#kapParry", "Ка’та Каптаракс",
            "Ка’та Каптаракс: Парирование и удержание Выхода из Боя", { mod: 10, auto: true }));
        }
        if (!skillKey && charKey === "ws") {
          out.push(_makeModRow("w5#sc#kapWs", "Ка’та Каптаракс",
            "Ка’та Каптаракс: Давление, Финт и сопротивление Вольту", { mod: 10, auto: false }));
        }
      }
      if (stance === "rendax" && (skillKey === "dodge" || skillKey === "parry")) {
        out.push(_makeModRow("w5#sc#renEvade", "Ка’та Рендакс",
          "Ка’та Рендакс: штраф Избегания от посторонних противников", { mod: -10, auto: false }));
      }
      if (core && (skillKey === "command" || (skillKey === "scholasticLore" && (!spec || specialtyMatches(spec, "Tactica Imperialis"))))) {
        out.push(_makeModRow("w5#sc#bloodGames", "Мастер Кровавых Игр",
          "Вскрытие Ловушки (1/бой Реакция): срыв вражеской Команды или засады", { mod: 0, auto: false, note: "Снятие Врасплох" }));
      }
      if (_hasTalent(actor, /sworn\s+guardian|клятвенный\s+страж/i) && skillKey === "parry") {
        out.push(_makeModRow("w5#sc#sworn", "Клятвенный Страж",
          "Клятвенный Страж: Парирование по Bodyguard ради Охраняемого (+Counter Attack)", { mod: 10, auto: false }));
      }
      return out;
    },
    attackMods(actor, { isMelee, targetIsVehicle, targetSize = 0 }) {
      const res = { hitMod: 0, dmg: 0, pen: 0, bonusDice: 0, ignoreCover: false, critBonus: 0, notes: [] };
      const stance = _lengState(actor, "kataStance")
        || _tacticChoice(actor, "kata")
        || (["kaptaris", "dacatari", "rendax"][_engineModeOf(actor, "Щит-Капитан")] || "");
      const isBig = Boolean(targetIsVehicle || Number(targetSize) >= 2);
      if (isMelee && stance === "rendax" && isBig) {
        res.pen += 2;
        res.notes.push("Ка’та Рендакс: +2 Pen и Felling (2/+1) по Размеру 2+/технике/Сверхброне");
      } else if (isMelee && stance === "dacatari") {
        if (isBig) {
          res.pen -= 2;
          res.notes.push("Ка’та Дактарай: −2 Pen по одиночной цели Размера 2+");
        } else {
          res.dmg += 2;
          res.notes.push("Ка’та Дактарай: +2 к Магнитуде Орд и распределение Swift Attack");
        }
      }
      if (_hasTalent(actor, /coordinated\s+apex|апекс-удар\s+воинства/i)) {
        res.notes.push("Апекс-Удар Воинства: −2 AP цели при залпе ≥2 союзников");
      }
      return res;
    },
    damageIn(actor, { isPowerField = false, isMelta = false, isLance = false, pen = 0, isExtreme = false } = {}) {
      const res = { dmgReduce: 0, psyResistBonus: 0, notes: [] };
      if (_hasTalent(actor, /auramite\s+temper|закалка\s+аурамита/i)) {
        const wearsAuramite = _hasEquippedArmor(actor, /аурамит|аллари|auramite|allarus/i)
          || !_actorItems(actor).some(i => i?.type === "armor" && i.system?.equipped);
        if (wearsAuramite && (isPowerField || isMelta || isLance || pen > 0)) {
          res.dmgReduce += pen > 0 ? Math.min(2, pen) : 2;
          res.notes.push("Закалка Аурамита: снижает Pen атак Power Field/Melta/Lance на 2");
        }
        if (isExtreme) {
          res.notes.push("Закалка Аурамита (1/бой): −2 к броску 1d5 таблицы Критических Повреждений");
        }
      }
      return res;
    }
  })
});

// ═════════════════════════════════════════════════════════════════════════════
// 3. ПУБЛИЧНОЕ ЧИСТОЕ L1 API
// ═════════════════════════════════════════════════════════════════════════════

// Предкомпилированный битовый индекс для O(1) сопоставления по имени предмета Wave 5A.
const _W5A_SPEC_ENTRIES = Object.freeze(
  Object.values(LOYALIST_ELITE_WAVE5_SPECS).map((spec, bit) => Object.freeze({
    spec,
    bitMask: 1 << bit,
    meta: spec.matchActor?._w5aMeta || null
  }))
);
const _W5A_ELITE_BIT_MAP = new Map();
const _w5aTraitSources = [];
const _w5aTalentSources = [];
for (const { bitMask, meta } of _W5A_SPEC_ENTRIES) {
  if (!meta) continue;
  for (const nm of meta.eliteSet) _W5A_ELITE_BIT_MAP.set(nm, (_W5A_ELITE_BIT_MAP.get(nm) || 0) | bitMask);
  if (meta.traitRx) _w5aTraitSources.push(`(?:${meta.traitRx.source})`);
  if (meta.talentRx) _w5aTalentSources.push(`(?:${meta.talentRx.source})`);
}
const _W5A_ALL_TRAIT_RE = _w5aTraitSources.length ? new RegExp(_w5aTraitSources.join("|")) : null;
const _W5A_ALL_TALENT_RE = _w5aTalentSources.length ? new RegExp(_w5aTalentSources.join("|")) : null;

const _W5A_TRAIT_MASK_CACHE = new Map();
const _W5A_TALENT_MASK_CACHE = new Map();
const _W5A_MASK_CACHE_MAX = 2048;

function _w5aTraitMask(rawName) {
  if (typeof rawName !== "string") rawName = rawName == null ? "" : String(rawName);
  if (!rawName) return 0;
  const hit = _W5A_TRAIT_MASK_CACHE.get(rawName);
  if (hit !== undefined) return hit;
  const n = _norm(rawName);
  let mask = 0;
  if (n && _W5A_ALL_TRAIT_RE && _W5A_ALL_TRAIT_RE.test(n)) {
    for (let i = 0; i < _W5A_SPEC_ENTRIES.length; i++) {
      const e = _W5A_SPEC_ENTRIES[i];
      if (e.meta?.traitRx && e.meta.traitRx.test(n)) mask |= e.bitMask;
    }
  }
  if (_W5A_TRAIT_MASK_CACHE.size >= _W5A_MASK_CACHE_MAX) _W5A_TRAIT_MASK_CACHE.clear();
  _W5A_TRAIT_MASK_CACHE.set(rawName, mask);
  return mask;
}

function _w5aTalentMask(rawName) {
  if (typeof rawName !== "string") rawName = rawName == null ? "" : String(rawName);
  if (!rawName) return 0;
  const hit = _W5A_TALENT_MASK_CACHE.get(rawName);
  if (hit !== undefined) return hit;
  const n = _norm(rawName);
  let mask = 0;
  if (n && _W5A_ALL_TALENT_RE && _W5A_ALL_TALENT_RE.test(n)) {
    for (let i = 0; i < _W5A_SPEC_ENTRIES.length; i++) {
      const e = _W5A_SPEC_ENTRIES[i];
      if (e.meta?.talentRx && e.meta.talentRx.test(n)) mask |= e.bitMask;
    }
  }
  if (_W5A_TALENT_MASK_CACHE.size >= _W5A_MASK_CACHE_MAX) _W5A_TALENT_MASK_CACHE.clear();
  _W5A_TALENT_MASK_CACHE.set(rawName, mask);
  return mask;
}

function _activeWave5Specs(actor) {
  if (!actor) return [];
  let mask = 0;
  const elites = _actorElites(actor);
  for (let i = 0; i < elites.length; i++) mask |= (_W5A_ELITE_BIT_MAP.get(elites[i]) || 0);
  const list = _actorItems(actor);
  for (let i = 0; i < list.length; i++) {
    const it = list[i];
    if (!it || it.system?.disabled) continue;
    const t = it.type;
    if (t === "trait") mask |= _w5aTraitMask(it.name);
    else if (t === "talent") mask |= _w5aTalentMask(it.name);
    else if (t === "ability") mask |= (_w5aTraitMask(it.name) | _w5aTalentMask(it.name));
  }
  if (mask === 0) return [];
  const out = [];
  for (let i = 0; i < _W5A_SPEC_ENTRIES.length; i++) {
    const e = _W5A_SPEC_ENTRIES[i];
    if (mask & e.bitMask) out.push(e.spec);
  }
  return out;
}

/** Агрегирует производные бонусы 11 элитных архетипов Лоялистов/Механикум Wave 5A. */
export function resolveLoyalistEliteWave5Derived(actor) {
  const out = {
    initMod: 0,
    speedMod: 0,
    charBonus: {},
    charValueBonus: {},
    armourAll: 0,
    summaryChips: []
  };
  for (const spec of _activeWave5Specs(actor)) {
    spec.derived?.(actor, out);
  }
  return out;
}

/** Возвращает массив модификаторов тестов в точном формате строк `talentTestMods`. */
export function loyalistEliteWave5TestMods(actor, { skillKey = "", charKey = "", spec = "" } = {}) {
  const rows = [];
  for (const s of _activeWave5Specs(actor)) {
    const list = s.testMods?.(actor, { skillKey, charKey, spec });
    if (Array.isArray(list) && list.length) rows.push(...list);
  }
  return rows;
}

/** Агрегирует боевые модификаторы атаки для 11 элитных архетипов Wave 5A. */
export function loyalistEliteWave5AttackMods(actor, opts = {}) {
  const acc = {
    hitMod: 0,
    dmg: 0,
    pen: 0,
    bonusDice: 0,
    ignoreCover: false,
    critBonus: 0,
    notes: []
  };
  for (const s of _activeWave5Specs(actor)) {
    const r = s.attackMods?.(actor, opts);
    if (!r) continue;
    acc.hitMod += Number(r.hitMod) || 0;
    acc.dmg += Number(r.dmg) || 0;
    acc.pen += Number(r.pen) || 0;
    acc.bonusDice += Number(r.bonusDice) || 0;
    if (r.ignoreCover) acc.ignoreCover = true;
    acc.critBonus += Number(r.critBonus) || 0;
    if (Array.isArray(r.notes) && r.notes.length) acc.notes.push(...r.notes);
  }
  return acc;
}

/** Агрегирует защитные модификаторы входящего урона и ментальной стойкости для Wave 5A. */
export function loyalistEliteWave5DamageIn(actor, opts = {}) {
  const acc = {
    dmgReduce: 0,
    psyResistBonus: 0,
    notes: []
  };
  for (const s of _activeWave5Specs(actor)) {
    const r = s.damageIn?.(actor, opts);
    if (!r) continue;
    acc.dmgReduce += Number(r.dmgReduce) || 0;
    acc.psyResistBonus += Number(r.psyResistBonus) || 0;
    if (Array.isArray(r.notes) && r.notes.length) acc.notes.push(...r.notes);
  }
  return acc;
}
