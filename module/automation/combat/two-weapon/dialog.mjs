// module/automation/combat/two-weapon/dialog.mjs
// Диалог парной атаки (Foundry v13/v14 DialogV2) и выполнение бросков каждой руки
// с фильтрацией `tCtx.hit` по `h.rof`, учётом `modFx.singleShotMod` и проверкой прав `canEditActor`.

import {
  esc,
  formatSigned,
  evaluateDice,
  postChatCard
} from "../../core/utils.mjs";
import { canEditActor } from "../../core/actor-access.mjs";
import {
  evalD100Test,
  isMeleeWeapon,
  isThrownWeapon
} from "../../core/rules-math.mjs";
import { MELEE_STANCES } from "../../../constants/combat.mjs";
import { talentAttackContext } from "../../../constants/talent-mechanics.mjs";
import { getCommandModifiers } from "../../../combat/command.mjs";
import { _executeAttackRoll } from "../../../combat/attack.mjs";
import { getModEffects, mergeWeaponPropEntries, effectiveRange, effectiveRoF } from "../../../combat/weapon-mods.mjs";
import { resolveWeaponPropsList, aggregateAuto } from "../../../combat/weapon-properties.mjs";
import { computeAimBonus, computeTargetAttackModifiers } from "../../../combat/target-modifiers.mjs";
import { vehicleTargetAttackMods } from "../../../combat/vehicle-defense.mjs";
import {
  calcTwoWeaponPenalty,
  reloadActionCost,
  collectTwoWeaponPairs,
  validateRangedAttackReady,
  computeTwoWeaponAttackThreshold
} from "./rules.mjs";

