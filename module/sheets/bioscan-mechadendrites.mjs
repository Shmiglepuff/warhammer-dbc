// module/sheets/bioscan-mechadendrites.mjs
// ═══════════════════════════════════════════════════════════════════════════
//  Пресеты артикулированных механодендритов для 3D Био-Скана (Warhammer DBC).
//  Поддерживает до 8 одновременных механодендритов в «паучьей» компоновке:
//    • 4 верхних порта (из-за плеч Кибер-Мантии)
//    • 4 нижних порта (чуть ниже пояса из поясничной кибер-рамы)
//  Каждый механодендрит рисуется в своём узнаваемом силуэте Адептус Механикус:
//    • claw      — Серво-Рука / Манипулятор (ступенчатая броня + гидропривод + клешня)
//    • blade     — Серво-Коготь / Дендрит-Лезвие (хищные шевроны + тройной силовой коготь)
//    • ballistic — Баллистический мехадендрит (кожух-глушитель + турель + лазерный луч)
//    • optical   — Оптический ауспекс / Киберпривязь (коаксиал + окуляр + сектор скана)
//    • medicae   — Медицинский мехадендрит (нартеций + ампулы + зубчатая костная пила)
//    • plasma    — Плазменный резак / Фуцелиновый факел (шланг + катушки + пламя)
//    • utility   — Технический / Мехатендрил / Унктор (бур с резьбой + захват-ключ)
//    • dataspike — Цепкий Даташип / Писарский коготь / Гордий (игла + кольца ноосферы)
//    • harness   — Серво-Обвязка (веер из 4 верхних механодендритов)
//    • spider    — Паучий подвес (все 8 разных механодендритов: 4 сверху + 4 ниже пояса)
// ═══════════════════════════════════════════════════════════════════════════

export const MAX_MECHADENDRITES = 8;

export const MECHADENDRITE_PRESETS = Object.freeze({
  claw:      { id: "claw",      short: "Клешня",    label: "Серво-рука / Манипулятор", heavy: true,  segments: 8,  armStyle: "industrial" },
  blade:     { id: "blade",     short: "Коготь",    label: "Серво-коготь / Лезвие",    heavy: true,  segments: 9,  armStyle: "chevron" },
  ballistic: { id: "ballistic", short: "Турель",    label: "Баллистическая турель",    heavy: false, segments: 9,  armStyle: "baffle" },
  optical:   { id: "optical",   short: "Оптика",    label: "Оптический ауспекс",       heavy: false, segments: 12, armStyle: "coaxial" },
  medicae:   { id: "medicae",   short: "Медика",    label: "Хирургикон-инъектор",      heavy: false, segments: 10, armStyle: "surgical" },
  plasma:    { id: "plasma",    short: "Плазма",    label: "Плазменный резак / Факел", heavy: true,  segments: 9,  armStyle: "thermal" },
  utility:   { id: "utility",   short: "Бур",       label: "Технический манипулятор",  heavy: false, segments: 10, armStyle: "industrial" },
  dataspike: { id: "dataspike", short: "Даташип",   label: "Даташип / Зонд",           heavy: false, segments: 12, armStyle: "spine" }
});

export const MECHADENDRITE_PRESET_ORDER = Object.freeze([
  "claw", "blade", "ballistic", "optical", "medicae", "plasma", "utility", "dataspike", "harness", "spider"
]);

export const MECHADENDRITE_PRESET_META = Object.freeze({
  ...MECHADENDRITE_PRESETS,
  harness: { id: "harness", short: "Обвязка×4", label: "Серво-обвязка (веер из 4 рук)" },
  spider:  { id: "spider",  short: "Паук×8",    label: "Паучий подвес (4 сверху + 4 ниже пояса)" }
});

const HARNESS_SET = ["claw", "plasma", "utility", "ballistic"];
const SPIDER_SET = ["claw", "plasma", "utility", "ballistic", "blade", "optical", "medicae", "dataspike"];

