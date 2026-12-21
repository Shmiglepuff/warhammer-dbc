/**
 * РУЧНЫЕ ЩИТЫ (корбук стр. 215).
 *
 * Щит — это рукопашное оружие со свойством Defensive, которое ДОПОЛНИТЕЛЬНО
 * даёт AP на прикрываемые им зоны. В данных это поля `system.shieldAP` и
 * `system.shieldZones` (см. билдер M() в aeldari-weapons.mjs).
 *
 * Запись зон из книги: «Т+Р1+Р2+Н1+Н2+(Г)»
 *   Г  — голова          Т — торс
 *   Р1 — рука со щитом   Р2 — вторая рука
 *   Н1/Н2 — ноги
 * В скобках — зона прикрывается лишь ЧАСТИЧНО: чтобы её защитить, нужно
 * пригнуться/поднять щит, поэтому такие зоны включаются только по явному
 * выбору игрока (флаг `shieldRaised` на предмете), а не постоянно.
 * Косая черта «(Г)/(Н1+Н2)» — «или то, или другое» (Каплевидный щит).
 *
 * Сторона щита (какая рука «Р1») берётся из флага руки, куда он взят; если
 * неизвестна — считаем левую (щит обычно в неосновной руке).
 */

import { getModEffects } from "./weapon-mods.mjs";

// Ключи локаций брони системы.
const LOC = {
  head: "head", body: "body",
  leftArm: "leftArm", rightArm: "rightArm",
  leftLeg: "leftLeg", rightLeg: "rightLeg"
};

/** Все зоны — для «Всё тело» (Эльдарский Силовой Щит). */
const ALL_LOCS = Object.values(LOC);

/**
 * Разбирает строку зон в списки локаций.
 * @param {string} zones строка вида «Т+Р1+Р2+Н1+Н2+(Г)»
 * @param {"left"|"right"} shieldHand рука, в которой щит (для Р1/Р2)
 * @returns {{full:string[], partial:string[], variants:string[][]}}
 *   full — прикрыто всегда, partial — только при поднятом щите,
 *   variants — взаимоисключающие наборы («(Г)/(Н1+Н2)»).
 */
export function parseShieldZones(zones, shieldHand = "left") {
  const out = { full: [], partial: [], variants: [] };
  const src = String(zones || "").trim();
  if (!src) return out;

  const armSelf  = shieldHand === "right" ? LOC.rightArm : LOC.leftArm;
  const armOther = shieldHand === "right" ? LOC.leftArm  : LOC.rightArm;
  const legSelf  = shieldHand === "right" ? LOC.rightLeg : LOC.leftLeg;
  const legOther = shieldHand === "right" ? LOC.leftLeg  : LOC.rightLeg;
  if (/^вс[её]/i.test(src)) { out.full = [...ALL_LOCS]; return out; }
  // «Как у стандартного» — зоны копируются у щита-донора, здесь пусто.
  if (/как у/i.test(src)) return out;

  const tokenToLoc = (t) => {
    const s = t.trim().toUpperCase();
    if (s === "Г") return LOC.head;
    if (s === "Т") return LOC.body;
    if (s === "Р1") return armSelf;
    if (s === "Р2") return armOther;
    if (s === "Н1") return legSelf;
    if (s === "Н2") return legOther;
    return null;
  };

  // Вырезаем скобочные группы, попутно ловя «(A)/(B)» как варианты.
  const groups = [];
  const rest = src.replace(/\(([^)]*)\)(\s*\/\s*\((([^)]*))\))?/g, (_m, g1, _alt, g2) => {
    if (g2 != null) groups.push({ variant: [g1, g2] });
    else groups.push({ partial: g1 });
    return " ";
  });

  for (const t of rest.split(/[+\s/]+/)) {
    const l = tokenToLoc(t); if (l) out.full.push(l);
  }
  for (const g of groups) {
    if (g.partial != null) {
      for (const t of g.partial.split(/[+\s]+/)) { const l = tokenToLoc(t); if (l) out.partial.push(l); }
    } else {
      out.variants.push(g.variant.map(v =>
        v.split(/[+\s]+/).map(tokenToLoc).filter(Boolean)));
    }
  }
  // Дедупликация и очистка.
  out.full    = [...new Set(out.full)];
  out.partial = [...new Set(out.partial)].filter(l => !out.full.includes(l));
  return out;
}

