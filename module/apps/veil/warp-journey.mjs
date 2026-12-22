// module/apps/veil/warp-journey.mjs
// Вкладка «Навигация» и шаги Варп-путешествия (с корректным фоллбэком удалённого навигатора).

import { evalTest, signedDeg } from "../../helpers/test.mjs";
import { veilTotal, veilLevelInfo, veilNavMod } from "../../constants/veil.mjs";
import { buildRitualSkills } from "../../constants/rituals.mjs";
import {
  ROUTE_STABILITY, JOURNEY_DURATION, GUIDE_ESTIMATE, ENTRY_LOCATIONS, jumpDurationMult,
  WARP_ENCOUNTERS, WARP_INVASIONS, INACCURATE_EXIT, WARP_STORMS, lookupTable, degWord
} from "../../constants/warp-travel.mjs";
import { veilIcon } from "../../constants/veil-icons.mjs";
import { readVeil, veilShift } from "../../helpers/veil-state.mjs";
import { chatMode, applyChatMode, clamp } from "../../helpers/utils.mjs";
import { esc } from "../../helpers/html.mjs";
import { _newJourney, currentScene, resolveNavigator } from "./state.mjs";
import { evaluateShipWarpRiftHazard, applyRiftOverride, neutralRiftHazard } from "./rift-context.mjs";

const _signed = (n) => `${Number(n) >= 0 ? "+" : ""}${Number(n) || 0}`;

function readSectorAtlasSafe() {
  try { return globalThis.game?.settings?.get?.("warhammer-dbc", "sectorAtlas") || null; } catch { return null; }
}

/** Оценить активные эффекты Варп-разломов и Штормов для корабля из состояния путешествия. */
export function resolveJourneyRiftHazard(journey, { sectorAtlas = null, actors = null } = {}) {
  const shipId = journey?.shipId || "";
  if (!shipId) return { raw: neutralRiftHazard(), active: neutralRiftHazard() };
  const actorPool = actors ?? globalThis.game?.actors ?? null;
  const shipActor = actorPool?.get ? actorPool.get(shipId) : { id: shipId };
  const atlasData = sectorAtlas ?? readSectorAtlasSafe();
  const raw = evaluateShipWarpRiftHazard({
    shipActor: shipActor || { id: shipId },
    sectorAtlas: atlasData,
    starSystems: actorPool
  });
  const active = applyRiftOverride(raw, Boolean(journey?.ignoreRiftHazard));
  return { raw, active };
}

function buildRiftBreakdownHtml(activeRift, { showVeil = false, showPsy = false, showNav = false, showEnc = false, gellar = "ok" } = {}) {
  if (!activeRift?.hasHazard) return "";
  const parts = [];
  if (showVeil && activeRift.veilBonus) parts.push(`Завеса <b>+${activeRift.veilBonus}</b>`);
  if (showPsy && activeRift.psyPhenomenaMod) parts.push(`Псих. феномены <b>+${activeRift.psyPhenomenaMod}</b>`);
  if (showNav && activeRift.navPenalty) parts.push(`Навигация <b>${activeRift.navPenalty}</b>`);
  if (showEnc && activeRift.encounterBonus) parts.push(`Столкновения <b>+${activeRift.encounterBonus}</b>`);
  const gellarWarn = (activeRift.gellarRequired && gellar !== "ok")
    ? `<div style="margin-top:3px;color:var(--wh-fail, #f08080);font-weight:700;">⚠ Требуется исправное Поле Геллера!</div>`
    : "";
  const srcList = (activeRift.sources || []).map(s => esc(s)).join(" · ");
  return `<div class="roll-threshold" style="margin-top:4px;padding:5px 7px;border-left:3px solid #c94898;background:rgba(128, 32, 108, 0.14);">
    <b style="color:#e68cc8;">⟁ Влияние Варп-разломов и Штормов:</b> ${parts.join(" · ") || "активно"}
    ${srcList ? `<div style="font-size:0.86em;opacity:0.88;margin-top:2px;">${srcList}</div>` : ""}
    ${gellarWarn}
  </div>`;
}

