// module/constants/scene-nexus.mjs
// ════════════════════════════════════════════════════════════════════════
//  Нексус Сцен — именованные ГРУППЫ сцен (галерея + перемещение токенов) и
//  ОБЩАЯ Завеса на группу. Одна сцена может входить в несколько групп.
//  • Группы хранятся в мир-настройке "sceneGroups" (только ГМ пишет).
//  • Завеса группы лежит в самой группе (g.veil) — общая для всех её сцен.
//  • Сцены-«переходы» помечаются флагом сцены warhammer-dbc.nexus.open —
//    только на такие сцены игрок может телепортировать токен.
//  Модуль — единый источник резолва Завесы: и окно «Завеса», и варп-оверлей
//  берут состояние отсюда (сначала группа, иначе — легаси-флаг сцены).
// ════════════════════════════════════════════════════════════════════════

import { defaultVeil } from "./veil.mjs";
import { defaultEnv, normalizeEnv } from "./environment.mjs";
import { defaultShipMap, normalizeShipMap, autoPlaceShipNodes } from "./ship-map.mjs";

export const NEXUS_SCOPE   = "warhammer-dbc";
export const GROUPS_KEY    = "sceneGroups";      // мир-настройка (Array)
export const SCENE_FLAG    = "nexus";            // флаг сцены { open, entry, label }
export const GROUP_MODES   = new Set(["cards", "shipMap"]);
const VEIL_FLAG            = "veil";             // легаси-флаг Завесы на сцене

const NIGHT_LIGHTS = new Set(["bright", "normal", "dim", "dark"]);

export function defaultNightTerror() {
  return { terror: 0, light: "normal", shift: 0, showFear: false, syncDarkness: false };
}

export function normalizeNightTerror(raw) {
  const def = defaultNightTerror();
  if (!raw || typeof raw !== "object") return def;
  const terror = Math.max(0, Math.min(10, Math.round(Number(raw.terror) || 0)));
  const light = NIGHT_LIGHTS.has(raw.light) ? raw.light : "normal";
  const rawShift = Number(raw.shift) || 0;
  const shift = rawShift < 0 ? -1 : rawShift > 0 ? 1 : 0;
  return {
    terror,
    light,
    shift,
    showFear: Boolean(raw.showFear),
    syncDarkness: Boolean(raw.syncDarkness)
  };
}

export function isNexusSubgroupControlsOn() {
  try { return game.settings.get(NEXUS_SCOPE, "nexusSubgroupControls") !== false; }
  catch { return true; }
}

export function isNexusNightTerrorOn() {
  try { return game.settings.get(NEXUS_SCOPE, "nexusNightTerror") !== false; }
  catch { return true; }
}

// ── Группы: чтение/запись настройки ───────────────────────────────────────
export function sceneGroups() {
  const raw = game.settings.get(NEXUS_SCOPE, GROUPS_KEY);
  return Array.isArray(raw) ? raw : [];
}
async function saveGroups(list) {
  if (!game.user.isGM) return;
  await game.settings.set(NEXUS_SCOPE, GROUPS_KEY, list);
}
// Клон для безопасной правки (настройки — по ссылке кэшируются).
function cloneGroups() { return foundry.utils.deepClone(sceneGroups()); }

export function getGroup(id) { return sceneGroups().find(g => g.id === id) || null; }
export function getSubgroup(groupId, subId) {
  const g = getGroup(groupId);
  if (!g || !subId) return null;
  const sub = (g.subgroups || []).find(s => s.id === subId) || null;
  return sub ? { group: g, subgroup: sub } : null;
}
export function groupsForScene(sceneId) { return sceneGroups().filter(g => (g.sceneIds || []).includes(sceneId)); }
// Первичная группа сцены (для канвы/оверлея, когда сцена в нескольких группах).
export function primaryGroupForScene(sceneId) { return groupsForScene(sceneId)[0] || null; }
// Первичная подгруппа сцены внутри её первичной группы (если назначена).
export function primarySubgroupForScene(sceneId) {
  const g = primaryGroupForScene(sceneId);
  if (!g) return null;
  const sub = (g.subgroups || []).find(s => (s.sceneIds || []).includes(sceneId)) || null;
  return sub ? { group: g, subgroup: sub } : null;
}

