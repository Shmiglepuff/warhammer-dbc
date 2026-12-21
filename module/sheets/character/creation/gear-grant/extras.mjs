// module/sheets/character/creation/gear-grant/extras.mjs
// Встроенные модификации силовой брони, бесплатные стартовые улучшения и покупки за Очки Снаряжения.

import { GEAR_NAME_ALIASES, gearNameRu } from "../../../../constants/gear-localization.mjs";
import { ITEM_QUALITY, stampQualityOriginFlags } from "../../../../constants/quality.mjs";
import { SEER_RECORD_TIERS } from "../../../../apps/chargen/constants.mjs";
import { packDocs, packIndex } from "../../../../helpers/pack-cache.mjs";
import { esc } from "../../../../helpers/html.mjs";
import { POWER_ARMOUR_BUILT_INS, creationGearDocAllowed } from "../gear-rules.mjs";
import { LINKED_CUSTODES_WEAPONS, EXTRA_GEAR_ALIASES, normGear, isPairedImplant, cleanGearName } from "./aliases.mjs";

/**
 * Встроенные модификации силовой брони (корбук, стр. 233): Thermal, Foam Sealant,
 * Thrusters, Cooler — ставятся на каждую выданную силовую броню (installedOn).
 * Возвращает число созданных модификаций.
 */
export async function grantPowerArmourBuiltIns(sheet, items = []) {
  const EXCLUDE_RE = /синскин|synskin|силов[а-яё]*\s+сбру|power\s+harness|вратин|врантин|драконья\s+чешуя|dragon\s+scale/i;
  const armours = items.filter(i => {
    if (i?.type !== "armor") return false;
    const nm = String(i.name || "");
    if (EXCLUDE_RE.test(nm)) return false;
    const isPA = i.system?.armorType === "power" || /power\s+armou?r|силов[а-яё]*\s+брон|mk\s*x\s+primaris|доспех\s+аллари|броня\s+эгида/i.test(nm);
    if (!isPA) return false;
    // Идемпотентность: не ставим встроенные моды повторно, если у этой брони они уже есть.
    const alreadyHas = [...(sheet.actor?.items || [])].some(m =>
      m.type === "armorMod" && m.system?.installedOn === i.id
      && (m.getFlag?.("warhammer-dbc", "builtIn") || m.flags?.["warhammer-dbc"]?.builtIn)
    );
    return !alreadyHas;
  });
  if (!armours.length) return 0;
  const pack = game.packs?.get?.("warhammer-dbc.armor-mods");
  if (!pack) return 0;
  const indexEntries = [...(await packIndex(pack.collection))];
  const matchedEntries = POWER_ARMOUR_BUILT_INS
    .map(name => indexEntries.find(e => e.name === name))
    .filter(Boolean);
  const docs = matchedEntries.length
    ? (await Promise.allSettled(matchedEntries.map(entry => pack.getDocument(entry._id))))
      .map(r => r.status === "fulfilled" ? r.value : null)
    : [];
  const data = armours.flatMap(armour => docs.filter(Boolean).map(doc => {
    const d = doc.toObject(); delete d._id; delete d.folder; delete d.sort;
    stampQualityOriginFlags(doc, d);
    d.system = { ...(d.system || {}), installedOn: armour.id, quality: "common" };
    d.flags = { ...(d.flags || {}), "warhammer-dbc": { ...((d.flags || {})["warhammer-dbc"] || {}), creationGear: true, builtIn: true } };
    return d;
  }));
  if (data.length) await sheet.actor.createEmbeddedDocuments("Item", data);
  return data.length;
}

