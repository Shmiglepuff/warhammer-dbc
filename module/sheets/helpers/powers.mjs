import { navigatorTest } from "../../helpers/navigator.mjs";
// module/sheets/helpers/powers.mjs
// Психосилы, силы Навигатора, сводка Псайкера и Техночудеса / ресурсы Техножреца.

import { CHARACTERISTICS }                                     from "../../constants/characteristics.mjs";
import { DAMAGE_TYPES }                                        from "../../constants/items.mjs";
import {
  PSY_POWER_TYPES, PSY_ACTIONS, PSY_NATURES,
  normalizePsyFocuses, psyFocusDisciplineGroups
}                                                              from "../../constants/psyker.mjs";
import { AELDARI_RACES }                                       from "../../constants/races.mjs";
import { TECH_MIRACLE_TYPES, TECH_ACTIONS, NOOSPHERE_ACTIONS } from "../../constants/tech.mjs";
import { NOOSPHERE_ENVS }                                      from "../../constants/noosphere-hacking.mjs";
import {
  PSY_DISCIPLINES,
  SIGILLITE_RUNES_GROUP_KEY,
  SIGILLITE_RUNES_GROUP_LABEL,
  TECH_DISCIPLINES
}                                                              from "../../constants/disciplines.mjs";
import {
  effectiveImplantQuality,
  implantMech,
  isImplantToggleActive,
  resolveActorFrameState
} from "../../constants/implant-mechanics.mjs";
import { gearNameRu }                                          from "../../constants/gear-localization.mjs";
import { DISC_COLOR, PSY_ICON, PSY_TARGETED,
         TECH_COLOR, TECH_ICON, splitName }                    from "../../constants/power-colors.mjs";
import { summarizePsyPowerBadges, resolvePsyCastPreview }      from "../../helpers/psy-preview.mjs";
import {
  computeTechUpkeepSummary,
  resolveTechCastPreview,
  summarizeTechPowerBadges
}                                                              from "../../helpers/tech-preview.mjs";
import {
  computeActorCyberDefense,
  computeElectooProfile,
  computeNoosphereUpkeep,
  normalizeNoosphereState
}                                                              from "../../helpers/noosphere-hacking.mjs";

const RES_LABEL = { cognition: "Когниция", energy: "Энергия" };
const IRON_MOD  = { poor: "−10", common: "0", good: "+5", best: "+10", artisan: "+10" };

/**
 * Группировка сил для вкладок «Пси»/«Тех»: дисциплина (в порядке словаря) →
 * школа-подтип (в порядке словаря подтипов) → сортировка внутри.
 * @returns {Array<{key,label,color,count,subs:Array<{label,items}>}>}
 */
function groupPowers(list, DICT, discOf, subOf, cmp, colorOf) {
  const order  = Object.keys(DICT);
  const byDisc = new Map();
  for (const it of list) {
    const k = discOf(it) || "none";
    if (!byDisc.has(k)) byDisc.set(k, []);
    byDisc.get(k).push(it);
  }
  return [...byDisc.entries()]
    .sort((a, b) => {
      const ia = order.indexOf(a[0]), ib = order.indexOf(b[0]);
      return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
    })
    .map(([key, items]) => {
      const subOrder = DICT[key]?.subtypes || [];
      const bySub    = new Map();
      for (const it of items) {
        const sk = subOf(it) || "";
        if (!bySub.has(sk)) bySub.set(sk, []);
        bySub.get(sk).push(it);
      }
      const subs = [...bySub.entries()]
        .sort((a, b) => {
          if (!a[0]) return 1; if (!b[0]) return -1;
          const ia = subOrder.indexOf(a[0]), ib = subOrder.indexOf(b[0]);
          return ((ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib)) || a[0].localeCompare(b[0], "ru");
        })
        .map(([label, arr]) => ({ label, items: arr.sort(cmp) }));
      return { key, label: DICT[key]?.label || "Без дисциплины", color: colorOf(key), count: items.length, subs };
    });
}

const PSY_GROUP_DICT = {
  [SIGILLITE_RUNES_GROUP_KEY]: { label: SIGILLITE_RUNES_GROUP_LABEL, subtypes: [] },
  ...PSY_DISCIPLINES
};

