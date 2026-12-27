// module/sheets/character/creation/apply-origins.mjs
// Применение Черт расы/субрасы/архетипа, происхождений Аэльдари, Полуэльдаров,
// Liber Noctis, Веры, Родного мира и Лоялистского Происхождения (с дедупликацией).

import { TRUE_FAITH_BOOK_NOTES } from "../../../constants/imperial-faith.mjs";
import { sanitizeSpliceState, spliceResolvedTraits } from "../../../constants/splice-adaptations.mjs";
import { HALF_ELDAR_UNNATURAL_META, WRACK_TRAIT_UPGRADES } from "../../../apps/chargen/constants.mjs";
import { CREATION_ROLL_CHARS } from "../shared.mjs";
import { filterRemovedTraits } from "./race-legion.mjs";

export async function applyCreationOrigins(sheet, ctx) {
  const actor = sheet.actor;
  const {
    raceKey, subraceKey, race, past, pastKey, sub, arch,
    spliceAdaptations, drukhariDropImm, aelBundle, isNec, necronBundle, ynnariRevenantOn,
    psyAwakeningOn, halfEldarChoices, hePsyClass, geneSeed,
    tradition, divination, divFx, homeworld, hwFx
  } = ctx;

  let traits = 0;
  let raceTraits = race?.traits;
  if (raceKey === "splice" && spliceAdaptations) {
    const cleanSp = sanitizeSpliceState(spliceAdaptations.base, spliceAdaptations.extras, spliceAdaptations.unnatural);
    raceTraits = spliceResolvedTraits(race?.traits || [], cleanSp);
    const src = race?.label || raceKey;
    const staleIds = actor.items
      .filter(i => i.type === "trait" && i.system?.source === src && (
        /^Fast Learner\b/i.test(i.name) ||
        /^Unstable Genome\b/i.test(i.name) ||
        /^Unnatural\b/i.test(i.name) ||
        /^Адаптация\s+Сплайса/i.test(i.name)
      ))
      .map(i => i.id);
    if (staleIds.length) await actor.deleteEmbeddedDocuments("Item", staleIds);
  }
  if (drukhariDropImm && Array.isArray(raceTraits)) {
    raceTraits = raceTraits.filter(t => !/The Price of Immortality|Цена Бессмертия/i.test(String(t?.name || "")));
    const staleImm = actor.items
      .filter(i => i.type === "trait" && /The Price of Immortality|Цена Бессмертия/i.test(String(i.name || "")))
      .map(i => i.id);
    if (staleImm.length) await actor.deleteEmbeddedDocuments("Item", staleImm);
  }

  raceTraits = filterRemovedTraits(raceTraits || [], sub);
  traits += await sheet._createTraitsFromList(raceTraits, race?.label || raceKey);

  let pastTraits = Array.isArray(past?.traits) ? past.traits : null;
  if (pastTraits && (raceKey === "ynnari" || raceKey === "harlequin") && pastKey === "drukhari") {
    pastTraits = pastTraits.filter(t => !/Through the Pain|Через Боль|Godless|Безбожник/i.test(String(t?.name || "")));
  }
  // Иннари с прошлым Арлекина: «Дары Цегораха» подразумевают +2 поверх базовых 4 эльдарских (итого Ag 6, Per 6),
  // но в RACES.ynnari.traits их нет — добираем базовые Unnatural Ag (4) и Unnatural Per (4), чтобы итог был (6).
  if (pastTraits && raceKey === "ynnari" && pastKey === "harlequin") {
    pastTraits = [
      ...pastTraits,
      { name: "Unnatural Agility / Сверхъестественная Ловкость (4)", rating: 4, hasRating: true, benefit: "Базовая сверхъестественная ловкость Арлекина (+4, в сумме с Дарами Цегораха — +6).", effects: { charBonusStat: "ag", charBonusValue: 4 } },
      { name: "Unnatural Perception / Сверхъестественное Восприятие (4)", rating: 4, hasRating: true, benefit: "Базовое сверхъестественное восприятие Арлекина (+4, в сумме с Дарами Цегораха — +6).", effects: { charBonusStat: "per", charBonusValue: 4 } }
    ];
  }
  if (pastTraits) traits += await sheet._createTraitsFromList(pastTraits, past.label || pastKey);
  if (sub?.traits) traits += await sheet._createTraitsFromList(sub.traits, sub.label || subraceKey);

  if (raceKey === "harlequin") {
    const myriad = actor.items.filter(i => i.type === "trait" && /Myriad Masks|Мириада Масок/i.test(String(i.name || "")));
    if (myriad.length > 1) {
      const dupIds = myriad.slice(1).map(i => i.id);
      await actor.deleteEmbeddedDocuments("Item", dupIds);
      traits = Math.max(0, traits - dupIds.length);
    }
  }

  if (aelBundle?.originTraits?.length) {
    if (aelBundle.roleMaskObj) {
      const wantRoleName = `Роль Труппы: ${aelBundle.roleMaskObj.name} (${aelBundle.roleMaskObj.rune})`;
      const staleRoleIds = actor.items
        .filter(i => i.type === "trait" && /^Роль Труппы:/i.test(String(i.name || "")) && i.name !== wantRoleName)
        .map(i => i.id);
      if (staleRoleIds.length) await actor.deleteEmbeddedDocuments("Item", staleRoleIds);
    }
    const existingBySrc = new Set(
      actor.items
        .filter(i => i.type === "trait")
        .map(i => `${String(i.system?.source || "").trim()}|${i.name}`)
    );
    const toCreate = [];
    for (const tr of aelBundle.originTraits) {
      if (!tr?.name) continue;
      const isRoleMask = tr.source === "Мириада Масок" && aelBundle.roleMaskObj;
      const traitName = isRoleMask
        ? `Роль Труппы: ${aelBundle.roleMaskObj.name} (${aelBundle.roleMaskObj.rune})`
        : tr.name;
      const traitSrc = String(tr.source || "Происхождение Аэльдари").trim();
      const srcKey = `${traitSrc}|${traitName}`;
      if (existingBySrc.has(srcKey)) continue;
      existingBySrc.add(srcKey);
      const roleFx = {};
      toCreate.push({
        name: traitName,
        type: "trait",
        img: "icons/svg/upgrade.svg",
        system: {
          benefit: tr.benefit || tr.summary || "",
          source: traitSrc,
          hasRating: false,
          rating: 0,
          effects: { charBonusStat: "", charBonusValue: 0, armourAll: 0, fearRating: 0, sizeMod: 0, ...roleFx }
        }
      });
    }
    if (toCreate.length) {
      await actor.createEmbeddedDocuments("Item", toCreate);
      traits += toCreate.length;
    }
  }

  if (ynnariRevenantOn) {
    const revTraits = [{
      name: "Пробуждение Ревенанта (Дисциплина Ревенанта)",
      benefit: "Поток душ Иннеада пробуждает психический дар Иннари: открывает Дисциплину Ревенанта и поднимает базовый Пси-Рейтинг минимум до 1.",
      hasRating: true, rating: 1, effects: {}
    }];
    if (!actor.items.some(i => i.type === "trait" && /^(Psyker|Psy Rating)\b/i.test(String(i.name || "")))) {
      revTraits.push({
        name: "Psy Rating (1) / Пси-Рейтинг (1)",
        benefit: "Базовый Пси-Рейтинг 1 (Пробуждение Ревенанта, Иннари).",
        hasRating: true, rating: 1, effects: {}
      });
    }
    traits += await sheet._createTraitsFromList(revTraits, "Иннари: Пробуждение Ревенанта");
  } else {
    const staleRev = actor.items.filter(i => i.type === "trait" && i.system?.source === "Иннари: Пробуждение Ревенанта").map(i => i.id);
    if (staleRev.length) await actor.deleteEmbeddedDocuments("Item", staleRev);
  }

  if (psyAwakeningOn) {
    traits += await sheet._createTraitsFromList([{
      name: "Пси-Пробуждение M41–M42 (+2 бPR)",
      benefit: "Эпоха Великого Разлома (M41–M42): +2 к базовому Пси-Рейтингу (бPR) сверх обычного лимита и +550 XP на психосилы при создании.",
      hasRating: true, rating: 2, effects: {}
    }], "Пси-Пробуждение M41–M42");
  } else {
    const staleAwk = actor.items.filter(i => i.type === "trait" && i.system?.source === "Пси-Пробуждение M41–M42").map(i => i.id);
    if (staleAwk.length) await actor.deleteEmbeddedDocuments("Item", staleAwk);
  }

  const allRemovedTraits = [
    ...(Array.isArray(sub?.removesTraits) ? sub.removesTraits : []),
    ...(Array.isArray(aelBundle?.removesTraits) ? aelBundle.removesTraits : [])
  ];
  if (allRemovedTraits.length) {
    const rmIds = actor.items
      .filter(i => i.type === "trait" && allRemovedTraits.some(rm => String(i.name || "").toLowerCase().startsWith(String(rm).toLowerCase())))
      .map(i => i.id);
    if (rmIds.length) {
      await actor.deleteEmbeddedDocuments("Item", rmIds);
      traits = Math.max(0, traits - rmIds.length);
    }
  }
  // Всегда очищаем старые улучшения Тела Развалины перед применением нового (иначе при смене/снятии стакаются +2 и +4).
  const staleWrackUpg = actor.items
    .filter(i => i.type === "trait" && i.system?.source === "Тело Развалины (улучшение за 3 ОС)")
    .map(i => i.id);
  if (staleWrackUpg.length) await actor.deleteEmbeddedDocuments("Item", staleWrackUpg);
  if (subraceKey === "wrack" && ctx.aeldariOrigin?.wrackTraitUpgrade) {
    const upg = WRACK_TRAIT_UPGRADES.find(u => u.id === ctx.aeldariOrigin.wrackTraitUpgrade);
    if (upg) {
      const rmIds = actor.items
        .filter(i => i.type === "trait" && upg.aliases.some(a => String(i.name || "").toLowerCase().includes(a.toLowerCase())))
        .map(i => i.id);
      if (rmIds.length) {
        await actor.deleteEmbeddedDocuments("Item", rmIds);
        traits = Math.max(0, traits - rmIds.length);
      }
      const statFx = upg.id === "unnaturalS4"
        ? { charBonusStat: "s", charBonusValue: 4 }
        : upg.id === "unnaturalT4"
          ? { charBonusStat: "t", charBonusValue: 4 }
          : upg.id === "machine4"
            ? { armourAll: 4, machine: 4 }
            : upg.id === "naturalArmour4"
              ? { naturalArmour: 4 }
              : upg.id === "size1"
                ? { sizeMod: 1, woundsBonus: 7 }
                : {};
      const traitTitle = upg.ruName
        ? `${upg.name} (${upg.value}) / ${upg.ruName} (${upg.value})`
        : `${upg.name} (${upg.value})`;
      traits += await sheet._createTraitsFromList([{
        name: traitTitle,
        benefit: upg.desc,
        rating: Number(upg.value) || 4,
        hasRating: true,
        effects: statFx
      }], "Тело Развалины (улучшение за 3 ОС)");
    }
  }

  if (raceKey === "halfEldar" && subraceKey !== "grayman" && halfEldarChoices) {
    const staleHe = actor.items
      .filter(i => i.type === "trait" && (i.system?.source === "Полуэльдар: Cresldarten" || i.system?.source === "Полуэльдар: Ishnivelehar"))
      .map(i => i.id);
    if (staleHe.length) await actor.deleteEmbeddedDocuments("Item", staleHe);
    const rawHeMode = halfEldarChoices.unnaturalMode ?? halfEldarChoices.mode;
    const mode = rawHeMode === "one4" ? "one4" : "two2";
    const val = mode === "one4" ? 4 : 2;
    const rawHeStats = halfEldarChoices.unnaturalStats ?? halfEldarChoices.stats ?? [];
    const stats = [...new Set(rawHeStats.filter(k => CREATION_ROLL_CHARS.includes(k)))].slice(0, mode === "one4" ? 1 : 2);
    const heTraits = stats.map(st => {
      const meta = HALF_ELDAR_UNNATURAL_META[st] || { en: `Unnatural ${st.toUpperCase()}`, ru: `Сверхъест. ${st.toUpperCase()}` };
      return {
        name: `${meta.en} (${val}) / ${meta.ru} (${val})`,
        benefit: `+${val} к Бонусу характеристики (Cresldarten, Полуэльдар).`,
        rating: val, hasRating: true,
        effects: { charBonusStat: st, charBonusValue: val }
      };
    });
    if (heTraits.length) traits += await sheet._createTraitsFromList(heTraits, "Полуэльдар: Cresldarten");
    if (hePsyClass === "bound" || hePsyClass === "unbound") {
      const clsLabel = hePsyClass === "bound" ? "Связанный" : "Несвязанный";
      traits += await sheet._createTraitsFromList([{
        name: "Psyker / Псайкер",
        benefit: `Полуэльдар (Ishnivelehar): ${clsLabel} псайкер.`,
        rating: 0, hasRating: true, effects: {}
      }], "Полуэльдар: Ishnivelehar");
    }
  }

  // Черты архетипа (включая extraTraits) — создаём ровно ОДИН раз.
  const archTraits = [...(arch?.trait ? [arch.trait] : []), ...(arch?.extraTraits || [])];
  if (archTraits.length) traits += await sheet._createTraitsFromList(archTraits, `Архетип: ${arch.name}`);

  // Черты происхождения Некронов (Династия, Субраса, Отголосок Времени Плоти, Причуда).
  if (isNec && necronBundle?.originTraits?.length) {
    const staleNecOrigin = actor.items
      .filter(i => i.type === "trait" && /Liber Aeternum|Liber Necrontyr/i.test(String(i.system?.source || "")))
      .map(i => i.id);
    if (staleNecOrigin.length) await actor.deleteEmbeddedDocuments("Item", staleNecOrigin);
    traits += await sheet._createTraitsFromList(necronBundle.originTraits, "Liber Aeternum");
  }

  const nlCloaked = Boolean(raceKey === "astartes" && geneSeed && geneSeed.cultureLegion === "VIII" && geneSeed.legion !== "VIII");
  const isNightLord = Boolean(raceKey === "astartes" && geneSeed && ((geneSeed.cultureLegion || geneSeed.legion) === "VIII" || geneSeed.legion === "VIII"));
  let nlx = { skills: [], talents: [] };
  if (raceKey === "astartes" && (geneSeed?.nlOrigin || nlCloaked || isNightLord)) {
    const NLC = await import("../../../nightlords/chargen.mjs");
    const nlo = geneSeed?.nlOrigin ? NLC.nlOrigin(geneSeed.nlOrigin) : null;
    const prevNlOriginTraits = actor.items.filter(i => i.getFlag?.("warhammer-dbc", "nlOrigin"));
    const wantOriginData = nlo ? NLC.originTraitData(nlo) : null;
    const toDelNl = [];
    if (wantOriginData) {
      for (const old of prevNlOriginTraits) if (old.name !== wantOriginData.name) toDelNl.push(old.id);
    } else if (!geneSeed?.nlOrigin && prevNlOriginTraits.length) {
      for (const old of prevNlOriginTraits) toDelNl.push(old.id);
    }
    if (!nlCloaked) {
      for (const old of actor.items.filter(i => i.getFlag?.("warhammer-dbc", "nlCloaked"))) toDelNl.push(old.id);
    }
    if (toDelNl.length) await actor.deleteEmbeddedDocuments("Item", toDelNl);

    const add = [];
    if (wantOriginData && !actor.items.some(i => i.getFlag?.("warhammer-dbc", "nlOrigin") && i.name === wantOriginData.name)) {
      add.push(wantOriginData);
    }
    if (nlCloaked && !actor.items.some(i => i.getFlag?.("warhammer-dbc", "nlCloaked"))) {
      add.push(NLC.cloakedTraitData());
    }
    if (add.length) { await actor.createEmbeddedDocuments("Item", add); traits += add.length; }
    if (nlo && typeof actor.setFlag === "function") {
      await actor.setFlag("warhammer-dbc", "nl", { ...(actor.getFlag("warhammer-dbc", "nl") || {}), origin: nlo.key });
    }
    if (isNightLord) {
      nlx = NLC.nlCreationExtras({
        blood: geneSeed.legion === "VIII",
        culture: (geneSeed.cultureLegion || geneSeed.legion) === "VIII",
        origin: nlo
      });
    }
  } else {
    const staleNl = actor.items.filter(i => i.getFlag?.("warhammer-dbc", "nlOrigin") || i.getFlag?.("warhammer-dbc", "nlCloaked")).map(i => i.id);
    if (staleNl.length) await actor.deleteEmbeddedDocuments("Item", staleNl);
  }

  if (tradition) {
    traits += await sheet._createTraitsFromList([{ name: `Традиция Веры: ${tradition.name}`, benefit: tradition.text }], "Имперская Вера");
  }
  if (divFx?.traitNote && divination?.name) {
    traits += await sheet._createTraitsFromList(
      [{ name: `Предсказание: ${divination.name}`, benefit: divFx.traitNote }],
      "Предсказание (Адептус Тяпляпус)"
    );
  }
  if (hwFx?.traits?.length) {
    traits += await sheet._createTraitsFromList(
      hwFx.traits,
      `Родной мир: ${homeworld.name || hwFx.entry?.name || homeworld.key}`
    );
  }
  if (["Сестра Битвы", "Проповедник"].includes(arch?.name)) {
    const { TOAD_TRUE_FAITH } = await import("../../../constants/toad-extra.mjs");
    traits += await sheet._createTraitsFromList(
      [{ name: TOAD_TRUE_FAITH.name, benefit: `${TOAD_TRUE_FAITH.desc}\n\n${TRUE_FAITH_BOOK_NOTES}` }],
      `Архетип: ${arch.name}`
    );
  }

  return { traits, nlx };
}

