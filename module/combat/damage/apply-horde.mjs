import { gauss } from "../../necrons/hit.mjs";
// module/combat/damage/apply-horde.mjs
// Применение урона и залпов по Орде (урон в Магнитуду, стр. 54).

import { unnaturalRating } from "../../helpers/test.mjs";
import { chatMode, applyChatMode } from "../../helpers/utils.mjs";
import { safeUuidSync } from "../../helpers/actor-resolve.mjs";
import { esc } from "../../helpers/html.mjs";
import { resolveActorPowerArmour } from "../../constants/power-armour-history.mjs";
import { finishArenaHit, arenaNote } from "../../elite/wych-arena.mjs";

export function resolveDamageAttacker(damageData) {
  if (damageData?.attackerActor) return damageData.attackerActor;
  if (damageData?.attackerTokenUuid) {
    const actor=safeUuidSync(damageData.attackerTokenUuid)?.actor;
    if(actor) return actor;
  }
  if (damageData?.attackerUuid?.startsWith?.("Actor.")) return safeUuidSync(damageData.attackerUuid) || null;
  return null;
}

function _isFlameHordeHit(d) {
  const sub = String(d?.subtype || "").trim().toLowerCase();
  if (sub === "fl") return true;
  if (d?.melta) return true;
  if (Array.isArray(d?.weaponProps)
    ? d.weaponProps.some(p => (typeof p === "string" ? p : p?.key) === "flame")
    : Boolean(d?.weaponProps?.flame)) return true;
  return /(?:^|[^а-яёa-z])(?:flamer?|огнем[ёе]т)/i.test(String(d?.weaponName || ""));
}

/** Единый расчёт одного попадания по Орде (для одиночного удара и залпа). */
export function hordeHit(actor, d = {}) {
  const sys   = actor.system || {};
  let tb      = sys.characteristics?.t?.bonus ?? 0;
  const felling = Math.max(0, Number(d.felling) || 0);
  if (felling > 0) {
    tb = Math.max(0, tb - Math.min(felling, Math.max(0, unnaturalRating(actor, "t"))));
  }
  const absorb = Number(sys.absorption) || 0; // «Броня + T.b» с листа Орды
  let ap      = Math.max(0, absorb - (sys.characteristics?.t?.bonus ?? 0));
  if (d.primitive && ap > 0) ap += Math.min(ap, 6);
  const effPen = Math.max(0, Number(d.penetration) || 0) + gauss(d).pen;
  let soak;
  if (d.unsoakable) {
    soak = 0;
  } else if (d.warpSoak) {
    soak = sys.characteristics?.wp?.bonus ?? 0;
  } else if (d.ignoreArmor) {
    soak = tb;
  } else {
    const effAP = Math.max(0, (d.lance && ap > 20 ? 20 : ap) - effPen);
    soak = effAP + tb;
  }
  const raw = Math.max(0, Number(d.rawDamage) || 0) * (d.helpless ? 2 : 1);
  const gaussPierce = gauss(d).min > 0 && raw > 0;
  const pierced = d.unsoakable ? (raw > 0 || !!d.extreme) : (raw > soak || !!d.extreme || gaussPierce);
  const bigVsSmall = Number.isFinite(Number(d.meleeSize)) && Number(d.meleeSize) >= 1 && (Number(sys.sizeMod) || 0) <= 0;
  const hits  = 1 + Math.max(0, Number(d.hordeHits) || 0) + (bigVsSmall ? 1 : 0);
  return { raw, soak, pierced, hits, bigVsSmall, magLoss: pierced ? hits + 3*(Number(d.enmiticRating)||0) + Math.max(0, Number(d.devastating) || 0) : 0 };
}

async function _finalizeHordeDefeat(actor, start, next, broken) {
  if (!(start > 0 && (next <= 0 || broken))) return;
  try {
    const { maybeMarkDefeated } = await import("../auto-combat.mjs");
    await maybeMarkDefeated(actor, { diedFromCrit: next <= 0 });
  } catch (e) { console.warn("warhammer-dbc | horde maybeMarkDefeated:", e); }
}

async function arenaHordeHit(actor, d) {
  const boost = d.arenaHit && await finishArenaHit(actor, d);
  const damage = boost ? { ...d, rawDamage:d.rawDamage + boost.spent, extreme:d.extreme || boost.extreme } : d;
  return { d, r:hordeHit(actor, damage), boost };
}

