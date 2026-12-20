// module/sheets/character/subrace-apply.mjs
// Автоматическое применение и снятие бонусов субрасы (Примарис, Чистокровный и др.)
// при выборе/смене субрасы прямо на листе персонажа (без повторного прогона Мастера).

import { CHARACTERISTICS } from "../../constants/characteristics.mjs";
import { SUBRACE_DATA } from "../../constants/races.mjs";
import { actorItemsArray } from "../../helpers/utils.mjs";

const NS = "warhammer-dbc";

const RE_LEGACY_PRIMARIS_OBSOLETE = /Сухожильные Катушки|Велизарианская Печь/i;
const RE_LEGACY_PRIMARIS_ANY = /Sinew Coils|Витые Жилы|Сухожильные Катушки|Magnificat|Магнификат|Belisarian Furnace|Велизариево Горнило|Велизарианская Печь/i;
const RE_DARK_SIGHT = /Dark Sight|Тёмное Зрение/i;
const PURE_SEEDED_DARK_SIGHT_BENEFIT = "Оккулоб Повелителей Ночи (Чистокровный — Плоть от плоти примарха): видит во тьме; зрение во тьме +20, в полутьме +10; без штрафа на ярком свету, защищает от ослепления.";

function getFlagSafe(doc, scope, key) {
  if (!doc) return undefined;
  if (typeof doc.getFlag === "function") return doc.getFlag(scope, key);
  return doc.flags?.[scope]?.[key];
}

function normTraitKey(name) {
  const s = String(name || "").trim().toLowerCase();
  if (!s) return "";
  return s.split("/")[0].replace(/\s*\([^)]*\)\s*$/, "").trim();
}

function itemMatchesTraitDef(item, def) {
  if (!item || item.type !== "trait" || !def?.name) return false;
  const iFull = String(item.name || "").trim().toLowerCase();
  const dFull = String(def.name || "").trim().toLowerCase();
  if (iFull === dFull) return true;
  const iKey = normTraitKey(iFull);
  const dKey = normTraitKey(dFull);
  return Boolean(iKey && dKey && iKey === dKey);
}

/**
 * Нуждается ли выбранная на листе субраса в применении (напр. выбрана ранее до этого патча,
 * когда смена селекта не выдавала черты/бонусы).
 */
export function subraceNeedsApply(actor) {
  const key = String(actor?.system?.subrace || "").trim();
  const sub = SUBRACE_DATA[key];
  if (!sub) return false;
  const items = actorItemsArray(actor);
  if (Array.isArray(sub.traits) && sub.traits.length) {
    for (const tr of sub.traits) {
      if (!items.some(i => itemMatchesTraitDef(i, tr))) return true;
    }
  }
  const hasCharMods = sub.charMods && Object.keys(sub.charMods).length > 0;
  if (hasCharMods && !getFlagSafe(actor, NS, "subraceCharMods") && !getFlagSafe(actor, NS, "setupDone")) {
    const anyBasePositive = Object.keys(sub.charMods).some(k => {
      const b = Number(actor?._source?.system?.characteristics?.[k]?.base ?? actor?.system?.characteristics?.[k]?.base) || 0;
      return b > 0;
    });
    if (anyBasePositive) return true;
  }
  return false;
}

/**
 * Чистый план перехода субрасы `prevKey -> nextKey` (Node-тестируемый, без побочных эффектов).
 */
