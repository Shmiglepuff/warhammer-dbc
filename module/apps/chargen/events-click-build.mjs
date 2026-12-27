// module/apps/chargen/events-click-build.mjs
// Обработчики кликов сборки персонажа (характеристики, склонности, стремления, предсказание, снаряжение, data-act).

import { originByRoll as loyalOriginByRoll } from "../../loyalists/throne.mjs";
import { aspirationTablesFor, aspirationById } from "../../constants/aspirations.mjs";
import { divinationByRoll } from "../../constants/divinations.mjs";
import { HOMEWORLDS, homeworldByKey } from "../../constants/homeworlds.mjs";
import { EXODITE_MAIDEN_WORLDS } from "../../constants/aeldari-chargen.mjs";
import { AELDARI_WORLDS, AELDARI_CORSAIR_BANDS } from "../../constants/aeldari-origins.mjs";
import {
  DRUKHARI_DISTRICTS, DRUKHARI_KABALS, DRUKHARI_WYCH_CULTS, DRUKHARI_COVENS
} from "../../constants/drukhari-factions.mjs";
import { HARLEQUIN_MASQUES } from "../../constants/harlequin-masques.mjs";
import { NECRON_DYNASTIES } from "../../constants/necrons/core.mjs";
import { isNecronRace, NECRON_ECHOES_OF_FLESH, NECRON_BENIGN_QUIRKS } from "../../constants/necrons/chargen.mjs";
import {
  CH, TAROT_CIPHERS, APT_MAX, APT_PRESETS,
  POINT_BUY_MIN, POINT_BUY_MAX, pointBuyStepCost,
  parseFateRollTable, evaluateFateRoll, SEER_RECORD_TIERS
} from "./constants.mjs";
import { clearPrefixedPicks, ensureHomeworldState } from "./pick-helpers.mjs";

