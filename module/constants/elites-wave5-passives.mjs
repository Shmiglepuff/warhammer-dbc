// module/constants/elites-wave5-passives.mjs
// ═════════════════════════════════════════════════════════════════════════════
//  Волна 5B — чистый L1-реестр автоматизации элитных архетипов и талантов:
//   • Аэльдари и Друкхари: Следопыт, Избранный Иши, Принц Кхейна, Архонт,
//     Ночной Демон, Избиратель Плоти, Скорбные Пасти, Длань Архонта
//   • Все 17 оставшихся талантов из aeldari-talents-ext.mjs (29/29 в TALENT_MECH)
//   • Хаос, Повелители Ночи, Культы Смерти и Зверолюди: Лорд-Дискордант,
//     Кузнец Крови, Герольд, Чернокнижник, Малагра, Крылатый Ужас,
//     Отряд Ужаса, Ассасин Культа Смерти, Шаман Зверолюдей
//
//  Строго L1 (module/constants/*): импортирует ТОЛЬКО из ./ внутри constants/.
//  Без кириллических границ слов в регулярных выражениях (используются lookaround).
//  Ноль коллизий ключей с TALENT_MECH / TALENT_MECH_AELDARI /
//  TALENT_MECH_CORE_EXT / TALENT_MECH_WAVE3 и ноль двойного счёта с
//  elite-mechanics / xenos-passives / chaos-passives / deathcult / nightlords.
// ═════════════════════════════════════════════════════════════════════════════

import { specialtyMatches } from "./skills.mjs";

const NS = "warhammer-dbc";

const SOCIAL_SKILLS = Object.freeze([
  "charm", "command", "commerce", "deceive", "inquiry", "interrogate", "intimidate", "scrutiny"
]);
const MENTAL_SKILLS = Object.freeze([
  "awareness", "commonLore", "forbiddenLore", "inquiry", "logic",
  "medicae", "navigation", "psyniscience", "scholasticLore", "scrutiny", "security", "techUse", "trade"
]);
const BASE_CHARS = Object.freeze(["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel"]);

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

function _halfUp(n) {
  return Math.ceil((Number(n) || 0) / 2);
}

function _thirdUp(n) {
  return Math.ceil((Number(n) || 0) / 3);
}

function _getFlag(actor, key) {
  if (!actor || !key) return undefined;
  if (typeof actor.getFlag === "function") return actor.getFlag(NS, key);
  return actor.flags?.[NS]?.[key];
}

function _w5Flags(actor) {
  const f = _getFlag(actor, "wave5Elite") || _getFlag(actor, "elitesWave5");
  return (f && typeof f === "object") ? f : {};
}

function _actorItems(actor) {
  const raw = actor?.items;
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  if (Array.isArray(raw.contents)) return raw.contents;
  if (typeof raw.values === "function") return [...raw.values()];
  return [...raw];
}

function _charTotal(actor, k) {
  const c = actor?.system?.characteristics?.[k];
  return Number(c?.total ?? c?.value ?? c?.base) || 0;
}

function _charBonus(actor, k) {
  const c = actor?.system?.characteristics?.[k];
  if (!c) return 0;
  if (Number.isFinite(Number(c.bonus))) return Number(c.bonus);
  return Math.floor((Number(c.total ?? c.value ?? c.base) || 0) / 10);
}

function _unnatural(actor, k) {
  const c = actor?.system?.characteristics?.[k];
  if (!c) return 0;
  if (Number.isFinite(Number(c.supernatural)) && Number(c.supernatural) > 0) {
    return Number(c.supernatural);
  }
  const base = Math.floor((Number(c.total ?? c.value ?? c.base) || 0) / 10);
  const b = Number(c.bonus) || base;
  return Math.max(0, b - base);
}

function _corBonus(actor) {
  const c = Number(actor?.system?.corruption?.value) || 0;
  const un = Number(actor?.system?.corruption?.unnatural) || 0;
  return Math.floor(c / 10) + un;
}

function _basePR(actor) {
  const psy = actor?.system?.psyker;
  const r = Number(psy?.rating ?? psy?.baseRating ?? 0);
  return Number.isFinite(r) && r > 0 ? Math.floor(r) : 0;
}

function _patronGod(actor) {
  const raw = _norm(
    actor?.system?.patronGod
    || actor?.system?.chaosGod
    || actor?.system?.patron
    || actor?.system?.god
    || ""
  );
  if (raw.includes("khorne") || raw.includes("кхорн")) return "khorne";
  if (raw.includes("nurgle") || raw.includes("нургл")) return "nurgle";
  if (raw.includes("slaanesh") || raw.includes("слаанеш")) return "slaanesh";
  if (raw.includes("tzeentch") || raw.includes("тзинч")) return "tzeentch";
  return "";
}

function _hasLightShroud(actor) {
  for (const it of _actorItems(actor)) {
    if (!it || it.type !== "armor" || !it.system?.equipped) continue;
    const s = it.system || {};
    const maxAp = Math.max(
      Number(s.head) || 0,
      Number(s.body) || 0,
      Number(s.leftArm) || 0,
      Number(s.rightArm) || 0,
      Number(s.leftLeg) || 0,
      Number(s.rightLeg) || 0
    );
    if (maxAp > 4) return false;
    const props = Array.isArray(s.properties) ? s.properties : [];
    if (props.some(p => _norm(typeof p === "string" ? p : p?.key) === "hard")) return false;
    const maxA = Number(s.maxAgility);
    if (Number.isFinite(maxA) && maxA > 0 && maxA < 100) return false;
  }
  return true;
}

function _hasItem(actor, pattern, types = ["trait", "talent", "ability"]) {
  return _actorItems(actor).some(it => {
    if (!it || it.system?.disabled) return false;
    if (types && !types.includes(it.type)) return false;
    return pattern.test(_norm(it.name));
  });
}

function _countItem(actor, pattern, types = ["talent", "trait"]) {
  let n = 0;
  for (const it of _actorItems(actor)) {
    if (!it || it.system?.disabled) continue;
    if (types && !types.includes(it.type)) continue;
    if (pattern.test(_norm(it.name))) n += 1;
  }
  return n;
}

function _eliteNamesOf(actor) {
  const sys = actor?.system;
  if (!sys) return [];
  const raw = sys.eliteArchetypes ?? sys.elites;
  const rawSingle = sys.eliteArchetype || sys.elite;
  if (!rawSingle && (!raw || (Array.isArray(raw) && raw.length === 0))) return [];
  const out = [];
  if (Array.isArray(raw)) {
    for (let i = 0; i < raw.length; i++) {
      const e = raw[i];
      const v = typeof e === "string" ? e : (e?.name || e?.key || "");
      if (!v) continue;
      const nm = _norm(v);
      if (nm) out.push(nm);
    }
  } else if (typeof raw === "string" && raw.trim()) {
    for (const part of raw.split(/[,;/]+/)) {
      const nm = _norm(part);
      if (nm) out.push(nm);
    }
  }
  if (rawSingle) {
    const single = _norm(rawSingle);
    if (single) out.push(single);
  }
  return out;
}

function _makeModRow(key, talent, label, {
  mod = 0, adv = false, dis = false, deg = 0, degX2 = false, auto = false, group = "", note = ""
} = {}) {
  return { key, talent, label, mod, adv, dis, deg, degX2, auto, group, note };
}

// ── Классификаторы оружия и зон попадания ────────────────────────────────────

function _weaponHay(w) {
  if (!w) return "";
  const s = w.system || {};
  return _norm(`${w.name || ""} ${s.weaponType || ""} ${s.weaponClass || ""} ${s.special || ""} ${s.profileLabel || ""}`);
}

function _weaponHasProp(w, propKey) {
  const list = w?.system?.weaponProps || w?.system?.properties || [];
  if (!Array.isArray(list)) return false;
  return list.some(p => _norm(typeof p === "string" ? p : p?.key) === _norm(propKey));
}

function _isRangerRifle(w) {
  const hay = _weaponHay(w);
  return hay.includes("винтовк") && (hay.includes("рейнджер") || hay.includes("длинн"))
    || hay.includes("ranger") && hay.includes("rifle")
    || hay.includes("long rifle");
}

function _isNeedler(w) {
  const wt = _norm(w?.system?.weaponType);
  const hay = _weaponHay(w);
  return wt === "needler" || hay.includes("иголь") || hay.includes("иглом") || hay.includes("needl");
}

function _isBertenZhar(w) {
  const hay = _weaponHay(w);
  return hay.includes("бертен-жар") || hay.includes("бертен жар") || hay.includes("berten-zhar") || hay.includes("berten zhar");
}

function _isSword(w) {
  const hay = _weaponHay(w);
  return hay.includes("меч") || hay.includes("клин") || hay.includes("сабл") || hay.includes("клэйв")
    || hay.includes("sword") || hay.includes("blade") || hay.includes("klaive") || hay.includes("sabre");
}

function _isRendingWeapon(w) {
  const dt = _norm(w?.system?.damageType);
  if (dt === "rending" || dt === "r" || dt.startsWith("разрыв")) return true;
  return /(?<![а-яёa-z])r(?![а-яёa-z])/i.test(String(w?.system?.damage || ""));
}

function _isLuminen(w) {
  const hay = _weaponHay(w);
  return hay.includes("люминен") || hay.includes("luminen") || hay.includes("voltagheist") || hay.includes("вольтагейст");
}

function _isDaemonWeapon(w) {
  const hay = _weaponHay(w);
  return _weaponHasProp(w, "daemonWeapon") || _weaponHasProp(w, "tainted")
    || hay.includes("демоническ") || hay.includes("daemon");
}

function _aimValue(aimTarget) {
  if (!aimTarget) return "";
  if (typeof aimTarget === "object") return _norm(aimTarget.value || aimTarget.key || aimTarget.label || "");
  return _norm(aimTarget);
}

function _isJointAim(aimTarget) {
  const v = _aimValue(aimTarget);
  return v === "joint" || v === "neck" || v.includes("сочлен") || v.includes("шея") || v.includes("шею");
}

function _isEyeOrNeckAim(aimTarget) {
  const v = _aimValue(aimTarget);
  return v === "eye" || v === "neck" || v.includes("глаз") || v.includes("шея") || v.includes("шею");
}

// ── Матчинг элитных архетипов ────────────────────────────────────────────────

