// module/regions/tactical-regions.mjs
// ═══════════════════════════════════════════════════════════════════════════
//  Тактические поведения регионов Foundry v13–v14 (Warhammer DBC):
//   1. tacticalCover   — Укрытие WH40K (AP 4 / 8 / 12 / 16, авто-интеграция в evaluateTokenCover)
//   2. tacticalHazard  — Опасная зона (Радиация / Токсин / Вакуум / Огонь / Кислота; проверка герметичности)
//   3. warpZone        — Зона Варп-аномалии / Истончённой Завесы / Нуль-поля (сдвиг Завесы и Порога)
//   4. tacticalTerrain — Трудный/опасный ландшафт (штраф скорости, колючка, минное поле, невесомость)
//  Все расчётные функции чистые и 100% тестируются в Node без глобалов Foundry.
// ═══════════════════════════════════════════════════════════════════════════

import { isHelmetOffEffective } from "../constants/power-armour-history.mjs";
import { esc } from "../helpers/html.mjs";
import { actorItemsArray, applyChatMode, chatMode } from "../helpers/utils.mjs";

export const TACTICAL_REGION_TYPES = Object.freeze({
  cover:   "tacticalCover",
  hazard:  "tacticalHazard",
  warp:    "warpZone",
  terrain: "tacticalTerrain"
});

export const COVER_PRESETS = Object.freeze({
  light:  { label: "Лёгкое укрытие (дерево / ширма)", ap: 4 },
  medium: { label: "Среднее укрытие (пласталь / мешки)", ap: 8 },
  heavy:  { label: "Тяжёлое укрытие (рокрит / баррикада)", ap: 12 },
  bunker: { label: "Бункер / фортификация", ap: 16 }
});

export const HAZARD_META = Object.freeze({
  radiation: { label: "Радиация",          icon: "fa-solid fa-radiation",       color: "#d4e157", dmgType: "energy",   testChar: "t", sealProtects: true },
  toxic:     { label: "Токсичный туман",   icon: "fa-solid fa-biohazard",       color: "#76d275", dmgType: "chemical", testChar: "t", sealProtects: true },
  vacuum:    { label: "Вакуум / Разгерм.", icon: "fa-solid fa-wind",            color: "#7cc8ff", dmgType: "impact",   testChar: "t", sealProtects: true },
  fire:      { label: "Пожар / Прометий",  icon: "fa-solid fa-fire",            color: "#ff8a50", dmgType: "energy",   testChar: "ag", sealProtects: false },
  acid:      { label: "Кислотные лужи",    icon: "fa-solid fa-flask-vial",      color: "#aeea00", dmgType: "chemical", testChar: "ag", sealProtects: false }
});

export const TERRAIN_META = Object.freeze({
  difficult:  { label: "Трудный ландшафт", icon: "fa-solid fa-mountain",       speedMult: 0.5,  agMod: 0 },
  dangerous:  { label: "Опасный ландшафт", icon: "fa-solid fa-triangle-exclamation", speedMult: 0.5, agMod: -10 },
  barbedWire: { label: "Колючая проволока", icon: "fa-solid fa-burst",         speedMult: 0.5,  agMod: -10 },
  minefield:  { label: "Минное поле",      icon: "fa-solid fa-bomb",           speedMult: 0.5,  agMod: -20 },
  zeroG:      { label: "Невесомость",      icon: "fa-solid fa-meteor",         speedMult: 0.5,  agMod: -10 }
});

function _extractTokenPoint(token) {
  if (!token) return null;
  const obj = token.object ?? token;
  if (obj.center && Number.isFinite(Number(obj.center.x)) && Number.isFinite(Number(obj.center.y))) {
    return { x: Number(obj.center.x), y: Number(obj.center.y), elevation: Number(token.document?.elevation ?? token.elevation) || 0 };
  }
  const doc = token.document ?? token;
  if (Number.isFinite(Number(doc.x)) && Number.isFinite(Number(doc.y))) {
    const gs = Number(globalThis.canvas?.dimensions?.size ?? globalThis.canvas?.grid?.size) || 100;
    const w = Number(doc.width) || 1;
    const h = Number(doc.height) || 1;
    return { x: Number(doc.x) + (w * gs) / 2, y: Number(doc.y) + (h * gs) / 2, elevation: Number(doc.elevation) || 0 };
  }
  return null;
}

