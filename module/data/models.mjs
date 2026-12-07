// module/data/models.mjs
// ─────────────────────────────────────────────────────────────────────────────
//  Модели данных (TypeDataModel) для всех типов Актёров и Предметов.
//
//  Заменяют устаревший в Foundry v14 template.json (поддержка до v16).
//  Схемы строятся из SYSTEM_DEFAULTS (module/data/defaults.mjs) и повторяют
//  прежнее поведение template.json:
//   • значения по умолчанию подставляются в недостающие поля;
//   • некорректное значение не делает документ «битым», а приводится к типу
//     (числа из строк, «» → значение по умолчанию, массивы из форм и т.п.);
//   • неизвестные ключи в исходных данных не удаляются (prune: false), чтобы
//     ничего не потерять из старых миров.
//  Новые поля добавляйте в defaults.mjs — схема подхватит их сама.
// ─────────────────────────────────────────────────────────────────────────────

import { SYSTEM_DEFAULTS } from "./defaults.mjs";

const fields = foundry.data.fields;

// ── «Мягкие» поля: приводят тип вместо ошибки валидации ──────────────────────

/**
 * Число: строки приводятся («20м» → 20, «1,5» → 1.5), пустое/неразбираемое →
 * значение по умолчанию.
 */
class LooseNumberField extends fields.NumberField {
  constructor(initial = 0) {
    super({ required: true, nullable: false, initial });
  }
  _cast(value) {
    if (Array.isArray(value)) value = value.at(-1);
    if (value === null || value === undefined || value === "") return this.initial;
    let n = Number(value);
    if (!Number.isFinite(n) && typeof value === "string") {
      const m = value.replace("−", "-").match(/^\s*([+-]?\d+(?:[.,]\d+)?)/);
      if (m) n = Number(m[1].replace(",", "."));
    }
    return Number.isFinite(n) ? n : this.initial;
  }
}

/** Строка: null/undefined → значение по умолчанию; прочее — String(). */
class LooseStringField extends fields.StringField {
  constructor(initial = "") {
    super({ required: true, nullable: false, blank: true, trim: false, initial });
  }
  _cast(value) {
    if (value === null || value === undefined) return this.initial;
    if (Array.isArray(value)) value = value.at(-1) ?? "";
    if (typeof value === "object") {
      try { return JSON.stringify(value); } catch { return this.initial; }
    }
    return String(value);
  }
}

/** Логическое: «true»/«false», числа; массив (два одноимённых чекбокса) → любой true. */
class LooseBooleanField extends fields.BooleanField {
  constructor(initial = false) {
    super({ required: true, nullable: false, initial });
  }
  _cast(value) {
    if (Array.isArray(value)) return value.some(v => this._cast(v));
    if (value === "false" || value === "0" || value === "") return false;
    if (value === "true" || value === "on") return true;
    return Boolean(value);
  }
}

/** Массив произвольных элементов; объект {0:…,1:…} из формы → массив. */
class LooseArrayField extends fields.ArrayField {
  constructor(initial = []) {
    super(new fields.AnyField({ required: false, nullable: true }), { required: true, nullable: false, initial: () => foundry.utils.deepClone(initial) });
  }
  _cast(value) {
    if (Array.isArray(value)) return value;
    if (value === null || value === undefined || value === "") return this.getInitialValue();
    if (foundry.utils.getType(value) === "Object") return Object.values(value);
    return [value];
  }
}

/** Свободный словарь (в шаблоне был `{}`): любые ключи. */
class LooseObjectField extends fields.ObjectField {
  constructor(initial = {}) {
    super({ required: true, nullable: false, initial: () => foundry.utils.deepClone(initial) });
  }
  _cast(value) {
    return (value && typeof value === "object" && !Array.isArray(value)) ? value : this.getInitialValue();
  }
}

/** Вложенный объект: не-объект → пустой объект (поля заполнятся значениями по умолчанию). */
class LooseSchemaField extends fields.SchemaField {
  _cast(value) {
    return (value && typeof value === "object" && !Array.isArray(value)) ? value : {};
  }
}

/** Значение без фиксированного типа (в шаблоне было null). */
const anyField = (initial) => new fields.AnyField({ required: false, nullable: true, initial });

// ── Построение схемы из значений по умолчанию ─────────────────────────────────

