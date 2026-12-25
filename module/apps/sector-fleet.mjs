// ════════════════════════════════════════════════════════════════════════
//  ФЛОТ НА КАРТЕ СЕКТОРА — корабли (акторы ship) у систем, курс по
//  варп-маршрутам и сам переход по правилам варп-путешествий
//  (constants/warp-travel.mjs — те же таблицы, что во вкладке «Навигация»
//  окна Завесы):
//  Ускоренное разрешение маршрута по с. 144–152. Переговоры, манёвры
//  уклонения и сюжетные эффекты отдельных столкновений остаются за МИ.
//  Корабль переезжает, время мира идёт, запасы корабля тают (1 мес./30 сут.).
//  Публичная карточка — коротко, детали бросков — шёпотом Мастеру.
//  Данные — в atlas.ships / atlas.plan / atlas.jump (настройка sectorAtlas).
// ════════════════════════════════════════════════════════════════════════

import { signedDeg } from "../helpers/test.mjs";
import { JOURNEY_DURATION, WARP_ENCOUNTERS, WARP_INVASIONS, INACCURATE_EXIT, WARP_STORMS, lookupTable } from "../constants/warp-travel.mjs";
import { chartRoute, encounterMod, encounterCount, exitCheck, fatigueCost, isBlind, jumpTime, rollRoute, routeNavigation, routeProfile,
  shipWarpProfile, transit, warpQuantity } from "../helpers/void-voyage.mjs";
import { storesFor, plasmaCost, applyVoyage, voyagePlan } from "../helpers/void-stores.mjs";
import { crewRatingSkill } from "../constants/ship.mjs";
import { buildRitualSkills } from "../constants/rituals.mjs";
import { veilTotal, veilNavMod } from "../constants/veil.mjs";
import { resolveVeilContainer } from "../constants/scene-nexus.mjs";
import { esc } from "../helpers/html.mjs";
import { sendGmRequest } from "../helpers/socket-auth.mjs";
import { distScale } from "./sector/atlas-store.mjs";
import { D, isGmView, isShipOwnedInCurrentView } from "./sector/state-storage.mjs";

const NS = "warhammer-dbc";
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// Приглушённые цвета «отношения» корабля — в тон карте.
export const SHIP_TINT = { player: "#e2c26e", ally: "#8fa8c8", enemy: "#c0503a", neutral: "#7f9a86" };
// Сдвиг броска стабильности по типу маршрута (1d10, выше — хуже).
export const ROUTE_STAB_MOD = { stable: -2, unstable: 1, perilous: 3, uncharted: 4 };

/** Формула базовой длительности одного варп-отрезка по его протяжённости на карте.
 *  Границы имперских субсекторов на варп-течения не влияют — соседние системы
 *  на сравнимой дистанции получают одинаковую базовую формулу, а длительность
 *  корректируется стабильностью маршрута и мастерством Навигатора. */
export function legFormula(a, b, A = null) {
  const sc = distScale(A);
  const d = dist(a.pos, b.pos);
  if (d <= 480 * sc) return JOURNEY_DURATION[0];
  if (d <= 920 * sc) return JOURNEY_DURATION[1];
  if (d <= 1650 * sc) return JOURNEY_DURATION[2];
  return JOURNEY_DURATION[3];
}
/** Мин/макс по формуле вида «2d10+10». */
function formulaRange(f) {
  let min = 0, max = 0;
  for (const part of String(f).replace(/\s+/g, "").split("+")) {
    const m = part.match(/^(\d*)d(\d+)$/);
    if (m) { const n = Number(m[1] || 1); min += n; max += n * Number(m[2]); }
    else { min += Number(part) || 0; max += Number(part) || 0; }
  }
  return [min, max];
}

// ════════════════════════════════════════════════════════════════════════
//  Корабли
// ════════════════════════════════════════════════════════════════════════
/** Может ли пользователь управлять кораблём (прокладывать курс, двигать). */
export function canCommand(actor, user = game.user, { asPlayer = D.asPlayer } = {}) {
  if (!actor) return false;
  if (user?.isGM && !asPlayer) return true;
  if (user?.isGM && asPlayer) return isShipOwnedInCurrentView(actor);
  return actor.testUserPermission(user, "OWNER");
}

/** Корабли на карте, видимые пользователю. */
export function fleetList(A, { isGM = isGmView() } = {}) {
  const out = [];
  for (const [id, e] of Object.entries(A.ships || {})) {
    const a = game.actors.get(id);
    if (!a || a.type !== "ship") continue;
    if (!isGM && e.hidden && !isShipOwnedInCurrentView(a)) continue;
    const rel = a.system.shipRelation || "neutral";
    out.push({ id, actor: a, name: a.name, img: a.img, rel, color: SHIP_TINT[rel] || SHIP_TINT.neutral,
               sys: e.sys || "", body: e.body || "", hidden: !!e.hidden, inWarp: !!e.inWarp, canMove: canCommand(a, game.user, { asPlayer: !isGM }) });
  }
  return out.sort((x, y) => (y.rel === "player") - (x.rel === "player") || x.name.localeCompare(y.name, "ru"));
}

/** Навигатор на борту: офицер-навигатор (подраса или должность), иначе — любой навигатор игроков. */
export function shipNavigator(ship) {
  const officers = (Array.isArray(ship?.system?.officers) ? ship.system.officers : []).filter(o => o.uuid);
  const actorOf = o => { let doc = null; try { doc = fromUuidSync(o.uuid); } catch (e) { doc = null; } return doc?.actor ?? doc; };
  // Сначала — тот, кто стоит на должности Навигатора; затем любой навигатор-подраса на борту.
  for (const pass of [o => /навигат|navigat/i.test(o.title || ""), o => actorOf(o)?.system?.subrace === "navigator"]) {
    const o = officers.find(x => pass(x) && actorOf(x));
    if (o) return { actor: actorOf(o), post: o.title || "" };
  }
  return null;
}
/** Итог Navigation (Warp) актёра: групповой навык «Навигация» с варп-специализацией, иначе любой навигационный. */
export function navSkill(actor) {
  if (!actor) return null;
  const list = buildRitualSkills(actor).filter(s => /^(навигация|navigation)/i.test(s.label));
  const best = list.find(s => /варп|warp/i.test(s.label)) || list[0];
  return best ? { label: best.label, total: Number(best.total) || 0 } : null;
}

