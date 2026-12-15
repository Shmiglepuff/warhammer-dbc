// module/sheets/character/listeners/active-buffs.mjs
// Слушатели управления механическими баффами, ActiveEffect и активными режимами персонажа.
//   • bindActiveBuffsUI(html) — просмотр, фильтры, переход в «Тело → Эффекты», открытие листов;
//   • bindActiveBuffs(html)   — вкл/выкл, создание, редактирование и удаление эффектов/режимов.

import { CHARACTERISTICS } from "../../../constants/characteristics.mjs";
import { removeAblativeLayer } from "../../../automation/combat/ablative-undo.mjs";
import { toggleFrenzy } from "../../../automation/core/derived/frenzy.mjs";
import { WhDialog as Dialog } from "../../../helpers/dialog.mjs";
import { esc } from "../../../helpers/html.mjs";
import { buildPsySustainUpdate } from "../shared.mjs";
import { toggleTechSustain } from "../tech-rules.mjs";

const QUICK_PRESETS = [
  { key: "charMod",     label: "Модификатор характеристики (напр. WS +10 / −10)", needsStat: true,  defaultVal: 10, keyFn: s => `wda.char.${s}.mod`,       mode: 2 },
  { key: "charUnnat",   label: "Неестественная характеристика (Unnatural +X)",    needsStat: true,  defaultVal: 2,  keyFn: s => `wda.char.${s}.unnatural`, mode: 2 },
  { key: "armourAll",   label: "Броня (AP ко всем зонам)",                         needsStat: false, defaultVal: 2,  keyFn: () => "wda.armour.all",         mode: 2 },
  { key: "init",        label: "Инициатива",                                       needsStat: false, defaultVal: 2,  keyFn: () => "wda.init",               mode: 2 },
  { key: "speed",       label: "Скорость (SPD)",                                   needsStat: false, defaultVal: 1,  keyFn: () => "wda.speed",              mode: 2 },
  { key: "woundsMax",   label: "Максимум Ран",                                     needsStat: false, defaultVal: 4,  keyFn: () => "wda.woundsMax",          mode: 2 },
  { key: "reactions",   label: "Доп. Реакции за раунд",                            needsStat: false, defaultVal: 1,  keyFn: () => "wda.reactions",          mode: 2 },
  { key: "ablative",    label: "Аблативные Раны (временный щит ХП)",              needsStat: false, defaultVal: 5,  keyFn: () => "wda.ablative",           mode: 2 },
  { key: "forceField",  label: "Силовое поле (рейтинг 1–100)",                    needsStat: false, defaultVal: 45, keyFn: () => "wda.forceField",         mode: 4 },
  { key: "pr",          label: "Пси-рейтинг (PR)",                                 needsStat: false, defaultVal: 1,  keyFn: () => "wda.pr",                 mode: 2 },
  { key: "flyer",       label: "Полёт (рейтинг)",                                  needsStat: false, defaultVal: 6,  keyFn: () => "wda.flyer",              mode: 4 },
  { key: "fear",        label: "Страх (рейтинг 1–4)",                              needsStat: false, defaultVal: 1,  keyFn: () => "wda.fear",               mode: 4 },
  { key: "size",        label: "Размер",                                           needsStat: false, defaultVal: 1,  keyFn: () => "wda.size",               mode: 2 },
  { key: "custom",      label: "Пустой эффект (открыть редактор ActiveEffect)",   needsStat: false, defaultVal: 0,  keyFn: () => "",                       mode: 2 }
];

function _resolveEffect(actor, { effectId, parentItemId } = {}) {
  if (!actor || !effectId) return null;
  if (parentItemId) {
    const item = actor.items?.get?.(parentItemId);
    const fromItem = item?.effects?.get?.(effectId);
    if (fromItem) return fromItem;
  }
  const direct = actor.effects?.get?.(effectId);
  if (direct) return direct;
  for (const it of (actor.items || [])) {
    const found = it.effects?.get?.(effectId);
    if (found) return found;
  }
  return null;
}

