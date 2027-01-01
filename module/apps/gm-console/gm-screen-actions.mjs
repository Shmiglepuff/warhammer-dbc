// module/apps/gm-console/gm-screen-actions.mjs
// Лаунчер окон warhammer-dbc и диалоги действий отряда/героев для Ширмы Ведущего.

import { esc, signedMod, refuse } from "./util.mjs";
import { batchUpdateActors } from "../../helpers/batch-update.mjs";
import { postSimpleCard } from "./cards.mjs";
import {
  getPartyActors, getSkillsList, rollSkillCheck,
  applyDamage, applyHealing, getConditions, toggleCondition, grantAward
} from "./adapter.mjs";

export async function runQuickCombat(ev) {
  const combat = globalThis.game?.combat;
  if (combat?.started) {
    if (ev.shiftKey) await combat.endCombat?.();
    else await combat.nextTurn?.();
    return true;
  }
  const sc = globalThis.canvas?.scene;
  if (!sc) { refuse("Нет активной сцены."); return false; }
  const toks = globalThis.canvas?.tokens?.controlled?.length
    ? globalThis.canvas.tokens.controlled
    : (globalThis.canvas?.tokens?.placeables ?? []).filter(t => t?.actor && !t.document?.hidden);
  if (!toks.length) { refuse("На сцене нет токенов для начала боя."); return false; }
  const cbt = combat ?? await globalThis.Combat.create({ scene: sc.id });
  const existing = new Set([...(cbt.combatants ?? [])].map(c => c.tokenId));
  const toAdd = toks.filter(t => !existing.has(t.id)).map(t => ({ tokenId: t.id, sceneId: sc.id, actorId: t.actor?.id }));
  if (toAdd.length) await cbt.createEmbeddedDocuments("Combatant", toAdd);
  await cbt.rollNPC?.();
  await cbt.startCombat?.();
  return true;
}

export async function openCatalogForActor(actor) {
  const DialogV2 = globalThis.foundry?.applications?.api?.DialogV2;
  const groups = [
    { key: "armory", label: "Оружие, Броня, Щиты и Боеприпасы", packs: ["warhammer-dbc.weapons", "warhammer-dbc.armor", "warhammer-dbc.shields", "warhammer-dbc.ammunition", "warhammer-dbc.weapon-mods", "warhammer-dbc.armor-mods"] },
    { key: "gear",   label: "Снаряжение, Инструменты, Химия и Импланты", packs: ["warhammer-dbc.gear", "warhammer-dbc.tools", "warhammer-dbc.chemistry", "warhammer-dbc.implants"] },
    { key: "powers", label: "Псайкана, Техночудеса и Силы Навигатора", packs: ["warhammer-dbc.psychic-powers", "warhammer-dbc.tech-powers", "warhammer-dbc.navigator-powers"] },
    { key: "traits", label: "Таланты, Черты, Мутации и Болезни", packs: ["warhammer-dbc.talents", "warhammer-dbc.traits", "warhammer-dbc.mutations", "warhammer-dbc.diseases"] }
  ];
  const picked = await DialogV2.prompt({
    window: { title: `Каталог 23 паков → ${actor.name}` },
    classes: ["warhammer-dbc", "wh-gmc-dlg"],
    content: `<label style="display:flex;flex-direction:column;gap:4px"><span>Раздел компендиумов</span><select name="grp">${groups.map(g => `<option value="${g.key}">${esc(g.label)}</option>`).join("")}</select></label>`,
    ok: { label: "Открыть каталог", callback: (_e, btn) => btn.form.elements.grp.value },
    rejectClose: false
  });
  const grp = groups.find(g => g.key === picked);
  if (!grp) return;
  const { openLibraryBrowser } = await import("../library-browser.mjs");
  const prepare = grp.key === "powers"
    ? async (data, doc) => {
        if (data?.type !== "psychicPower") return true;
        const { promptSigillitePsyPurchase } = await import("../../sheets/character/psy-dialog.mjs");
        return promptSigillitePsyPurchase(actor, data, doc);
      }
    : null;
  return openLibraryBrowser(actor, { title: `${grp.label} → ${actor.name}`, packs: grp.packs, prepare });
}

