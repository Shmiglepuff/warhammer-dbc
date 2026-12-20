// module/apps/gm-console/adapter.mjs
// Полная реализация 14 методов SystemAdapter для warhammer-dbc + встроенные 40k-таблицы.

import { CHARACTERISTICS } from "../../constants/characteristics.mjs";
import { isAeldariBranch } from "../../constants/aeldari-branches.mjs";
import { fastLearnerPctFromActor, applyFastLearnerXp } from "../../constants/fast-learner.mjs";
import { SKILLS_DEF, GROUP_SKILLS_DEF } from "../../constants/skills.mjs";
import { evalTest, rollTest, testOpts, testNotes } from "../../helpers/test.mjs";
import { evaluateFatiguePenalty } from "../../helpers/fatigue.mjs";
import { WH_STATUSES } from "../../combat/statuses.mjs";
import { applyDamageToActor } from "../../combat/damage/apply-character.mjs";
import { executeQuickAttack } from "../../combat/auto-combat/quick-attack.mjs";
import { execSceneTeleport } from "../nexus/teleport.mjs";
import { resolveSheetItemIcon } from "../../helpers/hud-icons.mjs";
import { SYS, esc, safeImg, normName, compareRu, setting, signedMod, plural, randomId } from "./util.mjs";
import { postSimpleCard } from "./cards.mjs";

const STATUS_BY_ID = new Map(WH_STATUSES.map(s => [s.id, s]));

/** Маппинг RU/EN алиасов навыков и характеристик для Ctrl+K, Enrichers и слэш-команд. */
const SKILL_ALIAS_MAP = (() => {
  const m = new Map();
  const add = (alias, key) => m.set(normName(alias), key);
  for (const [k, def] of Object.entries(SKILLS_DEF)) {
    add(k, k);
    add(def.label, k);
  }
  for (const [k, def] of Object.entries(CHARACTERISTICS)) {
    add(k, `char:${k}`);
    add(def.abbr, `char:${k}`);
    add(def.label, `char:${k}`);
  }
  // Дополнительные разговорные сокращения
  add("бдит", "awareness"); add("внимание", "awareness"); add("внимательность", "awareness");
  add("укл", "dodge"); add("уклониться", "dodge");
  add("пар", "parry"); add("парир", "parry");
  add("скрыт", "stealth"); add("стелс", "stealth");
  add("тех", "techUse"); add("техника", "techUse"); add("техпользование", "techUse"); add("tech-use", "techUse");
  add("мед", "medicae"); add("медицина", "medicae");
  add("пси", "psyniscience"); add("психо", "psyniscience");
  add("прониц", "scrutiny"); add("обман", "deceive"); add("обаяние", "charm");
  add("команд", "command"); add("запуг", "intimidate"); add("допрос", "interrogate");
  add("дознание", "inquiry"); add("безопасность", "security"); add("взлом", "security");
  add("ловкость рук", "sleightOfHand"); add("sleight-of-hand", "sleightOfHand");
  add("выживание", "survival"); add("атлетика", "athletics"); add("акробатика", "acrobatics");
  add("логика", "logic"); add("коммерция", "commerce");
  add("рукопашка", "char:ws"); add("бб", "char:ws");
  add("стрельба", "char:bs"); add("дб", "char:bs");
  add("сила", "char:s"); add("стойкость", "char:t"); add("ловкость", "char:ag"); add("a", "char:ag");
  add("интеллект", "char:int"); add("инт", "char:int"); add("i", "char:int");
  add("восприятие", "char:per"); add("восп", "char:per"); add("p", "char:per");
  add("воля", "char:wp"); add("сила воли", "char:wp"); add("w", "char:wp");
  add("товарищество", "char:fel"); add("общение", "char:fel"); add("f", "char:fel");
  add("влияние", "char:inf");
  add("страх", "fear"); add("fear", "fear");
  return m;
})();

/** Маппинг RU/EN алиасов состояний WH_STATUSES. */
const STATUS_ALIAS_MAP = (() => {
  const m = new Map();
  for (const s of WH_STATUSES) {
    m.set(normName(s.id), s.id);
    m.set(normName(s.name), s.id);
  }
  const extra = {
    "оглушение": "stunned", "стан": "stunned", "stun": "stunned",
    "лежа": "prone", "сбит с ног": "prone", "упал": "prone",
    "кровь": "bleeding", "кровоток": "bleeding", "bleed": "bleeding",
    "огонь": "burning", "пожар": "burning", "горит": "burning", "fire": "burning", "burn": "burning",
    "подавление": "pinned", "прижат": "pinned", "pin": "pinned",
    "слепой": "blinded", "слепота": "blinded", "blind": "blinded",
    "глухой": "deafened", "оглохший": "deafened", "deaf": "deafened",
    "устал": "fatigued", "усталость": "fatigued", "fatigue": "fatigued",
    "яд": "poisoned", "отравление": "poisoned", "poison": "poisoned",
    "рад": "radiation", "радиация": "radiation",
    "ярость": "frenzied", "frenzy": "frenzied",
    "смерть": "dead", "убит": "dead", "мертв": "dead",
    "без сознания": "unconscious", "отключка": "unconscious",
    "невидимость": "invisible", "инвиз": "invisible"
  };
  for (const [k, v] of Object.entries(extra)) m.set(normName(k), v);
  return m;
})();

export function resolveSkillKey(raw) {
  const s = String(raw ?? "").trim();
  if (!s) return null;
  if (SKILLS_DEF[s] || s === "fear") return s;
  if (s.startsWith("char:") && CHARACTERISTICS[s.slice(5)]) return s;
  if (s.startsWith("grp:")) return s;
  const hit = SKILL_ALIAS_MAP.get(normName(s));
  if (hit) return hit;
  // Подстрочный поиск по русским/английским названиям
  const q = normName(s);
  for (const [alias, key] of SKILL_ALIAS_MAP.entries()) {
    if (alias.startsWith(q) && q.length >= 3) return key;
  }
  return null;
}

export function resolveStatusId(raw) {
  const q = normName(raw);
  if (!q) return null;
  if (STATUS_ALIAS_MAP.has(q)) return STATUS_ALIAS_MAP.get(q);
  for (const [alias, id] of STATUS_ALIAS_MAP.entries()) {
    if (alias.startsWith(q) && q.length >= 3) return id;
  }
  return null;
}

/** 1. Список персонажей партии (учитывает gmcPartyOverride). */
export function getPartyActors() {
  const actors = globalThis.game?.actors?.contents ?? [...(globalThis.game?.actors ?? [])];
  const ov = setting("gmcPartyOverride", { include: [], exclude: [], showAllPc: false }) || {};
  const include = new Set(Array.isArray(ov.include) ? ov.include : []);
  const exclude = new Set(Array.isArray(ov.exclude) ? ov.exclude : []);
  const showAll = Boolean(ov.showAllPc);

  const list = actors.filter(a => {
    if (!a || a.type !== "character") return false;
    if (exclude.has(a.id)) return false;
    if (include.has(a.id)) return true;
    if (showAll) return !a.system?.minorNpc;
    return Boolean(a.hasPlayerOwner);
  });
  return list.sort((a, b) => compareRu(a.name, b.name));
}

