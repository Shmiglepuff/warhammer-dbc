// module/constants/item-skins.mjs
// ═══════════════════════════════════════════════════════════════════════════
//  Скины листов предметов по мировоззрению/фракции владельца + ручной выбор ГМа.
//  Флаг документа: flags["warhammer-dbc"].itemSkin
//    • не задан / "auto" — авто-выбор по мировоззрению, богу, расе или фракции владельца
//    • "system"          — принудительно наследовать общую тему интерфейса игрока
//    • <skinKey>         — один из 23 скинов (фракции, Боги Хаоса, 18 Легионов Астартес), закреплённый ГМом за предметом
//  Модуль не зависит от Foundry globals — безопасно для unit-тестов в Node.
// ═══════════════════════════════════════════════════════════════════════════

import { AELDARI_RACES } from "./races.mjs";
import { hasElite } from "../helpers/elites.mjs";

export const ITEM_SKIN_SCOPE  = "warhammer-dbc";
export const ITEM_SKIN_FLAG   = "itemSkin";
export const ITEM_SKIN_AUTO   = "auto";
export const ITEM_SKIN_SYSTEM = "system";

const AELDARI_SET = new Set(AELDARI_RACES);

const NL_SHIP_NODES = new Set([
  "Корпус «Безлунная Ночь»",
  "Вокс-Хор Мучеников",
  "Клешни «Хватка Гарпии»",
  "Клетки Распятых",
  "Отсеки Похитителей",
  "Ловчие Ауспексы",
  "Келья Провидца",
  "Мёртвые Огни"
]);

export const ITEM_SKIN_GROUPS = Object.freeze([
  { id: "alignment", label: "Мировоззрение" },
  { id: "chaos",     label: "Боги Хаоса (Еретик)" },
  { id: "legions",   label: "Легионы Астартес" },
  { id: "faction",   label: "Фракции и Ксеносы" }
]);

/** Маппинг всех 18 канонических Легионов Астартес (римские номера из legions.mjs) → ключ скина. */
export const LEGION_ITEM_SKIN_MAP = Object.freeze({
  I:     "darkangels",
  III:   "slaanesh",
  IV:    "ironwarriors",
  V:     "whitescars",
  VI:    "spacewolves",
  VII:   "imperialfists",
  VIII:  "nightlords",
  IX:    "bloodangels",
  X:     "ironhands",
  XII:   "khorne",
  XIII:  "ultramarines",
  XIV:   "nurgle",
  XV:    "tzeentch",
  XVI:   "undivided",
  XVII:  "wordbearers",
  XVIII: "salamanders",
  XIX:   "ravenguard",
  XX:    "alphalegion"
});

