// На клиенте владельца. Состояние отслеживается на персонаже, поэтому
// пометить противника можно, даже когда его документ доступен только на чтение.
import { ownedLoyalRules, selectedEnemy, loyalTargetKey as targetId, verdictFor, championEngine, faithRating } from "./loyal-rules.mjs";
import { adjustReactions, isMastiff, rollCard } from "./loyal-cycle.mjs";

const ns = "warhammer-dbc";
const path = "flags." + ns + ".loyalLedger.";
const book = actor => actor.flags?.[ns]?.loyalLedger || {};
const paladin = "Паладин Серых Рыцарей";
const wp = actor => Number(actor.system.characteristics?.wp?.bonus) || 0;
const pr = actor => Number(actor.system.psyker?.rating) || 0;
const warn = msg => { globalThis.ui?.notifications?.warn(msg); return false; };
const current = (row, combat) => row?.combat && combat?.id === row.combat && row.round === combat.round;

export function specialTools(actor, def, button, summary) {
  const ledger = book(actor);
  const enemy = selectedEnemy();
  const challenge = verdictFor(actor, enemy) || {};
  const row = (tag, text) => summary.push({ tag, text });
  if (!def.summary) row("Правило", def.label);
  switch (def.id) {
    case "pendulum":
      row("Порог", Number(actor.system.corruption?.value) > 20 ? "Порча выше 20" : String(faithRating(null,actor)) + " / 50");
      button("advance", "Удержать строй · +5", "После попадания без отступления. Раз в раунд до 50.");
      button("overload", "Перегрузка 01–05", "Отключить поле до восстановления.");
      button("restore", "Восстановить до 35", "После полного хода движения вперёд или боя.");
      break;
    case "library":
      row("Либрариум", Object.values(ledger.library || {}).filter(Boolean).length + " / " + (actor.system.characteristics?.int?.bonus || 0));
      button("inscribe", "Записать Имя", "После успешного изгнания на третьей ступени. Записать постоянное Имя цели и снять Слоги.");
      button("recall", "Вспомнить Имя", "Дать записанной цели первую ступень при новой встрече.");
      button("forget", "Освободить страницу", "Забыть постоянное Имя отмеченной цели.");
      break;
    case "seals":
      button("gain", "+1 Оттиск", "За отражение силы, парирование или Литанию Запрета.");
      button("spend", "Шторм · −1 Оттиск", "Списать один Оттиск и отметить +15 к Феномену.");
      break;
    case "purifier":
      button("flame", "Конус · 2 Оттиска", "Бросок по отмеченным целям с Cor 10+ или демонам. Списание из Оттисков Запрета.");
      button("all", "Конус · все Оттиски", "Бросок по отмеченным целям. Расходует весь запас, минимум 2.");
      break;
    case "names":
      row("Слоги", enemy?.uuid ? enemy.name + " · " + (ledger.names?.[targetId(enemy)]?.count || 0) + " / 3"
        : "Целей с активным Именем · " + Object.values(ledger.names || {}).filter(n => n.count > 0).length);
      button("name", "+1 Слог", "Одной отмеченной цели, раз в раунд. На третьей ступени проверяется цена изгнания.");
      button("unname", "Снять Имя", "Сбросить ступени на отмеченной цели.");
      button("greater", "Высший Демон · 3d10", "Только после проигранной демоном встречи на 3-й ступени. Бросок урона и сброс до 1-й ступени.");
      button("invoke", "Огласить Имя", "На третьей ступени перед встречным тестом. Списать 1 ОС, если осталось более половины Ран.");
      button("vessel", "Одержимый · 2d10 W", "После успешного изгнания. Снять Имя и нанести урон W владельцу оболочки.");
      break;
    case "seam":
      button("backlash", "Отдача · −1d5 W", "После перехвата применить к себе урон в Силу Воли.");
      break;
    case "vision":
      if (ledger.vision?.value) row("Отпечаток", String(ledger.vision.value) + ([1,96,97,98,99,100].includes(ledger.vision.value) ? " · подмена требует 1 ОС" : ""));
      button("imprint", "Записать 1d100", "Сохранить результат на персонаже до применения.");
      if (ledger.vision?.value) button("replace", "Раскрыть Отпечаток", "Списать Отпечаток и объявить число для замены d100. На 01 или 96–00 спишется 1 ОС.");
      button("complete", "Победа · снять Усталость", "Пророчество исполнилось, вождь пал от руки Чемпиона.");
      break;
    case "circle":
    case "deflect":
      row("Приговор", (enemy ? enemy.name + " · " : "") + (challenge.count || 0) + " / " + wp(actor) + " Знаков");
      button("mark", "+1 Знак", "Против отмеченного противника. Парирование или промах даёт Знак один раз за раунд.");
      if (def.id === "circle") {
        button("extra", "Уклонение от дуэли · +1", "Отдельный Знак за уход или вызов подмоги.");
        button("armor", "Гордыня · −2 AP", "Назначить один Знак на пробитие следующего попадания мечом.");
        button("critical", "Клинок · +1 Крит", "Назначить один Знак на усиление критического эффекта.");
        button("reroll", "Неотвратимость", "Назначить один Знак на переброс успешной защиты цели.");
        button("undo", "Отменить распределение", "Вернуть все назначенные Знаки.");
        button("judge", "Списать вручную", "Сбросить Знаки на выбранном противнике после попадания вне боевого модуля.");
        if (challenge.armor || challenge.critical || challenge.reroll) row("Назначено",
          "−" + (2 * challenge.armor) + " AP, +" + challenge.critical + " Крит, перебросов " + challenge.reroll);
      }
      break;
    case "walk":
      button("impact", "Пламя · 1d10 + S.b", "Бросок урона по противникам, провалившим тест Силы.");
      break;
    case "blood":
    case "detonation":
      button("blast", "Мёртвая рука", "Бросок урона при окончательной гибели. Без автоматического поражения целей.");
      break;
    case "stray":
      button("take", "Получить Реакцию", "В бою передать неиспользованную Реакцию от отмеченного пса владельцу.");
      button("give", "Передать Реакцию", "В бою передать неиспользованную Реакцию отмеченному псу.");
      break;
  }
}