/** Вспомогательный расчёт актуального порога навыка/характеристики актёра. */
export function computeSkillInfo(actor, skillKey) {
  const sys = actor?.system || {};
  if (skillKey === "fear") {
    const wp = Number(sys.characteristics?.wp?.total) || Number(sys.characteristics?.wp?.base) || 30;
    return { key: "fear", label: "Тест Страха (WP)", charKey: "wp", threshold: wp, isGroup: false };
  }
  if (skillKey.startsWith("char:")) {
    const ck = skillKey.slice(5);
    const cdef = CHARACTERISTICS[ck];
    const ch = sys.characteristics?.[ck] || {};
    const total = Number(ch.total) || ((Number(ch.base) || 0) + (Number(ch.advance) || 0));
    return { key: skillKey, label: `${cdef?.label || ck.toUpperCase()} (${cdef?.abbr || ck})`, charKey: ck, threshold: total, isGroup: false };
  }
  if (skillKey.startsWith("grp:")) {
    const [, gKey, specRaw] = skillKey.split(":");
    const gdef = GROUP_SKILLS_DEF[gKey];
    const arr = Array.isArray(sys.groupSkills?.[gKey]) ? sys.groupSkills[gKey] : [];
    const hit = arr.find(e => normName(e?.name || e?.specialty || "") === normName(specRaw || ""));
    const charKey = gdef?.char || "int";
    const cTotal = Number(sys.characteristics?.[charKey]?.total) || 0;
    const rankBonus = Number(hit?.total);
    const threshold = Number.isFinite(rankBonus) && rankBonus > 0 ? rankBonus : Math.max(0, cTotal - 20);
    return {
      key: skillKey,
      label: `${gdef?.label || gKey}: ${hit?.name || hit?.specialty || specRaw || "—"}`,
      charKey,
      threshold,
      isGroup: true
    };
  }
  const sdef = SKILLS_DEF[skillKey];
  if (!sdef) return { key: skillKey, label: skillKey, charKey: "per", threshold: 30, isGroup: false };
  const sk = sys.skills?.[skillKey] || {};
  const ch = sys.characteristics?.[sdef.char] || {};
  const cTotal = Number(ch.total) || ((Number(ch.base) || 0) + (Number(ch.advance) || 0));
  const rawTotal = Number(sk.total);
  const rankMap = { untrained: -20, knows: 0, known: 0, trained: 10, veteran: 20, experienced: 20, expert: 30, master: 40 };
  const computed = cTotal + (rankMap[sk.rank] ?? -20);
  const threshold = Number.isFinite(rawTotal) && rawTotal > 0 ? rawTotal : Math.max(0, computed);
  return { key: skillKey, label: sdef.label, charKey: sdef.char, threshold, isGroup: false };
}

/** 2. Данные карточки героя для Ширмы ГМа (Раны + Крит + 2-я шкала + 6 фактов + пилюли). */
export function getHeroCardData(actor) {
  const s = actor?.system || {};
  const wVal = Math.max(0, Number(s.wounds?.value) || 0);
  const wMax = Math.max(1, Number(s.wounds?.max) || 1);
  const wCrit = Math.max(0, Number(s.wounds?.critical) || 0);
  const wPct = Math.max(0, Math.min(100, Math.round((wVal / wMax) * 100)));
  const wTone = wCrit > 0 || wVal <= 0 ? "crit" : wPct <= 35 ? "low" : wPct <= 65 ? "mid" : "ok";

  // 2-я контекстная шкала (Когниция / Энергия / Мёртвая Мощь / Усталость)
  const cogMax = Number(s.cognition?.max) || 0;
  const eneMax = Number(s.energy?.max) || 0;
  const dmMax = Number(s.deadMight?.max) || 0;
  const fatVal = Math.max(0, Number(s.fatigue?.value) || 0);
  const fatMax = Math.max(1, Number(s.fatigue?.max) || ((Number(s.characteristics?.t?.bonus) || 3) + (Number(s.characteristics?.wp?.bonus) || 3)));

  let bar2;
  if (cogMax > 0) {
    const v = Math.max(0, Number(s.cognition?.value) || 0);
    bar2 = { key: "cognition", label: "Когниция", value: v, max: cogMax, pct: Math.min(100, Math.round((v / cogMax) * 100)), tone: "tech" };
  } else if (eneMax > 0) {
    const v = Math.max(0, Number(s.energy?.value) || 0);
    bar2 = { key: "energy", label: "Энергия", value: v, max: eneMax, pct: Math.min(100, Math.round((v / eneMax) * 100)), tone: "psy" };
  } else if (dmMax > 0) {
    const v = Math.max(0, Number(s.deadMight?.value) || 0);
    bar2 = { key: "deadMight", label: "Мёртв. Мощь", value: v, max: dmMax, pct: Math.min(100, Math.round((v / dmMax) * 100)), tone: "night" };
  } else {
    bar2 = {
      key: "fatigue", label: "Усталость", value: fatVal, max: fatMax,
      pct: Math.min(100, Math.round((fatVal / fatMax) * 100)),
      tone: fatVal >= fatMax ? "crit" : fatVal > 0 ? "warn" : "calm"
    };
  }

  const apBody = Number(s.armor?.body) || 0;
  const apHead = Number(s.armor?.head) || 0;
  const tb = Number(s.characteristics?.t?.bonus) || Math.floor((Number(s.characteristics?.t?.total) || 0) / 10);
  const dodge = computeSkillInfo(actor, "dodge").threshold;
  const parry = computeSkillInfo(actor, "parry").threshold;
  const aware = computeSkillInfo(actor, "awareness").threshold;
  const isAel = isAeldariBranch(s.race);
  const isHeretic = !isAel && s.alignment === "heretic";
  const fateVal = isHeretic ? (Number(s.infamyPoints) || 0) : (Number(s.fate?.value) || 0);
  const fateMax = isHeretic ? (Number(s.fate?.max) || Math.max(1, fateVal)) : (Number(s.fate?.max) || 0);
  const fateLabel = s.race === "drukhari" ? "Боль" : (isHeretic ? "Бесчестье" : "Судьба");
  const cor = Number(s.corruption?.value) || 0;
  const ins = Number(s.insanity?.value) || 0;
  const xpCur = Number(s.experience?.current) || Math.max(0, (Number(s.experience?.total) || 0) - (Number(s.experience?.spent) || 0));
  const pr = Number(s.psyker?.rating) || 0;
  const pf = Number(s.profitFactor) || 0;

  const facts = [
    { label: "Броня/СБ", value: `${apBody}/${apHead} · Т${tb}` },
    { label: "Укл/Пар", value: `${dodge} / ${parry}` },
    { label: "Бдит", value: `${aware}`, action: "secretAwareness", title: "Скрытый бросок Бдительности (шёпот ГМу)" },
    { label: fateLabel, value: fateMax ? `${fateVal}/${fateMax}` : `${fateVal}` },
    { label: "Порча/Без", value: `${cor} / ${ins}` },
    { label: pr > 0 ? "PR / Опыт" : (pf > 0 ? "ФП / Опыт" : "Опыт"), value: pr > 0 ? `PR ${pr} · ${xpCur}` : (pf > 0 ? `ФП ${pf} · ${xpCur}` : `${xpCur} XP`) }
  ];

  // Кликабельные пилюли (показываем только активные проблемы/эффекты)
  const pills = [];
  if (wCrit > 0) pills.push({ kind: "crit", id: "critical", label: `Крит ${wCrit}`, tone: "danger", tip: "Критические повреждения — клик чтобы уменьшить на 1" });
  if (fatVal > 0 && bar2.key !== "fatigue") pills.push({ kind: "fatigue", id: "fatigue", label: `Усталость ${fatVal}/${fatMax}`, tone: "warn", tip: "Клик — снять 1 Усталость" });

  const cond = s.conditions || {};
  for (const st of WH_STATUSES) {
    if (!st.key || st.id === "fatigued") continue;
    if (cond[st.key]) {
      const rounds = st.rounds ? (Number(cond[st.rounds]) || 0) : 0;
      const lvl = st.level ? (Number(cond[st.level]) || 0) : 0;
      const suffix = rounds > 0 ? ` (${rounds}р)` : (lvl > 0 ? ` ×${lvl}` : "");
      pills.push({ kind: "status", id: st.id, label: `${st.name}${suffix}`, tone: st.id === "dead" ? "danger" : "warn", tip: `${st.hint} (клик — снять)` });
    }
  }

  const diseases = (actor.items || []).filter(i => i.type === "disease").length;
  const mutations = (actor.items || []).filter(i => i.type === "mutation").length;
  if (diseases > 0) pills.push({ kind: "tab", id: "effects", label: `Болезни: ${diseases}`, tone: "warn", tip: "Открыть вкладку эффектов" });
  if (mutations > 0) pills.push({ kind: "tab", id: "effects", label: `Мутации: ${mutations}`, tone: "psy", tip: "Открыть вкладку эффектов" });

  const owners = (globalThis.game?.users?.contents ?? [...(globalThis.game?.users ?? [])])
    .filter(u => !u.isGM && actor.testUserPermission?.(u, "OWNER"));
  const online = owners.some(u => u.active);
  const ownerId = owners[0]?.id || "";

  return {
    id: actor.id,
    uuid: actor.uuid,
    name: actor.name,
    img: safeImg(actor.img),
    archetype: s.archetype || s.race || "",
    online,
    ownerId,
    wounds: { value: wVal, max: wMax, critical: wCrit, pct: wPct, tone: wTone },
    bar2,
    facts,
    pills
  };
}

