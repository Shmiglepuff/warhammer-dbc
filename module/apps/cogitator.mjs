import { signedDeg } from "../helpers/test.mjs";
import { esc } from "../helpers/html.mjs";
import { sendGmRequest } from "../helpers/socket-auth.mjs";
// ════════════════════════════════════════════════════════════════════════
//  Когитаторы — постоянные терминалы-консоли (Warhammer DBC).
//  • Каждый когитатор = JournalEntry с данными во флаге warhammer-dbc.cogitator.
//  • Менеджер: список/создание/правка/доступ игрокам/удаление.
//  • Консоль: терминальный вид (моно, CRT), навигация по страницам через
//    кликабельные токены [1]/[0] в тексте; режимы Просмотр / Правка (ГМ).
//  Фаза 2: пароль, вход по броску, скрапкод/повреждение, вид техножреца.
// ════════════════════════════════════════════════════════════════════════

import { COG_PRESETS, COG_SECURITY, generateCogitator } from "./cogitator-gen.mjs";
import { WhAppBase } from "../sheets/v2/legacy-app.mjs";
const NS = "warhammer-dbc";
const FLAG = "cogitator";
const secMod = (key) => (COG_SECURITY.find(s => s.key === key) || COG_SECURITY[2]).mod;
const secLabel = (key) => (COG_SECURITY.find(s => s.key === key) || COG_SECURITY[2]).label;

const rid = () => foundry.utils.randomID(8);

function newPage(name = "Новая страница") {
  return { id: rid(), name, title: name.toUpperCase(),
    body: "=========================================\n  " + name.toUpperCase() + "\n=========================================\n\n  Текст страницы...\n",
    color: "", prompt: "ВВЕДИТЕ КОМАНДУ:", links: [],
    image: "", input: false, inputShared: false, inputText: "", entries: {} };
}
// Команда ссылки: явная `command`, иначе выводим из токена (без скобок/пробелов).
function linkCommand(link) {
  const c = (link?.command || "").trim();
  if (c) return c.toLowerCase();
  return (link?.token || "").replace(/[\[\]\s]/g, "").toLowerCase();
}
function defaultCogitator(title = "НОВЫЙ КОГИТАТОР") {
  const p = newPage("Главное меню");
  return { title, theme: { fg: "#33ff66", bg: "#020a04", accent: "#8dffb0", crt: true },
    clickableTokens: false, binaryAccess: { techpriest: true, users: [] },
    startPage: p.id, pages: [p] };
}

// Кодирование текста в двоичный код (Бинарный Кант).
function toBinary(str) {
  return String(str ?? "").split("").map(ch => ch.charCodeAt(0).toString(2).padStart(8, "0")).join(" ");
}

// ── Скрапкод: случайная еретическая мешанина (перегенерируется в реальном времени) ──
const SCRAP_WORDS = ["YOURS", "MINE", "DARK", "GODS", "FALL", "HERESY", "BLOOD", "CHAOS", "DEATH",
  "FEAR", "RUIN", "FLESH", "SOUL", "KNEEL", "OBEY", "DESPAIR", "DAMNED", "HELL", "VOID", "WARP",
  "SLAY", "BURN", "DECAY", "CORRUPT", "REPENT", "MALICE", "TORMENT", "SCREAM", "WE SEE YOU",
  "JOIN US", "NO ESCAPE", "THE END", "BLOOD GOD", "ALL IS DUST", "TURN BACK", "TOO LATE",
  "YOUR SOUL", "IS OURS", "HERETIC", "TZEENTCH", "KHORNE", "NURGLE", "SLAANESH", "THE FALLEN"];