export function planSubraceTransition(actor, prevKey = "", nextKey = "") {
  const prev = String(prevKey || "").trim();
  const next = String(nextKey || "").trim();
  const prevSub = SUBRACE_DATA[prev] || null;
  const nextSub = SUBRACE_DATA[next] || null;
  const items = actorItemsArray(actor);

  const removeSet = new Set();

  // 1. При уходе с прежней субрасы удаляем её выданные черты.
  if (prev && prev !== next) {
    for (const it of items) {
      if (it.type !== "trait") continue;
      const grantFlag = getFlagSafe(it, NS, "subraceGrant");
      const matchesGrant = grantFlag === prev;
      const matchesDef = prevSub?.traits?.some(tr => itemMatchesTraitDef(it, tr));
      const matchesLegacyPrim = prev === "primaris" && RE_LEGACY_PRIMARIS_ANY.test(String(it.name || ""));
      if (matchesGrant || matchesDef || matchesLegacyPrim) {
        if (it.id) removeSet.add(it.id);
      }
    }
  }

  // 2. Обновление устаревших имён/эффектов Примарис.
  if (next === "primaris") {
    for (const it of items) {
      if (it.type !== "trait") continue;
      const nm = String(it.name || "");
      const isOldPrim = RE_LEGACY_PRIMARIS_OBSOLETE.test(nm)
        || (/^Magnificat\b|Магнификат/i.test(nm) && Number(it.system?.effects?.woundsBonus) === 3);
      if (isOldPrim && it.id) removeSet.add(it.id);
    }
  }

  // 3. Черты базовой расы, исключаемые новой субрасой (removesTraits).
  if (Array.isArray(nextSub?.removesTraits) && nextSub.removesTraits.length) {
    const lows = nextSub.removesTraits.map(r => String(r || "").trim().toLowerCase()).filter(Boolean);
    for (const it of items) {
      if (it.type !== "trait") continue;
      const nm = String(it.name || "").trim().toLowerCase();
      if (lows.some(rm => nm.startsWith(rm)) && it.id) removeSet.add(it.id);
    }
  }

  const keptItems = items.filter(it => !removeSet.has(it.id));

  // 4. Недостающие черты новой субрасы (пропускаем только уже выданные этой же субрасой,
  //    чтобы рейтинговые/накладывающиеся черты вроде Unnatural не терялись из-за совпадения с базовой расой).
  const isRatedTraitDef = (tr) => {
    const fx = tr?.effects || {};
    return Boolean(
      tr?.hasRating
      || Number(tr?.rating) > 0
      || Number(fx.charBonusValue) > 0
      || Number(fx.armourAll) > 0
      || Number(fx.naturalArmour) > 0
      || Number(fx.fearRating) > 0
      || Number(fx.woundsBonus) > 0
      || Number(fx.sizeMod) !== 0
    );
  };
  const traitsToCreate = [];
  if (nextSub && Array.isArray(nextSub.traits)) {
    for (const tr of nextSub.traits) {
      if (!tr?.name) continue;
      const alreadyFromSub = keptItems.some(it => {
        if (!itemMatchesTraitDef(it, tr)) return false;
        const fromThisSub = getFlagSafe(it, NS, "subraceGrant") === next
          || String(it.system?.source || "").trim() === String(nextSub.label || next).trim();
        if (fromThisSub) return true;
        return !isRatedTraitDef(tr) && String(it.name || "").trim().toLowerCase() === String(tr.name || "").trim().toLowerCase();
      });
      if (alreadyFromSub) continue;
      const fx = tr.effects || {};
      traitsToCreate.push({
        name: tr.name,
        type: "trait",
        img: "icons/svg/upgrade.svg",
        system: {
          benefit: tr.benefit || "",
          rating: Number(tr.rating) || 0,
          hasRating: Boolean(tr.hasRating),
          effects: {
            ...fx,
            charBonusStat: fx.charBonusStat || "",
            charBonusValue: Number(fx.charBonusValue) || 0,
            charBonuses: Array.isArray(fx.charBonuses) ? fx.charBonuses.map(b => ({ ...b })) : [],
            armourAll: Number(fx.armourAll) || 0,
            naturalArmour: Number(fx.naturalArmour) || 0,
            fearRating: Number(fx.fearRating) || 0,
            sizeMod: Number(fx.sizeMod) || 0,
            woundsBonus: Number(fx.woundsBonus) || 0
          },
          source: nextSub.label || next
        },
        flags: { [NS]: { subraceGrant: next } }
      });
    }
  }

  // 5. Модификаторы базовых характеристик (sub.charMods):
  //    аккуратно откатываем ранее применённый флаг и накладываем новый только на заполненные базы (> 0).
  const actorUpdates = {};
  const prevAppliedMods = getFlagSafe(actor, NS, "subraceCharMods");
  const prevModsObj = (prevAppliedMods && typeof prevAppliedMods === "object") ? prevAppliedMods : null;
  const sameSubForce = prev === next;
  const appliedCharDelta = {};

  if (!sameSubForce || !prevModsObj) {
    const statKeys = new Set([
      ...Object.keys(prevModsObj || {}),
      ...Object.keys(nextSub?.charMods || {})
    ]);
    const nextAppliedMods = {};
    for (const k of statKeys) {
      const curBase = Number(
        actor?._source?.system?.characteristics?.[k]?.base
        ?? actor?.system?.characteristics?.[k]?.base
      ) || 0;
      const undo = (!sameSubForce && prevModsObj) ? (Number(prevModsObj[k]) || 0) : 0;
      const rawAfterUndo = curBase - undo;
      const wantAdd = Number(nextSub?.charMods?.[k]) || 0;
      // Не пишем модификатор в пустую (0) характеристику нового листа, чтобы Мастер создания не пропустил её.
      const effAdd = (rawAfterUndo > 0 && wantAdd !== 0) ? wantAdd : 0;
      const finalBase = (rawAfterUndo > 0 || undo !== 0) ? Math.max(0, rawAfterUndo + effAdd) : curBase;
      if (finalBase !== curBase) {
        actorUpdates[`system.characteristics.${k}.base`] = finalBase;
        appliedCharDelta[k] = finalBase - curBase;
      }
      if (effAdd !== 0) nextAppliedMods[k] = effAdd;
    }
    if (Object.keys(nextAppliedMods).length) {
      actorUpdates[`flags.${NS}.subraceCharMods`] = nextAppliedMods;
    } else if (prevModsObj) {
      actorUpdates[`flags.${NS}.-=subraceCharMods`] = null;
    }
  }

  // 6. Стоимость субрасы в опыте (spentOther + флаг subraceXpCost).
  // Кабал Умирающего Солнца освобождает Кабалита от стоимости Истиннорождённого (1500 XP → 0).
  const prevXp = Number(getFlagSafe(actor, NS, "subraceXpCost")) || 0;
  const waiveTrueborn = next === "truebornDrukhari"
    && String(actor?.system?.drukhariFaction || "") === "kab_umirayushchego_solnca"
    && /кабалит|kabalite/i.test(String(actor?.system?.archetype || ""));
  const nextXp = waiveTrueborn ? 0 : Math.max(0, Number(nextSub?.cost) || 0);
  if (nextXp !== prevXp) {
    const curOther = Number(
      actor?._source?.system?.experience?.spentOther
      ?? actor?.system?.experience?.spentOther
    ) || 0;
    actorUpdates["system.experience.spentOther"] = Math.max(0, curOther - prevXp + nextXp);
    actorUpdates[`flags.${NS}.subraceXpCost`] = nextXp;
    actorUpdates[`flags.${NS}.subraceXpLabel`] = nextXp > 0 ? (nextSub?.label || next) : "";
  }

  // 7. Псайкерские флаги для псайкерских субрас (напр. Серый Человек).
  if (next === "grayman" || nextSub?.isPsyker) {
    const minPr = Number(nextSub?.psyRating) || 1;
    actorUpdates["system.isPsyker"] = true;
    actorUpdates["system.psyker.class"] = nextSub?.psyClass || "bound";
    actorUpdates["system.psyker.rating"] = Math.max(Number(actor?.system?.psyker?.rating) || 0, minPr);
  }

  // 8. Обновление описания Dark Sight у Повелителя Ночи при выборе «Чистокровного».
  const itemUpdates = [];
  if (next === "pureSeeded") {
    for (const it of keptItems) {
      if (it.type === "trait" && RE_DARK_SIGHT.test(String(it.name || "")) && it.id) {
        if (!/без штрафа на ярком свету/i.test(String(it.system?.benefit || ""))) {
          itemUpdates.push({ _id: it.id, "system.benefit": PURE_SEEDED_DARK_SIGHT_BENEFIT });
        }
      }
    }
  }

  return {
    prevKey: prev,
    nextKey: next,
    prevSub,
    nextSub,
    removeTraitIds: [...removeSet],
    traitsToCreate,
    actorUpdates,
    itemUpdates,
    appliedCharDelta,
    xpDelta: nextXp - prevXp,
    talentsToGrant: Array.isArray(nextSub?.talents) ? [...nextSub.talents] : [],
    skillsText: String(nextSub?.skills || "").trim(),
    needsSyncOrgans: actor?.system?.race === "astartes"
  };
}

