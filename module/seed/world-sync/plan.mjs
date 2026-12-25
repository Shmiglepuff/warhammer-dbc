// module/seed/world-sync/plan.mjs
// Чистое планирование обновлений актёра (элитные архетипы, техника, встроенные предметы).

import { CHARACTERISTICS } from "../../constants/characteristics.mjs";
import { eliteEmblemPath } from "../../constants/elite-icons.mjs";
import { isManagedImg } from "../../constants/item-icons.mjs";
import { actorEliteEntries, formatEliteSummary } from "../../helpers/elites.mjs";
import {
  NS,
  CHAR_MAP,
  ELITE_RENAMES,
  TRAIT_FX0,
  TRAIT_SYSTEM_RESET,
  VEHICLE_ACTOR_META_KEYS,
  VEHICLE_DAEMON_SHELL_STATIC_KEYS
} from "./config.mjs";
import {
  normSyncName,
  enHalf,
  ruHalf,
  deepEqual,
  cloneVal,
  getFlagSafe,
  splitTopLevel,
  parseEliteCharParts
} from "./utils.mjs";
import { resolveCanonicalItem, diffItemPatch, canonicalEffectsFor } from "./match-diff.mjs";

function computeUpdatedMarkerBonuses(charParts, prevBonuses = []) {
  const usedPrev = new Set();
  const charOnly = charParts.filter(p => p.kind === "char");
  // Сначала бронируем совпадения для фиксированных (однозначных) бонусов,
  // чтобы выбор «X или Y» / «любой характеристики» не перехватил чужой слот.
  for (const p of charOnly) {
    if (p.stats.length !== 1) continue;
    for (let i = 0; i < prevBonuses.length; i++) {
      if (usedPrev.has(i)) continue;
      if (prevBonuses[i]?.stat === p.stats[0]) { usedPrev.add(i); break; }
    }
  }
  const out = [];
  for (const p of charOnly) {
    const val = p.sign * p.amount;
    if (p.stats.length === 1) {
      out.push({ stat: p.stats[0], value: val });
      continue;
    }
    // Выбор «X или Y» / «любой характеристики»: сохраняем ранее выбранную игроком характеристику!
    let picked = null;
    for (let i = 0; i < prevBonuses.length; i++) {
      if (usedPrev.has(i)) continue;
      if (p.stats.includes(prevBonuses[i]?.stat)) {
        picked = prevBonuses[i].stat;
        usedPrev.add(i);
        break;
      }
    }
    out.push({ stat: picked || p.stats[0], value: val });
  }
  return out;
}

function matchEliteTraitToCanonical(item, wantTraits) {
  const nk = normSyncName(item.name);
  const ek = enHalf(item.name);
  const rk = ruHalf(item.name);
  return wantTraits.find(t => normSyncName(t.name) === nk)
    || (ek ? wantTraits.find(t => enHalf(t.name) === ek) : null)
    || (rk ? wantTraits.find(t => ruHalf(t.name) === rk) : null)
    || null;
}

const FEAR_TRAIT = /^(?:Fear|Страх)(?![\p{L}\p{N}_])/iu;

function isFixedFreeTraitName(item, freeTokens) {
  const nk = normSyncName(item.name);
  const ek = enHalf(item.name);
  for (const tok of freeTokens) {
    const base = tok.replace(/\s*\([^)]*\)\s*$/, "").trim();
    if (FEAR_TRAIT.test(base) && FEAR_TRAIT.test(item.name)) return true;
    const bn = normSyncName(base);
    if (bn && (nk.startsWith(bn) || ek === bn || ek.startsWith(bn))) return true;
  }
  return false;
}