const SCRAP_GLYPHS = "ABCDEFGHKLMNPQRSTUVWXYZ0123456789@#$%&*!?/\\|~^<>{}[]=+±§¤×÷¬";
function scrapChar() { return SCRAP_GLYPHS[Math.floor(Math.random() * SCRAP_GLYPHS.length)]; }
function scrapText(len) {
  len = Math.min(Math.max(len | 0, 24), 300);
  let out = "";
  while (out.length < len) {
    if (Math.random() < 0.10) out += SCRAP_WORDS[Math.floor(Math.random() * SCRAP_WORDS.length)];
    else { const n = 1 + Math.floor(Math.random() * 4); for (let i = 0; i < n; i++) out += scrapChar(); }
  }
  return out.slice(0, len);
}
// Видит ли текущий пользователь защищённый (техножрец) текст? ГМ — всегда; иначе
// техножрец (по умолчанию) или явно допущенный «знаток Бинарного Канта».
function userQualifiesBinary(cog) {
  if (game.user.isGM) return true;
  const acc = cog?.binaryAccess || {};
  if (Array.isArray(acc.users) && acc.users.includes(game.user.id)) return true;
  if (acc.techpriest !== false)
    return game.actors.some(a => a.type === "character" && a.isOwner && a.system?.isTechpriest);
  return false;
}
// Все команды страницы: скрытые (links) + встроенные маркер-ссылки 【L:page:cmd】текст【/L】.
function pageCommands(page) {
  const cmds = [];
  for (const l of (page?.links || [])) if (l.target) cmds.push({ cmd: linkCommand(l), target: l.target });
  const re = /【L:([^:】]+):([^】]*)】([\s\S]*?)【\/L】/g; let m;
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
// Корневая папка «КОГИТАТОРЫ» (флаг cogRoot). Создаёт при отсутствии (ГМ), сливает
// возможные дубли (гонка), переносит «бесхозные» когитаторы под неё. Блокировка от
// параллельных вызовов (кнопка контроля может сработать дважды).
let _cogRootPromise = null;
async function ensureCogRoot() {
  if (!game.user.isGM) return cogRoot();
  if (_cogRootPromise) return _cogRootPromise;
  _cogRootPromise = (async () => {
    const all = game.folders.filter(f => f.type === "JournalEntry" && f.getFlag(NS, "cogRoot"));
    let root = all[0] || await Folder.create({ name: "КОГИТАТОРЫ", type: "JournalEntry", flags: { [NS]: { cogRoot: true } } });
    // Слить дубли корня в один: их подпапки и когитаторы → в root, дубли удалить.
    for (const dup of all.filter(f => f.id !== root.id)) {
      const childFolders = game.folders.filter(f => f.folder?.id === dup.id);
      if (childFolders.length) await Folder.updateDocuments(childFolders.map(f => ({ _id: f.id, folder: root.id })));
      const js = game.journal.filter(j => j.folder?.id === dup.id);
      if (js.length) await JournalEntry.updateDocuments(js.map(j => ({ _id: j.id, folder: root.id })));
      await dup.delete();
    }
    // Бесхозные когитаторы → в root.
    const valid = new Set([root.id, ...game.folders.filter(f => f.folder?.id === root.id).map(f => f.id)]);
    const strays = game.journal.filter(j => isCog(j) && !(j.folder && valid.has(j.folder.id)));
    if (strays.length) await JournalEntry.updateDocuments(strays.map(j => ({ _id: j.id, folder: root.id })));
    return root;
  })();
  try { return await _cogRootPromise; } finally { _cogRootPromise = null; }
}
function cogRoot() { return game.folders.find(f => f.type === "JournalEntry" && f.getFlag(NS, "cogRoot")) || null; }
function cogSubfolders(root) { return root ? game.folders.filter(f => f.folder?.id === root.id) : []; }

async function createCogitator(folderId) {
  const root = await ensureCogRoot();
  const data = defaultCogitator();
  return JournalEntry.create({ name: "Когитатор: " + data.title, folder: folderId || root?.id || null, flags: { [NS]: { [FLAG]: data } } });
}

const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function safeCssColor(val, fallback) {
  const s = String(val ?? "").trim();
  if (/^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(s)) return s;
  if (/^(?:rgb|hsl)a?\(\s*[0-9.,%\s/+-]+\)$/i.test(s)) return s;
  if (/^[a-z]{3,20}$/i.test(s)) return s;
  return fallback;
}
function safeCssFont(val) {
  const s = String(val ?? "").trim();
  if (!s) return "";
  return /^[a-zA-Z0-9\s,'"-]{1,80}$/.test(s) ? s.replace(/["<>]/g, "") : "";
}
function safeCssSize(val) {
  const s = String(val ?? "").trim();
  if (!s) return "";
  return /^\d{1,3}(?:\.\d{1,2})?(?:px|rem|em|%)$/.test(s) ? s : "";
}
function buildCogStyle(d, page) {
  const fg = safeCssColor(page?.color || d?.theme?.fg, "#33ff66");
  const bg = safeCssColor(d?.theme?.bg, "#020a04");
  const accent = safeCssColor(d?.theme?.accent, "#8dffb0");
  const parts = [`--cog-fg:${fg}`, `--cog-bg:${bg}`, `--cog-accent:${accent}`];
  const font = safeCssFont(d?.theme?.font);
  if (font) parts.push(`--cog-font:${font}`);
  const size = safeCssSize(d?.theme?.size);
  if (size) parts.push(`--cog-size:${size}`);
  return parts.join("; ") + ";";
}
function safeImgUrl(url) {
  const s = String(url ?? "").trim();
  if (!s) return "";
  if (/^(?:javascript|vbscript|data:(?!image\/(?:png|jpeg|webp|gif|avif);))/i.test(s)) return "";
  return s;
}

// Обычный сегмент: экранируем; при clickable — легаси-токены links → кликабельные
// за один проход по открытому тексту, чтобы короткие токены ("1", "a", "data") не рвали HTML-теги.
function renderPlain(text, links, clickable) {
  const raw = String(text ?? "");
  if (!clickable || !Array.isArray(links) || !links.length) return esc(raw);
  const map = new Map();
  for (const link of links) {
    const tok = String(link?.token || "").trim();
    if (!tok || !link?.target || map.has(tok)) continue;
    map.set(tok, String(link.target));
  }
  if (!map.size) return esc(raw);
  const tokens = [...map.keys()].sort((a, b) => b.length - a.length);
  const re = new RegExp(tokens.map(escapeRegex).join("|"), "g");
  let out = "", last = 0, m;
  while ((m = re.exec(raw))) {
    if (m.index > last) out += esc(raw.slice(last, m.index));
    const tok = m[0];
    out += `<a class="cog-link" data-target="${esc(map.get(tok))}">${esc(tok)}</a>`;
    last = re.lastIndex;
  }
  if (last < raw.length) out += esc(raw.slice(last));
  return out;
}
// Рендер тела: маркеры 【L:page:cmd】текст【/L】 (ссылка) и 【TP】текст【/TP】 (техножрец →
// прочим двоичный код). opts: { clickable, qualifies }.
function renderBody(page, opts = {}) {
  const clickable = !!opts.clickable;
  const qualifies = opts.qualifies !== false;
  const gmView = !!opts.gmView;   // ГМ видит исходник скрапкода
  const raw = page?.body || "";
  const links = page?.links || [];
  const re = /【L:([^:】]+):([^】]*)】([\s\S]*?)【\/L】|【TP】([\s\S]*?)【\/TP】|【S】([\s\S]*?)【\/S】|【B】([\s\S]*?)【\/B】/g;
  let out = "", last = 0, m;
  while ((m = re.exec(raw))) {
    out += renderPlain(raw.slice(last, m.index), links, clickable);
    if (m[3] !== undefined) {                       // ссылка
      const inner = esc(m[3]);
      out += clickable ? `<a class="cog-link" data-target="${esc(m[1])}">${inner}</a>` : inner;
    } else if (m[4] !== undefined) {                // техножрец → бинарь
      out += qualifies ? `<span class="cog-tp">${esc(m[4])}</span>`
                       : `<span class="cog-binary" data-tooltip="Бинарный Кант">${esc(toBinary(m[4]))}</span>`;
    } else if (m[5] !== undefined) {                // скрапкод (повреждение)
      const inner = m[5];
      if (gmView) out += `<span class="cog-scrapcode cog-scrap-real">${esc(inner)}</span>`;
      else { const L = Math.min(Math.max(inner.length, 24), 300); out += `<span class="cog-scrapcode" data-len="${L}">${esc(scrapText(L))}</span>`; }
    } else {                                         // заблокировано (редакция)
      const inner = m[6];
      out += gmView ? `<span class="cog-locked cog-locked-real" data-tooltip="Виден только ГМ">${esc(inner)}</span>`
           : opts.unlocked ? `<span class="cog-decrypted" data-tooltip="Расшифровано взломом">${esc(inner)}</span>`
                    : `<span class="cog-locked" data-tooltip="Доступ закрыт">[ЗАБЛОКИРОВАНО]</span>`;
    }
    last = re.lastIndex;
  }
  out += renderPlain(raw.slice(last), links, clickable);
  return out;
}

// ── Менеджер когитаторов ────────────────────────────────────────────────────
export class CogitatorManager extends WhAppBase {
  static get defaultOptions() {
    return foundry.utils.mergeObject(super.defaultOptions, {
      id: "wh-cogitator-manager", classes: ["warhammer-dbc", "wh-holo", "wh-cog-manager"],
      title: "Когитаторы", template: "systems/warhammer-dbc/templates/apps/cogitator-manager.hbs",
      width: 760, height: 620, resizable: true
    });
  }
  getData() {
    const L = CONST.DOCUMENT_OWNERSHIP_LEVELS;
    const isGM = game.user.isGM;
    const root = cogRoot();
    const rootId = root?.id || null;
    const subs = cogSubfolders(root).sort((a, b) => a.name.localeCompare(b.name, "ru"));
    const validIds = new Set([rootId, ...subs.map(f => f.id)].filter(Boolean));

    const rows = listCogitators()
      .filter(j => j.folder && validIds.has(j.folder.id))
      .map(j => {
        const d = getCog(j);
        const start = d?.pages?.find(p => p.id === d.startPage) || d?.pages?.[0];
        const qualifies = isGM || userQualifiesBinary(d);
        let preview;
        if (!isGM && start?.locked) {
          preview = "[ДОСТУП ЗАКРЫТ]";
        } else {
          let rawPrev = String(start?.body || "")
            .replace(/【B】[\s\S]*?【\/B】/g, "[ЗАБЛОКИРОВАНО]");
          if (!qualifies) rawPrev = rawPrev.replace(/【TP】[\s\S]*?【\/TP】/g, "[БИНАРНЫЙ КАНТ]");
          if (!isGM) rawPrev = rawPrev.replace(/【S】[\s\S]*?【\/S】/g, "[СКРАПКОД]");
          preview = rawPrev
            .replace(/【L:[^】]*】|【\/L】|【TP】|【\/TP】|【S】|【\/S】/g, "")
            .split("\n").slice(0, 9).join("\n");
        }
        return { id: j.id, title: d?.title || j.name, pages: d?.pages?.length || 0,
          preview, fg: safeCssColor(d?.theme?.fg, "#33ff66"), bg: safeCssColor(d?.theme?.bg, "#020a04"),
          icon: COG_PRESETS[d?.preset]?.icon || "fa-terminal", sec: secLabel(d?.security).toLowerCase(),
          casting: CogCast.isCasting(j.id),
          playerAccess: (j.ownership?.default ?? 0) >= L.OBSERVER, folderId: j.folder?.id || "" };
      });

    const mkGroup = (id, name, deletable) => ({ id, name, deletable, rows: rows.filter(r => r.folderId === (id || "")) });
    const groups = [ mkGroup(rootId, "КОГИТАТОРЫ", false),
      ...subs.map(f => mkGroup(f.id, f.name, true)) ]
      .filter(g => isGM || g.rows.length);

    return { isGM, groups, hasRoot: !!root, casting: CogCast.isCasting() };
  }
  activateListeners(html) {
    super.activateListeners(html);
    const el = html[0] ?? html;
    el.querySelector("[data-act=create]")?.addEventListener("click", async () => {
      const root = await ensureCogRoot();
      const folderId = await this._promptCreate(root);
      if (folderId === undefined) return;
      const j = await createCogitator(folderId);
      this.render(false);
      openCogitator(j.id, true)._lastRenderPromise?.catch(() => {
        ui.notifications?.error("Не удалось открыть когитатор — подробности в консоли.");
      });
    });
    el.querySelector("[data-act=quick]")?.addEventListener("click", () => quickGenerate());
    el.querySelector("[data-act=caststop]")?.addEventListener("click", () => { CogCast.stop(); this.render(false); _consoles.forEach(c => c.rendered && c.render(false)); });
    el.querySelectorAll("[data-cast]").forEach(b => b.addEventListener("click", async () => {
      const jid = b.dataset.cast;
      try {
        if (CogCast.isCasting(jid)) CogCast.stop();
        else {
          const app = openCogitator(jid, false);
          await app._lastRenderPromise;
          CogCast.start(app);
          await app.render(false);
        }
        this.render(false);
      } catch (err) {
        console.error("warhammer-dbc | cogitator cast failed:", err);
        ui.notifications?.error("Не удалось запустить трансляцию когитатора — подробности в консоли.");
      }
    }));
    el.querySelector("[data-act=createfolder]")?.addEventListener("click", async () => {
      const name = await this._promptFolderName();
      if (name) { const root = await ensureCogRoot(); await Folder.create({ name, type: "JournalEntry", folder: root?.id || null }); this.render(false); }
    });

    // ── Drag-and-drop: тащим когитатор за ручку в папку ──
    el.querySelectorAll(".wh-cog-drag[data-cogid]").forEach(h => {
      h.addEventListener("dragstart", e => { e.dataTransfer.setData("text/plain", h.dataset.cogid); e.dataTransfer.effectAllowed = "move"; h.closest(".cgm-card")?.classList.add("dragging"); });
      h.addEventListener("dragend", () => h.closest(".cgm-card")?.classList.remove("dragging"));
    });
    el.querySelectorAll("[data-dropfolder]").forEach(zone => {
      zone.addEventListener("dragover", e => { e.preventDefault(); e.dataTransfer.dropEffect = "move"; zone.classList.add("drop-hover"); });
      zone.addEventListener("dragleave", e => { if (!zone.contains(e.relatedTarget)) zone.classList.remove("drop-hover"); });
      zone.addEventListener("drop", async e => {
        e.preventDefault(); zone.classList.remove("drop-hover");
        const j = game.journal.get(e.dataTransfer.getData("text/plain")); if (!j) return;
        const fid = zone.dataset.dropfolder || null;
        if ((j.folder?.id || "") !== (fid || "")) { await j.update({ folder: fid || null }); this.render(false); }
      });
    });
    el.querySelectorAll("[data-delfolder]").forEach(b => b.addEventListener("click", async (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      const f = game.folders.get(b.dataset.delfolder); if (!f) return;
      const ok = await foundry.applications.api.DialogV2.confirm({ classes: ["warhammer-dbc"], window: { title: "Удалить папку?" }, content: `<p>Удалить папку «${esc(f.name)}»? Когитаторы переместятся в корень.</p>`, rejectClose: false });
      if (ok) { await f.delete(); this.render(false); }
    }));
    el.querySelectorAll("[data-open]").forEach(b => b.addEventListener("click", () => {
      openCogitator(b.dataset.open, false)._lastRenderPromise?.catch(() => {
        ui.notifications?.error("Не удалось открыть когитатор — подробности в консоли.");
      });
    }));
    el.querySelectorAll("[data-edit]").forEach(b => b.addEventListener("click", () => {
      openCogitator(b.dataset.edit, true)._lastRenderPromise?.catch(() => {
        ui.notifications?.error("Не удалось открыть когитатор для правки — подробности в консоли.");
      });
    }));
    el.querySelectorAll("[data-access]").forEach(b => b.addEventListener("click", async () => {
      const j = game.journal.get(b.dataset.access); if (!j) return;
      const L = CONST.DOCUMENT_OWNERSHIP_LEVELS;
      const cur = j.ownership?.default ?? 0;
      await j.update({ "ownership.default": cur >= L.OBSERVER ? L.NONE : L.OBSERVER });
      this.render(false);
    }));
    el.querySelectorAll("[data-del]").forEach(b => b.addEventListener("click", async () => {
      const j = game.journal.get(b.dataset.del); if (!j) return;
      const ok = await foundry.applications.api.DialogV2.confirm({ classes: ["warhammer-dbc"], window: { title: "Удалить когитатор?" }, content: `<p>Удалить «${esc(j.name)}» безвозвратно?</p>`, rejectClose: false });
      if (ok) { await j.delete(); this.render(false); }
    }));
  }
  _promptFolderName() {
    return foundry.applications.api.DialogV2.prompt({
      classes: ["warhammer-dbc"],
      window: { title: "Новая папка" },
      content: `<div class="cog-dlg"><label>Название папки<input name="fn" autofocus/></label></div>`,
      ok: { label: "Создать", callback: (_ev, btn) => (btn.form?.querySelector("[name=fn]")?.value || "").trim() },
      rejectClose: false
    });
  }
  async _promptCreate(root) {
    const subs = cogSubfolders(root).sort((a, b) => a.name.localeCompare(b.name, "ru"));
    const opts = [`<option value="${esc(root?.id || "")}">КОГИТАТОРЫ (корень)</option>`,
      ...subs.map(f => `<option value="${esc(f.id)}">${esc(f.name)}</option>`)].join("");
    const res = await foundry.applications.api.DialogV2.prompt({
      classes: ["warhammer-dbc"],
      window: { title: "Новый когитатор" },
      content: `<div class="cog-dlg"><label>Папка<select name="folder">${opts}</select></label></div>`,
      ok: { label: "Создать", callback: (_ev, btn) => btn.form?.querySelector("[name=folder]")?.value ?? "" },
      rejectClose: false
    });
    return res === null ? undefined : res;
  }
}

// ── Консоль (просмотр / правка) ─────────────────────────────────────────────
export class CogitatorConsole extends WhAppBase {
  static get defaultOptions() {
    return foundry.utils.mergeObject(super.defaultOptions, {
      classes: ["warhammer-dbc", "wh-cogterm"],
      template: "systems/warhammer-dbc/templates/apps/cogitator.hbs",
      width: 720, height: 660, resizable: true
    });
  }
  constructor(journalId, edit = false, options = {}) {
    super(foundry.utils.mergeObject({ id: "wh-cog-" + journalId }, options, { inplace: false }));
    this.journalId = journalId;
    this.mode = "view";
    this.currentPageId = null;
    this.selectedPageId = null;
    this.draft = null;
    this.cmdMsg = "";
    this.asPlayer = false;   // ГМ: смотреть глазами игрока (бинарь/скрапкод)
    this._booted = false;    // заставка загрузки — только при первом открытии
    this._typedPage = null;  // печатная машинка — только при смене страницы
    this.unlocked = new Set();   // страницы, вскрытые взломом (локально у этого клиента)
    this.found = [];             // скрытые команды, найденные взломом на текущей странице
    this.lockUntil = 0;          // блокировка после неудачного взлома
    this._alarm = false;
    if (edit && game.user.isGM) this._initDraft();
  }
  _initDraft() {
    this._stopLockTimer();
    this._stopScrap();
    this.draft = foundry.utils.deepClone(getCog(this.journal)) || defaultCogitator();
    this.selectedPageId = this.draft.startPage || this.draft.pages[0]?.id;
    this.mode = "edit";
  }
  _getHeaderControls() {
    const controls = super._getHeaderControls ? super._getHeaderControls() : [];
    if (game.user.isGM) {
      controls.unshift(
        {
          action: "cog-eye",
          icon: "fa-solid fa-eye",
          label: "Глазами игрока ⇄ ГМ",
          onClick: () => {
            if (this.mode === "edit") { this.draft = null; this.mode = "view"; this.currentPageId = null; }
            this.asPlayer = !this.asPlayer;
            this.render(false);
          }
        },
        {
          action: "cog-cast",
          icon: "fa-solid fa-tower-broadcast",
          label: "Всем на экран",
          onClick: () => {
            if (CogCast.isCasting(this.journalId)) CogCast.stop();
            else CogCast.start(this);
            this.render(false);
          }
        },
        {
          action: "cog-edit",
          icon: "fa-solid fa-pen",
          label: "Правка ⇄ Консоль",
          onClick: () => {
            if (this.mode === "edit") { this.draft = null; this.mode = "view"; this.currentPageId = null; }
            else { this._initDraft(); }
            this.render(false);
          }
        }
      );
    }
    return controls;
  }

  // ── ПКМ-меню авторинга по телу страницы ──
  _showBodyMenu(ev, el) {
    const ta = el.querySelector("[name=page-body]");
    if (!ta) return;
    const d = this.draft;
    const page = this._page(d, this.selectedPageId);
    const s = ta.selectionStart, e = ta.selectionEnd;   // фиксируем выделение
    const hasSel = s !== e;
    this._closeBodyMenu?.();
    document.querySelectorAll(".cog-ctxmenu").forEach(n => n.remove());
    const menu = document.createElement("div");
    menu.className = "cog-ctxmenu";
    let timer = null;
    const cleanup = () => {
      if (timer) { clearTimeout(timer); timer = null; }
      menu.remove();
      document.removeEventListener("mousedown", onOutside);
      if (this._closeBodyMenu === cleanup) this._closeBodyMenu = null;
    };
    const onOutside = e2 => { if (!menu.contains(e2.target)) cleanup(); };
    this._closeBodyMenu = cleanup;
    const item = (label, fn, disabled = false) => {
      const b = document.createElement("div");
      b.className = "cog-ctxitem" + (disabled ? " disabled" : "");
      b.textContent = label;
      if (!disabled) b.addEventListener("mousedown", ie => { ie.preventDefault(); cleanup(); fn(); });
      menu.appendChild(b);
    };
    const wrapSel = (pre, post) => {
      ta.value = ta.value.slice(0, s) + pre + ta.value.slice(s, e) + post + ta.value.slice(e);
      page.body = ta.value; this.render(false);
    };
    item("🔗 Сделать ссылкой…", () => this._linkDialog(ta, page, s, e), !hasSel);
    item("⚙ Требует техножреца (двоичный код)", () => wrapSel("【TP】", "【/TP】"), !hasSel);
    item("☠ Скрапкод (красная мешанина)", () => wrapSel("【S】", "【/S】"), !hasSel);
    item("🔒 Заблокировано ([ЗАБЛОКИРОВАНО] для игроков)", () => wrapSel("【B】", "【/B】"), !hasSel);
    item("🔑 Пароль / скрытая команда…", () => this._passwordDialog(page));
    item((d.clickableTokens ? "☑ " : "☐ ") + "Кликабельные токены", () => { d.clickableTokens = !d.clickableTokens; this.render(false); });
    menu.style.left = ev.clientX + "px"; menu.style.top = ev.clientY + "px";
    document.body.appendChild(menu);
    const r = menu.getBoundingClientRect();
    if (r.right > window.innerWidth) menu.style.left = (window.innerWidth - r.width - 6) + "px";
    if (r.bottom > window.innerHeight) menu.style.top = (window.innerHeight - r.height - 6) + "px";
    timer = setTimeout(() => { timer = null; document.addEventListener("mousedown", onOutside); }, 0);
  }
  async _linkDialog(ta, page, s, e) {
    const sel = ta.value.slice(s, e);
    const opts = this.draft.pages.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join("");
    const res = await foundry.applications.api.DialogV2.prompt({
      classes: ["warhammer-dbc"],
      window: { title: "Сделать ссылкой" },
      content: `<div class="cog-dlg"><label>Переход на страницу<select name="tgt">${opts}</select></label>`
        + `<label>Команда для ввода (пусто = из текста)<input name="cmd" placeholder="напр. 1"/></label>`
        + `<div class="cog-dlg-hint">Текст «${esc(sel)}» станет ссылкой (кликабельной при включённых токенах; команда работает всегда).</div></div>`,
      ok: {
        label: "Создать",
        callback: (_ev, btn) => ({
          tgt: btn.form?.querySelector("[name=tgt]")?.value || "",
          cmd: (btn.form?.querySelector("[name=cmd]")?.value || "").trim()
        })
      },
      rejectClose: false
    });
    if (!res) return;
    ta.value = ta.value.slice(0, s) + `【L:${res.tgt}:${res.cmd}】` + sel + `【/L】` + ta.value.slice(e);
    page.body = ta.value;
    this.render(false);
  }
  async _passwordDialog(page) {
    const opts = this.draft.pages.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join("");
    const res = await foundry.applications.api.DialogV2.prompt({
      classes: ["warhammer-dbc"],
      window: { title: "Пароль / скрытая команда" },
      content: `<div class="cog-dlg"><label>Пароль / команда<input name="pw" placeholder="напр. ADMIN2847" autofocus/></label>`
        + `<label>Переход на страницу<select name="tgt">${opts}</select></label>`
        + `<div class="cog-dlg-hint">Скрытая команда: не видна в тексте, срабатывает при вводе в консоли.</div></div>`,
      ok: {
        label: "Создать",
        callback: (_ev, btn) => ({
          pw: (btn.form?.querySelector("[name=pw]")?.value || "").trim(),
          tgt: btn.form?.querySelector("[name=tgt]")?.value || ""
        })
      },
      rejectClose: false
    });
    if (!res?.pw) return;
    (page.links ||= []).push({ token: "", command: res.pw, target: res.tgt });
    this.render(false);
  }
  get journal() { return game.journal.get(this.journalId); }
  get title() {
    return (getCog(this.journal)?.title || "Когитатор") + (this.mode === "edit" ? " — правка" : "");
  }
  _page(data, id) { return data?.pages?.find(p => p.id === id) || data?.pages?.[0] || null; }

  // Ввод команды/пароля: ищем ссылку, чья команда совпадает с введённым.
  _submitCommand(raw) {
    const cmd = (raw || "").trim();
    if (!cmd) return;
    const d = getCog(this.journal);
    const page = this._page(d, this.currentPageId);
    const norm = cmd.toLowerCase();
    if (this._lockLeft() > 0 && !game.user.isGM) {
      this.cmdMsg = `> ТЕРМИНАЛ ЗАБЛОКИРОВАН: ${this._lockLeft()} С`; this.render(false); return;
    }
    if (["взлом", "взломать", "hack", "override"].includes(norm)) { this._hack(); return; }
    const link = pageCommands(page).find(c => c.target && c.cmd === norm);
    if (link) { this.cmdMsg = ""; this.currentPageId = link.target; this.render(false); return; }
    // Универсальная команда «назад в меню», если не перехвачена явной ссылкой.
    if (["0", "назад", "back", "меню", "menu", "exit"].includes(norm) && d?.startPage && this.currentPageId !== d.startPage) {
      this.cmdMsg = ""; this.currentPageId = d.startPage; this.render(false); return;
    }
    this.cmdMsg = `> ${cmd}: КОМАНДА НЕ РАСПОЗНАНА`;
    this.render(false);
  }

  _lockLeft() { return Math.max(0, Math.ceil((this.lockUntil - Date.now()) / 1000)); }

  /** Чем взламываем: выбранный токен → назначенный персонаж → любой свой персонаж. */
  _hacker() {
    const tok = canvas?.tokens?.controlled?.find(t => t.actor?.isOwner)?.actor;
    if (tok) return tok;
    if (game.user.character) return game.user.character;
    return game.actors.find(a => a.type === "character" && a.isOwner && a.hasPlayerOwner) || null;
  }

  /**
   * Взлом: тест Tech-Use (без навыка — Интеллект −20) против защиты терминала.
   * Успех — закрытые блоки страницы читаются, скрытые команды показываются.
   * Провал — тревога и блокировка (20 с за степень), на 3+ степенях ГМ получает шёпот.
   */
  async _hack() {
    const d = getCog(this.journal);
    if (!d) return;
    if (this._lockLeft() > 0 && !game.user.isGM) {
      this.cmdMsg = `> ТЕРМИНАЛ ЗАБЛОКИРОВАН: ${this._lockLeft()} С`;
      this.render(false);
      return;
    }
    if (d.hackable === false) { this.cmdMsg = "> ЗАЩИТА НЕ ПОДДАЁТСЯ: УЗЕЛ ИЗОЛИРОВАН"; this.render(false); return; }
    const page = this._page(d, this.currentPageId);
    const actor = this._hacker();
    if (!actor) { this.cmdMsg = "> НЕТ ОПЕРАТОРА: ВЫБЕРИТЕ СВОЙ ТОКЕН"; this.render(false); return; }
    const sk = actor.system?.skills?.techUse;
    // rank/grantedRank — строки ("untrained" | "trained" | …); total уже учитывает штраф без навыка.
    const isRank = r => r && r !== "untrained";
    const trained = !!sk && (isRank(sk.rank) || isRank(sk.grantedRank));
    const base = Number.isFinite(Number(sk?.total)) && sk?.total !== undefined ? Number(sk.total)
      : ((actor.system?.characteristics?.int?.total ?? 25) - 20);
    const mod = secMod(d.security);
    const target = Math.max(1, base + mod);
    const roll = await new Roll("1d100").evaluate();
    const rv = roll.total;
    const dos = signedDeg(rv, target);
    const ok = dos > 0;
    const title = esc(d.title || this.journal.name);
    if (ok) {
      this.unlocked.add(page.id);
      const names = Object.fromEntries((d.pages || []).map(p => [p.id, p.name]));
      this.foundPage = page.id;
      this.found = (page.links || []).filter(l => !l.token && l.command && l.target).map(l => `${l.command} → ${names[l.target] || "?"}`);
      this.cmdMsg = `> ВЗЛОМ УСПЕШЕН (${dos} ст.)${this.found.length ? "" : (/【B】/.test(page.body || "") ? ": ДАННЫЕ РАСШИФРОВАНЫ" : ": СКРЫТЫХ ДАННЫХ НЕТ")}`;
      this._typedPage = null;
    } else {
      const secs = 20 * Math.abs(dos);
      this.lockUntil = Date.now() + secs * 1000;
      this._alarm = true;
      this.cmdMsg = `> ТРЕВОГА: НЕСАНКЦИОНИРОВАННЫЙ ДОСТУП. БЛОКИРОВКА ${secs} С`;
    }
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="wh-cog-hackmsg ${ok ? "ok" : "bad"}"><b><i class="fa-solid fa-terminal"></i> Взлом когитатора «${title}»</b>
        <div>Tech-Use${trained ? "" : " (без навыка, Инт −20)"} ${base}, защита «${secLabel(d.security)}» ${mod >= 0 ? "+" : ""}${mod} → предел <b>${target}</b></div>
        <div>1d100 = <b>${rv}</b> — ${ok ? `успех, ${dos} ст.` : `провал, ${Math.abs(dos)} ст.`}</div></div>`
    });
    if (!ok && dos <= -3) {
      ChatMessage.create({ content: `<b>Когитатор «${title}»:</b> ${esc(actor.name)} провалил взлом на ${Math.abs(dos)} ст. — дух машины разгневан, узел поднимает тревогу.`,
        whisper: game.users.filter(u => u.isGM).map(u => u.id) });
    }
    this.render(false);
  }

  // Сохранение записи дневника. ГМ/владелец пишет напрямую; игрок — через защищённый запрос ГМу.
  async _saveDiary(text) {
    const j = this.journal; if (!j) return;
    const d = getCog(j);
    const page = this._page(d, this.currentPageId);
    if (!page?.input) return;
    const shared = !!page.inputShared;
    const val = String(text ?? "").slice(0, 20000);
    if (game.user.isGM || j.isOwner) {
      const pages = foundry.utils.deepClone(d.pages || []);
      const pg = pages.find(p => p.id === page.id); if (!pg) return;
      if (shared) pg.inputText = val;
      else { (pg.entries ||= {})[game.user.id] = val; }
      await j.update({ [`flags.${NS}.${FLAG}.pages`]: pages });   // хук updateJournalEntry перерисует консоли
    } else {
      try {
        await sendGmRequest("cogitatorDiary", {
          journalId: this.journalId,
          pageId: page.id,
          text: val
        });
        this.cmdMsg = "> ЗАПИСЬ ОТПРАВЛЕНА";
      } catch (err) {
        console.warn("warhammer-dbc | cogitatorDiary:", err);
        this.cmdMsg = "> ОШИБКА ПЕРЕДАЧИ ЗАПИСИ";
      }
      this.render(false);
    }
  }

  _stopScrap() { if (this._scrapTimer) { clearInterval(this._scrapTimer); this._scrapTimer = null; } }
  _stopLockTimer() { if (this._lockTimer) { clearInterval(this._lockTimer); this._lockTimer = null; } }
  async close(options) {
    this._closeBodyMenu?.();
    this._stopScrap();
    this._stopLockTimer();
    const castEl = document.getElementById("wh-cog-cast");
    if (castEl?._scrap) { clearInterval(castEl._scrap); castEl._scrap = null; }
    if (CogCast.isCasting(this.journalId)) CogCast.stop();
    if (_consoles.get(this.journalId) === this) _consoles.delete(this.journalId);
    this._booted = false; this._typedPage = null;
    return super.close(options);
  }

  getData() {
    const j = this.journal;
    if (!j) return { missing: true };
    const isGM = game.user.isGM;

    if (this.mode === "edit") {
      const d = this.draft;
      const page = this._page(d, this.selectedPageId);
      this.selectedPageId = page?.id || null;
      const acc = d.binaryAccess ||= { techpriest: true, users: [] };
      return {
        edit: true, isGM,
        title: d.title, theme: d.theme,
        clickableTokens: !!d.clickableTokens,
        hackable: d.hackable !== false,
        securityOptions: COG_SECURITY.map(o => ({ ...o, modStr: (o.mod >= 0 ? "+" : "") + o.mod, selected: o.key === (d.security || "mid") })),
        binTechpriest: acc.techpriest !== false,
        players: game.users.filter(u => !u.isGM).map(u => ({ id: u.id, name: u.name, allowed: (acc.users || []).includes(u.id) })),
        startPage: d.startPage,
        pages: d.pages.map((p, i) => ({ id: p.id, name: p.name, selected: p.id === this.selectedPageId,
          idx: i, isFirst: i === 0, isLast: i === d.pages.length - 1 })),
        page: page ? {
          ...page,
          prompt: page.prompt ?? "ВВЕДИТЕ КОМАНДУ:",
          links: (page.links || []).map((lk, i) => ({ idx: i, token: lk.token, command: lk.command || "", target: lk.target })),
          pageOptions: d.pages.map(pp => ({ id: pp.id, name: pp.name }))
        } : null,
        pageOptions: d.pages.map(pp => ({ id: pp.id, name: pp.name }))
      };
    }

    const d = getCog(j);
    if (!this.currentPageId) this.currentPageId = d?.startPage || d?.pages?.[0]?.id || null;
    const page = this._page(d, this.currentPageId);
    const asPlayer = isGM && this.asPlayer;
    const qualifies = asPlayer ? false : userQualifiesBinary(d);
    const gmView = isGM && !asPlayer;
    // Страница-дневник: значение текущего пользователя (или общий текст) + сводка для ГМ.
    const inputPage   = !!page?.input;
    const inputShared = !!page?.inputShared;
    const inputValue  = inputPage
      ? (inputShared ? (page.inputText || "") : ((page.entries || {})[game.user.id] || ""))
      : "";
    const diaryEntries = (isGM && inputPage && !inputShared)
      ? Object.entries(page.entries || {})
          .map(([uid, txt]) => ({ name: game.users.get(uid)?.name || uid, text: txt }))
          .filter(e => e.text && e.text.trim())
      : [];
    const pageChanged = this._typedPage !== page?.id;
    const boot = !this._booted;
    const hasSecrets = /【B】/.test(page?.body || "") || (page?.links || []).some(l => !l.token && l.command);
    return {
      edit: false, isGM, asPlayer,
      boot, typeIt: pageChanged && !boot, pageId: page?.id || "",
      bootLines: boot ? bootLines(d) : [],
      broadcasting: isGM && CogCast.isCasting(this.journalId),
      hackable: d?.hackable !== false && (hasSecrets || this.unlocked.has(page?.id)),
      secLabel: secLabel(d?.security), lockLeft: this._lockLeft(), alarm: this._alarm,
      found: this.foundPage === page?.id ? this.found : [],
      imageUrl: safeImgUrl(page?.image || ""),
      bodyHtml: renderBody(page, { clickable: !!d?.clickableTokens, qualifies, gmView, unlocked: this.unlocked.has(page?.id) }),
      inputPage, inputShared, inputValue, diaryEntries,
      prompt: (page?.prompt ?? "ВВЕДИТЕ КОМАНДУ:"),
      cmdMsg: this.cmdMsg || "",
      style: buildCogStyle(d, page),
      crt: !!d?.theme?.crt
    };
  }

  activateListeners(html) {
    super.activateListeners(html);
    const el = html[0] ?? html;
    const titleEl = this.element?.querySelector?.(".window-title");
    if (titleEl) titleEl.textContent = this.title;
    this._stopScrap();   // сброс таймера скрапкода перед каждой перерисовкой
    this._stopLockTimer();

    // Навигация по ссылкам-токенам (просмотр, запасной способ — клик).
    el.querySelectorAll(".cog-link[data-target]").forEach(a => a.addEventListener("click", () => {
      this.cmdMsg = ""; this.currentPageId = a.dataset.target; this.render(false);
    }));
    el.querySelector("[data-act=back]")?.addEventListener("click", () => {
      const d = getCog(this.journal); this.cmdMsg = ""; this.currentPageId = d?.startPage; this.render(false);
    });
    el.querySelector("[data-act=edit]")?.addEventListener("click", () => this._enterEdit());

    // ── Командная строка ──
    if (this.mode === "view") {
      // В AppV1 html — сам корень шаблона (.cog-screen): querySelector ищет только потомков.
      const screen = el.matches?.(".cog-screen") ? el : el.querySelector(".cog-screen");
      const body = el.querySelector(".cog-body");
      const pid = screen?.dataset.page || null;
      // Заставка при первом открытии, затем печатная машинка; при смене страницы — сразу машинка.
      if (screen?.querySelector(".cog-boot")) {
        this._booted = true; this._typedPage = pid;
        if (body) body.style.visibility = "hidden";
        runBoot(screen, () => { if (body) { body.style.visibility = ""; typeOut(body); } });
      } else if (screen?.classList.contains("type-it") && body) {
        this._typedPage = pid; typeOut(body);
      }
      // Тревога после неудачного взлома — вспышка один раз.
      if (this._alarm) { this._alarm = false; screen?.classList.add("cog-alarm"); }
      // Обратный отсчёт блокировки.
      this._stopLockTimer();
      if (this._lockLeft() > 0) {
        this._lockTimer = setInterval(() => {
          if (!this.rendered) { this._stopLockTimer(); return; }
          const t = el.querySelector(".cog-lock b");
          const left = this._lockLeft();
          if (t) t.textContent = left;
          if (left <= 0) { this._stopLockTimer(); this.cmdMsg = "> БЛОКИРОВКА СНЯТА"; this.render(false); }
        }, 1000);
      }
      el.querySelector("[data-act=hack]")?.addEventListener("click", () => this._hack());
      el.querySelector("[data-act=caststop]")?.addEventListener("click", () => { CogCast.stop(); this.render(false); });
      // Идёт трансляция — игроки видят ту же страницу.
      if (game.user.isGM && CogCast.isCasting(this.journalId)) CogCast.page(this);
      const cmdInput = el.querySelector(".cog-hidden-input");
      const echo = el.querySelector(".cog-echo");
      if (cmdInput) {
        const focus = () => { try { cmdInput.focus(); } catch (e) {} };
        // На странице-дневнике фокус по умолчанию — в поле ввода записи, не в командную строку.
        if (!el.querySelector(".cog-input")) setTimeout(focus, 30);
        cmdInput.addEventListener("input", () => { if (echo) echo.textContent = cmdInput.value; });
        cmdInput.addEventListener("keydown", (ev) => {
          if (ev.key === "Enter") { ev.preventDefault(); this._submitCommand(cmdInput.value); }
          else if (ev.key === "Escape") { cmdInput.value = ""; if (echo) echo.textContent = ""; }
        });
        screen?.addEventListener("mousedown", (e) => {
          if (e.target.closest("a,button,input,textarea")) return; setTimeout(focus, 0);
        });
      }

      // ── Страница-дневник: ввод прямо в терминал (автосейв по потере фокуса) ──
      const diaryTa = el.querySelector(".cog-input");
      if (diaryTa) {
        diaryTa.addEventListener("mousedown", e => e.stopPropagation());  // не рефокусить командную строку
        diaryTa.addEventListener("change", () => this._saveDiary(diaryTa.value));  // change = при blur, если менялось
        diaryTa.addEventListener("keydown", ev => {
          if (ev.key === "Enter" && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); diaryTa.blur(); }
        });
        // авто-высота под содержимое
        const grow = () => { diaryTa.style.height = "auto"; diaryTa.style.height = Math.max(90, diaryTa.scrollHeight) + "px"; };
        diaryTa.addEventListener("input", grow); setTimeout(grow, 0);
      }
      // Скрапкод в реальном времени: перегенерируем мешанину.
      this._stopScrap();
      const scraps = el.querySelectorAll(".cog-scrapcode[data-len]");
      if (scraps.length) {
        this._scrapTimer = setInterval(() => {
          scraps.forEach(s => { s.textContent = scrapText(Number(s.dataset.len) || 40); });
        }, 140);
      }
    }

    if (this.mode !== "edit") return;
    // ── Правка ──
    const d = this.draft;
    const rerender = () => this.render(false);
    el.querySelector("[name=cog-title]")?.addEventListener("change", e => { d.title = e.target.value; });
    el.querySelector("[name=theme-fg]")?.addEventListener("change", e => { d.theme.fg = e.target.value; });
    el.querySelector("[name=theme-bg]")?.addEventListener("change", e => { d.theme.bg = e.target.value; });
    el.querySelector("[name=theme-accent]")?.addEventListener("change", e => { d.theme.accent = e.target.value; });
    el.querySelector("[name=theme-crt]")?.addEventListener("change", e => { d.theme.crt = e.target.checked; });
    el.querySelector("[name=start-page]")?.addEventListener("change", e => { d.startPage = e.target.value; });
    el.querySelector("[name=clickable-tokens]")?.addEventListener("change", e => { d.clickableTokens = e.target.checked; });
    el.querySelector("[name=hackable]")?.addEventListener("change", e => { d.hackable = e.target.checked; });
    el.querySelector("[name=security]")?.addEventListener("change", e => { d.security = e.target.value; });
    d.binaryAccess ||= { techpriest: true, users: [] };
    el.querySelector("[name=bin-techpriest]")?.addEventListener("change", e => { d.binaryAccess.techpriest = e.target.checked; });
    el.querySelectorAll("[data-binuser]").forEach(cb => cb.addEventListener("change", e => {
      const uid = cb.dataset.binuser; const arr = (d.binaryAccess.users ||= []);
      if (e.target.checked) { if (!arr.includes(uid)) arr.push(uid); } else d.binaryAccess.users = arr.filter(x => x !== uid);
    }));

    // ПКМ по телу страницы — меню действий над выделением.
    el.querySelector("[name=page-body]")?.addEventListener("contextmenu", ev => { ev.preventDefault(); this._showBodyMenu(ev, el); });

    el.querySelectorAll("[data-selpage]").forEach(b => b.addEventListener("click", () => { this.selectedPageId = b.dataset.selpage; rerender(); }));
    el.querySelector("[data-act=addpage]")?.addEventListener("click", () => { const p = newPage(); d.pages.push(p); this.selectedPageId = p.id; rerender(); });

    // ── Сортировка/поиск страниц ──
    const pf = el.querySelector(".cog-b-pagefilter");
    if (pf) {
      pf.addEventListener("input", () => {
        const q = pf.value.trim().toLowerCase();
        el.querySelectorAll(".cog-b-pagerow").forEach(row => {
          const nm = (row.querySelector(".cog-b-pagebtn")?.textContent || "").toLowerCase();
          row.style.display = (!q || nm.includes(q)) ? "" : "none";
        });
      });
    }
    const movePage = (id, dir) => {
      const i = d.pages.findIndex(p => p.id === id);
      const t = i + dir;
      if (i < 0 || t < 0 || t >= d.pages.length) return;
      const [pg] = d.pages.splice(i, 1); d.pages.splice(t, 0, pg);
      rerender();
    };
    el.querySelectorAll("[data-moveup]").forEach(b => b.addEventListener("click", () => movePage(b.dataset.moveup, -1)));
    el.querySelectorAll("[data-movedown]").forEach(b => b.addEventListener("click", () => movePage(b.dataset.movedown, +1)));
    el.querySelector("[data-act=delpage]")?.addEventListener("click", () => {
      if (d.pages.length <= 1) return;
      d.pages = d.pages.filter(p => p.id !== this.selectedPageId);
      if (d.startPage === this.selectedPageId) d.startPage = d.pages[0].id;
      this.selectedPageId = d.pages[0].id; rerender();
    });

    const page = this._page(d, this.selectedPageId);
    if (page) {
      el.querySelector("[name=page-name]")?.addEventListener("change", e => { page.name = e.target.value; rerender(); });
      el.querySelector("[name=page-title]")?.addEventListener("change", e => { page.title = e.target.value; });
      el.querySelector("[name=page-prompt]")?.addEventListener("change", e => { page.prompt = e.target.value; });
      el.querySelector("[name=page-body]")?.addEventListener("change", e => { page.body = e.target.value; });
      el.querySelector("[name=page-color]")?.addEventListener("change", e => { page.color = e.target.value; });
      el.querySelector("[name=page-color-clear]")?.addEventListener("click", () => { page.color = ""; rerender(); });
      // Изображение (эффект когитатора применяется в консоли)
      el.querySelector("[name=page-image]")?.addEventListener("change", e => { page.image = e.target.value.trim(); rerender(); });
      el.querySelector("[data-act=pickimg]")?.addEventListener("click", () => {
        const FP = foundry.applications?.apps?.FilePicker?.implementation || globalThis.FilePicker;
        new FP({ type: "image", current: page.image || "", callback: path => { page.image = path; rerender(); } }).render(true);
      });
      el.querySelector("[data-act=clearimg]")?.addEventListener("click", () => { page.image = ""; rerender(); });
      // Страница-дневник
      el.querySelector("[name=page-input]")?.addEventListener("change", e => { page.input = e.target.checked; rerender(); });
      el.querySelector("[name=page-input-shared]")?.addEventListener("change", e => { page.inputShared = e.target.checked; });
      el.querySelector("[data-act=addlink]")?.addEventListener("click", () => { (page.links ||= []).push({ token: "[1]", command: "", target: d.pages[0].id }); rerender(); });
      el.querySelectorAll("[data-linktoken]").forEach(inp => inp.addEventListener("change", e => { page.links[Number(inp.dataset.linktoken)].token = e.target.value; }));
      el.querySelectorAll("[data-linkcmd]").forEach(inp => inp.addEventListener("change", e => { page.links[Number(inp.dataset.linkcmd)].command = e.target.value; }));
      el.querySelectorAll("[data-linktarget]").forEach(sel => sel.addEventListener("change", e => { page.links[Number(sel.dataset.linktarget)].target = e.target.value; }));
      el.querySelectorAll("[data-linkdel]").forEach(b => b.addEventListener("click", () => { page.links.splice(Number(b.dataset.linkdel), 1); rerender(); }));
    }

    el.querySelector("[data-act=save]")?.addEventListener("click", () => this._save());
    el.querySelector("[data-act=cancel]")?.addEventListener("click", () => { this.draft = null; this.mode = "view"; this.currentPageId = null; this.render(false); });
  }

  _enterEdit() {
    if (!game.user.isGM) return;
    this._initDraft(); this.render(false);
  }
  async _save() {
    const j = this.journal;
    await j.update({ name: "Когитатор: " + (this.draft.title || "без имени"), [`flags.${NS}.${FLAG}`]: this.draft });
    this.draft = null; this.mode = "view"; this.currentPageId = null; this.render(false);
    ui.notifications?.info("Когитатор сохранён.");
    _refreshManager();
  }
}

// ── Заставка загрузки и печатная машинка ─────────────────────────────────────
function bootLines(d) {
  const hex = () => Math.floor(Math.random() * 0xffff).toString(16).toUpperCase().padStart(4, "0");
  const sec = secLabel(d?.security);
  return [
    `+++ ИНИЦИАЛИЗАЦИЯ УЗЛА ${hex()}:${hex()} +++`,
    "ПРОВЕРКА ЛИТАНИИ ЦЕЛОСТНОСТИ ........ ПРИНЯТА",
    // Статус по типу терминала, а не по наличию скрапкода где-то на страницах.
    `ДУХ МАШИНЫ ........................... ${d?.corrupted || d?.preset === "heretic" ? "ОСКВЕРНЁН" : d?.damaged ? "НЕСТАБИЛЕН" : "ПРОБУЖДЁН"}`,
    `ПРОТОКОЛ ЗАЩИТЫ ...................... ${sec.toUpperCase()}`,
    `ДОСТУП ОПЕРАТОРА ..................... ${game.user.isGM ? "ВЕРМИЛЛИОН" : "ОГРАНИЧЕН"}`,
    "+++ ХВАЛА ОМНИССИИ. ВЫВОД ДАННЫХ +++"
  ];
}

/** Строки заставки появляются по одной, затем заставка гаснет. */
/**
 * Загрузка: строки печатаются посимвольно (темп по часам, а не по кадрам — не
 * зависит от просадок), полоса прогресса растёт, затем экран вспыхивает и
 * проявляет страницу. Клик по экрану — пропустить. Слой не ловит указатель.
 */
function runBoot(screen, done) {
  const boot = screen.querySelector(".cog-boot");
  if (!boot) return done?.();
  const lines = [...boot.querySelectorAll(".bl")];
  const full = lines.map(l => l.dataset.t || "");
  const bar = boot.querySelector(".bb > i"), pct = boot.querySelector(".bp");
  lines.forEach(l => { l.textContent = ""; });
  const total = full.reduce((s, t) => s + t.length, 0) || 1;
  const CPS = 230;                      // символов в секунду
  let ended = false, typed = 0;
  const end = () => {
    if (ended) return; ended = true;
    lines.forEach((l, i) => { l.textContent = full[i]; l.classList.add("on"); l.classList.remove("cur"); });
    if (bar) bar.style.transform = "scaleX(1)";
    if (pct) pct.textContent = "100%";
    boot.classList.add("done");
    setTimeout(() => { boot.classList.add("off"); }, 180);
    setTimeout(() => { boot.remove(); done?.(); }, 520);
  };
  screen.addEventListener("pointerdown", end, { once: true });
  const t0 = performance.now();
  const step = () => {
    if (ended || !boot.isConnected) return;
    const target = Math.min(total, Math.floor((performance.now() - t0) / 1000 * CPS));
    if (target > typed) {
      let left = target, i = 0;
      for (; i < lines.length; i++) {
        const n = Math.min(left, full[i].length);
        if (lines[i].textContent.length !== n) lines[i].textContent = full[i].slice(0, n);
        lines[i].classList.toggle("on", n > 0);
        lines[i].classList.toggle("cur", n > 0 && n < full[i].length);
        left -= n;
        if (left <= 0) break;
      }
      typed = target;
      if (bar) bar.style.transform = `scaleX(${(typed / total).toFixed(3)})`;
      if (pct) pct.textContent = Math.round(typed / total * 100) + "%";
    }
    if (typed >= total) return setTimeout(end, 260);
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  setTimeout(end, total / CPS * 1000 + 2500);   // страховка, если кадры не идут
}

/**
 * Печатная машинка поверх готового HTML: текст всех узлов скрывается и
 * проявляется посимвольно (вложенные ссылки/скрапкод сохраняются).
 * Длинные страницы печатаются быстрее — не дольше ~1.3 с.
 */
function typeOut(root) {
  if (!root || root.dataset.typing) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = []; let total = 0;
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (n.parentElement?.closest(".cog-scrapcode")) continue;   // мешанина живёт сама
    nodes.push([n, n.nodeValue]); total += n.nodeValue.length; n.nodeValue = "";
  }
  if (!total) return;
  // Восстановить всё сразу (длинная страница, клик, прокрутка, ввод, сбой).
  const finish = () => {
    for (const [n, full] of nodes) n.nodeValue = full;
    delete root.dataset.typing; root.classList.remove("typing");
    root.removeEventListener("pointerdown", finish);
    root.removeEventListener("wheel", finish);
  };
  // Длинные досье не печатаем — мгновенно (печать большого текста грузит раскладку).
  if (total > 1800) return finish();
  root.dataset.typing = "1";
  root.classList.add("typing");
  root.addEventListener("pointerdown", finish, { once: true });
  root.addEventListener("wheel", finish, { once: true, passive: true });
  const perFrame = Math.max(8, Math.ceil(total / 70));
  // Свой счётчик позиции — не читаем nodeValue обратно (его могли изменить снаружи).
  let i = 0, pos = 0, frames = 0;
  const step = () => {
    if (!root.isConnected || !root.dataset.typing) return;
    if (++frames > 240) return finish();               // страховка: не дольше ~4 с
    let budget = perFrame;
    while (budget > 0 && i < nodes.length) {
      const [n, full] = nodes[i];
      const take = Math.min(budget, full.length - pos);
      pos += Math.max(0, take); budget -= Math.max(1, take);
      n.nodeValue = full.slice(0, pos);
      if (pos >= full.length) { i++; pos = 0; }
    }
    if (i < nodes.length) requestAnimationFrame(step);
    else finish();
  };
  requestAnimationFrame(step);
}

// ── Трансляция «всем на экран» ───────────────────────────────────────────────
// ГМ записывает состояние трансляции (только IDs, без сырого HTML!) в скрытую
// мировую настройку `cogCastState` (scope: "world", запись строго только ГМ).
// Клиенты игроков загружают JournalEntry локально и рендерят его безопасным
// экранированным рендерером.
export const CogCast = {
  journalId: null,
  _lastPage: null,
  isCasting(jid) { return !!this.journalId && (!jid || this.journalId === jid); },
  _saveState(payload) {
    if (!game.user?.isGM) return;
    game.settings.set(NS, "cogCastState", payload).catch(err => {
      console.warn("warhammer-dbc | cogCastState:", err);
    });
  },
  start(app) {
    if (!game.user?.isGM) return;
    this.journalId = app.journalId; this._lastPage = null;
    const j = app.journal;
    const L = CONST.DOCUMENT_OWNERSHIP_LEVELS;
    if (j && (j.ownership?.default ?? 0) < L.OBSERVER) {
      ui.notifications?.warn(`Когитатор «${getCog(j)?.title || j.name}» скрыт от игроков — откройте доступ, чтобы игроки видели содержимое трансляции.`);
    }
    this.page(app, true);
    ui.notifications.info(`Когитатор «${getCog(j)?.title || ""}» выведен на экраны игроков.`);
  },
  page(app, force = false) {
    if (!game.user?.isGM || !this.isCasting(app.journalId)) return;
    if (!force && this._lastPage === app.currentPageId) return;
    this._lastPage = app.currentPageId;
    const d = getCog(app.journal);
    const page = app._page(d, app.currentPageId);
    this._saveState({
      op: force ? "open" : "page",
      journalId: app.journalId,
      pageId: page?.id || "",
      crt: !!d?.theme?.crt,
      ts: Date.now()
    });
  },
  stop() {
    if (!this.journalId) return;
    this.journalId = null; this._lastPage = null;
    this._saveState({ op: "close", ts: Date.now() });
  }
};

/** Полноэкранный монитор у игрока (не окно Foundry — поверх сцены). */
export function castShow(op, data = {}) {
  let el = document.getElementById("wh-cog-cast");
  if (op === "close") {
    if (el) {
      if (el._scrap) { clearInterval(el._scrap); el._scrap = null; }
      if (el._typeTimer) { clearTimeout(el._typeTimer); el._typeTimer = null; }
      if (el._closeTimer) { clearTimeout(el._closeTimer); el._closeTimer = null; }
      el.classList.add("power-off");
      el._closeTimer = setTimeout(() => {
        el._closeTimer = null;
        el.remove();
      }, 520);
    }
    document.getElementById("wh-cog-cast-pill")?.remove();
    return;
  }
  const fresh = !el;
  if (!el) {
    el = document.createElement("div");
    el.id = "wh-cog-cast";
    document.body.appendChild(el);
  } else {
    if (el._closeTimer) { clearTimeout(el._closeTimer); el._closeTimer = null; }
    if (el._typeTimer) { clearTimeout(el._typeTimer); el._typeTimer = null; }
  }
  const j = data?.journalId ? game.journal?.get(data.journalId) : null;
  const d = j ? getCog(j) : null;
  const page = d ? (d.pages?.find(p => p.id === data.pageId) || d.pages?.[0] || null) : null;
  const title = d?.title || j?.name || data?.title || "КОГИТАТОР";
  const style = buildCogStyle(d, page);
  const crt = d ? !!d.theme?.crt : !!data?.crt;
  const image = safeImgUrl(page?.image || "");
  const qualifies = d ? userQualifiesBinary(d) : false;
  const html = page
    ? renderBody(page, { clickable: false, qualifies, gmView: false, unlocked: false })
    : esc("СИГНАЛ КОГИТАТОРА НЕДОСТУПЕН (НЕТ ДОСТУПА К ЖУРНАЛУ).");
  el.classList.remove("min", "power-off");
  el.innerHTML = `
    <div class="cast-veil"></div>
    <div class="cast-monitor">
      <div class="cast-bezel">
        <div class="cast-head"><span class="led"></span><b>${esc(title)}</b><em>ТРАНСЛЯЦИЯ ГМ</em>
          <button type="button" class="cast-min" data-tooltip="Свернуть"><i class="fa-solid fa-window-minimize"></i></button></div>
        <div class="cog-screen ${crt ? "cog-crt" : ""} cast-screen ${fresh ? "power-on" : ""}" style="${esc(style)}">
          ${image ? `<div class="cog-image-frame"><img class="cog-image" src="${esc(image)}" alt=""/></div>` : ""}
          <pre class="cog-body">${html}</pre>
        </div>
        <div class="cast-foot"><span>+++ ЗАПРОС ПРИНЯТ · ПОЖАЛУЙСТА, ОЖИДАЙТЕ +++</span><span class="rivets"><i></i><i></i><i></i></span></div>
      </div>
    </div>`;
  el.querySelector(".cast-min").addEventListener("click", () => {
    el.classList.add("min");
    let pill = document.getElementById("wh-cog-cast-pill");
    if (!pill) {
      pill = document.createElement("button");
      pill.id = "wh-cog-cast-pill"; pill.type = "button";
      pill.innerHTML = `<span class="led"></span>ТРАНСЛЯЦИЯ КОГИТАТОРА`;
      pill.addEventListener("click", () => { el.classList.remove("min"); pill.remove(); });
      document.body.appendChild(pill);
    }
  });
  // Живой скрапкод и печать
  const body = el.querySelector(".cog-body");
  if (el._scrap) { clearInterval(el._scrap); el._scrap = null; }
  const scraps = el.querySelectorAll(".cog-scrapcode[data-len]");
  if (scraps.length) el._scrap = setInterval(() => scraps.forEach(s => { s.textContent = scrapText(Number(s.dataset.len) || 40); }), 140);
  el._typeTimer = setTimeout(() => { el._typeTimer = null; typeOut(body); }, fresh ? 450 : 0);
}

// Настройка warhammer-dbc.cogCastState регистрируется на старте (Hooks.once("init")) в module/boot/ui.mjs.

// ── Быстрый генератор ───────────────────────────────────────────────────────
async function quickGenerate() {
  const presets = Object.entries(COG_PRESETS).map(([k, p], i) => `
    <label class="cgq-preset" style="--pc:${esc(safeCssColor(p.theme.fg, "#33ff66"))}">
      <input type="radio" name="preset" value="${k}" ${i === 0 ? "checked" : ""}/>
      <span class="ic"><i class="fa-solid ${p.icon}"></i></span><b>${p.label}</b><small>${p.desc}</small>
    </label>`).join("");
  const sec = COG_SECURITY.map(s => `<option value="${s.key}" ${s.key === "mid" ? "selected" : ""}>${s.label} (${s.mod >= 0 ? "+" : ""}${s.mod} к взлому)</option>`).join("");
  const content = `<div class="cgq">
    <div class="cgq-presets">${presets}</div>
    <div class="cgq-row">
      <label>Название<input type="text" name="title" placeholder="авто"/></label>
      <label>Где стоит / владелец<input type="text" name="owner" placeholder="авто"/></label>
    </div>
    <div class="cgq-row">
      <label>Разделов<input type="range" name="pages" min="2" max="5" value="4"/><b>4</b></label>
      <label>Защита<select name="security">${sec}</select></label>
    </div>
    <div class="cgq-flags">
      <label><input type="checkbox" name="secret" checked/> Закрытые блоки ([ЗАБЛОКИРОВАНО], вскрываются взломом)</label>
      <label><input type="checkbox" name="password"/> Раздел под паролем</label>
      <label><input type="checkbox" name="damaged"/> Повреждён (скрапкод)</label>
      <label><input type="checkbox" name="access" checked/> Доступ игрокам</label>
      <label class="cast"><input type="checkbox" name="cast"/> <i class="fa-solid fa-tower-broadcast"></i> Сразу вывести всем на экран</label>
    </div>
  </div>`;
  const res = await foundry.applications.api.DialogV2.prompt({
    window: { title: "Быстрый когитатор", icon: "fa-solid fa-bolt" },
    classes: ["warhammer-dbc", "wh-cgq-dlg"],
    position: { width: 640 },
    content,
    render: (_ev, dlg) => {
      const rng = dlg?.element?.querySelector?.('[name="pages"]');
      const out = rng?.nextElementSibling;
      if (rng && out) {
        out.textContent = rng.value;
        rng.addEventListener("input", () => { out.textContent = rng.value; });
      }
    },
    ok: { label: "Сгенерировать", icon: "fa-solid fa-bolt", callback: (ev, btn) => {
      const f = btn.form; const v = n => f.elements[n];
      return { preset: f.querySelector("[name=preset]:checked")?.value || "imperial", title: v("title").value.trim(), owner: v("owner").value.trim(),
        pages: Number(v("pages").value), security: v("security").value, secret: v("secret").checked, password: v("password").checked,
        damaged: v("damaged").checked, access: v("access").checked, cast: v("cast").checked };
    } },
    rejectClose: false
  });
  if (!res) return null;
  try {
    const data = generateCogitator(res);
    const root = await ensureCogRoot();
    const L = CONST.DOCUMENT_OWNERSHIP_LEVELS;
    const j = await JournalEntry.create({ name: "Когитатор: " + data.title, folder: root?.id || null,
      ownership: { default: res.access ? L.OBSERVER : L.NONE }, flags: { [NS]: { [FLAG]: data } } });
    _refreshManager();
    const app = openCogitator(j.id, false);
    if (res.cast) {
      await app._lastRenderPromise;
      CogCast.start(app);
      await app.render(false);
    } else {
      await app._lastRenderPromise;
    }
    if (data.password) ui.notifications.info(`Пароль закрытого раздела: ${data.password}`);
    return j;
  } catch (err) {
    console.error("warhammer-dbc | quickGenerate failed:", err);
    ui.notifications?.error("Не удалось создать или открыть когитатор — подробности в консоли.");
    return null;
  }
}

// ── Открытие ────────────────────────────────────────────────────────────────
let _manager = null;
const _consoles = new Map();
function _refreshManager() { if (_manager?.rendered) _manager.render(false); }

export async function openCogitatorManager() {
  if (!_manager) _manager = new CogitatorManager();
  await ensureCogRoot();          // создаём корневую папку и переносим бесхозные когитаторы
  _manager.render(true);
  return _manager;
}
export function openCogitator(journalId, edit = false) {
  let app = _consoles.get(journalId);
  if (!app) {
    app = new CogitatorConsole(journalId, edit);
    _consoles.set(journalId, app);
  } else if (edit && game.user.isGM && app.mode !== "edit") {
    app._initDraft();
  }
  app._lastRenderPromise = Promise.resolve(app.render(true)).catch(err => {
    if (!app.rendered && _consoles.get(journalId) === app) _consoles.delete(journalId);
    console.error("warhammer-dbc | openCogitator render failed:", err);
    throw err;
  });
  return app;
}

// Живое обновление открытых консолей при изменении журнала (дневники, правки ГМ).
// В режиме правки не перерисовываем — чтобы не затирать черновик.
if (typeof Hooks !== "undefined") {
  Hooks.on("updateJournalEntry", (doc) => {
    const app = _consoles.get(doc.id);
    if (app?.rendered && app.mode !== "edit") app.render(false);
  });
  Hooks.on("deleteJournalEntry", (doc) => {
    const app = _consoles.get(doc.id);
    if (app) {
      _consoles.delete(doc.id);
      if (app.rendered) app.close();
    }
    if (CogCast.isCasting(doc.id)) CogCast.stop();
    _refreshManager();
  });
}
