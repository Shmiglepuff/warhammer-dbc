// module/apps/rule-enrichers.mjs
// Кликабельные энричеры правил @Check[...], @Damage[...], @Template[...], @GroupSave[...]
// для Журналов, Описаний предметов, Биографий и Чата (Warhammer DBC · Foundry v14).
// Все парсеры и рендерер 100% чистые и тестируются в Node без глобалов Foundry.

import { CHARACTERISTICS } from "../constants/characteristics.mjs";
import { SKILLS_DEF } from "../constants/skills.mjs";
import { applyDamageToActor } from "../combat/damage/apply-character.mjs";
import { esc } from "../helpers/html.mjs";
import { GROUP_SAVE_PRESETS, openGroupSaveDialog } from "./group-saves.mjs";
import { extractTemplateSpecFromWeapon, placeSmartTemplate } from "./smart-templates.mjs";
import { getPartyActors, rollSkillCheck } from "./gm-console/adapter.mjs";

export const RULE_ENRICHER_PATTERN = /@(Check|Damage|Template|GroupSave)\[([^\]]+)\]/gi;

const SAFE_FORMULA_RE = /^(?:\d*[dD]\d+(?:[+\-]\d+)*|\d+)$/;
const HEX_COLOR_RE = /^#[0-9a-fA-F]{3,8}$/;
const PEN_RE = /(?:^|\s)(?:pen|прб|проб\.?)\s*(?:=|\s)\s*(\d+)(?=$|\s)/i;
const LOC_RE = /(?:^|\s)(?:loc|локация)\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s]+))/i;
const ANGLE_RE = /(?:^|\s)(?:angle|угол)\s*=\s*(\d+)(?=$|\s)/i;
const WIDTH_RE = /(?:^|\s)(?:width|ширина)\s*=\s*(\d+(?:\.\d+)?)(?=$|\s)/i;
const COLOR_RE = /(?:^|\s)(?:color|цвет)\s*=\s*(#[0-9a-fA-F]{3,8})(?=$|\s)/i;

const _norm = (s) => String(s ?? "").trim().toLowerCase().replaceAll("ё", "е").replace(/\s+/g, " ");
const _signedMod = (n) => { const v = Math.trunc(Number(n) || 0); return v > 0 ? `+${v}` : (v < 0 ? `−${Math.abs(v)}` : "+0"); };
const _splitLabel = (raw) => {
  const s = String(raw ?? "").trim();
  const idx = s.indexOf("|");
  return idx < 0 ? { body: s, explicitLabel: "" } : { body: s.slice(0, idx).trim(), explicitLabel: s.slice(idx + 1).trim() };
};

function _extractTrailingMod(body) {
  const signedM = body.match(/([+\-−–])\s*(\d+)\s*$/);
  if (signedM) return { mod: (signedM[1] === "+" ? 1 : -1) * Number(signedM[2]), head: body.slice(0, signedM.index).trim(), explicit: true };
  const zeroM = body.match(/\s+0\s*$/);
  if (zeroM) return { mod: 0, head: body.slice(0, zeroM.index).trim(), explicit: true };
  return { mod: 0, head: body.trim(), explicit: false };
}

const CHAR_ALIAS_MAP = (() => {
  const m = new Map();
  const add = (a, k) => m.set(_norm(a), k);
  for (const [k, def] of Object.entries(CHARACTERISTICS)) { add(k, k); add(def.abbr, k); add(def.label, k); }
  const extra = {
    a: "ag", i: "int", p: "per", w: "wp", f: "fel",
    бб: "ws", рукопашка: "ws", дб: "bs", стрельба: "bs", с: "s", сила: "s",
    стойк: "t", стойкость: "t", ст: "t", л: "ag", ловк: "ag", ловкость: "ag",
    и: "int", инт: "int", интеллект: "int", в: "per", восп: "per", восприятие: "per",
    св: "wp", воля: "wp", "сила воли": "wp", об: "fel", тов: "fel", общение: "fel", товарищество: "fel",
    вл: "inf", влияние: "inf"
  };
  for (const [a, k] of Object.entries(extra)) add(a, k);
  return m;
})();

const SKILL_ALIAS_MAP = (() => {
  const m = new Map();
  const add = (a, k) => m.set(_norm(a), k);
  for (const [k, def] of Object.entries(SKILLS_DEF)) { add(k, k); add(def.en, k); add(def.label, k); }
  const extra = {
    "tech-use": "techUse", "tech use": "techUse", тех: "techUse",
    "sleight-of-hand": "sleightOfHand", "sleight of hand": "sleightOfHand",
    бдит: "awareness", внимание: "awareness", укл: "dodge", пар: "parry",
    стелс: "stealth", скрыт: "stealth", мед: "medicae", медицина: "medicae",
    пси: "psyniscience", прониц: "scrutiny", команд: "command", запуг: "intimidate",
    страх: "fear", fear: "fear"
  };
  for (const [a, k] of Object.entries(extra)) add(a, k);
  return m;
})();

const DAMAGE_TYPE_MAP = Object.freeze({
  i: ["impact", "I"], impact: ["impact", "I"], у: ["impact", "I"], ударный: ["impact", "I"],
  r: ["rending", "R"], rending: ["rending", "R"], р: ["rending", "R"], режущий: ["rending", "R"], разрывающий: ["rending", "R"],
  e: ["energy", "E"], energy: ["energy", "E"], э: ["energy", "E"], энергетический: ["energy", "E"],
  x: ["blast", "X"], blast: ["blast", "X"], explosive: ["blast", "X"], в: ["blast", "X"], взрывной: ["blast", "X"],
  c: ["chemical", "C"], chem: ["chemical", "C"], chemical: ["chemical", "C"], х: ["chemical", "C"], химический: ["chemical", "C"]
});

const TEMPLATE_KIND_MAP = Object.freeze({
  blast: "blast", взрыв: "blast", barrage: "barrage", залп: "barrage",
  smoke: "smoke", дым: "smoke", haywire: "haywire", эми: "haywire", помехи: "haywire",
  spray: "spray", cone: "spray", конус: "spray", спрей: "spray", распыление: "spray",
  flame: "flame", flamer: "flame", пламя: "flame", огонь: "flame", огнемет: "flame",
  psychic: "psychic_blast", psy: "psychic_blast", пси: "psychic_blast", варп: "psychic_blast",
  psychic_blast: "psychic_blast", psy_blast: "psychic_blast",
  psychic_cone: "psychic_cone", psy_cone: "psychic_cone",
  psychic_line: "psychic_line", psy_line: "psychic_line", line: "psychic_line", линия: "psychic_line", луч: "psychic_line"
});

const GROUP_SAVE_ALIAS_MAP = Object.freeze({
  fear: "fear", страх: "fear", ужас: "fear", pinning: "pinning", подавление: "pinning",
  dodge_blast: "dodge_blast", blast: "dodge_blast", взрыв: "dodge_blast", уклонение: "dodge_blast",
  poison: "poison", toxic: "poison", яд: "poison", токсин: "poison",
  flame: "flame", fire: "flame", огонь: "flame", пламя: "flame",
  shock: "shock", stun: "shock", шок: "shock", оглушение: "shock",
  hazard: "hazard", среда: "hazard", опасность: "hazard", custom: "custom", произвольный: "custom"
});

/** Разобрать `@Check[wp-20]` / `@Check[awareness+10|Обнаружить засаду]`. */
export function parseCheckTag(raw) {
  const { body, explicitLabel } = _splitLabel(raw);
  if (!body) return null;
  const { mod, head: targetRaw } = _extractTrailingMod(body);
  if (!targetRaw) return null;

  const normTarget = _norm(targetRaw);
  const skillKey = SKILL_ALIAS_MAP.get(normTarget) || "";
  const charKey = !skillKey ? (CHAR_ALIAS_MAP.get(normTarget) || "") : (skillKey === "fear" ? "wp" : (SKILLS_DEF[skillKey]?.char || "per"));
  if (!skillKey && !charKey) return null;

  const baseLabel = skillKey
    ? (skillKey === "fear" ? "Тест Страха (WP)" : (SKILLS_DEF[skillKey]?.label || skillKey))
    : `${CHARACTERISTICS[charKey]?.label || charKey.toUpperCase()} (${CHARACTERISTICS[charKey]?.abbr || charKey.toUpperCase()})`;
  const autoLabel = `${baseLabel} ${_signedMod(mod)}`;

  return {
    kind: "check", targetKind: skillKey ? "skill" : "char", charKey, skillKey,
    resolvedKey: skillKey || `char:${charKey}`, mod,
    label: explicitLabel || autoLabel, explicitLabel: Boolean(explicitLabel),
    tooltip: `Проверка: ${autoLabel}`, icon: "fa-solid fa-dice-d20", gmOnly: false, raw: String(raw ?? "").trim()
  };
}

/** Разобрать `@Damage[2d10+4 E Pen 6|Плазменный разряд]` / `@Damage[1d10+3 I Pen 2 loc=Голова]`. */
export function parseDamageTag(raw) {
  const { body, explicitLabel } = _splitLabel(raw);
  if (!body) return null;

  let work = body, penetration = 0, hitLocation = "Торс";
  const penM = work.match(PEN_RE);
  if (penM) {
    penetration = Math.max(0, Math.trunc(Number(penM[1]) || 0));
    work = `${work.slice(0, penM.index)} ${work.slice(penM.index + penM[0].length)}`.trim();
  }
  const locM = work.match(LOC_RE);
  if (locM) {
    hitLocation = String(locM[1] || locM[2] || locM[3] || "Торс").trim() || "Торс";
    work = `${work.slice(0, locM.index)} ${work.slice(locM.index + locM[0].length)}`.trim();
  }

  const parts = work.split(/\s+/).filter(Boolean);
  if (!parts.length) return null;
  const formula = parts[0].replace(/[−–]/g, "-");
  if (!SAFE_FORMULA_RE.test(formula) || /^0+[dD]|[dD]0+(?!\d)/.test(formula)) return null;

  const [damageType, damageCode] = DAMAGE_TYPE_MAP[_norm(parts[1] || "")] || ["impact", "I"];
  const autoLabel = `${formula} ${damageCode}${penetration > 0 ? ` Прб ${penetration}` : ""}${hitLocation !== "Торс" ? ` (${hitLocation})` : ""}`;

  return {
    kind: "damage", formula, damageType, damageCode, penetration, hitLocation,
    label: explicitLabel || autoLabel, explicitLabel: Boolean(explicitLabel),
    tooltip: `Урон: ${autoLabel}`, icon: "fa-solid fa-burst", gmOnly: false, raw: String(raw ?? "").trim()
  };
}

/** Разобрать `@Template[blast 4|Осколочная]` / `@Template[spray 30|Огнемёт]` / `@Template[psychic 5]`. */
export function parseTemplateTag(raw) {
  const { body, explicitLabel } = _splitLabel(raw);
  if (!body) return null;

  let work = body, angleOverride = 0, widthOverride = 0, colorOverride = "";
  const stripOpt = (re, fn) => {
    const m = work.match(re);
    if (!m) return;
    fn(m);
    work = `${work.slice(0, m.index)} ${work.slice(m.index + m[0].length)}`.trim();
  };
  stripOpt(ANGLE_RE, m => { angleOverride = Math.max(5, Math.min(360, Number(m[1]) || 30)); });
  stripOpt(WIDTH_RE, m => { widthOverride = Math.max(1, Number(m[1]) || 2); });
  stripOpt(COLOR_RE, m => { if (HEX_COLOR_RE.test(m[1])) colorOverride = m[1]; });

  const parts = work.split(/\s+/).filter(Boolean);
  const tplKind = parts.length ? (TEMPLATE_KIND_MAP[_norm(parts[0])] || "") : "";
  if (!tplKind) return null;

  const sizeNum = Number(String(parts[1] || "").replace(/[мm°]+$/i, ""));
  const hasSize = Number.isFinite(sizeNum) && sizeNum > 0;
  const specArgs = { label: explicitLabel, color: colorOverride };

  let spec = null;
  if (tplKind === "blast") spec = extractTemplateSpecFromWeapon({ ...specArgs, blastMeters: hasSize ? sizeNum : 4 });
  else if (tplKind === "barrage" || tplKind === "smoke" || tplKind === "haywire") {
    spec = extractTemplateSpecFromWeapon({ ...specArgs, props: [{ key: tplKind, rating: hasSize ? sizeNum : 4 }] });
  } else if (tplKind === "spray") spec = extractTemplateSpecFromWeapon({ ...specArgs, isSpray: true, rangeMeters: hasSize ? sizeNum : 30 });
  else if (tplKind === "flame") spec = extractTemplateSpecFromWeapon({ ...specArgs, isFlame: true, isSpray: true, rangeMeters: hasSize ? sizeNum : 20 });
  else if (tplKind === "psychic_blast") spec = extractTemplateSpecFromWeapon({ ...specArgs, isPsychic: true, blastMeters: hasSize ? sizeNum : 5 });
  else if (tplKind === "psychic_cone") spec = extractTemplateSpecFromWeapon({ ...specArgs, isPsychic: true, isSpray: true, rangeMeters: hasSize ? sizeNum : 20 });
  else if (tplKind === "psychic_line") {
    spec = extractTemplateSpecFromWeapon({ ...specArgs, isPsychic: true, weapon: { system: { special: "line" } }, rangeMeters: hasSize ? sizeNum : 20 });
  }
  if (!spec) return null;
  if (angleOverride && spec.shapeType === "cone") spec = { ...spec, angleDeg: angleOverride };
  if (widthOverride && spec.shapeType === "line") spec = { ...spec, widthMeters: widthOverride };

  return {
    kind: "template", templateKind: tplKind, size: hasSize ? sizeNum : (spec.radiusMeters || spec.lengthMeters || 4),
    spec, label: explicitLabel || spec.label, explicitLabel: Boolean(explicitLabel),
    tooltip: `Шаблон: ${spec.label}`,
    icon: spec.flame ? "fa-solid fa-fire" : (tplKind.startsWith("psychic") ? "fa-solid fa-wand-sparkles" : "fa-solid fa-bullseye"),
    gmOnly: false, raw: String(raw ?? "").trim()
  };
}

/** Разобрать `@GroupSave[fear -10]` / `@GroupSave[pinning -20|Шквал огня]`. */
export function parseGroupSaveTag(raw) {
  const { body, explicitLabel } = _splitLabel(raw);
  if (!body) return null;
  const { mod, head: keyRaw, explicit } = _extractTrailingMod(body);
  const presetKey = keyRaw ? (GROUP_SAVE_ALIAS_MAP[_norm(keyRaw)] || "") : "";
  if (!presetKey || !GROUP_SAVE_PRESETS[presetKey]) return null;

  const preset = GROUP_SAVE_PRESETS[presetKey];
  const effMod = explicit ? mod : preset.mod;
  const title = explicitLabel || preset.label;
  const autoLabel = `${preset.label} ${_signedMod(effMod)}`;
  return {
    kind: "groupsave", presetKey, mod: effMod, title,
    label: explicitLabel || autoLabel, explicitLabel: Boolean(explicitLabel),
    tooltip: `Групповой спасбросок: ${autoLabel}`, icon: preset.icon || "fa-solid fa-users-shield",
    gmOnly: true, raw: String(raw ?? "").trim()
  };
}

/** Единый диспетчер парсера для `@Check`, `@Damage`, `@Template`, `@GroupSave`. */
export function parseRuleTag(tagName, raw) {
  const k = _norm(tagName);
  if (k === "check") return parseCheckTag(raw);
  if (k === "damage") return parseDamageTag(raw);
  if (k === "template") return parseTemplateTag(raw);
  if (k === "groupsave") return parseGroupSaveTag(raw);
  return null;
}

/** Безопасная HTML-разметка чипа тега (строгое экранирование через `esc()`). */
export function buildRuleEnricherHtml(parsed) {
  if (!parsed || typeof parsed !== "object") return "";
  const gmCls = parsed.gmOnly ? " gmc-gm-only" : "";
  return `<a class="gmc-enricher wh-rule-enricher wh-re-${esc(parsed.kind)}${gmCls}" data-wh-rule-tag="${esc(parsed.kind)}" data-wh-rule-raw="${esc(parsed.raw)}" title="${esc(parsed.tooltip || parsed.label)}"><i class="${esc(parsed.icon)}" aria-hidden="true"></i><span>${esc(parsed.label)}</span></a>`;
}

function _collectPermittedTokens() {
  const isGM = Boolean(globalThis.game?.user?.isGM);
  const canUse = (tok) => Boolean(tok?.actor && (isGM || tok.actor.isOwner === true));
  const controlled = (globalThis.canvas?.tokens?.controlled ?? []).filter(canUse);
  return controlled.length ? controlled : [...(globalThis.game?.user?.targets ?? [])].filter(canUse);
}

/** Выполнить клик по тегу `@Check[...]`. */
export async function executeCheckTag(parsedOrRaw) {
  const parsed = typeof parsedOrRaw === "string" ? parseCheckTag(parsedOrRaw) : parsedOrRaw;
  if (!parsed) return null;
  const isGM = Boolean(globalThis.game?.user?.isGM);
  const controlled = (globalThis.canvas?.tokens?.controlled ?? []).filter(t => t?.actor && (isGM || t.actor.isOwner));

  if (isGM && controlled.length === 0) {
    const m = await import("./gm-console/quick-actions.mjs");
    return m.postLiveCheckPrompt({ skillKey: parsed.resolvedKey, mod: parsed.mod, reason: parsed.explicitLabel ? parsed.label : "" });
  }
  const actor = controlled[0]?.actor || globalThis.game?.user?.character || getPartyActors().find(a => a.isOwner);
  if (!actor) { globalThis.ui?.notifications?.warn?.("Выделите свой токен для проверки."); return null; }
  return rollSkillCheck(actor, parsed.resolvedKey, { mod: parsed.mod, labelOverride: parsed.explicitLabel ? parsed.label : "" });
}

/** Выполнить клик по тегу `@Damage[...]` (GM/owner gated). */
export async function executeDamageTag(parsedOrRaw, { rollFn = null, applyFn = null } = {}) {
  const parsed = typeof parsedOrRaw === "string" ? parseDamageTag(parsedOrRaw) : parsedOrRaw;
  if (!parsed) return null;
  const targets = _collectPermittedTokens();
  if (!targets.length) {
    globalThis.ui?.notifications?.warn?.("Выделите или нацельте токены с правами ГМа или владельца.");
    return null;
  }
  let total = 0;
  if (typeof rollFn === "function") total = Math.max(0, Math.trunc(Number(await rollFn(parsed.formula)) || 0));
  else if (typeof globalThis.Roll === "function") {
    try { total = Math.max(0, Math.trunc(Number((await new globalThis.Roll(parsed.formula).evaluate()).total) || 0)); }
    catch (err) { console.warn("warhammer-dbc | rule-enrichers damage roll:", err); return null; }
  }

  const apply = typeof applyFn === "function" ? applyFn : applyDamageToActor;
  for (const tok of targets) {
    await apply(tok.actor, {
      rawDamage: total, penetration: parsed.penetration, damageType: parsed.damageType, hitLocation: parsed.hitLocation,
      weaponName: parsed.label, attackerName: "Тег урона", targetTokenUuid: String(tok.document?.uuid || tok.uuid || "")
    });
  }
  globalThis.ui?.notifications?.info?.(`Урон ${total} (${parsed.formula} ${parsed.damageCode}, Прб ${parsed.penetration}) применён (${targets.length}).`);
  return { total, count: targets.length, parsed };
}

/** Выполнить клик по тегу `@Template[...]`. */
export async function executeTemplateTag(parsedOrRaw) {
  const parsed = typeof parsedOrRaw === "string" ? parseTemplateTag(parsedOrRaw) : parsedOrRaw;
  return parsed?.spec ? placeSmartTemplate(parsed.spec) : null;
}

/** Выполнить клик по тегу `@GroupSave[...]`. */
export async function executeGroupSaveTag(parsedOrRaw) {
  const parsed = typeof parsedOrRaw === "string" ? parseGroupSaveTag(parsedOrRaw) : parsedOrRaw;
  if (!parsed) return null;
  if (globalThis.game?.user && !globalThis.game.user.isGM) {
    globalThis.ui?.notifications?.warn?.("Групповой спасбросок доступен только ведущему.");
    return null;
  }
  const controlled = [...(globalThis.canvas?.tokens?.controlled ?? [])];
  const targets = [...(globalThis.game?.user?.targets ?? [])];
  return openGroupSaveDialog({ presetKey: parsed.presetKey, mod: parsed.mod, title: parsed.title, tokens: controlled.length ? controlled : targets });
}

/** Диспетчер выполнения любого `@Tag[...]`. */
export async function executeRuleTag(tagName, raw) {
  const k = _norm(tagName);
  if (k === "check") return executeCheckTag(raw);
  if (k === "damage") return executeDamageTag(raw);
  if (k === "template") return executeTemplateTag(raw);
  if (k === "groupsave") return executeGroupSaveTag(raw);
  return null;
}

let _clickBound = false;

/** Зарегистрировать энричеры `@Check`, `@Damage`, `@Template`, `@GroupSave` и клик-делегат. */
export function registerRuleEnrichers() {
  const list = globalThis.CONFIG?.TextEditor?.enrichers;
  if (Array.isArray(list) && !list.some(e => e?._whRuleEnricher === true)) {
    list.push({
      _whRuleEnricher: true,
      pattern: RULE_ENRICHER_PATTERN,
      enricher: async (match) => {
        const parsed = parseRuleTag(match[1], match[2] || "");
        if (!parsed || typeof globalThis.document === "undefined") return null;
        const a = globalThis.document.createElement("a");
        a.className = `gmc-enricher wh-rule-enricher wh-re-${parsed.kind}${parsed.gmOnly ? " gmc-gm-only" : ""}`;
        a.dataset.whRuleTag = parsed.kind;
        a.dataset.whRuleRaw = parsed.raw;
        a.title = parsed.tooltip || parsed.label;
        const ico = globalThis.document.createElement("i");
        ico.className = parsed.icon;
        ico.setAttribute("aria-hidden", "true");
        const span = globalThis.document.createElement("span");
        span.textContent = parsed.label;
        a.append(ico, span);
        return a;
      }
    });
  }

  if (!_clickBound && typeof globalThis.document?.addEventListener === "function") {
    _clickBound = true;
    globalThis.document.addEventListener("click", (ev) => {
      const a = typeof ev.target?.closest === "function" ? ev.target.closest("a.wh-rule-enricher[data-wh-rule-tag]") : null;
      if (!a || a.dataset.busy === "1") return;
      ev.preventDefault();
      ev.stopPropagation();
      a.dataset.busy = "1";
      executeRuleTag(a.dataset.whRuleTag, a.dataset.whRuleRaw || "").catch(err => {
        console.error("warhammer-dbc | rule enricher error:", err);
        globalThis.ui?.notifications?.error?.(err?.message || "Ошибка тега правила");
      }).finally(() => { delete a.dataset.busy; });
    });
  }
}