function resolveCanonicalVehicle(actor, catalog) {
  const vb = catalog?.vehicles;
  if (!actor || !vb?.list?.length) return null;
  const pickUnique = (arr) => (Array.isArray(arr) && arr.length === 1 ? arr[0] : null);
  const nk = normSyncName(actor.name || "");
  if (nk) {
    const hit = pickUnique(vb.exact.get(nk));
    if (hit) return hit;
  }
  const ek = enHalf(actor.name || "");
  if (ek) {
    const hit = pickUnique(vb.en.get(ek));
    if (hit) return hit;
  }
  const rk = ruHalf(actor.name || "");
  if (rk) {
    const hit = pickUnique(vb.ru.get(rk));
    if (hit) return hit;
  }
  const ck = normSyncName(actor.system?.vehicleClass || "");
  if (ck) {
    const hit = pickUnique(vb.cls.get(ck));
    if (hit) return hit;
  }
  return null;
}

function mergeToggleableEntries(curList, wantList) {
  const curArr = Array.isArray(curList) ? curList : [];
  const activeById = new Map();
  const activeByName = new Map();
  for (const co of curArr) {
    if (!co || typeof co !== "object") continue;
    if (co.id) activeById.set(String(co.id), Boolean(co.active));
    if (co.name) activeByName.set(normSyncName(co.name), Boolean(co.active));
  }
  return wantList.map(wo => {
    const cloned = cloneVal(wo);
    if (wo?.id && activeById.has(String(wo.id))) {
      cloned.active = activeById.get(String(wo.id));
    } else if (wo?.name && activeByName.has(normSyncName(wo.name))) {
      cloned.active = activeByName.get(normSyncName(wo.name));
    } else {
      cloned.active = Boolean(wo?.active);
    }
    return cloned;
  });
}

function planVehicleMetadata(actor, catalog, actorPatch, stats) {
  const canonVeh = resolveCanonicalVehicle(actor, catalog);
  if (!canonVeh?.system) return;
  const curSys = actor.system || {};
  const wantSys = canonVeh.system;
  let vehChanged = false;
  for (const k of VEHICLE_ACTOR_META_KEYS) {
    if (wantSys[k] === undefined) continue;
    if (!deepEqual(curSys[k], wantSys[k])) {
      actorPatch[`system.${k}`] = cloneVal(wantSys[k]);
      vehChanged = true;
    }
  }
  if (Array.isArray(wantSys.options)) {
    const mergedOpts = mergeToggleableEntries(curSys.options, wantSys.options);
    if (!deepEqual(Array.isArray(curSys.options) ? curSys.options : [], mergedOpts)) {
      actorPatch["system.options"] = mergedOpts;
      vehChanged = true;
    }
  }
  if (Array.isArray(wantSys.variants)) {
    const mergedVars = mergeToggleableEntries(curSys.variants, wantSys.variants);
    if (!deepEqual(Array.isArray(curSys.variants) ? curSys.variants : [], mergedVars)) {
      actorPatch["system.variants"] = mergedVars;
      vehChanged = true;
    }
  }
  if (wantSys.daemonShell && typeof wantSys.daemonShell === "object") {
    const curDS = curSys.daemonShell || {};
    const wantDS = wantSys.daemonShell;
    for (const dk of VEHICLE_DAEMON_SHELL_STATIC_KEYS) {
      if (wantDS[dk] === undefined) continue;
      if (!deepEqual(curDS[dk], wantDS[dk])) {
        actorPatch[`system.daemonShell.${dk}`] = cloneVal(wantDS[dk]);
        vehChanged = true;
      }
    }
  }
  if (vehChanged) stats.vehiclesSynced = 1;
}

