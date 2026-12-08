// module/combat/damage/dialog.mjs
// Диалог выбора цели для применения урона.

import { DAMAGE_TYPES } from "../../constants/items.mjs";
import { esc } from "../../helpers/html.mjs";
import { applyDamageToToken, damageCandidates } from "./relay.mjs";

const getDialogV2 = () => globalThis.foundry?.applications?.api?.DialogV2;

export async function showApplyDamageDialog(damageData, { targets: storedTargets = [], attackMessageId = "" } = {}) {
  const candidates = damageCandidates(storedTargets);

  if (candidates.length === 0) {
    ui.notifications.warn("⚠️ Выберите или отметьте токен цели!");
    return false;
  }

  // Один токен — применяем без диалога
  if (candidates.length === 1) {
    return Boolean(await applyDamageToToken(candidates[0], damageData, { attackMessageId }));
  }

  // Несколько токенов — диалог выбора
  const options = candidates.map((t, i) => {
    const name = t.name ?? t.document?.name ?? `Токен ${i}`;
    return `<option value="${i}">${esc(name)}</option>`;
  }).join("");

  let applied = false;
  await getDialogV2().wait({
    window: { title: "Применить урон к..." },
    classes: ["warhammer-dbc", "dialog", "wh-damage-dialog"],
    position: { width: 340 },
    content: `
      <div style="padding:8px;">
        <div style="margin-bottom:6px;font-size:0.9em;">
          Урон: <b>${esc(damageData.rawDamage)}</b> |
          Место: <b>${esc(damageData.hitLocation)}</b> |
          Тип: <b>${esc(DAMAGE_TYPES[damageData.damageType] || damageData.damageType)}</b>
        </div>
        <select id="dmg-target" name="target" style="width:100%;padding:4px;">
          ${options}
        </select>
      </div>`,
    buttons: [
      {
        action: "apply",
        icon: "fas fa-heart-broken",
        label: "Применить",
        default: true,
        callback: async (_ev, btn) => {
          const idx = parseInt(btn.form?.querySelector("#dmg-target")?.value, 10) || 0;
          applied = Boolean(await applyDamageToToken(candidates[idx], damageData, { attackMessageId }));
        }
      },
      {
        action: "all",
        icon: "fas fa-users",
        label: "Всем",
        callback: async () => {
          let okAny = false;
          for (const token of candidates) {
            if (await applyDamageToToken(token, damageData, { attackMessageId })) okAny = true;
          }
          applied = okAny;
        }
      },
      { action: "cancel", label: "Отмена" }
    ],
    rejectClose: false
  });
  return applied;
}