/** Бесплатные модификации стартового снаряжения (Истиннорождённый 6×≤R2, Эшайрр 2×≤R2, Кабал Отсечённых 3×≤R2). */
export async function grantCreationUpgrades(sheet, upgrades = []) {
  if (!Array.isArray(upgrades) || !upgrades.length) return 0;
  const uniquePacks = [...new Set(upgrades.map(u => String(u?.ref || "").split("|")[0]).filter(Boolean))];
  const packMap = new Map(await Promise.all(uniquePacks.map(async pid => [pid, await packDocs(`warhammer-dbc.${pid}`)])));
  const actorItems = [...(sheet.actor.items || [])];
  // Идемпотентность: считаем уже выданные creationUpgrade моды, чтобы повторный прогон их не дублировал.
  const existingUpgCounts = new Map();
  for (const it of actorItems) {
    const isUpg = typeof it.getFlag === "function"
      ? Boolean(it.getFlag("warhammer-dbc", "creationUpgrade"))
      : Boolean(it.flags?.["warhammer-dbc"]?.creationUpgrade);
    if (!isUpg) continue;
    const tgt = typeof it.getFlag === "function"
      ? String(it.getFlag("warhammer-dbc", "upgradeTarget") || "")
      : String(it.flags?.["warhammer-dbc"]?.upgradeTarget || "");
    const uk = `${normGear(it.name)}|${normGear(tgt)}`;
    existingUpgCounts.set(uk, (existingUpgCounts.get(uk) || 0) + 1);
  }
  const data = [];
  for (const upg of upgrades) {
    const [packId, id] = String(upg?.ref || "").split("|");
    const doc = (packMap.get(packId) || []).find(d => d.id === id);
    if (!doc) continue;
    const rawTarget = String(upg.target || "").trim();
    const targetStr = (rawTarget === "__none__" || /^без\s+установки|^в\s+инвентарь/i.test(rawTarget)) ? "" : rawTarget;
    const uk = `${normGear(doc.name)}|${normGear(targetStr)}`;
    const prevUpg = existingUpgCounts.get(uk) || 0;
    if (prevUpg > 0) {
      existingUpgCounts.set(uk, prevUpg - 1);
      continue;
    }
    const d = doc.toObject(); delete d._id; delete d.folder; delete d.sort;
    stampQualityOriginFlags(doc, d);
    const targetCleaned = cleanGearName(targetStr);
    const targetRawKey = normGear(targetCleaned || targetStr);
    const targetCandidates = targetStr ? [
      targetRawKey,
      EXTRA_GEAR_ALIASES[targetRawKey] ? normGear(EXTRA_GEAR_ALIASES[targetRawKey]) : "",
      GEAR_NAME_ALIASES[targetRawKey] ? normGear(GEAR_NAME_ALIASES[targetRawKey]) : "",
      normGear(targetStr)
    ].filter((v, i, a) => v && a.indexOf(v) === i) : [];
    const isPowerSystem = packId === "armour-systems" || d.system?.category === "powerSystem";
    const allowedHost = it => {
      if (doc.type === "weaponMod") return it.type === "weapon";
      if (isPowerSystem) return it.type === "armor" && (["power", "aspect", "drukhari"].includes(it.system?.armorType) || /power\s+armou?r|силов[а-яё]*\s+брон|mk\s*x/i.test(String(it.name || "")));
      if (doc.type === "armorMod") return ["armor", "implant", "cybernetic"].includes(it.type);
      return true;
    };
    // Сначала ищем точное совпадение имени цели (чтобы «Болтер» не ставился на «Комби-Болтер»), затем подстроку.
    const matchItem = targetCandidates.length
      ? (actorItems.find(it => {
          if (!allowedHost(it)) return false;
          const itParts = String(it.name || "").split("/").map(normGear).filter(Boolean);
          const itFull = normGear(it.name);
          return targetCandidates.some(tk => itFull === tk || itParts.includes(tk));
        }) || actorItems.find(it => {
          if (!allowedHost(it)) return false;
          const itFull = normGear(it.name);
          return targetCandidates.some(tk => tk.length > 3 && (itFull.includes(tk) || tk.includes(itFull)));
        }))
      : null;
    const note = matchItem ? `Установлено на: ${gearNameRu(matchItem.name)}` : "";
    d.system = {
      ...(d.system || {}),
      ...(matchItem ? { installedOn: matchItem.id } : {}),
      ...(note ? { description: `${note}${d.system?.description ? `\n\n${d.system.description}` : ""}` } : {})
    };
    d.flags = {
      ...(d.flags || {}),
      "warhammer-dbc": {
        ...((d.flags || {})["warhammer-dbc"] || {}),
        creationGear: true,
        creationUpgrade: true,
        upgradeTarget: targetStr
      }
    };
    data.push(d);
  }
  if (!data.length) return 0;
  await sheet.actor.createEmbeddedDocuments("Item", data);
  return data.length;
}