/** Заполнить психосилы (вкладки ПСИ / Бой / Развитие). */
export function applyPsyPowersContext(context, actor, allItems) {
  context.abilityPsychicPowers = allItems.filter(i => i.type === "psychicPower").map(i => ({
    id:   i.id,
    name: gearNameRu(i.name),
    cost: i.system.cost || 0
  }));

  const actorUuid = actor.uuid || "";
  const actorId   = actor.id || "";

  context.psyPowers = allItems.filter(i => i.type === "psychicPower").map(i => {
    const s         = i.system;
    const nm        = splitName(i.name);
    const cast      = resolvePsyCastPreview(actor.system, s);
    const badges    = summarizePsyPowerBadges(s);
    const tMode     = String(s.targetMode || "").trim();
    const targeted  = (tMode === "self" || tMode === "weapon")
      ? false
      : (tMode === "enemy" || tMode === "ally" || tMode === "aoe" ? true : PSY_TARGETED.has(s.powerType));
    const cycleFree = !!s.cycleFree;
    const baseSus   = s.sustainCost ?? 1;
    const penDisp   = String(s.penFormula || "").trim() || (Number(s.penetration) > 0 ? String(s.penetration) : "");
    const isSigRune = !!s.sigilliteRune;
    const discKey   = s.discipline || "none";
    const discLbl   = PSY_DISCIPLINES[s.discipline]?.label ?? "";
    const groupKey  = isSigRune ? SIGILLITE_RUNES_GROUP_KEY : discKey;
    const groupLbl  = isSigRune ? SIGILLITE_RUNES_GROUP_LABEL : (discLbl || "Без дисциплины");
    return {
      id:                  i.id,
      actorUuid,
      actorId,
      name:                i.name,
      nameRu:              nm.ru, nameEn: nm.en,
      isSigilliteRune:     isSigRune,
      discKey,
      groupKey,
      groupLabel:          groupLbl,
      discColor:           isSigRune ? (DISC_COLOR[SIGILLITE_RUNES_GROUP_KEY] || "#e6c36a") : (DISC_COLOR[s.discipline] || "#9dffc9"),
      typeIcon:            PSY_ICON[s.powerType] || "fa-eye",
      targeted,
      typeLabel:           PSY_POWER_TYPES[s.powerType] ?? s.powerType ?? "",
      testAbbr:            cast.abbr,
      testLabel:           cast.fullLabel,
      threshold:           cast.threshold,
      hasThreshold:        Number.isFinite(cast.threshold),
      prRequired:          s.prRequired ?? 0,
      cost:                s.cost ?? 0,
      disciplineLabel:     discLbl,
      subtype:             s.subtype || "",
      actionLabel:         PSY_ACTIONS[s.action] ?? s.action ?? "",
      range:               s.range || "—",
      sustainable:         s.sustainable || false,
      isSustained:         s.isSustained || false,
      cycle:               Number(s.cycle) || 0,
      cycleFree,
      sustainCost:         baseSus,
      effectiveSustainCost:(s.isSustained && cycleFree) ? 0 : baseSus,
      sustainActionLabel:  PSY_ACTIONS[s.sustainAction] ?? s.sustainAction ?? "Свободное",
      damage:              s.damage || "",
      damageType:          DAMAGE_TYPES[s.damageType] ?? s.damageType ?? "",
      penetration:         s.penetration ?? 0,
      penDisplay:          penDisp,
      automationBadges:    badges,
      badgesCompact:       badges.slice(0, 5),
      badgesMore:          Math.max(0, badges.length - 5),
      badgesMoreTip:       badges.slice(5).map(b => b.text).join(" · "),
      effect:              s.effect || s.description || ""
    };
  });
}

/** Заполнить силы Навигатора (вкладка НАВ). */
export function applyNavigatorPowersContext(context, system, allItems) {
  context.navigatorPowers = allItems.filter(i => i.type === "navigatorPower").map(i => {
    const s    = i.system;
    const { abbr, mod, threshold } = navigatorTest(system, i, 0, allItems);
    const nm   = splitName(i.name);
    return {
      id: i.id, name: gearNameRu(i.name), nameRu: nm.ru, nameEn: nm.en,
      threshold,
      testAbbr:    abbr,
      testLabel:   `${abbr}${mod >= 0 ? "+" : ""}${mod}${s.opposed ? " встр." : ""}`,
      actionLabel: PSY_ACTIONS[s.action] ?? s.action ?? "",
      range:       s.range || "—",
      requirement: s.requirement || "",
      powerKind:   s.powerKind || "",
      sustainable: s.sustainable || false,
      freeSustain: !!s.freeSustain,
      isSustained: s.isSustained || false,
      effect:      s.effect || s.description || ""
    };
  });
}