export async function launchGmApp(app) {
  const api = globalThis.game?.warhammerDBC || {};
  switch (app) {
    case "quickNpc":          return (await import("./quick-actions.mjs")).openImprovNpcDialog();
    case "tableLoot":         return (await import("./quick-actions.mjs")).openTableLootDialog();
    case "campaignHub":       return (await import("./campaign-hub.mjs")).openCampaignHub();
    case "endSession":        return (await import("./campaign-hub.mjs")).openCampaignHub("wizard");
    case "clocks":            return (await import("./clocks-timers.mjs")).openClocksTimers();
    case "soundboard":        return (await import("./soundboard.mjs")).openSoundboard();
    case "handouts":          return (await import("./handouts-spotlight.mjs")).openHandoutsApp();
    case "spotlight":         return (await import("./handouts-spotlight.mjs")).openSpotlightDialog();
    case "volleyAttack":      return (await import("./combat-enhancements.mjs")).openOutnumberingVolleyDialog();
    case "batchTokens":       return (await import("./combat-enhancements.mjs")).openBatchTokensDialog();
    case "chaseStealth":      return (await import("./chase-stealth-40k.mjs")).openChaseStealth();
    case "encounterDirector": return (await import("./encounter-director.mjs")).openEncounterDirector();
    case "encounterBuilder":  return (await import("./encounter-builder.mjs")).openEncounterBuilder();
    case "gmGenerators":      return (await import("./gm-generators-40k.mjs")).openGmGenerators();
    case "downtime":          return (await import("./downtime-40k.mjs")).openDowntime40k();
    case "enrichersHelp":     return (await import("./enrichers.mjs")).openEnrichersGuideDialog();
    case "bestiary":          return api.openBestiary?.();
    case "squadGen":          return api.openBestiary?.({ tab: "generator" });
    case "shipForge":         return api.openBestiary?.({ tab: "ships" });
    case "battleHq":          return api.openBattleHQ?.();
    case "commandConsole":    return api.openCommandConsole?.();
    case "hackHub":           return api.openHackHub?.();
    case "sector":            return api.toggleSectorDrawer?.(true);
    case "systemsOverview":   return api.openSystemsOverview?.();
    case "environment":       return api.openEnvironment?.();
    case "veil":              return api.openVeilMystic?.();
    case "tarot":             return api.openTarotReader?.();
    case "nightWidget":       return (await import("../../nightlords/widget.mjs")).toggleNightWidget?.();
    case "nightGuide":        return (await import("../../nightlords/guide.mjs")).openNightGuide?.();
    case "sceneNexus":        return api.openSceneNexus?.();
    case "trade":             return api.openTradeExchange?.();
    case "marketEditor":      return (await import("../trade-market-editor.mjs")).openMarketEditorDialog?.();
    case "relations":         return api.openRelationsGraph?.();
    case "cogitator":         return api.openCogitatorManager?.();
    case "cyberHack": {
      const a = globalThis.canvas?.tokens?.controlled?.[0]?.actor || getPartyActors()[0];
      if (!a) return refuse("Выделите актёра для консоли Ноосферы.");
      return (await import("../cyber-hack-console.mjs")).openCyberHackConsole?.(a);
    }
    case "craft":             return api.openCraftWorkshop?.();
    case "surgeon":           return api.openSurgeon?.(globalThis.canvas?.tokens?.controlled?.[0]?.actor || getPartyActors()[0]);
    case "rigManager":        return api.openRigManager?.(globalThis.canvas?.tokens?.controlled?.[0]?.actor || getPartyActors()[0]);
    case "systemSettings":    return api.openSettings?.();
    case "sessionRecap":      return api.openSessionRecap?.() ?? (await import("../session-recap.mjs")).openSessionRecapDialog?.();
    case "worldSetupWizard":  return api.openWorldSetupWizard?.() ?? (await import("../world-setup-wizard.mjs")).openWorldSetupWizard?.();
    case "changelog":         return (await import("../changelog.mjs")).openChangelog?.();
    case "syncWorld":         return api.syncWorldActors?.({ reason: "manual" });
    case "catalogGrant": {
      const a = globalThis.canvas?.tokens?.controlled?.[0]?.actor || getPartyActors()[0];
      if (!a) return refuse("Выделите токен героя для выдачи предмета из компендиумов.");
      return openCatalogForActor(a);
    }
    default: return null;
  }
}

