// module/sheets/character/creation/apply.mjs
// Мастер создания персонажа: итоговое применение выбора (Раса → Субраса → Мировоззрение → Архетип).

import { resolveCultureFx } from "../../../constants/legions.mjs";
import { aptitudeKey } from "../../../constants/characteristics.mjs";
import { getAstartesHouseruleMods } from "../../../helpers/houserules.mjs";
import { CREATION_ROLL_CHARS } from "../shared.mjs";
import { imperialFaithByKey, TRUE_FAITH_BOOK_NOTES } from "../../../constants/imperial-faith.mjs";
import { navigatorHouseByKey } from "../../../constants/navigator-houses.mjs";
import { sanitizeSpliceState, spliceResolvedTraits } from "../../../constants/splice-adaptations.mjs";
import { isAeldariBranch, effectiveAeldariBranch, computeAeldariOriginBundle } from "../../../constants/aeldari-chargen.mjs";
import { resolveHomeworldEffects } from "../../../constants/homeworlds.mjs";
import { grantPathGifts } from "../../../constants/aeldari-path-engine.mjs";
import { packDocs } from "../../../helpers/pack-cache.mjs";
import { filterRemovedTraits } from "./race-legion.mjs";
import {
  applyCharShifts, charShiftBudget, parseFateRollTable, evaluateFateRoll, HALF_ELDAR_UNNATURAL_META
} from "../../../apps/chargen/constants.mjs";

function getFlagSafe(doc, scope, key) {
  if (typeof doc?.getFlag === "function") return doc.getFlag(scope, key);
  return doc?.flags?.[scope]?.[key];
}

