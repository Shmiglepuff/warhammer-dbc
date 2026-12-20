// module/apps/gm-console/adapter-skills.mjs
// Алиасы навыков/статусов, выборка партии, карточки героев, броски проверок и Zero-Trust верификация.

import { CHARACTERISTICS } from "../../constants/characteristics.mjs";
import { isAeldariBranch } from "../../constants/aeldari-branches.mjs";
import { SKILLS_DEF, GROUP_SKILLS_DEF } from "../../constants/skills.mjs";
import { evalTest, rollTest, testOpts, testNotes } from "../../helpers/test.mjs";
import { evaluateFatiguePenalty } from "../../helpers/fatigue.mjs";
import { WH_STATUSES } from "../../combat/statuses.mjs";
import { SYS, esc, safeImg, normName, compareRu, setting, signedMod, plural } from "./util.mjs";
import { postSimpleCard } from "./cards.mjs";

export const STATUS_BY_ID = new Map(WH_STATUSES.map(s => [s.id, s]));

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
