// module/combat/command/turn-hook.mjs
// Хук начала Хода в бою для подсистемы Командования.

import { shortCommandBonus } from "../../constants/command.mjs";
import { esc } from "../../helpers/html.mjs";
import { COMMAND_SETTING, loadCommandSquads, memberMatchesActor } from "./store.mjs";
import { enqueueGmWrite } from "./schema.mjs";

const NS = "warhammer-dbc";

/** 13. Хук начала Хода в бою (вызывается из module/combat/turn-effects.mjs на активном ГМе). */
export async function onCommandTurnStart(actor) {
  const activeGM = globalThis.game?.users?.activeGM;
  if (!actor || !activeGM?.id || activeGM.id !== globalThis.game?.user?.id) return [];
  return enqueueGmWrite(async () => {
    const squads = loadCommandSquads();
    if (!squads.length) return [];
    let dirty = false;
    const notes = [];

    for (const sq of squads) {
      const isCommander = (sq.commanderUuid && actor.uuid)
        ? sq.commanderUuid === actor.uuid
        : sq.commanderId === actor.id;

      // 1) Начало хода Командира — истекают Короткая/Детальная Команды («до начала следующего Хода Командира»).
      if (isCommander) {
        if (sq.activeCommand) {
          sq.activeCommand = null;
          dirty = true;
          notes.push(`Командование (${esc(sq.name)}): предыдущая Команда завершилась (можно отдать новую).`);
        }
        if (sq.pendingDetailed) { sq.pendingDetailed = null; dirty = true; }
        if (Number(sq.heroicEndRounds) > 0) {
          sq.heroicEndRounds -= 1;
          dirty = true;
          if (sq.heroicEndRounds <= 0) {
            sq.commandLost = true;
            sq.presenceActive = false;
            notes.push(`Героический Конец (${esc(sq.name)}) завершился — Командование утрачено.`);
          } else {
            notes.push(`Героический Конец (${esc(sq.name)}): осталось раундов — <b>${sq.heroicEndRounds}</b>.`);
          }
        }
      }

      // 2) Начало хода подчинённого — снимаем 1-раундовую блокировку после провала Морали
      //    и напоминаем про Сломленный Отряд при отрицательной Слаженности.
      const mem = (sq.members || []).find(m => memberMatchesActor(m, actor));
      if (mem) {
        if (mem.moraleBroken) {
          mem.moraleBroken = false;
          dirty = true;
          notes.push(`Командование (${esc(sq.name)}): восстановлена способность получать Команды.`);
        }
        if (sq.cohesion < 0 && !sq.commandLost) {
          notes.push(`⚠️ <b>Сломленный Отряд</b> (${esc(sq.name)}, Слаженность ${sq.cohesion}): если отряд проигрывает бой, пройдите тест Морали W+0.`);
        }
        if (sq.activeCommand?.kind === "short" && sq.activeCommand?.subKind === "morale" && actor.system?.conditions?.pinned) {
          const bonus = shortCommandBonus("morale", sq.activeCommand.dos);
          notes.push(`Укрепление Морали (+${bonus}): можно попытаться сбросить Подавление/Шок прямо в начале Хода!`);
        }
      }
    }
    if (dirty) await game.settings.set(NS, COMMAND_SETTING, squads);
    return notes;
  });
}
