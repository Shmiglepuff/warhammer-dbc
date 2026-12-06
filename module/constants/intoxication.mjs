// module/constants/intoxication.mjs
// ════════════════════════════════════════════════════════════════════════
//  ИНТОКСИКАЦИЯ (химия Друкхари).
//
//  Химикаты друкхари берут за основу базовую химию, но их Токсичность равна 1,
//  Зависимости нет — остаётся только пост-эффект и вред от накопленной
//  Интоксикации. Алхимические стимуляторы имеют базовую Токсичность 2.
//
//  Ключевая величина — Уровень Метаболизма = ½ T.b (окр. ▲). Пока Интоксикация
//  не превышает его, штрафов нет; всё сверх — «лишняя» Интоксикация, и она
//  бьёт по таблице СУММАРНО (эффекты складываются сверху вниз).
//
//  Экспортирует: INTOX_TABLE, metabolismLevel(), excessIntox(),
//  intoxEffects(), DETOX, drukhariBurnPain().
// ════════════════════════════════════════════════════════════════════════

/**
 * Таблица Интоксикации. Эффекты СУММИРУЮТСЯ: на «лишней» 7 действуют
 * и строка 7–8, и все предыдущие.
 */
export const INTOX_TABLE = [
  { min: 1,  max: 2,  label: "Лёгкое расстройство",
    effect: "1 уровень неснимаемой Усталости.",
    fx: { fatigue: 1 } },
  { min: 3,  max: 4,  label: "Ощутимое отравление",
    effect: "Состояние Отравление.",
    fx: { poisoned: true } },
  { min: 5,  max: 6,  label: "Сбой организма",
    effect: "Детокс не работает. Пост-эффекты удвоены.",
    fx: { detoxBlocked: true, afterEffectMult: 2 } },
  { min: 7,  max: 8,  label: "Отказ плоти",
    effect: "−20 ко всем Характеристикам.",
    fx: { charMod: -20 } },
  { min: 9,  max: 10, label: "Вечный Сон",
    effect: "Состояние Комы. Смерть через 2×T.b часов. Требуется лечение в апотекарионе.",
    fx: { coma: true } }
];

/** Уровень Метаболизма — ½ T.b, округление вверх. */
export function metabolismLevel(tBonus) {
  return Math.ceil((Number(tBonus) || 0) / 2);
}

/** «Лишняя» Интоксикация — всё, что сверх Уровня Метаболизма. */
export function excessIntox(intox, tBonus) {
  return Math.max(0, (Number(intox) || 0) - metabolismLevel(tBonus));
}

/**
 * Действующие эффекты по «лишней» Интоксикации. Возвращает сработавшие строки
 * и суммарные машинные эффекты — таблица накопительная, а не «или-или».
 */
export function intoxEffects(intox, tBonus) {
  const excess = excessIntox(intox, tBonus);
  const rows = INTOX_TABLE.filter(r => excess >= r.min);
  const fx = { fatigue: 0, poisoned: false, detoxBlocked: false,
               afterEffectMult: 1, charMod: 0, coma: false };
  for (const r of rows) {
    if (r.fx.fatigue)         fx.fatigue += r.fx.fatigue;
    if (r.fx.poisoned)        fx.poisoned = true;
    if (r.fx.detoxBlocked)    fx.detoxBlocked = true;
    if (r.fx.afterEffectMult) fx.afterEffectMult = Math.max(fx.afterEffectMult, r.fx.afterEffectMult);
    if (r.fx.charMod)         fx.charMod += r.fx.charMod;
    if (r.fx.coma)            fx.coma = true;
  }
  return {
    intox: Number(intox) || 0,
    metabolism: metabolismLevel(tBonus),
    excess, rows, fx,
    tier: rows.length ? rows[rows.length - 1].label : "В пределах метаболизма"
  };
}

// ─────────────────────────────── ДЕТОКС ─────────────────────────────────────
export const DETOX = {
  time: "1 минута — потому против более быстродействующих препаратов бесполезен.",
  common: "Выводит токсины и Оглушает смертного (не сслитов, космодесантников и подобных). "
        + "Снижает Токсичность на 1 за каждый выведенный препарат. Ослабляет пост-эффекты вдвое. "
        + "Остаток Токсичности проходит сам.",
  drukhari: "Друкхарийский детокс работает только на друкхари и при использовании НЕ оглушает.",
  decay: "Токсичность падает на 1 каждые сутки.",
  note: "Химия моментального действия Токсичности не даёт — её вред в моментальном "
      + "пост-эффекте или уроне. Токсичность каждого следующего препарата растёт на 1, "
      + "пока не пройдут все пост-эффекты; моментальный пост-эффект считается длящимся час."
};

/**
 * Друкхари может сжечь 10 Очков Боли, чтобы вывести 1 Токсичности без вреда —
 * но только когда препарат уже отработал и настало время пост-эффекта.
 * Это и позволяет им в многочасовой резне непрерывно закидываться новым.
 */
export const PAIN_PER_TOXICITY = 10;

export function drukhariBurnPain(toxicityToRemove) {
  const n = Math.max(0, Number(toxicityToRemove) || 0);
  return { pain: n * PAIN_PER_TOXICITY, removed: n,
           note: "Только если препарат прекратил воздействие и настало время пост-эффекта." };
}

/** Когда Токсичность падает до 0, пост-эффекты у друкхари проходят через час. */
export const ZERO_TOXICITY_NOTE =
  "При Токсичности 0 пост-эффекты на друкхари проходят через 1 час, если бы не прошли раньше.";