export async function openCorruptionRiteDialog(actor) {
  if (!actor) return;
  const DialogV2 = globalThis.foundry?.applications?.api?.DialogV2;
  const rite = await DialogV2.wait({
    window: { title: `Душа и Порча: ${actor.name}` },
    classes: ["warhammer-dbc", "wh-gmc-dlg"],
    content: `<p class="gmc-muted">Выберите ритуал (Лоялист ↔ Ренегат ↔ Еретик / Очищение):</p>`,
    buttons: [
      { action: "purify", label: "Очищение от Порчи", default: true },
      { action: "fall", label: "Падение во Тьму" },
      { action: "redeem", label: "Искупление" }
    ],
    rejectClose: false
  });
  if (!rite) return;
  const mod = await import("../../loyalists/corruption.mjs");
  if (rite === "purify") return mod.openPurification?.(actor);
  if (rite === "fall") return mod.openFall?.(actor);
  if (rite === "redeem") return mod.openRedemption?.(actor);
}

export async function openQuickVitalDialog(actor) {
  if (!actor) return false;
  const DialogV2 = globalThis.foundry?.applications?.api?.DialogV2;
  const w = actor.system?.wounds || {};
  const f = actor.system?.fatigue || {};
  const res = await DialogV2.prompt({
    window: { title: `Ресурсы: ${actor.name}` },
    classes: ["warhammer-dbc", "wh-gmc-dlg"],
    content: `<div class="gmc-form-grid">
      <label><span>Урон (прямой, −Раны)</span><input type="number" name="dmg" value="0" min="0"></label>
      <label><span>Исцеление (+Раны, тек. ${w.value ?? 0}/${w.max ?? 0})</span><input type="number" name="heal" value="0" min="0"></label>
      <label><span>Δ Усталость (тек. ${f.value ?? 0}/${f.max ?? 0})</span><input type="number" name="fat" value="0" step="1"></label>
      <label><span>Δ Крит-урон (тек. ${w.critical ?? 0})</span><input type="number" name="crit" value="0" step="1"></label>
    </div>`,
    ok: {
      label: "Применить",
      callback: (_e, btn) => ({
        dmg: Number(btn.form.elements.dmg.value) || 0,
        heal: Number(btn.form.elements.heal.value) || 0,
        fat: Number(btn.form.elements.fat.value) || 0,
        crit: Number(btn.form.elements.crit.value) || 0
      })
    },
    rejectClose: false
  });
  if (!res) return false;
  if (res.dmg > 0) await applyDamage(actor, { direct: true, amount: res.dmg });
  if (res.heal > 0) await applyHealing(actor, res.heal);
  const upd = {};
  const liveFat = Number(actor.system?.fatigue?.value) || 0;
  const liveCrit = Number(actor.system?.wounds?.critical) || 0;
  if (res.fat) upd["system.fatigue.value"] = Math.max(0, liveFat + res.fat);
  if (res.crit) upd["system.wounds.critical"] = Math.max(0, liveCrit + res.crit);
  if (Object.keys(upd).length) await actor.update(upd);
  return true;
}

export async function openPickStatusDialog(actor) {
  if (!actor) return false;
  const DialogV2 = globalThis.foundry?.applications?.api?.DialogV2;
  const cond = actor.system?.conditions || {};
  const rows = getConditions().map(st => {
    const on = Boolean((st.key && cond[st.key]) || actor.effects?.some?.(e => e.statuses?.has?.(st.id)));
    return `<label class="gmc-st-pick"><input type="checkbox" name="st" value="${esc(st.id)}" ${on ? "checked" : ""}><span>${esc(st.name)}</span></label>`;
  }).join("");
  const picked = await DialogV2.prompt({
    window: { title: `Состояния: ${actor.name}` },
    classes: ["warhammer-dbc", "wh-gmc-dlg"],
    content: `<div class="gmc-st-grid">${rows}</div>`,
    ok: {
      label: "Сохранить",
      callback: (_e, btn) => [...btn.form.querySelectorAll("input[name='st']")].map(i => ({ id: i.value, on: i.checked }))
    },
    rejectClose: false
  });
  if (!picked) return false;
  for (const row of picked) {
    const st = getConditions().find(s => s.id === row.id);
    const cur = Boolean((st?.key && cond[st.key]) || actor.effects?.some?.(e => e.statuses?.has?.(row.id)));
    if (cur !== row.on) await toggleCondition(actor, row.id, row.on);
  }
  return true;
}