// ════════════════════════════════════════════════════════════════════════
//  Курс
// ════════════════════════════════════════════════════════════════════════
/** Пересекает ли отрезок зону (по точкам вдоль отрезка). */
function crosses(a, b, poly, inPoly) {
  if (!a || !b || !poly?.length || typeof inPoly !== "function") return false;
  const steps = Math.min(200, Math.max(40, Math.ceil(dist(a, b) / 25)));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    if (inPoly([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], poly)) return true;
  }
  return false;
}

/**
 * Путь корабля from → to. По маршрутам (Дейкстра: длина × тяжесть маршрута),
 * либо — если связи нет или выбран прямой прыжок — одним «неизведанным» отрезком.
 * ctx: { A, nodes, inPoly }
 */
export function planCourse(ctx, from, to, { direct = false, isGM = isGmView() } = {}) {
  const { A, nodes, inPoly } = ctx;
  if (!nodes[from] || !nodes[to] || from === to) return null;
  const routes = A.routes.filter(r => nodes[r.a] && nodes[r.b] && (isGM || !r.gmOnly));
  let path = null;
  if (!direct) {
    const W = { stable: 1, unstable: 1.6, perilous: 2.2, uncharted: 2.6 };
    const distTo = { [from]: 0 }, prev = {}, todo = new Set(Object.keys(nodes));
    while (todo.size) {
      let u = null;
      for (const n of todo) if (distTo[n] != null && (u == null || distTo[n] < distTo[u])) u = n;
      if (u == null || u === to) break;
      todo.delete(u);
      for (const r of routes) {
        const v = r.a === u ? r.b : r.b === u ? r.a : null;
        if (!v || !todo.has(v)) continue;
        const w = distTo[u] + dist(nodes[u].pos, nodes[v].pos) * (W[r.kind] || 1);
        if (distTo[v] == null || w < distTo[v]) { distTo[v] = w; prev[v] = { u, r }; }
      }
    }
    if (distTo[to] != null) {
      path = []; let cur = to;
      while (cur !== from) { path.unshift({ a: prev[cur].u, b: cur, route: prev[cur].r }); cur = prev[cur].u; }
    }
  }
  const viaRoutes = !!path;
  if (!path) path = [{ a: from, b: to, route: null }];
  const zones = (A.zones || []).filter(z => isGM || !z.gmOnly);
  const legs = path.map(({ a, b, route }) => {
    const na = nodes[a], nb = nodes[b];
    const kind = route?.kind || "uncharted";
    const row = legFormula(na, nb, A);
    const hazards = zones.filter(z => ["warpstorm", "chaos"].includes(z.kind) && crosses(na.pos, nb.pos, z.poly, inPoly))
      .map(z => ({ kind: z.kind, name: z.name || (z.kind === "warpstorm" ? "Варп-шторм" : "Владения Хаоса") }));
    const [mn, mx] = formulaRange(row.formula);
    const kindMult = { stable: 1, unstable: 2, perilous: 2, uncharted: 3 }[kind] || 1;
    return { a, b, aName: na.name, bName: nb.name, kind, routeId: route?.id || "", formula: row.formula, ex: row.ex,
             d: Math.round(dist(na.pos, nb.pos)), hazards, kindMult, baseEst: [mn, mx], est: [mn * kindMult, mx * kindMult] };
  });
  return { from, to, legs, viaRoutes, direct: !viaRoutes };
}

// ════════════════════════════════════════════════════════════════════════
//  Переход (только ГМ)
// ════════════════════════════════════════════════════════════════════════
async function roll(f) { return await new Roll(f).evaluate(); }
function degrees(rv, eff) { return signedDeg(rv, eff); }

function currentVeilTotal() {
  try { return veilTotal(resolveVeilContainer(canvas?.scene ?? game.scenes?.current).read()); } catch (e) { return 0; }
}

let _courseBusy = false;

/**
 * Совершить переход по курсу. ctx: { A, nodes, systems(byId), saveAtlas, subsectorOf(sysId)->name }
 * Возвращает итоговый атлас (уже сохранённый).
 */
