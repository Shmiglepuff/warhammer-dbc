import { modifier as aet,defectCount } from "../constants/necrons/runtime.mjs";
import { release } from "./effects.mjs";
// module/necrons/cryptek-tab.mjs
// ════════════════════════════════════════════════════════════════════════
//  Вкладка «КРИПТЕК» (Liber Aeternum, Гл. IV & VII) — заменяет «ТЕХ» для Некронов-Криптеков.
//   • CR 1–6, Нодальные Заряды (I.b×2 + CR), Буфер Процессов (резервирование),
//     Импульсы Вычисления (CR 2+), Узел-Фокус (−10/+5/+10/+15), 8 Кафедр, Титул Парии,
//     Надзор Триархии, 3-колоночная Перегрузка Матрицы / Парадокс Реальности (1d10),
//     пикер всех 186 техночар + 12 Антитетических Протоколов, Война Кодов и Мастерская Гл. VII.
// ════════════════════════════════════════════════════════════════════════
import { evalTest, testOpts } from "../helpers/test.mjs";
import { evaluateFatiguePenalty } from "../helpers/fatigue.mjs";
import { applyChatMode } from "../helpers/utils.mjs";
import { esc } from "../helpers/html.mjs";
import {
  NECRON_SRC, NECRON_TRIARCH_OVERSIGHT,
  computeCryptekCR, computeMaxNodalCharges, computeMaxProcesses, computeMaxCalculationPulses
} from "../constants/necrons/core.mjs";
import {
  CRYPTEK_DISCIPLINES, CRYPTEK_ASCENSION_STEPS, CRYPTEK_FOCUS_LEVELS,
  CRYPTEK_CHAIRS, ALL_CRYPTEK_POWERS, CRYPTEK_ANTITHETICS,
  WAR_OF_CODES_ACTIONS, CRYPTEK_WORKSHOP_RANKS, SZERAS_COUNTERMEASURES,
  isMatrixOverloadRoll, lookupMatrixOverload
} from "../constants/necrons/arcana.mjs";
import { ensureStyle } from "../helpers/lazy-css.mjs";
import { necronCard } from "./console.mjs";

const SYS = "warhammer-dbc";
const DialogV2 = () => foundry.applications.api.DialogV2;

const ch = (a, k, f = "bonus") => Number(a?.system?.characteristics?.[k]?.[f]) || 0;
const post = (actor, title, body, rolls = []) => ChatMessage.create(applyChatMode({
  speaker: ChatMessage.getSpeaker({ actor }),
  rolls,
  sound: rolls.length ? CONFIG.sounds.dice : undefined,
  content: necronCard(title, body)
}));

const DISC_BY_ID = Object.fromEntries(Object.values(CRYPTEK_DISCIPLINES).map(d => [d.id, d]));
const DISC_ORDER = Object.fromEntries(CRYPTEK_DISCIPLINES.map((d, i) => [d.id, i]));
const DISC_LOOK = Object.freeze({
  general:     { color: "#5bf0a8", icon: "fa-compass-drafting", short: "Общая",       img: "systems/warhammer-dbc/assets/necron-icons/ic-arcana.webp" },
  technomancy: { color: "#2ce67a", icon: "fa-gears",            short: "Техномантия", img: "systems/warhammer-dbc/assets/necron-icons/ic-canoptek.webp" },
  chronomancy: { color: "#56e3ff", icon: "fa-hourglass-half",   short: "Хрономантия", img: "systems/warhammer-dbc/assets/necron-icons/ic-chrono.webp" },
  plasmancy:   { color: "#ffb84d", icon: "fa-bolt",             short: "Плазмантия",  img: "systems/warhammer-dbc/assets/necron-icons/ic-tesla.webp" },
  psychomancy: { color: "#c584ff", icon: "fa-eye",              short: "Психомантия", img: "systems/warhammer-dbc/assets/necron-icons/ic-veil.webp" },
  geomancy:    { color: "#e0a658", icon: "fa-mountain",         short: "Геомантия",   img: "systems/warhammer-dbc/assets/necron-icons/ic-monolith.webp" },
  noctilith:   { color: "#5eead4", icon: "fa-monument",         short: "Ноктилит",    img: "systems/warhammer-dbc/assets/necron-icons/ic-obfuscatron.webp" },
  antithetic:  { color: "#ff6464", icon: "fa-skull-crossbones", short: "Антитетика",  img: "systems/warhammer-dbc/assets/necron-icons/ic-transubjector.webp" }
});
const TAG_META = Object.freeze({
  axiom:      { text: "Аксиома",            kind: "buff" },
  theorem:    { text: "Теорема",            kind: "mod" },
  reflex:     { text: "Рефлекс",            kind: "def" },
  cascade:    { text: "Каскад",             kind: "dmg" },
  great:      { text: "Великое Уравнение",  kind: "warp" },
  antithetic: { text: "Запретный Протокол", kind: "ctrl" }
});
const ARCHIVE_SORT_MODES = Object.freeze([
  ["disc-cr", "По дисциплине и CR"],
  ["cr-asc",  "Сначала низкий CR (1 → 6)"],
  ["cr-desc", "Сначала высокий CR (6 → 1)"],
  ["xp-asc",  "По цене XP (дешевле → дороже)"],
  ["cost-asc","По затратам Зарядов ◈ ↑"],
  ["name-asc","По алфавиту (А → Я)"]
]);

const BRANCH_ORDER = (() => {
  const m = new Map();
  let idx = 0;
  for (const p of [...ALL_CRYPTEK_POWERS, ...CRYPTEK_ANTITHETICS]) {
    const k = `${p.discipline}|${p.branch || ""}`;
    if (!m.has(k)) m.set(k, idx++);
  }
  return m;
})();

/** Сортирует массив техночар Архива Криптекологии по выбранному режиму. */
export function sortCryptekArchivePowers(list, sortMode = "disc-cr") {
  const arr = [...(list || [])];
  const byName = (a, b) => String(a.name || "").localeCompare(String(b.name || ""), "ru");
  const byDisc = (a, b) => (DISC_ORDER[a.discipline] ?? 99) - (DISC_ORDER[b.discipline] ?? 99);
  const byBranch = (a, b) =>
    (BRANCH_ORDER.get(`${a.discipline}|${a.branch || ""}`) ?? 999) -
    (BRANCH_ORDER.get(`${b.discipline}|${b.branch || ""}`) ?? 999);
  if (sortMode === "cr-asc") {
    return arr.sort((a, b) => (a.cr - b.cr) || (a.xp - b.xp) || (a.cost - b.cost) || byName(a, b));
  }
  if (sortMode === "cr-desc") {
    return arr.sort((a, b) => (b.cr - a.cr) || (b.xp - a.xp) || byName(a, b));
  }
  if (sortMode === "xp-asc") {
    return arr.sort((a, b) => (a.xp - b.xp) || (a.cr - b.cr) || byName(a, b));
  }
  if (sortMode === "cost-asc") {
    return arr.sort((a, b) => (a.cost - b.cost) || (a.process - b.process) || (a.cr - b.cr) || byName(a, b));
  }
  if (sortMode === "name-asc") {
    return arr.sort((a, b) => byName(a, b) || (a.cr - b.cr));
  }
  return arr.sort((a, b) => byDisc(a, b) || byBranch(a, b) || (a.cr - b.cr) || (a.xp - b.xp) || byName(a, b));
}