function _pointInSimpleShape(pt, shape) {
  if (!pt || !shape) return false;
  const t = String(shape.type || "").toLowerCase();
  if (t === "rectangle" || (Number.isFinite(shape.width) && Number.isFinite(shape.height) && Number.isFinite(shape.x) && Number.isFinite(shape.y))) {
    return pt.x >= shape.x && pt.x <= shape.x + shape.width && pt.y >= shape.y && pt.y <= shape.y + shape.height;
  }
  if (t === "ellipse" || t === "circle") {
    const rx = Number(shape.radiusX ?? shape.radius) || 0;
    const ry = Number(shape.radiusY ?? shape.radius) || rx;
    if (rx <= 0 || ry <= 0) return false;
    const dx = (pt.x - Number(shape.x || 0)) / rx;
    const dy = (pt.y - Number(shape.y || 0)) / ry;
    return (dx * dx + dy * dy) <= 1;
  }
  if (Array.isArray(shape.points) && shape.points.length >= 6) {
    let inside = false;
    const pts = shape.points;
    for (let i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2) {
      const xi = pts[i], yi = pts[i + 1], xj = pts[j], yj = pts[j + 1];
      if (((yi > pt.y) !== (yj > pt.y)) && (pt.x < ((xj - xi) * (pt.y - yi)) / ((yj - yi) || 1e-9) + xi)) {
        inside = !inside;
      }
    }
    return inside;
  }
  return false;
}

function _regionContainsPoint(region, pt) {
  if (!region || !pt) return false;
  if (typeof region.testPoint === "function") {
    try { return Boolean(region.testPoint(pt)); } catch { /* fallback below */ }
  }
  const shapes = Array.isArray(region.shapes) ? region.shapes : [...(region.shapes || [])];
  return shapes.some(sh => _pointInSimpleShape(pt, sh));
}

/** Возвращает все регионы сцены, содержащие указанный токен (поддерживает v14 token.document.regions + testPoint + фигуры). */
export function collectRegionsContainingToken(token, scene = null) {
  if (!token) return [];
  const doc = token.document ?? token;
  if (doc?.regions && (doc.regions instanceof Set || Array.isArray(doc.regions))) {
    const direct = [...doc.regions].filter(Boolean);
    if (direct.length) return direct;
  }
  const sc = scene || doc?.parent || globalThis.canvas?.scene || null;
  const rawRegions = sc?.regions ? (Array.isArray(sc.regions) ? sc.regions : [...sc.regions]) : [];
  if (!rawRegions.length) return [];
  const pt = _extractTokenPoint(token);
  if (!pt) return [];
  return rawRegions.filter(r => _regionContainsPoint(r, pt));
}

function _activeBehaviorsOfType(regions, type) {
  const out = [];
  for (const r of regions) {
    const behs = r?.behaviors ? (Array.isArray(r.behaviors) ? r.behaviors : [...r.behaviors]) : [];
    for (const b of behs) {
      if (!b || b.disabled || b.type !== type) continue;
      out.push({ region: r, behavior: b, system: b.system || {} });
    }
  }
  return out;
}

/** Определяет лучшее укрытие из активных регионов `tacticalCover`, в которых находится токен цели. */
export function evaluateTokenCoverRegions(targetToken, { scene = null, regions = null, isMelee = false } = {}) {
  const list = Array.isArray(regions) ? regions : collectRegionsContainingToken(targetToken, scene);
  const matches = _activeBehaviorsOfType(list, TACTICAL_REGION_TYPES.cover);
  let best = { hasCover: false, coverAP: 0, label: "", source: "", regionName: "" };
  for (const { region, system } of matches) {
    if (isMelee && system.ignoreMelee !== false) continue;
    const presetAP = COVER_PRESETS[system.coverType]?.ap ?? 8;
    const ap = Number.isFinite(Number(system.coverAP)) && Number(system.coverAP) > 0
      ? Math.round(Number(system.coverAP))
      : presetAP;
    if (ap > best.coverAP) {
      const rName = String(system.label || region.name || COVER_PRESETS[system.coverType]?.label || "Зона укрытия").trim();
      best = {
        hasCover: true,
        coverAP: ap,
        label: `${rName} (AP ${ap})`,
        source: "region",
        regionName: rName
      };
    }
  }
  return best;
}