export class ApplyCreationMixin {
  /**
   * Мастер создания персонажа: Раса → Субраса → Мировоззрение → Архетип.
   * Применяет всё разом (характеристики только в пустые поля, Черты/импланты —
   * недостающие). Безопасно при повторном запуске.
   */
  async _applyCreation({
    raceKey, subraceKey, alignment, archKey, ynnariPast, harlequinPast,
    startingXp = null, charMode = "roll",
    charRolls = null, charShifts = null, aptitudes = null, aspirations = null, divination = null, homeworld = null,
    faith = null, geneSeed = null, paths = null, activePathKey = undefined,
    gearPicks = null, gearLibraryPicks = null, skillPicks = null, talentPicks = null,
    freeTalentPicks = null, psychicPicks = null, techPicks = null,
    navigatorHouse = null, spliceAdaptations = null,
    infValue = null, gearPointPicks = null, loyal = null, aeldariOrigin = null,
    fateRollValue = null, halfEldarChoices = null
  }) {
    const { race, arch, sub, past, pastKey } =
      this._resolveCreation({ raceKey, subraceKey, archKey, ynnariPast, harlequinPast });
    const isAelBranch = isAeldariBranch(raceKey);
    const aelEffBranch = isAelBranch
      ? effectiveAeldariBranch(raceKey, raceKey === "ynnari" ? ynnariPast : harlequinPast)
      : "";
    const aelBundle = isAelBranch
      ? computeAeldariOriginBundle({
          raceKey,
          ynnariPast: raceKey === "ynnari" ? (ynnariPast || "") : "",
          harlequinPast: raceKey === "harlequin" ? (harlequinPast || "") : "",
          ...(aeldariOrigin || {}),
          world: aeldariOrigin?.world || aeldariOrigin?.aelWorld || "",
          band: aeldariOrigin?.band || aeldariOrigin?.aelBand || "",
          aelBandNoStats: Boolean(aeldariOrigin?.bandNoStats ?? aeldariOrigin?.aelBandNoStats)
        }, { arch, sub })
      : null;
    const psyAwakeningOn = Boolean(aeldariOrigin?.psyAwakening && ["azuriane", "exodite"].includes(aelEffBranch));
    const ynnariRevenantOn = Boolean(aeldariOrigin?.ynnariRevenant && raceKey === "ynnari");
    const aelPrBonus = Number(aelBundle?.prBonus) || 0;
    const drukhariDropImm = Boolean(aeldariOrigin?.drukhariDropImmortality && raceKey === "drukhari" && !subraceKey);
    const aspirList = Array.isArray(aspirations) ? aspirations : (Array.isArray(aspirations?.list) ? aspirations.list : null);
    const aspFx = (!Array.isArray(aspirations) && aspirations?.autoApply !== false) ? (aspirations?.fx || null) : null;
    const divFx = divination?.autoApply !== false ? (divination?.fx || null) : null;
    const hwResolved = homeworld?.key ? (homeworld.fx?.entry ? homeworld.fx : resolveHomeworldEffects(homeworld)) : null;
    const hwFx = (homeworld?.key && homeworld?.autoApply !== false) ? hwResolved : null;
    const house = subraceKey === "navigator"
      ? navigatorHouseByKey(typeof navigatorHouse === "string" ? navigatorHouse : navigatorHouse?.key)
      : null;
    const houseMutationKey = typeof navigatorHouse === "object" ? navigatorHouse?.mutationKey || "" : "";
    const chars = this.actor.system.characteristics;

    const updates = {
      "system.race":      raceKey,
      "system.subrace":   subraceKey || "",
      "system.alignment": alignment || "loyalist",
      "system.archetype": arch?.name || "",
      "system.navigatorHouse": house?.name || "",
      "system.ynnariPast":    raceKey === "ynnari"    ? (ynnariPast || "")    : "",
      "system.harlequinPast": raceKey === "harlequin" ? (harlequinPast || "") : ""
    };
    // Происхождение Аэльдари: сохраняем Мир-Корабль, Банду, Коммораг, Маску/Роль, Девичий Мир.
    if (isAelBranch && aeldariOrigin) {
      updates["system.world"]             = aeldariOrigin.world || aeldariOrigin.aelWorld || "";
      updates["system.band"]              = aeldariOrigin.band || aeldariOrigin.aelBand || "";
      updates["system.drukhariFaction"]   = aeldariOrigin.drukhariFaction || "";
      updates["system.drukhariDistrict"]  = aeldariOrigin.drukhariDistrict || "";
      updates["system.harlequinMasque"]   = aeldariOrigin.harlequinMasque || "";
      updates["system.harlequinRoleMask"] = aeldariOrigin.harlequinRoleMask || "";
      updates["system.exoditeWorld"]      = aeldariOrigin.exoditeWorld || "";
      updates["system.exoditeWorldName"]  = aeldariOrigin.exoditeWorldName || "";
    }
    const tradition = imperialFaithByKey(faith?.key);
    if (tradition) {
      updates["system.imperialFaith.traditionKey"] = tradition.key;
      updates["system.imperialFaith.tradition"] = tradition.name;
      updates["system.imperialFaith.patronSaint"] = tradition.patron ? (faith.patronSaint || "") : "";
    }
    // Астартес: сохраняем легион (геносемя) и отдельно культуру (стр. 489-506).
    if (geneSeed) {
      updates["system.geneSeed.legion"]         = geneSeed.legion || "";
      updates["system.geneSeed.chapter"]        = geneSeed.chapter || "";
      updates["system.geneSeed.cultureLegion"]  = geneSeed.cultureLegion || "";
      updates["system.geneSeed.cultureChapter"] = geneSeed.cultureChapter || "";
    }
    if (arch?.isPsyker)     updates["system.isPsyker"]     = true;
    if (arch?.isTechpriest) updates["system.isTechpriest"] = true;
    if (arch?.psykerClass)  updates["system.psyker.class"] = arch.psykerClass;
    // Стартовый опыт и вычет цены субрасы (Эльданар 2500, Истиннорождённый 1500, Мандрагора/Развалина 2000 и др.).
    if (startingXp != null && Number(startingXp) > (Number(this.actor.system.experience?.total) || 0)) {
      updates["system.experience.total"] = Math.max(0, Number(startingXp) || 0);
    }
    const prevSubXp = Number(getFlagSafe(this.actor, "warhammer-dbc", "subraceXpCost")) || 0;
    const nextSubXp = Math.max(0, Number(sub?.cost) || 0);
    if (nextSubXp !== prevSubXp) {
      const curOther = Number(this.actor._source?.system?.experience?.spentOther ?? this.actor.system.experience?.spentOther) || 0;
      updates["system.experience.spentOther"] = Math.max(0, curOther - prevSubXp + nextSubXp);
      updates["flags.warhammer-dbc.subraceXpCost"] = nextSubXp;
      updates["flags.warhammer-dbc.subraceXpLabel"] = nextSubXp > 0 ? (sub?.label || subraceKey || "") : "";
    }
    // Серый Человек (br[2760-2761]): Связанный псайкер (PR 1) с 4 врождёнными психосилами.
    if (subraceKey === "grayman" || sub?.isPsyker) {
      const minPr = Number(sub?.psyRating) || 1;
      updates["system.isPsyker"] = true;
      updates["system.psyker.class"] = sub?.psyClass || "bound";
      updates["system.psyker.baseRating"] = Math.max(Number(this.actor.system.psyker?.baseRating) || 0, minPr);
      updates["system.psyker.rating"] = Math.max(Number(this.actor.system.psyker?.rating) || 0, minPr);
    }
    // Полуэльдар (не Серый Человек, br[2731-2743]): опциональный трейт Psyker (Связанный / Несвязанный).
    const hePsyClass = halfEldarChoices?.psykerClass ?? halfEldarChoices?.psyker;
    if (raceKey === "halfEldar" && subraceKey !== "grayman"
        && (hePsyClass === "bound" || hePsyClass === "unbound")) {
      updates["system.isPsyker"] = true;
      updates["system.psyker.class"] = hePsyClass;
    }
    // Азуриане / Экзодиты — псайкеры (трейт Psyker, «Древнее Мастерство»); также Ревенант Иннари и Пси-Пробуждение.
    if (["azuriane", "exodite"].includes(raceKey) || ["azuriane", "exodite"].includes(pastKey)
        || ynnariRevenantOn || psyAwakeningOn || aelPrBonus > 0) {
      updates["system.isPsyker"] = true;
    }
    // Стартовая Порча расы + субрасы + архетипа + происхождений Аэльдари + Стремлений/Предсказания.
    // Will of Cegorach: Арлекин всегда с 0 Порчи; Эльданар не получает доп. Порчу от происхождений/Путей.
    const extraCorMod = (Number(aspFx?.cor) || 0) + (Number(divFx?.cor) || 0);
    if (raceKey === "harlequin") {
      updates["system.corruption.value"] = 0;
    } else if (!(this.actor.system.corruption?.value > 0)) {
      const isEldanar = subraceKey === "eldanar";
      let corSum = 0;
      if (!isEldanar) {
        for (const src of [race?.startCor, sub?.startCor, arch?.startCor]) {
          if (!src) continue;
          corSum += (typeof src === "number") ? src : (await this._rollWoundsFormula(String(src)));
        }
        for (const expr of (aelBundle?.corExprs || [])) {
          if (!expr) continue;
          const s = String(expr).trim();
          const num = Number(s);
          if (Number.isFinite(num)) corSum += num;
          else if (s.startsWith("-")) corSum -= (await this._rollWoundsFormula(s.slice(1)));
          else corSum += (await this._rollWoundsFormula(s));
        }
        let hwCorMod = Number(hwFx?.cor) || 0;
        if (hwCorMod === 0 && hwFx?.corRoll) {
          hwCorMod = await this._rollWoundsFormula(hwFx.corRoll);
        }
        corSum += extraCorMod + hwCorMod;
      }
      if (corSum > 0) updates["system.corruption.value"] = corSum;
    }
    // Безумие Аэльдари: Druchiiten (Друкхари) → нет Безумия (0); Crystal Mind (Азуриане/Экзодиты) → ½ стартового Безумия.
    if (raceKey === "drukhari") {
      updates["system.insanity.value"] = 0;
    } else if ((["azuriane", "exodite"].includes(raceKey) || ["azuriane", "exodite"].includes(pastKey))
        && !getFlagSafe(this.actor, "warhammer-dbc", "crystalMindHalved")) {
      const curIns = (Number(this.actor.system.insanity?.value) || 0) + (Number(divFx?.insanity) || 0);
      if (curIns > 0) {
        updates["system.insanity.value"] = Math.floor(curIns / 2);
        updates["flags.warhammer-dbc.crystalMindHalved"] = true;
      }
    }
    if (raceKey !== "custodes" && aspirList?.length) {
      updates["system.aspirations"] = aspirList;
    }
    if (divination?.id) {
      updates["system.bio.divination"] = divination.text || "";
      updates["system.bio.divinationId"] = divination.id;
      updates["system.bio.divinationRoll"] = Number(divination.roll) || 0;
    }
    if (homeworld?.key) {
      updates["system.bio.homeworld"] = homeworld.name || hwResolved?.entry?.name || "";
      updates["system.bio.homeworldId"] = homeworld.key || "";
      updates["system.bio.homeworldText"] = homeworld.text || hwResolved?.summaryText || "";
      updates["system.bio.homeworldFriendlyLores"] = Array.isArray(hwFx?.friendlyLores) ? [...hwFx.friendlyLores] : [];
      updates["system.bio.homeworldPsyniscienceLock"] = Boolean(hwFx?.psyniscienceLock);
    }
    // Стартовые Пути (мастер создания) — уважаем выбор активного Пути или «Все Пути закрыты».
    const existingPaths = Array.isArray(this.actor.system.paths)
      ? this.actor.system.paths
      : Object.values(this.actor.system.paths || {});
    let appliedPaths = [];
    if (paths?.length && !existingPaths.some(r => r?.key)) {
      const hasExplicitActive = activePathKey !== undefined || paths.some(p => typeof p?.active === "boolean");
      appliedPaths = paths.map((p, i) => ({
        key: p.key,
        grade: p.grade || "novice",
        active: hasExplicitActive
          ? (activePathKey !== undefined ? Boolean(activePathKey && activePathKey === p.key) : Boolean(p.active))
          : (i === paths.length - 1),
        picks: { f: [], x: [] }
      }));
      updates["system.paths"] = appliedPaths;
    } else if (paths?.length) {
      appliedPaths = paths.map(p => ({ key: p.key, grade: p.grade || "novice" }));
    }

    // Характеристики (только в пустые поля): база = раса (+ Прошлое) + бонус
    // архетипа + бонус субрасы, ПЛЮС бросок 2d10 / очки Сборки в каждую из 9 основных х-к
    // и Смещения Характеристик (±5, никогда не Inf/Cor).
    const sum = this._creationCharSum({ race, past, arch, sub });
    const shiftMods = applyCharShifts(charShifts || [], charShiftBudget(race, sub, past));
    for (const [k, v] of Object.entries(sum)) {
      if ((chars[k]?.base || 0) === 0) {
        const roll = (charRolls && CREATION_ROLL_CHARS.includes(k)) ? (charRolls[k] || 0) : 0;
        const shift = CREATION_ROLL_CHARS.includes(k) ? (shiftMods[k] || 0) : 0;
        updates[`system.characteristics.${k}.base`] = Math.max(1, v + roll + shift);
      }
    }

    // Стартовые Очки Судьбы рас с таблицей fateRoll (напр. Сслит: "1d10: 1-5 → 1, 6-10 → 2").
    let rolledRaceFate = null;
    if (race?.fateRoll && raceKey !== "drukhari") {
      if (fateRollValue != null && Number.isFinite(Number(fateRollValue))) {
        rolledRaceFate = Math.max(0, Number(fateRollValue));
      } else {
        const ft = parseFateRollTable(race.fateRoll);
        if (ft) {
          const die = await this._rollWoundsFormula(ft.formula);
          rolledRaceFate = evaluateFateRoll(race.fateRoll, die);
        }
      }
      const rawFateMax = Number(this.actor._source?.system?.fate?.max ?? this.actor.system.fate?.max) || 0;
      if (rolledRaceFate != null && rawFateMax === 0) {
        updates["system.fate.base"] = rolledRaceFate;
        updates["system.fate.max"] = rolledRaceFate;
        updates["system.fate.value"] = rolledRaceFate;
        updates["flags.warhammer-dbc.fateRollValue"] = rolledRaceFate;
      }
    }

    // Раны (только если ещё не заданы в _source — чтобы динамический хоумрул Астартес +5 Ран не блокировал инициализацию)
    // + Раны от расы (корбук: Огрин +15, Ратлинг −4; Сслит +15), Прошлого, Стремлений и Предсказания.
    const w0 = await this._rollWoundsFormula(arch?.wounds);
    const subWBonus = (sub?.traits || []).reduce((s, t) => s + (Number(t.effects?.woundsBonus) || 0), 0);
    const hrAstartes = getAstartesHouseruleMods({ type: this.actor.type || "character", system: { race: raceKey } });
    const extraWoundsMod = (Number(aspFx?.wounds) || 0) + (Number(divFx?.wounds) || 0) + (Number(hwFx?.wounds) || 0) + (Number(aelBundle?.woundsMod) || 0);
    const rawWoundsMax = Number(this.actor._source?.system?.wounds?.max ?? this.actor.system.wounds?.max) || 0;
    const w  = w0 ? Math.max(1, w0 + (Number(race?.woundsMod) || 0) + (Number(past?.woundsMod) || 0) + extraWoundsMod) : 0;
    if (w && rawWoundsMax === 0) {
      updates["system.wounds.max"]   = w;
      updates["system.wounds.value"] = w + subWBonus + (hrAstartes.wounds || 0);
    }

    // Влияние (Inf) по броску архетипа — только в пустое поле
    // Книга Трона, гл. II: Мировоззрение и Происхождение лоялиста (модификаторы — к базе пустых х-к).
    if (loyal) {
      updates["system.loyalMindset"] = loyal.mindset || "";
      updates["system.loyalOrigin"] = loyal.origin || "";
      for (const [k, v] of Object.entries(loyal.mods || {})) {
        const path = `system.characteristics.${k}.base`;
        if (updates[path] != null) updates[path] += v;
      }
    }
    // Модификаторы характеристик Аэльдари (происхождения, выборы архетипа и субрасы — только к базе пустых х-к).
    if (aelBundle) {
      for (const src of [aelBundle.resolvedMods, aelBundle.resolvedArchMods, aelBundle.resolvedSubMods]) {
        for (const [k, v] of Object.entries(src || {})) {
          if (k === "inf" || !v) continue;
          const path = `system.characteristics.${k}.base`;
          if (updates[path] != null) updates[path] = Math.max(1, updates[path] + Number(v));
        }
      }
    }
    // Модификаторы характеристик от Стремлений, Предсказания и Родного мира (только к базе пустых х-к).
    for (const src of [aspFx?.chars, divFx?.chars, hwFx?.chars]) {
      for (const [k, v] of Object.entries(src || {})) {
        const path = `system.characteristics.${k}.base`;
        if (updates[path] != null && v) updates[path] = Math.max(1, updates[path] + Number(v));
      }
    }
    // Мастер уже посчитал Inf (база расы + 1d5 или бросок архетипа, корбук стр. 4) — от него
    // зависят Очки Снаряжения, поэтому берём его значение, а не бросаем заново.
    // Книга Трона Revised (стр. 9): стартовое Влияние лоялиста не выше 60 (65 при старте от 20 000+ xp).
    // К Аэльдари и Сслитам имперский кап лоялистов НЕ применяется!
    const effTotalXp = Math.max(Number(startingXp) || 0, Number(this.actor.system.experience?.total) || 0);
    const loyalInfCap = (alignment === "loyalist" && !isAelBranch && raceKey !== "sslyth")
      ? (effTotalXp >= 20000 ? 65 : 60)
      : Infinity;
    if (infValue != null && (chars.inf?.base || 0) === 0) updates["system.characteristics.inf.base"] = Math.min(loyalInfCap, Number(infValue) || 0);
    else if (arch?.infRoll && (chars.inf?.base || 0) === 0) {
      const infv = await this._rollWoundsFormula(arch.infRoll);
      if (infv) {
        const dropImmBonus = drukhariDropImm ? (await this._rollWoundsFormula("3d5")) : 0;
        const infTotal = infv + (Number(sub?.charMods?.inf) || 0) + (Number(aelBundle?.infBonus) || 0) + (Number(hwFx?.infBonus) || 0) + dropImmBonus;
        updates["system.characteristics.inf.base"] = Math.min(loyalInfCap, infTotal);
      }
    } else if (hwFx?.infBonus && updates["system.characteristics.inf.base"] != null) {
      updates["system.characteristics.inf.base"] = Math.min(loyalInfCap, updates["system.characteristics.inf.base"] + Number(hwFx.infBonus));
    }

    // Склонности персонажа (8 выбранных; «Общее» всегда присутствует автоматически).
    if (Array.isArray(aptitudes) && aptitudes.length) {
      const cleanApts = [...new Set(aptitudes.map(x => aptitudeKey(x)).filter(k => k && k !== "general"))].slice(0, 8);
      if (cleanApts.length) updates["system.aptitudes"] = cleanApts;
    }

    await this.actor.update(updates);

    // Черты: расовые (+ Прошлого для Иннари) + субрасовые + архетипный
    let traits = 0;
    let raceTraits = race?.traits;
    if (raceKey === "splice" && spliceAdaptations) {
      const cleanSp = sanitizeSpliceState(spliceAdaptations.base, spliceAdaptations.extras, spliceAdaptations.unnatural);
      raceTraits = spliceResolvedTraits(race?.traits || [], cleanSp);
      const src = race?.label || raceKey;
      const staleIds = this.actor.items
        .filter(i => i.type === "trait" && i.system?.source === src && (
          /^Fast Learner\b/i.test(i.name) ||
          /^Unstable Genome\b/i.test(i.name) ||
          (cleanSp.unnatural && /^Unnatural S или T/i.test(i.name))
        ))
        .map(i => i.id);
      if (staleIds.length) await this.actor.deleteEmbeddedDocuments("Item", staleIds);
    }
    if (drukhariDropImm && Array.isArray(raceTraits)) {
      raceTraits = raceTraits.filter(t => !/The Price of Immortality|Цена Бессмертия/i.test(String(t?.name || "")));
      const staleImm = this.actor.items
        .filter(i => i.type === "trait" && /The Price of Immortality|Цена Бессмертия/i.test(String(i.name || "")))
        .map(i => i.id);
      if (staleImm.length) await this.actor.deleteEmbeddedDocuments("Item", staleImm);
    }
    // Фильтруем расовые черты, удаляемые субрасой (Серый Человек, Тзаангор), ДО создания предметов.
    raceTraits = filterRemovedTraits(raceTraits || [], sub);
    traits += await this._createTraitsFromList(raceTraits, race?.label || raceKey);
    let pastTraits = Array.isArray(past?.traits) ? past.traits : null;
    // Канон (Ответвления, стр. 80, 82, 2612): переход Друкхари в Иннари или Арлекины снимает Жажду Душ и Безбожие.
    if (pastTraits && (raceKey === "ynnari" || raceKey === "harlequin") && pastKey === "drukhari") {
      pastTraits = pastTraits.filter(t => !/Through the Pain|Через Боль|Godless|Безбожник/i.test(String(t?.name || "")));
    }
    if (pastTraits) traits += await this._createTraitsFromList(pastTraits, past.label || pastKey);
    if (sub?.traits) traits += await this._createTraitsFromList(sub.traits, sub.label || subraceKey);
    if (raceKey === "harlequin") {
      const myriad = this.actor.items.filter(i => i.type === "trait" && /Myriad Masks|Мириада Масок/i.test(String(i.name || "")));
      if (myriad.length > 1) {
        const dupIds = myriad.slice(1).map(i => i.id);
        await this.actor.deleteEmbeddedDocuments("Item", dupIds);
        traits = Math.max(0, traits - dupIds.length);
      }
    }
    // Черты происхождений Аэльдари (Мир-Корабль, Банда, Коммораг, Маска, Роль Труппы).
    if (aelBundle?.originTraits?.length) {
      if (aelBundle.roleMaskObj) {
        const wantRoleName = `Роль Труппы: ${aelBundle.roleMaskObj.name} (${aelBundle.roleMaskObj.rune})`;
        const staleRoleIds = this.actor.items
          .filter(i => i.type === "trait" && /^Роль Труппы:/i.test(String(i.name || "")) && i.name !== wantRoleName)
          .map(i => i.id);
        if (staleRoleIds.length) await this.actor.deleteEmbeddedDocuments("Item", staleRoleIds);
      }
      const existingNames = new Set(this.actor.items.filter(i => i.type === "trait").map(i => i.name));
      const toCreate = [];
      for (const tr of aelBundle.originTraits) {
        if (!tr?.name) continue;
        const isRoleMask = tr.source === "Мириада Масок" && aelBundle.roleMaskObj;
        const traitName = isRoleMask
          ? `Роль Труппы: ${aelBundle.roleMaskObj.name} (${aelBundle.roleMaskObj.rune})`
          : tr.name;
        if (existingNames.has(traitName)) continue;
        existingNames.add(traitName);
        const roleFx = (isRoleMask && aelBundle.roleMaskObj.id === "light") ? { initMod: 1, speedMod: 1 } : {};
        toCreate.push({
          name: traitName,
          type: "trait",
          img: "icons/svg/upgrade.svg",
          system: {
            benefit: tr.benefit || tr.summary || "",
            source: tr.source || "Происхождение Аэльдари",
            hasRating: false,
            rating: 0,
            effects: { charBonusStat: "", charBonusValue: 0, armourAll: 0, fearRating: 0, sizeMod: 0, ...roleFx }
          }
        });
      }
      if (toCreate.length) {
        await this.actor.createEmbeddedDocuments("Item", toCreate);
        traits += toCreate.length;
      }
    }
    // Иннари: Пробуждение Ревенанта (Дисциплина Ревенанта, мин. PR 1).
    if (ynnariRevenantOn) {
      const revTraits = [{
        name: "Пробуждение Ревенанта (Дисциплина Ревенанта)",
        benefit: "Поток душ Иннеада пробуждает психический дар Иннари: открывает Дисциплину Ревенанта и поднимает базовый Пси-Рейтинг минимум до 1.",
        hasRating: true, rating: 1, effects: {}
      }];
      if (!this.actor.items.some(i => i.type === "trait" && /^(Psyker|Psy Rating)\b/i.test(String(i.name || "")))) {
        revTraits.push({
          name: "Psy Rating (1) / Пси-Рейтинг (1)",
          benefit: "Базовый Пси-Рейтинг 1 (Пробуждение Ревенанта, Иннари).",
          hasRating: true, rating: 1, effects: {}
        });
      }
      traits += await this._createTraitsFromList(revTraits, "Иннари: Пробуждение Ревенанта");
    }
    // Азуриане / Экзодиты: Пси-Пробуждение M41–M42 (+2 бPR сверх лимита и +550 XP на психосилы).
    if (psyAwakeningOn) {
      traits += await this._createTraitsFromList([{
        name: "Пси-Пробуждение M41–M42 (+2 бPR)",
        benefit: "Эпоха Великого Разлома (M41–M42): +2 к базовому Пси-Рейтингу (бPR) сверх обычного лимита и +550 XP на психосилы при создании.",
        hasRating: true, rating: 2, effects: {}
      }], "Пси-Пробуждение M41–M42");
    }
    // Субраса может удалять часть расовых Черт (напр. Серый Человек теряет Cresldarten/Ishnivelehar/Speak Not Unto The Alien;
    // Тзаангор теряет Natural Weapons, Aversion to Order, Stepchildren of the Gods).
    if (Array.isArray(sub?.removesTraits) && sub.removesTraits.length) {
      const rmIds = this.actor.items
        .filter(i => i.type === "trait" && sub.removesTraits.some(rm => String(i.name || "").toLowerCase().startsWith(String(rm).toLowerCase())))
        .map(i => i.id);
      if (rmIds.length) {
        await this.actor.deleteEmbeddedDocuments("Item", rmIds);
        traits = Math.max(0, traits - rmIds.length);
      }
    }
    // Полуэльдар (не Серый Человек, br[2731-2743]): Unnatural (+2 × 2 или +4 × 1) и опциональный Psyker.
    if (raceKey === "halfEldar" && subraceKey !== "grayman" && halfEldarChoices) {
      const staleHe = this.actor.items
        .filter(i => i.type === "trait" && (i.system?.source === "Полуэльдар: Cresldarten" || i.system?.source === "Полуэльдар: Ishnivelehar"))
        .map(i => i.id);
      if (staleHe.length) await this.actor.deleteEmbeddedDocuments("Item", staleHe);
      const rawHeMode = halfEldarChoices.unnaturalMode ?? halfEldarChoices.mode;
      const mode = rawHeMode === "one4" ? "one4" : "two2";
      const val = mode === "one4" ? 4 : 2;
      const rawHeStats = halfEldarChoices.unnaturalStats ?? halfEldarChoices.stats ?? [];
      const stats = [...new Set(rawHeStats.filter(k => CREATION_ROLL_CHARS.includes(k)))]
        .slice(0, mode === "one4" ? 1 : 2);
      const heTraits = stats.map(st => {
        const meta = HALF_ELDAR_UNNATURAL_META[st] || { en: `Unnatural ${st.toUpperCase()}`, ru: `Сверхъест. ${st.toUpperCase()}` };
        return {
          name: `${meta.en} (${val}) / ${meta.ru} (${val})`,
          benefit: `+${val} к Бонусу характеристики (Cresldarten, Полуэльдар).`,
          rating: val, hasRating: true,
          effects: { charBonusStat: st, charBonusValue: val }
        };
      });
      if (heTraits.length) traits += await this._createTraitsFromList(heTraits, "Полуэльдар: Cresldarten");
      if (hePsyClass === "bound" || hePsyClass === "unbound") {
        const clsLabel = hePsyClass === "bound" ? "Связанный" : "Несвязанный";
        traits += await this._createTraitsFromList([{
          name: "Psyker / Псайкер",
          benefit: `Полуэльдар (Ishnivelehar): ${clsLabel} псайкер.`,
          rating: 0, hasRating: true, effects: {}
        }], "Полуэльдар: Ishnivelehar");
      }
    }
    const archTraits = [...(arch?.trait ? [arch.trait] : []), ...(arch?.extraTraits || [])];
    if (archTraits.length) traits += await this._createTraitsFromList(archTraits, `Архетип: ${arch.name}`);
    // Liber Noctis: общие черты смертных слуг Легиона и Происхождение Повелителя Ночи.
    if (arch?.extraTraits?.length) traits += await this._createTraitsFromList(arch.extraTraits, `Архетип: ${arch.name}`);

    // Liber Noctis (гл. III): Происхождение сына Нострамо, Путь во тьму и Наследие Повелителя Ночи.
    const nlCloaked = geneSeed && geneSeed.cultureLegion === "VIII" && geneSeed.legion !== "VIII";
    const isNightLord = Boolean(geneSeed && ((geneSeed.cultureLegion || geneSeed.legion) === "VIII" || geneSeed.legion === "VIII"));
    let nlx = { skills: [], talents: [] };
    if (geneSeed?.nlOrigin || nlCloaked || isNightLord) {
      const NLC = await import("../../../nightlords/chargen.mjs");
      const nlo = geneSeed?.nlOrigin ? NLC.nlOrigin(geneSeed.nlOrigin) : null;
      if (geneSeed?.nlOrigin || nlCloaked) {
        const add = [];
        if (nlo && !this.actor.items.some(i => i.getFlag("warhammer-dbc", "nlOrigin"))) add.push(NLC.originTraitData(nlo));
        if (nlCloaked && !this.actor.items.some(i => i.getFlag("warhammer-dbc", "nlCloaked"))) add.push(NLC.cloakedTraitData());
        if (add.length) { await this.actor.createEmbeddedDocuments("Item", add); traits += add.length; }
        if (nlo) await this.actor.setFlag("warhammer-dbc", "nl", { ...(this.actor.getFlag("warhammer-dbc", "nl") || {}), origin: nlo.key });
      }
      if (isNightLord) {
        nlx = NLC.nlCreationExtras({
          blood: geneSeed.legion === "VIII",
          culture: (geneSeed.cultureLegion || geneSeed.legion) === "VIII",
          origin: nlo
        });
      }
    }

    if (tradition) traits += await this._createTraitsFromList([{ name: `Традиция Веры: ${tradition.name}`, benefit: tradition.text }], "Имперская Вера");
    if (divFx?.traitNote && divination?.name) {
      traits += await this._createTraitsFromList(
        [{ name: `Предсказание: ${divination.name}`, benefit: divFx.traitNote }],
        "Предсказание (Адептус Тяпляпус)"
      );
    }
    if (hwFx?.traits?.length) {
      traits += await this._createTraitsFromList(
        hwFx.traits,
        `Родной мир: ${homeworld.name || hwFx.entry?.name || homeworld.key}`
      );
    }
    // Сестра Битвы и Проповедник начинают с Истинной Веры (Книга Трона, гл. VI).
    if (["Сестра Битвы", "Проповедник"].includes(arch?.name)) {
      const { TOAD_TRUE_FAITH } = await import("../../../constants/toad-extra.mjs");
      traits += await this._createTraitsFromList([{ name: TOAD_TRUE_FAITH.name, benefit: `${TOAD_TRUE_FAITH.desc}\n\n${TRUE_FAITH_BOOK_NOTES}` }], `Архетип: ${arch.name}`);
    }

    // Импланты Механикум / Боевые Латы Скитарии
    let implants = 0;
    if (arch?.grantsImplants) implants = await this._grantMechanicusImplants();
    else if (arch?.grantsWarPlate) implants = await this._grantSkitariiWarPlate();

    // Стартовые таланты: раса + Прошлое + субраса + архетип (выборы — через диалог)
    // Культура легиона выдаёт свои Таланты (стр. 489-506). Культура может быть
    // от ДРУГОГО легиона, чем геносемя, — берём именно её.
    const cultFx = geneSeed
      ? resolveCultureFx(geneSeed.cultureLegion || geneSeed.legion,
                         geneSeed.cultureChapter || geneSeed.chapter)
      : null;
    const talRaw = [].concat(
      race?.talents || [],
      past?.talents || [],
      sub?.talents  || [],
      arch?.talents ? [arch.talents] : [],
      cultFx?.grantTalents || [],
      house?.talents || [],
      nlx.talents
    );
    const removedTalents = [
      ...(Array.isArray(sub?.removesTalents) ? sub.removesTalents : []),
      ...(archKey === "aelAeldarii" ? ["Jaded"] : [])
    ].map(x => String(x || "").trim().toLowerCase()).filter(Boolean);
    const isRemovedTalent = (entry) => {
      if (!removedTalents.length) return false;
      const cleaned = String(entry || "").replace(/[.;]+$/g, "").trim();
      const base = cleaned.split("/")[0].replace(/\s*\([^)]*\)\s*$/, "").trim().toLowerCase();
      return removedTalents.includes(base) || removedTalents.includes(cleaned.toLowerCase());
    };
    const talFiltered = removedTalents.length
      ? talRaw.flatMap(r => this._splitTopLevel(String(r))).filter(e => !isRemovedTalent(e))
      : talRaw;
    const picksFiltered = (Array.isArray(talentPicks) && removedTalents.length)
      ? talentPicks.filter(e => !isRemovedTalent(e))
      : talentPicks;
    const srcLabel = `${race?.label || raceKey}${arch ? ` / ${arch.name}` : ""}`;
    let talents = await this._applyStartingTalents(talFiltered, srcLabel, picksFiltered);
    // Свободный пул талантов архетипа (Аэльдарии, Неприкаянный, Изгнанник Экзодитов).
    const rawFreeList = Array.isArray(freeTalentPicks)
      ? freeTalentPicks
      : (freeTalentPicks && typeof freeTalentPicks === "object"
        ? [...(freeTalentPicks.t1 || []), ...(freeTalentPicks.t2 || []), ...(freeTalentPicks.t3 || [])]
        : []);
    if (rawFreeList.length) {
      const cleanFree = [...new Set(rawFreeList
        .map(n => String(n || "").split("/")[0].trim())
        .filter(n => n && !isRemovedTalent(n)))];
      if (cleanFree.length) {
        talents += await this._createTalentsFromList(cleanFree, `${srcLabel} (свободный выбор)`);
      }
    }
    if (divFx?.talents?.length) {
      talents += await this._applyStartingTalents(divFx.talents, `Предсказание: ${divination?.name || divination?.id || ""}`);
    }
    if (hwFx?.talents?.length) {
      talents += await this._createTalentsFromList(
        hwFx.talents,
        `Родной мир: ${homeworld.name || hwFx.entry?.name || homeworld.key}`
      );
    }
    const psyText = [...talRaw, race?.talentsNote, past?.talentsNote, sub?.talentsNote, arch?.talentsNote].filter(Boolean).join(" ");
    const psyMatch = psyText.match(/(\d[\d\s]*)\s*(?:xp|хр|опыта)\s+на\s+психосил/i) || (/психосил/i.test(psyText) ? psyText.match(/(\d[\d\s]*)\s*(?:xp|хр|опыта)/i) : null);
    const psyBudget = (psyMatch ? Number(psyMatch[1].replace(/\s/g, "")) || 0 : 0) + (psyAwakeningOn ? 550 : 0);
    let psychicPowers = await this._grantCreationPsychicPowers(psychicPicks, srcLabel, psyBudget);
    // Серый Человек (br[2760-2761]): 4 врождённые психосилы (Blur, Compel, Deja Vu, Invisibility) с +1 бPR.
    if (Array.isArray(sub?.innatePowers) && sub.innatePowers.length) {
      let psyLib = [];
      try {
        const pPack = globalThis.game?.packs?.get?.("warhammer-dbc.psychic-powers");
        if (pPack) psyLib = await packDocs(pPack.collection);
      } catch { /* fallback below */ }
      if (!psyLib.length) {
        const { PSYCHIC_POWERS_LIBRARY } = await import("../../../constants/psychic-powers-library.mjs");
        psyLib = PSYCHIC_POWERS_LIBRARY || [];
      }
      const existingPsy = new Set(this.actor.items.filter(i => i.type === "psychicPower").map(i => String(i.name || "").split("/")[0].trim().toLowerCase()));
      const bprBonus = Number(sub.innatePowersBprBonus) || 1;
      const innateNote = `+${bprBonus} бPR для врождённых психосил (${sub.label || subraceKey})`;
      const innateToCreate = [];
      for (const want of sub.innatePowers) {
        const wantLow = String(want || "").trim().toLowerCase();
        if (!wantLow || existingPsy.has(wantLow)) continue;
        const hit = psyLib.find(d => String(d.name || "").split("/")[0].trim().toLowerCase() === wantLow)
          || psyLib.find(d => String(d.name || "").toLowerCase().startsWith(wantLow));
        if (!hit) continue;
        const itemData = typeof hit.toObject === "function" ? hit.toObject() : JSON.parse(JSON.stringify(hit));
        delete itemData._id;
        delete itemData.folder;
        delete itemData.sort;
        itemData.system = itemData.system || {};
        itemData.system.cost = 0;
        itemData.system.notes = itemData.system.notes ? `${itemData.system.notes} · ${innateNote}` : innateNote;
        itemData.flags ||= {};
        itemData.flags["warhammer-dbc"] ||= {};
        itemData.flags["warhammer-dbc"].innatePsyPower = { source: sub.label || subraceKey, bprBonus };
        innateToCreate.push(itemData);
        existingPsy.add(wantLow);
      }
      if (innateToCreate.length) {
        psychicPowers += (await this.actor.createEmbeddedDocuments("Item", innateToCreate)).length;
      }
    }
    const techMatch = psyText.match(/(\d[\d\s]*)\s*(?:xp|хр|опыта)\s+на\s+техночудес/i);
    const techBudget = techMatch ? Number(techMatch[1].replace(/\s/g, "")) || 0 : 0;
    const techPowers = await this._grantCreationTechPowers(techPicks, srcLabel, techBudget);
    const navigatorPowerNames = [...(sub?.navigatorPowers || []), ...(house?.navigatorPowers || [])];
    const navigatorPowers = await this._grantCreationNavigatorPowers(
      navigatorPowerNames,
      [sub?.label || subraceKey, house?.title].filter(Boolean).join(" / "),
      house?.navigatorPowerTestMods || {}
    );

