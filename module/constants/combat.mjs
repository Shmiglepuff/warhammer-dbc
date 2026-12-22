import { potenceActive } from "../elite/chaos-rules.mjs";
export const HIT_LOCATIONS = [
  { min: 1,  max: 10,  label: "Голова"  },
  { min: 11, max: 20,  label: "П. Рука" },
  { min: 21, max: 30,  label: "Л. Рука" },
  { min: 31, max: 70,  label: "Торс"    },
  { min: 71, max: 85,  label: "П. Нога" },
  { min: 86, max: 100, label: "Л. Нога" }
];

// Стойки (стр. 38).
//   wsBonus/dodgeBonus/parryBonus — модификаторы САМОГО персонажа;
//   targetEvadeMod — модификатор Избеганий ЦЕЛИ от его рукопашных атак;
//   meleeAttackedMod — модификатор рукопашных атак ПО персонажу в этой стойке;
//   noAttack — в этой стойке нельзя атаковать (кроме оружия при щите).
export const MELEE_STANCES = {
  standard:    { label: "Стандартная",  wsBonus: 0,  dodgeBonus: 0,  parryBonus: 0,   targetEvadeMod: 0,   meleeAttackedMod: 0 },
  aggressive:  { label: "Агрессивная",  wsBonus: 10, dodgeBonus: 0,  parryBonus: 0,   targetEvadeMod: -10, meleeAttackedMod: 0,
                 note: "Теряет 1 Реакцию в конце Хода; если терять нечего — рукопашные атаки по нему +20." },
  defensive:   { label: "Защитная",     wsBonus: 0,  dodgeBonus: 0,  parryBonus: 0,   targetEvadeMod: 0,   meleeAttackedMod: -20, noAttack: true,
                 note: "Нельзя атаковать (со щитом — атака полным действием, без Натиска); +1 Реакция только на Избегание рукопашных атак." },
  covering:    { label: "Прикрывающая", wsBonus: 0,  dodgeBonus: 0,  parryBonus: 0,   targetEvadeMod: 0,   meleeAttackedMod: 20,
                 note: "Атаки по союзникам в контакте −20; по атакующему союзника — свободная атака." },
  springing:   { label: "Пружинящая",   wsBonus: 0,  dodgeBonus: 10, parryBonus: -10, targetEvadeMod: 0,   meleeAttackedMod: 0,
                 note: "SPD −2 для движения, +2 для Отскока; −10 к тестам S. Только оружие с Балансом ≥ 0." },
  rapidstrike: { label: "Частокол",     wsBonus: 0,  dodgeBonus: 0,  parryBonus: 0,   targetEvadeMod: 0,   meleeAttackedMod: 0,
                 note: "Нельзя Натиск и Бег; свободная атака по атакующему более коротким оружием." }
};

// null = нельзя парировать
export const BALANCE_PARRY_MOD = {
  "-2": null,
  "-1": -10,
  "0":   0,
  "1":  10,
  "2":  15
};

