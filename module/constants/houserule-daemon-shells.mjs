// module/constants/houserule-daemon-shells.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Хоумрул «Демонические Оболочки» (Warhammer DBC).
//  27 демонических оболочек (23 базовые + 4 посвящённых варианта Дробителя Душ),
//  74 профиля орудий техники (без коллизий с базовым VEHICLE_WEAPONS) и
//  2 позиции оснащения (Медные Руны Кхорна, Спонсонные Болтеры).
//  Чистый Node-безопасный модуль; тексты без HTML-тегов.
// ════════════════════════════════════════════════════════════════════════════

const IMG = "systems/warhammer-dbc/assets/actor-icons/vehicle.svg";
const HR_BOOK = "houserules";
const HR_KEY = "daemonShells";
const HR_SOURCE = "Хоумрул: Демонические Оболочки";

const W_FOLDER = ["Хоумрулы", "Демонические Оболочки"];
const F_SLAANESH  = ["Хоумрулы", "Оболочки Слаанеш"];
const F_NURGLE    = ["Хоумрулы", "Оболочки Нургла"];
const F_KHORNE    = ["Хоумрулы", "Оболочки Кхорна"];
const F_TZEENTCH  = ["Хоумрулы", "Оболочки Тзинча"];
const F_UNDIVIDED = ["Хоумрулы", "Оболочки Неделимого"];

// ── Парсеры профилей орудий (идентичны формату VEHICLE_WEAPONS) ──────────────

const PKEY = {
  "Anti-Air": "antiAir",
  "Anti–Air": "antiAir",
  "Arcing": "arcing",
  "Bane": "bane",
  "Blast": "blast",
  "Challenge": "challenge",
  "Change": "change",
  "Concussive": "concussive",
  "Corrosive": "corrosive",
  "Crippling": "crippling",
  "Crunch": "crunch",
  "Devastating": "devastating",
  "Dreaming": "dreaming",
  "Extreme": "extreme",
  "Felling": "felling",
  "Flame": "flame",
  "Flexible": "flexible",
  "Flush": "flush",
  "Force": "force",
  "Hallucinogenic": "hallucinogenic",
  "Hefty": "hefty",
  "Imprecise": "imprecise",
  "Inaccurate": "inaccurate",
  "Independent": "independent",
  "Linger": "linger",
  "Melta": "melta",
  "Mighty": "mighty",
  "Ordnance": "ordnance",
  "Overheats": "overheats",
  "Piercing": "piercing",
  "Power Field": "powerField",
  "Precise": "precise",
  "Primitive": "primitive",
  "Proven": "proven",
  "Quad": "quad",
  "Razor Sharp": "razorSharp",
  "Recharge": "recharge",
  "Reinforced": "reinforced",
  "Reliable": "reliable",
  "Spray": "spray",
  "Storm": "storm",
  "Tearing": "tearing",
  "Toxic": "toxic",
  "Twin-Linked": "twinLinked",
  "Twin–Linked": "twinLinked",
  "Warp Weapon": "warpWeapon",
  "Wrecker": "wrecker",
  "Wrecked": "wrecker"
};