export function journeySkillTotal(actor, value) {
  if (!actor || !value) return null;
  return buildRitualSkills(actor).find(s => s.value === value)?.total ?? null;
}

export function buildJourneyData(app) {
  const J = app.journey;
  const ships = game.actors.filter(a => a.type === "ship" && (game.user.isGM || a.isOwner))
    .map(a => ({ id: a.id, name: a.name })).sort((x, y) => x.name.localeCompare(y.name, "ru"));
  if (!ships.find(s => s.id === J.shipId)) J.shipId = ships[0]?.id || "";
  const ship = game.actors.get(J.shipId) || null;
  const { raw: riftHazard, active: activeRift } = resolveJourneyRiftHazard(J);
  const occMod = J.occulum === "damaged" ? -20 : (J.occulum === "destroyed" ? -40 : 0);
  const navMod = occMod + (J.emergency ? -20 : 0) + (J.beaconMod || 0) + (activeRift.navPenalty || 0);

  const nav = resolveNavigator(app);
  const skills = nav ? buildRitualSkills(nav) : [];
  const pick = (cur, hints) => {
    if (skills.find(s => s.value === cur)) return cur;
    const m = skills.find(s => hints.some(h => s.label.toLowerCase().includes(h)));
    return (m || skills[0])?.value || "";
  };
  J.senseSkill = pick(J.senseSkill, ["psynisc", "псио", "психонаук", "чуть"]);
  J.navSkill   = pick(J.navSkill,   ["navig", "навиг"]);
  J.helmSkill  = pick(J.helmSkill,  ["operate", "управл", "void", "пуст", "кораб"]);
  const opts = (cur) => skills.map(s => ({ value: s.value, label: s.label, selected: s.value === cur }));

  return {
    ships: ships.map(s => ({ ...s, selected: s.id === J.shipId })),
    shipId: J.shipId,
    shipName: ship?.name || "", hasNav: !!nav,
    gellar: J.gellar, occulum: J.occulum, warpEngineDmg: J.warpEngineDmg, emergency: J.emergency,
    ignoreRiftHazard: Boolean(J.ignoreRiftHazard),
    riftHazard,
    riftActive: Boolean(riftHazard.hasHazard && !J.ignoreRiftHazard),
    riftVeilSigned: _signed(riftHazard.veilBonus),
    riftPsySigned: _signed(riftHazard.psyPhenomenaMod),
    riftNavSigned: _signed(riftHazard.navPenalty),
    riftEncSigned: _signed(riftHazard.encounterBonus),
    entryLoc: J.entryLoc, entryLocations: ENTRY_LOCATIONS.map(l => ({ ...l, selected: l.key === J.entryLoc })),
    stability: J.stability, stabilityMult: J.stabilityMult,
    baseDuration: J.baseDuration, beaconMod: J.beaconMod, days: J.days,
    senseSkills: opts(J.senseSkill), navSkills: opts(J.navSkill), helmSkills: opts(J.helmSkill),
    occMod, navMod, occModSigned: (occMod >= 0 ? "+" : "") + occMod, navModSigned: (navMod >= 0 ? "+" : "") + navMod
  };
}

export function occNavMod(journey, riftHazardOverride = undefined) {
  const base = (journey?.occulum === "damaged" ? -20 : journey?.occulum === "destroyed" ? -40 : 0)
    + (journey?.emergency ? -20 : 0) + (journey?.beaconMod || 0);
  if (journey?.ignoreRiftHazard) return base;
  const riftPen = riftHazardOverride !== undefined
    ? (Number(riftHazardOverride?.navPenalty) || 0)
    : (resolveJourneyRiftHazard(journey).active.navPenalty || 0);
  return base + riftPen;
}

export async function rollNavTest(eff) {
  const roll = await new Roll("1d100").evaluate();
  const rv = roll.total;
  const deg = signedDeg(rv, eff);
  return { roll, rv, eff, deg, success: deg > 0 };
}