export const MELEE_TECHNIQUES = {
  standard: {
    label: "Обычная Атака", wsBonus: 0,
    action: "Полудействие", modLabel: "WS +0",
    note: "Стандартная рукопашная атака.",
    targetDodgeMod: 0, targetParryMod: 0, chatNote: ""
  },
  sweep: {
    label: "Широкий Взмах", wsBonus: 0, noCalledShot: true,
    action: "Полудействие", modLabel: "WS +0",
    note: "Нельзя использовать как Избирательную атаку. Уклонение от этой атаки −10. Парирование этой атаки +10.",
    targetDodgeMod: -10, targetParryMod: 10,
    chatNote: "🛡️ Цель: Парирование +10 | Уклонение −10 (без Избирательной)"
  },
  thrust: {
    label: "Выпад", wsBonus: 0,
    action: "Полудействие", modLabel: "WS +0",
    note: "Парирование этой атаки −10. Уклонение от неё +10.",
    targetDodgeMod: 10, targetParryMod: -10,
    chatNote: "🛡️ Цель: Парирование −10 | Уклонение +10"
  },
  saw: {
    label: "Пила", wsBonus: -10, sbHalf: true, ignoreDome: true,
    allowedBases: ["melee", "charge"], propReq: ["tearing", "powerField"],
    action: "Станд./Натиск", modLabel: "WS −10",
    note: "База: Стандартная или Натиск. Только оружие с Tearing или Power Field. WS −10, S.b в уроне ×½ (▲; талант Grind снимает половину S.b), Rng 0. Игнорирует силовые щиты-купола.",
    targetDodgeMod: 0, targetParryMod: 0,
    chatNote: "⚡ ½S.b; игнорирует щиты-купола"
  },
  stun: {
    label: "Оглушить", wsBonus: -20, forceHead: true, ignorePrimitive: true, stunOnly: true,
    allowedBases: ["melee", "charge", "allout"],
    action: "Станд./Нат./Полн.", modLabel: "WS −20",
    note: "База: Стандартная, Натиск или Полная Атака. Избирательная атака в голову (−20; с талантом Takedown — без штрафа и в любую зону). При попадании игнорирует Primitive и вместо ран наносит Оглушение на ½ непробитого урона (▲) раундов.",
    targetDodgeMod: 0, targetParryMod: 0,
    chatNote: "😵 Вместо ран: Оглушение на ½ чистого урона (▲) раундов (игнорирует Primitive)"
  },
  knockdown: {
    label: "Повалить", wsBonus: 0,
    action: "Натиск/Полная", modLabel: "Ath vs Ath",
    note: "Состязание: Athletics S+0 vs Athletics S+0.",
    targetDodgeMod: 0, targetParryMod: 0,
    chatNote: "⚡ Состязательный бросок Athletics"
  },
  grapple: {
    label: "Захват", wsBonus: 0,
    action: "Полудействие", modLabel: "WS +0",
    note: "Парируется со штрафом −30 (или +3 Успеха от предыдущего Парирования); от неё можно Уклоняться как обычно. При попадании — Athletics(S) vs Athletics(S).",
    targetDodgeMod: 0, targetParryMod: -30,
    chatNote: "🤼 Парирование −30 | при попадании Athletics vs Athletics"
  },
  charge: {
    label: "Натиск", wsBonus: 20, isBase: true,
    action: "Полное действие", modLabel: "WS +20",
    note: "Движение ≥4м + атака. WS +20.",
    targetDodgeMod: 0, targetParryMod: 0, chatNote: ""
  },
  fullatk: {
    label: "Полная Атака", wsBonus: 30, isBase: true,
    action: "Полудействие", modLabel: "WS +30",
    note: "WS +30. Теряет Физические Избегания до следующего хода.",
    targetDodgeMod: 0, targetParryMod: 0,
    chatNote: "⚠️ Атакующий теряет Избегания до следующего хода"
  },
  careful: {
    label: "Осторожная Атака", wsBonus: -10, isBase: true,
    action: "Полудействие", modLabel: "WS −10",
    note: "WS −10. Физические Избегания атакующего +10 до следующего хода.",
    targetDodgeMod: 0, targetParryMod: 0,
    chatNote: "🛡️ Атакующий: Избегания +10 до следующего хода"
  },
  feint: {
    label: "Финт", wsBonus: 0,
    action: "Полудействие", modLabel: "WS vs WS",
    note: "WS vs WS. При победе цель не может уклоняться.",
    targetDodgeMod: 0, targetParryMod: 0,
    chatNote: "⚡ Состязательный бросок WS"
  },
  press: {
    label: "Давление", wsBonus: 0,
    action: "Полудействие", modLabel: "WS vs WS",
    note: "WS vs WS. При победе цель перемещается на кол-во Успехов в метрах.",
    targetDodgeMod: 0, targetParryMod: 0,
    chatNote: "⚡ Состязательный бросок WS"
  },
  swift: {
    label: "Быстрая Атака", enLabel: "Swift Attack", wsBonus: -10,
    action: "Станд./Ост.", modLabel: "WS −10",
    talentReq: "Swift Attack", talentLabel: "Быстрая Атака",
    allowedBases: ["melee", "careful"], minBalance: -1,
    isSwift: true, noCleaveWhirlwind: true, gi: "sword-brandish",
    note: "База: Стандартная или Осторожная Атака. Оружие: любое с Балансом не ниже −1. Базовая атака со штрафом −10: при Успехе наносит 1 попадание за каждый нечётный Успех (1-й, 3-й, 5-й…) до максимума WS.b. Только одним оружием в Ход. Не активирует таланты Cleave и Whirlwind of Death.",
    targetDodgeMod: 0, targetParryMod: 0,
    chatNote: "⚡ 1 попадание за нечётный Успех (макс. WS.b) · одним оружием в Ход · не активирует Cleave и Whirlwind of Death"
  },
  lightning: {
    label: "Молниеносная Атака", enLabel: "Lightning Attack", wsBonus: -20,
    action: "Станд./Ост.", modLabel: "WS −20",
    talentReq: "Lightning Attack", talentLabel: "Молниеносная Атака",
    allowedBases: ["melee", "careful"], minBalance: 0,
    isLightning: true, noCleaveWhirlwind: true, gi: "lightning-storm",
    note: "База: Стандартная или Осторожная Атака. Оружие: любое с Балансом не ниже 0. Базовая атака со штрафом −20: при Успехе наносит 1 попадание за каждый Успех до максимума WS.b. Только одним оружием в Ход (вместе с Быстрой Атакой). Не активирует таланты Cleave и Whirlwind of Death.",
    targetDodgeMod: 0, targetParryMod: 0,
    chatNote: "⚡ 1 попадание за каждый Успех (макс. WS.b) · одним оружием в Ход · не активирует Cleave и Whirlwind of Death"
  },
  disarm: {
    label: "Обезоружить", enLabel: "Disarm", wsBonus: 0,
    action: "Станд./Нат./Ост.", modLabel: "WS vs WS",
    talentReq: "Disarm", talentLabel: "Обезоружить",
    allowedBases: ["melee", "charge", "careful"], gi: "drop-weapon",
    note: "База: Стандартная, Натиск или Осторожная Атака. Встречный тест WS+0 против WS+0 цели (+10 с кнутом/цепью/кистенём). При победе цель роняет оружие в 1d5 м; если 3+ Успеха — атакующий может сразу перехватить его в свободную руку.",
    targetDodgeMod: 0, targetParryMod: 0,
    chatNote: "⚡ Встречный WS+0 vs WS+0 — при победе цель роняет оружие (3+ Успеха: перехват)"
  },
  bayonet: {
    label: "Штыковая Атака", enLabel: "Bayonet Charge", wsBonus: -10,
    action: "Любая база", modLabel: "WS −10",
    talentReq: "Bayonet Charge", talentLabel: "Штыковая Атака", gi: "spear-hook",
    note: "База: любая рукопашная атака со штыком (Bayonet). WS −10. При попадании — сразу свободный одиночный выстрел в упор (+30, без штрафа за рукопашную) из стрелкового оружия, на котором закреплён штык.",
    targetDodgeMod: 0, targetParryMod: 0,
    chatNote: "🔫 При попадании: свободный одиночный выстрел в упор (+30) из ствола со штыком"
  },
  reverseStrike: {
    label: "Обратный Удар", enLabel: "Reverse Strike", wsBonus: 0,
    action: "Станд./Нат./Ост.", modLabel: "WS +0",
    talentReq: "Reverse Strike", talentLabel: "Обратный Удар",
    allowedBases: ["melee", "charge", "careful"], gi: "bo",
    note: "База: Стандартная, Натиск или Осторожная Атака посохом (древковым) в двуручном хвате (2р). Сразу после атаки позволяет нанести второй удар тыльной стороной (тем же профилем, со свойством Concussive (0)).",
    targetDodgeMod: 0, targetParryMod: 0,
    chatNote: "💥 Посох (2р): немедленная вторая атака тыльным концом со свойством Concussive (0)"
  }
};
// ── Хваты рукопашного оружия (стр. 39) ──────────────────────────────────────
// Модификаторы применяются к атаке: ws — к порогу WS; addProp — добавляемое
// свойство; rngNote/dmgNote — текстовые эффекты (урон/дальность применяются
// вручную/по профилю, т.к. зависят от S.b и базового профиля). Ключ = сокращение
// из таблиц оружия. Первый в профиле — основной хват, в скобках — альтернативы.
//   Механические поля хвата:
//     ws       — модификатор всех тестов WS этим оружием (всегда).
//     secWs    — доп. мод WS, только если хват вторичный (не основной для оружия).
//     dmgFlat  — плоский мод урона (всегда, напр. Кл −2).
//     secDmg   — плоский мод урона, только как вторичный хват (напр. 2р +3).
//     addProp  — добавляемое особое свойство (precise / cheapShot).
//     sbHalf   — S.b в расчёте урона считается как ½ (▲).
//     balSet   — Баланс оружия принудительно ставится в это значение (для парирования).
//     rngSet/rngMod — изменение досягаемости (в основном справочно).
export const GRIPS = {
  "1р":  { label: "Одноручный (1р)",  ws: 0,   secWs: -5, rngMod: +1, secBal: -1, secDieDrop: true, note: "Занимает 1 руку. Как вторичный хват двуручного: −1 кубик урона (или −4, если кубик один), Баланс −1, WS −5, +1 Rng." },
  "2р":  { label: "Двуручный (2р)",   ws: 0,   secDmg: +3, note: "Занимает 2 руки. Как вторичный хват одноручного: +3 урона, +10 к приёмам Оглушить/Повалить." },
  "Об":  { label: "Обратный (Об)",    ws: -10, sbHalf: true, rngMod: -2, note: "−10 WS (Финт +10, Выпад — без штрафа), урон ½S.b (▲), −2 Rng (мин 0). Можно метать оружие (Rng S.b×1, BS −10)." },
  "Бл":  { label: "Ближний (Бл)",     ws: 0,   addProp: "precise", balSet: -2, rngMod: -2, note: "Свойство Precise, −2 Rng (мин 0), Баланс −2, нельзя в Борьбе." },
  "Кл":  { label: "Кулачный (Кл)",    ws: 0,   dmgFlat: -2, rngSet: 0, note: "Rng 0, −2 урона, считается кулаком (только профили топора/крюка/молота)." },
  "Мх":  { label: "Мордхау (Мх)",     ws: -5,  note: "−5 WS, профиль одноручной булавы в двуручном хвате (удар яблоком/гардой)." },
  "П":   { label: "Предплечье (П)",   ws: 0,   note: "На предплечье, не занимает ладонь; нельзя выбить/вырвать." },
  "Л":   { label: "Ладонь (Л)",       ws: 0,   note: "На пальцах-лезвиях; нельзя атаковать с занятой ладонью." },
  "П+Л": { label: "Предплечье+Ладонь (П+Л)", ws: 0, note: "Эффекты обоих хватов; смена — 5 Ходов." },
  "Ног": { label: "Нога (Ног)",       ws: 0,   note: "Атака ногой; +20 по лежачей цели меньшего Размера при проходе через неё." },
  "Гол": { label: "Голова (Гол)",     ws: 0,   note: "Голова как отдельная «рука» (Multiple Arms +1); одна атака головой в Ход." },
  "Хв":  { label: "Хвост (Хв)",       ws: 0,   addProp: "cheapShot", balSet: -2, rngSet: 0, note: "Rng 0, Баланс −2, свойство Cheap Shot." }
};

