// module/constants/tech-header.mjs
// ─────────────────────────────────────────────────────────────────────────────
//  Шапка текста Техночуда из библиотеки:
//    «[Железо: X · Цена: 3К+1Э · Процесс: ½ (У) · Тип: Анима, Славословие (1)] …»
//  Библиотека долго клала Железо/Процесс/доп. Типы ТОЛЬКО в эту шапку
//  (поля iron/extraTypes/sustainHalf/sustainEnergyCost оставались пустыми).
//  techMeta() уважает явные структурные поля sys В ПЕРВУЮ ОЧЕРЕДЬ,
//  а при их отсутствии/немигрированном предмете подхватывает разбор шапки.
//  Чистый листовой модуль L0 без зависимостей.
// ─────────────────────────────────────────────────────────────────────────────

const HEADER_RE = /^\s*\[Железо:\s*([^·\]]*)·\s*Цена:\s*([^·\]]*)·\s*Процесс:\s*([^·\]]*)·\s*Тип:\s*([^\]]*)\]\s*/;

// Подпись типа → ключ miracleType (числовой параметр — в скобках).
const TYPE_KEYS = [
  [/^анима/i, "anima"],
  [/^доктрин/i, "doctrine"],
  [/^императив/i, "imperative"],
  [/^компенсатор/i, "compensator"],
  [/^манипул/i, "manipula"],
  [/^пассивн/i, "passive"],
  [/^славослови/i, "slavoslovie"]
];

const VAR_X_RE = /(?<![A-Za-zА-Яа-яЁё])[XХ](?![A-Za-zА-Яа-яЁё])|(?<![A-Za-zА-Яа-яЁё])[XХ]d\d/i;

/**
 * Разобрать строку Процесса («Нет», «1», «½ (У)», «1 , 1 (У)», «½ , 1», «X (У)», «свободное, 1⚡», «Да (У)»).
 * @param {string} rawProcess
 */
