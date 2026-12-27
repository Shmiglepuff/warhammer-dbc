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
//   • неизвестные ключи в исходных данных сохраняются в _cleanType/cleanData
//     (Foundry v13 и v14), чтобы ничего не потерять из старых миров.
//  Новые поля добавляйте в module/data/defaults/*.mjs (реэкспорт в defaults.mjs) — схема подхватит их сама.
// ─────────────────────────────────────────────────────────────────────────────

import { SYSTEM_DEFAULTS } from "./defaults.mjs";

const _clone = (v) => (typeof globalThis.foundry?.utils?.deepClone === "function"
  ? globalThis.foundry.utils.deepClone(v)
  : structuredClone(v));

const _isPlainObject = (v) => (typeof globalThis.foundry?.utils?.getType === "function"
  ? globalThis.foundry.utils.getType(v) === "Object"
  : (v !== null && typeof v === "object" && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype));

const _UNSAFE_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function _isDataOperator(v) {
  if (!v || typeof v !== "object") return false;
  const ops = globalThis.foundry?.data?.operators;
  if (ops) {
    if (ops.ForcedDeletion && v instanceof ops.ForcedDeletion) return true;
    if (ops.ForcedReplacement && v instanceof ops.ForcedReplacement) return true;
  }
  const name = v.constructor?.name;
  return name === "ForcedDeletion" || name === "ForcedReplacement";
}

function _isForcedDeletion(v) {
  if (!v || typeof v !== "object") return false;
  const ops = globalThis.foundry?.data?.operators;
  if (ops?.ForcedDeletion && v instanceof ops.ForcedDeletion) return true;
  return v.constructor?.name === "ForcedDeletion";
}

function _isKnownDotPath(key, known) {
  if (!key.includes(".")) return false;
  const root = key.split(".")[0];
  return Boolean(root && (root in known));
}

function _needsUnknownKeyPass(raw, knownFields) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return false;
  const known = knownFields || {};
  for (const k in raw) {
    if (!Object.prototype.hasOwnProperty.call(raw, k)) continue;
    if (k.startsWith("-=") || k.startsWith("==")) return true;
    if (_isKnownDotPath(k, known)) continue;
    if (!(k in known)) return true;
    const v = raw[k];
    if (v && typeof v === "object" && _isDataOperator(v)) return true;
  }
  return false;
}

function _preserveUnknownKeys(raw, cleaned, knownFields, partial = false) {
  if (!raw || !cleaned || typeof cleaned !== "object") return cleaned;
  const known = knownFields || {};
  const deletedKeys = new Set();
  for (const [k, v] of Object.entries(raw)) {
    if (k.startsWith("-=")) {
      const target = k.slice(2);
      if (target && !_UNSAFE_KEYS.has(target)) {
        deletedKeys.add(target);
        if (!(target in known) && !_isKnownDotPath(target, known)) {
          if (target in cleaned) delete cleaned[target];
          if (partial) cleaned[k] = v;
        }
      }
    } else if (_isForcedDeletion(v)) {
      deletedKeys.add(k);
      if (!(k in known) && !_isKnownDotPath(k, known)) {
        if (partial) cleaned[k] = v;
        else if (k in cleaned) delete cleaned[k];
      }
    }
  }
  for (const [k, v] of Object.entries(raw)) {
    if (k.startsWith("-=") || k.startsWith("==") || _UNSAFE_KEYS.has(k)) continue;
    if (deletedKeys.has(k) || _isDataOperator(v)) continue;
    if (_isKnownDotPath(k, known)) continue;
    if (!(k in known) && !(k in cleaned) && v !== undefined) {
      cleaned[k] = v;
    }
  }
  return cleaned;
}

// ── Лёгкие заглушки базовых классов для импорта в Node-тестах без Foundry ────

