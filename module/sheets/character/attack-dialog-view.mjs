import { myrmidonShot } from "../../elite/passive-rules.mjs";
// module/sheets/character/attack-dialog-view.mjs
// Отрисовка HTML-контента диалога атаки (все пользовательские строки экранируются через esc).

import { CHARACTERISTICS } from "../../constants/characteristics.mjs";
import { MELEE_TECHNIQUES, GRIPS, gripShortEffect } from "../../constants/combat.mjs";
import { WEAPON_CLASSES } from "../../constants/items.mjs";
import { rollIcon } from "../../constants/roll-icons.mjs";
import { WEAPON_PROPERTIES } from "../../constants/weapon-properties.mjs";
import { _buildAmmoModString } from "../../helpers/utils.mjs";
import { esc } from "../../helpers/html.mjs";
import { resolveHudWeaponIcon } from "../../helpers/hud-icons.mjs";
import { computeAimBonus } from "./attack-calc.mjs";
import { detectWeaponTemplateSpec } from "../../combat/tactical-geometry.mjs";

const sgn = (n) => (n > 0 ? `+${n}` : `${n}`);
const splitLbl = (t) => { const i = t.indexOf(" ("); return i < 0 ? [t, ""] : [t.slice(0, i), t.slice(i + 2, -1)]; };

const fmtCondProp = (p) => {
  const key = typeof p === "string" ? p : p?.key;
  if (!key) return "";
  const def = WEAPON_PROPERTIES[key];
  const lbl = def?.label || key;
  if (typeof p === "string") return lbl;
  const r = p.rating;
  const r2 = p.rating2;
  const hasR = r !== undefined && r !== null && (def?.rating && !(def?.ratingDice && (!r || r === 0)) || (r !== 0 && r !== ""));
  if (!hasR) return lbl;
  const hasR2 = def?.rating2 && r2 !== undefined && r2 !== null && r2 !== 0 && r2 !== "";
  return `${lbl} (${r}${hasR2 ? "/" + r2 : ""})`;
};

const fmtTalLbl = (raw) => {
  const s = String(raw ?? "");
  const idx = s.indexOf(":");
  if (idx <= 0) return `<b>${esc(s)}</b>`;
  return `<b>${esc(s.slice(0, idx).trim())}</b><small>${esc(s.slice(idx + 1).trim())}</small>`;
};

const makeMods = (arr) => arr.map(m => {
  const isAF = m.autofail === true;
  const isChecked = m.autoCheck === true;
  const dispVal = isAF ? "провал" : (m.value >= 0 ? `+${m.value}` : `${m.value}`);
  const note = m.note ? ` [${esc(m.note)}]` : "";
  const vehAttr = m.vehKey ? ` data-veh-key="${esc(m.vehKey)}"` : "";
  const proneAttr = m.proneTgt ? ` data-prone-tgt="1"` : "";
  return `<label class="attack-mod-check${isChecked ? " atk-mod-auto" : ""}">
    <input type="checkbox" class="atk-mod-cb"${vehAttr}${proneAttr}
           data-value="${isAF ? 0 : m.value}" data-label="${esc(m.label)}"
           ${isAF ? 'data-autofail="true"' : ""}
           ${isChecked ? "checked" : ""}/>
    <span>${esc(m.label)} (${dispVal})${note}${isChecked ? " 😓" : ""}</span>
  </label>`;
}).join("");

