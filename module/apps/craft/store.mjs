// module/apps/craft/store.mjs
// Общее хранилище проектов Мастерской (Крафт / Исследования / Биолаборатория) в настройках мира
// с атомарными патчами через серверно-аутентифицированный GM-релей и одноразовой миграцией старых флагов.

import {
  isPlainObject,
  hasOwnerPerm,
  registerGmRequestHandler,
  installGmRelay,
  sendGmRequest
} from "../../helpers/socket-auth.mjs";

export const NS = "warhammer-dbc";
export const CRAFT_SETTING = "craftProjects";
export const CRAFT_MIGRATED_SETTING = "craftProjectsMigrated";
export const LEGACY_USER_FLAG = "craftProjects";
export const MAX_CRAFT_PROJECTS = 60;

const VALID_MODES = new Set(["craft", "research", "bio"]);
const VALID_QUALITIES = new Set(["poor", "common", "good", "best", "artisan"]);
const VALID_RESEARCH = new Set(["blueprint", "psychic", "truename", "lore", "other"]);
const VALID_BIO_SKILLS = new Set(["medicae", "chymistryAndChymist", "chymistry", "chymist"]);
const PROTO_KEYS = new Set(["__proto__", "constructor", "prototype"]);

const _refreshers = new Set();
let _writeQueue = Promise.resolve();
let _systemRegistered = false;

function _clampInt(v, min, max, fallback = 0) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function _safeStr(v, maxLen = 120, fallback = "") {
  if (typeof v !== "string") return fallback;
  return v.slice(0, maxLen);
}

function _safeId(v) {
  const s = _safeStr(String(v ?? "").trim(), 32, "");
  return /^[a-zA-Z0-9_-]{1,32}$/.test(s) ? s : "";
}

function _genId() {
  return globalThis.foundry?.utils?.randomID?.(8) || `p${Math.random().toString(36).slice(2, 10)}`;
}

/** Создаёт чистый шаблон нового проекта Мастерской. */
export function createCraftProjectTemplate(mode = "craft", { crafterId = "", createdBy = "" } = {}) {
  const safeMode = VALID_MODES.has(mode) ? mode : "craft";
  return {
    id: _genId(),
    title: "",
    collapsed: false,
    mode: safeMode,
    crafterId: _safeStr(crafterId, 64, ""),
    createdBy: _safeStr(createdBy, 64, ""),
    categoryKey: "bolt",
    rarity: 1,
    quality: "common",
    toolKey: "common",
    gmMod: 0,
    assistants: 0,
    baseBank: null,
    machineSize: 0,
    improve: false,
    monotony: false,
    slowShift: false,
    researchKind: "blueprint",
    vatKey: "common",
    bioTarget: "common",
    bioSkill: "medicae",
    bioImplant: "",
    bioAdvanced: false,
    bioLarge: false,
    bioHaem: false,
    bioCycle: 0,
    bioLog: [],
    skillChoices: {},
    project: { accumulated: 0, shifts: 0, fatigue: 0, log: [] }
  };
}

function _sanitizeSkillChoices(raw, actorId) {
  const out = {};
  if (!isPlainObject(raw)) return out;
  let count = 0;
  for (const [k, v] of Object.entries(raw)) {
    if (PROTO_KEYS.has(k) || !/^\d{1,2}$/.test(k)) continue;
    if (typeof v !== "string") continue;
    const group = /^group:(\w+):(\d+)$/.exec(v);
    const skill = group && globalThis.game?.actors?.get?.(actorId)?.system?.groupSkills?.[group[1]]?.[Number(group[2])];
    const spec = skill?.specialty || skill?.name;
    out[k] = spec ? `group:${group[1]}:spec:${spec}` : v.slice(0, 240);
    if (++count >= 12) break;
  }
  return out;
}

function _sanitizeShiftLog(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.slice(-30).filter(isPlainObject).map(e => ({
    ...(e.request ? { request: _safeId(e.request) } : {}),
    n: _clampInt(e.n, 0, 9999, 0),
    rv: _clampInt(e.rv, 0, 100, 0),
    limit: _clampInt(e.limit, -500, 500, 0),
    dos: _clampInt(e.dos, -100, 100, 0),
    gain: _clampInt(e.gain, 0, 500, 0)
  }));
}