class _FallbackDataField {
  constructor(options = {}) {
    this.options = options;
    this.initial = options.initial;
  }
  getInitialValue(data) {
    return typeof this.initial === "function" ? this.initial(data) : this.initial;
  }
  _cast(value) { return value; }
  _cleanType(value, _options, _state) { return value; }
  clean(value, options = {}, _state = {}) {
    if (value === undefined) return this.getInitialValue();
    return this._cleanType(this._cast(value), options, _state);
  }
}

class _FallbackArrayField extends _FallbackDataField {
  constructor(element, options = {}) {
    super(options);
    this.element = element;
  }
}

class _FallbackSchemaField extends _FallbackDataField {
  constructor(fieldsObj = {}, options = {}) {
    super(options);
    this.fields = fieldsObj;
  }
  _cleanType(data, options = {}, _state = {}) {
    const out = {};
    for (const [k, field] of Object.entries(this.fields)) {
      if (options?.partial && !(k in data)) continue;
      const innerState = { ..._state, source: _state?.source?.[k] };
      out[k] = field.clean(data[k], options, innerState);
    }
    return out;
  }
}

const fields = globalThis.foundry?.data?.fields ?? {
  NumberField:  class extends _FallbackDataField {},
  StringField:  class extends _FallbackDataField {},
  BooleanField: class extends _FallbackDataField {},
  ArrayField:   _FallbackArrayField,
  ObjectField:  class extends _FallbackDataField {},
  SchemaField:  _FallbackSchemaField,
  AnyField:     class extends _FallbackDataField {}
};

class _FallbackTypeDataModel {
  static get schema() {
    if (!Object.prototype.hasOwnProperty.call(this, "_schema")) {
      this._schema = new fields.SchemaField(this.defineSchema());
    }
    return this._schema;
  }
  static defineSchema() { return {}; }
  static migrateData(source) { return source; }
  static cleanData(source = {}, options = {}, _state = {}) {
    return this.schema.clean(source, options, _state);
  }
}

const BaseTypeDataModel = globalThis.foundry?.abstract?.TypeDataModel ?? _FallbackTypeDataModel;

// ── «Мягкие» поля: приводят тип вместо ошибки валидации ──────────────────────

/**
 * Число: строки приводятся («20м» → 20, «1,5» → 1.5), пустое/пробельное/булево/
 * неразбираемое → значение по умолчанию (`getInitialValue()`).
 */
class LooseNumberField extends fields.NumberField {
  constructor(initial = 0) {
    super({ required: true, nullable: false, initial });
  }
  _cast(value) {
    if (Array.isArray(value)) value = value.at(-1);
    if (value === null || value === undefined || typeof value === "boolean") {
      return this.getInitialValue();
    }
    if (typeof value === "string") {
      if (!value.trim()) return this.getInitialValue();
    } else if (typeof value === "object") {
      return this.getInitialValue();
    }
    let n = Number(value);
    if (!Number.isFinite(n) && typeof value === "string") {
      const m = value.replace(/\u2212/g, "-").match(/^\s*([+-]?\d+(?:[.,]\d+)?)/);
      if (m) n = Number(m[1].replace(",", "."));
    }
    return Number.isFinite(n) ? n : this.getInitialValue();
  }
}

/** Строка: null/undefined → значение по умолчанию; прочее — String(). */
class LooseStringField extends fields.StringField {
  constructor(initial = "") {
    super({ required: true, nullable: false, blank: true, trim: false, initial });
  }
  _cast(value) {
    if (value === null || value === undefined) return this.getInitialValue();
    if (Array.isArray(value)) value = value.at(-1) ?? "";
    if (typeof value === "object") {
      try { return JSON.stringify(value); } catch { return this.getInitialValue(); }
    }
    return String(value);
  }
}

/** Логическое: «true»/«false»/«yes»/«no»/«on»/«off»/«1»/«0» без учёта регистра; массив → любой true. */
class LooseBooleanField extends fields.BooleanField {
  constructor(initial = false) {
    super({ required: true, nullable: false, initial });
  }
  _cast(value) {
    if (Array.isArray(value)) return value.some(v => this._cast(v));
    if (typeof value === "string") {
      const norm = value.trim().toLowerCase();
      if (norm === "" || norm === "false" || norm === "0" || norm === "off" || norm === "no") return false;
      if (norm === "true" || norm === "1" || norm === "on" || norm === "yes") return true;
    }
    return Boolean(value);
  }
}