/** Заполнить сводку Псайкера (вкладка ПСИ при system.isPsyker). */
export function applyPsykerContext(context, system) {
  const isEldarPsyker = AELDARI_RACES.includes(system.race);
  const psyBPR = system.psyker?.rating ?? 0;
  const psyTPR = system.psyker?.currentRating ?? 0;
  const psyFocuses = normalizePsyFocuses(system.psyker?.focuses, { isEldar: isEldarPsyker });
  const psyFocusGroups = psyFocusDisciplineGroups(psyFocuses);
  context.psyker = {
    class:           system.psyker?.class || "bound",
    isEldar:         isEldarPsyker,
    themeKey:        isEldarPsyker ? "eldar" : (system.psyker?.class || "bound"),
    natureLabel:     isEldarPsyker ? "Древнее Мастерство"
                                   : (PSY_NATURES[system.psyker?.class]?.label ?? "Связанный"),
    rating:          psyBPR,
    currentRating:   psyTPR,
    sustain:         system.psyker?.sustain ?? 0,
    focuses:         psyFocuses,
    focusCount:      psyFocuses.length,
    focusGroups:     psyFocusGroups,
    // Проводник Варпа: пипсы 1..бPR — заряжённые (доступны, ≤тPR) / истощённые (на поддержание).
    prPips:          Array.from({ length: Math.min(12, Math.max(0, psyBPR)) },
                       (_, i) => ({ charged: (i + 1) <= psyTPR })),
    overload:        psyTPR < 0,
    psyniscience:    system.skills?.psyniscience?.total ?? 0,
    hasPsyniscience: system.skills?.psyniscience?.total != null,
    sustained:       context.psyPowers.filter(p => p.isSustained),
    // Фильтр разделов — только встречающиеся у персонажа (в т.ч. «Руны Сигиллита»).
    disciplines:     [...new Map(context.psyPowers.map(p => [p.groupKey,
      { key: p.groupKey, label: p.groupLabel || "Без дисциплины", color: p.discColor }])).values()]
      .map(d => ({ ...d, count: context.psyPowers.filter(p => p.groupKey === d.key).length }))
      .sort((a, b) => (a.key === SIGILLITE_RUNES_GROUP_KEY ? -1 : b.key === SIGILLITE_RUNES_GROUP_KEY ? 1 : 0))
  };
  context.psyker.multiDisc = context.psyker.disciplines.length > 1;
  context.psyker.groups    = groupPowers(
    context.psyPowers,
    PSY_GROUP_DICT,
    p => p.groupKey,
    p => p.isSigilliteRune ? (p.disciplineLabel || "") : p.subtype,
    (a, b) => (a.prRequired - b.prRequired) || a.nameRu.localeCompare(b.nameRu, "ru"),
    key => DISC_COLOR[key] || "#9dffc9"
  );
}