function _openCreateEffectDialog(sheet) {
  const actor = sheet.actor;
  const statOpts = Object.entries(CHARACTERISTICS)
    .map(([k, m]) => `<option value="${esc(k)}">${esc(m.abbr)} — ${esc(m.label)}</option>`)
    .join("");
  const presetOpts = QUICK_PRESETS
    .map(p => `<option value="${esc(p.key)}">${esc(p.label)}</option>`)
    .join("");

  const content = `<div class="wh-ae-create-dlg">
    <label class="wh-ae-field">
      <span class="wh-ae-lbl">Название баффа / эффекта</span>
      <input type="text" id="wh-ae-name" value="Боевой эффект" placeholder="Напр. Благословение, Укрытие, Боевой стимул"/>
    </label>
    <label class="wh-ae-field">
      <span class="wh-ae-lbl">Тип механического модификатора</span>
      <select id="wh-ae-preset">${presetOpts}</select>
    </label>
    <div class="wh-ae-grid">
      <label id="wh-ae-stat-wrap" class="wh-ae-field wh-ae-stat">
        <span class="wh-ae-lbl">Характеристика</span>
        <select id="wh-ae-stat">${statOpts}</select>
      </label>
      <label id="wh-ae-val-wrap" class="wh-ae-field wh-ae-num">
        <span class="wh-ae-lbl">Значение</span>
        <input type="number" id="wh-ae-val" value="10"/>
      </label>
      <label class="wh-ae-field wh-ae-num">
        <span class="wh-ae-lbl">Раундов (0 = ∞)</span>
        <input type="number" id="wh-ae-rounds" value="0" min="0"/>
      </label>
    </div>
    <div class="wh-ae-hint">Эффект можно в любой момент включить/отключить, изменить или удалить на вкладках «Показатели» и «Тело → Эффекты».</div>
  </div>`;

  const createEffect = async (html, openSheet) => {
    const name = String(html.find("#wh-ae-name").val() || "").trim() || "Новый эффект";
    const presetKey = String(html.find("#wh-ae-preset").val() || "charMod");
    const preset = QUICK_PRESETS.find(p => p.key === presetKey) || QUICK_PRESETS[0];
    const stat = String(html.find("#wh-ae-stat").val() || "ws");
    const val = Number(html.find("#wh-ae-val").val()) || 0;
    const rounds = Math.max(0, Math.floor(Number(html.find("#wh-ae-rounds").val()) || 0));

    const changeKey = preset.keyFn(stat);
    const changes = changeKey ? [{ key: changeKey, mode: preset.mode, value: String(val) }] : [];
    const combat = globalThis.game?.combat;
    const duration = rounds > 0
      ? {
          rounds,
          ...(combat?.started ? { combat: combat.id, startRound: combat.round ?? 0, startTurn: combat.turn ?? 0 } : {})
        }
      : {};

    const [created] = await actor.createEmbeddedDocuments("ActiveEffect", [{
      name,
      img: val < 0 ? "icons/svg/downgrade.svg" : "icons/svg/upgrade.svg",
      disabled: false,
      duration,
      changes
    }]);
    if (openSheet || presetKey === "custom") created?.sheet?.render({ force: true });
  };

  new Dialog({
    title: "Добавить механический бафф / эффект",
    content,
    buttons: {
      add: { label: "Создать", icon: '<i class="fa-solid fa-plus"></i>', callback: html => createEffect(html, false) },
      edit: { label: "Создать и открыть", icon: '<i class="fa-solid fa-pen"></i>', callback: html => createEffect(html, true) },
      cancel: { label: "Отмена" }
    },
    default: "add",
    render: html => {
      const sel = html.find("#wh-ae-preset");
      const sync = () => {
        const p = QUICK_PRESETS.find(x => x.key === sel.val()) || QUICK_PRESETS[0];
        html.find("#wh-ae-stat-wrap").css("display", p.needsStat ? "" : "none");
        html.find("#wh-ae-val-wrap").css("display", p.key === "custom" ? "none" : "");
        if (p.key !== "custom") html.find("#wh-ae-val").val(p.defaultVal);
      };
      sel.change(sync);
      sync();
    }
  }, { classes: ["dialog", "warhammer-dbc", "wh-holo", "wh-ae-dialog"], width: 520 }).render(true);
}

