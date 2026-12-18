// module/constants/body-map.mjs
// ════════════════════════════════════════════════════════════════════════
//  Медицинский когитатор — вкладка «ТЕЛО».
//  • classifyImplant()  — авто-привязка импланта к части тела по названию.
//  • buildBodyState()   — сводит импланты в состояние регионов/оверлеев.
//                         аугметикой красятся цветом КАТЕГОРИИ импланта.
//  • buildEcg()         — кардиограмма, зависящая от текущих Ран.
//  Механику эта модель НЕ трогает — только визуализирует (3D-рендер в
//  module/sheets/bioscan.mjs).
// ════════════════════════════════════════════════════════════════════════

// ── Ключевые слова → тип импланта (ru + en) ─────────────────────────────────
const IMPLANT_KINDS = [
  { kind: "arm",
    re: /servo-?manipulator|серво-?манипулятор/i },
  { kind: "skeleton",
    re: /efm\s*circuit|эфм\s*цеп/i },
  { kind: "mechadendrite",
    re: /servo-?arm|серво-?рук|servo-?talon|серво-?ког|servo-?harness|серво-?обвяз|mechadendr|механодендр|мехадендр|dendrite\s*blade|дендрит\s*лезв|mechatendril|мехатендрил|fyceline|фуцелин|plasma\s*cutter|плазменн[а-яё]*\s*резак|манипул(?!юс)|dataspike|даташип|даташп|scribe-tine|писар|prehensile|цепк|unctor\s*cognis|унктор\s*когнис|cyberleash|киберпривяз|strings\s+of\s+elder\s+sophos|нити\s+старца\s+софос|pseudogenetor|псевдогенетор/i },
  { kind: "eye",
    re: /\beye\b|глаз|(?<![а-яё])око(?![а-яё])|ocular|окуляр|visor|визор|ranger visor|auspex|ауспекс|target focus|прицельн/i },
  { kind: "cranial",
    re: /cranial|черепн|cortical|кортикал|cerebr|мозж|mind|мысл|разум|memoranc|меморанс|\bmiu\b|миу|neuro|нейро|crown|корон|skull|череп|infoslave|инфораб|marshal|маршал|volitor|волитор|circuitry|цепи|catechism|катехиз|noospher|ноосфер|logic|логик|logis|логис|hearing|слух|\bears?\b|уш(и|ей)|noise\s*reductor|шумов[а-яё]*\s*редуктор|pain\s*ward|болеогражд|pain\s*conduction|болепровод|pain\s*sensor|сенсор\s*боли|emotion|эмоц|enhanced\s*reflex|ускоренн[а-яё]*\s*рефлекс|aggression\s*module|модуль\s*агресс|lex\s*inviolate|лекс\s*(инвиолат|неприкоснов)|scrapcode|скрапкод|thrall\s+of\s+stone|тралл\s+камн|cog\s*occultaris|шестерн[а-яё]*\s*оккультар|hasta\s*numerica|гаста\s*нумерик|repository\s+of\s+moravec|репозитор[а-яё]*\s*моравек|mental\s*citadel|ментальн[а-яё]*\s*цитадел|memory\s*leech|паразит\s*памят|echo\s*parasite|эхо-?паразит|sensory\s*crest|сенсорн[а-яё]*\s*гребен|tendril\s*hair|симбиотическ[а-яё]*\s*волос|flock\s*channel|стайн[а-яё]*\s*канал|psi-?(booster|amplifier)|пси-?усилител|psyber|псайбер|null-?inhibitor|нуль-?ингибитор|null\s*parasite|нуль-?паразит|sanction|санкцион|primaris\s*circuit|примарис\s*цеп|interface\s*port|интерфейсн[а-яё]*\s*порт|genome\s*archive|геномн[а-яё]*\s*архив|chrono\s*worm|хроно-?паразит|hallucinogen\s*worm|addiction\s*worm|assassin\s*worm|паразит-(убийц|галлюцинатор)|паразит\s*зависимост|binary\s*cortex|бинарн[а-яё]*\s*кор|thrallnet|траллсет|retribution\s*code|код\s*возмезди|mnemonic|мнемоническ|inload\s*spike|загрузочн[а-яё]*\s*шип/i },
  { kind: "heart",
    re: /heart|сердц|autosangu|автосангв|potentia|потенциа|living\s*blood|живая\s*кровь|blood\s*brother|кровян[а-яё]*\s*брат|agony\s*pump|насос\s*страдан|adrenal|адреналин|metabolic\s*engine|метаболическ[а-яё]*\s*двигател|sanctus\s*canister|канистр[а-яё]*\s*санктус|autosimulacra|автосимулякр|gordii|гордий|manipulus\s*motive|мотивн[а-яё]*\s*банк|flesh\s*furnace|печь\s*плот|infernia\s*coil|катушк[а-яё]*\s*инферн|solar\s*converter|солнечн[а-яё]*\s*конвертер|cold\s*fusion|холодного\s*синтез|rad\s*furnace|рад\s*печ|living\s*bioreactor|жив[а-яё]*\s*биореактор|luminen|люмин[а-яё]*\s*конденсатор/i },
  { kind: "respirator",
    re: /respirator|респират|breath|дыхан|воздух|противогаз|маск|rebreath|scent|нюх|vox-?bead|вокс-?бусин|sonic\s*shrieker|звуков[а-яё]*\s*крикун|dragon\s*tongue|дракон[а-яё]*\s*язык|tongue\s*worm|симбиот-?переводчик|voice\s*resonator|резонатор\s*голос|multivoice|мультиголос|infrasonic|инфразвуков|beak|клюв|beta-?wave|бета-?волн|гортань|вокс-?реш[её]тк/i },
  { kind: "lung",
    re: /lung|лёгк|легк/i },
  { kind: "arm",
    re: /\barm\b|рук(а|у|и|е)|weapon brace|оружейн[а-яё]* зажим|iron fist|железн[а-яё]* кулак|blade tine|когт.?-?лезв|neural\s*tine|нейральн[а-яё]*\s*когт|monoclaw|монокогт|blade\s+of\s+elder\s+samael|клинок\s+старца\s+самуил|ferric\s*lure|ферромагнитн[а-яё]*\s*имплант|manip(?!ul)|iron hand/i },
  { kind: "leg",
    re: /\bleg\b|нога|ноги|ногу|ноге|tracked|гусениц|digitigrad|дигитигр|all-?terrain|вездеход|talon|коготь птер|птераксии|arachnid|арахнид|serpentine|серпентин|repulsor|репульсор/i },
  { kind: "skeleton",
    re: /skeletal|скелет|petrifaction|petrif|укреплен|spined|шипаст|reinforced skel|усиленн[а-яё]* скелет|flexible skel|гибк[а-яё]* скелет|joint reconfig|реконфиг сустав|\bbone\b|кост(ь|и|ей|ный)|adamant|адамант|sicarian efm|сикарианск|muscle|мышц|мышеч|myokinetic|миокинет|ossified|окостенел|aether\s*veins|эфирн[а-яё]*\s*жил|auramite|аурамит|gyroscopic|гироскоп|maglev|маглев/i },
  { kind: "skin",
    re: /subdermal|подкожн|voidskin|пустотн[а-яё]* кож|synthmusc|синтемускул|\bdermal\b|slime skin|слизист[а-яё]* кож|scale skin|чешу|skin mite|кожн[а-яё]* параз|membrane|мембран|reconstructor|реконструктор|skin\b|кож(а|и|у|е|н)|hide\b|шкур|feather|перь|ink\s*parasite|живая\s*татуиров|shadow\s*shroud|покров\s*теней|shadow\s*symbiote|тенев[а-яё]*\s*симбиот|glow\s*symbiote|жив[а-яё]*\s*фонар|living\s*armor|жив[а-яё]*\s*доспех|electro-?graft|электро-?имплант|electoo|электу|pheromone|феромон/i },
  { kind: "torso",
    re: /carapace|панцирь|war plate|латы|mantle|мантия|rib|рёбр|ребр|torso|торс|тулов|\bbody\b|тело|internal|внутрен|bio-monitor|биомонитор|gastral|гастрал|sucroregul|сахарорег|waste proc|обработк[а-яё]* отход|wing|крыл|scapuli|скапули|abeyant|абейянт|manus\s*poenae|манус\s*поэнаэ|fabrication\s*module|модуль\s*фабрикац|servo-?shunt|серво-?шунт|tertia\s*interface|терция\s*интерфейс|refractor|рефрактор|omnion|омнион|excursion\s*field|прогулочн[а-яё]*\s*пол|cage\s+of\s+elder|клеть\s+старца|protector\s*servomatrix|сервоматрица\s*протектор|secutarii|секутарии|maw-?bag|брюхо|stomach|желуд|kidney|почк|gland|желез|enzyme\s*vat|ферментн[а-яё]*\s*чан|swarm\s*colony|роевая\s*колон|somatic\s*arsenal|соматическ[а-яё]*\s*арсенал|bio-?forge|био-?кузн|bio-?smelter|био-?плавильн|flesh\s*sculptor|скульптор\s*плот|biotic\s*resonator|биотическ[а-яё]*\s*резонатор|electric\s*arc|электрическ[а-яё]*\s*дуг|energeia|энергейя|aspergillum|аспергилл|cybernetica\s*cortex|кибернетическ[а-яё]*\s*кор/i },
];

