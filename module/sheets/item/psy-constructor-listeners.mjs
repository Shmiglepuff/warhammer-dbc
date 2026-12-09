// module/sheets/item/psy-constructor-listeners.mjs
// Слушатели DOM для визуального конструктора психосил (с изоляцией change от submitOnChange в ItemSheetV2).

import { WEAPON_PROPERTIES } from "../../constants/weapon-properties.mjs";
import { PSY_EXTRA_TYPE_LABELS, PSY_POWER_PRESETS } from "../../constants/psy-constructor.mjs";
import { parsePsyProps } from "../../combat/psy-formula.mjs";
import { esc } from "../../helpers/html.mjs";

function parseHybridNumFormula(raw) {
  const s = String(raw ?? "").trim();
  if (!s) return { value: 0, formula: "" };
  const norm = s.replace(/[−–—]/g, "-");
  if (/^[+-]?\d+$/.test(norm)) return { value: Number(norm), formula: "" };
  return { value: 0, formula: s };
}

function applyPropRatingValue(prop, def, slot, raw) {
  const s = String(raw ?? "").trim();
  const isSecond = slot === 2;
  const numKey = isSecond ? "rating2" : "rating";
  const formKey = isSecond ? "rating2F" : "ratingF";
  const isDice = isSecond ? !!def?.rating2Dice : !!def?.ratingDice;

  if (!s) {
    prop[numKey] = isDice ? "" : 0;
    prop[formKey] = "";
    return;
  }
  const norm = s.replace(/[−–—]/g, "-");
  if (!isDice && /^-?\d+$/.test(norm)) {
    prop[numKey] = Number(norm);
    prop[formKey] = "";
  } else if (isDice && !/PR|ПР|Успех|Провал|W\.b|T\.b|S\.b|I\.b|A\.b|P\.b|F\.b|½/i.test(s)) {
    prop[numKey] = s;
    prop[formKey] = "";
  } else {
    prop[numKey] = isDice ? "" : 0;
    prop[formKey] = s;
  }
}

function hasExistingMechanics(sys) {
  if (!sys) return false;
  if (sys.damage || sys.penFormula || sys.opposed?.char || sys.charDamageStat) return true;
  if ((sys.weaponProps || []).length || (sys.profiles || []).length) return true;
  const ef = sys.effects || {};
  if ((ef.charBonuses || []).length || (ef.charValueBonuses || []).length) return true;
  if ((ef.inflictConditions || []).length || (ef.testMods || []).length || (ef.clearConditions || []).length) return true;
  if (ef.armourAll || ef.armourFormula || ef.forceFieldFormula || ef.ablativeFormula) return true;
  if (ef.healFormula || ef.clearFatigue || ef.fearRating || ef.fearFormula || ef.weaponBuff?.enabled) return true;
  if (ef.initMod || ef.initFormula || ef.speedMod || ef.speedFormula || ef.flyerFormula || ef.woundsBonus || ef.woundsFormula) return true;
  return false;
}

/** Останавливает всплытие change к <form submitOnChange: true> ItemSheetV2, исключая гонки перезаписи. */
function bindChange(root, sel, fn) {
  root.find(sel).on("change", async ev => {
    ev.stopPropagation();
    await fn(ev);
  });
}