/** Выполнить одну из парных атак через _executeAttackRoll системы или фоллбэк-карточку. */
async function runSingleHandAttack(actor, weapon, handPenalty, extraMod, handLabel) {
  if (!canEditActor(actor)) {
    const reason = `Нет прав совершать атаку за «${actor?.name || "Персонаж"}».`;
    globalThis.ui?.notifications?.warn?.(reason);
    return { ok: false, blocked: true, reason };
  }
  if (MELEE_STANCES[actor?.system?.meleeStance || "standard"]?.noAttack) {
    const reason = `${actor.name}: в Защитной стойке нельзя совершать парную атаку.`;
    globalThis.ui?.notifications?.warn?.(reason);
    return { ok: false, blocked: true, reason };
  }
  const ready = validateRangedAttackReady(weapon);
  if (!ready.ok) {
    globalThis.ui?.notifications?.warn?.(ready.reason);
    return { ok: false, blocked: true, reason: ready.reason };
  }

  let modAttackMod;
  let singleShotMod = 0;
  let wpAttackMod = 0;
  let wp = {};
  let modFx = {};
  let loadedAmmo = null;
  let talentMod = 0;
  let commandBonus = 0;
  const isMelee = isMeleeWeapon(weapon);
  const isThrown = isThrownWeapon(weapon);
  let rofMode = isMelee ? "melee" : (isThrown ? "throw" : "single");

  try {
    modFx = getModEffects(actor, weapon);
    const ammoId = weapon?.system?.loadedAmmoId;
    if (!isMelee && ammoId) {
      loadedAmmo = typeof actor?.items?.get === "function"
        ? actor.items.get(ammoId)
        : [...(actor?.items || [])].find(i => i?.id === ammoId) || null;
    }
    if (!isMelee && !isThrown) {
      const effRof = effectiveRoF(weapon, modFx, loadedAmmo);
      rofMode = effRof.single > 0 ? "single" : effRof.semi > 0 ? "semi" : effRof.full > 0 ? "full" : "single";
    }
    modAttackMod = Number(modFx?.attackMod) || 0;
    if (rofMode === "single") singleShotMod = Number(modFx?.singleShotMod) || 0;
    else if (rofMode === "semi") modAttackMod += Number(modFx?.semiMod) || 0;
    else if (rofMode === "full") modAttackMod += Number(modFx?.fullMod) || 0;
    const merged = mergeWeaponPropEntries(weapon, modFx, loadedAmmo);
    wp = aggregateAuto(resolveWeaponPropsList(merged));
    wpAttackMod = Number(wp?.attackMod) || 0;
  } catch {
    // Фоллбэк без Foundry global (foundry.utils.deepClone)
  }

  let rangeMod = 0;
  let shortRange = false;
  let pointBlank = false;
  let targetMod = 0;
  let helpless = false;
  let aimBonus = 0;
  let aimed = false;
  try {
    const tgt = [...(globalThis.game?.user?.targets ?? [])][0] || null;
    const tgtActor = tgt?.actor ?? null;
    if (!isMelee && tgt && globalThis.canvas?.grid?.measurePath) {
      const myTok = actor.token?.object || actor.getActiveTokens?.()[0] || null;
      if (myTok?.center && tgt.center) {
        const measured = globalThis.canvas.grid.measurePath([myTok.center, tgt.center]);
        const dist = Number(measured?.distance) || 0;
        const maxRng = Number(effectiveRange(actor, weapon, modFx)?.eff) || 0;
        if (dist > 0 && maxRng > 0) {
          if (dist <= 3) { pointBlank = true; shortRange = true; rangeMod = 30; }
          else if (dist <= maxRng / 2) { shortRange = true; rangeMod = 10; }
          else if (dist <= maxRng) { rangeMod = 0; }
          else if (dist <= maxRng * 2) { rangeMod = -10; }
          else if (dist <= maxRng * 3) { rangeMod = -30; }
          else { rangeMod = -30; }
        }
      }
    }
    const isLaser = !isMelee && (weapon?.system?.weaponType === "laser" || weapon?.system?.weaponType === "las");
    const vehDef = tgtActor?.type === "vehicle"
      ? vehicleTargetAttackMods(tgtActor, { isMelee, isPointBlank: pointBlank, isLaser })
      : null;
    const tgtMods = computeTargetAttackModifiers(tgtActor, { isMelee, pointBlank, wp, vehDef, aiming:actor?.system?.aiming });
    targetMod = Number(tgtMods?.totalMod) || 0;
    helpless = Boolean(tgtMods?.helpless);
    const curAim = actor?.system?.aiming || "none";
    const aimBlocked = Boolean(wp.noAim || (vehDef?.blockAim && !pointBlank));
    if (curAim !== "none" && !aimBlocked) {
      const aimExtra = (tgtMods.prism ? 0 : (Number(modFx?.aimMod) || 0)) + (Number(loadedAmmo?.system?.aimMod) || 0);
      aimBonus = computeAimBonus(curAim, wp, rofMode, { blocked: false, extraAimMod: aimExtra });
      aimed = true;
      if (typeof actor.update === "function") await actor.update({ "system.aiming": "none" });
    }
  } catch {
    // Фоллбэк без сцены / Foundry globals
  }

  try {
    const tCtx = talentAttackContext(actor, weapon, { isMelee });
    for (const h of (tCtx?.hit || [])) {
      if (h?.auto && (!h.rof || h.rof.includes(rofMode)) && Number.isFinite(Number(h.mod))) {
        talentMod += Number(h.mod);
      }
    }
  } catch {
    // Фоллбэк без провайдеров
  }
  try {
    const cmd = getCommandModifiers(actor, { kind: "attack", isMelee });
    commandBonus = Number(cmd?.bonus) || 0;
  } catch {
    // Вне Foundry
  }

  const calc = computeTwoWeaponAttackThreshold(actor, weapon, handPenalty, extraMod, {
    rofMode,
    modAttackMod,
    singleShotMod,
    wpAttackMod,
    talentMod,
    commandBonus,
    aimBonus,
    rangeMod,
    targetMod
  });

  if (typeof _executeAttackRoll === "function" && typeof globalThis.Roll === "function") {
    await _executeAttackRoll(actor, weapon, calc.charKey, calc.threshold, calc.rofMode, null, {
      shortRange,
      pointBlank,
      helpless,
      aimed,
      attackNote: `Бой двумя оружиями (${handLabel}): ${formatSigned(handPenalty)}${extraMod ? `, доп. ${formatSigned(extraMod)}` : ""}`
    });
    return { ok: true, usedSystem: true, threshold: calc.threshold, calc };
  }

  const dice = await evaluateDice("1d100");
  const test = evalD100Test(dice.total, calc.threshold);
  await postChatCard({
    actor,
    title: `⚔ Парная атака (${handLabel}) — ${weapon.name}`,
    subtitle: `${calc.charKey.toUpperCase()} ${esc(calc.statTotal)} · парное ${esc(formatSigned(handPenalty))} → Порог <b>${esc(calc.threshold)}</b>`,
    lines: [
      `Бросок: <b>${esc(dice.total)}</b> — ${test.success
        ? `<span class="roll-success">Попадание (${esc(test.deg)} СУ)</span>`
        : `<span class="roll-failure">Промах (${esc(test.deg)} СП)</span>`}`
    ],
    rolls: [dice.roll],
    cls: "wda-twf-card"
  });
  return { ok: true, usedSystem: false, threshold: calc.threshold, roll: dice.total, test, calc };
}

