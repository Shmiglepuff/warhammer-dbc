import { NS, esc } from "../helpers/html.mjs";
import { xenoBonus, xenoOwned, xenoFlag, xenosRank, xenosItems, xenosKey } from "./xenos-passives.mjs";
import { choose, check, valid, select, option, number, whole, post, warn, signed } from "./xenos-dialog.mjs";

const jobs = { ordinary: "Обычное изготовление", full: "Arts.Q · с нуля", found: "Arts.Q · найденная заготовка",
  gear: "Arts.Q · силовой щит или снаряжение" };
const qualities = { common: "Comm.Q", good: "Good.Q", best: "Best.Q" };
const tables = { armour: "Броня", catapult: "Катапульта", blade: "Клинок" };

export function artisanCost(actor, { job, bank, rarity, quality }) {
  if (!Object.hasOwn(jobs, job) || !whole(bank, 1, 1000000)) return null;
  if (job === "ordinary") {
    if (!xenoOwned(actor, "master").length || !Object.hasOwn(qualities, quality) || !whole(rarity, -10, 20)) return null;
    const count = +rarity >= 3 ? 1 : quality === "common" ? xenoBonus(actor, "int") : quality === "good" ? 2 : 1;
    return { count, multiplier: 1, total: +bank };
  }
  if (!xenoOwned(actor, "artisan").length) return null;
  const ranks = xenoOwned(actor, "optimization").length;
  const cost = job === "found" ? 20 : job === "gear" ? 18 : 36;
  const multiplier = Math.max(1, cost - Math.floor(ranks / 2));
  return { count: 1, multiplier, total: +bank * multiplier };
}

export async function costDialog(ctx) {
  const { actor } = ctx;
  const master = xenoOwned(actor, "master").length;
  const artisan = xenoOwned(actor, "artisan").length;
  const jobsAllowed = Object.keys(jobs).filter(key => key === "ordinary" ? master : artisan);
  const input = select("job", "Изделие", jobsAllowed.map(key => option(key, jobs[key], (ctx.key === "master") === (key === "ordinary"))).join(""))
    + number("bank", "Исходный банк", 1, 1, 1000000)
    + '<div data-common>' + select("quality", "Качество", Object.entries(qualities).map(([k, v]) => option(k, v)).join(""))
    + number("rarity", "Редкость R", 1, -10, 20) + '</div><p data-cost></p>'
    + '<p data-arts>Учитывается только Оптимизация Процессов. Помощники не дают бонусов. Улучшить Best.Q до Arts.Q нельзя.</p>';
  const render = data => {
    const result = artisanCost(actor, data);
    return !result ? "" : (data.job === "ordinary"
      ? qualities[data.quality] + " · R" + data.rarity + " · " + result.count + " шт. · Банк " + result.total
      : jobs[data.job] + " · Банк " + data.bank + " × " + result.multiplier + " = " + result.total);
  };
  const pick = await choose("Ремесленник · банк крафта", "В чат", input, (root, data) => {
    root.querySelector("[data-common]").hidden = data.job !== "ordinary";
    root.querySelector("[data-arts]").hidden = data.job === "ordinary";
    root.querySelector("[data-cost]").textContent = render(data);
  });
  if (pick && valid(ctx) && render(pick)) await post(ctx, [render(pick)]);
}

// Строки берём непосредственно из таланта. Проверяем всю последовательность
// границ и отказываемся от броска, если мир содержит урезанную таблицу.
export function artisanTable(item) {
  const kind = tables[xenosKey(item)];
  if (!kind) return [];
  const text = String(item.system?.benefit || "").replace(/\s+/g, " ");
  const starts = [...text.matchAll(/(?:^|\s)([–−-]?\d+)(?:[–−-](\d+))?\s+((?:Броня|Клинок|Катапульта)\s+\S+)/g)];
  const rows = starts.map((match, i) => ({
    from: Number(match[1].replace(/[–−]/g, "-")),
    to: Number((match[2] || match[1]).replace(/[–−]/g, "-")),
    name: match[3],
    effect: text.slice(match.index + match[0].length, starts[i + 1]?.index ?? text.length).trim()
  }));
  return rows.length === 13 && rows.at(-1).to === 110 &&
    rows.every((r, i) => r.from === (i ? rows[i - 1].to + 1 : -6) && r.from <= r.to && r.name.startsWith(kind) && r.effect)
    ? rows : [];
}