const FULLBODY_RE = /всё тело|все тело|полностью|whole body|full body|all body|crux\s*mechanicus|крукс\s*механикус|bionics\s+of\s+veneration|бионик[а-яё]*\s+почтени/i;
const FULLBODY_CHASSIS_RE = /^(?:hominis|engineseer|explorator|factor|lexmechanic|artisan|dominus|reductor|xenarite|maximus|хоминис|технопровидец|эксплоратор|фактор|лексмеханик|ремесленник|доминус|редуктор|ксенарит|максимус)(?:\s*\/|\s*$)/i;
const EXTRA_ARMS_RE = /iron fist|железн[а-яё]* кулак|multiple arms|дополнительн[а-яё]* конечн/i;

/** Возвращает {kind} для импланта или null, если не удалось локализовать. */
export function classifyImplant(name = "", installed = "", category = "") {
  const cleanName = String(name || "").trim();
  const hay = `${cleanName} ${installed}`.toLowerCase();
  if (FULLBODY_RE.test(hay) || FULLBODY_CHASSIS_RE.test(cleanName)) return { kind: "fullbody" };
  if (String(category || "").toLowerCase() === "mechadendrite") return { kind: "mechadendrite" };
  for (const def of IMPLANT_KINDS) if (def.re.test(hay)) return { kind: def.kind };
  return null;
}

