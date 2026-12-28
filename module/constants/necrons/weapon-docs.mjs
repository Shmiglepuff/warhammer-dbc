export function parseRof(rof) {
  const parts = String(rof || "S/—/—").split("/").map(p => {
    const s = String(p || "").trim();
    if (/^[sс]$/i.test(s)) return 1;
    const n = Number(s.replace(/[^0-9]/g, ""));
    return Number.isFinite(n) ? n : 0;
  });
  return { single: parts[0] || 0, semi: parts[1] || 0, full: parts[2] || 0 };
}

export function parseDmg(dmg) {
  const raw = String(dmg || "1d10 E").trim();
  const subMatch = raw.match(/\b[EIRX]\s*\(([^)]+)\)/i);
  const typeMatch = raw.match(/\b(E|I|R|X)\b/i);
  const map = { E: "energy", I: "impact", R: "rending", X: "blast" };
  const cleanFormula = raw
    .replace(/\s*\([^)]+\)/g, "")
    .replace(/\s*\b(?:E|I|R|X)(?:\s*\/\s*(?:E|I|R|X))*\b/gi, "")
    .trim();
  return {
    damage: cleanFormula || "1d10",
    damageType: map[(typeMatch?.[1] || "E").toUpperCase()] || "energy",
    damageSubtype: subMatch?.[1]?.trim() || ""
  };
}

export function parseRarity(raw, fallback = 3) {
  const m = String(raw || "").match(/R\s*(-?\d+)/i);
  if (m) return Number(m[1]);
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

export function buildPropResolver(WEAPON_PROPERTIES) {
  const byName = new Map();
  for (const [key, def] of Object.entries(WEAPON_PROPERTIES || {})) {
    byName.set(key.toLowerCase(), key);
    for (const field of [def?.en, def?.label, def?.name]) {
      const base = String(field || "").replace(/\s*\([^)]*\)\s*$/, "").trim().toLowerCase();
      if (base) byName.set(base, key);
    }
  }
  const aliases = {
    "anti-armour": "antiArmour",
    "power field": "powerField",
    "very reliable": "veryReliable",
    "razor sharp": "razorSharp",
    "twin-linked": "twinLinked",
    "quantum lock": "quantumLock",
    "solar flare": "solarFlare",
    "void-sever": "voidSever"
  };
  for (const [a, k] of Object.entries(aliases)) {
    if (WEAPON_PROPERTIES?.[k]) byName.set(a, k);
  }
  return (str) => {
    const out = [];
    const seen = new Set();
    for (const rawTok of String(str || "").split(",")) {
      const tok = rawTok.replace(/\s*\[\+\d+\]$/,"").trim();
      if (!tok) continue;
      const m = tok.match(/^([^(]+?)(?:\s*\(([^)]+)\))?$/);
      if (!m) continue;
      const name = m[1].trim().toLowerCase();
      const key = byName.get(name);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      const inner = (m[2] || "").trim();
      const nums = inner.match(/-?\d+/g);
      const entry = { key, rating: nums?.[0] != null ? Number(nums[0]) : 0, rating2: nums?.[1] != null ? Number(nums[1]) : 0 };
      if (key === "arc" && inner.includes("/")) entry.rating2Text = inner.split("/")[1];
      out.push(entry);
    }
    return out;
  };
}

const MODES = {
  "Дестабилизатор Магистраха": [
    ["Гаусс-ланс",70,"3d10+12",14,"Gauss (3), Lance","energy"],
    ["Сингулярность",45,"2d10+10",10,"Blast (3), Graviton, Wrecker (2)","energy"]
  ],
  "Солярная Пушка Мефрит": [["Протуберанец · 4 заряда",60,"2d10+10",8,"Blast (5), Flame, Solar Flare (2)","energy"]],
  "Гравитационное Копьё": [["Грави-Сеть",50,"2d10+6",6,"Blast (4), Graviton","impact"]]
};


export function toWeaponDoc(w, parseProps) {
  const { damage, damageType, damageSubtype } = parseDmg(w.damage);
  const isMelee = w.category === "melee" || /melee|ближн/i.test(String(w.weaponClass || ""));
  const rof = isMelee ? { single: 0, semi: 0, full: 0 } : parseRof(w.rof);
  const rNum = parseRarity(w.rarity, 3);
  const rawClip = String(w.clip ?? "").trim();
  const isInfClip = rawClip === "∞";
  const clipNum = isInfClip ? 0 : (Number(rawClip.replace(/[^0-9]/g, "")) || 0);
  const propsStr = Array.isArray(w.properties) ? w.properties.join(", ") : String(w.properties || "");
  const modes = MODES[w.name] || [];
  const weaponProps = parseProps(w.name === "Дестабилизатор Магистраха" ? "Noctilith (2)" : propsStr);
  const rangeVal = isMelee
    ? (Number(String(w.reach || "1").match(/\d+(?:\.\d+)?/)?.[0]) || 1)
    : (Number(String(w.range || "0").match(/\d+/)?.[0]) || 0);
  const clsRaw = String(w.weaponClass || "");
  const weaponClass = isMelee
    ? "melee"
    : (/heavy|тяж/i.test(clsRaw) ? "heavy"
      : (/pistol|пистол/i.test(clsRaw) ? "pistol"
        : (/thrown|гран|метат/i.test(clsRaw) ? "thrown" : "basic")));
  const folder = isMelee ? "Некроны · Ближний бой" : "Некроны · Стрелковое";
  const metaBits = [
    isMelee && w.grip ? `Хват ${w.grip}` : "",
    isMelee && w.reach ? `Досяг. ${w.reach}` : "",
    isInfClip ? "Боезапас ∞" : "",
    propsStr
  ].filter(Boolean).join(" · ");

  return {
    name: w.name,
    type: "weapon",
    img: isMelee ? "systems/warhammer-dbc/assets/necron-icons/ic-enmitic.webp" : "systems/warhammer-dbc/assets/necron-icons/ic-tesla.webp",
    folder,
    system: {
      book: "necrons",
      source: w.source || "Liber Aeternum · Гл. V",
      weaponClass,
      weaponType: "exotic",
      range: rangeVal,
      reach: isMelee ? rangeVal : 0,
      balance: isMelee ? (Number(w.balance) || 0) : 0,
      grips: isMelee ? String(w.grip || "") : "",
      rof_single: rof.single,
      rof_semi: rof.semi,
      rof_full: rof.full,
      damage,
      damageType,
      damageSubtype,
      penetration: Number(w.pen) || 0,
      magazineCur: clipNum,
      magazineMax: clipNum,
      reload: isMelee ? "—" : String(w.reload || "½"),
      availability: rNum,
      quality: "common",
      special: metaBits,
      weaponProps,
      profiles: modes.map(([label, range, damage, penetration, props, type]) => ({
        label, range, damage, penetration, damageType:type, weaponProps:parseProps(props), special:props,
        rof_single:1, rof_semi:0, rof_full:0
      })),
      rangeBands: [],
      description: String(w.description || w.desc || "")
    }
  };
}
