// module/constants/combat-traits-mechanics.mjs
// ═════════════════════════════════════════════════════════════════════════════
//  Чистый L1-резолвер Боевых Черт ядра (10) и Фракционных Черт (17):
//  Нургл (5), Тираниды (7), Культ Генокрадов и Демоны (5).
//
//  Архитектурный слой L1 (module/constants/*): без импортов из combat/,
//  automation/, sheets/, apps/, helpers/.
// ═════════════════════════════════════════════════════════════════════════════

const NS = "warhammer-dbc";

const CHAR_FORMULA_MAP = Object.freeze({
  ws: "ws", бб: "ws",
  bs: "bs", нс: "bs",
  s: "s", str: "s", с: "s",
  t: "t", tou: "t", ст: "t",
  a: "ag", ag: "ag", agi: "ag", а: "ag", л: "ag",
  i: "int", int: "int", и: "int",
  p: "per", per: "per", п: "per", в: "per",
  w: "wp", wp: "wp", воля: "wp",
  f: "fel", fel: "fel", ф: "fel",
  inf: "inf", инф: "inf"
});

// Заводские типы оружия (не считаются естественным / безоружным оружием по одному имени).
const MANUFACTURED_WEAPON_TYPES = new Set([
  "power", "chain", "shock", "force", "bolt", "las", "plasma", "melta",
  "flame", "solid", "launcher", "shuriken", "splinter", "darklight",
  "grav", "volkite", "gauss", "tesla", "sonic", "grenade", "heavy"
]);

// ── Регулярные выражения распознавания черт (EN + RU без кириллических \b/\w) ─
const RE_INCORPOREAL = /^(?:Incorporeal|Бесплотн[а-яё]*|Нематериальн[а-яё]*)(?:\s*\([^)]*\))?(?:\s*\/\s*(?:Incorporeal|Бесплотн[а-яё]*|Нематериальн[а-яё]*)(?:\s*\([^)]*\))?)?$/i;
const RE_PHASE = /^(?:Phase|Фаза)(?:\s*\([^)]*\))?(?:\s*\/\s*(?:Phase|Фаза)(?:\s*\([^)]*\))?)?$/i;
const RE_AUTO_STABILIZED = /(?:^|\/\s*)(?:Auto[\s-–]?Stabili[sz]ed|Авто[\s-–]?Стабилиз[а-яё]*)(?![а-яёa-z])/i;
const RE_SWARM = /^(?:Swarm|Рой)(?:\s*\([^)]*\))?(?:\s*\/\s*(?:Рой|Swarm)(?:\s*\([^)]*\))?)?$/i;
const RE_BLUNTED = /(?:^|\/\s*)(?:Blunted|Притупл[ёе]нн[а-яё]*|Затупленн[а-яё]*)(?![а-яёa-z])/i;
const RE_DEADLY_NAT = /(?:^|\/\s*)(?:Deadly\s+Natural\s+Weapons?|Смертельн[а-яё]*\s+Естественн[а-яё]*\s+Оружи[а-яё]*|Смертоносн[а-яё]*\s+Естественн[а-яё]*\s+Оружи[а-яё]*)(?![а-яёa-z])/i;
const RE_TOXIC_TRAIT = /^(?:Toxic|Токсичн[а-яё]*)(?:\s*\([^)]*\))?(?:\s*\/\s*(?:Токсичн[а-яё]*|Toxic)(?:\s*\([^)]*\))?)?$/i;
const RE_WARP_WEAPON_TRAIT = /^(?:Warp[\s-–]?Weapon|Варп[\s-–]?Оружи[а-яё]*)(?:\s*\([^)]*\))?(?:\s*\/\s*(?:Варп[\s-–]?Оружи[а-яё]*|Warp[\s-–]?Weapon)(?:\s*\([^)]*\))?)?$/i;
const RE_HOVERER = /(?:^|\/\s*)(?:Hoverer|Парящ[а-яё]*(?:\s+Диск)?|Парени[а-яё]*)(?![а-яёa-z])/i;
const RE_MULTIPLE_ARMS = /(?:^|\/\s*)(?:Multiple\s+Arms|Многорук[а-яё]*|Множественн[а-яё]*\s+Конечност[а-яё]*|Множеств[оа]\s+Рук|Дополнительн[а-яё]*\s+Рук[а-яё]*)(?![а-яёa-z])/i;
const RE_STURDY = /^(?:Sturdy|Устойчив(?:ый|ая|ое)?|Над[ёе]жн(?:ый|ая|ое)?)(?:\s*\([^)]*\))?(?:\s*\/\s*(?:Sturdy|Устойчив(?:ый|ая|ое)?|Над[ёе]жн(?:ый|ая|ое)?)(?:\s*\([^)]*\))?)?$/i;
const RE_FANATIC = /^(?:Fanatic|Фанатик)(?:\s*\([^)]*\))?(?:\s*\/\s*(?:Fanatic|Фанатик)(?:\s*\([^)]*\))?)?$/i;
const RE_DAEMONIC_PRESENCE = /Daemonic\s+Presence|Демоническ[а-яё]*\s+Присутстви[а-яё]*/i;