export async function executeCourse(ctx, shipId, plan, { singleLeg = false } = {}) {
  if (!game.user.isGM) return;
  if (_courseBusy) {
    ui.notifications?.warn("Варп-переход уже выполняется.");
    return;
  }
  const { A, nodes } = ctx;
  const ship = game.actors.get(shipId);
  const entry = A.ships?.[shipId];
  if (!ship || !entry || !plan?.legs?.length || orbitRunning.has(ship)) return;
  const legsToRun = singleLeg ? plan.legs.slice(0, 1) : plan.legs;
  let remainingLegs = singleLeg && plan.legs.length > 1 ? plan.legs.slice(1) : [];
  _courseBusy = true;
  try {
  const profile = shipWarpProfile(ship), st = storesFor(ship);
  const outside = profile.ftl > 0;
  if (!outside && (profile.disabled || !st.self && !st.fuel)) {
    ui.notifications?.warn("Нельзя набрать ход для прыжка. Проверьте бак и варп-двигатель.");
    return;
  }
  const timeRatio = Math.max(1,Number(ship.system.voidStores?.timeRatio)||12);
  const navInfo = shipNavigator(ship);
  const nav = navInfo && !isBlind(profile) ? navSkill(navInfo.actor) : null;
  const skills = nav ? buildRitualSkills(navInfo.actor) : [];
  const findSkill = (regex, fallback = 0) => Number(skills.find(s=>regex.test(s.label))?.total ?? fallback);
  const sense = findSkill(/psyniscience|псинисц|псионич.*чуть|психонаук/i);
  const lore = findSkill(/астромант|astromancy/i);
  const trade = findSkill(/астрограф|astrographer/i);
  const warpNavBonus = Number(ship.system?.derived?.crewTalents?.warpNavBonus) || 0;
  const veilT = currentVeilTotal(), veilMod = veilNavMod(veilT);
  const gmLines = [], rolls = [];
  let totalDays = 0, worldDays = 0, fuel = 0, at = legsToRun[0].a, diverted = null, lost = false;
  const newlyCharted = [], changes = [];
  const charts = {...ship.system.voidStores?.charts};
  const dice = async formula=>{ const r = await roll(formula); rolls.push(r); return r.total; };

  for (const [i, leg] of legsToRun.entries()) {
    const L = { head: `${i + 1}. ${esc(leg.aName)} → ${esc(leg.bName)}`, lines: [] };
    const key = [leg.a,leg.b].sort().join("_")+"_"+(navInfo?.actor.id||"none");
    const log = charts[key] || {};
    const raw = await dice("1d10");
    const stabilityRoll = Math.max(1,Math.min(10,raw+(ROUTE_STAB_MOD[leg.kind]??0)));
    const route = await rollRoute(dice,1,{
      stabilityRoll, knowledge:log.visits>=10 ? 3 : log.known ?? (leg.routeId ? 1 : 0)
    });
    if (log.visits && route.survey === 10) route.survey = 9;
    const legForm = leg.formula || (nodes[leg.a]?.pos && nodes[leg.b]?.pos ? legFormula(nodes[leg.a], nodes[leg.b], A).formula : "1d10");
    const rolledDays = await dice(legForm);
    const hazard = h=>["warpstorm","chaos"].includes(h.kind);
    const naPos = nodes[leg.a]?.pos, nbPos = nodes[leg.b]?.pos;
    const hidden = naPos && nbPos && typeof ctx.inPoly === "function"
      ? (A.zones || []).filter(z=>hazard(z) && crosses(naPos,nbPos,z.poly,ctx.inPoly)) : [];
    const legHaz = [...(leg.hazards||[]), ...hidden];
    const storm = !outside && legHaz.some(h=>h.kind==="warpstorm") ? await dice("1d5") : 0;
    const stormMod = [0,-20,-20,-40,-40,-60][storm];
    if (storm) L.lines.push(`Варп-шторм ${storm}: ${esc(WARP_STORMS[storm-1].travel)}.`);
    if (storm>=2) route.light = 10;
    const p = routeProfile(route), stab = p.row;
    const base = rolledDays * stab.durMult * (!outside && profile.warpEngineDmg ? 2 : 1);
    L.lines.push(`${p.labels.map(esc).join(" · ")}. Исходная длительность ${base} сут.`);
    const tests = [];
    let beacon = false, estimate = 1, bonus = veilMod + stormMod - (profile.occulum==="damaged" ? 20 : 0);
    let deg = -3;
    if (nav && !outside) {
      const omens = p.known && sense && degrees(await dice("1d100"),sense+p.sense+(stab.psyMod||0)+stormMod)>0;
      if (!omens) estimate = await dice("1d5");
      const seen = degrees(await dice("1d100"),sense+p.first+p.sense+stormMod);
      beacon = seen>0;
      bonus += Math.trunc(seen/2)*10;
      const eff = nav.total + bonus + routeNavigation(route, false, warpNavBonus);
      const n = await dice("1d100");
      deg = degrees(n,eff);
      tests.push(deg);
      L.lines.push(`Проводник ${esc(navInfo.actor.name)}. Оценка ${estimate}, маяк ${beacon?"виден":"не виден"}. Навигация: ${n} против ${eff} → ${deg>0?deg+" СУ":-deg+" СП"}.`);
    } else if (!outside) L.lines.push("Прыжок вслепую: длительность ×4, выход +75.");
    const timing = jumpTime(base,deg,route,!nav);
    let days = outside ? Math.ceil(base*profile.ftl) : warpQuantity(timing.days,profile.speed);
    let extraDays = 0, urgent = !!nav && route.features.includes("undocumented") && deg<=-3;
    const journey = {...profile,route};
    if (!outside) {
      const cm = await dice("1d100");
      journey.badOmens = degrees(cm,Number(ship.system.crew?.morale ?? 100)) < 0;
      if (journey.badOmens) {
        const captain = findSkill(/command|командован/i,crewRatingSkill(ship.system.crew?.rating));
        journey.badOmens = degrees(await dice("1d100"),captain+stormMod)<0;
        L.lines.push(journey.badOmens?"Дурные знамения +20.":"Капитан подавил суеверия.");
      }
      const enc = [];
      const invade = async ()=>{
        const mod = (profile.gellar==="ok"?-30:profile.gellar==="off"?30:0)+(route.features.includes("pilgrim")?5:0);
        const row = lookupTable(WARP_INVASIONS,await dice("1d100")+mod);
        enc.push(`Вторжение. <b>${esc(row.name)}</b> — ${esc(row.text)}`);
      };
      if (profile.gellar!=="ok") await invade();
      const nEnc = encounterCount(days,profile.luring);
      const totals = new Map();
      for (let k=0;k<nEnc;k++) {
        if (k>=nEnc/2 && route.nextStability) journey.route={...route,stabilityRoll:route.nextStability};
        const rv = await dice(profile.gellar==="ok" ? "1d100":"2d100kh");
        const row = lookupTable(WARP_ENCOUNTERS,rv + encounterMod(journey));
        totals.set(row,(totals.get(row)||0)+1);
        if (storm>=4) totals.set(WARP_ENCOUNTERS[8],(totals.get(WARP_ENCOUNTERS[8])||0)+1);
        if (row.min===36) await invade();
        if (row.min===46 || row.min===86) extraDays += await dice(row.min===46?"1d5":"1d10");
        if (row.min===96) { urgent=true; break; }
      }
      for (const [row,count] of totals) enc.push(`${count} × <b>${esc(row.name)}</b> — ${esc(row.text)}`);
      L.lines.push(`Столкновения: <ul>${enc.map(e=>`<li>${e}</li>`).join("")}</ul>`);
      if (legHaz.some(h=>h.kind==="chaos")) L.lines.push("Владения Хаоса. +10 к Галлюцинациям.");
    }
    const legFuel = outside ? 0 : plasmaCost(st,"warp",days+extraDays);
    const check = voyagePlan(ship,{fuel:fuel+legFuel});
    if (check.missing) {
      ui.notifications?.warn(`Для отрезка ${leg.aName} — ${leg.bName} не хватает ${check.missing} тунов плазмы.`);
      remainingLegs = plan.legs.slice(i);
      if (!gmLines.length) return;
      break;
    }
    let exitDays = 0, exitNote = "";
    const x = exitCheck({estimate,beacon,blind:!nav,urgent,duration:days,extraDays,estimateScale:timing.estimateScale});
    let exact = outside || x.exact, shift = x.shift;
    if (!exact && x.roll) {
      const eff = nav.total + bonus + routeNavigation(route, true, warpNavBonus) - 20;
      const xd = degrees(await dice("1d100"),eff);
      tests.push(xd);
      if (xd>0 && shift && beacon) shift = 0;
      else exact = xd>0;
    }
    if (!exact) {
      const iv = await dice("1d100") + shift;
      const row = lookupTable(INACCURATE_EXIT,iv);
      L.lines.push(`Неточный выход, ${iv}: ${esc(row.text)}`);
      ({exitDays=0,exitNote="",diverted=null,lost=false} = await inaccurate(iv,leg,ctx));
    } else L.lines.push(outside ? "Сверхсветовой ход вне варпа." : "Точный выход.");
    const legDays = days + extraDays + exitDays;
    fuel += legFuel;
    totalDays += legDays;
    worldDays += (days+extraDays)*(outside?1:timeRatio)+exitDays;
    const stress = nav && !outside ? fatigueCost({...journey,days,extraDays,tests}).fatigue : 0;
    L.lines.push(`На борту ${legDays} сут., расход ${legFuel} тун.${stress?" Усталость Проводника +"+stress+".":""} ${esc(exitNote)}`);
    gmLines.push(L);
    at = lost ? null : (diverted || leg.b);
    if (!lost && !diverted && !outside && nav) {
      const previous = log.points || 0, visits = (log.visits||0)+(route.features.includes("intuitive")?2:1);
      const progress = {previous,days:rolledDays,route,degrees:tests,exact,shift};
      let map = {points:previous};
      if (!leg.routeId && !stab.noRecord) {
        const bonus = 10*(log.flights||0);
        progress.lore = degrees(await dice("1d100"),lore+bonus);
        map = chartRoute(progress);
        if (map.recordable) map = chartRoute({...progress,trade:degrees(await dice("1d100"),trade+map.mod+bonus)});
        L.lines.push(`Прокладка: ${map.points}/${map.required} ОМ, карта: ${map.map}.${!lore||!trade?" Проверьте наличие Astromancy и Astrographer.":""}`);
        if (map.opened && !(A.routes||[]).some(r=>(r.a===leg.a&&r.b===leg.b)||(r.a===leg.b&&r.b===leg.a))) {
          changes.push({id:foundry.utils.randomID(10),a:leg.a,b:leg.b,kind:route.stabilityRoll<=7?"stable":"unstable",
            note:`Проложен навигатором ${navInfo.actor.name} (${ship.name})`});
          newlyCharted.push(`${leg.aName} — ${leg.bName}`);
        }
      }
      charts[key] = {flights:(log.flights||0)+1,visits,points:map.points,known:Math.max(log.known||0,map.opened?2:1)};
    }
    if (diverted || lost) break;
  }

  // ── Применить: корабль, время, запасы, цикл Протектората ──
  const acc = (Number(ship.system.voidStores?.days ?? entry.dayAcc) || 0) + totalDays;
  const months = Math.floor(acc / 30);
  const supply = await applyVoyage(ship,{fuel,months});
  await ship.update({"system.voidStores.charts":charts,"system.voidStores.days":acc%30});
  if (changes.length) A.routes = [...(A.routes||[]),...changes];
  entry.dayAcc = acc % 30;
  entry.sys = at || ""; entry.body = ""; entry.inWarp = lost;
  // Пройденный путь (для анимации у всех): до места выхода.
  const path = [legsToRun[0].a, ...legsToRun.slice(0, gmLines.length).map(l => l.b)];
  if (diverted) path[path.length - 1] = diverted;
  A.jump = { id: foundry.utils.randomID(8), ship: shipId, path: lost ? path.slice(0, -1) : path, at: Date.now() };
  A.plan = (!lost && !diverted && remainingLegs.length)
    ? { ...plan, from: at, legs: remainingLegs }
    : null;
  await ctx.saveAtlas(A);
  try { await game.time.advance(worldDays * 86400); } catch (e) { /* время мира недоступно */ }
  let protWarpDaysAdded = false;
  try {
    if (totalDays > 0 && ship.system?.shipRelation === "player") {
      const eng = await import("./protectorate-engine.mjs");
      protWarpDaysAdded = await eng.addDaysToCycle(worldDays, { fromTravel: true });
    }
  } catch (e) { console.warn("warhammer-dbc | protectorate addDaysToCycle:", e); }

  // ── Чат ──
  const fromName = nodes[legsToRun[0].a]?.name || "?";
  const arrive = lost ? "затерян в Имматериуме" : (nodes[at]?.name || "?");
  const targetId = legsToRun[legsToRun.length - 1]?.b || plan.to;
  const planned = nodes[targetId]?.name || "?";
  const outcome = lost ? `<span class="bad">Корабль не вышел из варпа.</span>`
    : diverted ? `<span class="bad">Сбились с курса: вместо «${esc(planned)}» — «${esc(arrive)}».</span>`
    : remainingLegs.length ? `Промежуточный выход у «${esc(arrive)}» (осталось отрезков: ${remainingLegs.length}).`
    : `Выход у цели.`;
  await ChatMessage.create({
    speaker: { alias: "Варп-навигация" },
    content: `<div class="wh-roll-result wh-warp-card sx-jump-card">
      <div class="roll-header">⟁ Варп-переход: ${esc(ship.name)}</div>
      <div class="roll-threshold">${esc(fromName)} → ${esc(arrive)} · <b>${totalDays} сут.</b>${gmLines.length > 1 ? ` · отрезков: ${gmLines.length}` : ""}</div>
      <div class="roll-outcome">${outcome}</div>
      ${newlyCharted.length ? `<div class="roll-threshold" style="color:var(--wh-ok, #5ee39a)"><b>Нанесён новый маршрут в Атлас:</b> ${esc(newlyCharted.join("; "))}</div>` : ""}
      <div class="roll-threshold">Мировое время +${worldDays} сут. Плазма −${fuel} тун. Провизия: ${supply.food} гр.${supply.hungry ? " Голод: "+supply.hungry+" сут." : ""}</div>
    </div>`
  });
  await ChatMessage.create({
    speaker: { alias: "Варп-навигация" }, whisper: ChatMessage.getWhisperRecipients("GM").map(u => u.id), rolls,
    content: `<div class="wh-roll-result wh-warp-card sx-jump-card gm">
      <div class="roll-header">Варп-переход — для Мастера</div>
      ${gmLines.map(L => `<div class="sx-jleg"><b>${L.head}</b>${L.lines.map(x => `<div>${x}</div>`).join("")}</div>`).join("")}
      <div class="roll-threshold">Завеса сцены: ${veilT >= 0 ? "+" : ""}${veilT} (мод. навигации ${veilMod >= 0 ? "+" : ""}${veilMod}) · Время мира: +${worldDays} сут.${protWarpDaysAdded ? ` · Протекторат: +${worldDays} сут.` : (totalDays > 0 && ship.system?.shipRelation === "player" ? " · учёт перелётов Протектората выкл." : "")}</div>
    </div>`
  });
  return A;
  } finally {
    _courseBusy = false;
  }
}