async function transfer(owner, dog, give, combat) {
  if (!combat?.started || !dog.isOwner || !isMastiff(owner,dog)) return warn("Отметьте своего мастифа в активном бою.");
  const source = give ? owner : dog;
  const recipient = give ? dog : owner;
  const from = combat.turns.find(c => c.actor?.uuid === source.uuid);
  const to = combat.turns.find(c => c.actor?.uuid === recipient.uuid);
  if (!from || !to || current(book(owner).transfer, combat)) return warn("Проверьте участников боя и лимит одной передачи за раунд.");
  if (!give && ["stunned","unconscious","stupor","dead"].some(k => dog.system.conditions?.[k])) return warn("Мастиф не может передать Реакцию.");
  const {consumeActorReaction, getTypedReactions} = await import("../automation/combat/reactions/state-sync.mjs");
  const pool = getTypedReactions(recipient, to);
  if (pool.max.total >= 2) return warn("Предел двух Реакций на получателя за раунд.");
  if (!(await consumeActorReaction(source, "other", from)).ok) return warn("Нет свободной Реакции для передачи.");
  const stamp = { combat: combat.id, round: combat.round };
  await adjustReactions(recipient, combat, 1, {["flags." + ns + ".loyalTactics.stray"]: { ...stamp, choice: "receive", endRound: combat.round, source: owner.uuid }});
  await owner.update({[path + "transfer"]:stamp});
  return true;
}