export function adjustment(actor) {
  const ib = xenoBonus(actor, "int");
  const wb = xenoOwned(actor, "faith").length ? xenoBonus(actor, "wp") : 0;
  return Math.floor((ib + wb) / 2);
}

export function rowChoices(rows, roll, shift) {
  return rows.filter(r => r.from <= roll + shift && r.to >= roll - shift)
    .map(r => ({ ...r, value: Math.max(r.from, Math.min(roll, r.to)) }));
}

const bounds = index => index >= 3 ? [-6, 109] : [11, 105];
const dedicationValue = item => xenoFlag(item, "xenosDedication");
function dedicationList(actor) {
  return xenoOwned(actor, "dedication").map((item, index) => {
    const [min, max] = bounds(index);
    const value = dedicationValue(item);
    return { item, min, max, value: whole(value, min, max) ? Number(value) : null };
  });
}
export async function dedicate(ctx) {
  const { actor } = ctx;
  const slots = dedicationList(actor);
  const table = ["armour", "catapult", "blade"].map(key => artisanTable(xenoOwned(actor, key)[0])).find(t => t.length);
  const html = '<p>По одному результату на каждого бога. Вместо 1d100 при изготовлении вы выберете одно из своих посвящений.</p>'
    + slots.map(({ min, max, value }, i) => number("god" + i, "Посвящение " + (i + 1) + " (" + min + "…" + max + ")",
      value ?? 11 + i * 10, min, max) + '<p data-god="' + i + '"></p>').join("");
  const pick = await choose("Посвящение · выбор покровителей", "Сохранить", html, (root, data) => {
    slots.forEach((s, i) => {
      const row = table?.find(r => r.from <= +data["god" + i] && r.to >= +data["god" + i]);
      root.querySelector('[data-god="' + i + '"]').textContent = row ? row.name.split(" ").slice(1).join(" ") : "";
    });
  });
  if (!pick || !valid(ctx)) return;
  const seen = new Set();
  const updates = [];
  for (let i = 0; i < slots.length; i++) {
    const { item, min, max } = slots[i];
    const value = pick["god" + i];
    const id = Math.floor((Math.min(100, Math.max(0, +value)) - 1) / 10);
    const god = +value === -6 ? -2 : +value > 105 ? 10 : +value <= 10 ? 0 : id;
    if (!whole(value, min, max) || seen.has(god)) return warn("Выберите разных богов в доступных пределах.");
    if (actor.items.get(item.id) !== item) return warn("Состав талантов изменился.");
    seen.add(god);
    updates.push({ _id: item.id, ["flags." + NS + ".xenosDedication"]: +value });
  }
  await actor.updateEmbeddedDocuments("Item", updates);
}

