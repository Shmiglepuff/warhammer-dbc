// module/sheets/character/creation/gear-grant/plan.mjs
// Разбор строк стартового снаряжения, композиция плана и извлечение запросов свободного выбора.

import { creationGearRequest, isPrimarisContext } from "../gear-rules.mjs";
import {
  PRIMARIS_RACE_GEAR,
  splitGearTopSegments,
  primarisOverrideArchGear
} from "./aliases.mjs";

/** Нормализует составные фразы «X или Y (до R1)» так, чтобы обе ветви сохраняли тип, количество и редкость. */
export function normalizeCompoundGearChoice(entry) {
  let s = String(entry || "").trim();
  s = s.replace(
    /^(\d+\s+модификац[а-яё]+)\s+для\s+оружия\s+или\s+брони(.*)$/i,
    "$1 для оружия$2 или $1 для брони$2"
  );
  s = s.replace(
    /^(\d+)\s+(модификац[а-яё]+)\s+или\s+(систем[а-яё]*)\s+для\s+брони(.*)$/i,
    "$1 $2 для брони$4 или $1 $3 для брони$4"
  );
  s = s.replace(
    /^(\d+)\s+(модификац[а-яё]+\s+для\s+брони)\s+или\s+(систем[а-яё]*\s+для\s+брони)(.*)$/i,
    "$1 $2$4 или $1 $3$4"
  );
  s = s.replace(
    /^(\d+\s+(?:люб[а-яё]+|стандартн[а-яё]+)\s+(?:примитивн[а-яё]+\s+)?)рукопашн[а-яё]+\s+или\s+стрелков[а-яё]+\s+(оружи[а-яё]+.*)$/i,
    "$1рукопашных $2 или $1стрелковых $2"
  );
  s = s.replace(
    /^(\d+)\s+(бионик[а-яё]*)\s*(?:\/|\s+или\s+)\s*(кибернетик[а-яё]*)(.*)$/i,
    "$1 $2$4 или $1 $3$4"
  );
  s = s.replace(
    /^(\d+)\s+(ядов)\s*(?:\/|\s+или\s+)\s*(наркотик[а-яё]*)(.*)$/i,
    "$1 $2$4 или $1 $3$4"
  );
  s = s.replace(
    /^(\d+\s+оружи[а-яё]+\s+типа\s+)меч\s+или\s+копь[ёе](.*)$/i,
    "$1Меч$2 или $1Копьё$2"
  );
  s = s.replace(
    /^Power\s*\/\s*Wraithbone\s+Weapon(.*)$/i,
    "Power Weapon$1 или Wraithbone Weapon$1"
  );
  s = s.replace(
    /^(\d+\s+мистическ[а-яё]+\s+)(снаряжен[а-яё]+)\s+или\s+(инструмент[а-яё]*)(.*)$/i,
    "$1$2$4 или $1$3$4"
  );
  s = s.replace(
    /^(\d+\s+L\.\s+)(гранат[а-яё]*)\s+или\s+(бомб[а-яё]*)(.*)$/i,
    "$1$2$4 или $1$3$4"
  );
  s = s.replace(
    /^(.+?\s+и\s+)?(\d+)\s*(?:[×xх]\s*|\s+)([A-Za-z]+)\s+или\s+([A-Za-z]+)\s+(Grenades?)(.*)$/i,
    (_, lead = "", n, a, b, unit, tail) => `${lead}${n} ${a} ${unit}${tail} или ${lead}${n} ${b} ${unit}${tail}`
  );
  return s;
}