/** 3. Полный список навыков и характеристик для выпадающих списков и автодополнения. */
export function getSkillsList(actor = null) {
  const list = [];
  for (const [k, def] of Object.entries(SKILLS_DEF)) {
    const info = actor ? computeSkillInfo(actor, k) : null;
    list.push({
      key: k,
      label: def.label,
      group: "Навыки",
      charKey: def.char,
      threshold: info ? info.threshold : null
    });
  }
  for (const [k, def] of Object.entries(CHARACTERISTICS)) {
    const info = actor ? computeSkillInfo(actor, `char:${k}`) : null;
    list.push({
      key: `char:${k}`,
      label: `${def.label} (${def.abbr})`,
      group: "Характеристики",
      charKey: k,
      threshold: info ? info.threshold : null
    });
  }
  list.push({
    key: "fear",
    label: "Тест Страха (WP)",
    group: "Особые",
    charKey: "wp",
    threshold: actor ? computeSkillInfo(actor, "fear").threshold : null
  });
  if (actor?.system?.groupSkills) {
    for (const [gKey, gdef] of Object.entries(GROUP_SKILLS_DEF)) {
      const specs = Array.isArray(actor.system.groupSkills[gKey]) ? actor.system.groupSkills[gKey] : [];
      for (const sp of specs) {
        const spName = String(sp?.name || sp?.specialty || "").trim();
        if (!spName) continue;
        const fullKey = `grp:${gKey}:${spName}`;
        const info = computeSkillInfo(actor, fullKey);
        list.push({
          key: fullKey,
          label: `${gdef.label}: ${spName}`,
          group: "Специализации",
          charKey: gdef.char,
          threshold: info.threshold
        });
      }
    }
  }
  return list;
}

/** 4. Нативный бросок проверки 1d100 <= порог через rollTest + публикация в чат с античит-флагом. */
export async function rollSkillCheck(actor, skillKey, {
  mod = 0,
  mode = "normal",
  messageMode = null,
  promptId = "",
  labelOverride = "",
  fearRating = 0
} = {}) {
  if (!actor) return null;
  const resolved = resolveSkillKey(skillKey) || skillKey;
  const info = computeSkillInfo(actor, resolved);
  let effMod = Math.round(Number(mod) || 0);
  if (resolved === "fear" && fearRating > 0) {
    const isImportant = Boolean(actor.hasPlayerOwner);
    const fearMap = { 1: isImportant ? 10 : 0, 2: isImportant ? 0 : -10, 3: isImportant ? -10 : -20, 4: isImportant ? -20 : -30 };
    effMod += fearMap[Math.max(1, Math.min(4, Number(fearRating) || 1))] ?? 0;
  }
  const fatRes = evaluateFatiguePenalty(actor, info.charKey);
  const fatPen = fatRes?.penalty ? Number(fatRes.penalty) : 0;
  const threshold = Math.round(info.threshold + effMod + fatPen);

  const opts = { ...testOpts(actor, info.charKey), mode };
  const res = await rollTest(threshold, opts);
  const notes = testNotes(res);
  const title = labelOverride || info.label;
  const modTxt = effMod ? ` (${signedMod(effMod)})` : "";
  const fatTxt = fatPen ? ` · Усталость ${fatPen}` : "";
  const outcomeCls = res.success ? "roll-success" : "roll-failure";
  const outcomeWord = res.success
    ? `УСПЕХ (+${res.deg} ${plural(res.deg, "степень", "степени", "степеней")})`
    : `ПРОВАЛ (−${res.deg} ${plural(res.deg, "степень", "степени", "степеней")})`;
  const advNote = res.other != null ? ` · 2-й куб: ${res.other}` : "";

  const bodyHtml = `<div class="gmc-roll-line">`
    + `<span class="gmc-roll-val ${outcomeCls}">${res.roll.total}</span>`
    + `<span class="gmc-roll-thr">против <b>${threshold}</b>${esc(modTxt)}${esc(fatTxt)}${esc(advNote)}</span>`
    + `</div>`
    + `<div class="roll-outcome"><span class="${outcomeCls}">${esc(outcomeWord)}</span></div>`
    + `${notes ? `<div class="gmc-roll-notes">${notes}</div>` : ""}`;

  const msg = await postSimpleCard(actor, `${actor.name}: ${title}`, bodyHtml, {
    subtitle: `Тест 1d100${modTxt}`,
    img: actor.img,
    rolls: res.rolls,
    messageMode,
    flags: {
      gmcCheck: {
        promptId: promptId || "",
        actorUuid: actor.uuid,
        skillKey: resolved,
        charKey: info.charKey,
        baseThreshold: info.threshold,
        mod: effMod,
        fatPen,
        threshold,
        mode,
        rollVal: res.roll.total,
        success: res.success,
        deg: res.deg,
        critSuccess: res.critSuccess,
        critFail: res.critFail
      }
    }
  });

  return { message: msg, result: res, threshold, info };
}