// Нургл (5)
const RE_DISGUSTINGLY_RESILIENT = /Disgustingly\s+Resilient|Отвратительн[а-яё]*\s+(?:Живуч[а-яё]*|Стойкост[а-яё]*)/i;
const RE_CLOUD_OF_FLIES = /Cloud\s+of\s+Flies|Облак[оа]\s+Мух(?![а-яёa-z])/i;
const RE_CONTAGION_AURA = /Contagion\s+Aura|Аур[аы]\s+Зараз[а-яё]*/i;
const RE_PLAGUE_CARRIER = /Plague\s+Carrier|(?:Пере)?Носител[ья]\s+Чум[ыа](?![а-яёa-z])/i;
const RE_POXWALKER_CURSE = /Poxwalker\s+Curse|Прокляти[ея]\s+Чумного\s+(?:Бродяг[иа]|Ходок[аи])/i;

// Тираниды (7)
const RE_SHADOW_IN_WARP = /Shadow\s+in\s+the\s+Warp|Тен[ьи]\s+в\s+Варпе(?![а-яёa-z])/i;
const RE_CHAMELEONIC_SKIN = /Chameleonic\s+Skin|Хамелеонов[а-яё]*\s+Кож[аи](?![а-яёa-z])/i;
const RE_LIVING_AMMO = /Living\s+Ammo(?:nition|unition)?|Жив[ыо][еи]\s+Боеприпас[ыа]?(?![а-яёa-z])/i;
const RE_ACID_BLOOD = /Acid\s+Blood|Кислотн[а-яё]*\s+Кров[ьи](?![а-яёa-z])/i;
const RE_SYNAPSE = /(?:^|\/\s*)(?:Synapse|Синапс(?:ис)?)(?![а-яёa-z])/i;
const RE_SPORE_CLOUD = /Spore\s+Cloud|Облак[оа]\s+Спор(?![а-яёa-z])/i;
const RE_INSTINCTIVE = /Instinctive\s+Behaviou?r|Инстинктивн[а-яё]*\s+Поведени[а-яё]*/i;