// ── Цвета категорий (совпадают с реестром аугметики) ────────────────────────
const CAT_COLORS = {
  mechanicus:   "#ff9a3c",
  mechEnergy:   "#ff9a3c",   // семейство Механикус — единый янтарь
  mechFocus:    "#ff9a3c",
  mechOther:    "#ff9a3c",
  mechadendrite:"#ff9a3c",
  bionic:       "#4dd2ff",
  cybernetic:   "#7fe0a8",
  psybernetic:  "#c06fff",
  archeotech:   "#ffd24d",
  skitarii:     "#ff6b3c",
  bioimplant:   "#ff5a8a",   // биоимпланты Друкхари
  necrodermal:  "#4dff9a",   // гробничная кибернетика Некрокузнеца — некронская зелень
};
export function implantCatColor(cat) { return CAT_COLORS[cat] || "#7fe0a8"; }

/** Пол задаёт силуэт тела; «Другое» использует мужской как нейтральный. */
export const BODY_TYPES = { male: "Мужской", female: "Женский", other: "Другое" };

/**
 * Сводит импланты в состояние фигуры.
 * @param {Array} implants  [{name, installed, category, side?}]  side: "left"|"right"
 */
export function buildBodyState(implants = []) {
  const regions = { head: "flesh", torso: "flesh", armL: "flesh", armR: "flesh", legL: "flesh", legR: "flesh" };
  const overlays = { eyeL: null, eyeR: null, cranial: null, heart: null, lungs: null, respirator: null, skeleton: null, skin: null, spine: false, armored: false };
  let mechadendrites = 0, extraArms = 0;
  let armAuto = "right", legAuto = "right", eyeAuto = "right";
  const placed = new Map(); // implant.id || index -> {locus, cat, name}
  const cats = new Set();   // категории, присутствующие на фигуре
  const slots = [];         // по-имплантный список для визуала: {name, kind, cat, side}

  const pick = (imp, base) => {
    let side = imp.side;
    if (side !== "left" && side !== "right") {
      if (base === "arm") { side = armAuto; armAuto = armAuto === "right" ? "left" : "right"; }
      else if (base === "leg") { side = legAuto; legAuto = legAuto === "right" ? "left" : "right"; }
      else { side = eyeAuto; eyeAuto = eyeAuto === "right" ? "left" : "right"; }
    }
    return side;
  };

  for (let idx = 0; idx < implants.length; idx++) {
    const imp = implants[idx];
    const c = classifyImplant(imp.name, imp.installed, imp.category) || { kind: "other" };
    const cat = imp.category || "cybernetic";
    let locus = "", side = null;
    if (EXTRA_ARMS_RE.test(`${imp.name || ""} ${imp.installed || ""}`)) {
      extraArms++;
    }
    switch (c.kind) {
      case "fullbody":
        for (const r of Object.keys(regions)) if (regions[r] === "flesh") regions[r] = cat;
        overlays.armored = true; locus = "всё тело"; break;
      case "arm": { side = pick(imp, "arm"); const reg = side === "right" ? "armR" : "armL"; regions[reg] = cat; locus = side === "right" ? "прав. рука" : "лев. рука"; break; }
      case "leg": { side = pick(imp, "leg"); const reg = side === "right" ? "legR" : "legL"; regions[reg] = cat; locus = side === "right" ? "прав. нога" : "лев. нога"; break; }
      case "eye": { side = pick(imp, "eye"); if (side === "right") overlays.eyeR = cat; else overlays.eyeL = cat; locus = side === "right" ? "прав. глаз" : "лев. глаз"; break; }
      case "cranial": overlays.cranial = cat; locus = "череп"; break;
      case "heart":   overlays.heart = cat;   locus = "сердце"; break;
      case "lung":       overlays.lungs = cat;      locus = "лёгкие"; break;
      case "respirator": overlays.respirator = cat; locus = "дыхание"; break;
      case "torso":    if (regions.torso === "flesh") regions.torso = cat; locus = "торс"; break;
      case "skeleton": overlays.skeleton = cat; locus = "скелет"; break;
      case "skin":     overlays.skin = cat;     locus = "кожа";   break;
      case "mechadendrite": mechadendrites++; overlays.spine = true; locus = "механодендрит"; break;
      default: locus = "прочее"; break;
    }
    if (locus) {
      const placedKey = imp.id ?? imp._id ?? `${imp.name || "imp"}#${idx}`;
      placed.set(placedKey, { locus, cat, name: imp.name });
      cats.add(cat);
      slots.push({ name: imp.name, kind: c.kind, cat, side });
    }
  }
  mechadendrites = Math.min(mechadendrites, 8);
  return { regions, overlays, mechadendrites, extraArms, placed, cats: [...cats], slots };
}

