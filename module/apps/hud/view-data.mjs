// module/apps/hud/view-data.mjs
// Сборка контекста данных для шаблона боевого HUD персонажа.

import { woundStatus } from "../../constants/body-map.mjs";
import { fateTerm } from "../../helpers/utils.mjs";
import { actorEliteList } from "../../helpers/elites.mjs";
import { equippedWeapons, handWeaponIds } from "../../combat/hand-shield.mjs";
import { GRIPS, resolveWeaponGrips, gripEffects, gripShortEffect, MELEE_STANCES } from "../../constants/combat.mjs";
import { getModEffects, effectiveClip, effectiveRoF } from "../../combat/weapon-mods.mjs";
import { qualityEffects } from "../../constants/quality.mjs";
import { techMeta } from "../../constants/tech-header.mjs";
import { evaluateTechIron } from "../../helpers/tech-iron.mjs";
import { discColor, TECH_COLOR, DISC_COLOR, splitName } from "../../constants/power-colors.mjs";
import { SKILLS_DEF, GROUP_SKILLS_DEF } from "../../constants/skills.mjs";
import { CHARACTERISTICS } from "../../constants/characteristics.mjs";
import { isImperialLoyalist } from "../../constants/races.mjs";
import { enginesContext } from "../../loyalists/engine.mjs";
import { activePrayerOf } from "../../loyalists/boot.mjs";
import { nightTabFor, sceneState, LIGHT, openSentences, hasTalent, nlCulture, eliteRes, resValue } from "../../nightlords/core.mjs";
import { resolvePsyCastPreview } from "../../sheets/item/psy-constructor.mjs";
import { SYSTEM, ARMOR_PARTS, clamp, pctOf, armorColor, WOUND_COLOR } from "./model.mjs";
import { HUD_ICON_DIR, resolveHudWeaponIcon, resolveHudArmorIcon } from "../../helpers/hud-icons.mjs";
import { buildItemCyberBadges } from "../../helpers/noosphere-hacking.mjs";
import { equippedArmorShieldEntries } from "../../constants/drukhari-armor-fields.mjs";

export { HUD_ICON_DIR, resolveHudWeaponIcon };

