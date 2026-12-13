// module/helpers/test.mjs
// ─────────────────────────────────────────────────────────────────────────────
//  Общая оценка теста d100 (DoomBC, стр. 25).
//   • Успех — бросок ≤ Предела; каждые полные 10 сверх/ниже дают +1 Успех/Провал.
//   • 1–5 — Критический Успех, 96–100 — Критический Провал, независимо от Предела.
//   • Предел 0 и ниже — автоматический провал (перекрывает 1–5).
//   • Unnatural (X): + ½X (окр.▼) Успеха к каждому УСПЕШНОМУ тесту этой
//     Характеристики (стр. 25, 109).
// ─────────────────────────────────────────────────────────────────────────────

/**
 * @param {number} rv         результат d100
 * @param {number} threshold  Предел теста
 * @param {object} [o]
 * @param {number} [o.unnatural=0]  рейтинг Unnatural по характеристике теста
 * @param {number} [o.critFailAt=96] нижняя граница Критического Провала
 *                                   (Отравление снижает её на 10, стр. 43)
 * @returns {{success:boolean, deg:number, critSuccess:boolean, critFail:boolean,
 *            autoFail:boolean, unnaturalDeg:number, critFailAt:number}}
 */
export function evalTest(rv, threshold, { unnatural = 0, critFailAt = 96 } = {}) {
  const rollVal = Number(rv);
  const thrVal  = Number(threshold);
  const cfRaw   = Number(critFailAt);
  const cfAt    = Number.isFinite(cfRaw) ? cfRaw : 96;
  if (!Number.isFinite(rollVal) || !Number.isFinite(thrVal)) {
    return { success: false, deg: 1, critSuccess: false, critFail: false, autoFail: true, unnaturalDeg: 0, critFailAt: cfAt };
  }
  const autoFail    = thrVal <= 0;
  const critSuccess = !autoFail && rollVal <= 5;
  const critFail    = rollVal >= cfAt;
  let success = !autoFail && !critFail && (rollVal <= thrVal || critSuccess);
  let deg;
  if (success) {
    deg = Math.max(1, Math.floor((thrVal - rollVal) / 10) + 1);
  } else {
    deg = Math.max(1, Math.floor((rollVal - thrVal) / 10) + 1);
  }
  const unRaw = Number(unnatural);
  const unnaturalDeg = success && Number.isFinite(unRaw) ? Math.max(0, Math.floor(unRaw / 2)) : 0;
  deg += unnaturalDeg;
  return { success, deg, critSuccess, critFail, autoFail, unnaturalDeg, critFailAt: cfAt };
}

/** Степени со знаком по правилам теста (стр. 25): +N — успех, −N — провал. */
export function signedDeg(rv, threshold, opts) {
  const t = evalTest(rv, threshold, opts);
  return t.success ? t.deg : -t.deg;
}

/**
 * Параметры теста актора по характеристике: Unnatural (+½X Успехов, стр. 25) и
 * Предел Критического Провала — Отравленный снижает его на 10 во всех тестах,
 * кроме T, Inf и Cor (стр. 44; Пределы Клина/Перегрева это не трогает).
 */
export function testOpts(actor, charKey) {
  const k = String(charKey || "").toLowerCase();
  const poisoned = !!actor?.system?.conditions?.poisoned && !["t", "inf", "cor"].includes(k);
  return { unnatural: unnaturalRating(actor, charKey), critFailAt: poisoned ? 86 : 96 };
}

/**
 * Рейтинг Unnatural по характеристике актора: Черты/импланты/Дары (traitCharBonus),
 * бонус силовой брони (armorUnS для Силы), Пути Аэльдари (pathCharBonus) и ручное
 * поле supernatural на характеристике.
 * Daemonic (+T.b) в этот пул не входит — он хранится отдельно (daemonicTb).
 */
export function unnaturalRating(actor, charKey) {
  const s = actor?.system;
  if (!s || !charKey) return 0;
  const k = String(charKey).toLowerCase();
  if (k === "ag" && s.armorStripUnnaturalAg) return 0;
  const rawTrait = Number(s.traitCharBonus?.[k]) || 0;
  const armorUnS = k === "s" ? (Number(s.armorUnS) || 0) : 0;
  const baseTrait = (k === "s" && armorUnS > 0) ? Math.max(rawTrait, armorUnS) : rawTrait;
  const traitWithoutDaemon = Math.max(0, baseTrait - (k === "t" ? (Number(s.daemonicTb) || 0) : 0));
  return Math.max(0, traitWithoutDaemon
       + (Number(s.pathCharBonus?.[k]) || 0)
       + (Number(s.aeUnnaturalBonus?.[k]) || 0)
       + (Number(s.characteristics?.[k]?.supernatural) || 0));
}

/**
 * Бросок теста с Преимуществом/Помехой (стр. 26): два d100, берётся лучший
 * (Преимущество) или худший (Помеха) исход; ассистенты (стр. 25) дают +10 к
 * Пределу каждый (уже в threshold) и +1 Успех к успешному тесту.
 * @param {number} threshold
 * @param {{unnatural?:number, mode?:"normal"|"adv"|"dis", assistants?:number}} o
 */
export async function rollTest(threshold, { unnatural = 0, critFailAt = 96, mode = "normal", assistants = 0 } = {}) {
  const r1 = await new Roll("1d100").evaluate();
  const t1 = evalTest(r1.total, threshold, { unnatural, critFailAt });
  let pick = { roll: r1, ...t1 };
  const rolls = [r1];
  if (mode === "adv" || mode === "dis") {
    const r2 = await new Roll("1d100").evaluate();
    rolls.push(r2);
    const t2 = evalTest(r2.total, threshold, { unnatural, critFailAt });
    const score = (t, rv) => (t.critSuccess ? 10000 : t.critFail ? -10000 : 0)
      + (t.success ? 1000 + t.deg : -t.deg) - (rv / 1000);
    const better = score(t2, r2.total) > score(t1, r1.total);
    if ((mode === "adv") === better) pick = { roll: r2, ...t2 };
    pick.other = (pick.roll === r1) ? r2.total : r1.total;
  }
  pick.assistDeg = 0;
  const assistN = Math.max(0, Math.floor(Number(assistants) || 0));
  if (pick.success && assistN > 0) { pick.assistDeg = assistN; pick.deg += assistN; }
  pick.rolls = rolls;
  pick.mode = mode;
  return pick;
}

/** Короткая HTML-пометка о крит. исходе / Unnatural для карточки броска. */
export function testNotes(r) {
  const out = [];
  if (r.autoFail)    out.push(`<span class="roll-failure">Предел ≤ 0 — автоматический провал</span>`);
  if (r.critSuccess) out.push(`<span class="roll-success roll-crit-success">Критический Успех (1–5)</span>`);
  if (r.critFail)    out.push(`<span class="roll-failure roll-crit-fail">Критический Провал (${r.critFailAt ?? 96}+)</span>`);
  if (r.unnaturalDeg) out.push(`<span class="roll-success">Unnatural: +${r.unnaturalDeg} Успех.</span>`);
  if (r.assistDeg)    out.push(`<span class="roll-success">Ассистенты: +${r.assistDeg} Успех.</span>`);
  if (r.mode === "adv") out.push(`Преимущество (второй бросок: ${r.other})`);
  if (r.mode === "dis") out.push(`Помеха (второй бросок: ${r.other})`);
  return out.length ? `<div class="roll-threshold" style="font-size:0.85em;">${out.join(" · ")}</div>` : "";
}