const PRESET_MATCHERS = [
  { preset: "harness",   re: /servo-?harness|серво-?обвяз/i },
  { preset: "blade",     re: /servo-?talon|серво-?ког|dendrite\s*blade|дендрит\s*лезв|strings\s+of\s+elder\s+sophos|нити\s+старца/i },
  { preset: "claw",      re: /servo-?arm|серво-?рук|manipulator|манипулят/i },
  { preset: "ballistic", re: /ballistic|баллист|turret|турел/i },
  { preset: "optical",   re: /optical|оптическ|cyberleash|киберпривяз|auspex|ауспекс/i },
  { preset: "medicae",   re: /medicae|медиц|narthecium|нартец|injector|инъект/i },
  { preset: "plasma",    re: /plasma\s*cutter|плазменн[а-яё]*\s*резак|fyceline|фуцелин|torch|факел/i },
  { preset: "dataspike", re: /dataspike|даташип|даташп|scribe-?tine|писар|gordii|гордий/i },
  { preset: "utility",   re: /technical|техническ|utility|утилитар|mechatendril|мехатендрил|unctor|унктор/i }
];

const FALLBACK_CYCLE = ["claw", "utility", "optical", "blade", "plasma", "medicae", "ballistic", "dataspike"];

function readExplicitPreset(it) {
  const raw = String(it?.mechPreset || it?.system?.mechPreset || it?.flags?.["warhammer-dbc"]?.mechPreset || "").trim().toLowerCase();
  return (raw === "harness" || raw === "spider" || (raw && MECHADENDRITE_PRESETS[raw])) ? raw : "";
}

/** Возвращает ключ активного пресета («claw»..«spider») для одного механодендрита. */
export function resolveSingleMechadendritePreset(it, fallbackIdx = 0) {
  const explicit = readExplicitPreset(it);
  if (explicit) return explicit;
  const name = String(it?.full || it?.name || it || "");
  const hit = PRESET_MATCHERS.find(m => m.re.test(name));
  if (hit) return hit.preset;
  return FALLBACK_CYCLE[fallbackIdx % FALLBACK_CYCLE.length];
}

/** Определяет до 8 визуальных пресетов (4 верхних + 4 нижних ниже пояса) для установленных механодендритов. */
export function resolveMechadendritePresets(items = []) {
  const out = [];
  let fallbackIdx = 0;
  for (const it of items) {
    const explicit = readExplicitPreset(it);
    const name = String(it?.full || it?.name || it || "");
    const hit = !explicit ? PRESET_MATCHERS.find(m => m.re.test(name)) : null;
    const key = explicit || (hit ? hit.preset : FALLBACK_CYCLE[fallbackIdx++ % FALLBACK_CYCLE.length]);
    if (key === "spider") out.push(...SPIDER_SET);
    else if (key === "harness") out.push(...HARNESS_SET);
    else out.push(key);
    if (out.length >= MAX_MECHADENDRITES) break;
  }
  return out.slice(0, MAX_MECHADENDRITES);
}

const f = (v) => v.toFixed(1);

/** Точка и ортонормированный базис (ux,uy = касательная, nx,ny = нормаль) на кубической кривой Безье. */
function cubicBezierAt(p0, p1, p2, p3, t) {
  const u = 1 - t;
  const x = u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0];
  const y = u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1];
  const dx = 3 * u * u * (p1[0] - p0[0]) + 6 * u * t * (p2[0] - p1[0]) + 3 * t * t * (p3[0] - p2[0]);
  const dy = 3 * u * u * (p1[1] - p0[1]) + 6 * u * t * (p2[1] - p1[1]) + 3 * t * t * (p3[1] - p2[1]);
  const L = Math.hypot(dx, dy) || 1;
  return { x, y, ux: dx / L, uy: dy / L, nx: -dy / L, ny: dx / L };
}

/** Локальная система координат наконечника: (a = вперёд вдоль касательной, o = поперёк). */
function tipProjector(pt, flipSide = 1) {
  return (a, o) => `${f(pt.x + pt.ux * a + pt.nx * o * flipSide)} ${f(pt.y + pt.uy * a + pt.ny * o * flipSide)}`;
}