function planEliteSync(actor, catalog, items, { actorPatch, mergeItemUpdate, itemCreates, deleteIds, handledEliteTraitIds, stats }) {
  const rawEntries = actorEliteEntries(actor);
  if (!rawEntries.length) return;

  let eliteListChanged = false;
  const nextEntries = rawEntries.map(e => {
    const renamed = ELITE_RENAMES[normSyncName(e.name)];
    if (renamed && renamed !== e.name) {
      eliteListChanged = true;
      return { ...e, name: renamed, _prevName: e.name };
    }
    return { ...e, _prevName: e.name };
  });

  if (eliteListChanged) {
    const cleanList = nextEntries.map(({ name, xp, order }) => ({ name, xp, order }));
    actorPatch["system.eliteArchetypes"] = cleanList;
    actorPatch["system.eliteArchetype"] = formatEliteSummary(cleanList);
  }

  let totalWoundsDelta = 0;

  for (const eEntry of nextEntries) {
    const arch = catalog.elitesByName.get(normSyncName(eEntry.name));
    if (!arch) continue;

    const prevName = eEntry._prevName;
    const newName = arch.name;
    const nameVariants = new Set([normSyncName(prevName), normSyncName(newName)]);
    let thisEliteTouched = prevName !== newName;

    // Переименовать флаг eliteGrant на всех предметах переименованного архетипа.
    if (prevName !== newName) {
      for (const it of items) {
        if (getFlagSafe(it, "lockSync") === true) continue;
        const g = getFlagSafe(it, "eliteGrant");
        if (g && normSyncName(g) === normSyncName(prevName)) {
          mergeItemUpdate({ _id: it.id ?? it._id, [`flags.${NS}.eliteGrant`]: newName });
        }
      }
    }

    // 1a. Маркер-трейт «Элитный архетип: <name>».
    const marker = items.find(it => {
      if (it.type !== "trait") return false;
      if (getFlagSafe(it, "lockSync") === true) return false;
      const mk = getFlagSafe(it, "eliteMarker");
      const gr = getFlagSafe(it, "eliteGrant");
      if (mk && gr && nameVariants.has(normSyncName(gr))) return true;
      const nm = normSyncName(it.name);
      return nm === normSyncName(`Элитный архетип: ${prevName}`)
        || nm === normSyncName(`Элитный архетип: ${newName}`);
    });

    if (marker) {
      handledEliteTraitIds.add(marker.id ?? marker._id);
      const charParts = parseEliteCharParts(arch.charBonus);
      const wantBonuses = computeUpdatedMarkerBonuses(charParts, marker.system?.effects?.charValueBonuses || []);
      const wantBenefit = [
        arch.charBonus && `Характеристики: ${arch.charBonus}`,
        arch.gear && `Снаряжение: ${arch.gear}`,
        arch.note
      ].filter(Boolean).join(". ");
      const wantImg = eliteEmblemPath(arch);
      const wantMarkerName = `Элитный архетип: ${newName}`;

      const mkUpd = { _id: marker.id ?? marker._id };
      if (marker.name !== wantMarkerName) mkUpd.name = wantMarkerName;
      if (wantImg && marker.img !== wantImg && isManagedImg(marker.img)) mkUpd.img = wantImg;
      if ((marker.system?.benefit ?? "") !== wantBenefit) mkUpd["system.benefit"] = wantBenefit;
      if (!deepEqual(marker.system?.effects?.charValueBonuses ?? [], wantBonuses)) {
        mkUpd["system.effects.charValueBonuses"] = wantBonuses;
      }

      const oldMkFlag = getFlagSafe(marker, "eliteMarker");
      if (oldMkFlag && typeof oldMkFlag === "object") {
        const wantWounds = charParts
          .filter(p => p.kind === "wounds")
          .reduce((acc, p) => acc + p.sign * p.amount, 0);
        const oldWounds = Number(oldMkFlag.wounds) || 0;
        if (wantWounds !== oldWounds) {
          totalWoundsDelta += (wantWounds - oldWounds);
          mkUpd[`flags.${NS}.eliteMarker`] = { ...oldMkFlag, wounds: wantWounds };
        }
      }

      if (Object.keys(mkUpd).length > 1) {
        mergeItemUpdate(mkUpd);
        stats.markerUpdated++;
        thisEliteTouched = true;
      }
    }

    // 1b. Особые трейты элитного архетипа (entry.traits).
    const wantTraits = catalog.eliteTraitsByElite.get(normSyncName(newName)) || [];
    const obsoleteSet = catalog.obsoleteEliteTraitsByElite.get(normSyncName(newName)) || new Set();
    const freeTokens = splitTopLevel(arch.freeTraits || "");

    const actorEliteTraits = items.filter(it => {
      if (it.type !== "trait") return false;
      if (handledEliteTraitIds.has(it.id ?? it._id)) return false;
      if (getFlagSafe(it, "lockSync") === true) return false;
      const gr = normSyncName(getFlagSafe(it, "eliteGrant") || "");
      const src = normSyncName(it.system?.source || "");
      return (gr && nameVariants.has(gr))
        || src === normSyncName(`Элитный архетип: ${prevName}`)
        || src === normSyncName(`Элитный архетип: ${newName}`);
    });

    const matchedCanonical = new Set();
    const unmatchedOwnedSpecial = [];

    for (const it of actorEliteTraits) {
      const hit = matchEliteTraitToCanonical(it, wantTraits);
      if (hit && !matchedCanonical.has(hit)) {
        matchedCanonical.add(hit);
        handledEliteTraitIds.add(it.id ?? it._id);
        const res = diffItemPatch(it, hit, { renameName: true });
        if (res) {
          mergeItemUpdate(res.upd);
          stats.eliteTraitsUpdated++;
          thisEliteTouched = true;
        }
        continue;
      }

      const src = normSyncName(it.system?.source || "");
      const isSpecialSource = src === normSyncName(`Элитный архетип: ${prevName}`)
        || src === normSyncName(`Элитный архетип: ${newName}`);
      const isExplicitObsolete = obsoleteSet.has(normSyncName(it.name));
      if ((isSpecialSource || isExplicitObsolete) && !isFixedFreeTraitName(it, freeTokens)) {
        unmatchedOwnedSpecial.push(it);
      }
    }

    const missingTraits = [];
    for (const wt of wantTraits) {
      if (matchedCanonical.has(wt)) continue;
      const loose = items.find(it =>
        it.type === "trait"
        && !handledEliteTraitIds.has(it.id ?? it._id)
        && !deleteIds.has(it.id ?? it._id)
        && (normSyncName(it.name) === normSyncName(wt.name) || (enHalf(it.name) && enHalf(it.name) === enHalf(wt.name)))
      );
      if (loose) {
        if (getFlagSafe(loose, "lockSync") !== true) {
          handledEliteTraitIds.add(loose.id ?? loose._id);
          const res = diffItemPatch(loose, wt, { renameName: true });
          if (res) {
            mergeItemUpdate(res.upd);
            stats.eliteTraitsUpdated++;
            thisEliteTouched = true;
          }
        }
        continue;
      }
      missingTraits.push(wt);
    }

    // Атомарная замена 1-в-1 (устаревший спец-трейт → новый).
    while (unmatchedOwnedSpecial.length && missingTraits.length) {
      const oldIt = unmatchedOwnedSpecial.shift();
      const newTr = missingTraits.shift();
      const oldId = oldIt.id ?? oldIt._id;
      handledEliteTraitIds.add(oldId);
      const newSys = cloneVal(newTr.system || {});
      const resetSystem = {
        ...cloneVal(TRAIT_SYSTEM_RESET),
        ...newSys,
        effects: canonicalEffectsFor("trait", newSys.effects) || {
          ...cloneVal(TRAIT_FX0),
          ...(newSys.effects && typeof newSys.effects === "object" ? newSys.effects : {})
        }
      };
      mergeItemUpdate({
        _id: oldId,
        name: newTr.name,
        img: newTr.img || eliteEmblemPath(arch),
        system: resetSystem,
        [`flags.${NS}.eliteGrant`]: newName
      });
      stats.eliteTraitsUpdated++;
      thisEliteTouched = true;
    }

    for (const oldIt of unmatchedOwnedSpecial) {
      const id = oldIt.id ?? oldIt._id;
      handledEliteTraitIds.add(id);
      deleteIds.add(id);
      stats.eliteTraitsRemoved++;
      thisEliteTouched = true;
    }
    for (const newTr of missingTraits) {
      itemCreates.push({
        name: newTr.name,
        type: "trait",
        img: newTr.img || eliteEmblemPath(arch),
        system: cloneVal(newTr.system),
        flags: { [NS]: { eliteGrant: newName } }
      });
      stats.eliteTraitsAdded++;
      thisEliteTouched = true;
    }

    // 1c. Фиксированные Unnatural X (+N) и Fear (N) из freeTraits (обновляем рейтинг, если изменился в книге).
    for (const rawTok of freeTokens) {
      if (/\s+или\s+/i.test(rawTok)) continue;
      const fm = rawTok.match(/^(?:Fear|Страх)\s*\(\+?(\d+)\)$/i);
      if (fm) {
        const wantFear = Number(fm[1]) || 0;
        const ex = items.find(it =>
          it.type === "trait"
          && !handledEliteTraitIds.has(it.id ?? it._id)
          && getFlagSafe(it, "lockSync") !== true
          && nameVariants.has(normSyncName(getFlagSafe(it, "eliteGrant") || ""))
          && FEAR_TRAIT.test(it.name || "")
        );
        const curFear = Number(ex?.system?.effects?.fearRating) || Number(ex?.system?.rating) || 0;
        if (ex && wantFear > 0 && curFear !== wantFear) {
          handledEliteTraitIds.add(ex.id ?? ex._id);
          mergeItemUpdate({
            _id: ex.id ?? ex._id,
            name: `Fear (${wantFear}) / Страх (${wantFear})`,
            "system.hasRating": true,
            "system.rating": wantFear,
            "system.effects.fearRating": wantFear
          });
          stats.eliteTraitsUpdated++;
          thisEliteTouched = true;
        }
        continue;
      }
      const m = rawTok.match(/^Unnatural\s+(\S+)\s*\(\+?(\d+)\)$/i);
      if (!m || !CHAR_MAP[m[1]]) continue;
      const statKey = CHAR_MAP[m[1]];
      const wantVal = Number(m[2]) || 0;
      const ex = items.find(it =>
        it.type === "trait"
        && !handledEliteTraitIds.has(it.id ?? it._id)
        && getFlagSafe(it, "lockSync") !== true
        && nameVariants.has(normSyncName(getFlagSafe(it, "eliteGrant") || ""))
        && it.system?.effects?.charBonusStat === statKey
        && /^Unnatural\s+/i.test(it.name || "")
      );
      if (ex && Number(ex.system?.effects?.charBonusValue) !== wantVal) {
        handledEliteTraitIds.add(ex.id ?? ex._id);
        const abbr = CHARACTERISTICS[statKey]?.abbr || m[1];
        const label = CHARACTERISTICS[statKey]?.label || m[1];
        mergeItemUpdate({
          _id: ex.id ?? ex._id,
          name: `Unnatural ${m[1]} (+${wantVal}) / Сверхъест. ${label}`,
          "system.benefit": `+${wantVal} к бонусу ${abbr} (Unnatural).`,
          "system.effects.charBonusValue": wantVal
        });
        stats.eliteTraitsUpdated++;
        thisEliteTouched = true;
      }
    }

    if (thisEliteTouched) stats.elitesSynced++;
  }

  if (totalWoundsDelta !== 0) {
    const curBaseMax = Number(actor._source?.system?.wounds?.max ?? actor.system?.wounds?.max) || 0;
    const curVal = Number(actor.system?.wounds?.value) || 0;
    const nextBaseMax = Math.max(0, curBaseMax + totalWoundsDelta);
    const derivedMax = nextBaseMax + (Number(actor.system?.woundsBonusTotal) || 0);
    const nextVal = Math.max(0, Math.min(derivedMax, curVal + totalWoundsDelta));
    actorPatch["system.wounds.max"] = nextBaseMax;
    actorPatch["system.wounds.value"] = nextVal;
    stats.woundsDelta = totalWoundsDelta;
  }
}