/**
 * Свободное перемещение / переход корабля в целевую систему БЕЗ варп-проверок,
 * бросков Навигатора, расхода припасов и варп-столкновений.
 * Работает как с проложенным курсом, так и при перетаскивании корабля по карте
 * или выборе цели из досье (в том числе выводит корабль из состояния inWarp).
 */
export async function moveShipFree(ctx, shipId, toSysId, { path = null, silent = false } = {}) {
  const { A, nodes = {}, saveAtlas } = ctx || {};
  if (!A?.ships?.[shipId] || !toSysId) return null;
  const entry = A.ships[shipId];
  const ship = ctx.ship || globalThis.game?.actors?.get?.(shipId) || null;
  const destNode = nodes[toSysId] || (A.pos?.[toSysId] ? { id: toSysId, name: globalThis.game?.actors?.get?.(toSysId)?.name || toSysId, pos: A.pos[toSysId] } : null);
  if (!destNode) return null;

  const fromId = entry.sys || "";
  if (fromId === toSysId && !entry.inWarp) {
    if (A.plan?.ship === shipId) {
      A.plan = null;
      if (typeof saveAtlas === "function") await saveAtlas(A);
    }
    return A;
  }

  let jumpPath = [];
  if (Array.isArray(path) && path.length >= 2) {
    jumpPath = path.filter(id => id && (nodes[id]?.pos || A.pos?.[id]));
    if (jumpPath.at(-1) !== toSysId) jumpPath.push(toSysId);
  } else if (fromId && fromId !== toSysId && (nodes[fromId]?.pos || A.pos?.[fromId])) {
    jumpPath = [fromId, toSysId];
  }

  entry.sys = toSysId;
  entry.body = "";
  entry.inWarp = false;
  const jid = globalThis.foundry?.utils?.randomID?.(8) || Math.random().toString(36).slice(2, 10);
  A.jump = jumpPath.length >= 2 ? { id: jid, ship: shipId, path: jumpPath, at: Date.now() } : null;
  if (A.plan?.ship === shipId) A.plan = null;

  if (typeof saveAtlas === "function") await saveAtlas(A);
  if (!silent) {
    const shipName = ship?.name || "Корабль";
    const destName = destNode.name || globalThis.game?.actors?.get?.(toSysId)?.name || "систему";
    globalThis.ui?.notifications?.info?.(`«${shipName}» перемещён в систему «${destName}» (без проверки).`);
  }
  return A;
}