/** Зубчатое колесо (костная пила Механикус) вокруг центра (cx, cy). */
function sawGearPath(cx, cy, rOuter, rInner, teeth = 10) {
  let d = "";
  const step = (Math.PI * 2) / (teeth * 2);
  for (let i = 0; i < teeth * 2; i++) {
    const r = i % 2 === 0 ? rOuter : rInner;
    const ang = i * step;
    d += `${i === 0 ? "M" : "L"}${f(cx + Math.cos(ang) * r)} ${f(cy + Math.sin(ang) * r)} `;
  }
  return d + "Z";
}

/** Рисует уникальную боевую или инструментальную головку строго по касательной на конце руки. */
function renderHead(preset, pt, flipSide) {
  const P = tipProjector(pt, flipSide);
  const xy = (a, o) => [pt.x + pt.ux * a + pt.nx * o * flipSide, pt.y + pt.uy * a + pt.ny * o * flipSide];
  const xys = (a, o) => xy(a, o).map(f);

  switch (preset) {
    case "claw": {
      const [cx, cy] = xys(0, 0);
      const [rx, ry] = xys(-4, 0);
      return `<g class="bs-mh-head is-claw">`
        + `<path class="bs-mh-body" d="M${P(-9, 10.5)} L${P(5, 12)} L${P(10, 7.5)} L${P(10, -7.5)} L${P(5, -12)} L${P(-9, -10.5)} Z"/>`
        + `<path class="bs-mh-blade" d="M${P(6, 9.5)} L${P(20, 17)} L${P(32, 9)} L${P(26, 4.2)} L${P(18, 9)} L${P(10, 4.5)} Z"/>`
        + `<path class="bs-mh-blade" d="M${P(6, -9.5)} L${P(20, -17)} L${P(32, -9)} L${P(26, -4.2)} L${P(18, -9)} L${P(10, -4.5)} Z"/>`
        + `<path class="bs-mh-detail" d="M${P(17, 9.5)} L${P(24, 5.5)} M${P(17, -9.5)} L${P(24, -5.5)} M${P(-5, 7)} L${P(-5, -7)}"/>`
        + `<circle class="bs-mh-joint" cx="${cx}" cy="${cy}" r="5.6"/>`
        + `<circle class="bs-mh-core" cx="${cx}" cy="${cy}" r="2.3"/>`
        + `<circle class="bs-mh-bolt" cx="${rx}" cy="${ry}" r="1.4"/>`
        + `</g>`;
    }

    case "blade": {
      const [cx, cy] = xys(1, 0);
      return `<g class="bs-mh-head is-blade">`
        + `<path class="bs-mh-body" d="M${P(-8, 8.5)} L${P(5, 10.5)} L${P(11, 0)} L${P(5, -10.5)} L${P(-8, -8.5)} Z"/>`
        + `<path class="bs-mh-blade" d="M${P(5, 8.5)} Q${P(19, 17)} ${P(31, 9.5)} Q${P(20, 10.5)} ${P(9, 4)} Z"/>`
        + `<path class="bs-mh-blade" d="M${P(5, -8.5)} Q${P(19, -17)} ${P(31, -9.5)} Q${P(20, -10.5)} ${P(9, -4)} Z"/>`
        + `<path class="bs-mh-energy" d="M${P(8, 2.2)} L${P(37, 0)} L${P(8, -2.2)} L${P(13, 0)} Z"/>`
        + `<circle class="bs-mh-joint" cx="${cx}" cy="${cy}" r="4.2"/>`
        + `<circle class="bs-mh-core" cx="${cx}" cy="${cy}" r="2.2"/>`
        + `</g>`;
    }

    case "ballistic": {
      const [mx, my] = xys(27, 0);
      const [sx, sy] = xys(5, -9.5);
      return `<g class="bs-mh-head is-ballistic">`
        + `<path class="bs-mh-laser" d="M${P(28, 0)} L${P(48, 0)}"/>`
        + `<path class="bs-mh-body" d="M${P(-9, 7)} L${P(12, 7)} L${P(15, 4)} L${P(26, 4)} L${P(26, -4)} L${P(15, -4)} L${P(12, -7)} L${P(-9, -7)} Z"/>`
        + `<path class="bs-mh-blade" d="M${P(-2, 7)} L${P(3, 13.5)} L${P(10, 13.5)} L${P(8, 7)} Z"/>`
        + `<path class="bs-mh-detail" d="M${P(17, 3.6)} L${P(17, -3.6)} M${P(21, 3.6)} L${P(21, -3.6)} M${P(-5, 3.2)} L${P(9, 3.2)}"/>`
        + `<circle class="bs-mh-joint" cx="${sx}" cy="${sy}" r="3.6"/>`
        + `<circle class="bs-mh-core" cx="${sx}" cy="${sy}" r="1.5"/>`
        + `<circle class="bs-mh-core" cx="${mx}" cy="${my}" r="2.2"/>`
        + `</g>`;
    }

    case "optical": {
      const [lx, ly] = xys(9, 0);
      return `<g class="bs-mh-head is-optical">`
        + `<path class="bs-mh-cone" d="M${P(15, 4.5)} L${P(43, 21)} Q${P(48, 0)} ${P(43, -21)} L${P(15, -4.5)} Z"/>`
        + `<path class="bs-mh-scan-arc" d="M${P(27, 11.5)} Q${P(31, 0)} ${P(27, -11.5)} M${P(36, 16.5)} Q${P(41, 0)} ${P(36, -16.5)}"/>`
        + `<path class="bs-mh-body" d="M${P(-7, 7)} L${P(7, 10.5)} L${P(16, 6.5)} L${P(16, -6.5)} L${P(7, -10.5)} L${P(-7, -7)} Z"/>`
        + `<path class="bs-mh-detail" d="M${P(16, 6.5)} L${P(22, 9.5)} M${P(16, -6.5)} L${P(22, -9.5)}"/>`
        + `<circle class="bs-mh-joint" cx="${lx}" cy="${ly}" r="6.2"/>`
        + `<circle class="bs-mh-core" cx="${lx}" cy="${ly}" r="2.6"/>`
        + `</g>`;
    }

    case "medicae": {
      const [sx, sy] = xy(13, 10.5);
      const [cx, cy] = xys(1, -1);
      return `<g class="bs-mh-head is-medicae">`
        + `<path class="bs-mh-saw-gear" d="${sawGearPath(sx, sy, 8.2, 5.4, 10)}"/>`
        + `<circle class="bs-mh-bolt" cx="${f(sx)}" cy="${f(sy)}" r="2"/>`
        + `<path class="bs-mh-body" d="M${P(-8, 7.5)} L${P(11, 7.5)} L${P(15, 3)} L${P(15, -5.5)} L${P(9, -9)} L${P(-8, -7.5)} Z"/>`
        + `<path class="bs-mh-energy" d="M${P(-3, -5)} L${P(7, -5)} L${P(7, -2.5)} L${P(-3, -2.5)} Z"/>`
        + `<path class="bs-mh-blade" d="M${P(15, -1.5)} L${P(33, -1.5)} M${P(14, -5)} L${P(27, -8.5)} M${P(14, 2)} L${P(25, 3)}"/>`
        + `<circle class="bs-mh-core" cx="${cx}" cy="${cy}" r="2.1"/>`
        + `</g>`;
    }

    case "plasma": {
      const [nx, ny] = xys(24, 0);
      return `<g class="bs-mh-head is-plasma">`
        + `<path class="bs-mh-body" d="M${P(-9, 8)} L${P(12, 9.5)} L${P(21, 6)} L${P(21, -6)} L${P(12, -9.5)} L${P(-9, -8)} Z"/>`
        + `<path class="bs-mh-coil" d="M${P(-3, 6.2)} L${P(-3, -6.2)} M${P(2.5, 6.8)} L${P(2.5, -6.8)} M${P(8, 7)} L${P(8, -7)}"/>`
        + `<path class="bs-mh-detail" d="M${P(20, 6)} L${P(28, 7.5)} M${P(20, -6)} L${P(28, -7.5)}"/>`
        + `<path class="bs-mh-energy" d="M${P(21, 4.8)} Q${P(31, 6.5)} ${P(41, 0)} Q${P(31, -6.5)} ${P(21, -4.8)} Z"/>`
        + `<circle class="bs-mh-core" cx="${nx}" cy="${ny}" r="3.1"/>`
        + `</g>`;
    }

    case "dataspike": {
      const [rx, ry] = xys(22, 0);
      return `<g class="bs-mh-head is-dataspike">`
        + `<circle class="bs-mh-ping-outer" cx="${rx}" cy="${ry}" r="12.5"/>`
        + `<circle class="bs-mh-ring-ping" cx="${rx}" cy="${ry}" r="7.2"/>`
        + `<path class="bs-mh-body" d="M${P(-7, 6)} L${P(8, 7.2)} L${P(14, 2.8)} L${P(14, -2.8)} L${P(8, -7.2)} L${P(-7, -6)} Z"/>`
        + `<path class="bs-mh-detail" d="M${P(9, 7)} L${P(17, 12)} M${P(9, -7)} L${P(17, -12)}"/>`
        + `<path class="bs-mh-energy" d="M${P(13, 2.6)} L${P(39, 0)} L${P(13, -2.6)} Z"/>`
        + `<circle class="bs-mh-core" cx="${rx}" cy="${ry}" r="2.2"/>`
        + `</g>`;
    }

    case "utility":
    default: {
      const [cx, cy] = xys(2, 0);
      return `<g class="bs-mh-head is-utility">`
        + `<path class="bs-mh-body" d="M${P(-8, 8)} L${P(9, 8.8)} L${P(13, 4.5)} L${P(13, -4.5)} L${P(9, -8.8)} L${P(-8, -8)} Z"/>`
        + `<path class="bs-mh-blade" d="M${P(13, 5)} L${P(31, 0)} L${P(13, -5)} Z"/>`
        + `<path class="bs-mh-detail" d="M${P(16, 3.8)} L${P(19, -3.2)} M${P(21.5, 2.4)} L${P(24, -1.9)}"/>`
        + `<path class="bs-mh-blade" d="M${P(2, 8.5)} L${P(10, 15.5)} L${P(18, 13)} L${P(15, 10)} L${P(9.5, 11.8)} L${P(6, 8.5)} Z"/>`
        + `<path class="bs-mh-blade" d="M${P(2, -8.5)} L${P(10, -15.5)} L${P(18, -13)} L${P(15, -10)} L${P(9.5, -11.8)} L${P(6, -8.5)} Z"/>`
        + `<circle class="bs-mh-joint" cx="${cx}" cy="${cy}" r="4.2"/>`
        + `<circle class="bs-mh-core" cx="${cx}" cy="${cy}" r="1.8"/>`
        + `</g>`;
    }
  }
}