function splitPowerName(raw) {
  const s = String(raw || "");
  const idx = s.indexOf(" / ");
  if (idx < 0) return { nameRu: s, nameEn: "" };
  return { nameRu: s.slice(0, idx).trim(), nameEn: s.slice(idx + 3).trim() };
}

function localizeCryptekTest(test = "") {
  return String(test || "—")
    .replace(/\bTech-Use\b/gi, "Технопользование")
    .replace(/\bCryptek Arts\b/gi, "Искусства Криптеков")
    .replace(/\bMedicae\b/gi, "Медика")
    .replace(/\bLogic\b/gi, "Логика")
    .replace(/\bAstromancy\b/gi, "Астромантия");
}

function actualCost(item) {
  const s=item?.system || {};
  const flags=item.flags?.[SYS];
  const manual=Array.isArray(flags?.manualFields) ? flags.manualFields.some(k=>["cost","cognitionCost"].includes(k)) : flags?.manualFields;
  if (s.book==="necrons" && Number(s.cost)===1 && !flags?.lockSync && !manual &&
    [...ALL_CRYPTEK_POWERS,...CRYPTEK_ANTITHETICS].some(p=>p.cost===0 && (p.fullName||p.name)===item.name)) return 0;
  return Math.max(0,Number(s.cost ?? s.cognitionCost ?? 1));
}

export function cryptekState(actor) {
  const f = actor?.getFlag?.(SYS, "cryptek") || {};
  const nf = actor?.getFlag?.(SYS, "necron") || {};
  const cr = computeCryptekCR(actor);
  const nodalMax = computeMaxNodalCharges(actor, cr);
  const procMax = computeMaxProcesses(cr);
  const pulsesMax = computeMaxCalculationPulses(actor, cr);
  const rawFocus = String(f.focus || "comm");
  const focus = ({ standard: "comm", good: "comm", master: "best" }[rawFocus]) || rawFocus;
  const focusObj = aet(actor,"focusOff") ? {name:"Сбой фокуса",mod:0} : CRYPTEK_FOCUS_LEVELS.find(x => x.id === focus) || CRYPTEK_FOCUS_LEVELS[1];

  const powers = (actor?.items ? [...actor.items] : [])
    .filter(i => i.type === "techPower" && (i.system?.cryptekCR || i.system?.cryptekTag || DISC_BY_ID[i.system?.discipline] || i.system?.discipline === "antithetic" || i.system?.source === NECRON_SRC || i.getFlag?.(SYS, "cryptekPower")))
    .map(i => {
      const s = i.system || {};
      const disc = String(s.discipline || "general");
      const discObj = DISC_BY_ID[disc];
      const look = DISC_LOOK[disc] || DISC_LOOK.general;
      const proc = Math.max(0, Number(s.process) || 0);
      const sustained = Boolean(s.sustained && proc > 0);
      const { nameRu, nameEn } = splitPowerName(i.name);
      const isAntithetic = disc === "antithetic" || s.cryptekTag === "antithetic";
      const tagKey = isAntithetic ? "antithetic" : String(s.cryptekTag || "");
      return {
        id: i.id,
        name: i.name,
        nameRu,
        nameEn,
        discipline: disc,
        discName: disc === "antithetic" ? "Антитетика (Запретные)" : (discObj?.name || disc),
        discColor: look.color,
        discIcon: look.icon,
        branch: String(s.branch || ""),
        cr: Math.max(1, Number(s.cryptekCR) || 1),
        cost: actualCost(i),
        passive: s.cryptekTag === "axiom" || s.test === "—",
        xp: Number(s.xp) || 0, prereq: (s.prereq && s.prereq !== "—") ? s.prereq : "",
        process: proc+Number(sustained && !!i.flags?.[SYS]?.excess),
        canSwitch:!!(sustained && i.flags?.[SYS]?.aeternumCast?.switchable),
        sustained,
        isAntithetic,
        tagBadge: TAG_META[tagKey] || null,
        action: String(s.action || "Полудействие"),
        range: String(s.range || "—"),
        test: String(s.test || "Tech-Use +0"),
        testRu: localizeCryptekTest(s.test || "Tech-Use +0"),
        description: String(s.description || s.effect || "")
      };
    });

  const activeProcesses = powers.filter(p => p.sustained).map(p => ({ id: p.id, name: p.name, cost: p.process }));
  const reserved = activeProcesses.reduce((acc, p) => acc + p.cost, 0);
  const procUsed = activeProcesses.length;
  const nodalSpent = Math.max(0, Math.min(nodalMax, Number(f.nodalSpent) || 0));
  const nodalAvail = Math.max(0, nodalMax - reserved - nodalSpent);
  const pulsesSpent = Math.max(0, Math.min(pulsesMax, Number(f.pulsesSpent) || 0));
  const pulsesAvail = Math.max(0, pulsesMax - pulsesSpent);
  const szeras = Array.isArray(f.szeras) ? f.szeras : [];
  const workshopRank = Math.max(1, Math.min(4, Number(f.workshopRank) || 1));

  return {
    brokenFocus:!!aet(actor,"focusOff"),alternative:!!f.alternative, manualArea:!!f.manualArea, bonusCR:aet(actor,"cr"),
    cr,
    nodalMax, nodalSpent, nodalAvail,
    procMax, procUsed, reserved, activeProcesses,
    pulsesMax, pulsesSpent, pulsesAvail,
    focus, focusObj,
    chair: String(f.chair || "none"),
    oversight: Math.max(0, Math.min(3, Number(nf.triarchOversight ?? f.oversight) || 0)),
    inTomb: Boolean(f.inTomb),
    forcing: Boolean(f.forcing), forceTwo: Boolean(f.forceTwo),
    conclaveSync: Boolean(f.conclaveSync), twoAssistants: Boolean(f.twoAssistants),
    atNode: Boolean(f.atNode), swapSkill: Boolean(f.swapSkill),
    pariahTitle: Boolean(f.pariahTitle),
    hierotekRelay: Boolean(f.hierotekRelay),
    livingMetal: Math.max(0, Number(nf.livingMetal ?? f.livingMetal) || 0),
    workshopRank,
    szeras,
    powers
  };
}