/** 5. Zero-Trust античит-проверка броска игрока на стороне activeGM. */
export function verifyCheckMessage(msg, caller, prompt = null, { expectedActor = null } = {}) {
  if (!msg || !caller) return null;
  const authorId = msg.author?.id ?? msg.user?.id ?? msg._source?.author;
  if (!caller.isGM && authorId !== caller.id) return null;

  const meta = msg.flags?.[SYS]?.gmcCheck;
  if (!meta || typeof meta !== "object") return null;
  if (prompt?.id && meta.promptId !== prompt.id) return null;
  if (expectedActor?.uuid && meta.actorUuid !== expectedActor.uuid) return null;
  if (prompt?.skillKey && meta.skillKey) {
    const expSkill = resolveSkillKey(prompt.skillKey) || prompt.skillKey;
    const gotSkill = resolveSkillKey(meta.skillKey) || meta.skillKey;
    if (expSkill !== gotSkill) return null;
  }

  const rolls = msg.rolls ?? [];
  if (!rolls.length) return null;
  const isPureD100 = (r) => {
    const d = r?.dice?.[0];
    if (d) return Number(d.faces) === 100 && Number(d.number) === 1;
    const tot = Number(r?.total);
    return Number.isFinite(tot) && tot >= 1 && tot <= 100 && String(r?.formula || "").replace(/\s+/g, "") === "1d100";
  };
  if (!isPureD100(rolls[0])) return null;

  const v1 = Number(rolls[0].total);
  if (!Number.isFinite(v1) || v1 < 1 || v1 > 100) return null;

  // Пересчитываем порог строго на сервере activeGM по реальному актору (без клиентского +30 slack)
  const resolvedActor = expectedActor
    || (meta.actorUuid ? (globalThis.fromUuidSync?.(meta.actorUuid)?.actor ?? globalThis.fromUuidSync?.(meta.actorUuid)) : null);
  let expectedThreshold = Number(meta.threshold);
  let opts = { unnatural: 0, critFailAt: 96 };
  if (resolvedActor && prompt?.skillKey) {
    const resolvedSkill = resolveSkillKey(prompt.skillKey) || prompt.skillKey;
    const info = computeSkillInfo(resolvedActor, resolvedSkill);
    const fatPen = evaluateFatiguePenalty(resolvedActor, info.charKey)?.penalty || 0;
    let promptMod = Math.round(Number(prompt.mod) || 0);
    if (resolvedSkill === "fear" && Number(prompt.fearRating) > 0) {
      const isImportant = Boolean(resolvedActor.hasPlayerOwner);
      const fearMap = { 1: isImportant ? 10 : 0, 2: isImportant ? 0 : -10, 3: isImportant ? -10 : -20, 4: isImportant ? -20 : -30 };
      promptMod += fearMap[Math.max(1, Math.min(4, Number(prompt.fearRating) || 1))] ?? 0;
    }
    expectedThreshold = Math.round(info.threshold + promptMod + fatPen);
    opts = testOpts(resolvedActor, info.charKey);
  }
  if (!Number.isFinite(expectedThreshold)) return null;

  let chosenVal = v1;
  const allowAdv = Boolean(prompt?.allowAdv || caller.isGM);
  const honorSecondDie = (meta.mode === "dis") || (meta.mode === "adv" && allowAdv);
  if (honorSecondDie && rolls[1] && isPureD100(rolls[1])) {
    const v2 = Number(rolls[1].total);
    const t1 = evalTest(v1, expectedThreshold, opts);
    const t2 = evalTest(v2, expectedThreshold, opts);
    const score = (t, rv) => (t.critSuccess ? 10000 : t.critFail ? -10000 : 0) + (t.success ? 1000 + t.deg : -t.deg) - (rv / 1000);
    const pick2 = (meta.mode === "adv") ? (score(t2, v2) > score(t1, v1)) : (score(t2, v2) < score(t1, v1));
    if (pick2) chosenVal = v2;
  }

  const verified = evalTest(chosenVal, expectedThreshold, opts);
  return {
    ok: true,
    rollVal: chosenVal,
    threshold: expectedThreshold,
    ...verified
  };
}

/** 6. Применение урона (прямой или через полный движок applyDamageToActor). */
export async function applyDamage(actor, dmgData) {
  if (!actor) return null;
  if (dmgData?.direct) {
    const amt = Math.max(0, Math.round(Number(dmgData.amount) || 0));
    if (!amt) return null;
    if (actor.type === "horde") {
      const cur = Number(actor.system?.magnitude?.value) || 0;
      return actor.update({ "system.magnitude.value": Math.max(0, cur - amt) });
    }
    if (actor.type === "vehicle") {
      const cur = Number(actor.system?.structure?.value) || 0;
      return actor.update({ "system.structure.value": Math.max(0, cur - amt) });
    }
    if (actor.type === "ship") {
      const cur = Number(actor.system?.hullIntegrity?.value) || 0;
      return actor.update({ "system.hullIntegrity.value": Math.max(0, cur - amt) });
    }
    const cur = Number(actor.system?.wounds?.value) || 0;
    const crit = Number(actor.system?.wounds?.critical) || 0;
    const nextW = Math.max(0, cur - amt);
    const overflow = Math.max(0, amt - cur);
    return actor.update({
      "system.wounds.value": nextW,
      ...(overflow > 0 ? { "system.wounds.critical": crit + overflow } : {})
    });
  }
  return applyDamageToActor(actor, {
    rawDamage: Number(dmgData?.rawDamage ?? dmgData?.amount) || 0,
    penetration: Number(dmgData?.penetration ?? dmgData?.pen) || 0,
    damageType: dmgData?.damageType || "impact",
    hitLocation: dmgData?.hitLocation || "Торс",
    weaponName: dmgData?.weaponName || "Пульт Ведущего",
    attackerName: dmgData?.attackerName || "Ведущий",
    ignoreArmor: Boolean(dmgData?.ignoreArmor),
    unsoakable: Boolean(dmgData?.unsoakable),
    ignoreShield: Boolean(dmgData?.ignoreShield)
  });
}