const RE_DRUKHARI_RAD3 = /Призрачн[а-яё]*\s+брон|Ghostplate|Латы\s+Инкуба|Клинков[а-яё]*\s+Доспех\s+Инкуба|Incubus\s+(?:Warsuit|Plate|Blade\s*Armou?r)/i;

/**
 * Снижение интенсивности радиации от надетой закрытой друкхарской брони:
 *  - Призрачная броня / Латы Инкуба / Клинковый Доспех Инкуба: −3
 *  - Прочая закрытая друкхарская броня (не Open, шлем не снят): −2
 *  - Открытая броня (напр. Ведьмин Костюм) или снятый шлем: 0
 */
export function evaluateActorRadiationReduction(actor) {
  if (!actor) return { reduction: 0, armorName: "", reason: "" };
  const items = actorItemsArray(actor);
  let best = { reduction: 0, armorName: "", reason: "" };
  for (const it of items) {
    if (it.type !== "armor" || !it.system?.equipped) continue;
    const s = it.system || {};
    const at = String(s.armorType || "").toLowerCase();
    if (at !== "drukhari" && !s.drukhari) continue;
    const props = Array.isArray(s.properties) ? s.properties.map(p => String(p).toLowerCase()) : [];
    if (props.includes("open")) continue;
    if (Boolean(s.helmetOff || isHelmetOffEffective(it))) continue;
    const fullCoverage = (Number(s.head) || 0) > 0 && (Number(s.body) || 0) > 0
      && (Number(s.leftArm) || 0) > 0 && (Number(s.rightArm) || 0) > 0
      && (Number(s.leftLeg) || 0) > 0 && (Number(s.rightLeg) || 0) > 0;
    const isClosed = props.includes("sealed") || props.includes("void") || fullCoverage;
    if (!isClosed) continue;
    const nm = String(it.name || "");
    const red = RE_DRUKHARI_RAD3.test(nm) ? 3 : 2;
    if (red > best.reduction) {
      best = { reduction: red, armorName: nm, reason: `Снижение радиации −${red} (${nm})` };
    }
  }
  return best;
}

/** Проверяет, защищён ли актёр от вакуума/токсинов/радиации герметичной бронёй, респиратором или чертой Machine/Daemonic. */
export function evaluateActorSealProtection(actor, { hazardKind = "" } = {}) {
  if (!actor) return { sealed: false, reason: "" };
  const items = actorItemsArray(actor);
  // 1. Врождённый иммунитет (Machine / Daemonic / Construct / Undead)
  for (const it of items) {
    if (it.type !== "trait" && it.type !== "ability") continue;
    const nm = String(it.name || "");
    if (/\b(?:Machine|Daemonic|From Beyond|Undead)\b|Машина|Демоническ|Нежить/i.test(nm)) {
      return { sealed: true, reason: `Черта «${nm}»` };
    }
  }
  if (actor.type === "daemon" || actor.type === "demonPrince" || actor.type === "vehicle") {
    return { sealed: true, reason: actor.type === "vehicle" ? "Герметичный корпус техники" : "Демоническая природа" };
  }
  // 2. Надетая герметичная броня (учитываем снятый шлем!)
  // Для радиации закрытая друкхарская броня снижает интенсивность на −2/−3 (см. evaluateActorRadiationReduction),
  // а не даёт абсолютный иммунитет ко всем уровням.
  for (const it of items) {
    if (it.type !== "armor" || !it.system?.equipped) continue;
    const at = String(it.system?.armorType || "").toLowerCase();
    if (hazardKind === "radiation" && (at === "drukhari" || it.system?.drukhari)) continue;
    const props = Array.isArray(it.system?.properties) ? it.system.properties.map(p => String(p).toLowerCase()) : [];
    const isPower = ["power", "terminator", "exosuit", "aspect"].includes(at);
    const helmetRemoved = Boolean(it.system?.helmetOff || isHelmetOffEffective(it));
    if ((props.includes("sealed") || props.includes("void") || isPower) && !helmetRemoved) {
      return { sealed: true, reason: `Герметичная броня (${it.name})` };
    }
  }
  // 3. Ребризер / Респиратор / Вакуумный костюм
  for (const it of items) {
    if (it.type !== "gear" && it.type !== "implant") continue;
    const nm = String(it.name || "");
    if (/rebreather|ребризер|respirator|респиратор|void\s*suit|вакуумн[а-яё]*\s+костюм|скафандр|environmental\s*bodyglove/i.test(nm)) {
      return { sealed: true, reason: `Снаряжение (${nm})` };
    }
  }
  return { sealed: false, reason: "" };
}

