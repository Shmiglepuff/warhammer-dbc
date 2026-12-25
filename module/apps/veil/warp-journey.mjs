// module/apps/veil/warp-journey.mjs
// Вкладка «Навигация» и шаги Варп-путешествия (с корректным фоллбэком удалённого навигатора).

import { encounterCount, encounterMod, exitCheck, fatigueCost, isBlind, jumpTime, KNOWLEDGE, rollRoute, routeNavigation, routeProfile,
  shipWarpProfile, unsafeNine, warpQuantity } from "../../helpers/void-voyage.mjs";
import { storesFor, plasmaCost, applyVoyage, voyagePlan } from "../../helpers/void-stores.mjs";
import { evalTest, signedDeg } from "../../helpers/test.mjs";
import { veilTotal, veilLevelInfo, veilNavMod } from "../../constants/veil.mjs";
import { buildRitualSkills } from "../../constants/rituals.mjs";
import {
  JOURNEY_DURATION, GUIDE_ESTIMATE, ENTRY_LOCATIONS,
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
  if (J.profileShip !== J.shipId) {
    Object.assign(J, shipWarpProfile(ship), {profileShip:J.shipId});
  }
  if (!J.route || typeof J.route !== "object") J.route = { knowledge:1, guide:"nav" };
  const occMod = J.occulum === "damaged" ? -20 : (J.occulum === "destroyed" ? -40 : 0);
  const navMod = occNavMod(J, activeRift, false, ship);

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
    route: J.route, labels: game.user.isGM && J.route.category ? routeProfile(J.route).labels.join(" · ") : "",
    levels: KNOWLEDGE.map((label,i)=>({label,i,selected:(J.route.knowledge??1)===i})),
    featureCount: J.featureCount ?? 1, urgent:J.urgent, badOmens:J.badOmens, unwarded:J.unwarded,
    hasMap:J.hasMap, mapBonus:J.mapBonus || 0, unconscious:J.unconscious || 0, extraDays:J.extraDays || 0, allowCorrection:J.allowCorrection,
    pending: J.days>0 && !J.spent && game.user.isGM, isGM:game.user.isGM,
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

export function occNavMod(journey, riftHazardOverride = undefined, exit = false, shipOverride = null) {
  const ship = shipOverride ?? (journey?.shipId ? globalThis.game?.actors?.get?.(journey.shipId) : null);
  const warpNavBonus = Number(ship?.system?.derived?.crewTalents?.warpNavBonus) || 0;
  const base = (journey?.occulum === "damaged" ? -20 : journey?.occulum === "destroyed" ? -40 : 0)
    + routeNavigation(journey?.route, exit, warpNavBonus)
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

export async function postJourneyCard(title, tier, body, rolls = [], privateRoll = false) {
  const rollMode = privateRoll ? "gmroll" : chatMode();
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

async function conductTest(j, eff) {
  const res = await rollNavTest(eff);
  if (j.unwarded && unsafeNine(res.rv)) {
    res.success = false;
    res.deg = Math.min(-1,res.deg);
    res.dp = await new Roll("1d5").evaluate();
  } else if (res.success && res.rv <= 5) j.emergency = false;
  (j.tests ??= []).push(res.deg);
  return res;
}

const omenWarning = res => res.dp ? `<div class="roll-failure">Девятка без оберегов: провал, +${res.dp.total} DP.</div>` : "";
const routeAt = J => J.route?.nextLight && (J.secondHalf || (J.encounters || 0) * (J.luring||5) >= Math.max(1,J.days/2))
  ? { ...J.route, light:J.route.nextLight, stabilityRoll:J.route.nextStability } : J.route;

export const journeyActions = {
  async rollStability(app) {
    const J = app.journey;
    if (!game.user.isGM) return ui.notifications.warn("Признаки маршрута тайно определяет мастер.");
    const rolls = [];
    const route = await rollRoute(async formula=>{
      const r = await new Roll(formula).evaluate();
      rolls.push(r);
      return r.total;
    },J.featureCount ?? 1);
    const { row, labels, first, enc, nav } = routeProfile(Object.assign(J.route ??= {}, route,
      {nextLight:route.nextLight, nextStability:route.nextStability}));
    Object.assign(J, { stability:row.name, stabilityMult:row.durMult, psyMod:row.psyMod||0, beaconHidden:!!row.beaconHidden,
      beaconSeen:null, beaconMod:0, estimate:1, extraDays:0, baseDuration:null, tests:[], days:0, encounters:0, spent:false, invaded:false, entered:false });
    app.render(false);
    await postJourneyCard(`${veilIcon("die")} Признаки маршрута`,"stable",
      `<div class="roll-threshold">${labels.map(esc).join(" · ")}. ${esc(row.effect)}</div>
       <div>Навигация ${_signed(nav)}, маяк ${_signed(first)}, столкновения ${_signed(enc)}.</div>`,rolls,true);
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
      `<div class="roll-dice">1d10: <b>${r.total}</b> — ${esc(row.ex)}</div><div class="roll-threshold">${row.formula} = ${dRoll.total}${mult > 1 ? ` × ${mult}` : ""}${engMult > 1 ? ` × 2 (повреждён варп-двигатель)` : ""} = <b>${base}</b> дн. (исходное)</div><div class="roll-threshold" style="font-size:0.8em;opacity:0.8;">МИ не оглашает игрокам.</div>`, [r, dRoll], true);
  },

  async readOmens(app) {
    const J = app.journey, a = resolveNavigator(app);
    if (!a || isBlind(J)) return ui.notifications.warn("Без Проводника чтение знамений невозможно.");
    const base = journeySkillTotal(a,J.senseSkill) ?? -20;
    const {active} = resolveJourneyRiftHazard(J);
    const profile = routeProfile(J.route);
    const eff = base + (J.psyMod||0) + profile.sense - (active.psyPhenomenaMod||0) + (J.mapBonus||0);
    const auto = !profile.known && !J.hasMap;
    const res = auto ? null : await rollNavTest(eff);
    const time = await new Roll("1d5").evaluate(), rolls = res ? [time,res.roll] : [time];
    J.estimate = 1;
    let body = `<div>Ритуал ${time.total*10} мин. ${auto ? "Неизвестный путь без карты — провал." : "Psyniscience: "+res.rv+" против "+eff}.</div>`;
    if (res?.success) body += `<div class="roll-success">Знамения ясны. ${esc(J.stability||"")} ${J.baseDuration||""} дн.</div>`;
    else {
      const est = await new Roll("1d5").evaluate();
      const g = GUIDE_ESTIMATE[est.total-1];
      J.estimate = est.total;
      body += "<div>Знамения смутны. Повторить через 1d5 дней.</div>";
      await postJourneyCard("Оценка Проводника для МИ","thin",
        `<div>Раскройте один ответ. Длительность ${g.mult}. Маяк: ${esc(g.astro)}.</div>`,[est],true);
    }
    await postJourneyCard(`${veilIcon("eye")} Чтение знамений — ${esc(a.name)}`,"stable",body,rolls);
  },

  async enterWarp(app) {
    const J = app.journey, ship = game.actors.get(J.shipId);
    if (ship) {
      const st = storesFor(ship);
      if ((!st.fuel && !st.self) || J.disabled) return ui.notifications.warn("Варп-вход невозможен. Проверьте бак и двигатель.");
      const cm = await rollNavTest(Number(ship.system.crew?.morale ?? 100));
      J.badOmens = !cm.success || J.emergency;
      J.unwarded ||= J.emergency;
      await postJourneyCard("Дурные знамения","thin",
        `<div>CM ${cm.eff}, бросок ${cm.rv}. ${J.badOmens ? "Command или Charm +0, иначе +20 к столкновениям." : "Экипаж спокоен."}</div>`,[cm.roll]);
      app.render(false);
    }
    J.entered = true;
    if (J.gellar !== "ok" && !J.invaded) {
      J.invaded = true;
      await journeyActions.warpInvasion(app);
    }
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
    const mn = ship?.system.derived?.chars?.manoeuvrability || 0;
    const slow = J.route?.features?.includes("slow") && J.emergency ? -30 : 0;
    const res = await rollNavTest(base + mn + loc.mod + riftPen + slow);
    const idx = ENTRY_LOCATIONS.indexOf(loc);
    const result = ENTRY_LOCATIONS[clamp(idx + (res.rv<=5 && res.success ? 1 : res.rv>=96 ? -1 : 0),0,ENTRY_LOCATIONS.length-1)];
    let body = `<div class="roll-threshold">Operate (Voidship): ${base} ${_signed(mn)} MN ${loc.mod} ${slow || ""}${riftPen ? ` ${riftPen} (разлом/шторм)` : ""} → Порог ${res.eff}</div><div class="roll-dice">Бросок: <b>${res.rv}</b></div>`;
    if (res.success) {
      body += `<div class="roll-outcome"><span class="roll-success">${esc(result.success)}</span></div>`;
    } else {
      J.emergency = J.badOmens = J.unwarded = true;
      app.render(false);
      body += `<div class="roll-outcome"><span class="roll-failure">${esc(result.fail)}</span></div>`;
    }
    body += riftHtml;
    await postJourneyCard(`${veilIcon("spiral")} Вход в варп — ${esc(loc.label)}`, res.success ? (activeRift.hasHazard ? "thin" : "stable") : "torn", body, [res.roll]);
  },

  async findBeacon(app) {
    const a = resolveNavigator(app);
    if (!a) { ui.notifications?.warn("Навигация: нет Проводника."); return; }
    const base = journeySkillTotal(a, app.journey.senseSkill) ?? -20;
    const J = app.journey;
    if (isBlind(J)) return ui.notifications.warn("При слепом прыжке маяк не ищут.");
    const p = routeProfile(routeAt(J));
    const light = J.beaconSeen == null ? p.first : p.repeat;
    if (light == null) return ui.notifications.warn("В слепой зоне повторный поиск невозможен.");
    if (J.beaconSeen != null && !J.repeat) return ui.notifications.warn("Повторный поиск возможен после столкновения «Всё в порядке».");
    const mod = light + p.sense;
    const res = await rollNavTest(base + mod);
    J.beaconSeen = res.success;
    J.repeat = false;
    const bm = (res.success ? 1 : -1) * Math.floor(Math.abs(res.deg) / 2) * 10;
    app.journey.beaconMod = bm;
    app.render(false);
    await postJourneyCard(`${veilIcon("star")} Поиск Астрономикона — ${esc(a.name)}`, "stable",
      `<div class="roll-threshold">Psyniscience: ${base}${mod ? ` ${mod >= 0 ? "+" : ""}${mod}` : ""} → Порог ${res.eff}</div><div class="roll-dice">Бросок: <b>${res.rv}</b></div><div class="roll-outcome">${res.success ? `<span class="roll-success">Маяк найден — ${res.deg} ${degWord(res.deg)}` : `<span class="roll-failure">Маяк тускл — ${Math.abs(res.deg)} ${degWord(res.deg)}`} → мод. навигации <b>${bm >= 0 ? "+" : ""}${bm}</b></span></div>`, [res.roll]);
  },

  async directShip(app) {
    const J = app.journey, a = resolveNavigator(app), blind = !a || isBlind(J);
    const vMod = veilNavMod(veilTotal(readVeil(currentScene(),app._uiState?.scope)));
    const {active} = resolveJourneyRiftHazard(J);
    const mod = occNavMod(J,active) + vMod;
    const res = blind ? null : await conductTest(J,(journeySkillTotal(a,J.navSkill) ?? -20)+mod);
    const timing = jumpTime(J.baseDuration,res?.deg,J.route,blind);
    Object.assign(J,{days:timing.days ? warpQuantity(timing.days,J.speed) : 0,estimateScale:timing.estimateScale});
    if (J.route?.features?.includes("undocumented") && res?.deg<=-3) J.urgent=true;
    const costs = fatigueCost(J), ship = game.actors.get(J.shipId);
    const rolls = [res?.roll,res?.dp].filter(Boolean);
    let body = blind ? "Слепой прыжок." : `Navigation (Warp): ${res.rv} против ${res.eff}, ${Math.abs(res.deg)} ${res.success?"СУ":"СП"}. ${omenWarning(res)}`;
    body += `<div>Длительность ${timing.mult}. ${J.days ? J.days+" дн. на борту. Столкновений: "+encounterCount(J.days,J.luring||5)+"." : "Длительность ещё не определена."}</div>`;
    if (!blind) body += `<div>Усталость: +${costs.fatigue}, Порча: +${costs.corruption} за переход.</div>`;
    if (ship && J.days) body += `<div>Плазма: ${plasmaCost(storesFor(ship),"warp",J.days)} тун. В мире ≈ ${J.days*(ship.system.voidStores?.timeRatio||12)} сут.</div>`;
    if (J.route?.features?.includes("reef") && res?.rv>=96) body += "<div>Эфирный риф!</div>";
    app.render(false);
    await postJourneyCard(`${veilIcon("compass")} Направление корабля — ${esc(a?.name||"вслепую")}`,"stable",
      body+buildRiftBreakdownHtml(active,{ showNav:true,gellar:J.gellar }),rolls,true);
  },

  async warpEncounter(app) {
    const J = app.journey;
    const {active} = resolveJourneyRiftHazard(J);
    const current = routeAt(J);
    const encBonus = encounterMod({...J,route:current},active.encounterBonus||0);
    const rolls = [], options = [];
    for (let i=0;i<(J.route?.guide==="daemon"?2:1);i++) {
      const r = await new Roll(J.gellar==="ok" ? "1d100":"2d100kh").evaluate();
      rolls.push(r);
      const total = clamp(r.total + encBonus,1,100);
      options.push({r,total,row:lookupTable(WARP_ENCOUNTERS,total)});
    }
    const {row,total} = options[0];
    const lines = options.map(o=>`<div>${o.r.total} ${_signed(encBonus)} → ${o.total}. <b>${esc(o.row.name)}</b>. ${esc(o.row.text)}</div>`);
    if (options.length > 1) lines.push("МИ выбирает одно из двух событий. Дни задержки учитываются вручную.");
    if (options.length === 1 && [46,86].includes(row.min)) {
      const delay = await new Roll(row.min===46 ? "1d5":"1d10").evaluate();
      rolls.push(delay);
      J.extraDays = (J.extraDays||0)+delay.total;
      lines.push(`Задержка: +${delay.total} сут.`);
    }
    J.encounters = (J.encounters || 0)+1;
    J.repeat = options.some(o=>o.row.min===1);
    if (row.min===96 && options.length===1) J.urgent = true;
    if (J.unconscious) J.unconscious++;
    if (active.hasHazard && active.veilBonus > 0 && game.user?.isGM) {
      await veilShift(currentScene(),active.veilBonus,`Варп-столкновение в зоне разлома/шторма (+${active.veilBonus})`,app._uiState?.scope);
    }
    app.render(false);
    await postJourneyCard(`${veilIcon("warning")} Варп-столкновение ${J.encounters}`,total<=20?"stable":total>=71?"torn":"thin",
      lines.join("")+buildRiftBreakdownHtml(active,{ showEnc:true,showVeil:true,gellar:J.gellar }),rolls,true);
    if (row.min===36 && options.length===1) await journeyActions.warpInvasion(app);
  },

  async warpInvasion(app) {
    const g = app.journey.gellar;
    const mod = (g === "ok" ? -30 : (g === "off" ? 30 : 0)) + (app.journey.route?.features?.includes("pilgrim") ? 5 : 0);
    const r = await new Roll("1d100").evaluate();
    const total = clamp(r.total + mod, 1, 100);
    const row = lookupTable(WARP_INVASIONS, total);
    await postJourneyCard(`${veilIcon("demon")} Варп-вторжение — ${esc(row.name)}`, "torn",
      `<div class="roll-dice">1d100: <b>${r.total}</b>${mod ? ` ${mod >= 0 ? "+" : ""}${mod} (Геллер и путь) = ${total}` : ""}</div><div class="roll-threshold">${esc(row.text)}</div>`, [r]);
  },

  async exitWarp(app) {
    const J = app.journey, a = resolveNavigator(app), blind = !a || isBlind(J);
    const outcome = exitCheck({estimate:J.estimate, beacon:J.beaconSeen, blind, urgent:J.urgent,
      duration:J.days,extraDays:J.extraDays,estimateScale:J.estimateScale});
    const vMod = veilNavMod(veilTotal(readVeil(currentScene(),app._uiState?.scope)));
    const {active} = resolveJourneyRiftHazard(J);
    const rolls = [], lines = [];
    let {exact,shift} = outcome;
    if (outcome.roll) {
      const eff = (journeySkillTotal(a,J.navSkill) ?? -20) + occNavMod(J,active,true) + vMod - 20;
      const correct = async () => {
        const res = await conductTest(J,eff);
        rolls.push(res.roll);
        if (res.dp) rolls.push(res.dp);
        lines.push(`Navigation (Warp) −20: ${res.rv} против ${eff}, ${res.success ? "успех":"провал"}. ${omenWarning(res)}`);
        return res.success;
      };
      if (await correct()) {
        if (J.beaconSeen && shift) {
          shift = 0;
          exact = J.allowCorrection && await correct();
        } else exact = true;
      }
    }
    if (exact) lines.push("Точный выход.");
    else {
      const er = await new Roll("1d100").evaluate();
      rolls.push(er);
      const row = lookupTable(INACCURATE_EXIT,er.total+shift);
      lines.push(`Неаккуратный выход: ${er.total} + ${shift}. ${esc(row.text)}`);
    }
    J.exit = {exact:!!exact,shift};
    const stress = fatigueCost(J);
    if (!blind) lines.push(`Проводник за путь: +${stress.fatigue} Усталости, +${stress.corruption} Порчи.`);
    app.render(false);
    await postJourneyCard(`${veilIcon("door")} Выход — ${esc(a?.name||"вслепую")}`,exact?"stable":"torn",
      lines.map(x=>`<div>${x}</div>`).join("")+buildRiftBreakdownHtml(active,{showNav:true,gellar:J.gellar}),rolls);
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
  el.querySelector("[name=jGellar]")?.addEventListener("change", e => { const before = J.gellar; J.gellar = e.target.value; rr();
    if (before === "ok" && J.gellar !== "ok" && J.entered && !J.invaded) { J.invaded = true; void journeyActions.warpInvasion(app); } });
  el.querySelector("[name=jOcculum]")?.addEventListener("change", e => { J.occulum = e.target.value; rr(); });
  el.querySelector("[name=jEntry]")?.addEventListener("change", e => { J.entryLoc = e.target.value; rr(); });
  el.querySelector("[name=jEngine]")?.addEventListener("change", e => { J.warpEngineDmg = e.target.checked; rr(); });
  el.querySelector("[name=jEmergency]")?.addEventListener("change", e => { J.emergency = e.target.checked; rr(); });
  el.querySelector("[name=jIgnoreRift]")?.addEventListener("change", e => { J.ignoreRiftHazard = e.target.checked; rr(); });
  el.querySelectorAll("[data-journey]").forEach(input=>input.addEventListener("change",()=>{
    const [scope,key] = input.dataset.journey.split(".");
    const target = scope === "route" ? (J.route ??= {}) : J;
    if (input.type==="checkbox") target[key] = input.checked;
    else if (key==="guide") target[key] = input.value;
    else {
      target[key] = clamp(Math.trunc(Number(input.value)||0),input.min ? Number(input.min) : 0,input.max ? Number(input.max) : 999);
      if (key==="category") {
        const {row} = routeProfile(J.route);
        Object.assign(J,{stability:row.name,stabilityMult:row.durMult,psyMod:row.psyMod||0,beaconHidden:!!row.beaconHidden});
      }
    }
    rr();
  }));
  el.querySelector("[data-act=jSpend]")?.addEventListener("click", async ()=>{
    const ship = game.actors.get(J.shipId);
    if (!ship?.isOwner || J.spent || !J.days || !game.user.isGM) return;
    const days = J.days + (J.extraDays||0), ops = ship.system.voidStores || {};
    const acc = days + (ops.days || 0);
    const opts = { fuel:plasmaCost(storesFor(ship),"warp",days), months:Math.floor(acc/30) };
    if (voyagePlan(ship,opts).missing) return ui.notifications.warn("Недостаточно плазмы.");
    J.spent = true;
    const result = await applyVoyage(ship,opts);
    await ship.update({"system.voidStores.days":acc%30});
    ui.notifications.info(`Учтено ${days} дн. Остаток: ${result.fuel} тун., ${result.food} гр.`);
    rr();
  });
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
