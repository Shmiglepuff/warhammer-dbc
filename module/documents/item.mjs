// module/documents/item.mjs

import { collectManualFieldsFromUpdate } from "../helpers/item-manual-fields.mjs";

const BaseItem = globalThis.Item ?? class {};

function _getProp(obj, path) {
  if (typeof globalThis.foundry?.utils?.getProperty === "function") {
    return globalThis.foundry.utils.getProperty(obj, path);
  }
  if (!obj || typeof obj !== "object") return undefined;
  if (Object.prototype.hasOwnProperty.call(obj, path)) return obj[path];
  let cur = obj;
  for (const part of String(path).split(".")) {
    if (cur == null || typeof cur !== "object" || !Object.prototype.hasOwnProperty.call(cur, part)) return undefined;
    cur = cur[part];
  }
  return cur;
}

function _setProp(obj, path, value) {
  if (typeof globalThis.foundry?.utils?.setProperty === "function") {
    return globalThis.foundry.utils.setProperty(obj, path, value);
  }
  if (!obj || typeof obj !== "object") return false;
  const parts = String(path).split(".");
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    const p = parts[i];
    if (!cur[p] || typeof cur[p] !== "object") cur[p] = {};
    cur = cur[p];
  }
  cur[parts[parts.length - 1]] = value;
  return true;
}

export class WarhammerItem extends BaseItem {
  prepareData() { super.prepareData?.(); }

  /**
   * Трейт с рейтингом (X): авто-эффекты (Unnatural, Natural Armour, Fear…)
   * следуют за рейтингом. Если поле авто-эффекта совпадало со старым рейтингом,
   * оно меняется вместе с ним — иначе «Unnatural Strength (4)» из библиотеки
   * продолжал бы давать +1 (значение по умолчанию), пока его не поправят руками.
   * Работает и при одновременном переключении `system.hasRating: false → true`
   * с обновлением `system.rating`. Поля, отредактированные вручную (≠ старому
   * рейтингу), не трогаются.
   */
  async _preUpdate(changed, options, user) {
    const allowed = await super._preUpdate?.(changed, options, user);
    if (allowed === false) return false;

    // Фиксируем поля встроенного предмета актёра, изменённые игроком/ГМом вручную
    // (вес, урон, броня, описание и т.д.), чтобы world-sync не сбрасывал их при обновлении системы.
    const isActorItem = this.parent?.documentName === "Actor";
    const isSystemSync = Boolean(
      options?.whWorldSync
      || options?.whSystemMigration
      || options?.whAptFix
      || options?.whSigilliteFix
      || options?.whResetManualFields
      || options?.whSkipManualTrack
    );
    if (isActorItem && !isSystemSync) {
      const nextManual = collectManualFieldsFromUpdate(this, changed);
      if (nextManual) {
        _setProp(changed, "flags.warhammer-dbc.manualFields", nextManual);
      }
    }

    // Скидка Матрицы относится только к данному проявлению психосилы.
    if (this.type === "psychicPower" && _getProp(changed, "system.isSustained") === false) {
      _setProp(changed, "flags.warhammer-dbc.sustainDiscount", 0);
      _setProp(changed, "system.cycleFree", false);
    }
    const changedHasRating = _getProp(changed, "system.hasRating");
    const nextHasRating = changedHasRating !== undefined
      ? Boolean(changedHasRating)
      : Boolean(this.system?.hasRating);
    if (this.type !== "trait" || !nextHasRating) return allowed;

    const newR = _getProp(changed, "system.rating");
    if (newR === undefined) return allowed;
    const oldR = Number(this.system?.rating) || 0;
    const nr   = Number(newR) || 0;
    if (nr === oldR) return allowed;

    const fx = this.system?.effects || {};
    const effCharBonusStat = _getProp(changed, "system.effects.charBonusStat") ?? fx.charBonusStat;
    for (const k of ["charBonusValue", "armourAll", "naturalArmour", "machine", "fearRating", "flyer"]) {
      const curVal = Number(fx[k]) || 0;
      const tracksRating = k === "charBonusValue"
        ? (Boolean(effCharBonusStat) && curVal === oldR)
        : (oldR > 0 && curVal === oldR);
      if (tracksRating) {
        if (_getProp(changed, `system.effects.${k}`) === undefined) {
          _setProp(changed, `system.effects.${k}`, nr);
        }
      }
    }
    if (oldR > 0 && Array.isArray(fx.charBonuses) && _getProp(changed, "system.effects.charBonuses") === undefined) {
      const list = fx.charBonuses.map(cb => ((Number(cb?.value) || 0) === oldR ? { ...cb, value: nr } : cb));
      if (list.some((cb, i) => cb !== fx.charBonuses[i])) {
        _setProp(changed, "system.effects.charBonuses", list);
      }
    }
    return allowed;
  }
}
