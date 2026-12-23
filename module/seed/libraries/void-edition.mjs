// Compendiums for the 22 December 2026 Void book. Use native Foundry documents
// so that links, copying to a world and rolls also work without a custom viewer.
import { seedMode, withUnlockedPack } from "../runner.mjs";
import { _ensureWeaponFolder, _batchCreate } from "./pack-ops.mjs";
import { VOID_CHAPTERS, VOID_ROLLS, VOID_TABLES } from "./void-rules-data.mjs";
import { buildVoidAdversaries } from "./void-adversaries.mjs";

const NS = "warhammer-dbc";
const mark = (id, page) => ({ [NS]: { voidId: id, voidPage: page, edition: "2026-12-22" } });
const esc = s => String(s ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
function chapterFor(page) {
  return VOID_CHAPTERS.findLast(c => c.page <= page);
}
const tableName = t => t.name.includes(": ") ? t.name : "Таблица " + t.name;
export function voidRollSources() {
  return VOID_ROLLS.map((t, i) => ({
    name: tableName(t), formula: t.formula, replacement: true, displayRoll: true,
    description: "<p>Книга Пустоты · " + esc(chapterFor(t.page).title) + " · с. " + t.page + "</p>",
    flags: mark("table-" + (i + 1), t.page),
    _folderPath: [chapterFor(t.page).title],
    results: t.results.map(([a, b, title, ...rest]) => {
      const text = [title, ...rest].filter(Boolean).join(" · ");
      return { type: "text", name: title.length > 78 ? title.slice(0, 76) + "…" : title,
        description: "<p>" + esc(text) + "</p>", range: [a, b], weight: b - a + 1 };
    })
  }));
}

function grid(headers, data) {
  const size = Math.max(headers.length, ...data.map(r => r.length));
  const row = (cells, tag) => "<tr>" + cells.map((v, k) => {
    const span = (k === 0 && cells.length === 1) ? ' colspan="' + size + '"' : "";
    return "<" + tag + span + ">" + esc(v) + "</" + tag + ">";
  }).join("") + "</tr>";
  return '<table style="width:100%;font-size:0.9em"><thead>' + row(headers, "th") + "</thead><tbody>" +
    data.map(r => row(r, r.length === 1 ? "th" : "td")).join("") + "</tbody></table>";
}
function tableMarkup(t, links) {
  const controls = t.rolls.map(i => {
    const item = VOID_ROLLS[i], label = item.formula + " · " + item.name;
    return links.has(i) ? "@UUID[" + links.get(i) + "]{" + esc(label) + "}" : esc(label);
  });
  return "<h3>" + esc(t.name) + "</h3>" + (controls.length ? "<p>" + controls.join("<br>") + "</p>" : "") + grid(t.headers, t.rows);
}

function sectionLabel(chapter, name) {
  if (chapter === 55 && name === "Необходимые") return "Необходимые узлы";
  if (chapter === 55 && name === "Орудийные") return "Орудийные узлы";
  if (chapter === 55 && name === "Дополнительные") return "Дополнительные узлы";
  return name;
}

export function voidJournalSources(links = new Map(), actors = [], parts = []) {
  return VOID_CHAPTERS.map((ch, index) => {
    const sections = [];
    let current;
    const start = (name, p) => {
      current = { name, type: "text", sort: (sections.length + 1) * 100000,
        text: { format: 1, content: "<p><em>Книга Пустоты · 22.12.2026 · с. " + p + "</em></p>" } };
      sections.push(current);
    };
    for (const [page, kind, value] of ch.blocks) {
      if (kind === "H2") {
        start(sectionLabel(ch.page, value), page);
        continue;
      }
      if (!current) start(ch.title.split(": ").at(-1), page);
      if (kind === "table") current.text.content += tableMarkup(VOID_TABLES[value], links);
      else if (kind === "profile") current.text.content += grid(value[0], value.slice(1));
      else {
        const tag = kind === "P" ? "p" : (kind === "H3" ? "h2" : "h3");
        current.text.content += "<" + tag + ">" + esc(value) + "</" + tag + ">";
      }
    }
    if (ch.page === 13 || ch.page === 55) {
      const byFolder = new Map();
      for (const part of parts) {
        if ((part.kind === "hull") !== (ch.page === 13)) continue;
        const key = part.folder || "Прочее";
        if (!byFolder.has(key)) byFolder.set(key, []);
        byFolder.get(key).push(part);
      }
      for (const [folder, group] of byFolder) {
        group.sort((a, b) => a.page - b.page || a.name.localeCompare(b.name, "ru"));
        start("Паспорта · " + folder, group[0].page);
        current.text.content += "<ul>" + group.map(a => "<li>@UUID[" + a.uuid + "]{" + esc(a.name) +
          "} · с. " + a.page + "</li>").join("") + "</ul>";
      }
    }
    if (ch.page === 215 && actors.length) {
      start("Профили противников и станций", ch.page);
      current.text.content += actors.map(a => "<p>@UUID[" + a.uuid + "]{" + esc(a.name) + "}</p>").join("");
    }
    return { name: ch.title, flags: mark("chapter-" + (index + 1), ch.page),
      pages: sections.filter(p => p.text.content.includes("</p><")) };
  });
}

// Never replace campaign copies. For the source packs, import only missing records.
// Partial runs are resumable after document validation or a lost connection.
async function seedPack(id, cls, entries, chunk) {
  const pack = game.packs.get(NS + "." + id);
  if (!pack) throw new Error("Не найден компендиум " + id);
  const known = await pack.getIndex({ fields: ["flags.warhammer-dbc.voidId"] });
  const seen = new Set(Array.from(known, e => e.flags?.[NS]?.voidId).filter(Boolean));
  const todo = entries.filter(e => !seen.has(e.flags[NS].voidId));
  if (todo.length) await withUnlockedPack(pack, async () => {
    const docs = [], folders = {};
    for (const { _folderPath, ...src } of todo) {
      if (_folderPath?.length) src.folder = await _ensureWeaponFolder(pack, _folderPath, folders);
      docs.push(src);
    }
    await _batchCreate(cls, docs, pack, chunk);
    seedMode.changed += docs.length;
  });
  const index = await pack.getIndex({ fields: ["flags.warhammer-dbc.voidId"] });
  const map = new Map(Array.from(index, e => [e.flags?.[NS]?.voidId, { name: e.name, uuid: pack.getUuid(e._id) }]));
  if (entries.some(d => !map.has(d.flags[NS].voidId))) throw new Error("Не все записи сохранены в " + id);
  return map;
}

export async function seedVoidEdition() {
  if (!game.user.isGM) return;
  const actors = await seedPack("void-adversaries", Actor, buildVoidAdversaries(), 6);
  const rolls = await seedPack("void-tables", RollTable, voidRollSources(), 12);
  // Готовые главы не перезаписываются. Если они уже на месте, не загружаем
  // все корабельные компоненты и не собираем заново HTML справочника.
  const reference = game.packs.get(NS + ".void-reference");
  if (reference) {
    const index = await reference.getIndex({ fields: ["flags.warhammer-dbc.voidId"] });
    const ids = new Set(Array.from(index, e => e.flags?.[NS]?.voidId));
    if (VOID_CHAPTERS.every((_, i) => ids.has("chapter-" + (i + 1)))) return;
  }
  const links = new Map(VOID_ROLLS.map((_, i) => [i, rolls.get("table-" + (i + 1)).uuid]));
  // Link to the actual installed compendium IDs, including migrated packs.
  const compendium = game.packs.get(NS + ".ship-components");
  const parts = [];
  if (compendium) {
    for (const doc of await compendium.getDocuments()) {
      if (doc.type !== "component" || !doc.system?.voidId || !doc.system.voidPage) continue;
      parts.push({ uuid: doc.uuid, name: doc.name, page: doc.system.voidPage, kind: doc.system.kind, folder: doc.folder?.name });
    }
  }
  const journals = voidJournalSources(links, Array.from(actors.values()), parts);
  await seedPack("void-reference", JournalEntry, journals, 2);
}
