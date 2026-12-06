// module/constants/tech-header.mjs
// ─────────────────────────────────────────────────────────────────────────────
//  Шапка текста Техночуда из библиотеки:
//    «[Железо: X · Цена: 3К+1Э · Процесс: ½ (У) · Тип: Анима, Славословие (1)] …»
//  Библиотека долго клала Железо/Процесс/доп. Типы ТОЛЬКО в эту шапку
//  (поля iron/extraTypes оставались пустыми), поэтому механика не видела
//  требование Железа и Славословие как второй тип. techMeta() берёт поле,
//  а если оно пустое — значение из шапки. Используется листом и активацией.
// ─────────────────────────────────────────────────────────────────────────────

const HEADER_RE = /^\s*\[Железо:\s*([^·\]]*)·\s*Цена:\s*([^·\]]*)·\s*Процесс:\s*([^·\]]*)·\s*Тип:\s*([^\]]*)\]\s*/;

// Подпись типа → ключ miracleType (числовой параметр — в скобках).
const TYPE_KEYS = [
  [/^анима/i, "anima"], [/^доктрин/i, "doctrine"], [/^императив/i, "imperative"],
  [/^компенсатор/i, "compensator"], [/^манипул/i, "manipula"], [/^пассивн/i, "passive"],
  [/^славослови/i, "slavoslovie"]
];

/** Разбор шапки; null, если её нет. */
export function parseTechHeader(text = "") {
  const m = String(text || "").match(HEADER_RE);
  if (!m) return null;
  const clean = (v) => { const t = String(v || "").trim(); return t === "—" ? "" : t; };
  const types = clean(m[4]).split(",").map(s => s.trim()).filter(Boolean).map(label => {
    const hit = TYPE_KEYS.find(([re]) => re.test(label));
    const num = label.match(/\(\s*(\d+)\s*\)/);
    return { label, type: hit?.[1] || "", x: num ? Number(num[1]) : 0 };
  });
  return {
    iron: clean(m[1]), cost: clean(m[2]), process: clean(m[3]),
    types, body: String(text).slice(m[0].length)
  };
}

/**
 * Эффективные свойства Техночуда: поле системы, а при его пустоте — шапка.
 * @returns {{iron:string, extraTypes:Array<{type:string,x:number}>, isSlavo:boolean,
 *            slavoX:number, process:string, canProcess:boolean, typeLine:string, body:string}}
 */
export function techMeta(sys = {}) {
  const h = parseTechHeader(sys.effect || sys.description || "");
  const iron = String(sys.iron || "").trim() || h?.iron || "";
  let extra = Array.isArray(sys.extraTypes) && sys.extraTypes.length ? sys.extraTypes : [];
  if (!extra.length && h) extra = h.types.filter(t => t.type && t.type !== sys.miracleType).map(t => ({ type: t.type, x: t.x }));
  const slavo = extra.find(e => e.type === "slavoslovie");
  const isSlavo = sys.miracleType === "slavoslovie" || !!slavo;
  const process = h?.process || ((Number(sys.sustainCost) || 0) > 0 ? String(sys.sustainCost) : "");
  const canProcess = (Number(sys.sustainCost) || 0) > 0 || (!!process && !/^нет$/i.test(process));
  return {
    iron, extraTypes: extra, isSlavo,
    slavoX: sys.miracleType === "slavoslovie" ? (Number(sys.rating) || 1) : (slavo?.x || 1),
    process, canProcess,
    typeLine: h ? h.types.map(t => t.label).join(", ") : "",
    body: h ? h.body : String(sys.effect || sys.description || "")
  };
}