/** 7. Исцеление (Раны / Магнитуда / Корпус + опционально Усталость / Крит). */
export async function applyHealing(actor, amount, { clearFatigue = false, clearCrit = false } = {}) {
  if (!actor) return null;
  const amt = Math.max(0, Math.round(Number(amount) || 0));
  if (actor.type === "horde") {
    const cur = Number(actor.system?.magnitude?.value) || 0;
    const max = Number(actor.system?.magnitude?.start) || cur;
    return actor.update({ "system.magnitude.value": Math.min(max, cur + amt) });
  }
  if (actor.type === "vehicle") {
    const cur = Number(actor.system?.structure?.value) || 0;
    const max = Number(actor.system?.structure?.max) || cur;
    return actor.update({ "system.structure.value": Math.min(max, cur + amt) });
  }
  if (actor.type === "ship") {
    const cur = Number(actor.system?.hullIntegrity?.value) || 0;
    const max = Number(actor.system?.derived?.hullIntegrityMax) || Number(actor.system?.hullIntegrity?.max) || cur;
    return actor.update({ "system.hullIntegrity.value": Math.min(max, cur + amt) });
  }
  const cur = Number(actor.system?.wounds?.value) || 0;
  const max = Number(actor.system?.wounds?.max) || cur;
  const upd = { "system.wounds.value": Math.min(max, cur + amt) };
  if (clearCrit) upd["system.wounds.critical"] = 0;
  if (clearFatigue) {
    upd["system.fatigue.value"] = 0;
    if (actor.system?.conditions) upd["system.conditions.fatigued"] = false;
  }
  return actor.update(upd);
}

/** 8. Список статусов и переключение состояния (синхронизировано с WH_STATUSES). */
export function getConditions() {
  return WH_STATUSES;
}

export async function toggleCondition(actor, rawStatusId, forceActive = null, rounds = 0) {
  if (!actor) return false;
  const id = STATUS_BY_ID.has(rawStatusId) ? rawStatusId : resolveStatusId(rawStatusId);
  if (!id) return false;
  const st = STATUS_BY_ID.get(id);
  const cond = actor.system?.conditions;

  if (id === "fatigued" && actor.system?.fatigue) {
    const cur = Number(actor.system.fatigue.value) || 0;
    const nextOn = forceActive === null ? cur <= 0 : Boolean(forceActive);
    await actor.update({
      "system.fatigue.value": nextOn ? Math.max(1, cur + (rounds > 0 ? rounds : 1)) : 0,
      ...(cond ? { "system.conditions.fatigued": nextOn } : {})
    });
    return nextOn;
  }

  if (st?.key && cond) {
    const curOn = Boolean(cond[st.key]);
    const nextOn = forceActive === null ? !curOn : Boolean(forceActive);
    const upd = { [`system.conditions.${st.key}`]: nextOn };
    if (st.rounds) upd[`system.conditions.${st.rounds}`] = nextOn ? Math.max(1, Number(rounds) || 1) : 0;
    if (st.level) upd[`system.conditions.${st.level}`] = nextOn ? Math.max(1, Number(rounds) || 1) : 0;
    await actor.update(upd);
    return nextOn;
  }

  const has = actor.effects?.some?.(e => e.statuses?.has?.(id));
  const nextOn = forceActive === null ? !has : Boolean(forceActive);
  await actor.toggleStatusEffect?.(id, { active: nextOn, overlay: id === "dead" });
  return nextOn;
}

/** 9. Поля наград/ресурсов и массовое начисление отряду. */
export function getAwardFields() {
  return [
    { key: "xp", label: "Опыт (XP)", icon: "fa-solid fa-star" },
    { key: "pf", label: "Фактор Прибыли", icon: "fa-solid fa-coins" },
    { key: "fate", label: "Судьба / Бесчестье", icon: "fa-solid fa-crown" },
    { key: "corruption", label: "Порча", icon: "fa-solid fa-biohazard" },
    { key: "insanity", label: "Безумие", icon: "fa-solid fa-brain" }
  ];
}

export async function grantAward(actors, { xp = 0, pf = 0, fate = 0, corruption = 0, insanity = 0, reason = "", applyFastLearner = true } = {}) {
  const list = (actors || []).filter(Boolean);
  if (!list.length) return [];
  const summary = [];
  const recipientDetails = [];
  let anyFlApplied = false;
  for (const a of list) {
    const s = a.system || {};
    const upd = {};
    let grantedXp = Number(xp) || 0;
    let flPct = 0;
    if (grantedXp) {
      if (applyFastLearner && grantedXp > 0) {
        flPct = fastLearnerPctFromActor(a);
        const calc = applyFastLearnerXp(grantedXp, flPct);
        grantedXp = calc.total;
        if (calc.bonus !== 0) anyFlApplied = true;
      }
      upd["system.experience.total"] = Math.max(0, (Number(s.experience?.total) || 0) + grantedXp);
    }
    if (pf) upd["system.profitFactor"] = (Number(s.profitFactor) || 0) + Number(pf);
    if (fate) {
      if (!isAeldariBranch(s.race) && s.alignment === "heretic") {
        upd["system.infamyPoints"] = Math.max(0, (Number(s.infamyPoints) || 0) + Number(fate));
      } else {
        upd["system.fate.value"] = Math.max(0, (Number(s.fate?.value) || 0) + Number(fate));
      }
    }
    if (corruption) upd["system.corruption.value"] = Math.max(0, (Number(s.corruption?.value) || 0) + Number(corruption));
    if (insanity) upd["system.insanity.value"] = Math.max(0, (Number(s.insanity?.value) || 0) + Number(insanity));
    if (Object.keys(upd).length) {
      await a.update(upd);
      summary.push(a.name);
      recipientDetails.push(
        (flPct !== 0 && grantedXp > 0)
          ? `${a.name} (${signedMod(grantedXp)} XP · Fast Learner ${flPct > 0 ? "+" : ""}${flPct}%)`
          : (xp ? `${a.name} (${signedMod(grantedXp)} XP)` : a.name)
      );
    }
  }
  const bits = [
    xp ? `${signedMod(xp)} XP` : "",
    pf ? `${signedMod(pf)} ФП` : "",
    fate ? `${signedMod(fate)} Судьба/Бесч.` : "",
    corruption ? `${signedMod(corruption)} Порча` : "",
    insanity ? `${signedMod(insanity)} Безумие` : ""
  ].filter(Boolean);
  if (bits.length && summary.length) {
    const recText = anyFlApplied ? recipientDetails.join(", ") : summary.join(", ");
    await postSimpleCard(null, "Награда отряду", `<p><b>${esc(bits.join(" · "))}</b></p>${reason ? `<p class="gmc-muted">${esc(reason)}</p>` : ""}<p class="gmc-small">Получатели: ${esc(recText)}</p>`, {
      icon: "fa-solid fa-award",
      flags: { gmcReward: { xp, pf, fate, corruption, insanity, reason, actors: summary } }
    });
  }
  return summary;
}

/** 10. Извлечение трофеев с актёра (исключая природное оружие и системные черты). */
const LOOTABLE_TYPES = new Set(["weapon", "armor", "gear", "ammo", "drug", "tool", "cybernetic", "forcefield", "weaponMod", "armorMod"]);
const NATURAL_RE = /природн|естественн|когт|зуб|клык|жвал|хвост|щупальц|natural|claw|bite|fang/i;

