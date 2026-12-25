// module/constants/archetype-passives.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Чистый L1-реестр рантайм-автоматизации:
//   • BASE_ARCHETYPE_SPECS  — 45 ключевых базовых архетипов (Лоялисты, Core, Аэльдари/Друкхари/Экзодиты)
//   • GUARD_REGIMENT_SPECS  — все 9 полков Астра Милитарум (GUARD_REGIMENTS)
//   • SORORITAS_ORDER_SPECS — все 6 орденов Адепта Сороритас (SORORITAS_ORDERS)
//   • MINOR_ORDO_SPECS      — все 5 малых Ордосов Инквизиции (MINOR_ORDOS)
//  Строго L1: импортирует ТОЛЬКО из module/constants/* (без combat/sheets/automation/helpers).
// ════════════════════════════════════════════════════════════════════════════

import { GUARD_REGIMENTS, SORORITAS_ORDERS, MINOR_ORDOS } from "./loyalist-throne-data.mjs";
import { SKILLS_DEF, GROUP_SKILLS_DEF, specialtyMatches } from "./skills.mjs";

const NS = "warhammer-dbc";

const BASE_STAT_KEYS = new Set(["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel"]);
const SOCIAL_SKILLS = Object.freeze([
  "charm", "command", "commerce", "deceive", "inquiry", "interrogate", "intimidate", "scrutiny"
]);
const AELDARI_RACES = new Set(["azuriane", "drukhari", "exodite", "ynnari", "harlequin"]);

const STAT_ABBR = Object.freeze({
  ws: "WS", bs: "BS", s: "S", t: "T", ag: "A",
  int: "I", per: "P", wp: "W", fel: "F", inf: "Inf"
});

// ── Вспомогательные функции (чистые, без зависимостей) ──────────────────────

const _NORM_CACHE = new Map();
const _NORM_CACHE_MAX = 2048;

