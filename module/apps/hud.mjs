// module/apps/hud.mjs
// Боевой HUD Warhammer DBC — панель внизу экрана в духе сталкерского HUD, но по
// механикам вахи. Не окно Foundry, а div поверх интерфейса.
//
// Показывает: игроку — своего персонажа, ГМу — выбранный токен (иначе своего).
// Так ГМ ведёт бой, щёлкая по токенам. Слева фигура брони + Раны, в центре
// активное оружие с кнопкой «Огонь» (прицеливание по клику), справа портрет.

import { woundStatus } from "../constants/body-map.mjs";
import { fateTerm } from "../helpers/utils.mjs";
import { actorEliteList } from "../helpers/elites.mjs";
import { beginTargeting } from "../combat/aim.mjs";
import { _reloadWeapon } from "../combat/reload.mjs";
import { _toggleShield } from "../combat/shield.mjs";
import { equippedWeapons, handWeaponIds } from "../combat/hand-shield.mjs";
export { handWeaponIds };
import { MELEE_TECHNIQUES, GRIPS, parseGrips, MELEE_STANCES } from "../constants/combat.mjs";
import { getModEffects, effectiveClip, effectiveRoF } from "../combat/weapon-mods.mjs";
import { qualityEffects } from "../constants/quality.mjs";
import { techMeta } from "../constants/tech-header.mjs";
import { discColor, TECH_COLOR, splitName } from "../constants/power-colors.mjs";
import { _performDodge, _performParry } from "../combat/defense.mjs";
import { envView } from "../constants/environment.mjs";
import { readEnvForScene } from "../constants/scene-nexus.mjs";
import { openEnvironment } from "./environment.mjs";
import { SKILLS_DEF, GROUP_SKILLS_DEF } from "../constants/skills.mjs";
import { CHARACTERISTICS } from "../constants/characteristics.mjs";
import { DISC_COLOR } from "../constants/power-colors.mjs";
import { SHIP_TPL, shipHudData, wireShipHud } from "./ship-hud.mjs";
import { VEH_TPL, vehicleHudData, wireVehicleHud } from "./vehicle-hud.mjs";
import { engineOf, engineMax, engineValue, spendEngine } from "../loyalists/engine.mjs";
import { activePrayerOf } from "../loyalists/boot.mjs";
import { nightTabFor, sceneState, LIGHT, openSentences, hasTalent, nlCulture, eliteRes, resValue } from "../nightlords/core.mjs";
import { resolvePsyCastPreview } from "../sheets/item/psy-constructor.mjs";

const SYSTEM = "warhammer-dbc";
const TPL = `systems/${SYSTEM}/templates/apps/hud.hbs`;
const EL_ID = "wh-hud";

// Типы психосил, требующие цели (перед манифестацией — перекрестие).
export const PSY_TARGETED = new Set(["attack", "psychicShoot", "psychicBlade", "touch", "change", "duration", "indirect"]);

// Безоружные удары (стр. 40). Урон I(Cr), Pen 0, +S.b; в квадратных скобках —
// профиль Таланта Unarmed Warrior (damageAstartes — историческое имя поля;
// применяется, если у персонажа есть этот Талант).
// _showAttackDialogNoWeapon кидает урон и добавляет кнопку применения.
export const UNARMED_STRIKES = {
  fist: { key: "fist", icon: "fa-hand-fist", label: "Удар кулаком", wsBonus: 0,
    damage: "1d5-3+S.b", damageAstartes: "1d10+S.b", damageType: "impact", pen: 0,
    props: "Primitive", chatNote: "" },
  kick: { key: "kick", icon: "fa-shoe-prints", label: "Пинок", wsBonus: 0,
    damage: "1d5-1+S.b", damageAstartes: "1d10+2+S.b", damageType: "impact", pen: 0,
    props: "Imprecise, Primitive", chatNote: "Досягаемость 2 м." },
  headbutt: { key: "headbutt", icon: "fa-user", label: "Удар головой", wsBonus: 0,
    damage: "1d5-4+S.b", damageAstartes: "1d10-1+S.b", damageType: "impact", pen: 0,
    props: "Cheap Shot, Imprecise, Primitive", chatNote: "" }
};

// Профиль удара стрелковым оружием в упор (импровизированная рукопашная, стр. 40):
// пистолет — как Булава (1d5−2), винтовка/ручное — как Посох (1d10−2), тяжёлое —
// как Булава (2d10−4). Всё I(Cr) +S.b, Pen 0, Imprecise + Primitive.
// Атаки так получают −10 (тяжёлое оружие −20).
export function gunMeleeStrike(weapon) {
  const cls = weapon.system?.weaponClass;
  const p = ({
    pistol:     { dmg: "1d5-2+S.b",  type: "Булава", reach: "1 м",   mod: -10 },
    basic:      { dmg: "1d10-2+S.b", type: "Посох",  reach: "2–3 м", mod: -10 },
    heavy:      { dmg: "2d10-4+S.b", type: "Булава", reach: "3 м",   mod: -20 },
    launcher:   { dmg: "2d10-4+S.b", type: "Булава", reach: "3 м",   mod: -20 },
    stationary: { dmg: "2d10-4+S.b", type: "Булава", reach: "3 м",   mod: -20 }
  })[cls] || { dmg: "1d10-2+S.b", type: "Посох", reach: "2–3 м", mod: -10 };
  return {
    label: weapon.name, headerSuffix: "удар оружием в упор",
    wsBonus: p.mod, damage: p.dmg, damageType: "impact", pen: 0,
    props: "Imprecise, Primitive",
    chatNote: `Импровизированное рукопашное — как ${p.type}, досягаемость ${p.reach}.`
  };
}