export function renderAttackDialogContent(m) {
  const {
    actor, item, sys, techniqueOpts, forceMelee, isThrown, isMelee, charKey,
    gripList, primGrip, gripKey, gripDef, atkProfiles, profIdx, atkProfile, attackNote,
    loadedAmmo, ammoSys, wProps, wp, tCtx, wantShortBox, wantMaximal,
    stanceDef, stanceBonus, ammoAtkMod, extraAimMod, currentAiming,
    targets, targetTok, tgtActor, tgtIsVehicle, tgtDeathWorld, vehDef,
    charVal, hasFatigue, fatiguePen, effMagMax, effDmgDisp, effPenDisp,
    rofModes, csMod, aimTargets,
    tgtCond, tgtStance, tgtSize, effTgtSize, tgtHelpless, tgtNimble, tgtNimbleFx, postHoloRawSize,
    commonMods, specificMods, modConds, ammoConds, condModList,
    swiftChk, lightChk, atkRange, rngMult, rngAdd, rangeZones,
    cmdAtk, fortressHatredMods
  } = m;

  const aimHtml = aimTargets.map(t => {
    const pen = t.penalty;
    const lbl = t.value ? `${t.label.replace(/\s*\(.*\)\s*$/, "")} (${pen})` : t.label;
    return `<option value="${esc(t.value)}" data-penalty="${pen}">${esc(lbl)}</option>`;
  }).join("");

  let ammoDialogHtml = "";
  if (!isMelee) {
    const magCur = sys.magazineCur || 0;
    const magMax = effMagMax;
    const magCls = magCur === 0 ? "ammo-empty" : magCur <= Math.ceil(magMax * 0.25) ? "ammo-low" : "";
    const ammoMods = loadedAmmo ? _buildAmmoModString(ammoSys) : "";
    ammoDialogHtml = `
      <div class="atk-ammo-block">
        <span class="atk-ammo-label">${rollIcon("spark","#8fd0ff")}Боеприпасы:</span>
        <span class="atk-ammo-name">${loadedAmmo ? esc(loadedAmmo.name) : "стандартные"}</span>
        ${ammoMods ? `<span class="atk-ammo-mods">(${esc(ammoMods)})</span>` : ""}
        <span class="atk-ammo-mag ${magCls}">Магазин: <b>${magCur}/${magMax}</b></span>
      </div>`;
  }

  const stanceWarn = (isMelee && stanceDef?.noAttack)
    ? `<div class="atk-recharge-warn">${rollIcon("warn","#ffb84d")}Защитная стойка: атаковать нельзя (со щитом — только полным действием, без Натиска).</div>` : "";
  const stanceBonusNote = (isMelee && stanceBonus !== 0)
    ? `<span class="atk-stance-badge">${rollIcon("sword")}Стойка: ${stanceBonus >= 0 ? "+" : ""}${stanceBonus}</span>` : "";
  const ammoBadge = (!isMelee && ammoAtkMod !== 0)
    ? `<span class="atk-ammo-badge">${rollIcon("spark","#8fd0ff")}Боеприпасы: ${ammoAtkMod >= 0 ? "+" : ""}${ammoAtkMod}</span>` : "";

  const condHeading = (modConds.length && ammoConds.length)
    ? `Модификации и боеприпас: ${esc(loadedAmmo?.name || "")}`
    : (ammoConds.length ? `Боеприпас: ${esc(loadedAmmo?.name || "")}` : "Модификации оружия");
  const showCondSrc = modConds.length > 0 && (ammoConds.length > 0 || new Set(modConds.map(c => c.source).filter(Boolean)).size > 1);
  const ammoCondHtml = condModList.length ? `
      <div class="av-ammo-cond">
        <div class="av-sec-lbl">${rollIcon("spark","#8fd0ff")}${condHeading}</div>
        ${condModList.map((c, i) => {
          const parts = [];
          if (c.atk) parts.push(`${c.atk > 0 ? "+" : ""}${c.atk}`);
          if (c.dmg) parts.push(`${c.dmg > 0 ? "+" : ""}${c.dmg} урона`);
          if (c.pen) parts.push(`${c.pen > 0 ? "+" : ""}${c.pen} Проб.`);
          if (c.dmgDice) parts.push(`${c.dmgDice > 0 ? "+" : ""}${c.dmgDice}d10`);
          for (const p of (c.wp || [])) { const s = fmtCondProp(p); if (s) parts.push(s); }
          for (const k of (c.rm || [])) { if (k) parts.push(`−${WEAPON_PROPERTIES[k]?.label || k}`); }
          const val = parts.length ? `<span class="avc-val">${parts.map(esc).join(", ")}</span>` : "";
          const note = c.note ? `<span class="avc-note">${esc(c.note)}</span>` : "";
          const srcPrefix = (showCondSrc && c.source) ? `<small>[${esc(c.source)}]</small> ` : "";
          const isNote = !c.atk && !c.dmg && !c.pen && !c.dmgDice && !(c.wp || []).length && !(c.rm || []).length;
          return isNote
            ? `<div class="avc-row avc-row-note">${srcPrefix}${esc(c.label)} ${note}</div>`
            : `<label class="avc-row"><input type="checkbox" class="atk-ammo-cond"
                 data-idx="${i}" data-atk="${c.atk || 0}"/>
                 <span class="avc-lbl">${srcPrefix}${esc(c.label)}</span> ${val} ${note}</label>`;
        }).join("")}
      </div>` : "";

  const talentHtml = (tCtx.hit.length || tCtx.toggles.length || tCtx.rerolls.length || (tCtx.notes || []).length) ? `
      <div class="av-ammo-cond a3-talents">
        <div class="av-sec-lbl">${rollIcon("crown","#ffd36b")}Таланты и особенности</div>
        ${tCtx.hit.map(h => `<label class="avc-row"><input type="checkbox" class="atk-tal-cb" data-value="${h.mod}"
            data-auto="${h.auto ? 1 : 0}" data-rof="${(h.rof || []).join(",")}" ${h.auto && !h.rof ? "checked" : ""}/>
            <span class="avc-lbl">${fmtTalLbl(h.label)}</span><span class="avc-val ${h.mod < 0 ? "is-neg" : ""}">${h.mod > 0 ? "+" : ""}${h.mod}</span></label>`).join("")}
        ${tCtx.toggles.map(g => `<label class="avc-row"><input type="checkbox" class="atk-tal-toggle" data-key="${esc(g.key)}"/>
            <span class="avc-lbl">${fmtTalLbl(g.label)}</span></label>`).join("")}
        ${(tCtx.notes || []).map(n => `<div class="avc-row avc-row-note">${esc(n)}</div>`).join("")}
        ${tCtx.rerolls.map(r => `<div class="avc-row avc-row-note">Переброс — ${esc(r)}</div>`).join("")}
      </div>` : "";

  const ownedMeleeTechRows = [];
  if (swiftChk?.hasTalent) {
    const sub = swiftChk.balanceOk
      ? "Стандарт./Остор. · 1 поп. за нечётный Успех (до WS.b) · без Cleave/Whirlwind"
      : `Недоступно: Баланс оружия ${swiftChk.balance} (нужен ≥ −1)`;
    ownedMeleeTechRows.push(`<label class="avc-row" data-tooltip="${esc(MELEE_TECHNIQUES.swift.note)}"><input type="checkbox" id="atk-swift" ${swiftChk.balanceOk ? "" : "disabled"}/>
      <span class="avc-lbl"><b>Быстрая Атака (Swift Attack)</b><small>${esc(sub)}</small></span><span class="avc-val is-neg">−10</span></label>`);
  }
  if (lightChk?.hasTalent) {
    const sub = lightChk.balanceOk
      ? "Стандарт./Остор. · 1 поп. за каждый Успех (до WS.b) · без Cleave/Whirlwind"
      : `Недоступно: Баланс оружия ${lightChk.balance} (нужен ≥ 0)`;
    ownedMeleeTechRows.push(`<label class="avc-row" data-tooltip="${esc(MELEE_TECHNIQUES.lightning.note)}"><input type="checkbox" id="atk-lightning" ${lightChk.balanceOk ? "" : "disabled"}/>
      <span class="avc-lbl"><b>Молниеносная Атака (Lightning Attack)</b><small>${esc(sub)}</small></span><span class="avc-val is-neg">−20</span></label>`);
  }
  const techTalentHtml = ownedMeleeTechRows.length ? `
      <div class="av-ammo-cond a3-talents a3-tech-talents">
        <div class="av-sec-lbl">${rollIcon("sword","#ffbf52")}Приёмы талантов</div>
        ${ownedMeleeTechRows.join("")}
      </div>` : "";
  const showFallbackSpecial = isMelee && !techniqueOpts.techniqueLabel && !ownedMeleeTechRows.length && !!game.user?.isGM;

  const fatigueBadge = (hasFatigue && fatiguePen !== 0)
    ? `<span class="atk-fatigue-badge">${rollIcon("warn","#ffb84d")}−10</span>` : "";
  const drugCharMod = actor.system.drugCharMods?.[charKey] ?? 0;
  const drugAtkBadge = drugCharMod !== 0
    ? `<span class="atk-drug-badge" data-tooltip="Уже учтено в пороге">💊 ${drugCharMod > 0 ? "+" : ""}${drugCharMod}</span>` : "";

  const wpDialogList = wProps.map(p => {
    const r = p.def.rating ? ` (${p.rating ?? 0}${p.def.rating2 ? "/" + (p.rating2 ?? 0) : ""})` : "";
    const tip = esc(p.def.desc || "");
    return `<span class="atk-wprop-badge" data-tooltip="${tip}">${esc(p.def.label)}${esc(r)}</span>`;
  }).join("");
  const wpDialogHtml = wProps.length ? `
    <div class="atk-dlg-modifiers">
      <div class="atk-mods-title">${rollIcon("gear","#8fd0ff")}Свойства оружия</div>
      <div class="atk-wprops-list">${wpDialogList}</div>
    </div>` : "";

  const shortRangeHtml = wantShortBox ? `
    <label class="attack-mod-check">
      <input type="checkbox" id="atk-shortrange" class="atk-mod-cb" data-value="${wp.scatter ? 10 : 0}"/>
      <span>${rollIcon("target","#4dffa6")}Короткая дистанция или ближе${wp.meltaShort ? " — Мельта ×2 Проб." : ""}${wp.scatter ? " — Рассеив. +10" : ""}</span>
    </label>
    ${wp.scatter ? `<label class="attack-mod-check">
      <input type="checkbox" id="atk-pointblank"/>
      <span>${rollIcon("target","#ff9d4d")}В упор / в рукопашной — Рассеив. +1d10 урона</span>
    </label>` : ""}` : "";

  const bands = Array.isArray(sys.rangeBands) ? sys.rangeBands : [];
  const bandHtml = bands.length ? `
    <label class="attack-mod-check attack-mod-select">
      <span>${rollIcon("target", "#8fd0ff")}Дистанция</span>
      <select id="atk-band">
        <option value="-1">Обычная — без бонусов</option>
        ${bands.map((b, i) => {
          const bits = [];
          if (b.dice) bits.push(`+${b.dice}d10 урона`);
          if (b.dmg)  bits.push(`+${b.dmg} урона`);
          if (b.pen)  bits.push(`+${b.pen} Проб.`);
          return `<option value="${i}">${esc(b.label)}${bits.length ? " — " + bits.join(", ") : ""}</option>`;
        }).join("")}
      </select>
    </label>` : "";

  const OFF_HINT = {
    chain: "−2 урона, −1 Проб., без Рвущего",
    shock: "как примитивное, −2 урона",
    power: sys.offProfile?.name ? `как «${esc(sys.offProfile.name)}»` : "как примитивное"
  };
  const canOff = ["chain", "shock", "power"].includes(sys.weaponType);
  const offHtml = (isMelee && canOff) ? `
    <label class="attack-mod-check">
      <input type="checkbox" id="atk-weaponoff"/>
      <span>${rollIcon("bolt", "#ff9d4d")}Оружие выключено / подавлено ЭМИ — ${OFF_HINT[sys.weaponType]}</span>
    </label>` : "";

  const maximalHtml = wantMaximal ? `
    <label class="attack-mod-check">
      <input type="checkbox" id="atk-maximal"/>
      <span>${rollIcon("bolt","#ffb84d")}Максимальный режим (+1d10 урона, +2 Проб., Взрыв(2), ×2 расход, Перезарядка)</span>
    </label>` : "";
  const rechargeWarnHtml = (!isMelee && sys.needsRecharge)
    ? `<div class="atk-recharge-warn">${rollIcon("bolt","#6fe6ff")}Оружие на подзарядке — стрельба раз в 2 хода.</div>` : "";
  const emptyMagWarnHtml = (!isMelee && !isThrown && effMagMax > 0 && (Number(sys.magazineCur) || 0) <= 0)
    ? `<div class="atk-recharge-warn">${rollIcon("warn","#ff6b6b")}Магазин пуст (0/${effMagMax}) — сначала перезарядите оружие!</div>` : "";

  const rofPills = rofModes.map((mm, i) => {
    const [title, note] = splitLbl(mm.label);
    const extra = note.replace(/^[+−±-]?\d+\s*,?\s*/, "");
    return `<label class="a3-mode"><input type="radio" name="atk-rof" value="${esc(mm.value)}" data-bonus="${mm.bonus}" data-char="${esc(mm.char || "")}" data-short="${esc(title)}" ${i === 0 ? "checked" : ""}/>`
      + `<span class="a3-mode-t">${esc(title)}${extra ? `<small>${esc(extra)}</small>` : ""}</span><b class="a3-mode-b">${mm.bonus ? sgn(mm.bonus) : "±0"}</b></label>`;
  }).join("");

  const initRofVal = rofModes[0]?.value || (isMelee ? "melee" : "single");
  const aimHalfVal = computeAimBonus("half", wp, initRofVal, { extraAimMod });
  const aimFullVal = computeAimBonus("full", wp, initRofVal, { extraAimMod });
  const aimingPills = (wp.eldarAccurate
    ? [["none", 0, "Нет"], ["half", aimHalfVal, `Полу → Полн. ${sgn(aimHalfVal)}`], ["full", aimFullVal, `Полное ×2 ${sgn(aimFullVal)}`]]
    : [["none", 0, "Нет"], ["half", aimHalfVal, `Полу ${sgn(aimHalfVal)}`], ["full", aimFullVal, `Полное ${sgn(aimFullVal)}`]]
  ).map(([v, bon, lbl]) => {
    const blocked = vehDef.blockAim && v !== "none";
    const checked = vehDef.blockAim ? (v === "none") : (currentAiming === v);
    return `<label class="a3-seg-i"${blocked ? ' data-tooltip="Поле цели блокирует Прицеливание (кроме дистанции «в упор»)"' : ""}><input type="radio" name="atk-aiming" value="${v}" data-bonus="${bon}" ${checked ? "checked" : ""} ${blocked ? "disabled" : ""}/><span>${esc(lbl)}</span></label>`;
  }).join("");

  const gripSwitchHtml = (isMelee && gripList.length > 1)
    ? `<div class="a3-switch-row" data-switch="grip"><span class="a3-switch-lbl">Хват</span><div class="a3-switch-pills">${gripList.map(gk => {
        const gDef = GRIPS[gk];
        const eff = gripShortEffect(gk, gk !== primGrip);
        const on = gk === gripKey;
        return `<button type="button" class="a3-sw-btn a3-grip-btn${on ? " is-on" : ""}" data-grip="${esc(gk)}" data-tooltip="${esc(gDef?.note || gDef?.label || gk)}"><b>${esc(gk)}</b><span>${esc(gDef?.label || gk)}</span>${eff ? `<em>${esc(eff)}</em>` : ""}</button>`;
      }).join("")}</div></div>`
    : "";
  const profileSwitchHtml = atkProfiles.length > 0
    ? `<div class="a3-switch-row" data-switch="profile"><span class="a3-switch-lbl">Профиль</span><div class="a3-switch-pills">`
      + `<button type="button" class="a3-sw-btn a3-prof-btn${profIdx < 0 ? " is-on" : ""}" data-prof="-1"><b>Осн.</b><span>Базовый</span>${sys.damage ? `<em>${esc(sys.damage)}</em>` : ""}</button>`
      + atkProfiles.map((pr, idx) => `<button type="button" class="a3-sw-btn a3-prof-btn${profIdx === idx ? " is-on" : ""}" data-prof="${idx}"><span>${esc(pr.label || `Профиль ${idx + 1}`)}</span>${pr.damage ? `<em>${esc(pr.damage)}</em>` : ""}</button>`).join("")
      + `</div></div>`
    : "";
  const gripHasEffect = gripDef && (gripDef.ws || gripDef.dmgFlat || (gripDef.addProps?.length) || gripDef.sbHalf);
  const gripProfileNote = `${gripSwitchHtml}${profileSwitchHtml}`
    + ((atkProfile || gripHasEffect || gripList.length > 1)
      ? `<div class="av-gripnote a3-note">${rollIcon("sword","#6fe6ff")}${attackNote}</div>` : "");

  const rangeBarHtml = rangeZones ? `<div class="a3-range" data-tooltip="Rng ${sys.range || atkRange} м${rngMult !== 1 ? ` ×${rngMult}` : ""}${rngAdd ? ` ${sgn(rngAdd)} м` : ""} = ${atkRange} м. В ближнем бою — в упор, но ±0.">
    ${rangeZones.zones.map(([k, n, d, mod]) => `<span class="a3-rz rz-${k}" data-rz="${k}" data-tooltip="Выбрать дистанцию: ${n}"><b>${mod}</b><small>${n}</small><em>${d}</em></span>`).join("")}</div>` : "";

  const charOpts = Object.entries(CHARACTERISTICS).map(([k, meta]) => {
    const v = actor.system.characteristics[k]?.total ?? 0;
    return `<option value="${k}" ${k === charKey ? "selected" : ""}>${esc(meta.abbr)} (${v})</option>`;
  }).join("");

  const coverHtml = (isMelee || isThrown) ? "" : `<label class="attack-mod-check attack-mod-select a3-cover">
        <span>${rollIcon("shield","#8fd0ff")}AP укрытия цели</span>
        <input id="atk-cover" type="number" min="0" value="0" data-tooltip="Двери/стол 4 · мебель 5 · бронестекло 6 · ящики/мешки 8 · бронедверь 12 · рокрит 16 · армопласт/окоп 32 (стр. 36). Против взрывов ×2–×4."/>
      </label>`;
  const vehSideHtml = tgtIsVehicle ? `<label class="attack-mod-check attack-mod-select">
        <span>${rollIcon("shield","#e6c473")}Сторона брони техники</span>
        <select id="atk-veh-side">
          <option value="">Авто (по положению)</option>
          <option value="front">Лобовая</option>
          <option value="side">Бортовая</option>
          <option value="rear">Кормовая</option>
          <option value="roof">Крыша</option>
          <option value="bottom">Днище</option>
        </select>
      </label>` : "";
  const stepByStepHtml = (isMelee && wp.stepByStep) ? `
    <label class="attack-mod-check">
      <input type="checkbox" id="atk-stepbystep" class="atk-mod-cb" data-value="10" data-label="Шаг за Шагом"/>
      <span>${rollIcon("sword","#6fe6ff")}Шаг за Шагом (+10 Атака/Парирование/манёвры в ближнем бою)</span>
    </label>` : "";
  const helplessHtml = tgtHelpless ? `<label class="attack-mod-check"><input type="checkbox" id="atk-helpless" checked/><span>${rollIcon("target","#ff6b6b")}Цель Беспомощна: в рукопашной/в упор — авто-попадание, урон ×2</span></label>` : "";
  const fortressHatredHtml = fortressHatredMods.length
    ? fortressHatredMods.map(hm => `<label class="attack-mod-check"><input type="checkbox" class="atk-mod-cb atk-fortress-hatred" data-value="${hm.value}" data-label="${esc(hm.label)}"/><span>${rollIcon("target","#ff9d4d")}${esc(hm.label)}</span></label>`).join("")
    : "";
  const closeShot = !isMelee && myrmidonShot(actor,item);
  const closeHtml = closeShot ? `<label class="attack-mod-check">
    <input type="checkbox" id="atk-myrmidon" />
    <span>Мирмидон · в ближнем бою (попадание +0, Избегание +${closeShot.dodge})</span></label>` : "";
  const highGroundHtml = `<label class="attack-mod-check" id="atk-highground-row" data-tooltip="Преимущество высоты (+10): атакующий выше цели минимум на 2 м (3D-высота / уровни сцены Foundry v14)">
    <input type="checkbox" id="atk-highground" class="atk-mod-cb" data-value="10" data-label="Высота +10"/>
    <span>${rollIcon("target", "#e6c15c")}Высота +10 <small id="atk-highground-delta" class="hidden"></small></span>
  </label>`;
  const togglesInner = `${vehSideHtml}${highGroundHtml}${stepByStepHtml}${fortressHatredHtml}${shortRangeHtml}${bandHtml}${offHtml}${maximalHtml}${coverHtml}${closeHtml}${helplessHtml}`;

  const slash = item.name.indexOf("/");
  const nameRu = slash > 0 && /[а-яё]/i.test(item.name.slice(slash + 1)) ? item.name.slice(slash + 1).trim() : item.name;

  const vehNotesList = [
    ...(vehDef.blockAim || vehDef.blockCalledShot
      ? ["Поле цели: Прицеливание и Избирательные атаки запрещены (работает дальше дистанции «в упор»)."]
      : []),
    ...vehDef.notes
  ];
  const vehNotesHtml = vehNotesList.length
    ? `<div class="a3-note">${rollIcon("shield", "#8fd0ff")}${vehNotesList.map(n => esc(n)).join("<br>")}</div>` : "";
  const tgtCardHtml = targetTok ? `
      <div class="a3-tgt">
        <img src="${esc(targetTok.document?.texture?.src || tgtActor?.img || "")}" alt=""/>
        <div class="a3-tgt-t"><small>Цель${targets.length > 1 ? ` (выбрано ${targets.length})` : ""}</small><b>${esc(targetTok.name || tgtActor?.name || "")}</b></div>
        <div class="a3-tgt-chips">
          <span id="a3-tgt-dist" class="hidden"></span>
          ${tgtSize ? `<span class="${tgtSize > 0 ? "good" : "bad"}">Размер ${tgtSize > 0 ? "+" : ""}${tgtSize}${vehDef.sizeDelta ? ` (${postHoloRawSize >= 0 ? "+" : ""}${postHoloRawSize})` : ""} (${effTgtSize * 10 >= 0 ? "+" : ""}${effTgtSize * 10})</span>` : (vehDef.sizeDelta ? `<span class="bad">Размер ${vehDef.sizeDelta}</span>` : "")}
          ${vehDef.blockAim ? `<span class="bad">Поле (без прицела)</span>` : ""}
          ${isMelee && tgtActor?.system?.meleeStance && tgtActor.system.meleeStance !== "standard" ? `<span>Стойка: ${esc(tgtStance?.label || "")}</span>` : ""}
          ${tgtNimbleFx?.value > 0 ? `<span class="bad">Проворна ${tgtNimbleFx.value} (−${tgtNimbleFx.value})</span>` : (tgtNimble > 0 && tgtNimbleFx?.suppressed ? `<span>Проворна ${tgtNimble} (снята)</span>` : "")}
          ${tgtHelpless ? `<span class="good">Беспомощна</span>` : ""}
          ${tgtCond.stunned ? `<span class="good">Оглушена</span>` : ""}
          ${tgtCond.prone ? `<span>Лежит</span>` : ""}
          ${tgtDeathWorld ? `<span class="bad" data-tooltip="Паранойя Выжившего (Мир смерти): атаки Врасплох не получают бонус +30">Мир смерти (без +30 Врасплох)</span>` : ""}
        </div>
      </div>${vehNotesHtml}` : `
      <div class="a3-tgt none"><i class="fa-solid fa-crosshairs"></i><div class="a3-tgt-t"><small>Цель</small><b>не выбрана</b></div>
        <div class="a3-tgt-chips"><span>«Выбрать цель» — перекрестие на карте</span></div></div>`;

  const cmdMaxBid = cmdAtk.bringItDownAvailable ? Math.floor(cmdAtk.bringItDownSourceBonus / 20) : 0;
  const cmdDialogHtml = (cmdAtk.bonus > 0 || cmdAtk.presence.extreme || cmdAtk.extraAimHalf || cmdAtk.syncOnslaught || cmdAtk.grantedTalent) ? `
    <div class="av-mod-block a3-cmd-block">
      <div class="av-mod-head">Командование</div>
      <div class="av-mod-grid">
        ${cmdAtk.bonus > 0 ? `<label class="attack-mod-check"><input type="checkbox" class="atk-mod-cb" data-value="${cmdAtk.bonus}" data-label="Командование" checked/><span>${esc(cmdAtk.bonusSource)}</span></label>` : ""}
        ${cmdMaxBid > 0 ? `<label class="attack-mod-check"><input type="checkbox" id="atk-bring-it-down" class="atk-mod-cb" data-value="-20" data-label="Валите Это!"/><span>Валите Это! (−20 попадание → +1d10 урона по Размер 2+)</span></label>` : ""}
        ${cmdAtk.presence.extreme ? `<div class="a3-note">Командное Присутствие #1: разрешён Экстремальный Урон.</div>` : ""}
        ${cmdAtk.extraAimHalf && !isMelee ? `<div class="a3-note">Залповый Огонь: доступно доп. полудействие на Прицеливание (+Подавление цели при 3+ стрелках).</div>` : ""}
        ${cmdAtk.syncOnslaught && isMelee ? `<div class="a3-note">Синхронный Натиск: после удара — Давление свободным действием (+10 за соратника в контакте).</div>` : ""}
        ${cmdAtk.grantedTalent ? `<div class="a3-note">Особая Тактика: временный талант <b>${esc(cmdAtk.grantedTalent)}</b>.</div>` : ""}
      </div>
    </div>` : "";

  const tplSpec = detectWeaponTemplateSpec(item, wProps, wp, atkRange);
  const hasSuppressive = !isMelee && !isThrown && (
    (Number(sys.rof_full) || 0) > 0
    || (Number(sys.rof_semi) || 0) > 0
    || rofModes.some(r => r.value === "full" || r.value === "suppression")
  );
  const tacActionsHtml = (tplSpec.hasTemplate || hasSuppressive) ? `
      <div class="a3-switch-row a3-tac-actions">
        <span class="a3-switch-lbl">Тактика</span>
        <div class="a3-switch-pills">
          ${tplSpec.hasTemplate ? `<button type="button" class="a3-sw-btn a3-tpl-targets-btn"
            data-blast="${tplSpec.blastMeters}" data-spray="${tplSpec.isSpray ? 1 : 0}" data-range="${tplSpec.rangeMeters || atkRange || sys.range || 30}"
            data-tooltip="Отметить все цели в шаблоне (активный шаблон Region (v14) / MeasuredTemplate или виртуальный Взрыв/Конус)">
            <i class="fa-solid fa-bullseye"></i><span id="a3-tpl-btn-lbl">Цели в шаблоне (0)</span>
          </button>` : ""}
          ${hasSuppressive ? `<button type="button" class="a3-sw-btn a3-suppressive-btn"
            data-tooltip="Полное действие: BS −20, сектор 45°, 1 попадание за 2 Успеха, тест на Подавление (WP −20)">
            <i class="fa-solid fa-burst"></i><span>Подавляющий огонь (BS −20)</span>
          </button>` : ""}
        </div>
      </div>` : "";

  return `
    <div class="wh-attack-form wh-atk3 ${isMelee ? "is-melee" : "is-ranged"}">
      ${techniqueOpts.techniqueLabel ? `
      <div class="atk-technique-note a3-note">
        ${rollIcon("sword")}Приём: <b>${esc(techniqueOpts.techniqueLabel)}</b>
        ${techniqueOpts.stanceLabel ? ` · Стойка: <b>${esc(techniqueOpts.stanceLabel)}</b>` : ""}
        ${techniqueOpts.techniqueNote ? `<div class="atk-technique-desc">${esc(techniqueOpts.techniqueNote)}</div>` : ""}
        ${techniqueOpts.chatNote ? `<div class="atk-technique-chatnote">${esc(techniqueOpts.chatNote)}</div>` : ""}
      </div>` : ""}

      <div class="a3-head">
        <img class="a3-img" src="${esc(resolveHudWeaponIcon(item))}" alt=""/>
        <div class="a3-title">
          <div class="a3-name">${esc(nameRu)}</div>
          <div class="a3-sub">${forceMelee ? "в упор / приклад" : esc(WEAPON_CLASSES[sys.weaponClass] || "")}${effDmgDisp ? ` · <b>${esc(effDmgDisp)}</b>` : ""}${effPenDisp > 0 ? ` · Пб ${effPenDisp}` : ""}${!isMelee && (atkRange || sys.range) ? ` · ${atkRange || sys.range} м` : ""}</div>
          <div class="a3-badges">${stanceBonusNote}${ammoBadge}${fatigueBadge}${drugAtkBadge}</div>
        </div>
        <div class="a3-dial" data-tooltip="Итоговый порог теста">
          <small>ПОРОГ</small>
          <b id="atk-total-display">${charVal}</b>
          <input id="atk-threshold" type="hidden" value="${charVal}"/>
        </div>
      </div>
      <div class="a3-breakdown" id="atk-breakdown"></div>
      ${tgtCardHtml}
      <div id="a3-tactical-telemetry" class="a3-note a3-tac-telemetry" style="display:none;"></div>
      ${tacActionsHtml}

      ${stanceWarn}${emptyMagWarnHtml}${rechargeWarnHtml}${ammoDialogHtml}${wpDialogHtml}${gripProfileNote}

      <div class="a3-grid">
        <section class="a3-col">
          <div class="a3-lbl">Режим атаки</div>
          <div class="a3-modes">${rofPills}</div>
        </section>
        <section class="a3-col">
          <div class="a3-lbl">Прицеливание</div>
          <div class="a3-seg">${aimingPills}</div>
          <div class="a3-lbl">Прицельно в…</div>
          <select id="atk-aim" class="av-input">${aimHtml}</select>
          <div class="a3-pair">
            <label><span class="a3-lbl">Характеристика</span><select id="atk-char" class="av-input">${charOpts}</select></label>
            <label><span class="a3-lbl">Доп. мод</span><input id="atk-modifier" class="av-input av-num" type="number" value="0"/></label>
          </div>
        </section>
      </div>

      ${rangeBarHtml}
      ${togglesInner.trim() ? `<div class="a3-toggles">${togglesInner}</div>` : ""}
      ${ammoCondHtml}
      ${cmdDialogHtml}
      ${techTalentHtml}
      ${talentHtml}

      <div class="a3-active-sit" id="a3-active-sit"></div>
      <details class="av-adv a3-adv">
        <summary>Ситуативные модификаторы<span class="av-adv-hint">— разверни, если нужны</span></summary>
        <div class="av-mod-block">
          <div class="av-mod-head">Общие</div>
          <div class="av-mod-grid">${makeMods(commonMods)}</div>
        </div>
        <div class="av-mod-block">
          <div class="av-mod-head">${isMelee ? "Рукопашные" : "Стрелковые"}</div>
          <div class="av-mod-grid">${makeMods(specificMods)}</div>
        </div>
        ${showFallbackSpecial ? `<div class="av-mod-block">
          <div class="av-mod-head">Особые приёмы (ГМ)</div>
          <div class="av-mod-grid">
            <label class="attack-mod-check"><input type="checkbox" id="atk-swift"/><span>Быстрая Атака (−10; попадание за нечётный Успех, макс. WS.b)</span></label>
            <label class="attack-mod-check"><input type="checkbox" id="atk-lightning"/><span>Молниеносная Атака (−20; попадание за Успех, макс. WS.b)</span></label>
          </div>
        </div>` : ""}
      </details>
    </div>`;
}