export async function postJourneyCard(title, tier, body, rolls = []) {
  const rollMode = chatMode();
  const dice = rolls.length
    ? `<details class="roll-dice-details"><summary>📊 Кубы</summary>${(await Promise.all(rolls.map(r => r.render()))).join("")}</details>` : "";
  await ChatMessage.create(applyChatMode({
    speaker: { alias: "Варп-Навигация" },
    content: `<div class="wh-roll-result wh-warp-card wv-tier-${tier}"><div class="roll-header">${title}</div>${body}${dice}</div>`,
    rolls, sound: rolls.length ? CONFIG.sounds.dice : undefined
  }, rollMode));
}

export async function rollNavigation(app) {
  const actor = resolveNavigator(app);
  if (!actor) { ui.notifications?.warn("Навигация: выберите навигатора."); return; }
  const base = journeySkillTotal(actor, app.journey.navSkill) ?? -20;
  const total = veilTotal(readVeil(currentScene(), app._uiState?.scope));
  const mod = veilNavMod(total);
  const { active: activeRift } = resolveJourneyRiftHazard(app.journey);
  const riftPen = activeRift.navPenalty || 0;
  const eff = base + mod + riftPen;
  const roll = await new Roll("1d100").evaluate();
  const rv = roll.total;
  const { success, deg } = evalTest(rv, eff);
  const info = veilLevelInfo(total);
  const riftHtml = buildRiftBreakdownHtml(activeRift, { showNav: true, gellar: app.journey.gellar });
  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `
      <div class="wh-roll-result">
        <div class="roll-header">${veilIcon("compass")} Навигация в Варпе — ${esc(actor.name)}</div>
        <div class="roll-threshold">Навигация: <b>${base}</b> ${mod >= 0 ? "+" : ""}${mod} (завеса ${info.label})${riftPen ? ` ${riftPen} (разлом/шторм)` : ""} → Порог: <b>${eff}</b></div>
        <div class="roll-dice">Бросок: <b>${rv}</b></div>
        <div class="roll-outcome">${success
          ? `<span class="roll-success">Курс проложен — ${deg} ст.</span>`
          : `<span class="roll-failure">Сбился с курса — ${deg} ст. (риск варп-инцидента)</span>`}</div>
        ${riftHtml}
      </div>`,
    rolls: [roll], sound: CONFIG.sounds.dice
  }, chatMode()));
}