// Локации брони → PNG-маска фигуры (assets/body) и подпись.
const ARMOR_PARTS = [
  { key: "head",     part: "head",       label: "Голова",      abbr: "Гл" },
  { key: "body",     part: "body",       label: "Торс",        abbr: "Т"  },
  { key: "leftArm",  part: "left-arm",   label: "Левая рука",  abbr: "ЛР" },
  { key: "rightArm", part: "right-arm",  label: "Правая рука", abbr: "ПР" },
  { key: "leftLeg",  part: "left-leg",   label: "Левая нога",  abbr: "ЛН" },
  { key: "rightLeg", part: "right-leg",  label: "Правая нога", abbr: "ПН" }
];

/* ── Чей персонаж на панели ────────────────────────────────────────────── */

// Панель обслуживает и персонажей (включая демонов и Демон-Принцев), и корабли/технику.
const CHAR_TYPES = new Set(["character", "daemon", "demonPrince"]);
const HUD_TYPES = ["character", "daemon", "demonPrince", "ship", "vehicle"];

export function hudActor() {
  if (!game.user) return null;
  const mine = game.user.character;
  if (game.user.isGM) {
    const t = canvas?.tokens?.controlled?.[0]?.actor;
    if (HUD_TYPES.includes(t?.type)) return t;
    return HUD_TYPES.includes(mine?.type) ? mine : null;
  }
  // Выбранный игроком токен корабля важнее назначенного персонажа: капитан
  // управляет судном, оставаясь тем же персонажем.
  const t = canvas?.tokens?.controlled?.[0]?.actor;
  if ((t?.type === "ship" || t?.type === "vehicle") && t.isOwner) return t;
  if (CHAR_TYPES.has(mine?.type)) return mine;
  if (CHAR_TYPES.has(t?.type) && t.isOwner) return t;
  const own = game.actors?.filter(a => (CHAR_TYPES.has(a.type) || a.type === "ship") && a.isOwner) ?? [];
  return own.length === 1 ? own[0] : null;
}

/* ── Активное оружие (перенесено в combat/hand-shield.mjs) ────────────── */

/* ── Цвета ─────────────────────────────────────────────────────────────── */

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const pctOf = (v, max) => clamp(Math.round((Number(v) || 0) / (Number(max) || 1) * 100), 0, 100);

// Броня по AP — шкала когитатора на базе активного люминофора темы (--hw-crt).
// Даже AP 0 виден через --rt-muted, чтобы силуэт не пропадал на тёмном фоне.
function armorColor(ap) {
  ap = Number(ap) || 0;
  if (ap <= 0) return "var(--rt-muted, #6a7c72)";
  if (ap <= 3) return "color-mix(in srgb, var(--hw-crt, #4dffa6) 45%, var(--rt-muted, #4a6b58))";
  if (ap <= 6) return "color-mix(in srgb, var(--hw-crt, #4dffa6) 68%, var(--rt-muted, #4a6b58))";
  if (ap <= 9) return "color-mix(in srgb, var(--hw-crt, #4dffa6) 86%, var(--rt-muted, #4a6b58))";
  return "var(--hw-crt-hi, #a8ffd0)";
}
const WOUND_COLOR = { healthy: "var(--hw-crt, #4dffa6)", wounded: "#e0c060", nearcrit: "#e0762a", critical: "#ff6b6b" };

/* ── Данные панели ─────────────────────────────────────────────────────── */