export function extractLootFromActor(actor) {
  if (!actor) return [];
  const items = [...(actor.items || [])];
  const out = [];
  for (const it of items) {
    if (!LOOTABLE_TYPES.has(it.type)) continue;
    if (it.type === "weapon" && (it.system?.weaponClass === "natural" || NATURAL_RE.test(it.name || ""))) continue;
    const raw = typeof it.toObject === "function" ? it.toObject() : { name: it.name, type: it.type, img: it.img, system: it.system };
    delete raw._id;
    out.push({
      id: randomId(6),
      name: it.name,
      type: it.type,
      img: safeImg(resolveSheetItemIcon(it) || it.img),
      qty: Math.max(1, Number(it.system?.quantity ?? it.system?.qty) || 1),
      sourceActorUuid: actor.uuid,
      sourceItemId: it.id,
      itemData: raw
    });
  }
  return out;
}

/** 11. Создание импровизированного 40k NPC / Орды / Демона за 5 секунд. */
export const IMPROV_TIERS_40K = Object.freeze({
  minion:   { label: "Миньон (Культист / Грокс)", stat: 28, wounds: 8,  armor: 2, dmg: "1d10+2", pen: 0 },
  trooper:  { label: "Боец (Гвардеец / Пират)",   stat: 35, wounds: 12, armor: 4, dmg: "1d10+3", pen: 1 },
  veteran:  { label: "Ветеран (Скитарий / Наёмник)", stat: 44, wounds: 16, armor: 6, dmg: "1d10+5", pen: 3 },
  champion: { label: "Чемпион (Офицер / Инквизитор)", stat: 52, wounds: 22, armor: 8, dmg: "1d10+7", pen: 4 },
  astartes: { label: "Астартес / Избранный",      stat: 58, wounds: 28, armor: 10, dmg: "1d10+9", pen: 5 }
});

export async function createImprovNpc({
  name = "",
  tier = "trooper",
  faction = "Еретики",
  role = "ranged",
  placeToken = true,
  disposition = -1
} = {}) {
  const cfg = IMPROV_TIERS_40K[tier] || IMPROV_TIERS_40K.trooper;
  let finalName = String(name || "").trim();
  if (!finalName) {
    const nm = await rollBuiltin40kTable("name40k", { silent: true });
    finalName = `${nm?.title || "Неизвестный"} (${faction})`;
  }
  const baseStat = cfg.stat;
  const charData = (v) => ({ base: v, advance: 0, total: v, bonus: Math.floor(v / 10) });
  const ws = role === "melee" ? baseStat + 6 : baseStat - 2;
  const bs = role === "ranged" ? baseStat + 6 : baseStat - 4;
  const actorData = {
    name: finalName,
    type: "character",
    img: "icons/svg/mystery-man.svg",
    prototypeToken: { disposition, actorLink: false, name: finalName },
    system: {
      archetype: `${faction} · ${cfg.label}`,
      minorNpc: tier === "minion" || tier === "trooper",
      wounds: { value: cfg.wounds, max: cfg.wounds, critical: 0 },
      characteristics: {
        ws: charData(ws), bs: charData(bs), s: charData(baseStat), t: charData(baseStat),
        ag: charData(baseStat), int: charData(baseStat - 5), per: charData(baseStat),
        wp: charData(baseStat), fel: charData(baseStat - 8), inf: charData(20)
      },
      armor: { head: cfg.armor, body: cfg.armor, leftArm: cfg.armor, rightArm: cfg.armor, leftLeg: cfg.armor, rightLeg: cfg.armor }
    },
    items: [
      {
        name: role === "melee" ? "Цепной клинок (импров.)" : "Автоган / Лазган (импров.)",
        type: "weapon",
        system: {
          equipped: true,
          weaponClass: role === "melee" ? "melee" : "basic",
          damage: cfg.dmg,
          penetration: cfg.pen,
          damageType: role === "melee" ? "rending" : "impact",
          range: role === "melee" ? 0 : 90,
          rof_single: role === "melee" ? 0 : 1,
          rof_semi: role === "melee" ? 0 : 3,
          rof_full: 0,
          magazineMax: role === "melee" ? 0 : 30,
          magazineCur: role === "melee" ? 0 : 30
        }
      },
      {
        name: "Нож / Пистолет запасной",
        type: "weapon",
        system: {
          equipped: true,
          weaponClass: role === "melee" ? "pistol" : "melee",
          damage: "1d10+2",
          penetration: 0,
          damageType: "impact",
          range: role === "melee" ? 30 : 0,
          rof_single: role === "melee" ? 1 : 0,
          rof_semi: 0,
          rof_full: 0,
          magazineMax: role === "melee" ? 12 : 0,
          magazineCur: role === "melee" ? 12 : 0
        }
      }
    ]
  };
  const actor = await globalThis.Actor.create(actorData);
  if (placeToken && actor && globalThis.canvas?.scene) {
    const view = globalThis.canvas.stage?.pivot || { x: 1000, y: 1000 };
    const gSize = globalThis.canvas.grid?.size || 100;
    const x = Math.max(0, Math.round((view.x - gSize / 2) / gSize) * gSize);
    const y = Math.max(0, Math.round((view.y - gSize / 2) / gSize) * gSize);
    const tokData = await actor.getTokenDocument({ x, y });
    await globalThis.canvas.scene.createEmbeddedDocuments("Token", [tokData.toObject()]);
  }
  return actor;
}

/** 12. Записи Палитры Игрока (Ctrl+K для не-ГМ — Zero-Leak). */
export function getPlayerPaletteEntries(actor) {
  if (!actor) return [];
  const entries = [];
  const items = [...(actor.items || [])];

  // Оружие
  for (const it of items.filter(i => i.type === "weapon")) {
    const eq = Boolean(it.system?.equipped);
    entries.push({
      id: `wpn:${it.id}`,
      group: "Оружие",
      icon: "fa-solid fa-crosshairs",
      title: it.name,
      sub: `${it.system?.damage || "—"} · Проб. ${it.system?.penetration ?? 0}${eq ? " · В руках" : ""}`,
      hint: "Enter: лист · Shift+Enter: быстрая атака",
      keywords: `${it.name} weapon оружие атака`,
      priority: eq ? 100 : 70,
      run: async ({ shiftKey = false } = {}) => {
        if (shiftKey) return executeQuickAttack(actor, it);
        return it.sheet?.render?.(true);
      }
    });
  }

  // Силы и молитвы
  const powerTypes = {
    psychicPower: ["Психосилы", "fa-solid fa-eye"],
    techPower: ["Техночудеса", "fa-solid fa-microchip"],
    navigatorPower: ["Силы Навигатора", "fa-solid fa-compass"],
    faithPower: ["Молитвы и Чудеса", "fa-solid fa-sun"],
    ability: ["Способности", "fa-solid fa-bolt"]
  };
  for (const it of items) {
    const meta = powerTypes[it.type];
    if (!meta) continue;
    entries.push({
      id: `pwr:${it.id}`,
      group: meta[0],
      icon: meta[1],
      title: it.name,
      sub: it.system?.discipline || it.system?.action || meta[0],
      keywords: `${it.name} ${meta[0]} ${it.system?.discipline || ""}`,
      priority: 85,
      run: () => it.sheet?.render?.(true)
    });
  }

  // Расходники (препараты)
  for (const it of items.filter(i => i.type === "drug")) {
    entries.push({
      id: `drg:${it.id}`,
      group: "Препараты",
      icon: "fa-solid fa-syringe",
      title: it.name,
      sub: `Доз: ${it.system?.quantity ?? it.system?.qty ?? 1}`,
      keywords: `${it.name} препарат стимулятор drug`,
      priority: 65,
      run: () => it.sheet?.render?.(true)
    });
  }

  // Навыки и характеристики
  for (const sk of getSkillsList(actor)) {
    entries.push({
      id: `sk:${sk.key}`,
      group: sk.group,
      icon: sk.key === "dodge" || sk.key === "parry" ? "fa-solid fa-shield-halved" : "fa-solid fa-dice-d20",
      title: sk.label,
      sub: sk.threshold != null ? `Порог ${sk.threshold}` : "",
      keywords: `${sk.label} ${sk.key} тест бросок`,
      priority: ["awareness", "dodge", "parry", "stealth"].includes(sk.key) ? 90 : 50,
      run: ({ shiftKey = false } = {}) => rollSkillCheck(actor, sk.key, { mode: shiftKey ? "adv" : "normal" })
    });
  }

  return entries;
}