/** Немутирующие слушатели (доступны наблюдателям и при ленивой достройке вкладок). */
export function bindActiveBuffsUI(html) {
  const rootEl = html?.[0] ?? html;
  if (!rootEl || typeof rootEl.querySelectorAll !== "function") return;

  // Переход из полосы на «Показателях» прямо в «Тело → Эффекты».
  rootEl.querySelectorAll(".stx-buffs-manage-btn").forEach(btn => {
    if (btn.dataset.whBound) return;
    btn.dataset.whBound = "1";
    btn.addEventListener("click", ev => {
      ev.preventDefault();
      this._bodySub = "ae";
      this.activateLegacyTab("effects", "primary");
      // Если вкладка «Тело» уже отрендерена, сразу переключим подвкладку без перерисовки.
      const sheetRoot = this.element instanceof HTMLElement ? this.element : rootEl;
      sheetRoot.querySelectorAll(".bcx-subtab[data-bsub]").forEach(b => b.classList.toggle("active", b.dataset.bsub === "ae"));
      sheetRoot.querySelectorAll(".bcx-pane[data-bsub]").forEach(p => p.classList.toggle("active", p.dataset.bsub === "ae"));
    });
  });

  // Фильтр списка ActiveEffect на подвкладке «Тело → Эффекты» (Все / Активные / Отключённые).
  rootEl.querySelectorAll(".ae-pane-root").forEach(pane => {
    if (pane.dataset.whBound) return;
    pane.dataset.whBound = "1";
    const applyFilter = (f = this._aeFilter || "all") => {
      this._aeFilter = f;
      pane.querySelectorAll(".ae-filter-btn").forEach(b => b.classList.toggle("active", b.dataset.aef === f));
      pane.querySelectorAll(".ae-row[data-disabled]").forEach(row => {
        const disabled = row.dataset.disabled === "1";
        const show = f === "all" || (f === "on" && !disabled) || (f === "off" && disabled);
        row.style.display = show ? "" : "none";
      });
    };
    pane.querySelectorAll(".ae-filter-btn").forEach(b => {
      b.addEventListener("click", ev => { ev.preventDefault(); applyFilter(b.dataset.aef); });
    });
    applyFilter(this._aeFilter || "all");
  });

  // Открыть предмет-источник (пассивные модификаторы / препараты / силы / item-transferred AE).
  rootEl.querySelectorAll(".mech-open-item-btn[data-item-id]").forEach(btn => {
    if (btn.dataset.whBound) return;
    btn.dataset.whBound = "1";
    btn.addEventListener("click", ev => {
      ev.preventDefault(); ev.stopPropagation();
      this.actor.items.get(btn.dataset.itemId)?.sheet?.render(true);
    });
  });

  // Открыть лист самого ActiveEffect (просмотр/правка).
  rootEl.querySelectorAll(".ae-edit-btn[data-effect-id]").forEach(btn => {
    if (btn.dataset.whBound) return;
    btn.dataset.whBound = "1";
    btn.addEventListener("click", ev => {
      ev.preventDefault(); ev.stopPropagation();
      const ef = _resolveEffect(this.actor, { effectId: btn.dataset.effectId, parentItemId: btn.dataset.parentItemId });
      ef?.sheet?.render({ force: true });
    });
  });
}