    // Стартовые способности Веры сразу становятся полноценными предметами листа:
    // их можно читать, редактировать и активировать на отдельной вкладке.
    const faithPack = globalThis.game?.packs?.get?.("warhammer-dbc.talents");
    const existingFaithNames = new Set(this.actor.items.map(item => item.name));
    const grantFaithItems = async (ids, specialization) => {
      if (!faithPack) return 0;
      const uniqueIds = [...new Set(ids || [])];
      if (!uniqueIds.length) return 0;
      const docs = await Promise.all(uniqueIds.map(id => faithPack.getDocument(id)));
      const data = [];
      for (const doc of docs) {
        if (!doc || doc.type !== "talent" || doc.system.specialization !== specialization || existingFaithNames.has(doc.name)) continue;
        const itemData = doc.toObject();
        delete itemData._id;
        delete itemData.folder;
        delete itemData.sort;
        data.push(itemData);
        existingFaithNames.add(doc.name);
      }
      return data.length ? (await this.actor.createEmbeddedDocuments("Item", data)).length : 0;
    };
    const prayers = tradition ? await grantFaithItems(faith?.prayers, "Молитва Воодушевления") : 0;
    const miracles = (tradition || subraceKey === "saintBlood") && (["Сестра Битвы", "Проповедник"].includes(arch?.name) || subraceKey === "saintBlood")
      ? await grantFaithItems(faith?.miracle ? [faith.miracle] : [], "Чудо Веры") : 0;

