// tools/sync-indexes.mjs
// Детерминированная генерация предвычисленных индексов:
//  • module/constants/talent-trait-index.mjs   (из TALENT_LIBRARY + TRAIT_LIBRARY)
//  • module/constants/gear-localization-names.mjs (из GEAR_LIBRARY + TOOLS_LIBRARY)
//  • module/constants/ship-hull-categories.mjs (из SHIP_COMPONENTS)
//
// Использование:
//   npm run sync-indexes          — перегенерировать устаревшие индексы
//   npm run sync-indexes:check    — проверить синхронность (exit 1 если устарели)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_ROOT = path.resolve(__dirname, "..");

function buildTalentTraitIndexSource(TALENT_LIBRARY, TRAIT_LIBRARY, EXTRA_TALENT_NAMES) {
  const folderList = [];
  const folderIdx = new Map();
  const rows = [];
  for (const t of TALENT_LIBRARY) {
    const name = String(t?.name || "");
    const folder = String(t?.folder || "");
    let idx = folderIdx.get(folder);
    if (idx === undefined) {
      idx = folderList.length;
      folderList.push(folder);
      folderIdx.set(folder, idx);
    }
    rows.push([name, idx]);
  }
  const traitNames = TRAIT_LIBRARY.map(t => String(t?.name || ""));

  return [
    "// module/constants/talent-trait-index.mjs",
    "// Компактный индекс имён и папок талантов/черт (автогенерация: npm run sync-indexes).",
    "// Вынесен отдельно, чтобы eager-загрузка не тянула ~630 КБ полных описаний библиотек.",
    "",
    `const TALENT_FOLDERS = ${JSON.stringify(folderList)};`,
    `const TALENT_ROWS = ${JSON.stringify(rows)};`,
    `const TRAIT_NAMES = ${JSON.stringify(traitNames)};`,
    "// Дополнительные переводы талантов лоялистов и стартовых талантов вне TALENT_LIBRARY.",
    `const EXTRA_TALENT_NAMES = ${JSON.stringify(EXTRA_TALENT_NAMES)};`,
    "",
    "let _talFolderMap = null;",
    "let _talRuMap = null;",
    "let _talEnMap = null;",
    "let _loyalTalRuMap = null;",
    "let _trtRuMap = null;",
    "",
    "function splitEnRuPair(name) {",
    '  const parts = String(name || "").split("/").map(x => x.trim()).filter(Boolean);',
    "  if (parts.length < 2) return null;",
    "  const a = parts[0], b = parts.at(-1);",
    "  const aRu = /[а-яё]/i.test(a), bRu = /[а-яё]/i.test(b);",
    "  if (aRu && !bRu) return { en: b, ru: a };",
    "  if (!aRu && bRu) return { en: a, ru: b };",
    "  const aLat = (a.match(/[a-z]/gi) || []).length;",
    "  const bLat = (b.match(/[a-z]/gi) || []).length;",
    "  return aLat >= bLat ? { en: a, ru: b } : { en: b, ru: a };",
    "}",
    "",
    "function buildRuMap(names, normQuotes = false) {",
    "  const map = new Map();",
    "  for (const name of names) {",
    "    const pair = splitEnRuPair(name);",
    "    if (pair) {",
    '      let key = pair.en.toLowerCase().replace(/\\s+/g, " ").trim();',
    `      if (normQuotes) key = key.replace(/[’‘\`]/g, "'");`,
    "      map.set(key, pair.ru);",
    "    }",
    "  }",
    "  return map;",
    "}",
    "",
    "function buildEnMap(names) {",
    "  const map = new Map();",
    "  for (const name of names) {",
    "    const pair = splitEnRuPair(name);",
    "    if (pair) {",
    '      const ruKey = pair.ru.toLowerCase().replace(/ё/g, "е").replace(/\\s+/g, " ").trim();',
    '      const enVal = pair.en.toLowerCase().replace(/\\s+/g, " ").trim();',
    "      if (ruKey && enVal && !map.has(ruKey)) map.set(ruKey, enVal);",
    "    }",
    "  }",
    "  return map;",
    "}",
    "",
    '/** Map: lowercased full talent name -> folder name ("" если без папки). */',
    "export function getTalentFolderMap() {",
    "  if (!_talFolderMap) {",
    "    _talFolderMap = new Map();",
    "    for (const [name, fIdx] of TALENT_ROWS) {",
    '      _talFolderMap.set(name.toLowerCase(), TALENT_FOLDERS[fIdx] || "");',
    "    }",
    "  }",
    "  return _talFolderMap;",
    "}",
    "",
    "/** Map: normalized English talent name -> Russian display name. */",
    "export function getTalentRuMap() {",
    "  if (!_talRuMap) _talRuMap = buildRuMap(TALENT_ROWS.map(r => r[0]));",
    "  return _talRuMap;",
    "}",
    "",
    "/** Map: normalized Russian talent name -> normalized English talent name. */",
    "export function getTalentEnMap() {",
    "  if (!_talEnMap) _talEnMap = buildEnMap(TALENT_ROWS.map(r => r[0]));",
    "  return _talEnMap;",
    "}",
    "",
    "/** Map: normalized English Loyalist/Extra talent name -> Russian display name. */",
    "export function getExtraTalentRuMap() {",
    "  if (!_loyalTalRuMap) _loyalTalRuMap = buildRuMap(EXTRA_TALENT_NAMES, true);",
    "  return _loyalTalRuMap;",
    "}",
    "",
    "/** Map: normalized English trait name -> Russian display name. */",
    "export function getTraitRuMap() {",
    "  if (!_trtRuMap) _trtRuMap = buildRuMap(TRAIT_NAMES);",
    "  return _trtRuMap;",
    "}",
    ""
  ].join("\n");
}

