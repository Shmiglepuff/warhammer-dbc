// module/sheets/character/attack-dialog-wire.mjs
// Интерактивная привязка диалога атаки: пересчёт порога, зоны дистанции и голо-поля цели.

import { CHARACTERISTICS } from "../../constants/characteristics.mjs";
import { rollIcon } from "../../constants/roll-icons.mjs";
import { esc } from "../../helpers/html.mjs";
import { decorateCogFrame } from "../v2/legacy-sheet.mjs";
import { classifyRangeDistance, computeAimBonus } from "./attack-calc.mjs";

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

  const { actor, sys, techniqueOpts, isThrown, isMelee, wp, wpAttackMod, gripWs,
    techBonus, stanceBonus, ammoAtkMod, extraAimMod, vehDef, pbRange, atkRange } = m;

  const q = sel => root.querySelector(sel);
  const qAll = sel => root.querySelectorAll(sel);

  const updateTotal = () => {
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
      return;
    }

    const ck = q("#atk-char")?.value;
    const cTot = actor.system.characteristics[ck]?.total ?? 0;
    const base = cTot + (sys.attackBonus || 0) + wpAttackMod + techBonus + stanceBonus + ammoAtkMod + gripWs;
    const mod = parseInt(q("#atk-modifier")?.value, 10) || 0;
    const swiftCb = Boolean(q("#atk-swift")?.checked);
    const lightCb = Boolean(q("#atk-lightning")?.checked);

    if (isMelee && !techniqueOpts.techniqueLabel) {
      const restrictBase = swiftCb || lightCb;
      qAll("input[name='atk-rof']").forEach(el => {
        const bad = restrictBase && (el.value === "charge" || el.value === "allout");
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
    const aimSel = q("#atk-aim");
    const aimPen = parseInt(aimSel?.options?.[aimSel.selectedIndex]?.dataset?.penalty, 10) || 0;
    const pbOn = Boolean(q("#atk-pointblank")?.checked)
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
      modsSit += parseInt(cb.dataset.value, 10) || 0;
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
      ["Оружие", (sys.attackBonus || 0) + wpAttackMod], ["Хват", gripWs], ["Стойка", stanceBonus],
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

    const hint = q(".av-adv-hint");
    if (hint) {
      if (picked.length) {
        hint.classList.add("is-active");
        hint.textContent = `— активно ${picked.length} (${sgn(modsSit)}): ${names.join(", ")}`;
      } else {
        hint.classList.remove("is-active");
        hint.textContent = "— разверни, если нужны";
      }
    }
    qAll(".attack-mod-check, .avc-row").forEach(l => l.classList.toggle("is-on", !!l.querySelector("input:checked")));
  };

  qAll("#atk-char, #atk-aim").forEach(el => el.addEventListener("change", updateTotal));
  q("#atk-modifier")?.addEventListener("input", updateTotal);

  if (isThrown) {
    qAll("input[name='atk-rof']").forEach(el => el.addEventListener("change", ev => {
      const modeVal = ev.currentTarget.value;
      const asMelee = modeVal === "melee" || modeVal === "charge";
      const charSel = q("#atk-char");
      if (charSel) charSel.value = ev.currentTarget.dataset.char || "bs";
      if (asMelee) {
        for (const lbl of ["Дистанция в упор", "Короткая дистанция", "Боевая дистанция", "Дальняя дистанция", "Экстремальная дистанция", "Стрельба в рукопашную"]) {
          const cb = q(`.atk-mod-cb[data-label="${lbl}"]`);
          if (cb) cb.checked = false;
        }
        qAll("#atk-shortrange, #atk-pointblank, .atk-fortress-hatred").forEach(cb => { cb.checked = false; });
        qAll(".a3-rz[data-rz]").forEach(z => z.classList.remove("is-on"));
      }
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
  const syncRz = (recalc = true) => {
    qAll(".a3-rz[data-rz]").forEach(z => z.classList.toggle("is-on", !!rzCb(z.dataset.rz)?.checked));
    const isPb = !!rzCb("pb")?.checked || !!q("#atk-pointblank")?.checked;
    // Стрельба по лежачей цели в упор идёт без штрафа −20 (корбук, стр. 32).
    let proneChanged = false;
    const proneCb = q(".atk-mod-cb[data-prone-tgt='1']");
    if (proneCb) {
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
  };

  qAll(".a3-rz[data-rz]").forEach(z => z.addEventListener("click", () => {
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

  // Автоподбор зоны по расстоянию между токенами (единая классификация с computeRangeZones).
  const autoZone = (() => {
    if (!atkRange || !canvas?.ready) return null;
    const tgt = game.user.targets.size === 1 ? [...game.user.targets][0] : null;
    const me = actor.getActiveTokens?.()[0];
    if (!tgt || !me) return null;
    let d;
    try { d = canvas.grid.measurePath([me.center, tgt.center]).distance; } catch (e) { return null; }
    return { k: classifyRangeDistance(d, atkRange, pbRange), d: Math.round(d * 10) / 10 };
  })();
  if (autoZone) {
    const ZN = { pb: "в упор", sh: "короткая", cb: "боевая", lg: "дальняя", ex: "экстремальная", out: "вне дальности" };
    const dEl = root.querySelector("#a3-tgt-dist");
    if (dEl) {
      dEl.textContent = `${autoZone.d} м · ${ZN[autoZone.k]}`;
      dEl.classList.remove("hidden");
      dEl.classList.toggle("bad", autoZone.k === "out" || autoZone.k === "ex");
    }
    const bar = root.querySelector(".a3-range");
    if (autoZone.k === "out") {
      bar?.insertAdjacentHTML("afterend", `<div class="a3-note a3-out">${rollIcon("warn","#ffb84d")}Цель в ${autoZone.d} м — дальше Rng×3 (${atkRange * 3} м): выстрел невозможен (стр. 35).</div>`);
    } else if (!Object.keys(RZ).some(k => rzCb(k)?.checked)) {
      root.querySelector(`.a3-rz[data-rz="${autoZone.k}"]`)?.click();
      bar?.setAttribute("data-tooltip", `${bar.dataset.tooltip || ""} До цели ${autoZone.d} м — зона выбрана автоматически.`);
    }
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