    // Навыки архетипа/расы/культуры/Дома/Родного мира — выдаём БЕСПЛАТНО (grantedRank), опыт не тратится.
    const houseSkills = house?.skills || [];
    const hwSkills = Array.isArray(hwFx?.skills) ? hwFx.skills : [];
    let grantedSkills = await this._grantCreationSkills(
      { race, past, sub, arch }, skillPicks, [...(cultFx?.grantSkills || []), ...houseSkills, ...nlx.skills, ...hwSkills]
    );
    const cultSkills = 0;

    // Дары стартовых Путей Азуриан (b1[275]): выдаём навыки, таланты и трейты достигнутых ступеней.
    if (appliedPaths.length) {
      let cachedTalentLib = null;
      const safePackDocs = async (col) => {
        try {
          if (globalThis.game?.packs?.get?.(col)) {
            const docs = await packDocs(col);
            if (docs?.length) return docs;
          }
        } catch { /* fallback below */ }
        if (col === "warhammer-dbc.talents") {
          if (!cachedTalentLib) {
            const { TALENT_LIBRARY } = await import("../../../constants/talents-library.mjs");
            cachedTalentLib = (TALENT_LIBRARY || []).map(t => ({
              name: t.name,
              type: "talent",
              img: "icons/svg/book.svg",
              system: {
                tier: Number(t.tier) || 1,
                requirement: t.requirement || "",
                benefit: t.benefit || "",
                notes: t.notes || "",
                aptitudes: Array.isArray(t.aptitudes) ? t.aptitudes : [],
                specialization: t.specialization || ""
              }
            }));
          }
          return cachedTalentLib;
        }
        return [];
      };
      for (const pRow of appliedPaths) {
        const res = await grantPathGifts(this.actor, pRow, safePackDocs);
        grantedSkills += res?.skills || 0;
        talents += res?.talents || 0;
        traits += res?.traits || 0;
      }
    }