/** Массив произвольных элементов; объект {0:…,1:…} из формы → массив. */
class LooseArrayField extends fields.ArrayField {
  constructor(initial = []) {
    const isEmpty = Array.isArray(initial) && initial.length === 0;
    super(new fields.AnyField({ required: false, nullable: true }), {
      required: true,
      nullable: false,
      initial: isEmpty ? () => [] : () => _clone(initial)
    });
  }
  _cast(value) {
    if (Array.isArray(value)) return value;
    if (value === null || value === undefined || value === "") return this.getInitialValue();
    if (_isPlainObject(value)) {
      const keys = Object.keys(value);
      if (!keys.length) return this.getInitialValue();
      const numKeys = [];
      for (const k of keys) {
        if (k.startsWith("-=") || k.startsWith("==")) continue;
        if (/^\d+$/.test(k)) numKeys.push(k);
        else return this.getInitialValue();
      }
      if (!numKeys.length) return this.getInitialValue();
      return numKeys.sort((a, b) => Number(a) - Number(b)).map(k => value[k]);
    }
    return [value];
  }
}

/** Свободный словарь (в шаблоне был `{}`): любые ключи. */
class LooseObjectField extends fields.ObjectField {
  constructor(initial = {}) {
    const isEmpty = initial && typeof initial === "object" && !Array.isArray(initial) && Object.keys(initial).length === 0;
    super({ required: true, nullable: false, initial: isEmpty ? () => ({}) : () => _clone(initial) });
  }
  _cast(value) {
    return (value && typeof value === "object" && !Array.isArray(value)) ? value : this.getInitialValue();
  }
}

/** Вложенный объект: не-объект → пустой объект; неизвестные ключи сохраняются после очистки (v13 и v14). */
class LooseSchemaField extends fields.SchemaField {
  _cast(value) {
    return (value && typeof value === "object" && !Array.isArray(value)) ? value : {};
  }
  _cleanType(data, options, _state = {}) {
    if (!_needsUnknownKeyPass(data, this.fields)) {
      return super._cleanType(data, options, _state);
    }
    const raw = { ...data };
    const cleaned = super._cleanType(data, options, _state);
    return _preserveUnknownKeys(raw, cleaned, this.fields, Boolean(options?.partial));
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

class WarhammerSystemModel extends BaseTypeDataModel {
  /** Ключ в SYSTEM_DEFAULTS: [documentName, type]. Задаётся у подклассов. */
  static defaultsKey = null;

  static defineSchema() {
    const [doc, type] = this.defaultsKey;
    return schemaFor(SYSTEM_DEFAULTS[doc][type]);
  }

  /** Не выбрасываем неизвестные ключи корневого уровня из старых данных (v13 и v14). */
  static cleanData(source = {}, options = {}, _state = {}) {
    const known = this.schema?.fields;
    if (!_needsUnknownKeyPass(source, known)) {
      return super.cleanData(source, options, _state);
    }
    const raw = { ...source };
    const cleaned = super.cleanData(source, options, _state);
    return _preserveUnknownKeys(raw, cleaned, known, Boolean(options?.partial));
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
  if (!globalThis.CONFIG?.Actor?.dataModels || !globalThis.CONFIG?.Item?.dataModels) return;
  Object.assign(CONFIG.Actor.dataModels, ACTOR_MODELS);
  Object.assign(CONFIG.Item.dataModels,  ITEM_MODELS);
}

// Для тестов вне Foundry.
export const _internals = {
  schemaFor,
  fieldFor,
  LooseNumberField,
  LooseStringField,
  LooseBooleanField,
  LooseArrayField,
  LooseObjectField,
  LooseSchemaField,
  WarhammerSystemModel,
  migrateCharacterLike,
  migrateDrug
};
