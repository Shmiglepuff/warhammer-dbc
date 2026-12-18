// module/sheets/item/listeners-combat.mjs
// Слушатели боевых предметов: оружие, профили, демоническое оружие, броня, моды, боеприпасы, щиты и психосилы.

import { bindArmorHistoryListeners }    from "./armor-history.mjs";
import { WEAPON_PROPERTIES }           from "../../constants/weapon-properties.mjs";
import { applyChatMode, chatMode }     from "../../helpers/utils.mjs";
import { esc }                         from "../../helpers/html.mjs";

/** Привязка режима поля друкхарийской брони (вызывается после проверки isEditable). */
export function bindCombatFieldMode(sheet, html) {
  // Режим поля друкхарийской брони — ровно один активный.
  (html[0] ?? html).querySelectorAll("[data-field-mode]").forEach(n =>
    n.addEventListener("click", ev => {
      const key = ev.currentTarget.dataset.fieldMode || "";
      sheet.item.update({ "system.fieldMode": key });
    }));
}

/** Привязка редактируемых боевых слушателей листа предмета. */
export function bindCombatListeners(sheet, html, addons = {}) {
  const item = sheet.item;
  if (item.type === "psychicPower") {
    if (addons.bindPsyConstructorListeners) {
      addons.bindPsyConstructorListeners(sheet, html);
    } else {
      import("./psy-constructor.mjs").then(m => m.bindPsyConstructorListeners(sheet, html)).catch(() => {});
    }
    return;
  }
  if (item.type === "techPower") {
    if (addons.bindTechConstructorListeners) {
      addons.bindTechConstructorListeners(sheet, html);
    } else {
      import("./tech-constructor.mjs").then(m => m.bindTechConstructorListeners(sheet, html)).catch(() => {});
    }
    return;
  }

  // ── Баланс ─────────────────────────────────────────────────────────────────
  html.find(".balance-select").on("change", ev => {
    ev.stopPropagation();
    item.update({ "system.balance": parseInt(ev.currentTarget.value) });
  });

  // ── Тип брони и хоумрулы силовой брони ─────────────────────────────────────
  html.find(".armor-type-select").on("change", ev => {
    ev.stopPropagation();
    item.update({ "system.armorType": ev.currentTarget.value });
  });
  bindArmorHistoryListeners(sheet, html);

  // ── Особые свойства оружия ─────────────────────────────────────────────────
  if (item.type === "weapon") {
    html.find(".wprop-add-select").on("change", async ev => {
      ev.stopPropagation();
      const key = ev.currentTarget.value;
      if (!key) return;
      const props = foundry.utils.deepClone(item.system.weaponProps || []);
      if (!props.some(p => p.key === key)) {
        props.push({ key, rating: 0, rating2: 0 });
        await item.update({ "system.weaponProps": props });
      }
    });
    html.find(".wprop-remove").on("click", async ev => {
      const key   = ev.currentTarget.dataset.key;
      if (!key) return;
      const props = (item.system.weaponProps || []).filter(p => p.key !== key);
      await item.update({ "system.weaponProps": props });
    });
  }

  // ── Освободить демона: снять осквернение (стать Руническим Оружием) ────────
  html.find(".wms-release").on("click", async () => {
    const dw = item.system.daemonWeapon || {};
    const hasSnap = Boolean(
      dw.hasSnapshot
      || (Array.isArray(dw.preProps) && dw.preProps.length > 0)
      || String(dw.preDamage || "").trim() !== ""
    );
    const doRelease = async () => {
      // d10: 1-6 оружие уничтожено, 7-10 → Руническое Оружие. В обоих случаях
      // демоническое усиление снимается — восстанавливаем ИСХОДНЫЕ свойства
      // оружия (снимок при осквернении), НЕ трогая родные (немагические) свойства.
      const roll = await new Roll("1d10").evaluate();
      const r = roll.total;
      const runic = r >= 7;
      // База: снимок исходных свойств (если есть), иначе — текущие как есть
      // (fallback для старых осквернённых предметов — чтобы не потерять родные).
      let props = foundry.utils.deepClone(hasSnap ? (dw.preProps || []) : (item.system.weaponProps || []));
      if (runic) {
        // Руническое: исходные свойства + Tainted и Reinforced, теряет Primitive.
        props = props.filter(p => p.key !== "primitive");
        if (!props.some(p => p.key === "reinforced")) props.push({ key: "reinforced" });
        if (!props.some(p => p.key === "tainted"))    props.push({ key: "tainted" });
      }
      const update = {
        "system.weaponProps": props,
        "system.daemonWeapon.bound": false,
        "system.daemonWeapon.subdued": false,
        "system.daemonWeapon.runic": runic,
        "system.daemonWeapon.properties": [],
        "system.daemonWeapon.hasSnapshot": false
      };
      // Возврат урона/пробивания (снимаем +W.b демона), если есть реальный снимок.
      if (hasSnap) {
        if (String(dw.preDamage || "").trim()) update["system.damage"] = dw.preDamage;
        if (dw.prePen !== undefined && dw.prePen !== null) update["system.penetration"] = dw.prePen;
        update["system.daemonWeapon.preProps"] = [];
        update["system.daemonWeapon.preDamage"] = "";
        update["system.daemonWeapon.prePen"] = 0;
      }
      await item.update(update);
      await ChatMessage.create(applyChatMode({
        speaker: ChatMessage.getSpeaker({ actor: item.parent ?? undefined }),
        content: `<div class="wh-poss-card" style="--gc:#b477ff"><div class="wh-poss-card-h">Освобождение демона (${esc(item.name)}) — d10: ${r}</div><div class="wh-poss-card-r">${runic ? "<b>7-10:</b> оружие стало <b>Руническим</b> (родные свойства + Reinforced + Tainted, эхо силы)." : "<b>1-6:</b> оружие <b>уничтожено</b>, оставив искорёженные куски (демоническое усиление снято)."}</div></div>`,
        rolls: [roll],
        sound: CONFIG.sounds.dice
      }, chatMode()));
    };
    const ok = await foundry.applications.api.DialogV2.confirm({
      window: { title: "Освободить демона" },
      classes: ["warhammer-dbc", "wh-holo"],
      content: "<p>Демон вырывается из оружия. Бросок d10 определит судьбу оружия (1-6 уничтожено, 7-10 → Руническое). Демоническое усиление снимается, родные свойства оружия сохраняются.</p>",
      yes: { label: "Освободить" },
      no: { label: "Отмена" },
      rejectClose: false
    });
    if (ok) await doRelease();
  });

  if (item.type === "weapon") {
    html.find(".wprop-rating").on("change", async ev => {
      ev.stopPropagation();
      const key   = ev.currentTarget.dataset.key;
      const field = ev.currentTarget.dataset.field;
      if (!key || !field) return;
      const val   = parseInt(ev.currentTarget.value) || 0;
      const props = foundry.utils.deepClone(item.system.weaponProps || []);
      const p     = props.find(x => x.key === key);
      if (p) { p[field] = val; await item.update({ "system.weaponProps": props }); }
    });
    // Рейтинг-бросок (например, Дуга/Arc: 2-е значение — формула кубика, напр. «2d10»).
    html.find(".wprop-rating-dice").on("change", async ev => {
      ev.stopPropagation();
      const key   = ev.currentTarget.dataset.key;
      const field = ev.currentTarget.dataset.field;
      if (!key || !field) return;
      const val   = ev.currentTarget.value.trim();
      const props = foundry.utils.deepClone(item.system.weaponProps || []);
      const p     = props.find(x => x.key === key);
      if (p) { p[field] = val; await item.update({ "system.weaponProps": props }); }
    });
  }

  // ── Оружие: доп. профили ББ (Крюк/Посох, стр. 207-221) ────────────────────
  const profIdxOf = el => Number(el.closest(".wprofile-card")?.dataset.idx);
  html.find(".wprofile-add").on("click", async () => {
    const arr = foundry.utils.deepClone(item.system.profiles || []);
    arr.push({ label: "", damage: "", damageType: "rending", penetration: 0, range: "", weaponProps: [] });
    await item.update({ "system.profiles": arr });
  });
  html.find(".wprofile-del").on("click", async ev => {
    const i   = profIdxOf(ev.currentTarget);
    const arr = (item.system.profiles || []).filter((_, idx) => idx !== i);
    await item.update({ "system.profiles": arr });
  });
  html.find(".wprofile-field").on("change", async ev => {
    ev.stopPropagation();
    const i     = profIdxOf(ev.currentTarget);
    const field = ev.currentTarget.dataset.field;
    const arr   = foundry.utils.deepClone(item.system.profiles || []);
    if (!arr[i]) return;
    arr[i][field] = field === "penetration" ? (parseInt(ev.currentTarget.value) || 0) : ev.currentTarget.value;
    await item.update({ "system.profiles": arr });
  });
  // Свойства конкретного профиля (свой блок Devastating/Primitive и т.п.)
  html.find(".wprofile-prop-add").on("change", async ev => {
    ev.stopPropagation();
    const key = ev.currentTarget.value;
    if (!key) return;
    const i   = profIdxOf(ev.currentTarget);
    const arr = foundry.utils.deepClone(item.system.profiles || []);
    if (!arr[i]) return;
    arr[i].weaponProps = Array.isArray(arr[i].weaponProps) ? arr[i].weaponProps : [];
    if (!arr[i].weaponProps.some(p => p.key === key))
      arr[i].weaponProps.push({ key, rating: 0, rating2: 0 });
    await item.update({ "system.profiles": arr });
  });
  html.find(".wprofile-prop-remove").on("click", async ev => {
    const i   = profIdxOf(ev.currentTarget);
    const key = ev.currentTarget.dataset.key;
    const arr = foundry.utils.deepClone(item.system.profiles || []);
    if (!arr[i]) return;
    arr[i].weaponProps = (arr[i].weaponProps || []).filter(p => p.key !== key);
    await item.update({ "system.profiles": arr });
  });
  html.find(".wprofile-prop-rating").on("change", async ev => {
    ev.stopPropagation();
    const i     = profIdxOf(ev.currentTarget);
    const key   = ev.currentTarget.dataset.key;
    const field = ev.currentTarget.dataset.field;
    const raw   = ev.currentTarget.value;
    const val   = ev.currentTarget.type === "number" ? (parseInt(raw) || 0) : raw;
    const arr   = foundry.utils.deepClone(item.system.profiles || []);
    if (!arr[i]) return;
    const p = (arr[i].weaponProps || []).find(x => x.key === key);
    if (!p) return;
    p[field] = val;
    await item.update({ "system.profiles": arr });
  });

  const root = html?.[0] ?? html;

  // ── Модификация оружия: даруемые/убираемые свойства, дельты и условия ──────
  html.find(".modprop-add").on("change", async ev => {
    ev.stopPropagation();
    const key = ev.currentTarget.value;
    if (!key) return;
    const def = WEAPON_PROPERTIES[key];
    const arr = foundry.utils.deepClone(item.system.effects?.addProps || []);
    if (!arr.some(p => (typeof p === "string" ? p : p?.key) === key)) {
      arr.push({
        key,
        rating:  def?.ratingDice  ? "" : 0,
        rating2: def?.rating2Dice ? "" : 0
      });
      await item.update({ "system.effects.addProps": arr });
    }
  });
  html.find(".modprop-remove").on("click", async ev => {
    const key = ev.currentTarget.dataset.key;
    const arr = (item.system.effects?.addProps || []).filter(p => (typeof p === "string" ? p : p?.key) !== key);
    await item.update({ "system.effects.addProps": arr });
  });
  html.find(".modprop-rating").on("change", async ev => {
    if (item.type !== "weaponMod") return;
    ev.stopPropagation();
    const key   = ev.currentTarget.dataset.key;
    const field = ev.currentTarget.dataset.field;
    if (!key || !field) return;
    const raw   = ev.currentTarget.value;
    const def   = WEAPON_PROPERTIES[key];
    const isDice = (field === "rating" && def?.ratingDice) || (field === "rating2" && def?.rating2Dice);
    const val   = (ev.currentTarget.type === "number" && !isDice) ? (parseInt(raw) || 0) : raw.trim();
    const arr   = foundry.utils.deepClone(item.system.effects?.addProps || []);
    const p     = arr.find(x => x?.key === key);
    if (p) { p[field] = val; await item.update({ "system.effects.addProps": arr }); }
  });
  root?.querySelectorAll(".modprop-rating-dice").forEach(el => {
    el.addEventListener("change", async ev => {
      ev.stopPropagation();
      const key   = ev.currentTarget.dataset.key;
      const field = ev.currentTarget.dataset.field;
      const val   = ev.currentTarget.value.trim();
      const arr   = foundry.utils.deepClone(item.system.effects?.addProps || []);
      const p     = arr.find(x => x?.key === key);
      if (p) { p[field] = val; await item.update({ "system.effects.addProps": arr }); }
    });
  });
  html.find(".modrem-add").on("change", async ev => {
    ev.stopPropagation();
    const key = ev.currentTarget.value;
    if (!key) return;
    const arr = foundry.utils.deepClone(item.system.effects?.removeProps || []);
    if (!arr.includes(key)) { arr.push(key); await item.update({ "system.effects.removeProps": arr }); }
  });
  html.find(".modrem-remove").on("click", async ev => {
    const key = ev.currentTarget.dataset.key;
    const arr = (item.system.effects?.removeProps || []).filter(k => k !== key);
    await item.update({ "system.effects.removeProps": arr });
  });

  // Модификация оружия: дельты рейтингов свойств (propDeltas) и условные модификаторы (condMods)
  root?.querySelectorAll(".modpdelta-add").forEach(el => {
    el.addEventListener("change", async ev => {
      ev.stopPropagation();
      const key = ev.currentTarget.value;
      if (!key) return;
      const arr = foundry.utils.deepClone(item.system.effects?.propDeltas || []);
      if (!arr.some(p => p?.key === key)) {
        arr.push({ key, delta: 1 });
        await item.update({ "system.effects.propDeltas": arr });
      }
    });
  });
  root?.querySelectorAll(".modpdelta-val").forEach(el => {
    el.addEventListener("change", async ev => {
      ev.stopPropagation();
      const key = ev.currentTarget.dataset.key;
      const val = parseInt(ev.currentTarget.value) || 0;
      const arr = foundry.utils.deepClone(item.system.effects?.propDeltas || []);
      const p   = arr.find(x => x?.key === key);
      if (p) { p.delta = val; await item.update({ "system.effects.propDeltas": arr }); }
    });
  });
  root?.querySelectorAll(".modpdelta-remove").forEach(el => {
    el.addEventListener("click", async ev => {
      const key = ev.currentTarget.dataset.key;
      const arr = (item.system.effects?.propDeltas || []).filter(p => p?.key !== key);
      await item.update({ "system.effects.propDeltas": arr });
    });
  });
  root?.querySelectorAll(".modcond-add").forEach(el => {
    el.addEventListener("click", async ev => {
      ev.preventDefault();
      const arr = foundry.utils.deepClone(item.system.effects?.condMods || []);
      arr.push({ label: "", atk: 0, dmg: 0, pen: 0, dmgDice: 0, note: "" });
      await item.update({ "system.effects.condMods": arr });
    });
  });
  root?.querySelectorAll(".modcond-remove").forEach(el => {
    el.addEventListener("click", async ev => {
      ev.preventDefault();
      const idx = Number(ev.currentTarget.dataset.index);
      const arr = (item.system.effects?.condMods || []).filter((_, i) => i !== idx);
      await item.update({ "system.effects.condMods": arr });
    });
  });
  root?.querySelectorAll(".modcond-field").forEach(el => {
    el.addEventListener("change", async ev => {
      ev.stopPropagation();
      const idx   = Number(ev.currentTarget.dataset.index);
      const field = ev.currentTarget.dataset.field;
      const arr   = foundry.utils.deepClone(item.system.effects?.condMods || []);
      if (!arr[idx]) return;
      const numFields = new Set(["atk", "dmg", "pen", "dmgDice"]);
      arr[idx][field] = numFields.has(field) ? (parseInt(ev.currentTarget.value) || 0) : ev.currentTarget.value;
      await item.update({ "system.effects.condMods": arr });
    });
  });

  // ── Боеприпасы: даруемые/убираемые свойства и условные модификаторы ────────
  const cloneAmmoProps = () => (item.system.properties || []).map(p =>
    typeof p === "string"
      ? { key: p, rating: 0, rating2: 0 }
      : foundry.utils.deepClone(p)
  );
  root?.querySelectorAll(".ammoprop-add").forEach(el => {
    el.addEventListener("change", async ev => {
      ev.stopPropagation();
      const key = ev.currentTarget.value;
      if (!key) return;
      const def = WEAPON_PROPERTIES[key];
      const arr = cloneAmmoProps();
      if (!arr.some(p => p.key === key)) {
        arr.push({
          key,
          rating:  def?.ratingDice  ? "" : 0,
          rating2: def?.rating2Dice ? "" : 0
        });
        await item.update({ "system.properties": arr });
      }
    });
  });
  root?.querySelectorAll(".ammoprop-remove").forEach(el => {
    el.addEventListener("click", async ev => {
      const key = ev.currentTarget.dataset.key;
      const arr = cloneAmmoProps().filter(p => p.key !== key);
      await item.update({ "system.properties": arr });
    });
  });
  root?.querySelectorAll(".ammoprop-rating").forEach(el => {
    el.addEventListener("change", async ev => {
      ev.stopPropagation();
      const key   = ev.currentTarget.dataset.key;
      const field = ev.currentTarget.dataset.field;
      const raw   = ev.currentTarget.value;
      const def   = WEAPON_PROPERTIES[key];
      const isDice = (field === "rating" && def?.ratingDice) || (field === "rating2" && def?.rating2Dice);
      const val   = (ev.currentTarget.type === "number" && !isDice) ? (parseInt(raw) || 0) : raw.trim();
      const arr   = cloneAmmoProps();
      const p     = arr.find(x => x.key === key);
      if (p) { p[field] = val; await item.update({ "system.properties": arr }); }
    });
  });
  root?.querySelectorAll(".ammoprop-rating-dice").forEach(el => {
    el.addEventListener("change", async ev => {
      ev.stopPropagation();
      const key   = ev.currentTarget.dataset.key;
      const field = ev.currentTarget.dataset.field;
      const val   = ev.currentTarget.value.trim();
      const arr   = cloneAmmoProps();
      const p     = arr.find(x => x.key === key);
      if (p) { p[field] = val; await item.update({ "system.properties": arr }); }
    });
  });
  root?.querySelectorAll(".ammorem-add").forEach(el => {
    el.addEventListener("change", async ev => {
      ev.stopPropagation();
      const key = ev.currentTarget.value;
      if (!key) return;
      const arr = foundry.utils.deepClone(item.system.removeProps || []);
      if (!arr.includes(key)) { arr.push(key); await item.update({ "system.removeProps": arr }); }
    });
  });
  root?.querySelectorAll(".ammorem-remove").forEach(el => {
    el.addEventListener("click", async ev => {
      const key = ev.currentTarget.dataset.key;
      const arr = (item.system.removeProps || []).filter(k => k !== key);
      await item.update({ "system.removeProps": arr });
    });
  });
  root?.querySelectorAll(".ammocond-add").forEach(el => {
    el.addEventListener("click", async ev => {
      ev.preventDefault();
      const arr = foundry.utils.deepClone(item.system.condMods || []);
      arr.push({ label: "", atk: 0, dmg: 0, pen: 0, dmgDice: 0, wp: [], note: "" });
      await item.update({ "system.condMods": arr });
    });
  });
  root?.querySelectorAll(".ammocond-remove").forEach(el => {
    el.addEventListener("click", async ev => {
      ev.preventDefault();
      const idx = Number(ev.currentTarget.dataset.index);
      const arr = (item.system.condMods || []).filter((_, i) => i !== idx);
      await item.update({ "system.condMods": arr });
    });
  });
  root?.querySelectorAll(".ammocond-field").forEach(el => {
    el.addEventListener("change", async ev => {
      ev.stopPropagation();
      const idx   = Number(ev.currentTarget.dataset.index);
      const field = ev.currentTarget.dataset.field;
      const arr   = foundry.utils.deepClone(item.system.condMods || []);
      if (!arr[idx]) return;
      const numFields = new Set(["atk", "dmg", "pen", "dmgDice"]);
      arr[idx][field] = numFields.has(field) ? (parseInt(ev.currentTarget.value) || 0) : ev.currentTarget.value;
      await item.update({ "system.condMods": arr });
    });
  });

  // ── Модификация брони: даруемые свойства, рейтинги и бонусы навыков ────────
  html.find(".armormod-prop-cb").on("change", ev => {
    ev.stopPropagation();
    const props = [];
    html.find(".armormod-prop-cb:checked").each((_, cb) => props.push(cb.dataset.prop));
    const upd = { "system.effects.addProps": props };
    const curRatings = item.system.effects?.propRatings || {};
    for (const k of Object.keys(curRatings)) {
      if (!props.includes(k)) upd[`system.effects.propRatings.-=${k}`] = null;
    }
    item.update(upd);
  });
  root?.querySelectorAll(".armormod-prop-rating").forEach(el => {
    el.addEventListener("change", async ev => {
      ev.stopPropagation();
      const prop = ev.currentTarget.dataset.prop;
      if (!prop) return;
      const raw = ev.currentTarget.value.trim();
      if (raw === "") {
        await item.update({ [`system.effects.propRatings.-=${prop}`]: null });
      } else {
        await item.update({ [`system.effects.propRatings.${prop}`]: parseInt(raw) || 0 });
      }
    });
  });
  root?.querySelectorAll(".amod-sbonus-add").forEach(el => {
    el.addEventListener("click", async ev => {
      ev.preventDefault();
      const arr = foundry.utils.deepClone(item.system.effects?.skillBonuses || []);
      arr.push({ skill: "", value: 0, cond: "" });
      await item.update({ "system.effects.skillBonuses": arr });
    });
  });
  root?.querySelectorAll(".amod-sbonus-remove").forEach(el => {
    el.addEventListener("click", async ev => {
      ev.preventDefault();
      const idx = Number(ev.currentTarget.dataset.index);
      const arr = (item.system.effects?.skillBonuses || []).filter((_, i) => i !== idx);
      await item.update({ "system.effects.skillBonuses": arr });
    });
  });
  root?.querySelectorAll(".amod-sbonus-field").forEach(el => {
    el.addEventListener("change", async ev => {
      ev.stopPropagation();
      const idx   = Number(ev.currentTarget.dataset.index);
      const field = ev.currentTarget.dataset.field;
      const arr   = foundry.utils.deepClone(item.system.effects?.skillBonuses || []);
      if (!arr[idx]) return;
      arr[idx][field] = field === "value" ? (parseInt(ev.currentTarget.value) || 0) : ev.currentTarget.value;
      await item.update({ "system.effects.skillBonuses": arr });
    });
  });

  // ── Оснащение техники: даруемые черты (grantTraits) ────────────────────────
  root?.querySelectorAll(".vg-grant-traits").forEach(el => {
    el.addEventListener("change", async ev => {
      ev.stopPropagation();
      const traits = [...new Set(
        String(ev.currentTarget.value || "")
          .split(",")
          .map(s => s.trim())
          .filter(Boolean)
      )];
      await item.update({ "system.effects.grantTraits": traits });
    });
  });
  root?.querySelectorAll(".vg-trait-remove").forEach(el => {
    el.addEventListener("click", async ev => {
      ev.preventDefault();
      const target = ev.currentTarget.dataset.trait;
      const arr = (item.system.effects?.grantTraits || []).filter(t => t !== target);
      await item.update({ "system.effects.grantTraits": arr });
    });
  });

  // ── Особенности брони (как у оружия: добавление чипами) ────────────────────
  html.find(".aprop-add-select").on("change", async ev => {
    ev.stopPropagation();
    const key = ev.currentTarget.value;
    if (!key) return;
    const props = [...(item.system.properties || [])];
    if (!props.includes(key)) {
      props.push(key);
      await item.update({ "system.properties": props });
    }
  });
  html.find(".aprop-remove").on("click", async ev => {
    const key   = ev.currentTarget.dataset.key;
    const props = (item.system.properties || []).filter(p => p !== key);
    await item.update({ "system.properties": props });
  });

  // ── Типы боеприпасов ───────────────────────────────────────────────────────
  html.find(".ammo-type-cb").on("change", ev => {
    ev.stopPropagation();
    const types = [];
    html.find(".ammo-type-cb:checked").each((_, cb) => types.push(cb.dataset.type));
    item.update({ "system.weaponTypes": types });
  });

  // ── Силовой щит ────────────────────────────────────────────────────────────
  html.find(".shield-nature-select").on("change", ev => {
    ev.stopPropagation();
    item.update({ "system.shieldNature": ev.currentTarget.value });
  });
  html.find(".shield-type-select").on("change", ev => {
    ev.stopPropagation();
    item.update({ "system.shieldType": ev.currentTarget.value });
  });
  html.find(".shield-special-rating-cb").on("change", ev => {
    ev.stopPropagation();
    item.update({ "system.isSpecialRating": ev.currentTarget.checked });
  });
}