function _sanitizeBioLog(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.slice(-50).filter(isPlainObject).map(e => ({
    cycle: _clampInt(e.cycle, 0, 99, 0),
    roll: _clampInt(e.roll, 0, 100, 0),
    limit: _clampInt(e.limit, -500, 500, 0),
    dos: _clampInt(e.dos, -100, 100, 0),
    outcome: _safeStr(e.outcome, 80, ""),
    quality: _safeStr(e.quality, 24, "")
  }));
}

function _sanitizeProgress(raw, fallback = null) {
  const base = isPlainObject(fallback) ? fallback : { accumulated: 0, shifts: 0, fatigue: 0, log: [] };
  if (!isPlainObject(raw)) return { ...base, log: [...(base.log || [])] };
  return {
    accumulated: "accumulated" in raw ? _clampInt(raw.accumulated, 0, 500000, 0) : _clampInt(base.accumulated, 0, 500000, 0),
    shifts: "shifts" in raw ? _clampInt(raw.shifts, 0, 99999, 0) : _clampInt(base.shifts, 0, 99999, 0),
    fatigue: "fatigue" in raw ? _clampInt(raw.fatigue, 0, 99999, 0) : _clampInt(base.fatigue, 0, 99999, 0),
    log: "log" in raw ? _sanitizeShiftLog(raw.log) : _sanitizeShiftLog(base.log)
  };
}

