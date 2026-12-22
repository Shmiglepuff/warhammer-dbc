// Локальные рецепты конструктора планет. Чтение и запись доступны только
// ведущему в его текущем мире. Импорт и экспорт не обращаются к Foundry.
import { normalizePlanetArt, PLANET_LAYERS } from "./planet-art.mjs";

const COLORS = ["palette", "land", "sea", "air", "light"];
const FIELDS = new Set(["version", "seed", ...PLANET_LAYERS.map(layer => layer.key), ...COLORS]);

// Проверяем до нормализации, чтобы пропуски и обрезанные значения не
// превратились в правдоподобный, но другой рецепт.
function checkedRecipe(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("Ожидается объект рецепта планеты.");
  }
  if (raw.version !== 1) throw new Error("Нужен рецепт планеты версии 1.");
  const keys = Object.keys(raw);
  if (keys.length !== FIELDS.size || keys.some(k => !FIELDS.has(k))) {
    throw new Error("В рецепте планеты пропущены параметры или есть лишние поля.");
  }
  if (!Number.isInteger(raw.seed) || raw.seed < 1 || raw.seed > 999999) {
    throw new Error("Зерно генерации должно быть целым числом от 1 до 999999.");
  }
  for (const { key: field, label: name } of PLANET_LAYERS) {
    const layer = raw[field];
    if (!Array.isArray(layer) || layer.length !== 3 ||
        !Number.isInteger(layer[0]) || layer[0] < 0 || layer[0] > 6 ||
        !Number.isFinite(layer[1]) || layer[1] < 0 || layer[1] > 1 ||
        !Number.isFinite(layer[2]) || layer[2] < 0 || layer[2] > 1) {
      throw new Error(`Слой «${name}» требует целый режим от 0 до 6, силу и масштаб от 0 до 1.`);
    }
  }
  for (const field of COLORS) {
    if (typeof raw[field] !== "string" || !/^#[0-9a-f]{6}$/i.test(raw[field])) {
      throw new Error(`Неверный цвет «${field}». Используйте формат #rrggbb.`);
    }
  }
  return normalizePlanetArt(raw);
}

export function importPlanetRecipe(text) {
  if (typeof text !== "string" || !text.trim()) throw new Error("Вставьте JSON рецепта планеты.");
  let raw;
  try {
    raw = JSON.parse(text.trim());
  } catch {
    throw new Error("Не удалось разобрать JSON рецепта планеты.");
  }
  return checkedRecipe(raw);
}

export function exportPlanetRecipe(recipe) {
  return JSON.stringify(checkedRecipe(recipe), null, 2);
}

function entry(label, recipe) {
  if (typeof label !== "string" || !label.trim()) throw new Error("Введите название рецепта.");
  const name = label.normalize("NFC").trim().replace(/\s+/gu, " ");
  // Стабильный идентификатор без зависимости от HTTPS или генератора ID Foundry.
  const id = "p-" + Array.from(name.toLowerCase(), c => c.codePointAt(0).toString(36)).join("-");
  return { id, label: name, recipe: checkedRecipe(recipe) };
}

function readLibrary() {
  const { world, user } = globalThis.game || {};
  if (!world?.id || !user?.id) throw new Error("Сначала войдите в мир Foundry.");
  if (!user.isGM) throw new Error("Библиотека рецептов доступна только ведущему.");
  const key = "warhammer-dbc:planet-recipes:v1:" + JSON.stringify([world.id, user.id]);
  let storage, saved;
  try {
    storage = globalThis.localStorage;
    saved = storage.getItem(key);
  } catch {
    throw new Error("Локальное хранилище недоступно. Проверьте настройки браузера.");
  }
  if (saved === null) return { storage, key, rows: [] };
  try {
    const data = JSON.parse(saved);
    if (!Array.isArray(data)) throw new Error();
    const rows = data.map(row => entry(row.label, row.recipe));
    if (new Set(rows.map(row => row.id)).size !== rows.length) throw new Error();
    return { storage, key, rows };
  } catch {
    throw new Error("Не удалось прочитать локальную библиотеку рецептов. Сохранённые данные оставлены без изменений.");
  }
}

function persist({ storage, key, rows }) {
  try {
    if (!rows.length) storage.removeItem(key);
    else storage.setItem(key, JSON.stringify(rows.map(({ label, recipe }) => ({ label, recipe }))));
  } catch {
    throw new Error("Не удалось обновить библиотеку. Проверьте доступ и свободное место в хранилище браузера.");
  }
}

export function listPlanetRecipes() {
  return readLibrary().rows;
}

export function savePlanetRecipe(label, recipe) {
  const library = readLibrary();
  const next = entry(label, recipe);
  const index = library.rows.findIndex(row => row.id === next.id);
  if (index < 0) library.rows.push(next);
  else library.rows[index] = next;
  persist(library);
  return next;
}

export function deletePlanetRecipe(id) {
  const library = readLibrary();
  const index = library.rows.findIndex(row => row.id === id);
  if (index < 0) throw new Error("Такого рецепта в локальной библиотеке нет.");
  library.rows.splice(index, 1);
  persist(library);
}