function splitTopLevelCommas(str) {
  const out = [];
  let cur = "";
  let depth = 0;
  for (const ch of String(str || "")) {
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    if (ch === "," && depth === 0) {
      if (cur.trim()) out.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

function parseProps(str) {
  const weaponProps = [];
  const notes = [];
  if (!str) return { weaponProps, notes };
  for (const raw of splitTopLevelCommas(str)) {
    const m = raw.match(/^(.+?)\s*\(([^)]+)\)\s*$/);
    const name = (m ? m[1] : raw).trim().replace(/[–—]/g, "-");
    const rating = m ? m[2].trim() : null;
    const key = PKEY[name];
    if (!key) {
      notes.push(raw);
      continue;
    }
    if (rating == null) {
      weaponProps.push({ key });
      continue;
    }
    // Составной рейтинг вида «Toxic (2d10, 4)»: число — рейтинг теста, формула — в памятку.
    if (key === "toxic" && rating.includes(",")) {
      const parts = rating.split(",").map(s => s.trim());
      const dicePart = parts.find(p => /d\d+/i.test(p)) || "";
      const numPart = parts.find(p => /^-?\d+$/.test(p));
      weaponProps.push(numPart != null ? { key, rating: parseInt(numPart, 10) } : { key });
      notes.push(`Toxic (${rating})${dicePart ? `: урон отравления ${dicePart}` : ""}`);
      continue;
    }
    // Flame принимает формулу урона Горения как строковый рейтинг (ratingDice: true).
    if (key === "flame" && /^\d+d\d+(?:[+-]\d+)?$/i.test(rating)) {
      weaponProps.push({ key, rating });
      continue;
    }
    if (/^-?\d+$/.test(rating)) {
      weaponProps.push({ key, rating: parseInt(rating, 10) });
    } else {
      weaponProps.push({ key });
      notes.push(`${name} (${rating})`);
    }
  }
  return { weaponProps, notes };
}

function rofParse(s) {
  const part = (x) => {
    const t = (x || "").trim();
    if (t === "S") return 1;
    if (t === "" || t === "–" || t === "-" || t === "—") return 0;
    return parseInt(t, 10) || 0;
  };
  const [a, b, c] = String(s || "").split("/");
  return { rof_single: part(a), rof_semi: part(b), rof_full: part(c) };
}

function dmgFormula(d) {
  if (!d) return "";
  const m = String(d).match(/^\d+d\d+(?:[+-]\d+)*|^\d+/);
  return m ? m[0] : "";
}

function dtParse(dmg) {
  const s = String(dmg || "");
  if (/\bR\b/.test(s)) return "rending";
  if (/\bC\b/.test(s)) return "chemical";
  if (/\bX\b/.test(s)) return "blast";
  if (/\bE\b|E\(/.test(s)) return "energy";
  if (/\bI\b|I\(/.test(s)) return "impact";
  return "impact";
}

function dsParse(dmg) {
  const m = String(dmg || "").match(/\((Cr|Fr|El|Fl|Ls|Tx)\)/);
  return m ? m[1] : "";
}

function clipParse(c) {
  const s = String(c ?? "").trim();
  if (s === "") return { mag: 0, note: "" };
  if (s === "∞") return { mag: 0, note: "Боезапас: ∞ (демоническое питание)" };
  if (s.includes("/")) {
    const [a, b] = s.split("/").map(x => x.trim());
    return { mag: parseInt(a, 10) || 0, note: b ? `Боезапас в укладке: ${b}` : "" };
  }
  return { mag: parseInt(s, 10) || 0, note: "" };
}

function DW(name, o) {
  const { weaponProps, notes } = parseProps(o.props || "");
  const clip = clipParse(o.clip);
  if (clip.note) notes.push(clip.note);
  if (o.reach) notes.push(`Досягаемость: ${o.reach}`);
  if (o.form) notes.push(`Тип: ${o.form}`);
  if (o.note) notes.push(o.note);
  const special = notes.join(". ");
  const desc = o.desc || (special ? `${name}. ${special}` : `${name} — вооружение демонических оболочек Хаоса.`);
  return {
    name,
    type: "weapon",
    img: IMG,
    folder: W_FOLDER,
    system: {
      book: HR_BOOK,
      source: HR_SOURCE,
      houserule: HR_KEY,
      weaponClass: o.cls || "heavy",
      weaponType: o.type || "exotic",
      range: o.rng ?? 0,
      ...rofParse(o.rof || ""),
      damage: dmgFormula(o.dmg || ""),
      damageType: o.dmgType || dtParse(o.dmg || ""),
      damageSubtype: o.dmgSubtype ?? dsParse(o.dmg || ""),
      penetration: o.pen ?? 0,
      magazineCur: clip.mag,
      magazineMax: clip.mag,
      reload: o.rld || "",
      quality: "common",
      availability: o.r ?? 0,
      weight: 0,
      rangeBands: [],
      description: desc,
      special,
      notes: "",
      weaponProps,
      attackBonus: 0,
      balance: o.bl ?? 0,
      vehicleMount: { isMounted: true, mount: o.mount || "hull", reloads: 10 }
    }
  };
}

// ════════════════════════════════════════════════════════════════════════════
//  1. ОРУДИЯ ДЕМОНИЧЕСКИХ ОБОЛОЧЕК (74 профиля)
// ════════════════════════════════════════════════════════════════════════════

export const HR_DAEMON_SHELL_WEAPONS = [
  // ── 12 общих/имперско-хаоситских вариантов (увеличенная дальность / ∞ БК) ──
  DW("Kick (Daemon Shell) / Пинок (Оболочка)", {
    r: 0, cls: "melee", type: "primitive", rng: 2, rof: "–/–/–",
    dmg: "1d10+13 R", pen: 0, clip: 0, rld: "–", bl: -2, reach: "0–2",
    props: "Reinforced",
    desc: "Атака составными ногами демонических оболочек Слаанеш (Квестор, Поработитель)."
  }),
  DW("Lascannon (Daemon Shell) / Лазпушка (Оболочка)", {
    r: 3, type: "laser", rng: 600, rof: "S/–/–",
    dmg: "5d10+10 E(Ls)", pen: 10, clip: "∞", rld: "–",
    props: "Proven (3)",
    desc: "Демоническая модификация лазпушки с удвоенной дальностью (600 м) и бесконечным боезапасом (Квестор, Поработитель, Огненный Лорд)."
  }),
  DW("Heavy Flamer (Daemon Shell) / Тяжёлый Огнемёт (Оболочка)", {
    r: 0, type: "flame", rng: 60, rof: "S/–/–",
    dmg: "1d10+12 E(Fl)", pen: 6, clip: "∞", rld: "–",
    props: "Flame, Spray, Linger (1d5)",
    desc: "Демоническая модификация тяжёлого огнемёта с удвоенной дальностью (60 м) и бесконечным боезапасом (Квестор, Поработитель)."
  }),
  DW("Multilaser (Daemon Shell) / Мультилазер (Оболочка)", {
    r: 1, type: "laser", rng: 300, rof: "–/–/5",
    dmg: "2d10+10 E(Ls)", pen: 2, clip: "∞", rld: "–",
    props: "Reliable",
    desc: "Демоническая модификация мультилазера с удвоенной дальностью (300 м) и бесконечным питанием (Квестор, Поработитель)."
  }),
  DW("Missile Launcher (Daemon Shell) / Ракетная Установка (Оболочка)", {
    r: 1, type: "launcher", rng: 600, rof: "S/–/–",
    dmg: "", dmgType: "blast", pen: 0, clip: "∞", rld: "–",
    props: "Reliable",
    note: "Стреляет ракетами (профиль и пробитие † по типу ракеты).",
    desc: "Демоническая ракетная установка с удвоенной дальностью (600 м) и бесконечной генерацией ракет (Квестор, Поработитель)."
  }),
  DW("Autocannon (Daemon Shell) / Автопушка (Оболочка)", {
    r: 2, type: "solid", rng: 600, rof: "S/3/–",
    dmg: "3d10+8 I", pen: 6, clip: "∞", rld: "–",
    props: "Reliable",
    desc: "Демоническая модификация автопушки с удвоенной дальностью (600 м) и бесконечным боезапасом (Квестор, Поработитель)."
  }),
  DW("Twin-Linked Blastmaster (Daemon Shell) / Спаренный Бластмастер (Оболочка)", {
    r: 5, type: "exotic", rng: 500, rof: "S/2/–",
    dmg: "1d10+12 X", pen: 6, clip: "∞", rld: "–",
    props: "Devastating (2), Storm (2), Twin-Linked",
    note: "Альт. режим: 300 м · S/–/– · 3d10+10 X · Pen 8 · Blast (4), Devastating (2), Twin-Linked.",
    desc: "Спаренный звуковой бластмастер, встроенный в голову Поработителя Слаанеш; имеет два режима частоты."
  }),
  DW("Demolisher Cannon (Daemon Shell) / Пушка Разрушитель (Оболочка)", {
    r: 2, type: "solid", rng: 100, rof: "S/–/–",
    dmg: "4d10+20 X", pen: 10, clip: "∞", rld: "–",
    props: "Concussive (3), Blast (10), Ordnance, Wrecker (3)",
    desc: "Демоническая модификация осадной пушки «Разрушитель» (100 м, ∞) для Чумной Башни Нургла."
  }),
  DW("Hades Gatling Cannon (Daemon Shell) / Гатлинг-Пушка Аид (Оболочка)", {
    r: 4, type: "solid", rng: 500, rof: "–/–/5",
    dmg: "2d10+6 I", pen: 6, clip: "∞", rld: "–",
    props: "Storm (3)",
    note: "Цели длинной очереди этой пушки и все персонажи в пределах 5 м от них должны пройти тест на Подавление −20. На Владыке Битв: R5.",
    desc: "Тяжёлая демоническая гатлинг-пушка «Аид» с дальностью 500 м (Вестник Смерти, Владыка Битв)."
  }),
  DW("Pincer Claw (Soul Grinder) / Клешня (Дробитель Душ)", {
    r: 0, cls: "melee", type: "power", rng: 5, rof: "–/–/–",
    dmg: "3d10+18 I(Cr)", pen: 4, clip: 0, rld: "–", bl: -1, reach: "2–5",
    props: "Crunch, Imprecise, Reinforced",
    desc: "Гигантские механические клешни Дробителя Душ и всех его посвящённых вариантов."
  }),
  DW("Battle Cannon (Daemon Shell) / Боевая Пушка (Оболочка)", {
    r: 3, type: "solid", rng: 1200, rof: "S/–/–",
    dmg: "3d10+10 X", pen: 8, clip: "∞", rld: "–", mount: "turret",
    props: "Concussive (3), Blast (8), Ordnance, Reliable",
    desc: "Демоническая боевая пушка Колеса Смерти с удвоенной дальностью (1200 м) и бесконечным боезапасом."
  }),
  DW("Reaper Autocannon (Daemon Shell) / Автопушка Жнец (Оболочка)", {
    r: 3, type: "solid", rng: 200, rof: "S/4/–",
    dmg: "3d10+8 I", pen: 6, clip: "∞", rld: "–", mount: "turret",
    props: "Hefty (R), Reliable, Twin-Linked",
    desc: "Демоническая автопушка «Жнец» с бесконечным боезапасом на турелях Колеса Смерти."
  }),

  // ── Слаанеш (4 уникальных) ────────────────────────────────────────────────
  DW("Tormenter Cannon / Пушка Мучитель", {
    r: 5, type: "exotic", rng: 60, rof: "S/3/6",
    dmg: "1d10+12 E", pen: 6, clip: "∞", rld: "–",
    props: "Concussive (1), Devastating (6), Flush, Spray, Warp Weapon",
    desc: "Мучитель стреляет чистой энергией мучений и страданий на огромные дистанции, вызывая у своих жертв особо мучительную, агонизирующую смерть от гибели каждого нерва в организме. Пережившие чаще всего уже никогда не восстановятся."
  }),
  DW("Hellslicer Battle Claw / Коготь-Адорез", {
    r: 5, cls: "melee", type: "power", rng: 4, rof: "–/–/–",
    dmg: "1d10+19 R", pen: 12, clip: 0, rld: "–", bl: -2, form: "Когти.Р", reach: "0–4",
    props: "Extreme (8), Razor Sharp, Reinforced, Tearing",
    note: "Может совершать Быструю Атаку даже без таланта.",
    desc: "Сверхтяжёлый режущий коготь Поработителя Слаанеш; позволяет совершать Быструю Атаку даже без соответствующего таланта."
  }),
  DW("Subjugator Doom Siren / Сирена Рока Поработителя", {
    r: 5, type: "exotic", rng: 60, rof: "S/–/–",
    dmg: "2d10+12 X", pen: 9, clip: "∞", rld: "–",
    props: "Extreme (6), Independent, Spray",
    desc: "Усиленный звуковой излучатель в голове Поработителя, вырывающий плоть сокрушительным воплем."
  }),
  DW("Psi-Pulse Generator / Генератор Пси-Импульса", {
    r: 5, type: "psychic", rng: 5000, rof: "S/–/–",
    dmg: "2d10+6 X", pen: 9, clip: "∞", rld: "–",
    props: "Arcing, Blast (20), Concussive (6), Ordnance, Warp Weapon",
    note: "За каждые −2 истончения Завесы генератор может совершить на +1 атаку больше поверх обычного лимита.",
    desc: "Ужасающая демоническая установка внутри Поработителя позволяет собирать потоки Варпа воедино, выпуская точный психический импульс через всё поле боя — чаще всего по вражеской артиллерии или наступающим войскам."
  }),

  // ── Нургл (11 уникальных) ─────────────────────────────────────────────────
  DW("Siege Ram (Contagion) / Осадный Таран (Заражение)", {
    r: 0, cls: "melee", type: "primitive", rng: 0, rof: "–/–/–",
    dmg: "5d10+18 I(Cr)", pen: 0, clip: 0, rld: "–", bl: -1, reach: "0",
    props: "Imprecise, Reinforced, Primitive",
    note: "Теряет Primitive против техники и конструкций.",
    desc: "Массивный осадный таран катапульты «Заражение», способный крушить укрепления и технику."
  }),
  DW("Siege Ram (Plague Tower) / Осадный Таран (Чумная Башня)", {
    r: 0, cls: "melee", type: "primitive", rng: 0, rof: "–/–/–",
    dmg: "5d10+22 I(Cr)", pen: 0, clip: 0, rld: "–", bl: -1, reach: "0",
    props: "Imprecise, Reinforced, Primitive",
    note: "Теряет Primitive против техники и конструкций.",
    desc: "Сверхтяжёлый осадный таран Чумной Башни Нургла для пролома крепостных стен."
  }),
  DW("Contagion Sprayer / Распылитель Заражения", {
    r: 3, type: "acid", rng: 100, rof: "S/–/–",
    dmg: "2d10+7 C", pen: 4, clip: "∞", rld: "–",
    props: "Corrosive (4)",
    note: "Заражение может выстрелить из Распылителя Заражения вне своего хода без траты реакций или действий, если получило более 10 непоглощённого урона в структуру. За каждые ещё 10 урона — ещё один выстрел (можно сохранить до конца своего хода в следующем раунде).",
    desc: "Защитный кислотно-гнойный распылитель катапульты «Заражение», отвечающий залпами при получении урона в структуру."
  }),
  DW("Contagion Catapult / Катапульта Заражения", {
    r: 3, type: "acid", rng: 7000, rof: "S/–/–",
    dmg: "3d10+14 C", pen: 16, clip: 1, rld: "5",
    props: "Arcing, Blast (6), Corrosive (3), Imprecise, Inaccurate, Toxic (1)",
    note: "Заряжается вручную отрядом сервов с инженерными танками; при наличии «Троянца» Rld снижается до 1. На месте попадания создаёт шаблон Blast (14), Linger (7): все существа, стартующие в шаблоне (эффекты не складываются), проходят тест T+0 или заболевают Гнилью Нургла.",
    desc: "Титаническая осадная катапульта Нургла, метающая чумные снаряды на 7 километров и заражающая местность Гнилью Нургла."
  }),
  DW("Corrosive Shell / Коррозивный Снаряд", {
    r: 3, type: "acid", rng: 7000, rof: "S/–/–",
    dmg: "2d10+14 C", pen: 12, clip: 1, rld: "5",
    props: "Arcing, Blast (3), Corrosive (9), Imprecise, Inaccurate, Ordnance",
    note: "Альтернативный боеприпас для Катапульты Заражения.",
    desc: "Альтернативный снаряд Катапульты Заражения, наполненный концентрированной демонической кислотой (Corrosive 9)."
  }),
  DW("Toxic Flame Shell / Снаряд Едкого Пламени", {
    r: 3, type: "flame", rng: 7000, rof: "S/–/–",
    dmg: "1d10+15 E(Fl)", pen: 5, clip: 1, rld: "5",
    props: "Arcing, Blast (8), Corrosive (1), Flame (2d10), Imprecise, Inaccurate, Linger (2d10), Ordnance, Toxic (2)",
    note: "Альтернативный боеприпас для Катапульты Заражения. Пламя этого оружия имеет Corrosive (4) и Toxic (4).",
    desc: "Альтернативный зажигательно-токсичный снаряд Катапульты Заражения, оставляющий едкое ядовитое пламя."
  }),
  DW("Siege-Breaker Shell / Снаряд-Стенобой", {
    r: 4, type: "solid", rng: 7000, rof: "S/–/–",
    dmg: "6d10+15 X", pen: 24, clip: 1, rld: "5",
    props: "Arcing, Concussive (6), Imprecise, Inaccurate, Ordnance",
    note: "Альтернативный боеприпас для Катапульты Заражения. При попадании в конструкцию зарывается в неё на глубину до 8 м и, достигая центра или конца ширины (не пролетая сквозь), детонирует с Blast (8).",
    desc: "Бронебойно-бетонобойный снаряд Катапульты Заражения для разрушения укреплений изнутри."
  }),
  DW("Plague Mortar / Чумная Мортира", {
    r: 4, type: "acid", rng: 3000, rof: "S/–/–",
    dmg: "3d10+14 X", pen: 6, clip: "∞", rld: "–",
    props: "Arcing, Blast (10), Corrosive (3), Linger (1d5), Toxic (2d10, 4)",
    note: "Существа с покровительством Нургла иммунны к этому оружию.",
    desc: "Тяжёлая чумная мортира на третьем этаже Чумной Башни Нургла."
  }),
  DW("Pus Cannon / Гнойная Пушка", {
    r: 4, type: "acid", rng: 50, rof: "S/–/–",
    dmg: "3d10+8 C", pen: 15, clip: "∞", rld: "–",
    props: "Corrosive (7), Flush, Spray, Recharge, Toxic (7)",
    desc: "Нижнее орудие Чумной Башни Нургла, окатывающее врага смертоносным потоком разъедающего гноя."
  }),
  DW("Plague Cleaver / Чумной Разрубатель", {
    r: 4, cls: "melee", type: "exotic", rng: 5, rof: "–/–/–",
    dmg: "3d10+34 R", pen: 16, clip: 0, rld: "–", bl: -1, form: "Топор", reach: "3–5",
    props: "Imprecise, Mighty, Reinforced, Tearing",
    note: "Широкий взмах: вместо обычных атак выбирает конус 120° длиной 4 м и наносит по всем существам в конусе рукопашную атаку 1d10+16 R, Pen 8, Tearing по или против часовой стрелки. Если цель успешно парирует или попадание приходится по цели Размером 3+, не уклонившейся от удара, атака останавливается.",
    desc: "Исполинский чумной секач Чумного Центуриона, способный рубить целые ряды пехоты широким взмахом."
  }),
  DW("Plague Gatling / Чумной Гатлинг", {
    r: 4, type: "solid", rng: 500, rof: "–/–/5",
    dmg: "2d10+6 I", pen: 6, clip: "∞", rld: "–",
    props: "Storm (3), Toxic (1)",
    desc: "Многоствольное курсовое орудие Чумного Центуриона, поливающее врага отравленными снарядами."
  }),

  // ── Кхорн (21 уникальное) ─────────────────────────────────────────────────
  DW("Maw (Skull Cannon) / Пасть (Черепушка)", {
    r: 0, cls: "melee", type: "exotic", rng: 0, rof: "–/–/–",
    dmg: "1d10+18 E(Fl)", pen: 6, clip: 0, rld: "–", bl: -2, reach: "0",
    props: "Flame (2d10), Reinforced, Tearing",
    desc: "Пылающая медная пасть Черепушки Кхорна, пожирающая врагов при таране."
  }),
  DW("Maw (Blood Throne) / Пасть (Кровавый Трон)", {
    r: 0, cls: "melee", type: "exotic", rng: 0, rof: "–/–/–",
    dmg: "1d10+20 E(Fl)", pen: 6, clip: 0, rld: "–", bl: -2, reach: "0",
    props: "Flame (2d10), Reinforced, Tearing",
    desc: "Усиленная огненная пасть Кровавого Трона Кхорна."
  }),
  DW("Spike Wheels (Skull Cannon) / Шипастые Колёса (Черепушка)", {
    r: 0, cls: "melee", type: "primitive", rng: 0, rof: "–/–/–",
    dmg: "1d10+8 R", pen: 2, clip: 0, rld: "–", bl: -2, reach: "0",
    props: "Crippling (2), Reinforced, Tearing",
    desc: "Колесные лезвия и шипы Черепушки Кхорна, калечащие всех на соседних клетках при таране."
  }),
  DW("Spike Wheels (Blood Throne) / Шипастые Колёса (Кровавый Трон)", {
    r: 0, cls: "melee", type: "primitive", rng: 0, rof: "–/–/–",
    dmg: "1d10+10 R", pen: 2, clip: 0, rld: "–", bl: -2, reach: "0",
    props: "Crippling (2), Reinforced, Tearing",
    desc: "Усиленные шипастые колёса Кровавого Трона Кхорна."
  }),
  DW("Skull Cannon / Черепная Пушка", {
    r: 2, type: "exotic", rng: 80, rof: "S/2/3",
    dmg: "2d10+12 X", pen: 8, clip: 8, rld: "2", mount: "turret",
    props: "Arcing, Blast (3), Concussive (0), Crippling (3), Extreme (8), Flame (2d10)",
    note: "Увеличивает урон Flame до 3d10 против псайкеров.",
    desc: "Основное орудие Черепушки Кхорна, выстреливающее пылающими черепами убитых врагов."
  }),
  DW("Khorne Cannon / Пушка Кхорна", {
    r: 3, type: "exotic", rng: 800, rof: "S/–/–",
    dmg: "4d10+20 X", pen: 8, clip: 1, rld: "6",
    props: "Blast (6), Concussive (3), Flame (4d10), Overheats, Recharge, Wrecker (3)",
    note: "В случае клина оружия пушка высвобождает неконтролируемый поток варп-энергии, центрируя попадание на себе.",
    desc: "Сверхтяжёлое орудие Пушки Кхорна, выстреливающее концентрированным имматериумом."
  }),
  DW("Blood Ramp / Рампа Крови", {
    r: 0, cls: "melee", type: "primitive", rng: 0, rof: "–/–/–",
    dmg: "2d10+40 R", pen: 18, clip: 0, rld: "–", bl: -2, reach: "0",
    props: "Tearing",
    note: "Используется вместо профиля тарана. Если попадает в существо Размером 3 и ниже — отбрасывает его на 2d10 м вверх и в сторону.",
    desc: "Колоссальный клинообразный таран Котла Крови и Жнеца Крови."
  }),
  DW("Ichor Spray / Ихоровый Распылитель", {
    r: 4, type: "melta", rng: 100, rof: "S/3/–",
    dmg: "2d10+24 E(Fl)", pen: 8, clip: "∞", rld: "–",
    props: "Flame (3d10), Melta, Spray, Linger (1d5), Wrecker (2)",
    note: "Свойство Melta применяется на шаблон Linger, увеличивая Pen до 16 в шаблоне до конца его существования. Машина иммунна к ихору от этого оружия. Пламя сверхъестественное: его невозможно затушить и оно всегда загорается на целях, попавших под него.",
    desc: "Орудие Котла Крови, извергающее лавовый демонический ихор, прожигающий броню и укрепления."
  }),
  DW("Bloodletter Battle Claw / Коготь Кровопускатель", {
    r: 5, cls: "melee", type: "power", rng: 4, rof: "–/–/–",
    dmg: "3d10+42 R", pen: 12, clip: 0, rld: "–", bl: -2, form: "Когти.Р", reach: "0–4",
    props: "Imprecise, Mighty, Reinforced, Tearing",
    note: "Может совершать Быструю Атаку даже без таланта.",
    desc: "Исполинские боевые когти Вестника Смерти Кхорна."
  }),
  DW("Death Mortar / Мортира Смерти", {
    r: 4, type: "solid", rng: 3000, rof: "S/–/–",
    dmg: "3d10+14 X", pen: 6, clip: "∞", rld: "–",
    props: "Arcing, Blast (10), Concussive (2), Flame (3d10), Linger (1d5)",
    desc: "Тяжёлая зажигательная мортира, установленная в голове Вестника Смерти."
  }),
  DW("Doom Maw / Пасть Погибели", {
    r: 5, cls: "melee", type: "exotic", rng: 0, rof: "–/–/–",
    dmg: "3d10+50 R", pen: 12, clip: 0, rld: "–", bl: -2, reach: "0",
    props: "Mighty, Reinforced, Tearing",
    note: "Используется вместо профиля тарана.",
    desc: "Зубастая демоническая пасть Машины Рока Кхорна, перемалывающая врагов при таране."
  }),
  DW("Orchestra of Skulls / Оркестр Черепов", {
    r: 5, type: "exotic", rng: 500, rof: "S/3/8",
    dmg: "3d10+15 X", pen: 6, clip: "∞", rld: "–",
    props: "Arcing, Blast (15), Concussive (2), Extreme (6), Flame (2d10), Quad, Storm (2)",
    desc: "Четырёхствольная артиллерийская батарея Машины Рока Кхорна, стреляющая раскалёнными черепами-могильщиками."
  }),
  DW("Blood Reaper Skull Cannon / Черепная Пушка Кровавого Жнеца", {
    r: 5, type: "exotic", rng: 800, rof: "S/2/3",
    dmg: "2d10+26 X", pen: 24, clip: "∞", rld: "–",
    props: "Arcing, Blast (7), Concussive (1), Crippling (3), Extreme (8), Flame (2d10)",
    note: "Увеличивает урон Flame до 3d10 против псайкеров.",
    desc: "Сверхтяжёлая дальнобойная черепная пушка Жнеца Крови с пробитием 24."
  }),
  DW("Tower Mortar / Башенная Мортира", {
    r: 5, type: "solid", rng: 1600, rof: "S/–/–",
    dmg: "2d10+14 X", pen: 6, clip: "∞", rld: "–",
    props: "Arcing, Blast (15), Concussive (2), Flame (3d10), Linger (1d5)",
    desc: "Корпусная осадная мортира Жнеца Крови (устанавливается четырьмя стволами в торсе)."
  }),
  DW("Chain Fist (Lord of Battles) / Цепной Кулак (Владыка Битв)", {
    r: 5, cls: "melee", type: "chain", rng: 0, rof: "–/–/–",
    dmg: "2d10+56 R", pen: 12, clip: 0, rld: "–", bl: -2, form: "Кулак.Б", reach: "0",
    props: "Crunch, Imprecise, Mighty, Reinforced, Tearing",
    desc: "Колоссальный цепной кулак Владыки Битв, разрывающий титаны и укрепления."
  }),
  DW("Hell Blade / Адский Меч (Владыка Битв)", {
    r: 5, cls: "melee", type: "power", rng: 6, rof: "–/–/–",
    dmg: "3d10+32 R", pen: 26, clip: 0, rld: "–", bl: 1, form: "Меч", reach: "2–6",
    props: "Extreme (8), Imprecise, Reinforced, Power Field",
    note: "Не заменяет Цепной Кулак, а дополняет его (можно отбросить меч в пользу кулака). Широкий взмах: конус 120° длиной 4 м, рукопашная атака 1d10+28 R, Pen 12, Power Field по всем в конусе; останавливается при успешном парировании или попадании по не уклонившейся цели Размером 3+.",
    desc: "Исполинский демонический силовой меч Владыки Битв с пробитием 26."
  }),
  DW("Doom Burner / Гибельный Выжигатель", {
    r: 5, type: "flame", rng: 600, rof: "S/–/–",
    dmg: "3d10+26 X", pen: 18, clip: "∞", rld: "–",
    props: "Concussive (5), Flame (3d10), Tearing",
    desc: "Огненная пушка в голове Владыки Битв, сметающая бронетехнику взрывным пламенем."
  }),
  DW("Doomfire Cannons / Пушки Рокового Пламени", {
    r: 5, type: "flame", rng: 400, rof: "S/4/8",
    dmg: "1d10+16 E(Fl)", pen: 6, clip: "∞", rld: "–",
    props: "Blast (3), Flame, Quad, Storm (3)",
    desc: "Счетверённые скорострельные пламенные пушки верхней башни Башни Черепов."
  }),
  DW("Balemaw Cannon / Пушка Пасть Погибели", {
    r: 5, type: "solid", rng: 8000, rof: "S/2/3",
    dmg: "6d10+20 X", pen: 24, clip: "∞", rld: "–",
    props: "Arcing, Blast (24), Concussive (0), Extreme (8), Ordnance",
    desc: "Титаническое дальнобойное орудие нижней башни Башни Черепов с зоной взрыва 24 м."
  }),
  DW("Skullreaper Cannon / Пушка Жнец Черепов", {
    r: 5, type: "solid", rng: 3000, rof: "S/–/8",
    dmg: "3d10+20 X", pen: 18, clip: "∞", rld: "–", mount: "turret",
    props: "Anti-Air, Tearing, Quad",
    note: "При промахе по цели на Низкой или Высокой высоте получает свойство Blast (8), но профиль уменьшается до Dmg 2d10+8 X, Pen 9.",
    desc: "Тяжёлые зенитные счетверённые пушки нижней башни Башни Черепов."
  }),
  DW("Skullshredder Cannon / Пушка Череподробилка", {
    r: 5, type: "exotic", rng: 60, rof: "S/3/–",
    dmg: "1d10+12 X", pen: 4, clip: "∞", rld: "–", mount: "sponson",
    props: "Crippling (5), Spray, Storm (3)",
    desc: "Бортовые спонсонные орудия Башни Черепов, перемалывающие пехоту шквалом осколков."
  }),

  // ── Тзинч (9 уникальных) ──────────────────────────────────────────────────
  DW("Flame Cannon / Огненная Пушка", {
    r: 1, type: "flame", rng: 60, rof: "S/–/–",
    dmg: "1d10+16 E(Fl)", pen: 8, clip: "∞", rld: "–",
    props: "Flame, Spray, Linger (1d5)",
    note: "Имеет свойство Tearing, но только на начальном попадании.",
    desc: "Огненная пушка авиации Тзинча (Крыло Рока, Огненный Лорд), выжигающая укрепления."
  }),
  DW("Maw (Æther Ray) / Пасть (Эфирный Скат)", {
    r: 0, cls: "melee", type: "exotic", rng: 0, rof: "–/–/–",
    dmg: "1d10+5 E", pen: 2, clip: 0, rld: "–", bl: -2, reach: "0",
    props: "Razor Sharp",
    desc: "Кристаллическая пасть Эфирного Ската Тзинча (урон, Pen и Devastating растут с размером ската)."
  }),
  DW("Daemonic Breath / Демоническое Дыхание", {
    r: 0, type: "psychic", rng: 40, rof: "S/–/–",
    dmg: "1d10+10 E", pen: 4, clip: "∞", rld: "–",
    props: "Devastating (1), Recharge, Spray, Warp Weapon",
    desc: "Струя варп-пламени из пасти Эфирного Ската (усиливается с ростом габаритов ската)."
  }),
  DW("Firestorm Bomb / Бомба Огненный Шторм", {
    r: 3, type: "explosive", rng: 0, rof: "S/–/–",
    dmg: "2d10+18 E(Fl)", pen: 6, clip: 12, rld: "18 (1 бомба)",
    props: "Blast (10), Flame, Flush, Linger (1d5)",
    note: "Сбрасывается Огненным Лордом на любую точку под маршрутом полёта (даже с Высокой высоты), смещение всегда 1d10 м; не более 6 бомб в ход; 1 бомба регенерируется 90 с (18 раундов).",
    desc: "Демоническая зажигательная авиабомба Огненного Лорда Тзинча."
  }),
  DW("Daemonic Mandibles / Демонические Жвалы", {
    r: 0, cls: "melee", type: "psychic", rng: 0, rof: "–/–/–",
    dmg: "4d10+20 E", pen: 2, clip: 0, rld: "–", bl: -2, reach: "0",
    props: "Warp Weapon",
    desc: "Сверкающие кристальные жвалы Зеркального Демона, рассекающие душу и броню."
  }),
  DW("Runic Sword / Рунический Меч", {
    r: 5, cls: "melee", type: "psychic", rng: 6, rof: "–/–/–",
    dmg: "5d10+19 E", pen: 12, clip: 0, rld: "–", bl: 1, form: "Меч", reach: "2–6",
    props: "Warp Weapon",
    desc: "Огромный рунический клинок из закалённой меди на правой руке Аурунтавра, способный рассекать танки пополам."
  }),
  DW("Hand-Flamer / Демоническое Дыхание (Аурунтавр)", {
    r: 5, type: "flame", rng: 200, rof: "S/–/–",
    dmg: "4d10+9 E", pen: 6, clip: "∞", rld: "–",
    props: "Flame (2d10), Recharge, Warp Weapon",
    note: "Если рука-огнемёт ранит живое существо и не убивает его сразу, цель проходит тест W−10 или получает 1d10 Cor; против неживых целей при критическом уроне добавьте +1d5 к криту.",
    desc: "Исполинская изменчивая левая рука Аурунтавра, изрыгающая потоки радужного варп-пламени."
  }),
  DW("Beam Of Power / Луч Силы", {
    r: 5, type: "psychic", rng: 1200, rof: "S/2/–",
    dmg: "8d10+16 E", pen: 12, clip: "∞", rld: "–", mount: "turret",
    props: "Blast (4), Change (18)",
    desc: "Главное чародейское орудие Серебряной Башни Тзинча, сметающее и трансмутирующее целые соединения."
  }),
  DW("Bolts Of Change / Болты Перемен", {
    r: 5, type: "psychic", rng: 900, rof: "S/3/6",
    dmg: "5d10+10 E", pen: 6, clip: "∞", rld: "–", mount: "turret",
    props: "Change (9), Storm (2)",
    desc: "Залпы разрядов чистого варп-пламени из минаретов Серебряной Башни Тзинча."
  }),

  // ── Неделимый и Дробитель Душ + 4 посвящённых варианта (17 уникальных) ────
  DW("Wire Attack / Удар Проволокой", {
    r: 0, cls: "melee", type: "exotic", rng: 7, rof: "–/–/–",
    dmg: "1d10+14 R", pen: 4, clip: 0, rld: "–", bl: 0, reach: "0–7",
    props: "Crippling (2), Tearing",
    note: "Проволока может принимать любую форму — от когтей и пасти до ударов хвостом, что может давать ситуативные свойства (Razor Sharp, Flexible, Reinforced и т.п.).",
    desc: "Живые рунические металлические сети Висельного Волка, принимающие форму когтей, пасти или хлыста."
  }),
  DW("Warp Sword / Варп Меч", {
    r: 3, cls: "melee", type: "power", rng: 4, rof: "–/–/–",
    dmg: "2d10+18 R", pen: 8, clip: 0, rld: "–", bl: 2, form: "Меч", reach: "2–4",
    props: "Power Field, Reinforced",
    desc: "Тяжёлый меч Кузни Душ для руки базового Дробителя Душ."
  }),
  DW("Warp Claw / Варп Клешня", {
    r: 3, cls: "melee", type: "power", rng: 5, rof: "–/–/–",
    dmg: "2d10+14 R", pen: 4, clip: 0, rld: "–", bl: -2, reach: "2–5",
    props: "Power Field, Reinforced",
    note: "Даёт талант Swift Attack, если его ещё нет у демона.",
    desc: "Альтернативная силовая варп-клешня Кузни Душ для Дробителя Душ."
  }),
  DW("Harvester Cannon / Пушка Жнец", {
    r: 3, type: "solid", rng: 800, rof: "S/2/3",
    dmg: "3d10+10 X", pen: 8, clip: "∞", rld: "–",
    props: "Concussive (3), Blast (8), Ordnance, Reliable",
    desc: "Артиллерийская пушка «Жнец» базового Дробителя Душ."
  }),
  DW("Sword Of Torment / Меч Мучений", {
    r: 3, cls: "melee", type: "exotic", rng: 4, rof: "–/–/–",
    dmg: "2d10+16 R", pen: 6, clip: 0, rld: "–", bl: 2, form: "Меч", reach: "2–4",
    props: "Dreaming (1), Flexible, Hallucinogenic (1), Reinforced, Tearing",
    note: "Позволяет совершать Молниеносную Атаку при наличии таланта Swift Attack.",
    desc: "Гибкий галлюциногенный клинок Дробителя Душ Слаанеш («Инфернальный Ползун»)."
  }),
  DW("Silver Javelin / Серебряный Дротик", {
    r: 3, type: "exotic", rng: 150, rof: "S/2/–",
    dmg: "1d10+18 R", pen: 4, clip: "∞", rld: "–",
    props: "Crippling (4), Piercing, Reinforced",
    desc: "Метательные серебряные копья Дробителя Душ Слаанеш («Инфернальный Ползун»)."
  }),
  DW("Scream Of Despair / Крик Отчаяния", {
    r: 3, type: "exotic", rng: 60, rof: "S/–/–",
    dmg: "2d10+10 X", pen: 6, clip: "∞", rld: "–",
    props: "Devastating (3), Independent",
    note: "Цель, получившая попадание из этого оружия, должна пройти тест против сверхъестественного Fear (3), источником которого является Дробитель Душ.",
    desc: "Психозвуковой вопль Дробителя Душ Слаанеш («Инфернальный Ползун»)."
  }),
  DW("Plague Sword / Чумной Меч", {
    r: 3, cls: "melee", type: "exotic", rng: 4, rof: "–/–/–",
    dmg: "2d10+19 R", pen: 4, clip: 0, rld: "–", bl: 0, form: "Меч", reach: "2–4",
    props: "Bane (1), Corrosive (3), Felling (8), Toxic (2)",
    note: "Если противник получил от этого оружия урон и выжил, в конце боя он должен пройти тест T+0 или заразиться Гнилью Нургла.",
    desc: "Заражённый меч Дробителя Душ Нургла («Чумная Туша»)."
  }),
  DW("Rot Cannon / Гнилостная Пушка", {
    r: 3, type: "acid", rng: 490, rof: "S/2/–",
    dmg: "2d10+14 C", pen: 4, clip: "∞", rld: "–",
    props: "Corrosive (2), Toxic (3)",
    note: "Если противник получил от этого оружия урон и выжил, в конце боя он должен пройти тест T+0 или заразиться Гнилью Нургла.",
    desc: "Дальнобойная гнилостная пушка Дробителя Душ Нургла («Чумная Туша»)."
  }),
  DW("Rot Maw / Гнилостная Пасть", {
    r: 0, type: "acid", rng: 30, rof: "S/–/–",
    dmg: "1d10+4 C", pen: 4, clip: "∞", rld: "–",
    props: "Corrosive (3), Spray, Toxic (2)",
    desc: "Изрыгающая гниль пасть в торсе Дробителя Душ Нургла («Чумная Туша»)."
  }),
  DW("Phlegm Bombardment / Флегматическая Бомбарда", {
    r: 3, type: "acid", rng: 700, rof: "S/–/–",
    dmg: "3d10+7 C", pen: 8, clip: "∞", rld: "–",
    props: "Arcing, Blast (7), Corrosive (2), Linger (2), Ordnance",
    desc: "Навесная спинная мортира Дробителя Душ Нургла («Чумная Туша»)."
  }),
  DW("Hell Sword / Адский Меч (Дробитель Душ)", {
    r: 3, cls: "melee", type: "power", rng: 4, rof: "–/–/–",
    dmg: "3d10+24 R", pen: 10, clip: 0, rld: "–", bl: 1, form: "Меч", reach: "2–4",
    props: "Challenge (1), Extreme (8), Flame, Reinforced, Power Field",
    desc: "Пылающий адский клинок Дробителя Душ Кхорна («Дробитель Черепов»)."
  }),
  DW("Skull Cannon (Soul Grinder) / Черепная Пушка (Дробитель Душ)", {
    r: 3, type: "exotic", rng: 80, rof: "S/2/3",
    dmg: "2d10+12 X", pen: 8, clip: "∞", rld: "–",
    props: "Arcing, Blast (3), Concussive (0), Crippling (3), Extreme (8), Flame (2d10)",
    note: "Увеличивает урон Flame до 3d10 против псайкеров.",
    desc: "Черепная пушка с бесконечным боезапасом в руке Дробителя Душ Кхорна («Дробитель Черепов»)."
  }),
  DW("Torrent Of Burning Blood / Поток Горящей Крови", {
    r: 3, type: "flame", rng: 40, rof: "S/–/–",
    dmg: "1d10+8 E(Fl)", pen: 6, clip: "∞", rld: "–",
    props: "Flame (2d10), Spray, Linger (1d10)",
    desc: "Головной огнемёт горящей крови Дробителя Душ Кхорна («Дробитель Черепов»)."
  }),
  DW("Soul Athame / Атам Души", {
    r: 3, cls: "melee", type: "psychic", rng: 4, rof: "–/–/–",
    dmg: "1d10+14 R", pen: 3, clip: 0, rld: "–", bl: 1, form: "Меч", reach: "2–4",
    props: "Change (9), Force, Precise, Warp Weapon",
    desc: "Чародейский ритуальный клинок Дробителя Душ Тзинча («Серебряный Страйдер»)."
  }),
  DW("Pink Flamer / Огнемёт Розового Пламени", {
    r: 3, type: "flame", rng: 100, rof: "S/–/–",
    dmg: "1d10+12 X", pen: 8, clip: "∞", rld: "–",
    props: "Change (18), Flame, Spray, Linger (1d5)",
    note: "Увеличивает урон Flame до 3d10 против псайкеров.",
    desc: "Огнемёт розового пламени Перемен Дробителя Душ Тзинча («Серебряный Страйдер»)."
  }),
  DW("Warp Gaze / Варп Взор", {
    r: 3, type: "psychic", rng: 450, rof: "S/–/–",
    dmg: "3d10+12 E", pen: 10, clip: "∞", rld: "–",
    props: "Blast (9), Recharge",
    desc: "Взрывной психический луч из головы Дробителя Душ Тзинча («Серебряный Страйдер»)."
  })
];

// ════════════════════════════════════════════════════════════════════════════
//  2. ОСНАЩЕНИЕ ДЕМОНИЧЕСКИХ ОБОЛОЧЕК (2 позиции vehicleGear)
// ════════════════════════════════════════════════════════════════════════════

const DEF_GEAR_FX = {
  apFront: 0, apSide: 0, apRear: 0, apAll: 0, apVsDaemons: 0, apVsLaserCover: 0,
  spdMod: 0, manoeuvreMod: 0, swerveMod: 0, sizeModHit: 0, rangedHitPenalty: 0,
  deflector: 0, deflectorDaemonic: false, holoField: false, nightShield: false,
  warded: false, haywireImmune: false, terrainMod: 0, trackCritMod: 0,
  ignoreWheelSpdDmg: false, extraArmourSave: 0, fireResistBonus: 0,
  ramDamageType: "", ramPen: 0, ramBonusDice: 0, ramBonusFlat: 0, ramNoDodgeBonus: false,
  commandBonus: 0, repairBonus: 0, fearRating: 0,
  sizeMod: 0, structureMod: 0, flickerfield: false, dozerDeflect: false, mineAblative: 0,
  autonomousStat: 0, spdDamageReduce: 0, wsMod: 0, bsMod: 0, unnaturalSMod: 0,
  skillBonuses: [], grantTraits: []
};

export const HR_DAEMON_SHELL_EQUIPMENT = [
  {
    name: "Медные Руны Кхорна",
    type: "vehicleGear",
    img: IMG,
    folder: W_FOLDER,
    system: {
      book: HR_BOOK,
      source: HR_SOURCE,
      houserule: HR_KEY,
      category: "daemonShell",
      compatible: "Оболочки Кхорна",
      availability: 4,
      quality: "common",
      active: true,
      description: "Антипсайкерские рунические обереги Кхорна для демонических оболочек (предустановлены на Машине Рока Кхорна, Башне Черепов и Дробителе Душ Кхорна). Носитель владеет W 80 и Resistance (Psychic Powers) против варп-воздействий и использует W против любых пси-тестов при защите. Даёт защиту трейта Warded.",
      notes: "",
      effects: { ...DEF_GEAR_FX, skillBonuses: [], warded: true, grantTraits: ["Warded"] }
    }
  },
  {
    name: "Спонсонные Болтеры (Оболочка)",
    type: "vehicleGear",
    img: IMG,
    folder: W_FOLDER,
    system: {
      book: HR_BOOK,
      source: HR_SOURCE,
      houserule: HR_KEY,
      category: "daemonShell",
      compatible: "Чумная Башня Нургла, Вестник Смерти",
      availability: 2,
      quality: "common",
      active: true,
      description: "Опция бортового вооружения для Чумной Башни Нургла и Вестника Смерти. Можно купить до 8 раз. В любой боковой или задней части корпуса устанавливается Болтер (R2) либо Тяжёлый Болтер (R3) с типом крепления Sponson (−5°..+110° / −15°..+45°).",
      notes: "",
      effects: { ...DEF_GEAR_FX, skillBonuses: [], grantTraits: [] }
    }
  }
];

// ════════════════════════════════════════════════════════════════════════════
//  3. ДЕМОНИЧЕСКИЕ ОБОЛОЧКИ (27 машин: 23 базовых + 4 варианта Дробителя Душ)
// ════════════════════════════════════════════════════════════════════════════

const KHORNE_RUNES_OPT = {
  id: "brass-runes",
  name: "Медные Руны Кхорна",
  rarity: 4,
  text: "Оболочка владеет W 80 и Resistance (Psychic Powers) против варп-воздействий и использует W против любых пси-тестов при защите.",
  active: false,
  gearName: "Медные Руны Кхорна"
};

const SPONSON_BOLTERS_OPT = (targetName) => ({
  id: "sponson-bolters",
  name: "Спонсонные Болтеры (до ×8)",
  rarity: 2,
  text: `Эту опцию можно купить до 8 раз. В любой боковой или задней части корпуса ${targetName} устанавливается Болтер (R2), а за R3 — Тяжёлый Болтер с типом Sponson (−5°..+110° / −15°..+45°).`,
  active: false,
  gearName: "Спонсонные Болтеры (Оболочка)"
});

const SLAANESH_SECONDARY_ALTS = [
  "Heavy Flamer (Daemon Shell) / Тяжёлый Огнемёт (Оболочка)",
  "Multilaser (Daemon Shell) / Мультилазер (Оболочка)",
  "Missile Launcher (Daemon Shell) / Ракетная Установка (Оболочка)",
  "Autocannon (Daemon Shell) / Автопушка (Оболочка)"
];

const SUBJUGATOR_SLOT_ALTS = [
  ...SLAANESH_SECONDARY_ALTS,
  "Lascannon (Daemon Shell) / Лазпушка (Оболочка)"
];

const SG_OATH_RULE = {
  id: "oath-forge",
  name: "Клятва Кузнице",
  tag: "passive",
  text: "Дробитель Душ дал клятву Кузне Душ и считает её наивысшей клятвой. Ни одна из сил в галактике не способна стереть эту лояльность, кроме самой Кузни Душ — даже боги не способны вмешаться в идеальную клятву, данную перед Кузней на Истинном Имени."
};

const BRASS_RUNES_RULE = {
  id: "brass-runes-rule",
  name: "Медные Руны Кхорна",
  tag: "passive",
  text: "Оболочка владеет W 80 и Resistance (Psychic Powers) против варп-воздействий и использует W против любых пси-тестов, когда защищается."
};

function DS(folder, name, o) {
  const hasOpenTopped = (o.traits || []).some(t =>
    (typeof t === "string" ? t : t?.name || "").toLowerCase().includes("open topped")
  );
  return {
    name,
    folder,
    system: {
      book: HR_BOOK,
      source: HR_SOURCE,
      houserule: HR_KEY,
      faction: "chaos",
      subfaction: o.subfaction || "",
      dimensions: o.dimensions || "",
      lore: o.lore || "",
      vehicleClass: o.cls || "",
      vehicleType: o.vtype || "walker",
      origin: "Кузня Душ / Хаос",
      commander: "",
      manoeuvrability: o.man ?? 0,
      operate: 0,
      size: o.size ?? 4,
      chassis: {
        type: o.chassis?.type || "walker",
        spd: o.chassis?.spd ?? 0,
        spdDamage: 0,
        manoeuvreDamage: 0,
        strength: o.chassis?.strength ?? 0,
        unnaturalS: o.chassis?.unnaturalS ?? 0
      },
      armour: { front: o.ap?.[0] ?? 0, side: o.ap?.[1] ?? 0, rear: o.ap?.[2] ?? 0 },
      structure: { value: o.struct ?? 0, max: o.struct ?? 0, critical: 0 },
      ammoReloads: 10,
      openTopped: hasOpenTopped,
      availability: o.r ?? 0,
      daemonShell: {
        enabled: true,
        god: o.god || "undivided",
        allowedDaemons: o.allowedDaemons || "",
        modifiers: o.modifiers || "",
        resourceLabel: o.resource?.label || "",
        resourceValue: o.resource?.value ?? 0,
        resourceMax: o.resource?.max ?? 0
      },
      factionRules: [],
      specialRules: o.specialRules || [],
      options: o.options || [],
      variants: [],
      availableEquipment: o.availableEquipment || [],
      notes: "",
      gmNotes: ""
    },
    _crew: o.crew || ["pilot"],
    _traits: o.traits || [],
    _weapons: o.weapons || [],
    _gear: o.gear || [],
    _rarity: o.r ?? 0
  };
}

export const HR_DAEMON_SHELL_VEHICLES = [
  // ═══════════════ ОБОЛОЧКИ СЛААНЕШ (3) ═══════════════
  DS(F_SLAANESH, "Квестор / Questor", {
    cls: "Квестор", vtype: "walker", r: 5, god: "slaanesh", subfaction: "Слаанеш",
    chassis: { type: "walker", spd: 20, strength: 75, unnaturalS: 6 }, man: 10,
    ap: [30, 30, 20], struct: 70, size: 4,
    allowedDaemons: "Только и исключительно Герольд Слаанеш (без самоубийственных тенденций).",
    modifiers: "+20 BS, +10 A, Acrobatics+20, Dodge+20.",
    lore: "Квестор Слаанеш возвышается над полем боя и бегает по нему на своих составных ногах, разя врагов лазпушками и пушками-мучителями. Квесторы не сильно бронированы и чаще используются как разведывательные титаны и тяжёлые рыцари в сражениях со слугами Трупа-на-Троне и других Богов Хаоса. Высокомерный Герольд Слаанеш до самого конца сохраняет свою оболочку, воплощающую гордость и утончённость Слаанеш.",
    traits: ["Advanced Controls", "Fast", "Onslaught", "Reinforced Armour", "Super-Heavy"],
    weapons: [
      { w: "Kick (Daemon Shell) / Пинок (Оболочка)", role: "pilot", mount: "hull", hArc: "Ноги", vArc: "0–2", std: true },
      { w: "Tormenter Cannon / Пушка Мучитель", role: "pilot", mount: "hull", hArc: "Правая рука", vArc: "—", std: true },
      { w: "Tormenter Cannon / Пушка Мучитель", role: "pilot", mount: "hull", hArc: "Левая рука", vArc: "—", std: true },
      { w: "Lascannon (Daemon Shell) / Лазпушка (Оболочка)", role: "pilot", mount: "hull", hArc: "Голова", vArc: "—", std: true, alt: SLAANESH_SECONDARY_ALTS },
      { w: "Lascannon (Daemon Shell) / Лазпушка (Оболочка)", role: "pilot", mount: "hull", hArc: "Низ", vArc: "—", std: true, alt: SLAANESH_SECONDARY_ALTS }
    ],
    specialRules: [
      {
        id: "specialized-shell", name: "Специализированная Оболочка", tag: "shell",
        text: "В эту оболочку можно вселить только и исключительно Герольда Слаанеш. Оболочка крайне удобна для демона, и тот лишён обычных самоубийственных тенденций заключённых в машину демонов, искренне наслаждаясь оболочкой, полной высокомерия."
      },
      {
        id: "impossible-agility", name: "Невозможная Ловкость", tag: "passive",
        text: "Квестор совершает Натиск на расстояние до SPD×4 и может бежать на расстояние до SPD×6. Он не получает штраф к уклонению из-за своих размеров против атак противников Size 2 и больше и может вставать на ноги после Опрокидывания за 2 раунда."
      }
    ]
  }),

  DS(F_SLAANESH, "Поработитель / Subjugator", {
    cls: "Поработитель", vtype: "walker", r: 5, god: "slaanesh", subfaction: "Слаанеш",
    chassis: { type: "walker", spd: 24, strength: 75, unnaturalS: 8 }, man: 0,
    ap: [37, 37, 20], struct: 85, size: 5,
    allowedDaemons: "Только и исключительно Герольд Слаанеш (без самоубийственных тенденций).",
    modifiers: "+20 WS, +20 BS, +10 A, Acrobatics+20, Dodge+20.",
    lore: "Поработитель — иная ступень титанов Слаанеш среди титанических демонических оболочек. Вооружённый куда более смертоносным оружием и утончённой грацией, этот великан способен в рукопашном бою сразить множество врагов, а затем с быстротой, невозможной для своих габаритов, достичь нового врага, обстреливая его из всех орудий. К несчастью для демона внутри, счастье от приносимой резни не может длиться бесконечно.",
    traits: ["Advanced Controls", "Fast", "Onslaught", "Reinforced Armour", "Super-Heavy"],
    weapons: [
      { w: "Kick (Daemon Shell) / Пинок (Оболочка)", role: "pilot", mount: "hull", hArc: "Ноги", vArc: "0–2", std: true },
      { w: "Hellslicer Battle Claw / Коготь-Адорез", role: "pilot", mount: "hull", hArc: "Правая рука", vArc: "0–4", std: true },
      { w: "Hellslicer Battle Claw / Коготь-Адорез", role: "pilot", mount: "hull", hArc: "Левая рука", vArc: "0–4", std: true },
      { w: "Tormenter Cannon / Пушка Мучитель", role: "pilot", mount: "turret", hArc: "−180°..+180° (Хвост)", vArc: "−25°..+75°", std: true, alt: SUBJUGATOR_SLOT_ALTS },
      { w: "Tormenter Cannon / Пушка Мучитель", role: "pilot", mount: "fixed", hArc: "−2°..+2° (Голова верх.)", vArc: "−2°..+2°", std: true, alt: SUBJUGATOR_SLOT_ALTS },
      { w: "Subjugator Doom Siren / Сирена Рока Поработителя", role: "pilot", mount: "fixed", hArc: "−2°..+2° (Голова)", vArc: "−2°..+2°", std: true },
      { w: "Twin-Linked Blastmaster (Daemon Shell) / Спаренный Бластмастер (Оболочка)", role: "pilot", mount: "fixed", hArc: "−2°..+2° (Голова)", vArc: "−2°..+2°", std: true },
      { w: "Psi-Pulse Generator / Генератор Пси-Импульса", role: "pilot", mount: "fixed", hArc: "−2°..+2° (Торс)", vArc: "90°", std: true }
    ],
    specialRules: [
      {
        id: "specialized-shell", name: "Специализированная Оболочка", tag: "shell",
        text: "В эту оболочку можно вселить только и исключительно Герольда Слаанеш. Оболочка крайне удобна для демона, и тот лишён обычных самоубийственных тенденций заключённых в машину демонов, искренне наслаждаясь оболочкой, полной высокомерия."
      },
      {
        id: "impossible-agility", name: "Невозможная Ловкость", tag: "passive",
        text: "Поработитель совершает Натиск на расстояние до SPD×4 и может бежать на расстояние до SPD×6. Он не получает штраф к уклонению из-за своих размеров против атак противников Size 2 и больше и может вставать на ноги после Опрокидывания за 2 раунда."
      }
    ]
  }),

  DS(F_SLAANESH, "Дробитель Душ Слаанеш («Инфернальный Ползун») / Soul Grinder of Slaanesh", {
    cls: "Дробитель Душ (Слаанеш)", vtype: "walker", r: 3, god: "slaanesh", subfaction: "Слаанеш",
    chassis: { type: "walker", spd: 12, strength: 85, unnaturalS: 8 }, man: 20,
    ap: [35, 35, 20], struct: 55, size: 4,
    allowedDaemons: "Только и исключительно демоны Слаанеш (исключительно инфернальная машина Кузни Душ).",
    modifiers: "+10 WS, +10 BS, +5 ко всем остальным характеристикам (учтены +2 SPD и +10 Маневренности).",
    lore: "Посвящённый Слаанеш вариант Дробителя Душ, известный также как «Инфернальный Ползун». Быстрее и манёвреннее базового шасси, он источает одурманивающий механический мускус и непрерывную живую песнь Слаанеш, разрывая врагов Мечом Мучений и Серебряными Дротиками.",
    traits: ["Onslaught", { name: "Multi-Legged", rating: 6 }, "Reinforced Armour"],
    weapons: [
      { w: "Pincer Claw (Soul Grinder) / Клешня (Дробитель Душ)", role: "pilot", mount: "hull", hArc: "Правая клешня", vArc: "2–5", std: true },
      { w: "Pincer Claw (Soul Grinder) / Клешня (Дробитель Душ)", role: "pilot", mount: "hull", hArc: "Левая клешня", vArc: "2–5", std: true },
      { w: "Sword Of Torment / Меч Мучений", role: "pilot", mount: "hull", hArc: "Рука 1", vArc: "2–4", std: true },
      { w: "Silver Javelin / Серебряный Дротик", role: "pilot", mount: "hull", hArc: "Рука 2", vArc: "—", std: true },
      { w: "Scream Of Despair / Крик Отчаяния", role: "pilot", mount: "hull", hArc: "Голова", vArc: "—", std: true }
    ],
    specialRules: [
      SG_OATH_RULE,
      {
        id: "specialized-shell", name: "Специализированная Оболочка", tag: "shell",
        text: "В эту оболочку можно вселить только и исключительно демонов Слаанеш. Это исключительно инфернальная машина."
      },
      {
        id: "mechanical-musk", name: "Механический Мускус", tag: "aura",
        text: "Все существа, не относящиеся к Слаанеш, начинающие свой ход в радиусе 6 м от демона, получают неизбегаемое попадание Dreaming (0), считающееся пробившим броню. Оно воздействует на всех, независимо от их природы."
      },
      {
        id: "song-of-slaanesh", name: "Песнь Слаанеш", tag: "aura",
        text: "Дробитель Душ постоянно издаёт живую песню в радиусе 18 м от себя. Демоны Слаанеш в этом радиусе получают +20 на тесты Warp Instability, последователи Слаанеш получают +6 на атаки, а для Воина Ноты это считается живой песнью."
      }
    ]
  }),

  // ═══════════════ ОБОЛОЧКИ НУРГЛА (4) ═══════════════
  DS(F_NURGLE, "Заражение / Contagion", {
    cls: "Заражение", vtype: "tank", r: 3, god: "nurgle", subfaction: "Нургл",
    chassis: { type: "wheeled", spd: 7, strength: 0, unnaturalS: 0 }, man: -50,
    ap: [38, 38, 38], struct: 50, size: 5,
    allowedDaemons: "Только и исключительно Возвышенный Чумоносец или Герольд Нургла.",
    modifiers: "+15 BS, Logic+30.",
    resource: { label: "Ответные залпы Распылителя", value: 0, max: 5 },
    lore: "Катапульта на колёсах класса «Заражение» — особо редкая демоническая оболочка последователей Нургла. Метая сложные снаряды разного типа и класса, «Заражение» великолепно проявляет себя в осадах: чаще всего катапульта размером с титана, и её снаряды способны дробить стены величайших крепостей и тяжёлой техники, хотя ответный огонь способен погубить столь ценную оболочку.",
    traits: ["Indestructible Chassis", "Ponderous", "Reinforced Armour", "Siege", "Super-Heavy"],
    weapons: [
      { w: "Siege Ram (Contagion) / Осадный Таран (Заражение)", role: "pilot", mount: "hull", hArc: "Торс", vArc: "0", std: true },
      { w: "Contagion Sprayer / Распылитель Заражения", role: "pilot", mount: "fixed", hArc: "−2°..+2° (Голова)", vArc: "−2°..+2°", std: true },
      {
        w: "Contagion Catapult / Катапульта Заражения", role: "pilot", mount: "fixed", hArc: "0° (Катапульта)", vArc: "0°..+59°", std: true,
        alt: [
          "Corrosive Shell / Коррозивный Снаряд",
          "Toxic Flame Shell / Снаряд Едкого Пламени",
          "Siege-Breaker Shell / Снаряд-Стенобой"
        ]
      }
    ],
    options: [
      {
        id: "corrosive-shell", name: "Коррозивный Снаряд", rarity: 3, active: false,
        text: "Альтернативный боеприпас Катапульты Заражения: 2d10+14 C, Pen 12, Arcing, Blast (3), Corrosive (9), Imprecise, Inaccurate, Ordnance."
      },
      {
        id: "toxic-flame-shell", name: "Снаряд Едкого Пламени", rarity: 3, active: false,
        text: "Альтернативный боеприпас Катапульты Заражения: 1d10+15 E(Fl), Pen 5, Arcing, Blast (8), Corrosive (1), Flame (2d10), Imprecise, Inaccurate, Linger (2d10), Ordnance, Toxic (2). Пламя имеет Corrosive (4) и Toxic (4)."
      },
      {
        id: "siege-breaker-shell", name: "Снаряд-Стенобой", rarity: 4, active: false,
        text: "Альтернативный боеприпас Катапульты Заражения: 6d10+15 X, Pen 24, Arcing, Concussive (6), Imprecise, Inaccurate, Ordnance. Зарывается в конструкцию на до 8 м и детонирует с Blast (8)."
      }
    ],
    specialRules: [
      {
        id: "specialized-shell", name: "Специализированная Оболочка", tag: "shell",
        text: "В эту оболочку можно вселить только и исключительно Возвышенного Чумоносца или Герольда Нургла."
      },
      {
        id: "daemonic-sloth", name: "Демоническая Лень", tag: "passive",
        text: "Демон внутри оболочки ленив для самостоятельной зарядки боеприпасов. Он создаёт снаряды для катапульты рядом с собой, но заряжать их нужно отдельно (отрядом сервов с инженерными танками; с «Троянцем» перезарядка снижается до 1)."
      }
    ]
  }),

  DS(F_NURGLE, "Чумная Башня Нургла / Nurgle Plague Tower", {
    cls: "Чумная Башня", vtype: "transport", r: 3, god: "nurgle", subfaction: "Нургл",
    chassis: { type: "wheeled", spd: 8, strength: 0, unnaturalS: 0 }, man: -70,
    ap: [40, 30, 25], struct: 70, size: 5,
    dimensions: "3 этажа; экипаж: до 50 пассажиров Size 0, до 20 Size 1 или до 10 Size 2 (4 отряда Нурглингов = 1 пассажир).",
    allowedDaemons: "Только и исключительно Возвышенный Чумоносец или Герольд Нургла.",
    modifiers: "+15 BS.",
    lore: "Осадная башня, посвящённая Нурглу, часто используется в его великих армиях и крупных варбандах против крепостей, которые нельзя взять простым штурмом. Слуги Нургла получают мощную защиту и обрушивают на врага орды Чумных Десантников или бесчисленных Нурглингов.",
    crew: ["pilot", { role: "passenger", n: 10 }],
    traits: ["Assault Ramp", "Enclosed", "Indestructible Chassis", "Ponderous", "Reinforced Armour", "Siege", "Super-Heavy"],
    weapons: [
      { w: "Siege Ram (Plague Tower) / Осадный Таран (Чумная Башня)", role: "pilot", mount: "hull", hArc: "Торс", vArc: "0", std: true },
      { w: "Plague Mortar / Чумная Мортира", role: "pilot", mount: "fixed", hArc: "−2°..+2° (3-й этаж)", vArc: "0°..+59°", std: true },
      { w: "Demolisher Cannon (Daemon Shell) / Пушка Разрушитель (Оболочка)", role: "pilot", mount: "fixed", hArc: "−2°..+2° (1–2 этажи)", vArc: "−2°..+2°", std: true },
      { w: "Pus Cannon / Гнойная Пушка", role: "pilot", mount: "fixed", hArc: "−2°..+2° (Низ)", vArc: "−2°..+2°", std: true }
    ],
    options: [SPONSON_BOLTERS_OPT("Чумной Башни")],
    availableEquipment: ["Спонсонные Болтеры (Оболочка)"],
    specialRules: [
      {
        id: "specialized-shell", name: "Специализированная Оболочка", tag: "shell",
        text: "В эту оболочку можно вселить только и исключительно Возвышенного Чумоносца или Герольда Нургла."
      },
      {
        id: "last-will", name: "Последняя Воля", tag: "death",
        text: "Если оболочка теряет всю свою структуру, в последний миг жизни она взрывается, центрируя на себе шаблон Гнойной Пушки с Blast (20). Персонажи с Покровительством Нургла иммунны к этому попаданию."
      },
      {
        id: "multi-tier", name: "Многобашенность", tag: "passive",
        text: "Оболочка имеет 3 этажа: на 1-м находится вход, а на 3-м — открытый выход с переборками. Чтобы перейти по лестнице с одного этажа на другой, нужно потратить 1 SPD, а между этажами — ещё 2 SPD."
      },
      {
        id: "acid-vats", name: "Чаны Кислоты", tag: "active",
        text: "После боя или во время боя башню можно запитывать от трупов и страданий изнутри. Если скинуть во внутренний кислотный чан существо Размера 0 или больше, башня восстановит 1 структуру и 1 поломку."
      }
    ]
  }),

  DS(F_NURGLE, "Чумной Центурион / Plague Centurion", {
    cls: "Чумной Центурион", vtype: "tank", r: 5, god: "nurgle", subfaction: "Нургл",
    chassis: { type: "tracked", spd: 7, strength: 95, unnaturalS: 7 }, man: -30,
    ap: [55, 45, 45], struct: 160, size: 4,
    dimensions: "3 этажа; экипаж: до 100 пассажиров Size 0, до 50 Size 1, до 20 Size 2 и до 5 Size 3.",
    allowedDaemons: "Только и исключительно Герольд Нургла (без самоубийственных тенденций).",
    modifiers: "+15 BS.",
    resource: { label: "Заряды крови", value: 0, max: 70 },
    lore: "Возвышающиеся чумные гиганты собирают жатву на поле боя во имя Нургла, неся погибель всем. Тела павших втягиваются внутрь чудовищной машины. Чумной Центурион напоминает Владыку Черепов Кхорна, поскольку собирается теми же демоническими кузницами для разных сторон.",
    crew: ["pilot", { role: "passenger", n: 10 }],
    traits: [
      "Assault Ramp", "Indestructible Chassis", "Ponderous", "Reinforced Armour",
      { name: "Open Topped", rating: 0, ratingLabel: "½ пассажиры 3-го этажа" },
      "Siege", "Super-Heavy"
    ],
    weapons: [
      { w: "Plague Cleaver / Чумной Разрубатель", role: "pilot", mount: "hull", hArc: "Руки", vArc: "3–5", std: true },
      { w: "Plague Gatling / Чумной Гатлинг", role: "pilot", mount: "hull", hArc: "−15°..+15° (Торс)", vArc: "−15°..+25°", std: true }
    ],
    specialRules: [
      {
        id: "specialized-shell", name: "Специализированная Оболочка", tag: "shell",
        text: "В эту оболочку можно вселить только и исключительно Герольда Нургла. Оболочка крайне удобна для демона, и тот лишён обычных самоубийственных тенденций заключённых в машину демонов, искренне наслаждаясь резнёй, которую причиняет."
      },
      {
        id: "tracked-monster", name: "Гусеничное Чудовище", tag: "passive",
        text: "Чумной Центурион может совершать Натиск как Шагоход (на расстояние до SPD×3). При совершении Натиска он также может совершать Таран против целей на пути к цели."
      },
      {
        id: "lord-of-corpses", name: "Владыка Трупов", tag: "resource",
        text: "Каждый раз, когда в пределах 30 м от Чумного Центуриона умирает существо, его труп втягивается по воздуху в огромные баки на спине машины, давая Размер+1 зарядов крови (максимум 70). Траты: 2 заряда — восстановить 1d5 Структуры; 10 зарядов — совершить ещё одну рукопашную атаку; 20 зарядов — устранить одну Поломку."
      }
    ]
  }),

  DS(F_NURGLE, "Дробитель Душ Нургла («Чумная Туша») / Soul Grinder of Nurgle", {
    cls: "Дробитель Душ (Нургл)", vtype: "walker", r: 3, god: "nurgle", subfaction: "Нургл",
    chassis: { type: "walker", spd: 10, strength: 85, unnaturalS: 8 }, man: 10,
    ap: [38, 38, 25], struct: 75, size: 4,
    allowedDaemons: "Только и исключительно демоны Нургла (исключительно инфернальная машина Кузни Душ).",
    modifiers: "+10 WS, +10 BS, +5 ко всем остальным характеристикам (учтены +3/+3/+5 AP и +20 Структуры).",
    lore: "Посвящённый Нурглу вариант Дробителя Душ, известный также как «Чумная Туша». Раздутый чумными бронеплитами и гнойными соплами, он окружён облаком гнили и удушливой вони, поливая врага из Флегматической Бомбарды и Гнилостной Пушки.",
    traits: ["Onslaught", { name: "Multi-Legged", rating: 6 }, "Reinforced Armour"],
    weapons: [
      { w: "Pincer Claw (Soul Grinder) / Клешня (Дробитель Душ)", role: "pilot", mount: "hull", hArc: "Правая клешня", vArc: "2–5", std: true },
      { w: "Pincer Claw (Soul Grinder) / Клешня (Дробитель Душ)", role: "pilot", mount: "hull", hArc: "Левая клешня", vArc: "2–5", std: true },
      { w: "Plague Sword / Чумной Меч", role: "pilot", mount: "hull", hArc: "Рука 1", vArc: "2–4", std: true },
      { w: "Rot Cannon / Гнилостная Пушка", role: "pilot", mount: "hull", hArc: "Рука 2", vArc: "—", std: true },
      { w: "Rot Maw / Гнилостная Пасть", role: "pilot", mount: "hull", hArc: "Торс", vArc: "—", std: true },
      { w: "Phlegm Bombardment / Флегматическая Бомбарда", role: "pilot", mount: "fixed", hArc: "−2°..+2° (Спина)", vArc: "0°..+59°", std: true }
    ],
    specialRules: [
      SG_OATH_RULE,
      {
        id: "specialized-shell", name: "Специализированная Оболочка", tag: "shell",
        text: "В эту оболочку можно вселить только и исключительно демонов Нургла. Это исключительно инфернальная машина."
      },
      {
        id: "rot-spreader", name: "Распространитель Гнили", tag: "aura",
        text: "Все существа и техника, не относящиеся к Нурглу, начинающие свой ход в радиусе 7 м от демона, получают неизбегаемое попадание Corrosive (1), Toxic (2)."
      },
      {
        id: "foul-stench", name: "Отвратительная Вонь", tag: "aura",
        text: "Не-нурглитские персонажи, впервые за Раунд оказывающиеся на расстоянии 3 м или меньше от демона, должны пройти тест T+0 (против яда и газа), иначе получают Оглушение на 1 Раунд (Талант Iron Jaw не работает) и их безудержно рвёт."
      }
    ]
  }),

  // ═══════════════ ОБОЛОЧКИ КХОРНА (10) ═══════════════
  DS(F_KHORNE, "Черепушка / Skull Cannon", {
    cls: "Черепушка", vtype: "tank", r: 2, god: "khorne", subfaction: "Кхорн",
    chassis: { type: "wheeled", spd: 16, strength: 0, unnaturalS: 0 }, man: 10,
    ap: [30, 30, 20], struct: 25, size: 2,
    dimensions: "Экипаж: 2 пассажира.",
    allowedDaemons: "Только и исключительно Кровопускатель или Гончая Кхорна.",
    modifiers: "+5 BS.",
    resource: { label: "Черепа в стволе", value: 8, max: 8 },
    lore: "Одна из самых распространённых оболочек Кхорна, которой пользуются даже его демоны без поддержки смертных. По слухам, выкована руками самого Кхорна из-за своей чудовищной эффективности при низкой цене производства. Состоящая из шипов, меди и огненного ствола, она влетает на поле боя, давит врагов и пожирает их черепа для пополнения боезапаса, а без боеприпасов служит роковой колесницей.",
    crew: ["pilot", { role: "passenger", n: 2 }],
    traits: ["Onslaught", "Reinforced Armour", { name: "Open Topped", rating: 0, ratingLabel: "0" }],
    weapons: [
      { w: "Maw (Skull Cannon) / Пасть (Черепушка)", role: "pilot", mount: "hull", hArc: "Пасть", vArc: "0", std: true },
      { w: "Spike Wheels (Skull Cannon) / Шипастые Колёса (Черепушка)", role: "pilot", mount: "hull", hArc: "Торс", vArc: "0", std: true },
      { w: "Skull Cannon / Черепная Пушка", role: "pilot", mount: "turret", hArc: "360° (Верх)", vArc: "−45°..+90°", std: true }
    ],
    options: [KHORNE_RUNES_OPT],
    availableEquipment: ["Медные Руны Кхорна"],
    specialRules: [
      {
        id: "specialized-shell", name: "Специализированная Оболочка", tag: "shell",
        text: "В эту оболочку можно вселить только и исключительно Кровопускателя или Гончую Кхорна."
      },
      {
        id: "collect-skulls", name: "СОБИРАЙ ЧЕРЕПА!", tag: "resource",
        text: "Когда Черепушка убивает кого-либо рукопашной атакой или кто-то умирает в радиусе 8 м от неё, череп умершего вырывается и влетает в ствол пушки, перезаряжая её на Размер+1. Черепа существ Size 3 и выше не пролезают в ствол, поэтому дробятся и считаются как черепа существ Size 1."
      },
      {
        id: "crush-kill-maim", name: "ДАВИ! УБИВАЙ! РЕЖЬ!", tag: "passive",
        text: "Если демон в течение раунда никого не ранил, он проходит тест против Демонического Владычества с бонусом +20. При успехе он немедленно совершает Таран к ближайшему противнику (или союзнику, если противника нет): вместо обычного урона тарана наносит урон Пастью с бонусами тарана по целям на пути и попадание Шипастыми Колёсами всем существам на соседних клетках пути. В мирное время ведёт себя сдержаннее."
      },
      {
        id: "mount-khorne", name: "Скакун", tag: "mount",
        text: "Персонаж с покровительством Кхорна может использовать Черепушку как скакуна. Машина двигается как колёсная техника, но действует в Ход персонажа и полностью послушна его воле; с всадником может совершать Верховую Атаку (всадник своим оружием, машина — только пастью), и безумное желание рваться в бой успокаивается."
      }
    ]
  }),

  DS(F_KHORNE, "Кровавый Трон / Blood Throne", {
    cls: "Кровавый Трон", vtype: "transport", r: 3, god: "khorne", subfaction: "Кхорн",
    chassis: { type: "wheeled", spd: 18, strength: 0, unnaturalS: 0 }, man: 20,
    ap: [30, 30, 30], struct: 45, size: 2,
    dimensions: "Экипаж: 3 пассажира.",
    allowedDaemons: "Только и исключительно Возвышенный Кровопускатель, Джаггернаут или Герольд Кхорна.",
    modifiers: "+10 WS.",
    lore: "Символ благосклонности Кхорна, эта демоническая оболочка создаётся лишь в избранных кузницах и чаще всего служит возвышенным кровопускателям и герольдам, распространяя дары Кхорна и локус на огромные участки поля боя. Не обладая стрелковым оружием, Кровавый Трон на полной скорости давит врагов и доставляет кровопускателей в гущу резни.",
    crew: ["pilot", { role: "passenger", n: 3 }],
    traits: ["Onslaught", "Reinforced Armour", { name: "Open Topped", rating: 0, ratingLabel: "0" }],
    weapons: [
      { w: "Maw (Blood Throne) / Пасть (Кровавый Трон)", role: "pilot", mount: "hull", hArc: "Пасть", vArc: "0", std: true },
      { w: "Spike Wheels (Blood Throne) / Шипастые Колёса (Кровавый Трон)", role: "pilot", mount: "hull", hArc: "Торс", vArc: "0", std: true }
    ],
    options: [KHORNE_RUNES_OPT],
    availableEquipment: ["Медные Руны Кхорна"],
    specialRules: [
      {
        id: "specialized-shell", name: "Специализированная Оболочка", tag: "shell",
        text: "В эту оболочку можно вселить только и исключительно Возвышенного Кровопускателя, Джаггернаута или Герольда Кхорна."
      },
      {
        id: "chariot-of-lords", name: "Колесница Владык", tag: "aura",
        text: "Если колесницей управляет демонический герольд Кхорна, его локус и особенности трейта «Благословение Кровавого Бога» распространяются на 80 м на всех союзников; но если герольд попадает под Страх или бежит с поля боя, где ещё можно победить, Кровавый Трон восстаёт против него, сбрасывает и атакует. Смертный чемпион Кхорна может установить на Кровавый Трон свой Трон Хаоса без модификации под мобильный, получая его бонусы в движении в радиусе 8 м."
      },
      {
        id: "mount-khorne", name: "Скакун", tag: "mount",
        text: "Персонаж с покровительством Кхорна может использовать Кровавый Трон как скакуна. Машина двигается как колёсная техника, но действует в Ход персонажа и послушна его воле; с всадником совершает Верховую Атаку (всадник своим оружием, машина — только пастью)."
      }
    ]
  }),

  DS(F_KHORNE, "Пушка Кхорна / Cannon of Khorne", {
    cls: "Пушка Кхорна", vtype: "tank", r: 3, god: "khorne", subfaction: "Кхорн",
    chassis: { type: "wheeled", spd: 8, strength: 0, unnaturalS: 0 }, man: -20,
    ap: [40, 25, 20], struct: 55, size: 3,
    allowedDaemons: "Только и исключительно Герольд Кхорна.",
    modifiers: "+10 BS.",
    resource: { label: "Раунды зарядки", value: 0, max: 6 },
    lore: "Редкие, но ужасающе разрушительные пушки Кхорна применяются варбандами Пожирателей Миров, имеющими связи с Железными Воинами или адскими кузницами. Создание такого орудия требует краткого истончения реальности, чтобы стрелять самим имматериумом — что порой заканчивается детонацией самой пушки.",
    traits: ["Indestructible Chassis", "Ponderous", "Reinforced Armour", "Siege", "Super-Heavy"],
    weapons: [
      { w: "Khorne Cannon / Пушка Кхорна", role: "pilot", mount: "fixed", hArc: "0° (Пушка)", vArc: "0°", std: true }
    ],
    options: [KHORNE_RUNES_OPT],
    availableEquipment: ["Медные Руны Кхорна"],
    specialRules: [
      {
        id: "specialized-shell", name: "Специализированная Оболочка", tag: "shell",
        text: "В эту оболочку можно вселить только и исключительно Герольда Кхорна."
      },
      {
        id: "might-of-blood-god", name: "Мощь Бога Крови", tag: "resource",
        text: "Пушка может не стрелять, готовя выстрел (до 6 раундов, тратя Полное Действие каждый раунд). Каждый раунд зарядки даёт пушке +1d10 к Dmg, +8 к Pen и +2 к Blast. Сама зарядка не вызывает клина, но шанс клина при выстреле увеличивается на +2 за каждый раунд зарядки."
      }
    ]
  }),

  DS(F_KHORNE, "Котёл Крови / Cauldron of Blood", {
    cls: "Котёл Крови", vtype: "tank", r: 4, god: "khorne", subfaction: "Кхорн",
    chassis: { type: "wheeled", spd: 10, strength: 0, unnaturalS: 0 }, man: -20,
    ap: [40, 30, 30], struct: 80, size: 4,
    allowedDaemons: "Только Возвышенный Кровопускатель или Герольд Кхорна.",
    modifiers: "+15 BS.",
    resource: { label: "Жертвы демонов", value: 0, max: 8 },
    lore: "Котёл на колёсах с огромным тараном, в котором бесконечно кипит хор демонов Кхорна, умирающих и восхваляющих Кхорна в предсмертные мгновения. В нужный миг пушка выстреливает плавящим потоком лавового ихора, зачищая целые участки поля боя.",
    traits: ["Onslaught", "Reinforced Armour", "Super-Heavy"],
    weapons: [
      { w: "Blood Ramp / Рампа Крови", role: "pilot", mount: "hull", hArc: "Шасси", vArc: "0", std: true },
      { w: "Ichor Spray / Ихоровый Распылитель", role: "pilot", mount: "fixed", hArc: "−2°..+2° (Торс)", vArc: "−2°..+2°", std: true }
    ],
    options: [KHORNE_RUNES_OPT],
    availableEquipment: ["Медные Руны Кхорна"],
    specialRules: [
      {
        id: "specialized-shell", name: "Специализированная Оболочка", tag: "shell",
        text: "В эту оболочку можно вселить только Возвышенного Кровопускателя или Герольда Кхорна."
      },
      {
        id: "into-the-furnace", name: "Все в Печь!", tag: "resource",
        text: "Любой демон Кхорна в радиусе 8 м от Котла Крови может добровольно отдать себя котлу, погибнув, но дав котлу +W.b к урону следующей атаки. Одновременно котёл может получить бонус не более чем от 8 демонов; бонус сгорает после выстрела."
      }
    ]
  }),

  DS(F_KHORNE, "Вестник Смерти / Death Dealer", {
    cls: "Вестник Смерти", vtype: "transport", r: 5, god: "khorne", subfaction: "Кхорн",
    chassis: { type: "wheeled", spd: 12, strength: 95, unnaturalS: 10 }, man: -40,
    ap: [55, 35, 25], struct: 120, size: 5,
    dimensions: "Экипаж: до 100 пассажиров Size 0, до 50 Size 1, до 20 Size 2 и до 5 Size 3.",
    allowedDaemons: "Только и исключительно Герольд Кхорна (без самоубийственных тенденций).",
    modifiers: "+20 WS, +5 BS, Furious Assault, Reckless Charge.",
    lore: "Возвышающийся над полем боя Вестник Смерти выступает как активно движущаяся крепость. Кхорниты, укрывшиеся внутри него, наблюдают, как он давит врагов и обстреливает их позиции из мортиры и гатлинг-пушки «Аид», а затем в ярости вырываются наружу.",
    crew: ["pilot", { role: "passenger", n: 10 }],
    traits: ["Enclosed", "Onslaught", "Reinforced Armour", "Siege", "Super-Heavy"],
    weapons: [
      { w: "Bloodletter Battle Claw / Коготь Кровопускатель", role: "pilot", mount: "hull", hArc: "Правая рука", vArc: "0–4", std: true },
      { w: "Bloodletter Battle Claw / Коготь Кровопускатель", role: "pilot", mount: "hull", hArc: "Левая рука", vArc: "0–4", std: true },
      { w: "Hades Gatling Cannon (Daemon Shell) / Гатлинг-Пушка Аид (Оболочка)", role: "pilot", mount: "hull", hArc: "−15°..+15° (Торс)", vArc: "−15°..+25°", std: true },
      { w: "Death Mortar / Мортира Смерти", role: "pilot", mount: "fixed", hArc: "−2°..+2° (Голова)", vArc: "0°..+59°", std: true }
    ],
    options: [SPONSON_BOLTERS_OPT("Вестника Смерти"), KHORNE_RUNES_OPT],
    availableEquipment: ["Спонсонные Болтеры (Оболочка)", "Медные Руны Кхорна"],
    specialRules: [
      {
        id: "specialized-shell", name: "Специализированная Оболочка", tag: "shell",
        text: "В эту оболочку можно вселить только и исключительно Герольда Кхорна. Оболочка крайне удобна для демона, и тот лишён обычных самоубийственных тенденций заключённых в машину демонов, искренне наслаждаясь резнёй."
      },
      {
        id: "bloodthirsty-speed", name: "Кровожадная Скорость", tag: "passive",
        text: "Вестник Смерти совершает Натиск на расстояние до SPD×4 и может бежать на расстояние до SPD×6, если бежит прямо к ближайшему видимому противнику."
      },
      {
        id: "tower-of-hate", name: "Башня Ненависти", tag: "active",
        text: "Когда пассажиры покидают Вестника Смерти прямо на поле боя, они могут за Свободное действие войти в Ярость."
      }
    ]
  }),

  DS(F_KHORNE, "Машина Рока Кхорна / Doom Blaster of Khorne", {
    cls: "Машина Рока Кхорна", vtype: "tank", r: 5, god: "khorne", subfaction: "Кхорн",
    chassis: { type: "tracked", spd: 10, strength: 0, unnaturalS: 0 }, man: -40,
    ap: [40, 30, 30], struct: 90, size: 4,
    allowedDaemons: "Только и исключительно Герольд Кхорна (без самоубийственных тенденций).",
    modifiers: "+20 BS.",
    lore: "Медленно наступающая артиллерия Кхорна невероятных габаритов. Машина Рока способна за считанные секунды расчистить путь союзникам, стреляя раскалёнными черепами-«могильщиками». Лишь глупец окажется на одном поле боя с Машиной Рока — она не различает ни своих, ни чужих.",
    traits: ["Multi-Targeter", "Reinforced Armour", "Super-Heavy"],
    gear: ["Медные Руны Кхорна"],
    weapons: [
      { w: "Doom Maw / Пасть Погибели", role: "pilot", mount: "hull", hArc: "Пасть", vArc: "0", std: true },
      { w: "Orchestra of Skulls / Оркестр Черепов", role: "pilot", mount: "fixed", hArc: "−2°..+2° (Торс)", vArc: "0°..+59°", std: true }
    ],
    specialRules: [
      {
        id: "specialized-shell", name: "Специализированная Оболочка", tag: "shell",
        text: "В эту оболочку можно вселить только и исключительно Герольда Кхорна. Оболочка крайне удобна для демона, и тот лишён обычных самоубийственных тенденций."
      },
      BRASS_RUNES_RULE,
      {
        id: "infrasonic-generator", name: "Инфразвуковой Генератор", tag: "aura",
        text: "Машина Рока Кхорна получает Fear (3) против всех живых существ, способных воспринимать инфразвук. При провале теста страха против демона существо оглушается на 1d5+1 раундов. Когда любое существо оглушается или теряет сознание в радиусе 300 м от демона, длительность оглушения увеличивается на +1 (уже учтено в этом трейте). Существо без покровительства Кхорна, начинающее ход в 30 м от демона, проходит тест против Fear (2) даже если уже проходило тест страха в этом бою (вплоть до уничтожения оболочки)."
      }
    ]
  }),

  DS(F_KHORNE, "Жнец Крови / Blood Reaper", {
    cls: "Жнец Крови", vtype: "tank", r: 5, god: "khorne", subfaction: "Кхорн",
    chassis: { type: "wheeled", spd: 8, strength: 0, unnaturalS: 0 }, man: -30,
    ap: [55, 25, 25], struct: 100, size: 5,
    dimensions: "Экипаж: до 100 пассажиров Size 0, до 50 Size 1, до 20 Size 2 и до 5 Size 3.",
    allowedDaemons: "Только и исключительно Герольд Кхорна (без самоубийственных тенденций).",
    modifiers: "+20 WS, +5 BS, Furious Assault, Reckless Charge.",
    lore: "Воплощение доктрины «если ты проиграл — ставь больше пушек». Ощетинившийся титан на колёсах собирает подать со смертных и демонов, накрывая поле боя бесконечным шквалом обстрела из двух черепных пушек и четырёх башенных мортир.",
    crew: ["pilot", { role: "passenger", n: 10 }],
    traits: ["Advanced Targeting", "Multi-Targeter", "Onslaught", "Reinforced Armour", "Siege", "Super-Heavy"],
    weapons: [
      { w: "Blood Ramp / Рампа Крови", role: "pilot", mount: "hull", hArc: "Шасси", vArc: "0", std: true },
      { w: "Blood Reaper Skull Cannon / Черепная Пушка Кровавого Жнеца", role: "pilot", mount: "hull", hArc: "−180°..+180° (Голова 1)", vArc: "−60°..+90°", std: true },
      { w: "Blood Reaper Skull Cannon / Черепная Пушка Кровавого Жнеца", role: "pilot", mount: "hull", hArc: "+180°..−180° (Голова 2)", vArc: "−60°..+90°", std: true },
      { w: "Tower Mortar / Башенная Мортира", role: "pilot", mount: "fixed", hArc: "−2°..+2° (Торс 1)", vArc: "−8°..+8°", std: true },
      { w: "Tower Mortar / Башенная Мортира", role: "pilot", mount: "fixed", hArc: "−2°..+2° (Торс 2)", vArc: "−8°..+8°", std: true },
      { w: "Tower Mortar / Башенная Мортира", role: "pilot", mount: "fixed", hArc: "−2°..+2° (Торс 3)", vArc: "−8°..+8°", std: true },
      { w: "Tower Mortar / Башенная Мортира", role: "pilot", mount: "fixed", hArc: "−2°..+2° (Торс 4)", vArc: "−8°..+8°", std: true }
    ],
    options: [KHORNE_RUNES_OPT],
    availableEquipment: ["Медные Руны Кхорна"],
    specialRules: [
      {
        id: "specialized-shell", name: "Специализированная Оболочка", tag: "shell",
        text: "В эту оболочку можно вселить только и исключительно Герольда Кхорна. Оболочка крайне удобна для демона, и тот лишён обычных самоубийственных тенденций."
      },
      {
        id: "shell-storm", name: "Шторм Снарядов", tag: "active",
        text: "Если демон находится в самом пылу боя на острие атаки, он может совершать +2 дополнительные атаки в раунде без траты действий любым своим оружием."
      }
    ]
  }),

  DS(F_KHORNE, "Владыка Битв / Lord of Battles", {
    cls: "Владыка Битв", vtype: "tank", r: 5, god: "khorne", subfaction: "Кхорн",
    chassis: { type: "wheeled", spd: 12, strength: 95, unnaturalS: 18 }, man: 0,
    ap: [55, 40, 40], struct: 120, size: 5,
    allowedDaemons: "Только и исключительно Кровожад (без самоубийственных тенденций).",
    modifiers: "+20 WS, +20 BS, Furious Assault, Reckless Charge.",
    lore: "Собрат Владыки Черепов, эта оболочка врывается на поле битвы с цепным кулаком, адским мечом, гатлинг-пушкой «Аид» и гибельным выжигателем в пасти. Самая страшная тайна Владыки Битв — для его создания всегда требуется колдовство, несмотря на презрение Кхорна к нечестной магии.",
    traits: ["Onslaught", "Reinforced Armour", "Siege", "Super-Heavy"],
    weapons: [
      { w: "Chain Fist (Lord of Battles) / Цепной Кулак (Владыка Битв)", role: "pilot", mount: "hull", hArc: "Рука 1 (Кулак)", vArc: "0", std: true },
      { w: "Hell Blade / Адский Меч (Владыка Битв)", role: "pilot", mount: "hull", hArc: "Рука 1 (Меч)", vArc: "2–6", std: true },
      { w: "Hades Gatling Cannon (Daemon Shell) / Гатлинг-Пушка Аид (Оболочка)", role: "pilot", mount: "hull", hArc: "Рука 2", vArc: "—", std: true },
      { w: "Doom Burner / Гибельный Выжигатель", role: "pilot", mount: "hull", hArc: "Голова", vArc: "—", std: true }
    ],
    options: [KHORNE_RUNES_OPT],
    availableEquipment: ["Медные Руны Кхорна"],
    specialRules: [
      {
        id: "specialized-shell", name: "Специализированная Оболочка", tag: "shell",
        text: "В эту оболочку можно вселить только и исключительно Кровожада. Оболочка крайне удобна для демона, и тот лишён обычных самоубийственных тенденций, искренне наслаждаясь резнёй."
      },
      {
        id: "bloodthirsty-speed", name: "Кровожадная Скорость", tag: "passive",
        text: "Владыка Битв совершает Натиск на расстояние до SPD×4 и может бежать на расстояние до SPD×6, если бежит прямо к ближайшему видимому противнику."
      },
      {
        id: "last-will", name: "Последняя Воля", tag: "death",
        text: "Когда Владыка Битв погибает, высвобождение Кровожада искажает ткань реальности: в радиусе 80 км от места смерти Владыки Битв Завеса истончается на −1 на 8 лет."
      }
    ]
  }),

  DS(F_KHORNE, "Башня Черепов / Tower of Skulls", {
    cls: "Башня Черепов", vtype: "tank", r: 5, god: "khorne", subfaction: "Кхорн",
    chassis: { type: "tracked", spd: 8, strength: 0, unnaturalS: 0 }, man: -60,
    ap: [40, 40, 40], struct: 120, size: 4,
    allowedDaemons: "Только и исключительно Кровожад (без самоубийственных тенденций).",
    modifiers: "+25 BS.",
    lore: "Величественная и громоздкая осадно-штурмовая башня Кхорна с колоссальным арсеналом верхних орудий, зениток и спонсонов, способная в одиночку справиться с целой армией. Во всей галактике известно лишь о 64 Башнях Черепов, созданных лично Кхорном и появляющихся лишь на самых кровопролитных полях битв.",
    traits: ["Indestructible Chassis", "Onslaught", "Reinforced Armour", "Siege", "Super-Heavy"],
    gear: ["Медные Руны Кхорна"],
    weapons: [
      { w: "Doomfire Cannons / Пушки Рокового Пламени", role: "pilot", mount: "hull", hArc: "−30°..+30° (Верх. башня 1)", vArc: "−8°..+8°", std: true },
      { w: "Doomfire Cannons / Пушки Рокового Пламени", role: "pilot", mount: "hull", hArc: "+30°..−30° (Верх. башня 2)", vArc: "−8°..+8°", std: true },
      { w: "Balemaw Cannon / Пушка Пасть Погибели", role: "pilot", mount: "fixed", hArc: "−2°..+2° (Ниж. башня)", vArc: "0°..+3°", std: true },
      { w: "Skullreaper Cannon / Пушка Жнец Черепов", role: "pilot", mount: "turret", hArc: "360° (Ниж. башня 1)", vArc: "0°..+80°", std: true },
      { w: "Skullreaper Cannon / Пушка Жнец Черепов", role: "pilot", mount: "turret", hArc: "360° (Ниж. башня 2)", vArc: "0°..+80°", std: true },
      { w: "Skullshredder Cannon / Пушка Череподробилка", role: "pilot", mount: "sponson", hArc: "−5°..+135° (Спонсон п.)", vArc: "−32°..+42°", std: true },
      { w: "Skullshredder Cannon / Пушка Череподробилка", role: "pilot", mount: "sponson", hArc: "−135°..+5° (Спонсон л.)", vArc: "−32°..+42°", std: true }
    ],
    specialRules: [
      {
        id: "specialized-shell", name: "Специализированная Оболочка", tag: "shell",
        text: "В эту оболочку можно вселить только и исключительно Кровожада. Оболочка крайне удобна для демона, и тот лишён обычных самоубийственных тенденций."
      },
      BRASS_RUNES_RULE,
      {
        id: "blood-for-blood-god", name: "КРОВЬ БОГУ КРОВИ!", tag: "passive",
        text: "Когда демон убивает кого-либо, обладающего кровью и душой, он восстанавливает Структуру в размере T.b жертвы."
      }
    ]
  }),

  DS(F_KHORNE, "Дробитель Душ Кхорна («Дробитель Черепов») / Soul Grinder of Khorne", {
    cls: "Дробитель Душ (Кхорн)", vtype: "walker", r: 3, god: "khorne", subfaction: "Кхорн",
    chassis: { type: "walker", spd: 10, strength: 85, unnaturalS: 8 }, man: 10,
    ap: [35, 35, 20], struct: 55, size: 4,
    allowedDaemons: "Только и исключительно демоны Кхорна (исключительно инфернальная машина Кузни Душ).",
    modifiers: "+10 WS, +10 BS, +5 ко всем остальным характеристикам.",
    resource: { label: "Доп. атаки («Черепа Богу Черепов!»)", value: 0, max: 3 },
    lore: "Посвящённый Кхорну вариант Дробителя Душ, известный также как «Дробитель Черепов». Опоясанный Медными Рунами Кхорна, он оставляет за собой горящий след и рубит врагов пылающим Адским Мечом и Черепной Пушкой.",
    traits: ["Onslaught", { name: "Multi-Legged", rating: 6 }, "Reinforced Armour"],
    gear: ["Медные Руны Кхорна"],
    weapons: [
      { w: "Pincer Claw (Soul Grinder) / Клешня (Дробитель Душ)", role: "pilot", mount: "hull", hArc: "Правая клешня", vArc: "2–5", std: true },
      { w: "Pincer Claw (Soul Grinder) / Клешня (Дробитель Душ)", role: "pilot", mount: "hull", hArc: "Левая клешня", vArc: "2–5", std: true },
      { w: "Hell Sword / Адский Меч (Дробитель Душ)", role: "pilot", mount: "hull", hArc: "Рука 1", vArc: "2–4", std: true },
      { w: "Skull Cannon (Soul Grinder) / Черепная Пушка (Дробитель Душ)", role: "pilot", mount: "hull", hArc: "Рука 2", vArc: "—", std: true },
      { w: "Torrent Of Burning Blood / Поток Горящей Крови", role: "pilot", mount: "hull", hArc: "Голова", vArc: "—", std: true }
    ],
    specialRules: [
      SG_OATH_RULE,
      {
        id: "specialized-shell", name: "Специализированная Оболочка", tag: "shell",
        text: "В эту оболочку можно вселить только и исключительно демонов Кхорна. Это исключительно инфернальная машина."
      },
      BRASS_RUNES_RULE,
      {
        id: "fiery-stride", name: "Огненная Поступь", tag: "aura",
        text: "Все существа и техника, не относящиеся к Кхорну, начинающие свой ход в радиусе 8 м от демона, получают попадание Flame. Движение демона оставляет за ним шаблон Blast (Size), Flame, Linger (3)."
      },
      {
        id: "skulls-for-skull-throne", name: "Черепа Богу Черепов!", tag: "resource",
        text: "Если демон убивает кого-либо и у него остаётся 16+ непоглощённого урона, он может совершить полудвижение и нанести одну рукопашную атаку. Он может сделать так до трёх раз."
      }
    ]
  }),

  // ═══════════════ ОБОЛОЧКИ ТЗИНЧА (7) ═══════════════
  DS(F_TZEENTCH, "Крыло Рока / Doom Wing", {
    cls: "Крыло Рока", vtype: "aircraft", r: 1, god: "tzeentch", subfaction: "Тзинч",
    chassis: { type: "plane", spd: 32, strength: 0, unnaturalS: 0 }, man: 20,
    ap: [20, 20, 15], struct: 20, size: 2,
    allowedDaemons: "Только Розовый Ужас или Крикун Тзинча.",
    modifiers: "+5 BS.",
    lore: "Небольшой летательный аппарат, посвящённый Тзинчу, сопровождающий более дорогие воздушные эскадрильи или выполняющий роль штурмовой авиации. Обладая высокой скоростью и манёвренностью, Крылья Рока обрушивают на укреплённые позиции врага огненный шторм.",
    traits: ["Vector Thrusters", "VTOL"],
    weapons: [
      { w: "Flame Cannon / Огненная Пушка", role: "pilot", mount: "hull", hArc: "Пасть", vArc: "—", std: true }
    ],
    specialRules: [
      {
        id: "specialized-shell", name: "Специализированная Оболочка", tag: "shell",
        text: "В эту оболочку можно вселить только Розовый Ужас или Крикуна Тзинча."
      },
      {
        id: "swoop-attack", name: "Налёт", tag: "active",
        text: "Крыло Рока может за Полное Действие совершить Малый Ход и в любой момент движения одну стрелковую атаку Огненной Пушкой, а затем продолжить движение. В течение этого движения оно может дважды сменить высоту с приземной до низкой и обратно за свободное действие."
      }
    ]
  }),

  DS(F_TZEENTCH, "Эфирный Скат / Æther Ray", {
    cls: "Эфирный Скат", vtype: "skimmer", r: 2, god: "tzeentch", subfaction: "Тзинч",
    chassis: { type: "skimmer", spd: 6, strength: 0, unnaturalS: 0 }, man: 20,
    ap: [18, 18, 18], struct: 30, size: 1,
    dimensions: "Экипаж: 1 Пилот (при увеличении размера до 2–5: +1 пассажир/размер, на 5-м размере — 9 или 18 пассажиров).",
    allowedDaemons: "Только Крикун Тзинча.",
    modifiers: "+5 WS, +5 BS.",
    lore: "Кристаллоподобные транспортные средства с мира К’Сал в Вопящем Вихре, напоминающие Крикунов Тзинча под кристаллической плёнкой. На К’Сале производят диски разных габаритов — от малых на одного всадника до крупных, несущих терминаторов Астартес или отряды смертных.",
    traits: ["Fast", { name: "Open Topped", rating: 0, ratingLabel: "0" }],
    weapons: [
      { w: "Maw (Æther Ray) / Пасть (Эфирный Скат)", role: "pilot", mount: "hull", hArc: "Пасть (ближ.)", vArc: "0", std: true },
      { w: "Daemonic Breath / Демоническое Дыхание", role: "pilot", mount: "hull", hArc: "Пасть (стрелк.)", vArc: "—", std: true }
    ],
    specialRules: [
      {
        id: "specialized-shell", name: "Специализированная Оболочка", tag: "shell",
        text: "В эту оболочку можно вселить только Крикуна Тзинча."
      },
      {
        id: "personal-runes", name: "Персональные Руны", tag: "active",
        text: "Персонаж с покровительством Тзинча может потратить смену в 9 часов, чтобы пометить ската персональными рунами (пользоваться сможет только он). Враг со Scholastic Lore (Occult)+10 может провести соревновательный расширенный тест Scholastic Lore (Occult)(I)−30 (до 9 успехов, колдун не знает о взломе): при победе колдуна скат улетает к нему со слепком памяти о взломщиках; при победе врага руны стираются, нанося владельцу 1d5 непоглощаемого E урона."
      },
      {
        id: "variable-sizes", name: "Разные Габариты", tag: "passive",
        text: "Встречаются скаты Размеров 2, 3, 4 и 5 (с 3-го размера редкость растёт до R3). За каждый дополнительный размер демон получает +1d10 к урону всех профилей, +1 к Pen, Devastating (+1) для Пасти и Devastating (+2) для Демонического Дыхания, +2 AP и +1 место Пассажира. На 5-м размере урон больше не растёт, но вместимость достигает 9 и 18 существ (Size 1 считается за 2 пассажиров, Size 2 — за 3)."
      }
    ]
  }),

  DS(F_TZEENTCH, "Огненный Лорд / Fire Lord", {
    cls: "Огненный Лорд", vtype: "aircraft", r: 2, god: "tzeentch", subfaction: "Тзинч",
    chassis: { type: "plane", spd: 26, strength: 0, unnaturalS: 0 }, man: 20,
    ap: [27, 27, 20], struct: 50, size: 4,
    allowedDaemons: "Только Возвышенный Розовый Ужас или Огневик.",
    modifiers: "+15 BS.",
    resource: { label: "Бомбы Огненный Шторм", value: 12, max: 12 },
    lore: "Стаи Крыльев Рока часто возглавляются Огненными Лордами. Эти гиганты в небесах разрушают линии укреплений крыльевыми огнемётами, курсовой лазпушкой и сбросом бомб «Огненный Шторм», а благодаря герметичной конструкции способны действовать и в космических баталиях.",
    traits: ["Voidcraft", "Vector Thrusters", "VTOL"],
    weapons: [
      { w: "Flame Cannon / Огненная Пушка", role: "pilot", mount: "hull", hArc: "Левое крыло", vArc: "—", std: true },
      { w: "Flame Cannon / Огненная Пушка", role: "pilot", mount: "hull", hArc: "Правое крыло", vArc: "—", std: true },
      { w: "Lascannon (Daemon Shell) / Лазпушка (Оболочка)", role: "pilot", mount: "hull", hArc: "−15°..+15° (Корпус)", vArc: "−15°..0°", std: true },
      { w: "Firestorm Bomb / Бомба Огненный Шторм", role: "pilot", mount: "hull", hArc: "Бомбоотсек (×12)", vArc: "Вниз", std: true }
    ],
    specialRules: [
      {
        id: "specialized-shell", name: "Специализированная Оболочка", tag: "shell",
        text: "В эту оболочку можно вселить только Возвышенный Розовый Ужас или Огневика."
      },
      {
        id: "swoop-attack", name: "Налёт", tag: "active",
        text: "Огненный Лорд может за Полное Действие совершить Малый Ход и в любой момент движения две стрелковые атаки Огненной Пушкой, а затем продолжить движение. В течение этого движения он может дважды сменить высоту с приземной до низкой и обратно за свободное действие."
      },
      {
        id: "bomber", name: "Бомбардировщик", tag: "resource",
        text: "Огненный Лорд несёт до 12 бомб «Огненный Шторм» на борту. Бомбы сбрасываются на любую точку на земле, над которой самолёт пролетел в этом Ходу (даже с Высокой высоты), всегда смещаются на 1d10 м; не более 6 бомб в Ход. Одна бомба регенерируется 90 секунд (18 раундов)."
      }
    ]
  }),

  DS(F_TZEENTCH, "Зеркальный Демон / Mirrorfiend", {
    cls: "Зеркальный Демон", vtype: "walker", r: 4, god: "tzeentch", subfaction: "Тзинч",
    chassis: { type: "walker", spd: 14, strength: 50, unnaturalS: 6 }, man: 20,
    ap: [32, 32, 28], struct: 45, size: 3,
    allowedDaemons: "Только и исключительно Повелитель Перемен.",
    modifiers: "+10 WS.",
    lore: "Запертый внутри идеальной кристальной оболочки могущественный демон Тзинча жаждет вырваться и отомстить хозяевам. Однако чародеи с К’Сала умеют направлять Зеркальных Демонов в бой, обрушивая на врагов сокрушительные психические бури и отражённые кошмары.",
    traits: [{ name: "Multi-Legged", rating: 4 }],
    weapons: [
      { w: "Daemonic Mandibles / Демонические Жвалы", role: "pilot", mount: "hull", hArc: "Голова", vArc: "0", std: true }
    ],
    specialRules: [
      {
        id: "specialized-shell", name: "Специализированная Оболочка", tag: "shell",
        text: "В эту оболочку можно вселить только и исключительно Повелителя Перемен."
      },
      {
        id: "soul-mirror", name: "Зеркало Душ", tag: "aura",
        text: "Вступая в ближний бой с демоном, персонаж перед атакой проходит тест W+0 (связанные с Экклезиархией и санкционированные псайкеры получают −10), видя в полированной поверхности каждое своё неверное решение. Успех: продолжает атаку, но теряет Полудействие из-за тревог; провал: Оглушение на 1d5 раундов."
      },
      {
        id: "warp-glass", name: "Стекло Варпа", tag: "psy",
        text: "Демон внутри получает доступ ещё к +12 психосилам из списков Телепатии, Колдовства и Тзинча на свой выбор. Если он начал свой ход вне рукопашной схватки, он получает +1 ОД."
      },
      {
        id: "flight-mode", name: "Полёт", tag: "active",
        text: "Зеркальный Демон может за полудействие сменить свою ходовую на Plane (10) и за полудействие вернуться обратно."
      }
    ]
  }),

  DS(F_TZEENTCH, "Аурунтавр / Auruntaur", {
    cls: "Аурунтавр", vtype: "walker", r: 5, god: "tzeentch", subfaction: "Тзинч",
    chassis: { type: "walker", spd: 14, strength: 90, unnaturalS: 9 }, man: 20,
    ap: [40, 40, 35], struct: 90, size: 5,
    allowedDaemons: "Только и исключительно Повелитель Перемен.",
    modifiers: "+10 WS, +10 BS.",
    lore: "Лишь немного уступающий в росте титану типа «Налётчик», Аурунтавр — золотая четырёхногая машина разрушения из заклятого металла с кентавроподобным торсом из адской плоти, циклопическим красным оком и окольцованной шипами платформой, где связанные заклинаниями лучшие ученики Р’сульера вечно сдерживают демона внутри.",
    traits: [{ name: "Multi-Legged", rating: 4 }, "Reinforced Armour", "Super-Heavy"],
    weapons: [
      { w: "Runic Sword / Рунический Меч", role: "pilot", mount: "hull", hArc: "Правая рука", vArc: "2–6", std: true },
      { w: "Hand-Flamer / Демоническое Дыхание (Аурунтавр)", role: "pilot", mount: "hull", hArc: "Левая рука", vArc: "—", std: true }
    ],
    specialRules: [
      {
        id: "specialized-shell", name: "Специализированная Оболочка", tag: "shell",
        text: "В эту оболочку можно вселить только и исключительно Повелителя Перемен."
      },
      {
        id: "soul-mirror-flame", name: "Зеркало Душ", tag: "passive",
        text: "Если рука-огнемёт ранит живое существо и не убивает его сразу, цель должна пройти тест W−10 или получить 1d10 Cor (считаются полученными за провал с соответствующими последствиями). При нанесении критического урона неживым целям добавьте +1d5 к нанесённому критическому урону."
      }
    ]
  }),

  DS(F_TZEENTCH, "Серебряная Башня Тзинча / Silver Tower of Tzeentch", {
    cls: "Серебряная Башня", vtype: "aircraft", r: 5, god: "tzeentch", subfaction: "Тзинч",
    chassis: { type: "plane", spd: 9, strength: 0, unnaturalS: 0 }, man: 0,
    ap: [30, 30, 30], struct: 90, size: 6,
    dimensions: "Редкость: † (уникальная). Экипаж: до 90 000 сущностей не более Size 3 (вкл. до 80 000 траллов-псайкеров бPR 3+).",
    allowedDaemons: "Только и исключительно Герольд Тзинча или Повелитель Перемен (без суицидальной натуры).",
    modifiers: "+30 ко всем характеристикам.",
    resource: { label: "Траллы-псайкеры", value: 0, max: 80000 },
    lore: "Диковинное скопление богато украшенных башен и стройных минаретов из золота и бронзы на парящем круглом острове. Внутри сотни и тысячи псайкеров-траллов поддерживают могущество и щиты башни. Многие из них — остатки великого Просперо, а новейшие башни — творения Тзинча и демон-принцев.",
    crew: ["pilot", { role: "passenger", n: 10 }],
    traits: ["Enclosed", "Indestructible Chassis", "Reinforced Armour", "Sealed", "Super-Heavy", "Voidcraft", "VTOL", "Warded"],
    weapons: [
      { w: "Beam Of Power / Луч Силы", role: "pilot", mount: "turret", hArc: "360° (Неизвестно)", vArc: "360°", std: true },
      { w: "Bolts Of Change / Болты Перемен", role: "pilot", mount: "turret", hArc: "360° (Неизвестно)", vArc: "360°", std: true }
    ],
    specialRules: [
      {
        id: "specialized-shell", name: "Специализированная Оболочка", tag: "shell",
        text: "В эту оболочку можно вселить только и исключительно Герольда Тзинча или Повелителя Перемен. Хаотичность оболочки и даруемые ею возможности успокаивают демона и лишают его суицидальной натуры."
      },
      {
        id: "thralls", name: "Траллы", tag: "resource",
        text: "До 80 000 членов экипажа могут быть траллами-псайкерами с бPR 3+. За каждые 1800 псайкеров башня получает Магический Щит (30 AP, 10 Структуры; при разрушении эти 1800 траллов гибнут, избыток урона теряется; щиты можно держать раздельно или объединить в один). За каждые 9999 траллов демон получает +1 бPR ко всем манифестациям; всегда имеет +3 ОД на психосилы и +1 психосилу за каждого тралла. За каждую 1000 живых траллов башня получает +1 к Структуре, а за каждые 2000 — +1 к AP всех сторон."
      },
      {
        id: "chaotic-design", name: "Хаотичная Конструкция", tag: "passive",
        text: "Каждая башня уникальна. На башне всегда установлен один Луч Силы, но может быть установлено намного больше вооружения — от Болтов Перемен до огнемётов, болтеров, лазпушек и автопушек в любой форме и с любым боеприпасом (не более 36 орудий на башню)."
      },
      {
        id: "warp-conduit", name: "Проводник Варпа", tag: "active",
        text: "Если Серебряная Башня воткнута в землю, в радиусе 9 км Завеса истончается на 1 за каждые 20 000 живых траллов внутри. В этом состоянии башня работает как варп-маяк на весь субсектор, позволяя другим башням совершать варп-прыжок к ней. Извлечь себя из земли башня может, потратив три хода на Полный Ход."
      }
    ]
  }),

  DS(F_TZEENTCH, "Дробитель Душ Тзинча («Серебряный Страйдер») / Soul Grinder of Tzeentch", {
    cls: "Дробитель Душ (Тзинч)", vtype: "walker", r: 3, god: "tzeentch", subfaction: "Тзинч",
    chassis: { type: "walker", spd: 10, strength: 85, unnaturalS: 8 }, man: 10,
    ap: [35, 35, 20], struct: 55, size: 4,
    allowedDaemons: "Только и исключительно демоны Тзинча (исключительно инфернальная машина Кузни Душ).",
    modifiers: "+10 WS, +10 BS, +5 ко всем остальным характеристикам; +1 PR (или Psyker Демонический и PR 4 с 1 фундаментальным фокусом и 9 психосилами без траты опыта).",
    lore: "Посвящённый Тзинчу вариант Дробителя Душ, известный также как «Серебряный Страйдер». Окутанный колдовскими барьерами и полем непрерывных перемен, он разит врагов Атамом Души, Огнемётом Розового Пламени и Варп Взором.",
    traits: ["Onslaught", { name: "Multi-Legged", rating: 6 }, "Reinforced Armour"],
    weapons: [
      { w: "Pincer Claw (Soul Grinder) / Клешня (Дробитель Душ)", role: "pilot", mount: "hull", hArc: "Правая клешня", vArc: "2–5", std: true },
      { w: "Pincer Claw (Soul Grinder) / Клешня (Дробитель Душ)", role: "pilot", mount: "hull", hArc: "Левая клешня", vArc: "2–5", std: true },
      { w: "Soul Athame / Атам Души", role: "pilot", mount: "hull", hArc: "Рука 1", vArc: "2–4", std: true },
      { w: "Pink Flamer / Огнемёт Розового Пламени", role: "pilot", mount: "hull", hArc: "Рука 2", vArc: "—", std: true },
      { w: "Warp Gaze / Варп Взор", role: "pilot", mount: "hull", hArc: "Голова", vArc: "—", std: true }
    ],
    specialRules: [
      SG_OATH_RULE,
      {
        id: "specialized-shell", name: "Специализированная Оболочка", tag: "shell",
        text: "В эту оболочку можно вселить только и исключительно демонов Тзинча. Это исключительно инфернальная машина."
      },
      {
        id: "tzeentch-psy-gift", name: "Дар Тзинча", tag: "psy",
        text: "Демон получает +1 к PR (если он уже есть) либо Psyker (Демонический) и PR (4) с одним фундаментальным фокусом и 9 психосилами, которые может брать без траты опыта, если остальные условия выполняются."
      },
      {
        id: "field-of-change", name: "Область Трансформации", tag: "aura",
        text: "Против всех существ и техники, не относящихся к Тзинчу, начинающих свой ход в радиусе 9 м от демона, он получает свойство Change (+9) на все свои атаки."
      },
      {
        id: "mysteries-of-warp", name: "Таинства Варпа", tag: "passive",
        text: "Если в радиусе 9 м от демона нет никого, кроме его союзников, в начале своего хода он получает неперегружаемый колдовской щит-купол 1–35/–. Если на него уже действует какой-либо колдовской щит, он получает +15 к его рейтингу."
      }
    ]
  }),

  // ═══════════════ ОБОЛОЧКИ НЕДЕЛИМОГО (3) ═══════════════
  DS(F_UNDIVIDED, "Висельный Волк / Wirewolf", {
    cls: "Висельный Волк", vtype: "walker", r: 2, god: "undivided", subfaction: "Хаос Неделимый",
    chassis: { type: "walker", spd: 12, strength: 45, unnaturalS: 6 }, man: 25,
    ap: [18, 18, 18], struct: 25, size: 1,
    allowedDaemons: "Любой демон (без суицидальных тенденций; в ярости атакует всех, кроме демонических оболочек).",
    modifiers: "+5 WS, Frenzy.",
    resource: { label: "Автономность (мин)", value: 60, max: 60 },
    lore: "Отвратительная оболочка из сектора Миров Саббат: исчерченные рунами Хаоса тонкие металлические сети, формирующие образ волка или гуманоида. Применялись для террора и подавления мятежей, но зависят от подпитки в «виселицах» или у реактора, что ограничивает их автономность.",
    traits: ["Fast", { name: "Multi-Legged", rating: 4 }],
    weapons: [
      { w: "Wire Attack / Удар Проволокой", role: "pilot", mount: "hull", hArc: "Торс", vArc: "0–7", std: true }
    ],
    specialRules: [
      {
        id: "reliable-shell", name: "Надёжная Оболочка", tag: "shell",
        text: "В эту оболочку можно вселить любого демона, и он не будет стремиться совершить суицид. Однако в ярости он атакует любого в поле видимости, кроме других демонических оболочек."
      },
      {
        id: "thin-runes", name: "Тонкие Руны", tag: "active",
        text: "Демон может покидать оболочку и перемещаться в радиусе 8 м от неё в Истинной форме, используя оболочку как якорь. Если он должен погибнуть (не от Sanctified и не от Выжигания Души), он возвращается в оболочку и не может её покинуть до восстановления ран или гибели оболочки. При гибели оболочки демон высвобождается, центрируя на остове шаблон 1d10+AP лба E, Pen 3, Blast (W.b демона)."
      },
      {
        id: "power-shortage", name: "Нехватка Энергии", tag: "resource",
        text: "Нуждается в подзарядке от «виселицы» или напрямую от ядерного реактора. Без подзарядки действует 60 минут, затем получает 1 неснимаемую Усталость в минуту (игнорирует иммунитеты к усталости; 1 мин подзарядки снимает 1 Усталость). При потере сознания от усталости оболочка отключается, усталость сбрасывается, а демон выбрасывается по правилу «Тонкие Руны» до перезарядки (полная зарядка — 10 минут)."
      },
      {
        id: "mount-wirewolf", name: "Скакун", tag: "mount",
        text: "Только персонаж с Cor 30+ и Inf 35+ может оседлать Висельного Волка, питая его от своей порчи. Волк с всадником совершает Верховую Атаку (всадник своим оружием, машина — только Ударом Проволокой), а неконтролируемое желание рваться в бой в ярости пропадает."
      }
    ]
  }),

  DS(F_UNDIVIDED, "Дробитель Душ / Soul Grinder", {
    cls: "Дробитель Душ", vtype: "walker", r: 3, god: "undivided", subfaction: "Хаос Неделимый",
    chassis: { type: "walker", spd: 10, strength: 85, unnaturalS: 8 }, man: 10,
    ap: [35, 35, 20], struct: 55, size: 4,
    allowedDaemons: "Исключительно инфернальная машина Кузни Душ (демон, давший клятву на Истинном Имени).",
    modifiers: "+10 WS, +10 BS, +5 ко всем остальным характеристикам.",
    lore: "Самая известная из инфернальных машин, Дробитель Душ выступает на поле боя одновременно как тяжёлый боец ближнего боя и как артиллерия. Вооружённый огромными клешнями, варп-мечом и пушкой «Жнец», он способен крушить даже сверхтяжёлую технику вроде Лэнд Рейдеров. Отказавшиеся от вечной клятвы конкретному Богу Хаоса служат только Кузне Душ.",
    traits: ["Onslaught", { name: "Multi-Legged", rating: 6 }, "Reinforced Armour"],
    weapons: [
      { w: "Pincer Claw (Soul Grinder) / Клешня (Дробитель Душ)", role: "pilot", mount: "hull", hArc: "Правая клешня", vArc: "2–5", std: true },
      { w: "Pincer Claw (Soul Grinder) / Клешня (Дробитель Душ)", role: "pilot", mount: "hull", hArc: "Левая клешня", vArc: "2–5", std: true },
      { w: "Warp Sword / Варп Меч", role: "pilot", mount: "hull", hArc: "Рука 1", vArc: "2–4", std: true, alt: ["Warp Claw / Варп Клешня"] },
      { w: "Harvester Cannon / Пушка Жнец", role: "pilot", mount: "hull", hArc: "Рука 2", vArc: "—", std: true }
    ],
    specialRules: [
      SG_OATH_RULE,
      {
        id: "dedicated-variants", name: "Посвящённый", tag: "passive",
        text: "Дробитель Душ имеет 4 посвящённых варианта (отдельные записи в библиотеке по богам Хаоса): Слаанеш («Инфернальный Ползун»), Нургла («Чумная Туша»), Кхорна («Дробитель Черепов») и Тзинча («Серебряный Страйдер»)."
      }
    ]
  }),

  DS(F_UNDIVIDED, "Колесо Смерти / Death Wheel", {
    cls: "Колесо Смерти", vtype: "tank", r: 5, god: "undivided", subfaction: "Хаос Неделимый",
    chassis: { type: "wheeled", spd: 24, strength: 0, unnaturalS: 0 }, man: 0,
    ap: [45, 40, 35], struct: 85, size: 5,
    allowedDaemons: "Только Герольд любого Бога Хаоса (без самоубийственных тенденций).",
    modifiers: "+15 BS.",
    resource: { label: "Отмены гироскопа (за раунд)", value: 3, max: 3 },
    lore: "Во времена 13-го Чёрного Крестового Похода Абаддон выставил титанические демонические оболочки-колёса, призванные разрывать линии обороны врага скоростью, габаритами и бортовым огнём. Позднее Колёса Смерти распространились среди богатейших варбанд Хаоса.",
    traits: ["Fast", "Onslaught", "Reinforced Armour", "Siege", "Super-Heavy"],
    weapons: [
      { w: "Battle Cannon (Daemon Shell) / Боевая Пушка (Оболочка)", role: "pilot", mount: "turret", hArc: "−180°..+180° (Левая сторона)", vArc: "360°", std: true },
      { w: "Battle Cannon (Daemon Shell) / Боевая Пушка (Оболочка)", role: "pilot", mount: "turret", hArc: "+180°..−180° (Правая сторона)", vArc: "360°", std: true },
      { w: "Reaper Autocannon (Daemon Shell) / Автопушка Жнец (Оболочка)", role: "pilot", mount: "turret", hArc: "−180°..+180° (Левая сторона)", vArc: "360°", std: true },
      { w: "Reaper Autocannon (Daemon Shell) / Автопушка Жнец (Оболочка)", role: "pilot", mount: "turret", hArc: "+180°..−180° (Правая сторона)", vArc: "360°", std: true }
    ],
    specialRules: [
      {
        id: "specialized-shell", name: "Специализированная Оболочка", tag: "shell",
        text: "В эту оболочку можно вселить только Герольда любого Бога Хаоса. Оболочка крайне удобна для демона, и тот лишён обычных самоубийственных тенденций заключённых в машину демонов."
      },
      {
        id: "perfect-gyro", name: "Идеальный Гироскоп", tag: "resource",
        text: "Когда Колесо Смерти должно перевернуться, упасть или быть насильно сдвинуто, демон может отменить этот эффект. Он может отменять до 3 эффектов в раунд."
      },
      {
        id: "assault-unit", name: "Штурмовая Единица", tag: "passive",
        text: "Колесо Смерти получает свойство Wrecker (3) во время Тарана против укреплений."
      }
    ]
  })
];
