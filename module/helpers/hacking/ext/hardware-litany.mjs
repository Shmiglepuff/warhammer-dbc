// module/helpers/hacking/ext/hardware-litany.mjs
// Движки №15 (Аппаратный ритуал пробуждения) и №16 (Молитва пробуждения / Литании).

import { HACK_LITANIES, HACK_LITANY_DECOYS, HACK_WIRE_COLORS } from "../../../constants/hacking-extended.mjs";
import { applyTime, clamp, makeRng, pickOne, randInt, shuffle } from "../rng.mjs";
import { sanitizeExtendedHackCustom } from "./custom.mjs";

// ── 15. АППАРАТНЫЙ РИТУАЛ (КЛЮЧ, ТУМБЛЕРЫ, ПРОВОДА, ПОЛЯРНОСТЬ, РУБИЛЬНИК) ───

export function generateHardwarePuzzle({ level = 5, assist = null, seed = null, custom = null } = {}) {
  const ext = sanitizeExtendedHackCustom(custom);
  const rng = makeRng(seed ?? custom?.seed);
  const lv = clamp(Math.round(Number(level) || 5), 1, 10);

  const mode = ext.hardwareMode || "guided"; // guided | blind
  const isBlind = mode === "blind";
  const switchCount = ext.hardwareSwitches || (lv <= 3 ? 3 : lv <= 6 ? 5 : lv <= 8 ? 6 : 8);
  const wireCount = ext.hardwareWires || (lv <= 4 ? 3 : lv <= 7 ? 4 : lv <= 9 ? 5 : 6);
  const strictOrder = isBlind ? false : (ext.hardwareStrict || lv >= 4);
  const hasCandles = ext.hardwareCandles > 0 || lv >= 4;
  const candleCount = hasCandles ? (ext.hardwareCandles || (lv <= 6 ? 3 : lv <= 8 ? 4 : 5)) : 0;
  const hasValve = lv >= 5;
  const valveTarget = pickOne(rng, [25, 50, 75, 100]);
  const hasPolarity = lv >= 3;
  const dualPolarity = lv >= 8;
  const hasAuxLevers = lv >= 7;
  const hasAnoint = lv >= 6;

  // Целевой паттерн тумблеров (гарантированно не все 0 и не все 1)
  const switchTarget = Array.from({ length: switchCount }, () => (rng() < 0.55 ? 1 : 0));
  if (switchTarget.every(v => v === 0)) switchTarget[randInt(rng, 0, switchCount - 1)] = 1;
  if (switchTarget.every(v => v === 1)) switchTarget[randInt(rng, 0, switchCount - 1)] = 0;

  // Целевая коммутация проводов (до 6 кабелей)
  const wires = HACK_WIRE_COLORS.slice(0, wireCount).map((w, i) => ({
    idx: i, key: w.key, label: w.label, hex: w.hex
  }));
  const ports = shuffle(rng, Array.from({ length: wireCount }, (_, i) => i));
  const portNames = ["A1", "B2", "C3", "D4", "E5", "F6"].slice(0, wireCount);
  const wireMapping = wires.map((w, i) => ({
    wireIdx: i,
    colorLabel: w.label,
    hex: w.hex,
    targetPort: ports[i],
    targetPortName: portNames[ports[i]]
  }));

  const polarityTarget = pickOne(rng, ["+", "−", "GND"]);
  const polarityTargetB = dualPolarity ? pickOne(rng, ["+", "−", "GND"]) : "";

  const auxLeverNames = ["ПИТАНИЕ", "ОХЛАЖД.", "ЛОГИС"];
  const auxLeversTarget = hasAuxLevers ? auxLeverNames.map(() => (rng() < 0.5 ? 1 : 0)) : [];
  if (hasAuxLevers && auxLeversTarget.every(v => v === 0)) auxLeversTarget[0] = 1;

  const switchPatternStr = switchTarget.map(v => (v ? "ВКЛ" : "ВЫКЛ")).join(" · ");
  const wirePlanStr = wireMapping.map(w => `${w.colorLabel}→${w.targetPortName}`).join(", ");
  const auxPlanStr = auxLeverNames.map((n, i) => `${n}:${auxLeversTarget[i] ? "ВВЕРХ" : "ВНИЗ"}`).join(" · ");

  const steps = [
    { id: "key", title: "Повернуть ключ зажигания в IGNITE", hint: "Дважды кликните ключ: OFF → STANDBY → IGNITE" }
  ];
  if (hasCandles) {
    steps.push({ id: "candles", title: `Зажечь ритуальные свечи молитвы (${candleCount} шт.)`, hint: "Активируйте все латунные свечи на алтарной полке" });
  }
  if (hasValve) {
    steps.push({ id: "valve", title: `Выставить давление вентиля: ${valveTarget}%`, hint: "Вращайте вентиль охлаждения до целевого деления" });
  }
  steps.push(
    { id: "switches", title: `Выставить тумблеры (${switchCount}): ${switchPatternStr}`, hint: "Переключите тумблеры по бинарной карте Обряда" },
    { id: "wires",    title: `Скоммутировать провода (${wireCount}): ${wirePlanStr}`,  hint: "Кликните цветную клемму слева, затем нужный порт справа" }
  );
  if (hasPolarity) {
    steps.push({
      id: "polarity",
      title: dualPolarity ? `Задать фазы A:[${polarityTarget}] и B:[${polarityTargetB}]` : `Задать фазу питания: [${polarityTarget}]`,
      hint: "Переведите шунт(ы) полярности в указанный режим"
    });
  }
  if (hasAuxLevers) {
    steps.push({ id: "auxLevers", title: `Выставить рычаги контура: ${auxPlanStr}`, hint: "Переведите 3 вспомогательных рычага в нужное положение" });
  }
  if (hasAnoint) {
    steps.push({ id: "anoint", title: "Помазание елеем и освящение (удерживать)", hint: "Зажмите кнопку освящения до 100%, чтобы умиротворить Дух Машины" });
  }
  steps.push({ id: "lever", title: "Опустить Главный Рубильник Пробуждения", hint: "Выполняется строго последним после всех модулей!" });

  const infiniteMistakes = isBlind;
  const maxMistakes = infiniteMistakes
    ? 999
    : (custom?.maxMistakes || clamp(Math.max(2, 5 - Math.floor(lv / 3)) + (assist?.extraAttempts || 0), 1, 7));
  const baseSec = isBlind ? (85 + steps.length * 16 + switchCount * 3) : (72 + steps.length * 14);
  const timeSec = applyTime(Math.round(baseSec * (assist?.timeMult || 1)), custom);

  return {
    kind: "hardware",
    mode,
    isBlind,
    infiniteMistakes,
    level: lv,
    strictOrder,
    steps,
    hasCandles,
    candleCount,
    hasValve,
    valveTarget,
    switchCount,
    switchTarget,
    wires,
    portNames,
    wireMapping,
    hasPolarity,
    dualPolarity,
    polarityTarget,
    polarityTargetB,
    hasAuxLevers,
    auxLeverNames,
    auxLeversTarget,
    hasAnoint,
    maxMistakes,
    timeSec
  };
}

