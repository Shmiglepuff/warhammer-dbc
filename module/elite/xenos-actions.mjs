import { NS, esc } from "../helpers/html.mjs";
import { rollTest } from "../helpers/test.mjs";
import { battleCount, huntForms, huntState, huntProfile, hydraGlove, hydraState, xenoBonus, xenoFlag,
  xenoOwned, xenosItems } from "./xenos-passives.mjs";
import { choose, check, valid, select, option, number, whole, post, warn, signed } from "./xenos-dialog.mjs";

export function hydraPrice(current, count, sameGlove) {
  return Math.max(0, count - (sameGlove ? current : 0));
}

export async function hydra(ctx) {
  const { actor, item } = ctx;
  const state = hydraState(actor);
  const gloves = xenosItems(actor).filter(i => hydraGlove(i) && i.system?.equipped);
  if (!state && !gloves.length) return warn("Сначала экипируйте Перчатку Гидры.");
  const old = state?.count || 0;
  const wounds = actor.system.wounds;
  const agCap = xenoBonus(actor, "ag");
  const max = Math.min(agCap, Math.max(old, old + Math.min(wounds.max, wounds.value) - 1));
  const html = select("glove", "Перчатка", gloves.map(i => option(i.id, i.name, i === state?.glove)).join(""))
    + number("spikes", "Всего вросших шипов", gloves.length ? old : 0, 0, gloves.length ? max : 0)
    + '<p data-price></p><p>Новые шипы наносят урон сразу. При смене перчатки все шипы считаются новыми. Чтобы снять их без лечения, выберите 0.</p>';
  const price = (pick) => hydraPrice(old, Number(pick.spikes), pick.glove === state?.glove?.id);
  const pick = await choose("Гидрае · врастание шипов", "Применить", html, (root, data) => {
    root.querySelector("[data-price]").textContent = "Раны " + (wounds.value - price(data)) + "/" + (wounds.max + old - Number(data.spikes))
      + " · +" + data.spikes + " Dmg/Pen · парирование +" + Math.floor(data.spikes / 3);
  });
  if (!pick || !valid(ctx) || !whole(pick.spikes, 0, max)) return;
  const count = +pick.spikes;
  const live = hydraState(actor);
  if (state?.count !== live?.count || state?.glove !== live?.glove) return warn("Шипы уже изменились. Откройте расчёт снова.");
  if (!count) {
    if (state) await actor.unsetFlag(NS, "xenosHydra");
    return;
  }
  const glove = actor.items.get(pick.glove);
  if (!gloves.includes(glove) || !hydraGlove(glove) || !glove.system.equipped) return warn("Перчатка больше не экипирована.");
  const cost = price(pick);
  const current = actor.system.wounds;
  if (cost && (current.value <= cost || current.max + old <= count)) return warn("Недостаточно Ран. Для критического урона обратитесь к МИ.");
  await actor.update({
    ["flags." + NS + ".xenosHydra"]: { itemId: item.id, weaponId: glove.id, count },
    ...(cost ? { "system.wounds.value": current.value - cost } : {})
  });
  await post(ctx, [glove.name + " · вросло " + count + " · потеряно Ран " + cost + " · дополнительных парирований " + Math.floor(count / 3)]);
}

export async function toggleDark(ctx) {
  const { item } = ctx;
  if (xenoFlag(item, "xenosDark")) return item.unsetFlag(NS, "xenosDark");
  await item.setFlag(NS, "xenosDark", true);
}
export async function arms(ctx, clear) {
  const { item } = ctx;
  if (clear) return item.unsetFlag(NS, "xenosHands");
  const count = battleCount(item);
  if (count >= (ctx.key === "deathHands" ? 6 : 4)) return warn("Уже получен максимум за битву.");
  await item.setFlag(NS, "xenosHands", { count: count + 1, combat: globalThis.game?.combat?.id || "" });
}

export function coldProfile(count) {
  const rank = Math.min(3, Math.max(count - 1, 0));
  return { rank, radius: 6 + 3 * rank, mod: 10 - 10 * rank, fatigue: 2,
    damage: rank >= 2 ? "2d5+3" : "1d5", noLastFatigue: true };
}
export function coldSummary(actor) {
  const c = coldProfile(xenoOwned(actor, "cold").length);
  return "Ранг " + c.rank + " · " + c.radius + " м · T" + signed(c.mod) + " · Усталость +" + c.fatigue + " (не последняя) · " + c.damage + " в T";
}

function targets() {
  const seen = new Set();
  return [...(globalThis.game?.user?.targets || [])].map(t => t.actor).filter(a => {
    if (!a?.uuid || a.type !== "character" || seen.has(a.uuid)) return false;
    seen.add(a.uuid);
    return true;
  });
}