/**
 * Спланировать все обновления одного актёра (чистая функция, без записей в БД).
 * Возвращает { actorPatch, itemUpdates, itemCreates, itemDeletes, stats }.
 */
export function planActorSync(actor, catalog, { syncItems = true, syncElites = true } = {}) {
  const stats = {
    itemsUpdated: 0,
    itemsRenamed: 0,
    vehiclesSynced: 0,
    elitesSynced: 0,
    eliteTraitsAdded: 0,
    eliteTraitsUpdated: 0,
    eliteTraitsRemoved: 0,
    markerUpdated: 0,
    woundsDelta: 0,
    skippedLocked: 0
  };
  const empty = { actorPatch: {}, itemUpdates: [], itemCreates: [], itemDeletes: [], stats };
  if (!actor || !catalog) return empty;
  if (getFlagSafe(actor, "lockSync") === true) {
    stats.skippedLocked++;
    return empty;
  }

  const actorPatch = {};
  const updatesById = new Map();
  const itemCreates = [];
  const deleteIds = new Set();
  const items = Array.isArray(actor.items) ? actor.items : [...(actor.items?.values?.() ?? [])];
  const actorType = actor.type || "character";

  const mergeItemUpdate = (patch) => {
    if (!patch?._id) return;
    const prev = updatesById.get(patch._id) || { _id: patch._id };
    Object.assign(prev, patch);
    updatesById.set(patch._id, prev);
  };

  const handledEliteTraitIds = new Set();

  // 0. Очистка фантомных склонностей (leadership / inf — не существуют в книге).
  if (actorType === "character" && Array.isArray(actor.system?.aptitudes) && actor.system.aptitudes.length) {
    const PHANTOM_APT = /^(?:leadership|лидерство|inf|влияние(?:\s*\(inf\))?|influence)$/i;
    const cleaned = actor.system.aptitudes.filter(a => !PHANTOM_APT.test(String(a || "").trim()));
    if (cleaned.length !== actor.system.aptitudes.length) {
      actorPatch["system.aptitudes"] = cleaned;
    }
  }

  // 0b. Неразрушающая синхронизация метаданных Actor.vehicle из библиотеки.
  if (actorType === "vehicle" && catalog.vehicles) {
    planVehicleMetadata(actor, catalog, actorPatch, stats);
  }

  // 1. Синхронизация Элитных Архетипов (только character).
  if (syncElites && actorType === "character") {
    planEliteSync(actor, catalog, items, {
      actorPatch, mergeItemUpdate, itemCreates, deleteIds, handledEliteTraitIds, stats
    });
  }

  // 2. Синхронизация всех встроенных предметов актёра.
  if (syncItems) {
    for (const item of items) {
      const id = item.id ?? item._id;
      if (handledEliteTraitIds.has(id) || deleteIds.has(id)) continue;
      if (getFlagSafe(item, "lockSync") === true) {
        stats.skippedLocked++;
        continue;
      }
      const match = resolveCanonicalItem(item, catalog, { actorType });
      if (!match) continue;
      const res = diffItemPatch(item, match.canonical, { renameName: match.renamed });
      if (!res) continue;
      mergeItemUpdate(res.upd);
      stats.itemsUpdated++;
      if (res.renamed) stats.itemsRenamed++;
    }
  }

  const itemUpdates = [...updatesById.values()].filter(u => Object.keys(u).length > 1);
  const itemDeletes = [...deleteIds];

  return { actorPatch, itemUpdates, itemCreates, itemDeletes, stats };
}