export async function runSpecial(actor, rule, choice) {
  const game = globalThis.game;
  const combat = game?.combat;
  const stamp = combat?.started ? { combat: combat.id, round: combat.round } : { combat: null, round: null };
  const targets = [...(game?.user?.targets || [])].map(t => t.actor).filter(Boolean);
  const target = targets.length === 1 ? targets[0] : null;
  const ledger = book(actor);
  if (ledger.broken && ["seals","purifier","names","library"].includes(rule.id)) return warn("Обет нарушен. Требуется покаяние.");
  if (["seals","purifier"].includes(rule.id)) {
    const { engineOf, engineValue, engineMax, setEngineValue } = await import("../loyalists/engine.mjs");
    const e = engineOf(actor, paladin);
    if (!e) return warn("Сначала выдайте персонажу архетип Паладина.");
    const count = engineValue(actor,e);
    if (choice === "gain") {
      if (count >= engineMax(actor,e)) return warn("Запас Оттисков уже полон.");
      await setEngineValue(actor,count+1,e);
      return true;
    }
    const spend = choice === "spend" ? 1 : choice === "all" ? count : 2;
    if (spend > count || (rule.id === "purifier" && spend < 2)) return warn("Недостаточно Оттисков Запрета.");
    if (rule.id === "purifier") {
      const rolls = [];
      for (const t of targets) {
        const daemon = ["daemon","demonPrince"].includes(t.type);
        const cor = Math.floor((Number(t.system.corruption?.value) || 0) / 10);
        if (!daemon && cor < 1) continue;
        rolls.push(spend + "d10+" + (daemon ? pr(t) : cor));
      }
      if (!rolls.length) return warn("В конусе нужны демоны или цели с Порчей 10+.");
      for (const [i, formula] of rolls.entries()) {
        await rollCard(actor, formula, "Пламя Очистителя · цель " + (i + 1) + " · E, Pen " + pr(actor) + ", Spray, Sanctified");
      }
    } else ui.notifications.info("Отражённый Шторм · +15 к Феномену.");
    await setEngineValue(actor,count-spend,e);
    return true;
  }
  switch (rule.id) {
    case "pendulum": {
      const { engineOf, engineValue, setEngineValue } = await import("../loyalists/engine.mjs");
      const engine = engineOf(actor, championEngine);
      if (!engine || !actor.items.some(i=>i.type === "armor" && i.system?.equipped && /Доспех\s+Веры|Armour\s+of\s+Faith/i.test(i.name))) {
        return warn("Чемпион должен носить Доспех Веры.");
      }
      if (Number(actor.system.corruption?.value) > 20) return warn("Поле недоступно при Порче выше 20.");
      const prior = ledger.pendulum;
      const steps = engineValue(actor,engine);
      if (choice === "advance" && (steps >= 3 || current(prior,combat) || !faithRating(null,actor))) return warn("Поле перегружено либо достигнут предел усиления.");
      await setEngineValue(actor,choice === "advance" ? steps+1 : 0,engine);
      await actor.update({[path+"pendulum"]:{...stamp,overload:choice==="overload"}});
      return true;
    }
    case "library": {
      if (!target || target.uuid === actor.uuid) return warn("Отметьте одного противника.");
      const key = targetId(target);
      const library = ledger.library || {};
      const count = ledger.names?.[key]?.count || 0;
      if (choice === "inscribe") {
        if (count !== 3 || library[key]) return warn("Требуется новое Имя на третьей ступени.");
        if (Object.values(library).filter(Boolean).length >= (actor.system.characteristics?.int?.bonus || 0)) return warn("Либрариум полон.");
        await actor.update({[path+"library."+key]:true,[path+"names."+key+".count"]:0});
      } else {
        if (!library[key]) return warn("Имя отсутствует в Либрариуме.");
        if (choice === "forget") await actor.update({[path+"library."+key]:false});
        else {
          if (count) return warn("Имя уже действует.");
          await actor.update({[path+"names."+key]:{count:1,invoked:false,combat:null,round:null}});
        }
      }
      return true;
    }
    case "names": {
      if (!target || target.uuid === actor.uuid) return warn("Отметьте одну цель Книги Истинных Имён.");
      const key = targetId(target);
      const old = ledger.names?.[key];
      const count = old?.count || 0;
      if (["invoke","greater","vessel"].includes(choice) && count !== 3) return warn("Требуется полное Имя цели.");
      if (choice === "invoke") {
        if (old.invoked) return warn("Имя уже оглашено.");
        const cost = Number(2 * target.system.wounds?.value > target.system.wounds?.max);
        const fate = Number(actor.system.fate?.value) || 0;
        if (cost > fate) return warn("Не хватает Очков Судьбы.");
        await actor.update({[path+"names."+key+".invoked"]:true, ...(cost ? {"system.fate.value":fate-1} : {})});
        ui.notifications.info("Имя оглашено · ОС −" + cost + ". Встречный тест W, Низшему Демону −10.");
        return true;
      }
      if (choice === "name" && (current(old,combat) || count === 3)) return warn("Предел одного Слога за раунд и трёх на одно Имя.");
      if (choice === "greater") await rollCard(actor, "3d10", "Приговорён · непоглощаемый E, Sanctified");
      if (choice === "vessel") {
        if (!target.isOwner) return warn("Для изменения W оболочки нужны права владельца.");
        const value = await rollCard(actor, "2d10", "Изгнание · урон W носителя");
        await target.update({"system.charDamage.wp":(Number(target.system.charDamage?.wp)||0)+value});
      }
      const next = choice === "greater" ? 1 : ["unname","vessel"].includes(choice) ? 0 : count+1;
      await actor.update({[path+"names."+key]:{ ...stamp, count: next, invoked:false }});
      const w = target.system.wounds;
      const price = next === 3 ? (w && 2*w.value <= w.max ? " · без ОС" : " · 1 ОС") : "";
      ui.notifications.info(["Имя снято","Назван","Скован","Приговорён"][next]+price);
      return true;
    }
    case "circle":
    case "deflect": {
      if (!target || target.uuid === actor.uuid) return warn("Отметьте одну цель Вызова.");
      const old = verdictFor(actor, target);
      const key = path + "circles." + targetId(target);
      const count = old?.count || 0;
      const empty = { armor:0, critical:0, reroll:0 };
      if (["armor","critical","reroll","undo"].includes(choice)) {
        if (!count) return warn("На этой цели нет Знаков.");
        const assigned = old.armor + old.critical + old.reroll;
        if (choice !== "undo" && assigned >= count) return warn("Все Знаки распределены.");
        const change = choice === "undo" ? empty : { [choice]: old[choice]+1 };
        await actor.update({[key]:{ ...old,...change }});
        return true;
      }
      if (choice === "judge") {
        if (!count) return warn("У цели нет Знаков Приговора.");
        await actor.update({[key]:{...old, ...empty, count:0}});
        ui.notifications.info("Распределите " + count + " Знаков. За каждый доступен переброс, −2 AP или +1 Крит.");
        return true;
      }
      const regular = choice === "mark" && rule.id === "circle";
      if (count >= wp(actor) || (regular && current(old, combat))) return warn("Достигнут предел Знаков.");
      await actor.update({[key]:{ ...empty, ...old, ...stamp, round:regular ? stamp.round : old?.round ?? null, count:count+1 }});
      return true;
    }
    case "vision":
      if (choice === "imprint") {
        if (stamp.combat && ledger.vision?.combat === stamp.combat) return warn("Отпечаток этого боя уже записан.");
        const roll = await new Roll("1d100").evaluate();
        await actor.update({[path+"vision"]:{...stamp,value:roll.total}});
      } else if (choice === "replace") {
        const {value,combat:origin} = ledger.vision || {};
        if (!value || (origin && origin !== stamp.combat)) return warn("Нужен Отпечаток текущего боя.");
        const cost = Number(value === 1 || value >= 96);
        const fate = Number(actor.system.fate?.value) || 0;
        if (cost > fate) return warn("Требуется 1 ОС.");
        await actor.update({[path+"vision.value"]:0,[path+"vision.combat"]:stamp.combat,...(cost ? {"system.fate.value":fate-1} : {})});
        await rollCard(actor,String(Number(value)),"Час Предрешённый · подмена d100");
      } else if (choice === "complete") {
        await actor.update({"system.fatigue.value":0});
      }
      return true;
    case "walk":
      await rollCard(actor, "1d10+" + (actor.system.characteristics?.s?.bonus || 0), "Сквозь Пламя · I");
      return true;
    case "seam": {
      const value = await rollCard(actor,"1d5","Серебряный Шов · урон Силе Воли");
      await actor.update({"system.charDamage.wp":(Number(actor.system.charDamage?.wp)||0)+value});
      return true;
    }
    case "blood":
    case "detonation": {
      const strong = ownedLoyalRules(actor).has("detonation");
      await rollCard(actor,strong ? "3d10+10" : "2d10+8",strong
        ? "Катализатор Смерти · X, Pen 8, Blast (8), Corrosive (3)"
        : "Мёртвая Рука · X, Pen 6, Blast (5), Corrosive (2)");
      return true;
    }
    case "stray":
      return target ? transfer(actor,target,choice === "give", combat) : warn("Отметьте одного мастифа.");
  }
  return false;
}