/** Оценивает воздействие опасного региона (`tacticalHazard`) на конкретного актёра. */
export function evaluateHazardForActor(actor, behaviorSystem = {}, regionName = "") {
  const kind = HAZARD_META[behaviorSystem.hazardKind] ? behaviorSystem.hazardKind : "radiation";
  const meta = HAZARD_META[kind];
  const sealProtects = behaviorSystem.sealProtects !== undefined ? Boolean(behaviorSystem.sealProtects) : meta.sealProtects;
  const seal = sealProtects ? evaluateActorSealProtection(actor, { hazardKind: kind }) : { sealed: false, reason: "" };
  const label = String(behaviorSystem.label || regionName || meta.label).trim();
  const testMod = Number(behaviorSystem.testMod) || 0;
  const severity = Math.max(1, Math.min(10, Math.round(Number(behaviorSystem.severity) || 1)));
  const radProt = kind === "radiation" ? evaluateActorRadiationReduction(actor) : { reduction: 0, armorName: "", reason: "" };
  const radiationReduction = radProt.reduction;
  const effectiveSeverity = kind === "radiation" ? Math.max(0, severity - radiationReduction) : severity;
  const reducedToZero = kind === "radiation" && radiationReduction > 0 && effectiveSeverity === 0;
  const isProtected = seal.sealed || reducedToZero;
  const protectedReason = seal.sealed ? seal.reason : (radiationReduction > 0 ? radProt.reason : "");
  const damageFormula = String(behaviorSystem.damageFormula || "").trim();
  const penetration = Math.max(0, Math.round(Number(behaviorSystem.penetration) || 0));
  return {
    kind,
    label,
    icon: meta.icon,
    color: meta.color,
    dmgType: meta.dmgType,
    testChar: meta.testChar,
    testMod,
    severity,
    effectiveSeverity,
    radiationReduction,
    damageFormula,
    penetration,
    protected: isProtected,
    protectedReason,
    needsTest: !isProtected
  };
}

/** Суммирует локальные модификаторы Варп-зон (`warpZone`) для токена (сдвиг Завесы, Нуль-поле, бонус к Порогам). */
export function evaluateTokenWarpZones(token, { scene = null, regions = null } = {}) {
  const list = Array.isArray(regions) ? regions : collectRegionsContainingToken(token, scene);
  const matches = _activeBehaviorsOfType(list, TACTICAL_REGION_TYPES.warp);
  let veilShift = 0;
  let nullField = false;
  let perilsBonus = 0;
  const zones = [];
  for (const { region, system } of matches) {
    const vs = Number(system.veilShift) || 0;
    const pb = Math.max(0, Number(system.perilsBonus) || 0);
    const nf = Boolean(system.nullField);
    veilShift += vs;
    perilsBonus += pb;
    if (nf) nullField = true;
    zones.push({
      name: String(system.label || region.name || "Варп-зона").trim(),
      veilShift: vs,
      nullField: nf,
      perilsBonus: pb
    });
  }
  return { veilShift, nullField, perilsBonus, zones, active: zones.length > 0 };
}

/** Находит активный токен актёра на текущей сцене и оценивает локальные Варп-зоны (`warpZone`). */
export function evaluateActorWarpZones(actor, opts = {}) {
  if (!actor) return { veilShift: 0, nullField: false, perilsBonus: 0, zones: [], active: false };
  let tok = opts.token || actor.token || null;
  if (!tok && typeof actor.getActiveTokens === "function") {
    try {
      const list = actor.getActiveTokens(true, false);
      if (list?.[0]) tok = list[0];
    } catch { /* ignore */ }
  }
  if (!tok && Array.isArray(globalThis.canvas?.tokens?.placeables)) {
    tok = globalThis.canvas.tokens.placeables.find(t => t?.actor?.id && t.actor.id === actor.id) || null;
  }
  if (!tok && !Array.isArray(opts.regions)) {
    return { veilShift: 0, nullField: false, perilsBonus: 0, zones: [], active: false };
  }
  return evaluateTokenWarpZones(tok, opts);
}