export async function applyCreationLoyalistOrigin(sheet, ctx) {
  const actor = sheet.actor;
  const { loyal, raceKey, archKey } = ctx;
  if (!loyal) return 0;

  let addedTraits = 0;
  const { originByKey, initGodProperty, setAffiliation } = await import("../../../loyalists/throne.mjs");
  if (loyal.origin && loyal.affil?.kind !== "regiment") {
    const o = originByKey(loyal.origin);
    if (o) {
      const originTraitName = `Происхождение: ${o.name} — ${o.feature}`;
      const alreadyHas = actor.items.some(i => i.type === "trait" && i.name === originTraitName && i.system?.source === "Книга Трона Revised, гл. II");
      if (!alreadyHas) {
        await actor.createEmbeddedDocuments("Item", [{
          name: originTraitName,
          type: "trait",
          img: "icons/svg/upgrade.svg",
          system: {
            benefit: `${o.text}${raceKey === "astartes" ? "" : ` (${o.modsText})`}`,
            source: "Книга Трона Revised, гл. II",
            hasRating: false,
            rating: 0,
            effects: {}
          }
        }]);
        addedTraits++;
      }
    }
  }
  if (archKey === "skitarii") {
    const mom = actor.items.find(i => i.type === "trait" && /My Own Master|Сам Себе Хозяин/i.test(i.name));
    if (mom) {
      await mom.update({
        name: "Автономный Протокол / Autonomous Protocol",
        "system.benefit": "Книга Трона Revised (гл. II, стр. 14): вместо My Own Master. Получает прямые боевые директивы по ноосфере и +10 к сопротивлению Страху и подавлению, пока в связи с техножрецом или командным узлом Механикус; при обрыве связи переходит на автономный протокол без штрафов."
      });
    }
  }
  await initGodProperty(actor);
  if (loyal.affil) await setAffiliation(actor, loyal.affil.kind, loyal.affil.name);
  return addedTraits;
}