/** Открыть чистый DialogV2 выбора пары оружия для Two-Weapon Fighting и выполнить оба броска. */
export async function openTwoWeaponDialog(actor) {
  if (!actor) return null;
  if (!canEditActor(actor)) {
    globalThis.ui?.notifications?.warn?.(`Нет прав совершать парную атаку за «${actor.name || "Персонаж"}».`);
    return null;
  }
  if (MELEE_STANCES[actor.system?.meleeStance || "standard"]?.noAttack) {
    globalThis.ui?.notifications?.warn?.(
      `${actor.name}: в Защитной стойке нельзя совершать парную атаку двумя руками.`
    );
    return null;
  }
  const DialogV2 = globalThis.foundry?.applications?.api?.DialogV2;
  if (!DialogV2) {
    globalThis.ui?.notifications?.warn?.("DialogV2 недоступен в текущей среде.");
    return null;
  }

  const collected = collectTwoWeaponPairs(actor);
  const weapons = collected.oneHanded;
  if (weapons.length < 2) {
    globalThis.ui?.notifications?.warn?.(
      `${actor.name}: для боя двумя оружиями нужно минимум 2 экипированных одноручных оружия.`
    );
    return null;
  }

  const makeOptions = (selectedId) => weapons
    .map(w => `<option value="${esc(w.id)}" ${w.id === selectedId ? "selected" : ""}>${esc(w.name)} (${esc(w.system?.weaponClass || "melee")})</option>`)
    .join("");

  const renderSummaryHtml = (mainW, offW) => {
    if (!mainW || !offW || mainW.id === offW.id) {
      return `<div class="wda-twf-warn">Выберите два разных оружия для основной и неосновной руки.</div>`;
    }
    const pen = calcTwoWeaponPenalty(actor, mainW, offW);
    const mainRld = reloadActionCost(mainW, actor);
    const offRld = reloadActionCost(offW, actor);
    const mainReady = validateRangedAttackReady(mainW);
    const offReady = validateRangedAttackReady(offW);
    const talentsLine = pen.matchedTalents.length
      ? pen.matchedTalents.map(t => `<span class="wda-tag">${esc(t)}</span>`).join(" ")
      : `<span class="wda-muted">Нет профильных талантов</span>`;
    const warnNotes = [
      ...pen.notes,
      ...(!mainReady.ok ? [mainReady.reason] : []),
      ...(!offReady.ok ? [offReady.reason] : [])
    ];
    const notesLine = warnNotes.length
      ? `<div class="wda-twf-note">${warnNotes.map(n => esc(n)).join("<br>")}</div>`
      : "";
    return `
      <div class="wda-twf-stats">
        <div>Основная рука: <b>${esc(formatSigned(pen.mainHandPenalty))}</b>${mainRld.raw ? ` · Перезарядка: ${esc(mainRld.effectiveLabel)}` : ""}</div>
        <div>Неосновная рука: <b>${esc(formatSigned(pen.offHandPenalty))}</b>${offRld.raw ? ` · Перезарядка: ${esc(offRld.effectiveLabel)}` : ""}</div>
        <div class="wda-twf-talents">Таланты: ${talentsLine}</div>
        ${notesLine}
      </div>`;
  };

  const initMain = weapons.find(w => w.id === collected.defaultMainId) || weapons[0];
  const initOff = weapons.find(w => w.id === collected.defaultOffId) || weapons[1];

  const content = `
    <div class="wda-twf-form">
      <div class="wda-field">
        <label for="wda-twf-main">Основная рука</label>
        <select id="wda-twf-main" name="mainWeapon">${makeOptions(initMain?.id)}</select>
      </div>
      <div class="wda-field">
        <label for="wda-twf-off">Неосновная рука</label>
        <select id="wda-twf-off" name="offWeapon">${makeOptions(initOff?.id)}</select>
      </div>
      <div class="wda-field">
        <label for="wda-twf-mod">Доп. модификатор (±)</label>
        <input id="wda-twf-mod" name="extraMod" type="number" value="0" step="5"/>
      </div>
      <div id="wda-twf-preview">${renderSummaryHtml(initMain, initOff)}</div>
    </div>`;

  return DialogV2.wait({
    window: { title: `⚔ Бой двумя оружиями — ${actor.name}` },
    classes: ["warhammer-dbc", "dialog", "wda-dialog", "wda-twf-dialog"],
    position: { width: 420 },
    content,
    render: (_ev, dialog) => {
      const root = dialog?.element;
      if (!root) return;
      const selMain = root.querySelector("#wda-twf-main");
      const selOff = root.querySelector("#wda-twf-off");
      const preview = root.querySelector("#wda-twf-preview");
      const updatePreview = () => {
        const m = weapons.find(w => w.id === selMain?.value);
        const o = weapons.find(w => w.id === selOff?.value);
        if (preview) preview.innerHTML = renderSummaryHtml(m, o);
      };
      selMain?.addEventListener("change", updatePreview);
      selOff?.addEventListener("change", updatePreview);
    },
    buttons: [
      {
        action: "attack",
        icon: "fas fa-swords",
        label: "Атаковать двумя руками",
        default: true,
        callback: async (_ev, btn) => {
          const form = btn.form;
          const mainId = form?.querySelector("#wda-twf-main")?.value;
          const offId = form?.querySelector("#wda-twf-off")?.value;
          const extraMod = parseInt(form?.querySelector("#wda-twf-mod")?.value || "0", 10) || 0;
          const mainW = weapons.find(w => w.id === mainId);
          const offW = weapons.find(w => w.id === offId);
          if (!mainW || !offW || mainW.id === offW.id) {
            globalThis.ui?.notifications?.warn?.("Выберите два разных оружия.");
            return null;
          }
          const pen = calcTwoWeaponPenalty(actor, mainW, offW);
          if (!pen.canCombineAction) {
            globalThis.ui?.notifications?.warn?.(
              `${actor.name}: без таланта Two-Weapon Wielder нельзя объединять атаки двумя руками в одно действие.`
            );
            return { ok: false, blocked: true, reason: "no-tww", penalty: pen };
          }
          const r1 = await runSingleHandAttack(actor, mainW, pen.mainHandPenalty, extraMod, "Основная рука");
          const r2 = await runSingleHandAttack(actor, offW, pen.offHandPenalty, extraMod, "Неосновная рука");
          return { penalty: pen, mainResult: r1, offResult: r2 };
        }
      },
      { action: "cancel", label: "Отмена" }
    ],
    rejectClose: false
  });
}
