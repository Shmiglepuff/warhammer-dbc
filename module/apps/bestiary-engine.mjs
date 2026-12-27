// Материализация профилей Кузницы в обычных актёров character.
// Предметы берутся из текущих компендиумов мира, поэтому правки библиотек
// автоматически попадают во вновь создаваемых противников.
import { GEAR_EN_RU } from "../constants/gear-en-ru.mjs";
import { packDocs as sharedPackDocs, invalidatePack } from "../helpers/pack-cache.mjs";
import { resolveBestiaryArt, isPlaceholderArt, bestiaryTokenDim } from "../constants/bestiary-portraits.mjs";
const NS = "warhammer-dbc";
const clone = value => foundry.utils.deepClone(value);
const norm = value => String(value || "").toLowerCase().replace(/\s+/g, " ").trim();

// Индекс O(1) по массиву документов пака (перестраивается только при обновлении кэша пака).
const _docIndex = new WeakMap();
function indexDocs(docs) {
  let idx = _docIndex.get(docs);
  if (idx) return idx;
  const exact = new Map();
  const entries = new Array(docs.length);
  for (let i = 0; i < docs.length; i++) {
    const doc = docs[i];
    const n = norm(doc.name);
    entries[i] = { doc, n };
    if (n && !exact.has(n)) exact.set(n, doc);
    if (n.includes("/")) {
      for (const part of n.split("/")) {
        const p = part.trim();
        if (p && !exact.has(p)) exact.set(p, doc);
      }
    }
  }
  idx = { exact, entries };
  _docIndex.set(docs, idx);
  return idx;
}

// Общий кэш документов (сбрасывается при правках компендиума) — без своей копии.
const packDocs = (key) => sharedPackDocs(`${NS}.${key}`);
export function clearBestiaryPackCache() { invalidatePack(); }

/** Английские имена из профилей → русские названия компендиумов (словарь корбука). */
function expandTokens(tokens) {
  const out = [];
  for (const token of tokens || []) {
    out.push(token);
    const ru = GEAR_EN_RU[norm(token).replace(/^l\.\s*/, "")];
    if (ru) out.push(ru);
  }
  return out;
}
// Импровизированное оружие корбука (стр. 52), которого нет в компендиуме оружия.
const FALLBACK = {
  club: { name: "Дубина", type: "weapon", img: "icons/weapons/clubs/club-simple-barbed.webp",
    system: { weaponClass: "melee", weaponType: "lowtech", range: 1, damage: "1d10", damageType: "impact", penetration: 0, balance: -2,
      special: "Primitive. Хват: 2р [1р]", weaponProps: [{ key: "primitive", rating: 0 }], equipped: true, availability: -1, weight: 2 } }
};
FALLBACK.cudgel = FALLBACK.club;

function resolveDoc(docs, tokens) {
  if (!docs?.length) return null;
  const { exact, entries } = indexDocs(docs);
  const needles = expandTokens(tokens).map(norm).filter(Boolean);
  for (const needle of needles) {
    const hit = exact.get(needle);
    if (hit) return hit;
  }
  for (const needle of needles) {
    for (let i = 0; i < entries.length; i++) {
      if (entries[i].n.includes(needle)) return entries[i].doc;
    }
  }
  return null;
}

