// module/sheets/character/creation/apply-grants.mjs
// Выдача стартовых имплантов, талантов, сил, навыков, даров Путей, Дома Навигатора и снаряжения.

import { resolveCultureFx } from "../../../constants/legions.mjs";
import { grantPathGifts } from "../../../constants/aeldari-path-engine.mjs";
import { SEER_PATH_KEYS } from "../../../apps/chargen/constants.mjs";
import { packDocs } from "../../../helpers/pack-cache.mjs";
import { flushTalentHookQueue } from "../../../helpers/talent-queue.mjs";
import { originByKey } from "../../../loyalists/throne.mjs";
import { applyCreationLoyalistOrigin } from "./apply-origins.mjs";

export async function applyCreationGrants(sheet, ctx, { appliedPaths, nlx }) {
  const actor = sheet.actor;
  const {
    raceKey, subraceKey, archKey, ynnariPast, harlequinPast,
    race, past, sub, arch, geneSeed, house, houseMutationKey,
    tradition, faith, divination, divFx, homeworld, hwFx,
    talentPicks, freeTalentPicks, psychicPicks, techPicks, skillPicks,
    psyAwakeningOn, aeldariOrigin, aelBundle, necronBundle, gearPicks, gearLibraryPicks, gearPointPicks,
    gearUpgrades, gearExchanges, scopedGp
  } = ctx;

  let traits = 0;
  let implants = 0;
  if (arch?.grantsImplants) implants = await sheet._grantMechanicusImplants();
  else if (arch?.grantsWarPlate) implants = await sheet._grantSkitariiWarPlate();

  const loyalOriginObj = (ctx.loyal?.origin && ctx.loyal?.affil?.kind !== "regiment")
    ? originByKey(ctx.loyal.origin)
    : null;
  const cultFx = geneSeed
    ? resolveCultureFx(geneSeed.cultureLegion || geneSeed.legion, geneSeed.cultureChapter || geneSeed.chapter)
    : null;
  const talRaw = [].concat(
    race?.talents || [],
    past?.talents || [],
    sub?.talents || [],
    arch?.talents ? [arch.talents] : [],
    loyalOriginObj?.talents ? [loyalOriginObj.talents] : [],
    cultFx?.grantTalents || [],
    house?.talents || [],
    aelBundle?.grantTalents || [],
    necronBundle?.originTalents || [],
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
    ? talRaw.flatMap(r => sheet._splitTopLevel(String(r))).filter(e => !isRemovedTalent(e))
    : talRaw;
  const picksFiltered = (Array.isArray(talentPicks) && removedTalents.length)
    ? talentPicks.filter(e => !isRemovedTalent(e))
    : talentPicks;

  const srcLabel = `${race?.label || raceKey}${arch ? ` / ${arch.name}` : ""}`;
  let talents = await sheet._applyStartingTalents(talFiltered, srcLabel, picksFiltered, { idempotentStackable: true, dedupGlobal: true });

  const rawFreeList = Array.isArray(freeTalentPicks)
    ? freeTalentPicks
    : (freeTalentPicks && typeof freeTalentPicks === "object"
      ? [...(freeTalentPicks.t1 || []), ...(freeTalentPicks.t2 || []), ...(freeTalentPicks.t3 || [])]
      : []);
  if (rawFreeList.length) {
    const STACK_RE = /^(?:psy\s+rating|sound\s+constitution)$/i;
    const seenNonStack = new Set();
    const cleanFree = [];
    for (const raw of rawFreeList) {
      const n = String(raw || "").split("/")[0].trim();
      if (!n || isRemovedTalent(n)) continue;
      if (STACK_RE.test(n)) {
        cleanFree.push(n);
      } else {
        const lk = n.toLowerCase();
        if (seenNonStack.has(lk)) continue;
        seenNonStack.add(lk);
        cleanFree.push(n);
      }
    }
    if (cleanFree.length) {
      talents += await sheet._createTalentsFromList(cleanFree, `${srcLabel} (свободный выбор)`, { idempotentStackable: true, dedupGlobal: true });
    }
  }
  if (divFx?.talents?.length) {
    talents += await sheet._createTalentsFromList(divFx.talents, `Предсказание: ${divination?.name || divination?.id || ""}`, { idempotentStackable: true, dedupGlobal: true });
  }
  if (hwFx?.talents?.length) {
    talents += await sheet._createTalentsFromList(hwFx.talents, `Родной мир: ${homeworld.name || hwFx.entry?.name || homeworld.key}`, { idempotentStackable: true, dedupGlobal: true });
  }

  const psyText = [...talRaw, race?.talentsNote, past?.talentsNote, sub?.talentsNote, arch?.talentsNote].filter(Boolean).join(" ");
  const psyMatch = psyText.match(/(\d[\d\s]*)\s*(?:xp|хр|опыта)\s+на\s+психосил/i)
    || (/психосил/i.test(psyText) ? psyText.match(/(\d[\d\s]*)\s*(?:xp|хр|опыта)/i) : null);
  const hasSeerPath = (Array.isArray(appliedPaths) && appliedPaths.some(p => SEER_PATH_KEYS.has(p?.key)))
    || (!appliedPaths?.length && archKey === "aelVeavarath");
  const psyBudget = (psyMatch ? Number(psyMatch[1].replace(/\s/g, "")) || 0 : 0)
    + (psyAwakeningOn ? 550 : 0)
    + (hasSeerPath ? 250 : 0);
  let psychicPowers = await sheet._grantCreationPsychicPowers(psychicPicks, srcLabel, psyBudget);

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
    const existingPsy = new Set(actor.items.filter(i => i.type === "psychicPower").map(i => String(i.name || "").split("/")[0].trim().toLowerCase()));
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
      psychicPowers += (await actor.createEmbeddedDocuments("Item", innateToCreate)).length;
    }
  }

  const techMatch = psyText.match(/(\d[\d\s]*)\s*(?:xp|хр|опыта)\s+на\s+техночудес/i);
  const techBudget = techMatch ? Number(techMatch[1].replace(/\s/g, "")) || 0 : 0;
  const techPowers = await sheet._grantCreationTechPowers(techPicks, srcLabel, techBudget);
  const navigatorPowerNames = [...(sub?.navigatorPowers || []), ...(house?.navigatorPowers || [])];
  const navigatorPowers = await sheet._grantCreationNavigatorPowers(
    navigatorPowerNames,
    [sub?.label || subraceKey, house?.title].filter(Boolean).join(" / "),
    house?.navigatorPowerTestMods || {}
  );

  const faithPack = globalThis.game?.packs?.get?.("warhammer-dbc.talents");
  const existingFaithNames = new Set(actor.items.map(item => item.name));
  const grantFaithItems = async (ids, specialization) => {
    if (!faithPack) return 0;
    const uniqueIds = [...new Set(ids || [])];
    if (!uniqueIds.length) return 0;
    const docs = (await Promise.allSettled(uniqueIds.map(id => faithPack.getDocument(id))))
      .map(r => r.status === "fulfilled" ? r.value : null);
    const data = [];
    for (const doc of docs) {
      if (!doc || doc.type !== "talent" || doc.system.specialization !== specialization || existingFaithNames.has(doc.name)) continue;
      const itemData = doc.toObject();
      delete itemData._id;
      delete itemData.folder;
      delete itemData.sort;
      itemData.system = { ...(itemData.system || {}), cost: 0, granted: true };
      data.push(itemData);
      existingFaithNames.add(doc.name);
    }
    return data.length ? (await actor.createEmbeddedDocuments("Item", data)).length : 0;
  };
  const prayers = tradition ? await grantFaithItems(faith?.prayers, "Молитва Воодушевления") : 0;
  const miracles = (tradition || subraceKey === "saintBlood") && (["Сестра Битвы", "Проповедник"].includes(arch?.name) || subraceKey === "saintBlood")
    ? await grantFaithItems(faith?.miracle ? [faith.miracle] : [], "Чудо Веры") : 0;

  const houseSkills = house?.skills || [];
  const hwSkills = Array.isArray(hwFx?.skills) ? hwFx.skills : [];
  const loyalOriginSkills = loyalOriginObj?.skills ? [loyalOriginObj.skills] : [];
  let grantedSkills = await sheet._grantCreationSkills(
    { race, past, sub, arch }, skillPicks, [...loyalOriginSkills, ...(cultFx?.grantSkills || []), ...houseSkills, ...(aelBundle?.grantSkills || []), ...(necronBundle?.originSkills || []), ...nlx.skills, ...hwSkills]
  );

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
          cachedTalentLib = (TALENT_LIBRARY || []).map(t => {
            const src = t.system || t;
            return {
              name: t.name,
              type: "talent",
              img: t.img || "icons/svg/book.svg",
              system: {
                ...(t.system ? JSON.parse(JSON.stringify(t.system)) : {}),
                tier: Number(src.tier) || 1,
                requirement: src.requirement || "",
                benefit: src.benefit || "",
                notes: src.notes || "",
                aptitudes: Array.isArray(src.aptitudes) ? [...src.aptitudes] : [],
                specialization: src.specialization || ""
              }
            };
          });
        }
        return cachedTalentLib;
      }
      return [];
    };
    for (const pRow of appliedPaths) {
      const res = await grantPathGifts(actor, pRow, safePackDocs);
      grantedSkills += res?.skills || 0;
      talents += res?.talents || 0;
      traits += res?.traits || 0;
    }
  }

  // Ждём отложенные хуки талантов (Sound Constitution) ДО _grantCreationNavigatorHouse (bloatedBody +5 Ран).
  await flushTalentHookQueue(actor);
  const houseResult = house ? await sheet._grantCreationNavigatorHouse(house, houseMutationKey) : { mutations: 0, traits: 0, corruption: 0 };
  traits += houseResult.traits;

  traits += await applyCreationLoyalistOrigin(sheet, ctx);

  const gearCtx = {
    race, past, sub, arch, archKey, subKey: subraceKey, align: ctx.alignment || "",
    isAstartes: raceKey === "astartes",
    legion: geneSeed?.legion || "",
    cultLegion: geneSeed?.cultureLegion || geneSeed?.legion || "",
    chapter: geneSeed?.chapter || "",
    hasFaith: Boolean(faith?.key || tradition || Number(actor.system?.faithPoints?.max) > 0),
    raceKey, ynnariPast, harlequinPast,
    harlequinMasque: aeldariOrigin?.harlequinMasque || actor.system.harlequinMasque || "",
    aeldariOrigin,
    talents: actor.items.filter(i => i.type === "talent").map(i => i.name),
    actorItems: [...actor.items]
  };
  let gearN = await sheet._grantCreationGear({
    ...gearCtx,
    extraOriginGear: aelBundle?.extraOriginGear || [],
    upgradeStartGearQuality: aelBundle?.upgradeStartGearQuality || null,
    upgradeStartWeaponsQuality: aelBundle?.upgradeStartWeaponsQuality || null,
    gearPicks, gearLibraryPicks, gearExchanges
  });
  const scopedFlat = (scopedGp && typeof scopedGp === "object")
    ? Object.values(scopedGp).flat().filter(Boolean)
    : [];
  if (Array.isArray(gearPointPicks) && gearPointPicks.length) {
    gearN += await sheet._grantGearPoints(gearPointPicks, gearCtx);
  }
  if (scopedFlat.length) gearN += await sheet._grantGearPoints(scopedFlat, gearCtx);
  if (Array.isArray(gearUpgrades) && gearUpgrades.length) gearN += await sheet._grantCreationUpgrades(gearUpgrades);

  return { traits, implants, talents, psychicPowers, techPowers, navigatorPowers, prayers, miracles, grantedSkills, houseResult, gearN };
}