/** Нормализует и санитизирует объект проекта Мастерской. */
export function sanitizeCraftProject(raw, { existing = null, fallbackOwnerId = "" } = {}) {
  if (!isPlainObject(raw)) return null;
  const tpl = existing ? { ...createCraftProjectTemplate(existing.mode), ...existing } : createCraftProjectTemplate(raw.mode);
  const id = _safeId(raw.id) || _safeId(existing?.id) || _genId();
  const mode = VALID_MODES.has(raw.mode) ? raw.mode : (VALID_MODES.has(tpl.mode) ? tpl.mode : "craft");
  const baseBankRaw = "baseBank" in raw ? raw.baseBank : tpl.baseBank;
  const baseBank = (baseBankRaw === null || baseBankRaw === undefined || baseBankRaw === "")
    ? null
    : _clampInt(baseBankRaw, 1, 100000, 1);
  const rawBioSkill = VALID_BIO_SKILLS.has(raw.bioSkill) ? raw.bioSkill : (VALID_BIO_SKILLS.has(tpl.bioSkill) ? tpl.bioSkill : "medicae");
  const bioSkill = (rawBioSkill === "chymistry" || rawBioSkill === "chymist") ? "chymistryAndChymist" : rawBioSkill;

  return {
    id,
    title: "title" in raw ? _safeStr(raw.title, 140, "") : _safeStr(tpl.title, 140, ""),
    collapsed: "collapsed" in raw ? Boolean(raw.collapsed) : Boolean(tpl.collapsed),
    mode,
    crafterId: "crafterId" in raw ? _safeStr(raw.crafterId, 64, "") : _safeStr(tpl.crafterId, 64, ""),
    createdBy: _safeStr(existing?.createdBy || raw.createdBy || fallbackOwnerId, 64, ""),
    categoryKey: "categoryKey" in raw ? _safeStr(raw.categoryKey, 48, "bolt") : _safeStr(tpl.categoryKey, 48, "bolt"),
    rarity: "rarity" in raw ? _clampInt(raw.rarity, -10, 10, 1) : _clampInt(tpl.rarity, -10, 10, 1),
    quality: VALID_QUALITIES.has(raw.quality) ? raw.quality : (VALID_QUALITIES.has(tpl.quality) ? tpl.quality : "common"),
    toolKey: "toolKey" in raw ? _safeStr(raw.toolKey, 32, "common") : _safeStr(tpl.toolKey, 32, "common"),
    gmMod: "gmMod" in raw ? _clampInt(raw.gmMod, -200, 200, 0) : _clampInt(tpl.gmMod, -200, 200, 0),
    assistants: "assistants" in raw ? _clampInt(raw.assistants, 0, 20, 0) : _clampInt(tpl.assistants, 0, 20, 0),
    baseBank,
    machineSize: "machineSize" in raw ? _clampInt(raw.machineSize, 0, 20, 0) : _clampInt(tpl.machineSize, 0, 20, 0),
    improve: "improve" in raw ? Boolean(raw.improve) : Boolean(tpl.improve),
    monotony: "monotony" in raw ? Boolean(raw.monotony) : Boolean(tpl.monotony),
    slowShift: "slowShift" in raw ? Boolean(raw.slowShift) : Boolean(tpl.slowShift),
    researchKind: VALID_RESEARCH.has(raw.researchKind) ? raw.researchKind : (VALID_RESEARCH.has(tpl.researchKind) ? tpl.researchKind : "blueprint"),
    vatKey: VALID_QUALITIES.has(raw.vatKey) ? raw.vatKey : (VALID_QUALITIES.has(tpl.vatKey) ? tpl.vatKey : "common"),
    bioTarget: VALID_QUALITIES.has(raw.bioTarget) ? raw.bioTarget : (VALID_QUALITIES.has(tpl.bioTarget) ? tpl.bioTarget : "common"),
    bioSkill,
    bioImplant: "bioImplant" in raw ? _safeStr(raw.bioImplant, 140, "") : _safeStr(tpl.bioImplant, 140, ""),
    bioAdvanced: "bioAdvanced" in raw ? Boolean(raw.bioAdvanced) : Boolean(tpl.bioAdvanced),
    bioLarge: "bioLarge" in raw ? Boolean(raw.bioLarge) : Boolean(tpl.bioLarge),
    bioHaem: "bioHaem" in raw ? Boolean(raw.bioHaem) : Boolean(tpl.bioHaem),
    bioCycle: "bioCycle" in raw ? _clampInt(raw.bioCycle, 0, 99, 0) : _clampInt(tpl.bioCycle, 0, 99, 0),
    bioLog: "bioLog" in raw ? _sanitizeBioLog(raw.bioLog) : _sanitizeBioLog(tpl.bioLog),
    skillChoices: "skillChoices" in raw ? _sanitizeSkillChoices(raw.skillChoices, raw.crafterId ?? tpl.crafterId) : _sanitizeSkillChoices(tpl.skillChoices, tpl.crafterId),
    project: "project" in raw ? _sanitizeProgress(raw.project, tpl.project) : _sanitizeProgress(tpl.project)
  };
}

/** Применяет частичный патч только к изменённым полям существующего проекта. */
export function applyCraftPatch(existing, patch) {
  if (!isPlainObject(existing) || !isPlainObject(patch)) return null;
  const merged = { ...existing };
  for (const [k, v] of Object.entries(patch)) {
    if (PROTO_KEYS.has(k) || k === "id" || k === "createdBy") continue;
    if (k === "project" && isPlainObject(v)) {
      merged.project = { ...(existing.project || {}), ...v };
    } else if (k === "skillChoices" && isPlainObject(v)) {
      merged.skillChoices = v;
    } else {
      merged[k] = v;
    }
  }
  return sanitizeCraftProject(merged, { existing });
}

/** Может ли пользователь видеть крафтера в общем проекте партии. */
export function canViewCraftActor(actor, user = globalThis.game?.user) {
  if (!actor || !user) return false;
  if (user.isGM) return true;
  if (hasOwnerPerm(actor, user)) return true;
  if (actor.hasPlayerOwner) return true;
  try {
    if (actor.testUserPermission?.(user, "OBSERVER") || actor.testUserPermission?.(user, "LIMITED")) return true;
  } catch { /* ignore */ }
  return false;
}

/** Может ли пользователь бросать смены/циклы от имени этого крафтера (требует права OWNER или ГМ). */
export function canControlCraftActor(actor, user = globalThis.game?.user) {
  if (!actor || !user) return false;
  if (user.isGM) return true;
  return hasOwnerPerm(actor, user);
}

