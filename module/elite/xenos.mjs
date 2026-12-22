import { xenoBonus, xenoFlag, xenosKey, xenosItems, hydraState, huntState, huntForms, battleCount, oathCount } from "./xenos-passives.mjs";
import { costDialog, dedicate, rollArtisan, artisanSummary } from "./xenos-artisan.mjs";
import { coldSummary, arms, hazard, hydra, shapeshift, toggleDark } from "./xenos-actions.mjs";
import { valid } from "./xenos-dialog.mjs";
import { stageTools } from "./xenos-stage.mjs";
import { poisonTools } from "./xenos-poisons.mjs";
import { powerTools } from "./xenos-powers.mjs";
import { fieldTools } from "./xenos-field.mjs";
import { commandTools } from "./xenos-command.mjs";
import { extraTools } from "./xenos-extras.mjs";
import { workshopTools } from "./xenos-workshop.mjs";
import { gapTools, absorbedEffects } from "./xenos-gaps.mjs";

export { xenosCoverage } from "./xenos-passives.mjs";

export async function endXenosBattle(combat) {
  if (!game.user?.isGM || game.users?.activeGM?.id !== game.user.id) return;
  const actors = new Set([...(game.actors || []), ...[...(combat?.combatants || [])].map(c => c.actor)]);
  const id = combat?.id;
  for (const actor of actors) {
    if (actor?.type !== "character") continue;
    const orders = xenoFlag(actor, "xenosBattle");
    if (orders && (!orders.combat || orders.combat === id)) await actor.unsetFlag("warhammer-dbc", "xenosBattle");
    const change = [];
    const borrowed = [];
    for (const item of actor.items) {
      const tactics = xenoFlag(item, "xenosTactics");
      if (item.type === "talent" && tactics?.source && (!tactics.combat || tactics.combat === id)) {
        borrowed.push(item.id);
        continue;
      }
      const data = { _id: item.id };
      for (const key of ["xenosHands", "xenosMasks", "xenosRole", "xenosBattle"]) {
        const state = xenoFlag(item, key);
        if (state && (!state.combat || state.combat === id)) {
          if (key === "xenosBattle" && xenosKey(item) === "unbroken" && state.effects?.length) await actor.update(absorbedEffects(item));
          const deletion = globalThis.foundry?.data?.operators?.ForcedDeletion;
          if (deletion) data["flags.warhammer-dbc." + key] = deletion.create();
          else data["flags.warhammer-dbc.-=" + key] = null;
        }
      }
      if (Object.keys(data).length > 1) change.push(data);
    }
    if (change.length) await actor.updateEmbeddedDocuments("Item", change);
    if (borrowed.length) await actor.deleteEmbeddedDocuments("Item", borrowed);
  }
}

export async function expireXenosForms(now = globalThis.game?.time?.worldTime) {
  if (!game.user?.isGM || game.users?.activeGM?.id !== game.user.id) return;
  const actors = new Set([...(game.actors || []), ...(globalThis.canvas?.tokens?.placeables || []).map(t => t.actor)]);
  for (const actor of actors) {
    if (actor?.type !== "character") continue;
    for (const item of actor.items) {
      const state = xenoFlag(item, "xenosForm");
      if (state && state.until <= now && xenosKey(item) === "beast") await item.unsetFlag("warhammer-dbc", "xenosForm");
    }
  }
}

