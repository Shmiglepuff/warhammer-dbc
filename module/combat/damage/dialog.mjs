import { activeWychTalent } from "../../elite/wych.mjs";
// module/combat/damage/dialog.mjs
// Диалог выбора цели и предпросмотра поглощения урона (мульти-таргет или Shift+клик).

import { DAMAGE_TYPES } from "../../constants/items.mjs";
import { esc } from "../../helpers/html.mjs";
import { totalAblativeWounds } from "../../automation/combat/ablative/layers.mjs";
import { calculateDamageAbsorption } from "./absorption.mjs";
import { applyDamageToToken, damageCandidates } from "./relay.mjs";

const getDialogV2 = () => globalThis.foundry?.applications?.api?.DialogV2;

const HIT_LOCATIONS = [
  "Голова", "Торс", "П. Рука", "Л. Рука", "П. Нога", "Л. Нога",
  "Сочленение / Шея", "Глаз (Голова)"
];

function collectPropTags(d) {
  const tags = [];
  if (d.melta) tags.push("Мельта");
  if (d.lance) tags.push("Лэнс");
  if (Number(d.felling) > 0) tags.push(`Felling (${d.felling})`);
  if (d.warpSoak) tags.push("Варп-урон");
  if (d.unsoakable) tags.push("Непоглощаемый");
  if (d.ignoreArmor) tags.push("Игнор брони");
  if (d.primitive) tags.push("Примитивное");
  if (d.sanctified) tags.push("Освящённое");
  if (d.force) tags.push("Психосиловое");
  if (d.powerField) tags.push("Силовое поле");
  if (d.extreme) tags.push("Экстремальный");
  if (d.helpless) tags.push("Беспомощен ×2");
  if (d.blastHit) tags.push("Взрыв");
  return tags;
}

function activeShieldRatingOf(actor) {
  const sh = actor?.items?.find?.(i =>
    (i.type === "forcefield" && i.system?.equipped && i.system?.status === "active")
    || ((i.type === "implant" || i.type === "cybernetic")
        && Boolean(typeof i.getFlag === "function" ? i.getFlag("warhammer-dbc", "installed") : i.flags?.["warhammer-dbc"]?.installed)
        && i.system?.shield?.status === "active")
  );
  if (!sh) return null;
  const isImp = sh.type === "implant" || sh.type === "cybernetic";
  const rating = isImp ? (sh.system?.shield?.currentRating ?? 0) : (sh.system?.currentRating ?? 0);
  return { name: sh.name, rating };
}

