import { lockPenalty } from "../../combat/target-modifiers.mjs";
import { hasSanguineSight } from "../../elite/night-support.mjs";
// module/sheets/character/attack-dialog-wire.mjs
// Интерактивная привязка диалога атаки: пересчёт порога, зоны дистанции и голо-поля цели.

import { CHARACTERISTICS } from "../../constants/characteristics.mjs";
import { rollIcon } from "../../constants/roll-icons.mjs";
import { esc } from "../../helpers/html.mjs";
import { decorateCogFrame } from "../v2/legacy-sheet.mjs";
import { computeAimBonus } from "./attack-calc.mjs";
import {
  computeTokenDistanceMeters,
  computeTokenDistance,
  resolveDoomBCRangeBand,
  evaluateTacticalFlankAndOutnumber,
  evaluateTokenCover,
  resolveCanvasTemplateTargets,
  executeSuppressiveFire,
  formatTacticalTelemetryText,
  detectWeaponTemplateSpec
} from "../../combat/tactical-geometry.mjs";

const sgn = (n) => (n > 0 ? `+${n}` : `${n}`);
const RZ = {
  pb: "Дистанция в упор",
  sh: "Короткая дистанция",
  cb: "Боевая дистанция",
  lg: "Дальняя дистанция",
  ex: "Экстремальная дистанция"
};