/** Неточный выход: доп. сутки или увод корабля в другую систему. */
async function inaccurate(v, leg, ctx) {
  const { nodes } = ctx;
  const target = nodes[leg.b];
  const pickFrom = list => list.length ? list[Math.floor(Math.random() * list.length)] : null;
  const sysNodes = Object.values(nodes).filter(n => n.kind === "system" && n.id !== leg.b);
  if (v <= 25) { const r = await roll("1d5"); return { exitDays: r.total, exitNote: `${r.total} сут. в материуме до цели` }; }
  if (v <= 50) { const r = await roll("1d10"); return { exitDays: r.total, exitNote: `${r.total} сут. в материуме до цели` }; }
  if (v <= 75) return { exitDays: 0, exitNote: "вышли у ближайшего значимого объекта рядом с целью" };
  if (v <= 100) {
    const sameReg = target?.region ? sysNodes.filter(x => x.region && x.region === target.region) : [];
    const nearest = target?.pos
      ? [...sysNodes].sort((a, b) => dist(a.pos, target.pos) - dist(b.pos, target.pos)).slice(0, 3)
      : sysNodes;
    const n = pickFrom(sameReg) || pickFrom(nearest);
    return { diverted: n?.id || null, exitNote: n ? `увело в систему ${n.name}` : "" };
  }
  if (v <= 120) {
    const otherReg = target?.region ? sysNodes.filter(x => x.region !== target.region) : sysNodes;
    const pool = target?.pos
      ? [...otherReg].sort((a, b) => dist(a.pos, target.pos) - dist(b.pos, target.pos)).slice(0, 5)
      : otherReg;
    const n = pickFrom(pool);
    return { diverted: n?.id || null, exitNote: n ? `увело в соседний субсектор: ${n.name}` : "" };
  }
  if (v <= 140) {
    const n = pickFrom(sysNodes);
    return { diverted: n?.id || null, exitNote: `увело через сектор${n ? ` к ${n.name}` : ""}; время сдвинулось на ±1d5 лет (решает Мастер)` };
  }
  return { lost: true, exitNote: "корабль затерян в варпе (5d10 DP); где и когда выйдет — решает Мастер" };
}

