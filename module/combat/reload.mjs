import { spendAP } from "./auto-combat/budget.mjs";
import { _buildAmmoModString, _buildAmmoModDetails, _getAmmoSpent } from "../helpers/utils.mjs";
import { getModEffects, effectiveClip } from "./weapon-mods.mjs";
import { chatMode, applyChatMode } from "../helpers/utils.mjs";
import { esc } from "../helpers/html.mjs";
import { WhDialog as Dialog } from "../helpers/dialog.mjs";

export function _getCompatibleAmmo(actor, weapon) {
  const sys        = weapon.system;
  const weaponType = sys.weaponType;
  const weapClass  = sys.weaponClass;
  return actor.items.filter(i => {
    if (i.type !== "ammo") return false;
    const aTypes = i.system.weaponTypes || [];
    return aTypes.includes(weaponType) ||
           aTypes.includes(weapClass)  ||
           aTypes.includes("any");
  });
}

export async function _showAmmoSelectDialog(weapon, compatAmmo) {
  return new Promise(resolve => {
    let resolved = false;

    const options = compatAmmo.map(a => {
      const qty  = a.system.quantity || 0;
      const mods = _buildAmmoModString(a.system);
      return `<option value="${esc(a.id)}" ${qty <= 0 ? "disabled" : ""}>
        ${esc(a.name)} (${qty} маг.)${mods ? " — " + esc(mods) : ""}
      </option>`;
    }).join("");

    new Dialog({
      title: `Перезарядка: ${weapon.name}`,
      content: `
        <div style="padding:8px;">
          <div style="font-size:0.88em;font-weight:bold;color:var(--cog-brass-3, #e6c983);
                      margin-bottom:6px;">Выберите боеприпасы:</div>
          <select id="ammo-choice" style="width:100%;padding:4px;
            font-family:inherit;font-size:0.88em;">${options}</select>
          <div id="ammo-preview" class="atk-range-info" style="margin-top:6px;font-size:0.84em;min-height:20px;"></div>
        </div>`,
      buttons: {
        reload: {
          icon:  '<i class="fas fa-redo"></i>',
          label: "Зарядить",
          callback: html => {
            if (!resolved) {
              resolved = true;
              const id = html.find("#ammo-choice").val();
              resolve(compatAmmo.find(a => a.id === id) || null);
            }
          }
        },
        cancel: {
          label: "Отмена",
          callback: () => { if (!resolved) { resolved = true; resolve(null); } }
        }
      },
      default: "reload",
      render: html => {
        const preview   = html.find("#ammo-preview");
        const doPreview = () => {
          const id   = html.find("#ammo-choice").val();
          const ammo = compatAmmo.find(a => a.id === id);
          if (!ammo) { preview.html(""); return; }
          preview.html(_buildAmmoModDetails(ammo.system) || "<em>Нет описания.</em>");
        };
        html.find("#ammo-choice").on("change", doPreview);
        doPreview();
      },
      close: () => { if (!resolved) { resolved = true; resolve(null); } }
    }, { classes: ["warhammer-dbc", "dialog", "wh-ammo-dialog"], width: 420 }).render(true);
  });
}

export async function _reloadWeapon(actor, weapon) {
  const sys    = weapon.system;
  const modFx  = getModEffects(actor, weapon);
  const loadedAmmoId = sys.loadedAmmoId;
  const loadedAmmo = loadedAmmoId ? (actor.items?.get?.(loadedAmmoId) || null) : null;
  const maxMag = effectiveClip(weapon, modFx, loadedAmmo);
  if (maxMag <= 0) {
    ui.notifications.info(`${weapon.name}: не использует магазины.`);
    return false;
  }
  const isLoadedInfinite = Boolean(loadedAmmo?.system?.clipInfinite);
  const curMag = sys.magazineCur || 0;
  const needed = isLoadedInfinite ? 0 : (maxMag - curMag);

  const compatAmmo = _getCompatibleAmmo(actor, weapon);
  if (!compatAmmo.length) {
    ui.notifications.warn(`Нет подходящих боеприпасов для ${weapon.name}!`);
    return false;
  }

  const availableAmmo = compatAmmo.filter(a => (a.system.quantity || 0) > 0);
  if (!availableAmmo.length) {
    ui.notifications.warn(`${weapon.name}: нет доступных боеприпасов в запасе!`);
    return false;
  }

  const selectableAmmo = needed <= 0 ? availableAmmo.filter(a => a.id !== loadedAmmoId) : availableAmmo;
  if (needed <= 0 && !selectableAmmo.length) {
    ui.notifications.info(isLoadedInfinite
      ? `${weapon.name}: заряжен бесконечный боезапас (${loadedAmmo.name}), перезарядка не требуется.`
      : `${weapon.name}: магазин уже полон (${curMag}/${maxMag}).`);
    return false;
  }

  let preferredAmmo = (needed > 0 && loadedAmmoId)
    ? compatAmmo.find(a => a.id === loadedAmmoId && (a.system.quantity || 0) > 0)
    : null;

  if (!preferredAmmo && selectableAmmo.length === 1) {
    preferredAmmo = selectableAmmo[0];
  }

  if (!preferredAmmo) {
    preferredAmmo = await _showAmmoSelectDialog(weapon, needed <= 0 ? compatAmmo.filter(a => a.id !== loadedAmmoId) : compatAmmo);
    if (!preferredAmmo) return false;
  }
  if (needed <= 0 && preferredAmmo.id === loadedAmmoId) {
    ui.notifications.info(`${weapon.name}: этот тип боеприпасов уже полностью заряжен (${curMag}/${maxMag}).`);
    return false;
  }

  const ammoSys = preferredAmmo.system;
  const ammoQty = ammoSys.quantity || 0;

  if (ammoQty <= 0) {
    ui.notifications.warn(`${preferredAmmo.name}: нет боеприпасов!`);
    return false;
  }

  // По правилам системы: 1 предмет-боеприпас = 1 полный магазин. Перезарядка
  // вставляет свежий магазин (учитывая clipSet/clipMult/clipMod выбранных боеприпасов и модов).
  const effMaxForAmmo = effectiveClip(weapon, modFx, preferredAmmo) || maxMag;
  const newMag = effMaxForAmmo;
  const newQty = ammoQty - 1;

  if (typeof actor.updateEmbeddedDocuments === "function" && weapon.id && preferredAmmo.id) {
    await actor.updateEmbeddedDocuments("Item", [
      { _id: weapon.id, "system.magazineCur": newMag, "system.loadedAmmoId": preferredAmmo.id },
      { _id: preferredAmmo.id, "system.quantity": newQty }
    ]);
  } else {
    await weapon.update({ "system.magazineCur": newMag, "system.loadedAmmoId": preferredAmmo.id });
    await preferredAmmo.update({ "system.quantity": newQty });
  }

  await spendAP(actor, 1);
  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `
      <div class="wh-roll-result">
        <div class="roll-header">Перезарядка — ${esc(weapon.name)}</div>
        <div class="roll-damage-meta">
          Боеприпасы: <b>${esc(preferredAmmo.name)}</b>
        </div>
        <div class="roll-outcome">
          <span class="roll-success">
            Вставлен магазин · Заряд <b>${ammoSys.clipInfinite ? "∞ (бесконечный)" : `${newMag}/${effMaxForAmmo}`}</b> · В запасе: <b>${newQty}</b> маг.
          </span>
        </div>
        ${newQty === 0
          ? `<div class="roll-allout-note">Боеприпасы <b>${esc(preferredAmmo.name)}</b> закончились!</div>`
          : ""}
      </div>`
  }, chatMode()));
  return true;
}