const ELITE_PATTERNS = Object.freeze({
  pathfinder: {
    elite: [/(?<![а-яёa-z])следопыт(?![а-яёa-z])/, /(?<![а-яёa-z])pathfinder(?![а-яёa-z])/],
    traits: [/guerrilla|партизан/, /raibh\s+ueserant|ночь\s+наступает/],
    talents: [/the\s+optimal\s+way|оптимальный\s+вариант/, /shock\s+and\s+awe|шок\s+и\s+трепет/, /technical\s+error|техническая\s+ошибка/, /иглоукалывание/, /transience|быстротечность/, /starstrider|звездный\s+странник/]
  },
  chosenOfIsha: {
    elite: [/избранн[а-яё]*\s+иши/, /chosen\s+of\s+isha/],
    traits: [/the\s+healing\s+hand|длань\s+исцеляющая/, /nature's\s+gift|дар\s+природы/, /nurgle's\s+favorite|любимец\s+нургла/],
    talents: [/the\s+unbroken\s+body|несломленное\s+тело/, /isha's\s+altar|алтарь\s+иши/, /the\s+hand\s+of\s+mercy|рука\s+милосердия/, /the\s+aura\s+of\s+eternal\s+life|аура\s+вечной\s+жизни/, /the\s+beacon\s+of\s+hope|маяк\s+надежды/]
  },
  princeOfKhaine: {
    elite: [/принц\s+кхейна/, /prince\s+of\s+khaine/],
    traits: [/bloody\s+hands|кровавые\s+руки/, /thirst\s+for\s+war|жажда\s+войны/, /khorne's\s+favorite|любимец\s+кхорна/],
    talents: [/the\s+harvest\s+of\s+blood|жатва\s+крови/, /the\s+bloody\s+aura|кровавая\s+аура/, /lava\s+shell|лавовая\s+оболочка/, /destroy!\s*murder!\s*war!|разрушай!\s*убивай!\s*война!/, /the\s+young\s+prince|юный\s+принц/, /the\s+eternal\s+war|вечная\s+война/]
  },
  archon: {
    elite: [/^(?:архонт|archon)$/],
    traits: [/lord\s+of\s+the\s+spires\s+of\s+commoragh|владыка\s+шпилей\s+комморага/, /old\s+feelings|старые\s+ощущения/],
    talents: [/ascension\s+of\s+weapon|возвышение\s+оружия/, /fight,\s*die\s+in\s+my\s+name|в\s+бой!\s*умрите\s+во\s+имя\s+меня/, /devious\s+mind|коварный\s+ум/]
  },
  nightFiend: {
    elite: [/ночной\s+демон/, /night\s+fiend/],
    traits: [/chosen\s+one\s+of\s+darkness|избранник\s+тьмы/, /tribe\s+leader|лидер\s+племени/],
    talents: [/shimmering\s+bodies|мерцающие\s+тела/, /freeze\s+the\s+blood|заморозить\s+кровь/]
  },
  fleshPicker: {
    elite: [/избиратель\s+плоти/, /flesh\s+picker/],
    traits: [/dark\s+surgery|темная\s+хирургия/, /berten-?zhar|тело\s+смерти/, /the\s+ritual\s+of\s+the\s+limbs|ритуал\s+конечностей/],
    talents: [/dissection|рассечение/, /devouring\s+of\s+life|поглощение\s+жизни/]
  },
  mournfulMaws: {
    elite: [/скорбн[а-яё]*\s+паст/, /mournful\s+maw/],
    traits: [/mark\s+of\s+revenge|метка\s+мести/, /the\s+time\s+has\s+come|время\s+пришло/],
    talents: [/whisper\s+of\s+death|шепот\s+смерти/, /fear\s+incarnate|воплощение\s+страха/]
  },
  handOfTheArchon: {
    elite: [/длань\s+архонта/, /hand\s+of\s+the\s+archon/],
    traits: [/established\s+role|установленная\s+роль/, /equalize\s+the\s+odds|уравнивание\s+шансов/],
    talents: [/elixicant|эликсикант/, /kabalite\s+agent|агент\s+кабалит/]
  },
  lordDiscordant: {
    elite: [/лорд-?дискордант/, /lord\s+discordant/],
    traits: [/machine\s+spirit\s+thief|вор\s+духов\s+машины/, /corrupted\s+noosphere|порченн[а-яё]*\s+ноосфера/, /daemonic\s+uplink|демоническое\s+подключение/],
    talents: [/hellbound|адосвязанный/, /tortured\s+spirit|истерзанный\s+дух/]
  },
  bloodsmith: {
    elite: [/кузнец\s+крови/, /bloodsmith/],
    traits: [/valou?rous\s+accord|соглашение\s+доблести/, /ring\s+of\s+blood|кольцо\s+крови/],
    talents: [/bound\s+by\s+blood|связанный\s+кровью/, /daemon\s+plate|демонические\s+латы/, /unforge|расковать/, /blood\s+shield|кровавый\s+щит/]
  },
  herald: {
    elite: [/^(?:герольд|herald)$/],
    traits: [/delegate|делегат/, /living\s+banner|живой\s+стяг/, /noblesse\s+oblige|благородство\s+обязывает/],
    talents: [/tip\s+of\s+the\s+spear|острие\s+копья/, /stand\s+your\s+ground|ни\s+шагу\s+назад/, /greater\s+herald|высший\s+герольд/]
  },
  warlockChaos: {
    elite: [/^(?:чернокнижник|warlock)$/],
    traits: [/dark\s+arts|темные\s+искусства/, /transcription|транскрипция/],
    talents: [/cannibal\s+mage|маг-?каннибал/, /final\s+echo|последнее\s+эхо/, /listener|слушающий/, /silent\s+student|тихий\s+ученик/]
  },
  malagra: {
    elite: [/малагра/, /malagra/],
    traits: [/digital\s+ghost|цифровой\s+призрак/, /paragon\s+coil|совершенная\s+катушка/, /astral\s+converter|астральный\s+конвертер/, /malagra\s+cortex|кортекс\s+малагра/],
    talents: [/prescontax|пресконтакс/, /iovex|йовекс/]
  },
  wingedTerror: {
    elite: [/крылат[а-яё]*\s+ужас/, /winged\s+terror/, /night\s+raptor/],
    traits: [/небесная\s+охота/, /варп-?рывок/, /ненасытность/],
    talents: [/talon\s+dive|пике\s+когтей/, /torn\s+shadows|рваные\s+тени/, /pack\s+of\s+wings|крылатая\s+стая/, /carry\s+off|унести\s+в\s+ночь/, /sanguine\s+sight|кровавый\s+взор/, /warp\s+hunger|жажда\s+варпа/, /lord\s+of\s+the\s+skies|владыка\s+неба/, /storm\s+of\s+talons|буря\s+когтей/]
  },
  terrorSquad: {
    elite: [/отряд\s+ужаса/, /terror\s+squad/],
    traits: [/отсроченная\s+казнь|кровавая\s+ладонь/, /ремесло\s+палача/, /испытательный\s+срок/],
    talents: [/headsman|(?<![а-яёa-z])палач(?![а-яёa-z])/, /skin-?taker|снимающий\s+кожу/, /faceless|безликий/, /maimer|калечащий/, /head\s+hunter|охотник\s+за\s+головами/, /last\s+words|последнее\s+слово/, /butcher's\s+encore|повтор\s+палача/, /mark\s+of\s+the\s+bloody\s+hand|печать\s+кровавой\s+ладони/]
  },
  deathCultAssassin: {
    elite: [/ассасин\s+культа\s+смерти/, /death\s+cult\s+assassin/],
    traits: [/dance\s+of\s+death|танец\s+смерти/, /creed\s+of\s+the\s+cult|кредо\s+культа/],
    talents: [/master\s+of\s+evasion|мастер\s+уклонения/, /death\s+dealer|торговец\s+смертью/]
  },
  beastmanShaman: {
    elite: [/шаман\s+зверолюдей/, /beastman\s+shaman/],
    traits: [/ritual\s+bloodletting|ритуал\s+кровопускания/, /symbol\s+of\s+power|символ\s+власти/],
    talents: [/bone-?rune\s+etching|костяная\s+рунопись/, /summon\s+herd\s+spirits|призыв\s+духов\s+стада/]
  }
});

function _matchesElite(actor, key) {
  const pat = ELITE_PATTERNS[key];
  if (!pat) return false;
  const elites = _eliteNamesOf(actor);
  if (elites.some(nm => pat.elite.some(re => re.test(nm)))) return true;
  if (pat.traits.some(re => _hasItem(actor, re, ["trait"]))) return true;
  if (pat.talents.some(re => _hasItem(actor, re, ["talent", "ability"]))) return true;
  return false;
}

// ═════════════════════════════════════════════════════════════════════════════
// 1. ELITE_TALENTS_WAVE5 — точная схема TALENT_MECH (0 коллизий с существующими)
// ═════════════════════════════════════════════════════════════════════════════

export const ELITE_TALENTS_WAVE5 = {
  // ── AELDARI_TALENTS_EXT (17 оставшихся → 29/29 полное покрытие) ────────────
  "Eternal Rune": {
    test: [{
      skill: ["trade", "techUse"],
      char: ["int", "wp"],
      mod: 0,
      note: "Вечная Руна: выбранная руна при крафте не сжигает сама себя при использовании (вечная; берётся на каждую руну отдельно)."
    }]
  },
  "The Perfect Bone": {
    test: [{
      skill: ["trade"],
      char: ["fel", "wp"],
      mod: 0,
      note: "Идеальная Кость: призыв психокости занимает 30 минут и даёт по 300 г за каждый Успех."
    }]
  },
  "Eternal Song": {
    test: [{
      skill: ["trade"],
      char: ["fel"],
      mod: 0,
      when: (a) => `Вечная Песня (полд., Rng ${_charTotal(a, "fel")} м, Trade Musician(F)+0): Spray или Blast (F.b+СУ), Concussive (0), Shocking (−${3 * _charBonus(a, "fel")}); провал — 1d5 W и I (2d5 при провале обоих)`
    }]
  },
  "Master of the Spirit": {
    test: [{
      skill: ["command"],
      char: ["fel"],
      mod: 0,
      note: "Мастер Духа: прямой контроль подчинённого психокостяного конструкта/носителя/техники — действует в Инициативу кастера, использует F вместо WS/BS, +1 ОС в начале Хода."
    }]
  },
  "Mind of the Song": {
    test: [
      {
        skill: ["trade"],
        char: ["fel", "wp"],
        mod: 0,
        when: (a) => `Разум Песни: Trade(Musician)(F) на сопротивление мистике (Реакция + 1 ОС в ${_halfUp(_charTotal(a, "fel"))} м — встречный срывает мистику и вводит врага в Без Сознания на Провалы Раундов)`
      }
    ],
    psy: {
      note: "Разум Песни (аура полд., радиус ½F ▲): глушит Вокс/Ноосферу, Завеса +2, не-эльдарские психосилы получают штраф −5×F.b."
    }
  },
  "Song of the Warp": {
    test: [{
      skill: ["trade"],
      char: ["fel"],
      mod: 0,
      note: "Песня Варпа: вызывает ×2 психокости; Полное действие + 1 ОС — мгновенный крафт предмета из психокости до R2 (не крупнее джетбайка, без модов и рун)."
    }]
  },
  "Warp Step": {
    test: [{
      char: ["fel", "wp"],
      mod: 0,
      when: (a) => `Шаг Варпа (полн. д.): бесшумный безопасный варп-прыжок до ${_charBonus(a, "fel") * 20} м (раз в ${Math.max(1, 12 - _charBonus(a, "fel"))} ч)`
    }]
  },
  "Volunteer Actor": {
    toggle: {
      melee: true,
      label: "Доброволец Актёр (Поцелуй Мимика при Silent Elimination): вместо убийства оставить 1 Рану и парализовать 10 м моносети",
      fx: (a) => ({
        label: `Volunteer Actor: 1 Рана, паралич 10 м моносети (Regen → Crippling (${_charBonus(a, "int")}); операция 16 ч Medicae−40)`
      })
    }
  },
  "Someone Else's Mask": {
    test: [{
      skill: ["deceive"],
      char: ["fel", "int"],
      mod: 0,
      note: "Чужая Маска (голо-костюм, Беспомощная цель): 5 мин отпечатки/манеры/голос; 10 мин объём ±2 Размера; 15 мин внешний вид снаряжения."
    }]
  },
  "Mastery of Lie": {
    test: [{
      skill: ["deceive", "techUse"],
      mod: 0,
      note: "Мастерство Лжи (голо-поля R2+): загрузка собранных обликов в чужое голо-поле и надевание на цель за 1 минуту."
    }]
  },
  "Mask of Ahnakh-Yet": {
    test: [{
      char: ["ag", "wp"],
      mod: 0,
      note: "Маска Ахнакх-Йтх (активна): генератор прыжков Варп-Пауков Best.Q от любого союзного арлекина; при личном убийстве тест W+10 или созерцание тела до след. Хода."
    }]
  },
  "Mask of Gea": {
    test: [{
      skill: ["trade"],
      char: ["fel"],
      mod: 0,
      when: (a) => `Маска Гейи (полн. д., Trade Musician(F)+0): распределить СУ на себя/союзников в ${_charTotal(a, "fel")} м → Hallucinogenic (+1) на след. рукопашную атаку`
    }],
    toggle: {
      melee: true,
      label: "Маска Гейи (успех Trade Musician(F)+0): +Hallucinogenic (1) на рукопашную атаку",
      fx: () => ({ props: [{ key: "hallucinogenic", rating: 1 }], label: "Mask of Gea: Hallucinogenic (+1)" })
    }
  },
  "Mask of Hoec": {
    psy: {
      note: "Маска Хоека (активна): постоянный Webway Dance; манифестация «Сумрачных Путей» с PR = W.b (поддержание за Полное действие)."
    }
  },
  "Mask of Ieronsath": {
    hit: [{
      melee: true,
      mod: 10,
      when: "Маска Иеросатх активна: Hatred (Демоны Хаоса), Focused Wrath, Rancor, Defiance"
    }],
    reroll: "тесты Морали и сопротивления против Демонов Хаоса (Маска Иеросатх: Hatred + Defiance)"
  },
  "Mask of Kurnous": {
    hit: [{
      mod: 0,
      when: "Маска Курноуса активна: Преимущество на все атаки по цели Врасплох (Помеха до конца след. раунда при открытой атаке/засаде врага; Stealth/Survival +2×P.b учтены автоматически)"
    }]
  },
  "Ardathair": {
    test: [{
      skill: ["command", "charm"],
      char: ["fel"],
      mod: 0,
      note: "Ардатхаир: позволяет носить одновременно 2 Маски Мастера Труппы."
    }]
  },
  "Blitz": {
    test: [{
      char: ["ag"],
      mod: 0,
      note: "Блиц (1/бой в начале Раунда): 2 дополнительных броска Инициативы и 2 дополнительных Хода в этом Раунде."
    }]
  },

  // ── Следопыт (6 талантов) ──────────────────────────────────────────────────
  "The Optimal Way": {
    test: [{
      char: ["per"],
      mod: -20,
      when: "Оптимальный Вариант (после замены куба урона Accurate+Precise или переброса Крита Ночи Наступает — при провале потеря боекомплекта)"
    }],
    reroll: "кубы урона Accurate+Precise стрелкового оружия и Криты «Ночь Наступает» (пул = Unnatural BS кубов/бой)",
    combatReroll: true
  },
  "Shock And Awe": {
    toggle: {
      ranged: true,
      label: "Шок И Трепет (Избирательный выстрел в голову с убийством): Fear (3) свидетелям, Шок 1d5 (81–160)",
      fx: () => ({ label: "Shock And Awe: убийство в голову → Fear (3), таблица Шока 1d5 (Астартес/Нобы иммунны)" })
    }
  },
  "Technical Error": {
    test: [
      { skill: ["awareness"], char: ["per"], mod: 0, note: "Техническая Ошибка (с ретинальным дисплеем): Инфозрение и Ноосферное Сканирование через Awareness(P)." },
      { skill: ["techUse"], char: ["per"], mod: 0, when: "касание имперской техники/оружия: Tech-Use(P)+0 vs Инфограждение — внедрение скрытой директивы" }
    ]
  },
  "Acupuncture": {
    // Осторожно: у Хаоса есть одноимённый рукопашный талант «Acupuncture / Акупунктура»,
    // поэтому срабатывает СТРОГО на стрелковом Игольном оружии Следопыта.
    roll: ({ isMelee, weapon, aimTarget }) => {
      if (isMelee || !_isNeedler(weapon)) return null;
      if (_isEyeOrNeckAim(aimTarget)) {
        return {
          ignoreOrganicTb: true,
          label: "Иглоукалывание (Игольное в Шею/Глаз): игнорирует Natural Armour и T.b цели"
        };
      }
      if (_isJointAim(aimTarget)) {
        return {
          label: "Иглоукалывание (Игольное в Сочленение): игнорирует Natural Armour цели"
        };
      }
      return null;
    },
    toggle: {
      ranged: true,
      wType: ["needler"],
      label: "Иглоукалывание (Игольное в сочленение / Шею / Глаз): игнор Natural Armour (+игнор T.b в Шею/Глаз)",
      fx: (_a, ctx) => _isEyeOrNeckAim(ctx?.aimTarget)
        ? { ignoreOrganicTb: true, label: "Acupuncture (Шея/Глаз): игнорирует Natural Armour и T.b" }
        : { label: "Acupuncture (Сочленение): игнорирует Natural Armour" }
    }
  },
  "Transience": {
    toggle: {
      ranged: true,
      wType: ["needler"],
      label: "Быстротечность (R4 игла Toxic 3, 2 Раунда): жертва кубов Eldar Accurate → +1 Toxic/куб (+½T.b цели в Шею/Глаз)",
      fx: () => ({
        props: [{ key: "toxic", rating: 3 }],
        label: "Transience: Toxic (3) на 2 Раунда (+1 Toxic за пожертвованный куб Accurate; +½T.b в Шею/Глаз)"
      })
    }
  },
  "Starstrider": {
    toggle: {
      ranged: true,
      label: "Звездный Странник (Крит. успех стрельбы, порог +P.b): Избегание цели −60 (вместо −30) и щит −P.b",
      fx: (a) => {
        const pb = _charBonus(a, "per");
        return {
          targetEvadeMod: -30,
          shieldRatingPenalty: pb,
          label: `Starstrider (Крит. успех, порог +${pb}): Избегание цели −60, силовой щит −${pb}`
        };
      }
    }
  },

  // ── Избранный Иши (5 оставшихся; Ishar уже в TALENT_MECH_AELDARI) ──────────
  "The Unbroken Body": {
    test: [{
      skill: ["medicae"],
      char: ["t", "wp"],
      mod: 0,
      note: "Несломленное Тело: при лечении переносит негативные состояния/яды цели на себя (длительность ×2, сброс в конце хода, все спадают в конце боя)."
    }]
  },
  "Isha's Altar": {
    test: [{
      skill: ["medicae", "trade"],
      char: ["int"],
      mod: 0,
      when: (a) => `Алтарь Иши (3 ч, до ${_charBonus(a, "int")} шт., AP ${_charBonus(a, "int")}, ${_charBonus(a, "int") * 3} Ран): аура ${_charBonus(a, "int") * 5} м лечит T.b, Завеса +3, Демонам 1d5+${_charBonus(a, "int")} E Pen ${_charBonus(a, "int")} Felling(6) Crippling(3)`
    }]
  },
  "The Hand of Mercy": {
    test: [{
      skill: ["medicae"],
      char: ["int"],
      mod: -20,
      when: (a) => `Рука Милосердия (вместо урона больному, против W+10): подавление болезни на ${_charBonus(a, "int")} дн., последователю Нургла Cor.b+Inf.b непогл. E; контакт пси ${_charBonus(a, "int")} м`
    }]
  },
  "The Aura of Eternal Life": {
    test: [
      {
        skill: ["medicae"],
        char: ["int"],
        mod: 0,
        when: (a) => `Аура Вечной Жизни (аура ${_charBonus(a, "int") * 10} м, начало хода): Medicae+0 лечит союзников на СУ Ран (Демонам непогл. E); мирные переговоры через Medicae`
      },
      {
        skill: SOCIAL_SKILLS,
        mod: 0,
        note: "Аура Вечной Жизни: снимает взаимные социальные штрафы со всеми персонажами; при договорённости перед боем использует Medicae вместо социальных навыков."
      }
    ]
  },
  "The Beacon of Hope": {
    test: [{
      char: ["wp"],
      mod: (a) => _charBonus(a, "int") * 5,
      when: (a) => `Маяк Надежды (аура ${_charBonus(a, "int") * 10} м): выход из Ярости +${_charBonus(a, "int") * 5} (автопроход Страха Демонов, игнор Daemonic Presence, Клятва мести → +${_charBonus(a, "int")} ко всем хар-кам)`
    }]
  },

  // ── Принц Кхейна (6 талантов) ──────────────────────────────────────────────
  "The Harvest of Blood": {
    test: [{
      char: ["t"],
      mod: 0,
      note: "Жатва Крови (1/сессия при гибели): восстанавливает Раны до 0 + уровень Обескровливания и снимает 1 Крит. эффект за каждые 2 Обескровливания."
    }]
  },
  "The Bloody Aura": {
    test: [{
      char: ["s", "t"],
      mod: 0,
      when: (a) => `Кровавая Аура (${_charBonus(a, "s") * 10} м): союзникам и себе +5 S и +5 T, +${_halfUp(Math.max(_charBonus(a, "ws"), _charBonus(a, "bs")))} Dmg (учтено), ×2 Обескровливание`
    }]
  },
  "Lava Shell": {
    dmgIn: { lavaShell: true, apVsWarpWeapon: true },
    test: [{
      char: ["t"],
      mod: 0,
      note: "Лавовая Оболочка: Natural Armour (3) работает против Warp Weapon; иммунитет к E(Fl) и ½ прочего E урона; рукопашные атаки имеют Flame (учтено)."
    }]
  },
  "DESTROY! MURDER! WAR!": {
    toggle: {
      melee: true,
      label: "РАЗРУШАЙ! УБИВАЙ! ВОЙНА! (по укрытию/технике или щиту): ×2 S.b, −S.b AP укрытия/техники, перегрузка щита +(S.b+WS.b)",
      fx: (a) => {
        const sb = _charBonus(a, "s");
        const wsb = _charBonus(a, "ws");
        return {
          dmg: sb,
          pen: sb,
          shieldRatingPenalty: sb + wsb,
          label: `DESTROY! MURDER! WAR!: +${sb} Dmg (×2 S.b), −${sb} AP техники/укрытия, перегрузка щита +${sb + wsb}`
        };
      }
    }
  },
  "The Young Prince": {
    test: [{
      skill: ["parry"],
      char: ["ws"],
      mod: 0,
      note: "Юный Принц: лимит Обескровливания 24+T.b+S.b, врагам −20 на избегание огня, до WS.b атак/ход, контратака с Полной Атакой после Парирования (+1 ОД при убийстве)."
    }],
    hit: [{
      melee: true,
      mod: 10,
      when: "Юный Принц: Hatred (Все!, кроме эльдар)"
    }]
  },
  "The Eternal War": {
    toggle: {
      label: "Вечная Война: +1 Обескровливание при Кровотечении; против Кровожада/Хранителя Секретов — +3×T.b аблативных Ран и T.b ОС",
      fx: (a) => ({
        label: `The Eternal War: +1 Обескровливание; потеря сознания врагом лечит 1d5 Ран; vs Высший Демон +${_charBonus(a, "t") * 3} абл. Ран`
      })
    }
  },

  // ── Архонт (3 оставшихся таланта) ──────────────────────────────────────────
  "Ascension of Weapon": {
    test: [{
      char: ["inf"],
      mod: 0,
      when: (a) => `Возвышение Оружия (до ${_thirdUp(_charBonus(a, "inf"))} раз): оружие становится Оружием Наследия с Inf вместо Cor для мутаций`
    }]
  },
  "Fight, Die In My Name!": {
    test: [{
      skill: ["command"],
      char: ["inf"],
      mod: -30,
      when: (a) => `В Бой! Умрите Во Имя Меня! (1/бой, св. д., Command(Inf)−30): подчинённые получают Fearless, снятие Страха/Шока/Подавления и +${_charBonus(a, "inf")} ко всем тестам на ${_unnatural(a, "inf") || 1} Раундов`
    }]
  },
  "Devious Mind": {
    test: [{
      char: ["inf"],
      mod: 0,
      when: (a) => `Коварный Ум (Реакция, радиус ${_charBonus(a, "inf")} м, Inf+0): отмена вражеской траты ОС/ОБ (провал — ×2 цена врагу); в 3 м трата ОС/ОБ запрещена кроме спасения от смерти`
    }]
  },

  // ── Ночной Демон (2 оставшихся таланта) ────────────────────────────────────
  "Shimmering Bodies": {
    test: [{
      skill: ["dodge"],
      char: ["ag"],
      mod: 0,
      adv: true,
      when: (a) => `Мерцающие Тела (Слабый Свет считается за Тьму; раздача до ${_charBonus(a, "fel")} Мандрагорам): бонус и Преимущество на Уклонение`
    }]
  },
  "Freeze the Blood": {
    toggle: {
      melee: true,
      label: "Заморозить Кровь (попадание в ближнем бою): цель T−20 или на Провалы Раундов без T.b против I/Мерц. Стали, ½ AP ▼, +1 Усталость/ход",
      fx: () => ({
        label: "Freeze the Blood: тест цели T−20 (холод) → без T.b от I/Мерц. Стали, ½ AP ▼ (до 15 мин Tech-Use+0 или E(Fl)), +1 Усталость/ход"
      })
    }
  },

  // ── Избиратель Плоти (2 оставшихся таланта) ────────────────────────────────
  "Dissection": {
    aim: { melee: 0, joint: 10 },
    toggle: {
      melee: true,
      label: "Рассечение (2р меч, Избирательная в сочленение руки/ноги с +10): вместо урона Крит R 1d5−4 + ⌊непогл. урона/3⌋ (до 1d5+4)",
      fx: () => ({
        label: "Dissection (2р меч в сочленение): +10 к сочленению, Крит R 1d5−4 + ⌊урон/3⌋ (макс. +8, выживает ~1 мин)"
      })
    }
  },
  "Devouring of Life": {
    test: [{
      char: ["wp"],
      mod: 20,
      when: "Поглощение Жизни (Крит R в 25 м → нанести Крит непогл. урона и вылечить Крит+3 Ран; смерть в 5 м → вылечить W.b жертвы Ран)"
    }]
  },

  // ── Скорбные Пасти (2 оставшихся таланта) ──────────────────────────────────
  "Whisper of Death": {
    test: [{
      char: ["inf"],
      mod: 0,
      when: (a) => `Шёпот Смерти: цель с Меткой Мести получает −${_charBonus(a, "inf") * 3} на все Ментальные и сложные действия (Крит. Провал → Ступор 1d5 Раундов)`
    }]
  },
  "Fear Incarnate": {
    test: [{
      skill: ["intimidate"],
      char: ["wp"],
      mod: 0,
      when: (_a, t) => {
        const r = Math.min(3, t?.ranks || 1);
        const extra = r >= 3 ? " (действует на Бесстрашных, Демонов и From Beyond)" : r >= 2 ? " (действует на Бесстрашных с +20)" : "";
        return `Воплощение Страха (${r}): +${r} к рейтингу Fear против цели Метки Мести${extra}`;
      }
    }]
  },

  // ── Длань Архонта (2 оставшихся таланта) ───────────────────────────────────
  "Elixicant": {
    dmgIn: { elixicant: true },
    test: [
      {
        char: ["t"],
        mod: 20,
        when: (a) => `Эликсикант (отряд): +20 против сверхъестественных болезней (иммунитет к обычным; Toxic −${_thirdUp(_charBonus(a, "int"))}, пассивное лечение 3 Раны/сутки)`
      },
      {
        skill: ["medicae"],
        mod: 0,
        note: "Эликсикант: отряд считается на 1 ступень раненности легче, всегда в Отдыхе (Постельный режим при отдыхе), пассивное лечение 3 Раны/сутки."
      }
    ]
  },
  "Kabalite Agent": {
    test: [{
      skill: SOCIAL_SKILLS,
      char: ["int", "fel"],
      mod: 0,
      note: "Агент Кабалит: +1d5 СУ к командным бонусам Архисибарита; как посланник использует его I, F, Peer и социальные навыки."
    }],
    reroll: "проваленный тест выполнения приказа Архисибарита (если Архисибарит прошёл F+10 видимый / W−10 невидимый)"
  },

  // ── Лорд-Дискордант (2 оставшихся таланта) ─────────────────────────────────
  "Hellbound": {
    test: [{
      skill: ["forbiddenLore", "techUse"],
      char: ["wp"],
      mod: 0,
      when: (a) => `Адосвязанный (до ${_halfUp(_charBonus(a, "wp"))} машин, 1 смена): демон использует свой WS/BS/A вместо машинного и перебрасывает куб затягивания в Варп`
    }]
  },
  "Tortured Spirit": {
    test: [{
      skill: ["techUse"],
      char: ["int"],
      mod: 0,
      when: (a) => `Истерзанный Дух (1/Ход, ментальное полд., радиус ${Math.floor(_charTotal(a, "int") / 2)} м): активация Вора Духов Машины на 1 дух (+1d5 Структуры / 2d5 луч / Blast 3 / Haywire 3)`
    }]
  },

  // ── Кузнец Крови (4 оставшихся таланта) ────────────────────────────────────
  "Bound by Blood": {
    test: [{
      skill: ["forbiddenLore", "ritual"],
      char: ["wp"],
      mod: 0,
      note: "Связанный Кровью: призыв однажды порабощённого Кольцом Крови демона за 8 капель собственной крови вместо жертвоприношения."
    }]
  },
  "Daemon Plate": {
    test: [{
      skill: ["trade", "forbiddenLore"],
      char: ["wp"],
      mod: 0,
      note: "Демонические Латы: вселение порабощённого демона в полный доспех → Daemonic (W.b), Unnatural S/A (W.b), иммунитет к Haywire (Кузнец автопроходит Владычество)."
    }]
  },
  "Unforge": {
    test: [{
      char: ["wp"],
      mod: 0,
      note: "Расковать (1/Ход, св. д., любая дальность): взрыв своего демонического оружия — 2d10+2×W.b демона E Warp Weapon в 8 м (кроме Кузнеца и его рабов) и материализация демона."
    }]
  },
  "Blood Shield": {
    test: [{
      char: ["wp"],
      mod: 0,
      when: "Кровавый Щит (конец Хода без убийств: W+0 с накоп. −10/ход или потеря аблативных Ран; убийство демоническим оружием даёт +W.b демона абл. Ран до 2×W.b)"
    }]
  },

  // ── Герольд (3 оставшихся таланта) ─────────────────────────────────────────
  "Tip Of The Spear": {
    test: [{
      skill: ["charm"],
      char: ["fel"],
      mod: 0,
      when: "Остриё Копья (св. д. после попадания в ближнем бою): Charm+0 даёт соратникам в той же рукопашной 1 переброс атаки или Парирования до след. Хода"
    }]
  },
  "Stand Your Ground": {
    test: [
      {
        char: ["wp"],
        mod: 0,
        adv: true,
        when: (a) => `Ни Шагу Назад (установленное знамя в ${_charBonus(a, "wp") * 2} м): Преимущество на Страх, Шок, Панику и Подавление`
      },
      {
        skill: ["command"],
        mod: 20,
        when: "Ни Шагу Назад: командование соратниками, защищающими позицию со знаменем"
      }
    ]
  },
  "Greater Herald": {
    test: [
      {
        skill: ["charm"],
        char: ["fel"],
        mod: 0,
        when: "Высший Герольд (полд. + 1 ОБ, Charm+0): дать себе или союзнику Преимущество на Command, Charm или Intimidate до конца сцены/боя"
      },
      {
        skill: ["command", "charm", "intimidate"],
        mod: 0,
        adv: true,
        when: "Высший Герольд: активное возвышение репутации (до конца сцены/боя)"
      }
    ]
  },

  // ── Чернокнижник (4 оставшихся таланта) ────────────────────────────────────
  "Cannibal Mage": {
    psy: {
      note: "Маг-Каннибал (полн. д., орган умершего ≤24 ч): на T.b×2 Ходов снимает ограничения «Тёмных Искусств» (Феномен/Прорыв → срыв и Оглушение 1 Раунд)."
    }
  },
  "Final Echo": {
    psy: {
      note: "Последнее Эхо (после Пути Жертвы): на W.b Ходов манифестация психосил без ограничений «Тёмных Искусств»."
    }
  },
  "Listener": {
    test: [{
      skill: ["psyniscience"],
      char: ["per"],
      mod: 0,
      note: "Слушающий: позволяет использовать Пси-Чутьё как псайкер."
    }]
  },
  "Silent Student": {
    test: [{
      skill: ["psyniscience"],
      mod: 30,
      when: "Тихий Ученик (8 ч изучения эха психосилы): накопление СУ ≥ (стоимость XP ÷ 50) открывает изучение силы"
    }]
  },

  // ── Малагра (2 оставшихся таланта) ─────────────────────────────────────────
  "Prescontax": {
    test: [{
      skill: ["scrutiny", "techUse"],
      char: ["int"],
      mod: 0,
      note: "Пресконтакс (Numerica Delving): жертва, засёкшая Техночудо, автопроваливает встречный тест с 1 Провалом; Малагра считывает +1d5 воспоминаний."
    }]
  },
  "Iovex": {
    toggle: {
      label: "Йовекс (при активной Совершенной Катушке): Люминен Техночудеса +1d10 Dmg и +½P.b Pen (автопровал Компенсатора)",
      fx: (a) => {
        const pen = _halfUp(_charBonus(a, "per"));
        return {
          bonusDice: 1,
          pen,
          label: `Iovex: +1d10 Dmg, +${pen} Pen (½P.b ▲) для Люминен (автопровал Компенсатора)`
        };
      }
    }
  },

  // ── Крылатый Ужас (8 талантов; без дублирования nl#wt-talon) ───────────────
  "Talon Dive": {
    hit: [{
      melee: true,
      rof: ["charge"],
      mod: 0,
      when: "Пике Когтей (Натиск с Высоты 10+ м): +1d10 урона первого попадания; убийство → св. д. взлёт в Низкий Полёт"
    }]
  },
  "Torn Shadows": {
    test: [{
      skill: ["intimidate"],
      char: ["ag"],
      mod: 0,
      note: "Рваные Тени: при выходе из Варп-Рывка враги без Fearless в 5 м проходят тест Страха (1) (1/сцена на цель)."
    }]
  },
  "Pack of Wings": {
    test: [{
      skill: ["command"],
      char: ["fel"],
      mod: 0,
      note: "Крылатая Стая: союзные Рапторы и Крылатые Ужасы в КП получают +2 Flyer и расширяют радиус Визга Крылатого на +5 м каждый."
    }]
  },
  "Carry Off": {
    test: [{
      skill: ["athletics"],
      char: ["s"],
      mod: 0,
      when: "Унести в Ночь (полн. д., Захват ≤ свой Размер и ≤1 т, S+0 vs S+0): подъём жертвы на 6 м/Раунд (до 12 м; Беспомощную за 1 Раунд или Варп-Рывком)"
    }]
  },
  "Sanguine Sight": {
    test: [{
      skill: ["awareness"],
      char: ["per"],
      mod: 0,
      note: "Кровавый Взор: видит сквозь дым, туман и пыль без штрафов; первый взгляд в ближнем бою — Страх (1) или −20 к Парированию до конца Раунда."
    }],
    toggle: {
      melee: true,
      label: "Кровавый Взор (цель провалила Страх 1 от взгляда): −20 к Парированию цели до конца Раунда",
      fx: () => ({ targetEvadeMod: -20, label: "Sanguine Sight: цель −20 к Парированию до конца Раунда" })
    }
  },
  "Warp Hunger": {
    test: [{
      char: ["wp", "ag"],
      mod: 0,
      when: (a) => `Жажда Варпа (1/Раунд при убийстве не-Миньона в ближнем бою): св. д. укороченный Варп-Рывок на ${_charBonus(a, "ag") * 2} м (1/бой без W+0)`
    }]
  },
  "Lord of the Skies": {
    test: [{
      skill: ["command"],
      char: ["fel"],
      mod: 0,
      when: (a) => `Владыка Неба (1/бой, полд., до ${_charBonus(a, "fel")} Рапторов/Ужасов в КП): совместный Натиск с полёта, цель тестирует Fear (2) с −5/боец (макс −20), +2 Ужаса`
    }]
  },
  "Storm of Talons": {
    test: [{
      char: ["ag", "ws"],
      mod: 0,
      when: (a) => `Буря Когтей (1/бой, полн. д. + 1 ОБ): до 3 укороченных Варп-Рывков (${_charBonus(a, "ag") * 2} м без W) с атакой по новой цели в 2 м; свидетели в 10 м — Fear (2)`
    }]
  },

  // ── Отряд Ужаса (8 талантов; без дублирования nl#ts-maimer) ────────────────
  "Headsman": {
    test: [{
      skill: ["command", "intimidate"],
      char: ["inf"],
      mod: 0,
      note: "Палач: −10 требования Inf для Миньонов-Повелителей Ночи; убийства бойцов отряда дают +1 Ужас сцены (до +2/Раунд)."
    }]
  },
  "Skin-Taker": {
    test: [{
      skill: ["medicae", "intimidate"],
      mod: 0,
      note: "Снимающий Кожу (10 мин свежевания): создаёт Плащ из Кожи; при свидетелях +1 Ужас сцены (1/сцена) и Страх (1) сородичам жертвы."
    }]
  },
  "Faceless": {
    test: [{
      skill: ["intimidate"],
      char: ["wp"],
      mod: 0,
      note: "Безликий (1/сцена, полд., сорвать шлем): Fear +1 (до 2); провалившие Страх получают −10 к рукопашной по нему и тест W+0 для Натиска."
    }]
  },
  "Maimer": {
    test: [{
      char: ["ws"],
      mod: 0,
      note: "Калечащий: +1 к Критическим Эффектам рукопашных атак по цели Врасплох, Оглушённой, Подавленной или провалившей Страх в сцене."
    }]
  },
  "Head Hunter": {
    test: [{
      skill: ["intimidate"],
      mod: 0,
      note: "Охотник за Головами: лимит трофеев +2; голова врага с Inf 30+ даёт +4 к Запугиванию вместо +2 (в пределах потолка +15)."
    }]
  },
  "Last Words": {
    test: [{
      skill: ["interrogate"],
      mod: 0,
      when: "Последнее Слово (полд. над Беспомощной жертвой, встречный vs W+0): правдивый ответ; казнь значимой жертвы (Inf 20+) → +1 Полезность и +1 Ужас"
    }]
  },
  "Butcher's Encore": {
    hit: [{
      melee: true,
      mod: 0,
      when: "Повтор Палача (1/Раунд по Беспомощной/Оглушённой/Схваченной/Подавленной цели, не убитой ударом): за 1 Полезность доп. Стандартная атака (до 2/Ход)"
    }]
  },
  "Mark of the Bloody Hand": {
    test: [{
      skill: ["intimidate", "stealth"],
      mod: 0,
      note: "Печать Кровавой Ладони (1/сессия, 2 Полезности + ночь террора): первая встреча жителей с Повелителями Ночи — Страх (1) с −10, старт Ужаса сцен = 3."
    }]
  },

  // ── Ассасин Культа Смерти (2 оставшихся таланта Tier 3) ────────────────────
  "Master of Evasion": {
    test: [{
      skill: ["dodge"],
      char: ["ag"],
      mod: 0,
      deg: (a) => (_hasLightShroud(a) ? _charBonus(a, "ag") : 0),
      when: (a) => _hasLightShroud(a)
        ? `Мастер Уклонения (Лёгкий Покров, 2 Реакции до броска): автоуспех Уклонения с ${_charBonus(a, "ag")} СУ (игнор штрафов/Помех), Скользящий Шаг до SPD м`
        : "Мастер Уклонения (требует Лёгкий Покров — броня AP ≤ 4 без Hard и Max.A)"
    }]
  },
  "Death Dealer": {
    toggle: {
      label: "Торговец Смертью (1/Раунд в Ближнем контакте): выбор Крита 1–5 при Экстр. уроне; за 1 ОБ перенос Крита в Голову/Торс/Руку/Ногу",
      fx: () => ({
        label: "Death Dealer: выбор результата 1–5 вместо 1d5 на Экстр. урон; 1 ОБ — перенос Крит. Эффекта в другую локацию (не Глаз)"
      })
    }
  },

  // ── Шаман Зверолюдей (2 оставшихся таланта Tier 3) ─────────────────────────
  "Bone-Rune Etching": {
    psy: {
      note: "Костяная Рунопись (до Cor.b рун, 1 ч + 1 ОБ, Occult−20 + Trade−20): активация за Свободное действие (или Реакцию) — автоманифестация с СУ = бPR. Кхорн: нуль-поле Cor.b×3 м на Cor.b раундов; Нургл: Toxic (2) / +PR абл. и лечение; Слаанеш: 1 ОБ восстановить руну в бою; Тзинч: запереть Феномен (+PR×3) / Прорыв (+PR×2) на PR+W.b+Cor.b м."
    }
  },
  "Summon Herd Spirits": {
    test: [{
      skill: ["forbiddenLore"],
      mod: -20,
      when: (a) => `Призыв Духов Стада (${Math.max(1, 30 - _charBonus(a, "wp") - _charBonus(a, "inf") - _corBonus(a))} ч, Daemons −20 / Warp −30, до 3 ритуалов): СУ предков (3=Минотавр, 5=Тролль, 8=Великан)`
    }]
  }
};

// ═════════════════════════════════════════════════════════════════════════════
// 2. ELITES_WAVE5_SPECS — структурированный реестр всех 17 элит Волны 5B
// ═════════════════════════════════════════════════════════════════════════════

export const ELITES_WAVE5_SPECS = Object.freeze({
  // ── 1. Следопыт (2/2 трейта + 6 талантов) ──────────────────────────────────
  pathfinder: Object.freeze({
    id: "pathfinder",
    group: "aeldari",
    name: "Следопыт",
    en: "Pathfinder",
    traits: Object.freeze(["Guerrilla / Партизан", "Raibh Ueserant / Ночь Наступает"]),
    talents: Object.freeze([
      "The Optimal Way", "Shock And Awe", "Technical Error",
      "Acupuncture", "Transience", "Starstrider"
    ]),
    derived(actor, out) {
      const hasGuerrilla = _hasItem(actor, /guerrilla|партизан/, ["trait"]);
      const hasNight = _hasItem(actor, /raibh\s+ueserant|ночь\s+наступает/, ["trait"]);
      if (hasGuerrilla) {
        out.ignoreTerrain = true;
        out.summaryChips.push("Партизан: ×2/×3 нарр. SPD, игнор ландшафта, следы −20 и Помеха");
      }
      if (hasNight) {
        const dos = _halfUp(_charBonus(actor, "per"));
        out.summaryChips.push(`Ночь Наступает: +${dos} СУ Stealth/сокрытие следов, Крит 1d5+1 из засады`);
      }
    },
    testMods(actor, { skillKey, charKey }) {
      const rows = [];
      const hasGuerrilla = _hasItem(actor, /guerrilla|партизан/, ["trait"]);
      const hasNight = _hasItem(actor, /raibh\s+ueserant|ночь\s+наступает/, ["trait"]);
      if (hasGuerrilla) {
        if (skillKey === "stealth" || skillKey === "survival") {
          rows.push(_makeModRow(
            `w5#pathfinder#guerrilla#${skillKey}`,
            "Партизан",
            "Партизан: в сложном ландшафте (лес, тропики, арктика, горы)",
            { adv: true, auto: false }
          ));
        }
        if (skillKey === "awareness") {
          rows.push(_makeModRow(
            "w5#pathfinder#guerrilla#sabotage",
            "Партизан",
            "Партизан: подготовка саботажа/диверсии (Awareness+10 → +3×СУ на следующий тест)",
            { mod: 10, auto: false }
          ));
        }
        if (skillKey === "commonLore" || skillKey === "scholasticLore" || skillKey === "forbiddenLore" || skillKey === "techUse") {
          rows.push(_makeModRow(
            `w5#pathfinder#guerrilla#id#${skillKey}`,
            "Партизан",
            "Партизан: опознание имперского вооружения, техники и геральдики (или ксеносов с FL+20)",
            { adv: true, auto: false }
          ));
        }
      }
      if (hasNight) {
        if (skillKey === "stealth") {
          const dos = _halfUp(_charBonus(actor, "per"));
          rows.push(_makeModRow(
            "w5#pathfinder#night#stealth",
            "Ночь Наступает",
            `Ночь Наступает: сокрытие следов и Stealth (+${dos} СУ)`,
            { deg: dos, auto: true }
          ));
        }
        if (skillKey === "techUse" || (!skillKey && charKey === "per")) {
          rows.push(_makeModRow(
            "w5#pathfinder#night#mask",
            "Ночь Наступает",
            "Ночь Наступает (Tech-Use(P)−10): замаскировать лазерный/сюрикенный выстрел под имперский",
            { mod: -10, auto: false }
          ));
        }
      }
      return rows;
    },
    attackMods(actor, ctx) {
      const fx = { critBonus: 0, ignoreNaturalArmour: false, ignoreTargetTb: false, notes: [] };
      const hasNight = _hasItem(actor, /raibh\s+ueserant|ночь\s+наступает/, ["trait"]);
      if (!ctx.isMelee && hasNight && ctx.fromAmbush && _isRangerRifle(ctx.weapon)) {
        fx.critBonus += 1;
        fx.notes.push("Ночь Наступает: выстрел вне видимости из Винтовки Рейнджера — Крит 1d5+1 даже без пробития брони");
      }
      const hasAcup = _hasItem(actor, /иглоукалывание|^acupuncture\s*$/i, ["talent"])
        && !_hasItem(actor, /акупунктура/, ["talent"]);
      if (!ctx.isMelee && hasAcup && _isNeedler(ctx.weapon)) {
        if (_isEyeOrNeckAim(ctx.aimTarget)) {
          fx.ignoreNaturalArmour = true;
          fx.ignoreTargetTb = true;
          fx.notes.push("Иглоукалывание (Шея/Глаз): игнорирует Natural Armour и T.b цели");
        } else if (_isJointAim(ctx.aimTarget)) {
          fx.ignoreNaturalArmour = true;
          fx.notes.push("Иглоукалывание (Сочленение): игнорирует Natural Armour цели");
        }
      }
      return fx;
    }
  }),

  // ── 2. Избранный Иши (3/3 трейта + 5 оставшихся талантов) ──────────────────
  chosenOfIsha: Object.freeze({
    id: "chosenOfIsha",
    group: "aeldari",
    name: "Избранный Иши",
    en: "Chosen of Isha",
    traits: Object.freeze([
      "The Healing Hand / Длань Исцеляющая",
      "Nature's Gift / Дар Природы",
      "Nurgle's Favorite / Любимец Нургла"
    ]),
    talents: Object.freeze([
      "The Unbroken Body", "Isha's Altar", "The Hand of Mercy",
      "The Aura of Eternal Life", "The Beacon of Hope"
    ]),
    derived(actor, out) {
      const f = _w5Flags(actor);
      const hasHeal = _hasItem(actor, /the\s+healing\s+hand|длань\s+исцеляющая/, ["trait"]);
      const hasNature = _hasItem(actor, /nature's\s+gift|дар\s+природы/, ["trait"]);
      const hasNurgle = _hasItem(actor, /nurgle's\s+favorite|любимец\s+нургла/, ["trait"]);
      const hasBeacon = _hasItem(actor, /the\s+beacon\s+of\s+hope|маяк\s+надежды/, ["talent"]);

      out.immuneCorruption = true;
      if (hasHeal) {
        out.summaryChips.push("Длань Исцеляющая: Первая помощь 2 хода, все Легко ранены, +1 Рана/СУ цели и себе, Биомантия через Medicae");
      }
      if (hasNature) {
        if (f.stationaryThisTurn) out.extraReactions += 1;
        out.summaryChips.push("Дар Природы: укрытие AP 8 (полн. д.), +1 Реакция без движения");
      }
      if (hasNurgle) {
        out.summaryChips.push("Любимец Нургла: психосилы игнорируют Daemonic (Демоны Нургла +20 к сопротивлению Биомантии)");
      }
      if (hasBeacon && f.beaconVowActive) {
        const ib = _charBonus(actor, "int");
        if (ib > 0) {
          for (const k of BASE_CHARS) out.charValueBonus[k] = (out.charValueBonus[k] || 0) + ib;
          out.summaryChips.push(`Маяк Надежды (Клятва мести): +${ib} ко всем характеристикам`);
        }
      }
    },
    testMods(actor, { skillKey }) {
      const rows = [];
      const hasHeal = _hasItem(actor, /the\s+healing\s+hand|длань\s+исцеляющая/, ["trait"]);
      const hasNature = _hasItem(actor, /nature's\s+gift|дар\s+природы/, ["trait"]);
      if (hasHeal && skillKey === "medicae") {
        rows.push(_makeModRow(
          "w5#isha#healingHand#disease",
          "Длань Исцеляющая",
          "Длань Исцеляющая (полд., Medicae−10): излечить сверхъестественную болезнь, забрав её себе без симптомов",
          { mod: -10, auto: false }
        ));
        rows.push(_makeModRow(
          "w5#isha#healingHand#passive",
          "Длань Исцеляющая",
          "Длань Исцеляющая: все цели Легко ранены, +1 Рана/СУ цели и себе, Биомантия через Medicae(I)",
          { mod: 0, auto: true, note: "Первая помощь 2 хода, без нетехн. анатомических штрафов." }
        ));
      }
      if (hasNature && (skillKey === "survival" || skillKey === "awareness")) {
        rows.push(_makeModRow(
          `w5#isha#natureGift#${skillKey}`,
          "Дар Природы",
          "Дар Природы: растущая флора помогает в следопытстве, охоте и ориентации",
          { mod: 0, auto: false, note: "Полн. д. — укрытие AP 8; без движения — +1 Реакция." }
        ));
      }
      return rows;
    },
    damageIn(actor, opts) {
      const res = { dmgReduce: 0, psyResistBonus: 0, fearReduce: 0, notes: [] };
      const hasBeacon = _hasItem(actor, /the\s+beacon\s+of\s+hope|маяк\s+надежды/, ["talent"]);
      if (hasBeacon) {
        res.fearReduce += 4;
        res.notes.push("Маяк Надежды: автопроход Страха от Демонов и игнор Daemonic Presence в ауре 10×I.b м");
      }
      if (opts?.fromDisease && _hasItem(actor, /the\s+healing\s+hand|длань\s+исцеляющая/, ["trait"])) {
        res.notes.push("Длань Исцеляющая: не страдает от симптомов поглощённых сверхъестественных болезней");
      }
      return res;
    }
  }),

  // ── 3. Принц Кхейна (оставшиеся 2/3 трейта + таланты без дубля Bloody Hands) ─
  princeOfKhaine: Object.freeze({
    id: "princeOfKhaine",
    group: "aeldari",
    name: "Принц Кхейна",
    en: "Prince of Khaine",
    traits: Object.freeze(["Thirst for War / Жажда Войны", "Khorne's Favorite / Любимец Кхорна"]),
    talents: Object.freeze([
      "The Harvest of Blood", "The Bloody Aura", "Lava Shell",
      "DESTROY! MURDER! WAR!", "The Young Prince", "The Eternal War"
    ]),
    derived(actor, out) {
      const f = _w5Flags(actor);
      const hasThirst = _hasItem(actor, /thirst\s+for\s+war|жажда\s+войны/, ["trait"]);
      const hasKhorne = _hasItem(actor, /khorne's\s+favorite|любимец\s+кхорна/, ["trait"]);
      const hasLava = _hasItem(actor, /lava\s+shell|лавовая\s+оболочка/, ["talent"]);
      const hasAura = _hasItem(actor, /the\s+bloody\s+aura|кровавая\s+аура/, ["talent"]);

      out.immuneCorruption = true;
      if (hasThirst) {
        out.ignoreTerrain = true;
        out.summaryChips.push("Жажда Войны: перм. Ярость, Метка Войны (переброс атак), Parry против Варпа/Мистики");
      }
      if (hasKhorne) {
        out.summaryChips.push("Любимец Кхорна: все атаки игнорируют Daemonic (Демоны Кхорна +20 Parry)");
      }
      if (hasLava) {
        out.armourAll += 3;
        out.naturalWarpArmour = Math.max(out.naturalWarpArmour, 3);
        out.summaryChips.push("Лавовая Оболочка: Natural Armour (3) вкл. против Warp Weapon, иммун. E(Fl), ½ прочего E");
      }
      if (hasAura && f.bloodyAuraActive !== false) {
        out.charValueBonus.s = (out.charValueBonus.s || 0) + 5;
        out.charValueBonus.t = (out.charValueBonus.t || 0) + 5;
        const dmgAdd = _halfUp(Math.max(_charBonus(actor, "ws"), _charBonus(actor, "bs")));
        out.summaryChips.push(`Кровавая Аура (10×S.b м): +5 S, +5 T, +${dmgAdd} Dmg, ×2 Обескровливание`);
      }
    },
    testMods(actor, { skillKey, charKey }) {
      const rows = [];
      const hasThirst = _hasItem(actor, /thirst\s+for\s+war|жажда\s+войны/, ["trait"]);
      if (hasThirst && (skillKey === "parry" || (!skillKey && charKey === "wp"))) {
        rows.push(_makeModRow(
          "w5#khaine#thirst#parryWarp",
          "Жажда Войны",
          "Жажда Войны: можно использовать Parry в тестах сопротивления Варпу и Мистике",
          { mod: 0, auto: false, note: "Вместо W на сопротивление Варпу и Мистике." }
        ));
      }
      return rows;
    },
    attackMods(actor, ctx) {
      const fx = {
        hitMod: 0, dmg: 0, pen: 0, targetEvadeMod: 0,
        ignoreDaemonic: false, shieldOverloadBonus: 0, notes: []
      };
      const hasThirst = _hasItem(actor, /thirst\s+for\s+war|жажда\s+войны/, ["trait"]);
      const hasKhorne = _hasItem(actor, /khorne's\s+favorite|любимец\s+кхорна/, ["trait"]);
      const hasDestroy = _hasItem(actor, /destroy!\s*murder!\s*war!|разрушай!\s*убивай!\s*война!/, ["talent"]);
      const hasYoung = _hasItem(actor, /the\s+young\s+prince|юный\s+принц/, ["talent"]);
      const hasAura = _hasItem(actor, /the\s+bloody\s+aura|кровавая\s+аура/, ["talent"]);
      const f = _w5Flags(actor);

      if (hasKhorne) {
        fx.ignoreDaemonic = true;
        fx.notes.push("Любимец Кхорна: атака игнорирует демоническую природу цели (Daemonic)");
      }
      if (hasThirst && ctx.isMelee && (ctx.rofMode === "allout" || ctx.rofMode === "fullatk")) {
        fx.notes.push("Жажда Войны (Полная Атака): при пробитии цель тестирует W−10 или получает Метку Войны (переброс атак, +2 Обескровливания)");
      }
      if (hasAura && f.bloodyAuraActive !== false) {
        const add = _halfUp(Math.max(_charBonus(actor, "ws"), _charBonus(actor, "bs")));
        if (add > 0) {
          fx.dmg += add;
          fx.notes.push(`Кровавая Аура: +${add} Dmg`);
        }
      }
      if (hasDestroy && ctx.isMelee && !ctx.toggles.includes("DESTROY! MURDER! WAR!")) {
        const sb = _charBonus(actor, "s");
        const wsb = _charBonus(actor, "ws");
        fx.shieldOverloadBonus += sb + wsb;
        if (ctx.targetIsVehicle || ctx.targetIsCover) {
          fx.dmg += sb;
          fx.pen += sb;
          fx.notes.push(`РАЗРУШАЙ! УБИВАЙ! ВОЙНА!: ×2 S.b (+${sb} Dmg) и −${sb} AP техники/укрытия`);
        }
      }
      if (hasYoung && ctx.isMelee) {
        fx.notes.push("Юный Принц: врагам −20 на избегание огня от рукопашных атак");
      }
      return fx;
    },
    damageIn(actor, opts) {
      const res = { dmgReduce: 0, psyResistBonus: 0, fearReduce: 0, immuneFire: false, halfEnergy: false, warpArmour: 0, notes: [] };
      const hasLava = _hasItem(actor, /lava\s+shell|лавовая\s+оболочка/, ["talent"]);
      if (hasLava) {
        res.warpArmour = 3;
        const dt = _norm(opts?.damageType);
        const sub = _norm(opts?.subtype);
        if (sub === "fl" || dt === "flame" || dt === "fire") {
          res.immuneFire = true;
          res.notes.push("Лавовая Оболочка: иммунитет к E(Fl) урону");
        } else if (dt === "energy" || dt === "e") {
          res.halfEnergy = true;
          const raw = Number(opts?.incomingDamage) || 0;
          if (raw > 0) res.dmgReduce += Math.floor(raw / 2);
          res.notes.push("Лавовая Оболочка: E урон от прочих источников снижен вдвое");
        }
      }
      return res;
    }
  }),

  // ── 4. Архонт (3 оставшихся таланта) ───────────────────────────────────────
  archon: Object.freeze({
    id: "archon",
    group: "drukhari",
    name: "Архонт",
    en: "Archon",
    traits: Object.freeze(["Old Feelings / Старые Ощущения", "Lord of the Spires of Commoragh / Владыка Шпилей Комморага"]),
    talents: Object.freeze(["Ascension of Weapon", "Fight, Die In My Name!", "Devious Mind"]),
    derived(actor, out) {
      if (_hasItem(actor, /ascension\s+of\s+weapon|возвышение\s+оружия/, ["talent"])) {
        out.summaryChips.push(`Возвышение Оружия: до ${_thirdUp(_charBonus(actor, "inf"))} Оружий Наследия (Inf вместо Cor)`);
      }
      if (_hasItem(actor, /fight,\s*die\s+in\s+my\s+name|в\s+бой!\s*умрите\s+во\s+имя\s+меня/, ["talent"])) {
        out.summaryChips.push(`В Бой! Умрите Во Имя Меня!: Command(Inf)−30 → Fearless и +${_charBonus(actor, "inf")} подчинённым`);
      }
      if (_hasItem(actor, /devious\s+mind|коварный\s+ум/, ["talent"])) {
        out.summaryChips.push(`Коварный Ум: чует ОС/ОБ в ${_charBonus(actor, "inf")} м (Inf+0 отмена); в 3 м блок траты ОС/ОБ`);
      }
    },
    testMods() {
      // Fight, Die In My Name! и Devious Mind подключены через ELITE_TALENTS_WAVE5 → TALENT_MECH (без двойного счёта).
      return [];
    }
  }),

  // ── 5. Ночной Демон (Shimmering Bodies, Freeze the Blood) ──────────────────
  nightFiend: Object.freeze({
    id: "nightFiend",
    group: "drukhari",
    name: "Ночной Демон",
    en: "Night Fiend",
    traits: Object.freeze(["Chosen One of Darkness / Избранник Тьмы", "Tribe Leader / Лидер Племени"]),
    talents: Object.freeze(["Shimmering Bodies", "Freeze the Blood"]),
    derived(actor, out) {
      if (_hasItem(actor, /shimmering\s+bodies|мерцающие\s+тела/, ["talent"])) {
        out.summaryChips.push(`Мерцающие Тела: Слабый Свет = Тьма для уворота (до ${_charBonus(actor, "fel")} Мандрагор)`);
      }
      if (_hasItem(actor, /freeze\s+the\s+blood|заморозить\s+кровь/, ["talent"])) {
        out.summaryChips.push("Заморозить Кровь: попадание в ближнем бою → T−20, ½ AP ▼, без T.b vs I/Мерц. Сталь, +1 Усталость/ход");
      }
    },
    testMods() {
      // Shimmering Bodies подключён через ELITE_TALENTS_WAVE5 → TALENT_MECH (без двойного счёта).
      return [];
    },
    attackMods(actor, ctx) {
      const fx = { notes: [] };
      if (ctx.isMelee && _hasItem(actor, /freeze\s+the\s+blood|заморозить\s+кровь/, ["talent"])) {
        fx.notes.push("Заморозить Кровь: цель проходит T−20 (холод) или на Провалы Раундов теряет T.b vs I/Мерц. Сталь, ½ AP ▼ и +1 Усталость/ход");
      }
      return fx;
    }
  }),

  // ── 6. Избиратель Плоти (Dark Surgery, Berten-Zhar, Dissection, Devouring of Life) ─
  fleshPicker: Object.freeze({
    id: "fleshPicker",
    group: "drukhari",
    name: "Избиратель Плоти",
    en: "Flesh Picker",
    traits: Object.freeze(["Dark Surgery / Тёмная Хирургия", "Berten-Zhar / Тело Смерти"]),
    talents: Object.freeze(["Dissection", "Devouring of Life"]),
    derived(actor, out) {
      if (_hasItem(actor, /dark\s+surgery|темная\s+хирургия/, ["trait"])) {
        out.summaryChips.push(`Тёмная Хирургия (R урон): цепочка Medicae(I) −10/−20/−20/−30 (Крит +${_unnatural(actor, "int")} до 8/7)`);
      }
      if (_hasItem(actor, /berten-?zhar|тело\s+смерти/, ["trait"])) {
        out.summaryChips.push(`Бертен-Жар: +1 к Крит. Эффекту, +${_charBonus(actor, "int")} к Экстремальному урону`);
      }
      if (_hasItem(actor, /devouring\s+of\s+life|поглощение\s+жизни/, ["talent"])) {
        out.summaryChips.push("Поглощение Жизни: Крит R в 25 м (W+20) → урон = Крит и лечение Крит+3; смерть в 5 м → +W.b Ран");
      }
    },
    testMods(actor, { skillKey }) {
      const rows = [];
      if (skillKey === "medicae" && _hasItem(actor, /dark\s+surgery|темная\s+хирургия/, ["trait"])) {
        rows.push(_makeModRow("w5#fleshPicker#surgery1", "Тёмная Хирургия", "Тёмная Хирургия (шаг 1, R попадание): +СУ к урону", { mod: -10, auto: false }));
        rows.push(_makeModRow("w5#fleshPicker#surgery2", "Тёмная Хирургия", "Тёмная Хирургия (шаг 2/3, R попадание): +СУ к кубу / Экстр. → Крит 1d5+1", { mod: -20, auto: false }));
        rows.push(_makeModRow("w5#fleshPicker#surgery4", "Тёмная Хирургия", `Тёмная Хирургия (шаг 4, Крит): +${_unnatural(actor, "int")} к Криту (до 8 / 7 голова)`, { mod: -30, auto: false }));
      }
      return rows;
    },
    attackMods(actor, ctx) {
      const fx = { critBonus: 0, hitMod: 0, notes: [] };
      if (ctx.isMelee && _hasItem(actor, /berten-?zhar|тело\s+смерти/, ["trait"]) && _isBertenZhar(ctx.weapon)) {
        fx.critBonus += 1;
        fx.notes.push(`Бертен-Жар: +1 к Крит. Эффекту и +${_charBonus(actor, "int")} к Экстремальному урону`);
      }
      if (_hasItem(actor, /dark\s+surgery|темная\s+хирургия/, ["trait"]) && _isRendingWeapon(ctx.weapon)) {
        fx.notes.push("Тёмная Хирургия (R урон): после щитов доступна цепочка тестов Medicae(I) −10/−20/−20/−30");
      }
      if (ctx.isMelee && _hasItem(actor, /dissection|рассечение/, ["talent"]) && _isSword(ctx.weapon) && _isJointAim(ctx.aimTarget)) {
        // +10 к сочленению уже задан в ELITE_TALENTS_WAVE5["Dissection"].aim.joint (без двойного счёта).
        fx.notes.push("Рассечение (2р меч в сочленение): +10 к сочленению, вместо урона Крит R 1d5−4 + ⌊урон/3⌋ (до 1d5+4)");
      }
      return fx;
    }
  }),

  // ── 7. Скорбные Пасти (Mark of Revenge, The Time Has Come, Whisper, Fear Incarnate) ─
  mournfulMaws: Object.freeze({
    id: "mournfulMaws",
    group: "drukhari",
    name: "Скорбные Пасти",
    en: "Mournful Maws",
    traits: Object.freeze(["Mark of Revenge / Метка Мести", "The Time Has Come / Время Пришло"]),
    talents: Object.freeze(["Whisper of Death", "Fear Incarnate"]),
    derived(actor, out) {
      const f = _w5Flags(actor);
      const hasMark = _hasItem(actor, /mark\s+of\s+revenge|метка\s+мести/, ["trait"]);
      const hasTime = _hasItem(actor, /the\s+time\s+has\s+come|время\s+пришло/, ["trait"]);
      const fearRanks = Math.min(3, _countItem(actor, /fear\s+incarnate|воплощение\s+страха/, ["talent"]));
      if (hasMark) {
        const cap = Math.max(1, _thirdUp(_charBonus(actor, "inf")));
        out.markOfRevengeLimit = cap;
        out.summaryChips.push(`Метка Мести: до ${cap} целей, +20 к Проклятиям через Occult (игнор чистоты души)`);
      }
      if (hasTime) {
        if (f.timeHasComeActive) out.fearDelta += 1;
        out.summaryChips.push("Время Пришло (500 м до цели Метки): гасит свет в 100 м, Fear (1), Unnatural Senses (500)");
      }
      if (fearRanks > 0) {
        if (f.timeHasComeActive || f.markOfRevengeActive) out.fearDelta += fearRanks;
        out.summaryChips.push(`Воплощение Страха (${fearRanks}): Fear +${fearRanks} против цели Метки Мести`);
      }
    },
    testMods(actor, { skillKey, spec }) {
      const rows = [];
      const hasMark = _hasItem(actor, /mark\s+of\s+revenge|метка\s+мести/, ["trait"]);
      if (hasMark && (skillKey === "ritual" || (skillKey === "scholasticLore" && (!spec || specialtyMatches(spec, "Occult"))))) {
        rows.push(_makeModRow(
          "w5#maws#markOfRevenge",
          "Метка Мести",
          "Метка Мести: Проклятие цели через Occult (игнор иммунитета душ, Daemonic вместо Cor.b/Inf.b)",
          { mod: 20, auto: false }
        ));
      }
      return rows;
    }
  }),

  // ── 8. Длань Архонта (оставшиеся: Equalize outnumbered, Elixicant, Kabalite Agent) ─
  handOfTheArchon: Object.freeze({
    id: "handOfTheArchon",
    group: "drukhari",
    name: "Длань Архонта",
    en: "Hand of the Archon",
    traits: Object.freeze(["Equalize The Odds / Уравнивание Шансов"]),
    talents: Object.freeze(["Elixicant", "Kabalite Agent"]),
    derived(actor, out) {
      if (_hasItem(actor, /elixicant|эликсикант/, ["talent"])) {
        const toxRed = _thirdUp(_charBonus(actor, "int"));
        out.toxicReduce = Math.max(out.toxicReduce, toxRed);
        out.summaryChips.push(`Эликсикант: иммун. обычным болезням (+20 прочим), Toxic −${toxRed}, −1 ступень ран, 3 Раны/сутки`);
      }
      if (_hasItem(actor, /kabalite\s+agent|агент\s+кабалит/, ["talent"])) {
        out.summaryChips.push("Агент Кабалит: +1d5 СУ к командованию Архисибарита, переброс приказа, I/F/Peer посланника");
      }
      const f = _w5Flags(actor);
      if (_hasItem(actor, /equalize\s+the\s+odds|уравнивание\s+шансов/, ["trait"])) {
        const enemies = Math.max(0, Number(f.outnumberedEnemies) || 0);
        const cap = Math.max(1, Number(f.commanderFelBonus) || _charBonus(actor, "fel"));
        const bonus = Math.min(cap, enemies);
        if (bonus > 0) out.summaryChips.push(`Уравнивание Шансов: +${bonus} ко всем тестам (численное превосходство врага)`);
      }
    },
    testMods(actor, { skillKey, charKey }) {
      const rows = [];
      const f = _w5Flags(actor);
      if (_hasItem(actor, /equalize\s+the\s+odds|уравнивание\s+шансов/, ["trait"])) {
        const enemies = Math.max(0, Number(f.outnumberedEnemies) || 0);
        const cap = Math.max(1, Number(f.commanderFelBonus) || _charBonus(actor, "fel"));
        const bonus = Math.min(cap, enemies);
        if (bonus > 0 && (skillKey || charKey)) {
          rows.push(_makeModRow(
            "w5#handArchon#equalizeOutnumbered",
            "Уравнивание Шансов",
            `Уравнивание Шансов: численный перевес врага (+1/враг или 2 Магн., кап ${cap})`,
            { mod: bonus, auto: true }
          ));
        }
      }
      return rows;
    },
    damageIn(actor, opts) {
      const res = { dmgReduce: 0, psyResistBonus: 0, fearReduce: 0, toxicReduce: 0, notes: [] };
      if (_hasItem(actor, /elixicant|эликсикант/, ["talent"])) {
        const toxRed = _thirdUp(_charBonus(actor, "int"));
        res.toxicReduce = toxRed;
        if (opts?.toxicRating > 0) {
          res.notes.push(`Эликсикант: рейтинг Toxic снижен на −${toxRed} (⅓ I.b ▲)`);
        }
      }
      return res;
    }
  }),

  // ── 9. Лорд-Дискордант (5/7 оставшихся трейтов/талантов) ───────────────────
  lordDiscordant: Object.freeze({
    id: "lordDiscordant",
    group: "chaos",
    name: "Лорд-Дискордант",
    en: "Lord Discordant",
    traits: Object.freeze([
      "Machine Spirit Thief / Вор Духов Машины",
      "Corrupted Noosphere / Порченная Ноосфера",
      "Daemonic Uplink / Демоническое Подключение"
    ]),
    talents: Object.freeze(["Hellbound", "Tortured Spirit"]),
    derived(actor, out) {
      const ib = _charBonus(actor, "int");
      const halfI = Math.floor(_charTotal(actor, "int") / 2);
      if (_hasItem(actor, /machine\s+spirit\s+thief|вор\s+духов\s+машины/, ["trait"])) {
        out.summaryChips.push(`Вор Духов Машины (верхом, ${halfI} м): духи при уничтожении техники/Machine → ремонт +1d5 / луч 2d5 / Blast(3) / Haywire(3)`);
      }
      if (_hasItem(actor, /corrupted\s+noosphere|порченн[а-яё]*\s+ноосфера/, ["trait"])) {
        out.summaryChips.push(`Порченная Ноосфера (${ib} м): вражеские техножрецы ×2 цена Техночудес, +2 Когниции Процессов (+1 Когниция Лорду при 0)`);
      }
      if (_hasItem(actor, /daemonic\s+uplink|демоническое\s+подключение/, ["trait"])) {
        out.summaryChips.push(`Демоническое Подключение (${ib} м, 2 Когниции): передать свои WS/BS/I/P демонической машине`);
      }
      if (_hasItem(actor, /hellbound|адосвязанный/, ["talent"])) {
        out.summaryChips.push(`Адосвязанный: до ${_halfUp(_charBonus(actor, "wp"))} машин с рунами связывания (WS/BS/A демона)`);
      }
    },
    testMods(actor, { skillKey, charKey }) {
      const rows = [];
      if (_hasItem(actor, /daemonic\s+uplink|демоническое\s+подключение/, ["trait"]) && (skillKey === "techUse" || (!skillKey && charKey === "int"))) {
        rows.push(_makeModRow(
          "w5#discordant#uplink",
          "Демоническое Подключение",
          `Демоническое Подключение (2 Когниции, ${_charBonus(actor, "int")} м): дружественная демоническая машина использует WS/BS/I/P Лорда`,
          { mod: 0, auto: false }
        ));
      }
      return rows;
    },
    attackMods(actor, ctx) {
      const fx = { notes: [] };
      if (_hasItem(actor, /machine\s+spirit\s+thief|вор\s+духов\s+машины/, ["trait"]) && ctx.targetIsVehicle) {
        const minSpirits = Math.max(1, Math.floor(_charBonus(actor, "int") / 3));
        fx.notes.push(`Вор Духов Машины: при уничтожении техники верхом получает max(Размер, ${minSpirits}) украденных духов`);
      }
      return fx;
    }
  }),

  // ── 10. Кузнец Крови (5/7 оставшихся трейтов/талантов) ─────────────────────
  bloodsmith: Object.freeze({
    id: "bloodsmith",
    group: "chaos",
    name: "Кузнец Крови",
    en: "Bloodsmith",
    traits: Object.freeze(["Ring of Blood / Кольцо Крови"]),
    talents: Object.freeze(["Bound by Blood", "Daemon Plate", "Unforge", "Blood Shield"]),
    derived(actor, out) {
      const f = _w5Flags(actor);
      if (_hasItem(actor, /ring\s+of\s+blood|кольцо\s+крови/, ["trait"])) {
        out.summaryChips.push("Кольцо Крови: автоуспех Демонического Владычества против порабощённых демонов, выбор свойств оружия, двойное вселение (8 ч)");
      }
      if (_hasItem(actor, /daemon\s+plate|демонические\s+латы/, ["talent"])) {
        const dWp = Math.max(0, Number(f.daemonPlateWp) || 0);
        if (dWp > 0) {
          out.charBonus.s = (out.charBonus.s || 0) + dWp;
          out.charBonus.ag = (out.charBonus.ag || 0) + dWp;
          out.charBonus.t = (out.charBonus.t || 0) + dWp;
          out.summaryChips.push(`Демонические Латы (демон W.b ${dWp}): Daemonic (${dWp}), Unnatural S/A (+${dWp}), иммунитет к Haywire`);
        } else {
          out.summaryChips.push("Демонические Латы: вселение демона в полный доспех (Daemonic, Unn. S/A = W.b демона, иммун. Haywire)");
        }
      }
      if (_hasItem(actor, /blood\s+shield|кровавый\s+щит/, ["talent"])) {
        const dWp = Math.max(0, Number(f.daemonWeaponWp) || 0);
        if (dWp > 0) out.ablativeMax = Math.max(out.ablativeMax, dWp * 2);
        out.summaryChips.push(`Кровавый Щит: убийство демоническим оружием → +W.b аблативных Ран (кап 2×W.b${dWp ? ` = ${dWp * 2}` : ""})`);
      }
    },
    testMods(actor, { skillKey, charKey }) {
      const rows = [];
      if (_hasItem(actor, /ring\s+of\s+blood|кольцо\s+крови/, ["trait"]) && (skillKey === "forbiddenLore" || (!skillKey && charKey === "wp"))) {
        rows.push(_makeModRow(
          "w5#bloodsmith#ringOfBlood",
          "Кольцо Крови",
          "Кольцо Крови: автоматический успех Демонического Владычества против порабощённых демонов",
          { mod: 0, adv: true, auto: false }
        ));
      }
      return rows;
    },
    attackMods(actor, ctx) {
      const fx = { dmg: 0, pen: 0, notes: [] };
      const f = _w5Flags(actor);
      if (ctx.isMelee && _hasItem(actor, /ring\s+of\s+blood|кольцо\s+крови/, ["trait"]) && _isDaemonWeapon(ctx.weapon)) {
        const secondWp = Math.max(0, Number(f.secondDaemonWp) || 0);
        if (secondWp > 0) {
          fx.dmg += secondWp;
          fx.pen += secondWp;
          fx.notes.push(`Кольцо Крови (второй демон, 8 ч): +${secondWp} Dmg и +${secondWp} Pen`);
        }
      }
      if (ctx.isMelee && _hasItem(actor, /blood\s+shield|кровавый\s+щит/, ["talent"]) && _isDaemonWeapon(ctx.weapon)) {
        fx.notes.push("Кровавый Щит: убийство этим оружием даёт +W.b демона аблативных Ран (до 2×W.b)");
      }
      return fx;
    }
  }),

  // ── 11. Герольд (5/8 оставшихся трейтов/талантов) ──────────────────────────
  herald: Object.freeze({
    id: "herald",
    group: "chaos",
    name: "Герольд",
    en: "Herald",
    traits: Object.freeze(["Delegate / Делегат", "Noblesse Oblige / Благородство Обязывает"]),
    talents: Object.freeze(["Tip Of The Spear", "Stand Your Ground", "Greater Herald"]),
    derived(actor, out) {
      if (_hasItem(actor, /delegate|делегат/, ["trait"])) {
        out.summaryChips.push("Делегат: использует Inf, таланты Inf и Peer члена банды по геральдике на броне");
      }
      if (_hasItem(actor, /noblesse\s+oblige|благородство\s+обязывает/, ["trait"])) {
        out.summaryChips.push("Благородство Обязывает: Крит. Провал −1 ОБ; провал Страха/Подавления отключает архетип до конца сцены");
      }
      if (_hasItem(actor, /stand\s+your\s+ground|ни\s+шагу\s+назад/, ["talent"])) {
        out.summaryChips.push(`Ни Шагу Назад (стяг в ${_charBonus(actor, "wp") * 2} м): Преимущество Страх/Шок/Паника/Подавление, Command +20`);
      }
    },
    testMods(actor, { skillKey, charKey }) {
      const rows = [];
      if (_hasItem(actor, /delegate|делегат/, ["trait"]) && (skillKey === "commerce" || (!skillKey && charKey === "inf"))) {
        rows.push(_makeModRow(
          "w5#herald#delegate",
          "Делегат",
          "Делегат: переговоры/реквизиция/торговля с Inf и Peer члена банды, чью геральдику носит",
          { mod: 0, auto: false }
        ));
      }
      if (_hasItem(actor, /noblesse\s+oblige|благородство\s+обязывает/, ["trait"]) && !skillKey && charKey === "wp") {
        rows.push(_makeModRow(
          "w5#herald#noblesse",
          "Благородство Обязывает",
          "Благородство Обязывает (если оплошность никто не видел): W+0, чтобы избежать потери ОБ / бонусов",
          { mod: 0, auto: false }
        ));
      }
      return rows;
    }
  }),

  // ── 12. Чернокнижник (5/9 оставшихся трейтов/талантов) ─────────────────────
  warlockChaos: Object.freeze({
    id: "warlockChaos",
    group: "chaos",
    name: "Чернокнижник",
    en: "Warlock",
    traits: Object.freeze(["Dark Arts / Тёмные Искусства"]),
    talents: Object.freeze(["Cannibal Mage", "Final Echo", "Listener", "Silent Student"]),
    derived(actor, out) {
      if (_hasItem(actor, /dark\s+arts|темные\s+искусства/, ["trait"])) {
        const cap = _corBonus(actor);
        out.psyPrCap = cap;
        out.summaryChips.push(`Тёмные Искусства: PR ≤ Cor.b (${cap}), Связанный, только Пути Силы (без доп. штрафов Парии)`);
      }
      if (_hasItem(actor, /cannibal\s+mage|маг-?каннибал/, ["talent"])) {
        out.summaryChips.push(`Маг-Каннибал: орган жертвы → ${_charBonus(actor, "t") * 2} Ходов без ограничений Тёмных Искусств`);
      }
      if (_hasItem(actor, /final\s+echo|последнее\s+эхо/, ["talent"])) {
        out.summaryChips.push(`Последнее Эхо: после Жертвы → ${_charBonus(actor, "wp")} Ходов без ограничений Тёмных Искусств`);
      }
    },
    testMods(actor, { skillKey }) {
      const rows = [];
      if (skillKey === "psyniscience" && _hasItem(actor, /dark\s+arts|темные\s+искусства/, ["trait"])) {
        rows.push(_makeModRow(
          "w5#warlock#darkArts#detect",
          "Тёмные Искусства",
          "Тёмные Искусства: засекание психосил Чернокнижника (+40 / +20 при Occult+30 / +0 при Mastery)",
          { mod: 0, auto: false }
        ));
      }
      return rows;
    }
  }),

  // ── 13. Малагра (4/10 оставшихся трейтов/талантов) ─────────────────────────
  malagra: Object.freeze({
    id: "malagra",
    group: "chaos",
    name: "Малагра",
    en: "Malagra",
    traits: Object.freeze(["Digital Ghost / Цифровой Призрак", "Paragon Coil / Совершенная Катушка"]),
    talents: Object.freeze(["Prescontax", "Iovex"]),
    derived(actor, out) {
      const f = _w5Flags(actor);
      if (_hasItem(actor, /digital\s+ghost|цифровой\s+призрак/, ["trait"])) {
        out.summaryChips.push("Цифровой Призрак: Stealth(P)+0 вычитает СУ из вражеского Ноосферного Сканирования");
      }
      if (_hasItem(actor, /paragon\s+coil|совершенная\s+катушка/, ["trait"])) {
        const halfP = _halfUp(_charTotal(actor, "per"));
        const halfPb = _halfUp(_charBonus(actor, "per"));
        if (f.paragonCoilActive) {
          out.charValueBonus.int = (out.charValueBonus.int || 0) + halfP;
          out.summaryChips.push(`Совершенная Катушка (активна): +${halfP} I (+${halfPb} I.b) для Техночудес`);
        } else {
          out.summaryChips.push(`Совершенная Катушка (1 заряд): +${halfP} I / +${halfPb} I.b для Техночудес; Best.Q импланты (+10)`);
        }
      }
      if (_hasItem(actor, /iovex|йовекс/, ["talent"])) {
        out.summaryChips.push(`Йовекс (при Катушке): Люминен +1d10 Dmg, +${_halfUp(_charBonus(actor, "per"))} Pen (автопровал Компенсатора)`);
      }
    },
    testMods(actor, { skillKey, charKey }) {
      const rows = [];
      if (_hasItem(actor, /digital\s+ghost|цифровой\s+призрак/, ["trait"]) && (skillKey === "stealth" || (!skillKey && charKey === "per"))) {
        rows.push(_makeModRow(
          "w5#malagra#digitalGhost",
          "Цифровой Призрак",
          "Цифровой Призрак (Stealth через P): вычесть СУ из вражеского Ноосферного Сканирования",
          { mod: 0, auto: false }
        ));
      }
      if (_hasItem(actor, /paragon\s+coil|совершенная\s+катушка/, ["trait"]) && skillKey === "techUse") {
        rows.push(_makeModRow(
          "w5#malagra#paragonCoilBest",
          "Совершенная Катушка",
          "Совершенная Катушка (Best.Q Люминен/Маглев/Ферромагн./Гаста Нумерика): связанные тесты",
          { mod: 10, auto: false }
        ));
      }
      return rows;
    },
    attackMods(actor, ctx) {
      const fx = { bonusDice: 0, pen: 0, notes: [] };
      const f = _w5Flags(actor);
      if (f.paragonCoilActive && !ctx.toggles.includes("Iovex") && _hasItem(actor, /iovex|йовекс/, ["talent"]) && _isLuminen(ctx.weapon)) {
        const pen = _halfUp(_charBonus(actor, "per"));
        fx.bonusDice += 1;
        fx.pen += pen;
        fx.notes.push(`Йовекс (Совершенная Катушка): +1d10 Dmg, +${pen} Pen для Люминен (автопровал Компенсатора)`);
      }
      return fx;
    }
  }),

  // ── 14. Крылатый Ужас (Повелители Ночи — 8/11 оставшихся) ──────────────────
  wingedTerror: Object.freeze({
    id: "wingedTerror",
    group: "nightlords",
    name: "Крылатый Ужас",
    en: "Winged Terror",
    traits: Object.freeze(["Небесная Охота"]),
    talents: Object.freeze([
      "Talon Dive", "Torn Shadows", "Pack of Wings", "Carry Off",
      "Sanguine Sight", "Warp Hunger", "Lord of the Skies", "Storm of Talons"
    ]),
    derived(actor, out) {
      if (_hasItem(actor, /небесная\s+охота/, ["trait"])) {
        out.summaryChips.push("Небесная Охота: 3 эшелона (Высота 10+ м → стрельба −10, Пике +10); Визг Крылатого Fear (1) −10 в 10 м");
      }
      if (_hasItem(actor, /pack\s+of\s+wings|крылатая\s+стая/, ["talent"])) {
        out.flyerMod += 2;
        out.summaryChips.push("Крылатая Стая: союзным Рапторам/Ужасам в КП +2 Flyer и +5 м к радиусу Визга");
      }
      if (_hasItem(actor, /sanguine\s+sight|кровавый\s+взор/, ["talent"])) {
        out.summaryChips.push("Кровавый Взор: без штрафов дыма/тумана/пыли; первый взгляд в ближнем бою Fear (1) → −20 Парирования");
      }
      if (_hasItem(actor, /warp\s+hunger|жажда\s+варпа/, ["talent"])) {
        out.summaryChips.push(`Жажда Варпа: убийство в ближнем бою → св. д. Варп-Рывок ${_charBonus(actor, "ag") * 2} м`);
      }
    },
    attackMods(actor, ctx) {
      const fx = { hitMod: 0, bonusDice: 0, targetEvadeMod: 0, ignoreCover: false, notes: [] };
      const hasAerial = _hasItem(actor, /небесная\s+охота/, ["trait"]);
      const hasSanguine = _hasItem(actor, /sanguine\s+sight|кровавый\s+взор/, ["talent"]);
      const hasTalonDive = _hasItem(actor, /talon\s+dive|пике\s+когтей/, ["talent"]);
      if (hasAerial && ctx.isMelee && ctx.fromHighAltitude && ctx.rofMode === "charge") {
        fx.hitMod += 10;
        fx.notes.push("Небесная Охота (Пике с Высоты 10+ м): +10 к попаданию (не заметившая цель не может Избегать)");
        if (hasTalonDive && !ctx.toggles.includes("nl#wt-talon")) {
          fx.bonusDice += 1;
          fx.notes.push("Пике Когтей: +1d10 урона первого попадания");
        }
      }
      if (hasSanguine) {
        fx.ignoreCover = true;
        fx.notes.push("Кровавый Взор: игнорирует штрафы дыма, тумана и пыли");
      }
      return fx;
    },
    damageIn(actor, opts) {
      const res = { dmgReduce: 0, psyResistBonus: 0, fearReduce: 0, notes: [] };
      const f = _w5Flags(actor);
      if (_hasItem(actor, /небесная\s+охота/, ["trait"]) && f.altitude === "high" && opts?.isRanged) {
        res.notes.push("Небесная Охота (Высота 10+ м): стрельба по Крылатому Ужасу получает штраф −10");
      }
      return res;
    }
  }),

  // ── 15. Отряд Ужаса (Повелители Ночи — 7/11 оставшихся без дубля NL boot) ──
  terrorSquad: Object.freeze({
    id: "terrorSquad",
    group: "nightlords",
    name: "Отряд Ужаса",
    en: "Terror Squad",
    traits: Object.freeze(["Отсроченная Казнь и Кровавая Ладонь", "Ремесло Палача"]),
    talents: Object.freeze([
      "Headsman", "Skin-Taker", "Faceless", "Maimer",
      "Head Hunter", "Last Words", "Butcher's Encore", "Mark of the Bloody Hand"
    ]),
    derived(actor, out) {
      const f = _w5Flags(actor);
      if (_hasItem(actor, /faceless|безликий/, ["talent"])) {
        if (f.facelessActive) out.fearDelta += 1;
        out.summaryChips.push("Безликий (1/сцена, сорвать шлем): Fear +1 (до 2), провалившие Страх −10 рукопашная и W+0 на Натиск");
      }
      if (_hasItem(actor, /butcher's\s+encore|повтор\s+палача/, ["talent"])) {
        out.summaryChips.push("Повтор Палача: до 2 доп. Стандартных атак за Полезность по беспомощной/оглушённой/подавленной цели");
      }
      if (_hasItem(actor, /mark\s+of\s+the\s+bloody\s+hand|печать\s+кровавой\s+ладони/, ["talent"])) {
        out.summaryChips.push("Печать Кровавой Ладони (2 Полезности): квартал/корабль — старт Ужаса 3, Страх (1) −10");
      }
    },
    attackMods(actor, ctx) {
      const fx = { critBonus: 0, notes: [] };
      if (ctx.isMelee && ctx.targetImpaired && !ctx.toggles.includes("nl#ts-maimer") && _hasItem(actor, /maimer|калечащий/, ["talent"])) {
        fx.critBonus += 1;
        fx.notes.push("Калечащий (Maimer): +1 к Крит. Эффекту по цели Врасплох/Оглушённой/Подавленной/в Страхе");
      }
      if (ctx.isMelee && ctx.targetImpaired && _hasItem(actor, /butcher's\s+encore|повтор\s+палача/, ["talent"])) {
        fx.notes.push("Повтор Палача: если цель выжила — за 1 Полезность немедленная Стандартная атака (до 2/Ход)");
      }
      return fx;
    }
  }),

  // ── 16. Ассасин Культа Смерти (Master of Evasion, Death Dealer) ────────────
  deathCultAssassin: Object.freeze({
    id: "deathCultAssassin",
    group: "deathcult",
    name: "Ассасин Культа Смерти",
    en: "Death Cult Assassin",
    traits: Object.freeze(["Dance of Death / Танец Смерти"]),
    talents: Object.freeze(["Master of Evasion", "Death Dealer"]),
    derived(actor, out) {
      if (_hasItem(actor, /master\s+of\s+evasion|мастер\s+уклонения/, ["talent"])) {
        const ok = _hasLightShroud(actor);
        out.summaryChips.push(
          ok
            ? `Мастер Уклонения (Лёгкий Покров): 2 Реакции → авто-Уклонение с ${_charBonus(actor, "ag")} СУ и Скользящий Шаг до SPD м`
            : "Мастер Уклонения: отключён (нарушен Лёгкий Покров)"
        );
      }
      if (_hasItem(actor, /death\s+dealer|торговец\s+смертью/, ["talent"])) {
        out.summaryChips.push("Торговец Смертью (1/Раунд): выбор Крита 1–5 при Экстр. уроне; 1 ОБ перенос Крита в др. локацию");
      }
    },
    attackMods(actor, ctx) {
      const fx = { notes: [] };
      if ((ctx.isMelee || ctx.closeContact) && _hasItem(actor, /death\s+dealer|торговец\s+смертью/, ["talent"])) {
        fx.notes.push("Торговец Смертью (1/Раунд): при Экстремальном уроне выбор 1–5 вместо 1d5; 1 ОБ переносит Крит в Голову/Торс/Руку/Ногу");
      }
      return fx;
    }
  }),

  // ── 17. Шаман Зверолюдей (Bone-Rune Etching + Summon Herd Spirits) ─────────
  beastmanShaman: Object.freeze({
    id: "beastmanShaman",
    group: "toad",
    name: "Шаман Зверолюдей",
    en: "Beastman Shaman",
    traits: Object.freeze(["Ritual Bloodletting / Ритуал Кровопускания", "Symbol of Power / Символ Власти"]),
    talents: Object.freeze(["Bone-Rune Etching", "Summon Herd Spirits"]),
    derived(actor, out) {
      if (_hasItem(actor, /bone-?rune\s+etching|костяная\s+рунопись/, ["talent"])) {
        const cap = _corBonus(actor);
        const pr = _basePR(actor);
        const god = _patronGod(actor);
        const godLabel = {
          khorne: `Кхорн: нуль-поле ${cap * 3} м на ${cap} р.`,
          nurgle: `Нургл: Toxic (2) / +${pr} абл. Ран и лечение`,
          slaanesh: "Слаанеш: 1 ОБ восстановить руну в бою",
          tzeentch: `Тзинч: Феномен (+${pr * 3})/Прорыв (+${pr * 2}) на ${pr + _charBonus(actor, "wp") + cap} м`
        }[god] || "автоманифестация за св. д.";
        out.boneRuneLimit = cap;
        out.summaryChips.push(`Костяная Рунопись: до ${cap} рун (СУ = бPR ${pr}; ${godLabel})`);
      }
    },
    testMods(actor, { skillKey, spec }) {
      const rows = [];
      if (_hasItem(actor, /bone-?rune\s+etching|костяная\s+рунопись/, ["talent"])) {
        const isOccult = skillKey === "scholasticLore" && (!spec || specialtyMatches(spec, "Occult"));
        const isCarveTrade = skillKey === "trade" && (!spec || /calligraph|jewel|scrimshaw|каллиграф|ювелир|косторез|резчик/i.test(_norm(spec)));
        if (isOccult || isCarveTrade) {
          rows.push(_makeModRow(
            `w5#shaman#boneRune#${skillKey}`,
            "Костяная Рунопись",
            `Костяная Рунопись (1 ч + 1 ОБ, макс. ${_corBonus(actor)} рун, автоуспех с СУ = бPR ${_basePR(actor)})`,
            { mod: -20, auto: false }
          ));
        }
      }
      return rows;
    }
  })
});

// ═════════════════════════════════════════════════════════════════════════════
// 3. Единый рантайм-API L1 для modifiers / talent-mechanics / profile / absorption
// ═════════════════════════════════════════════════════════════════════════════

// Предкомпилированный битовый индекс паттернов для O(1) сопоставления по имени предмета.
const _W5B_SPEC_INDEX = Object.freeze(
  Object.entries(ELITES_WAVE5_SPECS).map(([key, spec], bit) => {
    const pat = ELITE_PATTERNS[key];
    return Object.freeze({
      key,
      spec,
      bitMask: 1 << bit,
      elite: pat?.elite || [],
      traitRe: pat?.traits?.length ? new RegExp(pat.traits.map(r => `(?:${r.source})`).join("|")) : null,
      talentRe: pat?.talents?.length ? new RegExp(pat.talents.map(r => `(?:${r.source})`).join("|")) : null
    });
  })
);
const _W5B_ALL_TRAITS_RE = new RegExp(
  Object.values(ELITE_PATTERNS).flatMap(p => p.traits).map(r => `(?:${r.source})`).join("|")
);
const _W5B_ALL_TALENTS_RE = new RegExp(
  Object.values(ELITE_PATTERNS).flatMap(p => p.talents).map(r => `(?:${r.source})`).join("|")
);

const _W5B_TRAIT_MASK_CACHE = new Map();
const _W5B_TALENT_MASK_CACHE = new Map();
const _W5B_ELITE_MASK_CACHE = new Map();
const _W5B_MASK_CACHE_MAX = 2048;

function _w5bTraitMask(rawName) {
  if (typeof rawName !== "string") rawName = rawName == null ? "" : String(rawName);
  if (!rawName) return 0;
  const hit = _W5B_TRAIT_MASK_CACHE.get(rawName);
  if (hit !== undefined) return hit;
  const n = _norm(rawName);
  let mask = 0;
  if (n && _W5B_ALL_TRAITS_RE.test(n)) {
    for (let i = 0; i < _W5B_SPEC_INDEX.length; i++) {
      const e = _W5B_SPEC_INDEX[i];
      if (e.traitRe && e.traitRe.test(n)) mask |= e.bitMask;
    }
  }
  if (_W5B_TRAIT_MASK_CACHE.size >= _W5B_MASK_CACHE_MAX) _W5B_TRAIT_MASK_CACHE.clear();
  _W5B_TRAIT_MASK_CACHE.set(rawName, mask);
  return mask;
}

function _w5bTalentMask(rawName) {
  if (typeof rawName !== "string") rawName = rawName == null ? "" : String(rawName);
  if (!rawName) return 0;
  const hit = _W5B_TALENT_MASK_CACHE.get(rawName);
  if (hit !== undefined) return hit;
  const n = _norm(rawName);
  let mask = 0;
  if (n && _W5B_ALL_TALENTS_RE.test(n)) {
    for (let i = 0; i < _W5B_SPEC_INDEX.length; i++) {
      const e = _W5B_SPEC_INDEX[i];
      if (e.talentRe && e.talentRe.test(n)) mask |= e.bitMask;
    }
  }
  if (_W5B_TALENT_MASK_CACHE.size >= _W5B_MASK_CACHE_MAX) _W5B_TALENT_MASK_CACHE.clear();
  _W5B_TALENT_MASK_CACHE.set(rawName, mask);
  return mask;
}

function _w5bEliteMask(normElite) {
  if (!normElite) return 0;
  const hit = _W5B_ELITE_MASK_CACHE.get(normElite);
  if (hit !== undefined) return hit;
  let mask = 0;
  for (let i = 0; i < _W5B_SPEC_INDEX.length; i++) {
    const e = _W5B_SPEC_INDEX[i];
    for (let j = 0; j < e.elite.length; j++) {
      if (e.elite[j].test(normElite)) { mask |= e.bitMask; break; }
    }
  }
  if (_W5B_ELITE_MASK_CACHE.size >= _W5B_MASK_CACHE_MAX) _W5B_ELITE_MASK_CACHE.clear();
  _W5B_ELITE_MASK_CACHE.set(normElite, mask);
  return mask;
}

/**
 * Список совпавших спецификаций элит Волны 5B для актора.
 */
export function matchWave5Elites(actor) {
  if (!actor) return [];
  let mask = 0;
  const elites = _eliteNamesOf(actor);
  for (let i = 0; i < elites.length; i++) mask |= _w5bEliteMask(elites[i]);
  const list = _actorItems(actor);
  for (let i = 0; i < list.length; i++) {
    const it = list[i];
    if (!it || it.system?.disabled) continue;
    const t = it.type;
    if (t === "trait") mask |= _w5bTraitMask(it.name);
    else if (t === "talent" || t === "ability") mask |= _w5bTalentMask(it.name);
  }
  if (mask === 0) return [];
  const matched = [];
  for (let i = 0; i < _W5B_SPEC_INDEX.length; i++) {
    const e = _W5B_SPEC_INDEX[i];
    if (mask & e.bitMask) matched.push(e.spec);
  }
  return matched;
}

/**
 * Производные характеристики от элит Волны 5B (для modifiers.mjs).
 * @returns {{ initMod, speedMod, fearDelta, charBonus, charValueBonus, armourAll, summaryChips, matchedElites, extraReactions, flyerMod, toxicReduce, boneRuneLimit, markOfRevengeLimit, ablativeMax, naturalWarpArmour, ignoreTerrain, immuneCorruption, psyPrCap }}
 */
export function resolveWave5EliteDerived(actor) {
  const out = {
    initMod: 0,
    speedMod: 0,
    fearDelta: 0,
    charBonus: {},
    charValueBonus: {},
    armourAll: 0,
    summaryChips: [],
    matchedElites: [],
    extraReactions: 0,
    flyerMod: 0,
    toxicReduce: 0,
    boneRuneLimit: 0,
    markOfRevengeLimit: 0,
    ablativeMax: 0,
    naturalWarpArmour: 0,
    ignoreTerrain: false,
    immuneCorruption: false,
    psyPrCap: null
  };
  if (!actor) return out;

  for (const spec of matchWave5Elites(actor)) {
    out.matchedElites.push(spec.id);
    if (typeof spec.derived === "function") spec.derived(actor, out);
  }
  return out;
}

/**
 * Модификаторы тестов навыков/характеристик от элит Волны 5B (формат talentTestMods).
 * @returns {Array<{key,talent,label,mod,adv,dis,deg,degX2,auto,group,note}>}
 */
export function wave5EliteTestMods(actor, { skillKey = "", charKey = "", spec = "" } = {}) {
  if (!actor) return [];
  const rows = [];
  const seen = new Set();
  for (const elite of matchWave5Elites(actor)) {
    if (typeof elite.testMods !== "function") continue;
    for (const row of elite.testMods(actor, { skillKey, charKey, spec }) || []) {
      if (!row || seen.has(row.key)) continue;
      seen.add(row.key);
      rows.push(row);
    }
  }
  return rows;
}

/**
 * Боевые модификаторы атак от элит Волны 5B (для profile.mjs / talentAttackContext).
 * @returns {{ hitMod, dmg, pen, bonusDice, critBonus, targetEvadeMod, ignoreCover, ignoreDaemonic, ignoreNaturalArmour, ignoreTargetTb, shieldOverloadBonus, notes }}
 */
export function wave5EliteAttackMods(actor, opts = {}) {
  const res = {
    hitMod: 0,
    dmg: 0,
    pen: 0,
    bonusDice: 0,
    critBonus: 0,
    targetEvadeMod: 0,
    ignoreCover: false,
    ignoreDaemonic: false,
    ignoreNaturalArmour: false,
    ignoreTargetTb: false,
    shieldOverloadBonus: 0,
    notes: []
  };
  if (!actor) return res;

  const ctx = {
    isMelee: Boolean(opts.isMelee),
    weapon: opts.weapon || null,
    rofMode: String(opts.rofMode || ""),
    aimed: Boolean(opts.aimed),
    fromAmbush: Boolean(opts.fromAmbush),
    fromHighAltitude: Boolean(opts.fromHighAltitude),
    closeContact: Boolean(opts.closeContact),
    aimTarget: opts.aimTarget || null,
    toggles: Array.isArray(opts.talentToggles) ? opts.talentToggles : (Array.isArray(opts.toggles) ? opts.toggles : []),
    targetIsVehicle: Boolean(opts.targetIsVehicle),
    targetIsCover: Boolean(opts.targetIsCover),
    targetIsPsyker: Boolean(opts.targetIsPsyker),
    targetIsDaemon: Boolean(opts.targetIsDaemon),
    targetImpaired: Boolean(opts.targetImpaired),
    targetIsMarked: Boolean(opts.targetIsMarked)
  };

  for (const elite of matchWave5Elites(actor)) {
    if (typeof elite.attackMods !== "function") continue;
    const fx = elite.attackMods(actor, ctx);
    if (!fx) continue;
    res.hitMod += Number(fx.hitMod) || 0;
    res.dmg += Number(fx.dmg) || 0;
    res.pen += Number(fx.pen) || 0;
    res.bonusDice += Number(fx.bonusDice) || 0;
    res.critBonus += Number(fx.critBonus) || 0;
    res.targetEvadeMod += Number(fx.targetEvadeMod) || 0;
    res.shieldOverloadBonus += Number(fx.shieldOverloadBonus) || 0;
    if (fx.ignoreCover) res.ignoreCover = true;
    if (fx.ignoreDaemonic) res.ignoreDaemonic = true;
    if (fx.ignoreNaturalArmour) res.ignoreNaturalArmour = true;
    if (fx.ignoreTargetTb) res.ignoreTargetTb = true;
    for (const n of (fx.notes || [])) {
      if (n && !res.notes.includes(n)) res.notes.push(n);
    }
  }
  return res;
}

/**
 * Защитные модификаторы входящего урона, психосил, Страха и ядов от элит Волны 5B (для absorption.mjs).
 * @returns {{ dmgReduce, psyResistBonus, fearReduce, toxicReduce, immuneFire, halfEnergy, warpArmour, notes }}
 */
export function wave5EliteDamageIn(actor, opts = {}) {
  const res = {
    dmgReduce: 0,
    psyResistBonus: 0,
    fearReduce: 0,
    toxicReduce: 0,
    immuneFire: false,
    halfEnergy: false,
    warpArmour: 0,
    notes: []
  };
  if (!actor) return res;

  for (const elite of matchWave5Elites(actor)) {
    if (typeof elite.damageIn !== "function") continue;
    const fx = elite.damageIn(actor, opts);
    if (!fx) continue;
    res.dmgReduce += Number(fx.dmgReduce) || 0;
    res.psyResistBonus += Number(fx.psyResistBonus) || 0;
    res.fearReduce += Number(fx.fearReduce) || 0;
    res.toxicReduce = Math.max(res.toxicReduce, Number(fx.toxicReduce) || 0);
    res.warpArmour = Math.max(res.warpArmour, Number(fx.warpArmour) || 0);
    if (fx.immuneFire) res.immuneFire = true;
    if (fx.halfEnergy) res.halfEnergy = true;
    for (const n of (fx.notes || [])) {
      if (n && !res.notes.includes(n)) res.notes.push(n);
    }
  }
  return res;
}

// Исключаем предупреждения линтера о неиспользуемой константе при внешнем аудите:
export const WAVE5_MENTAL_SKILLS = MENTAL_SKILLS;