/** Оценивает штрафы трудного/опасного ландшафта (`tacticalTerrain`) с учётом полёта и Акробатики. */
export function evaluateTokenTerrain(token, actor = null, { scene = null, regions = null } = {}) {
  const list = Array.isArray(regions) ? regions : collectRegionsContainingToken(token, scene);
  const matches = _activeBehaviorsOfType(list, TACTICAL_REGION_TYPES.terrain);
  if (!matches.length) {
    return { active: false, speedMult: 1, agTestMod: 0, hasTrap: false, trapFormula: "", trapPen: 0, ignoresTerrain: false, reason: "", zones: [] };
  }
  const targetActor = actor || token?.actor || null;
  const items = targetActor ? actorItemsArray(targetActor) : [];
  const hasFlyer = (Number(targetActor?.system?.movement?.flyer?.spd) || 0) > 0
    || items.some(i => (i.type === "trait" || i.type === "ability") && /\b(?:Flyer|Hoverer)\b|Пол[ёе]т|Парящ/i.test(String(i.name || "")));
  const hasIgnoreTalent = items.some(i => (i.type === "talent" || i.type === "trait") && /Gotta Stay Fast|Нельзя Останавливаться|Catfall|Acrobatic Mastery|Акробатическое Мастерство/i.test(String(i.name || "")));

  let speedMult = 1;
  let agTestMod = 0;
  let hasTrap = false;
  let trapFormula = "";
  let trapPen = 0;
  const zones = [];

  for (const { region, system } of matches) {
    const kind = TERRAIN_META[system.terrainKind] ? system.terrainKind : "difficult";
    const meta = TERRAIN_META[kind];
    const mult = Number(system.speedMult) > 0 ? Math.min(1, Number(system.speedMult)) : meta.speedMult;
    const mod = Number.isFinite(Number(system.agTestMod)) ? Number(system.agTestMod) : meta.agMod;
    const dmg = String(system.damageFormula || "").trim();
    const pen = Math.max(0, Number(system.penetration) || 0);
    if (kind !== "zeroG" || !hasFlyer) speedMult = Math.min(speedMult, mult);
    agTestMod += mod;
    if (dmg || kind === "minefield" || kind === "barbedWire") {
      hasTrap = true;
      if (dmg && !trapFormula) { trapFormula = dmg; trapPen = pen; }
    }
    zones.push({ kind, name: String(system.label || region.name || meta.label).trim(), speedMult: mult, agTestMod: mod, damageFormula: dmg, penetration: pen });
  }

  const ignoresTerrain = (hasFlyer && zones.every(z => z.kind !== "zeroG")) || hasIgnoreTalent;
  const reason = hasFlyer ? "Полёт / Парение" : (hasIgnoreTalent ? "Талант игнорирования ландшафта" : "");
  return {
    active: true,
    speedMult: ignoresTerrain ? 1 : speedMult,
    agTestMod: ignoresTerrain ? 0 : agTestMod,
    hasTrap: ignoresTerrain ? false : hasTrap,
    trapFormula,
    trapPen,
    ignoresTerrain,
    reason,
    zones
  };
}

const HAZARD_SUBTYPE_MAP = Object.freeze({ fire: "Fl", acid: "Ac" });
const HAZARD_CONDITION_MAP = Object.freeze({ fire: "burning", toxic: "poisoned", radiation: "radiation" });

/**
 * Генерирует HTML карточки опасного региона (`TacticalHazardBehavior`) с кликабельными кнопками
 * `.wh-hazard-roll-btn` (`data-environmental="1"` для активации `Protective (X)`).
 */