function hudData(actor) {
  const sys = actor.system ?? {};
  const ws  = woundStatus(sys);

  // ГОТОВОЕ ПОГЛОЩЕНИЕ (AP + T.b), а не «голая» броня: в бою вычитается именно
  // оно, поэтому считать T.b в уме на каждое попадание незачем. Рядом в подсказке
  // показываем разбор «броня + бонус Стойкости».
  const absorb  = sys.absorption || {};
  const armorOnly = absorb.armorOnly || sys.armor || {};
  const tb = Number(sys.characteristics?.t?.bonus) || 0;
  const armor = ARMOR_PARTS.map(p => {
    const apOnly = Number(armorOnly[p.key]) || 0;
    // absorption уже содержит AP + T.b; если его нет (старый актор) — считаем сами.
    const ap = Number(absorb[p.key] ?? (apOnly + tb)) || 0;
    return { ...p, ap, apOnly, tb, color: armorColor(ap) };
  });

  // Две руки: правая (основная) и левая (вторая).
  const { mainId, offId } = handWeaponIds(actor);
  const weaponView = (id, slotKey, label) => {
    const w = id ? actor.items.get(id) : null;
    if (!w) return { slot: slotKey, label, empty: true };
    const g = w.system ?? {};
    const melee = g.weaponClass === "melee";
    const ammo = (!melee && g.loadedAmmoId) ? actor.items.get(g.loadedAmmoId) : null;
    const modFx = getModEffects(actor, w);
    const effRoF = effectiveRoF(w, modFx, ammo);
    const rof = [effRoF.single ? "•" : null, effRoF.semi ? "≈" : null, effRoF.full ? "≡" : null]
      .filter(Boolean).join(" ");

    // Хват и профиль (стр. 39, 207-221) — выбираются кнопками в HUD, хранятся
    // во флагах оружия (hudGrip / hudProfile). Показываем ВСЕ доступные варианты.
    const gripKeys = melee ? parseGrips(g.grips) : [];
    let curGrip = w.getFlag(SYSTEM, "hudGrip");
    if (!GRIPS[curGrip] || !gripKeys.includes(curGrip)) curGrip = gripKeys[0] || "";
    const gripOpts = gripKeys.length > 1
      ? gripKeys.map(k => ({
          key: k, label: (GRIPS[k]?.label || k),
          short: k, note: GRIPS[k]?.note || "", active: k === curGrip
        }))
      : [];

    const profList = Array.isArray(g.profiles) ? g.profiles : [];
    let curProf = Number(w.getFlag(SYSTEM, "hudProfile"));
    if (!Number.isFinite(curProf) || curProf < -1 || curProf >= profList.length) curProf = -1;
    const profOpts = profList.length
      ? [{ idx: -1, label: (g.profileLabel || "Осн."), dmg: (g.damage || ""), active: curProf < 0 }]
          .concat(profList.map((p, i) => ({
            idx: i, label: (p.label || `Проф.${i + 1}`), dmg: (p.damage || ""), active: curProf === i
          })))
      : [];

    // Порог атаки (без ситуационных модов): хар-ка + бонус оружия + стойка/Качество + моды.
    const meleeLike = melee || g.weaponClass === "thrown";
    const ck = meleeLike ? "ws" : "bs";
    const qAuto = qualityEffects(w).auto || {};
    const stanceBonus = meleeLike ? (MELEE_STANCES[sys.meleeStance || "standard"]?.wsBonus ?? 0) : 0;
    const threshold = (Number(sys.characteristics?.[ck]?.total) || 0) + (Number(g.attackBonus) || 0)
      + stanceBonus + (meleeLike ? (qAuto.testMod || 0) : 0) + (modFx.attackMod || 0);
    const clipMax = effectiveClip(w, modFx, ammo);
    const effPen = Math.max(0,
      (Number(modFx.penSet) > 0 ? Number(modFx.penSet) : (Number(g.penetration) || 0))
      + (modFx.penMod || 0)
      + (ammo ? (Number(ammo.system?.penetrationMod) || 0) : 0)
    );
    return {
      slot: slotKey, label, empty: false,
      id: w.id, name: w.name, nameRu: splitName(w.name).ru, img: w.img, isMelee: melee,
      threshold, ckLabel: ck.toUpperCase(),
      magPct: clipMax ? clamp(Math.round((Number(g.magazineCur) || 0) / clipMax * 100), 0, 100) : 0,
      loaded: ammo?.name ?? "",
      clip: Number(g.magazineCur) || 0,
      clipMax,
      empty2: !melee && (Number(g.magazineCur) || 0) <= 0 && clipMax > 0,
      noMag: !clipMax,
      recharge: !!g.needsRecharge,
      rof,
      gripOpts, profOpts, hasOptions: gripOpts.length > 0 || profOpts.length > 0,
      damage: g.damage || "", pen: effPen
    };
  };
  const hands = [
    weaponView(mainId, "main", "ПРАВАЯ"),
    weaponView(offId,  "off",  "ЛЕВАЯ")
  ];
  // Левую руку не показываем пустой, если оружие всего одно (нечего в неё класть).
  const showOff = !hands[1].empty || equippedWeapons(actor).length > 1;
  if (!showOff) hands[1].hide = true;

  const slots = equippedWeapons(actor).map(w => ({
    id: w.id, name: w.name, img: w.img,
    hand: w.id === mainId ? "main" : w.id === offId ? "off" : null,
    melee: w.system.weaponClass === "melee"
  }));

  // Силовые поля: активное (для readout) + первое доступное для тумблера.
  const shields = actor.items.filter(i => i.type === "forcefield");
  const activeShield = shields.find(s => s.system.status === "active");
  const shieldBtn = activeShield || shields[0] || null;

  // Псайкер: PR + психосилы для быстрого манифеста прямо из HUD.
  const isPsyker = !!sys.isPsyker || (Number(sys.psyker?.rating) || 0) > 0;
  let psychic = null;
  if (isPsyker) {
    const tpr = Number(sys.psyker?.currentRating) || 0;
    const powers = actor.items.filter(i => i.type === "psychicPower").map(p => {
      const ps = p.system;
      // Превью порога психотеста при эPR = тПР (с учётом Псинауки, Логики, Порчи и Прорицания).
      const cast = resolvePsyCastPreview(sys, ps);
      return {
        id: p.id, name: p.name, nameRu: splitName(p.name).ru, type: ps.powerType,
        color: discColor(ps.discipline),
        discipline: ps.discipline || "",
        pr: Number(ps.prRequired) || 0,
        sustainable: !!ps.sustainable, sustained: !!ps.isSustained,
        cycleFree: !!ps.cycleFree,
        testAbbr: cast.abbr,
        threshold: cast.threshold,
        damage: ps.damage || ""
      };
    // Сортировка: сперва поддерживаемые (активные), затем по дисциплине и имени.
    }).sort((a, b) =>
      (Number(b.sustained) - Number(a.sustained)) ||
      a.discipline.localeCompare(b.discipline, "ru") ||
      a.name.localeCompare(b.name, "ru"));
    psychic = {
      tpr, bpr: Number(sys.psyker?.rating) || 0,
      sustain: Number(sys.psyker?.sustain) || 0,
      canManifest: tpr > 0,
      powers
    };
  }

  // Лампочки состояний.
  const c = sys.conditions ?? {};
  const lamps = [
    { on: c.bleeding,     label: "КРОВОТЕЧ.", bad: true },
    { on: c.haemorrhaging,label: "ГЕМОРРАГ.", bad: true },
    { on: c.stunned,      label: "ОГЛУШЁН" },
    { on: c.prone,        label: "ЛЕЖИТ" },
    { on: c.blinded,      label: "ОСЛЕПЛЁН" },
    { on: c.deafened,     label: "ОГЛОХ" },
    { on: c.poisoned,     label: "ОТРАВЛЕН", bad: true },
    { on: c.burning,      label: "ГОРИТ", bad: true },
    { on: c.unconscious,  label: "БЕЗ СОЗН.", bad: true },
    { on: (Number(sys.fatigue?.value) || 0) > 0, label: "УСТАЛ" }
  ].filter(l => l.on);

  const woundPct = pctOf(ws.value, ws.max);

  // Раны сегментами (до 30; больше — шкала сжимается).
  const segN = clamp(Number(ws.max) || 0, 0, 30);
  const segOn = ws.max ? Math.round((Number(ws.value) || 0) / ws.max * segN) : 0;
  const woundSegs = Array.from({ length: segN }, (_, i) => ({ on: i < segOn }));

  // Мини-силуэт: обработанные PNG-маски частей тела (assets/body/scan).
  const bodyDir = `systems/${SYSTEM}/assets/body/${sys.bodyType === "female" ? "female/scan/" : "scan/"}`;

  // Стойка — быстрый выбор.
  const stanceKey = MELEE_STANCES[sys.meleeStance] ? sys.meleeStance : "standard";
  const stances = Object.entries(MELEE_STANCES).map(([key, d]) => ({ key, label: d.label, active: key === stanceKey }));

  // Техножрец: Когниция/Энергия и Техночудеса для быстрой активации.
  const techItems = actor.items.filter(i => i.type === "techPower");
  let tech = null;
  if (sys.isTechpriest || techItems.length) {
    const implants = actor.items.filter(i => i.type === "implant" && i.getFlag(SYSTEM, "installed")).map(i => i.name.toLowerCase());
    tech = {
      cog: { value: Number(sys.cognition?.value) || 0, max: Number(sys.cognition?.max) || 0 },
      en:  { value: Number(sys.energy?.value) || 0, max: Number(sys.energy?.maxTotal ?? sys.energy?.max) || 0 },
      miracles: techItems.map(t => {
        const ts = t.system, meta = techMeta(ts);
        const reqs = String(meta.iron || "").split(",").map(x => x.trim().toLowerCase()).filter(Boolean);
        return {
          id: t.id, name: t.name, nameRu: splitName(t.name).ru,
          color: TECH_COLOR[ts.miracleType] || "#ff9a3c",
          cog: Number(ts.cognitionCost) || 0, en: Number(ts.energyCost) || 0,
          sustained: !!ts.sustained, canProcess: meta.canProcess,
          ironMissing: reqs.some(r => !implants.some(n => n.includes(r)))
        };
      }).sort((a, b) => (Number(b.sustained) - Number(a.sustained)) || a.nameRu.localeCompare(b.nameRu, "ru"))
    };
  }

  // Навыки: обученные (ранг ≥ «Знает») + групповые — быстрые броски из HUD.
  const skills = [];
  for (const [key, def] of Object.entries(SKILLS_DEF)) {
    const sk = sys.skills?.[key];
    if (!sk || (sk.rank ?? "untrained") === "untrained") continue;
    skills.push({ key, label: def.label, total: sk.total ?? 0, char: def.char, abbr: CHARACTERISTICS[def.char]?.abbr ?? "" });
  }
  for (const [gk, arr] of Object.entries(sys.groupSkills || {})) {
    const def = GROUP_SKILLS_DEF[gk];
    if (!def || !Array.isArray(arr)) continue;
    arr.forEach((e, idx) => {
      if ((e.rank ?? "untrained") === "untrained") return;
      skills.push({ key: "group", groupKey: gk, idx, label: `${def.label}: ${e.specialty}`, total: e.total ?? 0,
        char: e.char || def.char, abbr: CHARACTERISTICS[e.char || def.char]?.abbr ?? "" });
    });
  }
  skills.sort((a, b) => a.label.localeCompare(b.label, "ru"));

  // Психосилы по дисциплинам — для панели «Пси».
  const psyGroups = [];
  if (psychic) {
    const m = new Map();
    for (const p of psychic.powers) {
      const k = p.discipline || "none";
      if (!m.has(k)) m.set(k, { key: k, color: DISC_COLOR[k] || "var(--hw-crt, #9dffc9)", powers: [] });
      m.get(k).powers.push(p);
    }
    psyGroups.push(...m.values());
  }

  // Прочие треки состояния — для панели «Состояния».
  const tracks = [
    { label: "Усталость", value: Number(sys.fatigue?.value) || 0, max: Number(sys.fatigue?.max) || 0 },
    { label: "Безумие",   value: Number(sys.insanity?.value) || 0 },
    { label: "Порча",     value: Number(sys.corruption?.value) || 0 }
  ];
  const equippedArmor = actor.items.filter(i => i.type === "armor" && i.system.equipped).map(i => splitName(i.name).ru);

  // Книга Трона: панель «Вера» (Молитвы, Чудеса, Элитный Двигатель).
  const prayers = actor.items.filter(i => i.type === "talent" && i.system?.specialization === "Молитва Воодушевления")
    .map(p => ({ id: p.id, name: p.name, nameRu: splitName(p.name).ru }));
  const miracles = actor.items.filter(i => i.type === "talent" && i.system?.specialization === "Чудо Веры")
    .map(m => ({ id: m.id, name: m.name, nameRu: splitName(m.name).ru }));
  const ap = activePrayerOf(actor);
  const eng = engineOf(actor);
  const loyalEng = eng ? {
    label: eng.label, trait: eng.trait, icon: eng.icon || "eagle-emblem",
    value: engineValue(actor), max: engineMax(actor, eng),
    spends: eng.spends.map((s, idx) => ({ idx, name: s.name, text: s.text, cost: Number(s.cost) || 1, dis: engineValue(actor) < (Number(s.cost) || 1) }))
  } : null;
  const faithActions = prayers.length + miracles.length + (loyalEng?.spends?.length || 0);
  const faith = (sys.alignment === "loyalist" || prayers.length || miracles.length || loyalEng) ? {
    hasTrueFaith: !!sys.hasTrueFaith,
    blocked: !sys.hasTrueFaith || (Number(sys.corruption?.value) || 0) > 20 || !!sys.conditions?.nullField,
    activePrayer: ap ? { id: ap.item.id, name: splitName(ap.item.name).ru, rounds: ap.rounds } : null,
    prayers, miracles, engine: loyalEng,
    isSparse: faithActions === 0,
    isCompact: faithActions <= 2,
    badge: ap ? `${ap.rounds}р` : (loyalEng ? `${loyalEng.value}` : "")
  } : null;

  // Liber Noctis: панель «Ночь» (Ужас сцены, свет, Приговоры, быстрые действия).
  let night = null;
  if (nightTabFor(actor)) {
    const nst = sceneState(), nlight = LIGHT[nst.light] || LIGHT.normal;
    const ner = eliteRes(actor);
    const canTerror = nlCulture(actor) || actor.items.some(i => i.type === "trait" && /^Вестник Ночи/.test(i.name));
    const canKillLight = hasTalent(actor, "Kill the Light") && nst.light !== "dark";
    night = {
      terror: nst.terror, lightLabel: nlight.label, lightIcon: nlight.icon,
      canTerror,
      canKillLight,
      isCompact: !canTerror && !canKillLight,
      sentences: openSentences(actor).length,
      elite: ner ? { name: ner.eliteName || actorEliteList(actor).join(", ") || actor.system.eliteArchetype, label: ner.label, value: resValue(actor, ner), max: ner.max ? ner.max(actor) : 0 } : null
    };
  }

  return {
    name: actor.name, img: actor.img,
    isGM: game.user.isGM,
    skills, psyGroups, tracks2: tracks, equippedArmor,
    faith, hasFaith: !!faith,
    night, hasNight: !!night,
    armor,
    // Раны — крупным блоком.
    wounds: {
      value: ws.value, max: ws.max, crit: ws.crit,
      pct: woundPct, color: WOUND_COLOR[ws.key] || WOUND_COLOR.healthy,
      key: ws.key
    },
    // Устал./Порча/Безумие убраны из HUD как второстепенные (следим на листе).
    tracks: [],
    // Ресурс судьбы: у Друкхари это Очки Боли, у Хаоситов — Очки Бесчестья
    // (общий хелпер fateTerm, как в шапке листа) — подпись на HUD должна
    // совпадать с листом, иначе игрок ищет «Судьбу», которой у него нет.
    fateTerm: fateTerm(sys),
    fate: {
      value: Number(sys.fate?.value) || 0,
      max: Number(sys.fate?.max) || 0,
      pips: Array.from({ length: clamp(Number(sys.fate?.max) || 0, 0, 10) },
        (_, i) => ({ full: i < (Number(sys.fate?.value) || 0) }))
    },
    deadMight: sys.race === "ynnari" && (Number(sys.deadMight?.max) || 0) > 0 ? {
      value: Number(sys.deadMight?.value) || 0,
      max: Number(sys.deadMight?.max) || 0
    } : null,
    lamps,
    hands, showOff,
    hasWeapon: !!(mainId || offId),
    slots,
    shield: shieldBtn ? {
      id: shieldBtn.id, name: shieldBtn.name,
      active: shieldBtn.system.status === "active",
      rating: shieldBtn.system.currentRating || 0,
      ratingMax: shieldBtn.system.ratingMax || 0,
      special: !!shieldBtn.system.isSpecialRating
    } : null,
    psychic, hasPsychic: !!psychic,
    tech, hasTech: !!tech,
    woundSegs, bodyDir, stances, stanceLabel: MELEE_STANCES[stanceKey]?.label,
    defense: {
      dodge: sys.skills?.dodge?.total ?? null,
      parry: sys.skills?.parry?.total ?? null
    }
  };
}

