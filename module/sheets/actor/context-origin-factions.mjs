// module/sheets/actor/context-origin-factions.mjs
// Контекст происхождения, рас, путей Аэльдари, фракций (Хаос / Лоялисты / Вера / Добродетель),
// Бесчестия/Боли/Мёртвого Могущества, Гемункула, Ночи и Одержимости для листа персонажа.

import { LOYAL_SIGNS } from "../../loyalists/corruption.mjs";
import { saintContext } from "../../loyalists/saint.mjs";
import { loyalEnginesPanelContext } from "../../loyalists/engine.mjs";
import { coreEnginesPanelContext, hasChaosPactElite } from "../../automation/apps/elite-hub/sheet-panel.mjs";
import { MINDSETS, LOYALIST_ORIGINS, originByKey, godOwner, claimOf, AFFILIATIONS, affilKindFor, affilEntry } from "../../loyalists/throne.mjs";
import { isAeldariBranch, effectiveAeldariBranch, buildExoditeWorldOptions, getExoditeWorld } from "../../constants/aeldari-branches.mjs";
import { BODY_TYPES } from "../../constants/body-map.mjs";
import { CHAOS_PATRONS, chaosPatronMeta } from "../../constants/chaos-patron.mjs";
import { LOYAL_VIRTUES, loyalVirtueByKey } from "../../constants/imperial-faith.mjs";
import { CHARACTERISTICS } from "../../constants/characteristics.mjs";
import { isHaemonculus } from "../../constants/haemonculus-stages.mjs";
import { nightTabFor } from "../../nightlords/core.mjs";
import { necronTabMeta, isNecronActor, isNecronCryptek } from "../../constants/necrons/core.mjs";
import { POSSESSION_TALENTS, TWIN_SPIRIT_DEMONS, manifestProfile, twinSpiritMeta } from "../../constants/possession.mjs";
import { AELDARI_RACES, RACES, RACE_GROUPS, SUBRACES } from "../../constants/races.mjs";
import { sheetEliteNames } from "../character/elite-panel-controls.mjs";
import { _groupGifts } from "../character/shared.mjs";
import { subraceNeedsApply } from "../character/subrace-apply.mjs";
import { AELDARI_NO_VIRTUE } from "./infamy-controller.mjs";
import { needContextBlock } from "./lazy-tabs.mjs";

const PATH_ICON = { "Путь Видящих": "fa-eye", "Путь Воина": "fa-khanda" };
const GOD_RU = { khorne: "Кхорн", nurgle: "Нургл", slaanesh: "Слаанеш", tzeentch: "Тзинч" };

