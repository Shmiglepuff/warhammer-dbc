// module/sheets/helpers/powers.mjs
// Психосилы, силы Навигатора, сводка Псайкера и Техночудеса / ресурсы Техножреца.

import { CHARACTERISTICS }                                     from "../../constants/characteristics.mjs";
import { DAMAGE_TYPES }                                        from "../../constants/items.mjs";
import { PSY_POWER_TYPES, PSY_ACTIONS, PSY_NATURES }           from "../../constants/psyker.mjs";
import { AELDARI_RACES }                                       from "../../constants/races.mjs";
import { TECH_MIRACLE_TYPES, TECH_ACTIONS, NOOSPHERE_ACTIONS } from "../../constants/tech.mjs";
import { PSY_DISCIPLINES, TECH_DISCIPLINES }                   from "../../constants/disciplines.mjs";
import { implantMech }                                         from "../../constants/implant-mechanics.mjs";
import { gearNameRu }                                          from "../../constants/gear-localization.mjs";
import { DISC_COLOR, PSY_ICON, PSY_TARGETED,
         TECH_COLOR, TECH_ICON, splitName }                    from "../../constants/power-colors.mjs";
import { summarizePsyPowerBadges, resolvePsyCastPreview }      from "../../helpers/psy-preview.mjs";
import {
  computeTechUpkeepSummary,
  resolveTechCastPreview,
  summarizeTechPowerBadges
}                                                              from "../../helpers/tech-preview.mjs";
import { buildItemChatHtml }                                   from "../character/qol-helpers.mjs";
import { applyChatMode, chatMode }                             from "../../helpers/utils.mjs";
import { esc }                                                 from "../../helpers/html.mjs";

const RES_LABEL = { cognition: "Когниция", energy: "Энергия" };
const IRON_MOD  = { poor: "−10", common: "0", good: "+5", best: "+10" };

let _psyChatClickInstalled = false;

function _ensurePsyChatDelegation() {
  if (_psyChatClickInstalled || typeof document === "undefined" || document._psyChatClickInstalled) return;
  _psyChatClickInstalled = true;
  document._psyChatClickInstalled = true;
  document.addEventListener("click", async (ev) => {
    const btn = ev.target?.closest?.(".psy-chat-btn[data-item-id]");
    if (!btn) return;
    ev.preventDefault();
    ev.stopPropagation();
    const itemId = btn.dataset.itemId;
    const actorUuid = btn.dataset.actorUuid || "";
    const actorId = btn.dataset.actorId || "";
    let actor = null;
    try {
      if (actorUuid && typeof fromUuid === "function") actor = await fromUuid(actorUuid);
    } catch (_e) { /* fallback below */ }
    if (!actor && actorId) actor = game?.actors?.get?.(actorId) || null;
    if (!actor || (!actor.isOwner && !game.user?.isGM)) return;
    const item = actor.items?.get?.(itemId);
    if (!item || typeof ChatMessage === "undefined") return;
    const badges = summarizePsyPowerBadges(item.system);
    const badgeHtml = badges.length
      ? `<div class="pgx-chat-badges">${badges.map(b => `<span class="pgx-badge is-${esc(b.kind)}">${esc(b.text)}</span>`).join(" ")}</div>`
      : "";
    const baseHtml = buildItemChatHtml(item);
    const finalHtml = badgeHtml ? `${baseHtml.replace(/<\/div>\s*$/, "")}${badgeHtml}</div>` : baseHtml;
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: finalHtml
    }, chatMode()));
  });
}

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