/** Генерирует сегмент брони в зависимости от силуэта пресета. */
function segmentPath(style, b, w, len) {
  const P = (a, o) => `${f(b.x + b.ux * a + b.nx * o)} ${f(b.y + b.uy * a + b.ny * o)}`;
  switch (style) {
    case "chevron":
      return `M${P(-len * 1.15, w)} L${P(len * 0.6, w * 0.88)} L${P(len * 1.35, 0)} L${P(len * 0.6, -w * 0.88)} L${P(-len * 1.15, -w)} L${P(-len * 0.35, 0)} Z `;
    case "coaxial":
      return `M${P(-len * 0.65, w * 0.92)} L${P(len * 0.65, w * 0.92)} L${P(len * 0.65, -w * 0.92)} L${P(-len * 0.65, -w * 0.92)} Z `;
    case "spine":
      return `M${P(-len * 0.85, w * 0.55)} L${P(0, w * 1.05)} L${P(len * 0.95, w * 0.45)} L${P(len * 0.95, -w * 0.45)} L${P(0, -w * 1.05)} L${P(-len * 0.85, -w * 0.55)} Z `;
    case "thermal":
      return `M${P(-len, w * 1.05)} L${P(len * 0.85, w * 0.92)} L${P(len, w * 0.55)} L${P(len, -w * 0.55)} L${P(len * 0.85, -w * 0.92)} L${P(-len, -w * 1.05)} Z `;
    default:
      return `M${P(-len, w)} L${P(len, w * 0.82)} L${P(len, -w * 0.82)} L${P(-len, -w)} Z `;
  }
}

