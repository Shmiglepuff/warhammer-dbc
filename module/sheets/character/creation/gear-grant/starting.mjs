// module/sheets/character/creation/gear-grant/starting.mjs
// Выдача стартового снаряжения архетипа/расы: поиск в компендиумах, батч-создание и карта в чат.

import { ruGearString } from "../../shared.mjs";
import { GEAR_NAME_ALIASES } from "../../../../constants/gear-localization.mjs";
import { stampQualityOriginFlags } from "../../../../constants/quality.mjs";
import { packIndex } from "../../../../helpers/pack-cache.mjs";
import { esc } from "../../../../helpers/html.mjs";
import {
  GEAR_MOD_EXCHANGE_COUNT,
  sanitizeGearExchanges,
  creationGearRarity,
  resolveRequestQuality,
  effectiveGearRarity
} from "../gear-rules.mjs";
import {
  GEAR_PACK_NAMES,
  LINKED_CUSTODES_WEAPONS,
  EXTRA_GEAR_ALIASES,
  normGear,
  isPairedImplant,
  cleanGearName
} from "./aliases.mjs";
import {
  composeCreationGearRaw,
  parseGearLayoutFromSources,
  resolveGearEntriesWithSources,
  extractGearRequests
} from "./plan.mjs";

function applyMonoBonus(data, labelStr) {
  if (!/\([^)]*\+?\s*\bmono\b[^)]*\)/i.test(String(labelStr || "")) || data.type !== "weapon") return;
  data.system.penetration = (Number(data.system.penetration) || 0) + 2;
  if (typeof data.system.special === "string") {
    data.system.special = data.system.special.replace(/(?<![\p{L}\p{N}_])(?:Primitive|Примитивное)(?![\p{L}\p{N}_])[,;\s]*/giu, "").trim();
  }
  if (Array.isArray(data.system.weaponProps)) {
    data.system.weaponProps = data.system.weaponProps.filter(p => !/^(?:primitive|примитивное)$/i.test(String(p?.key || "")));
  }
}

function createOriginQualBumper(upgradeStartGearQuality, upgradeStartWeaponsQuality) {
  return (data) => {
    if (data.type === "ammo") return;
    if (upgradeStartGearQuality?.step) {
      const order = ["poor", "common", "good", "best"];
      const idx = order.indexOf(data.system?.quality || "common");
      const capIdx = order.indexOf(upgradeStartGearQuality.cap || "best");
      if (idx >= 0 && idx < capIdx) data.system.quality = order[Math.min(capIdx, idx + upgradeStartGearQuality.step)];
    }
    if (upgradeStartWeaponsQuality?.target && data.type === "weapon") {
      const r = creationGearRarity(data);
      if (r <= (upgradeStartWeaponsQuality.maxRarity ?? 3)) {
        const order = ["poor", "common", "good", "best", "artisan"];
        const curIdx = order.indexOf(data.system?.quality || "common");
        const targetIdx = order.indexOf(upgradeStartWeaponsQuality.target);
        if (curIdx >= 0 && targetIdx > curIdx) data.system.quality = upgradeStartWeaponsQuality.target;
      }
    }
  };
}