export async function handleBuildClick(app, t, d, ev) {
  const S = app.S;

  if (d.charMode === "roll" || d.charMode === "pointbuy") {
    S.charMode = d.charMode;
    app.render();
    return true;
  }
  if (d.pbDec && CH.includes(d.pbDec)) {
    S.pointBuy ||= Object.fromEntries(CH.map(k => [k, POINT_BUY_MIN]));
    const cur = Math.max(POINT_BUY_MIN, Math.min(POINT_BUY_MAX, Number(S.pointBuy[d.pbDec]) || POINT_BUY_MIN));
    if (cur > POINT_BUY_MIN) S.pointBuy[d.pbDec] = cur - 1;
    app.render();
    return true;
  }
  if (d.pbInc && CH.includes(d.pbInc)) {
    S.pointBuy ||= Object.fromEntries(CH.map(k => [k, POINT_BUY_MIN]));
    const cur = Math.max(POINT_BUY_MIN, Math.min(POINT_BUY_MAX, Number(S.pointBuy[d.pbInc]) || POINT_BUY_MIN));
    const step = pointBuyStepCost(cur);
    if (cur < POINT_BUY_MAX && step <= app._pointBuyLeft()) S.pointBuy[d.pbInc] = cur + 1;
    app.render();
    return true;
  }
  if (d.shiftClear != null) {
    const idx = Number(d.shiftClear);
    if (Array.isArray(S.charShifts) && S.charShifts[idx]) S.charShifts[idx] = { from: "", to: "" };
    app.render();
    return true;
  }
  if (d.xpPreset != null) {
    S.xpStart = Math.max(0, Math.floor(Number(d.xpPreset) || 0));
    app._sanitizeFreeTalentPicks?.();
    app.render();
    return true;
  }
  if (d.pathActive != null) {
    S.activePathKey = String(d.pathActive || "");
    app.render();
    return true;
  }
  if (d.fateVal != null) {
    S.fateRollValue = Number(d.fateVal);
    S.fateRollDie = 0;
    app.render();
    return true;
  }
  if (d.heUnnatMode) {
    S.halfEldarUnnaturalMode = d.heUnnatMode === "one4" ? "one4" : "two2";
    if (S.halfEldarUnnaturalMode === "one4") {
      S.halfEldarUnnaturalStats = [S.halfEldarUnnaturalStats?.[0] || "", ""];
    }
    app.render();
    return true;
  }
  if (d.hePsy && ["none", "bound", "unbound"].includes(d.hePsy)) {
    S.halfEldarPsyker = d.hePsy;
    app.render();
    return true;
  }
  if (d.freeTalentTab && ["t1", "t2", "t3"].includes(d.freeTalentTab)) {
    S.freeTalentTab = d.freeTalentTab;
    app.render();
    return true;
  }
  if (d.skillUpgrade) {
    const [idxStr, slotStr] = d.skillUpgrade.split(":");
    const idx = Number(idxStr), slot = Number(slotStr);
    const choice = app._trainingPlan?.skillPlan?.choices?.[idx];
    const cap = Number(choice?.upgradeSlots) || 0;
    if (cap > 0) {
      S.skillUpgrades ||= {};
      const arr = Array.isArray(S.skillUpgrades[idx]) ? [...S.skillUpgrades[idx]] : [];
      const at = arr.indexOf(slot);
      if (at >= 0) arr.splice(at, 1);
      else {
        if (arr.length >= cap) arr.shift();
        arr.push(slot);
      }
      S.skillUpgrades[idx] = arr;
      app.render();
      return true;
    }
  }
  if (d.aptRm) {
    S.aptitudes = (S.aptitudes || []).filter(k => k !== d.aptRm);
    if (S.aptSwapSlot === d.aptRm) S.aptSwapSlot = null;
    app.render();
    return true;
  }
  if (d.aptSwap) {
    S.aptSwapSlot = S.aptSwapSlot === d.aptSwap ? null : d.aptSwap;
    app.render();
    return true;
  }
  if (d.aptPreset) {
    const noPsy = S.subKey === "pariah" || S.subKey === "stunted" || isNecronRace(S.raceKey);
    const p = APT_PRESETS.find(x => x.key === d.aptPreset);
    if (p) {
      if (noPsy && p.key === "psyker") {
        ui.notifications?.warn(isNecronRace(S.raceKey)
          ? "Некрон («Бездушная Оболочка») не может выбрать склонность «Псайкер»."
          : "Пария / Урезанный не может выбрать склонность «Псайкер».");
        return true;
      }
      S.aptitudes = noPsy ? p.apts.filter(k => k !== "psyker") : [...p.apts];
      S.aptSwapSlot = null;
    }
    app.render();
    return true;
  }
  if (d.apt) {
    if (d.apt === "psyker" && (S.subKey === "pariah" || S.subKey === "stunted" || isNecronRace(S.raceKey))) {
      ui.notifications?.warn(isNecronRace(S.raceKey)
        ? "Некрон («Бездушная Оболочка») не может выбрать склонность «Псайкер»."
        : "Пария / Урезанный не может выбрать склонность «Псайкер».");
      return true;
    }
    S.aptitudes ||= [];
    const at = S.aptitudes.indexOf(d.apt);
    if (at >= 0) {
      S.aptitudes.splice(at, 1);
      if (S.aptSwapSlot === d.apt) S.aptSwapSlot = null;
    } else if (S.aptitudes.length < APT_MAX) {
      S.aptitudes.push(d.apt);
    } else {
      const swapIdx = S.aptSwapSlot ? S.aptitudes.indexOf(S.aptSwapSlot) : -1;
      if (swapIdx >= 0) {
        S.aptitudes[swapIdx] = d.apt;
        S.aptSwapSlot = null;
      } else {
        S.aptitudes.shift();
        S.aptitudes.push(d.apt);
      }
    }
    app.render();
    return true;
  }
  if (d.aspirRoll != null) {
    const idx = Number(d.aspirRoll);
    const align = app._aspirAlign?.() || S.align;
    const table = aspirationTablesFor(align)[idx];
    if (!table) return true;
    const r = (await new Roll("1d10").evaluate()).total;
    const id = `${table.key}:${r}`;
    const entry = aspirationById(id);
    app._syncAspirationTables?.();
    if (S.aspirations?.[idx]) S.aspirations[idx] = { id, choice: "", up: "", down: ["", ""] };
    ui.notifications.info(`${table.label}: d10 = ${r} → ${entry?.name || id}`);
    app.render();
    return true;
  }
  if (d.aspirClear != null) {
    const idx = Number(d.aspirClear);
    app._syncAspirationTables?.();
    if (S.aspirations?.[idx]) S.aspirations[idx] = { id: "", choice: "", up: "", down: ["", ""] };
    app.render();
    return true;
  }
  if (d.aspirChoice) {
    const [idxStr, stat] = d.aspirChoice.split(":");
    const idx = Number(idxStr);
    app._syncAspirationTables?.();
    if (S.aspirations?.[idx]) S.aspirations[idx].choice = S.aspirations[idx].choice === stat ? "" : stat;
    app.render();
    return true;
  }
  if (d.divUp) {
    S.divination ||= { id: "", roll: 0, up: "", down: "", talent: "", autoApply: true };
    S.divination.up = S.divination.up === d.divUp ? "" : d.divUp;
    app.render();
    return true;
  }
  if (d.divDown) {
    S.divination ||= { id: "", roll: 0, up: "", down: "", talent: "", autoApply: true };
    S.divination.down = S.divination.down === d.divDown ? "" : d.divDown;
    app.render();
    return true;
  }
  if (d.divTalent) {
    S.divination ||= { id: "", roll: 0, up: "", down: "", talent: "", autoApply: true };
    S.divination.talent = S.divination.talent === d.divTalent ? "" : d.divTalent;
    app.render();
    return true;
  }
  if (d.gearDetail) { app._showGearDetail(d.gearDetail); return true; }
  if (d.gearExToggle != null) {
    const idx = Number(d.gearExToggle);
    S.gearExchanges ||= {};
    const wasEmpty = !Object.values(S.gearExchanges).some(v => Number(v) > 0);
    if (Number(S.gearExchanges[idx]) > 0) delete S.gearExchanges[idx];
    else S.gearExchanges[idx] = 1;
    if (wasEmpty && Number(S.gearExchanges[idx]) > 0) S.gearUpgradePool = "gear_exchange";
    await app._prepareGear();
    app.render();
    return true;
  }
  if (d.gearExInc != null || d.gearExDec != null) {
    const isInc = d.gearExInc != null;
    const idx = Number(isInc ? d.gearExInc : d.gearExDec);
    S.gearExchanges ||= {};
    const wasEmpty = !Object.values(S.gearExchanges).some(v => Number(v) > 0);
    const cur = Math.max(0, Math.floor(Number(S.gearExchanges[idx]) || 0));
    const next = isInc ? cur + 1 : Math.max(0, cur - 1);
    if (next > 0) S.gearExchanges[idx] = next;
    else delete S.gearExchanges[idx];
    if (wasEmpty && next > 0) S.gearUpgradePool = "gear_exchange";
    await app._prepareGear();
    app.render();
    return true;
  }
  if (d.gpKind) { S.gpKind = d.gpKind; S.gpAll = false; await app._gpPrepare(); app.render(); return true; }
  if (d.gpAdd) {
    const o = (app._gpOptions || []).find(x => x.value === d.gpAdd);
    if (o) S.gp.push({ ref: o.value, name: o.name, img: o.img, rarity: o.rarity, quality: "common" });
    app.render();
    return true;
  }
  if (d.gpDel != null) { S.gp.splice(Number(d.gpDel), 1); app.render(); return true; }
  if (d.upgPool) { S.gearUpgradePool = d.upgPool; await app._prepareUpgrades(); app.render(); return true; }
  if (d.upgKind) { S.gearUpgradeKind = d.upgKind; await app._prepareUpgrades(); app.render(); return true; }
  if (d.upgAdd) {
    const pools = app._upgradePools();
    const pool = pools.find(p => p.id === S.gearUpgradePool) || pools[0];
    const opt = (app._upgOptions || []).find(x => x.value === d.upgAdd);
    if (pool && opt) {
      const used = (S.gearUpgrades || []).filter(u => u.poolId === pool.id).length;
      if (used < pool.maxSlots) {
        (S.gearUpgrades ||= []).push({
          poolId: pool.id, ref: opt.value, name: opt.name, img: opt.img,
          rarity: opt.rarity, target: S.gearUpgradeTarget || pool.targetHint || ""
        });
      }
    }
    app.render();
    return true;
  }
  if (d.upgDel != null) { (S.gearUpgrades || []).splice(Number(d.upgDel), 1); app.render(); return true; }
  if (d.sgpPool) { S.scopedGpPool = d.sgpPool; await app._prepareScopedGp(); app.render(); return true; }
  if (d.sgpKind) { S.scopedGpKind = d.sgpKind; await app._prepareScopedGp(); app.render(); return true; }
  if (d.sgpAdd) {
    const pools = app._scopedGpPools();
    const pool = pools.find(p => p.id === S.scopedGpPool) || pools[0];
    if (pool) {
      S.scopedGp ||= {};
      const list = (S.scopedGp[pool.id] ||= []);
      if (String(d.sgpAdd).startsWith("seerRecord|")) {
        const key = String(d.sgpAdd).split("|")[1];
        const tier = SEER_RECORD_TIERS.find(x => x.key === key);
        if (tier) list.push({ ref: d.sgpAdd, name: tier.name, img: "icons/svg/scroll.svg", rarity: tier.rarity, quality: "common" });
      } else {
        const opt = (app._sgpOptions || []).find(x => x.value === d.sgpAdd);
        if (opt) list.push({ ref: opt.value, name: opt.name, img: opt.img, rarity: opt.rarity, quality: "common" });
      }
    }
    app.render();
    return true;
  }
  if (d.sgpDel != null) {
    const pools = app._scopedGpPools();
    const poolId = S.scopedGpPool || pools[0]?.id || "";
    const list = S.scopedGp?.[poolId];
    if (Array.isArray(list)) list.splice(Number(d.sgpDel), 1);
    app.render();
    return true;
  }
  if (d.wrackUpg) {
    S.wrackTraitUpgrade = S.wrackTraitUpgrade === d.wrackUpg ? "" : d.wrackUpg;
    app.render();
    return true;
  }
  if (d.eldChar && CH.includes(d.eldChar)) {
    const cur = Array.isArray(S.eldanarFriendlyChars) ? [...S.eldanarFriendlyChars] : [];
    const at = cur.indexOf(d.eldChar);
    if (at >= 0) cur.splice(at, 1);
    else if (cur.length < 3) cur.push(d.eldChar);
    S.eldanarFriendlyChars = cur;
    app.render();
    return true;
  }
  if (d.eldSkill) {
    const cur = Array.isArray(S.eldanarFriendlySkills) ? [...S.eldanarFriendlySkills] : [];
    const at = cur.indexOf(d.eldSkill);
    if (at >= 0) cur.splice(at, 1);
    else if (cur.length < 6) cur.push(d.eldSkill);
    S.eldanarFriendlySkills = cur;
    app.render();
    return true;
  }
  if (d.go != null) { if (d.aelTab != null) S.aelOriginTab = d.aelTab; app._go(Number(d.go)); return true; }
  if (d.group != null) { S.group = d.group; app.render(); return true; }

  if (d.reroll != null) {
    ev.stopPropagation();
    const si = Number(d.reroll);
    const b = app.sheet._creationBonusRolls(S.raceKey, app._pastKey(), S.subKey);
    S.sets[si] = app.sheet._rollCharSet(b);
    if (si === S.active) { S.assign = {}; S.armed = null; }
    S.rolled = false;
    app.render();
    return true;
  }
  if (d.set != null) {
    const si = Number(d.set);
    if (si !== S.active) { S.active = si; S.assign = {}; S.armed = null; app.render(); }
    return true;
  }
  if (t.matches(".cg-pool .cg-val")) {
    const vi = Number(d.vi);
    S.armed = S.armed === vi ? null : vi;
    app.render();
    return true;
  }
  if (d.char) {
    if (S.armed != null) app._assign(d.char, S.armed);
    else if (S.assign[d.char] != null) delete S.assign[d.char];
    else return true;
    app.render();
    return true;
  }

  return false;
}

