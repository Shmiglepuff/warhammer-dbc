export class WarhammerItem extends Item {
  prepareData() { super.prepareData(); }

  /**
   * Трейт с рейтингом (X): авто-эффекты (Unnatural, Natural Armour, Fear…)
   * следуют за рейтингом. Если поле авто-эффекта совпадало со старым рейтингом,
   * оно меняется вместе с ним — иначе «Unnatural Strength (4)» из библиотеки
   * продолжал бы давать +1 (значение по умолчанию), пока его не поправят руками.
   * Поля, отредактированные вручную (≠ старому рейтингу), не трогаются.
   */
  async _preUpdate(changed, options, user) {
    const allowed = await super._preUpdate(changed, options, user);
    if (allowed === false) return false;
    if (this.type !== "trait" || !this.system?.hasRating) return allowed;
    const newR = foundry.utils.getProperty(changed, "system.rating");
    if (newR === undefined) return allowed;
    const oldR = Number(this.system.rating) || 0;
    const nr   = Number(newR) || 0;
    if (nr === oldR) return allowed;
    const fx = this.system.effects || {};
    for (const k of ["charBonusValue", "armourAll", "fearRating"]) {
      const curVal = Number(fx[k]) || 0;
      const tracksRating = k === "charBonusValue"
        ? (Boolean(fx.charBonusStat) && curVal === oldR)
        : (oldR > 0 && curVal === oldR);
      if (tracksRating) {
        if (foundry.utils.getProperty(changed, `system.effects.${k}`) === undefined)
          foundry.utils.setProperty(changed, `system.effects.${k}`, nr);
      }
    }
    if (oldR > 0 && Array.isArray(fx.charBonuses) && foundry.utils.getProperty(changed, "system.effects.charBonuses") === undefined) {
      const list = fx.charBonuses.map(cb => ((Number(cb?.value) || 0) === oldR ? { ...cb, value: nr } : cb));
      if (list.some((cb, i) => cb !== fx.charBonuses[i]))
        foundry.utils.setProperty(changed, "system.effects.charBonuses", list);
    }
    return allowed;
  }
}