export const ITEM_SKINS = Object.freeze([
  {
    key: "loyalist",
    group: "alignment",
    label: "Империум · Лоялист",
    shortLabel: "Лоялист",
    icon: "fa-shield-halved",
    swatch: "#d8b464"
  },
  {
    key: "renegade",
    group: "alignment",
    label: "Ренегат",
    shortLabel: "Ренегат",
    icon: "fa-skull-crossbones",
    swatch: "#d07d48"
  },
  {
    key: "nightlords",
    group: "alignment",
    label: "VIII · Повелители Ночи",
    shortLabel: "Нострамо",
    icon: "fa-bolt",
    swatch: "#8fc4ff"
  },
  {
    key: "undivided",
    group: "chaos",
    label: "XVI · Хаос Неделимый",
    shortLabel: "Хаос",
    icon: "fa-bahai",
    swatch: "#d8b25a"
  },
  {
    key: "khorne",
    group: "chaos",
    label: "XII · Кхорн (Пожиратели Миров)",
    shortLabel: "Кхорн",
    icon: "fa-skull",
    swatch: "#e63b2e"
  },
  {
    key: "nurgle",
    group: "chaos",
    label: "XIV · Нургл (Гвардия Смерти)",
    shortLabel: "Нургл",
    icon: "fa-biohazard",
    swatch: "#9ec947"
  },
  {
    key: "tzeentch",
    group: "chaos",
    label: "XV · Тзинч (Тысяча Сынов)",
    shortLabel: "Тзинч",
    icon: "fa-eye",
    swatch: "#4fb8ff"
  },
  {
    key: "slaanesh",
    group: "chaos",
    label: "III · Слаанеш (Дети Императора)",
    shortLabel: "Слаанеш",
    icon: "fa-crown",
    swatch: "#e656ae"
  },
  {
    key: "darkangels",
    group: "legions",
    label: "I · Тёмные Ангелы",
    shortLabel: "Тёмные Ангелы",
    icon: "fa-khanda",
    swatch: "#2e8b57"
  },
  {
    key: "ironwarriors",
    group: "legions",
    label: "IV · Железные Воины",
    shortLabel: "Железные Воины",
    icon: "fa-hammer",
    swatch: "#d9a62e"
  },
  {
    key: "whitescars",
    group: "legions",
    label: "V · Белые Шрамы",
    shortLabel: "Белые Шрамы",
    icon: "fa-bolt",
    swatch: "#e8e4da"
  },
  {
    key: "spacewolves",
    group: "legions",
    label: "VI · Космические Волки",
    shortLabel: "Космоволки",
    icon: "fa-paw",
    swatch: "#7fb4d8"
  },
  {
    key: "imperialfists",
    group: "legions",
    label: "VII · Имперские Кулаки",
    shortLabel: "Имп. Кулаки",
    icon: "fa-hand-fist",
    swatch: "#f2c230"
  },
  {
    key: "bloodangels",
    group: "legions",
    label: "IX · Кровавые Ангелы",
    shortLabel: "Кровавые Ангелы",
    icon: "fa-droplet",
    swatch: "#d92b3a"
  },
  {
    key: "ironhands",
    group: "legions",
    label: "X · Железные Руки",
    shortLabel: "Железные Руки",
    icon: "fa-gears",
    swatch: "#aebbc7"
  },
  {
    key: "ultramarines",
    group: "legions",
    label: "XIII · Ультрамарины",
    shortLabel: "Ультрамарины",
    icon: "fa-landmark",
    swatch: "#3b7be6"
  },
  {
    key: "wordbearers",
    group: "legions",
    label: "XVII · Несущие Слово",
    shortLabel: "Несущие Слово",
    icon: "fa-book-skull",
    swatch: "#a82433"
  },
  {
    key: "salamanders",
    group: "legions",
    label: "XVIII · Саламандры",
    shortLabel: "Саламандры",
    icon: "fa-fire",
    swatch: "#3db854"
  },
  {
    key: "ravenguard",
    group: "legions",
    label: "XIX · Гвардия Ворона",
    shortLabel: "Гвардия Ворона",
    icon: "fa-feather",
    swatch: "#a8b3be"
  },
  {
    key: "alphalegion",
    group: "legions",
    label: "XX · Альфа-Легион",
    shortLabel: "Альфа-Легион",
    icon: "fa-dragon",
    swatch: "#35bfb8"
  },
  {
    key: "aeldari",
    group: "faction",
    label: "Аэльдари",
    shortLabel: "Аэльдари",
    icon: "fa-gem",
    swatch: "#48dce0"
  },
  {
    key: "drukhari",
    group: "faction",
    label: "Друкхари",
    shortLabel: "Друкхари",
    icon: "fa-khanda",
    swatch: "#96ee26"
  },
  {
    key: "haemonculi",
    group: "faction",
    label: "Гемункулы · Ковен Плоти",
    shortLabel: "Гемункулы",
    icon: "fa-syringe",
    swatch: "#dc2a4d"
  },
  {
    key: "harlequin",
    group: "faction",
    label: "Арлекины · Маска Цегораха",
    shortLabel: "Арлекины",
    icon: "fa-masks-theater",
    swatch: "#f03878"
  },
  {
    key: "necron",
    group: "faction",
    label: "Некронтир · Гробничный Мир",
    shortLabel: "Некронтир",
    icon: "fa-ankh",
    swatch: "#2ce67a"
  },
  {
    key: "mechanicus",
    group: "faction",
    label: "Адептус Механикус",
    shortLabel: "Механикус",
    icon: "fa-gear",
    swatch: "#d94b3d"
  }
]);

export const ITEM_SKINS_MAP = Object.freeze(
  Object.fromEntries(ITEM_SKINS.map(s => [s.key, s]))
);