/** Разбивка варианта снаряжения с учётом вложенности скобок (не рвёт ступени «R1 (Best.Q) / R2 (Good.Q) / R3»). */
export function splitGearChoice(str) {
  const norm = normalizeCompoundGearChoice(str);
  const raw = [];
  let d = 0, cur = "", i = 0;
  while (i < norm.length) {
    const ch = norm[i];
    if (ch === "(") d++; else if (ch === ")") d = Math.max(0, d - 1);
    if (d === 0 && ch === "/") { raw.push({ text: cur, sep: " / " }); cur = ""; i++; continue; }
    const m = d === 0 ? norm.slice(i).match(/^\s+или\s+/i) : null;
    if (m) { raw.push({ text: cur, sep: " или " }); cur = ""; i += m[0].length; continue; }
    cur += ch; i++;
  }
  if (cur.trim()) raw.push({ text: cur, sep: "" });
  const merged = [];
  for (let k = 0; k < raw.length; k++) {
    const part = raw[k].text.trim();
    if (!part) continue;
    const prevSep = k > 0 ? raw[k - 1].sep : "";
    if (merged.length && /^R\s*-?\d+(?:\b|\s|\()/i.test(part)) {
      merged[merged.length - 1] += `${prevSep}${part}`;
    } else {
      merged.push(part);
    }
  }
  return merged.filter(Boolean);
}

/** Разделяет связку «и» / «+» ТОЛЬКО на верхнем уровне скобок (не ломает «(2 Good.Q и 1 Best.Q)»). */
export function splitGearConjunctions(value) {
  const s = String(value || "").trim()
    .replace(
      /(\d+)\s+(магазин[а-яё]*\s+болтов)\s+(до\s+R\s*-?\d+)\s+и\s+(\d+)\s+(до\s+R\s*-?\d+)/gi,
      "$1 $2 $3 и $4 $2 $5"
    )
    .replace(
      /(\d+)\s+(рецепт[а-яё]*\s+алхимии)\s+(R\s*-?\d+)\s+и\s+(\d+)\s+рецепт[а-яё]*\s+(R\s*-?\d+)/gi,
      "$1 $2 $3 и $4 рецепта Алхимии $5"
    );
  if (!s) return [];
  const out = [];
  let depth = 0, cur = "";
  const SINGLE_PHRASE_RE = /^(?:инструмент|друкхари|санк|домин|остальн|брони|оружия|модификац|систем|механикум)/i;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    if (depth === 0) {
      const rest = s.slice(i);
      const mPlus = rest.match(/^\s+\+\s+(?=[A-ZА-ЯЁ])/);
      if (mPlus) {
        if (cur.trim()) out.push(cur.trim());
        cur = "";
        i += mPlus[0].length - 1;
        continue;
      }
      const mAnd = rest.match(/^\s+и\s+/i);
      if (mAnd) {
        const after = rest.slice(mAnd[0].length);
        const isSplitTarget = /^\d+\s/.test(after)
          || /^(?:L\.\s*[A-Z]|Vulcanized Cloak\b|Щит Претория|Священный Текст|штык(?:\b|$))/i.test(after)
          || (/^[A-ZА-ЯЁ]/.test(after) && !SINGLE_PHRASE_RE.test(after) && cur.trim().length > 3);
        if (isSplitTarget) {
          if (cur.trim()) out.push(cur.trim());
          cur = "";
          i += mAnd[0].length - 1;
          continue;
        }
      }
    }
    cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out.filter(Boolean);
}

export function parseGearLayoutFromSources(sources, splitTopLevel) {
  const layout = [], choiceDefs = [];
  for (const { src, text } of (sources || [])) {
    const raw = String(text || "");
    const entries = raw.trim()
      ? splitTopLevel(raw.replace(/\*\*/g, "")
        .replace(/Снаряжения\/Инструментов/g, "Снаряжения и Инструментов")
        .replace(/Аэльдари\s+или\s+Друкхари/gi, "Аэльдари либо Друкхари")
        .replace(/,\s*или\s+/gi, " или ")
        .replace(/;\s*/g, ", ")
        .replace(/(?<!\bL)\.\s+(?=[A-ZА-ЯЁ])/g, ", "))
      : [];
    for (const entry of entries) {
      const parts = splitGearChoice(entry);
      if (parts.length > 1) { layout.push({ ci: choiceDefs.length, source: src }); choiceDefs.push(parts); }
      else layout.push({ fixed: entry, source: src });
    }
  }
  return { layout, choiceDefs };
}

export function resolveGearEntriesWithSources(layout, choiceDefs, picks, fallbackFirst = false) {
  const resolved = [];
  const resolvedSources = [];
  for (const entry of layout) {
    const value = entry.fixed != null
      ? entry.fixed
      : (picks[entry.ci] || (fallbackFirst ? choiceDefs[entry.ci]?.[0] : "") || "");
    for (const item of splitGearConjunctions(value)) {
      resolved.push(item);
      resolvedSources.push(entry.source || "arch");
    }
  }
  return { resolved, resolvedSources };
}

export function composeCreationGearRaw({ race, past, sub, arch, archKey = "", subKey = "", extraOriginGear = [] }) {
  const expandEmbeddedMods = str => splitGearTopSegments(str).flatMap(seg => {
    // «Имплант левой руки Best.Q (3 модификации, Кабал Отсечённых)» — моды идут через отдельный пул улучшений, а сам имплант выдаётся.
    if (/имплант\s+левой\s+руки/i.test(seg) && /\(\s*\d+\s+модификац/i.test(seg)) {
      return [seg.replace(/\s*\(\s*\d+\s+модификац[^)]*\)/i, "").trim()];
    }
    // «набор инструментов Астартес (Combi-Tool Good.Q, Multikey, Auspex)» → 3 отдельных предмета.
    const mKit = seg.match(/^набор\s+инструментов(?:\s+астартес)?\s*\(([^)]+)\)$/i);
    if (mKit) {
      return mKit[1].split(/\s*,\s*/).map(x => x.trim()).filter(Boolean);
    }
    // Встроенные в скобки отдельные модификации: «Autopistol (Good.Q, +Silencer)», «Vox-Legi Shotgun (+Pistol Grip)», «Xeno Hides (+Jack Chains, Best.Q)».
    const embeddedExtras = [];
    let cleanedSeg = seg;
    for (const [re, modLabel] of [
      [/,?\s*\+\s*silencer\b/i, "Глушитель"],
      [/,?\s*\+\s*pistol\s+grip\b/i, "Пистолетная Рукоятка"],
      [/,?\s*\+\s*jack\s+chains\b/i, "Стальные Колодки"]
    ]) {
      if (re.test(cleanedSeg)) {
        cleanedSeg = cleanedSeg.replace(re, "").replace(/\(\s*,\s*/g, "(").replace(/\(\s*\)/g, "").trim();
        embeddedExtras.push(modLabel);
      }
    }
    // «перекрашенный Arbites Carapace (Good.Q, ...) с 2 модификациями (до R2)» → [броня, «2 модификации для брони (до R2)»]
    // «Autopistol (Best.Q) с 2 модификациями (до R2)» → [оружие, «2 модификации для оружия (до R2)»]
    const mMod = cleanedSeg.match(/^(.+?)\s+с\s+(\d+)\s+модификац[а-яё]+(.*)$/i);
    if (mMod) {
      const base = mMod[1].trim();
      const count = mMod[2];
      const tail = (mMod[3] || "").trim();
      const isArm = /armou?r|carapace|брон[яиюей]|доспех|панцирь/i.test(base);
      return [base, `${count} модификации для ${isArm ? "брони" : "оружия"}${tail ? ` ${tail}` : ""}`, ...embeddedExtras];
    }
    return [cleanedSeg, ...embeddedExtras];
  }).join(", ");

  const isPrimaris = isPrimarisContext({ sub, subKey });
  const archGearBase = isPrimaris
    ? primarisOverrideArchGear(arch, archKey)
    : String(arch?.gear || "");
  let archGear = expandEmbeddedMods(archGearBase.replace(/как у Еретеха \(корбук, стр\. 20\),?\s*(?:но без запретных томов:\s*)?/i, ""));
  let raceGear = isPrimaris ? PRIMARIS_RACE_GEAR : String(race?.gear || "");
  // Ночной Охотник (nl03): «может заменить расовую Силовую Броню на Scout Carapace (Best.Q)» → явный выбор двух броней.
  const mOptReplace = archGear.match(/может\s+заменить\s+расов[а-яё]*\s+силов[а-яё]*\s+брон[а-яё]*\s+на\s+([^,;]+)/i);
  if (mOptReplace && !isPrimaris) {
    const altArmor = mOptReplace[1].trim();
    const racialPa = splitGearTopSegments(raceGear).find(seg => /\bpower\s+armou?r\b|силов[а-яё]*\s+брон/i.test(seg)) || "Power Armour Mk III-VII";
    raceGear = splitGearTopSegments(raceGear).filter(seg => !/\bpower\s+armou?r\b|силов[а-яё]*\s+брон/i.test(seg)).join(", ");
    archGear = archGear.replace(mOptReplace[0], `${racialPa} или ${altArmor}`);
  }
  if (/заменяет\s+стартов[а-яё]*\s+силов[а-яё]*\s+брон/i.test(archGear)
      || /power\s+armou?r\s*\(\s*эгида\s*\)/i.test(archGear)) {
    raceGear = splitGearTopSegments(raceGear)
      .filter(seg => !/\bpower\s+armou?r\b|mk\s*x\s*primaris|силов[а-яё]*\s+брон/i.test(seg))
      .join(", ");
  }
  // Не дублируем боевой нож Астартес, если архетип (напр. Разведчик loyal18) уже выдаёт L. Combat Knife.
  if (/\bL\.\s*Combat\s+Knife\b/i.test(archGear)) {
    raceGear = splitGearTopSegments(raceGear)
      .filter(seg => !/\bAstartes\s+Combat\s+Knife\b/i.test(seg))
      .join(", ");
  }
  const subGear = expandEmbeddedMods(Array.isArray(sub?.gear) ? sub.gear.filter(Boolean).join(", ") : String(sub?.gear || ""));
  const origGear = expandEmbeddedMods(Array.isArray(extraOriginGear) ? extraOriginGear.filter(Boolean).join("; ") : String(extraOriginGear || ""));
  if (sub?.replacesBaseGear) {
    // Субраса вроде Мандрагоры заменяет боевое стартовое снаряжение, сохраняя лишь базовые «снаряжение и инструменты».
    const keepTools = [race?.gear, past?.gear]
      .filter(Boolean)
      .flatMap(g => String(g).split(/\s*[;,]\s*/))
      .filter(part => /снаряжен|инструмент/i.test(part));
    const sources = [
      { src: "race", text: keepTools.join(", ") },
      { src: "sub", text: subGear },
      { src: "origin", text: origGear }
    ].filter(s => s.text && s.text.trim());
    const raw = sources.map(s => s.text).join(", ");
    return { archGear: "", archHasArmor: /armou?r|carapace|брон[яиюей]|доспех|панцирь|tunic|туника/i.test(subGear), sources, raw };
  }
  const sources = [
    { src: "arch", text: archGear },
    { src: "race", text: raceGear },
    { src: "past", text: String(past?.gear || "") },
    { src: "sub", text: subGear },
    { src: "origin", text: origGear }
  ].filter(s => s.text && s.text.trim());
  const archHasArmor = splitGearTopSegments(archGear).some(seg =>
    !/модификац|систем[а-яё]*\s+для\s+брони|шлем-череп|интегрирован/i.test(seg)
    && /armou?r|carapace|брон[яиюей]|доспех|панцирь|wychsuit|ведьмин\s+костюм|xeno\s*hides|ксеношкур/i.test(seg)
  );
  const raw = sources.map(s => s.text).join(", ");
  return { archGear, archHasArmor, sources, raw };
}

export function extractGearRequests(resolved) {
  const requests = [];
  for (let ri = 0; ri < resolved.length; ri++) {
    const r = resolved[ri];
    if (/хот-?шот\s+дампер|химических\s+реагентов|\+?\d+\s+очк[ао]?\s+стартов[а-яё]*\s+снаряжен/i.test(r)) continue;
    if (!/люб|модификац|систем[а-яё]*\s+для\s+брони|доз|химии|рецепт|магазин|бионик|биоимплант|кибернетик|мехадендрит|имплант[а-яё]*(?:\s+[а-яё]+){0,3}\s+до\s+R|элемент|предмет[а-яё]*\s+арсенала|стандартных|снаряжени[ея]|инструмент[а-яё]*(?:\s+\(|\s+до\s+R)|броня\s+до|броня\s+эльдар|комплект\s+брони|оружи[а-яё]+\s+типа|примитивн[а-яё]*\s+оружи|ближн[а-яё]*\s+оружи|стрелков[а-яё]*\s+оружи|ядов|наркотик[а-яё]*\s+до|(?:^|[^а-яё])рун[аы](?=$|[^а-яё])|аспектн[а-яё]+\s+брон|aspect\s+armou?r|(?:shuriken|eldar\s+las|monofilament|chain|power|wraithbone|nemesis\s+force|force|shock)\s+weapon|моносетевое\s+оружие|друкхарийское\s+оружие|\d+\s+L\.\s+(?:гранат|бомб)/i.test(r)) continue;
    const isArsenal = /элемент[а-яё]*\s+арсенала|предмет[а-яё]*\s+арсенала|арлекинское\s+снаряжение|любой\s+предмет/i.test(r);
    const isRune = /(?:^|[^а-яё])рун[аы]\s+до\s+R/i.test(r);
    const isAspectArmor = /аспектн[а-яё]+\s+брон|aspect\s+armou?r/i.test(r);
    const isGrenadeOrBomb = /\d+\s+L\.\s+(?:гранат|бомб)/i.test(r);
    const kind = isArsenal ? "any"
      : isRune ? "gear"
      : isAspectArmor ? "armor"
      : isGrenadeOrBomb ? "weapons"
      : /мехадендрит|бионик|биоимплант|кибернетик|имплант[а-яё]*(?:\s+[а-яё]+){0,3}\s+до\s+R/i.test(r) ? "implant"
      : /доз|химии|рецепт|ядов|наркотик/i.test(r) ? "chemistry"
      : /магазин/i.test(r) ? "ammo"
      : /систем[а-яё]*\s+для\s+брони/i.test(r) ? "system"
      : /модификац.*брони/i.test(r) ? "armorMod"
      : /модификац/i.test(r) ? "weaponMod"
      : /рукопашн|ближн|оружи[а-яё]+\s+типа\s+(?:меч|копь[ёе])|(?:chain|power|wraithbone|nemesis\s+force|force|shock)\s+weapon/i.test(r) ? "melee"
      : /стрелков/i.test(r) ? "ranged"
      : /любое\s+(?:человеческое\s+)?оружие|примитивн[а-яё]*\s+оружи|оружие\s+(?:до\s+R|\(|друкхарий|shuriken|eldar\s+las|monofilament|моносетевое)|(?:shuriken|eldar\s+las|monofilament)\s+weapon/i.test(r) ? "weapons"
      : /броня\s+до|комплект\s+брони|броня\s+эльдар|любая\s+броня/i.test(r) ? "armor" : "gear";
    const req = creationGearRequest(ri, r, kind);
    if (/друкхари|drukhari/i.test(r)) req.allowDrukhari = true;
    requests.push(req);
  }
  return requests;
}

/** Модель этапа снаряжения: те же исходные строки и правила, что при выдаче. */
export function buildCreationGearPlan(sheet, { race, past, sub, arch, archKey = "", subKey = "", extraOriginGear = [], isAstartes, picks = [] }) {
  const { archGear, archHasArmor, sources, raw } = composeCreationGearRaw({ race, past, sub, arch, archKey, subKey, extraOriginGear });
  const { layout, choiceDefs } = parseGearLayoutFromSources(sources, s => sheet._splitTopLevel(s));
  const { resolved, resolvedSources } = resolveGearEntriesWithSources(layout, choiceDefs, picks, true);
  const requests = extractGearRequests(resolved);
  return { archGear, archHasArmor, raw, layout, choiceDefs, resolved, resolvedSources, requests };
}
