// module/sheets/character/creation/skills-grant.mjs
// План, выдача и диалоги выбора стартовых и культурных навыков персонажа (бесплатно / grantedRank).

import { ruSpecialty, specialtyMatches } from "../../../constants/skills.mjs";
import { Dialog, WILD_SPEC, COMBINED_SPECS } from "../shared.mjs";
import { esc } from "../../../helpers/html.mjs";

const SK = {
  "acrobatics": "acrobatics", "athletics": "athletics", "awareness": "awareness", "charm": "charm",
  "command": "command", "commerce": "commerce", "deceive": "deceive", "dodge": "dodge", "inquiry": "inquiry",
  "interrogate": "interrogate", "intimidate": "intimidate", "logic": "logic", "medicae": "medicae",
  "parry": "parry", "psyniscience": "psyniscience", "scrutiny": "scrutiny", "security": "security",
  "sleight of hand": "sleightOfHand", "stealth": "stealth", "survival": "survival", "tech-use": "techUse", "tech use": "techUse"
};

// Префиксы групповых навыков. В корбуке они пишутся сокращённо и вразнобой
// («For. Lore», «Com. Lore», «Schol. Lore», «Navigate»), поэтому здесь ВСЕ
// варианты — иначе запись молча теряется при выдаче (баг: Техножрецу не
// доставалось For. Lore (Mechanicum)+10).
const GRP = {
  "common lore": "commonLore", "com. lore": "commonLore", "com lore": "commonLore", "общие знания": "commonLore",
  "forbidden lore": "forbiddenLore", "for. lore": "forbiddenLore", "for lore": "forbiddenLore", "запретные знания": "forbiddenLore",
  "scholastic lore": "scholasticLore", "schol. lore": "scholasticLore", "schol lore": "scholasticLore", "ученые знания": "scholasticLore", "учёные знания": "scholasticLore",
  "linguistics": "linguistics", "лингвистика": "linguistics",
  "navigation": "navigation", "navigate": "navigation", "навигация": "navigation",
  "operate": "operate", "управление": "operate",
  "trade": "trade", "ремесло": "trade"
};

const STEP = { untrained: 0, knows: 1, trained: 2, veteran: 3, expert: 4 };
const RANK_ORDER = ["untrained", "knows", "trained", "veteran", "expert"];
const rankOf = n => (n >= 30 ? "expert" : n >= 20 ? "veteran" : n >= 10 ? "trained" : "knows");
const promoteRank = r => RANK_ORDER[Math.min(RANK_ORDER.length - 1, Math.max(1, (STEP[r] || 0) + 1))];
const clean = s => String(s || "").replace(/[.;]+$/g, "").trim();
const norm = s => clean(s).toLowerCase().replace(/\s+/g, " ");