/** Может ли пользователь редактировать/удалять этот проект Мастерской. */
export function canEditCraftProject(proj, user = globalThis.game?.user) {
  if (!user) return false;
  if (user.isGM) return true;
  if (!proj) return true;
  if (proj.crafterId) {
    const actor = globalThis.game?.actors?.get?.(proj.crafterId);
    if (actor) return hasOwnerPerm(actor, user);
  }
  return !proj.createdBy || proj.createdBy === user.id;
}

function _canAssignCrafter(crafterId, user) {
  if (!user) return false;
  if (user.isGM || !crafterId) return true;
  const actor = globalThis.game?.actors?.get?.(crafterId);
  return Boolean(actor && hasOwnerPerm(actor, user));
}

export function registerCraftRefresher(fn) {
  if (typeof fn === "function") _refreshers.add(fn);
}

export function unregisterCraftRefresher(fn) {
  _refreshers.delete(fn);
}

export function notifyCraftRefresh() {
  for (const fn of [..._refreshers]) {
    try { fn(); } catch (e) { console.warn("warhammer-dbc | craft refresh:", e); }
  }
}

export function enqueueCraftWrite(fn) {
  const next = _writeQueue.then(fn, fn);
  _writeQueue = next.catch(() => {});
  return next;
}

let _craftCacheRaw = null;
let _craftCacheList = null;

/** Загружает общий список проектов Мастерской из настройки мира (с кэшем по ссылке raw). */
export function loadCraftProjects() {
  const g = globalThis.game;
  let raw = null;
  try {
    raw = g?.settings?.get?.(NS, CRAFT_SETTING);
  } catch {
    raw = null;
  }
  if (!Array.isArray(raw)) return [];
  if (raw === _craftCacheRaw && _craftCacheList) return _craftCacheList.map(p => structuredClone(p));
  const out = [];
  const seen = new Set();
  for (const item of raw) {
    const clean = sanitizeCraftProject(item);
    if (!clean || seen.has(clean.id)) continue;
    seen.add(clean.id);
    out.push(clean);
    if (out.length >= MAX_CRAFT_PROJECTS) break;
  }
  _craftCacheRaw = raw;
  _craftCacheList = out;
  return out.map(p => structuredClone(p));
}

function _isBlankPlaceholder(p) {
  if (!p) return true;
  const blank = createCraftProjectTemplate();
  if (Object.keys(blank).some(key => !["id", "createdBy", "collapsed", "project", "bioLog", "skillChoices"].includes(key) && p[key] !== blank[key])) return false;
  return !p.title && !Object.keys(p.skillChoices || {}).length && !p.project?.fatigue
    && (Number(p.project?.accumulated) || 0) === 0
    && (Number(p.project?.shifts) || 0) === 0
    && !(p.project?.log?.length)
    && (Number(p.bioCycle) || 0) === 0
    && !p.bioImplant
    && !(p.bioLog?.length);
}

function _progressScore(p) {
  return (Number(p?.project?.accumulated) || 0) * 10
    + (Number(p?.project?.shifts) || 0) * 5
    + (Number(p?.bioCycle) || 0) * 10
    + (p?.title ? 3 : 0)
    + (p?.bioImplant ? 3 : 0);
}

/** Объединяет старые личные флаги пользователей `flags.warhammer-dbc.craftProjects` в общий список мира. */
export function mergeLegacyCraftProjects(existingWorldList = [], userBuckets = []) {
  const byId = new Map();
  for (const item of (Array.isArray(existingWorldList) ? existingWorldList : [])) {
    const clean = sanitizeCraftProject(item);
    if (clean) byId.set(clean.id, clean);
  }
  for (const bucket of (Array.isArray(userBuckets) ? userBuckets : [])) {
    const userId = _safeStr(bucket?.userId || "", 64, "");
    const list = Array.isArray(bucket?.projects) ? bucket.projects : [];
    for (const raw of list) {
      const clean = sanitizeCraftProject(raw, { fallbackOwnerId: userId });
      if (!clean) continue;
      const prev = byId.get(clean.id);
      if (!prev || _progressScore(clean) > _progressScore(prev)) {
        byId.set(clean.id, clean);
      }
    }
  }
  const all = [...byId.values()];
  const meaningful = all.filter(p => !_isBlankPlaceholder(p));
  const picked = meaningful.length ? meaningful : all.slice(0, 1);
  return picked.slice(0, MAX_CRAFT_PROJECTS);
}

