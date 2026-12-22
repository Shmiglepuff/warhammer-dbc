// Список получателей задаёт игрок после проверки командного присутствия.
// На союзниках сохраняется только временный эффект. Базовые параметры не меняются.
const NS = "warhammer-dbc";
const ids = new Map([
  ["Кровавый Взор", "sight"],
  ["Стена Ночи", "wall"], ["Крылатая Стая", "pack"], ["Кровь Королей Нострамо", "kings"],
  ["Тень без Света (изъян)", "lost"], ["Палач", "kill"], ["Рогатый Силуэт", "horns"]
]);
const meta = {
  wall: ["Прикрыть", "До двух союзников за спиной в пределах 2 м. Только против стрельбы спереди."],
  pack: ["Собрать стаю", "Отметьте союзных Рапторов и Крылатых Ужасов в командном присутствии."],
  kings: ["Передать Волю · 2", "Отметьте союзников в командном присутствии. Расходуется 2 Опустошения."]
};
const keyOf = item => {
  if (!item || item.system?.disabled) return;
  const key = String(item.name).split(" / ").map(s => ids.get(s)).find(Boolean);
  return item.type === (key === "lost" ? "trait" : "talent") ? key : undefined;
};
const path = k => "flags." + NS + ".nightSupport." + k;
const flags = a => a?.flags?.[NS] || {};
const encounter = () => globalThis.game?.combat?.started ? game.combat.id : "";
const scene = () => globalThis.canvas?.scene?.id;
export function nightSupport(actor, key) {
  const x = flags(actor).nightSupport?.[key];
  if (!x || !x.combat || x.combat !== encounter()) return null;
  return x;
}

export function hasSanguineSight(actor) {
  return Array.from(actor?.items || []).some(i => keyOf(i) === "sight");
}

export function sightParryModifier(defender, message) {
  const who = message?.getFlag?.(NS, "attack")?.actorUuid;
  if (!who) return 0;
  const mark = nightSupport(defender, "gaze_" + who.replaceAll(".", "_"));
  return mark?.from === who && mark.failed && mark.round === game.combat.round ? -20 : 0;
}

async function startGaze(actor, fight) {
  const selected = targetsFor(actor);
  if (selected.length !== 1 || !selected[0].isOwner || !selected[0].sheet?._rollFear)
    return warn("Отметьте одного противника с листом персонажа и правом изменения. Ведущий может сделать это за вас.");
  const target = selected[0], k = "gaze_" + actor.uuid.replaceAll(".", "_");
  const { fearless } = await import("../nightlords/core.mjs");
  if (fearless(target)) return warn("Цель не боится Кровавого Взора.");
  if (nightSupport(target,k)) return warn("Эта цель уже встречала взгляд в текущем бою.");
  const round = game.combat.round;
  await target.sheet._rollFear({
    source: "Кровавый Взор",
    onResult: async success => {
      if (fight !== encounter() || nightSupport(target,k)) return;
      await target.update({[path(k)]: {combat:fight, from:actor.uuid, round, failed:!success}});
      if (!success && game.combat?.round === round)
        ui.notifications.info("Кровавый Взор · до конца раунда −20 к Парированию атак этого Крылатого Ужаса.");
    }
  });
}

export function nightMorale(actor, result, ctx) {
  if (ctx?.kind !== "morale") return result;
  const effect = nightSupport(actor, "kings");
  if (!effect || (result.presence?.willpower && result.presence.commanderW >= effect.value)) return result;
  return { ...result, presence: { ...result.presence, willpower: true,
    commanderName: "Кровь Королей · " + effect.name, commanderW: effect.value } };
}

export function wallArmor(actor) {
  return Math.floor((actor?.system?.absorption?.terminatorBody || 0) / 2);
}