/* ── Окружение текущей сцены (встроено в HUD вместо углового виджета) ─── */

function hudEnv() {
  try {
    const scene = canvas?.scene ?? game.scenes?.current;
    if (!scene) return null;
    const v = envView(readEnvForScene(scene));
    return {
      weatherIcon: v.weather.icon, weatherLabel: v.weather.label, weatherTone: v.weather.tone,
      temp: v.temp.value, tempTone: v.temp.tone, tempTest: v.temp.testSigned ? `T${v.temp.testSigned}` : "",
      gravity: v.gravity.kind === "zero" ? "0G" : Number(v.gravity.value).toFixed(1) + "G", gravityTone: v.gravity.tone,
      rad: v.rad.active ? `ур. ${v.rad.value}` : "норма", radActive: !!v.rad.active, radTone: v.rad.tone,
      note: v.note || ""
    };
  } catch (e) { return null; }
}

/* ── Отрисовка ─────────────────────────────────────────────────────────── */

let _busy = false, _again = false, _raf = 0, _debounceT = 0;
let _lastActorKey = null, _lastHtml = "", _lastRenderedKey = null;
let _boardDown = false, _pendingAfterBoard = false;

function _hudActorKey(actor) {
  return actor ? `${actor.type}:${actor.uuid || actor.id}` : "idle";
}

