import { NS } from "../helpers/html.mjs";
import { rollTest, testOpts } from "../helpers/test.mjs";
import { choose, check, valid, select, option, number, whole, post, warn, signed } from "./xenos-dialog.mjs";
import { xenoFlag, xenoBonus, xenoOwned, xenosBattle, xenosItems, xenosTarget, hasScourgeKit } from "./xenos-passives.mjs";

const now = () => game.time.worldTime;
const combatId = () => globalThis.game?.combat?.id || "";
export const round = () => globalThis.game?.combat?.started ? combatId() + "/" + game.combat.round : "";
export async function setBattle(doc, data) {
  const live = xenosBattle(doc);
  if (!live && xenoFlag(doc, "xenosBattle")) await doc.unsetFlag(NS, "xenosBattle");
  return doc.setFlag(NS, "xenosBattle", { ...live, ...data, combat: combatId() });
}
export const reset = ctx => ctx.item.unsetFlag(NS, "xenosBattle");
const selected = () => [...new Set([...(game.user?.targets || [])].map(t => t.actor).filter(a => a?.type === "character"))];
export const targets = actor => selected().filter(a => a !== actor);

export function installationPlan(actor, catalog, choices) {
  const owned = xenosItems(actor).filter(i => i.type === "implant" && i.system?.category === "bioimplant");
  const docs = catalog.filter((i, index) => index < 3 || choices["bio" + index]);
  const duplicate = row => owned.some(i => i.name === row.name);
  const types = [...docs, ...owned.filter(i => !docs.some(d => d.name === i.name))];
  const incompatible = types.filter(i => /beak/i.test(i.name)).length > 1
    || types.filter(i => /antenna feathers|suppressor feathers/i.test(i.name)).length > 1
    || types.filter(i => /wings/i.test(i.name) && !/^Wings \//i.test(i.name)).length > 1;
  const cost = docs.reduce((sum, i) => sum + (duplicate(i) ? 0 : Number(i.system.availability)), 0);
  return { cost, incompatible, docs: docs.filter(i => !duplicate(i)) };
}
async function install(ctx) {
  const { actor, item } = ctx;
  const { DRUKHARI_BIOIMPLANTS } = await import("../constants/drukhari-bio.mjs");
  const catalog = DRUKHARI_BIOIMPLANTS.filter(i => i.folderPath?.at(-1)?.startsWith("Бичеватель"));
  const pool = xenoFlag(item, "xenosBudget") ?? Math.max(4, xenoBonus(actor, "inf") + 1);
  const html = "<p>Основные импланты входят в расчёт. Уже полученные не выдаются повторно. При первой установке определяется потеря максимума Ран, продвижение S ограничивается +10.</p>"
    + catalog.map((i, n) => n < 3 ? "" : "<p>" + check("bio" + n, i.name + " · R" + i.system.availability) + "</p>").join("")
    + "<p data-cost></p>";
  const pick = await choose("Бичеватель · импланты", "Установить", html, (root, data) => {
    const plan = installationPlan(actor, catalog, data);
    root.querySelector("[data-cost]").textContent = "Стоимость " + plan.cost + "/" + pool + (plan.incompatible ? " · несовместимые импланты" : "");
  });
  if (!pick || !valid(ctx)) return;
  const plan = installationPlan(actor, catalog, pick);
  if (plan.incompatible || plan.cost > pool) return warn("Проверьте совместимость и стоимость имплантов.");
  if (plan.docs.length) await actor.createEmbeddedDocuments("Item", plan.docs.map(({ name, type, img, system }) =>
    ({ name, type, img, system: structuredClone(system), flags: { [NS]: { installed: true } } })));
  const roll = xenoFlag(item, "xenosLoss") ? null : await new Roll("1d5").evaluate();
  const loss = roll ? Math.max(1, roll.total - 1) : xenoFlag(item, "xenosLoss");
  await item.update({ ["flags." + NS + ".xenosBudget"]: pool - plan.cost, ["flags." + NS + ".xenosLoss"]: loss });
  if (actor.system.characteristics.s.advance > 10) await actor.update({ "system.characteristics.s.advance": 10 });
  await post(ctx, ["Установлено " + plan.docs.length + " · осталось " + (pool - plan.cost) + " · максимум Ран −" + loss], roll ? [roll] : []);
}
async function uniform({ actor }) {
  const { AELDARI_ARMOR } = await import("../constants/aeldari-armor.mjs");
  const { type, name, system } = AELDARI_ARMOR.find(i => /Death Jester Uniform/i.test(i.name));
  if (actor.items.some(i => i.type === type && /Death Jester Uniform|Униформа Шута Смерти/i.test(i.name))) return warn("Униформа уже в инвентаре.");
  await actor.createEmbeddedDocuments("Item", [{ type, name, system: structuredClone(system) }]);
}
async function shuriken(ctx) {
  const list = xenosItems(ctx.actor).filter(i => i.type === "weapon" && (i.system.weaponType === "shuriken" || /сюрикен|shuriken/i.test(i.name)));
  if (!list.length) return warn("Добавьте сюрикенное оружие.");
  const data = await choose("Сюрикены · смена работы", "Подготовить",
    select("shuriken", "Оружие", list.map(i => option(i.id, i.name)).join(""))
    + select("quality", "Свойство", option("proven", "Proven (4)") + option("precise", "Eldar Precision") + option("cover", "Игнорирование укрытий и штрафов") + option("clear", "Обычные боеприпасы")));
  if (!data || !valid(ctx)) return;
  const item = ctx.actor.items.get(data.shuriken);
  if (!list.includes(item)) return;
  if (data.quality === "clear") return item.unsetFlag(NS, "xenosShuriken");
  if (["proven", "precise", "cover"].includes(data.quality)) await item.setFlag(NS, "xenosShuriken", data.quality);
}

export function copies(item, time = globalThis.game?.time?.worldTime || 0) {
  return (xenoFlag(item, "xenosCopies") || []).filter(i => i.until > time && i.hp > 0);
}
async function copy(ctx, make) {
  const { actor, item } = ctx;
  const pb = xenoBonus(actor, "per"), list = copies(item);
  if (make) {
    if (list.length >= pb) return;
    list.push({ hp: pb, soak: pb, until: now() + pb * 3600 });
  } else {
    const data = await choose("Копии · попадание или отзыв", "Применить",
      select("image", "Копия", list.map((i, n) => option(n, "№" + (n + 1) + " · " + i.hp + " Ран · поглощение " + i.soak)).join(""))
      + number("raw", "Урон до поглощения", 0, 0, 9999) + check("dismiss", "Развеять за ментальное Полудействие"));
    if (!data || !valid(ctx) || !whole(data.image, 0, list.length - 1) || !whole(data.raw, 0, 9999)) return;
    const c = list[data.image];
    list[data.image] = { ...c, hp: data.dismiss ? 0 : c.hp - Math.max(0, +data.raw - c.soak) };
  }
  await item.setFlag(NS, "xenosCopies", list.filter(i => i.hp > 0 && i.until > now()));
}
async function web(ctx) {
  const { item, actor } = ctx;
  const skill = actor.system.groupSkills?.forbiddenLore?.find(i => /sercambelach|серкам/i.test(i.name));
  const pick = await choose("Окунись В Паутину", "Испытать", number("lore", "F.L (SercamBelach) до штрафа −10", skill?.total ?? 0, 0, 300)
    + check("pull", "Проверить S отмеченных целей в радиусе 3 м"));
  if (!pick || !valid(ctx) || !whole(pick.lore, 0, 300) || xenoFlag(item, "xenosNext") > now()) return;
  const test = await rollTest(pick.lore - 10, testOpts(actor, "int"));
  await item.setFlag(NS, "xenosNext", now() + 3600);
  const lines = [test.success ? "Разлом 4×4×4 м · " + xenoBonus(actor, "per") + " раундов" : "Разлом не открылся"];
  const rolls = [...test.rolls];
  if (test.success && pick.pull) for (const a of targets(actor)) {
    const s = await rollTest(a.system.characteristics.s.total, testOpts(a, "s"));
    lines.push(a.name + (s.success ? " · удержался" : " · притяжение на " + Math.abs(s.deg) * 3 + " м"));
    rolls.push(...s.rolls);
  }
  await post(ctx, lines, rolls);
}

async function might(ctx, kind) {
  const { actor, item } = ctx;
  const wb = xenoBonus(actor, "wp");
  const pool = actor.system.deadMight;
  if (!pool || actor.system.conditions?.nullField) return warn("Мёртвое Могущество недоступно.");
  if (kind === "incarnate" && xenosBattle(item)?.used) return;
  const test = kind === "soul" ? await rollTest(actor.system.characteristics.wp.total, testOpts(actor, "wp")) : null;
  const delta = test ? test.success ? test.deg : 0 : kind === "death" ? -5 : kind === "kill" ? wb * 2 : wb;
  const value = Math.min(pool.max, pool.value + delta);
  if (value < 0) return warn("Не хватает Мёртвого Могущества.");
  if (kind === "incarnate") await setBattle(item, { used: true });
  await actor.update({ "system.deadMight.value": value });
  await post(ctx, ["Мёртвое Могущество " + value + "/" + pool.max + (kind === "death" ? " · одно попадание, Extreme (6/−1) и +" + wb + " урона" : "")], test?.rolls);
}
async function vulnerable(ctx) {
  const target = xenosTarget();
  if (round() && xenoFlag(ctx.item, "xenosUsed") === round()) return;
  const pick = await choose("Вместо непоглощённого урона", "Бросить", target?.isOwner && target.type === "character"
    ? check("apply", "Применить урон в W · " + target.name) : "<p>1d10 + W.b урона в W</p>");
  if (!pick || !valid(ctx)) return;
  const roll = await new Roll("1d10+" + xenoBonus(ctx.actor, "wp")).evaluate();
  if (round()) await ctx.item.setFlag(NS, "xenosUsed", round());
  if (pick.apply && target?.isOwner && target.type === "character" && xenosTarget() === target) {
    await target.update({ "system.charDamage.wp": (target.system.charDamage.wp || 0) + roll.total });
  }
  await post(ctx, ["Урон в W " + roll.total], [roll]);
}
async function extreme(ctx) {
  const fate = ctx.actor.system.fate;
  const n = Math.min(2, fate.value);
  if (!n) return warn("Нет очков Судьбы.");
  const pick = await choose("Экстремальный урон", "Потратить", number("points", "Судьба · +4 за очко", 1, 1, n));
  if (!pick || !valid(ctx) || !whole(pick.points, 1, Math.min(n, ctx.actor.system.fate.value))) return;
  await ctx.actor.update({ "system.fate.value": ctx.actor.system.fate.value - pick.points });
  await post(ctx, ["Экстремальный урон +" + 4 * pick.points]);
}

export function fieldTools(actor, item, key, button) {
  const pb = xenoBonus(actor, "per"), wb = xenoBonus(actor, "wp");
  const state = xenosBattle(item) || {};
  const add = (name, label, handler, text) => { button(name, label, handler); return text; };
  const images = () => copies(xenoOwned(actor, "copies")[0]).length;
  switch (key) {
    case "heights": {
      button("install", "Биоимпланты", install);
      const flying = !!xenoFlag(item, "xenosFlying");
      if (hasScourgeKit(xenosItems(actor))) button("fly", flying ? "Приземлиться" : "Взлететь", ctx => ctx.item.setFlag(NS, "xenosFlying", !flying));
      return "Очки имплантов " + (xenoFlag(item, "xenosBudget") ?? Math.max(4, xenoBonus(actor, "inf") + 1)) + (flying ? " · в воздухе Unnatural A +4, Nimble (20)" : "");
    }
    case "vultures": return "Призрачная броня и тяжёлое оружие · автоматическая стабилизация осколкового и тёмного оружия.";
    case "mantle": {
      const phase = xenoFlag(item, "xenosPhase");
      button("phase", phase ? "Выйти из фазы" : "Войти в фазу", ctx => ctx.item.setFlag(NS, "xenosPhase", !phase));
      if (!state.attacked) button("expose", "Атака совершена", ctx => setBattle(ctx.item, { attacked: true }));
      return "В фазе Flyer " + pb + (state.attacked || globalThis.game?.combat?.round >= 3 ? "" : " · по владельцу −" + xenoBonus(actor, "ag") + ", −1 попадание до 1");
    }
    case "copies": {
      const n = images();
      if (n < pb) button("copy", "Создать копию", ctx => copy(ctx, true));
      if (n) button("image", "Урон или отзыв", ctx => copy(ctx, false));
      return "Копии " + n + "/" + pb + " · " + pb + " м · по " + pb + " Ран и поглощения · срок " + pb + " ч.";
    }
    case "illusion": return "Совместная стрельба за 1 ОД · копий " + images() + " · Подавление " + signed(images() > 5 ? -10 : 10);
    case "remain": return "Обмен за Реакцию в пределах " + pb + " м · копий с Fanatic " + images();
    case "web": {
      const left = (xenoFlag(item, "xenosNext") || 0) - (globalThis.game?.time?.worldTime || 0);
      if (left > 0) return "До следующего разлома " + Math.ceil(left / 60) + " мин.";
      return add("web", "Открыть разлом", web, "F.L −10 · " + pb + " раундов.");
    }
    case "box": return "Силовой щит цели провоцируется каждой атакой.";
    case "mirage": return add("pass", "Уступить инициативу", async ctx => {
      const data = await choose("Иллюзия Существования", "Применить", number("skip", "Пропущено вперёд", 0, 0, 999));
      if (data && valid(ctx) && whole(data.skip, 0, 999)) await setBattle(ctx.item, { evade: 2 * data.skip });
    }, "Избегания +" + (state.evade || 0));
    case "incarnate": {
      if (state.used) {
        if (!combatId()) button("reset", "Закончить бой", reset);
        return "Могущество уже получено в этом бою.";
      }
      return add("start", "В начале боя", ctx => might(ctx, key), "Мёртвое Могущество +" + wb);
    }
    case "soul":
      button("gain", "Выжигание души", ctx => might(ctx, key));
      return add("kill", "Гибель цели", ctx => might(ctx, "kill"), "W+0 · за гибель +" + 2 * wb + " ММ.");
    case "death": return add("pay", "Оплатить попадание", ctx => might(ctx, key), "5 ММ · Extreme (6/−1) и +" + wb + " к урону.");
    case "vulnerable": return add("wound", "Заменить урон", vulnerable, "Раз в раунд · 1d10+" + wb + " в W.");
    case "uniform": return add("uniform", "Выдать униформу", uniform, "AP 8 · Protective (" + xenoBonus(actor, "ag") + ") · Auto-Stabilized при экипировке.");
    case "jester":
      button("fear", "Страх в конце хода", terror);
      return add("shuriken", "Подготовить сюрикены", shuriken, "Один эффект на выбранном оружии до смены боеприпасов.");
    case "despair": return add("fear", "Страх в конце хода", terror, "Цели считаются неважными против Страха Шута.");
    case "hopes": return "Повторный выстрел за Реакцию · физическое избегание −" + 2 * xenoBonus(actor, "bs");
    case "storm": return "Подавление BS+0 · цели −10.";
    case "dance": return add("extreme", "Усилить экстремальный урон", extreme, "Полудвижение ×2, движение ×3, Натиск ×6 и Бег ×12 SPD · +1 Реакция.");
    case "cognition": {
      for (const [k, label] of [["dodge", "Успешное парирование"], ["parry", "Успешное уклонение"]]) {
        if (!(state[k] >= 30)) button(k, label, ctx => setBattle(ctx.item, { [k]: Math.min(30, (state[k] || 0) + 5) }));
      }
      if (state.parry || state.dodge) button("reset", "Сбросить", reset);
      return "Уклонение +" + (state.dodge || 0) + " · Парирование +" + (state.parry || 0);
    }
    case "series":
      button("hit", "Есть попадание", ctx => {
        const target = xenosTarget();
        if (!target?.uuid) return warn("Отметьте одну цель.");
        return setBattle(ctx.item, { target: target.uuid, bonus: Math.min(30, (state.target === target.uuid ? state.bonus : 0) + 10) });
      });
      if (state.bonus) button("reset", "Смена цели", reset);
      return "За попадание по отмеченной цели бонус растёт автоматически. Серия +" + (state.bonus || 0) + ".";
    case "speed": return "К урону прибавляется положительная разница SPD при одной выбранной цели.";
    case "carnage": return "После 5 успехов · до " + (actor.system.movement?.halfMove || 0) + " м, свободная атака −30.";
    case "moment": return "Незримая первая атака при P.b противника до " + Math.floor(xenoBonus(actor, "ag") / 2) + " после избегания на 3 успеха.";
  }
}


async function terror(ctx) {
  const { actor } = ctx, list = targets(actor);
  if (!list.length) return warn("Отметьте всех, по кому стреляли.");
  const pick = await choose("Шут Смерти · конец хода", "Проверить Страх",
    number("fear", "Модификатор Страха", 0, -100, 100) + check("kill", "Убийство при стрельбе · −20")
    + list.map((a, i) => "<p>" + check("target" + i, a.name, true) + "</p>").join(""));
  if (!pick || !valid(ctx) || !whole(pick.fear, -100, 100)) return;
  const rolls = [], lines = [];
  const despair = xenoOwned(actor, "despair").length > 0;
  for (const [i, a] of list.entries()) {
    if (!pick["target" + i] || !targets(actor).includes(a)) continue;
    const threshold = a.system.characteristics.wp.total + Number(pick.fear) - (pick.kill ? 20 : 0);
    const test = await rollTest(threshold, testOpts(a, "wp"));
    rolls.push(...test.rolls);
    lines.push(a.name + (despair ? " · неважный" : "") + " · " + test.roll.total + "/" + threshold + (test.success ? " · успех" : " · провал") + " ×" + test.deg);
  }
  if (lines.length) await post(ctx, lines, rolls);
}
