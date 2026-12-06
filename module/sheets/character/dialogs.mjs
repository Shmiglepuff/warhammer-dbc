// module/sheets/character/dialogs.mjs — методы листа персонажа (рефакторинг 2026-10-26)
import { GEAR_ITEM_TYPES, ITEM_TYPES } from "../../constants/items.mjs";
import { GROUP_SKILLS_DEF } from "../../constants/skills.mjs";

const { DialogV2 } = foundry.applications.api;

export class DialogMixin {
  async _showAddItemDialog() {
    // Только снаряжение — без талантов/черт/психосил/расстройств и пр.
    const options = GEAR_ITEM_TYPES
      .map(type => `<option value="${type}">${ITEM_TYPES[type]}</option>`).join("");
    const type = await DialogV2.prompt({
      window: { title: "Добавить предмет" },
      classes: ["dialog", "wh-add-item-dialog", "warhammer-dbc", "wh-holo"],
      position: { width: 320 },
      content: `<div style="padding:8px;">
        <select id="new-item-type" name="type" class="wh-add-item-select" style="width:100%;padding:5px 6px;
          background:#0c2418;color:#d8ffe8;border:1px solid #2f9e6a;
          font-family:inherit;font-size:1em;">${options}</select>
      </div>`,
      ok: {
        icon: "fas fa-plus",
        label: "Создать",
        callback: (_ev, btn) => btn.form?.querySelector("#new-item-type")?.value || null
      },
      rejectClose: false
    });
    if (!type) return;
    const label = ITEM_TYPES[type] || "Новый предмет";
    await Item.create({ name: `New ${label}`, type }, { parent: this.actor });
  }

  // ── Диалоги броска ────────────────────────────────────────────────────────

  async _showRenameDialog(currentName) {
    const safeVal = String(currentName ?? "").replace(/"/g, "&quot;");
    const res = await DialogV2.prompt({
      window: { title: "Переименовать специализацию" },
      classes: ["dialog", "warhammer-dbc", "wh-holo", "wh-rename-dialog"],
      position: { width: 360 },
      content: `<div style="padding:8px 4px;">
        <input type="text" id="rename-input" name="name" value="${safeVal}" autofocus
          style="width:100%;padding:4px 6px;background:var(--wh-input-bg, var(--u-bg2, #0d1a12));
                 color:var(--wh-text, var(--u-text, #e8f5ee));
                 border:1px solid var(--wh-border, var(--u-line, #7a5c2e));font-family:inherit;
                 font-size:1em;box-sizing:border-box;" autocomplete="off"/>
      </div>`,
      ok: {
        icon: "fas fa-check",
        label: "Сохранить",
        callback: (_ev, btn) => (btn.form?.querySelector("#rename-input")?.value || "").trim() || null
      },
      render: (_ev, app) => {
        const inp = app?.element?.querySelector("#rename-input");
        if (inp) setTimeout(() => { inp.focus(); inp.select(); }, 30);
      },
      rejectClose: false
    });
    return res || null;
  }

  async _addGroupSkill(groupKey) {
    const def = GROUP_SKILLS_DEF[groupKey];
    if (!def) return;
    const specialty = await this._showRenameDialog("");
    if (!specialty) return;
    const entries = foundry.utils.deepClone(this.actor.system.groupSkills?.[groupKey] ?? []);
    entries.push({ specialty, rank: "untrained", cost: 0, total: -20 });
    this.actor.update({ [`system.groupSkills.${groupKey}`]: entries });
  }
}