// Положение орбиты, когда на старой карте есть только порядок тел и углы.
// Пустой id — граница системы. Спутники сохраняют зону и румб планеты.
function transitPosition(actor, id, items) {
  if (!id) return { zone:4, bearing:1 };
  const b = actor.items.get(id);
  const parent = b && actor.items.get(b.system.parentId);
  const orbit = parent && parent.system.bodyType !== "star" ? parent : b;
  const s = orbit?.system || {};
  const outer = items.filter(i=>i.system.zone==="outerReaches" && i.system.parentId===s.parentId)
    .sort((a,b)=>(a.system.orbitOrder??1e6)-(b.system.orbitOrder??1e6));
  const zone = s.zone==="innerCauldron" ? 0 : s.zone==="primaryBiosphere" ? 1 :
    outer.indexOf(orbit)>=Math.ceil(outer.length/2) ? 3 : 2;
  const pos = s.orbitPos;
  const angle = s.orbitAngle ?? (pos?.length===2 ? Math.atan2(pos[0],-pos[1])*180/Math.PI : (s.orbitOrder??items.indexOf(orbit))*137.51);
  const bearing = 1+Math.floor(((angle%360)+360)%360/36);
  return {zone,bearing,body:b,station:b?.system.bodyType==="station",satellite:parent && orbit===parent ? parent.id : ""};
}

async function flyToOrbit(ctx,ship,e,sysActor,bodyId,hdw) {
  if ((e.body || "")===(bodyId || "")) return;
  const {voidZoneCount} = await import("../constants/void-system.mjs");
  const items = Array.from(sysActor.items.contents ?? sysActor.items.values());
  const a = transitPosition(sysActor,e.body,items), b = transitPosition(sysActor,bodyId,items);
  const size = Math.max(0,...items.filter(i=>i.system.bodyType==="star").map(i=>
    voidZoneCount(i.system.starClass,"outerReaches",1,"normal",3)));
  const moon = !!((a.satellite && a.satellite===bodyId) || (b.satellite && b.satellite===e.body));
  const tFlags = ship.system?.derived?.crewTalents?.flags || {};
  const t = transit({from:a.zone,to:b.zone,start:a.bearing,end:b.bearing,hdw,star:size===1 ? 0 : size===5 ? 2 : 1,
    station:a.station||b.station,moon,
    orbitalReckoner: Boolean(tFlags.orbitalReckoner),
    slingshotMaster: Boolean(tFlags.slingshotMaster)});
  const arrival = bodyId ? await roll("1d5") : null;
  const hours = Math.ceil(24*t.days)+Number(arrival?.total||0);
  const st = storesFor(ship), fuel = plasmaCost(st,"cruise",Math.ceil(t.distance));
  const onFumes = !st.self && !st.fuel;
  if (!onFumes && voyagePlan(ship,{fuel}).missing) {
    ui.notifications?.warn("Плазмы недостаточно для всего перелёта. Пополните бак или разбейте курс на участки.");
    return;
  }
  const time = (Number(ship.system.voidStores?.days ?? e.dayAcc)||0)+hours/24;
  const supplies = await applyVoyage(ship,{fuel:onFumes?0:fuel,months:Math.floor(time/30)});
  e.dayAcc = time%30;
  await ship.update({"system.voidStores.days":e.dayAcc});
  e.body = bodyId || "";
  await ctx.saveAtlas(ctx.A);
  try { await game.time.advance(hours*3600); } catch { /* часы мира могут быть недоступны */ }
  let prot = 0;
  if (ship.system.shipRelation==="player") {
    const eng = await import("./protectorate-engine.mjs");
    prot = await eng.addDaysToCycle(0,{fromTravel:true,hours});
  }
  const rolls = arrival ? [arrival] : [], contacts = [], notes = [];
  for (let k=0;k<t.encounters;k++) {
    const check = await roll("1d10");
    rolls.push(check);
    if (check.total<t.threshold) continue;
    const {generateEncounter} = await import("../constants/star-system.mjs");
    const signal = generateEncounter({useNames:false});
    contacts.push(`<div>${esc(signal.name)}. ${esc(signal.system.description)}</div>`);
    notes.push(`<div>${esc(signal.system.gmNotes)}</div>`);
  }
  const target = b.body ? (b.body.system.signal && !b.body.system.scouted ? "Неопознанный сигнал" : b.body.name) : "Точка Мандевиля";
  await ChatMessage.create({speaker:{alias:"Навигация"},rolls,
    content:`<div class="wh-roll-result wh-warp-card sx-jump-card"><div class="roll-header">${esc(ship.name)} · ${esc(sysActor.name)} → ${esc(target)}</div>
      <div>${t.distance} VL, HDW ${hdw}. В пути ${moon ? Math.ceil(t.days*24)+" ч." : t.days+" сут."}${arrival?" + "+arrival.total+" ч. сближения":""}.
      ${onFumes?"На плазменных парах.":"Плазма −"+fuel+" тун."} Провизия: ${supplies.food} гр.${prot?" Протекторат: +"+prot+" сут.":""}</div>${contacts.join("")}</div>`});
  if (notes.length) await ChatMessage.create({speaker:{alias:"Встречи в пути"},whisper:ChatMessage.getWhisperRecipients("GM").map(u=>u.id),content:notes.join("")});
}

