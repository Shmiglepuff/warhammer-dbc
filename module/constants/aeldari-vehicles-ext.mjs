// module/constants/aeldari-vehicles-ext.mjs
// Совместимый адаптер к единому модулю aeldari-vehicles-book.mjs.
// Сохраняет экспорты AEL_VEHICLES_RAW и AEL_VWEAPONS_RAW для обратной совместимости.

import { AELDARI_BOOK_VEHICLES, AELDARI_BOOK_WEAPONS } from "./aeldari-vehicles-book.mjs";

const FACTION_SECTION = {
  asuryani:   "I. МАШИНЫ АЭЛЬДАРИ",
  drukhari:   "II. МАШИНЫ ДРУКХАРИ",
  harlequins: "III. МАШИНЫ АРЛЕКИНОВ",
  exodites:   "IV. МАШИНЫ ЭКЗОДИТОВ"
};

export const AEL_VEHICLES_RAW = AELDARI_BOOK_VEHICLES.map(v => ({
  ru: v.name,
  en: v.en,
  r: v.r,
  section: FACTION_SECTION[v.faction] || "I. МАШИНЫ АЭЛЬДАРИ",
  group: v.subfaction,
  lore: v.lore,
  chassis: v.chassis,
  man: v.man,
  ap: v.ap,
  struct: v.struct,
  size: v.size,
  dims: v.dimensions,
  crew: v.crew,
  traits: v.traits.map(t => {
    if (typeof t === "string") return t;
    if (t.ratingLabel) return `${t.name} (${t.ratingLabel})`;
    if (t.rating3 != null) return `${t.name} (${t.rating}/${t.rating2}/${t.rating3})`;
    if (t.rating2 != null) return `${t.name} (${t.rating}/${t.rating2})`;
    if (t.rating != null) return `${t.name} (${t.rating})`;
    return t.name;
  }),
  slots: v.weapons.map((w, idx) => ({
    label: `${idx + 1}) ${w.role} / ${w.mount}`,
    role: w.role,
    mount: w.mount,
    where: "",
    hArc: w.hArc,
    vArc: w.vArc,
    weapons: [w.w, ...(w.alt || [])]
  })),
  notes: v.specialRules.map(sr => `${sr.name} — ${sr.text}`)
}));

export const AEL_VWEAPONS_RAW = AELDARI_BOOK_WEAPONS.map(w => ({
  name: w.name,
  r: w.r,
  melee: w.cls === "melee",
  rng: w.rng ?? 0,
  reach: w.cls === "melee" ? `0–${w.rng ?? 0}` : "",
  form: "",
  rof: w.rof || "",
  dmg: w.dmg || "",
  pen: String(w.pen ?? 0),
  clip: String(w.clip ?? ""),
  rld: w.rld || "",
  props: w.props || "",
  note: w.note || "",
  modes: [],
  mode0: "",
  type: w.type || "exotic"
}));
