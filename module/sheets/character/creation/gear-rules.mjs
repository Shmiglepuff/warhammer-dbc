// module/sheets/character/creation/gear-rules.mjs
// Чистые правила стартового снаряжения: редкость, качество, фракционные и книжные ограничения.

/** Встроенные модификации любой силовой брони (корбук, стр. 233). */
export const POWER_ARMOUR_BUILT_INS = ["Термальная", "Герметизирующая Пена", "Сопла", "Охладитель"];

/** Обмен стартового снаряжения на модификации (корбук DoomBC, стр. 23): 1 позиция → 3 модификации ≤ R2. */
export const GEAR_MOD_EXCHANGE_COUNT = 3;
export const GEAR_MOD_EXCHANGE_MAX_RARITY = 2;
export const GEAR_MOD_EXCHANGE_PACKS = ["weapon-mods", "armor-mods", "armour-systems"];

const EXCHANGE_MULTI_REQ_KINDS = new Set(["weapons", "melee", "ranged", "armor", "implant", "any"]);
const EXCHANGE_ACTOR_ITEM_TYPES = new Set(["weapon", "armor", "forcefield", "gear", "tool", "drug", "implant", "cybernetic"]);

/**
 * Можно ли обменять строку стартового снаряжения на 3 модификации ≤ R2 (корбук, стр. 23).
 * Запрещает обмен модификаций, записей «нельзя поменять» (напр. Skitarii War Plate),
 * абстрактных примечаний (+2 ОС, «по архетипу», «+1 к качеству») и чистых боеприпасов.
 * Для мульти-слотов оружия/брони/имплантов (`2 любых рукопашных оружия`) возвращает `maxQty = req.qty`,
 * для одиночных предметов и сборок расходников (`5 элементов Снаряжения до R1`) — `maxQty = 1`.
 */