function createStartingItemFinder({ index, all, isAstartes, raceKey, ynnariPast, harlequinPast }) {
  const isDrukhariCtx = raceKey === "drukhari" || ynnariPast === "drukhari" || harlequinPast === "drukhari";
  const isEldarCtx = ["azuriane", "drukhari", "harlequin", "exodite", "ynnari"].includes(raceKey);
  return txt => {
    // Особые стартовые варианты (Огрин: Ripper Gun, Броня Эгида, Аспектная броня)
    if (/огрин\s*:\s*ripper\s+gun/i.test(txt)) {
      const want = raceKey === "ogryn" ? "пушка потрошитель" : "огнемет";
      return index.get(want) || null;
    }
    if (/power\s+armou?r\s*\(\s*эгида\s*\)/i.test(txt)) {
      return index.get("броня эгида") || null;
    }
    if (/аспектн[а-яё]+\s+брон|aspect\s+armou?r/i.test(txt)) return null;
    const s = cleanGearName(txt), legion = isAstartes || /^\s*L\./i.test(txt);
    const rawKey = normGear(s);
    if (!rawKey || /^гранат[аы]?$/i.test(rawKey)) return null;
    const candidates = [
      (legion && rawKey === "shotgun") ? "дробовик легиона" : "",
      (isEldarCtx && (rawKey === "void armor" || rawKey === "void armour")) ? "эльдарская пустотная броня" : "",
      EXTRA_GEAR_ALIASES[rawKey] ? normGear(EXTRA_GEAR_ALIASES[rawKey]) : "",
      rawKey,
      GEAR_NAME_ALIASES[rawKey] ? normGear(GEAR_NAME_ALIASES[rawKey]) : ""
    ].filter((v, i, a) => v && a.indexOf(v) === i);
    for (const k of candidates) {
      if (legion) {
        const variants = all.filter(r => /астартес|легиона/i.test(r.name));
        const hit = variants.find(r => r.name.split("/").some(p => normGear(p).replace(/ астартес/g, "").trim() === k));
        if (hit) return hit;
      }
      if (isDrukhariCtx) {
        const drHit = all.find(r => /друкхари/i.test(r.name) && r.name.split("/").some(p => normGear(p) === `${k} друкхари` || normGear(p) === k));
        if (drHit) return drHit;
      }
      if (index.has(k)) return index.get(k);
    }
    const k = candidates[0] || rawKey;
    for (const [name, ref] of index) {
      if (k.length > 4 && (name.includes(k) || k.includes(name)) && Math.abs(name.length - k.length) < 6) {
        if (/twin|спарен|экзарх|exarch/i.test(name) && !/twin|спарен|экзарх|exarch/i.test(k)) continue;
        return ref;
      }
    }
    return null;
  };
}

/**
 * Стартовое снаряжение архетипа/расы (стр. 5-21, корбук снаряжение с 165):
 * разбирает строку gear, разрешает выборы «A/B/C»/«A или B» диалогом (с учётом
 * скобок), затем создаёт найденные в компендиумах предметы и постит карту в чат
 * с итоговым списком (нераспознанное/«любое»/количества — выдаются вручную).
 */