// Парсит строку хватов из профиля («1р (2р, Об)» или «1р [Об]») в список ключей;
// первый — основной. Возвращает [] если распознать нечего.
export function parseGrips(str) {
  if (!str) return [];
  const keys = String(str).match(/П\+Л|1р|2р|Об|Бл|Кл|Мх|Ног|Гол|Хв|П|Л/g) || [];
  return [...new Set(keys)].filter(k => GRIPS[k]);
}

// Резолвит каноничный список хватов рукопашного оружия:
// 1) явное system.grips; 2) «Хват …» из system.special; 3) эвристика по названию/урону.
export function resolveWeaponGrips(item) {
  const sys = item?.system || {};
  const explicit = parseGrips(sys.grips);
  if (explicit.length) return explicit;
  const sp = String(sys.special || "");
  const gm = sp.match(/Хват\s+([^;.\[\n]+?)(?:\s*\[([^\]]+)\])?\s*(?:;|\.|Досягаемость|$)/i);
  if (gm) {
    const parsed = parseGrips(`${gm[1]} ${gm[2] || ""}`);
    if (parsed.length) return parsed;
  }
  if (sys.weaponClass !== "melee") return [];
  const n = String(item?.name || "").toLowerCase();
  const twoDice = /^\s*[2-9]d/.test(String(sys.damage || ""));
  if (/щит|баклер|гоплон|shield|buckler/.test(n))                   return ["1р"];
  if (/штык|bayonet/.test(n))                                       return ["2р", "1р"];
  if (/кнут|плеть|хлыст|стрекал|whip|lash/.test(n))                 return ["1р"];
  if (/запястн|наручн|клешн/.test(n))                               return ["П"];
  if (/руки-лезв|рука-ножниц/.test(n))                              return ["Л"];
  if (/перчатк|кулак|коготь|когти|gauntlet|fist|claw/.test(n))      return ["П+Л"];
  if (/мехадендрит|мехатендрил|серво-рук|серво-коготь|servo|mecha|dendrite|дендрит|манипулятор/.test(n)) return ["1р"];
  if (/копь[её]|пика|пилокоп|spear|lance|pike/.test(n))             return ["1р", "2р"];
  if (/глеф|алебард|секир|кос[аеуы]|клэйв|клэв|полукл|билл|пронзател|люцернск|посох|halberd|glaive|staff|scythe/.test(n))
    return ["2р", "1р"];
  if (/двуручн|кувалд|таран|эвисцератор|камнепил|камнерез|камнедрел|eviscerator|greatsword|great\s/.test(n))
    return ["2р", "1р"];
  if (/крозиус|клевец|молот|булав|палиц|кистен|кирк|дубин|цеп|метеоритн|топор|axe|hammer|maul|mace|flail|crozius/.test(n))
    return twoDice ? ["2р", "1р"] : ["1р", "2р"];
  if (/нож|кинжал|бритв|жало|атам|клык|осколок|стилет|knife|dagger|stiletto|blade/.test(n))
    return ["1р", "Об"];
  if (/меч|клинок|сабл|рапир|гладий|фальшион|фальчион|кортик|тесак|хопеш|крюкомеч|sword|sabre|saber|rapier/.test(n))
    return twoDice ? ["2р", "1р"] : ["1р", "2р", "Об"];
  return twoDice ? ["2р", "1р"] : ["1р", "2р", "Об"];
}

