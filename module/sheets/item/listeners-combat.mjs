// module/sheets/item/listeners-combat.mjs
// Слушатели боевых предметов: оружие, профили, демоническое оружие, броня, моды, боеприпасы, щиты и психосилы.

import { bindArmorHistoryListeners }   from "./armor-history.mjs";
import { bindPsyConstructorListeners } from "./psy-constructor.mjs";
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
export function bindCombatListeners(sheet, html) {
  const item = sheet.item;
  if (item.type === "psychicPower") {
    bindPsyConstructorListeners(sheet, html);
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

  // ── Освободить демона: снять осквернение (стать Руническим Оружием) ────────
  html.find(".wms-release").on("click", async () => {
    const dw = item.system.daemonWeapon || {};
    const hasSnap = Array.isArray(dw.preProps);
    const doRelease = async () => {
      // d10: 1-6 оружие уничтожено, 7-10 → Руническое Оружие. В обоих случаях
      // демоническое усиление снимается — восстанавливаем ИСХОДНЫЕ свойства
      // оружия (снимок при осквернении), НЕ трогая родные (немагические) свойства.
      const roll = await new Roll("1d10").evaluate();
      const r = roll.total;
      const runic = r >= 7;
      // База: снимок исходных свойств (если есть), иначе — текущие как есть
      // (fallback для старых осквернённых предметов — чтобы не потерять родные).
      let props = foundry.utils.deepClone(hasSnap ? dw.preProps : (item.system.weaponProps || []));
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
        "system.daemonWeapon.properties": []
      };
      // Возврат урона/пробивания (снимаем +W.b демона), если есть снимок.
      if (hasSnap) {
        update["system.damage"] = dw.preDamage ?? item.system.damage;
        update["system.penetration"] = dw.prePen ?? item.system.penetration;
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

  html.find(".wprop-rating").on("change", async ev => {
    ev.stopPropagation();
    const key   = ev.currentTarget.dataset.key;
    const field = ev.currentTarget.dataset.field;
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
    const val   = ev.currentTarget.value.trim();
    const props = foundry.utils.deepClone(item.system.weaponProps || []);
    const p     = props.find(x => x.key === key);
    if (p) { p[field] = val; await item.update({ "system.weaponProps": props }); }
  });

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

  // ── Модификация оружия: даруемые/убираемые свойства ────────────────────────
  html.find(".modprop-add").on("change", async ev => {
    ev.stopPropagation();
    const key = ev.currentTarget.value;
    if (!key) return;
    const arr = foundry.utils.deepClone(item.system.effects?.addProps || []);
    if (!arr.some(p => p.key === key)) {
      arr.push({ key, rating: 0, rating2: 0 });
      await item.update({ "system.effects.addProps": arr });
    }
  });
  html.find(".modprop-remove").on("click", async ev => {
    const key = ev.currentTarget.dataset.key;
    const arr = (item.system.effects?.addProps || []).filter(p => p.key !== key);
    await item.update({ "system.effects.addProps": arr });
  });
  html.find(".modprop-rating").on("change", async ev => {
    ev.stopPropagation();
    const key   = ev.currentTarget.dataset.key;
    const field = ev.currentTarget.dataset.field;
    const val   = parseInt(ev.currentTarget.value) || 0;
    const arr   = foundry.utils.deepClone(item.system.effects?.addProps || []);
    const p     = arr.find(x => x.key === key);
    if (p) { p[field] = val; await item.update({ "system.effects.addProps": arr }); }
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

  // ── Модификация брони: даруемые свойства (чекбоксы) ────────────────────────
  html.find(".armormod-prop-cb").on("change", ev => {
    ev.stopPropagation();
    const props = [];
    html.find(".armormod-prop-cb:checked").each((_, cb) => props.push(cb.dataset.prop));
    item.update({ "system.effects.addProps": props });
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