function renderPreviewHtml(token, dmgData) {
  const actor = token?.actor ?? token?.document?.actor ?? null;
  if (!actor) return `<div class="whd-prev-empty">Нет данных актора цели.</div>`;
  const sys = actor.system || {};

  if (actor.type === "vehicle") {
    const structCur = sys.structure?.value ?? 0;
    const structMax = sys.derived?.structureMax ?? sys.structure?.max ?? 0;
    const arm = sys.derived?.armour || sys.armour || {};
    return `
      <div class="whd-prev-grid">
        <div><span>СТРУКТУРА</span><b>${esc(structCur)} / ${esc(structMax)}</b></div>
        <div><span>БРОНЯ Л/Б/К</span><b>${esc(arm.front ?? 0)} / ${esc(arm.side ?? 0)} / ${esc(arm.rear ?? 0)}</b></div>
        <div><span>УРОН / PEN</span><b>${esc(dmgData.rawDamage)} / ${esc(dmgData.penetration ?? 0)}</b></div>
      </div>
      <div class="whd-prev-note">Сторона попадания определяется автоматически по вектору атаки (или вручную).</div>`;
  }

  if (actor.type === "horde") {
    const mag = sys.magnitude?.value ?? 0;
    const magMax = sys.magnitude?.start ?? sys.magnitude?.max ?? 0;
    return `
      <div class="whd-prev-grid">
        <div><span>МАСШТАБ</span><b>${esc(mag)} / ${esc(magMax)}</b></div>
        <div><span>УРОН / PEN</span><b>${esc(dmgData.rawDamage)} / ${esc(dmgData.penetration ?? 0)}</b></div>
      </div>`;
  }

  const calc = calculateDamageAbsorption(actor, dmgData);
  const wCur = sys.wounds?.value ?? 0;
  const wMax = sys.wounds?.max ?? 0;
  const wCrit = sys.wounds?.critical ?? 0;
  const abl = totalAblativeWounds(actor);
  const sh = activeShieldRatingOf(actor);
  const afterW = Math.max(0, wCur - calc.netDamage);
  const overCrit = Math.max(0, calc.netDamage - wCur);

  const extraBits = [];
  if (sh) extraBits.push(`⚡ Щит «${esc(sh.name)}» (${esc(sh.rating)}) — сработает до поглощения`);
  if (abl > 0) extraBits.push(`🛡 Аблативные раны: ${esc(abl)} (поглотят до ${esc(Math.min(abl, calc.netDamage))})`);
  if (calc.armorNotes?.length) extraBits.push(...calc.armorNotes.slice(0, 3).map(n => esc(n)));

  return `
    <div class="whd-prev-grid">
      <div><span>РАНЫ ЦЕЛИ</span><b>${esc(wCur)} / ${esc(wMax)}${wCrit ? ` <em>(крит ${esc(wCrit)})</em>` : ""}</b></div>
      <div><span>БРОНЯ − PEN</span><b>${esc(calc.armorAP)} − ${esc(calc.effectivePenetration)} = ${esc(calc.effArmorAP)}</b></div>
      <div><span>ПОГЛОЩЕНИЕ</span><b>${esc(calc.totalAbsorption)} <em>(T.b ${esc(calc.tb)})</em></b></div>
      <div class="is-net ${calc.netDamage > 0 ? "is-hit" : "is-soak"}">
        <span>ОЖИДАЕМЫЙ УРОН</span>
        <b>${esc(calc.netDamage)} ${calc.netDamage > 0 ? (overCrit > 0 ? `(крит +${esc(overCrit)})` : `→ ${esc(afterW)}/${esc(wMax)}`) : "(поглощён)"}</b>
      </div>
    </div>
    ${extraBits.length ? `<div class="whd-prev-notes">${extraBits.map(b => `<div>${b}</div>`).join("")}</div>` : ""}`;
}

