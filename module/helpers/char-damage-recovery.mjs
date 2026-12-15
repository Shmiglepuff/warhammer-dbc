// module/helpers/char-damage-recovery.mjs
// Учёт естественного восстановления Урона в Характеристики при Отдыхе (1 ч) и Сне (8 ч):
//  • Обычный урон в характеристики (корбук Doom BC): 1 пункт за 1 час отдыха (8 пунктов за 8-часовой сон).
//  • Особый замедленный урон (напр. «Импровизированная Руна»: 1 за 8 часов; «Полый Сосуд»: 1 за 24 часа)
//    хранится в flags.warhammer-dbc.slowCharDamage и восстанавливается строго по своему интервалу часов.

import { CHARACTERISTICS } from "../constants/characteristics.mjs";

export const SLOW_CHAR_DAMAGE_FLAG = "slowCharDamage";
export const CHAR_DAMAGE_KEYS = Object.freeze(["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel", "inf"]);

const VALID_STATS = new Set(CHAR_DAMAGE_KEYS);

/** Нормализует список записей замедленного восстановления урона в характеристики. */
export function normalizeSlowCharDamagePools(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const stat = String(item.stat || "").toLowerCase();
    if (!VALID_STATS.has(stat)) continue;
    const amount = Math.max(0, Math.round(Number(item.amount) || 0));
    const intervalHours = Math.max(1, Math.round(Number(item.intervalHours) || 8));
    const progressHours = Math.max(0, Math.round(Number(item.progressHours) || 0));
    const source = String(item.source || "Особый урон").trim() || "Особый урон";
    if (amount <= 0) continue;
    out.push({ stat, amount, intervalHours, progressHours, source });
  }
  return out;
}

/** Добавить замедленный пул урона в характеристику (объединяет записи того же stat + intervalHours + source). */
export function addSlowCharDamage(rawPools, stat, amount, { intervalHours = 8, source = "Импровизированная Руна" } = {}) {
  const k = String(stat || "").toLowerCase();
  const amt = Math.max(0, Math.round(Number(amount) || 0));
  const iv = Math.max(1, Math.round(Number(intervalHours) || 8));
  const src = String(source || "Особый урон").trim() || "Особый урон";
  const pools = normalizeSlowCharDamagePools(rawPools).map(p => ({ ...p }));
  if (!VALID_STATS.has(k) || amt <= 0) return pools;
  const hit = pools.find(p => p.stat === k && p.intervalHours === iv && p.source === src);
  if (hit) hit.amount += amt;
  else pools.push({ stat: k, amount: amt, intervalHours: iv, progressHours: 0, source: src });
  return pools;
}

/** Проверить, есть ли на персонаже хоть какой-то накопленный урон в характеристики. */
export function hasAnyCharDamage(charDamage) {
  if (!charDamage || typeof charDamage !== "object") return false;
  return CHAR_DAMAGE_KEYS.some(k => (Number(charDamage[k]) || 0) > 0);
}

/**
 * Рассчитать восстановление Урона в Характеристики за `hours` часов отдыха/сна.
 *  - Обычный урон (не входящий в замедленные пулы): 1 за 1 час по каждой повреждённой характеристике.
 *  - Замедленный урон (Импровизированная Руна — 1 за 8 ч, Полый Сосуд — 1 за 24 ч): копит часы отдыха
 *    и списывает `floor((progressHours + hours) / intervalHours)` пунктов.
 */
export function computeRestCharDamageRecovery(charDamage = {}, rawSlowPools = [], hours = 1) {
  const h = Math.max(0, Math.round(Number(hours) || 0));
  const poolsIn = normalizeSlowCharDamagePools(rawSlowPools);
  const updates = {};
  const healedByStat = [];
  const slowNotes = [];
  const nextPools = [];

  // Группируем замедленные пулы по характеристике и подрезаем к фактическому charDamage[stat]
  // (на случай если игрок или ГМ ранее вручную обнулил урон на листе).
  const byStat = new Map();
  for (const k of CHAR_DAMAGE_KEYS) byStat.set(k, []);
  for (const p of poolsIn) byStat.get(p.stat).push({ ...p });

  let totalHealed = 0;

  for (const k of CHAR_DAMAGE_KEYS) {
    const cur = Math.max(0, Math.round(Number(charDamage?.[k]) || 0));
    if (cur <= 0) continue;

    // Подрезаем замедленные пулы так, чтобы их сумма не превышала текущий charDamage[k]
    let capLeft = cur;
    const clampedPools = [];
    for (const p of byStat.get(k)) {
      if (capLeft <= 0) break;
      const take = Math.min(p.amount, capLeft);
      if (take > 0) {
        clampedPools.push({ ...p, amount: take });
        capLeft -= take;
      }
    }

    const slowTotal = cur - capLeft;
    const normalAmt = Math.max(0, cur - slowTotal);
    const normalHealed = Math.min(normalAmt, h);

    let slowHealed = 0;
    const abbr = CHARACTERISTICS?.[k]?.abbr || k.toUpperCase();

    for (const p of clampedPools) {
      const acc = p.progressHours + h;
      const healed = Math.min(p.amount, Math.floor(acc / p.intervalHours));
      const rem = p.amount - healed;
      const nextProg = rem > 0 ? (acc - healed * p.intervalHours) : 0;
      slowHealed += healed;
      if (rem > 0) {
        nextPools.push({
          stat: k,
          amount: rem,
          intervalHours: p.intervalHours,
          progressHours: nextProg,
          source: p.source
        });
      }
      if (healed > 0) {
        slowNotes.push(`${abbr} −${healed} (${p.source}, 1/${p.intervalHours} ч${rem > 0 ? `; ост. ${rem}` : ""})`);
      } else if (rem > 0 && h > 0) {
        slowNotes.push(`${abbr}: ${p.source} (${nextProg}/${p.intervalHours} ч до −1; ост. ${rem})`);
      }
    }

    const statHealed = normalHealed + slowHealed;
    if (statHealed > 0) {
      const after = Math.max(0, cur - statHealed);
      updates[`system.charDamage.${k}`] = after;
      healedByStat.push({
        stat: k,
        abbr,
        before: cur,
        after,
        healed: statHealed,
        normalHealed,
        slowHealed
      });
      totalHealed += statHealed;
    }
  }

  return {
    hours: h,
    updates,
    nextPools,
    healedByStat,
    slowNotes,
    totalHealed
  };
}