/** Склеивает частые события (например, парные controlToken при клике/перетаскивании токена ГМом). */
function scheduleHUD({ onlyIfActorChanged = false, defer = 0 } = {}) {
  if (onlyIfActorChanged && _lastActorKey !== null && _hudActorKey(hudActor()) === _lastActorKey) return;
  // Пока ГМ тянет токен по канвасу, не перестраиваем DOM HUD поверх WebGL —
  // обновим сразу после pointerup, чтобы первый кадр перетаскивания не фризил.
  if (_boardDown) { _pendingAfterBoard = true; return; }
  if (defer > 0) {
    if (_debounceT) clearTimeout(_debounceT);
    _debounceT = setTimeout(() => {
      _debounceT = 0;
      scheduleHUD({ onlyIfActorChanged });
    }, defer);
    return;
  }
  if (_raf) return;
  _raf = requestAnimationFrame(() => {
    _raf = 0;
    refreshHUD();
  });
}

export async function refreshHUD() {
  const el = document.getElementById(EL_ID);
  if (!el) return;
  if (_busy) { _again = true; return; }
  _busy = true;
  try {
    const actor = hudActor();
    const key = _hudActorKey(actor);
    _lastActorKey = key;
    // Корабль рисуется своим шаблоном и своими обработчиками.
    if (actor?.type === "ship") {
      const html = await foundry.applications.handlebars.renderTemplate(SHIP_TPL, shipHudData(actor));
      if (html === _lastHtml && key === _lastRenderedKey) return;
      _lastHtml = html; _lastRenderedKey = key;
      el.innerHTML = html;
      wireShipHud(el, actor);
      return;
    }
    // Техника — своя раскладка (vehicle-hud.mjs).
    if (actor?.type === "vehicle") {
      const html = await foundry.applications.handlebars.renderTemplate(VEH_TPL, vehicleHudData(actor));
      if (html === _lastHtml && key === _lastRenderedKey) return;
      _lastHtml = html; _lastRenderedKey = key;
      el.innerHTML = html;
      wireVehicleHud(el, actor);
      return;
    }
    const data = actor ? hudData(actor) : { idle: true, isGM: !!game.user?.isGM };
    data.env = hudEnv();
    let drawer = "";
    try { drawer = localStorage.getItem("wh-hud-drawer") || ""; } catch (e) { /* приватный режим */ }
    data.drawer = drawer;
    const html = await foundry.applications.handlebars.renderTemplate(TPL, data);
    if (html === _lastHtml && key === _lastRenderedKey) return;
    _lastHtml = html; _lastRenderedKey = key;
    el.innerHTML = html;
    wire(el, actor);
  } finally {
    _busy = false;
    if (_again) { _again = false; scheduleHUD(); }
  }
}