const orbitRunning = new WeakSet();
/** Перелёт по таблице VL / HDW. Режим старых карт сохранён для актёров без HDW. */
export async function orbitShip(ctx, shipId, sysActor, bodyId) {
  if (!game.user.isGM) return;
  const { A } = ctx;
  const e = A.ships?.[shipId], ship = game.actors.get(shipId);
  if (!e || !ship || e.sys !== sysActor.id) return;
  const hdw = Number(ship.system.derived?.headwayLoaded ?? ship.system.derived?.headway);
  if (hdw > 0) {
    if (orbitRunning.has(ship) || _courseBusy) return ui.notifications.warn("Перелёт уже выполняется.");
    orbitRunning.add(ship);
    try { return await flyToOrbit(ctx,ship,e,sysActor,bodyId,hdw); }
    finally { orbitRunning.delete(ship); }
  }
  const ZI = { innerCauldron: 0, primaryBiosphere: 1, outerReaches: 2 };
  const zoneOf = id => { const b = sysActor.items.get(id); const p = b && sysActor.items.get(b.system.parentId); return (p && p.system.bodyType !== "star" ? p.system.zone : b?.system.zone) || ""; };
  const z1 = e.body ? zoneOf(e.body) : "outerReaches", z2 = bodyId ? zoneOf(bodyId) : "outerReaches";
  const dz = Math.abs((ZI[z1] ?? 2) - (ZI[z2] ?? 1)) + (e.body === bodyId ? 0 : (e.body && bodyId ? 0 : 1));
  const r = await roll(dz ? `${dz}d5` : "1d10");
  const hours = dz ? r.total * 24 : r.total;
  const travelDays = dz ? Math.round(hours / 24) : 0;
  e.body = bodyId || "";
  await ctx.saveAtlas(A);
  try { await game.time.advance(hours * 3600); } catch (err) { /* нет времени мира */ }
  let protDaysAdded = false;
  try {
    if (hours > 0 && ship.system?.shipRelation === "player") {
      const eng = await import("./protectorate-engine.mjs");
      protDaysAdded = await eng.addDaysToCycle(0, { fromTravel: true, hours });
    }
  } catch (err) { console.warn("warhammer-dbc | orbitShip protectorate addDaysToCycle:", err); }
  const body = bodyId ? sysActor.items.get(bodyId) : null;
  const bodyLabel = body
    ? ((body.system?.signal && !body.system?.scouted) ? "Неопознанный сигнал" : body.name)
    : "Точка Мандевилля";
  await ChatMessage.create({ speaker: { alias: "Навигация" }, rolls: [r],
    content: `<div class="wh-roll-result wh-warp-card sx-jump-card"><div class="roll-header">⟁ ${esc(ship.name)}: ${body ? "выход на орбиту" : "возврат к точке прыжка"}</div>
      <div class="roll-threshold">${esc(sysActor.name)} · ${esc(bodyLabel)} · в пути <b>${dz ? `${travelDays} сут.` : `${hours} ч`}</b>${protDaysAdded ? ` · Протекторат: <b>+${protDaysAdded} сут.</b>` : ""}</div></div>` });
}

const ROUTE_UPGRADE = { uncharted: "perilous", perilous: "unstable", unstable: "stable" };
const ROUTE_UP_LABEL = { stable: "Стабильный", unstable: "Нестабильный", perilous: "Гибельный" };

/**
 * Разведка и укрепление варп-маршрута (тест Навигатора корабля на одном из концов маршрута).
 * Успех (≥ 2 СУ) повышает стабильность: неизведанный → гибельный → нестабильный → стабильный.
 */