export function buildHazardCardHtml(actor, evalRes, triggerLabel = "Вход в зону") {
  const modNum = Math.trunc(Number(evalRes.testMod) || 0);
  const modStr = modNum >= 0 ? `+${modNum}` : `${modNum}`;
  const charKey = String(evalRes.testChar || "t").toLowerCase();
  const charUpper = charKey.toUpperCase();
  const sevShown = evalRes.effectiveSeverity ?? evalRes.severity ?? 1;
  const penNum = Math.max(0, Math.trunc(Number(evalRes.penetration) || 0));
  const dmgFormula = String(evalRes.damageFormula || "").trim();
  const dmgType = String(evalRes.dmgType || "energy").trim().toLowerCase();
  const subtype = HAZARD_SUBTYPE_MAP[evalRes.kind] || "";
  const condition = HAZARD_CONDITION_MAP[evalRes.kind] || "";
  const actorUuid = String(actor?.token?.uuid || actor?.document?.uuid || actor?.uuid || (actor?.id ? `Actor.${actor.id}` : "")).trim();
  const actorId = String(actor?.id || "").trim();

  const radNote = evalRes.radiationReduction > 0
    ? ` (${evalRes.severity} → ${sevShown}, ${esc(evalRes.protectedReason)})`
    : "";

  let body;
  if (evalRes.protected) {
    body = `<div class="roll-outcome"><span class="roll-success"><i class="fa-solid fa-shield-halved"></i> Защищён: ${esc(evalRes.protectedReason)}</span></div>`;
  } else {
    const resistBtn = `<button type="button" class="wh-hazard-roll-btn"`
      + ` data-hazard-action="resist" data-environmental="1"`
      + ` data-actor-uuid="${esc(actorUuid)}" data-actor-id="${esc(actorId)}"`
      + ` data-hazard-kind="${esc(evalRes.kind || "radiation")}" data-hazard-label="${esc(evalRes.label || "")}"`
      + ` data-test-char="${esc(charKey)}" data-test-mod="${modNum}" data-severity="${sevShown}"`
      + ` data-damage="${esc(dmgFormula)}" data-penetration="${penNum}"`
      + ` data-damage-type="${esc(dmgType)}" data-subtype="${esc(subtype)}" data-condition="${esc(condition)}">`
      + `<i class="fa-solid fa-dice-d20"></i> Проверка ${esc(charUpper)}${esc(modStr)}</button>`;

    const dmgBtn = dmgFormula
      ? `<button type="button" class="wh-hazard-roll-btn"`
        + ` data-hazard-action="damage" data-environmental="1"`
        + ` data-actor-uuid="${esc(actorUuid)}" data-actor-id="${esc(actorId)}"`
        + ` data-hazard-kind="${esc(evalRes.kind || "radiation")}" data-hazard-label="${esc(evalRes.label || "")}"`
        + ` data-severity="${sevShown}" data-damage="${esc(dmgFormula)}" data-penetration="${penNum}"`
        + ` data-damage-type="${esc(dmgType)}" data-subtype="${esc(subtype)}">`
        + `<i class="fa-solid fa-burst"></i> Урон среды (${esc(dmgFormula)}, Pen ${penNum})</button>`
      : "";

    body = `<div class="roll-damage-meta">Требуется проверка <b>${esc(charUpper)}${esc(modStr)}</b> (степень опасности ${sevShown}${radNote})${dmgFormula ? ` · при провале: <b>${esc(dmgFormula)}</b> (Pen ${penNum})` : ""}.</div>`
      + `<div class="roll-defense-section wh-hazard-actions" style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px;">${resistBtn}${dmgBtn}</div>`;
  }

  return `<div class="wh-roll-result">
      <div class="roll-header"><i class="${esc(evalRes.icon)}" style="color:${esc(evalRes.color)};margin-right:6px;"></i>${esc(evalRes.label)} → ${esc(actor?.name || "")}</div>
      <div class="roll-damage-meta">${esc(triggerLabel)}</div>
      ${body}
    </div>`;
}

async function _postHazardCard(actor, evalRes, triggerLabel = "Вход в зону") {
  if (!actor || typeof globalThis.ChatMessage?.create !== "function") return;
  await globalThis.ChatMessage.create(applyChatMode({
    speaker: globalThis.ChatMessage.getSpeaker?.({ actor }) || { alias: actor.name },
    content: buildHazardCardHtml(actor, evalRes, triggerLabel)
  }, chatMode()));
}