function buildGearLocalizationNamesSource(GEAR_LIBRARY, TOOLS_LIBRARY, normalizeGearName) {
  const pairs = new Map();
  for (const entry of [...GEAR_LIBRARY, ...TOOLS_LIBRARY]) {
    const parts = String(entry?.name || "").split("/").map(p => p.trim()).filter(Boolean);
    if (parts.length > 1) {
      pairs.set(normalizeGearName(parts[0]), parts.at(-1));
    }
  }
  const sorted = Object.fromEntries(
    [...pairs.entries()].sort((a, b) => a[0].localeCompare(b[0], "ru"))
  );
  return [
    "// Предвычисленный словарь «английское имя → русское имя» из GEAR_LIBRARY и TOOLS_LIBRARY.",
    "// Автогенерация: npm run sync-indexes (чтобы gear-localization.mjs не тянул каталоги на старте).",
    `export const GEAR_LIBRARY_NAMES = Object.freeze(${JSON.stringify(sorted, null, 2)});`,
    ""
  ].join("\n");
}

function buildShipHullCategoriesSource(SHIP_COMPONENTS) {
  const byHull = new Map();
  for (const c of SHIP_COMPONENTS) {
    if (c?.system?.kind !== "hull") continue;
    const cat = Array.isArray(c.folder) ? c.folder[c.folder.length - 1] : null;
    if (!cat) continue;
    let list = byHull.get(c.name);
    if (!list) {
      list = [];
      byHull.set(c.name, list);
    }
    if (!list.includes(cat)) list.push(cat);
  }
  const sorted = Object.fromEntries(
    [...byHull.entries()]
      .sort((a, b) => a[0].localeCompare(b[0], "ru"))
      .map(([k, cats]) => [k, [...cats].sort((a, b) => a.localeCompare(b, "ru"))])
  );
  return [
    "// Предвычисленная карта «имя корпуса → категория» из SHIP_COMPONENTS.",
    "// Автогенерация: npm run sync-indexes (чтобы ship-tokens.mjs не тянул каталог узлов на старте).",
    `export const SHIP_HULL_CATEGORIES = Object.freeze(${JSON.stringify(sorted, null, 2)});`,
    ""
  ].join("\n");
}

function normalizeEol(s) {
  return String(s || "").replace(/\r\n/g, "\n");
}

export async function syncAllIndexes({ root = DEFAULT_ROOT, check = false } = {}) {
  const imp = rel => import(pathToFileURL(path.join(root, rel)).href);
  const [
    { TALENT_LIBRARY },
    { TRAIT_LIBRARY },
    { LOYALIST_TALENTS_LIBRARY },
    { GEAR_LIBRARY },
    { TOOLS_LIBRARY },
    { normalizeGearName },
    { SHIP_COMPONENTS }
  ] = await Promise.all([
    imp("module/constants/talents-library.mjs"),
    imp("module/constants/traits-library.mjs"),
    imp("module/constants/loyalists.mjs"),
    imp("module/constants/gear-library.mjs"),
    imp("module/constants/tools-library.mjs"),
    imp("module/constants/gear-localization.mjs"),
    imp("module/constants/ship-components.mjs")
  ]);

  const extraTalentNames = [
    ...LOYALIST_TALENTS_LIBRARY.map(t => String(t?.name || "")).filter(n => n.includes("/")),
    "Unusual Animals / Необычные Звери"
  ];

  const targets = [
    {
      rel: "module/constants/talent-trait-index.mjs",
      content: buildTalentTraitIndexSource(TALENT_LIBRARY, TRAIT_LIBRARY, extraTalentNames)
    },
    {
      rel: "module/constants/gear-localization-names.mjs",
      content: buildGearLocalizationNamesSource(GEAR_LIBRARY, TOOLS_LIBRARY, normalizeGearName)
    },
    {
      rel: "module/constants/ship-hull-categories.mjs",
      content: buildShipHullCategoriesSource(SHIP_COMPONENTS)
    }
  ];

  const stale = [];
  const updated = [];
  for (const { rel, content } of targets) {
    const abs = path.join(root, rel);
    const prev = fs.existsSync(abs) ? fs.readFileSync(abs, "utf8") : "";
    if (normalizeEol(prev) !== normalizeEol(content)) {
      stale.push(rel);
      if (!check) {
        fs.writeFileSync(abs, content, "utf8");
        updated.push(rel);
      }
    }
  }
  return { total: targets.length, stale, updated };
}

const _real = p => { try { return fs.realpathSync(p); } catch { return path.resolve(p); } };
if (Boolean(process.argv[1]) && _real(process.argv[1]) === _real(__filename)) {
  const check = process.argv.includes("--check");
  const res = await syncAllIndexes({ root: DEFAULT_ROOT, check });
  if (check) {
    if (res.stale.length) {
      console.error(`Index files out of sync (${res.stale.length}/${res.total}): ${res.stale.join(", ")}`);
      console.error("Run: npm run sync-indexes");
      process.exit(1);
    }
    console.log(`All ${res.total} generated index files are up to date.`);
  } else {
    if (res.updated.length) {
      console.log(`Regenerated ${res.updated.length}/${res.total} index file(s): ${res.updated.join(", ")}`);
    } else {
      console.log(`All ${res.total} index files already up to date.`);
    }
  }
}