// ════════════════════════════════════════════════════════════════════════
//  СОСТОЯНИЕ РАН И КАРДИОГРАММА
// ════════════════════════════════════════════════════════════════════════

// Ступени состояния по доле оставшихся Ран. Ключи совпадают с классами
// ecg--* в actor-body.css и с палитрой WOUND_COLOR в боевом HUD.
const WOUND_STAGES = [
  { key: "healthy",  min: 0.66, label: "СТАБИЛЕН",     bpm: [64, 78] },
  { key: "wounded",  min: 0.34, label: "РАНЕН",        bpm: [86, 104] },
  { key: "nearcrit", min: 0.01, label: "КРИТИЧЕСКИЙ",  bpm: [118, 142] },
  { key: "critical", min: -99,  label: "ПРИ СМЕРТИ",   bpm: [150, 176] }
];

/**
 * Состояние по Ранам: ключ ступени, значения и доля.
 * @param {object} system  system актора-персонажа
 */
export function woundStatus(system = {}) {
  const w    = system.wounds || {};
  const max  = Math.max(0, Number(w.max) || 0);
  const val  = Math.max(0, Number(w.value) || 0);
  const crit = Math.max(0, Number(w.critical) || 0);
  const frac = max > 0 ? val / max : 0;
  const st   = WOUND_STAGES.find(s => frac >= s.min) || WOUND_STAGES.at(-1);
  return {
    key: crit > 0 && st.key === "healthy" ? "wounded" : st.key,
    label: st.label, value: val, max, crit,
    pct: max > 0 ? Math.round(frac * 100) : 0,
    bpm: st.bpm
  };
}

