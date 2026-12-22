import { NS } from "../helpers/html.mjs";
import { applyChatMode } from "../helpers/utils.mjs";
import { evalTest, testOpts } from "../helpers/test.mjs";

const names = new Map([
  ["Клинки Судьбы", "blades"], ["Чтец Течения", "reader"], ["Двойная Судьба", "double"],
  ["Ложный Клинок", "falseBlade"], ["Рычаг", "lever"], ["Подножка", "trip"]
]);
export function bladeKey(item) {
  if (item?.system?.disabled) return;
  for (const part of String(item?.name || "").split(" / ")) {
    const key = names.get(part);
    if (key && item.type === (["blades", "falseBlade"].includes(key) ? "trait" : "talent")) return key;
  }
}
export const hasBlade = (actor, key) => Array.from(actor?.items?.values?.() ?? actor?.items ?? []).some(i => bladeKey(i) === key);
const poolPath = "flags." + NS + ".fateBlades";
const limit = actor => Math.max(0, Math.floor(Number(actor?.system?.characteristics?.int?.bonus) || 0));

export function bladePool(actor, combat = globalThis.game?.combat) {
  const record = actor?.flags?.[NS]?.fateBlades;
  if (!combat?.started || record?.battle !== combat.id || !hasBlade(actor, "blades")) return 0;
  return Math.min(limit(actor), Math.max(0, Math.trunc(Number(record.value) || 0)));
}

// Отдельный пул нельзя расходовать из общего меню на произвольные проверки.
export function bladeAllowance(actor, message) {
  const atk = message?.flags?.[NS]?.attack;
  if (!atk || atk.charKey !== "ws" || (atk.actorUuid && atk.actorUuid !== actor?.uuid)) return 0;
  const item = actor?.items?.get?.(atk.itemId);
  return item && (atk.melee === true || (atk.melee == null && item.system?.weaponClass === "melee")) ? bladePool(actor) : 0;
}
export async function spendBlade(actor, message) {
  const count = bladeAllowance(actor, message);
  if (!actor.isOwner || !count) return false;
  await actor.update({ [poolPath + ".value"]: count - 1 });
  return true;
}

export async function awardBlades(combat) {
  const actor = combat?.combatant?.actor;
  if (!combat?.started || !actor || !hasBlade(actor, "blades")) return;
  const old = actor.flags?.[NS]?.fateBlades;
  const round = Number(combat.round);
  if (old?.battle === combat.id && old.round >= round) return;
  const value = Math.min(limit(actor), bladePool(actor, combat) + (hasBlade(actor, "reader") ? 2 : 1));
  await actor.update({ [poolPath]: { battle: combat.id, round, value } });
}

let registered = false;
export function registerBladeEvents() {
  if (registered) return;
  registered = true;
  let queue = Promise.resolve();
  const schedule = work => {
    if (!game.user.isGM || game.users.activeGM?.id !== game.user.id) return;
    queue = queue.then(work).catch(e => console.error("Warhammer DBC | Клинки Судьбы", e));
  };
  Hooks.on("updateCombat", (combat, diff) => {
    if ("round" in diff || "turn" in diff) schedule(() => awardBlades(combat));
  });
  Hooks.on("deleteCombat", combat => schedule(async () => {
    const actors = new Set([...game.actors, ...Array.from(combat.combatants || [], c => c.actor)]);
    for (const actor of actors) {
      if (actor?.flags?.[NS]?.fateBlades?.battle === combat.id) await actor.unsetFlag(NS, "fateBlades");
    }
  }));
}

// Сравнение идёт по степеням. Провал с большим числом провалов хуже.
export function compareBladeRolls(actor, threshold, original, next) {
  const score = n => {
    const test = evalTest(n, threshold, testOpts(actor, "ws"));
    return test.success ? test.deg : -test.deg;
  };
  return score(next) < score(original);
}

export async function doubleDestiny(actor, message, char, threshold) {
  const old = message?.rolls?.[0];
  if (char !== "ws" || !hasBlade(actor, "double") || !Number.isFinite(threshold)
      || old?.dice?.length !== 1 || old.dice[0].faces !== 100 || old.dice[0].number !== 1) return null;
  const roll = await new Roll("1d100").evaluate();
  const keep = compareBladeRolls(actor, threshold, old.total, roll.total);
  if (keep) {
    const data = applyChatMode({ speaker: ChatMessage.getSpeaker({ actor }), rolls: [roll],
      content: "<b>Двойная Судьба</b> · " + roll.total + " хуже исходного результата " + Number(old.total) +
        ". Сохраняется первый бросок. Очко возвращено." });
    if (message.whisper?.length) {
      data.whisper = [...message.whisper];
      data.blind = message.blind;
    }
    await ChatMessage.create(data);
  }
  return { keep, roll };
}

export function bladeTools(actor, item, { edit }) {
  const k = bladeKey(item);
  if (!k) return;
  const text = {
    blades: "Запас " + bladePool(actor) + " / " + limit(actor) +
      ". В свой ход +" + (hasBlade(actor, "reader") ? 2 : 1) + ". ПКМ по атаке WS расходует этот запас первым.",
    reader: "Начисление за ход для Клинков Судьбы повышено до двух очков.",
    double: "При худшем перебросе WS сохраняются исходный результат и очко. Используйте ПКМ по карточке d100.",
    falseBlade: "Во встречном тесте WS можно выбрать Обман (WS).",
    lever: "В рукопашном приёме и защите от Борьбы доступна замена S на WS и Атлетики на Обман.",
    trip: "Победа в атакующем встречном тесте WS на 5+ успехов даёт опрокидывание цели размером до 1."
  }[k];
  const actions = edit && k === "blades" && bladePool(actor)
    ? [{ key: "blades:use", label: "Потратить 1 на приём", hint: "Для приёмов и принудительного переброса врага. ПКМ по своей атаке списывает автоматически." }] : [];
  return { actions, summary: [{ tag: k === "trip" ? "Условие" : "В игре", text }] };
}
export async function runBladeAction({actor}, item) {
  const count = bladePool(actor);
  if (bladeKey(item) !== "blades" || !count || !actor.isOwner) return;
  await actor.update({ [poolPath + ".value"]: count - 1 });
}