export async function openGrantRewardDialog(actors) {
  if (!actors.length) { refuse("Нет выбранных героев."); return false; }
  const DialogV2 = globalThis.foundry?.applications?.api?.DialogV2;
  const data = await DialogV2.prompt({
    window: { title: `Награда отряду (${actors.length})` },
    classes: ["warhammer-dbc", "wh-gmc-dlg"],
    content: `<div class="gmc-form-grid">
      <label><span>Опыт (XP)</span><input type="number" name="xp" value="200" step="50"></label>
      <label><span>Фактор Прибыли</span><input type="number" name="pf" value="0" step="1"></label>
      <label><span>Судьба / Бесчестье</span><input type="number" name="fate" value="0" step="1"></label>
      <label><span>Порча</span><input type="number" name="corruption" value="0" step="1"></label>
      <label><span>Безумие</span><input type="number" name="insanity" value="0" step="1"></label>
      <label class="gmc-span2"><span>Причина / заметка</span><input type="text" name="reason" placeholder="За успешную операцию…"></label>
    </div>`,
    ok: {
      label: "Выдать",
      callback: (_e, btn) => ({
        xp: Number(btn.form.elements.xp.value) || 0,
        pf: Number(btn.form.elements.pf.value) || 0,
        fate: Number(btn.form.elements.fate.value) || 0,
        corruption: Number(btn.form.elements.corruption.value) || 0,
        insanity: Number(btn.form.elements.insanity.value) || 0,
        reason: btn.form.elements.reason.value.trim()
      })
    },
    rejectClose: false
  });
  if (!data) return false;
  await grantAward(actors, data);
  return true;
}

