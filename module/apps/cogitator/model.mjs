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
    inputShared: false,
    inputText: "",
    entries: {}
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
    hackedPages: [],
    binaryAccess: { techpriest: true, users: [] },
    startPage: p.id,
    pages: [p]
  };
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