// Культ Генокрадов и Демоны (5)
const RE_CULT_AMBUSH = /Cult\s+Ambush|Засад[аы]\s+Культ[аы]?(?![а-яёa-z])/i;
const RE_UNQUESTIONING_LOYALTY = /Unquestioning\s+Loyalty|Беспрекословн[а-яё]*\s+Верност[ьи](?![а-яёa-z])/i;
const RE_BROOD_TELEPATHY = /Brood\s+Telepathy|Телепати[яи]\s+Выводк[аи]?(?![а-яёa-z])/i;
const RE_GENESTEALER_KISS = /Genestealer['’`]?s?\s+Kiss|Поцелу[йя]\s+Генокрад[аи]?(?![а-яёa-z])/i;
const RE_WARP_SPLIT = /Warp[\s-–]?Split|Варп[\s-–]?Расщеплени[а-яё]*|Раскол\s+Ужас[а-яё]*/i;

const RE_WILL_OF_CEGORACH = /Will\s+of\s+Cegorach|Вол[яи]\s+Цегораха/i;
const RE_NATURAL_NAME = /(?:^|[\s(/])(?:natural\s+weapons?|unarmed|claws?|talons?|bite|fangs?|tentacles?|maw|pincers?|hooves|hoof|horns?|stingers?|sting|tail|fists?|естественн[а-яё]*\s+оружи[а-яё]*|безоружн[а-яё]*|когт[а-яё]*|укус[а-яё]*|клык[а-яё]*|щупальц[а-яё]*|паст[ьи]|клешн[а-яё]*|копыт[а-яё]*|рог[аи]?|жал[оа]|хвост[а-яё]*|кулак[а-яё]*|зуб[ыо][а-яё]*)(?![а-яёa-z])/i;
const RE_MANUFACTURED_NAME = /силов[а-яё]*|цепн[а-яё]*|шоков[а-яё]*|психосил[а-яё]*|молни[а-яё]*|лазер[а-яё]*|плазм[а-яё]*|мельт[а-яё]*|(?<![а-яёa-z])(?:power|chain|shock|force|lightning|las|plasma|melta)(?![а-яёa-z])/i;

function _itemsArray(actor) {
  if (!actor?.items) return [];
  if (Array.isArray(actor.items)) return actor.items;
  if (Array.isArray(actor.items.contents)) return actor.items.contents;
  return [...actor.items];
}

function _getFlag(doc, scope, key) {
  if (!doc) return undefined;
  if (typeof doc.getFlag === "function") return doc.getFlag(scope, key);
  const parts = String(key || "").split(".");
  let cur = doc.flags?.[scope];
  for (const p of parts) {
    if (cur == null || typeof cur !== "object") return undefined;
    cur = cur[p];
  }
  return cur;
}

function _normSlug(item) {
  return String(item?.system?.slug || item?.system?.mechSlug || _getFlag(item, NS, "mechSlug") || "")
    .trim()
    .toLowerCase();
}

function _charBonus(actor, charKey, charsOverride = null) {
  const c = charsOverride?.[charKey] ?? actor?.system?.characteristics?.[charKey];
  if (!c) return 0;
  if (Number.isFinite(Number(c.bonus))) return Number(c.bonus);
  const total = Number(c.total ?? c.value ?? c.base) || 0;
  const sup = Number(c.supernatural) || 0;
  return Math.floor(total / 10) + sup;
}

/**
 * Разбирает числовой рейтинг или формулу вида `A.b`, `W.b`, `I.b×2`, `2*A.b` из трейта.
 */
function _parseRating(item, actor, { fallback = 0, allowZero = false, chars = null } = {}) {
  const rawSys = item?.system?.rating;
  const hasSys = rawSys !== undefined && rawSys !== null && rawSys !== "";
  const sysNum = hasSys ? Number(rawSys) : NaN;

  const nm = String(item?.name || "");
  const parenMatch = nm.match(/\(\s*([^)]+)\s*\)/);
  if (parenMatch) {
    const inside = parenMatch[1].trim();
    // Формула вида `A.b`, `A.b×2`, `2*I.b`
    const f1 = inside.match(/^([a-zа-яё]+)\.?b(?:\s*[×x*]\s*(\d+))?$/i);
    if (f1) {
      const ck = CHAR_FORMULA_MAP[f1[1].toLowerCase()];
      if (ck) {
        const mult = Number(f1[2]) || 1;
        return Math.max(0, _charBonus(actor, ck, chars) * mult);
      }
    }
    const f2 = inside.match(/^(\d+)\s*[×x*]\s*([a-zа-яё]+)\.?b$/i);
    if (f2) {
      const ck = CHAR_FORMULA_MAP[f2[2].toLowerCase()];
      if (ck) {
        const mult = Number(f2[1]) || 1;
        return Math.max(0, _charBonus(actor, ck, chars) * mult);
      }
    }
    const numMatch = inside.match(/^([+-]?\d+)/);
    if (numMatch) {
      const parsed = Math.trunc(Number(numMatch[1]));
      if (Number.isFinite(parsed)) {
        if (parsed !== 0 || allowZero) return Math.abs(parsed);
      }
    }
  }

  if (Number.isFinite(sysNum)) {
    const trunc = Math.trunc(sysNum);
    if (trunc !== 0 || (allowZero && hasSys)) return Math.abs(trunc);
  }
  return fallback;
}

/** Проверяет, задан ли рейтинг как явная прибавка `(+N)` в имени трейта. */
function _isDeltaParen(name) {
  return /\(\s*\+\d+\s*\)/.test(String(name || ""));
}

/** Разбирает парный рейтинг `(X/Y)` (для `Daemonic Presence (X/Y)`). */
function _parsePairRating(item, fallbackX = 10, fallbackY = 10) {
  const nm = String(item?.name || "");
  const m = nm.match(/\(\s*-?(\d+)\s*(?:\/\s*(\d+))?\s*\)/);
  if (m) {
    const x = Math.abs(Number(m[1]) || 0) || fallbackX;
    const y = m[2] !== undefined ? (Math.abs(Number(m[2]) || 0) || fallbackY) : (Math.abs(Number(item?.system?.rating2) || 0) || x);
    return { x, y };
  }
  const rx = Math.abs(Number(item?.system?.rating) || 0);
  const ry = Math.abs(Number(item?.system?.rating2) || 0);
  const x = rx || fallbackX;
  const y = ry || x || fallbackY;
  return { x, y };
}

/**
 * Определяет, является ли атака естественным или безоружным оружием
 * (для Deadly Natural Weapons, Toxic (X) и Warp Weapon черт).
 */
export function isNaturalOrUnarmedWeapon(weapon, { isMelee = true, unarmedAttack = false } = {}) {
  if (unarmedAttack) return true;
  if (!weapon) return false;
  const sys = weapon.system || {};
  if (sys.unarmed || sys.natural || sys.isNatural) return true;
  const cls = String(sys.weaponClass || "").toLowerCase();
  const wType = String(sys.weaponType || "").toLowerCase();
  if (cls === "unarmed" || cls === "natural" || wType === "unarmed" || wType === "natural") return true;
  if (!isMelee && cls && cls !== "melee") return false;
  if (MANUFACTURED_WEAPON_TYPES.has(wType)) return false;

  const nm = String(weapon.name || "");
  if (RE_MANUFACTURED_NAME.test(nm)) return false;
  if (RE_NATURAL_NAME.test(nm)) return true;

  const extra = `${sys.special || ""} ${sys.description || ""}`;
  return /естественн[а-яё]*\s+оружи|natural\s+weapons?/i.test(extra);
}

/**
 * Разрешает все 10 боевых черт ядра и 17 фракционных черт актора.
 * Возвращает плоскую детерминированную структуру флагов и числовых рейтингов.
 */
export function resolveCombatTraits(actor, { chars = null } = {}) {
  const out = {
    // ── Core Combat Traits (10) ──
    incorporeal: false,
    hasIncorporealTrait: false,
    hasPhase: false,
    phasedActive: false,
    autoStabilized: false,
    swarm: false,
    bluntedRating: 0,
    bluntedPsyPenalty: 0,
    naturalWeaponUpgrades: {
      deadly: false,
      hasToxic: false,
      toxicRating: 0,
      warpWeapon: false
    },
    hovererRating: 0,
    extraArms: 0,
    sturdy: false,
    fanatic: false,
    daemonicPresence: 0,
    daemonicPresenceRange: 0,
    daemonicPresenceWpMod: 0,

    // ── Nurgle Faction Traits (5) ──
    disgustinglyResilient: false,
    fatigueIgnoreLevels: 0,
    cloudOfFlies: false,
    contagionAura: false,
    contagionAuraRange: 0,
    plagueCarrier: false,
    poxwalkerCurse: false,

    // ── Tyranids Faction Traits (7) ──
    shadowInTheWarp: false,
    shadowInTheWarpRange: 0,
    shadowInTheWarpPsyMod: 0,
    shadowInTheWarpPhenMod: 0,
    chameleonicSkin: false,
    livingAmmo: false,
    acidBloodRating: 0,
    synapse: false,
    synapseRange: 0,
    sporeCloud: false,
    sporeCloudRange: 0,
    instinctiveBehaviour: false,

    // ── Genestealer Cults & Daemons Faction Traits (5) ──
    cultAmbush: false,
    cultAmbushInitBonus: 0,
    unquestioningLoyalty: false,
    broodTelepathy: false,
    genestealerKiss: false,
    warpSplit: false,

    // ── Производные сводки ──
    immuneFearPinningMorale: false,
    auraNotes: []
  };

  if (!actor) return out;

  const sys = actor.system || {};
  const phasedFlag = Boolean(_getFlag(actor, NS, "phasedIncorporeal") || sys.phasedIncorporeal);
  const armorPhaseActive = Boolean(sys.armorPhaseActive);
  let phaseItemActive = false;

  let baseExtraArms = 0;
  let deltaExtraArms = 0;

  for (const item of _itemsArray(actor)) {
    if (!item || item.type !== "trait" || item.system?.disabled) continue;
    const nm = String(item.name || "").trim();
    const slug = _normSlug(item);
    const fx = item.system?.effects || {};

    // 1. Incorporeal / Phase
    if (slug === "incorporeal" || RE_INCORPOREAL.test(nm)) {
      out.hasIncorporealTrait = true;
    }
    if (slug === "phase" || RE_PHASE.test(nm)) {
      out.hasPhase = true;
      if (item.system?.active === true) phaseItemActive = true;
    }

    // 2. Auto-Stabilized
    if (slug === "auto-stabilized" || RE_AUTO_STABILIZED.test(nm)) {
      out.autoStabilized = true;
    }

    // 3. Swarm
    if (slug === "swarm" || RE_SWARM.test(nm)) {
      out.swarm = true;
    }

    // 4. Blunted (X)
    if (slug === "blunted" || RE_BLUNTED.test(nm)) {
      const r = _parseRating(item, actor, { fallback: 1, chars });
      out.bluntedRating = Math.max(out.bluntedRating, Math.max(1, r));
    }

    // 5. Deadly Natural Weapons / Toxic (X) / Warp Weapon
    if (slug === "deadly-natural-weapons" || RE_DEADLY_NAT.test(nm)) {
      out.naturalWeaponUpgrades.deadly = true;
    }
    if (slug === "toxic" || RE_TOXIC_TRAIT.test(nm)) {
      const explicitZero = /\(\s*0\s*\)/.test(nm)
        || (item.system?.rating === 0 && !/\(\s*\d+/.test(nm) && item.system?.hasRating === true && /\(0\)/.test(nm));
      const r = _parseRating(item, actor, { fallback: explicitZero ? 0 : 1, allowZero: explicitZero, chars });
      out.naturalWeaponUpgrades.hasToxic = true;
      out.naturalWeaponUpgrades.toxicRating = Math.max(out.naturalWeaponUpgrades.toxicRating, r);
    }
    if (slug === "warp-weapon" || RE_WARP_WEAPON_TRAIT.test(nm)) {
      out.naturalWeaponUpgrades.warpWeapon = true;
    }

    // 6. Hoverer (X)
    if (slug === "hoverer" || RE_HOVERER.test(nm)) {
      const fxHover = Number(fx.hoverer) || 0;
      const r = fxHover > 0 ? fxHover : _parseRating(item, actor, { fallback: 1, chars });
      out.hovererRating = Math.max(out.hovererRating, r);
    }

    // 7. Multiple Arms (X)
    if (slug === "multiple-arms" || RE_MULTIPLE_ARMS.test(nm)) {
      const r = _parseRating(item, actor, { fallback: 2, chars });
      if (r > 0) {
        if (_isDeltaParen(nm)) deltaExtraArms += r;
        else baseExtraArms = Math.max(baseExtraArms, r);
      }
    }

    // 8. Sturdy
    if (slug === "sturdy" || RE_STURDY.test(nm)) {
      out.sturdy = true;
    }

    // 9. Fanatic
    if (slug === "fanatic" || RE_FANATIC.test(nm)) {
      out.fanatic = true;
    }

    // 10. Daemonic Presence (X/Y)
    if (slug === "daemonic-presence" || RE_DAEMONIC_PRESENCE.test(nm)) {
      const { x, y } = _parsePairRating(item, 10, 10);
      if (x >= out.daemonicPresence) {
        out.daemonicPresence = x;
        out.daemonicPresenceRange = Math.max(out.daemonicPresenceRange, y);
      } else {
        out.daemonicPresenceRange = Math.max(out.daemonicPresenceRange, y);
      }
    }

    // ── Nurgle (5) ──
    if (slug === "disgustingly-resilient" || RE_DISGUSTINGLY_RESILIENT.test(nm)) {
      out.disgustinglyResilient = true;
    }
    if (slug === "cloud-of-flies" || RE_CLOUD_OF_FLIES.test(nm)) {
      out.cloudOfFlies = true;
    }
    if (slug === "contagion-aura" || RE_CONTAGION_AURA.test(nm)) {
      out.contagionAura = true;
      const r = _parseRating(item, actor, { fallback: 3, chars });
      out.contagionAuraRange = Math.max(out.contagionAuraRange, r);
    }
    if (slug === "plague-carrier" || RE_PLAGUE_CARRIER.test(nm)) {
      out.plagueCarrier = true;
    }
    if (slug === "poxwalker-curse" || RE_POXWALKER_CURSE.test(nm)) {
      out.poxwalkerCurse = true;
    }

    // ── Tyranids (7) ──
    if (slug === "shadow-in-the-warp" || RE_SHADOW_IN_WARP.test(nm)) {
      out.shadowInTheWarp = true;
      const r = _parseRating(item, actor, { fallback: 30, chars });
      out.shadowInTheWarpRange = Math.max(out.shadowInTheWarpRange, r);
    }
    if (slug === "chameleonic-skin" || RE_CHAMELEONIC_SKIN.test(nm)) {
      out.chameleonicSkin = true;
    }
    if (slug === "living-ammunition" || slug === "living-ammo" || RE_LIVING_AMMO.test(nm)) {
      out.livingAmmo = true;
    }
    if (slug === "acid-blood" || RE_ACID_BLOOD.test(nm)) {
      const r = _parseRating(item, actor, { fallback: 2, chars });
      out.acidBloodRating = Math.max(out.acidBloodRating, Math.max(1, r));
    }
    if (slug === "synapse" || RE_SYNAPSE.test(nm)) {
      out.synapse = true;
      const r = _parseRating(item, actor, { fallback: 20, chars });
      out.synapseRange = Math.max(out.synapseRange, r);
    }
    if (slug === "spore-cloud" || RE_SPORE_CLOUD.test(nm)) {
      out.sporeCloud = true;
      const r = _parseRating(item, actor, { fallback: 10, chars });
      out.sporeCloudRange = Math.max(out.sporeCloudRange, r);
    }
    if (slug === "instinctive-behaviour" || slug === "instinctive-behavior" || RE_INSTINCTIVE.test(nm)) {
      out.instinctiveBehaviour = true;
    }

    // ── Genestealer Cults & Daemons (5) ──
    if (slug === "cult-ambush" || RE_CULT_AMBUSH.test(nm)) {
      out.cultAmbush = true;
    }
    if (slug === "unquestioning-loyalty" || RE_UNQUESTIONING_LOYALTY.test(nm)) {
      out.unquestioningLoyalty = true;
    }
    if (slug === "brood-telepathy" || RE_BROOD_TELEPATHY.test(nm)) {
      out.broodTelepathy = true;
    }
    if (slug === "genestealers-kiss" || slug === "genestealer-kiss" || RE_GENESTEALER_KISS.test(nm)) {
      out.genestealerKiss = true;
    }
    if (slug === "warp-split" || RE_WARP_SPLIT.test(nm)) {
      out.warpSplit = true;
    }
  }

  // Согласование производных полей
  if (armorPhaseActive) out.hasPhase = true;
  out.phasedActive = phasedFlag || armorPhaseActive || phaseItemActive;
  out.incorporeal = out.hasIncorporealTrait || out.phasedActive;
  out.extraArms = baseExtraArms + deltaExtraArms;
  out.bluntedPsyPenalty = out.bluntedRating > 0 ? -10 * out.bluntedRating : 0;
  out.daemonicPresenceWpMod = out.daemonicPresence > 0 ? -out.daemonicPresence : 0;
  out.fatigueIgnoreLevels = out.disgustinglyResilient ? 2 : 0;
  out.shadowInTheWarpPsyMod = out.shadowInTheWarp ? -20 : 0;
  out.shadowInTheWarpPhenMod = out.shadowInTheWarp ? 20 : 0;
  out.cultAmbushInitBonus = out.cultAmbush ? 2 : 0;
  out.immuneFearPinningMorale = out.synapse;

  // Краткие памятки по активным аурам / пассивным боевым чертам
  if (out.daemonicPresence > 0) {
    out.auraNotes.push(`Демоническое Присутствие (${out.daemonicPresence}/${out.daemonicPresenceRange} м): врагам −${out.daemonicPresence} к тестам W`);
  }
  if (out.contagionAura) {
    out.auraNotes.push(`Аура Заразы (${out.contagionAuraRange} м): живые смертные в начале хода — тест T+0 или +1 Усталость и заражение чумой`);
  }
  if (out.shadowInTheWarp) {
    out.auraNotes.push(`Тень в Варпе (${out.shadowInTheWarpRange} м): вражеским псайкерам −20 к манифестации и +20 к Феноменам`);
  }
  if (out.synapse) {
    out.auraNotes.push(`Синапс (${out.synapseRange} м): иммунитет к Страху, Подавлению, Морали и Инстинктивному Поведению`);
  }
  if (out.sporeCloud) {
    out.auraNotes.push(`Облако Спор (${out.sporeCloudRange} м): −10 к стрельбе по/сквозь облако; Toxic туман`);
  }
  if (out.cloudOfFlies) {
    out.auraNotes.push("Облако Мух: −10 стрельбе ≤10 м / −20 стрельбе >10 м");
  }
  if (out.chameleonicSkin) {
    out.auraNotes.push("Хамелеоновая Кожа: +30 Скрытность; −20 стрельбе с >15 м");
  }
  if (out.fanatic) {
    out.auraNotes.push("Фанатик: Реакция перехватить попадание по соседнему союзнику");
  }
  if (out.unquestioningLoyalty) {
    out.auraNotes.push("Беспрекословная Верность (2 м): Реакция принять попадание вместо лидера Культа");
  }
  if (out.plagueCarrier) {
    out.auraNotes.push("Носитель Чумы: непоглощённая рана → тест T−10 против болезни Нургла");
  }
  if (out.poxwalkerCurse) {
    out.auraNotes.push("Проклятие Чумного Ходока: убитый смертный через 1d5 р. восстаёт Чумным Бродягой");
  }
  if (out.acidBloodRating > 0) {
    out.auraNotes.push(`Кислотная Кровь (${out.acidBloodRating}): непоглощённый удар в ближнем бою → 1d10+${out.acidBloodRating} E (Pen ${out.acidBloodRating}, Corrosive)`);
  }
  if (out.broodTelepathy) {
    out.auraNotes.push("Телепатия Выводка (100 м): беззвучная связь и иммунитет к Страху рядом с лидерами");
  }
  if (out.genestealerKiss) {
    out.auraNotes.push("Поцелуй Генокрада: при захвате/крит. укусе — тест T−20 или заражение Выводком");
  }
  if (out.warpSplit) {
    out.auraNotes.push("Варп-Расщепление: при гибели распадается на 2 меньших Ужасов");
  }
  if (out.instinctiveBehaviour && !out.synapse) {
    out.auraNotes.push("Инстинктивное Поведение: вне Синапса — тест W+0 в начале хода");
  }

  return out;
}

/**
 * Модификаторы теста навыка/характеристики от боевых и фракционных черт
 * в точном формате `talentTestMods`:
 *   [{ key, talent, label, mod, adv, dis, deg, degX2, auto, group, note }]
 */
export function combatTraitTestMods(actor, { skillKey = "", charKey = "", spec = "" } = {}) {
  const out = [];
  if (!actor) return out;
  const ct = resolveCombatTraits(actor);
  const sk = String(skillKey || "");
  const ck = String(charKey || "").toLowerCase();

  // Incorporeal / активная Фаза: +30 к Скрытности (Stealth)
  if (ct.incorporeal && sk === "stealth") {
    out.push({
      key: "ct#incorporeal#stealth",
      talent: "Бесплотный (Incorporeal)",
      label: "Бесплотный (Incorporeal): нематериальная скрытность",
      mod: 30,
      adv: false,
      dis: false,
      deg: 0,
      degX2: false,
      auto: true,
      group: "",
      note: "Нематериальность даёт +30 к Скрытности"
    });
  }

  // Chameleonic Skin: +30 к Скрытности (Stealth)
  if (ct.chameleonicSkin && sk === "stealth") {
    out.push({
      key: "ct#chameleonic-skin#stealth",
      talent: "Хамелеоновая Кожа",
      label: "Хамелеоновая Кожа (Chameleonic Skin): адаптивный камуфляж",
      mod: 30,
      adv: false,
      dis: false,
      deg: 0,
      degX2: false,
      auto: true,
      group: "",
      note: "+30 к Скрытности; также −20 стрелковым атакам с >15 м"
    });
  }

  // Cult Ambush: +20 к Скрытности (перед боем)
  if (ct.cultAmbush && sk === "stealth") {
    out.push({
      key: "ct#cult-ambush#stealth",
      talent: "Засада Культа",
      label: "Засада Культа (Cult Ambush): скрытное развёртывание перед боем",
      mod: 20,
      adv: false,
      dis: false,
      deg: 0,
      degX2: false,
      auto: false,
      group: "",
      note: "+20 к Скрытности перед боем; +2 к Инициативе в 1-м раунде"
    });
  }

  // Sturdy: +20 vs Grapple & Stun, +30 vs Knockdown
  if (ct.sturdy) {
    const isAthletics = sk === "athletics";
    const isCharOnly = !sk;
    if (isAthletics || (isCharOnly && (ck === "s" || ck === "ag"))) {
      out.push({
        key: "ct#sturdy#grapple",
        talent: "Устойчивый (Sturdy)",
        label: "Устойчивый (Sturdy): сопротивление Захвату / Борьбе",
        mod: 20,
        adv: false,
        dis: false,
        deg: 0,
        degX2: false,
        auto: false,
        group: "",
        note: "+20 на сопротивление Захвату и Борьбе"
      });
    }
    if (isCharOnly && ck === "t") {
      out.push({
        key: "ct#sturdy#stun",
        talent: "Устойчивый (Sturdy)",
        label: "Устойчивый (Sturdy): сопротивление Оглушению",
        mod: 20,
        adv: false,
        dis: false,
        deg: 0,
        degX2: false,
        auto: false,
        group: "",
        note: "+20 на сопротивление Оглушению"
      });
    }
    if (isAthletics || (isCharOnly && (ck === "s" || ck === "t" || ck === "ag"))) {
      out.push({
        key: "ct#sturdy#knockdown",
        talent: "Устойчивый (Sturdy)",
        label: "Устойчивый (Sturdy): сопротивление Сбиванию с ног / Отбрасыванию",
        mod: 30,
        adv: false,
        dis: false,
        deg: 0,
        degX2: false,
        auto: false,
        group: "",
        note: "+30 на сопротивление сбиванию с ног и отбрасыванию"
      });
    }
  }

  return out;
}

/**
 * Штрафы к стрелковым атакам по цели от защитных боевых/фракционных черт
 * (Cloud of Flies, Chameleonic Skin, Spore Cloud).
 */
export function combatTraitRangedTargetMods(targetActor, { distanceM = null } = {}) {
  const entries = [];
  if (!targetActor) return { totalMod: 0, entries };
  const ct = resolveCombatTraits(targetActor);
  const hasDist = distanceM !== null && distanceM !== undefined && Number.isFinite(Number(distanceM));
  const dist = hasDist ? Math.max(0, Number(distanceM)) : null;

  if (ct.cloudOfFlies) {
    if (hasDist) {
      const mod = dist > 10 ? -20 : -10;
      entries.push({
        key: "ct#cloud-of-flies",
        label: `Облако Мух (${dist > 10 ? ">10 м" : "≤10 м"})`,
        mod,
        auto: true,
        note: "Рой чумных мух мешает прицельной стрельбе"
      });
    } else {
      entries.push({
        key: "ct#cloud-of-flies#close",
        label: "Облако Мух (≤10 м)",
        mod: -10,
        auto: true,
        note: "−10 стрельбе на дистанции ≤10 м"
      });
      entries.push({
        key: "ct#cloud-of-flies#far",
        label: "Облако Мух (>10 м)",
        mod: -20,
        auto: false,
        note: "−20 стрельбе на дистанции >10 м (вместо −10)"
      });
    }
  }

  if (ct.chameleonicSkin) {
    if (!hasDist || dist > 15) {
      entries.push({
        key: "ct#chameleonic-skin",
        label: "Хамелеоновая Кожа (>15 м)",
        mod: -20,
        auto: hasDist,
        note: "Стрелковые атаки с дистанции >15 м получают −20"
      });
    }
  }

  if (ct.sporeCloud) {
    entries.push({
      key: "ct#spore-cloud",
      label: `Облако Спор (${ct.sporeCloudRange} м)`,
      mod: -10,
      auto: true,
      note: "−10 стрелковым атакам по цели в облаке или сквозь него"
    });
  }

  const totalMod = entries.reduce((sum, e) => sum + (e.auto ? e.mod : 0), 0);
  return { totalMod, entries };
}

/**
 * Суммарные помехи вражеским псайкерам от Blunted (X), Shadow in the Warp и Daemonic Presence.
 * Учитывает иммунитет Воли Цегораха (Will of Cegorach) к Тени в Варпе.
 */
export function combatTraitPsyDefenseMods({ targetActor = null, enemyActors = [], psykerActor = null } = {}) {
  let psyTestMod = 0;
  let phenomenaMod = 0;
  let wpMod = 0;
  const notes = [];

  const ignoresShadow = Boolean(
    psykerActor && (
      psykerActor.system?.race === "tyranid"
      || _itemsArray(psykerActor).some(i => i?.type === "trait" && (RE_SYNAPSE.test(String(i.name || "")) || RE_WILL_OF_CEGORACH.test(String(i.name || ""))))
    )
  );

  if (targetActor) {
    const tct = resolveCombatTraits(targetActor);
    if (tct.bluntedRating > 0) {
      psyTestMod += tct.bluntedPsyPenalty;
      notes.push(`Притуплённый (${tct.bluntedRating}): ${tct.bluntedPsyPenalty} к психотесту по цели`);
    }
  }

  const allSources = [targetActor, ...(Array.isArray(enemyActors) ? enemyActors : [])].filter(Boolean);
  let hasShadow = false;
  let maxPresence = 0;
  for (const src of allSources) {
    const sct = resolveCombatTraits(src);
    if (sct.shadowInTheWarp) hasShadow = true;
    if (sct.daemonicPresence > maxPresence) maxPresence = sct.daemonicPresence;
  }

  if (hasShadow && !ignoresShadow) {
    psyTestMod -= 20;
    phenomenaMod += 20;
    notes.push("Тень в Варпе: −20 к манифестации, +20 к броску Феноменов Варпа");
  }
  if (maxPresence > 0) {
    wpMod -= maxPresence;
    notes.push(`Демоническое Присутствие: −${maxPresence} к тестам W`);
  }

  return { psyTestMod, phenomenaMod, wpMod, notes };
}

/** Профиль ответного брызга Кислотной Крови (Acid Blood (X)) для кнопки в чате. */
export function acidBloodSplashSpec(actor) {
  const ct = resolveCombatTraits(actor);
  if (ct.acidBloodRating <= 0) return null;
  const r = ct.acidBloodRating;
  return {
    rating: r,
    formula: `1d10+${r}`,
    damageType: "energy",
    subtype: "Ac",
    penetration: r,
    props: ["corrosive"],
    label: `Кислотная Кровь (${r}): 1d10+${r} E (Pen ${r}, Corrosive)`
  };
}

/** Данные спавна при гибели существа с Warp Split / Варп-Расщеплением. */
export function warpSplitSpawnSpec(actor) {
  const ct = resolveCombatTraits(actor);
  if (!ct.warpSplit) return null;
  const nm = String(actor?.name || "");
  let targetName = "Меньший Ужас";
  if (/Розов[а-яё]*\s+Ужас|Pink\s+Horror/i.test(nm)) targetName = "Синий Ужас";
  else if (/Син[а-яё]*\s+Ужас|Blue\s+Horror/i.test(nm)) targetName = "Серный Ужас";
  return {
    count: 2,
    targetName,
    note: `Варп-Расщепление: при гибели порождает 2 × ${targetName}`
  };
}
