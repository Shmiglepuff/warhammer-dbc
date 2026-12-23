// С. 154 и 175–176. Единый выбор для начальных мутаций и для последующих порогов Порчи.
import { NAVIGATOR_MUTATIONS, navigatorMutationForRoll } from "../../constants/navigator-houses.mjs";
import { WhDialog as Dialog } from "../../helpers/dialog.mjs";
import { applyChatMode, chatMode } from "../../helpers/utils.mjs";
import { esc } from "../../helpers/html.mjs";

export function navigatorMutationKeys(items) {
  const keys = new Set();
  for (const item of items) {
    if (item.type !== "mutation") continue;
    const key = item.getFlag?.("warhammer-dbc", "navigatorMutation.key")
      || NAVIGATOR_MUTATIONS.find(m => m.name === item.name)?.key;
    if (key) keys.add(key);
  }
  return keys;
}

export function canGainNavigatorMutation(mutation, used) {
  return !!mutation && !used.has(mutation.key) && !mutation.incompatible?.some(k => used.has(k));
}

function mutationChoices(rolls, used, shift) {
  const results = new Map();
  for (const raw of rolls) {
    for (let value = Math.max(1, raw-shift); value <= Math.min(100, raw+shift); value++) {
      const mutation = navigatorMutationForRoll(value);
      if (!canGainNavigatorMutation(mutation,used)) continue;
      const previous = results.get(mutation.key);
      // Одинаковую мутацию показываем один раз с минимально необходимым сдвигом.
      if (previous && Math.abs(previous.roll-previous.raw) <= Math.abs(value-raw)) continue;
      results.set(mutation.key, {mutation,raw,roll:value});
    }
  }
  return [...results.values()].sort((a,b)=>Math.abs(a.raw-a.roll)-Math.abs(b.raw-b.roll));
}

export async function chooseNavigatorMutation(actor, used, rollD100, {start = false} = {}) {
  if (!NAVIGATOR_MUTATIONS.some(m => canGainNavigatorMutation(m,used))) return null;
  const double = actor.items.some(i=>i.type==="talent" && /Changing Destiny and Genes|Изменяя судьбу и гены/iu.test(i.name));
  const shift = double ? Math.max(0,Number(actor.system?.characteristics?.inf?.bonus)||0) : 0;
  const attempts = [];
  const rolls = [];
  for (let n=0; n<200 && rolls.length < (double ? 2 : 1); n++) {
    const raw = await rollD100();
    attempts.push(raw);
    if (canGainNavigatorMutation(navigatorMutationForRoll(raw),used)) rolls.push(raw);
  }
  if (!rolls.length) return null;
  const choices = mutationChoices(rolls,used,shift);
  if (start && choices.length === 1) return {...choices[0],attempts};
  const options = choices.map(({mutation,raw,roll},i)=>
    '<option value="' + i + '">' + raw + (raw===roll ? "" : " → "+roll) + " · " + esc(mutation.name) + '</option>'
  ).join("");
  const pick = await Dialog.prompt({
    title: "Мутация навигатора · с. 154",
    content: '<p>1d100 · '+ attempts.join(", ") + (double ? ' · Изменяя судьбу и гены · ±' + shift : "") + '</p>'
      + '<select id="nav-mutation-choice">' + options + '</select><p id="nav-mutation-effect">' + esc(choices[0].mutation.text) + '</p>',
    label:"Получить мутацию",
    render: html => html.find("#nav-mutation-choice").on("change", ev=>{
      html.find("#nav-mutation-effect").text(choices[Number(ev.currentTarget.value)].mutation.text);
    }),
    callback: html => html.find("#nav-mutation-choice").val()
  });
  // Во время создания персонажа начальная мутация обязательна.
  if (pick == null && !start) return null;
  return {...choices[Number(pick)||0],attempts};
}

export async function useNavigatorMutationTable(actor) {
  if (actor.system.subrace !== "navigator") return false;
  const mayChoose = actor.items.some(i=>i.type==="talent" && /The Eye that has Seen|Око Узревшее/iu.test(i.name));
  if (!mayChoose) return true;
  const table = await Dialog.prompt({
    title:"Око Узревшее",
    content:'<label>Таблица мутаций<select id="nav-table"><option value="nav">Навигаторы</option><option value="common">Общие мутации</option></select></label>',
    label:"Бросить 1d100", callback:html=>html.find("#nav-table").val()
  });
  return table == null ? null : table === "nav";
}

export async function rollNavigatorMutation(sheet) {
  const actor = sheet.actor;
  const used = navigatorMutationKeys(actor.items);
  if (!NAVIGATOR_MUTATIONS.some(m => canGainNavigatorMutation(m,used))) {
    ui.notifications.warn("У навигатора уже есть все совместимые мутации.");
    return;
  }
  const rolls = [];
  const entry = await chooseNavigatorMutation(actor, used, async ()=>{
    const roll = await new Roll("1d100").evaluate();
    rolls.push(roll);
    return roll.total;
  });
  if (!entry || !canGainNavigatorMutation(entry.mutation, navigatorMutationKeys(actor.items))) return;
  await sheet._ensureCreationMixin();
  const result = await sheet._grantCreationNavigatorMutation(entry.mutation, {key:"corruption",name:"Порча"}, entry.roll, entry.attempts);
  if (!result.created) return;
  await ChatMessage.create(applyChatMode({
    speaker:ChatMessage.getSpeaker({actor}), rolls,
    content:'<div class="wh-roll-result"><div class="roll-header">Мутация навигатора</div><div class="roll-dice">1d100 · '
      + entry.attempts.join(", ") + ' → ' + entry.roll + '</div><div class="roll-outcome"><b>'
      + esc(entry.mutation.name) + '</b></div><div>' + esc(result.item.system.benefit) + '</div></div>'
  },chatMode()));
}