export function checkHardwareStepAllowed(puzzle, completedSet, stepId) {
  if (completedSet.has(stepId)) return { ok: false, reason: "Модуль уже активирован" };
  if (stepId === "lever") {
    const othersDone = puzzle.steps.filter(s => s.id !== "lever").every(s => completedSet.has(s.id));
    if (!othersDone) return { ok: false, reason: "Главный рубильник нельзя включать до завершения всех модулей Обряда!" };
    return { ok: true };
  }
  if (!puzzle.strictOrder) return { ok: true };
  const nextReq = puzzle.steps.find(s => !completedSet.has(s.id));
  if (nextReq && nextReq.id !== stepId) {
    return { ok: false, reason: `Нарушен порядок Обряда! Сейчас требуется: «${nextReq.title}».` };
  }
  return { ok: true };
}

// ── 16. МОЛИТВА ПРОБУЖДЕНИЯ (СБОРКА 1–3 СВЯЩЕННЫХ ЛИТАНИЙ ИЗ ФРАЗ) ───────────

function parseCustomLitanies(raw) {
  if (!raw) return [];
  const out = [];
  for (const line of String(raw).split(/\r?\n/)) {
    const t = line.trim();
    if (!t) continue;
    const rawParts = t.split("|").map(s => s.trim()).filter(Boolean);
    const phrases = rawParts.filter(s => !s.startsWith("!"));
    const decoys = rawParts.filter(s => s.startsWith("!")).map(s => s.slice(1).trim()).filter(Boolean);
    if (phrases.length >= 2) {
      out.push({ id: `cust_${out.length}`, title: `Молитва ГМа #${out.length + 1}`, phrases, customDecoys: decoys });
    }
  }
  return out.slice(0, 3);
}

