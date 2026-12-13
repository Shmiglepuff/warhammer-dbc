// module/sheets/character/grant-lists.mjs
// Массовая выдача стартовых Черт, Талантов, диалоги выбора и базовые импланты Механикум/Скитариев.

import { esc } from "../../helpers/html.mjs";
import { packDocs } from "../../helpers/pack-cache.mjs";
import { cleanNorm } from "../../helpers/utils.mjs";
import { Dialog, TALENT_ALIAS, TALENT_CHOICE_SEP, ruSpec, ruTalentEntry } from "./shared.mjs";
import { describeTalentEntry } from "./talent-describe.mjs";

function normImplantName(s) {
  return String(s || "")
    .replace(/[’‘`]/g, "'")
    .replace(/[–—−]/g, "-")
    .replace(/ё/gi, "е")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function sameBilingualImplant(a, b) {
  const na = normImplantName(a);
  const nb = normImplantName(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  const halves = (raw) => String(raw || "").split("/").map(normImplantName).filter(Boolean);
  const ha = halves(a), hb = halves(b);
  return ha.some(p => hb.includes(p));
}

const REPEATABLE_TALENT_RE = /\b(sound constitution|rune library|rune calculator|psy rating|weapon training|exotic weapon training|peer|enemy|resistance|hatred|infused knowledge|flesh render|lesser minion of chaos|minion of chaos|greater minion of chaos|favoured by the warp|warp lock|hardy|talented|skill mastery|characteristic training)\b|крепкое телосложение|библиотека рун|вычислитель рун|пси-?рейтинг|владение оружием|экзотическое оружие|свой среди|враг|сопротивляемость|ненависть|приспешник/i;
const REPEATABLE_TEXT_RE = /можно\s+взять\s+(?:до\s+\d+|несколько|многократно|повторно)|брать\s+(?:до\s+\d+|несколько|повторно)|multiple\s+times|more\s+than\s+once|each\s+time\s+this\s+talent\s+is\s+taken/i;

export function isStackableTalent(name = "", doc = null) {
  if (REPEATABLE_TALENT_RE.test(String(name || ""))) return true;
  const txt = `${doc?.system?.benefit || ""} ${doc?.system?.notes || ""}`;
  return REPEATABLE_TEXT_RE.test(txt);
}

export async function createTraitsFromList(actor, list, source = "") {
  if (!Array.isArray(list) || !list.length) return 0;
  const srcTrim = String(source || "").trim();
  // Защищаем от дублей только при повторном прогоне того же источника (идемпотентность).
  // Черты из других источников или выданные вручную больше не блокируют выдачу из меню.
  const sameSourceCounts = new Map();
  if (srcTrim) {
    for (const i of actor.items) {
      if (i.type !== "trait") continue;
      if (String(i.system?.source || "").trim() !== srcTrim) continue;
      sameSourceCounts.set(i.name, (sameSourceCounts.get(i.name) || 0) + 1);
    }
  }
  const toCreate = [];
  for (const t of list) {
    if (!t?.name) continue;
    const prev = sameSourceCounts.get(t.name) || 0;
    if (srcTrim && prev > 0) {
      sameSourceCounts.set(t.name, prev - 1);
      continue;
    }
    toCreate.push({
      name: t.name,
      type: "trait",
      system: {
        benefit:   t.benefit || "",
        source,
        hasRating: t.hasRating || false,
        rating:    t.rating || 0,
        effects: { charBonusStat: "", charBonusValue: 0, armourAll: 0, fearRating: 0, sizeMod: 0, ...(t.effects || {}) }
      }
    });
  }
  if (toCreate.length) await actor.createEmbeddedDocuments("Item", toCreate);
  return toCreate.length;
}

export function splitTopLevel(str) {
  const out = [];
  let depth = 0, cur = "";
  for (const ch of String(str)) {
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    if (ch === "," && depth === 0) { out.push(cur); cur = ""; }
    else cur += ch;
  }
  if (cur.trim()) out.push(cur);
  return out.map(s => s.trim()).filter(Boolean);
}

export async function createTalentsFromList(actor, list, source = "") {
  if (!Array.isArray(list) || !list.length) return 0;
  const keyOf = (n, s) => `${n}|${s || ""}`;
  const srcTrim = String(source || "").trim();
  const srcNote = srcTrim ? `Стартовый талант: ${srcTrim}` : "";
  // Считаем только таланты, уже выданные ЭТИМ же источником (чтобы повторный запуск мастера не дублировал),
  // но не блокируем выдачу из других меню, элиток, свободных выборов или при ручных дублях.
  const sameSourceCounts = new Map();
  if (srcTrim) {
    for (const i of actor.items) {
      if (i.type !== "talent") continue;
      const itemSrc = String(i.system?.source || "").trim();
      const itemNote = String(i.system?.notes || "").trim();
      if (itemSrc !== srcTrim && itemNote !== srcNote) continue;
      const k = keyOf(i.name, i.system?.specialization);
      sameSourceCounts.set(k, (sameSourceCounts.get(k) || 0) + 1);
    }
  }
  let lib = [];
  try {
    const pack = game.packs.get("warhammer-dbc.talents");
    if (pack) lib = await packDocs(pack.collection);
  } catch (e) { /* библиотека недоступна — создадим заглушки */ }
  const clean = s => String(s || "").replace(/[.;]+$/g, "").trim();
  const byEng = new Map();
  for (const d of lib) byEng.set(cleanNorm(d.name.split("/")[0]), d);
  const toCreate = [];
  for (const raw of list) {
    if (!raw) continue;
    const cleaned = clean(raw);
    const m = cleaned.match(/^([^(]+?)\s*(?:\(([^)]*)\))?\s*$/);
    const baseName = clean(m ? m[1] : cleaned);
    const spec = (m && m[2]) ? m[2].trim() : "";
    const hit = byEng.get(cleanNorm(baseName)) || byEng.get(TALENT_ALIAS[cleanNorm(baseName)] || "\0");
    const fullName = hit ? hit.name : cleaned;
    const key = keyOf(fullName, spec);
    const stackable = isStackableTalent(fullName, hit) || isStackableTalent(baseName, hit);
    const prev = sameSourceCounts.get(key) || 0;
    if (srcTrim && !stackable && prev > 0) {
      sameSourceCounts.set(key, prev - 1);
      continue;
    }
    if (hit) {
      const sys = hit.toObject().system;
      if (spec) sys.specialization = spec;
      if (source) sys.notes = srcNote;
      toCreate.push({ name: fullName, type: "talent", img: hit.img, system: sys });
    } else {
      toCreate.push({
        name: cleaned,
        type: "talent",
        system: {
          tier: 1,
          specialization: spec,
          benefit: source ? `Стартовый талант (${source}) — уточните выбор вручную.` : ""
        }
      });
    }
  }
  if (toCreate.length) await actor.createEmbeddedDocuments("Item", toCreate);
  return toCreate.length;
}

export async function buildStartingTalentPlan(rawList) {
  const entries = [];
  for (const r of (rawList || [])) for (const e of splitTopLevel(String(r))) entries.push(e);
  const real = entries.filter(e => !/\d\s*(xp|хр)/i.test(e) && !/талант/i.test(e));
  const special = entries.filter(e => !real.includes(e));

  let lib = [];
  try { const p = game.packs.get("warhammer-dbc.talents"); if (p) lib = await packDocs(p.collection); } catch (e) {}
  const clean = s => String(s || "").replace(/[.;]+$/g, "").trim();
  const byEng = new Map();
  for (const d of lib) byEng.set(cleanNorm(d.name.split("/")[0]), d);
  const find = base => byEng.get(cleanNorm(base)) || byEng.get(TALENT_ALIAS[cleanNorm(base)] || "\0");
  const optsOf = base => {
    const s = find(base)?.system?.specialization || "";
    if (!s || /люб|кажд|для каждого|организац/i.test(s)) return null;
    return s.split(",").map(x => ruSpec(x.trim())).filter(Boolean);
  };

  const fixed = [], choices = [];
  for (const e of real) {
    if (TALENT_CHOICE_SEP.test(e)) {
      const options = e.split(TALENT_CHOICE_SEP).map(s => s.trim()).filter(Boolean);
      choices.push({ type: "or", raw: e, options, optionInfo: options.map(o => describeTalentEntry(o, lib)) });
    } else {
      const m = clean(e).match(/^(.*?)\s*\(([^)]*)\)\s*$/);
      if (m && /люб/i.test(m[2])) {
        const count = parseInt((m[2].match(/\d+/) || ["1"])[0], 10) || 1;
        const base = clean(m[1]);
        choices.push({ type: "wild", raw: e, base, count, opts: optsOf(m[1]), baseInfo: describeTalentEntry(base, lib) });
      } else fixed.push(e);
    }
  }
  return { fixed, fixedInfo: fixed.map(f => describeTalentEntry(f, lib)), choices, special };
}

export async function applyStartingTalents(sheet, rawList, source = "", talentPicks = null) {
  const plan = await buildStartingTalentPlan(rawList);
  if (!plan.fixed.length && !plan.choices.length) return 0;
  const chosen = talentPicks ?? await promptTalentChoices(plan.choices, ruTalentEntry);
  return await createTalentsFromList(sheet.actor, [...plan.fixed, ...chosen], source);
}

export function promptTalentChoices(choices, nameOf = (s => String(s))) {
  if (!choices || !choices.length) return Promise.resolve([]);
  const rows = choices.map((c, i) => {
    if (c.type === "or") {
      const opts = c.options.map(o => `<option value="${esc(o)}">${esc(nameOf(o))}</option>`).join("");
      return `<div class="atk-dlg-row wtc-row"><label class="wtc-lbl">Выбор:</label><select class="wtc-sel" data-ci="${i}" data-cj="0">${opts}</select></div>`;
    }
    let inputs = "";
    for (let j = 0; j < c.count; j++) {
      if (c.opts) {
        const opts = c.opts.map(o => `<option value="${esc(o)}">${esc(o)}</option>`).join("");
        inputs += `<select class="wtc-sel wtc-mini" data-ci="${i}" data-cj="${j}">${opts}</select>`;
      } else {
        inputs += `<input type="text" class="wtc-inp" data-ci="${i}" data-cj="${j}" placeholder="специализация"/>`;
      }
    }
    return `<div class="atk-dlg-row wtc-row"><label class="wtc-lbl">${esc(nameOf(c.base))} <span class="wtc-x">×${c.count}</span></label><div class="wtc-inputs">${inputs}</div></div>`;
  }).join("");

  return new Promise(resolve => {
    new Dialog({
      title: "Выбор стартовых талантов",
      content: `<div class="wh-talent-choices"><p class="wtc-hint">Уточните таланты-выборы:</p>${rows}</div>`,
      buttons: {
        ok: {
          label: "Применить",
          callback: html => {
            const result = [];
            html.find("[data-ci]").each((_, el) => {
              const c = choices[Number(el.dataset.ci)];
              const v = String(el.value || "").trim();
              if (!v) return;
              result.push(c.type === "wild" ? `${c.base} (${v})` : v);
            });
            resolve(result);
          }
        }
      },
      default: "ok",
      close: () => resolve([])
    }, { classes: ["dialog", "warhammer-dbc", "wh-holo", "wh-talent-dialog"], width: 480 }).render(true);
  });
}

export async function grantMechanicusImplants(actor) {
  const existing = actor.items.filter(i => i.type === "implant" || i.type === "cybernetic");
  const { MECHANICUS_IMPLANTS } = await import("../../constants/implants.mjs");
  const toAdd = [], toInstall = [];
  for (const data of MECHANICUS_IMPLANTS) {
    const found = existing.find(i => sameBilingualImplant(i.name, data.name));
    if (!found) {
      const d = foundry.utils.deepClone(data);
      d.flags = { ...(d.flags || {}), "warhammer-dbc": { ...(d.flags?.["warhammer-dbc"] || {}), installed: true } };
      toAdd.push(d);
    } else if (!found.getFlag("warhammer-dbc", "installed")) {
      toInstall.push({ _id: found.id, "flags.warhammer-dbc.installed": true });
    }
  }
  if (toAdd.length) await actor.createEmbeddedDocuments("Item", toAdd);
  if (toInstall.length) await actor.updateEmbeddedDocuments("Item", toInstall);
  return toAdd.length;
}

export async function grantSkitariiWarPlate(actor) {
  const { SKITARII_WAR_PLATE } = await import("../../constants/implants.mjs");
  const found = actor.items.find(i => (i.type === "implant" || i.type === "cybernetic") && sameBilingualImplant(i.name, SKITARII_WAR_PLATE.name));
  if (found) {
    if (!found.getFlag("warhammer-dbc", "installed")) {
      await found.update({ "flags.warhammer-dbc.installed": true });
    }
    return 0;
  }
  const d = foundry.utils.deepClone(SKITARII_WAR_PLATE);
  d.flags = { "warhammer-dbc": { installed: true } };
  await actor.createEmbeddedDocuments("Item", [d]);
  return 1;
}
