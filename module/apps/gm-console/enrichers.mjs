// module/apps/gm-console/enrichers.mjs
// 11 интерактивных inline-тегов Warhammer 40k для Журналов, Описаний и Хаба кампании:
//   [[/check]] / [[/проверка]], [[/damage]] / [[/урон]], [[/status]] / [[/статус]],
//   [[/award]] / [[/награда]], [[/scene]] / [[/сцена]], [[/sound]] / [[/звук]],
//   [[/music]] / [[/музыка]], [[/show]] / [[/показать]], [[/clock]] / [[/часы]],
//   [[/veil]] / [[/завеса]], [[/terror]] / [[/ужас]], [[/hack]] / [[/взлом]].

import { veilShift } from "../../helpers/veil-state.mjs";
import { ensureStyle } from "../../helpers/lazy-css.mjs";
import { applyNightToScenes, sceneState } from "../../nightlords/core.mjs";
import { esc, normName, signedMod, refuse } from "./util.mjs";
import {
  getPartyActors, resolveSkillKey, resolveStatusId,
  rollSkillCheck, applyDamage, toggleCondition, grantAward, transferPartyToScene
} from "./adapter.mjs";
import {
  executeGroupSaveTag, executeTemplateTag, registerRuleEnrichers
} from "../rule-enrichers.mjs";

const CMD_MAP = Object.freeze({
  check: "check", проверка: "check", чек: "check",
  damage: "damage", урон: "damage", dmg: "damage",
  status: "status", статус: "status",
  award: "award", награда: "award",
  scene: "scene", сцена: "scene",
  sound: "sound", звук: "sound",
  music: "music", музыка: "music",
  show: "show", показать: "show",
  clock: "clock", часы: "clock", час: "clock",
  veil: "veil", завеса: "veil",
  terror: "terror", ужас: "terror",
  hack: "hack", взлом: "hack",
  wave: "wave", волна: "wave",
  trade: "trade", торговля: "trade", биржа: "trade", рынок: "trade",
  template: "template", шаблон: "template",
  groupsave: "groupsave", спасбросок: "groupsave", спас: "groupsave",
  swarm: "swarm", залп: "swarm", рой: "swarm",
  squad: "squad", отряд: "squad", когезия: "squad"
});

const CMD_META = Object.freeze({
  check:     { icon: "fa-solid fa-dice-d20",      gmOnly: false, label: "Проверка" },
  damage:    { icon: "fa-solid fa-burst",         gmOnly: true,  label: "Урон" },
  status:    { icon: "fa-solid fa-bolt",          gmOnly: true,  label: "Статус" },
  award:     { icon: "fa-solid fa-award",         gmOnly: true,  label: "Награда" },
  scene:     { icon: "fa-solid fa-map",           gmOnly: true,  label: "Сцена" },
  sound:     { icon: "fa-solid fa-volume-high",   gmOnly: true,  label: "Звук" },
  music:     { icon: "fa-solid fa-music",         gmOnly: true,  label: "Музыка" },
  show:      { icon: "fa-solid fa-image",         gmOnly: true,  label: "Показать" },
  clock:     { icon: "fa-solid fa-clock",         gmOnly: true,  label: "Часы" },
  veil:      { icon: "fa-solid fa-hand-sparkles", gmOnly: true,  label: "Завеса" },
  terror:    { icon: "fa-solid fa-skull",         gmOnly: true,  label: "Ужас" },
  hack:      { icon: "fa-solid fa-key",           gmOnly: true,  label: "Взлом" },
  wave:      { icon: "fa-solid fa-skull-crossbones", gmOnly: true, label: "Волна" },
  trade:     { icon: "fa-solid fa-scale-balanced", gmOnly: false, label: "Торговля" },
  template:  { icon: "fa-solid fa-bullseye",      gmOnly: false, label: "Шаблон" },
  groupsave: { icon: "fa-solid fa-users-shield",  gmOnly: true,  label: "Спасбросок" },
  swarm:     { icon: "fa-solid fa-crosshairs",    gmOnly: true,  label: "Залп" },
  squad:     { icon: "fa-solid fa-shield-halved", gmOnly: false, label: "Отряд" }
});