// Короткая сводка эффекта хвата для компактного отображения в HUD.
export function gripShortEffect(key, isSecondary = false) {
  const fx = gripEffects(key, isSecondary);
  const parts = [];
  if (fx.ws) parts.push(`${fx.ws > 0 ? "+" : "−"}${Math.abs(fx.ws)} WS`);
  if (fx.dmgFlat) parts.push(`${fx.dmgFlat > 0 ? "+" : "−"}${Math.abs(fx.dmgFlat)} ур.`);
  if (fx.secDieDrop) parts.push("−1 куб");
  if (fx.sbHalf) parts.push("½S.b");
  if (fx.addProps?.includes("precise")) parts.push("Precise");
  if (fx.addProps?.includes("cheapShot")) parts.push("Cheap Shot");
  if (fx.balSet !== null && fx.balSet !== undefined) parts.push(`Бал ${fx.balSet}`);
  else if (fx.balMod) parts.push(`Бал ${fx.balMod > 0 ? "+" : "−"}${Math.abs(fx.balMod)}`);
  if (!parts.length) return isSecondary ? "альт." : "осн.";
  return parts.slice(0, 2).join(", ");
}

// Сводит эффекты выбранного хвата с учётом, основной он или вторичный.
// isSecondary — хват отличается от основного (первого в профиле оружия).
export function gripEffects(key, isSecondary = false) {
  const g = GRIPS[key];
  if (!g) return { ws: 0, dmgFlat: 0, addProps: [], sbHalf: false, label: "", note: "", balSet: null, balMod: 0, secDieDrop: false };
  const ws      = (g.ws || 0) + (isSecondary ? (g.secWs || 0) : 0);
  const dmgFlat = (g.dmgFlat || 0) + (isSecondary ? (g.secDmg || 0) : 0);
  const balMod  = isSecondary ? (g.secBal || 0) : 0;
  return {
    ws, dmgFlat,
    addProps: g.addProp ? [g.addProp] : [],
    sbHalf: !!g.sbHalf,
    balSet: (g.balSet ?? null),
    balMod,
    secDieDrop: !!(isSecondary && g.secDieDrop),
    label: g.label,
    note: g.note
  };
}