export async function openBulkVitalDialog(actors) {
  if (!actors.length) { refuse("Нет выбранных героев."); return false; }
  const DialogV2 = globalThis.foundry?.applications?.api?.DialogV2;
  const stOpts = `<option value="">— не менять —</option>`
    + getConditions().map(s => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join("");
  const data = await DialogV2.prompt({
    window: { title: `Массовая правка (${actors.length})` },
    classes: ["warhammer-dbc", "wh-gmc-dlg"],
    content: `<div class="gmc-form-grid">
      <label><span>Прямой урон (−Раны)</span><input type="number" name="dmg" value="0" min="0"></label>
      <label><span>Исцеление (+Раны)</span><input type="number" name="heal" value="0" min="0"></label>
      <label><span>Δ Усталость</span><input type="number" name="fat" value="0" step="1"></label>
      <label><span>Наложить статус</span><select name="status">${stOpts}</select></label>
    </div>`,
    ok: {
      label: "Применить ко всем",
      callback: (_e, btn) => ({
        dmg: Number(btn.form.elements.dmg.value) || 0,
        heal: Number(btn.form.elements.heal.value) || 0,
        fat: Number(btn.form.elements.fat.value) || 0,
        status: btn.form.elements.status.value
      })
    },
    rejectClose: false
  });
  if (!data) return false;
  const fatBatch = [];
  for (const a of actors) {
    if (data.dmg > 0) await applyDamage(a, { direct: true, amount: data.dmg });
    if (data.heal > 0) await applyHealing(a, data.heal);
    if (data.fat) {
      const cur = Number(a.system?.fatigue?.value) || 0;
      fatBatch.push({ actor: a, patch: { "system.fatigue.value": Math.max(0, cur + data.fat) } });
    }
    if (data.status) await toggleCondition(a, data.status, true);
  }
  if (fatBatch.length) await batchUpdateActors(fatBatch);
  return true;
}

export async function runPartyRestDialog(actors) {
  if (!actors.length) { refuse("Нет выбранных героев."); return false; }
  const DialogV2 = globalThis.foundry?.applications?.api?.DialogV2;
  const ok = await DialogV2.confirm({
    window: { title: "Отдых отряда" },
    classes: ["warhammer-dbc", "wh-gmc-dlg"],
    content: `<p>Восстановить <b>Усталость</b>, <b>Когницию</b> и <b>Энергию</b> до максимума (и +2 Раны) у ${actors.length} героев?</p>`,
    rejectClose: false
  });
  if (!ok) return false;
  const worldBatch = [];
  const synthActors = [];
  for (const a of actors) {
    const s = a.system || {};
    const upd = { "system.fatigue.value": 0 };
    if (s.conditions) upd["system.conditions.fatigued"] = false;
    if ((Number(s.cognition?.max) || 0) > 0) upd["system.cognition.value"] = Number(s.cognition.max);
    if ((Number(s.energy?.max) || 0) > 0) upd["system.energy.value"] = Number(s.energy.max);
    const wMax = Number(s.wounds?.max) || 0;
    const wCur = Number(s.wounds?.value) || 0;
    if (wMax > 0 && wCur < wMax) upd["system.wounds.value"] = Math.min(wMax, wCur + 2);
    if (!a.isToken && a.id && typeof globalThis.Actor?.updateDocuments === "function") {
      worldBatch.push({ _id: a.id, ...upd });
    } else {
      synthActors.push([a, upd]);
    }
  }
  if (worldBatch.length) await globalThis.Actor.updateDocuments(worldBatch);
  if (synthActors.length) await Promise.all(synthActors.map(([a, upd]) => a.update(upd)));
  await postSimpleCard(null, "Отдых отряда", `<p>Отдохнули: ${esc(actors.map(a => a.name).join(", "))}. Усталость снята, пулы восстановлены (+2 Раны).</p>`, {
    icon: "fa-solid fa-bed"
  });
  return true;
}

export async function runSecretRollDialog() {
  const DialogV2 = globalThis.foundry?.applications?.api?.DialogV2;
  const data = await DialogV2.prompt({
    window: { title: "Тайный бросок за ширмой ГМа" },
    classes: ["warhammer-dbc", "wh-gmc-dlg"],
    content: `<div class="gmc-form-grid">
      <label class="gmc-span2"><span>Формула</span><input type="text" name="formula" value="1d100" autofocus></label>
      <label class="gmc-span2"><span>Подпись</span><input type="text" name="label" placeholder="Скрытая проверка…"></label>
    </div>`,
    ok: {
      label: "Бросить (только ГМу)",
      callback: (_e, btn) => ({ formula: btn.form.elements.formula.value.trim() || "1d100", label: btn.form.elements.label.value.trim() })
    },
    rejectClose: false
  });
  if (!data) return;
  const roll = await new globalThis.Roll(data.formula).evaluate();
  await postSimpleCard(null, data.label || `Тайный бросок: ${data.formula}`, `<div class="gmc-roll-line"><span class="gmc-roll-val">${roll.total}</span><span class="gmc-roll-thr">${esc(data.formula)}</span></div>`, {
    icon: "fa-solid fa-eye-slash",
    rolls: [roll],
    messageMode: "gm"
  });
}

export async function runSecretGroupCheck(actors, skillKey, mod) {
  if (!actors.length) return refuse("Нет выбранных героев.");
  const rows = [];
  for (const a of actors) {
    const r = await rollSkillCheck(a, skillKey, { mod, messageMode: "gm" });
    if (r) {
      rows.push(`<tr><td>${esc(a.name)}</td><td>${r.result.roll.total} / ${r.threshold}</td><td class="${r.result.success ? "roll-success" : "roll-failure"}">${r.result.success ? `+${r.result.deg}` : `−${r.result.deg}`}</td></tr>`);
    }
  }
  if (rows.length > 1) {
    const skLbl = getSkillsList().find(s => s.key === skillKey)?.label || skillKey;
    await postSimpleCard(null, `Сводка тайной проверки: ${skLbl}`, `<table class="gmc-mini-tbl"><thead><tr><th>Герой</th><th>Бросок</th><th>Итог</th></tr></thead><tbody>${rows.join("")}</tbody></table>`, {
      subtitle: `Мод ${signedMod(mod)}`,
      icon: "fa-solid fa-eye-slash",
      messageMode: "gm"
    });
  }
}