/** 13. Сворачиваемый мини-статблок для строки бойца в Трекере боя (только ГМ). */
export function getCombatantMiniStatblock(actor) {
  if (!actor) return null;
  const s = actor.system || {};
  if (actor.type === "vehicle") {
    return {
      kind: "vehicle",
      armorLine: `Броня Ф/Б/Т: ${s.armour?.front ?? 0} / ${s.armour?.side ?? 0} / ${s.armour?.rear ?? 0}`,
      vitalsLine: `Структура: ${s.structure?.value ?? 0}/${s.structure?.max ?? 0} · Крит: ${s.structure?.critical ?? 0}`,
      weapons: [...(actor.items || [])].filter(i => i.type === "vehicleWeapon" || i.type === "weapon").slice(0, 5)
        .map(w => ({ id: w.id, name: w.name, dmg: w.system?.damage || "—", pen: w.system?.penetration ?? 0 })),
      statuses: WH_STATUSES.slice(0, 8).map(st => ({ id: st.id, name: st.name, active: actor.effects?.some?.(e => e.statuses?.has?.(st.id)) }))
    };
  }
  if (actor.type === "horde") {
    return {
      kind: "horde",
      armorLine: `Поглощение: ${s.absorption ?? 0} · Размер: ${signedMod(s.sizeMod ?? 0)}`,
      vitalsLine: `Магнитуда: ${s.magnitude?.value ?? 0}/${s.magnitude?.start ?? 0}`,
      weapons: [...(actor.items || [])].filter(i => i.type === "weapon").slice(0, 5)
        .map(w => ({ id: w.id, name: w.name, dmg: w.system?.damage || "—", pen: w.system?.penetration ?? 0 })),
      statuses: []
    };
  }
  const ap = s.armor || {};
  const tb = Number(s.characteristics?.t?.bonus) || 0;
  const dodge = computeSkillInfo(actor, "dodge").threshold;
  const parry = computeSkillInfo(actor, "parry").threshold;
  const quickStatusIds = ["stunned", "prone", "bleeding", "burning", "pinned", "blinded", "frenzied", "dead"];
  const cond = s.conditions || {};
  return {
    kind: actor.type,
    armorLine: `Броня Г/Т/Р/Н: ${ap.head ?? 0}/${ap.body ?? 0}/${ap.rightArm ?? 0}/${ap.rightLeg ?? 0} · СБ ${tb}`,
    vitalsLine: `Укл ${dodge} · Пар ${parry} · Уст ${s.fatigue?.value ?? 0}/${s.fatigue?.max ?? 0}`,
    weapons: [...(actor.items || [])].filter(i => i.type === "weapon").slice(0, 6)
      .map(w => ({ id: w.id, name: w.name, dmg: w.system?.damage || "—", pen: w.system?.penetration ?? 0 })),
    statuses: quickStatusIds.map(id => {
      const st = STATUS_BY_ID.get(id);
      const active = Boolean((st?.key && cond[st.key]) || actor.effects?.some?.(e => e.statuses?.has?.(id)));
      return { id, name: st?.name || id, active };
    })
  };
}

/** 14. Перенос отряда на другую сцену через нативный Нексус Сцен (execSceneTeleport). */
export async function transferPartyToScene(sceneId, { activate = true } = {}) {
  if (!globalThis.game?.user?.isGM) return false;
  const toScene = globalThis.game.scenes?.get?.(sceneId);
  if (!toScene) return false;
  const fromScene = globalThis.canvas?.scene || globalThis.game.scenes?.active || null;
  const party = getPartyActors();
  const partyIds = new Set(party.map(a => a.id));

  if (fromScene && fromScene.id !== toScene.id) {
    const tokenIds = [...(fromScene.tokens || [])]
      .filter(t => t.actorId && partyIds.has(t.actorId))
      .map(t => t.id);
    if (tokenIds.length) {
      await execSceneTeleport({ fromSceneId: fromScene.id, toSceneId: toScene.id, tokenIds }, globalThis.game.user);
    }
  }
  if (activate) await toScene.activate();
  return true;
}

/* -------------------------------------------------------------------------- */
/*  7 встроенных канонических таблиц Warhammer 40k (ленивые импорты!)         */
/* -------------------------------------------------------------------------- */

export const BUILTIN_TABLES_40K = Object.freeze([
  { key: "crit",      label: "Критический урон (1–10)",     icon: "fa-solid fa-skull",        hint: "I / R / E / X по случайной зоне" },
  { key: "shock",     label: "Таблица Шока (Страх)",        icon: "fa-solid fa-ghost",        hint: "1d100 по SHOCK_TABLE" },
  { key: "trauma",    label: "Ментальная Травма",           icon: "fa-solid fa-brain",        hint: "1d100 по TRAUMA_TABLE" },
  { key: "phenomena", label: "Психический Феномен",         icon: "fa-solid fa-bolt",         hint: "1d74 (поддерживает Жабью книгу)" },
  { key: "perils",    label: "Варп-Прорыв (Perils)",        icon: "fa-solid fa-fire-flame-curved", hint: "1d100 по PSY_PERILS" },
  { key: "warpEnc",   label: "Варп-столкновение",           icon: "fa-solid fa-hurricane",    hint: "1d100 по WARP_ENCOUNTERS" },
  { key: "mutation",  label: "Мутация Хаоса",               icon: "fa-solid fa-dna",          hint: "Случайная мутация из каталога" },
  { key: "tarot",        label: "Карта Таро Императора",       icon: "fa-solid fa-wand-sparkles", hint: "Случайная карта Аркана" },
  { key: "curzeVisions",  label: "Видения Кёрза (1d20)",        icon: "fa-solid fa-eye",           hint: "Liber Noctis · 20 видений проклятого провидца" },
  { key: "deathCultCell", label: "Ячейка Культа Смерти (4×1d10)", icon: "fa-solid fa-mask",        hint: "Ассасин и Культ Смерти · Убежище, Обряд, Догма, Хозяин" },
  { key: "name40k",       label: "Имя / Титул 40k",             icon: "fa-solid fa-signature",     hint: "Готик-имя для NPC или локации" }
]);

const randInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
const pickOne = (arr) => arr[Math.floor(Math.random() * arr.length)];

export async function rollBuiltin40kTable(tableKey, { whisper = true, silent = false } = {}) {
  let title = "";
  let subtitle = "";
  let body = "";

  if (tableKey === "crit") {
    const { CRITICAL_TABLES } = await import("../../constants/critical-tables.mjs");
    const types = [["impact", "Ударный (I)"], ["rending", "Режущий (R)"], ["energy", "Энергетический (E)"], ["blast", "Взрывной (X)"]];
    const locs = [["head", "Голова"], ["torso", "Торс"], ["arm", "Рука"], ["leg", "Нога"]];
    const [tk, tLbl] = pickOne(types);
    const [lk, lLbl] = pickOne(locs);
    const rows = CRITICAL_TABLES?.[tk]?.[lk] || [];
    const lvl = randInt(1, Math.min(10, rows.length || 10));
    const entry = rows.find(r => r[0] === lvl) || rows[rows.length - 1];
    title = `Критический урон ${lvl} — ${lLbl}`;
    subtitle = tLbl;
    body = entry ? entry[1] : "Критическое повреждение.";
  } else if (tableKey === "shock" || tableKey === "trauma") {
    const mod = await import("../../constants/fear-tables.mjs");
    const arr = tableKey === "shock" ? mod.SHOCK_TABLE : mod.TRAUMA_TABLE;
    const roll = randInt(1, 100);
    const hit = arr.find(r => roll >= r.min && roll <= r.max) || arr[arr.length - 1];
    title = tableKey === "shock" ? `Шок (${roll})` : `Ментальная Травма (${roll})`;
    subtitle = "1d100";
    body = hit?.text || "";
  } else if (tableKey === "phenomena" || tableKey === "perils") {
    const mod = await import("../../constants/psyker-tables.mjs");
    const arr = tableKey === "phenomena" ? mod.PSY_PHENOMENA : mod.PSY_PERILS;
    const maxR = tableKey === "phenomena" ? 74 : 100;
    const roll = randInt(1, maxR);
    const hit = arr.find(r => roll >= r.min && roll <= r.max) || arr[arr.length - 1];
    title = `${hit?.label || "Варп"} (${roll})`;
    subtitle = tableKey === "phenomena" ? "Психический Феномен" : "Варп-Прорыв";
    body = hit?.text || "";
  } else if (tableKey === "warpEnc") {
    const { WARP_ENCOUNTERS } = await import("../../constants/warp-travel.mjs");
    const roll = randInt(1, 100);
    const hit = WARP_ENCOUNTERS.find(r => roll >= r.min && roll <= r.max) || WARP_ENCOUNTERS[0];
    title = `${hit.name} (${roll})`;
    subtitle = "Варп-столкновение";
    body = hit.text;
  } else if (tableKey === "mutation") {
    const mod = await import("../../constants/mutations.mjs");
    const pool = mod.MUTATIONS_LIST || mod.MUTATIONS || Object.values(mod).find(v => Array.isArray(v) && v.length > 5) || [];
    const hit = pool.length ? pickOne(pool) : { name: "Клеймо Варпа", desc: "Необычный знак Имматериума." };
    title = hit.name || hit.label || "Мутация Хаоса";
    subtitle = "Таблица мутаций";
    body = hit.effect || hit.desc || hit.description || hit.text || "";
  } else if (tableKey === "tarot") {
    const mod = await import("../../constants/tarot.mjs");
    const deck = mod.TAROT_CARDS || Object.values(mod).find(v => Array.isArray(v) && v.length > 10) || [];
    const card = deck.length ? pickOne(deck) : { name: "Трон Императора", upright: "Стойкость и долг." };
    const reversed = Math.random() < 0.35;
    title = `${card.name || card.title || "Аркан"}${reversed ? " (Перевёрнутая)" : ""}`;
    subtitle = "Таро Императора";
    body = (reversed ? (card.reversed || card.inverted || card.meaningRev) : (card.upright || card.meaning || card.desc)) || card.text || "";
  } else if (tableKey === "curzeVisions") {
    const { nlData } = await import("../../nightlords/core.mjs");
    const nl = await nlData();
    const pool = Array.isArray(nl?.visions) ? nl.visions : [];
    const hit = pool.length ? pickOne(pool) : { roll: 1, name: "Тень Тсагуальсы", text: "Мрачное предзнаменование." };
    title = `${hit.name || "Видение"} (${hit.roll ?? randInt(1, 20)})`;
    subtitle = "Видения Кёрза · Liber Noctis (1d20)";
    body = hit.text || "";
  } else if (tableKey === "deathCultCell") {
    const { rollDeathCultCell } = await import("../../constants/death-cult.mjs");
    const cell = rollDeathCultCell();
    title = `Ячейка Культа Смерти (${cell.rolls.hideout}/${cell.rolls.initiation}/${cell.rolls.dogma}/${cell.rolls.patron})`;
    subtitle = "Ассасин и Культ Смерти · 4×1d10";
    body = `Убежище [${cell.rolls.hideout}]: ${cell.hideout}\n`
      + `Обряд посвящения [${cell.rolls.initiation}]: ${cell.initiation}\n`
      + `Догма и эстетика [${cell.rolls.dogma}]: ${cell.dogma}\n`
      + `Хозяин и цель [${cell.rolls.patron}]: ${cell.patron}\n`
      + `Зацепка («${cell.hook.title}»): ${cell.hook.text}`;
  } else if (tableKey === "name40k") {
    const mod = await import("../../constants/name-gen.mjs");
    const gen = typeof mod.generateGothicName === "function" ? mod.generateGothicName()
      : (typeof mod.genSystemName === "function" ? mod.genSystemName() : null);
    const fallbackFirst = ["Кассиан", "Валерия", "Торн", "Северин", "Малахай", "Октавия", "Деций", "Морвейн", "Луциан", "Кальпурн", "Аурелия", "Корвин"];
    const fallbackLast = ["Ванс", "Келл", "фон Драке", "Соларис", "Ворн", "Кросс", "Теннебрис", "Аквилон", "Гракх", "Мортис"];
    title = gen || `${pickOne(fallbackFirst)} ${pickOne(fallbackLast)}`;
    subtitle = "Генератор имён 40k";
    body = `Сгенерированное имя: ${title}`;
  } else {
    return null;
  }

  if (!silent) {
    const actionsHtml = whisper
      ? `<div class="gmc-card-actions gmc-gm-only"><button type="button" class="gmc-btn-mini" data-gmc-act="gmRevealTable"><i class="fa-solid fa-eye"></i> Показать игрокам</button><button type="button" class="gmc-btn-mini" data-gmc-act="gmCopyToNotes"><i class="fa-solid fa-note-sticky"></i> В заметки</button></div>`
      : "";
    await postSimpleCard(null, title, `<p>${esc(body)}</p>${actionsHtml}`, {
      subtitle,
      icon: "fa-solid fa-dice-d20",
      messageMode: whisper ? "gm" : "public",
      flags: { gmcTableResult: { title, subtitle, body } }
    });
  }
  return { title, subtitle, body };
}