export function parseTechProcess(rawProcess = "") {
  const raw = String(rawProcess ?? "").trim();
  const empty = {
    sustainCog: 0,
    sustainHalf: false,
    sustainEnergy: 0,
    sustainFormula: "",
    sustainConditional: false,
    canProcess: false,
    sustainAction: ""
  };
  if (!raw || /^(?:нет|—|–|-)$/i.test(raw)) return empty;

  let sustainAction = "";
  if (/свобод/i.test(raw)) sustainAction = "free";
  else if (/полудейств/i.test(raw)) sustainAction = "half";
  else if (/полн/i.test(raw)) sustainAction = "full";
  else if (/реакц/i.test(raw)) sustainAction = "reaction";

  const sustainConditional = /\(\s*У\s*\)/i.test(raw);
  let core = raw
    .replace(/\(\s*У\s*\)/gi, "")
    .replace(/свободн[а-яё]*\s*,?\s*/gi, "")
    .replace(/полудейств[а-яё]*\s*,?\s*/gi, "")
    .replace(/полн(?:ое)?(?:\s+действие)?\s*,?\s*/gi, "")
    .replace(/реакц[а-яё]*\s*,?\s*/gi, "")
    .replace(/⚡︎/g, "⚡")
    .trim();

  if (!core || /^(?:нет|—|–|-)$/i.test(core)) {
    return { ...empty, sustainConditional, sustainAction };
  }

  let sustainCog = 0;
  let sustainHalf = false;
  let sustainEnergy = 0;
  let sustainFormula = "";
  let canProcess = true;

  // Энергия в формате «1⚡» / «2⚡» (Таинства Криптеков и явные записи)
  const enOnly = core.match(/^(\d+)\s*⚡$/);
  if (enOnly) {
    sustainEnergy = Number(enOnly[1]) || 0;
    return { sustainCog, sustainHalf, sustainEnergy, sustainFormula, sustainConditional, canProcess, sustainAction };
  }

  // Формат «1⚙ + 1⚡» / «1⚡ + 1⚙» / «1⚡, 1» / «1 , 1» / «½ , 1» / «1½ , 1» / «1 , 2»
  if (core.includes(",") || core.includes("+")) {
    const parts = core.split(/[,+]/).map(s => s.trim()).filter(Boolean);
    if (parts.length >= 2) {
      const [p1, p2] = parts;
      const parseCogPart = (part) => {
        if (/½|0[.,]5/.test(part)) {
          sustainHalf = true;
          const mInt = part.match(/(\d+)\s*½/);
          if (mInt) sustainCog += Number(mInt[1]) || 0;
        } else if (/^[XХ]$/i.test(part.replace(/[⚙К]/gi, "").trim())) {
          sustainFormula = "X";
        } else {
          const m = part.match(/(\d+)/);
          if (m) sustainCog += Number(m[1]) || 0;
        }
      };
      const parseEnergyPart = (part) => {
        const m = part.match(/(\d+)/);
        if (m) sustainEnergy += Number(m[1]) || 0;
      };
      if (/⚡/.test(p1) && !/⚡/.test(p2)) {
        parseEnergyPart(p1);
        parseCogPart(p2);
      } else if (/⚡/.test(p1) && /⚡/.test(p2)) {
        parseEnergyPart(p1);
        parseEnergyPart(p2);
      } else {
        parseCogPart(p1);
        parseEnergyPart(p2);
      }
      return { sustainCog, sustainHalf, sustainEnergy, sustainFormula, sustainConditional, canProcess, sustainAction };
    }
  }

  if (/^да$/i.test(core)) {
    // Поддерживается без фиксированной цены Когниции (условие/особое в тексте)
    return { sustainCog: 0, sustainHalf: false, sustainEnergy: 0, sustainFormula: "", sustainConditional, canProcess: true, sustainAction };
  }
  if (/½|0[.,]5/.test(core)) {
    sustainHalf = true;
    const mInt = core.match(/^(\d+)\s*½/);
    if (mInt) sustainCog = Number(mInt[1]) || 0;
  } else if (/^[XХ]$/i.test(core.replace(/[⚙К]/gi, "").trim())) {
    sustainFormula = "X";
  } else if (/^(\d+)\s*⚡/.test(core)) {
    sustainEnergy = Number(core.match(/^(\d+)/)[1]) || 0;
  } else if (/^(\d+)\s*[⚙К]?$/i.test(core)) {
    sustainCog = Number(core.match(/^(\d+)/)[1]) || 0;
  } else {
    sustainFormula = core;
  }

  return { sustainCog, sustainHalf, sustainEnergy, sustainFormula, sustainConditional, canProcess, sustainAction };
}

/**
 * Сформировать чистую русскую строку Процесса/поддержания для UI и карточек.
 */
export function formatTechSustain({
  sustainCog = 0,
  sustainHalf = false,
  sustainEnergy = 0,
  sustainFormula = "",
  sustainConditional = false,
  canProcess = false
} = {}) {
  const parts = [];
  const form = String(sustainFormula || "").trim();
  const cog = Number(sustainCog) || 0;
  const en = Number(sustainEnergy) || 0;
  if (form) {
    parts.push(/[⚡⚙]/.test(form) ? form : `${form} ⚙`);
  } else if (cog > 0 && sustainHalf) {
    parts.push(`${cog}½ ⚙`);
  } else if (cog > 0) {
    parts.push(`${cog} ⚙`);
  } else if (sustainHalf) {
    parts.push("½ ⚙");
  }
  if (en > 0) {
    parts.push(`${en} ⚡`);
  }
  if (parts.length) {
    return `${parts.join(" + ")}${sustainConditional ? " (У)" : ""}`;
  }
  if (canProcess) {
    return sustainConditional ? "Да (У)" : "Да";
  }
  return "";
}