async function _postTerrainCard(actor, terr) {
  if (!actor || !terr?.active || typeof globalThis.ChatMessage?.create !== "function") return;
  const zNames = terr.zones.map(z => z.name).join(", ");
  const body = terr.ignoresTerrain
    ? `<div class="roll-outcome"><span class="roll-success">Игнорирует штраф ландшафта (${esc(terr.reason)})</span></div>`
    : `<div class="roll-damage-meta">Скорость: <b>×${terr.speedMult}</b>${terr.agTestMod ? ` · тест Ловкости <b>Ag${terr.agTestMod >= 0 ? `+${terr.agTestMod}` : terr.agTestMod}</b>` : ""}${terr.trapFormula ? ` · угроза: <b>${esc(terr.trapFormula)}</b> (Pen ${terr.trapPen})` : ""}.</div>`;

  await globalThis.ChatMessage.create(applyChatMode({
    speaker: globalThis.ChatMessage.getSpeaker?.({ actor }) || { alias: actor.name },
    content: `<div class="wh-roll-result">
      <div class="roll-header"><i class="fa-solid fa-mountain" style="color:#d9ba73;margin-right:6px;"></i>${esc(zNames)} → ${esc(actor.name)}</div>
      ${body}
    </div>`
  }, chatMode()));
}

function _isPrimaryHandlerClient() {
  const u = globalThis.game?.user;
  if (!u) return false;
  const gm = globalThis.game?.users?.activeGM;
  return gm ? gm.id === u.id : Boolean(u.isGM);
}

/** Создаёт 4 нативных класса RegionBehaviorType для Foundry v13–v14 (безопасно для Node-тестов). */
export function createTacticalRegionBehaviorClasses() {
  const Base = globalThis.foundry?.data?.regionBehaviors?.RegionBehaviorType;
  const fields = globalThis.foundry?.data?.fields;
  const REGION_EVENTS = globalThis.CONST?.REGION_EVENTS || { TOKEN_ENTER: "tokenEnter", TOKEN_TURN_START: "tokenTurnStart" };

  if (!Base || !fields) {
    const stub = class { static defineSchema() { return {}; } };
    return { TacticalCoverBehavior: stub, TacticalHazardBehavior: stub, WarpZoneBehavior: stub, TacticalTerrainBehavior: stub };
  }

  class TacticalCoverBehavior extends Base {
    static LOCALIZATION_PREFIXES = ["BEHAVIOR.TYPES.tacticalCover", "BEHAVIOR.TYPES.base"];
    static defineSchema() {
      return {
        coverType: new fields.StringField({ initial: "medium", choices: Object.fromEntries(Object.entries(COVER_PRESETS).map(([k, v]) => [k, v.label])) }),
        coverAP: new fields.NumberField({ initial: 8, min: 0, max: 32, integer: true, nullable: false }),
        ignoreMelee: new fields.BooleanField({ initial: true }),
        label: new fields.StringField({ initial: "", blank: true })
      };
    }
  }

  class TacticalHazardBehavior extends Base {
    static LOCALIZATION_PREFIXES = ["BEHAVIOR.TYPES.tacticalHazard", "BEHAVIOR.TYPES.base"];
    static defineSchema() {
      return {
        hazardKind: new fields.StringField({ initial: "radiation", choices: Object.fromEntries(Object.entries(HAZARD_META).map(([k, v]) => [k, v.label])) }),
        severity: new fields.NumberField({ initial: 1, min: 1, max: 10, integer: true, nullable: false }),
        testMod: new fields.NumberField({ initial: 0, min: -60, max: 30, integer: true, nullable: false }),
        damageFormula: new fields.StringField({ initial: "1d10", blank: true }),
        penetration: new fields.NumberField({ initial: 0, min: 0, max: 20, integer: true, nullable: false }),
        sealProtects: new fields.BooleanField({ initial: true }),
        triggerOnEnter: new fields.BooleanField({ initial: true }),
        triggerOnTurnStart: new fields.BooleanField({ initial: true }),
        label: new fields.StringField({ initial: "", blank: true })
      };
    }
    static async #onTokenEnter(event) {
      if (!_isPrimaryHandlerClient() || !this.triggerOnEnter) return;
      const actor = event?.data?.token?.actor;
      if (!actor) return;
      const res = evaluateHazardForActor(actor, this, this.region?.name || "");
      await _postHazardCard(actor, res, "Вход в опасную зону");
    }
    static async #onTurnStart(event) {
      if (!_isPrimaryHandlerClient() || !this.triggerOnTurnStart) return;
      const actor = event?.data?.token?.actor;
      if (!actor) return;
      const res = evaluateHazardForActor(actor, this, this.region?.name || "");
      await _postHazardCard(actor, res, "Начало хода в опасной зоне");
    }
    static events = {
      [REGION_EVENTS.TOKEN_ENTER]: TacticalHazardBehavior.#onTokenEnter,
      ...(REGION_EVENTS.TOKEN_TURN_START ? { [REGION_EVENTS.TOKEN_TURN_START]: TacticalHazardBehavior.#onTurnStart } : {})
    };
  }

  class WarpZoneBehavior extends Base {
    static LOCALIZATION_PREFIXES = ["BEHAVIOR.TYPES.warpZone", "BEHAVIOR.TYPES.base"];
    static defineSchema() {
      return {
        veilShift: new fields.NumberField({ initial: 3, min: -10, max: 20, integer: true, nullable: false }),
        nullField: new fields.BooleanField({ initial: false }),
        perilsBonus: new fields.NumberField({ initial: 0, min: 0, max: 30, integer: true, nullable: false }),
        label: new fields.StringField({ initial: "", blank: true })
      };
    }
  }

  class TacticalTerrainBehavior extends Base {
    static LOCALIZATION_PREFIXES = ["BEHAVIOR.TYPES.tacticalTerrain", "BEHAVIOR.TYPES.base"];
    static defineSchema() {
      return {
        terrainKind: new fields.StringField({ initial: "difficult", choices: Object.fromEntries(Object.entries(TERRAIN_META).map(([k, v]) => [k, v.label])) }),
        speedMult: new fields.NumberField({ initial: 0.5, min: 0.25, max: 1, nullable: false }),
        agTestMod: new fields.NumberField({ initial: 0, min: -60, max: 30, integer: true, nullable: false }),
        damageFormula: new fields.StringField({ initial: "", blank: true }),
        penetration: new fields.NumberField({ initial: 0, min: 0, max: 20, integer: true, nullable: false }),
        triggerOnEnter: new fields.BooleanField({ initial: true }),
        label: new fields.StringField({ initial: "", blank: true })
      };
    }
    static async #onTokenEnter(event) {
      if (!_isPrimaryHandlerClient() || !this.triggerOnEnter) return;
      const tok = event?.data?.token;
      const actor = tok?.actor;
      if (!actor) return;
      const terr = evaluateTokenTerrain(tok, actor, { regions: [this.region] });
      await _postTerrainCard(actor, terr);
    }
    static events = {
      [REGION_EVENTS.TOKEN_ENTER]: TacticalTerrainBehavior.#onTokenEnter
    };
  }

  return { TacticalCoverBehavior, TacticalHazardBehavior, WarpZoneBehavior, TacticalTerrainBehavior };
}