const sourceFor = actor => {
  const tokens = actor.getActiveTokens?.() || [];
  return tokens.find(t => t.controlled) || (tokens.length === 1 ? tokens[0] : null);
};
function targetsFor(actor) {
  return [...new Set([...(game.user.targets || [])].map(t => t.actor).filter(a => a && a !== actor))];
}
const warn = s => ui.notifications.warn(s);
const locked = new WeakSet();
export function nightTools(actor, item, {edit}) {
  const key = keyOf(item);
  if (!key) return;
  const actions = [], summary = [];
  const button = (k, label, hint) => { if (edit) actions.push({ key:"night:" + k, label, hint }); };
  const stat = k => Number(actor.system.characteristics?.[k]?.total) || 0;
  if (key === "sight") {
    summary.push({tag:"Авто", text:"Без штрафа за дым и туман. При провале Страха у цели −20 к Парированию ваших атак до конца раунда."});
    button("sight","Страх (1)","Отметьте противника, который впервые за бой встретил ваш взгляд в ближнем бою.");
  }
  if (key === "wall") summary.push({tag:"Укрытие",text:wallArmor(actor) + " AP · половина AP торса терминаторского доспеха."});
  if (key === "kings") summary.push({tag:"Воля", text:(stat("wp") + (stat("inf") >= 55 ? 10 : 0)) + " против Страха и Подавления."});
  if (key === "pack") summary.push({tag:"В полёте",text:"Скорость Flyer союзников +2. Отметьте участников совместного натиска для расчёта радиуса Визга."});
  if (key === "horns") summary.push({tag:"Авто", text:"В полутьме и тьме у атакующего без тёмного зрения −10 к попаданию."});
  if (meta[key]) {
    if (key === "kings" && encounter() && flags(actor).kingsPaid === encounter())
      button("grant", "Добавить союзников", "В этом бою Опустошение уже потрачено.");
    else button("grant", ...meta[key]);
    button("remove","Снять с целей","Отметьте ранее выбранных получателей. Бонус также снимается при завершении боя.");
  }
  if (key === "lost") button("lost","Подопечный погиб","Обнулить Очки Клятвы и включить Ярость.");
  if (key === "kill") button("kill","Убийство отряда","Ведущий подтверждает убийство бойцом возглавляемого отряда. Максимум +2 Ужаса за раунд.");
  return {actions,summary};
}

export async function runNightAction({actor}, item, actionKey) {
  if (locked.has(actor) || !actor.isOwner) return;
  locked.add(actor);
  try {
    const key = keyOf(item), fight = encounter();
    const { nightOp, eliteRes, resValue } = await import("../nightlords/core.mjs");
    if (key === "lost") {
      const o = eliteRes(actor,"Атраментар");
      if (!o) return;
      return await actor.update({["flags." + NS + ".nl.res." + o.key]:0, ["flags." + NS + ".nlCon.ward"]:null, "system.conditions.frenzied":true });
    }
    if (!fight) return warn("Нужен начатый бой.");
    if (key === "sight") return await startGaze(actor, fight);
    if (key === "kill") {
      if (!game.user.isGM) return warn("Убийство отряда подтверждает ведущий.");
      const old = flags(actor).nightKills;
      const n = old?.fight === fight && old.round === game.combat.round ? old.n : 0;
      if (n >= 2) return warn("Достигнут предел Ужаса за раунд.");
      await nightOp({terror:1,reason:"Палач · убийство отряда"});
      return await actor.setFlag(NS, "nightKills", {fight,round:game.combat.round,n:n+1});
    }
    const targets = targetsFor(actor);
    if (!targets.length || targets.some(t => !t.isOwner)) return warn("Нужны отмеченные союзники с правом изменения. ГМ может применить эффект к группе.");
    if (actionKey === "night:remove") {
      for (const t of targets) if (nightSupport(t,key)?.from === actor.uuid) await t.update({[path(key)]:null});
      return;
    }
    if (!meta[key] || targets.some(t=>nightSupport(t,key))) return warn("На цели уже есть такой эффект.");
    const src = sourceFor(actor);
    const record = { combat:fight, scene:scene(), from:actor.uuid, name:actor.name, token:src?.id };
    if (key === "wall") {
      if (!src || targets.length > 2 || !wallArmor(actor)) return warn("Нужен один токен Атраментара в терминаторской броне и до двух получателей.");
      const used = canvas.tokens.placeables.filter(t=>nightSupport(t.actor,key)?.from===actor.uuid);
      if (used.length+targets.length>2) return warn("Стена Ночи прикрывает не более двух союзников.");
    }
    const payment = key === "kings" && eliteRes(actor,"Контекар");
    const balance = payment && resValue(actor,payment);
    const paid = flags(actor).kingsPaid === fight;
    if (key === "kings") {
      if (!payment || (!paid && balance<2)) return warn("Не хватает Опустошения.");
      const c=actor.system.characteristics;
      record.value=Number(c.wp.total)+(c.inf.total>=55?10:0);
    }
    const done = [];
    try {
      for (const t of targets) {
        await t.update({[path(key)]:record});
        done.push(t);
      }
      if (payment && !paid) await actor.update({["flags."+NS+".nl.res."+payment.key]:balance-2,["flags."+NS+".kingsPaid"]:fight});
    } catch (e) {
      for (const t of done) await t.update({[path(key)]:null});
      throw e;
    }
    ui.notifications.info("Эффект применён к союзникам · " + done.length);
  } finally { locked.delete(actor); }
}

export async function clearNightSupport(combat) {
  if (!game.user.isGM || game.users.activeGM?.id !== game.user.id) return;
  const actors = new Set([...game.actors, ...Array.from(combat.combatants || [], c=>c.actor)]);
  for (const actor of actors) {
    const update = {};
    for (const [k,v] of Object.entries(flags(actor).nightSupport || {})) if(v?.combat===combat.id) update[path(k)]=null;
    if (Object.keys(update).length) await actor.update(update);
  }
}