/** Разбор шапки; null, если её нет. */
export function parseTechHeader(text = "") {
  const m = String(text || "").match(HEADER_RE);
  if (!m) return null;
  const clean = (v) => {
    const t = String(v || "").trim();
    return t === "—" ? "" : t;
  };
  const types = clean(m[4])
    .split(",")
    .map(s => s.trim())
    .filter(Boolean)
    .map(label => {
      const hit = TYPE_KEYS.find(([re]) => re.test(label));
      const num = label.match(/\(\s*(\d+)\s*\)/);
      const paramM = label.match(/\(\s*([^)]+?)\s*\)/);
      return {
        label,
        type: hit?.[1] || "",
        x: num ? Number(num[1]) : 0,
        param: paramM ? paramM[1].trim() : ""
      };
    });
  const typeLine = types.map(t => t.label).join(", ");
  const compEntry = types.find(t => t.type === "compensator");
  const hasCompensator = Boolean(compEntry) || /компенсатор/i.test(typeLine);
  const compX = hasCompensator ? (compEntry ? compEntry.x : 0) : null;

  const process = clean(m[3]);
  const proc = parseTechProcess(process);
  const sustainText = formatTechSustain(proc);

  return {
    iron: clean(m[1]),
    cost: clean(m[2]),
    process,
    types,
    typeLine,
    hasCompensator,
    compX,
    sustainCog: proc.sustainCog,
    sustainHalf: proc.sustainHalf,
    sustainEnergy: proc.sustainEnergy,
    sustainFormula: proc.sustainFormula,
    sustainConditional: proc.sustainConditional,
    canProcess: proc.canProcess,
    sustainText,
    body: String(text).slice(m[0].length)
  };
}

/**
 * Эффективные свойства Техночуда: явные структурные поля sys в первую очередь,
 * а при их отсутствии (старые/немигрированные предметы) — значения из шапки.
 *
 * @returns {{
 *   iron: string,
 *   extraTypes: Array<{type:string,x:number}>,
 *   isSlavo: boolean,
 *   slavoX: number,
 *   hasCompensator: boolean,
 *   compX: number|null,
 *   process: string,
 *   canProcess: boolean,
 *   sustainCog: number,
 *   sustainHalf: boolean,
 *   sustainEnergy: number,
 *   sustainFormula: string,
 *   sustainConditional: boolean,
 *   sustainText: string,
 *   hasVariableX: boolean,
 *   typeLine: string,
 *   body: string
 * }}
 */
