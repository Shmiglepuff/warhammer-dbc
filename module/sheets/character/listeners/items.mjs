// module/sheets/character/listeners/items.mjs — слушатели листа персонажа (рефакторинг 2026-10-26)
// Вызывается из activateListeners как bindItems.call(sheet, html) — `this` = лист.
import { _reloadWeapon } from "../../../combat/reload.mjs";
import {
  _repairShield,
  _rollInnateShield,
  _rollShieldActivation,
  _toggleDaemonSorcerousBarrier,
  _toggleShield
} from "../../../combat/shield.mjs";
import { WarhammerItemSheet } from "../../item-sheet.mjs";
import { esc } from "../../../helpers/html.mjs";
import { chatMode, applyChatMode } from "../../../helpers/utils.mjs";
import {
  buildDeactivateDrugPatch,
  burnPainForToxicity,
  decayActorToxicityDay
} from "../../../helpers/drug-runtime.mjs";
import { clampMenuPosition, buildItemChatHtml } from "../qol-helpers.mjs";
import { openContextMenu } from "../../v2/dom-compat.mjs";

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
    ev.stopPropagation();
    const itemId = ev.currentTarget.dataset.itemId;
    const ammoId = ev.currentTarget.value;
    const item   = this.actor.items.get(itemId);
    if (item) await item.update({ "system.loadedAmmoId": ammoId });
  });

  // ── Быстрая смена Хвата и Профиля прямо на карточке оружия (синхронно с HUD и диалогом атаки) ──
  html.find(".combat-grip-btn").on("click", async ev => {
    ev.preventDefault(); ev.stopPropagation();
    const el = ev.currentTarget;
    const item = this.actor.items.get(el.dataset.itemId);
    const grip = String(el.dataset.grip || "").trim();
    if (item && grip) await item.setFlag("warhammer-dbc", "hudGrip", grip);
  });
  html.find(".combat-prof-btn").on("click", async ev => {
    ev.preventDefault(); ev.stopPropagation();
    const el = ev.currentTarget;
    const item = this.actor.items.get(el.dataset.itemId);
    const idx = Number(el.dataset.profile);
    if (!item || !Number.isFinite(idx)) return;
    if (idx < 0) await item.unsetFlag("warhammer-dbc", "hudProfile");
    else await item.setFlag("warhammer-dbc", "hudProfile", idx);
  });

  // ── Контекстное меню предметов (с защитой от выхода за край, отправкой в чат и подтверждением удаления) ──
  html.find(".item-row").on("contextmenu", ev => {
    ev.preventDefault(); ev.stopPropagation();
    const itemId = ev.currentTarget.dataset.itemId;
    const item   = this.actor.items.get(itemId);
    if (!item) return;
    const ctx = openContextMenu({
      html: `<div class="wh-context-menu" role="menu">
        <div class="wh-ctx-head" title="${esc(item.name)}">${esc(item.name)}</div>
        <div class="wh-ctx-item wh-ctx-edit" role="menuitem"><i class="fa-solid fa-pen-to-square"></i><span>Редактировать</span></div>
        <div class="wh-ctx-item wh-ctx-chat" role="menuitem"><i class="fa-solid fa-comment-dots"></i><span>Отправить в чат</span></div>
        <div class="wh-ctx-item wh-ctx-dup" role="menuitem"><i class="fa-solid fa-copy"></i><span>Дублировать</span></div>
        <div class="wh-ctx-sep"></div>
        <div class="wh-ctx-item wh-ctx-delete" role="menuitem" title="Shift+клик — удалить без подтверждения"><i class="fa-solid fa-trash"></i><span>Удалить</span></div>
      </div>`,
      x: ev.clientX,
      y: ev.clientY,
      delay: 30,
      escape: true,
      clamp: rect => clampMenuPosition(ev.clientX, ev.clientY, rect.width || 200, rect.height || 160, window.innerWidth, window.innerHeight)
    });
    if (!ctx) return;

    ctx.menu.querySelector(".wh-ctx-edit")?.addEventListener("click", ev2 => {
      ev2.stopPropagation(); ctx.close();
      const sheet = item.sheet;
      if (sheet) { sheet.render(true); }
      else { new WarhammerItemSheet({ document: item }).render(true); }
    });

    ctx.menu.querySelector(".wh-ctx-chat")?.addEventListener("click", async ev2 => {
      ev2.stopPropagation(); ctx.close();
      await ChatMessage.create(applyChatMode({
        speaker: ChatMessage.getSpeaker({ actor: this.actor }),
        content: buildItemChatHtml(item)
      }, chatMode()));
    });

    ctx.menu.querySelector(".wh-ctx-dup")?.addEventListener("click", async ev2 => {
      ev2.stopPropagation(); ctx.close();
      const raw = item.toObject();
      delete raw._id;
      raw.name = `${item.name} (копия)`;
      if (raw.system) {
        if ("equipped" in raw.system) raw.system.equipped = false;
        if ("installedOn" in raw.system) raw.system.installedOn = "";
        if (raw.system.shield && typeof raw.system.shield === "object") {
          raw.system.shield.equipped = false;
          raw.system.shield.status = "inactive";
          if (!raw.system.shield.isSpecialRating) raw.system.shield.currentRating = 0;
        }
      }
      if (raw.flags?.["warhammer-dbc"]) {
        delete raw.flags["warhammer-dbc"].installed;
        delete raw.flags["warhammer-dbc"].bodySide;
        delete raw.flags["warhammer-dbc"].twinId;
        delete raw.flags["warhammer-dbc"].twinOf;
      }
      await this.actor.createEmbeddedDocuments("Item", [raw]);
      ui.notifications.info(`Создана копия: ${raw.name}`);
    });

    ctx.menu.querySelector(".wh-ctx-delete")?.addEventListener("click", async ev2 => {
      ev2.stopPropagation(); ctx.close();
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
    if (ev.target.closest("button")) return;
    const itemId = ev.currentTarget.dataset.itemId;
    const item   = this.actor.items.get(itemId);
    if (item) item.sheet.render(true);
  });

  html.find(".shield-toggle-btn, .shield-roll-btn, .shield-repair-btn").on("contextmenu", ev => {
    ev.stopPropagation();
  });

  html.find(".shield-toggle-btn").on("click", async ev => {
    ev.preventDefault(); ev.stopPropagation();
    const innate = ev.currentTarget.dataset.innate;
    if (innate === "sorcerousBarrier") {
      await _toggleDaemonSorcerousBarrier(this.actor);
      return;
    }
    const itemId = ev.currentTarget.dataset.itemId;
    const item   = this.actor.items.get(itemId);
    if (item) await _toggleShield(this.actor, item);
  });

  html.find(".shield-roll-btn").on("click", async ev => {
    ev.preventDefault(); ev.stopPropagation();
    const innate = ev.currentTarget.dataset.innate;
    if (innate) {
      await _rollInnateShield(this.actor, innate, ev.currentTarget.dataset.itemId || "");
      return;
    }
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
    await item.update(buildDeactivateDrugPatch(item));
    ui.notifications.info(`Эффект «${item.name}» завершён.`);
  });

  // ── Интоксикация Друкхари: очищение Болью и суточный распад ────────────────
  html.find(".intox-burn-pain-btn").click(async ev => {
    ev.preventDefault();
    ev.stopPropagation();
    const opts = { force: !!ev.shiftKey };
    if (typeof this._burnPainForToxicity === "function") {
      await this._burnPainForToxicity(1, opts);
    } else {
      await burnPainForToxicity(this.actor, 1, opts);
    }
  });

  html.find(".intox-decay-btn").click(async ev => {
    ev.preventDefault();
    ev.stopPropagation();
    if (typeof this._decayIntoxicationDay === "function") {
      await this._decayIntoxicationDay(1);
    } else {
      await decayActorToxicityDay(this.actor, 1);
    }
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
    if (!item) return;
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