/** Одноразовая миграция существующих личных проектов ГМа и игроков в общее хранилище мира. */
export async function migrateLegacyCraftProjects() {
  const g = globalThis.game;
  if (!g?.user || g.user !== g.users?.activeGM) return false;
  try {
    if (g.settings.get(NS, CRAFT_MIGRATED_SETTING)) return false;
  } catch {
    return false;
  }
  return enqueueCraftWrite(async () => {
    const existing = loadCraftProjects();
    const buckets = [];
    for (const u of (g.users?.contents ?? g.users ?? [])) {
      const legacy = u?.getFlag?.(NS, LEGACY_USER_FLAG);
      if (Array.isArray(legacy?.projects) && legacy.projects.length) {
        buckets.push({ userId: u.id, projects: legacy.projects });
      }
    }
    const merged = mergeLegacyCraftProjects(existing, buckets);
    if (merged.length) {
      await g.settings.set(NS, CRAFT_SETTING, merged);
    }
    await g.settings.set(NS, CRAFT_MIGRATED_SETTING, true);
    notifyCraftRefresh();
    return merged.length > existing.length;
  });
}

/** Применяет серверно-аутентифицированный запрос `whCraftOp` на стороне активного ГМа. */
export async function applyCraftOpAsGM(req, requester) {
  const g = globalThis.game;
  const isAuthGM = Boolean(g?.user?.isGM && (!g.users?.activeGM || g.user === g.users.activeGM));
  if (!isPlainObject(req) || !requester || !isAuthGM) return false;
  const op = String(req.op || "");
  return enqueueCraftWrite(async () => {
    const list = loadCraftProjects();

    if (op === "shift") {
      const index = list.findIndex(p => p.id === req.projectId);
      const project = list[index];
      const actor = g.actors?.get(project?.crafterId);
      if (!project || !actor || !canControlCraftActor(actor, requester) || project.crafterId !== req.crafterId) return false;
      const previous = project.project;
      if (previous.shifts !== req.expected || !isPlainObject(req.entry)) return false;
      const [entry] = _sanitizeShiftLog([{ ...req.entry, n: previous.shifts + 1 }]);
      const next = {
        accumulated: previous.accumulated + entry.gain,
        shifts: previous.shifts + 1,
        fatigue: previous.fatigue + 1,
        log: [...previous.log, entry].slice(-30)
      };
      list[index] = applyCraftPatch(project, { project: next });
      const fatigue = actor.system.fatigue?.value ?? 0;
      if (!await actor.update({ "system.fatigue.value": fatigue + 1 })) return false;
      try {
        await g.settings.set(NS, CRAFT_SETTING, list);
      } catch (error) {
        await actor.update({ "system.fatigue.value": fatigue });
        throw error;
      }
      notifyCraftRefresh();
      return true;
    }

    if (op === "upsert") {
      if (!isPlainObject(req.project)) return false;
      const reqId = _safeId(req.project.id);
      const idx = reqId ? list.findIndex(p => p.id === reqId) : -1;
      const existing = idx >= 0 ? list[idx] : null;
      if (existing && !canEditCraftProject(existing, requester)) return false;
      if (!existing && list.length >= MAX_CRAFT_PROJECTS) return false;
      const clean = sanitizeCraftProject(req.project, { existing, fallbackOwnerId: requester.id });
      if (!clean) return false;
      if (!_canAssignCrafter(clean.crafterId, requester)) return false;
      if (idx >= 0) list[idx] = clean;
      else list.push(clean);
      await g.settings.set(NS, CRAFT_SETTING, list);
      notifyCraftRefresh();
      return true;
    }

    if (op === "patch") {
      const pid = _safeId(req.projectId);
      if (!pid || !isPlainObject(req.patch)) return false;
      const idx = list.findIndex(p => p.id === pid);
      if (idx < 0) return false;
      const existing = list[idx];
      if (!canEditCraftProject(existing, requester)) return false;
      if ("crafterId" in req.patch && !_canAssignCrafter(_safeStr(req.patch.crafterId, 64, ""), requester)) {
        return false;
      }
      const next = applyCraftPatch(existing, req.patch);
      if (!next) return false;
      list[idx] = next;
      await g.settings.set(NS, CRAFT_SETTING, list);
      notifyCraftRefresh();
      return true;
    }

    if (op === "delete") {
      const pid = _safeId(req.projectId);
      if (!pid) return false;
      const existing = list.find(p => p.id === pid);
      if (!existing) return false;
      if (!canEditCraftProject(existing, requester)) return false;
      const next = list.filter(p => p.id !== pid);
      await g.settings.set(NS, CRAFT_SETTING, next);
      notifyCraftRefresh();
      return true;
    }

    return false;
  });
}