export async function buildBestiaryItems(record) {
  const kit = record.kit || [];
  const needPacks = [...new Set(kit.filter(e => !e.inline && e.pack).map(e => e.pack))];
  const packMap = new Map(await Promise.all(needPacks.map(async p => [p, await packDocs(p)])));
  const items = [], missing = [];
  for (const entry of kit) {
    if (entry.inline) {
      const data = clone(entry.inline);
      delete data._id;
      items.push(data);
      continue;
    }
    const docs = packMap.get(entry.pack) || [];
    const doc = resolveDoc(docs, entry.q);
    const fb = !doc && (entry.q || []).map(q => FALLBACK[norm(q)]).find(Boolean);
    if (fb) { const data = clone(fb); if (entry.equipped !== undefined) data.system.equipped = entry.equipped; items.push(data); continue; }
    if (!doc) { missing.push({ pack: entry.pack, q: entry.q }); continue; }
    const data = doc.toObject();
    delete data._id; delete data.folder; delete data.ownership; delete data.sort;
    data.system ||= {};
    if (entry.equipped !== undefined && "equipped" in data.system) data.system.equipped = entry.equipped;
    if (data.type === "forcefield" && entry.equipped !== false) {
      data.system.equipped = true;
      data.system.status = "active";
    }
    if (entry.stacks !== undefined && "stacks" in data.system) data.system.stacks = entry.stacks;
    if (entry.qty !== undefined && "quantity" in data.system) data.system.quantity = entry.qty;
    items.push(data);
  }
  return { items, missing };
}

