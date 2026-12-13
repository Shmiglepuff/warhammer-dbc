// module/apps/cogitator/model.mjs
// Модель данных когитаторов, работа с JournalEntry/Folder и общий реестр открытых окон.

import { COG_SECURITY } from "../cogitator-gen.mjs";

export const NS = "warhammer-dbc";
export const FLAG = "cogitator";

export const secMod = (key) => (COG_SECURITY.find(s => s.key === key) || COG_SECURITY[2]).mod;
export const secLabel = (key) => (COG_SECURITY.find(s => s.key === key) || COG_SECURITY[2]).label;
export const rid = () => foundry.utils.randomID(8);

export function newPage(name = "Новая страница") {
  return {
    id: rid(),
    name,
    title: name.toUpperCase(),
    body: "=========================================\n  " + name.toUpperCase() + "\n=========================================\n\n  Текст страницы...\n",
    color: "",
    prompt: "ВВЕДИТЕ КОМАНДУ:",
    links: [],
    actions: [],
    image: "",
    input: false,
    inputMode: "log",
    inputShared: false,
    inputText: "",
    entries: {},
    logEntries: [],
    userLogs: {}
  };
}

export function newCogAction(type = "toggle") {
  const defaults = {
    toggle:     { label: "Блокировка шлюза", onLabel: "ОТКРЫТ", offLabel: "ЗАПЕРТ", state: false, text: "Состояние системы переключено через терминал.", locked: true },
    clue:       { label: "Выгрузить разведданные", text: "Расшифрованные координаты и коды доступа переданы в вокс-ленту.", locked: false, claimed: false },
    sceneDoors: { label: "Разблокировать переборки сцены", onLabel: "ОТКРЫТЫ", offLabel: "ЗАПЕРТЫ", state: false, text: "Переборки и шлюзы на текущей палубе переведены по команде когитатора.", locked: true },
    alarm:      { label: "Сирена тревоги", onLabel: "ТРЕВОГА", offLabel: "ШТАТНО", state: false, text: "По палубе разносится воющий сигнал боевой тревоги!", locked: false }
  };
  return { id: rid(), type, ...(defaults[type] || defaults.toggle) };
}

export function countCogActions(cog) {
  return (cog?.pages || []).reduce((n, p) => n + (Array.isArray(p?.actions) ? p.actions.length : 0), 0);
}

/** Команда ссылки: явная `command`, иначе выводим из токена (без скобок/пробелов). */
export function linkCommand(link) {
  const c = (link?.command || "").trim();
  if (c) return c.toLowerCase();
  return (link?.token || "").replace(/[\[\]\s]/g, "").toLowerCase();
}

export function defaultCogitator(title = "НОВЫЙ КОГИТАТОР") {
  const p = newPage("Главное меню");
  return {
    title,
    theme: { fg: "#33ff66", bg: "#020a04", accent: "#8dffb0", crt: true },
    clickableTokens: true,
    infoWard: 0,
    ownerUserId: "",
    ownerUserIds: [],
    hackedPages: [],
    binaryAccess: { techpriest: true, users: [] },
    startPage: p.id,
    pages: [p]
  };
}

/** Нормализованный массив ID игроков-владельцев (совместим со старым одиночным ownerUserId). */
export function getCogOwnerIds(cog) {
  const out = [];
  const seen = new Set();
  const push = (v) => {
    const s = typeof v === "string" ? v.trim() : "";
    if (s && !seen.has(s)) { seen.add(s); out.push(s); }
  };
  if (Array.isArray(cog?.ownerUserIds)) {
    for (const id of cog.ownerUserIds) push(id);
  }
  push(cog?.ownerUserId);
  return out;
}

/** Собрать патч `ownership.*` для JournalEntry при обновлении списка владельцев-игроков. */
export function buildOwnerOwnershipPatch(prevIds = [], nextIds = [], { makePrivate = null } = {}) {
  const L = globalThis.CONST?.DOCUMENT_OWNERSHIP_LEVELS || { NONE: 0, OBSERVER: 2, OWNER: 3, INHERIT: -1 };
  const prevSet = new Set((prevIds || []).filter(Boolean));
  const nextSet = new Set((nextIds || []).filter(Boolean));
  const patch = {};
  for (const uid of prevSet) {
    if (!nextSet.has(uid)) patch[`ownership.${uid}`] = L.INHERIT ?? -1;
  }
  for (const uid of nextSet) {
    patch[`ownership.${uid}`] = L.OWNER ?? 3;
  }
  if (makePrivate === true) patch["ownership.default"] = L.NONE ?? 0;
  else if (makePrivate === false) patch["ownership.default"] = L.OBSERVER ?? 2;
  return patch;
}

/** Может ли пользователь редактировать когитатор (ГМ или любой из назначенных владельцев-игроков). */
export function canEditCogitator(journal, user = globalThis.game?.user) {
  if (!user) return false;
  if (user.isGM) return true;
  if (!journal) return false;
  const cog = getCog(journal);
  if (getCogOwnerIds(cog).includes(user.id)) return true;
  const L = globalThis.CONST?.DOCUMENT_OWNERSHIP_LEVELS?.OWNER ?? 3;
  return Boolean(journal.isOwner || journal.testUserPermission?.(user, L));
}

/** Целевые страницы, которые уже представлены кликабельными ссылками в тексте экрана (чтобы не дублировать их кнопками снизу). */
export function extractInlineLinkTargets(page, clickableTokens = true) {
  const targets = new Set();
  if (!clickableTokens || !page) return targets;
  const body = String(page.body || "");
  const re = /【L:([^:】]+):([^】]*)】[\s\S]*?【\/L】/g;
  let m;
  while ((m = re.exec(body))) {
    if (m[1]) targets.add(m[1]);
  }
  for (const l of (page.links || [])) {
    const tok = String(l?.token || "").trim();
    if (tok && l?.target && body.includes(tok)) targets.add(l.target);
  }
  return targets;
}