function accepts(key, item) {
  if (key === "armour") return item.type === "armor";
  return item.type === "weapon" && (item.system?.weaponClass === "melee") === (key === "blade");
}
export async function rollArtisan(ctx) {
  const { actor, item, key } = ctx;
  const rows = artisanTable(item);
  if (!rows.length) return warn("В таланте отсутствует полная таблица ремесленных свойств.");
  const fixed = dedicationList(actor);
  if (fixed.some(s => s.value === null)) {
    await dedicate(ctx);
    if (!valid(ctx)) return;
    if (dedicationList(actor).some(s => s.value === null)) return;
    return rollArtisan(ctx);
  }
  const master = !fixed.length && !!xenoOwned(actor, "mastery").length;
  const rolls = [];
  const shift = fixed.length ? 0 : adjustment(actor);
  if (!fixed.length) {
    for (let i = 0; i < (master ? 3 : 1); i++) rolls.push(await new Roll("1d100").evaluate());
  }
  if (!valid(ctx)) return;
  const sources = fixed.length ? fixed.map(s => s.value) : rolls.map(r => r.total);
  const choices = sources.map(value => rowChoices(rows, value, shift));
  const eligible = xenosItems(actor).filter(i => accepts(key, i) && !xenoFlag(i, "xenosWork"));
  const body = "<p>" + (fixed.length ? "Посвящение · выберите одного покровителя. Бросок не требуется."
    : (master ? "Истинное Мастерство · отметьте два из трёх бросков. " : "") + "Допустимый сдвиг ±" + shift + ". Указан ближайший результат в каждом диапазоне.")
    + "</p>" + select("equipment", "Записать в заметки", option("", "Только в чат") + eligible.map(e => option(e.id, e.name)).join(""))
    + sources.map((value, i) => '<fieldset>' + (sources.length > 1 ? check("keep" + i, "Применить", i < (master ? 2 : 1)) : "")
      + select("roll" + i, (fixed.length ? "Посвящение " : "1d100 → ") + value,
        choices[i].map(r => option(r.value, r.name + " · " + r.value + (r.value !== value ? " (" + signed(r.value - value) + ")" : ""), r.value === value)).join(""))
      + '<p style="font-size:0.93em" data-effect="' + i + '"></p></fieldset>').join("");
  const result = (p, i) => choices[i].find(r => r.value === +p["roll" + i]);
  const pick = await choose("Ремесленное изделие · " + tables[key], "Применить", body, (root, data) => {
    let count = 0;
    for (let i = 0; i < sources.length; i++) {
      if (sources.length === 1 || data["keep" + i]) count++;
      root.querySelector('[data-effect="' + i + '"]').textContent = result(data, i)?.effect || "";
    }
    const ok = root.querySelector('button[data-action="ok"]');
    if (ok) ok.disabled = count !== (master ? 2 : 1);
  });
  if (!pick || !valid(ctx)) return;
  const applied = sources.map((v, i) => sources.length === 1 || pick["keep" + i] ? result(pick, i) : null).filter(Boolean);
  if (applied.length !== (master ? 2 : 1)) return warn("Неверное количество свойств.");
  const lines = applied.map(r => r.value + " · " + r.name + ". " + r.effect);
  if (pick.equipment) {
    const equip = actor.items.get(pick.equipment);
    if (!eligible.includes(equip) || !accepts(key, equip) || xenoFlag(equip, "xenosWork")) return warn("Изделие изменилось.");
    const notes = String(equip.system?.notes || "");
    await equip.update({
      ["flags." + NS + ".xenosWork"]: { maker: actor.uuid, source: item.id, results: applied.map(r => r.value) },
      "system.notes": [notes, "Arts.Q · " + esc(actor.name), ...lines.map(esc)].filter(Boolean).join("\n\n")
    });
    lines.unshift(equip.name);
  }
  if (rolls.length) lines.unshift("1d100 → " + sources.join(", ") + " · сдвиг до ±" + shift);
  await post(ctx, lines, rolls);
}

export function artisanSummary(actor, item, key) {
  if (key === "master") return "До R3 · Comm.Q ×" + xenoBonus(actor, "int") + ", Good.Q ×2. Начиная с R3 по одному изделию.";
  if (key === "artisan") return "Банк ×36, заготовка ×20, щит и снаряжение ×18 до учёта Оптимизации.";
  if (key === "optimization" || key === "dedication") {
    const { owned, limit } = xenosRank(actor, item);
    return owned + " из " + limit + " · " + (key === "optimization" ? "снижение множителя на " + Math.floor(owned / 2)
      : "выбор без броска · " + dedicationList(actor).map(d => d.value ?? "не выбран").join(", "));
  }
  if (key === "mastery") return "В таблицах ремесленных предметов выбираются 2 из 3 бросков, если нет Посвящения.";
  if (key === "faith") return "Прибавка W.b при расчёте максимального сдвига в таблицах.";
  if (Object.hasOwn(tables, key)) return xenoOwned(actor, "dedication").length
    ? "Результат из Посвящения без 1d100." : "1d100 · сдвиг до ±" + adjustment(actor) + ".";
}