const pending = new WeakSet();
function rule(actor, item, key, button) {
  switch (key) {
    case "hydra": {
      const current = hydraState(actor);
      button("hydra", current ? "Изменить шипы" : "Врастить шипы", hydra);
      return current ? current.glove.name + " · +" + current.count + " к урону и пробитию при экипировке · максимум Ран −" + current.count
        : "Врастание привязано к одной Перчатке Гидры. Каждые три шипа дают ещё одно парирование.";
    }
    case "bride": return "Успешная Быстрая или Молниеносная атака · минимум попаданий " + Math.ceil(xenoBonus(actor, "ag") / 3) + ".";
    case "last": return "База Реакций по A.b · " + xenoBonus(actor, "ag") + ".";
    case "cold": button("cold", "Проверить цели", hazard); return coldSummary(actor);
    case "dark": {
      const on = xenoFlag(item, "xenosDark");
      button("dark", on ? "Выйти из тьмы" : "Войти во тьму", toggleDark);
      return on ? "Тьма · Unnatural S и T +4." : "При активации Unnatural S и T +4 владельцу.";
    }
    case "hands": {
      const count = battleCount(item);
      if (count < 4) button("arm", "Отсечена рука", ctx => arms(ctx, false));
      if (count) button("clear", "Сбросить", ctx => arms(ctx, true));
      return "До конца боя · Daemonic и Unnatural S +" + count + " из 4.";
    }
    case "fire": button("fire", "После урона огнём", hazard); return "Ближний бой · добавляет отсутствующее Flame (1d10+" + xenoBonus(actor, "int") + ").";
    case "kurnathi": return "Талантов Присягнувших Клинков " + oathCount(xenosItems(actor)) + ". От пяти · Unnatural WS и BS +2.";
    case "star": return "Unnatural P +2.";
    case "mind": return "Сравниваются Unnatural I и W по высшему из двух значений.";
    case "prince": return "Вклад архетипа в Unnatural WS, BS и S до 4. Максимум Ран +" + (xenoBonus(actor, "s") + xenoBonus(actor, "t")) + ".";
    case "hammer": return "Вклад архетипа в Unnatural I до 10.";
    case "hunt": return "Убирает Primitive у рукопашного оружия, луков и дротиков. Добавляет боевые свойства по типу оружия.";
    case "beast": {
      const state = huntState(item);
      if (state) {
        button("release", "Завершить облик", ctx => shapeshift(ctx, true));
        return huntForms[state.form] + " · осталось " + Math.ceil((state.until - game.time.worldTime) / 60) + " мин.";
      }
      button("hunt", "Принять облик", ctx => shapeshift(ctx, false));
      return "Выживание (P) −30. На P.b часов меняются сверхъестественные характеристики и природная броня.";
    }
    case "great": return "Unnatural T +4. Усиленные характеристики и броня в обликах Курноуса.";
    case "horn": return "Вклад архетипа в Unnatural WS и BS до 4.";
    case "optimization": case "master": case "artisan": button("craft", "Банк крафта", costDialog); break;
    case "dedication": button("dedicate", "Выбрать богов", dedicate); break;
    case "blade": case "catapult": case "armour": button("table", "Свойства изделия", rollArtisan); break;
  }
  return stageTools(actor, item, key, button) || poisonTools(actor, item, key, button)
    || powerTools(actor, item, key, button) || fieldTools(actor, item, key, button)
    || commandTools(actor, item, key, button) || extraTools(actor, item, key, button)
    || workshopTools(actor, item, key, button) || gapTools(actor, item, key, button) || artisanSummary(actor, item, key);
}

export function xenosTools(actor, item, { edit } = {}) {
  const key = xenosKey(item);
  const actions = [];
  if (!actor || !key) return { actions, summary: [] };
  const text = rule(actor, item, key, (action, label) => {
    if (edit && item.id) actions.push({ key: "xenos:" + action, label, hint: item.name + " · " + label });
  });
  return { actions, summary: text ? [{ tag: actions.length ? "Действие" : "Авто", text }] : [] };
}

export async function runXenosAction(sheet, item, actionKey) {
  const actor = sheet.actor;
  const key = xenosKey(item);
  const ctx = { actor, item, key, sheet };
  if (!key || !valid(ctx) || pending.has(actor)) return;
  let run;
  rule(actor, item, key, (action, label, handler) => {
    if ("xenos:" + action === actionKey) run = handler;
  });
  if (!run) return;
  pending.add(actor);
  try { return await run(ctx); }
  finally { pending.delete(actor); }
}