let _tacticalRegionsRegistered = false;

/** Регистрирует все 4 тактических RegionBehaviorType в CONFIG.RegionBehavior. */
export function registerTacticalRegionBehaviors() {
  if (_tacticalRegionsRegistered) return true;
  const cfg = globalThis.CONFIG?.RegionBehavior;
  if (!cfg) return false;
  _tacticalRegionsRegistered = true;

  const { TacticalCoverBehavior, TacticalHazardBehavior, WarpZoneBehavior, TacticalTerrainBehavior } = createTacticalRegionBehaviorClasses();
  cfg.dataModels ??= {};
  cfg.typeIcons ??= {};
  cfg.typeLabels ??= {};
  cfg.typeHints ??= {};

  const entries = [
    [TACTICAL_REGION_TYPES.cover,   TacticalCoverBehavior,   "fa-solid fa-shield-halved"],
    [TACTICAL_REGION_TYPES.hazard,  TacticalHazardBehavior,  "fa-solid fa-radiation"],
    [TACTICAL_REGION_TYPES.warp,    WarpZoneBehavior,        "fa-solid fa-hurricane"],
    [TACTICAL_REGION_TYPES.terrain, TacticalTerrainBehavior, "fa-solid fa-mountain"]
  ];
  for (const [key, Cls, icon] of entries) {
    cfg.dataModels[key] = Cls;
    cfg.typeIcons[key] = icon;
    cfg.typeLabels[key] = `TYPES.RegionBehavior.${key}`;
    cfg.typeHints[key] = `BEHAVIOR.TYPES.${key}.hint`;
  }
  return true;
}
