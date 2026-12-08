// module/constants/star-view.mjs
// ─────────────────────────────────────────────────────────────────────────────
//  Общие правила ПОКАЗА небесных тел — одни и те же для листа звёздной системы
//  и для слоя системы на карте сектора: видимость улучшений, эффективные
//  ресурсы (база + улучшения), десятина, владелец, краткая сводка.
//  Лист и карта обязаны считать одинаково, поэтому правила живут здесь.
// ─────────────────────────────────────────────────────────────────────────────
import { STAR_CLASSES, BODY_SIZES, CLIMATE, HABITABILITY, ALLEGIANCE, XENOS_SPECIES, RESOURCE_TYPES,
         RESOURCE_ICONS, WORLD_ENVIRONMENTS, TITHE_GRADES, improvementOutput, improvementFlow } from "./star-system.mjs";
import { esc } from "../helpers/html.mjs";

// Видно ли улучшение зрителю: secret → после раскрытия, hidden → после разведки, иначе всегда.
export function impVisible(im, isGM, scouted, revealed) {
  return isGM || (im.secret ? !!revealed : (im.hidden ? !!scouted : true));
}
export function visibleImps(s, isGM) {
  return (s.improvements || []).filter(im => impVisible(im, isGM, s.scouted, s.revealed));
}
// HTML-подсказка улучшения (для data-tooltip): категория, описание, НЕТТО «даёт / тратит».
export function impTooltip(im, cat) {
  const lines = [`<b>${esc(im.name)}</b>${cat ? ` — <i>${cat.label}</i>` : ""}`];
  if (im.desc) lines.push(esc(im.desc));
  const fmt = (obj) => Object.entries(obj || {}).filter(([, v]) => Number(v))
    .map(([k, v]) => `${RESOURCE_TYPES[k]?.label || k} +${v}`).join(", ");
  const { gives, spends } = improvementFlow(im);
  const g = fmt(gives), s = fmt(spends);
  if (g) lines.push(`<span style="color:#8cf0a0;">Даёт: ${g}</span>`);
  if (s) lines.push(`<span style="color:#f0968a;">Тратит: ${s}</span>`);
  return lines.join("<br>");
}
// Суммарный бонус ресурсов от заданного списка улучшений (эффективное производство:
// у военных оружие не учитывается — оно тратится, а не производится).
export function bonusOf(imps) {
  const b = {};
  for (const im of (imps || [])) {
    const r = improvementOutput(im);
    for (const k of Object.keys(RESOURCE_TYPES)) if (Number(r[k])) b[k] = (b[k] || 0) + Number(r[k]);
  }
  return b;
}
// Эффективные ресурсы = база + бонус (видимых) улучшений.
export function effRes(s, imps) {
  const base = s.resources || {}; const bonus = bonusOf(imps); const out = {};
  for (const k of Object.keys(RESOURCE_TYPES)) out[k] = (Number(base[k]) || 0) + (Number(bonus[k]) || 0);
  return out;
}

// Десятина взимается только с имперских миров (или потенциально — с пустых/заброшенных).
// С ксеносов, Хаоса и независимого человечества Империум десятину не взимает вовсе.
export const IMPERIAL_ALLEG = ["imperial", "mechanicus", "astartes", "rogueTrader"];
export function titheLabel(s) {
  const a = s.allegiance;
  if (!["planet", "moon"].includes(s.bodyType)) return "";   // десятина — у миров, не у станций
  if (!a || a === "abandoned") return (s.tithe && s.tithe !== "aptusNon") ? (TITHE_GRADES[s.tithe] || s.tithe) : "";
  if (!IMPERIAL_ALLEG.includes(a)) return "";                // ксеносы / хаос / независимые люди
  if (s.tithe) return TITHE_GRADES[s.tithe] || s.tithe;
  return "Aptus Non";                                        // имперский мир без заданного уровня
}

// Планета с жизнью (для особой пометки).
export const LIFE_HAB = ["limitedEcosystem", "verdant"];
export function isLifeWorld(s) {
  return (["planet", "moon", "gasGiant"].includes(s.bodyType) && LIFE_HAB.includes(s.habitability)) || !!s.exotic;
}

export function xenosLabel(s) {
  if (!s.xenosSpecies) return "";
  return s.xenosSpecies === "other" ? (s.xenosCustom || "ксеносы") : (XENOS_SPECIES[s.xenosSpecies] || "ксеносы");
}

// Принадлежность тела: {label, key} для цветного «бейджа» владельца.
export function ownerInfo(s) {
  const a = s.allegiance;
  if (!a) return null;
  if (a === "xenos") { const xl = xenosLabel(s); return { label: xl || "Ксеносы", key: "xenos" }; }
  if (a === "mechanicus") return { label: "⚙ Механикус", key: "mechanicus" };
  if (a === "astartes") return { label: "Астартес", key: "astartes" };
  if (a === "humans") return { label: "Человечество", key: "humans" };
  if (a === "abandoned") return { label: "Заброшено", key: "abandoned" };
  if (a === "unknown") return null;
  if (a === "rogueTrader") {
    // Имя династии — только явно заданное на планете (НПС-ВТ ведёт ГМ нарративно).
    const d = s.dynasty;
    return { label: d ? `⚜ ${d}` : "Вольные Торговцы", key: "rogueTrader" };
  }
  return { label: ALLEGIANCE[a] || a, key: a };
}

// Краткая сводка-строка тела (физика + ресурсы; владелец вынесен в бейдж).
// eff — эффективные ресурсы (база + видимые улучшения).
export function bodySummary(b, eff) {
  const s = b.system || {};
  const t = s.bodyType;
  const parts = [];
  if (t === "star") parts.push(STAR_CLASSES[s.starClass] || "");
  if (t === "planet" || t === "gasGiant" || t === "moon") {
    if (s.worldEnv && s.worldEnv !== "temperate") parts.push(WORLD_ENVIRONMENTS[s.worldEnv]);
    if (s.bodySize) parts.push(BODY_SIZES[s.bodySize]);
    if (s.climate)  parts.push(CLIMATE[s.climate]);
    if (s.habitability && s.habitability !== "inhospitable") parts.push("🌱 " + HABITABILITY[s.habitability]);
  }
  return parts.filter(Boolean).join(" · ");   // только физика; ресурсы — отдельной строкой чипами
}
// Ресурсы тела чипами {label,value,icon} (эффективные = база + видимые улучшения).
export function resourceChips(eff) {
  const r = eff || {};
  return Object.entries(RESOURCE_TYPES)
    .filter(([k]) => Number(r[k]) > 0)
    .map(([k, v]) => ({ label: v.label, value: r[k], icon: RESOURCE_ICONS[k] || "" }));
}

// Имена, уже занятые в мире (для уникальности генерации).
export function worldNames() {
  const set = new Set();
  for (const a of game.actors) {
    if (a.type === "starSystem") set.add(a.name);
    for (const i of a.items) if (i.type === "celestialBody") set.add(i.name);
  }
  return set;
}