/** Формат компактной метки времени для ленты когитатора-дневника. */
export function formatCogTimestamp(ts = Date.now()) {
  const d = new Date(Number(ts) || Date.now());
  const p2 = n => String(n).padStart(2, "0");
  return `${p2(d.getDate())}.${p2(d.getMonth() + 1)} ${p2(d.getHours())}:${p2(d.getMinutes())}`;
}

/** Вставить новую запись на вершину ленты (сверху вниз, как журнал Barotrauma). */
export function prependDiaryLogEntry(list, entry, max = 300) {
  const prev = Array.isArray(list) ? list : [];
  const text = String(entry?.text ?? "").trim().slice(0, 4000);
  if (!text) return [...prev];
  const ts = Number(entry?.ts) || Date.now();
  const next = {
    id: String(entry?.id || `${ts.toString(36)}-${Math.random().toString(36).slice(2, 7)}`),
    ts,
    stamp: String(entry?.stamp || formatCogTimestamp(ts)),
    authorId: String(entry?.authorId || ""),
    author: String(entry?.author || ""),
    text
  };
  return [next, ...prev].slice(0, Math.max(1, max));
}

/** Удалить запись из ленты по id. */
export function removeDiaryLogEntry(list, entryId) {
  const prev = Array.isArray(list) ? list : [];
  if (!entryId) return [...prev];
  return prev.filter(e => e && e.id !== entryId);
}

/**
 * Видит ли текущий пользователь защищённый (техножрец) текст?
 * ГМ — всегда; иначе техножрец (по умолчанию) или явно допущенный «знаток Бинарного Канта».
 */
export function userQualifiesBinary(cog) {
  if (game.user.isGM) return true;
  const acc = cog?.binaryAccess || {};
  if (Array.isArray(acc.users) && acc.users.includes(game.user.id)) return true;
  if (acc.techpriest !== false) {
    return game.actors.some(a => a.type === "character" && a.isOwner && a.system?.isTechpriest);
  }
  return false;
}

/** Все команды страницы: скрытые (links) + встроенные маркер-ссылки 【L:page:cmd】текст【/L】. */
export function pageCommands(page) {
  const cmds = [];
  for (const l of (page?.links || [])) if (l.target) cmds.push({ cmd: linkCommand(l), target: l.target });
  const re = /【L:([^:】]+):([^】]*)】([\s\S]*?)【\/L】/g;
  let m;
  while ((m = re.exec(page?.body || ""))) {
    const cmd = (m[2] || "").trim().toLowerCase() || m[3].replace(/[\[\]\s]/g, "").toLowerCase();
    cmds.push({ cmd, target: m[1] });
  }
  return cmds;
}

export function getCog(journal) { return journal?.getFlag(NS, FLAG) || null; }
export function isCog(j) { return !!j?.getFlag?.(NS, FLAG); }
export function listCogitators() {
  return game.journal.filter(j => isCog(j) && (game.user.isGM || j.testUserPermission(game.user, "OBSERVER")));
}

export function cogRoot() {
  return game.folders.find(f => f.type === "JournalEntry" && f.getFlag(NS, "cogRoot")) || null;
}

export function cogSubfolders(root) {
  return root ? game.folders.filter(f => f.folder?.id === root.id) : [];
}

let _cogRootPromise = null;
export async function ensureCogRoot() {
  if (!game.user.isGM) return cogRoot();
  if (_cogRootPromise) return _cogRootPromise;
  _cogRootPromise = (async () => {
    const all = game.folders.filter(f => f.type === "JournalEntry" && f.getFlag(NS, "cogRoot"));
    let root = all[0] || await Folder.create({ name: "КОГИТАТОРЫ", type: "JournalEntry", flags: { [NS]: { cogRoot: true } } });
    for (const dup of all.filter(f => f.id !== root.id)) {
      const childFolders = game.folders.filter(f => f.folder?.id === dup.id);
      if (childFolders.length) await Folder.updateDocuments(childFolders.map(f => ({ _id: f.id, folder: root.id })));
      const js = game.journal.filter(j => j.folder?.id === dup.id);
      if (js.length) await JournalEntry.updateDocuments(js.map(j => ({ _id: j.id, folder: root.id })));
      await dup.delete();
    }
    const valid = new Set([root.id, ...game.folders.filter(f => f.folder?.id === root.id).map(f => f.id)]);
    const strays = game.journal.filter(j => isCog(j) && !(j.folder && valid.has(j.folder.id)));
    if (strays.length) await JournalEntry.updateDocuments(strays.map(j => ({ _id: j.id, folder: root.id })));
    return root;
  })();
  try { return await _cogRootPromise; } finally { _cogRootPromise = null; }
}

export async function createCogitator(folderId) {
  const root = await ensureCogRoot();
  const data = defaultCogitator();
  return JournalEntry.create({
    name: "Когитатор: " + data.title,
    folder: folderId || root?.id || null,
    flags: { [NS]: { [FLAG]: data } }
  });
}

// ── Общий реестр открытых консолей и менеджера (без циклических импортов) ──
export const _consoles = new Map();
let _managerRef = null;
export function getCogManager() { return _managerRef; }
export function setCogManager(mgr) { _managerRef = mgr; }
export function refreshCogManager() { if (_managerRef?.rendered) _managerRef.render(false); }