/** Рисует один артикулированный механодендрит с профильной бронёй, приводом и уникальной головкой. */
function renderArm(curve, presetId, flipSide, idx, tier, bloomFilterId) {
  const def = MECHADENDRITE_PRESETS[presetId] || MECHADENDRITE_PRESETS.utility;
  const [c0, c1, c2, c3] = curve;
  const segN = tier === "lower" ? Math.min(13, def.segments + 1) : def.segments;
  const baseW = def.heavy ? 8.0 : 6.0;
  const tipW = def.heavy ? 4.4 : 3.2;

  let plates = "";
  let rings = "";
  let extra = "";

  for (let i = 1; i <= segN; i++) {
    const t = i / (segN + 1);
    const b = cubicBezierAt(c0, c1, c2, c3, t);
    const w = baseW - (baseW - tipW) * t;
    const len = def.heavy ? (5.3 - t * 1.3) : (4.3 - t * 1.1);
    plates += segmentPath(def.armStyle, b, w, len);
    if (i === 2 || i === Math.floor(segN / 2) + 1 || i === segN) {
      rings += `<circle class="bs-mh-joint" cx="${f(b.x)}" cy="${f(b.y)}" r="${f(w * 0.78)}"/>`
        + `<circle class="bs-mh-bolt" cx="${f(b.x)}" cy="${f(b.y)}" r="1.6"/>`;
    }
  }

  // Для тяжёлых серво-рук — компактный двухступенчатый гидроцилиндр строго вдоль вогнутой стороны изгиба
  if (def.armStyle === "industrial" && def.heavy) {
    const a1 = cubicBezierAt(c0, c1, c2, c3, 0.14);
    const am = cubicBezierAt(c0, c1, c2, c3, 0.27);
    const a2 = cubicBezierAt(c0, c1, c2, c3, 0.40);
    const midChordX = (a1.x + a2.x) * 0.5;
    const midChordY = (a1.y + a2.y) * 0.5;
    const dot = (midChordX - am.x) * am.nx + (midChordY - am.y) * am.ny;
    const sign = dot >= 0 ? 1 : -1;
    const off = 8.2 * sign;
    const x1 = a1.x + a1.nx * off, y1 = a1.y + a1.ny * off;
    const x2 = a2.x + a2.nx * off, y2 = a2.y + a2.ny * off;
    const xm = x1 + (x2 - x1) * 0.56, ym = y1 + (y2 - y1) * 0.56;
    extra = `<line class="bs-mh-piston-cyl" x1="${f(x1)}" y1="${f(y1)}" x2="${f(xm)}" y2="${f(ym)}"/>`
      + `<line class="bs-mh-piston-rod" x1="${f(xm)}" y1="${f(ym)}" x2="${f(x2)}" y2="${f(y2)}"/>`
      + `<circle class="bs-mh-bolt" cx="${f(x1)}" cy="${f(y1)}" r="1.9"/>`
      + `<circle class="bs-mh-bolt" cx="${f(x2)}" cy="${f(y2)}" r="1.7"/>`;
  } else if (def.armStyle === "thermal") {
    const pts = [0.12, 0.34, 0.58, 0.84].map(t => {
      const b = cubicBezierAt(c0, c1, c2, c3, t);
      const o = 7.2 * flipSide;
      return `${f(b.x + b.nx * o)} ${f(b.y + b.ny * o)}`;
    });
    extra = `<path class="bs-mh-hose" d="M${pts[0]} C${pts[1]} ${pts[2]} ${pts[3]}"/>`;
  }

  const spineD = `M${f(c0[0])} ${f(c0[1])} C${f(c1[0])} ${f(c1[1])} ${f(c2[0])} ${f(c2[1])} ${f(c3[0])} ${f(c3[1])}`;
  const tip = cubicBezierAt(c0, c1, c2, c3, 1);

  return `<g class="bs-mh-arm is-${tier}" data-mech-preset="${def.id}" data-mech-tier="${tier}" data-mech-idx="${idx}">`
    + `<path class="bs-mech-glow" d="${spineD}" filter="url(#${bloomFilterId})"/>`
    + `<path class="bs-mh-cable" d="${spineD}"/>`
    + extra
    + `<path class="bs-mh-plates" d="${plates}"/>`
    + rings
    + renderHead(def.id, tip, flipSide)
    + `</g>`;
}

