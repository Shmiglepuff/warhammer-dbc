// module/sheets/character/listeners/items.mjs — слушатели листа персонажа (рефакторинг 2026-10-26)
// Вызывается из activateListeners как bindItems.call(sheet, html) — `this` = лист.
import { _reloadWeapon } from "../../../combat/reload.mjs";
import { _repairShield, _rollShieldActivation, _toggleShield } from "../../../combat/shield.mjs";
import { WarhammerItemSheet } from "../../item-sheet.mjs";
import { esc } from "../../../helpers/html.mjs";
import { chatMode, applyChatMode } from "../../../helpers/utils.mjs";
import { clampMenuPosition, buildItemChatHtml } from "../qol-helpers.mjs";

export { clampMenuPosition, buildItemChatHtml };

export function bindItems(html) {
  // ── Ручные щиты (стр. 215) ───────────────────────────────────────────
  // Рука определяет, какая «Р1» в зонах защиты; «поднять щит» включает зоны,
  // указанные в скобках (они прикрываются лишь осознанным движением).
  html.find(".shield-hand-btn").click(async ev => {
    ev.preventDefault();
    const el = ev.currentTarget;
    const item = this.actor.items.get(el.dataset.itemId);
    if (item) await item.setFlag("warhammer-dbc", "shieldHand", el.dataset.hand);
  });
  html.find(".shield-raise-btn").click(async ev => {
    ev.preventDefault();
    const item = this.actor.items.get(ev.currentTarget.dataset.itemId);
    if (!item) return;
    const on = !item.getFlag("warhammer-dbc", "shieldRaised");
    await item.setFlag("warhammer-dbc", "shieldRaised", on);
    ui.notifications.info(on
      ? `${item.name}: щит поднят — прикрыты дополнительные зоны.`
      : `${item.name}: щит опущен.`);
  });

  html.find(".weapon-reload-btn").click(async ev => {
    const item = this.actor.items.get(ev.currentTarget.dataset.itemId);
    if (item) await _reloadWeapon(this.actor, item);
  });

  html.find(".weapon-ammo-select").change(async ev => {
    const itemId = ev.currentTarget.dataset.itemId;
    const ammoId = ev.currentTarget.value;
    const item   = this.actor.items.get(itemId);
    if (item) await item.update({ "system.loadedAmmoId": ammoId });
  });

  // ── Контекстное меню предметов (с защитой от выхода за край, отправкой в чат и подтверждением удаления) ──
  html.find(".item-row").on("contextmenu", ev => {
    ev.preventDefault(); ev.stopPropagation();
    $(".wh-context-menu").remove();
    $(document).off("click.wh-ctx keydown.wh-ctx");
    const itemId = $(ev.currentTarget).data("item-id");
    const item   = this.actor.items.get(itemId);
    if (!item) return;
    const menu = $(`
      <div class="wh-context-menu" role="menu">
        <div class="wh-ctx-head" title="${esc(item.name)}">${esc(item.name)}</div>
        <div class="wh-ctx-item wh-ctx-edit" role="menuitem"><i class="fa-solid fa-pen-to-square"></i><span>Редактировать</span></div>
        <div class="wh-ctx-item wh-ctx-chat" role="menuitem"><i class="fa-solid fa-comment-dots"></i><span>Отправить в чат</span></div>
        <div class="wh-ctx-item wh-ctx-dup" role="menuitem"><i class="fa-solid fa-copy"></i><span>Дублировать</span></div>
        <div class="wh-ctx-sep"></div>
        <div class="wh-ctx-item wh-ctx-delete" role="menuitem" title="Shift+клик — удалить без подтверждения"><i class="fa-solid fa-trash"></i><span>Удалить</span></div>
      </div>
    `).css({ top: ev.clientY + "px", left: ev.clientX + "px", position: "fixed" });
    $("body").append(menu);
    const rect = menu[0].getBoundingClientRect();
    const pos = clampMenuPosition(ev.clientX, ev.clientY, rect.width || 200, rect.height || 160, window.innerWidth, window.innerHeight);
    menu.css({ left: `${pos.left}px`, top: `${pos.top}px` });

    const closeMenu = () => { menu.remove(); $(document).off("click.wh-ctx keydown.wh-ctx"); };
    setTimeout(() => {
      $(document).one("click.wh-ctx", closeMenu);
      $(document).on("keydown.wh-ctx", ke => { if (ke.key === "Escape") closeMenu(); });
    }, 30);

    menu.find(".wh-ctx-edit").on("click", ev2 => {
      ev2.stopPropagation(); closeMenu();
      const sheet = item.sheet;
      if (sheet) { sheet.render(true); }
      else { new WarhammerItemSheet(item).render(true); }
    });

    menu.find(".wh-ctx-chat").on("click", async ev2 => {
      ev2.stopPropagation(); closeMenu();
      await ChatMessage.create(applyChatMode({
        speaker: ChatMessage.getSpeaker({ actor: this.actor }),
        content: buildItemChatHtml(item)
      }, chatMode()));
    });

    menu.find(".wh-ctx-dup").on("click", async ev2 => {
      ev2.stopPropagation(); closeMenu();
      const raw = item.toObject();
      delete raw._id;
      raw.name = `${item.name} (копия)`;
      if (raw.system) {
        if ("equipped" in raw.system) raw.system.equipped = false;
        if ("installedOn" in raw.system) raw.system.installedOn = "";
      }
      await this.actor.createEmbeddedDocuments("Item", [raw]);
      ui.notifications.info(`Создана копия: ${raw.name}`);
    });

    menu.find(".wh-ctx-delete").on("click", async ev2 => {
      ev2.stopPropagation(); closeMenu();
      if (ev2.shiftKey) { await item.delete(); return; }
      const ok = await foundry.applications.api.DialogV2.confirm({
        window: { title: "Удаление предмета", icon: "fa-solid fa-trash" },
        classes: ["warhammer-dbc", "wh-cog", "wh-holo"],
        content: `<p>Удалить <b>${esc(item.name)}</b> из листа «${esc(this.actor.name)}»?</p><p style="font-size:0.85em;opacity:0.75;">Подсказка: Shift+клик по «Удалить» удаляет сразу.</p>`,
        yes: { label: "Удалить", icon: "fa-solid fa-trash" },
        no: { label: "Отмена", default: true }
      });
      if (ok) await item.delete();
    });
  });

  html.find(".shield-row").on("dblclick", ev => {
    if ($(ev.target).closest("button").length) return;
    const itemId = $(ev.currentTarget).data("item-id");
    const item   = this.actor.items.get(itemId);
    if (item) item.sheet.render(true);
  });

  html.find(".shield-toggle-btn, .shield-roll-btn, .shield-repair-btn").on("contextmenu", ev => {
    ev.stopPropagation();
  });

  html.find(".shield-toggle-btn").on("click", async ev => {
    ev.preventDefault(); ev.stopPropagation();
    const itemId = ev.currentTarget.dataset.itemId;
    const item   = this.actor.items.get(itemId);
    if (item) await _toggleShield(this.actor, item);
  });

  html.find(".shield-roll-btn").on("click", async ev => {
    ev.preventDefault(); ev.stopPropagation();
    const itemId = ev.currentTarget.dataset.itemId;
    const item   = this.actor.items.get(itemId);
    if (item) await _rollShieldActivation(this.actor, item);
  });

  html.find(".shield-repair-btn").on("click", async ev => {
    ev.preventDefault(); ev.stopPropagation();
    const itemId = ev.currentTarget.dataset.itemId;
    const item   = this.actor.items.get(itemId);
    if (item) await _repairShield(this.actor, item);
  });

  // ── Препараты ─────────────────────────────────────────────────────────────
  html.find(".drug-apply-btn").click(async ev => {
    ev.preventDefault();
    const itemId = ev.currentTarget.dataset.itemId;
    const item   = this.actor.items.get(itemId);
    if (item) await this._applyDrug(item);
  });

  html.find(".drug-apply-other-btn").click(async ev => {
    ev.preventDefault();
    const itemId = ev.currentTarget.dataset.itemId;
    const item   = this.actor.items.get(itemId);
    if (!item) return;
    const target = this._resolveOtherTargetActor();
    if (!target) return;
    await this._applyDrug(item, target);
  });

  html.find(".drug-name-link").click(ev => {
    ev.preventDefault();
    const itemId = ev.currentTarget.dataset.itemId;
    const item   = this.actor.items.get(itemId);
    if (item) item.sheet.render(true);
  });

  html.find(".effect-deactivate-btn").click(async ev => {
    ev.preventDefault();
    const itemId = ev.currentTarget.dataset.itemId;
    const item   = this.actor.items.get(itemId);
    if (!item) return;
    await item.update({
      "system.activeEffect.isActive":         false,
      "system.activeEffect.isAfterEffect":    false,
      "system.activeEffect.roundsRemaining":  0,
      "system.activeEffect.charDamageStat":   "",
      "system.activeEffect.charDamageAmount": 0
    });
    ui.notifications.info(`Эффект «${item.name}» завершён.`);
  });

  // ── Пост-эффект препарата ──────────────────────────────────────────────────
  html.find(".effect-trigger-after-btn").click(async ev => {
    ev.preventDefault();
    ev.stopPropagation();
    const itemId = ev.currentTarget.dataset.itemId;
    const item   = this.actor.items.get(itemId);
    if (!item) return;
    await this._triggerAfterEffect(item);
  });

  // ── Тест Зависимости ────────────────────────────────────────────────────────
  html.find(".addiction-test-btn").click(async ev => {
    ev.preventDefault();
    ev.stopPropagation();
    const item    = this.actor.items.get(ev.currentTarget.dataset.itemId);
    const charKey = ev.currentTarget.dataset.char || "t";
    const mod     = parseInt(ev.currentTarget.dataset.mod) || 0;
    await this._rollAddictionTest(item, charKey, mod);
  });

  // ── Снять зависимость ────────────────────────────────────────────────────────
  html.find(".addiction-remove-btn").click(async ev => {
    ev.preventDefault();
    ev.stopPropagation();
    const item = this.actor.items.get(ev.currentTarget.dataset.itemId);
    if (item) await item.update({ "system.addiction.isAddicted": false });
    // Снимаем общее состояние «Зависимость», если больше нет активных зависимостей
    const stillAddicted = this.actor.items.some(i =>
      i.type === "drug" && i.system.addiction?.hasAddiction && i.system.addiction?.isAddicted
    );
    if (!stillAddicted) await this.actor.update({ "system.conditions.addicted": false });
  });
}