/** Мутирующие слушатели (вызываются только при `this.isEditable`). */
export function bindActiveBuffs(html) {
  const rootEl = html?.[0] ?? html;
  if (!rootEl || typeof rootEl.querySelectorAll !== "function") return;

  // 1-клик Вкл/Выкл любого ActiveEffect (включая перенесённые с предметов).
  rootEl.querySelectorAll(".ae-toggle-btn[data-effect-id]").forEach(btn => {
    if (btn.dataset.whEditBound) return;
    btn.dataset.whEditBound = "1";
    btn.addEventListener("click", async ev => {
      ev.preventDefault(); ev.stopPropagation();
      const ef = _resolveEffect(this.actor, { effectId: btn.dataset.effectId, parentItemId: btn.dataset.parentItemId });
      if (!ef) return;
      try {
        await ef.update({ disabled: !ef.disabled });
        if (ef.parent !== this.actor) this.render(false);
      } catch (err) {
        console.error("warhammer-dbc | toggle ActiveEffect:", err);
        ui.notifications?.error(`Не удалось переключить эффект: ${err?.message || err}`);
      }
    });
  });

  // 1-клик удаление ActiveEffect с актёра.
  rootEl.querySelectorAll(".ae-delete-btn[data-effect-id]").forEach(btn => {
    if (btn.dataset.whEditBound) return;
    btn.dataset.whEditBound = "1";
    btn.addEventListener("click", async ev => {
      ev.preventDefault(); ev.stopPropagation();
      const ef = _resolveEffect(this.actor, { effectId: btn.dataset.effectId, parentItemId: btn.dataset.parentItemId });
      if (!ef) return;
      try {
        await ef.delete();
      } catch (err) {
        console.error("warhammer-dbc | delete ActiveEffect:", err);
        ui.notifications?.error(`Не удалось удалить эффект: ${err?.message || err}`);
      }
    });
  });

  // Создание нового механического баффа / эффекта.
  rootEl.querySelectorAll(".ae-create-btn").forEach(btn => {
    if (btn.dataset.whEditBound) return;
    btn.dataset.whEditBound = "1";
    btn.addEventListener("click", ev => {
      ev.preventDefault(); ev.stopPropagation();
      _openCreateEffectDialog(this);
    });
  });

  // Отключить все включённые не-статусные ActiveEffect (как на актёре, так и перенесённые с предметов) в 1 клик.
  rootEl.querySelectorAll(".ae-disable-all-btn").forEach(btn => {
    if (btn.dataset.whEditBound) return;
    btn.dataset.whEditBound = "1";
    btn.addEventListener("click", async ev => {
      ev.preventDefault(); ev.stopPropagation();
      const isToggleable = (ef) => {
        if (!ef || ef.disabled) return false;
        const changes = Array.isArray(ef.changes) ? ef.changes : [];
        const hasPsy = Boolean(ef.flags?.["warhammer-dbc"]?.psyEffect);
        const statuses = ef.statuses ? [...ef.statuses] : [];
        return !(!changes.length && !hasPsy && statuses.length);
      };
      const actorUpdates = [];
      for (const ef of (this.actor.effects || [])) {
        if (isToggleable(ef)) actorUpdates.push({ _id: ef.id, disabled: true });
      }
      const itemUpdates = [];
      for (const item of (this.actor.items || [])) {
        const ids = [];
        for (const ef of (item.effects || [])) {
          if (ef.transfer && isToggleable(ef)) ids.push({ _id: ef.id, disabled: true });
        }
        if (ids.length) itemUpdates.push({ item, updates: ids });
      }
      if (!actorUpdates.length && !itemUpdates.length) {
        ui.notifications?.info("Нет активных эффектов для отключения.");
        return;
      }
      try {
        const ops = [];
        if (actorUpdates.length) ops.push(this.actor.updateEmbeddedDocuments("ActiveEffect", actorUpdates));
        for (const { item, updates } of itemUpdates) {
          ops.push(item.updateEmbeddedDocuments("ActiveEffect", updates));
        }
        await Promise.all(ops);
        if (itemUpdates.length) this.render({ force: false });
      } catch (err) {
        console.error("warhammer-dbc | disable all ActiveEffects:", err);
        ui.notifications?.error(`Не удалось отключить эффекты: ${err?.message || err}`);
      }
    });
  });

  // 1-клик снятие активных механических режимов (поддержание Пси/Тех, препараты, аблатив, Ярость, стойка).
  rootEl.querySelectorAll(".mech-state-off-btn[data-kind]").forEach(btn => {
    if (btn.dataset.whEditBound) return;
    btn.dataset.whEditBound = "1";
    btn.addEventListener("click", async ev => {
      ev.preventDefault(); ev.stopPropagation();
      const { kind, itemId, layerId } = btn.dataset;
      try {
        if (kind === "sustainPsy" && itemId) {
          const it = this.actor.items.get(itemId);
          if (it) await it.update(buildPsySustainUpdate(this.actor, it, false));
        } else if (kind === "sustainTech" && itemId) {
          const it = this.actor.items.get(itemId);
          if (it) await toggleTechSustain(this.actor, it, false);
        } else if (kind === "sustainNav" && itemId) {
          const it = this.actor.items.get(itemId);
          if (it) await it.update({ "system.isSustained": false, "system.sustained": false });
        } else if (kind === "drug" && itemId) {
          const it = this.actor.items.get(itemId);
          if (it) {
            await it.update({
              "system.activeEffect.isActive": false,
              "system.activeEffect.isAfterEffect": false,
              "system.activeEffect.roundsRemaining": 0,
              "system.activeEffect.charDamageStat": "",
              "system.activeEffect.charDamageAmount": 0
            });
          }
        } else if (kind === "ablative" && layerId) {
          await removeAblativeLayer(this.actor, layerId);
        } else if (kind === "frenzy") {
          await toggleFrenzy(this.actor, false);
        } else if (kind === "stance") {
          await this.actor.update({ "system.meleeStance": "standard" });
        }
      } catch (err) {
        console.error(`warhammer-dbc | disable mechanical state (${kind}):`, err);
        ui.notifications?.error(`Не удалось отключить эффект: ${err?.message || err}`);
      }
    });
  });
}
