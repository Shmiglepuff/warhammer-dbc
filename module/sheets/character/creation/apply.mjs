// module/sheets/character/creation/apply.mjs
// Мастер создания персонажа: итоговое применение выбора (Раса → Субраса → Мировоззрение → Архетип).

import { resolveCultureFx } from "../../../constants/legions.mjs";
import { aptitudeKey } from "../../../constants/characteristics.mjs";
import { getAstartesHouseruleMods } from "../../../helpers/houserules.mjs";
import { CREATION_ROLL_CHARS } from "../shared.mjs";
import { imperialFaithByKey, TRUE_FAITH_BOOK_NOTES } from "../../../constants/imperial-faith.mjs";
import { navigatorHouseByKey } from "../../../constants/navigator-houses.mjs";
import { sanitizeSpliceState, spliceResolvedTraits } from "../../../constants/splice-adaptations.mjs";

export class ApplyCreationMixin {
  /**
   * Мастер создания персонажа: Раса → Субраса → Мировоззрение → Архетип.
   * Применяет всё разом (характеристики только в пустые поля, Черты/импланты —
   * недостающие). Безопасно при повторном запуске.
   */
  async _applyCreation({
    raceKey, subraceKey, alignment, archKey, ynnariPast, harlequinPast,
    charRolls = null, aptitudes = null, aspirations = null, divination = null,
    faith = null, geneSeed = null, paths = null,
    gearPicks = null, gearLibraryPicks = null, skillPicks = null, talentPicks = null,
    psychicPicks = null, techPicks = null, navigatorHouse = null, spliceAdaptations = null,
    infValue = null, gearPointPicks = null, loyal = null
  }) {
    const { race, arch, sub, past, pastKey } =
      this._resolveCreation({ raceKey, subraceKey, archKey, ynnariPast, harlequinPast });
    const aspirList = Array.isArray(aspirations) ? aspirations : (Array.isArray(aspirations?.list) ? aspirations.list : null);
    const aspFx = (!Array.isArray(aspirations) && aspirations?.autoApply !== false) ? (aspirations?.fx || null) : null;
    const divFx = divination?.autoApply !== false ? (divination?.fx || null) : null;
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
    // Азуриане — псайкеры (трейт Psyker, «Древнее Мастерство»); то же для Иннари/Арлекина с Прошлым Азуриан
    if (["azuriane", "exodite"].includes(raceKey) || ["azuriane", "exodite"].includes(pastKey)) updates["system.isPsyker"] = true;
    // Стартовая Порча расы + субрасы + архетипа + Стремлений/Предсказания (Зверолюд/Гарпия/Нага/Мутант +5, Чародей/Псайкер +1, Ведьма +1d5).
    const extraCorMod = (Number(aspFx?.cor) || 0) + (Number(divFx?.cor) || 0);
    if (!(this.actor.system.corruption?.value > 0)) {
      let corSum = 0;
      for (const src of [race?.startCor, sub?.startCor, arch?.startCor]) {
        if (!src) continue;
        corSum += (typeof src === "number") ? src : (await this._rollWoundsFormula(String(src)));
      }
      corSum += extraCorMod;
      if (corSum > 0) updates["system.corruption.value"] = corSum;
    }
    if (raceKey !== "custodes" && aspirList?.length) {
      updates["system.aspirations"] = aspirList;
    }
    if (divination?.id) {
      updates["system.bio.divination"] = divination.text || "";
      updates["system.bio.divinationId"] = divination.id;
      updates["system.bio.divinationRoll"] = Number(divination.roll) || 0;
    }
    // Стартовые Пути (мастер создания) — только если на листе их ещё нет.
    if (paths?.length && !(Array.isArray(this.actor.system.paths) ? this.actor.system.paths : Object.values(this.actor.system.paths || {})).some(r => r?.key))
      updates["system.paths"] = paths.map((p, i) => ({ key: p.key, grade: p.grade || "novice", active: i === paths.length - 1, picks: { f: [], x: [] } }));

    // Характеристики (только в пустые поля): база = раса (+ Прошлое) + бонус
    // архетипа + бонус субрасы, ПЛЮС бросок 2d10 в каждую из 9 основных х-к
    // (корник вахи). Влияние (inf) 2d10 не кидается — оно от arch.infRoll ниже.
    const sum = this._creationCharSum({ race, past, arch, sub });
    for (const [k, v] of Object.entries(sum)) {
      if ((chars[k]?.base || 0) === 0) {
        const roll = (charRolls && CREATION_ROLL_CHARS.includes(k)) ? (charRolls[k] || 0) : 0;
        updates[`system.characteristics.${k}.base`] = v + roll;
      }
    }

    // Раны (только если ещё не заданы в _source — чтобы динамический хоумрул Астартес +5 Ран не блокировал инициализацию)
    // + Раны от расы (корбук: Огрин +15, Ратлинг −4; Сслит +15), Прошлого, Стремлений и Предсказания.
    const w0 = await this._rollWoundsFormula(arch?.wounds);
    const subWBonus = (sub?.traits || []).reduce((s, t) => s + (Number(t.effects?.woundsBonus) || 0), 0);
    const hrAstartes = getAstartesHouseruleMods({ type: this.actor.type || "character", system: { race: raceKey } });
    const extraWoundsMod = (Number(aspFx?.wounds) || 0) + (Number(divFx?.wounds) || 0);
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
    // Модификаторы характеристик от Стремлений и Предсказания (только к базе пустых х-к).
    for (const src of [aspFx?.chars, divFx?.chars]) {
      for (const [k, v] of Object.entries(src || {})) {
        const path = `system.characteristics.${k}.base`;
        if (updates[path] != null && v) updates[path] = Math.max(1, updates[path] + Number(v));
      }
    }
    // Мастер уже посчитал Inf (база расы + 1d5 или бросок архетипа, корбук стр. 4) — от него
    // зависят Очки Снаряжения, поэтому берём его значение, а не бросаем заново.
    // Книга Трона Revised (стр. 9): стартовое Влияние лоялиста не выше 60 (65 при старте от 20 000+ xp).
    const loyalInfCap = alignment === "loyalist" ? ((Number(this.actor.system.experience?.total) || 0) >= 20000 ? 65 : 60) : Infinity;
    if (infValue != null && (chars.inf?.base || 0) === 0) updates["system.characteristics.inf.base"] = Math.min(loyalInfCap, Number(infValue) || 0);
    else if (arch?.infRoll && (chars.inf?.base || 0) === 0) {
      const infv = await this._rollWoundsFormula(arch.infRoll);
      if (infv) updates["system.characteristics.inf.base"] = Math.min(loyalInfCap, infv);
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
    traits += await this._createTraitsFromList(raceTraits, race?.label || raceKey);
    if (past?.traits) traits += await this._createTraitsFromList(past.traits, past.label || pastKey);
    if (sub?.traits) traits += await this._createTraitsFromList(sub.traits, sub.label || subraceKey);
    // Субраса может удалять часть расовых Черт (напр. Тзаангор теряет Natural Weapons, Aversion to Order, Stepchildren of the Gods).
    if (Array.isArray(sub?.removesTraits) && sub.removesTraits.length) {
      const rmIds = this.actor.items
        .filter(i => i.type === "trait" && sub.removesTraits.some(rm => String(i.name || "").toLowerCase().startsWith(String(rm).toLowerCase())))
        .map(i => i.id);
      if (rmIds.length) {
        await this.actor.deleteEmbeddedDocuments("Item", rmIds);
        traits = Math.max(0, traits - rmIds.length);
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
    const srcLabel = `${race?.label || raceKey}${arch ? ` / ${arch.name}` : ""}`;
    let talents = await this._applyStartingTalents(talRaw, srcLabel, talentPicks);
    if (divFx?.talents?.length) {
      talents += await this._applyStartingTalents(divFx.talents, `Предсказание: ${divination?.name || divination?.id || ""}`);
    }
    const psyText = [...talRaw, race?.talentsNote, past?.talentsNote, sub?.talentsNote, arch?.talentsNote].filter(Boolean).join(" ");
    const psyMatch = psyText.match(/(\d[\d\s]*)\s*(?:xp|хр|опыта)\s+на\s+психосил/i) || (/психосил/i.test(psyText) ? psyText.match(/(\d[\d\s]*)\s*(?:xp|хр|опыта)/i) : null);
    const psyBudget = psyMatch ? Number(psyMatch[1].replace(/\s/g, "")) || 0 : 0;
    const psychicPowers = await this._grantCreationPsychicPowers(psychicPicks, srcLabel, psyBudget);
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
    const faithPack = game.packs.get("warhammer-dbc.talents");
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

    // Навыки архетипа/расы/культуры/Дома — выдаём БЕСПЛАТНО (grantedRank), опыт не тратится.
    const houseSkills = house?.skills || [];
    const grantedSkills = await this._grantCreationSkills(
      { race, past, sub, arch }, skillPicks, [...(cultFx?.grantSkills || []), ...houseSkills, ...nlx.skills]
    );
    const cultSkills = 0;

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
    let gearN = await this._grantCreationGear({ race, past, sub, arch, isAstartes: raceKey === "astartes", gearPicks, gearLibraryPicks });
    if (gearPointPicks?.length) gearN += await this._grantGearPoints(gearPointPicks);

    await this.actor.setFlag("warhammer-dbc", "setupDone", true);
    // Новый персонаж начинает с полным запасом Очков Судьбы / Бесчестья и Очков Веры (отдельные пулы).
    const postPools = {};
    const extraInfPt = Number(divFx?.infPoint) || 0;
    if (extraInfPt > 0 && !this.actor.getFlag("warhammer-dbc", "divInfPointApplied")) {
      const curMax = Math.max(
        Number(this.actor._source?.system?.fate?.max) || 0,
        Number(this.actor.system.fate?.max) || 0
      );
      const nextMax = curMax + extraInfPt;
      postPools["system.fate.max"] = nextMax;
      postPools["system.fate.value"] = Math.max(Number(this.actor.system.fate?.value) || 0, nextMax);
      postPools["flags.warhammer-dbc.divInfPointApplied"] = true;
    } else if (this.actor.system.alignment === "loyalist" && (this.actor.system.fate?.max || 0) > (this.actor.system.fate?.value || 0)) {
      postPools["system.fate.value"] = this.actor.system.fate.max;
    }
    if (this.actor.system.hasTrueFaith && (this.actor.system.faithPoints?.max || 0) > (this.actor.system.faithPoints?.value || 0)) {
      postPools["system.faithPoints.value"] = this.actor.system.faithPoints.max;
    }
    if (Object.keys(postPools).length) await this.actor.update(postPools);
    this._applyThemeClasses();

    ui.notifications.info(`🧙 Создание: ${race?.label}${arch ? ` / ${arch.name}` : ""} — Черт ${traits}, Талантов ${talents}${psychicPowers ? `, Психосил ${psychicPowers}` : ""}${techPowers ? `, Техночудес ${techPowers}` : ""}${navigatorPowers ? `, Сил навигатора ${navigatorPowers}` : ""}${houseResult.mutations ? `, Мутаций навигатора ${houseResult.mutations}` : ""}${houseResult.corruption ? `, Порчи Дома ${houseResult.corruption}` : ""}${prayers ? `, Молитв ${prayers}` : ""}${miracles ? `, Чудес ${miracles}` : ""}, Навыков ${grantedSkills + cultSkills} (бесплатно)${implants ? `, имплантов ${implants}` : ""}, снаряжения ${gearN}.`);
  }
}