async function _dispatchCraftOp(payload) {
  const g = globalThis.game;
  if (!g?.user) return false;
  if (g.user.isGM && (!g.users?.activeGM || g.user === g.users.activeGM)) {
    return applyCraftOpAsGM(payload, g.user);
  }
  if (!g.users?.activeGM) {
    globalThis.ui?.notifications?.warn("Для синхронизации проектов Мастерской нужен активный ГМ в сети.");
    return false;
  }
  return Boolean(await sendGmRequest("whCraftOp", { ...payload, ts: Date.now() }));
}

export async function upsertCraftProject(project) {
  const clean = sanitizeCraftProject(project, { fallbackOwnerId: globalThis.game?.user?.id || "" });
  if (!clean) return false;
  return _dispatchCraftOp({ op: "upsert", project: clean });
}

/** Смена подтверждается записью с тем же идентификатором в журнале проекта. */
export async function commitCraftShift(proj, entry) {
  const request = _genId();
  const expected = proj.project.shifts;
  const sent = await _dispatchCraftOp({
    op: "shift", projectId: proj.id, crafterId: proj.crafterId, expected, entry: { ...entry, request }
  });
  if (!sent) return null;
  const until = Date.now() + 8000;
  do {
    const current = loadCraftProjects().find(p => p.id === proj.id)?.project;
    if (current?.log?.some(e => e.request === request)) return current;
    if (current && current.shifts !== expected) return null;
    await new Promise(resolve => setTimeout(resolve, 80));
  } while (Date.now() < until);
  return null;
}

export async function patchCraftProject(projectId, patch) {
  const pid = _safeId(projectId);
  if (!pid || !isPlainObject(patch)) return false;
  return _dispatchCraftOp({ op: "patch", projectId: pid, patch });
}

export async function deleteCraftProject(projectId) {
  const pid = _safeId(projectId);
  if (!pid) return false;
  return _dispatchCraftOp({ op: "delete", projectId: pid });
}

/** Идемпотентная регистрация настроек мира и GM-релея Мастерской (вызывается на init). */
export function registerCraftSync() {
  if (_systemRegistered) return;
  _systemRegistered = true;
  const g = globalThis.game;
  if (g?.settings?.register) {
    if (!g.settings.settings?.has?.(`${NS}.${CRAFT_SETTING}`)) {
      g.settings.register(NS, CRAFT_SETTING, {
        scope: "world",
        config: false,
        type: Array,
        default: [],
        onChange: () => { _craftCacheRaw = null; _craftCacheList = null; notifyCraftRefresh(); }
      });
    }
    if (!g.settings.settings?.has?.(`${NS}.${CRAFT_MIGRATED_SETTING}`)) {
      g.settings.register(NS, CRAFT_MIGRATED_SETTING, {
        scope: "world",
        config: false,
        type: Boolean,
        default: false
      });
    }
  }
  installGmRelay();
  registerGmRequestHandler("whCraftOp", async (req, user) => {
    try { await applyCraftOpAsGM(req, user); }
    catch (e) { console.error("Warhammer DBC | Мастерская whCraftOp:", e); }
  });
}