function _norm(raw) {
  if (typeof raw === "string") {
    const hit = _NORM_CACHE.get(raw);
    if (hit !== undefined) return hit;
    const res = raw
      .replace(/[\u2018\u2019\u201A\u201B\u0060\u00B4]/g, "'")
      .replace(/ё/gi, "е")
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

const RE_WARDEN_TRAIT = /клятва\s+моментус|oath\s+of\s+the\s+momentus/;
const RE_WARDEN_EXCL = /страж\s+аэльдари|aeldari\s+guardian/;
const RE_WARDEN_NAME = /(?<![а-яёa-z])(warden|custodes|custodian\s+guard|кустод[а-яё]*)(?![а-яёa-z])/;
const RE_STRAZH_EXACT = /^страж$/;
const RE_NOBLE_TRAIT = /noble\s+eugenics|благородн[а-яё]*\s+евгеник/;
const RE_NOBLE_NAME = /(?<![а-яёa-z])(благородн[а-яё]*|дворянин|noble)(?![а-яёa-z])/;
const RE_ARISTOCRAT_NAME = /(?<![а-яёa-z])аристократ(?![а-яёa-z])/;
const RE_AEL_GUARD_TRAIT = /просто\s+гражданский|just\s+civilian|взор\s+судьбы|gaze\s+of\s+fate/;
const RE_AEL_GUARD_NAME = /(?<![а-яёa-z])(страж\s+аэльдари|аэльдари[ий]|aeldari\s+guardian|guardian)(?![а-яёa-z])/;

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

function _traitNames(actor) {
  const out = [];
  for (const it of _actorItems(actor)) {
    if (!it || it.type !== "trait" || it.system?.disabled) continue;
    const n = _norm(it.name);
    if (n) out.push(n);
  }
  return out;
}

function _charBonus(actor, key) {
  const c = actor?.system?.characteristics?.[key];
  if (!c) return 0;
  if (Number.isFinite(Number(c.bonus))) return Number(c.bonus);
  return Math.floor((Number(c.total ?? c.base) || 0) / 10);
}

function _basePsyRating(actor, fallback = 1) {
  const psy = actor?.system?.psyker;
  const r = Number(psy?.rating ?? psy?.baseRating ?? 0);
  if (Number.isFinite(r) && r > 0) return Math.floor(r);
  return fallback;
}

function _normStatKey(raw) {
  const s = _norm(raw);
  if (!s) return "";
  if (BASE_STAT_KEYS.has(s)) return s;
  const map = {
    a: "ag", agility: "ag", "ловкость": "ag",
    i: "int", intelligence: "int", "интеллект": "int",
    p: "per", perception: "per", "восприятие": "per",
    w: "wp", willpower: "wp", "воля": "wp",
    f: "fel", fellowship: "fel", "товарищество": "fel", "общительность": "fel",
    strength: "s", "сила": "s",
    toughness: "t", "стойкость": "t",
    "рукопашный навык": "ws", "стрелковый навык": "bs"
  };
  return map[s] || "";
}

function _normalizeCodexDoctrine(raw) {
  const s = _norm(raw);
  if (!s) return "";
  if (s === "devastator" || s.includes("опустошит")) return "devastator";
  if (s === "tactical" || s.includes("тактик")) return "tactical";
  if (s === "assault" || s.includes("штурм")) return "assault";
  return "";
}

function _readCodexDoctrine(actor) {
  const raw = _getFlag(actor, "codexDoctrine") ?? actor?.system?.codexDoctrine ?? "";
  return _normalizeCodexDoctrine(raw);
}

function _readAdroitChar(actor) {
  const raw = _getFlag(actor, "adroitChar") ?? actor?.system?.adroitChar ?? "";
  return _normStatKey(raw);
}

function _readShrineChar(actor) {
  const raw = _getFlag(actor, "shrineChar") ?? actor?.system?.shrineChar ?? "";
  return _normStatKey(raw);
}

function _readNobleEugenicsChars(actor) {
  const raw = _getFlag(actor, "nobleEugenicsChars") ?? actor?.system?.nobleEugenicsChars;
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const x of raw) {
    const k = _normStatKey(x);
    if (k && !out.includes(k)) out.push(k);
    if (out.length >= 2) break;
  }
  return out;
}

const WEAPON_CLASS_ALIASES = Object.freeze({
  splinter: ["splinter", "осколочн"],
  darklight: ["darklight", "темносвет", "темн"],
  shuriken: ["shuriken", "сюрикен"],
  bolt: ["bolt", "болт"],
  laser: ["laser", "las", "лазер"],
  plasma: ["plasma", "плазм"],
  melta: ["melta", "мельт"],
  flame: ["flame", "огнем", "зажиг"],
  solid: ["solid", "sp", "твердотел", "пулев", "дробов"],
  lowtech: ["lowtech", "primitive", "примитив", "низкотех"],
  chain: ["chain", "цепн", "пило"],
  power: ["power", "силов"],
  shock: ["shock", "шоков"],
  psychic: ["psychic", "force", "психосил", "немезис", "nemesis"],
  needler: ["needler", "needle", "иголь", "иглом"],
  monofilament: ["monofilament", "мономол", "мононит"],
  exotic: ["exotic", "экзот"]
});

function _normWeaponTypeToken(raw) {
  const s = _norm(raw);
  if (!s) return "";
  for (const [k, aliases] of Object.entries(WEAPON_CLASS_ALIASES)) {
    if (s === k || aliases.some(a => s.includes(a))) return k;
  }
  return s;
}

function _readKabaliteWeaponTypes(actor) {
  const raw = _getFlag(actor, "kabaliteWeaponTypes")
    ?? _getFlag(actor, "kabaliteWeaponType")
    ?? actor?.system?.kabaliteWeaponTypes
    ?? actor?.system?.kabaliteWeaponType;
  if (!raw) return [];
  const list = Array.isArray(raw) ? raw : String(raw).split(/[,;/]+/);
  return [...new Set(list.map(_normWeaponTypeToken).filter(Boolean))];
}

function _weaponMatchesType(weapon, targetType) {
  if (!weapon || !targetType) return false;
  const wt = _norm(weapon.system?.weaponType);
  if (wt === targetType) return true;
  const aliases = WEAPON_CLASS_ALIASES[targetType] || [targetType];
  const hay = _norm(`${weapon.name || ""} ${weapon.system?.special || ""} ${weapon.system?.profileLabel || ""}`);
  return aliases.some(a => hay.includes(a));
}

function _isBoltWeapon(weapon) {
  if (!weapon) return false;
  return _weaponMatchesType(weapon, "bolt");
}

function _isHeavyWeapon(weapon) {
  if (!weapon) return false;
  const wc = _norm(weapon.system?.weaponClass);
  return wc === "heavy" || wc === "launcher" || wc === "stationary"
    || /тяж[её]л|heavy|автопушк|лазпушк|мультимельт|ракетн|missile|lascannon|autocannon/i.test(_norm(weapon.name));
}

function _isShockOrShield(weapon) {
  if (!weapon) return false;
  const wt = _norm(weapon.system?.weaponType);
  const hay = _norm(`${weapon.name || ""} ${weapon.system?.special || ""}`);
  return wt === "shock" || wt === "shield"
    || hay.includes("шок") || hay.includes("shock")
    || hay.includes("щит") || hay.includes("shield");
}

function _isNemesisWeapon(weapon) {
  if (!weapon) return false;
  const wt = _norm(weapon.system?.weaponType);
  const props = Array.isArray(weapon.system?.weaponProps) ? weapon.system.weaponProps : [];
  const hasForceProp = props.some(p => {
    const k = _norm(typeof p === "string" ? p : p?.key);
    return k === "force" || k === "nemesis";
  });
  const hay = _norm(`${weapon.name || ""} ${weapon.system?.special || ""}`);
  return wt === "psychic" || hasForceProp
    || hay.includes("немезис") || hay.includes("nemesis")
    || hay.includes("психосил") || hay.includes("force")
    || hay.includes("молот демон") || hay.includes("daemonhammer") || hay.includes("daemon hammer");
}

function _isDrukhariElimWeapon(weapon) {
  if (!weapon) return false;
  const wt = _norm(weapon.system?.weaponType);
  const wc = _norm(weapon.system?.weaponClass);
  const hay = _norm(`${weapon.name || ""} ${weapon.system?.special || ""} ${weapon.system?.profileLabel || ""}`);
  if (hay.includes("нож") || hay.includes("кинжал") || hay.includes("knife") || hay.includes("dagger")) return true;
  if (wt === "needler" || hay.includes("иголь") || hay.includes("needle")) return true;
  if ((wt === "splinter" || hay.includes("осколоч")) && wc === "pistol") return true;
  return false;
}

function _isSwordOrSpear(weapon) {
  if (!weapon) return false;
  const hay = _norm(`${weapon.name || ""} ${weapon.system?.special || ""} ${weapon.system?.profileLabel || ""}`);
  return /меч|клин|сабл|рапир|копь|пик|глеф|sword|blade|sabre|rapier|spear|lance|glaive/.test(hay);
}

function _skillCharKey(skillKey) {
  if (!skillKey) return "";
  return SKILLS_DEF[skillKey]?.char || GROUP_SKILLS_DEF[skillKey]?.char || "";
}

function _makeModRow(key, talent, label, { mod = 0, adv = false, dis = false, deg = 0, degX2 = false, auto = false, group = "", note = "" } = {}) {
  return { key, talent, label, mod, adv, dis, deg, degX2, auto, group, note };
}

function _matchByList(text, patterns) {
  if (!text) return false;
  return patterns.some(p => (p instanceof RegExp ? p.test(text) : text === p));
}

function _matchesSpec(spec, archStr, archKey, traitList, actor) {
  if (typeof spec.customMatch === "function") {
    return Boolean(spec.customMatch({ archStr, archKey, traitList, actor }));
  }
  if (archKey && Array.isArray(spec.keys) && spec.keys.includes(archKey)) return true;
  if (archStr && Array.isArray(spec.namePatterns) && _matchByList(archStr, spec.namePatterns)) {
    if (Array.isArray(spec.excludeNamePatterns) && _matchByList(archStr, spec.excludeNamePatterns)) {
      // не совпадает по имени — проверим трейты
    } else {
      return true;
    }
  }
  if (traitList.length && Array.isArray(spec.traitPatterns)) {
    return traitList.some(t => _matchByList(t, spec.traitPatterns));
  }
  return false;
}

// ═════════════════════════════════════════════════════════════════════════════
// 1. BASE_ARCHETYPE_SPECS — 45 базовых архетипов (Лоялисты, Core, Аэльдари/Друкхари)
// ═════════════════════════════════════════════════════════════════════════════

export const BASE_ARCHETYPE_SPECS = Object.freeze({
  // ────────────────────────── ЛОЯЛИСТЫ (Книга Трона) ──────────────────────────
  tacticalMarine: Object.freeze({
    id: "tacticalMarine",
    group: "loyalist",
    name: "Тактический Десантник",
    en: "Tactical Marine",
    trait: "Доктрины Кодекса / Codex Doctrines",
    keys: ["loyal15", "tacticalmarine"],
    namePatterns: [
      /(?<![а-яёa-z])тактическ[а-яё]*\s+десантник(?![а-яёa-z])/,
      /(?<![а-яёa-z])tactical\s+marine(?![а-яёa-z])/
    ],
    traitPatterns: [/доктрин[аы]\s+кодекса/, /codex\s+doctrines?/],
    derived(actor, out) {
      const doc = _readCodexDoctrine(actor);
      out.codexDoctrine = doc;
      const labels = {
        devastator: "Доктрина Опустошитель (+10 BS тяж./дальн., +1 Pen)",
        tactical: "Доктрина Тактика (+10 BS болт/стрелк., переброс 1)",
        assault: "Доктрина Штурм (+10 WS, +1 Pen Натиск)"
      };
      out.summaryChips.push(labels[doc] || "Доктрины Кодекса (выберите доктрину)");
    },
    testMods(actor, { skillKey, charKey }) {
      const doc = _readCodexDoctrine(actor);
      const out = [];
      if (!skillKey && charKey === "bs") {
        if (doc === "devastator") {
          out.push(_makeModRow("arch#tacticalMarine#devastator", "Доктрины Кодекса",
            "Доктрина Опустошитель: тяжёлое оружие и дальняя дистанция (+1 Pen)", { mod: 10, auto: true }));
        } else if (doc === "tactical") {
          out.push(_makeModRow("arch#tacticalMarine#tactical", "Доктрины Кодекса",
            "Доктрина Тактика: болт- и стрелковое оружие на ближней/средней (переброс 1 на уроне)", { mod: 10, auto: true }));
        }
      }
      if (!skillKey && charKey === "ws" && doc === "assault") {
        out.push(_makeModRow("arch#tacticalMarine#assault", "Доктрины Кодекса",
          "Доктрина Штурм: ближний бой (+1 Pen в Раунде Натиска)", { mod: 10, auto: true }));
      }
      return out;
    },
    attackMods(actor, { isMelee, weapon, rofMode, longRange }) {
      const doc = _readCodexDoctrine(actor);
      const fx = {};
      if (!doc) return fx;
      if (doc === "devastator" && !isMelee) {
        fx.pen = 1;
        if (_isHeavyWeapon(weapon) || longRange || !weapon) fx.hitMod = 10;
        fx.notes = ["Доктрина Опустошитель: +1 Pen (техника/укрытия/дальн.), +10 BS тяжёлым и на дальней"];
      } else if (doc === "tactical" && !isMelee) {
        if (_isBoltWeapon(weapon) || !longRange) fx.hitMod = 10;
        const singleOrSemi = !rofMode || rofMode === "single" || rofMode === "semi";
        fx.notes = [singleOrSemi
          ? "Доктрина Тактика: +10 BS (болт/стрелковое), переброс 1 на кубиках урона"
          : "Доктрина Тактика: +10 BS (болт/стрелковое на ближней/средней)"];
      } else if (doc === "assault" && isMelee) {
        fx.hitMod = 10;
        if (rofMode === "charge") fx.pen = 1;
        fx.notes = [rofMode === "charge"
          ? "Доктрина Штурм (Натиск): +10 WS, +1 Pen"
          : "Доктрина Штурм: +10 WS в ближнем бою"];
      }
      return fx;
    }
  }),

  guardsman: Object.freeze({
    id: "guardsman",
    group: "loyalist",
    name: "Гвардеец",
    en: "Guardsman",
    trait: "Удержать Рубеж / Hold the Line",
    keys: ["loyal02", "guardsman"],
    namePatterns: [
      /(?<![а-яёa-z])гвардеец(?![а-яёa-z])/,
      /(?<![а-яёa-z])guardsman(?![а-яёa-z])/
    ],
    traitPatterns: [/удержать\s+рубеж/, /hold\s+the\s+line/],
    derived(_actor, out) {
      out.summaryChips.push("Удержать Рубеж (+10 Мораль в укрытии, Перекрёстный Огонь)");
    },
    testMods(_actor, { skillKey, charKey }) {
      const out = [];
      if (!skillKey && charKey === "wp") {
        out.push(_makeModRow("arch#guardsman#morale", "Удержать Рубеж",
          "Удержать Рубеж: в укрытии или в 2 м от союзника (Мораль/Страх/Шок/Подавление)", { mod: 10, auto: false }));
      }
      if (!skillKey && charKey === "bs") {
        out.push(_makeModRow("arch#guardsman#crossfire", "Перекрёстный Огонь",
          "Перекрёстный Огонь: стрельба по поражённой цели (союзники перебрасывают 1 на уроне)", { mod: 10, auto: false }));
      }
      return out;
    },
    attackMods(_actor, { isMelee, crossfire }) {
      if (isMelee) return {};
      if (crossfire) {
        return {
          hitMod: 10,
          notes: ["Перекрёстный Огонь (Гвардеец): +10 BS, союзники перебрасывают 1 на кубиках урона"]
        };
      }
      return { notes: ["Перекрёстный Огонь: союзники в КП/укрытии перебрасывают 1 на уроне по поражённой цели"] };
    }
  }),

  stormtrooper: Object.freeze({
    id: "stormtrooper",
    group: "loyalist",
    name: "Штурмовик",
    en: "Tempestus Scion / Stormtrooper",
    trait: "Удар с Высадки / Drop Assault",
    keys: ["loyal03", "stormtrooper", "tempestusscion", "scion"],
    namePatterns: [
      /(?<![а-яёa-z])штурмовик(?![а-яёa-z])/,
      /(?<![а-яёa-z])сцион(?![а-яёa-z])/,
      /(?<![а-яёa-z])tempestus\s+scion(?![а-яёa-z])/,
      /(?<![а-яёa-z])stormtrooper(?![а-яёa-z])/
    ],
    traitPatterns: [/удар\s+с\s+высадки/, /drop\s+assault/],
    derived(actor, out) {
      const disabled = _getFlag(actor, "dropAssault") === false;
      if (!disabled) out.initMod += 2;
      out.summaryChips.push("Удар с Высадки (+2 Init, +10 атаки в 1-й раунд высадки/штурма)");
    },
    testMods(actor, { skillKey, charKey }) {
      if (skillKey || (charKey !== "ws" && charKey !== "bs")) return [];
      const active = _getFlag(actor, "dropAssault") === true;
      return [_makeModRow("arch#stormtrooper#drop", "Удар с Высадки",
        "Удар с Высадки: 1-й раунд после высадки/прорыва/засады (+бесплатное полудвижение)", { mod: 10, auto: active })];
    },
    attackMods(actor, { isMelee, fromAmbush }) {
      const active = Boolean(fromAmbush || _getFlag(actor, "dropAssault") === true);
      if (active) {
        return {
          hitMod: 10,
          notes: ["Удар с Высадки: +10 к атакам, +2 Init, бесплатное полудвижение; на ≤½ дальности игнор дыма и слабого света"]
        };
      }
      if (!isMelee) {
        return { notes: ["Удар с Высадки: в пределах ½ дальности игнорирует штрафы за дым и слабый свет"] };
      }
      return {};
    }
  }),

  sisterOfBattle: Object.freeze({
    id: "sisterOfBattle",
    group: "loyalist",
    name: "Сестра Битвы",
    en: "Sister of Battle",
    trait: "Пылающее Сердце / Burning Heart",
    keys: ["loyal06", "sisterofbattle", "battlesister"],
    namePatterns: [
      /(?<![а-яёa-z])сестр[аы]\s+битвы(?![а-яёa-z])/,
      /(?<![а-яёa-z])sister\s+of\s+battle(?![а-яёa-z])/,
      /(?<![а-яёa-z])battle\s+sister(?![а-яёa-z])/
    ],
    traitPatterns: [/пылающее\s+сердце/, /burning\s+heart/],
    derived(_actor, out) {
      out.fearReduceVsDaemonHeretic = Math.max(out.fearReduceVsDaemonHeretic, 1);
      out.summaryChips.push("Пылающее Сердце (−1 Страх демонов/еретиков, +10 vs психосилы)");
    },
    testMods(_actor, { skillKey, charKey }) {
      if (skillKey || charKey !== "wp") return [];
      return [_makeModRow("arch#sisterOfBattle#psy", "Пылающее Сердце",
        "Пылающее Сердце: сопротивление враждебным психосилам (−1 Страх демонов/еретиков)", { mod: 10, auto: false })];
    },
    damageIn(_actor, { isDaemon, isHeretic, fromPsy }) {
      const res = { psyResistBonus: 0, fearReduce: 0, dmgReduce: 0, notes: [] };
      if (fromPsy) {
        res.psyResistBonus += 10;
        res.notes.push("Пылающее Сердце: +10 к сопротивлению враждебным психосилам");
      }
      if (isDaemon || isHeretic) {
        res.fearReduce += 1;
        res.notes.push("Пылающее Сердце: рейтинг Страха демонов и еретиков −1 (Страх 1 игнорируется)");
      }
      return res;
    }
  }),

  arbitrator: Object.freeze({
    id: "arbitrator",
    group: "loyalist",
    name: "Арбитр",
    en: "Arbitrator",
    trait: "Длань Закона / Lex Imperialis",
    keys: ["loyal05", "arbitrator"],
    namePatterns: [
      /(?<![а-яёa-z])арбитр(?![а-яёa-z-])/,
      /(?<![а-яёa-z])arbitrator(?![а-яёa-z])/
    ],
    excludeNamePatterns: [/арбитр-отступник/, /rogue\s+arbiter/],
    traitPatterns: [/длань\s+закона/, /lex\s+imperialis/],
    derived(_actor, out) {
      out.summaryChips.push("Длань Закона (+10/+20 с Ордером, Оглушение за ОС)");
    },
    testMods(actor, { skillKey }) {
      if (skillKey !== "intimidate" && skillKey !== "interrogate" && skillKey !== "scrutiny") return [];
      const hasWarrant = _getFlag(actor, "hasWarrant") === true;
      if (hasWarrant) {
        return [_makeModRow("arch#arbitrator#warrant", "Длань Закона",
          "Длань Закона: на цель выписан Ордер", { mod: 20, auto: true, group: "lexImperialis" })];
      }
      return [
        _makeModRow("arch#arbitrator#suspect", "Длань Закона",
          "Длань Закона: против подозреваемых и нарушителей Закона", { mod: 10, auto: false, group: "lexImperialis" }),
        _makeModRow("arch#arbitrator#warrant", "Длань Закона",
          "Длань Закона: на цель выписан Ордер", { mod: 20, auto: false, group: "lexImperialis" })
      ];
    },
    attackMods(_actor, { weapon }) {
      if (!_isShockOrShield(weapon)) return {};
      return {
        notes: [
          "Длань Закона (Шок/Щит, 1/Раунд): цели −10 к след. Избеганию или T против Оглушения",
          "Длань Закона (1 ОС): цель Разм. 0–1 автоматически Оглушена на 1 Раунд (Разм. 2+ → T−20)"
        ]
      };
    }
  }),

  scout: Object.freeze({
    id: "scout",
    group: "loyalist",
    name: "Разведчик",
    en: "Scout / Scout Marine",
    trait: "Тень Ордена / Shadow of the Tenth",
    keys: ["loyal18", "scout", "scoutmarine"],
    namePatterns: [
      /(?<![а-яёa-z])разведчик(?![а-яёa-z])/,
      /(?<![а-яёa-z])scout(?:\s+marine)?(?![а-яёa-z])/
    ],
    traitPatterns: [/тень\s+ордена/, /shadow\s+of\s+the\s+tenth/],
    derived(_actor, out) {
      out.summaryChips.push("Тень Ордена (+10 Stealth, 1-я засада +1d10/+2 Pen игнор укрытия)");
    },
    testMods(_actor, { skillKey }) {
      if (skillKey !== "stealth") return [];
      return [_makeModRow("arch#scout#stealth", "Тень Ордена",
        "Тень Ордена: +10 к Скрытности (игнор Трудного Ландшафта при скрытности)", { mod: 10, auto: true })];
    },
    attackMods(_actor, { fromAmbush }) {
      if (!fromAmbush) return {};
      return {
        bonusDice: 1,
        pen: 2,
        ignoreCover: true,
        notes: ["Тень Ордена (1-я атака из засады): +1d10 Dmg, +2 Pen, игнорирует AP укрытия"]
      };
    }
  }),

  greyKnight: Object.freeze({
    id: "greyKnight",
    group: "loyalist",
    name: "Брат-Рыцарь",
    en: "Grey Knight",
    trait: "Эгида / The Aegis · Молот Демонов / Daemonhammer",
    keys: ["loyal24", "greyknight", "knightbrother"],
    namePatterns: [
      /(?<![а-яёa-z])брат-рыцарь(?![а-яёa-z])/,
      /(?<![а-яёa-z])сер[а-яё]*\s+рыцар[а-яё]*(?![а-яёa-z])/,
      /(?<![а-яёa-z])grey\s+knight(?![а-яёa-z])/,
      /(?<![а-яёa-z])knight-brother(?![а-яёa-z])/
    ],
    traitPatterns: [/(?<![а-яёa-z])эгида(?![а-яёa-z])/, /the\s+aegis/, /молот\s+демонов/, /daemonhammer/],
    derived(actor, out) {
      const pr = _basePsyRating(actor, 1);
      const pen = pr * 5;
      out.aegisPsyPenalty = Math.max(out.aegisPsyPenalty, pen);
      out.summaryChips.push(`Эгида (−${pen} вражеским психосилам/Одержимости) · Молот Демонов (−${pr} Daemonic)`);
    },
    testMods(actor, { skillKey, charKey }) {
      if (skillKey || charKey !== "wp") return [];
      const pen = _basePsyRating(actor, 1) * 5;
      return [_makeModRow("arch#greyKnight#aegis", "Эгида",
        `Эгида: вражеские психосилы и Одержимость демонов получают −${pen} (−бPR×5)`, {
          mod: 0, auto: true, note: `−${pen} вражеской манифестации и Одержимости`
        })];
    },
    attackMods(actor, { weapon, targetIsDaemon }) {
      if (!targetIsDaemon) return {};
      if (weapon && !_isNemesisWeapon(weapon)) return {};
      const pr = _basePsyRating(actor, 1);
      return {
        ignoreStuffOfNightmares: true,
        reduceDaemonic: pr,
        notes: [`Молот Демонов (Немезис по демону): игнорирует Stuff of Nightmares, Daemonic −${pr} (полный игнор при активации Force / за 1 ОС)`]
      };
    },
    damageIn(actor, { isDaemon, fromPsy }) {
      if (!fromPsy && !isDaemon) return { psyResistBonus: 0, fearReduce: 0, dmgReduce: 0, notes: [] };
      const pen = _basePsyRating(actor, 1) * 5;
      return {
        psyResistBonus: pen,
        fearReduce: 0,
        dmgReduce: 0,
        notes: [`Эгида (Серый Рыцарь): вражеским психосилам/Одержимости −${pen} (−бPR×5)`]
      };
    }
  }),

  chaplain: Object.freeze({
    id: "chaplain",
    group: "loyalist",
    name: "Капеллан",
    en: "Chaplain",
    trait: "Литании Ненависти / Litanies of Hate",
    keys: ["loyal22", "chaplain"],
    namePatterns: [
      /(?<![а-яёa-z])капеллан(?![а-яёa-z])/,
      /(?<![а-яёa-z])chaplain(?![а-яёa-z])/
    ],
    traitPatterns: [/литании\s+ненависти/, /litanies\s+of\s+hate/],
    derived(_actor, out) {
      out.summaryChips.push("Литании Ненависти (+10 ближн./Мораль, переброс промахов в 1-м Раунде)");
    },
    testMods(actor, { skillKey, charKey }) {
      const out = [];
      const litActive = _getFlag(actor, "litaniesOfHate") === true;
      if (!skillKey && charKey === "ws") {
        out.push(_makeModRow("arch#chaplain#melee", "Литании Ненависти",
          "Литании Ненависти: 1-й раунд ближнего боя (переброс промахов союзникам-Астартес)", { mod: 10, auto: litActive }));
      }
      if (!skillKey && charKey === "wp") {
        out.push(_makeModRow("arch#chaplain#morale", "Литании Ненависти",
          "Литании Ненависти: тесты Морали и стойкости духа", { mod: 10, auto: litActive }));
      }
      if (skillKey === "intimidate") {
        out.push(_makeModRow("arch#chaplain#helm", "Шлем-череп Капеллана",
          "Шлем-череп Капеллана: против смертных и еретиков", { mod: 10, auto: false }));
      }
      return out;
    },
    attackMods(actor, { isMelee, litaniesActive }) {
      if (!isMelee) return {};
      const active = Boolean(litaniesActive || _getFlag(actor, "litaniesOfHate") === true);
      return {
        hitMod: active ? 10 : 0,
        notes: ["Литании Ненависти: в 1-й Раунд ближнего боя союзники-Астартес в КП перебрасывают проваленные рукопашные атаки (активирует Sanctified Крозиуса)"]
      };
    }
  }),

  companyChampion: Object.freeze({
    id: "companyChampion",
    group: "loyalist",
    name: "Чемпион Ордена",
    en: "Company Champion",
    trait: "Поединщик / Duellist",
    keys: ["loyal23", "companychampion"],
    namePatterns: [
      /(?<![а-яёa-z])чемпион\s+ордена(?![а-яёa-z])/,
      /(?<![а-яёa-z])company\s+champion(?![а-яёa-z])/
    ],
    traitPatterns: [/поединщик/, /(?<![а-яёa-z])duell?ist(?![а-яёa-z])/],
    derived(_actor, out) {
      out.summaryChips.push("Поединщик (+10 WS и +1 Баланс в вызове, авто-Парирование за 1 ОС)");
    },
    testMods(actor, { skillKey, charKey }) {
      const inDuel = _getFlag(actor, "duellistChallenge") === true;
      const out = [];
      if (!skillKey && charKey === "ws") {
        out.push(_makeModRow("arch#companyChampion#ws", "Поединщик",
          "Поединщик: против цели Вызова на поединок", { mod: 10, auto: inDuel }));
      }
      if (skillKey === "parry") {
        out.push(_makeModRow("arch#companyChampion#parry", "Поединщик",
          "Поединщик: +1 Баланс оружия/щита при Парировании цели Вызова (+10)", { mod: 10, auto: inDuel }));
      }
      return out;
    },
    attackMods(actor, { isMelee, duel }) {
      if (!isMelee) return {};
      const active = Boolean(duel || _getFlag(actor, "duellistChallenge") === true);
      return {
        hitMod: active ? 10 : 0,
        notes: ["Поединщик: против цели Вызова +10 WS, +1 Баланс на Парирование, за 1 ОС авто-Парирование без Реакции"]
      };
    }
  }),

  devastator: Object.freeze({
    id: "devastator",
    group: "loyalist",
    name: "Опустошитель",
    en: "Devastator",
    trait: "Огневой Заслон / Devastator Doctrine",
    keys: ["loyal17", "devastator"],
    namePatterns: [
      /(?<![а-яёa-z])опустошитель(?![а-яёa-z])/,
      /(?<![а-яёa-z])devastator(?![а-яёa-z])/
    ],
    excludeNamePatterns: [/опустошитель\s+хаоса/],
    traitPatterns: [/огневой\s+заслон/, /devastator\s+doctrine/],
    derived(_actor, out) {
      out.summaryChips.push("Огневой Заслон (тяжёлое на ходу после ½ движения, +1 выстрел Караула)");
    },
    testMods(_actor, { skillKey, charKey }) {
      if (skillKey || charKey !== "bs") return [];
      return [_makeModRow("arch#devastator#heavy", "Огневой Заслон",
        "Огневой Заслон: без штрафа тяжёлого оружия после полудвижения; +1 выстрел Караула", {
          mod: 0, auto: true, note: "игнор штрафа тяжёлого оружия после полудвижения; +1 выстрел Караула"
        })];
    },
    attackMods(_actor, { isMelee, weapon }) {
      if (isMelee) return {};
      if (!weapon || _isHeavyWeapon(weapon)) {
        return {
          notes: ["Огневой Заслон: нет штрафа за стрельбу из тяжёлого оружия после полудвижения; +1 выстрел в предел Караула"]
        };
      }
      return {};
    }
  }),

  assaultMarine: Object.freeze({
    id: "assaultMarine",
    group: "loyalist",
    name: "Штурмовой Десантник",
    en: "Assault Marine",
    trait: "Удар с Небес / Strike from the Skies",
    keys: ["loyal16", "assaultmarine"],
    namePatterns: [
      /(?<![а-яёa-z])штурмов[а-яё]*\s+десантник(?![а-яёa-z])/,
      /(?<![а-яёa-z])assault\s+marine(?![а-яёa-z])/
    ],
    traitPatterns: [/удар\s+с\s+небес/, /strike\s+from\s+the\s+skies/],
    derived(_actor, out) {
      out.summaryChips.push("Удар с Небес (Натиск с ранца: +10 WS, +2 Dmg, ударная волна S+0)");
    },
    testMods(_actor, { skillKey, charKey }) {
      if (skillKey || charKey !== "ws") return [];
      return [_makeModRow("arch#assaultMarine#charge", "Удар с Небес",
        "Удар с Небес: Натиск с прыжкового ранца (+2 Dmg, цель тест S+0 или сбита с ног)", { mod: 10, auto: false })];
    },
    attackMods(_actor, { isMelee, rofMode }) {
      if (!isMelee || rofMode !== "charge") return {};
      return {
        hitMod: 10,
        dmg: 2,
        notes: ["Удар с Небес (Натиск с прыжкового ранца): +10 WS, +2 Dmg, цель тест S+0 (сбивание с ног / −1 Реакция)"]
      };
    }
  }),

  warden: Object.freeze({
    id: "warden",
    group: "loyalist",
    name: "Страж",
    en: "Custodes Warden / Custodian Guard",
    trait: "Клятва Моментус / Oath of the Momentus",
    keys: ["loyal01", "warden", "custodes", "custodianguard"],
    customMatch({ archStr, archKey, traitList, traitJoined, actor }) {
      if (archKey === "loyal01" || archKey === "warden" || archKey === "custodes") return true;
      if (traitJoined !== undefined ? (traitJoined.length > 0 && RE_WARDEN_TRAIT.test(traitJoined)) : traitList.some(t => RE_WARDEN_TRAIT.test(t))) return true;
      if (!archStr) return false;
      if (RE_WARDEN_EXCL.test(archStr)) return false;
      if (RE_WARDEN_NAME.test(archStr)) return true;
      if (RE_STRAZH_EXACT.test(archStr) && !AELDARI_RACES.has(_norm(actor?.system?.race))) return true;
      return false;
    },
    derived(_actor, out) {
      out.summaryChips.push("Клятва Моментус (+10 атаки/Избегание, переброс урона по цели Клятвы)");
    },
    testMods(actor, { skillKey, charKey }) {
      const oathActive = _getFlag(actor, "oathMomentusActive") === true;
      if (skillKey === "dodge" || skillKey === "parry") {
        return [_makeModRow("arch#warden#evade", "Клятва Моментус",
          "Клятва Моментус: Избегание атак цели Клятвы", { mod: 10, auto: oathActive })];
      }
      if (!skillKey && (charKey === "ws" || charKey === "bs")) {
        return [_makeModRow("arch#warden#atk", "Клятва Моментус",
          "Клятва Моментус: атаки по цели Клятвы (+переброс урона)", { mod: 10, auto: oathActive })];
      }
      return [];
    },
    attackMods(actor, { oathTarget }) {
      if (oathTarget === false) return {};
      const active = Boolean(oathTarget === true || _getFlag(actor, "oathMomentusActive") === true);
      return {
        hitMod: active ? 10 : 0,
        rerollDmgBest: true,
        notes: ["Клятва Моментус (Страж): +10 к атакам и Избеганию против цели Клятвы, переброс урона (1/атаку)"]
      };
    }
  }),

  astropath: Object.freeze({
    id: "astropath",
    group: "loyalist",
    name: "Астропат",
    en: "Astropath",
    trait: "Связанный Душой / Soul-Bound Sight",
    keys: ["loyal11", "astropath"],
    namePatterns: [
      /(?<![а-яёa-z])астропат(?![а-яёa-z])/,
      /(?<![а-яёa-z])astropath(?![а-яёa-z])/
    ],
    traitPatterns: [/связанн[а-яё]*\s+душой/, /soul-bound\s+sight/],
    derived(_actor, out) {
      out.ignoreBlindSight = true;
      out.summaryChips.push("Связанный Душой (игнор штрафов слепоты на P.b×5 м, +10 vs Феномены/Прорывы)");
    },
    testMods(actor, { skillKey, charKey }) {
      const out = [];
      if (skillKey === "psyniscience" || (!skillKey && charKey === "per")) {
        const radius = Math.max(10, _charBonus(actor, "per") * 5);
        out.push(_makeModRow("arch#astropath#sight", "Связанный Душой",
          `Связанный Душой: психическое восприятие ${radius} м без штрафа слепоты`, {
            mod: 0, auto: true, note: `игнорирует штрафы слепоты в радиусе ${radius} м (P.b×5 м, мин. 10 м)`
          }));
      }
      if (!skillKey && charKey === "wp") {
        out.push(_makeModRow("arch#astropath#phen", "Связанный Душой",
          "Связанный Душой: сопротивление Феноменам и Прорывам Варпа (иммун. к Одержимости)", { mod: 10, auto: false }));
      }
      return out;
    },
    damageIn(_actor, { fromPsy }) {
      if (!fromPsy) return { psyResistBonus: 0, fearReduce: 0, dmgReduce: 0, notes: [] };
      return {
        psyResistBonus: 10,
        fearReduce: 0,
        dmgReduce: 0,
        notes: ["Связанный Душой (Астропат): +10 против Феноменов/Прорывов, иммунитет к Одержимости"]
      };
    }
  }),

  techmarine: Object.freeze({
    id: "techmarine",
    group: "loyalist",
    name: "Технодесантник",
    en: "Techmarine",
    trait: "Экстренное Обслуживание / Emergency Maintenance",
    keys: ["loyal20", "techmarine"],
    namePatterns: [
      /(?<![а-яёa-z])технодесантник(?![а-яёa-z])/,
      /(?<![а-яёa-z])techmarine(?![а-яёa-z])/
    ],
    traitPatterns: [/экстренн[а-яё]*\s+обслуживан/, /emergency\s+maintenance/],
    derived(_actor, out) {
      out.summaryChips.push("Экстренное Обслуживание (ремонт снаряжения Легиона за 1 ОС/ОБ и Полное действие)");
    },
    testMods(_actor, { skillKey }) {
      if (skillKey !== "techUse") return [];
      return [_makeModRow("arch#techmarine#maint", "Экстренное Обслуживание",
        "Экстренное Обслуживание: ремонт снаряжения Легиона за 1 ОС/ОБ и Полное действие", {
          mod: 0, auto: false, note: "вместо смены работы"
        })];
    }
  }),

  apothecary: Object.freeze({
    id: "apothecary",
    group: "loyalist",
    name: "Апотекарий",
    en: "Apothecary",
    trait: "Хранитель Семени / Хирургия Легиона",
    keys: ["loyal19", "apothecary"],
    namePatterns: [
      /(?<![а-яёa-z])апотекарий(?![а-яёa-z])/,
      /(?<![а-яёa-z])apothecary(?![а-яёa-z])/
    ],
    traitPatterns: [/хранитель\s+семени/, /keeper\s+of\s+the\s+seed/, /хирургия\s+легиона/, /legion\s+surgery/],
    derived(_actor, out) {
      out.summaryChips.push("Хранитель Семени / Хирургия Легиона (автоуспех лечения за ОС/ОБ, подъём из анабиоза)");
    },
    testMods(_actor, { skillKey }) {
      if (skillKey !== "medicae") return [];
      return [_makeModRow("arch#apothecary#med", "Хранитель Семени",
        "Хранитель Семени / Хирургия Легиона: 1 ОС/ОБ → автоуспех (1 СУ) проваленного лечения/Геносемени", {
          mod: 0, auto: false, note: "прогеноиды хранятся вдвое дольше; подъём из Замедленной Анимации при ≥ −7 Ран за 1 ОС/ОБ"
        })];
    }
  }),

  commissarCadet: Object.freeze({
    id: "commissarCadet",
    group: "loyalist",
    name: "Комиссар-Кадет",
    en: "Commissar-Cadet / Commissar",
    trait: "Сила Примера / By Example",
    keys: ["loyal04", "commissarcadet", "commissar"],
    namePatterns: [
      /(?<![а-яёa-z])комиссар(?:-кадет)?(?![а-яёa-z])/,
      /(?<![а-яёa-z])commissar(?:-cadet)?(?![а-яёa-z])/
    ],
    traitPatterns: [/сила\s+примера/, /by\s+example/],
    derived(_actor, out) {
      out.summaryChips.push("Сила Примера (союзники в КП используют W Комиссара на Мораль/Страх/Шок)");
    },
    testMods(_actor, { skillKey, charKey }) {
      if (skillKey !== "command" && (skillKey || charKey !== "wp")) return [];
      return [_makeModRow("arch#commissar#example", "Сила Примера",
        "Сила Примера: союзники в КП используют W Комиссара; казнь/1 ОС снимает Панику, Шок и Подавление", {
          mod: 0, auto: false, note: "союзники в Командном Присутствии используют W Комиссара"
        })];
    }
  }),

  inquisitionAcolyte: Object.freeze({
    id: "inquisitionAcolyte",
    group: "loyalist",
    name: "Аколит Инквизиции",
    en: "Inquisition Acolyte",
    trait: "Глаза Ордоса / Eyes of the Ordo",
    keys: ["loyal09", "acolyte", "inquisitionacolyte"],
    namePatterns: [
      /(?<![а-яёa-z])аколит(?:\s+инквизиции)?(?![а-яёa-z])/,
      /(?<![а-яёa-z])(?:inquisition\s+)?acolyte(?![а-яёa-z])/
    ],
    traitPatterns: [/глаза\s+ордоса/, /eyes\s+of\s+the\s+ordo/],
    derived(_actor, out) {
      out.summaryChips.push("Глаза Ордоса (+10 Реквизиция/Давление, Преимущество на расследование 1/сцена)");
    },
    testMods(_actor, { skillKey, charKey }) {
      if (!skillKey && charKey === "inf") {
        return [_makeModRow("arch#acolyte#mandate", "Глаза Ордоса",
          "Глаза Ордоса: Реквизиция и Давление с мандатом Инквизитора", { mod: 10, auto: false })];
      }
      if (skillKey === "awareness" || skillKey === "inquiry" || skillKey === "scrutiny") {
        return [_makeModRow("arch#acolyte#investigate", "Глаза Ордоса",
          "Глаза Ордоса: Преимущество при расследовании (1/сцена)", { mod: 0, adv: true, auto: false })];
      }
      return [];
    }
  }),

  hospitaller: Object.freeze({
    id: "hospitaller",
    group: "loyalist",
    name: "Госпитальер",
    en: "Hospitaller",
    trait: "Длань Милосердия / Hand of Mercy",
    keys: ["loyal07", "hospitaller"],
    namePatterns: [
      /(?<![а-яёa-z])госпитальер(?![а-яёa-z])/,
      /(?<![а-яёa-z])hospitaller(?![а-яёa-z])/
    ],
    traitPatterns: [/длань\s+милосердия/, /hand\s+of\s+mercy/],
    derived(_actor, out) {
      out.summaryChips.push("Длань Милосердия (повторная Первая Помощь, −1 Усталость / +10 vs токсины)");
    },
    testMods(_actor, { skillKey }) {
      if (skillKey !== "medicae") return [];
      return [_makeModRow("arch#hospitaller#mercy", "Длань Милосердия",
        "Длань Милосердия: повторная Первая Помощь; успех снимает 1 Усталость или +10 vs яд/болезнь/кровотечение", {
          mod: 0, auto: false, note: "за 1 ОС автоуспех лечения/стабилизации (1 СУ)"
        })];
    }
  }),

  preacher: Object.freeze({
    id: "preacher",
    group: "loyalist",
    name: "Проповедник",
    en: "Preacher",
    trait: "Огонь Проповеди / Fire of the Sermon",
    keys: ["loyal08", "preacher"],
    namePatterns: [
      /(?<![а-яёa-z])проповедник(?![а-яёa-z])/,
      /(?<![а-яёa-z])preacher(?![а-яёa-z])/
    ],
    traitPatterns: [/огонь\s+проповеди/, /fire\s+of\s+the\s+sermon/],
    derived(_actor, out) {
      out.summaryChips.push("Огонь Проповеди (Charm+0 перед боем → иммун. к Страху/Подавлению в 1-м Раунде, +1 Dmg)");
    },
    testMods(_actor, { skillKey }) {
      if (skillKey !== "charm") return [];
      return [_makeModRow("arch#preacher#sermon", "Огонь Проповеди",
        "Огонь Проповеди: перед боем → до Inf.b союзников иммунны к Страху/Подавлению в 1-м Раунде и +1 рукопашного Dmg", {
          mod: 0, auto: false, note: "за 1 ОС охватывает всех в КП"
        })];
    }
  }),

  administratumAdept: Object.freeze({
    id: "administratumAdept",
    group: "loyalist",
    name: "Адепт Администратума",
    en: "Administratum Adept",
    trait: "Архивы Терры / Archives of Terra",
    keys: ["loyal13", "administratumadept"],
    namePatterns: [
      /(?<![а-яёa-z])адепт\s+администратума(?![а-яёa-z])/,
      /(?<![а-яёa-z])administratum\s+adept(?![а-яёa-z])/
    ],
    traitPatterns: [/архивы\s+терры/, /archives\s+of\s+terra/],
    derived(_actor, out) {
      out.summaryChips.push("Архивы Терры (+20 Реквизиция документов, I вместо F на Commerce)");
    },
    testMods(_actor, { skillKey, charKey }) {
      if (!skillKey && charKey === "inf") {
        return [_makeModRow("arch#adept#req", "Архивы Терры",
          "Архивы Терры: Реквизиция документов, ордеров, допусков и сведений", { mod: 20, auto: false })];
      }
      if (skillKey === "commerce") {
        return [_makeModRow("arch#adept#comm", "Архивы Терры",
          "Архивы Терры: можно использовать I вместо F при Commerce и бюрократическом Давлении", { mod: 0, auto: false })];
      }
      return [];
    }
  }),

  voidfarer: Object.freeze({
    id: "voidfarer",
    group: "loyalist",
    name: "Пустотник",
    en: "Voidfarer",
    trait: "Хозяин Палуб / Master of the Decks",
    keys: ["loyal14", "voidfarer"],
    namePatterns: [
      /(?<![а-яёa-z])пустотник(?![а-яёa-z])/,
      /(?<![а-яёa-z])voidfarer(?![а-яёa-z])/
    ],
    traitPatterns: [/хозяин\s+палуб/, /master\s+of\s+the\s+decks/],
    derived(_actor, out) {
      out.summaryChips.push("Хозяин Палуб (Преимущество в невесомости/коридорах ≤4 м, I вместо A)");
    },
    testMods(_actor, { skillKey }) {
      if (skillKey !== "acrobatics" && skillKey !== "dodge" && skillKey !== "operate") return [];
      return [_makeModRow("arch#voidfarer#decks", "Хозяин Палуб",
        "Хозяин Палуб: в невесомости, вакууме и тесных коридорах ≤4 м (I вместо A)", { mod: 0, adv: true, auto: false })];
    }
  }),

  aristocrat: Object.freeze({
    id: "aristocrat",
    group: "loyalist",
    name: "Аристократ",
    en: "Imperial Aristocrat",
    trait: "Власть Рода / Authority of the Bloodline",
    keys: ["loyal25", "aristocrat", "imperialaristocrat"],
    namePatterns: [
      /(?<![а-яёa-z])аристократ(?![а-яёa-z])/,
      /(?<![а-яёa-z])(?:imperial\s+)?aristocrat(?![а-яёa-z])/
    ],
    traitPatterns: [/власть\s+рода/, /authority\s+of\s+the\s+bloodline/],
    derived(_actor, out) {
      out.summaryChips.push("Власть Рода (+10 Charm/Command/Intimidate/Commerce/Реквизиция перед чтящими род)");
    },
    testMods(_actor, { skillKey, charKey }) {
      if (skillKey === "charm" || skillKey === "command" || skillKey === "intimidate" || skillKey === "commerce"
        || (!skillKey && charKey === "inf")) {
        return [_makeModRow("arch#aristocrat#bloodline", "Власть Рода",
          "Власть Рода: против тех, для кого род, титул или патент имеют значение", { mod: 10, auto: false })];
      }
      return [];
    }
  }),

  // ────────────────────── CORE ХАОС / ЛЮДИ / МЕХАНИКУС ──────────────────────
  seeker: Object.freeze({
    id: "seeker",
    group: "core",
    name: "Искатель",
    en: "Seeker",
    trait: "Bolter Virtuoso / Болтерный Виртуоз",
    keys: ["seeker"],
    namePatterns: [
      /(?<![а-яёa-z])искатель(?![а-яёa-z])/,
      /(?<![а-яёa-z])seeker(?![а-яёa-z])/
    ],
    traitPatterns: [/болтерн[а-яё]*\s+виртуоз/, /bolter\s+virtuoso/],
    derived(_actor, out) {
      out.summaryChips.push("Болтерный Виртуоз (+1 куб урона болтерам с отбросом наименьшего / Tearing)");
    },
    attackMods(_actor, { weapon }) {
      if (weapon && !_isBoltWeapon(weapon)) return {};
      return {
        tearing: true,
        tearingExtra: 1,
        notes: ["Болтерный Виртуоз (Искатель): +1 кубик урона болт-оружию с отбросом наименьшего (Tearing)"]
      };
    }
  }),

  renegade: Object.freeze({
    id: "renegade",
    group: "core",
    name: "Ренегат",
    en: "Renegade",
    trait: "Adroit / Искусный",
    keys: ["renegade"],
    namePatterns: [
      /(?<![а-яёa-z])ренегат(?![а-яёa-z])/,
      /(?<![а-яёa-z])renegade(?![а-яёa-z])/
    ],
    excludeNamePatterns: [/псайкер|psyker|орден/],
    traitPatterns: [/(?<![а-яёa-z])adroit(?![а-яёa-z])/, /(?<![а-яёa-z])искусн[а-яё]*(?![а-яёa-z])/],
    derived(actor, out) {
      const stat = _readAdroitChar(actor);
      out.adroitChar = stat;
      out.summaryChips.push(stat
        ? `Искусный (+1 Успех на ${STAT_ABBR[stat] || stat.toUpperCase()})`
        : "Искусный (выберите характеристику для +1 Успеха)");
    },
    testMods(actor, { skillKey, charKey }) {
      const stat = _readAdroitChar(actor);
      if (!stat) return [];
      const effectiveChar = charKey || _skillCharKey(skillKey);
      if (effectiveChar !== stat) return [];
      return [_makeModRow("arch#renegade#adroit", "Искусный (Adroit)",
        `Искусный: +1 Успех на успешные тесты ${STAT_ABBR[stat] || stat.toUpperCase()}`, { mod: 0, deg: 1, auto: true })];
    }
  }),

  noble: Object.freeze({
    id: "noble",
    group: "core",
    name: "Благородный",
    en: "Noble",
    trait: "Noble Eugenics / Благородная Евгеника",
    keys: ["noble"],
    customMatch({ archStr, archKey, traitList, traitJoined, actor }) {
      if (archKey === "noble") return true;
      if (traitJoined !== undefined ? (traitJoined.length > 0 && RE_NOBLE_TRAIT.test(traitJoined)) : traitList.some(t => RE_NOBLE_TRAIT.test(t))) return true;
      if (archStr && RE_NOBLE_NAME.test(archStr)) return true;
      // Аристократ с явно выбранными характеристиками Noble Eugenics или не-лоялист
      if (archStr && RE_ARISTOCRAT_NAME.test(archStr)) {
        if (_readNobleEugenicsChars(actor).length > 0 || _norm(actor?.system?.alignment) !== "loyalist") return true;
      }
      return false;
    },
    derived(actor, out) {
      const picks = _readNobleEugenicsChars(actor);
      for (const k of picks) {
        if (!out.friendlyCharacteristics.includes(k)) out.friendlyCharacteristics.push(k);
      }
      out.summaryChips.push(picks.length
        ? `Благородная Евгеника (друж.: ${picks.map(k => STAT_ABBR[k] || k).join(", ")})`
        : "Благородная Евгеника (2 дружественные характеристики)");
    }
  }),

  skitarii: Object.freeze({
    id: "skitarii",
    group: "core",
    name: "Скитарий",
    en: "Skitarii",
    trait: "Data Acquisition / Получение Данных",
    keys: ["skitarii"],
    namePatterns: [
      /(?<![а-яёa-z])скитарий(?![а-яёa-z])/,
      /(?<![а-яёa-z])skitarii(?![а-яёa-z])/
    ],
    traitPatterns: [/получение\s+данных/, /data\s+acquisition/],
    derived(_actor, out) {
      out.summaryChips.push("Получение Данных (Преимущество на Бдительность)");
    },
    testMods(_actor, { skillKey }) {
      if (skillKey !== "awareness") return [];
      return [_makeModRow("arch#skitarii#awareness", "Получение Данных",
        "Получение Данных: Преимущество на Бдительность", { mod: 0, adv: true, auto: true })];
    }
  }),

  psyker: Object.freeze({
    id: "psyker",
    group: "core",
    name: "Псайкер / Санкционированный Псайкер",
    en: "Psyker / Renegade Psyker / Sanctioned Psyker",
    trait: "Imperial Sanctioning / Имперское Санкционирование",
    keys: ["renegadepsyker", "loyal10", "psyker", "sanctionedpsyker"],
    namePatterns: [
      /(?<![а-яёa-z])(?:санкционированн[а-яё]*\s+|отступник-)?псайкер(?![а-яёa-z])/,
      /(?<![а-яёa-z])(?:renegade\s+|sanctioned\s+)?psyker(?![а-яёa-z])/
    ],
    traitPatterns: [/имперск[а-яё]*\s+санкционирован/, /imperial\s+sanctioning/, /^санкционирование$/],
    derived(_actor, out) {
      out.freePerilsReroll = true;
      out.summaryChips.push("Имперское Санкционирование (бесплатный переброс Прорыва при перебросе Феномена)");
    },
    testMods(_actor, { skillKey, charKey }) {
      if (skillKey !== "psyniscience" && (skillKey || charKey !== "wp")) return [];
      return [_makeModRow("arch#psyker#sanctioning", "Имперское Санкционирование",
        "Санкционирование: при перебросе Феномена за ОС/ОБ — бесплатный переброс вызванного Прорыва", {
          mod: 0, auto: true, note: "бесплатный переброс Прорыва Варпа при перебросе Феномена"
        })];
    }
  }),

  champion: Object.freeze({
    id: "champion",
    group: "core",
    name: "Чемпион",
    en: "Champion / Chaos Champion",
    trait: "Inspiring Presence / Вдохновляющее Присутствие",
    keys: ["champion", "chaoschampion"],
    namePatterns: [
      /(?<![а-яёa-z])чемпион(?![а-яёa-z])/,
      /(?<![а-яёa-z])(?:chaos\s+)?champion(?![а-яёa-z])/
    ],
    excludeNamePatterns: [/чемпион\s+ордена/, /company\s+champion/],
    traitPatterns: [/вдохновляющее\s+присутствие/, /inspiring\s+presence/],
    derived(_actor, out) {
      out.summaryChips.push("Вдохновляющее Присутствие (передача ОБ союзникам на переброс)");
    },
    testMods(_actor, { skillKey }) {
      if (skillKey !== "command") return [];
      return [_makeModRow("arch#champion#inspiring", "Вдохновляющее Присутствие",
        "Вдохновляющее Присутствие: союзники в видимости могут тратить ОБ Чемпиона на переброс", { mod: 0, auto: false })];
    }
  }),

  raptor: Object.freeze({
    id: "raptor",
    group: "core",
    name: "Раптор",
    en: "Raptor",
    trait: "Sky Predator / Хищник Небес",
    keys: ["raptor"],
    namePatterns: [
      /(?<![а-яёa-z])раптор(?![а-яёa-z])/,
      /(?<![а-яёa-z])raptor(?![а-яёa-z])/
    ],
    excludeNamePatterns: [/ночн[а-яё]*\s+раптор/, /night\s+raptor/],
    traitPatterns: [/хищник\s+небес/, /sky\s+predator/],
    derived(_actor, out) {
      out.summaryChips.push("Хищник Небес (Натиск с полёта: замена до 2 кубов урона на СУ попадания)");
    },
    attackMods(_actor, { isMelee, rofMode }) {
      if (!isMelee || rofMode !== "charge") return {};
      return {
        notes: ["Хищник Небес (Натиск с полёта): можно заменить до 2 кубиков урона рукопашной на Успехи попадания"]
      };
    }
  }),

  chosen: Object.freeze({
    id: "chosen",
    group: "core",
    name: "Избранный",
    en: "Chosen",
    trait: "Cold Killer / Хладнокровный Убийца",
    keys: ["chosen"],
    namePatterns: [
      /(?<![а-яёa-z])избранн[а-яё]*(?![а-яёa-z])/,
      /(?<![а-яёa-z])chosen(?![а-яёa-z])/
    ],
    excludeNamePatterns: [/избранн[а-яё]*\s+иши/],
    traitPatterns: [/хладнокровн[а-яё]*\s+убийц/, /cold\s+killer/],
    derived(_actor, out) {
      out.summaryChips.push("Хладнокровный Убийца (2×d5 на Крит. Результат при Экстремальном Уроне)");
    },
    attackMods() {
      return {
        notes: ["Хладнокровный Убийца: при Экстремальном Уроне бросает d5 на Критический Результат дважды и выбирает лучший"]
      };
    }
  }),

  executioner: Object.freeze({
    id: "executioner",
    group: "core",
    name: "Палач",
    en: "Executioner",
    trait: "Single Combat / Бой Один На Один",
    keys: ["executioner"],
    namePatterns: [
      /(?<![а-яёa-z])палач(?![а-яёa-z])/,
      /(?<![а-яёa-z])executioner(?![а-яёa-z])/
    ],
    traitPatterns: [/бой\s+один\s+на\s+один/, /single\s+combat/],
    derived(_actor, out) {
      out.summaryChips.push("Бой Один На Один (+1 СУ на WS/S/A в поединке 1v1)");
    },
    testMods(_actor, { skillKey, charKey }) {
      const eff = charKey || _skillCharKey(skillKey);
      if (eff !== "ws" && eff !== "s" && eff !== "ag") return [];
      return [_makeModRow("arch#executioner#duel", "Бой Один На Один",
        "Бой Один На Один: +1 Успех на WS/S/A против одиночного врага без союзников", { mod: 0, deg: 1, auto: false })];
    }
  }),

  havoc: Object.freeze({
    id: "havoc",
    group: "core",
    name: "Хавок / Опустошитель Хаоса",
    en: "Havoc",
    trait: "Fire Point / Огневая Точка",
    keys: ["havoc"],
    namePatterns: [
      /(?<![а-яёa-z])хавок(?![а-яёa-z])/,
      /(?<![а-яёa-z])опустошитель\s+хаоса(?![а-яёa-z])/,
      /(?<![а-яёa-z])havoc(?![а-яёa-z])/
    ],
    traitPatterns: [/огневая\s+точка/, /fire\s+point/],
    derived(_actor, out) {
      out.summaryChips.push("Огневая Точка (переброс всех стрелковых атак за ОБ, пока стоит на месте)");
    },
    attackMods(_actor, { isMelee }) {
      if (isMelee) return {};
      return {
        notes: ["Огневая Точка (Хавок): потратив ОБ на переброс стрельбы, перебрасывает все стрелковые атаки до смены позиции"]
      };
    }
  }),

  heretek: Object.freeze({
    id: "heretek",
    group: "core",
    name: "Еретех / Техножрец",
    en: "Heretek / Tech-Priest",
    trait: "Master of Machines / Повелитель Машин · Благословение Омниссии",
    keys: ["heretek", "loyal12", "techpriest"],
    namePatterns: [
      /(?<![а-яёa-z])еретех(?![а-яёa-z])/,
      /(?<![а-яёa-z])техножрец(?![а-яёa-z])/,
      /(?<![а-яёa-z])heretek(?![а-яёa-z])/,
      /(?<![а-яёa-z])tech-?priest(?![а-яёa-z])/
    ],
    traitPatterns: [/повелитель\s+машин/, /master\s+of\s+machines/, /благословение\s+омниссии/, /blessing\s+of\s+the\s+omnissiah/],
    derived(_actor, out) {
      out.summaryChips.push("Повелитель Машин / Благословение Омниссии (без требований Inf к Миньонам-машинам)");
    },
    testMods(_actor, { skillKey }) {
      if (skillKey !== "techUse") return [];
      return [_makeModRow("arch#heretek#machines", "Повелитель Машин",
        "Повелитель Машин / Благословение Омниссии: без требований Inf к Миньонам-машинам; ремонт за 1 ОС", { mod: 0, auto: false })];
    }
  }),

  assassin: Object.freeze({
    id: "assassin",
    group: "core",
    name: "Ассасин",
    en: "Death Cult Assassin / Assassin",
    trait: "Anatomy of Death / Анатомия Смерти",
    keys: ["assassin"],
    namePatterns: [
      /(?<![а-яёa-z])ассасин(?![а-яёa-z])/,
      /(?<![а-яёa-z])(?:death\s+cult\s+)?assassin(?![а-яёa-z])/
    ],
    excludeNamePatterns: [/друкхари|drukhari/],
    traitPatterns: [/анатомия\s+смерти/, /anatomy\s+of\s+death/],
    derived(_actor, out) {
      out.summaryChips.push("Анатомия Смерти (−10 штрафа Избирательной, удв./утр. AP цели −P.b)");
    },
    attackMods(actor, { aimed, fromAmbush }) {
      if (!aimed && !fromAmbush) return {};
      const pb = _charBonus(actor, "per");
      return {
        hitMod: 10,
        notes: [`Анатомия Смерти: −10 штрафа Избирательной атаки, удвоенная/утроенная AP цели −${pb} (P.b, не ниже базовой)`]
      };
    }
  }),

  pirate: Object.freeze({
    id: "pirate",
    group: "core",
    name: "Пират",
    en: "Pirate",
    trait: "Take Everything / Забирай Всё",
    keys: ["pirate"],
    namePatterns: [/(?<![а-яёa-z])пират(?![а-яёa-z])/, /(?<![а-яёa-z])pirate(?![а-яёa-z])/],
    traitPatterns: [/забирай\s+вс[её]/, /take\s+everything/],
    derived(_actor, out) {
      out.summaryChips.push("Забирай Всё (Преимущество на поиск/оценку трофеев)");
    },
    testMods(_actor, { skillKey }) {
      if (skillKey !== "awareness" && skillKey !== "commerce" && skillKey !== "inquiry") return [];
      return [_makeModRow("arch#pirate#loot", "Забирай Всё",
        "Забирай Всё: Преимущество на поиск и оценку трофеев", { mod: 0, adv: true, auto: false })];
    }
  }),

  heresiarch: Object.freeze({
    id: "heresiarch",
    group: "core",
    name: "Ересиарх",
    en: "Heresiarch",
    trait: "Cult Leader / Лидер Культа",
    keys: ["heresiarch"],
    namePatterns: [/(?<![а-яёa-z])ересиарх(?![а-яёa-z])/, /(?<![а-яёa-z])heresiarch(?![а-яёa-z])/],
    traitPatterns: [/лидер\s+культа/, /cult\s+leader/],
    derived(_actor, out) {
      out.summaryChips.push("Лидер Культа (I↔W и Преимущество в ритуалах, ассистенты +10)");
    },
    testMods(_actor, { skillKey, charKey }) {
      if (skillKey || (charKey !== "wp" && charKey !== "int")) return [];
      return [_makeModRow("arch#heresiarch#ritual", "Лидер Культа",
        "Лидер Культа: Преимущество в ритуалах при профильной характеристике (I↔W)", { mod: 0, adv: true, auto: false })];
    }
  }),

  outcast: Object.freeze({
    id: "outcast",
    group: "core",
    name: "Изгой",
    en: "Outcast",
    trait: "Scrounge / Наскрести",
    keys: ["outcast"],
    namePatterns: [/(?<![а-яёa-z])изгой(?![а-яёa-z])/, /(?<![а-яёa-z])outcast(?![а-яёa-z])/],
    traitPatterns: [/наскрести/, /(?<![а-яёa-z])scrounge(?![а-яёa-z])/],
    derived(_actor, out) {
      out.summaryChips.push("Наскрести (смена + ОБ → 2d10 расходников до R1)");
    }
  }),

  // ────────────────────── АЭЛЬДАРИ / ДРУКХАРИ / ЭКЗОДИТЫ ──────────────────────
  drukhariDuelist: Object.freeze({
    id: "drukhariDuelist",
    group: "aeldari",
    name: "Дуэлянт",
    en: "Drukhari Duelist / Duelist",
    trait: "Sophisticated Combat / Утончённый Бой",
    keys: ["drduelist", "drukhariDuelist".toLowerCase(), "duelist"],
    namePatterns: [
      /(?<![а-яёa-z])дуэлянт(?![а-яёa-z])/,
      /(?<![а-яёa-z])(?:drukhari\s+)?duelist(?![а-яёa-z])/
    ],
    traitPatterns: [/утонч[её]нн[а-яё]*\s+бой/, /sophisticated\s+combat/],
    derived(actor, out) {
      if (_getFlag(actor, "duelistLowerWs") !== false) {
        out.unnaturalBonus.ws = (out.unnaturalBonus.ws || 0) + 1;
      }
      out.summaryChips.push("Утончённый Бой (+1 СУ в меньшинстве, переброс WS/A 1v1, Unnatural WS +1)");
    },
    testMods(_actor, { skillKey, charKey }) {
      const eff = charKey || _skillCharKey(skillKey);
      if (eff !== "ws" && eff !== "ag") return [];
      return [
        _makeModRow("arch#drDuelist#outnumbered", "Утончённый Бой",
          "Утончённый Бой: +1 Успех на WS/A при численном превосходстве врага", { mod: 0, deg: 1, auto: false }),
        _makeModRow("arch#drDuelist#1v1", "Утончённый Бой",
          "Утончённый Бой: переброс WS/A в бою 1-на-1", { mod: 0, auto: false, note: "переброс WS/A в бою 1-на-1" })
      ];
    },
    attackMods(_actor, { isMelee }) {
      if (!isMelee) return {};
      return {
        notes: ["Утончённый Бой (Дуэлянт): +1 СУ при числ. превосходстве врага, переброс WS/A 1v1, Unnatural WS (+1) против более низкого WS"]
      };
    }
  }),

  kabalite: Object.freeze({
    id: "kabalite",
    group: "aeldari",
    name: "Кабалит",
    en: "Kabalite",
    trait: "Reliable Soldier / Надёжный Вояка",
    keys: ["drkabalite", "kabalite"],
    namePatterns: [
      /(?<![а-яёa-z])кабалит(?![а-яёa-z])/,
      /(?<![а-яёa-z])kabalite(?![а-яёa-z])/
    ],
    traitPatterns: [/над[её]жн[а-яё]*\s+вояк/, /reliable\s+soldier/],
    derived(actor, out) {
      const types = _readKabaliteWeaponTypes(actor);
      out.summaryChips.push(types.length
        ? `Надёжный Вояка (${types.join("/")}: +2 Dmg, +1 Pen, +1 Надёжность)`
        : "Надёжный Вояка (+2 Dmg, +1 Pen, +1 Надёжность выбранного типа оружия)");
    },
    attackMods(actor, { weapon }) {
      const chosen = _readKabaliteWeaponTypes(actor);
      const matches = !weapon
        ? true
        : (chosen.length
          ? chosen.some(t => _weaponMatchesType(weapon, t))
          : _weaponMatchesType(weapon, "splinter"));
      if (!matches) return {};
      return {
        dmg: 2,
        pen: 1,
        reliabilityMod: 1,
        notes: ["Надёжный Вояка (Кабалит): +2 Dmg, +1 Pen, +1 к надёжности"]
      };
    }
  }),

  pitFighter: Object.freeze({
    id: "pitFighter",
    group: "aeldari",
    name: "Боец Ямы / Питевой Боец",
    en: "Pit Fighter",
    trait: "The Old Days / Старые Деньки",
    keys: ["drpitfighter", "pitfighter"],
    namePatterns: [
      /(?<![а-яёa-z])боец\s+ямы(?![а-яёa-z])/,
      /(?<![а-яёa-z])питев[а-яё]*\s+боец(?![а-яёa-z])/,
      /(?<![а-яёa-z])pit\s+fighter(?![а-яёa-z])/
    ],
    traitPatterns: [/старые\s+деньки/, /the\s+old\s+days/],
    derived(_actor, out) {
      out.summaryChips.push("Старые Деньки (+20 vs Snare/Mono, переброс Избегания vs зверей, уд. после обезоруживания)");
    },
    testMods(_actor, { skillKey, charKey }) {
      const out = [];
      if (skillKey === "dodge" || (!skillKey && (charKey === "ag" || charKey === "s"))) {
        out.push(_makeModRow("arch#pitFighter#snare", "Старые Деньки",
          "Старые Деньки: сопротивление Snare и Monofilament", { mod: 20, auto: false }));
      }
      if (skillKey === "dodge" || skillKey === "parry") {
        out.push(_makeModRow("arch#pitFighter#beasts", "Старые Деньки",
          "Старые Деньки: переброс физического Избегания против зверей и чудовищ", {
            mod: 0, auto: false, note: "переброс Избегания против зверей/чудовищ"
          }));
      }
      return out;
    }
  }),

  drukhariAssassin: Object.freeze({
    id: "drukhariAssassin",
    group: "aeldari",
    name: "Убийца (Друкхари)",
    en: "Drukhari Assassin",
    trait: "Quiet Elimination / Тихое Устранение",
    keys: ["drassassin", "drukhariassassin"],
    namePatterns: [
      /(?<![а-яёa-z])убийца(?![а-яёa-z])/,
      /(?<![а-яёa-z])drukhari\s+assassin(?![а-яёa-z])/
    ],
    traitPatterns: [/тихое\s+устранение/, /quiet\s+elimination/],
    derived(_actor, out) {
      out.summaryChips.push("Тихое Устранение (врасплох +1d10 Dmg, +10 ножи/игольч./оск. пистолеты, Tearing Шея/Глаза)");
    },
    attackMods(_actor, { weapon, fromAmbush, aimed }) {
      const fx = { notes: [] };
      if (fromAmbush) {
        fx.bonusDice = 1;
        fx.notes.push("Тихое Устранение (Врасплох): +1d10 Dmg, бесшумная гибель");
      }
      if (weapon && _isDrukhariElimWeapon(weapon)) {
        fx.hitMod = 10;
        fx.notes.push("Тихое Устранение (нож/игольч./оск. пистолет): +10 к атаке");
        if (aimed) {
          fx.tearing = true;
          fx.notes.push("Тихое Устранение (Шея/Глаза): Tearing");
        }
      }
      return fx;
    }
  }),

  drukhariCourtier: Object.freeze({
    id: "drukhariCourtier",
    group: "aeldari",
    name: "Придворный",
    en: "Drukhari Courtier / Courtier",
    trait: "Sophisticated Speech / Утончённая Речь",
    keys: ["drcourtier", "courtier", "drukharicourtier"],
    namePatterns: [
      /(?<![а-яёa-z])придворн[а-яё]*(?![а-яёa-z])/,
      /(?<![а-яёa-z])(?:drukhari\s+)?courtier(?![а-яёa-z])/
    ],
    traitPatterns: [/утонч[её]нн[а-яё]*\s+речь/, /sophisticated\s+speech/],
    derived(_actor, out) {
      out.summaryChips.push("Утончённая Речь (+15 соц. тесты при Лор +10 о фракции)");
    },
    testMods(_actor, { skillKey }) {
      if (!SOCIAL_SKILLS.includes(skillKey)) return [];
      return [_makeModRow("arch#drCourtier#speech", "Утончённая Речь",
        "Утончённая Речь: при наличии знаний (+10) о фракции собеседника", { mod: 15, auto: false })];
    }
  }),

  corsair: Object.freeze({
    id: "corsair",
    group: "aeldari",
    name: "Анратхе (Корсар)",
    en: "Corsair / Anrathe",
    trait: "Bragging Wealth / Бахвальное Богатство",
    keys: ["aelanrathe", "corsair", "anrathe"],
    namePatterns: [
      /(?<![а-яёa-z])корсар(?![а-яёa-z])/,
      /(?<![а-яёa-z])анратхе(?![а-яёa-z])/,
      /(?<![а-яёa-z])corsair(?![а-яёa-z])/,
      /(?<![а-яёa-z])anrathe(?![а-яёa-z])/
    ],
    traitPatterns: [/бахвальн[а-яё]*\s+богатств/, /bragging\s+wealth/],
    derived(_actor, out) {
      out.summaryChips.push("Бахвальное Богатство (+15 оценка/трофеи/замки, Преимущество на спрятанное)");
    },
    testMods(_actor, { skillKey }) {
      const out = [];
      if (skillKey === "commerce" || skillKey === "awareness" || skillKey === "security") {
        out.push(_makeModRow("arch#corsair#wealth", "Бахвальное Богатство",
          "Бахвальное Богатство: оценка ценности, поиск трофеев и взлом замков", { mod: 15, auto: false }));
      }
      if (skillKey === "awareness") {
        out.push(_makeModRow("arch#corsair#hidden", "Бахвальное Богатство",
          "Бахвальное Богатство: поиск заведомо спрятанного ценного", { mod: 0, adv: true, auto: false }));
      }
      return out;
    }
  }),

  ranger: Object.freeze({
    id: "ranger",
    group: "aeldari",
    name: "Эшаирр (Рейнджер) / Следопыт",
    en: "Ranger / Eshairr",
    trait: "Preferred Strike / Предпочтительный Удар",
    keys: ["aeleshairr", "ranger", "eshairr"],
    namePatterns: [
      /(?<![а-яёa-z])следопыт(?![а-яёa-z])/,
      /(?<![а-яёa-z])рейнджер(?![а-яёa-z])/,
      /(?<![а-яёa-z])эшаирр(?![а-яёa-z])/,
      /(?<![а-яёa-z])ranger(?![а-яёa-z])/,
      /(?<![а-яёa-z])eshairr(?![а-яёa-z])/
    ],
    traitPatterns: [/предпочтительн[а-яё]*\s+удар/, /preferred\s+strike/],
    derived(_actor, out) {
      out.summaryChips.push("Предпочтительный Удар (переброс урона по сочленениям из Винтовки+, до ½ P.b/бой)");
    },
    attackMods(_actor, { isMelee, aimed }) {
      if (isMelee || !aimed) return {};
      return {
        rerollDmgBest: true,
        notes: ["Предпочтительный Удар (Рейнджер, Винтовка+): доп. кубы переброса урона за каждые −10 Сочленений (макс 3)"]
      };
    }
  }),

  aeldariGuardian: Object.freeze({
    id: "aeldariGuardian",
    group: "aeldari",
    name: "Страж Аэльдари / Аэльдарии (Гражданин)",
    en: "Aeldari Guardian / Guardian",
    trait: "Just Civilian / Просто Гражданский + Взор Судьбы",
    keys: ["aelaeldarii", "aeldariguardian", "guardian"],
    customMatch({ archStr, archKey, traitList, traitJoined, actor }) {
      if (archKey === "aelaeldarii" || archKey === "aeldariguardian" || archKey === "guardian") return true;
      if (traitJoined !== undefined ? (traitJoined.length > 0 && RE_AEL_GUARD_TRAIT.test(traitJoined)) : traitList.some(t => RE_AEL_GUARD_TRAIT.test(t))) return true;
      if (!archStr) return false;
      if (RE_AEL_GUARD_NAME.test(archStr)) return true;
      if (RE_STRAZH_EXACT.test(archStr) && AELDARI_RACES.has(_norm(actor?.system?.race))) return true;
      return false;
    },
    derived(_actor, out) {
      out.summaryChips.push("Страж Аэльдари / Взор Судьбы (+1 Очко Судьбы к максимуму, боевая дисциплина ополчения)");
    },
    testMods(_actor, { skillKey, charKey }) {
      if (!skillKey && charKey === "wp") {
        return [_makeModRow("arch#aelGuardian#poise", "Страж Аэльдари",
          "Страж Аэльдари: дисциплина ополчения Мира-Корабля (+1 макс. ОС)", { mod: 0, auto: false })];
      }
      return [];
    }
  }),

  shrineWarrior: Object.freeze({
    id: "shrineWarrior",
    group: "aeldari",
    name: "Ирикиар (Воин Храма)",
    en: "Shrine Warrior / Irikiar",
    trait: "Dedication to the Shrine / Приверженность Храму",
    keys: ["aelirikiar", "shrinewarrior", "irikiar"],
    namePatterns: [
      /(?<![а-яёa-z])ирикиар(?![а-яёa-z])/,
      /(?<![а-яёa-z])воин\s+храма(?![а-яёa-z])/,
      /(?<![а-яёa-z])shrine\s+warrior(?![а-яёa-z])/,
      /(?<![а-яёa-z])irikiar(?![а-яёa-z])/
    ],
    traitPatterns: [/приверженность\s+храму/, /dedication\s+to\s+the\s+shrine/],
    derived(actor, out) {
      const stat = _readShrineChar(actor);
      out.summaryChips.push(stat
        ? `Приверженность Храму (+1 СУ на ${STAT_ABBR[stat]}, +20 обслуживание Аспекта)`
        : "Приверженность Храму (+1 СУ на выбранную хар-ку, +20 обслуживание Аспекта)");
    },
    testMods(actor, { skillKey, charKey }) {
      const out = [];
      if (skillKey === "techUse") {
        out.push(_makeModRow("arch#shrineWarrior#maint", "Приверженность Храму",
          "Приверженность Храму: обслуживание оружия и брони выбранного Аспекта", { mod: 20, auto: false }));
      }
      const stat = _readShrineChar(actor);
      if (stat && (charKey || _skillCharKey(skillKey)) === stat) {
        out.push(_makeModRow("arch#shrineWarrior#dos", "Приверженность Храму",
          `Приверженность Храму: +1 Успех на ${STAT_ABBR[stat]}`, { mod: 0, deg: 1, auto: true }));
      }
      return out;
    }
  }),

  dragonPrince: Object.freeze({
    id: "dragonPrince",
    group: "aeldari",
    name: "Драконий Принц",
    en: "Dragon Prince",
    trait: "Hereditary Nobility / Наследственная Благородность",
    keys: ["exdragonprince", "dragonprince"],
    namePatterns: [
      /(?<![а-яёa-z])драконий\s+принц(?![а-яёa-z])/,
      /(?<![а-яёa-z])dragon\s+prince(?![а-яёa-z])/
    ],
    traitPatterns: [/наследственн[а-яё]*\s+благородн/, /hereditary\s+nobility/],
    derived(_actor, out) {
      for (const k of ["ws", "fel"]) {
        if (!out.friendlyCharacteristics.includes(k)) out.friendlyCharacteristics.push(k);
      }
      out.summaryChips.push("Наследственная Благородность (WS/F дружественны, +5 Копьём/Мечом)");
    },
    attackMods(_actor, { weapon }) {
      if (weapon && !_isSwordOrSpear(weapon)) return {};
      return {
        hitMod: 5,
        notes: ["Наследственная Благородность (Драконий Принц): +5 к тестам с оружием типа Копьё или Меч"]
      };
    }
  }),

  aeldariDiplomat: Object.freeze({
    id: "aeldariDiplomat",
    group: "aeldari",
    name: "Братхай (Дипломат)",
    en: "Brathai / Aeldari Diplomat",
    trait: "Lying Speech Of A Liar / Лживые Речи Лжеца",
    keys: ["aelbrathai", "brathai"],
    namePatterns: [
      /(?<![а-яёa-z])братхай(?![а-яёa-z])/,
      /(?<![а-яёa-z])brathai(?![а-яёa-z])/
    ],
    traitPatterns: [/лживые\s+речи\s+лжеца/, /lying\s+speech/],
    derived(_actor, out) {
      out.summaryChips.push("Лживые Речи Лжеца (Преимущество на соц. тесты, обращение Deceive)");
    },
    testMods(_actor, { skillKey }) {
      if (!SOCIAL_SKILLS.includes(skillKey)) return [];
      return [_makeModRow("arch#brathai#social", "Лживые Речи Лжеца",
        "Лживые Речи Лжеца: Преимущество, пока не знают что он эльдар (обращение Deceive)", { mod: 0, adv: true, auto: false })];
    }
  }),

  drukhariFreebooter: Object.freeze({
    id: "drukhariFreebooter",
    group: "aeldari",
    name: "Вольный Стрелок",
    en: "Drukhari Freebooter",
    trait: "Fully Armed / Во Всеоружии",
    keys: ["drfreebooter", "freebooter"],
    namePatterns: [
      /(?<![а-яёa-z])вольный\s+стрелок(?![а-яёa-z])/,
      /(?<![а-яёa-z])freebooter(?![а-яёa-z])/
    ],
    traitPatterns: [/во\s+всеоружии/, /fully\s+armed/],
    derived(_actor, out) {
      out.summaryChips.push("Во Всеоружии (+1 надёжность стрелкового с Custom Grip, −1 ОД перезарядки)");
    },
    attackMods(_actor, { isMelee }) {
      if (isMelee) return {};
      return {
        reliabilityMod: 1,
        notes: ["Во Всеоружии: +1 надёжность стрелкового оружия (и −1 ОД перезарядки с Custom Grip)"]
      };
    }
  }),

  nightRaptor: Object.freeze({
    id: "nightRaptor",
    group: "nightlords",
    name: "Ночной Раптор",
    en: "Night Raptor",
    trait: "Падение из Тьмы",
    keys: ["nl02", "nightraptor"],
    namePatterns: [
      /(?<![а-яёa-z])ночн[а-яё]*\s+раптор(?![а-яёa-z])/,
      /(?<![а-яёa-z])night\s+raptor(?![а-яёa-z])/
    ],
    traitPatterns: [/падение\s+из\s+тьмы/],
    derived(_actor, out) {
      out.summaryChips.push("Падение из Тьмы (Натиск с высоты/тьмы: Страх 1 в 5 м, +30 из скрытности)");
    },
    attackMods(_actor, { isMelee, rofMode, fromAmbush }) {
      if (!isMelee || rofMode !== "charge") return {};
      if (fromAmbush) {
        return {
          hitMod: 30,
          notes: ["Падение из Тьмы (необнаруженный Натиск): +30 WS, нельзя Избегать, Страх (1) врагам в 5 м"]
        };
      }
      return { notes: ["Падение из Тьмы: Натиск с высоты 3+ м / из тьмы вызывает Страх (1) у врагов в 5 м"] };
    }
  }),

  nightHunter: Object.freeze({
    id: "nightHunter",
    group: "nightlords",
    name: "Ночной Охотник",
    en: "Night Hunter",
    trait: "Список Обречённых",
    keys: ["nl03", "nighthunter"],
    namePatterns: [
      /(?<![а-яёa-z])ночн[а-яё]*\s+охотник(?![а-яёa-z])/,
      /(?<![а-яёa-z])night\s+hunter(?![а-яёa-z])/
    ],
    traitPatterns: [/список\s+обреч[её]нных/],
    derived(_actor, out) {
      out.summaryChips.push("Список Обречённых (+10 попадание и +2 Dmg по отмеченным из тьмы/укрытия)");
    },
    attackMods(_actor, { fromAmbush }) {
      if (!fromAmbush) return {};
      return {
        hitMod: 10,
        dmg: 2,
        notes: ["Список Обречённых (из укрытия/скрытности/тьмы): +10 попадание, +2 Dmg"]
      };
    }
  }),

  rogueArbiter: Object.freeze({
    id: "rogueArbiter",
    group: "nightlords",
    name: "Арбитр-Отступник",
    en: "Rogue Arbiter",
    trait: "Закон Ночи",
    keys: ["nl09", "roguearbiter"],
    namePatterns: [
      /(?<![а-яёa-z])арбитр-отступник(?![а-яёa-z])/,
      /(?<![а-яёa-z])rogue\s+arbiter(?![а-яёa-z])/
    ],
    traitPatterns: [/закон\s+ночи/],
    derived(_actor, out) {
      out.summaryChips.push("Закон Ночи (+10/+20 с Приговором, +10 взлом Арбитрес, Оглушение за ОБ)");
    },
    testMods(_actor, { skillKey }) {
      if (skillKey === "intimidate" || skillKey === "interrogate" || skillKey === "scrutiny") {
        return [
          _makeModRow("arch#rogueArbiter#law", "Закон Ночи", "Закон Ночи: против граждан и властей Империума", { mod: 10, auto: false, group: "nightLaw" }),
          _makeModRow("arch#rogueArbiter#verdict", "Закон Ночи", "Закон Ночи: на цель вынесен Приговор Когтя", { mod: 20, auto: false, group: "nightLaw" })
        ];
      }
      if (skillKey === "security") {
        return [_makeModRow("arch#rogueArbiter#sec", "Закон Ночи", "Закон Ночи: взлом систем безопасности улья / отключение света", { mod: 10, auto: false })];
      }
      return [];
    },
    attackMods(_actor, { weapon }) {
      if (!_isShockOrShield(weapon)) return {};
      return {
        notes: ["Закон Ночи (Шок/Щит): цели −10 Избегание/T против Оглушения; за 1 ОБ авто-Оглушение (Разм. 0–1; Разм. 2+ T−20)"]
      };
    }
  })
});

// ═════════════════════════════════════════════════════════════════════════════
// 2. GUARD_REGIMENT_SPECS — ВСЕ 9 полков из GUARD_REGIMENTS
// ═════════════════════════════════════════════════════════════════════════════

export const GUARD_REGIMENT_SPECS = Object.freeze({
  "Кадия": Object.freeze({
    id: "cadia",
    kind: "regiment",
    name: "Кадия",
    en: "Cadia",
    feature: "Рождён у Врат",
    aliases: ["кадия", "cadia", "cadian", "кадиан"],
    traitPatterns: [/полк:\s*кадия/, /рожд[её]н\s+у\s+врат/],
    friendlySkills: [],
    friendlyTalents: ["Hunker Down", "Nerves of Steel"],
    derived(_actor, out) {
      out.summaryChips.push("Кадия · Рождён у Врат (+10 vs Страх демонов и Порча у Ока Ужаса)");
    },
    testMods(_actor, { skillKey, charKey }) {
      if (skillKey || charKey !== "wp") return [];
      return [_makeModRow("affil#cadia#fear", "Кадия · Рождён у Врат",
        "Рождён у Врат: против Страха демонов и Порчи у Ока Ужаса", { mod: 10, auto: false })];
    },
    damageIn(_actor, { isDaemon }) {
      if (!isDaemon) return { psyResistBonus: 0, fearReduce: 0, dmgReduce: 0, notes: [] };
      return {
        psyResistBonus: 0,
        fearReduce: 0,
        dmgReduce: 0,
        notes: ["Кадия · Рождён у Врат: +10 к тестам против Страха демонов и Порчи у Ока Ужаса"]
      };
    }
  }),

  "Катачан": Object.freeze({
    id: "catachan",
    kind: "regiment",
    name: "Катачан",
    en: "Catachan",
    feature: "Смертельный Мир",
    aliases: ["катачан", "catachan"],
    traitPatterns: [/полк:\s*катачан/, /смертельн[а-яё]*\s+мир/],
    friendlySkills: ["survival"],
    friendlyTalents: ["Takedown"],
    derived(_actor, out) {
      out.summaryChips.push("Катачан · Смертельный Мир (+20 Survival джунгли, иммун. яды R0–1, +10 T токсины)");
    },
    testMods(_actor, { skillKey, charKey }) {
      if (skillKey === "survival") {
        return [_makeModRow("affil#catachan#surv", "Катачан · Смертельный Мир",
          "Смертельный Мир: Выживание в джунглях", { mod: 20, auto: false })];
      }
      if (!skillKey && charKey === "t") {
        return [_makeModRow("affil#catachan#tox", "Катачан · Смертельный Мир",
          "Смертельный Мир: против токсинов (иммунитет к естественным ядам R0–1)", { mod: 10, auto: false })];
      }
      return [];
    },
    damageIn(_actor, { damageType }) {
      if (_norm(damageType) !== "chemical") return { psyResistBonus: 0, fearReduce: 0, dmgReduce: 0, notes: [] };
      return {
        psyResistBonus: 0,
        fearReduce: 0,
        dmgReduce: 0,
        notes: ["Катачан · Смертельный Мир: иммунитет к естественным ядам R0–1, +10 T против прочих токсинов"]
      };
    }
  }),

  "Криг": Object.freeze({
    id: "krieg",
    kind: "regiment",
    name: "Криг",
    en: "Krieg",
    feature: "Искупление Кровью",
    aliases: ["криг", "krieg", "корпус смерти крига", "death korps"],
    traitPatterns: [/полк:\s*криг/, /искупление\s+кровью/],
    friendlySkills: [],
    friendlyTalents: ["Duty Above All", "Die Hard"],
    derived(_actor, out) {
      out.summaryChips.push("Криг · Искупление Кровью (автоуспех Морали/Паники к отступлению, −10 Charm/Commerce/Inquiry вне полка)");
    },
    testMods(_actor, { skillKey, charKey }) {
      if (!skillKey && charKey === "wp") {
        return [_makeModRow("affil#krieg#morale", "Криг · Искупление Кровью",
          "Искупление Кровью: автоуспех тестов Морали и Паники, ведущих к отступлению", {
            mod: 0, auto: true, note: "автоматически проходит тесты Морали и Паники, ведущие к отступлению"
          })];
      }
      if (skillKey === "charm" || skillKey === "commerce" || skillKey === "inquiry") {
        return [_makeModRow("affil#krieg#social", "Криг · Искупление Кровью",
          "Искупление Кровью: общение вне полка", { mod: -10, auto: false })];
      }
      return [];
    }
  }),

  "Мордиан": Object.freeze({
    id: "mordian",
    kind: "regiment",
    name: "Мордиан",
    en: "Mordian",
    feature: "Железная Гвардия",
    aliases: ["мордиан", "mordian"],
    traitPatterns: [/полк:\s*мордиан/, /железн[а-яё]*\s+гварди/],
    friendlySkills: [],
    friendlyTalents: ["Iron Discipline", "Combat Formation"],
    derived(_actor, out) {
      out.summaryChips.push("Мордиан · Железная Гвардия (+10 W против Подавления и −10 врагу в строю 3+ в 3 м)");
    },
    testMods(_actor, { skillKey, charKey }) {
      if (skillKey || charKey !== "wp") return [];
      return [_makeModRow("affil#mordian#pin", "Мордиан · Железная Гвардия",
        "Железная Гвардия: против Подавления в строю 3+ союзников в пределах 3 м", { mod: 10, auto: false })];
    },
    attackMods(_actor, { isMelee }) {
      if (isMelee) return {};
      return { notes: ["Мордиан · Железная Гвардия: в строю 3+ союзников в 3 м враги получают −10 к тесту Подавления"] };
    }
  }),

  "Вальхалла": Object.freeze({
    id: "valhalla",
    kind: "regiment",
    name: "Вальхалла",
    en: "Valhalla",
    feature: "Сыны Льда",
    aliases: ["вальхалла", "valhalla", "valhallan"],
    traitPatterns: [/полк:\s*вальхалла/, /сыны\s+льда/],
    friendlySkills: [],
    friendlyTalents: ["Tireless", "Hardy"],
    derived(_actor, out) {
      out.summaryChips.push("Вальхалла · Сыны Льда (иммунитет к естеств. холоду, +10 Мораль/Страх в окружении)");
    },
    testMods(_actor, { skillKey, charKey }) {
      if (!skillKey && charKey === "wp") {
        return [_makeModRow("affil#valhalla#morale", "Вальхалла · Сыны Льда",
          "Сыны Льда: Мораль и Страх в окружении", { mod: 10, auto: false })];
      }
      if (!skillKey && charKey === "t") {
        return [_makeModRow("affil#valhalla#cold", "Вальхалла · Сыны Льда",
          "Сыны Льда: иммунитет к естественному холоду", { mod: 0, auto: true, note: "иммунитет к естественному холоду" })];
      }
      return [];
    }
  }),

  "Талларн": Object.freeze({
    id: "tallarn",
    kind: "regiment",
    name: "Талларн",
    en: "Tallarn",
    feature: "Пустынные Рейдеры",
    aliases: ["талларн", "tallarn"],
    traitPatterns: [/полк:\s*талларн/, /пустынн[а-яё]*\s+рейдер/],
    friendlySkills: [],
    friendlyTalents: ["Skilled Rider", "Sprint"],
    derived(_actor, out) {
      out.summaryChips.push("Талларн · Пустынные Рейдеры (+10 Stealth/Survival в пустыне, +10 1-я атака из засады)");
    },
    testMods(_actor, { skillKey }) {
      if (skillKey !== "stealth" && skillKey !== "survival") return [];
      return [_makeModRow("affil#tallarn#desert", "Талларн · Пустынные Рейдеры",
        "Пустынные Рейдеры: в пустыне", { mod: 10, auto: false })];
    },
    attackMods(_actor, { fromAmbush }) {
      if (!fromAmbush) return {};
      return {
        hitMod: 10,
        notes: ["Талларн · Пустынные Рейдеры: +10 на первую атаку из засады / по Застигнутому Врасплох"]
      };
    }
  }),

  "Армагеддон": Object.freeze({
    id: "armageddon",
    kind: "regiment",
    name: "Армагеддон",
    en: "Armageddon",
    feature: "Стальной Легион",
    aliases: ["армагеддон", "armageddon", "steel legion"],
    traitPatterns: [/полк:\s*армагеддон/, /стальн[а-яё]*\s+легион/],
    friendlySkills: [],
    friendlyTalents: ["Hardy", "Hunker Down"],
    derived(_actor, out) {
      out.summaryChips.push("Армагеддон · Стальной Легион (механизированный полк, Operate Surface / +10)");
    },
    testMods(_actor, { skillKey, spec }) {
      if (skillKey !== "operate") return [];
      if (spec && !specialtyMatches(spec, "Surface")) return [];
      return [_makeModRow("affil#armageddon#operate", "Армагеддон · Стальной Легион",
        "Стальной Легион: механизированный полк (Управление: Поверхность)", {
          mod: 10, auto: false, note: "даёт Operate (Surface) или +10, если уже изучен"
        })];
    }
  }),

  "Востроя": Object.freeze({
    id: "vostroya",
    kind: "regiment",
    name: "Востроя",
    en: "Vostroya",
    feature: "Первенцы",
    aliases: ["востроя", "vostroya", "vostroyan"],
    traitPatterns: [/полк:\s*востроя/, /(?<![а-яёa-z])первенцы(?![а-яёa-z])/],
    friendlySkills: ["techUse"],
    friendlyTalents: ["Lightning Reflexes"],
    derived(_actor, out) {
      out.summaryChips.push("Востроя · Первенцы (стартовое огнестрельное +1 Качество, −5 Charm)");
    },
    testMods(_actor, { skillKey }) {
      if (skillKey !== "charm") return [];
      return [_makeModRow("affil#vostroya#debt", "Востроя · Первенцы",
        "Первенцы: вечный долг Вострои", { mod: -5, auto: true })];
    }
  }),

  "Танит (опционально)": Object.freeze({
    id: "tanith",
    kind: "regiment",
    name: "Танит (опционально)",
    en: "Tanith",
    feature: "Призраки",
    aliases: ["танит (опционально)", "танит", "tanith"],
    traitPatterns: [/полк:\s*танит/, /^призраки$/],
    friendlySkills: ["stealth", "survival"],
    friendlyTalents: [],
    derived(_actor, out) {
      out.summaryChips.push("Танит · Призраки (+10 Stealth/Navigation Surface в лесу/руинах, игнор 1 ст. Трудн. Ландшафта)");
    },
    testMods(_actor, { skillKey, spec }) {
      if (skillKey === "stealth") {
        return [_makeModRow("affil#tanith#stealth", "Танит · Призраки",
          "Призраки: в лесу и руинах (игнор 1 ступени Трудного Ландшафта при скрытности)", { mod: 10, auto: false })];
      }
      if (skillKey === "navigation" && (!spec || specialtyMatches(spec, "Surface"))) {
        return [_makeModRow("affil#tanith#nav", "Танит · Призраки",
          "Призраки: Navigation (Surface) в лесу и руинах", { mod: 10, auto: false })];
      }
      return [];
    }
  })
});

// ═════════════════════════════════════════════════════════════════════════════
// 3. SORORITAS_ORDER_SPECS — ВСЕ 6 орденов из SORORITAS_ORDERS
// ═════════════════════════════════════════════════════════════════════════════

function _martyredLadyStacks(actor) {
  const flagStacks = Number(_getFlag(actor, "martyredLadyStacks")) || 0;
  const wVal = Number(actor?.system?.wounds?.value);
  const wMax = Number(actor?.system?.wounds?.max);
  const belowHalf = Number.isFinite(wVal) && Number.isFinite(wMax) && wMax > 0 && wVal < wMax / 2;
  const raw = Math.max(flagStacks, belowHalf ? 1 : 0);
  return Math.max(0, Math.min(2, Math.floor(raw)));
}

export const SORORITAS_ORDER_SPECS = Object.freeze({
  "Нашей Мученицы Леди": Object.freeze({
    id: "ourMartyredLady",
    kind: "order",
    name: "Нашей Мученицы Леди",
    en: "Our Martyred Lady",
    feature: "Кровь Мучениц",
    aliases: ["нашей мученицы леди", "our martyred lady", "martyred lady"],
    traitPatterns: [/нашей\s+мученицы\s+леди/, /кровь\s+мучениц/, /our\s+martyred\s+lady/],
    friendlySkills: [],
    friendlyTalents: ["Fearless", "Furious Assault"],
    derived(actor, out) {
      const stacks = _martyredLadyStacks(actor);
      if (stacks > 0) {
        const delta = stacks * 10;
        out.charValueBonus.ws = (out.charValueBonus.ws || 0) + delta;
        out.charValueBonus.bs = (out.charValueBonus.bs || 0) + delta;
        out.summaryChips.push(`Нашей Мученицы Леди · Кровь Мучениц (+${delta} WS/BS, стек ${stacks}/2)`);
      } else {
        out.summaryChips.push("Нашей Мученицы Леди · Кровь Мучениц (+10 WS/BS при гибели Сестры / <½ Ран, до +20)");
      }
    },
    testMods(actor, { skillKey, charKey }) {
      if (skillKey || (charKey !== "ws" && charKey !== "bs")) return [];
      const stacks = _martyredLadyStacks(actor);
      if (stacks > 0) {
        // Уже применено через charValueBonus — не дублируем числовой модификатор!
        return [_makeModRow("affil#martyredLady#active", "Кровь Мучениц",
          `Кровь Мучениц (активно +${stacks * 10} WS/BS учтено в характеристиках, стек ${stacks}/2)`, {
            mod: 0, auto: true, note: `+${stacks * 10} WS/BS уже учтено в charValueBonus`
          })];
      }
      return [_makeModRow("affil#martyredLady#proc", "Кровь Мучениц",
        "Кровь Мучениц: при гибели Сестры в видимости или <½ макс. Ран (до 2×, макс +20)", { mod: 10, auto: false })];
    }
  }),

  "Посеребрённого Покрова": Object.freeze({
    id: "argentShroud",
    kind: "order",
    name: "Посеребрённого Покрова",
    en: "Argent Shroud",
    feature: "Безмолвная Стойкость",
    aliases: ["посеребренного покрова", "argent shroud"],
    traitPatterns: [/посеребр[её]нного\s+покрова/, /безмолвн[а-яё]*\s+стойкость/, /argent\s+shroud/],
    friendlySkills: [],
    friendlyTalents: ["True Grit", "Tenacity"],
    derived(_actor, out) {
      out.summaryChips.push("Посеребрённого Покрова · Безмолвная Стойкость (1/бой игнор Шока или Подавления)");
    },
    testMods(_actor, { skillKey, charKey }) {
      if (skillKey || charKey !== "wp") return [];
      return [_makeModRow("affil#argentShroud#res", "Безмолвная Стойкость",
        "Безмолвная Стойкость: 1/бой игнорирует один эффект Шока или Подавления", {
          mod: 0, auto: false, note: "1/бой игнорирует один эффект Шока или Подавления"
        })];
    }
  }),

  "Кровавой Розы": Object.freeze({
    id: "bloodyRose",
    kind: "order",
    name: "Кровавой Розы",
    en: "Bloody Rose",
    feature: "Алая Ярость",
    aliases: ["кровавой розы", "bloody rose"],
    traitPatterns: [/кровавой\s+розы/, /алая\s+ярость/, /bloody\s+rose/],
    friendlySkills: [],
    friendlyTalents: ["Berserk Charge", "Swift Attack"],
    derived(_actor, out) {
      out.summaryChips.push("Кровавой Розы · Алая Ярость (в Ярости Парирование +1 Dmg при Натиске, стартовое цепное +1 Качество)");
    },
    testMods(_actor, { skillKey }) {
      if (skillKey !== "parry") return [];
      return [_makeModRow("affil#bloodyRose#parry", "Алая Ярость",
        "Алая Ярость: в Ярости сохраняет Парирование (как Battle Rage)", { mod: 0, auto: true })];
    },
    attackMods(actor, { isMelee, rofMode }) {
      if (!isMelee || rofMode !== "charge") return {};
      const inFrenzy = Boolean(actor?.system?.conditions?.frenzied || actor?.system?.conditions?.frenzy || _getFlag(actor, "inFrenzy"));
      return {
        dmg: inFrenzy ? 1 : 0,
        notes: [inFrenzy
          ? "Алая Ярость (в Ярости, Натиск): +1 Dmg"
          : "Алая Ярость: в Ярости получает +1 Dmg при Натиске"]
      };
    }
  }),

  "Священной Розы": Object.freeze({
    id: "sacredRose",
    kind: "order",
    name: "Священной Розы",
    en: "Sacred Rose",
    feature: "Безмятежность",
    aliases: ["священной розы", "sacred rose"],
    traitPatterns: [/священной\s+розы/, /безмятежность/, /sacred\s+rose/],
    friendlySkills: [],
    friendlyTalents: ["Iron Discipline", "Air of Authority"],
    derived(_actor, out) {
      out.summaryChips.push("Священной Розы · Безмятежность (аура КП / W.b м: +10 против Страха и Порчи)");
    },
    testMods(_actor, { skillKey, charKey }) {
      if (skillKey || charKey !== "wp") return [];
      return [_makeModRow("affil#sacredRose#aura", "Безмятежность",
        "Безмятежность: союзники в КП (или W.b м) получают +10 против Страха и Порчи", { mod: 10, auto: false })];
    },
    damageIn(_actor, { isDaemon, isHeretic }) {
      if (!isDaemon && !isHeretic) return { psyResistBonus: 0, fearReduce: 0, dmgReduce: 0, notes: [] };
      return {
        psyResistBonus: 0,
        fearReduce: 0,
        dmgReduce: 0,
        notes: ["Священной Розы · Безмятежность: союзники в КП (или W.b м) получают +10 против Страха и Порчи"]
      };
    }
  }),

  "Эбенового Кубка": Object.freeze({
    id: "ebonChalice",
    kind: "order",
    name: "Эбенового Кубка",
    en: "Ebon Chalice",
    feature: "Древнейший Орден",
    aliases: ["эбенового кубка", "ebon chalice"],
    traitPatterns: [/эбенового\s+кубка/, /древнейший\s+орден/, /ebon\s+chalice/],
    // Молитвы (+5, кап +20) и Экзорцизм (+10, кап +30) уже подключены в faith-mechanics.mjs и loyalists/corruption.mjs!
    delegatedBonuses: Object.freeze({ prayerBonus: 5, prayerCap: 20, exorcismBonus: 10, exorcismCap: 30 }),
    friendlySkills: [{ group: "scholasticLore", spec: "Imperial Creed" }],
    friendlyTalents: ["Total Recall"],
    derived(_actor, out) {
      out.summaryChips.push("Эбенового Кубка · Древнейший Орден (Молитвы +5 [кап +20], Экзорцизм +10 [кап +30])");
    },
    testMods(_actor, { skillKey, charKey }) {
      // Строго mod: 0, чтобы НЕ двоить computeExorcismBonus (+10) и buildPrayerActiveEffectData (+5)!
      if (skillKey || charKey !== "wp") return [];
      return [_makeModRow("affil#ebonChalice#info", "Древнейший Орден",
        "Древнейший Орден: Молитвы +5 (кап +20) и Экзорцизм +10 (кап +30) — учтено в Вере/Экзорцизме", {
          mod: 0, auto: true, note: "учтено в faith-mechanics.mjs и loyalists/corruption.mjs без двойного счёта"
        })];
    }
  }),

  "Доблестного Сердца": Object.freeze({
    id: "valorousHeart",
    kind: "order",
    name: "Доблестного Сердца",
    en: "Valorous Heart",
    feature: "Покаянный Обет",
    aliases: ["доблестного сердца", "valorous heart"],
    traitPatterns: [/доблестного\s+сердца/, /покаянный\s+обет/, /valorous\s+heart/],
    friendlySkills: [],
    friendlyTalents: ["True Grit", "Die Hard"],
    derived(_actor, out) {
      out.summaryChips.push("Доблестного Сердца · Покаянный Обет (1/бой: 1 непогл. Рана → переброс W/T/Избегания)");
    },
    testMods(_actor, { skillKey, charKey }) {
      const ok = skillKey === "dodge" || skillKey === "parry" || (!skillKey && (charKey === "wp" || charKey === "t"));
      if (!ok) return [];
      return [_makeModRow("affil#valorousHeart#vow", "Покаянный Обет",
        "Покаянный Обет (1/бой): принять 1 непоглощаемую Рану → переброс проваленного W, T или Избегания", {
          mod: 0, auto: false, note: "1/бой (вне боя 1/сцена только W/T)"
        })];
    }
  })
});

// ═════════════════════════════════════════════════════════════════════════════
// 4. MINOR_ORDO_SPECS — ВСЕ 5 малых Ордосов из MINOR_ORDOS
// ═════════════════════════════════════════════════════════════════════════════

export const MINOR_ORDO_SPECS = Object.freeze({
  "Ордо Хронос": Object.freeze({
    id: "ordoChronos",
    kind: "ordo",
    name: "Ордо Хронос",
    en: "Ordo Chronos",
    feature: "Счёт, учёт, налог, время",
    aliases: ["ордо хронос", "ordo chronos", "хронос", "chronos"],
    traitPatterns: [/ордо\s+хронос/, /ordo\s+chronos/, /сч[её]т,\s*уч[её]т/],
    friendlySkills: ["commerce", "logic"],
    friendlyTalents: [],
    derived(_actor, out) {
      out.summaryChips.push("Ордо Хронос (+20 улики в документах/финансах, 1/сессия переброс Lore)");
    },
    testMods(_actor, { skillKey }) {
      if (skillKey === "commerce" || skillKey === "logic" || skillKey === "inquiry" || skillKey === "scrutiny") {
        return [_makeModRow("affil#ordoChronos#docs", "Ордо Хронос",
          "Ордо Хронос: поиск улик в документах и финансах", { mod: 20, auto: false })];
      }
      if (skillKey === "commonLore" || skillKey === "scholasticLore" || skillKey === "forbiddenLore") {
        return [_makeModRow("affil#ordoChronos#lore", "Ордо Хронос",
          "Ордо Хронос (1/сессия): переброс любого теста Common/Scholastic/Forbidden Lore", {
            mod: 0, auto: false, note: "1 переброс на тест, раз за сессию"
          })];
      }
      return [];
    }
  }),

  "Ордо Сикариус": Object.freeze({
    id: "ordoSicarius",
    kind: "ordo",
    name: "Ордо Сикариус",
    en: "Ordo Sicarius",
    feature: "Безопасность Инквизиции, внутренние враги",
    aliases: ["ордо сикариус", "ordo sicarius", "сикариус", "sicarius"],
    traitPatterns: [/ордо\s+сикариус/, /ordo\s+sicarius/, /безопасность\s+инквизиции/],
    friendlySkills: ["scrutiny", "security"],
    friendlyTalents: [],
    derived(_actor, out) {
      out.summaryChips.push("Ордо Сикариус (+10 против Deceive/маскировки, −10 Charm вне Ордоса)");
    },
    testMods(_actor, { skillKey }) {
      if (skillKey === "scrutiny" || skillKey === "awareness") {
        return [_makeModRow("affil#ordoSicarius#detect", "Ордо Сикариус",
          "Ордо Сикариус: против Deceive и маскировки", { mod: 10, auto: false })];
      }
      if (skillKey === "charm") {
        return [_makeModRow("affil#ordoSicarius#distrust", "Ордо Сикариус",
          "Ордо Сикариус: вне Ордоса не доверяет никому", { mod: -10, auto: true })];
      }
      return [];
    }
  }),

  "Ордо Машинум": Object.freeze({
    id: "ordoMachinum",
    kind: "ordo",
    name: "Ордо Машинум",
    en: "Ordo Machinum",
    feature: "Надзор за Механикус, тех-ересь",
    aliases: ["ордо машинум", "ordo machinum", "машинум", "machinum"],
    traitPatterns: [/ордо\s+машинум/, /ordo\s+machinum/, /надзор\s+за\s+механикус/],
    friendlySkills: ["techUse", { group: "forbiddenLore", spec: "Archeotech" }],
    friendlyTalents: [],
    derived(_actor, out) {
      out.summaryChips.push("Ордо Машинум (+10 Давление на Механикус без −20 вне вертикали, Hatred тех-еретики)");
    },
    testMods(_actor, { skillKey, charKey }) {
      if (!skillKey && charKey === "inf") {
        return [_makeModRow("affil#ordoMachinum#pressure", "Ордо Машинум",
          "Ордо Машинум: Давление на Механикус (без −20 вне вертикали)", { mod: 10, auto: false })];
      }
      return [];
    },
    attackMods(_actor, { isMelee }) {
      if (!isMelee) return {};
      return { notes: ["Ордо Машинум: Hatred (Тёмные Механикум и тех-еретики)"] };
    }
  }),

  "Ордо Сепультурум": Object.freeze({
    id: "ordoSepulturum",
    kind: "ordo",
    name: "Ордо Сепультурум",
    en: "Ordo Sepulturum",
    feature: "Нежить, чумные культы, Ходячие Мертвецы",
    aliases: ["ордо сепультурум", "ordo sepulturum", "сепультурум", "sepulturum"],
    traitPatterns: [/ордо\s+сепультурум/, /ordo\s+sepulturum/, /чумные\s+культы/],
    friendlySkills: ["medicae", { group: "forbiddenLore", spec: "Daemons" }],
    friendlyTalents: [],
    derived(_actor, out) {
      out.summaryChips.push("Ордо Сепультурум (иммун. к обычным болезням, +20 T vs Варп-Болезни, Hatred чумные/нежить)");
    },
    testMods(_actor, { skillKey, charKey }) {
      if (skillKey || charKey !== "t") return [];
      return [_makeModRow("affil#ordoSepulturum#disease", "Ордо Сепультурум",
        "Ордо Сепультурум: против Варп-Болезней (иммунитет к обычным болезням)", { mod: 20, auto: false })];
    },
    damageIn(_actor, { damageType, isDaemon }) {
      if (_norm(damageType) !== "chemical" && !isDaemon) {
        return { psyResistBonus: 0, fearReduce: 0, dmgReduce: 0, notes: [] };
      }
      return {
        psyResistBonus: 0,
        fearReduce: 0,
        dmgReduce: 0,
        notes: ["Ордо Сепультурум: иммунитет к обычным болезням, +20 T против Варп-Болезней"]
      };
    }
  }),

  "Ордо Милитум": Object.freeze({
    id: "ordoMilitum",
    kind: "ordo",
    name: "Ордо Милитум",
    en: "Ordo Militum",
    feature: "Надзор за армией и флотом",
    aliases: ["ордо милитум", "ordo militum", "милитум", "militum"],
    traitPatterns: [/ордо\s+милитум/, /ordo\s+militum/, /надзор\s+за\s+армией\s+и\s+флотом/],
    friendlySkills: ["command", { group: "scholasticLore", spec: "Tactica Imperialis" }],
    friendlyTalents: [],
    derived(_actor, out) {
      out.summaryChips.push("Ордо Милитум (без −20 Давления на Гвардию/Флот; Инквизитор +10 Command/Реквизиция)");
    },
    testMods(_actor, { skillKey, charKey }) {
      if (skillKey === "command") {
        return [_makeModRow("affil#ordoMilitum#cmd", "Ордо Милитум",
          "Ордо Милитум (Инквизитор): Command в Гвардии и Флоте", { mod: 10, auto: false })];
      }
      if (!skillKey && charKey === "inf") {
        return [_makeModRow("affil#ordoMilitum#req", "Ордо Милитум",
          "Ордо Милитум: Реквизиция и Давление в Гвардии/Флоте (без −20 вне вертикали)", { mod: 10, auto: false })];
      }
      return [];
    }
  })
});

// Проверка синхронизации с книжными таблицами (только для интроспекции/тестов)
export const AFFILIATION_BOOK_COUNTS = Object.freeze({
  regiments: GUARD_REGIMENTS.length,
  orders: SORORITAS_ORDERS.length,
  ordos: MINOR_ORDOS.length
});

const GUARD_REGIMENT_LIST = Object.freeze(Object.values(GUARD_REGIMENT_SPECS));
const SORORITAS_ORDER_LIST = Object.freeze(Object.values(SORORITAS_ORDER_SPECS));
const MINOR_ORDO_LIST = Object.freeze(Object.values(MINOR_ORDO_SPECS));

const ALL_AFFILIATION_SPECS = Object.freeze([
  ...GUARD_REGIMENT_LIST,
  ...SORORITAS_ORDER_LIST,
  ...MINOR_ORDO_LIST
]);

const BASE_ARCHETYPE_LIST = Object.freeze(Object.values(BASE_ARCHETYPE_SPECS));

function _stripAnchorsForPrefilter(re) {
  return re.source.replace(/^\^/, "").replace(/\$$/, "");
}

const _ARCH_KEY_MAP = new Map();
const _CUSTOM_ARCH_INDICES = [];
const _archNameSources = [];
const _archTraitSources = [];
for (let i = 0; i < BASE_ARCHETYPE_LIST.length; i++) {
  const spec = BASE_ARCHETYPE_LIST[i];
  if (typeof spec.customMatch === "function") {
    _CUSTOM_ARCH_INDICES.push(i);
    continue;
  }
  if (Array.isArray(spec.keys)) {
    for (const k of spec.keys) {
      let arr = _ARCH_KEY_MAP.get(k);
      if (!arr) { arr = []; _ARCH_KEY_MAP.set(k, arr); }
      arr.push(i);
    }
  }
  if (Array.isArray(spec.namePatterns)) {
    for (const p of spec.namePatterns) {
      if (p instanceof RegExp) _archNameSources.push(`(?:${p.source})`);
    }
  }
  if (Array.isArray(spec.traitPatterns)) {
    for (const p of spec.traitPatterns) {
      if (p instanceof RegExp) _archTraitSources.push(`(?:${_stripAnchorsForPrefilter(p)})`);
    }
  }
}
const _ALL_ARCH_NAME_RE = _archNameSources.length ? new RegExp(_archNameSources.join("|")) : null;
const _ALL_ARCH_TRAIT_RE = _archTraitSources.length
  ? new RegExp([
    ..._archTraitSources,
    `(?:${RE_WARDEN_TRAIT.source})`,
    `(?:${RE_NOBLE_TRAIT.source})`,
    `(?:${RE_AEL_GUARD_TRAIT.source})`
  ].join("|"))
  : null;

const _WARDEN_IDX = BASE_ARCHETYPE_LIST.findIndex(s => s.id === "warden");
const _NOBLE_IDX = BASE_ARCHETYPE_LIST.findIndex(s => s.id === "noble");
const _AEL_GUARD_IDX = BASE_ARCHETYPE_LIST.findIndex(s => s.id === "aeldariGuardian");

const _AFFIL_NORM_META = new Map();
const _affilTraitSources = [];
for (const spec of ALL_AFFILIATION_SPECS) {
  _AFFIL_NORM_META.set(spec, {
    name: _norm(spec.name),
    en: _norm(spec.en),
    feature: _norm(spec.feature),
    aliases: spec.aliases || []
  });
  if (Array.isArray(spec.traitPatterns)) {
    for (const p of spec.traitPatterns) {
      if (p instanceof RegExp) _affilTraitSources.push(`(?:${_stripAnchorsForPrefilter(p)})`);
    }
  }
}
const _ALL_AFFIL_TRAIT_RE = _affilTraitSources.length ? new RegExp(_affilTraitSources.join("|")) : null;

const _ARCH_TRAIT_HITS_CACHE = new Map();
const _ARCH_NAME_HITS_CACHE = new Map();
const _AFFIL_TRAIT_MASK_CACHE = new Map();
const _MATCH_CACHE_MAX = 2048;

function _archTraitHitsForName(rawName) {
  if (typeof rawName !== "string") rawName = rawName == null ? "" : String(rawName);
  if (!rawName) return null;
  const hit = _ARCH_TRAIT_HITS_CACHE.get(rawName);
  if (hit !== undefined) return hit;
  const n = _norm(rawName);
  let res = null;
  if (n && _ALL_ARCH_TRAIT_RE && _ALL_ARCH_TRAIT_RE.test(n)) {
    for (let i = 0; i < BASE_ARCHETYPE_LIST.length; i++) {
      const spec = BASE_ARCHETYPE_LIST[i];
      let matched = false;
      if (i === _WARDEN_IDX) matched = RE_WARDEN_TRAIT.test(n);
      else if (i === _NOBLE_IDX) matched = RE_NOBLE_TRAIT.test(n);
      else if (i === _AEL_GUARD_IDX) matched = RE_AEL_GUARD_TRAIT.test(n);
      else if (Array.isArray(spec.traitPatterns)) matched = _matchByList(n, spec.traitPatterns);
      if (matched) {
        if (!res) res = [i];
        else res.push(i);
      }
    }
  }
  if (_ARCH_TRAIT_HITS_CACHE.size >= _MATCH_CACHE_MAX) _ARCH_TRAIT_HITS_CACHE.clear();
  _ARCH_TRAIT_HITS_CACHE.set(rawName, res);
  return res;
}

function _archNameHitsForStr(archStr) {
  if (!archStr) return null;
  const hit = _ARCH_NAME_HITS_CACHE.get(archStr);
  if (hit !== undefined) return hit;
  let res = null;
  if (_ALL_ARCH_NAME_RE && _ALL_ARCH_NAME_RE.test(archStr)) {
    for (let i = 0; i < BASE_ARCHETYPE_LIST.length; i++) {
      const spec = BASE_ARCHETYPE_LIST[i];
      if (typeof spec.customMatch === "function") continue;
      if (Array.isArray(spec.namePatterns) && _matchByList(archStr, spec.namePatterns)
        && !(Array.isArray(spec.excludeNamePatterns) && _matchByList(archStr, spec.excludeNamePatterns))) {
        if (!res) res = [i];
        else res.push(i);
      }
    }
  }
  if (_ARCH_NAME_HITS_CACHE.size >= _MATCH_CACHE_MAX) _ARCH_NAME_HITS_CACHE.clear();
  _ARCH_NAME_HITS_CACHE.set(archStr, res);
  return res;
}

function _affilTraitMaskForName(rawName) {
  if (typeof rawName !== "string") rawName = rawName == null ? "" : String(rawName);
  if (!rawName) return 0;
  const hit = _AFFIL_TRAIT_MASK_CACHE.get(rawName);
  if (hit !== undefined) return hit;
  const n = _norm(rawName);
  let mask = 0;
  if (n && _ALL_AFFIL_TRAIT_RE && _ALL_AFFIL_TRAIT_RE.test(n)) {
    for (let i = 0; i < ALL_AFFILIATION_SPECS.length; i++) {
      if (_matchByList(n, ALL_AFFILIATION_SPECS[i].traitPatterns || [])) mask |= (1 << i);
    }
  }
  if (_AFFIL_TRAIT_MASK_CACHE.size >= _MATCH_CACHE_MAX) _AFFIL_TRAIT_MASK_CACHE.clear();
  _AFFIL_TRAIT_MASK_CACHE.set(rawName, mask);
  return mask;
}

function _scanTraitSignals(actor) {
  const list = _actorItems(actor);
  let archTraitSet = null;
  let affilMask = 0;
  for (let i = 0; i < list.length; i++) {
    const it = list[i];
    if (!it || it.type !== "trait" || it.system?.disabled) continue;
    const nm = it.name;
    const ah = _archTraitHitsForName(nm);
    if (ah) {
      if (!archTraitSet) archTraitSet = new Set();
      for (let j = 0; j < ah.length; j++) archTraitSet.add(ah[j]);
    }
    affilMask |= _affilTraitMaskForName(nm);
  }
  return { archTraitSet, affilMask };
}

// ═════════════════════════════════════════════════════════════════════════════
// 5. МАТЧИНГ АРХЕТИПОВ И ПРИНАДЛЕЖНОСТЕЙ (без дублирования)
// ═════════════════════════════════════════════════════════════════════════════

function _matchArchetypeSpecsInternal(actor, archTraitSet) {
  const sys = actor.system || {};
  const rawArch = sys.archetype || sys.bio?.archetype || "";
  const rawArchKey = sys.archetypeKey || sys.bio?.archetypeKey || "";
  const archStr = rawArch ? _norm(rawArch) : "";
  const archKey = rawArchKey ? _norm(rawArchKey) : "";
  if (!archStr && !archKey && !archTraitSet) return [];

  let hitIdxSet = archTraitSet ? new Set(archTraitSet) : null;
  const addIdx = (idx) => {
    if (!hitIdxSet) hitIdxSet = new Set();
    hitIdxSet.add(idx);
  };

  if (archKey) {
    const byKey = _ARCH_KEY_MAP.get(archKey);
    if (byKey) {
      for (let i = 0; i < byKey.length; i++) addIdx(byKey[i]);
    }
  }
  if (archStr) {
    const byName = _archNameHitsForStr(archStr);
    if (byName) {
      for (let i = 0; i < byName.length; i++) addIdx(byName[i]);
    }
  }
  // 3 customMatch спецификации (их trait-ветви уже учтены в archTraitSet, проверяем только key/archStr/race/alignment)
  if (archKey || archStr) {
    for (let i = 0; i < _CUSTOM_ARCH_INDICES.length; i++) {
      const idx = _CUSTOM_ARCH_INDICES[i];
      if (hitIdxSet && hitIdxSet.has(idx)) continue;
      if (BASE_ARCHETYPE_LIST[idx].customMatch({ archStr, archKey, traitList: [], traitJoined: "", actor })) {
        addIdx(idx);
      }
    }
  }
  if (!hitIdxSet || hitIdxSet.size === 0) return [];
  if (hitIdxSet.size === 1) {
    for (const idx of hitIdxSet) return [BASE_ARCHETYPE_LIST[idx]];
  }
  const matched = [];
  for (let i = 0; i < BASE_ARCHETYPE_LIST.length; i++) {
    if (hitIdxSet.has(i)) matched.push(BASE_ARCHETYPE_LIST[i]);
  }
  return matched;
}

/** Возвращает дедуплицированный массив совпавших BASE_ARCHETYPE_SPECS для актора. */
export function matchArchetypeSpecs(actor) {
  if (!actor) return [];
  const { archTraitSet } = _scanTraitSignals(actor);
  return _matchArchetypeSpecsInternal(actor, archTraitSet);
}

function _matchAffiliationSpecInternal(actor, affilMask) {
  const rawAffil = String(
    actor.system?.loyalAffil
    || actor.system?.bio?.regiment
    || actor.system?.bio?.order
    || actor.system?.bio?.ordo
    || ""
  ).trim();
  if (!rawAffil && affilMask === 0) return null;

  // 1) Приоритет — поле actor.system.loyalAffil (строгое совпадение по имени/алиасу и виду)
  if (rawAffil) {
    const colonIdx = rawAffil.indexOf(":");
    const affilKind = colonIdx > 0 ? _norm(rawAffil.slice(0, colonIdx)) : "";
    const affilName = _norm(colonIdx > 0 ? rawAffil.slice(colonIdx + 1) : rawAffil);
    if (affilName) {
      const pool = affilKind === "regiment"
        ? GUARD_REGIMENT_LIST
        : affilKind === "order"
          ? SORORITAS_ORDER_LIST
          : affilKind === "ordo"
            ? MINOR_ORDO_LIST
            : ALL_AFFILIATION_SPECS;

      for (let i = 0; i < pool.length; i++) {
        const spec = pool[i];
        const meta = _AFFIL_NORM_META.get(spec);
        if (meta.name === affilName || meta.en === affilName
          || meta.feature === affilName
          || meta.aliases.includes(affilName)) {
          return spec;
        }
      }
      for (let i = 0; i < pool.length; i++) {
        const spec = pool[i];
        const meta = _AFFIL_NORM_META.get(spec);
        if (meta.aliases.some(a => a.length >= 4 && affilName.includes(a))) {
          return spec;
        }
      }
    }
  }

  // 2) Запасной поиск — по чертам на листе («Полк: ...», «Обет Ордена: ...», «Малый Ордос: ...», название особенности)
  if (affilMask !== 0) {
    for (let i = 0; i < ALL_AFFILIATION_SPECS.length; i++) {
      if (affilMask & (1 << i)) return ALL_AFFILIATION_SPECS[i];
    }
  }
  return null;
}

/** Возвращает совпавшую принадлежность (Полк / Орден Сороритас / Малый Ордос) или null. */
export function matchAffiliationSpec(actor) {
  if (!actor) return null;
  const { affilMask } = _scanTraitSignals(actor);
  return _matchAffiliationSpecInternal(actor, affilMask);
}

// ═════════════════════════════════════════════════════════════════════════════
// 6. ПУБЛИЧНЫЙ API ДЛЯ ИНТЕГРАЦИИ В DERIVED / ROLLS / COMBAT / ADVANCEMENT
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Сводка всех пассивов базового архетипа и принадлежности (полка/ордена/ордоса) для derived-данных.
 */
export function resolveArchetypeAndAffiliationPassives(actor) {
  const out = {
    archetypes: [],
    affiliation: null,
    initMod: 0,
    speedMod: 0,
    fearReduceVsDaemonHeretic: 0,
    unnaturalBonus: {},
    charValueBonus: {},
    aegisPsyPenalty: 0,
    ignoreBlindSight: false,
    freePerilsReroll: false,
    friendlyCharacteristics: [],
    friendlySkills: [],
    friendlyTalents: [],
    codexDoctrine: "",
    adroitChar: "",
    summaryChips: []
  };
  if (!actor) return out;

  const { archTraitSet, affilMask } = _scanTraitSignals(actor);
  const archs = _matchArchetypeSpecsInternal(actor, archTraitSet);
  out.archetypes = archs;
  for (const spec of archs) {
    if (typeof spec.derived === "function") spec.derived(actor, out);
  }

  const affil = _matchAffiliationSpecInternal(actor, affilMask);
  out.affiliation = affil;
  if (affil) {
    if (typeof affil.derived === "function") affil.derived(actor, out);
    if (Array.isArray(affil.friendlySkills)) {
      for (const s of affil.friendlySkills) out.friendlySkills.push(s);
    }
    if (Array.isArray(affil.friendlyTalents)) {
      for (const t of affil.friendlyTalents) {
        if (!out.friendlyTalents.includes(t)) out.friendlyTalents.push(t);
      }
    }
  }

  return out;
}

/**
 * Модификаторы теста навыка/характеристики от архетипов и принадлежностей.
 * Формат строго совместим с `talentTestMods`:
 *   [{ key, talent, label, mod, adv, dis, deg, degX2, auto, group, note }]
 */
export function archetypeTestMods(actor, { skillKey = "", charKey = "", spec = "" } = {}) {
  if (!actor || (!skillKey && !charKey)) return [];
  const out = [];
  const seenKeys = new Set();
  const push = (rows) => {
    if (!Array.isArray(rows)) return;
    for (const r of rows) {
      if (!r || seenKeys.has(r.key)) continue;
      seenKeys.add(r.key);
      out.push(r);
    }
  };

  const { archTraitSet, affilMask } = _scanTraitSignals(actor);
  for (const arch of _matchArchetypeSpecsInternal(actor, archTraitSet)) {
    if (typeof arch.testMods === "function") {
      push(arch.testMods(actor, { skillKey, charKey, spec }));
    }
  }

  const affil = _matchAffiliationSpecInternal(actor, affilMask);
  if (affil && typeof affil.testMods === "function") {
    push(affil.testMods(actor, { skillKey, charKey, spec }));
  }

  return out;
}

/**
 * Модификаторы атаки от базовых архетипов и принадлежностей.
 * @returns {{ hitMod, dmg, pen, bonusDice, tearing, tearingExtra, ignoreCover, ignoreStuffOfNightmares, reduceDaemonic, reliabilityMod, rerollDmgBest, notes }}
 */
export function archetypeAttackMods(actor, opts = {}) {
  const res = {
    hitMod: 0,
    dmg: 0,
    pen: 0,
    bonusDice: 0,
    tearing: false,
    tearingExtra: 0,
    ignoreCover: false,
    ignoreStuffOfNightmares: false,
    reduceDaemonic: 0,
    reliabilityMod: 0,
    rerollDmgBest: false,
    notes: []
  };
  if (!actor) return res;

  const ctx = {
    isMelee: Boolean(opts.isMelee),
    weapon: opts.weapon || null,
    rofMode: _norm(opts.rofMode || ""),
    aimed: Boolean(opts.aimed),
    targetIsDaemon: Boolean(opts.targetIsDaemon),
    targetIsHeretic: Boolean(opts.targetIsHeretic),
    fromAmbush: Boolean(opts.fromAmbush),
    longRange: Boolean(opts.longRange),
    crossfire: Boolean(opts.crossfire),
    duel: Boolean(opts.duel),
    oathTarget: opts.oathTarget,
    outnumbered: Boolean(opts.outnumbered),
    litaniesActive: Boolean(opts.litaniesActive)
  };

  const merge = (fx) => {
    if (!fx) return;
    res.hitMod += Number(fx.hitMod) || 0;
    res.dmg += Number(fx.dmg) || 0;
    res.pen += Number(fx.pen) || 0;
    res.bonusDice += Number(fx.bonusDice) || 0;
    res.reliabilityMod += Number(fx.reliabilityMod) || 0;
    res.reduceDaemonic += Number(fx.reduceDaemonic) || 0;
    res.tearingExtra = Math.max(res.tearingExtra, Number(fx.tearingExtra) || 0);
    if (fx.tearing) res.tearing = true;
    if (fx.ignoreCover) res.ignoreCover = true;
    if (fx.ignoreStuffOfNightmares) res.ignoreStuffOfNightmares = true;
    if (fx.rerollDmgBest) res.rerollDmgBest = true;
    if (Array.isArray(fx.notes)) {
      for (const n of fx.notes) {
        if (n && !res.notes.includes(n)) res.notes.push(n);
      }
    }
  };

  const { archTraitSet, affilMask } = _scanTraitSignals(actor);
  for (const arch of _matchArchetypeSpecsInternal(actor, archTraitSet)) {
    if (typeof arch.attackMods === "function") merge(arch.attackMods(actor, ctx));
  }
  const affil = _matchAffiliationSpecInternal(actor, affilMask);
  if (affil && typeof affil.attackMods === "function") merge(affil.attackMods(actor, ctx));

  return res;
}

/**
 * Защитные модификаторы при входящем уроне / Страхе / психосилах от архетипов и принадлежностей.
 * @returns {{ psyResistBonus, fearReduce, dmgReduce, notes }}
 */
export function archetypeDamageIn(actor, opts = {}) {
  const res = {
    psyResistBonus: 0,
    fearReduce: 0,
    dmgReduce: 0,
    notes: []
  };
  if (!actor) return res;

  const ctx = {
    damageType: opts.damageType || "",
    isDaemon: Boolean(opts.isDaemon),
    isHeretic: Boolean(opts.isHeretic),
    fromPsy: Boolean(opts.fromPsy)
  };

  const merge = (fx) => {
    if (!fx) return;
    res.psyResistBonus += Number(fx.psyResistBonus) || 0;
    res.fearReduce += Number(fx.fearReduce) || 0;
    res.dmgReduce += Number(fx.dmgReduce) || 0;
    if (Array.isArray(fx.notes)) {
      for (const n of fx.notes) {
        if (n && !res.notes.includes(n)) res.notes.push(n);
      }
    }
  };

  const { archTraitSet, affilMask } = _scanTraitSignals(actor);
  for (const arch of _matchArchetypeSpecsInternal(actor, archTraitSet)) {
    if (typeof arch.damageIn === "function") merge(arch.damageIn(actor, ctx));
  }
  const affil = _matchAffiliationSpecInternal(actor, affilMask);
  if (affil && typeof affil.damageIn === "function") merge(affil.damageIn(actor, ctx));

  return res;
}

// ═════════════════════════════════════════════════════════════════════════════
// 7. ХЕЛПЕРЫ ДЛЯ ADVANCEMENT.MJS (Noble Eugenics + дружеств. навыки/таланты фракций)
// ═════════════════════════════════════════════════════════════════════════════

const SKILL_TOKEN_MAP = Object.freeze({
  survival: "survival", "выживание": "survival",
  techuse: "techUse", "tech-use": "techUse", "tech use": "techUse", "техпользование": "techUse",
  stealth: "stealth", "скрытность": "stealth",
  commerce: "commerce", "коммерция": "commerce",
  logic: "logic", "логика": "logic",
  scrutiny: "scrutiny", "проницательность": "scrutiny",
  security: "security", "безопасность": "security",
  medicae: "medicae", "медика": "medicae",
  command: "command", "командование": "command",
  scholasticlore: "scholasticLore", "scholastic lore": "scholasticLore", "ученые знания": "scholasticLore",
  forbiddenlore: "forbiddenLore", "forbidden lore": "forbiddenLore", "запретные знания": "forbiddenLore"
});

const TALENT_RU_ALIASES = Object.freeze({
  "hunker down": ["hunker down", "в окоп", "укрыться", "залечь"],
  "nerves of steel": ["nerves of steel", "стальные нервы"],
  "takedown": ["takedown", "сбить с ног", "оглушающий захват", "тейкдаун"],
  "duty above all": ["duty above all", "долг превыше всего"],
  "die hard": ["die hard", "крепкий орешек", "живучий"],
  "iron discipline": ["iron discipline", "железная дисциплина"],
  "combat formation": ["combat formation", "боевой строй", "боевое построение"],
  "tireless": ["tireless", "неутомимый"],
  "hardy": ["hardy", "крепкий", "выносливый"],
  "skilled rider": ["skilled rider", "опытный всадник"],
  "sprint": ["sprint", "спринт", "рывок"],
  "lightning reflexes": ["lightning reflexes", "молниеносные рефлексы"],
  "fearless": ["fearless", "бесстрашный"],
  "furious assault": ["furious assault", "яростный натиск", "яростная атака"],
  "true grit": ["true grit", "несгибаемость", "железная выдержка"],
  "tenacity": ["tenacity", "упорство", "стойкость"],
  "berserk charge": ["berserk charge", "натиск берсерка"],
  "swift attack": ["swift attack", "быстрая атака"],
  "air of authority": ["air of authority", "аура власти", "вид начальника"],
  "total recall": ["total recall", "идеальная память", "вспомнить все"]
});

function _extractSkillProbe(input) {
  if (!input) return { key: "", group: "", spec: "" };
  if (typeof input === "object") {
    const rawGroup = _norm(input.group || input.groupKey || "");
    const rawSkill = _norm(input.skillKey || input.skill || input.key || input.name || input.label || "");
    const spec = String(input.spec || input.specialty || "").trim();
    const g = SKILL_TOKEN_MAP[rawGroup] || SKILL_TOKEN_MAP[rawGroup.replace(/[^а-яa-z]/g, "")] || "";
    if (g && spec) return { key: g, group: g, spec };
    if (rawSkill) {
      const parsed = _extractSkillProbe(rawSkill);
      if (parsed.group && (parsed.spec || spec)) return { key: parsed.group, group: parsed.group, spec: parsed.spec || spec };
      const sk = SKILL_TOKEN_MAP[rawSkill] || SKILL_TOKEN_MAP[rawSkill.replace(/[^а-яa-z]/g, "")] || rawSkill;
      return { key: sk, group: g || "", spec };
    }
    return { key: g, group: g, spec };
  }
  const s = String(input).trim();
  const colon = s.indexOf(":");
  if (colon > 0) {
    const gRaw = _norm(s.slice(0, colon));
    const g = SKILL_TOKEN_MAP[gRaw] || SKILL_TOKEN_MAP[gRaw.replace(/[^а-яa-z]/g, "")] || "";
    const sp = s.slice(colon + 1).trim();
    if (g && sp) return { key: g, group: g, spec: sp };
  }
  const paren = s.match(/^([^(]+)\(([^)]+)\)/);
  if (paren) {
    const gRaw = _norm(paren[1]);
    const g = SKILL_TOKEN_MAP[gRaw] || SKILL_TOKEN_MAP[gRaw.replace(/[^а-яa-z]/g, "")] || "";
    const sp = paren[2].trim();
    if (g && sp) return { key: g, group: g, spec: sp };
  }
  const low = _norm(s);
  const k = SKILL_TOKEN_MAP[low] || SKILL_TOKEN_MAP[low.replace(/[^а-яa-z]/g, "")] || low;
  return { key: k, group: "", spec: "" };
}

/** Является ли характеристика дружественной от архетипа (Noble Eugenics / Dragon Prince). */
export function isArchetypeFriendlyChar(actor, charKey) {
  const ck = _normStatKey(charKey);
  if (!actor || !ck) return false;
  const resolved = resolveArchetypeAndAffiliationPassives(actor);
  return resolved.friendlyCharacteristics.includes(ck);
}

/** Является ли навык (простой или групповой со специализацией) дружественным от Полка/Ордена/Ордоса. */
export function isAffiliationFriendlySkill(actor, keyOrObj) {
  if (!actor || !keyOrObj) return false;
  const affil = matchAffiliationSpec(actor);
  if (!affil || !Array.isArray(affil.friendlySkills) || !affil.friendlySkills.length) return false;
  const probe = _extractSkillProbe(keyOrObj);
  if (!probe.key && !probe.group) return false;

  for (const entry of affil.friendlySkills) {
    if (typeof entry === "string") {
      if (probe.key === entry && !probe.spec) return true;
      if (probe.key === entry) return true;
    } else if (entry && typeof entry === "object") {
      if (probe.group === entry.group && probe.spec && specialtyMatches(probe.spec, entry.spec)) {
        return true;
      }
    }
  }
  return false;
}

/** Является ли талант дружественным от Полка/Ордена/Ордоса (EN или RU название). */
export function isAffiliationFriendlyTalent(actor, nameOrTokens) {
  if (!actor || !nameOrTokens) return false;
  const affil = matchAffiliationSpec(actor);
  if (!affil || !Array.isArray(affil.friendlyTalents) || !affil.friendlyTalents.length) return false;
  const list = Array.isArray(nameOrTokens) ? nameOrTokens : [nameOrTokens];
  const joined = _norm(list.join(" | "));
  if (!joined) return false;

  for (const en of affil.friendlyTalents) {
    const key = _norm(en);
    const aliases = TALENT_RU_ALIASES[key] || [key];
    if (aliases.some(a => joined.includes(a))) return true;
  }
  return false;
}