export async function showApplyDamageDialog(damageData, { targets: storedTargets = [], attackMessageId = "", forceDialog = false, applyHit = applyDamageToToken } = {}) {
  const candidates = damageCandidates(storedTargets);

  if (candidates.length === 0) {
    ui.notifications.warn("⚠️ Выберите или отметьте токен цели!");
    return false;
  }

  // Один токен (и без Shift-превью) — применяем в 1 клик без лишнего модального окна
  if (candidates.length === 1 && !forceDialog) {
    return Boolean(await applyHit(candidates[0], damageData, { attackMessageId }));
  }

  const baseLoc = String(damageData.hitLocation || "Торс");
  const locList = HIT_LOCATIONS.includes(baseLoc) ? HIT_LOCATIONS : [baseLoc, ...HIT_LOCATIONS];
  const options = candidates.map((t, i) => {
    const name = t.name ?? t.document?.name ?? `Токен ${i}`;
    const a = t.actor ?? t.document?.actor;
    const wStr = a?.system?.wounds ? ` (${a.system.wounds.value ?? 0}/${a.system.wounds.max ?? 0} ран)` : "";
    return `<option value="${i}">${esc(name + wStr)}</option>`;
  }).join("");
  const locOptions = locList.map(loc =>
    `<option value="${esc(loc)}"${loc === baseLoc ? " selected" : ""}>${esc(loc)}</option>`
  ).join("");
  const propTags = collectPropTags(damageData);
  const typeLabel = DAMAGE_TYPES[damageData.damageType] || damageData.damageType;

  const buildEffectiveData = (root) => {
    const loc = root?.querySelector("#dmg-loc")?.value || baseLoc;
    const pen = Math.max(0, parseInt(root?.querySelector("#dmg-pen")?.value ?? damageData.penetration ?? 0, 10) || 0);
    const cov = Math.max(0, parseInt(root?.querySelector("#dmg-cover")?.value ?? damageData.cover ?? 0, 10) || 0);
    const hidden = root?.querySelector("#dmg-unseen")?.checked;
    return { ...damageData, hitLocation: loc, penetration: pen, cover: cov, ...(hidden == null ? {} : { attackVisible: !hidden }) };
  };

  let applied = false;
  const buttons = [
    {
      action: "apply",
      icon: "fas fa-heart-broken",
      label: "Применить",
      default: true,
      callback: async (_ev, btn, dlg) => {
        const root = dlg?.element || btn?.form;
        const idx = parseInt(root?.querySelector("#dmg-target")?.value, 10) || 0;
        const effData = buildEffectiveData(root);
        applied = Boolean(await applyHit(candidates[idx], effData, { attackMessageId }));
      }
    }
  ];
  if (candidates.length > 1) {
    buttons.push({
      action: "all",
      icon: "fas fa-users",
      label: `Всем (${candidates.length})`,
      callback: async (_ev, btn, dlg) => {
        const root = dlg?.element || btn?.form;
        const effData = buildEffectiveData(root);
        let okAny = false;
        for (const token of candidates) {
          if (await applyHit(token, effData, { attackMessageId })) okAny = true;
        }
        applied = okAny;
      }
    });
  }
  buttons.push({ action: "cancel", label: "Отмена" });

  await getDialogV2().wait({
    window: { title: candidates.length > 1 ? "Применить урон к цели..." : "Предпросмотр и применение урона", icon: "fa-solid fa-burst" },
    classes: ["warhammer-dbc", "wh-cog", "wh-holo", "dialog", "wh-damage-dialog"],
    position: { width: 420 },
    content: `
      <div class="whd-wrap">
        <div class="whd-head">
          <span class="whd-raw">Урон <b>${esc(damageData.rawDamage)}</b></span>
          <span class="whd-type">${esc(typeLabel)}</span>
          ${damageData.weaponName ? `<span class="whd-wpn">${esc(damageData.weaponName)}</span>` : ""}
        </div>
        ${propTags.length ? `<div class="whd-props">${propTags.map(t => `<span>${esc(t)}</span>`).join("")}</div>` : ""}
        <label class="whd-field">
          <span>Цель</span>
          <select id="dmg-target" name="target">${options}</select>
        </label>
        <div class="whd-overrides">
          <label class="whd-field">
            <span>Зона попадания</span>
            <select id="dmg-loc" name="hitLocation">${locOptions}</select>
          </label>
          <label class="whd-field">
            <span>Пробитие</span>
            <input id="dmg-pen" name="penetration" type="number" min="0" value="${esc(Number(damageData.penetration) || 0)}"/>
          </label>
          <label class="whd-field">
            <span>Укрытие (+AP)</span>
            <input id="dmg-cover" name="cover" type="number" min="0" value="${esc(Number(damageData.cover) || 0)}"/>
          </label>
        </div>
        ${candidates.some(t => activeWychTalent(t.actor ?? t.document?.actor, "Superagility")) ?
          `<label><input id="dmg-unseen" type="checkbox" ${damageData.attackVisible === false ? "checked" : ""}/> Цель не видит атаку (без снижения урона от Сверхловкости)</label>` : ""}
        <div id="dmg-preview" class="whd-preview">${renderPreviewHtml(candidates[0], damageData)}</div>
      </div>`,
    render: (_ev, dlg) => {
      const root = dlg?.element;
      if (!root) return;
      const updatePreview = () => {
        const idx = parseInt(root.querySelector("#dmg-target")?.value, 10) || 0;
        const box = root.querySelector("#dmg-preview");
        if (box) box.innerHTML = renderPreviewHtml(candidates[idx], buildEffectiveData(root));
      };
      root.querySelector("#dmg-unseen")?.addEventListener("change", updatePreview);
      root.querySelector("#dmg-target")?.addEventListener("change", updatePreview);
      root.querySelector("#dmg-loc")?.addEventListener("change", updatePreview);
      root.querySelector("#dmg-pen")?.addEventListener("input", updatePreview);
      root.querySelector("#dmg-cover")?.addEventListener("input", updatePreview);
    },
    buttons,
    rejectClose: false
  });
  return applied;
}