    // Мутации идут после базовых навыков: «Многосуставчатые конечности»
    // обязаны видеть уже выданные Acrobatics и Sleight of Hand.
    const houseResult = house ? await this._grantCreationNavigatorHouse(house, houseMutationKey) : { mutations: 0, traits: 0, corruption: 0 };
    traits += houseResult.traits;

    // Конкретное снаряжение создаём автоматически; абстрактные выборы остаются в GM-отчёте.
    // Происхождение — черта с Особенностью мира; Сыны Проклятых Легионов — Печать Генокода и Притязание.
    if (loyal) {
      const { originByKey, initGodProperty, setAffiliation } = await import("../../../loyalists/throne.mjs");
      // Книга Трона Revised (стр. 207, 213): Полк Астра Милитарум замещает Происхождение.
      if (loyal.origin && loyal.affil?.kind !== "regiment") {
        const o = originByKey(loyal.origin);
        if (o) await this.actor.createEmbeddedDocuments("Item", [{ name: `Происхождение: ${o.name} — ${o.feature}`, type: "trait", img: "icons/svg/upgrade.svg",
          system: { benefit: `${o.text}${raceKey === "astartes" ? "" : ` (${o.modsText})`}`, source: "Книга Трона Revised, гл. II", hasRating: false, rating: 0, effects: {} } }]);
      }
      // Скитарий-лоялист (стр. 14): «Автономный Протокол» заменяет «My Own Master».
      if (archKey === "skitarii") {
        const mom = this.actor.items.find(i => i.type === "trait" && /My Own Master|Сам Себе Хозяин/i.test(i.name));
        if (mom) {
          await mom.update({
            name: "Автономный Протокол / Autonomous Protocol",
            "system.benefit": "Книга Трона Revised (гл. II, стр. 14): вместо My Own Master. Получает прямые боевые директивы по ноосфере и +10 к сопротивлению Страху и подавлению, пока в связи с техножрецом или командным узлом Механикус; при обрыве связи переходит на автономный протокол без штрафов."
          });
        }
      }
      await initGodProperty(this.actor);
      if (loyal.affil) await setAffiliation(this.actor, loyal.affil.kind, loyal.affil.name);
    }
    let gearN = await this._grantCreationGear({
      race, past, sub, arch, isAstartes: raceKey === "astartes",
      raceKey, ynnariPast, harlequinPast,
      harlequinMasque: aeldariOrigin?.harlequinMasque || this.actor.system.harlequinMasque || "",
      aeldariOrigin, gearPicks, gearLibraryPicks
    });
    if (gearPointPicks?.length) gearN += await this._grantGearPoints(gearPointPicks);