/** Привязать слушатели конструктора психосил на листе предмета psychicPower. */
export function bindPsyConstructorListeners(sheet, html) {
  const item = sheet.item;
  if (item.type !== "psychicPower") return;

  // 1. Шаблоны быстрого заполнения
  html.find(".psy-preset-apply[data-preset]").on("click", async ev => {
    ev.preventDefault();
    const key = ev.currentTarget.dataset.preset;
    const preset = PSY_POWER_PRESETS[key];
    if (!preset) return;

    if (hasExistingMechanics(item.system)) {
      const ok = await foundry.applications.api.DialogV2.confirm({
        window: { title: `Применить шаблон «${preset.label}»`, icon: "fa-solid fa-wand-magic-sparkles" },
        classes: ["warhammer-dbc", "wh-cog", "wh-holo"],
        content: `<p>Заполнить механические поля психосилы <b>${esc(item.name)}</b> по шаблону <b>${esc(preset.label)}</b>?</p>
          <p style="font-size:0.86em;opacity:0.8;">Название, дисциплина, цена XP, требуемый PR и текст правил сохранятся. Текущий урон и эффекты будут заменены.</p>`,
        yes: { label: "Применить шаблон" },
        no: { label: "Отмена" },
        rejectClose: false
      });
      if (!ok) return;
    }

    const data = preset.build();
    const patch = {};
    for (const [k, v] of Object.entries(data)) patch[`system.${k}`] = v;
    await item.update(patch);
  });

  // 2. Доп. типы (extraTypes)
  bindChange(html, ".xtype-add-select", async ev => {
    const type = ev.currentTarget.value;
    if (!type) return;
    const arr = foundry.utils.deepClone(item.system.extraTypes || []);
    if (!arr.some(e => e.type === type)) {
      arr.push({ type, label: PSY_EXTRA_TYPE_LABELS[type] || type, x: "" });
      await item.update({ "system.extraTypes": arr });
    }
  });
  html.find(".xtype-remove").on("click", async ev => {
    ev.preventDefault();
    const idx = Number(ev.currentTarget.dataset.index);
    const type = ev.currentTarget.dataset.type;
    const arr = (item.system.extraTypes || []).filter((e, i) =>
      Number.isFinite(idx) ? i !== idx : e.type !== type
    );
    await item.update({ "system.extraTypes": arr });
  });
  bindChange(html, ".xtype-x", async ev => {
    const idx = Number(ev.currentTarget.dataset.index);
    const type = ev.currentTarget.dataset.type;
    const raw = ev.currentTarget.value.trim();
    const arr = foundry.utils.deepClone(item.system.extraTypes || []);
    const entry = Number.isFinite(idx) ? arr[idx] : arr.find(e => e.type === type);
    if (entry) {
      entry.x = /^-?\d+$/.test(raw) ? Number(raw) : raw;
      await item.update({ "system.extraTypes": arr });
    }
  });

  // 3. Особые свойства атаки (weaponProps — поддержка чисел и формул ratingF/rating2F)
  bindChange(html, ".wprop-add-select", async ev => {
    const key = ev.currentTarget.value;
    if (!key) return;
    const props = foundry.utils.deepClone(item.system.weaponProps || []);
    if (!props.some(p => p.key === key)) {
      const def = WEAPON_PROPERTIES[key];
      props.push({
        key,
        rating: def?.ratingDice ? "" : 0,
        rating2: def?.rating2Dice ? "" : 0,
        ratingF: "",
        rating2F: ""
      });
      await item.update({ "system.weaponProps": props });
    }
  });
  html.find(".wprop-remove").on("click", async ev => {
    ev.preventDefault();
    const key = ev.currentTarget.dataset.key;
    if (!key) return;
    const props = (item.system.weaponProps || []).filter(p => p.key !== key);
    await item.update({ "system.weaponProps": props });
  });
  bindChange(html, ".psy-wprop-input", async ev => {
    const key = ev.currentTarget.dataset.key;
    const slot = Number(ev.currentTarget.dataset.slot) || 1;
    const props = foundry.utils.deepClone(item.system.weaponProps || []);
    const p = props.find(x => x.key === key);
    if (!p) return;
    applyPropRatingValue(p, WEAPON_PROPERTIES[key], slot, ev.currentTarget.value);
    await item.update({ "system.weaponProps": props });
  });

  // 4. Доп. профили атаки (profiles)
  html.find(".psy-profile-add").on("click", async ev => {
    ev.preventDefault();
    const arr = foundry.utils.deepClone(item.system.profiles || []);
    arr.push({
      label: "", damage: "", damageType: "energy", damageSubtype: "",
      penetration: 0, penFormula: "", propsText: "", weaponProps: [],
      charDamageStat: "", charDamageFormula: ""
    });
    await item.update({ "system.profiles": arr });
  });
  html.find(".psy-profile-remove").on("click", async ev => {
    ev.preventDefault();
    const i = Number(ev.currentTarget.dataset.index);
    const arr = (item.system.profiles || []).filter((_, idx) => idx !== i);
    await item.update({ "system.profiles": arr });
  });
  bindChange(html, ".psy-profile-field", async ev => {
    const i = Number(ev.currentTarget.dataset.index);
    const field = ev.currentTarget.dataset.field;
    const arr = foundry.utils.deepClone(item.system.profiles || []);
    if (!arr[i]) return;
    const val = ev.currentTarget.value;
    arr[i][field] = field === "penetration" ? (parseInt(val) || 0) : val;
    if (field === "propsText") arr[i].weaponProps = parsePsyProps(val);
    await item.update({ "system.profiles": arr });
  });

  // 5. Вариации броска (variants)
  html.find(".psy-variant-add").on("click", async ev => {
    ev.preventDefault();
    const arr = foundry.utils.deepClone(item.system.variants || []);
    arr.push({ label: "", testMod: 0, note: "" });
    await item.update({ "system.variants": arr });
  });
  html.find(".psy-variant-remove").on("click", async ev => {
    ev.preventDefault();
    const i = Number(ev.currentTarget.dataset.index);
    const arr = (item.system.variants || []).filter((_, idx) => idx !== i);
    await item.update({ "system.variants": arr });
  });
  bindChange(html, ".psy-variant-field", async ev => {
    const i = Number(ev.currentTarget.dataset.index);
    const field = ev.currentTarget.dataset.field;
    const arr = foundry.utils.deepClone(item.system.variants || []);
    if (!arr[i]) return;
    arr[i][field] = field === "testMod" ? (parseInt(ev.currentTarget.value) || 0) : ev.currentTarget.value;
    await item.update({ "system.variants": arr });
  });

  // 6. Бонусы Unnatural характеристик (effects.charBonuses)
  bindChange(html, ".psy-cbonus-add", async ev => {
    const stat = ev.currentTarget.value;
    if (!stat) return;
    const arr = foundry.utils.deepClone(item.system.effects?.charBonuses || []);
    arr.push({ stat, value: 0, formula: "½PR(окр.▲)" });
    await item.update({ "system.effects.charBonuses": arr, "system.effects.autoGenerated": false });
  });
  html.find(".psy-cbonus-remove").on("click", async ev => {
    ev.preventDefault();
    const idx = Number(ev.currentTarget.dataset.index);
    const arr = (item.system.effects?.charBonuses || []).filter((_, i) => i !== idx);
    await item.update({ "system.effects.charBonuses": arr, "system.effects.autoGenerated": false });
  });
  bindChange(html, ".psy-cbonus-val", async ev => {
    const idx = Number(ev.currentTarget.dataset.index);
    const arr = foundry.utils.deepClone(item.system.effects?.charBonuses || []);
    if (!arr[idx]) return;
    const { value, formula } = parseHybridNumFormula(ev.currentTarget.value);
    arr[idx].value = value;
    arr[idx].formula = formula;
    await item.update({ "system.effects.charBonuses": arr, "system.effects.autoGenerated": false });
  });

  // 7. Плоские/PR бонусы характеристик (effects.charValueBonuses)
  bindChange(html, ".psy-cvbonus-add", async ev => {
    const stat = ev.currentTarget.value;
    if (!stat) return;
    const arr = foundry.utils.deepClone(item.system.effects?.charValueBonuses || []);
    arr.push({ stat, value: 10, formula: "" });
    await item.update({ "system.effects.charValueBonuses": arr, "system.effects.autoGenerated": false });
  });
  html.find(".psy-cvbonus-remove").on("click", async ev => {
    ev.preventDefault();
    const idx = Number(ev.currentTarget.dataset.index);
    const arr = (item.system.effects?.charValueBonuses || []).filter((_, i) => i !== idx);
    await item.update({ "system.effects.charValueBonuses": arr, "system.effects.autoGenerated": false });
  });
  bindChange(html, ".psy-cvbonus-val", async ev => {
    const idx = Number(ev.currentTarget.dataset.index);
    const arr = foundry.utils.deepClone(item.system.effects?.charValueBonuses || []);
    if (!arr[idx]) return;
    const { value, formula } = parseHybridNumFormula(ev.currentTarget.value);
    arr[idx].value = value;
    arr[idx].formula = formula;
    await item.update({ "system.effects.charValueBonuses": arr, "system.effects.autoGenerated": false });
  });

  // 8. Очищение состояний (effects.clearConditions)
  bindChange(html, ".psy-clrcond-add", async ev => {
    const key = ev.currentTarget.value;
    if (!key) return;
    const arr = [...(item.system.effects?.clearConditions || [])];
    if (!arr.includes(key)) {
      arr.push(key);
      await item.update({ "system.effects.clearConditions": arr, "system.effects.autoGenerated": false });
    }
  });
  html.find(".psy-clrcond-remove").on("click", async ev => {
    ev.preventDefault();
    const key = ev.currentTarget.dataset.key;
    const arr = (item.system.effects?.clearConditions || []).filter(k => k !== key);
    await item.update({ "system.effects.clearConditions": arr, "system.effects.autoGenerated": false });
  });

  // 9. Накладываемые состояния (effects.inflictConditions)
  html.find(".psy-cond-add").on("click", async ev => {
    ev.preventDefault();
    const arr = foundry.utils.deepClone(item.system.effects?.inflictConditions || []);
    arr.push({ key: "stunned", rounds: "1", level: "", resistChar: "wp", resistMod: 0, note: "" });
    await item.update({ "system.effects.inflictConditions": arr, "system.effects.autoGenerated": false });
  });
  html.find(".psy-cond-remove").on("click", async ev => {
    ev.preventDefault();
    const idx = Number(ev.currentTarget.dataset.index);
    const arr = (item.system.effects?.inflictConditions || []).filter((_, i) => i !== idx);
    await item.update({ "system.effects.inflictConditions": arr, "system.effects.autoGenerated": false });
  });
  bindChange(html, ".psy-cond-field", async ev => {
    const idx = Number(ev.currentTarget.dataset.index);
    const field = ev.currentTarget.dataset.field;
    const arr = foundry.utils.deepClone(item.system.effects?.inflictConditions || []);
    if (!arr[idx]) return;
    const raw = ev.currentTarget.value;
    arr[idx][field] = field === "resistMod" ? (parseInt(raw) || 0) : raw;
    await item.update({ "system.effects.inflictConditions": arr, "system.effects.autoGenerated": false });
  });

  // 10. Модификаторы тестов (effects.testMods)
  html.find(".psy-tmod-add").on("click", async ev => {
    ev.preventDefault();
    const arr = foundry.utils.deepClone(item.system.effects?.testMods || []);
    arr.push({ scope: "all", label: "", mod: 10, formula: "", adv: false, dis: false });
    await item.update({ "system.effects.testMods": arr, "system.effects.autoGenerated": false });
  });
  html.find(".psy-tmod-remove").on("click", async ev => {
    ev.preventDefault();
    const idx = Number(ev.currentTarget.dataset.index);
    const arr = (item.system.effects?.testMods || []).filter((_, i) => i !== idx);
    await item.update({ "system.effects.testMods": arr, "system.effects.autoGenerated": false });
  });
  bindChange(html, ".psy-tmod-field", async ev => {
    const idx = Number(ev.currentTarget.dataset.index);
    const field = ev.currentTarget.dataset.field;
    const arr = foundry.utils.deepClone(item.system.effects?.testMods || []);
    if (!arr[idx]) return;
    if (field === "modHybrid") {
      const { value, formula } = parseHybridNumFormula(ev.currentTarget.value);
      arr[idx].mod = value;
      arr[idx].formula = formula;
    } else if (field === "adv" || field === "dis") {
      arr[idx][field] = Boolean(ev.currentTarget.checked);
    } else {
      arr[idx][field] = ev.currentTarget.value;
    }
    await item.update({ "system.effects.testMods": arr, "system.effects.autoGenerated": false });
  });

  // 11. Бафф оружия: добавляемые свойства (effects.weaponBuff.addProps — с формулами)
  bindChange(html, ".wbuff-add-select", async ev => {
    const key = ev.currentTarget.value;
    if (!key) return;
    const props = foundry.utils.deepClone(item.system.effects?.weaponBuff?.addProps || []);
    if (!props.some(p => p.key === key)) {
      const def = WEAPON_PROPERTIES[key];
      props.push({
        key,
        rating: def?.ratingDice ? "" : 0,
        rating2: def?.rating2Dice ? "" : 0,
        ratingF: "",
        rating2F: ""
      });
      await item.update({
        "system.effects.weaponBuff.addProps": props,
        "system.effects.autoGenerated": false
      });
    }
  });
  html.find(".wbuff-remove").on("click", async ev => {
    ev.preventDefault();
    const key = ev.currentTarget.dataset.key;
    if (!key) return;
    const props = (item.system.effects?.weaponBuff?.addProps || []).filter(p => p.key !== key);
    await item.update({
      "system.effects.weaponBuff.addProps": props,
      "system.effects.autoGenerated": false
    });
  });
  bindChange(html, ".psy-wbuff-prop-input", async ev => {
    const key = ev.currentTarget.dataset.key;
    const slot = Number(ev.currentTarget.dataset.slot) || 1;
    const props = foundry.utils.deepClone(item.system.effects?.weaponBuff?.addProps || []);
    const p = props.find(x => x.key === key);
    if (!p) return;
    applyPropRatingValue(p, WEAPON_PROPERTIES[key], slot, ev.currentTarget.value);
    await item.update({
      "system.effects.weaponBuff.addProps": props,
      "system.effects.autoGenerated": false
    });
  });
}