function seeded(seed) {
  let value = 2166136261;
  for (const ch of String(seed)) value = Math.imul(value ^ ch.charCodeAt(0), 16777619);
  return () => {
    value += 0x6D2B79F5;
    let t = value;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
const RANKS = ["untrained", "knows", "trained", "veteran", "expert", "master"];

export function scaleBestiaryRecord(record, { threat = 0, name = "", seed = "", variance = true } = {}) {
  const result = clone(record);
  const target = Math.max(1, Math.min(6, Number(threat) || record.threat || 3));
  const delta = target - (record.threat || 3);
  const random = seeded(seed || `${record.id}:${target}`);
  for (const [key, char] of Object.entries(result.system?.characteristics || {})) {
    if (key === "inf" || (!delta && !variance) || char.base === 0) continue;
    const jitter = variance ? Math.floor(random() * 5) - 2 : 0;
    char.base = Math.max(1, (Number(char.base) || 0) + delta * 3 + jitter);
    char.total = char.base;
    char.bonus = Math.floor(char.base / 10);
  }
  if (result.system?.cognition) {
    const max = Math.floor((Number(result.system.characteristics?.int?.base) || 0) / 10);
    result.system.cognition = { ...result.system.cognition, value: max, max, regen: Math.ceil(max / 2) };
  }
  if (delta) {
    for (const skill of Object.values(result.system?.skills || {})) {
      if (Array.isArray(skill)) continue;
      const at = RANKS.indexOf(skill.rank);
      if (at > 0) skill.rank = RANKS[Math.max(1, Math.min(RANKS.length - 1, at + Math.sign(delta)))];
    }
  }
  const baseWounds = Number(result.system?.wounds?.max) || 1;
  const woundStep = baseWounds >= 60 ? Math.max(4, Math.round(baseWounds * 0.12)) : 4;
  const wounds = Math.max(1, baseWounds + delta * woundStep);
  result.system.wounds = { ...(result.system.wounds || {}), value: wounds, max: wounds };
  if (result.system?.isPsyker && result.system?.psyker && delta) {
    const basePr = Number(result.system.psyker.rating) || 1;
    const pr = Math.max(1, Math.min(10, basePr + Math.trunc(delta / 2)));
    result.system.psyker = { ...result.system.psyker, rating: pr, currentRating: pr };
  }
  if (result.system?.fate?.max) result.system.fate = { value: result.system.fate.max, max: result.system.fate.max };
  result.threat = target;
  if (name.trim()) result.name = name.trim();
  return result;
}

export function generateBestiary(catalog, {
  faction = "", origin = "", role = "", threat = 0, count = 1, name = "", seed = "", variance = true
} = {}) {
  const random = seeded(seed || `${Date.now()}:${Math.random()}`);
  let pool = catalog.filter(entry => entry.forge && (!faction || entry.faction === faction)
    && (!origin || entry.subfaction === origin) && (!role || entry.role === role));
  if (!pool.length) return [];
  const results = [];
  const amount = Math.max(1, Math.min(20, Number(count) || 1));
  for (let i = 0; i < amount; i++) {
    const matchingThreat = threat ? pool.filter(entry => entry.threat === Number(threat)) : pool;
    const candidates = matchingThreat.length ? matchingThreat : pool;
    const chosen = candidates[Math.floor(random() * candidates.length)];
    results.push(scaleBestiaryRecord(chosen, { threat, name: amount === 1 ? name : "", seed: `${seed}:${i}`, variance }));
  }
  return results;
}

// ── Отряды по пресетам: командир + бойцы, патруль, засада, толпа, элитная ячейка ──
const LEADER_RE = /командир|лидер|босс|главар|сержант|офицер|вожак|надсмотрщик|кнут|проповедник|герольд|высший демон|принц|патриарх|магус|примус|повелител|тиран|лорд|король|хирург|колдун|синаптическ|чемпион/i;
const LINE_RE = /линейн|боец|толп|ополчен|патрул|мяс|пехот|шпана|фанатик|рядов|стая|рой|низший демон|мелкий демон|бродяг|зомби|культист|чумонос|демонетк|кровопускател|ужас|термагаунт|гормагаунт|гаргуль|неофит|аколит|чумной десант/i;
export const SQUAD_PRESETS = {
  random: { label: "Случайный состав", hint: "Каждый боец выбирается независимо по фильтрам." },
  squad: { label: "Командир + бойцы", hint: "Один командир, остальные — линейные бойцы; от 5 человек — специалист." },
  patrol: { label: "Патруль", hint: "Линейные бойцы и один специалист, без командира." },
  ambush: { label: "Засада", hint: "Стрелки и специалисты, при 4+ — командир." },
  mob: { label: "Толпа с вожаком", hint: "Самые слабые бойцы фракции и вожак во главе." },
  elite: { label: "Элитная ячейка", hint: "Самые сильные профили до выбранной угрозы." }
};
export function generateSquad(catalog, { faction = "", origin = "", threat = 0, count = 3, preset = "squad", seed = "", variance = true, name = "" } = {}) {
  if (preset === "random") return generateBestiary(catalog, { faction, origin, threat, count, seed, variance, name });
  const random = seeded(seed || `${Date.now()}:${Math.random()}`);
  const pick = list => list[Math.floor(random() * list.length)];
  let pool = catalog.filter(e => e.forge && (!faction || e.faction === faction));
  if (!pool.length) return [];
  // Потолок угрозы — до выбора подфракции, иначе в «патруль до IV» попадают ассасины VI.
  const cap = Number(threat) || 6;
  const capped = pool.filter(e => e.threat <= cap);
  if (!capped.length) return [];
  pool = capped;
  // Одна подфракция на весь отряд: катачанец не стоит в строю с мордианцем.
  // Для Тиранидов и Культа Генокрадов подфракции — это слои одной армии (рой/ударные/лидеры),
  // а родство задаётся variantLabel (один Флот-Улей или одно Кредо Культа).
  const MIXED_ARMY = new Set(["Тираниды", "Культ Генокрадов", "Некроны"]);
  if (origin) {
    const bySub = pool.filter(e => e.subfaction === origin);
    if (!bySub.length) return [];
    pool = bySub;
  } else if (MIXED_ARMY.has(faction)) {
    const variants = [...new Set(pool.map(e => e.variantLabel).filter(Boolean))];
    if (variants.length) {
      const chosenVar = pick(variants);
      pool = pool.filter(e => !e.variantLabel || e.variantLabel === chosenVar);
    }
  } else {
    // Случайная подфракция — только из тех, где есть из кого собрать отряд (3+ разных ролей).
    const roleCount = new Map();
    for (const e of pool) (roleCount.get(e.subfaction) || roleCount.set(e.subfaction, new Set()).get(e.subfaction)).add(e.role);
    const origins = [...roleCount.keys()], rich = origins.filter(o => roleCount.get(o).size >= 3);
    const sub = pick(rich.length ? rich : origins);
    pool = pool.filter(e => e.subfaction === sub);
  }
  const minT = Math.min(...pool.map(e => e.threat)), maxT = Math.max(...pool.map(e => e.threat));
  const leaders = pool.filter(e => LEADER_RE.test(e.role) || LEADER_RE.test(e.name));
  const lineAll = pool.filter(e => LINE_RE.test(e.role) && !leaders.includes(e));
  // Рядовые отряда — обычные бойцы (II+), а шпана и отребье (I) — для «толпы».
  const lineMin = Math.min(...(lineAll.some(e => e.threat >= 2) ? lineAll.filter(e => e.threat >= 2) : lineAll).map(e => e.threat));
  const line = lineAll.filter(e => e.threat === lineMin);
  const lowest = pool.filter(e => e.threat === minT);
  const specialists = pool.filter(e => !leaders.includes(e) && !line.includes(e));
  const strongest = pool.filter(e => e.threat === maxT);
  const n = Math.max(1, Math.min(20, Number(count) || 1));
  const plan = [];
  const add = (list, k = 1) => { for (let i = 0; i < k && plan.length < n; i++) plan.push(pick(list.length ? list : pool)); };
  if (preset === "squad") { add(leaders.length ? leaders : strongest); if (n >= 5) add(specialists); add(line.length ? line : lowest, n); }
  else if (preset === "patrol") { add(specialists); add(line.length ? line : lowest, n); }
  else if (preset === "ambush") { if (n >= 4) add(leaders); add(specialists.length ? specialists : line, n); }
  else if (preset === "mob") { if (n >= 4) add(leaders.length ? leaders : strongest); add(lowest, n); }
  else if (preset === "elite") add(strongest, n);
  // Командир идёт первым, затем по убыванию угрозы.
  plan.sort((a, b) => (LEADER_RE.test(b.role) - LEADER_RE.test(a.role)) || b.threat - a.threat);
  return plan.map((rec, i) => scaleBestiaryRecord(rec, { threat: rec.threat, name: n === 1 ? name : "", seed: `${seed}:${i}`, variance }));
}

/** Центр активной области сцены (`sceneRect`), с откатом на половину размеров холста. */
export function defaultSceneCenter() {
  const d = canvas?.dimensions || canvas?.scene?.dimensions || {};
  const r = d.sceneRect;
  if (r && Number.isFinite(r.x) && Number.isFinite(r.y)) {
    return { x: r.x + Number(r.width || 0) / 2, y: r.y + Number(r.height || 0) / 2 };
  }
  return { x: Number(d.width || 0) / 2, y: Number(d.height || 0) / 2 };
}

export async function createBestiaryActor(record, { folder = null, placeToken = false, position = null } = {}) {
  if (!game.user.isGM) throw new Error("Создавать противников может только ГМ.");
  const { items, missing } = await buildBestiaryItems(record);
  // Генератор создаёт импланты хирургически установленными, иначе эффекты
  // Механикус намеренно не включаются prepareDerivedData.
  for (const item of items) {
    if (item.type === "implant") {
      item.flags ||= {};
      item.flags[NS] = { ...(item.flags[NS] || {}), installed: true };
    }
  }
  const tokDim = bestiaryTokenDim(record);
  const art = resolveBestiaryArt(record);
  const img = art.img;
  const tokImg = record.tokenImg || art.token || img;
  const baseToken = clone(record.prototypeToken || {});
  const data = {
    name: record.name, type: record.type || "character", img,
    folder: folder || null, system: clone(record.system), items,
    prototypeToken: {
      ...baseToken,
      name: record.name, actorLink: false, disposition: -1,
      displayName: baseToken.displayName ?? 30,
      width: tokDim === 1.5 ? 1.5 : (baseToken.width || tokDim),
      height: tokDim === 1.5 ? 1.5 : (baseToken.height || tokDim),
      texture: { ...(baseToken.texture || {}), src: tokImg }
    },
    flags: { [NS]: {
      ...(record.flags?.[NS] ? clone(record.flags[NS]) : {}),
      setupDone: true,
      bestiary: {
        id: record.id, faction: record.faction, origin: record.subfaction,
        role: record.role, threat: record.threat, forge: !!record.forge, version: 2
      }
    } }
  };
  const actor = await Actor.create(data);
  if (placeToken && canvas?.ready && canvas.scene) {
    let token;
    try {
      const pt = position || defaultSceneCenter();
      const td = typeof actor.getTokenDocument === "function"
        ? (await actor.getTokenDocument({ x: pt.x, y: pt.y, hidden: false })).toObject()
        : {
            name: actor.name, actorId: actor.id, x: pt.x, y: pt.y,
            width: tokDim, height: tokDim,
            texture: { src: tokImg }, disposition: -1,
            actorLink: false, hidden: false
          };
      token = (await canvas.scene.createEmbeddedDocuments("Token", [td]))[0];
      if (!token) throw Error("Размещение токена отменено.");
    } catch (error) {
      // Удаляем только что созданного актёра, если на сцене не осталось его токена.
      if (!canvas.scene?.tokens?.some(t => t.actorId === actor.id)) await actor.delete();
      throw error;
    }
    canvas.tokens?.get(token.id)?.control?.({ releaseOthers: true });
  }
  return { actor, missing };
}

/** Расчёт суммарного поглощения профиля (T.b + Unnatural T + Daemonic + лучшая броня) для Орды и карточки. */
export function estimateRecordSoak(record, resolvedKit = null) {
  const tBase = Number(record.system?.characteristics?.t?.base ?? record.system?.characteristics?.t?.total) || 0;
  let tb = Math.floor(tBase / 10);
  let natAp = 0, machAp = 0, wornAp = 0;
  const scanItem = (type, name, sys = {}) => {
    const e = sys.effects || {};
    if (type === "trait") {
      if (e.charBonusStat === "t") tb += Number(e.charBonusValue) || 0;
      if (Array.isArray(e.charBonuses)) {
        for (const cb of e.charBonuses) if (cb?.stat === "t") tb += Number(cb.value) || 0;
      }
      if (e.armourAll) {
        if (/Natural Armou?r|Естественная Броня/i.test(name)) natAp = Math.max(natAp, Number(e.armourAll) || 0);
        else if (/^Machine|Машина/i.test(name)) machAp = Math.max(machAp, Number(e.armourAll) || 0);
        else wornAp += Number(e.armourAll) || 0;
      }
    } else if (type === "armor") {
      wornAp = Math.max(wornAp, Number(sys.body) || 0);
    }
  };
  if (Array.isArray(resolvedKit)) {
    for (const r of resolvedKit) if (!r.missing) scanItem(r.type, r.name, r.sys);
  } else {
    for (const k of record.kit || []) if (k.inline) scanItem(k.inline.type, k.inline.name, k.inline.system);
  }
  return { tb, ap: wornAp + Math.max(natAp, machAp), total: tb + wornAp + Math.max(natAp, machAp) };
}

/** Материализация профиля Кузницы в актёра типа "horde" (Орда, корбук стр. 54). */
export async function createBestiaryHorde(record, { magnitude = 30, folder = null, placeToken = false, position = null } = {}) {
  if (!game.user.isGM) throw new Error("Создавать орды может только ГМ.");
  const { items, missing } = await buildBestiaryItems(record);
  const hordeItems = items.filter(it => ["weapon", "trait", "talent"].includes(it.type));
  const resolvedLike = items.map(it => ({ type: it.type, name: it.name, sys: it.system || {} }));
  const soak = estimateRecordSoak(record, resolvedLike);
  const chars = {};
  for (const k of ["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel"]) {
    const base = Number(record.system?.characteristics?.[k]?.base) || 25;
    chars[k] = { base, advance: 0, total: base, bonus: Math.floor(base / 10) };
  }
  const mag = Math.max(10, Math.min(100, Number(magnitude) || 30));
  const allHordeTraitNames = hordeItems.filter(i => i.type === "trait" || i.type === "talent").map(i => i.name || "").join(", ");
  const traitsSummary = hordeItems.filter(i => i.type === "trait").map(i => i.name.split(" / ")[0]).slice(0, 8).join(", ");
  const hordeName = `Орда: ${record.name}`;
  const art = resolveBestiaryArt(record);
  const img = art.img;
  const tokImg = record.tokenImg || art.token || img;
  const data = {
    name: hordeName, type: "horde", img, folder: folder || null,
    system: {
      speciesName: record.name,
      faction: [record.faction, record.subfaction].filter(Boolean).join(" · "),
      descriptor: `${record.role} (Угроза ${record.threat})`,
      characteristics: chars,
      magnitude: { value: mag, start: mag },
      psychDamage: 0,
      absorption: soak.total,
      sizeMod: Number(record.system?.size) || 0,
      enemiesInMelee: 0,
      immuneFear: record.type === "daemon" || /синапсис|synapse|бесстраш|fearless|undying|from beyond|из-за грани/i.test(allHordeTraitNames),
      traits: traitsSummary,
      notes: String(record.system?.notes || ""),
      gmNotes: `Создано Кузницей Бестиария как Орда (Магнитуда ${mag}, Поглощение ${soak.total} = T.b ${soak.tb} + AP ${soak.ap}).`
    },
    items: hordeItems,
    prototypeToken: { name: hordeName, actorLink: false, disposition: -1, displayName: 30, width: 2, height: 2, texture: { src: tokImg } },
    flags: { [NS]: { setupDone: true, bestiary: { id: record.id, faction: record.faction, origin: record.subfaction, role: record.role, threat: record.threat, horde: true, version: 2 } } }
  };
  const actor = await Actor.create(data);
  if (placeToken && canvas?.ready && canvas.scene) {
    const pt = position || defaultSceneCenter();
    const td = typeof actor.getTokenDocument === "function"
      ? (await actor.getTokenDocument({ x: pt.x, y: pt.y, hidden: false })).toObject()
      : {
          name: actor.name, actorId: actor.id, x: pt.x, y: pt.y, width: 2, height: 2,
          texture: { src: tokImg }, disposition: -1, actorLink: false, hidden: false
        };
    const token = (await canvas.scene.createEmbeddedDocuments("Token", [td]))[0];
    canvas.tokens?.get(token?.id)?.control?.({ releaseOthers: true });
  }
  return { actor, missing };
}

/**
 * Обновить портреты и круглые VTT-токены у существующих актёров Бестиария (в компендиуме и мире).
 * Не трогает пользовательские кастомные портреты (только placeholder/символы или без токена).
 */
export async function syncExistingBestiaryArt() {
  if (!game.user?.isGM) throw new Error("Обновлять портреты Бестиария может только ГМ.");
  let packUpdated = 0, worldUpdated = 0;

  const isSystemArt = (src) => !src || String(src).startsWith(`systems/${NS}/`) || /^icons\//.test(String(src));

  const pack = game.packs?.get(`${NS}.bestiary`);
  if (pack) {
    const wasLocked = pack.locked;
    if (wasLocked) await pack.configure({ locked: false });
    try {
      const docs = await pack.getDocuments();
      const updates = [];
      for (const a of docs) {
        const folderName = a.folder?.name || "";
        const parentName = a.folder?.folder?.name || "";
        const recLike = { name: a.name, type: a.type, img: a.img, faction: parentName || folderName, subfaction: folderName, system: a.system };
        const art = resolveBestiaryArt(recLike);
        const wantDim = bestiaryTokenDim(recLike);
        const curTok = a.prototypeToken?.texture?.src || "";
        const needImg = isPlaceholderArt(a.img);
        const needTok = isPlaceholderArt(curTok) || (curTok === a.img && isSystemArt(curTok) && !/\/tokens\//.test(curTok));
        const needDim = wantDim === 1.5 && (Number(a.prototypeToken?.width) !== 1.5 || Number(a.prototypeToken?.height) !== 1.5);
        if (needImg || needTok || needDim) {
          const u = { _id: a.id };
          if (needImg) u.img = art.img;
          if (needTok) u["prototypeToken.texture.src"] = art.token;
          if (needDim) { u["prototypeToken.width"] = 1.5; u["prototypeToken.height"] = 1.5; }
          updates.push(u);
        }
      }
      if (updates.length) {
        await Actor.updateDocuments(updates, { pack: pack.collection });
        packUpdated = updates.length;
      }
    } finally {
      if (wasLocked) await pack.configure({ locked: true });
    }
  }

  const worldUpdates = [];
  for (const a of game.actors || []) {
    const flag = a.getFlag?.(NS, "bestiary");
    const isNpc = !!flag || (!a.hasPlayerOwner && ["character", "daemon", "demonPrince", "horde"].includes(a.type));
    if (!isNpc) continue;
    const recLike = {
      name: a.name, type: a.type, img: a.img,
      faction: flag?.faction || a.folder?.name || "", subfaction: flag?.origin || "", role: flag?.role || "", id: flag?.id || "", system: a.system
    };
    const art = resolveBestiaryArt(recLike);
    const wantDim = bestiaryTokenDim(recLike);
    const curTok = a.prototypeToken?.texture?.src || "";
    const needImg = isPlaceholderArt(a.img);
    const needTok = isPlaceholderArt(curTok) || (flag && curTok === a.img && isSystemArt(curTok) && !/\/tokens\//.test(curTok));
    const needDim = wantDim === 1.5 && (Number(a.prototypeToken?.width) !== 1.5 || Number(a.prototypeToken?.height) !== 1.5);
    if (needImg || needTok || needDim) {
      const u = { _id: a.id };
      if (needImg) u.img = art.img;
      if (needTok) u["prototypeToken.texture.src"] = art.token;
      if (needDim) { u["prototypeToken.width"] = 1.5; u["prototypeToken.height"] = 1.5; }
      worldUpdates.push(u);
    }
  }
  if (worldUpdates.length) {
    await Actor.updateDocuments(worldUpdates);
    worldUpdated = worldUpdates.length;
  }
  return { packUpdated, worldUpdated };
}

export function bestiaryItemRows(record) {
  return (record.kit || []).map(entry => {
    const item = entry.inline;
    return {
      name: item?.name || entry.q?.[0] || entry.pack,
      type: item?.type || entry.pack,
      description: item?.system?.benefit || item?.system?.description || item?.system?.special || "",
      source: item ? "Особая механика" : entry.pack
    };
  });
}

const PACK_TYPE_MAP = {
  weapons: "weapon", armor: "armor", shields: "forcefield", talents: "talent", traits: "trait",
  implants: "implant", "psychic-powers": "psychicPower", "tech-powers": "techPower",
  "navigator-powers": "navigatorPower", diseases: "disease", gear: "gear", tools: "tool",
  chemistry: "drug", ammunition: "ammo"
};

/** Сводка комплекта для карточки Кузницы: оружие, броня, щиты и психосилы — с профилем из компендиума. */
export async function resolveKitPreview(record) {
  const kit = record.kit || [];
  const needPacks = [...new Set(kit.filter(e => !e.inline && e.pack).map(e => e.pack))];
  const packMap = new Map(await Promise.all(needPacks.map(async p => [p, await packDocs(p)])));
  const rows = [];
  for (const entry of kit) {
    if (entry.inline) {
      const it = entry.inline;
      rows.push({ type: it.type, name: it.name, equipped: entry.equipped ?? it.system?.equipped,
        text: it.system?.benefit || it.system?.description || it.system?.special || "", sys: it.system || {} });
      continue;
    }
    const doc = resolveDoc(packMap.get(entry.pack) || [], entry.q);
    const type = PACK_TYPE_MAP[entry.pack] || entry.pack;
    rows.push({ type, name: doc?.name || entry.q?.[0] || entry.pack, missing: !doc, equipped: entry.equipped,
      text: doc?.system?.benefit || doc?.system?.description || doc?.system?.symptoms || doc?.system?.effect || "", sys: doc?.system || {} });
  }
  return rows;
}