// ── CRUD групп (ГМ) ───────────────────────────────────────────────────────
export async function createGroup(name = "Новая группа") {
  const list = cloneGroups();
  const g = { id: foundry.utils.randomID(), name: String(name || "Группа").trim() || "Группа",
    color: "#4dffa6", sceneIds: [], subgroups: [], veil: defaultVeil(), env: defaultEnv(), night: defaultNightTerror(), order: list.length };
  list.push(g);
  await saveGroups(list);
  return g.id;
}
export async function renameGroup(id, name) {
  const list = cloneGroups(); const g = list.find(x => x.id === id); if (!g) return;
  g.name = String(name || "").trim() || g.name; await saveGroups(list);
}
export async function setGroupColor(id, color) {
  const list = cloneGroups(); const g = list.find(x => x.id === id); if (!g) return;
  g.color = color || "#4dffa6"; await saveGroups(list);
}
export async function deleteGroup(id) {
  await saveGroups(cloneGroups().filter(g => g.id !== id));
}
export async function moveGroup(id, dir) {
  const list = cloneGroups().sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const i = list.findIndex(g => g.id === id); if (i < 0) return;
  const j = i + (dir < 0 ? -1 : 1); if (j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  list.forEach((g, k) => { g.order = k; });
  await saveGroups(list);
}
export async function addSceneToGroup(groupId, sceneId) {
  const list = cloneGroups(); const g = list.find(x => x.id === groupId); if (!g) return;
  g.sceneIds ||= [];
  if (!g.sceneIds.includes(sceneId)) g.sceneIds.push(sceneId);
  await saveGroups(list);
}
export async function removeSceneFromGroup(groupId, sceneId) {
  const list = cloneGroups(); const g = list.find(x => x.id === groupId); if (!g) return;
  g.sceneIds = (g.sceneIds || []).filter(s => s !== sceneId);
  for (const sg of (g.subgroups || [])) sg.sceneIds = (sg.sceneIds || []).filter(s => s !== sceneId);
  if (g.shipMap && Array.isArray(g.shipMap.nodes)) {
    g.shipMap.nodes = g.shipMap.nodes
      .map(n => ({ ...n, sceneIds: (n.sceneIds || []).filter(s => s !== sceneId) }))
      .filter(n => n.sceneIds.length > 0);
  }
  await saveGroups(list);
}

// ── Подгруппы внутри группы (визуальная организация + свои Завеса/Среда/Тьма) ──
export async function createSubgroup(groupId, name = "Подгруппа") {
  const list = cloneGroups(); const g = list.find(x => x.id === groupId); if (!g) return;
  (g.subgroups ||= []).push({ id: foundry.utils.randomID(), name: String(name || "Подгруппа").trim() || "Подгруппа", sceneIds: [] });
  await saveGroups(list);
}
export async function renameSubgroup(groupId, subId, name) {
  const list = cloneGroups(); const sg = list.find(x => x.id === groupId)?.subgroups?.find(s => s.id === subId); if (!sg) return;
  sg.name = String(name || "").trim() || sg.name; await saveGroups(list);
}
export async function deleteSubgroup(groupId, subId) {
  const list = cloneGroups(); const g = list.find(x => x.id === groupId); if (!g) return;
  g.subgroups = (g.subgroups || []).filter(s => s.id !== subId);  // сцены возвращаются в общий список группы
  await saveGroups(list);
}
export async function assignSceneToSub(groupId, subId, sceneId) {
  const list = cloneGroups(); const g = list.find(x => x.id === groupId); if (!g) return;
  if (!(g.sceneIds || []).includes(sceneId)) (g.sceneIds ||= []).push(sceneId);
  for (const sg of (g.subgroups || [])) sg.sceneIds = (sg.sceneIds || []).filter(s => s !== sceneId);
  const target = (g.subgroups || []).find(s => s.id === subId);
  if (target) (target.sceneIds ||= []).push(sceneId);
  await saveGroups(list);
}
export async function unassignScene(groupId, sceneId) {
  const list = cloneGroups(); const g = list.find(x => x.id === groupId); if (!g) return;
  for (const sg of (g.subgroups || [])) sg.sceneIds = (sg.sceneIds || []).filter(s => s !== sceneId);
  await saveGroups(list);
}

// ── Флаг сцены-«перехода» ──────────────────────────────────────────────────
export function sceneNexus(scene) {
  const f = scene?.getFlag?.(NEXUS_SCOPE, SCENE_FLAG) || {};
  return {
    open: !!f.open,
    entry: f.entry || null,
    label: f.label || "",
    grantedUsers: Array.isArray(f.grantedUsers) ? f.grantedUsers : []
  };
}

// ── Завеса: нормализация + резолв контейнера (подгруппа → группа → сцена) ──
export function normalizeVeil(raw) {
  const def = defaultVeil();
  if (!raw) return def;
  return {
    base:      Number(raw.base) || 0,
    manual:    Number(raw.manual) || 0,
    god:       raw.god || "",
    factors:   { ...def.factors, ...(raw.factors || {}) },
    rituals:   Array.isArray(raw.rituals) ? raw.rituals : [],
    log:       Array.isArray(raw.log) ? raw.log : [],
    anomalies: Array.isArray(raw.anomalies) ? raw.anomalies : []
  };
}

// Сохранить Завесу конкретной группы (ГМ).
export async function writeGroupVeil(groupId, veil) {
  const list = cloneGroups(); const g = list.find(x => x.id === groupId); if (!g) return;
  g.veil = veil; await saveGroups(list);
}
// Сохранить / сбросить переопределение Завесы конкретной подгруппы (ГМ).
export async function writeSubgroupVeil(groupId, subId, veil) {
  const list = cloneGroups();
  const sg = list.find(x => x.id === groupId)?.subgroups?.find(s => s.id === subId);
  if (!sg) return;
  sg.veil = veil;
  await saveGroups(list);
}
export async function clearSubgroupVeil(groupId, subId) {
  const list = cloneGroups();
  const sg = list.find(x => x.id === groupId)?.subgroups?.find(s => s.id === subId);
  if (!sg) return;
  delete sg.veil;
  await saveGroups(list);
}

// Контейнер Завесы для сцены или явно указанной группы/подгруппы: { kind, id, groupId?, subId?, label, hasOverride?, read(), write(veil), clear?() }.
function missingVeilScope(opts) {
  return {
    kind: "missing", id: null, groupId: opts.groupId, subId: opts.subId,
    label: "Группа или подгруппа удалена",
    read: () => defaultVeil(),
    write: () => {
      globalThis.ui?.notifications?.warn?.("Завеса не изменена. Выберите существующую группу или подгруппу.");
      return false;
    }
  };
}

export function resolveVeilContainer(scene, opts = null) {
  if (opts?.groupId && opts?.subId) {
    const found = getSubgroup(opts.groupId, opts.subId);
    if (found) {
      const { group, subgroup } = found;
      return {
        kind: "subgroup",
        id: `${group.id}:${subgroup.id}`,
        groupId: group.id,
        subId: subgroup.id,
        label: `${group.name} / ${subgroup.name}`,
        hasOverride: !!subgroup.veil,
        read:  () => normalizeVeil(subgroup.veil || group.veil),
        write: (v) => writeSubgroupVeil(group.id, subgroup.id, v),
        clear: () => clearSubgroupVeil(group.id, subgroup.id)
      };
    }
    return missingVeilScope(opts);
  }
  if (opts?.groupId) {
    const g = getGroup(opts.groupId);
    if (g) return {
      kind: "group", id: g.id, groupId: g.id, label: g.name,
      read:  () => normalizeVeil(g.veil),
      write: (v) => writeGroupVeil(g.id, v)
    };
    return missingVeilScope(opts);
  }
  if (scene && isNexusSubgroupControlsOn()) {
    const found = primarySubgroupForScene(scene.id);
    if (found?.subgroup?.veil) {
      const { group, subgroup } = found;
      return {
        kind: "subgroup",
        id: `${group.id}:${subgroup.id}`,
        groupId: group.id,
        subId: subgroup.id,
        label: `${group.name} / ${subgroup.name}`,
        hasOverride: true,
        read:  () => normalizeVeil(subgroup.veil),
        write: (v) => writeSubgroupVeil(group.id, subgroup.id, v),
        clear: () => clearSubgroupVeil(group.id, subgroup.id)
      };
    }
  }
  const g = scene ? primaryGroupForScene(scene.id) : null;
  if (g) return {
    kind: "group", id: g.id, groupId: g.id, label: g.name,
    read:  () => normalizeVeil(g.veil),
    write: (v) => writeGroupVeil(g.id, v)
  };
  return {
    kind: "scene", id: scene?.id || "", label: scene?.name || "",
    read:  () => normalizeVeil(scene?.getFlag?.(NEXUS_SCOPE, VEIL_FLAG)),
    write: (v) => scene?.setFlag?.(NEXUS_SCOPE, VEIL_FLAG, v)
  };
}

// Готовое состояние Завесы для сцены (для варп-оверлея у всех клиентов).
export function readVeilForScene(scene) { return resolveVeilContainer(scene).read(); }

// ── Окружающая среда: сцена override → подгруппа override → группа → сцена ─
export async function writeGroupEnv(groupId, env) {
  const list = cloneGroups(); const g = list.find(x => x.id === groupId); if (!g) return;
  g.env = env; await saveGroups(list);
}
export async function writeSubgroupEnv(groupId, subId, env) {
  const list = cloneGroups();
  const sg = list.find(x => x.id === groupId)?.subgroups?.find(s => s.id === subId);
  if (!sg) return;
  sg.env = env;
  await saveGroups(list);
}
export async function clearSubgroupEnv(groupId, subId) {
  const list = cloneGroups();
  const sg = list.find(x => x.id === groupId)?.subgroups?.find(s => s.id === subId);
  if (!sg) return;
  delete sg.env;
  await saveGroups(list);
}
// У сцены есть собственное окружение (override), перекрывающее группу/подгруппу?
export function envSceneHasOverride(scene) { return !!scene?.getFlag?.(NEXUS_SCOPE, "env"); }
export function envSubgroupHasOverride(sceneOrGroupId, subId = null) {
  if (subId) return !!getSubgroup(sceneOrGroupId, subId)?.subgroup?.env;
  return !!primarySubgroupForScene(sceneOrGroupId?.id)?.subgroup?.env;
}

// target: "scene" | "subgroup" | "group" | "auto"
export function resolveEnvContainer(scene, target = "auto", opts = null) {
  const subFound = opts?.groupId
    ? (opts.subId ? getSubgroup(opts.groupId, opts.subId) : null)
    : (scene ? primarySubgroupForScene(scene.id) : null);
  const g = (opts?.groupId ? getGroup(opts.groupId) : null)
    || subFound?.group
    || (scene ? primaryGroupForScene(scene.id) : null);
  const sceneC = {
    kind: "scene", id: scene?.id || "", label: scene?.name || "",
    read:  () => normalizeEnv(scene?.getFlag?.(NEXUS_SCOPE, "env")),
    write: (v) => scene?.setFlag?.(NEXUS_SCOPE, "env", v),
    clear: () => scene?.unsetFlag?.(NEXUS_SCOPE, "env")
  };
  const groupC = g ? {
    kind: "group", id: g.id, groupId: g.id, label: g.name,
    read:  () => normalizeEnv(g.env),
    write: (v) => writeGroupEnv(g.id, v)
  } : null;
  const subC = subFound ? {
    kind: "subgroup",
    id: `${subFound.group.id}:${subFound.subgroup.id}`,
    groupId: subFound.group.id,
    subId: subFound.subgroup.id,
    label: `${subFound.group.name} / ${subFound.subgroup.name}`,
    hasOverride: !!subFound.subgroup.env,
    read:  () => normalizeEnv(subFound.subgroup.env || subFound.group.env),
    write: (v) => writeSubgroupEnv(subFound.group.id, subFound.subgroup.id, v),
    clear: () => clearSubgroupEnv(subFound.group.id, subFound.subgroup.id)
  } : null;

  if (target === "scene") return sceneC;
  if (target === "subgroup") return subC || groupC || sceneC;
  if (target === "group") return groupC || sceneC;
  // auto (чтение): override сцены → override подгруппы (если включены настройки подгрупп) → группа → сцена
  if (envSceneHasOverride(scene)) return sceneC;
  if (isNexusSubgroupControlsOn() && subC?.hasOverride) return subC;
  return groupC || sceneC;
}
export function readEnvForScene(scene) { return resolveEnvContainer(scene).read(); }

// ── Тьма и Террор Повелителей Ночи на группе / подгруппе ──────────────────
export async function writeGroupNight(groupId, night) {
  const list = cloneGroups(); const g = list.find(x => x.id === groupId); if (!g) return;
  g.night = normalizeNightTerror(night);
  await saveGroups(list);
}
export async function writeSubgroupNight(groupId, subId, night) {
  const list = cloneGroups();
  const sg = list.find(x => x.id === groupId)?.subgroups?.find(s => s.id === subId);
  if (!sg) return;
  sg.night = normalizeNightTerror(night);
  await saveGroups(list);
}
export async function clearSubgroupNight(groupId, subId) {
  const list = cloneGroups();
  const sg = list.find(x => x.id === groupId)?.subgroups?.find(s => s.id === subId);
  if (!sg) return;
  delete sg.night;
  await saveGroups(list);
}

// ── Режим группы «Карта корабля» (shipMap) ────────────────────────────────
export function isShipMapGroup(g) {
  return Boolean(g && g.mode === "shipMap");
}

export async function setGroupMode(groupId, mode) {
  const nextMode = GROUP_MODES.has(mode) ? mode : "cards";
  const list = cloneGroups();
  const g = list.find(x => x.id === groupId);
  if (!g) return;
  g.mode = nextMode;
  if (nextMode === "shipMap" && !g.shipMap) g.shipMap = defaultShipMap();
  await saveGroups(list);
}

export async function updateGroupShipMap(groupId, patch = {}) {
  const list = cloneGroups();
  const g = list.find(x => x.id === groupId);
  if (!g) return;
  const cur = normalizeShipMap(g.shipMap);
  g.shipMap = normalizeShipMap({ ...cur, ...(patch || {}) });
  await saveGroups(list);
}

export async function setSubgroupDeckMeta(groupId, subId, { deckTier, deckColor } = {}) {
  const list = cloneGroups();
  const sg = list.find(x => x.id === groupId)?.subgroups?.find(s => s.id === subId);
  if (!sg) return;
  if (deckTier !== undefined) sg.deckTier = Math.max(0, Math.min(5, Math.round(Number(deckTier) || 0)));
  if (deckColor !== undefined) sg.deckColor = String(deckColor || "").trim();
  await saveGroups(list);
}

export async function createShipMapNode(groupId, { name, deckSubId = "", x = 50, y = 50, sceneId } = {}) {
  if (!sceneId) return null;
  const list = cloneGroups();
  const g = list.find(it => it.id === groupId);
  if (!g) return null;
  const sm = normalizeShipMap(g.shipMap);
  // Убираем сцену из любого прежнего узла, если она там была
  for (const n of sm.nodes) n.sceneIds = n.sceneIds.filter(id => id !== sceneId);
  sm.nodes = sm.nodes.filter(n => n.sceneIds.length > 0);
  const sub = deckSubId || (g.subgroups || []).find(sb => (sb.sceneIds || []).includes(sceneId))?.id || "";
  const id = foundry.utils.randomID();
  sm.nodes.push({
    id,
    name: String(name || "").trim(),
    deckSubId: sub,
    x: Number(x) || 50,
    y: Number(y) || 50,
    labelAbove: Number(y) < 38,
    sceneIds: [sceneId]
  });
  g.shipMap = normalizeShipMap(sm);
  await saveGroups(list);
  return id;
}

export async function moveShipMapNode(groupId, nodeId, x, y) {
  const list = cloneGroups();
  const g = list.find(it => it.id === groupId);
  if (!g) return;
  const sm = normalizeShipMap(g.shipMap);
  const node = sm.nodes.find(n => n.id === nodeId);
  if (!node) return;
  node.x = Number(x);
  node.y = Number(y);
  node.labelAbove = node.y < 38;
  g.shipMap = normalizeShipMap(sm);
  await saveGroups(list);
}

export async function addSceneToShipMapNode(groupId, nodeId, sceneId) {
  if (!sceneId) return;
  const list = cloneGroups();
  const g = list.find(it => it.id === groupId);
  if (!g) return;
  const sm = normalizeShipMap(g.shipMap);
  const target = sm.nodes.find(n => n.id === nodeId);
  if (!target) return;
  for (const n of sm.nodes) {
    if (n.id !== nodeId) n.sceneIds = n.sceneIds.filter(id => id !== sceneId);
  }
  if (!target.sceneIds.includes(sceneId)) target.sceneIds.push(sceneId);
  sm.nodes = sm.nodes.filter(n => n.sceneIds.length > 0);
  g.shipMap = normalizeShipMap(sm);
  await saveGroups(list);
}

export async function removeSceneFromShipMapNode(groupId, sceneId) {
  if (!sceneId) return;
  const list = cloneGroups();
  const g = list.find(it => it.id === groupId);
  if (!g) return;
  const sm = normalizeShipMap(g.shipMap);
  for (const n of sm.nodes) n.sceneIds = n.sceneIds.filter(id => id !== sceneId);
  sm.nodes = sm.nodes.filter(n => n.sceneIds.length > 0);
  g.shipMap = normalizeShipMap(sm);
  await saveGroups(list);
}

export async function renameShipMapNode(groupId, nodeId, name) {
  const list = cloneGroups();
  const g = list.find(it => it.id === groupId);
  if (!g) return;
  const sm = normalizeShipMap(g.shipMap);
  const node = sm.nodes.find(n => n.id === nodeId);
  if (!node) return;
  node.name = String(name || "").trim() || node.name;
  g.shipMap = normalizeShipMap(sm);
  await saveGroups(list);
}

export async function setShipMapNodeDeck(groupId, nodeId, deckSubId) {
  const list = cloneGroups();
  const g = list.find(it => it.id === groupId);
  if (!g) return;
  const sm = normalizeShipMap(g.shipMap);
  const node = sm.nodes.find(n => n.id === nodeId);
  if (!node) return;
  node.deckSubId = String(deckSubId || "").trim();
  g.shipMap = normalizeShipMap(sm);
  await saveGroups(list);
}

export async function deleteShipMapNode(groupId, nodeId) {
  const list = cloneGroups();
  const g = list.find(it => it.id === groupId);
  if (!g) return;
  const sm = normalizeShipMap(g.shipMap);
  sm.nodes = sm.nodes.filter(n => n.id !== nodeId);
  g.shipMap = normalizeShipMap(sm);
  await saveGroups(list);
}

export async function autoPopulateShipMap(groupId, sceneLookup) {
  const list = cloneGroups();
  const g = list.find(it => it.id === groupId);
  if (!g) return 0;
  const { nodes, placedCount } = autoPlaceShipNodes(g, sceneLookup, () => foundry.utils.randomID());
  if (!placedCount) return 0;
  const sm = normalizeShipMap(g.shipMap);
  sm.nodes = nodes;
  g.shipMap = normalizeShipMap(sm);
  await saveGroups(list);
  return placedCount;
}