/**
 * Рендерит до 8 артикулированных механодендритов в паучьем силуэте (4 сверху из плеч + 4 чуть ниже пояса).
 * Возвращает SVG-разметку, список активных пресетов и точку привязки выносной линии (pin).
 */
export function renderMechadendritesSvg(mechItems = [], anchors, { color = "#ff9a3c", bloomFilterId = "soft-bloom" } = {}) {
  const presets = resolveMechadendritePresets(mechItems);
  if (!presets.length) return { svg: "", presets: [], pin: null };

  const [sl, sr] = [anchors.shoulderL, anchors.shoulderR];
  const [skL, skR] = [anchors.skinL || [446, 404], anchors.skinR || [554, 404]];
  // Порты нижних 4 механодендритов — со спины на уровне грудной клетки (нижние рёбра, y ≈ 390..420),
  // образуя единый спинной кибер-ранец техножреца; сами лапы ныряют под руками и раскрываются веером!
  const cY1 = Math.round(skR[1] - 12); // средняя грудная клетка со спины (~392)
  const cY2 = Math.round(skR[1] + 18); // нижняя дуга грудной клетки (~422)
  const cXR = Math.round(skR[0] - 14); // правый край спинного ранца (~540)
  const cXL = Math.round(skL[0] + 14); // левый край спинного ранца (~460)

  // 8 паучьих портов:
  //   0..3 (верхние 4): плечевая Кибер-Мантия (2 высоких по бокам от головы + 2 средних S-дуги)
  //   4..7 (нижние 4):  спинной ранец на уровне грудной клетки (ныряют под предплечьями и раскрываются ниже кистей)
  // Все наконечники, лазеры и конусы скана строго внутри стекла (x ∈ [240..760]), не касаясь медальонов!
  const MOUNTS = [
    // Верхний ярус (4 порта из-за плеч — обе верхние руки на каждой стороне смотрят параллельно в одну сторону наружу!)
    { side: 1,  tier: "upper", c: [[sr[0] - 24, sr[1] - 6],  [sr[0] + 16, sr[1] - 96],  [sr[0] + 74, sr[1] - 108], [sr[0] + 126, sr[1] - 110]] },
    { side: -1, tier: "upper", c: [[sl[0] + 24, sl[1] - 6],  [sl[0] - 16, sl[1] - 96],  [sl[0] - 74, sl[1] - 108], [sl[0] - 126, sl[1] - 110]] },
    { side: 1,  tier: "upper", c: [[sr[0] - 12, sr[1] + 20], [sr[0] + 34, sr[1] - 10],  [sr[0] + 82, sr[1] - 16],  [sr[0] + 132, sr[1] - 18]] },
    { side: -1, tier: "upper", c: [[sl[0] + 12, sl[1] + 20], [sl[0] - 34, sl[1] - 10],  [sl[0] - 82, sl[1] - 16],  [sl[0] - 132, sl[1] - 18]] },
    // Нижний ярус — со спины на уровне грудной клетки, дугой под руками вниз-вбок (4 порта)
    { side: 1,  tier: "lower", c: [[cXR,     cY1], [cXR + 50, cY1 + 88],  [cXR + 112, cY1 + 178], [cXR + 174, cY1 + 206]] },
    { side: -1, tier: "lower", c: [[cXL,     cY1], [cXL - 50, cY1 + 88],  [cXL - 112, cY1 + 178], [cXL - 174, cY1 + 206]] },
    { side: 1,  tier: "lower", c: [[cXR - 4, cY2], [cXR + 52, cY2 + 106], [cXR + 114, cY2 + 216], [cXR + 164, cY2 + 306]] },
    { side: -1, tier: "lower", c: [[cXL + 4, cY2], [cXL - 52, cY2 + 106], [cXL - 114, cY2 + 216], [cXL - 164, cY2 + 306]] }
  ];

  // Верхние заплечные порты Кибер-Мантии
  const rSocket = `<path class="bs-mh-socket" d="M${sr[0] - 32} ${sr[1] - 10} Q${sr[0] - 14} ${sr[1] - 2} ${sr[0] - 10} ${sr[1] + 22}"/>`
    + `<circle class="bs-mh-joint" cx="${sr[0] - 24}" cy="${sr[1] - 6}" r="4.6"/>`
    + `<circle class="bs-mh-core" cx="${sr[0] - 24}" cy="${sr[1] - 6}" r="1.8"/>`
    + (presets.length > 2 ? `<circle class="bs-mh-joint" cx="${sr[0] - 12}" cy="${sr[1] + 22}" r="4.2"/><circle class="bs-mh-core" cx="${sr[0] - 12}" cy="${sr[1] + 22}" r="1.6"/>` : "");

  const lSocket = presets.length > 1
    ? `<path class="bs-mh-socket" d="M${sl[0] + 32} ${sl[1] - 10} Q${sl[0] + 14} ${sl[1] - 2} ${sl[0] + 10} ${sl[1] + 22}"/>`
      + `<circle class="bs-mh-joint" cx="${sl[0] + 24}" cy="${sl[1] - 6}" r="4.6"/>`
      + `<circle class="bs-mh-core" cx="${sl[0] + 24}" cy="${sl[1] - 6}" r="1.8"/>`
      + (presets.length > 3 ? `<circle class="bs-mh-joint" cx="${sl[0] + 12}" cy="${sl[1] + 22}" r="4.2"/><circle class="bs-mh-core" cx="${sl[0] + 12}" cy="${sl[1] + 22}" r="1.6"/>` : "")
    : "";

  // Спинной грудной ранец (единый хребет с плечевой Кибер-Мантией при 5–8 механодендритах)
  let dorsalSocket = "";
  if (presets.length > 4) {
    dorsalSocket += `<path class="bs-mh-socket" d="M${cXL} ${cY1} Q500 ${cY1 + 8} ${cXR} ${cY1}"/>`
      + `<line class="bs-mh-socket" x1="500" y1="${sr[1] + 12}" x2="500" y2="${cY2}"/>`
      + `<circle class="bs-mh-joint" cx="${cXR}" cy="${cY1}" r="4.4"/>`
      + `<circle class="bs-mh-core" cx="${cXR}" cy="${cY1}" r="1.7"/>`;
    if (presets.length > 5) {
      dorsalSocket += `<circle class="bs-mh-joint" cx="${cXL}" cy="${cY1}" r="4.4"/>`
        + `<circle class="bs-mh-core" cx="${cXL}" cy="${cY1}" r="1.7"/>`;
    }
    if (presets.length > 6) {
      dorsalSocket += `<path class="bs-mh-socket" d="M${cXR} ${cY1} L${cXR - 4} ${cY2}"/>`
        + `<circle class="bs-mh-joint" cx="${cXR - 4}" cy="${cY2}" r="4.2"/>`
        + `<circle class="bs-mh-core" cx="${cXR - 4}" cy="${cY2}" r="1.6"/>`;
    }
    if (presets.length > 7) {
      dorsalSocket += `<path class="bs-mh-socket" d="M${cXL} ${cY1} L${cXL + 4} ${cY2}"/>`
        + `<circle class="bs-mh-joint" cx="${cXL + 4}" cy="${cY2}" r="4.2"/>`
        + `<circle class="bs-mh-core" cx="${cXL + 4}" cy="${cY2}" r="1.6"/>`;
    }
  }

  let svg = `<g class="bs-aug-mech" data-aug-locus="mechadendrite" style="--c:${color}">` + rSocket + lSocket + dorsalSocket;
  for (let i = 0; i < presets.length; i++) {
    const m = MOUNTS[i];
    svg += renderArm(m.c, presets[i], m.side, i, m.tier, bloomFilterId);
  }
  svg += `</g>`;

  // Якорь выносной линии — на основном сочленении первого верхнего механодендрита
  const p = cubicBezierAt(MOUNTS[0].c[0], MOUNTS[0].c[1], MOUNTS[0].c[2], MOUNTS[0].c[3], 0.45);
  return { svg, presets, pin: [Math.round(p.x), Math.round(p.y)] };
}
