// module/apps/chargen/step-dossier.mjs
// Этап IX мастера создания: итоговое Досье, список незаполненных этапов, сводки обучения и Веры.

import { SUBRACES } from "../../constants/races.mjs";
import { CHARACTERISTICS, APTITUDES } from "../../constants/characteristics.mjs";
import { SKILLS_DEF, GROUP_SKILLS_DEF } from "../../constants/skills.mjs";
import { godOwner } from "../../loyalists/throne.mjs";
import { getLegion } from "../../constants/legions.mjs";
import { AZURIANE_PATHS, PATH_GRADES } from "../../constants/aeldari-paths.mjs";
import { isAeldariBranch, effectiveAeldariBranch, getSolarFlareBrother } from "../../constants/aeldari-chargen.mjs";
import { isNecronRace } from "../../constants/necrons/chargen.mjs";
import { ruTalentEntry, ruGearString } from "../../sheets/character/shared.mjs";
import { imperialFaithByKey, loyalVirtueByKey } from "../../constants/imperial-faith.mjs";
import { NAVIGATOR_MUTATION_BY_KEY } from "../../constants/navigator-houses.mjs";
import {
  SPLICE_ADAPTATION_BY_KEY, SPLICE_UNNATURAL_META, computeSpliceSummary, spliceResolvedTraits
} from "../../constants/splice-adaptations.mjs";
import {
  GEAR_MOD_EXCHANGE_COUNT, GEAR_MOD_EXCHANGE_MAX_RARITY, totalGearExchangedCount
} from "../../sheets/character/creation.mjs";
import { aspirationDesc } from "../../constants/aspirations.mjs";
import { isDivinationsEnabled } from "../../helpers/houserules.mjs";
import { fastLearnerPctFromCreation, applyFastLearnerXp } from "../../constants/fast-learner.mjs";
import { esc } from "../../helpers/html.mjs";
import {
  GP_QUALITY, CH, ROMAN, APT_MAX, ALIGNS, walksPaths,
  WRACK_UPGRADE_GP_COST, WRACK_TRAIT_UPGRADES
} from "./constants.mjs";
import { filterRemovedTraits } from "../../sheets/character/creation/race-legion.mjs";
import { capFirst, radarSVG } from "./visuals.mjs";
import { talentTooltipText, renderTraitChipHtml } from "./tooltips.mjs";

/** Что ещё не заполнено — с переходом на этап. */
export function renderTodoList(app) {
  const vis = app._visibleSteps();
  const rows = vis.slice(0, -1).map((i, vIdx) => [i, vIdx, app._blocker(i)]).filter(([, , b]) => b);
  if (!rows.length) return `<div class="cg-todo ok"><i class="fa-solid fa-circle-check"></i>Все этапы заполнены — можно вносить в реестр.</div>`;
  return `<div class="cg-todo"><b><i class="fa-solid fa-triangle-exclamation"></i>Осталось заполнить</b>${rows.map(([i, vIdx, b]) => `<a data-go="${i}"><span>${ROMAN[vIdx]}. ${esc(app._stepMeta(i).title)}</span><em>${esc(b)}</em><i class="fa-solid fa-arrow-right"></i></a>`).join("")}</div>`;
}