/** Разобрать строку внутри [[/...]] в структуру { cmd, args, label } (100% Node-тестируемая). */
export function parseEnricherTag(rawCmd, rawArgs = "", explicitLabel = "") {
  const cmd = CMD_MAP[normName(rawCmd)] || null;
  if (!cmd) return null;
  const args = String(rawArgs ?? "").trim();
  const meta = CMD_META[cmd];
  const label = String(explicitLabel || "").trim() || `${meta.label}${args ? `: ${args}` : ""}`;
  return { cmd, args, label, icon: meta.icon, gmOnly: meta.gmOnly };
}

function parseDamageArgs(args) {
  const dmgTypeMap = { i: "impact", r: "rending", e: "energy", x: "blast", impact: "impact", rending: "rending", energy: "energy", blast: "blast" };
  const penM = args.match(/\bpen\s*=\s*(\d+)/i);
  const locM = args.match(/\bloc\s*=\s*([^\s]+)/i);
  const cleaned = args.replace(/\b(?:pen|loc)\s*=\s*[^\s]+/gi, "").trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  const formula = parts[0] || "1d10";
  const dt = dmgTypeMap[normName(parts[1] || "")] || "impact";
  return {
    formula,
    damageType: dt,
    penetration: penM ? Number(penM[1]) : 0,
    hitLocation: locM ? locM[1] : "Торс"
  };
}