/** Залп по Орде (несколько попаданий одной атаки) — одна запись и одна карточка. */
export async function applyVolleyToHorde(actor, list) {
  const sys = actor.system || {};
  const d0 = list[0] || {};
  const rows = [];
  for (const d of list) rows.push(await arenaHordeHit(actor, d));
  const baseMagLoss = rows.reduce((n, x) => n + x.r.magLoss, 0);
  const atk = resolveDamageAttacker(d0);
  const paHordeBonus = Number(d0.hordeMagBonus) || (atk ? (resolveActorPowerArmour(atk).hordeMagBonus || 0) : 0);
  const magLoss = baseMagLoss > 0 ? baseMagLoss + paHordeBonus : 0;
  const cur = Number(sys.magnitude?.value) || 0, next = Math.max(0, cur - magLoss);
  if (magLoss) await actor.update({ "system.magnitude.value": next });
  const start = Number(sys.magnitude?.start) || 0;
  const broken = start > 0 && next <= Math.floor(start * 0.25) && !sys.immuneFear;
  const isFlame = list.some(_isFlameHordeHit);
  await ChatMessage.create(applyChatMode({
    speaker: { alias: "Система" },
    content: `<div class="wh-roll-result">
      <div class="roll-header">Залп → Орда ${esc(actor.name)}</div>
      ${rows.map(({boost}) => boost ? `<div class="roll-damage-meta">${esc(arenaNote(boost))}</div>` : "").join("")}
      <div class="roll-damage-meta">Источник: <b>${esc(d0.attackerName || "?")}</b>${d0.weaponName ? ` (${esc(d0.weaponName)})` : ""} · попаданий: <b>${list.length}</b> · Поглощение: <b>${rows[0]?.r.soak ?? 0}</b></div>
      ${rows.map((x, i) => `<div class="roll-hit-line"><span class="roll-hit-idx">#${i + 1}</span><span class="roll-hit-dmg${x.r.pierced ? " roll-hit-dmg-bad" : ""}">${x.r.raw}</span><span class="roll-hit-loc">${x.r.pierced ? `−${x.r.magLoss} Магн.` : "поглощено"}</span></div>`).join("")}
      <div class="roll-outcome">${magLoss ? `<span class="roll-failure">−${magLoss} Магнитуды${paHordeBonus ? ` (вкл. +${paHordeBonus} Наслаждение смертью)` : ""}</span>` : `<span class="roll-success">Залп поглощён</span>`}</div>
      <div class="roll-damage-meta">Магнитуда: <b>${cur}</b> → <b>${next}</b>${start ? ` из ${start}` : ""}</div>
      ${next <= 0 && start ? `<div class="roll-threshold" style="font-weight:bold;">Орда уничтожена.</div>` : broken ? `<div class="roll-threshold" style="color:#ff7a7a;font-weight:bold;">Орда Сломлена (≤25% Магнитуды) и рассыпается.</div>` : ""}
      ${(!sys.immuneFear && start && magLoss >= Math.ceil(start * 0.25)) ? `<div class="roll-threshold">Массивный урон (25%+ за раунд): тест W+Магнитуда, иначе Провалы×3 псих. урона в Магнитуду.</div>` : ""}
      ${(!sys.immuneFear && magLoss > 0 && isFlame) ? `<div class="roll-threshold">Огонь против Орды (стр. 54): тест A+0 или дополнительно −${magLoss} псих. Магнитуды.</div>` : ""}
    </div>`
  }, chatMode()));
  if (magLoss) await _finalizeHordeDefeat(actor, start, next, broken);
}

/** Одиночное попадание по Орде. */
export async function applyDamageToHorde(actor, d = {}) {
  const sys   = actor.system || {};
  const { r, boost } = await arenaHordeHit(actor, d);
  const atk   = resolveDamageAttacker(d);
  const paHordeBonus = Number(d.hordeMagBonus) || (atk ? (resolveActorPowerArmour(atk).hordeMagBonus || 0) : 0);
  const magLoss = r.pierced ? r.magLoss + paHordeBonus : 0;
  const cur   = Number(sys.magnitude?.value) || 0;
  const next  = Math.max(0, cur - magLoss);
  if (magLoss) await actor.update({ "system.magnitude.value": next });
  const start = Number(sys.magnitude?.start) || 0;
  const broken = start > 0 && next <= Math.floor(start * 0.25) && !sys.immuneFear;
  const isFlame = _isFlameHordeHit(d);
  const rollMode = chatMode();
  await ChatMessage.create(applyChatMode({
    speaker: { alias: "Система" },
    content: `
      <div class="wh-roll-result">
        <div class="roll-header">Урон → Орда ${esc(actor.name)}</div>
        ${boost ? `<div class="roll-damage-meta">${esc(arenaNote(boost))}</div>` : ""}
        <div class="roll-damage-meta">Источник: <b>${esc(d.attackerName || "?")}</b>${d.weaponName ? ` (${esc(d.weaponName)})` : ""} · Урон: <b>${r.raw}</b> · Поглощение: <b>${r.soak}</b></div>
        <div class="roll-outcome">${r.pierced
          ? `<span class="roll-failure">Пробито: −${magLoss} Магнитуды (${r.hits} попад.${r.bigVsSmall ? `, вкл. +1 за Размер` : ""}${d.devastating ? ` + Опустошительное ${d.devastating}` : ""}${paHordeBonus ? ` + ${paHordeBonus} Наслаждение смертью` : ""})</span>`
          : `<span class="roll-success">Урон поглощён</span>`}</div>
        <div class="roll-damage-meta">Магнитуда: <b>${cur}</b> → <b>${next}</b>${start ? ` из ${start}` : ""}</div>
        ${next <= 0 && start ? `<div class="roll-threshold" style="font-weight:bold;">Орда уничтожена.</div>` : broken ? `<div class="roll-threshold" style="color:#ff7a6b;font-weight:bold;">Орда Сломлена (≤25% Магнитуды) и рассыпается.</div>` : ""}
        ${(!sys.immuneFear && start && magLoss >= Math.ceil(start * 0.25)) ? `<div class="roll-threshold">Массивный урон (25%+ за раунд): тест W+Магнитуда, иначе Провалы×3 псих. урона в Магнитуду.</div>` : ""}
        ${(!sys.immuneFear && r.pierced && isFlame) ? `<div class="roll-threshold">Огонь против Орды (стр. 54): тест A+0 или дополнительно −${magLoss} псих. Магнитуды.</div>` : ""}
      </div>`
  }, rollMode));
  if (magLoss) await _finalizeHordeDefeat(actor, start, next, broken);
}