/** Итоговое Досье персонажа (этап IX). */
export function renderDossier(app) {
  const S = app.S, { race, arch, sub, past } = app.resolved, tot = app._totals(), base = app._base();
  const bundle = app._aeldariBundle?.();
  const necBundle = app._necronBundle?.();
  const isAel = isAeldariBranch(S.raceKey);
  const isNec = isNecronRace(S.raceKey);
  const eff = effectiveAeldariBranch(S.raceKey, S.ynnariPast);
  const lg = getLegion(S.legion), ch = lg?.chapters?.find(c => c.id === S.chapter);
  const spliceSum = S.raceKey === "splice" ? computeSpliceSummary(S.spliceBase, S.spliceExtras) : null;
  const removedSet = new Set((bundle?.removesTraits || []).map(x => String(x || "").toLowerCase()));
  const keepTrait = (t) => {
    const s = String(typeof t === "string" ? t : (t?.name || "")).toLowerCase();
    if (!s) return false;
    for (const rm of removedSet) if (rm && s.includes(rm)) return false;
    return true;
  };
  let raceTraits = (S.raceKey === "splice"
    ? spliceResolvedTraits(race?.traits || [], { base: S.spliceBase, extras: S.spliceExtras, unnatural: S.spliceUnnatural })
    : filterRemovedTraits(race?.traits || [], sub)).filter(keepTrait);
  if (S.raceKey === "drukhari" && !S.subKey && S.drukhariDropImmortality) {
    raceTraits = raceTraits.filter(t => !/^The Price of Immortality|Цена Бессмертия/i.test(String(t?.name || t || "")));
  }
  const pastTraits = (((S.raceKey === "ynnari" || S.raceKey === "harlequin") && app._pastKey() === "drukhari")
    ? (past?.traits || []).filter(t => !/through\s+the\s+pain|godless|сквозь\s+боль|безбожн/i.test(String(t?.name || t || "")))
    : (past?.traits || [])).filter(keepTrait);
  const hwSel = app._homeworldSelected?.() || {};
  const hwFx = app._homeworldFx?.() || {};
  const aspFx = app._aspirationFx?.() || {};
  const divFx = app._divinationFx?.() || {};
  const divSel = app._divinationSelected?.() || {};
  const aspList = app._aspirationSelectedList?.() || [];
  const traits = [...raceTraits, ...pastTraits, ...(sub?.traits || []), ...(arch?.trait ? [arch.trait] : []), ...(arch?.extraTraits || [])];
  const originTraits = [...(bundle?.originTraits || []), ...(necBundle?.originTraits || []), ...(hwFx.traits || [])];
  const row = (k, v) => v ? `<div class="dr"><span>${k}</span><b>${esc(v)}</b></div>` : "";
  const blocked = app._firstBlocked();
  const raceXpCost = Math.max(0, Number(race?.cost) || 0);
  const raceMinXp = Math.max(raceXpCost, Number(race?.minStartXp) || 0);
  const waiveTrueborn = S.subKey === "truebornDrukhari" && Boolean(bundle?.waiveTruebornXp);
  const subXpCost = waiveTrueborn ? 0 : Math.max(0, Number(sub?.cost) || 0);
  const originBonusXp = Math.max(0, Number(bundle?.bonusXp) || 0);
  const totalOriginXpCost = raceXpCost + subXpCost;
  const minNeededXp = Math.max(raceMinXp, totalOriginXpCost);
  const startXpVal = Math.max(0, Number(S.xpStart) || 0);
  const flPct = fastLearnerPctFromCreation({
    raceKey: S.raceKey, race, past, sub,
    spliceAdaptations: S.raceKey === "splice" ? { base: S.spliceBase, extras: S.spliceExtras } : null
  });
  const flCalc = applyFastLearnerXp(startXpVal, flPct);
  const effectiveStartXp = flCalc.total + originBonusXp;
  const xpShort = minNeededXp > 0 && effectiveStartXp < minNeededXp;
  const startXpDisp = (() => {
    const flPart = flCalc.bonus !== 0
      ? ` ${flCalc.bonus > 0 ? "+" : "−"} ${Math.abs(flCalc.bonus)} (Ловит на Лету ${flPct > 0 ? "+" : ""}${flPct}%)`
      : "";
    const origPart = originBonusXp > 0 ? ` + ${originBonusXp} (происх.)` : "";
    const eqPart = (flPart || origPart) ? ` = ${effectiveStartXp} XP` : "";
    if (totalOriginXpCost > 0) {
      const src = raceXpCost && subXpCost ? "раса+субраса" : raceXpCost ? "раса" : "субраса";
      return `${startXpVal} XP${flPart}${origPart}${eqPart} (−${totalOriginXpCost} XP ${src} → ${effectiveStartXp - totalOriginXpCost} XP)`;
    }
    return `${startXpVal} XP${flPart}${origPart}${eqPart}`;
  })();
  const startCorDisp = (() => {
    if (S.raceKey === "harlequin" || S.subKey === "eldanar" || isNec) return "";
    const parts = [];
    if (race?.startCor) parts.push(`раса +${race.startCor}`);
    if (sub?.startCor) parts.push(`субраса +${sub.startCor}`);
    if (arch?.startCor) {
      if (typeof arch.startCor === "string" && /[dк]/i.test(arch.startCor)) {
        parts.push(S.archCorRollVal > 0 ? `архетип +${S.archCorRollVal} (${arch.startCor})` : `архетип +${arch.startCor} (автобросок)`);
      } else {
        parts.push(`архетип +${arch.startCor}`);
      }
    }
    if (app.navigatorHouse?.corruption) parts.push(`дом Навигатора +${app.navigatorHouse.corruption}`);
    if (godOwner({ type: "character", system: { alignment: S.align, race: S.raceKey, geneSeed: { legion: S.legion } } })) {
      parts.push("Печать Генокода +1d10 (автобросок)");
    }
    if (hwFx.cor > 0) parts.push(`родной мир +${hwFx.cor}`);
    else if (hwFx.corRoll) parts.push(`родной мир +${hwFx.corRoll} (автобросок)`);
    if (aspFx.cor) parts.push(`стремления +${aspFx.cor}`);
    if (divFx.cor) parts.push(`предсказание +${divFx.cor}`);
    return parts.join(" · ");
  })();
  const shiftsSummary = app._validCharShifts()
    .map(sh => `${CHARACTERISTICS[sh.from]?.abbr || sh.from}−5 → ${CHARACTERISTICS[sh.to]?.abbr || sh.to}+5`)
    .join(", ");
  const pathsSummary = S.paths.length
    ? `${S.paths.map(p => `${S.activePathKey === p.key ? "★ " : ""}${AZURIANE_PATHS[p.key]?.label || p.key} (${PATH_GRADES[p.grade]})`).join(", ")}${!S.activePathKey ? " · Все Пути закрыты" : ""}`
    : "—";
  const heSummary = (S.raceKey === "halfEldar" && S.subKey !== "grayman")
    ? (() => {
        const mode = S.halfEldarUnnaturalMode === "one4" ? "one4" : "two2";
        const stats = (S.halfEldarUnnaturalStats || []).filter(Boolean).slice(0, mode === "one4" ? 1 : 2);
        const unnatPart = stats.length
          ? stats.map(k => `Сверхъест. ${CHARACTERISTICS[k]?.abbr || k.toUpperCase()} (+${mode === "one4" ? 4 : 2})`).join(", ")
          : "";
        const psyMap = { none: "не псайкер", bound: "Связанный псайкер", unbound: "Несвязанный псайкер" };
        return [unnatPart, psyMap[S.halfEldarPsyker] || "не псайкер"].filter(Boolean).join(" · ");
      })()
    : "";
  const extraWMod = (aspFx.wounds || 0) + (divFx.wounds || 0) + (hwFx.wounds || 0) + (bundle?.woundsMod || 0);
  const woundsDisp = arch?.wounds && (arch.wounds + [race?.woundsMod, past?.woundsMod, extraWMod].filter(Boolean).map(n => (n > 0 ? "+" : "−") + Math.abs(n)).join(""));
  const unnatWp = (() => {
    let add = 0;
    for (const tr of [...traits, ...originTraits]) {
      const nm = String(typeof tr === "string" ? tr : (tr?.name || ""));
      const m = nm.match(/(?:Unnatural\s+Willpower|Сверхъестественн[а-яё]*\s+Вол[а-яё]*)\s*\(\s*\+?(\d+)\s*\)/i);
      if (m) add = Math.max(add, Number(m[1]) || 0);
    }
    if (S.raceKey === "halfEldar" && S.subKey !== "grayman") {
      const mode = S.halfEldarUnnaturalMode === "one4" ? "one4" : "two2";
      const stats = (S.halfEldarUnnaturalStats || []).slice(0, mode === "one4" ? 1 : 2);
      if (stats.includes("wp")) add = Math.max(add, mode === "one4" ? 4 : 2);
    }
    return add;
  })();
  const wpB = Math.floor((tot.wp || base.wp || 0) / 10) + unnatWp;
  const archFateBonus = ["aelAeldarii", "exExile"].includes(S.archKey) ? 1 : 0;
  const fateVal = Math.max(0, 1 + (bundle?.fateMod || 0) + (Number(sub?.fateMod) || 0) + archFateBonus + (Number(divFx.infPoint) || 0));
  const aelResourceRow = S.raceKey === "drukhari"
    ? row("Очки Боли", `0 / ${wpB} (W.b · Безбожник)`)
    : S.raceKey === "ynnari"
      ? row("Мёртвое Могущество", `0 / ${wpB * 3} (W.b×3) · Судьба ${fateVal}`)
      : isAel
        ? row("Очки Судьбы", `${fateVal}${bundle?.fateMod ? ` (происх. ${bundle.fateMod > 0 ? "+" : "−"}${Math.abs(bundle.fateMod)})` : ""}`)
        : "";
  const brotherObj = S.solarFlareBrother ? getSolarFlareBrother(S.solarFlareBrother) : null;
  const aelOriginRows = isAel ? [
    bundle?.worldObj ? row("Мир-Корабль", bundle.worldObj.label) : "",
    bundle?.bandObj ? row("Корсарская группа", `${bundle.bandObj.label}${S.aelBandNoStats ? " (без статов)" : ""}${brotherObj ? ` · ${brotherObj.name}` : ""}`) : "",
    bundle?.districtObj ? row("Район Комморры", bundle.districtObj.label) : "",
    bundle?.factionObj ? row("Фракция Друкхари", `${bundle.factionObj.label}${S.drukhariFactionNoStats ? " (без статов)" : ""}`) : "",
    bundle?.masqueObj ? row("Маска Арлекинов", bundle.masqueObj.label) : "",
    bundle?.roleMaskObj ? row("Маска роли", `${bundle.roleMaskObj.name} (${bundle.roleMaskObj.rune})`) : "",
    bundle?.exoditeWorldObj ? row("Девичий Мир", S.exoditeWorldName?.trim() ? `${S.exoditeWorldName.trim()} (${bundle.exoditeWorldObj.label})` : bundle.exoditeWorldObj.label) : "",
    S.psyAwakening && (eff === "azuriane" || eff === "exodite") ? row("Пси-Пробуждение", "+2 бPR, +550 XP на психосилы") : "",
    S.raceKey === "ynnari" && S.ynnariRevenant ? row("Пробуждение Ревенанта", "PR 1 + фокус Ревенанта (ГМ)") : "",
    S.raceKey === "drukhari" && !S.subKey && S.drukhariDropImmortality ? row("Цена Бессмертия", `Отказ (+${S.infDropRoll || "3d5"} Влияния)`) : "",
    bundle?.corExprs?.length ? row("Порча (происх.)", `+${bundle.corExprs.join(" + ")} Порчи`) : ""
  ].filter(Boolean).join("") : "";
  const necOriginRows = isNec && necBundle ? [
    row("Династия", necBundle.dynasty.name),
    row("Аномалия Оболочки", `${necBundle.subrace.name}${necBundle.subraceChassis ? ` (${necBundle.subraceChassis.name})` : ""}${necBundle.subraceXpCost ? ` (−${necBundle.subraceXpCost} XP)` : ""}`),
    row("Отголосок Плоти", necBundle.echo.name),
    row("Принцип Триархии", necBundle.principle.name),
    arch?.isCryptek ? row("Криптекология", `${necBundle.discipline.name} (CR ${arch.cryptekRank || 1})`) : "",
    row("Очки Вечности", `Inf.b${necBundle.dynasty?.id === "ithakas" ? " + 1 (Итакас)" : ""} · не сжигаются (пороги действий Inf 0+ / 40+ / 65+)`)
  ].filter(Boolean).join("") : "";
  const hasFaithTrad = app._hasFaithTradition?.() !== false;
  const dossierReqIdx = new Set((app._gearPlan?.requests || []).map(r => r.index));
  const dossierExMap = S.gearExchanges || {};
  const dossierAutoKept = (app._gearPlan?.resolved || [])
    .map((text, idx) => ({ text, idx }))
    .filter(({ idx }) => !dossierReqIdx.has(idx) && !(Number(dossierExMap[idx]) > 0));
  const dossierChosenRefs = (app._gearPlan?.requests || []).flatMap(req => {
    const exN = Number(dossierExMap[req.index]) || 0;
    const effQty = Math.max(0, req.qty - exN);
    return (S.gearRefs[req.index] || []).slice(0, effQty)
      .map(ref => (app._gearOptions?.get(req.index) || []).find(o => o.value === ref)?.name)
      .filter(Boolean);
  });
  const dossierGpItems = S.gp || [];
  const dossierScopedItems = Object.values(S.scopedGp || {}).flat().filter(Boolean);
  const dossierGearTotal = dossierAutoKept.length + dossierChosenRefs.length + dossierGpItems.length + dossierScopedItems.length + (S.gearUpgrades?.length || 0);
  return `<div class="cg-dossier">${app._todoList()}
    <div class="cg-file">
      <div class="cg-file-stripe">ADMINISTRATUM · FORMA PERSONAE · №${String(app.actor.id).slice(0, 8).toUpperCase()}</div>
      <div class="cg-file-top">
        <a class="cg-portrait" data-act="portrait" data-tooltip="Сменить портрет"><img src="${esc(S.img)}" alt=""/><span class="scan"></span><span class="frame"></span></a>
        <div class="cg-file-id">
          <label>Имя в реестре</label>
          <input type="text" class="cg-name" data-name value="${esc(S.name)}" placeholder="Имя персонажа"/>
          <div class="cg-file-rows">
            ${row("Раса", race?.label)}${row("Прошлое", past?.label)}${row("Субраса", sub?.label || (S.subKey && SUBRACES[S.subKey]))}
            ${(startXpVal > 0 || totalOriginXpCost > 0 || originBonusXp > 0) ? row("Стартовый опыт", startXpDisp) : ""}
            ${S.charMode === "pointbuy" ? row("Распределение", `Сборка (${app._pointBuySpent()} / ${app._pointBuyBudget()} очк.)`) : ""}
            ${shiftsSummary ? row("Смещение хар-к", shiftsSummary) : ""}
            ${S.subKey === "grayman" ? row("Серый Человек", "Связанный псайкер (PR 1) · Размытие, Принуждение, Дежавю, Невидимость (+1 бPR)") : ""}
            ${heSummary ? row("Наследие Полуэльдара", heSummary) : ""}
            ${race?.fateRoll ? row("Очки Судьбы", S.fateRollValue != null ? `${S.fateRollValue} (таблица ${race.fateRoll})` : `автобросок (${race.fateRoll})`) : ""}
            ${app.navigatorHouse ? row("Дом Навигатора", `${app.navigatorHouse.name}${S.navigatorMutation ? ` · ${NAVIGATOR_MUTATION_BY_KEY[S.navigatorMutation]?.name}` : ""}`) : ""}
            ${spliceSum ? row("Гено-Сплайс", [
              spliceSum.fastLearnerRating > 0 ? `Ловит на Лету ${spliceSum.fastLearnerRating}%` : "Ловит на Лету 0% (заменён)",
              `Нестабильный Геном +${spliceSum.unstableGenomeBonus}`,
              S.spliceUnnatural && SPLICE_UNNATURAL_META[S.spliceUnnatural] ? `Сверхъест. ${SPLICE_UNNATURAL_META[S.spliceUnnatural].abbr} (2)` : ""
            ].filter(Boolean).join(" · ")) : ""}
            ${spliceSum ? row("Адаптации", [...spliceSum.baseKeys, ...spliceSum.extraKeys].map(k => SPLICE_ADAPTATION_BY_KEY[k]?.name).filter(Boolean).join(", ")) : ""}
            ${aelOriginRows}
            ${necOriginRows}
            ${hwSel.entry ? row("Родной мир", `${hwSel.entry.name} (${hwSel.entry.modsText})`) : ""}
            ${walksPaths(S) ? row("Пути", pathsSummary)
              : (!isAel && !isNec ? row("Мировоззрение", app._noAlign() ? "Вне Империума" : ALIGNS.find(a => a.key === S.align)?.name) : "")}
            ${app._needsVirtue() ? row("Добродетель", loyalVirtueByKey(S.virtue) ? `${loyalVirtueByKey(S.virtue).label} (отражение: ${loyalVirtueByKey(S.virtue).mirror})` : "—") : ""}
            ${row("Архетип", arch?.name)}${row("Легион", lg && S.raceKey === "astartes" ? `${lg.num} ${lg.name}${ch ? ` · ${ch.name}` : ""}` : "")}
            ${app._faithEligible() && hasFaithTrad ? row("Традиция Веры", `${imperialFaithByKey(S.faith)?.name || "—"}${S.patronSaint ? ` · ${S.patronSaint}` : ""}`) : ""}
            ${row("Раны", woundsDisp)}${startCorDisp ? row("Стартовая Порча", startCorDisp) : ""}${aelResourceRow}${row("Влияние", app._infValue() != null ? `${app._infValue()} · Очки Снаряжения ${app._gpBudget()}` : arch?.infRoll)}
          </div>
        </div>
      </div>
      <div class="cg-file-grid">
        <div class="cg-file-chars">${CH.map(k => {
          const bVal = base[k] || 0;
          const dVal = tot[k] - bVal;
          const dStr = dVal >= 0 ? `+${dVal}` : `−${Math.abs(dVal)}`;
          return `<div><span>${CHARACTERISTICS[k].abbr}</span><b>${tot[k]}</b><small>${bVal}${dStr}</small></div>`;
        }).join("")}</div>
        <div class="cg-radar-box">${radarSVG(base, tot, { size: 200, max: 60 })}</div>
      </div>
      ${aspList.length ? `<h5>Стремления <em>${aspList.length} / 3${S.aspirAutoApply === false ? " · справка" : ""}</em></h5>
        <div class="cg-traits">${aspList.map(x => `<span class="cg-trait" data-tooltip="${esc(aspirationDesc(x.entry, app._aspirAlign?.() || S.align))}">${esc(x.entry.name)} (${esc(x.entry.mods)})</span>`).join("")}</div>
        ${aspFx.extraGearR4 ? `<p class="cg-hint"><i class="fa-solid fa-gem"></i> Богатство: +${aspFx.extraGearR4} доп. снаряжение с редкостью до R4 (согласуется с ГМом).</p>` : ""}` : ""}
      ${app._homeworldAllowed?.() && hwSel.entry ? `<h5>Родной мир <em>${esc(hwSel.entry.modsText)}${S.homeworld?.autoApply === false ? " · справка" : ""}</em></h5>
        <div class="cg-boon ok"><b>${esc(hwSel.entry.name)} — «${esc(hwSel.entry.featureName)}»</b><p>${esc(hwSel.entry.featureText)}</p>${hwFx.friendlyLores?.length ? `<p class="cg-hint">Дружественные знания: ${esc(hwFx.friendlyLores.map(x => x.replace(/^[^:]+:/, "")).join(", "))}</p>` : ""}${hwFx.cor > 0 ? `<p class="cg-hint">Стартовая Порча: +${hwFx.cor}</p>` : (hwFx.corRoll ? `<p class="cg-hint">Стартовая Порча: +${esc(hwFx.corRoll)} (автобросок)</p>` : "")}</div>` : ""}
      ${isDivinationsEnabled() && divSel.entry ? `<h5>Предсказание <em>${S.divination?.roll ? `d100 = ${String(S.divination.roll).padStart(2, "0")}` : esc(divSel.entry.range)}${S.divination?.autoApply === false ? " · справка" : ""}</em></h5>
        <div class="cg-boon ok"><b>«${esc(divSel.entry.name)}»</b><p>${esc(divSel.entry.effectText)}</p></div>` : ""}
      <h5>Склонности <em>${(S.aptitudes || []).length} / ${APT_MAX} + Общее</em></h5>
      <div class="cg-traits"><span class="cg-trait">Общее</span>${(S.aptitudes || []).map(k => `<span class="cg-trait">${esc(APTITUDES[k] || k)}</span>`).join("")}</div>
      ${S.subKey === "eldanar" && (S.eldanarFriendlyChars?.length || S.eldanarFriendlySkills?.length) ? `<h5>Дружественное обучение (Эльданар)</h5>
        <div class="cg-traits">${(S.eldanarFriendlyChars || []).map(c => `<span class="cg-trait">${esc(CHARACTERISTICS[c]?.abbr || c)}</span>`).join("")}${(S.eldanarFriendlySkills || []).map(sk => `<span class="cg-trait">${esc(SKILLS_DEF[sk]?.label || GROUP_SKILLS_DEF[sk]?.label || app.sheet._ruSkills(sk))}</span>`).join("")}</div>` : ""}
      ${S.subKey === "wrack" && S.wrackTraitUpgrade ? `<h5>Улучшение Тела Развалины (${WRACK_UPGRADE_GP_COST} ОС)</h5>
        <div class="cg-traits"><span class="cg-trait">${esc(WRACK_TRAIT_UPGRADES.find(u => u.id === S.wrackTraitUpgrade)?.label || S.wrackTraitUpgrade)}</span></div>` : ""}
      <h5>Будут созданы черты <em>${traits.length}</em></h5>
      <div class="cg-traits">${traits.map(renderTraitChipHtml).join("") || `<span class="cg-hint">Нет</span>`}</div>
      ${originTraits.length ? `<h5>Особенности происхождения <em>${originTraits.length}</em></h5>
        <div class="cg-traits">${originTraits.map(renderTraitChipHtml).join("")}</div>` : ""}
      ${app._dossierTraining()}
      ${app._dossierFaith()}
      ${app._psyGrant() ? `<h5>Психосилы <em>${S.psyPicks.length} · ${app._psySpent()} / ${app._psyGrant()} XP</em></h5>
        <div class="cg-traits">${(app._psyOptions || []).filter(o => S.psyPicks.includes(o.id)).map(o => `<span class="cg-trait">${esc(o.name)}</span>`).join("") || `<span class="cg-hint">Не выбраны</span>`}</div>` : ""}
      ${app._techGrant() ? `<h5>Техночудеса <em>${(S.techPicks || []).length} · ${app._techSpent()} / ${app._techGrant()} XP</em></h5>
        <div class="cg-traits">${(app._techOptions || []).filter(o => (S.techPicks || []).includes(o.id)).map(o => `<span class="cg-trait">${esc(o.name)}</span>`).join("") || `<span class="cg-hint">Не выбраны</span>`}</div>` : ""}
      <h5>Снаряжение <em>${dossierGearTotal}</em></h5>
      ${(dossierAutoKept.length || dossierChosenRefs.length || dossierGpItems.length) ? `<div class="cg-traits">
        ${dossierAutoKept.map(e => `<span class="cg-trait">${esc(capFirst(ruGearString(e.text)))}</span>`).join("")}
        ${dossierChosenRefs.map(nm => `<span class="cg-trait">${esc(nm)}</span>`).join("")}
        ${dossierGpItems.map(c => {
          const qLbl = c.quality && c.quality !== "common" && !String(c.ref || "").startsWith("ammunition|") ? ` (${GP_QUALITY[c.quality] || c.quality})` : "";
          return `<span class="cg-trait">${esc(c.name)}${esc(qLbl)} · ОС</span>`;
        }).join("")}
      </div>` : ""}
      ${totalGearExchangedCount(S.gearExchanges) ? `<div class="cg-traits">${Object.entries(S.gearExchanges || {}).filter(([, n]) => n > 0).map(([idx, n]) => `<span class="cg-trait">⇄ ${esc(capFirst(ruGearString(app._gearPlan?.resolved?.[Number(idx)] || "")))}${n > 1 ? ` ×${n}` : ""} → +${n * GEAR_MOD_EXCHANGE_COUNT} мод. ≤R${GEAR_MOD_EXCHANGE_MAX_RARITY}</span>`).join("")}</div>` : ""}
      ${S.gearUpgrades?.length ? `<div class="cg-traits">${S.gearUpgrades.map(u => `<span class="cg-trait">${esc(u.name)} → ${esc(app._upgradeTargetLabel(u.target))}</span>`).join("")}</div>` : ""}
      ${dossierScopedItems.length ? `<div class="cg-traits">${dossierScopedItems.map(x => `<span class="cg-trait">${esc(x.name)}</span>`).join("")}</div>` : ""}
      <p class="cg-hint">Комплект и все ручные выборы зафиксированы на этапе «Снаряжение» и будут выданы без дополнительных окон.</p>
      <p class="cg-hint">Характеристики, раны и влияние заполняются только там, где на листе пусто; недостающие черты, таланты и навыки добавятся бесплатно. Повторный запуск безопасен.</p>
      ${xpShort ? `<div class="cg-boon warn"><h5><i class="fa-solid fa-triangle-exclamation"></i>Недостаточно стартового опыта для происхождения</h5><p>${raceXpCost > 0 ? `Раса «${esc(race?.label || S.raceKey)}» стоит ${raceXpCost} XP${raceMinXp > raceXpCost ? ` (минимум кампании ${raceMinXp} XP)` : ""}. ` : ""}${subXpCost > 0 ? `Субраса «${esc(sub?.label || SUBRACES[S.subKey] || S.subKey)}» стоит ${subXpCost} XP. ` : ""}Итоговый стартовый опыт равен ${effectiveStartXp} XP (нужно не менее ${minNeededXp} XP, остаток станет ${effectiveStartXp - totalOriginXpCost} XP). Можно создать по решению ГМа или повысить XP на этапе «Происхождение».</p></div>` : ""}
      ${blocked >= 0 ? `<div class="cg-warn"><i class="fa-solid fa-triangle-exclamation"></i>Не заполнен этап «${esc(app._stepMeta(blocked).title)}»: ${esc(app._blocker(blocked))}. <a data-go="${blocked}">Перейти</a></div>` : ""}
      <span class="cg-stamp"><i class="cg-aquila"></i>ВНЕСЁН В РЕЕСТР</span>
    </div>
  </div>`;
}