/**
 * Применяет переход субрасы на живом листе персонажа (черты, характеристики, навыки,
 * таланты, стоимость XP и органы Геносемени Астартес).
 */
export async function applySubraceChange(sheet, prevKey, nextKey) {
  const actor = sheet?.actor;
  if (!actor || !actor.isOwner) return null;
  if (sheet._applyingSubrace) return null;
  sheet._applyingSubrace = true;
  try {
    const plan = planSubraceTransition(actor, prevKey, nextKey);

    if (plan.removeTraitIds.length) {
      await actor.deleteEmbeddedDocuments("Item", plan.removeTraitIds);
    }
    let createdTraits = 0;
    if (plan.traitsToCreate.length) {
      const created = await actor.createEmbeddedDocuments("Item", plan.traitsToCreate);
      createdTraits = created?.length || plan.traitsToCreate.length;
    }
    if (plan.itemUpdates.length) {
      await actor.updateEmbeddedDocuments("Item", plan.itemUpdates);
    }
    if (Object.keys(plan.actorUpdates).length) {
      await actor.update(plan.actorUpdates);
    }

    let grantedTalents = 0;
    if (plan.talentsToGrant.length && typeof sheet._applyStartingTalents === "function") {
      grantedTalents = await sheet._applyStartingTalents(plan.talentsToGrant, plan.nextSub?.label || plan.nextKey);
    }

    let grantedSkills = 0;
    if (plan.skillsText && typeof sheet._grantCreationSkills === "function") {
      grantedSkills = await sheet._grantCreationSkills({ sub: plan.nextSub });
    }

    if (plan.needsSyncOrgans && typeof sheet._syncGeneOrganItems === "function") {
      await sheet._syncGeneOrganItems();
    }

    // Уведомление игроку/ГМу с подробной сводкой изменений.
    if (plan.nextSub) {
      const parts = [];
      const statSummary = Object.entries(plan.appliedCharDelta)
        .filter(([, v]) => v !== 0)
        .map(([k, v]) => `${CHARACTERISTICS[k]?.abbr || k.toUpperCase()} ${v > 0 ? `+${v}` : v}`)
        .join(", ");
      if (statSummary) parts.push(`х-ки: ${statSummary}`);
      if (createdTraits) parts.push(`Черт +${createdTraits}`);
      if (grantedTalents) parts.push(`Талантов +${grantedTalents}`);
      if (grantedSkills) parts.push(`Навыков +${grantedSkills}`);
      if (plan.nextKey === "primaris") parts.push("22 органа Геносемени");
      if (plan.nextSub.cost) parts.push(`цена ${plan.nextSub.cost} XP`);
      const detail = parts.length ? parts.join(" · ") : "бонусы уже применены";
      ui?.notifications?.info?.(`🧬 Субраса «${plan.nextSub.label}»: ${detail}.`);
    } else if (plan.prevSub) {
      ui?.notifications?.info?.(`🧬 Субраса «${plan.prevSub.label}» снята (удалено Черт: ${plan.removeTraitIds.length}).`);
    }

    return { plan, createdTraits, grantedTalents, grantedSkills };
  } catch (err) {
    console.error("warhammer-dbc | applySubraceChange:", err);
    ui?.notifications?.error?.(`Не удалось применить субрасу: ${err?.message || err}`);
    return null;
  } finally {
    sheet._applyingSubrace = false;
  }
}