export function techMeta(sys = {}) {
  const s = sys || {};
  const h = parseTechHeader(s.effect || s.description || "");
  const isManual = s.effects?.autoGenerated === false;

  const iron = String(s.iron || "").trim() || (isManual ? "" : (h?.iron || ""));

  let extra = Array.isArray(s.extraTypes) && s.extraTypes.length ? s.extraTypes : [];
  if (!extra.length && !isManual && h) {
    extra = h.types
      .filter(t => t.type && t.type !== s.miracleType)
      .map(t => ({ type: t.type, x: t.x }));
  }

  // Славословие
  const slavo = extra.find(e => e.type === "slavoslovie");
  const isSlavo = s.miracleType === "slavoslovie" || Boolean(slavo);
  const slavoX = s.miracleType === "slavoslovie"
    ? (Number(s.rating) || 1)
    : (Number(slavo?.x) || 1);

  // Компенсатор (включая Компенсатор (0)!)
  let hasCompensator = false;
  let compX = null;
  const hComp = h?.types?.find(t => t.type === "compensator");
  if (s.miracleType === "compensator") {
    hasCompensator = true;
    const rawR = s.rating;
    if (rawR !== undefined && rawR !== null && rawR !== "" && Number.isFinite(Number(rawR))) {
      compX = Number(rawR);
    } else if (hComp) {
      compX = hComp.x;
    } else {
      compX = 0;
    }
  }
  const compExtra = extra.find(e => e.type === "compensator");
  if (compExtra) {
    hasCompensator = true;
    const ex = Number(compExtra.x) || 0;
    compX = compX === null ? ex : Math.max(compX, ex);
  }
  if (!hasCompensator && !isManual && h?.hasCompensator) {
    hasCompensator = true;
    compX = h.compX ?? 0;
  }

  // Процесс / Поддержание
  const rawSustainCog = Math.max(0, Number(s.sustainCost) || 0);
  const rawSustainHalf = Boolean(s.sustainHalf);
  const rawSustainEnergy = Math.max(0, Number(s.sustainEnergyCost) || 0);
  const rawSustainFormula = String(s.sustainFormula || "").trim();
  const rawSustainCond = Boolean(s.sustainConditional);
  const explicitSustainable = s.sustainable === true;
  const hasAnyStructuredSustain = explicitSustainable || rawSustainCog > 0 || rawSustainHalf || rawSustainEnergy > 0 || Boolean(rawSustainFormula);

  let sustainCog = 0;
  let sustainHalf = false;
  let sustainEnergy = 0;
  let sustainFormula = "";
  let sustainConditional = false;
  let canProcess = false;

  if (explicitSustainable) {
    // Явно настроенный или скомпилированный предмет с sustainable: true
    sustainCog = rawSustainCog;
    sustainHalf = rawSustainHalf;
    sustainEnergy = rawSustainEnergy;
    sustainFormula = rawSustainFormula;
    sustainConditional = rawSustainCond;
    canProcess = true;
  } else if (isManual) {
    // Пользователь вручную правил предмет в конструкторе (autoGenerated === false)
    sustainCog = rawSustainCog;
    sustainHalf = rawSustainHalf;
    sustainEnergy = rawSustainEnergy;
    sustainFormula = rawSustainFormula;
    sustainConditional = rawSustainCond;
    canProcess = sustainCog > 0 || sustainHalf || sustainEnergy > 0 || Boolean(sustainFormula);
  } else if (h && h.canProcess) {
    // Немигрированный предмет старого мира — подхватываем полные поля Процесса из шапки
    sustainCog = rawSustainCog || h.sustainCog;
    sustainHalf = rawSustainHalf || h.sustainHalf;
    sustainEnergy = rawSustainEnergy || h.sustainEnergy;
    sustainFormula = rawSustainFormula || h.sustainFormula;
    sustainConditional = rawSustainCond || h.sustainConditional;
    canProcess = true;
  } else if (hasAnyStructuredSustain) {
    sustainCog = rawSustainCog;
    sustainHalf = rawSustainHalf;
    sustainEnergy = rawSustainEnergy;
    sustainFormula = rawSustainFormula;
    sustainConditional = rawSustainCond;
    canProcess = true;
  }

  const sustainText = formatTechSustain({
    sustainCog,
    sustainHalf,
    sustainEnergy,
    sustainFormula,
    sustainConditional,
    canProcess
  });

  const process = h?.process || sustainText || (sustainCog > 0 ? String(sustainCog) : "");

  // Переменная X (в цене, процессе или уроне)
  const hasVariableX = Boolean(s.variableX)
    || VAR_X_RE.test(String(s.cognitionCostFormula || ""))
    || VAR_X_RE.test(String(s.energyCostFormula || ""))
    || VAR_X_RE.test(sustainFormula)
    || VAR_X_RE.test(String(s.damage || ""));

  return {
    iron,
    extraTypes: extra,
    isSlavo,
    slavoX,
    hasCompensator,
    compX,
    process,
    canProcess,
    sustainCog,
    sustainHalf,
    sustainEnergy,
    sustainFormula,
    sustainConditional,
    sustainText,
    hasVariableX,
    typeLine: h ? h.typeLine : "",
    body: h ? h.body : String(s.effect || s.description || "")
  };
}