function cryptekSkill(actor, test = "", swap = false) {
  const skill = actor?.system?.skills || {};
  const g = actor?.system?.groupSkills || {};
  const lore = [...(g.scholasticLore || []), ...(g.forbiddenLore || []), ...(g.trade || [])];
  const find = re => Number(lore.find(s => re.test(String(s.specialty || s.name || "")))?.total || 0);
  const tu = { total: Number(skill.techUse?.total || 0), label: "Технопользование (I)" };
  const ca = { total: find(/криптек|cryptek/i), label: "Искусства Криптеков" };
  const best = (a,b) => a.total >= b.total ? a : b;
  if (!test) return best(tu, ca);
  if (/Astromancy/i.test(test)) return best(tu,{total:find(/астромант|astromancy/i),label:"Астромантия"});
  if (/\/ Logic/i.test(test)) return best(tu,{total:Number(skill.logic?.total || 0),label:"Логика"});
  if (/Medicae \//i.test(test)) return best(ca,{total:Number(skill.medicae?.total || 0),label:"Медика"});
  if (/^FL /i.test(test)) return {total:find(/к.?тан|c.?tan/i),label:"Запр. знания (К'Тан)"};
  if (/Tech.Use.*\/.*Cryptek Arts/i.test(test)) return best(tu,ca);
  const usesCa = /^Cryptek Arts/i.test(test);
  const chosen = usesCa !== swap ? ca : tu;
  return swap ? {total:chosen.total - 10,label:chosen.label + " (замена −10)"} : chosen;
}

// Liber Aeternum 104–105, 144. Базовый CR отвечает за доступ, эффективный — за тест.
export function cryptekModifiers(st) {
  const forcing = st.forcing ? (st.forceTwo ? 2 : 1) : 0;
  const assistants = st.conclaveSync ? (st.twoAssistants ? 2 : 1) : 0;
  const steps = Math.min(2, forcing + Number(st.inTomb) + Number(assistants === 2) + (st.bonusCR||0));
  const rank = Math.min(6, st.cr + steps);
  const mod = 10 * (Number(st.inTomb) + assistants) + Math.max(0, st.cr + steps - 6) * 5;
  return { rank, mod, forcing };
}

export function buildCryptekTabContext(actor) {
  const st = cryptekState(actor);
  const sk = cryptekSkill(actor);
  const { rank, mod: condMod } = cryptekModifiers(st);
  const crBonus = rank * 3;
  const castThreshold = sk.total + crBonus + st.focusObj.mod + condMod;
  const stepObj = CRYPTEK_ASCENSION_STEPS.find(s => s.cr === st.cr) || CRYPTEK_ASCENSION_STEPS[0];

  const nodalPips = [];
  for (let i = 0; i < st.nodalMax; i++) {
    if (i < st.nodalAvail) nodalPips.push({ state: "avail", tip: "Свободный Нодальный Заряд" });
    else if (i < st.nodalAvail + st.reserved) nodalPips.push({ state: "reserved", tip: "Зарезервирован активным Процессом" });
    else nodalPips.push({ state: "spent", tip: "Потраченный Нодальный Заряд" });
  }
  const pulsePips = Array.from({ length: st.pulsesMax }, (_, i) => ({
    state: i < st.pulsesAvail ? "pulse" : "spent"
  }));

  const discCounts = new Map();
  const byDisc = new Map();
  const fatPen = evaluateFatiguePenalty(actor, "int").penalty;
  const hay = Number(actor?.flags?.[SYS]?.necron?.haywire) || 0;

  for (const rawP of st.powers) {
    const pSk = cryptekSkill(actor, rawP.test || "Tech-Use +0", st.swapSkill);
    const mMod = String(rawP.test || "").replace(/[−–‐]/g, "-").match(/([+-]\s*\d+)/);
    const pMod = mMod ? Number(mMod[1].replace(/\s+/g, "")) : 0;
    const pThr = rawP.passive ? null : (pSk.total + crBonus + st.focusObj.mod + pMod + condMod + fatPen - (hay >= 3 ? 10 : 0));
    const p = { ...rawP, threshold: pThr, skillTip: pSk.label };
    discCounts.set(p.discipline, (discCounts.get(p.discipline) || 0) + 1);
    if (!byDisc.has(p.discipline)) byDisc.set(p.discipline, []);
    byDisc.get(p.discipline).push(p);
  }

  const discFilters = [...discCounts.entries()]
    .sort((a, b) => (DISC_ORDER[a[0]] ?? 99) - (DISC_ORDER[b[0]] ?? 99))
    .map(([id, count]) => ({
      id,
      short: DISC_LOOK[id]?.short || DISC_BY_ID[id]?.name?.split(" ")[0] || id,
      color: DISC_LOOK[id]?.color || "#2ce67a",
      count
    }));

  const discGroups = [...byDisc.entries()]
    .sort((a, b) => (DISC_ORDER[a[0]] ?? 99) - (DISC_ORDER[b[0]] ?? 99))
    .map(([id, list]) => {
      const dObj = DISC_BY_ID[id];
      const look = DISC_LOOK[id] || DISC_LOOK.general;
      const subMap = new Map();
      const sorted = list.slice().sort((a, b) => (a.cr - b.cr) || (a.xp - b.xp) || a.nameRu.localeCompare(b.nameRu, "ru"));
      for (const p of sorted) {
        const bKey = p.branch || "";
        if (!subMap.has(bKey)) subMap.set(bKey, []);
        subMap.get(bKey).push(p);
      }
      return {
        key: id,
        code: dObj?.code || "•",
        label: id === "antithetic" ? "Антитетические Протоколы" : (dObj?.name || id),
        color: look.color,
        icon: look.icon,
        count: list.length,
        subs: [...subMap.entries()].map(([label, items]) => ({ label, items }))
      };
    });

  const activeChair = st.cr >= 2 && st.chair !== "none"
    ? CRYPTEK_CHAIRS.find(c => c.id === st.chair) || null
    : null;
  const szerasMax = st.cr >= 3 ? Math.ceil(st.cr / 2) : 0;

  return {
    ...st,
    effectiveCR: rank,
    crTitle: stepObj?.title || `CR ${st.cr}`,
    crBonus,
    skillLabel: sk.label,
    castThreshold,
    focusModStr: st.focusObj.mod ? `${st.focusObj.mod > 0 ? "+" : ""}${st.focusObj.mod}` : "",
    nodalRegen: st.atNode ? st.nodalMax : st.cr * 2,
    nodalPips,
    pulsePips,
    activeChair,
    focusOptions: CRYPTEK_FOCUS_LEVELS.map(f => ({ ...f, selected: f.id === st.focus })),
    chairOptions: CRYPTEK_CHAIRS.map(c => ({ ...c, selected: c.id === st.chair })),
    oversightOptions: NECRON_TRIARCH_OVERSIGHT.map(o => ({ ...o, selected: o.level === st.oversight })),
    discFilters,
    multiDisc: discFilters.length > 1,
    discGroups,
    warOfCodes: WAR_OF_CODES_ACTIONS,
    workshopRanks: CRYPTEK_WORKSHOP_RANKS.map(r => ({ ...r, selected: r.rank === st.workshopRank })),
    szerasCount: st.szeras.length,
    szerasMax,
    szerasList: SZERAS_COUNTERMEASURES.map(s => ({ ...s, active: st.szeras.includes(s.id) }))
  };
}

const setFlag = (actor, patch) => {
  const upd = {};
  for (const [k, v] of Object.entries(patch)) upd[`flags.${SYS}.cryptek.${k}`] = v;
  return actor.update(upd);
};

async function rollOverload(actor, colOverride = null) {
  const st = cryptekState(actor);
  const { rank } = cryptekModifiers(st);
  const col = colOverride || (rank >= 6 ? "paradox" : (st.forcing || rank >= 4 ? "high" : "minor"));
  const r = await new Roll("1d10").evaluate();
  const entry = lookupMatrixOverload(r.total, col);
  const colLabel = col === "paradox" ? "Парадокс Реальности (Крупн.)" : (col === "high" ? "Перегрузка Матрицы (Средн.)" : "Локальный Сбой (Мал.)");
  await post(actor, `Перегрузка Матрицы · ${colLabel}`,
    `<div class="roll-threshold">1d10: <b>${r.total}</b> · Колонка: <b>${esc(colLabel)}</b></div>
     <div class="roll-outcome"><span class="roll-failure">${esc(entry?.title || entry?.name || "Сбой")}:</span> ${esc(entry?.effect || entry?.text || "")}</div>`, [r]);
  if(entry&&actor.isOwner&&await DialogV2().confirm({window:{title:entry.name},content:"Применить последствия к персонажу и целям в радиусе?",rejectClose:false})){
    const lines=await (await import("./matrix-events.mjs")).overflow(actor,entry,rank);
    await post(actor,entry.name,"Последствия применены. "+esc(lines.join(" · ")));
  }
}

const casting = new WeakSet();
export async function castCryptekPower(actor, itemId) {
  if (casting.has(actor)) return;
  casting.add(actor);
  try { return await resolveCryptekPower(actor, itemId); }
  finally { casting.delete(actor); }
}

async function resolveCryptekPower(actor, itemId) {
  const item = actor.items.get(itemId);
  if (!item) return;
  const st = cryptekState(actor);
  const s = item.system || {};
  if (Number(s.cryptekCR || 1) > st.cr) return ui.notifications.warn("Недостаточен базовый ранг CR.");
  if (s.cryptekTag === "axiom" || s.test === "—") return ui.notifications.info("Пассивная аксиома не требует активации.");
  const combined=s.cryptekTag==="antithetic" && / [＋+] [A-Za-z]/.test(s.test || "");
  const h=actor.flags?.[SYS]?.necron?.haywire || 0;
  if(aet(actor,"matrixLock"))return ui.notifications.warn("Перегрев Контура блокирует применение.");
  if (h>=7) return ui.notifications.warn("Криптекология заблокирована полем Haywire.");
  const { rank, mod, forcing } = cryptekModifiers(st);
  const rawCost = actualCost(item);
  const free = globalThis.game?.ready && await (await import("./passives.mjs")).freeStep(actor,item);
  const effCost = free ? 0 : Math.max(rawCost > 0 ? 1 : 0, rawCost + forcing + defectCount(actor,2) + Number(h>=5) - Number(st.inTomb && rawCost > 0));
  const carapace=/Неразрушимый Панцирь/i.test(item.name);
  const reflex=carapace && await DialogV2().confirm({window:{title:"Неразрушимый Панцирь"},content:"Активировать Рефлекс-Всплеск на следующее попадание по выбранной цели? Для поддержания Теоремы Бастиона выберите «Нет».",rejectClose:false});
  const focus=reflex ? [...(game.user.targets||[])][0]?.actor || actor : actor;
  if (reflex && !focus.isOwner) return ui.notifications.warn("Применить Рефлекс к этой цели может её владелец или ведущий.");
  const proc = reflex ? 0 : Math.max(0, Number(s.process) || 0);
  if (proc && s.sustained) return ui.notifications.warn("Процесс уже активен.");
  if (st.nodalAvail < effCost + proc) return ui.notifications.warn("Недостаточно зарядов на применение и резерв.");
  if (proc && st.procUsed >= st.procMax) return ui.notifications.warn("Достигнут лимит процессов.");
  let prepared,engine;
  if (!reflex && globalThis.game?.ready && actor.uuid) {
    engine=await import("./power-engine.mjs");
    try { prepared=await engine.preparePower(actor,item,rank); }
    catch (e) {return ui.notifications.warn(e.message);}
  }
  const sk = cryptekSkill(actor, s.test || "Tech-Use +0", st.swapSkill);
  if(combined) {
    const trade=actor.system.groupSkills?.trade?.find(v=>/техномат|technomat|некродерм/i.test(v.specialty||""));
    const steps=String(s.test).split(/ [＋+] /).map(key=>/Medicae/i.test(key)?Number(actor.system.skills?.medicae?.total||0):/Trade/i.test(key)?Number(trade?.total||0):cryptekSkill(actor,key).total);
    if(steps.some(v=>!v))return ui.notifications.warn("Для связки необходимы все навыки из карточки.");
    sk.total=Math.min(...steps);sk.label=s.test;
  }
  const m = String(s.test || "").replace(/[−–‐]/g,"-").match(/([+-]\s*\d+)/);
  const powerMod = m ? Number(m[1].replace(/\s+/g,"")) : 0;
  const fatPen = evaluateFatiguePenalty(actor, "int").penalty;
  const thr = sk.total + rank * 3 + st.focusObj.mod + powerMod + mod + fatPen - (h>=3 ? 10 : 0);
  const opts = testOpts(actor, "int");
  const r = await new Roll("1d100").evaluate();
  if(/ vs /i.test(s.test||""))opts.unnatural=Math.min(4,Number(opts.unnatural)||0);
  const t = evalTest(r.total, thr, opts);
  const overloadCol = isMatrixOverloadRoll(r.total, { defect:5*defectCount(actor,4), forcing: !!forcing, cr: rank, isAntithetic: s.discipline === "antithetic" });
  let event;
  let fizzled = false;
  let overloadHtml = "";
  const rolls = [r];
  if (overloadCol) {
    const ovRoll = await new Roll("1d10").evaluate();
    rolls.push(ovRoll);
    const colKey = typeof overloadCol === "string" ? overloadCol : (st.forcing ? "severe" : "minor");
    const entry = lookupMatrixOverload(ovRoll.total, colKey);
    event=entry;
    fizzled = !!entry?.fizzle;
    overloadHtml = `<div class="roll-outcome"><span class="roll-failure">⚡ ПЕРЕГРУЗКА МАТРИЦЫ (1d10 = ${ovRoll.total}): ${esc(entry?.title || entry?.name || "Сбой")}</span> — ${esc(entry?.effect || entry?.text || "")}</div>`;
  }
  if (proc && t.success && !fizzled) {
    const info=prepared?{c:rank,deg:t.deg,alt:prepared.alt,center:prepared.center?.id||null,targets:prepared.eligible.map(a=>a.uuid),
      switchable:["general_1","general_9","technomancy_3","chronomancy_1","chronomancy_13","psychomancy_1","noctilith_1"].includes(prepared.p.id)}:null;
    await item.update({"system.sustained":true,...(info?{["flags."+SYS+".aeternumCast"]:info}:{})});
  }
  try {
    await setFlag(actor, { nodalSpent: st.nodalSpent + effCost, forcing: false,...(!st.nodalSpent&&effCost&&globalThis.game?.time?{regenSince:game.time.worldTime}:{}) });
    if(free)await (await import("./effects.mjs")).add(actor,"freeStep","Бесплатный Фазовый Шаг",{});
  } catch (error) {
    if (proc && t.success && !fizzled) await item.update({ "system.sustained": false });
    throw error;
  }

  if (reflex && t.success && !fizzled) await focus.update({"flags.warhammer-dbc.necron.reflexCarapace":true});
  let result=[];
  if(event&&globalThis.game?.ready&&actor.isOwner)result.push(...await (await import("./matrix-events.mjs")).overflow(actor,event,rank,prepared,item));
  if (prepared && t.success && !fizzled && (prepared.eligible.length||prepared.allowEmpty) && (!proc||item.system.sustained)) {
    try {result.push(...await engine.executePower(actor,item,prepared,t.deg));}
    catch(e){console.error("Liber Aeternum",e);result=["Активация оплачена. Ошибка эффекта · "+e.message];}
  }
  await post(actor, `Техночара: ${esc(item.name)}`,
    `<div class="roll-threshold">${esc(sk.label)} (CR ${rank} · +${rank * 3}, фокус ${st.focusObj.mod}, сила ${powerMod}, условия ${mod + fatPen}): порог <b>${thr}</b>, бросок <b>${r.total}</b></div>
     <div class="roll-damage-meta">${esc(s.action || "")} · ${esc(s.range || "")} · ◈ ${effCost}${proc ? ` · Проц. ${proc}` : ""}${st.hierotekRelay ? " · Иеротек-реле (+30 м)" : ""}</div>
     <div class="roll-outcome">${t.success && !fizzled
      ? `<span class="roll-success">Техночара проявлена (${t.deg} ст.)!</span><div>${esc(s.description || s.effect || "")}</div>`
      : `<span class="roll-failure">Провал активации (${t.deg} ст.). Потрачено ${effCost}◈.</span>`}</div>${overloadHtml}<div>${result.map(line=>esc(String(line))).join("<br>")}</div>`,
    rolls);
  return true;
}

async function openCryptekPowerPicker(actor) {
  await ensureStyle("libraries");
  const all = [...ALL_CRYPTEK_POWERS, ...CRYPTEK_ANTITHETICS];
  const st = cryptekState(actor);
  const owned = new Set(st.powers.flatMap(p => [p.name.toLowerCase(), p.nameRu.toLowerCase()]));
  const isOwned = (p) => owned.has(p.fullName.toLowerCase()) || owned.has(p.name.toLowerCase());
  const byId = new Map(all.map(p => [p.id, p]));

  const discOpts = [
    `<option value="all">Все дисциплины (${all.length})</option>`,
    ...Object.values(CRYPTEK_DISCIPLINES).filter(d => d.id !== "antithetic")
      .map(d => `<option value="${d.id}">${esc(d.code)}. ${esc(d.name)} (${d.count})</option>`),
    `<option value="antithetic">✕. Антитетические Протоколы (${CRYPTEK_ANTITHETICS.length})</option>`
  ].join("");

  const crOpts = [
    `<option value="my" selected>До моего CR (${st.cr})</option>`,
    `<option value="all">Все ранги CR (1–6)</option>`,
    ...[1, 2, 3, 4, 5, 6].map(n => `<option value="eq:${n}">Только CR ${n}</option>`)
  ].join("");

  const sortOpts = ARCHIVE_SORT_MODES.map(([val, lbl]) =>
    `<option value="${val}">${esc(lbl)}</option>`
  ).join("");

  const state = {
    q: "", disc: "all", cr: "my", sort: "disc-cr",
    onlyNew: false, tagFilter: "all", selectedId: ""
  };

  const norm = s => String(s || "").toLocaleLowerCase("ru").replace(/ё/g, "е");

  const getFiltered = () => {
    const qNorm = norm(state.q).trim();
    const words = qNorm ? qNorm.split(/\s+/).filter(Boolean) : [];
    const filtered = all.filter(p => {
      if (state.disc !== "all" && p.discipline !== state.disc) return false;
      if (state.cr === "my" && p.cr > st.cr) return false;
      if (state.cr.startsWith("eq:") && p.cr !== Number(state.cr.slice(3))) return false;
      if (state.onlyNew && isOwned(p)) return false;
      if (state.tagFilter === "proc" && !p.process) return false;
      else if (state.tagFilter === "antithetic" && p.discipline !== "antithetic") return false;
      else if (state.tagFilter !== "all" && state.tagFilter !== "proc" && state.tagFilter !== "antithetic" && p.tag !== state.tagFilter) return false;
      if (words.length) {
        const hay = norm(`${p.name} ${p.en} ${p.branch} ${DISC_BY_ID[p.discipline]?.name || ""} ${p.test} ${p.action} ${p.prereq} ${p.description}`);
        if (!words.every(w => hay.includes(w))) return false;
      }
      return true;
    });
    return sortCryptekArchivePowers(filtered, state.sort);
  };

  const renderRow = (p) => {
    const look = DISC_LOOK[p.discipline] || DISC_LOOK.general;
    const has = isOwned(p);
    const locked = p.cr > st.cr;
    const sel = p.id === state.selectedId;
    const tag = TAG_META[p.discipline === "antithetic" ? "antithetic" : p.tag];
    return `<article class="pick-row crp-pk-row${sel ? " is-sel" : ""}${has ? " is-owned" : ""}${locked ? " is-locked" : ""}" data-pk-sel="${p.id}" style="--dc:${look.color}">
      <div class="pick-head">
        <span class="crp-pk-dot" style="background:${look.color}" data-tooltip="${esc(DISC_BY_ID[p.discipline]?.name || p.discipline)}"></span>
        <span class="pick-name">${esc(p.name)}</span>
        ${has ? `<span class="crp-badge is-owned">✓ Изучено</span>` : ""}
        ${tag ? `<span class="crp-badge is-tag-${tag.kind}">${esc(tag.text)}</span>` : ""}
        <span class="crp-badge">CR ${p.cr}</span>
        <span class="crp-badge">◈ ${p.cost}</span>
        ${p.process ? `<span class="crp-badge is-proc">Пр.${p.process}</span>` : ""}
        <span class="pick-req">${p.xp} XP</span>
        <button type="button" class="pick-add" data-pick-id="${p.id}" ${has || locked ? "disabled" : ""} data-tooltip="${has ? "Уже изучено" : (locked ? `Требуется базовый CR ${p.cr}` : `Добавить: ${p.name}`)}"><i class="fa-solid ${has ? "fa-check" : (locked ? "fa-lock" : "fa-plus")}"></i></button>
      </div>
    </article>`;
  };

  const renderListHtml = (items) => {
    if (!items.length) {
      return `<div class="lb-empty"><i class="fa-solid fa-atom"></i><b>Ничего не найдено</b><small>Сбросьте фильтры или выберите «Все ранги CR (1–6)».</small></div>`;
    }
    if (state.sort === "disc-cr") {
      const grouped = new Map();
      for (const p of items) {
        if (!grouped.has(p.discipline)) grouped.set(p.discipline, []);
        grouped.get(p.discipline).push(p);
      }
      return [...grouped.entries()].map(([discId, arr]) => {
        const dObj = DISC_BY_ID[discId];
        const look = DISC_LOOK[discId] || DISC_LOOK.general;
        let lastBranch = null;
        const rows = arr.map(p => {
          const br = p.branch && p.branch !== lastBranch ? `<div class="crp-pk-branch">${esc(p.branch)}</div>` : "";
          lastBranch = p.branch;
          return br + renderRow(p);
        }).join("");
        const title = discId === "antithetic" ? "✕ · Антитетические Протоколы" : `${dObj?.code || "•"} · ${dObj?.name || discId}`;
        return `<section class="pick-group" style="--dc:${look.color}">
          <button type="button" class="pick-group-head" data-pk-fold aria-expanded="true"><i class="fa-solid ${look.icon}"></i><span>${esc(title)}</span><span class="pick-count">${arr.length}</span></button>
          <div class="pick-group-body">${rows}</div>
        </section>`;
      }).join("");
    }
    if (state.sort === "cr-asc" || state.sort === "cr-desc") {
      const grouped = new Map();
      for (const p of items) {
        if (!grouped.has(p.cr)) grouped.set(p.cr, []);
        grouped.get(p.cr).push(p);
      }
      return [...grouped.entries()].map(([crVal, arr]) => `
        <section class="pick-group">
          <button type="button" class="pick-group-head" data-pk-fold aria-expanded="true"><i class="fa-solid fa-layer-group"></i><span>Ранг CR ${crVal}</span><span class="pick-count">${arr.length}</span></button>
          <div class="pick-group-body">${arr.map(renderRow).join("")}</div>
        </section>`).join("");
    }
    return `<div class="pick-group"><div class="pick-group-body">${items.map(renderRow).join("")}</div></div>`;
  };

  const renderDossierHtml = (p) => {
    if (!p) {
      return `<div class="lb-detail-empty"><i class="fa-solid fa-atom"></i><b>Выберите техночару</b><small>Здесь отображается полное уравнение, требования, стоимость и кнопка добавления в Конклав.</small></div>`;
    }
    const look = DISC_LOOK[p.discipline] || DISC_LOOK.general;
    const dObj = DISC_BY_ID[p.discipline];
    const has = isOwned(p);
    const locked = p.cr > st.cr;
    const tag = TAG_META[p.discipline === "antithetic" ? "antithetic" : p.tag];
    const stats = [
      ["Ранг", `CR ${p.cr}`],
      ["Заряды", `◈ ${p.cost}`],
      ["Процесс", p.process ? `Резерв ${p.process}` : "Мгновенно"],
      ["Цена", `${p.xp} XP`],
      ["Действие", p.action],
      ["Дальность", p.range]
    ];
    return `<div class="lb-dos crp-pk-dos" style="--dc:${look.color}">
      <header class="lb-dos-head">
        <div class="lb-dos-ico"><img src="${esc(look.img)}" alt=""/></div>
        <div class="lb-dos-title">
          <div class="lb-dos-crumb">${esc(dObj?.name || p.discipline)}${p.branch ? ` · ${esc(p.branch)}` : ""}</div>
          <h3>${esc(p.name)}</h3>
          ${p.en ? `<div class="lb-dos-sub">${esc(p.en)}</div>` : ""}
        </div>
      </header>
      <div class="lb-dos-stats">${stats.map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join("")}</div>
      <div class="crp-pk-meta-strip">
        <span><b>Тест:</b> ${esc(localizeCryptekTest(p.test))}</span>
        ${p.prereq && p.prereq !== "—" ? `<span><b>Требования:</b> ${esc(p.prereq)}</span>` : ""}
        ${tag ? `<span class="crp-badge is-tag-${tag.kind}">${esc(tag.text)}</span>` : ""}
      </div>
      <div class="lb-dos-body">${esc(p.description)}</div>
      <footer class="lb-dos-foot">
        <button type="button" class="lb-dos-cta" data-pick-id="${p.id}" ${has || locked ? "disabled" : ""}>
          <i class="fa-solid ${has ? "fa-check" : (locked ? "fa-lock" : "fa-plus")}"></i>
          ${has ? "Уже в Конклаве" : (locked ? `Требуется CR ${p.cr} (у вас CR ${st.cr})` : "Добавить в Конклав")}
        </button>
      </footer>
    </div>`;
  };

  const initItems = getFiltered();
  state.selectedId = initItems[0]?.id || "";

  const dlg = new (DialogV2())({
    window: { title: `Архив Криптекологии · Liber Aeternum (CR ${st.cr})`, icon: "fa-solid fa-atom" },
    classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-item-picker-dialog", "wh-library-browser-dialog", "crp-archive-dialog"],
    position: { width: 960, height: 680 },
    content: `<div class="wh-item-picker wh-library-browser lb-shell lb-two-col crp-pk-shell">
      <section class="lb-center">
        <div class="pick-top lb-toolbar crp-pk-toolbar">
          <div class="lb-search-wrap"><i class="fa-solid fa-magnifying-glass"></i><input type="search" class="pick-search lb-search" data-pk-q placeholder="Поиск техночары, ветки, эффекта…" autocomplete="off"/></div>
          <select class="pick-grp" data-pk-disc aria-label="Дисциплина">${discOpts}</select>
          <select class="pick-grp" data-pk-cr aria-label="Ранг CR">${crOpts}</select>
          <select class="pick-grp" data-pk-sort aria-label="Сортировка">${sortOpts}</select>
        </div>
        <div class="lb-substrip crp-pk-substrip">
          <div class="crp-pk-chips">
            <button type="button" class="crp-pk-chip" data-pk-only-new>Неизученные</button>
            <button type="button" class="crp-pk-chip is-on" data-pk-tag="all">Все типы</button>
            <button type="button" class="crp-pk-chip" data-pk-tag="proc">Процессы</button>
            <button type="button" class="crp-pk-chip" data-pk-tag="reflex">Рефлексы</button>
            <button type="button" class="crp-pk-chip" data-pk-tag="theorem">Теоремы</button>
            <button type="button" class="crp-pk-chip" data-pk-tag="axiom">Аксиомы</button>
            <button type="button" class="crp-pk-chip" data-pk-tag="antithetic">Антитетика</button>
          </div>
          <span class="crp-pk-count">Показано <b data-pk-cnt>${initItems.length}</b> из ${all.length}</span>
        </div>
        <div class="pick-list lb-list" data-pk-list>${renderListHtml(initItems)}</div>
      </section>
      <aside class="lb-detail" data-pk-detail aria-label="Досье техночары">${renderDossierHtml(byId.get(state.selectedId))}</aside>
    </div>`,
    buttons: [{ action: "close", label: "Закрыть" }]
  });
  await dlg.render(true);
  const el = dlg.element;
  if (!el) return;
  const qEl = el.querySelector("[data-pk-q]");
  const dEl = el.querySelector("[data-pk-disc]");
  const cEl = el.querySelector("[data-pk-cr]");
  const sEl = el.querySelector("[data-pk-sort]");
  const cntEl = el.querySelector("[data-pk-cnt]");
  const listEl = el.querySelector("[data-pk-list]");
  const detailEl = el.querySelector("[data-pk-detail]");

  const addPower = async (id) => {
    const p = byId.get(id);
    if (!p || isOwned(p)) return;
    if (p.cr > computeCryptekCR(actor)) return ui.notifications.warn(`Недостаточен базовый ранг CR (требуется CR ${p.cr}).`);
    owned.add(p.fullName.toLowerCase());
    owned.add(p.name.toLowerCase());
    await actor.createEmbeddedDocuments("Item", [{
      name: p.fullName,
      type: "techPower",
      img: (DISC_LOOK[p.discipline] || DISC_LOOK.general).img,
      flags: { [SYS]: { cryptekPower: p.id } },
      system: {
        book: "necrons", source: NECRON_SRC,
        discipline: p.discipline,
        branch: p.branch,
        action: p.action,
        range: p.range,
        cost: Number(p.cost ?? 1),
        cognitionCost: Number(p.cost ?? 1),
        process: Number(p.process) || 0,
        cryptekCR: p.cr,
        cryptekTag: p.tag,
        test: p.test,
        xp: p.xp,
        prereq: p.prereq,
        description: p.description,
        effect: p.description
      }
    }]);
    ui.notifications.info(`Техночара «${p.name}» добавлена в Конклав.`);
    refresh();
  };

  const refresh = () => {
    const items = getFiltered();
    if (!items.some(x => x.id === state.selectedId)) state.selectedId = items[0]?.id || "";
    if (cntEl) cntEl.textContent = String(items.length);
    if (listEl) listEl.innerHTML = renderListHtml(items);
    if (detailEl) detailEl.innerHTML = renderDossierHtml(byId.get(state.selectedId));
  };

  el.addEventListener("click", async (ev) => {
    const addBtn = ev.target.closest("[data-pick-id]");
    if (addBtn) {
      ev.preventDefault();
      ev.stopPropagation();
      return addPower(addBtn.dataset.pickId);
    }
    const foldBtn = ev.target.closest("[data-pk-fold]");
    if (foldBtn) {
      const body = foldBtn.nextElementSibling;
      const hidden = body?.classList.toggle("pick-hidden");
      foldBtn.setAttribute("aria-expanded", String(!hidden));
      return;
    }
    const rowEl = ev.target.closest("[data-pk-sel]");
    if (rowEl) {
      state.selectedId = rowEl.dataset.pkSel;
      listEl?.querySelectorAll(".crp-pk-row.is-sel").forEach(r => r.classList.remove("is-sel"));
      rowEl.classList.add("is-sel");
      if (detailEl) detailEl.innerHTML = renderDossierHtml(byId.get(state.selectedId));
      return;
    }
    const onlyBtn = ev.target.closest("[data-pk-only-new]");
    if (onlyBtn) {
      state.onlyNew = !state.onlyNew;
      onlyBtn.classList.toggle("is-on", state.onlyNew);
      return refresh();
    }
    const tagBtn = ev.target.closest("[data-pk-tag]");
    if (tagBtn) {
      state.tagFilter = tagBtn.dataset.pkTag;
      el.querySelectorAll("[data-pk-tag]").forEach(b => b.classList.toggle("is-on", b === tagBtn));
      return refresh();
    }
  });

  qEl?.addEventListener("input", () => { state.q = qEl.value || ""; refresh(); });
  dEl?.addEventListener("change", () => { state.disc = dEl.value || "all"; refresh(); });
  cEl?.addEventListener("change", () => { state.cr = cEl.value || "my"; refresh(); });
  sEl?.addEventListener("change", () => { state.sort = sEl.value || "disc-cr"; refresh(); });
}

export function bindCryptekTabListeners(sheet, html) {
  const root = html?.[0] ?? html;
  const tab = root?.matches?.(".crp-tab") ? root : root?.querySelector?.(".crp-tab");
  if (!tab || tab.dataset.crpBound) return;
  tab.dataset.crpBound = "1";
  const actor = sheet.actor;
  const editable = Boolean(sheet.isEditable);

  // Фильтр дисциплин, сворачивание секций и раскрытие строк техночар (как в ПСИ/ТЕХ)
  tab.querySelectorAll("[data-crp-disc]").forEach(btn => btn.addEventListener("click", () => {
    const pick = btn.dataset.crpDisc;
    tab.querySelectorAll("[data-crp-disc]").forEach(b => b.classList.toggle("active", b === btn));
    tab.querySelectorAll(".pgx-sec[data-disc]").forEach(sec => {
      sec.style.display = (pick === "all" || sec.dataset.disc === pick) ? "" : "none";
    });
  }));

  tab.querySelectorAll(".pgx-sec-h[data-crp-fold]").forEach(h => h.addEventListener("click", () => {
    h.closest(".pgx-sec")?.classList.toggle("is-folded");
  }));

  tab.querySelectorAll(".pgx-cryptek .pgx-row").forEach(row => row.addEventListener("click", (ev) => {
    if (ev.target.closest("button, a, input, select, label")) return;
    row.classList.toggle("is-open");
  }));

  tab.querySelector('[data-crp="open-codex"]')?.addEventListener("click", () => {
    import("./guide.mjs").then(m => m.openNecronCodex({ actor, section: "arcana" }));
  });

  tab.querySelectorAll('[data-crp="power-chat"]').forEach(btn => btn.addEventListener("click", async () => {
    const item = actor.items.get(btn.dataset.itemId);
    if (!item) return;
    const s = item.system || {};
    await post(actor, `Техночара: ${esc(item.name)}`,
      `<div class="roll-damage-meta">CR ${s.cryptekCR || 1} · ◈ ${actualCost(item)}${s.process ? ` · Проц. ${s.process}` : ""} · ${esc(s.action || "")} · ${esc(s.range || "")}</div>
       <div>${esc(s.description || s.effect || "")}</div>`);
  }));

  if (!editable) return;

  const on = (sel, fn) => tab.querySelectorAll(sel).forEach(el => el.addEventListener("click", async ev => {
    ev.preventDefault();
    if (el.disabled || el.dataset.busy === "1") return;
    el.dataset.busy = "1";
    try { await fn(el.dataset, el); } finally { delete el.dataset.busy; }
  }));

  on('[data-crp="cr-delta"]', async d => {
    const cur = computeCryptekCR(actor);
    const next = Math.max(1, Math.min(6, cur + (Number(d.d) || 0)));
    await actor.update({ [`flags.${SYS}.cryptek.cr`]: next, [`flags.${SYS}.necron.cr`]: next });
  });

  on('[data-crp="nodal-delta"]', async d => {
    const st = cryptekState(actor);
    const delta = Number(d.d) || 0;
    const nextSpent = Math.max(0, Math.min(st.nodalMax - st.reserved, st.nodalSpent - delta));
    await setFlag(actor, { nodalSpent: nextSpent });
  });

  on('[data-crp="nodal-regen"]', async () => {
    const st = cryptekState(actor);
    const gain = st.atNode ? st.nodalMax : 2 * st.cr;
    const nextSpent = Math.max(0, st.nodalSpent - gain);
    await setFlag(actor, { nodalSpent: nextSpent });
    ui.notifications.info(`${actor.name}: Нодальные Заряды восстановлены (${st.nodalMax - st.reserved - nextSpent}/${st.nodalMax}).`);
  });

  on('[data-crp="pulse-delta"]', async d => {
    const st = cryptekState(actor);
    const nextSpent = Math.max(0, Math.min(st.pulsesMax, st.pulsesSpent - (Number(d.d) || 0)));
    await setFlag(actor, { pulsesSpent: nextSpent });
  });

  on('[data-crp="pulse-reset"]', () => setFlag(actor, { pulsesSpent: 0 }));

  on('[data-crp="calibrate"]', async()=> (await import("./matrix-events.mjs")).calibrate(actor));
  on('[data-crp="switch"]', async d=> (await import("./matrix-events.mjs")).changeMode(actor,actor.items.get(d.itemId)));
  on('[data-crp="proc-stop"]', async d => {
    const item = actor.items.get(d.itemId);
    if (item) {await item.update({ "system.sustained": false });await release(item);}
  });

  on('[data-crp="proc-toggle"]', async d => {
    const item = actor.items.get(d.itemId);
    if (!item) return;
    if (!item.system?.sustained) return castCryptekPower(actor, d.itemId);
    await item.update({ "system.sustained": false });await release(item);
  });

  on('[data-crp="power-cast"]', d => castCryptekPower(actor, d.itemId));
  on('[data-crp="add-power"]', () => openCryptekPowerPicker(actor));
  on('[data-crp="overload-roll"]', () => rollOverload(actor));

  on('[data-crp="woc-roll"]', async d => {
    const act = WAR_OF_CODES_ACTIONS.find(x => x.id === d.id);
    if (!act) return;
    const st = cryptekState(actor);
    const sk = cryptekSkill(actor);
    const thr = sk.total + st.cr * 3 + evaluateFatiguePenalty(actor, "int").penalty;
    const r = await new Roll("1d100").evaluate();
    const t = evalTest(r.total, thr, testOpts(actor, "int"));
    await post(actor, `Война Кодов: ${esc(act.name)}`,
      `<div class="roll-threshold">${esc(sk.label)} +${st.cr * 3} (CR ${st.cr}): порог <b>${thr}</b>, бросок <b>${r.total}</b> — ${t.success ? `<span class="roll-success">успех ${t.deg} ст.</span>` : `<span class="roll-failure">провал ${t.deg} ст.</span>`}</div>
       <div class="roll-damage-meta">Атакующий: ${esc(act.attacker)} · Защита: ${esc(act.defender)}</div>
       <div>${esc(act.outcome)}</div>`, [r]);
  });

  on('[data-crp="lm-delta"]', async d => {
    const st = cryptekState(actor);
    const next = Math.max(0, st.livingMetal + (Number(d.d) || 0));
    await actor.update({ [`flags.${SYS}.necron.livingMetal`]: next, [`flags.${SYS}.cryptek.livingMetal`]: next });
  });

  on('[data-crp="szeras-toggle"]', async d => {
    const st = cryptekState(actor);
    const max = st.cr >= 3 ? Math.ceil(st.cr / 2) : 0;
    const set = new Set(st.szeras);
    if (set.has(d.id)) set.delete(d.id);
    else {
      if (max <= 0) return ui.notifications.warn("Школа Сераса открывается с CR 3+.");
      if (set.size >= max) return ui.notifications.warn(`Достигнут лимит Доктрин Сераса (${max} для CR ${st.cr}).`);
      set.add(d.id);
    }
    await setFlag(actor, { szeras: [...set] });
  });

  tab.querySelectorAll("[data-crp-sel]").forEach(sel => sel.addEventListener("change", async () => {
    const key = sel.dataset.crpSel;
    if (key === "oversight") {
      const lv = Number(sel.value) || 0;
      return actor.update({ [`flags.${SYS}.necron.triarchOversight`]: lv, [`flags.${SYS}.cryptek.oversight`]: lv });
    }
    if (key === "workshopRank") return setFlag(actor, { workshopRank: Number(sel.value) || 1 });
    await setFlag(actor, { [key]: sel.value });
  }));

  tab.querySelectorAll("[data-crp-chk]").forEach(chk => chk.addEventListener("change", async () => {
    await setFlag(actor, { [chk.dataset.crpChk]: Boolean(chk.checked) });
  }));
}