// ── Приёмы ближнего боя: баланс оружия, таланты, проверка и подбор оружия ───

/** Эффективный Баланс рукопашного оружия с учётом модов и выбранного хвата (стр. 33: предел −2..+2). */
export function weaponEffectiveBalance(item, { balanceMod = 0, gripKey = "" } = {}) {
  const sys = item?.system || {};
  const base = (parseInt(sys.balance ?? 0, 10) || 0) + (Number(balanceMod) || 0);
  const grips = resolveWeaponGrips(item);
  const prim = grips[0] || "";
  const chosen = gripKey || item?.getFlag?.("warhammer-dbc", "hudGrip") || prim;
  if (potenceActive(item, item?.parent, chosen) && grips.includes("2р")) return -2;
  const gDef = GRIPS[chosen] ? gripEffects(chosen, !!prim && chosen !== prim) : null;
  const raw = (gDef && gDef.balSet !== null && gDef.balSet !== undefined) ? gDef.balSet : (base + (gDef?.balMod || 0));
  return Math.max(-2, Math.min(2, raw));
}

/** Есть ли у персонажа талант, открывающий приём (если талант вообще требуется). */
export function hasMeleeTechniqueTalent(actor, techDef) {
  if (!techDef?.talentReq) return true;
  const reqEn = String(techDef.talentReq).trim().toLowerCase();
  const reqRu = String(techDef.talentLabel || "").trim().toLowerCase();
  for (const i of actor?.items ?? []) {
    if (i.type !== "talent") continue;
    const raw = String(i.name || "");
    const parts = raw.split("/").map(s => s.replace(/\([^)]*\)/g, "").trim().toLowerCase()).filter(Boolean);
    if (parts.some(p => p === reqEn || (reqRu && p === reqRu))) return true;
  }
  return false;
}