/** Заполняет блок рас, путей, происхождения, Хаоса/Лоялистов, Гемункула и Одержимости. */
export async function applyOriginFactionsContext(sheet, context, tabNeed) {
  const actor = sheet.actor;
  const system = actor.system;
  const needBlock = (block) => needContextBlock(tabNeed, block);

  // ── Расы, субрасы и Прошлое (Иннари / Арлекин) ──────────────────────────
  context.races = RACES;
  context.raceGroups = RACE_GROUPS.map(g => ({
    label: g.label,
    races: g.races.filter(k => RACES[k]).map(k => ({ key: k, label: RACES[k].label }))
  }));
  const currentRace = RACES[system.race];
  const pastKey = system.race === "ynnari" ? system.ynnariPast
                : system.race === "harlequin" ? system.harlequinPast : "";
  const subKeys = currentRace?.subraces?.length ? currentRace.subraces : (RACES[pastKey]?.subraces || []);
  context.availableSubraces = subKeys.map(key => ({ key, label: SUBRACES[key] }));
  context.hasSubraces = context.availableSubraces.length > 0;
  context.subraceNeedsApply = subraceNeedsApply(actor);
  context.isAeldari = AELDARI_RACES.includes(system.race);
  context.isAeldariBranch = isAeldariBranch(system.race);
  context.isYnnari = system.race === "ynnari";
  context.profitFactorBonus = Math.floor((Number(system.profitFactor) || 0) / 10);

  context.ynnariPast = system.ynnariPast || "";
  context.ynnariPastLabel = RACES[system.ynnariPast]?.label || "";
  context.ynnariPastOptions = (RACES.ynnari.pastRaces || [])
    .map(k => ({ key: k, label: RACES[k]?.label || k }));

  context.isHarlequin = system.race === "harlequin";
  context.harlequinPast = system.harlequinPast || "";
  context.harlequinPastLabel = RACES[system.harlequinPast]?.label || "";
  context.harlequinPastOptions = (RACES.harlequin.pastRaces || [])
    .map(k => ({ key: k, label: RACES[k]?.label || k }));

  // ── Пути Аэльдари (ленивый импорт ~300 КБ справочника — только для Аэльдари на Способностях / Записях) ──
  if (needBlock("paths")) {
    const pathRows = Array.isArray(system.paths) ? system.paths
      : (system.paths ? Object.values(system.paths) : []);
    if (context.isAeldari || pathRows.length > 0) {
      const [bookMod, engMod, pathsMod] = await Promise.all([
        import("../../constants/aeldari-path-book.mjs"),
        import("../../constants/aeldari-path-engine.mjs"),
        import("../../constants/aeldari-paths.mjs")
      ]);
      const { PATH_BOOK, PATH_RULES } = bookMod;
      const { activeRows, gradeFacts, pathRequirementIssue, pickChoices, tokenChips } = engMod;
      const { AZURIANE_PATHS, PATH_GRADES, PATH_GRADE_ORDER, buildPathSelectOptions } = pathsMod;
      const activeSet = new Set(activeRows(system));
      context.charPaths = pathRows.map((row, idx) => {
        const key = row.key || "";
        const grade = row.grade || "";
        const path = AZURIANE_PATHS[key];
        const book = PATH_BOOK[key] || null;
        const gradeIdx = PATH_GRADE_ORDER.indexOf(grade);
        const cumChar = {};
        let cumCor = 0;
        const grades = PATH_GRADE_ORDER.filter(gk => path?.grades?.[gk]).map(gk => {
          const g = path.grades[gk];
          const reached = PATH_GRADE_ORDER.indexOf(gk) <= gradeIdx;
          if (reached) {
            for (const [ck, cv] of Object.entries(g.auto?.charBonus || {})) cumChar[ck] = (cumChar[ck] || 0) + cv;
            if (g.auto?.corLimit) cumCor = Math.max(cumCor, g.auto.corLimit);
          }
          const f = gradeFacts(g.desc);
          return {
            key: gk, label: PATH_GRADES[gk], reached, current: gk === grade, lost: gk === "lost",
            skills: f.skills.map(x => x.label), talents: f.talents, traits: f.traits,
            unnatural: f.unnatural.map(u => `Unnatural ${u.abbr} (+${u.val})`), items: f.items
          };
        });
        const autoBits = [];
        for (const [ck, cv] of Object.entries(cumChar)) autoBits.push(`Unnatural ${CHARACTERISTICS[ck]?.abbr || ck.toUpperCase()} (+${cv})`);
        if (cumCor) autoBits.push(`+${cumCor} к лимиту Порчи`);
        const slots = (tokens, kind) => tokens.filter(t => t.pick).flatMap((t, ti) => Array.from({ length: t.pick }, (_, n) => {
          const val = (row.picks?.[kind] || [])[ti * 10 + n] || "";
          return {
            kind, slot: ti * 10 + n, type: t.type || "", value: val,
            options: pickChoices(t.type).map(o => ({ ...o, selected: o.value === val }))
          };
        }));
        const active = activeSet.has(row);
        return {
          idx, key, grade, active,
          pathOptions: buildPathSelectOptions(key),
          label: path?.label || "",
          group: path?.group || "Прочие Пути",
          icon: PATH_ICON[path?.group] || (key === "damnation" ? "fa-skull" : "fa-gem"),
          short: book?.short || "", lore: book?.lore || "",
          req: pathRequirementIssue(system, key),
          special: book?.special || "", extra: book?.extra || "",
          friendly: tokenChips((book?.friendly || []).filter(t => !t.pick)),
          forbidden: tokenChips((book?.forbidden || []).filter(t => !t.pick)),
          fSlots: book ? slots(book.friendly, "f") : [],
          xSlots: book ? slots(book.forbidden, "x") : [],
          hasSkills: !!book && (book.friendly.length || book.forbidden.length),
          grades,
          gradeSteps: grades.map(g => ({ key: g.key, label: g.label, reached: g.reached, current: g.current, lost: g.lost })),
          autoLabel: autoBits.join(", ")
        };
      });
      context.pathRules = PATH_RULES;
    } else {
      context.charPaths = [];
      context.pathRules = null;
    }
  }

  // ── Происхождение Аэльдари (вкладка Записи) ─────────────────────────────
  const effBranch = effectiveAeldariBranch(system.race, system.ynnariPast);
  context.isDrukhari = system.race === "drukhari";
  context.showCraftworld = effBranch === "azuriane" || system.race === "halfEldar";
  context.showDrukhariOrigin = effBranch === "drukhari";
  context.showHarlequinOrigin = effBranch === "harlequin";
  context.showExoditeOrigin = effBranch === "exodite";
  context.showCorsairBand = isAeldariBranch(system.race);
  context.showWorldOrigin = context.showCraftworld;
  if (needBlock("aeldariOrigins")) {
    const loaders = [];
    if (context.showHarlequinOrigin) {
      loaders.push(import("../../constants/harlequin-masques.mjs").then(m => {
        context.masqueOptions = m.buildMasqueOptions(system.harlequinMasque || "");
        context.selectedMasque = m.getMasque(system.harlequinMasque || "");
        context.harlequinRoleMaskOptions = m.buildHarlequinRoleMaskOptions(system.harlequinRoleMask || "");
        context.harlequinRoleMaskObj = m.getHarlequinRoleMask(system.harlequinRoleMask || "");
      }));
    }
    if (context.showCraftworld || context.showCorsairBand) {
      loaders.push(import("../../constants/aeldari-origins.mjs").then(m => {
        if (context.showCraftworld) {
          context.worldOptions = m.buildWorldSelectOptions(system.world || "");
          context.selectedWorld = m.getWorld(system.world || "");
        }
        if (context.showCorsairBand) {
          context.bandOptions = m.buildBandSelectOptions(system.band || "");
          context.selectedBand = m.getBand(system.band || "");
        }
      }));
    }
    if (context.showDrukhariOrigin) {
      loaders.push(import("../../constants/drukhari-factions.mjs").then(m => {
        context.drukhariFactionOptions = m.buildDrukhariFactionOptions(system.drukhariFaction || "");
        context.selectedDrukhariFaction = m.getDrukhariFaction(system.drukhariFaction || "");
        context.drukhariDistrictOptions = m.buildDrukhariDistrictOptions(system.drukhariDistrict || "");
        context.selectedDrukhariDistrict = m.getDrukhariDistrict(system.drukhariDistrict || "");
      }));
    }
    if (context.showExoditeOrigin) {
      context.exoditeWorldOptions = buildExoditeWorldOptions(system.exoditeWorld || "");
      context.exoditeWorldObj = getExoditeWorld(system.exoditeWorld || "standard");
    }
    if (loaders.length) await Promise.all(loaders);
  }

  // ── Телосложение (PNG-маски фигуры на вкладке Тело / Записи) ────────────
  if (needBlock("bodyTypes")) {
    context.bodyTypes = Object.entries(BODY_TYPES).map(([key, label]) =>
      ({ key, label, selected: (system.bodyType || "male") === key }));
  }

  // ── Бесчестие / Очки Судьбы / Очки Боли / Мёртвое Могущество ────────────
  const { infamyContext, painContext, deadMightContext, standardFateContext } = await import("../../apps/infamy-points.mjs");
  context.isDaemonActor = actor.type === "daemon";
  context.isHeretic = !context.isAeldariBranch && system.alignment === "heretic";
  context.hasChaosPactElite = actor.type === "character" && hasChaosPactElite(actor);
  if (sheet._infamyLoyal && sheet._infamyEnabled) {
    const ip = Math.max(0, Number(foundry.utils.getProperty(actor, sheet._infamyPath)) || 0);
    context.infamy = infamyContext(actor, sheet._infamyKey,
      { ip, ipMax: sheet._infamyMax, showCounter: sheet._infamyShowCounter, loyal: true });
    context.infamy.loyalDeath = true;
  }
  context.isGM = game.user.isGM;
  context.fateLoyalAuto = sheet._infamyLoyal;
  context.fateDerivedFromBase = Boolean(context.isAeldariBranch || system.race === "sslyth");
  if (actor.type === "character" && needBlock("loyalEngine")) {
    context.loyalEngines = loyalEnginesPanelContext(actor);
    context.loyalEngine = context.loyalEngines?.engines?.[0] || null;
    context.coreEngines = coreEnginesPanelContext(actor);
    const names = sheetEliteNames(actor);
    if (names.length) {
      const { elitePanelContext } = await import("../character/elite-panel.mjs");
      context.elitePanel = await elitePanelContext(sheet, names);
    }
  }
  if ((context.isHeretic || context.hasChaosPactElite) && sheet._infamyEnabled) {
    const patronKey = system.patronGod || "undivided";
    if (context.isHeretic) {
      const ip = Math.max(0, Number(foundry.utils.getProperty(actor, sheet._infamyPath)) || 0);
      context.infamy = infamyContext(actor, sheet._infamyKey,
        { ip, ipMax: sheet._infamyMax, showCounter: sheet._infamyShowCounter });
    }
    context.chaosPatron = chaosPatronMeta(patronKey);
    context.chaosPatrons = CHAOS_PATRONS.map(p => ({ ...p, selected: p.key === patronKey }));
    context.showPatronPicker = sheet._showPatronPicker;
  }
  if (actor.type === "character" && system.race === "drukhari") {
    context.infamy = painContext(actor);
  } else if (actor.type === "character" && system.race === "ynnari") {
    context.infamy = deadMightContext(actor);
    context.fateMenu = standardFateContext(actor);
    const dmVal = Math.max(0, Number(system.deadMight?.value) || 0);
    const dmMax = Math.max(0, Number(system.deadMight?.max) || 0);
    context.deadMightPct = dmMax > 0 ? Math.min(100, Math.round((dmVal / dmMax) * 100)) : 0;
  } else if (actor.type === "character" && !context.infamy) {
    context.infamy = standardFateContext(actor);
  }
  context.fateMenuOpen = Boolean(sheet._fateMenuOpen);
  context.fateMenuTab = sheet._fateMenuTab || (system.race === "ynnari" ? "deadMight" : "primary");

  // ── Добродетель Императора / Книга Трона (вкладки Записи и Вера) ────────
  if (system.alignment === "loyalist" && actor.type === "character" && !context.isAeldariBranch && !AELDARI_NO_VIRTUE.has(system.race) && needBlock("loyalVirtue")) {
    context.showVirtuePicker = true;
    context.loyalVirtues = LOYAL_VIRTUES.map(v => ({ ...v, selected: v.key === system.virtue }));
    context.loyalVirtue = loyalVirtueByKey(system.virtue);
    context.saint = saintContext(actor);
    const cor = Number(system.corruption?.value) || 0;
    context.loyalSigns = LOYAL_SIGNS.map(s => ({ ...s, on: cor >= s.cor }));
    context.loyalCor = cor;
    context.loyalMindsets = Object.entries(MINDSETS).map(([k, m]) => ({ key: k, ...m, selected: system.loyalMindset === k }));
    context.loyalOrigins = LOYALIST_ORIGINS.map(o => ({ ...o, selected: system.loyalOrigin === o.name }));
    context.loyalOrigin = originByKey(system.loyalOrigin);
    const aKind = affilKindFor(system.archetype || "");
    if (aKind) {
      const curName = String(system.loyalAffil || "").split(":").slice(1).join(":");
      context.loyalAffil = {
        kind: aKind,
        label: AFFILIATIONS[aKind].label,
        entry: affilEntry(aKind, curName),
        options: AFFILIATIONS[aKind].list.map(e => ({ name: e.name, selected: e.name === curName }))
      };
    }
    const owner = godOwner(actor);
    if (owner) {
      const claim = claimOf(actor);
      context.godProperty = {
        god: GOD_RU[owner],
        claim,
        pips: Array.from({ length: 10 }, (_, i) => ({ on: i < claim, n: i + 1 }))
      };
    }
  }
  context.canRedeem = actor.type === "character" && system.alignment !== "loyalist" && !context.isAeldariBranch && !AELDARI_NO_VIRTUE.has(system.race);

  // ── Liber Noctis (вкладка НОЧЬ), Liber Aeternum (ГРОБНИЦА/НЕКРОКУЗНЯ/КРИПТЕК) и Гемункул ──
  context.nightTab = nightTabFor(actor);
  context.necronTab = necronTabMeta(actor);
  context.isNecron = isNecronActor(actor);
  context.isNecronCryptek = isNecronCryptek(actor);
  if (context.isNecronCryptek && needBlock("cryptek")) {
    const crpMod = await import("../../necrons/cryptek-tab.mjs");
    context.cryptek = crpMod.buildCryptekTabContext(actor);
  }
  context.isHaemonculus = isHaemonculus(actor);
  if (context.isHaemonculus && needBlock("haemonculus")) {
    if (typeof sheet._ensureEliteMixin === "function") await sheet._ensureEliteMixin();
    context.haem = sheet._haemContext();
  }

  // ── Одержимый (Двойной Дух) ─────────────────────────────────────────────
  // Только смертный персонаж-еретик может быть Одержимым (Демоны/Демон-Принцы сами являются демонами).
  context.possessed = actor.type === "character" && context.isHeretic && !!system.possessed;
  if (context.possessed) {
    const p = system.possession || {};
    const meta = twinSpiritMeta(p.demon || "katart");
    if (!needBlock("possession")) {
      context.possession = { meta };
    } else {
      const cor = system.corruption?.value ?? 0;
      const corB = Math.floor(cor / 10);
      const prof = manifestProfile(cor);
      const sym = Math.max(0, Math.min(5, Number(p.symbiosis) || 0));
      const symLimit = Math.max(0, Math.min(5, Math.floor(Math.min(cor, (system.characteristics?.inf?.total ?? 0)) / 15)));
      const wbDemon = Math.floor((p.demonWounds?.max ?? 0) / 10);
      const activeGiftNames = actor.items
        .filter(i => i.type === "talent" && i.name.startsWith("Дар: "))
        .map(i => i.name.replace(/^Дар:\s*/, ""));
      const activeGiftSet = new Set(activeGiftNames);
      context.possession = {
        p, meta, cor, prof, sym, symLimit,
        demonOptions: TWIN_SPIRIT_DEMONS.map(d => ({
          key: d.key, label: d.label, godLabel: twinSpiritMeta(d.key).godLabel,
          selected: d.key === (p.demon || "katart")
        })),
        symOptions: [0, 1, 2, 3, 4, 5].map(n => ({ n, selected: n === sym })),
        symPips: [1, 2, 3, 4, 5].map(n => ({ on: n <= sym, over: n > symLimit })),
        socialBonus: sym * 10,
        hostWBonus: sym * 5,
        controlHours: Math.max(1, 10 - wbDemon),
        naturalArmour: corB,
        regen: Math.ceil(corB / 2),
        demonWShield: `1-${p.demonWounds?.max ?? 0}`,
        giftGroups: _groupGifts(activeGiftSet),
        talents: POSSESSION_TALENTS.filter(t => t.god === "Неделимый" || t.god === meta.godLabel),
        greaterPossessed: !!p.greaterPossessed,
        manifested: !!p.manifested,
        applied: (system.possessionActive?.applied) || [],
        activeGiftCount: activeGiftNames.length,
        giftLimit: prof.gifts,
        giftsOver: activeGiftNames.length > prof.gifts,
        runeSeed: (p.demon || "katart").length * 7 % 12
      };
    }
  }
}