/** Является ли предмет ручным щитом с механикой. */
export const isHandShield = (item) =>
  item?.type === "weapon" && ((Number(item.system?.shieldAP) || 0) > 0 || !!String(item.system?.shieldZones ?? "").trim());

/** Быстрое чтение shieldApMod/shieldBlastDouble из weaponMod и укреплений armorMod (вкл. Аблативную). */
function _shieldWeaponMods(actor, item) {
  let shieldApMod = 0;
  let shieldBlastDouble = false;
  const hostId = item?.id ?? item?._id;
  if (!actor?.items || !hostId) return { shieldApMod, shieldBlastDouble };
  for (const m of actor.items) {
    if (!m || m.system?.installedOn !== hostId) continue;
    if (m.type === "weaponMod") {
      const e = m.system?.effects || m.system;
      if (!e) continue;
      shieldApMod += Number(e.shieldApMod) || 0;
      if (e.shieldBlastDouble) shieldBlastDouble = true;
    } else if (m.type === "armorMod") {
      if (m.system?.activatable && !m.system?.active) continue;
      const e = m.system?.effects || {};
      const isAbl = Boolean(e.ablativeAp || /^Аблативная(?![а-яё])|^Ablative\b/i.test(String(m.name || "")));
      if (isAbl) {
        const degraded = Math.max(0, Number(
          typeof m.getFlag === "function" ? m.getFlag("warhammer-dbc", "ablativeDegraded") : m.flags?.["warhammer-dbc"]?.ablativeDegraded
        ) || 0);
        const baseAbl = Number(e.apAll) > 0 ? Number(e.apAll) : 5;
        shieldApMod += Math.max(0, baseAbl - degraded);
      } else {
        shieldApMod += Number(e.apAll) || 0;
      }
    }
  }
  return { shieldApMod, shieldBlastDouble };
}

/** Прикрывает ли данный ручной щит указанную локацию брони (с учётом руки и поднятого щита/защитной стойки). */
export function shieldCoversLocation(actor, item, armorKey) {
  if (!isHandShield(item) || !item.system?.equipped) return false;
  if (!armorKey) return true;
  const inDefStance = actor?.system?.meleeStance === "defensive";
  const hand   = item.getFlag?.("warhammer-dbc", "shieldHand") || item.flags?.["warhammer-dbc"]?.shieldHand || "left";
  const raised = Boolean(item.getFlag?.("warhammer-dbc", "shieldRaised") ?? item.flags?.["warhammer-dbc"]?.shieldRaised) || inDefStance;
  const z = parseShieldZones(item.system.shieldZones, hand);
  if (z.full.includes(armorKey)) return true;
  if (!raised) return false;
  if (z.partial.includes(armorKey)) return true;
  const pick = Number((item.getFlag?.("warhammer-dbc", "shieldVariant") ?? item.flags?.["warhammer-dbc"]?.shieldVariant) ?? 0);
  for (const v of z.variants) {
    if ((v[pick] || v[0] || []).includes(armorKey)) return true;
  }
  return false;
}

/**
 * Эффективный AP ручного щита с учётом установленных модификаций (shieldApMod, shieldBlastDouble).
 * При isBlast=true и shieldBlastDouble=true удваивает AP щита против шаблонов взрывов.
 */
export function shieldEffectiveAP(actor, item, { isBlast = false } = {}) {
  if (!item) return 0;
  const modFx = actor ? _shieldWeaponMods(actor, item) : null;
  let ap = Math.max(0, (Number(item.system?.shieldAP) || 0) + (Number(modFx?.shieldApMod) || 0));
  if (ap > 0 && isBlast && modFx?.shieldBlastDouble) ap *= 2;
  return ap;
}

/**
 * AP щитов по локациям для актора: берём ЭКИПИРОВАННЫЕ щиты (корбук стр. 40, 215).
 * Щит ДОБАВЛЯЕТ свой AP поверх брони; если щитов несколько — складываются до 2-х
 * лучших AP на каждую локацию. Зоны в скобках прикрыты при поднятом щите либо
 * в Защитной стойке. Учитывает модификации щита (shieldApMod, shieldBlastDouble при isBlast=true).
 * @returns {Object} { head:0, body:0, ... }
 */
