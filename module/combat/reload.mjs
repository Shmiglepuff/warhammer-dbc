import { _buildAmmoModString, _buildAmmoModDetails, _getAmmoSpent } from "../helpers/utils.mjs";
import { getModEffects } from "./weapon-mods.mjs";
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
      return `<option value="${a.id}" ${qty <= 0 ? "disabled" : ""}>
        ${a.name} (${qty} маг.)${mods ? " — " + mods : ""}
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
  const maxMag = Math.max(0, Math.round((sys.magazineMax || 0) * (modFx.clipMult || 1)) + (modFx.clipMod || 0));
  const curMag = sys.magazineCur || 0;
  const needed = maxMag - curMag;

  const compatAmmo = _getCompatibleAmmo(actor, weapon);
  if (needed <= 0 && compatAmmo.length <= 1) {
    ui.notifications.info(`${weapon.name}: магазин уже полон (${curMag}/${maxMag}).`);
    return;
  }

  if (!compatAmmo.length) {
    ui.notifications.warn(`Нет подходящих боеприпасов для ${weapon.name}!`);
    return;
  }

  const loadedAmmoId = sys.loadedAmmoId;
  let preferredAmmo  = (needed > 0 && loadedAmmoId)
    ? compatAmmo.find(a => a.id === loadedAmmoId)
    : null;

  if (!preferredAmmo && compatAmmo.length === 1) {
    preferredAmmo = compatAmmo[0];
  }

  if (!preferredAmmo) {
    preferredAmmo = await _showAmmoSelectDialog(weapon, compatAmmo);
    if (!preferredAmmo) return;
  }

  const ammoSys = preferredAmmo.system;
  const ammoQty = ammoSys.quantity || 0;

  if (ammoQty <= 0) {
    ui.notifications.warn(`${preferredAmmo.name}: нет боеприпасов!`);
    return;
  }

  // По правилам системы: 1 предмет-боеприпас = 1 полный магазин. Перезарядка
  // вставляет свежий магазин (заполняет до максимума) и тратит 1 единицу запаса.
  const newMag = maxMag;
  const newQty = ammoQty - 1;

  await weapon.update({
    "system.magazineCur":  newMag,
    "system.loadedAmmoId": preferredAmmo.id
  });
  await preferredAmmo.update({ "system.quantity": newQty });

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
            Вставлен магазин · Заряд <b>${newMag}/${maxMag}</b> · В запасе: <b>${newQty}</b> маг.
          </span>
        </div>
        ${newQty === 0
          ? `<div class="roll-allout-note">Боеприпасы <b>${esc(preferredAmmo.name)}</b> закончились!</div>`
          : ""}
      </div>`
  }, chatMode()));
}