/** Проверяет доступность приёма (талант + минимальный Баланс оружия). */
export function checkMeleeTechnique(actor, techKey, weapon = null, { balanceMod = 0, gripKey = "" } = {}) {
  const techDef = typeof techKey === "string" ? MELEE_TECHNIQUES[techKey] : techKey;
  if (!techDef) return { ok: false, hasTalent: false, balanceOk: false, balance: null, minBalance: null, reason: "Неизвестный приём.", techDef: null };
  const hasTalent = hasMeleeTechniqueTalent(actor, techDef);
  const minBalance = (techDef.minBalance ?? null);
  const balance = weapon ? weaponEffectiveBalance(weapon, { balanceMod, gripKey }) : null;
  const balanceOk = (minBalance === null || !weapon) ? true : (balance >= minBalance);
  let reason = "";
  if (!hasTalent) {
    const tName = techDef.talentLabel ? `${techDef.talentReq} / ${techDef.talentLabel}` : techDef.talentReq;
    reason = `Приём «${techDef.label}» требует талант «${tName}».`;
  } else if (!balanceOk && weapon) {
    reason = `Приём «${techDef.label}» требует оружие с Балансом не ниже ${minBalance} (у «${weapon.name}» Баланс ${balance}).`;
  }
  return { ok: hasTalent && balanceOk, hasTalent, balanceOk, balance, minBalance, reason, techDef };
}

/** Выбирает подходящее экипированное рукопашное оружие для приёма (с приоритетом активных рук и проверкой Баланса). */
export function pickMeleeTechniqueWeapon(actor, techDef, { preferredIds = [], balanceModOf = null } = {}) {
  const meleeWeapons = [...(actor?.items ?? [])].filter(i =>
    i.type === "weapon" && i.system?.equipped &&
    (i.system.weaponClass === "melee" || i.system.weaponClass === "thrown")
  );
  if (!meleeWeapons.length) return { weapon: null, valid: null, all: [] };
  const pref = preferredIds.filter(Boolean);
  meleeWeapons.sort((a, b) => {
    const ia = pref.indexOf(a.id), ib = pref.indexOf(b.id);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  });
  const minBal = techDef?.minBalance ?? null;
  const isValid = (w) => minBal === null || weaponEffectiveBalance(w, { balanceMod: balanceModOf ? balanceModOf(w) : 0 }) >= minBal;
  const valid = meleeWeapons.find(isValid) || null;
  return { weapon: valid || meleeWeapons[0], valid, all: meleeWeapons };
}