    if (typeof this.actor.setFlag === "function") await this.actor.setFlag("warhammer-dbc", "setupDone", true);
    // Новый персонаж начинает с полным запасом Очков Судьбы / Бесчестья и Очков Веры (отдельные пулы).
    // Исключение: Друкхари используют Очки Боли (в system.fate), которые стартуют с 0, а не с полного W.b!
    const postPools = {};
    if (isAelBranch) {
      const prRawText = [race?.talents, past?.talents, sub?.talents, arch?.talents, arch?.trait?.benefit].flat().filter(Boolean).join(" ");
      let startPR = 0;
      for (const m of prRawText.matchAll(/Psy Rating\s*\(\s*[×x]\s*(\d+)\s*\)/gi)) startPR = Math.max(startPR, Number(m[1]) || 0);
      for (const m of prRawText.matchAll(/\bPR\s*(\d+)/gi)) startPR = Math.max(startPR, Number(m[1]) || 0);
      let targetPR = startPR + aelPrBonus + (psyAwakeningOn ? 2 : 0);
      if (ynnariRevenantOn) targetPR = Math.max(1, targetPR);
      const curPR = Number(this.actor.system.psyker?.rating) || 0;
      if (targetPR > curPR) {
        postPools["system.psyker.rating"] = targetPR;
        postPools["system.isPsyker"] = true;
      }
    }
    const extraInfPt = Number(divFx?.infPoint) || 0;
    if (rolledRaceFate != null && raceKey !== "drukhari") {
      const targetFate = rolledRaceFate + (extraInfPt > 0 && !getFlagSafe(this.actor, "warhammer-dbc", "divInfPointApplied") ? extraInfPt : 0);
      postPools["system.fate.base"] = targetFate;
      postPools["system.fate.max"] = targetFate;
      postPools["system.fate.value"] = targetFate;
      if (extraInfPt > 0 && !getFlagSafe(this.actor, "warhammer-dbc", "divInfPointApplied")) {
        postPools["flags.warhammer-dbc.divInfPointApplied"] = true;
      }
    } else if (extraInfPt > 0 && raceKey !== "drukhari" && !getFlagSafe(this.actor, "warhammer-dbc", "divInfPointApplied")) {
      const curMax = Math.max(
        Number(this.actor._source?.system?.fate?.max) || 0,
        Number(this.actor.system.fate?.max) || 0
      );
      const nextMax = curMax + extraInfPt;
      postPools["system.fate.max"] = nextMax;
      postPools["system.fate.value"] = Math.max(Number(this.actor.system.fate?.value) || 0, nextMax);
      postPools["flags.warhammer-dbc.divInfPointApplied"] = true;
    } else if (raceKey !== "drukhari" && (this.actor.system.alignment === "loyalist" || isAelBranch) && (this.actor.system.fate?.max || 0) > (this.actor.system.fate?.value || 0)) {
      postPools["system.fate.value"] = this.actor.system.fate.max;
    }
    if (this.actor.system.hasTrueFaith && (this.actor.system.faithPoints?.max || 0) > (this.actor.system.faithPoints?.value || 0)) {
      postPools["system.faithPoints.value"] = this.actor.system.faithPoints.max;
    }
    if (Object.keys(postPools).length) await this.actor.update(postPools);
    this._applyThemeClasses?.();

    const subXpNote = nextSubXp > 0 ? `, субраса −${nextSubXp} XP` : "";
    ui?.notifications?.info?.(`🧙 Создание: ${race?.label}${arch ? ` / ${arch.name}` : ""} — Черт ${traits}, Талантов ${talents}${psychicPowers ? `, Психосил ${psychicPowers}` : ""}${techPowers ? `, Техночудес ${techPowers}` : ""}${navigatorPowers ? `, Сил навигатора ${navigatorPowers}` : ""}${houseResult.mutations ? `, Мутаций навигатора ${houseResult.mutations}` : ""}${houseResult.corruption ? `, Порчи Дома ${houseResult.corruption}` : ""}${prayers ? `, Молитв ${prayers}` : ""}${miracles ? `, Чудес ${miracles}` : ""}, Навыков ${grantedSkills + cultSkills} (бесплатно)${implants ? `, имплантов ${implants}` : ""}, снаряжения ${gearN}${subXpNote}.`);
  }
}