export function generateLitanyPuzzle({ level = 5, assist = null, seed = null, custom = null } = {}) {
  const ext = sanitizeExtendedHackCustom(custom);
  const rng = makeRng(seed ?? custom?.seed);
  const lv = clamp(Math.round(Number(level) || 5), 1, 10);

  const customList = parseCustomLitanies(ext.litanyCustomList);
  const autoCount = lv <= 3 ? 1 : lv <= 7 ? 2 : 3;
  const count = customList.length ? customList.length : clamp(ext.litanyCount || autoCount, 1, 3);
  const autoDecoys = lv <= 3 ? 0 : lv <= 6 ? 1 : lv <= 8 ? 2 : 3;
  const wantDecoys = ext.litanyDecoys >= 0 ? ext.litanyDecoys : autoDecoys;

  const chosenSrc = customList.length
    ? customList
    : shuffle(rng, HACK_LITANIES.filter(l => lv <= 3 ? l.phrases.length <= 5 : true)).slice(0, count);

  const decoyBank = shuffle(rng, HACK_LITANY_DECOYS);
  const prayers = chosenSrc.map((src, pIdx) => {
    const trueItems = src.phrases.map((text, idx) => ({
      id: `p${pIdx}_t${idx}`,
      order: idx,
      text,
      isDecoy: false
    }));
    const srcDecoys = Array.isArray(src.customDecoys) && src.customDecoys.length
      ? src.customDecoys
      : decoyBank.slice((pIdx * 3) % decoyBank.length, ((pIdx * 3) % decoyBank.length) + wantDecoys);
    const decItems = srcDecoys.slice(0, 4).map((text, idx) => ({
      id: `p${pIdx}_d${idx}`,
      order: -1,
      text,
      isDecoy: true
    }));
    let bank = shuffle(rng, [...trueItems, ...decItems]);
    if (trueItems.length > 1 && bank.slice(0, trueItems.length).every((it, i) => !it.isDecoy && it.order === i)) {
      [bank[0], bank[1]] = [bank[1], bank[0]];
    }
    return {
      idx: pIdx,
      title: src.title,
      slotCount: trueItems.length,
      expectedIds: trueItems.map(x => x.id),
      expectedSentence: src.phrases.join(" "),
      bank
    };
  });

  const maxMistakes = custom?.maxMistakes || clamp(Math.max(2, 5 - Math.floor(lv / 3)) + (assist?.extraAttempts || 0), 1, 7);
  const timeSec = applyTime(Math.round((45 + prayers.length * 32) * (assist?.timeMult || 1)), custom);

  return {
    kind: "litany",
    level: lv,
    prayerCount: prayers.length,
    prayers,
    maxMistakes,
    timeSec
  };
}

export function evaluateLitanySubmission(prayer, chosenIds) {
  const byId = new Map(prayer.bank.map(b => [b.id, b]));
  const expectedSet = new Set(prayer.expectedIds);
  const states = chosenIds.map((id, idx) => {
    const item = byId.get(id);
    if (!item) return "absent";
    if (item.isDecoy) return "decoy";
    if (prayer.expectedIds[idx] === id) return "exact";
    if (expectedSet.has(id)) return "present";
    return "absent";
  });
  const exactCount = states.filter(s => s === "exact").length;
  const decoyCount = states.filter(s => s === "decoy").length;
  const correct = chosenIds.length === prayer.expectedIds.length && exactCount === prayer.expectedIds.length;
  return { states, exactCount, decoyCount, correct };
}