export function isExchangeableStartingGear(label, req = null) {
  const s = String(label || "").trim();
  if (!s) return { ok: false, maxQty: 0, reason: "" };
  if (/нельзя\s+(?:по|об)?менять/i.test(s)) {
    return { ok: false, maxQty: 0, reason: "Нельзя обменять по правилам архетипа" };
  }
  if (req && (req.kind === "weaponMod" || req.kind === "armorMod" || req.kind === "system")) {
    return { ok: false, maxQty: 0, reason: "Модификации нельзя обменять на другие модификации" };
  }
  if (/(?:^|[\s(])(?:\d+\s+)?модификац[а-яё]*|систем[а-яё]*\s+для\s+брони|^\+?\s*ammo\s+selector\b/i.test(s)) {
    return { ok: false, maxQty: 0, reason: "Модификации нельзя обменять на другие модификации" };
  }
  if (req?.kind === "ammo" || /магазин[а-яё]*\s+(?:болтов|спецпатронов)|хот-?шот\s+дампер|химических\s+реагентов/i.test(s)) {
    return { ok: false, maxQty: 0, reason: "Боеприпасы и реагенты не обмениваются на модификации" };
  }
  if (/по\s+архетипу|^(?:импланты\s+механикум|mechanicum\s+implants)\b|\+?\d+\s+очк[ао]?\s+стартов|\+\d+\s+к\s+качеству|бесплатно\s+модифицируется|записи\s+ритуалов/i.test(s)) {
    return { ok: false, maxQty: 0, reason: "Служебное правило или бонус — не обменивается" };
  }
  const maxQty = (req && Number(req.qty) > 1 && EXCHANGE_MULTI_REQ_KINDS.has(req.kind))
    ? Math.max(1, Math.floor(Number(req.qty)))
    : 1;
  return { ok: true, maxQty, reason: "" };
}

/** Приводит карту обменов `{ [resolvedIndex]: count }` к допустимым индексам и лимитам `plan`. */
export function sanitizeGearExchanges(exchanges, plan) {
  if (!exchanges || typeof exchanges !== "object" || Array.isArray(exchanges) || !plan?.resolved?.length) return {};
  const reqByIdx = new Map((plan.requests || []).map(r => [r.index, r]));
  const out = {};
  for (const [rawKey, rawVal] of Object.entries(exchanges)) {
    const idx = Number(rawKey);
    if (!Number.isInteger(idx) || idx < 0 || idx >= plan.resolved.length) continue;
    const n = Math.floor(Number(rawVal) || 0);
    if (n <= 0) continue;
    const elig = isExchangeableStartingGear(plan.resolved[idx], reqByIdx.get(idx) || null);
    if (!elig.ok) continue;
    out[idx] = Math.min(elig.maxQty, n);
  }
  return out;
}

/** Суммарное количество обменянных позиций стартового снаряжения. */
export function totalGearExchangedCount(exchanges) {
  if (!exchanges || typeof exchanges !== "object") return 0;
  let sum = 0;
  for (const v of Object.values(exchanges)) sum += Math.max(0, Math.floor(Number(v) || 0));
  return sum;
}

/** Можно ли обменять существующий предмет на листе актора на 3 модификации ≤ R2 (DoomBC, стр. 23). */
export function isExchangeableActorItem(item) {
  if (!item || !EXCHANGE_ACTOR_ITEM_TYPES.has(item.type)) return false;
  const builtIn = typeof item.getFlag === "function"
    ? Boolean(item.getFlag("warhammer-dbc", "builtIn"))
    : Boolean(item.flags?.["warhammer-dbc"]?.builtIn);
  if (builtIn) return false;
  const nm = String(item.name || "");
  if (/skitarii\s+war\s+plate|боевые\s+латы\s+скитария|нельзя\s+(?:по|об)?менять|mechanicum\s+implants|импланты\s+механикум/i.test(nm)) {
    return false;
  }
  if (["gear", "tool", "drug"].includes(item.type)) {
    const qty = Number(item.system?.quantity);
    if (Number.isFinite(qty) && qty <= 0) return false;
  }
  return true;
}

/** Верхнеуровневые папки книг (organize.mjs), не влияющие на фракционные/книжные замки. */
const BOOK_FOLDER_PREFIXES = new Set([
  "корбук doombc",
  "книга трона",
  "liber noctis",
  "книга пустоты",
  "книга аэльдари",
  "книга аэльдари: ответвления",
  "книга аэльдари: техника",
  "жабья книга псайкеров",
  "doombc machines",
  "механикум и сервиторы",
  "ассасин и культ смерти",
  "liber aeternum",
  "книга некронтир",
  "хоумрулы"
]);

/** Снимает ведущую папку книги из пути папок компендиума перед проверкой root/подпапок. */
export function stripBookFolderPrefix(path) {
  if (!Array.isArray(path) || !path.length) return [];
  const head = String(path[0] || "").trim().toLowerCase();
  return BOOK_FOLDER_PREFIXES.has(head) ? path.slice(1) : path;
}

/** Путь папок компендиума — основа фракционных ограничений свободной выдачи. */
export function creationGearFolderPath(doc) {
  if (Array.isArray(doc?.folder)) return doc.folder.map(String);
  const path = [];
  let folder = doc?.folder;
  const seen = new Set();
  while (folder && !seen.has(folder.id || folder._id || folder.name)) {
    seen.add(folder.id || folder._id || folder.name);
    if (folder.name) path.unshift(String(folder.name));
    folder = folder.folder;
  }
  return path;
}

/**
 * Реальная редкость предмета (R): у имплантов редкость исторически записана
 * в начале description («R:2. ...» / «R 5. ...»), поэтому при отсутствии или
 * нулевом availability у импланта извлекаем её из текста.
 */
export function creationGearRarity(doc) {
  const sys = doc?.system || {};
  const rawAvail = sys.availability ?? sys.rarity;
  const hasNum = rawAvail !== undefined && rawAvail !== null && rawAvail !== "" && !Number.isNaN(Number(rawAvail));
  const num = hasNum ? Number(rawAvail) : null;
  const text = `${sys.description || ""}\n${sys.effect || ""}`;
  const m = text.match(/(?:^|\n|\s)R\s*[: ]?\s*(-?\d+)\b/i);
  const parsed = m ? Number(m[1]) : null;
  if (doc?.type === "implant" && parsed != null && (num == null || (num === 0 && parsed !== 0))) return parsed;
  if (num != null) return num;
  return parsed ?? 0;
}

/**
 * Разбирает составные условия редкости и качества вроде:
 * «Кибернетики (до R2 Good.Q или до R1 Best.Q)» или «1 Мехадендрит (R3 или R2 Good.Q)».
 */
function parseTierQualities(label) {
  const s = String(label || "");
  if (!/\s+или\s+|\//i.test(s)) return null;
  let source = "";
  for (const m of s.matchAll(/\(([^)]+)\)/g)) {
    if ((m[1].match(/R\s*-?\d+/gi) || []).length >= 2) { source = m[1]; break; }
  }
  if (!source) {
    const firstR = s.search(/R\s*-?\d+/i);
    if (firstR >= 0 && (s.slice(firstR).match(/R\s*-?\d+/gi) || []).length >= 2) {
      source = s.slice(firstR);
    } else {
      return null;
    }
  }
  const parts = source.split(/\s+или\s+|\s*\/\s*|\s*,\s*/i).map(p => p.trim()).filter(Boolean);
  if (parts.length < 2) return null;
  const tiers = [];
  for (const part of parts) {
    const rm = part.match(/R\s*(-?\d+)/i);
    if (!rm) return null;
    const maxR = Number(rm[1]);
    const quality = /best\.?q/i.test(part) ? "best" : /good\.?q/i.test(part) ? "good" : /poor\.?q/i.test(part) ? "poor" : "common";
    tiers.push({ maxR, quality });
  }
  tiers.sort((a, b) => a.maxR - b.maxR);
  return tiers;
}

/** Итоговое качество выдаваемого предмета с учётом составных ступеней (R1 Best / R2 Good). */
export function resolveRequestQuality(req, itemRarity, slotIndex = 0) {
  if (req?.tierQualities?.length) {
    for (const t of req.tierQualities) if (itemRarity <= t.maxR) return t.quality;
    return req.tierQualities.at(-1).quality;
  }
  if (req?.qualities?.length) return req.qualities[slotIndex] ?? req.quality ?? "common";
  return req?.quality || "common";
}

/**
 * Строка свободной выдачи → запрос. «5 элементов … до R1 (2 Good.Q, 1 Best.Q)» — это
 * 1 Лучший, 2 Хороших и 2 Обычных предмета (а не все пять Лучших): качество по слотам.
 * Составные условия («до R2 Good.Q или до R1 Best.Q») раскладываются в tierQualities.
 */
export function creationGearRequest(index, label, kind) {
  const r = String(label);
  const qty = Math.min(20, Number(r.match(/^\s*\+?(\d+)/)?.[1] || 1));
  const tierQualities = parseTierQualities(r);
  const goodN = Number(r.match(/(\d+)\s*Good\.?Q/i)?.[1] || 0), bestN = Number(r.match(/(\d+)\s*Best\.?Q/i)?.[1] || 0);
  const counted = !tierQualities && (goodN + bestN > 0);
  const quality = tierQualities
    ? tierQualities.at(-1).quality
    : counted ? "common" : /best\.?q/i.test(r) ? "best" : /good\.?q/i.test(r) ? "good" : "common";
  const qualities = counted ? Array.from({ length: qty }, (_, i) => i < bestN ? "best" : i < bestN + goodN ? "good" : "common") : null;
  const rarity = tierQualities
    ? Math.max(...tierQualities.map(t => t.maxR))
    : (r.match(/R\s*(-?\d+)/i) ? Number(r.match(/R\s*(-?\d+)/i)[1]) : null);
  const allowDrukhari = /друкхари|drukhari/i.test(r);
  const onlyDrukhari = /друкхарийск/i.test(r);
  const allowHarlequin = /арлекин|harlequin/i.test(r);
  const onlyHarlequin = /арлекинск/i.test(r);
  const allowHuman = /человеческ|имперск/i.test(r);
  const noLegion = /не\s+legion|не\s+легион/i.test(r);
  const aspectArmorOnly = /аспектн[а-яё]+\s+брон|aspect\s+armou?r/i.test(r);
  const noExarch = aspectArmorOnly || /кроме\s+(?:оружия\s+)?экзарх|без\s+свойства\s+aspect/i.test(r);
  const primitiveOnly = /стандартн[а-яё]*\s+примитивн[а-яё]*|примитивн[а-яё]*\s+оружи/i.test(r);
  const effectiveRarity = (rarity == null && primitiveOnly) ? 1 : rarity;
  const runeOnly = /(?:^|[^а-яё])рун[аы](?=$|[^а-яё])|runes?/i.test(r);
  const weaponFamily = /shuriken|сюрикен/i.test(r) ? "shuriken"
    : /eldar\s+las|лазерн/i.test(r) ? "las"
    : /monofilament|моносетев|мононит/i.test(r) ? "monofilament"
    : /nemesis\s+force\s+weapon|немезис/i.test(r) ? "nemesis"
    : /force\s+weapon|психосилов/i.test(r) ? "force"
    : /shock\s+weapon|шоков[а-яё]*\s+оружи/i.test(r) ? "shock"
    : /chain\s+weapon|цепн/i.test(r) ? "chain"
    : /power\s+weapon|силов/i.test(r) ? "power"
    : /wraithbone|психокост/i.test(r) ? "wraithbone"
    : /оружи[а-яё]+\s+типа\s+меч/i.test(r) ? "sword"
    : /оружи[а-яё]+\s+типа\s+копь[ёе]/i.test(r) ? "spear"
    : /(?:^|\s)(?:L\.\s+)?гранат[а-яё]*(?=$|\s|\()/i.test(r) ? "grenade"
    : /(?:^|\s)(?:L\.\s+)?бомб[а-яё]*(?=$|\s|\()/i.test(r) ? "bomb"
    : "";
  return {
    index, label: r, kind, qty, rarity: effectiveRarity, quality, qualities, tierQualities,
    ...(primitiveOnly ? { primitiveOnly: true } : {}),
    ...(allowDrukhari ? { allowDrukhari: true } : {}),
    ...(onlyDrukhari ? { onlyDrukhari: true } : {}),
    ...(allowHarlequin ? { allowHarlequin: true } : {}),
    ...(onlyHarlequin ? { onlyHarlequin: true } : {}),
    ...(allowHuman ? { allowHuman: true } : {}),
    ...(noLegion ? { noLegion: true } : {}),
    ...(noExarch ? { noExarch: true } : {}),
    ...(aspectArmorOnly ? { aspectArmorOnly: true } : {}),
    ...(runeOnly ? { runeOnly: true } : {}),
    ...(weaponFamily ? { weaponFamily } : {})
  };
}

/**
 * Модификации и оружие Аэльдари без психо-энергии/психокости/рун/аспекта,
 * доступные Друкхари (Книга Аэльдари: Ответвления, Арсенал Друкхари).
 */
export function isDrukhariAllowedEldarItem(doc, effItem = null) {
  const type = doc?.type || "";
  if (type !== "weaponMod" && type !== "armorMod" && type !== "weapon") return false;
  const hay = `${doc?.name || ""} ${effItem?.pathJoined || ""} ${doc?.system?.description || ""} ${doc?.system?.special || ""}`;
  return !/психокост|wraithbone|(?:^|[^а-яё])руна(?=$|[^а-яё])|\brunes?\b|камень\s+душ|spirit\s*stone|псих|псайк|психосил|force\b|аспект|экзарх|провидц|варлок|духовид/i.test(hay);
}

/**
 * Проверяет, имеет ли оружие свойство Legion (P) (оружие Примарис / Астартес M42).
 * В парсере aeldari-weapons.mjs строка «Legion (P)» сохраняется как { key: "legion" }
 * в weaponProps и «Legion: P» в system.special; также поддерживаем явное «Legion (P)».
 */
export function isLegionPrimarisWeapon(doc) {
  if (doc?.type && doc.type !== "weapon") return false;
  const sys = doc?.system || {};
  const props = Array.isArray(sys.weaponProps) ? sys.weaponProps : [];
  if (props.some(p => {
    const k = String(p?.key || "").toLowerCase();
    if (k === "legionp" || k === "legion_p") return true;
    if (k === "legion" && /^[pп]$/i.test(String(p?.rating ?? "").trim())) return true;
    return false;
  })) return true;
  const text = `${sys.special || ""} ${sys.props || ""}`;
  return /(?:^|[^\p{L}])(?:Legion|Легион)\s*(?:\(\s*[PП]\s*\)|:\s*[PП](?=$|[^\p{L}]))/iu.test(text);
}

/** Является ли персонаж в контексте создания Примарис. */
export function isPrimarisContext(context = {}) {
  const subKey = String(context?.subKey || context?.subraceKey || "").toLowerCase();
  if (subKey === "primaris" || context?.sub?.isPrimaris === true) return true;
  return /primaris|примарис/i.test(String(context?.sub?.label || ""));
}

/** Имеет ли персонаж талант Ancient Warrior (не складывается со стартовым −1 к редкости Legion (P) у Примарис). */
export function hasAncientWarriorTalent(context = {}) {
  if (context?.hasAncientWarrior) return true;
  const re = /ancient\s+warrior|древний\s+воин/i;
  if (Array.isArray(context?.talents) && context.talents.some(t => re.test(String(typeof t === "string" ? t : t?.name || "")))) {
    return true;
  }
  if (Array.isArray(context?.actorItems) && context.actorItems.some(i => i?.type === "talent" && re.test(String(i?.name || "")))) {
    return true;
  }
  return false;
}

/**
 * Эффективная редкость предмета и фракционная принадлежность по книгам
 * (Книга Аэльдари, стр. 133; Ответвления, стр. 110: +3 для не-эльдар на эльдарское/друкхарийское,
 * +1 для эльдар на имперскую аугметику, +2 на имперскую пси-кибернетику;
 * Примарис: −1 к редкости любого оружия со свойством Legion (P) на старте игры, не складывается с Ancient Warrior).
 */
export function effectiveGearRarity(doc, context = {}, folderPath = creationGearFolderPath(doc)) {
  const sys = doc?.system || {};
  const base = creationGearRarity(doc);
  const rawBookFolder = String(Array.isArray(folderPath) ? (folderPath[0] || "") : "").trim().toLowerCase();
  const path = stripBookFolderPrefix(folderPath).map(s => String(s).toLowerCase());
  const root = path[0] || "";
  const pathJoined = path.join(" / ");
  const itemName = String(doc?.name || "").toLowerCase();
  const cat = String(sys.category || "").toLowerCase();

  const contextText = [context.raceKey, context.ynnariPast, context.harlequinPast,
    context.arch?.race, context.arch?.name, context.arch?.group,
    context.race?.label, context.race?.name, context.past?.label, context.sub?.label,
    context.legion, context.cultLegion, context.chapter].filter(Boolean).join(" ").toLowerCase();
  const has = re => re.test(contextText);
  const raceKey = String(context.raceKey || "").toLowerCase();
  const pastKey = String(context.ynnariPast || context.harlequinPast || "").toLowerCase();
  const masqueId = String(context.harlequinMasque || context.aeldariOrigin?.harlequinMasque || context.masque || "").trim();
  const raceLabel = String(context.race?.label || context.race?.name || "").toLowerCase();
  const pastLabel = String(context.past?.label || context.past?.name || "").toLowerCase();

  const custodes = has(/custodes|кустод/);
  const primaris = isPrimarisContext(context);
  const astartes = !!context.isAstartes || primaris || has(/astartes|астартес/);
  const isHalfEldar = raceKey === "halfeldar" || /halfeldar|полуэльдар/.test(raceLabel);
  const halfEldarAeldariArch = isHalfEldar && /азуриан|azuriane|путь\s+аэльдари|аэльдари/i.test(String(context.arch?.group || ""));
  const isYnnari = raceKey === "ynnari" || /ynnari|иннари/.test(raceLabel) || (!isHalfEldar && has(/ynnari|иннари/));
  const isHarlequin = raceKey === "harlequin" || /harlequin|арлекин/.test(raceLabel) || (!isHalfEldar && !isYnnari && has(/harlequin|арлекин/));
  const isExodite = raceKey === "exodite" || /exodite|экзодит/.test(raceLabel) || (!isHalfEldar && !isYnnari && !isHarlequin && has(/exodite|экзодит/));
  const isDrukhari = raceKey === "drukhari" || /drukhari|друкхари/.test(raceLabel) || (!isHalfEldar && !isYnnari && !isHarlequin && has(/drukhari|друкхари/));
  const isAzuriane = raceKey === "azuriane" || /azuriane|азуриан/.test(raceLabel)
    || (!isHalfEldar && !isYnnari && !isHarlequin && !isExodite && !isDrukhari && has(/azuriane|азуриан|aeldari|eldar|эльдар/));
  const hqDrukhariUnlock = isHarlequin && (
    pastKey === "drukhari"
    || /drukhari|друкхари/.test(pastLabel)
    || /^(shatteredMirage|brokenMirage)$/i.test(masqueId)
    || /разбитого миража|shattered\s*mirage|broken\s*mirage/i.test(masqueId)
  );
  const drukhari = isDrukhari || isYnnari || hqDrukhariUnlock || (!isHalfEldar && has(/drukhari|друкхари/));
  const harlequin = isHarlequin || isYnnari || (!isHalfEldar && has(/harlequin|арлекин/));
  const aeldari = isAzuriane || isExodite || isHarlequin || isYnnari || halfEldarAeldariArch
    || (!isHalfEldar && !isDrukhari && has(/aeldari|eldar|эльдар|азуриан|ynnari|иннари|exodite|экзодит/));
  const isNecron = raceKey === "necron" || /necron|некрон/.test(raceLabel);
  const anyEldar = drukhari || harlequin || aeldari;
  const align = String(context.align || "").toLowerCase();
  const heretic = align === "heretic" || has(/хаос|еретик|варп-кузнец|темн[а-я]*\s+механик/);
  const renegade = align === "renegade" || has(/ренегат|еретех/);
  const chaos = heretic || renegade || has(/chaos/);
  // Общечеловеческий базовый арсенал корбука (root === "имперское") доступен всем не-Аэльдари и не-Некронам (вкл. Еретиков),
  // а чисто лоялистские ордены (Сороритас, Кустодес, Сёстры Безмолвия, Серые Рыцари) отсекаются отдельными замками ниже.
  const humanCore = (!anyEldar && !isNecron) || isHalfEldar || String(context.archKey || "") === "necExile";
  const imperial = humanCore && !heretic;
  const nightLords = context.legion === "VIII" || context.cultLegion === "VIII"
    || /^nl\d+/i.test(String(context.archKey || ""))
    || has(/повелител[а-яё]*\s+ночи|нострам|night\s*lord|ночной\s+охотник|свежевател|некрокузнец|пророк\s+ужас/);
  const greyKnight = !heretic && (context.legion === "GK" || context.cultLegion === "GK"
    || String(context.archKey || "") === "loyal24"
    || has(/серые рыцари|серый рыцарь|брат-рыцарь|grey knight/));
  const mechanicus = !!context.arch?.isTechpriest || !!context.arch?.grantsImplants
    || has(/механик|mechanic|техножрец|еретех|технодесант|варп-кузнец|магос/);
  const skitarii = !!context.arch?.grantsWarPlate || has(/скитар|skitarii/);
  const necrosmith = has(/некрокузнец|necrosmith/);
  const psyker = !!context.arch?.isPsyker
    || has(/псайкер|колдун|чародей|библиар|провид|астропат|варлок|warlock|пустотн[а-я]*\s+мечтател|void\s*dreamer|духовид|spiritseer|певец\s+кост|певец\s+камн|bonesinger|worldsinger|риоссаибх|эсдаинн|идаинн|таинн|веаваратх|теневид|shadowseer/);

  const isAmmo = doc?.type === "ammo";
  const ammoHay = isAmmo ? `${pathJoined} ${itemName} ${sys.weaponType || ""} ${sys.description || ""}` : "";
  const itemDrukhari = Boolean(sys.drukhari)
    || (doc?.type === "drug" && sys.book === "aeldari-branches")
    || (isAmmo && (sys.book === "aeldari-branches" || /осколочн|splinter|друкхар|коммор/i.test(ammoHay)))
    || root === "друкхари" || /друкхари/.test(pathJoined) || cat === "bioimplant";
  const itemHarlequin = root === "арлекины" || /арлекин/.test(pathJoined);
  const itemExodite = root === "экзодиты" || /экзодит/.test(pathJoined);
  const itemAeldari = !itemDrukhari && !itemHarlequin && (
    root === "азуриане" || itemExodite || /азуриан|экзодит|эльдар/.test(pathJoined)
    || (isAmmo && (sys.book === "aeldari" || sys.book === "aeldari-tech" || /сюрикен|shuriken|мононит|призм|психокост|эльдар/i.test(ammoHay)))
    || (doc?.type === "forcefield" && (sys.book === "aeldari" || /эльдар|азуриан|экзодит|экзарх|варлок|певц[а-яё]*\s+кост/i.test(String(sys.description || ""))))
  );
  const itemAnyEldar = itemDrukhari || itemHarlequin || itemAeldari;
  const itemNightLords = rawBookFolder === "liber noctis" || sys.book === "noctis"
    || /повелител[а-яё]*\s+ночи|нострам/i.test(pathJoined);
  const itemGreyKnights = path.includes("арсенал серых рыцарей") || /эгида|немезис/.test(itemName);
  const itemNecron = sys.book === "necrons" || rawBookFolder === "liber aeternum" || rawBookFolder === "книга некронтир"
    || /liber\s+aeternum/i.test(String(sys.source || ""))
    || /гробнич|некрокузнец|некрон|криптек|каноптек/.test(pathJoined)
    || cat === "necrodermal";
  const itemDeathCult = rawBookFolder === "ассасин и культ смерти" || sys.book === "death-cult"
    || /культ\s+смерти|death\s+cult/i.test(pathJoined);
  const itemMechanicumBook = rawBookFolder === "механикум и сервиторы" || sys.book === "mechanicum";
  const itemThroneBook = rawBookFolder === "книга трона" || sys.book === "throne";
  const itemArmourSystem = doc?.type === "armorMod"
    && (cat === "armourSystem" || cat === "system" || /систем[а-яё]*\s+брони/i.test(pathJoined));
  const itemCustodes = !!sys.auramite || /адептус кустодес|кустодес|аурамит/.test(`${pathJoined} ${itemName}`);
  const itemLegionP = isLegionPrimarisWeapon(doc);
  const itemAstartes = itemLegionP || root === "астартес" || /астартес|\(легион\)|\bl\.\s|легиона(?![а-яё])/.test(`${pathJoined} ${itemName}`);
  const itemSkitarii = cat === "skitarii" || /скитари/.test(`${pathJoined} ${itemName}`);
  const itemMechanicus = ["mechanicus", "mechenergy", "mechfocus", "mechother", "mechadendrite"].includes(cat)
    || /адептус механикус|кибернетика механикум|мехадендрит|(?:^|[^а-яё])механикум(?=$|[^а-яё])/.test(pathJoined);
  const itemPsybernetic = cat === "psybernetic" || /псибернетик/.test(pathJoined);
  const itemChaos = root === "хаос" || root === "чародейский" || path.includes("чародейский") || /демоническ/.test(pathJoined)
    || (doc?.type === "forcefield" && /книга\s+хаос|демон[а-яё]*\s+тзинч|кхорн|нургл|слаанеш/i.test(String(sys.description || "")));

  const origin = context.aeldariOrigin || {};
  const factionId = String(origin.factionId || origin.drukhariFaction || context.drukhariFaction || "");
  const archKey = String(context.archKey || "");
  let shift = 0;
  let reason = "";
  const addReason = msg => { reason = reason ? `${reason}; ${msg}` : msg; };

  if (!anyEldar && itemAnyEldar) {
    shift = 3;
    reason = "ксеноснаряжение +3";
  } else {
    if (anyEldar && !isHalfEldar && !itemAnyEldar && doc?.type === "implant") {
      shift += itemPsybernetic ? 2 : 1;
      addReason(itemPsybernetic ? "подгонка пси-кибернетики +2" : "подгонка аугметики +1");
    }
    if (harlequin && itemHarlequin) {
      shift -= 2;
      addReason("Арлекины −2");
    } else if (isAzuriane) {
      if (itemDrukhari && archKey !== "aelAnherit" && archKey !== "aelAnrathe") {
        shift += 1;
        addReason("друкхари для Азуриан +1");
      }
      if (itemExodite && !isExodite) {
        shift += 2;
        addReason("экзодитское для Азуриан +2");
      }
    }
    if (anyEldar && /нейро[-–]?срывател|neuro[-–]?disruptor|пояс\s+кувырк|flip\s*belt/i.test(itemName)) {
      shift -= 1;
      addReason("−1 (Нейро-Срыватель/Пояс Кувырков)");
    }
    if (factionId === "cov_sglaz" && itemDrukhari && (doc?.type === "gear" || /экзотич|exotic/i.test(`${pathJoined} ${sys.weaponType || ""}`))) {
      shift -= 1;
      addReason("Ковен Сглаза −1");
    }
    if (factionId === "kab_bagryanogo_cveteniya" && doc?.type === "weapon" && /лазер|laser|lasgun|lasblaster/i.test(`${pathJoined} ${itemName}`)) {
      shift -= 1;
      addReason("Багряное Цветение −1");
    }
    if (factionId === "cov_shkola_abstrucika" && /мандрагор|элиндрах|mandrake|aelindrach|блестящ|glimmersteel|ксеношкур/i.test(`${pathJoined} ${itemName}`)) {
      shift -= 1;
      addReason("Школа Абструцика −1");
    }
  }
  if (primaris && itemLegionP && !hasAncientWarriorTalent(context)) {
    shift -= 1;
    addReason("Примарис: Legion (P) −1");
  }

  if (isNecron && itemNecron && base >= 4) {
    shift -= 3;
    addReason("Арсенал Гробницы −3");
  }

  return {
    base, rarity: Math.max(-2, base + shift), shift, foreign: shift > 0, reason,
    actor: { custodes, astartes, primaris, drukhari, harlequin, aeldari, anyEldar, necron: isNecron, chaos, heretic, renegade, humanCore, imperial, nightLords, greyKnight, mechanicus, skitarii, necrosmith, psyker, has },
    item: { path, root, pathJoined, itemName, cat, itemDrukhari, itemHarlequin, itemExodite, itemAeldari, itemAnyEldar, itemNightLords, itemGreyKnights, itemNecron, itemDeathCult, itemMechanicumBook, itemThroneBook, itemArmourSystem, itemCustodes, itemAstartes, itemLegionP, itemSkitarii, itemMechanicus, itemPsybernetic, itemChaos }
  };
}

/**
 * Допустим ли предмет для конкретного свободного выбора архетипа или Очков Снаряжения.
 * Учитывает реальную редкость R (вкл. импланты), фракцию, подкатегорию имплантов и ограничения комплектов.
 */
export function creationGearDocAllowed(doc, req, context = {}, folderPath = creationGearFolderPath(doc)) {
  const sys = doc?.system || {};
  const eff = effectiveGearRarity(doc, context, folderPath);
  if (req.rarity != null && eff.rarity > req.rarity) return false;
  if (req.kind === "melee" && sys.weaponClass !== "melee") return false;
  if (req.kind === "ranged" && sys.weaponClass === "melee") return false;
  const { custodes, astartes, drukhari, harlequin, aeldari, anyEldar, necron, chaos, heretic, humanCore, nightLords, greyKnight, mechanicus, skitarii, necrosmith, psyker, has } = eff.actor;
  const { path, root, pathJoined, itemName, cat, itemDrukhari, itemHarlequin, itemAeldari, itemAnyEldar, itemNightLords, itemGreyKnights, itemNecron, itemDeathCult, itemMechanicumBook, itemThroneBook, itemArmourSystem, itemCustodes, itemAstartes, itemLegionP, itemSkitarii, itemMechanicus, itemPsybernetic, itemChaos } = eff.item;

  if (req.primitiveOnly) {
    const isPrim = sys.weaponType === "primitive" || sys.weaponType === "lowtech"
      || path.some(p => /примитивн/i.test(p))
      || (Array.isArray(sys.weaponProps) && sys.weaponProps.some(p => /primitive/i.test(String(p?.key || p || ""))));
    if (!isPrim) return false;
  }

  // Спецфильтры целевых пулов и конкретных запросов
  if (req?.scopedFilter === "drukhariStims") {
    return itemDrukhari && doc?.type === "drug"
      && /комморит|друкхар|стим|combat\s*drug|наркотик|detox|детокс|алхими/i.test(`${pathJoined} ${itemName} ${sys.description || ""}`);
  }
  if (req?.scopedFilter === "drukhariCombat") {
    const okCombat = itemDrukhari || (drukhari && isDrukhariAllowedEldarItem(doc, eff.item));
    if (!okCombat) return false;
  }
  const isImperialScoped = req?.scopedFilter === "imperial";
  if (isImperialScoped) {
    if (itemCustodes || itemAstartes || itemNecron || itemChaos || itemNightLords || itemGreyKnights || itemMechanicus || itemSkitarii || itemAnyEldar) return false;
    if (root === "адептус механикус" || path.includes("адептус механикус") || path.includes("официо ассасинорум") || path.includes("адепта сороритас") || path.includes("сёстры безмолвия")) return false;
  }
  if (req?.noExarch && /экзарх|exarch/i.test(itemName)) return false;
  if (req?.noLegion && (itemAstartes || itemLegionP || itemCustodes)) return false;
  if (req?.onlyHarlequin && !itemHarlequin) return false;
  if (req?.onlyDrukhari && !itemDrukhari) return false;
  if (req?.runeOnly && !path.includes("руны эльдар") && !/(?:^|[^а-яё])руна(?=$|[^а-яё])|\brunes?\b/i.test(itemName)) return false;
  if (req?.aspectArmorOnly && !path.includes("аспектная")) return false;
  if (req?.weaponFamily) {
    const fam = `${pathJoined} ${itemName}`;
    if (req.weaponFamily === "shuriken" && !/сюрикен|shuriken/i.test(fam)) return false;
    if (req.weaponFamily === "las" && !/лазер|las|лазган|лазбластер/i.test(fam)) return false;
    if (req.weaponFamily === "monofilament" && !/мононит|моносетев|monofilament/i.test(fam)) return false;
    if (req.weaponFamily === "chain" && !/цепн|chain|пиломеч|пилотопор|пилоглеф|эвисцератор/i.test(fam)) return false;
    if (req.weaponFamily === "power" && !/силов|power/i.test(fam)) return false;
    if (req.weaponFamily === "wraithbone" && !/психокост|wraithbone/i.test(fam)) return false;
    if (req.weaponFamily === "force" && !/психосилов|force\b/i.test(fam)) return false;
    if (req.weaponFamily === "nemesis" && !/немезис|nemesis/i.test(fam)) return false;
    if (req.weaponFamily === "shock" && !/шоков|shock\b|тазер|электро/i.test(fam)) return false;
    if (req.weaponFamily === "sword" && !/меч|sword|клинок|сабл|рапир|катана|фальчион/i.test(fam)) return false;
    if (req.weaponFamily === "spear" && !/копь[ёе]|spear|алебард|глеф|пик[аи]|нагинат|трезуб/i.test(fam)) return false;
    if (req.weaponFamily === "grenade" && sys.weaponClass !== "thrown" && !/гранат|grenade|фраг|крак|дымов|оглуш/i.test(fam)) return false;
    if (req.weaponFamily === "bomb" && sys.weaponClass !== "thrown" && !/бомб|bomb|мин[аы]|заряд|подрыв/i.test(fam)) return false;
  }

  // Строгие фракционные и орденские замки — чужие арсеналы не попадают в общий магазин.
  const reqAllowDrukhari = Boolean(req?.allowDrukhari) || (anyEldar && /друкхари|drukhari/i.test(String(req?.label || "")));
  const reqAllowHarlequin = Boolean(req?.allowHarlequin) || (anyEldar && /арлекин|harlequin/i.test(String(req?.label || "")));
  const allowDrukhariEldar = drukhari && isDrukhariAllowedEldarItem(doc, eff.item)
    && (doc?.type === "weaponMod" || doc?.type === "armorMod" || Boolean(req?.allowEldarModsForDrukhari) || req?.scopedFilter === "drukhariCombat");
  if (itemCustodes && !custodes) return false;
  if (itemGreyKnights && !greyKnight) return false;
  if (itemNightLords && !nightLords) return false;
  if (itemAstartes && !astartes) return false;
  if (itemNecron && !necrosmith && !necron) return false;
  if (itemSkitarii && !skitarii) return false;
  if (itemMechanicus && !mechanicus && !skitarii) return false;
  if (itemDrukhari && !drukhari && !reqAllowDrukhari) return false;
  if (itemHarlequin && !harlequin && !reqAllowHarlequin) return false;
  if (itemAeldari && !aeldari && !allowDrukhariEldar) return false;
  if (itemChaos && !chaos) return false;

  // Логические расовые ограничения:
  // 1) Некроны — тела из Живого Металла (Оболочки Machine), им недоступны обычные доспехи, моды/системы брони и смертная химия;
  //    обычным Некронам (кроме Изгнанника Гробницы) доступен строго некронский арсенал Liber Aeternum.
  if (necron && !isImperialScoped && !req?.allowHuman) {
    if (doc?.type === "armor" || doc?.type === "armorMod" || doc?.type === "drug" || req?.kind === "armor" || req?.kind === "armorMod" || req?.kind === "system" || itemArmourSystem) {
      return false;
    }
    if (!humanCore && !itemNecron) return false;
  }

  // 2) Чистые Аэльдари / Друкхари / Арлекины / Экзодиты / Иннари (не Полуэльдары):
  //    без имперских Систем Силовой Брони и чужих книг (Механикум, Культ Смерти, Книга Трона),
  //    а в боевых арсеналах (оружие, броня, щиты, боеприпасы, моды) — только арсенал ветвей Аэльдари (кроме primitiveOnly).
  if (anyEldar && !humanCore && !isImperialScoped && !req?.allowHuman) {
    if (itemArmourSystem || req?.kind === "system" || itemDeathCult || itemMechanicumBook || itemThroneBook) return false;
    if (doc?.type === "drug" && !drukhari && !reqAllowDrukhari) return false;
    const isCombatArsenal = doc?.type === "weapon" || doc?.type === "armor" || doc?.type === "forcefield"
      || doc?.type === "weaponMod" || doc?.type === "armorMod" || doc?.type === "ammo";
    if (isCombatArsenal && !itemAnyEldar && !req?.primitiveOnly) return false;
  }

  if (root === "имперское") {
    if (!humanCore && !isImperialScoped && !req?.allowHuman && !(astartes && itemLegionP)) return false;
    if (path.includes("адептус кустодес") && (!custodes || heretic)) return false;
    if (path.includes("сёстры безмолвия") && (!has(/безмолви|silent sister/) || heretic)) return false;
    if (path.includes("официо ассасинорум") && !has(/ассасин|assassin|callidus|eversor|vindicare|culexus/)) return false;
    if (path.includes("адепта сороритас") && (!has(/сороритас|сестр|sororitas/) || heretic)) return false;
    if (path.includes("адептус механикус") && !mechanicus && !skitarii) return false;
  }
  // Особые комплекты иногда лежат в общих папках брони/оружия — проверяем и имя.
  if (/врантин/.test(itemName) && (!has(/безмолви|silent sister/) || heretic)) return false;
  if (/саббат/.test(itemName) && (!has(/сороритас|сестр|sororitas/) || heretic)) return false;
  if (/драконья чешуя/.test(itemName) && !mechanicus && !skitarii) return false;
  if (/icon\s+of\s+the\s+just|икона\s+правосуди/i.test(itemName)) {
    const hasFaith = Boolean(context?.hasFaith)
      || (Array.isArray(context?.talents) && context.talents.some(t => /true\s+faith|истинн[а-яё]*\s+вер/i.test(String(typeof t === "string" ? t : t?.name || ""))))
      || (Array.isArray(context?.actorItems) && context.actorItems.some(i => /true\s+faith|истинн[а-яё]*\s+вер/i.test(String(i?.name || ""))));
    if (!hasFaith && !greyKnight) return false;
  }

  // Подкатегории имплантов: базовые органы Механикум выдаются трейтом автоматически,
  // а запросы «Бионики» / «Мехадендрит» / «Кибернетики Механикум» фильтруются точно.
  if (doc?.type === "implant" || req.kind === "implant") {
    if (cat === "mechanicus") return false;
    if (itemPsybernetic && !psyker && !has(/тёмн[а-я]*\s+механик|темн[а-я]*\s+механик/)) return false;
    const lbl = String(req.label || "").toLowerCase();
    if (/мехадендрит/.test(lbl)) {
      if (cat !== "mechadendrite") return false;
    } else if (/модул[а-я]*\s+кибернетик[а-я]*\s+скитари/.test(lbl)) {
      if (cat !== "skitarii" || /war plate|боевые латы/.test(itemName)) return false;
    } else if (/биоимплант/.test(lbl)) {
      if (cat !== "bioimplant") return false;
    } else if (/бионик/.test(lbl)) {
      if (cat !== "bionic") return false;
    } else if (/кибернетик[а-я]*\s+механикум/.test(lbl)) {
      if (!["mechenergy", "mechfocus", "mechother", "mechadendrite"].includes(cat)) return false;
    } else if (/кибернетик/.test(lbl)) {
      const allowed = new Set(["bionic", "cybernetic"]);
      if (mechanicus) ["mechenergy", "mechfocus", "mechother", "mechadendrite"].forEach(k => allowed.add(k));
      if (skitarii) allowed.add("skitarii");
      if (psyker) allowed.add("psybernetic");
      if (!allowed.has(cat)) return false;
      if (cat === "skitarii" && /war plate|боевые латы/.test(itemName)) return false;
    } else if (anyEldar && !drukhari && !reqAllowDrukhari && cat === "bioimplant") {
      return false;
    }
  }

  if (req.kind === "armor" || doc?.type === "armor") {
    // Экзо-доспехи — отдельная техника/архетипная выдача, а не обычная броня.
    if (path.includes("экзо-костюм")) return false;
    if (req.kind === "armor" && /полный комплект/i.test(req.label || "")) {
      const zones = ["body", "leftArm", "rightArm", "leftLeg", "rightLeg"];
      if (!zones.every(k => Number(sys[k] || 0) > 0)) return false;
    }
  }
  return true;
}