/* ── Клики ─────────────────────────────────────────────────────────────── */

export function openSheet(actor, tab = "main") {
  const sheet = actor?.sheet;
  if (!sheet) return;
  // ApplicationV2-листы (LegacySheetMixin): вкладка запоминается и включается при рендере.
  if (typeof sheet.activateLegacyTab === "function") {
    if (sheet.rendered) sheet.activateLegacyTab(tab);
    else sheet._legacyTabs = { ...(sheet._legacyTabs || {}), primary: tab };
    sheet.render(true);
    return;
  }
  sheet.render(true);
  setTimeout(() => sheet._tabs?.[0]?.activate?.(tab), 60);
}

function wire(el, actor) {
  el.querySelector("[data-toggle-hotbar]")?.addEventListener("click", () => {
    document.body.classList.toggle("wh-hotbar-on");
  });
  // Выдвижные панели (Броня/Вера/Ночь/Пси/Тех/Навыки/Состояния/Окружение): одна открыта,
  // повторный клик, кнопка ✕ или Escape — закрыть; выбор помним на клиенте.
  const bar = el.querySelector(".whx-bar");
  const setDrawer = (next) => {
    if (!bar) return;
    bar.dataset.open = next;
    el.querySelectorAll("[data-drawer]").forEach(x => x.classList.toggle("active", x.dataset.drawer === next));
    try { localStorage.setItem("wh-hud-drawer", next); } catch (e) { /* приватный режим */ }
  };
  el.querySelectorAll("[data-drawer]").forEach(b => b.addEventListener("click", () => {
    const k = b.dataset.drawer;
    setDrawer(bar?.dataset.open === k ? "" : k);
  }));
  el.querySelectorAll("[data-drawer-close]").forEach(b => b.addEventListener("click", (ev) => {
    ev.preventDefault();
    setDrawer("");
  }));
  el.querySelector("[data-env-open]")?.addEventListener("click", () => { if (game.user.isGM) openEnvironment(); });
  if (!actor) return;
  const own = actor.isOwner;

  const handWeapon = (hand) => {
    const ids = handWeaponIds(actor);
    const id = hand === "off" ? ids.offId : ids.mainId;
    return id ? actor.items.get(id) : null;
  };

  // Назначение оружия по рукам: ЛКМ по слоту — в правую руку, ПКМ — в левую.
  // Повторный клик той же рукой по тому же оружию — снять из руки.
  const assign = async (id, hand) => {
    const ids = handWeaponIds(actor);
    const upd = {};
    if (hand === "main") {
      upd["flags." + SYSTEM + ".hudMainHand"] = (ids.mainId === id) ? "" : id;
      if (ids.offId === id) upd["flags." + SYSTEM + ".hudOffHand"] = "";
    } else {
      upd["flags." + SYSTEM + ".hudOffHand"] = (ids.offId === id) ? "" : id;
      if (ids.mainId === id) upd["flags." + SYSTEM + ".hudMainHand"] = "";
    }
    await actor.update(upd);
  };
  el.querySelectorAll("[data-weapon]").forEach(b => {
    b.addEventListener("click", (ev) => { ev.preventDefault(); if (own) assign(b.dataset.weapon, "main"); });
    b.addEventListener("contextmenu", (ev) => { ev.preventDefault(); if (own) assign(b.dataset.weapon, "off"); });
  });

  // Перезарядка (по руке).
  el.querySelectorAll("[data-reload]").forEach(b => b.addEventListener("click", () => {
    const w = handWeapon(b.dataset.reload);
    if (own && w) _reloadWeapon(actor, w);
  }));

  // Огонь/удар (по руке): Fallout-стиль — перекрестие → цель → диалог атаки
  // (и для стрелкового, и для ближнего).
  el.querySelectorAll("[data-fire]").forEach(b => b.addEventListener("click", () => {
    const w = handWeapon(b.dataset.fire);
    if (!own || !w) return;
    beginTargeting(actor, w, () => actor.sheet._showAttackDialog?.(w));
  }));

  // Выбор хвата (стр. 39) — прямой клик по кнопке нужного хвата, флаг hudGrip.
  el.querySelectorAll("[data-grip-set]").forEach(b => b.addEventListener("click", async () => {
    const w = actor.items.get(b.dataset.gripSet);
    if (!own || !w) return;
    await w.setFlag(SYSTEM, "hudGrip", b.dataset.key);
  }));

  // Выбор профиля (стр. 207-221) — прямой клик, флаг hudProfile (-1 = основной).
  el.querySelectorAll("[data-profile-set]").forEach(b => b.addEventListener("click", async () => {
    const w = actor.items.get(b.dataset.profileSet);
    if (!own || !w) return;
    await w.setFlag(SYSTEM, "hudProfile", Number(b.dataset.idx));
  }));

  // Экипированное стрелковое как рукопашное (приклад/пистолет в упор, стр. 40):
  // импровизированный профиль (WS-тест, свой урон/свойства), НЕ стрельба.
  el.querySelectorAll("[data-melee-gun]").forEach(b => b.addEventListener("click", () => {
    const w = actor.items.get(b.dataset.meleeGun);
    if (!own || !w) return;
    beginTargeting(actor, w, () => actor.sheet._showAttackDialogNoWeapon?.(gunMeleeStrike(w)), `${w.name} (в упор)`);
  }));

  // Безоружные удары (кулак/пинок/головой) — перекрестие → рукопашная без оружия.
  el.querySelectorAll("[data-unarmed]").forEach(b => b.addEventListener("click", () => {
    if (!own) return;
    const strike = UNARMED_STRIKES[b.dataset.unarmed] || UNARMED_STRIKES.fist;
    beginTargeting(actor, null, () => actor.sheet._showAttackDialogNoWeapon?.(strike), strike.label);
  }));

  // Силовое поле — вкл/выкл.
  el.querySelector("[data-shield]")?.addEventListener("click", () => {
    if (!own) return;
    const id = el.querySelector("[data-shield]").dataset.shield;
    const s = actor.items.get(id);
    if (s) _toggleShield(actor, s);
  });

  // Психосила — быстрый манифест. Целевые/атакующие силы — сперва перекрестие
  // (Fallout-стиль), затем диалог манифестации. ПКМ по поддерживаемой —
  // переключить поддержание, не открывая диалог.
  el.querySelectorAll("[data-psy]").forEach(b => {
    b.addEventListener("click", () => {
      if (!own) return;
      const p = actor.items.get(b.dataset.psy);
      if (!p) return;
      const manifest = () => actor.sheet._showManifestDialog?.(p);
      const tMode = String(p.system?.targetMode || "").trim();
      const needsTarget = (tMode === "self" || tMode === "weapon")
        ? false
        : (tMode === "enemy" || tMode === "ally" ? true : PSY_TARGETED.has(p.system.powerType));
      if (needsTarget && canvas?.ready) beginTargeting(actor, p, manifest);
      else manifest();
    });
    b.addEventListener("contextmenu", async (ev) => {
      ev.preventDefault();
      if (!own) return;
      const p = actor.items.get(b.dataset.psy);
      if (p?.system?.sustainable) await p.update({ "system.isSustained": !p.system.isSustained, "system.cycleFree": false });
    });
  });

  // Реакции: Уклонение / Парирование (одно попадание).
  el.querySelector("[data-dodge]")?.addEventListener("click", () => { if (own) _performDodge(actor); });
  el.querySelector("[data-parry]")?.addEventListener("click", () => { if (own) _performParry(actor); });

  // Стойка — выпадающий список.
  el.querySelector("[data-stance]")?.addEventListener("change", (ev) => {
    if (own) actor.update({ "system.meleeStance": ev.currentTarget.value });
  });

  // Техночудо — активация (ПКМ — поддержание Процесса).
  el.querySelectorAll("[data-tech]").forEach(b => {
    b.addEventListener("click", () => {
      const t = actor.items.get(b.dataset.tech);
      if (own && t) actor.sheet._activateTechMiracle?.(t);
    });
    b.addEventListener("contextmenu", async (ev) => {
      ev.preventDefault();
      const t = actor.items.get(b.dataset.tech);
      if (own && t && techMeta(t.system).canProcess) await t.update({ "system.sustained": !t.system.sustained });
    });
  });

  // Навык — бросок прямо из HUD.
  el.querySelectorAll("[data-skill-roll]").forEach(b => b.addEventListener("click", () => {
    if (!own) return;
    const d = b.dataset;
    actor.sheet._rollSkill?.(d.label, Number(d.total) || 0, d.char || "ag");
  }));

  // Книга Трона — Молитвы, Чудеса, Двигатель, Очищение прямо из HUD.
  el.querySelectorAll("[data-hud-prayer]").forEach(b => b.addEventListener("click", () => {
    const p = actor.items.get(b.dataset.hudPrayer);
    if (own && p) actor.sheet._activateFaithPrayer?.(p);
  }));
  el.querySelectorAll("[data-hud-miracle]").forEach(b => b.addEventListener("click", () => {
    const m = actor.items.get(b.dataset.hudMiracle);
    if (own && m) actor.sheet._activateFaithMiracle?.(m);
  }));
  el.querySelectorAll("[data-hud-leng]").forEach(b => b.addEventListener("click", () => {
    if (own) spendEngine(actor, Number(b.dataset.hudLeng));
  }));
  el.querySelector("[data-hud-purify]")?.addEventListener("click", () => {
    if (own) import("../loyalists/corruption.mjs").then(m => m.openPurification(actor));
  });

  // Liber Noctis — быстрые действия Ночи прямо из HUD.
  el.querySelector("[data-hud-nl='create']")?.addEventListener("click", () => {
    if (own) import("../nightlords/widget.mjs").then(m => m.openCreateTerror(actor));
  });
  el.querySelector("[data-hud-nl='spend']")?.addEventListener("click", () => {
    if (own) import("../nightlords/widget.mjs").then(m => m.openSpendTerror(actor));
  });
  el.querySelector("[data-hud-nl='sentence']")?.addEventListener("click", () => {
    if (own) import("../nightlords/tab.mjs").then(m => m.newSentence(actor));
  });
  el.querySelector("[data-hud-nl='killlight']")?.addEventListener("click", () => {
    if (own) import("../nightlords/tab.mjs").then(m => m.killTheLight(actor));
  });
  el.querySelector("[data-hud-nl='widget']")?.addEventListener("click", () => {
    import("../nightlords/widget.mjs").then(m => m.toggleNightWidget());
  });

  // Открыть лист.
  el.querySelectorAll("[data-open-sheet]").forEach(b =>
    b.addEventListener("click", () => openSheet(actor, b.dataset.openSheet || "main")));
}