async function runEnricherAction(cmd, args) {
  const isGM = Boolean(globalThis.game?.user?.isGM);
  if (CMD_META[cmd]?.gmOnly && !isGM) return refuse("Этот интерактивный тег доступен только ведущему.");

  if (cmd === "check") {
    const modM = args.match(/([+-]?\d+)\s*$/);
    const mod = modM ? Number(modM[1]) : 0;
    const skTxt = args.replace(/([+-]?\d+)\s*$/, "").trim();
    const skillKey = resolveSkillKey(skTxt) || "awareness";
    if (isGM) {
      const m = await import("./quick-actions.mjs");
      return m.postLiveCheckPrompt({ skillKey, mod });
    }
    const ctrl = (globalThis.canvas?.tokens?.controlled ?? []).find(t => t?.actor?.isOwner)?.actor;
    const actor = ctrl || globalThis.game?.user?.character || getPartyActors().find(a => a.isOwner);
    if (!actor) return refuse("Выделите свой токен для проверки.");
    return rollSkillCheck(actor, skillKey, { mod });
  }

  if (cmd === "damage") {
    const parsed = parseDamageArgs(args);
    const toks = globalThis.canvas?.tokens?.controlled ?? [];
    if (!toks.length) return refuse("Выделите токены на сцене для применения урона.");
    const roll = await new globalThis.Roll(parsed.formula).evaluate();
    for (const t of toks) {
      if (!t.actor) continue;
      await applyDamage(t.actor, {
        rawDamage: roll.total,
        penetration: parsed.penetration,
        damageType: parsed.damageType,
        hitLocation: parsed.hitLocation,
        weaponName: `Тег: ${parsed.formula}`
      });
    }
    globalThis.ui?.notifications?.info?.(`Урон ${roll.total} (${parsed.formula}, Pen ${parsed.penetration}) применён к ${toks.length} токен(ам).`);
    return roll.total;
  }

  if (cmd === "status") {
    const m = args.match(/^([^\d]+?)(?:\s+(\d+))?$/);
    const stId = resolveStatusId(m?.[1]?.trim() || args);
    const rounds = Number(m?.[2]) || 0;
    if (!stId) return refuse(`Неизвестный статус: ${args}`);
    const toks = globalThis.canvas?.tokens?.controlled ?? [];
    if (!toks.length) return refuse("Выделите токены на сцене.");
    for (const t of toks) if (t.actor) await toggleCondition(t.actor, stId, true, rounds);
    globalThis.ui?.notifications?.info?.(`Статус «${stId}» наложен (${toks.length}).`);
    return true;
  }

  if (cmd === "award") {
    const xp = Number(args.match(/\bxp\s*=\s*([+-]?\d+)/i)?.[1]) || 0;
    const pf = Number(args.match(/\bpf\s*=\s*([+-]?\d+)/i)?.[1]) || 0;
    const fate = Number(args.match(/\bfate\s*=\s*([+-]?\d+)/i)?.[1]) || 0;
    const cor = Number(args.match(/\bcor\s*=\s*([+-]?\d+)/i)?.[1]) || 0;
    return grantAward(getPartyActors(), { xp, pf, fate, corruption: cor });
  }

  if (cmd === "scene") {
    const q = normName(args.replace(/^["«']|["»']$/g, ""));
    const sc = [...(globalThis.game?.scenes ?? [])].find(s => s.id === args || normName(s.name).includes(q));
    if (!sc) return refuse(`Сцена не найдена: ${args}`);
    return transferPartyToScene(sc.id, { activate: true });
  }

  if (cmd === "sound") {
    const m = await import("./soundboard.mjs");
    return m.playSoundByQuery(args);
  }

  if (cmd === "music") {
    const q = normName(args.replace(/^["«']|["»']$/g, ""));
    const pl = [...(globalThis.game?.playlists ?? [])].find(p => p.id === args || normName(p.name).includes(q));
    if (!pl) return refuse(`Плейлист не найден: ${args}`);
    const m = await import("./soundboard.mjs");
    return m.playMoodPlaylist(pl.id);
  }

  if (cmd === "show") {
    const q = normName(args.replace(/^["«']|["»']$/g, ""));
    const m = await import("./handouts-spotlight.mjs");
    const arch = m.readHandoutsArchive();
    const hit = arch.items.find(h => h.id === args || normName(h.title).includes(q));
    if (hit) return m.broadcastHandout(hit);
    const act = [...(globalThis.game?.actors ?? [])].find(a => a.id === args || normName(a.name).includes(q));
    if (act) return m.showArtSpotlight({ img: act.img, title: act.name });
    return m.openSpotlightDialog();
  }

  if (cmd === "clock") {
    const dm = args.match(/([+-]\d+)\s*$/);
    const delta = dm ? Number(dm[1]) : 1;
    const name = args.replace(/([+-]\d+)\s*$/, "").replace(/^["«']|["»']$/g, "").trim();
    const m = await import("./clocks-timers.mjs");
    const hit = await m.tickClock(name, delta);
    if (!hit) return refuse(`Часы не найдены: ${name}`);
    return hit;
  }

  if (cmd === "veil") {
    const m = args.match(/^([+-]?\d+)(?:\s+(.*))?$/);
    const delta = m ? Number(m[1]) : 1;
    const note = m?.[2]?.replace(/^["«']|["»']$/g, "").trim() || "Тег Завесы";
    await veilShift(delta, note);
    globalThis.ui?.notifications?.info?.(`Завеса сдвинута на ${signedMod(delta)}.`);
    return true;
  }

  if (cmd === "terror") {
    const sc = globalThis.canvas?.scene;
    if (!sc) return refuse("Нет активной сцены.");
    const lightHit = args.match(/(?:^|[\s,;|(])(bright|normal|dim|dark|яркий|свет|полутьма|тьма)(?=$|[\s,;|)])/i)?.[1] || "";
    const lightMap = { bright: "bright", normal: "normal", dim: "dim", dark: "dark", яркий: "bright", свет: "normal", полутьма: "dim", тьма: "dark" };
    const light = lightMap[normName(lightHit)] || undefined;
    const numM = args.match(/([+-]?\d+)/);
    const cur = Number(sceneState(sc)?.terror) || 0;
    const terror = numM ? Math.max(0, Math.min(10, /^[+-]/.test(numM[1]) ? cur + Number(numM[1]) : Number(numM[1]))) : undefined;
    await applyNightToScenes([sc.id], { ...(terror != null ? { terror } : {}), ...(light ? { light, syncDarkness: true } : {}), reason: "Тег Ужаса" });
    globalThis.ui?.notifications?.info?.("Параметры Ужаса и Света обновлены.");
    return true;
  }

  if (cmd === "hack") {
    return globalThis.game?.warhammerDBC?.openHackHub?.();
  }

  if (cmd === "wave") {
    const name = args.replace(/^["«']|["»']$/g, "").trim();
    const m = await import("./encounter-director.mjs");
    return name ? m.triggerEncounterWave(name, { startCombat: true }) : m.openEncounterDirector();
  }

  if (cmd === "trade") {
    const api = globalThis.game?.warhammerDBC;
    const raw = args.replace(/^["«']|["»']$/g, "").trim();
    if (!raw) return api?.openTradeExchange?.();
    const { getActiveTradeMarkets } = await import("../trade-market-editor.mjs");
    const q = normName(raw);
    const hit = getActiveTradeMarkets().find(m => normName(m.key) === q || normName(m.name).includes(q) || normName(m.short).includes(q));
    return api?.openTradeExchange?.(hit ? { marketKey: hit.key } : undefined);
  }

  if (cmd === "template") {
    return executeTemplateTag(args || "blast 4");
  }

  if (cmd === "groupsave") {
    return executeGroupSaveTag(args || "fear 0");
  }

  if (cmd === "swarm") {
    const api = globalThis.game?.warhammerDBC;
    const fn = api?.openGmSwarmDialog || api?.openSwarmSalvo || api?.openSwarmCombat || api?.openSwarmAttack || api?.openMassAttack || api?.openBattleHQ;
    if (typeof fn === "function") return fn(args ? { query: args } : undefined);
    return refuse("Инструмент залпа / роя пока не подключён.");
  }

  if (cmd === "squad") {
    const api = globalThis.game?.warhammerDBC;
    if (typeof api?.openSquadCohesion === "function") return api.openSquadCohesion();
    const m = await import("../squad-cohesion.mjs");
    return m.openSquadCohesion();
  }
  return null;
}

let _enrichersWired = false;
export function registerGmConsoleEnrichers() {
  if (_enrichersWired) return;
  _enrichersWired = true;
  registerRuleEnrichers();

  const list = globalThis.CONFIG?.TextEditor?.enrichers;
  if (Array.isArray(list)) {
    const pattern = /\[\[\/([a-zA-Zа-яА-ЯёЁ]+)(?:\s+([^\]|]+?))?\]\](?:\{([^}]+)\})?/g;
    list.push({
      pattern,
      enricher: async (match) => {
        const parsed = parseEnricherTag(match[1], match[2] || "", match[3] || "");
        if (!parsed) return null;
        const a = document.createElement("a");
        a.className = `gmc-enricher${parsed.gmOnly ? " gmc-gm-only" : ""}`;
        a.dataset.gmcEnrich = parsed.cmd;
        a.dataset.gmcArgs = parsed.args;
        a.innerHTML = `<i class="${esc(parsed.icon)}" aria-hidden="true"></i><span>${esc(parsed.label)}</span>`;
        return a;
      }
    });
  }

  if (typeof globalThis.document?.addEventListener === "function") {
    globalThis.document.addEventListener("click", (ev) => {
      const a = ev.target instanceof Element ? ev.target.closest("a.gmc-enricher[data-gmc-enrich]") : null;
      if (!a) return;
      ev.preventDefault();
      ev.stopPropagation();
      runEnricherAction(a.dataset.gmcEnrich, a.dataset.gmcArgs || "").catch(err => {
        console.error("warhammer-dbc | enricher error:", err);
        globalThis.ui?.notifications?.error?.(err?.message || "Ошибка тега");
      });
    });
  }
}

export async function openEnrichersGuideDialog() {
  await ensureStyle("gm-console");
  const DialogV2 = globalThis.foundry?.applications?.api?.DialogV2;
  const rows = [
    ["[[/check awareness -20]]", "Живой запрос проверки (ГМ) или бросок (игрок); также [[/проверка бдительность -20]]"],
    ["[[/damage 2d10+4 E pen=4 loc=Торс]]", "Бросить урон и применить через броню к выделенным токенам"],
    ["[[/status оглушен 2]]", "Наложить состояние WH_STATUSES (на 2 раунда) выделенным"],
    ["[[/award xp=200 pf=1]]", "Выдать Опыт / Фактор Прибыли / Судьбу / Порчу отряду"],
    ["[[/scene Нижний улей]]", "Перенести отряд через Нексус Сцен и активировать сцену"],
    ["[[/sound klaxon]]", "Проиграть процедурный 40k SFX всем игрокам"],
    ["[[/music Бой]]", "Переключить музыкальный плейлист"],
    ["[[/show Перехват]]", "Показать раздатку из архива или Прожектор арта актёра"],
    ["[[/clock Охота +1]]", "Продвинуть Часы прогресса"],
    ["[[/veil +2 Ритуал]]", "Сдвинуть Завесу Варпа текущей сцены"],
    ["[[/terror +1 dark]] · [[/hack]]", "Ужас/Свет сцены (Liber Noctis) или открыть Пульт Взломов ГМа"],
    ["[[/wave Засада]] / [[/волна Засада]]", "Выпустить сохранённую волну подкреплений сеткой на сцену и в бой"],
    ["[[/trade]] / [[/торговля Чёрный]]", "Открыть Биржу и Обмен (опционально — сразу на указанной площадке)"],
    ["[[/template blast 4]] / [[/шаблон spray 30]]", "Разместить умный тактический шаблон (Blast / Spray / Flame / Psychic)"],
    ["[[/groupsave fear -10]] / [[/спасбросок pinning -20]]", "Открыть диалог группового спасброска ГМа для выделенных/целевых токенов"],
    ["[[/swarm]] / [[/залп]]", "Открыть панель массового залпа / роя противников"],
    ["[[/squad]] / [[/отряд]]", "Открыть окно Отрядного режима и Когезии"],
    ["@Check[awareness+10|Обнаружить засаду]", "Кликабельный тест характеристики (wp-20, СВ-10) или навыка (dodge+0, Бдительность+10)"],
    ["@Damage[2d10+4 E Pen 6|Плазменный разряд]", "Бросок и применение урона (I/R/E/X, Pen/Прб, loc=Голова) к выделенным/целям"],
    ["@Template[blast 4|Осколочная]", "Разместить шаблон (blast / spray / flame / psychic) в 1 клик"],
    ["@GroupSave[pinning -20|Шквал огня]", "Открыть предзаполненный групповой спасбросок (fear / pinning / dodge_blast / poison)"]
  ];
  const html = `<table class="gmc-mini-tbl"><thead><tr><th>Тег</th><th>Действие</th></tr></thead><tbody>`
    + rows.map(([code, desc]) => `<tr><td><code>${esc(code)}</code></td><td>${esc(desc)}</td></tr>`).join("")
    + `</tbody></table>`;
  return DialogV2?.prompt?.({
    window: { title: "Справочник интерактивных тегов Warhammer DBC" },
    classes: ["warhammer-dbc", "wh-gmc-dlg"],
    position: { width: 680 },
    content: html,
    ok: { label: "Закрыть" },
    rejectClose: false
  });
}