export function shieldArmorByLocation(actor, { isBlast = false } = {}) {
  const byLoc = { head: [], body: [], leftArm: [], rightArm: [], leftLeg: [], rightLeg: [] };
  const inDefStance = actor?.system?.meleeStance === "defensive";
  for (const item of (actor?.items || [])) {
    if (!isHandShield(item) || !item.system.equipped) continue;
    const ap = shieldEffectiveAP(actor, item, { isBlast });
    if (ap <= 0) continue;
    const hand   = item.getFlag?.("warhammer-dbc", "shieldHand") || "left";
    const raised = !!item.getFlag?.("warhammer-dbc", "shieldRaised") || inDefStance;
    const z = parseShieldZones(item.system.shieldZones, hand);
    const locs = [...z.full];
    if (raised) {
      locs.push(...z.partial);
      // Из взаимоисключающих вариантов берём выбранный (по умолчанию первый).
      const pick = Number(item.getFlag?.("warhammer-dbc", "shieldVariant") ?? 0);
      for (const v of z.variants) locs.push(...(v[pick] || v[0] || []));
    }
    for (const l of new Set(locs)) if (byLoc[l]) byLoc[l].push(ap);
  }
  const acc = { head: 0, body: 0, leftArm: 0, rightArm: 0, leftLeg: 0, rightLeg: 0 };
  for (const [l, vals] of Object.entries(byLoc)) {
    vals.sort((a, b) => b - a);
    acc[l] = (vals[0] || 0) + (vals[1] || 0);
  }
  return acc;
}

/** Дополнительный AP щитов по локациям против шаблонов взрывов (Взрывное Экранирование / shieldBlastDouble). */
export function shieldBlastBonusByLocation(actor) {
  const normal = shieldArmorByLocation(actor, { isBlast: false });
  const blast  = shieldArmorByLocation(actor, { isBlast: true });
  return {
    head:     Math.max(0, blast.head     - normal.head),
    body:     Math.max(0, blast.body     - normal.body),
    leftArm:  Math.max(0, blast.leftArm  - normal.leftArm),
    rightArm: Math.max(0, blast.rightArm - normal.rightArm),
    leftLeg:  Math.max(0, blast.leftLeg  - normal.leftLeg),
    rightLeg: Math.max(0, blast.rightLeg - normal.rightLeg)
  };
}

/** Человекочитаемая сводка «что прикрывает» — для листа и подсказок. */
export function shieldCoverageLabel(item) {
  if (!isHandShield(item)) return "";
  const hand = item.getFlag?.("warhammer-dbc", "shieldHand") || "left";
  const z = parseShieldZones(item.system.shieldZones, hand);
  const RU = { head: "Голова", body: "Торс", leftArm: "Л.рука", rightArm: "П.рука",
               leftLeg: "Л.нога", rightLeg: "П.нога" };
  const f = z.full.map(l => RU[l]).join(", ");
  const p = z.partial.map(l => RU[l]).join(", ");
  const v = z.variants.map(pair => pair.map(set => set.map(l => RU[l]).join("+")).join(" / ")).join("; ");
  return [f, p ? `частично: ${p}` : "", v ? `на выбор: ${v}` : ""].filter(Boolean).join(" · ");
}

/** Список надетого оружия актора. */
export function equippedWeapons(actor) {
  if (!actor?.items) return [];
  return [...actor.items].filter(i => i?.type === "weapon" && i.system?.equipped);
}

/**
 * Активные слоты двух рук (правая основная / левая неосновная).
 * Хранятся во флагах hudMainHand / hudOffHand; вынесено в боевой слой, чтобы
 * разорвать цикл зависимостей apps/hud.mjs <-> combat/defense.mjs.
 */
export function handWeaponIds(actor) {
  const eq = equippedWeapons(actor);
  const has = id => id && eq.some(w => w.id === id);
  const savedMain = actor?.getFlag("warhammer-dbc", "hudMainHand");
  const savedOff  = actor?.getFlag("warhammer-dbc", "hudOffHand");

  let mainId = has(savedMain) ? savedMain
             : (savedMain === undefined ? (eq[0]?.id ?? null) : null);

  let offId;
  if (savedOff !== undefined) offId = has(savedOff) ? savedOff : null;
  else offId = eq.find(w => w.id !== mainId)?.id ?? null;
  if (offId && offId === mainId) offId = null;

  return { mainId, offId };
}