/** Заполнить техночудеса и ресурсы Техножреца (вкладка ТЕХ). */
export function applyTechContext(context, system, allItems) {
  const techItems = allItems.filter(i => i.type === "techPower");
  context.abilityTechPowers = techItems.map(i => ({
    id:   i.id,
    name: gearNameRu(i.name)
  }));

  if (!system.isTechpriest && !techItems.length) return;

  const actorStub = { system, items: allItems };
  const upkeep = system.cognition?.upkeepSummary ?? computeTechUpkeepSummary(actorStub);
  const _techSk = system.skills?.techUse?.total ?? -20;

  context.techMiracles = techItems.map(i => {
    const s = i.system || {};
    const nm = splitName(i.name);
    const preview = resolveTechCastPreview(actorStub, s);
    const meta = preview.meta;
    const ironEval = preview.ironEval;
    const iron = [
      ...ironEval.matched.map(m => ({ label: m.req, ok: true })),
      ...ironEval.missing.map(req => ({ label: req, ok: false }))
    ];
    const ironMissing = !ironEval.ok && !s.ironOptional;
    const badges = summarizeTechPowerBadges(s);
    const penDisp = String(s.penFormula || "").trim() || (Number(s.penetration) > 0 ? String(s.penetration) : "");

    return {
      id:                 i.id,
      name:               i.name,
      nameRu:             nm.ru, nameEn: nm.en,
      typeKey:            s.miracleType || "other",
      discKey:            s.discipline || "none",
      typeColor:          TECH_COLOR[s.miracleType] || "#ff9a3c",
      typeIcon:           TECH_ICON[s.miracleType] || "fa-gear",
      skillAbbr:          preview.skillAbbr,
      skillLabel:         preview.skillLabel,
      autoCast:           !preview.requiresTest,
      threshold:          preview.requiresTest ? preview.threshold : null,
      iron,
      ironMissing,
      ironOptional:       !!s.ironOptional,
      ironSummary:        ironEval.summary,
      ironMod:            ironEval.ok ? ironEval.ironMod : 0,
      isSlavo:            meta.isSlavo,
      slavoX:             meta.slavoX,
      hasCompensator:     meta.hasCompensator,
      compX:              meta.compX,
      process:            meta.process,
      sustainText:        meta.sustainText,
      typeLine:           meta.typeLine,
      compiled:           !!s.compiled,
      canSustain:         meta.canProcess,
      typeLabel:          TECH_MIRACLE_TYPES[s.miracleType]?.label ?? s.miracleType ?? "",
      disciplineLabel:    TECH_DISCIPLINES[s.discipline]?.label ?? "",
      subtype:            s.subtype || "",
      rating:             s.rating ?? 0,
      cognitionCost:      preview.cogCost,
      energyCost:         preview.enCost,
      cost:               s.cost ?? 0,
      sustainCost:        s.sustainCost ?? 0,
      sustainActionLabel: TECH_ACTIONS[s.sustainAction] ?? s.sustainAction ?? "Свободное",
      actionLabel:        TECH_ACTIONS[s.action] ?? s.action ?? "",
      range:              s.range || "—",
      damage:             s.damage || "",
      damageType:         DAMAGE_TYPES[s.damageType] ?? s.damageType ?? "",
      penetration:        s.penetration ?? 0,
      penDisplay:         penDisp,
      sustained:          s.sustained || false,
      autoBadges:         badges,
      badgesCompact:      badges.slice(0, 5),
      badgesMore:         Math.max(0, badges.length - 5),
      badgesMoreTip:      badges.slice(5).map(b => b.text).join(" · "),
      effect:             meta.body
    };
  });

  const cogVal = system.cognition?.value ?? 0, cogMax = system.cognition?.max ?? 0;
  const cogBonusMax = Math.trunc(Number(system.cognition?.bonusMax) || 0);
  context.cognition = {
    value: cogVal, max: cogMax, autoMax: system.cognition?.autoMax ?? cogMax,
    bonusMax: cogBonusMax,
    bonusMaxStr: cogBonusMax > 0 ? `+${cogBonusMax}` : `${cogBonusMax}`,
    regen: system.cognition?.regen ?? 0,
    upkeep: upkeep.cogTotal,
    pips: Array.from({ length: Math.min(14, Math.max(0, cogMax)) }, (_, i) => ({ on: (i + 1) <= cogVal }))
  };
  const enVal      = system.energy?.value ?? 0;
  const enMaxTotal = system.energy?.maxTotal ?? (system.energy?.max ?? 0);
  context.energy = {
    value:    enVal,
    max:      system.energy?.max ?? 0,
    bonusMax: system.energy?.bonusMax ?? 0,
    maxTotal: enMaxTotal,
    upkeep:   upkeep.energyTotal,
    pips:     Array.from({ length: Math.min(16, Math.max(0, enMaxTotal)) }, (_, i) => ({ on: (i + 1) <= enVal }))
  };
  context.upkeepSummary    = upkeep;
  context.noosphereActions = NOOSPHERE_ACTIONS;
  context.techUse          = _techSk;
  context.techTypes = [...new Map(context.techMiracles.map(m => [m.typeKey,
    { key: m.typeKey, label: (m.typeLabel || "").replace(/\s*\(X\)/, ""), color: m.typeColor }])).values()]
    .map(t => ({ ...t, count: context.techMiracles.filter(m => m.typeKey === t.key).length }));
  context.techMultiType = context.techTypes.length > 1;
  context.techGroups = groupPowers(
    context.techMiracles,
    TECH_DISCIPLINES,
    m => m.discKey,
    m => m.subtype,
    (a, b) => (a.cognitionCost - b.cognitionCost) || a.nameRu.localeCompare(b.nameRu, "ru"),
    () => "#ff9a3c"
  );
  context.techDiscs     = context.techGroups.map(g => ({ key: g.key, label: g.label, count: g.count, color: g.color }));
  context.techMultiDisc = context.techGroups.length > 1;

  const techGen = [], techToggles = [], techFocusList = [];
  const frameState = resolveActorFrameState(allItems);
  for (const it of allItems) {
    if ((it.type !== "implant" && it.type !== "cybernetic") || !it.getFlag?.("warhammer-dbc", "installed")) continue;
    const mech = implantMech(it.name, it.system?.category);
    if (!mech) continue;
    const q = effectiveImplantQuality(it, frameState.qualityBoost);
    const isAbeyant = /\babeyant\b|абейянт/i.test(String(it.name || ""));
    if (Array.isArray(mech.gen)) {
      mech.gen.forEach((g, gi) => {
        let amt = g.amount;
        let lbl = g.label;
        if (isAbeyant && q === "poor") {
          if (g.res === "cognition") { amt = 1; lbl = "Абейянт (Poor.Q): +1⚙/Ход"; }
          else if (g.res === "energy") { amt = 0; }
        }
        if (!amt) return;
        techGen.push({
          itemId: it.id, genIdx: gi,
          implant: it.name.split("/")[0].trim(),
          res: g.res, resLabel: RES_LABEL[g.res] || g.res,
          amount: amt, label: lbl,
          fromCognition: g.fromCognition ?? 0
        });
      });
    }
    if (mech.toggle) {
      techToggles.push({
        itemId: it.id,
        implant: it.name.split("/")[0].trim(),
        label: mech.toggle.label, note: mech.toggle.note || "",
        active: isImplantToggleActive(it, mech)
      });
    }
    if (mech.ironFocus) {
      techFocusList.push({ implant: it.name.split("/")[0].trim(), quality: q, mod: IRON_MOD[q] ?? "0" });
    }
  }
  context.techGenActions = techGen;
  context.techToggles    = techToggles;
  context.techFocusList  = techFocusList;

  // Ноосфера, Электу-Индукторы и активные Техномистические таланты
  const noos = normalizeNoosphereState(system.noosphere);
  const noosUpkeep = computeNoosphereUpkeep(actorStub);
  const cyberDef = computeActorCyberDefense(actorStub);
  const electoo = computeElectooProfile(actorStub);
  const techUsePer = cyberDef.techUsePerTotal;
  const uplinkMod = cyberDef.uplink.testMod;
  context.techUsePer = techUsePer;
  context.techScanThreshold = techUsePer + uplinkMod;
  context.noosphere = {
    ...noos,
    upkeep: noosUpkeep.total,
    upkeepLabel: noosUpkeep.label,
    emittersDiscount: noosUpkeep.emittersDiscount,
    envOptions: Object.values(NOOSPHERE_ENVS).map(e => ({
      key: e.key, label: e.short, full: e.label, desc: e.desc, selected: e.key === noos.env
    })),
    showPeers: noos.env === "wastes" || noos.env === "both",
    uplinkMod,
    uplinkModStr: uplinkMod > 0 ? `+${uplinkMod}` : (uplinkMod < 0 ? `−${Math.abs(uplinkMod)}` : ""),
    canControl: cyberDef.uplink.canControl,
    hasInfoVigil: cyberDef.hasInfoVigil,
    hasGlimpse: cyberDef.hasGlimpseOfOmniscience,
    hasDecompile: cyberDef.hasDecompile,
    hasOverclock: cyberDef.hasOverclock,
    hasCloudCognition: cyberDef.hasCloudCognition,
    hasMotiveEucharist: cyberDef.hasMotiveEucharist,
    hasElectrovigour: cyberDef.hasElectrovigour,
    hasOmnimnesis: cyberDef.hasOmnimnesis,
    techsorcismWardBonus: cyberDef.techsorcismWardBonus,
    electoo
  };
}
