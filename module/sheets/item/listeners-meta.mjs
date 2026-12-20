// module/sheets/item/listeners-meta.mjs
// Слушатели мета-данных и кораблей: качество/свойства узла, сборка торпед, доступность, бонусы характеристик, доп. типы сил, склонности, яды/зависимости.

import { qualityOptionsFor }                       from "../../constants/ship-quality.mjs";
import { resolveQualityChoiceSpec, toggleQualityChoiceKey,
         buildQualityChoiceUpdateData }              from "../../constants/quality.mjs";
import { TORPEDO_WARHEADS, TORPEDO_NAV_SYSTEMS }   from "../../constants/ship-combat.mjs";
import { ITEM_SKIN_SCOPE, ITEM_SKIN_FLAG, ITEM_SKIN_AUTO,
         ITEM_SKIN_SYSTEM, ITEM_SKINS_MAP, resolveItemSkin } from "../../constants/item-skins.mjs";

/** Проставляет атрибут data-item-skin на корневое окно предмета (.application) для всех пользователей. */
export function applyItemSkinToWindow(sheet) {
  const rawEl = sheet?.element;
  const winEl = (rawEl && (rawEl.nodeType === 1 || (typeof globalThis.HTMLElement === "function" && rawEl instanceof globalThis.HTMLElement)))
    ? rawEl
    : rawEl?.[0];
  if (!winEl?.dataset) return;
  const skin = resolveItemSkin(sheet.item);
  if (skin.key) winEl.dataset.itemSkin = skin.key;
  else delete winEl.dataset.itemSkin;
}

/** Переключатель скина предмета в шапке листа — доступен только ГМу. */
export function bindItemSkinListeners(sheet, html) {
  if (!globalThis.game?.user?.isGM) return;
  const item = sheet.item;
  html.find(".ix-skin-select").on("change", async ev => {
    ev.preventDefault();
    ev.stopPropagation();
    const val = String(ev.currentTarget.value || ITEM_SKIN_AUTO).trim();
    if (val === ITEM_SKIN_AUTO) {
      await item.unsetFlag(ITEM_SKIN_SCOPE, ITEM_SKIN_FLAG);
    } else if (val === ITEM_SKIN_SYSTEM || ITEM_SKINS_MAP[val]) {
      await item.setFlag(ITEM_SKIN_SCOPE, ITEM_SKIN_FLAG, val);
    }
  });
  html.find(".ix-skin-reset").on("click", async ev => {
    ev.preventDefault();
    ev.stopPropagation();
    await item.unsetFlag(ITEM_SKIN_SCOPE, ITEM_SKIN_FLAG);
  });
}

/**
 * Собрать N торпед, списав боеголовку (и систему наведения, если не Стандартная)
 * из грузов корабля-носителя.
 */
export async function assembleTorpedo(item, n) {
  const parent = item.parent;
  if (!parent || parent.type !== "ship")
    return ui.notifications.warn("Сборка возможна только когда торпеда на корабле.");
  n = Math.max(1, Number(n) || 1);
  const sysT     = item.system;
  const whLabel  = (TORPEDO_WARHEADS.find(t => t.id === sysT.warhead) || {}).label || "";
  const navLabel = (TORPEDO_NAV_SYSTEMS.find(nv => nv.id === sysT.navSystem) || {}).label || "";
  const navNeeded = sysT.navSystem !== "standard";
  const whCargo  = parent.items.find(i => i.type === "cargo" && i.name === `Боеголовка: ${whLabel}`);
  const navCargo = navNeeded ? parent.items.find(i => i.type === "cargo" && i.name === `Система наведения: ${navLabel}`) : null;
  const whQty    = whCargo  ? (Number(whCargo.system.quantity)  || 0) : 0;
  const navQty   = navCargo ? (Number(navCargo.system.quantity) || 0) : 0;
  if (!whCargo || whQty < n)
    return ui.notifications.warn(`Недостаточно боеголовок «${whLabel}» в грузах (есть ${whQty}, нужно ${n}).`);
  if (navNeeded && (!navCargo || navQty < n))
    return ui.notifications.warn(`Недостаточно систем наведения «${navLabel}» в грузах (есть ${navQty}, нужно ${n}).`);
  // Списываем пачкой; при нуле — удаляем груз с листа.
  const toDelete = [];
  const toUpdate = [{ _id: item.id, "system.quantity": (Number(sysT.quantity) || 0) + n }];
  if (whQty - n <= 0) toDelete.push(whCargo.id);
  else toUpdate.push({ _id: whCargo.id, "system.quantity": whQty - n });
  if (navNeeded) {
    if (navQty - n <= 0) toDelete.push(navCargo.id);
    else toUpdate.push({ _id: navCargo.id, "system.quantity": navQty - n });
  }
  const ops = [];
  if (toDelete.length) ops.push(parent.deleteEmbeddedDocuments("Item", toDelete));
  if (toUpdate.length) ops.push(parent.updateEmbeddedDocuments("Item", toUpdate));
  await Promise.all(ops);
  ui.notifications.info(`Собрано торпед: ${n}. Списано из грузов: ${whLabel} ×${n}${navNeeded ? `, ${navLabel} ×${n}` : ""}.`);
}