export async function handleActClick(app, d) {
  const S = app.S;
  switch (d.act) {
    case "prev": return app._go(app._stepDir(-1));
    case "next": return app._go(app._stepDir(1));
    case "clear": S.assign = {}; S.armed = null; return app.render();
    case "auto-order": S.assign = {}; CH.forEach((k, i) => { S.assign[k] = i; }); S.armed = null; S.rolled = true; return app.render();
    case "auto-arch": app._autoAssign(); return app.render();
    case "pb-balance": app._balancePointBuy(); return app.render();
    case "pb-reset": app._resetPointBuy(); return app.render();
    case "roll-fate": {
      const tbl = app.race?.fateRoll ? parseFateRollTable(app.race.fateRoll) : null;
      if (!tbl) return;
      const r = (await new Roll(tbl.formula).evaluate()).total;
      const val = evaluateFateRoll(app.race.fateRoll, r);
      S.fateRollDie = r;
      S.fateRollValue = val;
      ui.notifications?.info(`Очки Судьбы (${tbl.formula}): выпало ${r} → ${val}`);
      return app.render();
    }
    case "apt-auto": app._autoAptitudes(); return app.render();
    case "apt-clear": S.aptitudes = []; S.aptSwapSlot = null; return app.render();
    case "nec-roll-dynasty": {
      const picked = NECRON_DYNASTIES[Math.floor((CONFIG.Dice.randomUniform?.() ?? Math.random()) * NECRON_DYNASTIES.length)];
      if (picked) {
        S.necronDynasty = picked.id; S.necronPrinciple = "";
        app._invalidateGear(); app._invalidateTraining();
        ui.notifications?.info(`Династия: ${picked.name}`);
      }
      return app.render();
    }
    case "nec-roll-echo": {
      const r = (await new Roll("1d20").evaluate()).total;
      const picked = NECRON_ECHOES_OF_FLESH.find(e => e.roll === r) || NECRON_ECHOES_OF_FLESH[1];
      S.necronEcho = picked.id;
      app._invalidateTraining();
      ui.notifications?.info(`Отголосок Времени Плоти (1d20 = ${r}): ${picked.name}`);
      return app.render();
    }
    case "nec-roll-quirk": {
      const picked = NECRON_BENIGN_QUIRKS[Math.floor((CONFIG.Dice.randomUniform?.() ?? Math.random()) * NECRON_BENIGN_QUIRKS.length)];
      if (picked) { S.necronQuirk = picked.id; ui.notifications?.info(`Причуда Энграммы: ${picked.name}`); }
      return app.render();
    }
    case "ael-roll-origin": {
      const rnd = list => list[Math.floor((CONFIG.Dice.randomUniform?.() ?? Math.random()) * list.length)];
      const kind = d.originKind || S.aelOriginTab;
      if (kind === "world") {
        const picked = rnd(AELDARI_WORLDS);
        S.aelWorld = picked.id;
        clearPrefixedPicks(S.aelOriginPicks, "world_");
        app._invalidateGear();
        app._invalidateTraining();
        ui.notifications?.info(`Мир-Корабль: ${picked.label}`);
      } else if (kind === "band") {
        const picked = rnd(AELDARI_CORSAIR_BANDS);
        S.aelBand = picked.id; S.solarFlareBrother = "";
        clearPrefixedPicks(S.aelOriginPicks, "band_");
        app._invalidateGear();
        app._invalidateTraining();
        ui.notifications?.info(`Корсарская группа: ${picked.label}`);
      } else if (kind === "district") {
        const legal = DRUKHARI_DISTRICTS.filter(x => (!x.truebornOnly || S.subKey === "truebornDrukhari") && (!x.noTrueborn || S.subKey !== "truebornDrukhari"));
        const picked = rnd(legal.length ? legal : DRUKHARI_DISTRICTS);
        S.drukhariDistrict = picked.id;
        clearPrefixedPicks(S.aelOriginPicks, "district_");
        app._invalidateGear();
        app._invalidateTraining();
        ui.notifications?.info(`Район Комморры: ${picked.label}`);
      } else if (kind === "faction") {
        const cat = S.drukhariFactionCat;
        const pool = cat === "cults" ? DRUKHARI_WYCH_CULTS : cat === "covens" ? DRUKHARI_COVENS : DRUKHARI_KABALS;
        const picked = rnd(pool);
        S.drukhariFaction = picked.id;
        clearPrefixedPicks(S.aelOriginPicks, "faction_");
        app._invalidateGear();
        app._invalidateTraining();
        ui.notifications?.info(`Фракция Друкхари: ${picked.label}`);
      } else if (kind === "masque") {
        const picked = rnd(HARLEQUIN_MASQUES);
        S.harlequinMasque = picked.id;
        clearPrefixedPicks(S.aelOriginPicks, "masque_");
        app._invalidateGear();
        app._invalidateTraining();
        ui.notifications?.info(`Маска Арлекинов: ${picked.label}`);
      } else if (kind === "exworld") {
        const picked = rnd(EXODITE_MAIDEN_WORLDS);
        S.exoditeWorld = picked.id;
        ui.notifications?.info(`Девичий Мир: ${picked.label}`);
      }
      return app.render();
    }
    case "ael-clear-origin": {
      const kind = d.originKind || S.aelOriginTab;
      if (kind === "world") { S.aelWorld = ""; clearPrefixedPicks(S.aelOriginPicks, "world_"); }
      else if (kind === "band") { S.aelBand = ""; S.solarFlareBrother = ""; clearPrefixedPicks(S.aelOriginPicks, "band_"); }
      else if (kind === "district") { S.drukhariDistrict = ""; clearPrefixedPicks(S.aelOriginPicks, "district_"); }
      else if (kind === "faction") { S.drukhariFaction = ""; clearPrefixedPicks(S.aelOriginPicks, "faction_"); }
      else if (kind === "masque") { S.harlequinMasque = ""; clearPrefixedPicks(S.aelOriginPicks, "masque_"); }
      app._invalidateGear();
      app._invalidateTraining();
      return app.render();
    }
    case "aspir-roll-all": {
      app._syncAspirationTables?.();
      const align = app._aspirAlign?.() || S.align;
      const tables = aspirationTablesFor(align);
      const rolled = [];
      for (let i = 0; i < tables.length; i++) {
        const r = (await new Roll("1d10").evaluate()).total;
        const id = `${tables[i].key}:${r}`;
        const e = aspirationById(id);
        S.aspirations[i] = { id, choice: "", up: "", down: ["", ""] };
        rolled.push(`${tables[i].label}: ${e?.name || r}`);
      }
      ui.notifications.info(`Стремления (3×d10): ${rolled.join(" · ")}`);
      return app.render();
    }
    case "aspir-clear-all":
      S.aspirations = [0, 1, 2].map(() => ({ id: "", choice: "", up: "", down: ["", ""] }));
      return app.render();
    case "div-roll": {
      const r = (await new Roll("1d100").evaluate()).total;
      const entry = divinationByRoll(r);
      S.divination = {
        id: entry?.id || "", roll: r, up: "", down: "", talent: "",
        autoApply: S.divination?.autoApply !== false
      };
      ui.notifications.info(`Предсказание: d100 = ${String(r).padStart(2, "0")} → «${entry?.name || "?"}»`);
      return app.render();
    }
    case "div-clear":
      S.divination = { id: "", roll: 0, up: "", down: "", talent: "", autoApply: S.divination?.autoApply !== false };
      return app.render();
    case "gp-all": S.gpAll = true; return app.render();
    case "loy-roll": {
      const r = await new Roll("1d10").evaluate();
      const o = loyalOriginByRoll(r.total); if (o) { S.loyOrigin = o.name; S.loyPick = []; }
      app._invalidateTraining();
      ui.notifications.info(`Происхождение: 1d10 = ${r.total} — ${o?.name || "?"}`);
      return app.render();
    }
    case "hw-roll": {
      const r = (await new Roll("1d26").evaluate()).total;
      const picked = HOMEWORLDS[Math.max(0, Math.min(HOMEWORLDS.length - 1, r - 1))];
      if (picked) {
        const prev = ensureHomeworldState(S);
        S.homeworld = {
          key: picked.key,
          autoApply: prev.autoApply !== false,
          search: "",
          statPick: "", optionId: "", skillPick: "", talentPick: "",
          customSpec: "", friendlyLores: [], corRollVal: 0
        };
        app._invalidateTraining();
        ui.notifications?.info(`Родной мир: 1d26 = ${r} → ${picked.name} (${picked.modsText})`);
      }
      return app.render();
    }
    case "hw-clear": {
      const prev = ensureHomeworldState(S);
      S.homeworld = {
        key: "",
        autoApply: prev.autoApply !== false,
        search: prev.search || "",
        statPick: "", optionId: "", skillPick: "", talentPick: "",
        customSpec: "", friendlyLores: [], corRollVal: 0
      };
      app._invalidateTraining();
      return app.render();
    }
    case "hw-roll-cor": {
      const hw = ensureHomeworldState(S);
      const entry = homeworldByKey(hw.key);
      const formula = entry?.fx?.corRoll;
      if (formula) {
        const r = (await new Roll(formula).evaluate()).total;
        hw.corRollVal = Math.max(1, Number(r) || 1);
        ui.notifications?.info(`${entry.name}: стартовая Порча (${formula}) = ${hw.corRollVal}`);
      }
      return app.render();
    }
    case "arch-roll-cor": {
      const arch = app.arch;
      const formula = typeof arch?.startCor === "string" ? arch.startCor.trim() : "";
      if (formula && /[dк]/i.test(formula)) {
        const clean = formula.replace(/^\+/, "").replace(/(\d*)\s*[кК]\s*(\d+)/g, (_, n, f) => `${n || "1"}d${f}`);
        const roll = await new Roll(clean).evaluate();
        const dice = (roll.dice || []).flatMap(d => (d.results || []).map(x => Number(x.result) || 0)).filter(n => n > 0);
        S.archCorRollVal = Math.max(1, Number(roll.total) || 1);
        S.archCorRollDice = dice;
        const detail = dice.length > 1 ? ` (${dice.join(" + ")})` : "";
        ui.notifications?.info(`${arch.name}: стартовая Порча (${formula}) = ${S.archCorRollVal}${detail}`);
      }
      return app.render();
    }
    case "hw-lore-add":
      return app._addCustomHomeworldLore();
    case "tarot-flip": {
      const idx = Math.floor(Math.random() * TAROT_CIPHERS.length);
      S.tarot = TAROT_CIPHERS[idx];
      S.infBonus = Math.ceil((CONFIG.Dice.randomUniform?.() ?? Math.random()) * 5) || 1;
      return app.render();
    }
    case "random": return app._randomize();
    case "restart": {
      const ok = await foundry.applications.api.DialogV2.confirm({
        classes: ["warhammer-dbc"],
        window: { title: "Начать заново" },
        content: "<p>Сбросить все выборы мастера и черновик?</p>",
        rejectClose: false
      });
      if (!ok) return;
      app._dropDraft(); app._resetState(); return app.render();
    }
    case "portrait": {
      const FP = foundry.applications.apps.FilePicker.implementation;
      return new FP({ type: "image", current: S.img, callback: p => { S.img = p; app.render(); } }).browse();
    }
    case "create": return app._create();
  }
}