/**
 * Кардиограмма для вкладки «ТЕЛО»: путь волны в системе координат 300×80.
 * Чем хуже состояние, тем чаще и рванее комплексы; смерть — ровная линия.
 * @param {object} system    system актора
 * @param {boolean} deceased констатирована ли смерть
 */
export function buildEcg(system = {}, deceased = false) {
  const ws = woundStatus(system);
  const MID = 40, W = 300;

  if (deceased || ws.max === 0 || ws.value <= 0) {
    return {
      key: "dead", label: deceased ? "СМЕРТЬ КОНСТАТИРОВАНА" : "НЕТ СИГНАЛА",
      dead: true, deceased: Boolean(deceased), path: `M0 ${MID} L${W} ${MID}`,
      value: ws.value, max: ws.max, pct: ws.pct, crit: ws.crit, bpm: 0
    };
  }

  const beats = { healthy: 3, wounded: 4, nearcrit: 5, critical: 6 }[ws.key] || 3;
  const amp   = { healthy: 1, wounded: 0.92, nearcrit: 0.8, critical: 0.6 }[ws.key] || 1;
  const step  = W / beats;

  let d = `M0 ${MID}`;
  for (let i = 0; i < beats; i++) {
    const x = i * step;
    const P = (dx, dy) => `L${(x + dx).toFixed(1)} ${(MID - dy * amp).toFixed(1)}`;
    d += ` ${P(step * 0.10, 0)}`            // изолиния
       + ` ${P(step * 0.16, 5)}`            // зубец P
       + ` ${P(step * 0.22, 0)}`
       + ` ${P(step * 0.30, -7)}`           // Q
       + ` ${P(step * 0.36, 30)}`           // R — основной пик
       + ` ${P(step * 0.42, -12)}`          // S
       + ` ${P(step * 0.50, 0)}`
       + ` ${P(step * 0.64, 9)}`            // зубец T
       + ` ${P(step * 0.74, 0)}`
       + ` ${P(step * 1.00, 0)}`;
  }

  const [lo, hi] = ws.bpm;
  return {
    key: ws.key, label: ws.label, dead: false, deceased: false, path: d,
    value: ws.value, max: ws.max, pct: ws.pct, crit: ws.crit,
    bpm: Math.round(hi - (hi - lo) * (ws.pct / 100))
  };
}