function splitTopComma(str) {
  const out = [];
  let d = 0, cur = "";
  for (const ch of String(str || "")) {
    if (ch === "(") d++;
    else if (ch === ")") d = Math.max(0, d - 1);
    if (ch === "," && d === 0) {
      if (cur.trim()) out.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

function splitSkillChoice(str) {
  const out = [];
  let d = 0, cur = "", i = 0;
  while (i < str.length) {
    const ch = str[i];
    if (ch === "(") d++;
    else if (ch === ")") d--;
    if (d === 0 && ch === "/") { out.push(cur); cur = ""; i++; continue; }
    const m = d === 0 ? str.slice(i).match(/^\s+или\s+/) : null;
    if (m) { out.push(cur); cur = ""; i += m[0].length; continue; }
    cur += ch; i++;
  }
  if (cur.trim()) out.push(cur);
  return out.map(s => s.trim()).filter(Boolean);
}

export class SkillsGrantCreationMixin {
  /**
   * Навыки, выдаваемые культурой легиона (стр. 489-506). Переиспользуем разбор
   * навыков создания: он уже умеет групповые навыки, специализации и «+10».
   */
  async _grantCultureSkills(cultFx) {
    const list = cultFx?.grantSkills || [];
    if (!list.length) return 0;
    return await this._grantCreationSkills({ race: { skills: list.join(", ") } });
  }

  _buildCreationSkillPlan({ race, past, sub, arch, extraSkills = [] }) {
    const raw = [race?.skills, past?.skills, sub?.skills, arch?.skills, ...(extraSkills || [])].filter(Boolean).join(", ");
    const fixed = [], choices = [], fixedMeta = [];
    const split = s => typeof this._splitTopLevel === "function" ? this._splitTopLevel(s) : splitTopComma(s);
    const sources = [
      { src: "race",  obj: race, raw: race?.skills },
      { src: "past",  obj: past, raw: past?.skills },
      { src: "sub",   obj: sub,  raw: sub?.skills },
      { src: "arch",  obj: arch, raw: arch?.skills },
      { src: "extra", obj: null, raw: (extraSkills || []).filter(Boolean).join(", ") }
    ];
    for (const { src, obj, raw: srcRaw } of sources) {
      if (!srcRaw) continue;
      const isRacialSrc = src === "race" || src === "past";
      const isAzurianeSrc = isRacialSrc && (obj?.label === "Азуриане" || /LamEldannar/i.test(String(obj?.skillsNote || "")));
      const isExoditeSrc = isRacialSrc && (obj?.label === "Экзодит" || /Trade\s*\(любые\s*4\).*\+10/i.test(String(obj?.skillsNote || "")));
      for (const e of split(srcRaw).map(clean).filter(Boolean)) {
        // Азуриане (b1[46-48]): Linguistics (LamEldannar (Aeldari)+10) ИЛИ (Aeldari+0, Corsair+0).
        if (isAzurianeSrc && /^Linguistics\s*\(\s*LamEldannar\s*\)\s*\+10$/i.test(e)) {
          choices.push({
            type: "or",
            source: src,
            raw: "Linguistics (LamEldannar (Aeldari)+10 или Aeldari+0, Corsair+0)",
            options: [
              { value: "Linguistics (LamEldannar Aeldari)+10", label: "Лингвистика (ЛамЭлданнар (Аэльдари))+10" },
              { value: "Linguistics (LamEldannar Aeldari), Linguistics (LamEldannar Corsair)", label: "Лингвистика (ЛамЭлданнар (Аэльдари))+0 и (Корсары)+0" }
            ]
          });
          continue;
        }
        const parts = splitSkillChoice(e);
        if (parts.length > 1) {
          choices.push({ type: "or", source: src, raw: e, options: parts.map(value => ({ value, label: this._ruSkills(value) })) });
          continue;
        }
        const freeGroup = e.match(/^(\d+)\s+(.+?)\s+на выбор$/i);
        if (freeGroup && GRP[norm(freeGroup[2])]) {
          const count = Number(freeGroup[1]) || 1, base = freeGroup[2];
          choices.push({ type: "wild", source: src, groupKey: GRP[norm(base)], raw: `${base} (любой ${count})`, base, count, suffix: "" });
          continue;
        }
        const im = e.match(/^(.*?)\s*\((.*)\)\s*(\+\d+)?\s*$/);
        if (im && GRP[norm(im[1])] && /\s+или\s+|\//.test(im[2]) && !/люб/i.test(im[2])) {
          const head = im[1].trim(), suffix = im[3] || "";
          const options = im[2].split(/\s+или\s+|\s*\/\s*/).map(s => s.trim()).filter(Boolean)
            .map(spec => { const value = `${head} (${spec})${suffix}`; return { value, label: this._ruSkills(value) }; });
          if (options.length > 1) { choices.push({ type: "or", source: src, raw: e, options }); continue; }
        }
        if (im && GRP[norm(im[1])] && /люб/i.test(im[2])) {
          const base = im[1].trim(), suffix = im[3] || "", gkey = GRP[norm(base)];
          const partsIn = splitTopComma(im[2]).flatMap(p => p.split(/\s*\+\s*/)).map(s => s.trim()).filter(Boolean);
          const named = partsIn.filter(p => !/люб/i.test(p)), wild = partsIn.filter(p => /люб/i.test(p));
          if (named.length) {
            const fixedStr = `${base} (${named.join(", ")})${suffix}`;
            fixed.push(fixedStr);
            fixedMeta.push({ value: fixedStr, source: src });
          }
          const count = wild.reduce((sum, p) => sum + (Number(p.match(/\d+/)?.[0]) || 1), 0);
          let upgradeSlots = 0;
          if (isAzurianeSrc && !suffix && count >= 2 && (gkey === "forbiddenLore" || gkey === "scholasticLore")) {
            upgradeSlots = 1;
          } else if (isExoditeSrc && !suffix && count >= 4 && gkey === "trade") {
            upgradeSlots = 2;
          }
          choices.push({ type: "wild", source: src, groupKey: gkey, raw: `${base} (${wild.join(", ")})${suffix}`, base, count, suffix, upgradeSlots });
          continue;
        }
        fixed.push(e);
        fixedMeta.push({ value: e, source: src });
      }
    }
    return { raw, fixed, fixedMeta, choices };
  }

  /**
   * Выдаёт навыки архетипа/расы БЕСПЛАТНО (стр. 5-21): проставляет grantedRank
   * (базовый уровень без траты опыта). Выборы «или» — диалог; групповые «(любое N)»
   * — плейсхолдеры для выбора игроком. Опыт тратится только за ступени сверх выданного.
   * Для Ремесленника Экзодитов (`arch.upgradeRacialTrades`) автоматически повышает
   * все расовые навыки Trade на +1 ступень (+0→+10, +10→+20).
   */
  async _grantCreationSkills({ race, past, sub, arch }, skillPicks = null, extraSkills = []) {
    const plan = this._buildCreationSkillPlan({ race, past, sub, arch, extraSkills });
    if (!plan.raw.trim()) return 0;
    const split = s => typeof this._splitTopLevel === "function" ? this._splitTopLevel(s) : splitTopComma(s);
    const upgradeTrades = Boolean(arch?.upgradeRacialTrades);
    const hasArchTradeChoice = plan.choices.some(c => c.source === "arch" && c.groupKey === "trade");

    // Вне мастера свободные специализации сохраняют прежнее поведение-плейсхолдер.
    const orChoices = plan.choices.filter(c => c.type === "or").map(c => c.options);
    const chosen = skillPicks ?? await this._promptSkillChoices(orChoices);

    const tagged = [];
    for (const fm of (plan.fixedMeta || plan.fixed.map(value => ({ value, source: "race" })))) {
      tagged.push({ raw: fm.value, racialTrade: upgradeTrades && (fm.source === "race" || fm.source === "past") });
    }
    if (!skillPicks) {
      for (const c of plan.choices.filter(x => x.type === "wild")) {
        tagged.push({ raw: c.raw, racialTrade: upgradeTrades && (c.source === "race" || c.source === "past") && c.groupKey === "trade" });
      }
    }
    for (const pick of (chosen || [])) {
      for (const atom of split(String(pick || ""))) {
        tagged.push({ raw: atom, racialTrade: upgradeTrades && !hasArchTradeChoice });
      }
    }

    const upd = {};
    const groupCache = {};   // key → рабочий массив записей
    const getGroup = k => (groupCache[k] ??= (globalThis.foundry?.utils?.deepClone
      ? foundry.utils.deepClone(this.actor.system.groupSkills?.[k] || [])
      : JSON.parse(JSON.stringify(this.actor.system.groupSkills?.[k] || []))));
    // Слоты «любые N» считаем за проход и сверяем с уже выданными генерацией
    // (wildSlot), иначе повторный прогон Мастера удваивает групповые навыки
    // (Человек: Common Lore ×4 → ×8). Выбранная игроком специализация занимает
    // свой слот и переживает пересчёт.
    const wildWant = {};   // gkey → сколько слотов даёт генерация
    const wildRank = {};   // gkey → лучший ранг среди источников
    const unknown  = [];   // нераспознанные записи (диагностика для ГМа)

    for (const entry of tagged) {
      let str = clean(entry.raw); if (!str) continue;
      const m = str.match(/\+(\d+)/);
      let rank = rankOf(m ? parseInt(m[1]) : 0);
      str = clean(str.replace(/\+\d+/, ""));
      const gm = str.match(/^(.*?)\s*\((.*)\)\s*$/);
      if (gm) {
        const gkey = GRP[norm(gm[1])];
        if (gkey) {
          if (gkey === "trade" && entry.racialTrade) rank = promoteRank(rank);
          const inside = gm[2].trim();
          const arr = getGroup(gkey);
          // Смешанный случай «(War, любое 1)» (Астартес, стр. 7): конкретная
          // специализация + N свободных слотов. Раньше вся запись уходила в
          // «любое», и War терялся — поэтому части разбираем по отдельности.
          const parts   = COMBINED_SPECS.has(norm(inside))
            ? [inside] : splitTopComma(inside).flatMap(p => /люб/i.test(inside) ? p.split(/\s*\+\s*/) : [p]).map(s => s.trim()).filter(Boolean);
          const wildPs  = parts.filter(p => /люб/i.test(p));
          const namedPs = parts.filter(p => !/люб/i.test(p));
          if (wildPs.length) {
            for (const p of wildPs) {
              const cnt = parseInt((p.match(/\d+/) || ["1"])[0]) || 1;
              wildWant[gkey] = (wildWant[gkey] || 0) + cnt;
              if ((STEP[rank] || 0) >= (STEP[wildRank[gkey]] || 0)) wildRank[gkey] = rank;
            }
            for (const rawSpec of namedPs) {
              const ru = ruSpecialty(rawSpec);
              const ent = arr.find(e => specialtyMatches(e.specialty, ru));
              if (ent) {
                ent.specialty = ru;
                if ((STEP[ent.grantedRank] || 0) < STEP[rank]) ent.grantedRank = rank;
                if ((STEP[ent.rank] || 0) < STEP[rank]) ent.rank = rank;
                ent.cost = 0;
              } else arr.push({ specialty: ru, rank, grantedRank: rank, cost: 0 });
            }
          } else {
            // Несколько специализаций ТОЛЬКО через запятую (в названиях бывает «and»/«и»,
            // напр. «Horus Heresy and Long War» — это ОДНА специализация, стр. 58-61).
            // Исключение — комбинированные названия, где запятая ВНУТРИ имени
            // («Warp, Daemons and Psykers» — единый навык, стр. 58): их не режем.
            const specs = COMBINED_SPECS.has(norm(inside))
              ? [inside]
              : splitTopComma(inside);
            for (const rawSpec of specs) {
              const ru = ruSpecialty(rawSpec);
              const ent = arr.find(e => specialtyMatches(e.specialty, ru));
              if (ent) {
                ent.specialty = ru;
                if ((STEP[ent.grantedRank] || 0) < STEP[rank]) ent.grantedRank = rank;
                if ((STEP[ent.rank] || 0) < STEP[rank]) ent.rank = rank;
                ent.cost = 0;
              } else arr.push({ specialty: ru, rank, grantedRank: rank, cost: 0 });
            }
          }
          continue;
        }
        // Скобки есть, но префикс не групповой навык — отметим как неизвестное,
        // если это и не обычный навык (проверка ниже).
      }
      const skey = SK[norm(str)];
      if (skey) {
        const cur = upd[`system.skills.${skey}.grantedRank`] || this.actor.system.skills?.[skey]?.grantedRank || "untrained";
        const better = (STEP[rank] >= (STEP[cur] || 0)) ? rank : cur;
        upd[`system.skills.${skey}.grantedRank`] = better;
        const curRank = this.actor.system.skills?.[skey]?.rank || "untrained";
        if ((STEP[curRank] || 0) < STEP[better]) upd[`system.skills.${skey}.rank`] = better;
        upd[`system.skills.${skey}.cost`] = 0;
      } else {
        // Не распознали — раньше запись просто исчезала. Теперь копим и сообщаем
        // ГМу, чтобы опечатка в данных архетипа была видна сразу.
        unknown.push(str);
      }
    }
    // Сверка слотов «любые N»: доводим их число ровно до положенного. Лишние
    // снимаем только с невыбранных плейсхолдеров — выбранное игроком остаётся.
    for (const [gk, want] of Object.entries(wildWant)) {
      const arr   = getGroup(gk);
      const rank  = wildRank[gk] || "knows";
      const slots = arr.filter(e => e?.wildSlot);
      if (slots.length > want) {
        const free = slots.filter(e => e.wild || norm(e.specialty) === norm(WILD_SPEC));
        for (const e of free.slice(0, slots.length - want)) arr.splice(arr.indexOf(e), 1);
      } else {
        for (let i = slots.length; i < want; i++)
          arr.push({ specialty: WILD_SPEC, rank, grantedRank: rank, cost: 0, wild: true, wildSlot: true });
      }
      // Ранг слотов подтягиваем до лучшего среди источников.
      for (const e of arr) if (e?.wildSlot) {
        e.grantedRank = rank;
        if ((STEP[e.rank] || 0) < STEP[rank]) e.rank = rank;
        e.cost = 0;
      }
    }
    for (const [gk, arr] of Object.entries(groupCache)) upd[`system.groupSkills.${gk}`] = arr;
    if (Object.keys(upd).length) await this.actor.update(upd);

    // Нераспознанное больше не теряется молча — говорим ГМу, что выдать руками.
    if (unknown.length) {
      console.warn("Warhammer DBC | Не распознаны стартовые навыки:", unknown);
      ui.notifications.warn(
        `Не распознано навыков: ${unknown.length} — выдайте вручную: ${unknown.join("; ")}`,
        { permanent: true });
    }

    const nSk = Object.keys(upd).filter(k => k.endsWith(".grantedRank")).length;
    const nGr = Object.values(groupCache).reduce((s, a) => s + a.length, 0);
    return nSk + nGr;
  }

  /** Диалог выбора «или»-навыков. choices — массивы {value,label}; возвращает value[]. */
  _promptSkillChoices(choices) {
    if (!choices?.length) return Promise.resolve([]);
    const rows = choices.map((opts, i) =>
      `<div class="atk-dlg-row wtc-row"><label class="wtc-lbl">Навык:</label><select class="wtc-sel" data-i="${i}">${opts.map(o => `<option value="${esc(o.value)}">${esc(o.label)}</option>`).join("")}</select></div>`
    ).join("");
    return new Promise(resolve => {
      new Dialog({
        title: "Выбор стартовых навыков",
        content: `<div class="wh-talent-choices"><p class="wtc-hint">Архетип/раса даёт выбор — уточни:</p>${rows}</div>`,
        buttons: { ok: { label: "Применить", callback: html => {
          const res = []; html.find("select[data-i]").each((_, el) => { if (el.value) res.push(el.value); }); resolve(res);
        } } },
        default: "ok", close: () => resolve([])
      }, { classes: ["dialog", "warhammer-dbc", "wh-holo", "wh-talent-dialog"], width: 460 }).render(true);
    });
  }
}