function fieldFor(value) {
  if (value === null || value === undefined) return anyField(null);
  if (typeof value === "boolean") return new LooseBooleanField(value);
  if (typeof value === "number")  return new LooseNumberField(value);
  if (typeof value === "string")  return new LooseStringField(value);
  if (Array.isArray(value))       return new LooseArrayField(value);
  if (typeof value === "object") {
    if (!Object.keys(value).length) return new LooseObjectField(value);
    return new LooseSchemaField(schemaFor(value));
  }
  return anyField(value);
}

function schemaFor(defaults) {
  const schema = {};
  for (const [k, v] of Object.entries(defaults)) schema[k] = fieldFor(v);
  return schema;
}

// ── Базовая модель ────────────────────────────────────────────────────────────

class WarhammerSystemModel extends foundry.abstract.TypeDataModel {
  /** Ключ в SYSTEM_DEFAULTS: [documentName, type]. Задаётся у подклассов. */
  static defaultsKey = null;

  static defineSchema() {
    const [doc, type] = this.defaultsKey;
    return schemaFor(SYSTEM_DEFAULTS[doc][type]);
  }

  /** Не выбрасываем неизвестные ключи из старых данных (как template.json). */
  static _preCleanData(data, options, _state) {
    super._preCleanData(data, options, _state);
    options.prune = false;
  }
}

// ── Миграции старых форматов данных ───────────────────────────────────────────

const ASPIR_LEGACY = { pride: "Гордость", motivation: "Мотивация", influence: "Влияние" };

/**
 * Персонаж/демон/Демон-Принц: «Стремления» — список (стр. 22), а «Фактор
 * Прибыли» раньше жил в том же поле (aspirations.profitFactor) и конфликтовал
 * со списком. Выносим его в отдельное поле profitFactor.
 */
function migrateCharacterLike(source) {
  const asp = source.aspirations;
  if (asp && typeof asp === "object" && !Array.isArray(asp)) {
    const hasLegacyKey =
      "pride" in asp ||
      "motivation" in asp ||
      "influence" in asp ||
      "profitFactor" in asp;
    if (hasLegacyKey) {
      if (source.profitFactor === undefined && asp.profitFactor !== undefined) {
        source.profitFactor = Number(asp.profitFactor) || 0;
      }
      const list = [];
      for (const [k, label] of Object.entries(ASPIR_LEGACY)) {
        const txt = String(asp[k] ?? "").trim();
        if (txt) list.push({ custom: true, name: `${label}: ${txt}`, mods: "", desc: "" });
      }
      source.aspirations = list;
    } else {
      const keys = Object.keys(asp);
      if (keys.length && keys.every(k => /^\d+$/.test(k))) {
        source.aspirations = keys.sort((a, b) => Number(a) - Number(b)).map(k => asp[k]);
      } else {
        source.aspirations = Object.values(asp);
      }
    }
  }
  return source;
}

/** Препарат: старый текстовый формат зависимости → объект. */
function migrateDrug(source) {
  if (typeof source.addiction === "string") {
    const txt = source.addiction;
    source.addiction = { hasAddiction: !!txt.trim(), penalty: txt };
  }
  return source;
}

const MIGRATIONS = {
  "Actor.character":   migrateCharacterLike,
  "Actor.daemon":      migrateCharacterLike,
  "Actor.demonPrince": migrateCharacterLike,
  "Item.drug":         migrateDrug
};

// ── Классы моделей по типам ───────────────────────────────────────────────────

function makeModel(doc, type) {
  const migrate = MIGRATIONS[`${doc}.${type}`];
  const name = `Warhammer${type[0].toUpperCase()}${type.slice(1)}${doc}Data`;
  const cls = {
    [name]: class extends WarhammerSystemModel {
      static defaultsKey = [doc, type];
      static migrateData(source) {
        if (migrate) migrate(source);
        return super.migrateData(source);
      }
    }
  }[name];
  return cls;
}

export const ACTOR_MODELS = Object.fromEntries(
  Object.keys(SYSTEM_DEFAULTS.Actor).map(t => [t, makeModel("Actor", t)]));
export const ITEM_MODELS = Object.fromEntries(
  Object.keys(SYSTEM_DEFAULTS.Item).map(t => [t, makeModel("Item", t)]));

/** Регистрирует модели в CONFIG (вызывается в хуке init). */
export function registerDataModels() {
  Object.assign(CONFIG.Actor.dataModels, ACTOR_MODELS);
  Object.assign(CONFIG.Item.dataModels,  ITEM_MODELS);
}

// Для тестов вне Foundry.
export const _internals = { schemaFor, migrateCharacterLike, migrateDrug };
