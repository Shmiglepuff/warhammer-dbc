import { NS } from "../helpers/html.mjs";
import { xenoFlag, xenoOwned, xenosItems, battleCount } from "./xenos-passives.mjs";
import { arms } from "./xenos-actions.mjs";
import { choose, check, valid, select, option, number, whole, post, warn } from "./xenos-dialog.mjs";

const has = (actor, key) => xenoOwned(actor, key).length > 0;
const rating = actor => Math.max(0, Number(actor.system?.daemonicTb || 0));

export async function powerWeapons(actor, family) {
  if (family === "fangs") {
    // DoomBC, стр. 108. Оба профиля получают S.b обычным расчётом рукопашной атаки.
    if (!has(actor, family)) return [];
    return [2, 7].map(x => ({
      type: "weapon", name: x === 2 ? "Щупальца" : "Укус", flags: { [NS]: { xenosPower: family + "/" + x } },
      system: {
        weaponClass: "melee", weaponType: "primitive", damage: "1d10+" + x, damageType: "rending",
        penetration: x, range: x === 2 ? 5 : 0, balance: -2, weight: 0,
        special: x === 2 ? "Кнут; Досягаемость 2–5" : "Досягаемость 0",
        weaponProps: [{ key: "reinforced" }, { key: x === 2 ? "flexible" : "tearing" }]
      }
    }));
  }
  const { AELDARI_WEAPONS } = await import("../constants/aeldari-weapons.mjs");
  const list = [];
  if (family === "medusa" && has(actor, "empath")) {
    list.push(["eye", "Eyeburst"], ["empathy", "Empathy"], ["coma", "Coma"], ["flash", "Flash"], ["wave", "Wave of Empathy"]);
    if (has(actor, "material")) list.push(["material", "Wave of Empathy"]);
    if (has(actor, "emotional")) list.push(["emotional", "Emotional Explosion"]);
  }
  if (family === "doom" && has(actor, "conductor")) {
    const herald = has(actor, "herald");
    if (herald) list.push(["fire", "Doomfire"]);
    list.push(["shock", herald ? "Doomshock" : "Doomshock (Base)"],
      ["storm", herald ? "Doomstorm" : "Doomstorm (Base)"], ["doomwave", "Doomwave"]);
  }
  return list.map(([key, name]) => {
    const source = AELDARI_WEAPONS.find(i => i.name.endsWith(" / " + name));
    if (!source) return null;
    const { system } = structuredClone(source);
    let label = source.name;
    if (key === "material") {
      label = "Материальное Крушение / Material Wreck";
      system.damage = "2d10";
      system.weaponProps = system.weaponProps.filter(p => p.key !== "warpWeapon");
      system.description = system.notes = "Вариант Волны Эмпатии против техники. Тест W, 2d10 + бPR + Боль, Pen ×3 от Боли. Полное действие, 1 Усталость.";
    }
    return { type: "weapon", name: label, system, flags: { [NS]: { xenosPower: family + "/" + key } } };
  }).filter(Boolean);
}
async function prepareWeapons(ctx, family) {
  const { actor } = ctx;
  const list = await powerWeapons(actor, family);
  if (!list.length) return warn("Сначала получите основную черту профиля.");
  const managed = doc => xenosItems(actor).find(i => i.type === "weapon" && xenoFlag(i, "xenosPower") === xenoFlag(doc, "xenosPower"));
  const duplicate = doc => xenosItems(actor).some(i => i.type === "weapon" && i.name === doc.name);
  const todo = list.filter(doc => {
    const current = managed(doc);
    return current ? current.name !== doc.name : !duplicate(doc);
  });
  if (!todo.length) return warn("Все доступные профили уже есть на листе.");
  const html = "<p>Атаки появятся в инвентаре как отдельные профили оружия. Для усиления обновляются только ранее созданные этой кнопкой профили.</p>"
    + todo.map((doc, i) => "<p>" + check("power" + i, (managed(doc) ? "Обновить · " : "") + doc.name, true) + "</p>").join("")
    + (family === "fangs" ? "" : family === "doom" ? "<p>Расход заряда Губительного Пламени учитывает игрок.</p>"
      : "<p>Профили используют W. Базовый PR и Очки Боли учитываются при каждой атаке.</p>");
  const pick = await choose("Профили атак", "Добавить", html);
  if (!pick || !valid(ctx)) return;
  const create = [];
  const update = [];
  const allowed = await powerWeapons(actor, family);
  for (const [i, doc] of todo.entries()) {
    if (!pick["power" + i] || !allowed.some(d => d.name === doc.name)) continue;
    const current = managed(doc);
    if (!current) {
      if (!duplicate(doc)) create.push(doc);
      continue;
    }
    const patch = { _id: current.id, name: doc.name };
    for (const key of ["damage", "penetration", "rof_single", "rof_semi", "rof_full", "range", "weaponProps", "description"]) {
      patch["system." + key] = doc.system[key];
    }
    update.push(patch);
  }
  if (update.length) await actor.updateEmbeddedDocuments("Item", update);
  if (create.length) await actor.createEmbeddedDocuments("Item", create);
}

const lights = ["Тьма", "Слабый свет", "Яркий свет", "Ослепительный свет"];
export function doomShield(light, herald) {
  if (!whole(light, 0, 3)) return null;
  const x = Number(light) + (herald ? 0 : 1);
  const y = 5 - x;
  return { chance: 10 * y, overload: 5 * x };
}
async function shield(ctx) {
  const herald = has(ctx.actor, "herald");
  const line = light => {
    const { chance, overload } = doomShield(light, herald);
    return lights[light] + " · щит-купол 1–" + chance + "/" + overload + " · Полудействие, один заряд.";
  };
  const pick = await choose("Губительный Щит", "В чат", select("light", "Освещение",
    lights.map((label, i) => option(i, label)).join("")) + "<p data-shield></p>",
    (root, data) => { root.querySelector("[data-shield]").textContent = line(data.light); });
  if (pick && valid(ctx) && whole(pick.light, 0, 3)) await post(ctx, [line(pick.light)]);
}