export async function grantCreationGear(sheet, {
  race, past, sub, arch, archKey = "", subKey = "", align = "", isAstartes,
  raceKey = "", ynnariPast = "", harlequinPast = "", harlequinMasque = "", aeldariOrigin = null,
  extraOriginGear = [], upgradeStartGearQuality = null, upgradeStartWeaponsQuality = null,
  talents = null, gearPicks = null, gearLibraryPicks = null, gearExchanges = null
}) {
  const { sources, raw } = composeCreationGearRaw({ race, past, sub, arch, archKey, subKey, extraOriginGear });
  if (!raw.trim() && !isAstartes) return 0;

  const { layout, choiceDefs } = parseGearLayoutFromSources(sources, s => sheet._splitTopLevel(s));
  const picks = gearPicks ?? await sheet._promptGearChoices(choiceDefs);
  // Связку внутри выбора («Клинок и Щит») разбираем только после выбора,
  // чтобы не разорвать её на независимые и потому неверные варианты.
  const { resolved, resolvedSources } = resolveGearEntriesWithSources(layout, choiceDefs, picks, false);
  const allRequests = extractGearRequests(resolved);
  const exchangedMap = sanitizeGearExchanges(gearExchanges, { resolved, requests: allRequests });
  const reqByIdx = new Map(allRequests.map(rq => [rq.index, rq]));

  // Создаём конкретные предметы из компендиев; абстрактные категории оставляем GM.
  const created = [], matched = new Map();
  let actualAdded = 0;
  try {
    const packs = GEAR_PACK_NAMES
      .map(p => game.packs?.get?.(`warhammer-dbc.${p}`)).filter(Boolean);
    const packIndices = await Promise.all(packs.map(pk => packIndex(pk.collection)));
    const index = new Map(), all = [];
    packs.forEach((pk, idx) => {
      for (const e of packIndices[idx] || []) {
        const ref = { pack: pk, id: e._id, name: e.name };
        all.push(ref);
        for (const part of String(e.name).split("/")) {
          const k = normGear(part); if (k && !index.has(k)) index.set(k, ref);
        }
      }
    });

    const findItem = createStartingItemFinder({ index, all, isAstartes, raceKey, ynnariPast, harlequinPast });

    // Для идемпотентности повторного прогона учитываем ТОЛЬКО предметы,
    // ранее выданные самим мастером (creationGear: true), не блокируя ручное снаряжение
    // и не срезая перекрывающиеся стартовые предметы расы/архетипа/свободного выбора.
    const STACKABLE_TYPES = new Set(["gear", "tool", "drug", "ammo"]);
    const existingCreation = new Map();
    for (const item of sheet.actor.items) {
      const getFl = (k) => (typeof item.getFlag === "function"
        ? Boolean(item.getFlag("warhammer-dbc", k))
        : Boolean(item.flags?.["warhammer-dbc"]?.[k]));
      if (!getFl("creationGear") || getFl("gearPoints") || getFl("creationUpgrade") || getFl("builtIn")) continue;
      const k = normGear(item.name);
      const inc = STACKABLE_TYPES.has(item.type) ? Math.max(1, Number(item.system?.quantity) || 1) : 1;
      existingCreation.set(k, (existingCreation.get(k) || 0) + inc);
    }

    const toCreate = [];
    const gearCtx = {
      race, past, sub, arch, archKey, subKey, align, isAstartes, raceKey, ynnariPast, harlequinPast, harlequinMasque, aeldariOrigin,
      talents, actorItems: [...sheet.actor.items]
    };
    const requests = allRequests
      .map(rq => {
        const exN = Number(exchangedMap[rq.index]) || 0;
        const effQty = Math.max(0, rq.qty - exN);
        return effQty > 0 ? { ...rq, qty: effQty } : null;
      })
      .filter(Boolean);
    const libraryPicks = gearLibraryPicks ?? await sheet._promptGearLibraryChoices(requests, gearCtx);

    // Батч-загрузка документов выбранных из библиотеки предметов (1 RTT вместо N).
    const libEntries = [...libraryPicks].map(([ri, pick]) => {
      const rq = reqByIdx.get(ri);
      const exN = Number(exchangedMap[ri]) || 0;
      const maxRefs = rq ? Math.max(0, rq.qty - exN) : (pick?.refs?.length || 0);
      return [ri, { ...pick, refs: (pick?.refs || []).slice(0, maxRefs) }];
    }).filter(([, pick]) => pick.refs.length > 0);
    const uniqueLibJobs = new Map();
    for (const [, pick] of libEntries) {
      for (const value of pick.refs) {
        if (uniqueLibJobs.has(value)) continue;
        const [packId, id] = value.split("|");
        const pack = game.packs?.get?.(`warhammer-dbc.${packId}`);
        if (pack && id) uniqueLibJobs.set(value, { pack, id });
      }
    }
    const libKeys = [...uniqueLibJobs.keys()];
    const libDocsArr = libKeys.length
      ? (await Promise.allSettled([...uniqueLibJobs.values()].map(j => j.pack.getDocument(j.id))))
        .map(r => r.status === "fulfilled" ? r.value : null)
      : [];
    const libDocMap = new Map(libKeys.map((k, i) => [k, libDocsArr[i]]));

    // Предварительная батч-загрузка фиксированных предметов, чтобы до установки equipped знать
    // точный фактический источник брони (arch vs race), без ложных regex по сырой строке.
    const fixedPending = [];
    const uniqueFixedRefs = new Map();
    const libMatchedIdx = new Set(libEntries.map(([ri]) => ri));
    for (let ri = 0; ri < resolved.length; ri++) {
      if (libMatchedIdx.has(ri)) continue;
      if (Number(exchangedMap[ri]) > 0) continue;
      const r = resolved[ri];
      if (/люб|модификац|доз|магазин|бионик|биоимплант|кибернетик|мехадендрит|имплант[а-яё]*(?:\s+[а-яё]+){0,3}\s+до\s+R|ядов|рецепт|элемент[а-я]*\s+арсенала|предмет[а-я]*\s+арсенала/i.test(r)
          || /по архетипу/i.test(r) || /^(?:импланты механикум|mechanicum implants)/i.test(r)) continue;
      const qty = Number(r.match(/^\s*(\d+)/)?.[1] || r.match(/\(\s*[×xх]\s*(\d+)\s*\)/i)?.[1] || 1);
      const ref = findItem(r);
      if (!ref) continue;
      const refKey = `${ref.pack.collection}|${ref.id}`;
      if (!uniqueFixedRefs.has(refKey)) uniqueFixedRefs.set(refKey, ref);
      fixedPending.push({ ri, r, qty, refKey });
    }
    const fixedKeys = [...uniqueFixedRefs.keys()];
    const fixedDocsArr = fixedKeys.length
      ? (await Promise.allSettled([...uniqueFixedRefs.values()].map(ref => ref.pack.getDocument(ref.id))))
        .map(r => r.status === "fulfilled" ? r.value : null)
      : [];
    const fixedDocMap = new Map(fixedKeys.map((k, i) => [k, fixedDocsArr[i]]));
    const applyOriginQualBump = createOriginQualBumper(upgradeStartGearQuality, upgradeStartWeaponsQuality);

    // Вычисляем реальное наличие брони в архетипе/субрасе по фактическому doc.type === "armor".
    const isPrimaryArmorSrc = src => src === "arch" || (sub?.replacesBaseGear && src === "sub");
    const archHasActualArmor = libEntries.some(([ri, pick]) =>
      isPrimaryArmorSrc(resolvedSources[ri]) && pick.refs.some(v => libDocMap.get(v)?.type === "armor")
    ) || fixedPending.some(({ ri, refKey }) =>
      isPrimaryArmorSrc(resolvedSources[ri]) && fixedDocMap.get(refKey)?.type === "armor"
    );
    let equippedArmorSet = sheet.actor.items.some(i => i.type === "armor" && i.system?.equipped);

    const detectBodySide = labelStr => {
      const low = String(labelStr || "").toLowerCase();
      if (/лев(?:ой|ого|ую|ая)\s+(?:рук|ног|глаз)|left\s+(?:arm|leg|eye)/.test(low)) return "left";
      if (/прав(?:ой|ого|ую|ая)\s+(?:рук|ног|глаз)|right\s+(?:arm|leg|eye)/.test(low)) return "right";
      return "";
    };
    const shouldEquipArmor = (src) => {
      if (equippedArmorSet) return false;
      const ok = archHasActualArmor ? isPrimaryArmorSrc(src) : true;
      if (ok) equippedArmorSet = true;
      return ok;
    };

    const linkedRefs = new Map(); // refKey -> { ref, quality }
    const linkedSeen = new Set();
    const queueLinkedCustodes = (doc, effQuality) => {
      const linkedName = LINKED_CUSTODES_WEAPONS[doc.name];
      const linkedKey = linkedName ? normGear(linkedName) : "";
      if (linkedName && !linkedSeen.has(linkedKey) && !(existingCreation.get(linkedKey) > 0)) {
        const linkedRef = index.get(linkedKey);
        if (linkedRef) {
          linkedRefs.set(`${linkedRef.pack.collection}|${linkedRef.id}`, { ref: linkedRef, quality: effQuality || "common" });
          linkedSeen.add(linkedKey);
        }
      }
    };

    const implantCounts = new Map();
    for (const item of sheet.actor.items) {
      if (item.type !== "implant" && item.type !== "cybernetic") continue;
      const k = normGear(item.name);
      if (k) implantCounts.set(k, (implantCounts.get(k) || 0) + 1);
    }
    for (const [ri, pick] of libEntries) {
      let slotIdx = 0;
      let fulfilled = 0;
      const src = resolvedSources[ri] || "arch";
      const pickSideHint = detectBodySide(pick.label || resolved[ri]);
      for (const value of pick.refs) {
        const doc = libDocMap.get(value);
        if (!doc) continue;
        const curSlot = slotIdx++;
        const dk = normGear(doc.name);
        // При повторном запуске создания не дублируем уже выданные creationGear-копии; парные импланты <= 2, остальные импланты <= 1.
        const prevCreation = existingCreation.get(dk) || 0;
        if (prevCreation > 0) {
          existingCreation.set(dk, prevCreation - 1);
          fulfilled++;
          continue;
        }
        const isImp = doc.type === "implant" || doc.type === "cybernetic";
        if (isImp && (implantCounts.get(dk) || 0) >= (isPairedImplant(doc) ? 2 : 1)) { fulfilled++; continue; }
        const data = doc.toObject(); delete data._id; delete data.folder; delete data.sort;
        stampQualityOriginFlags(doc, data);
        const itemRarity = effectiveGearRarity(doc, gearCtx).rarity;
        const itemQuality = resolveRequestQuality(pick, itemRarity, curSlot);
        data.system = { ...(data.system || {}),
          ...(doc.type !== "ammo" ? { quality: itemQuality } : {}),
          ...(doc.type === "armor" ? { equipped: shouldEquipArmor(src) } : {}) };
        applyOriginQualBump(data);
        const effLibQual = data.system.quality || itemQuality;
        data.flags = { ...(data.flags || {}), "warhammer-dbc": {
          ...((data.flags || {})["warhammer-dbc"] || {}), creationGear: true,
          ...(isImp ? { installed: true, ...(pickSideHint ? { bodySide: pickSideHint } : {}) } : {}) } };
        toCreate.push(data);
        queueLinkedCustodes(doc, effLibQual);
        if (isImp) implantCounts.set(dk, (implantCounts.get(dk) || 0) + 1);
        fulfilled++;
        created.push(doc.name);
      }
      if (fulfilled) matched.set(ri, true);
    }

    for (const { ri, r, qty, refKey } of fixedPending) {
      const doc = fixedDocMap.get(refKey);
      if (!doc) continue;
      const src = resolvedSources[ri] || "arch";
      const key = normGear(doc.name);
      const alreadyHave = existingCreation.get(key) || 0;
      const skipCount = Math.min(alreadyHave, qty);
      if (skipCount > 0) existingCreation.set(key, alreadyHave - skipCount);
      const addQty = Math.max(0, qty - skipCount);
      const quality = /best\.?q/i.test(r) ? "best" : /good\.?q/i.test(r) ? "good" : /poor\.?q/i.test(r) ? "poor" : "common";
      const isImplant = doc.type === "implant" || doc.type === "cybernetic";
      const bodySide = isImplant ? detectBodySide(r) : "";
      let effectiveQuality = quality;
      if (addQty > 0 && STACKABLE_TYPES.has(doc.type) && addQty > 1) {
        // Стакуемые предметы (реагенты, инфопланшеты, химия, боеприпасы) создаём одной позицией с quantity = addQty.
        const data = doc.toObject();
        delete data._id; delete data.folder; delete data.sort;
        stampQualityOriginFlags(doc, data);
        data.system = { ...(data.system || {}), quantity: addQty,
          ...(doc.type !== "ammo" ? { quality } : {}) };
        applyOriginQualBump(data);
        effectiveQuality = data.system.quality || quality;
        data.flags = { ...(data.flags || {}), "warhammer-dbc": {
          ...((data.flags || {})["warhammer-dbc"] || {}), creationGear: true } };
        toCreate.push(data);
      } else {
        for (let n = 0; n < addQty; n++) {
          if (isImplant && (implantCounts.get(key) || 0) >= (isPairedImplant(doc) ? 2 : 1)) break;
          const data = doc.toObject();
          delete data._id; delete data.folder; delete data.sort;
          stampQualityOriginFlags(doc, data);
          data.system = { ...(data.system || {}),
            ...(doc.type !== "ammo" ? { quality } : {}),
            ...(doc.type === "armor" ? { equipped: shouldEquipArmor(src) } : {}) };
          applyMonoBonus(data, r);
          applyOriginQualBump(data);
          effectiveQuality = data.system.quality || quality;
          data.flags = { ...(data.flags || {}), "warhammer-dbc": {
            ...((data.flags || {})["warhammer-dbc"] || {}), creationGear: true,
            ...(isImplant ? { installed: true, ...(bodySide ? { bodySide } : {}) } : {}) } };
          toCreate.push(data);
          if (isImplant) implantCounts.set(key, (implantCounts.get(key) || 0) + 1);
        }
      }
      // Встроенный Болт-Каст Кустодиев выдаётся отдельным боевым профилем и наследует качество родителя.
      queueLinkedCustodes(doc, effectiveQuality);
      matched.set(ri, true); created.push(doc.name);
    }

    if (linkedRefs.size) {
      const linkedEntries = [...linkedRefs.values()];
      const linkedDocs = (await Promise.allSettled(linkedEntries.map(x => x.ref.pack.getDocument(x.ref.id))))
        .map(r => r.status === "fulfilled" ? r.value : null);
      linkedDocs.forEach((linked, idx) => {
        if (!linked) return;
        const data = linked.toObject(); delete data._id; delete data.folder; delete data.sort;
        stampQualityOriginFlags(linked, data);
        data.system = { ...(data.system || {}), quality: linkedEntries[idx]?.quality || "common" };
        data.flags = { ...(data.flags || {}), "warhammer-dbc": { ...((data.flags || {})["warhammer-dbc"] || {}), creationGear: true } };
        toCreate.push(data);
      });
    }

    const made = toCreate.length ? await sheet.actor.createEmbeddedDocuments("Item", toCreate) : [];
    actualAdded = toCreate.length;
    // Корбук, стр. 233: в любую силовую броню встроены модификации Thermal, Foam Sealant,
    // Thrusters и Cooler (+ когитатор Good.Q) — ставим их на броню, а не даём выбирать.
    const builtIn = await sheet._powerArmourBuiltIns(made);
    if (builtIn) { actualAdded += builtIn; created.push(`встроенные модификации силовой брони ×${builtIn}`); }
  } catch (e) { console.warn("warhammer-dbc | grant gear", e); }

  // Карта в чат: конкретное снаряжение создано, обменянные позиции помечены ⇄, особые комплекты — вручную.
  const rows = resolved.map((r, i) => {
    const labelRu = ruGearString(r);
    const exN = Number(exchangedMap[i]) || 0;
    const done = matched.get(i);
    if (exN > 0 && !done) {
      return `<li style="color:var(--cs-rim-hi, #f0d48a);opacity:.88;">⇄ ${esc(labelRu)} <em>(обменено на ${exN * GEAR_MOD_EXCHANGE_COUNT} мод. ≤R2)</em></li>`;
    }
    if (exN > 0 && done) {
      return `<li style="color:var(--cs-acc-hi, var(--rt-acc-hi, #b8ffdc));">✓ ${esc(labelRu)} <em>(частично обменено: ${exN} → ${exN * GEAR_MOD_EXCHANGE_COUNT} мод. ≤R2)</em></li>`;
    }
    return `<li${done ? ' style="color:var(--cs-acc-hi, var(--rt-acc-hi, #b8ffdc));"' : ""}>${done ? "✓ " : "▫ "}${esc(labelRu)}</li>`;
  }).join("");
  const builtInRow = created.find(c => /встроенные модификации силовой брони/.test(c));
  const astartes = builtInRow
    ? `<div style="margin-top:6px;padding-top:5px;border-top:1px solid var(--cs-line, rgba(196,156,78,0.34));"><b>✓ Силовая броня: встроены Термальная, Герметизирующая Пена, Сопла и Охладитель</b> (корбук, стр. 233).</div>`
    : "";
  ChatMessage.create({
    content: `<div class="wh-roll-result"><div class="roll-header">🎒 Стартовое снаряжение — ${esc(arch?.name || race?.label || "персонаж")}</div>
        <ul style="margin:4px 0;padding-left:16px;font-size:.9em;">${rows || "<li>—</li>"}</ul>${astartes}
        <div style="font-size:.8em;opacity:.7;margin-top:4px;">✓ — добавлено на лист. ▫ — выдать вручную (компендиумы Оружие/Броня/Снаряжение или ＋ на вкладке «Снаряжение»).</div></div>`,
    whisper: ChatMessage.getWhisperRecipients?.("GM") || [],
    speaker: { alias: sheet.actor.name }
  });
  return actualAdded;
}