/**
 * Покупки на Очки Снаряжения (корбук, стр. 23) и целевые пулы ОС: предметы из компендиумов
 * с выбранным качеством плюс записи Психических Сил (Путь Видящих).
 */
export async function grantGearPoints(sheet, picks, gearCtx = null, resolvePackReqKind = null) {
  if (!Array.isArray(picks) || !picks.length) return 0;
  const uniquePacks = [...new Set(picks.map(p => String(p.ref).split("|")[0]).filter(p => p && p !== "seerRecord"))];
  const packMap = new Map(await Promise.all(uniquePacks.map(async pid => [pid, await packDocs(`warhammer-dbc.${pid}`)])));
  const implantCounts = new Map();
  const existingGpCounts = new Map();
  for (const item of sheet.actor.items) {
    if (item.type === "implant" || item.type === "cybernetic") {
      const k = normGear(item.name);
      if (k) implantCounts.set(k, (implantCounts.get(k) || 0) + 1);
    }
    const isGp = typeof item.getFlag === "function"
      ? Boolean(item.getFlag("warhammer-dbc", "gearPoints"))
      : Boolean(item.flags?.["warhammer-dbc"]?.gearPoints);
    if (isGp) {
      const srKey = typeof item.getFlag === "function"
        ? String(item.getFlag("warhammer-dbc", "seerRecord") || "")
        : String(item.flags?.["warhammer-dbc"]?.seerRecord || "");
      const gpKey = srKey
        ? `seer|${srKey}`
        : `${normGear(item.name)}|${item.type === "ammo" ? "common" : (item.system?.quality || "common")}`;
      existingGpCounts.set(gpKey, (existingGpCounts.get(gpKey) || 0) + 1);
    }
  }
  const data = [], names = [], linkedCustodes = [];
  for (const pick of picks) {
    const { ref, quality } = pick;
    const [packId, id] = String(ref).split("|");
    if (packId === "seerRecord") {
      const tier = SEER_RECORD_TIERS.find(t => t.key === id);
      if (!tier) continue;
      const sk = `seer|${tier.key}`;
      if ((existingGpCounts.get(sk) || 0) > 0) { existingGpCounts.set(sk, existingGpCounts.get(sk) - 1); continue; }
      data.push({
        name: tier.name,
        type: "gear",
        img: "icons/svg/scroll.svg",
        system: {
          availability: tier.rarity,
          rarity: tier.rarity,
          quality: "common",
          quantity: 3,
          description: `Записи Психических Сил (Путь Видящих, 3 копии, ${tier.label}).`
        },
        flags: { "warhammer-dbc": { creationGear: true, gearPoints: true, seerRecord: tier.key } }
      });
      names.push(tier.name);
      continue;
    }
    const docs = packMap.get(packId) || [];
    const doc = docs.find(d => d.id === id);
    if (!doc) continue;
    if (gearCtx) {
      const reqKind = typeof resolvePackReqKind === "function"
        ? resolvePackReqKind(packId)
        : (packId === "implants" ? "implant"
          : packId === "armor" ? "armor"
          : packId === "shields" ? "forcefield"
          : packId === "weapons" ? "weapons"
          : packId === "weapon-mods" ? "weaponMod"
          : packId === "armor-mods" ? "armorMod"
          : packId === "armour-systems" ? "system"
          : packId === "chemistry" ? "chemistry"
          : packId === "ammunition" ? "ammo"
          : "gear");
      const checkReq = { kind: reqKind, rarity: pick.maxRarity ?? 4, ...(pick.scopedFilter ? { scopedFilter: pick.scopedFilter } : {}) };
      if (!creationGearDocAllowed(doc, checkReq, gearCtx)) continue;
    }
    const effQuality = doc.type === "ammo" ? "common" : (quality || "common");
    const gpKey = `${normGear(doc.name)}|${effQuality}`;
    if ((existingGpCounts.get(gpKey) || 0) > 0) {
      existingGpCounts.set(gpKey, existingGpCounts.get(gpKey) - 1);
      continue;
    }
    const isImplant = doc.type === "implant" || doc.type === "cybernetic";
    if (isImplant) {
      const k = normGear(doc.name);
      const limit = isPairedImplant(doc) ? 2 : 1;
      const have = implantCounts.get(k) || 0;
      if (have >= limit) continue;
      implantCounts.set(k, have + 1);
    }
    const d = doc.toObject(); delete d._id; delete d.folder; delete d.sort;
    stampQualityOriginFlags(doc, d);
    d.system = { ...(d.system || {}), ...(doc.type !== "ammo" ? { quality: effQuality } : {}) };
    d.flags = { ...(d.flags || {}), "warhammer-dbc": {
      ...((d.flags || {})["warhammer-dbc"] || {}), creationGear: true, gearPoints: true,
      ...(isImplant ? { installed: true } : {}) } };
    data.push(d);
    if (LINKED_CUSTODES_WEAPONS[doc.name]) linkedCustodes.push({ name: LINKED_CUSTODES_WEAPONS[doc.name], quality: effQuality });
    const qLabel = effQuality !== "common" ? (ITEM_QUALITY[effQuality]?.label || effQuality) : "";
    names.push(`${gearNameRu(doc.name)}${qLabel ? ` (${qLabel})` : ""}`);
  }
  if (linkedCustodes.length) {
    const wpDocs = packMap.get("weapons") || await packDocs("warhammer-dbc.weapons");
    for (const lc of linkedCustodes) {
      const ldoc = (wpDocs || []).find(w => normGear(w.name) === normGear(lc.name));
      if (!ldoc) continue;
      const lk = `${normGear(ldoc.name)}|${lc.quality}`;
      const haveLinked = existingGpCounts.get(lk) || 0;
      if (haveLinked > 0) { existingGpCounts.set(lk, haveLinked - 1); continue; }
      const ld = ldoc.toObject(); delete ld._id; delete ld.folder; delete ld.sort;
      stampQualityOriginFlags(ldoc, ld);
      ld.system = { ...(ld.system || {}), quality: lc.quality };
      ld.flags = { ...(ld.flags || {}), "warhammer-dbc": { ...((ld.flags || {})["warhammer-dbc"] || {}), creationGear: true, gearPoints: true } };
      data.push(ld);
    }
  }
  if (!data.length) return 0;
  const made = await sheet.actor.createEmbeddedDocuments("Item", data);
  const builtIn = await sheet._powerArmourBuiltIns(made);
  ChatMessage.create({
    content: `<div class="wh-roll-result"><div class="roll-header">🪙 Очки Снаряжения — ${esc(sheet.actor.name)}</div>
        <ul style="margin:4px 0;padding-left:16px;font-size:.9em;">${names.map(n => `<li>${esc(n)}</li>`).join("")}</ul>
        ${builtIn ? `<div style="margin-top:4px;font-size:.82em;color:var(--cs-acc-hi, var(--rt-acc-hi, #b8ffdc));">✓ В силовую броню встроены базовые модификации (×${builtIn}).</div>` : ""}
        <div style="font-size:.8em;opacity:.7;">Корбук, стр. 23. Каждому оружию полагается 4 полных магазина или 20 боеприпасов (боеприпасы учитываются на карточке оружия).</div></div>`,
    whisper: ChatMessage.getWhisperRecipients?.("GM") || [], speaker: { alias: sheet.actor.name }
  });
  return data.length + builtIn;
}