/** Нормализация названия Бога Хаоса (RU/EN) → ключ скина. */
export function normItemSkinGod(raw) {
  const v = String(raw || "").trim().toLowerCase();
  if (!v) return "";
  if (v === "khorne" || v.includes("кхорн") || v.includes("khorne")) return "khorne";
  if (v === "nurgle" || v.includes("нургл") || v.includes("nurgle")) return "nurgle";
  if (v === "tzeentch" || v.includes("тзинч") || v.includes("tzeentch")) return "tzeentch";
  if (v === "slaanesh" || v.includes("слаанеш") || v.includes("slaanesh")) return "slaanesh";
  if (v === "undivided" || v.includes("неделим") || v.includes("undivided") || v === "chaos" || v === "хаос") return "undivided";
  return "";
}

/** Определение скина по пути папки компендиума/библиотеки (напр. «Книга Аэльдари · Азуриане»). */
export function resolveFolderHintSkin(folderHint) {
  return matchFactionText(folderHint);
}

/** Определение скина по текстовому тегу фракции / модели / происхождения. */
function matchFactionText(text) {
  const s = String(text || "").trim().toLowerCase();
  if (!s) return "";
  const god = normItemSkinGod(s);
  if (god && god !== "undivided") return god;
  if (/повелител[ьия]\s+ноч|нострам|night\s*lord|nostram/.test(s)) return "nightlords";
  if (/т[её]мн[а-яё]+\s+ангел|dark\s*angel|калибан|caliban|непрощ[её]нн|крыло\s+смерти|deathwing/.test(s)) return "darkangels";
  if (/железн[а-яё]+\s+воин|iron\s*warrior|медренгард|пертурабо|perturabo/.test(s)) return "ironwarriors";
  if (/бел[а-яё]+\s+шрам|white\s*scar|чогорис|chogoris/.test(s)) return "whitescars";
  if (/космическ[а-яё]+\s+волк|космоволк|space\s*wolv|фенрис|fenris|vlka\s*fenryka/.test(s)) return "spacewolves";
  if (/имперск[а-яё]+\s+кулак|imperial\s*fist|ч[её]рн[а-яё]+\s+храмовник|black\s*templar/.test(s)) return "imperialfists";
  if (/кровав[а-яё]+\s+ангел|blood\s*angel|баал|baal|сангвини|sanguin/.test(s)) return "bloodangels";
  if (/железн[а-яё]+\s+рук|iron\s*hand|медуз[аеуы]|medusa|феррус|ferrus/.test(s)) return "ironhands";
  if (/ультрамарин|ultramarin|макрагг|macragge|гиллиман|guilliman/.test(s)) return "ultramarines";
  if (/несущ[а-яё]+\s+слов|word\s*bearer|колхид|colchis|лоргар|lorgar/.test(s)) return "wordbearers";
  if (/саламандр|salamander|ноктюрн|nocturne|вулкан|vulkan/.test(s)) return "salamanders";
  if (/гварди[яиюе]\s+ворон|raven\s*guard|деливеранс|deliverance|коракс|corax/.test(s)) return "ravenguard";
  if (/альфа[-\s]?легион|alpha\s*legion|альфари|alpharius|омегон|omegon/.test(s)) return "alphalegion";
  if (/гемункул|ковен\s+плоти|haemoncul|wrack|гротеск|талос|кронос/.test(s)) return "haemonculi";
  if (/арлекин|цегорах|солитер|теневидец|шут\s+смерти|трупп|harlequin|cegorach|solitaire|shadowseer|death\s*jester|troupe|masque/.test(s)) return "harlequin";
  if (/некрон|каноптек|криптек|гробнич|династи|триарх|гаусс|necron|canoptek|cryptek|triarch|gauss/.test(s)) return "necron";
  if (/друкхар|коммор|кабал|сслит|drukhari|commorragh|kabal|sslyth|dark\s*eldar/.test(s)) return "drukhari";
  if (/аэльдар|эльдар|азуриан|иннари|экзодит|aeldari|eldar|asuryan|ynnari|exodite|craftworld/.test(s)) return "aeldari";
  if (/механикус|адмех|скитар|техножр|марс|mechanicus|admech|skitarii|forge\s*world/.test(s)) return "mechanicus";
  if (/гварди[яи]\s+смерт|death\s*guard|чумн|plague/.test(s)) return "nurgle";
  if (/тысяч[аи]\s+сынов|thousand\s*sons|тзинчит/.test(s)) return "tzeentch";
  if (/дет[ией]\s+император|emperor'?s\s*children|слаанешит/.test(s)) return "slaanesh";
  if (/пожирател[ией]\s+миров|world\s*eaters|кхорнит|берсерк/.test(s)) return "khorne";
  if (/хаос|ерет|демон|ч[её]рн[а-яё]+\s+легион|chaos|heretic|daemon|demon|black\s*legion/.test(s)) return "undivided";
  if (/ренегат|отступник|корсар|пират|вольный\s+клинок|renegade|corsair|pirate|outcast|freeblade/.test(s)) return "renegade";
  if (/импери|астартес|гварди|инквизиц|сороритас|кустод|imperi|astartes|inquisit|sororitas|custodes|astra\s*militarum/.test(s)) return "loyalist";
  return "";
}

function actorItemsArray(actor) {
  if (!actor?.items) return [];
  return Array.isArray(actor.items) ? actor.items : [...actor.items];
}

function isNightLordCharacter(actor) {
  if (actor?.type !== "character") return false;
  const gs = actor.system?.geneSeed || {};
  if (gs.legion === "VIII" || (gs.cultureLegion || gs.legion) === "VIII") return true;
  if (actorItemsArray(actor).some(i => i?.type === "trait" && /Отмеченн(ый|ая) Ночью/i.test(String(i.name || "")))) {
    return true;
  }
  return hasElite(actor, /некрокузнец/i);
}

function isNightLordShip(ship) {
  if (ship?.type !== "ship") return false;
  const nlFlag = ship.getFlag?.(ITEM_SKIN_SCOPE, "nlVoid") ?? ship.flags?.[ITEM_SKIN_SCOPE]?.nlVoid;
  if (Number(nlFlag?.terror) > 0) return true;
  return actorItemsArray(ship).some(i => i?.type === "component" && NL_SHIP_NODES.has(String(i.name || "")));
}

/** Авто-определение скина предмета по актору-владельцу. */
export function resolveActorItemSkin(actor) {
  if (!actor) return "";
  const sys = actor.system || {};

  switch (actor.type) {
    case "daemon":
    case "demonPrince":
      return normItemSkinGod(sys.allegiance || sys.patronGod) || "undivided";

    case "character": {
      const race      = String(sys.race || "").trim();
      const alignment = String(sys.alignment || "loyalist").trim().toLowerCase();
      const patron    = normItemSkinGod(sys.patronGod);

      // Друкхари, Ковен Плоти (Гемункулы) и Сслиты (Комморра).
      if (race === "drukhari" || race === "sslyth") {
        if (race === "drukhari" && (
          String(sys.subrace || "").toLowerCase() === "wrack"
          || /гемункул|ковен|haemoncul|wrack/i.test(`${sys.archetype || ""} ${sys.eliteArchetype || ""} ${sys.origin || ""}`)
        )) return "haemonculi";
        return "drukhari";
      }

      // Аэльдари (Азуриане, Иннари, Арлекины, Экзодиты; Полуэльдар-еретик получает скин Хаоса).
      if (AELDARI_SET.has(race)) {
        if (race === "harlequin") return "harlequin";
        if (race === "halfEldar" && alignment === "heretic") return patron || "undivided";
        return "aeldari";
      }

      // Еретик с явным Богом-Покровителем из Четвёрки.
      if (alignment === "heretic" && patron && patron !== "undivided") return patron;

      // Канонические 18 Легионов Астартес (культура легиона приоритетнее исходного геносемени).
      const gs = sys.geneSeed || {};
      const legionCode = String(gs.cultureLegion || gs.legion || "").trim().toUpperCase();
      if (legionCode && LEGION_ITEM_SKIN_MAP[legionCode]) return LEGION_ITEM_SKIN_MAP[legionCode];

      // Слуги Повелителей Ночи (Отмеченные Ночью, Некрокузнецы).
      if (isNightLordCharacter(actor)) return "nightlords";

      if (alignment === "heretic")  return "undivided";
      if (alignment === "renegade") return "renegade";
      return "loyalist";
    }

    case "ship": {
      if (isNightLordShip(actor)) return "nightlords";
      const hint = matchFactionText(`${sys.shipModel || ""} ${sys.origin || ""} ${sys.shipClass || ""}`);
      if (sys.crewIsChaos || Number(sys.defilement) > 0) {
        return (hint && [
          "khorne", "nurgle", "tzeentch", "slaanesh", "nightlords",
          "undivided", "ironwarriors", "wordbearers", "alphalegion"
        ].includes(hint))
          ? hint
          : "undivided";
      }
      return hint || "loyalist";
    }

    case "vehicle": {
      if (sys.daemonShell?.enabled) {
        return normItemSkinGod(sys.daemonShell.god) || "undivided";
      }
      const hint = matchFactionText(`${sys.faction || ""} ${sys.subfaction || ""} ${sys.origin || ""}`);
      return hint || "loyalist";
    }

    case "horde": {
      const hint = matchFactionText(`${sys.faction || ""} ${sys.speciesName || ""} ${sys.descriptor || ""}`);
      return hint || "loyalist";
    }

    case "starSystem":
      return "";

    default:
      return "";
  }
}

/**
 * Авто-определение фракционного/реликтового скина для уникального, демонического,
 * ксено- или узкофракционного оружия по 10 книгам системы.
 * @param {object} item
 * @param {{ owned?: boolean }} [opts]
 * @returns {string}
 */
export function resolveUniqueWeaponSkin(item, { owned = false } = {}) {
  if (!item || item.type !== "weapon") return "";
  const sys = item.system || {};

  // Активное Демоническое Оружие всегда несёт скин Бога, чей демон заключён в клинке/стволе.
  if (sys.demonWeapon?.enabled) {
    return normItemSkinGod(sys.demonWeapon.god) || "undivided";
  }

  const name = String(item.name || "").trim().toLowerCase();
  if (!name) return "";

  if (/нострамск[а-яё]*\s+пилоглеф|когт[а-яё]*\s+ночи|милосерди[ея].{0,10}прощени[ея]|mercy\s*(?:&|and)\s*forgiveness|когот[ья]\s+последней\s+ночи|эхо\s+[«"]?ш[её]пота\s+ночи|тесак\s+мясника|цепь\s+с\s+крюками|визг-?пистолет|болтер\s+[«"]?полночь|nostraman\s+chainglaive/i.test(name)) {
    return "nightlords";
  }
  if (/звуков[а-яё]*\s+(?:пистолет|бластер)|бластмастер|сирена\s+рока|какофони|плеть\s+мучени|sonic\s+blaster|blastmaster|doom\s+siren/i.test(name)) {
    return "slaanesh";
  }
  if (/чумн[а-яё]*\s+(?:нож|меч|топор)|жнец\s+людей|plague\s+(?:knife|sword)|manreaper/i.test(name)) {
    return "nurgle";
  }
  if (/адск[а-яё]*\s+клинок|hellblade/i.test(name)) {
    return "khorne";
  }
  if (/посох\s+(?:перемен|бедлама|хека)|кристальн[а-яё]*\s+кастер|эфиропроводящ|танцующ[а-яё]*\s+клинок\s+р'?сулеир/i.test(name)) {
    return "tzeentch";
  }
  if (/проклят[а-яё]*\s+крозиус|ч[её]рн[а-яё]*\s+булав|жертвенн[а-яё]*\s+атам|шип\s+ужаса|пушк[аи]\s+душ|эктоплазменн|каи-?пушк|адск[а-яё]*\s+копь[её]\s+каи|зуболом|accursed\s+crozius|black\s+mace|\bathame\b/i.test(name)) {
    return "undivided";
  }
  if (/бертен-?жар|тело\s+смерти|мыслефазов|рука-?ножниц|перчатк[аи]\s+плоти|ампутатор|оссефактор|сглаз-?винтовк|разжижител|деструктор|дезинтегратор|струн[аы]\s+души|кровав[а-яё]*\s+камен|айэкс\s+коммораг|обсидианов[а-яё]*\s+сфер|бластер\s+помех|клинок\s+(?:джинна|обдиратель|шаимеш)|ядовит[а-яё]*\s+клинок|костолом|теплов[а-яё]*\s+копь[её]|агонатор|агонайзер|huskblade|djinn\s+blade|ossefactor|liquifier|agoni[sz]er/i.test(name)) {
    return "drukhari";
  }
  if (/арлекин|поцелуй\s+арлекин|объяти[ея]\s+арлекин|роза\s+цегораха|меч-?сказитель|посох\s+туманов|шут[а]?\s+смерти|крещендо|ветрян[а-яё]*\s+глеф|смертопряд|смертоткач|монопряд|тенепряд|душесет|моносетев|мононитев|прядильщик|призменн|винтовк[аи]\s+теневого\s+фантома|лук\s+курноуса|рука\s+курноуса|психокостян|копь[её]\s+рыцаря\s+экзодита|поющ[а-яё]*\s+(?:меч|двуручн|копь)|ведьмин\s+посох|огненн[а-яё]*\s+пик|гнев\s+(?:дракон|кхейн)|око\s+ак-?аэлрон|кузниц[аы]\s+ваул|осколок\s+анарис|зловещ[а-яё]*\s+меч|кусающ[а-яё]*\s+клинок|пилосабл|зуб\s+дракона|драконий\s+топор|трискелион|зеркальн[а-яё]*\s+меч|сабл[яи]\s+парагон|зв[её]здн[а-яё]*\s+(?:глеф|меч|копь|болас)|мстящ[а-яё]*\s+меч|пауч[а-яё]*\s+укус|меч\s+гнева|каэла\s+менша|копь[её]\s+малан|раскаивающ[а-яё]*\s+душ|сияющ[а-яё]*\s+клинок|ракетниц[аы]\s+бури|череп\s+храма|новапушк|песн[ья]\s+иннеад|дыхани[ея]\s+иннеад|ульд?аноретх|рок\s+сорбак|коготь\s+ястреб|солнечн[а-яё]*\s+(?:пистолет|винтовк)|вибро\s+(?:пистолет|винтовк|пушк)|скользящ[а-яё]*\s+меч|змеин[а-яё]*\s+клык|ослепляющ[а-яё]*\s+щит|паутин[аы]\s+черепов|kurnous|harlequin|diresword|firepike|singing\s+spear|deathspinner/i.test(name)) {
    return "aeldari";
  }
  if (/волькит|нео-?волькит|гравган|грав[-\s]*(?:пистолет|пушк|усилитель)|гравитонн|гальваническ|радиев[а-яё]*\s+(?:пистолет|серпента|карабин|джезайл)|дугов[а-яё]*\s+(?:пистолет|винтовк|пик)|комби-?дуговик|молниев[а-яё]*\s+ружь|фосфорн[а-яё]*\s+(?:пистолет|бласт|серпента)|фотонн[а-яё]*\s+(?:перчатк|движитель)|т[её]мнопламенн|трансуранов|гамма\s+пистолет|нанитн[а-яё]*\s+репликатор|искореняющ[а-яё]*\s+излучател|торсионн[а-яё]*\s+пушк|трансзвуков|аккордкогот|магнарельсов|конверсионн[а-яё]*\s+излучател|облучающ[а-яё]*\s+оруди|лучев[а-яё]*\s+очистител|флешетн|мехадендрит|механодендрит|мехатендрил|дендрит\s+лезви|серво[-\s]*(?:рук|когот|клешн)|харонитов|фуцелинов|плазменн[а-яё]*\s+резак|volkite|galvanic|radium|transuranic|transonic|phosphor|conversion\s+beamer/i.test(name)) {
    return "mechanicus";
  }
  if (/морозн[а-яё]*\s+осколок|хельморозн|helfrost/i.test(name)) {
    return "spacewolves";
  }
  if (/ч[её]рн[а-яё]*\s+меч|black\s+sword/i.test(name)) {
    return "imperialfists";
  }
  if (!owned && /копь[её]\s+стража|клинок\s+часового|топор\s+кастеляна|мизерикорди|щит\s+претория|баллистус|клинок\s+палача|вратинск|немезис|псипушк|псиглуш|эмпирийн[а-яё]*\s+копь|экзитус|вененум|пистолет\s+палача|караул[а]?\s+смерти|симулякрум\s+империалис|щит\s+громилы|президиум\s+протектива|крозиус\s+арканум|misericordia|nemesis|psycannon|psylencer|exitus|simulacrum/i.test(name)) {
    return "loyalist";
  }
  return "";
}

/** Авто-определение скина предмета: сначала по демону/уникальной реликвии и владельцу, иначе по типу предмета. */
export function resolveAutoItemSkin(item) {
  if (!item) return "";
  const sys = item.system || {};
  const owner = item.parent || item.actor || null;

  // Уникальное/демоническое/фракционно-закреплённое оружие сохраняет свой истинный облик (если ГМ не сменил вручную).
  if (item.type === "weapon") {
    const uniqueSkin = resolveUniqueWeaponSkin(item, { owned: Boolean(owner) });
    if (uniqueSkin) return uniqueSkin;
  }

  if (owner) return resolveActorItemSkin(owner);

  const god = normItemSkinGod(sys.god);
  if (god) return god;
  if (sys.heretical) return "undivided";

  const wt = String(sys.weaponType || "").trim().toLowerCase();
  if (wt === "splinter" || wt === "darklight") return "drukhari";
  if (wt === "shuriken" || wt === "wraithbone" || wt === "prisma" || wt === "monofilament" || wt === "fusion") return "aeldari";
  if (item.type === "techPower") return "mechanicus";

  if (item.type === "armor" || item.type === "forcefield") {
    const aType = String(sys.armorType || "").trim().toLowerCase();
    if (aType === "drukhari") return "drukhari";
    if (aType === "aspect") return "aeldari";
    const nmHint = matchFactionText(`${item.name || ""} ${sys.source || ""}`);
    if (nmHint && nmHint !== "loyalist") return nmHint;
  }

  return "";
}

function readItemSkinFlag(item) {
  if (!item) return "";
  if (typeof item.getFlag === "function") {
    const val = item.getFlag(ITEM_SKIN_SCOPE, ITEM_SKIN_FLAG);
    if (val != null) return String(val).trim();
  }
  const raw = item.flags?.[ITEM_SKIN_SCOPE]?.[ITEM_SKIN_FLAG];
  return raw != null ? String(raw).trim() : "";
}

/** Итоговый скин предмета с учётом ручного переопределения ГМа и авто-режима. */
export function resolveItemSkin(item) {
  const rawOverride = readItemSkinFlag(item);
  const autoKey     = resolveAutoItemSkin(item);
  const autoMeta    = ITEM_SKINS_MAP[autoKey] || null;

  let key, source, override, isCustom;

  if (rawOverride === ITEM_SKIN_SYSTEM) {
    key = "";
    source = "system";
    override = ITEM_SKIN_SYSTEM;
    isCustom = true;
  } else if (rawOverride && ITEM_SKINS_MAP[rawOverride]) {
    key = rawOverride;
    source = "gm";
    override = rawOverride;
    isCustom = true;
  } else {
    key = autoKey;
    source = autoKey ? "auto" : "system";
    override = ITEM_SKIN_AUTO;
    isCustom = false;
  }

  const meta = ITEM_SKINS_MAP[key] || null;
  const ownerName = item?.parent?.name || item?.actor?.name || "";
  let badgeHint = "Облик предмета следует теме интерфейса";
  if (source === "gm" && meta) {
    badgeHint = `Скин предмета «${meta.label}» задан вручную ГМом`;
  } else if (source === "system" && isCustom) {
    badgeHint = "ГМ отключил персональный скин — используется тема интерфейса";
  } else if (source === "auto" && meta) {
    badgeHint = ownerName
      ? `Скин «${meta.label}» — автоматически по мировоззрению владельца (${ownerName})`
      : `Скин «${meta.label}» — автоматически по происхождению предмета`;
  }

  return {
    key,
    meta,
    label:         meta?.label || "Системная тема",
    shortLabel:    meta?.shortLabel || "Система",
    icon:          meta?.icon || "fa-palette",
    swatch:        meta?.swatch || "",
    source,
    override,
    isCustom,
    autoKey,
    autoLabel:     autoMeta?.shortLabel || "тема интерфейса",
    autoFullLabel: autoMeta?.label || "Тема интерфейса",
    badgeHint
  };
}

/** Сгруппированные опции <select> для переключателя скина ГМа в шаблоне HBS. */
export function buildItemSkinGroups(override = ITEM_SKIN_AUTO) {
  return ITEM_SKIN_GROUPS.map(g => ({
    id: g.id,
    label: g.label,
    options: ITEM_SKINS
      .filter(s => s.group === g.id)
      .map(s => ({
        key: s.key,
        label: s.label,
        selected: override === s.key
      }))
  }));
}

/** Проверяет, затрагивает ли патч updateActor авто-скины предметов этого актора. */
export function actorChangesAffectItemSkin(changes) {
  if (!changes || typeof changes !== "object") return false;
  const sys = changes.system;
  if (sys && typeof sys === "object") {
    const watched = [
      "alignment", "patronGod", "allegiance", "race", "subrace",
      "geneSeed", "eliteArchetype", "elites",
      "faction", "subfaction", "origin", "daemonShell",
      "crewIsChaos", "defilement", "shipModel", "shipClass",
      "speciesName", "descriptor"
    ];
    for (const k of watched) {
      if (k in sys) return true;
    }
  }
  const nlFlag = changes.flags?.[ITEM_SKIN_SCOPE]?.nlVoid;
  if (nlFlag !== undefined) return true;
  return false;
}
