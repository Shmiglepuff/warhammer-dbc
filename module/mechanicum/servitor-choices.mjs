// «Арсенал Механикум», раздел «Профили сервиторов». Выбор и проверка используют одну схему.
import { SERVITOR_REFLASH_CATALOG, getServitorVariant } from "../constants/mechanicum-servitors.mjs";
import { SKILLS_DEF, GROUP_SKILLS_DEF, GROUP_SKILL_SPECIALTIES, GROUP_SKILL_CATALOG,
  specialtySame, specialtyMatches, getGroupSkillSpecMeta } from "../constants/skills.mjs";
import { SKILL_RANKS } from "../constants/characteristics.mjs";
import { TALENT_LIBRARY } from "../constants/talents-library.mjs";
import { PSYCHIC_POWERS_LIBRARY } from "../constants/psychic-powers-library.mjs";
import { PSY_DISCIPLINES } from "../constants/disciplines.mjs";
import { sameTalent } from "./servitor-choices-operator.mjs";
export { checkServitorOperator, readServitorPlate, isServitorPlate, recordServitorPlate }
  from "./servitor-choices-operator.mjs";

const escape = s => String(s ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const steps = ["untrained", "knows", "trained", "veteran", "expert", "master"];
const byName = (a, b) => a.localeCompare(b, "ru");
const ranges = count => Array.from({ length: count }, (_, n) => [String(n + 1), String(n + 1)]);
const talentBranches = ["Рукопашные", "Разбойник", "Пугилист", "Берсерк"];
const rangedBranches = ["Стрелок", "Огнемётчик", "Метание", "Оружейник"];
const languageCore = ["Низкий Готик", "Высокий Готик", "Бинарный Кант"];
const languageExotic = new Set(["Глифы Хаоса", "Истинный Язык",
  ...GROUP_SKILL_CATALOG.linguistics.filter(s => /ксенос/i.test(s.section))
    .flatMap(s => s.items.map(i => i.name))]);
const programs = SERVITOR_REFLASH_CATALOG.filter(v => v.base === "armed" && v.reflashable);
// Код, подпись, модификатор редкости. Таблица в досье и расчёт используют одни значения.
export const SERVITOR_PROFILE_TYPES = [
  ["trade", "Ремесло +20", 3],
  ["common", "Ремесло +10 и два Общих знания +10", 3],
  ["forbidden", "Ремесло +10 и Запретное знание +0", 5],
  ["scholastic", "Ремесло +10 и Учёное знание +10", 3],
  ["pilot", "Навигация и Управление +10", 4],
  ["languages", "До пяти обычных языков +10", 3],
  ["exotic", "Ксеноязык или варп-язык и готик или кант +10", 5]
];
const skillOptions = [
  ...Object.entries(SKILLS_DEF).map(([skill, d]) => [skill, d.label]),
  ...Object.entries(GROUP_SKILL_SPECIALTIES).flatMap(([group, list]) =>
    list.map(s => [group + ":" + s, `${GROUP_SKILLS_DEF[group].label} (${s})`]))
];
const skillNames = new Map(skillOptions);
const litany = [["Bolt","Болтерное"], ["Flame","Огнемётное"], ["Grav","Гравитационное"],
  ["Las","Лазерное"], ["Launcher","Пусковое"], ["Melta","Мельта"], ["Solid Projectile","Снарядное"], ["Exotic","Экзотическое"]];

// В сокращённом поле requirement часть «For.Lore» обрезана по точке.
// Восстанавливаем ранги по страницам 295–298 Корбука для психосил с PR ≤ 3.
function mimirRequirement(item) {
  if (item.system.discipline !== "thaumaturgy") return item.system.requirement || "";
  const name = item.name.split(" / ")[0];
  const ten = ["Fortify Veil", "Tangle Weave", "Sense Presence", "Fortress of Mists", "Dream Deciphering"];
  const twenty = ["Resist Possession", "Weave Reader", "Warp-Hound"];
  const rank = twenty.includes(name) ? 20 : ten.includes(name) ? 10 : 0;
  const other = name === "Fortify Veil" ? ", Meditation" : name === "Fortress of Mists" ? ", Mist Shroud" : "";
  return "Forbidden Lore (Psykers)+" + rank + other;
}

function evaluate(ids, choices, actor, render) {
  const result = {
    ok: true, addSkills: {}, addGroupSkills: [], baseGroupSkills: [], baseTalents: [], addTalents: [],
    addTraits: [], addWeapons: [], addEquipment: [], selectedById: {}, rarityDelta: 0, notes: ""
  };
  const out = [], notes = [];
  const fail = error => {
    result.ok = false;
    result.error ??= error;
  };
  const write = s => { if (render) out.push(s); };
  const heading = s => write(`<strong class="sv-choice-heading">${escape(s)}</strong>`);
  const hint = s => write(`<small>${escape(s)}</small>`);
  const sections = [];
  const remember = (key, value) => {
    for (const id of sections) (result.selectedById[id] ??= {})[key] = value;
  };
  const section = (id, fn) => {
    const start = out.length;
    sections.push(id);
    fn();
    sections.pop();
    if (out.length > start) {
      if (id !== "base" && !out[start].startsWith("<strong")) {
        const label = ids.length>1 || sections.length ? getServitorVariant(id).name : "Параметры программы";
        out.splice(start, 0, `<strong class="sv-choice-heading">${escape(label)}</strong>`);
      }
      out.splice(start, 0, `<div class="sv-choice-set" data-sv-variant="${escape(id)}">`);
      write("</div>");
    }
  };
  function select(key, title, opts, fallback = "") {
    const value = String(choices[key] ?? fallback);
    remember(key, value);
    const valid = opts.some(([v]) => String(v) === value);
    if (!valid) fail("Выберите значение для поля «" + title + "».");
    if (render) {
      const blank = opts.some(([v]) => v === "") ? "" : '<option value="">Выберите…</option>';
      const options = opts.map(([v, label]) =>
        `<option value="${escape(v)}"${String(v) === value ? " selected" : ""}>${escape(label)}</option>`
      ).join("");
      write(`<label class="sv-choice"><span>${escape(title)}</span><select data-sv-choice="${escape(key)}">${blank}${options}</select></label>`);
    }
    return valid ? value : "";
  }
  function text(key, title) {
    const val = String(choices[key] ?? "").trim();
    remember(key, val);
    write(`<label class="sv-choice"><span>${escape(title)}</span><input type="text" data-sv-choice="${escape(key)}" maxlength="80" value="${escape(val)}"></label>`);
    if (!val || val.length > 80 || /[<>{}\[\]\u0000-\u001f]/u.test(val)) {
      fail("Укажите название для поля «" + title + "».");
      return "";
    }
    return val;
  }
  function numberOption({key, label, values, min = 1, max = Number.MAX_SAFE_INTEGER}) {
    const raw = String(choices[key] ?? values[0].value);
    const n = Number(raw);
    remember(key, raw);
    write(`<label class="sv-choice"><span>${escape(label)}</span><input type="number" step="1" min="${min}" max="${max}" data-sv-choice="${escape(key)}" value="${escape(raw)}"></label>`);
    if (!/^\d+$/.test(raw) || !Number.isSafeInteger(n) || n < min || n > max) {
      fail("Укажите допустимое целое значение для поля «" + label + "».");
    }
  }
  function grantGroup(group, specialty, rank, isBase = false) {
    const entry = { group, specialty, rank };
    const meta = getGroupSkillSpecMeta(group, specialty);
    if (meta?.char) entry.char = meta.char;
    if (isBase) result.baseGroupSkills.push(entry);
    result.addGroupSkills.push(entry);
    notes.push(`${GROUP_SKILLS_DEF[group].label} (${specialty}) +${SKILL_RANKS[rank].bonus}`);
  }
  function specs(prefix, group, count, rank, { isBase = false, values, block = [], linked = false } = {}) {
    const catalog = values || GROUP_SKILL_SPECIALTIES[group];
    const options = catalog.filter(s => !block.includes(s)).map(s => [s, s]);
    if (!values) options.push(["__other__", "Своя специализация…"]);
    for (let n = 0; n < count; ++n) {
      const key = prefix + n;
      const title = `${GROUP_SKILLS_DEF[group].label}${count > 1 ? " " + (n + 1) : ""} +${SKILL_RANKS[rank].bonus}`;
      let specialty = select(key, title, options);
      if (specialty === "__other__") {
        specialty = text(key + "Custom", "Специализация");
        specialty = getGroupSkillSpecMeta(group, specialty)?.name || specialty;
      }
      if (!specialty) continue;
      const duplicates = result.addGroupSkills.some(s => s.group === group && specialtySame(s.specialty, specialty) &&
        (linked || isBase || !result.baseGroupSkills.includes(s)));
      if (duplicates || block.some(s => specialtySame(s, specialty))) {
        fail(`Специализация «${specialty}» повторяется. Выберите другую.`);
        continue;
      }
      grantGroup(group, specialty, rank, isBase);
    }
  }
  function baseSkills(base) {
    if (choices.mode !== "create" || !["labor", "armed", "cherub", "schismatical", "archivid"].includes(base)) return;
    section("base", () => {
      heading("Начальные навыки");
      if (base === "archivid" || base === "schismatical") {
        const archivid = base === "archivid";
        const opts = { isBase: true };
        specs("baseCommon", "commonLore", 4, archivid ? "trained" : "knows", opts);
        specs("baseForbidden", "forbiddenLore", archivid ? 1 : 3, "knows",
          { ...opts, block: archivid ? [] : ["Механикум"] });
        specs("baseScholastic", "scholasticLore", archivid ? 2 : 3, "knows", opts);
        if (archivid) specs("baseLanguage", "linguistics", 2, "knows", opts);
        specs("baseTrade", "trade", 3, archivid ? "knows" : "trained", opts);
        if (!archivid) {
          heading("Литания чистки");
          for (let i = 0; i < 2; i++) {
            const type = select("baseLitany" + i, "Группа оружия " + (i + 1), litany);
            if (!type) continue;
            if (i && type === choices.baseLitany0) fail("Для Литании чистки нужны две разные группы оружия.");
            const spec = type === "Exotic" ? text("baseLitanyExotic", "Экзотическое оружие") : type;
            result.baseTalents.push("Litany of Cleaning (" + spec + ")");
          }
        }
        return;
      }
      if (base === "cherub") specs("baseCommon", "commonLore", 2, "trained", { isBase: true });
      specs("baseTrade", "trade", base === "armed" ? 1 : 2, base === "cherub" ? "veteran" : "knows",
        { isBase: true, block: base === "labor" ? ["Техномат"] : [] });
    });
  }
  function professional() {
    const count = Number(select("profileCount", "Количество профилей", ranges(5), "1"));
    const gm = globalThis.game?.user?.isGM === true;
    const free = count > 1 && choices.profileFree === true;
    if (count > 1) {
      remember("profileFree", free);
      if (!gm) fail("Для установки нескольких профилей обратитесь к ведущему.");
      if (gm) write(`<label class="sv-choice"><input type="checkbox" data-sv-choice="profileFree"${free ? " checked" : ""}>Без надбавки за дополнительные профили</label>`);
    }
    let rarity = 3;
    for (let i = 0; i < count; i++) {
      const p = `p${i}`;
      const type = select(p + "Type", `Профиль ${i + 1}`, SERVITOR_PROFILE_TYPES, "trade");
      rarity = Math.max(rarity, SERVITOR_PROFILE_TYPES.find(([key])=>key===type)?.[2] ?? 3);
      if (["trade", "common", "forbidden", "scholastic"].includes(type)) {
        specs(p + "Trade", "trade", 1, type === "trade" ? "veteran" : "trained");
      }
      switch (type) {
        case "common": specs(p + "Common", "commonLore", 2, "trained"); break;
        case "forbidden": specs(p + "Forbidden", "forbiddenLore", 1, "knows"); break;
        case "scholastic": specs(p + "Scholastic", "scholasticLore", 1, "trained"); break;
        case "pilot":
          specs(p + "Navigation", "navigation", 1, "trained");
          specs(p + "Operate", "operate", 1, "trained");
          break;
        case "languages": {
          const size = Number(select(p + "Count", "Количество языков", ranges(5), "1"));
          specs(p + "Language", "linguistics", size, "trained", { block: [...languageExotic] });
          break;
        }
        case "exotic":
          specs(p + "Exotic", "linguistics", 1, "trained",
            { block: GROUP_SKILL_SPECIALTIES.linguistics.filter(s => !languageExotic.has(s)) });
          specs(p + "Core", "linguistics", 1, "trained", { values: languageCore });
          break;
      }
    }
    result.rarityDelta = rarity - 3 + (free ? 0 : Math.max(0, count - 1));
  }

  function talents(id) {
    const kat = id.startsWith("armed-kataphron-");
    const branches = id === "armed-jupiter" ? rangedBranches : talentBranches;
    heading("Боевые таланты");
    let tiers;
    if (kat) {
      tiers = Array(16).fill(0);
      hint("Выберите 16 разных талантов. Не более шести II уровня и двух III уровня.");
    } else if (id === "armed-clipeus") tiers = [1, 1, 1, 1, 2, 2, 3];
    else {
      const mode = select("talentMode", "Набор", [["pair", "Два I уровня"], ["single", "Один II уровня"]], "pair");
      tiers = mode === "single" ? [2] : [1, 1];
    }
    const available = TALENT_LIBRARY.filter(t => kat || branches.includes(t.folder));
    const folders = [...new Set(available.map(t => t.folder).filter(Boolean))].sort(byName).map(f => [f, f]);
    const used = [0, 0, 0, 0];
    for (const [i, tier] of tiers.entries()) {
      const key = "talent" + i;
      const folder = kat ? select(key + "Folder", "Ветка " + (i + 1), folders, "Общие") : "";
      const list = available.filter(t => kat ? t.folder === folder : Number(t.system.tier) === tier);
      const opts = list.map(t => [t.name, (kat ? t.system.tier + " · " : "") + t.name.split(" / ").reverse().join(" / ")]);
      const name = select(key, "Талант " + (i + 1) + (tier ? " · ур. " + tier : ""), opts);
      const talent = list.find(t => t.name === name);
      if (!talent) continue;
      used[talent.system.tier]++;
      const spec = talent.system.specialization;
      if (spec) hint(spec);
      const grant = spec ? name.split(" / ")[0] + " (" + text(key + "Spec", "Специализация") + ")" : name;
      if (result.addTalents.some(t => sameTalent(t, grant)) ||
          ["Ambidextrous", "Jaded", "Nerves of Steel", "Two Weapon Wielder"].some(t => sameTalent(grant, t))) {
        fail("Повтор таланта «" + grant + "». Выберите другой.");
      } else result.addTalents.push(grant);
    }
    if (kat && (used[2] > 6 || used[3] > 2)) fail("Превышено число талантов II или III уровня Катафрона.");
  }

  function kataphron(id) {
    talents(id);
    heading("Навыки Катафрона");
    hint("Каждый выбор повышает навык на один ранг. Можно повышать повторно до +20.");
    const levels = new Map([["athletics", 1], ["awareness", 1]]);
    for (const g of result.baseGroupSkills) levels.set(g.group + ":" + g.specialty, steps.indexOf(g.rank));
    for (let i = 0; i < 12; i++) {
      const selected = select("katSkill" + i, "Навык " + (i + 1), skillOptions);
      if (!selected) continue;
      const next = (levels.get(selected) || 0) + 1;
      if (next > 3) fail("Нельзя поднять навык «" + skillNames.get(selected) + "» выше +20.");
      else levels.set(selected, next);
    }
    for (const [key, level] of levels) {
      const [skill, specialty] = key.split(":");
      if (specialty) {
        if (level > 1 || !result.baseGroupSkills.some(s => s.group === skill && s.specialty === specialty)) {
          grantGroup(skill, specialty, steps[level]);
        }
      } else if (level > 1 || !["athletics", "awareness"].includes(skill)) result.addSkills[skill] = steps[level];
    }
  }

  function nephilim(isTrue) {
    const separate = { linked: true };
    specs("nephCommon", "commonLore", isTrue ? 5 : 2, isTrue ? "expert" : "trained", separate);
    specs("nephForbidden", "forbiddenLore", isTrue ? 4 : 2, isTrue ? "veteran" : "trained", separate);
    specs("nephScholastic", "scholasticLore", isTrue ? 5 : 3, isTrue ? "veteran" : "trained", separate);
    specs("nephTrade", "trade", isTrue ? 4 : 2, isTrue ? "expert" : "veteran", separate);
    if (!isTrue) return;
    for (let i = 0; i < 2; i++) {
      const key = select("mastery" + i, "Мастерство " + (i + 1), skillOptions);
      if (!key) continue;
      const name = "Mastery (" + skillNames.get(key) + ")";
      if (result.addTalents.includes(name)) fail("Для Мастерства нужны разные навыки.");
      else result.addTalents.push(name);
    }
  }

  function mimir() {
    const discipline = select("mimirSchool", "Дисциплина", Object.entries(PSY_DISCIPLINES)
      .filter(([k, d]) => k === "thaumaturgy" || ["Фундаментальные", "Редкие"].includes(d.group))
      .map(([k, d]) => [k, d.label]), "thaumaturgy");
    const pool = PSYCHIC_POWERS_LIBRARY.filter(p => p.system.discipline === discipline && Number(p.system.prRequired || 0) <= 3);
    const options = pool.map(p => [p.name, p.name.split(" / ").reverse().join(" / ")]);
    heading("Четыре психосилы · PR 3");
    for (let i = 0; i < 4; i++) {
      const name = select("mimirPower" + i, "Психосила " + (i + 1), options);
      const item = pool.find(p => p.name === name);
      if (!item) continue;
      if (result.addEquipment.some(g => g.name === name)) fail("Выберите четыре разных психосилы.");
      const requirement = mimirRequirement(item);
      if (requirement) hint(requirement);
      result.addEquipment.push({ name, type: item.type, img: item.img, system: { ...item.system, requirement, cost: 0 } });
    }
    const known = [...Array.from(actor?.items ?? []), ...result.addEquipment];
    for (const p of result.addEquipment) {
      for (const req of (p.system.requirement || "").split(/,\s*/).filter(Boolean)) {
        const attr = /^([WTAPFI]) (\d+)\+?$/i.exec(req);
        const sk = /^(Awareness|Medicae)\+(\d+)$/i.exec(req);
        let ok;
        if (attr) {
          const key = { W: "wp", T: "t", A: "ag", P: "per", F: "fel", I: "int" }[attr[1]];
          const value = actor?.system?.characteristics?.[key];
          ok = Number(value?.total ?? value?.base ?? 0) >= Number(attr[2]);
        } else if (sk) {
          const rank = actor?.system?.skills?.[sk[1].toLowerCase()]?.rank;
          ok = (SKILL_RANKS[rank]?.bonus ?? (sk[1] === "Awareness" ? 10 : -20)) >= Number(sk[2]);
        } else if (req.startsWith("Forbidden Lore (Psykers)+")) {
          ok = actor?.system?.groupSkills?.forbiddenLore?.some(e =>
            specialtyMatches(e.specialty, "Псайкеры") &&
            (SKILL_RANKS[e.rank]?.bonus ?? -20) >= Number(req.split("+")[1]));
        } else ok = known.some(t => ["talent", "psychicPower"].includes(t.type) && sameTalent(t.name, req));
        if (!ok) fail("Для «" + p.name + "» требуется " + req + ".");
      }
    }
  }

  function variant(id) {
    const v = getServitorVariant(id);
    if (!v) return fail("Неизвестный класс сервитора.");
    section(id, () => {
      for (const option of v.options ?? []) {
        if (option.kind === "number") numberOption(option);
        else select(option.key, option.label, option.values.map(o => [o.value, o.label]), option.values[0]?.value);
      }
      switch (id) {
        case "armed-pugnis": case "armed-jupiter": case "armed-clipeus": talents(id); break;
        case "armed-kataphron-breacher": case "armed-kataphron-destroyer": kataphron(id); break;
        case "labor-loaded": professional(); break;
        case "labor-monotask": specs("monoTrade", "trade", 1, "trained"); break;
        case "labor-heavy-repair": specs("repairTrade", "trade", 2, "trained"); break;
        case "labor-janus":
          specs("janusCommon", "commonLore", 6, "veteran");
          specs("janusScholastic", "scholasticLore", 4, "trained");
          specs("janusTrade", "trade", 5, "trained");
          break;
        case "labor-munitorum-guard": {
          const program = select("guardProgram", "Боевая программа",
            [["", "Без дополнительной программы"], ...programs.map(p => [p.id, p.name])]);
          if (program) variant(program);
          break;
        }
        case "cherub-nephilim": case "cherub-true-nephilim": nephilim(id === "cherub-true-nephilim"); break;
        case "skull-mimir": mimir(); break;
      }
    });
  }

  baseSkills(choices.base || getServitorVariant(ids[0])?.base);
  for (const id of ids) variant(id);
  result.notes = [...notes, ...result.addTalents].join(", ");
  return render ? out.join("") : result;
}

export function renderServitorChoices(ids = [], choices = {}, actor) {
  return evaluate(ids, choices, actor, true);
}

export function resolveServitorChoices(ids = [], choices = {}, actor) {
  return evaluate(ids, choices, actor, false);
}