export async function hazard(ctx) {
  const { actor, key } = ctx;
  const cold = key === "cold";
  const c = coldProfile(xenoOwned(actor, "cold").length);
  const list = targets();
  const summary = cold ? coldSummary(actor) : "После урона пламенем · T−10 при наличии Усталости, иначе T+0";
  const immune = a => cold && (a.system.subrace === "mandrake" || a.system.race === "mandrake");
  const available = a => a.isOwner && !immune(a) && a.system.fatigue && Number.isFinite(a.system.characteristics?.t?.total);
  if (!list.length) return warn("Отметьте цели на сцене и повторите действие.");
  const html = "<p>" + esc(summary) + "</p><p>" + (cold ? "Выберите попавших в радиус или начинающих в нём ход." : "Отметьте получивших урон.")
    + " Изменение целей требует прав владельца.</p>" + list.map((a, i) => "<p>" + (available(a)
      ? check("target" + i, a.name, true) : esc(a.name + (immune(a) ? " · иммунитет" : " · проверка владельцем"))) + "</p>").join("")
    + number("mod", "Прочие модификаторы", 0, -100, 100)
    + check("apply", cold ? "Нанести урон в T и добавить Усталость при провале" : "Добавить Усталость при провале");
  const pick = await choose(cold ? "Холод Тьмы" : "Огненные Раны", "Проверить", html);
  if (!pick || !valid(ctx) || !whole(pick.mod, -100, 100)) return;
  const lines = [summary];
  const rolls = [];
  for (const [i, a] of list.entries()) {
    if (!pick["target" + i] || !available(a) || !valid(ctx) || !targets().includes(a)) continue;
    const mod = cold ? c.mod : a.system.fatigue.value > 0 ? -10 : 0;
    const threshold = a.system.characteristics.t.total + mod + Number(pick.mod);
    const test = await rollTest(threshold);
    rolls.push(...test.rolls);
    const name = a.name + " · T" + signed(mod + Number(pick.mod)) + " · " + test.roll.total + " / " + threshold;
    if (test.success) { lines.push(name + " · успех"); continue; }
    const fatigue = cold ? c.fatigue : xenoOwned(actor,"rotting").length ? 2 : 1;
    const damage = cold ? await new Roll(c.damage).evaluate() : null;
    if (damage) rolls.push(damage);
    let status = "без записи";
    let gainedFatigue = fatigue;
    if (pick.apply && available(a) && targets().includes(a) && valid(ctx)) {
      const curFat = Number(a.system.fatigue.value) || 0;
      const maxFat = Number(a.system.fatigue.max);
      const nextFat = (cold && Number.isFinite(maxFat) && maxFat > 0)
        ? Math.max(curFat, Math.min(maxFat - 1, curFat + fatigue))
        : curFat + fatigue;
      gainedFatigue = Math.max(0, nextFat - curFat);
      const patch = { "system.fatigue.value": nextFat };
      if (damage) patch["system.charDamage.t"] = (Number(a.system.charDamage?.t) || 0) + damage.total;
      await a.update(patch);
      status = "применено";
    }
    lines.push(name + " · провал · Усталость +" + gainedFatigue + (damage ? " · урон в T " + damage.total : "") + (cold ? " · иммунитет 1 раунд" : "") + " · " + status);
  }
  if (lines.length > 1) await post(ctx, lines, rolls);
}

function roundKey() {
  const combat = globalThis.game?.combat;
  return combat?.started ? combat.id + ":" + combat.round : "";
}
export async function shapeshift(ctx, release) {
  const { actor, item } = ctx;
  if (release) return item.unsetFlag(NS, "xenosForm");
  if (huntState(item)) return warn("Сначала завершите текущий облик.");
  const round = roundKey();
  if (round && xenoFlag(item, "xenosHuntRound") === round) return warn("В этом раунде проверка уже проводилась.");
  const labels = Object.entries(huntForms).map(([k, v]) => option(k, v)).join("");
  const threshold = actor.system.skills?.survival?.total;
  const hours = xenoBonus(actor, "per");
  if (!Number.isFinite(threshold) || !hours) return warn("Требуются Выживание и положительный P.b.");
  const great = !!xenoOwned(actor, "great").length;
  const html = select("form", "Облик Курноуса", labels)
    + "<p>Полное действие · Выживание (P) −30 · порог " + (threshold - 30) + " · длительность " + hours + " ч.</p>"
    + number("mod", "Модификатор", 0, -100, 100) + "<p>" + check("authority", "Волк · власть признана") + "</p>"
    + (great ? check("wild", "Во время Дикой Охоты") : "") + '<p data-profile></p>';
  const pick = await choose("Зверь Сотен Охот", "Проверить", html, (root, data) => {
    const p = huntProfile(data.form, great, !!data.authority);
    const keys = { s: "S", t: "T", fel: "F", per: "P", ap: "Природная броня", regen: "Регенерация" };
    root.querySelector("[data-profile]").textContent = Object.entries(p).map(([k, n]) => keys[k] + " " + (n ?? xenoBonus(actor, "t"))).join(" · ");
  });
  if (!pick || !valid(ctx) || !Object.hasOwn(huntForms, pick.form) || !whole(pick.mod, -100, 100)) return;
  if (huntState(item) || round !== roundKey() || (round && xenoFlag(item, "xenosHuntRound") === round)) return warn("Состояние охоты изменилось.");
  const test = await rollTest(threshold - 30 + Number(pick.mod));
  const lines = [huntForms[pick.form] + " · Выживание (P) · " + test.roll.total + " / " + (threshold - 30 + Number(pick.mod)) + (test.success ? " · успех" : " · провал")];
  const change = {};
  if (round) change["flags." + NS + ".xenosHuntRound"] = round;
  if (test.success) {
    const natural = xenoBonus(actor, "t");
    const until = Number(game.time.worldTime) + 3600 * hours;
    change["flags." + NS + ".xenosForm"] = { form: pick.form, authority: !!pick.authority, natural, until };
    lines.push("На " + hours + " ч. После выхода " + (great && pick.wild ? "сознание сохраняется." : "потеря сознания на " + Math.max(0, 24 - natural) + " ч."));
    if (pick.form === "dragon") lines.push(great ? "Дыхание · 40 м · 1d10+14 E · Pen 5 · Flame (2d10), Spray, Linger (2d10)"
      : "Дыхание · 10 м · 1d10+8 E · Pen 2 · Flame (2d10), Spray, Linger (1d10)");
  }
  if (Object.keys(change).length && valid(ctx)) await item.update(change);
  await post(ctx, lines, test.rolls);
}