export function hudData(actor) {
  const sys = actor.system ?? {};
  const ws  = woundStatus(sys);

  const absorb = sys.absorption || {};
  const armorOnly = absorb.armorOnly || sys.armor || {};
  const tb = Number(sys.characteristics?.t?.bonus) || 0;
  const armor = ARMOR_PARTS.map(p => {
    const apOnly = Number(armorOnly[p.key]) || 0;
    const ap = Number(absorb[p.key] ?? (apOnly + tb)) || 0;
    return { ...p, ap, apOnly, tb, color: armorColor(ap) };
  });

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

    const gripKeys = melee ? resolveWeaponGrips(w) : [];
    const primGrip = gripKeys[0] || "";
    let curGrip = w.getFlag(SYSTEM, "hudGrip");
    if (!GRIPS[curGrip] || !gripKeys.includes(curGrip)) curGrip = primGrip;
    const activeGripFx = (melee && curGrip && GRIPS[curGrip])
      ? gripEffects(curGrip, Boolean(primGrip && curGrip !== primGrip))
      : null;
    const gripOpts = gripKeys.length > 1
      ? gripKeys.map(k => {
          const fullLbl = GRIPS[k]?.label || k;
          const cleanName = fullLbl.replace(/\s*\([^)]*\)\s*$/, "").trim() || k;
          const isSec = Boolean(primGrip && k !== primGrip);
          return {
            key: k,
            label: fullLbl,
            name: cleanName,
            short: k,
            effect: gripShortEffect(k, isSec),
            note: GRIPS[k]?.note || "",
            active: k === curGrip
          };
        })
      : [];
    const singleGripLabel = (melee && gripKeys.length === 1) ? (GRIPS[gripKeys[0]]?.label || gripKeys[0]) : "";

    const profList = Array.isArray(g.profiles) ? g.profiles : [];
    let curProf = Number(w.getFlag(SYSTEM, "hudProfile"));
    if (!Number.isFinite(curProf) || curProf < -1 || curProf >= profList.length) curProf = -1;
    const profOpts = profList.length
      ? [{ idx: -1, label: (g.profileLabel || "Осн."), dmg: (g.damage || ""), active: curProf < 0 }]
          .concat(profList.map((p, i) => ({
            idx: i, label: (p.label || `Проф.${i + 1}`), dmg: (p.damage || ""), active: curProf === i
          })))
      : [];

    const isThrown = g.weaponClass === "thrown";
    const isGrenade = isThrown && g.weaponType === "grenade";
    const ck = melee ? "ws" : "bs";
    const activeProf = curProf >= 0 ? (profList[curProf] || null) : null;
    const qAuto = qualityEffects(w).auto || {};
    const stanceBonus = melee ? (MELEE_STANCES[sys.meleeStance || "standard"]?.wsBonus ?? 0) : 0;
    const gripWs = activeGripFx?.ws || 0;
    const threshold = (Number(sys.characteristics?.[ck]?.total) || 0) + (Number(g.attackBonus) || 0)
      + stanceBonus + gripWs + (melee ? (qAuto.testMod || 0) : 0) + (modFx.attackMod || 0)
      + (!melee && ammo ? (Number(ammo.system?.attackMod) || 0) : 0);
    const clipMax = (melee || isThrown) ? 0 : effectiveClip(w, modFx, ammo);
    const basePen = activeProf ? (Number(activeProf.penetration) || 0) : (Number(g.penetration) || 0);
    const effPen = Math.max(0,
      (Number(modFx.penSet) > 0 ? Number(modFx.penSet) : basePen)
      + (modFx.penMod || 0)
      + (ammo ? (Number(ammo.system?.penMod ?? ammo.system?.penetrationMod) || 0) : 0)
    );
    const baseDmg = (activeProf?.damage || g.damage || "").trim();
    const flatDmgMod = (Number(modFx.damageMod ?? modFx.dmgMod) || 0) + (!melee && ammo ? (Number(ammo.system?.damageMod ?? ammo.system?.dmgMod) || 0) : 0) + (melee ? (qAuto.damageMod || 0) : 0) + (activeGripFx?.dmgFlat || 0);
    const effDmg = baseDmg
      ? `${baseDmg}${flatDmgMod ? (flatDmgMod > 0 ? `+${flatDmgMod}` : `${flatDmgMod}`) : ""}${activeGripFx?.sbHalf ? " (½S.b)" : ""}`
      : "";
    const noMagLabel = isGrenade ? "граната" : (isThrown ? "метан." : (melee ? "клинок" : "без маг."));
    const activeGripOpt = gripOpts.find(x => x.active);
    const cyberBadges = buildItemCyberBadges(w, actor);
    return {
      slot: slotKey, label, empty: false,
      id: w.id, name: w.name, nameRu: splitName(w.name).ru, img: resolveHudWeaponIcon(w), isMelee: melee, isThrown,
      threshold, ckLabel: ck.toUpperCase(),
      magPct: clipMax ? clamp(Math.round((Number(g.magazineCur) || 0) / clipMax * 100), 0, 100) : 0,
      loaded: ammo?.name ?? "",
      clip: Number(g.magazineCur) || 0,
      clipMax,
      empty2: !melee && !isThrown && (Number(g.magazineCur) || 0) <= 0 && clipMax > 0,
      noMag: !clipMax,
      noMagLabel,
      recharge: !melee && !!g.needsRecharge,
      rof: isThrown ? "" : (activeProf?.rof || rof),
      gripOpts, profOpts, hasOptions: gripOpts.length > 0 || profOpts.length > 0,
      activeGripShort: activeGripOpt?.short || (gripKeys.length === 1 ? gripKeys[0] : ""),
      activeGripName: activeGripOpt?.name || singleGripLabel || "",
      hasMultiGrips: gripOpts.length > 1,
      singleGripLabel,
      activeProfLabel: profOpts.find(x => x.active)?.label || "",
      damage: effDmg, pen: effPen, cyberBadges
    };
  };
  const hands = [
    weaponView(mainId, "main", "ПРАВАЯ"),
    weaponView(offId,  "off",  "ЛЕВАЯ")
  ];
  const mainHand = hands[0];
  const offHand = hands[1];
  const allWeaponItems = actor.items.filter(i => i.type === "weapon");
  const eqWeaponItems = equippedWeapons(actor);
  const showOff = !hands[1].empty || eqWeaponItems.length > 1;
  if (!showOff) hands[1].hide = true;

  const slots = eqWeaponItems.map(w => ({
    id: w.id, name: w.name, img: resolveHudWeaponIcon(w),
    hand: w.id === mainId ? "main" : w.id === offId ? "off" : null,
    melee: w.system.weaponClass === "melee"
  }));

  const handRank = (id, eq) => (id === mainId ? 0 : id === offId ? 1 : eq ? 2 : 3);
  const allWeapons = allWeaponItems.map(w => {
    const g = w.system ?? {};
    const melee = g.weaponClass === "melee";
    const isThrown = g.weaponClass === "thrown";
    const equipped = Boolean(g.equipped);
    const ammo = (!melee && g.loadedAmmoId) ? actor.items.get(g.loadedAmmoId) : null;
    const modFx = getModEffects(actor, w);
    const clipMax = (melee || isThrown) ? 0 : effectiveClip(w, modFx, ammo);
    const clip = Number(g.magazineCur) || 0;
    const pen = Number(g.penetration) || 0;
    const dmg = String(g.damage || "").trim();
    const metaParts = [];
    if (dmg) metaParts.push(dmg);
    if (pen > 0) metaParts.push(`Пб ${pen}`);
    if (clipMax > 0) metaParts.push(`${clip}/${clipMax}`);
    else if (melee) metaParts.push("ближн.");
    else if (isThrown) metaParts.push(g.weaponType === "grenade" ? "граната" : "метан.");
    return {
      id: w.id,
      name: w.name,
      nameRu: splitName(w.name).ru,
      img: resolveHudWeaponIcon(w),
      hand: w.id === mainId ? "main" : w.id === offId ? "off" : null,
      equipped,
      stowed: !equipped,
      melee,
      isThrown,
      damage: dmg,
      pen,
      clip,
      clipMax,
      meta: metaParts.join(" · ")
    };
  }).sort((a, b) =>
    (handRank(a.id, a.equipped) - handRank(b.id, b.equipped)) ||
    a.nameRu.localeCompare(b.nameRu, "ru")
  );

  const weaponCount = allWeapons.length;
  const hasWeaponPicker = weaponCount > 1;
  // В узкой нижней полочке (.whx-slots) помещается ровно 2 ячейки (49px из 63px):
  // если оружия > 1 — показываем 1 быстрый слот (основная рука или первое экипированное) + кнопку «+».
  const featuredSlot = slots.find(s => s.hand === "main")
    || slots.find(s => s.hand === "off")
    || slots[0]
    || null;
  const rackSlots = hasWeaponPicker
    ? (featuredSlot ? [featuredSlot] : [])
    : (slots.length ? slots.slice(0, 1) : (allWeapons.length === 1 ? [allWeapons[0]] : []));

  const shieldSources = [];
  for (const i of actor.items) {
    if (i.type === "forcefield") shieldSources.push({ item: i, s: i.system });
    else if ((i.type === "implant" || i.type === "cybernetic") && i.getFlag?.(SYSTEM, "installed") && i.system?.shield?.enabled) {
      shieldSources.push({ item: i, s: i.system.shield });
    }
  }
  // Встроенные щиты надетой брони (Латы Инкуба 1–20/–, «Защитное поле» друкхарийской брони).
  for (const e of equippedArmorShieldEntries(actor.items)) {
    shieldSources.push({
      item: e.item, name: e.name, innateKind: e.innateKind,
      s: { status: "active", currentRating: e.ratingMax, ratingMax: e.ratingMax }
    });
  }
  // В HUD — самый сильный активный щит (так же, как в листе и автоброске урона).
  const activeShieldSrc = shieldSources
    .filter(x => x.s?.status === "active")
    .sort((a, b) => (Number(b.s?.currentRating) || 0) - (Number(a.s?.currentRating) || 0))[0];
  const shieldSrc = activeShieldSrc || shieldSources[0] || null;

  const isPsyker = !!sys.isPsyker || (Number(sys.psyker?.rating) || 0) > 0;
  let psychic = null;
  if (isPsyker) {
    const tpr = Number(sys.psyker?.currentRating) || 0;
    const powers = actor.items.filter(i => i.type === "psychicPower").map(p => {
      const ps = p.system;
      const cast = resolvePsyCastPreview(sys, ps);
      const discKey = ps.sigilliteRune ? "sigilliteRunes" : (ps.discipline || "");
      return {
        id: p.id, name: p.name, nameRu: splitName(p.name).ru, type: ps.powerType,
        color: discColor(discKey),
        discipline: discKey,
        sigilliteRune: !!ps.sigilliteRune,
        pr: Number(ps.prRequired) || 0,
        sustainable: !!ps.sustainable, sustained: !!ps.isSustained,
        cycleFree: !!ps.cycleFree,
        testAbbr: cast.abbr,
        threshold: cast.threshold,
        damage: ps.damage || ""
      };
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

  const c = sys.conditions ?? {};
  const fatVal = Number(sys.fatigue?.value) || 0;
  const fatMax = Number(sys.fatigue?.max) || 0;
  const lamps = [
    { on: c.bleeding,      label: "КРОВОТЕЧ.", tip: "Кровотечение: каждый Ход тест T+0 или −1 Рана / Обескровливание", bad: true },
    { on: c.haemorrhaging, label: `ГЕМОРРАГ.${c.haemorrhagingLevel ? ` ×${c.haemorrhagingLevel}` : ""}`, tip: `Обескровливание: −${(Number(c.haemorrhagingLevel) || 1) * 5} к тестам T`, bad: true },
    { on: c.burning,       label: "ГОРИТ", tip: "Горение: 1d10 E (без брони) каждый Ход, тест W+0 на действия", bad: true },
    { on: c.unconscious,   label: "БЕЗ СОЗН.", tip: "Без сознания: Беспомощен, не может действовать", bad: true },
    { on: c.poisoned,      label: "ОТРАВЛЕН", tip: "Отравлен: Крит. провал 86+ на тесты (кроме T/Inf/Cor)", bad: true },
    { on: c.stunned,       label: `ОГЛУШЁН${c.stunnedRounds ? ` (${c.stunnedRounds}р)` : ""}`, tip: "Оглушён: нет Действий и Реакций, атаки по цели +20", bad: true },
    { on: c.pinned,        label: "ПОДАВЛЕН", tip: "Подавлен огнём: −20 к стрельбе, только Полудействие" },
    { on: c.blinded,       label: `ОСЛЕПЛЁН${c.blindedRounds ? ` (${c.blindedRounds}р)` : ""}`, tip: "Ослеплён: −30 к ближнему бою и Избеганиям, стрельба невозможна", bad: true },
    { on: c.prone,         label: "ЛЕЖИТ", tip: "Лежит: −20 к WS и Dodge; рукопашные по цели +20, стрельба −20" },
    { on: c.deafened,      label: "ОГЛОХ", tip: "Оглох: автопровал слуховых тестов, −20 к Внимательности" },
    { on: Boolean(c.radiation) || (Number(c.radiationLevel) || 0) > 0, label: (Number(c.radiationLevel) || 0) > 0 ? `РАДИАЦИЯ ${Number(c.radiationLevel)}` : "РАДИАЦИЯ", tip: `Облучение (ур. ${Number(c.radiationLevel) || 1}): постепенная Усталость и урон T`, bad: (Number(c.radiationLevel) || 0) >= 3 },
    { on: c.hallucinogenic, label: "ГАЛЛЮЦ.", tip: "Галлюцинации: искажённое восприятие, см. эффекты газа" },
    { on: c.crippling,     label: "УВЕЧЬЕ", tip: "Калечащее ранение: −20 к действиям повреждённой конечностью", bad: true },
    { on: c.addicted,      label: "ЗАВИСИМ.", tip: "Зависимость от стимуляторов/препаратов" },
    { on: fatVal > 0,      label: `УСТАЛ ${fatVal}/${fatMax}`, tip: "Усталость: −10 ко всем тестам, кроме T/Inf/Cor", bad: fatMax > 0 && fatVal >= fatMax }
  ].filter(l => l.on);

  const woundPct = pctOf(ws.value, ws.max);
  const ringCirc = 289; // 2 * Math.PI * 46
  const ringOffset = Number(((100 - woundPct) / 100 * ringCirc).toFixed(1));
  const segN = clamp(Number(ws.max) || 0, 0, 30);
  const segOn = ws.max ? Math.round((Number(ws.value) || 0) / ws.max * segN) : 0;
  const woundSegs = Array.from({ length: segN }, (_, i) => ({ on: i < segOn }));
  const fatigue = {
    value: fatVal,
    max: fatMax,
    over: fatMax > 0 && fatVal >= fatMax,
    warn: fatVal > 0
  };
  const unarmedWs = Number(sys.characteristics?.ws?.total) || 0;

  const bodyDir = `systems/${SYSTEM}/assets/body/${sys.bodyType === "female" ? "female/scan/" : "scan/"}`;
  const stanceKey = MELEE_STANCES[sys.meleeStance] ? sys.meleeStance : "standard";
  const stances = Object.entries(MELEE_STANCES).map(([key, d]) => ({ key, label: d.label, active: key === stanceKey }));

  const techItems = actor.items.filter(i => i.type === "techPower");
  let tech = null;
  if (sys.isTechpriest || techItems.length) {
    tech = {
      cog: { value: Number(sys.cognition?.value) || 0, max: Number(sys.cognition?.max) || 0 },
      en:  { value: Number(sys.energy?.value) || 0, max: Number(sys.energy?.maxTotal ?? sys.energy?.max) || 0 },
      miracles: techItems.map(t => {
        const ts = t.system, meta = techMeta(ts);
        const ironEval = evaluateTechIron(actor, meta.iron);
        return {
          id: t.id, name: t.name, nameRu: splitName(t.name).ru,
          color: TECH_COLOR[ts.miracleType] || "#ff9a3c",
          cog: Number(ts.cognitionCost) || 0, en: Number(ts.energyCost) || 0,
          sustained: !!ts.sustained, canProcess: meta.canProcess,
          ironMissing: !ironEval.ok && !ts.ironOptional
        };
      }).sort((a, b) => (Number(b.sustained) - Number(a.sustained)) || a.nameRu.localeCompare(b.nameRu, "ru"))
    };
  }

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
      skills.push({
        key: "group", groupKey: gk, idx, label: `${def.label}: ${e.specialty}`, total: e.total ?? 0,
        char: e.char || def.char, abbr: CHARACTERISTICS[e.char || def.char]?.abbr ?? ""
      });
    });
  }
  skills.sort((a, b) => a.label.localeCompare(b.label, "ru"));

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

  const tracks = [
    { label: "Усталость", value: Number(sys.fatigue?.value) || 0, max: Number(sys.fatigue?.max) || 0 },
    { label: "Безумие",   value: Number(sys.insanity?.value) || 0 },
    { label: "Порча",     value: Number(sys.corruption?.value) || 0 }
  ];
  const equippedArmorItems = actor.items.filter(i => i.type === "armor" && i.system.equipped);
  const equippedArmor = equippedArmorItems.map(i => splitName(i.name).ru);
  const primaryArmor = equippedArmorItems
    .slice()
    .sort((a, b) => (Number(Boolean(a.system?.stacks)) - Number(Boolean(b.system?.stacks))) || ((Number(b.system?.body) || 0) - (Number(a.system?.body) || 0)))[0] || null;
  const armorTabIcon = primaryArmor
    ? resolveHudArmorIcon(primaryArmor)
    : resolveHudArmorIcon({ type: "armor", system: { armorType: "power" }, parent: actor });

  const prayers = actor.items.filter(i => i.type === "talent" && i.system?.specialization === "Молитва Воодушевления")
    .map(p => ({ id: p.id, name: p.name, nameRu: splitName(p.name).ru }));
  const miracles = actor.items.filter(i => i.type === "talent" && i.system?.specialization === "Чудо Веры")
    .map(m => ({ id: m.id, name: m.name, nameRu: splitName(m.name).ru }));
  const ap = activePrayerOf(actor);
  const engList = enginesContext(actor).map(engCtx => ({
    id: engCtx.id,
    label: engCtx.label, trait: engCtx.trait, icon: engCtx.icon || "eagle-emblem",
    value: engCtx.value, max: engCtx.max,
    noCounter: Boolean(engCtx.noCounter),
    isSigillite: Boolean(engCtx.isSigillite),
    isEcclesiarchyEmblem: Boolean(engCtx.isEcclesiarchyEmblem),
    uid: engCtx.uid,
    pct: engCtx.pct,
    fillY: engCtx.fillY,
    fillH: engCtx.fillH,
    showMeniscus: Boolean(engCtx.showMeniscus),
    sealState: engCtx.sealState,
    activeStrikeEpr: engCtx.activeStrikeEpr || 0,
    sealTooltip: engCtx.sealTooltip || "",
    gainAmount: engCtx.gainAmount || 0,
    gainTooltip: engCtx.gainTooltip || "",
    resetLabel: engCtx.resetLabel || "Сброс",
    resetHint: engCtx.resetHint || "",
    spends: engCtx.spends.map(s => ({ idx: s.i, name: s.badge ? `${s.name} [${s.badge}]` : s.name, text: s.tooltip || s.text, cost: s.cost, dis: s.dis }))
  }));
  const loyalEng = engList[0] || null;
  const faithActions = prayers.length + miracles.length + engList.reduce((acc, e) => acc + e.spends.length + ((e.isSigillite || e.isEcclesiarchyEmblem) ? 1 : 0), 0);
  const countedEngs = engList.filter(e => !e.noCounter);
  const engBadge = countedEngs.length > 1
    ? countedEngs.map(e => e.value).join("·")
    : (countedEngs[0] ? `${countedEngs[0].value}` : "");
  const faith = (isImperialLoyalist(actor) || prayers.length || miracles.length || engList.length) ? {
    hasTrueFaith: !!sys.hasTrueFaith,
    blocked: !sys.hasTrueFaith || (Number(sys.corruption?.value) || 0) > 20 || !!sys.conditions?.nullField,
    activePrayer: ap ? { id: ap.item.id, name: splitName(ap.item.name).ru, rounds: ap.rounds } : null,
    prayers, miracles, engine: loyalEng, engines: engList,
    isSparse: faithActions === 0,
    isCompact: faithActions <= 2,
    badge: ap ? `${ap.rounds}р` : engBadge
  } : null;

  let night = null;
  if (nightTabFor(actor)) {
    const nst = sceneState(), nlight = LIGHT[nst.light] || LIGHT.normal;
    const ner = eliteRes(actor);
    const canTerror = nlCulture(actor) || actor.items.some(i => i.type === "trait" && /^Вестник Ночи/.test(i.name));
    const canKillLight = hasTalent(actor, "Kill the Light") && nst.light !== "dark";
    night = {
      terror: nst.terror, lightLabel: nlight.label, lightIcon: nlight.icon,
      canTerror, canKillLight, isCompact: !canTerror && !canKillLight,
      sentences: openSentences(actor).length,
      elite: ner ? { name: ner.eliteName || actorEliteList(actor).join(", ") || actor.system.eliteArchetype, label: ner.label, value: resValue(actor, ner), max: ner.max ? ner.max(actor) : 0 } : null
    };
  }

  return {
    name: actor.name, img: actor.img,
    hudIconDir: HUD_ICON_DIR,
    armorTabIcon,
    isGM: Boolean(globalThis.game?.user?.isGM),
    skills, psyGroups, tracks2: tracks, equippedArmor,
    faith, hasFaith: !!faith,
    night, hasNight: !!night,
    armor,
    wounds: {
      value: ws.value, max: ws.max, crit: ws.crit,
      pct: woundPct, ringCirc, ringOffset,
      color: WOUND_COLOR[ws.key] || WOUND_COLOR.healthy,
      key: ws.key
    },
    fatigue,
    unarmedWs,
    tracks: [],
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
    hands, mainHand, offHand, showOff,
    hasWeapon: !!(mainId || offId),
    slots, rackSlots, allWeapons, weaponCount, hasWeaponPicker,
    shield: shieldSrc ? {
      id: shieldSrc.item.id, name: shieldSrc.name || shieldSrc.item.name,
      innateKind: shieldSrc.innateKind || "",
      active: shieldSrc.s?.status === "active",
      rating: shieldSrc.s?.currentRating || 0,
      ratingMax: shieldSrc.s?.ratingMax || 0,
      special: !!shieldSrc.s?.isSpecialRating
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