export function wireAttackDialog(dialog, sheet, m, state) {
  const root = dialog.element;
  if (!root || root.dataset.a3Wired) return;
  root.dataset.a3Wired = "1";
  decorateCogFrame(root);

  const { actor, item, sys, techniqueOpts, isThrown, isMelee, wp, wpAttackMod, gripWs,
    techBonus, stanceBonus, meleeStanceBonus, meleeQualityMod, ammoAtkMod, extraAimMod, vehDef, pbRange, atkRange } = m;

  const q = sel => root.querySelector(sel);
  const qAll = sel => root.querySelectorAll(sel);

  // Живое переключение Хвата и Профиля прямо внутри диалога (с сохранением флага и пересборкой модели)
  qAll(".a3-grip-btn[data-grip]").forEach(btn => btn.addEventListener("click", async (ev) => {
    ev.preventDefault();
    const gk = btn.dataset.grip || "";
    if (!gk || gk === m.gripKey) return;
    try { await item.setFlag?.("warhammer-dbc", "hudGrip", gk); } catch { /* ignore */ }
    state.reopen = { gripKey: gk };
    dialog.close?.();
  }));
  qAll(".a3-prof-btn[data-prof]").forEach(btn => btn.addEventListener("click", async (ev) => {
    ev.preventDefault();
    const pidx = parseInt(btn.dataset.prof ?? "-1", 10);
    if (!Number.isFinite(pidx) || pidx === m.profIdx) return;
    try { await item.setFlag?.("warhammer-dbc", "hudProfile", pidx); } catch { /* ignore */ }
    state.reopen = { profileIdx: pidx };
    dialog.close?.();
  }));

  const refreshActiveSit = () => {
    const advPicked = [...qAll(".av-adv .atk-mod-cb:checked")];
    const advNames = advPicked.map(cb => {
      const lbl = cb.dataset.label || (cb.closest("label")?.textContent || "").trim().replace(/\s+/g, " ");
      const isAF = cb.dataset.autofail === "true";
      const v = parseInt(cb.dataset.value, 10) || 0;
      return { cb, lbl, isAF, v };
    });
    const advSum = advNames.reduce((s, x) => s + (x.isAF ? 0 : x.v), 0);
    const hint = q(".av-adv-hint");
    if (hint) {
      if (advNames.length) {
        hint.classList.add("is-active");
        const hasAF = advNames.some(x => x.isAF);
        hint.textContent = `— активно ${advNames.length} (${hasAF ? "провал" : sgn(advSum)}): ${advNames.map(x => x.lbl).join(", ")}`;
      } else {
        hint.classList.remove("is-active");
        hint.textContent = "— разверни, если нужны";
      }
    }
    const strip = q("#a3-active-sit");
    if (strip) {
      if (!advNames.length) {
        strip.innerHTML = "";
        strip.style.display = "none";
      } else {
        strip.style.display = "";
        strip.innerHTML = `<span class="a3-sit-lbl">Активные ситуации:</span>` + advNames.map((x, idx) => {
          const tone = x.isAF ? "bad" : (x.v > 0 ? "pos" : (x.v < 0 ? "neg" : ""));
          const badge = x.isAF ? "ПРОВАЛ" : sgn(x.v);
          return `<button type="button" class="a3-sit-chip ${tone}" data-sit-idx="${idx}" data-tooltip="Нажмите, чтобы снять модификатор «${esc(x.lbl)}»">${esc(x.lbl)} <b>${badge}</b><i class="fa-solid fa-xmark"></i></button>`;
        }).join("");
        strip.querySelectorAll(".a3-sit-chip[data-sit-idx]").forEach(btn => btn.addEventListener("click", (ev) => {
          ev.preventDefault();
          const entry = advNames[Number(btn.dataset.sitIdx)];
          if (entry?.cb) {
            entry.cb.checked = false;
            syncRz(false);
            updateTotal();
          }
        }));
      }
    }
    qAll(".attack-mod-check, .avc-row").forEach(l => l.classList.toggle("is-on", !!l.querySelector("input:checked")));
  };

  function updateTotal() {
    const rofSelVal = q("input[name='atk-rof']:checked")?.value;
    const thrownMeleeNow = isThrown && (rofSelVal === "melee" || rofSelVal === "charge");
    state.autoFail = false;
    if (!thrownMeleeNow && q(".atk-mod-cb[data-autofail='true']:checked")) {
      state.autoFail = true;
    }
    if (state.autoFail) {
      const disp = q("#atk-total-display");
      if (disp) { disp.textContent = "ПРОВАЛ"; disp.classList.add("is-fail"); }
      const bd = q("#atk-breakdown");
      if (bd) bd.innerHTML = `<span class="a3-bd bad">Ослеплён — авто-провал</span>`;
      refreshActiveSit();
      return;
    }

    const ck = q("#atk-char")?.value;
    const cTot = actor.system.characteristics[ck]?.total ?? 0;
    const effStanceBonus = thrownMeleeNow ? (Number(meleeStanceBonus) || 0) : stanceBonus;
    const effThrownMeleeExtra = thrownMeleeNow
      ? ((Number(meleeQualityMod) || 0) + (actor.system.conditions?.prone ? -20 : 0))
      : 0;
    const dashCancelsRevGrip = Boolean(m.gripKey === "Об" && gripWs < 0 && q('.atk-tal-toggle[data-key="dc-dash-strike"]:checked'));
    const effGripWs = dashCancelsRevGrip ? 0 : gripWs;
    const base = cTot + (sys.attackBonus || 0) + wpAttackMod + techBonus + effStanceBonus + effThrownMeleeExtra + ammoAtkMod + effGripWs;
    const mod = parseInt(q("#atk-modifier")?.value, 10) || 0;
    const swiftCb = Boolean(q("#atk-swift")?.checked);
    const lightCb = Boolean(q("#atk-lightning")?.checked);

    if (isMelee && !techniqueOpts.techniqueLabel) {
      const restrictBase = swiftCb || lightCb;
      qAll("input[name='atk-rof']").forEach(el => {
        const bad = restrictBase && (el.value === "charge" || el.value === "allout" || el.value === "free");
        el.disabled = bad;
        if (bad && el.checked) {
          el.checked = false;
          const meleeRof = q("input[name='atk-rof'][value='melee']");
          if (meleeRof) meleeRof.checked = true;
        }
      });
    }

    const rofEl = q("input[name='atk-rof']:checked");
    const rofBon = parseInt(rofEl?.dataset.bonus, 10) || 0;
    // Обновляем подписи радио-кнопок Прицеливания (Меткое удваивает бонус только в Одиночном режиме)
    const halfBonLive = computeAimBonus("half", wp, rofEl?.value, { extraAimMod });
    const fullBonLive = computeAimBonus("full", wp, rofEl?.value, { extraAimMod });
    qAll("input[name='atk-aiming']").forEach(el => {
      if (el.value !== "half" && el.value !== "full") return;
      const bVal = el.value === "half" ? halfBonLive : fullBonLive;
      el.dataset.bonus = String(bVal);
      const sp = el.closest("label")?.querySelector("span");
      if (sp) {
        if (wp.eldarAccurate) {
          sp.textContent = el.value === "half" ? `Полу → Полн. ${sgn(bVal)}` : `Полное ×2 ${sgn(bVal)}`;
        } else {
          sp.textContent = el.value === "half" ? `Полу ${sgn(bVal)}` : `Полное ${sgn(bVal)}`;
        }
      }
    });
    const aimSel = q("#atk-aim");
    const aimPen = parseInt(aimSel?.options?.[aimSel.selectedIndex]?.dataset?.penalty, 10) || 0;
    const pbOn = Boolean(q("#atk-myrmidon")?.checked) || Boolean(q("#atk-pointblank")?.checked)
      || Boolean(q('.atk-mod-cb[data-label="Дистанция в упор"]')?.checked);
    if (vehDef.blockAim) {
      qAll("input[name='atk-aiming']").forEach(el => {
        const dis = !pbOn && el.value !== "none";
        el.disabled = dis;
        if (dis && el.checked) {
          el.checked = false;
          const noneAim = q("input[name='atk-aiming'][value='none']");
          if (noneAim) noneAim.checked = true;
        }
      });
    }

    const aimingVal = q("input[name='atk-aiming']:checked")?.value || "none";
    const aimBon = computeAimBonus(aimingVal, wp, rofEl?.value, { blocked: vehDef.blockAim && !pbOn, extraAimMod });
    const extra = (!techniqueOpts.isSwift && !techniqueOpts.isLightning)
      ? (lightCb ? -20 : (swiftCb ? -10 : 0))
      : 0;

    let modsSit = 0;
    qAll(".atk-mod-cb:not([data-autofail]):checked").forEach(cb => {
      modsSit += lockPenalty(wp, vehDef.blockAim && !pbOn ? "none" : aimingVal, cb.dataset);
    });
    if (thrownMeleeNow) {
      qAll(".atk-mod-cb[data-autofail='true']:checked").forEach(() => { modsSit -= 30; });
    }
    let modsAmmo = 0;
    qAll(".atk-ammo-cond:checked").forEach(cb => {
      modsAmmo += parseInt(cb.dataset.atk, 10) || 0;
    });

    const rofNow = rofEl?.value;
    qAll(".atk-tal-cb").forEach(cb => {
      const rf = (cb.dataset.rof || "").split(",").filter(Boolean);
      if (!rf.length) return;
      const ok = rf.includes(rofNow);
      cb.disabled = !ok;
      if (cb.dataset.auto === "1") cb.checked = ok;
    });
    let modsTal = 0;
    qAll(".atk-tal-cb:checked:not(:disabled)").forEach(cb => { modsTal += parseInt(cb.dataset.value, 10) || 0; });

    const mods = modsSit + modsAmmo + modsTal;
    const total = base + aimBon + mod + mods + rofBon + aimPen + extra;
    const thrEl = q("#atk-threshold");
    if (thrEl) thrEl.value = String(base + aimBon);
    const disp = q("#atk-total-display");
    if (disp) { disp.textContent = String(total); disp.classList.remove("is-fail"); }

    const picked = [...qAll(".atk-mod-cb:checked")];
    const names = picked.map(cb => (cb.closest("label")?.textContent || "").trim().replace(/\s+/g, " "));
    const parts = [
      [CHARACTERISTICS[ck]?.abbr ?? ck, cTot, true],
      ["Оружие", (sys.attackBonus || 0) + wpAttackMod + (thrownMeleeNow ? (Number(meleeQualityMod) || 0) : 0)], ["Хват", effGripWs], ["Стойка", effStanceBonus],
      ["Сам лежит", thrownMeleeNow && actor.system.conditions?.prone ? -20 : 0],
      ["Приём", techBonus], ["Боеприпас", ammoAtkMod], [rofEl?.dataset.short || "Режим", rofBon],
      ["Прицел", aimBon], ["Цель прицела", aimPen], ["Ситуации", modsSit, false, picked.length > 0, names.join(", ")], ["Боеприпас (усл.)", modsAmmo],
      ["Таланты", modsTal], ["Особая атака", extra], ["Доп.", mod]
    ];
    const bd = q("#atk-breakdown");
    if (bd) {
      bd.innerHTML = parts
        .filter(([, v, keep, keepZero]) => keep || v || keepZero)
        .map(([n, v, first, , tip]) => `<span class="a3-bd ${first ? "base" : (v > 0 ? "pos" : v < 0 ? "neg" : "")}"${tip ? ` data-tooltip="${esc(tip)}"` : ""}>${n} <b>${first ? v : sgn(v)}</b></span>`)
        .join("") + `<span class="a3-bd eq">= <b>${total}</b></span>`;
    }

    refreshActiveSit();
  }

  qAll("#atk-char, #atk-aim").forEach(el => el.addEventListener("change", updateTotal));
  q("#atk-modifier")?.addEventListener("input", updateTotal);

  if (isThrown) {
    const syncThrownModeMods = (asMelee) => {
      const setCb = (lbl, val, disp) => {
        const cb = q(`.atk-mod-cb[data-label="${lbl}"]`);
        if (!cb) return;
        cb.dataset.value = String(val);
        const sp = cb.closest("label")?.querySelector("span");
        if (sp) sp.textContent = `${lbl} (${disp})`;
      };
      if (!hasSanguineSight(sheet.actor)) setCb("Дым / туман", asMelee ? -10 : -20, asMelee ? "-10" : "-20");
      setCb("Тьма", asMelee ? -20 : -30, asMelee ? "-20" : "-30");
      setCb("Цель бежит", asMelee ? 20 : -20, asMelee ? "+20" : "-20");
      const proneCb = q(".atk-mod-cb[data-prone-tgt='1']");
      if (proneCb) {
        proneCb.dataset.value = asMelee ? "20" : "-20";
        const sp = proneCb.closest("label")?.querySelector("span");
        if (sp) sp.textContent = asMelee ? "Цель лежит (+20)" : "Цель лежит (-20)";
      }
      if (asMelee) {
        for (const lbl of ["Дистанция в упор", "Короткая дистанция", "Боевая дистанция", "Дальняя дистанция", "Экстремальная дистанция", "Стрельба в рукопашную", "Подавлен огнём", "Цель Беспомощна"]) {
          const cb = q(`.atk-mod-cb[data-label="${lbl}"]`);
          if (cb) cb.checked = false;
        }
        qAll("#atk-shortrange, #atk-pointblank, .atk-fortress-hatred").forEach(cb => { cb.checked = false; });
        qAll(".a3-rz[data-rz]").forEach(z => z.classList.remove("is-on"));
      }
    };
    qAll("input[name='atk-rof']").forEach(el => el.addEventListener("change", ev => {
      const modeVal = ev.currentTarget.value;
      const asMelee = modeVal === "melee" || modeVal === "charge";
      const charSel = q("#atk-char");
      if (charSel) charSel.value = ev.currentTarget.dataset.char || "bs";
      syncThrownModeMods(asMelee);
      const rangeBar = q(".a3-range");
      if (rangeBar) rangeBar.style.display = asMelee ? "none" : "";
    }));
  }

  q("#atk-swift")?.addEventListener("change", ev => {
    if (ev.currentTarget.checked) { const lt = q("#atk-lightning"); if (lt) lt.checked = false; }
  });
  q("#atk-lightning")?.addEventListener("change", ev => {
    if (ev.currentTarget.checked) { const sw = q("#atk-swift"); if (sw) sw.checked = false; }
  });
  qAll(".atk-mod-cb, .atk-ammo-cond, .atk-tal-cb, .atk-tal-toggle, input[name='atk-rof'], input[name='atk-aiming'], #atk-swift, #atk-lightning, #atk-shortrange, #atk-pointblank, #atk-weaponoff, #atk-maximal, #atk-helpless")
    .forEach(el => el.addEventListener("change", updateTotal));

  const rzCb = k => q(`.atk-mod-cb[data-label="${RZ[k]}"]`);
  let lastVehPb = false;
  function syncRz(recalc = true) {
    qAll(".a3-rz[data-rz]").forEach(z => z.classList.toggle("is-on", !!rzCb(z.dataset.rz)?.checked));
    const isPb = !!q("#atk-myrmidon")?.checked || !!rzCb("pb")?.checked || !!q("#atk-pointblank")?.checked;
    // Стрельба по лежачей цели в упор идёт без штрафа −20 (корбук, стр. 32).
    const rofNowSync = q("input[name='atk-rof']:checked")?.value;
    const isThrownMeleeSync = isThrown && (rofNowSync === "melee" || rofNowSync === "charge");
    let proneChanged = false;
    const proneCb = q(".atk-mod-cb[data-prone-tgt='1']");
    if (proneCb && !isThrownMeleeSync) {
      const nextVal = isPb ? "0" : "-20";
      if (proneCb.dataset.value !== nextVal) {
        proneCb.dataset.value = nextVal;
        proneChanged = true;
      }
      const lblSpan = proneCb.closest("label")?.querySelector("span");
      if (lblSpan) lblSpan.textContent = isPb ? "Цель лежит (±0 в упор)" : "Цель лежит (-20)";
    }
    let holoChanged = false;
    if (vehDef.blockAim || vehDef.sizeDelta) {
      if (isPb !== lastVehPb) {
        lastVehPb = isPb;
        for (const vk of ["veh_holo", "veh_holo_size"]) {
          const cb = q(`.atk-mod-cb[data-veh-key="${vk}"]`);
          if (cb && cb.checked !== !isPb) {
            cb.checked = !isPb;
            holoChanged = true;
          }
        }
      }
    }
    if ((holoChanged || proneChanged) && recalc) updateTotal();
  }

  const closeShot = q("#atk-myrmidon");
  if (closeShot) {
    const exclusions = [...Object.keys(RZ).map(rzCb),q('.atk-mod-cb[data-label="Стрельба в рукопашную"]'),
      q("#atk-shortrange"), q("#atk-pointblank")].filter(Boolean);
    closeShot.addEventListener("change", () => {
      if (closeShot.checked) for (const el of exclusions) el.checked = false;
      syncRz(false);
      updateTotal();
    });
    for (const el of exclusions) el.addEventListener("change", () => {
      if (el.checked && closeShot.checked) {
        closeShot.checked = false;
        syncRz(false);
        updateTotal();
      }
    });
  }
  qAll(".a3-rz[data-rz]").forEach(z => z.addEventListener("click", () => {
    if (closeShot) closeShot.checked = false;
    const on = !rzCb(z.dataset.rz)?.checked;
    for (const k of Object.keys(RZ)) { const cb = rzCb(k); if (cb) cb.checked = on && k === z.dataset.rz; }
    const sr = q("#atk-shortrange");
    if (sr) sr.checked = on && (z.dataset.rz === "pb" || z.dataset.rz === "sh");
    const pb = q("#atk-pointblank");
    if (pb) pb.checked = on && z.dataset.rz === "pb";
    syncRz(false);
    updateTotal();
  }));
  qAll(".atk-mod-cb, #atk-pointblank").forEach(el => el.addEventListener("change", () => syncRz(true)));

  // Взаимоисключение чекбокса «Высота +10» и рукопашного ситуативного «Положение выше» (без двойного +20)
  const hgCbMain = q("#atk-highground");
  const legacyAboveCb = q('.av-adv .atk-mod-cb[data-label="Положение выше"]');
  if (hgCbMain && legacyAboveCb) {
    hgCbMain.addEventListener("change", () => { if (hgCbMain.checked) legacyAboveCb.checked = false; });
    legacyAboveCb.addEventListener("change", () => { if (legacyAboveCb.checked) hgCbMain.checked = false; });
  }

  // Автоподбор 3D-дистанции, Преимущества высоты (+10), окружения/фланга, укрытия и шаблонных целей DoomBC.
  const attackerTok = actor.getActiveTokens?.()?.[0] || null;
  const primaryTgt = game.user?.targets?.size >= 1 ? [...game.user.targets][0] : null;
  const gridCtx = canvas?.ready ? {
    gridSize: Number(canvas.dimensions?.size ?? canvas.grid?.size) || 100,
    gridDistance: Number(canvas.dimensions?.distance ?? canvas.scene?.grid?.distance) || 2,
    units: String(canvas.scene?.grid?.units ?? "м").trim() || "м"
  } : null;

  if (canvas?.ready && attackerTok && primaryTgt && gridCtx) {
    const dist3d = computeTokenDistance(attackerTok, primaryTgt, { ...gridCtx, scene: canvas.scene });
    const distMeters = dist3d?.distanceMeters ?? computeTokenDistanceMeters(attackerTok.center, primaryTgt.center, gridCtx);
    const effDistMeters = dist3d?.distance3DMeters ?? distMeters;
    const highGround = dist3d?.highGround ?? null;
    const pbOverride = Number(m.modFx?.pointBlankRange) > 0 ? Number(m.modFx.pointBlankRange) : 2;
    const rangeBand = (effDistMeters !== null)
      ? resolveDoomBCRangeBand(effDistMeters, atkRange, {
          isMelee,
          isThrown,
          isSpray: !!wp?.spray,
          pointBlankMeters: pbOverride,
          gyroStabilized: !!wp?.gyroStabilized
        })
      : null;

    const flank = evaluateTacticalFlankAndOutnumber(
      attackerTok,
      primaryTgt,
      canvas.tokens?.placeables || [],
      { isMelee, grid: gridCtx }
    );
    const cover = !isMelee
      ? evaluateTokenCover(attackerTok.center, primaryTgt.center, {
          walls: canvas.walls?.placeables || [],
          targetToken: primaryTgt
        })
      : { hasCover: false, coverAP: 0, label: "" };

    // Авто-предустановка полосы дальности (с учётом 3D-дистанции при разнице высот)
    if (!isMelee && atkRange > 0 && rangeBand) {
      const dEl = root.querySelector("#a3-tgt-dist");
      const dispDist = Math.round(effDistMeters * 10) / 10;
      const is3D = distMeters !== null && Math.abs(effDistMeters - distMeters) >= 0.05;
      if (dEl) {
        dEl.textContent = `${dispDist} м${is3D ? " 3D" : ""} · ${rangeBand.label.toLowerCase()}`;
        dEl.classList.remove("hidden");
        dEl.classList.toggle("bad", rangeBand.band === "outOfRange" || rangeBand.band === "extreme");
      }
      const bar = root.querySelector(".a3-range");
      if (rangeBand.band === "outOfRange") {
        bar?.insertAdjacentHTML("afterend", `<div class="a3-note a3-out">${rollIcon("warn","#ffb84d")}Цель в ${dispDist} м — дальше Rng×3 (${atkRange * 3} м): выстрел невозможен (стр. 35).</div>`);
      } else if (rangeBand.rzKey && !Object.keys(RZ).some(k => rzCb(k)?.checked)) {
        root.querySelector(`.a3-rz[data-rz="${rangeBand.rzKey}"]`)?.click();
        bar?.setAttribute("data-tooltip", `${bar.dataset.tooltip || ""} До цели ${dispDist} м — зона выбрана автоматически.`);
      }
    }

    // Авто-отметка Преимущества высоты (+10) при перепаде ≥ 2 м
    if (highGround?.active && hgCbMain) {
      hgCbMain.checked = true;
      if (legacyAboveCb) legacyAboveCb.checked = false;
      q("#atk-highground-row")?.classList.add("atk-mod-auto");
      const deltaEl = q("#atk-highground-delta");
      if (deltaEl) {
        deltaEl.textContent = `(+${Math.round(highGround.deltaMeters * 10) / 10} м)`;
        deltaEl.classList.remove("hidden");
      }
    }

    // Авто-отметка окружения в ближнем бою (2:1 / 3:1)
    if (isMelee && flank.modCheckboxLabel) {
      const hasAnyOutnum = Boolean(q('.atk-mod-cb[data-label="Числ. перевес 2к1"]')?.checked)
        || Boolean(q('.atk-mod-cb[data-label="Числ. перевес 3к1"]')?.checked);
      if (!hasAnyOutnum) {
        const cb = q(`.atk-mod-cb[data-label="${flank.modCheckboxLabel}"]`);
        if (cb) cb.checked = true;
      }
    }

    // Авто-подстановка AP укрытия (если поле ещё 0)
    if (!isMelee && cover.hasCover && cover.coverAP > 0) {
      const covInp = q("#atk-cover");
      if (covInp && (parseInt(covInp.value, 10) || 0) === 0) {
        covInp.value = String(cover.coverAP);
      }
    }

    // Компактный тактический телеметрический бейдж
    const teleEl = q("#a3-tactical-telemetry");
    const teleTxt = formatTacticalTelemetryText({
      rangeBand,
      distMeters,
      dist3DMeters: dist3d?.distance3DMeters ?? null,
      elevationDeltaMeters: dist3d?.elevationDeltaMeters ?? 0,
      highGround,
      flank,
      cover,
      isMelee
    });
    if (teleEl && teleTxt) {
      teleEl.innerHTML = `${rollIcon("target", "#8fd0ff")}<span>${esc(teleTxt)}</span>`;
      teleEl.style.display = "";
    }
  }

  // Шаблонные цели (Blast / Spray / Flame / Barrage)
  const tplBtn = q(".a3-tpl-targets-btn");
  if (tplBtn) {
    const baseSpec = detectWeaponTemplateSpec(item, m.wProps, wp, atkRange);
    const computeTpl = (applyTargets = false) => {
      const maxOn = Boolean(q("#atk-maximal")?.checked);
      const effBlast = maxOn ? Math.max(baseSpec.blastMeters, 2) : baseSpec.blastMeters;
      return resolveCanvasTemplateTargets({
        actor,
        attackerToken: attackerTok,
        weapon: item,
        rangeMeters: baseSpec.rangeMeters || atkRange || sys.range || 30,
        blastMeters: effBlast,
        isSpray: baseSpec.isSpray,
        applyTargets
      });
    };
    const refreshTplCount = () => {
      const res = computeTpl(false);
      const lbl = q("#a3-tpl-btn-lbl");
      if (lbl) lbl.textContent = `Цели в шаблоне (${res.count})`;
    };
    refreshTplCount();
    q("#atk-maximal")?.addEventListener("change", refreshTplCount);
    tplBtn.addEventListener("click", (ev) => {
      ev.preventDefault();
      const res = computeTpl(true);
      const lbl = q("#a3-tpl-btn-lbl");
      if (lbl) lbl.textContent = `Цели в шаблоне (${res.count})${res.applied ? " ✓" : ""}`;
      if (res.count && !res.applied) {
        ui.notifications?.warn?.("Не удалось отметить все цели в шаблоне.");
      } else if (res.count > 0) {
        ui.notifications?.info?.(`Отмечено целей в шаблоне: ${res.count} (${res.matches.map(x => x.name).join(", ")})`);
      } else {
        ui.notifications?.warn?.("В зоне шаблона не найдено ни одной цели (разместите шаблон Region (v14) / MeasuredTemplate или выберите основную цель).");
      }
    });
  }

  // Быстрая кнопка «Подавляющий огонь (BS −20)»
  const supBtn = q(".a3-suppressive-btn");
  if (supBtn) {
    supBtn.addEventListener("click", async (ev) => {
      ev.preventDefault();
      const extraMod = parseInt(q("#atk-modifier")?.value, 10) || 0;
      const targets = [...(game.user?.targets ?? [])];
      dialog.close?.();
      await executeSuppressiveFire(actor, item, { attackerToken: attackerTok, targetTokens: targets, extraMod });
    });
  }
  syncRz(false);

  const fitViewport = () => {
    if (!dialog?.element) return;
    const maxH = Math.max(320, (window.innerHeight || 900) - 24);
    dialog.setPosition?.({ height: "auto" });
    const rect = dialog.element.getBoundingClientRect?.();
    if (!rect) return;
    const clampedH = Math.min(rect.height, maxH);
    const curTop = Number(dialog.position?.top ?? rect.top) || 12;
    const safeTop = Math.max(12, Math.min(curTop, Math.max(12, (window.innerHeight || 900) - clampedH - 12)));
    if (Math.abs(safeTop - curTop) > 1 || rect.height > maxH + 1) {
      dialog.setPosition?.({ top: safeTop, height: rect.height > maxH ? maxH : "auto" });
    }
  };
  root.querySelector(".av-adv")?.addEventListener("toggle", () => requestAnimationFrame(fitViewport));
  updateTotal();
  requestAnimationFrame(() => {
    fitViewport();
    const scroller = dialog.element?.querySelector(".dialog-content");
    if (scroller) scroller.scrollTop = 0;
  });
}