/** Галочки модификаторов качества корабельного узла (привязываются после проверки isEditable). */
export function bindShipQualityListeners(sheet, html) {
  const item = sheet.item;
  // Качество узла: галочки модификаторов. Лишние сверх лимита сбрасываем —
  // иначе тихо применились бы только первые, а вид говорил бы обратное.
  html.find(".comp-quality-pick").change(async ev => {
    ev.stopPropagation();
    const def  = qualityOptionsFor(item.system);
    const lim  = def.pick || 0;
    const keys = Array.from(html.find(".comp-quality-pick"))
      .filter(el => el.checked).map(el => el.dataset.key);
    if (keys.length > lim) {
      const key = ev.currentTarget.dataset.key;
      // Новый выбор вытесняет самый ранний из отмеченных.
      const rest = lim > 1 ? keys.filter(k => k !== key).slice(-(lim - 1)) : [];
      await item.update({ "system.qualityPicks": [...rest, key] });
    } else {
      await item.update({ "system.qualityPicks": keys });
    }
  });
}

/** Привязка редактируемых мета- и корабельных слушателей листа предмета. */
export function bindMetaListeners(sheet, html) {
  const item = sheet.item;

  // ── Единый селектор выбора варианта качества («ИЛИ / на выбор») ────────────
  html.find("[data-qpick-key]").on("click", async ev => {
    ev.preventDefault();
    ev.stopPropagation();
    const key = ev.currentTarget.dataset.qpickKey;
    const spec = resolveQualityChoiceSpec(item);
    if (!spec) return;
    const next = toggleQualityChoiceKey(spec, spec.selected, key);
    const upd = buildQualityChoiceUpdateData(spec, next);
    if (Object.keys(upd).length) await item.update(upd);
  });

  // ── Сборка торпеды из грузов корабля ───────────────────────────────────────
  html.find(".torpedo-assemble-n").on("change", ev => ev.stopPropagation());
  html.find(".torpedo-assemble-btn").on("click", async () => {
    const n = parseInt(html.find(".torpedo-assemble-n").val()) || 1;
    await assembleTorpedo(item, n);
  });

  // ── Доступность (только для НЕ-drug, у drug работает через name= биндинг) ──
  // Для drug селект имеет name="system.availability" и Foundry сам сохраняет.
  // Для других предметов — ручной handler через класс .availability-select
  if (item.type !== "drug") {
    html.find(".availability-select").on("change", ev => {
      ev.stopPropagation();
      item.update({ "system.availability": parseInt(ev.currentTarget.value) });
    });
  } else {
    // Для drug: принудительно конвертируем строку в число при сохранении
    html.find("[name='system.availability']").on("change", ev => {
      ev.preventDefault();
      ev.stopPropagation();
      item.update({ "system.availability": parseInt(ev.currentTarget.value) || 0 });
    });
  }

  // ── Свойства узла корабля ──────────────────────────────────────────────────
  html.find(".shipprop-add-select").on("change", async ev => {
    ev.stopPropagation();
    const key = ev.currentTarget.value;
    if (!key) return;
    const props = foundry.utils.deepClone(item.system.shipProps || []);
    if (!props.some(p => p.key === key)) {
      props.push({ key, rating: 0, rating2: 0 });
      await item.update({ "system.shipProps": props });
    }
  });
  html.find(".shipprop-remove").on("click", async ev => {
    const key   = ev.currentTarget.dataset.key;
    const props = (item.system.shipProps || []).filter(p => p.key !== key);
    await item.update({ "system.shipProps": props });
  });
  html.find(".shipprop-rating").on("change", async ev => {
    ev.stopPropagation();
    const key   = ev.currentTarget.dataset.key;
    const field = ev.currentTarget.dataset.field;
    const val   = parseInt(ev.currentTarget.value) || 0;
    const props = foundry.utils.deepClone(item.system.shipProps || []);
    const p     = props.find(x => x.key === key);
    if (p) { p[field] = val; await item.update({ "system.shipProps": props }); }
  });

  // ── Бонусы характеристик и доп. типы (НЕ для psychicPower и techPower — ими управляют их конструкторы) ──
  if (item.type !== "psychicPower" && item.type !== "techPower") {
    html.find(".cbonus-add").on("change", async ev => {
      ev.stopPropagation();
      const stat = ev.currentTarget.value;
      if (!stat) return;
      const arr = foundry.utils.deepClone(item.system.effects?.charBonuses || []);
      if (!arr.some(c => c.stat === stat)) {
        arr.push({ stat, value: 0 });
        await item.update({ "system.effects.charBonuses": arr });
      }
    });
    html.find(".cbonus-remove").on("click", async ev => {
      const stat = ev.currentTarget.dataset.stat;
      const arr  = (item.system.effects?.charBonuses || []).filter(c => c.stat !== stat);
      await item.update({ "system.effects.charBonuses": arr });
    });
    html.find(".cbonus-value").on("change", async ev => {
      ev.stopPropagation();
      const stat = ev.currentTarget.dataset.stat;
      const val  = parseInt(ev.currentTarget.value) || 0;
      const arr  = foundry.utils.deepClone(item.system.effects?.charBonuses || []);
      const c    = arr.find(x => x.stat === stat);
      if (c) { c.value = val; await item.update({ "system.effects.charBonuses": arr }); }
    });

    // ── Бонусы к ЗНАЧЕНИЮ характеристики (обычный +X, не Unnatural) ──────────
    html.find(".cvbonus-add").on("change", async ev => {
      ev.stopPropagation();
      const stat = ev.currentTarget.value;
      if (!stat) return;
      const arr = foundry.utils.deepClone(item.system.effects?.charValueBonuses || []);
      if (!arr.some(c => c.stat === stat)) {
        arr.push({ stat, value: 0 });
        await item.update({ "system.effects.charValueBonuses": arr });
      }
    });
    html.find(".cvbonus-remove").on("click", async ev => {
      const stat = ev.currentTarget.dataset.stat;
      const arr  = (item.system.effects?.charValueBonuses || []).filter(c => c.stat !== stat);
      await item.update({ "system.effects.charValueBonuses": arr });
    });
    html.find(".cvbonus-value").on("change", async ev => {
      ev.stopPropagation();
      const stat = ev.currentTarget.dataset.stat;
      const val  = parseInt(ev.currentTarget.value) || 0;
      const arr  = foundry.utils.deepClone(item.system.effects?.charValueBonuses || []);
      const c    = arr.find(x => x.stat === stat);
      if (c) { c.value = val; await item.update({ "system.effects.charValueBonuses": arr }); }
    });
  }

  // ── Талант: склонности ─────────────────────────────────────────────────────
  html.find(".apt-add").on("change", async ev => {
    ev.stopPropagation();
    const key = ev.currentTarget.value;
    if (!key) return;
    const arr = foundry.utils.deepClone(item.system.aptitudes || []);
    if (!arr.includes(key)) { arr.push(key); await item.update({ "system.aptitudes": arr }); }
  });
  html.find(".apt-remove").on("click", async ev => {
    const key = ev.currentTarget.dataset.key;
    const arr = (item.system.aptitudes || []).filter(k => k !== key);
    await item.update({ "system.aptitudes": arr });
  });

  // ── Яд: чекбоксы вектора доставки ──────────────────────────────────────────
  html.find(".poison-vector-cb").on("change", ev => {
    ev.stopPropagation();
    const vectors = [];
    html.find(".poison-vector-cb:checked").each((_, cb) => vectors.push(cb.dataset.vector));
    item.update({ "system.poisonVector": vectors });
  });

  // ── Снаряжение / Инструменты: бонусы навыков и тестов (system.bonuses) ────
  if (item.type === "gear" || item.type === "tool") {
    const root = html?.[0] ?? html;
    root?.querySelectorAll(".gear-bonus-add").forEach(el => {
      el.addEventListener("click", async ev => {
        ev.preventDefault();
        const arr = foundry.utils.deepClone(item.system.bonuses || []);
        arr.push({ skill: "", value: 0, cond: "" });
        await item.update({ "system.bonuses": arr });
      });
    });
    root?.querySelectorAll(".gear-bonus-remove").forEach(el => {
      el.addEventListener("click", async ev => {
        ev.preventDefault();
        const idx = Number(ev.currentTarget.dataset.index);
        const arr = (item.system.bonuses || []).filter((_, i) => i !== idx);
        await item.update({ "system.bonuses": arr });
      });
    });
    root?.querySelectorAll(".gear-bonus-field").forEach(el => {
      el.addEventListener("change", async ev => {
        ev.stopPropagation();
        const idx   = Number(ev.currentTarget.dataset.index);
        const field = ev.currentTarget.dataset.field;
        const arr   = foundry.utils.deepClone(item.system.bonuses || []);
        if (!arr[idx]) return;
        arr[idx][field] = field === "value" ? (parseInt(ev.currentTarget.value) || 0) : ev.currentTarget.value;
        await item.update({ "system.bonuses": arr });
      });
    });
  }

  // ── Имплант / Кибернетика: одно-кликовая миграция устаревшего charBonusStat/Value ──
  if (item.type === "implant" || item.type === "cybernetic") {
    const root = html?.[0] ?? html;
    const migrateLegacyCharBonus = async (targetField, targetLabel) => {
      const stat = String(item.system.effects?.charBonusStat || "").trim();
      const val  = parseInt(item.system.effects?.charBonusValue) || 0;
      if (!stat) {
        ui.notifications?.warn("Сначала выберите характеристику в устаревшем поле.");
        return;
      }
      const arr = foundry.utils.deepClone(item.system.effects?.[targetField] || []);
      const hit = arr.find(c => c.stat === stat);
      if (hit) hit.value = (parseInt(hit.value) || 0) + val;
      else arr.push({ stat, value: val });
      await item.update({
        [`system.effects.${targetField}`]: arr,
        "system.effects.charBonusStat":    "",
        "system.effects.charBonusValue":   0
      });
      ui.notifications?.info(`Перенесено (${stat.toUpperCase()} ${val >= 0 ? "+" : ""}${val}) → ${targetLabel}.`);
    };
    root?.querySelectorAll(".implant-legacy-to-val").forEach(el => {
      el.addEventListener("click", async ev => {
        ev.preventDefault();
        ev.stopPropagation();
        await migrateLegacyCharBonus("charValueBonuses", "бонус к значению");
      });
    });
    root?.querySelectorAll(".implant-legacy-to-un").forEach(el => {
      el.addEventListener("click", async ev => {
        ev.preventDefault();
        ev.stopPropagation();
        await migrateLegacyCharBonus("charBonuses", "Unnatural (к бонусу)");
      });
    });
  }

  // ── Киберзащита предмета: быстрый сброс взлома / Скрапкода ────────────────
  html.find(".ix-cyber-clear-hack").on("click", async ev => {
    ev.preventDefault();
    ev.stopPropagation();
    await item.update({
      "system.cyber.hacked": { active: false, mode: "", by: "", dos: 0, roundsLeft: 0 }
    });
    ui.notifications?.info(`Блокировка/перехват снят с «${item.name}».`);
  });
  html.find(".ix-cyber-clear-scrap").on("click", async ev => {
    ev.preventDefault();
    ev.stopPropagation();
    await item.update({
      "system.cyber.scrapcode": { state: "none", dos: 0, corBonus: 0, ownerName: "", residualEcho: false }
    });
    ui.notifications?.info(`Скрапкод и остаточное эхо очищены с «${item.name}».`);
  });

  // ── Небесное тело (звезда / сингулярность): цвет, размер 1–10 и 3D-генератор ──
  if (item.type === "celestialBody") {
    const root = html?.[0] ?? html;
    root?.querySelector(".cb-star-color-pick")?.addEventListener("change", async ev => {
      ev.stopPropagation();
      const raw = String(ev.currentTarget.value || "").trim().toLowerCase();
      if (/^#[0-9a-f]{6}$/.test(raw)) {
        await item.update({ "system.starCustomColor": raw, "system.starColorPreset": "" });
      }
    });
    root?.querySelector(".cb-star-color-clear")?.addEventListener("click", async ev => {
      ev.preventDefault();
      ev.stopPropagation();
      await item.update({ "system.starCustomColor": "" });
    });
    root?.querySelector(".cb-star-preset")?.addEventListener("change", async ev => {
      ev.stopPropagation();
      const val = String(ev.currentTarget.value || "");
      await item.update(val
        ? { "system.starColorPreset": val, "system.starCustomColor": "" }
        : { "system.starColorPreset": "" });
    });
    root?.querySelector(".cb-star-size")?.addEventListener("change", async ev => {
      ev.stopPropagation();
      const n = Math.max(0, Math.min(10, parseInt(ev.currentTarget.value, 10) || 0));
      await item.update({ "system.starSize": n });
    });
    root?.querySelector(".cb-open-star-gen")?.addEventListener("click", async ev => {
      ev.preventDefault();
      ev.stopPropagation();
      const { openStarGeneratorDialog } = await import("../star-system/star-generator-dialog.mjs");
      openStarGeneratorDialog({ actor: item.parent || null, starItem: item });
    });
  }
}