/** Досье: навыки и таланты, которые выдаст создание (фиксированные + выбранные). */
export function renderDossierTraining(app) {
  const plan = app._trainingPlan;
  if (!plan) return "";
  const { skillPicks, talentPicks } = app._trainingPicks();
  const freeTalents = app._freeTalentPicksFlat?.() || [];
  const formatSkill = v => {
    let s = String(v || "");
    if (app.arch?.upgradeRacialTrades && /^Trade\s*\(/i.test(s)) {
      if (/\+10\b/.test(s)) s = s.replace(/\+10\b/, "+20");
      else if (!/\+\d+/.test(s)) s = `${s}+10`;
    }
    return app.sheet._ruSkills(s);
  };
  const hwFx = app._homeworldFx?.() || {};
  const divFx = app._divinationFx?.() || {};
  const skills = [
    ...plan.skillPlan.fixed.map(v => app.sheet._ruSkills(v)),
    ...skillPicks.map(formatSkill),
    ...(hwFx.skills || []).map(v => app.sheet._ruSkills(v))
  ];
  const rawTalents = [...plan.talentPlan.fixed, ...talentPicks, ...freeTalents, ...(hwFx.talents || []), ...(divFx.talents || [])];
  const skillChips = skills.map(v => `<span class="cg-trait">${esc(v)}</span>`).join("") || `<span class="cg-hint">Нет</span>`;
  const talChips = rawTalents.map(v => {
    const tip = talentTooltipText(v);
    return `<span class="cg-trait"${tip ? ` data-tooltip="${esc(tip)}"` : ""}>${esc(ruTalentEntry(v))}</span>`;
  }).join("") || `<span class="cg-hint">Нет</span>`;
  return `<h5>Навыки <em>${skills.length}</em></h5><div class="cg-traits">${skillChips}</div>
    <h5>Таланты <em>${rawTalents.length}</em></h5><div class="cg-traits">${talChips}</div>`;
}

/** Досье: Вера — традиция, Молитвы, стартовое Чудо и стартовые Очки Веры. */
export function renderDossierFaith(app) {
  if (!app._faithEligible()) return "";
  const S = app.S;
  const hasTrad = typeof app._hasFaithTradition === "function" ? app._hasFaithTradition() : true;
  const prayers = hasTrad ? (app._cachedPrayerOptions?.() || app._faithOptions?.get("Молитва Воодушевления:all") || app._faithOptions?.get("Молитва Воодушевления") || []).filter(o => S.prayers.includes(o.id)) : [];
  const miracle = (app._cachedMiracleOptions?.() || app._faithOptions?.get("Чудо Веры:c1") || app._faithOptions?.get("Чудо Веры") || []).find(o => o.id === S.miracle);
  const hasTrueFaithArch = ["loyal06", "loyal08"].includes(S.archKey);
  const heading = hasTrad
    ? (imperialFaithByKey(S.faith)?.name || "традиция не выбрана")
    : "Кровь Святого · стартовое Чудо";
  return `<h5>Вера <em>${esc(heading)}</em></h5>
    <div class="cg-traits">${prayers.map(o => `<span class="cg-trait" data-tooltip="${esc(o.benefit)}"><i class="fa-solid fa-book-open"></i> ${esc(o.name)}</span>`).join("")}
    ${miracle ? `<span class="cg-trait" data-tooltip="${esc(miracle.benefit)}"><i class="fa-solid fa-sun"></i> ${esc(miracle.name)}</span>` : ""}</div>
    ${hasTrueFaithArch ? `<p class="cg-hint">Истинная Вера: отдельный запас 3 Очка Веры. Запас выставится полным при внесении в реестр.</p>` : (app._startingMiracle() ? `<p class="cg-hint">Кровь Святого: первое Чудо Веры I Круга выдаётся бесплатно.</p>` : "")}`;
}