/** Заполнить психосилы (вкладки ПСИ / Бой / Развитие). */
export function applyPsyPowersContext(context, actor, allItems) {
  _ensurePsyChatDelegation();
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
    return {
      id:                  i.id,
      actorUuid,
      actorId,
      name:                i.name,
      nameRu:              nm.ru, nameEn: nm.en,
      discKey:             s.discipline || "none",
      discColor:           DISC_COLOR[s.discipline] || "#9dffc9",
      typeIcon:            PSY_ICON[s.powerType] || "fa-eye",
      targeted,
      typeLabel:           PSY_POWER_TYPES[s.powerType] ?? s.powerType ?? "",
      testAbbr:            cast.abbr,
      testLabel:           cast.fullLabel,
      threshold:           cast.threshold,
      hasThreshold:        Number.isFinite(cast.threshold),
      prRequired:          s.prRequired ?? 0,
      cost:                s.cost ?? 0,
      disciplineLabel:     PSY_DISCIPLINES[s.discipline]?.label ?? "",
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
    const abbr = CHARACTERISTICS[s.testChar]?.abbr ?? s.testChar ?? "";
    const mod  = s.testMod || 0;
    const nm   = splitName(i.name);
    return {
      id: i.id, name: gearNameRu(i.name), nameRu: nm.ru, nameEn: nm.en,
      threshold:   (system.characteristics?.[s.testChar]?.total ?? 0) + mod,
      testAbbr:    abbr,
      testLabel:   `${abbr}${mod >= 0 ? "+" : ""}${mod}${s.opposed ? " встр." : ""}`,
      actionLabel: PSY_ACTIONS[s.action] ?? s.action ?? "",
      range:       s.range || "—",
      requirement: s.requirement || "",
      powerKind:   s.powerKind || "",
      sustainable: s.sustainable || false,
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
  context.psyker = {
    class:           system.psyker?.class || "bound",
    isEldar:         isEldarPsyker,
    themeKey:        isEldarPsyker ? "eldar" : (system.psyker?.class || "bound"),
    natureLabel:     isEldarPsyker ? "Древнее Мастерство"
                                   : (PSY_NATURES[system.psyker?.class]?.label ?? "Связанный"),
    rating:          psyBPR,
    currentRating:   psyTPR,
    sustain:         system.psyker?.sustain ?? 0,
    // Проводник Варпа: пипсы 1..бPR — заряжённые (доступны, ≤тPR) / истощённые (на поддержание).
    prPips:          Array.from({ length: Math.min(12, Math.max(0, psyBPR)) },
                       (_, i) => ({ charged: (i + 1) <= psyTPR })),
    overload:        psyTPR < 0,
    psyniscience:    system.skills?.psyniscience?.total ?? 0,
    hasPsyniscience: system.skills?.psyniscience?.total != null,
    sustained:       context.psyPowers.filter(p => p.isSustained),
    // Фильтр дисциплин — только встречающиеся у персонажа.
    disciplines:     [...new Map(context.psyPowers.map(p => [p.discKey,
      { key: p.discKey, label: p.disciplineLabel || "Без дисциплины", color: p.discColor }])).values()]
      .map(d => ({ ...d, count: context.psyPowers.filter(p => p.discKey === d.key).length }))
  };
  context.psyker.multiDisc = context.psyker.disciplines.length > 1;
  context.psyker.groups    = groupPowers(
    context.psyPowers,
    PSY_DISCIPLINES,
    p => p.discKey,
    p => p.subtype,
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
  const upkeep = computeTechUpkeepSummary(actorStub);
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
  context.cognition = {
    value: cogVal, max: cogMax, regen: system.cognition?.regen ?? 0,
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
  for (const it of allItems) {
    if (it.type !== "implant" || !it.getFlag?.("warhammer-dbc", "installed")) continue;
    const mech = implantMech(it.name);
    if (!mech) continue;
    const q = it.system.quality || "common";
    if (Array.isArray(mech.gen)) {
      mech.gen.forEach((g, gi) => {
        techGen.push({
          itemId: it.id, genIdx: gi,
          implant: it.name.split("/")[0].trim(),
          res: g.res, resLabel: RES_LABEL[g.res] || g.res,
          amount: g.amount, label: g.label,
          fromCognition: g.fromCognition ?? 0
        });
      });
    }
    if (mech.toggle) {
      techToggles.push({
        itemId: it.id,
        implant: it.name.split("/")[0].trim(),
        label: mech.toggle.label, note: mech.toggle.note || "",
        active: !!it.getFlag?.("warhammer-dbc", "techActive")
      });
    }
    if (mech.ironFocus) {
      techFocusList.push({ implant: it.name.split("/")[0].trim(), quality: q, mod: IRON_MOD[q] ?? "0" });
    }
  }
  context.techGenActions = techGen;
  context.techToggles    = techToggles;
  context.techFocusList  = techFocusList;
}