/* ── Запуск ────────────────────────────────────────────────────────────── */

export function initHUD() {
  if (document.getElementById(EL_ID)) return;
  const el = document.createElement("div");
  el.id = EL_ID;
  (document.getElementById("ui-bottom") ?? document.getElementById("interface") ?? document.body)
    .appendChild(el);
  document.body.classList.add("wh-hud-on");
  refreshHUD();

  const mine = (a) => {
    const cur = hudActor();
    if (!a || !cur) return false;
    const aKey = a.uuid || a.id;
    const cKey = cur.uuid || cur.id;
    return Boolean(aKey && aKey === cKey);
  };
  Hooks.on("updateActor", (a) => { if (mine(a)) scheduleHUD(); });
  for (const h of ["createItem", "updateItem", "deleteItem"])
    Hooks.on(h, (it) => { if (mine(it.parent)) scheduleHUD(); });
  // При клике/перетаскивании токена Foundry стреляет controlToken пачкой;
  // для ГМа HUD меняется при переключении на чужой токен — откладываем перерисовку
  // на время зажатой мыши по #board, чтобы старт перетаскивания токена шёл без рывка.
  const endBoard = () => {
    if (!_boardDown) return;
    _boardDown = false;
    if (_pendingAfterBoard) { _pendingAfterBoard = false; scheduleHUD({ onlyIfActorChanged: true }); }
  };
  document.addEventListener("pointerdown", (ev) => {
    if (ev.target?.id === "board") _boardDown = true;
  }, { capture: true, passive: true });
  window.addEventListener("pointerup", endBoard, { capture: true, passive: true });
  window.addEventListener("pointercancel", endBoard, { capture: true, passive: true });
  window.addEventListener("blur", endBoard, { passive: true });

  // Закрытие открытой выдвижной панели HUD по Escape (не перехватывая диалоги, списки и ввод).
  document.addEventListener("keydown", (ev) => {
    if (ev.key !== "Escape" || ev.defaultPrevented) return;
    const bar = document.querySelector(`#${EL_ID} .whx-bar`);
    const openKey = bar?.dataset?.open;
    if (!openKey) return;
    if (document.getElementById("wh-select-popup")?.classList.contains("is-open")) return;
    if (document.querySelector("dialog[open], .application.dialog, .app.dialog, .dialog.window-app, [role='dialog']:not(#wh-hud), [role='alertdialog'], #context-menu")) return;
    const active = document.activeElement;
    if (active && (active.matches?.("input, textarea, select, [contenteditable]") || active.closest?.("[contenteditable]"))) return;
    const escKey = typeof CSS?.escape === "function" ? CSS.escape(openKey) : openKey.replace(/["\\]/g, "\\$&");
    if (!bar.querySelector(`.whx-drawer[data-panel="${escKey}"]`)) return;
    bar.dataset.open = "";
    document.querySelectorAll(`#${EL_ID} [data-drawer]`).forEach(x => x.classList.remove("active"));
    const storageKey = bar.classList.contains("whx-veh")
      ? "wh-hud-veh-drawer"
      : (bar.classList.contains("whx-ship") ? "wh-hud-ship-drawer" : "wh-hud-drawer");
    try { localStorage.setItem(storageKey, ""); } catch (e) { /* приватный режим */ }
    ev.preventDefault();
    ev.stopPropagation();
  });

  Hooks.on("controlToken", () => scheduleHUD({ onlyIfActorChanged: true, defer: 55 }));
  // Окружение сцены или Ужас Ночи поменялись — обновить HUD.
  document.addEventListener("wh-env-changed", () => scheduleHUD());
  Hooks.on("updateScene", (scene, diff) => {
    if (scene.id === canvas?.scene?.id && foundry.utils.hasProperty(diff, "flags.warhammer-dbc.night")) scheduleHUD();
  });
  Hooks.on("canvasReady", () => { _lastHtml = ""; scheduleHUD(); });
}