export function remainingRecharge(item, combat) {
  const last = xenoFlag(item, "xenosHeal");
  return combat?.started && last?.id === combat.id ? Math.max(0, 3 - (combat.round - last.round)) : 0;
}
async function healing(ctx) {
  const { actor, item, key } = ctx;
  const regen = key === "darkFlesh";
  const cd = remainingRecharge(item, game.combat);
  const targets = regen ? [] : [...game.user.targets].map(t => t.actor).filter(a => a?.isOwner && a.type === "character");
  const list = [...new Set([actor, ...targets])].filter(a => a.system?.wounds && (a !== actor || !cd || regen));
  if (!list.length) return warn("Повторное исцеление себя через " + cd + " раундов. Можно выбрать союзника на сцене.");
  const html = regen ? number("minutes", "Минут во тьме или слабом свете", 1, 1, 1440)
    : "<p>Полудействие, один заряд. Лечение до " + rating(actor) + " Ран. Для союзников требуются права владельца.</p>"
      + select("target", "Союзник", list.map((a, i) => option(i, a.name + " · " + a.system.wounds.value + "/" + a.system.wounds.max)).join(""));
  const pick = await choose(regen ? "Тёмная Плоть" : "Губительное Исцеление", "Вылечить", html);
  if (!pick || !valid(ctx)) return;
  if (regen ? !whole(pick.minutes, 1, 1440) : !whole(pick.target, 0, list.length - 1)) return;
  const target = regen ? actor : list[+pick.target];
  if (!target.isOwner || (target !== actor && ![...game.user.targets].some(t => t.actor === target))) return warn("Цель больше недоступна.");
  const wounds = target.system.wounds;
  const amount = Math.min(wounds.max - wounds.value, regen ? Number(pick.minutes) : rating(actor));
  if (!(amount > 0)) return warn("Нечего восстанавливать.");
  if (!regen && target === actor && game.combat?.started) {
    if (remainingRecharge(item, game.combat)) return warn("Исцеление ещё недоступно.");
    await item.setFlag(NS, "xenosHeal", { id: game.combat.id, round: game.combat.round });
  }
  await target.update({ "system.wounds.value": wounds.value + amount });
  await post(ctx, [target.name + " · восстановлено Ран " + amount + "."]);
}

async function toggleRange(ctx) {
  if (xenoFlag(ctx.item, "xenosClose")) return ctx.item.unsetFlag(NS, "xenosClose");
  return ctx.item.setFlag(NS, "xenosClose", true);
}

export function powerTools(actor, item, key, button) {
  if (key === "fangs") {
    button("fangs", "Естественное оружие", ctx => prepareWeapons(ctx, "fangs"));
    return "Щупальца и укус · профили рукопашных атак по стр. 108.";
  }
  if (key === "alien") return "Телепатия · игнорируются входящие эффекты, встречный тест и урон.";
  if (key === "inevitable") return "Blast, Flush, Storm · избегание как от одиночного выстрела. Уклонение от психосил доступно в карточке урона.";
  if (key === "honoured") return "При победе во встречном тесте WS или S сохраняется разница успехов против Unnatural.";
  if (["empath", "material", "emotional"].includes(key)) {
    if (has(actor, "empath")) button("medusa", "Профили атак", ctx => prepareWeapons(ctx, "medusa"));
    const pr = Number(actor.system?.psyker?.rating || 0);
    const pain = Number(actor.system?.fate?.value || 0);
    if (key === "emotional") return "После попадания Страх W−" + (10 + 5 * pr) + " · иммунитет даёт +30.";
    if (key === "material") return "Против техники · 2d10+" + (pr + pain) + " E · Pen " + (3 * pain) + ".";
    return "Пять профилей через W. Базовый PR " + pr + " · Очки Боли " + pain + ".";
  }
  if (key === "conductor" || key === "herald") {
    if (has(actor, "conductor")) button("doom", "Профили атак", ctx => prepareWeapons(ctx, "doom"));
    button("shield", "Щит", shield);
    if (key === "herald") button("heal", "Исцелить", healing);
    return "Daemonic " + rating(actor) + " · " + (has(actor, "herald") ? "усиленные профили." : "три профиля атак.");
  }
  if (key === "darkHand") {
    const enabled = xenoFlag(item, "xenosClose");
    button("near", enabled ? "Снять бонус" : "До 5 м или тьма", toggleRange);
    return "Урон стрелковых атак +" + rating(actor) + (enabled ? " включён." : " в упор или при выборе условия.");
  }
  if (key === "darkFlesh") {
    button("regen", "Регенерация", healing);
    return "Рана за минуту во тьме или при слабом свете.";
  }
  if (key === "hungry") return "Corrosive и Crippling · 3/+1 для рукопашных и Губительных атак, +1 в упор.";
  if (key === "deathHands") {
    const count = battleCount(item);
    if (count < 6) button("death", "Убит уставший враг", ctx => arms(ctx, false));
    if (count) button("clear", "Сбросить", ctx => arms(ctx, true));
    return "До конца боя · Daemonic +" + count + " из 6 · дополнительных рук " + count + ".";
  }
}