export async function surveyRoute(ctx, routeId) {
  const { A, nodes, saveAtlas } = ctx;
  const route = (A.routes || []).find(r => r.id === routeId);
  if (!route) return false;
  const nextKind = ROUTE_UPGRADE[route.kind || "stable"];
  if (!nextKind) { ui.notifications?.info("Этот маршрут уже полностью стабилизирован."); return false; }

  // Ищем корабль игрока на одном из концов маршрута
  const shipsHere = fleetList(A).filter(f => (f.sys === route.a || f.sys === route.b) && !f.inWarp && canCommand(f.actor));
  const shipEntry = shipsHere.find(f => shipNavigator(f.actor)) || shipsHere[0];
  if (!shipEntry && !game.user.isGM) {
    ui.notifications?.warn("Для картографирования маршрута ваш корабль должен находиться в одной из конечных систем.");
    return false;
  }
  const ship = shipEntry?.actor;
  const navI = ship ? shipNavigator(ship) : null;
  const nav = navI ? navSkill(navI.actor) : null;
  if (!nav && !game.user.isGM) {
    ui.notifications?.warn("Для картографирования варп-маршрута на борту корабля должен быть Навигатор.");
    return false;
  }
  let surveyBonus = 0;
  try {
    const eng = await import("./protectorate-engine.mjs");
    surveyBonus = eng.getLiveProtectorate(A).mods.surveyBonus || 0;
  } catch (e) { console.warn("warhammer-dbc | surveyRoute protectorate bonus:", e); }

  const veilMod = veilNavMod(currentVeilTotal());
  const baseSkill = nav ? nav.total : 15;
  const target = baseSkill + veilMod + surveyBonus - 10;
  const r = await roll("1d100");
  const deg = degrees(r.total, target);
  const upgraded = deg >= 2;
  if (upgraded && game.user.isGM) {
    route.kind = nextKind;
    await saveAtlas(A);
  }
  const aName = nodes[route.a]?.name || "?", bName = nodes[route.b]?.name || "?";
  await ChatMessage.create({
    speaker: { alias: `Картография · ${ship?.name || "Ордо Картографика"}` },
    rolls: [r],
    content: `<div class="wh-roll-result wh-warp-card sx-jump-card">
      <div class="roll-header">⟁ Разведка маршрута: ${esc(aName)} — ${esc(bName)}</div>
      <div class="roll-threshold">Навигация ${baseSkill}${!nav ? " (без Навигатора)" : ""}${veilMod ? ` ${veilMod >= 0 ? "+" : ""}${veilMod} Завеса` : ""}${surveyBonus ? ` +${surveyBonus} Доктрина` : ""} −10 → порог <b>${target}</b> · бросок <b>${r.total}</b></div>
      <div class="roll-outcome">${upgraded
        ? `<b style="color:var(--wh-ok, #5ee39a)">Успех (${deg} СУ)!</b> Маршрут переведён в категорию <b>«${ROUTE_UP_LABEL[nextKind]}»</b>${game.user.isGM ? "." : " (подтвердите у Мастера)."}`
        : deg > 0
          ? `Успех (${deg} СУ) — течение уточнено, но для стабилизации требуется 2+ СУ.`
          : `<span class="bad">Провал (${-deg} СП)</span> — течения Имматериума слишком нестабильны.`}</div>
    </div>`
  });
  return upgraded;
}

/**
 * Ауспекс-сканирование неразведанного небесного тела кораблём в системе.
 * Использует Обнаружение корабля (system.chars.detection) + бонусы доктрины Протектората.
 */
export async function auspexScanBody(sysActor, bodyItem, shipActor, atlasData = null) {
  if (!sysActor || !bodyItem) return false;
  if (bodyItem.system.scouted) { ui.notifications?.info(`${bodyItem.name} уже разведано.`); return false; }
  const rawDet = shipActor?.system?.derived?.chars?.detection ?? shipActor?.system?.chars?.detection;
  const det = Math.max(10, Number.isFinite(Number(rawDet)) && (shipActor?.system?.derived?.hasHull || Number(rawDet) > 0) ? Number(rawDet) : 25);
  let surveyBonus = 0;
  try {
    const eng = await import("./protectorate-engine.mjs");
    surveyBonus = eng.getLiveProtectorate(atlasData).mods.surveyBonus || 0;
  } catch (e) { console.warn("warhammer-dbc | auspexScanBody protectorate bonus:", e); }
  const target = det + 25 + surveyBonus; // Detection (обычно 10..40) + база 25 + бонус Протектората
  const r = await roll("1d100");
  const deg = degrees(r.total, target);
  const ok = deg > 0;
  let persisted = false;
  if (ok) {
    if (game.user.isGM || sysActor.isOwner) {
      const upd = { "system.scouted": true };
      if (deg >= 4 && game.user.isGM) upd["system.revealed"] = true;
      await bodyItem.update(upd);
      persisted = true;
    } else if (shipActor && game.users?.activeGM) {
      try {
        persisted = !!(await sendGmRequest("sectorFleet", {
          op: "auspex", ship: shipActor.id, sys: sysActor.id, body: bodyItem.id
        }));
      } catch (err) {
        console.warn("warhammer-dbc | auspexScanBody sectorFleet request:", err);
        persisted = false;
      }
    }
  }
  const revealName = game.user.isGM || !bodyItem.system.signal || persisted;
  const shownName = revealName ? bodyItem.name : "Неопознанный сигнал";
  await ChatMessage.create({
    speaker: { alias: `Ауспекс · ${shipActor?.name || "Сенсоры"}` },
    rolls: [r],
    content: `<div class="wh-roll-result wh-warp-card sx-jump-card">
      <div class="roll-header">◎ Ауспекс-разведка: ${esc(shownName)}</div>
      <div class="roll-threshold">Обнаружение ${det} + 25${surveyBonus ? ` + ${surveyBonus} Доктрина` : ""} → порог <b>${target}</b> · бросок <b>${r.total}</b></div>
      <div class="roll-outcome">${ok
        ? (persisted
          ? `<b style="color:var(--wh-ok, #5ee39a)">Сканирование успешно (${deg} СУ)!</b> Данные о теле «${esc(bodyItem.name)}» занесены в реестр${deg >= 4 && game.user.isGM ? " (вскрыты скрытые аномалии!)" : "."}`
          : `<b style="color:var(--wh-ok, #5ee39a)">Сканирование успешно (${deg} СУ)!</b> Мастер вне сети — попросите Мастера снять туман с объекта.`)
        : `<span class="bad">Помехи (${-deg} СП)</span> — сенсоры не пробили фон системы.`}</div>
    </div>`
  });
  return ok;
}