export async function postNavPower(app, id) {
  const actor = resolveNavigator(app);
  const item = actor?.items.get(id);
  if (!item) return;
  const s = item.system;
  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="wh-roll-result">
      <div class="roll-header">${veilIcon("eye")} Сила Навигатора: ${esc(item.name)}</div>
      ${s.action ? `<div class="roll-threshold">Действие: <b>${esc(s.action)}</b>${s.range ? ` · Дальность: ${esc(s.range)}` : ""}</div>` : ""}
      ${s.effect ? `<div class="roll-threshold">${esc(s.effect)}</div>` : ""}
    </div>`
  }, chatMode()));
}

export const journeyActions = {
  async rollStability(app) {
    const r = await new Roll("1d10").evaluate();
    const row = lookupTable(ROUTE_STABILITY, r.total);
    Object.assign(app.journey, { stability: row.name, stabilityMult: row.durMult, psyMod: row.psyMod || 0, beaconHidden: !!row.beaconHidden });
    app.render(false);
    await postJourneyCard(`${veilIcon("die")} Стабильность маршрута — ${esc(row.name)}`, "stable",
      `<div class="roll-dice">1d10: <b>${r.total}</b> → длительность ×${row.durMult}</div><div class="roll-threshold">${esc(row.effect)}</div>`, [r]);
  },

  async rollDuration(app) {
    const r = await new Roll("1d10").evaluate();
    const row = lookupTable(JOURNEY_DURATION, r.total);
    const dRoll = await new Roll(row.formula).evaluate();
    const mult = app.journey.stabilityMult || 1;
    const engMult = app.journey.warpEngineDmg ? 2 : 1;
    const base = dRoll.total * mult * engMult;
    app.journey.baseDuration = base;
    app.render(false);
    await postJourneyCard(`${veilIcon("hourglass")} Длительность странствия`, "stable",
      `<div class="roll-dice">1d10: <b>${r.total}</b> — ${esc(row.ex)}</div><div class="roll-threshold">${row.formula} = ${dRoll.total}${mult > 1 ? ` × ${mult}` : ""}${engMult > 1 ? ` × 2 (повреждён варп-двигатель)` : ""} = <b>${base}</b> дн. (исходное)</div><div class="roll-threshold" style="font-size:0.8em;opacity:0.8;">МИ не оглашает игрокам.</div>`, [r, dRoll]);
  },

  async readOmens(app) {
    const a = resolveNavigator(app);
    if (!a) { ui.notifications?.warn("Навигация: нет Проводника на сцене."); return; }
    const base = journeySkillTotal(a, app.journey.senseSkill) ?? -20;
    const { active: activeRift } = resolveJourneyRiftHazard(app.journey);
    const psyHazardPen = activeRift.psyPhenomenaMod ? -activeRift.psyPhenomenaMod : 0;
    const mod = (app.journey.psyMod || 0) + psyHazardPen;
    const res = await rollNavTest(base + mod);
    const riftHtml = buildRiftBreakdownHtml(activeRift, { showPsy: true, gellar: app.journey.gellar });
    let body = `<div class="roll-threshold">Psyniscience: ${base}${app.journey.psyMod ? ` ${_signed(app.journey.psyMod)} (маршрут)` : ""}${psyHazardPen ? ` ${psyHazardPen} (помехи разлома, +${activeRift.psyPhenomenaMod} к Псих. Феноменам)` : ""} → Порог ${res.eff}</div><div class="roll-dice">Бросок: <b>${res.rv}</b></div>`;
    if (res.success) {
      body += `<div class="roll-outcome"><span class="roll-success">Знамения ясны — ${res.deg} ${degWord(res.deg)}. Судно готово ко входу.</span></div>`;
    } else {
      const g = GUIDE_ESTIMATE[Math.floor(Math.random() * GUIDE_ESTIMATE.length)];
      body += `<div class="roll-outcome"><span class="roll-failure">Знамения смутны.</span></div><div class="roll-threshold">Оценка Проводника: длительность ${g.mult}, Астрономикон: ${esc(g.astro)}</div>`;
    }
    body += riftHtml;
    await postJourneyCard(`${veilIcon("eye")} Чтение знамений — ${esc(a.name)}`, activeRift.hasHazard ? "thin" : "stable", body, [res.roll]);
  },

  async enterWarp(app) {
    const loc = ENTRY_LOCATIONS.find(l => l.key === app.journey.entryLoc) || ENTRY_LOCATIONS[5];
    const { active: activeRift } = resolveJourneyRiftHazard(app.journey);
    const riftHtml = buildRiftBreakdownHtml(activeRift, { showVeil: true, showEnc: true, showNav: loc.key !== "mandeville", gellar: app.journey.gellar });
    if (activeRift.hasHazard && activeRift.veilBonus > 0 && game.user?.isGM) {
      await veilShift(currentScene(), activeRift.veilBonus, `Вход в варп через разлом/шторм (+${activeRift.veilBonus})`, app._uiState?.scope);
    }
    if (loc.key === "mandeville") {
      await postJourneyCard(`${veilIcon("spiral")} Вход в варп — ${esc(loc.label)}`, activeRift.hasHazard ? "thin" : "stable",
        `<div class="roll-outcome"><span class="roll-success">${esc(loc.success)}</span></div>${riftHtml}`);
      return;
    }
    if (loc.mod === null) {
      await postJourneyCard(`${veilIcon("spiral")} Вход в варп — ${esc(loc.label)}`, "torn",
        `<div class="roll-outcome"><span class="roll-failure">Авто-провал.</span></div><div class="roll-threshold">${esc(loc.fail)}</div>${riftHtml}`);
      return;
    }
    const a = resolveNavigator(app);
    const base = journeySkillTotal(a, app.journey.helmSkill) ?? 30;
    const riftPen = activeRift.navPenalty || 0;
    const res = await rollNavTest(base + loc.mod + riftPen);
    let body = `<div class="roll-threshold">Operate (Voidship): ${base} ${loc.mod}${riftPen ? ` ${riftPen} (разлом/шторм)` : ""} → Порог ${res.eff}</div><div class="roll-dice">Бросок: <b>${res.rv}</b></div>`;
    if (res.success) {
      body += `<div class="roll-outcome"><span class="roll-success">${esc(loc.success)}</span></div>`;
    } else {
      app.journey.emergency = true;
      app.render(false);
      body += `<div class="roll-outcome"><span class="roll-failure">${esc(loc.fail)}</span></div>`;
    }
    body += riftHtml;
    await postJourneyCard(`${veilIcon("spiral")} Вход в варп — ${esc(loc.label)}`, res.success ? (activeRift.hasHazard ? "thin" : "stable") : "torn", body, [res.roll]);
  },

  async findBeacon(app) {
    const a = resolveNavigator(app);
    if (!a) { ui.notifications?.warn("Навигация: нет Проводника."); return; }
    const base = journeySkillTotal(a, app.journey.senseSkill) ?? -20;
    let mod = /Стабильн/.test(app.journey.stability) ? 20 : 0;
    if (app.journey.beaconHidden) mod -= 20;
    const res = await rollNavTest(base + mod);
    const bm = (res.success ? 1 : -1) * Math.floor(Math.abs(res.deg) / 2) * 10;
    app.journey.beaconMod = bm;
    app.render(false);
    await postJourneyCard(`${veilIcon("star")} Поиск Астрономикона — ${esc(a.name)}`, "stable",
      `<div class="roll-threshold">Psyniscience: ${base}${mod ? ` ${mod >= 0 ? "+" : ""}${mod}` : ""} → Порог ${res.eff}</div><div class="roll-dice">Бросок: <b>${res.rv}</b></div><div class="roll-outcome">${res.success ? `<span class="roll-success">Маяк найден — ${res.deg} ${degWord(res.deg)}` : `<span class="roll-failure">Маяк тускл — ${Math.abs(res.deg)} ${degWord(res.deg)}`} → мод. навигации <b>${bm >= 0 ? "+" : ""}${bm}</b></span></div>`, [res.roll]);
  },

  async directShip(app) {
    const a = resolveNavigator(app);
    if (!a) { ui.notifications?.warn("Навигация: нет Проводника."); return; }
    const base = journeySkillTotal(a, app.journey.navSkill) ?? -20;
    const vMod = veilNavMod(veilTotal(readVeil(currentScene(), app._uiState?.scope)));
    const { active: activeRift } = resolveJourneyRiftHazard(app.journey);
    const mod = occNavMod(app.journey, activeRift) + vMod;
    const res = await rollNavTest(base + mod);
    const mult = jumpDurationMult(res.deg);
    const real = app.journey.baseDuration != null
      ? `≈ ${Math.ceil(app.journey.baseDuration * ({ "×1/4": 0.25, "×1/2": 0.5, "×3/4": 0.75, "×1": 1, "×2": 2, "×3": 3, "×4": 4 }[mult] || 1))} дн.`
      : "";
    const riftHtml = buildRiftBreakdownHtml(activeRift, { showNav: true, gellar: app.journey.gellar });
    await postJourneyCard(`${veilIcon("compass")} Направление корабля — ${esc(a.name)}`, activeRift.hasHazard ? "thin" : "stable",
      `<div class="roll-threshold">Navigation (Warp): ${base}${mod ? ` ${mod >= 0 ? "+" : ""}${mod}` : ""}${vMod ? ` (вкл. завесу ${vMod >= 0 ? "+" : ""}${vMod})` : ""}${activeRift.navPenalty ? ` (вкл. разлом ${activeRift.navPenalty})` : ""} → Порог ${res.eff}</div><div class="roll-dice">Бросок: <b>${res.rv}</b> → ${res.deg > 0 ? res.deg + " СУ" : Math.abs(res.deg) + " СП"}</div><div class="roll-outcome"><span class="${res.success ? "roll-success" : "roll-failure"}">Длительность прыжка: <b>${mult}</b> ${real}</span></div>${riftHtml}`, [res.roll]);
  },

  async warpEncounter(app) {
    const { active: activeRift } = resolveJourneyRiftHazard(app?.journey);
    const encBonus = activeRift.encounterBonus || 0;
    const r = await new Roll("1d100").evaluate();
    const total = clamp(r.total + encBonus, 1, 100);
    const row = lookupTable(WARP_ENCOUNTERS, total);
    const tier = total <= 20 ? "stable" : (total >= 71 ? "torn" : "thin");
    if (activeRift.hasHazard && activeRift.veilBonus > 0 && game.user?.isGM) {
      await veilShift(currentScene(), activeRift.veilBonus, `Варп-столкновение в зоне разлома/шторма (+${activeRift.veilBonus})`, app._uiState?.scope);
    }
    const riftHtml = buildRiftBreakdownHtml(activeRift, { showEnc: true, showVeil: true, gellar: app?.journey?.gellar });
    await postJourneyCard(`${veilIcon("warning")} Варп-столкновение — ${esc(row.name)}`, tier,
      `<div class="roll-dice">1d100: <b>${r.total}</b>${encBonus ? ` +${encBonus} (разлом/шторм) = <b>${total}</b>` : ""}</div><div class="roll-threshold">${esc(row.text)}</div>${riftHtml}`, [r]);
  },

  async warpInvasion(app) {
    const g = app.journey.gellar;
    const mod = g === "ok" ? -30 : (g === "off" ? 30 : 0);
    const r = await new Roll("1d100").evaluate();
    const total = clamp(r.total + mod, 1, 100);
    const row = lookupTable(WARP_INVASIONS, total);
    await postJourneyCard(`${veilIcon("demon")} Варп-вторжение — ${esc(row.name)}`, "torn",
      `<div class="roll-dice">1d100: <b>${r.total}</b>${mod ? ` ${mod >= 0 ? "+" : ""}${mod} (Геллер) = ${total}` : ""}</div><div class="roll-threshold">${esc(row.text)}</div>`, [r]);
  },

  async exitWarp(app) {
    const a = resolveNavigator(app);
    if (!a) { ui.notifications?.warn("Навигация: нет Проводника."); return; }
    const base = journeySkillTotal(a, app.journey.navSkill) ?? -20;
    const vMod = veilNavMod(veilTotal(readVeil(currentScene(), app._uiState?.scope)));
    const { active: activeRift } = resolveJourneyRiftHazard(app.journey);
    const mod = occNavMod(app.journey, activeRift) + vMod - 20;
    const res = await rollNavTest(base + mod);
    const riftHtml = buildRiftBreakdownHtml(activeRift, { showNav: true, gellar: app.journey.gellar });
    let body = `<div class="roll-threshold">Navigation (Warp) −20: ${base} ${mod >= 0 ? "+" : ""}${mod}${vMod ? ` (вкл. завесу ${vMod >= 0 ? "+" : ""}${vMod})` : ""}${activeRift.navPenalty ? ` (вкл. разлом ${activeRift.navPenalty})` : ""} → Порог ${res.eff}</div><div class="roll-dice">Бросок: <b>${res.rv}</b></div>`;
    if (res.success) {
      body += `<div class="roll-outcome"><span class="roll-success">Точный выход — ${res.deg} ${degWord(res.deg)}.</span></div>${riftHtml}`;
    } else {
      const er = await new Roll("1d100").evaluate();
      const extra = 10 * Math.max(0, Math.abs(res.deg) - 1);
      const total = er.total + extra;
      const row = lookupTable(INACCURATE_EXIT, total);
      body += `<div class="roll-outcome"><span class="roll-failure">Отклонение от курса (${Math.abs(res.deg)} ${degWord(Math.abs(res.deg))}).</span></div><div class="roll-threshold">Неаккуратный выход (1d100: ${er.total}${extra ? ` +${extra} = ${total}` : ""}): ${esc(row.text)}</div>${riftHtml}`;
      await postJourneyCard(`${veilIcon("door")} Выход из варпа — ${esc(a.name)}`, "torn", body, [res.roll, er]);
      return;
    }
    await postJourneyCard(`${veilIcon("door")} Выход из варпа — ${esc(a.name)}`, activeRift.hasHazard ? "thin" : "stable", body, [res.roll]);
  },

  async warpStorm(app) {
    const r = await new Roll("1d5").evaluate();
    const row = WARP_STORMS[r.total - 1] || WARP_STORMS[0];
    const { active: activeRift } = resolveJourneyRiftHazard(app?.journey);
    const veilDelta = row.veil + (activeRift.veilBonus || 0);
    if (game.user.isGM) await veilShift(currentScene(), veilDelta, `Варп-шторм (сила ${row.s})${activeRift.veilBonus ? ` + разлом (+${activeRift.veilBonus})` : ""}`, app._uiState?.scope);
    const riftHtml = buildRiftBreakdownHtml(activeRift, { showVeil: true, showEnc: true, gellar: app?.journey?.gellar });
    await postJourneyCard(`${veilIcon("storm")} Варп-шторм — сила ${row.s}`, "infernal",
      `<div class="roll-dice">1d5: <b>${r.total}</b></div><div class="roll-threshold"><b>Астропатия:</b> ${esc(row.astro)}</div><div class="roll-threshold"><b>Путешествия:</b> ${esc(row.travel)}</div><div class="rf-veil">Завеса истончается на +${veilDelta}${activeRift.veilBonus ? ` (шторм +${row.veil}, разлом +${activeRift.veilBonus})` : ""}.</div>${riftHtml}`, [r]);
  }
};

export function wireJourneyListeners(app, el, rr) {
  el.querySelector("[name=navPick]")?.addEventListener("change", e => { app._uiState.navId = e.target.value; rr(); });
  el.querySelector("[data-act=navRoll]")?.addEventListener("click", () => app._rollNavigation());
  el.querySelectorAll("[data-navpower]").forEach(row =>
    row.addEventListener("click", () => app._postNavPower(row.dataset.navpower)));

  const J = app.journey;
  el.querySelector("[name=jShip]")?.addEventListener("change", e => { J.shipId = e.target.value; rr(); });
  el.querySelector("[name=jSense]")?.addEventListener("change", e => { J.senseSkill = e.target.value; rr(); });
  el.querySelector("[name=jNav]")?.addEventListener("change", e => { J.navSkill = e.target.value; rr(); });
  el.querySelector("[name=jHelm]")?.addEventListener("change", e => { J.helmSkill = e.target.value; rr(); });
  el.querySelector("[name=jGellar]")?.addEventListener("change", e => { J.gellar = e.target.value; rr(); });
  el.querySelector("[name=jOcculum]")?.addEventListener("change", e => { J.occulum = e.target.value; rr(); });
  el.querySelector("[name=jEntry]")?.addEventListener("change", e => { J.entryLoc = e.target.value; rr(); });
  el.querySelector("[name=jEngine]")?.addEventListener("change", e => { J.warpEngineDmg = e.target.checked; rr(); });
  el.querySelector("[name=jEmergency]")?.addEventListener("change", e => { J.emergency = e.target.checked; rr(); });
  el.querySelector("[name=jIgnoreRift]")?.addEventListener("change", e => { J.ignoreRiftHazard = e.target.checked; rr(); });
  const jMap = {
    jStability: "_rollStability", jDuration: "_rollDuration", jOmens: "_readOmens",
    jEnter: "_enterWarp", jBeacon: "_findBeacon", jDirect: "_directShip",
    jEncounter: "_warpEncounter", jInvasion: "_warpInvasion", jExit: "_exitWarp", jStorm: "_warpStorm"
  };
  for (const [act, fn] of Object.entries(jMap)) {
    el.querySelector(`[data-act=${act}]`)?.addEventListener("click", () => app[fn]());
  }
  el.querySelector("[data-act=jReset]")?.addEventListener("click", () => { app.journey = _newJourney(); rr(); });
}
